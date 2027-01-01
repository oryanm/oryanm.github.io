import { expect, test, type Page } from '@playwright/test';
import { open } from './page.ts';

const day = { time: 'day', weather: 'clear' };
const PUBLIC = { 'Pi-hole': 'https://pi-hole.net/', Stalker: 'https://github.com/oryanm/stalker' };
const HOME = { 'Pi-hole': 'http://192.168.0.109/admin/', Stalker: 'http://192.168.0.109:8080/' };

async function expectLinks(page: Page, links: Record<string, string>, when: string) {
  for (const [name, href] of Object.entries(links)) await expect(page.getByRole('link', { name }), `where ${name} leads ${when}`).toHaveAttribute('href', href);
}

const GOLD = 'rgb(255, 196, 107)';
const BLUE = 'rgb(143, 199, 255)';

async function pressAndWatch(page: Page, colour: string) {
  const outlined = () =>
    page.locator('.object').evaluateAll((pieces) => {
      const layer = (el: Element) => Number(getComputedStyle(el).zIndex);
      const night = layer(document.querySelector('.tint')!);
      return (pieces as HTMLElement[]).flatMap((piece) => {
        const { filter } = getComputedStyle(piece.querySelector('.spr')!);
        return filter === 'none' ? [] : [{ id: piece.dataset.object, colour: /rgb\(.*?\)/.exec(filter)![0], overNight: layer(piece) > night }];
      });
    });
  await page.keyboard.press('q');
  expect(await outlined(), 'what q outlines, and how').toEqual([{ id: 'stalker', colour, overNight: true }, { id: 'pihole', colour, overNight: true }]);
  await expect.poll(outlined, 'the outlines go').toEqual([]);
}

test('the stump and the radio lead home only in a browser where q was pressed, until it is pressed again', async ({ page }) => {
  await open(page, day);
  await expectLinks(page, PUBLIC, 'for a new visitor');
  for (const key of ['Shift+Q', 'Control+q']) {
    await page.keyboard.press(key);
    await expectLinks(page, PUBLIC, `after ${key}`);
  }

  await pressAndWatch(page, GOLD);
  await expectLinks(page, HOME, 'after q');
  await open(page, day);
  await expectLinks(page, HOME, 'after q and a reload');

  await pressAndWatch(page, BLUE);
  await expectLinks(page, PUBLIC, 'after q again');
  await open(page, day);
  await expectLinks(page, PUBLIC, 'after q again and a reload');
});

test('with storage blocked, q still points the stump and the radio home', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }));
  await open(page, day);
  await expectLinks(page, PUBLIC, 'for a new visitor');
  await page.keyboard.press('q');
  await expectLinks(page, HOME, 'after q');
});

test('q in one tab switches the links in another that is already open', async ({ page, context }) => {
  const other = await context.newPage();
  for (const p of [page, other]) await open(p, day);
  await page.bringToFront();
  await page.keyboard.press('q');
  await expectLinks(other, HOME, 'in the other tab');
  await page.evaluate(() => localStorage.clear());
  await expectLinks(other, PUBLIC, 'in the other tab, after the storage is cleared');
});

for (const [reducedMotion, moves] of [['no-preference', true], ['reduce', false]] as const)
  test(`with prefers-reduced-motion: ${reducedMotion}, the stump is outlined and ${moves ? 'hops' : 'keeps still'} when q is pressed`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await open(page, day);
    const stump = page.locator('[data-object="pihole"] .spr');
    const stood = await stump.evaluate(async (spr) => {
      const stood = new Set<string>();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', bubbles: true }));
      while (getComputedStyle(spr).filter !== 'none') {
        stood.add(getComputedStyle(spr).translate);
        await new Promise(requestAnimationFrame);
      }
      return stood.size;
    });
    expect(stood, 'the stump was outlined').toBeGreaterThan(0);
    expect(stood > 1, 'the stump moved').toBe(moves);
  });
