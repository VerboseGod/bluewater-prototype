import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYTEST, fastScenarios, runScenario } from '../core/agent';
import { reportMarkdown } from '../core/agent/report';
import { playtestReport } from '../core/agent/run';

describe('playtest scenarios', () => {
  const schema = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'core/schemas/playtest.schema.json'), 'utf8')) as {
    required?: string[];
  };

  it('keeps a schema beside the scenario file', () => {
    expect(schema.required?.length).toBeGreaterThan(0);
    for (const key of schema.required ?? []) expect(PLAYTEST).toHaveProperty(key);
    const ids = PLAYTEST.scenarios.map((scenario) => scenario.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PLAYTEST.scenarios.some((scenario) => scenario.tier === 'full')).toBe(true);
    expect(fastScenarios().every((scenario) => scenario.ci)).toBe(true);
  });

  for (const spec of fastScenarios()) {
    it(
      spec.id,
      () => {
        const result = runScenario(spec);
        expect(result.passed, `${spec.id}: ${result.reasons.join('; ')} | ${brief(result)}`).toBe(true);
      },
      spec.duration > 120 ? 60_000 : 30_000,
    );
  }

  it('says whether a learner can sail and whether a sailor would trust it', () => {
    const report = playtestReport(PLAYTEST.title, fastScenarios().filter((scenario) => scenario.id === 'irons-escape'));
    const md = reportMarkdown(report);
    expect(md).toContain('## Can a non-sailor sail in 10 minutes?');
    expect(md).toContain('## Would a real sailor trust it to teach?');
  });
});

function brief(result: ReturnType<typeof runScenario>): string {
  const m = result.metrics;
  return [
    `t=${m.time.toFixed(1)}`,
    `vmg=${m.realizedVmgUpKn.toFixed(2)}`,
    `speed=${m.meanSpeedKn.toFixed(2)}/${(m.settledSpeedKn ?? 0).toFixed(2)}`,
    `tacks=${m.tacks}`,
    `gybes=${m.gybes}`,
    `caps=${m.capsizes}`,
    `stuck=${m.maxStuckSeconds.toFixed(1)}`,
    `recover=${m.recoverAt ?? '—'}`,
    `closest=${m.closestM?.toFixed(1) ?? '—'}`,
    `mob=${m.mobPassed}`,
    `pos=${m.x.toFixed(0)},${m.y.toFixed(0)}`,
  ].join(' ');
}
