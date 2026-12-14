import 'fake-indexeddb/auto';
import { createStore, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it } from 'vitest';
import {
	ATTENDED_KEY,
	addAttended,
	clearAttended,
	loadAttended,
	migrateRecord,
	removeAttended,
	setlistKey
} from './storage.ts';
import { makeSetlist } from './testing.ts';

const store = createStore('front-row-test', 'keyval');
const a = makeSetlist('a1', '2024-05-01', ['Farol']);
const b = makeSetlist('b2', '2025-06-01', ['Corais']);

beforeEach(async () => {
	await clearAttended(store);
	await set('other-app:key', 1, store);
});

describe('I Was There storage', () => {
	it('starts empty', async () => {
		expect(await loadAttended(store)).toEqual([]);
	});

	it('adds setlists under front-row:v1 keys, without duplicates', async () => {
		expect(await addAttended([a, b, a], store)).toBe(2);
		expect(await addAttended([b], store)).toBe(0);
		expect((await loadAttended(store)).map((s) => s.id)).toEqual(['a1', 'b2']);
		expect(await get(setlistKey('a1'), store)).toEqual(a);
		expect(await get(ATTENDED_KEY, store)).toMatchObject({ version: 1, ids: ['a1', 'b2'] });
	});

	it('refreshes the cached copy of a known setlist', async () => {
		await addAttended([a], store);
		const updated = { ...a, tour: 'Farol Tour' };
		await addAttended([updated], store);
		expect(await loadAttended(store)).toEqual([updated]);
	});

	it('removes one show and its cached setlist', async () => {
		await addAttended([a, b], store);
		await removeAttended(['a1'], store);
		expect((await loadAttended(store)).map((s) => s.id)).toEqual(['b2']);
		expect(await get(setlistKey('a1'), store)).toBeUndefined();
	});

	it('clears only Front Row keys', async () => {
		await addAttended([a, b], store);
		await clearAttended(store);
		expect(await loadAttended(store)).toEqual([]);
		expect(await get('other-app:key', store)).toBe(1);
	});

	it('skips ids whose setlist is missing from the cache', async () => {
		await addAttended([a], store);
		await set(ATTENDED_KEY, { version: 1, ids: ['a1', 'ghost'], updatedAt: '' }, store);
		expect((await loadAttended(store)).map((s) => s.id)).toEqual(['a1']);
	});
});

describe('migrateRecord', () => {
	it('keeps a current record, deduplicating ids', () => {
		expect(migrateRecord({ version: 1, ids: ['x', 'x', 'y'], updatedAt: 't' })).toEqual({
			version: 1,
			ids: ['x', 'y'],
			updatedAt: 't'
		});
	});

	it('upgrades a bare array of ids (version 0)', () => {
		expect(migrateRecord(['x', 3, '', 'y']).ids).toEqual(['x', 'y']);
	});

	it('treats missing, corrupt or unknown versions as empty', () => {
		for (const raw of [undefined, null, 'x', { version: 99, ids: ['x'] }, { version: 1 }])
			expect(migrateRecord(raw).ids).toEqual([]);
	});
});
