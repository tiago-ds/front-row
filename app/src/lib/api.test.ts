import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE, ApiRequestError, getArtistSetlists, searchArtists } from './api.ts';

const json = (body: unknown, init: ResponseInit = {}) =>
	new Response(JSON.stringify(body), {
		headers: { 'Content-Type': 'application/json' },
		...init
	});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('api client', () => {
	it('builds route URLs with query parameters', async () => {
		const fetch = vi.fn(async () => json({ items: [], page: 2, itemsPerPage: 30, total: 0 }));
		vi.stubGlobal('fetch', fetch);
		await searchArtists('Maré Alta', 2);
		expect(String((fetch.mock.calls[0] as unknown[])[0])).toBe(
			`${API_BASE}/api/artists?q=Mar%C3%A9+Alta&page=2`
		);
	});

	it('turns worker error bodies into ApiRequestError', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				json(
					{ error: { code: 'rate_limited', message: 'Slow down' } },
					{ status: 429, headers: { 'Retry-After': '3' } }
				)
			)
		);
		const error = await getArtistSetlists('3f8a2c1e-5b7d-4e9a-8c6f-2d1b0a9e7c54').catch((e) => e);
		expect(error).toBeInstanceOf(ApiRequestError);
		expect(error).toMatchObject({ status: 429, code: 'rate_limited', retryAfter: 3 });
	});

	it('reports network failures with status 0', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('fetch failed');
			})
		);
		await expect(searchArtists('x')).rejects.toMatchObject({ status: 0, code: 'network_error' });
	});

	it('reads a setlists 404 as an artist without setlists', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				json({ error: { code: 'not_found', message: 'Not found' } }, { status: 404 })
			)
		);
		await expect(getArtistSetlists('3f8a2c1e-5b7d-4e9a-8c6f-2d1b0a9e7c54')).resolves.toEqual({
			items: [],
			page: 1,
			itemsPerPage: 20,
			total: 0
		});
	});
});
