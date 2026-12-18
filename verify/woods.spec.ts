import { expect, test, type Page } from '@playwright/test';
import { paintBackWood, paintFrontWood, woods } from '../art/pixel/ground.mjs';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { WORLD } from '../src/garden';
import { backdrop, bleed } from '../src/renderers/pixel/art.generated.ts';
import { sprites } from '../src/renderers/pixel/woods.generated.ts';
import { open } from './page.ts';

// Each layer of the woods is shown alone over a flat colour, and compared with what the art paints. The browser blends
// a part-transparent pixel in its own rounding, so where one lies on top the page may differ by this many steps.
const FLAT = [0xff, 0x00, 0xff];
const BLEND_STEPS = 2;
// A check that compares fewer of the art's opaque pixels than this has lost the woods.
const OPAQUE_AT_LEAST = 100_000;

type Picture = { w: number; h: number; d: Uint8Array };
type Spec = { w: number; h: number; clips: { idle: { draw: (i: number) => Picture } } };
type Stamp = { spec: Spec; x: number; y: number; flip: boolean };
const LAYERS = {
  back: { paint: paintBackWood as () => Picture, stamps: () => woods().back as Stamp[] },
  front: { paint: paintFrontWood as () => Picture, stamps: () => woods().front as Stamp[] },
};

async function alone(page: Page, ...layers: (keyof typeof LAYERS)[]) {
  await openAlone(page, ...layers);
  return decodePNG(await page.screenshot()) as Picture;
}

// The style goes into the page as served, so it applies with JS off too.
async function openAlone(page: Page, ...layers: (keyof typeof LAYERS)[]) {
  const flat = `rgb(${FLAT.join(' ')})`;
  const style = `<style>.pixel-garden > :not(${layers.map((l) => `.${l}-wood`).join(', ')}) { display: none !important } .pixel-garden { background: ${flat} !important; box-shadow: 0 0 0 4000px ${flat} !important } .hud { visibility: hidden !important }</style>`;
  const home = (url: URL) => url.pathname === '/';
  await page.route(home, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('</head>', `${style}</head>`) });
  });
  await open(page, { time: 'day', weather: 'clear' });
  await page.unroute(home);
  // With JS off nothing reads the layout before `load`, so the page can load before it asks for the woods' pictures.
  await page.evaluate((urls) => Promise.all(urls.map((url) => Object.assign(new Image(), { src: url }).decode())), sprites.map((s) => s.url));
}

// On a page that `openAlone` opened with both layers, hides every layer but this one.
async function only(page: Page, layer: keyof typeof LAYERS) {
  const others = Object.keys(LAYERS).filter((l) => l !== layer);
  await page.evaluate((css) => {
    const style = document.getElementById('only') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'only' }));
    style.textContent = css;
  }, `.pixel-garden > :is(${others.map((l) => `.${l}-wood`).join(', ')}) { display: none !important }`);
  return decodePNG(await page.screenshot()) as Picture;
}

// The pixels of the box where the stamp on top is part-transparent there, so its colour is blended over what is under it.
function blendedOnTop(stamps: Stamp[], { w, h }: Picture) {
  const blended = new Uint8Array(w * h);
  const frames = new Map<Spec, Picture>();
  for (const { spec, x: X, y: Y, flip } of stamps) {
    const f = frames.get(spec) ?? frames.set(spec, spec.clips.idle.draw(0)).get(spec)!;
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const [a, px, py] = [f.d[(y * f.w + x) * 4 + 3]!, X + (flip ? f.w - 1 - x : x), Y + y];
        if (a && px >= 0 && py >= 0 && px < w && py < h) blended[py * w + px] = a < 255 ? 1 : 0;
      }
  }
  return blended;
}

// Sizes on either side of the edges of the CSS ranges that leave the tile out.
const HIDDEN_SIZES = [[390, 844], [3520, 1850], [3200, 1884], [3840, 2160]] as const;
const SHOWN_SIZES = [[3521, 1850], [3520, 1851], [3199, 1884], [3200, 1883]] as const;
const TILE = backdrop.woodTrees.split('?')[0]!;

async function openAt(page: Page, [width, height]: readonly [number, number]) {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await page.setViewportSize({ width, height });
  await open(page, { time: 'day', weather: 'clear' });
  return asked;
}

test("a window that opens past the woods' box downloads the repeating tile of trees", async ({ page }) => {
  expect(await openAt(page, SHOWN_SIZES[0]), `requests at ${SHOWN_SIZES[0].join('×')}`).toContain(TILE);
});

