import { expect, test, type Page } from '@playwright/test';
import { statSync } from 'node:fs';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => { vFwd: number; awa: number; speed: number };
      setStick: (controls: { rudder: number; sheetIn: number; sheetOut: number; hike: number; moveIn?: number; backSail?: number } | null) => void;
      place: (twaDeg: number, speedKn: number, sign?: number) => void;
      setSteady: (steady: boolean) => void;
      setWaves: (on: boolean) => void;
    };
  }
}

async function sailFree(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    localStorage.setItem(
      'bluewater.settings.v1',
      JSON.stringify({ introDone: true, hud: 'minimal', assist: 'manual' }),
    );
  });
  await page.goto('/bluewater-prototype/');
  await page.locator('#main-list .ux-row').first().click();
  await expect(page.locator('#main-menu')).toBeHidden();
  await page.evaluate(() => {
    const api = window.__BLUEWATER__!;
    api.setSteady(true);
    api.setWaves(false);
    api.place(0, 0);
    api.setStick({ rudder: 0, sheetIn: 0, sheetOut: 1, hike: 0, moveIn: 0, backSail: 0 });
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__BLUEWATER__!.setStick(null));
}

test('free sail explains irons and lets you sail out', async ({ page }) => {
  test.setTimeout(70_000);
  await sailFree(page);
  const hint = page.locator('#hint');
  await expect(hint).toContainText('Stuck head to wind (in irons)', { timeout: 8_000 });
  await expect(hint).toContainText('Hold E');
  await expect(hint).toContainText('A or D');
  await page.screenshot({ path: '/opt/cursor/artifacts/irons-overlay-1280x720.png' });

  await page.evaluate(() => {
    window.__BLUEWATER__!.setStick({ rudder: 1, sheetIn: 0, sheetOut: 0, hike: 0, moveIn: 0, backSail: 1 });
  });
  await page.waitForFunction(
    () => !(document.querySelector('#hint')?.textContent ?? '').includes('in irons'),
    undefined,
    { timeout: 20_000 },
  );
  await page.evaluate(() => {
    window.__BLUEWATER__!.setStick({ rudder: 0.15, sheetIn: 0, sheetOut: 1, hike: 0.85, moveIn: 0, backSail: 0 });
  });
  await page.waitForTimeout(1800);

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const api = window.__BLUEWATER__!;
          const s = api.getState() as {
            vFwd: number;
            twa: number;
            sheet: number;
            sail: string;
            heel: number;
            suggestedSheet: number;
          };
          const sign = Math.sign(s.twa) || 1;
          const target = sign * (95 * Math.PI) / 180;
          const rudder = Math.max(-0.4, Math.min(0.4, (target - s.twa) * 0.9));
          const spilling = s.sail === 'stalled' || Math.abs(s.heel) > 0.32;
          const want = s.suggestedSheet;
          api.setStick({
            rudder,
            sheetIn: !spilling && want > s.sheet + 0.04 ? 1 : 0,
            sheetOut: spilling || want < s.sheet - 0.04 ? 1 : 0,
            hike: Math.abs(s.heel) > 0.16 ? 0.9 : 0.25,
            moveIn: 0,
            backSail: 0,
          });
          return Math.max(s.vFwd, (s as { speed?: number }).speed ?? 0) * 1.943844;
        }),
      { timeout: 35_000 },
    )
    .toBeGreaterThan(1);
  await expect(hint).not.toContainText('in irons');

  const video = page.video();
  await page.close();
  const path = '/opt/cursor/artifacts/irons-escape.webm';
  await video?.saveAs(path);
  expect(statSync(path).size).toBeGreaterThan(1000);
});

test('a connected pad names RB on the irons overlay', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    localStorage.setItem(
      'bluewater.settings.v1',
      JSON.stringify({ introDone: true, hud: 'minimal', assist: 'manual' }),
    );
    const button = (value = 0) => ({ pressed: value > 0.5, value, touched: value > 0 });
    const pad = {
      id: 'Xbox Series Controller (STANDARD GAMEPAD)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, () => button(0)),
      timestamp: 1,
      vibrationActuator: { playEffect: async () => 'complete' as const },
    };
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [pad, null, null, null],
    });
  });
  await page.goto('/bluewater-prototype/');
  await page.locator('#main-list .ux-row').first().click();
  await expect(page.locator('#main-menu')).toBeHidden();
  await page.evaluate(() => {
    const api = window.__BLUEWATER__!;
    api.setSteady(true);
    api.setWaves(false);
    api.place(0, 0);
    api.setStick({ rudder: 0, sheetIn: 0, sheetOut: 1, hike: 0, moveIn: 0, backSail: 0 });
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => window.__BLUEWATER__!.setStick(null));
  const hint = page.locator('#hint');
  await expect(hint).toContainText('Hold RB', { timeout: 8_000 });
  await expect(hint).not.toContainText('Hold E');
  await page.screenshot({ path: '/opt/cursor/artifacts/irons-overlay-pad-1280x720.png' });
});
