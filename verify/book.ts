import type { Page } from '@playwright/test';
import { site } from '../src/site.config.ts';

// The guest book's worker, stubbed, so a check or a shot of the book needs no worker and shows the same each time. Its
// own rules are tested in guestbook/worker.test.ts.
export const CORS = { 'access-control-allow-origin': '*' };

export type Entry = { id: number; name: string; message: string; site: string | null; signedAt: string };

export const answerEntries = (page: Page, entries: readonly Entry[]) =>
  page.route(`${site.guestbook}/entries`, (route) => route.fulfill({ json: { entries }, headers: CORS }));

export const SAMPLE: readonly Entry[] = [
  { id: 4, name: 'Ada', message: 'Lovely camp. The frog says hi.', site: 'https://ada.example/', signedAt: '2026-12-18T10:00:00.000Z' },
  { id: 3, name: 'Grace', message: 'Warmed my hands by the fire and left a log on it for the next one.', site: null, signedAt: '2026-12-12T18:30:00.000Z' },
  { id: 2, name: 'Linus', message: 'Found the radio.\nStill humming that tune.', site: 'https://linus.example/', signedAt: '2026-12-03T21:05:00.000Z' },
  { id: 1, name: 'Margaret', message: 'First one here! Nice hammock.', site: null, signedAt: '2026-11-28T09:15:00.000Z' },
];
