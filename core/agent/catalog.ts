import raw from '../data/playtest.json';
import type { PlaytestFile, ScenarioSpec } from './types';

export const PLAYTEST = raw as PlaytestFile;

export function scenarioById(id: string): ScenarioSpec {
  const found = PLAYTEST.scenarios.find((scenario) => scenario.id === id);
  if (!found) throw new Error(`Unknown playtest scenario ${id}`);
  return found;
}

export function fastScenarios(): ScenarioSpec[] {
  return PLAYTEST.scenarios.filter((scenario) => scenario.ci);
}
