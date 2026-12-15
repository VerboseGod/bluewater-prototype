import { KT, RAD } from '../sim/math';
import type { BoatInput } from '../input';
import type { AgentView } from './types';

/**
 * Assisted sheet chase and the 8 s bear-away.
 * Same rules as `Game.withAssist` and `stepIronsAssist` / `assistHelm`
 * in the browser shell. Copied here so a headless Assisted run does not
 * import the renderer. Gameplay tuning stays in the shell; these constants
 * match it.
 */
export interface AssistMemory {
  stuck: number;
  on: boolean;
  side: number;
}

export function freshAssist(): AssistMemory {
  return { stuck: 0, on: false, side: 1 };
}

export function applyAssisted(
  input: BoatInput,
  view: AgentView,
  mem: AssistMemory,
  dt: number,
): { input: BoatInput; memory: AssistMemory } {
  if (view.recoveryPhase !== 'sailing' || view.capsized) {
    return { input, memory: freshAssist() };
  }
  const speedKn = Math.max(0, view.vFwd) * KT;
  const awaDeg = Math.abs(view.awa) * RAD;
  let stuck = mem.stuck;
  let on = mem.on;
  let side = mem.side;
  if (on && (awaDeg > 45 || speedKn > 1)) {
    stuck = 0;
    on = false;
  } else if (!view.inIrons && !on) {
    stuck = 0;
  } else if ((input.backSail ?? 0) > 0.2 && !on) {
    stuck = 0;
  } else {
    stuck = on || !view.inIrons ? stuck : stuck + dt;
    if (!on) side = input.steer < 0 ? -1 : 1;
    on = on || stuck >= 8;
  }
  let next = input;
  if (on && (input.backSail ?? 0) <= 0.2) {
    const sign = Math.sign(input.steer) || side || 1;
    next = {
      ...next,
      steer: sign * Math.max(Math.abs(input.steer), 0.48),
      backSail: 0.7,
    };
  }
  if (next.sheetIn < 0.2 && next.sheetOut < 0.2) {
    const err = view.suggestedSheet - view.sheet;
    if (err > 0.04) next = { ...next, sheetIn: Math.max(next.sheetIn, 0.65) };
    else if (err < -0.04) next = { ...next, sheetOut: Math.max(next.sheetOut, 0.65) };
  }
  next = { ...next, sheet: next.sheetIn - next.sheetOut };
  return { input: next, memory: { stuck, on, side } };
}
