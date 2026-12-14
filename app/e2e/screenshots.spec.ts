import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { MARE_ALTA, importDemoFan } from './helpers.ts';

/**
 * Full-page screenshots of every page at desktop and phone widths, for visual review.
 * Runs only when `SHOTS_DIR` is set: `SHOTS_DIR=/tmp/shots npm run e2e -- screenshots`.
 */
const dir = process.env.SHOTS_DIR;
test.skip(!dir, 'set SHOTS_DIR to take screenshots');

const widths = [
	{ name: 'desktop', width: 1280, height: 900 },
	{ name: 'mobile', width: 390, height: 844 }
];

async function shoot(page: Page, name: string) {
	// Let charts measure their container and fonts settle.
	await page.waitForLoadState('networkidle');
	await page.waitForTimeout(400);
	for (const { name: size, width, height } of widths) {
		await page.setViewportSize({ width, height });
		await page.waitForTimeout(300);
		await page.screenshot({ path: join(dir!, `${name}-${size}.png`), fullPage: true });
	}
}

test('screenshots', async ({ page }) => {
	test.setTimeout(240_000);
	mkdirSync(dir!, { recursive: true });

	await page.goto('/');
	await shoot(page, '01-home');
	await page.goto('/?q=mare+alta#search');
	await page
		.getByRole('link', { name: /Maré Alta/ })
		.first()
		.waitFor();
	await shoot(page, '02-search');

	await page.goto(`/artist/${MARE_ALTA}`);
	await page.locator('#chances').waitFor();
	await shoot(page, '03-tonight');
	await page.goto(`/artist/${MARE_ALTA}/history`);
	await page.locator('main h2').first().waitFor();
	await shoot(page, '04-history');

	await page.goto('/me');
	await page.getByRole('heading', { level: 1 }).waitFor();
	await shoot(page, '05-me-empty');
	await importDemoFan(page);
	await shoot(page, '06-me');

	await page.goto(`/me/artist/${MARE_ALTA}`);
	await page.locator('#luck').waitFor();
	await page
		.getByText(/no luck data|than|%/)
		.first()
		.waitFor();
	await shoot(page, '07-me-artist');

	await page.goto('/me/compare');
	await page.getByLabel(/friend/i).fill('friend-fan');
	await page.getByRole('button', { name: /^compare$/i }).click();
	await page.getByText(/both/i).first().waitFor();
	await shoot(page, '08-me-compare');

	await page.goto('/');
	await page.getByRole('button', { name: /portugu/i }).click();
	await page.waitForLoadState('networkidle');
	await page.goto(`/artist/${MARE_ALTA}`);
	await page.locator('#chances').waitFor();
	await shoot(page, '09-tonight-pt');
	await page.goto(`/me/artist/${MARE_ALTA}`);
	await page.locator('#luck').waitFor();
	await shoot(page, '10-me-artist-pt');
});
