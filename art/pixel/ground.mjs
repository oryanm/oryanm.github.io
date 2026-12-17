import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, P, bayer, fbm, hash, noise, tone } from './draw.mjs';
import { darker, decodePNG } from '../../scripts/pixel/lib.mjs';
import { extras, flora, scenery } from './scenery.mjs';
import { pieces, placements } from './litter.mjs';
import { textures as T } from './textures.mjs';
import { clover, colors as grass, fields, island, material, tile as meadowTile, tuft, tufts } from './meadow.mjs';
import { floor as forestFloor, share as floorShare } from './forest.mjs';
import { apron as fireApron } from './fire-apron.mjs';
import { bank as pondBank } from './pond-bank.mjs';
import { soil } from './tree-soil.mjs';
import { beds } from './wall-beds.mjs';
import { blanket, thaw } from './snow.mjs';
import { TILE, WORLD } from '../../src/garden/space.ts';
import { features, world } from '../../src/garden/world.ts';

// The ground in tile space: the camp's square [0, SIZE]², meadow in front of it, and a band of forest all round. A
// repeating floor tile (paintWoodFloor) lies under it all, out to every window edge. Over it, inside a box that
// overhangs the world box by BLEED, `groundLayers` lays the lawn and the meadow out of small pictures: a repeating
// block of grass toned in broad patches, the dry ground, clover and wildflowers, the walls' shade, the lawn's edge into
// the wood, and the beds and aprons. The trees stand above every floor: each one stamped from its own picture over the
// box (woods), and a repeating tile of the same trees (paintWoodTrees) past it. The weather layers overhang the world box
// by BLEED too.
export const SIZE = world.size;
export const BLEED = { x: 800, y: 360 };
const W = WORLD.w + 2 * BLEED.x;
const H = WORLD.h + 2 * BLEED.y;
const ORIGIN = { x: WORLD.origin.x + BLEED.x, y: WORLD.origin.y + BLEED.y };
const HALF = { w: TILE.w / 2, h: TILE.h / 2 };
// Live trees stand up to this far outside the camp's square (the core's forest ring).
const LIVE = -world.forest.outer[0].u + 0.4;
// In front, only the ring's first row is live; past it the shrubs are painted so they sort with the painted wood.
export const LIVE_FRONT = 2.4;
// Beside the garden, a tree is in front of it once it stands this many tiles of depth (u + v) nearer than the side
// corner. Painted trees past that line go on the front wood's layer and live ones sort with the front shrubs; the
// rest stay behind the back walls.
export const FRONT_DEPTH = 0.6;

// Where the ground art centres its fire pit, tree-house dirt and pond bank.
const centre = (poly) => ({ u: poly.reduce((s, p) => s + p.u, 0) / poly.length, v: poly.reduce((s, p) => s + p.v, 0) / poly.length });
const FIRE = centre(features.bonfire.polygon);
const TREE = centre(features.treeHouse.polygon);
const POND = centre(features.pond.polygon);

export function toUV(x, y) {
  const a = (x + 0.5 - ORIGIN.x) / HALF.w;
  const b = (y + 0.5 - ORIGIN.y) / HALF.h;
  return { u: (a + b) / 2, v: (b - a) / 2 };
}

const dist = (u, v, cu, cv) => Math.hypot(u - cu, v - cv);

// Worley: distance to the nearest and second-nearest jittered point in a grid of `cell`-sized cells.
function worley(u, v, cell, seed) {
  const gu = Math.floor(u / cell);
  const gv = Math.floor(v / cell);
  let d1 = Infinity;
  let d2 = Infinity;
  let id = 0;
  let cu0 = 0;
  let cv0 = 0;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const cu = (gu + i + 0.15 + hash(gu + i, gv + j, seed) * 0.7) * cell;
      const cv = (gv + j + 0.15 + hash(gu + i, gv + j, seed + 1) * 0.7) * cell;
      const d = Math.hypot(u - cu, v - cv);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash(gu + i, gv + j, seed + 2);
        cu0 = cu;
        cv0 = cv;
      } else if (d < d2) d2 = d;
    }
  return { d1, d2, id, cu: cu0, cv: cv0 };
}

// A tile's colour `k` (0..1) deeper in shade: four dithered steps, each darker and cooler.
const SHADES = [1, 0.86, 0.72, 0.58];
const shadeLevel = (k, x, y) => Math.max(0, Math.min(SHADES.length - 1, Math.round(k * (SHADES.length - 1) + (bayer(x, y) - 0.5) * 0.8)));
const shades = new Map();
function shaded(c, k, x, y) {
  const level = shadeLevel(k, x, y);
  if (!level) return c;
  const key = ((c[0] << 16) | (c[1] << 8) | c[2]) * SHADES.length + level;
  if (!shades.has(key)) shades.set(key, darker(c, SHADES[level]));
  return shades.get(key);
}

// The floor diamond: the shape of a snow piece, and of the wood floor's meadow tiles.
const DIAMOND = { w: TILE.w, h: TILE.h - 1 };
const PIVOT = [DIAMOND.w / 2, (DIAMOND.h - 1) / 2];
const inDiamond = (x, y) => Math.abs(x - (DIAMOND.w - 1) / 2) < 2 + 2 * Math.min(y, DIAMOND.h - 1 - y);
function readPiece(dir, file, what) {
  const img = decodePNG(readFileSync(join(dir, file)));
  if (img.w !== DIAMOND.w || img.h !== DIAMOND.h) throw new Error(`${what}: ${file} is ${img.w}×${img.h}, expected ${DIAMOND.w}×${DIAMOND.h}`);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if ((img.alpha(x, y) === 255) !== inDiamond(x, y) || (img.alpha(x, y) && img.alpha(x, y) < 255)) throw new Error(`${what}: ${file} is not the floor diamond at ${x},${y}`);
  return { img, pivot: PIVOT };
}

// Finished snow, when art/sprites/snow holds it: snow and its -patch and -spot kinds, with -2, -3 variants, each the
// floor diamond. There is one material, so any piece meets any other. The blanket of snow.mjs (G7) now covers the lawn,
// the meadow and the forest floor in winter, so the pieces go unpainted; while they are there, the fire's apron thaws and
// the snow lawn runs over the tree's patch and the pond's apron.
const SNOW_DIR = join(dirname(fileURLToPath(import.meta.url)), '../sprites/snow');
function finishedSnow() {
  if (!existsSync(SNOW_DIR)) return null;
  const found = {};
  for (const file of readdirSync(SNOW_DIR).sort()) {
    const m = /^snow(?:-(patch|spot))?(?:-\d+)?\.png$/.exec(file);
    if (m) (found[m[1] ?? 'plain'] ??= []).push(readPiece(SNOW_DIR, file, 'snow'));
  }
  if (!found.plain) throw new Error(`snow: ${SNOW_DIR} has no plain snow piece`);
  return found;
}
const SNOW = finishedSnow();

// How dry each grid corner is: 0 green, 1 half-dry, 2 dry. Dry ground comes in broad patches, more likely where it is worn
// bare round the fire and under the tree house, and never in the wood behind the garden, where the repeating wood
// tile takes over and is all green. Wherever two opposite corners of a tile would be dry alone, the whole tile dries,
// until none is left. Every corner beside a dry one is half-dry, so each dry patch wears a half-dry band and no tile
// holds both green and dry.
const SPAN = 160;
const REACH = 64;
function dryField() {
  const d = new Uint8Array(SPAN * SPAN);
  const worn = (u, v, c) => 0.22 * Math.max(0, 1 - dist(u, v, c.u, c.v) / 3.5);
  for (let i = 0; i < SPAN; i++)
    for (let j = 0; j < SPAN; j++) {
      const [u, v] = [i - REACH, j - REACH];
      const w = wilds(u, v);
      d[i * SPAN + j] = !(w.tiled && w.depth > 0) && fbm(u * 0.16, v * 0.16, 91) + worn(u, v, FIRE) + worn(u, v, TREE) > 0.6 ? 1 : 0;
    }
  // Wherever a tile has two opposite corners green and the other two not, none of its corners stays green.
  const settle = () => {
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < SPAN - 1; i++)
        for (let j = 0; j < SPAN - 1; j++) {
          const at = [i * SPAN + j, (i + 1) * SPAN + j, (i + 1) * SPAN + j + 1, i * SPAN + j + 1];
          const [n, e, s, w] = at.map((k) => d[k] > 0);
          if (n !== s || e !== w || n === e) continue;
          for (const k of at) d[k] = Math.max(d[k], 1);
          again = true;
        }
    }
  };
  settle();
  const banded = d.map((dry, k) => {
    const [i, j] = [Math.floor(k / SPAN), k % SPAN];
    if (dry) return 2;
    if (!i || !j || i === SPAN - 1 || j === SPAN - 1) return 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (d[(i + di) * SPAN + j + dj]) return 1;
    return 0;
  });
  d.set(banded);
  settle();
  return d;
}
let field;
const dry = (u, v) => (u >= -REACH && v >= -REACH && u < SPAN - REACH && v < SPAN - REACH ? (field ??= dryField())[(u + REACH) * SPAN + v + REACH] : 0);

