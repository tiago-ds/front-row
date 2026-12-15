/**
 * State of the manual way into I Was There: the artist being browsed and a window of its pages
 * of shows (newest first), with "jump to year", "newer" and "older".
 *
 * Every page request goes through one queue, so setlist.fm never sees two at once, and through
 * the caller's `fetchPage` (TanStack Query in the app, so pages are cached by
 * `queryKeys.artistSetlists`). The state lives outside the component so that it survives the
 * /me page swapping its empty state for the overview after the first tick.
 */
import type { Artist, Page, Setlist } from '@front-row/core';
import { pageCount } from '../sequentialPages.ts';
import { findYearPage, yearOf, yearsBetween } from './showFinder.ts';

/** Highest page the worker accepts (`MAX_PAGE` in `worker/src/validate.ts`). */
export const MAX_SETLIST_PAGE = 500;

/** Oldest year offered while the artist's oldest show is unknown. */
export const YEAR_FLOOR = 1990;

/** Fetches one page of an artist's setlists. */
export type FetchSetlistPage = (mbid: string, page: number) => Promise<Page<Setlist>>;

/** What the picker is fetching for the visible list, if anything. */
export type PickerBusy = 'open' | 'jump' | 'newer' | 'older' | null;

/** The artist search, the chosen artist and the window of its shows (see the module comment). */
export class ShowPicker {
	/** Text in the artist search box. */
	input = $state('');
	/** Artist search that was submitted. */
	query = $state('');
	/** Artist whose shows are listed; null while searching. */
	artist = $state.raw<Artist | null>(null);
	/** Place filter over the loaded shows. */
	filter = $state('');

	/** Setlists the API announces for the artist; null before the first page. */
	total = $state<number | null>(null);
	/** Setlists per page as reported by the API. */
	itemsPerPage = $state(20);
	/** Pages that can be fetched (capped at `MAX_SETLIST_PAGE`). */
	pages = $state(1);
	/** Year of the newest and of the oldest show; null until known. */
	newestYear = $state<number | null>(null);
	oldestYear = $state<number | null>(null);
	/** Year jumped to; null for the newest shows. */
	year = $state<number | null>(null);
	/** Year jumped to that has no show (the window then holds the closest older ones). */
	missingYear = $state<number | null>(null);
	/** First page of the window. */
	from = $state(1);
	/** Setlists of each page of the window, from `from` on. */
	windowPages = $state.raw<Setlist[][]>([]);
	/** Shows newer than the year jumped to, hidden at the start of the window's first page. */
	skipped = $state(0);
	busy = $state<PickerBusy>(null);
	/** What stopped the last action, if it failed. */
	error = $state<unknown>(null);
	/**
	 * The show just ticked or unticked, and when. The first tick on an empty /me swaps the page
	 * and remounts the picker's component; the new one gives this show back its focus and scroll
	 * position instead of leaving the visitor at the top of the page.
	 */
	lastToggled: { id: string; at: number } | null = null;

	readonly #fetchPage: FetchSetlistPage;
	#queue: Promise<unknown> = Promise.resolve();
	#token = 0;
	#retry: (() => void) | null = null;

	constructor(fetchPage: FetchSetlistPage) {
		this.#fetchPage = fetchPage;
	}

	/**
	 * Shows of the window, newest first, deduplicated by id. A getter, not `$derived`: the picker
	 * outlives the component that first creates it, and a `$derived` made during a component's
	 * setup is torn down with that component, so it would stop updating after the /me swap.
	 */
	get setlists(): Setlist[] {
		const seen: Record<string, true> = {};
		return this.windowPages
			.flat()
			.slice(this.skipped)
			.filter((s) => !seen[s.id] && (seen[s.id] = true));
	}

	/**
	 * Years to jump to, newest first: from the newest show's year down to the oldest show's,
	 * or down to `YEAR_FLOOR` (or the oldest loaded show, if older) while that is unknown.
	 */
	get years(): number[] {
		const loaded = this.setlists.map((s) => yearOf(s.date));
		return yearsBetween(this.newestYear, this.oldestYear ?? Math.min(YEAR_FLOOR, ...loaded));
	}

	/** Last page of the window. */
	get to(): number {
		return this.from + Math.max(0, this.windowPages.length - 1);
	}

	/** Pages newer than the window exist. */
	get hasNewer(): boolean {
		return this.windowPages.length > 0 && (this.from > 1 || this.skipped > 0);
	}

	/** Pages older than the window exist. */
	get hasOlder(): boolean {
		return this.windowPages.length > 0 && this.to < this.pages;
	}

