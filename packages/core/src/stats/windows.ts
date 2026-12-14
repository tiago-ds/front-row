import { validChronological } from '../setlist';
import type { Setlist, WithSampleSize } from '../types';

/** How the recent window was chosen, for the UI label ("Farol Tour" or "last 20 shows"). */
export type WindowLabel = { kind: 'tour'; name: string } | { kind: 'last'; count: number };

/** The shows that describe what an artist plays "now". */
export interface RecentWindow extends WithSampleSize {
	/** Valid setlists in the window, oldest first. */
	setlists: Setlist[];
	label: WindowLabel;
}

/** Tunables of `recentWindow`. */
export interface RecentWindowOptions {
	/** Minimum valid shows for the latest tour to be used as the window. Default 5. */
	minTourShows?: number;
	/** Number of latest valid shows used when the tour is too short or missing. Default 20. */
	lastShows?: number;
}

/**
 * The shows that describe what the artist is playing these days. It is the current tour when
 * that tour has at least 5 documented shows, otherwise the last 20 documented shows.
 *
 * "Current tour" is the tour name of the latest valid show that has one, and only when that tour
 * is still recent: at least one of its shows must be among the last `lastShows` valid shows, so
 * a tour from years ago is not taken for the current one. Tourless shows in between (festivals)
 * are not part of a tour window. Empty or tape-only setlists never count.
 */
export function recentWindow(setlists: Setlist[], options: RecentWindowOptions = {}): RecentWindow {
	const { minTourShows = 5, lastShows = 20 } = options;
	const valid = validChronological(setlists);
	const latest = valid.slice(Math.max(0, valid.length - lastShows));

	// Scanning only the latest shows doubles as the staleness guard described above.
	const tour = latest.findLast((s) => s.tour !== undefined && s.tour.trim() !== '')?.tour;
	if (tour !== undefined) {
		const tourShows = valid.filter((s) => s.tour === tour);
		if (tourShows.length >= minTourShows)
			return {
				sampleSize: tourShows.length,
				setlists: tourShows,
				label: { kind: 'tour', name: tour }
			};
	}
	// The label reports the actual count, which is below `lastShows` for short histories.
	return {
		sampleSize: latest.length,
		setlists: latest,
		label: { kind: 'last', count: latest.length }
	};
}
