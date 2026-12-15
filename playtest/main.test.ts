import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYTEST, playtestReport, reportJson, reportMarkdown } from '../core/agent';

describe('playtest report', () => {
  it('writes report.json and report.md for every scenario', () => {
    const report = playtestReport(PLAYTEST.title, PLAYTEST.scenarios);
    const dir = import.meta.dirname;
    writeFileSync(join(dir, 'report.json'), reportJson(report));
    writeFileSync(join(dir, 'report.md'), reportMarkdown(report));
    expect(report.scenarios.map((scenario) => scenario.id)).toEqual(PLAYTEST.scenarios.map((scenario) => scenario.id));
    expect(report.wallMs).toBeLessThan(120_000);
    const md = reportMarkdown(report);
    expect(md).toContain('## Can a non-sailor sail in 10 minutes?');
    expect(md).toContain('## Would a real sailor trust it to teach?');
    expect(md).toContain('| Upwind beat |');
    expect(md).toContain('| Monkey, 30 minutes |');
  });
});
