import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => {
        scenario?: string;
        x: number;
        y: number;
        heading: number;
        twa: number;
        awa: number;
        speed: number;
        sail: string;
        aoa: number;
        heel: number;
        crew: number;
        time: number;
        learn?: { phase: string; passed: boolean; step: string } | null;
        mob?: {
          phase: string;
          x: number;
          y: number;
          awaySign: number;
          failLeft: number;
          passed: boolean;
          say: string;
        } | null;
      };
    };
  }
}

test('a scripted gamepad picks up the man overboard fender', async ({ page }) => {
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
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        pad.timestamp = performance.now();
        return [pad, null, null, null];
      },
    });
    const DEG = Math.PI / 180;
    const KT = 1.9438444924406;
    const BOW = 1.65;
    const RANGE = 2.5;
    const MAX_MS = 1.5 / KT;
    const set = (index: number, value: number) => {
      pad.buttons[index].value = value;
      pad.buttons[index].pressed = value > 0.5;
    };
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const wrap = (a: number) => {
      const t = Math.PI * 2;
      let x = (a + Math.PI) % t;
      if (x < 0) x += t;
      return x - Math.PI;
    };
    const steer = (twa: number, target: number) => clamp((target - twa) * 1.05, -0.42, 0.42);
    const drive = () => {
      const state = window.__BLUEWATER__?.getState() as {
        learn?: { phase: string; passed: boolean } | null;
        mob?: {
          phase: string;
          x: number;
          y: number;
          awaySign: number;
          failLeft: number;
          passed: boolean;
        } | null;
        x: number;
        y: number;
        heading: number;
        twa: number;
        awa: number;
        speed: number;
        sail: string;
        aoa: number;
        heel: number;
        crew: number;
      } | undefined;
      const mob = state?.mob;
      if (state?.learn && mob && state.learn.phase === 'sail' && !state.learn.passed && !mob.passed) {
        const phase = mob.failLeft > 0 ? 'away' : mob.phase;
        const awaySign = mob.awaySign || 1;
        const dx = mob.x - state.x;
        const dy = mob.y - state.y;
        const dist = Math.hypot(dx, dy);
        const headingErr = wrap(Math.atan2(dy, dx) - state.heading);
        const sign = Math.sign(state.twa) || awaySign;
        const fx = Math.cos(state.heading);
        const fy = Math.sin(state.heading);
        const bowGap = Math.hypot(mob.x - (state.x + fx * BOW), mob.y - (state.y + fy * BOW));
        const stalled = state.sail === 'stalled' || state.sail === 'aback' || state.aoa > 0.5 || Math.abs(state.heel) > 0.34;
        const luffing = state.sail === 'luffing' || state.aoa < 0.15;
        const ease = stalled ? 0.75 : 0;
        const pull = !stalled && luffing ? 0.7 : 0;
        const windward = -(Math.sign(state.awa) || sign);
        const leeHeel = -state.heel * windward;
        const along = state.crew * windward;
        const hike = leeHeel > 0.12 && along < 0.6 ? 0.75 : 0;
        const moveIn = leeHeel < -0.08 ? 0.7 : 0;
        let rudder = 0;
        let sheetIn = 0;
        let sheetOut = 0;
        let hikeOut = hike;
        let slide = moveIn;
        let pressA = false;
        if (phase === 'sight' || phase === 'away') {
          if (Math.abs(state.twa) < 35 * DEG && state.speed < 1) {
            const side = Math.sign(state.twa) || awaySign;
            rudder = -side * 0.45;
            sheetOut = 1;
            slide = 0.6;
            hikeOut = 0;
          } else {
            rudder = steer(state.twa, sign * 92 * DEG);
            sheetIn = pull;
            sheetOut = ease;
          }
        } else if (phase === 'tack') {
          const through = Math.sign(state.twa) !== 0 && Math.sign(state.twa) !== awaySign && Math.abs(state.twa) > 0.4;
          if (!through) {
            const inNoGo = Math.abs(state.twa) < 0.45;
            rudder = -awaySign * 0.3;
            sheetIn = inNoGo ? 0 : pull;
            sheetOut = inNoGo ? 0.75 : ease;
            hikeOut = inNoGo ? 0 : hike;
            slide = inNoGo ? 1 : moveIn;
          } else {
            rudder = steer(state.twa, -awaySign * 64 * DEG);
            sheetIn = Math.max(pull, 0.75);
            sheetOut = ease;
            hikeOut = 0.35;
            slide = 0;
          }
        } else {
          const desired = dist < 6 ? sign * 6 * DEG : 0;
          const atIt = clamp(-(headingErr - desired) * 1.05, -0.32, 0.32);
          if (dist > 14) {
            rudder = clamp(atIt * 0.6 + steer(state.twa, sign * 68 * DEG) * 0.4, -0.32, 0.32);
            sheetIn = pull;
            sheetOut = ease;
          } else {
            rudder = clamp(atIt * 0.75 + steer(state.twa, sign * 28 * DEG) * 0.25, -0.28, 0.28);
            sheetOut = 1;
            hikeOut = 0;
          }
          pressA = bowGap <= RANGE && state.speed <= MAX_MS;
        }
        pad.axes[0] = rudder;
        set(7, sheetIn);
        set(6, sheetOut);
        set(0, pressA ? 1 : hikeOut);
        set(1, slide);
      }
      if (!state?.learn?.passed) requestAnimationFrame(drive);
    };
    requestAnimationFrame(drive);
  });

  await page.goto('/bluewater-prototype/?scenario=learn&lesson=9');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.scenario === 'learn');
  await expect(page.locator('#coach-line')).toContainText('Man overboard');
  await expect(page.locator('#coach-gloss')).toContainText('MOB = man overboard');
  await page.screenshot({ path: '/opt/cursor/artifacts/mob-drop.png' });

  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.learn?.passed === true, undefined, {
    timeout: 70_000,
  });
  await expect(page.locator('#learn-note')).toContainText(/Picked up in/);
  await page.waitForTimeout(1800);
  const state = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(state.learn?.phase).toBe('debrief');
  expect(state.learn?.passed).toBe(true);
  expect(state.mob?.passed).toBe(true);
  expect(errors, errors.join('\n')).toEqual([]);

  const video = page.video();
  await page.close();
  const raw = '/tmp/mob-pickup-raw.webm';
  const path = '/opt/cursor/artifacts/mob-pickup.webm';
  await video?.saveAs(raw);
  execFileSync('ffmpeg', ['-y', '-i', raw, '-an', '-c:v', 'libvpx', '-b:v', '450k', '-deadline', 'good', path], {
    stdio: 'ignore',
  });
  expect(statSync(path).size).toBeLessThan(8 * 1024 * 1024);
});
