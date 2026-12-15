import { countedSongs, validChronological } from '../setlist';
import type { Setlist, WithSampleSize } from '../types';
import { compareStr, daysBetween, distinctSongs, median, TitleTally } from './common';

/** Behaviour tags of a song in the window. */
export type SongTag = 'opener' | 'closer' | 'encore' | 'rarity' | 'new';

/** How likely one song is to be played, from the window. */
export interface SongChance {
	key: string;
	/** Display title (the most common spelling in the window). */
	title: string;
	/** Valid shows in the window where it was played. */
	plays: number;
	/** plays / sampleSize, 0..1. */
	chance: number;
	isCover: boolean;
	/** ISO date of the latest play in the window. */
	lastPlayed: string;
	/**
	 * `opener` opened ≥ 40% of the shows it was in, `closer` ended ≥ 40% of them (encores
	 * included, like `positionMatrix`'s closer),
	 * `encore` in an encore ≥ 50%, `rarity` chance < 10%, `new` first ever play inside the window
	 * (only when `history` is given).
	 */
	tags: SongTag[];
}

/** Result of `songChances`. */
export interface SongChancesResult extends WithSampleSize {
	/** Sorted by chance, highest first. */
	songs: SongChance[];
}

/** Running totals of one song while scanning the window. */
interface SongAccumulator {
	plays: number;
	opener: number;
	closer: number;
	encore: number;
	cover: boolean;
	lastPlayed: string;
}

/**
 * Keys whose first ever play (over the history and the window together) is on or after the
 * window's first show date. Using the date range rather than the window's own shows means a song
 * that debuted at a tourless festival during the tour still counts as new.
 */
function newSongs(windowShows: Setlist[], history: Setlist[]): Set<string> {
	const start = windowShows[0]!.date;
	const all = [...validChronological(history), ...windowShows];
	// When the window reaches back to the oldest known show, that is where the data starts, not
	// where the songs debuted: nothing can be told apart as new (as in `debutsAndReturns`).
	if (all.every((show) => show.date >= start)) return new Set();
	const first = new Map<string, string>();
	for (const show of all)
		for (const { song } of distinctSongs(show)) {
			const seen = first.get(song.key);
			if (seen === undefined || show.date < seen) first.set(song.key, show.date);
		}
	const out = new Set<string>();
	for (const [key, date] of first) if (date >= start) out.add(key);
	return out;
}

/**
 * How likely each song is to be played tonight: the share of the recent shows
 * (`RecentWindow.setlists`) that included it. A song counts once per show however many times it
 * was played. A song is a cover when any of its plays is flagged as one. Pass the full `history`
 * to get the `new` tag (first ever play on or after the window's first show date).
 */
export function songChances(window: Setlist[], history?: Setlist[]): SongChancesResult {
	const shows = validChronological(window);
	const n = shows.length;
	const stats = new Map<string, SongAccumulator>();
	const titles = new TitleTally();

	for (const show of shows) {
		const counted = countedSongs(show);
		const opener = counted[0]?.key;
		// The closer is the last song of the night, encores included (as in positionMatrix).
		const closer = counted.at(-1)?.key;
		const inEncore = new Set(counted.filter((song) => song.encore > 0).map((song) => song.key));
		for (const { song } of distinctSongs(show)) {
			let acc = stats.get(song.key);
			if (!acc) {
				acc = { plays: 0, opener: 0, closer: 0, encore: 0, cover: false, lastPlayed: '' };
				stats.set(song.key, acc);
			}
			titles.add(song.key, song.name);
			acc.plays++;
			acc.lastPlayed = show.date; // shows are oldest first, so the last write is the latest
			if (song.key === opener) acc.opener++;
			if (song.key === closer) acc.closer++;
			if (inEncore.has(song.key)) acc.encore++;
			// Fans do not always flag a cover: one flagged play is enough.
			if (song.coverOf) acc.cover = true;
		}
	}

	const debutedInWindow = history && n > 0 ? newSongs(shows, history) : new Set<string>();
	const songs: SongChance[] = [...stats].map(([key, acc]) => {
		const chance = acc.plays / n;
		const tags: SongTag[] = [];
		if (acc.opener / acc.plays >= 0.4) tags.push('opener');
		if (acc.closer / acc.plays >= 0.4) tags.push('closer');
		if (acc.encore / acc.plays >= 0.5) tags.push('encore');
		if (chance < 0.1) tags.push('rarity');
		if (debutedInWindow.has(key)) tags.push('new');
		return {
			key,
			title: titles.title(key),
			plays: acc.plays,
			chance,
			isCover: acc.cover,
			lastPlayed: acc.lastPlayed,
			tags
		};
	});
	// Ties: the most recently played first, then by key so the order is stable.
	songs.sort(
		(a, b) =>
			b.chance - a.chance || compareStr(b.lastPlayed, a.lastPlayed) || compareStr(a.key, b.key)
	);
	return { sampleSize: n, songs };
}

