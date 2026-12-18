import { expect, test, type Page } from '@playwright/test';
import { hauntOf, planVisit, restSpot, scene, toGrid, toScreen, wildlife, WORLD, type SpriteArt } from '../src/garden';
import { extras } from '../src/renderers/pixel/art.generated';
import { footprints } from '../src/renderers/pixel/thicket';
import { visitorBox } from '../src/renderers/pixel/visitor';
import { gardenUrl, settled, stopClock, visitorArrives } from './page.ts';

const day = { time: 'day', weather: 'clear' };
// The seated fox draws 722 pixels, its shadow included. Each seed's fox rests in a different kind of place.
const IN_THE_OPEN = 33; // in a gap in the back wood behind the right wall, with next to nothing nearer: nearly all of it shows
const BEHIND_THE_WALL = 21; // past the far end of the right wall, among the live trees
const IN_THE_FRONT_WOOD = 125; // deep in the front wood, over a tree behind it and under nearer ones: more than half of it shows
const UNDER_THE_CANOPY = 36; // deep in the front wood, where the nearer trees hide all of it
// The grazing deer draws about 2,200 pixels, its shadow included.
const GRAZES_IN_THE_OPEN = 21; // right of the camp, among the trunks past the links door, facing +u: most of it shows
const GRAZES_BEHIND_THE_WALL = 19; // left of the camp, behind the left wall: its back and antlers show over the roof
const SEEN_AT_LEAST: Readonly<Record<string, number>> = {
  [`fox:${IN_THE_OPEN}`]: 500,
  [`fox:${IN_THE_FRONT_WOOD}`]: 300,
  // The deer faces +u here, drawn mirrored, and shows about 1,670. Its mirror image reaches past its frame on the side
  // of its antlers: cut at the frame's edge, it loses their tips and shows about 1,500.
  [`deer:${GRAZES_IN_THE_OPEN}`]: 1580,
  [`deer:${GRAZES_BEHIND_THE_WALL}`]: 800,
};
const HIDDEN_BELOW = 20;
// Watched this often, an animal that walks is caught in many places on its way.
const LOOK_EVERY_MS = 250;
// Tiles of meadow past each of the camp's two open edges, up to the first trees. No wall marks those edges, so an
// animal there looks as if it were in the camp.
const MEADOW = 2;
// Before the fox kept out of the meadow, each of these seeds rested in it.
const ONCE_IN_THE_MEADOW = [40, 168, 371];

const sprites: Readonly<Record<string, SpriteArt>> = extras;
const speciesOf = (id: string) => wildlife.find((s) => s.id === id)!;
const fox = speciesOf('fox');
const deer = speciesOf('deer');

// A summoned visitor rests for the least time its species does, so its whole visit is known from its seed.
function known(seed: number, species = fox) {
  const haunt = hauntOf({ species, seed }, footprints);
  const { beats, durationMs, fadeMs } = planVisit(species, haunt, sprites[species.sprite]!.clips, { stayMs: species.stayMs[0], still: false });
  const mid = (clip: string) => {
    const b = beats.find((b) => b.clip === clip)!;
    return (b.start + b.end) / 2;
  };
  return { spot: toScreen(restSpot(species, haunt)), midSettle: mid(species.settle!), midRest: mid('idle'), durationMs, fadeMs };
}

// The visiting animal, whichever it is.
const piece = (page: Page) => page.locator('[data-visitor]');
const speciesShown = async (page: Page) => speciesOf((await piece(page).getAttribute('data-visitor'))!);
// The box that ?mark draws round the fox, by the label it shows.
const markOf = (page: Page, seed: number) => page.locator(`[data-label="fox:${seed}"]`);
const MARK_REACH = 6; // px past its box that the dashed line is drawn
const MARK_SEEN_AT_LEAST = 150; // of about 270 pixels of dashes

