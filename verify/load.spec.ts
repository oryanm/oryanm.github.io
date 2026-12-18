import { expect, test, type Page } from '@playwright/test';
import { REAL_TIME } from '../playwright.config.ts';
import { gardenUrl, settled, still, stopClock } from './page.ts';

const MBPS = 20;
const LATENCY_MS = 20;
const SETTLED_WITHIN_MS = 5000;
// The sprites and the lamps' flicker loop forever once the scene settles, so those loops, and only those, are posed at
// the first frame's moment in the settled screenshot. Anything that ran once stays where it ended, or an opening drawn by
// an animation held with `forwards` would be wound back into the reference too. The one-pixel seam where the cover meets
// the scene is left out. The sparks are random and stay a mismatch. Then master's first frame matches 0.994 of its pixels
// within this tolerance or more, f2ecfd5's small diamond on the fire 0.97, a day frame 0.07, and a day look held by a
// `forwards` animation 0.65 to 0.68.
const CHANNEL_TOLERANCE = 24;
const SAME_AT_LEAST = 0.95;
// The first frame of either opening shows over 20,000 pixels at this size.
const COMPARED_AT_LEAST = 1000;
const PICTURE = /\.(png|gif|jpe?g|webp|avif|svg)(\?|$)/;
const SCRIPT = /\.js(\?|$)/;
const SCRIPT_AT_MS = 300;
const PICTURES_HELD_MS = 300;
// Well under the page's 10 s cap, so only the page's `load` fallback can show the stage in time.
const SHOWN_AFTER_LOAD_MS = 3000;
const HELD_AT_MOST_MS = 10_000;
const STALLED = /\/ground\/lawn\.\w+\?/;

type Box = { x: number; y: number; width: number; height: number };
type Frame = { at: number; png: string };
type Match = { frameSize: string; settledSize: string; compared: number; same: number };

const hideAllButTheStage = (page: Page) =>
  page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(':not(:has(.stage), .stage, .stage *) { visibility: hidden !important }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });

const throttle = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LATENCY_MS, downloadThroughput: (MBPS * 1e6) / 8, uploadThroughput: (MBPS * 1e6) / 8 });
  return cdp;
};

const picturesOverTheLink = async (page: Page) => {
  const pictures = await page.evaluate(
    (source) =>
      performance
        .getEntriesByType('resource')
        .filter((e): e is PerformanceResourceTiming => new RegExp(source).test(e.name))
        .map((e) => ({ name: e.name.split('/').pop()!, end: performance.timeOrigin + e.responseEnd, ms: e.responseEnd - e.startTime, bytes: e.encodedBodySize, transfer: e.transferSize })),
    PICTURE.source,
  );
  expect(pictures.length, 'the scene asks for pictures').toBeGreaterThan(0);
  // A whole response's transfer is its body plus headers. A cached picture transfers nothing, a revalidated one only headers.
  expect(pictures.filter((p) => !(p.bytes > 0 && p.transfer > p.bytes)).map((p) => p.name), 'every picture comes whole over the network, none from a cache').toEqual([]);
  const biggest = pictures.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  const mbps = (biggest.bytes * 8) / (biggest.ms * 1000);
  expect(mbps, `${biggest.name}, ${biggest.bytes} bytes in ${Math.round(biggest.ms)} ms from request to last byte, arrives no faster than ${MBPS} Mbps`).toBeLessThanOrEqual(MBPS);
  return { pictures, mbps };
};

