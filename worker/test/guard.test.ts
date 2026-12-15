import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { Env } from '../src/env';

const app = createApp();
const ORIGIN = 'http://localhost:5173';
const SEARCH = 'http://worker.test/api/artists?q=mare';

/** A fake rate limiter that allows `allowed` calls per key, then refuses. */
const limiter = (allowed: number): RateLimit => {
	const counts = new Map<string, number>();
	return {
		limit: async ({ key }) => {
			const next = (counts.get(key) ?? 0) + 1;
			counts.set(key, next);
			return { success: next <= allowed };
		}
	};
};

const call = (headers: Record<string, string>, overrides: Partial<Env>) =>
	app.fetch(new Request(SEARCH, { headers }), { ...env, ...overrides });

describe('origin check', () => {
	const strict = { REQUIRE_ORIGIN: '1' };

	it('refuses requests without an Origin', async () => {
		const res = await call({}, strict);
		expect(res.status).toBe(403);
		expect(await res.json()).toMatchObject({ error: { code: 'forbidden' } });
	});

	it('refuses requests from other origins', async () => {
		const res = await call({ Origin: 'https://evil.example' }, strict);
		expect(res.status).toBe(403);
	});

	it('serves the allowed origin, with CORS headers', async () => {
		const res = await call({ Origin: ORIGIN }, strict);
		expect(res.status).toBe(200);
		expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
	});

	it('always answers the health check', async () => {
		const res = await app.fetch(new Request('http://worker.test/api/health'), {
			...env,
			...strict
		});
		expect(res.status).toBe(200);
	});

	it('is off unless REQUIRE_ORIGIN is "1"', async () => {
		expect((await call({}, { REQUIRE_ORIGIN: '0' })).status).toBe(200);
	});
});

describe('per-IP rate limit', () => {
	it('answers 429 with Retry-After once an IP is over the limit', async () => {
		const overrides = { RATE_LIMITER: limiter(2) };
		const ip = { 'CF-Connecting-IP': '203.0.113.7', Origin: ORIGIN };
		expect((await call(ip, overrides)).status).toBe(200);
		expect((await call(ip, overrides)).status).toBe(200);
		const limited = await call(ip, overrides);
		expect(limited.status).toBe(429);
		expect(limited.headers.get('Retry-After')).toBe('60');
		expect(limited.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
	});

	it('counts each IP separately', async () => {
		const overrides = { RATE_LIMITER: limiter(1) };
		expect((await call({ 'CF-Connecting-IP': '203.0.113.1' }, overrides)).status).toBe(200);
		expect((await call({ 'CF-Connecting-IP': '203.0.113.2' }, overrides)).status).toBe(200);
	});

	it('skips requests without a client IP', async () => {
		const overrides = { RATE_LIMITER: limiter(0) };
		expect((await call({}, overrides)).status).toBe(200);
	});
});