// The piece for ground tile (i, j) from a material's kinds. Patch pieces gather in patches of their own.
const variant = (list, r) => list[Math.floor(r * list.length)];
function pieceOf(fits, i, j) {
  const r = hash(i, j, 90);
  const kind = fits.spot && r < 0.06 ? fits.spot : fits.patch && fbm(i * 0.3, j * 0.3, 92) + (r - 0.5) * 0.3 > 0.58 ? fits.patch : fits.plain;
  return variant(kind, hash(i, j, 94));
}
const memo = (piece) => {
  const seen = new Map();
  return (i, j) => {
    const key = (i + REACH) * SPAN + j + REACH;
    if (!seen.has(key)) seen.set(key, piece(i, j));
    return seen.get(key);
  };
};
const snowPiece = SNOW && memo((i, j) => pieceOf(SNOW, i, j));
// The snow of snow.mjs (G7): one 320x160 blanket repeating in ground pixels, shaded as the snow pieces were.
const BLANKET = blanket();
const blanketAt = (x, y) => BLANKET.get(((x % 320) + 320) % 320, ((y % 160) + 160) % 160);
const snowAt = (x, y, shade) => (shade > 0 ? shaded(blanketAt(x, y), shade, x, y) : blanketAt(x, y));
const FIRE_ART = fireApron();

// The tile pieces `piece(i, j)` laid pixel for pixel. The diamonds tessellate exactly, so the pixel belongs to the tile
// under it or to one of that tile's four neighbours.
const NEAR = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]];
function tileGrass(x, y, piece) {
  const at = toUV(x, y);
  for (const [di, dj] of NEAR) {
    const [i, j] = [Math.floor(at.u) + di, Math.floor(at.v) + dj];
    const t = piece(i, j);
    const c = t.img.get(x - (ORIGIN.x + (i - j) * HALF.w - t.pivot[0]), y - (ORIGIN.y + (i + j + 1) * HALF.h - t.pivot[1]));
    if (c) return c;
  }
  return null;
}

// How far below full light a tile of grass stops looking lit, and how fast it darkens from there.
const tileShade = (t) => (0.42 - t) / 0.45;

// Wildflower specks: rare clusters of a few petals around a lighter heart.
function flower(x, y, seed, rate) {
  const gx = Math.floor(x / 11);
  const gy = Math.floor(y / 7);
  if (hash(gx, gy, seed) > rate) return null;
  const fx = gx * 11 + 2 + Math.floor(hash(gx, gy, seed + 1) * 7);
  const fy = gy * 7 + 1 + Math.floor(hash(gx, gy, seed + 2) * 5);
  const c = P.flowers[Math.floor(hash(gx, gy, seed + 3) * 6)];
  if (x === fx && y === fy) return P.flowers[3];
  if (Math.abs(x - fx) + Math.abs(y - fy) === 1) return c;
  return null;
}

// Is this side of a stone facing the light? Screen up-left of the stone's centre is lit, down-right is in shade.
const facing = (du, dv) => (du - dv) * 2 + (du + dv) * 1.2;

// Cobbles: each stone its own tone, a lit upper-left rim, a shaded lower-right rim, mossy grout between.
function cobble(u, v, x, y, snow, scale = 2.4) {
  const w = worley(u * scale, v * scale * 1.15, 1, 31);
  const gap = w.d2 - w.d1;
  if (gap < 0.11) return snow && hash(x, y, 2) < 0.5 ? P.snow[1] : hash(x, y, 5) < 0.3 ? P.grass[1] : P.stone[0];
  if (snow && fbm(u * 3, v * 3, 3) > 0.45) return tone(P.snow, 0.7 + fbm(u * 6, v * 6, 4) * 0.3, x, y);
  let t = 0.42 + w.id * 0.3;
  if (gap < 0.24) t += facing(u * scale - w.cu, v * scale * 1.15 - w.cv) < 0 ? 0.22 : -0.2;
  return tone(P.stone, t + (hash(x, y, 7) - 0.5) * 0.06, x, y);
}

// Stone from a texture, under drifts of snow in winter; null when there is no texture.
function paved(tex, u, v, x, y, snow) {
  if (!tex) return null;
  if (snow && fbm(u * 3, v * 3, 3) > 0.45) return tone(P.snow, 0.7 + fbm(u * 6, v * 6, 4) * 0.3, x, y);
  return tex.at({ u, v, x, y });
}

// How much of each back wall stands at t tiles from the tree corner, read off its segments' wear: all of it where it
// stands whole or worn, less across a broken stretch toward its far end, a little where it lies in rubble, none in a
// gap. `sides[axis].at` is that height; `.shade` blurs it along the wall, so the shade it casts fades where it falls.
const STANDS = { whole: [1, 1], worn: [1, 1], broken: [1, 0.3], rubble: [0.12, 0.12] };
const RES = 20;
const sides = Object.fromEntries(
  ['u', 'v'].map((axis) => {
    const height = (t) => {
      const w = world.walls.find((s) => s.axis === axis && t >= s.from[axis] && t <= s.to[axis]);
      if (!w) return 0;
      const [near, far] = STANDS[w.wear];
      return near + ((far - near) * (t - w.from[axis])) / (w.to[axis] - w.from[axis]);
    };
    const at = Array.from({ length: (SIZE + 4) * RES + 1 }, (_, i) => height(i / RES - 2));
    const shade = at.map((_, i) => {
      const near = at.slice(Math.max(0, i - RES), i + RES + 1);
      return near.reduce((s, h) => s + h, 0) / near.length;
    });
    const read = (list) => (t) => list[clamp(Math.round((t + 2) * RES), 0, list.length - 1)];
    return [axis, { at: read(at), shade: read(shade) }];
  }),
);

// Light across the lawn: broad patches, then shade where the walls stand.
function lawnLight(u, v) {
  const macro = fbm(u * 0.32, v * 0.32, 1);
  const mid = fbm(u * 1.4, v * 1.4, 2);
  const t = 0.56 + (macro - 0.5) * 0.4 + (mid - 0.5) * 0.22;
  const cast = (height, d) => height * Math.max(0, 1 - d / 1.3) ** 1.6;
  return t - 0.6 * Math.max(cast(sides.u.shade(u), Math.abs(v)), cast(sides.v.shade(v), Math.abs(u)));
}

const inCourt = (u, v) => u >= 0 && v >= 0 && u <= SIZE && v <= SIZE;

// Light on the grass that is not forest: the lawn's, and in the meadow broad patches of its own that the lawn's runs
// into over the first tiles past the edge.
function light(u, v) {
  if (inCourt(u, v)) return lawnLight(u, v);
  const t = 0.6 + (fbm(u * 0.3, v * 0.3, 25) - 0.5) * 0.3 + (fbm(u * 1.2, v * 1.2, 20) - 0.5) * 0.35;
  return t + (lawnLight(u, v) - t) * clamp(1 - wilds(u, v).ahead / 2, 0, 1);
}

// The wildflower at ground pixel (x, y), if one blooms there: scattered on the lawn where it is lit, and on the meadow
// thicker in patches. None grow in the wood.
function wildflower(x, y) {
  const { u, v } = toUV(x, y);
  if (inCourt(u, v)) return lawnLight(u, v) > 0.35 ? flower(x, y, 41, 0.07) : null;
  if (wilds(u, v).forest) return null;
  return flower(x, y, 23, 0.04 + Math.max(0, fbm(u * 0.4, v * 0.4, 26) - 0.55) * 0.6);
}

