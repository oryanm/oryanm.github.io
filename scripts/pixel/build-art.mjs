// Renders every pixel sprite to PNG strips under public/art/pixel and writes the ArtSet the renderer imports.
// Usage: node scripts/pixel/build-art.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, bayer, encodePNG, encodeWebP, hullOf, quantize, strip } from './lib.mjs';
import { ART, fromIso } from '../../art/pixel/draw.mjs';
import { antikythera as sunAndMoon } from '../../art/pixel/antikythera-sun-and-moon.mjs';
import { walls as solidWalls } from '../../art/pixel/walls.mjs';
import { BLEED, FRONT_DEPTH, LIVE_FRONT, clearOverFloor, paintBackWood, paintFrontWood, paintGround, paintWoodFloor, paintWoodTrees } from '../../art/pixel/ground.mjs';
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
mkdirSync(outDir, { recursive: true });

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

const floor = paintWoodFloor(false);
const floorSnow = paintWoodFloor(true);
const backdrop = {
  ground: await saveSmaller('ground', clearOverFloor(quantize(paintGround(false)), floor)),
  groundSnow: await saveSmaller('ground-snow', clearOverFloor(quantize(paintGround(true)), floorSnow)),
  // The layers with painted trees are not cut to 256 colours, so a new tree never merges colours.
  backWood: await saveSmaller('back-wood', paintBackWood()),
  frontWood: await saveSmaller('front-wood', paintFrontWood()),
  woodFloor: await saveSmaller('wood-floor', floor),
  woodFloorSnow: await saveSmaller('wood-floor-snow', floorSnow),
  woodTrees: await saveSmaller('wood-trees', paintWoodTrees()),
  clouds: await saveSmaller('clouds', paintClouds()),
  fog: await saveSmaller('fog', paintFog()),
};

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

// How far the ground overhangs the world box on each side, in world px; the ground image is the box plus this.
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
