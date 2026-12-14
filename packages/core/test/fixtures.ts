/**
 * Test helpers over the generated fixtures (`fixtures/`, see fixtures/generate.ts): raw upstream
 * JSON and the same data already mapped to the domain model.
 */
import { FIXTURE_IDS, fixtureFiles } from '../../../fixtures/index';
import { buildCatalog, filterStudioReleaseGroups } from '../src/mappers/musicbrainz';
import type { RawMbReleaseBrowse, RawMbReleaseGroupBrowse } from '../src/mappers/musicbrainz.raw';
import { mapSetlistFmSetlistsPage } from '../src/mappers/setlistfm';
import type {
	RawSetlistFmArtist,
	RawSetlistFmArtists,
	RawSetlistFmSetlists
} from '../src/mappers/setlistfm.raw';
import type { Catalog, Setlist } from '../src/types';

export { FIXTURE_IDS };

/** Main fixture artist (Maré Alta) mbid. */
export const MARE_ALTA = FIXTURE_IDS.mareAlta;

/** A raw fixture file by its path relative to `fixtures/`; throws when missing. */
export function rawFixture<T>(path: string): T {
	const data = fixtureFiles[path];
	if (data === undefined) throw new Error(`Missing fixture ${path}`);
	return data as T;
}

/** Raw setlist.fm artist. */
export const rawArtist = (mbid: string) =>
	rawFixture<RawSetlistFmArtist>(`setlistfm/artist-${mbid}.json`);

/** Raw setlist.fm artist search result for a query slug (e.g. "mare-alta"). */
export const rawArtistSearch = (query: string) =>
	rawFixture<RawSetlistFmArtists>(`setlistfm/search-artists-${query}.json`);

/** All raw setlist pages of an artist, page 1 (newest) first. */
export function rawSetlistPages(mbid: string): RawSetlistFmSetlists[] {
	const pages: RawSetlistFmSetlists[] = [];
	for (let page = 1; fixtureFiles[`setlistfm/artist-${mbid}-setlists-page-${page}.json`]; page++)
		pages.push(rawFixture(`setlistfm/artist-${mbid}-setlists-page-${page}.json`));
	return pages;
}

/** All raw attended pages of a user. */
export function rawAttendedPages(userId: string): RawSetlistFmSetlists[] {
	const pages: RawSetlistFmSetlists[] = [];
	for (let page = 1; fixtureFiles[`setlistfm/user-${userId}-attended-page-${page}.json`]; page++)
		pages.push(rawFixture(`setlistfm/user-${userId}-attended-page-${page}.json`));
	return pages;
}

/** Every setlist of an artist mapped to the domain, newest first (as setlist.fm pages them). */
export const artistSetlists = (mbid: string = MARE_ALTA): Setlist[] =>
	rawSetlistPages(mbid).flatMap((page) => mapSetlistFmSetlistsPage(page).items);

/** A user's attended setlists mapped to the domain, newest first. */
export const attendedSetlists = (userId = 'demo-fan'): Setlist[] =>
	rawAttendedPages(userId).flatMap((page) => mapSetlistFmSetlistsPage(page).items);

/** Raw MusicBrainz release-group browse of an artist. */
export const rawReleaseGroups = (mbid: string) =>
	rawFixture<RawMbReleaseGroupBrowse>(`musicbrainz/release-groups-${mbid}.json`);

/** Raw MusicBrainz release browse of a release group. */
export const rawReleases = (releaseGroupId: string) =>
	rawFixture<RawMbReleaseBrowse>(`musicbrainz/releases-${releaseGroupId}.json`);

/** The artist's catalog, built from the MusicBrainz fixtures like the worker does. */
export function artistCatalog(mbid: string = MARE_ALTA): Catalog {
	const groups = filterStudioReleaseGroups(rawReleaseGroups(mbid));
	const releases = Object.fromEntries(groups.map((g) => [g.id, rawReleases(g.id).releases]));
	return buildCatalog(mbid, groups, releases, '2026-12-14T00:00:00.000Z');
}
