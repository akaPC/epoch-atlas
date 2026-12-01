/**
 * Shapes of the generated metadata index (src/data/generated/meta.ts).
 *
 * The index carries everything the lists, the timeline, the dependency graph and the
 * cross-links need, and none of the long prose. Full records are loaded on demand
 * through src/data/load.ts.
 */
import type { ChangeKind } from './constants';
import type { Confidence, Domain, EventDate, HorizonFieldId, Scenario, Window } from './schema';

export type { ChangeKind };

export interface EventMeta {
  id: string;
  epochId: string;
  date: EventDate;
  title: string;
  summary: string;
  prerequisites: string[];
  consequences: string[];
  significance: number;
  domains: Domain[];
  /** Present only while the historical record is still forming. */
  developing?: true;
  /** Date of the latest entry in the record's update history, if it has one. */
  updated?: string;
}

export interface EpochMeta {
  id: string;
  index: number;
  name: string;
  code: string;
  startYear: number;
  endYear: number;
  span: string;
  /** Opening of the thesis, cut at a sentence boundary, for index cards. */
  thesisLede: string;
  lastReviewed: string;
}

export interface ProjectionMeta {
  window: Window;
  branch: Scenario;
  headline: string;
  dependencies: string[];
  confidence: Confidence;
}

export interface FieldMeta {
  id: HorizonFieldId;
  index: number;
  name: string;
  code: string;
  summary: string;
  lastReviewed: string;
  /** Capability index value at the end of the horizon (2126) for each branch. */
  finalIndex: Record<Scenario, number>;
  projections: ProjectionMeta[];
}

export interface TakeoffMeta {
  id: Scenario;
  name: string;
  probability: number;
  summary: string;
}

export interface ConvergenceMeta {
  id: string;
  name: string;
  fieldIds: HorizonFieldId[];
  decade: Record<Scenario, number>;
}

export interface AtlasMeta {
  /** Records updated on or after this date (30 days before the build) carry an "updated" marker. */
  recentSince: string;
  epochs: EpochMeta[];
  events: EventMeta[];
  fields: FieldMeta[];
  takeoff: TakeoffMeta[];
  convergences: ConvergenceMeta[];
}

/** One deduplicated source with back-links, for the Sources page. */
export interface Citation {
  key: string;
  source: { author: string; title: string; publisher: string; year: number; url?: string };
  citedBy: { label: string; route: string }[];
}

export interface AtlasStats {
  epochs: number;
  events: number;
  forecastModels: number;
  projections: number;
  sources: number;
  fields: number;
  /** Source entries (not deduplicated) and how many of them carry a URL. */
  sourceEntries: number;
  sourceEntriesWithUrl: number;
  /** Month of the most recent review in the atlas, for example "November 2026". */
  presentLabel: string;
  /** The most recent refresh that changed records, for the home page. */
  latestRefresh: { date: string; count: number; items: { kind: ChangeKind; title: string; route: string }[] } | null;
}

/** One update to one record, flattened for the Recent changes page and the feed. */
export interface ChangeEntry {
  date: string;
  kind: ChangeKind;
  id: string;
  title: string;
  route: string;
  summary: string;
}
