import { expect, test, type Page } from '@playwright/test';
import { site } from '../src/site.config.ts';
import { gardenUrl } from './page.ts';

// The guest book's worker is stubbed, so these run offline. Its own rules are tested in guestbook/worker.test.ts.
const book = () => gardenUrl({}, undefined, '/guestbook/');
const CORS = { 'access-control-allow-origin': '*' };
const THANKS = "Thanks for signing! Your entry shows here once it's approved.";

const ada = { id: 2, name: 'Ada', message: 'Lovely camp.\nThe frog says hi.', site: 'https://ada.example/', signedAt: '2026-12-18T10:00:00.000Z' };
const mallory = { id: 1, name: 'Mallory', message: 'I tried <b>x</b> here', site: 'javascript:alert(1)', signedAt: '2026-12-01T10:00:00.000Z' };

const entries = (page: Page, list: object[]) => page.route(`${site.guestbook}/entries`, (route) => route.fulfill({ json: { entries: list }, headers: CORS }));
const fill = async (page: Page) => {
  await page.getByLabel('Name').fill('Ada');
  await page.getByLabel('Message').fill('Lovely camp.');
};

test('lists the approved entries as the worker sends them, each signed with its name, site and date', async ({ page }) => {
  await entries(page, [ada, mallory]);
  await page.goto(book());
  const rows = page.locator('.entries li');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Lovely camp.');
  await expect(rows.first()).toContainText('Ada');
  const link = rows.first().getByRole('link', { name: 'ada.example' });
  await expect(link).toHaveAttribute('href', 'https://ada.example/');
  await expect(link).toHaveAttribute('rel', 'nofollow ugc noopener');
  await expect(rows.last().getByRole('link'), 'a site that is not a web address is no link').toHaveCount(0);
  await page.screenshot({ path: 'screenshots/guestbook.png', fullPage: true });
});

test("draws the garden's mailbox once, so the browser can morph one into the other", async ({ page }) => {
  await entries(page, []);
  await page.goto(book());
  const named = await page.locator('*').evaluateAll((all) => all.filter((el) => getComputedStyle(el).viewTransitionName === 'obj-guestbook').length);
  expect(named).toBe(1);
});

test('shows markup in a message as the characters that were typed', async ({ page }) => {
  await entries(page, [mallory]);
  await page.goto(book());
  await expect(page.locator('.entries .message')).toHaveText('I tried <b>x</b> here');
  await expect(page.locator('.entries b')).toHaveCount(0);
});

test('says so when no one has signed yet', async ({ page }) => {
  await entries(page, []);
  await page.goto(book());
  await expect(page.getByText('No one has signed yet. The first line is yours.')).toBeVisible();
});

test('signing sends what was typed and shows that the entry waits for approval', async ({ page }) => {
  await entries(page, [ada]);
  let sent = '';
  await page.route(`${site.guestbook}/sign`, (route) => {
    sent = route.request().postData() ?? '';
    return route.fulfill({ status: 201, json: { ok: true }, headers: CORS });
  });
  await page.goto(book());
  await fill(page);
  await page.getByRole('button', { name: 'Sign the book' }).click();
  await expect(page.getByText(THANKS)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign the book' }), 'the form is put away').toBeHidden();
  expect(sent).toContain('Lovely camp.');
});

test('a field the worker turns away says why beside it', async ({ page }) => {
  await entries(page, [ada]);
  await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 400, json: { errors: { site: 'A site is a web address, such as example.com.' } }, headers: CORS }));
  await page.goto(book());
  await fill(page);
  await page.getByLabel('Your site').fill('not a site');
  await page.getByRole('button', { name: 'Sign the book' }).click();
  await expect(page.getByText('A site is a web address, such as example.com.')).toBeVisible();
  await expect(page.getByLabel('Your site')).toHaveAccessibleDescription('A site is a web address, such as example.com.');
  await expect(page.getByLabel('Your site')).toBeFocused();
});

test('with the worker down, the book says it is closed and puts the form away', async ({ page }) => {
  await page.route(`${site.guestbook}/**`, (route) => route.abort());
  await page.goto(book());
  await expect(page.getByText('The guest book is closed for now. Come back in a while.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign the book' })).toBeHidden();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('a long unbroken entry does not make the page scroll sideways', async ({ page }) => {
    await entries(page, [{ ...ada, name: 'N'.repeat(40), message: 'M'.repeat(500) }]);
    await page.goto(book());
    await expect(page.locator('.entries li')).toHaveCount(1);
    const { content, window } = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, window: document.documentElement.clientWidth }));
    expect(content, `the page is as wide as the window (${window}px)`).toBeLessThanOrEqual(window);
  });
});

test.describe('with JS off', () => {
  test.use({ javaScriptEnabled: false });
  test('the book says reading takes JS, and a signature posted to the worker comes back to the thanks note', async ({ page }) => {
    await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 303, headers: { location: `${book()}#signed` } }));
    await page.goto(book());
    await expect(page.getByText('Reading the book takes JavaScript. You can still sign it.')).toBeVisible();
    await expect(page.getByText(THANKS)).toBeHidden();
    await fill(page);
    await page.getByRole('button', { name: 'Sign the book' }).click();
    await expect(page).toHaveURL(/\/guestbook\/#signed$/);
    await expect(page.getByText(THANKS)).toBeVisible();
  });
});
