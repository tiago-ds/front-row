import { validChronological } from '../setlist';
import type { Catalog, CatalogTrack, Setlist, WithSampleSize } from '../types';
import { compareStr, distinctSongs, TitleTally } from './common';

/** Bucket of `albumShareByYear`: a catalog album mbid, a non-catalog original, or a cover. */
export type AlbumShareKey = string | 'other' | 'covers';

/** Album mbid of each catalog song key (the catalog already keeps each key on one album). */
function catalogAlbumByKey(catalog: Catalog): Map<string, string> {
	const map = new Map<string, string>();
	for (const album of catalog.albums)
		for (const track of album.tracks) if (!map.has(track.key)) map.set(track.key, album.mbid);
	return map;
}

/** Plays per album in one year. */
export interface AlbumShareYear {
	year: number;
	/** Valid shows that year. */
	shows: number;
	/** Song plays per album mbid, plus `other` (originals not in the catalog) and `covers`. */
	plays: Record<AlbumShareKey, number>;
}

/** Result of `albumShareByYear`. */
export interface AlbumShareByYearResult extends WithSampleSize {
	/** Oldest year first; years without valid shows are left out. */
	years: AlbumShareYear[];
}

/**
 * Which albums each year's shows drew from: per year, how many song plays came from each studio
 * album, from songs not on any album (`other`) and from covers. A song counts once per show.
 * Only shows of the catalog's artist are used.
 */
export function albumShareByYear(history: Setlist[], catalog: Catalog): AlbumShareByYearResult {
	const shows = validChronological(history).filter((s) => s.artist.mbid === catalog.artistMbid);
	const albumOf = catalogAlbumByKey(catalog);
	const years = new Map<number, AlbumShareYear>();
	// As everywhere else, a song is a cover when any of its plays is flagged as one.
	const coverKeys = new Set(
		shows.flatMap((show) => show.songs.filter((song) => song.coverOf).map((song) => song.key))
	);

	for (const show of shows) {
		const year = Number(show.date.slice(0, 4));
		let entry = years.get(year);
		if (!entry) {
			// Every bucket starts at 0, so each year has the same keys (handy for stacked charts).
			const plays: Record<AlbumShareKey, number> = {};
			for (const album of catalog.albums) plays[album.mbid] = 0;
			plays.other = 0;
			plays.covers = 0;
			years.set(year, (entry = { year, shows: 0, plays }));
		}
		entry.shows++;
		for (const { song } of distinctSongs(show)) {
			// A flagged cover is a cover even when its title matches one of the artist's songs.
			const bucket = coverKeys.has(song.key) ? 'covers' : (albumOf.get(song.key) ?? 'other');
			entry.plays[bucket] = (entry.plays[bucket] ?? 0) + 1;
		}
	}
	return {
		sampleSize: shows.length,
		years: [...years.values()].sort((a, b) => a.year - b.year)
	};
}

/** Catalog songs of one album that were never played live. */
export interface NeverPlayedAlbum {
	mbid: string;
	title: string;
	year?: number;
	songs: CatalogTrack[];
}

/** Result of `neverPlayedLive`. */
export interface NeverPlayedLiveResult extends WithSampleSize {
	/** Catalog order; albums with every song played are left out. */
	albums: NeverPlayedAlbum[];
	/** Number of never-played songs across all albums. */
	total: number;
}

/** Songs from the studio albums and EPs that were never played at any documented show, by album. */
export function neverPlayedLive(history: Setlist[], catalog: Catalog): NeverPlayedLiveResult {
	const shows = validChronological(history).filter((s) => s.artist.mbid === catalog.artistMbid);
	const played = new Set<string>();
	for (const show of shows) for (const { song } of distinctSongs(show)) played.add(song.key);

	const albums: NeverPlayedAlbum[] = [];
	let total = 0;
	for (const album of catalog.albums) {
		const songs = album.tracks.filter((track) => !played.has(track.key));
		if (songs.length === 0) continue;
		total += songs.length;
		albums.push({
			mbid: album.mbid,
			title: album.title,
			...(album.year !== undefined ? { year: album.year } : {}),
			songs
		});
	}
	return { sampleSize: shows.length, albums, total };
}

/** One song of the all-time ranking. */
export interface RankedSong {
	key: string;
	title: string;
	plays: number;
	/** ISO date of the first play. */
	first: string;
	/** ISO date of the latest play. */
	last: string;
	/** Share of the latest `recent` valid shows that included it, 0..1. */
	recentRate: number;
	/** Share of the earlier valid shows that included it, 0..1. */
	pastRate: number;
}

