import { describe, expect, it } from 'vitest';
import {
	FIXTURE_IDS,
	MARE_ALTA,
	artistSetlists,
	attendedSetlists,
	rawArtist,
	rawArtistSearch,
	rawSetlistPages
} from '../../test/fixtures';
import { isValidSetlist } from '../setlist';
import {
	mapSetlistFmArtist,
	mapSetlistFmArtistsPage,
	mapSetlistFmSetlist,
	mapSetlistFmSetlistsPage,
	parseSetlistFmDate
} from './setlistfm';
import type { RawSetlistFmSetlist } from './setlistfm.raw';

const rawSetlist = (overrides: Partial<RawSetlistFmSetlist> = {}): RawSetlistFmSetlist => ({
	id: '63de4613',
	versionId: '7be1aaa0',
	eventDate: '23-08-2024',
	artist: { mbid: MARE_ALTA, name: 'Maré Alta', sortName: 'Maré Alta', disambiguation: '' },
	venue: {
		id: '6bd6ca6e',
		name: 'Circo Voador',
		city: {
			id: '3451190',
			name: 'Rio de Janeiro',
			state: 'Rio de Janeiro',
			stateCode: '21',
			coords: { lat: -22.9064, long: -43.1822 },
			country: { code: 'BR', name: 'Brazil' }
		}
	},
	tour: { name: 'Farol Tour' },
	sets: {
		set: [
			{
				song: [
					{ name: 'Intro', tape: true },
					{ name: 'Farol' },
					{ name: '' },
					{ name: 'Neon', info: 'acoustic' },
					{
						name: 'Balanço do Mar',
						cover: {
							mbid: 'c0ffee00-0000-4000-8000-000000000000',
							name: 'Tropicália Express',
							sortName: 'Tropicália Express'
						}
					}
				]
			},
			{ encore: 1, song: [{ name: 'Até o Fim' }] },
			{ encore: 2, song: [{ name: 'Ressaca (Ao Vivo)' }] }
		]
	},
	url: 'https://www.setlist.fm/setlist/mare-alta/2024/circo-voador-rio-de-janeiro-brazil-63de4613.html',
	...overrides
});

describe('parseSetlistFmDate', () => {
	it('converts dd-MM-yyyy to ISO', () => {
		expect(parseSetlistFmDate('23-08-2024')).toBe('2024-08-23');
		expect(parseSetlistFmDate('01-01-1999')).toBe('1999-01-01');
	});
	it('rejects other formats', () => {
		expect(() => parseSetlistFmDate('2024-08-23')).toThrow();
	});
});

describe('mapSetlistFmSetlist', () => {
	const setlist = mapSetlistFmSetlist(rawSetlist());

	it('maps identity, date, tour and venue', () => {
		expect(setlist).toMatchObject({
			id: '63de4613',
			date: '2024-08-23',
			tour: 'Farol Tour',
			artist: { mbid: MARE_ALTA, name: 'Maré Alta' },
			venue: {
				id: '6bd6ca6e',
				name: 'Circo Voador',
				city: {
					name: 'Rio de Janeiro',
					state: 'Rio de Janeiro',
					countryCode: 'BR',
					countryName: 'Brazil',
					lat: -22.9064,
					lng: -43.1822
				}
			}
		});
		expect(setlist.artist).not.toHaveProperty('disambiguation');
	});

	it('flattens sets in order, numbers encores, flags tape, keeps covers and drops unnamed songs', () => {
		expect(setlist.songs).toEqual([
			{ name: 'Intro', key: 'intro', tape: true, encore: 0 },
			{ name: 'Farol', key: 'farol', tape: false, encore: 0 },
			{ name: 'Neon', key: 'neon', tape: false, encore: 0, info: 'acoustic' },
			{
				name: 'Balanço do Mar',
				key: 'balanco do mar',
				tape: false,
				encore: 0,
				coverOf: { mbid: 'c0ffee00-0000-4000-8000-000000000000', name: 'Tropicália Express' }
			},
			{ name: 'Até o Fim', key: 'ate o fim', tape: false, encore: 1 },
			{ name: 'Ressaca (Ao Vivo)', key: 'ressaca', tape: false, encore: 2 }
		]);
	});

	it('handles undocumented shows, missing tour and missing coordinates', () => {
		const empty = mapSetlistFmSetlist(
			rawSetlist({
				sets: { set: [] },
				tour: undefined,
				venue: {
					id: 'x',
					name: 'Praça',
					city: { id: '1', name: 'Paraty', country: { code: 'BR', name: 'Brazil' } }
				}
			})
		);
		expect(empty.songs).toEqual([]);
		expect(empty).not.toHaveProperty('tour');
		expect(empty.venue.city).toEqual({ name: 'Paraty', countryCode: 'BR', countryName: 'Brazil' });
		expect(isValidSetlist(empty)).toBe(false);
	});

	it('splits medleys into their songs, in order', () => {
		const s = mapSetlistFmSetlist(
			rawSetlist({
				sets: {
					set: [
						{
							song: [
								{ name: 'Jumpsuit / City Walls', info: 'Medley' },
								{ name: 'AC/DC Tribute' },
								{ name: 'Morph /  The Hype / ', tape: false }
							]
						},
						{ encore: 1, song: [{ name: 'Trees' }] }
					]
				}
			})
		);
		expect(s.songs.map((song) => [song.name, song.key, song.encore, song.info])).toEqual([
			['Jumpsuit', 'jumpsuit', 0, 'Medley'],
			['City Walls', 'city walls', 0, 'Medley'],
			['AC/DC Tribute', 'ac dc tribute', 0, undefined],
			['Morph', 'morph', 0, undefined],
			['The Hype', 'the hype', 0, undefined],
			['Trees', 'trees', 1, undefined]
		]);
	});

	it('treats 0/0 coordinates as unknown', () => {
		const s = rawSetlist();
		s.venue.city!.coords = { lat: 0, long: 0 };
		expect(mapSetlistFmSetlist(s).venue.city).not.toHaveProperty('lat');
	});
});

