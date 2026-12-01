/**
 * On-demand loading of full records. Each epoch file, each field file, the forecasts
 * and the convergences become their own chunk under assets/data/, fetched the first
 * time a page needs them and kept by the service worker for offline reading.
 *
 * The read functions suspend while a chunk loads; callers sit inside a Suspense boundary.
 * They are not hooks, so they may be called after an early return.
 */
import type { Convergence, Epoch, HorizonField, TechEvent, TechEventInput } from './schema';
import type { ChangeEntry, Citation } from './meta-types';
import { read } from '@/lib/resource';

type EpochModule = { epoch: Epoch; events: TechEventInput[] };
type FieldModule = { field: HorizonField };

const epochModules = import.meta.glob<EpochModule>('./epochs/*.ts');
const fieldModules = import.meta.glob<FieldModule>('./horizon/[0-9]*.ts');

/** './epochs/04-iron-age-classical.ts' becomes 'iron-age-classical'. */
const idFromPath = (path: string) => path.replace(/^.*\/\d+-/, '').replace(/\.ts$/, '');

const epochLoaders = new Map(Object.entries(epochModules).map(([path, load]) => [idFromPath(path), load]));
const fieldLoaders = new Map(Object.entries(fieldModules).map(([path, load]) => [idFromPath(path), load]));

export interface EpochData {
  epoch: Epoch;
  events: TechEvent[];
}

async function loadEpoch(epochId: string): Promise<EpochData> {
  const load = epochLoaders.get(epochId);
  if (!load) throw new Error(`No data module for epoch "${epochId}"`);
  const mod = await load();
  // Apply the one schema default by hand so the validation library stays out of the client bundle.
  const events = mod.events.map((e) => ({ ...e, verification: e.verification ?? 'established' }) as TechEvent);
  return { epoch: mod.epoch, events };
}

async function loadField(fieldId: string): Promise<HorizonField> {
  const load = fieldLoaders.get(fieldId);
  if (!load) throw new Error(`No data module for field "${fieldId}"`);
  return (await load()).field;
}

const loadForecasts = () =>
  import('./forecasts/index').then((m) => ({
    forecastModels: [...m.forecastModels].sort((a, b) => a.index - b.index),
    takeoffScenarios: m.takeoffScenarios,
    leadingIndicators: m.leadingIndicators,
    definitions: m.definitions,
  }));
const loadConvergences = (): Promise<Convergence[]> => import('./horizon/convergences').then((m) => m.convergences);
const loadCitations = (): Promise<Citation[]> => import('./generated/citations').then((m) => m.default);
const loadChanges = (): Promise<ChangeEntry[]> => import('./generated/changes').then((m) => m.default);

export const hasEpoch = (epochId: string) => epochLoaders.has(epochId);
export const hasField = (fieldId: string) => fieldLoaders.has(fieldId);

export const readEpoch = (epochId: string): EpochData => read(`epoch:${epochId}`, () => loadEpoch(epochId));
export const readField = (fieldId: string): HorizonField => read(`field:${fieldId}`, () => loadField(fieldId));
export const readForecasts = () => read('forecasts', loadForecasts);
export const readConvergences = (): Convergence[] => read('convergences', loadConvergences);
export const readCitations = (): Citation[] => read('citations', loadCitations);
export const readChanges = (): ChangeEntry[] => read('changes', loadChanges);
