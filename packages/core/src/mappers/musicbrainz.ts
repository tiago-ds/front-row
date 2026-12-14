import { songKey } from '../normalize';
import type { Catalog, CatalogAlbum, CatalogTrack } from '../types';
import type { RawMbRelease, RawMbReleaseGroup, RawMbReleaseGroupBrowse } from './musicbrainz.raw';

/** Primary types Front Row treats as studio releases, mapped to the domain album type. */
const PRIMARY_TYPES: Record<string, CatalogAlbum['type']> = { album: 'album', ep: 'ep' };

/** Sortable form of a partial MusicBrainz date; unknown dates sort last. */
const dateSortKey = (date: string | undefined): string =>
	date && /^\d{4}/.test(date) ? date.padEnd(10, '-') : '9999';

/**
 * Keeps the studio albums and EPs of a release-group browse: primary type Album or EP and no
 * secondary types (live, compilation, remix, soundtrack, demo…).
 */
export function filterStudioReleaseGroups(
	browse: RawMbReleaseGroupBrowse | RawMbReleaseGroup[]
): RawMbReleaseGroup[] {
	const groups = Array.isArray(browse) ? browse : browse['release-groups'];
	return groups.filter(
		(group) =>
			(group['primary-type'] ?? '').toLowerCase() in PRIMARY_TYPES &&
			(group['secondary-types'] ?? []).length === 0
	);
}

/** The earliest release with `status: Official` (ties broken by id for determinism). */
export function pickEarliestOfficialRelease(releases: RawMbRelease[]): RawMbRelease | undefined {
	return releases
		.filter((release) => release.status?.toLowerCase() === 'official')
		.sort(
			(a, b) => dateSortKey(a.date).localeCompare(dateSortKey(b.date)) || a.id.localeCompare(b.id)
		)[0];
}

/** Tracks of a release across all media, numbered 1..n in release order. */
function releaseTracks(release: RawMbRelease): { title: string; position: number }[] {
	const media = [...(release.media ?? [])].sort((a, b) => a.position - b.position);
	const tracks = media.flatMap((medium) =>
		[...(medium.tracks ?? [])].sort((a, b) => a.position - b.position)
	);
	return tracks.map((track, index) => ({ title: track.title, position: index + 1 }));
}

/**
 * Builds the `Catalog` from studio release groups and the releases browsed for each of them:
 * one edition per group (earliest official release), albums sorted oldest first, songs
 * deduplicated by `songKey` so the earliest album keeps each song. Groups without an official
 * release are left out.
 */
export function buildCatalog(
	artistMbid: string,
	releaseGroups: RawMbReleaseGroup[],
	releasesByGroup: Record<string, RawMbRelease[]>,
	builtAt: string = new Date().toISOString()
): Catalog {
	const studio = filterStudioReleaseGroups(releaseGroups).sort(
		(a, b) =>
			dateSortKey(a['first-release-date']).localeCompare(dateSortKey(b['first-release-date'])) ||
			a.title.localeCompare(b.title)
	);

	const seen = new Set<string>();
	const albums: CatalogAlbum[] = [];
	for (const group of studio) {
		const release = pickEarliestOfficialRelease(releasesByGroup[group.id] ?? []);
		if (!release) continue;

		const tracks: CatalogTrack[] = [];
		for (const { title, position } of releaseTracks(release)) {
			const key = songKey(title);
			if (key === '' || seen.has(key)) continue;
			seen.add(key);
			tracks.push({ title, key, position });
		}

		const album: CatalogAlbum = {
			mbid: group.id,
			title: group.title,
			type: PRIMARY_TYPES[(group['primary-type'] ?? '').toLowerCase()] ?? 'album',
			tracks
		};
		const year = Number.parseInt(group['first-release-date'] || release.date || '', 10);
		if (Number.isFinite(year)) album.year = year;
		albums.push(album);
	}

	return { artistMbid, albums, builtAt };
}
