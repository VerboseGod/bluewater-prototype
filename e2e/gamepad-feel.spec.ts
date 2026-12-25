import { expect, test } from '@playwright/test';
import { statSync } from 'node:fs';
import { installPad, setAxis, setButton, tap } from './pad';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => {
        scenario?: string;
        heading: number;
        twa: number;
        vFwd: number;
        sheet: number;
        crew: number;
        yawRate: number;
      };
      cameraPose: () => { x: number; y: number; z: number };
      place: (twaDeg: number, speedKn: number, sign?: number) => void;
      setSteady: (steady: boolean) => void;
      setWaves: (on: boolean) => void;
    };
  }
}

test('gamepad free sail: hike does not tack, trim stays, turning is responsive', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await installPad(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'bluewater.settings.v1',
      JSON.stringify({ introDone: true, hud: 'minimal', assist: 'assisted' }),
    );
  });
  await page.goto('/bluewater-prototype/');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState());
  await expect(page.locator('#main-menu')).toBeVisible();
  await tap(page, 0);
  await expect(page.locator('#main-menu')).toBeHidden();

  await page.evaluate(() => {
    window.__BLUEWATER__!.setSteady(true);
    window.__BLUEWATER__!.setWaves(false);
    window.__BLUEWATER__!.place(70, 4.2, 1);
  });
  await page.waitForTimeout(800);

  const beforeHike = await page.evaluate(() => window.__BLUEWATER__!.getState());
  await setButton(page, 0, 1);
  await page.waitForTimeout(900);
  const hiking = await page.evaluate(() => window.__BLUEWATER__!.getState());
  await setButton(page, 0, 0);
  expect(Math.abs(hiking.twa - beforeHike.twa), 'A must hike, not auto-tack').toBeLessThan(0.35);
  expect(Math.abs(hiking.crew)).toBeGreaterThan(Math.abs(beforeHike.crew) - 0.05);

  await setButton(page, 6, 1);
  await page.waitForTimeout(700);
  await setButton(page, 6, 0);
  const eased = await page.evaluate(() => window.__BLUEWATER__!.getState().sheet);
  await page.waitForTimeout(1200);
  const retained = await page.evaluate(() => window.__BLUEWATER__!.getState().sheet);
  expect(eased).toBeLessThan(0.55);
  expect(retained, `sheet snapped from ${eased.toFixed(2)} to ${retained.toFixed(2)}`).toBeLessThan(eased + 0.06);

  await page.evaluate(() => window.__BLUEWATER__!.place(50, 4.6, 1));
  await page.waitForTimeout(900);
  const entry = await page.evaluate(() => window.__BLUEWATER__!.getState());
  const cam0 = await page.evaluate(() => window.__BLUEWATER__!.cameraPose());
  await setButton(page, 0, 0);
  await setButton(page, 1, 1);
  await setButton(page, 6, 0.45);
  await setAxis(page, 0, -0.22);
  const tackDeadline = Date.now() + 12_000;
  let minFwd = entry.vFwd;
  let through = false;
  while (Date.now() < tackDeadline) {
    const s = await page.evaluate(() => window.__BLUEWATER__!.getState());
    minFwd = Math.min(minFwd, s.vFwd);
    if (Math.abs(s.twa) < 0.35) await setAxis(page, 0, -0.18);
    if (Math.sign(s.twa) !== Math.sign(entry.twa) && Math.abs(s.twa) > 0.55) {
      through = true;
      break;
    }
    await page.waitForTimeout(80);
  }
  await setButton(page, 1, 0);
  await setButton(page, 6, 0);
  await setButton(page, 0, 0.8);
  await setButton(page, 7, 0.65);
  await setAxis(page, 0, 0.06);
  await page.waitForTimeout(1600);
  const after = await page.evaluate(() => window.__BLUEWATER__!.getState());
  minFwd = Math.min(minFwd, after.vFwd);
  await setButton(page, 7, 0);
  await setButton(page, 0, 0);
  await setAxis(page, 0, 0);
  const turned = await page.evaluate(() => window.__BLUEWATER__!.getState());
  const cam1 = await page.evaluate(() => window.__BLUEWATER__!.cameraPose());
  expect(through, 'helm should carry the bow through the wind').toBe(true);
  expect(Math.abs(turned.heading - entry.heading)).toBeGreaterThan(0.7);
  expect(minFwd / Math.max(0.4, entry.vFwd), 'clean tack should keep at least 58% of entry speed').toBeGreaterThanOrEqual(0.58);
  const jump = Math.hypot(cam1.x - cam0.x, cam1.z - cam0.z);
  expect(jump, 'chase camera should not leap to the other quarter in one tack').toBeLessThan(28);

  expect(errors, errors.join('\n')).toEqual([]);
  const video = page.video();
  await page.close();
  const path = '/opt/cursor/artifacts/free_sail_trim_and_tack.webm';
  await video?.saveAs(path);
  expect(statSync(path).size).toBeGreaterThan(1000);
});
