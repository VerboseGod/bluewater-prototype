import { FIXED_DT } from '../step';
import { KT, RAD } from '../sim/math';
import type { SimSnapshot } from '../sim/sim';
import type { BoatInput } from '../input';
import type { MetricsSummary, PassSpec, SamplePoint, ScenarioSpec, TackStat } from './types';

const TACK_ARM = 47 * (Math.PI / 180);
const TACK_ENTER = 44 * (Math.PI / 180);
const TACK_EXIT = 45 * (Math.PI / 180);

interface TackWatch {
  armed: boolean;
  started: boolean;
  start: number;
  entry: number;
  min: number;
  fromSign: number;
  records: TackStat[];
}

export interface MetricsAccum {
  spec: ScenarioSpec;
  x0: number;
  y0: number;
  windFrom: number;
  n: number;
  sumSpeed: number;
  maxSpeed: number;
  sumHeel: number;
  maxHeel: number;
  sumLeeway: number;
  sumAwa: number;
  sumTwa: number;
  stuck: number;
  maxStuck: number;
  nan: boolean;
  backSail: boolean;
  recoverAt: number | null;
  recoverSpeedKn: number | null;
  recoverTwaDeg: number | null;
  fellOffAt: number | null;
  reached: boolean;
  reachTime: number | null;
  closest: number | null;
  settledSum: number;
  settledN: number;
  lastSample: number;
  samples: SamplePoint[];
  tack: TackWatch;
  last: SimSnapshot | null;
}

export function openMetrics(spec: ScenarioSpec, x0: number, y0: number, windFrom: number): MetricsAccum {
  return {
    spec,
    x0,
    y0,
    windFrom,
    n: 0,
    sumSpeed: 0,
    maxSpeed: 0,
    sumHeel: 0,
    maxHeel: 0,
    sumLeeway: 0,
    sumAwa: 0,
    sumTwa: 0,
    stuck: 0,
    maxStuck: 0,
    nan: false,
    backSail: false,
    recoverAt: null,
    recoverSpeedKn: null,
    recoverTwaDeg: null,
    fellOffAt: null,
    reached: false,
    reachTime: null,
    closest: spec.mark ? Math.hypot(x0 - spec.mark.x, y0 - spec.mark.y) : null,
    settledSum: 0,
    settledN: 0,
    lastSample: -10,
    samples: [],
    tack: { armed: false, started: false, start: 0, entry: 0, min: 0, fromSign: 1, records: [] },
    last: null,
  };
}

function finite(snap: SimSnapshot): boolean {
  const values = [snap.x, snap.y, snap.heading, snap.vx, snap.vy, snap.speed, snap.vFwd, snap.heel, snap.sheet, snap.awa, snap.twa, snap.leeway, snap.yawRate];
  return values.every((value) => Number.isFinite(value));
}

export function observe(metrics: MetricsAccum, snap: SimSnapshot, input: BoatInput): void {
  metrics.last = snap;
  metrics.n += 1;
  if (!finite(snap)) metrics.nan = true;
  const speedKn = snap.speed * KT;
  const heel = Math.abs(snap.heel) * RAD;
  const leeway = Math.abs(snap.leeway) * RAD;
  const awa = Math.abs(snap.awa) * RAD;
  const twa = Math.abs(snap.twa) * RAD;
  metrics.sumSpeed += speedKn;
  metrics.maxSpeed = Math.max(metrics.maxSpeed, speedKn);
  metrics.sumHeel += heel;
  metrics.maxHeel = Math.max(metrics.maxHeel, heel);
  metrics.sumLeeway += leeway;
  metrics.sumAwa += awa;
  metrics.sumTwa += twa;
  const stuckBelow = metrics.spec.pass.stuckSpeedKn ?? 0.1;
  if (speedKn < stuckBelow) metrics.stuck += FIXED_DT;
  else metrics.stuck = 0;
  metrics.maxStuck = Math.max(metrics.maxStuck, metrics.stuck);
  if ((input.backSail ?? 0) > 0.4) metrics.backSail = true;
  if (metrics.fellOffAt == null && (twa > 45 || awa > 50) && snap.recoveryPhase === 'sailing') {
    metrics.fellOffAt = snap.time;
  }
  const needKn = metrics.spec.pass.minRecoverSpeedKn ?? 1;
  const needTwa = metrics.spec.pass.minRecoverTwaDeg ?? 40;
  const wayKn = Math.max(0, snap.vFwd) * KT;
  if (
    metrics.spec.goal === 'irons' &&
    metrics.recoverAt == null &&
    !snap.inIrons &&
    snap.recoveryPhase === 'sailing' &&
    !snap.capsized &&
    wayKn >= needKn &&
    twa >= needTwa
  ) {
    metrics.recoverAt = snap.time;
    metrics.recoverSpeedKn = wayKn;
    metrics.recoverTwaDeg = twa;
  }
  if (metrics.spec.mark) {
    const dist = Math.hypot(snap.x - metrics.spec.mark.x, snap.y - metrics.spec.mark.y);
    metrics.closest = metrics.closest == null ? dist : Math.min(metrics.closest, dist);
    if (!metrics.reached && dist <= metrics.spec.mark.radius) {
      metrics.reached = true;
      metrics.reachTime = snap.time;
    }
  }
  const settleFor = metrics.spec.pass.settledWindow ?? 0;
  if (settleFor > 0 && snap.time >= metrics.spec.duration - settleFor) {
    metrics.settledSum += speedKn;
    metrics.settledN += 1;
  }
  noteTack(metrics.tack, snap);
  if (snap.time - metrics.lastSample >= 5) {
    metrics.lastSample = snap.time;
    const up = snap.vx * Math.cos(metrics.windFrom) + snap.vy * Math.sin(metrics.windFrom);
    metrics.samples.push({
      t: round(snap.time),
      speedKn: round(speedKn),
      heelDeg: round(snap.heel * RAD),
      leewayDeg: round(snap.leeway * RAD),
      awaDeg: round(snap.awa * RAD),
      twaDeg: round(snap.twa * RAD),
      vmgUpKn: round(up * KT),
    });
  }
}

