// Renders every pixel sprite to strips under public/art/pixel, each a PNG or a lossless WebP, and writes the ArtSet the renderer imports.
// Usage: node scripts/pixel/build-art.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, bayer, encodePNG, encodeWebP, hullOf, strip } from './lib.mjs';
import { ART, fromIso } from '../../art/pixel/draw.mjs';
import { antikythera as sunAndMoon } from '../../art/pixel/antikythera-sun-and-moon.mjs';
import { walls as solidWalls } from '../../art/pixel/walls.mjs';
import { BLEED, FRONT_DEPTH, LIVE_FRONT, campTrees, groundLayers, paintWoodFloor, paintWoodTrees, woods } from '../../art/pixel/ground.mjs';
import { pieces as litter } from '../../art/pixel/litter.mjs';
import { WORLD } from '../../src/garden/space.ts';
import { paintClouds } from '../../art/pixel/clouds.mjs';
import { paintFog } from '../../art/pixel/fog.mjs';
import { features } from '../../art/pixel/features.mjs';
import { objects } from '../../art/pixel/objects.mjs';
import { extras, flora, scenery } from '../../art/pixel/scenery.mjs';
import { DIR as TEXTURES, textureSheet, textures } from '../../art/pixel/textures.mjs';
import { DIR as TILESETS, tilesetSheet } from '../../art/pixel/tileset.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(root, 'public/art/pixel');
const URL_BASE = '/art/pixel';
rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'ground'), { recursive: true });
mkdirSync(join(outDir, 'litter'), { recursive: true });

function write(file, bytes) {
  writeFileSync(join(outDir, file), bytes);
  return `${URL_BASE}/${file}?v=${createHash('sha1').update(bytes).digest('hex').slice(0, 8)}`;
}

async function saveSmaller(name, img) {
  const png = encodePNG(img);
  const webp = await encodeWebP(img);
  return png.length <= webp.length ? write(`${name}.png`, png) : write(`${name}.webp`, webp);
}

const sheet = [];
const idleStrip = new Map();

async function build(name, spec) {
  const all = [];
  const clips = {};
  for (const [clipName, c] of Object.entries(spec.clips)) {
    const frames = Array.from({ length: c.frames }, (_, i) => c.draw(i));
    for (const fr of frames) if (fr.w !== spec.w || fr.h !== spec.h) throw new Error(`${name}.${clipName}: frame is ${fr.w}×${fr.h}, expected ${spec.w}×${spec.h}`);
    if (!c.ownHull) all.push(...frames);
    clips[clipName] = { url: await saveSmaller(`${name}-${clipName}`, strip(frames)), frames: c.frames, frameMs: c.ms, loop: c.loop, ...(c.ownHull && { hull: hullOf(frames, ART) }) };
    sheet.push({ name: `${name}.${clipName}`, frames });
  }
  if (clips.idle) idleStrip.set(spec, clips.idle.url);
  return {
    frame: { w: spec.w * ART, h: spec.h * ART },
    pivot: { x: spec.pivot[0] * ART, y: spec.pivot[1] * ART },
    hull: hullOf(all, ART),
    clips,
  };
}

// One at a time, so the contact sheet keeps the sprites' order.
async function buildAll(specs) {
  const built = {};
  for (const [name, spec] of Object.entries(specs)) built[name] = await build(name, spec);
  return built;
}
const art = await buildAll({ ...objects, ...features, ...scenery });
const extra = await buildAll(extras);

// Keep alternate designs in the contact sheet and out of the live art set.
await build('antikythera-sun-and-moon', sunAndMoon);
for (const [name, spec] of Object.entries(solidWalls)) await build(`${name}-solid`, spec);

// A light pool for the night light map: a white ellipse with a tight bright core and a wide dim skirt, its alpha
// quantised to a few levels with ordered dithering so it reads as pixel art. One per radius (tiles); the renderer
// tints it per lamp.
const POOL_RADII = [0.75, 1, 2, 4];
const POOL_LEVELS = 7;
async function paintPool(r) {
  const w = 2 * Math.round(r * 48);
  const h = 2 * Math.round(w * 0.3);
  const img = new Img(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) / (w / 2) - 1;
      const dy = (y + 0.5) / (h / 2) - 1;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= 1) continue;
      const f = 0.82 * (1 - d) ** 0.85 + 0.18 * Math.max(0, 1 - d / 0.3);
      const s = f * (POOL_LEVELS - 1);
      const level = Math.min(POOL_LEVELS - 1, Math.floor(s) + (s - Math.floor(s) > bayer(x, y) ? 1 : 0));
      if (level) img.set(x, y, [255, 255, 255, Math.round((level / (POOL_LEVELS - 1)) * 255)]);
    }
  return { url: await saveSmaller(`pool-${r}`, img), w: w * ART, h: h * ART };
}
const pools = Object.fromEntries(await Promise.all(POOL_RADII.map(async (r) => [r, await paintPool(r)])));

