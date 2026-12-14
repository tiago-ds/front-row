/**
 * Data shaping and geometry for the artist charts: D3 computes scales and paths here, the
 * Svelte components only render. Pure functions, unit tested in `shape.test.ts`.
 */
import { max } from 'd3-array';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line, stack, stackOffsetExpand, stackOrderNone } from 'd3-shape';
import type {
	AlbumShareByYearResult,
	Catalog,
	PositionMatrixResult,
	PositionRow,
	VariationPoint
} from '@front-row/core';

/** Shortens `text` to at most `maxChars` characters, ending with an ellipsis when cut. */
export function truncate(text: string, maxChars: number): string {
	if (maxChars < 2 || text.length <= maxChars) return text;
	return `${text.slice(0, maxChars - 1).trimEnd()}…`;
}

// ---------------------------------------------------------------- position heatmap

/** The `limit` most played rows of a position matrix, kept in the matrix order (by position). */
export function heatmapRows(matrix: PositionMatrixResult, limit = 25): PositionRow[] {
	if (matrix.rows.length <= limit) return matrix.rows;
	const keep = new Set(
		[...matrix.rows]
			.sort((a, b) => b.plays - a.plays)
			.slice(0, limit)
			.map((row) => row.key)
	);
	return matrix.rows.filter((row) => keep.has(row.key));
}

/** Opacity of one heatmap cell: the share of the song's plays in that bin, 0 when unplayed. */
export function heatOpacity(count: number, plays: number): number {
	if (count <= 0 || plays <= 0) return 0;
	// Square root so that a song spread over several bins still shows; at least 0.15 to be visible.
	return Math.max(0.15, Math.sqrt(Math.min(1, count / plays)));
}

/** The song most often in the first bin and the one most often in the last bin of the main set. */
export function positionExtremes(matrix: PositionMatrixResult): {
	opener?: PositionRow;
	closer?: PositionRow;
} {
	const last = matrix.bins - 1;
	let opener: PositionRow | undefined;
	let closer: PositionRow | undefined;
	for (const row of matrix.rows) {
		if ((row.counts[0] ?? 0) > 0 && (!opener || row.counts[0] > opener.counts[0])) opener = row;
		if ((row.counts[last] ?? 0) > 0 && (!closer || row.counts[last] > closer.counts[last]))
			closer = row;
	}
	return { opener, closer };
}

// ---------------------------------------------------------------- variation index

/** How much the set changes, from the mean similarity: steady ≥ 75%, rotating ≥ 50%, shuffled. */
export type VariationMood = 'steady' | 'rotating' | 'shuffled';

/** Reads the mean Jaccard similarity as a mood; null when there is no mean. */
export function variationMood(mean: number | null): VariationMood | null {
	if (mean === null) return null;
	if (mean >= 0.75) return 'steady';
	if (mean >= 0.5) return 'rotating';
	return 'shuffled';
}

/** The show least similar to the one before it (the earliest one on ties). */
export function lowestPoint(series: VariationPoint[]): VariationPoint | undefined {
	let lowest: VariationPoint | undefined;
	for (const point of series) if (!lowest || point.similarity < lowest.similarity) lowest = point;
	return lowest;
}

/** Geometry of the similarity sparkline. */
export interface SparklineGeometry {
	path: string;
	points: { x: number; y: number; point: VariationPoint }[];
	/** y of the mean line, when there is a mean. */
	meanY: number | null;
}

/** Line through the similarity of each show (0..1 bottom to top) inside `width` × `height`. */
export function sparklineGeometry(
	series: VariationPoint[],
	mean: number | null,
	width: number,
	height: number,
	pad = 6
): SparklineGeometry {
	const x = scaleLinear()
		.domain([0, Math.max(1, series.length - 1)])
		.range([pad, Math.max(pad, width - pad)]);
	const y = scaleLinear()
		.domain([0, 1])
		.range([height - pad, pad]);
	const points = series.map((point, i) => ({ x: x(i), y: y(point.similarity), point }));
	const path =
		line<{ x: number; y: number }>()
			.x((d) => d.x)
			.y((d) => d.y)(points) ?? '';
	return { path, points, meanY: mean === null ? null : y(mean) };
}

// ---------------------------------------------------------------- album share by year

/** One band of the album share chart: a studio album, other originals, or covers. */
export interface ShareKey {
	key: string;
	label: string;
	kind: 'album' | 'other' | 'covers';
	/** Release year of an album. */
	year?: number;
}

/** One year of the album share chart, plays turned into shares of that year's plays. */
export interface ShareRow {
	year: number;
	shows: number;
	/** All song plays that year. */
	plays: number;
	/** Share (0..1) of the year's plays per band key. */
	shares: Record<string, number>;
}

