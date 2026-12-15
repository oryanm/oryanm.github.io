// Renders every pixel sprite to PNG strips under public/art/pixel and writes the ArtSet the renderer imports.
// Usage: node scripts/pixel/build-art.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, bayer, encodePNG, encodeWebP, hullOf, strip } from './lib.mjs';
import { ART, fromIso } from '../../art/pixel/draw.mjs';
import { antikythera as sunAndMoon } from '../../art/pixel/antikythera-sun-and-moon.mjs';
import { walls as solidWalls } from '../../art/pixel/walls.mjs';
import { BLEED, FRONT_DEPTH, LIVE_FRONT, groundLayers, paintBackWood, paintFrontWood, paintWoodFloor, paintWoodTrees } from '../../art/pixel/ground.mjs';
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

function write(file, bytes) {
  writeFileSync(join(outDir, file), bytes);
  return `${URL_BASE}/${file}?v=${createHash('sha1').update(bytes).digest('hex').slice(0, 8)}`;
}

const save = (name, img) => write(`${name}.png`, encodePNG(img));

async function saveSmaller(name, img) {
  const png = encodePNG(img);
  const webp = await encodeWebP(img);
  return png.length <= webp.length ? write(`${name}.png`, png) : write(`${name}.webp`, webp);
}

const sheet = [];

function build(name, spec) {
  const all = [];
  const clips = {};
  for (const [clipName, c] of Object.entries(spec.clips)) {
    const frames = Array.from({ length: c.frames }, (_, i) => c.draw(i));
    for (const fr of frames) if (fr.w !== spec.w || fr.h !== spec.h) throw new Error(`${name}.${clipName}: frame is ${fr.w}×${fr.h}, expected ${spec.w}×${spec.h}`);
    all.push(...frames);
    clips[clipName] = { url: save(`${name}-${clipName}`, strip(frames)), frames: c.frames, frameMs: c.ms, loop: c.loop };
    sheet.push({ name: `${name}.${clipName}`, frames });
  }
  return {
    frame: { w: spec.w * ART, h: spec.h * ART },
    pivot: { x: spec.pivot[0] * ART, y: spec.pivot[1] * ART },
    hull: hullOf(all, ART),
    clips,
  };
}

const art = Object.fromEntries(Object.entries({ ...objects, ...features, ...scenery }).map(([name, spec]) => [name, build(name, spec)]));
const extra = Object.fromEntries(Object.entries(extras).map(([name, spec]) => [name, build(name, spec)]));

// Keep alternate designs in the contact sheet and out of the live art set.
build('antikythera-sun-and-moon', sunAndMoon);
for (const [name, spec] of Object.entries(solidWalls)) build(`${name}-solid`, spec);

// A light pool for the night light map: a white ellipse with a tight bright core and a wide dim skirt, its alpha
// quantised to a few levels with ordered dithering so it reads as pixel art. One per radius (tiles); the renderer
// tints it per lamp.
const POOL_RADII = [0.75, 1, 2, 4];
const POOL_LEVELS = 7;
function paintPool(r) {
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
  return { url: save(`pool-${r}`, img), w: w * ART, h: h * ART };
}
const pools = Object.fromEntries(POOL_RADII.map((r) => [r, paintPool(r)]));

const backdrop = {
  backWood: await saveSmaller('back-wood', paintBackWood()),
  frontWood: await saveSmaller('front-wood', paintFrontWood()),
  woodFloor: await saveSmaller('wood-floor', paintWoodFloor(false)),
  woodFloorSnow: await saveSmaller('wood-floor-snow', paintWoodFloor(true)),
  woodTrees: await saveSmaller('wood-trees', paintWoodTrees()),
  clouds: await saveSmaller('clouds', paintClouds()),
  fog: await saveSmaller('fog', paintFog()),
};

