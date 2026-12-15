import type { Page, Setlist } from '@front-row/core';
import { describe, expect, it, vi } from 'vitest';
import { ShowPicker, YEAR_FLOOR } from './showPicker.svelte.ts';
import { makeSetlist, MARE } from './testing.ts';

const artist = { mbid: MARE, name: 'Maré Alta', sortName: 'Maré Alta' };

/** 3 per page: [2026 2026 2025] [2025 2023 2023] [2021 2019] */
const DATES = [
	'2026-05-01',
	'2026-02-01',
	'2025-12-01',
	'2025-09-01',
	'2023-03-01',
	'2023-01-01',
	'2021-11-01',
	'2019-02-01'
];

function upstream(dates = DATES, perPage = 3) {
	const shows = dates.map((date, i) => makeSetlist(`s${i}`, date, ['Farol']));
	let inFlight = 0;
	let maxInFlight = 0;
	const fetchPage = vi.fn(async (_mbid: string, page: number): Promise<Page<Setlist>> => {
		maxInFlight = Math.max(maxInFlight, ++inFlight);
		await new Promise((resolve) => setTimeout(resolve, 1));
		inFlight--;
		return {
			items: shows.slice((page - 1) * perPage, page * perPage),
			page,
			itemsPerPage: perPage,
			total: shows.length
		};
	});
	return { fetchPage, maxInFlight: () => maxInFlight };
}

const ids = (picker: ShowPicker) => picker.setlists.map((s) => s.id);
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('ShowPicker', () => {
	it('opens on the newest page, then learns the oldest year from the last page', async () => {
		const { fetchPage } = upstream();
		const picker = new ShowPicker(fetchPage);
		await picker.open(artist);
		expect(ids(picker)).toEqual(['s0', 's1', 's2']);
		expect(picker.pages).toBe(3);
		expect(picker.hasNewer).toBe(false);
		expect(picker.hasOlder).toBe(true);
		expect(picker.years.at(-1)).toBe(YEAR_FLOOR);
		await settle();
		expect(picker.years).toEqual([2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019]);
		expect(fetchPage.mock.calls.map((c) => c[1])).toEqual([1, 3]);
	});

	it('jumps to the page where a year starts and pages around it', async () => {
		const { fetchPage, maxInFlight } = upstream();
		const picker = new ShowPicker(fetchPage);
		await picker.open(artist);
		await picker.jump(2023);
		expect(picker.from).toBe(2);
		// The 2025 show at the top of page 2 waits behind "newer".
		expect(ids(picker)).toEqual(['s4', 's5']);
		expect(picker.missingYear).toBeNull();
		await picker.older();
		expect(ids(picker)).toEqual(['s4', 's5', 's6', 's7']);
		expect(picker.hasOlder).toBe(false);
		const calls = fetchPage.mock.calls.length;
		await picker.newer();
		expect(ids(picker)).toEqual(['s3', 's4', 's5', 's6', 's7']);
		expect(fetchPage.mock.calls.length).toBe(calls);
		await picker.newer();
		expect(picker.from).toBe(1);
		expect(ids(picker)).toHaveLength(8);
		expect(maxInFlight()).toBe(1);
	});

	it('reports a year without shows and goes back to the newest', async () => {
		const picker = new ShowPicker(upstream().fetchPage);
		await picker.open(artist);
		await picker.jump(2020);
		expect(picker.missingYear).toBe(2020);
		expect(ids(picker)).toEqual(['s7']);
		expect(picker.hasNewer).toBe(true);
		await picker.jump(null);
		expect(picker.missingYear).toBeNull();
		expect(ids(picker)).toEqual(['s0', 's1', 's2']);
	});

	it('keeps only the latest jump when jumps overlap', async () => {
		const picker = new ShowPicker(upstream().fetchPage);
		await picker.open(artist);
		await Promise.all([picker.jump(2019), picker.jump(2025)]);
		expect(picker.year).toBe(2025);
		expect(picker.from).toBe(1);
	});

	it('handles an artist without shows', async () => {
		const picker = new ShowPicker(upstream([]).fetchPage);
		await picker.open(artist);
		expect(picker.total).toBe(0);
		expect(picker.setlists).toEqual([]);
		expect(picker.hasOlder).toBe(false);
	});

	it('keeps the error and retries the failed action', async () => {
		const { fetchPage } = upstream();
		const picker = new ShowPicker(fetchPage);
		await picker.open(artist);
		await settle();
		fetchPage.mockRejectedValueOnce(new Error('offline'));
		await picker.older();
		expect(picker.error).toBeInstanceOf(Error);
		expect(ids(picker)).toEqual(['s0', 's1', 's2']);
		picker.retry();
		await settle();
		expect(picker.error).toBeNull();
		expect(ids(picker)).toHaveLength(6);
	});
});
