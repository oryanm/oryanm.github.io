import { expect, test, type Page } from '@playwright/test';
import { scene, WORLD } from '../src/garden';
import { above, footOf, near, onPage, spots } from './garden.ts';
import { open } from './page.ts';

const PHONE = { width: 390, height: 844 };
// The bonfire is 29 px below the middle of the scene. A page that opens at the scene's top shows it 78 px below.
const NEAR_THE_MIDDLE_PX = 50;
const SWIPE_PX = 250;
const FROM_THE_EDGE_PX = 20;
const SWIPES_AT_MOST = 12;

type Point = { x: number; y: number };

test.use({ viewport: PHONE, isMobile: true, hasTouch: true });

const sceneAt = async (page: Page) => (await page.locator('[data-garden]').boundingBox())!;

// Held still before it lifts, so the scene doesn't coast on.
async function finger(page: Page, from: Point, to: Point) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [from]);
  for (let i = 1; i <= 10; i++) {
    await send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 }]);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(100);
  await send('touchEnd', []);
  await page.waitForTimeout(100);
  await cdp.detach();
}

async function swipe(page: Page, dx: number, dy: number) {
  const before = await sceneAt(page);
  const from = await page.evaluate(
    ({ dx, dy, edge }) => {
      const [left, right] = [edge + Math.max(0, -dx), innerWidth - edge - Math.max(0, dx)];
      const [top, bottom] = [edge + Math.max(0, -dy), innerHeight - edge - Math.max(0, dy)];
      const free = [];
      for (let y = top; y <= bottom; y += 10) for (let x = left; x <= right; x += 10) if (!document.elementFromPoint(x, y)?.closest('a')) free.push({ x, y });
      const off = (p: { x: number; y: number }) => Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2);
      return free.sort((a, b) => off(a) - off(b))[0];
    },
    { dx, dy, edge: FROM_THE_EDGE_PX },
  );
  if (!from) throw new Error(`no open ground in the window to swipe ${dx}, ${dy} from`);
  await finger(page, from, { x: from.x + dx, y: from.y + dy });
  const after = await sceneAt(page);
  return { x: Math.round(after.x - before.x), y: Math.round(after.y - before.y) };
}

for (const js of [true, false]) {
  test.describe(js ? 'on a phone' : 'on a phone with JS off', () => {
    test.use({ javaScriptEnabled: js });
    test.beforeEach(({ page }) => open(page, { time: 'day', weather: 'clear' }));

    test('the scene opens at full size, with the bonfire near the middle of the window', async ({ page }) => {
      expect((await sceneAt(page)).width, "the scene's width").toBe(WORLD.w);
      const fire = await onPage(page, scene.features.bonfire.dock);
      expect(Math.hypot(fire.x - PHONE.width / 2, fire.y - PHONE.height / 2), `px from the middle to the bonfire at (${fire.x}, ${fire.y})`).toBeLessThan(NEAR_THE_MIDDLE_PX);
    });

    test('a swipe on open ground scrolls the scene with the finger, up, down and sideways', async ({ page }) => {
      const moved = { up: await swipe(page, 0, -SWIPE_PX), down: await swipe(page, 0, SWIPE_PX), left: await swipe(page, -SWIPE_PX, 0), right: await swipe(page, SWIPE_PX, 0) };
      const way = Object.fromEntries(Object.entries(moved).map(([k, { x, y }]) => [k, [Math.sign(x), Math.sign(y)]]));
      expect(way, `how far each swipe moved the scene: ${JSON.stringify(moved)}`).toEqual({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] });
    });

    test('every link comes under the finger by swiping', async ({ page }) => {
      const missed: string[] = [];
      for (const { id } of scene.objects) {
        const link = page.locator(`a[data-object="${id}"]`);
        const toMiddle = async () => {
          const box = (await link.boundingBox())!;
          return { x: PHONE.width / 2 - (box.x + box.width / 2), y: PHONE.height / 2 - (box.y + box.height / 2) };
        };
        const step = (d: number) => Math.max(-SWIPE_PX, Math.min(SWIPE_PX, d));
        let d = await toMiddle();
        for (let i = 0; i < SWIPES_AT_MOST && (Math.abs(d.x) > PHONE.width / 3 || Math.abs(d.y) > PHONE.height / 3); i++) {
          const moved = await swipe(page, step(d.x), step(d.y));
          if (!moved.x && !moved.y) break;
          d = await toMiddle();
        }
        const touched = await link.evaluate((a) => {
          const r = a.getBoundingClientRect();
          for (let y = r.top; y < r.bottom; y += 4) for (let x = r.left; x < r.right; x += 4) if (document.elementFromPoint(x, y)?.closest('a') === a) return true;
          return false;
        });
        if (!touched) missed.push(`${id}, ${Math.round(-d.x)}, ${Math.round(-d.y)} px from the middle`);
      }
      expect(missed, 'links no finger can touch').toEqual([]);
    });
  });
}

test('a finger that drags an object moves the object and not the scene, before and after a scroll', async ({ page }) => {
  await open(page, { time: 'day', weather: 'clear' });
  const drag = async (to: keyof typeof spots) => {
    const before = await sceneAt(page);
    const [from, foot, target] = [await above(page, 'pihole', 4), await above(page, 'pihole', 0), await onPage(page, spots[to])];
    await finger(page, from, { x: target.x + from.x - foot.x, y: target.y + from.y - foot.y });
    const at = await footOf(page, 'pihole');
    expect(near(at, spots[to], 0.1), `dragged to ${to}, the object stands at ${JSON.stringify(at)}`).toBe(true);
    expect(await sceneAt(page), 'the scene while the object is dragged').toEqual(before);
  };
  await drag('byFire');
  expect((await swipe(page, SWIPE_PX / 2, 0)).x, 'px the scene scrolls').toBeGreaterThan(0);
  await drag('open');
});
