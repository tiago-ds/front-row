import { describe, expect, it } from 'vitest';
import { firstTimes, repeats, type WishlistSong } from '@front-row/core';
import {
	artistsSeen,
	firstTimesByShow,
	luckGroups,
	luckRows,
	newestFirst,
	overviewTotals,
	repeatsByCount,
	spansArtists,
	tourGroup,
	wishlistParts
} from './shape.ts';
import { MARE, NEBLINA, makeSetlist } from './testing.ts';

const shows = [
	makeSetlist('a', '2024-05-01', ['~Intro', 'Farol', 'Corais'], { tour: 'Farol Tour' }),
	makeSetlist('b', '2023-02-01', ['Farol', 'Respira']),
	makeSetlist('c', '2025-01-10', ['Farol'], { artist: NEBLINA }),
	makeSetlist('d', '2022-01-10', ['~Intro'])
];

describe('overviewTotals', () => {
	it('counts shows, artists, performances and distinct (artist, song) pairs', () => {
		expect(overviewTotals(shows)).toEqual({ shows: 4, artists: 2, songsHeard: 5, uniqueSongs: 4 });
	});

	it('is all zeros for an empty list', () => {
		expect(overviewTotals([])).toEqual({ shows: 0, artists: 0, songsHeard: 0, uniqueSongs: 0 });
	});
});

describe('artistsSeen', () => {
	it('groups by artist, most seen first, with first and last dates', () => {
		expect(artistsSeen(shows).map((a) => [a.artist.mbid, a.shows, a.first, a.last])).toEqual([
			[MARE, 3, '2022-01-10', '2024-05-01'],
			[NEBLINA, 1, '2025-01-10', '2025-01-10']
		]);
	});
});

describe('newestFirst', () => {
	it('sorts by date descending', () => {
		expect(newestFirst(shows).map((s) => s.id)).toEqual(['c', 'a', 'b', 'd']);
	});
});

describe('tourGroup', () => {
	const history = [
		makeSetlist('h1', '2024-04-01', ['Farol'], { tour: 'Farol Tour' }),
		makeSetlist('h2', '2024-06-01', ['Farol'], { tour: 'Farol Tour' }),
		makeSetlist('h3', '2023-03-01', ['Farol']),
		makeSetlist('h4', '2022-03-01', ['Farol']),
		makeSetlist('h5', '2024-06-01', ['Farol'], { tour: 'Other Tour' })
	];

	it('takes the shows of the same tour and adds the attended show if missing', () => {
		expect(tourGroup(shows[0], history)).toMatchObject({ tour: 'Farol Tour', year: 2024 });
		expect(tourGroup(shows[0], history).setlists.map((s) => s.id)).toEqual(['h1', 'a', 'h2']);
	});

	it('groups tourless shows by year', () => {
		const group = tourGroup(shows[1], history);
		expect(group.tour).toBeUndefined();
		expect(group.setlists.map((s) => s.id)).toEqual(['b', 'h3']);
	});

	it('ignores other artists', () => {
		expect(tourGroup(shows[2], history).setlists.map((s) => s.id)).toEqual(['c']);
	});
});

describe('firstTimesByShow', () => {
	it('groups the first times by show, newest show first, without repeating songs', () => {
		const groups = firstTimesByShow(firstTimes(shows).songs);
		expect(groups.map((g) => [g.setlistId, g.date, g.items.map((s) => s.title)])).toEqual([
			['c', '2025-01-10', ['Farol']],
			['a', '2024-05-01', ['Corais']],
			['b', '2023-02-01', ['Farol', 'Respira']]
		]);
		expect(groups[1].artist.name).toBe('Maré Alta');
		expect(groups[1].venue.city.name).toBe('Rio de Janeiro');
	});

	it('is empty for no songs', () => {
		expect(firstTimesByShow([])).toEqual([]);
	});
});

describe('repeatsByCount', () => {
	it('groups songs by times heard, most first', () => {
		const attended = [
			...shows,
			makeSetlist('e', '2025-03-01', ['Farol', 'Corais', 'Respira']),
			makeSetlist('f', '2025-04-01', ['Farol', 'Corais'])
		];
		expect(
			repeatsByCount(repeats(attended).songs).map((g) => [g.count, g.items.map((s) => s.title)])
		).toEqual([
			[4, ['Farol']],
			[3, ['Corais']],
			[2, ['Respira']]
		]);
	});
});

describe('spansArtists', () => {
	it('tells whether items come from several artists', () => {
		const songs = firstTimes(shows).songs;
		expect(spansArtists(songs)).toBe(true);
		expect(spansArtists(songs.filter((s) => s.artistMbid === MARE))).toBe(false);
		expect(spansArtists([])).toBe(false);
	});
});

describe('luckGroups', () => {
	it('groups the luck rows by tour (tourless shows by year), newest first', () => {
		const history = [
			makeSetlist('t1', '2024-04-01', ['Farol', 'Corais'], { tour: 'Farol Tour' }),
			makeSetlist('t2', '2024-06-01', ['Farol'], { tour: 'Farol Tour' }),
			makeSetlist('t3', '2024-07-01', ['Farol', 'Respira'], { tour: 'Farol Tour' }),
			makeSetlist('y1', '2023-03-01', ['Farol', 'Respira'])
		];
		const attended = [
			makeSetlist('t2', '2024-06-01', ['Farol'], { tour: 'Farol Tour' }),
			makeSetlist('t3', '2024-07-01', ['Farol', 'Respira'], { tour: 'Farol Tour' }),
			shows[1]
		];
		const groups = luckGroups(luckRows(attended, history));
		expect(groups.map((g) => [g.tour, g.year, g.others, g.items.map((r) => r.show.id)])).toEqual([
			['Farol Tour', 2024, 2, ['t3', 't2']],
			[undefined, 2023, 1, ['b']]
		]);
	});
});

describe('wishlistParts', () => {
	it('splits songs played lately from catalog songs that are not, grouped by album', () => {
		const song = (title: string, chance: number, albumMbid?: string): WishlistSong => ({
			key: title,
			title,
			chance,
			albumMbid
		});
		const parts = wishlistParts([
			song('A', 0.6, 'x'),
			song('B', 0.1),
			song('C', 0, 'x'),
			song('D', 0, 'x'),
			song('E', 0, 'y')
		]);
		expect(parts.lately.map((s) => s.title)).toEqual(['A', 'B']);
		expect(parts.notLately.map((g) => [g.albumMbid, g.items.map((s) => s.title)])).toEqual([
			['x', ['C', 'D']],
			['y', ['E']]
		]);
	});
});
