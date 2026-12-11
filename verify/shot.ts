import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { browser } from '../playwright.config.ts';
import type { FeatureId, ObjectId, Placement } from '../src/garden';
import { gardenUrl, settled, store } from './page.ts';
import { serve } from './serve.ts';

const USAGE = `Usage: pnpm shot [flags]

Builds the site and screenshots one page of it in a state you name.

  --time dawn|day|dusk|night|HH:MM        default day
  --weather clear|cloud|rain|snow|fog|storm   default clear
  --size <width>x<height>                 window size in px, default 1920x1080
  --scheme light|dark                     colour scheme, default light
  --path <path>                           page to shoot, default /
  --place <object>=<feature or u,v>       where an object stands; repeat it for more
  --out <file>                            default screenshots/<time>-<weather>-<size>.png

Example: pnpm shot --time night --weather snow --size 390x844 --place about=hammock --place stalker=4,21`;

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(2);
}

function options() {
  try {
    return parseArgs({
      strict: true,
      allowPositionals: false,
      options: {
        time: { type: 'string', default: 'day' },
        weather: { type: 'string', default: 'clear' },
        size: { type: 'string', default: '1920x1080' },
        scheme: { type: 'string', default: 'light' },
        path: { type: 'string', default: '/' },
        place: { type: 'string', multiple: true, default: [] },
        out: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
      },
    }).values;
  } catch (e) {
    fail((e as Error).message);
  }
}

const o = options();
if (o.help) {
  console.log(USAGE);
  process.exit(0);
}
if (!/^(dawn|day|dusk|night|\d{1,2}:\d{2})$/.test(o.time)) fail(`--time ${o.time} is not a phase or HH:MM`);
if (!/^(clear|cloud|rain|snow|fog|storm)$/.test(o.weather)) fail(`--weather ${o.weather} is not a weather`);
const size = /^(\d+)x(\d+)$/.exec(o.size) ?? fail(`--size ${o.size} is not <width>x<height>`);
if (o.scheme !== 'light' && o.scheme !== 'dark') fail(`--scheme ${o.scheme} is not light or dark`);
if (!o.path.startsWith('/')) fail(`--path ${o.path} does not start with /`);
const places = o.place.map((p): { id: ObjectId; placement: Placement } => {
  const [, id, to] = /^([\w-]+)=(.+)$/.exec(p) ?? fail(`--place ${p} is not <object>=<feature or u,v>`);
  const uv = /^(-?[\d.]+),(-?[\d.]+)$/.exec(to!);
  // checked against the page's markup once it loads
  return { id: id as ObjectId, placement: uv ? { kind: 'ground', at: { u: Number(uv[1]), v: Number(uv[2]) } } : { kind: 'docked', feature: to as FeatureId } };
});
const out = resolve(o.out ?? `screenshots/${o.time.replace(':', '')}-${o.weather}-${o.size}.png`);

const site = await serve();
const chrome = await chromium.launch(browser);
try {
  const page = await chrome.newPage({ viewport: { width: Number(size[1]), height: Number(size[2]) }, colorScheme: o.scheme });
  const url = gardenUrl({ time: o.time, weather: o.weather }, site.url, o.path);
  await page.goto(url);
  // The garden's own markup is the list of what can be placed where.
  const known = await page.evaluate(() => ({
    objects: [...document.querySelectorAll<HTMLElement>('a[data-object]')].map((a) => a.dataset.object!),
    features: [...new Set([...document.querySelectorAll<HTMLElement>('[data-feature]')].map((f) => f.dataset.feature!))],
  }));
  const unknown = places.flatMap(({ id, placement }) => [
    ...(known.objects.includes(id) ? [] : [`--place: no object ${id} on ${o.path}. Objects: ${known.objects.join(', ')}`]),
    ...(placement.kind === 'ground' || known.features.includes(placement.feature) ? [] : [`--place: no feature ${placement.feature}. Features: ${known.features.join(', ')}`]),
  ]);
  if (unknown.length) {
    console.error(`${unknown.join('\n')}\n\n${USAGE}`);
    process.exitCode = 2;
  } else {
    for (const { id, placement } of places) await store(page, id, placement);
    if (places.length) await page.goto(url);
    await settled(page);
    mkdirSync(dirname(out), { recursive: true });
    await page.screenshot({ path: out });
    console.log(out);
  }
} finally {
  await chrome.close();
  await site.close();
}
