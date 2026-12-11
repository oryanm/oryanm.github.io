import { expect, test } from '@playwright/test';
import { gardenUrl, settled, still, stopClock } from './page.ts';

const SMALL = { width: 800, height: 600 };
const LARGE = { width: 1920, height: 1080 };
const OPENING_PAGE_MS = 1000;
const OPENING_REAL_MS = 2000;
const WATCH_PAGE_MS = 1000;
const WATCH_REAL_MS = 200;

type Watch = { resized: Promise<void>; started: () => string[] };

// Timers and animation frames run on the stopped page clock, so the 1 s watch catches an opening a resize schedules
// however busy the machine is. CSS transitions and animations run in real time, and the listeners see them start.
test('a settled page whose window grows starts no transition or one-shot animation and adds nothing to the stage, watched for 1 s of page time and 200 ms of real time', async ({ page }) => {
  await page.setViewportSize(SMALL);
  await stopClock(page);
  await page.goto(gardenUrl({ time: 'day', weather: 'clear' }));
  await page.clock.runFor(OPENING_PAGE_MS);
  await settled(page, OPENING_REAL_MS);
  await still(page, OPENING_REAL_MS);
  const width = () => page.locator('[data-garden]').evaluate((g) => g.getBoundingClientRect().width);
  const before = await width();

  await page.evaluate(() => {
    const seen: string[] = [];
    const name = (el: EventTarget | null) => (el instanceof Element ? el.tagName.toLowerCase() + [...el.classList].map((c) => `.${c}`).join('') : String(el));
    const known = new Set(document.getAnimations());
    const what = (a: Animation) => `${a instanceof CSSAnimation ? `animation ${a.animationName}` : 'script animation'} on ${name((a.effect as KeyframeEffect).target)}`;
    const oneShot = (a: Animation) => !known.has(a) && !(a instanceof CSSTransition) && a.effect?.getComputedTiming().iterations !== Infinity;
    document.addEventListener('transitionrun', (e) => seen.push(`transition of ${e.propertyName} on ${name(e.target)}`), true);
    document.addEventListener('animationstart', (e) => seen.push(...(e.target as Element).getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === e.animationName && oneShot(a)).map(what)), true);
    const stage = document.querySelector('.stage')!;
    new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => seen.push(`${name(n)} added to the stage`)))).observe(stage, { childList: true, subtree: true });
    const classes = new MutationObserver((records) => records.forEach((r) => seen.push(`class of ${name(r.target)} became "${(r.target as Element).className}"`)));
    classes.observe(document.documentElement, { attributeFilter: ['class'] });
    classes.observe(stage, { attributeFilter: ['class'] });
    const w = window as unknown as Watch;
    w.resized = new Promise((done) => addEventListener('resize', () => done(), { once: true }));
    w.started = () => [...new Set([...seen, ...document.getAnimations().filter(oneShot).map(what)])];
  });

  await page.setViewportSize(LARGE);
  await page.evaluate(() => (window as unknown as Watch).resized);
  await page.clock.runFor(WATCH_PAGE_MS);
  await page.waitForTimeout(WATCH_REAL_MS);

  expect(await width(), 'the window grew enough to rescale the scene').toBeGreaterThan(before);
  expect(await page.evaluate(() => (window as unknown as Watch).started()), 'what the resize started').toEqual([]);
});