const snowLawn = (u, v, x, y) => snowAt(x, y, tileShade(lawnLight(u, v)));

// The beds along the back walls, drawn in wall-beds.mjs (G6) from the walls' standing heights and the meadow's
// dryness. They are built on first use, since `dry` and `sides` need the whole module.
let bedsPaint;
const wallBeds = (u, v) => (bedsPaint ??= beds(sides, SIZE, dry))(u, v);

const clamp = (t, a, b) => Math.max(a, Math.min(b, t));

// Forest on every side, with a clearing of meadow in front of the garden, its edges ragged past the live ring.
// `depth` is how far into the wood a point is: past the live ring behind and beside, past the clearing's edge in front.
// `fronting` is the wood in front of the garden: every tree in it stands in front of the garden's pieces, so it goes on
// a layer of its own above them (woods().front), and its crowns may overlap them.
// `tiled` is the wood behind and beside the garden.
const CLEARING = 4;
function wilds(u, v) {
  const behind = -Math.min(u, v);
  const ahead = Math.max(u, v) - SIZE;
  const rag = fbm(u * 0.22, v * 0.22, 120);
  const side = clamp((ahead - 3) / 3, 0, 1) * rag * 2.5;
  const edge = CLEARING + (rag - 0.5) * 1.2;
  const [back, front] = [behind - LIVE, ahead - edge];
  const forest = behind > -side || ahead > edge;
  const nearer = u + v > SIZE + FRONT_DEPTH;
  return { forest, behind, ahead, side, edge, depth: Math.max(back, front), nearer, tiled: forest && !nearer, fronting: forest && nearer };
}

// The wood's floor is full this many tiles past the live ring behind and beside the garden, and this many past the
// clearing's edge in front.
const PAINTED_FLOOR = 1.8;

const CLEARING_RADIUS_TILES = 14.3;
const HALF_CROWN_TILES = 0.5;
const isPastClearing = (u, v, liftPx = 0) => {
  const lift = liftPx / TILE.h;
  return Math.hypot(u - lift - SIZE / 2, v - lift - SIZE / 2) > CLEARING_RADIUS_TILES + HALF_CROWN_TILES;
};
const isTreeHouseCorner = (u, v) => u + v < SIZE / 2;
const inFrontMeadow = (u, v) => Math.max(u, v) > SIZE && Math.min(u, v) > -LIVE;
const inWoodedCorner = (u, v) => isPastClearing(u, v) && (inFrontMeadow(u, v) || (inCourt(u, v) && !isTreeHouseCorner(u, v)));
const inRightCorner = (u, v) => u - v > SIZE / 2;

// The front of the live ring: low shrubs just past the garden's front edges.
export const inFront = (u, v) => (u > SIZE + 0.3 && v > -0.3) || (v > SIZE + 0.3 && u > -0.3);

// How far the wood's floor of forest.mjs has come over the grass at (u, v): 0 outside the forest, 1 where only the
// floor shows.
function depthAt(u, v) {
  const { forest, behind, ahead, side, edge } = wilds(u, v);
  return forest ? clamp(Math.max((behind + side) / (LIVE + PAINTED_FLOOR), (ahead - edge) / PAINTED_FLOOR), 0, 1) : 0;
}

// The bare aprons round the fire pit and the pond. `reach` is 1 on the edge the code paints, wider out. A finished
// apron replaces the code's on bare ground: a picture of the box round reach < MAY, opaque over all of reach < MUST,
// the rest opaque or not as the art likes. Each is drawn about its centre, the fire's in fire-apron.mjs (G3) and the
// pond's in pond-bank.mjs (G4), and laid on its box with that centre on the feature's. The tree's soil (G5) joins them
// below. Where an apron is transparent the lawn shows. Snow keeps the code's paint, unless there is finished snow: then
// the snow lawn covers every apron, all but the fire's, whose thawed ring of snow.mjs (G7) shows its apron's ash.
const MUST = 0.8;
const MAY = 1.2;
const pixelOf = (at) => [Math.round(ORIGIN.x + (at.u - at.v) * HALF.w), Math.round(ORIGIN.y + (at.u + at.v) * HALF.h)];
const apronBox = (reach, at) => {
  const [cx, cy] = pixelOf(at);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let y = cy - 160; y <= cy + 160; y++)
    for (let x = cx - 240; x <= cx + 240; x++) {
      const { u, v } = toUV(x, y);
      if (reach(u, v) >= MAY) continue;
      Object.assign(box, { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) });
    }
  return { x: box.x0, y: box.y0, w: box.x1 - box.x0 + 1, h: box.y1 - box.y0 + 1 };
};
export const APRONS = Object.fromEntries(
  Object.entries({
    fire: { at: FIRE, reach: (u, v) => dist(u, v, FIRE.u, FIRE.v) / 1.45 },
    pond: { at: POND, reach: (u, v) => Math.hypot((u - POND.u) / 1.6, (v - POND.v) / 1.4) / 1.3 },
  }).map(([name, a]) => [name, { ...a, box: apronBox(a.reach, a.at) }]),
);
// Whether ground pixel (x, y) is in an apron's limits: 'must' be covered, 'may' be, or neither.
export function apronZone(name, x, y) {
  const { u, v } = toUV(x, y);
  const r = APRONS[name].reach(u, v);
  return r < MUST ? 'must' : r < MAY ? 'may' : null;
}
// Each apron's drawing and the module it is drawn in.
const DRAWN = { fire: [fireApron, 'fire-apron.mjs'], pond: [pondBank, 'pond-bank.mjs'] };
// A drawn apron, cut to its box with its centre on the feature's.
function drawnApron(name) {
  const { at, box } = APRONS[name];
  const art = DRAWN[name][0]();
  const img = new Img(box.w, box.h);
  const [cx, cy] = pixelOf(at);
  const [dx, dy] = [box.x - cx + Math.floor(art.w / 2), box.y - cy + Math.floor(art.h / 2)];
  for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) img.set(x, y, art.get(x + dx, y + dy));
  return img;
}
function finishedAprons() {
  const out = [];
  for (const [name, { box }] of Object.entries(APRONS)) {
    const [src, img] = [DRAWN[name][1], drawnApron(name)];
    for (let y = 0; y < img.h; y++)
      for (let x = 0; x < img.w; x++) {
        const [a, zone] = [img.alpha(x, y), apronZone(name, box.x + x, box.y + y)];
        if (a && a < 255) throw new Error(`ground: ${src} is half transparent at ${x},${y}`);
        if (a && !zone) throw new Error(`ground: ${src} reaches past its limit at ${x},${y}`);
        if (!a && zone === 'must') throw new Error(`ground: ${src} leaves bare ground uncovered at ${x},${y}`);
      }
    out.push({ img, box });
  }
  return out;
}
// The soil under the tree house, drawn about the tree's pivot in tree-soil.mjs (G5), laid on its own picture's box with
// that centre on the tree's. The code paints no bare earth there, so the soil need cover nothing: the lawn shows
// wherever it is transparent. It must stay clear of the other aprons, since a pixel takes the first apron it is in.
function treeSoil(others) {
  const img = soil();
  const [cx, cy] = pixelOf(TREE);
  const box = { x: cx - Math.floor(img.w / 2), y: cy - Math.floor(img.h / 2), w: img.w, h: img.h };
  for (let i = 0; i < img.d.length; i += 4)
    if (img.d[i + 3] && img.d[i + 3] < 255) throw new Error(`ground: tree-soil.mjs is half transparent at ${(i / 4) % img.w},${Math.floor(i / 4 / img.w)}`);
  for (const { box: o } of others)
    if (box.x < o.x + o.w && o.x < box.x + box.w && box.y < o.y + o.h && o.y < box.y + box.h) throw new Error('ground: tree-soil.mjs overlaps another apron');
  return { img, box };
}
const APRON_ART = (() => {
  const aprons = finishedAprons();
  return [...aprons, treeSoil(aprons)];
})();
// A finished apron's colour at (x, y); false inside its box where it is transparent; null outside every finished one.
function apron(x, y) {
  for (const { img, box } of APRON_ART)
    if (x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h) return img.get(x - box.x, y - box.y) ?? false;
  return null;
}

