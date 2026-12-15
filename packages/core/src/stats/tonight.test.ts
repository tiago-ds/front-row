import { describe, expect, it } from 'vitest';
import { city, enc, show, shows, song, tape } from '../../test/builders';
import { artistSetlists } from '../../test/fixtures';
import { validChronological } from '../setlist';
import {
	debutsAndReturns,
	likelySetlist,
	positionMatrix,
	regionalSongs,
	songChances,
	variationIndex
} from './tonight';
import { recentWindow } from './windows';

const history = artistSetlists();
const window = recentWindow(history).setlists;

describe('songChances', () => {
	const input = [
		show('s3', '2020-01-03', ['B', 'A', 'c (live)', enc('D')]),
		show('s1', '2020-01-01', [tape('Intro'), 'A', 'B', 'C', enc('D')]),
		show('s2', '2020-01-02', ['A', 'C', 'B', enc('D'), enc('E')]),
		show('s4', '2020-01-04', [tape('Intro')])
	];

	it('counts plays per valid show and tags openers, closers and encores', () => {
		const result = songChances(input);
		expect(result.sampleSize).toBe(3);
		expect(result.songs.map((s) => [s.key, s.plays, s.tags])).toEqual([
			['a', 3, ['opener']],
			['b', 3, []],
			['c', 3, []],
			// "D" is the last song of two of the three shows (s1, s3), so it closes the night.
			['d', 3, ['closer', 'encore']],
			// "E" ended the only show it was in.
			['e', 1, ['closer', 'encore']]
		]);
		expect(result.songs[0]).toMatchObject({ chance: 1, lastPlayed: '2020-01-03', isCover: false });
		expect(result.songs[4]!.chance).toBeCloseTo(1 / 3);
	});

	it('merges spellings and shows the most common one', () => {
		expect(songChances(input).songs.find((s) => s.key === 'c')!.title).toBe('C');
	});

	it('handles empty, tape-only and single-show input', () => {
		expect(songChances([])).toEqual({ sampleSize: 0, songs: [] });
		expect(songChances([show('t', '2020-01-01', [tape('Intro')])])).toEqual({
			sampleSize: 0,
			songs: []
		});
		const one = songChances([show('x', '2020-01-01', ['A', 'A', 'B'])]);
		expect(one.songs.map((s) => [s.key, s.plays, s.chance])).toEqual([
			['a', 1, 1],
			['b', 1, 1]
		]);
	});

	it('tags rarities below 10%', () => {
		const result = songChances([
			...shows('x', 10, ['A']),
			show('r', '2021-01-01', ['A', 'R', 'B'])
		]);
		expect(result.songs.find((s) => s.key === 'r')!.tags).toEqual(['rarity']);
	});

	it('marks a song as a cover when any play is flagged', () => {
		const result = songChances([
			show('1', '2020-01-01', [song('Hit', { cover: 'Other' })]),
			show('2', '2020-01-02', ['Hit'])
		]);
		expect(result.songs[0]!.isCover).toBe(true);
	});

	it('tags songs first played inside the window as new, with the history', () => {
		const old = show('o', '2019-01-01', ['A']);
		const tour = [show('t1', '2020-01-01', ['A', 'N']), show('t2', '2020-01-10', ['A', 'F'])];
		const festival = show('f', '2020-01-05', ['F']);
		const tags = (key: string) =>
			songChances(tour, [old, festival, ...tour]).songs.find((s) => s.key === key)!.tags;
		expect(tags('a')).not.toContain('new');
		expect(tags('n')).toContain('new');
		expect(tags('f')).toContain('new');
		expect(songChances(tour).songs.every((s) => !s.tags.includes('new'))).toBe(true);
	});

	it('on the Farol Tour, sorts by chance and tags the debut of Maré Cheia', () => {
		const result = songChances(window, history);
		expect(result.sampleSize).toBe(window.length);
		const chances = result.songs.map((s) => s.chance);
		expect(chances).toEqual([...chances].sort((a, b) => b - a));
		expect(result.songs.find((s) => s.key === 'mare cheia')!.tags).toContain('new');
		expect(result.songs.find((s) => s.key === 'farol')!.tags).toContain('opener');
		// "Mar Aberto" closes the main set, but the night ends in the encore: the closer is the
		// show's last song, the same one positionMatrix names.
		const closer = positionMatrix(window).closer!.key;
		expect(closer).not.toBe('mar aberto');
		expect(result.songs.find((s) => s.key === closer)!.tags).toContain('closer');
		expect(result.songs.find((s) => s.key === 'mar aberto')!.tags).not.toContain('closer');
		expect(result.songs.find((s) => s.key === 'ate o fim')!.tags).toContain('encore');
		expect(result.songs.find((s) => s.key === 'fumaca')!.isCover).toBe(true);
		expect(result.songs.some((s) => s.key.includes('sinal de nevoa'))).toBe(false);
		expect(result.songs.find((s) => s.key === 'volta pra casa')!.title).toBe('Volta pra Casa');
	});
});

