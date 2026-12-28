import { expect, test, type Page } from '@playwright/test';

const TOWERS = { archer: [305, 275], cannon: [165, 205], frost: [365, 425] } as const;

async function openBattle(page: Page) {
  await page.clock.install({ time: 0 });
  await page.addInitScript(() => {
    localStorage.setItem('wilderguard-campaign-v1', JSON.stringify({
    version: 1, regionIndex: 0, diamonds: 300, lives: 20, wave: 1, kills: 0,
    towers: [{ id: 'tower-1', slotId: 1, type: 'archer', level: 1 }, { id: 'tower-2', slotId: 2, type: 'cannon', level: 1 }, { id: 'tower-3', slotId: 3, type: 'frost', level: 1 }],
    inventory: { meteor: 1, freeze: 2, heal: 1 },
    }));
    // The barrel is drawn at a fixed spot at rest; recoil slides it back from there.
    const tracked = window as unknown as { barrelKick: number }; tracked.barrelKick = 0;
    let atRest: number | undefined;
    const original = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, image: CanvasImageSource, ...args: number[]) {
      if (this.canvas.id === 'game-canvas' && image instanceof HTMLCanvasElement && image.dataset.part === 'tower-cannon' && args.length === 2 && args[1] < 10) {
        atRest ??= args[0];
        tracked.barrelKick = Math.max(tracked.barrelKick, atRest - args[0]);
      }
      return Reflect.apply(original, this, [image, ...args]);
    } as typeof original;
  });
  await page.goto('/');
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-artwork', 'ready');
  await page.clock.pauseAt(20000);
}

/** Pixels of the tower itself, or of the whole battlefield. */
function pixels(page: Page, centre?: readonly [number, number]) {
  return page.evaluate(at => {
    const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!; const scale = canvas.width / 1100;
    const [x, y, width, height] = at ? [at[0] - 26, at[1] - 80, 52, 95] : [0, 0, 1100, 600];
    const { data } = canvas.getContext('2d')!.getImageData(x * scale, y * scale, width * scale, height * scale);
    return data.reduce((hash, value) => (Math.imul(hash, 31) + value) | 0, 7);
  }, centre);
}

test('towers and orcs keep moving, and pausing holds every pose', async ({ page }) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openBattle(page);
  for (const type of ['archer', 'frost'] as const) {
    const before = await pixels(page, TOWERS[type]);
    await page.clock.runFor(700);
    expect(await pixels(page, TOWERS[type]) === before, `${type} tower idles`).toBe(false);
  }
  const barrelKick = () => page.evaluate(() => (window as unknown as { barrelKick: number }).barrelKick);
  expect(await barrelKick()).toBe(0);
  await page.locator('#start-wave').click();
  for (let step = 0; step < 14 && await barrelKick() < 5; step += 1) await page.clock.runFor(500);
  expect(await barrelKick(), 'cannon recoils when it fires').toBeGreaterThan(5);
  await page.locator('#pause').click();
  await page.clock.runFor(100);
  const paused = await pixels(page);
  await page.clock.runFor(1000);
  expect(await pixels(page) === paused, 'paused battlefield stays still').toBe(true);
  await page.locator('#resume').click();
  await page.clock.runFor(400);
  expect(await pixels(page) === paused, 'resumed battlefield moves again').toBe(false);
  expect(errors).toEqual([]);
});
