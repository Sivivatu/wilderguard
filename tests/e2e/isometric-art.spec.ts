import { expect, test } from '@playwright/test';

test('towers, castle, soldiers and build pads are drawn from the isometric sprites', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('wilderguard-campaign-v1', JSON.stringify({
      version: 1, regionIndex: 0, diamonds: 300, lives: 20, wave: 1, kills: 0,
      towers: [{ id: 'tower-1', slotId: 1, type: 'archer', level: 1 }, { id: 'tower-3', slotId: 3, type: 'cannon', level: 2 }, { id: 'tower-4', slotId: 4, type: 'frost', level: 3 }],
      inventory: { meteor: 1, freeze: 2, heal: 1 },
    }));
    const tracked = window as unknown as { drawn: Set<number | string> };
    tracked.drawn = new Set();
    const original = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, image: CanvasImageSource, ...args: number[]) {
      // Small sprites may be inlined as data URLs, so identify them by their bundled size.
      if (this.canvas.id === 'game-canvas' && image instanceof HTMLCanvasElement && image.dataset.part) tracked.drawn.add(image.dataset.part);
      if (this.canvas.id === 'game-canvas' && image instanceof HTMLImageElement) tracked.drawn.add(image.naturalWidth * 1000 + image.naturalHeight);
      return Reflect.apply(original, this, [image, ...args]);
    } as typeof original;
  });
  await page.goto('/');
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-artwork', 'ready');
  await page.locator('#start-wave').click();
  const canvas = page.locator('#game-canvas'); const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width * 305 / 1100, y: box.height * 275 / 600 } });
  await page.locator('[data-action="soldiers"]').click();
  await page.locator('[data-action="deploy-soldiers"]').click();
  await page.locator('[data-action="confirm-purchase"]').click();
  await page.keyboard.press('Escape');
  await page.clock.runFor(1000);
  const drawn = await page.evaluate(() => [...(window as unknown as { drawn: Set<number | string> }).drawn]);
  // Moving sprites are drawn from labelled parts; still ones straight from their image.
  for (const part of ['tower-cannon', 'tower-frost', 'castle', 'soldier-1', 'clubber']) expect(drawn).toContain(part);
  for (const [name, size] of Object.entries({ archer: 84147, pad: 87052 })) expect(drawn, name).toContain(size);
  await expect(page.locator('.kingdom-island img')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a missing battlefield sprite blocks the wave and explains how to recover', async ({ page }) => {
  await page.route('**/assets/castle*.png', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#game-canvas')).toHaveAttribute('data-artwork', 'error');
  await expect(page.locator('#start-wave')).toBeDisabled();
  await expect(page.locator('#map-status')).toContainText('Battlefield artwork could not load');
});