describe('likelySetlist', () => {
	it('takes the median length of the most likely songs, in usual order, encore last', () => {
		const result = likelySetlist([
			show('1', '2020-01-01', ['A', 'B', 'C', enc('E')]),
			show('2', '2020-01-02', ['A', 'C', 'B', 'D', enc('E')]),
			show('3', '2020-01-03', ['B', 'A', 'C', enc('E')])
		]);
		expect(result.sampleSize).toBe(3);
		expect(result.length).toBe(4);
		expect(result.items.map((i) => [i.key, i.encore])).toEqual([
			['a', false],
			['b', false],
			['c', false],
			['e', true]
		]);
		expect(result.items[0]!.meanPosition).toBeCloseTo(0.25 / 3);
		expect(result.items[1]!.meanPosition).toBeCloseTo(0.65 / 3);
		expect(result.items[3]!.meanPosition).toBeCloseTo((0.75 + 0.8 + 0.75) / 3);
	});

	it('rounds an even median half up', () => {
		const result = likelySetlist([
			show('1', '2020-01-01', ['A', 'B', 'C']),
			show('2', '2020-01-02', ['A', 'B', 'C', 'D'])
		]);
		expect(result.length).toBe(4);
	});

	it('returns fewer items when there are not enough distinct songs', () => {
		const result = likelySetlist([show('1', '2020-01-01', ['A', 'B', 'A'])]);
		expect(result.length).toBe(3);
		expect(result.items.map((i) => i.key)).toEqual(['a', 'b']);
	});

	it('is empty without valid shows', () => {
		expect(likelySetlist([show('t', '2020-01-01', [tape('Intro')])])).toEqual({
			sampleSize: 0,
			length: 0,
			items: []
		});
	});

	it('predicts a Farol Tour show opening with Farol and ending with the encore', () => {
		const result = likelySetlist(window);
		expect(result.items).toHaveLength(result.length);
		expect(result.length).toBeGreaterThanOrEqual(18);
		expect(result.items[0]!.key).toBe('farol');
		const firstEncore = result.items.findIndex((i) => i.encore);
		expect(firstEncore).toBeGreaterThan(0);
		expect(result.items.slice(firstEncore).every((i) => i.encore)).toBe(true);
	});
});

