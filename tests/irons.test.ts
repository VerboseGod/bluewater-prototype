import { describe, expect, it } from 'vitest';
import { KT, DEG } from '../core/sim/math';
import { suggestedSheet } from '../core/sim/sail';
import { makeSim, DT } from './support';
import { freshIronsAssist, freshIronsWatch, assistOverlayText, ironsOverlayText, stepIronsAssist, stepIronsWatch } from '../src/ui/irons';
import type { Controls } from '../core/sim/sim';

function deadHeadToWind() {
  const sim = makeSim({ assisted: false, sheet: 0.05 });
  sim.placeCourse(0, 0, 1);
  sim.sheet = 0.05;
  sim.boom = 0;
  sim.boomRate = 0;
  sim.vx = 0;
  sim.vy = 0;
  sim.yawRate = 0;
  sim.heel = 0;
  sim.heelRate = 0;
  return sim;
}

function holdHeading(sim: ReturnType<typeof deadHeadToWind>, seconds: number, controls: Controls): void {
  const heading = sim.wind.baseFrom;
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    sim.heading = heading;
    sim.yawRate = 0;
    sim.step(DT, controls);
    sim.heading = heading;
    sim.yawRate = 0;
  }
}

describe('getting out of irons', () => {
  it('drifts astern at about half a knot while head to wind', () => {
    const sim = deadHeadToWind();
    holdHeading(sim, 6, { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0 });
    const asternKn = -sim.snapshot.vFwd * KT;
    expect(asternKn).toBeGreaterThan(0.3);
    expect(asternKn).toBeLessThan(0.6);
    holdHeading(sim, 4, { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0 });
    const settled = -sim.snapshot.vFwd * KT;
    expect(settled).toBeGreaterThan(0.3);
    expect(settled).toBeLessThan(0.6);
  });

  it('yaws at a dead stop when the sail is backed, before the boat has way on', () => {
    const sim = deadHeadToWind();
    for (let i = 0; i < 20; i++) {
      sim.step(DT, { rudder: 1, sheetIn: 0, sheetOut: 0, hike: 0, backSail: 1 });
    }
    expect(sim.yawRate).toBeLessThan(-0.05);
    expect(sim.snapshot.speed * KT).toBeLessThan(0.35);
  });

  it('falls off and then sails when you steer hard and back the sail', () => {
    const sim = deadHeadToWind();
    let offAt = -1;
    for (let i = 0; i < 60 * 12; i++) {
      sim.step(DT, { rudder: 1, sheetIn: 0, sheetOut: 0, hike: 0, backSail: 1 });
      if (Math.abs(sim.snapshot.awa) > 60 * DEG) {
        offAt = sim.time;
        break;
      }
    }
    expect(offAt, `awa ${(sim.snapshot.awa / DEG).toFixed(1)}°`).toBeGreaterThan(0);
    expect(offAt).toBeLessThanOrEqual(12);
    expect(sim.capsized).toBe(false);

    for (let i = 0; i < 60 * 25; i++) {
      const sign = Math.sign(sim.snapshot.twa) || 1;
      const target = sign * 95 * DEG;
      const rudder = Math.max(-0.4, Math.min(0.4, (target - sim.snapshot.twa) * 0.9));
      const want = suggestedSheet(Math.max(0.5, Math.abs(sim.snapshot.awa)));
      const sheetIn = want > sim.sheet + 0.02 ? 1 : 0;
      const sheetOut = want < sim.sheet - 0.02 ? 1 : 0;
      sim.step(DT, { rudder, sheetIn, sheetOut, hike: 0.25, backSail: 0 });
      if (sim.snapshot.vFwd * KT > 2 && !sim.capsized) break;
    }
    expect(sim.capsized).toBe(false);
    expect(sim.snapshot.vFwd * KT).toBeGreaterThan(2);
  });

  it('reverses the helm while the boat is making sternway', () => {
    const turn = (vFwd: number) => {
      const sim = makeSim({ assisted: false });
      const heading = sim.wind.baseFrom;
      sim.heading = heading;
      sim.sheet = 0.05;
      sim.boom = 0;
      sim.vx = Math.cos(heading) * vFwd;
      sim.vy = Math.sin(heading) * vFwd;
      sim.yawRate = 0;
      for (let i = 0; i < 60; i++) {
        sim.step(DT, { rudder: 1, sheetIn: 0, sheetOut: 0, hike: 0 });
      }
      return sim.heading - heading;
    };
    const ahead = turn(1.6);
    const astern = turn(-1.6);
    expect(ahead).toBeLessThan(-2 * DEG);
    expect(astern).toBeGreaterThan(2 * DEG);
  });
});

describe('irons overlay', () => {
  it('names the keyboard when no pad is connected, and RB when one is', () => {
    expect(ironsOverlayText(false, false)).toContain('Hold E');
    expect(ironsOverlayText(false, false)).toContain('A or D');
    expect(ironsOverlayText(false, false)).toContain('W');
    expect(ironsOverlayText(true, false)).toContain('Hold RB');
    expect(ironsOverlayText(true, false)).not.toContain('Hold E');
    expect(ironsOverlayText(true, true)).toContain('Hold LB');
  });

  it('appears after a second and a half and hides once the bow is off', () => {
    const sim = deadHeadToWind();
    sim.step(DT, { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0 });
    let watch = freshIronsWatch();
    watch = stepIronsWatch(watch, sim.snapshot, 1.4);
    expect(watch.shown).toBe(false);
    watch = stepIronsWatch(watch, sim.snapshot, 0.2);
    expect(watch.shown).toBe(true);
    sim.heading = sim.wind.baseFrom - 50 * DEG;
    sim.step(DT, { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0 });
    watch = stepIronsWatch(watch, { ...sim.snapshot, awa: 50 * DEG, vFwd: 0 }, 0.1);
    expect(watch.shown).toBe(false);
  });

  it('lets Assisted bear away after 8 s, and never does it in manual', () => {
    const sim = deadHeadToWind();
    sim.assisted = true;
    sim.step(DT, { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0 });
    let assist = freshIronsAssist();
    assist = stepIronsAssist(assist, sim.snapshot, { assisted: false, backSail: 0, steer: 0 }, 8);
    expect(assist.on).toBe(false);
    assist = stepIronsAssist(assist, sim.snapshot, { assisted: true, backSail: 0, steer: -0.4 }, 7.9);
    expect(assist.on).toBe(false);
    assist = stepIronsAssist(assist, sim.snapshot, { assisted: true, backSail: 0, steer: -0.4 }, 0.2);
    expect(assist.on).toBe(true);
    expect(assist.side).toBe('port');
    expect(assistOverlayText(assist.side)).toContain('port');
    const held = stepIronsAssist(freshIronsAssist(), sim.snapshot, { assisted: true, backSail: 1, steer: 1 }, 9);
    expect(held.on).toBe(false);
  });
});

describe('assisted bear-away', () => {
  it('falls off with the gentle helm Assisted applies', () => {
    const sim = deadHeadToWind();
    let off = false;
    for (let i = 0; i < 60 * 12; i++) {
      sim.step(DT, { rudder: 0.48, sheetIn: 0, sheetOut: 0, hike: 0, backSail: 0.7 });
      if (Math.abs(sim.snapshot.awa) > 45 * DEG) {
        off = true;
        break;
      }
    }
    expect(off).toBe(true);
    expect(sim.capsized).toBe(false);
  });
});