/** One slot of the predicted setlist. */
export interface LikelySetlistItem {
	key: string;
	title: string;
	chance: number;
	/** Mean relative position (index / length) over the shows it was in, 0..1. */
	meanPosition: number;
	/** True when the song goes in the encore (encore rate ≥ 50%). */
	encore: boolean;
}

/** Result of `likelySetlist`. */
export interface LikelySetlistResult extends WithSampleSize {
	/** Expected length: median valid show length in the window. */
	length: number;
	/** Main set in predicted order, then the encore. */
	items: LikelySetlistItem[];
}

/**
 * Our best guess at tonight's setlist: as many songs as a typical show has (the median length,
 * rounded half up), picking the most likely songs, in the order they usually come, with the songs
 * that are mostly played as encores at the end.
 */
export function likelySetlist(window: Setlist[]): LikelySetlistResult {
	const shows = validChronological(window);
	const { sampleSize, songs } = songChances(shows);
	if (sampleSize === 0) return { sampleSize, length: 0, items: [] };

	// Median show length in counted songs; an even count gives a .5 median, rounded half up.
	const length = Math.round(median(shows.map((show) => countedSongs(show).length)));

	const positions = new Map<string, { sum: number; encore: number }>();
	for (const show of shows) {
		const total = countedSongs(show).length;
		for (const { song, index } of distinctSongs(show)) {
			const acc = positions.get(song.key) ?? { sum: 0, encore: 0 };
			acc.sum += index / total;
			if (song.encore > 0) acc.encore++;
			positions.set(song.key, acc);
		}
	}

	// songChances is already sorted by chance (ties: most recent, then key).
	const items: LikelySetlistItem[] = songs.slice(0, length).map((song) => {
		const acc = positions.get(song.key)!;
		return {
			key: song.key,
			title: song.title,
			chance: song.chance,
			meanPosition: acc.sum / song.plays,
			encore: acc.encore / song.plays >= 0.5
		};
	});
	items.sort(
		(a, b) =>
			Number(a.encore) - Number(b.encore) ||
			a.meanPosition - b.meanPosition ||
			b.chance - a.chance ||
			compareStr(a.key, b.key)
	);
	return { sampleSize, length, items };
}

/** Where in the show one song tends to be played. */
export interface PositionRow {
	key: string;
	title: string;
	plays: number;
	/** Main-set plays per relative-position bin (`bins` entries, from the start to the end of the main set). */
	counts: number[];
	/** Plays in an encore. */
	encore: number;
}

/** The song that most often starts or ends the whole show. */
export interface ShowEdge {
	key: string;
	title: string;
	/** Valid shows it started (or ended). */
	shows: number;
	/** shows / sampleSize, 0..1. */
	rate: number;
}

/** Result of `positionMatrix`. */
export interface PositionMatrixResult extends WithSampleSize {
	bins: number;
	/** Sorted by mean position. */
	rows: PositionRow[];
	/** The song most often first in the show. */
	opener?: ShowEdge;
	/**
	 * The song most often last in the show, encores included: when the show ends with an
	 * encore, that is the encore's last song, not the main set's.
	 */
	closer?: ShowEdge;
}

/**
 * Where in the show each song tends to come: the main set is cut into `bins` equal slices from
 * the first to the last song, and each play falls into one slice; encore plays are counted apart.
 * Rows go from songs that open the show to songs that close it (encore plays count as the end).
 */
