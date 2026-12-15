import { DEG, clamp, wrapPi } from '../sim/math';
import type { MobState } from '../mob';
import { MOB, mobMaxSpeed, mobRange } from '../mob';
import type { BoatInput } from '../input';
import {
  balance,
  boatPort,
  buttons,
  courseMiss,
  laysMark,
  recoveryInput,
  speedSheet,
  steerToTwa,
  trimToward,
} from './helm';
import type { AgentView, ScenarioSpec } from './types';

export type ExpertMode = 'sail' | 'tack' | 'gybe' | 'irons';

export interface ExpertMemory {
  mode: ExpertMode;
  since: number;
  /** Sign of true-wind angle on the tack we are on. */
  sign: number;
  /** Sign we are turning onto. */
  nextSign: number;
}

export function freshExpert(sign = 1, mode: ExpertMode = 'sail'): ExpertMemory {
  return { mode, since: 0, sign: sign || 1, nextSign: sign || 1 };
}

/**
 * Expert autopilot. Holds a target true-wind angle, trims to the sail's
 * best angle of attack, and tacks or gybes when the lane says so.
 * Helm stays inside the stall angle the feel tests already use.
 */
export function expertPilot(
  mem: ExpertMemory,
  view: AgentView,
  spec: ScenarioSpec,
  mob: MobState | null,
  dt: number,
): { memory: ExpertMemory; input: BoatInput } {
  const recovered = recoveryInput(view);
  if (recovered) return { memory: { ...mem, since: mem.since + dt }, input: recovered };
  if (spec.goal === 'mob' && mob?.object) return mobPilot(mem, view, spec, mob, dt);
  if (mem.mode === 'tack') return tackPilot(mem, view, spec, dt);
  if (mem.mode === 'gybe') return gybePilot(mem, view, spec, dt);
  const deepIrons = view.inIrons && Math.abs(view.twa) < 22 * DEG && Math.abs(view.awa) < 32 * DEG;
  if (mem.mode === 'irons' || deepIrons) return ironsPilot(mem, view, dt);
  if (spec.goal === 'irons') return sailPilot(mem, view, { ...spec, goal: 'reach', targetTwaDeg: 95 }, dt);
  return sailPilot(mem, view, spec, dt);
}

function sailPilot(
  mem: ExpertMemory,
  view: AgentView,
  spec: ScenarioSpec,
  dt: number,
): { memory: ExpertMemory; input: BoatInput } {
  const next = { ...mem, since: mem.since + dt };
  const target = (spec.targetTwaDeg ?? 50) * DEG;
  const mark = spec.mark;
  const lane = spec.laneM ?? 40;
  if (mark && (spec.goal === 'beat' || spec.goal === 'run') && next.since > 7) {
    const port = boatPort(view, mark.x, mark.y);
    const wrong = (next.sign > 0 && port < -lane) || (next.sign < 0 && port > lane);
    let flip = wrong;
    if (spec.goal === 'beat') {
      const laying = laysMark(view, mark.x, mark.y, next.sign, target, 18 * DEG);
      const other = laysMark(view, mark.x, mark.y, -next.sign, target, 14 * DEG);
      if (laying) flip = false;
      else if (other) flip = true;
    }
    if (flip) {
      const mode = spec.goal === 'run' ? 'gybe' : 'tack';
      return turning({ ...next, mode, since: 0, nextSign: -next.sign }, view, spec);
    }
  }
  const want = sailingTwa(view, spec, next.sign, target);
  const seated = balance(view);
  const trim = trimToward(view, speedSheet(view));
  return {
    memory: next,
    input: buttons({
      steer: steerToTwa(view.twa, want),
      ...trim,
      hike: seated.hike,
      moveIn: seated.moveIn,
    }),
  };
}

function sailingTwa(view: AgentView, spec: ScenarioSpec, sign: number, target: number): number {
  const mark = spec.mark;
  if (!mark || spec.goal === 'reach' || spec.goal === 'wander') return sign * target;
  if (spec.goal === 'beat' && laysMark(view, mark.x, mark.y, sign, target, 22 * DEG)) {
    const bearing = Math.atan2(mark.y - view.y, mark.x - view.x);
    const wrapped = wrapPi(view.windFrom - bearing);
    const aim = Math.sign(wrapped) || sign;
    const abs = clampAbs(Math.abs(wrapped), Math.max(46 * DEG, target - 2 * DEG), target + 16 * DEG);
    return aim * abs;
  }
  if (spec.goal === 'run') {
    const miss = courseMiss(view, mark.x, mark.y, sign, target);
    if (miss < 25 * DEG) return sign * target;
  }
  return sign * target;
}

