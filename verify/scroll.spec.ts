import { expect, test, type Page } from '@playwright/test';
import { scene, WORLD, type FeatureId, type ObjectId } from '../src/garden';
import { above, footOf, near, onPage, spots } from './garden.ts';
import { gardenUrl, open, settled, still } from './page.ts';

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
  for (let i = 1; i <= 5; i++) {
    await send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 }]);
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
      for (let y = top; y <= bottom; y += 10) for (let x = left; x <= right; x += 10) if (!document.elementFromPoint(x, y)?.closest('.object')) free.push({ x, y });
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
      // `open` takes the opening's cover off. Here the page takes it off itself, on a phone.
      if (js) {
        await page.goto(gardenUrl({ time: 'day', weather: 'clear' }));
        await settled(page);
      }
      expect((await sceneAt(page)).width, "the scene's width").toBe(WORLD.w);
      const fire = await onPage(page, scene.features.bonfire.dock);
      expect(Math.hypot(fire.x - PHONE.width / 2, fire.y - PHONE.height / 2), `px from the middle to the bonfire at (${fire.x}, ${fire.y})`).toBeLessThan(NEAR_THE_MIDDLE_PX);
    });

    test('a swipe on open ground scrolls the scene with the finger, up, down and sideways', async ({ page }) => {
      const moved = { up: await swipe(page, 0, -SWIPE_PX), down: await swipe(page, 0, SWIPE_PX), left: await swipe(page, -SWIPE_PX, 0), right: await swipe(page, SWIPE_PX, 0) };
      const way = Object.fromEntries(Object.entries(moved).map(([k, { x, y }]) => [k, [Math.sign(x), Math.sign(y)]]));
      expect(way, `how far each swipe moved the scene: ${JSON.stringify(moved)}`).toEqual({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] });
    });

    test(js ? 'every object comes under the finger by swiping' : 'every object can be scrolled to the middle of the window and touched there', async ({ page }) => {
      const missed: string[] = [];
      for (const { id } of scene.objects) {
        const piece = page.locator(`.object[data-object="${id}"]`);
        const toMiddle = async () => {
          const box = (await piece.boundingBox())!;
          return { x: PHONE.width / 2 - (box.x + box.width / 2), y: PHONE.height / 2 - (box.y + box.height / 2) };
        };
        const step = (d: number) => Math.max(-SWIPE_PX, Math.min(SWIPE_PX, d));
        let d = await toMiddle();
        if (js)
          for (let i = 0; i < SWIPES_AT_MOST && (Math.abs(d.x) > PHONE.width / 3 || Math.abs(d.y) > PHONE.height / 3); i++) {
            const moved = await swipe(page, step(d.x), step(d.y));
            if (!moved.x && !moved.y) break;
            d = await toMiddle();
          }
        else {
          await piece.evaluate((a) => a.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
          d = await toMiddle();
        }
        const touched = await piece.evaluate((a) => {
          const r = a.getBoundingClientRect();
          for (let y = r.top; y < r.bottom; y += 4) for (let x = r.left; x < r.right; x += 4) if (document.elementFromPoint(x, y)?.closest('.object') === a) return true;
          return false;
        });
        if (!touched) missed.push(`${id}, ${Math.round(-d.x)}, ${Math.round(-d.y)} px from the middle`);
      }
      expect(missed, 'objects no finger can touch').toEqual([]);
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

test('what is in the middle of the window stays there when the window changes size', async ({ page }) => {
  const fromMiddle = async () => {
    const { width, height } = page.viewportSize()!;
    const { x, y } = await onPage(page, scene.features.bonfire.dock);
    return [x - width / 2, y - height / 2];
  };
  const stays = async (size: { width: number; height: number }, where: number[]) => {
    await page.setViewportSize(size);
    const off = async () => Math.max(...(await fromMiddle()).map((d, i) => Math.abs(d - where[i]!)));
    await expect.poll(off, { message: `px the scene slips at ${size.width}×${size.height}`, timeout: 2000 }).toBeLessThanOrEqual(1);
  };
  const SIDEWAYS = { width: PHONE.height, height: PHONE.width };
  await open(page, { time: 'day', weather: 'clear' });
  const start = await fromMiddle();
  await stays(SIDEWAYS, start);
  await stays(PHONE, start);

  await swipe(page, SWIPE_PX / 2, 0);
  const scrolled = await fromMiddle();
  expect(scrolled[0]! - start[0]!, 'px the swipe scrolled').toBeGreaterThan(50);
  await stays(SIDEWAYS, scrolled);

  // A window that shows the whole garden has nothing to scroll.
  await stays({ width: 1920, height: 1080 }, start);
  await stays(PHONE, scrolled);

  // Held sideways, a phone can look further up and down than upright. Scrolling sideways while upright keeps that.
  await stays(SIDEWAYS, scrolled);
  await swipe(page, 0, SWIPE_PX / 2);
  const up = await fromMiddle();
  await page.setViewportSize(PHONE);
  const sideways = async () => Math.abs((await fromMiddle())[0]! - up[0]!);
  await expect.poll(sideways, { message: 'px the scene slips sideways once the phone is upright', timeout: 2000 }).toBeLessThanOrEqual(1);
  await swipe(page, -SWIPE_PX / 2, 0);
  const across = await fromMiddle();
  expect(up[1]! - across[1]!, 'px an upright phone falls short of the spot').toBeGreaterThan(20);
  await stays(SIDEWAYS, [across[0]!, up[1]!]);
});

const key = (feature: FeatureId) => String(scene.featureIds.indexOf(feature) + 1);

async function tabTo(page: Page, id: ObjectId) {
  const piece = page.locator(`.object[data-object="${id}"]`);
  for (let i = 0; i <= scene.objects.length && !(await piece.evaluate((a) => a === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(piece).toBeFocused();
  return piece;
}

// Presses with no pause between them join into one scroll.
async function arrow(page: Page, to: 'ArrowLeft' | 'ArrowRight') {
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press(to);
    await page.waitForTimeout(150);
  }
}

test('the window follows an object that the keyboard moves, there and back, and the arrow keys still scroll', async ({ page }) => {
  await open(page, { time: 'day', weather: 'clear' });
  const man = await tabTo(page, 'about');
  await page.keyboard.press(key('hammock'));
  await expect(man, 'the man in the hammock').toBeInViewport({ ratio: 0.9 });
  await arrow(page, 'ArrowRight');
  await expect(man, 'the man once the arrow keys scroll away').not.toBeInViewport();

  // The pond sends the mechanism back to where it stood, more than a phone's width away.
  const mechanism = await tabTo(page, 'gql-tools');
  const home = await footOf(page, 'gql-tools');
  await page.keyboard.press(key('pond'));
  await expect(mechanism, 'the mechanism at the pond').toBeInViewport({ ratio: 0.9 });
  await expect.poll(() => footOf(page, 'gql-tools'), 'the mechanism goes home').toEqual(home);
  await still(page);
  await expect(mechanism, 'the mechanism back home').toBeInViewport({ ratio: 0.9 });
});

test('an object that goes home once the visitor has scrolled away does not pull the window back', async ({ page }) => {
  await open(page, { time: 'day', weather: 'clear' });
  const mechanism = await tabTo(page, 'gql-tools');
  const home = await footOf(page, 'gql-tools');
  await page.keyboard.press(key('pond'));
  await expect(mechanism).toBeInViewport({ ratio: 0.9 });
  // Scroll away in one gesture before the mechanism starts its trip home.
  await page.mouse.move(PHONE.width / 2, PHONE.height / 2);
  await page.mouse.wheel(-2 * PHONE.width, 0);
  await expect(mechanism).not.toBeInViewport();
  expect(await footOf(page, 'gql-tools')).not.toEqual(home);
  const before = await sceneAt(page);
  await expect.poll(() => footOf(page, 'gql-tools'), 'the mechanism goes home').toEqual(home);
  await still(page);
  await page.waitForTimeout(300);
  expect(await sceneAt(page), 'the scene after the mechanism went home').toEqual(before);
});

test.describe('on a phone held sideways', () => {
  test.use({ viewport: { width: PHONE.height, height: PHONE.width } });

  test('the label of each object that Tab reaches, or that a key moves, shows whole', async ({ page }) => {
    // How far the label reaches past the window's edges or under the weather line, in px.
    const cut = (id: ObjectId) =>
      page.locator(`.object[data-object="${id}"]`).evaluate((a) => {
        const s = getComputedStyle(a, '::after');
        const px = (...of: string[]) => of.reduce((n, k) => n + parseFloat(s.getPropertyValue(k)), 0);
        const r = a.getBoundingClientRect();
        const hud = document.querySelector('.hud')!.getBoundingClientRect();
        const [w, h] = [px('width', 'padding-left', 'padding-right'), px('height', 'padding-top', 'padding-bottom')];
        const [left, top] = [r.left + (r.width - w) / 2, r.top - 4 - h];
        const under = left < hud.right && left + w > hud.left ? hud.bottom - top : 0;
        return Math.max(0, -left, left + w - innerWidth, -top, r.bottom - innerHeight, under);
      });
    await open(page, { time: 'day', weather: 'clear' });
    const cuts: Record<string, number> = {};
    for (const { id } of scene.objects) {
      await tabTo(page, id);
      cuts[`${id} at home`] = await cut(id);
    }
    await tabTo(page, 'links');
    await page.keyboard.press(key('hammock'));
    cuts['links by the hammock'] = await cut('links');
    expect(Object.entries(cuts).filter(([, px]) => px > 0)).toEqual([]);
  });
});
