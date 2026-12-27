import { expect, test, type Page } from '@playwright/test';
import { browser } from '../playwright.config.ts';
import { decodePNG } from '../scripts/pixel/lib.mjs';
import { gardenUrl, stopClock } from './page.ts';

// CI has no graphics card, so draw in software everywhere. The page turns that down, so most checks hide it from the page.
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { ...browser, args: ['--use-angle=swiftshader'] } });

const FLAT_BACKGROUND_GREEN = 0x0f;

const PAST_THE_STATIC_MS = 1500;

const hideTheSoftware = (page: Page) =>
  page.addInitScript(() => {
    const getExtension: (name: string) => unknown = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (this: WebGL2RenderingContext, name: string) {
      return name === 'WEBGL_debug_renderer_info' ? null : getExtension.call(this, name);
    } as WebGL2RenderingContext['getExtension'];
  });

async function openAtTheSecondLine(page: Page) {
  await stopClock(page);
  await page.goto(gardenUrl({}, undefined, '/about/'));
  await page.evaluate(() => document.fonts.ready);
  await page.clock.fastForward(100);
  await page.clock.fastForward(PAST_THE_STATIC_MS);
  const log = page.locator('.screen');
  await page.mouse.click(640, 150);
  await expect(log).toHaveText('Oh. Hello.');
  await page.mouse.click(640, 150);
  await page.clock.fastForward(100);
  await page.mouse.click(640, 150);
  await page.clock.fastForward(100);
  await expect(log).toContainText('Well. This is awkward.');
}

async function picture(page: Page, clip?: { x: number; y: number; width: number; height: number }) {
  const { w, d } = decodePNG(await page.screenshot({ clip }));
  const green = (x: number, y: number) => d[(y * w + x) * 4 + 1]!;
  const average = (left: number, top: number, width: number, height: number) => {
    let sum = 0;
    for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) sum += green(x, y);
    return sum / (width * height);
  };
  const lit = (left: number, top: number, width: number, height: number) => {
    const pixels: { x: number; y: number }[] = [];
    for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) if (green(x, y) > 80) pixels.push({ x, y });
    expect(pixels.length, 'lit pixels where the first line is').toBeGreaterThan(100);
    return pixels;
  };
  return { average, lit };
}

async function riseOfTheFirstLine(page: Page) {
  const box = (await page.locator('.screen span').first().boundingBox())!;
  const lit = (await picture(page)).lit(Math.round(box.x) - 15, Math.round(box.y) - 10, Math.round(box.width) + 30, Math.round(box.height) + 20);
  const start = Math.min(...lit.map((p) => p.x));
  const end = Math.max(...lit.map((p) => p.x));
  const foot = (from: number, to: number) => Math.max(...lit.filter((p) => p.x >= from && p.x <= to).map((p) => p.y));
  return foot(start, start + 8) - foot(end - 4, end);
}

test('the tube bows the lines, and is lit from bright to dark but no brighter than the flat page on average', async ({ page }) => {
  await hideTheSoftware(page);
  await openAtTheSecondLine(page);
  expect(await riseOfTheFirstLine(page)).toBeGreaterThanOrEqual(2);
  const { average } = await picture(page);
  const reflection = average(280, 0, 100, 40);
  const corner = average(1230, 670, 50, 50);
  expect(corner, 'the darkest corner, which has no black border').toBeGreaterThan(3);
  expect(reflection - corner, 'the reflection against that corner').toBeGreaterThan(10);
  const roundTheLines: [left: number, top: number, width: number, height: number][] = [[0, 0, 1280, 80], [640, 80, 640, 190], [0, 270, 1280, 370]];
  let [light, area] = [0, 0];
  for (const [left, top, width, height] of roundTheLines) {
    light += average(left, top, width, height) * width * height;
    area += width * height;
  }
  expect(Math.abs(light / area - FLAT_BACKGROUND_GREEN), 'the empty glass against the flat page').toBeLessThan(2.5);
});

test('where WebGL is drawn in software, the page is flat', async ({ page }) => {
  await openAtTheSecondLine(page);
  expect(await riseOfTheFirstLine(page)).toBe(0);
});

test('without WebGL the page is flat', async ({ page }) => {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
      return kind === 'webgl2' ? null : getContext.call(this, kind, options);
    } as typeof getContext;
  });
  await openAtTheSecondLine(page);
  expect(await riseOfTheFirstLine(page)).toBe(0);
});

test('where the browser cannot tell a font\'s baseline, as in Firefox before 116, the page is flat', async ({ page }) => {
  await hideTheSoftware(page);
  await page.addInitScript(() => Reflect.deleteProperty(TextMetrics.prototype, 'fontBoundingBoxAscent'));
  await openAtTheSecondLine(page);
  expect(await riseOfTheFirstLine(page)).toBe(0);
});

test('in a window too wide for the graphics card to take at twice its size, the tube still shows the words', async ({ page }) => {
  await page.setViewportSize({ width: 8400, height: 300 });
  await hideTheSoftware(page);
  await openAtTheSecondLine(page);
  await expect(page.locator('canvas')).toBeVisible();
  (await picture(page, { x: 0, y: 0, width: 600, height: 200 })).lit(0, 0, 600, 200);
});

test('when the browser takes the WebGL away, the flat page takes over', async ({ page }) => {
  await hideTheSoftware(page);
  await openAtTheSecondLine(page);
  expect(await riseOfTheFirstLine(page)).toBeGreaterThanOrEqual(2);
  await page.locator('canvas').evaluate((tube: HTMLCanvasElement) => tube.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect.poll(() => riseOfTheFirstLine(page)).toBe(0);
});

test('when drawing the tube fails, as it could in an old browser, the flat page takes over', async ({ page }) => {
  await hideTheSoftware(page);
  await openAtTheSecondLine(page);
  expect(await riseOfTheFirstLine(page)).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => {
    CanvasRenderingContext2D.prototype.fillText = () => {
      throw new Error('This browser cannot draw the text.');
    };
  });
  await page.mouse.click(640, 150);
  await page.clock.fastForward(100).catch(() => {});
  expect(await riseOfTheFirstLine(page)).toBe(0);
});
