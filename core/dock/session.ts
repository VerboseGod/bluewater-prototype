import type { ScenarioInput as InputState } from '../input';
import { KT } from '../sim/math';
import { waterSpeed } from '../sim/lowspeed';
import { freshRecovery } from '../recovery';
import { Simulation, type BoatState } from '../sim/sim';
import { AnchorRig } from './anchor';
import { resolveContact, type ImpactClass } from './contact';
import { ANCHORAGE, DEPTH, DOCK_WIND, PONTOON, START, TIDE_MS, WINDS, alongsideAngleDeg, type WindId } from './layout';
import { cleatDistance, holdLines, holdMooring, mooringReadiness, nearerFairlead } from './mooring';
import { glossFor } from './prompts';
import { DockPilot } from './practice';
import { Scoreboard, type DockReport } from './score';
import { NEAR_CLEAT_M, alongsideOk, hullGap, isBump } from './thresholds';

export interface HarbourState {
  x: number;
  y: number;
  heading: number;
  anchorDown: boolean;
  anchorX: number;
  anchorY: number;
  anchorHeld: boolean;
  moored: boolean;
  linesTied: boolean;
  fairX: number;
  fairY: number;
  time: number;
}

export interface Strip {
  text: string;
  kind: 'info' | 'good' | 'bad';
  gloss: string;
}

export interface AnchorState {
  down: boolean;
  x: number;
  y: number;
  rode: number;
  setSpeed: number;
  dragged: number;
  driftBackKn: number;
  latchedSet: boolean;
  held: boolean;
  dragging: boolean;
}

export interface ScoreState {
  approachKn: number | null;
  impactMs: number;
  impactClass: ImpactClass;
  distAtStop: number | null;
  angleAtStopDeg: number | null;
  t0: number;
  tMoored: number | null;
  tHeld: number | null;
  gated: boolean;
  stopped: boolean;
  axis: number;
  berthed: boolean;
  bumps: number[];
}

/** Plain dock attempt. `stepDock` is one fixed tick of this struct. */
export interface DockState {
  boat: BoatState;
  windIndex: number;
  tide: boolean;
  moored: boolean;
  mooredOnce: boolean;
  linesTied: boolean;
  touching: boolean;
  impactClass: ImpactClass;
  impactMs: number;
  reject: { text: string; until: number } | null;
  assisted: boolean;
  rig: AnchorState;
  score: ScoreState;
}

/**
 * One sheltered practice: a finger berth and a buoy. The sailing step is the
 * existing dinghy; this only adds tide, contact, the line, and the anchor.
 */
export class DockSession {
  readonly sim: Simulation;
  readonly demo: boolean;
  rig = new AnchorRig();
  private score = new Scoreboard();
  private pilot: DockPilot | null;
  private windIndex = 0;
  tide = false;
  moored = false;
  mooredOnce = false;
  linesTied = false;
  touching = false;
  /** Speed through the water, m/s, on a frame the hull is touching. Otherwise 0. */
  contactMs = 0;
  impactClass: ImpactClass = 'none';
  impactMs = 0;
  private reject: { text: string; until: number } | null = null;

  constructor(opts?: { demo?: boolean; wind?: WindId; assisted?: boolean }) {
    this.demo = opts?.demo ?? false;
    const wind = WINDS.findIndex((w) => w.id === (opts?.wind ?? 'offshore'));
    this.windIndex = wind < 0 ? 0 : wind;
    this.sim = new Simulation({
      steady: true,
      waves: false,
      assisted: opts?.assisted ?? true,
      windSpeed: DOCK_WIND,
      windFrom: this.windFrom,
      heading: START.heading,
      x: START.x,
      y: START.y,
      vx: START.vx,
      sheet: START.sheet,
    });
    this.sim.boom = START.boom;
    this.pilot = this.demo ? new DockPilot() : null;
    this.score.reset(0);
  }

  get windFrom(): number {
    return WINDS[this.windIndex].from;
  }

  get windLabel(): string {
    return WINDS[this.windIndex].label;
  }

  get pilotPhase(): string {
    return this.pilot?.phase ?? 'player';
  }

  trace(): string[] {
    return this.pilot?.log() ?? [];
  }

  fairlead(): { x: number; y: number; dist: number } {
    return nearerFairlead(this.sim.x, this.sim.y, this.sim.heading);
  }

