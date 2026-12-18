import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { decodePicture, decodePNG } from '../scripts/pixel/lib.mjs';
import { scene, toGrid, WORLD } from '../src/garden';
import { bleed } from '../src/renderers/pixel/art.generated.ts';
import { ground } from '../src/renderers/pixel/ground.generated.ts';
import { open } from './page.ts';

// The wood floor is painted one flat colour and then another, with everything but the floor and the ground hidden.
// A pixel of the camp that changes between the two shows the floor through a hole in the lawn.
const FLATS = ['rgb(255, 0, 255)', 'rgb(0, 255, 0)'];
// A check that compares less of the window than this has lost the camp.
const CAMP_AT_LEAST = 0.2;
// `ratio` is the device's pixels to a CSS px. At 1.25 and at 3 an art pixel is not a whole number of device pixels, on
// a laptop and on a phone, so the lawn's cut edges fall between pixels.
const CASES = [
  { width: 1920, height: 1080, ratio: 1, js: false },
  { width: 1920, height: 1080, ratio: 1.25, js: true },
  { width: 390, height: 844, ratio: 3, js: true },
];

// The style goes into the page as served, so it applies with JS off too. `alone` also hides the label the page lays
// over the scene.
async function withFloor(page: Page, colour: string, weather = 'clear', alone = false) {
  const over = alone ? '.hud { visibility: hidden !important }' : '';
  const style = `<style>.pixel-garden > :not(.wood, .ground) { display: none !important } .pixel-garden .wood { background: ${colour} !important } ${over}</style>`;
  const home = (url: URL) => url.pathname === '/';
  await page.route(home, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('</head>', `${style}</head>`) });
  });
  await open(page, { time: 'day', weather });
  await page.unroute(home);
  return decodePNG(await page.screenshot());
}

// A later rule of the same weight wins. page.evaluate runs with JS off too.
async function repaintFloor(page: Page, colour: string) {
  await page.evaluate((css) => document.head.append(Object.assign(document.createElement('style'), { textContent: css })), `.pixel-garden .wood { background: ${colour} !important }`);
  const floor = await page.locator('.pixel-garden .wood').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(floor, 'the wood floor after the repaint').toBe(colour);
  return decodePNG(await page.screenshot());
}

type Shot = ReturnType<typeof decodePNG>;

async function expectNoHoles(page: Page, a: Shot, b: Shot, ratio: number) {
  const css = (await page.locator('[data-garden]').boundingBox())!;
  // The screenshot is in device pixels.
  const box = { x: css.x * ratio, y: css.y * ratio, width: css.width * ratio };
  const k = box.width / WORLD.w;
  const holes: string[] = [];
  let compared = 0;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
      const { u, v } = toGrid({ x: (x + 0.5 - box.x) / k, y: (y + 0.5 - box.y) / k });
      if (u < 0 || v < 0 || u > scene.world.size || v > scene.world.size) continue;
      compared++;
      const i = (y * a.w + x) * 4;
      if (a.d[i] !== b.d[i] || a.d[i + 1] !== b.d[i + 1] || a.d[i + 2] !== b.d[i + 2]) holes.push(`(${x}, ${y}) at tile (${u.toFixed(1)}, ${v.toFixed(1)})`);
    }
  expect(compared, 'screen pixels of the camp compared').toBeGreaterThan(a.w * a.h * CAMP_AT_LEAST);
  expect(holes.slice(0, 20), `${holes.length} pixels of the camp show the wood floor`).toEqual([]);
}

// The ground's box is the world box and `bleed` round it.
const BOX = { w: WORLD.w + 2 * bleed.x, h: WORLD.h + 2 * bleed.y };
const shipped = async (url: string) => decodePicture(readFileSync(new URL(`../public${url.split('?')[0]}`, import.meta.url)));

