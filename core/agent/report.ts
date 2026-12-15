import { FIXED_DT } from '../step';
import type { MetricsSummary, PlaytestReport, ScenarioResult, ScenarioSpec } from './types';

export function buildReport(
  title: string,
  specs: ScenarioSpec[],
  results: ScenarioResult[],
  wallMs: number,
): PlaytestReport {
  const wind = specs[0];
  const nonSailor = nonSailorAnswer(results);
  const sailorTrust = trustAnswer(results);
  return {
    title,
    windKn: wind?.windKn ?? 11,
    windSpeed: wind?.windSpeed ?? 5.66,
    steady: wind?.steady ?? true,
    waves: wind?.waves ?? false,
    dt: FIXED_DT,
    wallMs,
    scenarios: results,
    nonSailor,
    sailorTrust,
  };
}

export function reportMarkdown(report: PlaytestReport): string {
  const lines: string[] = [];
  lines.push(`# ${report.title}`);
  lines.push('');
  lines.push(
    `Headless play at 60 Hz fixed step (${report.dt.toFixed(5)} s), ${report.windKn} kn true wind ` +
      `(${report.windSpeed} m/s), ${report.steady ? 'steady wind' : 'gusty wind'}, ` +
      `${report.waves ? 'waves on' : 'waves off'}. ` +
      `Wall clock ${seconds(report.wallMs / 1000)} for every scenario below. ` +
      `Thresholds are the bars in the scenario file. A miss is left as a miss.`,
  );
  lines.push('');
  lines.push('| Scenario | Pilot | Mode | Result | Sim time | Key numbers |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const result of report.scenarios) {
    lines.push(
      `| ${result.title} | ${result.pilot} | ${result.assisted ? 'Assisted' : 'Manual'} | ${result.passed ? 'pass' : 'fail'} | ${seconds(result.metrics.time)} | ${keyNumbers(result)} |`,
    );
  }
  lines.push('');
  lines.push('## Findings');
  lines.push('');
  const failed = report.scenarios.filter((result) => !result.passed);
  if (failed.length === 0) {
    lines.push('Every scenario cleared its threshold.');
  } else {
    for (const result of failed) {
      lines.push(`- **${result.title}** (${result.id}): ${result.reasons.join('; ')}.`);
    }
  }
  lines.push('');
  lines.push('## Can a non-sailor sail in 10 minutes?');
  lines.push('');
  lines.push(report.nonSailor.pass ? '**Yes.**' : '**No.**');
  lines.push('');
  lines.push(report.nonSailor.text);
  lines.push('');
  lines.push('## Would a real sailor trust it to teach?');
  lines.push('');
  lines.push(report.sailorTrust.pass ? '**Yes.**' : '**Not yet.**');
  lines.push('');
  lines.push(report.sailorTrust.text);
  lines.push('');
  lines.push('## What each run measured');
  lines.push('');
  for (const result of report.scenarios) {
    lines.push(`### ${result.title}`);
    lines.push('');
    lines.push(result.description);
    lines.push('');
    lines.push(metricLine(result.metrics));
    if (!result.passed) {
      lines.push('');
      lines.push(`Fail: ${result.reasons.join('; ')}.`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function reportJson(report: PlaytestReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function nonSailorAnswer(results: ScenarioResult[]): { pass: boolean; text: string } {
  const novice = results.find((result) => result.id === 'novice-mark');
  if (!novice) {
    return { pass: false, text: 'The novice scenario did not run.' };
  }
  const m = novice.metrics;
  const where = m.reached
    ? `reached the mark in ${seconds(m.reachTime ?? m.time)}`
    : `finished ${m.closestM == null ? 'short' : `${m.closestM.toFixed(0)} m short`} after ${seconds(m.time)}`;
  const text =
    `The novice policy is a learner: about 0.4 s of helm delay, too much rudder, a wandering close-hauled angle, ` +
    `and the sheet left alone most of the time so Assisted can trim. They ${where}. ` +
    `Mean speed ${m.meanSpeedKn.toFixed(2)} kn, ${m.tacks} tacks, ${m.capsizes} capsizes, ` +
    `longest stop ${m.maxStuckSeconds.toFixed(1)} s. ` +
    `The limit is 10 simulated minutes, Assisted, steady 11 kn.`;
  return { pass: novice.passed, text };
}

function trustAnswer(results: ScenarioResult[]): { pass: boolean; text: string } {
  const need = ['upwind-beat', 'downwind-run', 'irons-escape', 'beam-reach', 'mob-drill'];
  const rows = need.map((id) => results.find((result) => result.id === id));
  const missing = need.filter((_id, index) => !rows[index]);
  const upwind = results.find((result) => result.id === 'upwind-beat');
  const beam = results.find((result) => result.id === 'beam-reach');
  const irons = results.find((result) => result.id === 'irons-escape');
  const down = results.find((result) => result.id === 'downwind-run');
  const mob = results.find((result) => result.id === 'mob-drill');
  const parts: string[] = [];
  if (upwind) {
    const tack =
      upwind.metrics.meanTackSeconds == null
        ? 'Tack length was not measured.'
        : `Tacks averaged ${upwind.metrics.meanTackSeconds.toFixed(1)} s and kept ${pct(upwind.metrics.meanTackKept)} of entry speed (a good one is about 4–5 s and about 60%).`;
    parts.push(
      `Upwind, realized VMG was ${upwind.metrics.realizedVmgUpKn.toFixed(2)} kn over ${upwind.metrics.tacks} tacks in ${seconds(upwind.metrics.time)}. ${tack}`,
    );
  }
  if (beam) {
    const speed = beam.metrics.settledSpeedKn ?? beam.metrics.meanSpeedKn;
    parts.push(`The beam reach settled at ${speed.toFixed(2)} kn against the 5.9 kn polar.`);
  }
  if (irons) {
    const at = irons.metrics.recoverAt;
    parts.push(
      at == null
        ? `In irons, Manual did not get the boat sailing inside the run (bow off ${irons.metrics.fellOffAt == null ? 'never' : `at ${irons.metrics.fellOffAt.toFixed(1)} s`}).`
        : `In irons, Manual was sailing at ${at.toFixed(1)} s (${(irons.metrics.recoverSpeedKn ?? 0).toFixed(2)} kn, ${(irons.metrics.recoverTwaDeg ?? 0).toFixed(0)}° off the wind) after backing the sail.`,
    );
  }
  if (down) {
    parts.push(
      `Downwind in Assisted: ${down.metrics.gybes} gybes, ${down.metrics.capsizes} capsizes, ${down.passed ? 'mark reached' : 'mark missed'}.`,
    );
  }
  if (mob) {
    parts.push(
      mob.metrics.mobPassed
        ? `The man-overboard drill was picked up in ${seconds(mob.metrics.mobSeconds)} with ${mob.metrics.mobFails} failed ${mob.metrics.mobFails === 1 ? 'attempt' : 'attempts'}.`
        : `The man-overboard drill was not completed (${mob.metrics.mobFails} failed attempts).`,
    );
  }
  const scenariosOk = rows.every((row) => row?.passed);
  const novice = results.find((result) => result.id === 'novice-mark');
  const monkey = results.find((result) => result.id === 'monkey-soak');
  if (upwind && upwind.metrics.meanTackKept != null && upwind.metrics.meanTackKept < 0.55) {
    parts.push(
      `That is shy of the 60% a clean tack keeps, so the tack is a demonstration of getting through the wind more than of a racing tack.`,
    );
  }
  if (novice && !novice.passed) {
    parts.push(
      `The novice result is the teaching problem: Assisted did not get a clumsy sailor to the mark, so this is not yet something to hand someone on their first afternoon.`,
    );
  }
  if (monkey && !monkey.passed) {
    parts.push(`The half-hour monkey also failed: ${monkey.reasons.join('; ')}.`);
  }
  if (missing.length) parts.push(`Missing scenarios: ${missing.join(', ')}.`);
  const pass = missing.length === 0 && scenariosOk && !!novice?.passed && (!monkey || monkey.passed);
  parts.push(
    pass
      ? 'A sailor could hand this to a beginner: the beat makes its VMG, the reach is near the polar, irons has a way out, a gybe in Assisted stays upright, the pickup works, and a clumsy sailor still reaches a mark.'
      : 'A sailor would not yet trust it to teach. The misses above are the reason.',
  );
  return { pass, text: parts.join(' ') };
}

function keyNumbers(result: ScenarioResult): string {
  const m = result.metrics;
  if (result.goal === 'beat' && result.pilot === 'novice') {
    return m.reached ? `mark ${seconds(m.reachTime)}` : `closest ${m.closestM?.toFixed(0) ?? '—'} m`;
  }
  if (result.goal === 'beat') {
    return `VMG ${m.realizedVmgUpKn.toFixed(2)} kn, ${m.tacks} tacks, kept ${pct(m.meanTackKept)}`;
  }
  if (result.goal === 'run') return `${m.gybes} gybes, ${m.capsizes} capsizes, ${m.reached ? 'mark' : 'no mark'}`;
  if (result.goal === 'irons') {
    return m.recoverAt == null ? `no recover, off ${m.fellOffAt == null ? '—' : `${m.fellOffAt.toFixed(1)} s`}` : `recover ${m.recoverAt.toFixed(1)} s`;
  }
  if (result.goal === 'reach') {
    const speed = m.settledSpeedKn ?? m.meanSpeedKn;
    return `${speed.toFixed(2)} kn vs 5.9 kn polar`;
  }
  if (result.goal === 'mob') return m.mobPassed ? `pickup ${seconds(m.mobSeconds)}` : `${m.mobFails} fails`;
  return `stuck ${m.maxStuckSeconds.toFixed(1)} s, ${m.nan ? 'NaN' : 'no NaN'}, ${m.capsizes} capsizes`;
}

function metricLine(m: MetricsSummary): string {
  const tack = m.meanTackSeconds == null ? 'no measured tack' : `tack ${m.meanTackSeconds.toFixed(1)} s, kept ${pct(m.meanTackKept)}`;
  return (
    `Speed mean ${m.meanSpeedKn.toFixed(2)} kn, max ${m.maxSpeedKn.toFixed(2)} kn. ` +
    `Heel mean ${m.meanAbsHeelDeg.toFixed(1)}°, max ${m.maxAbsHeelDeg.toFixed(1)}°. ` +
    `Leeway mean ${m.meanAbsLeewayDeg.toFixed(1)}°. ` +
    `AWA mean ${m.meanAbsAwaDeg.toFixed(0)}°, TWA mean ${m.meanAbsTwaDeg.toFixed(0)}°. ` +
    `VMG up ${m.realizedVmgUpKn.toFixed(2)} kn, down ${m.realizedVmgDownKn.toFixed(2)} kn. ` +
    `${m.tacks} tacks, ${m.gybes} gybes, ${tack}. ` +
    `${m.capsizes} capsizes. Longest stop ${m.maxStuckSeconds.toFixed(1)} s.`
  );
}

function pct(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${Math.round(value * 100)}%`;
}

function seconds(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value < 90) return `${value.toFixed(1)} s`;
  const min = Math.floor(value / 60);
  const rem = Math.round(value - min * 60);
  return `${min} min ${rem} s`;
}