const backdrop = {
  woodFloor: await saveSmaller('wood-floor', paintWoodFloor(false)),
  woodFloorSnow: await saveSmaller('wood-floor-snow', paintWoodFloor(true)),
  woodTrees: await saveSmaller('wood-trees', paintWoodTrees()),
  clouds: await saveSmaller('clouds', paintClouds()),
  fog: await saveSmaller('fog', paintFog()),
};

// The ground's layers, each picture saved under ground/. A layer's pieces are packed onto sheets of at most SHEET px a
// side, each GAP px from the next and on even px, so a browser at 50% zoom never blends one into its neighbour.
const SHEET = 512;
const GAP = 2;
async function groundSheets(name, pieces) {
  const sheets = [];
  let shelf = null;
  for (const p of pieces) p.slot = { img: p.img };
  for (const slot of pieces.map((p) => p.slot).sort((a, b) => b.img.h - a.img.h)) {
    const { w, h } = slot.img;
    if (w > SHEET || h > SHEET) throw new Error(`ground ${name}: a ${w}×${h} piece is over ${SHEET} px`);
    if (!shelf || shelf.x + w > SHEET) shelf = shelf && shelf.y + shelf.h + GAP + h <= SHEET ? { sheet: shelf.sheet, x: 0, y: shelf.y + shelf.h + GAP, h } : null;
    if (!shelf) {
      sheets.push({ w: 0, h: 0, slots: [] });
      shelf = { sheet: sheets.length - 1, x: 0, y: 0, h };
    }
    const sheet = sheets[shelf.sheet];
    Object.assign(slot, { sheet: shelf.sheet, sx: shelf.x, sy: shelf.y });
    sheet.slots.push(slot);
    sheet.w = Math.max(sheet.w, shelf.x + w);
    sheet.h = Math.max(sheet.h, shelf.y + h);
    shelf.x += w + GAP;
  }
  const urls = [];
  for (const [n, sheet] of sheets.entries()) {
    const img = new Img(sheet.w, sheet.h);
    for (const { img: p, sx, sy } of sheet.slots) for (let y = 0; y < p.h; y++) img.d.set(p.d.subarray(y * p.w * 4, (y + 1) * p.w * 4), ((sy + y) * sheet.w + sx) * 4);
    urls.push(await saveSmaller(`ground/${name}-${n}`, img));
  }
  return urls.map((url, n) => ({
    url,
    pieces: pieces.filter((p) => p.slot.sheet === n).map(({ img, slot, ...at }) => ({ ...at, w: img.w, h: img.h, sx: slot.sx, sy: slot.sy })),
  }));
}
const ground = [];
for (const layer of groundLayers()) {
  const { kind, name, when } = layer;
  if (kind === 'repeat') ground.push({ kind, urls: (await Promise.all(layer.pictures.map(({ name, img }) => saveSmaller(`ground/${name}`, img)))).reverse(), clip: layer.clip, when });
  else ground.push({ kind, sheets: await groundSheets(name, layer.pieces), when });
}
const fieldsTs = (o) => Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
const sheetTs = (s) => `      { url: ${JSON.stringify(s.url)}, pieces: [\n${s.pieces.map((p) => `        { ${fieldsTs(p)} },\n`).join('')}      ] },\n`;
const layerTs = ({ sheets, ...l }) => `  { ${fieldsTs(l)}${l.kind === 'repeat' ? '' : `, sheets: [\n${sheets.map(sheetTs).join('')}    ]`} },\n`;
writeFileSync(
  join(root, 'src/renderers/pixel/ground.generated.ts'),
  `// Generated by scripts/pixel/build-art.mjs. Do not edit; rerun the script.

// The ground over the wood floor, its layers in draw order, as groundLayers in art/pixel/ground.mjs lays them out.
// Every position is in px from the corner of the ground's box, which overhangs the world box by \`bleed\`.
export type GroundWhen = 'day' | 'snow';
// A picture on a sheet, placed at (x, y), its corner at (sx, sy) on the sheet.
export type GroundPiece = { x: number; y: number; w: number; h: number; sx: number; sy: number };
export type GroundSheet = { url: string; pieces: readonly GroundPiece[] };
// A repeat layer's pictures each repeat across the box, cut to the polygon \`clip\`, the first drawn on top, as
// background-image lists them. A pieces layer draws its pieces over what is under them. Every picture is plain: no
// layer masks or blends, so the page only ever draws pictures over pictures. \`when\`: 'day' shows in all weather but
// snow.
export type GroundLayer =
  | { kind: 'repeat'; urls: readonly string[]; clip: string; when: GroundWhen }
  | { kind: 'pieces'; when: GroundWhen; sheets: readonly GroundSheet[] };

export const ground: readonly GroundLayer[] = [
${ground.map(layerTs).join('')}];
`,
);

