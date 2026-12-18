import { expect, test } from '@playwright/test';
import { REAL_TIME } from '../playwright.config.ts';
import { gardenUrl, settled, still, stopClock } from './page.ts';

const SMALL = { width: 800, height: 600 };
const LARGE = { width: 3840, height: 2160 };
// The opening is a 400 ms dissolve on the page clock. f2ecfd5's was a 700 ms CSS transition, in real time.
const OPENING_PAGE_MS = 1000;
const OPENING_REAL_MS = 2000;
// Together with the opening's 1 s this stays under the page's 10 s cap on the hold, which would rewrite the page's class.
const WATCH_PAGE_MS = 1000;
// Room for a page timer in a Worker, off the page's clock. Transitions and one-shot animations are also read at the
// end, so they are caught however long the first frame after the resize takes.
const WATCH_REAL_MS = 200;
const RESIZED_WITHIN_MS = 5000;

type Watch = { resized: boolean; started: () => string[] };

// Page timers and frames run on the stopped clock, so its 1 s catches a scheduled opening on any machine. CSS
// transitions and animations run in real time, and the listeners catch them as they start.
test('a settled page whose window grows starts no transition or one-shot animation and adds nothing to the stage, watched for 1 s of page time and 200 ms of real time', { tag: REAL_TIME }, async ({ page }) => {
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
    const what = (a: Animation) => {
      const effect = a.effect as KeyframeEffect;
      const on = name(effect.target) + (effect.pseudoElement ?? '');
      return a instanceof CSSTransition ? `transition of ${a.transitionProperty} on ${on}` : `${a instanceof CSSAnimation ? `animation ${a.animationName}` : 'script animation'} on ${on}`;
    };
    const oneShot = (a: Animation) => a instanceof CSSTransition || a.effect?.getComputedTiming().iterations !== Infinity;
    document.addEventListener('transitionrun', (e) => seen.push(`transition of ${e.propertyName} on ${name(e.target)}${e.pseudoElement}`), true);
    // An animation on a pseudo-element is listed under the document, not its element. One already gone ran once.
    document.addEventListener(
      'animationstart',
      (e) => {
        const started = document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === e.animationName && (a.effect as KeyframeEffect).target === e.target && ((a.effect as KeyframeEffect).pseudoElement ?? '') === e.pseudoElement);
        seen.push(...(started.length ? started.filter(oneShot).map(what) : [`animation ${e.animationName} on ${name(e.target)}${e.pseudoElement}`]));
      },
      true,
    );
    const stage = document.querySelector('.stage')!;
    new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => seen.push(`${name(n)} added to the stage`)))).observe(stage, { childList: true, subtree: true });
    const attributes = new MutationObserver((records) => records.forEach((r) => seen.push(`${r.attributeName} of ${name(r.target)} became "${(r.target as Element).getAttribute(r.attributeName!)}"`)));
    attributes.observe(document.documentElement, { attributeFilter: ['class'] });
    attributes.observe(stage, { attributeFilter: ['class', 'style'] });
    const w = window as unknown as Watch;
    w.resized = false;
    addEventListener('resize', () => (w.resized = true), { once: true });
    w.started = () => [...new Set([...seen, ...document.getAnimations().filter((a) => a.playState === 'running' && oneShot(a)).map(what)])];
  });

  await page.setViewportSize(LARGE);
  await page.waitForFunction(() => (window as unknown as Watch).resized, undefined, { timeout: RESIZED_WITHIN_MS });
  await page.clock.runFor(WATCH_PAGE_MS);
  await page.waitForTimeout(WATCH_REAL_MS);

  expect(await width(), 'the window grew enough to rescale the scene').toBeGreaterThan(before);
  expect(await page.evaluate(() => (window as unknown as Watch).started()), 'what the resize started').toEqual([]);
});