// Where the animal's foot is, in px of the world box.
async function footOf(page: Page) {
  const { pivot } = visitorBox(sprites[(await speciesShown(page)).sprite]!);
  const box = (await piece(page).boundingBox())!;
  const garden = (await page.locator('[data-garden]').boundingBox())!;
  const k = garden.width / WORLD.w;
  return { x: (box.x - garden.x) / k + pivot.x, y: (box.y - garden.y) / k + pivot.y };
}

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// The clips with a frame that has every opaque pixel the animal shows. Two clips share the frame where one leads into
// the other.
const clipsShown = async (page: Page) => {
  const art = sprites[(await speciesShown(page)).sprite]!;
  const { pivot, left } = visitorBox(art);
  return piece(page)
    .locator('canvas')
    .evaluate(
      async (canvas: HTMLCanvasElement, { clips, frameW, left, pivot, enough }) => {
        const { width: w, height: h } = canvas;
        const shown = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
        const opaque = Array.from({ length: w * h }, (_, i) => i * 4).filter((i) => shown[i + 3] === 255);
        if (opaque.length < enough) throw new Error(`only ${opaque.length} pixels of the animal show, too few to tell its clip by`);
        const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
        const matching: string[] = [];
        for (const [name, { url, frames }] of Object.entries(clips)) {
          const strip = await createImageBitmap(await (await fetch(url)).blob());
          const isShown = (frame: number, mirror: boolean) => {
            g.resetTransform();
            g.clearRect(0, 0, w, h);
            if (mirror) g.setTransform(-1, 0, 0, 1, 2 * pivot, 0);
            g.drawImage(strip, frame * frameW, 0, frameW, h, left, 0, frameW, h);
            const { data } = g.getImageData(0, 0, w, h);
            return opaque.every((i) => [0, 1, 2, 3].every((c) => Math.abs(data[i + c]! - shown[i + c]!) <= 2));
          };
          if (Array.from({ length: frames }, (_, f) => isShown(f, false) || isShown(f, true)).includes(true)) matching.push(name);
        }
        return matching;
      },
      { clips: art.clips, frameW: art.frame.w, left, pivot: pivot.x, enough: 50 },
    );
};

