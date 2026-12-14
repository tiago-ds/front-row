import { describe, expect, it } from 'vitest';
import { show, shows, tape } from '../../test/builders';
import { artistSetlists } from '../../test/fixtures';
import { recentWindow } from './windows';

describe('recentWindow', () => {
	it('is empty for no setlists', () => {
		expect(recentWindow([])).toEqual({
			sampleSize: 0,
			setlists: [],
			label: { kind: 'last', count: 0 }
		});
	});

	it('ignores tape-only and empty setlists', () => {
		const input = [show('t', '2020-01-01', [tape('Intro')]), show('e', '2020-01-02', [])];
		expect(recentWindow(input).sampleSize).toBe(0);
	});

	it('uses the latest tour when it has enough valid shows, oldest first', () => {
		const old = shows('o', 3, ['A'], { start: '2019-01-01', tour: 'Old' });
		const tour = shows('t', 5, ['B'], { start: '2020-01-01', tour: 'New' }).reverse();
		const festival = show('f', '2020-01-03', ['C']);
		const result = recentWindow([...tour, festival, ...old]);
		expect(result.label).toEqual({ kind: 'tour', name: 'New' });
		expect(result.sampleSize).toBe(5);
		expect(result.setlists.map((s) => s.id)).toEqual(['t1', 't2', 't3', 't4', 't5']);
	});

	it('falls back to the last shows when the tour is too short', () => {
		const tour = shows('t', 4, ['B'], { start: '2020-02-01', tour: 'New' });
		const before = shows('x', 3, ['A'], { start: '2020-01-01' });
		const result = recentWindow([...before, ...tour], { lastShows: 5 });
		expect(result.label).toEqual({ kind: 'last', count: 5 });
		expect(result.setlists.map((s) => s.id)).toEqual(['x3', 't1', 't2', 't3', 't4']);
	});

	it('does not count an invalid tour show towards the minimum', () => {
		const tour = shows('t', 4, ['B'], { tour: 'New' });
		const invalid = show('t5', '2020-02-01', [tape('Intro')], { tour: 'New' });
		expect(recentWindow([...tour, invalid]).label.kind).toBe('last');
	});

	it('ignores a tour that is no longer among the latest shows', () => {
		const tour = shows('t', 6, ['A'], { start: '2018-01-01', tour: 'Old' });
		const later = shows('x', 3, ['B'], { start: '2020-01-01' });
		const result = recentWindow([...tour, ...later], { lastShows: 3 });
		expect(result.label).toEqual({ kind: 'last', count: 3 });
	});

	it('honours minTourShows', () => {
		const tour = shows('t', 2, ['B'], { tour: 'New' });
		expect(recentWindow(tour, { minTourShows: 2 }).label).toEqual({ kind: 'tour', name: 'New' });
	});

	it('picks the Farol Tour for Maré Alta', () => {
		const result = recentWindow(artistSetlists());
		expect(result.label).toEqual({ kind: 'tour', name: 'Farol Tour' });
		expect(result.setlists.every((s) => s.tour === 'Farol Tour')).toBe(true);
		expect(result.sampleSize).toBe(result.setlists.length);
		expect(result.sampleSize).toBeGreaterThan(5);
	});
});