/** Album share by year with readable band labels, in stacking order. */
export interface ShareSeries {
	keys: ShareKey[];
	rows: ShareRow[];
}

/**
 * Turns `albumShareByYear` into bands (albums by release year, then other originals, then
 * covers; bands without plays are left out) and per-year shares.
 */
export function albumShareSeries(
	result: AlbumShareByYearResult,
	catalog: Catalog,
	labels: { other: string; covers: string }
): ShareSeries {
	const played = new Set<string>();
	for (const year of result.years)
		for (const [key, plays] of Object.entries(year.plays)) if (plays > 0) played.add(key);

	const albums = [...catalog.albums]
		.map((album, index) => ({ album, index }))
		.sort((a, b) => (a.album.year ?? Infinity) - (b.album.year ?? Infinity) || a.index - b.index)
		.map(({ album }) => album);
	const keys: ShareKey[] = albums
		.filter((album) => played.has(album.mbid))
		.map((album) => ({ key: album.mbid, label: album.title, kind: 'album', year: album.year }));
	if (played.has('other')) keys.push({ key: 'other', label: labels.other, kind: 'other' });
	if (played.has('covers')) keys.push({ key: 'covers', label: labels.covers, kind: 'covers' });

	const rows = result.years.map((year) => {
		const plays = keys.reduce((sum, k) => sum + (year.plays[k.key] ?? 0), 0);
		const shares: Record<string, number> = {};
		for (const k of keys) shares[k.key] = plays > 0 ? (year.plays[k.key] ?? 0) / plays : 0;
		return { year: year.year, shows: year.shows, plays, shares };
	});
	return { keys, rows };
}

/** The band with the largest share in the latest year. */
export function latestLeader(
	series: ShareSeries
): { year: number; key: ShareKey; share: number } | undefined {
	const row = series.rows.at(-1);
	if (!row) return undefined;
	let best: { year: number; key: ShareKey; share: number } | undefined;
	for (const key of series.keys) {
		const share = row.shares[key.key] ?? 0;
		if (share > 0 && (!best || share > best.share)) best = { year: row.year, key, share };
	}
	return best;
}

/** Fill of a band: albums in blue (darker for older), other originals grey, covers pink. */
export interface BandPaint {
	fill: 'blue' | 'muted' | 'pink';
	opacity: number;
	/** Text colour that stays readable on the band. */
	text: 'white' | 'ink';
}

/** Paint of the `albumIndex`-th album band, or of the other/covers band. */
export function bandPaint(kind: ShareKey['kind'], albumIndex: number): BandPaint {
	if (kind === 'covers') return { fill: 'pink', opacity: 1, text: 'ink' };
	if (kind === 'other') return { fill: 'muted', opacity: 0.3, text: 'ink' };
	const opacity = 1 - (albumIndex % 5) * 0.18;
	return { fill: 'blue', opacity, text: opacity >= 0.8 ? 'white' : 'ink' };
}

/** One drawn band with its in-place label position (null when the band is too thin). */
export interface ShareBand extends ShareKey {
	path: string;
	paint: BandPaint;
	/** Where the in-place label starts and its (possibly shortened) text; null when unlabelled. */
	labelAt: { x: number; y: number; text: string } | null;
}

/** Geometry of the album share chart. */
export interface ShareGeometry {
	bands: ShareBand[];
	/** Year ticks along the bottom. */
	xTicks: { year: number; x: number }[];
	/** Share ticks along the left (0, 50%, 100%). */
	yTicks: { value: number; y: number }[];
	inner: { left: number; top: number; width: number; height: number };
}

/**
 * Stacked 100% area of the bands over the years, inside `width` × `height` (margins included).
 * A single year is drawn as a full-width block. Labels go where a band is thickest, if at least
 * `minLabelHeight` px tall there and clear of the labels already placed.
 */
