import { headingFwd, headingStbd } from '../sim/math';
import { BOW, HALF_BEAM, PONTOON, STERN, type Aabb } from './layout';

/** Hull-to-pontoon gap for a made-fast approach. */
export const BERTH_GAP_M = 1.2;
/** Boat speed must be under this, in knots, to count as alongside. */
export const BERTH_MAX_KN = 0.85;
/** Degrees off the pontoon axis. Within this is parallel. */
export const BERTH_PARALLEL_DEG = 28;
/** A contact faster than this, in knots, is a bump on the debrief. */
export const BUMP_KN = 1.5;
/** The hook sets only when the boat drifts back under this, in knots. */
export const SET_DRIFT_KN = 0.8;
/** Rode length over depth. Below this the anchor drags. */
export const SCOPE_SET = 3;
/** Bow or stern within this of a cleat counts as near enough to tie. */
export const NEAR_CLEAT_M = 2.2;

export function alongsideOk(gapM: number, speedKn: number, angleDeg: number): boolean {
  return gapM <= BERTH_GAP_M + 1e-9 && speedKn < BERTH_MAX_KN && angleDeg <= BERTH_PARALLEL_DEG + 1e-9;
}

export function isBump(speedKn: number): boolean {
  return speedKn > BUMP_KN;
}

/** Set when scope is at least 3:1 and the drift-back is under 0.8 kn. Otherwise it drags. */
export function anchorVerdict(scope: number, driftBackKn: number): 'set' | 'drag' {
  if (scope >= SCOPE_SET - 1e-9 && driftBackKn < SET_DRIFT_KN) return 'set';
  return 'drag';
}

/** Distance from the hull to a box. Zero when the hull overlaps it. */
export function hullGap(x: number, y: number, heading: number, box: Aabb = PONTOON): number {
  const f = headingFwd(heading);
  const s = headingStbd(heading);
  let best = Infinity;
  const alongs = [-STERN, -STERN / 2, 0, BOW / 2, BOW];
  const beams = [-HALF_BEAM, 0, HALF_BEAM];
  for (const along of alongs) {
    for (const beam of beams) {
      const px = x + f.x * along + s.x * beam;
      const py = y + f.y * along + s.y * beam;
      const dx = Math.max(box.minX - px, 0, px - box.maxX);
      const dy = Math.max(box.minY - py, 0, py - box.maxY);
      const dist = Math.hypot(dx, dy);
      if (dist < best) best = dist;
    }
  }
  return best;
}
