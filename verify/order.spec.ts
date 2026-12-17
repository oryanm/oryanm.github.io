import { expect, test } from '@playwright/test';
import { scene, type UV } from '../src/garden';
import { campTrees } from '../src/renderers/pixel/markup';
import { docked, drag, drawOrder, footOf, ground, hammockOrder, isOpen, manImg, near, spots, zIndex } from './garden.ts';
import { open, seed, store, stored } from './page.ts';

const day = { time: 'day', weather: 'clear' };
const BY_THE_HEAD = 45;

const besideTrees = [
  ['in front of the far tree', spots.farTree, 'far', true],
  ['behind the far tree', spots.farTree, 'far', false],
  ['in front of the near tree', spots.nearTree, 'near', true],
  ['behind the near tree', spots.nearTree, 'near', false],
] as const;
for (const [where, tree, part, ahead] of besideTrees) {
  test(`the stump set ${where} sorts ${ahead ? 'over' : 'under'} it`, async ({ page }) => {
    const at = { u: tree.u + (ahead ? 0.9 : -0.9), v: tree.v };
    await seed(page, day, { pihole: ground(at) });
    const there = near(await footOf(page, 'pihole'), at);
    const o = await hammockOrder(page, 'pihole');
    expect(there && (ahead ? o.piece > o[part] : o.piece < o[part]), `the stump set ${where} sorts ${ahead ? 'over' : 'under'} it (${JSON.stringify({ there, ...o })})`).toBe(true);
  });
}

const STEP = 0.6;
const steps = (at: UV) => [{ u: at.u - STEP, v: at.v }, { u: at.u + STEP, v: at.v }] as const;
const amongTrees = campTrees.findIndex(({ at }) => steps(at).every(isOpen));
test('in a corner of the camp, a tree draws over the stump set behind it and under the stump set in front', async ({ page }) => {
  expect(amongTrees, 'a tree in the camp with open ground behind it and in front').toBeGreaterThanOrEqual(0);
  const [behind, ahead] = steps(campTrees[amongTrees]!.at);
  const tree = () => page.locator('[data-camp-tree]').nth(amongTrees).evaluate((el) => parseFloat(getComputedStyle(el).zIndex));
  for (const [at, over] of [[behind, false], [ahead, true]] as const) {
    await seed(page, day, { pihole: ground(at) });
    expect(near(await footOf(page, 'pihole'), at, 0.001), 'the stump stands where it was set').toBe(true);
    const [stump, trunk] = [await zIndex(page, '[data-object="pihole"]'), await tree()];
    expect(over ? stump > trunk : stump < trunk, `the stump set ${over ? 'in front of' : 'behind'} the tree draws ${over ? 'over' : 'under'} it (${JSON.stringify({ stump, trunk })})`).toBe(true);
  }
});

const benches = ['benchLeft', 'benchRight'] as const;
for (const weather of ['clear', 'rain']) {
  for (const bench of benches) {
    test(`in ${weather} weather the man sits on the ${bench} and sorts with it`, async ({ page }) => {
      const query = { time: 'day', weather };
      const { dock, axis, polygon } = scene.features[bench];
      const mirror = axis === 'v';
      const justPastNearSide = (k: 'u' | 'v') => Math.max(...polygon.map((p) => p[k])) + 0.001;
      const front: UV = axis === 'v' ? { u: justPastNearSide('u'), v: dock.v } : { u: dock.u, v: justPastNearSide('v') };
      const dressed = (clip: string) => `man-${clip}${weather === 'rain' ? 'Sweater' : ''}.`;
      const pose = async () => ({ img: await manImg(page), mirror: await page.locator('a[data-object="about"]').evaluate((a) => a.classList.contains('mirror')) });

      await seed(page, query, { about: ground(spots.open) });
      await drag(page, 'about', dock, {
        during: async () => {
          const lit = await page.locator(`[data-feature="${bench}"]`).evaluateAll((s) => s.map((el) => el.classList.contains('target')));
          expect(lit.length === 8 && lit.every(Boolean), `every slice of the ${bench} highlights mid-drag in ${weather} weather (${lit.filter(Boolean).length} of ${lit.length})`).toBe(true);
        },
      });
      expect(await stored(page, 'about'), `the man is stored sitting on the ${bench} in ${weather} weather`).toEqual(docked(bench));
      expect(await pose(), `the man sits on the ${bench}${mirror ? ', mirrored' : ''}, in ${dressed('sit')}`).toEqual({ img: expect.stringContaining(dressed('sit')), mirror });
      const order = await drawOrder(page, bench);
      expect(order.covered.length > 0 && order.covered.every((s) => s.z < order.man), `in ${dressed('sit')} he draws over every slice of the ${bench} he covers (${JSON.stringify(order)})`).toBe(true);

      await open(page, query);
      expect(await pose(), `the man still sits on the ${bench} in ${dressed('sit')} after a reload`).toEqual({ img: expect.stringContaining(dressed('sit')), mirror });

      for (const id of ['pihole', 'hermes'] as const) {
        await store(page, id, ground(front));
        await open(page, query);
        const [m, p] = [await page.locator('a[data-object="about"]').boundingBox(), await page.locator(`a[data-object="${id}"]`).boundingBox()];
        const overlap = !!m && !!p && m.x < p.x + p.width && p.x < m.x + m.width && m.y < p.y + p.height && p.y < m.y + m.height;
        const z = { man: await zIndex(page, 'a[data-object="about"]'), piece: await zIndex(page, `a[data-object="${id}"]`), overlap };
        expect(z.overlap && z.piece > z.man, `${id} set just in front of the ${bench} draws over the seated man in ${dressed('sit')} (${JSON.stringify(z)})`).toBe(true);
        await store(page, id, null);
      }

      await open(page, query);
      await drag(page, 'about', spots.open, { lift: BY_THE_HEAD });
      expect(await pose(), `picked up off the ${bench}, he stands again in ${dressed('idle')}, not mirrored`).toEqual({ img: expect.stringContaining(dressed('idle')), mirror: false });
    });
  }
}