// The woods' stamps draw from their sprites' idle strips. The litter has no strip, so it gets a picture of its one frame.
const litterNames = new Map(Object.entries(litter).flatMap(([kind, list]) => list.map((spec, i) => [spec, `${kind}-${i}`])));
const stills = new Map();
const stillOf = (spec) => stills.get(spec) ?? stills.set(spec, spec.clips.idle.draw(0)).get(spec);
const woodsSprites = [];
const spriteIndex = new Map();
function woodsSprite(spec) {
  if (!spriteIndex.has(spec)) {
    if (!idleStrip.has(spec) && !litterNames.has(spec)) throw new Error(`woods: a ${spec.w}×${spec.h} sprite has no picture`);
    spriteIndex.set(spec, woodsSprites.push(spec) - 1);
  }
  return spriteIndex.get(spec);
}
// The stamps that show: those with a pixel on the box that no opaque pixel of a later stamp covers.
const BOX = { w: WORLD.w + 2 * BLEED.x, h: WORLD.h + 2 * BLEED.y };
function showing(stamps) {
  const sealed = new Uint8Array(BOX.w * BOX.h);
  const shows = stamps.map(({ spec, x: X, y: Y, flip }) => ({ spec, X, Y, flip, any: false }));
  for (const s of [...shows].reverse()) {
    const f = stillOf(s.spec);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const [a, px, py] = [f.alpha(x, y), s.X + (s.flip ? f.w - 1 - x : x), s.Y + y];
        if (!a || px < 0 || py < 0 || px >= BOX.w || py >= BOX.h || sealed[py * BOX.w + px]) continue;
        s.any = true;
        if (a === 255) sealed[py * BOX.w + px] = 1;
      }
  }
  return shows.filter((s) => s.any);
}
// The stamps in runs that are all mirrored or all not, so the page mirrors a run as one element. Each stamp comes after
// every earlier stamp whose box it overlaps, so the layer paints as before. A run takes every stamp of its kind that is
// free to draw, which keeps the runs few.
function runs(stamps) {
  const box = stamps.map(({ spec, X, Y }) => ({ x: X, y: Y, w: spec.w, h: spec.h }));
  const kind = stamps.map((s) => (s.flip ? 1 : 0));
  const waiting = stamps.map(() => 0);
  const after = stamps.map(() => []);
  for (let j = 0; j < stamps.length; j++)
    for (let i = 0; i < j; i++) {
      const [a, b] = [box[i], box[j]];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        waiting[j]++;
        after[i].push(j);
      }
    }
  const free = [[], []];
  for (let i = 0; i < stamps.length; i++) if (!waiting[i]) free[kind[i]].push(i);
  const out = [];
  let k = free[0].length ? 0 : 1;
  while (free[0].length || free[1].length) {
    if (!free[k].length) k ^= 1;
    const run = [];
    while (free[k].length) {
      // in list order within the run, which the page's HTML gzips best in
      const at = free[k].indexOf(Math.min(...free[k]));
      const [i] = free[k].splice(at, 1);
      run.push([woodsSprite(stamps[i].spec), stamps[i].X, stamps[i].Y]);
      for (const j of after[i]) if (!--waiting[j]) free[kind[j]].push(j);
    }
    out.push({ flip: k === 1, stamps: run });
    k ^= 1;
  }
  return out;
}
// What meets the ground: a trunk, a shrub's base or a rock's. Its width is that of the solid pixels no more than 4 px
// above the foot, or none for flat pebbles.
function footOf(spec) {
  const f = stillOf(spec);
  const [px, y] = spec.pivot;
  const xs = [];
  for (let j = y - 4; j < f.h; j++) for (let x = 0; x < f.w; x++) if (f.alpha(x, j) === 255) xs.push(x);
  if (!xs.length) return { x: px, y, r: 0 };
  const [from, to] = [Math.min(...xs), Math.max(...xs) + 1];
  return { x: (from + to) / 2, y, r: (to - from) / 2 };
}
const placed = Object.entries(woods()).map(([layer, stamps]) => [layer, runs(showing(stamps))]);
const pictures = await Promise.all(woodsSprites.map(async (spec) => ({ url: idleStrip.get(spec) ?? (await saveSmaller(`litter/${litterNames.get(spec)}`, stillOf(spec))), w: spec.w, h: spec.h, foot: footOf(spec) })));
writeFileSync(
  join(root, 'src/renderers/pixel/woods.generated.ts'),
  `// Generated by scripts/pixel/build-art.mjs. Do not edit; rerun the script.

// Every stamp of woods() in art/pixel/ground.mjs that shows. It draws the first frame of its sprite's picture.
// \`foot\` is the middle of what meets the ground, in px of the frame, and \`r\` half its width.
export type WoodsSprite = { url: string; w: number; h: number; foot: { x: number; y: number; r: number } };
// [sprite, x, y]: the sprite's index in \`sprites\`, and its frame's corner in px from the corner of the ground's box, which
// overhangs the world box by \`bleed\`.
export type WoodsStamp = readonly [sprite: number, x: number, y: number];
// Stamps that are all mirrored or all not. Each layer lists its runs, and each run its stamps, in paint order.
export type WoodsRun = { flip: boolean; stamps: readonly WoodsStamp[] };

export const sprites: readonly WoodsSprite[] = [
${pictures.map((s) => `  { url: ${JSON.stringify(s.url)}, w: ${s.w}, h: ${s.h}, foot: { x: ${s.foot.x}, y: ${s.foot.y}, r: ${s.foot.r} } },\n`).join('')}];

export const woods: Readonly<Record<'back' | 'front', readonly WoodsRun[]>> = {
${placed.map(([layer, list]) => `  ${layer}: [\n${list.map((r) => `    { flip: ${r.flip}, stamps: [\n${r.stamps.map((s) => `      ${JSON.stringify(s)},\n`).join('')}    ] },\n`).join('')}  ],\n`).join('')}};
`,
);

