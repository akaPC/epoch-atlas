/**
 * Print this week's slice of the rotating review queue: the stalest records, which the
 * weekly refresh re-checks in addition to the indicators and the developing events.
 *
 * Usage:
 *   npx tsx scripts/review-queue.ts              this week's slice, with what to check
 *   npx tsx scripts/review-queue.ts --json       the same as JSON
 *   npx tsx scripts/review-queue.ts --simulate   how many weeks until every record has had a turn
 *   npx tsx scripts/review-queue.ts --size 20    a larger slice
 */
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as atlas from '../src/data/index';
import type { FullAtlas } from '../src/data/derive';
import { DEFAULT_SLICE, reviewPool, weeklySlice, weeksToCoverAll, type ReviewItem, type ReviewKind } from '../src/data/review';

const args = process.argv.slice(2);
const size = args.includes('--size') ? Number(args[args.indexOf('--size') + 1]) : DEFAULT_SLICE;

const full: FullAtlas = {
  epochs: atlas.epochs,
  events: atlas.events,
  forecastModels: atlas.forecastModels,
  takeoffScenarios: atlas.takeoffScenarios,
  leadingIndicators: atlas.leadingIndicators,
  definitions: atlas.definitions,
  horizonFields: atlas.horizonFields,
  convergences: atlas.convergences,
};

const fileIn = (dir: string, id: string) => {
  const name = readdirSync(resolve(process.cwd(), 'src/data', dir)).find((f) => f.replace(/^\d+-/, '').replace(/\.ts$/, '') === id);
  return `src/data/${dir}/${name ?? '?'}`;
};
const fileOf = (item: ReviewItem): string => {
  switch (item.kind) {
    case 'event':
      return fileIn('epochs', item.epochId ?? '');
    case 'epoch':
      return fileIn('epochs', item.id);
    case 'field':
      return fileIn('horizon', item.id);
    case 'convergence':
      return 'src/data/horizon/convergences.ts';
    case 'model':
      return 'src/data/forecasts/models.ts';
    case 'takeoff':
      return 'src/data/forecasts/takeoff.ts';
    case 'definition':
      return 'src/data/forecasts/definitions.ts';
  }
};

const WHAT_TO_CHECK: Record<ReviewKind, string> = {
  model:
    'Compare every figure in `inputs` and in the reasoning with the number its source publishes today (survey medians, forecasting-community medians, task-horizon doubling time, compute and spending trends). Update inputs and reasoning to the current figures. Change the percentiles only if the evidence has moved materially, and explain the change.',
  takeoff: 'Check the narrative and mechanisms against the current state of the leading indicators. Change the probability only with a stated reason; the three must still sum to 1.',
  definition: 'Check that the definition, steelman and contrast still describe how the term is used by the sources, and that newer definitional work is cited where it changes the picture.',
  convergence: 'Check the expected decade for each scenario against the current projections of the fields involved, and that every dependency still supports the mechanism.',
  field:
    'Read the three 2026-2030 projections against what has happened since they were written. Where an event has already confirmed or contradicted a claim, say so in the narrative (keep 200 to 400 words). Then check the physical limits and the field sources.',
  epoch: 'Check the thesis and transition against the events now in the epoch, and that the sources are still the standard references.',
  event:
    'Check the date, attribution and mechanism against current scholarship, and that each source supports the claim it is cited for. Add a URL to any source that lacks one only after opening the page and matching it to the citation.',
};

const pool = reviewPool(full);

if (args.includes('--simulate')) {
  const weeks = weeksToCoverAll(pool, size);
  console.log(`${pool.length} records in rotation, ${size} per week: every record is reviewed within ${weeks} weeks.`);
  process.exit(weeks <= 26 ? 0 : 1);
}

const slice = weeklySlice(pool, size).map((item) => ({ ...item, file: fileOf(item), check: WHAT_TO_CHECK[item.kind] }));

if (args.includes('--json')) {
  console.log(JSON.stringify(slice, null, 2));
} else {
  console.log(`Review queue: ${slice.length} of ${pool.length} records in rotation (oldest review ${slice[0]?.reviewed ?? 'none'}).\n`);
  let lastKind = '';
  for (const item of slice) {
    if (item.kind !== lastKind) {
      console.log(`${item.kind.toUpperCase()}: ${item.check}`);
      lastKind = item.kind;
    }
    console.log(`  - ${item.id}  (${item.title})  last reviewed ${item.reviewed}  ${item.file}`);
  }
  console.log('\nAfter reviewing a record, set its lastReviewed to today even if nothing changed. If something changed, append an `updates` entry (events, forecast models and fields) or record it in docs/DECISIONS.md (other kinds).');
}
