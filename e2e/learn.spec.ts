import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __BLUEWATER__?: {
      frame: number;
      ack: number;
      getState: () => {
        scenario?: string;
        time: number;
        twa: number;
        awa: number;
        sail: string;
        aoa: number;
        heel: number;
        crew: number;
        learn?: { completed: number[]; phase: string; step: string; passed: boolean } | null;
      };
    };
    __pad?: {
      axes: number[];
      buttons: { pressed: boolean; value: number; touched: boolean }[];
      timestamp: number;
    };
  }
}

async function advanceCaptured(page: Page, frames: number): Promise<void> {
  await page.waitForFunction(() => (window.__BLUEWATER__?.frame ?? 0) >= 1);
  for (let i = 0; i < frames; i++) {
    const seen = await page.evaluate(() => window.__BLUEWATER__!.frame);
    await page.evaluate(() => {
      const api = window.__BLUEWATER__!;
      api.ack = api.frame;
    });
    await page.waitForFunction((previous) => (window.__BLUEWATER__?.frame ?? 0) > previous, seen);
  }
}

test('learn mode: autopilot finishes the wind and beam-reach lessons', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/bluewater-prototype/?scenario=learn&pilot=1');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.scenario === 'learn');
  await expect(page.locator('#coach-line')).toBeVisible();

  await page.waitForFunction(
    () => {
      const learn = window.__BLUEWATER__?.getState()?.learn;
      return !!learn && learn.completed.includes(1) && learn.completed.includes(2);
    },
    undefined,
    { timeout: 70_000 },
  );

  const done = await page.evaluate(() => window.__BLUEWATER__!.getState().learn);
  expect(done?.completed).toEqual(expect.arrayContaining([1, 2]));
  expect(errors, errors.join('\n')).toEqual([]);
});

test('lesson 3 step 1 explains a beam reach in plain words', async ({ page }) => {
  await page.goto('/bluewater-prototype/?scenario=learn&lesson=3&capture=1');
  await advanceCaptured(page, 8);
  const coach = page.locator('#coach');
  await expect(coach).toHaveAttribute('data-step', 'hold');
  await expect(page.locator('#coach-line')).toContainText('side of the boat');
  const gloss = page.locator('#coach-gloss');
  await expect(gloss).toBeVisible();
  await expect(gloss).toContainText('Beam = the side of the boat');
  await expect(gloss).toContainText('Reach = wind from the side');
  const font = await gloss.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(font).toBeGreaterThanOrEqual(20);
  expect(font).toBeLessThanOrEqual(23);
  const lineFont = await page.locator('#coach-line').evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(lineFont).toBeGreaterThanOrEqual(26);
  expect(lineFont).toBeLessThanOrEqual(29);
  const box = await coach.boundingBox();
  const vp = page.viewportSize();
  expect(box && vp && box.x).toBeGreaterThanOrEqual((vp?.width ?? 0) * 0.05 - 2);
  expect(box && vp && box.y).toBeGreaterThanOrEqual((vp?.height ?? 0) * 0.5);
  expect(box && vp && box.y + box.height).toBeLessThanOrEqual((vp?.height ?? 1) * 0.95 + 2);
  expect(box && vp && box.x + box.width).toBeLessThanOrEqual((vp?.width ?? 1) * 0.95 + 2);
  await page.screenshot({ path: '/opt/cursor/artifacts/lesson3-step1.png' });
});