export function positionMatrix(window: Setlist[], bins = 10): PositionMatrixResult {
	if (!Number.isInteger(bins) || bins < 1) throw new RangeError(`bins must be a positive integer`);
	const shows = validChronological(window);
	const rows = new Map<string, PositionRow & { positionSum: number }>();
	const titles = new TitleTally();
	const firsts = new Map<string, number>();
	const lasts = new Map<string, number>();

	for (const show of shows) {
		const counted = countedSongs(show);
		const first = counted[0]?.key;
		const last = counted.at(-1)?.key;
		if (first) firsts.set(first, (firsts.get(first) ?? 0) + 1);
		if (last) lasts.set(last, (lasts.get(last) ?? 0) + 1);

		// Positions are relative to the main set, so the bins span it from first to last song;
		// encore plays have their own column.
		const mainLength = countedSongs(show).filter((song) => song.encore === 0).length;
		for (const { song, index } of distinctSongs(show)) {
			let row = rows.get(song.key);
			if (!row) {
				row = {
					key: song.key,
					title: '',
					plays: 0,
					counts: new Array<number>(bins).fill(0),
					encore: 0,
					positionSum: 0
				};
				rows.set(song.key, row);
			}
			titles.add(song.key, song.name);
			row.plays++;
			if (song.encore > 0) {
				row.encore++;
				row.positionSum += 1; // an encore play sits at the very end
			} else {
				// Main-set songs come before encores, so `index` is also the main-set index.
				const relative = index / mainLength;
				row.counts[Math.min(bins - 1, Math.floor(relative * bins))]!++;
				row.positionSum += relative;
			}
		}
	}

	const sorted = [...rows.values()].sort(
		(a, b) => a.positionSum / a.plays - b.positionSum / b.plays || compareStr(a.key, b.key)
	);
	const result: PositionMatrixResult = {
		sampleSize: shows.length,
		bins,
		rows: sorted.map(({ positionSum: _, ...row }) => ({ ...row, title: titles.title(row.key) }))
	};
	const edge = (counts: Map<string, number>): ShowEdge | undefined => {
		// Most shows wins; ties go to the smaller key so the result is deterministic.
		let best: [string, number] | undefined;
		for (const entry of counts) {
			if (
				!best ||
				entry[1] > best[1] ||
				(entry[1] === best[1] && compareStr(entry[0], best[0]) < 0)
			)
				best = entry;
		}
		if (!best) return undefined;
		const [key, count] = best;
		return { key, title: titles.title(key), shows: count, rate: count / shows.length };
	};
	const opener = edge(firsts);
	const closer = edge(lasts);
	if (opener) result.opener = opener;
	if (closer) result.closer = closer;
	return result;
}

/** Similarity of one show to the previous valid show. */
export interface VariationPoint {
	date: string;
	setlistId: string;
	/** Jaccard similarity of the two song sets, 0..1. */
	similarity: number;
}

/** Result of `variationIndex`. */
export interface VariationIndexResult extends WithSampleSize {
	/** Mean similarity; null with fewer than two valid shows. */
	mean: number | null;
	/** One point per valid show after the first, oldest first. */
	series: VariationPoint[];
}

/**
 * How much the setlist changes from one show to the next: for each show, the songs it shares
 * with the previous show divided by all the songs of the two shows (1 = same songs, 0 = no song
 * in common; order does not matter). Not rounded.
 */
export function variationIndex(setlists: Setlist[]): VariationIndexResult {
	const shows = validChronological(setlists);
	const series: VariationPoint[] = [];
	let previous: Set<string> | undefined;
	for (const show of shows) {
		const current = new Set(countedSongs(show).map((song) => song.key));
		if (previous) {
			let shared = 0;
			for (const key of current) if (previous.has(key)) shared++;
			const union = previous.size + current.size - shared;
			series.push({ date: show.date, setlistId: show.id, similarity: shared / union });
		}
		previous = current;
	}
	// Not rounded: the UI formats it.
	const mean =
		series.length > 0 ? series.reduce((sum, p) => sum + p.similarity, 0) / series.length : null;
	return { sampleSize: shows.length, mean, series };
}

/** A debut or a return of a song. */
export interface SongEvent {
	key: string;
	title: string;
	date: string;
	setlistId: string;
	/** Returns only: valid shows in between that did not include the song. */
	gapShows?: number;
	/** Returns only: days since the previous play. */
	gapDays?: number;
}

/** Tunables of `debutsAndReturns`. */
export interface DebutsAndReturnsOptions {
	/** How many latest valid shows count as "recent". Default 20. */
	recent?: number;
	/** Minimum shows without the song for a play to count as a return. Default 25. */
	gap?: number;
}

/** Result of `debutsAndReturns`. */
export interface DebutsAndReturnsResult extends WithSampleSize {
	/** First ever plays inside the recent shows, newest first. */
	debuts: SongEvent[];
	/** Songs back after a long gap, inside the recent shows, newest first. */
	returns: SongEvent[];
}

/**
 * Songs played for the first time in the latest shows, and songs that came back in the latest
 * shows after at least `gap` shows without them. The oldest known show never yields debuts
 * (it is just where the data starts).
 */
