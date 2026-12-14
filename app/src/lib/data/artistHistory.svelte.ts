/**
 * An artist's setlist history, loaded page by page (never in parallel) with visible progress.
 *
 * Usage (in a component's `<script>`, as it needs the QueryClient context and an effect):
 *
 * ```ts
 * const history = createArtistHistory(() => page.params.mbid);
 * // history.setlists   every setlist loaded so far, newest first, deduplicated by id
 * // history.status     'loading' | 'done' | 'error'
 * // history.ready      true once the first batch finished (or failed after some pages)
 * // history.loaded / history.target / history.total   for "Loaded 120 of 480 shows"
 * // history.hasOlder   more pages exist upstream: offer history.loadOlder()
 * // history.error      the ApiRequestError (or other error) that stopped the loading
 * // history.retry()    resumes from the page that failed
 * ```
 *
 * Pages go through TanStack Query (`queryKeys.artistSetlists(mbid, n)`), so they are cached
 * and shared with any other view that reads the same pages. The number of pages loaded for an
 * artist (25 by default, more after "load older shows") is remembered for the session.
 * An artist without setlists (a 404 upstream, an empty page from `getArtistSetlists`) gives an
 * empty, finished history.
 */
import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import type { Setlist } from '@front-row/core';
import { getArtistSetlists, queryKeys } from '#lib/api.ts';
import { fetchPagesSequentially } from './sequentialPages.ts';

/** Pages loaded by default (25 × 20 = 500 shows). */
export const DEFAULT_HISTORY_PAGES = 25;

/** Where the loading of an artist history stands. */
export type ArtistHistoryStatus = 'loading' | 'done' | 'error';

/** Options of `createArtistHistory`. */
export interface ArtistHistoryOptions {
	/** Pages to load at first (default 25). */
	pages?: number;
}

/** Pages loaded per artist during this session, so "load older shows" survives navigation. */
// A plain Map on purpose: a session memo read once per reset, not reactive state.
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const sessionPageLimits = new Map<string, number>();

/** Reactive, sequentially loaded setlist history of one artist (see the module comment). */
export class ArtistHistory {
	/** Artist whose history is loaded. */
	mbid = $state('');
	/** Last page the loader may fetch. */
	pageLimit = $state(DEFAULT_HISTORY_PAGES);
	/** Setlists per loaded page, in page order. */
	pages = $state.raw<Setlist[][]>([]);
	/** Total setlists the API announces; null before the first page. */
	total = $state<number | null>(null);
	/** Pages the API announces; null before the first page. */
	totalPages = $state<number | null>(null);
	/** Setlists per page as reported by the API. */
	itemsPerPage = $state(20);
	status = $state<ArtistHistoryStatus>('loading');
	/** What stopped the loading, when `status` is `error`. */
	error = $state<unknown>(null);
	#firstBatchDone = $state(false);
	#controller: AbortController | null = null;

	readonly #queryClient: QueryClient;
	readonly #defaultPages: number;

	constructor(queryClient: QueryClient, defaultPages = DEFAULT_HISTORY_PAGES) {
		this.#queryClient = queryClient;
		this.#defaultPages = defaultPages;
	}

	/** Every setlist loaded so far, newest first, deduplicated by id. */
	readonly setlists = $derived.by(() => {
		const seen: Record<string, true> = {};
		const out: Setlist[] = [];
		for (const items of this.pages)
			for (const setlist of items)
				if (!seen[setlist.id]) {
					seen[setlist.id] = true;
					out.push(setlist);
				}
		return out;
	});

	/** Setlists loaded so far. */
	get loaded(): number {
		return this.setlists.length;
	}

	/** Setlists the current page limit will load (for progress); null before the first page. */
	get target(): number | null {
		return this.total === null ? null : Math.min(this.total, this.pageLimit * this.itemsPerPage);
	}

	/** True once the first batch of pages finished, or failed after loading some pages. */
	get ready(): boolean {
		return this.#firstBatchDone || (this.status === 'error' && this.pages.length > 0);
	}

	/** True while pages are being fetched. */
	get loading(): boolean {
		return this.status === 'loading';
	}

	/** More pages exist upstream beyond the ones loaded. */
	get hasOlder(): boolean {
		return this.totalPages !== null && this.pages.length < this.totalPages;
	}

	/** Starts over for another artist (or the same one), aborting any loading in flight. */
	reset(mbid: string): void {
		this.abort();
		this.mbid = mbid;
		this.pageLimit = sessionPageLimits.get(mbid) ?? this.#defaultPages;
		this.pages = [];
		this.total = null;
		this.totalPages = null;
		this.error = null;
		this.#firstBatchDone = false;
		void this.#load();
	}

	/** Loads `pages` more pages of older shows (default 25). */
	loadOlder(pages = DEFAULT_HISTORY_PAGES): void {
		if (this.loading || !this.hasOlder) return;
		this.pageLimit = this.pages.length + pages;
		sessionPageLimits.set(this.mbid, this.pageLimit);
		void this.#load();
	}

	/** Resumes loading from the page that failed. */
	retry(): void {
		if (this.loading) return;
		void this.#load();
	}

	/** Stops the loading in flight (the page being fetched still lands in the query cache). */
	abort(): void {
		this.#controller?.abort();
		this.#controller = null;
	}

	async #load(): Promise<void> {
		const mbid = this.mbid;
		if (!mbid) return;
		this.abort();
		const controller = new AbortController();
		this.#controller = controller;
		this.status = 'loading';
		this.error = null;
		try {
			await fetchPagesSequentially({
				from: this.pages.length + 1,
				to: this.pageLimit,
				signal: controller.signal,
				fetchPage: (n) =>
					this.#queryClient.fetchQuery({
						queryKey: queryKeys.artistSetlists(mbid, n),
						queryFn: ({ signal }) => getArtistSetlists(mbid, n, { signal })
					}),
				onPage: (page) => {
					this.pages = [...this.pages, page.items];
					this.total = page.total;
					this.itemsPerPage = page.itemsPerPage || this.itemsPerPage;
					this.totalPages = Math.max(1, Math.ceil(page.total / this.itemsPerPage));
				}
			});
			this.status = 'done';
			this.#firstBatchDone = true;
		} catch (error) {
			if (controller.signal.aborted) return;
			this.error = error;
			this.status = 'error';
		} finally {
			if (this.#controller === controller) this.#controller = null;
		}
	}
}

/**
 * Creates an `ArtistHistory` that follows `getMbid()`: it starts loading at once and starts over
 * when the artist changes. Call it during component initialisation.
 */
export function createArtistHistory(
	getMbid: () => string | undefined,
	options: ArtistHistoryOptions = {}
): ArtistHistory {
	const history = new ArtistHistory(useQueryClient(), options.pages);
	$effect(() => {
		const mbid = getMbid();
		if (!mbid) return;
		untrack(() => history.reset(mbid));
		return () => history.abort();
	});
	return history;
}
