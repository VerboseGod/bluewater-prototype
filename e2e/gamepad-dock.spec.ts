import { expect, test } from '@playwright/test';
import { statSync } from 'node:fs';
import { installPad, setAxis, setButton } from './pad';

declare global {
  interface Window {
    __BLUEWATER__?: {
      getState: () => {
        scenario?: string;
        x: number;
        y: number;
        heading: number;
        speed: number;
        sheet: number;
        dock: {
          moored: boolean;
          linesTied: boolean;
          anchorHeld: boolean;
          bumps: number[];
          scope: number | null;
        } | null;
      };
    };
  }
}

test('gamepad docking: paddle, slow approach, tie, then anchor', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await installPad(page);
  await page.goto('/bluewater-prototype/?scenario=dock');
  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.scenario === 'dock');

  const start = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(start.sheet).toBeGreaterThan(0.3);
  expect(start.y).toBeGreaterThan(2.4);
  expect(start.y).toBeLessThan(4.2);

  await setButton(page, 14, 1);
  await page.waitForTimeout(900);
  await setButton(page, 14, 0);
  const paddled = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(Math.hypot(paddled.x - start.x, paddled.y - start.y)).toBeGreaterThan(0.35);

  await page.evaluate(() => {
    const pad = (window as unknown as { __pad: { axes: number[]; buttons: { value: number; pressed: boolean }[] } }).__pad;
    const set = (index: number, value: number) => {
      pad.buttons[index].value = value;
      pad.buttons[index].pressed = value > 0.5;
    };
    const wrap = (a: number) => {
      const t = Math.PI * 2;
      let x = (a + Math.PI) % t;
      if (x < 0) x += t;
      return x - Math.PI;
    };
    const steer = (heading: number, target: number) => Math.max(-0.4, Math.min(0.4, -wrap(target - heading) * 1.35));
    let mode: 'tie' | 'anchor' = 'tie';
    let released = false;
    let dropped = false;
    let pulse = 0;
    const drive = () => {
      const s = window.__BLUEWATER__?.getState();
      if (!s?.dock) {
        requestAnimationFrame(drive);
        return;
      }
      pulse += 1;
      if (mode === 'tie') {
        if (s.dock.linesTied) {
          pad.axes[0] = 0;
          set(5, 0);
          set(6, 0);
          set(7, 0);
          set(14, 0);
          requestAnimationFrame(drive);
          return;
        }
        if (s.x > 10.2 || s.y < 3.0) {
          pad.axes[0] = steer(s.heading, Math.atan2(4.6 - s.y, 4.8 - s.x));
          set(6, s.speed > 0.7 ? 0.6 : 0);
          set(7, s.speed < 0.55 ? 0.55 : 0);
          set(14, s.speed < 0.28 ? 1 : 0);
          set(5, 0);
        } else if (s.y > 4.25 && s.x > 2.2 && s.x < 9.4) {
          pad.axes[0] = steer(s.heading, 0.02);
          set(6, 1);
          set(7, 0);
          set(14, s.speed < 0.18 && s.y < 5.35 ? 1 : 0);
          set(5, s.speed < 0.4 && s.y > 4.85 && pulse % 18 < 4 ? 1 : 0);
        } else {
          pad.axes[0] = steer(s.heading, Math.atan2(4.7 - s.y, 4.6 - s.x));
          set(6, s.speed > 0.85 ? 0.7 : 0.25);
          set(7, s.sheet < 0.42 && s.speed < 0.7 ? 0.45 : 0);
          set(14, s.speed < 0.22 ? 1 : 0);
          set(5, 0);
        }
      } else {
        if (!released) {
          set(5, pulse % 16 < 4 ? 1 : 0);
          if (!s.dock.linesTied && pulse > 12) released = true;
        } else if ((s.dock.scope ?? 0) >= 3 && s.dock.anchorHeld) {
          pad.axes[0] = 0;
          set(6, 0);
          set(12, 0);
          set(14, 0);
          requestAnimationFrame(drive);
          return;
        } else {
          const inHole = Math.hypot(s.x - 13, s.y - 3.4) < 3.4;
          const leaving = s.y > 3.7;
          const target = inHole ? Math.PI / 2 : leaving ? -1.35 : Math.atan2(3.4 - s.y, 13 - s.x);
          pad.axes[0] = steer(s.heading, target);
          set(6, inHole || s.speed > 1.15 ? 1 : 0);
          set(7, !inHole && s.speed < 0.85 ? 0.7 : 0);
          set(14, !dropped && s.speed < 0.4 ? 1 : 0);
          if (!dropped && inHole && s.speed < 0.42) {
            set(14, 0);
            set(11, pulse % 16 < 4 ? 1 : 0);
          } else {
            set(11, 0);
          }
          if ((s.dock.scope ?? 0) > 0) dropped = true;
          set(12, dropped && (s.dock.scope ?? 0) < 3.2 ? 1 : 0);
        }
      }
      requestAnimationFrame(drive);
    };
    (window as unknown as { __dockMode: (next: 'tie' | 'anchor') => void }).__dockMode = (next) => {
      mode = next;
      pulse = 0;
    };
    requestAnimationFrame(drive);
  });

  await page.waitForFunction(() => window.__BLUEWATER__?.getState()?.dock?.linesTied === true, undefined, { timeout: 70_000 });
  const tied = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(tied.dock?.linesTied, `x=${tied.x.toFixed(1)} y=${tied.y.toFixed(1)} spd=${tied.speed.toFixed(2)}`).toBe(true);
  expect(tied.dock?.bumps ?? []).toEqual([]);

  await page.evaluate(() => (window as unknown as { __dockMode: (next: 'tie' | 'anchor') => void }).__dockMode('anchor'));
  await page.waitForFunction(
    () => {
      const dock = window.__BLUEWATER__?.getState()?.dock;
      return !!dock && (dock.scope ?? 0) >= 3 && dock.anchorHeld;
    },
    undefined,
    { timeout: 100_000 },
  );

  const anchored = await page.evaluate(() => window.__BLUEWATER__!.getState());
  expect(anchored.dock?.scope ?? 0).toBeGreaterThanOrEqual(3);
  expect(anchored.dock?.anchorHeld).toBe(true);
  expect(errors, errors.join('\n')).toEqual([]);

  const video = page.video();
  await page.close();
  const path = '/opt/cursor/artifacts/clean_docking_and_anchoring.webm';
  await video?.saveAs(path);
  expect(statSync(path).size).toBeGreaterThan(1000);
});