// In snow, stones fallen from the wall into the grass where it lies in rubble: small blocks lit on their upper left,
// thinning out `edge` tiles from the wall's line, most of them under snow. Daylight's are in wall-beds.mjs.
function fallenStone(u, v, x, y, snow, edge) {
  const w = worley(u * 4, v * 4, 1, 170);
  if (w.d1 > 0.3 || w.id > 0.55 * (1 - edge / 1.2)) return null;
  if (snow && hash(x, y, 171) < 0.6) return tone(P.snow, 0.6 + hash(x, y, 172) * 0.3, x, y);
  return tone(P.stone, 0.38 + w.id * 0.4 + (facing(u * 4 - w.cu, v * 4 - w.cv) < 0 ? 0.15 : -0.12), x, y);
}

// What lies over the lawn at (u, v) in the camp's square; null where the lawn shows.
function cover(u, v, x, y, snow) {
  const edge = Math.min(u, v);
  // In daylight the beds of wall-beds.mjs line the walls, over the aprons, and the ground beneath shows wherever they
  // leave it. In snow the kerb and the bed run under the wall as far as it stands, ending raggedly where it lies in
  // rubble or is gone; there fallen stones lie in the grass.
  if (!snow) {
    const c = wallBeds(u, v);
    if (c) return c;
  } else if (edge < 1.2) {
    const along = v <= u ? sides.u.at(u + (fbm(u * 2, v * 7, 160) - 0.5) * 1.6) : sides.v.at(v + (fbm(u * 7, v * 2, 161) - 0.5) * 1.6);
    if (along > 0.2) {
      if (edge < 0.12) return tone(P.stone, 0.4 + hash(x, y, 3) * 0.2, x, y);
      if (edge < 0.62) return tone(P.snow, 0.35 + fbm(u * 3, v * 3, 4) * 0.4, x, y);
    } else {
      const stone = fallenStone(u, v, x, y, snow, edge);
      if (stone) return stone;
    }
  }
  const finished = apron(x, y);
  const fire = dist(u, v, FIRE.u, FIRE.v);
  if (snow && SNOW) {
    const [fx, fy] = pixelOf(FIRE);
    const [lx, ly] = [x - fx, y - fy];
    if (Math.abs(lx) <= 72 && Math.abs(ly) <= 40) {
      const lawn = snowLawn(u, v, x, y);
      const c = thaw(lx, ly, FIRE_ART.get(79 + lx, 40 + ly), lawn);
      return c === lawn ? null : c;
    }
  }
  if (!snow && finished) return finished;
  if (!snow && finished === false) return null;
  if (fire < 1.45) {
    if (fire > 1.3) return paved(T.cobble, u, v, x, y, snow) ?? cobble(u, v, x, y, snow, 6);
    if (snow && fire > 0.9) return tone(P.snow, 0.6, x, y);
    if (T.sand) return T.sand.at({ u, v, x, y }, (fire - 0.6) * 0.4 - 0.15);
    return tone(P.sand, 0.2 + hash(x, y, 13) * 0.4 + (fire - 0.6) * 0.4, x, y, 0.8);
  }
  // In snow, the patch under the tree house, about as wide as its roots spread, with grass in clumps round its rim.
  // Without snow the tree's soil is a finished apron above.
  const tree = dist(u, v, TREE.u, TREE.v);
  const rim = 1.5 + (noise(u * 3, v * 3, 60) - 0.5) * 0.5;
  if (snow && tree < rim && noise(u * 11, v * 11, 65) > 0.72 - (rim - tree)) return SNOW ? null : tone(P.snow, 0.3 + fbm(u * 4, v * 4, 61) * 0.4, x, y);
  const pond = Math.hypot((u - POND.u) / 1.6, (v - POND.v) / 1.4);
  if (pond < 1.3 && !(snow && SNOW)) return (!snow && T.sand?.at({ u, v, x, y })) || tone(snow ? P.snow : P.sand, 0.35 + hash(x, y, 64) * 0.35, x, y);
  return null;
}

// Still scenery painted in: the near band of wood, the clearing's shrubs and olives, and the wood in front.
const named = (n) => ({ ...scenery, ...extras })[n];
const FOREST = flora.wood.map(named);
const LOW = flora.low.map(named);
const SPRUCES = flora.wood.filter((n) => n.startsWith('spruce')).map(named);
const TALL = flora.tall.map(named);
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// The spruces that may stand `ahead` tiles in front of the garden: those whose tips reach no higher than RAIL px above
// its front edge, so the garden stays in view. A tree's foot is a tile's height lower on screen for each tile it stands out.
const RAIL = 40;
const frontSpruces = (ahead) => FOREST.filter((s) => s.pivot[1] <= ahead * TILE.h + RAIL);

function plantings() {
  const corners = [toUV(0, 0), toUV(W, 0), toUV(0, H + 160), toUV(W, H + 160)];
  const [u0, u1] = [Math.min(...corners.map((c) => c.u)), Math.max(...corners.map((c) => c.u))];
  const [v0, v1] = [Math.min(...corners.map((c) => c.v)), Math.max(...corners.map((c) => c.v))];
  const out = [];
  const STEP = 1.25;
  for (let gu = Math.floor(u0 / STEP); gu <= u1 / STEP; gu++)
    for (let gv = Math.floor(v0 / STEP); gv <= v1 / STEP; gv++) {
      const u = (gu + 0.5 + (hash(gu, gv, 130) - 0.5) * 0.75) * STEP;
      const v = (gv + 0.5 + (hash(gu, gv, 131) - 0.5) * 0.75) * STEP;
      const { forest, ahead } = wilds(u, v);
      if (forest || !painted(u, v, ahead)) continue;
      const r = hash(gu, gv, 132);
      const grove = fbm(u * 0.28, v * 0.28, 134);
      let spec = null;
      if (ahead > 3.5 && grove > 0.55 && r < 0.12) spec = pick(TALL, hash(gu, gv, 135));
      else if (r < 0.1 + Math.max(0, grove - 0.45) * 0.9) spec = pick(LOW, hash(gu, gv, 135));
      if (spec) out.push({ x: ORIGIN.x + (u - v) * HALF.w, y: ORIGIN.y + (u + v) * HALF.h, spec, flip: hash(gu, gv, 133) < 0.5, fronting: false });
    }
  return [...out, ...litter(), ...forestTrees()];
}

// The rocks and fallen wood of litter.mjs, each where its placement puts it. They are painted on the back wood's
// layer, under every live sprite, so only low ones stand in the camp's square.
const litter = () =>
  placements.map(([kind, i, u, v]) => ({ x: ORIGIN.x + (u - v) * HALF.w, y: ORIGIN.y + (u + v) * HALF.h, spec: pieces[kind][i], flip: false, fronting: false }));

// Whether the ground paints the wood at (u, v): everything outside the live ring, and in front of the garden
// everything past its first row. The corners' trees go by inWoodedCorner instead.
const painted = (u, v, ahead) => {
  const ring = u >= -LIVE && v >= -LIVE && u <= SIZE + LIVE && v <= SIZE + LIVE;
  return !ring || (inFront(u, v) && ahead > LIVE_FRONT);
};

const LEAFY_SHARE_OF_HEIGHT = 0.85;
const NON_SPRUCES_KEPT = 0.5;
const RIGHT_CORNER_LEFT_BARE = 0.45;
function cornerPick({ spec }, tree, u, v, cx, cy) {
  const fits = (s) => isPastClearing(u, v, s.pivot[1] * LEAFY_SHARE_OF_HEIGHT);
  if (!tree) return fits(spec) ? spec : null;
  if (inRightCorner(u, v) && hash(cx, cy, 145) < RIGHT_CORNER_LEFT_BARE) return null;
  if (fits(spec) && (SPRUCES.includes(spec) || hash(cx, cy, 148) < NON_SPRUCES_KEPT)) return spec;
  return pick(SPRUCES.filter(fits), hash(cx, cy, 144)) ?? null;
}

