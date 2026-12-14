import {
	buildCatalog,
	filterStudioReleaseGroups,
	type Catalog,
	type RawMbRelease,
	type RawMbReleaseGroup
} from '@front-row/core';
import { ApiError } from '../errors';
import { expectObject, getJson, mapOrFail, type UpstreamDeps } from './http';

/** Base URL of the MusicBrainz WS/2 API. */
export const MUSICBRAINZ_BASE = 'https://musicbrainz.org/ws/2';

/** User-Agent MusicBrainz asks every client to send (SPEC.md "Upstreams"). */
export const MUSICBRAINZ_USER_AGENT = 'FrontRow/0.1 ( https://frontrow.tiago-campelo.dev )';

/** Maximum page size of a MusicBrainz browse request. */
export const MUSICBRAINZ_PAGE_SIZE = 100;

const NAME = 'MusicBrainz';

/**
 * Builds an artist's studio `Catalog` from MusicBrainz: browses the release groups
 * (`type=album|ep`), keeps the studio ones, browses each group's releases with
 * `inc=recordings` and merges them with `buildCatalog`. Requests are strictly sequential and
 * spaced by `deps.musicBrainzIntervalMs`.
 */
export async function buildArtistCatalog(deps: UpstreamDeps, artistMbid: string): Promise<Catalog> {
	let requests = 0;
	const get = async (path: string, query: Record<string, string>): Promise<unknown> => {
		if (requests++ > 0 && deps.musicBrainzIntervalMs > 0)
			await deps.sleep(deps.musicBrainzIntervalMs);
		const url = new URL(MUSICBRAINZ_BASE + path);
		for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
		url.searchParams.set('fmt', 'json');
		return getJson(deps, NAME, url.toString(), {
			'User-Agent': MUSICBRAINZ_USER_AGENT,
			Accept: 'application/json'
		});
	};

	/** Follows `limit`/`offset` paging; offset advances by the number of items received. */
	const browseAll = async <T>(
		path: string,
		query: Record<string, string>,
		listField: string,
		countField: string
	): Promise<T[]> => {
		const items: T[] = [];
		for (;;) {
			const body = expectObject(
				NAME,
				await get(path, {
					...query,
					limit: String(MUSICBRAINZ_PAGE_SIZE),
					offset: String(items.length)
				})
			);
			const list = body[listField];
			const count = body[countField];
			if (!Array.isArray(list) || typeof count !== 'number')
				throw new ApiError('upstream_error', `Unexpected response shape from ${NAME}`);
			items.push(...(list as T[]));
			if (list.length === 0 || items.length >= count) return items;
		}
	};

	const groups = await browseAll<RawMbReleaseGroup>(
		'/release-group',
		{ artist: artistMbid, type: 'album|ep' },
		'release-groups',
		'release-group-count'
	);
	const studio = mapOrFail(NAME, () => filterStudioReleaseGroups(groups));

	const releasesByGroup: Record<string, RawMbRelease[]> = {};
	for (const group of studio) {
		releasesByGroup[group.id] = await browseAll<RawMbRelease>(
			'/release',
			{ 'release-group': group.id, inc: 'recordings' },
			'releases',
			'release-count'
		);
	}

	return mapOrFail(NAME, () => buildCatalog(artistMbid, studio, releasesByGroup));
}
