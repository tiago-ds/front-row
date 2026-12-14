# Front Row

Live music, read like a setlist. A web app on top of the setlist.fm API with two areas:

- **Tonight**: what an artist is likely to play at the next show, and how their live repertoire behaves.
- **I Was There**: the shows you went to, the songs you heard live and the ones you are still waiting for.

Visual identity (riso gig poster: paper `#f4f1ea`, fluo pink `#ff3f9a`, riso blue `#2546d0`, ink `#121212`, overprint as the signature; Rubik 800 + Inter): https://claude.ai/artifact/Jxk5K71P5LrbgEYGeBf65t

## Docs

- [SPEC.md](SPEC.md): architecture, domain model, API, statistics, conventions. Start there.
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, scripts, mock mode, where things live, adding a statistic or a translation.

## Quick start

```sh
npm install
npm run dev    # worker in mock mode on :8787 + app on :5173, no API key needed
npm run check  # lint, type checks and tests
npm run e2e    # browser smoke tests against the mock (needs `npx playwright install chromium` once)
```

Lyrics (LRCLIB) are planned for later.
