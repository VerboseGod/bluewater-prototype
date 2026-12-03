import { describe, expect, it } from 'vitest';
import { LearnDirector } from '../core/learn/director';
import {
  APPROACH_TOO_FAST,
  LESSONS,
  approachTooFast,
  byTheLee,
  IRONS_HINT_AGAIN_S,
  IRONS_HINT_S,
  NOGO_HINT_LESSONS,
  NOGO_HINT_S,
  bearAwayStick,
  coachHint,
  comingBackGrade,
  freshMemory,
  freshStruggle,
  gateOpen,
  glossFor,
  gybeStars,
  launchFor,
  lessonStars,
  matchingGlosses,
  mentionsTerm,
  pointOfSail,
  sampleOf,
  tackStars,
  updateStruggle,
  type DockView,
  type SailSample,
} from '../core/learn/model';
import { pilotStick } from '../core/learn/pilot';
import { PROGRESS_KEY, loadProgress, recordPass, saveProgress, type Kv } from '../core/learn/progress';
import { DEG, RAD, wrapPi } from '../core/sim/math';
import { Simulation, type Controls } from '../core/sim/sim';

function sample(partial: Partial<SailSample> = {}): SailSample {
  return {
    twa: 0,
    awa: 0,
    sail: 'luffing',
    sheet: 0.2,
    heel: 0,
    heelRate: 0,
    vFwd: 0,
    speed: 0,
    inIrons: false,
    capsized: false,
    crew: 0,
    boom: 0.4,
    rudder: 0,
    aoa: 0,
    shake: 0,
    time: 0,
    tackQuality: 0,
    x: 0,
    y: 0,
    ...partial,
  };
}

function memoryWith(partial: Partial<ReturnType<typeof freshMemory>> = {}) {
  return { ...freshMemory(), ...partial };
}

