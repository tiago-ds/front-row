import { countedSongs, validChronological } from '../setlist';
import type { Artist, Setlist, Venue, WithSampleSize } from '../types';
import { compareStr, distinctSongs, median, uniqueById } from './common';

/*
 * Moments: the notable things about each show the visitor attended (a debut, a comeback, a rare
 * song...). Each attended show is read against its artist's known history, which may be partial
 * (only the newest pages loaded), so every kind that depends on what came before or after the
 * show checks that the loaded history covers it before claiming anything.
 */

/** A `rarity` is a song played in fewer than this share of its tour's valid shows. */
export const MOMENT_RARITY_MAX_RATE = 0.1;
/** `rarity` and `length` need a tour (or tourless year) with at least this many valid shows. */
export const MOMENT_MIN_TOUR_SHOWS = 5;
/** A `last` play needs at least this many later known valid shows of the artist without it. */
export const MOMENT_LAST_MIN_SHOWS_SINCE = 10;
/** A `comeback` needs at least this many valid shows of the artist without the song before it. */
export const MOMENT_COMEBACK_MIN_GAP = 25;
/** A `local` song needs at least this many plays, all in the show's country. */
export const MOMENT_LOCAL_MIN_PLAYS = 2;
/** A `local` song needs the artist to have played at least this many other countries. */
export const MOMENT_LOCAL_MIN_OTHER_COUNTRIES = 3;
/** A `length` moment needs the show to differ from its tour's median by at least this many songs. */
export const MOMENT_LENGTH_MIN_DIFF = 2;
/** Most entries in `ShowMomentsResult.highlights`. */
export const MOMENT_HIGHLIGHTS_LIMIT = 12;
/** Most entries of one show in `highlights`, so one big night does not fill the strip. */
export const MOMENT_HIGHLIGHTS_PER_SHOW = 3;

/** Kinds of moment, from the most special to the least (the order moments are ranked in). */
export const MOMENT_KINDS = [
	'debut',
	'comeback',
	'rarity',
	'last',
	'local',
	'length',
	'cover'
] as const;

/** One kind of moment. */
export type MomentKind = (typeof MOMENT_KINDS)[number];

/** Kinds that make it into `highlights`. */
export const HIGHLIGHT_KINDS: readonly MomentKind[] = ['debut', 'comeback', 'rarity', 'last'];

/** The song a song-level moment is about (title as spelled that night). */
interface SongMomentBase {
	key: string;
	title: string;
}

/** The tour (or tourless year) a show was measured against. */
export interface MomentTour {
	/** Tour name; absent for tourless shows, grouped by artist and year. */
	tour?: string;
	year: number;
	/** Valid shows of that tour in the known history (the attended show included). */
	shows: number;
}

/** First known play of the song by the artist. */
export interface DebutMoment extends SongMomentBase {
	kind: 'debut';
}

/** Back after a long gap. */
export interface ComebackMoment extends SongMomentBase {
	kind: 'comeback';
	/** Valid shows of the artist between the previous play and this show. */
	gap: number;
	previousDate: string;
	previousSetlistId: string;
}

/** Played in fewer than 10% of the tour's shows. */
export interface RarityMoment extends SongMomentBase, MomentTour {
	kind: 'rarity';
	/** Valid shows of the tour that included it (this one too). */
	plays: number;
}

/** No later known play. Changes over time: it disappears once the song is played again. */
export interface LastMoment extends SongMomentBase {
	kind: 'last';
	/** Valid shows of the artist after this one (none of them with the song). */
	showsSince: number;
}

/** Only ever played in this show's country. */
export interface LocalMoment extends SongMomentBase {
	kind: 'local';
	countryCode: string;
	countryName: string;
	/** Known plays in total, all in that country. */
	plays: number;
}

/** A cover, with its original artist. */
export interface CoverMoment extends SongMomentBase {
	kind: 'cover';
	originalArtist: { mbid: string; name: string };
}

/** The show was clearly longer or shorter than its tour's median (show-level). */
export interface LengthMoment extends MomentTour {
	kind: 'length';
	direction: 'longer' | 'shorter';
	/** Counted (non-tape) songs played that night. */
	songs: number;
	/** Median counted songs over the tour's valid shows (may end in .5). */
	median: number;
	/** Counted songs played in encores that night. */
	encoreSongs: number;
}

/** Something notable about an attended show. */
export type ShowMoment =
	| DebutMoment
	| ComebackMoment
	| RarityMoment
	| LastMoment
	| LocalMoment
	| LengthMoment
	| CoverMoment;

