/**
 * Fitting a line of text into a width on the share card: shrink the font down to a floor, then
 * cut the text with an ellipsis. Pure: the caller passes the measuring function (a canvas
 * `measureText` in the app, a fake in the tests).
 */

/** Width in pixels of `text` set at `size` pixels. */
export type MeasureText = (text: string, size: number) => number;

/** A line that fits: the size to set it at and the text (ellipsized when it had to be cut). */
export interface FittedText {
	size: number;
	text: string;
	/** The text was cut. */
	cut: boolean;
}

/**
 * The largest size from `max` down to `min` (in `step` decrements) at which `text` fits in
 * `width`; when even `min` is too wide, the longest prefix that fits at `min` followed by "…".
 */
export function fitText(
	measure: MeasureText,
	text: string,
	width: number,
	{ max, min, step = 2 }: { max: number; min: number; step?: number }
): FittedText {
	for (let size = max; size >= min; size -= step)
		if (measure(text, size) <= width) return { size, text, cut: false };
	if (measure(text, min) <= width) return { size: min, text, cut: false };
	const chars = [...text];
	// Binary search on the number of characters kept before the ellipsis.
	let lo = 0;
	let hi = chars.length;
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if (measure(`${chars.slice(0, mid).join('').trimEnd()}…`, min) <= width) lo = mid;
		else hi = mid - 1;
	}
	return { size: min, text: `${chars.slice(0, lo).join('').trimEnd()}…`, cut: true };
}

/**
 * Breaks `text` into at most `maxLines` lines no wider than `width` at `size`, word by word; the
 * last line is ellipsized when words are left over (or when one word alone is too wide).
 */
export function wrapText(
	measure: MeasureText,
	text: string,
	width: number,
	size: number,
	maxLines: number
): string[] {
	const fits = (line: string) => measure(line, size) <= width;
	const cut = (line: string) => fitText(measure, line, width, { max: size, min: size }).text;
	const lines: string[] = [];
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const last = lines.at(-1);
		if (last !== undefined && fits(`${last} ${word}`)) lines[lines.length - 1] = `${last} ${word}`;
		else lines.push(fits(word) ? word : cut(word));
	}
	if (lines.length <= maxLines) return lines;
	const kept = lines.slice(0, maxLines - 1);
	const rest = lines.slice(maxLines - 1).join(' ');
	return [...kept, cut(`${rest}…`).replace(/……$/, '…')];
}