describe('positionMatrix', () => {
	it('bins main-set positions and counts encores apart', () => {
		const result = positionMatrix(
			[
				show('1', '2020-01-01', [tape('Intro'), 'A', 'B', 'C', 'D', enc('E')]),
				show('2', '2020-01-02', ['A', 'B', enc('E')])
			],
			4
		);
		expect(result.sampleSize).toBe(2);
		expect(result.bins).toBe(4);
		expect(result.rows.map((r) => [r.key, r.plays, r.counts, r.encore])).toEqual([
			['a', 2, [2, 0, 0, 0], 0],
			['b', 2, [0, 1, 1, 0], 0],
			['c', 1, [0, 0, 1, 0], 0],
			['d', 1, [0, 0, 0, 1], 0],
			['e', 2, [0, 0, 0, 0], 2]
		]);
	});

	it('names the show opener and closer, encores included', () => {
		const result = positionMatrix([
			show('1', '2020-01-01', [tape('Intro'), 'A', 'B', 'C', enc('Trees'), tape('Outro')]),
			show('2', '2020-01-02', ['A', 'C', enc('Trees')]),
			show('3', '2020-01-03', ['B', 'A', 'C'])
		]);
		// Tape songs never count, and "C" closes every main set but "Trees" ends most shows.
		expect(result.opener).toEqual({ key: 'a', title: 'A', shows: 2, rate: 2 / 3 });
		expect(result.closer).toEqual({ key: 'trees', title: 'Trees', shows: 2, rate: 2 / 3 });
	});

	it('rejects a bad bin count and handles empty input', () => {
		expect(() => positionMatrix([], 0)).toThrow(RangeError);
		expect(positionMatrix([])).toEqual({ sampleSize: 0, bins: 10, rows: [] });
	});

	it('on the Farol Tour, keeps plays = binned + encore plays', () => {
		const result = positionMatrix(window);
		for (const row of result.rows)
			expect(row.counts.reduce((a, b) => a + b, 0) + row.encore).toBe(row.plays);
		expect(result.rows[0]!.key).toBe('farol');
		expect(result.rows.at(-1)!.encore).toBeGreaterThan(0);
	});

	it('counts the second encore of the two-encore show as an encore play', () => {
		const twoEncores = history.filter((s) => s.date === '2025-05-23');
		const row = positionMatrix(twoEncores).rows.find((r) => r.key === 'lua de marco')!;
		expect(row.encore).toBe(1);
	});
});

describe('variationIndex', () => {
	it('compares each show with the previous valid one', () => {
		const result = variationIndex([
			show('3', '2020-01-04', ['A (Ao Vivo)', 'B', 'D']),
			show('1', '2020-01-01', ['A', 'B', 'C']),
			show('x', '2020-01-02', [tape('Intro')]),
			show('2', '2020-01-03', ['A', 'B', 'D', 'D'])
		]);
		expect(result.sampleSize).toBe(3);
		expect(result.series).toEqual([
			{ date: '2020-01-03', setlistId: '2', similarity: 0.5 },
			{ date: '2020-01-04', setlistId: '3', similarity: 1 }
		]);
		expect(result.mean).toBe(0.75);
	});

	it('has no mean with fewer than two shows', () => {
		expect(variationIndex([])).toEqual({ sampleSize: 0, mean: null, series: [] });
		expect(variationIndex([show('1', '2020-01-01', ['A'])])).toEqual({
			sampleSize: 1,
			mean: null,
			series: []
		});
	});

	it('gives one point per Maré Alta show after the first', () => {
		const result = variationIndex(history);
		expect(result.series).toHaveLength(59);
		expect(result.mean).toBeGreaterThan(0);
		expect(result.mean).toBeLessThan(1);
	});
});

