import { expect, test } from '@playwright/test';
import { gardenUrl, settled, stopClock } from './page.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });
const STORM_DRAWS_RAIN_MS = 1500;

// The particles draw on animation frames, which run only as the stopped clock moves, so the storm's 1.5 s pass in no
// real time.
test('reduced motion stills the sprites, the lamps and the particles, even in a storm', async ({ page }) => {
  await stopClock(page);
  await page.goto(gardenUrl({ time: 'night', weather: 'storm' }));
  await settled(page);
  await page.clock.runFor(STORM_DRAWS_RAIN_MS);
  const animations = (selector: string) => page.locator(selector).evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
  const sprites = await animations('.spr');
  expect(sprites.length > 0 && sprites.every((a) => a === 'none'), 'reduced motion stops every sprite loop').toBe(true);
  const flickers = await animations('.lamp.flicker');
  expect(flickers.length > 0 && flickers.every((a) => a === 'none'), 'reduced motion stops the fire flickering').toBe(true);
  const blank = await page.locator('canvas.particles').evaluate((c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.every((v, i) => i % 4 !== 3 || v === 0));
  expect(blank, 'reduced motion draws no particles').toBe(true);
});
