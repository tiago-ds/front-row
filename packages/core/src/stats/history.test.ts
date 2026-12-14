import { describe, expect, it } from 'vitest';
import { artist, show, song, tape } from '../../test/builders';
import { artistCatalog, artistSetlists } from '../../test/fixtures';
import { songKey } from '../normalize';
import type { Catalog } from '../types';
import { albumShareByYear, allTimeRanking, covers, neverPlayedLive } from './history';

const track = (title: string, position: number) => ({ title, key: songKey(title), position });
const catalog: Catalog = {
	artistMbid: 'artist-a',
	builtAt: '2026-01-01T00:00:00.000Z',
	albums: [
		{
			mbid: 'alb1',
			title: 'First',
			type: 'album',
			year: 2010,
			tracks: [track('A', 1), track('B', 2), track('Z', 3)]
		},
		{ mbid: 'alb2', title: 'Second', type: 'ep', tracks: [track('C', 1), track('Y', 2)] }
	]
};

const history = artistSetlists();
const fixtureCatalog = artistCatalog();

describe('albumShareByYear', () => {
	const input = [
		show('1', '2019-01-01', ['A', 'B', 'Other', song('Cov', { cover: 'X' })]),
		show('2', '2019-06-01', ['A', 'C', 'a (live)']),
		show('3', '2020-01-01', [song('C', { cover: 'X' })]),
		show('t', '2020-02-01', [tape('Intro')]),
		show('o', '2020-03-01', ['A'], { artist: artist('artist-b') })
	];

	it('splits each year’s plays across albums, other songs and covers', () => {
		const result = albumShareByYear(input, catalog);
		expect(result.sampleSize).toBe(3);
		expect(result.years).toEqual([
			// C is flagged as a cover in 2020, so its unflagged 2019 play is a cover too.
			{ year: 2019, shows: 2, plays: { alb1: 3, alb2: 0, other: 1, covers: 2 } },
			{ year: 2020, shows: 1, plays: { alb1: 0, alb2: 0, other: 0, covers: 1 } }
		]);
	});

	it('is empty without valid shows', () => {
		expect(albumShareByYear([], catalog)).toEqual({ sampleSize: 0, years: [] });
	});

	it('covers every Maré Alta year from 2016 with consistent totals', () => {
		const result = albumShareByYear(history, fixtureCatalog);
		expect(result.sampleSize).toBe(60);
		expect(result.years[0]!.year).toBe(2016);
		expect(result.years.reduce((sum, y) => sum + y.shows, 0)).toBe(60);
		expect(result.years.some((y) => y.plays.covers! > 0)).toBe(true);
		// "Maré Cheia" is unreleased, so 2026 has plays outside the catalog.
		expect(result.years.at(-1)!.plays.other).toBeGreaterThan(0);
	});
});

describe('neverPlayedLive', () => {
	it('lists catalog songs never played, by album, in catalog order', () => {
		const result = neverPlayedLive(
			[
				show('1', '2019-01-01', ['A', 'b (Ao Vivo)', 'C']),
				show('o', '2019-01-02', ['Z'], { artist: artist('x') })
			],
			catalog
		);
		expect(result).toEqual({
			sampleSize: 1,
			total: 2,
			albums: [
				{ mbid: 'alb1', title: 'First', year: 2010, songs: [track('Z', 3)] },
				{ mbid: 'alb2', title: 'Second', songs: [track('Y', 2)] }
			]
		});
	});

	it('lists the whole catalog for an empty history', () => {
		expect(neverPlayedLive([], catalog).total).toBe(5);
	});

	it('finds Maré Alta catalog songs never played', () => {
		const result = neverPlayedLive(history, fixtureCatalog);
		expect(result.total).toBeGreaterThanOrEqual(3);
		const keys = result.albums.flatMap((a) => a.songs.map((s) => s.key));
		expect(keys).not.toContain('agua viva');
		expect(keys).not.toContain('volta pra casa');
	});
});

describe('allTimeRanking', () => {
	const input = [
		show('1', '2020-01-01', ['A', 'B', 'F']),
		show('2', '2020-01-02', ['A', 'B', 'F']),
		show('3', '2020-01-03', ['A', 'F']),
		show('4', '2020-01-04', ['A', 'B']),
		show('5', '2020-01-05', ['A', 'B - Live'])
	];

	it('ranks by plays with recent and past rates, and finds fading songs', () => {
		const result = allTimeRanking(input, { recent: 2 });
		expect(result.sampleSize).toBe(5);
		expect(result.songs.map((s) => [s.key, s.plays, s.recentRate, s.pastRate])).toEqual([
			['a', 5, 1, 1],
			['b', 4, 1, 2 / 3],
			['f', 3, 0, 1]
		]);
		expect(result.songs[1]).toMatchObject({ title: 'B', first: '2020-01-01', last: '2020-01-05' });
		expect(result.fading.map((s) => s.key)).toEqual(['f']);
		expect(allTimeRanking(input, { recent: 2, fadingRate: 1.1 }).fading).toEqual([]);
	});

	it('has no past shows (and no fading songs) when every show is recent', () => {
		const result = allTimeRanking(input);
		expect(result.songs.every((s) => s.pastRate === 0)).toBe(true);
		expect(result.fading).toEqual([]);
		expect(allTimeRanking([])).toEqual({ sampleSize: 0, songs: [], fading: [] });
	});

	it('sees Cidade Submersa songs fading from Maré Alta shows', () => {
		const result = allTimeRanking(history);
		expect(result.songs[0]!.plays).toBe(Math.max(...result.songs.map((s) => s.plays)));
		expect(result.fading.length).toBeGreaterThan(0);
		expect(result.fading.every((s) => s.recentRate === 0 && s.pastRate >= 0.3)).toBe(true);
		expect(result.fading.map((s) => s.key)).not.toContain('barco de papel');
	});
});

describe('covers', () => {
	it('groups cover plays by song, crediting the most common original artist', () => {
		const result = covers([
			show('1', '2020-01-01', [song('Hit', { cover: 'Orig' }), 'A']),
			show('2', '2020-01-02', ['Hit', 'A']),
			show('3', '2020-01-03', [
				song('hit (live)', { cover: 'Orig' }),
				song('Other Hit', { cover: 'Y' })
			])
		]);
		expect(result.sampleSize).toBe(3);
		expect(result.covers).toEqual([
			{
				key: 'hit',
				title: 'Hit',
				originalArtist: { mbid: 'mbid-Orig', name: 'Orig' },
				plays: 3,
				first: '2020-01-01',
				last: '2020-01-03'
			},
			{
				key: 'other hit',
				title: 'Other Hit',
				originalArtist: { mbid: 'mbid-Y', name: 'Y' },
				plays: 1,
				first: '2020-01-03',
				last: '2020-01-03'
			}
		]);
	});

	it('is empty without covers', () => {
		expect(covers([show('1', '2020-01-01', ['A'])])).toEqual({ sampleSize: 1, covers: [] });
	});

	it('finds the Maré Alta covers', () => {
		const result = covers(history);
		const byKey = new Map(result.covers.map((c) => [c.key, c.originalArtist.name]));
		expect(byKey.get('balanco do mar')).toBe('Tropicália Express');
		expect(byKey.get('fumaca')).toBe('Neblina Norte');
	});
});
