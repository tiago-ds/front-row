import type { Catalog } from '@front-row/core';
import type { Context } from 'hono';
import type { AppEnv } from './env';

/** Seconds in an hour and a day, for the TTL table. */
export const HOUR = 3600;
/** Seconds in a day. */
export const DAY = 24 * HOUR;

/** Cache TTLs (seconds) from SPEC.md "Worker API". */
export const TTL = {
	search: DAY,
	artist: 7 * DAY,
	// One TTL for every page: pages are newest first, so pages cached at different times would
	// shift against each other and drop or repeat shows at their boundaries.
	setlists: HOUR,
	attended: HOUR,
	catalog: 30 * DAY
} as const;

/** Bump when the shape of cached responses changes, so old entries are ignored. */
// v2: setlists split medleys into their songs (splitMedley).
const CACHE_VERSION = 'v2';

/** Bump when the stored `Catalog` format changes; old KV entries are then rebuilt. */
// v2: albums claim songs before EPs and empty releases are dropped (see buildCatalog).
export const CATALOG_KV_PREFIX = 'catalog:v2';

/** Header telling whether a response came from the cache (`HIT`) or upstream (`MISS`). */
export const CACHE_STATUS_HEADER = 'X-Cache';

/**
 * Cache API key of a route: the request origin, a versioned and mode-specific prefix, the
 * canonical `path` and only the given (already validated) parameters, sorted. Equivalent
 * requests (`?page=1` or no page, extra or reordered parameters, upper-case mbid) share one entry.
 */
export function cacheKey(
	c: Context<AppEnv>,
	path: string,
	params: Record<string, string | number> = {}
): Request {
	const { origin } = new URL(c.req.url);
	const key = new URL(`${origin}/__cache/${CACHE_VERSION}/${c.var.cacheNamespace}${path}`);
	for (const name of Object.keys(params).sort()) key.searchParams.set(name, String(params[name]));
	return new Request(key.toString(), { method: 'GET' });
}

const jsonResponse = (body: string, maxAge: number): Response =>
	new Response(body, {
		headers: {
			'Content-Type': 'application/json; charset=UTF-8',
			'Cache-Control': `public, max-age=${maxAge}`
		}
	});

const withCacheStatus = (response: Response, status: 'HIT' | 'MISS'): Response => {
	// Copy so headers are mutable (CORS is added later by the middleware).
	const copy = new Response(response.body, response);
	copy.headers.set(CACHE_STATUS_HEADER, status);
	return copy;
};

/**
 * Serves a JSON route through the Cache API: a hit is returned as is; on a miss `produce` runs,
 * and its result is stored for `ttl` seconds and returned with a matching `Cache-Control`.
 * Errors thrown by `produce` propagate and are never cached.
 */
export async function cachedJson(
	c: Context<AppEnv>,
	key: Request,
	ttl: number,
	produce: () => Promise<unknown>
): Promise<Response> {
	const cache = caches.default;
	const hit = await cache.match(key);
	if (hit) return withCacheStatus(hit, 'HIT');

	const response = jsonResponse(JSON.stringify(await produce()), ttl);
	await cache.put(key, response.clone());
	return withCacheStatus(response, 'MISS');
}

/**
 * Serves an artist's catalog from the `CATALOG` KV namespace, building and storing it for
 * 30 days on a miss. `Cache-Control` max-age is the time the stored catalog has left.
 */
export async function cachedCatalog(
	c: Context<AppEnv>,
	mbid: string,
	build: () => Promise<Catalog>
): Promise<Response> {
	const key = `${CATALOG_KV_PREFIX}:${c.var.cacheNamespace}:${mbid}`;
	const stored = await c.env.CATALOG.get(key);
	if (stored !== null) {
		const builtAt = Date.parse((JSON.parse(stored) as Catalog).builtAt);
		const age = Number.isFinite(builtAt) ? Math.floor((Date.now() - builtAt) / 1000) : 0;
		return withCacheStatus(jsonResponse(stored, Math.max(0, TTL.catalog - age)), 'HIT');
	}

	const body = JSON.stringify(await build());
	await c.env.CATALOG.put(key, body, { expirationTtl: TTL.catalog });
	return withCacheStatus(jsonResponse(body, TTL.catalog), 'MISS');
}