  cycleWind(): void {
    this.windIndex = (this.windIndex + 1) % WINDS.length;
    this.sim.wind.baseFrom = this.windFrom;
  }

  toggleTide(): void {
    this.tide = !this.tide;
    this.applyTide();
  }

  private applyTide(): void {
    this.sim.currentX = this.tide ? TIDE_MS : 0;
    this.sim.currentY = 0;
  }

  reset(): void {
    const sim = this.sim;
    sim.x = START.x;
    sim.y = START.y;
    sim.heading = START.heading;
    sim.vx = START.vx;
    sim.vy = 0;
    sim.yawRate = 0;
    sim.heel = 0;
    sim.heelRate = 0;
    sim.sheet = START.sheet;
    sim.boom = START.boom;
    sim.boomRate = 0;
    sim.planing = false;
    sim.capsized = false;
    sim.recovery = freshRecovery();
    sim.wind.baseFrom = this.windFrom;
    this.applyTide();
    this.rig = new AnchorRig();
    this.moored = false;
    this.mooredOnce = false;
    this.linesTied = false;
    this.touching = false;
    this.contactMs = 0;
    this.impactClass = 'none';
    this.impactMs = 0;
    this.reject = null;
    this.score.reset(sim.time);
    this.pilot?.reset(sim.time);
    sim.syncPose();
  }

  step(dt: number, input: InputState): void {
    const auto = this.pilot?.sample(this) ?? null;
    if (!this.demo) {
      if (input.windPressed) this.cycleWind();
      if (input.tidePressed) this.toggleTide();
    }
    const anchorPressed = auto ? auto.anchor : input.anchorPressed;
    const moorPressed = auto ? auto.moor : input.moorPressed;
    const scopeOut = auto ? auto.scopeOut : input.scopeOut;
    const scopeIn = auto ? auto.scopeIn : input.scopeIn;

    const pressA = auto ? false : !!input.pressA;
    if (anchorPressed) {
      if (this.rig.down) this.rig.weigh();
      else this.rig.drop(this.sim);
    }
    if (moorPressed) this.throwLine();
    if (pressA) this.onA();
    if (scopeOut) this.rig.pay(dt);
    if (scopeIn) this.rig.shorten(dt);
    if (this.reject && this.sim.time > this.reject.until) this.reject = null;

    this.applyTide();
    this.sim.step(dt, {
      rudder: auto ? auto.rudder : input.rudder,
      sheetIn: auto ? auto.sheetIn : input.sheetIn,
      sheetOut: auto ? auto.sheetOut : input.sheetOut,
      hike: auto ? auto.hike : input.hike,
      moveIn: auto ? 0 : input.moveIn,
      backSail: auto ? 0 : input.backSail,
    });
    const speedBefore = waterSpeed(this.sim.vx, this.sim.vy, this.sim.currentX, this.sim.currentY) * KT;
    const contact = resolveContact(this.sim, this.touching, true);
    const impactKn = Math.max(speedBefore, contact.closing * KT);
    if (contact.hit !== 'none' && isBump(impactKn)) this.score.noteBump(impactKn);
    this.touching = contact.touching;
    this.contactMs = contact.touching
      ? waterSpeed(this.sim.vx, this.sim.vy, this.sim.currentX, this.sim.currentY)
      : 0;
    if (contact.hit === 'hard') {
      this.impactClass = 'hard';
      this.sim.buzz(0.75, 0.45, 200);
    } else if (contact.hit === 'gentle') {
      if (this.impactClass === 'none') this.impactClass = 'gentle';
      this.sim.buzz(0.12, 0.22, 90);
    }
    if (contact.closing > this.impactMs) this.impactMs = contact.closing;
    if (this.moored) holdMooring(this.sim, dt);
    if (this.linesTied) holdLines(this.sim, dt);
    this.rig.update(this.sim, dt);
    this.sim.syncPose();
    const gap = hullGap(this.sim.x, this.sim.y, this.sim.heading);
    const speedKn = waterSpeed(this.sim.vx, this.sim.vy, this.sim.currentX, this.sim.currentY) * KT;
    if (alongsideOk(gap, speedKn, alongsideAngleDeg(this.sim.heading))) this.score.berthed = true;
    this.score.observe(
      this.sim,
      this.fairlead().dist,
      contact.closing,
      contact.hit,
      this.rig,
      this.mooredOnce,
    );
  }

