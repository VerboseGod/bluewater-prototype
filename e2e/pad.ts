import type { Page } from '@playwright/test';

export async function installPad(page: Page): Promise<void> {
  await page.addInitScript(() => {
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
        return [pad];
      },
    });
  });
}

export async function setButton(page: Page, index: number, value: number): Promise<void> {
  await page.evaluate(
    ({ index, value }) => {
      const pad = (window as unknown as { __pad: { buttons: { value: number; pressed: boolean }[] } }).__pad;
      pad.buttons[index].value = value;
      pad.buttons[index].pressed = value > 0.5;
    },
    { index, value },
  );
}

export async function setAxis(page: Page, index: number, value: number): Promise<void> {
  await page.evaluate(
    ({ index, value }) => {
      (window as unknown as { __pad: { axes: number[] } }).__pad.axes[index] = value;
    },
    { index, value },
  );
}

export async function tap(page: Page, index: number, ms = 160): Promise<void> {
  await setButton(page, index, 1);
  await page.waitForTimeout(ms);
  await setButton(page, index, 0);
  await page.waitForTimeout(80);
}
