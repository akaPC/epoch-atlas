/**
 * Pure derivations from the full atlas data. Used by scripts/generate-data.ts to
 * write the generated metadata index, the citation list and the stats, and by tests.
 * Nothing in the client bundle imports this file.
 */
import {
  CHANGE_KINDS,
  sourceKey,
  type Convergence,
  type Definition,
  type Epoch,
  type ForecastModel,
  type HorizonField,
  type LeadingIndicator,
  type Scenario,
  type Source,
  type TakeoffScenario,
  type TechEvent,
} from './schema';
import type { AtlasMeta, AtlasStats, ChangeEntry, Citation } from './meta-types';

export interface FullAtlas {
  epochs: Epoch[];
  events: TechEvent[];
  forecastModels: ForecastModel[];
  takeoffScenarios: TakeoffScenario[];
  leadingIndicators: LeadingIndicator[];
  definitions: Definition[];
  horizonFields: HorizonField[];
  convergences: Convergence[];
}

/** First sentences of a text up to a character budget, cut at a sentence boundary. */
export function lede(text: string, budget = 420): string {
  const first = text.split(/\n\s*\n/)[0]?.trim() ?? '';
  if (first.length <= budget) return first;
  const cut = first.slice(0, budget);
  const stop = cut.lastIndexOf('. ');
  return stop > 120 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}.`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** ISO date `days` before `today` (UTC). */
export function daysBefore(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/** Every update to every record, newest first, then by title. */
export function deriveChanges(a: FullAtlas): ChangeEntry[] {
  const out: ChangeEntry[] = [];
  for (const e of a.events)
    for (const u of e.updates ?? []) out.push({ date: u.date, kind: 'event', id: e.id, title: e.title, route: `/record/events/${e.id}`, summary: u.summary });
  for (const i of a.leadingIndicators)
    for (const u of i.updates ?? []) out.push({ date: u.date, kind: 'indicator', id: i.id, title: i.name, route: `/threshold#indicator-${i.id}`, summary: u.summary });
  for (const m of a.forecastModels)
    for (const u of m.updates ?? []) out.push({ date: u.date, kind: 'model', id: m.id, title: m.name, route: `/threshold#model-${m.id}`, summary: u.summary });
  for (const f of a.horizonFields)
    for (const u of f.updates ?? []) out.push({ date: u.date, kind: 'field', id: f.id, title: f.name, route: `/horizon/fields/${f.id}`, summary: u.summary });
  return out.sort((x, y) => y.date.localeCompare(x.date) || CHANGE_KINDS.indexOf(x.kind) - CHANGE_KINDS.indexOf(y.kind) || x.title.localeCompare(y.title));
}

export function deriveMeta(a: FullAtlas, today: string): AtlasMeta {
  const finalIndex = (f: HorizonField, s: Scenario) => f.capabilityIndex[s][f.capabilityIndex[s].length - 1]?.value ?? 0;
  return {
    recentSince: daysBefore(today, 30),
    epochs: [...a.epochs]
      .sort((x, y) => x.index - y.index)
      .map((e) => ({
        id: e.id,
        index: e.index,
        name: e.name,
        code: e.code,
        startYear: e.startYear,
        endYear: e.endYear,
        span: e.span,
        thesisLede: lede(e.thesis),
        lastReviewed: e.lastReviewed,
      })),
    events: [...a.events]
      .sort((x, y) => x.date.year - y.date.year || x.title.localeCompare(y.title))
      .map((e) => ({
        id: e.id,
        epochId: e.epochId,
        date: e.date,
        title: e.title,
        summary: e.summary,
        prerequisites: e.prerequisites,
        consequences: e.consequences,
        significance: e.significance,
        domains: e.domains,
        ...(e.verification === 'developing' ? { developing: true as const } : {}),
        ...(e.updates?.length ? { updated: e.updates[e.updates.length - 1]!.date } : {}),
      })),
    fields: [...a.horizonFields]
      .sort((x, y) => x.index - y.index)
      .map((f) => ({
        id: f.id,
        index: f.index,
        name: f.name,
        code: f.code,
        summary: f.summary,
        lastReviewed: f.lastReviewed,
        finalIndex: { slow: finalIndex(f, 'slow'), moderate: finalIndex(f, 'moderate'), fast: finalIndex(f, 'fast') },
        projections: f.projections.map((p) => ({
          window: p.window,
          branch: p.branch,
          headline: p.headline,
          dependencies: p.dependencies,
          confidence: p.confidence,
        })),
      })),
    takeoff: a.takeoffScenarios.map((t) => ({ id: t.id, name: t.name, probability: t.probability, summary: t.summary })),
    convergences: a.convergences.map((c) => ({ id: c.id, name: c.name, fieldIds: c.fieldIds, decade: c.decade })),
  };
}

