import aids from './data/assisted.json';
import { neutralInput, withSheetNet, type BoatInput } from './input';
import { DEG, KT, clamp } from './sim/math';
import { boatPort, steerToTwa } from './agent/helm';
import type { AgentView } from './agent/types';

/** Switches for the teaching aids. Manual never reads them. */
export const ASSISTED = aids;

export interface AssistMark {
  x: number;
  y: number;
}

export interface AssistMemory {
  /** Seconds in irons with no committed back-sail. The 8 s bear-away. */
  stuck: number;
  on: boolean;
  side: number;
  /** Last tiller we actually sent, for the damper. */
  steer: number;
  /** Sign of true-wind angle the tack helper is turning toward. 0 is idle. */
  tackSign: number;
  tackAge: number;
  /** Seconds spent stopped and too close to the wind. */
  pinch: number;
  /** Seconds the layline cue has been saying to tack. */
  guide: number;
  cue: string;
  /** Player has trimmed or eased. Assisted leaves that sheet alone until a tack or gybe. */
  sheetHeld: boolean;
  /** Seconds since the player last moved the sheet. */
  sheetQuiet: number;
  /** Last settled true-wind sign, so a completed tack can release the sheet hold. */
  lastTwaSign: number;
  /** After a tack or gybe, wait for the triggers to come up before Assisted may trim again. */
  tackRelease: boolean;
}

export function freshAssist(): AssistMemory {
  return {
    stuck: 0,
    on: false,
    side: 1,
    steer: 0,
    tackSign: 0,
    tackAge: 0,
    pinch: 0,
    guide: 0,
    cue: '',
    sheetHeld: false,
    sheetQuiet: 99,
    lastTwaSign: 0,
    tackRelease: false,
  };
}

/**
 * Assisted-only shaping of the same stick a player sends.
 * Flags live in core/data/assisted.json. Off means that aid does nothing.
 * Player trim and helm win: Assisted never undoes a sheet the sailor set,
 * and never takes the tiller while the stick is deflected.
 */
