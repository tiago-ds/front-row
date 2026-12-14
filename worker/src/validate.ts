import { ApiError } from './errors';

/** Highest page the API accepts (500 pages of 20 setlists = 10 000 shows). */
export const MAX_PAGE = 500;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** setlist.fm user names: letters, digits, `_`, `.` and `-`, up to 64 characters. */
const USER_ID = /^[A-Za-z0-9_.-]{1,64}$/;

/** Longest accepted search query. */
const MAX_QUERY_LENGTH = 200;

/** Validates a MusicBrainz id and returns it in lower case (the canonical form). */
export function parseMbid(value: string | undefined): string {
	if (!value || !UUID.test(value))
		throw new ApiError('bad_request', 'mbid must be a MusicBrainz id (UUID)');
	return value.toLowerCase();
}

/** Validates the optional `page` query parameter: an integer from 1 to 500, default 1. */
export function parsePage(value: string | undefined): number {
	if (value === undefined) return 1;
	const page = /^\d{1,3}$/.test(value) ? Number(value) : NaN;
	if (!(page >= 1 && page <= MAX_PAGE))
		throw new ApiError('bad_request', `page must be an integer from 1 to ${MAX_PAGE}`);
	return page;
}

/** Validates the search query: trimmed, non-empty, at most 200 characters. */
export function parseQuery(value: string | undefined): string {
	const q = (value ?? '').trim().replace(/\s+/g, ' ');
	if (q === '') throw new ApiError('bad_request', 'q must not be empty');
	if (q.length > MAX_QUERY_LENGTH)
		throw new ApiError('bad_request', `q must be at most ${MAX_QUERY_LENGTH} characters`);
	return q;
}

/** Validates a setlist.fm user id. */
export function parseUserId(value: string | undefined): string {
	if (!value || !USER_ID.test(value))
		throw new ApiError(
			'bad_request',
			'userId must be a setlist.fm user name (letters, digits, "_", "." or "-")'
		);
	return value;
}
