import { describe, expect, it } from 'vitest';
import type { MomentHighlight, ShowMoment } from '@front-row/core';
import { MARE, NEBLINA, makeSetlist } from '#lib/data/me/testing.ts';
import { buildCardData, pickMoments, topSong } from './cardData.ts';
import { cardContent } from './cardContent.ts';

const highlight = (
	kind: 'debut' | 'comeback' | 'rarity' | 'last',
	key: string,
	date: string,
	artist = MARE
): MomentHighlight => {
	const base = { key, title: key.toUpperCase() };
	const moment: ShowMoment =
		kind === 'debut'
			? { kind, ...base }
			: kind === 'comeback'
				? { kind, ...base, gap: 30, previousDate: '2016-01-01', previousSetlistId: 'p' }
				: kind === 'rarity'
					? { kind, ...base, plays: 1, shows: 20, year: 2024 }
					: { kind, ...base, showsSince: 12 };
	const show = makeSetlist(`s-${date}`, date, [], { artist });
	return { moment, setlistId: show.id, date, artist: show.artist, venue: show.venue };
};

describe('buildCardData', () => {
	it('is null for an empty list', () => {
		expect(buildCardData({ setlists: [], highlights: [] })).toBeNull();
	});

	it('counts shows, songs, artists and the years span', () => {
		const data = buildCardData({
			setlists: [
				makeSetlist('a', '2016-04-15', ['Farol', 'Ressaca', '~Intro']),
				makeSetlist('b', '2024-03-22', ['Ressaca', 'Âncora']),
				makeSetlist('c', '2020-01-01', ['Névoa'], { artist: NEBLINA }),
				makeSetlist('d', '2021-05-05', []) // attended, no setlist
			],
			highlights: []
		})!;
		expect(data).toMatchObject({
			shows: 4,
			songsHeard: 5,
			uniqueSongs: 4,
			artists: 2,
			years: { first: 2016, last: 2024 },
			topSong: { title: 'Ressaca', artist: 'Maré Alta', count: 2 },
			topArtist: { mbid: MARE, name: 'Maré Alta', shows: 3 },
			moments: [],
			momentsPending: false
		});
	});

	it('leaves out the top artist with a single artist, and the top song when nothing repeats', () => {
		const data = buildCardData({
			setlists: [
				makeSetlist('a', '2019-01-01', ['Farol']),
				makeSetlist('b', '2019-02-01', ['Maré'])
			],
			highlights: null
		})!;
		expect(data.topArtist).toBeUndefined();
		expect(data.topSong).toBeUndefined();
		expect(data.years).toEqual({ first: 2019, last: 2019 });
		expect(data.momentsPending).toBe(true);
		expect(data.moments).toEqual([]);
	});

	it("adds the catalog share only for the top artist's mosaic, and not for an empty catalog", () => {
		const setlists = [makeSetlist('a', '2019-01-01', ['Farol'])];
		const heard = { heard: 31, total: 50 };
		expect(
			buildCardData({ setlists, highlights: [], mosaic: { artistMbid: MARE, result: heard } })!
				.catalog
		).toEqual({ artist: 'Maré Alta', heard: 31, total: 50, share: 0.62 });
		expect(
			buildCardData({ setlists, highlights: [], mosaic: { artistMbid: NEBLINA, result: heard } })!
				.catalog
		).toBeUndefined();
		expect(
			buildCardData({
				setlists,
				highlights: [],
				mosaic: { artistMbid: MARE, result: { heard: 0, total: 0 } }
			})!.catalog
		).toBeUndefined();
	});

	it('turns the picked highlights into card moments', () => {
		const data = buildCardData({
			setlists: [makeSetlist('a', '2024-03-22', ['Âncora'])],
			highlights: [highlight('debut', 'ancora', '2024-03-22')]
		})!;
		expect(data.moments).toEqual([
			{ kind: 'debut', title: 'ANCORA', date: '2024-03-22', artist: 'Maré Alta' }
		]);
	});
});

