import { Hono } from 'hono';
import { corsMiddleware } from './cors';
import { isMockMode, type AppEnv } from './env';
import { errorResponse, handleError } from './errors';
import { guardMiddleware } from './guard';
import { artists } from './routes/artists';
import { users } from './routes/users';
import { sleep, type UpstreamDeps, type UpstreamFetch } from './upstream/http';
import { SetlistFmClient } from './upstream/setlistfm';
import { mockFetch, mockFingerprint } from './upstream/mock';

/** Minimum gap between MusicBrainz requests of one catalog build (MusicBrainz allows 1/s). */
export const MUSICBRAINZ_INTERVAL_MS = 1100;

/** Overrides of the live upstream layer, for tests. Mock mode ignores `fetch`. */
export interface AppOptions {
	/** Replaces global `fetch` for upstream requests in live mode. */
	fetch?: UpstreamFetch;
	/** Replaces the real sleep (retry back-off and MusicBrainz spacing). */
	sleep?: (ms: number) => Promise<void>;
}

/** Builds the Front Row API (route table from SPEC.md "Worker API"). */
export function createApp(options: AppOptions = {}): Hono<AppEnv> {
	const app = new Hono<AppEnv>();

	app.use('/api/*', corsMiddleware);
	// After CORS, so refusals still carry CORS headers the app can read.
	app.use('/api/*', guardMiddleware);

	app.use('/api/*', async (c, next) => {
		const mock = isMockMode(c.env);
		const upstream: UpstreamDeps = mock
			? { fetch: mockFetch, sleep: options.sleep ?? sleep, musicBrainzIntervalMs: 0 }
			: {
					fetch: options.fetch ?? ((request) => fetch(request)),
					sleep: options.sleep ?? sleep,
					musicBrainzIntervalMs: MUSICBRAINZ_INTERVAL_MS
				};
		c.set('upstream', upstream);
		// The fixture fetcher ignores the key, so mock mode needs none.
		c.set('setlistFm', new SetlistFmClient(upstream, mock ? 'mock' : c.env.SETLISTFM_API_KEY));
		c.set('cacheNamespace', mock ? `mock-${await mockFingerprint()}` : 'live');
		await next();
	});

	/** Liveness check; tells whether the worker runs in mock mode. */
	app.get('/api/health', (c) => c.json({ ok: true, mock: isMockMode(c.env) }));

	app.route('/api/artists', artists);
	app.route('/api/users', users);

	app.notFound((c) => errorResponse(c, 'not_found', `No route for ${c.req.method} ${c.req.path}`));
	app.onError(handleError);
	return app;
}

/** The deployed app, with the real upstream layer. */
export const app = createApp();