	/** Chooses an artist and loads its newest shows (then, quietly, its oldest year). */
	async open(artist: Artist): Promise<void> {
		this.artist = artist;
		this.filter = '';
		this.total = null;
		this.pages = 1;
		this.newestYear = null;
		this.oldestYear = null;
		await this.#show('open', null, async (fetch) => {
			const first = await fetch(1);
			this.total = first.total;
			this.itemsPerPage = first.itemsPerPage || this.itemsPerPage;
			this.pages = Math.min(MAX_SETLIST_PAGE, pageCount(first));
			const years = first.items.map((s) => yearOf(s.date));
			this.newestYear = years.length ? Math.max(...years) : null;
			return { page: 1, items: first.items, missing: null };
		});
		if (this.pages > 1) void this.#loadOldestYear(artist.mbid);
		else if (this.setlists.length)
			this.oldestYear = Math.min(...this.setlists.map((s) => yearOf(s.date)));
	}

	/** Back to the artist search. */
	close(): void {
		this.#token++;
		this.artist = null;
		this.windowPages = [];
		this.busy = null;
		this.error = null;
	}

	/** Shows the page where `year` starts (null: the newest shows). */
	jump(year: number | null): Promise<void> {
		return this.#show('jump', year, async (fetch) => {
			if (year === null) return { page: 1, items: (await fetch(1)).items, missing: null };
			const found = await findYearPage(fetch, year, this.pages);
			return {
				page: found.page,
				items: (await fetch(found.page)).items,
				missing: found.found ? null : year
			};
		});
	}

	/** Shows the hidden newer shows of the first page, or else adds the page before the window. */
	async newer(): Promise<void> {
		if (!this.hasNewer || this.busy) return;
		if (this.skipped > 0) {
			this.skipped = 0;
			return;
		}
		await this.#extend('newer', this.from - 1);
	}

	/** Adds the page after the window (older shows). */
	async older(): Promise<void> {
		if (!this.hasOlder || this.busy) return;
		await this.#extend('older', this.to + 1);
	}

	/** Repeats the action that failed. */
	retry(): void {
		this.#retry?.();
	}

	/** Fetches a page after every request already queued, so there is one at a time. */
	#queued(mbid: string): (page: number) => Promise<Page<Setlist>> {
		return (page) => {
			const run = this.#queue.then(() => this.#fetchPage(mbid, page));
			this.#queue = run.catch(() => undefined);
			return run;
		};
	}

	/** Replaces the window with one page, as found by `find`; stale results are dropped. */
	async #show(
		busy: 'open' | 'jump',
		year: number | null,
		find: (
			fetch: (page: number) => Promise<Page<Setlist>>
		) => Promise<{ page: number; items: Setlist[]; missing: number | null }>
	): Promise<void> {
		const artist = this.artist;
		if (!artist) return;
		const token = ++this.#token;
		this.year = year;
		this.busy = busy;
		this.error = null;
		if (busy === 'open') {
			this.windowPages = [];
			this.skipped = 0;
		}
		try {
			const { page, items, missing } = await find(this.#queued(artist.mbid));
			if (token !== this.#token) return;
			this.from = page;
			this.windowPages = [items];
			this.missingYear = missing;
			// The window starts at the year: newer shows of the page wait behind "newer".
			this.skipped = year === null ? 0 : items.filter((s) => yearOf(s.date) > year).length;
		} catch (error) {
			if (token !== this.#token) return;
			this.error = error;
			this.#retry = () => void (busy === 'open' ? this.open(artist) : this.jump(year));
		} finally {
			if (token === this.#token) this.busy = null;
		}
	}

	async #extend(busy: 'newer' | 'older', page: number): Promise<void> {
		const artist = this.artist;
		if (!artist) return;
		const token = ++this.#token;
		this.busy = busy;
		this.error = null;
		try {
			const { items } = await this.#queued(artist.mbid)(page);
			if (token !== this.#token) return;
			if (busy === 'newer') {
				this.windowPages = [items, ...this.windowPages];
				this.from = page;
			} else this.windowPages = [...this.windowPages, items];
		} catch (error) {
			if (token !== this.#token) return;
			this.error = error;
			this.#retry = () => void (busy === 'newer' ? this.newer() : this.older());
		} finally {
			if (token === this.#token) this.busy = null;
		}
	}

	/** Reads the last page for the year of the oldest show; a failure only shortens the year list. */
	async #loadOldestYear(mbid: string): Promise<void> {
		try {
			const last = await this.#queued(mbid)(this.pages);
			if (this.artist?.mbid !== mbid || last.items.length === 0) return;
			this.oldestYear = Math.min(...last.items.map((s) => yearOf(s.date)));
		} catch {
			// Without it the year list stops at the oldest year loaded so far.
		}
	}
}
