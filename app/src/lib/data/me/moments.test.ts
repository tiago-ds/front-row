import { describe, expect, it } from 'vitest';
import { showMoments, type LengthMoment, type ShowMoment, type ShowMoments } from '@front-row/core';
import {
	MOMENTS_OLDER_SHOWS,
	detailedMoments,
	historyCoversMoments,
	lengthMoment,
	momentLabel,
	momentSentence,
	momentsPageStep,
	oldestAttendedByArtist,
	shownMoments,
	songBadges,
	songMoments
} from './moments.ts';
import { MARE, NEBLINA, makeSetlist } from './testing.ts';

const base = { key: 'farol', title: 'Farol' };
const tour = { tour: 'Farol Tour', year: 2024, shows: 87 };
const length = (direction: 'longer' | 'shorter', songs: number, median: number): LengthMoment => ({
	kind: 'length',
	...tour,
	direction,
	songs,
	median,
	encoreSongs: 2
});

describe('oldestAttendedByArtist', () => {
	it('keeps the oldest attended date of each artist', () => {
		const shows = [
			makeSetlist('a', '2024-05-01', ['Farol']),
			makeSetlist('b', '2019-02-01', ['Farol']),
			makeSetlist('c', '2025-01-10', ['Farol'], { artist: NEBLINA })
		];
		expect([...oldestAttendedByArtist(shows)]).toEqual([
			[MARE, '2019-02-01'],
			[NEBLINA, '2025-01-10']
		]);
	});
});

describe('historyCoversMoments', () => {
	const history = Array.from({ length: 30 }, (_, i) =>
		makeSetlist(`h${i}`, `2020-01-${String(i + 1).padStart(2, '0')}`, ['Farol'])
	);

	it('needs enough valid shows before the oldest attended show', () => {
		expect(historyCoversMoments(history, '2020-01-27')).toBe(true);
		expect(historyCoversMoments(history, '2020-01-26')).toBe(false);
		expect(MOMENTS_OLDER_SHOWS).toBe(26);
	});

	it('ignores shows without a setlist', () => {
		const empty = makeSetlist('e', '2019-01-01', ['~Intro']);
		expect(historyCoversMoments([...history.slice(0, 25), empty], '2021-01-01')).toBe(false);
	});
});

describe('momentsPageStep', () => {
	const at = { page: 3, totalPages: 10, items: 20, enough: false };

	it('goes on until the history covers the shows, ends or hits the cap', () => {
		expect(momentsPageStep(at)).toBe('next');
		expect(momentsPageStep({ ...at, enough: true })).toBe('enough');
		expect(momentsPageStep({ ...at, page: 10 })).toBe('complete');
		expect(momentsPageStep({ ...at, items: 0 })).toBe('complete');
		expect(momentsPageStep({ ...at, maxPages: 3 })).toBe('cut');
		expect(momentsPageStep({ ...at, page: 60, totalPages: 100 })).toBe('cut');
	});
});

describe('shownMoments and songBadges', () => {
	const moments: ShowMoment[] = [
		{ kind: 'debut', ...base },
		{ kind: 'local', key: 'a', title: 'A', countryCode: 'BR', countryName: 'Brazil', plays: 9 },
		{ kind: 'local', key: 'b', title: 'B', countryCode: 'BR', countryName: 'Brazil', plays: 4 },
		length('longer', 22, 18),
		{ kind: 'cover', ...base, originalArtist: { mbid: 'x', name: 'Tropicália Express' } }
	];
	const show = { moments } as ShowMoments;

	it('keeps only the strongest local moment of a show', () => {
		expect(shownMoments(moments).map((m) => m.kind + ('key' in m ? m.key : ''))).toEqual([
			'debutfarol',
			'locala',
			'length',
			'coverfarol'
		]);
	});

	it('groups the song moments by song and leaves the length to the show', () => {
		expect(songMoments(show).map((m) => m.kind)).toEqual(['debut', 'local', 'cover']);
		const badges = songBadges(show);
		expect(badges.get('farol')?.map((m) => m.kind)).toEqual(['debut', 'cover']);
		expect(badges.has('b')).toBe(false);
		expect(lengthMoment(show)?.direction).toBe('longer');
		expect(detailedMoments(show).map((m) => m.kind)).toEqual(['local', 'cover']);
	});
});

describe('momentSentence and momentLabel', () => {
	it('tells each kind in one sentence', () => {
		expect(momentSentence({ kind: 'debut', ...base })).toBe('You caught the live debut of “Farol”');
		expect(
			momentSentence({
				kind: 'comeback',
				...base,
				gap: 214,
				previousDate: '2019-01-01',
				previousSetlistId: 'x'
			})
		).toBe('First “Farol” in 214 shows');
		expect(momentSentence({ kind: 'rarity', ...base, ...tour, plays: 3 })).toBe(
			'“Farol”: played at 3 of 87 shows of the Farol Tour'
		);
		expect(momentSentence({ kind: 'rarity', ...base, year: 2022, shows: 12, plays: 1 })).toBe(
			'“Farol”: played at 1 of 12 shows in 2022'
		);
		expect(momentSentence({ kind: 'last', ...base, showsSince: 48 })).toBe(
			'“Farol”: last played at your show, 48 shows ago'
		);
		expect(
			momentSentence({ kind: 'local', ...base, countryCode: 'BR', countryName: 'Brazil', plays: 5 })
		).toBe('“Farol”: only ever played in Brazil');
		expect(
			momentSentence({ kind: 'cover', ...base, originalArtist: { mbid: 'x', name: 'Z' } })
		).toBe('A cover of “Farol” by Z');
	});

	it('tells the length against the rounded median', () => {
		expect(momentSentence(length('longer', 22, 18))).toBe(
			"Your show ran 4 songs longer than the tour's usual 18"
		);
		expect(momentSentence(length('shorter', 16, 18.5))).toBe(
			"Your show ran 3 songs shorter than the tour's usual 19"
		);
		const { tour: _tour, ...tourless } = length('longer', 21, 18.5);
		expect(momentSentence(tourless)).toBe("Your show ran 2 songs longer than that year's usual 19");
	});

	it('labels the kinds', () => {
		expect(momentLabel({ kind: 'last' })).toBe('Last time');
		expect(momentLabel(length('shorter', 10, 18))).toBe('Shorter show');
		expect(momentLabel(length('longer', 22, 18))).toBe('Longer show');
	});
});

describe('with showMoments', () => {
	it('reads a debut at an attended show once the history reaches back', () => {
		const history = [
			makeSetlist('h1', '2024-01-01', ['Farol']),
			makeSetlist('h2', '2024-02-01', ['Farol', 'Corais'])
		];
		const result = showMoments([history[1]], new Map([[MARE, history]]));
		expect(songMoments(result.shows[0]).map(momentSentence)).toEqual([
			'You caught the live debut of “Corais”'
		]);
	});
});
