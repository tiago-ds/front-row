/**
 * Finding one show among an artist's setlists (manual way into I Was There): locating the page
 * where a year starts, filtering loaded shows by place and grouping them by year.
 * Plain TypeScript so it can be unit tested; `showPicker.svelte.ts` wraps it in runes.
 */
import type { Page, Setlist } from '@front-row/core';

/** Year of an ISO `YYYY-MM-DD` date. */
export const yearOf = (date: string): number => Number(date.slice(0, 4));

/** Where a year starts in an artist's pages. */
export interface YearPage {
	/** First page (newest first) holding a show of the year, or where it would be. */
	page: number;
	/** The page does hold a show of the year (false: the artist has no show that year). */
	found: boolean;
}

/**
 * Finds the first page holding a show of `year` by binary search over pages `1..pages`, which
 * are newest first: the oldest year of a page only goes down as the page number goes up, so
 * about log2(pages) + 1 requests, one at a time. When the year has no show, `page` is the one
 * holding the closest older shows (the last page when the year predates them all).
 */
export async function findYearPage(
	fetchPage: (page: number) => Promise<Page<Setlist>>,
	year: number,
	pages: number
): Promise<YearPage> {
	const oldestYear = (items: Setlist[]): number =>
		items.length === 0 ? -Infinity : Math.min(...items.map((s) => yearOf(s.date)));
	let lo = 1;
	let hi = Math.max(1, pages);
	while (lo < hi) {
		const mid = Math.floor((lo + hi) / 2);
		if (oldestYear((await fetchPage(mid)).items) <= year) hi = mid;
		else lo = mid + 1;
	}
	const { items } = await fetchPage(lo);
	return { page: lo, found: items.some((s) => yearOf(s.date) === year) };
}

/** Years from `newest` down to `oldest`, both included (empty when either is unknown). */
export function yearsBetween(newest: number | null, oldest: number | null): number[] {
	if (newest === null || oldest === null || oldest > newest) return [];
	return Array.from({ length: newest - oldest + 1 }, (_, i) => newest - i);
}

/** Case and accent insensitive form of a text, for the place filter. */
const fold = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Shows whose venue, city, state or country contains every word of `text` (case and accent
 * insensitive), in their order. A blank `text` keeps every show.
 */
export function filterShows(setlists: readonly Setlist[], text: string): Setlist[] {
	const words = fold(text).split(/\s+/).filter(Boolean);
	if (words.length === 0) return [...setlists];
	return setlists.filter((s) => {
		const { name, city } = s.venue;
		const place = fold([name, city.name, city.state, city.countryName].filter(Boolean).join(' '));
		return words.every((word) => place.includes(word));
	});
}

/** Shows of one year, in their order. */
export interface YearGroup {
	year: number;
	setlists: Setlist[];
}

/** Consecutive shows of the same year grouped together, keeping their order (newest first in, newest first out). */
export function groupByYear(setlists: readonly Setlist[]): YearGroup[] {
	const groups: YearGroup[] = [];
	for (const setlist of setlists) {
		const year = yearOf(setlist.date);
		const last = groups.at(-1);
		if (last?.year === year) last.setlists.push(setlist);
		else groups.push({ year, setlists: [setlist] });
	}
	return groups;
}