/** Every source entry in the atlas, with the record that cites it. */
export function allSourceEntries(a: FullAtlas): { source: Source; label: string; route: string }[] {
  const out: { source: Source; label: string; route: string }[] = [];
  const add = (sources: Source[], label: string, route: string) => sources.forEach((source) => out.push({ source, label, route }));
  for (const e of a.epochs) add(e.sources, `Epoch: ${e.name}`, `/record/epochs/${e.id}`);
  for (const e of a.events) add(e.sources, e.title, `/record/events/${e.id}`);
  for (const m of a.forecastModels) add(m.sources, `Model: ${m.name}`, `/threshold#model-${m.id}`);
  for (const t of a.takeoffScenarios) add(t.sources, `Takeoff: ${t.name}`, '/threshold#takeoff');
  for (const i of a.leadingIndicators) add(i.sources, `Indicator: ${i.name}`, '/threshold#indicators');
  for (const d of a.definitions) add(d.sources, `Definition: ${d.term}`, '/threshold#definitions');
  for (const f of a.horizonFields) {
    add(f.sources, `Field: ${f.name}`, `/horizon/fields/${f.id}`);
    for (const l of f.physicalLimits) add(l.sources, `Limit: ${l.name} (${f.name})`, `/horizon/fields/${f.id}`);
    for (const p of f.projections) add(p.sources, `${f.name} ${p.window} ${p.branch}`, `/horizon/fields/${f.id}?window=${p.window}`);
  }
  for (const c of a.convergences) add(c.sources, `Convergence: ${c.name}`, `/horizon/convergence#${c.id}`);
  return out;
}

/** Sources deduplicated by author, title and year, sorted by author, with back-links. */
export function deriveCitations(a: FullAtlas): Citation[] {
  const map = new Map<string, Citation>();
  for (const { source, label, route } of allSourceEntries(a)) {
    const key = sourceKey(source);
    let c = map.get(key);
    if (!c) {
      c = { key, source, citedBy: [] };
      map.set(key, c);
    } else if (!c.source.url && source.url) {
      c.source = source;
    }
    if (!c.citedBy.some((b) => b.route === route)) c.citedBy.push({ label, route });
  }
  return Array.from(map.values()).sort((x, y) => x.source.author.localeCompare(y.source.author) || x.source.year - y.source.year);
}

export function deriveStats(a: FullAtlas): AtlasStats {
  const entries = allSourceEntries(a);
  const changes = deriveChanges(a);
  const latestDate = changes[0]?.date;
  const latest = changes.filter((c) => c.date === latestDate);
  // The record's present is the latest review of an event or an indicator, not of a rotating older record.
  const reviewed = [...a.events.filter((e) => e.verification === 'developing').map((e) => e.lastReviewed), ...a.leadingIndicators.map((i) => i.asOf)].sort().pop() ?? '2026-09-04';
  return {
    epochs: a.epochs.length,
    events: a.events.length,
    forecastModels: a.forecastModels.length,
    projections: a.horizonFields.reduce((n, f) => n + f.projections.length, 0),
    sources: new Set(entries.map((e) => sourceKey(e.source))).size,
    fields: a.horizonFields.length,
    sourceEntries: entries.length,
    sourceEntriesWithUrl: entries.filter((e) => e.source.url).length,
    presentLabel: `${MONTHS[Number(reviewed.slice(5, 7)) - 1]} ${reviewed.slice(0, 4)}`,
    latestRefresh: latestDate ? { date: latestDate, count: latest.length, items: latest.slice(0, 6).map(({ kind, title, route }) => ({ kind, title, route })) } : null,
  };
}
