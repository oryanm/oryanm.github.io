import { expect, test, type Page } from '@playwright/test';
import { site } from '../src/site.config.ts';
import { answerEntries, CORS, type Entry } from './book.ts';
import { above, drag, spots } from './garden.ts';
import { gardenUrl, open } from './page.ts';

// The garden by day in clear weather, so the dim round the book is measured against the same light each time.
const DAY = { time: 'day', weather: 'clear' };
const home = () => gardenUrl(DAY);
const book = () => gardenUrl(DAY, undefined, '/guestbook/');
const THANKS = "Thanks for signing! Your entry shows here once it's approved.";

const ada: Entry = { id: 2, name: 'Ada', message: 'Lovely camp.\nThe frog says hi.', site: 'https://ada.example/', signedAt: '2026-12-18T10:00:00.000Z' };
const mallory: Entry = { id: 1, name: 'Mallory', message: 'I tried <b>x</b> here', site: 'javascript:alert(1)', signedAt: '2026-12-01T10:00:00.000Z' };
const many = (n: number): Entry[] =>
  Array.from({ length: n }, (_, i) => ({ ...ada, id: n - i, name: `Guest ${i + 1}`, message: `Entry number ${i + 1}, signed on a long winter evening by the fire.` }));

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Guest book' });
const mailbox = (page: Page) => page.locator('.object[data-object="guestbook"]');
const signButton = (page: Page) => page.getByRole('button', { name: 'Sign the book' });
const fill = async (page: Page) => {
  await page.getByLabel('Name').fill('Ada');
  await page.getByLabel('Message').fill('Lovely camp.');
};

async function pressMailbox(page: Page) {
  const p = await above(page, 'guestbook', 30);
  await page.mouse.click(p.x, p.y);
}

// The width of the window's strip left of the open book.
const besideBook = async (page: Page) => Math.floor((await dialog(page).locator('.book').boundingBox())!.x) - 8;

// How a strip at the window's left edge looks: how many colours it has, and how bright it is on average.
async function strip(page: Page, width: number) {
  const png = await page.screenshot({ clip: { x: 0, y: 0, width, height: page.viewportSize()!.height } });
  return page.evaluate(async (b64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    g.drawImage(bitmap, 0, 0);
    const d = g.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const colours = new Set<number>();
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      colours.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
      sum += d[i]! + d[i + 1]! + d[i + 2]!;
    }
    return { colours: colours.size, brightness: sum / (d.length / 4) / 3 };
  }, png.toString('base64'));
}

async function gardenShowsDimmed(page: Page, width: number, bare: { brightness: number }) {
  const behind = await strip(page, width);
  expect(behind.colours, 'the garden shows round the book, not a flat cover').toBeGreaterThan(200);
  expect(behind.brightness, `the garden round the book is dimmed (${behind.brightness.toFixed(0)} against ${bare.brightness.toFixed(0)} bare)`).toBeLessThan(bare.brightness * 0.65);
}

const focusInBook = (page: Page) => dialog(page).evaluate((d) => d.contains(document.activeElement));

test('a short press on the mailbox opens the book over the dimmed garden at /guestbook/, without reloading, and Back shuts it', async ({ page }) => {
  await answerEntries(page, [ada]);
  await open(page, DAY);
  await page.evaluate(() => ((window as unknown as { same: boolean }).same = true));
  await pressMailbox(page);
  await expect(dialog(page)).toBeVisible();
  await expect(page).toHaveURL(book());
  await expect(page).toHaveTitle('Guest book');
  await expect(dialog(page).locator('.entries li')).toHaveText([/Lovely camp\./]);
  const same = () => page.evaluate(() => (window as unknown as { same?: boolean }).same);
  expect(await same(), 'the garden is the page it was, not a fresh load').toBe(true);
  expect(await focusInBook(page), 'focus moves into the book').toBe(true);
  // the same strip of window with the book hidden, from the page's own garden
  const width = await besideBook(page);
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('dialog[data-book]')!.style.setProperty('visibility', 'hidden'));
  const bare = await strip(page, width);
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('dialog[data-book]')!.style.removeProperty('visibility'));
  await gardenShowsDimmed(page, width, bare);

  await page.goBack();
  await expect(dialog(page)).toBeHidden();
  await expect(page).toHaveURL(home());
  await expect(page).toHaveTitle('The camp in the clearing');
  await expect(mailbox(page), 'focus comes back to the mailbox').toBeFocused();
  expect(await same(), 'Back leaves the same garden too').toBe(true);

  await page.goForward();
  await expect(dialog(page), 'Forward opens the book again').toBeVisible();
});

