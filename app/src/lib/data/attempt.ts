/** Running a statistic without letting one failure take the whole page down. */

/** A statistic's result, or the error it threw. */
export type Attempt<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** Runs `compute` and captures its result or the error it throws. */
export function attempt<T>(compute: () => T): Attempt<T> {
	try {
		return { ok: true, value: compute() };
	} catch (error) {
		return { ok: false, error };
	}
}
