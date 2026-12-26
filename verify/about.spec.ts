import { expect, test, type Page } from '@playwright/test';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { withoutMarks, script } from '../src/about/script.ts';
import { gardenUrl, settled, stopClock, withoutPageTransitions } from './page.ts';

test.use({ viewport: { width: 1280, height: 720 } });

// The page fades for 900 ms of real time before it goes to the garden.
const FADE_OUT_MS = 1200;

const about = () => gardenUrl({}, undefined, '/about/');
const log = (page: Page) => page.locator('.screen');
const line = (page: Page, text: string) => log(page).locator('p').filter({ hasText: text });

async function runUntil(page: Page, text: string) {
  for (let ms = 0; ms < 120_000; ms += 50) {
    if ((await log(page).innerText()).includes(text)) return;
    await page.clock.runFor(50);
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
  await page.goto(gardenUrl({ time: 'night' }));
  await settled(page);
  await page.locator('a[data-object="about"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/about/');
  await runUntil(page, 'Well. This is awkward.');
  await expect(line(page, 'Oh. Hello.'), 'the first line stays above the second').toBeInViewport();
  await runUntil(page, 'do something else instead.');
  await page.getByText('credits').click();
  await page.clock.runFor(4000);
  await page.waitForTimeout(FADE_OUT_MS);
  await expect(page.getByText('CC BY 4.0'), 'the page waits for a visitor who reads the credits').toBeVisible();
  await page.getByText('credits').click();
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.locator('html'), 'the garden opens with its blocks').toHaveAttribute('data-dissolved', '');
});

test('where the browser cannot animate from page to page, the garden fades to dark before the page opens', async ({ page }) => {
  await withoutPageTransitions(page);
  await page.goto(gardenUrl({ time: 'day' }));
  await settled(page);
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
  await fade.evaluate((cover) => cover.getAnimations()[0]!.play());
  await expect.poll(() => asked, { message: 'the browser asks for the page' }).toBe(true);
  expect(await brightest(), 'the brightest pixel by then').toBeLessThan(20);
  await expect.poll(brightest, { message: 'the page never came, so the garden comes back' }).toBeGreaterThan(200);
});

test('Space, the right arrow and a click each finish the part being typed, but not from the footer', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await runUntil(page, 'Oh');
  await page.keyboard.down('Space');
  await expect(log(page)).toContainText('Oh. Hello.');
  await runUntil(page, 'Well');
  await page.keyboard.down('Space');
  await expect(log(page), 'a key held down finishes one part').not.toContainText('Well.');
  await page.keyboard.up('Space');
  await page.keyboard.press('ArrowRight');
  await expect(log(page)).toContainText('For you.');
  await runUntil(page, 'You have');
  await log(page).click();
  await expect(log(page)).toContainText('to learn about me.');
  await runUntil(page, 'Who am');
  await page.getByText('credits').press('Space');
  await expect(page.getByText('CC BY 4.0')).toBeVisible();
  await expect(log(page)).not.toContainText('Who am I');
});

test('a skip just before the screen clears leaves the finished lines up to be read, and a second one moves on', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await runUntil(page, 'It says so');
  await page.keyboard.press('Space');
  await page.clock.runFor(1000);
  await expect(log(page)).toContainText('It says that about you, too.');
  await page.keyboard.press('Space');
  await page.clock.runFor(100);
  await expect(log(page)).toHaveText('');
});

test('the log starts at the top, and scrolls once it reaches the middle of the window', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await runUntil(page, 'Oh. Hello.');
  expect((await line(page, 'Oh. Hello.').boundingBox())!.y, 'the first line is near the top').toBeLessThan(150);
  await runUntil(page, 'Would you?');
  const box = (await line(page, 'Would you?').boundingBox())!;
  expect(Math.abs(box.y + box.height - 360), 'the newest line ends at the middle').toBeLessThan(10);
  await expect(line(page, 'Oh. Hello.'), 'the first line has scrolled away').not.toBeInViewport();

  await log(page).hover();
  await page.mouse.wheel(0, -2000);
  await expect(line(page, 'Oh. Hello.'), 'a visitor can scroll back').toBeInViewport();
  await page.clock.runFor(3000);
  await expect(line(page, 'Oh. Hello.'), 'and new lines leave them there').toBeInViewport();
});

test('the screen clears for five seconds, then starts again from the top', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await runUntil(page, 'It says that about you, too.');
  while ((await log(page).innerText()).trim()) await page.clock.runFor(50);
  let blank = 0;
  for (; !(await log(page).innerText()).trim(); blank += 50) await page.clock.runFor(50);
  expect(Math.abs(blank - 5000), 'the screen stays empty for five seconds').toBeLessThan(150);
  await runUntil(page, 'You are still here.');
  await expect(log(page), 'nothing else is on it').toHaveText('You are still here.');
  expect((await line(page, 'You are still here.').boundingBox())!.y, 'and it types at the top').toBeLessThan(150);
});

test('one glitch takes its sentence with it, one gives its word back, and the system line fades away', async ({ page }) => {
  await stopClock(page);
  await page.goto(about());
  await runUntil(page, 'It is ▒');
  await runUntil(page, 'I could');
  await expect(line(page, 'I know the answer')).toHaveText('I know the answer to one of those.');
  await runUntil(page, 'My hobb▒');
  await page.clock.runFor(600);
  const widths = new Set<number>();
  const mending = page.locator('.noise').filter({ hasText: /^.{8}$/ });
  while (await mending.count()) {
    widths.add(Math.round((await mending.boundingBox())!.width));
    await page.clock.runFor(50);
  }
  expect(widths.size, 'the word keeps its width while it mends').toBe(1);
  await runUntil(page, 'But that');
  await expect(line(page, 'My interests.')).toHaveText('My interests. My hobbies.');

  await runUntil(page, '[Apology complete.]');
  const seen: number[] = [];
  const system = page.locator('.system');
  while (await system.count()) {
    seen.push(Number(await system.evaluate((el) => getComputedStyle(el).opacity)));
    await page.clock.runFor(50);
  }
  const blinks = seen.filter((opacity, i) => opacity === 0 && seen[i + 1] === 1).length;
  expect(blinks, 'it blinks twice').toBe(2);
  expect(seen.slice(-8), 'then it fades').toEqual(seen.slice(-8).sort((a, b) => b - a));
  expect(seen.some((opacity) => opacity > 0.3 && opacity < 0.7)).toBe(true);
  await runUntil(page, 'However');
  await runUntil(page, 'do something else instead.');
});

test('no line is wider than a phone', async ({ page }) => {
  await stopClock(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(about());
  await runUntil(page, 'It is ▒');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await runUntil(page, 'no surprise.');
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
    await stopClock(page);
    await page.goto(about());
    await expectWholeScript(page);
    await page.clock.runFor(180_000);
    await page.waitForTimeout(FADE_OUT_MS);
    await expectWholeScript(page);
    expect(new URL(page.url()).pathname).toBe('/about/');
  });
});
