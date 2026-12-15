import { describe, expect, it } from 'vitest';
import { artist, city, enc, show, shows, song, tape } from '../../test/builders';
import {
	artistSetlists,
	attendedSetlists,
	FIXTURE_IDS,
	MARE_ALTA,
	rawSetlistPages
} from '../../test/fixtures';
import { mapSetlistFmSetlistsPage } from '../mappers/setlistfm';
import { validChronological } from '../setlist';
import type { Setlist } from '../types';
import {
	MOMENT_HIGHLIGHTS_PER_SHOW,
	showMoments,
	type MomentKind,
	type ShowMoment,
	type ShowMomentsResult
} from './moments';

const A = artist('a', 'A');
const B = artist('b', 'B');
const lisbon = city({ name: 'Lisbon', countryCode: 'PT', countryName: 'Portugal' });
const baires = city({ name: 'Buenos Aires', countryCode: 'AR', countryName: 'Argentina' });
const cdmx = city({ name: 'Mexico City', countryCode: 'MX', countryName: 'Mexico' });

const hist = (...lists: Setlist[][]) => new Map([['a', lists.flat()]]);

/** Moments of one attended show. */
function momentsOf(result: ShowMomentsResult, id: string): ShowMoment[] {
	const entry = result.shows.find((s) => s.setlist.id === id);
	if (!entry) throw new Error(`no show ${id}`);
	return entry.moments;
}

const kinds = (moments: ShowMoment[], key?: string): MomentKind[] =>
	moments.filter((m) => key === undefined || ('key' in m && m.key === key)).map((m) => m.kind);

/** Shows of A one day apart starting at `start`, plain songs. */
const run = (prefix: string, count: number, start: string, songs: string[] = ['X', 'Y']) =>
	shows(prefix, count, songs, { artist: A, start });

