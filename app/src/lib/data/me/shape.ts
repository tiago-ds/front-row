/**
 * Data shaping for the I Was There pages: totals, per-artist grouping, the tour an attended show
 * belongs to and the luck score rows.
 */
import {
	countedSongs,
	isValidSetlist,
	luckScore,
	sortByDate,
	type Artist,
	type LuckScoreResult,
	type Setlist
} from '@front-row/core';
import { attempt, type Attempt } from '../attempt.ts';

/** Headline numbers of the overview. */
export interface OverviewTotals {
	/** Attended shows (valid or not: a show without a setlist was still attended). */
	shows: number;
	/** Distinct artists. */
	artists: number;
	/** Song performances heard (tape excluded), counting repeats. */
	songsHeard: number;
	/** Distinct songs heard, a song being (artist, key). */
	uniqueSongs: number;
}

/** Totals of an attended list. */
export function overviewTotals(setlists: readonly Setlist[]): OverviewTotals {
	const artists = new Set<string>();
	const unique = new Set<string>();
	let songsHeard = 0;
	for (const setlist of setlists) {
		artists.add(setlist.artist.mbid);
		if (!isValidSetlist(setlist)) continue;
		for (const song of countedSongs(setlist)) {
			songsHeard++;
			unique.add(`${setlist.artist.mbid}\u0000${song.key}`);
		}
	}
	return { shows: setlists.length, artists: artists.size, songsHeard, uniqueSongs: unique.size };
}

/** One artist the visitor has seen. */
export interface ArtistSeen {
	artist: Artist;
	shows: number;
	/** ISO date of the first and the latest attended show. */
	first: string;
	last: string;
}

/** Artists of an attended list, most seen first (then by name). */
export function artistsSeen(setlists: readonly Setlist[]): ArtistSeen[] {
	const byArtist = new Map<string, ArtistSeen>();
	for (const setlist of sortByDate(setlists)) {
		const seen = byArtist.get(setlist.artist.mbid);
		if (seen) {
			seen.shows++;
			seen.last = setlist.date;
		} else
			byArtist.set(setlist.artist.mbid, {
				artist: setlist.artist,
				shows: 1,
				first: setlist.date,
				last: setlist.date
			});
	}
	return [...byArtist.values()].sort(
		(a, b) => b.shows - a.shows || a.artist.name.localeCompare(b.artist.name)
	);
}

/** Attended shows, newest first. */
export const newestFirst = (setlists: readonly Setlist[]): Setlist[] =>
	sortByDate(setlists).reverse();

/** Attended shows of one artist. */
export const showsOfArtist = (setlists: readonly Setlist[], mbid: string): Setlist[] =>
	setlists.filter((s) => s.artist.mbid === mbid);

/** The group of shows an attended show is compared with for its luck score. */
export interface TourGroup {
	/** Tour name, or `undefined` when the show had none (then: tourless shows of the same year). */
	tour?: string;
	year: number;
	setlists: Setlist[];
}

/**
 * The shows of the same tour as `show` in the artist's history (the show itself included even
 * when the loaded history does not reach back to it). Tourless shows are grouped by year.
 */
export function tourGroup(show: Setlist, history: readonly Setlist[]): TourGroup {
	const year = Number(show.date.slice(0, 4));
	const same = show.tour
		? (s: Setlist) => s.tour === show.tour
		: (s: Setlist) => !s.tour && s.date.startsWith(String(year));
	const byId = new Map<string, Setlist>();
	for (const s of history) if (s.artist.mbid === show.artist.mbid && same(s)) byId.set(s.id, s);
	byId.set(show.id, show);
	return { tour: show.tour, year, setlists: sortByDate([...byId.values()]) };
}

/** Luck score of one attended show, with the group it was ranked in. */
export interface LuckRow {
	show: Setlist;
	group: TourGroup;
	result: Attempt<LuckScoreResult>;
}

/**
 * Luck score (statistic 13) of each valid attended show against its tour, newest first. Shows
 * whose group has fewer than two valid shows are left out: there is nothing to rank against.
 */
export function luckRows(attended: readonly Setlist[], history: readonly Setlist[]): LuckRow[] {
	return newestFirst(attended.filter(isValidSetlist))
		.map((show) => ({ show, group: tourGroup(show, history) }))
		.filter(({ group }) => group.setlists.filter(isValidSetlist).length >= 2)
		.map(({ show, group }) => ({
			show,
			group,
			result: attempt(() => luckScore(show, group.setlists))
		}));
}
