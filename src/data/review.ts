/**
 * The rotating review queue.
 *
 * Indicators and events that are still developing are re-checked every week. Every
 * other record waits its turn here: each week the refresh takes the stalest slice, so
 * that no record goes more than half a year without a second look. Pure functions; the
 * command line wrapper is scripts/review-queue.ts.
 */
import type { FullAtlas } from './derive';

export const REVIEW_KINDS = ['model', 'takeoff', 'definition', 'convergence', 'field', 'epoch', 'event'] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

export interface ReviewItem {
  kind: ReviewKind;
  id: string;
  title: string;
  /** Date of the last review (lastReviewed). */
  reviewed: string;
  /** Epoch id for events, for locating the file. */
  epochId?: string;
  /** Event year, used to take recent history before deep history when dates tie. */
  year?: number;
}

/** Records per weekly slice. 345 records at 15 a week is 23 weeks. */
export const DEFAULT_SLICE = 15;

/**
 * At most this many of each kind per week, so that a slice mixes kinds and no week is
 * all forecast models or all fields. Events fill whatever room is left.
 */
const WEEKLY_CAP: Partial<Record<ReviewKind, number>> = { model: 1, takeoff: 1, definition: 1, convergence: 1, field: 1, epoch: 1 };

/** Events reviewed every week by the standing refresh, and therefore not in the rotation. */
export const isAlwaysReviewed = (e: { verification: string; date: { year: number } }) => e.verification === 'developing' || e.date.year >= 2025;

export function reviewPool(a: FullAtlas): ReviewItem[] {
  return [
    ...a.forecastModels.map((m) => ({ kind: 'model' as const, id: m.id, title: m.name, reviewed: m.lastReviewed })),
    ...a.takeoffScenarios.map((t) => ({ kind: 'takeoff' as const, id: t.id, title: t.name, reviewed: t.lastReviewed })),
    ...a.definitions.map((d) => ({ kind: 'definition' as const, id: d.id, title: d.term, reviewed: d.lastReviewed })),
    ...a.convergences.map((c) => ({ kind: 'convergence' as const, id: c.id, title: c.name, reviewed: c.lastReviewed })),
    ...a.horizonFields.map((f) => ({ kind: 'field' as const, id: f.id, title: f.name, reviewed: f.lastReviewed })),
    ...a.epochs.map((e) => ({ kind: 'epoch' as const, id: e.id, title: e.name, reviewed: e.lastReviewed })),
    ...a.events.filter((e) => !isAlwaysReviewed(e)).map((e) => ({ kind: 'event' as const, id: e.id, title: e.title, reviewed: e.lastReviewed, epochId: e.epochId, year: e.date.year })),
  ];
}

/** Stalest first. Ties go to the kind order above, then to the more recent event. */
function ordered(pool: ReviewItem[]): ReviewItem[] {
  return [...pool].sort(
    (x, y) =>
      x.reviewed.localeCompare(y.reviewed) ||
      REVIEW_KINDS.indexOf(x.kind) - REVIEW_KINDS.indexOf(y.kind) ||
      (y.year ?? 0) - (x.year ?? 0) ||
      x.id.localeCompare(y.id),
  );
}

export function weeklySlice(pool: ReviewItem[], size = DEFAULT_SLICE): ReviewItem[] {
  const taken: ReviewItem[] = [];
  const count = new Map<ReviewKind, number>();
  for (const item of ordered(pool)) {
    if (taken.length >= size) break;
    const cap = WEEKLY_CAP[item.kind];
    if (cap !== undefined && (count.get(item.kind) ?? 0) >= cap) continue;
    count.set(item.kind, (count.get(item.kind) ?? 0) + 1);
    taken.push(item);
  }
  return taken;
}

/**
 * How many weekly refreshes it takes to review every record once, starting today and
 * assuming each slice is fully reviewed. Returns the week in which the last record
 * that is currently due gets its turn.
 */
export function weeksToCoverAll(pool: ReviewItem[], size = DEFAULT_SLICE, start = '2026-12-07'): number {
  let state = pool.map((p) => ({ ...p }));
  const pending = new Set(state.map((p) => `${p.kind}:${p.id}`));
  const date = new Date(`${start}T00:00:00Z`);
  let weeks = 0;
  while (pending.size > 0 && weeks < 520) {
    weeks++;
    const today = date.toISOString().slice(0, 10);
    const slice = new Set(weeklySlice(state, size).map((p) => `${p.kind}:${p.id}`));
    state = state.map((p) => (slice.has(`${p.kind}:${p.id}`) ? { ...p, reviewed: today } : p));
    for (const k of slice) pending.delete(k);
    date.setUTCDate(date.getUTCDate() + 7);
  }
  return weeks;
}
