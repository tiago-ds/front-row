/**
 * Sequential paging over the worker's `Page<T>` routes. setlist.fm must never see parallel
 * requests (SPEC.md "Upstreams"), so pages are fetched one at a time with an optional pause.
 */
import type { Page } from '@front-row/core';

/** Progress of a paged load. */
export interface PagingProgress {
	/** Pages fetched so far. */
	page: number;
	/** Pages there are to fetch (capped by `maxPages`). */
	pages: number;
	/** Items fetched so far. */
	loaded: number;
	/** Items the upstream reports in total (may exceed what will be loaded). */
	total: number;
}

/** Options of `fetchAllPages`. */
export interface FetchAllPagesOptions<T> {
	/** Stop after this many pages. Default 25 (500 setlists). */
	maxPages?: number;
	/** Pause between two requests, in ms. Default 0. */
	pauseMs?: number;
	signal?: AbortSignal;
	/** Called after each page with its items, before the next request. */
	onPage?: (items: T[], progress: PagingProgress) => void | Promise<void>;
}

/**
 * Fetches page 1, 2, … until the reported total is reached, an empty page comes back or
 * `maxPages` is hit. Errors (404, 429…) propagate; pages already passed to `onPage` stay done.
 */
export async function fetchAllPages<T>(
	fetchPage: (page: number, signal?: AbortSignal) => Promise<Page<T>>,
	{ maxPages = 25, pauseMs = 0, signal, onPage }: FetchAllPagesOptions<T> = {}
): Promise<{ items: T[]; total: number; complete: boolean }> {
	const items: T[] = [];
	let total = 0;
	for (let page = 1; page <= maxPages; page++) {
		signal?.throwIfAborted();
		if (page > 1 && pauseMs > 0) await sleep(pauseMs, signal);
		const result = await fetchPage(page, signal);
		total = result.total;
		items.push(...result.items);
		const perPage = result.itemsPerPage || result.items.length || 1;
		const pages = Math.min(maxPages, Math.max(1, Math.ceil(total / perPage)));
		await onPage?.(result.items, { page, pages, loaded: items.length, total });
		if (result.items.length === 0 || items.length >= total) return { items, total, complete: true };
		if (page >= pages) break;
	}
	return { items, total, complete: items.length >= total };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(resolve, ms);
		signal?.addEventListener(
			'abort',
			() => {
				clearTimeout(timer);
				reject(signal.reason);
			},
			{ once: true }
		);
	});
}
