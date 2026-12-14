/*
 * Internal helpers shared by the statistics. Not re-exported from the package: the public
 * statistic functions are the API.
 */
import { countedSongs } from '../setlist';
import type { PerformedSong, Setlist } from '../types';

/** Plain code-point string comparison: deterministic in every locale, used for tie-breaking. */
export const compareStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Setlists without repeated ids (first occurrence kept), for lists that may contain duplicates. */
export function uniqueById(setlists: readonly Setlist[]): Setlist[] {
	const seen = new Set<string>();
	return setlists.filter((s) => {
		if (seen.has(s.id)) return false;
		seen.add(s.id);
		return true;
	});
}

/** One counted song of a show, at its first occurrence. */
export interface ShowSong {
	song: PerformedSong;
	/** Index among the show's counted (non-tape) songs. */
	index: number;
}

/**
 * The counted songs of a show, one per key (first occurrence wins). Statistics count a song at
 * most once per show, so a song played twice in one night still makes one "play".
 */
export function distinctSongs(setlist: Setlist): ShowSong[] {
	const seen = new Set<string>();
	const out: ShowSong[] = [];
	countedSongs(setlist).forEach((song, index) => {
		if (seen.has(song.key)) return;
		seen.add(song.key);
		out.push({ song, index });
	});
	return out;
}

/**
 * Counts the spellings of each song so it can be displayed with its most common one
 * ("Volta pra Casa" over a single "Volta Pra Casa"). Ties go to the spelling seen first.
 */
export class TitleTally {
	readonly #counts = new Map<string, Map<string, number>>();

	add(id: string, name: string): void {
		let names = this.#counts.get(id);
		if (!names) this.#counts.set(id, (names = new Map()));
		names.set(name, (names.get(name) ?? 0) + 1);
	}

	title(id: string): string {
		let best = '';
		let bestCount = 0;
		// Map iteration follows insertion order, and only a strictly higher count replaces the
		// current best, so ties keep the first spelling seen.
		for (const [name, count] of this.#counts.get(id) ?? []) {
			if (count > bestCount) {
				best = name;
				bestCount = count;
			}
		}
		return best;
	}
}

/** Composite identity of a song across artists: `(artistMbid, key)`. */
export const songId = (artistMbid: string, key: string): string => `${artistMbid}\u0000${key}`;

/** Whole days from ISO date `from` to ISO date `to`. */
export function daysBetween(from: string, to: string): number {
	return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Median of a non-empty list of numbers (mean of the two middle values when even). */
export function median(values: readonly number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const mid = sorted.length >> 1;
	return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
