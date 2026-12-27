import { expect, test, type Page } from '@playwright/test';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { withoutMarks, script } from '../src/about/script.ts';
import { gardenUrl, open, stopClock, withoutPageTransitions } from './page.ts';

test.use({ viewport: { width: 1280, height: 720 } });

const about = () => gardenUrl({}, undefined, '/about/');
const log = (page: Page) => page.locator('.screen');
const line = (page: Page, text: string) => log(page).locator('p').filter({ hasText: text });

// Finishes the part being typed, or starts the next one.
async function skip(page: Page) {
  await page.mouse.click(200, 60);
  await page.clock.fastForward(100);
}

async function skipTo(page: Page, text: string) {
  for (let skips = 0; skips < 40; skips++) {
    if ((await log(page).innerText()).includes(text)) return;
    await skip(page);
  }
  throw new Error(`the page never typed "${text}"`);
}

test('from the garden the page types its lines, and after the last one the garden dissolves in', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector('.dissolve')) document.documentElement.dataset.dissolved = '';
    }).observe(document, { childList: true, subtree: true });
  });
  await page.clock.install();
  await open(page, { time: 'night' });
  await page.locator('a[data-object="about"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/about/');
  await skipTo(page, 'Well. This is awkward.');
  await expect(line(page, 'Oh. Hello.'), 'the first line stays above the second').toBeInViewport();
  await page.getByText('credits').click();
  await skipTo(page, 'do something else instead.');
  for (let ms = 0; ms < 3000; ms += 100) await page.clock.fastForward(100);
  await expect(log(page), 'the script is over').toHaveAttribute('data-beat', String(script.length));
  await expect(page.locator('html'), 'the page waits for a visitor who reads the credits').not.toHaveClass(/leaving/);
  await page.getByText('credits').click();
  await expect(page.locator('html')).toHaveClass(/leaving/);
  await page.locator('html').evaluate((html) => html.getAnimations().forEach((fade) => fade.finish()));
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.locator('html'), 'the garden opens with its blocks').toHaveAttribute('data-dissolved', '');
});

test('where the browser cannot animate from page to page, the garden fades to dark before the page opens', async ({ page }) => {
  await withoutPageTransitions(page);
  await page.clock.install();
  await open(page, { time: 'day' });
  // An empty answer keeps the browser on the garden, so the last thing it shows before the page can be looked at.
  let asked = false;
  await page.route('**/about/', (route) => {
    asked = true;
    return route.fulfill({ status: 204 });
  });
  const brightest = async () => decodePNG(await page.screenshot()).d.reduce((most, value, i) => (i % 4 < 3 ? Math.max(most, value) : most), 0);
  expect(await brightest(), 'the garden by day').toBeGreaterThan(200);
  await page.locator('a[data-object="about"]').focus();
  await page.keyboard.press('Enter');
  const fade = page.locator('.fade-to-about');
  await fade.evaluate((cover) => {
    const [darkening] = cover.getAnimations();
    darkening!.pause();
    darkening!.currentTime = 420;
  });
  const partway = await brightest();
  expect(partway, 'the brightest pixel partway').toBeGreaterThan(60);
  expect(partway, 'the brightest pixel partway').toBeLessThan(200);
  await fade.evaluate((cover) => cover.getAnimations()[0]!.finish());
  await expect.poll(() => asked, { message: 'the browser asks for the page' }).toBe(true);
  expect(await brightest(), 'the brightest pixel by then').toBeLessThan(20);
  await page.clock.fastForward(5000);
  expect(await brightest(), 'the page never came, so the garden comes back').toBeGreaterThan(200);
});

test('Space, the right arrow and a click each finish the part being typed, but not from the footer', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await page.clock.fastForward(100);
  await page.keyboard.press('Space');
  await expect(log(page)).toContainText('Oh. Hello.');
  await page.keyboard.down('Space');
  await page.clock.fastForward(100);
  await page.keyboard.down('Space');
  await expect(log(page), 'a key held down skips once').not.toContainText('Well');
  await page.keyboard.up('Space');
  await page.keyboard.press('ArrowRight');
  await expect(log(page)).toContainText('For you.');
  await skip(page);
  await log(page).click();
  await expect(log(page)).toContainText('to learn about me.');
  await skip(page);
  await page.getByText('credits').press('Space');
  await expect(page.getByText('CC BY 4.0')).toBeVisible();
  await expect(log(page)).not.toContainText('Who am I');
});

