import { expect, test, type Page } from '@playwright/test';
import { statSync } from 'node:fs';

declare global {
  interface Window {
    __BLUEWATER__?: {
      boatBox: () => { left: number; top: number; right: number; bottom: number };
      getState: () => { scenario?: string; learn?: { phase: string; step: string } | null };
    };
  }
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  name: string;
}

interface Report {
  w: number;
  h: number;
  frac: number;
  boxes: Box[];
  boat: { left: number; top: number; right: number; bottom: number };
}

async function readHud(page: Page): Promise<Report> {
  return page.evaluate(() => {
    const boxes: { x: number; y: number; w: number; h: number; name: string }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[data-hud-panel]')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (Number.parseFloat(style.opacity || '1') < 0.35) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      boxes.push({
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
        name: el.id || String(el.className).slice(0, 48),
      });
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cell = 4;
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    const grid = new Uint8Array(cols * rows);
    for (const box of boxes) {
      const x0 = Math.max(0, Math.floor(box.x / cell));
      const x1 = Math.min(cols, Math.ceil((box.x + box.w) / cell));
      const y0 = Math.max(0, Math.floor(box.y / cell));
      const y1 = Math.min(rows, Math.ceil((box.y + box.h) / cell));
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) grid[y * cols + x] = 1;
      }
    }
    let covered = 0;
    for (const bit of grid) covered += bit;
    return {
      w,
      h,
      frac: (covered * cell * cell) / (w * h),
      boxes,
      boat: window.__BLUEWATER__!.boatBox(),
    };
  });
}

function hitsBoat(box: Box, boat: Report['boat']): boolean {
  return box.x < boat.right - 1 && box.x + box.w > boat.left + 1 && box.y < boat.bottom - 1 && box.y + box.h > boat.top + 1;
}

function assertClear(report: Report, limit: number): void {
  expect(report.frac, JSON.stringify(report.boxes)).toBeLessThanOrEqual(limit);
  const pad = 2;
  for (const box of report.boxes) {
    expect(box.x, box.name).toBeGreaterThanOrEqual(report.w * 0.05 - pad);
    expect(box.y, box.name).toBeGreaterThanOrEqual(report.h * 0.05 - pad);
    expect(box.x + box.w, box.name).toBeLessThanOrEqual(report.w * 0.95 + pad);
    expect(box.y + box.h, box.name).toBeLessThanOrEqual(report.h * 0.95 + pad);
    expect(hitsBoat(box, report.boat), `${box.name} overlaps the boat ${JSON.stringify(report.boat)}`).toBe(false);
  }
}

const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const;

for (const size of SIZES) {
  test(`learn lesson 3 HUD stays under 20% at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/bluewater-prototype/?scenario=learn&lesson=3');
    await expect(page.locator('#coach-line')).toBeVisible();
    await expect(page.locator('#coach .learn-keys')).toBeHidden({ timeout: 8000 });
    const report = await readHud(page);
    assertClear(report, 0.2);
    await page.screenshot({ path: `/opt/cursor/artifacts/after-learn3-${size.height}.png` });
  });

  test(`free sail HUD stays under 10% at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.addInitScript(() => {
      localStorage.setItem('bluewater.settings.v1', JSON.stringify({ introDone: true, hud: 'minimal' }));
    });
    await page.goto('/bluewater-prototype/');
    await page.locator('#main-list .ux-row').first().click();
    await expect(page.locator('#main-menu')).toBeHidden();
    await page.waitForTimeout(1500);
    const report = await readHud(page);
    assertClear(report, 0.1);
    await page.screenshot({ path: `/opt/cursor/artifacts/after-free-${size.height}.png` });
  });
}

test('Menu and View hide after a few seconds and return on pause', async ({ page }) => {
  await page.goto('/bluewater-prototype/?scenario=learn&lesson=3');
  const keys = page.locator('#coach .learn-keys');
  await expect(keys).toBeVisible();
  await page.waitForTimeout(5200);
  await expect(keys).toBeHidden();
  await page.locator('#pause').click();
  await expect(page.locator('#pause-menu')).toBeVisible();
  await expect(page.locator('#pause-goal')).toContainText(/wind|sail|flat/i);
  await expect(keys).toBeVisible();
});

test('a connected gamepad hides the corner chips', async ({ page }) => {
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
      value: () => [pad, null, null, null],
    });
  });
  await page.goto('/bluewater-prototype/?scenario=learn&lesson=3');
  await expect(page.locator('#coach-line')).toBeVisible();
  await expect(page.locator('.badges')).toBeHidden();
});

test('lesson 3 clip', async ({ page }) => {
  test.setTimeout(40_000);
  await page.goto('/bluewater-prototype/?scenario=learn&lesson=3');
  await expect(page.locator('#coach-line')).toBeVisible();
  await page.waitForTimeout(7000);
  const video = page.video();
  await page.close();
  const path = '/opt/cursor/artifacts/lesson3-hud.webm';
  await video?.saveAs(path);
  expect(statSync(path).size).toBeLessThan(15 * 1024 * 1024);
});
