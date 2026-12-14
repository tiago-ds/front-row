import { describe, expect, it } from 'vitest';
import { artist, city, show, tape } from '../../test/builders';
import { artistCatalog, artistSetlists, attendedSetlists, MARE_ALTA } from '../../test/fixtures';
import { songKey } from '../normalize';
import { validChronological } from '../setlist';
import type { Catalog } from '../types';
import {
	compareFans,
	firstTimes,
	heardMosaic,
	luckScore,
	repeats,
	showsGeo,
	wishlist
} from './iwasthere';

const A = artist('a', 'A');
const B = artist('b', 'B');
const lisbon = city({
	name: 'Lisbon',
	countryCode: 'PT',
	countryName: 'Portugal',
	lat: 38.7,
	lng: -9.1
});
const paraty = city({ name: 'Paraty', lat: undefined, lng: undefined });

const m1 = show('m1', '2019-01-01', ['X', 'Y'], { artist: A });
const m2 = show('m2', '2020-01-01', ['x (live)', 'Z'], { artist: A, city: lisbon });
// Same title as A's "X", different artist: a different song.
const b1 = show('b1', '2020-01-01', ['X', 'R'], { artist: B });
const tapeOnly = show('t', '2021-01-01', [tape('Intro')], { artist: A });
const attended = [m2, m1, b1, m1, tapeOnly];

const track = (title: string, position: number) => ({ title, key: songKey(title), position });
const catalog: Catalog = {
	artistMbid: 'a',
	builtAt: '2026-01-01T00:00:00.000Z',
	albums: [
		{
			mbid: 'alb1',
			title: 'First',
			type: 'album',
			year: 2010,
			tracks: [track('X', 1), track('Y', 2), track('W', 3)]
		}
	]
};

const demo = attendedSetlists('demo-fan');
const friend = attendedSetlists('friend-fan');

describe('heardMosaic', () => {
	it('counts how many shows of the catalog artist played each track', () => {
		expect(heardMosaic(attended, catalog)).toEqual({
			sampleSize: 2,
			heard: 2,
			total: 3,
			albums: [
				{
					mbid: 'alb1',
					title: 'First',
					year: 2010,
					tracks: [
						{ key: 'x', title: 'X', position: 1, timesHeard: 2 },
						{ key: 'y', title: 'Y', position: 2, timesHeard: 1 },
						{ key: 'w', title: 'W', position: 3, timesHeard: 0 }
					]
				}
			]
		});
	});

	it('has nothing heard without attended shows', () => {
		const result = heardMosaic([], catalog);
		expect([result.sampleSize, result.heard, result.total]).toEqual([0, 0, 3]);
	});

	it('maps the demo fan’s Maré Alta shows onto the catalog', () => {
		const mareCatalog = artistCatalog();
		const result = heardMosaic(demo, mareCatalog);
		expect(result.sampleSize).toBe(demo.filter((s) => s.artist.mbid === MARE_ALTA).length);
		expect(result.total).toBe(mareCatalog.albums.reduce((n, a) => n + a.tracks.length, 0));
		expect(result.heard).toBeGreaterThan(0);
		expect(result.heard).toBeLessThan(result.total);
		const tracks = result.albums.flatMap((a) => a.tracks);
		expect(tracks.find((t) => t.key === 'agua viva')!.timesHeard).toBeGreaterThan(1);
	});
});

