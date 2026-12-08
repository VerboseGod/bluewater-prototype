import { KT, RAD } from '../../core/sim/math';
import type { SimSnapshot } from '../../core/sim/sim';

/** Forward speed the HUD prints. Sternway still reads as stopped. */
export function hudSpeedKn(vFwd: number): number {
  return Math.max(0, vFwd) * KT;
}

export interface IronsWatch {
  /** Seconds the show-condition has held. */
  hold: number;
  shown: boolean;
}

export function freshIronsWatch(): IronsWatch {
  return { hold: 0, shown: false };
}

/**
 * Show after ~1.5 s head-to-wind and stopped. Hide once the bow is off
 * or the boat has way on again.
 */
export function stepIronsWatch(watch: IronsWatch, snap: SimSnapshot, dt: number): IronsWatch {
  if (snap.recoveryPhase !== 'sailing' || snap.capsized) return freshIronsWatch();
  const speedKn = hudSpeedKn(snap.vFwd);
  const awaDeg = Math.abs(snap.awa) * RAD;
  if (awaDeg > 45 || speedKn > 1) return freshIronsWatch();
  const armed = speedKn < 0.3 && awaDeg < 30;
  const hold = armed ? watch.hold + dt : 0;
  return { hold, shown: watch.shown || hold >= 1.5 };
}

export interface IronsAssist {
  /** Seconds in irons with no back-sail input. */
  stuck: number;
  on: boolean;
  side: 'port' | 'starboard';
}

export function freshIronsAssist(): IronsAssist {
  return { stuck: 0, on: false, side: 'starboard' };
}

/**
 * Assisted only. After 8 s in irons with no back-sail input, bear away.
 * Manual, and a scripted lesson pilot, never do.
 */
export function stepIronsAssist(
  state: IronsAssist,
  snap: SimSnapshot,
  opts: { assisted: boolean; backSail: number; steer: number },
  dt: number,
): IronsAssist {
  if (!opts.assisted || snap.recoveryPhase !== 'sailing' || snap.capsized) return freshIronsAssist();
  const speedKn = hudSpeedKn(snap.vFwd);
  const awaDeg = Math.abs(snap.awa) * RAD;
  if (state.on && (awaDeg > 45 || speedKn > 1)) return freshIronsAssist();
  if (!snap.inIrons && !state.on) return freshIronsAssist();
  if (opts.backSail > 0.2 && !state.on) return { ...state, stuck: 0 };
  const stuck = state.on || !snap.inIrons ? state.stuck : state.stuck + dt;
  const side: 'port' | 'starboard' = state.on ? state.side : opts.steer < 0 ? 'port' : 'starboard';
  return { stuck, on: state.on || stuck >= 8, side };
}

/** Gentle helm once Assisted has taken the bear-away. Positive rudder falls off to starboard. */
export function assistHelm(steer: number): { rudder: number; backSail: number } {
  const sign = Math.sign(steer) || 1;
  return { rudder: sign * Math.max(Math.abs(steer), 0.48), backSail: 0.7 };
}

export function assistOverlayText(side: 'port' | 'starboard'): string {
  return `Still head to wind. Assisted backed the sail and steered the bow off to ${side}. Sheet in once it fills.`;
}

export function ironsOverlayText(gamepad: boolean, coop: boolean): string {
  if (gamepad && coop) {
    return 'Stuck head to wind (in irons). Hold LB to push the sail out (backing it), steer hard to one side, and the bow will fall away. Then sheet in.';
  }
  if (gamepad) {
    return 'Stuck head to wind (in irons). Hold RB to push the sail out (backing it), steer hard to one side, and the bow will fall away. Then sheet in.';
  }
  return 'Stuck head to wind (in irons). Hold E to push the sail out (backing it), steer hard with A or D, and the bow will fall away. Then sheet in with W.';
}