for (const [how, shut] of [
  ['Esc', (page: Page) => page.keyboard.press('Escape')],
  ['the close mark', (page: Page) => page.getByRole('link', { name: 'Close the guest book' }).click()],
  ['a click on the garden beside the book', (page: Page) => page.mouse.click(20, 400)],
] as const) {
  test(`${how} shuts the book and takes the address back to /`, async ({ page }) => {
    await answerEntries(page, [ada]);
    await open(page, DAY);
    await pressMailbox(page);
    await expect(dialog(page)).toBeVisible();
    await shut(page);
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(home());
    await page.goBack();
    expect(page.url(), 'one Back then leaves the garden: shutting the book took its own step in the history back').not.toBe(home());
  });
}

test('resting the pointer on the mailbox prerenders no second garden, as it does the man\'s page', async ({ page, context }) => {
  const prerendered: string[] = [];
  context.on('request', (r) => {
    if (/prerender/.test(r.headers()['sec-purpose'] ?? '')) prerendered.push(new URL(r.url()).pathname);
  });
  await open(page, DAY);
  // Chrome prerenders a link the pointer rests on for 200 ms. The man's page coming after shows it had the time to.
  const rest = async (id: 'guestbook' | 'about') => {
    const p = await above(page, id, 30);
    await page.mouse.move(p.x, p.y);
  };
  await rest('guestbook');
  await page.waitForTimeout(1000);
  await rest('about');
  await expect.poll(() => prerendered, { message: "the man's page is prerendered" }).toContain('/about/');
  expect(prerendered, 'the guest book is not').not.toContain('/guestbook/');
});

test('dragging the mailbox moves it and leaves the book shut', async ({ page }) => {
  await answerEntries(page, [ada]);
  await open(page, DAY);
  await drag(page, 'guestbook', spots.open);
  await expect(dialog(page)).toBeHidden();
  await expect(page).toHaveURL(home());
});

test('/guestbook/ loads with the book open, each entry as the text it was signed with, and its close mark leaves the garden at /', async ({ page }) => {
  await answerEntries(page, [ada, mallory]);
  await page.goto(book());
  await expect(dialog(page)).toBeVisible();
  const rows = dialog(page).locator('.entries li');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Ada');
  const link = rows.first().getByRole('link', { name: 'ada.example' });
  await expect(link).toHaveAttribute('href', 'https://ada.example/');
  await expect(link).toHaveAttribute('rel', 'nofollow ugc noopener');
  await expect(rows.last().getByRole('link'), 'a site that is not a web address is no link').toHaveCount(0);
  await expect(rows.last().locator('.message'), 'markup in a message shows as the characters typed').toHaveText('I tried <b>x</b> here');
  await expect(rows.locator('b')).toHaveCount(0);
  expect(await focusInBook(page)).toBe(true);

  await page.getByRole('link', { name: 'Close the guest book' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page).toHaveURL(home());
  await expect(page).toHaveTitle('The camp in the clearing');
});

test('says so when no one has signed yet', async ({ page }) => {
  await answerEntries(page, []);
  await page.goto(book());
  await expect(page.getByText('No one has signed yet. The first line is yours.')).toBeVisible();
});

test('signing sends what was typed and shows that the entry waits for approval', async ({ page }) => {
  await answerEntries(page, [ada]);
  let sent = '';
  await page.route(`${site.guestbook}/sign`, (route) => {
    sent = route.request().postData() ?? '';
    return route.fulfill({ status: 201, json: { ok: true }, headers: CORS });
  });
  await page.goto(book());
  await fill(page);
  await signButton(page).click();
  await expect(page.getByText(THANKS)).toBeVisible();
  await expect(signButton(page), 'the form is put away').toBeHidden();
  expect(sent).toContain('Lovely camp.');
});

test('a field the worker turns away says why beside it', async ({ page }) => {
  await answerEntries(page, [ada]);
  await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 400, json: { errors: { site: 'A site is a web address, such as example.com.' } }, headers: CORS }));
  await page.goto(book());
  await fill(page);
  await page.getByLabel('Your site').fill('not a site');
  await signButton(page).click();
  await expect(page.getByText('A site is a web address, such as example.com.')).toBeVisible();
  await expect(page.getByLabel('Your site')).toHaveAccessibleDescription('A site is a web address, such as example.com.');
  await expect(page.getByLabel('Your site')).toBeFocused();
});

