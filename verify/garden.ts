import { expect, type Page } from '@playwright/test';
import { scene, toScreen, WORLD, type FeatureId, type ObjectId, type Placement, type UV } from '../src/garden';

const { bonfire, hammock } = scene.features;
const vs = hammock.polygon.map((p) => p.v);

// Ground no feature covers, where a test stands a piece.
export const spots = {
  open: { u: 13, v: 21 },
  meadow: { u: 4, v: 21 },
  aside: { u: 6, v: 3 },
  byFire: { u: bonfire.dock.u + 0.5, v: bonfire.dock.v + 1.1 },
  // the hammock's two pines stand at the ends of its footprint, on its centre line
  farTree: { u: hammock.dock.u, v: Math.min(...vs) },
  nearTree: { u: hammock.dock.u, v: Math.max(...vs) },
} satisfies Record<string, UV>;

export const ground = (at: UV): Placement => ({ kind: 'ground', at });
export const docked = (feature: FeatureId): Placement => ({ kind: 'docked', feature });

// Where a tile position is on the page, from the core's own projection and the world's drawn width.
async function onPage(page: Page, at: UV) {
  const box = (await page.locator('[data-garden]').boundingBox())!;
  const k = box.width / WORLD.w;
  const p = toScreen(at);
  return { x: box.x + p.x * k, y: box.y + p.y * k, k };
}

export const footOf = (page: Page, id: ObjectId) =>
  page.locator(`a[data-object="${id}"]`).evaluate((a: HTMLElement) => ({ u: parseFloat(a.style.getPropertyValue('--u')), v: parseFloat(a.style.getPropertyValue('--v')) }));

// The point on the page `lift` world px above an object's foot.
export async function above(page: Page, id: ObjectId, lift: number) {
  const foot = await onPage(page, await footOf(page, id));
  return { x: foot.x, y: foot.y - lift * foot.k };
}

export const near = (a: UV, b: UV, by = 1e-6) => Math.abs(a.u - b.u) < by && Math.abs(a.v - b.v) < by;

export const manImg = (page: Page) => page.locator('a[data-object="about"] .spr').evaluate((s: HTMLElement) => s.style.getPropertyValue('--img'));

export const zIndex = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).zIndex));

// Presses an object `lift` px above its foot, drags it in 20 steps so its foot ends on `to`, runs `during` mid-drag,
// then lets go.
export async function drag(page: Page, id: ObjectId, to: UV, { during = async () => {}, lift = 4 } = {}) {
  const grab = await above(page, id, lift);
  const target = await onPage(page, to);
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-object]')?.dataset.object, grab);
  expect(hit, `pointer lands on ${id}'s hit area`).toBe(id);
  const end = { x: target.x, y: target.y - lift * target.k };
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(grab.x + ((end.x - grab.x) * i) / 20, grab.y + ((end.y - grab.y) * i) / 20);
    await page.waitForTimeout(16);
  }
  await during();
  await page.mouse.up();
  // time for a click that wrongly fired to navigate, before the caller reads the page
  await page.waitForTimeout(900);
}

// The z-index of each part of the hammock, told apart by how far along v its foot stands, and of a piece.
export const hammockOrder = (page: Page, id: ObjectId) =>
  page.evaluate((id) => {
    const z = (el: Element) => parseFloat(getComputedStyle(el).zIndex);
    const v = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--v'));
    const [far, cloth, near] = [...document.querySelectorAll<HTMLElement>('[data-feature="hammock"]')].sort((a, b) => v(a) - v(b));
    return { far: z(far!), cloth: z(cloth!), near: z(near!), piece: z(document.querySelector(`a[data-object="${id}"]`)!) };
  }, id);

// The man's z-index, and each slice of a bench whose drawn pixels his drawn pixels cover, with its z-index. Reads the
// sprite strips, each piece's place and clip, and its mirroring, from the page.
export const drawOrder = (page: Page, bench: FeatureId) =>
  page.evaluate(
    async ({ bench, worldW }) => {
      const root = document.querySelector('[data-garden]')!;
      const rb = root.getBoundingClientRect();
      const k = rb.width / worldW;
      const place = (el: Element) => {
        const b = el.getBoundingClientRect();
        return { x: Math.round((b.left - rb.left) / k), y: Math.round((b.top - rb.top) / k), w: Math.round(b.width / k) };
      };
      const alpha = async (spr: HTMLElement) => {
        const img = new Image();
        img.src = spr.style.getPropertyValue('--img').match(/url\("?([^")]+)"?\)/)![1]!;
        await img.decode();
        const g = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
        g.drawImage(img, 0, 0);
        return { w: img.width, h: img.height, a: g.getImageData(0, 0, img.width, img.height).data };
      };
      const z = (el: Element) => parseFloat(getComputedStyle(el).zIndex);
      const a = document.querySelector<HTMLElement>('a[data-object="about"]')!;
      const spr = a.querySelector<HTMLElement>('.spr')!;
      const m = place(a);
      const strip = await alpha(spr);
      const n = parseFloat(spr.style.getPropertyValue('--n'));
      const fw = strip.w / n;
      const drawn = new Set<number>();
      for (let f = 0; f < n; f++)
        for (let y = 0; y < strip.h; y++)
          for (let x = 0; x < fw; x++)
            if (strip.a[(y * strip.w + f * fw + x) * 4 + 3]) drawn.add((m.y + y) * 100000 + m.x + (a.classList.contains('mirror') ? fw - 1 - x : x));
      const covered = [];
      for (const s of document.querySelectorAll<HTMLElement>(`[data-feature="${bench}"]`)) {
        const p = place(s);
        const [, right = 0, , left = 0] = s.style.clipPath.match(/inset\(([^)]+)\)/)![1]!.split(/\s+/).map(parseFloat);
        const log = await alpha(s.querySelector<HTMLElement>('.spr')!);
        let px = 0;
        for (let c = left; c < p.w - right; c++)
          for (let r = 0; r < log.h; r++)
            if (log.a[(r * log.w + (s.classList.contains('mirror') ? log.w - 1 - c : c)) * 4 + 3] && drawn.has((p.y + r) * 100000 + p.x + c)) px++;
        if (px) covered.push({ z: z(s), px });
      }
      return { man: z(a), covered };
    },
    { bench, worldW: WORLD.w },
  );
