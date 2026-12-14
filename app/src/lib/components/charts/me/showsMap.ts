/**
 * Layout of the shows map: a Natural Earth projection fitted to the cities the visitor went to,
 * circles sized by the number of shows and labels placed next to them without overlapping.
 */
import type { GeoPoint } from '@front-row/core';
import { max } from 'd3-array';
import { geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { scaleSqrt } from 'd3-scale';

/** A city on the map. */
export interface MapPoint {
	point: GeoPoint;
	x: number;
	y: number;
	r: number;
	/** Label position and anchor, or `null` when it could not be placed without overlap. */
	label: { x: number; y: number; anchor: 'start' | 'end' | 'middle' } | null;
}

/** Result of `layoutShowsMap`. */
export interface MapLayout {
	/** SVG path of the land, `''` until the land shapes are loaded. */
	land: string;
	points: MapPoint[];
}

interface Box {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Rough width of a label in px (Inter at 12px). */
export const labelWidth = (text: string, size = 12): number => text.length * size * 0.58;

/**
 * Projects the points into `width` × `height`, padding the cities' extent by `padDegrees` so a
 * single city still shows its surroundings.
 */
export function layoutShowsMap(
	points: readonly GeoPoint[],
	land: GeoPermissibleObjects | null,
	width: number,
	height: number,
	padDegrees = 8
): MapLayout {
	if (points.length === 0 || width <= 0) return { land: '', points: [] };
	const lngs = points.map((p) => p.lng);
	const lats = points.map((p) => p.lat);
	const west = Math.max(-180, Math.min(...lngs) - padDegrees);
	const east = Math.min(180, Math.max(...lngs) + padDegrees);
	const south = Math.max(-85, Math.min(...lats) - padDegrees);
	const north = Math.min(85, Math.max(...lats) + padDegrees);
	const extent: GeoPermissibleObjects = {
		type: 'MultiPoint',
		coordinates: [
			[west, south],
			[west, north],
			[east, south],
			[east, north],
			[(west + east) / 2, south],
			[(west + east) / 2, north]
		]
	};
	const margin = 16;
	const projection = geoNaturalEarth1().fitExtent(
		[
			[margin, margin],
			[width - margin, height - margin]
		],
		extent
	);
	const radius = scaleSqrt()
		.domain([0, max(points, (p) => p.count) ?? 1])
		.range([0, Math.min(18, Math.max(8, width / 40))]);

	const placed: MapPoint[] = points.map((point) => {
		const [x, y] = projection([point.lng, point.lat]) ?? [0, 0];
		return { point, x, y, r: Math.max(4, radius(point.count)), label: null };
	});

	// Circles are obstacles too; then labels go right, left, above or below, biggest city first.
	const taken: Box[] = placed.map((p) => ({
		x0: p.x - p.r,
		y0: p.y - p.r,
		x1: p.x + p.r,
		y1: p.y + p.r
	}));
	for (const p of [...placed].sort((a, b) => b.point.count - a.point.count)) {
		const w = labelWidth(p.point.city);
		const h = 14;
		const candidates: { box: Box; label: NonNullable<MapPoint['label']> }[] = [
			{
				box: { x0: p.x + p.r + 3, y0: p.y - h / 2, x1: p.x + p.r + 3 + w, y1: p.y + h / 2 },
				label: { x: p.x + p.r + 3, y: p.y + 4, anchor: 'start' }
			},
			{
				box: { x0: p.x - p.r - 3 - w, y0: p.y - h / 2, x1: p.x - p.r - 3, y1: p.y + h / 2 },
				label: { x: p.x - p.r - 3, y: p.y + 4, anchor: 'end' }
			},
			{
				box: { x0: p.x - w / 2, y0: p.y - p.r - 2 - h, x1: p.x + w / 2, y1: p.y - p.r - 2 },
				label: { x: p.x, y: p.y - p.r - 5, anchor: 'middle' }
			},
			{
				box: { x0: p.x - w / 2, y0: p.y + p.r + 2, x1: p.x + w / 2, y1: p.y + p.r + 2 + h },
				label: { x: p.x, y: p.y + p.r + 13, anchor: 'middle' }
			}
		];
		const own = { x0: p.x - p.r, y0: p.y - p.r, x1: p.x + p.r, y1: p.y + p.r };
		const fit = candidates.find(
			({ box }) =>
				box.x0 >= 0 &&
				box.x1 <= width &&
				box.y0 >= 0 &&
				box.y1 <= height &&
				!taken.some((t) => t !== own && !sameBox(t, own) && overlaps(t, box))
		);
		if (fit) {
			p.label = fit.label;
			taken.push(fit.box);
		}
	}

	return { land: land ? (geoPath(projection)(land) ?? '') : '', points: placed };
}

const sameBox = (a: Box, b: Box) =>
	a.x0 === b.x0 && a.y0 === b.y0 && a.x1 === b.x1 && a.y1 === b.y1;
