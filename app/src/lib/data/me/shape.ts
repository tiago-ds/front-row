/**
 * Data shaping for the I Was There pages: totals, per-artist grouping, the tour an attended show
 * belongs to, the luck score rows, and the groups the long lists are shown in (first times by
 * show, repeats by count, luck rows by tour, the wishlist split by whether it is played lately).
 */
import {
	countedSongs,
	isValidSetlist,
	luckScore,
	sortByDate,
	type Artist,
	type FirstTime,
	type LuckScoreResult,
	type RepeatSong,
	type Setlist,
	type Venue,
	type WishlistSong
} from '@front-row/core';
import { attempt, type Attempt } from '../attempt.ts';
import { groupInOrder } from '../groups.ts';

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

/** True when the items come from more than one artist (then each row names its artist). */
export const spansArtists = (items: readonly { artist: { mbid: string } }[]): boolean =>
	new Set(items.map((item) => item.artist.mbid)).size > 1;

/** One show and the songs first heard there. */
export interface FirstTimesShow {
	setlistId: string;
	date: string;
	venue: Venue;
	artist: Artist;
	items: FirstTime[];
}

/** First times (statistic 14) grouped by the show they happened at, newest show first. */
export function firstTimesByShow(songs: readonly FirstTime[]): FirstTimesShow[] {
	return groupInOrder(songs, (song) => song.setlistId)
		.map(({ key, items: [first, ...rest] }) => ({
			setlistId: key,
			date: first.date,
			venue: first.venue,
			artist: first.artist,
			items: [first, ...rest]
		}))
		.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Songs heard the same number of times. */
export interface RepeatsGroup {
	count: number;
	items: RepeatSong[];
}

/** Repeats (statistic 15) grouped by how many times they were heard, most first. */
export function repeatsByCount(songs: readonly RepeatSong[]): RepeatsGroup[] {
	return groupInOrder(songs, (song) => song.count)
		.map(({ key, items }) => ({ count: key, items }))
		.sort((a, b) => b.count - a.count);
}

/** Luck rows of the shows of one tour (or of the tourless shows of one year). */
export interface LuckGroup {
	tour?: string;
	year: number;
	/** Valid shows each row was ranked against (the group's valid shows but one). */
	others: number;
	items: LuckRow[];
}

/** Luck rows grouped by the tour they were ranked in, in the rows' order (newest first). */
export function luckGroups(rows: readonly LuckRow[]): LuckGroup[] {
	return groupInOrder(rows, (row) => row.group.tour ?? `\u0000${row.group.year}`).map(
		({ items }) => ({
			tour: items[0].group.tour,
			year: items[0].group.year,
			others: Math.max(
				0,
				...items.map((row) => row.group.setlists.filter(isValidSetlist).length - 1)
			),
			items
		})
	);
}

/** The wishlist split in two: songs played lately, and catalog songs that are not, by album. */
export interface WishlistParts {
	/** Chance above 0, most likely first. */
	lately: WishlistSong[];
	/** Chance 0, grouped by album in catalog order (`albumMbid` undefined: no album). */
	notLately: { albumMbid?: string; items: WishlistSong[] }[];
}

/** Splits a wishlist (statistic 12) into songs played lately and the rest, by album. */
export function wishlistParts(songs: readonly WishlistSong[]): WishlistParts {
	return {
		lately: songs.filter((song) => song.chance > 0),
		notLately: groupInOrder(
			songs.filter((song) => song.chance <= 0),
			(song) => song.albumMbid
		).map(({ key, items }) => ({ albumMbid: key, items }))
	};
}
