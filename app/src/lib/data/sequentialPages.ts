/**
 * Fetching a paged worker route one page at a time (setlist.fm allows no parallel requests).
 * Plain TypeScript so it can be unit tested; `artistHistory.svelte.ts` wraps it in runes.
 */
import type { Page } from '@front-row/core';

/** Options of `fetchPagesSequentially`. */
export interface SequentialPagesOptions<T> {
	/** Fetches one 1-based page. */
	fetchPage: (page: number, signal: AbortSignal) => Promise<Page<T>>;
	/** First page to fetch. */
	from: number;
	/** Last page to fetch at most (inclusive). */
	to: number;
	/** Stops the loop between pages and aborts the request in flight. */
	signal: AbortSignal;
	/** Called after each page, in order, before the next request starts. */
	onPage: (page: Page<T>) => void;
}

/** Number of pages a paged response announces (at least 1). */
export const pageCount = (page: Pick<Page<unknown>, 'total' | 'itemsPerPage'>): number =>
	Math.max(1, Math.ceil(page.total / Math.max(1, page.itemsPerPage)));

/**
 * Fetches pages `from..to` one after the other, stopping early at the last page the API
 * announces or at an empty page. Resolves with the last page fetched (`from - 1` when none)
 * and the number of pages the API announces (`null` when nothing was fetched). Errors and
 * aborts reject; pages already passed to `onPage` stay delivered.
 */
export async function fetchPagesSequentially<T>({
	fetchPage,
	from,
	to,
	signal,
	onPage
}: SequentialPagesOptions<T>): Promise<{ lastPage: number; totalPages: number | null }> {
	let lastPage = from - 1;
	let totalPages: number | null = null;
	for (let n = from; n <= to; n++) {
		signal.throwIfAborted();
		const page = await fetchPage(n, signal);
		signal.throwIfAborted();
		onPage(page);
		lastPage = n;
		totalPages = pageCount(page);
		if (page.items.length === 0 || n >= totalPages) break;
	}
	return { lastPage, totalPages };
}
