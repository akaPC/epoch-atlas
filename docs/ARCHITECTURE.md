# Architecture

## Stack

- Vite 6, React 18, TypeScript (strict, `noUncheckedIndexedAccess`).
- Tailwind CSS 3.4 on a custom token layer (`src/styles/tokens.css`), no component library.
- D3 7 for the master timeline, dependency graph, acceleration chart, ensemble chart, model ranges and fan charts. No chart wrapper library.
- Zod schemas for every record type. MDX (via `@mdx-js/rollup`) for long-form prose.
- MiniSearch for client-side full-text search, indexed at build time.
- Vitest for unit and quality-gate tests. Playwright for end-to-end and accessibility (axe-core). Lighthouse CI.
- `vite-plugin-pwa` for offline caching. Self-hosted fonts via `@fontsource/*`.
- Static output deployed to GitHub Pages by GitHub Actions, and mirrored to Cloudflare Workers static assets (`wrangler.jsonc`). No backend, no database, no API keys.

## Folder layout

```
src/
  app/            App shell: router, layout (rail, status bar), global state (scenario, focus, search)
  components/     Hand-built UI: cards, headers, chips, meta rows, charts/
  content/        MDX prose (methodology, about)
  data/
    constants.ts  Domain, scenario and window constants, forbidden patterns, word count. No dependencies
    schema.ts     Zod contract for all record types (re-exports constants). Types only on the client
    epochs/       13 epoch files, each exporting { epoch, events }
    forecasts/    models, takeoff scenarios, definitions, leading indicators
    horizon/      14 field files, each exporting { field }, plus convergences
    index.ts      Full aggregator. For scripts and tests only; the client never imports it
    derive.ts     Pure derivations: metadata index, citation list, stats
    meta.ts       The metadata index the client reads synchronously (typed view of generated/meta.ts)
    load.ts       On-demand loaders for full records (one chunk per epoch and per field)
    generated/    Written by `npm run generate`, not committed: stats.json, meta.ts, citations.ts, changes.ts
    site.ts       Canonical origin and URL helper
    feed.ts       Atom feed renderer
  lib/            Pure helpers: formatting, record lookups and graph traversal over the metadata index, ensemble math, Suspense resource cache, search
  pages/          Route components for the three movements and the reference pages
  styles/         Tokens and global CSS
scripts/          Build-time validation, data and search-index generation, bundle budget, per-file authoring checkers
tests/unit        Schema and quality-gate tests
tests/e2e         Route smoke, feature, and axe tests
tests/screenshots Screenshot and icon generation
docs/             Architecture, methodology, decisions, citation gaps, event id registry, screenshots
```

## Data flow

1. Content authors write typed records in `src/data/**`. Each file is checked while authoring with `scripts/check-epoch.ts`, `scripts/check-field.ts` or `scripts/check-forecasts.ts`.
2. `src/data/index.ts` aggregates the files and applies schema defaults. Only scripts and tests import it.
3. `npm run generate` writes the files the client imports: `src/data/generated/meta.ts` (the metadata index: ids, titles, dates, summaries, dependency links, projection headlines, and no long prose), `citations.ts`, `stats.json`, and `public/search-index.json`. None are committed; the command runs before `dev`, `typecheck`, `test` and `build`. `npm run validate` first parses every record with its Zod schema and fails the build on any invalid record.
4. Vite builds the app. The entry holds the shell and the home page only. Each route is a lazy chunk. Record text is never bundled with application code: `src/data/load.ts` imports each epoch file, each field file, the forecasts and the convergences with a dynamic `import()`, and Rollup emits them under `assets/data/`. `scripts/check-bundle.ts` fails the build if the home page's JavaScript exceeds 250 kB gzipped or if any application chunk grows past 700 kB, which would mean record text leaked into it.
5. Lists, charts and cross-links read the metadata index through `src/lib/record.ts`. A page that shows a full record calls a `read*` function from `src/data/load.ts`, which suspends until the chunk arrives (`src/lib/resource.ts`); the shell's Suspense boundary shows the loading line and its error boundary handles a failed load. An ESLint rule keeps client code from importing the full aggregator or the schema's runtime. The ensemble is computed in the browser from model percentiles and the user's weights. The scenario selector lives in React context and is mirrored to `localStorage`.
6. The service worker precaches the application shell (code, styles, Latin fonts, icons). Record text chunks, the search index and other font subsets are fetched on demand and kept by runtime caches, so any page that has been read stays readable offline, and a record that was never opened shows a clear message offline.

## Change history

Events and leading indicators carry an optional `updates` array: one dated note per refresh that changed the record, appended oldest first, each saying what changed in 10 to 80 words and naming any sources the change introduced. `updateProblems` in `src/data/constants.ts` holds the rules, and the per-file checkers and the quality gates both call it. `npm run generate` flattens the notes into `src/data/generated/changes.ts` (the Recent changes page at `/changes`), writes `public/feed.xml` (Atom, absolute links to the canonical host from `src/data/site.ts`), puts the latest refresh into `stats.json` for the home page, and records each event's latest update date in the metadata index. A record is marked "updated" when that date falls within 30 days of the build; the cutoff is computed once at generate time (`recentSince`, overridable with `ATLAS_TODAY`) so that a prerendered page and the browser agree. The "to November 2026" style labels come from `stats.presentLabel`, the month of the most recent review in the data, and are no longer hard-coded.

