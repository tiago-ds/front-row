import type { ApiErrorBody, Artist, Catalog, Page, Setlist } from '@front-row/core';
import { reset } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_IDS } from '../../fixtures/index';
import { CATALOG_KV_PREFIX } from '../src/cache';

/** Requests the worker (mock mode, as configured in vitest.config.ts). */
const get = (path: string, init?: RequestInit) =>
	exports.default.fetch(new Request(`http://worker.test${path}`, init));

const MARE = FIXTURE_IDS.mareAlta;
const UNKNOWN = '11111111-2222-4333-8444-555555555555';

const errorCode = async (res: Response) => ((await res.json()) as ApiErrorBody).error.code;

afterEach(async () => {
	await reset();
});

describe('GET /api/artists?q=', () => {
	it('filters fixture artists by name, accent and case insensitive', async () => {
		const res = await get('/api/artists?q=mare%20ALTA');
		expect(res.status).toBe(200);
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=86400');
		const page = (await res.json()) as Page<Artist>;
		expect(page).toMatchObject({ page: 1, itemsPerPage: 30, total: 2 });
		expect(page.items.map((a) => a.name)).toEqual(['Maré Alta', 'Maré Alta Cover Band']);
		expect(page.items[0]).toEqual({
			mbid: MARE,
			name: 'Maré Alta',
			sortName: 'Maré Alta',
			disambiguation: 'Brazilian indie band from Niterói',
			url: 'https://www.setlist.fm/setlists/mare-alta-3f8a2c1e.html'
		});
	});

	it('returns an empty page when nothing matches', async () => {
		const res = await get('/api/artists?q=zzz-nobody');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ items: [], page: 1, itemsPerPage: 30, total: 0 });
	});

	it.each(['', '?q=', '?q=%20%20', `?q=a&page=0`, '?q=a&page=501', '?q=a&page=1.5', '?q=a&page=x'])(
		'rejects %s with 400',
		async (query) => {
			const res = await get(`/api/artists${query}`);
			expect(res.status).toBe(400);
			expect(await errorCode(res)).toBe('bad_request');
			expect(res.headers.get('Cache-Control')).toBe('no-store');
		}
	);
});

describe('GET /api/artists/:mbid', () => {
	it('returns the artist', async () => {
		const res = await get(`/api/artists/${MARE}`);
		expect(res.status).toBe(200);
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=604800');
		expect(((await res.json()) as Artist).name).toBe('Maré Alta');
	});

	it('accepts an upper-case mbid', async () => {
		const res = await get(`/api/artists/${MARE.toUpperCase()}`);
		expect(((await res.json()) as Artist).mbid).toBe(MARE);
	});

	it('answers 404 for an unknown artist and 400 for a bad mbid', async () => {
		const missing = await get(`/api/artists/${UNKNOWN}`);
		expect(missing.status).toBe(404);
		expect(await errorCode(missing)).toBe('not_found');
		const bad = await get('/api/artists/not-a-uuid');
		expect(bad.status).toBe(400);
	});
});

