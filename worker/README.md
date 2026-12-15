# Front Row API (Cloudflare Worker)

Hono app that proxies setlist.fm and MusicBrainz, maps every answer to the domain types of
`@front-row/core`, caches it and adds CORS. The contract is SPEC.md, section "Worker API".

## Routes

All responses are JSON. Successful responses carry `Cache-Control: public, max-age=<TTL>` and
`X-Cache: HIT|MISS`; errors carry `Cache-Control: no-store` and are never cached.

| Route                                   | Returns         | Upstream                                      | TTL              |
| --------------------------------------- | --------------- | --------------------------------------------- | ---------------- |
| `GET /api/health`                       | `{ ok, mock }`  | none                                          | not cached       |
| `GET /api/artists?q=&page=`             | `Page<Artist>`  | setlist.fm `search/artists?sort=relevance`    | 1 day            |
| `GET /api/artists/:mbid`                | `Artist`        | setlist.fm `artist/{mbid}`                    | 7 days           |
| `GET /api/artists/:mbid/setlists?page=` | `Page<Setlist>` | setlist.fm `artist/{mbid}/setlists?p=`        | 1 h (every page) |
| `GET /api/users/:userId/attended?page=` | `Page<Setlist>` | setlist.fm `user/{userId}/attended?p=`        | 1 h              |
| `GET /api/artists/:mbid/catalog`        | `Catalog`       | MusicBrainz release-group and release browses | 30 days in KV    |

Parameters: `mbid` is a UUID (any case), `page` an integer 1–500 (default 1), `q` non-empty after
trimming (at most 200 characters), `userId` letters, digits, `_`, `.` or `-` (1–64).

Errors are `{ "error": { "code", "message" } }`:

| Status | Code             | When                                                                                    |
| ------ | ---------------- | --------------------------------------------------------------------------------------- |
| 400    | `bad_request`    | invalid parameter                                                                       |
| 404    | `not_found`      | unknown route, artist or user; also a setlists/attended page setlist.fm has nothing for |
| 429    | `rate_limited`   | setlist.fm 429 (or MusicBrainz 429/503) after one retry 1 s later; `Retry-After` is set |
| 500    | `internal_error` | worker bug, or `SETLISTFM_API_KEY` missing in live mode                                 |
| 502    | `upstream_error` | upstream unreachable, other non-2xx status, invalid JSON or unexpected shape            |

setlist.fm answers 404 both for an unknown id and for "no results". The worker turns an empty
artist search into an empty page (`total: 0`), but passes 404 on for setlists and attended
lists: an artist known to `GET /api/artists/:mbid` whose setlists answer 404 has no shows.

## Environment

| Name                | Kind   | Purpose                                                                       |
| ------------------- | ------ | ----------------------------------------------------------------------------- |
| `ALLOWED_ORIGINS`   | var    | Comma-separated CORS origins (default: production site and `localhost:5173`). |
| `MOCK_UPSTREAM`     | var    | `"1"` serves everything from `fixtures/`, no network and no key.              |
| `SETLISTFM_API_KEY` | secret | setlist.fm API key, sent as `x-api-key`. Only needed outside mock mode.       |
| `CATALOG`           | KV     | Built catalogs, key `catalog:v1:<namespace>:<mbid>`, 30-day expiry.           |

Set the key for production with `npx wrangler secret put SETLISTFM_API_KEY`. Locally, copy
`.dev.vars.example` to `.dev.vars` (git-ignored) and fill it in.

## Running

- `npm run dev` at the root: worker in mock mode on http://localhost:8787 plus the app.
- `npm run dev:mock -w worker`: the worker alone in mock mode.
- `npm run dev -w worker`: the worker against the real setlist.fm and MusicBrainz (needs `.dev.vars`).
- `npm run test -w worker`: Vitest inside the Workers runtime (`@cloudflare/vitest-plugin`).

### Mock mode

With `MOCK_UPSTREAM=1` the upstream fetch is replaced by `src/upstream/mock.ts`, which answers
setlist.fm and MusicBrainz URLs from `fixtures/index.ts` with the real status codes and JSON shapes.
Everything above it (clients, validation, mapping, cache, KV) is the same code as in live mode.
Search filters the fixture artists by name (accent and case insensitive); unknown artists, users
and pages answer 404. Mock cache and KV keys include a hash of the fixtures, so regenerated
fixtures are never hidden by the local cache.

## Abuse guard

The API's URL ships in the app, so anyone can call it; the guard (`src/guard.ts`) protects the setlist.fm key's daily quota instead of pretending to lock the API:

- `REQUIRE_ORIGIN=1` (in `wrangler.jsonc`, so production and `npm run dev`) refuses requests whose `Origin` is missing or not in `ALLOWED_ORIGINS` with 403 `forbidden`. Browsers always send `Origin` on the app's calls; a script can forge it, so this stops casual use only.
- The `RATE_LIMITER` binding (Workers Rate Limiting, free) allows 120 requests per minute per `CF-Connecting-IP`, then answers 429 `rate_limited` with `Retry-After: 60`. Loading one artist takes up to ~27 requests.
- `/api/health` and CORS preflights skip both. Tests set `REQUIRE_ORIGIN=0` and send no client IP.

## Caching

- setlist.fm routes go through the Cache API (`caches.default`). The key is built from the
  validated parameters only (`/__cache/v1/<live|mock-hash>/<canonical path>?<sorted params>`), so
  `?page=1` and no page, an upper-case mbid, extra parameters or a differently cased `q` share one
  entry. CORS headers are added after the cache, so one entry serves every origin.
- Catalogs live in the `CATALOG` KV namespace for 30 days (`CATALOG_KV_PREFIX` in `src/cache.ts`;
  bump its version when the `Catalog` format changes). A hit's `max-age` is the time it has left.
- The Cache API does nothing on `*.workers.dev`; serve the worker from a custom domain (a route
  on your zone) for the HTTP cache to work. KV works everywhere.

## Upstream etiquette

- setlist.fm: `x-api-key` and `Accept: application/json`; the app never sends setlist requests in
  parallel.
- MusicBrainz: `User-Agent: FrontRow/0.1 ( https://frontrow.tiago-campelo.dev )`, `fmt=json`,
  `limit=100` with `offset` paging, and one catalog build sends its requests one at a time, 1.1 s
  apart. A catalog costs 1 + (number of studio albums and EPs) requests, so a large discography
  takes a while and could hit the Workers subrequest limit (50 on the free plan).

## Deploying

1. `npx wrangler kv namespace create CATALOG` and put the returned id in `wrangler.jsonc`.
2. `npx wrangler secret put SETLISTFM_API_KEY`.
3. `npm run deploy -w worker` (or the manual `worker.yml` workflow, with `CLOUDFLARE_API_TOKEN`
   and `CLOUDFLARE_ACCOUNT_ID`).

## Layout

```
src/index.ts             entry point (default export: the Hono app)
src/app.ts               createApp(): middleware, route table, upstream injection
src/routes/              artists.ts, users.ts: validation + cache + client call
src/upstream/http.ts     getJson(): status mapping, 429 retry; UpstreamDeps
src/upstream/setlistfm.ts, musicbrainz.ts   clients mapping with @front-row/core
src/upstream/mock.ts     fixture-backed fetch for mock mode
src/cache.ts             Cache API and KV helpers, TTLs
src/validate.ts          parameter parsing (400s)
src/errors.ts, cors.ts, env.ts
```
