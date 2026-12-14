import { validChronological } from '../setlist';
import type { Artist, Catalog, Setlist, Venue, WithSampleSize } from '../types';
import { compareStr, distinctSongs, songId, TitleTally, uniqueById } from './common';
import { songChances } from './tonight';

/*
 * I Was There statistics run on the visitor's attended setlists, which may mix artists. A song is
 * identified by the pair (artist mbid, song key).
 */

/** The visitor's valid shows, oldest first, each setlist once (attended lists may repeat one). */
const attendedShows = (attended: Setlist[]): Setlist[] => validChronological(uniqueById(attended));

/** A song of one artist, as heard by the visitor. */
export interface HeardSongRef {
	artistMbid: string;
	key: string;
	title: string;
}

/** One catalog track in the mosaic. */
export interface MosaicTrack {
	key: string;
	title: string;
	position: number;
	/** Number of attended shows where it was played. */
	timesHeard: number;
}

/** One album in the mosaic. */
export interface MosaicAlbum {
	mbid: string;
	title: string;
	year?: number;
	tracks: MosaicTrack[];
}

/** Result of `heardMosaic`. */
export interface HeardMosaicResult extends WithSampleSize {
	/** Catalog order. */
	albums: MosaicAlbum[];
	/** Catalog tracks heard at least once. */
	heard: number;
	/** Catalog tracks in total. */
	total: number;
}

/**
 * For every song on the artist's albums, how many of the visitor's shows it was played at, so
 * the UI can show which parts of the discography they have heard live. Only shows of the
 * catalog's artist count; `sampleSize` is the number of those shows.
 */
export function heardMosaic(attended: Setlist[], catalog: Catalog): HeardMosaicResult {
	const shows = attendedShows(attended).filter((s) => s.artist.mbid === catalog.artistMbid);
	const heard = new Map<string, number>();
	for (const show of shows)
		for (const { song } of distinctSongs(show)) heard.set(song.key, (heard.get(song.key) ?? 0) + 1);

	let heardCount = 0;
	let total = 0;
	const albums: MosaicAlbum[] = catalog.albums.map((album) => ({
		mbid: album.mbid,
		title: album.title,
		...(album.year !== undefined ? { year: album.year } : {}),
		tracks: album.tracks.map((track) => {
			const timesHeard = heard.get(track.key) ?? 0;
			total++;
			if (timesHeard > 0) heardCount++;
			return { key: track.key, title: track.title, position: track.position, timesHeard };
		})
	}));
	return { sampleSize: shows.length, albums, heard: heardCount, total };
}

/** A song the visitor has not heard yet. */
export interface WishlistSong {
	key: string;
	title: string;
	/** Current chance in the window, 0..1 (0 for catalog songs not played lately). */
	chance: number;
	/** Album mbid when the song is in the catalog. */
	albumMbid?: string;
}

/** Result of `wishlist`. */
export interface WishlistResult extends WithSampleSize {
	/** Highest chance first. */
	songs: WishlistSong[];
}

/**
 * Songs the visitor has never heard live, the ones most likely to be played next first. With a
 * catalog, album songs that are not being played lately are added at the end with chance 0, in
 * album order. `sampleSize` is the window size (the chances come from it).
 */
export function wishlist(
	attended: Setlist[],
	window: Setlist[],
	catalog?: Catalog
): WishlistResult {
	const { sampleSize, songs } = songChances(window);
	// The window's artist; with an empty window, the catalog's.
	const artistMbid = validChronological(window).at(-1)?.artist.mbid ?? catalog?.artistMbid;
	const heard = new Set<string>();
	for (const show of attendedShows(attended))
		if (show.artist.mbid === artistMbid)
			for (const { song } of distinctSongs(show)) heard.add(song.key);

	const useCatalog = catalog !== undefined && catalog.artistMbid === artistMbid;
	const albumOf = new Map<string, string>();
	if (useCatalog)
		for (const album of catalog.albums)
			for (const track of album.tracks)
				if (!albumOf.has(track.key)) albumOf.set(track.key, album.mbid);

	// songChances is sorted by chance (ties: most recent first), and every catalog song appended
	// after it has chance 0 and comes in catalog order, so the result needs no further sort.
	const result: WishlistSong[] = [];
	const listed = new Set<string>();
	for (const song of songs) {
		listed.add(song.key);
		if (heard.has(song.key)) continue;
		const albumMbid = albumOf.get(song.key);
		result.push({
			key: song.key,
			title: song.title,
			chance: song.chance,
			...(albumMbid !== undefined ? { albumMbid } : {})
		});
	}
	if (useCatalog)
		for (const album of catalog.albums)
			for (const track of album.tracks)
				if (!listed.has(track.key) && !heard.has(track.key)) {
					listed.add(track.key);
					result.push({ key: track.key, title: track.title, chance: 0, albumMbid: album.mbid });
				}
	return { sampleSize, songs: result };
}

