import { describe, expect, it } from 'vitest';
import { applyAssisted, freshAssist } from '../core/assist';
import { boatFromStick } from '../core/assist';
import { viewOf } from '../core/agent/view';
import { DEG } from '../core/sim/math';
import { DT, courseHeading, makeSim, settle } from './support';

describe('assisted control authority', () => {
  it('does not snap the sheet back after the player eases and lets go', () => {
    const sim = makeSim({ assisted: true });
    const heading = courseHeading(sim.wind.baseFrom, 70, 1);
    sim.heading = heading;
    sim.vx = Math.cos(heading) * 2.2;
    sim.vy = Math.sin(heading) * 2.2;
    settle(sim, 6, heading);
    let mem = freshAssist();
    for (let i = 0; i < 50; i++) {
      const helped = applyAssisted(boatFromStick({ sheetOut: 1, hike: 0.3 }), viewOf(sim.snapshot), mem, DT);
      mem = helped.memory;
      sim.step(DT, {
        rudder: helped.input.steer,
        sheetIn: helped.input.sheetIn,
        sheetOut: helped.input.sheetOut,
        hike: 0.3,
        moveIn: 0,
      });
    }
    const eased = sim.sheet;
    expect(eased).toBeLessThan(0.35);
    for (let i = 0; i < 60 * 5; i++) {
      const helped = applyAssisted(boatFromStick({ hike: 0.3 }), viewOf(sim.snapshot), mem, DT);
      mem = helped.memory;
      expect(helped.input.sheetIn, 'assisted must not trim against a released ease').toBeLessThan(0.2);
      sim.step(DT, {
        rudder: helped.input.steer,
        sheetIn: helped.input.sheetIn,
        sheetOut: helped.input.sheetOut,
        hike: 0.3,
        moveIn: 0,
      });
    }
    expect(sim.sheet, `sheet stayed ${sim.sheet.toFixed(2)} after ease ${eased.toFixed(2)}`).toBeLessThan(eased + 0.08);
    expect(mem.sheetHeld).toBe(true);
  });

  it('does not steal the helm while the player is steering through a turn', () => {
    const sim = makeSim({ assisted: true });
    const heading = courseHeading(sim.wind.baseFrom, 50, 1);
    sim.heading = heading;
    sim.vx = Math.cos(heading) * 2.3;
    sim.vy = Math.sin(heading) * 2.3;
    settle(sim, 6, heading);
    let mem = freshAssist();
    const player = -0.55;
    for (let i = 0; i < 40; i++) {
      const helped = applyAssisted(boatFromStick({ steer: player, hike: 0.4 }), viewOf(sim.snapshot), mem, DT);
      mem = helped.memory;
      expect(helped.input.steer, `tick ${i} helm ${helped.input.steer}`).toBeLessThan(-0.2);
      expect(Math.sign(helped.input.steer)).toBe(Math.sign(player));
      sim.step(DT, {
        rudder: helped.input.steer,
        sheetIn: helped.input.sheetIn,
        sheetOut: helped.input.sheetOut,
        hike: 0.4,
        moveIn: 0,
      });
    }
    expect(Math.abs(sim.snapshot.twa)).toBeLessThan(50 * DEG);
  });
});
