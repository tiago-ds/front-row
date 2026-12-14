import { expect, type Page } from '@playwright/test';

/** Maré Alta, the fixture artist with 63 setlists (see `fixtures/index.ts`). */
export const MARE_ALTA = '3f8a2c1e-5b7d-4e9a-8c6f-2d1b0a9e7c54';

/** Maré Alta Cover Band: known to setlist.fm, but without any setlist. */
export const MARE_ALTA_COVER_BAND = '0e9d8c7b-6a5f-4e3d-9c1b-0a9f8e7d6c5b';

/** Collects console errors and uncaught exceptions of a page, to assert there were none. */
export function watchErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('pageerror', (error) => errors.push(error.message));
	return errors;
}

/** Imports the `demo-fan` attended list on /me and waits until the overview shows. */
export async function importDemoFan(page: Page): Promise<void> {
	await page.goto('/me');
	await page
		.getByLabel(/setlist\.fm username/i)
		.first()
		.fill('demo-fan');
	await page
		.getByRole('button', { name: /^import$/i })
		.first()
		.click();
	await expect(page.getByRole('heading', { name: /^artists$/i })).toBeVisible();
}