export function shareGeometry(
	series: ShareSeries,
	width: number,
	height: number,
	{
		margin = { top: 8, right: 20, bottom: 28, left: 40 },
		minLabelHeight = 16,
		charWidth = 7
	}: {
		margin?: { top: number; right: number; bottom: number; left: number };
		minLabelHeight?: number;
		/** Average width of a label character, in px (12px bold Inter). */
		charWidth?: number;
	} = {}
): ShareGeometry {
	const inner = {
		left: margin.left,
		top: margin.top,
		width: Math.max(0, width - margin.left - margin.right),
		height: Math.max(0, height - margin.top - margin.bottom)
	};
	const years = series.rows.map((r) => r.year);
	const single = years.length === 1;
	const points = single
		? [
				{ ...series.rows[0], at: series.rows[0].year - 0.5 },
				{ ...series.rows[0], at: series.rows[0].year + 0.5 }
			]
		: series.rows.map((r) => ({ ...r, at: r.year }));

	const x = scaleLinear()
		.domain(points.length ? [points[0].at, points[points.length - 1].at] : [0, 1])
		.range([inner.left, inner.left + inner.width]);
	const y = scaleLinear()
		.domain([0, 1])
		.range([inner.top + inner.height, inner.top]);

	const keys = series.keys.map((k) => k.key);
	const stacked = stack<(typeof points)[number]>()
		.keys(keys)
		.value((d, key) => d.shares[key] ?? 0)
		.order(stackOrderNone)
		.offset(stackOffsetExpand)(points);

	const shape = area<[number, number] & { data: (typeof points)[number] }>()
		.x((d) => x(d.data.at))
		.y0((d) => y(Number.isFinite(d[0]) ? d[0] : 0))
		.y1((d) => y(Number.isFinite(d[1]) ? d[1] : 0))
		.curve(curveMonotoneX);

	let albumIndex = 0;
	const drawn = series.keys.map((key, i) => ({
		...key,
		layer: stacked[i],
		paint: bandPaint(key.kind, key.kind === 'album' ? albumIndex++ : 0),
		path: shape(stacked[i] as never) ?? ''
	}));

	// Labels go at a band's thickest point (smoothed with its neighbours, so a label does not sit
	// on a steep edge), thickest bands first, skipping any label that would overlap a placed one.
	const maxChars = Math.max(8, Math.floor(inner.width / 3 / charWidth));
	const thickness = (layer: (typeof stacked)[number], j: number) =>
		layer[j] ? layer[j][1] - layer[j][0] || 0 : 0;
	const candidates = drawn.map((band, index) => {
		let best = -1;
		let score = 0;
		band.layer.forEach((_, j) => {
			const here = thickness(band.layer, j);
			const near = Math.min(
				j > 0 ? thickness(band.layer, j - 1) : here,
				j < band.layer.length - 1 ? thickness(band.layer, j + 1) : here
			);
			const smoothed = (2 * here + near) / 3;
			if (here * inner.height >= minLabelHeight && smoothed > score) {
				score = smoothed;
				best = j;
			}
		});
		return { index, best, score };
	});
	const placed: { left: number; right: number; top: number; bottom: number }[] = [];
	const labels = new Map<number, NonNullable<ShareBand['labelAt']>>();
	for (const { index, best } of [...candidates].sort((a, b) => b.score - a.score)) {
		if (best < 0) continue;
		const d = drawn[index].layer[best];
		const text = truncate(drawn[index].label, maxChars);
		const textWidth = text.length * charWidth;
		const px = single ? inner.left + inner.width / 2 : x(d.data.at);
		const left = Math.min(
			Math.max(px - textWidth / 2, inner.left + 4),
			inner.left + inner.width - 4 - textWidth
		);
		const cy = y((d[0] + d[1]) / 2);
		const box = { left, right: left + textWidth, top: cy - 8, bottom: cy + 8 };
		const overlaps = placed.some(
			(o) => box.left < o.right && box.right > o.left && box.top < o.bottom && box.bottom > o.top
		);
		if (overlaps) continue;
		placed.push(box);
		labels.set(index, { x: left, y: cy, text });
	}
	const bands: ShareBand[] = drawn.map(({ layer: _layer, ...band }, i) => ({
		...band,
		labelAt: labels.get(i) ?? null
	}));

	// Every `every`-th year, always ending on the last one without crowding the tick before it.
	const every = Math.max(1, Math.ceil(years.length / Math.max(1, Math.floor(inner.width / 48))));
	const tickIndexes = years.map((_, i) => i).filter((i) => i % every === 0);
	const lastIndex = years.length - 1;
	if (lastIndex >= 0 && tickIndexes[tickIndexes.length - 1] !== lastIndex) {
		if (lastIndex - tickIndexes[tickIndexes.length - 1] < every && tickIndexes.length > 1)
			tickIndexes.pop();
		tickIndexes.push(lastIndex);
	}
	const xTicks = tickIndexes.map((i) => ({
		year: years[i],
		x: single ? inner.left + inner.width / 2 : x(years[i])
	}));
	const yTicks = [0, 0.5, 1].map((value) => ({ value, y: y(value) }));
	return { bands, xTicks, yTicks, inner };
}

// ---------------------------------------------------------------- bars

/** Width (0..100, in %) of a bar for `value` on a scale from 0 to `domainMax`. */
export function barPercent(value: number, domainMax: number): number {
	if (domainMax <= 0) return 0;
	return Math.max(0, Math.min(100, (value / domainMax) * 100));
}

/** Largest value of a list (0 when empty), for bar scales. */
export const maxOf = <T>(items: T[], value: (item: T) => number): number => max(items, value) ?? 0;