/** Tunables of `allTimeRanking`. */
export interface AllTimeRankingOptions {
	/** How many latest valid shows count as "recent". Default 20. */
	recent?: number;
	/** Minimum past rate (0..1) for a song absent from the recent shows to count as fading. Default 0.3. */
	fadingRate?: number;
}

/** Result of `allTimeRanking`. */
export interface AllTimeRankingResult extends WithSampleSize {
	/** Most played first. */
	songs: RankedSong[];
	/** Songs with a high past rate that are absent from the recent shows. */
	fading: RankedSong[];
}

/**
 * Every song ever played, most played first (plays = shows that included it), with how often it
 * shows up in the latest `recent` shows versus the shows before. `fading` lists the songs that
 * were played at `fadingRate` (30%) or more of the older shows but at none of the latest ones.
 */
export function allTimeRanking(
	history: Setlist[],
	options: AllTimeRankingOptions = {}
): AllTimeRankingResult {
	const { recent = 20, fadingRate = 0.3 } = options;
	const shows = validChronological(history);
	const firstRecent = Math.max(0, shows.length - recent);
	const recentShows = shows.length - firstRecent;
	const pastShows = firstRecent;
	const titles = new TitleTally();
	const acc = new Map<string, { plays: number; first: string; last: string; recent: number }>();

	shows.forEach((show, index) => {
		for (const { song } of distinctSongs(show)) {
			titles.add(song.key, song.name);
			let a = acc.get(song.key);
			if (!a) acc.set(song.key, (a = { plays: 0, first: show.date, last: show.date, recent: 0 }));
			a.plays++;
			a.last = show.date;
			if (index >= firstRecent) a.recent++;
		}
	});

	const songs: RankedSong[] = [...acc].map(([key, a]) => ({
		key,
		title: titles.title(key),
		plays: a.plays,
		first: a.first,
		last: a.last,
		// A rate over zero shows is reported as 0 rather than NaN.
		recentRate: recentShows > 0 ? a.recent / recentShows : 0,
		pastRate: pastShows > 0 ? (a.plays - a.recent) / pastShows : 0
	}));
	// Ties: the most recently played first, then by key.
	songs.sort((a, b) => b.plays - a.plays || compareStr(b.last, a.last) || compareStr(a.key, b.key));
	const fading = songs
		.filter((song) => song.recentRate === 0 && song.pastRate >= fadingRate)
		.sort(
			(a, b) => b.pastRate - a.pastRate || compareStr(b.last, a.last) || compareStr(a.key, b.key)
		);
	return { sampleSize: shows.length, songs, fading };
}

/** One cover song. */
export interface CoverSong {
	key: string;
	title: string;
	originalArtist: { mbid: string; name: string };
	plays: number;
	first: string;
	last: string;
}

/** Result of `covers`. */
export interface CoversResult extends WithSampleSize {
	/** Most played first. */
	covers: CoverSong[];
}

/**
 * Songs by other artists that this artist plays live. A song is a cover when any play is flagged
 * as one; `plays` then counts every show it was played at, flagged or not.
 */
export function covers(history: Setlist[]): CoversResult {
	const shows = validChronological(history);
	const titles = new TitleTally();
	const artists = new TitleTally();
	const artistById = new Map<string, { mbid: string; name: string }>();
	const acc = new Map<string, { plays: number; first: string; last: string; cover: boolean }>();

	for (const show of shows)
		for (const { song } of distinctSongs(show)) {
			titles.add(song.key, song.name);
			let a = acc.get(song.key);
			if (!a)
				acc.set(song.key, (a = { plays: 0, first: show.date, last: show.date, cover: false }));
			a.plays++;
			a.last = show.date;
			if (song.coverOf) {
				a.cover = true;
				artists.add(song.key, song.coverOf.mbid);
				artistById.set(song.coverOf.mbid, song.coverOf);
			}
		}

	const result: CoverSong[] = [];
	for (const [key, a] of acc) {
		if (!a.cover) continue;
		result.push({
			key,
			title: titles.title(key),
			// The original artist most often credited (fans may credit different versions).
			originalArtist: { ...artistById.get(artists.title(key))! },
			plays: a.plays,
			first: a.first,
			last: a.last
		});
	}
	result.sort(
		(a, b) => b.plays - a.plays || compareStr(b.last, a.last) || compareStr(a.key, b.key)
	);
	return { sampleSize: shows.length, covers: result };
}
