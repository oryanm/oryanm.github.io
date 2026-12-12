import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { shelves } from '../src/links.ts';
import { gardenUrl } from './page.ts';

const at = (path: string) => gardenUrl({}, undefined, path);
const posts = readdirSync(new URL('../src/content/blog/', import.meta.url))
  .filter((file) => file.endsWith('.md'))
  .map((file) => file.slice(0, -'.md'.length));
const links = shelves.flatMap((shelf) => shelf.links);

test('the blog lists every post, newest first, and a row opens its post', async ({ page }) => {
  await page.goto(at('/blog/'));
  const rows = page.locator('main ol a');
  await expect(rows, 'one row for each post').toHaveCount(posts.length);
  const dates = await rows.locator('time').evaluateAll((times) => times.map((time) => time.getAttribute('datetime')));
  expect(dates, 'the newest post is first').toEqual([...dates].sort().reverse());

  const oldest = rows.last();
  const title = await oldest.locator('.title').innerText();
  await oldest.click();
  await expect(page.getByRole('heading', { level: 1 }), 'the row opened its post').toHaveText(title);
});

for (const post of posts) {
  test(`the ${post} post shows one title`, async ({ page }) => {
    await page.goto(at(`/blog/${post}/`));
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();
  });
}

test('the timeline post draws its chart', async ({ page }) => {
  await page.goto(at('/blog/timeline/'));
  await expect(page.locator('#timeline .tl-bar').filter({ hasText: 'Java' }).first()).toBeVisible();
});

test('the links page shows every link, and the filter narrows them and gives them back', async ({ page }) => {
  await page.goto(at('/links/'));
  const shown = page.locator('main li:visible');
  await expect(shown, 'every link shows').toHaveCount(links.length);
  const hrefs = await page.locator('main li a').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  expect(hrefs.sort(), 'every link and alternative keeps its address').toEqual(links.flatMap((link) => [link.href, ...(link.alts ?? [])]).sort());

  const filter = page.getByRole('searchbox', { name: 'Filter links' });
  await filter.fill('gutenberg');
  await expect(shown, 'the filter leaves the one match').toHaveCount(1);
  await expect(shown).toContainText('Project Gutenberg');
  await expect(page.getByRole('heading', { level: 2 }).filter({ visible: true }), 'shelves with no match hide').toHaveCount(1);

  await filter.fill('no link is called this');
  await expect(shown).toHaveCount(0);
  await expect(page.getByText('Nothing on the shelves matches that.')).toBeVisible();

  await filter.press('Escape');
  await expect(shown, 'Escape gives every link back').toHaveCount(links.length);
});

for (const [path, object] of [
  ['/blog/', 'blogs'],
  ['/links/', 'links'],
] as const) {
  test(`${path} draws the garden's ${object} object once, so the browser can morph it from the garden`, async ({ page }) => {
    await page.goto(at(path));
    const named = await page.locator('*').evaluateAll((all, name) => all.filter((el) => getComputedStyle(el).viewTransitionName === name).length, `obj-${object}`);
    expect(named).toBe(1);
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const path of ['/blog/', '/links/', ...posts.map((post) => `/blog/${post}/`)]) {
    test(`${path} does not scroll sideways`, async ({ page }) => {
      await page.goto(at(path));
      const { content, window } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: document.documentElement.clientWidth }));
      expect(content, `the page is as wide as the window (${window}px)`).toBeLessThanOrEqual(window);
    });
  }
});
