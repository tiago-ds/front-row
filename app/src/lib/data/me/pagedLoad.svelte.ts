/**
 * Reactive wrapper of `fetchAllPages` for the UI: status, progress ("loaded 40 of 120 shows"),
 * items and error. Used to import a setlist.fm user's attended list and to fetch a friend's list
 * for the comparison.
 */
import type { Page } from '@front-row/core';
import { fetchAllPages, type FetchAllPagesOptions, type PagingProgress } from './paging.ts';

/** One paged load; call `start` again to restart (the previous run is aborted). */
export class PagedLoad<T> {
	status = $state<'idle' | 'running' | 'done' | 'error'>('idle');
	progress = $state<PagingProgress | null>(null);
	/** Everything fetched so far. */
	items = $state.raw<T[]>([]);
	/** Whether every page the upstream reported was loaded (false when capped by `maxPages`). */
	complete = $state(false);
	error = $state<unknown>(null);

	#controller: AbortController | null = null;

	/** Fetches every page one after the other; resolves when done, never rejects. */
	async start(
		fetchPage: (page: number, signal?: AbortSignal) => Promise<Page<T>>,
		options: Omit<FetchAllPagesOptions<T>, 'signal'> = {}
	): Promise<void> {
		this.cancel();
		const controller = new AbortController();
		this.#controller = controller;
		this.status = 'running';
		this.progress = null;
		this.items = [];
		this.complete = false;
		this.error = null;
		try {
			const result = await fetchAllPages(fetchPage, {
				...options,
				signal: controller.signal,
				onPage: async (items, progress) => {
					await options.onPage?.(items, progress);
					if (controller.signal.aborted) return;
					this.items = [...this.items, ...items];
					this.progress = progress;
				}
			});
			if (controller.signal.aborted) return;
			this.complete = result.complete;
			this.status = 'done';
		} catch (error) {
			if (controller.signal.aborted) return;
			this.error = error;
			this.status = 'error';
		}
	}

	/** Stops a running load (its state stays as it was). */
	cancel(): void {
		this.#controller?.abort();
		this.#controller = null;
	}

	/** Back to idle, dropping the items. */
	reset(): void {
		this.cancel();
		this.status = 'idle';
		this.progress = null;
		this.items = [];
		this.complete = false;
		this.error = null;
	}
}
