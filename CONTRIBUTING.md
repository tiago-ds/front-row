# Contributing to Front Row

[SPEC.md](SPEC.md) is the contract (architecture, domain model, API, statistics, conventions). This file is the practical side: how to run things and where to put code.

## Setup

- Node 22 (`.nvmrc`; 22.19 or later) and npm 10 or later.
- `npm install` at the root installs every workspace (`packages/core`, `worker`, `app`).
- No API key is needed for development: mock mode serves fixtures. To talk to the real setlist.fm, copy `worker/.dev.vars.example` to `worker/.dev.vars` and fill in `SETLISTFM_API_KEY` (git-ignored; never commit it).
- Optional: copy `app/.env.example` to `app/.env` to point the app at another API (`PUBLIC_API_BASE`, default `http://localhost:8787`).

## Scripts (root)

| Script             | What it does                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `npm run dev`      | Worker in mock mode on http://localhost:8787 and the app on http://localhost:5173, together.  |
| `npm run check`    | Everything CI runs: ESLint, Prettier check, type checks (fixtures, core, worker, app), tests. |
| `npm run test`     | Vitest in every workspace (core in Node, worker inside the Workers runtime, app in Node).     |
| `npm run build`    | App static build (`app/build`) and a worker dry-run bundle (`worker/dist`).                   |
| `npm run format`   | Prettier on the whole repo.                                                                   |
| `npm run fixtures` | Regenerates `fixtures/` from `fixtures/generate.ts` (deterministic, seeded).                  |
| `npm run e2e`      | Playwright smoke tests in headless Chromium against `npm run dev` (not part of `check`).      |

`npm run e2e` starts `npm run dev` itself (or reuses one already running on :8787 and :5173) and visits every route with the Maré Alta fixtures and the `demo-fan` import, failing on console errors. It needs Playwright's Chromium: `npx playwright install chromium` once (the pinned `@playwright/test` uses build 1181). To review the layout, `SHOTS_DIR=/tmp/shots npm run e2e -- screenshots` saves full-page screenshots of every page at 1280 and 390 px wide.

Per workspace: `npm run <script> -w packages/core|worker|app`, e.g. `npm run test:watch -w packages/core`, `npm run dev -w worker` (worker against the real setlist.fm, needs `.dev.vars`), `npm run dev:mock -w worker`.

## Paraglide output

`app/src/lib/paraglide/` is generated (git-ignored) and written by three tools: the Vite plugin under `npm run dev`, the same plugin under `npm run build`, and the `i18n` script (`paraglide-js compile`, run by `typecheck`). `app/vite.config.ts` pins the plugin to `outputStructure: 'message-modules'`, the CLI's default, so all three write the same physical files. Left to its defaults the plugin writes `locale-modules` when serving and `virtual-modules` when building, into the same folder, and a build run next to a dev server would leave it importing `virtual:paraglide/...` ids that only the build resolves (every page then fails with a 500). If the folder ever looks wrong, `npm run i18n -w app` regenerates it.

## Mock mode

`MOCK_UPSTREAM=1` (set by `npm run dev` and by the worker tests) makes the worker answer every route from `fixtures/` with no network and no key. The data is a made-up Brazilian band, **Maré Alta** (`3f8a2c1e-5b7d-4e9a-8c6f-2d1b0a9e7c54`), with 63 setlists from 2016 to 2026, plus two smaller artists and two users:

- `fixtures/setlistfm/artist-<mbid>.json`: `GET /artist/{mbid}`.
- `fixtures/setlistfm/artist-<mbid>-setlists-page-<n>.json`: `GET /artist/{mbid}/setlists?p=n` (20 per page, newest first).
- `fixtures/setlistfm/search-artists-<slug>.json`: `GET /search/artists` for `mare-alta`, `neblina`, `ventiladores`, `tropicalia`.
- `fixtures/setlistfm/user-<userId>-attended-page-<n>.json`: `GET /user/{userId}/attended` for `demo-fan` and `friend-fan`.
- `fixtures/musicbrainz/release-groups-<artistMbid>.json`: release-group browse (`type=album|ep`), including live, compilation and remix groups that the catalog must drop.
- `fixtures/musicbrainz/releases-<releaseGroupMbid>.json`: release browse with `inc=recordings` (promo, standard and deluxe editions).
- `fixtures/index.ts` (generated): `fixtureFiles`, every file above by its path relative to `fixtures/`, and `FIXTURE_IDS`. Import it instead of reading the file system (the worker cannot).

In core tests, `packages/core/test/fixtures.ts` has helpers that return raw or mapped data: `artistSetlists()`, `attendedSetlists('demo-fan')`, `artistCatalog()`, `rawSetlistPages(mbid)`, and so on.