class MemoryStore implements Kv {
  map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('points of sail', () => {
  it('matches the dinghy bands', () => {
    const deg = (d: number) => (d * Math.PI) / 180;
    expect(pointOfSail(deg(10))).toBe('no-go');
    expect(pointOfSail(deg(34))).toBe('no-go');
    expect(pointOfSail(deg(44))).toBe('no-go');
    expect(pointOfSail(deg(45))).toBe('close-hauled');
    expect(pointOfSail(deg(70))).toBe('close-reach');
    expect(pointOfSail(deg(90))).toBe('beam-reach');
    expect(pointOfSail(deg(130))).toBe('broad-reach');
    expect(pointOfSail(deg(165))).toBe('run');
    expect(pointOfSail(deg(-90))).toBe('beam-reach');
  });

  it('calls by the lee the way the boom does', () => {
    expect(byTheLee(3.0, -0.8)).toBe(true);
    expect(byTheLee(3.0, 0.8)).toBe(false);
    expect(byTheLee(2.5, 0.8)).toBe(false);
    expect(byTheLee(3.0, 0.01)).toBe(false);
  });
});

describe('lesson 1 pass and hints', () => {
  it('passes only when the bow is in the no-go and the sail is luffing', () => {
    const mem = freshMemory();
    expect(gateOpen('luffing-nogo', sample({ twa: 0.2, sail: 'luffing' }), mem)).toBe(true);
    expect(gateOpen('luffing-nogo', sample({ twa: 0.2, sail: 'trimmed' }), mem)).toBe(false);
    expect(gateOpen('luffing-nogo', sample({ twa: 1.4, sail: 'luffing' }), mem)).toBe(false);
    expect(gateOpen('luffing-nogo', sample({ twa: 0.3, inIrons: true, sail: 'trimmed' }), mem)).toBe(true);
  });

  it('speaks after two and a half seconds in irons, then speaks again', () => {
    const boat = sample({ inIrons: true, twa: 0.2, sail: 'luffing' });
    const early = freshStruggle();
    early.irons = IRONS_HINT_S - 0.1;
    expect(coachHint('wind', boat, early)).toBeNull();
    const due = freshStruggle();
    due.irons = IRONS_HINT_S;
    const first = coachHint('wind', boat, due);
    expect(first?.id).toBe('irons');
    expect(first?.level).toBe(1);
    expect(first?.urgent).toBe(true);
    expect(first?.text).toBe(
      'Stuck facing the wind. Hold the stick right to turn away from the wind arrow and wait a couple of seconds.',
    );
    const later = freshStruggle();
    later.irons = IRONS_HINT_AGAIN_S;
    const second = coachHint('wind', boat, later);
    expect(second?.level).toBe(2);
    expect(second?.text).toContain('sheet in');
    expect(second?.text).toContain('stick right');
    const headOn = coachHint('irons', sample({ inIrons: true, twa: 0 }), { ...freshStruggle(), irons: IRONS_HINT_S });
    expect(headOn?.text).toContain('left or right');
    expect(headOn?.text).toContain('couple of seconds');
    expect(bearAwayStick(-0.4)).toBe('left');
  });

  it('counts irons time and lets it decay', () => {
    const s = freshStruggle();
    updateStruggle(s, sample({ inIrons: true }), 3);
    expect(s.irons).toBeCloseTo(3);
    updateStruggle(s, sample({ inIrons: false, twa: 1.2 }), 1);
    expect(s.irons).toBeCloseTo(1);
  });
});

describe('lesson 2 pass and hints', () => {
  const beam = 90 * (Math.PI / 180);

  it('passes a flat trimmed beam reach and refuses a stall', () => {
    const mem = freshMemory();
    expect(
      gateOpen('beam-flat', sample({ twa: beam, sail: 'trimmed', vFwd: 2.2, heel: 0.1 }), mem),
    ).toBe(true);
    expect(
      gateOpen('beam-flat', sample({ twa: beam, sail: 'stalled', vFwd: 2.2, heel: 0.05 }), mem),
    ).toBe(false);
    expect(
      gateOpen('beam-flat', sample({ twa: beam, sail: 'trimmed', vFwd: 2.2, heel: 0.4 }), mem),
    ).toBe(false);
    expect(gateOpen('on-beam', sample({ twa: 0.4 }), mem)).toBe(false);
  });

  it('hints when the sail is stalled and when the boat stays heeled', () => {
    const stalled = freshStruggle();
    stalled.stalled = 1.2;
    expect(coachHint('reach', sample({ sail: 'stalled' }), stalled)?.id).toBe('stall');
    const longer = freshStruggle();
    longer.stalled = 3;
    expect(coachHint('reach', sample(), longer)?.level).toBe(2);
    const heeled = freshStruggle();
    heeled.heeled = 1;
    expect(coachHint('reach', sample({ heel: 0.4 }), heeled)?.text).toContain('{a}');
    const still = freshStruggle();
    still.heeled = 2.5;
    expect(coachHint('reach', sample(), still)?.level).toBe(2);
  });

  it('asks for sheet when a reach keeps luffing', () => {
    const s = freshStruggle();
    s.luffingOnReach = 2.5;
    expect(coachHint('reach', sample({ sail: 'luffing' }), s)?.id).toBe('luff-reach');
    s.luffingOnReach = 2;
    expect(coachHint('reach', sample({ sail: 'luffing' }), s)).toBeNull();
  });
});

describe('lesson 3 points', () => {
  it('requires close-hauled, a reach, and a run', () => {
    const mem = freshMemory();
    expect(gateOpen('close-hauled-sailing', sample({ twa: 48 * Math.PI / 180, sail: 'trimmed', vFwd: 2 }), mem)).toBe(true);
    expect(gateOpen('close-hauled-sailing', sample({ twa: 90 * Math.PI / 180, sail: 'trimmed', vFwd: 2 }), mem)).toBe(false);
    expect(gateOpen('reach-sailing', sample({ twa: 90 * Math.PI / 180, sail: 'trimmed', vFwd: 2 }), mem)).toBe(true);
    expect(gateOpen('run-sailing', sample({ twa: 160 * Math.PI / 180, sail: 'trimmed', sheet: 0.4, vFwd: 1.6 }), mem)).toBe(true);
    expect(gateOpen('run-sailing', sample({ twa: 100 * Math.PI / 180, sheet: 0.4, vFwd: 1.6 }), mem)).toBe(false);
  });

  it('gives three stars only when each point was sailed cleanly', () => {
    const mem = freshMemory();
    mem.clean = { close: true, reach: true, run: true };
    expect(lessonStars('points', sample(), mem)).toBe(3);
    mem.clean = { close: true, reach: true, run: false };
    expect(lessonStars('points', sample(), mem)).toBe(2);
    mem.clean = { close: false, reach: false, run: false };
    expect(lessonStars('points', sample(), mem)).toBe(1);
  });
});

describe('lesson 4 tacking', () => {
  it('grades speed kept with the tack-quality thresholds', () => {
    expect(tackStars(0.62, 0.6)).toBe(3);
    expect(tackStars(0.55, 0.55)).toBe(3);
    expect(tackStars(0.5, 0.6)).toBe(2);
    expect(tackStars(0.2, 0.35)).toBe(2);
    expect(tackStars(0.2, 0.1)).toBe(1);
  });

  it('passes once a tack is done, the sailor has crossed, and the boat is moving again', () => {
    const mem = memoryWith({
      tacks: [
        { at: 1, x: 0, y: 0, entry: 2.4, min: 1.5, exit: 2, kept: 0.62, quality: 0.6, crossed: true, stars: 3 },
      ],
    });
    expect(gateOpen('tack-done', sample(), mem)).toBe(true);
    expect(gateOpen('tack-done', sample(), freshMemory())).toBe(false);
    expect(gateOpen('sides-changed', sample({ awa: 0.6, twa: 0.7, crew: -0.4 }), mem)).toBe(true);
    expect(gateOpen('sides-changed', sample({ awa: 0.6, twa: 0.7, crew: 0.4 }), mem)).toBe(false);
    expect(
      gateOpen('speed-back', sample({ twa: 0.85, sail: 'trimmed', vFwd: 1.6 }), mem),
    ).toBe(true);
    expect(gateOpen('speed-back', sample({ twa: 0.2, sail: 'luffing', vFwd: 0.4, inIrons: true }), mem)).toBe(false);
    expect(lessonStars('tack', sample(), mem)).toBe(3);
  });
});

describe('lesson 5 gybing', () => {
  it('warns about by the lee and a death roll, and not before they develop', () => {
    const lee = freshStruggle();
    lee.byTheLee = 0.7;
    expect(coachHint('gybe', sample(), lee)).toBeNull();
    lee.byTheLee = 0.8;
    expect(coachHint('gybe', sample(), lee)?.id).toBe('by-the-lee');
    expect(coachHint('gybe', sample(), lee)?.text).toContain('By the lee');
    lee.byTheLee = 2.2;
    expect(coachHint('gybe', sample(), lee)?.level).toBe(2);
    const roll = freshStruggle();
    roll.rolling = 0.5;
    expect(coachHint('gybe', sample(), roll)?.id).toBe('death-roll');
    expect(coachHint('gybe', sample(), roll)?.text).toContain('death-roll');
    roll.rolling = 1.6;
    expect(coachHint('gybe', sample(), roll)?.level).toBe(2);
    expect(coachHint('gybe', sample(), roll)?.text).toContain('death roll');
  });

  it('counts a controlled gybe and refuses a capsize', () => {
    expect(gybeStars({ controlled: true, byTheLee: false, capsized: false, kept: 0.7 })).toBe(3);
    expect(gybeStars({ controlled: true, byTheLee: false, capsized: false, kept: 0.4 })).toBe(2);
    expect(gybeStars({ controlled: false, byTheLee: true, capsized: false, kept: 0.8 })).toBe(1);
    expect(gybeStars({ controlled: true, byTheLee: false, capsized: true, kept: 0.8 })).toBe(0);
    const good = memoryWith({
      gybes: [
        {
          at: 2,
          x: 0,
          y: 0,
          entry: 2,
          exit: 1.8,
          kept: 0.9,
          sheet: 0.35,
          shake: 0.1,
          byTheLee: false,
          capsized: false,
          controlled: true,
          stars: 3,
        },
      ],
    });
    expect(gateOpen('gybe-done', sample(), good)).toBe(true);
    expect(gateOpen('gybe-settled', sample({ twa: 2.6, boom: 0.8, vFwd: 1.6, heel: 0.1 }), good)).toBe(true);
    expect(gateOpen('gybe-settled', sample({ twa: 3.05, boom: -0.8, vFwd: 1.6 }), good)).toBe(false);
    const crash = memoryWith({
      gybes: [{ ...good.gybes[0], capsized: true, stars: 0 }],
    });
    expect(gateOpen('gybe-done', sample(), crash)).toBe(false);
  });

  it('accumulates by-the-lee and roll time from the boat', () => {
    const s = freshStruggle();
    updateStruggle(s, sample({ twa: 3.02, boom: -0.9, sheet: 0.2, heel: 0.3 }), 1);
    expect(s.byTheLee).toBeCloseTo(1);
    expect(s.rolling).toBeCloseTo(1);
  });
});

describe('lesson 6 coming back', () => {
  const dock = (partial: Partial<DockView>): DockView => ({
    moored: false,
    approachKn: 0.8,
    impactClass: 'none',
    distAtStop: null,
    stopped: false,
    ...partial,
  });
  const head = sample({ twa: 0.2, sail: 'luffing', speed: 0.3, sheet: 0.05 });

  it('reuses the docking score for a head-to-wind stop', () => {
    expect(comingBackGrade(dock({ moored: true, approachKn: 0.9, impactClass: 'gentle' }), head)).toEqual({
      pass: true,
      stars: 3,
    });
    expect(comingBackGrade(dock({ moored: true, approachKn: 1.8, impactClass: 'gentle' }), head).stars).toBe(2);
    expect(comingBackGrade(dock({ moored: true, impactClass: 'hard', approachKn: 2 }), head).stars).toBe(1);
    expect(
      comingBackGrade(dock({ distAtStop: 1.2, stopped: true, impactClass: 'gentle' }), head),
    ).toEqual({ pass: true, stars: 2 });
    expect(comingBackGrade(dock({ distAtStop: 4, stopped: true, impactClass: 'none' }), head).stars).toBe(1);
    expect(comingBackGrade(dock({ distAtStop: 1, impactClass: 'hard' }), head).pass).toBe(false);
    expect(comingBackGrade(null, head).pass).toBe(false);
    expect(gateOpen('made-fast', head, memoryWith({ dock: dock({ moored: true }) }))).toBe(true);
  });

  it('fails a pontoon contact faster than 1 m/s and sends the boat back to the approach', () => {
    const learn = new LearnDirector(null);
    const index = LESSONS.findIndex((lesson) => lesson.id === 'return');
    const launch = learn.begin(index);
    learn.tick(1, sample({ x: 3, y: 4 }), null, null);
    const fast = dock({ contactMs: 1.2, impactClass: 'hard', approachKn: 2.4 });
    learn.tick(1 / 60, sample({ x: 4, y: 6.4, speed: 1.2, vFwd: 1.1 }), fast, null);
    expect(approachTooFast(fast)).toBe(true);
    expect(approachTooFast(dock({ contactMs: 1 }))).toBe(false);
    expect(learn.view().say).toBe(APPROACH_TOO_FAST);
    expect(learn.view().say).toBe('too fast, go round and try again');
    expect(learn.stepId).toBe('fly');
    expect(learn.consumeReset()).toBe(true);
    expect(launch).toMatchObject({ x: -1.7, y: 5.55, vx: 1.55 });
    learn.tick(1 / 60, sample({ x: launch.x, y: launch.y, speed: 0.4 }), dock({ contactMs: 0.4, approachKn: 0.8 }), null);
    expect(learn.consumeReset()).toBe(false);
    const other = new LearnDirector(null);
    other.begin(0);
    other.tick(1 / 60, sample({ speed: 2 }), dock({ contactMs: 2 }), null);
    expect(other.consumeReset()).toBe(false);
  });
});

describe('progress', () => {
  it('keeps the better star count', () => {
    const store = new MemoryStore();
    const saved = recordPass(recordPass({ stars: {}, done: [] }, 'wind', 2), 'wind', 1);
    saveProgress(saved, store);
    const loaded = loadProgress(store);
    expect(loaded.stars.wind).toBe(2);
    expect(loaded.done).toEqual(['wind']);
    expect(loadProgress(new MemoryStore()).done).toEqual([]);
  });

  it('keeps saved lessons by id when the curriculum grows', () => {
    const store = new MemoryStore();
    store.setItem(PROGRESS_KEY, JSON.stringify({ stars: { wind: 3, retired: 2 }, done: ['reach', 'retired', 'wind'] }));
    const loaded = loadProgress(store);
    expect(loaded.done).toEqual(['reach', 'wind']);
    expect(loaded.stars.wind).toBe(3);
    expect(loaded.stars).not.toHaveProperty('retired');
    expect(new LearnDirector(store).completed()).toEqual([
      LESSONS.findIndex((lesson) => lesson.id === 'reach') + 1,
      LESSONS.findIndex((lesson) => lesson.id === 'wind') + 1,
    ]);
  });
});

describe('menu', () => {
  it('moves with the d-pad and starts the focused lesson', () => {
    const director = new LearnDirector(null);
    director.move(1);
    director.move(1);
    expect(director.cursor).toBe(2);
    const launch = director.confirm();
    expect(launch?.id).toBe('reach');
    expect(director.phase).toBe('sail');
    expect(director.back()).toBe('menu');
    expect(director.back()).toBe('close');
  });
});

const PLAIN_GLOSSES = [
  'Bear away = turn the bow away from the wind',
  'Beam = the side of the boat',
  'Sheet in = pull the sail in (RT)',
  'Ease = let the sail out (LT)',
  'Luffing = the sail is flapping, no power',
  'Telltales = ribbons on the sail; they stream back when trim is right',
  'Heel = the boat leaning',
  'Hike = lean out to flatten it (hold A)',
  'In irons = pointed into the wind and stopped',
  'Close hauled = as close to the wind as you can sail, sail pulled in',
  'Reach = wind from the side',
  'Run = wind from behind, sail let out',
];

describe('plain words under the coach line', () => {
  it('keeps the instructor glosses in the lesson data', () => {
    const says = LESSONS.flatMap((lesson) => lesson.steps.map((step) => glossFor(step.say)));
    for (const line of PLAIN_GLOSSES) {
      expect(says.some((gloss) => gloss.includes(line)), line).toBe(true);
    }
  });

  it('gives every step that uses a known sailing word its gloss', () => {
    const missing: string[] = [];
    for (const lesson of LESSONS) {
      for (const step of lesson.steps) {
        const hits = matchingGlosses(step.say);
        expect(glossFor(step.say)).toBe(hits.join(' · '));
        for (const line of PLAIN_GLOSSES) {
          const word = line.split(' = ')[0];
          if (mentionsTerm(step.say, word) && !hits.includes(line)) missing.push(`${lesson.id}/${step.id}: ${word}`);
        }
      }
    }
    expect(missing).toEqual([]);
    const look = LESSONS.find((lesson) => lesson.id === 'wind')?.steps[0].say ?? '';
    expect(glossFor(look)).toBe('');
    const reach = LESSONS.find((lesson) => lesson.id === 'reach');
    expect(reach?.steps.map((step) => step.id)).toEqual(['hold', 'trim', 'flat']);
    expect(glossFor(reach?.steps[0].say ?? '')).toContain('Beam = the side of the boat');
    expect(glossFor(reach?.steps[0].say ?? '')).toContain('Reach = wind from the side');
    expect(glossFor(reach?.steps[1].say ?? '')).toContain('Sheet in = pull the sail in (RT)');
    expect(glossFor(reach?.steps[1].say ?? '')).toContain('Telltales = ribbons on the sail; they stream back when trim is right');
    expect(glossFor(reach?.steps[2].say ?? '')).toContain('Hike = lean out to flatten it (hold A)');
    const close = LESSONS.find((lesson) => lesson.id === 'points')?.steps[0].say ?? '';
    expect(close).toContain('about halfway between the side and the front');
    expect(glossFor(close)).toContain('Close hauled = as close to the wind as you can sail, sail pulled in');
    expect(mentionsTerm('A boat on port tack gives way', 'tack')).toBe(false);
    expect(mentionsTerm('Look around before you tack.', 'tack')).toBe(true);
  });
});

describe('no-go hint', () => {
  const stuck = (seconds: number) => {
    const struggle = freshStruggle();
    struggle.nogo = seconds;
    return struggle;
  };
  const pinched = sample({ twa: 0.5, sail: 'luffing', vFwd: 0.4 });

  it('waits about 1.2 seconds, then names the stick away from the wind', () => {
    expect(coachHint('reach', pinched, stuck(NOGO_HINT_S - 0.01))).toBeNull();
    const hint = coachHint('points', pinched, stuck(NOGO_HINT_S));
    expect(hint?.id).toBe('nogo');
    expect(hint?.urgent).toBe(true);
    expect(hint?.text).toBe(
      'Too close to the wind. Push the stick right, away from the wind arrow, until the boat moves.',
    );
    expect(coachHint('tack', sample({ twa: -0.6 }), stuck(NOGO_HINT_S))?.text).toContain('Push the stick left');
    expect(coachHint('reach', sample({ twa: 0.05 }), stuck(2))?.text).toContain('left or right');
  });

  it('stays quiet in the lessons that mean to head into the wind', () => {
    const quiet = ['wind', 'stop', 'irons', 'return', 'gybe', 'capsize'] as const;
    for (const lesson of quiet) {
      expect(NOGO_HINT_LESSONS).not.toContain(lesson);
      expect(coachHint(lesson, pinched, stuck(4))?.id).not.toBe('nogo');
    }
    for (const lesson of NOGO_HINT_LESSONS) {
      expect(coachHint(lesson, pinched, stuck(NOGO_HINT_S))?.id).toBe('nogo');
    }
    const both = freshStruggle();
    both.nogo = 2;
    both.irons = IRONS_HINT_S;
    expect(coachHint('reach', sample({ twa: 0.2, inIrons: true }), both)?.id).toBe('irons');
    const stalled = freshStruggle();
    stalled.nogo = NOGO_HINT_S;
    stalled.stalled = 3;
    expect(coachHint('points', pinched, stalled)?.id).toBe('nogo');
  });

  it('counts no-go time from the boat and lets it decay outside the zone', () => {
    const s = freshStruggle();
    updateStruggle(s, sample({ twa: 20 * DEG }), 1.2);
    expect(s.nogo).toBeCloseTo(1.2);
    updateStruggle(s, sample({ twa: 90 * DEG }), 0.3);
    expect(s.nogo).toBeCloseTo(0.6);
    const clear = freshStruggle();
    updateStruggle(clear, sample({ twa: 46 * DEG }), 2);
    expect(clear.nogo).toBe(0);
  });
});

describe('lesson 3 launch', () => {
  it('starts outside the no-go, on a beam reach, moving, with the sail eased out', () => {
    const index = LESSONS.findIndex((lesson) => lesson.id === 'reach');
    const launch = launchFor(index);
    const twa = Math.abs(wrapPi(launch.windFrom - launch.heading));
    expect(twa * RAD).toBeGreaterThanOrEqual(80);
    expect(twa * RAD).toBeLessThanOrEqual(95);
    expect(twa).toBeGreaterThan(45 * DEG);
    expect(pointOfSail(twa)).toBe('beam-reach');
    const speed = Math.hypot(launch.vx, launch.vy);
    expect(speed).toBeGreaterThan(1.5);
    const sim = new Simulation({
      windSpeed: launch.windSpeed,
      windFrom: launch.windFrom,
      steady: true,
      waves: false,
      assisted: true,
      heading: launch.heading,
      vx: launch.vx,
      vy: launch.vy,
      sheet: launch.sheet,
    });
    sim.boom = launch.boom;
    const still: Controls = { rudder: 0, sheetIn: 0, sheetOut: 0, hike: 0, moveIn: 0 };
    for (let i = 0; i < 20; i++) sim.step(1 / 60, still);
    const shot = sim.snapshot;
    expect(pointOfSail(shot.twa)).not.toBe('no-go');
    expect(Math.abs(shot.twa)).toBeGreaterThan(45 * DEG);
    expect(shot.sail).toBe('luffing');
    expect(shot.vFwd).toBeGreaterThan(0.8);
    expect(shot.inIrons).toBe(false);
    expect(shot.speed).toBeGreaterThan(1);
  });

  it('can be sailed with a stick, a trigger, and hike in under a minute', () => {
    const index = LESSONS.findIndex((lesson) => lesson.id === 'reach');
    const director = new LearnDirector(null);
    const launch = director.begin(index);
    const sim = new Simulation({
      windSpeed: launch.windSpeed,
      windFrom: launch.windFrom,
      steady: true,
      waves: false,
      assisted: true,
      heading: launch.heading,
      vx: launch.vx,
      vy: launch.vy,
      sheet: launch.sheet,
    });
    sim.boom = launch.boom;
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 60 && director.phase === 'sail'; i++) {
      const preview = sampleOf(sim.snapshot, sim.lastTackQuality);
      sim.step(dt, reachStick(director.stepId, preview));
      director.tick(dt, sampleOf(sim.snapshot, sim.lastTackQuality), null, null);
    }
    expect(director.phase, director.stepId).toBe('debrief');
    expect(sim.time).toBeLessThan(60);
  });
});

