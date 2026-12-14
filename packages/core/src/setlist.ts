import type { PerformedSong, Setlist } from './types';

/** Songs that count for statistics: everything except tape intros and outros. */
export function countedSongs(setlist: Setlist): PerformedSong[] {
	return setlist.songs.filter((song) => !song.tape);
}

/** A setlist is valid when it has at least one non-tape song; statistics ignore the others. */
export function isValidSetlist(setlist: Setlist): boolean {
	return setlist.songs.some((song) => !song.tape);
}

/** Setlists sorted oldest first (ties by id), as a new array. */
export function sortByDate(setlists: readonly Setlist[]): Setlist[] {
	return [...setlists].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** Valid setlists sorted oldest first: the usual starting point of every statistic. */
export function validChronological(setlists: readonly Setlist[]): Setlist[] {
	return sortByDate(setlists.filter(isValidSetlist));
}
