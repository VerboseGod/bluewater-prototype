import data from './data/mob.json';
import { DEG, KT, headingFwd, headingStbd, wrapPi } from './sim/math';

/**
 * Single-handed man-overboard drill, the RYA/ASA way.
 * The "person" is a fender that fell off. Sail away on a beam reach, tack,
 * come back on a close reach, and stop with it just to windward of the bow.
 * Pure: no three.js, no clock, no input devices.
 */
export const MOB = data;

export type MobPhase = 'idle' | 'sight' | 'away' | 'tack' | 'return' | 'stop' | 'pick' | 'done';

export type MobFail = 'none' | 'too-fast' | 'short' | 'overrun';

export interface MobPoint {
  x: number;
  y: number;
}

export interface MobState {
  phase: MobPhase;
  object: MobPoint | null;
  elapsed: number;
  /** Elapsed time when the pickup succeeded. -1 until then. */
  doneAt: number;
  fail: MobFail;
  /** Seconds the fail line should stay up. */
  failLeft: number;
  fails: number;
  passed: boolean;
  /** Sign of true-wind angle when the away leg was completed. */
  awaySign: number;
  beamHold: number;
  returnHold: number;
  shortHold: number;
  tacked: boolean;
  prevDist: number;
}

export interface MobBoat {
  x: number;
  y: number;
  heading: number;
  /** Speed through the water, m/s. */
  speed: number;
  twa: number;
  windFrom: number;
  pressA: boolean;
  assisted: boolean;
}

const IDLE: MobState = {
  phase: 'idle',
  object: null,
  elapsed: 0,
  doneAt: -1,
  fail: 'none',
  failLeft: 0,
  fails: 0,
  passed: false,
  awaySign: 1,
  beamHold: 0,
  returnHold: 0,
  shortHold: 0,
  tacked: false,
  prevDist: 0,
};

export function freshMob(): MobState {
  return { ...IDLE };
}

/** Pickup radius, metres, from the bow. */
export function mobRange(assisted: boolean): number {
  return assisted ? data.rangeAssist : data.range;
}

/** Fastest pickup, m/s. */
export function mobMaxSpeed(assisted: boolean): number {
  return (assisted ? data.maxKnAssist : data.maxKn) / KT;
}

export function beginMob(boat: MobBoat): MobState {
  const fwd = headingFwd(boat.heading);
  const stbd = headingStbd(boat.heading);
  const lee = boat.twa >= 0 ? 1 : -1;
  const object = {
    x: boat.x - fwd.x * data.astern + stbd.x * lee * data.abeam,
    y: boat.y - fwd.y * data.astern + stbd.y * lee * data.abeam,
  };
  return {
    ...IDLE,
    phase: 'sight',
    object,
    awaySign: Math.sign(boat.twa) || 1,
    prevDist: Math.hypot(object.x - boat.x, object.y - boat.y),
  };
}

export function mobStepId(state: MobState): string {
  if (state.phase === 'idle') return '';
  if (state.phase === 'done') return 'pick';
  return state.phase;
}

export function mobSay(state: MobState): string {
  if (state.phase === 'done') return mobDebrief(state);
  if (state.failLeft > 0) return data.fails[state.fail === 'none' ? 'too-fast' : state.fail];
  if (state.phase === 'sight') return data.lines.sight;
  if (state.phase === 'away') return data.lines.away;
  if (state.phase === 'tack') return data.lines.tack;
  if (state.phase === 'return') return data.lines.return;
  if (state.phase === 'stop') return data.lines.stop;
  if (state.phase === 'pick') return data.lines.pick;
  return '';
}

/** Extra gloss the shared glossary does not already own. */
export function mobGloss(say: string, base: string): string {
  const extra = /close reach/i.test(say) ? data.gloss.closeReach : '';
  if (extra && base) return `${extra} · ${base}`;
  return extra || base;
}

export function mobDebrief(state: MobState): string {
  const tip = state.fails > 0 && state.fail !== 'none' ? data.tips[state.fail] : data.tips.clean;
  return data.debrief.replace('{time}', formatTime(state.doneAt >= 0 ? state.doneAt : state.elapsed)).replace('{tip}', tip);
}

/**
 * Where an Assisted hint arrow should point. Null in Manual, and once the
 * fender is picked up.
 */
export function mobHint(state: MobState, boat: MobBoat): MobPoint | null {
  if (!boat.assisted || !state.object || state.phase === 'idle' || state.phase === 'done') return null;
  if (state.phase === 'return' || state.phase === 'stop' || state.phase === 'pick') {
    return { x: state.object.x, y: state.object.y };
  }
  if (state.phase === 'tack') {
    const sign = Math.sign(boat.twa) || state.awaySign || 1;
    const heading = wrapPi(boat.windFrom + sign * 35 * DEG);
    return pointFrom(boat, heading, 14);
  }
  const sign = Math.sign(boat.twa) || state.awaySign || 1;
  const heading = wrapPi(boat.windFrom - sign * (Math.PI / 2));
  return pointFrom(boat, heading, 16);
}