describe('topSong', () => {
	it('prefers the most heard, then the most recently heard, then the title', () => {
		const setlists = [
			makeSetlist('a', '2018-01-01', ['Farol', 'Maré', 'Ressaca']),
			makeSetlist('b', '2019-01-01', ['Farol', 'Maré']),
			makeSetlist('c', '2020-01-01', ['Ressaca', 'Cais'])
		];
		// Farol, Maré and Ressaca are heard twice; Ressaca most recently.
		expect(topSong(setlists)).toEqual({ title: 'Ressaca', artist: 'Maré Alta', count: 2 });
		// Farol and Maré tie on count and last date: alphabetical.
		expect(topSong(setlists.slice(0, 2))?.title).toBe('Farol');
		// A third hearing wins over recency.
		const more = [...setlists, makeSetlist('d', '2017-01-01', ['Maré'])];
		expect(topSong(more)).toEqual({ title: 'Maré', artist: 'Maré Alta', count: 3 });
	});
});

describe('pickMoments', () => {
	it('takes one of each kind first, keeps the highlights order and never repeats a song', () => {
		const hs = [
			highlight('debut', 'a', '2024-01-03'),
			highlight('debut', 'b', '2024-01-03'),
			highlight('comeback', 'a', '2024-01-03'),
			highlight('rarity', 'c', '2023-01-01'),
			highlight('last', 'd', '2020-01-01')
		];
		expect(
			pickMoments(hs).map((h) => `${h.moment.kind}:${'key' in h.moment && h.moment.key}`)
		).toEqual(['debut:a', 'rarity:c', 'last:d']);
	});

	it('fills with more of the same kind when kinds run out', () => {
		const hs = [
			highlight('debut', 'a', '2024-01-03'),
			highlight('debut', 'b', '2024-01-03'),
			highlight('debut', 'c', '2024-01-03'),
			highlight('debut', 'd', '2024-01-03')
		];
		expect(pickMoments(hs).map((h) => 'key' in h.moment && h.moment.key)).toEqual(['a', 'b', 'c']);
		expect(pickMoments(hs, 1)).toHaveLength(1);
	});

	it('tells the same song of two artists apart', () => {
		const hs = [
			highlight('debut', 'a', '2024-01-03'),
			highlight('debut', 'a', '2024-01-04', NEBLINA)
		];
		expect(pickMoments(hs)).toHaveLength(2);
	});

	it('is empty without highlights', () => {
		expect(pickMoments([])).toEqual([]);
	});
});

describe('cardContent', () => {
	it('formats the numbers, the years and the alt text in English', () => {
		const data = buildCardData({
			setlists: [
				makeSetlist('a', '2016-04-15', ['Farol', 'Ressaca']),
				makeSetlist('b', '2024-03-22', ['Ressaca'])
			],
			highlights: [highlight('debut', 'ressaca', '2016-04-15')],
			mosaic: { artistMbid: MARE, result: { heard: 2, total: 8 } }
		})!;
		const content = cardContent(data);
		expect(content.hero).toEqual({ value: '2', label: 'Shows', years: '2016–2024' });
		expect(content.stats.map((s) => s.value)).toEqual(['3', '2']);
		expect(content.topSong).toMatchObject({ count: '×2', title: 'Ressaca', artist: undefined });
		expect(content.moments?.items[0]).toMatchObject({ label: 'Debut', highlight: true });
		expect(content.catalog).toMatchObject({ percent: '25%', share: 0.25 });
		expect(content.alt).toContain('2 shows (2016–2024)');
		expect(content.alt).toContain('Most heard live: Ressaca, 2 times.');
		expect(content.alt).toContain("25% of Maré Alta's studio songs heard live.");
	});

	it('uses the singular for a single show', () => {
		const content = cardContent(
			buildCardData({ setlists: [makeSetlist('a', '2016-04-15', ['Farol'])], highlights: [] })!
		);
		expect(content.hero.label).toBe('Show');
		expect(content.alt).toMatch(/^Front Row card: 1 show \(2016\)/);
	});
});
