import { wrapPi } from '../sim/math';
import {
  LESSONS,
  coachHint,
  debriefLine,
  freshMemory,
  APPROACH_TOO_FAST,
  approachTooFast,
  freshStruggle,
  gateOpen,
  glossFor,
  launchFor,
  lessonStars,
  pointOfSail,
  updateStruggle,
  type DockView,
  type Hint,
  type LessonDef,
  type LessonId,
  type LessonLaunch,
  type LessonMemory,
  type PointOfSail,
  type SailSample,
  type Struggle,
  type TackRecord,
} from './model';
import { loadProgress, recordPass, saveProgress, type Kv, type Progress } from './progress';
import { ManeuverWatch } from './watch';
import {
  beginMob,
  mobGloss,
  mobDebrief,
  mobSay,
  mobStepId,
  stepMob,
  type MobBoat,
  type MobState,
} from '../mob';

export type LearnPhase = 'menu' | 'sail' | 'debrief';

export interface LearnCmd {
  /** A pressed this frame. Picks the fender up when it is close and the boat is slow. */
  pickup?: boolean;
  assisted?: boolean;
}

export interface LearnView {
  phase: LearnPhase;
  cursor: number;
  titles: { id: LessonId; title: string; blurb: string; goal: string; stars: number }[];
  lesson: number | null;
  lessonCount: number;
  title: string;
  goal: string;
  say: string;
  /** Plain-language line for the sailing words in `say`. Empty when there are none. */
  gloss: string;
  urgent: boolean;
  stepId: string;
  point: PointOfSail | null;
  twa: number;
  showWheel: boolean;
  stars: number;
  debrief: string;
  tacks: TackRecord[];
  ribbon: { x: number; y: number }[];
  passed: boolean;
}

export class LearnDirector {
  phase: LearnPhase = 'menu';
  cursor = 0;
  lessonIndex = 0;
  stepIndex = 0;
  hold = 0;
  stars = 0;
  struggle: Struggle = freshStruggle();
  memory: LessonMemory = freshMemory();
  ribbon: { x: number; y: number }[] = [];
  hint: Hint | null = null;
  private watch = new ManeuverWatch();
  private ribbonAcc = 0;
  private progress: Progress;
  /** Set when a fast pontoon contact should put the boat back on the approach. */
  private approachReset = false;
  private approachNote = 0;
  private readonly store: Kv | null | undefined;
  /** Live only during the man-overboard lesson. */
  mob: MobState | null = null;

  constructor(store?: Kv | null) {
    this.store = store;
    this.progress = loadProgress(store);
  }

  get lesson(): LessonDef | null {
    return this.phase === 'menu' ? null : LESSONS[this.lessonIndex];
  }

  get lessonNumber(): number {
    return this.lessonIndex + 1;
  }

  get stepId(): string {
    return this.lesson?.steps[this.stepIndex]?.id ?? '';
  }

  completed(): number[] {
    return this.progress.done.map((id) => LESSONS.findIndex((lesson) => lesson.id === id) + 1).filter((n) => n > 0);
  }

  move(dir: -1 | 1): void {
    if (this.phase !== 'menu') return;
    const n = LESSONS.length;
    this.cursor = (this.cursor + dir + n) % n;
  }

  /** Start the focused lesson, or the next one from the debrief. */
  confirm(): LessonLaunch | null {
    if (this.phase === 'menu') return this.begin(this.cursor);
    if (this.phase === 'debrief') {
      const next = this.lessonIndex + 1;
      if (next < LESSONS.length) return this.begin(next);
      this.phase = 'menu';
    }
    return null;
  }

  back(): 'menu' | 'close' {
    if (this.phase === 'menu') return 'close';
    this.phase = 'menu';
    this.hint = null;
    return 'menu';
  }

  begin(index: number): LessonLaunch {
    const launch = launchFor(index);
    this.lessonIndex = launch.index;
    this.phase = 'sail';
    this.stepIndex = 0;
    this.hold = 0;
    this.stars = 0;
    this.hint = null;
    this.approachReset = false;
    this.approachNote = 0;
    this.struggle = freshStruggle();
    this.watch.reset();
    this.ribbon = [];
    this.ribbonAcc = 0;
    const side = Math.sign(wrapHeading(launch)) || 1;
    this.memory = freshMemory(side);
    this.mob = launch.id === 'overboard'
      ? beginMob({
          x: launch.x,
          y: launch.y,
          heading: launch.heading,
          speed: Math.hypot(launch.vx, launch.vy),
          twa: wrapPi(launch.windFrom - launch.heading),
          windFrom: launch.windFrom,
          pressA: false,
          assisted: true,
        })
      : null;
    return launch;
  }

  restart(): LessonLaunch {
    return this.begin(this.lessonIndex);
  }

  /** True once, after a fast pontoon contact. The caller puts the boat back at the approach start. */
  consumeReset(): boolean {
    const pending = this.approachReset;
    this.approachReset = false;
    return pending;
  }

