import { describe, expect, it } from 'vitest';
import scenarios from '../core/data/scenarios.json';
import { DEPTH, ANCHORAGE, CLEATS } from '../core/dock/layout';
import { glossFor } from '../core/dock/prompts';
import { anchorVerdict, alongsideOk, hullGap, isBump } from '../core/dock/thresholds';
import { DockSession } from '../core/dock/session';
import { KT } from '../core/sim/math';
import { pauseEntries } from '../src/ui/shell';
import type { ScenarioInput } from '../core/input';
import { DT } from './support';

function idle(partial: Partial<ScenarioInput> = {}): ScenarioInput {
  return {
    rudder: 0,
    sheetIn: 0,
    sheetOut: 1,
    hike: 0,
    anchorPressed: false,
    moorPressed: false,
    scopeOut: false,
    scopeIn: false,
    windPressed: false,
    tidePressed: false,
    ...partial,
  };
}

describe('dock thresholds', () => {
  it('accepts a hull within 1.2 m, under 0.85 kn, and within 28 degrees', () => {
    expect(alongsideOk(1.2, 0.84, 28)).toBe(true);
    expect(alongsideOk(0.2, 0, 0)).toBe(true);
    expect(alongsideOk(1.21, 0.2, 10)).toBe(false);
    expect(alongsideOk(0.5, 0.85, 10)).toBe(false);
    expect(alongsideOk(0.5, 0.2, 28.1)).toBe(false);
  });

  it('calls a contact above 1.5 kn a bump', () => {
    expect(isBump(1.5)).toBe(false);
    expect(isBump(1.51)).toBe(true);

    const bump = new DockSession({ assisted: false });
    bump.sim.x = 5;
    bump.sim.y = 6.55;
    bump.sim.heading = 0;
    bump.sim.vx = 0;
    bump.sim.vy = 2 / KT;
    bump.step(DT, idle());
    const report = bump.report();
    expect(bump.touching).toBe(true);
    expect(report.bumps.length).toBe(1);
    expect(report.bumps[0]).toBeGreaterThan(1.5);
    expect(report.bumpKn).toBeGreaterThan(1.5);

    const soft = new DockSession({ assisted: false });
    soft.sim.x = 5;
    soft.sim.y = 6.55;
    soft.sim.heading = 0;
    soft.sim.vx = 0;
    soft.sim.vy = 0.6;
    soft.step(DT, idle());
    expect(soft.touching).toBe(true);
    expect(soft.report().bumps).toEqual([]);
  });

  it('measures the hull against the pontoon from the checked-in layout', () => {
    const gap = hullGap(5, 6.2, 0);
    expect(gap).toBeGreaterThan(0.1);
    expect(gap).toBeLessThanOrEqual(1.2);
    expect(CLEATS.map((cleat) => cleat.id)).toEqual(['bow', 'stern', 'mid']);
    expect(ANCHORAGE.depth).toBe(scenarios.dock.depth);
    expect(DEPTH).toBe(scenarios.dock.depth);
  });
});

