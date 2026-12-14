/**
 * Raw JSON shapes of MusicBrainz WS/2 browse responses (`fmt=json`).
 * Docs: https://musicbrainz.org/doc/MusicBrainz_API. Only the fields Front Row reads are required.
 */

/** A release group as returned by `GET /ws/2/release-group?artist=…&type=album|ep`. */
export interface RawMbReleaseGroup {
	id: string;
	title: string;
	/** "Album", "EP", "Single", … */
	'primary-type': string | null;
	'primary-type-id'?: string | null;
	/** "Live", "Compilation", "Remix", "Soundtrack", "Demo", …; empty for studio releases. */
	'secondary-types'?: string[];
	'secondary-type-ids'?: string[];
	/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; empty string when unknown. */
	'first-release-date'?: string;
	disambiguation?: string;
}

/** Release-group browse response. */
export interface RawMbReleaseGroupBrowse {
	'release-group-count': number;
	'release-group-offset': number;
	'release-groups': RawMbReleaseGroup[];
}

/** A recording (the audio behind a track). */
export interface RawMbRecording {
	id: string;
	title: string;
	length?: number | null;
	video?: boolean;
	disambiguation?: string;
}

/** A track on a medium. */
export interface RawMbTrack {
	id: string;
	/** Printed track number, e.g. "1" or "A1". */
	number: string;
	/** 1-based position on the medium. */
	position: number;
	title: string;
	length?: number | null;
	recording?: RawMbRecording;
}

/** A medium (disc) of a release. */
export interface RawMbMedium {
	position: number;
	format?: string | null;
	title?: string;
	'track-count': number;
	'track-offset'?: number;
	tracks?: RawMbTrack[];
}

/** A release as returned by `GET /ws/2/release?release-group=…&inc=recordings`. */
export interface RawMbRelease {
	id: string;
	title: string;
	/** "Official", "Promotion", "Bootleg", "Pseudo-Release", … or null. */
	status?: string | null;
	'status-id'?: string | null;
	/** `YYYY`, `YYYY-MM` or `YYYY-MM-DD`; may be missing. */
	date?: string;
	country?: string | null;
	disambiguation?: string;
	media?: RawMbMedium[];
}

/** Release browse response. */
export interface RawMbReleaseBrowse {
	'release-count': number;
	'release-offset': number;
	releases: RawMbRelease[];
}
