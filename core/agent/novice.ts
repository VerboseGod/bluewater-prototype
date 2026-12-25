import { DEG, KT, clamp } from '../sim/math';
import type { MobState } from '../mob';
import type { BoatInput } from '../input';
import { balance, boatPort, buttons, courseMiss, recoveryInput, steerToTwa } from './helm';
import { mulberry32 } from './rng';
import type { AgentView, ScenarioSpec } from './types';

export interface NoviceMemory {
  rng: () => number;
  sign: number;
  since: number;
  /** Helm commands waiting out the reaction delay. */
  delay: { t: number; steer: number }[];
  burst: number;
  burstIn: boolean;
  cooldown: number;
  slow: number;
  wander: number;
  /** Seconds left in a slammed tack. Over-steering, but it gets the bow through. */
  commit: number;
}

/**
 * A learner, not the expert with noise added.
 * The tiller is late and a bit too big. The sheet is left for Assisted
 * except during a tack, when a learner eases. Assisted then leaves that
 * ease until the bow is through the wind.
 */
export function freshNovice(spec: ScenarioSpec): NoviceMemory {
  return {
    rng: mulberry32(spec.seed ?? 4),
    sign: spec.start.sign ?? 1,
    since: 0,
    delay: [],
    burst: 0,
    burstIn: false,
    cooldown: 2,
    slow: 0,
    wander: ((spec.seed ?? 4) % 7) * 0.2,
    commit: 0,
  };
}

export function novicePilot(
  mem: NoviceMemory,
  view: AgentView,
  spec: ScenarioSpec,
  _mob: MobState | null,
  dt: number,
): { memory: NoviceMemory; input: BoatInput } {
  const recovered = recoveryInput(view);
  if (recovered) {
    return { memory: { ...mem, since: mem.since + dt, slow: 0, delay: [] }, input: recovered };
  }
  const preferred = (spec.targetTwaDeg ?? 68) * DEG;
  const wander = Math.sin(view.time * 0.35 + mem.wander) * 8 * DEG;
  const targetAbs = clamp(preferred + wander, 62 * DEG, 100 * DEG);
  let sign = mem.sign;
  let since = mem.since + dt;
  const mark = spec.mark;
  const markDist = mark ? Math.hypot(mark.x - view.x, mark.y - view.y) : Infinity;
  if (mark && since > 16 && view.vFwd > 1.1 && markDist > 36) {
    const mine = courseMiss(view, mark.x, mark.y, sign, targetAbs);
    const other = courseMiss(view, mark.x, mark.y, -sign, targetAbs);
    const port = boatPort(view, mark.x, mark.y);
    const lane = spec.laneM ?? 55;
    const wrongLane = (sign > 0 && port < -lane) || (sign < 0 && port > lane);
    if (wrongLane || (other + 28 * DEG < mine && since > 22)) {
      sign = -sign;
      since = 0;
    }
  }
  let commit = mem.commit;
  if (sign !== mem.sign) commit = 4.5;
  const through = Math.sign(view.twa) === sign && Math.abs(view.twa) > 50 * DEG;
  if (commit > 0 && through) commit = 0;
  else commit = Math.max(0, commit - dt);
  const slow = view.vFwd * KT < 0.9 ? mem.slow + dt : Math.max(0, mem.slow - dt * 0.5);
  const want = sign * (slow > 3 ? 105 * DEG : targetAbs);
  let command = steerToTwa(view.twa, want, 0.38) * 0.98;
  command += (mem.rng() - 0.5) * 0.08;
  command = clamp(command, -0.42, 0.42);
  const delay = mem.delay.filter((entry) => view.time - entry.t < 1.1);
  delay.push({ t: view.time, steer: command });
  const ripe = delay.filter((entry) => view.time - entry.t >= 0.4);
  let steer = ripe.length ? ripe[ripe.length - 1].steer : 0;
  let easeNow = false;
  const pointed = Math.sign(view.twa) || sign;
  const onAskedTack = pointed === sign;
  if (commit > 0) {
    // Slam the tiller the way an over-steering learner does, and ease.
    steer = -pointed * 0.46;
    if (Math.sign(view.twa) === sign) steer = steerToTwa(view.twa, sign * targetAbs, 0.4);
    easeNow = Math.abs(view.twa) < 75 * DEG;
  } else if (onAskedTack && Math.abs(view.twa) < 58 * DEG) {
    steer = pointed * 0.42;
  }
  if (mark && commit <= 0 && markDist < 40) {
    const desired = Math.atan2(mark.y - view.y, mark.x - view.x);
    const err = Math.atan2(Math.sin(desired - view.heading), Math.cos(desired - view.heading));
    const into = Math.abs(Math.atan2(Math.sin(view.windFrom - desired), Math.cos(view.windFrom - desired)));
    if (into > 0.72) steer = clamp(-err * 1.15 - view.yawRate * 0.28, -0.4, 0.4);
  }
  let burst = mem.burst - dt;
  let cooldown = mem.cooldown - dt;
  let burstIn = mem.burstIn;
  if (burst <= 0 && cooldown <= 0 && mem.rng() > 0.992) {
    burst = 0.2 + mem.rng() * 0.35;
    burstIn = mem.rng() > 0.5;
    cooldown = 4 + mem.rng() * 4;
  }
  const seated = balance(view);
  // They feel the heel and sit out, a bit late and never all the way.
  const hike = seated.hike > 0 ? 0.5 : 0;
  return {
    memory: {
      ...mem,
      sign,
      since,
      delay,
      burst: Math.max(0, burst),
      burstIn,
      cooldown: Math.max(0, cooldown),
      slow,
      commit,
    },
    input: buttons({
      steer,
      sheetIn: 0,
      sheetOut: easeNow ? 0.8 : 0,
      hike,
      moveIn: 0,
    }),
  };
}
