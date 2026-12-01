import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SCENARIOS, type Scenario } from '@/data/constants';

interface ScenarioState {
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
}

const ScenarioContext = createContext<ScenarioState | null>(null);
const STORAGE_KEY = 'epoch-atlas:scenario';

const DEFAULT_SCENARIO: Scenario = 'moderate';

function readStored(): Scenario | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v && (SCENARIOS as readonly string[]).includes(v)) return v as Scenario;
  } catch {
    /* storage unavailable */
  }
  return null;
}

export function ScenarioProvider({ children }: { children: ReactNode }) {
  // Prerendered pages are built with the default scenario, so the first client render must
  // match it. The stored choice is applied right after hydration.
  const [scenario, setState] = useState<Scenario>(DEFAULT_SCENARIO);
  useEffect(() => {
    const stored = readStored();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after hydration
    if (stored && stored !== DEFAULT_SCENARIO) setState(stored);
  }, []);
  const setScenario = useCallback((s: Scenario) => {
    setState(s);
    try {
      window.localStorage.setItem(STORAGE_KEY, s);
    } catch {
      /* ignore */
    }
  }, []);
  const value = useMemo(() => ({ scenario, setScenario }), [scenario, setScenario]);
  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>;
}

export function useScenario(): ScenarioState {
  const ctx = useContext(ScenarioContext);
  if (!ctx) throw new Error('useScenario must be used inside ScenarioProvider');
  return ctx;
}