const flat = Object.entries(features).filter(([, s]) => s.flat).map(([n]) => n);

// A sprite with `parts` draws as one piece per part plus one for the rest of its frame. A part owns a region of the
// frame and stands on its own foot, given in frame px; the rest stands on the sprite's pivot. Each piece's pivot and
// its offset from the sprite's ground point, in tiles, place it exactly where the whole sprite would draw.
const parts = Object.fromEntries(
  Object.entries({ ...objects, ...features, ...scenery }).flatMap(([name, spec]) => {
    if (!spec.parts) return [];
    const at = ([x, y]) => `${x * ART}px ${y * ART}px`;
    const piece = ([x, y], clip) => {
      const { u, v } = fromIso(x - spec.pivot[0], y - spec.pivot[1]);
      return { pivot: { x: x * ART, y: y * ART }, du: u, dv: v, clip };
    };
    const frame = [[0, 0], [spec.w, 0], [spec.w, spec.h], [0, spec.h], [0, 0]];
    // the rest: the frame with every part's region cut out, each joined to the frame's corner and back
    const rest = [...frame, ...spec.parts.flatMap((p) => [...p.region, p.region[0], [0, 0]])];
    return [[name, [...spec.parts.map((p) => piece(p.foot, `polygon(${p.region.map(at).join(', ')})`)), piece(spec.pivot, `polygon(evenodd, ${rest.map(at).join(', ')})`)]]];
  }),
);