describe('anchor set, drag, and scope', () => {
  it('sets at 3:1 when the drift-back is under 0.8 kn, and drags otherwise', () => {
    expect(anchorVerdict(3, 0.79)).toBe('set');
    expect(anchorVerdict(5, 0)).toBe('set');
    expect(anchorVerdict(2.99, 0.2)).toBe('drag');
    expect(anchorVerdict(4, 0.8)).toBe('drag');
    expect(anchorVerdict(3, 1.2)).toBe('drag');

    const set = new DockSession({ assisted: false });
    set.sim.x = 48;
    set.sim.y = -28;
    set.sim.vx = 0;
    set.sim.vy = 0;
    set.rig.drop(set.sim);
    set.rig.setSpeed = 0.1;
    set.rig.driftBackKn = 0.7;
    set.rig.rode = DEPTH * 3;
    set.step(DT, idle());
    expect(set.rig.held).toBe(true);
    expect(set.rig.dragging).toBe(false);
    expect(set.report().anchorResult).toBe('set');
    expect(set.report().scope).toBeCloseTo(3, 5);

    const short = new DockSession({ assisted: false });
    short.sim.x = 48;
    short.sim.y = -28;
    short.sim.vx = 0;
    short.sim.vy = 0;
    short.rig.drop(short.sim);
    short.rig.setSpeed = 0.1;
    short.rig.driftBackKn = 0.2;
    short.rig.rode = DEPTH * 2.5;
    short.step(DT, idle());
    expect(short.rig.held).toBe(false);
    expect(short.rig.dragging).toBe(true);
    expect(short.report().anchorResult).toBe('drag');
    expect(short.hint().text.toLowerCase()).toContain('dragging');
    expect(short.hint().text).toContain(String(scenarios.dock.depth));
    expect(short.hint().gloss).toContain('Rode:');
    expect(short.hint().gloss).toContain('Scope:');

    const fastDrift = new DockSession({ assisted: false });
    fastDrift.sim.x = 48;
    fastDrift.sim.y = -28;
    fastDrift.sim.vx = 0;
    fastDrift.sim.vy = 0;
    fastDrift.rig.drop(fastDrift.sim);
    fastDrift.rig.setSpeed = 0.1;
    fastDrift.rig.driftBackKn = 0.8;
    fastDrift.rig.rode = DEPTH * 4;
    fastDrift.step(DT, idle());
    expect(fastDrift.rig.held).toBe(false);
    expect(fastDrift.report().anchorResult).toBe('drag');
  });
});

describe('bow and stern lines', () => {
  it('ties both lines on the mooring button when the boat is slow beside a cleat', () => {
    const session = new DockSession({ assisted: false });
    session.sim.x = 5;
    session.sim.y = 6.2;
    session.sim.heading = 0;
    session.sim.vx = 0;
    session.sim.vy = 0;
    const hint = session.hint();
    expect(hint.text.toLowerCase()).toContain('cleat');
    expect(hint.gloss).toContain('Cleat:');
    session.step(DT, idle({ moorPressed: true }));
    expect(session.linesTied).toBe(true);
    expect(session.moored).toBe(true);
    expect(session.report().linesTied).toBe(true);
  });

  it('refuses the lines when there is still way on', () => {
    const session = new DockSession({ assisted: false });
    session.sim.x = 5;
    session.sim.y = 6.2;
    session.sim.heading = 0;
    session.sim.vx = 1;
    session.sim.vy = 0;
    session.step(DT, idle({ moorPressed: true }));
    expect(session.linesTied).toBe(false);
    expect(session.hint().text.toLowerCase()).toContain('knot');
  });

  it('does not tie or drop on A, so hike stays free', () => {
    const session = new DockSession({ assisted: false });
    session.sim.x = 5;
    session.sim.y = 6.2;
    session.sim.heading = 0;
    session.sim.vx = 0;
    session.sim.vy = 0;
    session.step(DT, idle({ pressA: true, hike: 1 }));
    expect(session.linesTied).toBe(false);
    expect(session.rig.down).toBe(false);
  });

  it('drops the anchor on the right-stick click once the boat is clear of the berth', () => {
    const session = new DockSession({ assisted: false });
    session.sim.x = 40;
    session.sim.y = -20;
    session.sim.vx = 0;
    session.sim.vy = 0;
    session.step(DT, idle({ anchorPressed: true }));
    expect(session.rig.down).toBe(true);
    expect(session.linesTied).toBe(false);
  });
});

describe('dock prompt and pause menu', () => {
  it('keeps the approach prompt to one line and glosses luff', () => {
    const session = new DockSession({ assisted: false });
    const hint = session.hint();
    expect(hint.text.length).toBeLessThan(80);
    expect(hint.text).not.toContain('\n');
    expect(hint.gloss).toBe(glossFor(hint.text));
    expect(hint.gloss).toContain('Luff:');
  });

  it('adds Docking & anchoring only on the free-sail pause menu', () => {
    const free = pauseEntries('open', true);
    expect(free).toContain('Docking & anchoring');
    expect(free[0]).toBe('Resume');
    expect(pauseEntries('learn', true)).toEqual(['Resume', 'Controls', 'Restart', 'Settings', 'Main menu']);
    expect(pauseEntries('open', false)).not.toContain('Docking & anchoring');
  });
});
