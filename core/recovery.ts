import aids from './data/assisted.json';
import data from './data/recovery.json';

/**
 * Single-handed dinghy recovery, the RYA/ASA centreboard method.
 * Swim to the board, climb on, lean back until the mast comes up head to wind,
 * then climb in. Pure: no three.js, no clock, no input devices.
 */
export const RECOVERY = data;

export type RecoveryPhase = 'sailing' | 'swim' | 'lift' | 'in';

export interface Recovery {
  phase: RecoveryPhase;
  /** 0..1 climb onto the centreboard. */
  board: number;
  /** 0 = sail flat on the water, 1 = mast up. */
  lift: number;
  /** Seconds since the last recovery input. Assisted fallback. */
  idle: number;
  /** Best centreboard climb this capsize. Assisted stall timer. */
  bestBoard: number;
  /** Best mast lift this capsize. */
  bestLift: number;
  /** Seconds since that high-water last moved. */
  stall: number;
}

export interface RecoveryCommand {
  /** A held. Climb onto the board. */
  holdA: boolean;
  /** A pressed this step. Climb back in once the boat is up. */
  pressA: boolean;
  /**
   * Left stick Y, W3C standard: positive is pulled back.
   * Pulling back leans the sailor out and lifts the sail.
   */
  stickY: number;
  assisted: boolean;
}

export interface RecoveryResult {
  recovery: Recovery;
  /** The mast came up this step. The boat should be set head to wind. */
  righted: boolean;
  /** The sailor is back aboard. Normal sailing can resume. */
  aboard: boolean;
  /** Assisted righted the boat because recovery was not actually happening. */
  assistedRight: boolean;
}

export function freshRecovery(): Recovery {
  return { phase: 'sailing', board: 0, lift: 0, idle: 0, bestBoard: 0, bestLift: 0, stall: 0 };
}

export function beginRecovery(): Recovery {
  return { phase: 'swim', board: 0, lift: 0, idle: 0, bestBoard: 0, bestLift: 0, stall: 0 };
}

export function copyRecovery(value: Recovery | undefined): Recovery {
  if (!value) return freshRecovery();
  const phase = value.phase;
  if (phase !== 'sailing' && phase !== 'swim' && phase !== 'lift' && phase !== 'in') return freshRecovery();
  return {
    phase,
    board: clamp01(value.board),
    lift: clamp01(value.lift),
    idle: Number.isFinite(value.idle) ? Math.max(0, value.idle) : 0,
    bestBoard: clamp01(value.bestBoard ?? 0),
    bestLift: clamp01(value.bestLift ?? 0),
    stall: Number.isFinite(value.stall) ? Math.max(0, value.stall ?? 0) : 0,
  };
}

/** Heel to draw while recovering. Positive rolls the mast to starboard. Sailing uses the sim heel. */
export function visualHeel(phase: RecoveryPhase, lift: number, side: number): number {
  if (phase === 'sailing' || phase === 'in') return 0;
  const sign = side < 0 ? -1 : 1;
  return sign * (Math.PI / 2) * (1 - clamp01(lift));
}

export function recoveryLine(phase: RecoveryPhase): string {
  if (phase === 'lift') return data.lines.lift;
  if (phase === 'in') return data.lines.in;
  return data.lines.swim;
}

export function recoveryGloss(phase: RecoveryPhase): string {
  if (phase === 'lift') return data.gloss.lift;
  if (phase === 'in') return data.gloss.in;
  return data.gloss.swim;
}

export function assistedRightLine(): string {
  return data.lines.assistedRight;
}

export function stepRecovery(state: Recovery, cmd: RecoveryCommand, dt: number): RecoveryResult {
  if (state.phase === 'sailing') return { recovery: state, righted: false, aboard: false, assistedRight: false };
  const step = Math.max(0, dt);
  const assisted = cmd.assisted;
  const boardSeconds = assisted ? data.boardSecondsAssist : data.boardSeconds;
  const liftSeconds = assisted ? data.liftSecondsAssist : data.liftSeconds;
  const stickNeed = assisted ? data.stickBackAssist : data.stickBack;
  const pulled = cmd.stickY > 0.18 ? cmd.stickY : 0;
  const pulling = pulled >= stickNeed;
  const holding = cmd.holdA;
  const acted = holding || pulling || cmd.pressA;
  let phase: RecoveryPhase = state.phase;
  let board = state.board;
  let lift = state.lift;
  let idle = acted ? 0 : state.idle + step;
  if (assisted && idle >= data.assistFallbackSeconds) {
    return rightedByAssist();
  }
  let righted = false;
  let aboard = false;
  if (phase === 'swim') {
    board = holding ? Math.min(1, board + step / boardSeconds) : Math.max(0, board - step / boardSeconds);
    if (board >= 1) {
      phase = 'lift';
      board = 1;
    }
  } else if (phase === 'lift') {
    lift = pulling ? Math.min(1, lift + step / liftSeconds) : Math.max(0, lift - step / data.sinkSeconds);
    if (lift >= 1) {
      phase = 'in';
      lift = 1;
      righted = true;
    }
  } else if (phase === 'in' && cmd.pressA) {
    phase = 'sailing';
    aboard = true;
  }
  let bestBoard = state.bestBoard ?? 0;
  let bestLift = state.bestLift ?? 0;
  let stall = state.stall ?? 0;
  if (assisted && aids.capsizeRight) {
    const climbed = board > bestBoard + 0.02;
    const lifted = lift > bestLift + 0.02;
    const advanced = phase !== state.phase;
    if (climbed) bestBoard = board;
    if (lifted) bestLift = lift;
    stall = climbed || lifted || advanced ? 0 : stall + step;
    if (stall >= aids.capsizeRightSeconds) return rightedByAssist();
  }
  return {
    recovery: { phase, board, lift, idle, bestBoard, bestLift, stall },
    righted,
    aboard,
    assistedRight: false,
  };
}

function rightedByAssist(): RecoveryResult {
  return {
    recovery: { phase: 'sailing', board: 1, lift: 1, idle: 0, bestBoard: 1, bestLift: 1, stall: 0 },
    righted: true,
    aboard: true,
    assistedRight: true,
  };
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}
