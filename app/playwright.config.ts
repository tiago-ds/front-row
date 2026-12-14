import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end smoke tests (`npm run e2e`): headless Chromium against `npm run dev`, which starts
 * the worker in mock mode (fixtures, no network) and the app. Not part of `npm run check`.
 */
export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: 0,
	reporter: process.env.CI ? 'github' : 'list',
	timeout: 60_000,
	expect: { timeout: 15_000 },
	use: {
		baseURL: 'http://localhost:5173',
		locale: 'en-US',
		trace: 'retain-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		// The root `npm run dev`: worker (mock mode) on :8787 and the app on :5173.
		command: 'npm run dev',
		cwd: '..',
		// The worker is the slower of the two to boot; the app is waited for in the tests' goto.
		url: 'http://localhost:8787/api/health',
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
		stdout: 'ignore',
		stderr: 'pipe'
	}
});
