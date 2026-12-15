import { describe, expect, it } from 'vitest';
import { fitText, wrapText, type MeasureText } from './fit.ts';

/** Every character is half the font size wide. */
const measure: MeasureText = (text, size) => [...text].length * size * 0.5;

describe('fitText', () => {
	it('keeps the largest size that fits', () => {
		expect(fitText(measure, 'Ressaca', 1000, { max: 120, min: 40 })).toEqual({
			size: 120,
			text: 'Ressaca',
			cut: false
		});
		// 7 chars × size/2 ≤ 300 → size ≤ 85.7: 84 with the default step of 2 from 120.
		expect(fitText(measure, 'Ressaca', 300, { max: 120, min: 40 })).toEqual({
			size: 84,
			text: 'Ressaca',
			cut: false
		});
	});

	it('ellipsizes at the minimum size when even that is too wide', () => {
		const long = 'A Very Long Song Title Indeed';
		const fit = fitText(measure, long, 200, { max: 60, min: 40 });
		expect(fit.size).toBe(40);
		expect(fit.cut).toBe(true);
		expect(fit.text.endsWith('…')).toBe(true);
		expect(measure(fit.text, 40)).toBeLessThanOrEqual(200);
		expect(long.startsWith(fit.text.slice(0, -1))).toBe(true);
		// No trailing space before the ellipsis.
		expect(fit.text).not.toMatch(/\s…$/);
	});

	it('counts characters, not UTF-16 units, when cutting', () => {
		const fit = fitText(measure, '🎸🎸🎸🎸🎸🎸', 40, { max: 20, min: 20 });
		expect(fit.text).toBe('🎸🎸🎸…');
	});

	it('returns just an ellipsis when nothing fits', () => {
		expect(fitText(measure, 'Farol', 10, { max: 20, min: 20 }).text).toBe('…');
	});
});

describe('wrapText', () => {
	it('breaks on words within the width', () => {
		expect(wrapText(measure, 'Songs heard live', 120, 20, 3)).toEqual(['Songs heard', 'live']);
	});

	it('ellipsizes the last line when words are left over', () => {
		const lines = wrapText(measure, 'one two three four five six', 100, 20, 2);
		expect(lines).toHaveLength(2);
		expect(lines[0]).toBe('one two');
		expect(lines[1].endsWith('…')).toBe(true);
		expect(measure(lines[1], 20)).toBeLessThanOrEqual(100);
	});

	it('cuts a single word wider than the line', () => {
		expect(wrapText(measure, 'Supercalifragilistic', 100, 20, 2)).toEqual(['Supercali…']);
	});
});
