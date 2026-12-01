/**
 * Quality gates. These assert content completeness, not just shape.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  epochs,
  events,
  forecastModels,
  takeoffScenarios,
  leadingIndicators,
  definitions,
  horizonFields,
  convergences,
} from '@/data';
import {
  EpochSchema,
  TechEventSchema,
  ForecastModelSchema,
  TakeoffScenarioSchema,
  LeadingIndicatorSchema,
  DefinitionSchema,
  HorizonFieldSchema,
  ConvergenceSchema,
  FORBIDDEN_PATTERNS,
  HORIZON_FIELD_IDS,
  SCENARIOS,
  WINDOWS,
  wordCount,
  sourceKey,
  updateProblems,
  type Source,
} from '@/data/schema';
import { deriveChanges, deriveMeta, deriveStats } from '@/data/derive';
import { renderAtomFeed } from '@/data/feed';
import { DEFAULT_SLICE, isAlwaysReviewed, reviewPool, weeklySlice, weeksToCoverAll } from '@/data/review';

const MIN_EVENTS: Record<string, number> = {
  paleolithic: 12,
  neolithic: 14,
  'bronze-age': 12,
  'iron-age-classical': 16,
  medieval: 16,
  'print-scientific': 18,
  'industrial-first': 18,
  'industrial-second': 24,
  'physics-total-war': 18,
  'atomic-space': 24,
  'microprocessor-pc': 22,
  'networked-world': 20,
  'intelligence-era': 30,
};

const eventById = new Map(events.map((e) => [e.id, e]));
const epochById = new Map(epochs.map((e) => [e.id, e]));

describe('schema validity', () => {
  it('every epoch is valid', () => {
    for (const e of epochs) expect(EpochSchema.safeParse(e).success, e.id).toBe(true);
  });
  it('every event is valid', () => {
    for (const e of events) {
      const r = TechEventSchema.safeParse(e);
      expect(r.success, `${e.id}: ${r.success ? '' : JSON.stringify(r.error.issues)}`).toBe(true);
    }
  });
  it('every forecast record is valid', () => {
    for (const m of forecastModels) expect(ForecastModelSchema.safeParse(m).success, m.id).toBe(true);
    for (const s of takeoffScenarios) expect(TakeoffScenarioSchema.safeParse(s).success, s.id).toBe(true);
    for (const s of leadingIndicators) expect(LeadingIndicatorSchema.safeParse(s).success, s.id).toBe(true);
    for (const s of definitions) expect(DefinitionSchema.safeParse(s).success, s.id).toBe(true);
  });
  it('every horizon record is valid', () => {
    for (const f of horizonFields) {
      const r = HorizonFieldSchema.safeParse(f);
      expect(r.success, `${f.id}: ${r.success ? '' : JSON.stringify(r.error.issues.slice(0, 3))}`).toBe(true);
    }
    for (const c of convergences) expect(ConvergenceSchema.safeParse(c).success, c.id).toBe(true);
  });
});

describe('The Record: epochs', () => {
  it('has exactly 13 epochs indexed 1 through 13 in contiguous order', () => {
    expect(epochs.length).toBe(13);
    const sorted = [...epochs].sort((a, b) => a.index - b.index);
    sorted.forEach((e, i) => {
      expect(e.index).toBe(i + 1);
      const next = sorted[i + 1];
      if (next) expect(next.startYear, `${e.id} -> ${next.id}`).toBe(e.endYear);
    });
    expect(sorted[0]?.startYear).toBe(-3300000);
    expect(sorted[12]?.endYear).toBe(2026);
  });
  it('every epoch meets its minimum event count', () => {
    for (const [id, min] of Object.entries(MIN_EVENTS)) {
      const n = events.filter((e) => e.epochId === id).length;
      expect(n, `${id}: ${n} events, minimum ${min}`).toBeGreaterThanOrEqual(min);
    }
  });
});

describe('The Record: events', () => {
  it('has unique ids', () => {
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });
  it('every event has a 300 to 600 word explanation', () => {
    for (const e of events) {
      const n = wordCount(e.explanation);
      expect(n, `${e.id}: ${n} words`).toBeGreaterThanOrEqual(300);
      expect(n, `${e.id}: ${n} words`).toBeLessThanOrEqual(600);
    }
  });
  it('every event has at least one domain', () => {
    for (const e of events) expect(e.domains.length, e.id).toBeGreaterThanOrEqual(1);
  });
  it('every event has at least two sources', () => {
    for (const e of events) expect(e.sources.length, e.id).toBeGreaterThanOrEqual(2);
  });
  it('every prerequisite and consequence id resolves to a real event', () => {
    for (const e of events) {
      for (const p of e.prerequisites) expect(eventById.has(p), `${e.id} prerequisite ${p}`).toBe(true);
      for (const c of e.consequences) expect(eventById.has(c), `${e.id} consequence ${c}`).toBe(true);
    }
  });
  it('prerequisites are not later than the event and consequences are not earlier', () => {
    for (const e of events) {
      for (const p of e.prerequisites) {
        const pe = eventById.get(p)!;
        expect(pe.date.year, `${e.id} <- ${p}`).toBeLessThanOrEqual(e.date.year);
      }
      for (const c of e.consequences) {
        const ce = eventById.get(c)!;
        expect(ce.date.year, `${e.id} -> ${c}`).toBeGreaterThanOrEqual(e.date.year);
      }
    }
  });
  it('no event is orphaned outside its epoch or the timeline range', () => {
    for (const e of events) {
      const ep = epochById.get(e.epochId);
      expect(ep, `${e.id} epoch ${e.epochId}`).toBeDefined();
      expect(e.date.year, `${e.id} year`).toBeGreaterThanOrEqual(ep!.startYear);
      expect(e.date.year, `${e.id} year`).toBeLessThanOrEqual(ep!.endYear);
      expect(e.date.year).toBeGreaterThanOrEqual(-3300000);
      expect(e.date.year).toBeLessThanOrEqual(2026);
    }
  });
  it('every event carries a review date and confidence', () => {
    for (const e of events) {
      expect(e.lastReviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(['high', 'medium', 'low']).toContain(e.confidence);
    }
  });
});

describe('The Threshold', () => {
  it('has eight forecast models with weights that sum to one', () => {
    expect(forecastModels.length).toBe(8);
    const sum = forecastModels.reduce((n, m) => n + m.defaultWeight, 0);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
    expect(new Set(forecastModels.map((m) => m.index)).size).toBe(8);
  });
  it('model percentiles are monotonic and ASI follows AGI', () => {
    for (const m of forecastModels) {
      for (const k of ['agi', 'asi'] as const) {
        const p = m[k];
        expect(p.p5 <= p.p25 && p.p25 <= p.p50 && p.p50 <= p.p75 && p.p75 <= p.p95, `${m.id} ${k}`).toBe(true);
      }
      expect(m.asi.p50, m.id).toBeGreaterThanOrEqual(m.agi.p50);
    }
  });
  it('has three takeoff scenarios whose probabilities sum to one', () => {
    expect(takeoffScenarios.map((s) => s.id).sort()).toEqual(['fast', 'moderate', 'slow']);
    const sum = takeoffScenarios.reduce((n, s) => n + s.probability, 0);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
  });
  it('has definitions and leading indicators', () => {
    expect(definitions.length).toBeGreaterThanOrEqual(10);
    expect(leadingIndicators.length).toBeGreaterThanOrEqual(10);
  });
});

describe('The Horizon', () => {
  it('has all fourteen fields', () => {
    expect(horizonFields.map((f) => f.id).sort()).toEqual([...HORIZON_FIELD_IDS].sort());
  });
  it('every field has all five windows and all three branches populated', () => {
    for (const f of horizonFields) {
      for (const w of WINDOWS)
        for (const s of SCENARIOS) {
          const n = f.projections.filter((p) => p.window === w && p.branch === s).length;
          expect(n, `${f.id} ${w} ${s}`).toBe(1);
        }
      expect(f.projections.length, f.id).toBe(15);
    }
  });
  it('projection narratives are 200 to 400 words and dependencies resolve', () => {
    for (const f of horizonFields)
      for (const p of f.projections) {
        const n = wordCount(p.narrative);
        expect(n, `${f.id} ${p.window} ${p.branch}: ${n} words`).toBeGreaterThanOrEqual(200);
        expect(n, `${f.id} ${p.window} ${p.branch}: ${n} words`).toBeLessThanOrEqual(400);
        expect(p.dependencies.length).toBeGreaterThanOrEqual(1);
        for (const d of p.dependencies) expect(eventById.has(d), `${f.id} ${p.window} ${p.branch} -> ${d}`).toBe(true);
      }
  });
  it('capability indexes are non-decreasing with bands that contain the value', () => {
    for (const f of horizonFields)
      for (const s of SCENARIOS) {
        const pts = f.capabilityIndex[s];
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i]!;
          expect(p.low <= p.value && p.value <= p.high, `${f.id} ${s} ${p.year}`).toBe(true);
          if (i > 0) expect(p.value, `${f.id} ${s} ${p.year}`).toBeGreaterThanOrEqual(pts[i - 1]!.value);
        }
      }
  });
  it('convergences reference real fields and events', () => {
    expect(convergences.length).toBeGreaterThanOrEqual(6);
    for (const c of convergences) {
      for (const d of c.dependencies) expect(eventById.has(d), `${c.id} -> ${d}`).toBe(true);
    }
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mdx|md)$/.test(name)) out.push(p);
  }
  return out;
}

describe('update history', () => {
  const full = { epochs, events, forecastModels, takeoffScenarios, leadingIndicators, definitions, horizonFields, convergences };

  it('every update history is ordered, dated no later than the review date, and 10 to 80 words per entry', () => {
    const problems: string[] = [];
    for (const e of events) for (const p of updateProblems(e.updates, e.lastReviewed)) problems.push(`event ${e.id}: ${p}`);
    for (const i of leadingIndicators) for (const p of updateProblems(i.updates, i.asOf)) problems.push(`indicator ${i.id}: ${p}`);
    for (const m of forecastModels) for (const p of updateProblems(m.updates, m.lastReviewed)) problems.push(`model ${m.id}: ${p}`);
    for (const f of horizonFields) for (const p of updateProblems(f.updates, f.lastReviewed)) problems.push(`field ${f.id}: ${p}`);
    expect(problems, problems.slice(0, 20).join('\n')).toEqual([]);
  });
  it('sources named in an update are also listed on the record', () => {
    const missing: string[] = [];
    const check = (id: string, sources: Source[], updates?: { date: string; sources?: Source[] }[]) => {
      const keys = new Set(sources.map(sourceKey));
      for (const u of updates ?? []) for (const s of u.sources ?? []) if (!keys.has(sourceKey(s))) missing.push(`${id} ${u.date}: ${s.title}`);
    };
    for (const e of events) check(e.id, e.sources, e.updates);
    for (const i of leadingIndicators) check(i.id, i.sources, i.updates);
    for (const m of forecastModels) check(m.id, m.sources, m.updates);
    for (const f of horizonFields) check(f.id, [...f.sources, ...f.physicalLimits.flatMap((l) => l.sources), ...f.projections.flatMap((p) => p.sources)], f.updates);
    expect(missing, missing.slice(0, 20).join('\n')).toEqual([]);
  });
  it('the last four weekly refreshes are in the change log', () => {
    const dates = new Set(deriveChanges(full).map((c) => c.date));
    for (const d of ['2026-11-02', '2026-11-16', '2026-11-23', '2026-11-30']) expect(dates.has(d), d).toBe(true);
  });
  it('the change log, the metadata index and the feed agree', () => {
    const changes = deriveChanges(full);
    const meta = deriveMeta(full, '2026-12-01');
    const stats = deriveStats(full);
    expect(stats.latestRefresh?.date).toBe(changes[0]?.date);
    for (const e of meta.events.filter((m) => m.updated)) expect(changes.some((c) => c.kind === 'event' && c.id === e.id && c.date === e.updated), e.id).toBe(true);
    const feed = renderAtomFeed(changes);
    expect(feed.startsWith('<?xml')).toBe(true);
    expect((feed.match(/<entry>/g) ?? []).length).toBe(Math.min(60, changes.length));
    expect(feed).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
  });
});

describe('review queue', () => {
  const full = { epochs, events, forecastModels, takeoffScenarios, leadingIndicators, definitions, horizonFields, convergences };
  const pool = reviewPool(full);

  it('covers every record that the weekly refresh does not already re-check', () => {
    const rotating = events.filter((e) => !isAlwaysReviewed(e)).length;
    expect(pool.length).toBe(rotating + epochs.length + forecastModels.length + takeoffScenarios.length + definitions.length + horizonFields.length + convergences.length);
    expect(new Set(pool.map((p) => `${p.kind}:${p.id}`)).size).toBe(pool.length);
  });
  it('reviews every record within 26 weeks at the default slice size', () => {
    expect(weeksToCoverAll(pool, DEFAULT_SLICE)).toBeLessThanOrEqual(26);
  });
  it('takes the stalest records first and mixes kinds', () => {
    const slice = weeklySlice(pool);
    expect(slice.length).toBe(Math.min(DEFAULT_SLICE, pool.length));
    const oldest = [...pool].map((p) => p.reviewed).sort()[0];
    expect(slice[0]?.reviewed).toBe(oldest);
    for (const kind of ['model', 'field', 'epoch'] as const) expect(slice.filter((p) => p.kind === kind).length).toBeLessThanOrEqual(1);
    // A record reviewed today drops out of next week's slice.
    const next = weeklySlice(pool.map((p) => (slice.includes(p) ? { ...p, reviewed: '2099-01-01' } : p)));
    expect(next.some((p) => slice.some((s) => s.kind === p.kind && s.id === p.id))).toBe(false);
  });
});

describe('integrity', () => {
  it('no forbidden strings in src/data or src/content', () => {
    const root = resolve(process.cwd());
    const files = [...walk(join(root, 'src/data')), ...walk(join(root, 'src/content'))].filter(
      (f) => !f.endsWith('schema.ts') && !f.endsWith('constants.ts') && !f.includes('/generated/'),
    );
    expect(files.length).toBeGreaterThan(30);
    const hits: string[] = [];
    for (const f of files) {
      const lines = readFileSync(f, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const { label, pattern } of FORBIDDEN_PATTERNS)
          if (pattern.test(line)) hits.push(`${f.replace(root, '')}:${i + 1} ${label}`);
      });
    }
    expect(hits, hits.slice(0, 20).join('\n')).toEqual([]);
  });
  it('no em dash or en dash anywhere in the interface, the scripts or the docs', () => {
    const root = resolve(process.cwd());
    const dash = /[\u2013\u2014]/;
    const files = [...walk(join(root, 'src')), ...walk(join(root, 'scripts')), ...walk(join(root, 'docs'))].filter((f) => !f.includes('/generated/'));
    files.push(join(root, 'README.md'), join(root, 'CONTRIBUTING.md'), join(root, 'index.html'));
    const hits: string[] = [];
    for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => dash.test(line) && hits.push(`${f.replace(root, '')}:${i + 1}`));
    expect(hits, hits.slice(0, 20).join('\n')).toEqual([]);
  });
  it('every data file name matches the id of the record it holds', () => {
    // src/data/load.ts and the prerenderer find a record's chunk by stripping the numeric prefix.
    const names = (dir: string) => readdirSync(join(process.cwd(), 'src/data', dir)).filter((f) => /^\d+-/.test(f)).map((f) => f.replace(/^\d+-/, '').replace(/\.ts$/, '')).sort();
    expect(names('epochs')).toEqual(epochs.map((e) => e.id).sort());
    expect(names('horizon')).toEqual(horizonFields.map((f) => f.id).sort());
  });
  it('no more than 3 percent of fact-bearing records have empty sources', () => {
    const records: { id: string; sources: Source[] }[] = [
      ...epochs.map((e) => ({ id: `epoch:${e.id}`, sources: e.sources })),
      ...events.map((e) => ({ id: `event:${e.id}`, sources: e.sources })),
      ...forecastModels.map((m) => ({ id: `model:${m.id}`, sources: m.sources })),
      ...takeoffScenarios.map((s) => ({ id: `takeoff:${s.id}`, sources: s.sources })),
      ...leadingIndicators.map((s) => ({ id: `indicator:${s.id}`, sources: s.sources })),
      ...definitions.map((s) => ({ id: `definition:${s.id}`, sources: s.sources })),
      ...horizonFields.flatMap((f) => f.projections.map((p) => ({ id: `projection:${f.id}/${p.window}/${p.branch}`, sources: p.sources }))),
      ...convergences.map((c) => ({ id: `convergence:${c.id}`, sources: c.sources })),
    ];
    const empty = records.filter((r) => r.sources.length === 0);
    const ratio = records.length ? empty.length / records.length : 0;
    expect(ratio, `${empty.length} of ${records.length} empty: ${empty.map((r) => r.id).slice(0, 10).join(', ')}`).toBeLessThanOrEqual(0.03);
  });
  it('the atlas cites at least 400 distinct sources', () => {
    const all: Source[] = [
      ...epochs.flatMap((e) => e.sources),
      ...events.flatMap((e) => e.sources),
      ...forecastModels.flatMap((m) => m.sources),
      ...takeoffScenarios.flatMap((s) => s.sources),
      ...leadingIndicators.flatMap((s) => s.sources),
      ...definitions.flatMap((s) => s.sources),
      ...horizonFields.flatMap((f) => [...f.sources, ...f.physicalLimits.flatMap((p) => p.sources), ...f.projections.flatMap((p) => p.sources)]),
      ...convergences.flatMap((c) => c.sources),
    ];
    const distinct = new Set(all.map(sourceKey)).size;
    expect(distinct, `${distinct} distinct sources`).toBeGreaterThanOrEqual(400);
  });
});