function noteTack(tack: TackWatch, snap: SimSnapshot): void {
  const abs = Math.abs(snap.twa);
  const sign = Math.sign(snap.twa) || tack.fromSign;
  if (!tack.started && abs > TACK_ARM && snap.vFwd > 1.15 && snap.recoveryPhase === 'sailing') {
    tack.armed = true;
    tack.entry = snap.speed;
    tack.min = snap.speed;
    tack.fromSign = sign;
    tack.start = snap.time;
  } else if (tack.armed) {
    tack.min = Math.min(tack.min, snap.speed);
  }
  if (tack.armed && !tack.started && abs < TACK_ENTER) tack.started = true;
  if (!tack.started) return;
  tack.min = Math.min(tack.min, snap.speed);
  const flipped = sign !== 0 && sign !== tack.fromSign && abs > TACK_EXIT;
  const gaveUp = snap.time - tack.start > 14;
  if (!flipped && !gaveUp) return;
  if (flipped && tack.entry > 0.4) {
    tack.records.push({
      duration: snap.time - tack.start,
      kept: tack.min / tack.entry,
    });
  }
  tack.started = false;
  tack.armed = false;
}

export function summarize(
  metrics: MetricsAccum,
  tacks: number,
  gybes: number,
  capsizes: number,
  bestVmgUp: number,
  bestVmgDown: number,
  mob: { passed: boolean; seconds: number | null; fails: number },
): MetricsSummary {
  const snap = metrics.last;
  const time = snap?.time ?? 0;
  const n = Math.max(1, metrics.n);
  const along =
    ((snap?.x ?? metrics.x0) - metrics.x0) * Math.cos(metrics.windFrom) +
    ((snap?.y ?? metrics.y0) - metrics.y0) * Math.sin(metrics.windFrom);
  const stats = metrics.tack.records;
  const mean = (pick: (stat: TackStat) => number) =>
    stats.length ? stats.reduce((sum, stat) => sum + pick(stat), 0) / stats.length : null;
  return {
    time,
    x: snap?.x ?? metrics.x0,
    y: snap?.y ?? metrics.y0,
    meanSpeedKn: metrics.sumSpeed / n,
    maxSpeedKn: metrics.maxSpeed,
    meanAbsHeelDeg: metrics.sumHeel / n,
    maxAbsHeelDeg: metrics.maxHeel,
    meanAbsLeewayDeg: metrics.sumLeeway / n,
    meanAbsAwaDeg: metrics.sumAwa / n,
    meanAbsTwaDeg: metrics.sumTwa / n,
    realizedVmgUpKn: time > 0.5 ? (along / time) * KT : 0,
    realizedVmgDownKn: time > 0.5 ? (-along / time) * KT : 0,
    bestVmgUpKn: bestVmgUp * KT,
    bestVmgDownKn: bestVmgDown * KT,
    tacks,
    gybes,
    tackStats: stats,
    meanTackSeconds: mean((stat) => stat.duration),
    meanTackKept: mean((stat) => stat.kept),
    capsizes,
    maxStuckSeconds: metrics.maxStuck,
    stuckSpeedKn: metrics.spec.pass.stuckSpeedKn ?? 0.1,
    nan: metrics.nan,
    backSail: metrics.backSail,
    recoverAt: metrics.recoverAt,
    recoverSpeedKn: metrics.recoverSpeedKn,
    recoverTwaDeg: metrics.recoverTwaDeg,
    fellOffAt: metrics.fellOffAt,
    reached: metrics.reached,
    reachTime: metrics.reachTime,
    closestM: metrics.closest,
    settledSpeedKn: metrics.settledN > 0 ? metrics.settledSum / metrics.settledN : null,
    mobPassed: mob.passed,
    mobSeconds: mob.seconds,
    mobFails: mob.fails,
    samples: metrics.samples,
  };
}

