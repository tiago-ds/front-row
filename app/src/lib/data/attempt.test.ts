import { describe, expect, it } from 'vitest';
import { attempt } from './attempt.ts';

describe('attempt', () => {
	it('captures values and errors', () => {
		expect(attempt(() => 2)).toEqual({ ok: true, value: 2 });
		const failed = attempt(() => {
			throw new Error('not implemented');
		});
		expect(failed.ok).toBe(false);
	});
});
