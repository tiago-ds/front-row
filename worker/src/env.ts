import type { UpstreamDeps } from './upstream/http';
import type { SetlistFmClient } from './upstream/setlistfm';

/** Bindings, vars and secrets of the worker (see wrangler.jsonc). */
export interface Env {
	/** KV namespace with built MusicBrainz catalogs, keyed by artist mbid. */
	CATALOG: KVNamespace;
	/** Comma-separated origins allowed by CORS. */
	ALLOWED_ORIGINS: string;
	/** "1" serves all upstream data from fixtures/ with no network. */
	MOCK_UPSTREAM: string;
	/** "1" refuses API requests whose `Origin` is missing or not in `ALLOWED_ORIGINS`. */
	REQUIRE_ORIGIN?: string;
	/** Per-IP request limit (Workers Rate Limiting); absent in tests. */
	RATE_LIMITER?: RateLimit;
	/** setlist.fm API key (secret). Not needed in mock mode. */
	SETLISTFM_API_KEY?: string;
}

/** Hono environment type of the app: `c.env` is `Env`, `c.var` holds per-request services. */
export interface AppEnv {
	Bindings: Env;
	Variables: {
		/** Upstream fetch layer (fixtures in mock mode, network otherwise) and timing. */
		upstream: UpstreamDeps;
		/** setlist.fm client over `upstream` (with the API key in live mode). */
		setlistFm: SetlistFmClient;
		/** Cache and KV key namespace: `live`, or `mock-<fixture hash>` in mock mode. */
		cacheNamespace: string;
	};
}

/** True when upstreams must be served from fixtures. */
export const isMockMode = (env: Env): boolean => env.MOCK_UPSTREAM === '1';

/** Alias so the global `Cloudflare.Env` below can extend this module's `Env`. */
type FrontRowEnv = Env;

declare global {
	// eslint-disable-next-line @typescript-eslint/no-namespace
	namespace Cloudflare {
		/** Makes `env` from `cloudflare:workers` and `cloudflare:test` typed as our `Env`. */
		// eslint-disable-next-line @typescript-eslint/no-empty-object-type
		interface Env extends FrontRowEnv {}
		/** Types `exports` from `cloudflare:workers` (used by tests: `exports.default.fetch`). */
		interface GlobalProps {
			mainModule: typeof import('./index');
		}
	}
}
