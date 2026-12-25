import { describe, expect, it } from 'vitest';
import { DEG, KT, wrapPi } from '../core/sim/math';
import { suggestedSheet } from '../core/sim/sail';
import { windwardSign } from '../core/sim/sim';
import { DT, courseHeading, makeSim, settle } from './support';

describe('feel response', () => {
  it('moves the sheet monotonically while a trigger is held, then keeps it after release', () => {
    const sim = makeSim({ assisted: false });
    sim.sheet = 0.2;
    const samples: number[] = [sim.sheet];
    for (let i = 0; i < 24; i++) {
      sim.step(DT, { rudder: 0, sheetIn: 1, sheetOut: 0, hike: 0.2, moveIn: 0 });
      samples.push(sim.sheet);
    }
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i], `trim step ${i}`).toBeGreaterThanOrEqual(samples[i - 1] - 1e-9);
    }
    expect(samples[samples.length - 1] - samples[0]).toBeGreaterThan(0.3);
    const held = sim.sheet;
    for (let i = 0; i < 30; i++) sim.step(DT, { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0.2, moveIn: 0 });
    expect(sim.sheet).toBeCloseTo(held, 5);
  });

  it('turns the bow briskly on a firm helm without stalling the rudder at full stick', () => {
    const turn = (rudder: number) => {
      const sim = makeSim({ assisted: false });
      const heading = courseHeading(sim.wind.baseFrom, 80, 1);
      sim.heading = heading;
      sim.vx = Math.cos(heading) * 2.4;
      sim.vy = Math.sin(heading) * 2.4;
      settle(sim, 5, heading);
      const h0 = sim.heading;
      const v0 = sim.snapshot.speed;
      let stalled = 0;
      for (let i = 0; i < 36; i++) {
        sim.step(DT, { rudder, sheetIn: 0, sheetOut: 0, hike: 0.25, moveIn: 0 });
        if (sim.snapshot.rudderStalled) stalled += 1;
      }
      return { yaw: Math.abs(wrapPi(sim.heading - h0)), kept: sim.snapshot.speed / v0, stalled };
    };
    const firm = turn(-0.7);
    const full = turn(-1);
    expect(firm.yaw, `firm helm turned ${((firm.yaw / DEG) | 0)}°`).toBeGreaterThan(18 * DEG);
    expect(full.stalled, 'full stick should not sit in rudder stall').toBeLessThan(8);
    expect(full.kept, `full stick kept ${(full.kept * 100).toFixed(0)}%`).toBeGreaterThan(0.42);
    expect(full.yaw).toBeGreaterThan(firm.yaw * 0.85);
  });

  it('keeps at least 58% of entry speed through a clean tack', () => {
    const sim = makeSim({ assisted: false });
    const start = courseHeading(sim.wind.baseFrom, 50, 1);
    const target = courseHeading(sim.wind.baseFrom, 50, -1);
    sim.heading = start;
    sim.vx = Math.cos(start) * 2.5;
    sim.vy = Math.sin(start) * 2.5;
    settle(sim, 8, start);
    const entry = Math.max(0.3, sim.snapshot.vFwd);
    const entrySign = Math.sign(sim.snapshot.twa || 1);
    let minV = entry;
    for (let i = 0; i < 60 * 12; i++) {
      const twa = sim.snapshot.twa;
      const abs = Math.abs(twa);
      const through = Math.sign(twa || entrySign) !== entrySign && abs > 15 * DEG;
      let rudder = -0.1;
      let sheetIn = 0;
      let sheetOut = 0;
      let hike = 0;
      let moveIn = 0;
      if (through) {
        const err = wrapPi(target - sim.heading);
        rudder = Math.max(-0.16, Math.min(0.16, -err * 0.42));
      }
      if (!through && abs < 32 * DEG) sheetOut = 0.35;
      else if (through && abs > 18 * DEG && sim.sheet < 0.72) sheetIn = 0.55;
      const along = sim.crew * windwardSign(sim.snapshot.awa, sim.snapshot.twa);
      if (!through && along > 0.08) moveIn = 1;
      else if (!through && abs < 18 * DEG && along > -0.05) moveIn = 1;
      if (through && abs > 20 * DEG && sim.snapshot.sail !== 'luffing') hike = 0.7;
      sim.sheet = sim.sheet; // player trim via axes
      sim.step(DT, { rudder, sheetIn, sheetOut, hike, moveIn });
      minV = Math.min(minV, sim.snapshot.vFwd);
      if (twa < -38 * DEG && twa > -72 * DEG && Math.abs(wrapPi(sim.heading - target)) < 20 * DEG) break;
    }
    expect(minV / entry, `kept ${((minV / entry) * 100).toFixed(1)}% of ${(entry * KT).toFixed(2)} kn`).toBeGreaterThanOrEqual(0.58);
    expect(suggestedSheet(0.7)).toBeGreaterThan(0.2);
  });
});
