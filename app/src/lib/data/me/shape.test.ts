import { describe, expect, it } from 'vitest';
import { artistsSeen, newestFirst, overviewTotals, tourGroup } from './shape.ts';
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