test("the repeating tile of trees is displayed, and downloaded, only in a window that shows past the woods' box", async ({ page }) => {
  const asked = await openAt(page, HIDDEN_SIZES[0]);
  const look = async ([width, height]: readonly [number, number]) => {
    await page.setViewportSize({ width, height });
    const at = () =>
      page.evaluate(
        ({ worldW }) => ({
          size: `${innerWidth}×${innerHeight}`,
          scale: document.querySelector('[data-garden]')!.getBoundingClientRect().width / worldW,
          displayed: getComputedStyle(document.querySelector('.pixel-garden .wood-trees')!).display !== 'none',
        }),
        { worldW: WORLD.w },
      );
    await expect.poll(async () => (await at()).size, 'the window takes its new size').toBe(`${width}×${height}`);
    const { scale, displayed } = await at();
    const past = width > (WORLD.w + 2 * bleed.x) * scale || height > (WORLD.h + 2 * bleed.y) * scale;
    expect(displayed, `the tile is displayed at ${width}×${height}, scale ${scale}`).toBe(past);
    return past;
  };
  for (const size of HIDDEN_SIZES) expect(await look(size), `${size.join('×')} shows past the box`).toBe(false);
  expect(asked, 'requests before any window shows past the box').not.toContain(TILE);
  const downloaded = page.waitForRequest((r) => new URL(r.url()).pathname === TILE);
  expect(await look(SHOWN_SIZES[0]), `${SHOWN_SIZES[0].join('×')} shows past the box`).toBe(true);
  await downloaded;
  for (const size of SHOWN_SIZES.slice(1)) expect(await look(size), `${size.join('×')} shows past the box`).toBe(true);
});

test.describe('in a window taller than the box', () => {
  test.use({ viewport: { width: 820, height: 1950 } });

  test('the back wood and the front wood are each cut at the edge of their box', async ({ page }) => {
    await openAlone(page, 'back', 'front');
    const garden = (await page.locator('[data-garden]').boundingBox())!;
    const scale = garden.width / WORLD.w;
    const [top, bottom] = [garden.y - bleed.y * scale, garden.y + garden.height + bleed.y * scale];
    for (const layer of ['back', 'front'] as const) {
      const shot = await only(page, layer);
      expect([top > 10, shot.h - bottom > 10], 'the window shows past both edges').toEqual([true, true]);
      const trees = (from: number, to: number) => {
        let n = 0;
        for (let y = from; y < to; y++) for (let x = 0; x < shot.w; x++) if (FLAT.some((c, k) => shot.d[(y * shot.w + x) * 4 + k] !== c)) n++;
        return n;
      };
      expect.soft(trees(0, Math.floor(top)) + trees(Math.ceil(bottom), shot.h), `pixels of the ${layer} wood's trees past the box`).toBe(0);
      const inside = layer === 'back' ? trees(Math.ceil(top), Math.ceil(top) + 10) : trees(Math.floor(bottom) - 10, Math.floor(bottom));
      expect.soft(inside, `pixels of the ${layer} wood's trees just inside the edge`).toBeGreaterThan(shot.w);
    }
  });
});

test('the woods are as sharp after the window grows as on a fresh load', async ({ page }) => {
  const large = { width: 3840, height: 2160 };
  await alone(page, 'back', 'front');
  await page.setViewportSize(large);
  await expect.poll(async () => (await page.locator('[data-garden]').boundingBox())!.width, 'the scene doubles').toBe(WORLD.w * 2);
  const grown = decodePNG(await page.screenshot()) as Picture;
  const fresh = await alone(page, 'back', 'front');
  let differ = 0;
  for (let i = 0; i < fresh.d.length; i += 4) if ([0, 1, 2].some((k) => fresh.d[i + k] !== grown.d[i + k])) differ++;
  expect(differ, 'pixels that differ from a fresh load').toBe(0);
});

for (const js of [true, false]) {
  test.describe(js ? 'with JS' : 'with JS off', () => {
    test.use({ javaScriptEnabled: js });

    test('at 1920×1080 the back wood and the front wood show every tree where the art paints it', async ({ page }) => {
      await openAlone(page, 'back', 'front');
      const box = (await page.locator('[data-garden]').boundingBox())!;
      expect([box.width, Number.isInteger(box.x), Number.isInteger(box.y)], 'the scene is at full scale, on whole pixels').toEqual([WORLD.w, true, true]);
      for (const layer of ['back', 'front'] as const) {
        const art = LAYERS[layer].paint();
        const blended = blendedOnTop(LAYERS[layer].stamps(), art);
        const shot = await only(page, layer);
        const wrong: string[] = [];
        let [opaque, part] = [0, 0];
        for (let y = 0; y < shot.h; y++)
          for (let x = 0; x < shot.w; x++) {
            const [gx, gy] = [x - box.x + bleed.x, y - box.y + bleed.y];
            if (gx < 0 || gy < 0 || gx >= art.w || gy >= art.h) continue;
            const [o, i] = [gy * art.w + gx, (y * shot.w + x) * 4];
            const a = art.d[o * 4 + 3]! / 255;
            const want = FLAT.map((c, k) => art.d[o * 4 + k]! * a + c * (1 - a));
            const steps = blended[o] ? BLEND_STEPS : 0;
            blended[o] ? part++ : a && opaque++;
            if (want.some((c, k) => Math.abs(shot.d[i + k]! - Math.round(c)) > steps)) wrong.push(`(${x}, ${y}) is ${[...shot.d.subarray(i, i + 3)]}, not ${want.map(Math.round)}`);
          }
        expect.soft(opaque, `opaque pixels of the ${layer} wood in the window`).toBeGreaterThan(OPAQUE_AT_LEAST);
        expect.soft(part, `part-transparent pixels on top in the ${layer} wood`).toBeGreaterThan(0);
        expect.soft(wrong.slice(0, 20), `${wrong.length} pixels of the window are not what the art paints in the ${layer} wood`).toEqual([]);
      }
    });
  });
}