// Real time throughout, the page clock included: an early page timer is the bug under test.
test('on a cold cache at 20 Mbps at night, the first frame that shows the stage is the settled scene with every picture in', async ({ page }) => {
  await hideAllButTheStage(page);
  const cdp = await throttle(page);
  const frames: Frame[] = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ at: (f.metadata.timestamp ?? NaN) * 1000, png: f.data });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png' });
  await page.goto(gardenUrl({ time: 'night', weather: 'clear' }));
  await settled(page);
  await expect(page.locator('[data-garden]')).toHaveAttribute('data-phase', 'night');
  // the opening may be a CSS transition that outlasts `settled`, as f2ecfd5's 700 ms diamond did
  await still(page);
  // On a busy machine the frames reach the test well after they are drawn. One drawn after this moment comes after every
  // frame of the opening, and the sprites' endless loops keep frames coming.
  const settledAt = Date.now();
  await expect.poll(() => frames.some((f) => f.at > settledAt), { message: 'a screencast frame drawn after the scene settled arrives' }).toBe(true);
  await cdp.send('Page.stopScreencast');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  expect(frames.filter((f) => Number.isNaN(f.at)).length, 'every screencast frame carries its timestamp').toBe(0);
  frames.sort((a, b) => a.at - b.at);
  const stage = (await page.locator('.stage').boundingBox())!;
  await installDecoder(page);
  let first: Frame | undefined;
  for (const frame of frames) {
    if (!(await page.evaluate(isFlat, { png: frame.png, stage }))) {
      first = frame;
      break;
    }
  }
  expect(first, 'a frame shows the stage').toBeDefined();

  await page.evaluate((at) => {
    const then = at - performance.timeOrigin;
    for (const a of document.getAnimations()) {
      if (a.startTime === null || a.playState !== 'running' || a.effect?.getComputedTiming().iterations !== Infinity) continue;
      a.pause();
      a.currentTime = Math.max(0, then - Number(a.startTime));
    }
  }, first!.at);
  const posed = (await page.screenshot()).toString('base64');
  const match = await page.evaluate(matchSettled, { png: first!.png, settledPng: posed, stage, tolerance: CHANNEL_TOLERANCE });
  expect(match.frameSize, 'the screencast frame and the screenshot have the same size').toBe(match.settledSize);

  const { pictures, mbps } = await picturesOverTheLink(page);
  const late = pictures.filter((p) => p.end > first!.at).map((p) => p.name);
  const lastPicture = Math.max(...pictures.map((p) => p.end));
  test.info().annotations.push({ type: 'measured', description: JSON.stringify({ mbps, firstShownAfterLastPictureMs: Math.round(first!.at - lastPicture), compared: match.compared, same: match.same / match.compared }) });
  expect.soft(late, `pictures that arrive after the stage first shows, of ${pictures.length}`).toEqual([]);
  expect.soft(match.compared, 'the first frame shows enough of the stage to compare').toBeGreaterThanOrEqual(COMPARED_AT_LEAST);
  expect.soft(match.same / match.compared, `of the ${match.compared} pixels the first frame shows, the share that match the settled scene`).toBeGreaterThanOrEqual(SAME_AT_LEAST);
});

// The 5 s, from before the navigation until the opening has stopped moving, covers the load and its 400 ms dissolve.
test('on a cold cache at 20 Mbps at night, the stage settles within 5 s of real time', { tag: REAL_TIME }, async ({ page }) => {
  await throttle(page);
  const start = Date.now();
  const deadline = start + SETTLED_WITHIN_MS;
  // Each wait gets what is left of the one deadline, and a wait that runs out says so in terms of it.
  const within = async (what: string, wait: (timeout: number) => Promise<unknown>) => {
    try {
      await wait(Math.max(1, deadline - Date.now()));
    } catch (e) {
      if (Date.now() < deadline) throw e;
      throw new Error(`the stage did not settle within ${SETTLED_WITHIN_MS / 1000} s of real time: still waiting for ${what} ${Date.now() - start} ms after the navigation started\n\n${(e as Error).message}`);
    }
  };
  await within('the page to load', (timeout) => page.goto(gardenUrl({ time: 'night', weather: 'clear' }), { timeout }));
  await within('the hold and the dissolve to end', (timeout) => settled(page, timeout));
  await within('the scene to be night', (timeout) => expect(page.locator('[data-garden]')).toHaveAttribute('data-phase', 'night', { timeout }));
  await within('the opening to stop moving', (timeout) => still(page, timeout));
  const settledAfterMs = Date.now() - start;
  const { mbps } = await picturesOverTheLink(page);
  test.info().annotations.push({ type: 'measured', description: JSON.stringify({ settledAfterMs, mbps }) });
});

test('over a slow link, the stage stays hidden until every picture is in, then opens with the dissolve', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('.stage .dissolve')) return;
      (window as unknown as { dissolvedAt: number }).dissolvedAt = performance.now();
      observer.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  const hold = () => {
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    return { held, release };
  };
  const scriptHold = hold();
  const pictureHold = hold();
  for (const [late, { held }] of [[SCRIPT, scriptHold], [PICTURE, pictureHold]] as const)
    await page.route(late, async (route) => {
      await held;
      await route.continue();
    });
  const pageTime = (ms: number) => page.waitForFunction((at) => performance.now() > at, ms);

  await page.goto(gardenUrl({ time: 'night', weather: 'clear' }), { waitUntil: 'commit' });
  await pageTime(SCRIPT_AT_MS);
  await expect(page.locator('.stage'), 'the stage while its pictures and script are still on the way').toHaveCSS('opacity', '0');
  scriptHold.release();
  await expect(page.locator('[data-garden]'), 'the garden draws the night once its script runs').toHaveAttribute('data-phase', 'night');
  await pageTime((await page.evaluate(() => performance.now())) + PICTURES_HELD_MS);
  await expect(page.locator('.stage'), 'the stage after the garden runs, while its pictures are still on the way').toHaveCSS('opacity', '0');
  pictureHold.release();
  await settled(page);
  await expect(page.locator('.stage')).toHaveCSS('opacity', '1');

  const { dissolvedAt, pictures } = await page.evaluate(
    (source) => ({
      dissolvedAt: (window as unknown as { dissolvedAt?: number }).dissolvedAt,
      pictures: performance
        .getEntriesByType('resource')
        .filter((e): e is PerformanceResourceTiming => new RegExp(source).test(e.name))
        .map((e) => ({ name: e.name.split('/').pop()!, end: e.responseEnd })),
    }),
    PICTURE.source,
  );
  expect(dissolvedAt, 'the dissolve plays').toBeDefined();
  expect(pictures.filter((p) => p.end > dissolvedAt!).map((p) => p.name), 'pictures that arrive after the dissolve starts').toEqual([]);
});

