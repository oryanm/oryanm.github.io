import { expect, test, type Page } from '@playwright/test';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { scene, toGrid, WORLD } from '../src/garden';
import { open } from './page.ts';

// The wood floor is painted one flat colour and then another, with everything but the floor and the ground hidden.
// A pixel of the camp that changes between the two shows the floor through a hole in the lawn.
const FLATS = ['#ff00ff', '#00ff00'];
// The camp fills about 28% of a 1920×1080 window and 34% of a 390×844 one. A check that compares less has lost it.
const CAMP_AT_LEAST = 0.2;
const CASES = [
  { width: 1920, height: 1080, js: true },
  { width: 390, height: 844, js: true },
  { width: 1920, height: 1080, js: false },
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

for (const { js, ...size } of CASES) {
  test.describe(js ? 'with JS' : 'with JS off', () => {
    test.use({ javaScriptEnabled: js });

    test(`at ${size.width}×${size.height} the lawn covers the whole camp, with no hole down to the wood floor`, async ({ page }) => {
      await page.setViewportSize(size);
      const [a, b] = [await withFloor(page, FLATS[0]!), await withFloor(page, FLATS[1]!)];
      const box = (await page.locator('[data-garden]').boundingBox())!;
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
      expect(compared, 'screen pixels of the camp compared').toBeGreaterThan(size.width * size.height * CAMP_AT_LEAST);
      expect(holes.slice(0, 20), `${holes.length} pixels of the camp show the wood floor`).toEqual([]);
    });
  });
}
