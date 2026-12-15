/**
 * The visitor's attended shows as reactive state (Svelte 5 runes) backed by IndexedDB. Every
 * write goes through a queue, so quick clicks (ticking shows, removing) never interleave.
 */
import type { Setlist } from '@front-row/core';
import type { UseStore } from 'idb-keyval';
import { buildExportFile, parseExportFile, type ExportFile, type ParseResult } from './exchange.ts';
import { visibleSetlists } from './hidden.ts';
import {
	addAttended,
	clearAttended,
	loadAttended,
	loadHidden,
	removeAttended,
	updateHidden,
	type HiddenArtist
} from './storage.ts';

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
	/** Artists hidden from the summary, in the order they were hidden. */
	hidden = $state.raw<HiddenArtist[]>([]);
	/** Mbids of the hidden artists. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- rebuilt on change, never mutated
	hiddenIds: ReadonlySet<string> = $derived(new Set(this.hidden.map((a) => a.mbid)));
	/** The attended setlists of artists that are not hidden: what every I Was There view reads. */
	visible: Setlist[] = $derived(visibleSetlists(this.setlists, this.hiddenIds));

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

	/** Whether an artist is hidden from the summary. */
	isHidden(mbid: string): boolean {
		return this.hiddenIds.has(mbid);
	}

	/** Hides an artist from the summary (its shows stay stored). */
	hide(artist: HiddenArtist): Promise<void> {
		const { mbid, name } = artist;
		return this.#run(() => updateHidden({ hide: [{ mbid, name }] }, this.#store));
	}

	/** Shows a hidden artist in the summary again. */
	unhide(mbid: string): Promise<void> {
		return this.#run(() => updateHidden({ show: [mbid] }, this.#store));
	}

	/** Forgets every show (and the hidden artists). */
	clear(): Promise<void> {
		return this.#run(() => clearAttended(this.#store));
	}

	/** The current list as an export file. */
	exportFile(): ExportFile {
		return buildExportFile(this.setlists, undefined, this.hidden);
	}

	/**
	 * Validates the text of an export file and merges its shows into the list, and its hidden
	 * artists into the hidden ones (an import never shows a hidden artist again).
	 */
	async importText(text: string): Promise<FileImportResult> {
		const parsed = parseExportFile(text);
		if (!parsed.ok) return parsed;
		const added = await this.add(parsed.setlists);
		if (parsed.hiddenArtists.length > 0)
			await this.#run(() => updateHidden({ hide: parsed.hiddenArtists }, this.#store));
		return { ...parsed, added };
	}

	/** Runs a storage operation after the previous ones, then refreshes the state. */
	#run<T>(operation: () => Promise<T>): Promise<T> {
		const next = this.#queue.then(async () => {
			try {
				const result = await operation();
				const [setlists, hidden] = await Promise.all([
					loadAttended(this.#store),
					loadHidden(this.#store)
				]);
				this.setlists = setlists;
				this.hidden = hidden;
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
