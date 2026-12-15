import type { ApiErrorBody, Artist, Catalog, Page, Setlist } from '@front-row/core';
import { reset } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_IDS } from '../../fixtures/index';
import { createApp, MUSICBRAINZ_INTERVAL_MS } from '../src/app';
import type { UpstreamFetch } from '../src/upstream/http';
import { mockFetch } from '../src/upstream/mock';
import { MUSICBRAINZ_USER_AGENT } from '../src/upstream/musicbrainz';

/** A fake key: these tests never reach the network. */
const FAKE_KEY = 'test-key-not-real';
const MARE = FIXTURE_IDS.mareAlta;

/**
 * Live-mode worker whose upstream `fetch` is a stub: `respond` decides every answer
 * (default: the fixtures), every request is recorded and sleeps return at once.
 */
function liveWorker(respond: UpstreamFetch = mockFetch, envOverrides: Partial<typeof env> = {}) {
	const requests: Request[] = [];
	const sleeps: number[] = [];
	const app = createApp({
		fetch: async (request) => {
			requests.push(request);
			return respond(request);
		},
		sleep: async (ms) => {
			sleeps.push(ms);
		}
	});
	const liveEnv = { ...env, MOCK_UPSTREAM: '0', SETLISTFM_API_KEY: FAKE_KEY, ...envOverrides };
	const get = (path: string) =>
		app.fetch(new Request(`http://worker.test${path}`), liveEnv) as Promise<Response>;
	return { get, requests, sleeps };
}

const status = (code: number, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify({ code, status: 'x', message: 'x' }), { status: code, headers });

const errorOf = async (res: Response) => ((await res.json()) as ApiErrorBody).error;

afterEach(async () => {
	await reset();
});

describe('setlist.fm client (live mode, stubbed fetch)', () => {
	it('sends the API key and Accept header to the right URL', async () => {
		const { get, requests } = liveWorker();
		const res = await get(`/api/artists/${MARE}`);
		expect(res.status).toBe(200);
		expect(((await res.json()) as Artist).name).toBe('Maré Alta');
		expect(requests).toHaveLength(1);
		const [request] = requests;
		expect(request?.url).toBe(`https://api.setlist.fm/rest/1.0/artist/${MARE}`);
		expect(request?.headers.get('x-api-key')).toBe(FAKE_KEY);
		expect(request?.headers.get('Accept')).toBe('application/json');
	});

	it('maps route parameters to setlist.fm query parameters', async () => {
		const { get, requests } = liveWorker();
		await (await get('/api/artists?q=Mar%C3%A9&page=2')).arrayBuffer();
		await (await get(`/api/artists/${MARE}/setlists?page=3`)).arrayBuffer();
		await (await get('/api/users/demo-fan/attended')).arrayBuffer();
		const urls = requests.map((r) => new URL(r.url));
		expect(urls[0]?.pathname).toBe('/rest/1.0/search/artists');
		expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
			artistName: 'maré',
			p: '2',
			sort: 'relevance'
		});
		expect(urls[1]?.toString()).toBe(`https://api.setlist.fm/rest/1.0/artist/${MARE}/setlists?p=3`);
		expect(urls[2]?.toString()).toBe('https://api.setlist.fm/rest/1.0/user/demo-fan/attended?p=1');
	});

	it('maps the upstream page to domain types', async () => {
		const { get } = liveWorker();
		const page = (await (await get(`/api/artists/${MARE}/setlists`)).json()) as Page<Setlist>;
		expect(page).toMatchObject({ page: 1, itemsPerPage: 20, total: 63 });
		expect(page.items[0]).toHaveProperty('venue.city.countryCode');
	});

	it('turns an empty search (setlist.fm 404) into an empty page', async () => {
		const { get } = liveWorker(async () => status(404));
		expect(await (await get('/api/artists?q=nothing')).json()).toEqual({
			items: [],
			page: 1,
			itemsPerPage: 30,
			total: 0
		});
	});

	it.each([
		[404, 404, 'not_found'],
		[400, 502, 'upstream_error'],
		[401, 502, 'upstream_error'],
		[500, 502, 'upstream_error'],
		[503, 502, 'upstream_error']
	])('maps upstream %i to %i %s', async (upstream, expected, code) => {
		const { get } = liveWorker(async () => status(upstream));
		const res = await get(`/api/artists/${MARE}`);
		expect(res.status).toBe(expected);
		expect((await errorOf(res)).code).toBe(code);
		expect(res.headers.get('Cache-Control')).toBe('no-store');
	});

	it.each([
		['invalid JSON', () => new Response('<html>', { status: 200 })],
		['an unexpected shape', () => Response.json({ setlist: 'nope' })],
		[
			'an unparseable date',
			() =>
				Response.json({
					page: 1,
					itemsPerPage: 20,
					total: 1,
					setlist: [{ id: 'x', eventDate: '2024/01/01', url: '', artist: {}, venue: {} }]
				})
		],
		['a network failure', () => Promise.reject(new TypeError('network down'))]
	])('answers 502 for %s', async (_, respond) => {
		const { get } = liveWorker(async () => respond());
		const res = await get(`/api/artists/${MARE}/setlists`);
		expect(res.status).toBe(502);
		expect((await errorOf(res)).code).toBe('upstream_error');
	});

	it('retries a 429 once after 1 s and succeeds', async () => {
		let calls = 0;
		const { get, sleeps, requests } = liveWorker(async (request) =>
			calls++ === 0 ? status(429) : mockFetch(request)
		);
		const res = await get(`/api/artists/${MARE}`);
		expect(res.status).toBe(200);
		expect(requests).toHaveLength(2);
		expect(sleeps).toEqual([1000]);
	});

	it('answers 429 with Retry-After when the retry is rate limited too', async () => {
		const { get, requests } = liveWorker(async () => status(429, { 'Retry-After': '30' }));
		const res = await get(`/api/artists/${MARE}`);
		expect(res.status).toBe(429);
		expect(res.headers.get('Retry-After')).toBe('30');
		expect((await errorOf(res)).code).toBe('rate_limited');
		expect(requests).toHaveLength(2);

		const noHeader = liveWorker(async () => status(429));
		const res2 = await noHeader.get(`/api/artists/${MARE}/setlists`);
		expect(res2.headers.get('Retry-After')).toBe('1');
		await res2.arrayBuffer();
	});

	it('answers 500 without calling upstream when the key is missing', async () => {
		const { get, requests } = liveWorker(mockFetch, { SETLISTFM_API_KEY: undefined });
		const res = await get(`/api/artists/${MARE}`);
		expect(res.status).toBe(500);
		expect((await errorOf(res)).code).toBe('internal_error');
		expect(requests).toHaveLength(0);
	});

	it('serves a cache hit without calling upstream, and never caches errors', async () => {
		let fail = true;
		const { get, requests } = liveWorker(async (request) =>
			fail ? status(500) : mockFetch(request)
		);
		expect((await get(`/api/artists/${MARE}`)).status).toBe(502);
		fail = false;
		const ok = await get(`/api/artists/${MARE}`);
		expect(ok.status).toBe(200);
		expect(ok.headers.get('X-Cache')).toBe('MISS');
		await ok.arrayBuffer();
		const hit = await get(`/api/artists/${MARE}`);
		expect(hit.headers.get('X-Cache')).toBe('HIT');
		await hit.arrayBuffer();
		expect(requests).toHaveLength(2);
	});
});

