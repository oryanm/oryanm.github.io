import { expect, test, type Page } from '@playwright/test';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { scene, toGrid, WORLD } from '../src/garden';
import { ground } from '../src/renderers/pixel/ground.generated.ts';
import { open } from './page.ts';

// The wood floor is painted one flat colour and then another, with everything but the floor and the ground hidden.
// A pixel of the camp that changes between the two shows the floor through a hole in the lawn.
const FLATS = ['#ff00ff', '#00ff00'];
// The camp fills about 28% of a 1920×1080 window and 34% of a 390×844 one. A check that compares less has lost it.
const CAMP_AT_LEAST = 0.2;
// `ratio` is the device's pixels to a CSS px. At 1.25 and at 3 an art pixel is not a whole number of device pixels, on
// a laptop and on a phone, so the lawn's cut edges fall between pixels.
const CASES = [
  { width: 1920, height: 1080, ratio: 1, js: true },
  { width: 390, height: 844, ratio: 1, js: true },
  { width: 1920, height: 1080, ratio: 1, js: false },
  { width: 1920, height: 1080, ratio: 1.25, js: true },
  { width: 390, height: 844, ratio: 3, js: true },
];

// The style goes into the page as served, so it applies with JS off too.
async function withFloor(page: Page, colour: string) {
  const style = `<style>.pixel-garden > :not(.wood, .ground) { display: none !important } .pixel-garden .wood { background: ${colour} !important }</style>`;
  const home = (url: URL) => url.pathname === '/';
  await page.route(home, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('</head>', `${style}</head>`) });
  });
  await open(page, { time: 'day', weather: 'clear' });
  await page.unroute(home);
  return decodePNG(await page.screenshot());
}

// The clouds, fog and lamps repaint the whole window every frame, the ground with them. That stays cheap only while the
// ground is plain pictures over plain pictures: a mask or a blend on any of its parts makes every frame dear. A
// property that gives the ground a layer of its own would make it blur at fractional pixel ratios.
// Every repeat layer and every piece the manifest lists is in the page, so the styles read below are the whole ground's.
const DRAWN = ground.reduce((n, l) => n + (l.kind === 'repeat' ? 1 : l.sheets.reduce((m, s) => m + s.pieces.length, 0)), 0);
const DEAR = {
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
  test(`in ${weather} weather no part of the ground is masked, blended or put on a layer of its own`, async ({ page }) => {
    await open(page, { time: 'day', weather });
    const found = await page.evaluate((plain) => {
      const parts = [...document.querySelectorAll('.pixel-garden .ground, .pixel-garden .ground *')];
      const off = parts.flatMap((el) => {
        const style = getComputedStyle(el) as unknown as Record<string, string>;
        return Object.entries(plain)
          .filter(([k, v]) => style[k] !== v)
          .map(([k]) => `${el.tagName.toLowerCase()}${el.className ? '.' + el.className : ''} ${k}: ${style[k]}`);
      });
      return { drawn: document.querySelectorAll('.pixel-garden .ground :is(.repeat, i)').length, off: [...new Set(off)] };
    }, DEAR);
    expect(found.drawn, 'repeat layers and pieces of the ground in the page').toBe(DRAWN);
    expect(found.off).toEqual([]);
  });
}

for (const { js, ratio, ...size } of CASES) {
  test.describe(`${js ? 'with JS' : 'with JS off'}, ${ratio} device pixels to a px`, () => {
    test.use({ javaScriptEnabled: js, viewport: size, deviceScaleFactor: ratio });

    test(`at ${size.width}×${size.height} the lawn covers the whole camp, with no hole down to the wood floor`, async ({ page }) => {
      const [a, b] = [await withFloor(page, FLATS[0]!), await withFloor(page, FLATS[1]!)];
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
      expect(compared, 'screen pixels of the camp compared').toBeGreaterThan(size.width * size.height * ratio * ratio * CAMP_AT_LEAST);
      expect(holes.slice(0, 20), `${holes.length} pixels of the camp show the wood floor`).toEqual([]);
    });
  });
}
