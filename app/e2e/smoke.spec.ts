import { statSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { MARE_ALTA, MARE_ALTA_COVER_BAND, importDemoFan, watchErrors } from './helpers.ts';

/**
 * Smoke tests over every route with the mock worker's fixtures: key content renders and the
 * console stays free of errors.
 */

test('home: search finds Maré Alta and opens its Tonight page', async ({ page }) => {
	const errors = watchErrors(page);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await page.getByRole('searchbox', { name: /search an artist/i }).fill('mare alta');
	await page.getByRole('button', { name: /^search$/i }).click();
	await expect(page).toHaveURL(/\?q=mare\+alta/);
	await page.getByRole('link', { name: /^Maré Alta Brazilian/ }).click();
	await expect(page).toHaveURL(new RegExp(`/artist/${MARE_ALTA}$`));
	await expect(page.getByRole('heading', { level: 1, name: 'Maré Alta' })).toBeVisible();
	expect(errors).toEqual([]);
});

test('artist Tonight renders every statistic', async ({ page }) => {
	const errors = watchErrors(page);
	await page.goto(`/artist/${MARE_ALTA}`);
	await expect(page.getByText(/all 63 shows are loaded/i)).toBeVisible();
	await expect(page.getByRole('heading', { level: 2, name: /farol tour/i })).toBeVisible();
	for (const id of ['chances', 'likely', 'positions', 'variation', 'events', 'regional'])
		await expect(page.locator(`section#${id} h2`)).toBeVisible();
	await expect(page.locator('section#events')).toContainText('Maré Cheia');
	await expect(page.locator('section#regional')).toContainText('Itapuã');
	await expect(page.getByText(/couldn't|could not compute/i)).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Artists' })).toHaveAttribute('aria-current', 'page');
	expect(errors).toEqual([]);
});

test('artist History renders the catalog statistics', async ({ page }) => {
	const errors = watchErrors(page);
	await page.goto(`/artist/${MARE_ALTA}`);
	await page.getByRole('link', { name: /^history$/i }).click();
	await expect(page).toHaveURL(new RegExp(`/artist/${MARE_ALTA}/history$`));
	await expect(page.getByRole('img', { name: /albums on stage/i })).toBeVisible();
	await expect(page.getByText(/studio songs? (was|were) never played live/i)).toBeVisible();
	await expect(page.getByText(/is the most played song/i)).toBeVisible();
	await expect(page.getByText(/is the most played cover/i)).toBeVisible();
	expect(errors).toEqual([]);
});

test('an unknown artist shows a not-found message', async ({ page }) => {
	await page.goto('/artist/00000000-0000-4000-8000-000000000000');
	await expect(page.getByText(/artist not found/i)).toBeVisible();
});

test('an artist without setlists (a 404 upstream) shows an empty state, not an error', async ({
	page
}) => {
	const errors = watchErrors(page);
	await page.goto(`/artist/${MARE_ALTA_COVER_BAND}`);
	await expect(page.getByText(/no setlists yet/i)).toBeVisible();
	await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
	// The browser logs the 404 response itself; nothing else may fail.
	expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
});

test('I Was There: empty, import demo-fan, artist page and comparison', async ({ page }) => {
	const errors = watchErrors(page);
	await page.goto('/me');
	await expect(page.getByText(/no shows yet/i)).toBeVisible();
	await expect(page.getByRole('link', { name: 'I Was There' })).toHaveAttribute(
		'aria-current',
		'page'
	);

	await importDemoFan(page);
	await expect(page.getByText('Shows', { exact: true }).first()).toBeVisible();
	await expect(page.getByRole('heading', { name: /where and when/i })).toBeVisible();
	await expect(page.getByRole('img', { name: /where you saw your shows/i })).toBeVisible();
	await expect(page.getByRole('heading', { name: /first times/i })).toBeVisible();
	await expect(page.getByRole('heading', { name: /^moments$/i })).toBeVisible();
	await expect(
		page
			.locator('section[aria-labelledby="moments"] li')
			.filter({ hasText: /live debut/i })
			.first()
	).toBeVisible({ timeout: 30_000 });

	await page
		.getByRole('link', { name: /^Maré Alta/ })
		.first()
		.click();
	await expect(page).toHaveURL(new RegExp(`/me/artist/${MARE_ALTA}$`));
	await expect(page.getByText(/songs heard/i).first()).toBeVisible();
	await expect(page.getByText(/all 63 shows are loaded/i)).toBeVisible();
	await expect(page.locator('section[aria-labelledby="wishlist"] li').first()).toBeVisible();
	await expect(page.locator('section[aria-labelledby="luck"] li').first()).toBeVisible();
	await expect(page.locator('section[aria-labelledby="nights"] li').first()).toBeVisible();

	await page.goto('/me/compare');
	await page.getByLabel(/friend's setlist\.fm username/i).fill('friend-fan');
	await page.getByRole('button', { name: /^compare$/i }).click();
	await expect(page.getByRole('heading', { name: /you and friend-fan/i })).toBeVisible();
	await expect(page.getByRole('heading', { name: /shows you both went to/i })).toBeVisible();
	expect(errors).toEqual([]);
});

test('I Was There: the share card renders and downloads', async ({ page }) => {
	const errors = watchErrors(page);
	await importDemoFan(page);
	const open = page.getByRole('button', { name: 'Share my card' });
	await open.click();
	const dialog = page.getByRole('dialog', { name: /your front row card/i });
	await expect(dialog).toBeVisible();

	// The preview is a drawn PNG (a blob URL) at the story size, described by its alt text.
	const preview = dialog.getByRole('img', { name: /front row card: 13 shows/i });
	await expect(preview).toHaveAttribute('src', /^blob:/);
	await expect
		.poll(() => preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
		.toEqual([1080, 1920]);

	const [download] = await Promise.all([
		page.waitForEvent('download'),
		dialog.getByRole('link', { name: 'Download PNG' }).click()
	]);
	expect(download.suggestedFilename()).toBe('front-row-story.png');
	expect(statSync(await download.path()).size).toBeGreaterThan(10_000);

	await dialog.getByRole('button', { name: /feed/i }).click();
	await expect
		.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalHeight))
		.toBe(1350);

	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(open).toBeFocused();
	expect(errors).toEqual([]);
});

