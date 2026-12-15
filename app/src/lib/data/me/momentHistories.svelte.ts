/**
 * The artist histories the moments (statistic 18) are read against, for every artist of an
 * attended list. Artists are loaded one after the other and pages one at a time (setlist.fm
 * allows no parallel requests), through TanStack Query with the same keys as the artist pages
 * (`queryKeys.artistSetlists`), so pages already loaded elsewhere cost nothing. An artist's
 * history stops loading once it reaches `MOMENTS_OLDER_SHOWS` shows before the visitor's oldest
 * show of that artist, at its last page, or at `MOMENTS_MAX_PAGES` (then it is listed in `cut`).
 * Each artist's history is published only once it stopped, so no moment is claimed on a history
 * that is still growing.
 */
// The maps here are never mutated once published: `histories` is replaced as a whole ($state.raw).
/* eslint-disable svelte/prefer-svelte-reactivity */
import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import type { Artist, Setlist } from '@front-row/core';
import { getArtistSetlists, queryKeys } from '#lib/api.ts';
import { pageCount } from '../sequentialPages.ts';
import { historyCoversMoments, momentsPageStep, oldestAttendedByArtist } from './moments.ts';

/** Where the loading stands. */
export type MomentHistoriesStatus = 'idle' | 'loading' | 'done' | 'error';

/** Reactive histories of the artists of an attended list (see the module comment). */
export class MomentHistories {
	/** Artist mbid → loaded setlists, for the artists finished so far. */
	histories = $state.raw<ReadonlyMap<string, readonly Setlist[]>>(new Map());
	status = $state<MomentHistoriesStatus>('idle');
	/** Artists finished and artists to load. */
	done = $state(0);
	total = $state(0);
	/** Artists whose history was cut at the page cap before reaching back far enough. */
	cut = $state.raw<Artist[]>([]);
	error = $state<unknown>(null);

	#controller: AbortController | null = null;
	#attended: readonly Setlist[] = [];
	readonly #queryClient: QueryClient;

	constructor(queryClient: QueryClient) {
		this.#queryClient = queryClient;
	}

	/** Loads the histories the attended shows need, aborting any loading in flight. */
	start(attended: readonly Setlist[]): void {
		this.abort();
		this.#attended = attended;
		this.histories = new Map();
		this.cut = [];
		this.done = 0;
		void this.#load();
	}

	/** Resumes after an error (finished artists are kept, pages come from the cache). */
	retry(): void {
		if (this.status !== 'error') return;
		void this.#load();
	}

	/** Stops the loading in flight. */
	abort(): void {
		this.#controller?.abort();
		this.#controller = null;
	}

	async #load(): Promise<void> {
		this.abort();
		const controller = new AbortController();
		this.#controller = controller;
		const { signal } = controller;
		const oldest = oldestAttendedByArtist(this.#attended);
		const artists = new Map(this.#attended.map((s) => [s.artist.mbid, s.artist] as const));
		this.total = oldest.size;
		this.status = oldest.size === 0 ? 'done' : 'loading';
		this.error = null;
		try {
			for (const [mbid, since] of oldest) {
				if (this.histories.has(mbid)) continue;
				const setlists: Setlist[] = [];
				for (let n = 1; ; n++) {
					signal.throwIfAborted();
					const page = await this.#queryClient.fetchQuery({
						queryKey: queryKeys.artistSetlists(mbid, n),
						queryFn: ({ signal }) => getArtistSetlists(mbid, n, { signal })
					});
					signal.throwIfAborted();
					setlists.push(...page.items);
					const step = momentsPageStep({
						page: n,
						totalPages: pageCount(page),
						items: page.items.length,
						enough: historyCoversMoments(setlists, since)
					});
					if (step === 'next') continue;
					if (step === 'cut') this.cut = [...this.cut, artists.get(mbid)!];
					break;
				}
				this.histories = new Map([...this.histories, [mbid, setlists]]);
				this.done = this.histories.size;
			}
			this.status = 'done';
		} catch (error) {
			if (signal.aborted) return;
			this.error = error;
			this.status = 'error';
		} finally {
			if (this.#controller === controller) this.#controller = null;
		}
	}
}

/**
 * Creates a `MomentHistories` that follows `getAttended()` while `enabled()` holds, starting over
 * when the attended artists or their oldest dates change. Call it during component initialisation.
 */
export function createMomentHistories(
	getAttended: () => readonly Setlist[],
	enabled: () => boolean = () => true
): MomentHistories {
	const loader = new MomentHistories(useQueryClient());
	const signature = $derived(
		[...oldestAttendedByArtist(getAttended())]
			.map(([mbid, date]) => `${mbid}@${date}`)
			.sort()
			.join(',')
	);
	$effect(() => {
		if (!enabled() || !signature) return;
		void signature;
		untrack(() => loader.start(getAttended()));
		return () => loader.abort();
	});
	return loader;
}
