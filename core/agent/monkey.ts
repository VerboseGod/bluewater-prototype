import type { MobState } from '../mob';
import type { BoatInput } from '../input';
import { buttons, recoveryInput } from './helm';
import { mulberry32 } from './rng';
import type { AgentView, ScenarioSpec } from './types';

export interface MonkeyMemory {
  rng: () => number;
  left: number;
  input: BoatInput;
}

/** Random gamepad holds, a few tenths of a second at a time. Finds stuck states and NaNs. */
export function freshMonkey(spec: ScenarioSpec): MonkeyMemory {
  const rng = mulberry32(spec.seed ?? 11);
  return { rng, left: 0, input: buttons({}) };
}

export function monkeyPilot(
  mem: MonkeyMemory,
  view: AgentView,
  _spec: ScenarioSpec,
  _mob: MobState | null,
  dt: number,
): { memory: MonkeyMemory; input: BoatInput } {
  const recovered = recoveryInput(view);
  if (recovered) return { memory: mem, input: recovered };
  let left = mem.left - dt;
  let input = mem.input;
  if (left <= 0) {
    const rng = mem.rng;
    const sheetIn = rng() > 0.5 ? rng() : 0;
    const sheetOut = rng() > 0.5 ? rng() : 0;
    input = buttons({
      steer: rng() * 2 - 1,
      sheetIn,
      sheetOut,
      hike: rng() > 0.55 ? rng() : 0,
      moveIn: rng() > 0.65 ? rng() : 0,
      backSail: rng() > 0.82 ? rng() : 0,
      holdA: rng() > 0.78,
      pressA: rng() > 0.9,
      stickY: rng() > 0.7 ? rng() * 2 - 0.4 : 0,
    });
    left = 0.2 + rng() * 1.3;
  }
  return { memory: { rng: mem.rng, left, input }, input };
}
