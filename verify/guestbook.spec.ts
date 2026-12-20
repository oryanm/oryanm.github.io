import { expect, test, type Page } from '@playwright/test';
import { site } from '../src/site.config.ts';
import { answerEntries, CORS, type Entry } from './book.ts';
import { above, drag, NAVIGATION_GRACE_MS, objectAt, spots } from './garden.ts';
import { gardenUrl, open, stopClock } from './page.ts';

const DAY = { time: 'day', weather: 'clear' };
const home = () => gardenUrl(DAY);
const book = () => gardenUrl(DAY, undefined, '/guestbook/');
const THANKS = "Thanks for signing! Your entry shows here once it's approved.";
const CLOSED = 'The guest book is closed for now. Come back in a while.';
// The chunk that src/components/guestbook/book.ts builds to.
const BOOK_CODE = /\/_astro\/book\.[\w-]+\.js$/;

const ada: Entry = { id: 2, name: 'Ada', message: 'Lovely camp.\nThe frog says hi.', signedAt: '2026-12-18T10:00:00.000Z' };
const mallory: Entry = { id: 1, name: 'Mallory', message: 'I tried <b>x</b> here', signedAt: '2026-12-01T10:00:00.000Z' };
const many = (n: number): Entry[] =>
  Array.from({ length: n }, (_, i) => ({ ...ada, id: n - i, name: `Guest ${i + 1}`, message: `Entry number ${i + 1}, signed on a long winter evening by the fire.` }));

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Guest book' });
const mailbox = (page: Page) => page.locator('.object[data-object="guestbook"]');
const signButton = (page: Page) => page.getByRole('button', { name: 'Sign the book' });
const closeMark = (page: Page) => page.getByRole('link', { name: 'Close the guest book' });
const fill = async (page: Page) => {
  await page.getByLabel('Name').fill('Ada');
  await page.getByLabel('Message').fill('Lovely camp.');
};

async function pressMailbox(page: Page) {
  const p = await above(page, 'guestbook', 30);
  await page.mouse.click(p.x, p.y);
}

const besideBook = async (page: Page) => Math.floor((await dialog(page).locator('.book').boundingBox())!.x) - 8;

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
  ['the close mark', (page: Page) => closeMark(page).click()],
  ['Enter on the close mark', (page: Page) => closeMark(page).press('Enter')],
  ['a click on the garden beside the book', async (page: Page) => page.mouse.click(await besideBook(page), 400)],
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

for (const [where, to] of [
  ['at its home, under the book', null],
  ['in the meadow, beside the book', spots.meadow],
] as const) {
  test(`a double click on the mailbox ${where} opens the book once, and one Back shuts it`, async ({ page }) => {
    await answerEntries(page, [ada]);
    await open(page, DAY);
    if (to) await drag(page, 'guestbook', to);
    const p = await above(page, 'guestbook', 30);
    await page.mouse.dblclick(p.x, p.y);
    await expect(page).toHaveURL(book());
    await expect(dialog(page)).toBeVisible();
    const box = (await dialog(page).locator('.book').boundingBox())!;
    const under = p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height;
    expect(under, `the mailbox is ${where}`).toBe(!to);
    await page.goBack();
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(home());
  });
}

test.describe('in a window the garden scrolls in', () => {
  test.use({ viewport: { width: 800, height: 1000 } });
  test('a double click on the mailbox under the close mark opens the book and leaves it open', async ({ page }) => {
    await answerEntries(page, [ada]);
    await page.goto(book());
    const box = (await closeMark(page).boundingBox())!;
    const mark = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await open(page, DAY);
    await drag(page, 'guestbook', spots.byBackWall);
    const p = await above(page, 'guestbook', 30);
    await page.locator('.pan').evaluate((pan, by) => pan.scrollBy(by.x, by.y), { x: p.x - mark.x, y: p.y - mark.y });
    expect(await objectAt(page, mark), 'the mailbox is under where the close mark shows').toBe('guestbook');
    await page.mouse.dblclick(mark.x, mark.y);
    await expect(page).toHaveURL(book());
    await expect(dialog(page)).toBeVisible();
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-close]') !== null, mark), 'the second click landed on the close mark').toBe(true);
    await page.goBack();
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL(home());
  });
});

test("the book opens before its code arrives, and Back then shuts it and gives the garden back its title", async ({ page }) => {
  await answerEntries(page, [ada]);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(BOOK_CODE, async (route) => {
    await held;
    await route.continue();
  });
  await open(page, DAY);
  await pressMailbox(page);
  await expect(dialog(page)).toBeVisible();
  await page.goBack();
  const arrived = page.waitForResponse(BOOK_CODE);
  release();
  await arrived;
  await expect(page).toHaveURL(home());
  await expect(dialog(page)).toBeHidden();
  await expect(page).toHaveTitle('The camp in the clearing');
});

test("when the book's code fails to load, the mailbox still opens the book, as the page the server draws", async ({ page }) => {
  await answerEntries(page, [ada]);
  await open(page, DAY);
  let reloaded = false;
  page.on('request', (r) => (reloaded ||= r.isNavigationRequest()));
  await page.route(BOOK_CODE, (route) => (reloaded ? route.continue() : route.abort()));
  await page.evaluate(() => ((window as unknown as { same: boolean }).same = true));
  await pressMailbox(page);
  // The page loads afresh. Unlike a polled evaluate, waitForFunction lives through the navigation.
  await page.waitForFunction(() => !('same' in window));
  await expect(page).toHaveURL(book());
  await expect(dialog(page).locator('.entries li')).toHaveText([/Lovely camp\./]);
  await expect(signButton(page)).toBeVisible();
});

