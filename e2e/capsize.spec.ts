import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => {
        capsized: boolean;
        recoveryPhase: string;
        recoveryLift: number;
        twa: number;
        sheet: number;
        speed: number;
      };
      setStick: (controls: { rudder: number; sheetIn: number; sheetOut: number; hike: number } | null) => void;
      place: (twaDeg: number, speedKn: number, sign?: number) => void;
      setWindKn: (kn: number) => void;
      setSteady: (steady: boolean) => void;
    };
    __pad?: {
      axes: number[];
      buttons: { pressed: boolean; value: number; touched: boolean }[];
    };
  }
}

test('a scripted gamepad rights a capsized boat', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.addInitScript(() => {
    localStorage.setItem('bluewater.settings.v1', JSON.stringify({
      assist: 'manual',
      invert: false,
      rumble: false,
      text: 'normal',
      hud: 'minimal',
      remap: { sheetIn: 7, sheetOut: 6, hike: 0, moveIn: 1 },
      introDone: true,
    }));
    const button = (value = 0) => ({ pressed: value > 0.5, value, touched: value > 0 });
    const pad = {
      id: 'Xbox Series Controller (STANDARD GAMEPAD)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0] as number[],
      buttons: Array.from({ length: 16 }, () => button(0)),
      timestamp: 0,
      vibrationActuator: { playEffect: async () => 'complete' as const },
    };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        pad.timestamp = performance.now();
        return [pad, null, null, null];
      },
    });
  });

  const setButton = async (index: number, value: number) => {
    await page.evaluate(
      ({ index, value }) => {
        const pad = (window as unknown as { __pad: { buttons: { value: number; pressed: boolean }[] } }).__pad;
        pad.buttons[index].value = value;
        pad.buttons[index].pressed = value > 0.5;
      },
      { index, value },
    );
  };
  const setAxis = async (index: number, value: number) => {
    await page.evaluate(
      ({ index, value }) => {
        (window as unknown as { __pad: { axes: number[] } }).__pad.axes[index] = value;
      },
      { index, value },
    );
  };

  await page.goto('/bluewater-prototype/');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState());
  await expect(page.locator('#main-menu')).toBeVisible();
  await setButton(0, 1);
  await page.waitForTimeout(200);
  await setButton(0, 0);
  await expect(page.locator('#main-menu')).toBeHidden();

  await page.evaluate(() => {
    const api = window.__BLUEWATER__!;
    api.setSteady(true);
    api.setWindKn(18);
    api.place(140, 6.2, 1);
    api.setStick({ rudder: 0.9, sheetIn: 0, sheetOut: 1, hike: 0 });
  });

  await page.waitForFunction(
    () => window.__BLUEWATER__?.getState().capsized === true,
    undefined,
    { timeout: 20_000 },
  );
  await page.evaluate(() => window.__BLUEWATER__!.setStick(null));

  const strip = page.locator('#hint');
  await expect(strip).toContainText('Capsized. Hold A to climb onto the centreboard.');
  await expect(page.locator('#hint .hint-gloss')).toHaveText('Centreboard = the fin under the boat');
  await expect(page.locator('#boat-status')).toBeHidden();

  await setButton(0, 1);
  await page.waitForFunction(
    () => window.__BLUEWATER__?.getState().recoveryPhase === 'lift',
    undefined,
    { timeout: 8_000 },
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/opt/cursor/artifacts/capsize-recovery.png' });
  await setButton(0, 0);
  await expect(strip).toContainText('Pull LS back and hold to lean back and lift the sail.');

  await setAxis(1, 0.95);
  await page.waitForFunction(
    () => window.__BLUEWATER__?.getState().recoveryPhase === 'in',
    undefined,
    { timeout: 12_000 },
  );
  await setAxis(1, 0);
  await expect(page.locator('#hint .hint-line')).toHaveText('Climb back in: press A.');
  await page.waitForTimeout(400);

  const up = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(up.capsized).toBe(false);
  expect(Math.abs(up.twa)).toBeLessThan(0.35);
  expect(up.sheet).toBeLessThanOrEqual(0.21);
  expect(up.speed).toBeLessThan(1.5);

  await page.waitForTimeout(250);
  await setButton(0, 1);
  await page.waitForTimeout(180);
  await setButton(0, 0);
  await page.waitForFunction(
    () => window.__BLUEWATER__?.getState().recoveryPhase === 'sailing',
    undefined,
    { timeout: 5_000 },
  );
  const sailed = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(sailed.capsized).toBe(false);
  expect(sailed.recoveryPhase).toBe('sailing');
  await page.waitForTimeout(300);
  expect(errors, errors.join('\n')).toEqual([]);

  const video = page.video();
  await page.close();
  await video?.saveAs('/opt/cursor/artifacts/capsize-recovery.webm');
});
