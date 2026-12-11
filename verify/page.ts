import type { Page } from '@playwright/test';
import type { ObjectId, Placement, UV } from '../src/garden';

export type Query = { time?: string; weather?: string };

export const KEY = 'garden:v2:';

export const gardenUrl = (query: Query, base = process.env.GARDEN_URL, path = '/') => `${base}${path}?${new URLSearchParams(query)}`;

export async function open(page: Page, query: Query) {
  await page.goto(gardenUrl(query));
  await settled(page);
}

export const settled = (page: Page) =>
  page.waitForFunction(() => !document.documentElement.classList.contains('garden-hold') && !document.querySelector('.dissolve'));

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
          const a = document.querySelector<HTMLElement>(`a[data-object="${id}"]`);
          return a ? [[id, { u: parseFloat(a.style.getPropertyValue('--u')), v: parseFloat(a.style.getPropertyValue('--v')) }]] : [];
        }),
      ) as Partial<Record<ObjectId, UV>>,
    ids,
  );
