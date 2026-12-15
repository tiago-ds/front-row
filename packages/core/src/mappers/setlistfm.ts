import { songKey } from '../normalize';
import type { Artist, City, Page, PerformedSong, Setlist, Venue } from '../types';
import type {
	RawSetlistFmArtist,
	RawSetlistFmArtists,
	RawSetlistFmCity,
	RawSetlistFmSetlist,
	RawSetlistFmSetlists,
	RawSetlistFmVenue
} from './setlistfm.raw';

/** Converts setlist.fm's `dd-MM-yyyy` into an ISO `YYYY-MM-DD` date. */
export function parseSetlistFmDate(eventDate: string): string {
	const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(eventDate.trim());
	if (!match) throw new Error(`Invalid setlist.fm date: "${eventDate}"`);
	const [, dd, mm, yyyy] = match;
	return `${yyyy}-${mm}-${dd}`;
}

const nonEmpty = (value: string | undefined): string | undefined =>
	value === undefined || value.trim() === '' ? undefined : value;

/** Maps a setlist.fm artist to the domain `Artist`. */
export function mapSetlistFmArtist(raw: RawSetlistFmArtist): Artist {
	const artist: Artist = { mbid: raw.mbid, name: raw.name, sortName: raw.sortName || raw.name };
	const disambiguation = nonEmpty(raw.disambiguation);
	if (disambiguation) artist.disambiguation = disambiguation;
	if (raw.url) artist.url = raw.url;
	return artist;
}

function mapCity(raw: RawSetlistFmCity | undefined): City {
	if (!raw) return { name: '', countryCode: '', countryName: '' };
	const city: City = {
		name: raw.name,
		countryCode: raw.country.code,
		countryName: raw.country.name
	};
	const state = nonEmpty(raw.state);
	if (state) city.state = state;
	// setlist.fm sends 0/0 or omits coords for unknown places.
	const { lat, long } = raw.coords ?? {};
	if (typeof lat === 'number' && typeof long === 'number' && !(lat === 0 && long === 0)) {
		city.lat = lat;
		city.lng = long;
	}
	return city;
}

function mapVenue(raw: RawSetlistFmVenue): Venue {
	return { id: raw.id, name: raw.name, city: mapCity(raw.city) };
}

/**
 * Splits a setlist.fm entry into the songs it stands for. Medleys are written as one entry with
 * the songs joined by a spaced slash ("Morph / The Hype"); each song then counts on its own.
 * Only a slash with spaces around it splits, so names like "AC/DC" or "24/7" stay whole.
 */
export const splitMedley = (name: string): string[] =>
	name
		.split(/\s+\/\s+/)
		.map((part) => part.trim())
		.filter((part) => part !== '');

/**
 * Maps a setlist.fm setlist to the domain `Setlist`, flattening sets and encores in order.
 * Medley entries become one `PerformedSong` per song (see `splitMedley`), each keeping the
 * entry's tape flag, info, cover and encore.
 */
export function mapSetlistFmSetlist(raw: RawSetlistFmSetlist): Setlist {
	const songs: PerformedSong[] = [];
	for (const set of raw.sets?.set ?? []) {
		const encore = set.encore ?? 0;
		for (const song of set.song ?? []) {
			// Unknown songs have an empty name and cannot be compared with anything.
			if (!song.name || song.name.trim() === '') continue;
			const info = nonEmpty(song.info);
			for (const name of splitMedley(song.name)) {
				const performed: PerformedSong = {
					name,
					key: songKey(name),
					tape: song.tape === true,
					encore
				};
				if (info) performed.info = info;
				if (song.cover) performed.coverOf = { mbid: song.cover.mbid, name: song.cover.name };
				songs.push(performed);
			}
		}
	}

	const setlist: Setlist = {
		id: raw.id,
		date: parseSetlistFmDate(raw.eventDate),
		url: raw.url,
		artist: mapSetlistFmArtist(raw.artist),
		venue: mapVenue(raw.venue),
		songs
	};
	const tour = nonEmpty(raw.tour?.name);
	if (tour) setlist.tour = tour;
	return setlist;
}

/** Maps a page of setlists (artist setlists, user attended, setlist search) to `Page<Setlist>`. */
export function mapSetlistFmSetlistsPage(raw: RawSetlistFmSetlists): Page<Setlist> {
	return {
		items: (raw.setlist ?? []).map(mapSetlistFmSetlist),
		page: raw.page,
		itemsPerPage: raw.itemsPerPage,
		total: raw.total
	};
}

/** Maps a page of artist search results to `Page<Artist>`. */
export function mapSetlistFmArtistsPage(raw: RawSetlistFmArtists): Page<Artist> {
	return {
		items: (raw.artist ?? []).map(mapSetlistFmArtist),
		page: raw.page,
		itemsPerPage: raw.itemsPerPage,
		total: raw.total
	};
}
