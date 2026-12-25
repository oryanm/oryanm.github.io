import { expect, test, type Page } from '@playwright/test';
import { hauntOf, planVisit, poseAt, restSpot, toScreen, visitAt, wildlife, WORLD, type SpriteArt } from '../src/garden';
import { extras } from '../src/renderers/pixel/art.generated';
import { footprints } from '../src/renderers/pixel/thicket';
import { visitorBox } from '../src/renderers/pixel/visitor';
import { gardenUrl, settled, stopClock, visitorArrives } from './page.ts';

const day = { time: 'day', weather: 'clear' };
const LOW_END_OF_RIGHT_WALL = 143; // a species that comes here rests right of the camp, behind the low end of the right wall, facing +v

// How a visitor sees each species rest, and the seeds to watch it by. The first four rest
// at one seed facing +v and at one facing +u, drawn mirrored. The page mirrors every species the same way, so the others
// have one seed. `least` is how many of its pixels, its shadow included, must show there.
type Watched = Readonly<{
  // The clip between its walk and its rest, and what it shows. Absent for an animal that lands from its walk in the pose
  // its idle begins on.
  settles?: Readonly<{ clip: string; shows: string }>;
  rests: string;
  seeds: readonly Readonly<{ seed: number; least: number }>[];
}>;
const WATCHED: Readonly<Record<string, Watched>> = {
  // It draws 722 pixels in all.
  fox: {
    settles: { clip: 'sit', shows: 'sits down' },
    rests: 'is seated',
    seeds: [
      { seed: 33, least: 500 }, // in a gap in the back wood behind the right wall, with next to nothing nearer: nearly all of it shows
      { seed: 125, least: 300 }, // deep in the front wood, over a tree behind it and under nearer ones: more than half of it shows
    ],
  },
  // It draws about 2,200 pixels in all.
  deer: {
    settles: { clip: 'lower', shows: 'lowers its head to the grass' },
    rests: 'grazes',
    seeds: [
      // Right of the camp, among the trunks past the links door, facing +u, drawn mirrored: about 1,670 show. Its mirror
      // image reaches past its frame on the side of its antlers: cut at the frame's edge, it loses their tips and shows
      // about 1,500.
      { seed: 21, least: 1580 },
      { seed: 19, least: 800 }, // left of the camp, behind the left wall: its back and antlers show over the roof
    ],
  },
  // It draws about 750 pixels in all.
  bunny: {
    rests: 'lands seated',
    seeds: [
      { seed: 41, least: 600 }, // right of the camp, by a boulder, facing +v behind a thin trunk: about 660 show
      { seed: 21, least: 700 }, // right of the camp, past the links door, facing +u, drawn mirrored: all of it shows
    ],
  },
  // It draws about 1,190 pixels in all.
  beaver: {
    settles: { clip: 'sit', shows: 'sits up with a twig' },
    rests: 'nibbles',
    seeds: [
      { seed: LOW_END_OF_RIGHT_WALL, least: 1150 }, // all of it shows
      { seed: 21, least: 880 }, // right of the camp, past the links door, facing +u, its tail behind a small spruce: about 950 show
    ],
  },
  // It draws about 2,000 pixels in all.
  boar: {
    settles: { clip: 'stand', shows: 'comes to a stand' },
    rests: 'roots in the grass',
    seeds: [{ seed: LOW_END_OF_RIGHT_WALL, least: 1630 }], // all but its snout and a forefoot shows
  },
  // It draws about 1,260 pixels in all.
  raccoon: {
    rests: 'sniffs about',
    seeds: [{ seed: LOW_END_OF_RIGHT_WALL, least: 1165 }], // nearly all of it shows
  },
  // It draws about 2,580 pixels in all.
  wolf: {
    settles: { clip: 'stand', shows: 'comes to a stand' },
    rests: 'looks round',
    seeds: [{ seed: LOW_END_OF_RIGHT_WALL, least: 2310 }], // nearly all of it shows
  },
  // It draws about 4,180 pixels in all.
  bear: {
    settles: { clip: 'stand', shows: 'comes to a stand' },
    rests: 'sniffs the grass and the air',
    seeds: [{ seed: LOW_END_OF_RIGHT_WALL, least: 3520 }], // all but a forefoot shows
  },
  // It draws about 800 pixels in all.
  squirrel: {
    settles: { clip: 'sit', shows: 'sits up with a cone' },
    rests: 'nibbles it',
    seeds: [{ seed: LOW_END_OF_RIGHT_WALL, least: 760 }], // all of it shows
  },
};
const UNDER_THE_CANOPY = 36; // the fox deep in the front wood, where the nearer trees hide all of it
const HIDDEN_BELOW = 20;
const LOOKS = 5;
const SHOWS_WITHIN_PAGE_MS = 5000; // the opening, a look at the clock, and the page's frames while the pictures load

