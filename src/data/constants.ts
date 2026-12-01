/**
 * Plain constants and helpers shared by the data contract and the client.
 *
 * This file must not import the validation library: the client bundle imports its
 * runtime values from here, while src/data/schema.ts (which builds the Zod schemas)
 * is imported by the client for types only.
 */

export const ATLAS_PRESENT_YEAR = 2026;

export const DOMAINS = [
  'energy',
  'materials',
  'information',
  'computation',
  'biology-medicine',
  'transportation',
  'agriculture',
  'weapons-security',
  'communication',
  'space',
  'manufacturing',
] as const;
export type Domain = (typeof DOMAINS)[number];

export const DOMAIN_LABELS: Record<Domain, string> = {
  energy: 'Energy',
  materials: 'Materials',
  information: 'Information',
  computation: 'Computation',
  'biology-medicine': 'Biology and Medicine',
  transportation: 'Transportation',
  agriculture: 'Agriculture',
  'weapons-security': 'Weapons and Security',
  communication: 'Communication',
  space: 'Space',
  manufacturing: 'Manufacturing',
};

export const PRECISIONS = ['exact', 'year', 'decade', 'century', 'millennium', 'estimated'] as const;
export type Precision = (typeof PRECISIONS)[number];

/** Arrival year percentiles. Values above NEVER_YEAR are rendered as "beyond 2200 or never". */
export const NEVER_YEAR = 2200;

export const SCENARIOS = ['slow', 'moderate', 'fast'] as const;
export type Scenario = (typeof SCENARIOS)[number];

export const SCENARIO_LABELS: Record<Scenario, { name: string; branch: string; accent: 'cyan' | 'amber' | 'red' }> = {
  slow: { name: 'Slow takeoff', branch: 'Baseline', accent: 'cyan' },
  moderate: { name: 'Moderate takeoff', branch: 'Accelerated', accent: 'amber' },
  fast: { name: 'Fast takeoff', branch: 'Discontinuous', accent: 'red' },
};

export const HORIZON_FIELD_IDS = [
  'compute-ai',
  'energy',
  'biotech-longevity',
  'medicine-neurotech',
  'materials-nano',
  'space-launch',
  'robotics-manufacturing',
  'transportation',
  'agriculture-food',
  'communication-networks',
  'climate-engineering',
  'quantum',
  'weapons-security',
  'governance-economy',
] as const;
export type HorizonFieldId = (typeof HORIZON_FIELD_IDS)[number];

export const WINDOWS = ['2026-2030', '2030-2040', '2040-2060', '2060-2090', '2090-2126'] as const;
export type Window = (typeof WINDOWS)[number];

export const WINDOW_BOUNDS: Record<Window, [number, number]> = {
  '2026-2030': [2026, 2030],
  '2030-2040': [2030, 2040],
  '2040-2060': [2040, 2060],
  '2060-2090': [2060, 2090],
  '2090-2126': [2090, 2126],
};

export const FORBIDDEN_PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: 'TODO', pattern: /\bTODO\b/ },
  { label: 'lorem', pattern: /lorem/i },
  { label: 'placeholder', pattern: /placeholder/i },
  { label: 'coming soon', pattern: /coming soon/i },
  { label: 'TBD', pattern: /\bTBD\b/ },
  { label: 'em dash', pattern: /\u2014/ },
  { label: 'en dash', pattern: /\u2013/ },
];

/** Count words the way the quality gates do. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Normalized key used to deduplicate sources across the atlas. */
export function sourceKey(s: { author: string; title: string; year: number; publisher?: string; url?: string }): string {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return `${norm(s.author)}|${norm(s.title)}|${s.year}`;
}

/**
 * Rules for a record's update history, shared by the authoring checkers and the quality
 * gates. Entries are appended, oldest first, one per refresh that changed the record.
 * `reviewed` is the record's lastReviewed (events) or asOf (indicators) date.
 */
export function updateProblems(updates: { date: string; summary: string }[] | undefined, reviewed: string): string[] {
  const problems: string[] = [];
  if (!updates) return problems;
  updates.forEach((u, i) => {
    const words = wordCount(u.summary);
    if (words < 10 || words > 80) problems.push(`update ${u.date} summary is ${words} words (need 10 to 80)`);
    if (i > 0 && u.date <= updates[i - 1]!.date) problems.push(`update ${u.date} is not later than the entry before it (append oldest first, one per date)`);
  });
  const last = updates[updates.length - 1];
  if (last && last.date > reviewed) problems.push(`latest update ${last.date} is later than the review date ${reviewed}`);
  return problems;
}

/** Record types that carry an update history and appear in the change log. */
export const CHANGE_KINDS = ['event', 'indicator', 'model', 'field'] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];
export const CHANGE_KIND_LABELS: Record<ChangeKind, { label: string; plural: string; accent: 'cyan' | 'amber' | 'red' }> = {
  event: { label: 'Event', plural: 'Events', accent: 'cyan' },
  indicator: { label: 'Leading indicator', plural: 'Leading indicators', accent: 'amber' },
  model: { label: 'Forecast model', plural: 'Forecast models', accent: 'amber' },
  field: { label: 'Horizon field', plural: 'Horizon fields', accent: 'red' },
};
