import { describe, expect, it } from 'vitest';
import { glossFor, LESSONS } from '../core/learn/model';
import { wrapPi } from '../core/sim/math';
import { NEUTRAL, Simulation, type Controls } from '../core/sim/sim';
import {
  RECOVERY,
  beginRecovery,
  recoveryGloss,
  recoveryLine,
  stepRecovery,
  type Recovery,
  type RecoveryCommand,
} from '../core/recovery';

const still: RecoveryCommand = { holdA: false, pressA: false, stickY: 0, assisted: false };
const holdA: RecoveryCommand = { ...still, holdA: true };
const pull: RecoveryCommand = { ...still, stickY: 1 };

function go(state: Recovery, cmd: RecoveryCommand, seconds: number): Recovery {
  return stepRecovery(state, cmd, seconds).recovery;
}

describe('capsize recovery', () => {
  it('keeps the prompt lines in data', () => {
    expect(recoveryLine('swim')).toBe('Capsized. Hold A to climb onto the centreboard.');
    expect(recoveryGloss('swim')).toBe('Centreboard = the fin under the boat');
    expect(recoveryLine('lift')).toBe(RECOVERY.lines.lift);
    expect(recoveryLine('in')).toBe('Climb back in: press A.');
    expect(RECOVERY.boardSeconds).toBeGreaterThan(1);
    expect(RECOVERY.boardSeconds).toBeLessThan(2);
    expect(RECOVERY.liftSeconds).toBeGreaterThanOrEqual(2);
    expect(RECOVERY.liftSeconds).toBeLessThanOrEqual(3);
    expect(RECOVERY.sinkSeconds).toBeGreaterThan(RECOVERY.liftSeconds);
    expect(RECOVERY.assistFallbackSeconds).toBe(20);
    expect(RECOVERY.boardSecondsAssist).toBeLessThan(RECOVERY.boardSeconds);
    expect(RECOVERY.liftSecondsAssist).toBeLessThan(RECOVERY.liftSeconds);
  });

  it('climbs on, lifts, comes upright, and climbs back in', () => {
    let state = beginRecovery();
    state = go(state, holdA, RECOVERY.boardSeconds - 0.2);
    expect(state.phase).toBe('swim');
    expect(state.board).toBeLessThan(1);
    state = go(state, holdA, 0.25);
    expect(state.phase).toBe('lift');
    expect(state.board).toBe(1);

    state = go(state, pull, RECOVERY.liftSeconds - 0.3);
    expect(state.phase).toBe('lift');
    expect(state.lift).toBeGreaterThan(0.5);
    expect(state.lift).toBeLessThan(1);
    const up = stepRecovery(state, pull, 0.4);
    expect(up.righted).toBe(true);
    expect(up.aboard).toBe(false);
    expect(up.recovery.phase).toBe('in');
    expect(up.recovery.lift).toBe(1);

    const back = stepRecovery(up.recovery, { ...still, pressA: true }, 1 / 60);
    expect(back.aboard).toBe(true);
    expect(back.righted).toBe(false);
    expect(back.recovery.phase).toBe('sailing');
  });

  it('sinks the mast back slowly if the stick is released early', () => {
    let state = go(beginRecovery(), holdA, RECOVERY.boardSeconds);
    expect(state.phase).toBe('lift');
    state = go(state, pull, 1.2);
    const lifted = state.lift;
    expect(lifted).toBeGreaterThan(0.3);
    expect(lifted).toBeLessThan(1);
    state = go(state, still, 1.2);
    expect(state.phase).toBe('lift');
    expect(state.lift).toBeLessThan(lifted);
    expect(state.lift).toBeGreaterThan(0);
    expect(lifted - state.lift).toBeLessThan(lifted);
  });

  it('does not board if A is released early', () => {
    let state = go(beginRecovery(), holdA, 1);
    expect(state.phase).toBe('swim');
    state = go(state, still, 1);
    expect(state.phase).toBe('swim');
    expect(state.board).toBe(0);
  });

  it('auto-rights an assisted boat after 6 s without recovery progress, and not before', () => {
    const idle: RecoveryCommand = { ...still, assisted: true };
    const waiting = stepRecovery(beginRecovery(), idle, 5.9);
    expect(waiting.recovery.phase).toBe('swim');
    expect(waiting.righted).toBe(false);
    expect(waiting.assistedRight).toBe(false);
    const fallen = stepRecovery(waiting.recovery, idle, 0.2);
    expect(fallen.righted).toBe(true);
    expect(fallen.aboard).toBe(true);
    expect(fallen.assistedRight).toBe(true);
    expect(fallen.recovery.phase).toBe('sailing');

    const climbing = stepRecovery(beginRecovery(), { ...idle, holdA: true }, 2);
    expect(climbing.assistedRight).toBe(false);
    expect(climbing.recovery.phase).toBe('lift');

    const manual = stepRecovery(beginRecovery(), still, 25);
    expect(manual.recovery.phase).toBe('swim');
    expect(manual.righted).toBe(false);
  });

  it('puts the boat head to wind, slow, and sheet eased, then sails again', () => {
    const sim = new Simulation({ steady: true, waves: false, assisted: false, windFrom: 1.2, windSpeed: 6 });
    sim.vx = 3;
    sim.vy = 0.4;
    sim.sheet = 0.9;
    sim.heel = 2;
    sim.step(1 / 60, NEUTRAL);
    expect(sim.capsized).toBe(true);
    expect(sim.snapshot.recoveryPhase).toBe('swim');
    expect(sim.snapshot.recoveryHeel).toBeCloseTo(Math.PI / 2, 5);

    const dt = 1 / 60;
    const run = (seconds: number, extra: Partial<Controls>) => {
      const n = Math.round(seconds / dt);
      for (let i = 0; i < n; i++) sim.step(dt, { ...NEUTRAL, ...extra });
    };
    run(1, { holdA: true });
    expect(sim.snapshot.recoveryPhase).toBe('swim');
    run(0.6, { holdA: true });
    expect(sim.snapshot.recoveryPhase).toBe('lift');
    expect(sim.capsized).toBe(true);
    run(2, { stickY: 1 });
    expect(sim.snapshot.recoveryPhase).toBe('lift');
    expect(sim.snapshot.recoveryLift).toBeLessThan(1);
    run(0.8, { stickY: 1 });
    expect(sim.snapshot.recoveryPhase).toBe('in');
    expect(sim.capsized).toBe(false);
    expect(Math.abs(wrapPi(sim.wind.baseFrom - sim.heading))).toBeLessThan(0.02);
    expect(sim.sheet).toBeLessThanOrEqual(RECOVERY.easedSheet);
    expect(sim.snapshot.speed).toBeLessThan(0.5);
    expect(sim.snapshot.recoveryHeel).toBe(0);

    sim.step(dt, { ...NEUTRAL, pressA: true });
    expect(sim.snapshot.recoveryPhase).toBe('sailing');
    expect(sim.capsized).toBe(false);
  });

  it('rights an assisted boat that is left alone for 6 s, head to wind', () => {
    const sim = new Simulation({ steady: true, waves: false, assisted: true, windFrom: -0.4, windSpeed: 7 });
    sim.sheet = 0.8;
    sim.vx = 2;
    sim.heel = 2;
    sim.step(1 / 60, NEUTRAL);
    expect(sim.capsized).toBe(true);
    for (let i = 0; i < 5; i++) sim.step(1, NEUTRAL);
    expect(sim.capsized).toBe(true);
    expect(sim.snapshot.recoveryPhase).toBe('swim');
    sim.step(1, NEUTRAL);
    expect(sim.capsized).toBe(false);
    expect(sim.snapshot.recoveryPhase).toBe('sailing');
    expect(Math.abs(wrapPi(sim.wind.baseFrom - sim.heading))).toBeLessThan(0.02);
    expect(sim.sheet).toBeLessThanOrEqual(RECOVERY.easedSheet);
    expect(sim.snapshot.speed).toBeLessThan(0.5);
  });

  it('teaches the sequence in the capsize lesson', () => {
    const lesson = LESSONS.find((item) => item.id === 'capsize');
    expect(lesson?.steps.map((step) => step.id)).toEqual(['board', 'lift', 'in']);
    const say = lesson?.steps.map((step) => step.say).join(' ') ?? '';
    expect(say).toContain('centreboard');
    expect(say).toContain('{a}');
    expect(say).toContain('{ls}');
    expect(say.toLowerCase()).toContain('climb back in');
    expect(say.toLowerCase()).toContain('head to wind');
    expect(glossFor(lesson?.steps[0].say ?? '')).toBe('Centreboard = the fin under the boat');
  });
});