test("when the book's code fails to load after the form is begun, the book stays open with the words in it", async ({ page }) => {
  await answerEntries(page, [ada]);
  let fail = () => {};
  const failing = new Promise<void>((resolve) => (fail = resolve));
  await page.route(BOOK_CODE, async (route) => {
    await failing;
    await route.abort();
  });
  await open(page, DAY);
  await pressMailbox(page);
  await fill(page);
  const reloaded = page.waitForRequest((r) => r.isNavigationRequest(), { timeout: NAVIGATION_GRACE_MS }).then(() => true, () => false);
  fail();
  expect(await reloaded, 'the page does not load afresh').toBe(false);
  await expect(page).toHaveURL(book());
  await expect(page.getByLabel('Message')).toHaveValue('Lovely camp.');
  await expect(signButton(page)).toBeVisible();
});

test('a read that fails after a later one has answered leaves the entries and the form', async ({ page }) => {
  let fail = () => {};
  const failing = new Promise<void>((resolve) => (fail = resolve));
  let reads = 0;
  await page.route(`${site.guestbook}/entries`, async (route) => {
    if (++reads > 1) return route.fulfill({ json: { entries: [ada] }, headers: CORS });
    await failing;
    await route.abort();
  });
  await open(page, DAY);
  await pressMailbox(page);
  await expect.poll(() => reads).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(home());
  await pressMailbox(page);
  await expect(dialog(page).locator('.entries li')).toHaveText([/Lovely camp\./]);
  const failed = page.waitForEvent('requestfailed', (r) => r.url() === `${site.guestbook}/entries`);
  fail();
  await failed;
  await expect(page.getByText(CLOSED)).toBeHidden();
  await expect(dialog(page).locator('.entries li')).toHaveText([/Lovely camp\./]);
  await expect(signButton(page)).toBeVisible();
});

test('each opening reads the entries afresh, and brings back a form that a failed read put away', async ({ page }) => {
  await page.route(`${site.guestbook}/entries`, (route) => route.abort());
  await open(page, DAY);
  const reopen = async () => {
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(home());
    await pressMailbox(page);
  };
  await pressMailbox(page);
  await expect(page.getByText(CLOSED)).toBeVisible();
  await expect(signButton(page)).toBeHidden();

  await answerEntries(page, [ada]);
  await reopen();
  await expect(dialog(page).locator('.entries li')).toHaveText([/Lovely camp\./]);
  await expect(page.getByText(CLOSED)).toBeHidden();
  await expect(signButton(page), 'the form is back').toBeVisible();

  await answerEntries(page, [{ ...ada, id: 3, name: 'Grace', message: 'Left a log on the fire.' }, ada]);
  await reopen();
  await expect(dialog(page).locator('.entries li'), 'an entry approved since the last opening shows').toHaveText([/Left a log/, /Lovely camp\./]);
});

test('a signature the worker never answers frees the button, keeps the words, and says it may not have arrived', async ({ page }) => {
  await stopClock(page);
  await answerEntries(page, [ada]);
  let reached = () => {};
  const sent = new Promise<void>((resolve) => (reached = resolve));
  await page.route(`${site.guestbook}/sign`, () => reached());
  await page.goto(book());
  await fill(page);
  await signButton(page).click();
  await sent;
  await expect(signButton(page)).toBeDisabled();
  await page.clock.fastForward(60_000);
  await expect(page.getByText('The guest book took too long to answer, so your entry may not have arrived.')).toBeVisible();
  await expect(signButton(page)).toBeEnabled();
  await expect(page.getByLabel('Message')).toHaveValue('Lovely camp.');
});

test('resting the pointer on the mailbox prerenders no second garden, as it does the man\'s page', async ({ page, context }) => {
  const prerendered: string[] = [];
  context.on('request', (r) => {
    if (/prerender/.test(r.headers()['sec-purpose'] ?? '')) prerendered.push(new URL(r.url()).pathname);
  });
  await open(page, DAY);
  // Chrome prerenders a link the pointer rests on for 200 ms.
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
  await expect(rows.last().locator('.message'), 'markup in a message shows as the characters typed').toHaveText('I tried <b>x</b> here');
  await expect(rows.locator('b')).toHaveCount(0);
  expect(await focusInBook(page)).toBe(true);

  await closeMark(page).click();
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
  const why = 'Sign with a name of up to 40 characters.';
  await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 400, json: { errors: { name: why } }, headers: CORS }));
  await page.goto(book());
  await fill(page);
  await signButton(page).click();
  await expect(page.getByText(why)).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveAccessibleDescription(why);
  await expect(page.getByLabel('Name')).toBeFocused();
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
    const signed = `${new URL(book()).origin}/guestbook/#signed`;
    await page.route(`${site.guestbook}/sign`, (route) => route.fulfill({ status: 303, headers: { location: signed } }));
    await page.goto(book());
    const width = await besideBook(page);
    await page.goto(home());
    const bare = await strip(page, width);
    await page.goto(book());
    await expect(dialog(page)).toBeVisible();
    await expect(page.getByText('Reading the book takes JavaScript. You can still sign it.')).toBeVisible();
    await expect(closeMark(page)).toHaveAttribute('href', '/');
    await gardenShowsDimmed(page, width, bare);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !document.activeElement?.closest('.stage')), 'Tab never reaches the garden behind the book').toBe(true);
    }

    await expect(page.getByText(THANKS)).toBeHidden();
    await fill(page);
    await signButton(page).click();
    await expect(page).toHaveURL(signed);
    await expect(page.getByText(THANKS)).toBeVisible();
  });
});