/** The same inputs a controller sends: stick, RT/LT, and A. */
function reachStick(step: string, s: SailSample): Controls {
  const sign = Math.sign(s.twa) || 1;
  const target = sign * 90 * DEG;
  let rudder = Math.max(-0.42, Math.min(0.42, (target - s.twa) * 1.05));
  if (Math.abs(s.twa) < 55 * DEG) rudder = sign * 0.42;
  let sheetIn = 0;
  let sheetOut = 0;
  if (step !== 'hold') {
    if (s.sail === 'stalled' || s.sail === 'aback' || s.aoa > 0.5) sheetOut = 0.6;
    else if (s.sail === 'luffing' || s.aoa < 0.15) sheetIn = 0.8;
  }
  let hike = 0;
  let moveIn = 0;
  if (step === 'trim' || step === 'flat') {
    const windward = -(Math.sign(s.awa) || sign);
    const along = s.crew * windward;
    const leeHeel = -s.heel * windward;
    if (leeHeel > 0.16 && along < 0.55) hike = 0.65;
    else if (leeHeel < -0.1) moveIn = 0.65;
  }
  return { rudder, sheetIn, sheetOut, hike, moveIn };
}

function sailLesson(index: number, seconds: number): LearnDirector {
  const director = new LearnDirector(null);
  const launch = director.begin(index);
  const sim = new Simulation({
    windSpeed: launch.windSpeed,
    windFrom: launch.windFrom,
    steady: true,
    waves: false,
    assisted: true,
    heading: launch.heading,
    x: launch.x,
    y: launch.y,
    vx: launch.vx,
    vy: launch.vy,
    sheet: launch.sheet,
  });
  sim.boom = launch.boom;
  const dt = 1 / 60;
  for (let i = 0; i < seconds * 60 && director.phase === 'sail'; i++) {
    const before = sim.marks.length;
    const preview = sampleOf(sim.snapshot, sim.lastTackQuality);
    const stick = pilotStick(launch.id, director.stepId, preview, director.memory.helmSide);
    sim.step(dt, stick);
    const added = sim.marks.length > before ? sim.marks[sim.marks.length - 1].type : null;
    director.tick(dt, sampleOf(sim.snapshot, sim.lastTackQuality), null, added);
  }
  return director;
}