test('lesson 4 step 1 marks the no-go wedge and says where to stop', async ({ page }) => {
  await page.goto('/bluewater-prototype/?scenario=learn&lesson=4&capture=1');
  await advanceCaptured(page, 8);
  await expect(page.locator('#coach')).toHaveAttribute('data-step', 'close');
  await expect(page.locator('#coach-line')).toContainText('halfway between the side and the front');
  const gloss = page.locator('#coach-gloss');
  await expect(gloss).toBeVisible();
  await expect(gloss).toContainText('Close hauled = as close to the wind as you can sail, sail pulled in');
  await expect(gloss).toContainText('Sheet in = pull the sail in (RT)');
  const glossFont = await gloss.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(glossFont).toBeGreaterThanOrEqual(20);
  expect(glossFont).toBeLessThanOrEqual(23);
  const note = page.locator('.wheel-note');
  await expect(note).toBeVisible();
  await expect(note).toContainText('Red wedge = too close to the wind');
  const noteFont = await note.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(noteFont).toBeGreaterThanOrEqual(14);
  const svg = await page.locator('#dial').innerHTML();
  expect(svg).toContain('data-nogo="wedge"');
  expect(svg).toContain('#e10600');
  const wheel = await page.locator('.dial-wrap').boundingBox();
  const vp = page.viewportSize();
  expect(wheel && vp && wheel.x).toBeGreaterThan((vp?.width ?? 0) * 0.5);
  expect(wheel && vp && wheel.width).toBeGreaterThanOrEqual(110);
  expect(wheel && vp && wheel.width).toBeLessThanOrEqual(160);
  expect(wheel && vp && wheel.y + wheel.height).toBeLessThanOrEqual((vp?.height ?? 1) * 0.95 + 2);
  const coach = await page.locator('#coach').boundingBox();
  expect(coach && vp && coach.y).toBeGreaterThan((vp?.height ?? 0) * 0.5);
  await page.screenshot({ path: '/opt/cursor/artifacts/lesson4-step1.png' });
});

test('a scripted gamepad finishes lesson 3 in under 60 seconds', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.addInitScript(() => {
    const button = (value = 0) => ({ pressed: value > 0.5, value, touched: value > 0 });
    const pad = {
      id: 'Xbox Series Controller (STANDARD GAMEPAD)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, () => button(0)),
      timestamp: 0,
      vibrationActuator: { playEffect: async () => 'complete' as const },
    };
    window.__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        pad.timestamp = performance.now();
        return [pad, null, null, null];
      },
    });
    const DEG = Math.PI / 180;
    const set = (index: number, value: number) => {
      pad.buttons[index].value = value;
      pad.buttons[index].pressed = value > 0.5;
    };
    const drive = () => {
      const state = window.__BLUEWATER__?.getState();
      if (state?.learn && state.learn.phase === 'sail' && !state.learn.passed) {
        const step = state.learn.step;
        const sign = Math.sign(state.twa) || 1;
        const target = sign * 90 * DEG;
        let rudder = Math.max(-0.42, Math.min(0.42, (target - state.twa) * 1.05));
        if (Math.abs(state.twa) < 55 * DEG) rudder = sign * 0.42;
        let sheetIn = 0;
        let sheetOut = 0;
        if (step !== 'hold') {
          if (state.sail === 'stalled' || state.sail === 'aback' || state.aoa > 0.5) sheetOut = 0.6;
          else if (state.sail === 'luffing' || state.aoa < 0.15) sheetIn = 0.8;
        }
        let hike = 0;
        let moveIn = 0;
        if (step === 'trim' || step === 'flat') {
          const windward = -(Math.sign(state.awa) || sign);
          const along = state.crew * windward;
          const leeHeel = -state.heel * windward;
          if (leeHeel > 0.16 && along < 0.55) hike = 0.65;
          else if (leeHeel < -0.1) moveIn = 0.65;
        }
        pad.axes[0] = rudder;
        set(7, sheetIn);
        set(6, sheetOut);
        set(0, hike);
        set(1, moveIn);
      }
      if (!state?.learn?.passed) requestAnimationFrame(drive);
    };
    requestAnimationFrame(drive);
  });

  await page.goto('/bluewater-prototype/?scenario=learn&lesson=3');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.scenario === 'learn');
  const started = Date.now();
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.learn?.passed === true, undefined, {
    timeout: 60_000,
  });
  const state = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(state.learn?.passed).toBe(true);
  expect(state.learn?.phase).toBe('debrief');
  expect(state.learn?.completed).toContain(3);
  expect(state.time).toBeLessThan(60);
  expect(Date.now() - started).toBeLessThan(60_000);
  expect(errors, errors.join('\n')).toEqual([]);

  const video = page.video();
  await page.close();
  await video?.saveAs('/opt/cursor/artifacts/lesson3-complete.webm');
});