test('I Was There: hide an artist from the summary, undo, and show it again', async ({ page }) => {
	const errors = watchErrors(page);
	await importDemoFan(page);
	const showsStat = page.getByText('Shows', { exact: true }).first().locator('..');
	await expect(showsStat).toContainText('13');
	const artistCards = page.locator('section[aria-labelledby="artists"] li');
	await expect(artistCards).toHaveCount(3);

	// Hide, then undo from the notice.
	await page.getByRole('button', { name: 'Hide Os Ventiladores from your summary' }).click();
	const toast = page.getByRole('status').filter({ hasText: /os ventiladores is hidden/i });
	await expect(toast).toBeVisible();
	await expect(toast.getByRole('button', { name: 'Undo' })).toBeFocused();
	await expect(artistCards).toHaveCount(2);
	await toast.getByRole('button', { name: 'Undo' }).click();
	await expect(artistCards).toHaveCount(3);
	await expect(showsStat).toContainText('13');

	// Hide for good: the totals drop and the artist is listed under Hidden artists.
	await page.getByRole('button', { name: 'Hide Os Ventiladores from your summary' }).click();
	await expect(artistCards).toHaveCount(2);
	await expect(showsStat).not.toContainText('13');
	const hidden = page.locator('section[aria-labelledby="hidden"]');
	await expect(hidden.getByRole('heading', { name: 'Hidden artists (1)' })).toBeVisible();
	await expect(hidden).toContainText('Os Ventiladores');

	// Its page says so.
	await hidden.getByRole('link', { name: 'Os Ventiladores' }).click();
	await expect(page.getByText('Hidden from your summary')).toBeVisible();
	await page.goto('/me');

	// Hidden survives a reload; Show again restores the totals.
	await page.reload();
	await expect(hidden.getByRole('heading', { name: 'Hidden artists (1)' })).toBeVisible();
	await hidden.getByRole('button', { name: 'Show again: Os Ventiladores' }).click();
	await expect(hidden).toHaveCount(0);
	await expect(artistCards).toHaveCount(3);
	await expect(showsStat).toContainText('13');
	expect(errors).toEqual([]);
});

test('I Was There by hand: pick an artist, jump to a year, filter and tick a show', async ({
	page
}) => {
	const errors = watchErrors(page);
	await page.goto('/me');
	await page.getByRole('searchbox', { name: /search an artist/i }).fill('mare alta');
	await page.getByRole('button', { name: /^search$/i }).click();
	await page.getByRole('button', { name: /^Maré Alta Brazilian/ }).click();
	await expect(page.getByText(/shows 1 to 20 of 63/i)).toBeVisible();

	await page.getByLabel(/jump to year/i).selectOption('2019');
	await expect(page.getByRole('heading', { level: 4 }).first()).toHaveText('2019');
	await page.getByLabel(/filter by place/i).fill('são paulo');
	await expect(page.getByText(/of the \d+ loaded shows match/i)).toBeVisible();

	const show = page.getByRole('checkbox').first();
	await show.check();
	await expect(page.getByText(/on your list: 1/i)).toBeVisible();
	// The first tick swaps the empty state for the overview; the picker keeps its place.
	await expect(page.getByRole('heading', { name: /where and when/i })).toBeVisible();
	await expect(page.getByLabel(/jump to year/i)).toHaveValue('2019');
	await expect(page.getByRole('checkbox').first()).toBeChecked();
	// The swap remounts the picker: the ticked show keeps its focus and stays in view.
	await expect(page.getByRole('checkbox').first()).toBeFocused();
	await expect(page.getByRole('checkbox').first()).toBeInViewport();
	// After the swap the picker must still follow a new year (it used to freeze on the old one).
	await page.getByLabel(/filter by place/i).fill('');
	await page.getByLabel(/jump to year/i).selectOption('2017');
	await expect(page.getByRole('heading', { level: 4 }).first()).toHaveText('2017');
	expect(errors).toEqual([]);
});

test('the language switch translates the interface and is remembered', async ({ page }) => {
	const errors = watchErrors(page);
	await page.goto(`/artist/${MARE_ALTA}`);
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await page.getByRole('button', { name: /portugu/i }).click();
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt-br');
	await expect(page.getByRole('link', { name: 'Eu Estava Lá' })).toBeVisible();
	await expect(page.getByText(/todos os 63 shows estão carregados/i)).toBeVisible();
	await page.reload();
	await expect(page.getByRole('link', { name: 'Artistas' })).toBeVisible();
	await page.getByRole('button', { name: /english/i }).click();
	await expect(page.getByRole('link', { name: 'Artists' })).toBeVisible();
	expect(errors).toEqual([]);
});