/** Result of `luckScore`. */
export interface LuckScoreResult extends WithSampleSize {
	/** Mean over the show's songs of (1 − chance in the tour), 0..1; higher is rarer. */
	score: number;
	/** Share of the tour's other valid shows with a strictly lower score, 0..1 (0 when alone). */
	percentile: number;
}

/**
 * How lucky the visitor was at a show: the average rarity of the songs played that night
 * (a song played at every tour show is not rare; one played only that night is very rare), and
 * the share of the tour's other shows that had a less rare setlist. The attended show is added
 * to the tour if missing.
 */
export function luckScore(attendedShow: Setlist, tourSetlists: Setlist[]): LuckScoreResult {
	// The attended show belongs to the tour even if the caller left it out of the list.
	const shows = validChronological(uniqueById([...tourSetlists, attendedShow]));
	const chance = new Map(songChances(shows).songs.map((song) => [song.key, song.chance]));
	const scoreOf = (show: Setlist): number => {
		const songs = distinctSongs(show);
		if (songs.length === 0) return 0; // an empty or tape-only setlist is not rare, just unknown
		return songs.reduce((sum, { song }) => sum + 1 - (chance.get(song.key) ?? 0), 0) / songs.length;
	};
	const score = scoreOf(attendedShow);
	const others = shows.filter((show) => show.id !== attendedShow.id);
	// Strictly lower: shows tied with the attended one do not count as beaten.
	const lower = others.filter((show) => scoreOf(show) < score).length;
	return {
		sampleSize: shows.length,
		score,
		percentile: others.length > 0 ? lower / others.length : 0
	};
}

/** The first time the visitor heard a song. */
export interface FirstTime extends HeardSongRef {
	artist: Artist;
	setlistId: string;
	date: string;
	venue: Venue;
}

/** Result of `firstTimes`. */
export interface FirstTimesResult extends WithSampleSize {
	/** Newest first. */
	songs: FirstTime[];
}

/**
 * The show where the visitor heard each song for the first time (newest first). The same title by
 * two artists is two songs.
 */
export function firstTimes(attended: Setlist[]): FirstTimesResult {
	const shows = attendedShows(attended);
	const firsts = new Map<string, FirstTime & { order: number }>();
	shows.forEach((show, index) => {
		for (const { song, index: position } of distinctSongs(show)) {
			const id = songId(show.artist.mbid, song.key);
			if (firsts.has(id)) continue;
			firsts.set(id, {
				artistMbid: show.artist.mbid,
				key: song.key,
				title: song.name, // the spelling of that night
				artist: show.artist,
				setlistId: show.id,
				date: show.date,
				venue: show.venue,
				// Newest show first; songs of the same show in performed order.
				order: index * 10_000 - position
			});
		}
	});
	const songs = [...firsts.values()]
		.sort((a, b) => b.order - a.order)
		.map(({ order: _, ...first }) => first);
	return { sampleSize: shows.length, songs };
}

/** A song heard more than once. */
export interface RepeatSong extends HeardSongRef {
	artist: Artist;
	count: number;
	/** The shows where it was heard, oldest first. */
	shows: { setlistId: string; date: string }[];
}

/** Result of `repeats`. */
export interface RepeatsResult extends WithSampleSize {
	/** Most heard first. */
	songs: RepeatSong[];
}

/** Songs the visitor heard at more than one show, most heard first. */
export function repeats(attended: Setlist[]): RepeatsResult {
	const shows = attendedShows(attended);
	const titles = new TitleTally();
	const heard = new Map<
		string,
		{ artist: Artist; key: string; shows: { setlistId: string; date: string }[] }
	>();
	for (const show of shows)
		for (const { song } of distinctSongs(show)) {
			const id = songId(show.artist.mbid, song.key);
			titles.add(id, song.name);
			let entry = heard.get(id);
			if (!entry) heard.set(id, (entry = { artist: show.artist, key: song.key, shows: [] }));
			entry.shows.push({ setlistId: show.id, date: show.date });
		}

	const songs: RepeatSong[] = [];
	for (const [id, entry] of heard)
		if (entry.shows.length > 1)
			songs.push({
				artistMbid: entry.artist.mbid,
				key: entry.key,
				title: titles.title(id),
				artist: entry.artist,
				count: entry.shows.length,
				shows: entry.shows
			});
	// Ties: the most recently heard first, then by key and artist mbid.
	songs.sort(
		(a, b) =>
			b.count - a.count ||
			compareStr(b.shows.at(-1)!.date, a.shows.at(-1)!.date) ||
			compareStr(a.key, b.key) ||
			compareStr(a.artistMbid, b.artistMbid)
	);
	return { sampleSize: shows.length, songs };
}

/** Attended shows in one city. */
export interface GeoPoint {
	city: string;
	state?: string;
	countryCode: string;
	countryName: string;
	lat: number;
	lng: number;
	count: number;
	setlistIds: string[];
}

