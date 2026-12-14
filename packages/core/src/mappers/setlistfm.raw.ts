/**
 * Raw JSON shapes of the setlist.fm REST API 1.0 (`Accept: application/json`).
 * Docs: https://api.setlist.fm/docs/1.0/index.html. Only the fields Front Row reads are required.
 */

/** setlist.fm `artist` object. */
export interface RawSetlistFmArtist {
	mbid: string;
	/** Ticketmaster id (deprecated upstream). */
	tmid?: number;
	name: string;
	sortName: string;
	disambiguation?: string;
	url?: string;
}

/** setlist.fm `coords` object. */
export interface RawSetlistFmCoords {
	lat?: number;
	long?: number;
}

/** setlist.fm `country` object. */
export interface RawSetlistFmCountry {
	code: string;
	name: string;
}

/** setlist.fm `city` object (ids are GeoNames ids). */
export interface RawSetlistFmCity {
	id: string;
	name: string;
	state?: string;
	stateCode?: string;
	coords?: RawSetlistFmCoords;
	country: RawSetlistFmCountry;
}

/** setlist.fm `venue` object. */
export interface RawSetlistFmVenue {
	id: string;
	name: string;
	city?: RawSetlistFmCity;
	url?: string;
}

/** setlist.fm `song` object. */
export interface RawSetlistFmSong {
	/** May be an empty string for an unknown song. */
	name: string;
	info?: string;
	/** Present and true when the song was played from tape. */
	tape?: boolean;
	/** Original artist when the song is a cover. */
	cover?: RawSetlistFmArtist;
	/** Guest artist. */
	with?: RawSetlistFmArtist;
}

/** setlist.fm `set` object. Main sets have no `encore`; encores are numbered from 1. */
export interface RawSetlistFmSet {
	name?: string;
	encore?: number;
	song?: RawSetlistFmSong[];
}

/** setlist.fm `tour` object. */
export interface RawSetlistFmTour {
	name: string;
}

/** setlist.fm `setlist` object. */
export interface RawSetlistFmSetlist {
	id: string;
	versionId?: string;
	/** Date as `dd-MM-yyyy`. */
	eventDate: string;
	/** Timestamp as `yyyy-MM-dd'T'HH:mm:ss.SSSZZZZZ`. */
	lastUpdated?: string;
	artist: RawSetlistFmArtist;
	venue: RawSetlistFmVenue;
	tour?: RawSetlistFmTour;
	/** Empty `set` array for shows nobody has documented yet. */
	sets?: { set?: RawSetlistFmSet[] };
	info?: string;
	url: string;
}

/** Fields shared by every paged setlist.fm result. */
export interface RawSetlistFmPaging {
	type?: string;
	/** Items per page (20 for setlists, 30 for artist searches). */
	itemsPerPage: number;
	/** 1-based page number. */
	page: number;
	/** Total number of items across all pages. */
	total: number;
}

/** `GET /artist/{mbid}/setlists`, `GET /user/{userId}/attended`, `GET /search/setlists`. */
export interface RawSetlistFmSetlists extends RawSetlistFmPaging {
	setlist?: RawSetlistFmSetlist[];
}

/** `GET /search/artists`. */
export interface RawSetlistFmArtists extends RawSetlistFmPaging {
	artist?: RawSetlistFmArtist[];
}

/** Body of a setlist.fm error response (e.g. 404 "not found"). */
export interface RawSetlistFmError {
	code: number;
	status: string;
	message: string;
	timestamp?: string;
}
