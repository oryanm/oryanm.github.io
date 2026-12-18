import { expect, test } from '@playwright/test';
import { scene, type UV } from '../src/garden';
import { campTrees } from '../src/renderers/pixel/markup';
import { BY_THE_HEAD, docked, drag, drawOrder, footOf, ground, hammockOrder, isOpen, manImg, near, spots, zIndex } from './garden.ts';
import { open, seed, store, stored } from './page.ts';

const day = { time: 'day', weather: 'clear' };

const besideTrees = [
  ['in front of the far tree', spots.farTree, 'far', true],
  ['behind the far tree', spots.farTree, 'far', false],
  ['in front of the near tree', spots.nearTree, 'near', true],
  ['behind the near tree', spots.nearTree, 'near', false],
] as const;
test('the stump set in front of either hammock tree sorts over it, and set behind it sorts under it', async ({ page }) => {
  for (const [n, [where, tree, part, ahead]] of besideTrees.entries()) {
    const at = { u: tree.u + (ahead ? 0.9 : -0.9), v: tree.v };
    if (n === 0) await seed(page, day, { pihole: ground(at) });
    else {
      await store(page, 'pihole', ground(at));
      await open(page, day);
    }
    const there = near(await footOf(page, 'pihole'), at);
    const o = await hammockOrder(page, 'pihole');
    expect.soft(there && (ahead ? o.piece > o[part] : o.piece < o[part]), `the stump set ${where} sorts ${ahead ? 'over' : 'under'} it (${JSON.stringify({ there, ...o })})`).toBe(true);
  }
});

const STEP = 0.6;
const steps = (at: UV) => [{ u: at.u - STEP, v: at.v }, { u: at.u + STEP, v: at.v }] as const;
const amongTrees = campTrees.findIndex(({ at }) => steps(at).every(isOpen));
test('in a corner of the camp, a tree draws over the stump set behind it and under the stump set in front', async ({ page }) => {
  expect(amongTrees, 'a tree in the camp with open ground behind it and in front').toBeGreaterThanOrEqual(0);
  const [behind, ahead] = steps(campTrees[amongTrees]!.at);
  const tree = () => page.locator('[data-camp-tree]').nth(amongTrees).evaluate((el) => parseFloat(getComputedStyle(el).zIndex));
  for (const [n, [at, over]] of ([[behind, false], [ahead, true]] as const).entries()) {
    if (n === 0) await seed(page, day, { pihole: ground(at) });
    else {
      await store(page, 'pihole', ground(at));
      await open(page, day);
    }
    expect(near(await footOf(page, 'pihole'), at, 0.001), 'the stump stands where it was set').toBe(true);
    const [stump, trunk] = [await zIndex(page, '[data-object="pihole"]'), await tree()];
    expect.soft(over ? stump > trunk : stump < trunk, `the stump set ${over ? 'in front of' : 'behind'} the tree draws ${over ? 'over' : 'under'} it (${JSON.stringify({ stump, trunk })})`).toBe(true);
  }
});

const benches = ['benchLeft', 'benchRight'] as const;
for (const bench of benches) {
  test(`the man sits on the ${bench} and sorts with it`, async ({ page }) => {
    const { dock, axis, polygon } = scene.features[bench];
    const mirror = axis === 'v';
    const justPastNearSide = (k: 'u' | 'v') => Math.max(...polygon.map((p) => p[k])) + 0.001;
    const front: UV = axis === 'v' ? { u: justPastNearSide('u'), v: dock.v } : { u: dock.u, v: justPastNearSide('v') };
    const pose = async () => ({ img: await manImg(page), mirror: await page.locator('a[data-object="about"]').evaluate((a) => a.classList.contains('mirror')) });

    await seed(page, day, { about: ground(spots.open) });
    await drag(page, 'about', dock, {
      during: async () => {
        const lit = await page.locator(`[data-feature="${bench}"]`).evaluateAll((s) => s.map((el) => el.classList.contains('target')));
        expect(lit.length === 8 && lit.every(Boolean), `every slice of the ${bench} highlights mid-drag (${lit.filter(Boolean).length} of ${lit.length})`).toBe(true);
      },
    });
    expect(await stored(page, 'about'), `the man is stored sitting on the ${bench}`).toEqual(docked(bench));
    expect(await pose(), `the man sits on the ${bench}${mirror ? ', mirrored' : ''}`).toEqual({ img: expect.stringContaining('man-sit.'), mirror });
    const order = await drawOrder(page, bench);
    expect(order.covered.length > 0 && order.covered.every((s) => s.z < order.man), `he draws over every slice of the ${bench} he covers (${JSON.stringify(order)})`).toBe(true);

    await open(page, day);
    expect(await pose(), `the man still sits on the ${bench} after a reload`).toEqual({ img: expect.stringContaining('man-sit.'), mirror });

    for (const id of ['pihole', 'hermes'] as const) {
      await store(page, id, ground(front));
      await open(page, day);
      const [m, p] = [await page.locator('a[data-object="about"]').boundingBox(), await page.locator(`a[data-object="${id}"]`).boundingBox()];
      const overlap = !!m && !!p && m.x < p.x + p.width && p.x < m.x + m.width && m.y < p.y + p.height && p.y < m.y + m.height;
      const z = { man: await zIndex(page, 'a[data-object="about"]'), piece: await zIndex(page, `a[data-object="${id}"]`), overlap };
      expect(z.overlap && z.piece > z.man, `${id} set just in front of the ${bench} draws over the seated man (${JSON.stringify(z)})`).toBe(true);
      await store(page, id, null);
    }

    await open(page, day);
    await drag(page, 'about', spots.open, { lift: BY_THE_HEAD });
    expect(await pose(), `picked up off the ${bench}, he stands again, not mirrored`).toEqual({ img: expect.stringContaining('man-idle.'), mirror: false });
  });
}
