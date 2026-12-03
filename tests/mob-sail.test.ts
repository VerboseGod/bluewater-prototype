import { describe, expect, it } from 'vitest';
import { LearnDirector } from '../core/learn/director';
import { LESSONS, sampleOf } from '../core/learn/model';
import { steerToTwa } from '../core/learn/pilot';
import { DEG, headingFwd, wrapPi } from '../core/sim/math';
import { Simulation, type Controls } from '../core/sim/sim';
import { MOB, mobMaxSpeed, mobRange } from '../core/mob';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** The same stick a scripted gamepad uses to finish the drill. */
export function mobStick(sim: Simulation, phase: string, awaySign: number, object: { x: number; y: number }): Controls & { pressA: boolean } {
  const s = sim.snapshot;
  const dx = object.x - s.x;
  const dy = object.y - s.y;
  const dist = Math.hypot(dx, dy);
  const bearing = Math.atan2(dy, dx);
  const headingErr = wrapPi(bearing - s.heading);
  const sign = Math.sign(s.twa) || awaySign || 1;
  const fwd = headingFwd(s.heading);
  const bowGap = Math.hypot(object.x - (s.x + fwd.x * MOB.bow), object.y - (s.y + fwd.y * MOB.bow));
  const stalled = s.sail === 'stalled' || s.sail === 'aback' || s.aoa > 0.5;
  const luffing = s.sail === 'luffing' || s.aoa < 0.15;
  const ease = stalled ? 0.7 : 0;
  const pull = !stalled && luffing ? 0.65 : 0;
  const windward = -(Math.sign(s.awa) || sign);
  const leeHeel = -s.heel * windward;
  const along = s.crew * windward;
  const hike = leeHeel > 0.12 && along < 0.6 ? 0.75 : 0;
  const moveIn = leeHeel < -0.08 ? 0.7 : 0;
  if (phase === 'sight' || phase === 'away') {
    if (Math.abs(s.twa) < 35 * DEG && s.speed < 1) {
      const side = Math.sign(s.twa) || awaySign || 1;
      return { rudder: -side * 0.45, sheetIn: 0, sheetOut: 1, hike: 0, moveIn: 0.6, pressA: false };
    }
    return { rudder: steerToTwa(s.twa, sign * 92 * DEG), sheetIn: pull, sheetOut: ease, hike, moveIn, pressA: false };
  }
  if (phase === 'tack') {
    const through = Math.sign(s.twa) !== 0 && Math.sign(s.twa) !== awaySign && Math.abs(s.twa) > 0.4;
    if (!through) {
      const inNoGo = Math.abs(s.twa) < 0.45;
      return {
        rudder: -awaySign * 0.38,
        sheetIn: inNoGo ? 0 : pull,
        sheetOut: inNoGo ? 0.75 : ease,
        hike: inNoGo ? 0 : hike,
        moveIn: inNoGo ? 1 : moveIn,
        pressA: false,
      };
    }
    return {
      rudder: steerToTwa(s.twa, -awaySign * 64 * DEG),
      sheetIn: Math.max(pull, 0.75),
      sheetOut: ease,
      hike: 0.35,
      moveIn: 0,
      pressA: false,
    };
  }
  const desired = dist < 6 ? sign * 6 * DEG : 0;
  const atIt = clamp(-(headingErr - desired) * 1.2, -0.4, 0.4);
  let rudder = atIt;
  let sheetIn = pull;
  let sheetOut = ease;
  if (dist > 14) {
    rudder = clamp(atIt * 0.6 + steerToTwa(s.twa, sign * 68 * DEG) * 0.4, -0.4, 0.4);
  } else {
    sheetIn = 0;
    sheetOut = 1;
    rudder = clamp(atIt * 0.8 + steerToTwa(s.twa, sign * 40 * DEG) * 0.2, -0.32, 0.32);
  }
  const pressA = bowGap <= mobRange(true) && s.speed <= mobMaxSpeed(true);
  return { rudder, sheetIn, sheetOut, hike, moveIn, pressA };
}

describe('scripted man overboard', () => {
  it('a stick and the triggers pick the fender up', () => {
    const index = LESSONS.findIndex((lesson) => lesson.id === 'overboard');
    const director = new LearnDirector(null);
    const launch = director.begin(index);
    const sim = new Simulation({
      windSpeed: launch.windSpeed,
      windFrom: launch.windFrom,
      steady: true,
      waves: false,
      assisted: true,
      heading: launch.heading,
      x: launch.x,
      y: launch.y,
      vx: launch.vx,
      vy: launch.vy,
      sheet: launch.sheet,
    });
    sim.boom = launch.boom;
    let presses = 0;
    for (let i = 0; i < 60 * 90; i++) {
      const mob = director.mob!;
      const stick = mobStick(sim, mob.failLeft > 0 ? 'away' : mob.phase, mob.awaySign, mob.object!);
      sim.step(1 / 60, stick);
      if (stick.pressA) presses += 1;
      director.tick(1 / 60, sampleOf(sim.snapshot), null, null, { pickup: stick.pressA, assisted: true });
      if (director.phase === 'debrief') break;
    }
    expect(director.phase).toBe('debrief');
    expect(presses).toBeGreaterThan(0);
    expect(sim.time).toBeLessThan(40);
  });
});
