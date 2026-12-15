import { wrapPi } from '../sim/math';
import type { Simulation } from '../sim/sim';
import { waterSpeed } from '../sim/lowspeed';
import { BOW_CLEAT, CLEAT, CLEATS, HALF_BEAM, MOOR_MS, MOOR_REACH, STERN_CLEAT, bowOf, sternOf, type Cleat } from './layout';
import { NEAR_CLEAT_M } from './thresholds';

export function nearerFairlead(
  x: number,
  y: number,
  heading: number,
  cleat: { x: number; y: number } = CLEAT,
): { x: number; y: number; dist: number } {
  const sx = Math.sin(heading) * HALF_BEAM;
  const sy = -Math.cos(heading) * HALF_BEAM;
  const a = { x: x + sx, y: y + sy };
  const b = { x: x - sx, y: y - sy };
  const da = Math.hypot(a.x - cleat.x, a.y - cleat.y);
  const db = Math.hypot(b.x - cleat.x, b.y - cleat.y);
  return da <= db ? { x: a.x, y: a.y, dist: da } : { x: b.x, y: b.y, dist: db };
}

/** The line reaches about a metre and only when the boat is under half a knot. */
export function canMakeFast(distM: number, speedMs: number): boolean {
  return distM <= MOOR_REACH + 1e-6 && speedMs <= MOOR_MS + 1e-9;
}

export function mooringReadiness(
  sim: Simulation,
  cleat: { x: number; y: number } = CLEAT,
): { dist: number; speed: number; ok: boolean } {
  const lead = nearerFairlead(sim.x, sim.y, sim.heading, cleat);
  const speed = waterSpeed(sim.vx, sim.vy, sim.currentX, sim.currentY);
  return { dist: lead.dist, speed, ok: canMakeFast(lead.dist, speed) };
}

/** Nearest bow or stern distance to any cleat on the face. */
export function cleatDistance(
  x: number,
  y: number,
  heading: number,
  cleats: readonly Cleat[] = CLEATS,
): { dist: number; cleat: Cleat } {
  const bow = bowOf(x, y, heading);
  const stern = sternOf(x, y, heading);
  let best = { dist: Infinity, cleat: cleats[0] };
  for (const cleat of cleats) {
    const dist = Math.min(Math.hypot(bow.x - cleat.x, bow.y - cleat.y), Math.hypot(stern.x - cleat.x, stern.y - cleat.y));
    if (dist < best.dist) best = { dist, cleat };
  }
  return best;
}

export function nearCleat(x: number, y: number, heading: number): boolean {
  return cleatDistance(x, y, heading).dist <= NEAR_CLEAT_M + 1e-6;
}

function pullToward(sim: Simulation, point: { x: number; y: number }, cleat: { x: number; y: number }, slack: number, dt: number): void {
  const dx = cleat.x - point.x;
  const dy = cleat.y - point.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= slack) return;
  const step = Math.min(dist - slack, dt * 0.9);
  sim.x += (dx / dist) * step;
  sim.y += (dy / dist) * step;
}

/**
 * Bow line and stern line. Each is a short spring to its own cleat, slack
 * enough that a boat already alongside is not snatched into the face.
 */
export function holdLines(sim: Simulation, dt: number, bowCleat = BOW_CLEAT, sternCleat = STERN_CLEAT): void {
  pullToward(sim, bowOf(sim.x, sim.y, sim.heading), bowCleat, 1.05, dt);
  pullToward(sim, sternOf(sim.x, sim.y, sim.heading), sternCleat, 1.05, dt);
  sim.vx *= Math.exp(-dt * 0.8);
  sim.vy *= Math.exp(-dt * 0.8);
  const east = Math.abs(wrapPi(sim.heading));
  const west = Math.abs(wrapPi(sim.heading - Math.PI));
  const along = east < west ? 0 : Math.PI;
  const err = wrapPi(along - sim.heading);
  sim.heading = wrapPi(sim.heading + err * Math.min(1, dt * 0.55));
  sim.yawRate *= 0.85;
}

/** A short line to the cleat, once the throw has succeeded. */
export function holdMooring(sim: Simulation, dt: number, cleat: { x: number; y: number } = CLEAT): void {
  const lead = nearerFairlead(sim.x, sim.y, sim.heading, cleat);
  const dx = cleat.x - lead.x;
  const dy = cleat.y - lead.y;
  const dist = Math.hypot(dx, dy);
  const slack = 0.32;
  if (dist > slack) {
    const step = Math.min(dist - slack, dt * 1.4);
    sim.x += (dx / dist) * step;
    sim.y += (dy / dist) * step;
  }
  sim.vx *= Math.exp(-dt * 1.4);
  sim.vy *= Math.exp(-dt * 1.4);
  const east = Math.abs(wrapPi(sim.heading));
  const west = Math.abs(wrapPi(sim.heading - Math.PI));
  const along = east < west ? 0 : Math.PI;
  const err = wrapPi(along - sim.heading);
  sim.heading = wrapPi(sim.heading + err * Math.min(1, dt * 0.7));
  sim.yawRate *= 0.8;
}
