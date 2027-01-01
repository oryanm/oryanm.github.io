import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { shelves } from '../src/links.ts';
import { gardenUrl } from './page.ts';

const at = (path: string) => gardenUrl({}, undefined, path);
const blog = new URL('../src/content/blog/', import.meta.url);
const posts = readdirSync(blog).filter((file) => /\.mdx?$/.test(file));
const blogPages = posts
  .filter((file) => !/^page:/m.test(readFileSync(new URL(file, blog), 'utf8').split('---')[1]!))
  .map((file) => `/blog/${file.replace(/\.mdx?$/, '')}/`);
const links = shelves.flatMap((shelf) => shelf.links);

// So the browser can morph the garden's object into the page.
const morphsFrom = (page: Page, object: string) =>
  page.locator('*').evaluateAll((all, name) => all.filter((el) => getComputedStyle(el).viewTransitionName === name).length, `obj-${object}`);

async function expectOneTitle(page: Page) {
  await expect(page.locator('h1'), 'the post shows one title').toHaveCount(1);
  await expect(page.locator('h1'), 'the post shows its title').toBeVisible();
}

test("the blog draws the garden's blogs object once, lists every post, newest first, and a row opens its post", async ({ page }) => {
  await page.goto(at('/blog/'));
  expect(await morphsFrom(page, 'blogs'), 'elements named for the blogs object').toBe(1);
  const rows = page.locator('main ol a');
  await expect(rows, 'one row for each post').toHaveCount(posts.length);
  const dates = await rows.locator('time').evaluateAll((times) => times.map((time) => time.getAttribute('datetime')));
  expect(dates, 'the newest post is first').toEqual([...dates].sort().reverse());

  const oldest = rows.last();
  const title = await oldest.locator('.title').innerText();
  await oldest.click();
  await expect(page.getByRole('heading', { level: 1 }), 'the row opened its post').toHaveText(title);
});

test('the Atlas is listed as a post, and its row and the pager beside it open its own page', async ({ page }) => {
  for (const from of ['/blog/', '/blog/backlog-with-agents/']) {
    await page.goto(at(from));
    await page.getByRole('main').getByRole('link', { name: 'Atlas of the Virtues' }).click();
    await expect(page, `the link on ${from}`).toHaveURL(/\/virtues\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Atlas of the Virtues');
  }
  expect((await page.request.get(at('/blog/virtues/'))).status(), 'the blog has no second page for it').toBe(404);
});

test('scrolling a post takes the masthead out of the window and fills the progress line across its top edge', async ({ page }) => {
  await page.goto(at('/blog/kotlin/'));
  const masthead = page.getByRole('banner');
  await expect(masthead, 'the masthead shows at the top of the page').toBeInViewport();
  for (const read of [0, 0.5, 1]) {
    const line = await page.evaluate(async (read) => {
      const { scrollHeight, clientHeight, clientWidth } = document.documentElement;
      scrollTo({ top: (scrollHeight - clientHeight) * read, behavior: 'instant' });
      await new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted)));
      const { top, left, width } = document.querySelector('.progress')!.getBoundingClientRect();
      return { top, left, filled: Number((width / clientWidth).toFixed(2)) };
    }, read);
    expect(line, `the line ${read * 100}% of the way down`).toEqual({ top: 0, left: 0, filled: read });
  }
  await expect(masthead, 'the masthead scrolled away').not.toBeInViewport();
});

test('the timeline post shows one title and draws its chart', async ({ page }) => {
  await page.goto(at('/blog/timeline/'));
  await expectOneTitle(page);
  await expect(page.locator('#timeline .tl-bar').filter({ hasText: 'Java' }).first()).toBeVisible();
});

test("the backlog post's chart names the day under the pointer, and its pull requests filter by type", async ({ page }) => {
  await page.goto(at('/blog/backlog-with-agents/'));
  await expectOneTitle(page);
  const perDay = page.locator('figure').filter({ hasText: 'Pull requests merged per day' });
  await expect(perDay.locator('.tip:visible')).toHaveCount(0);
  await perDay.locator('.hit').first().hover();
  await expect(perDay.locator('.tip:visible')).toContainText('Oct 2');

  const shown = page.locator('.pulls tbody tr:visible');
  await page.getByText('All 97 merged pull requests').click();
  await expect(shown, 'every pull request shows').toHaveCount(97);
  await page.locator('.pulls label', { hasText: 'Breaking change' }).click();
  await expect(shown, 'only the breaking changes show').toHaveCount(14);
});

test("the links page draws the garden's links object once, shows every link, and the filter narrows them and gives them back", async ({ page }) => {
  await page.goto(at('/links/'));
  expect(await morphsFrom(page, 'links'), 'elements named for the links object').toBe(1);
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

for (const width of [1280, 768, 390])
  test(`at ${width}px wide the blog and the links page leave the same space above and below their titles`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const spaces: { above: number; below: number }[] = [];
    for (const [path, next] of [['/blog/', '.years'], ['/links/', '.filter']] as const) {
      await page.goto(at(path));
      const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
      const [masthead, facts, title, after] = [await box('header.wrap'), await box('.eyebrow'), await box('h1'), await box(next)];
      spaces.push({ above: Math.round(facts.y - masthead.y - masthead.height), below: Math.round(after.y - title.y - title.height) });
    }
    expect(spaces[1], 'the links page is spaced like the blog').toEqual(spaces[0]);
  });

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const path of ['/blog/', '/links/', ...blogPages]) {
    const titled = path !== '/blog/' && path !== '/links/';
    test(`${path} ${titled ? 'shows one title and ' : ''}does not scroll sideways`, async ({ page }) => {
      await page.goto(at(path));
      if (titled) await expectOneTitle(page);
      const { content, window } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: document.documentElement.clientWidth }));
      expect(content, `the page is as wide as the window (${window}px)`).toBeLessThanOrEqual(window);
    });
  }
});
