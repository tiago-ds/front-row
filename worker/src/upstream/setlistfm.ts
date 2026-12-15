import {
	mapSetlistFmArtist,
	mapSetlistFmArtistsPage,
	mapSetlistFmSetlistsPage,
	type Artist,
	type Page,
	type RawSetlistFmArtist,
	type RawSetlistFmArtists,
	type RawSetlistFmSetlists,
	type Setlist
} from '@front-row/core';
import { ApiError } from '../errors';
import { expectObject, getJson, mapOrFail, type UpstreamDeps } from './http';
import { MUSICBRAINZ_USER_AGENT } from './musicbrainz';

/** Base URL of the setlist.fm REST API 1.0. */
export const SETLISTFM_BASE = 'https://api.setlist.fm/rest/1.0';

/** Items per page of a setlist.fm artist search (used for empty results). */
const ARTISTS_PER_PAGE = 30;

const NAME = 'setlist.fm';

/** setlist.fm client: each method fetches one resource and maps it to the domain. */
export class SetlistFmClient {
	constructor(
		private readonly deps: UpstreamDeps,
		private readonly apiKey: string | undefined
	) {}

	private async get(path: string, query: Record<string, string> = {}): Promise<unknown> {
		// Trimmed because a key pasted into `wrangler secret put` easily carries a stray space or newline.
		const apiKey = this.apiKey?.trim();
		if (!apiKey)
			throw new ApiError('internal_error', 'SETLISTFM_API_KEY is not configured on the worker');
		const url = new URL(SETLISTFM_BASE + path);
		for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
		return getJson(this.deps, NAME, url.toString(), {
			'x-api-key': apiKey,
			Accept: 'application/json',
			// Same identification as for MusicBrainz; requests without a User-Agent may be refused.
			'User-Agent': MUSICBRAINZ_USER_AGENT
		});
	}

	/**
	 * Artists matching `name`, sorted by relevance. setlist.fm answers 404 when nothing matches;
	 * that becomes an empty page, since "no results" is not an error for a search.
	 */
	async searchArtists(name: string, page: number): Promise<Page<Artist>> {
		let body: unknown;
		try {
			body = await this.get('/search/artists', {
				artistName: name,
				p: String(page),
				sort: 'relevance'
			});
		} catch (err) {
			if (err instanceof ApiError && err.code === 'not_found')
				return { items: [], page, itemsPerPage: ARTISTS_PER_PAGE, total: 0 };
			throw err;
		}
		const raw = expectPaged(body, 'artist');
		return mapOrFail(NAME, () => mapSetlistFmArtistsPage(raw as unknown as RawSetlistFmArtists));
	}

	/** One artist by MusicBrainz id. */
	async artist(mbid: string): Promise<Artist> {
		const raw = expectObject(NAME, await this.get(`/artist/${mbid}`));
		if (typeof raw.mbid !== 'string' || typeof raw.name !== 'string')
			throw new ApiError('upstream_error', `Unexpected response shape from ${NAME}`);
		return mapOrFail(NAME, () => mapSetlistFmArtist(raw as unknown as RawSetlistFmArtist));
	}

	/** One page (20, newest first) of an artist's setlists. */
	async artistSetlists(mbid: string, page: number): Promise<Page<Setlist>> {
		const body = await this.get(`/artist/${mbid}/setlists`, { p: String(page) });
		const raw = expectPaged(body, 'setlist');
		return mapOrFail(NAME, () => mapSetlistFmSetlistsPage(raw as unknown as RawSetlistFmSetlists));
	}

	/** One page of the setlists a setlist.fm user attended. */
	async userAttended(userId: string, page: number): Promise<Page<Setlist>> {
		const body = await this.get(`/user/${encodeURIComponent(userId)}/attended`, {
			p: String(page)
		});
		const raw = expectPaged(body, 'setlist');
		return mapOrFail(NAME, () => mapSetlistFmSetlistsPage(raw as unknown as RawSetlistFmSetlists));
	}
}

/** Checks the paging fields and that the item list, when present, is an array. */
function expectPaged(body: unknown, listField: string): Record<string, unknown> {
	const raw = expectObject(NAME, body);
	const numbers = ['page', 'itemsPerPage', 'total'].every((f) => typeof raw[f] === 'number');
	const list = raw[listField];
	if (!numbers || (list !== undefined && !Array.isArray(list)))
		throw new ApiError('upstream_error', `Unexpected response shape from ${NAME}`);
	return raw;
}
