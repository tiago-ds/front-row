import type { AlbumShareByYearResult, Catalog, PositionMatrixResult } from '@front-row/core';
import { describe, expect, it } from 'vitest';
import {
	albumShareSeries,
	bandPaint,
	barPercent,
	heatOpacity,
	heatmapRows,
	latestLeader,
	lowestPoint,
	positionExtremes,
	shareGeometry,
	sparklineGeometry,
	truncate,
	variationMood
} from './shape.ts';

const row = (key: string, plays: number, counts: number[]) => ({
	key,
	title: key.toUpperCase(),
	plays,
	counts,
	encore: 0
});

const matrix: PositionMatrixResult = {
	sampleSize: 10,
	bins: 3,
	rows: [row('a', 10, [8, 2, 0]), row('b', 3, [0, 3, 0]), row('c', 6, [0, 1, 5])]
};

const catalog: Catalog = {
	artistMbid: 'x',
	builtAt: '2026-01-01',
	albums: [
		{ mbid: 'late', title: 'Late', type: 'album', year: 2020, tracks: [] },
		{ mbid: 'early', title: 'Early', type: 'album', year: 2016, tracks: [] },
		{ mbid: 'unplayed', title: 'Unplayed', type: 'ep', year: 2018, tracks: [] }
	]
};

const share: AlbumShareByYearResult = {
	sampleSize: 4,
	years: [
		{ year: 2019, shows: 2, plays: { early: 6, late: 0, covers: 2, unplayed: 0 } },
		{ year: 2021, shows: 2, plays: { early: 2, late: 6, covers: 0, unplayed: 0 } }
	]
};

describe('truncate', () => {
	it('keeps short text and cuts long text with an ellipsis', () => {
		expect(truncate('Maré', 10)).toBe('Maré');
		expect(truncate('Canção do Cais', 8)).toBe('Canção…');
	});
});

describe('position heatmap shaping', () => {
	it('keeps the most played rows in matrix order', () => {
		expect(heatmapRows(matrix, 2).map((r) => r.key)).toEqual(['a', 'c']);
		expect(heatmapRows(matrix, 5)).toBe(matrix.rows);
	});

	it('gives empty cells no opacity and small shares a visible minimum', () => {
		expect(heatOpacity(0, 10)).toBe(0);
		expect(heatOpacity(10, 10)).toBe(1);
		expect(heatOpacity(1, 1000)).toBe(0.15);
	});

	it('finds the usual opener and closer', () => {
		const { opener, closer } = positionExtremes(matrix);
		expect(opener?.key).toBe('a');
		expect(closer?.key).toBe('c');
		expect(positionExtremes({ sampleSize: 0, bins: 3, rows: [] })).toEqual({});
	});
});

describe('variation shaping', () => {
	it('reads the mean as a mood', () => {
		expect(variationMood(null)).toBeNull();
		expect(variationMood(0.8)).toBe('steady');
		expect(variationMood(0.6)).toBe('rotating');
		expect(variationMood(0.3)).toBe('shuffled');
	});

	const series = [
		{ date: '2026-01-01', setlistId: '1', similarity: 0.8 },
		{ date: '2026-01-02', setlistId: '2', similarity: 0.2 },
		{ date: '2026-01-03', setlistId: '3', similarity: 1 }
	];

	it('finds the least similar show', () => {
		expect(lowestPoint(series)?.setlistId).toBe('2');
		expect(lowestPoint([])).toBeUndefined();
	});

	it('maps similarity to a line inside the box', () => {
		const g = sparklineGeometry(series, 0.5, 100, 40, 0);
		expect(g.points.map((p) => p.x)).toEqual([0, 50, 100]);
		expect(g.points[2].y).toBe(0);
		expect(g.meanY).toBe(20);
		expect(g.path.startsWith('M0,8')).toBe(true);
	});
});

describe('album share shaping', () => {
	const series = albumShareSeries(share, catalog, { other: 'Other', covers: 'Covers' });

	it('orders bands by album year, drops unplayed ones, adds covers last', () => {
		expect(series.keys.map((k) => k.key)).toEqual(['early', 'late', 'covers']);
		expect(series.keys[2].label).toBe('Covers');
	});

	it('turns plays into shares per year', () => {
		expect(series.rows[0].shares).toEqual({ early: 0.75, late: 0, covers: 0.25 });
		expect(series.rows[1].plays).toBe(8);
	});

	it('names the leader of the latest year', () => {
		expect(latestLeader(series)).toMatchObject({ year: 2021, share: 0.75, key: { key: 'late' } });
	});

	it('paints albums blue, covers pink, other grey', () => {
		expect(bandPaint('album', 0)).toEqual({ fill: 'blue', opacity: 1, text: 'white' });
		expect(bandPaint('album', 2).text).toBe('ink');
		expect(bandPaint('covers', 0).fill).toBe('pink');
		expect(bandPaint('other', 0).fill).toBe('muted');
	});

	it('stacks bands to the full height and labels thick ones in place', () => {
		const g = shareGeometry(series, 400, 228, {
			margin: { top: 0, right: 0, bottom: 28, left: 0 }
		});
		expect(g.bands).toHaveLength(3);
		expect(g.bands.every((b) => b.path.startsWith('M'))).toBe(true);
		const early = g.bands[0];
		expect(early.labelAt).not.toBeNull();
		expect(early.labelAt?.text).toBe(early.label);
		expect(g.yTicks.map((t) => t.y)).toEqual([200, 100, 0]);
		expect(g.xTicks.map((t) => t.year)).toEqual([2019, 2021]);
	});

	it('draws a single year as a block', () => {
		const one = { ...series, rows: series.rows.slice(0, 1) };
		const g = shareGeometry(one, 200, 100);
		expect(g.xTicks).toHaveLength(1);
		expect(g.bands[0].path).not.toBe('');
	});
});

describe('bars', () => {
	it('clamps bar widths', () => {
		expect(barPercent(5, 10)).toBe(50);
		expect(barPercent(5, 0)).toBe(0);
		expect(barPercent(20, 10)).toBe(100);
	});
});
