import { cors } from 'hono/cors';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from './env';

/** Origins from the comma-separated `ALLOWED_ORIGINS` var. */
export const allowedOrigins = (value: string | undefined): string[] =>
	(value ?? '')
		.split(',')
		.map((origin) => origin.trim())
		.filter(Boolean);

/** CORS for GET requests from the origins in `ALLOWED_ORIGINS` only. */
export const corsMiddleware: MiddlewareHandler<AppEnv> = (c, next) =>
	cors({
		origin: (origin) => (allowedOrigins(c.env.ALLOWED_ORIGINS).includes(origin) ? origin : null),
		allowMethods: ['GET', 'OPTIONS'],
		exposeHeaders: ['Retry-After'],
		maxAge: 86400
	})(c, next);