// The wood's trees and shrubs over the image, in the 32×32 px cells of the wood tile's grid. In the bleed they are the
// wood tile's own, so the image and the tile past its edge are one wood; inside the world box each cell has its own,
// so the wood in view never repeats. Trees standing just off the image still reach into it. Near the garden's front a
// tree too tall for its spot gives way to a shorter one, so the garden stays in view.
function forestTrees() {
  const out = [];
  const M = 300;
  const inBox = (x, y) => x >= BLEED.x && x < W - BLEED.x && y >= BLEED.y && y < H - BLEED.y;
  for (let cy = Math.floor(-M / CELL); cy < (H + M) / CELL; cy++)
    for (let cx = Math.floor(-M / CELL); cx < (W + M) / CELL; cx++) {
      const [ox, oy] = [cx * CELL + wrap(BLEED.x - WOOD_INSET, CELL), cy * CELL + wrap(BLEED.y - WOOD_INSET, CELL)];
      const own = inBox(ox + CELL / 2, oy + CELL / 2);
      const [gx, gy] = own ? [cx, cy] : [wrap(ox + WOOD_INSET - BLEED.x, WOOD.w) / CELL, wrap(oy + WOOD_INSET - BLEED.y, WOOD.h) / CELL];
      const seed = own ? 240 : 140;
      for (const [t, tree] of [[cellTree(gx, gy, seed), true], [cellShrub(gx, gy, seed), false]]) {
        if (!t) continue;
        const [x, y] = [ox + t.x, oy + t.y];
        const { u, v } = toUV(x, y);
        const { forest, ahead, nearer, fronting } = wilds(u, v);
        if (!forest || !painted(u, v, ahead)) {
          const spec = inWoodedCorner(u, v) && cornerPick(t, tree, u, v, cx, cy);
          if (spec) out.push({ ...t, x, y, spec, fronting: nearer, inCamp: inCourt(u, v) });
          continue;
        }
        const fits = tree && fronting ? frontSpruces(ahead) : null;
        const spec = !fits || fits.includes(t.spec) ? t.spec : (fits[Math.floor(hash(cx, cy, 144) * fits.length)] ?? FOREST.at(-1));
        out.push({ ...t, x, y, spec, fronting });
      }
    }
  return out;
}

const frames = new Map();
function stillOf(spec) {
  if (!frames.has(spec)) frames.set(spec, spec.clips.idle.draw(0));
  return frames.get(spec);
}

// Sprites with their feet at (x, y) as stamps with their corner at (x, y), back to front.
const stamped = (trees) =>
  [...trees].sort((a, b) => a.y - b.y).map(({ x, y, spec, flip, fronting }) => ({ spec, x: Math.round(x - spec.pivot[0]), y: Math.round(y - spec.pivot[1]), flip, fronting }));

const paint = (img, stamps) => {
  for (const { spec, x, y, flip } of stamps) img.blit(stillOf(spec), x, y, { flip });
  return img;
};

// Paint sprites' first frames with their feet at (x, y), back to front.
const plant = (img, trees) => paint(img, stamped(trees));

// The painted scenery as stamps on the ground's box, in paint order: `back` behind the walls, `front` in front of the
// garden. Both are the same in snow.
export function woods() {
  const stamps = stamped(plantings().filter((t) => !t.inCamp));
  return { back: stamps.filter((s) => !s.fronting), front: stamps.filter((s) => s.fronting) };
}

export function campTrees() {
  const names = new Map(Object.entries({ ...scenery, ...extras }).map(([name, spec]) => [spec, name]));
  return plantings().filter((t) => t.inCamp).map(({ spec, x, y }) => ({ sprite: names.get(spec), at: toUV(x, y) }));
}

// Each layer painted whole, which src/renderers/pixel/woods.test.ts holds the page's stamps to.
export const paintBackWood = () => paint(new Img(W, H), woods().back);
export const paintFrontWood = () => paint(new Img(W, H), woods().front);

// The wood past the image: a seamless floor tile under everything, and a tile of trees (about one per 32×32 px) above
// every floor. The trees are painted three tiles wide and high so crowns that cross an edge wrap, then cropped to the
// middle.
export const WOOD = { w: 960, h: 640 };
// How far the wood layers overhang the world box: `inset` on .wood and .wood-trees in pixel.css. The tiles repeat from
// that corner.
export const WOOD_INSET = 4000;
const wrap = (a, n) => ((a % n) + n) % n;
// The green meadow of the wood tile's own ground tiles. The repeat is a whole number of ground tiles each way and is
// laid on the ground's own grid, so the meadow wraps.
const woodMeadow = () => {
  const seen = new Map();
  return (i, j) => {
    const [a, b] = [wrap(i - j, WOOD.w / HALF.w), wrap(i + j, WOOD.h / HALF.h)];
    const key = a * WOOD.h + b;
    if (!seen.has(key)) seen.set(key, { img: meadowTile((a + b) / 2, (b - a) / 2, () => 0), pivot: PIVOT });
    return seen.get(key);
  };
};
const woodGrass = woodMeadow();
// The tree in cell (gx, gy) of a 32×32 px grid, its feet relative to the cell's corner. `seed` picks the hash salts.
// One cell in five stands empty, so the canopy covers about 85% of the wood's floor.
const CELL = 32;
const cellTree = (gx, gy, seed) =>
  hash(gx, gy, seed + 4) < 0.2
    ? null
    : {
        x: (0.5 + (hash(gx, gy, seed) - 0.5) * 0.75) * CELL,
        y: (0.5 + (hash(gx, gy, seed + 1) - 0.5) * 0.75) * CELL,
        spec: FOREST[Math.floor(hash(gx, gy, seed + 2) * FOREST.length)],
        flip: hash(gx, gy, seed + 3) < 0.5,
      };

// A shrub under the trees in one cell in three, placed and picked apart from the cell's tree.
const cellShrub = (gx, gy, seed) =>
  hash(gx, gy, seed + 14) < 0.67
    ? null
    : {
        x: (0.5 + (hash(gx, gy, seed + 10) - 0.5) * 0.9) * CELL,
        y: (0.5 + (hash(gx, gy, seed + 11) - 0.5) * 0.9) * CELL,
        spec: pick(LOW, hash(gx, gy, seed + 12)),
        flip: hash(gx, gy, seed + 13) < 0.5,
      };

// The wood tile's trees and shrubs, at most one of each in a cell, at their feet in the tile.
function woodTrees() {
  const trees = [];
  for (let gy = 0; gy < WOOD.h / CELL; gy++)
    for (let gx = 0; gx < WOOD.w / CELL; gx++)
      for (const t of [cellTree(gx, gy, 140), cellShrub(gx, gy, 140)]) if (t) trees.push({ ...t, x: gx * CELL + t.x, y: gy * CELL + t.y });
  return trees;
}

// The wood floor's tile, painted once: in snow the blanket, otherwise that meadow under the full depth of forest.mjs's
// floor. The page repeats it, and the ground's shade and edge read it.
const woodFloors = {};
export const paintWoodFloor = (snow = false) => (woodFloors[snow] ??= woodFloorTile(snow));
function woodFloorTile(snow) {
  const img = new Img(WOOD.w, WOOD.h);
  for (let y = 0; y < WOOD.h; y++)
    for (let x = 0; x < WOOD.w; x++) {
      const h = hash(x, y, 150);
      if (snow) {
        img.set(x, y, blanketAt(x - WOOD_INSET + BLEED.x, y - WOOD_INSET + BLEED.y));
        continue;
      }
      const grass = tileGrass(x - WOOD_INSET + BLEED.x, y - WOOD_INSET + BLEED.y, woodGrass);
      img.set(x, y, grass ? forestFloor(x, y, grass, 1) : h < 0.025 ? P.bark[2] : tone(P.forestFloor, 0.1 + h * 0.12, x, y));
    }
  return img;
}

export function paintWoodTrees() {
  const big = new Img(WOOD.w * 3, WOOD.h * 3);
  const trees = woodTrees().flatMap((t) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => ({ ...t, x: t.x + i * WOOD.w, y: t.y + j * WOOD.h }))));
  plant(big, trees);
  const img = new Img(WOOD.w, WOOD.h);
  for (let y = 0; y < WOOD.h; y++) img.d.set(big.d.subarray(((y + WOOD.h) * big.w + WOOD.w) * 4, ((y + WOOD.h) * big.w + 2 * WOOD.w) * 4), y * WOOD.w * 4);
  return img;
}