export function applyAssisted(
  input: BoatInput,
  view: AgentView,
  mem: AssistMemory,
  dt: number,
  mark?: AssistMark | null,
): { input: BoatInput; memory: AssistMemory } {
  if (view.recoveryPhase !== 'sailing' || view.capsized) {
    return { input, memory: { ...mem, cue: '' } };
  }
  let next = { ...input };
  let tackSign = mem.tackSign;
  let tackAge = mem.tackAge;
  let pinch = mem.pinch;
  let guide = mem.guide;
  let eased = false;
  let sheetHeld = mem.sheetHeld;
  let sheetQuiet = mem.sheetQuiet;
  let tackRelease = mem.tackRelease;
  const playerSheet = next.sheetIn > 0.18 || next.sheetOut > 0.18;
  const twaSign = Math.sign(view.twa) || mem.lastTwaSign || 1;
  const tacked =
    mem.lastTwaSign !== 0 &&
    twaSign !== mem.lastTwaSign &&
    Math.abs(view.twa) > 36 * DEG;
  if (tacked) tackRelease = true;
  if (tackRelease && !playerSheet) {
    sheetHeld = false;
    tackRelease = false;
    sheetQuiet = 99;
  } else if (playerSheet) {
    sheetHeld = true;
    sheetQuiet = 0;
  } else {
    sheetQuiet += dt;
  }

  const words = ASSISTED.markCue || ASSISTED.markGuide ? upwindCue(view, mark ?? null) : '';
  const cue = ASSISTED.markCue ? words : '';
  if (ASSISTED.markGuide && words.startsWith('Tack') && tackSign === 0 && view.vFwd * KT > 1.5) {
    guide += dt;
    if (guide > 3.5 && Math.abs(next.steer) < 0.12) {
      const sign = Math.sign(view.twa) || 1;
      tackSign = -sign;
      tackAge = 0;
      guide = 0;
    }
  } else {
    guide = Math.max(0, guide - dt);
  }

  if (ASSISTED.tackHelper) {
    const helped = tackHelp(next, view, tackSign, tackAge, dt);
    next = helped.input;
    tackSign = helped.tackSign;
    tackAge = helped.tackAge;
    eased = helped.eased;
  } else {
    tackSign = 0;
    tackAge = 0;
  }

  if (ASSISTED.nogoGuard && tackSign === 0) {
    const guarded = nogoGuard(next, view, pinch, dt, mem.side, sheetHeld);
    next = guarded.input;
    pinch = guarded.pinch;
    if (guarded.eased) eased = true;
  } else if (!view.inIrons) {
    pinch = 0;
  }

  const irons = ironsAssist(next, view, mem, dt);
  next = irons.input;

  const helmBusy = Math.abs(input.steer) > 0.12;
  if (
    ASSISTED.tillerDamp &&
    tackSign === 0 &&
    !view.inIrons &&
    !helmBusy &&
    words.startsWith('Hold') &&
    view.vFwd * KT > 0.8
  ) {
    const sign = Math.sign(view.twa) || 1;
    const want = steerToTwa(view.twa, sign * 72 * DEG, 0.32);
    next = { ...next, steer: want * 0.55 + next.steer * 0.45 };
  }

  if (ASSISTED.sheetTrim && !eased && !playerSheet && !sheetHeld) {
    const want = Math.min(0.82, view.suggestedSheet);
    const gap = want - view.sheet;
    if (gap > 0.04) {
      next = { ...next, sheetIn: Math.min(0.4, Math.max(next.sheetIn, gap * 2.2)), sheetOut: 0 };
    } else if (gap < -0.04) {
      next = { ...next, sheetOut: Math.min(0.4, Math.max(next.sheetOut, -gap * 2.2)), sheetIn: 0 };
    }
  }

  let steer = irons.steer;
  if (ASSISTED.tillerDamp && Math.abs(next.steer) > ASSISTED.tillerLimit) {
    const target = Math.sign(next.steer) * ASSISTED.tillerLimit;
    const step = ASSISTED.tillerRate * dt;
    steer = mem.steer + clamp(target - mem.steer, -step, step);
    next = { ...next, steer };
  } else {
    steer = next.steer;
  }

  return {
    input: withSheetNet(next),
    memory: {
      stuck: irons.stuck,
      on: irons.on,
      side: irons.side,
      steer,
      tackSign,
      tackAge,
      pinch,
      guide,
      cue,
      sheetHeld,
      sheetQuiet,
      lastTwaSign: Math.abs(view.twa) > 36 * DEG ? twaSign : mem.lastTwaSign || twaSign,
      tackRelease,
    },
  };
}

function tackHelp(
  input: BoatInput,
  view: AgentView,
  tackSign: number,
  tackAge: number,
  dt: number,
): { input: BoatInput; tackSign: number; tackAge: number; eased: boolean } {
  const yaw = view.yawRate;
  const abs = Math.abs(view.twa);
  const toward = yaw > 0 ? -1 : 1;
  const helmBusy = Math.abs(input.steer) > 0.12;
  if (tackSign === 0 && abs < 42 * DEG && Math.abs(yaw) > 0.28 && view.vFwd > 0.8 && !helmBusy) {
    if (Math.sign(view.twa) !== toward || abs < 28 * DEG) {
      tackSign = toward;
      tackAge = 0;
    }
  }
  if (tackSign === 0) return { input, tackSign, tackAge, eased: false };
  tackAge += dt;
  if (tackAge > 1.2 && view.vFwd < 0.5) return { input, tackSign: 0, tackAge: 0, eased: false };
  const arrived = Math.sign(view.twa) === tackSign && abs > 50 * DEG;
  if (arrived || tackAge > 8) return { input, tackSign: 0, tackAge: 0, eased: false };
  // Player helm always wins. The helper only finishes a turn the sailor has left.
  if (helmBusy) return { input, tackSign, tackAge, eased: false };
  let next = { ...input, steer: tackSign * 0.34 };
  let eased = false;
  if (abs < 45 * DEG && input.sheetIn < 0.18 && input.sheetOut < 0.18) {
    next = { ...next, sheetIn: 0, sheetOut: Math.max(next.sheetOut, 0.55) };
    eased = true;
  }
  return { input: next, tackSign, tackAge, eased };
}

