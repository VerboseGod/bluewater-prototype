import type { SailMode } from '../sim/sail';
import type { RecoveryPhase } from '../recovery';

/** What a pilot is allowed to see. The same numbers the HUD already prints. */
export interface AgentView {
  time: number;
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
  speed: number;
  vFwd: number;
  leeway: number;
  heel: number;
  yawRate: number;
  sheet: number;
  aoa: number;
  awa: number;
  twa: number;
  windFrom: number;
  sail: SailMode;
  inIrons: boolean;
  capsized: boolean;
  recoveryPhase: RecoveryPhase;
  suggestedSheet: number;
  crew: number;
}

export interface MarkSpec {
  x: number;
  y: number;
  radius: number;
}

export interface StartSpec {
  /** `irons` is 0 kn, head to wind. Otherwise `placeCourse`. */
  mode?: 'course' | 'irons';
  twaDeg?: number;
  speedKn?: number;
  sign?: number;
  x?: number;
  y?: number;
}

/**
 * Thresholds that are present are enforced. Absent fields are not checked.
 * Numbers are the bar for this build; a miss stays a miss.
 */
export interface PassSpec {
  reachMark?: boolean;
  maxTime?: number;
  /** Upwind ground made good, knots, from start to the end of the run. */
  minRealizedVmgUpKn?: number;
  minTacks?: number;
  maxTacks?: number;
  minGybes?: number;
  maxCapsizes?: number;
  /** First moment speed and true-wind angle both clear the recover bar. */
  maxRecoverSeconds?: number;
  minRecoverSpeedKn?: number;
  minRecoverTwaDeg?: number;
  requireBackSail?: boolean;
  /** Documented beam-reach speed this fraction is measured against. */
  polarKn?: number;
  minPolarFraction?: number;
  /** Seconds at the end of the run averaged for the polar check. */
  settledWindow?: number;
  mobDone?: boolean;
  maxStuckSeconds?: number;
  /** Speed below this, in knots, counts as stuck. */
  stuckSpeedKn?: number;
  noNan?: boolean;
}

export type PilotId = 'expert' | 'novice' | 'monkey';
export type GoalId = 'beat' | 'run' | 'reach' | 'irons' | 'mob' | 'wander';

export interface ScenarioSpec {
  id: string;
  title: string;
  description: string;
  pilot: PilotId;
  goal: GoalId;
  /** `fast` is the vitest subset. `full` still runs in `npm run playtest`. */
  tier: 'fast' | 'full';
  /** When true, vitest fails the build if this scenario misses its thresholds. */
  ci: boolean;
  seed?: number;
  duration: number;
  windKn: number;
  /** m/s. Present so a run matches the 5.66 m/s feel tests, not a rounded knot. */
  windSpeed: number;
  windFrom: number;
  steady: boolean;
  waves: boolean;
  assisted: boolean;
  start: StartSpec;
  mark?: MarkSpec;
  laneM?: number;
  targetTwaDeg?: number;
  pass: PassSpec;
}

export interface PlaytestFile {
  title: string;
  scenarios: ScenarioSpec[];
}

export interface SamplePoint {
  t: number;
  speedKn: number;
  heelDeg: number;
  leewayDeg: number;
  awaDeg: number;
  twaDeg: number;
  vmgUpKn: number;
}

export interface TackStat {
  duration: number;
  /** Minimum speed during the tack divided by speed at entry. */
  kept: number;
}

export interface MetricsSummary {
  time: number;
  x: number;
  y: number;
  meanSpeedKn: number;
  maxSpeedKn: number;
  meanAbsHeelDeg: number;
  maxAbsHeelDeg: number;
  meanAbsLeewayDeg: number;
  meanAbsAwaDeg: number;
  meanAbsTwaDeg: number;
  realizedVmgUpKn: number;
  realizedVmgDownKn: number;
  bestVmgUpKn: number;
  bestVmgDownKn: number;
  tacks: number;
  gybes: number;
  tackStats: TackStat[];
  meanTackSeconds: number | null;
  meanTackKept: number | null;
  capsizes: number;
  maxStuckSeconds: number;
  stuckSpeedKn: number;
  nan: boolean;
  backSail: boolean;
  recoverAt: number | null;
  recoverSpeedKn: number | null;
  recoverTwaDeg: number | null;
  fellOffAt: number | null;
  reached: boolean;
  reachTime: number | null;
  closestM: number | null;
  settledSpeedKn: number | null;
  mobPassed: boolean;
  mobSeconds: number | null;
  mobFails: number;
  samples: SamplePoint[];
}

export interface ScenarioResult {
  id: string;
  title: string;
  description: string;
  pilot: PilotId;
  goal: GoalId;
  assisted: boolean;
  ci: boolean;
  passed: boolean;
  reasons: string[];
  wallMs: number;
  metrics: MetricsSummary;
}

export interface PlaytestReport {
  title: string;
  windKn: number;
  windSpeed: number;
  steady: boolean;
  waves: boolean;
  dt: number;
  wallMs: number;
  scenarios: ScenarioResult[];
  nonSailor: { pass: boolean; text: string };
  sailorTrust: { pass: boolean; text: string };
}
