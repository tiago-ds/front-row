/**
 * The page fetcher for setlist.fm users' attended lists, going through the TanStack Query cache,
 * and helpers to read API errors and usernames. Artist setlists load through
 * `#lib/data/artistHistory.svelte.ts`.
 */
import type { QueryClient } from '@tanstack/svelte-query';
import type { Page, Setlist } from '@front-row/core';
import { ApiRequestError, getUserAttended, queryKeys } from '#lib/api.ts';

/** Pause between two setlist.fm pages, to stay under its rate limit. */
export const PAGE_PAUSE_MS = 250;

/** Fetcher of a setlist.fm user's attended list, one page at a time. */
export const userAttendedPages =
	(client: QueryClient, userId: string) =>
	(page: number): Promise<Page<Setlist>> =>
		client.fetchQuery({
			queryKey: queryKeys.userAttended(userId, page),
			queryFn: ({ signal }) => getUserAttended(userId, page, { signal }),
			retry: false
		});

/** What went wrong with a request, as the UI tells it. */
export type ErrorKind = 'not_found' | 'rate_limited' | 'network' | 'unavailable' | 'other';

/** Classifies an error from the API client (or anything else) for the UI. */
export function errorKind(error: unknown): ErrorKind {
	if (!(error instanceof ApiRequestError)) return 'other';
	if (error.status === 404) return 'not_found';
	if (error.status === 429) return 'rate_limited';
	if (error.status === 0) return 'network';
	if (error.status === 501 || error.status === 502 || error.status === 503) return 'unavailable';
	return 'other';
}

/** Seconds to wait before retrying a 429, when the worker said. */
export const retryAfter = (error: unknown): number | undefined =>
	error instanceof ApiRequestError ? error.retryAfter : undefined;

/** A setlist.fm username as typed: trimmed, without a pasted profile URL around it. */
export function cleanUsername(input: string): string {
	const trimmed = input.trim();
	const fromUrl = /setlist\.fm\/user\/([^/?#\s]+)/i.exec(trimmed);
	return (fromUrl ? decodeURIComponent(fromUrl[1]) : trimmed).replace(/^@/, '');
}
