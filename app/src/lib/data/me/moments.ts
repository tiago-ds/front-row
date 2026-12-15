/**
 * The app side of the moments (statistic 18, `showMoments`): how much of each artist's history
 * they need, the one sentence and the short label each moment is told with, and the badges of a
 * show's songs. Pure (messages aside), unit tested in `moments.test.ts`.
 */
import {
	MOMENT_COMEBACK_MIN_GAP,
	isValidSetlist,
	type LengthMoment,
	type Setlist,
	type ShowMoment,
	type ShowMoments
} from '@front-row/core';
import { formatNumber } from '#lib/format.ts';
import { m } from '#lib/paraglide/messages.js';

/**
 * Valid shows of an artist the loaded history must hold before the visitor's oldest show of
 * that artist, so that debuts can be claimed and comebacks seen (a gap of 25 plus the play).
 */
export const MOMENTS_OLDER_SHOWS = MOMENT_COMEBACK_MIN_GAP + 1;

/** Pages (20 shows each) loaded at most per artist for the moments. */
export const MOMENTS_MAX_PAGES = 60;

/** The oldest attended show date per artist mbid. */
export function oldestAttendedByArtist(attended: readonly Setlist[]): Map<string, string> {
	const oldest = new Map<string, string>();
	for (const setlist of attended) {
		const known = oldest.get(setlist.artist.mbid);
		if (!known || setlist.date < known) oldest.set(setlist.artist.mbid, setlist.date);
	}
	return oldest;
}

/**
 * True when `history` (one artist's loaded setlists) has at least `older` valid shows before
 * `oldestAttended`: enough to read every attended show of that artist.
 */
export function historyCoversMoments(
	history: readonly Setlist[],
	oldestAttended: string,
	older = MOMENTS_OLDER_SHOWS
): boolean {
	let count = 0;
	for (const setlist of history)
		if (setlist.date < oldestAttended && isValidSetlist(setlist) && ++count >= older) return true;
	return false;
}

/** What to do after a page of an artist's history arrived. */
export type MomentsPageStep = 'next' | 'enough' | 'complete' | 'cut';

/**
 * After page `page` of `totalPages` (with `items` setlists on it): stop when the history covers
 * the visitor's shows (`enough`) or has no more pages (`complete`), stop short at `maxPages`
 * (`cut`), else fetch the next page.
 */
export function momentsPageStep({
	page,
	totalPages,
	items,
	enough,
	maxPages = MOMENTS_MAX_PAGES
}: {
	page: number;
	totalPages: number;
	items: number;
	enough: boolean;
	maxPages?: number;
}): MomentsPageStep {
	if (enough) return 'enough';
	if (items === 0 || page >= totalPages) return 'complete';
	if (page >= maxPages) return 'cut';
	return 'next';
}

/**
 * The moments of a show as told on the page: at most one `local` (the strongest; a band playing
 * at home has many songs never played abroad), the rest as ranked by `showMoments`.
 */
export function shownMoments(moments: readonly ShowMoment[]): ShowMoment[] {
	let local = false;
	return moments.filter((moment) => {
		if (moment.kind !== 'local') return true;
		if (local) return false;
		local = true;
		return true;
	});
}

/** A moment about one song (every kind but `length`). */
export type SongMoment = Exclude<ShowMoment, LengthMoment>;

/** The song-level moments of a show as told on the page (`shownMoments`), best first. */
export const songMoments = (show: ShowMoments): SongMoment[] =>
	shownMoments(show.moments).filter((moment): moment is SongMoment => moment.kind !== 'length');

/**
 * The song moments worth a sentence under a show: all but debuts, whose badge says everything
 * (a new album's first night can debut a dozen songs).
 */
export const detailedMoments = (show: ShowMoments): SongMoment[] =>
	songMoments(show).filter((moment) => moment.kind !== 'debut');

/** The song-level moments of a show by song key (shown as badges next to each song). */
export function songBadges(show: ShowMoments): Map<string, SongMoment[]> {
	const badges = new Map<string, SongMoment[]>();
	for (const moment of songMoments(show)) {
		const list = badges.get(moment.key);
		if (list) list.push(moment);
		else badges.set(moment.key, [moment]);
	}
	return badges;
}

/** The show-level `length` moment of a show, if any. */
export const lengthMoment = (show: ShowMoments): LengthMoment | undefined =>
	show.moments.find((moment): moment is LengthMoment => moment.kind === 'length');

/** Short label of a moment's kind ("Debut", "Last time"…). */
export function momentLabel(moment: Pick<ShowMoment, 'kind'> | LengthMoment): string {
	switch (moment.kind) {
		case 'debut':
			return m.me_moment_kind_debut();
		case 'comeback':
			return m.me_moment_kind_comeback();
		case 'rarity':
			return m.me_moment_kind_rarity();
		case 'last':
			return m.me_moment_kind_last();
		case 'local':
			return m.me_moment_kind_local();
		case 'length':
			return 'direction' in moment && moment.direction === 'shorter'
				? m.me_moment_kind_shorter()
				: m.me_moment_kind_longer();
		case 'cover':
			return m.me_moment_kind_cover();
	}
}

/** The moment told in one sentence. */
export function momentSentence(moment: ShowMoment): string {
	const n = formatNumber;
	switch (moment.kind) {
		case 'debut':
			return m.me_moment_debut({ song: moment.title });
		case 'comeback':
			return m.me_moment_comeback({ song: moment.title, gap: n(moment.gap) });
		case 'rarity': {
			const counts = { song: moment.title, plays: n(moment.plays), shows: n(moment.shows) };
			return moment.tour
				? m.me_moment_rarity_tour({ ...counts, tour: moment.tour })
				: m.me_moment_rarity_year({ ...counts, year: String(moment.year) });
		}
		case 'last':
			return m.me_moment_last({ song: moment.title, count: n(moment.showsSince) });
		case 'local':
			return m.me_moment_local({ song: moment.title, country: moment.countryName });
		case 'length': {
			// The median may end in .5: told rounded, the difference stays at least 2.
			const usual = Math.round(moment.median);
			const params = { diff: n(Math.abs(moment.songs - usual)), usual: n(usual) };
			if (moment.direction === 'longer')
				return moment.tour ? m.me_moment_longer_tour(params) : m.me_moment_longer_year(params);
			return moment.tour ? m.me_moment_shorter_tour(params) : m.me_moment_shorter_year(params);
		}
		case 'cover':
			return m.me_moment_cover({ song: moment.title, artist: moment.originalArtist.name });
	}
}
