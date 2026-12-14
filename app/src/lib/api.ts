/**
 * Typed client of the Front Row worker API. One function per route of SPEC.md "Worker API";
 * responses are already in the domain model of `@front-row/core`.
 */
import type { ApiErrorBody, ApiErrorCode, Artist, Catalog, Page, Setlist } from '@front-row/core';

/** Base URL of the worker, from `PUBLIC_API_BASE` (defaults to the local worker). */
export const API_BASE: string = (
	import.meta.env.PUBLIC_API_BASE || 'http://localhost:8787'
).replace(/\/+$/, '');

/** An error response from the worker (or a network failure, with status 0). */
export class ApiRequestError extends Error {
	constructor(
		/** HTTP status, 0 when the request did not reach the worker. */
		readonly status: number,
		/** Error code from the worker's JSON body. */
		readonly code: ApiErrorCode | 'network_error',
		message: string,
		/** Seconds to wait before retrying, from `Retry-After` on 429. */
		readonly retryAfter?: number
	) {
		super(message);
		this.name = 'ApiRequestError';
	}
}

/** Options accepted by every API function. */
export interface RequestOptions {
	/** Aborts the request (TanStack Query passes one to `queryFn`). */
	signal?: AbortSignal;
}

type Params = Record<string, string | number | undefined>;

async function get<T>(
	path: string,
	params: Params = {},
	{ signal }: RequestOptions = {}
): Promise<T> {
	const url = new URL(`${API_BASE}${path}`);
	for (const [name, value] of Object.entries(params))
		if (value !== undefined && value !== '') url.searchParams.set(name, String(value));

	let res: Response;
	try {
		res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
	} catch (cause) {
		if (signal?.aborted) throw cause;
		throw new ApiRequestError(0, 'network_error', 'Could not reach the Front Row API');
	}
	if (res.ok) return (await res.json()) as T;

	const body = (await res.json().catch(() => undefined)) as ApiErrorBody | undefined;
	const retryAfter = Number(res.headers.get('Retry-After')) || undefined;
	throw new ApiRequestError(
		res.status,
		body?.error?.code ?? 'upstream_error',
		body?.error?.message ?? res.statusText,
		retryAfter
	);
}

const enc = encodeURIComponent;

/** `GET /api/artists?q=&page=`: artists matching a name, by relevance. */
export const searchArtists = (q: string, page = 1, options?: RequestOptions) =>
	get<Page<Artist>>('/api/artists', { q, page }, options);

/** `GET /api/artists/:mbid`: one artist. */
export const getArtist = (mbid: string, options?: RequestOptions) =>
	get<Artist>(`/api/artists/${enc(mbid)}`, {}, options);

/**
 * `GET /api/artists/:mbid/setlists?page=`: one page (20) of setlists, newest first. setlist.fm
 * answers 404 when an artist has no setlists (or the page is past the last one), so a 404 comes
 * back as an empty page; ask only for artists `getArtist` knows.
 */
export async function getArtistSetlists(
	mbid: string,
	page = 1,
	options?: RequestOptions
): Promise<Page<Setlist>> {
	try {
		return await get<Page<Setlist>>(`/api/artists/${enc(mbid)}/setlists`, { page }, options);
	} catch (error) {
		if (error instanceof ApiRequestError && error.status === 404)
			return { items: [], page, itemsPerPage: 20, total: 0 };
		throw error;
	}
}

/** `GET /api/artists/:mbid/catalog`: studio albums and EPs from MusicBrainz. */
export const getCatalog = (mbid: string, options?: RequestOptions) =>
	get<Catalog>(`/api/artists/${enc(mbid)}/catalog`, {}, options);

/** `GET /api/users/:userId/attended?page=`: one page of the shows a setlist.fm user attended. */
export const getUserAttended = (userId: string, page = 1, options?: RequestOptions) =>
	get<Page<Setlist>>(`/api/users/${enc(userId)}/attended`, { page }, options);

/** TanStack Query keys, one family per route, so caches can be shared and invalidated. */
export const queryKeys = {
	artistSearch: (q: string, page = 1) => ['artists', 'search', q, page] as const,
	artist: (mbid: string) => ['artists', mbid] as const,
	artistSetlists: (mbid: string, page = 1) => ['artists', mbid, 'setlists', page] as const,
	catalog: (mbid: string) => ['artists', mbid, 'catalog'] as const,
	userAttended: (userId: string, page = 1) => ['users', userId, 'attended', page] as const
};