  private throwLine(): void {
    if (this.moored || this.linesTied) {
      this.moored = false;
      this.linesTied = false;
      return;
    }
    const ready = mooringReadiness(this.sim);
    if (ready.ok) {
      this.tieLines();
      return;
    }
    const why =
      ready.dist > 1
        ? `The line misses. You are ${ready.dist.toFixed(1)} m off the cleat, and it only reaches about a metre.`
        : `Too much way on (${(ready.speed * KT).toFixed(1)} kn). Get under half a knot, then throw the line.`;
    this.reject = { text: why, until: this.sim.time + 3 };
  }

  /** A near the berth ties bow and stern lines. Out in the anchorage it drops the hook. */
  private onA(): void {
    const gap = hullGap(this.sim.x, this.sim.y, this.sim.heading);
    const angle = alongsideAngleDeg(this.sim.heading);
    const berthing = gap < 2.2 && angle < 35 && this.sim.y < PONTOON.minY && !this.rig.down;
    if (berthing && !this.linesTied) {
      const near = cleatDistance(this.sim.x, this.sim.y, this.sim.heading);
      const speedKn = waterSpeed(this.sim.vx, this.sim.vy, this.sim.currentX, this.sim.currentY) * KT;
      if (near.dist <= NEAR_CLEAT_M && speedKn < 0.5) {
        this.tieLines();
        return;
      }
      const why =
        speedKn >= 0.5
          ? `Too much way on (${speedKn.toFixed(1)} kn). Get under half a knot, then tie to a cleat.`
          : `Closer to a cleat. You are ${near.dist.toFixed(1)} m off.`;
      this.reject = { text: why, until: this.sim.time + 3 };
      return;
    }
    if (this.rig.down) this.rig.weigh();
    else this.rig.drop(this.sim);
  }

  private tieLines(): void {
    this.linesTied = true;
    this.moored = true;
    this.mooredOnce = true;
    this.reject = null;
  }

  /** One short line for the bottom strip, plus a gloss for each sailing word in it. */
  hint(): { text: string; urgent: boolean; gloss: string } {
    if (this.reject) return { text: this.reject.text, urgent: true, gloss: glossFor(this.reject.text) };
    const line = this.coach();
    return { text: line.text, urgent: line.urgent, gloss: glossFor(line.text) };
  }

  private coach(): { text: string; urgent: boolean } {
    const depth = ANCHORAGE.depth || DEPTH;
    if (this.rig.held) {
      return { text: 'Anchor set on the rode. The boat swings head to wind.', urgent: false };
    }
    if (this.rig.down && !this.rig.held) {
      if (this.rig.scope < 3) {
        return {
          text: `Anchor dragging. Depth is ${depth.toFixed(0)} m, so pay out rode to 3:1 scope.`,
          urgent: true,
        };
      }
      return {
        text: `Anchor dragging at ${this.rig.driftBackKn.toFixed(1)} kn. Drift back under 0.8 kn. Scope is ${this.rig.scope.toFixed(1)}:1.`,
        urgent: true,
      };
    }
    if (this.linesTied || this.moored) {
      return { text: 'Head to wind, stop, press A to drop, then set the rode.', urgent: false };
    }
    const speedKn = waterSpeed(this.sim.vx, this.sim.vy, this.sim.currentX, this.sim.currentY) * KT;
    const near = cleatDistance(this.sim.x, this.sim.y, this.sim.heading);
    if (near.dist <= NEAR_CLEAT_M && speedKn < 0.5) {
      return { text: 'Press A at a cleat to tie bow and stern lines.', urgent: false };
    }
    const inHole = Math.hypot(this.sim.x - ANCHORAGE.x, this.sim.y - ANCHORAGE.y) <= ANCHORAGE.r;
    if (inHole && speedKn < 1.2) {
      return { text: 'Head to wind, stop, press A to drop, then choose the rode.', urgent: false };
    }
    if (this.score.bumps.length > 0 && speedKn >= 0.5) {
      const worst = Math.max(...this.score.bumps);
      return { text: `Bump at ${worst.toFixed(1)} kn. Luff earlier.`, urgent: true };
    }
    const gap = hullGap(this.sim.x, this.sim.y, this.sim.heading);
    if (gap < 3 && speedKn >= 0.5) return { text: 'Luff to slow, then press A at a cleat.', urgent: false };
    return { text: 'Sail across the berth, then luff to slow.', urgent: false };
  }

