/**
 * What the "Share my card" image of /me says, shaped from the data the page already has: the
 * attended setlists, the moments' highlights (statistic 18) once loaded, and the heard share of
 * the top artist's catalog (statistic 11) when fetched. Pure and locale-free (unit tested in
 * `cardData.test.ts`); `cardContent.ts` turns it into the card's words.
 */
import {
	repeats,
	type HeardMosaicResult,
	type MomentHighlight,
	type MomentKind,
	type Setlist
} from '@front-row/core';
import { artistsSeen, overviewTotals } from '#lib/data/me/shape.ts';

/** Most moments on the card. */
export const CARD_MAX_MOMENTS = 3;

/** One moment on the card: its kind, the song and the night. */
export interface CardMoment {
	kind: MomentKind;
	/** Song title as spelled that night. */
	title: string;
	/** ISO date of the show. */
	date: string;
	artist: string;
}

/** The share card's data (see the module comment). */
export interface CardData {
	shows: number;
	songsHeard: number;
	uniqueSongs: number;
	artists: number;
	/** Years of the first and the latest attended show (equal for a single year). */
	years: { first: number; last: number };
	/** The song heard at the most shows, when one was heard more than once. */
	topSong?: { title: string; artist: string; count: number };
	/** The most seen artist, only when the list has several artists. */
	topArtist?: { mbid: string; name: string; shows: number };
	/** Up to `CARD_MAX_MOMENTS` highlights, best first. */
	moments: CardMoment[];
	/** The highlights are not known yet (artist histories still loading). */
	momentsPending: boolean;
	/** Share of the top artist's studio songs heard live, when the catalog is known and not empty. */
	catalog?: { artist: string; heard: number; total: number; share: number };
}

/** Input of `buildCardData`. */
export interface CardInput {
	setlists: readonly Setlist[];
	/** The moments' highlights; `null` while the artist histories are loading. */
	highlights: readonly MomentHighlight[] | null;
	/** Heard mosaic of the top artist (`CardData.catalog` is only filled for that artist). */
	mosaic?: { artistMbid: string; result: Pick<HeardMosaicResult, 'heard' | 'total'> } | null;
}

/** The artist the card is about: the most seen (first of `artistsSeen`), if any. */
export const cardArtist = (setlists: readonly Setlist[]) => artistsSeen(setlists)[0]?.artist;

/**
 * Up to `max` highlights, best first, trying to show different kinds and different songs: one of
 * each kind first (in the highlights' order), then the rest in order, never the same song twice.
 */
export function pickMoments(
	highlights: readonly MomentHighlight[],
	max = CARD_MAX_MOMENTS
): MomentHighlight[] {
	const songOf = (h: MomentHighlight) =>
		`${h.artist.mbid}\u0000${'key' in h.moment ? h.moment.key : ''}`;
	const picked = new Set<MomentHighlight>();
	const songs = new Set<string>();
	const kinds = new Set<MomentKind>();
	const take = (h: MomentHighlight) => {
		picked.add(h);
		songs.add(songOf(h));
		kinds.add(h.moment.kind);
	};
	for (const h of highlights)
		if (picked.size < max && !kinds.has(h.moment.kind) && !songs.has(songOf(h))) take(h);
	for (const h of highlights) if (picked.size < max && !songs.has(songOf(h))) take(h);
	return highlights.filter((h) => picked.has(h));
}

/**
 * The song heard at the most shows (at least two): ties go to the one heard most recently, then
 * to the title in alphabetical order.
 */
export function topSong(setlists: readonly Setlist[]): CardData['topSong'] {
	const songs = repeats([...setlists]).songs;
	let best: (typeof songs)[number] | undefined;
	let bestLast = '';
	for (const song of songs) {
		const last = song.shows.reduce((max, s) => (s.date > max ? s.date : max), '');
		if (
			!best ||
			song.count > best.count ||
			(song.count === best.count &&
				(last > bestLast || (last === bestLast && song.title.localeCompare(best.title) < 0)))
		) {
			best = song;
			bestLast = last;
		}
	}
	return best && { title: best.title, artist: best.artist.name, count: best.count };
}

/** The share card's data for an attended list (`null` when the list is empty). */
export function buildCardData({ setlists, highlights, mosaic }: CardInput): CardData | null {
	if (setlists.length === 0) return null;
	const totals = overviewTotals(setlists);
	const seen = artistsSeen(setlists);
	const years = setlists.map((s) => Number(s.date.slice(0, 4))).filter(Number.isFinite);
	const top = seen[0];
	const data: CardData = {
		shows: totals.shows,
		songsHeard: totals.songsHeard,
		uniqueSongs: totals.uniqueSongs,
		artists: totals.artists,
		years: { first: Math.min(...years), last: Math.max(...years) },
		topSong: topSong(setlists),
		topArtist:
			seen.length > 1
				? { mbid: top.artist.mbid, name: top.artist.name, shows: top.shows }
				: undefined,
		moments: pickMoments(highlights ?? []).map((h) => ({
			kind: h.moment.kind,
			title: 'title' in h.moment ? h.moment.title : '',
			date: h.date,
			artist: h.artist.name
		})),
		momentsPending: highlights === null
	};
	if (mosaic && mosaic.artistMbid === top.artist.mbid && mosaic.result.total > 0)
		data.catalog = {
			artist: top.artist.name,
			heard: mosaic.result.heard,
			total: mosaic.result.total,
			share: mosaic.result.heard / mosaic.result.total
		};
	return data;
}