/** The moments of one attended show. */
export interface ShowMoments {
	setlist: Setlist;
	/** Most special first (see `showMoments`). */
	moments: ShowMoment[];
	/** Valid shows of the artist known (the loaded history plus this show). */
	knownShows: number;
	/**
	 * The loaded history reaches back before this show, so `debut` can be claimed. When false,
	 * `last` and `comeback` are not claimed either unless the history starts on the show's date.
	 */
	reachesBack: boolean;
}

/** One moment in the cross-show highlights strip. */
export interface MomentHighlight {
	moment: ShowMoment;
	setlistId: string;
	date: string;
	artist: Artist;
	venue: Venue;
}

/** Result of `showMoments`. */
export interface ShowMomentsResult extends WithSampleSize {
	/** Every valid attended show, newest first (also those without moments). */
	shows: ShowMoments[];
	/** The strongest moments across all shows (debuts, comebacks, rarities, last plays), best first. */
	highlights: MomentHighlight[];
}

/** Valid known shows of one artist with each song's plays, for one attended show. */
interface Known {
	shows: Setlist[];
	/** Song key → indices in `shows` (ascending) of the shows that included it. */
	plays: Map<string, number[]>;
	/** Date of the oldest valid setlist of the loaded history (without the attended show). */
	oldest: string | undefined;
}

function buildKnown(history: readonly Setlist[], show: Setlist): Known {
	const loaded = validChronological(history.filter((s) => s.artist.mbid === show.artist.mbid));
	// The attended show belongs to the history even when the loaded pages do not include it.
	const shows = loaded.some((s) => s.id === show.id)
		? loaded
		: validChronological(uniqueById([show, ...loaded]));
	const plays = new Map<string, number[]>();
	shows.forEach((s, index) => {
		for (const { song } of distinctSongs(s)) {
			let list = plays.get(song.key);
			if (!list) plays.set(song.key, (list = []));
			list.push(index);
		}
	});
	return { shows, plays, oldest: loaded[0]?.date };
}

/** Rank of a kind: lower is more special. */
const kindRank = (kind: MomentKind): number => MOMENT_KINDS.indexOf(kind);

/** Strength within a kind: lower is stronger. */
function strength(m: ShowMoment): number {
	switch (m.kind) {
		case 'comeback':
			return -m.gap;
		case 'rarity':
			return m.plays / m.shows;
		case 'last':
			return -m.showsSince;
		case 'local':
			return -m.plays;
		case 'length':
			return -Math.abs(m.songs - m.median);
		default:
			return 0;
	}
}

const momentKey = (m: ShowMoment): string => ('key' in m ? m.key : '');

/** Kind, then strength, then key: the order of moments inside one show. */
const compareMoments = (a: ShowMoment, b: ShowMoment): number =>
	kindRank(a.kind) - kindRank(b.kind) ||
	strength(a) - strength(b) ||
	compareStr(momentKey(a), momentKey(b));

/** The moments of one attended show against its artist's known shows. */
function momentsOf(show: Setlist, known: Known): ShowMoments {
	const index = known.shows.findIndex((s) => s.id === show.id);
	const total = known.shows.length;
	// Partial history is newest first, so everything after a covered show is known; before it,
	// only back to the oldest loaded setlist.
	const covered = known.oldest !== undefined && known.oldest <= show.date;
	const reachesBack = known.oldest !== undefined && known.oldest < show.date;

	const year = Number(show.date.slice(0, 4));
	const tourShows = known.shows.filter((s) =>
		show.tour ? s.tour === show.tour : !s.tour && s.date.startsWith(String(year))
	);
	const tour: MomentTour = {
		...(show.tour ? { tour: show.tour } : {}),
		year,
		shows: tourShows.length
	};
	const tourIndices = new Set(tourShows.map((s) => known.shows.indexOf(s)));

	const countriesOther = new Set<string>();
	for (const s of known.shows) {
		const code = s.venue.city.countryCode;
		if (code && code !== show.venue.city.countryCode) countriesOther.add(code);
	}

	const moments: ShowMoment[] = [];
	for (const { song } of distinctSongs(show)) {
		const base = { key: song.key, title: song.name };
		const plays = known.plays.get(song.key) ?? [index];
		const at = plays.indexOf(index);
		const previous = at > 0 ? plays[at - 1]! : undefined;

		if (previous === undefined && reachesBack) moments.push({ kind: 'debut', ...base });
		if (previous !== undefined && covered && index - previous - 1 >= MOMENT_COMEBACK_MIN_GAP)
			moments.push({
				kind: 'comeback',
				...base,
				gap: index - previous - 1,
				previousDate: known.shows[previous]!.date,
				previousSetlistId: known.shows[previous]!.id
			});

		if (tour.shows >= MOMENT_MIN_TOUR_SHOWS) {
			const tourPlays = plays.filter((i) => tourIndices.has(i)).length;
			if (tourPlays / tour.shows < MOMENT_RARITY_MAX_RATE)
				moments.push({ kind: 'rarity', ...base, ...tour, plays: tourPlays });
		}

		const showsSince = total - index - 1;
		if (at === plays.length - 1 && covered && showsSince >= MOMENT_LAST_MIN_SHOWS_SINCE)
			moments.push({ kind: 'last', ...base, showsSince });

		const country = show.venue.city.countryCode;
		if (
			country &&
			plays.length >= MOMENT_LOCAL_MIN_PLAYS &&
			countriesOther.size >= MOMENT_LOCAL_MIN_OTHER_COUNTRIES &&
			plays.every((i) => known.shows[i]!.venue.city.countryCode === country)
		)
			moments.push({
				kind: 'local',
				...base,
				countryCode: country,
				countryName: show.venue.city.countryName,
				plays: plays.length
			});

		if (song.coverOf) moments.push({ kind: 'cover', ...base, originalArtist: song.coverOf });
	}

	if (tour.shows >= MOMENT_MIN_TOUR_SHOWS) {
		const songs = countedSongs(show).length;
		const med = median(tourShows.map((s) => countedSongs(s).length));
		if (Math.abs(songs - med) >= MOMENT_LENGTH_MIN_DIFF)
			moments.push({
				kind: 'length',
				...tour,
				direction: songs > med ? 'longer' : 'shorter',
				songs,
				median: med,
				encoreSongs: countedSongs(show).filter((s) => s.encore > 0).length
			});
	}

	return { setlist: show, moments: moments.sort(compareMoments), knownShows: total, reachesBack };
}