describe('MusicBrainz catalog (live mode, stubbed fetch)', () => {
	it('sends the User-Agent and fmt=json, spaces requests and pages with limit/offset', async () => {
		const { get, requests, sleeps } = liveWorker();
		const res = await get(`/api/artists/${MARE}/catalog`);
		expect(res.status).toBe(200);
		const catalog = (await res.json()) as Catalog;
		expect(catalog.albums.length).toBeGreaterThan(0);

		for (const request of requests) {
			const url = new URL(request.url);
			expect(url.origin).toBe('https://musicbrainz.org');
			expect(request.headers.get('User-Agent')).toBe(MUSICBRAINZ_USER_AGENT);
			expect(request.headers.get('x-api-key')).toBeNull();
			expect(url.searchParams.get('fmt')).toBe('json');
			expect(url.searchParams.get('limit')).toBe('100');
			expect(url.searchParams.get('offset')).toBe('0');
		}
		const [groups, ...releases] = requests.map((r) => new URL(r.url));
		expect(groups?.pathname).toBe('/ws/2/release-group');
		expect(groups?.searchParams.get('artist')).toBe(MARE);
		expect(groups?.searchParams.get('type')).toBe('album|ep');
		for (const url of releases) {
			expect(url.pathname).toBe('/ws/2/release');
			expect(url.searchParams.get('inc')).toBe('recordings');
		}
		// Only studio groups are browsed; one pause between each pair of requests.
		expect(releases).toHaveLength(catalog.albums.length);
		expect(sleeps).toEqual(Array(requests.length - 1).fill(MUSICBRAINZ_INTERVAL_MS));
	});

	it('follows offset paging until the count is reached', async () => {
		const group = (i: number) => ({
			id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
			title: `Album ${i}`,
			'primary-type': 'Album',
			'secondary-types': ['Live'],
			'first-release-date': '2020'
		});
		const { get, requests } = liveWorker(async (request) => {
			const offset = Number(new URL(request.url).searchParams.get('offset'));
			const size = offset === 0 ? 100 : 30;
			return Response.json({
				'release-group-count': 130,
				'release-group-offset': offset,
				'release-groups': Array.from({ length: size }, (_, i) => group(offset + i))
			});
		});
		const res = await get(`/api/artists/${MARE}/catalog`);
		expect(res.status).toBe(200);
		expect(requests.map((r) => new URL(r.url).searchParams.get('offset'))).toEqual(['0', '100']);
		expect(((await res.json()) as Catalog).albums).toEqual([]);
	});

	it('maps a MusicBrainz 503 to 429 after one retry, and does not store anything', async () => {
		const { get, requests } = liveWorker(async () => status(503));
		const res = await get(`/api/artists/${MARE}/catalog`);
		expect(res.status).toBe(429);
		expect(res.headers.get('Retry-After')).toBe('1');
		await res.arrayBuffer();
		expect(requests).toHaveLength(2);
		expect((await env.CATALOG.list()).keys).toHaveLength(0);
	});

	it('reuses the KV catalog without calling MusicBrainz again', async () => {
		const { get, requests } = liveWorker();
		await (await get(`/api/artists/${MARE}/catalog`)).arrayBuffer();
		const count = requests.length;
		const again = await get(`/api/artists/${MARE}/catalog`);
		expect(again.headers.get('X-Cache')).toBe('HIT');
		await again.arrayBuffer();
		expect(requests).toHaveLength(count);
		const { keys } = await env.CATALOG.list();
		expect(keys.map((k) => k.name)).toEqual([`catalog:v2:live:${MARE}`]);
	});
});
