import { expect, test } from '@playwright/test';
import { browser } from '../playwright.config.ts';
import { gardenUrl } from './page.ts';

// Playwright turns off the cache that lets Back bring a page back as it was. It also loses hold of a page that comes back
// that way, so the page notes what it shows in localStorage, and a second page reads the notes.
test.use({ launchOptions: { ...browser, ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

test('Back to a script cut short finds it where it stopped, and it types on', async ({ page, context }) => {
  await page.goto(gardenUrl({}, undefined, '/about/'));
  await expect(page.locator('.screen')).toContainText('Oh. Hello.');
  await page.evaluate(() =>
    addEventListener('pageshow', ({ persisted }) => {
      const notes = [`kept: ${persisted}`];
      setInterval(() => {
        notes.push(document.querySelector('.screen')!.textContent!);
        localStorage.setItem('notes', JSON.stringify(notes));
      }, 100);
    }),
  );
  const reader = await context.newPage();
  await reader.goto(gardenUrl({}, undefined, '/links/'));
  // Chrome all but stops the frames of a page behind another one, and the typing with them.
  await page.bringToFront();
  const notes = () => reader.evaluate(() => JSON.parse(localStorage.getItem('notes') ?? '[]') as string[]);

  await page.getByText('back to the garden').click();
  await page.waitForURL((url) => url.pathname === '/');
  await page.evaluate(() => history.back());
  await expect.poll(async () => (await notes()).at(-1)).toContain('Well. This is awkward.');
  const [kept, first] = await notes();
  expect(kept).toBe('kept: true');
  expect(first).toContain('Oh. Hello.');
});