  strip(): Strip {
    const line = this.hint();
    const kind = this.rig.held || this.linesTied ? 'good' : line.urgent ? 'bad' : 'info';
    return { text: line.text, kind, gloss: line.gloss };
  }

  report(): DockReport {
    return this.score.report(this.sim, this.rig, this.mooredOnce, this.moored, this.linesTied);
  }

  toState(): DockState {
    const rig = this.rig;
    const score = this.score;
    return {
      boat: this.sim.toState(),
      windIndex: this.windIndex,
      tide: this.tide,
      moored: this.moored,
      mooredOnce: this.mooredOnce,
      linesTied: this.linesTied,
      touching: this.touching,
      impactClass: this.impactClass,
      impactMs: this.impactMs,
      reject: this.reject ? { ...this.reject } : null,
      assisted: this.sim.assisted,
      rig: {
        down: rig.down,
        x: rig.x,
        y: rig.y,
        rode: rig.rode,
        setSpeed: rig.setSpeed,
        dragged: rig.dragged,
        driftBackKn: rig.driftBackKn,
        latchedSet: rig.latchedSet,
        held: rig.held,
        dragging: rig.dragging,
      },
      score: {
        approachKn: score.approachKn,
        impactMs: score.impactMs,
        impactClass: score.impactClass,
        distAtStop: score.distAtStop,
        angleAtStopDeg: score.angleAtStopDeg,
        t0: score.t0,
        tMoored: score.tMoored,
        tHeld: score.tHeld,
        gated: score.gated,
        stopped: score.stopped,
        axis: score.axis,
        berthed: score.berthed,
        bumps: score.bumps.slice(),
      },
    };
  }

  static fromState(state: DockState): DockSession {
    const windId = WINDS[state.windIndex]?.id as WindId | undefined;
    const session = new DockSession({ demo: false, assisted: state.assisted, wind: windId });
    session.windIndex = state.windIndex;
    session.tide = state.tide;
    session.moored = state.moored;
    session.mooredOnce = state.mooredOnce;
    session.linesTied = state.linesTied ?? false;
    session.touching = state.touching;
    session.impactClass = state.impactClass;
    session.impactMs = state.impactMs;
    session.reject = state.reject ? { ...state.reject } : null;
    session.rig.down = state.rig.down;
    session.rig.x = state.rig.x;
    session.rig.y = state.rig.y;
    session.rig.rode = state.rig.rode;
    session.rig.setSpeed = state.rig.setSpeed;
    session.rig.dragged = state.rig.dragged;
    session.rig.driftBackKn = state.rig.driftBackKn ?? state.rig.setSpeed * KT;
    session.rig.latchedSet = state.rig.latchedSet ?? state.rig.held;
    session.rig.held = state.rig.held;
    session.rig.dragging = state.rig.dragging;
    const score = session.score;
    score.approachKn = state.score.approachKn;
    score.impactMs = state.score.impactMs;
    score.impactClass = state.score.impactClass;
    score.distAtStop = state.score.distAtStop;
    score.angleAtStopDeg = state.score.angleAtStopDeg;
    score.t0 = state.score.t0;
    score.tMoored = state.score.tMoored;
    score.tHeld = state.score.tHeld;
    score.gated = state.score.gated;
    score.stopped = state.score.stopped;
    score.axis = state.score.axis;
    score.berthed = state.score.berthed ?? false;
    score.bumps = state.score.bumps ? state.score.bumps.slice() : [];
    session.sim.applyState(state.boat);
    session.applyTide();
    return session;
  }

  view(): HarbourState {
    const lead = this.fairlead();
    return {
      x: this.sim.x,
      y: this.sim.y,
      heading: this.sim.heading,
      anchorDown: this.rig.down,
      anchorX: this.rig.x,
      anchorY: this.rig.y,
      anchorHeld: this.rig.held,
      moored: this.moored,
      linesTied: this.linesTied,
      fairX: lead.x,
      fairY: lead.y,
      time: this.sim.time,
    };
  }
}