// The ground as layers of small pictures over the wood floor, in draw order, every position in px from the corner of
// the box BLEED round the world box. src/renderers/pixel/ground.generated.ts gives each kind of layer.
// A cell is the box of ground tile (i, j): 64×32 px, its diamond in rows 1 to 31, so every cell sits on even px.
const cellAt = (i, j) => ({ x: ORIGIN.x + (i - j) * HALF.w - HALF.w, y: ORIGIN.y + (i + j) * HALF.h });
const inCell = (lx, ly) => ly >= 1 && inDiamond(lx, ly - 1);
// Where a cell's pixel lies in its tile: 0 to 1 along u and v from its corner (i, j).
const inTile = (lx, ly) => {
  const [a, b] = [(lx - 31.5) / HALF.w, (ly + 0.5) / HALF.h];
  return { au: (a + b) / 2, av: (b - a) / 2 };
};
const mix = (a, b, t) => a + (b - a) * t;

// The green grass repeats this block, the meadow's material without its broad blotches. The dry cells' noise repeats
// every DRY.
const BLOCK = { w: 384, h: 192 };
const DRY = { w: 192, h: 96 };
// The broad blotches come back as two layers of tone over the block, each a tile of grass a step darker or lighter in
// its blotches, the tiles of two sizes, so the pattern they make together repeats far apart. Where the top tile's
// blotch lies over the bottom's, the top one shows, so no grass is ever more than a step from its own. TONE sets how
// much of the lawn the blotches cover. Flecks are the first dry row where the meadow's own blotches would tip green
// grass into it.
const TONES = [
  { w: 414, h: 216, seeds: { broad: 71, detail: 72 } },
  { w: 484, h: 252, seeds: { broad: 97, detail: 98 }, least: 200 },
];
const TONE = 1.46;
const FLECK = 0.275;
// The lawn's edge into the wood: the floor's share repeats every EDGE. The floor tile comes in faster than its share,
// since the floor's first steps already swap the grass for its own colours.
const EDGE = { w: 128, h: 64 };
const EDGE_ALPHA = 1.5;
// Cells of the lawn's edge take their corners' depth in steps of an eighth.
const EDGE_STEPS = 8;
// The beds, aprons and snow are painted in squares of this many px, and the flowers in patches half as high, which
// `merged` then joins.
const PATCH = 128;

const picture = (name, img) => ({ name, img });

// The cells of grass the floor does not wholly cover, inside the box: where each is, how deep in the wood its corners
// are, and whether all its corners are green.
function lawnCells() {
  const deep = new Map();
  const depth = (i, j) => {
    const k = `${i},${j}`;
    if (!deep.has(k)) deep.set(k, Math.round(depthAt(i, j) * EDGE_STEPS) / EDGE_STEPS);
    return deep.get(k);
  };
  const out = [];
  for (let i = -REACH; i < SPAN - REACH; i++)
    for (let j = -REACH; j < SPAN - REACH; j++) {
      const { x, y } = cellAt(i, j);
      if (x + TILE.w <= 0 || y + TILE.h <= 0 || x >= W || y >= H) continue;
      const corners = [depth(i, j), depth(i + 1, j), depth(i + 1, j + 1), depth(i, j + 1)];
      if (Math.min(...corners) >= 1) continue;
      const green = [dry(i, j), dry(i + 1, j), dry(i + 1, j + 1), dry(i, j + 1)].every((d) => !d);
      out.push({ i, j, x, y, depth: corners, green });
    }
  return out;
}

// The outline of a set of cells as a CSS polygon, every loop of it joined through the corner of the box.
function outline(cells) {
  const has = new Set(cells.map((c) => `${c.i},${c.j}`));
  const edges = new Map();
  const edge = (a, b) => (edges.get(a.join()) ?? edges.set(a.join(), []).get(a.join())).push(b);
  for (const { i, j } of cells) {
    if (!has.has(`${i},${j - 1}`)) edge([i, j], [i + 1, j]);
    if (!has.has(`${i + 1},${j}`)) edge([i + 1, j], [i + 1, j + 1]);
    if (!has.has(`${i},${j + 1}`)) edge([i + 1, j + 1], [i, j + 1]);
    if (!has.has(`${i - 1},${j}`)) edge([i, j + 1], [i, j]);
  }
  const loops = [];
  for (const start of edges.keys()) {
    while (edges.get(start)?.length) {
      const loop = [];
      for (let at = start; edges.get(at)?.length; ) {
        const next = edges.get(at).pop();
        loop.push(at.split(',').map(Number));
        at = next.join();
      }
      const turns = loop.filter((p, n) => {
        const [a, b] = [loop.at(n - 1), loop[(n + 1) % loop.length]];
        return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
      });
      loops.push(turns.map(([i, j]) => `${ORIGIN.x + (i - j) * HALF.w}px ${ORIGIN.y + (i + j) * HALF.h + 1}px`));
    }
  }
  return `polygon(evenodd, ${loops.map((l) => [...l, l[0], '0 0'].join(', ')).join(', ')})`;
}

// A picture cut to what it shows and widened to even px and an even corner, placed with its corner at (x, y); null if
// it shows nothing.
function cut(img, x, y) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  for (let py = 0; py < img.h; py++)
    for (let px = 0; px < img.w; px++)
      if (img.alpha(px, py)) [x0, y0, x1, y1] = [Math.min(x0, px), Math.min(y0, py), Math.max(x1, px), Math.max(y1, py)];
  if (x1 < 0) return null;
  x0 -= (x + x0) & 1;
  y0 -= (y + y0) & 1;
  const [w, h] = [x1 - x0 + 1 + ((x1 - x0 + 1) & 1), y1 - y0 + 1 + ((y1 - y0 + 1) & 1)];
  const out = new Img(w, h);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) if (img.in(x0 + px, y0 + py)) out.d.set(img.d.subarray(((y0 + py) * img.w + x0 + px) * 4, ((y0 + py) * img.w + x0 + px + 1) * 4), (py * w + px) * 4);
  return { x: x + x0, y: y + y0, img: out };
}

// Green grass repeating on a span: the meadow's material for green corners without its broad blotches, with its tufts,
// as steps along a row of colours. `seed` places the tufts.
function lawnSteps(span, seed) {
  const f = fields(span);
  const flat = { ...f, broad: () => 0.5 };
  const steps = new Uint8Array(span.w * span.h);
  const green = () => 0;
  const at = (x, y) => wrap(y, span.h) * span.w + wrap(x, span.w);
  for (let y = 0; y < span.h; y++) for (let x = 0; x < span.w; x++) steps[at(x, y)] = material(x, y, green, flat)[1];
  tufts(0, 0, span.w - 1, span.h - 1, (x, y, r, cover) => tuft((px, py, s) => (steps[at(px, py)] = s), x, y, r, material(x, y, green, flat)[1], cover), { span, seed, f });
  return (x, y) => steps[at(x, y)];
}

function lawnBlock() {
  const steps = lawnSteps(BLOCK, 300);
  const img = new Img(BLOCK.w, BLOCK.h);
  for (let y = 0; y < BLOCK.h; y++) for (let x = 0; x < BLOCK.w; x++) img.set(x, y, grass[0][steps(x, y)]);
  return img;
}

// One tone layer, as two plain pictures of its own grass: its blotches a step darker or lighter and clear between,
// and its flecks. A blotch's grass replaces the block's under it, so it is never more than a step from grass. The top
// layer draws over the bottom's blotches whatever their shade, so it keeps only blotches of at least `least` px, and
// fills each gap under `least` px that one shade rings: a smaller blotch, or the bottom's grass showing through a small
// gap, could sit alone inside a blotch of the other shade, two steps from all round it.
function toneTiles({ w, h, seeds, least = 0 }, n) {
  const steps = lawnSteps({ w, h }, 310 + 10 * n);
  const f = fields({ w, h }, seeds);
  const shift = new Int8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) shift[y * w + x] = clamp(Math.round(TONE * (f.broad(x, y) - 0.5) + 0.7 * (f.detail(x, y) - 0.5)), -1, 1);
  // The pixels of one shift joined side to side to the pixel at k, across the tile's edges too, and the shifts round them.
  const region = (k, seen) => {
    const [pixels, round] = [[k], new Set()];
    seen[k] = 1;
    for (let m = 0; m < pixels.length; m++) {
      const [x, y] = [pixels[m] % w, Math.floor(pixels[m] / w)];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const q = wrap(y + dy, h) * w + wrap(x + dx, w);
        if (shift[q] !== shift[k]) round.add(shift[q]);
        else if (!seen[q]) pixels.push(q), (seen[q] = 1);
      }
    }
    return { pixels, round };
  };
  if (least) {
    const blotches = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) {
      if (blotches[k] || !shift[k]) continue;
      const { pixels } = region(k, blotches);
      if (pixels.length < least) for (const p of pixels) shift[p] = 0;
    }
    const gaps = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) {
      if (gaps[k] || shift[k]) continue;
      const { pixels, round } = region(k, gaps);
      if (pixels.length < least && round.size === 1) for (const p of pixels) shift[p] = [...round][0];
    }
  }
  const [tone, flecks] = [new Img(w, h), new Img(w, h)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const step = shift[y * w + x];
      if (step) tone.set(x, y, grass[0][clamp(steps(x, y) + step, 0, 8)]);
      if (0.55 * (f.broad(x, y) - 0.5) + 0.33 * (f.detail(x, y) - 0.5) >= FLECK) flecks.set(x, y, grass[1][clamp(steps(x, y) + 1, 0, 8)]);
    }
  return { tone: picture(`tone-${n}`, tone), flecks: picture(`flecks-${n}`, flecks) };
}