function clampAbs(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function turning(
  mem: ExpertMemory,
  view: AgentView,
  spec: ScenarioSpec,
): { memory: ExpertMemory; input: BoatInput } {
  return mem.mode === 'gybe' ? gybePilot(mem, view, spec, 0) : tackPilot(mem, view, spec, 0);
}

function tackPilot(
  mem: ExpertMemory,
  view: AgentView,
  spec: ScenarioSpec,
  dt: number,
): { memory: ExpertMemory; input: BoatInput } {
  const since = mem.since + dt;
  const through = Math.sign(view.twa) === mem.nextSign && Math.abs(view.twa) > 42 * DEG;
  if ((through && since > 1.4) || since > 12) {
    const sign = through ? mem.nextSign : Math.sign(view.twa) || mem.nextSign;
    return sailPilot({ ...mem, mode: 'sail', since: 0, sign, nextSign: sign }, view, spec, 0);
  }
  const light = Math.abs(view.twa) < 0.78 || view.sail === 'luffing';
  const seated = balance(view);
  const target = mem.nextSign * ((spec.goal === 'beat' ? spec.targetTwaDeg ?? 50 : 55) * DEG);
  if (!through) {
    return {
      memory: { ...mem, since },
      input: buttons({
        steer: -mem.sign * 0.16,
        sheetOut: 0.85,
        hike: light ? 0 : seated.hike,
        moveIn: light ? 1 : seated.moveIn,
      }),
    };
  }
  const trim = trimToward(view, speedSheet(view));
  return {
    memory: { ...mem, since },
    input: buttons({
      steer: steerToTwa(view.twa, target),
      ...trim,
      hike: 0.75,
      moveIn: 0,
    }),
  };
}

function gybePilot(
  mem: ExpertMemory,
  view: AgentView,
  spec: ScenarioSpec,
  dt: number,
): { memory: ExpertMemory; input: BoatInput } {
  const since = mem.since + dt;
  const through = Math.sign(view.twa) === mem.nextSign && Math.abs(view.twa) > 125 * DEG;
  if ((through && since > 1.5) || since > 14) {
    const sign = through ? mem.nextSign : Math.sign(view.twa) || mem.nextSign;
    return sailPilot({ ...mem, mode: 'sail', since: 0, sign, nextSign: sign }, view, spec, 0);
  }
  const deep = Math.abs(view.twa) > 155 * DEG;
  const seated = balance(view);
  if (!through) {
    let sheetIn = 0;
    let sheetOut = 0;
    if (view.sheet > 0.52) sheetOut = 0.4;
    else if (view.sheet < 0.22) sheetIn = 0.35;
    return {
      memory: { ...mem, since },
      input: buttons({
        steer: mem.sign * 0.3,
        sheetIn,
        sheetOut,
        hike: deep ? 0 : Math.max(seated.hike, 0.4),
        moveIn: deep ? 1 : 0,
      }),
    };
  }
  const target = mem.nextSign * ((spec.targetTwaDeg ?? 150) * DEG);
  const trim = trimToward(view, Math.min(speedSheet(view), 0.45));
  return {
    memory: { ...mem, since },
    input: buttons({
      steer: steerToTwa(view.twa, target),
      ...trim,
      hike: Math.max(seated.hike, 0.35),
      moveIn: seated.moveIn,
    }),
  };
}

function ironsPilot(
  mem: ExpertMemory,
  view: AgentView,
  dt: number,
): { memory: ExpertMemory; input: BoatInput } {
  const since = mem.since + dt;
  // Sternway is normal while the sail is backed. Leave it as soon as the bow is off,
  // then sheet in. Waiting for forward speed keeps the sail aback.
  const off = Math.abs(view.twa) > 48 * DEG || Math.abs(view.awa) > 52 * DEG;
  if (off) {
    const sign = Math.sign(view.twa) || mem.sign || 1;
    const trim = trimToward(view, speedSheet(view));
    return {
      memory: { mode: 'sail', since: 0, sign, nextSign: sign },
      input: buttons({
        steer: steerToTwa(view.twa, sign * 95 * DEG),
        ...trim,
        backSail: 0,
        hike: 0.25,
        moveIn: 0,
      }),
    };
  }
  const helm = mem.sign || 1;
  return {
    memory: { ...mem, mode: 'irons', since },
    input: buttons({
      steer: helm,
      backSail: 1,
      sheetOut: view.sheet > 0.1 ? 1 : 0,
      hike: 0,
      moveIn: 0,
    }),
  };
}

/**
 * Same approach as the scripted stick that already finishes the drill:
 * beam reach away, a smooth tack, then aim at the fender and ease inside 14 m.
 */
function mobPilot(
  mem: ExpertMemory,
  view: AgentView,
  spec: ScenarioSpec,
  mob: MobState,
  dt: number,
): { memory: ExpertMemory; input: BoatInput } {
  const object = mob.object;
  if (!object) return sailPilot(mem, view, spec, dt);
  const phase = mob.failLeft > 0 ? 'away' : mob.phase;
  const away = mob.awaySign || mem.sign || 1;
  const dx = object.x - view.x;
  const dy = object.y - view.y;
  const dist = Math.hypot(dx, dy);
  const bearing = Math.atan2(dy, dx);
  const headingErr = wrapPi(bearing - view.heading);
  const sign = Math.sign(view.twa) || away;
  const gap = bowGap(view, object.x, object.y);
  const seated = balance(view);
  const stalled = view.sail === 'stalled' || view.sail === 'aback' || view.aoa > 0.5;
  const luffing = view.sail === 'luffing' || view.aoa < 0.15;
  const ease = stalled ? 0.7 : 0;
  const pull = !stalled && luffing ? 0.65 : 0;
  const memory: ExpertMemory = { mode: 'sail', since: mem.since + dt, sign, nextSign: sign };

  if (phase === 'sight' || phase === 'away' || phase === 'idle') {
    if (Math.abs(view.twa) < 35 * DEG && view.speed < 1) {
      const side = Math.sign(view.twa) || away;
      return {
        memory,
        input: buttons({ steer: -side * 0.45, sheetOut: 1, moveIn: 0.6 }),
      };
    }
    return {
      memory: { ...memory, sign: away, nextSign: away },
      input: buttons({
        steer: steerToTwa(view.twa, (Math.sign(view.twa) || away) * 92 * DEG),
        sheetIn: pull,
        sheetOut: ease,
        hike: seated.hike,
        moveIn: seated.moveIn,
      }),
    };
  }

  if (phase === 'tack') {
    const through = Math.sign(view.twa) !== 0 && Math.sign(view.twa) !== away && Math.abs(view.twa) > 0.4;
    if (!through) {
      const inNoGo = Math.abs(view.twa) < 0.45;
      return {
        memory,
        input: buttons({
          steer: -away * 0.38,
          sheetIn: inNoGo ? 0 : pull,
          sheetOut: inNoGo ? 0.75 : ease,
          hike: inNoGo ? 0 : seated.hike,
          moveIn: inNoGo ? 1 : seated.moveIn,
        }),
      };
    }
    return {
      memory,
      input: buttons({
        steer: steerToTwa(view.twa, -away * 64 * DEG),
        sheetIn: Math.max(pull, 0.75),
        sheetOut: ease,
        hike: 0.35,
      }),
    };
  }

  const desired = dist < 6 ? sign * 6 * DEG : 0;
  const atIt = clamp(-(headingErr - desired) * 1.2, -0.4, 0.4);
  let steer = atIt;
  let sheetIn = pull;
  let sheetOut = ease;
  if (dist > 14) {
    steer = clamp(atIt * 0.6 + steerToTwa(view.twa, sign * 68 * DEG) * 0.4, -0.4, 0.4);
  } else {
    sheetIn = 0;
    sheetOut = 1;
    steer = clamp(atIt * 0.8 + steerToTwa(view.twa, sign * 40 * DEG) * 0.2, -0.32, 0.32);
  }
  const pressA = gap <= mobRange(spec.assisted) && view.speed <= mobMaxSpeed(spec.assisted);
  return {
    memory,
    input: buttons({ steer, sheetIn, sheetOut, hike: seated.hike, moveIn: seated.moveIn, pressA }),
  };
}

function bowGap(view: AgentView, ox: number, oy: number): number {
  const bx = view.x + Math.cos(view.heading) * MOB.bow;
  const by = view.y + Math.sin(view.heading) * MOB.bow;
  return Math.hypot(ox - bx, oy - by);
}
