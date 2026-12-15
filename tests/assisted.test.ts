import { describe, expect, it } from 'vitest';
import { ASSISTED } from '../core/assist';
import { scenarioById, runScenario } from '../core/agent';

describe('assisted aids', () => {
  it('names each aid in data so it can be switched off', () => {
    expect(ASSISTED.sheetTrim).toBe(true);
    expect(ASSISTED.tillerDamp).toBe(true);
    expect(ASSISTED.nogoGuard).toBe(true);
    expect(ASSISTED.tackHelper).toBe(true);
    expect(ASSISTED.markCue).toBe(true);
    expect(ASSISTED.markGuide).toBe(true);
    expect(ASSISTED.capsizeRight).toBe(true);
    expect(ASSISTED.capsizeRightSeconds).toBe(6);
  });

  it('gets the novice to the upwind mark inside 10 minutes', () => {
    const result = runScenario(scenarioById('novice-mark'));
    const m = result.metrics;
    expect(result.passed, `${result.reasons.join('; ')} vmg=${m.realizedVmgUpKn.toFixed(2)} closest=${m.closestM?.toFixed(1)} t=${m.time.toFixed(0)} tacks=${m.tacks} pos=${m.x.toFixed(0)},${m.y.toFixed(0)}`).toBe(true);
  });
});
