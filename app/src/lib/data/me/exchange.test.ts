import { describe, expect, it } from 'vitest';
import { buildExportFile, exportFileName, isSetlist, parseExportFile } from './exchange.ts';
import { makeSetlist } from './testing.ts';

const a = makeSetlist('a1', '2024-05-01', ['Farol', '~Intro']);

describe('export file', () => {
	it('round-trips through JSON', () => {
		const file = buildExportFile([a], new Date('2026-12-14T10:00:00Z'));
		expect(file).toMatchObject({ format: 'front-row/attended', version: 2, hiddenArtists: [] });
		expect(parseExportFile(JSON.stringify(file))).toEqual({
			ok: true,
			setlists: [a],
			hiddenArtists: []
		});
	});

	it('carries the hidden artists', () => {
		const hidden = [{ mbid: 'n1', name: 'Neblina' }];
		const file = buildExportFile([a], new Date('2026-12-14T10:00:00Z'), hidden);
		expect(parseExportFile(JSON.stringify(file))).toMatchObject({
			ok: true,
			hiddenArtists: hidden
		});
	});

	it('still imports a version 1 file (no hidden artists)', () => {
		const v1 = { format: 'front-row/attended', version: 1, exportedAt: 'x', setlists: [a] };
		expect(parseExportFile(JSON.stringify(v1))).toEqual({
			ok: true,
			setlists: [a],
			hiddenArtists: []
		});
	});

	it('drops malformed hidden artists instead of rejecting the file', () => {
		const file = {
			...buildExportFile([a]),
			hiddenArtists: [
				{ mbid: 'n1', name: 'Neblina' },
				{ mbid: 3 },
				'x',
				{ mbid: 'n1', name: 'Dup' }
			]
		};
		expect(parseExportFile(JSON.stringify(file))).toMatchObject({
			hiddenArtists: [{ mbid: 'n1', name: 'Neblina' }]
		});
	});

	it('names the file after the day', () => {
		expect(exportFileName(new Date('2026-12-14T10:00:00Z'))).toBe(
			'front-row-shows-2026-12-14.json'
		);
	});

	it.each([
		['not JSON', '{oops', 'not_json'],
		['another JSON file', '{"hello":1}', 'not_front_row'],
		['an array', '[]', 'not_front_row'],
		[
			'a newer version',
			'{"format":"front-row/attended","version":3,"setlists":[]}',
			'newer_version'
		],
		['a missing version', '{"format":"front-row/attended","setlists":[]}', 'newer_version']
	])('rejects %s', (_, text, code) => {
		expect(parseExportFile(text)).toMatchObject({ ok: false, code });
	});

	it('points at the first broken setlist', () => {
		const broken = { ...a, date: '01-05-2024' };
		const text = JSON.stringify({ ...buildExportFile([a]), setlists: [a, broken] });
		expect(parseExportFile(text)).toEqual({ ok: false, code: 'bad_setlist', index: 2 });
	});
});

describe('isSetlist', () => {
	it('accepts a domain setlist', () => {
		expect(isSetlist(a)).toBe(true);
	});

	it.each([
		['no id', { ...a, id: '' }],
		['no artist', { ...a, artist: undefined }],
		['bad coordinates', { ...a, venue: { ...a.venue, city: { ...a.venue.city, lat: 'x' } } }],
		['bad song', { ...a, songs: [{ name: 'x' }] }],
		['numeric tour', { ...a, tour: 3 }]
	])('rejects a setlist with %s', (_, value) => {
		expect(isSetlist(value)).toBe(false);
	});
});
