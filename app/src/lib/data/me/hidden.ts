/**
 * Artists hidden from the I Was There summary (support acts, festival line-ups): their shows stay
 * stored, but every statistic and view of /me reads only the visible ones. Pure helpers over the
 * attended setlists and the hidden artists (`storage.ts`); unit tested in `hidden.test.ts`.
 */
import type { Setlist } from '@front-row/core';
import type { HiddenArtist } from './storage.ts';

/** The attended setlists whose artist is not hidden. */
export function visibleSetlists(
	setlists: readonly Setlist[],
	hidden: ReadonlySet<string>
): Setlist[] {
	return hidden.size === 0
		? [...setlists]
		: setlists.filter((setlist) => !hidden.has(setlist.artist.mbid));
}

/** How many of `setlists` belong to hidden artists. */
export const hiddenShowCount = (
	setlists: readonly Setlist[],
	hidden: ReadonlySet<string>
): number => setlists.filter((setlist) => hidden.has(setlist.artist.mbid)).length;

/** One hidden artist as listed on /me, with how many stored shows it hides. */
export interface HiddenArtistRow extends HiddenArtist {
	shows: number;
}

/** The hidden artists with their stored show counts, by name. */
export function hiddenArtistRows(
	hidden: readonly HiddenArtist[],
	setlists: readonly Setlist[]
): HiddenArtistRow[] {
	const counts = new Map<string, number>();
	for (const setlist of setlists)
		counts.set(setlist.artist.mbid, (counts.get(setlist.artist.mbid) ?? 0) + 1);
	return hidden
		.map((artist) => ({ ...artist, shows: counts.get(artist.mbid) ?? 0 }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
