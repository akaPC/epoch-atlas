/**
 * Build-time validation. Fails the build on any invalid record.
 * The generated files are written by scripts/generate-data.ts.
 */
import {
  EpochSchema,
  TechEventSchema,
  ForecastModelSchema,
  HorizonFieldSchema,
  ConvergenceSchema,
  TakeoffScenarioSchema,
  LeadingIndicatorSchema,
  DefinitionSchema,
} from '../src/data/schema';
import {
  epochs,
  events,
  forecastModels,
  horizonFields,
  convergences,
  takeoffScenarios,
  leadingIndicators,
  definitions,
} from '../src/data/index';

let failures = 0;
function check<T>(label: string, schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } } }, items: T[], idOf: (t: T) => string) {
  for (const item of items) {
    const r = schema.safeParse(item);
    if (!r.success) {
      failures++;
      console.error(`[invalid ${label}] ${idOf(item)}`);
      for (const issue of r.error?.issues ?? []) console.error(`   ${issue.path.join('.')}: ${issue.message}`);
    }
  }
  console.log(`validated ${items.length} ${label}`);
}

check('epochs', EpochSchema, epochs, (e) => e.id);
check('events', TechEventSchema, events, (e) => e.id);
check('forecast models', ForecastModelSchema, forecastModels, (m) => m.id);
check('takeoff scenarios', TakeoffScenarioSchema, takeoffScenarios, (s) => s.id);
check('leading indicators', LeadingIndicatorSchema, leadingIndicators, (s) => s.id);
check('definitions', DefinitionSchema, definitions, (s) => s.id);
check('horizon fields', HorizonFieldSchema, horizonFields, (f) => f.id);
check('convergences', ConvergenceSchema, convergences, (c) => c.id);

if (failures > 0) {
  console.error(`${failures} invalid record(s)`);
  process.exit(1);
}
