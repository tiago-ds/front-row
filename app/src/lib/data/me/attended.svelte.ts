/**
 * The visitor's attended shows as reactive state (Svelte 5 runes) backed by IndexedDB. Every
 * write goes through a queue, so quick clicks (ticking shows, removing) never interleave.
 */
import type { Setlist } from '@front-row/core';
import type { UseStore } from 'idb-keyval';
import { buildExportFile, parseExportFile, type ExportFile, type ParseResult } from './exchange.ts';
import { addAttended, clearAttended, loadAttended, removeAttended } from './storage.ts';

/** Result of importing an export file. */
export type FileImportResult = ParseResult & { added?: number };

/** Reactive attended list. Use the app-wide instance from `attendedList()`. */
export class AttendedList {
	/** `loading` until IndexedDB answered once. */
	status = $state<'loading' | 'ready' | 'error'>('loading');
	/** Why IndexedDB could not be read or written (private mode, quota…). */
	error = $state<unknown>(null);
	/** Attended setlists, in the order they were added. */
	setlists = $state.raw<Setlist[]>([]);
	/** Ids of the attended setlists, for quick membership checks. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on change, never mutated
	ids: ReadonlySet<string> = $derived(new Set(this.setlists.map((s) => s.id)));

	#store?: UseStore;
	#queue: Promise<unknown> = Promise.resolve();

	/** `store` is only for tests (a separate idb-keyval store). */
	constructor(store?: UseStore) {
		this.#store = store;
	}

	/** Whether a setlist is in the list. */
	has(id: string): boolean {
		return this.ids.has(id);
	}

	/** (Re)reads the list from IndexedDB. */
	load(): Promise<void> {
		return this.#run(async () => undefined);
	}

	/** Adds setlists (duplicates ignored, cached copies refreshed); resolves to how many were new. */
	add(setlists: readonly Setlist[]): Promise<number> {
		return this.#run(() => addAttended(setlists, this.#store));
	}

	/** Removes one show. */
	remove(id: string): Promise<void> {
		return this.#run(() => removeAttended([id], this.#store));
	}

	/** Adds the show if missing, removes it otherwise. */
	toggle(setlist: Setlist): Promise<unknown> {
		return this.has(setlist.id) ? this.remove(setlist.id) : this.add([setlist]);
	}

	/** Forgets every show. */
	clear(): Promise<void> {
		return this.#run(() => clearAttended(this.#store));
	}

	/** The current list as an export file. */
	exportFile(): ExportFile {
		return buildExportFile(this.setlists);
	}

	/** Validates the text of an export file and merges its shows into the list. */
	async importText(text: string): Promise<FileImportResult> {
		const parsed = parseExportFile(text);
		if (!parsed.ok) return parsed;
		const added = await this.add(parsed.setlists);
		return { ...parsed, added };
	}

	/** Runs a storage operation after the previous ones, then refreshes the state. */
	#run<T>(operation: () => Promise<T>): Promise<T> {
		const next = this.#queue.then(async () => {
			try {
				const result = await operation();
				this.setlists = await loadAttended(this.#store);
				this.status = 'ready';
				this.error = null;
				return result;
			} catch (error) {
				this.error = error;
				if (this.status === 'loading') this.status = 'error';
				throw error;
			}
		});
		this.#queue = next.catch(() => undefined);
		return next;
	}
}

let instance: AttendedList | undefined;

/** The app-wide attended list, loaded from IndexedDB on first use (browser only). */
export function attendedList(): AttendedList {
	if (!instance) {
		// Created in its own effect root: the list outlives the component that first asks for it,
		// and a `$derived` (like `ids`) made during a component's setup dies with that component.
		let created: AttendedList | undefined;
		$effect.root(() => {
			created = new AttendedList();
		});
		instance = created ?? new AttendedList();
		instance.load().catch(() => undefined);
	}
	return instance;
}
