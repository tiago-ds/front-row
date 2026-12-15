import type { Page, Setlist } from '@front-row/core';
import { describe, expect, it, vi } from 'vitest';
import { filterShows, findYearPage, groupByYear, yearsBetween } from './showFinder.ts';
import { makeSetlist } from './testing.ts';

/** Newest-first pages of `perPage` shows, one show per entry of `dates`. */
function pagedShows(dates: string[], perPage = 3) {
	const shows = dates.map((date, i) => makeSetlist(`s${i}`, date, ['Farol']));
	return vi.fn(async (page: number): Promise<Page<Setlist>> => ({
		items: shows.slice((page - 1) * perPage, page * perPage),
		page,
		itemsPerPage: perPage,
		total: shows.length
	}));
}

// 4 pages of 3: [2026 2026 2025] [2025 2025 2023] [2023 2021 2021] [2019 2018]
const DATES = [
	'2026-05-01',
	'2026-02-01',
	'2025-12-01',
	'2025-09-01',
	'2025-03-01',
	'2023-07-01',
	'2023-01-01',
	'2021-11-01',
	'2021-02-01',
	'2019-06-01',
	'2018-01-01'
];

describe('findYearPage', () => {
	it.each([
		[2026, { page: 1, found: true }],
		[2025, { page: 1, found: true }],
		[2023, { page: 2, found: true }],
		[2021, { page: 3, found: true }],
		[2019, { page: 4, found: true }],
		[2018, { page: 4, found: true }]
	])('finds the first page holding %i', async (year, expected) => {
		expect(await findYearPage(pagedShows(DATES), year, 4)).toEqual(expected);
	});

	it('lands on the closest older shows when the year has none', async () => {
		expect(await findYearPage(pagedShows(DATES), 2024, 4)).toEqual({ page: 2, found: false });
		expect(await findYearPage(pagedShows(DATES), 2022, 4)).toEqual({ page: 3, found: false });
		expect(await findYearPage(pagedShows(DATES), 2030, 4)).toEqual({ page: 1, found: false });
		expect(await findYearPage(pagedShows(DATES), 2000, 4)).toEqual({ page: 4, found: false });
	});

	it('needs about log2(pages) requests', async () => {
		const dates = Array.from({ length: 1000 }, (_, i) => `${2026 - Math.floor(i / 50)}-06-01`);
		const fetchPage = pagedShows(dates, 20);
		expect(await findYearPage(fetchPage, 2010, 50)).toEqual({ page: 41, found: true });
		expect(fetchPage.mock.calls.length).toBeLessThanOrEqual(7);
	});

	it('handles a single page and an empty list', async () => {
		expect(await findYearPage(pagedShows(DATES.slice(0, 2)), 2026, 1)).toEqual({
			page: 1,
			found: true
		});
		expect(await findYearPage(pagedShows([]), 2026, 1)).toEqual({ page: 1, found: false });
	});
});

describe('yearsBetween', () => {
	it('lists the years newest first', () => {
		expect(yearsBetween(2026, 2023)).toEqual([2026, 2025, 2024, 2023]);
		expect(yearsBetween(2026, 2026)).toEqual([2026]);
	});

	it('is empty when a bound is unknown or reversed', () => {
		expect(yearsBetween(null, 2020)).toEqual([]);
		expect(yearsBetween(2020, null)).toEqual([]);
		expect(yearsBetween(2019, 2020)).toEqual([]);
	});
});

describe('filterShows', () => {
	const lisbon = makeSetlist('l', '2025-04-04', ['Farol'], { city: 'Lisboa' });
	const rio = makeSetlist('r', '2025-03-01', ['Farol']);
	const paulo = makeSetlist('p', '2025-02-01', ['Farol'], { city: 'São Paulo' });
	const shows = [lisbon, rio, paulo];

	it('keeps everything for a blank text', () => {
		expect(filterShows(shows, '  ')).toEqual(shows);
	});

	it('matches venue, city and country, ignoring case and accents', () => {
		expect(filterShows(shows, 'sao')).toEqual([paulo]);
		expect(filterShows(shows, 'LISBOA')).toEqual([lisbon]);
		expect(filterShows(shows, 'circo')).toEqual(shows);
		expect(filterShows(shows, 'brazil')).toEqual(shows);
	});

	it('needs every word to match', () => {
		expect(filterShows(shows, 'circo rio')).toEqual([rio]);
		expect(filterShows(shows, 'circo recife')).toEqual([]);
	});
});

describe('groupByYear', () => {
	it('groups consecutive shows of a year, keeping the order', () => {
		const shows = DATES.slice(0, 6).map((d, i) => makeSetlist(`s${i}`, d, ['Farol']));
		expect(groupByYear(shows).map((g) => [g.year, g.setlists.map((s) => s.id)])).toEqual([
			[2026, ['s0', 's1']],
			[2025, ['s2', 's3', 's4']],
			[2023, ['s5']]
		]);
		expect(groupByYear([])).toEqual([]);
	});
});
