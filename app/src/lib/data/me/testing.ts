/** Hand-made setlists for the I Was There unit tests (not used by the app). */
import { songKey, type Setlist } from '@front-row/core';

/** Artist ids used by the tests. */
export const MARE = '3f8a2c1e-5b7d-4e9a-8c6f-2d1b0a9e7c54';
export const NEBLINA = '7c2e9b40-1d3f-4a8e-9b6c-5e0f1a2d3c4b';

/** A setlist with sensible defaults; `songs` are titles (prefix `~` for a tape song). */
export function makeSetlist(
	id: string,
	date: string,
	songs: string[],
	{
		artist = MARE,
		tour,
		city = 'Rio de Janeiro'
	}: { artist?: string; tour?: string; city?: string } = {}
): Setlist {
	return {
		id,
		date,
		url: `https://www.setlist.fm/setlist/${id}.html`,
		artist: { mbid: artist, name: artist === MARE ? 'Maré Alta' : 'Neblina', sortName: 'x' },
		venue: {
			id: `v-${city}`,
			name: 'Circo Voador',
			city: { name: city, countryCode: 'BR', countryName: 'Brazil', lat: -22.9, lng: -43.2 }
		},
		tour,
		songs: songs.map((title) => ({
			name: title.replace(/^~/, ''),
			key: songKey(title.replace(/^~/, '')),
			tape: title.startsWith('~'),
			encore: 0
		}))
	};
}