test('the log starts at the top, scrolls once it reaches the middle of the window, and starts again from the top once it clears', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await skipTo(page, 'Oh. Hello.');
  expect((await line(page, 'Oh. Hello.').boundingBox())!.y, 'the first line is near the top').toBeLessThan(150);
  await skipTo(page, 'Would you?');
  const box = (await line(page, 'Would you?').boundingBox())!;
  expect(Math.abs(box.y + box.height - 360), 'the newest line ends at the middle').toBeLessThan(10);
  await expect(line(page, 'Oh. Hello.'), 'the first line has scrolled away').not.toBeInViewport();

  await log(page).hover();
  await page.mouse.wheel(0, -2000);
  await expect(line(page, 'Oh. Hello.'), 'a visitor can scroll back').toBeInViewport();
  await skipTo(page, 'It says that about you, too.');
  await expect(line(page, 'Oh. Hello.'), 'and new lines leave them there').toBeInViewport();

  await skip(page);
  await expect(log(page), 'the screen clears').toHaveText('');
  await skipTo(page, 'You are still here.');
  await expect(log(page), 'nothing else is on it').toHaveText('You are still here.');
  expect((await line(page, 'You are still here.').boundingBox())!.y, 'and it types at the top').toBeLessThan(150);
});

test('every character of the script and its glitches is as wide as the next, so a glitch does not change the width of its word', async ({ page }) => {
  await page.goto(about());
  const characters = [...new Set(script.flatMap(({ lines }) => [...withoutMarks(lines.map(({ text }) => text).join(''))]).concat(...'▒░▓█#'))];
  const widths = await log(page).evaluate(async (screen, characters) => {
    const paper = document.createElement('canvas').getContext('2d')!;
    paper.font = `100px ${getComputedStyle(screen).fontFamily}`;
    await document.fonts.load(paper.font, characters.join(''));
    return characters.map((character) => [character, Math.round(paper.measureText(character).width)] as const);
  }, characters);
  expect(widths.filter(([, width]) => width !== widths[0]![1])).toEqual([]);
});

test('no line is wider than a phone', async ({ page }) => {
  await stopClock(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(about());
  await skipTo(page, 'I know the answer');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await skipTo(page, 'no surprise.');
  await expect(line(page, 'no surprise.')).toBeInViewport({ ratio: 1 });
  const newest = (await line(page, 'no surprise.').boundingBox())!;
  await page.getByText('credits').click();
  await expectCredits(page);
  const credits = (await page.locator('footer ul').boundingBox())!;
  expect((await line(page, 'no surprise.').boundingBox())!.y, 'opening the credits moves no line').toBe(newest.y);
  expect(credits.y, 'the credits open below the newest line').toBeGreaterThanOrEqual(newest.y + newest.height);
  await page.setViewportSize({ width: 480, height: 270 });
  expect((await page.locator('footer ul').boundingBox())!.y, 'and in a low window they keep to its lower half').toBeGreaterThanOrEqual(135);
});

async function expectCredits(page: Page) {
  for (const licence of ['CC BY 4.0', 'CC BY 3.0']) await expect(page.getByText(licence)).toBeVisible();
}

async function expectWholeScript(page: Page) {
  const transcript = page.locator('.transcript');
  for (const { text } of script.flatMap(({ lines }) => lines)) await expect(transcript.getByText(withoutMarks(text), { exact: true })).toBeVisible();
  await expect(transcript.getByText('Oh. Hello.'), 'it is on the page, not only in it').toBeInViewport();
  await expect(log(page)).toBeHidden();
}

test.describe('with JS off', () => {
  test.use({ javaScriptEnabled: false });
  test('the page is the whole script', async ({ page }) => {
    await page.goto(about());
    await expectWholeScript(page);
    await page.getByText('credits').click();
    await expectCredits(page);
  });
});

test('when the player never arrives, the page is the whole script', async ({ page }) => {
  let aborted = 0;
  await page.route(/\/_astro\/.*\.js$/, (route) => {
    aborted++;
    return route.abort();
  });
  await page.goto(about());
  expect(aborted, 'scripts the page asked for and never got').toBeGreaterThan(0);
  await expectWholeScript(page);
});

test.describe('under reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the page is the whole script, and stays', async ({ page }) => {
    await page.goto(about());
    await expectWholeScript(page);
    await expect(page.locator('.log'), 'nothing plays, so nothing ends').toHaveCount(0);
  });
});
