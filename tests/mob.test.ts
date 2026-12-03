import { describe, expect, it } from 'vitest';
import { LearnDirector } from '../core/learn/director';
import { LESSONS, glossFor, launchFor, type SailSample } from '../core/learn/model';
import { KT, headingFwd } from '../core/sim/math';
import { MOB } from '../core/mob';
import {
  beginMob,
  mobClaimsPress,
  mobDebrief,
  mobGloss,
  mobHint,
  mobMaxSpeed,
  mobRange,
  mobSay,
  stepMob,
  type MobBoat,
  type MobState,
} from '../core/mob';

function boat(partial: Partial<MobBoat> = {}): MobBoat {
  return {
    x: 0,
    y: 0,
    heading: 0,
    speed: 2,
    twa: Math.PI / 2,
    windFrom: Math.PI / 2,
    pressA: false,
    assisted: false,
    ...partial,
  };
}

function sample(partial: Partial<SailSample> = {}): SailSample {
  return {
    twa: Math.PI / 2,
    awa: Math.PI / 2,
    sail: 'trimmed',
    sheet: 0.5,
    heel: 0,
    heelRate: 0,
    vFwd: 2,
    speed: 2,
    inIrons: false,
    capsized: false,
    crew: 0,
    boom: 0.4,
    rudder: 0,
    aoa: 0.2,
    shake: 0,
    time: 0,
    tackQuality: 0,
    x: 0,
    y: 0,
    heading: 0,
    windFrom: Math.PI / 2,
    ...partial,
  };
}

/** Put the bow `gap` metres short of the object, heading straight at it. */
function alongside(object: { x: number; y: number }, gap: number, speed: number, assisted: boolean, pressA = false): MobBoat {
  const heading = 0;
  const fwd = headingFwd(heading);
  return boat({
    x: object.x - fwd.x * (MOB.bow + gap),
    y: object.y - fwd.y * (MOB.bow + gap),
    heading,
    speed,
    twa: 1.1,
    windFrom: heading + 1.1,
    pressA,
    assisted,
  });
}

function returning(drop: MobState): MobState {
  return { ...drop, phase: 'return', tacked: true, failLeft: 0 };
}

describe('man overboard', () => {
  it('drops a fender off the boat and says to watch it', () => {
    const start = boat();
    const state = beginMob(start);
    expect(state.phase).toBe('sight');
    expect(state.object).not.toBeNull();
    const gap = Math.hypot(state.object!.x - start.x, state.object!.y - start.y);
    expect(gap).toBeGreaterThan(1.5);
    expect(gap).toBeLessThan(5);
    expect(mobSay(state)).toBe('Man overboard! Keep your eyes on it.');
    expect(glossFor(mobSay(state))).toBe('MOB = man overboard');
    expect(MOB.range).toBe(1.5);
    expect(MOB.rangeAssist).toBe(2.5);
    expect(MOB.maxKn).toBe(1);
    expect(MOB.maxKnAssist).toBe(1.5);
  });

  it('picks the fender up under a knot and inside a metre and a half', () => {
    const dropped = beginMob(boat());
    const slow = 0.8 / KT;
    const here = alongside(dropped.object!, 1, slow, false, true);
    const state = stepMob(returning(dropped), here, 0.05);
    expect(state.passed).toBe(true);
    expect(state.phase).toBe('done');
    expect(mobDebrief(state)).toMatch(/^Picked up in \d+ seconds\. Ease the sail on the way back/);
  });

  it('fails when the boat is too fast at the fender', () => {
    const dropped = beginMob(boat());
    const here = alongside(dropped.object!, 1, 2, false, true);
    const state = stepMob(returning(dropped), here, 0.05);
    expect(state.passed).toBe(false);
    expect(state.fail).toBe('too-fast');
    expect(mobSay(state)).toBe('too fast, ease the sail earlier and try again');
    expect(state.phase).toBe('away');
  });

  it('does not pick up out of range', () => {
    const dropped = beginMob(boat());
    const far = alongside(dropped.object!, 4, 0.3, false, true);
    const state = stepMob({ ...returning(dropped), phase: 'pick' }, far, 0.05);
    expect(state.passed).toBe(false);
    expect(state.fail).toBe('none');
    expect(mobClaimsPress(returning(dropped), far)).toBe(false);
  });

  it('gives Assisted a wider, slightly faster pickup and a hint arrow', () => {
    const dropped = beginMob(boat());
    const gap = 2;
    const speed = 1.2 / KT;
    expect(gap).toBeGreaterThan(mobRange(false));
    expect(gap).toBeLessThanOrEqual(mobRange(true));
    expect(speed).toBeGreaterThan(mobMaxSpeed(false));
    expect(speed).toBeLessThanOrEqual(mobMaxSpeed(true));
    const manual = stepMob(returning(dropped), alongside(dropped.object!, gap, speed, false, true), 0.05);
    expect(manual.passed).toBe(false);
    const assisted = stepMob(returning(dropped), alongside(dropped.object!, gap, speed, true, true), 0.05);
    expect(assisted.passed).toBe(true);
    const sailing = boat({ assisted: false });
    expect(mobHint(dropped, sailing)).toBeNull();
    expect(mobHint(dropped, { ...sailing, assisted: true })).not.toBeNull();
    expect(mobGloss(MOB.lines.return, glossFor(MOB.lines.return))).toContain('Close reach =');
  });

  it('stops short in the no-go, and running over the fender, each get a fix line', () => {
    const dropped = beginMob(boat());
    const object = dropped.object!;
    let state = returning(dropped);
    const pinched = boat({
      x: object.x - 12,
      y: object.y,
      heading: 0,
      speed: 0.2,
      twa: 0.2,
      windFrom: 0.2,
      assisted: false,
    });
    for (let i = 0; i < 40; i++) state = stepMob(state, pinched, 0.05);
    expect(state.fail).toBe('short');
    expect(mobSay(state)).toBe('stopped short in the no-go, bear away and sail up to it');

    const over = boat({
      x: object.x,
      y: object.y,
      heading: 0,
      speed: 1.4,
      twa: 1.2,
      assisted: false,
    });
    const hit = stepMob(returning(dropped), over, 0.05);
    expect(hit.fail).toBe('overrun');
    expect(mobSay(hit)).toBe('you ran over it, go round and stop to windward');
  });
});

