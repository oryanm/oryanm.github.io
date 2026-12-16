import { expect, test } from '@playwright/test';
import { scene } from '../src/garden';
import { above, docked, drag, footOf, ground, hammockOrder, imgOf, manImg, near, spots, withHost, zIndex } from './garden.ts';
import { gardenUrl, open, seed, settled, stopClock, stored } from './page.ts';

const day = { time: 'day', weather: 'clear' };
const night = { time: 'night', weather: 'clear' };
const { hammock, tent } = scene.features;
const SHOWN_WITHIN_MS = 1200;
const NAVIGATES_WITHIN_MS = 4000;
// past `load` and the opening, so the stage is up
const PAST_THE_OPENING_MS = 5000;

// The page's clock stands still until the test moves it, so the stage must show within 1.2 s of page time after `load`,
// however slow the machine. The page's own fallback also shows it a turn after `load`; that the garden opens it with the
// dissolve is the slow-link check in load.spec.ts.
test('the stage shows, uncovered, once the page has loaded', async ({ page }) => {
  await stopClock(page);
  await page.goto(gardenUrl(day));
  await page.clock.runFor(SHOWN_WITHIN_MS);
  const shown = await page.evaluate(
    () =>
      !document.documentElement.classList.contains('garden-hold') &&
      getComputedStyle(document.querySelector('.stage')!).opacity === '1' &&
      !document.querySelector('.dissolve'),
  );
  expect(shown, 'the stage is showing and uncovered once the page has loaded').toBe(true);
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
  expect(await manImg(page), 'the man naps in the hammock').toContain('man-nap.');
  const swaying = await page.locator('[data-feature="hammock"] .spr').evaluateAll((s) => s.map((el) => (el as HTMLElement).style.getPropertyValue('--img')));
  expect(swaying.length === 3 && swaying.every((img) => img.includes('hammock-sway')), `every part of the hammock sways together on the drop (${swaying})`).toBe(true);
  expect(new URL(page.url()).pathname, 'a drag past 6 px does not navigate').toBe('/');

  await open(page, day);
  expect(near(await footOf(page, 'about'), hammock.dock), 'the man is still in the hammock after reload').toBe(true);
  expect(await manImg(page), 'the man naps on after reload').toContain('man-nap.');
  const nap = await hammockOrder(page, 'about');
  expect(nap.far < nap.piece && nap.cloth < nap.piece && nap.piece < nap.near, `the man draws over the far tree and the cloth and under the near tree (${JSON.stringify(nap)})`).toBe(true);
});

test('the frog can swim, stay in the pond after reload and return to land without navigating', async ({ page }) => {
  await open(page, day);
  const here = page.url();
  const frog = page.getByRole('img', { name: 'Frog' });
  await frog.click();
  await expect(page).toHaveURL(here);
  await expect(page.getByRole('link', { name: 'Frog' })).toHaveCount(0);
  const standing = await imgOf(page, 'frog');
  await drag(page, 'frog', scene.features.pond.dock);
  expect(near(await footOf(page, 'frog'), scene.features.pond.dock)).toBe(true);
  const swimming = await imgOf(page, 'frog');
  expect(swimming).not.toBe(standing);
  await open(page, day);
  expect(near(await footOf(page, 'frog'), scene.features.pond.dock)).toBe(true);
  expect(await imgOf(page, 'frog')).toBe(swimming);
  await drag(page, 'frog', spots.open);
  expect(near(await footOf(page, 'frog'), spots.open, 0.1)).toBe(true);
  expect(await imgOf(page, 'frog')).toBe(standing);
});