test('with the worker down, the book says it is closed and puts the form away', async ({ page }) => {
  await page.route(`${site.guestbook}/**`, (route) => route.abort());
  await page.goto(book());
  await expect(page.getByText('The guest book is closed for now. Come back in a while.')).toBeVisible();
  await expect(signButton(page)).toBeHidden();
});

test.describe('with more signatures than fit on a page', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the corners turn through them, with no animation under reduced motion', async ({ page }) => {
    await answerEntries(page, many(40));
    await page.goto(book());
    const rows = dialog(page).locator('.entries li');
    await expect(rows).toHaveCount(40);
    const folio = dialog(page).locator('.folio');
    await expect(folio).toHaveText(/^1 \/ \d+$/);
    const pages = Number((await folio.textContent())!.split('/')[1]);
    expect(pages, 'forty signatures fill more than one page').toBeGreaterThan(1);
    await expect(rows.first()).toBeInViewport();
    await expect(rows.last(), 'the last signature is on a later page').not.toBeInViewport();

    await page.getByRole('button', { name: 'Older signatures' }).click();
    await expect(folio).toHaveText(`2 / ${pages}`);
    await expect(rows.first(), 'the first page has turned away').not.toBeInViewport();
    expect(await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.closest('[data-book]')).length), 'no page-turn animation').toBe(0);
    for (let i = 2; i < pages; i++) await page.getByRole('button', { name: 'Older signatures' }).click();
    await expect(rows.last()).toBeInViewport();
    await page.getByRole('button', { name: 'Newer signatures' }).click();
    await expect(folio).toHaveText(`${pages - 1} / ${pages}`);

    // as Tab does, onto a site link on the next page
    await rows.last().getByRole('link').focus();
    await expect(folio, 'focus on a signature on another page turns the book to that page').toHaveText(`${pages} / ${pages}`);
    await expect(rows.last()).toBeInViewport();
    expect(await dialog(page).locator('.entries').evaluate((ol) => ol.scrollLeft % (ol.clientWidth + parseFloat(getComputedStyle(ol).columnGap))), 'the list stands on a page edge').toBe(0);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the book shows a page at a time, a long entry does not make it scroll sideways, and it can be signed', async ({ page }) => {
    await answerEntries(page, [{ ...ada, name: 'N'.repeat(40), message: 'M'.repeat(500) }, ada]);
    await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 201, json: { ok: true }, headers: CORS }));
    await page.goto(book());
    await expect(dialog(page).locator('.entries li')).toHaveCount(2);
    const width = await dialog(page).evaluate((d) => ({ content: d.scrollWidth, window: d.clientWidth }));
    expect(width.content, `the book is as wide as the window (${width.window}px)`).toBeLessThanOrEqual(width.window);
    const left = (await dialog(page).locator('.left').boundingBox())!;
    expect(left.width, 'one page across').toBeGreaterThan(300);
    expect(left.height, 'a page fits the window').toBeLessThanOrEqual(844);
    await fill(page);
    await signButton(page).tap();
    await expect(page.getByText(THANKS)).toBeVisible();
  });
});

test.describe('with JS off', () => {
  test.use({ javaScriptEnabled: false });
  test('/guestbook/ shows the book open over the garden, keeps the keyboard in it, and a signature comes back to the thanks note', async ({ page }) => {
    await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 303, headers: { location: `${book()}#signed` } }));
    await page.goto(book());
    const width = await besideBook(page);
    await page.goto(home());
    const bare = await strip(page, width);
    await page.goto(book());
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByText('Reading the book takes JavaScript. You can still sign it.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Close the guest book' })).toHaveAttribute('href', '/');
    await gardenShowsDimmed(page, width, bare);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !document.activeElement?.closest('.stage')), 'Tab never reaches the garden behind the book').toBe(true);
    }

    await expect(page.getByText(THANKS)).toBeHidden();
    await fill(page);
    await signButton(page).click();
    await expect(page).toHaveURL(/\/guestbook\/\?[^#]*#signed$/);
    await expect(page.getByText(THANKS)).toBeVisible();
  });
});
