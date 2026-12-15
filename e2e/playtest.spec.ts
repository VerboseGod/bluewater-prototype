import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => {
        playtest?: { pilot: string; tacks: number; gybes: number };
        twa: number;
        vFwd: number;
      };
    };
  }
}

test('expert autopilot sails an upwind beat with two tacks', async ({ page }) => {
  test.setTimeout(80_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/bluewater-prototype/?autopilot=expert');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.playtest?.pilot === 'expert');
  await expect(page.locator('#main-menu')).toBeHidden();

  await page.waitForFunction(
    () => (window.__BLUEWATER__?.getState()?.playtest?.tacks ?? 0) >= 2,
    undefined,
    { timeout: 55_000 },
  );
  await page.waitForTimeout(2000);

  const state = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(state.playtest?.tacks).toBeGreaterThanOrEqual(2);
  expect(errors, errors.join('\n')).toEqual([]);
  await page.screenshot({ path: '/opt/cursor/artifacts/playtest-upwind.png' });
});
