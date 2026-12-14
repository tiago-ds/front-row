import type { GeoPoint, MosaicAlbum } from '@front-row/core';
import { describe, expect, it } from 'vitest';
import { layoutMosaic } from './mosaic.ts';
import { layoutShowsMap } from './showsMap.ts';
import { fillYears, layoutTimeline } from './timeline.ts';

const track = (n: number, timesHeard: number) => ({
	key: `t${n}`,
	title: `Track ${n}`,
	position: n,
	timesHeard
});
const albums: MosaicAlbum[] = [
	{
		mbid: 'a',
		title: 'Água Viva',
		year: 2016,
		tracks: [1, 2, 3, 4, 5].map((n) => track(n, n % 2))
	},
	{ mbid: 'b', title: 'Farol', year: 2024, tracks: [track(6, 3)] }
];

describe('layoutMosaic', () => {
	it('wraps squares to the width and stacks albums', () => {
		const layout = layoutMosaic(albums, 3 * 28 - 4, { cell: 24, gap: 4, label: 20, rowGap: 10 });
		const [first, second] = layout.rows;
		expect(first.cells.map((c) => [c.x, c.y])).toEqual([
			[0, 20],
			[28, 20],
			[56, 20],
			[0, 48],
			[28, 48]
		]);
		expect(first.heard).toBe(3);
		expect(second.cells[0]).toMatchObject({ x: 0, y: 48 + 24 + 10 + 20, heard: true });
		expect(layout.height).toBe(second.cells[0].y + 24);
	});

	it('keeps at least one square per line on tiny widths', () => {
		expect(layoutMosaic(albums, 1).rows[0].cells.every((c) => c.x === 0)).toBe(true);
	});
});

describe('timeline', () => {
	it('fills missing years with zero', () => {
		expect(
			fillYears([
				{ year: 2020, count: 2 },
				{ year: 2023, count: 1 }
			])
		).toEqual([
			{ year: 2020, count: 2 },
			{ year: 2021, count: 0 },
			{ year: 2022, count: 0 },
			{ year: 2023, count: 1 }
		]);
		expect(fillYears([])).toEqual([]);
	});

	it('scales bars to the plot height', () => {
		const bars = layoutTimeline(
			[
				{ year: 2020, count: 4 },
				{ year: 2021, count: 2 }
			],
			200,
			100
		);
		expect(bars).toHaveLength(2);
		expect(bars[0].height).toBe(100);
		expect(bars[1].height).toBe(50);
		expect(bars[1].x).toBeGreaterThan(bars[0].x);
	});
});

describe('layoutShowsMap', () => {
	const city = (name: string, lat: number, lng: number, count: number): GeoPoint => ({
		city: name,
		countryCode: 'BR',
		countryName: 'Brazil',
		lat,
		lng,
		count,
		setlistIds: []
	});

	it('is empty without points', () => {
		expect(layoutShowsMap([], null, 400, 300)).toEqual({ land: '', points: [] });
	});

	it('keeps every city inside the frame, bigger circles for more shows', () => {
		const points = [city('Rio de Janeiro', -22.9, -43.2, 5), city('Lisboa', 38.7, -9.1, 1)];
		const layout = layoutShowsMap(points, null, 600, 400);
		for (const p of layout.points) {
			expect(p.x).toBeGreaterThan(0);
			expect(p.x).toBeLessThan(600);
			expect(p.y).toBeGreaterThan(0);
			expect(p.y).toBeLessThan(400);
			expect(p.label).not.toBeNull();
		}
		expect(layout.points[0].r).toBeGreaterThan(layout.points[1].r);
	});

	it('drops labels that would collide', () => {
		const points = [city('Niterói', -22.88, -43.1, 3), city('Rio de Janeiro', -22.9, -43.2, 3)];
		const layout = layoutShowsMap(points, null, 300, 200, 40);
		const labelled = layout.points.filter((p) => p.label);
		expect(labelled.length).toBeGreaterThanOrEqual(1);
	});
});
