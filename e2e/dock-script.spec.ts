import { expect, test } from '@playwright/test';
import { statSync } from 'node:fs';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => {
        scenario?: string;
        x: number;
        y: number;
        speed: number;
        dock: {
          moored: boolean;
          linesTied: boolean;
          anchorHeld: boolean;
          anchorResult: string;
          scope: number | null;
          bumps: number[];
        } | null;
      };
    };
  }
}

test('scripted docking ties up, then the anchor sets', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/bluewater-prototype/?scenario=dock&demo=1&pace=4');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.scenario === 'dock');
  await page.keyboard.press('KeyR');
  await page.waitForFunction(() => {
    const state = window.__BLUEWATER__?.getState();
    return !!state && state.x < 0 && !state.dock?.moored && !state.dock?.anchorHeld;
  });

  await page.waitForFunction(
    () => {
      const state = window.__BLUEWATER__?.getState();
      return !!state && state.x > 1 && state.speed > 0.8 && !state.dock?.moored;
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.screenshot({ path: '/opt/cursor/artifacts/dock-approach.png' });

  await page.waitForFunction(
    () => {
      const dock = window.__BLUEWATER__?.getState()?.dock;
      return !!dock?.moored && !!dock.linesTied;
    },
    undefined,
    { timeout: 60_000 },
  );
  await page.screenshot({ path: '/opt/cursor/artifacts/dock-tied.png' });

  await page.waitForFunction(
    () => {
      const dock = window.__BLUEWATER__?.getState()?.dock;
      return !!dock?.anchorHeld && dock.anchorResult === 'set' && (dock.scope ?? 0) >= 3;
    },
    undefined,
    { timeout: 60_000 },
  );
  await page.screenshot({ path: '/opt/cursor/artifacts/dock-anchored.png' });

  const done = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(done.scenario).toBe('dock');
  expect(done.dock?.anchorResult).toBe('set');
  expect(done.dock?.scope ?? 0).toBeGreaterThanOrEqual(3);
  expect(errors, errors.join('\n')).toEqual([]);

  const video = page.video();
  await page.close();
  const path = '/opt/cursor/artifacts/dock-scripted.webm';
  await video?.saveAs(path);
  expect(statSync(path).size).toBeGreaterThan(1000);
});