describe('GET /api/artists/:mbid/setlists', () => {
	it('returns mapped setlists, 20 per page, newest first', async () => {
		const res = await get(`/api/artists/${MARE}/setlists`);
		expect(res.status).toBe(200);
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600');
		const page = (await res.json()) as Page<Setlist>;
		expect(page).toMatchObject({ page: 1, itemsPerPage: 20, total: 63 });
		expect(page.items).toHaveLength(20);
		const played = page.items.find((s) => s.songs.length > 0);
		expect(played?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(played?.songs[0]).toMatchObject({ key: expect.any(String), encore: 0 });
		const dates = page.items.map((s) => s.date);
		expect([...dates].sort().reverse()).toEqual(dates);
	});

	it('caches later pages for an hour too, so pages never drift apart', async () => {
		const res = await get(`/api/artists/${MARE}/setlists?page=4`);
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600');
		const page = (await res.json()) as Page<Setlist>;
		expect(page.page).toBe(4);
		expect(page.items).toHaveLength(3);
	});

	it('answers 404 for an unknown artist or a page past the end', async () => {
		expect((await get(`/api/artists/${UNKNOWN}/setlists`)).status).toBe(404);
		expect((await get(`/api/artists/${MARE}/setlists?page=5`)).status).toBe(404);
	});

	it('validates mbid and page', async () => {
		expect((await get('/api/artists/123/setlists')).status).toBe(400);
		expect((await get(`/api/artists/${MARE}/setlists?page=-1`)).status).toBe(400);
	});
});

describe('GET /api/users/:userId/attended', () => {
	it('returns the attended setlists', async () => {
		const res = await get('/api/users/demo-fan/attended');
		expect(res.status).toBe(200);
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600');
		const page = (await res.json()) as Page<Setlist>;
		expect(page.total).toBe(page.items.length);
		expect(page.items.length).toBeGreaterThan(0);
	});

	it('answers 404 for an unknown user and 400 for a bad user id', async () => {
		const missing = await get('/api/users/nobody/attended');
		expect(missing.status).toBe(404);
		expect(await errorCode(missing)).toBe('not_found');
		expect((await get('/api/users/bad%20name/attended')).status).toBe(400);
		expect((await get('/api/users/demo-fan/attended?page=999')).status).toBe(400);
	});
});

describe('GET /api/artists/:mbid/catalog', () => {
	it('builds the studio catalog from MusicBrainz fixtures', async () => {
		const res = await get(`/api/artists/${MARE}/catalog`);
		expect(res.status).toBe(200);
		expect(res.headers.get('Cache-Control')).toBe('public, max-age=2592000');
		expect(res.headers.get('X-Cache')).toBe('MISS');
		const catalog = (await res.json()) as Catalog;
		expect(catalog.artistMbid).toBe(MARE);
		expect(catalog.albums.length).toBeGreaterThan(0);
		expect(catalog.albums.map((a) => a.title)).not.toContain('Ao Vivo');
		const years = catalog.albums.map((a) => a.year ?? 0);
		expect([...years].sort((a, b) => a - b)).toEqual(years);
		const keys = catalog.albums.flatMap((a) => a.tracks.map((t) => t.key));
		expect(new Set(keys).size).toBe(keys.length);
	});

	it('stores the catalog in KV under a versioned key and reuses it', async () => {
		const first = (await (await get(`/api/artists/${MARE}/catalog`)).json()) as Catalog;
		const { keys } = await env.CATALOG.list({ prefix: `${CATALOG_KV_PREFIX}:` });
		expect(keys).toHaveLength(1);
		expect(keys[0]?.name.endsWith(`:${MARE}`)).toBe(true);

		const again = await get(`/api/artists/${MARE}/catalog`);
		expect(again.headers.get('X-Cache')).toBe('HIT');
		expect(((await again.json()) as Catalog).builtAt).toBe(first.builtAt);
	});

	it('serves whatever is stored in KV without rebuilding', async () => {
		await get(`/api/artists/${MARE}/catalog`);
		const [key] = (await env.CATALOG.list({ prefix: CATALOG_KV_PREFIX })).keys;
		const stored: Catalog = { artistMbid: MARE, albums: [], builtAt: new Date().toISOString() };
		await env.CATALOG.put(key!.name, JSON.stringify(stored));
		expect(await (await get(`/api/artists/${MARE}/catalog`)).json()).toEqual(stored);
	});

	it('answers 404 for an artist unknown to MusicBrainz and does not store it', async () => {
		const res = await get(`/api/artists/${UNKNOWN}/catalog`);
		expect(res.status).toBe(404);
		expect((await env.CATALOG.list()).keys).toHaveLength(0);
	});
});

describe('HTTP cache', () => {
	it('serves the second identical request from the cache', async () => {
		const first = await get(`/api/artists/${MARE}`);
		expect(first.headers.get('X-Cache')).toBe('MISS');
		await first.arrayBuffer();
		const second = await get(`/api/artists/${MARE}`);
		expect(second.headers.get('X-Cache')).toBe('HIT');
		expect(second.headers.get('Cache-Control')).toBe('public, max-age=604800');
		expect(((await second.json()) as Artist).name).toBe('Maré Alta');
	});

	it('normalises the key: default page, parameter order, unknown parameters, query case', async () => {
		await (await get(`/api/artists/${MARE}/setlists`)).arrayBuffer();
		const same = await get(`/api/artists/${MARE.toUpperCase()}/setlists?utm=x&page=1`);
		expect(same.headers.get('X-Cache')).toBe('HIT');
		await same.arrayBuffer();

		await (await get('/api/artists?q=Neblina&page=1')).arrayBuffer();
		const search = await get('/api/artists?page=1&q=%20neblina%20');
		expect(search.headers.get('X-Cache')).toBe('HIT');
		await search.arrayBuffer();
	});

	it('never caches errors', async () => {
		await (await get(`/api/artists/${UNKNOWN}`)).arrayBuffer();
		const again = await get(`/api/artists/${UNKNOWN}`);
		expect(again.status).toBe(404);
		expect(again.headers.get('X-Cache')).toBeNull();
		expect(again.headers.get('Cache-Control')).toBe('no-store');
		await again.arrayBuffer();
	});

	it('keeps CORS out of the cached entry', async () => {
		const origin = 'http://localhost:5173';
		await (await get(`/api/artists/${MARE}`, { headers: { Origin: origin } })).arrayBuffer();
		const other = await get(`/api/artists/${MARE}`, {
			headers: { Origin: 'https://evil.example' }
		});
		expect(other.headers.get('X-Cache')).toBe('HIT');
		expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
		await other.arrayBuffer();
	});
});

describe('CORS', () => {
	const allowed = 'https://frontrow.tiago-campelo.dev';

	it('answers preflight for allowed origins only', async () => {
		const preflight = (origin: string) =>
			get(`/api/artists/${MARE}`, {
				method: 'OPTIONS',
				headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' }
			});
		const ok = await preflight(allowed);
		expect(ok.status).toBe(204);
		expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(allowed);
		expect(ok.headers.get('Access-Control-Allow-Methods')).toContain('GET');
		const denied = await preflight('https://evil.example');
		expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull();
	});

	it('adds CORS and exposes Retry-After on data and error responses', async () => {
		for (const path of [`/api/artists/${MARE}`, '/api/artists?q=', `/api/artists/${UNKNOWN}`]) {
			const res = await get(path, { headers: { Origin: allowed } });
			expect(res.headers.get('Access-Control-Allow-Origin')).toBe(allowed);
			expect(res.headers.get('Access-Control-Expose-Headers')).toContain('Retry-After');
			await res.arrayBuffer();
		}
	});
});
