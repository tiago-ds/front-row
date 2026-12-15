import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

/** Tests run inside the Workers runtime (Miniflare) with the bindings from wrangler.jsonc. */
export default defineConfig({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: './wrangler.jsonc' },
			miniflare: {
				// Tests never hit the network: upstreams are served from fixtures/.
				bindings: { MOCK_UPSTREAM: '1', REQUIRE_ORIGIN: '0' }
			}
		})
	],
	test: {
		include: ['test/**/*.test.ts']
	}
});