describe('wishlist', () => {
	const window = [
		show('w1', '2020-02-01', ['Q', 'X'], { artist: A }),
		show('w2', '2020-02-02', ['Q', 'R'], { artist: A })
	];

	it('lists unheard songs by chance, then unheard catalog songs at 0', () => {
		// B's "R" was heard, but that is another artist's song.
		expect(wishlist(attended, window, catalog)).toEqual({
			sampleSize: 2,
			songs: [
				{ key: 'q', title: 'Q', chance: 1 },
				{ key: 'r', title: 'R', chance: 0.5 },
				{ key: 'w', title: 'W', chance: 0, albumMbid: 'alb1' }
			]
		});
		expect(wishlist(attended, window).songs.map((s) => s.key)).toEqual(['q', 'r']);
	});

	it('falls back to the catalog with an empty window', () => {
		expect(wishlist([], [], catalog).songs.map((s) => [s.key, s.chance])).toEqual([
			['x', 0],
			['y', 0],
			['w', 0]
		]);
		expect(wishlist([], [])).toEqual({ sampleSize: 0, songs: [] });
	});

	it('never lists a song the demo fan heard', () => {
		const history = artistSetlists();
		const farol = history.filter((s) => s.tour === 'Farol Tour');
		const result = wishlist(demo, farol, artistCatalog());
		const heard = new Set(
			demo.filter((s) => s.artist.mbid === MARE_ALTA).flatMap((s) => s.songs.map((x) => x.key))
		);
		expect(result.songs.length).toBeGreaterThan(0);
		expect(result.songs.some((s) => heard.has(s.key))).toBe(false);
		const chances = result.songs.map((s) => s.chance);
		expect(chances).toEqual([...chances].sort((a, b) => b - a));
	});
});

describe('luckScore', () => {
	const tour = [
		show('t1', '2020-01-01', ['A', 'B']),
		show('t2', '2020-01-02', ['A', 'B']),
		show('t3', '2020-01-03', ['A', 'C']),
		show('t4', '2020-01-04', ['A', 'D'])
	];

	it('scores the mean rarity of the songs and ranks the show in its tour', () => {
		const result = luckScore(tour[2]!, tour);
		expect(result.sampleSize).toBe(4);
		expect(result.score).toBeCloseTo(0.375);
		// t1 and t2 score 0.25; t4 ties at 0.375 and does not count.
		expect(result.percentile).toBeCloseTo(2 / 3);
		expect(luckScore(tour[0]!, tour).percentile).toBe(0);
	});

	it('adds the attended show to the tour when missing', () => {
		expect(luckScore(tour[2]!, [tour[0]!, tour[1]!, tour[3]!])).toEqual(luckScore(tour[2]!, tour));
	});

	it('handles a single show and a tape-only show', () => {
		expect(luckScore(tour[0]!, [])).toEqual({ sampleSize: 1, score: 0, percentile: 0 });
		const empty = show('e', '2020-01-05', [tape('Intro')]);
		expect(luckScore(empty, tour)).toEqual({ sampleSize: 4, score: 0, percentile: 0 });
	});

	it('scores the demo fan’s Farol Tour show', () => {
		const farol = artistSetlists().filter((s) => s.tour === 'Farol Tour');
		const mine = demo.find((s) => s.artist.mbid === MARE_ALTA && s.date === '2026-11-06')!;
		const result = luckScore(mine, farol);
		expect(result.sampleSize).toBe(validChronological(farol).length);
		expect(result.score).toBeGreaterThan(0);
		expect(result.score).toBeLessThan(1);
		expect(result.percentile).toBeGreaterThanOrEqual(0);
		expect(result.percentile).toBeLessThanOrEqual(1);
	});
});

describe('firstTimes', () => {
	it('gives the first show of each (artist, song), newest first', () => {
		const result = firstTimes(attended);
		expect(result.sampleSize).toBe(3);
		expect(result.songs.map((s) => [s.artistMbid, s.key, s.setlistId])).toEqual([
			['a', 'z', 'm2'],
			['b', 'x', 'b1'],
			['b', 'r', 'b1'],
			['a', 'x', 'm1'],
			['a', 'y', 'm1']
		]);
		expect(result.songs[3]).toMatchObject({ title: 'X', artist: A, date: '2019-01-01' });
		expect(firstTimes([])).toEqual({ sampleSize: 0, songs: [] });
	});

	it('keeps the same title by two artists apart in the demo fan’s shows', () => {
		const result = firstTimes(demo);
		const ids = result.songs.map((s) => `${s.artistMbid}/${s.key}`);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(result.songs.map((s) => s.artistMbid)).size).toBe(3);
	});
});

