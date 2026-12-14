import { ApiError } from '../errors';

/** The fetch layer under every upstream client: global `fetch` live, fixtures in mock mode. */
export type UpstreamFetch = (request: Request) => Promise<Response>;

/** Side effects the upstream clients depend on; injected so tests can stub them. */
export interface UpstreamDeps {
	/** Performs one upstream HTTP request. */
	fetch: UpstreamFetch;
	/** Waits `ms` milliseconds (retry back-off, MusicBrainz spacing). */
	sleep: (ms: number) => Promise<void>;
	/** Minimum gap between two MusicBrainz requests of one catalog build (1100 live, 0 in mock). */
	musicBrainzIntervalMs: number;
}

/** Real `setTimeout`-based sleep. */
export const sleep = (ms: number): Promise<void> =>
	new Promise((resolve) => setTimeout(resolve, ms));

/** Which upstream a request goes to; used in error messages. */
export type UpstreamName = 'setlist.fm' | 'MusicBrainz';

/** Delay before the single retry of a rate-limited request. */
export const RETRY_DELAY_MS = 1000;

/** Retry-After sent to the client when the upstream does not give one (seconds). */
const DEFAULT_RETRY_AFTER = '1';

const isRateLimited = (name: UpstreamName, status: number): boolean =>
	status === 429 || (name === 'MusicBrainz' && status === 503);

/**
 * Sends one upstream GET and returns its parsed JSON body. A rate-limited answer (429, or 503
 * from MusicBrainz) is retried once after 1 s; then upstream statuses become `ApiError`s:
 * 404 → `not_found`, 429/503 → `rate_limited` with `Retry-After`, anything else or a network or
 * JSON failure → `upstream_error`.
 */
export async function getJson(
	deps: UpstreamDeps,
	name: UpstreamName,
	url: string,
	headers: Record<string, string>
): Promise<unknown> {
	const send = async (): Promise<Response> => {
		try {
			return await deps.fetch(new Request(url, { method: 'GET', headers }));
		} catch (cause) {
			throw new ApiError('upstream_error', `${name} could not be reached`, { cause });
		}
	};

	let response = await send();
	if (isRateLimited(name, response.status)) {
		await response.body?.cancel();
		await deps.sleep(RETRY_DELAY_MS);
		response = await send();
	}

	if (response.status === 404) {
		await response.body?.cancel();
		throw new ApiError('not_found', `Not found on ${name}`);
	}
	if (isRateLimited(name, response.status)) {
		await response.body?.cancel();
		throw new ApiError('rate_limited', `${name} rate limit reached, try again later`, {
			headers: { 'Retry-After': response.headers.get('Retry-After') ?? DEFAULT_RETRY_AFTER }
		});
	}
	if (!response.ok) {
		await response.body?.cancel();
		throw new ApiError('upstream_error', `${name} answered HTTP ${response.status}`);
	}

	try {
		return await response.json();
	} catch (cause) {
		throw new ApiError('upstream_error', `${name} sent invalid JSON`, { cause });
	}
}

/** Maps an upstream body with a core mapper; any shape problem becomes a 502. */
export function mapOrFail<T>(name: UpstreamName, map: () => T): T {
	try {
		return map();
	} catch (cause) {
		if (cause instanceof ApiError) throw cause;
		throw new ApiError('upstream_error', `Unexpected response shape from ${name}`, { cause });
	}
}

/** Throws a 502 unless `value` is a plain object. */
export function expectObject(name: UpstreamName, value: unknown): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value))
		throw new ApiError('upstream_error', `Unexpected response shape from ${name}`);
	return value as Record<string, unknown>;
}