export function debutsAndReturns(
	history: Setlist[],
	options: DebutsAndReturnsOptions = {}
): DebutsAndReturnsResult {
	const { recent = 20, gap = 25 } = options;
	const shows = validChronological(history);
	const firstRecent = Math.max(0, shows.length - recent);
	const last = new Map<string, { index: number; date: string }>();
	const debuts: (SongEvent & { order: number })[] = [];
	const returns: (SongEvent & { order: number })[] = [];

	shows.forEach((show, index) => {
		for (const { song, index: position } of distinctSongs(show)) {
			const previous = last.get(song.key);
			last.set(song.key, { index, date: show.date });
			if (index < firstRecent) continue;
			// `order` sorts events of the same show in performed order.
			const event = { key: song.key, title: song.name, date: show.date, setlistId: show.id };
			const order = index * 10_000 - position;
			if (!previous) {
				// Every song of the first known show would look like a debut, but it is only the
				// start of the data, so that show never yields debuts.
				if (index > 0) debuts.push({ ...event, order });
			} else {
				// Shows in between that did not include the song.
				const gapShows = index - previous.index - 1;
				if (gapShows >= gap)
					returns.push({
						...event,
						gapShows,
						gapDays: daysBetween(previous.date, show.date),
						order
					});
			}
		}
	});

	const newestFirst = (events: (SongEvent & { order: number })[]): SongEvent[] =>
		events.sort((a, b) => b.order - a.order).map(({ order: _, ...event }) => event);
	return { sampleSize: shows.length, debuts: newestFirst(debuts), returns: newestFirst(returns) };
}

/** A song much more likely in one country than elsewhere. */
export interface RegionalSong {
	key: string;
	title: string;
	/** Chance in this country, 0..1. */
	chance: number;
	/** Chance in all other countries, 0..1. */
	chanceElsewhere: number;
}

/** Regional songs of one country. */
export interface RegionalCountry {
	countryCode: string;
	countryName: string;
	/** Valid shows in this country. */
	shows: number;
	/** Sorted by chance, highest first. */
	songs: RegionalSong[];
}

/** Tunables of `regionalSongs`. */
export interface RegionalSongsOptions {
	/** Minimum valid shows for a country to be considered. Default 3. */
	minShows?: number;
}

/** Result of `regionalSongs`. */
export interface RegionalSongsResult extends WithSampleSize {
	/** Countries with at least one regional song, most shows first. */
	countries: RegionalCountry[];
}

/**
 * Songs the artist plays almost only in one country: played at 30% or more of the shows there
 * and at 5% or less of the shows everywhere else. Countries with fewer than `minShows` shows, or
 * where every show was played, are skipped.
 */
export function regionalSongs(
	history: Setlist[],
	options: RegionalSongsOptions = {}
): RegionalSongsResult {
	const { minShows = 3 } = options;
	const shows = validChronological(history);
	const total = new Map<string, number>();
	const titles = new TitleTally();
	const countries = new Map<string, { name: string; shows: number; plays: Map<string, number> }>();

	for (const show of shows) {
		const { countryCode, countryName } = show.venue.city;
		// A venue without a known country is no region of its own.
		if (!countryCode) {
			for (const { song } of distinctSongs(show)) {
				titles.add(song.key, song.name);
				total.set(song.key, (total.get(song.key) ?? 0) + 1);
			}
			continue;
		}
		let country = countries.get(countryCode);
		if (!country)
			countries.set(countryCode, (country = { name: countryName, shows: 0, plays: new Map() }));
		country.shows++;
		for (const { song } of distinctSongs(show)) {
			titles.add(song.key, song.name);
			total.set(song.key, (total.get(song.key) ?? 0) + 1);
			country.plays.set(song.key, (country.plays.get(song.key) ?? 0) + 1);
		}
	}

	const result: RegionalCountry[] = [];
	for (const [countryCode, country] of countries) {
		const elsewhereShows = shows.length - country.shows;
		// With every show in one country there is nothing to compare against.
		if (country.shows < minShows || elsewhereShows === 0) continue;
		const songs: RegionalSong[] = [];
		for (const [key, plays] of country.plays) {
			const chance = plays / country.shows;
			const chanceElsewhere = (total.get(key)! - plays) / elsewhereShows;
			if (chance >= 0.3 && chanceElsewhere <= 0.05)
				songs.push({ key, title: titles.title(key), chance, chanceElsewhere });
		}
		if (songs.length === 0) continue;
		songs.sort(
			(a, b) =>
				b.chance - a.chance || a.chanceElsewhere - b.chanceElsewhere || compareStr(a.key, b.key)
		);
		result.push({ countryCode, countryName: country.name, shows: country.shows, songs });
	}
	result.sort((a, b) => b.shows - a.shows || compareStr(a.countryCode, b.countryCode));
	return { sampleSize: shows.length, countries: result };
}
