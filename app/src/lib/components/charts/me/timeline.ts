/** Layout of the shows-per-year bar chart: every year between the first and the last show. */
import { max } from 'd3-array';
import { scaleBand, scaleLinear } from 'd3-scale';

/** One bar. */
export interface YearBar {
	year: number;
	count: number;
	x: number;
	y: number;
	width: number;
	height: number;
	/** Whether the year label is drawn under the bar (thinned out when crowded). */
	showLabel: boolean;
}

/** Fills the gaps so years without shows appear as empty slots, oldest first. */
export function fillYears(perYear: readonly { year: number; count: number }[]): {
	year: number;
	count: number;
}[] {
	if (perYear.length === 0) return [];
	const counts = new Map(perYear.map((p) => [p.year, p.count]));
	const years = perYear.map((p) => p.year);
	const from = Math.min(...years);
	const to = Math.max(...years);
	return Array.from({ length: to - from + 1 }, (_, i) => ({
		year: from + i,
		count: counts.get(from + i) ?? 0
	}));
}

/** Bars of the timeline inside a plot area of `width` × `height` px. */
export function layoutTimeline(
	perYear: readonly { year: number; count: number }[],
	width: number,
	height: number
): YearBar[] {
	const years = fillYears(perYear);
	const x = scaleBand<number>()
		.domain(years.map((y) => y.year))
		.range([0, Math.max(0, width)])
		.paddingInner(0.25);
	const y = scaleLinear()
		.domain([0, max(years, (d) => d.count) ?? 1])
		.nice()
		.range([height, 0]);
	const every = Math.max(1, Math.ceil(36 / Math.max(1, x.step())));
	return years.map((d, i) => ({
		year: d.year,
		count: d.count,
		x: x(d.year) ?? 0,
		y: y(d.count),
		width: x.bandwidth(),
		height: height - y(d.count),
		showLabel: i % every === 0 || i === years.length - 1
	}));
}
