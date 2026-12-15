/**
 * Front Row domain model. Every layer (worker responses, app state, statistics) speaks these
 * types; upstream shapes live in `mappers/*.raw.ts` and never leak past the mappers.
 */

/** A performer, identified by its MusicBrainz id (setlist.fm uses the same ids). */
export interface Artist {
	/** MusicBrainz id (UUID). */
	mbid: string;
	name: string;
	/** Name for alphabetical sorting, e.g. "Beatles, The". */
	sortName: string;
	/** Short text telling apart artists with the same name. */
	disambiguation?: string;
	/** The artist's page on setlist.fm. */
	url?: string;
}

/** A city as setlist.fm describes it. Coordinates are missing for some cities. */
export interface City {
	name: string;
	/** State, province or region name. */
	state?: string;
	/** ISO 3166-1 alpha-2 country code, e.g. "BR". */
	countryCode: string;
	countryName: string;
	lat?: number;
	lng?: number;
}

/** A venue on setlist.fm. */
export interface Venue {
	/** setlist.fm venue id. */
	id: string;
	name: string;
	city: City;
}

/** One song as performed. `key` is songKey(name), used for every comparison. */
export interface PerformedSong {
	/** Title as written on setlist.fm. */
	name: string;
	/** Normalised title from `songKey(name)`; the identity of the song in every statistic. */
	key: string;
	/** Free-text note from setlist.fm (e.g. "acoustic", "with guest"). */
	info?: string;
	/** Played from tape (intros, outros): excluded from all statistics. */
	tape: boolean;
	/** Original artist when it is a cover. */
	coverOf?: { mbid: string; name: string };
	/** 0 for the main set, 1.. for encores. */
	encore: number;
}

/** One show of one artist, as documented on setlist.fm. */
export interface Setlist {
	/** setlist.fm setlist id. */
	id: string;
	/** ISO date `YYYY-MM-DD`. */
	date: string;
	/** The setlist page on setlist.fm (attribution link). */
	url: string;
	artist: Artist;
	venue: Venue;
	/** Tour name when setlist.fm has one. */
	tour?: string;
	/** Flattened, in performed order, tape songs kept but flagged. */
	songs: PerformedSong[];
}

/** One page of a paged upstream list (setlist.fm pages are 1-based). */
export interface Page<T> {
	items: T[];
	/** 1-based page number. */
	page: number;
	itemsPerPage: number;
	/** Total number of items across all pages. */
	total: number;
}

/** One song on a studio release. */
export interface CatalogTrack {
	title: string;
	/** `songKey(title)`. */
	key: string;
	/** 1-based position on the release (counted across all discs). */
	position: number;
}

/** A studio album or EP, as one edition (the earliest official release of its release group). */
export interface CatalogAlbum {
	/** MusicBrainz release-group id. */
	mbid: string;
	title: string;
	type: 'album' | 'ep';
	/** Year of the release group's first release. */
	year?: number;
	/** Tracks in release order; songs already on an earlier album are removed. */
	tracks: CatalogTrack[];
}

/** Studio albums and EPs, one edition each, songs deduplicated by key (albums before EPs, earliest first); releases left empty are dropped. */
export interface Catalog {
	artistMbid: string;
	/** Sorted by first release date (oldest first), then title. */
	albums: CatalogAlbum[];
	/** ISO timestamp of when the catalog was built from MusicBrainz. */
	builtAt: string;
}

/** Machine-readable error codes returned by the worker. */
export type ApiErrorCode =
	| 'bad_request'
	| 'forbidden'
	| 'not_found'
	| 'rate_limited'
	| 'upstream_error'
	| 'not_implemented'
	| 'internal_error';

/** JSON body of every worker error response. */
export interface ApiErrorBody {
	error: { code: ApiErrorCode; message: string };
}

/** Common part of every statistic result: how many valid shows the statistic used. */
export interface WithSampleSize {
	/** Number of valid setlists the statistic was computed on. */
	sampleSize: number;
}