/** Result of `showsGeo`. */
export interface ShowsGeoResult extends WithSampleSize {
	/** Cities with coordinates, most shows first. */
	points: GeoPoint[];
	/** Valid shows whose city has no coordinates. */
	withoutCoords: number;
	/** Shows per year, oldest first. */
	perYear: { year: number; count: number }[];
}

/**
 * Where and when the visitor went to shows: one map point per city, the number of shows in cities
 * without coordinates, and shows per year. Each setlist counts as a show, so a festival night
 * with two artists counts twice.
 */
export function showsGeo(attended: Setlist[]): ShowsGeoResult {
	const shows = attendedShows(attended);
	const points = new Map<string, GeoPoint>();
	const years = new Map<number, number>();
	let withoutCoords = 0;
	for (const show of shows) {
		const year = Number(show.date.slice(0, 4));
		years.set(year, (years.get(year) ?? 0) + 1);
		const city = show.venue.city;
		if (city.lat === undefined || city.lng === undefined) {
			withoutCoords++;
			continue;
		}
		// One point per city (country, state and name), at the coordinates of its first show.
		const id = `${city.countryCode}\u0000${city.state ?? ''}\u0000${city.name}`;
		let point = points.get(id);
		if (!point) {
			point = {
				city: city.name,
				...(city.state !== undefined ? { state: city.state } : {}),
				countryCode: city.countryCode,
				countryName: city.countryName,
				lat: city.lat,
				lng: city.lng,
				count: 0,
				setlistIds: []
			};
			points.set(id, point);
		}
		point.count++;
		point.setlistIds.push(show.id);
	}
	return {
		sampleSize: shows.length,
		points: [...points.values()].sort((a, b) => b.count - a.count || compareStr(a.city, b.city)),
		withoutCoords,
		perYear: [...years].map(([year, count]) => ({ year, count })).sort((a, b) => a.year - b.year)
	};
}

/** Totals of one fan in a comparison. */
export interface FanTotals {
	shows: number;
	/** Distinct songs heard. */
	songs: number;
}

/** Result of `compareFans`. */
export interface CompareFansResult extends WithSampleSize {
	/** Setlists both fans attended (same setlist id), newest first. */
	sharedShows: Setlist[];
	bothHeard: HeardSongRef[];
	onlyMine: HeardSongRef[];
	onlyTheirs: HeardSongRef[];
	mine: FanTotals;
	theirs: FanTotals;
}

/**
 * Compares two fans' attended lists: shared shows, songs both heard, songs only one heard.
 * `sampleSize` counts distinct valid shows across both lists.
 */
export function compareFans(mine: Setlist[], theirs: Setlist[]): CompareFansResult {
	const mineShows = attendedShows(mine);
	const theirShows = attendedShows(theirs);
	const titles = new TitleTally();
	const heardBy = (shows: Setlist[]): Map<string, { artistMbid: string; key: string }> => {
		const out = new Map<string, { artistMbid: string; key: string }>();
		for (const show of shows)
			for (const { song } of distinctSongs(show)) {
				const id = songId(show.artist.mbid, song.key);
				if (!out.has(id)) out.set(id, { artistMbid: show.artist.mbid, key: song.key });
			}
		return out;
	};
	const mineSongs = heardBy(mineShows);
	const theirSongs = heardBy(theirShows);
	// Display titles come from each distinct show once, so a shared show is not counted twice.
	const allShows = uniqueById([...mineShows, ...theirShows]);
	for (const show of allShows)
		for (const { song } of distinctSongs(show))
			titles.add(songId(show.artist.mbid, song.key), song.name);

	const ref = (id: string, song: { artistMbid: string; key: string }): HeardSongRef => ({
		...song,
		title: titles.title(id)
	});
	const byTitle = (a: HeardSongRef, b: HeardSongRef) =>
		compareStr(a.key, b.key) || compareStr(a.artistMbid, b.artistMbid);
	const bothHeard: HeardSongRef[] = [];
	const onlyMine: HeardSongRef[] = [];
	const onlyTheirs: HeardSongRef[] = [];
	for (const [id, song] of mineSongs)
		(theirSongs.has(id) ? bothHeard : onlyMine).push(ref(id, song));
	for (const [id, song] of theirSongs) if (!mineSongs.has(id)) onlyTheirs.push(ref(id, song));

	const theirIds = new Set(theirShows.map((show) => show.id));
	const sharedShows = mineShows.filter((show) => theirIds.has(show.id)).reverse();
	return {
		sampleSize: allShows.length,
		sharedShows,
		bothHeard: bothHeard.sort(byTitle),
		onlyMine: onlyMine.sort(byTitle),
		onlyTheirs: onlyTheirs.sort(byTitle),
		mine: { shows: mineShows.length, songs: mineSongs.size },
		theirs: { shows: theirShows.length, songs: theirSongs.size }
	};
}
