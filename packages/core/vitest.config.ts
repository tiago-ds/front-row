import { defineConfig } from 'vitest/config';

/** Vitest config for the pure core package (Node environment, no DOM). */
export default defineConfig({
	test: {
		include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
		environment: 'node'
	}
});