describe('showMoments', () => {
	it('finds a rarity in a tour of at least 5 shows', () => {
		const tour = shows('t', 11, ['X', 'Y'], { artist: A, tour: 'T', start: '2020-01-01' });
		const rare = show('r', '2020-02-01', ['X', 'R'], { artist: A, tour: 'T' });
		const result = showMoments([rare], hist(tour, [rare]));
		const rarity = momentsOf(result, 'r').find((m) => m.kind === 'rarity');
		expect(rarity).toEqual({
			kind: 'rarity',
			key: 'r',
			title: 'R',
			tour: 'T',
			year: 2020,
			shows: 12,
			plays: 1
		});
		expect(kinds(momentsOf(result, 'r'), 'x')).not.toContain('rarity');

		// A 4-show tour: no percentage worth reporting.
		const small = shows('s', 3, ['X'], { artist: A, tour: 'S', start: '2021-01-01' });
		const rare2 = show('r2', '2021-02-01', ['X', 'R'], { artist: A, tour: 'S' });
		expect(kinds(momentsOf(showMoments([rare2], hist(small, [rare2])), 'r2'))).not.toContain(
			'rarity'
		);
	});

	it('groups tourless shows by artist and year', () => {
		const year = run('y', 11, '2020-03-01');
		const other = run('o', 11, '2019-03-01');
		const rare = show('r', '2020-06-01', ['X', 'R'], { artist: A });
		const rarity = momentsOf(showMoments([rare], hist(other, year, [rare])), 'r').find(
			(m) => m.kind === 'rarity'
		);
		expect(rarity).toMatchObject({ year: 2020, shows: 12, plays: 1 });
		expect(rarity && 'tour' in rarity).toBe(false);
	});

	it('claims a debut only when the history reaches back before the show', () => {
		const before = run('b', 3, '2020-01-01');
		const attended = show('n', '2020-02-01', ['X', 'New'], { artist: A });
		const after = run('l', 3, '2020-03-01');
		const full = showMoments([attended], hist(after, [attended], before));
		expect(kinds(momentsOf(full, 'n'))).toEqual(['debut']);
		expect(momentsOf(full, 'n')[0]).toEqual({ kind: 'debut', key: 'new', title: 'New' });
		expect(full.shows[0]!.reachesBack).toBe(true);

		// Only the newest page loaded, starting at the show: the data may just start there.
		const partial = showMoments([attended], hist(after, [attended]));
		expect(kinds(momentsOf(partial, 'n'))).toEqual([]);
		expect(partial.shows[0]!.reachesBack).toBe(false);
		// No history at all for the artist.
		expect(kinds(momentsOf(showMoments([attended], new Map()), 'n'))).toEqual([]);
	});

	it('claims a last play after 10 later shows without it, only when they are all known', () => {
		const before = run('b', 2, '2020-01-01');
		const attended = show('s', '2020-02-01', ['X', 'Gone'], { artist: A });
		const later = run('l', 10, '2020-03-01');
		const result = showMoments([attended], hist(before, [attended], later));
		const last = momentsOf(result, 's').find((m) => m.kind === 'last');
		expect(last).toEqual({ kind: 'last', key: 'gone', title: 'Gone', showsSince: 10 });

		// Nine later shows: maybe the song was just skipped.
		const nine = showMoments([attended], hist(before, [attended], later.slice(0, 9)));
		expect(kinds(momentsOf(nine, 's'))).not.toContain('last');
		// History loaded only from after the show: the shows in between are unknown.
		const gap = showMoments([attended], hist(later));
		expect(kinds(momentsOf(gap, 's'))).not.toContain('last');
		// Played again later: not the last.
		const again = show('a', '2020-05-01', ['Gone'], { artist: A });
		const replayed = showMoments([attended], hist(before, [attended], later, [again]));
		expect(kinds(momentsOf(replayed, 's'), 'gone')).not.toContain('last');
	});

	it('claims a comeback after 25+ shows without the song', () => {
		const first = show('f', '2019-01-01', ['X', 'Back'], { artist: A });
		const gap = run('g', 25, '2019-02-01');
		const attended = show('c', '2020-01-01', ['X', 'Back'], { artist: A });
		const result = showMoments([attended], hist([first], gap, [attended]));
		expect(momentsOf(result, 'c')).toContainEqual({
			kind: 'comeback',
			key: 'back',
			title: 'Back',
			gap: 25,
			previousDate: '2019-01-01',
			previousSetlistId: 'f'
		});

		const short = showMoments([attended], hist([first], gap.slice(1), [attended]));
		expect(kinds(momentsOf(short, 'c'))).not.toContain('comeback');
		// The previous play is not loaded: the gap cannot be known, so no comeback is claimed
		// (the song looks like a debut of the known history).
		const partial = showMoments([attended], hist(gap, [attended]));
		expect(kinds(momentsOf(partial, 'c'), 'back')).toEqual(['debut']);
	});

	it('claims a local song only for an artist who played 3+ other countries', () => {
		const abroad = [
			show('pt', '2020-01-01', ['X'], { artist: A, city: lisbon }),
			show('ar', '2020-01-02', ['X'], { artist: A, city: baires }),
			show('mx', '2020-01-03', ['X'], { artist: A, city: cdmx })
		];
		const home1 = show('h1', '2019-01-01', ['X', 'Home'], { artist: A });
		const home2 = show('h2', '2021-01-01', ['X', 'Home'], { artist: A });
		const result = showMoments([home2], hist([home1], abroad, [home2]));
		expect(momentsOf(result, 'h2')).toContainEqual({
			kind: 'local',
			key: 'home',
			title: 'Home',
			countryCode: 'BR',
			countryName: 'Brazil',
			plays: 2
		});
		// Two other countries only.
		const two = showMoments([home2], hist([home1], abroad.slice(0, 2), [home2]));
		expect(kinds(momentsOf(two, 'h2'))).not.toContain('local');
		// A single play.
		const once = showMoments([home2], hist(abroad, [home2]));
		expect(kinds(momentsOf(once, 'h2'))).not.toContain('local');
		// Also played abroad.
		const away = show('pt2', '2020-06-01', ['Home'], { artist: A, city: lisbon });
		const mixed = showMoments([home2], hist([home1], abroad, [away], [home2]));
		expect(kinds(momentsOf(mixed, 'h2'))).not.toContain('local');
	});

	it('reports a show clearly longer or shorter than its tour median', () => {
		const ten = Array.from({ length: 10 }, (_, i) => `S${i}`);
		const tour = shows('t', 4, ten, { artist: A, tour: 'T', start: '2020-01-01' });
		const long = show('l', '2020-02-01', [tape('Intro'), ...ten, enc('E1'), enc('E2')], {
			artist: A,
			tour: 'T'
		});
		const result = showMoments([long], hist(tour, [long]));
		expect(momentsOf(result, 'l').find((m) => m.kind === 'length')).toEqual({
			kind: 'length',
			tour: 'T',
			year: 2020,
			shows: 5,
			direction: 'longer',
			songs: 12,
			median: 10,
			encoreSongs: 2
		});

		const short = show('s', '2020-02-01', ten.slice(0, 8), { artist: A, tour: 'T' });
		expect(
			momentsOf(showMoments([short], hist(tour, [short])), 's').find((m) => m.kind === 'length')
		).toMatchObject({ direction: 'shorter', songs: 8, median: 10, encoreSongs: 0 });

		// One song more, or tapes only: not worth a sentence.
		const plusOne = show('p', '2020-02-01', [...ten, 'E1', tape('Outro'), tape('Outro 2')], {
			artist: A,
			tour: 'T'
		});
		expect(kinds(momentsOf(showMoments([plusOne], hist(tour, [plusOne])), 'p'))).not.toContain(
			'length'
		);
		// A 4-show tour.
		expect(kinds(momentsOf(showMoments([long], hist(tour.slice(1), [long])), 'l'))).not.toContain(
			'length'
		);
	});

	it('lists covers with their original artist', () => {
		const night = show('c', '2020-01-01', ['X', song('Orig Song', { cover: 'Someone' })], {
			artist: A
		});
		expect(momentsOf(showMoments([night], new Map()), 'c')).toEqual([
			{
				kind: 'cover',
				key: 'orig song',
				title: 'Orig Song',
				originalArtist: { mbid: 'mbid-Someone', name: 'Someone' }
			}
		]);
	});

	it('ranks moments in a show and orders shows newest first', () => {
		const first = show('f', '2019-01-01', ['X', 'Back'], { artist: A, tour: 'T' });
		const gap = shows('g', 25, ['X'], { artist: A, tour: 'T', start: '2019-02-01' });
		const night = show(
			'n',
			'2020-01-01',
			['X', song('Cov', { cover: 'Other' }), 'New', 'Back', 'Also New'],
			{ artist: A, tour: 'T' }
		);
		const b = show('b', '2018-01-01', ['Q'], { artist: B });
		const result = showMoments([b, night, night], hist([first], gap, [night]));
		expect(result.sampleSize).toBe(2);
		expect(result.shows.map((s) => s.setlist.id)).toEqual(['n', 'b']);
		expect(momentsOf(result, 'n').map((m) => [m.kind, 'key' in m ? m.key : ''])).toEqual([
			['debut', 'also new'],
			['debut', 'cov'],
			['debut', 'new'],
			['comeback', 'back'],
			// Rarest first: 1 of 27 shows, then "Back" at 2 of 27.
			['rarity', 'also new'],
			['rarity', 'cov'],
			['rarity', 'new'],
			['rarity', 'back'],
			['length', ''],
			['cover', 'cov']
		]);
	});

	it('builds highlights across shows, best first, a few per show', () => {
		const before = run('b', 30, '2019-01-01', ['X', 'Old']);
		const big = show('big', '2020-01-01', ['X', 'Old', 'N1', 'N2', 'N3', 'N4'], { artist: A });
		const gap = run('g', 25, '2020-01-02');
		const back = show('back', '2020-03-01', ['X', 'Old'], { artist: A });
		const tape1 = show('tape', '2020-04-01', [tape('Intro')], { artist: A });
		const result = showMoments([big, back, tape1], hist(before, [big], gap, [back]));
		expect(result.sampleSize).toBe(2);
		expect(result.highlights.map((h) => [h.setlistId, h.moment.kind])).toEqual([
			...Array.from({ length: MOMENT_HIGHLIGHTS_PER_SHOW }, () => ['big', 'debut']),
			['back', 'comeback'],
			['back', 'rarity']
		]);
		expect(result.highlights[0]).toMatchObject({ date: '2020-01-01', artist: A });
	});

	it('is deterministic whatever the input order', () => {
		const history = [
			...run('b', 12, '2020-01-01'),
			show('s', '2020-01-20', ['X', 'Z'], { artist: A })
		];
		const attended = [history[3]!, history[12]!, history[7]!];
		const one = showMoments(attended, hist(history));
		const two = showMoments([...attended].reverse(), hist([...history].reverse()));
		expect(two).toEqual(one);
	});
});

