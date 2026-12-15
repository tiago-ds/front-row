import 'fake-indexeddb/auto';
import { createStore, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it } from 'vitest';
import { hiddenArtistRows, hiddenShowCount, visibleSetlists } from './hidden.ts';
import {
	HIDDEN_KEY,
	addAttended,
	clearAttended,
	loadAttended,
	loadHidden,
	migrateHidden,
	updateHidden
} from './storage.ts';
import { MARE, NEBLINA, makeSetlist } from './testing.ts';

const a = makeSetlist('a1', '2024-05-01', ['Farol']);
const b = makeSetlist('b2', '2025-06-01', ['Névoa'], { artist: NEBLINA });
const c = makeSetlist('c3', '2025-07-01', ['Corais'], { artist: NEBLINA });
const neblina = { mbid: NEBLINA, name: 'Neblina' };

describe('hidden artist filtering', () => {
	it('keeps the shows of artists that are not hidden, in order', () => {
		expect(visibleSetlists([a, b, c], new Set())).toEqual([a, b, c]);
		expect(visibleSetlists([a, b, c], new Set([NEBLINA]))).toEqual([a]);
		expect(visibleSetlists([a, b, c], new Set([NEBLINA, MARE]))).toEqual([]);
	});

	it('counts the shows a hidden artist leaves out', () => {
		expect(hiddenShowCount([a, b, c], new Set([NEBLINA]))).toBe(2);
		expect(hiddenShowCount([a], new Set([NEBLINA]))).toBe(0);
	});

	it('lists hidden artists by name with their saved shows (0 when none are saved)', () => {
		const rows = hiddenArtistRows(
			[neblina, { mbid: 'x', name: 'Ana' }, { mbid: MARE, name: 'Maré Alta' }],
			[a, b, c]
		);
		expect(rows).toEqual([
			{ mbid: 'x', name: 'Ana', shows: 0 },
			{ mbid: MARE, name: 'Maré Alta', shows: 1 },
			{ mbid: NEBLINA, name: 'Neblina', shows: 2 }
		]);
	});
});

describe('hidden artist storage', () => {
	const store = createStore('front-row-test-hidden', 'keyval');
	beforeEach(() => clearAttended(store));

	it('starts with nothing hidden', async () => {
		expect(await loadHidden(store)).toEqual([]);
	});

	it('hides and shows again without touching the attended shows', async () => {
		await addAttended([a, b], store);
		await updateHidden({ hide: [neblina] }, store);
		await updateHidden({ hide: [{ ...neblina, name: 'Renamed' }] }, store);
		expect(await loadHidden(store)).toEqual([neblina]);
		expect((await loadAttended(store)).map((s) => s.id)).toEqual(['a1', 'b2']);
		await updateHidden({ show: [NEBLINA] }, store);
		expect(await loadHidden(store)).toEqual([]);
	});

	it('keeps hidden artists across a re-import of their shows', async () => {
		await updateHidden({ hide: [neblina] }, store);
		await addAttended([b, c], store);
		expect(await loadHidden(store)).toEqual([neblina]);
	});

	it('is cleared with the list', async () => {
		await updateHidden({ hide: [neblina] }, store);
		await clearAttended(store);
		expect(await get(HIDDEN_KEY, store)).toBeUndefined();
	});

	it('reads unknown or corrupt records as nothing hidden', async () => {
		expect(migrateHidden(undefined)).toEqual([]);
		expect(migrateHidden({ version: 99, artists: [neblina] })).toEqual([]);
		expect(migrateHidden({ version: 1, artists: [neblina, { mbid: '' }, 4] })).toEqual([neblina]);
		await set(HIDDEN_KEY, 'garbage', store);
		expect(await loadHidden(store)).toEqual([]);
	});
});
