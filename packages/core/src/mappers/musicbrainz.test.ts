import { describe, expect, it } from 'vitest';
import { FIXTURE_IDS, MARE_ALTA, artistCatalog, rawReleaseGroups } from '../../test/fixtures';
import {
	buildCatalog,
	filterStudioReleaseGroups,
	pickEarliestOfficialRelease
} from './musicbrainz';
import type { RawMbRelease, RawMbReleaseGroup } from './musicbrainz.raw';

const group = (over: Partial<RawMbReleaseGroup>): RawMbReleaseGroup => ({
	id: 'rg',
	title: 'T',
	'primary-type': 'Album',
	'secondary-types': [],
	'first-release-date': '2020-01-01',
	...over
});

const release = (
	id: string,
	date: string | undefined,
	status: string | null,
	tracks: string[]
): RawMbRelease => ({
	id,
	title: id,
	status,
	...(date ? { date } : {}),
	media: [
		{
			position: 1,
			'track-count': tracks.length,
			tracks: tracks.map((title, i) => ({
				id: `${id}-${i}`,
				number: `${i + 1}`,
				position: i + 1,
				title
			}))
		}
	]
});

describe('filterStudioReleaseGroups', () => {
	it('keeps albums and EPs without secondary types', () => {
		const kept = filterStudioReleaseGroups([
			group({ id: 'a' }),
			group({ id: 'b', 'primary-type': 'EP' }),
			group({ id: 'c', 'secondary-types': ['Live'] }),
			group({ id: 'd', 'secondary-types': ['Compilation'] }),
			group({ id: 'e', 'primary-type': 'Single' }),
			group({ id: 'f', 'primary-type': null })
		]);
		expect(kept.map((g) => g.id)).toEqual(['a', 'b']);
	});

	it('drops the live, compilation and remix groups of the fixture', () => {
		const titles = filterStudioReleaseGroups(rawReleaseGroups(MARE_ALTA)).map((g) => g.title);
		expect(titles).toEqual(['Primeira Onda', 'Água Viva', 'Cidade Submersa', 'Corais', 'Farol']);
	});
});

describe('pickEarliestOfficialRelease', () => {
	it('ignores non-official releases and picks the earliest date', () => {
		const picked = pickEarliestOfficialRelease([
			release('deluxe', '2019-03-22', 'Official', []),
			release('promo', '2018-02-01', 'Promotion', []),
			release('standard', '2018-03', 'Official', []),
			release('undated', undefined, 'Official', [])
		]);
		expect(picked?.id).toBe('standard');
	});

	it('returns undefined without official releases', () => {
		expect(pickEarliestOfficialRelease([release('b', '2000', 'Bootleg', [])])).toBeUndefined();
	});
});

describe('buildCatalog', () => {
	it('numbers tracks across media and lets albums claim songs before EPs', () => {
		const multiDisc: RawMbRelease = {
			id: 'r2',
			title: 'Two',
			status: 'Official',
			date: '2021',
			media: [
				{
					position: 2,
					'track-count': 1,
					tracks: [{ id: 't3', number: '1', position: 1, title: 'Three' }]
				},
				{
					position: 1,
					'track-count': 2,
					tracks: [
						{ id: 't2', number: '2', position: 2, title: 'One (Live)' },
						{ id: 't1', number: '1', position: 1, title: 'Two' }
					]
				}
			]
		};
		const catalog = buildCatalog(
			'artist',
			[
				group({ id: 'g2', title: 'Second', 'first-release-date': '2021' }),
				group({ id: 'g1', title: 'First', 'first-release-date': '2019-05', 'primary-type': 'EP' })
			],
			{ g1: [release('r1', '2019-05-01', 'Official', ['One', 'Only Here'])], g2: [multiDisc] },
			'2026-01-01T00:00:00.000Z'
		);
		expect(catalog).toEqual({
			artistMbid: 'artist',
			builtAt: '2026-01-01T00:00:00.000Z',
			albums: [
				{
					mbid: 'g1',
					title: 'First',
					type: 'ep',
					year: 2019,
					// "One" came out first on the EP, but its album version claims it.
					tracks: [{ title: 'Only Here', key: 'only here', position: 2 }]
				},
				{
					mbid: 'g2',
					title: 'Second',
					type: 'album',
					year: 2021,
					tracks: [
						{ title: 'Two', key: 'two', position: 1 },
						{ title: 'One (Live)', key: 'one', position: 2 },
						{ title: 'Three', key: 'three', position: 3 }
					]
				}
			]
		});
	});

	it('keeps a song on the earliest album and drops releases left without songs', () => {
		const catalog = buildCatalog(
			'artist',
			[
				group({ id: 'a1', title: 'Demo Album', 'first-release-date': '2011' }),
				group({ id: 'a2', title: 'Debut', 'first-release-date': '2012' }),
				group({ id: 'e1', title: 'Single EP', 'first-release-date': '2013', 'primary-type': 'EP' })
			],
			{
				a1: [release('r1', '2011', 'Official', ['Holding On', 'Guns'])],
				a2: [release('r2', '2012', 'Official', ['Holding On', 'Car Radio'])],
				e1: [release('r3', '2013', 'Official', ['Car Radio (Radio Edit)'])]
			},
			'2026-01-01T00:00:00.000Z'
		);
		expect(catalog.albums.map((a) => [a.title, a.tracks.map((t) => t.key)])).toEqual([
			['Demo Album', ['holding on', 'guns']],
			['Debut', ['car radio']]
		]);
	});

	it('builds the Maré Alta catalog from the fixtures', () => {
		const catalog = artistCatalog();
		expect(catalog.artistMbid).toBe(MARE_ALTA);
		expect(catalog.albums.map((a) => [a.title, a.type, a.year])).toEqual([
			['Primeira Onda', 'ep', 2015],
			['Água Viva', 'album', 2016],
			['Cidade Submersa', 'album', 2018],
			['Corais', 'album', 2021],
			['Farol', 'album', 2024]
		]);
		const keys = catalog.albums.flatMap((a) => a.tracks.map((t) => t.key));
		// Deduplicated, between 45 and 50 songs.
		expect(new Set(keys).size).toBe(keys.length);
		expect(keys.length).toBeGreaterThanOrEqual(45);
		expect(keys.length).toBeLessThanOrEqual(50);
		// "Ressaca" came out on the EP first, but Água Viva, an album, claims it.
		const agua = catalog.albums[1]!;
		expect(agua.tracks.map((t) => t.key)).toContain('ressaca');
		expect(catalog.albums[0]!.tracks.map((t) => t.key)).not.toContain('ressaca');
		// Deluxe bonus tracks and the earlier promo release are not used.
		const cidade = catalog.albums[2]!;
		expect(cidade.tracks).toHaveLength(11);
		expect(keys).not.toContain('madrugada');
		expect(keys).not.toContain('submersa pt 2');
		// Compilation-only song is filtered out with its group.
		expect(keys).not.toContain('inedita de coletanea');
	});

	it('builds the catalogs of the other fixture artists', () => {
		expect(artistCatalog(FIXTURE_IDS.neblinaNorte).albums).toHaveLength(2);
		expect(artistCatalog(FIXTURE_IDS.osVentiladores).albums.map((a) => a.type)).toEqual([
			'ep',
			'album'
		]);
	});
});
