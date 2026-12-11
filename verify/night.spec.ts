import { expect, test, type Page } from '@playwright/test';
import { drag, footOf, ground, near, spots, zIndex } from './garden.ts';
import { open, seed } from './page.ts';

const night = { time: 'night', weather: 'clear' };

const lampOnRadio = async (page: Page) => {
  const uv = (el: HTMLElement) => `${el.style.getPropertyValue('--u')},${el.style.getPropertyValue('--v')}`;
  const lamps = await Promise.all((await page.locator('.lamp[data-object="stalker"]').all()).map((l) => l.evaluate(uv)));
  expect(lamps.length, 'the radio has a lamp').toBeGreaterThan(0);
  const radio = await page.locator('a[data-object="stalker"]').evaluate(uv);
  return lamps.every((l) => l === radio);
};

test("the radio's lamp follows it mid-drag and after a reload", async ({ page }) => {
  await open(page, night);
  await drag(page, 'stalker', spots.meadow, { during: async () => expect(await lampOnRadio(page), "the radio's lamp follows it mid-drag").toBe(true) });
  await open(page, night);
  expect(near(await footOf(page, 'stalker'), spots.meadow, 0.01), 'the radio stayed where it was dropped').toBe(true);
  expect(await lampOnRadio(page), "the radio's lamp is where the radio is after a reload").toBe(true);
});

// Lamps and glow draw above the scene's pieces, so no piece may sort into their range.
test('no piece is stacked above the scene at night', async ({ page }) => {
  await open(page, night);
  const z = await page.locator('[data-garden] .piece').evaluateAll((ps) => ps.map((p) => parseFloat(getComputedStyle(p).zIndex)));
  expect(z.length, 'the scene has pieces').toBeGreaterThan(0);
  expect(z.filter((n) => n > 250000), 'no piece is stacked above the scene').toEqual([]);
});

test('the man in front of the bonfire sorts above it', async ({ page }) => {
  await seed(page, night, { about: ground(spots.byFire) });
  const z = { man: await zIndex(page, 'a[data-object="about"]'), fire: await zIndex(page, '[data-feature="bonfire"]') };
  expect(z.man > z.fire, `the man in front of the bonfire sorts above it (${JSON.stringify(z)})`).toBe(true);
});