export function judge(pass: PassSpec, metrics: MetricsSummary): string[] {
  const reasons: string[] = [];
  if (pass.noNan && metrics.nan) reasons.push('NaN in the boat state');
  if (pass.maxStuckSeconds != null && metrics.maxStuckSeconds > pass.maxStuckSeconds) {
    reasons.push(
      `stuck ${metrics.maxStuckSeconds.toFixed(1)} s below ${metrics.stuckSpeedKn} kn with no recovery`,
    );
  }
  if (pass.maxCapsizes != null && metrics.capsizes > pass.maxCapsizes) {
    reasons.push(`${metrics.capsizes} capsize${metrics.capsizes === 1 ? '' : 's'}`);
  }
  if (pass.reachMark) {
    if (!metrics.reached) {
      reasons.push(`missed the mark, closest ${metrics.closestM == null ? '—' : metrics.closestM.toFixed(1)} m`);
    } else if (pass.maxTime != null && (metrics.reachTime ?? Infinity) > pass.maxTime) {
      reasons.push(`reached the mark in ${(metrics.reachTime ?? 0).toFixed(1)} s, limit ${pass.maxTime} s`);
    }
  }
  if (pass.minRealizedVmgUpKn != null && metrics.realizedVmgUpKn < pass.minRealizedVmgUpKn) {
    reasons.push(`upwind VMG ${metrics.realizedVmgUpKn.toFixed(2)} kn, need ${pass.minRealizedVmgUpKn}`);
  }
  if (pass.minTacks != null && metrics.tacks < pass.minTacks) reasons.push(`${metrics.tacks} tacks, need ${pass.minTacks}`);
  if (pass.maxTacks != null && metrics.tacks > pass.maxTacks) reasons.push(`${metrics.tacks} tacks, limit ${pass.maxTacks}`);
  if (pass.minGybes != null && metrics.gybes < pass.minGybes) reasons.push(`${metrics.gybes} gybes, need ${pass.minGybes}`);
  if (pass.requireBackSail && !metrics.backSail) reasons.push('back-sail was never held');
  if (pass.maxRecoverSeconds != null) {
    if (metrics.recoverAt == null) {
      reasons.push(
        `did not reach ${pass.minRecoverSpeedKn ?? 1} kn and ${pass.minRecoverTwaDeg ?? 40}° off the wind within ${metrics.time.toFixed(1)} s`,
      );
    } else if (metrics.recoverAt > pass.maxRecoverSeconds) {
      reasons.push(`recovered in ${metrics.recoverAt.toFixed(1)} s, limit ${pass.maxRecoverSeconds} s`);
    }
  }
  if (pass.polarKn != null && pass.minPolarFraction != null) {
    const speed = metrics.settledSpeedKn ?? metrics.meanSpeedKn;
    const need = pass.polarKn * pass.minPolarFraction;
    if (speed < need) {
      reasons.push(`settled ${speed.toFixed(2)} kn, polar ${pass.polarKn} kn, need ${need.toFixed(2)}`);
    }
  }
  if (pass.mobDone && !metrics.mobPassed) {
    reasons.push(`man-overboard drill not finished (${metrics.mobFails} failed attempts)`);
  }
  if (pass.mobDone && metrics.mobPassed && pass.maxTime != null && (metrics.mobSeconds ?? Infinity) > pass.maxTime) {
    reasons.push(`picked up in ${(metrics.mobSeconds ?? 0).toFixed(0)} s, limit ${pass.maxTime} s`);
  }
  return reasons;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