// The dry ground of a cell that is not all green: the meadow's material for its corners, with its noise repeating every
// DRY. A tuft that crosses in from a neighbour is coloured for this cell's corners. Green grass is left clear for the
// block beneath.
function dryCell({ i, j, x: X, y: Y }) {
  const f = fields(DRY);
  const own = (ci, cj) => dry(clamp(ci, i, i + 1), clamp(cj, j, j + 1));
  const [mx, my] = [X - ORIGIN.x, Y - ORIGIN.y];
  const img = new Img(TILE.w, TILE.h);
  const put = (px, py, c) => inCell(px - mx, py - my) && img.set(px - mx, py - my, c);
  for (let ly = 0; ly < TILE.h; ly++)
    for (let lx = 0; lx < TILE.w; lx++) {
      const [row, t] = material(mx + lx, my + ly, own, f);
      if (row) put(mx + lx, my + ly, grass[row][t]);
    }
  tufts(mx - 8, my - 2, mx + 71, my + 41, (tx, ty, r, c) => {
    const [row, t] = material(tx, ty, own, f);
    if (row) tuft((px, py, s) => put(px, py, grass[row][s]), tx, ty, r, t, c);
  }, { span: DRY, seed: 700, f });
  return cut(img, X, Y);
}

// The clover islands on grass the floor leaves bare, each drawn round its own centre. An island takes its randoms by
// index as a hash coordinate, not a seed offset: the hash's nearby seeds are close to evenly spaced, which lines up the
// meadow's own islands' sprigs on one diagonal about one time in ten.
function cloverPieces(lawn) {
  const out = [];
  for (let b = Math.floor(-ORIGIN.y / 18) - 1; b <= (H - ORIGIN.y) / 18; b++)
    for (let a = Math.floor(-ORIGIN.x / 34) - 1; a <= (W - ORIGIN.x) / 34; a++) {
      const r = (k) => hash(a * 32 + k, b, 400);
      const at = clover(a, b, dry, r);
      if (!at) continue;
      const [x, y] = [ORIGIN.x + at.X, ORIGIN.y + at.Y];
      const { u, v } = toUV(x, y);
      if (!lawn.has(`${Math.floor(u)},${Math.floor(v)}`) || floorShare(x + WOOD_INSET - BLEED.x, y + WOOD_INSET - BLEED.y, depthAt(u, v)) > 0) continue;
      const img = new Img(26, 16);
      island((px, py, c) => img.set(px - at.X + 13, py - at.Y + 10, c), at.X, at.Y, grass[at.row], r);
      out.push(cut(img, x - 13, y - 10));
    }
  return out.filter(Boolean);
}

// The wildflowers, in patches of the box.
function flowerPieces() {
  const patches = new Map();
  const PER = { w: PATCH, h: PATCH / 2 };
  for (let gy = 0; gy <= H / 7; gy++)
    for (let gx = 0; gx <= W / 11; gx++)
      for (const seed of [41, 23]) {
        if (hash(gx, gy, seed) > 0.31) continue;
        const fx = gx * 11 + 2 + Math.floor(hash(gx, gy, seed + 1) * 7);
        const fy = gy * 7 + 1 + Math.floor(hash(gx, gy, seed + 2) * 5);
        for (const [x, y] of [[fx, fy], [fx + 1, fy], [fx - 1, fy], [fx, fy + 1], [fx, fy - 1]]) {
          const c = x >= 0 && y >= 0 && x < W && y < H && wildflower(x, y);
          if (!c) continue;
          const key = `${Math.floor(x / PER.w)},${Math.floor(y / PER.h)}`;
          if (!patches.has(key)) patches.set(key, new Img(PER.w, PER.h));
          patches.get(key).set(x % PER.w, y % PER.h, c);
        }
      }
  return [...patches].map(([key, img]) => {
    const [px, py] = key.split(',').map(Number);
    return cut(img, px * PER.w, py * PER.h);
  });
}

// Where the grass that is not forest stands in shade, finished: the pixel of `under` there, multiplied by the shade's
// colour, as a multiply blend would darken it. The shade's colour is cooler than grey, so no see-through dark over the
// ground could match it.
function shadePieces(cells, under) {
  return cells.flatMap(({ x: X, y: Y }) => {
    const img = new Img(TILE.w, TILE.h);
    for (let ly = 0; ly < TILE.h; ly++)
      for (let lx = 0; lx < TILE.w; lx++) {
        if (!inCell(lx, ly)) continue;
        const [x, y] = [X + lx, Y + ly];
        const { u, v } = toUV(x, y);
        if (wilds(u, v).forest) continue;
        const level = shadeLevel(tileShade(light(u, v)), x, y);
        if (!level) continue;
        const [m, c] = [darker([255, 255, 255], SHADES[level]), under(x, y)];
        img.set(lx, ly, [0, 1, 2].map((k) => Math.round((c[k] * m[k]) / 255)));
      }
    return cut(img, X, Y) ?? [];
  });
}

// The lawn's edge into the wood: how opaque the wood floor shows over the lawn at each pixel of the box. In each cell
// whose corners reach into the wood it is the floor's share at the depth blended across the cell from its corners.
function floorShows(cells) {
  const shows = new Uint8Array(W * H);
  for (const { x: X, y: Y, depth } of cells) {
    if (Math.max(...depth) <= 0) continue;
    for (let ly = 0; ly < TILE.h; ly++)
      for (let lx = 0; lx < TILE.w; lx++) {
        if (!inCell(lx, ly) || X + lx < 0 || Y + ly < 0 || X + lx >= W || Y + ly >= H) continue;
        const { au, av } = inTile(lx, ly);
        const d = mix(mix(depth[0], depth[1], au), mix(depth[3], depth[2], au), av);
        shows[(Y + ly) * W + X + lx] = Math.round(255 * Math.min(1, EDGE_ALPHA * floorShare(X + lx, Y + ly, d, EDGE)));
      }
  }
  return (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? shows[y * W + x] : 0);
}

// The pixels whose centres fall in a cell's diamond as the page's clip draws it, 1 px lower than inCell's, each as
// [x, y] from the cell's corner (X - 2, Y).
function clipped({ i, j, x: X, y: Y }) {
  const out = [];
  for (let ly = 0; ly < TILE.h + 2; ly++)
    for (let lx = 0; lx < TILE.w + 4; lx++) {
      const { u, v } = toUV(X - 2 + lx, Y + ly - 1);
      if (Math.floor(u) === i && Math.floor(v) === j) out.push([lx, ly]);
    }
  return out;
}

// The lawn's cells in the clip's own cells, each with its pixels and, where the floor shows in it, whether its lawn is
// cut away. A cell that is mostly lawn takes a piece of the floor's own pixels over the lawn, as opaque as the floor
// shows. A cell that is mostly floor has its lawn cut away, and takes a piece of the finished lawn over the floor
// instead, as see-through as the floor shows. Either way the piece is the smaller.
function edgeCells(cells, shows) {
  return cells.map((cell) => {
    const px = clipped(cell);
    const as = px.map(([lx, ly]) => shows(cell.x - 2 + lx, cell.y + ly));
    const floor = as.filter((a) => a > 0).length;
    return { ...cell, px, edge: floor > 0, cutAway: floor > 0 && as.filter((a) => a < 255).length < floor };
  });
}

