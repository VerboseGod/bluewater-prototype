import { describe, expect, it } from 'vitest';
import { DockSession } from '../core/dock/session';
import { ANCHORAGE, CLEAT, START } from '../core/dock/layout';
import { hullGap } from '../core/dock/thresholds';
import { waterSpeed } from '../core/sim/lowspeed';
import { wrapPi } from '../core/sim/math';
import type { ScenarioInput } from '../core/input';
import { DT } from './support';

function stick(partial: Partial<ScenarioInput> = {}): ScenarioInput {
  return {
    rudder: 0,
    sheetIn: 0,
    sheetOut: 0,
    hike: 0.2,
    moveIn: 0,
    anchorPressed: false,
    moorPressed: false,
    scopeOut: false,
    scopeIn: false,
    windPressed: false,
    tidePressed: false,
    paddle: false,
    ...partial,
  };
}

function steerTo(heading: number, target: number, yawRate: number): number {
  const err = wrapPi(target - heading);
  return Math.max(-0.55, Math.min(0.55, -err * 1.5 - yawRate * 0.4));
}

describe('novice docking', () => {
  it('starts with a working sheet, room to approach, and paddles', () => {
    const session = new DockSession({ assisted: true });
    expect(session.sim.sheet).toBeGreaterThan(0.3);
    expect(hullGap(START.x, START.y, START.heading)).toBeGreaterThan(2.4);
    const x0 = session.sim.x;
    for (let i = 0; i < 80; i++) session.step(DT, stick({ paddle: true, sheetOut: 1 }));
    expect(session.sim.x).toBeGreaterThan(x0 + 0.5);
  });

  it('lets a slow approach tie bow and stern with no bumps, then sets 3:1 anchor', () => {
    const session = new DockSession({ assisted: true });
    let tiedAt = -1;
    for (let i = 0; i < 60 * 50 && tiedAt < 0; i++) {
      const sim = session.sim;
      const speed = waterSpeed(sim.vx, sim.vy, sim.currentX, sim.currentY);
      const cmd = stick();
      if (sim.x > 8.6 || sim.y < 2.4) {
        const aim = Math.atan2(5.55 - sim.y, 5.1 - sim.x);
        cmd.rudder = steerTo(sim.heading, aim, sim.yawRate);
        cmd.sheetIn = 0.7;
      } else if (sim.y > 4.55 && sim.x > 3.2 && sim.x < 8.4) {
        cmd.sheetOut = 1;
        cmd.rudder = steerTo(sim.heading, 0.0, sim.yawRate) * 1.2;
        cmd.rudder = Math.max(-0.7, Math.min(0.7, cmd.rudder));
        if (speed < 0.42) cmd.moorPressed = true;
      } else {
        const aim = Math.atan2(5.55 - sim.y, 5.1 - sim.x);
        cmd.rudder = steerTo(sim.heading, aim, sim.yawRate);
        cmd.sheetIn = sim.sheet < 0.55 ? 0.7 : 0;
        cmd.sheetOut = speed > 1.05 ? 0.45 : 0;
      }
      session.step(DT, cmd);
      if (session.linesTied) tiedAt = session.sim.time;
    }
    expect(tiedAt, `tied=${session.linesTied} x=${session.sim.x.toFixed(1)} y=${session.sim.y.toFixed(1)}`).toBeGreaterThan(2);
    expect(session.report().bumps, `bumps ${session.report().bumps.join(',')}`).toEqual([]);
    expect(session.report().impactClass).not.toBe('hard');

    session.step(DT, stick({ moorPressed: true, sheetOut: 1 }));
    expect(session.linesTied).toBe(false);

    let dropped = false;
    for (let i = 0; i < 60 * 45; i++) {
      const sim = session.sim;
      const speed = waterSpeed(sim.vx, sim.vy, sim.currentX, sim.currentY);
      const away = sim.y > 4.4;
      const toward = away ? -1.15 : Math.atan2(ANCHORAGE.y - sim.y, ANCHORAGE.x - sim.x);
      const inHole = Math.hypot(sim.x - ANCHORAGE.x, sim.y - ANCHORAGE.y) < ANCHORAGE.r + 0.6;
      const cmd = stick({ sheetOut: inHole || away ? 1 : 0, sheetIn: inHole || away ? 0 : 0.55, hike: 0.3 });
      cmd.rudder = steerTo(sim.heading, toward, sim.yawRate);
      if (speed < 0.55) cmd.paddle = true;
      if (inHole && speed < 0.35 && !dropped) {
        cmd.anchorPressed = true;
        cmd.paddle = false;
        dropped = true;
      }
      if (dropped) {
        cmd.sheetOut = 1;
        cmd.scopeOut = session.rig.scope < 3.2;
        cmd.paddle = false;
      }
      session.step(DT, cmd);
      if (session.rig.held && session.rig.scope >= 3) break;
    }
    expect(dropped).toBe(true);
    expect(session.rig.scope).toBeGreaterThanOrEqual(3);
    expect(session.rig.held, `scope=${session.rig.scope.toFixed(2)} drift=${session.rig.driftBackKn.toFixed(2)}`).toBe(true);
    expect(CLEAT.x).toBeGreaterThan(0);
  });
});
