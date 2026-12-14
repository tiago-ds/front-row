import { describe, expect, it } from 'vitest';
import { validChronological } from '../src/setlist';
import { artistCatalog, artistSetlists, attendedSetlists } from './fixtures';

/** Guards the patterns the statistics tests rely on, in case the fixtures are regenerated. */
describe('Maré Alta fixtures', () => {
	const shows = validChronological(artistSetlists());
	const played = (key: string) =>
		shows.filter((s) => s.songs.some((x) => !x.tape && x.key === key));
	const indexOf = (id: string) => shows.findIndex((s) => s.id === id);

	it('has 60 valid shows from 2016 to 2026', () => {
		expect(shows).toHaveLength(60);
		expect(shows[0]!.date.slice(0, 4)).toBe('2016');
		expect(shows.at(-1)!.date.slice(0, 4)).toBe('2026');
	});

	it('has a current tour with more than 5 shows', () => {
		expect(shows.filter((s) => s.tour === 'Farol Tour').length).toBeGreaterThan(5);
	});

	it('plays "Itapuã" only in Brazil', () => {
		const countries = new Set(played('itapua').map((s) => s.venue.city.countryCode));
		expect(countries).toEqual(new Set(['BR']));
	});

	it('plays "Canção do Cais" only in Portugal, at most shows there', () => {
		expect(new Set(played('cancao do cais').map((s) => s.venue.city.countryCode))).toEqual(
			new Set(['PT'])
		);
		const portugal = shows.filter((s) => s.venue.city.countryCode === 'PT');
		expect(played('cancao do cais').length / portugal.length).toBeGreaterThanOrEqual(0.3);
	});

	it('brings "Barco de Papel" back after a gap of 25+ shows', () => {
		const ids = played('barco de papel').map((s) => indexOf(s.id));
		const gaps = ids.slice(1).map((v, i) => v - ids[i]!);
		expect(Math.max(...gaps)).toBeGreaterThanOrEqual(25);
	});

	it('debuts "Maré Cheia" in the last 20 shows', () => {
		expect(indexOf(played('mare cheia')[0]!.id)).toBeGreaterThanOrEqual(shows.length - 20);
	});

	it('has catalog songs never played live', () => {
		const keys = new Set(shows.flatMap((s) => s.songs.map((x) => x.key)));
		const never = artistCatalog()
			.albums.flatMap((a) => a.tracks)
			.filter((t) => !keys.has(t.key));
		expect(never.length).toBeGreaterThanOrEqual(3);
	});

	it('has shows with coordinates abroad and one city without', () => {
		const cities = new Map(shows.map((s) => [s.venue.city.name, s.venue.city]));
		for (const name of ['Lisbon', 'Buenos Aires', 'Mexico City'])
			expect(cities.get(name)?.lat).toBeTypeOf('number');
		expect(cities.get('Paraty')?.lat).toBeUndefined();
	});

	it('shares shows between demo-fan and friend-fan', () => {
		const mine = new Set(attendedSetlists('demo-fan').map((s) => s.id));
		expect(
			attendedSetlists('friend-fan').filter((s) => mine.has(s.id)).length
		).toBeGreaterThanOrEqual(2);
	});
});
