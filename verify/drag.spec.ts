import { expect, test } from '@playwright/test';
import { scene } from '../src/garden';
import { above, docked, drag, footOf, ground, hammockOrder, manImg, near, spots } from './garden.ts';
import { gardenUrl, open, seed, stored } from './page.ts';

const day = { time: 'day', weather: 'clear' };
const night = { time: 'night', weather: 'clear' };
const { hammock, tent } = scene.features;
const HOLD_TIMER_MS = 3000;

test('the stage shows, uncovered, once the page has loaded', async ({ page }) => {
  await page.goto(gardenUrl(day));
  const shown = await page.waitForFunction(
    () =>
      !document.documentElement.classList.contains('garden-hold') &&
      getComputedStyle(document.querySelector('.stage')!).opacity === '1' &&
      !document.querySelector('.dissolve') &&
      performance.now(),
  );
  expect(await shown.jsonValue(), 'the stage is showing and uncovered once the page has loaded').toBeLessThan(HOLD_TIMER_MS);
});

test('the man dragged onto the hammock docks there, naps, and stays after a reload', async ({ page }) => {
  await seed(page, day, { about: ground(spots.open) });
  await drag(page, 'about', hammock.dock, {
    during: async () => {
      const lit = await page.locator('[data-feature="hammock"]').evaluateAll((parts) => parts.map((p) => p.classList.contains('target')));
      expect(lit, 'every part of the hammock highlights as the drop target mid-drag').toEqual([true, true, true]);
    },
  });
  expect(await stored(page, 'about'), 'the man is stored docked in the hammock').toEqual(docked('hammock'));
  expect(await page.locator('[data-announce]').textContent(), 'drop announces its message').toBe('A nap in the hammock.');
  expect(await manImg(page), 'the man naps in the hammock').toContain('man-nap.png');
  const swaying = await page.locator('[data-feature="hammock"] .spr').evaluateAll((s) => s.map((el) => (el as HTMLElement).style.getPropertyValue('--img')));
  expect(swaying.length === 3 && swaying.every((img) => img.includes('hammock-sway')), `every part of the hammock sways together on the drop (${swaying})`).toBe(true);
  expect(new URL(page.url()).pathname, 'a drag past 6 px does not navigate').toBe('/');

  await open(page, day);
  expect(near(await footOf(page, 'about'), hammock.dock), 'the man is still in the hammock after reload').toBe(true);
  expect(await manImg(page), 'the man naps on after reload').toContain('man-nap.png');
  const nap = await hammockOrder(page, 'about');
  expect(nap.far < nap.piece && nap.cloth < nap.piece && nap.piece < nap.near, `the man draws over the far tree and the cloth and under the near tree (${JSON.stringify(nap)})`).toBe(true);
});

test('clicking the radio without moving it opens its page', async ({ page }) => {
  await open(page, day);
  const p = await above(page, 'stalker', 10);
  await page.mouse.click(p.x, p.y);
  await expect(page, 'clicking the radio navigates').toHaveURL(/\/stalker\/$/, { timeout: 4000 });
});

test('by day the man dropped on the tent lands beside it', async ({ page }) => {
  await seed(page, day, { about: ground(spots.open) });
  await drag(page, 'about', tent.dock);
  const p = await stored(page, 'about');
  expect(p?.kind === 'ground' && !near(p.at, spots.open), `by day the man lands beside the tent (${JSON.stringify(p)})`).toBe(true);
});

test('by night the man dropped on the tent turns in, and sleeps on after a reload', async ({ page }) => {
  await seed(page, night, { about: ground(spots.open) });
  await drag(page, 'about', tent.dock);
  expect(await stored(page, 'about'), 'by night the man docks on the tent, his home, so no spot is stored').toBeNull();
  expect(await manImg(page), 'the man sleeps in the tent at night').toContain('man-sleep.png');
  await open(page, night);
  expect(await manImg(page), 'the man is still asleep in the tent after a reload').toContain('man-sleep.png');
});