function nogoGuard(
  input: BoatInput,
  view: AgentView,
  pinch: number,
  dt: number,
  side: number,
  sheetHeld: boolean,
): { input: BoatInput; pinch: number; eased: boolean } {
  const slow = view.vFwd * KT < ASSISTED.nogoMaxKn && Math.abs(view.yawRate) < 0.22;
  const close = Math.abs(view.twa) < ASSISTED.nogoDeg * DEG;
  const helmBusy = Math.abs(input.steer) > 0.12;
  if (view.inIrons) {
    const sign = Math.sign(view.twa) || side || 1;
    return {
      input: {
        ...input,
        steer: helmBusy ? input.steer : sign * Math.max(Math.abs(input.steer), 0.85),
        backSail: 1,
        sheetIn: 0,
        sheetOut: 1,
      },
      pinch: pinch + dt,
      eased: true,
    };
  }
  if (slow && close) {
    const held = pinch + dt;
    if (held < 0.6) return { input, pinch: held, eased: false };
    const sign = Math.sign(view.twa) || side || 1;
    const steer = helmBusy ? input.steer : input.steer * sign < 0.2 ? sign * 0.42 : input.steer;
    const playerSheet = input.sheetIn > 0.18 || input.sheetOut > 0.18 || sheetHeld;
    return {
      input: {
        ...input,
        steer,
        sheetIn: playerSheet ? input.sheetIn : 0,
        sheetOut: playerSheet ? input.sheetOut : Math.max(input.sheetOut, 0.6),
      },
      pinch: held,
      eased: !playerSheet,
    };
  }
  return { input, pinch: 0, eased: false };
}

/** The 8 s Assisted bear-away. Same numbers the irons overlay already uses. */
function ironsAssist(
  input: BoatInput,
  view: AgentView,
  mem: AssistMemory,
  dt: number,
): { input: BoatInput; stuck: number; on: boolean; side: number; steer: number } {
  const speedKn = Math.max(0, view.vFwd) * KT;
  const awaDeg = Math.abs(view.awa) * (180 / Math.PI);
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
  if (on && (input.backSail ?? 0) <= 0.2) {
    const sign = Math.sign(input.steer) || side || 1;
    const steer = sign * Math.max(Math.abs(input.steer), 0.48);
    return { input: { ...input, steer, backSail: 0.7 }, stuck, on, side, steer };
  }
  return { input, stuck, on, side, steer: input.steer };
}

/** Layline line for an upwind mark. Empty when the mark is downwind or the flag is off. */
export function upwindCue(view: AgentView, mark: AssistMark | null): string {
  if (!mark) return '';
  const dx = mark.x - view.x;
  const dy = mark.y - view.y;
  const along = dx * Math.cos(view.windFrom) + dy * Math.sin(view.windFrom);
  if (along < 18) return '';
  const sign = Math.sign(view.twa) || 1;
  const port = boatPort(view, mark.x, mark.y);
  const wrong = (sign > 0 && port < -24) || (sign < 0 && port > 24);
  if (wrong && view.vFwd * KT > 1) return 'Tack now. The mark is on the other layline.';
  return 'Hold this tack. The layline is the groove that fetches the mark.';
}

/** Fill a partial stick the way the harness does, so a caller can pass Controls. */
export function boatFromStick(partial: Partial<BoatInput>): BoatInput {
  return withSheetNet({ ...neutralInput(), ...partial });
}