  tick(dt: number, sample: SailSample, dock: DockView | null, added: 'tack' | 'gybe' | null, cmd?: LearnCmd): LearnPhase {
    if (this.phase !== 'sail') return this.phase;
    const lesson = LESSONS[this.lessonIndex];
    this.memory.stepTime += dt;
    this.memory.dock = dock;
    updateStruggle(this.struggle, sample, dt);
    this.watch.push(sample, dt, added);
    this.memory.tacks = this.watch.tacks;
    this.memory.gybes = this.watch.gybes;
    this.pushRibbon(sample, dt);
    if (lesson.id === 'overboard' && this.mob) return this.tickMob(dt, sample, cmd);
    const tooFast = lesson.id === 'return' && approachTooFast(dock);
    if (tooFast) {
      this.stepIndex = 0;
      this.hold = 0;
      this.memory.stepTime = 0;
      this.memory.dock = null;
      this.approachReset = true;
      this.approachNote = 4;
    }
    if (this.approachNote > 0) {
      this.approachNote = Math.max(0, this.approachNote - dt);
      this.hint = { id: 'too-fast', level: 1, urgent: true, text: APPROACH_TOO_FAST };
    } else this.hint = coachHint(lesson.id, sample, this.struggle);
    if (tooFast) return this.phase;
    const step = lesson.steps[this.stepIndex];
    if (!step) return this.phase;
    if (gateOpen(step.gate, sample, this.memory)) this.hold += dt;
    else this.hold = 0;
    if (this.hold < step.hold) return this.phase;
    this.noteClean(step.gate, sample);
    this.stepIndex += 1;
    this.hold = 0;
    this.memory.stepTime = 0;
    if (Math.abs(sample.twa) > 0.35) this.memory.helmSide = Math.sign(sample.twa) || this.memory.helmSide;
    if (this.stepIndex < lesson.steps.length) return this.phase;
    this.stars = lessonStars(lesson.id, sample, this.memory);
    this.phase = 'debrief';
    this.progress = recordPass(this.progress, lesson.id, this.stars);
    saveProgress(this.progress, this.store);
    return this.phase;
  }

  view(sample?: SailSample | null): LearnView {
    const lesson = this.phase === 'menu' ? null : LESSONS[this.lessonIndex];
    const step = lesson?.steps[this.stepIndex];
    const say = this.hint?.text ?? (lesson?.id === 'overboard' && this.mob ? mobSay(this.mob) : step?.say ?? '');
    const gloss = lesson?.id === 'overboard' ? mobGloss(say, glossFor(say)) : glossFor(say);
    return {
      phase: this.phase,
      cursor: this.cursor,
      titles: LESSONS.map((item) => ({
        id: item.id,
        title: item.title,
        blurb: item.blurb,
        goal: item.goal,
        stars: this.progress.stars[item.id] ?? 0,
      })),
      lesson: lesson ? this.lessonIndex + 1 : null,
      lessonCount: LESSONS.length,
      title: lesson?.title ?? 'Learn to sail',
      goal: lesson?.goal ?? '',
      say,
      gloss,
      urgent: !!this.hint?.urgent,
      stepId: lesson?.id === 'overboard' && this.mob && this.phase === 'sail' ? mobStepId(this.mob) : step?.id ?? '',
      point: sample ? pointOfSail(sample.twa) : null,
      twa: sample?.twa ?? 0,
      showWheel: lesson?.id === 'points' && this.phase === 'sail',
      stars: this.stars,
      debrief: lesson && this.phase === 'debrief' ? debriefLine(lesson.id, this.stars, this.memory) : '',
      tacks: this.memory.tacks,
      ribbon: this.ribbon,
      passed: this.phase === 'debrief',
    };
  }

  private tickMob(dt: number, sample: SailSample, cmd?: LearnCmd): LearnPhase {
    const capsized = coachHint('overboard', sample, this.struggle);
    if (capsized?.id === 'capsize') {
      this.hint = capsized;
      return this.phase;
    }
    const boat: MobBoat = {
      x: sample.x,
      y: sample.y,
      heading: sample.heading ?? 0,
      speed: sample.speed,
      twa: sample.twa,
      windFrom: sample.windFrom ?? sample.heading ?? 0,
      pressA: !!cmd?.pickup,
      assisted: cmd?.assisted !== false,
    };
    this.mob = stepMob(this.mob as MobState, boat, dt);
    if (this.mob.passed) {
      this.memory.mobNote = mobDebrief(this.mob);
      this.memory.mobFails = this.mob.fails;
      this.stars = lessonStars('overboard', sample, this.memory);
      this.phase = 'debrief';
      this.hint = null;
      this.progress = recordPass(this.progress, 'overboard', this.stars);
      saveProgress(this.progress, this.store);
      return this.phase;
    }
    const stuck = coachHint('overboard', sample, this.struggle);
    if (this.mob.failLeft > 0) this.hint = { id: 'mob-fail', level: 1, urgent: true, text: mobSay(this.mob) };
    else if (stuck?.id === 'irons') this.hint = stuck;
    else this.hint = null;
    const idx = LESSONS[this.lessonIndex].steps.findIndex((step) => step.id === mobStepId(this.mob as MobState));
    if (idx >= 0) this.stepIndex = idx;
    return this.phase;
  }

  private noteClean(gate: string, sample: SailSample): void {
    if (gate === 'close-hauled-sailing' && sample.sail === 'trimmed') this.memory.clean.close = true;
    if (gate === 'reach-sailing' && sample.sail === 'trimmed') this.memory.clean.reach = true;
    if (gate === 'run-sailing') this.memory.clean.run = true;
  }

  private pushRibbon(sample: SailSample, dt: number): void {
    this.ribbonAcc += dt;
    if (this.ribbon.length > 0 && this.ribbonAcc < 0.35) return;
    this.ribbonAcc = 0;
    const last = this.ribbon[this.ribbon.length - 1];
    if (last && Math.hypot(sample.x - last.x, sample.y - last.y) < 0.7) return;
    this.ribbon.push({ x: sample.x, y: sample.y });
    if (this.ribbon.length > 700) this.ribbon.splice(0, this.ribbon.length - 700);
  }
}

function wrapHeading(launch: LessonLaunch): number {
  return wrapPi(launch.windFrom - launch.heading);
}