test('clicking the radio without moving it opens its link within 4 s, on the page clock and in real time', async ({ page }) => {
  // The radio links off the site, so the check answers that address itself and needs no network.
  const href = scene.byId.get('stalker')!.href!;
  await page.route(href, (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await stopClock(page);
  await page.goto(gardenUrl(day));
  await page.clock.runFor(PAST_THE_OPENING_MS);
  await settled(page);
  const p = await above(page, 'stalker', 10);
  await page.mouse.click(p.x, p.y);
  const clicked = performance.now();
  await page.clock.runFor(NAVIGATES_WITHIN_MS);
  const left = Math.max(1, NAVIGATES_WITHIN_MS - (performance.now() - clicked));
  await expect(page, 'clicking the radio navigates within 4 s, on the page clock and in real time').toHaveURL(href, { timeout: left });
});

for (const [when, look] of [['day', day], ['night', night]] as const) {
  test(`by ${when} the man dropped on the tent turns in, and sleeps on after a reload`, async ({ page }) => {
    await seed(page, look, { about: ground(spots.open) });
    await drag(page, 'about', tent.dock);
    expect(await stored(page, 'about'), `by ${when} the man docks on the tent, his home, so no spot is stored`).toBeNull();
    expect(await manImg(page), `the man sleeps in the tent by ${when}`).toContain('man-sleep.');
    await open(page, look);
    expect(await manImg(page), 'the man is still asleep in the tent after a reload').toContain('man-sleep.');
  });
}

test('the man dropped on the door looks out of it, goes where it goes, and shuts it when he leaves', async ({ page }) => {
  const look = async () => ({ man: await manImg(page), door: await imgOf(page, 'links') });
  const ajar = { man: expect.stringContaining('man-gaze.'), door: expect.stringContaining('door-open.') };
  const shut = { man: expect.stringContaining('man-idle.'), door: expect.stringContaining('door-idle.') };
  const lit = (id: string) => page.locator(`a[data-object="${id}"]`).evaluate((a) => a.classList.contains('target'));
  const together = async () => near(await footOf(page, 'about'), await footOf(page, 'links'));
  const inFront = async () => (await zIndex(page, 'a[data-object="about"]')) > (await zIndex(page, 'a[data-object="links"]'));

  await seed(page, day, { about: ground(spots.open) });
  expect(await look(), 'he stands in the garden and the door is shut').toEqual(shut);
  const door = await footOf(page, 'links');
  await drag(page, 'about', door, { during: async () => expect(await lit('links'), 'the door highlights as the drop target mid-drag').toBe(true) });
  expect(await stored(page, 'about'), 'the man is stored with the door').toEqual(withHost('links'));
  expect(await look(), 'he looks out and the door stands open').toEqual(ajar);
  expect((await together()) && (await inFront()), 'he draws in front of the door, at it').toBe(true);
  await open(page, day);
  expect(await look(), 'he still looks out of the open door after a reload').toEqual(ajar);

  const opening = await above(page, 'links', 40);
  const under = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-object]')?.dataset.object, opening);
  expect(under, 'a click in the open doorway is on the door, not on him').toBe('links');

  await drag(page, 'links', spots.meadow, {
    lift: 30,
    during: async () => {
      expect(await together(), 'he moves with the door mid-drag').toBe(true);
      const z = { man: await zIndex(page, 'a[data-object="about"]'), door: await zIndex(page, 'a[data-object="links"]') };
      expect(z.man, 'he is carried as high as the door mid-drag').toBe(z.door);
    },
  });
  expect(near(await footOf(page, 'links'), spots.meadow) && (await together()), 'he lands with the door').toBe(true);
  expect(await look(), 'the door is still open where it landed').toEqual(ajar);
  await open(page, day);
  expect(near(await footOf(page, 'about'), spots.meadow), 'he is with the moved door after a reload').toBe(true);

  await page.locator('a[data-object="about"]').press('0');
  expect(await imgOf(page, 'links'), 'the door shuts once he goes home').toContain('door-idle.');
  await page.locator('a[data-object="about"]').press('9');
  expect(await look(), 'key 9 sends him back to the door').toEqual(ajar);
});

test('the book dropped on the door does not open it', async ({ page }) => {
  await seed(page, day, {});
  await drag(page, 'virtues', await footOf(page, 'links'));
  expect(await imgOf(page, 'links'), 'the door stays shut').toContain('door-idle.');
});