const sprites: Readonly<Record<string, SpriteArt>> = extras;
const speciesOf = (id: string) => wildlife.find((s) => s.id === id)!;
const fox = speciesOf('fox');

// A summoned visitor rests for the least time its species does, so its whole visit is known from its seed. One that comes
// by the clock rests for the `stayMs` that visitAt gives.
function known(seed: number, species = fox, stayMs = species.stayMs[0]) {
  const haunt = hauntOf({ species, seed }, footprints);
  const visit = planVisit(species, haunt, sprites[species.sprite]!.clips, { stayMs, still: false });
  const { beats, durationMs, fadeMs } = visit;
  const mid = (clip: string) => {
    const b = beats.find((b) => b.clip === clip)!;
    return (b.start + b.end) / 2;
  };
  // The middle of the first walk frame after the fade in, so a page frame early or late still draws that walk frame.
  const walkIn = beats.find((b) => b.clip === 'walk')!;
  const midWalk = walkIn.start + (Math.ceil((fadeMs - walkIn.start) / walkIn.frameMs) + 0.5) * walkIn.frameMs;
  const walkOut = beats.at(-1)!;
  const midWalkOut = walkOut.start + (Math.floor((walkOut.end - walkOut.start) / walkOut.frameMs / 2) + 0.5) * walkOut.frameMs;
  return {
    spot: toScreen(restSpot(species, haunt)),
    midWalk,
    walking: toScreen(poseAt(visit, midWalk)!.at),
    mirror: poseAt(visit, midWalk)!.mirror, // it rests facing the way it walked in
    midSettle: species.settle ? mid(species.settle) : undefined,
    midRest: mid('idle'),
    midWalkOut,
    walkingOut: toScreen(poseAt(visit, midWalkOut)!.at),
    durationMs,
    fadeMs,
  };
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

// The clips with a frame that, facing the way asked, has every opaque pixel the animal shows. Two clips share the frame
// where one leads into the other.
const clipsShown = async (page: Page, mirror: boolean) => {
  const art = sprites[(await speciesShown(page)).sprite]!;
  const { pivot, left } = visitorBox(art);
  return piece(page)
    .locator('canvas')
    .evaluate(
      async (canvas: HTMLCanvasElement, { clips, frameW, left, pivot, mirror, enough }) => {
        const { width: w, height: h } = canvas;
        const shown = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
        const opaque = Array.from({ length: w * h }, (_, i) => i * 4).filter((i) => shown[i + 3] === 255);
        if (opaque.length < enough) throw new Error(`only ${opaque.length} pixels of the animal show, too few to tell its clip by`);
        const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
        const matching: string[] = [];
        for (const [name, { url, frames }] of Object.entries(clips)) {
          const strip = await createImageBitmap(await (await fetch(url)).blob());
          const isShown = (frame: number) => {
            g.resetTransform();
            g.clearRect(0, 0, w, h);
            if (mirror) g.setTransform(-1, 0, 0, 1, 2 * pivot, 0);
            g.drawImage(strip, frame * frameW, 0, frameW, h, left, 0, frameW, h);
            const { data } = g.getImageData(0, 0, w, h);
            return opaque.every((i) => [0, 1, 2, 3].every((c) => Math.abs(data[i + c]! - shown[i + c]!) <= 2));
          };
          if (Array.from({ length: frames }, (_, f) => isShown(f)).includes(true)) matching.push(name);
        }
        return matching;
      },
      { clips: art.clips, frameW: art.frame.w, left, pivot: pivot.x, mirror, enough: 50 },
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

async function expectOnSpot(page: Page, spot: { x: number; y: number }, what = 'its rest spot') {
  const foot = await footOf(page);
  expect(apart(foot, spot), `the animal's foot (${foot.x}, ${foot.y}) is on ${what} (${spot.x}, ${spot.y}), to a pixel`).toBeLessThanOrEqual(1);
}

for (const { species, settles, rests, seed, least } of wildlife.flatMap((species) => {
  const { seeds, ...does } = WATCHED[species.id]!;
  return seeds.map((s) => ({ species, ...does, ...s }));
})) {
  const { id, label } = species;
  test(`with ?visit=${id}:${seed} the ${label} walks in, ${settles ? `${settles.shows}, ` : ''}${rests} at the rest spot and is then gone`, async ({ page }) => {
    const { spot, midWalk, walking, mirror, midSettle, midRest, durationMs } = known(seed, species);
    await stopClock(page);
    await page.goto(gardenUrl({ ...day, visit: `${id}:${seed}` }));
    await visitorArrives(page);
    await expect(piece(page), `the ${label} comes`).toHaveAttribute('data-visitor', id);
    await page.clock.runFor(midWalk);
    expect(await clipsShown(page, mirror), `the ${label} walks in`).toContain('walk');
    await expectOnSpot(page, walking, 'its path');
    expect(apart(await footOf(page), spot), 'it starts well away from where it will rest').toBeGreaterThan(sprites[species.sprite]!.frame.w / 2);

    const settledAt = midSettle ?? midWalk;
    if (settles || species.settle) {
      await page.clock.runFor(settledAt - midWalk);
      expect(await clipsShown(page, mirror), `the ${label} ${settles?.shows ?? 'has nothing between its walk and its rest'}`).toEqual([settles?.clip]);
    }

    await page.clock.runFor(midRest - settledAt);
    await expectOnSpot(page, spot);
    expect(await clipsShown(page, mirror), `the ${label} ${rests}`).toContain('idle');
    expect(await pixelsSeen(page), `pixels of the resting ${label} a visitor can see`).toBeGreaterThan(least);

    await page.clock.runFor(durationMs - midRest + 100);
    await expect(piece(page), `the ${label} has gone`).toHaveCount(0);
  });
}

test('trees nearer than the fox hide it, without &mark no box shows, and with &mark a dashed box follows it and shows where the trees hide it', async ({ page }) => {
  const seed = UNDER_THE_CANOPY;
  const { spot, midRest, fadeMs } = known(seed);
  const mark = markOf(page, seed);
  await stopClock(page);
  await page.goto(gardenUrl({ ...day, visit: `fox:${seed}` }));
  await visitorArrives(page);
  await expect(mark, 'no box without &mark').toHaveCount(0);
  await page.clock.runFor(midRest);
  await expectOnSpot(page, spot);
  expect(await pixelsSeen(page), 'pixels of the fox that show over the trees, without &mark').toBeLessThan(HIDDEN_BELOW);

  await page.goto(gardenUrl({ ...day, visit: `fox:${seed}`, mark: '1' }));
  await visitorArrives(page);
  for (const [ms, when] of [[fadeMs, 'on its way in'], [midRest - fadeMs, 'at rest']] as const) {
    await page.clock.runFor(ms);
    expect(await mark.boundingBox(), `the box is the fox's own ${when}`).toEqual(await piece(page).boundingBox());
  }
  expect(await pixelsSeen(page), 'pixels of the fox that show over the trees').toBeLessThan(HIDDEN_BELOW);
  expect(await pixelsSeen(page, mark, MARK_REACH), 'pixels of the dashed box a visitor can see').toBeGreaterThan(MARK_SEEN_AT_LEAST);
});

// The first visit that the clock brings from a fixed moment on.
const due = (() => {
  for (let t = Date.UTC(2026, 11, 11, 12); ; t += 1000) {
    const visit = visitAt(t);
    if (visit) return visit;
  }
})();

test('a page opened in the middle of a visit shows the animal at once, where it is by then, and it leaves on time', async ({ page }) => {
  const { spot, midRest, midWalkOut, walkingOut, durationMs } = known(due.seed, due.species, due.stayMs);
  const runTo = async (ms: number) => page.clock.runFor(due.startsAt + ms - (await page.evaluate(() => Date.now())));
  await stopClock(page, due.startsAt + midRest);
  await page.goto(gardenUrl({ ...day, visit: null }));
  await visitorArrives(page);
  await expect(piece(page)).toHaveAttribute('data-visitor', due.species.id);
  await expect(piece(page)).toHaveAttribute('data-visitor-seed', String(due.seed));
  expect(await page.evaluate(() => Date.now()), 'when it shows').toBeLessThan(due.startsAt + midRest + SHOWS_WITHIN_PAGE_MS);
  await expectOnSpot(page, spot);
  await runTo(midWalkOut);
  await expectOnSpot(page, walkingOut, 'its way out');
  await runTo(durationMs + 100);
  await expect(piece(page), 'it has gone').toHaveCount(0);
});

test('an animal comes to a page that is already open when the clock brings one, and not before', async ({ page }) => {
  await stopClock(page, due.startsAt - 10_000);
  await page.goto(gardenUrl({ ...day, visit: null }));
  await page.clock.runFor(9000);
  await settled(page);
  await expect(piece(page), 'no animal before its time').toHaveCount(0);
  await visitorArrives(page);
  const arrived = await footOf(page);
  await page.clock.runFor(1000);
  expect(apart(await footOf(page), arrived), 'px the animal walks in its first second').toBeGreaterThan(5);
});

test('with visit=none in the address, no animal comes while the clock has one', async ({ page }) => {
  await stopClock(page, due.startsAt + 1000);
  await page.goto(gardenUrl({ ...day, visit: 'none' }));
  await page.clock.runFor(1000);
  await settled(page);
  await page.clock.runFor(1000);
  await page.waitForLoadState('networkidle'); // an animal's pictures load in real time
  await page.clock.runFor(1000);
  await expect(piece(page)).toHaveCount(0);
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

  // The page holds every species still the same way, so a few stand for all.
  for (const species of ['fox', 'deer', 'bunny', 'beaver'].map(speciesOf)) {
    const { seed } = WATCHED[species.id]!.seeds[0]!;
    test(`the ${species.label} is at its rest spot from the first frame it shows, and never moves`, async ({ page }) => {
      const { spot, mirror } = known(seed, species);
      await stopClock(page);
      await page.goto(gardenUrl({ ...day, visit: `${species.id}:${seed}` }));
      await visitorArrives(page);
      await expectOnSpot(page, spot);
      expect(await clipsShown(page, mirror), `the ${species.label} rests`).toContain('idle');
      const picture = () => piece(page).locator('canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
      const arrived = { foot: await footOf(page), picture: await picture() };
      const { frames, frameMs } = sprites[species.sprite]!.clips.idle!;
      const lastFrame = Math.floor(species.stayMs[0] / frameMs) - 1;
      let t = 0;
      for (let look = 1; look <= LOOKS; look++) {
        const evenly = Math.round((look * lastFrame) / LOOKS);
        const offTheFirstFrame = evenly % frames === 0 ? evenly - 1 : evenly;
        const at = (offTheFirstFrame + 0.5) * frameMs;
        await page.clock.runFor(at - t);
        t = at;
        expect({ foot: await footOf(page), picture: await picture() }, `the ${species.label} ${t} ms into its visit`).toEqual(arrived);
      }
      await page.clock.runFor(species.stayMs[0] + 100 - t);
      await expect(piece(page), `the ${species.label} has gone`).toHaveCount(0);
    });
  }
});
