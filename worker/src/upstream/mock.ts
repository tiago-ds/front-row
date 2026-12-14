import type { RawSetlistFmArtist } from '@front-row/core';
import { fixtureFiles } from '../../../fixtures/index';
import type { UpstreamFetch } from './http';

/** Items per page of setlist.fm artist searches. */
const SEARCH_PAGE_SIZE = 30;

const json = (body: unknown, status = 200): Response =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

/** setlist.fm and MusicBrainz both answer 404 for unknown resources (and setlist.fm for no results). */
const notFound = (): Response =>
	json({ code: 404, status: 'Not Found', message: 'not found' }, 404);

const fixture = (path: string): Response =>
	path in fixtureFiles ? json(fixtureFiles[path]) : notFound();

/** Case and accent insensitive form of a name, for the mock search. */
const fold = (text: string): string =>
	text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Every artist present in the fixtures (artist files and search results), deduplicated by mbid. */
function fixtureArtists(): RawSetlistFmArtist[] {
	const byMbid = new Map<string, RawSetlistFmArtist>();
	for (const [path, body] of Object.entries(fixtureFiles)) {
		if (/^setlistfm\/artist-[0-9a-f-]{36}\.json$/.test(path)) {
			const artist = body as RawSetlistFmArtist;
			byMbid.set(artist.mbid, artist);
		} else if (path.startsWith('setlistfm/search-artists-')) {
			for (const artist of (body as { artist?: RawSetlistFmArtist[] }).artist ?? [])
				if (!byMbid.has(artist.mbid)) byMbid.set(artist.mbid, artist);
		}
	}
	return [...byMbid.values()];
}

/** setlist.fm `search/artists`: fixture artists whose name contains the query, best match first. */
function searchArtists(query: URLSearchParams): Response {
	const needle = fold(query.get('artistName') ?? '');
	const page = Number(query.get('p') ?? '1');
	const rank = (name: string): number => (name === needle ? 0 : name.startsWith(needle) ? 1 : 2);
	const matches = fixtureArtists()
		.filter((artist) => needle !== '' && fold(artist.name).includes(needle))
		.sort(
			(a, b) => rank(fold(a.name)) - rank(fold(b.name)) || a.sortName.localeCompare(b.sortName)
		);
	const items = matches.slice((page - 1) * SEARCH_PAGE_SIZE, page * SEARCH_PAGE_SIZE);
	if (items.length === 0) return notFound();
	return json({
		type: 'artists',
		itemsPerPage: SEARCH_PAGE_SIZE,
		page,
		total: matches.length,
		artist: items
	});
}

/** A MusicBrainz browse fixture sliced by `limit`/`offset`, as the real API pages it. */
function browse(path: string, listField: string, query: URLSearchParams): Response {
	const body = fixtureFiles[path] as Record<string, unknown> | undefined;
	if (!body) return notFound();
	const offset = Number(query.get('offset') ?? '0');
	const limit = Number(query.get('limit') ?? '25');
	const list = body[listField] as unknown[];
	return json({
		...body,
		[listField.replace(/s$/, '') + '-offset']: offset,
		[listField]: list.slice(offset, offset + limit)
	});
}

/**
 * Upstream fetch for mock mode: answers setlist.fm and MusicBrainz URLs from `fixtures/` with
 * the same status codes and JSON shapes as the real APIs. Never touches the network.
 */
export const mockFetch: UpstreamFetch = async (request) => {
	const url = new URL(request.url);
	const q = url.searchParams;
	const path = decodeURIComponent(url.pathname);

	if (url.hostname === 'api.setlist.fm') {
		const rest = path.replace(/^\/rest\/1\.0/, '');
		const page = q.get('p') ?? '1';
		let m: RegExpExecArray | null;
		if (rest === '/search/artists') return searchArtists(q);
		if ((m = /^\/artist\/([^/]+)$/.exec(rest))) return fixture(`setlistfm/artist-${m[1]}.json`);
		if ((m = /^\/artist\/([^/]+)\/setlists$/.exec(rest)))
			return fixture(`setlistfm/artist-${m[1]}-setlists-page-${page}.json`);
		if ((m = /^\/user\/([^/]+)\/attended$/.exec(rest)))
			return fixture(`setlistfm/user-${m[1]}-attended-page-${page}.json`);
		return notFound();
	}

	if (url.hostname === 'musicbrainz.org') {
		if (path === '/ws/2/release-group')
			return browse(`musicbrainz/release-groups-${q.get('artist')}.json`, 'release-groups', q);
		if (path === '/ws/2/release')
			return browse(`musicbrainz/releases-${q.get('release-group')}.json`, 'releases', q);
		return notFound();
	}

	return json({ error: `mock mode has no fixture for ${url.hostname}` }, 502);
};

let fingerprint: Promise<string> | undefined;

/**
 * Short hash of the fixture data. Mock-mode cache and KV keys include it, so regenerating the
 * fixtures (`npm run fixtures`) never serves stale data from the local cache.
 */
export function mockFingerprint(): Promise<string> {
	fingerprint ??= crypto.subtle
		.digest('SHA-256', new TextEncoder().encode(JSON.stringify(fixtureFiles)))
		.then((hash) =>
			[...new Uint8Array(hash).slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('')
		);
	return fingerprint;
}
