import { expect, test, type Page } from '@playwright/test';
import { planVisit, restSpot, toScreen, visitors, WORLD, type Visitor } from '../src/garden';
import { extras } from '../src/renderers/pixel/art.generated';
import { gardenUrl, settled, stopClock, visitorArrives } from './page.ts';

const day = { time: 'day', weather: 'clear' };
// The seated fox draws 722 pixels, its shadow included, and all of them show at every haunt. Below this it is hidden.
const SEEN_AT_LEAST = 500;
// Watched this often, a fox that walks in is caught in many places on its way.
const LOOK_EVERY_MS = 250;

const { fox } = extras;

// A summoned visitor rests for the least time its species does, so the beats of its visit are known.
function beats({ species, haunt }: Visitor) {
  const { beats, durationMs, fadeMs } = planVisit(species, haunt, fox.clips, { stayMs: species.stayMs[0], still: false });
  const mid = (clip: string) => {
    const b = beats.find((b) => b.clip === clip)!;
    return (b.start + b.end) / 2;
  };
  return { midSit: mid(species.settle!), midRest: mid('idle'), durationMs, fadeMs };
}

const piece = (page: Page) => page.locator('[data-visitor="fox"]');

// Where the fox's foot is on the page, and which strip it shows.
async function look(page: Page) {
  const box = (await piece(page).boundingBox())!;
  const garden = (await page.locator('[data-garden]').boundingBox())!;
  const k = garden.width / WORLD.w;
  return {
    foot: { x: (box.x - garden.x) / k + fox.pivot.x, y: (box.y - garden.y) / k + fox.pivot.y },
    img: await page.locator('[data-visitor-picture="fox"]').evaluate((el) => getComputedStyle(el).backgroundImage),
  };
}

// How many pixels of the page the fox changes: its box with it drawn, against the same box with it hidden.
async function pixelsSeen(page: Page) {
  const clip = (await piece(page).boundingBox())!;
  const shoot = async () => (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
  const shown = await shoot();
  await piece(page).evaluate((el) => (el.style.visibility = 'hidden'));
  const hidden = await shoot();
  await piece(page).evaluate((el) => (el.style.visibility = ''));
  return page.evaluate(
    async (pngs) => {
      const [a, b] = await Promise.all(
        pngs.map(async (png) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
          const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
          g.drawImage(bitmap, 0, 0);
          return g.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }),
      );
      let n = 0;
      for (let i = 0; i < a!.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(a![i + c]! - b![i + c]!) > 8)) n++;
      return n;
    },
    [shown, hidden],
  );
}

async function expectAtRest(page: Page, visitor: Visitor) {
  const { foot, img } = await look(page);
  const spot = toScreen(restSpot(visitor));
  expect(Math.hypot(foot.x - spot.x, foot.y - spot.y), `the fox's foot (${foot.x}, ${foot.y}) is on its rest spot (${spot.x}, ${spot.y}), to a pixel`).toBeLessThanOrEqual(1);
  expect(img, 'the fox is seated').toContain('fox-idle.png');
}

for (const visitor of visitors) {
  const { haunt } = visitor;
  test(`with ?visit=fox:${haunt.id} the fox walks in, sits down, rests at the rest spot and is then gone`, async ({ page }) => {
    const { midSit, midRest, durationMs, fadeMs } = beats(visitor);
    await stopClock(page);
    await page.goto(gardenUrl({ ...day, visit: `fox:${haunt.id}` }));
    await visitorArrives(page);
    await page.clock.runFor(fadeMs);
    const arriving = await look(page);
    expect(arriving.img, 'the fox walks in').toContain('fox-walk.png');
    const spot = toScreen(restSpot(visitor));
    expect(Math.hypot(arriving.foot.x - spot.x, arriving.foot.y - spot.y), 'it starts well away from where it will sit').toBeGreaterThan(fox.frame.w);

    await page.clock.runFor(midSit - fadeMs);
    expect((await look(page)).img, 'the fox sits down').toContain('fox-sit.png');

    await page.clock.runFor(midRest - midSit);
    await expectAtRest(page, visitor);
    expect(await pixelsSeen(page), 'pixels of the seated fox a visitor can see').toBeGreaterThan(SEEN_AT_LEAST);

    await page.clock.runFor(durationMs - midRest + 100);
    await expect(piece(page), 'the fox has gone').toHaveCount(0);
  });
}

test('with nothing asked for, a fox comes between one and three minutes after the page opens', async ({ page }) => {
  await stopClock(page);
  await page.goto(gardenUrl(day));
  await page.clock.fastForward(59_000);
  await expect(piece(page), 'no fox in the first minute').toHaveCount(0);
  await page.clock.fastForward(121_000);
  await visitorArrives(page);
  await page.clock.runFor(1000);
  expect((await look(page)).img, 'the fox walks in').toContain('fox-walk.png');
});

test('pressing v brings the fox, and pressing it again brings the next visitor in its place', async ({ page }) => {
  await stopClock(page);
  await page.goto(gardenUrl(day));
  await page.clock.runFor(1000);
  await settled(page);
  await expect(piece(page), 'no fox comes by itself within a second').toHaveCount(0);
  for (const key of ['Shift+V', 'Control+v']) await page.keyboard.press(key);
  await page.clock.runFor(1000);
  await expect(piece(page), 'v with a modifier brings nothing').toHaveCount(0);

  for (const visitor of visitors.slice(0, 2)) {
    await page.keyboard.press('v');
    await visitorArrives(page);
    await page.clock.runFor(beats(visitor).midRest);
    await expect(piece(page), 'one fox at a time').toHaveCount(1);
    await expectAtRest(page, visitor);
    expect(await pixelsSeen(page), 'pixels of the seated fox a visitor can see').toBeGreaterThan(SEEN_AT_LEAST);
  }
});

test.describe('under reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the fox is seated at its rest spot from the first frame it shows, and never moves', async ({ page }) => {
    await stopClock(page);
    const first = visitors[0]!;
    await page.goto(gardenUrl({ ...day, visit: 'fox' }));
    await visitorArrives(page);
    await expectAtRest(page, first);
    const arrived = await look(page);
    const stayMs = first.species.stayMs[0];
    for (let t = LOOK_EVERY_MS; t < stayMs; t += LOOK_EVERY_MS) {
      await page.clock.runFor(LOOK_EVERY_MS);
      expect(await look(page), `the fox ${t} ms into its visit`).toEqual(arrived);
    }
    await page.clock.runFor(LOOK_EVERY_MS + 100);
    await expect(piece(page), 'the fox has gone').toHaveCount(0);
  });
});
