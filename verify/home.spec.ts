import { expect, test, type Page } from '@playwright/test';
import { scene } from '../src/garden';
import { open } from './page.ts';

const boxes = (page: Page) =>
  page.locator('.object').evaluateAll((els) =>
    Object.fromEntries(
      (els as HTMLElement[]).map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [el.dataset.object, { x, y, width, height }];
      }),
    ),
  );

test('each object at home is drawn in the same place with JS off as with JS on', async ({ page, browser }) => {
  const still = await browser.newPage({ javaScriptEnabled: false });
  for (const p of [page, still]) await open(p, { time: 'day', weather: 'clear' });
  const [live, plain] = [await boxes(page), await boxes(still)];
  await still.close();
  expect(Object.keys(live).sort()).toEqual(scene.objects.map((o) => o.id).sort());
  expect(plain).toEqual(live);
});