// How many pixels of the page `of` changes, the animal unless another is named: its box and `reach` px round it with it
// drawn, against the same with it hidden.
async function pixelsSeen(page: Page, of = piece(page), reach = 0) {
  const box = (await of.boundingBox())!;
  const clip = { x: box.x - reach, y: box.y - reach, width: box.width + 2 * reach, height: box.height + 2 * reach };
  const shoot = async () => (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
  const shown = await shoot();
  await of.evaluate((el) => (el.style.visibility = 'hidden'));
  const hidden = await shoot();
  await of.evaluate((el) => (el.style.visibility = ''));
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

async function expectOnSpot(page: Page, spot: { x: number; y: number }) {
  const foot = await footOf(page);
  expect(apart(foot, spot), `the animal's foot (${foot.x}, ${foot.y}) is on its rest spot (${spot.x}, ${spot.y}), to a pixel`).toBeLessThanOrEqual(1);
}

const SETTLES = { fox: 'sits down', deer: 'lowers its head to the grass' } as const;
const RESTS = { fox: 'is seated', deer: 'grazes' } as const;

for (const [species, seed] of [
  [fox, IN_THE_OPEN],
  [fox, BEHIND_THE_WALL],
  [fox, IN_THE_FRONT_WOOD],
  [deer, GRAZES_IN_THE_OPEN],
  [deer, GRAZES_BEHIND_THE_WALL],
] as const) {
  const { id, label } = species;
  const settles = SETTLES[id as keyof typeof SETTLES];
  const rests = RESTS[id as keyof typeof RESTS];
  test(`with ?visit=${id}:${seed} the ${label} walks in, ${settles}, ${rests} at the rest spot and is then gone`, async ({ page }) => {
    const { spot, midSettle, midRest, durationMs, fadeMs } = known(seed, species);
    await stopClock(page);
    await page.goto(gardenUrl({ ...day, visit: `${id}:${seed}` }));
    await visitorArrives(page);
    await expect(piece(page), `the ${label} comes`).toHaveAttribute('data-visitor', id);
    await page.clock.runFor(fadeMs);
    expect(await clipsShown(page), `the ${label} walks in`).toContain('walk');
    expect(apart(await footOf(page), spot), 'it starts well away from where it will rest').toBeGreaterThan(sprites[species.sprite]!.frame.w / 2);

    await page.clock.runFor(midSettle - fadeMs);
    expect(await clipsShown(page), `the ${label} ${settles}`).toContain(species.settle);

    await page.clock.runFor(midRest - midSettle);
    await expectOnSpot(page, spot);
    expect(await clipsShown(page), `the ${label} ${rests}`).toContain('idle');
    const least = SEEN_AT_LEAST[`${id}:${seed}`];
    if (least) expect(await pixelsSeen(page), `pixels of the resting ${label} a visitor can see`).toBeGreaterThan(least);

    await page.clock.runFor(durationMs - midRest + 100);
    await expect(piece(page), `the ${label} has gone`).toHaveCount(0);
  });
}

test('trees nearer than the fox hide it', async ({ page }) => {
  const { spot, midRest } = known(UNDER_THE_CANOPY);
  await stopClock(page);
  await page.goto(gardenUrl({ ...day, visit: `fox:${UNDER_THE_CANOPY}` }));
  await visitorArrives(page);
  await page.clock.runFor(midRest);
  await expectOnSpot(page, spot);
  expect(await pixelsSeen(page), 'pixels of the fox that show over the trees').toBeLessThan(HIDDEN_BELOW);
});

test('with &mark a dashed box follows the fox and shows where the trees hide it, and without &mark there is none', async ({ page }) => {
  const seed = UNDER_THE_CANOPY;
  const { midRest, fadeMs } = known(seed);
  const mark = markOf(page, seed);
  await stopClock(page);
  await page.goto(gardenUrl({ ...day, visit: `fox:${seed}`, mark: '1' }));
  await visitorArrives(page);
  for (const [ms, when] of [[fadeMs, 'on its way in'], [midRest - fadeMs, 'at rest']] as const) {
    await page.clock.runFor(ms);
    expect(await mark.boundingBox(), `the box is the fox's own ${when}`).toEqual(await piece(page).boundingBox());
  }
  expect(await pixelsSeen(page), 'pixels of the fox that show over the trees').toBeLessThan(HIDDEN_BELOW);
  expect(await pixelsSeen(page, mark, MARK_REACH), 'pixels of the dashed box a visitor can see').toBeGreaterThan(MARK_SEEN_AT_LEAST);

  await page.goto(gardenUrl({ ...day, visit: `fox:${seed}` }));
  await visitorArrives(page);
  await expect(mark, 'no box without &mark').toHaveCount(0);
});

for (const [species, seeds] of [
  [fox, [0, 1, 2, 3, 4, 5, ...ONCE_IN_THE_MEADOW]],
  [deer, [0, 1, 2, 3, 4, 5]],
] as const)
  test(`the ${species.label} never sets foot in the camp, nor in the meadow past its two open edges`, async ({ page }) => {
    await stopClock(page);
    for (const seed of seeds) {
      const { durationMs } = known(seed, species);
      await page.goto(gardenUrl({ ...day, visit: `${species.id}:${seed}` }));
      await visitorArrives(page);
      for (let t = 0; t < durationMs - LOOK_EVERY_MS; t += LOOK_EVERY_MS) {
        const { u, v } = toGrid(await footOf(page));
        expect(Math.min(u, v) > 0 && Math.max(u, v) < scene.world.size + MEADOW, `${species.id}:${seed} stands in the camp or its meadow at (${u.toFixed(2)}, ${v.toFixed(2)}), ${t} ms into its visit`).toBe(false);
        await page.clock.runFor(LOOK_EVERY_MS);
      }
    }
  });

test('with nothing asked for, an animal comes between one and three minutes after the page opens', async ({ page }) => {
  await stopClock(page);
  await page.goto(gardenUrl(day));
  await page.clock.fastForward(59_000);
  await expect(piece(page), 'no animal in the first minute').toHaveCount(0);
  await page.clock.fastForward(121_000);
  await visitorArrives(page);
  const arrived = await footOf(page);
  await page.clock.runFor(1000);
  expect(apart(await footOf(page), arrived), 'px the animal walks in its first second').toBeGreaterThan(10);
});

test('pressing v brings an animal, and pressing it again brings one on a path of its own in its place', async ({ page }) => {
  await stopClock(page);
  await page.goto(gardenUrl(day));
  await page.clock.runFor(1000);
  await settled(page);
  await expect(piece(page), 'no animal comes by itself within a second').toHaveCount(0);
  for (const key of ['Shift+V', 'Control+v']) await page.keyboard.press(key);
  await page.clock.runFor(1000);
  await expect(piece(page), 'v with a modifier brings nothing').toHaveCount(0);

  const rests = [];
  for (let press = 0; press < 2; press++) {
    await page.keyboard.press('v');
    await visitorArrives(page);
    const { spot, midRest } = known(Number(await piece(page).getAttribute('data-visitor-seed')), await speciesShown(page));
    await page.clock.runFor(midRest);
    await expect(piece(page), 'one animal at a time').toHaveCount(1);
    await expectOnSpot(page, spot);
    rests.push(await footOf(page));
  }
  expect(rests[1], 'the second animal rests somewhere else').not.toEqual(rests[0]);
});

test.describe('under reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const [species, seed] of [
    [fox, IN_THE_OPEN],
    [deer, GRAZES_IN_THE_OPEN],
  ] as const)
    test(`the ${species.label} is at its rest spot from the first frame it shows, and never moves`, async ({ page }) => {
      await stopClock(page);
      await page.goto(gardenUrl({ ...day, visit: `${species.id}:${seed}` }));
      await visitorArrives(page);
      await expectOnSpot(page, known(seed, species).spot);
      expect(await clipsShown(page), `the ${species.label} rests`).toContain('idle');
      const picture = () => piece(page).locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
      const arrived = { foot: await footOf(page), picture: await picture() };
      for (let t = LOOK_EVERY_MS; t < species.stayMs[0]; t += LOOK_EVERY_MS) {
        await page.clock.runFor(LOOK_EVERY_MS);
        expect({ foot: await footOf(page), picture: await picture() }, `the ${species.label} ${t} ms into its visit`).toEqual(arrived);
      }
      await page.clock.runFor(LOOK_EVERY_MS + 100);
      await expect(piece(page), `the ${species.label} has gone`).toHaveCount(0);
    });
});
