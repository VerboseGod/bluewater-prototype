import { smoothstep } from './math';

/**
 * Backing the sail while head-to-wind.
 * Rudder force is still ½ρv², so it uses the speed through the water in either
 * direction and does nothing at a dead stop. Windage on the hull and a luffing
 * sail already pushes the boat slowly astern. Holding the boom out against the
 * wind yaws the bow off the wind at zero boat speed, and adds a little more sternway.
 */

export interface IronsInput {
  /** True-wind angle, radians. 0 is dead head-to-wind. */
  twa: number;
  /** Apparent-wind speed, m/s. */
  aws: number;
  yawRate: number;
  /** -1..1. Positive steers the bow to starboard while there is forward way. */
  steer: number;
  /** 0..1. How hard the sail is being held aback. */
  back: number;
}

export interface IronsForce {
  /** Extra forward force, newtons. Negative is sternway. */
  drive: number;
  /** Extra starboard force, newtons. */
  side: number;
  /** Extra yaw moment, N·m. Negative yaws the bow to starboard. */
  yaw: number;
}

/** Boom angle while the sail is held aback, or null when the sheet should weather-vane. */
export function backedBoom(steer: number, twa: number, back: number): number | null {
  if (back < 0.2 || Math.abs(twa) > 1.05) return null;
  const steerSign = Math.sign(steer) || 1;
  // Full out while head-to-wind, then let the boom come back as the bow falls off.
  const hold = smoothstep(0.95, 0.22, Math.abs(twa));
  return -steerSign * (0.3 + 0.75 * hold);
}

export function ironsForces(input: IronsInput): IronsForce {
  const twaAbs = Math.abs(input.twa);
  const wind = Math.min(2.2, Math.max(0.25, (input.aws / 5.66) ** 2));
  const back = Math.max(0, Math.min(1, input.back));
  if (back < 0.05) return { drive: 0, side: 0, yaw: 0 };

  const steerSign = Math.sign(input.steer) || 1;
  const authority = smoothstep(1.2, 0.3, twaAbs);
  // Ease off once the bow is already swinging, so the boat does not spin through a gybe.
  const spin = smoothstep(1.05, 0.2, Math.abs(input.yawRate));
  const moment = 32 * back * authority * spin * wind;
  // The boom is held out on the side opposite the helm. Wind on that sail
  // yaws the bow off the wind even when the boat is stopped. The same hold
  // adds a little sternway.
  return {
    drive: -8 * back * authority * wind,
    side: -steerSign * 6 * back * authority * wind,
    yaw: -steerSign * moment,
  };
}
