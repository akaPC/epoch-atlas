# Improvement build: progress

Started 2026-12-01. Six milestones, one branch each, merged to main when its checks pass.
A new session should read this file first, then `docs/ARCHITECTURE.md` and `docs/DECISIONS.md`.

## Baseline (measured 2026-12-01, commit 5f08441)

- Entry chunk: 2,594 kB of JavaScript, 863 kB gzipped. All record text is bundled into it.
- Search index: 2.0 MB, precached by the service worker on first visit.
- Deep links are served through `404.html`, so GitHub Pages answers record URLs with status 404.
- 704 of about 2,019 source entries carry a URL.
- 345 records still say `lastReviewed: '2026-09-04'`.

## Design decisions that span milestones

- Content stays in the TypeScript modules under `src/data/`. Client code never imports
  `src/data/index.ts` (the full aggregator, for scripts and tests only). It imports the small
  generated metadata index (`src/data/meta.ts`) and loads full text on demand through
  `src/data/load.ts` (one chunk per epoch and per field, emitted under `assets/data/`).
- Generated files (`src/data/generated/*`, `public/search-index.json`) are not committed.
  `npm run generate` writes them and runs before dev, typecheck, test and build.
- Data loading uses Suspense resources so that the same components render on the server
  (prerender, M3) and hydrate on the client.
- Prerendered pages are written as `path.html` so both hosts answer `/path` with 200 and
  no redirect. `shell.html` (empty root) is the service worker fallback and the 404 page.

## Status

- [x] M1 Load performance. Entry JavaScript 863 kB to 61 kB gzipped; precache 6 MB to 0.9 MB;
      Lighthouse 100 on the home page and on an event page (which scored 81/96/90 before the
      font, touch target and link text fixes). 34 e2e tests, including offline reading.
- [x] M2 Change history. `updates` on events and indicators, 39 notes backfilled for four refreshes,
      `/changes` page, `/feed.xml`, updated markers, home page latest refresh panel. 40 e2e tests.
- [x] M3 Real pages. 347 prerendered pages with their own head, hydration, sitemap, robots, preview
      image, Cloudflare 404 handling. 62 e2e tests. Lighthouse 100 on both measured pages.
- [x] M4 Source quality. 211 verified links added and 12 dead links removed (coverage 35 to 44 percent), 12 citations corrected,
      15 unresolved citations listed in `docs/CITATION_GAPS.md`, link checker and weekly report workflow.
- [x] M5 Refresh coverage. `npm run review-queue` (15 records a week, full pass in 23 weeks),
      `docs/ROUTINE_PROMPT.md` for the owner to paste, update histories on models and fields.
- [x] M6 Hardening. Search shortcut registered before mount (flaky test fixed at its cause), en dash
      gate, file name gate, mirror drift workflow, axe on eight pages. 67 e2e tests, 38 unit tests.

## Audit, 2026-12-01

The intelligence-era events and the leading indicators were audited against their cited sources
(`docs/audits/2026-12-01-intelligence-era-and-indicators.md`). 74 contradicted claims were corrected;
308 statements without a supporting citation remain as a work list. The other twelve epochs, the
forecast models and the Horizon fields have not been audited.

## For the owner

- Done 2026-12-01: `docs/ROUTINE_PROMPT.md` was applied to the weekly routine at the owner's request.
  Its first run with the new prompt is Monday 2026-12-07; check that it writes `updates` entries, uses
  the review queue and settles the unresolved citations.
- Add the `CLOUDFLARE_API_TOKEN` repo secret so CI can deploy the mirror.
- Three citations are still unconfirmed (`docs/CITATION_GAPS.md`, first section), and the audit report
  lists 308 statements that need a citation. The routine settles the first each week; it does not
  yet know about the audit list (one sentence to add to `docs/ROUTINE_PROMPT.md` and the routine).