// The lawn's edge as pieces, the floor showing as `shows` says: per cell, the floor's pixels over the lawn or the
// finished lawn's over the floor. The page antialiases a clip's edges, so where a cut cell meets a kept one the lawn
// bleeds part way into the pixels on either side of the line. Those pixels take their final colour, opaque, in the
// piece of the cell they fall in.
function edgePieces(cells, shows, finished, floor) {
  const map = (list) => {
    const m = new Uint8Array(W * H);
    for (const { x: X, y: Y, px } of list) for (const [lx, ly] of px) if (X - 2 + lx >= 0 && X - 2 + lx < W) m[(Y + ly) * W + X - 2 + lx] = 1;
    return (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1;
  };
  const [lawn, gone] = [map(cells), map(cells.filter((c) => c.cutAway))];
  const rim = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (lawn(x + dx, y + dy) && gone(x + dx, y + dy) !== gone(x, y)) return true;
    return false;
  };
  return cells
    .map(({ x: X, y: Y, px, edge, cutAway }) => {
      const img = new Img(TILE.w + 4, TILE.h + 2);
      for (const [lx, ly] of px) {
        const [x, y] = [X - 2 + lx, Y + ly];
        const [a, lawnC, floorC] = [shows(x, y), finished(x, y), floor(x, y)];
        if (rim(x, y)) img.set(lx, ly, [0, 1, 2].map((k) => Math.round((floorC[k] * a + lawnC[k] * (255 - a)) / 255)));
        else if (edge && (cutAway ? a < 255 : a > 0)) img.set(lx, ly, cutAway ? [...lawnC.slice(0, 3), 255 - a] : [...floorC.slice(0, 3), a]);
      }
      return cut(img, X - 2, Y);
    })
    .filter(Boolean);
}

// Pieces with every pixel that `away(x, y)` holds cleared, cut again.
const clear = (list, away) =>
  list
    .map(({ x: X, y: Y, img }) => {
      const out = new Img(img.w, img.h);
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.alpha(x, y) && !away(X + x, Y + y)) out.set(x, y, img.get(x, y));
      return cut(out, X, Y);
    })
    .filter(Boolean);

// Pieces drawn in their order onto squares of the box, a see-through pixel blended over what lies under it, and each
// square cut to what it shows: what the page would draw from them, in far fewer pictures. The page lists every piece
// again on each frame the window repaints, so their count is a cost of its own. Two squares fit a sheet a side, with
// the gap between them.
const SQUARE = { w: 254, h: 254 };
function merged(list) {
  const squares = new Map();
  for (const { x: X, y: Y, img } of list)
    for (let y = 0; y < img.h; y++)
      for (let x = 0; x < img.w; x++) {
        if (!img.alpha(x, y)) continue;
        const [gx, gy] = [Math.floor((X + x) / SQUARE.w), Math.floor((Y + y) / SQUARE.h)];
        const key = `${gx},${gy}`;
        if (!squares.has(key)) squares.set(key, { x: gx * SQUARE.w, y: gy * SQUARE.h, img: new Img(SQUARE.w, SQUARE.h) });
        const square = squares.get(key);
        square.img.set(X + x - square.x, Y + y - square.y, img.get(x, y));
      }
  return [...squares.values()].map(({ x, y, img }) => cut(img, x, y));
}

// The wood floor's pixel under ground pixel (x, y): pixel.css repeats the tile from the corner of .wood, WOOD_INSET out
// from the world box.
const floorAt = (floor, x, y) => floor.get(wrap(x + WOOD_INSET - BLEED.x, WOOD.w), wrap(y + WOOD_INSET - BLEED.y, WOOD.h));

// Which ground pixels a set of cells' outline holds, as the page clips to it. The outline runs 1 px below the cells'
// diamonds, and no pixel centre falls on it.
const within = (cells) => {
  const has = new Set(cells.map((c) => `${c.i},${c.j}`));
  return (x, y) => {
    const { u, v } = toUV(x, y - 1);
    return has.has(`${Math.floor(u)},${Math.floor(v)}`);
  };
};

// The layers composited over `under` as the page draws them, every pixel of the box.
function composite(layers, under) {
  const img = new Img(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) img.set(x, y, under(x, y));
  for (const l of layers) {
    if (l.kind === 'pieces') {
      for (const { x: X, y: Y, img: p } of l.pieces) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.alpha(x, y)) img.set(X + x, Y + y, p.get(x, y));
      continue;
    }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!l.inside(x, y)) continue;
        for (const { img: p } of l.pictures) if (p.alpha(x % p.w, y % p.h)) img.set(x, y, p.get(x % p.w, y % p.h));
      }
  }
  return (x, y) => img.get(x, y);
}

// What lies over the lawn in the camp's square, cut into squares of the box.
function coverPieces(snow) {
  const [x0, x1] = [ORIGIN.x - SIZE * HALF.w - 2, ORIGIN.x + SIZE * HALF.w + 2];
  const [y0, y1] = [ORIGIN.y, ORIGIN.y + SIZE * TILE.h + 2];
  const out = [];
  for (let sy = Math.floor(y0 / PATCH) * PATCH; sy < y1; sy += PATCH)
    for (let sx = Math.floor(x0 / PATCH) * PATCH; sx < x1; sx += PATCH) {
      const img = new Img(PATCH, PATCH);
      for (let y = sy; y < sy + PATCH; y++)
        for (let x = sx; x < sx + PATCH; x++) {
          const { u, v } = toUV(x, y);
          if (inCourt(u, v)) img.set(x - sx, y - sy, cover(u, v, x, y, snow));
        }
      out.push(cut(img, sx, sy));
    }
  return out.filter(Boolean);
}

export function groundLayers() {
  const cells = lawnCells();
  const green = cells.filter((c) => c.green);
  const tones = TONES.map(toneTiles);
  // Repeating pictures over a set of cells, bottom first.
  const repeat = (name, pictures, over) => ({ kind: 'repeat', name, pictures, over, clip: outline(over), inside: within(over), when: 'day' });
  const pieces = (name, list, when = 'day') => ({ kind: 'pieces', name, pieces: list, when });
  // Layers of pieces that draw one straight after the other, joined into one.
  const joined = (name, layers) => pieces(name, merged(layers.flatMap((l) => l.pieces)), layers[0].when);
  const lawn = [
    repeat('lawn', [picture('lawn', lawnBlock()), ...tones.map((t) => t.tone)], cells),
    repeat('flecks', tones.map((t) => t.flecks), green),
    pieces('dry', cells.filter((c) => !c.green).map(dryCell).filter(Boolean)),
    pieces('clover', cloverPieces(new Set(cells.map((c) => `${c.i},${c.j}`)))),
    pieces('flowers', flowerPieces()),
  ];
  const floor = (snow) => (x, y) => floorAt(paintWoodFloor(snow), x, y);
  const shade = pieces('shade', shadePieces(cells, composite(lawn, floor(false))));
  // Cells whose lawn is cut away carry the finished lawn themselves, so every other day layer leaves them.
  const finished = composite([...lawn, shade], floor(false));
  const shows = floorShows(cells);
  const edge = edgeCells(cells, shows);
  const gone = new Set(edge.filter((c) => c.cutAway).map((c) => `${c.i},${c.j}`));
  const away = within(edge.filter((c) => c.cutAway));
  const kept = (over) => over.filter((c) => !gone.has(`${c.i},${c.j}`));
  const cutAway = (l) => (l.kind === 'pieces' ? { ...l, pieces: clear(l.pieces, away) } : repeat(l.name, l.pictures, kept(l.over)));
  const [grass, flecks, dry, clover, flowers, shadeDay] = [...lawn, shade].map(cutAway);
  // The day's pieces are two layers, not one: the shade and the edge hold many more colours than the meadow, and sheets
  // that mix the two came out about 24 KB bigger in all.
  return [
    grass,
    flecks,
    joined('meadow', [dry, clover, flowers]),
    joined('cover', [shadeDay, pieces('edge', edgePieces(edge, shows, finished, floor(false))), pieces('cover', coverPieces(false))]),
    joined('cover-snow', [pieces('shade-snow', shadePieces(cells, floor(true)), 'snow'), pieces('cover-snow', coverPieces(true), 'snow')]),
  ];
}