describe('mapSetlistFmArtist', () => {
	it('maps the fixture artist', () => {
		expect(mapSetlistFmArtist(rawArtist(MARE_ALTA))).toEqual({
			mbid: MARE_ALTA,
			name: 'Maré Alta',
			sortName: 'Maré Alta',
			disambiguation: 'Brazilian indie band from Niterói',
			url: 'https://www.setlist.fm/setlists/mare-alta-3f8a2c1e.html'
		});
	});
});

describe('page mappers on fixtures', () => {
	it('keeps setlist.fm paging fields', () => {
		const pages = rawSetlistPages(MARE_ALTA).map(mapSetlistFmSetlistsPage);
		expect(pages.map((p) => [p.page, p.itemsPerPage, p.total, p.items.length])).toEqual([
			[1, 20, 63, 20],
			[2, 20, 63, 20],
			[3, 20, 63, 20],
			[4, 20, 63, 3]
		]);
	});

	it('maps every Maré Alta setlist, newest first', () => {
		const all = artistSetlists();
		expect(all).toHaveLength(63);
		const dates = all.map((s) => s.date);
		expect(dates).toEqual([...dates].sort().reverse());
		expect(all.every((s) => /^\d{4}-\d{2}-\d{2}$/.test(s.date))).toBe(true);
		expect(all.filter((s) => !isValidSetlist(s))).toHaveLength(3);
		expect(new Set(all.map((s) => s.tour).filter(Boolean))).toEqual(
			new Set(['Água Viva Tour', 'Cidade Submersa Tour', 'Farol Tour'])
		);
		expect(all.some((s) => s.songs.some((song) => song.tape))).toBe(true);
		expect(all.some((s) => s.songs.some((song) => song.coverOf))).toBe(true);
		expect(all.some((s) => s.songs.some((song) => song.encore === 2))).toBe(true);
	});

	it('normalises fan spellings to the same key', () => {
		const keys = new Set(artistSetlists().flatMap((s) => s.songs.map((song) => song.key)));
		expect(keys.has('agua viva')).toBe(true);
		expect(keys.has('volta pra casa')).toBe(true);
		const names = new Set(artistSetlists().flatMap((s) => s.songs.map((song) => song.name)));
		expect(names.has('Agua Viva')).toBe(true);
		expect(names.has('Volta Pra Casa')).toBe(true);
	});

	it('maps the attended list across artists', () => {
		const attended = attendedSetlists('demo-fan');
		expect(attended.length).toBeGreaterThanOrEqual(12);
		expect(new Set(attended.map((s) => s.artist.mbid))).toEqual(
			new Set([FIXTURE_IDS.mareAlta, FIXTURE_IDS.neblinaNorte, FIXTURE_IDS.osVentiladores])
		);
	});

	it('maps artist search results', () => {
		const page = mapSetlistFmArtistsPage(rawArtistSearch('mare-alta'));
		expect(page).toMatchObject({ page: 1, itemsPerPage: 30, total: 2 });
		expect(page.items.map((a) => a.name)).toEqual(['Maré Alta', 'Maré Alta Cover Band']);
	});

	it('maps pages without items', () => {
		expect(mapSetlistFmSetlistsPage({ itemsPerPage: 20, page: 1, total: 0 }).items).toEqual([]);
		expect(mapSetlistFmArtistsPage({ itemsPerPage: 30, page: 1, total: 0 }).items).toEqual([]);
	});
});
