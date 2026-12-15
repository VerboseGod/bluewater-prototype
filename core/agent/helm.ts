import { neutralInput, withSheetNet, type BoatInput } from '../input';
import { clamp, wrapPi } from '../sim/math';
import type { AgentView } from './types';

export function buttons(partial: Partial<BoatInput>): BoatInput {
  return withSheetNet({ ...neutralInput(), ...partial });
}

/** Positive rudder increases true-wind angle. Gain stays under rudder stall. */
export function steerToTwa(twa: number, target: number, limit = 0.42): number {
  return clamp((target - twa) * 1.15, -limit, limit);
}

export function trimToward(view: AgentView, want: number): { sheetIn: number; sheetOut: number } {
  const err = want - view.sheet;
  if (err > 0.03) return { sheetIn: clamp(0.4 + err * 2.2, 0, 1), sheetOut: 0 };
  if (err < -0.03) return { sheetIn: 0, sheetOut: clamp(0.4 - err * 2.2, 0, 1) };
  return { sheetIn: 0, sheetOut: 0 };
}

/**
 * Hike only while the boat is heeled to leeward. A held hike walks the
 * sailor all the way out and stalls the boat.
 */
export function balance(view: AgentView): { hike: number; moveIn: number } {
  const windward = -(Math.sign(view.awa) || Math.sign(view.twa) || 1);
  const along = view.crew * windward;
  const leeHeel = -view.heel * windward;
  if (leeHeel > 0.16 && along < 0.55) return { hike: 0.7, moveIn: 0 };
  if (leeHeel < -0.1) return { hike: 0, moveIn: 0.65 };
  return { hike: 0, moveIn: 0 };
}

/** Port of the upwind axis, so a positive value is to port of the mark. */
export function boatPort(view: AgentView, markX: number, markY: number): number {
  const px = -Math.sin(view.windFrom);
  const py = Math.cos(view.windFrom);
  return (view.x - markX) * px + (view.y - markY) * py;
}

export function headingForTwa(windFrom: number, sign: number, twaAbs: number): number {
  return wrapPi(windFrom - sign * twaAbs);
}

/** Absolute heading error if this tack's course were pointed at the mark. */
export function courseMiss(view: AgentView, markX: number, markY: number, sign: number, twaAbs: number): number {
  const course = headingForTwa(view.windFrom, sign, twaAbs);
  const bearing = Math.atan2(markY - view.y, markX - view.x);
  return Math.abs(wrapPi(bearing - course));
}

/**
 * True when the mark sits in this tack's sailing lane, ahead and upwind.
 * A mark within a few lengths counts as laid so the last approach can aim.
 */
export function laysMark(
  view: AgentView,
  markX: number,
  markY: number,
  sign: number,
  twaAbs: number,
  margin: number,
): boolean {
  const dx = markX - view.x;
  const dy = markY - view.y;
  if (Math.hypot(dx, dy) < 12) return true;
  const along = dx * Math.cos(view.windFrom) + dy * Math.sin(view.windFrom);
  if (along < 8) return false;
  return courseMiss(view, markX, markY, sign, twaAbs) < margin;
}

/** Sheet fraction for best angle of attack, eased a touch when the sail is stalled. */
export function speedSheet(view: AgentView): number {
  let want = view.suggestedSheet;
  if (view.sail === 'stalled' || view.aoa > 0.55) want = Math.max(0.08, want - 0.1);
  if (view.sail === 'luffing' || view.aoa < 0.12) want = Math.min(1, Math.max(want, view.sheet + 0.08));
  return want;
}

export function upwindMade(view: AgentView, x0: number, y0: number): number {
  const dx = view.x - x0;
  const dy = view.y - y0;
  return dx * Math.cos(view.windFrom) + dy * Math.sin(view.windFrom);
}

/** Capsize prompts are explicit. Every pilot that is trying to sail follows them. */
export function recoveryInput(view: AgentView): BoatInput | null {
  if (!view.capsized && view.recoveryPhase === 'sailing') return null;
  if (view.recoveryPhase === 'lift') return buttons({ stickY: 1 });
  if (view.recoveryPhase === 'in') return buttons({ pressA: true, hike: 1 });
  return buttons({ holdA: true, hike: 1 });
}