// Which pixels of the box have their centre inside a clip polygon, by its even-odd rule. The polygon joins its loops
// through `0 0`, which carries no unit.
function inside(clip: string) {
  const at = [...clip.matchAll(/(-?[\d.]+)(?:px)? (-?[\d.]+)(?:px)?/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  const mask = new Uint8Array(BOX.w * BOX.h);
  for (let y = 0; y < BOX.h; y++) {
    const cuts: number[] = [];
    for (const [n, [x1, y1]] of at.entries()) {
      const [x2, y2] = at[(n + 1) % at.length]!;
      if (y1 <= y + 0.5 !== y2 <= y + 0.5) cuts.push(x1 + ((y + 0.5 - y1) * (x2 - x1)) / (y2 - y1));
    }
    cuts.sort((a, b) => a - b);
    for (let n = 0; n + 1 < cuts.length; n += 2) mask.fill(1, y * BOX.w + Math.max(0, Math.ceil(cuts[n]! - 0.5)), y * BOX.w + Math.min(BOX.w, Math.ceil(cuts[n + 1]! - 0.5)));
  }
  return mask;
}

// What the ground shown in one weather looks like on its box, its layers drawn in order from their pictures: per pixel
// of the box, 0 where nothing lies, 1 where the top picture's pixel is solid, with its colour in `rgb`, and 2 where the
// colour depends on what is under it: a see-through pixel, or one a clip's edge runs beside, which the page blends.
async function drawn(snow: boolean) {
  const [kind, rgb] = [new Uint8Array(BOX.w * BOX.h), new Uint8Array(BOX.w * BOX.h * 3)];
  for (const layer of ground) {
    if ((layer.when === 'snow') !== snow) continue;
    if (layer.kind === 'repeat') {
      // background-image lists the top picture first.
      const [mask, pictures] = [inside(layer.clip), await Promise.all(layer.urls.map(shipped))];
      for (let y = 0; y < BOX.h; y++)
        for (let x = 0; x < BOX.w; x++) {
          const o = y * BOX.w + x;
          const edge = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => x + dx >= 0 && y + dy >= 0 && x + dx < BOX.w && y + dy < BOX.h && mask[o + dy * BOX.w + dx] !== mask[o]));
          if (edge) kind[o] = 2;
          if (edge || !mask[o]) continue;
          const top = pictures.map((p) => (p.w * (y % p.h) + (x % p.w)) * 4).findIndex((i, n) => pictures[n]!.d[i + 3]);
          if (top < 0) continue;
          const [p, i] = [pictures[top]!, (pictures[top]!.w * (y % pictures[top]!.h) + (x % pictures[top]!.w)) * 4];
          kind[o] = p.d[i + 3] === 255 ? 1 : 2;
          rgb.set(p.d.subarray(i, i + 3), o * 3);
        }
      continue;
    }
    for (const sheet of layer.sheets) {
      const img = await shipped(sheet.url);
      for (const p of sheet.pieces)
        for (let y = 0; y < p.h; y++)
          for (let x = 0; x < p.w; x++) {
            const [i, o] = [((p.sy + y) * img.w + p.sx + x) * 4, (p.y + y) * BOX.w + p.x + x];
            if (!img.d[i + 3] || p.x + x < 0 || p.y + y < 0 || p.x + x >= BOX.w || p.y + y >= BOX.h) continue;
            kind[o] = img.d[i + 3] === 255 ? 1 : 2;
            rgb.set(img.d.subarray(i, i + 3), o * 3);
          }
    }
  }
  return { kind, rgb };
}

// Every repeat layer and every piece the manifest lists is in the page, so the styles read below are the whole ground's.
const DRAWN = ground.reduce((n, l) => n + (l.kind === 'repeat' ? 1 : l.sheets.reduce((m, s) => m + s.pieces.length, 0)), 0);
// The clouds, fog and lamps repaint the whole window every frame, the ground with them. That stays cheap only while the
// ground is plain pictures over plain pictures: a mask or a blend on any of its parts makes every frame dear. A
// property that gives the ground a layer of its own would make it blur at fractional pixel ratios.
const PLAIN = {
  maskImage: 'none',
  mixBlendMode: 'normal',
  filter: 'none',
  backdropFilter: 'none',
  opacity: '1',
  transform: 'none',
  translate: 'none',
  scale: 'none',
  rotate: 'none',
  isolation: 'auto',
  contain: 'none',
  willChange: 'auto',
};