// The ground's layers, each picture saved once under ground/. A layer's pieces are packed onto sheets of at most SHEET
// px a side, the same picture only once, each GAP px from the next and on even px, so the half-scale page never blends
// one into its neighbour.
const SHEET = 512;
const GAP = 2;
const groundSaved = new Map();
async function groundPicture({ name, img }) {
  if (!groundSaved.has(img)) groundSaved.set(img, await saveSmaller(`ground/${name}`, img));
  return groundSaved.get(img);
}
async function groundSheets(name, pieces) {
  const slots = new Map();
  for (const p of pieces) {
    const key = createHash('sha1').update(`${p.img.w},${p.img.h}`).update(p.img.d).digest('hex');
    if (!slots.has(key)) slots.set(key, { img: p.img });
    p.slot = slots.get(key);
  }
  const sheets = [];
  let shelf = null;
  for (const slot of [...slots.values()].sort((a, b) => b.img.h - a.img.h)) {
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
  if (kind === 'repeat') ground.push({ kind, url: await groundPicture(layer.picture), clip: layer.clip, masks: await Promise.all(layer.masks.map(groundPicture)), composite: layer.composite, when });
  else if (kind === 'pieces') ground.push({ kind, sheets: await groundSheets(name, layer.pieces), blend: layer.blend, when });
  else ground.push({ kind, floor: backdrop.woodFloor, sheets: await groundSheets(name, layer.pieces), when });
}
// The manifest keeps one piece to a line.
const fieldsTs = (o) => Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ');
const sheetTs = (s) => `      { url: ${JSON.stringify(s.url)}, pieces: [\n${s.pieces.map((p) => `        { ${fieldsTs(p)} },\n`).join('')}      ] },\n`;
const layerTs = ({ sheets, ...l }) => `  { ${fieldsTs(l)}${l.kind === 'repeat' ? '' : `, sheets: [\n${sheets.map(sheetTs).join('')}    ]`} },\n`;
writeFileSync(
  join(root, 'src/renderers/pixel/ground.generated.ts'),
  `// Generated by scripts/pixel/build-art.mjs. Do not edit; rerun the script.

// The ground over the wood floor, its layers in draw order, as groundLayers in art/pixel/ground.mjs lays them out.
// Every position is in px from the corner of the ground's box, which overhangs the world box by \`bleed\`.
export type GroundWhen = 'day' | 'snow' | 'any';
// A picture on a sheet, placed at (x, y), its corner at (sx, sy) on the sheet.
export type GroundPiece = { x: number; y: number; w: number; h: number; sx: number; sy: number };
export type GroundSheet<P extends GroundPiece = GroundPiece> = { url: string; pieces: readonly P[] };
// A repeat layer's picture repeats across the box, cut to the polygon \`clip\`, where its masks, combined by
// \`composite\`, show it. A pieces layer draws its pieces over what is under them, or multiplies it. A floorThrough
// layer's sheets are masks, each piece showing the wood floor tile through its mask, (fx, fy) being where in the tile
// the piece falls. \`when\`: 'day' shows in all weather but snow.
export type GroundLayer =
  | { kind: 'repeat'; url: string; clip: string; masks: readonly string[]; composite: 'add' | 'intersect'; when: GroundWhen }
  | { kind: 'pieces'; blend: 'normal' | 'multiply'; when: GroundWhen; sheets: readonly GroundSheet[] }
  | { kind: 'floorThrough'; floor: string; when: GroundWhen; sheets: readonly GroundSheet<GroundPiece & { fx: number; fy: number }>[] };

export const ground: readonly GroundLayer[] = [
${ground.map(layerTs).join('')}];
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

// Light pools for the night light map, by radius in tiles; w and h are world px at scale 1.
export const pools: Readonly<Record<string, { url: string; w: number; h: number }>> = ${JSON.stringify(pools, null, 2)};

// How far the ground overhangs the world box on each side, in world px; the ground and the wood floor cover the box plus this.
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
