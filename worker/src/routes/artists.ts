import { Hono } from 'hono';
import { cacheKey, cachedCatalog, cachedJson, TTL } from '../cache';
import type { AppEnv } from '../env';
import { buildArtistCatalog } from '../upstream/musicbrainz';
import { parseMbid, parsePage, parseQuery } from '../validate';

/** `/api/artists` routes: search, artist, setlists and catalog. */
export const artists = new Hono<AppEnv>();

/** `GET /api/artists?q=&page=` → `Page<Artist>` (setlist.fm `search/artists`, 1 day). */
artists.get('/', (c) => {
	const q = parseQuery(c.req.query('q')).toLowerCase();
	const page = parsePage(c.req.query('page'));
	return cachedJson(c, cacheKey(c, '/api/artists', { q, page }), TTL.search, () =>
		c.var.setlistFm.searchArtists(q, page)
	);
});

/** `GET /api/artists/:mbid` → `Artist` (setlist.fm `artist/{mbid}`, 7 days). */
artists.get('/:mbid', (c) => {
	const mbid = parseMbid(c.req.param('mbid'));
	return cachedJson(c, cacheKey(c, `/api/artists/${mbid}`), TTL.artist, () =>
		c.var.setlistFm.artist(mbid)
	);
});

/** `GET /api/artists/:mbid/setlists?page=` → `Page<Setlist>` (page 1: 1 h, others: 1 day). */
artists.get('/:mbid/setlists', (c) => {
	const mbid = parseMbid(c.req.param('mbid'));
	const page = parsePage(c.req.query('page'));
	const ttl = TTL.setlists;
	return cachedJson(c, cacheKey(c, `/api/artists/${mbid}/setlists`, { page }), ttl, () =>
		c.var.setlistFm.artistSetlists(mbid, page)
	);
});

/** `GET /api/artists/:mbid/catalog` → `Catalog` (MusicBrainz, 30 days in KV `CATALOG`). */
artists.get('/:mbid/catalog', (c) => {
	const mbid = parseMbid(c.req.param('mbid'));
	return cachedCatalog(c, mbid, () => buildArtistCatalog(c.var.upstream, mbid));
});
