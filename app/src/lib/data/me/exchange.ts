/**
 * The I Was There export file: the attended setlists as JSON, so a visitor can move the list to
 * another browser. The file carries whole setlists because the API has no "one setlist" route.
 * Version 2 adds the artists hidden from the summary (`hiddenArtists`); version 1 files, without
 * it, still import.
 */
import type { PerformedSong, Setlist } from '@front-row/core';
import { cleanHiddenArtists, type HiddenArtist } from './storage.ts';

/** Marker of a Front Row export file. */
export const EXPORT_FORMAT = 'front-row/attended';
/** Version of the export file format. */
export const EXPORT_VERSION = 2;

/** Shape of an export file. */
export interface ExportFile {
	format: typeof EXPORT_FORMAT;
	version: typeof EXPORT_VERSION;
	exportedAt: string;
	setlists: Setlist[];
	/** Artists hidden from the summary (since version 2; absent in version 1 files). */
	hiddenArtists?: HiddenArtist[];
}

/** Why an import file was rejected (each maps to a translated message). */
export type ImportErrorCode = 'not_json' | 'not_front_row' | 'newer_version' | 'bad_setlist';

/** Result of `parseExportFile`. */
export type ParseResult =
	| { ok: true; setlists: Setlist[]; hiddenArtists: HiddenArtist[] }
	| { ok: false; code: ImportErrorCode; /** 1-based entry for `bad_setlist`. */ index?: number };

/** Builds the export file for a list of setlists and the hidden artists. */
export function buildExportFile(
	setlists: readonly Setlist[],
	now = new Date(),
	hiddenArtists: readonly HiddenArtist[] = []
): ExportFile {
	return {
		format: EXPORT_FORMAT,
		version: EXPORT_VERSION,
		exportedAt: now.toISOString(),
		setlists: [...setlists],
		hiddenArtists: [...hiddenArtists]
	};
}

/** File name of an export made on a given day. */
export const exportFileName = (now = new Date()): string =>
	`front-row-shows-${now.toISOString().slice(0, 10)}.json`;

/** Parses and validates the text of an export file. */
export function parseExportFile(text: string): ParseResult {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return { ok: false, code: 'not_json' };
	}
	if (!isObject(data) || data.format !== EXPORT_FORMAT || !Array.isArray(data.setlists))
		return { ok: false, code: 'not_front_row' };
	if (typeof data.version !== 'number' || data.version > EXPORT_VERSION)
		return { ok: false, code: 'newer_version' };

	const setlists: Setlist[] = [];
	for (const [i, entry] of data.setlists.entries()) {
		if (!isSetlist(entry)) return { ok: false, code: 'bad_setlist', index: i + 1 };
		setlists.push(entry);
	}
	return { ok: true, setlists, hiddenArtists: cleanHiddenArtists(data.hiddenArtists) };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isOptionalString = (value: unknown) => value === undefined || isString(value);
const isOptionalNumber = (value: unknown) =>
	value === undefined || (typeof value === 'number' && Number.isFinite(value));

function isSong(value: unknown): value is PerformedSong {
	return (
		isObject(value) &&
		isString(value.name) &&
		isString(value.key) &&
		typeof value.tape === 'boolean' &&
		typeof value.encore === 'number' &&
		isOptionalString(value.info) &&
		(value.coverOf === undefined ||
			(isObject(value.coverOf) && isString(value.coverOf.mbid) && isString(value.coverOf.name)))
	);
}

/** Structural check of a domain `Setlist` (the fields the statistics and the UI read). */
export function isSetlist(value: unknown): value is Setlist {
	if (!isObject(value)) return false;
	const { id, date, url, artist, venue, tour, songs } = value;
	if (!isString(id) || id === '' || !isString(date) || !ISO_DATE.test(date) || !isString(url))
		return false;
	if (!isObject(artist) || !isString(artist.mbid) || !isString(artist.name)) return false;
	if (!isObject(venue) || !isString(venue.id) || !isString(venue.name)) return false;
	const city = venue.city;
	if (
		!isObject(city) ||
		!isString(city.name) ||
		!isString(city.countryCode) ||
		!isString(city.countryName) ||
		!isOptionalNumber(city.lat) ||
		!isOptionalNumber(city.lng)
	)
		return false;
	return isOptionalString(tour) && Array.isArray(songs) && songs.every(isSong);
}
