import { expect, test } from '@playwright/test';
import { browser } from '../playwright.config.ts';
import { gardenUrl, open, withoutPageTransitions } from './page.ts';

// Playwright turns off the cache that lets Back bring a page back as it was. It also loses hold of a page that comes back
// that way, so the page notes what it shows in localStorage, and a second page reads the notes.
test.use({ launchOptions: { ...browser, ignoreDefaultArgs: ['--disable-back-forward-cache'] } });

test('Back to a script cut short finds it where it stopped, and it types on', async ({ page, context }) => {
  await page.goto(gardenUrl({}, undefined, '/about/'));
  const screen = page.locator('.screen');
  await expect(screen).toHaveAttribute('data-beat', '0');
  await page.keyboard.press('ArrowRight');
  await expect(screen).toContainText('Oh. Hello.');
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

  await page.keyboard.press('ArrowRight');
  await page.getByText('back to the garden').click();
  await page.waitForURL((url) => url.pathname === '/');
  await page.evaluate(() => history.back());
  await expect.poll(async () => (await notes()).at(-1)).toContain('Oh. Hello.W');
  const [kept, first] = await notes();
  expect(kept).toBe('kept: true');
  expect(first).toContain('Oh. Hello.');
});

test('Back to a garden that went dark finds it light again, and it takes input', async ({ page, context }) => {
  await withoutPageTransitions(page);
  await open(page, { time: 'day' });
  await page.evaluate(() =>
    addEventListener('pageshow', ({ persisted }) =>
      setTimeout(() => {
        const inTheMiddle = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        localStorage.setItem('notes', JSON.stringify([`kept: ${persisted}`, `garden: ${!!inTheMiddle?.closest('[data-garden]')}`]));
      }),
    ),
  );
  const reader = await context.newPage();
  await reader.goto(gardenUrl({}, undefined, '/links/'));
  await page.bringToFront();

  await page.locator('a[data-object="about"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/about/');
  await page.evaluate(() => history.back());
  await expect.poll(() => reader.evaluate(() => JSON.parse(localStorage.getItem('notes') ?? '[]') as string[])).toEqual(['kept: true', 'garden: true']);
});
