# Contributing

Epoch Atlas is a reference work. Contributions are welcome when they improve accuracy, add well-sourced records, or fix defects.

## Ground rules

- Every fact-bearing record carries at least two sources. Prefer primary literature, standard references and major institutional publications. Do not invent citations.
- No em dashes anywhere in UI copy or content. Use periods, commas, colons or parentheses.
- No placeholder text. The quality gates reject "TODO", "lorem", "placeholder", "coming soon" and "TBD".
- Ids are kebab-case and stable. Renaming an id requires updating every `prerequisites`, `consequences` and `dependencies` reference to it.

## Adding an event

1. Open the epoch file in `src/data/epochs/`.
2. Add a `TechEventInput` record with a unique id, a date with a `precision` flag, a 300 to 600 word explanation, the mechanism, prerequisites and consequences by id, figures, a significance score with justification, domains and sources.
3. Run `npm run test` and `npm run validate`. The gates check word counts, id resolution, forbidden strings and schema shape.

## Changing an existing record

When you change what an event or a leading indicator says (a new development, a correction, a reversal), append an entry to the record's `updates` array:

```ts
updates: [
  { date: '2026-11-30', summary: 'Added the board\'s November 23 reinstatement of the chief executive and rewrote the summary to cover both the resignation and the return.' },
],
```

- One entry per date, oldest first. The date is the day of the change and must not be later than the record's `lastReviewed` (events) or `asOf` (indicators).
- The summary says what changed in 10 to 80 words. State the fact that was added or replaced; do not restate the whole record.
- List under `sources` any source the change introduced. Those sources must also be in the record's own `sources`.
- Do not add an entry when you only re-checked a record and left the text alone. Bump the review date instead.

The entries feed the Recent changes page, the Atom feed at `/feed.xml`, the "updated" markers and the home page's latest refresh panel. They are also the reason the explanation can be trimmed to its 600 word limit without losing the trail: detail that no longer fits the main text stays in the history.

Generated files (`src/data/generated/`, `public/search-index.json`, `public/feed.xml`) are not committed. `npm run generate` writes them, and it runs on its own before `dev`, `typecheck`, `test` and `build`.

## Adding a projection

1. Open the field file in `src/data/horizon/`.
2. Every field needs all five windows and all three branches. Add or edit the `Projection` record with a headline, a 200 to 400 word narrative, dependencies by event id, uncertainties, indicators and a confidence rating with justification.
3. Run the gates.

## Pull requests

Use Conventional Commits. Keep pull requests focused. CI runs lint, typecheck, unit tests, build, end-to-end tests and Lighthouse; all must pass.
