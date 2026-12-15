/**
 * IndexedDB persistence of the I Was There list (SPEC.md "App", I Was There storage): the ids of
 * the attended setlists, a cached copy of each setlist, and the artists hidden from the summary,
 * under `front-row:v1:*` keys.
 * Plain async functions over `idb-keyval`; the reactive layer lives in `attended.svelte.ts`.
 */
import type { Artist, Setlist } from '@front-row/core';
import { delMany, get, getMany, keys, set, setMany, type UseStore } from 'idb-keyval';

/** Version of the stored format; bump it and extend `migrateRecord` when the shape changes. */
export const STORAGE_VERSION = 1;

/** Prefix of every key Front Row writes. */
export const KEY_PREFIX = 'front-row:v1:';

/** Key of the attended list record. */
export const ATTENDED_KEY = `${KEY_PREFIX}attended`;

/** Key of the hidden artists record. */
export const HIDDEN_KEY = `${KEY_PREFIX}hidden`;

/** Key of one cached setlist. */
export const setlistKey = (id: string): string => `${KEY_PREFIX}setlist:${id}`;

/** The stored attended list: setlist ids in the order they were added. */
export interface AttendedRecord {
	version: typeof STORAGE_VERSION;
	ids: string[];
	/** ISO timestamp of the last change. */
	updatedAt: string;
}

const emptyRecord = (): AttendedRecord => ({
	version: STORAGE_VERSION,
	ids: [],
	updatedAt: new Date(0).toISOString()
});

/**
 * Turns whatever is stored under `ATTENDED_KEY` into the current record format. Unknown or
 * corrupt values become an empty list rather than breaking the page; a bare array of ids (the
 * shape of an early prototype) is accepted as version 0.
 */
export function migrateRecord(raw: unknown): AttendedRecord {
	if (Array.isArray(raw))
		return { ...emptyRecord(), ids: uniqueStrings(raw), updatedAt: new Date().toISOString() };
	if (!raw || typeof raw !== 'object') return emptyRecord();
	const record = raw as Partial<AttendedRecord>;
	if (record.version === STORAGE_VERSION && Array.isArray(record.ids))
		return {
			version: STORAGE_VERSION,
			ids: uniqueStrings(record.ids),
			updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : emptyRecord().updatedAt
		};
	return emptyRecord();
}

function uniqueStrings(values: unknown[]): string[] {
	return [...new Set(values.filter((v): v is string => typeof v === 'string' && v.length > 0))];
}

/** Reads the attended list and the cached setlists; ids without a cached setlist are dropped. */
export async function loadAttended(store?: UseStore): Promise<Setlist[]> {
	const record = migrateRecord(await get(ATTENDED_KEY, store));
	if (record.ids.length === 0) return [];
	const cached = await getMany<Setlist | undefined>(record.ids.map(setlistKey), store);
	return cached.filter((s): s is Setlist => !!s && typeof s === 'object');
}

/**
 * Adds setlists to the list (ids already there keep their place, their cached copy is refreshed).
 * Returns how many were new.
 */
export async function addAttended(setlists: readonly Setlist[], store?: UseStore): Promise<number> {
	if (setlists.length === 0) return 0;
	const record = migrateRecord(await get(ATTENDED_KEY, store));
	const known = new Set(record.ids);
	const fresh = [...new Map(setlists.map((s) => [s.id, s])).values()];
	const added = fresh.filter((s) => !known.has(s.id)).map((s) => s.id);
	await setMany(
		fresh.map((s) => [setlistKey(s.id), s]),
		store
	);
	await writeRecord([...record.ids, ...added], store);
	return added.length;
}

/** Removes setlists from the list and from the cache. */
export async function removeAttended(ids: readonly string[], store?: UseStore): Promise<void> {
	const drop = new Set(ids);
	const record = migrateRecord(await get(ATTENDED_KEY, store));
	await writeRecord(
		record.ids.filter((id) => !drop.has(id)),
		store
	);
	await delMany(ids.map(setlistKey), store);
}

/** Deletes everything Front Row stored (every `front-row:v1:*` key). */
export async function clearAttended(store?: UseStore): Promise<void> {
	const all = await keys(store);
	await delMany(
		all.filter((k) => typeof k === 'string' && k.startsWith(KEY_PREFIX)),
		store
	);
}

async function writeRecord(ids: string[], store?: UseStore): Promise<void> {
	const record: AttendedRecord = {
		version: STORAGE_VERSION,
		ids,
		updatedAt: new Date().toISOString()
	};
	await set(ATTENDED_KEY, record, store);
}

/** An artist hidden from the I Was There summary (the name, to list it even without shows). */
export type HiddenArtist = Pick<Artist, 'mbid' | 'name'>;

/** The stored hidden artists, in the order they were hidden. */
export interface HiddenRecord {
	version: typeof STORAGE_VERSION;
	artists: HiddenArtist[];
	updatedAt: string;
}

/** Valid hidden artists of an unknown value, first entry of each mbid kept. */
export function cleanHiddenArtists(values: unknown): HiddenArtist[] {
	if (!Array.isArray(values)) return [];
	const byMbid = new Map<string, HiddenArtist>();
	for (const value of values)
		if (
			value &&
			typeof value === 'object' &&
			typeof (value as HiddenArtist).mbid === 'string' &&
			(value as HiddenArtist).mbid !== '' &&
			typeof (value as HiddenArtist).name === 'string' &&
			!byMbid.has((value as HiddenArtist).mbid)
		)
			byMbid.set((value as HiddenArtist).mbid, {
				mbid: (value as HiddenArtist).mbid,
				name: (value as HiddenArtist).name
			});
	return [...byMbid.values()];
}

/** Turns whatever is stored under `HIDDEN_KEY` into hidden artists (nothing stored: none). */
export function migrateHidden(raw: unknown): HiddenArtist[] {
	if (!raw || typeof raw !== 'object') return [];
	const record = raw as Partial<HiddenRecord>;
	return record.version === STORAGE_VERSION ? cleanHiddenArtists(record.artists) : [];
}

/** Reads the hidden artists. */
export async function loadHidden(store?: UseStore): Promise<HiddenArtist[]> {
	return migrateHidden(await get(HIDDEN_KEY, store));
}

/**
 * Hides artists (already hidden ones keep their place) and shows others again, in one write.
 * The attended shows are not touched.
 */
export async function updateHidden(
	{ hide = [], show = [] }: { hide?: readonly HiddenArtist[]; show?: readonly string[] },
	store?: UseStore
): Promise<void> {
	const unhide = new Set(show);
	const current = await loadHidden(store);
	const artists = cleanHiddenArtists([...current, ...hide]).filter((a) => !unhide.has(a.mbid));
	const record: HiddenRecord = {
		version: STORAGE_VERSION,
		artists,
		updatedAt: new Date().toISOString()
	};
	await set(HIDDEN_KEY, record, store);
}
