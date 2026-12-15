import type { MiddlewareHandler } from 'hono';
import { allowedOrigins } from './cors';
import type { AppEnv } from './env';
import { ApiError } from './errors';

/** Seconds a client is told to wait after hitting the per-IP limit (the limit's period). */
export const RATE_LIMIT_RETRY_AFTER = '60';

/**
 * Protects the setlist.fm key's daily quota from abuse. The API is public by nature (its URL
 * ships in the app), so this limits damage rather than locking it:
 *
 * - With `REQUIRE_ORIGIN=1`, requests must carry an allowed `Origin`. Browsers always send it on
 *   the app's cross-origin calls; scripts can forge it, so this only stops casual use.
 * - With a `RATE_LIMITER` binding, each client IP (`CF-Connecting-IP`) gets a fixed number of
 *   requests per minute (see wrangler.jsonc). Requests without that header (local tests) skip it.
 *
 * The health check and CORS preflights are always let through.
 */
export const guardMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
	if (c.req.method === 'OPTIONS' || c.req.path === '/api/health') return next();

	if (c.env.REQUIRE_ORIGIN === '1') {
		const origin = c.req.header('Origin');
		if (!origin || !allowedOrigins(c.env.ALLOWED_ORIGINS).includes(origin)) {
			throw new ApiError('forbidden', 'This API only serves the Front Row app');
		}
	}

	const ip = c.req.header('CF-Connecting-IP');
	if (c.env.RATE_LIMITER && ip) {
		const { success } = await c.env.RATE_LIMITER.limit({ key: ip });
		if (!success) {
			throw new ApiError('rate_limited', 'Too many requests from this address, try again soon', {
				headers: { 'Retry-After': RATE_LIMIT_RETRY_AFTER }
			});
		}
	}

	return next();
};
