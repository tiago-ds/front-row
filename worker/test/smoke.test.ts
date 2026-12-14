import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

const get = (path: string, init?: RequestInit) =>
	exports.default.fetch(new Request(`http://worker.test${path}`, init));

describe('worker skeleton', () => {
	it('answers the health check in mock mode', async () => {
		const res = await get('/api/health');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, mock: true });
	});

	it('returns JSON errors for unknown routes', async () => {
		const res = await get('/api/nope');
		expect(res.status).toBe(404);
		expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
	});

	it('allows only configured origins', async () => {
		const ok = await get('/api/health', { headers: { Origin: 'http://localhost:5173' } });
		expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
		const blocked = await get('/api/health', { headers: { Origin: 'https://evil.example' } });
		expect(blocked.headers.get('Access-Control-Allow-Origin')).toBeNull();
	});
});