/**
 * The notable things about each show the visitor attended, read against each artist's known
 * history (`histories`: artist mbid → that artist's loaded setlists, any order; it may be only
 * the newest pages, and a missing artist counts as no history). Kinds (song-level unless noted):
 *
 * - `debut`: first known play by the artist; only when the loaded history has a valid show older
 *   than this one (otherwise the data may just start there).
 * - `comeback`: played before, but not in the previous ≥ 25 valid shows (`gap`).
 * - `rarity`: in < 10% of the valid shows of the tour (tourless: artist and year), tour of ≥ 5.
 * - `last`: no later known play and ≥ 10 later valid shows (`showsSince`); changes over time.
 * - `local`: ≥ 2 plays, all in this show's country, and the artist played ≥ 3 other countries.
 * - `length` (show-level): counted songs ≥ 2 away from the tour's median, tour of ≥ 5.
 * - `cover`: flagged as a cover that night, with the original artist.
 *
 * `comeback` and `last` need the loaded history to reach back at least to the show's date. In a
 * show, moments are ranked by kind in that order of specialness (`MOMENT_KINDS`: debut, comeback,
 * rarity, last, local, length, cover), then by strength (longer gap, lower tour rate, more shows
 * since, more plays, bigger length difference), then by key. Shows come newest first;
 * `highlights` takes the `HIGHLIGHT_KINDS` moments of every show in the same order (ties: newest
 * show, then key and artist mbid), at most `MOMENT_HIGHLIGHTS_PER_SHOW` per show (its best ones)
 * and `MOMENT_HIGHLIGHTS_LIMIT` in all. Tape songs never count, a
 * song counts once per show, and repeated attended setlists count once. `sampleSize` is the
 * number of valid attended shows.
 */
export function showMoments(
	attended: readonly Setlist[],
	histories: ReadonlyMap<string, readonly Setlist[]>
): ShowMomentsResult {
	const shows = validChronological(uniqueById(attended)).reverse();
	const result = shows.map((show) =>
		momentsOf(show, buildKnown(histories.get(show.artist.mbid) ?? [], show))
	);

	const highlights: MomentHighlight[] = [];
	for (const { setlist, moments } of result)
		for (const moment of moments
			.filter((m) => HIGHLIGHT_KINDS.includes(m.kind))
			.slice(0, MOMENT_HIGHLIGHTS_PER_SHOW))
			highlights.push({
				moment,
				setlistId: setlist.id,
				date: setlist.date,
				artist: setlist.artist,
				venue: setlist.venue
			});
	highlights.sort(
		(a, b) =>
			kindRank(a.moment.kind) - kindRank(b.moment.kind) ||
			strength(a.moment) - strength(b.moment) ||
			compareStr(b.date, a.date) ||
			compareStr(b.setlistId, a.setlistId) ||
			compareStr(momentKey(a.moment), momentKey(b.moment)) ||
			compareStr(a.artist.mbid, b.artist.mbid)
	);
	return {
		sampleSize: shows.length,
		shows: result,
		highlights: highlights.slice(0, MOMENT_HIGHLIGHTS_LIMIT)
	};
}