## Keeping records current

The weekly routine (prompt in `docs/ROUTINE_PROMPT.md`) re-checks the leading indicators and the events still marked developing every week. Everything else rotates: `src/data/review.ts` orders the other 345 records (older events, epochs, forecast models, takeoff scenarios, definitions, fields, convergences) by review date and `npm run review-queue` prints the stalest fifteen with the file each lives in and what to check for its kind. A slice holds at most one each of the heavier kinds, and recent history is taken before deep history when dates tie. `npm run review-queue -- --simulate` reports how long a full pass takes (23 weeks today); a quality gate fails if that exceeds 26. Forecast models and Horizon fields carry `updates` arrays like events and indicators, so a change found by the rotation shows up in the change log too.

## Build pipeline (CI)

On every push to `main`: `npm ci`, install Chromium, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run e2e` (against `vite preview`, so the tests exercise the prerendered pages and their hydration), `lhci autorun` (home page and one event page), upload `dist/` as a Pages artifact, deploy. A second build with `ATLAS_BASE=/` is uploaded and deployed to Cloudflare Workers by the `deploy-cloudflare` job when credentials are present. The base path flows from `ATLAS_BASE` into Vite's `base`, the router basename (`import.meta.env.BASE_URL`), the PWA manifest and the service worker fallback.

## Prerendering

`npm run build` runs three steps after validation: the client build into `dist/`, a server build of `src/entry-server.tsx` into `dist-ssr/`, and `scripts/prerender.ts`.

- The server entry renders one route with React's streaming renderer and waits for everything it suspends on (the lazy route component and the record chunks) before emitting HTML. Pages declare their title and description through `useFocusLabel`; while prerendering those go to a head collector (`HeadContext`), and in the browser the same hook updates the title, description, canonical link and Open Graph tags after each navigation.
- The prerender script lists every route from the data (home, the Record views, 13 epochs, every event, 11 domain lenses, the Threshold, the Horizon views, 14 fields, changes, methodology, about), renders each one, fills the head, adds `modulepreload` hints for the page's own chunks (looked up in Vite's build manifest), and writes `dist/<route>.html`. GitHub Pages, Cloudflare and `vite preview` all answer `/<route>` with that file and status 200. A route that is also a folder of other pages (`/record`, `/horizon`, `/record/domains`) is written as `<route>/index.html` as well. `/sources` and `/search` get their head only and render in the browser. The build fails if a listed route renders the not-found panel or declares no title or description.
- It also writes `shell.html` (the app with an empty root), `404.html` (the same shell; both hosts serve it with status 404 for unknown addresses, and the app then shows its not-found panel) and `sitemap.xml`. Canonical links, the sitemap and the feed always point at the GitHub Pages host (`src/data/site.ts`), on the mirror too.
- `src/main.tsx` hydrates when the page was prerendered for exactly the current path and there is no query string; otherwise it renders from scratch. The first client render must therefore match the server: the scenario starts at its default and the stored choice is applied in an effect, the clock is empty until mounted, and charts stay hidden until their container has been measured.
- The service worker precaches the shell and serves `shell.html` for navigations, so repeat visits render in the browser from cached code. Prerendered pages are for first visits, crawlers and link previews.
- `public/og.png` is the one social preview image, drawn by `npm run og` (`scripts/og-image.mjs`) and committed.

### Weekly refresh promotion

The weekly content-refresh routine never pushes to `main`. It pushes its commit to a branch named `refresh/YYYY-MM-DD`, and `.github/workflows/promote.yml` takes it from there: it checks that the branch is a fast-forward of `main` and changes only `src/data/` or `docs/`, reruns lint, typecheck, the unit tests, the build, the e2e suite and Lighthouse on GitHub's runner, fast-forwards `main`, starts the deploy workflow with a `workflow_dispatch` event, and deletes the branch. A branch that fails any check stays in place for the owner to merge by hand. A refresh whose gates could not be made to pass goes to `refresh-failed/YYYY-MM-DD`, which nothing promotes.

### Scheduled checks

- `link-check.yml` (Wednesdays): runs `scripts/check-links.ts` over every source URL and commits `docs/LINK_REPORT.md` when the findings change. It never fails on a dead link.
- `mirror-check.yml` (daily): compares the search index served by GitHub Pages and by the Cloudflare mirror and keeps one issue labelled `mirror-drift` open while they differ.

## Design system

Tokens in `src/styles/tokens.css` and mapped in `tailwind.config.ts`. Backgrounds `#05070a`, `#0a0e14`, `#10161f`, `#161e2a`. Text `#e6edf3`, `#9aa7b4`, `#5c6875`. Accents: cyan `#22d3ee` (Record, interactive, primary data), amber `#f5b625` (Threshold, warnings, uncertainty), red `#ff4d4f` (Horizon high-risk, critical). Hairlines at `rgba(34,211,238,0.08)`. Corner brackets on cards, scanlines on hero panels, monospaced index labels on section headers. Barlow Condensed for display, IBM Plex Sans for body, JetBrains Mono for data. `prefers-reduced-motion` is respected globally.
