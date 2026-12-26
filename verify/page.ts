import type { Page } from '@playwright/test';
import type { ObjectId, Placement, UV } from '../src/garden';

// No animal comes by itself unless `visit` is null, which leaves the visits to the clock.
export type Query = { time?: string; weather?: string; visit?: string | null; mark?: string };

export const KEY = 'garden:v2:';

export function gardenUrl({ visit = 'none', ...query }: Query, base = process.env.GARDEN_URL, path = '/') {
  const url = new URL(path, base);
  for (const [k, v] of Object.entries({ ...query, visit })) if (v) url.searchParams.set(k, v);
  return url.href;
}

// From here on the page's timers and animation frames run only when the test moves its clock with runFor.
export async function stopClock(page: Page, at = new Date('2026-12-11T13:00:00').getTime()) {
  // install leaves the clock running, and pausing behind it throws, so pause an hour ahead before any page loads
  await page.clock.install({ time: at - 3_600_000 });
  await page.clock.pauseAt(at);
}

const VISITOR_WITHIN_MS = 10_000;

// With the clock stopped, runs the page a frame at a time until an animal is on the stage. A summoned one's visit is then at 0.
// Its pictures load in real time, so the limit is real time too.
export async function visitorArrives(page: Page, withinMs = VISITOR_WITHIN_MS) {
  const deadline = Date.now() + withinMs;
  while (!(await page.locator('[data-visitor]').count())) {
    if (Date.now() > deadline) throw new Error(`no animal came onto the stage within ${withinMs / 1000} s`);
    await page.clock.runFor(16);
  }
}

// As in Firefox before 162.
export const withoutPageTransitions = (page: Page) => page.addInitScript(() => Reflect.deleteProperty(window, 'CSSViewTransitionRule'));

export async function open(page: Page, query: Query) {
  await page.goto(gardenUrl(query));
  await uncovered(page);
}

// Takes the opening's cover off rather than watch it dissolve in real time, then waits out .pan's snap to its start.
// The hold lifts in the same task that lays the cover, so the cover is there to take off. A test of the opening itself
// loads its page with `goto` and waits for `settled`.
async function uncovered(page: Page) {
  await page.waitForFunction(() => !document.documentElement.classList.contains('garden-hold'));
  await page.evaluate(() => document.querySelector('.dissolve')?.remove());
  await page.locator('.pan').evaluate((pan) => Promise.all(pan.getAnimations().map((a) => a.finished)));
}

export const settled = (page: Page, timeout?: number) =>
  page.waitForFunction(() => !document.documentElement.classList.contains('garden-hold') && !document.querySelector('.dissolve'), undefined, { timeout });

export const still = (page: Page, timeout?: number) =>
  page.waitForFunction(
    () => document.getAnimations().every((a) => a.playState !== 'running' || (!(a instanceof CSSTransition) && a.effect?.getComputedTiming().iterations === Infinity)),
    undefined,
    { timeout },
  );

export async function seed(page: Page, query: Query, layout: Partial<Record<ObjectId, Placement | null>>) {
  await page.goto(gardenUrl(query));
  await page.evaluate(
    ({ key, layout }) => {
      localStorage.clear();
      for (const [id, p] of Object.entries(layout)) if (p) localStorage.setItem(key + id, JSON.stringify(p));
    },
    { key: KEY, layout },
  );
  await open(page, query);
}

export const stored = (page: Page, id: ObjectId) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as Placement | null, KEY + id);

export const store = (page: Page, id: ObjectId, p: Placement | null) =>
  page.evaluate(({ key, p }) => (p ? localStorage.setItem(key, JSON.stringify(p)) : localStorage.removeItem(key)), { key: KEY + id, p });

export const footOfEach = (page: Page, ids: ObjectId[]) =>
  page.evaluate(
    (ids) =>
      Object.fromEntries(
        ids.flatMap((id) => {
          const a = document.querySelector<HTMLElement>(`.object[data-object="${id}"]`);
          return a ? [[id, { u: parseFloat(a.style.getPropertyValue('--u')), v: parseFloat(a.style.getPropertyValue('--v')) }]] : [];
        }),
      ) as Partial<Record<ObjectId, UV>>,
    ids,
  );