/** True when this A press is a pickup attempt, so Assisted should not also tack. */
export function mobClaimsPress(state: MobState, boat: MobBoat): boolean {
  if (!state.object || state.passed || state.phase === 'idle' || state.phase === 'done' || state.failLeft > 0) return false;
  if (!boat.pressA) return false;
  return bowGap(boat, state.object) <= mobRange(boat.assisted);
}

export function stepMob(state: MobState, boat: MobBoat, dt: number): MobState {
  if (state.phase === 'idle' || state.phase === 'done' || !state.object) {
    return { ...state, elapsed: state.elapsed + Math.max(0, dt) };
  }
  const step = Math.max(0, dt);
  const object = state.object;
  const next: MobState = { ...state, elapsed: state.elapsed + step, object };
  const center = dist(boat, object);
  next.prevDist = center;
  if (next.failLeft > 0) {
    next.failLeft = Math.max(0, next.failLeft - step);
    next.phase = 'away';
    return next;
  }
  const range = mobRange(boat.assisted);
  const maxSpeed = mobMaxSpeed(boat.assisted);
  const gap = bowGap(boat, object);
  const along = alongBow(boat, object);
  const comingBack = next.tacked || next.phase === 'return' || next.phase === 'stop' || next.phase === 'pick';
  if (ranOver(boat, object) && boat.speed > data.overrunSpeed && next.phase !== 'sight') {
    return failed(next, 'overrun');
  }
  if (boat.pressA && gap <= range && boat.speed <= maxSpeed) {
    return { ...next, phase: 'done', passed: true, doneAt: next.elapsed, failLeft: 0 };
  }
  const atObject = gap <= range && along > data.bow * 0.45;
  if (atObject && boat.speed > maxSpeed && (comingBack || boat.pressA)) {
    return failed(next, 'too-fast');
  }
  const twaDeg = Math.abs(boat.twa) / DEG;
  if (comingBack && twaDeg < data.nogoDeg && boat.speed < data.shortSpeed && gap > range) {
    next.shortHold += step;
    if (next.shortHold >= data.shortSeconds) return failed(next, 'short');
  } else next.shortHold = Math.max(0, next.shortHold - step);

  const sign = Math.sign(boat.twa);
  if (next.phase === 'sight' && next.elapsed >= data.sightSeconds) next.phase = 'away';
  if (next.phase === 'away') {
    const beam = twaDeg >= data.beamMinDeg && twaDeg <= data.beamMaxDeg;
    const far = center >= data.awayLengths * data.boatLength;
    next.beamHold = beam && far ? next.beamHold + step : 0;
    if (next.beamHold >= data.holdSeconds) {
      next.phase = 'tack';
      next.awaySign = sign || next.awaySign;
      next.beamHold = 0;
    }
  } else if (next.phase === 'tack') {
    const flipped = sign !== 0 && sign !== next.awaySign && twaDeg > data.tackDeg && boat.speed > data.tackSpeed;
    if (flipped) {
      next.phase = 'return';
      next.tacked = true;
    }
  } else if (next.phase === 'return') {
    const reach = twaDeg >= data.returnMinDeg && twaDeg <= data.returnMaxDeg;
    const ahead = along > 0.4;
    next.returnHold = reach && ahead ? next.returnHold + step : Math.max(0, next.returnHold - step);
    if (next.returnHold >= data.holdSeconds && center < data.approach) next.phase = 'stop';
  }
  if ((next.phase === 'return' || next.phase === 'stop') && gap < data.pickShow) next.phase = 'pick';
  return next;
}

function failed(state: MobState, fail: Exclude<MobFail, 'none'>): MobState {
  return {
    ...state,
    phase: 'away',
    fail,
    failLeft: data.failSeconds,
    fails: state.fails + 1,
    tacked: false,
    beamHold: 0,
    returnHold: 0,
    shortHold: 0,
    passed: false,
  };
}

function pointFrom(boat: MobBoat, heading: number, metres: number): MobPoint {
  const fwd = headingFwd(heading);
  return { x: boat.x + fwd.x * metres, y: boat.y + fwd.y * metres };
}

function bowOf(boat: MobBoat): MobPoint {
  const fwd = headingFwd(boat.heading);
  return { x: boat.x + fwd.x * data.bow, y: boat.y + fwd.y * data.bow };
}

function bowGap(boat: MobBoat, object: MobPoint): number {
  return dist(bowOf(boat), object);
}

function alongBow(boat: MobBoat, object: MobPoint): number {
  const fwd = headingFwd(boat.heading);
  return (object.x - boat.x) * fwd.x + (object.y - boat.y) * fwd.y;
}

function ranOver(boat: MobBoat, object: MobPoint): boolean {
  const along = alongBow(boat, object);
  const stbd = headingStbd(boat.heading);
  const lateral = (object.x - boat.x) * stbd.x + (object.y - boat.y) * stbd.y;
  return along > data.overrunAlongMin && along < data.overrunAlongMax && Math.abs(lateral) < data.overrunLateral;
}

function dist(a: MobPoint, b: MobPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} seconds`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m} min ${rem} s`;
}