To change the data, edit `fixtures/generate.ts`, run `npm run fixtures`, and keep `packages/core/test/fixtures.test.ts` green (it guards the patterns the statistics rely on).

## Where things live

```
packages/core/src/
  types.ts                 domain model (Artist, Setlist, Catalog, ...), API error body
  normalize.ts             songKey()
  setlist.ts               isValidSetlist(), countedSongs(), sortByDate(), validChronological()
  mappers/setlistfm.ts     setlist.fm JSON → domain (raw shapes in setlistfm.raw.ts)
  mappers/musicbrainz.ts   MusicBrainz browse JSON → Catalog (raw shapes in musicbrainz.raw.ts)
  stats/                   windows.ts, tonight.ts, history.ts, iwasthere.ts
  index.ts                 public API of @front-row/core
worker/src/
  index.ts, app.ts         Hono app, route table, upstream injection (createApp)
  routes/                  artists.ts, users.ts
  upstream/                http.ts (status mapping, 429 retry), setlistfm.ts, musicbrainz.ts, mock.ts (fixtures)
  cache.ts, validate.ts    Cache API / KV helpers and TTLs; parameter validation
  env.ts                   Env bindings type, isMockMode()
  errors.ts                ApiError, errorResponse(), handleError(), notImplemented()
  cors.ts                  CORS from ALLOWED_ORIGINS
app/src/
  app.css                  Tailwind, fonts, @theme tokens, base layer: the only custom CSS
  lib/api.ts               typed API client, one function per worker route, queryKeys
  lib/query.ts             QueryClient factory
  lib/format.ts            Intl number, percent and date formatting with the active locale
  lib/components/ui/       Button, PosterCard, Stat, SectionHeading, Spinner, Progress, EmptyState
  lib/components/layout/   header, footer, wordmark, language switch, overprint shapes
  lib/components/charts/   D3-computed, Svelte-rendered charts
  lib/components/artist/   artist page pieces (header, history status, stat section, error state)
  lib/data/                artistHistory.svelte.ts (an artist's setlists, page by page), attempt.ts,
                           me/ (I Was There: IndexedDB storage, attended list, import/export, paging)
  lib/share/               the /me share card: data shaping, words, Canvas 2D drawing, text fitting
  routes/                  /, /artist/[mbid], /artist/[mbid]/history, /me, /me/artist/[mbid], /me/compare
app/e2e/                   Playwright smoke tests and the screenshot pass (`npm run e2e`)
app/messages/              en.json, pt-br.json (Paraglide)
```

In the app, import local modules with the `#lib/` subpath and the file extension: `import { getArtist } from '#lib/api.ts'`, `import { Button } from '#lib/components/ui/index.ts'`. Import the domain from `@front-row/core`.

## Adding a statistic

1. Put the function in the matching file of `packages/core/src/stats/` (or a new one re-exported from `stats/index.ts`). It takes `Setlist[]` in any order (and a `Catalog` when needed), ignores invalid setlists (`validChronological()` is the usual first line) and returns an object extending `WithSampleSize`.
2. Give the function, its options and its result type a short doc comment saying what it is for.
3. Test it in a `*.test.ts` next to it: small hand-made setlists for the edge cases, and the Maré Alta fixtures (`test/fixtures.ts`) for realistic behaviour.
4. Add or update its entry in SPEC.md "Statistics" in the same change.
5. In the app, compute it in a component or route from query data (`$derived`), never in the worker.

## Adding a translation

1. Add the key to `app/messages/en.json` and `app/messages/pt-br.json` (keys in snake_case; parameters as `{name}`).
2. Use it as `m.key()` or `m.key({ name })` with `import { m } from '#lib/paraglide/messages.js'`.
3. `npm run dev` recompiles messages automatically; `npm run typecheck -w app` compiles them first, so a missing or misspelled key fails the check.
4. Numbers and dates go through `#lib/format.ts` (or `Intl` with `getLocale()`), never hand-formatted.

To add a locale, add it to `locales` in `app/project.inlang/settings.json`, create `app/messages/<locale>.json` and add its label to `LanguageSwitch.svelte`.

## Style

- Prettier (tabs, single quotes, 100 columns) and ESLint flat config at the root; `npm run format` fixes formatting.
- Tailwind utilities only; reusable looks become Svelte components. Colours and fonts are theme tokens (`bg-paper`, `text-ink`, `bg-pink`, `text-blue`, `text-muted`, `border-line`, `bg-track`, `font-display`, `shadow-poster-blue`, …).
- Svelte 5 runes everywhere (`$props`, `$state`, `$derived`, `$effect`); every component starts with an `@component` doc comment.
- Do not commit; the repo owner commits.
