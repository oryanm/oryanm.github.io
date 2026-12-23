import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { browser } from '../playwright.config.ts';
import type { FeatureId, Haunt, ObjectId, Placement, SpriteArt, Visitor } from '../src/garden';
import { extras } from '../src/renderers/pixel/art.generated.ts';
import { answerEntries, SAMPLE } from './book.ts';
import { footOfEach, gardenUrl, KEY, settled, stopClock, store, visitorArrives } from './page.ts';
import { serve } from './serve.ts';

// The site's modules import each other without the .ts extension, and the core by its folder. Node resolves neither on its
// own.
registerHooks({
  resolve: (specifier, context, next) => {
    let error: unknown;
    for (const end of specifier.startsWith('.') ? ['', '.ts', '/index.ts'] : ['']) {
      try {
        return next(specifier + end, context);
      } catch (e) {
        error ??= e;
      }
    }
    throw error;
  },
});
const { hauntOf, parseOverride, parseVisit, planVisit, readStoredPositions, scene, uv, wildlife } = await import('../src/garden/index.ts');
const { footprints } = await import('../src/renderers/pixel/thicket.ts');

const USAGE = `Usage: pnpm shot [flags]

Builds the site and screenshots one page of it in a state you name.

  --time dawn|day|dusk|night|HH:MM        default day
  --weather clear|cloud|rain|snow|fog|storm   default clear
  --size <width>x<height>                 window size in px, default 1920x1080
  --scheme light|dark                     colour scheme, default light
  --path <path>                           page to shoot, default /. /guestbook/ opens the guest book, which shows
                                          the same few made-up signatures each time
  --place <object>=<feature, object or u,v>  where an object stands; repeat it for more
  --out <file>                            default screenshots/<time>-<weather>-<size>.png
  --visit <species[:seed]>                an animal to bring in, such as fox:7, whose path is always the same; alone it takes
                                          a fresh path, and its seed is printed. Animals: ${wildlife.map((s) => s.id).join(', ')}
  --at <seconds>                          how far into its visit to shoot, default the middle of its rest
  --mark                                  draw the dashed box that &mark draws round the animal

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
        visit: { type: 'string' },
        at: { type: 'string' },
        mark: { type: 'boolean', default: false },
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
const asked = parseOverride(`?${new URLSearchParams({ time: o.time, weather: o.weather })}`);
if (asked.time === undefined) fail(`--time ${o.time} is not dawn, day, dusk, night or a time from 00:00 to 23:59`);
if (asked.weather === undefined) fail(`--weather ${o.weather} is not a weather the garden knows`);
const size = /^(\d+)x(\d+)$/.exec(o.size) ?? fail(`--size ${o.size} is not <width>x<height>`);
if (o.scheme !== 'light' && o.scheme !== 'dark') fail(`--scheme ${o.scheme} is not light or dark`);
if (!o.path.startsWith('/') || o.path.startsWith('//')) fail(`--path ${o.path} is not a path on the site, such as / or /blog/`);
const inPath = new URL(o.path, 'http://site').searchParams;
for (const flag of ['time', 'weather', 'visit']) if (inPath.has(flag)) fail(`--path ${o.path} sets ${flag} in its query. Use --${flag} instead`);

const visitor = o.visit === undefined ? undefined : parseVisit(`?${new URLSearchParams({ visit: o.visit })}`, Math.random);
if (o.visit !== undefined && !visitor) fail(`--visit ${o.visit} is not an animal the garden knows, or an animal and a whole number such as deer:7. Animals: ${wildlife.map((s) => s.id).join(', ')}`);
if (o.visit !== undefined && new URL(o.path, 'http://site').pathname !== '/') fail(`--visit brings an animal into the garden, and --path ${o.path} is another page`);
if (o.at !== undefined && o.visit === undefined) fail('--at needs --visit');
if (o.mark && o.visit === undefined) fail('--mark needs --visit');
// The seed is in what the page is asked for, so it walks the path this reckons with.
const visit = visitor && `${visitor.species.id}:${visitor.seed}`;
const haunt = visitor && hauntOf(visitor, footprints);
function midRest({ species }: Visitor, haunt: Haunt): number {
  const { clips } = (extras as Readonly<Record<string, SpriteArt>>)[species.sprite]!;
  const rest = planVisit(species, haunt, clips, { stayMs: species.stayMs[0], still: false }).beats.find((b) => b.clip === 'idle')!;
  return (rest.start + rest.end) / 2000;
}
const at = o.at === undefined ? (visitor && haunt ? midRest(visitor, haunt) : 0) : Number(/^\d+(\.\d+)?$/.exec(o.at)?.[0] ?? fail(`--at ${o.at} is not a number of seconds`));

const objectIds: readonly string[] = scene.objects.map((ob) => ob.id);
const featureIds: readonly string[] = scene.featureIds;
const places = o.place.map((p): { id: ObjectId; placement: Placement } => {
  const [, id, to] = /^([\w-]+)=(.+)$/.exec(p) ?? fail(`--place ${p} is not <object>=<feature, object or u,v>`);
  if (!objectIds.includes(id!)) fail(`--place ${p}: no object ${id}. Objects: ${objectIds.join(', ')}`);
  if (to!.includes(',')) {
    const uv = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(to!) ?? fail(`--place ${p}: ${to} is not two numbers u,v`);
    return { id: id as ObjectId, placement: { kind: 'ground', at: { u: Number(uv[1]), v: Number(uv[2]) } } };
  }
  if (objectIds.includes(to!)) return { id: id as ObjectId, placement: { kind: 'with', object: to as ObjectId } };
  if (!featureIds.includes(to!)) fail(`--place ${p}: no feature or object ${to}. Features: ${featureIds.join(', ')}. Objects: ${objectIds.join(', ')}`);
  return { id: id as ObjectId, placement: { kind: 'docked', feature: to as FeatureId } };
});
// What the garden itself makes of the placements when the page loads: one it would not keep is left out.
const saved = new Map(places.map(({ id, placement }) => [KEY + id, JSON.stringify(placement)]));
const kept = readStoredPositions(scene, { getItem: (k) => saved.get(k) ?? null });
for (const { id, placement } of places)
  if (!kept[id]) fail(`--place ${id}=${placement.kind === 'docked' ? `${placement.feature}: ${id} does not dock on ${placement.feature}` : placement.kind === 'with' ? `${placement.object}: ${id} does not meet ${placement.object}` : `${placement.at.u},${placement.at.v}: that is not open ground`}, so the garden would ignore it`);
const out = resolve(o.out ?? `screenshots/${o.time.replace(':', '')}-${o.weather}-${o.size}.png`);

const site = await serve();
const chrome = await chromium.launch(browser);
try {
  const page = await chrome.newPage({ viewport: { width: Number(size[1]), height: Number(size[2]) }, colorScheme: o.scheme });
  if (visit) await stopClock(page);
  await answerEntries(page, SAMPLE);
  const url = gardenUrl({ time: o.time, weather: o.weather, visit, mark: o.mark ? '1' : undefined }, site.url, o.path);
  const response = await page.goto(url);
  if (!response?.ok()) throw new Error(`--path ${o.path}: the site answered ${response?.status()}, so there is no page to shoot`);
  if (places.length) {
    for (const { id, placement } of places) await store(page, id, placement);
    await page.goto(url);
    const drawn = await footOfEach(page, places.map((p) => p.id));
    for (const { id } of places)
      if (!drawn[id] || uv(drawn[id]) !== uv(kept[id]!)) throw new Error(`--place ${id}: the page drew it at ${JSON.stringify(drawn[id])}, not at ${JSON.stringify(kept[id])}`);
  }
  if (visit) {
    await visitorArrives(page);
    await page.clock.runFor(at * 1000);
    if (!(await page.locator('[data-visitor]').count())) throw new Error(`--at ${at}: the visit is over by then`);
  }
  await settled(page);
  await page.waitForFunction(() => !document.querySelector('dialog[open] [aria-busy="true"]'));
  await page.evaluate(() => document.fonts.ready);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out });
  console.log(haunt ? `${out} (${visit}, which rests at ${haunt.id})` : out);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await chrome.close();
  await site.close();
}