describe('man overboard lesson', () => {
  const index = LESSONS.findIndex((lesson) => lesson.id === 'overboard');

  it('sits just after the gybe and will not pass on an early press', () => {
    expect(index).toBe(LESSONS.findIndex((lesson) => lesson.id === 'gybe') + 1);
    expect(LESSONS[index].title).toBe('Man overboard');
    expect(LESSONS[index].steps.map((step) => step.id)).toEqual(['sight', 'away', 'tack', 'return', 'stop', 'pick']);
    expect(LESSONS.map((lesson) => lesson.id)).toContain('mob');
    const director = new LearnDirector(null);
    const launch = director.begin(index);
    expect(launch.id).toBe('overboard');
    expect(director.stepId).toBe('sight');
    expect(director.mob?.object).not.toBeNull();
    const view = director.view();
    expect(view.say).toBe('Man overboard! Keep your eyes on it.');
    expect(view.gloss).toBe('MOB = man overboard');
    director.tick(0.2, sample({ x: launch.x, y: launch.y, heading: launch.heading, windFrom: launch.windFrom }), null, null, {
      pickup: true,
      assisted: false,
    });
    expect(director.phase).toBe('sail');
    expect(director.view().passed).toBe(false);
    expect(director.stepId).toBe('sight');
  });

  it('opens the away line after the warning, and passes only on a real pickup', () => {
    const director = new LearnDirector(null);
    const launch = director.begin(index);
    director.tick(MOB.sightSeconds + 0.05, sample({ heading: launch.heading, windFrom: launch.windFrom, twa: Math.PI / 2 }), null, null);
    expect(director.stepId).toBe('away');
    expect(director.phase).toBe('sail');
    const object = director.mob!.object!;
    const slow = 0.7 / KT;
    const here = alongside(object, 1, slow, false, true);
    director.tick(0.05, sample({
      x: here.x,
      y: here.y,
      heading: here.heading,
      speed: here.speed,
      twa: here.twa,
      windFrom: here.windFrom,
    }), null, null, { pickup: true, assisted: false });
    expect(director.phase).toBe('debrief');
    expect(director.view().passed).toBe(true);
    expect(director.view().debrief).toMatch(/Picked up in \d+ seconds/);
    expect(launchFor(index).id).toBe('overboard');
  });
});
