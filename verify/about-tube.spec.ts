import { expect, test, type Page } from '@playwright/test';
import { browser } from '../playwright.config.ts';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { gardenUrl, stopClock } from './page.ts';

// CI has no graphics card. There Chrome draws WebGL in software, only when told to, and the page turns a slow WebGL down.
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { ...browser, args: ['--enable-unsafe-swiftshader'] } });

const FLAT_GREEN = 0x0f; // of the flat page's background

const withWebGL = (page: Page, webgl: 'any' | 'none') =>
  page.addInitScript((webgl) => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
      if (kind === 'webgl2' && webgl === 'none') return null;
      return getContext.call(this, kind, { ...options, failIfMajorPerformanceCaveat: false });
    } as typeof getContext;
  }, webgl);

// A click finishes a line, and the next one starts the line after it. Typing it all out is slow without a graphics card.
async function openAtTheSecondLine(page: Page) {
  await stopClock(page);
  await page.goto(gardenUrl({}, undefined, '/about/'));
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(100);
  await page.clock.fastForward(1500); // past the static
  const log = page.locator('.screen');
  await page.mouse.click(640, 600);
  await expect(log).toHaveText('Oh. Hello.');
  await page.mouse.click(640, 600);
  await page.clock.runFor(100);
  await page.mouse.click(640, 600);
  await page.clock.runFor(100);
  await expect(log).toContainText('Well. This is awkward.');
}

async function picture(page: Page) {
  const { w, d } = decodePNG(await page.screenshot());
  const green = (x: number, y: number) => d[(y * w + x) * 4 + 1]!;
  const average = (left: number, top: number, width: number, height: number) => {
    let sum = 0;
    for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) sum += green(x, y);
    return sum / (width * height);
  };
  return { green, average };
}

// How many pixels higher the end of the first line sits than its start.
async function rise(page: Page) {
  const box = (await page.locator('.screen span').first().boundingBox())!;
  const { green } = await picture(page);
  const lit: { x: number; y: number }[] = [];
  for (let y = Math.round(box.y) - 10; y < box.y + box.height + 10; y++) {
    for (let x = Math.round(box.x) - 15; x < box.x + box.width + 15; x++) if (green(x, y) > 80) lit.push({ x, y });
  }
  expect(lit.length, 'lit pixels where the first line is').toBeGreaterThan(100);
  const start = Math.min(...lit.map((p) => p.x));
  const end = Math.max(...lit.map((p) => p.x));
  const foot = (from: number, to: number) => Math.max(...lit.filter((p) => p.x >= from && p.x <= to).map((p) => p.y));
  return foot(start, start + 8) - foot(end - 4, end);
}

test('the tube bows the lines, and is lit from bright to dark but no brighter than the flat page on average', async ({ page }) => {
  await withWebGL(page, 'any');
  await openAtTheSecondLine(page);
  expect(await rise(page)).toBeGreaterThanOrEqual(2);
  const { average } = await picture(page);
  const reflection = average(640, 0, 100, 40);
  const corner = average(1230, 670, 50, 50);
  expect(corner, 'the darkest corner, which has no black border').toBeGreaterThan(3);
  expect(reflection - corner, 'the reflection against that corner').toBeGreaterThan(10);
  expect(Math.abs((average(0, 300, 1280, 340) + average(640, 0, 640, 300)) / 2 - FLAT_GREEN), 'the empty glass against the flat page').toBeLessThan(2.5);
});

test('without WebGL the page is flat', async ({ page }) => {
  await withWebGL(page, 'none');
  await openAtTheSecondLine(page);
  expect(await rise(page)).toBe(0);
});

test('when the browser takes the WebGL away, the flat page takes over', async ({ page }) => {
  await withWebGL(page, 'any');
  await openAtTheSecondLine(page);
  expect(await rise(page)).toBeGreaterThanOrEqual(2);
  await page.locator('canvas').evaluate((tube: HTMLCanvasElement) => tube.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect.poll(() => rise(page)).toBe(0);
});