describe('repeats', () => {
	it('lists songs heard at more than one show, with their shows oldest first', () => {
		expect(repeats(attended)).toEqual({
			sampleSize: 3,
			songs: [
				{
					artistMbid: 'a',
					key: 'x',
					title: 'X',
					artist: A,
					count: 2,
					shows: [
						{ setlistId: 'm1', date: '2019-01-01' },
						{ setlistId: 'm2', date: '2020-01-01' }
					]
				}
			]
		});
		expect(repeats([m1]).songs).toEqual([]);
	});

	it('finds the demo fan’s repeats, most heard first', () => {
		const result = repeats(demo);
		expect(result.songs.length).toBeGreaterThan(0);
		expect(result.songs.every((s) => s.count === s.shows.length && s.count > 1)).toBe(true);
		const counts = result.songs.map((s) => s.count);
		expect(counts).toEqual([...counts].sort((a, b) => b - a));
	});
});

describe('showsGeo', () => {
	it('groups shows by city, counts shows without coordinates and per year', () => {
		const p = show('p', '2021-06-01', ['X'], { artist: A, city: paraty });
		const result = showsGeo([...attended, p]);
		expect(result.sampleSize).toBe(4);
		expect(result.points.map((pt) => [pt.city, pt.count, pt.setlistIds])).toEqual([
			['Rio de Janeiro', 2, ['m1', 'b1']],
			['Lisbon', 1, ['m2']]
		]);
		expect(result.points[1]).toMatchObject({ countryCode: 'PT', lat: 38.7, lng: -9.1 });
		expect(result.withoutCoords).toBe(1);
		expect(result.perYear).toEqual([
			{ year: 2019, count: 1 },
			{ year: 2020, count: 2 },
			{ year: 2021, count: 1 }
		]);
		expect(showsGeo([])).toEqual({ sampleSize: 0, points: [], withoutCoords: 0, perYear: [] });
	});

	it('places the demo fan’s shows', () => {
		const result = showsGeo(demo);
		expect(result.points.reduce((n, p) => n + p.count, 0) + result.withoutCoords).toBe(
			result.sampleSize
		);
		expect(result.perYear.reduce((n, y) => n + y.count, 0)).toBe(result.sampleSize);
	});
});

describe('compareFans', () => {
	const o1 = show('o1', '2021-01-01', ['Y', 'K'], { artist: A });

	it('compares shared shows and songs per (artist, song)', () => {
		const result = compareFans(attended, [m2, o1, o1]);
		expect(result.sampleSize).toBe(4);
		expect(result.sharedShows.map((s) => s.id)).toEqual(['m2']);
		const refs = (list: { artistMbid: string; key: string }[]) =>
			list.map((s) => `${s.artistMbid}/${s.key}`);
		expect(refs(result.bothHeard)).toEqual(['a/x', 'a/y', 'a/z']);
		expect(refs(result.onlyMine)).toEqual(['b/r', 'b/x']);
		expect(refs(result.onlyTheirs)).toEqual(['a/k']);
		expect(result.bothHeard[0]!.title).toBe('X');
		expect(result.mine).toEqual({ shows: 3, songs: 5 });
		expect(result.theirs).toEqual({ shows: 2, songs: 4 });
	});

	it('handles empty lists', () => {
		expect(compareFans([], [])).toEqual({
			sampleSize: 0,
			sharedShows: [],
			bothHeard: [],
			onlyMine: [],
			onlyTheirs: [],
			mine: { shows: 0, songs: 0 },
			theirs: { shows: 0, songs: 0 }
		});
	});

	it('finds the shows the demo fan and the friend shared, newest first', () => {
		const result = compareFans(demo, friend);
		expect(result.sharedShows.length).toBeGreaterThanOrEqual(2);
		const dates = result.sharedShows.map((s) => s.date);
		expect(dates).toEqual([...dates].sort().reverse());
		expect(result.bothHeard.length).toBeGreaterThan(0);
		expect(result.mine.songs).toBe(result.bothHeard.length + result.onlyMine.length);
		expect(result.theirs.songs).toBe(result.bothHeard.length + result.onlyTheirs.length);
	});
});
