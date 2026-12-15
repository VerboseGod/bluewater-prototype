import { beginMob, stepMob, type MobBoat, type MobState } from '../mob';
import { controlsFromBoat, neutralInput, type BoatInput } from '../input';
import { FIXED_DT } from '../step';
import { Simulation, type Controls } from '../sim/sim';
import { freshAssist, applyAssisted, type AssistMemory } from './assist';
import { expertPilot, freshExpert, type ExpertMemory } from './expert';
import { judge, observe, openMetrics, summarize } from './metrics';
import { freshMonkey, monkeyPilot, type MonkeyMemory } from './monkey';
import { freshNovice, novicePilot, type NoviceMemory } from './novice';
import type { AgentView, PlaytestReport, ScenarioResult, ScenarioSpec } from './types';
import { viewOf } from './view';
import { buildReport } from './report';

const STILL: Controls = { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0, moveIn: 0 };

interface PilotState {
  expert?: ExpertMemory;
  novice?: NoviceMemory;
  monkey?: MonkeyMemory;
}

/**
 * Headless play. One fixed tick is the same `BoatInput` the gamepad path
 * produces, applied with `controlsFromBoat` and `Simulation.step`. No render,
 * no wait, so a minute of sailing is a few thousand ticks.
 */
export function runScenario(spec: ScenarioSpec): ScenarioResult {
  const started = now();
  const sim = createSim(spec);
  const metrics = openMetrics(spec, sim.x, sim.y, sim.wind.baseFrom);
  let pilot = createPilot(spec);
  let assist: AssistMemory = freshAssist();
  let mob: MobState | null = null;
  if (spec.goal === 'mob') mob = beginMob(mobBoat(sim, false, spec.assisted));
  let input: BoatInput = neutralInput();
  const limit = Math.ceil(spec.duration / FIXED_DT) + 5;
  for (let i = 0; i < limit && sim.time < spec.duration; i++) {
    const view = viewOf(sim.snapshot);
    const decision = stepPilot(spec, pilot, view, mob, FIXED_DT);
    pilot = decision.state;
    const assisted = spec.assisted
      ? applyAssisted(decision.input, view, assist, FIXED_DT, spec.goal === 'beat' ? spec.mark ?? null : null)
      : { input: decision.input, memory: assist };
    assist = assisted.memory;
    input = assisted.input;
    sim.step(FIXED_DT, controlsFromBoat(input));
    if (mob && mob.phase !== 'done') mob = stepMob(mob, mobBoat(sim, !!input.pressA, spec.assisted), FIXED_DT);
    observe(metrics, sim.snapshot, input);
    if (metrics.nan) break;
    if (spec.goal === 'irons' && metrics.recoverAt != null) break;
    if (spec.goal !== 'mob' && metrics.reached && spec.pass.reachMark) break;
    if (mob?.passed) break;
  }
  const summary = summarize(
    metrics,
    sim.marks.filter((mark) => mark.type === 'tack').length,
    sim.marks.filter((mark) => mark.type === 'gybe').length,
    sim.capsizeCount,
    sim.bestVmgUp,
    sim.bestVmgDown,
    {
      passed: !!mob?.passed,
      seconds: mob?.passed ? mob.doneAt : null,
      fails: mob?.fails ?? 0,
    },
  );
  const reasons = judge(spec.pass, summary);
  return {
    id: spec.id,
    title: spec.title,
    description: spec.description,
    pilot: spec.pilot,
    goal: spec.goal,
    assisted: spec.assisted,
    ci: spec.ci,
    passed: reasons.length === 0,
    reasons,
    wallMs: now() - started,
    metrics: summary,
  };
}

export function runAll(scenarios: ScenarioSpec[]): ScenarioResult[] {
  return scenarios.map((spec) => runScenario(spec));
}

export function playtestReport(title: string, scenarios: ScenarioSpec[]): PlaytestReport {
  const started = now();
  const results = runAll(scenarios);
  return buildReport(title, scenarios, results, now() - started);
}

function createSim(spec: ScenarioSpec): Simulation {
  const sim = new Simulation({
    windSpeed: spec.windSpeed,
    windFrom: spec.windFrom,
    steady: spec.steady,
    waves: spec.waves,
    assisted: spec.assisted,
    x: spec.start.x ?? 0,
    y: spec.start.y ?? 0,
    heading: spec.start.mode === 'irons' ? spec.windFrom : 0,
    sheet: spec.start.mode === 'irons' ? 0.05 : 0.2,
    vx: 0,
    vy: 0,
  });
  if (spec.start.mode !== 'irons') {
    sim.placeCourse(spec.start.twaDeg ?? 90, spec.start.speedKn ?? 0, spec.start.sign ?? 1);
    sim.x = spec.start.x ?? 0;
    sim.y = spec.start.y ?? 0;
  }
  sim.assisted = spec.assisted;
  sim.step(FIXED_DT, STILL);
  return sim;
}

function createPilot(spec: ScenarioSpec): PilotState {
  if (spec.pilot === 'novice') return { novice: freshNovice(spec) };
  if (spec.pilot === 'monkey') return { monkey: freshMonkey(spec) };
  const sign = spec.start.sign ?? 1;
  return { expert: freshExpert(sign, spec.goal === 'irons' ? 'irons' : 'sail') };
}

function stepPilot(
  spec: ScenarioSpec,
  state: PilotState,
  view: AgentView,
  mob: MobState | null,
  dt: number,
): { state: PilotState; input: BoatInput } {
  if (state.novice) {
    const stepped = novicePilot(state.novice, view, spec, mob, dt);
    return { state: { novice: stepped.memory }, input: stepped.input };
  }
  if (state.monkey) {
    const stepped = monkeyPilot(state.monkey, view, spec, mob, dt);
    return { state: { monkey: stepped.memory }, input: stepped.input };
  }
  const expert = state.expert ?? freshExpert();
  const stepped = expertPilot(expert, view, spec, mob, dt);
  return { state: { expert: stepped.memory }, input: stepped.input };
}

function mobBoat(sim: Simulation, pressA: boolean, assisted: boolean): MobBoat {
  const snap = sim.snapshot;
  return {
    x: snap.x,
    y: snap.y,
    heading: snap.heading,
    speed: snap.speed,
    twa: snap.twa,
    windFrom: snap.windFrom,
    pressA,
    assisted,
  };
}

function now(): number {
  return Date.now();
}
