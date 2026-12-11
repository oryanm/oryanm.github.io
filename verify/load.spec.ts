import { expect, test, type Page } from '@playwright/test';
import { gardenUrl, settled, still } from './page.ts';

const MBPS = 20;
const LATENCY_MS = 20;
const SETTLED_WITHIN_MS = 5000;
// The night light eases in over 1.2 s once the page is live.
const STILL_WITHIN_MS = 2000;
// The first frame master shows matches the settled scene in 0.99 of its pixels within this tolerance, while the lamps
// flicker and the sprites move. A day frame matches 0.07 of a night one.
const CHANNEL_TOLERANCE = 24;
const SAME_AT_LEAST = 0.95;

type Box = { x: number; y: number; width: number; height: number };
type Frame = { at: number; png: string };
type CoverOrScene = null | { shown: number; same: number };

const hideAllButTheStage = (page: Page) =>
  page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(':not(:has(.stage), .stage, .stage *) { visibility: hidden !important }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });

// Real time throughout, the page clock included: an early page timer is the bug under test. 5 s covers the page's 3 s
// fallback (HOLD_MS) and its 400 ms dissolve.
test('on a cold cache at 20 Mbps at night, the first frame that shows the stage is the settled scene with every picture in, settled within 5 s of real time', async ({ page }) => {
  await hideAllButTheStage(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LATENCY_MS, downloadThroughput: (MBPS * 1e6) / 8, uploadThroughput: (MBPS * 1e6) / 8 });
  const frames: Frame[] = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ at: f.metadata.timestamp! * 1000, png: f.data });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png' });
  await page.goto(gardenUrl({ time: 'night', weather: 'clear' }), { timeout: SETTLED_WITHIN_MS });
  await settled(page, SETTLED_WITHIN_MS);
  await expect(page.locator('[data-garden]'), 'the settled scene is night').toHaveAttribute('data-phase', 'night', { timeout: SETTLED_WITHIN_MS });
  await still(page, STILL_WITHIN_MS);
  await cdp.send('Page.stopScreencast');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  const stage = (await page.locator('.stage').boundingBox())!;
  await page.evaluate((png) => void ((window as unknown as { settledPng: string }).settledPng = png), (await page.screenshot()).toString('base64'));
  let first: (Frame & { shown: number; same: number }) | undefined;
  for (const frame of frames) {
    const look = await page.evaluate(coverOrScene, { png: frame.png, stage, tolerance: CHANNEL_TOLERANCE });
    if (look) {
      first = { ...frame, ...look };
      break;
    }
  }
  expect(first, 'a frame shows the stage').toBeDefined();

  const pictures = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .filter((e): e is PerformanceResourceTiming => /\.png(\?|$)/.test(e.name))
      .map((e) => ({ name: e.name.split('/').pop()!, end: performance.timeOrigin + e.responseEnd, ms: e.responseEnd - e.startTime, bytes: e.encodedBodySize, transfer: e.transferSize })),
  );
  expect(pictures.length, 'the scene asks for pictures').toBeGreaterThan(0);
  expect(pictures.filter((p) => p.transfer === 0).map((p) => p.name), 'no picture comes from a cache').toEqual([]);
  const biggest = pictures.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  const mbps = (biggest.bytes * 8) / (biggest.ms * 1000);
  expect(mbps, `${biggest.name}, ${biggest.bytes} bytes in ${Math.round(biggest.ms)} ms, arrives no faster than ${MBPS} Mbps`).toBeLessThanOrEqual(MBPS);

  const late = pictures.filter((p) => p.end > first!.at).map((p) => p.name);
  const lastPicture = Math.max(...pictures.map((p) => p.end));
  test.info().annotations.push({ type: 'measured', description: JSON.stringify({ mbps, firstShownAfterLastPictureMs: Math.round(first!.at - lastPicture), shown: first!.shown, same: first!.same / first!.shown }) });
  expect.soft(late, `pictures that arrive after the stage first shows, of ${pictures.length}`).toEqual([]);
  expect.soft(first!.same / first!.shown, `of the ${first!.shown} pixels the first frame shows, the share that match the settled scene`).toBeGreaterThanOrEqual(SAME_AT_LEAST);
});

async function coverOrScene({ png, stage, tolerance }: { png: string; stage: Box; tolerance: number }): Promise<CoverOrScene> {
  const w = window as unknown as { settledPng: string; settled?: Promise<ImageData>; cover?: number[] };
  const pixels = async (b64: string) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    g.drawImage(bitmap, 0, 0);
    return g.getImageData(0, 0, bitmap.width, bitmap.height);
  };
  w.settled ??= pixels(w.settledPng);
  const [frame, settled] = [await pixels(png), await w.settled];
  const at = (x: number, y: number) => (y * frame.width + x) * 4;
  const [x0, y0, x1, y1] = [Math.ceil(stage.x), Math.ceil(stage.y), Math.floor(stage.x + stage.width), Math.floor(stage.y + stage.height)];
  const near = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, by: number) => [0, 1, 2].every((c) => Math.abs(a[i + c]! - b[j + c]!) <= by);
  const pixelsOfStage = function* () {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) yield at(x, y);
  };
  const corner = at(x0, y0);
  const flat = () => {
    for (const i of pixelsOfStage()) if (!near(frame.data, i, frame.data, corner, 0)) return false;
    return true;
  };
  if (flat()) {
    w.cover = [...frame.data.slice(corner, corner + 3)];
    return null;
  }
  let shown = 0;
  let same = 0;
  for (const i of pixelsOfStage()) {
    if (w.cover && near(frame.data, i, w.cover, 0, 0)) continue;
    shown++;
    if (near(frame.data, i, settled.data, i, tolerance)) same++;
  }
  return { shown, same };
}