for (const weather of ['clear', 'snow']) {
  const snow = weather === 'snow';
  const holes = snow ? '' : ', and at 1 device pixel to a px the lawn covers the whole camp, with no hole down to the wood floor';
  test(`in ${weather} weather every picture of the ground shows where the art puts it, no part of the ground is masked, blended or put on a layer of its own${holes}`, async ({ page }) => {
    const [shot, want] = [await withFloor(page, FLATS[0]!, weather, true), await drawn(snow)];
    const box = (await page.locator('[data-garden]').boundingBox())!;
    expect([box.width, Number.isInteger(box.x), Number.isInteger(box.y)], 'the scene is at full scale, on whole pixels').toEqual([WORLD.w, true, true]);
    const flat = [0xff, 0x00, 0xff];
    const wrong: string[] = [];
    let [solid, bare] = [0, 0];
    for (let y = 0; y < shot.h; y++)
      for (let x = 0; x < shot.w; x++) {
        const [gx, gy] = [x - box.x + bleed.x, y - box.y + bleed.y];
        if (gx < 0 || gy < 0 || gx >= BOX.w || gy >= BOX.h) continue;
        const [k, i, o] = [want.kind[gy * BOX.w + gx], (y * shot.w + x) * 4, (gy * BOX.w + gx) * 3];
        const { u, v } = toGrid({ x: x + 0.5 - box.x, y: y + 0.5 - box.y });
        // In snow the lawn is the wood floor's own snow, so where no piece lies the camp shows the floor.
        const inCamp = u >= 0 && v >= 0 && u <= scene.world.size && v <= scene.world.size;
        const expected = k === 1 ? [want.rgb[o], want.rgb[o + 1], want.rgb[o + 2]] : k === 0 && snow && inCamp ? flat : null;
        if (!expected) continue;
        k === 1 ? solid++ : bare++;
        if (shot.d[i] !== expected[0] || shot.d[i + 1] !== expected[1] || shot.d[i + 2] !== expected[2]) wrong.push(`(${x}, ${y}) is ${[...shot.d.subarray(i, i + 3)]}, not ${expected}`);
      }
    expect(solid, 'solid pixels of the ground in the window').toBeGreaterThan(0);
    if (snow) expect(bare, 'pixels of the camp no piece covers').toBeGreaterThan(0);
    expect.soft(wrong.slice(0, 20), `${wrong.length} of ${solid + bare} pixels are not what the ground's pictures draw`).toEqual([]);

    const found = await page.evaluate((plain) => {
      const parts = [...document.querySelectorAll('.pixel-garden .ground, .pixel-garden .ground *')];
      const off = parts.flatMap((el) => {
        const style = getComputedStyle(el) as unknown as Record<string, string>;
        return Object.entries(plain)
          .filter(([k, v]) => style[k] !== v)
          .map(([k]) => `${el.tagName.toLowerCase()}${el.className ? '.' + el.className : ''} ${k}: ${style[k]}`);
      });
      return { drawn: document.querySelectorAll('.pixel-garden .ground :is(.repeat, i)').length, off: [...new Set(off)] };
    }, PLAIN);
    expect.soft(found.drawn, 'repeat layers and pieces of the ground in the page').toBe(DRAWN);
    expect.soft(found.off, 'parts of the ground that are not plain pictures').toEqual([]);

    if (!snow) await expectNoHoles(page, shot, await repaintFloor(page, FLATS[1]!), 1);
  });
}

for (const { js, ratio, ...size } of CASES) {
  test.describe(`${js ? 'with JS' : 'with JS off'}, ${ratio} device pixels to a px`, () => {
    test.use({ javaScriptEnabled: js, viewport: size, deviceScaleFactor: ratio });

    test(`at ${size.width}×${size.height} the lawn covers the whole camp, with no hole down to the wood floor`, async ({ page }) => {
      const [a, b] = [await withFloor(page, FLATS[0]!), await repaintFloor(page, FLATS[1]!)];
      await expectNoHoles(page, a, b, ratio);
    });
  });
}