const ts = `// Generated by scripts/pixel/build-art.mjs. Do not edit; rerun the script.
import type { ArtSet, SpriteArt } from '../../garden';

// One art pixel is this many world pixels.
export const ART_PX = ${ART};

export const art: ArtSet = ${JSON.stringify(art, null, 2)};

// Scenery this style adds beyond the contract.
export const extras = ${JSON.stringify(extra, null, 2)} satisfies Record<string, SpriteArt>;

// Who stands round the camp, by sprite name in art and extras: the forest, the front corners' tree, and the low
// and tall shrubs of the clearing.
export const flora: Readonly<{ wood: readonly string[]; sapling: string; low: readonly string[]; tall: readonly string[] }> = ${JSON.stringify(flora, null, 2)};

// The trees and shrubs in the corners of the camp's square, by sprite name. They sort with the garden's pieces.
export const campTrees: readonly Readonly<{ sprite: string; at: Readonly<{ u: number; v: number }> }>[] = ${JSON.stringify(campTrees(), null, 2)};

// Light pools for the night light map, by radius in tiles; w and h are world px at scale 1.
export const pools: Readonly<Record<string, { url: string; w: number; h: number }>> = ${JSON.stringify(pools, null, 2)};

// How far the ground overhangs the world box on each side, in world px; the ground's box is the world box plus this.
export const bleed = ${JSON.stringify(BLEED)} as const;

// In front of the garden, live trees stand no further out than this many tiles; past it they are painted.
export const liveFront = ${LIVE_FRONT};

// Beside the garden, a tree this many tiles of depth (u + v) nearer than the side corner stands in front of it.
export const frontDepth = ${FRONT_DEPTH};

// Features drawn flat on the ground, under everything that stands.
export const flat: readonly string[] = ${JSON.stringify(flat)};

// Sprites drawn as several pieces, each sorting at its own foot: the pivot in the frame, the foot's offset in tiles
// from the sprite's ground point, and the CSS clip-path of the frame it shows.
export const parts: Readonly<Record<string, readonly { pivot: Readonly<{ x: number; y: number }>; du: number; dv: number; clip: string }[]>> = ${JSON.stringify(parts, null, 2)};

export const backdrop = ${JSON.stringify(backdrop, null, 2)} as const;
`;
writeFileSync(join(root, 'src/renderers/pixel/art.generated.ts'), ts);

// A contact sheet of every clip at 3×, for eyeballing the art without a browser.
const SCALE = 2;
const pad = 4;
const rows = sheet.map((s) => ({ ...s, w: s.frames.length * (s.frames[0].w + pad), h: s.frames[0].h + pad }));
const sw = Math.max(...rows.map((r) => r.w));
const sh = rows.reduce((a, r) => a + r.h, 0);
const big = new Img(sw * SCALE, sh * SCALE);
big.rect(0, 0, big.w, big.h, '#8aa040');
let oy = 0;
for (const r of rows) {
  r.frames.forEach((fr, i) => {
    const ox = i * (fr.w + pad);
    for (let y = 0; y < fr.h; y++)
      for (let x = 0; x < fr.w; x++) {
        const c = fr.get(x, y);
        if (c) big.rect((ox + x) * SCALE, (oy + y) * SCALE, SCALE, SCALE, c);
      }
  });
  oy += r.h;
}
writeFileSync(join(root, 'art/pixel/preview.png'), encodePNG(big));
// The ground textures as the ground will use them, beside their sources.
const texSheet = textureSheet();
if (texSheet) writeFileSync(join(TEXTURES, 'preview.png'), encodePNG(texSheet));
// Every tileset piece on its floor diamond, pivot marked.
const tileSheet = tilesetSheet();
if (tileSheet) writeFileSync(join(TILESETS, 'preview.png'), encodePNG(tileSheet));
console.log(tileSheet ? `tileset: ${TILESETS} (preview: ${join(TILESETS, 'preview.png')})` : `tileset: none in ${TILESETS}, painting procedurally`);
const used = Object.entries(textures).map(([name, t]) => `${name}×${t.files.length} (${t.grids.map((g) => (g.dither ? 'painted' : 'pixel art')).join(', ')})`);
console.log(used.length ? `ground textures: ${used.join(', ')} (preview: ${join(TEXTURES, 'preview.png')})` : `ground textures: none in ${TEXTURES}, painting procedurally`);
console.log(`wrote ${Object.keys(art).length} sprites, ${Object.keys(extra).length} extras, ${sheet.length} clips`);
