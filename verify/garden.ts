import { expect, type Page } from '@playwright/test';
import { readStoredPositions, scene, toScreen, WORLD, type FeatureId, type ObjectId, type Placement, type UV } from '../src/garden';
import { KEY } from './page.ts';

const { bonfire, hammock } = scene.features;
const vs = hammock.polygon.map((p) => p.v);

export const spots = {
  open: { u: 13, v: 21 },
  meadow: { u: 4, v: 21 },
  byBackWall: { u: 3.7, v: 1.4 },
  byFire: { u: bonfire.dock.u + 0.5, v: bonfire.dock.v + 1.1 },
  farTree: { u: hammock.dock.u, v: Math.min(...vs) },
  nearTree: { u: hammock.dock.u, v: Math.max(...vs) },
} satisfies Record<string, UV>;

export const isOpen = (at: UV) => 'pihole' in readStoredPositions(scene, { getItem: (k) => (k === `${KEY}pihole` ? JSON.stringify({ kind: 'ground', at }) : null) });

for (const name of ['open', 'meadow', 'byFire'] as const) {
  const at = spots[name];
  if (!isOpen(at)) throw new Error(`spots.${name} in verify/garden.ts, (${at.u}, ${at.v}), is no longer open ground. Move it to a spot the garden lets a piece stand on.`);
}

export const NAVIGATION_GRACE_MS = 900;
export const BY_THE_FEET = 4;
export const BY_THE_HEAD = 45;

export const ground = (at: UV): Placement => ({ kind: 'ground', at });
export const docked = (feature: FeatureId): Placement => ({ kind: 'docked', feature });
export const withHost = (object: ObjectId): Placement => ({ kind: 'with', object });

export async function onPage(page: Page, at: UV) {
  const box = (await page.locator('[data-garden]').boundingBox())!;
  const k = box.width / WORLD.w;
  const p = toScreen(at);
  return { x: box.x + p.x * k, y: box.y + p.y * k, k };
}

export const footOf = (page: Page, id: ObjectId) =>
  page.locator(`.object[data-object="${id}"]`).evaluate((a: HTMLElement) => ({ u: parseFloat(a.style.getPropertyValue('--u')), v: parseFloat(a.style.getPropertyValue('--v')) }));

// A point `lift` px above where the piece draws its foot. In some poses, such as by the fire, that is off the spot it stands on.
export const above = (page: Page, id: ObjectId, lift: number) =>
  page.locator(`.object[data-object="${id}"]`).evaluate((a: HTMLElement, lift) => {
    const r = a.getBoundingClientRect();
    const k = r.width / a.offsetWidth;
    const px = (name: string) => parseFloat(a.style.getPropertyValue(name));
    return { x: r.x + px('--px') * k, y: r.y + (px('--py') - lift) * k };
  }, lift);

export const near = (a: UV, b: UV, by = 1e-6) => Math.abs(a.u - b.u) < by && Math.abs(a.v - b.v) < by;

export const objectAt = (page: Page, p: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-object]')?.dataset.object, p);

export const imgOf = (page: Page, id: ObjectId) => page.locator(`.object[data-object="${id}"] .spr`).evaluate((s: HTMLElement) => s.style.getPropertyValue('--img'));
export const manImg = (page: Page) => imgOf(page, 'about');

export const zIndex = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).zIndex));

export async function drag(page: Page, id: ObjectId, to: UV, { during = async () => {}, lift = BY_THE_FEET, navigationGrace = false } = {}) {
  const grab = await above(page, id, lift);
  const foot = await onPage(page, await footOf(page, id));
  const target = await onPage(page, to);
  expect(await objectAt(page, grab), `pointer lands on ${id}'s hit area`).toBe(id);
  const end = { x: target.x + grab.x - foot.x, y: target.y + grab.y - foot.y };
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(grab.x + ((end.x - grab.x) * i) / 10, grab.y + ((end.y - grab.y) * i) / 10);
    await page.waitForTimeout(16);
  }
  await during();
  await page.mouse.up();
  if (navigationGrace) await page.waitForTimeout(NAVIGATION_GRACE_MS);
}

export const hammockOrder = (page: Page, id: ObjectId) =>
  page.evaluate((id) => {
    const z = (el: Element) => parseFloat(getComputedStyle(el).zIndex);
    const v = (el: HTMLElement) => parseFloat(el.style.getPropertyValue('--v'));
    const [far, cloth, near] = [...document.querySelectorAll<HTMLElement>('[data-feature="hammock"]')].sort((a, b) => v(a) - v(b));
    return { far: z(far!), cloth: z(cloth!), near: z(near!), piece: z(document.querySelector(`.object[data-object="${id}"]`)!) };
  }, id);

// The man's z-index, and the z-index of each bench slice whose drawn pixels his drawn pixels cover, read from the sprites.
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