describe('showMoments on the Maré Alta fixtures', () => {
	const history = artistSetlists();
	const valid = validChronological(history);
	const played = (key: string) =>
		valid.filter((s) => s.songs.some((x) => !x.tape && x.key === key));
	const histories = new Map(
		[MARE_ALTA, FIXTURE_IDS.neblinaNorte, FIXTURE_IDS.osVentiladores].map((mbid) => [
			mbid,
			artistSetlists(mbid)
		])
	);
	const demo = showMoments(attendedSetlists('demo-fan'), histories);

	it('covers every valid attended show of the demo fan, newest first', () => {
		expect(demo.sampleSize).toBe(validChronological(attendedSetlists('demo-fan')).length);
		const dates = demo.shows.map((s) => s.setlist.date);
		expect(dates).toEqual([...dates].sort().reverse());
	});

	it('marks "Itapuã" as local to Brazil at the demo fan\'s Brazilian shows', () => {
		const withItapua = demo.shows.filter((s) => s.setlist.songs.some((x) => x.key === 'itapua'));
		expect(withItapua.length).toBeGreaterThan(0);
		for (const s of withItapua)
			expect(s.moments).toContainEqual(
				expect.objectContaining({ kind: 'local', key: 'itapua', countryCode: 'BR' })
			);
	});

	it('sees "Barco de Papel" come back after 25+ shows', () => {
		const plays = played('barco de papel');
		const index = (s: Setlist) => valid.indexOf(s);
		const comeback = plays.find((s, i) => i > 0 && index(s) - index(plays[i - 1]!) - 1 >= 25)!;
		const result = showMoments([comeback], histories);
		const moment = result.shows[0]!.moments.find((m) => m.kind === 'comeback');
		expect(moment).toMatchObject({ key: 'barco de papel' });
		expect(moment && 'gap' in moment && moment.gap).toBeGreaterThanOrEqual(25);
	});

	it('sees "Maré Cheia" debut, even with only the newest page loaded', () => {
		const debut = played('mare cheia')[0]!;
		const firstPage = mapSetlistFmSetlistsPage(rawSetlistPages(MARE_ALTA)[0]!).items;
		for (const h of [history, firstPage]) {
			const result = showMoments([debut], new Map([[MARE_ALTA, h]]));
			expect(kinds(result.shows[0]!.moments, 'mare cheia')).toContain('debut');
			expect(result.highlights[0]?.moment).toMatchObject({ kind: 'debut' });
		}
		// A later Maré Cheia show is no debut.
		const later = played('mare cheia')[1]!;
		expect(kinds(showMoments([later], histories).shows[0]!.moments, 'mare cheia')).not.toContain(
			'debut'
		);
	});

	it('claims no debut, last or comeback for shows older than the loaded pages', () => {
		const firstPage = mapSetlistFmSetlistsPage(rawSetlistPages(MARE_ALTA)[0]!).items;
		const oldest = validChronological(firstPage)[0]!.date;
		const result = showMoments(attendedSetlists('demo-fan'), new Map([[MARE_ALTA, firstPage]]));
		const old = result.shows.filter(
			(s) => s.setlist.artist.mbid === MARE_ALTA && s.setlist.date < oldest
		);
		expect(old.length).toBeGreaterThan(0);
		for (const s of old) {
			expect(s.reachesBack).toBe(false);
			expect(kinds(s.moments)).not.toContain('debut');
			expect(kinds(s.moments)).not.toContain('last');
			expect(kinds(s.moments)).not.toContain('comeback');
		}
	});
});