describe('autopilot against the sim', () => {
  it('finishes lesson 1, finding the wind', () => {
    const director = sailLesson(0, 25);
    expect(director.phase).toBe('debrief');
    expect(director.stars).toBeGreaterThanOrEqual(1);
  });

  it('finishes stopping by lying-to', () => {
    const director = sailLesson(LESSONS.findIndex((lesson) => lesson.id === 'stop'), 25);
    expect(director.phase, director.stepId).toBe('debrief');
  });

  it('finishes the beam reach', () => {
    const director = sailLesson(LESSONS.findIndex((lesson) => lesson.id === 'reach'), 30);
    expect(director.phase).toBe('debrief');
    expect(director.stars).toBeGreaterThanOrEqual(1);
  });

  it('finishes the tack and records the tack score', () => {
    const director = sailLesson(LESSONS.findIndex((lesson) => lesson.id === 'tack'), 45);
    expect(director.phase, director.stepId).toBe('debrief');
    expect(director.memory.tacks.length).toBeGreaterThan(0);
    const tack = director.memory.tacks[0];
    expect(tack.entry).toBeGreaterThan(1);
    expect(tack.kept).toBeGreaterThan(0);
    expect(tack.kept).toBeLessThanOrEqual(1);
    expect(director.view().debrief).toContain('Tack score');
  });

  it('exposes the same tack-quality number the forces use', () => {
    const launch = launchFor(LESSONS.findIndex((lesson) => lesson.id === 'tack'));
    const sim = new Simulation({
      windSpeed: launch.windSpeed,
      windFrom: launch.windFrom,
      steady: true,
      waves: false,
      assisted: true,
      heading: launch.heading,
      vx: launch.vx,
      vy: launch.vy,
      sheet: launch.sheet,
    });
    let peak = 0;
    for (let i = 0; i < 60 * 8; i++) {
      sim.step(1 / 60, { rudder: -0.36, sheetIn: 0, sheetOut: 0.8, hike: 0, moveIn: i > 40 ? 1 : 0 });
      peak = Math.max(peak, sim.lastTackQuality);
    }
    expect(peak).toBeGreaterThan(0);
    expect(LESSONS.map((lesson) => lesson.id)).toEqual([
      'wind', 'stop', 'reach', 'points', 'tack', 'irons', 'return', 'gybe', 'overboard', 'capsize', 'safety', 'mob', 'rules',
    ]);
    expect(LESSONS.find((lesson) => lesson.id === 'gybe')?.steps.map((step) => step.say).join(' ')).not.toContain('sheet on');
  });
});