test('when the script never arrives, the stage shows within 3 s of the page loading', { tag: REAL_TIME }, async ({ page }) => {
  let aborted = 0;
  await page.route(SCRIPT, (route) => {
    aborted++;
    return route.abort();
  });
  await page.goto(gardenUrl({ time: 'night', weather: 'clear' }));
  expect(aborted, 'scripts the page asked for and never got').toBeGreaterThan(0);
  await expect(page.locator('.stage')).toHaveCSS('opacity', '1', { timeout: SHOWN_AFTER_LOAD_MS });
});

// The page clock stands still, so the 10 s pass in no real time.
test('when a picture stalls and the page never loads, the stage shows after 10 s of page time', async ({ page }) => {
  await stopClock(page);
  await page.route(STALLED, () => {});
  await page.goto(gardenUrl({ time: 'night', weather: 'clear' }), { waitUntil: 'commit' });
  await expect(page.locator('html'), 'the page holds the stage').toHaveClass(/garden-hold/);
  await page.clock.runFor(HELD_AT_MOST_MS - 500);
  await expect(page.locator('.stage'), 'the stage just before the cap, with the ground still on the way').toHaveCSS('opacity', '0');
  await page.clock.runFor(1000);
  await expect(page.locator('.stage'), 'the stage just after the cap').toHaveCSS('opacity', '1');
});

type Decoder = { decode: (png: string) => Promise<ImageData>; cover?: number[] };

const installDecoder = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as Decoder).decode = async (png) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const g = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
      g.drawImage(bitmap, 0, 0);
      return g.getImageData(0, 0, bitmap.width, bitmap.height);
    };
  });

// A flat frame's colour is the cover's, kept for matchSettled.
async function isFlat({ png, stage }: { png: string; stage: Box }) {
  const w = window as unknown as Decoder;
  const frame = await w.decode(png);
  const at = (x: number, y: number) => (y * frame.width + x) * 4;
  const [x0, y0, x1, y1] = [Math.ceil(stage.x), Math.ceil(stage.y), Math.floor(stage.x + stage.width), Math.floor(stage.y + stage.height)];
  const corner = frame.data.slice(at(x0, y0), at(x0, y0) + 3);
  let flat = true;
  for (let y = y0; y < y1 && flat; y++) for (let x = x0; x < x1 && flat; x++) flat = [0, 1, 2].every((c) => frame.data[at(x, y) + c] === corner[c]);
  if (flat) w.cover = [...corner];
  return flat;
}

// Pixels the first frame shows are those that differ from the cover. One whose neighbour is cover is left out, since
// the cover's edge blends into it.
async function matchSettled({ png, settledPng, stage, tolerance }: { png: string; settledPng: string; stage: Box; tolerance: number }): Promise<Match> {
  const w = window as unknown as Decoder;
  const [frame, settled] = await Promise.all([w.decode(png), w.decode(settledPng)]);
  const [frameSize, settledSize] = [frame, settled].map((i) => `${i.width}x${i.height}`) as [string, string];
  if (frameSize !== settledSize) return { frameSize, settledSize, compared: 0, same: 0 };
  const at = (x: number, y: number) => (y * frame.width + x) * 4;
  const [x0, y0, x1, y1] = [Math.ceil(stage.x), Math.ceil(stage.y), Math.floor(stage.x + stage.width), Math.floor(stage.y + stage.height)];
  const isCover = (x: number, y: number) => !!w.cover && [0, 1, 2].every((c) => frame.data[at(x, y) + c] === w.cover![c]);
  let compared = 0;
  let same = 0;
  for (let y = y0 + 1; y < y1 - 1; y++)
    for (let x = x0 + 1; x < x1 - 1; x++) {
      if (isCover(x, y) || isCover(x - 1, y) || isCover(x + 1, y) || isCover(x, y - 1) || isCover(x, y + 1)) continue;
      compared++;
      if ([0, 1, 2].every((c) => Math.abs(frame.data[at(x, y) + c]! - settled.data[at(x, y) + c]!) <= tolerance)) same++;
    }
  return { frameSize, settledSize, compared, same };
}