describe('debutsAndReturns', () => {
	const input = [
		show('1', '2020-01-01', ['A', 'B']),
		show('2', '2020-01-02', ['A']),
		show('3', '2020-01-03', ['A']),
		show('4', '2020-01-04', ['A', 'B', 'C']),
		show('5', '2020-01-05', ['A', 'D', 'E'])
	];

	it('finds recent debuts and returns, newest first, in performed order', () => {
		const result = debutsAndReturns(input, { recent: 3, gap: 2 });
		expect(result.sampleSize).toBe(5);
		expect(result.debuts.map((e) => [e.key, e.setlistId])).toEqual([
			['d', '5'],
			['e', '5'],
			['c', '4']
		]);
		expect(result.debuts[0]).not.toHaveProperty('gapShows');
		expect(result.returns).toEqual([
			{ key: 'b', title: 'B', date: '2020-01-04', setlistId: '4', gapShows: 2, gapDays: 3 }
		]);
	});

	it('needs a gap of at least `gap` shows and events inside the recent shows', () => {
		expect(debutsAndReturns(input, { recent: 3, gap: 3 }).returns).toEqual([]);
		expect(debutsAndReturns(input, { recent: 1, gap: 2 }).debuts.map((e) => e.key)).toEqual([
			'd',
			'e'
		]);
	});

	it('never reports the first known show as debuts', () => {
		expect(debutsAndReturns([show('1', '2020-01-01', ['A'])]).debuts).toEqual([]);
		expect(debutsAndReturns([])).toEqual({ sampleSize: 0, debuts: [], returns: [] });
	});

	it('finds the debut of Maré Cheia and the return of Barco de Papel', () => {
		const result = debutsAndReturns(history);
		expect(result.sampleSize).toBe(60);
		expect(result.debuts.map((e) => e.key)).toContain('mare cheia');
		const barco = result.returns.find((e) => e.key === 'barco de papel')!;
		expect(barco.gapShows).toBeGreaterThanOrEqual(25);
		expect(barco.gapDays).toBeGreaterThan(365 * 5);
	});
});

describe('regionalSongs', () => {
	const br = city();
	const pt = city({ name: 'Lisbon', countryCode: 'PT', countryName: 'Portugal' });
	const ar = city({ name: 'Buenos Aires', countryCode: 'AR', countryName: 'Argentina' });
	const input = [
		show('b1', '2020-01-01', ['A', 'X'], { city: br }),
		show('b2', '2020-01-02', ['A', 'X'], { city: br }),
		show('b3', '2020-01-03', ['A'], { city: br }),
		show('p1', '2020-02-01', ['A', 'P'], { city: pt }),
		show('p2', '2020-02-02', ['A'], { city: pt }),
		show('p3', '2020-02-03', ['A'], { city: pt }),
		show('a1', '2020-03-01', ['A', 'R'], { city: ar })
	];

	it('finds songs played mostly in one country', () => {
		const result = regionalSongs(input);
		expect(result.sampleSize).toBe(7);
		expect(
			result.countries.map((c) => [c.countryCode, c.shows, c.songs.map((s) => s.key)])
		).toEqual([
			['BR', 3, ['x']],
			['PT', 3, ['p']]
		]);
		expect(result.countries[0]!.songs[0]).toEqual({
			key: 'x',
			title: 'X',
			chance: 2 / 3,
			chanceElsewhere: 0
		});
	});

	it('honours minShows and skips a single-country history', () => {
		expect(regionalSongs(input, { minShows: 1 }).countries.map((c) => c.countryCode)).toEqual([
			'BR',
			'PT',
			'AR'
		]);
		expect(regionalSongs(input.slice(0, 3)).countries).toEqual([]);
		expect(regionalSongs([])).toEqual({ sampleSize: 0, countries: [] });
	});

	it('finds Itapuã in Brazil and Canção do Cais in Portugal', () => {
		const result = regionalSongs(history);
		const songsOf = (code: string) =>
			result.countries.find((c) => c.countryCode === code)?.songs.map((s) => s.key) ?? [];
		expect(songsOf('BR')).toContain('itapua');
		expect(songsOf('PT')).toContain('cancao do cais');
		expect(result.sampleSize).toBe(validChronological(history).length);
	});
});

describe('songChances new tag at the start of the data', () => {
	it('tags nothing new when the window reaches back to the oldest known show', () => {
		const shows = [show('1', '2020-01-01', ['A', 'B']), show('2', '2020-02-01', ['A', 'C'])];
		const result = songChances(shows, shows);
		expect(result.songs.every((s) => !s.tags.includes('new'))).toBe(true);
	});
});
