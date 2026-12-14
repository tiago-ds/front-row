/**
 * Tiny builders for hand-made setlists in statistics tests. Song keys go through the real
 * `songKey`, so different spellings of one title collapse like they do in production.
 */
import { songKey } from '../src/normalize';
import type { Artist, City, PerformedSong, Setlist } from '../src/types';

/** A performed song; plain strings passed to `show` become main-set songs. */
export function song(
	name: string,
	options: { tape?: boolean; encore?: number; cover?: string } = {}
): PerformedSong {
	return {
		name,
		key: songKey(name),
		tape: options.tape ?? false,
		encore: options.encore ?? 0,
		...(options.cover ? { coverOf: { mbid: `mbid-${options.cover}`, name: options.cover } } : {})
	};
}

/** An encore song (encore 1 unless given). */
export const enc = (name: string, encore = 1): PerformedSong => song(name, { encore });

/** A tape song (intro or outro). */
export const tape = (name: string): PerformedSong => song(name, { tape: true });

/** A test artist. */
export const artist = (mbid = 'artist-a', name = 'Artist A'): Artist => ({
	mbid,
	name,
	sortName: name
});

/** A test city; Rio de Janeiro with coordinates by default. */
export const city = (overrides: Partial<City> = {}): City => ({
	name: 'Rio de Janeiro',
	countryCode: 'BR',
	countryName: 'Brazil',
	lat: -22.9,
	lng: -43.2,
	...overrides
});

/** Optional parts of a built setlist. */
export interface ShowOptions {
	tour?: string;
	artist?: Artist;
	city?: City;
}

/** A setlist with the given songs (strings are main-set songs). */
export function show(
	id: string,
	date: string,
	songs: (string | PerformedSong)[],
	options: ShowOptions = {}
): Setlist {
	const c = options.city ?? city();
	return {
		id,
		date,
		url: `https://example.test/${id}`,
		artist: options.artist ?? artist(),
		venue: { id: `venue-${c.name}`, name: `Venue in ${c.name}`, city: c },
		...(options.tour ? { tour: options.tour } : {}),
		songs: songs.map((s) => (typeof s === 'string' ? song(s) : s))
	};
}

/** `count` shows with the same songs, one day apart from `start` (ids `${prefix}1`, `${prefix}2`…). */
export function shows(
	prefix: string,
	count: number,
	songs: (string | PerformedSong)[],
	options: ShowOptions & { start?: string } = {}
): Setlist[] {
	const start = Date.parse(`${options.start ?? '2020-01-01'}T00:00:00Z`);
	return Array.from({ length: count }, (_, i) =>
		show(
			`${prefix}${i + 1}`,
			new Date(start + i * 86_400_000).toISOString().slice(0, 10),
			songs,
			options
		)
	);
}
