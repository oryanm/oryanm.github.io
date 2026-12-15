import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, P, bayer, fbm, hash, noise, tone } from './draw.mjs';
import { darker, decodePNG } from '../../scripts/pixel/lib.mjs';
import { extras, flora, scenery } from './scenery.mjs';
import { pieces, placements } from './litter.mjs';
import { textures as T } from './textures.mjs';
import { tile as meadowTile } from './meadow.mjs';
import { floor as forestFloor } from './forest.mjs';
import { apron as fireApron } from './fire-apron.mjs';
import { bank as pondBank } from './pond-bank.mjs';
import { soil } from './tree-soil.mjs';
import { beds } from './wall-beds.mjs';
import { blanket, thaw } from './snow.mjs';
import { TILE, WORLD } from '../../src/garden/space.ts';
import { features, world } from '../../src/garden/world.ts';

// The ground, painted per art pixel in tile space: the camp's square [0, SIZE]², meadow in front of it, and a band of
// forest all round. Past the swaying ring of live trees the ground is transparent a little way into the wood and a
// repeating floor tile (paintWoodFloor) shows through, out to every window edge. The trees stand above every floor:
// painted into back-wood and front-wood over the image, and a repeating tile of the same trees (paintWoodTrees)
// past it. The image overhangs the world box by BLEED, which the weather layers match.
export const SIZE = world.size;
export const BLEED = { x: 800, y: 360 };
const W = WORLD.w + 2 * BLEED.x;
const H = WORLD.h + 2 * BLEED.y;
const ORIGIN = { x: WORLD.origin.x + BLEED.x, y: WORLD.origin.y + BLEED.y };
const HALF = { w: TILE.w / 2, h: TILE.h / 2 };
// Live trees stand up to this far outside the camp's square (the core's forest ring); painted ones start past it.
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

// Turf: a base tone with grass tufts rooted on a jittered screen grid. Each tuft is three blades, lit at the tip,
// dark at the root, with a pixel of shadow beside it.
const CW = 5;
const CH = 4;
function turf(x, y, t, colors, seed, density = 0.75) {
  const gx = Math.floor(x / CW);
  const gy = Math.floor(y / CH);
  let hit = null;
  for (let j = 0; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i;
      const cy = gy + j;
      if (hash(cx, cy, seed) > density) continue;
      const rx = cx * CW + Math.floor(hash(cx, cy, seed + 1) * CW);
      const ry = cy * CH + Math.floor(hash(cx, cy, seed + 2) * CH);
      const h = 2 + Math.floor(hash(cx, cy, seed + 3) * 3);
      const dx = x - rx;
      const dy = ry - y;
      const blade = dx === 0 ? h : dx === -1 ? h - 1 : dx === 1 ? h - 2 : 0;
      if (dy >= 0 && dy < blade && (!hit || ry > hit.ry)) hit = { ry, k: dy === blade - 1 ? 0.3 : dy === 0 ? -0.12 : 0.14 };
      else if (dx === 1 && dy === -1 && !hit) hit = { ry: ry - 1, k: -0.2 };
    }
  return tone(colors, t + (hit ? hit.k : (hash(x, y, seed + 5) - 0.5) * 0.08), x, y, 0.5);
}

// A tile's colour `k` (0..1) deeper in shade: four dithered steps, each darker and cooler.
const SHADES = [1, 0.86, 0.72, 0.58];
const shades = new Map();
function shaded(c, k, x, y) {
  const level = Math.max(0, Math.min(SHADES.length - 1, Math.round(k * (SHADES.length - 1) + (bayer(x, y) - 0.5) * 0.8)));
  if (!level) return c;
  const key = ((c[0] << 16) | (c[1] << 8) | c[2]) * SHADES.length + level;
  if (!shades.has(key)) shades.set(key, darker(c, SHADES[level]));
  return shades.get(key);
}

// Grass is the meadow of meadow.mjs, painted a tile at a time for how dry the tile's four corners are: green, half-dry
// or dry. Its turf, tufts and flowers carry on across tile edges, so neighbours meet in the same grass.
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
// The grass piece is the meadow painted for the tile's corners.
const grassPiece = memo((i, j) => ({ img: meadowTile(i, j, dry), pivot: PIVOT }));
const snowPiece = SNOW && memo((i, j) => pieceOf(SNOW, i, j));
// The snow of snow.mjs (G7): one 320x160 blanket repeating in ground pixels, shaded as the snow pieces were.
const BLANKET = blanket();
const blanketAt = (x, y) => BLANKET.get(((x % 320) + 320) % 320, ((y % 160) + 160) % 160);
const snowAt = (x, y, shade) => (shade > 0 ? shaded(blanketAt(x, y), shade, x, y) : blanketAt(x, y));
const FIRE_ART = fireApron();

// Ground pieces laid pixel for pixel, grass unless `piece` says otherwise. The diamonds tessellate exactly, so the
// pixel belongs to the tile under it or to one of that tile's four neighbours. Null without any pieces.
const NEAR = [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1]];
function tileGrass(x, y, shade = 0, piece = grassPiece) {
  if (!piece) return null;
  const at = toUV(x, y);
  for (const [di, dj] of NEAR) {
    const [i, j] = [Math.floor(at.u) + di, Math.floor(at.v) + dj];
    const t = piece(i, j);
    const c = t.img.get(x - (ORIGIN.x + (i - j) * HALF.w - t.pivot[0]), y - (ORIGIN.y + (i + j + 1) * HALF.h - t.pivot[1]));
    if (c) return shade > 0 ? shaded(c, shade, x, y) : c;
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

function lawn(u, v, x, y, snow) {
  const t = lawnLight(u, v);
  if (snow) return snowAt(x, y, tileShade(t));
  const f = t > 0.35 ? flower(x, y, 41, 0.07) : null;
  return f ?? tileGrass(x, y, tileShade(t)) ?? T.grass?.at({ u, v, x, y }, t - 0.56) ?? turf(x, y, t, P.grass, 40);
}

function bed(u, v, x, y, snow) {
  if (snow) return tone(P.snow, 0.35 + fbm(u * 3, v * 3, 4) * 0.4, x, y);
  const shade = Math.max(0, 1 - Math.min(u, v) / 0.9) * 0.25;
  const clump = fbm(u * 4, v * 4, 14);
  if (clump > 0.52) {
    const f = flower(x, y, 15, 0.45);
    if (f) return f;
    return turf(x, y, 0.35 + (clump - 0.52) * 1.8 - shade, P.laurel, 16, 0.9);
  }
  return tone(P.soil, 0.42 + fbm(u * 8, v * 8, 17) * 0.4 - shade + (hash(x, y, 18) < 0.06 ? 0.3 : 0), x, y);
}

// The beds along the back walls, drawn in wall-beds.mjs (G6) from the walls' standing heights and the meadow's
// dryness. They are built on first use, since `dry` and `sides` need the whole module.
let bedsPaint;
const wallBeds = (u, v) => (bedsPaint ??= beds(sides, SIZE, dry))(u, v);

const clamp = (t, a, b) => Math.max(a, Math.min(b, t));
const smooth = (t) => clamp(t, 0, 1) ** 2 * (3 - 2 * clamp(t, 0, 1));

// Forest on every side, with a clearing of meadow in front of the garden, its edges ragged past the live ring.
// `depth` is how far into the wood a point is: past the live ring behind and beside, past the clearing's edge in front.
// `fronting` is the wood in front of the garden: every tree in it stands in front of the garden's pieces, so it is
// painted into its own layer above them (paintFrontWood), and its crowns may overlap them.
// `tiled` is wood whose floor the repeating floor tile may stand in for: the wood behind and beside the garden. In
// front the ground paints the floor out to the image's edge.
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
  return { forest, behind, ahead, side, edge, depth: Math.max(back, front), tiled: forest && !nearer, fronting: forest && nearer };
}

// The ground paints this many tiles of floor into the wood behind and beside the garden; past it the repeating floor
// tile shows through.
const PAINTED_FLOOR = 1.8;

// The front of the live ring: low shrubs just past the garden's front edges.
export const inFront = (u, v) => (u > SIZE + 0.3 && v > -0.3) || (v > SIZE + 0.3 && u > -0.3);

// Outside the camp's square: meadow grass and flowers in front, and in the forest the same grass fading into the wood's
// floor of forest.mjs. The floor runs from none where the forest begins to full by where the repeating floor tile
// takes over (and in front, PAINTED_FLOOR tiles past the clearing's edge). It is painted in the wood tile's
// coordinates, so its moss, soil and leaves carry on into the tile.
function outside(u, v, x, y, snow) {
  const { forest, behind, ahead, side, edge, depth, tiled } = wilds(u, v);
  if (tiled && depth > PAINTED_FLOOR) return null;
  const deep = clamp(Math.max(behind, ahead - CLEARING), 0, 6);
  let t = (forest ? 0.34 - deep * 0.04 : 0.6 + (fbm(u * 0.3, v * 0.3, 25) - 0.5) * 0.3) + (fbm(u * 1.2, v * 1.2, 20) - 0.5) * 0.35;
  // The lawn runs on into the meadow: its light fades into the meadow's over the first tiles past the edge.
  if (!forest) t += (lawnLight(u, v) - t) * clamp(1 - ahead / 2, 0, 1);
  if (snow) return snowAt(x, y, forest ? 0 : tileShade(t));
  const f = forest ? null : flower(x, y, 23, 0.04 + Math.max(0, fbm(u * 0.4, v * 0.4, 26) - 0.55) * 0.6);
  const g = f ?? tileGrass(x, y, forest ? 0 : tileShade(t));
  if (g && forest) {
    const into = clamp(Math.max((behind + side) / (LIVE + PAINTED_FLOOR), (ahead - edge) / PAINTED_FLOOR), 0, 1);
    // Under the floor the grass only sets how light the moss is. Over the deeper half that light passes from this
    // grass to the wood tile's own, so at full depth the floor is the tile's pixel for pixel. Where the floor leaves
    // the grass bare, the grass shows as it is.
    const k = smooth((into - 0.5) / 0.5);
    const tile = k > 0 && tileGrass(x, y, 0, woodGrass);
    const under = tile ? g.map((c, n) => c + (tile[n] - c) * k) : g;
    const c = forestFloor(x + WOOD_INSET - BLEED.x, y + WOOD_INSET - BLEED.y, under, into);
    return c === under ? g : c;
  }
  if (g) return g;
  const tex = forest ? T.forestFloor : T.grass;
  const h = hash(x, y, 22);
  if (forest && tex) return tex.at({ u, v, x, y }, t - 0.34);
  if (forest && h < 0.025) return P.bark[2 + (h < 0.012 ? 1 : 0)];
  if (forest && h > 0.985) return P.oliveLeaf[3];
  return tex?.at({ u, v, x, y }, t - 0.56) ?? turf(x, y, t, forest ? P.forestFloor : P.grass, 24, forest ? 0.55 : 0.8);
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

function top(u, v, x, y, snow) {
  const inCourt = u >= 0 && v >= 0 && u <= SIZE && v <= SIZE;
  if (!inCourt) return outside(u, v, x, y, snow);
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
      if (edge < 0.62) return bed(u, v, x, y, snow);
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
    if (Math.abs(lx) <= 72 && Math.abs(ly) <= 40) return thaw(lx, ly, FIRE_ART.get(79 + lx, 40 + ly), lawn(u, v, x, y, snow));
  }
  if (!snow && finished) return finished;
  if (!snow && finished === false) return lawn(u, v, x, y, snow);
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
  if (snow && tree < rim && noise(u * 11, v * 11, 65) > 0.72 - (rim - tree))
    return SNOW ? lawn(u, v, x, y, snow) : tone(P.snow, 0.3 + fbm(u * 4, v * 4, 61) * 0.4, x, y);
  const pond = Math.hypot((u - POND.u) / 1.6, (v - POND.v) / 1.4);
  if (pond < 1.3 && !(snow && SNOW)) return (!snow && T.sand?.at({ u, v, x, y })) || tone(snow ? P.snow : P.sand, 0.35 + hash(x, y, 64) * 0.35, x, y);
  return lawn(u, v, x, y, snow);
}

// Still scenery painted in: the near band of wood, the clearing's shrubs and olives, and the wood in front.
const named = (n) => ({ ...scenery, ...extras })[n];
const FOREST = flora.wood.map(named);
const LOW = flora.low.map(named);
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
// layer, under every live sprite, so only the flat ones stand inside the courtyard.
const litter = () =>
  placements.map(([kind, i, u, v]) => ({ x: ORIGIN.x + (u - v) * HALF.w, y: ORIGIN.y + (u + v) * HALF.h, spec: pieces[kind][i], flip: false, fronting: false }));

// Whether the ground paints what stands at (u, v): everything outside the live ring, and in front of the garden
// everything past its first row.
const painted = (u, v, ahead) => {
  const ring = u >= -LIVE && v >= -LIVE && u <= SIZE + LIVE && v <= SIZE + LIVE;
  return !ring || (inFront(u, v) && ahead > LIVE_FRONT);
};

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
        const { forest, ahead, fronting } = wilds(u, v);
        if (!forest || !painted(u, v, ahead)) continue;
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

// Paint sprites' first frames with their feet at (x, y), back to front.
function plant(img, trees) {
  for (const { x, y, spec, flip } of trees.sort((a, b) => a.y - b.y))
    img.blit(stillOf(spec), Math.round(x - spec.pivot[0]), Math.round(y - spec.pivot[1]), { flip });
}

// The floor, under everything. The painted scenery stands on its own layers, so its colours do not share the floor's
// 256: the back wood just above the floor, and the front wood above every sprite.
export function paintGround(snow) {
  const img = new Img(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const { u, v } = toUV(x, y);
      img.set(x, y, top(u, v, x, y, snow));
    }
  return img;
}

// Painted scenery behind the walls (front = false) or in front of the garden (front = true). It is the same in snow.
function paintScenery(front) {
  const img = new Img(W, H);
  plant(img, plantings().filter((p) => p.fronting === front));
  return img;
}

export const paintBackWood = () => paintScenery(false);

// The wood in front of the garden, on its own layer drawn above every piece.
export const paintFrontWood = () => paintScenery(true);

// The wood past the image: a seamless floor tile under everything, and a tile of trees (about one per 32×32 px) above
// every floor. The trees are painted three tiles wide and high so crowns that cross an edge wrap, then cropped to the
// middle.
export const WOOD = { w: 960, h: 640 };
// How far the wood layers overhang the world box: `inset` on .wood and .wood-trees in pixel.css. The tiles repeat from
// that corner.
const WOOD_INSET = 4000;
const wrap = (a, n) => ((a % n) + n) % n;
// The wood tile's floor, chosen by where the tile falls in the repeat, so it wraps: in snow, plain and patch pieces of
// snow; otherwise the green meadow of the repeat's own tiles under the full depth of forest.mjs's floor. The repeat is
// a whole number of ground tiles each way and is laid on the ground's own grid, so it meets the painted floor diamond
// for diamond, and the floor's moss, soil and leaves repeat with the tile.
const woodPiece = (kinds) => (i, j) => {
  const at = [wrap((i - j) * HALF.w, WOOD.w), wrap((i + j) * HALF.h, WOOD.h)];
  return variant((hash(...at, 93) < 0.3 && kinds.patch) || kinds.plain, hash(...at, 95));
};
const woodMeadow = () => {
  const seen = new Map();
  return (i, j) => {
    const [a, b] = [wrap(i - j, WOOD.w / HALF.w), wrap(i + j, WOOD.h / HALF.h)];
    const key = a * WOOD.h + b;
    if (!seen.has(key)) seen.set(key, { img: meadowTile((a + b) / 2, (b - a) / 2, () => 0), pivot: PIVOT });
    return seen.get(key);
  };
};
// The wood tile's meadow, which the painted forest's floor also takes its light from at full depth (outside).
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

export function paintWoodFloor(snow) {
  const img = new Img(WOOD.w, WOOD.h);
  const piece = snow ? SNOW && woodPiece(SNOW) : woodGrass;
  for (let y = 0; y < WOOD.h; y++)
    for (let x = 0; x < WOOD.w; x++) {
      const h = hash(x, y, 150);
      if (snow) {
        img.set(x, y, blanketAt(x - WOOD_INSET + BLEED.x, y - WOOD_INSET + BLEED.y));
        continue;
      }
      const grass = tileGrass(x - WOOD_INSET + BLEED.x, y - WOOD_INSET + BLEED.y, 0, piece);
      if (grass && !snow) img.set(x, y, forestFloor(x, y, grass, 1));
      else img.set(x, y, grass ?? (snow ?tone(P.snow, 0.32 + h * 0.12, x, y) : h < 0.025 ? P.bark[2] : tone(P.forestFloor, 0.1 + h * 0.12, x, y)));
    }
  return img;
}

// The ground with every pixel cleared that the wood floor under it already shows, so the picture holds only what
// differs.
export function clearOverFloor(ground, floor) {
  const [g, f] = [ground.d, floor.d];
  for (let y = 0; y < ground.h; y++) {
    const row = wrap(y + WOOD_INSET - BLEED.y, floor.h) * floor.w;
    for (let x = 0; x < ground.w; x++) {
      const i = (y * ground.w + x) * 4;
      const j = (row + wrap(x + WOOD_INSET - BLEED.x, floor.w)) * 4;
      if (g[i + 3] === 255 && f[j + 3] === 255 && g[i] === f[j] && g[i + 1] === f[j + 1] && g[i + 2] === f[j + 2]) g.fill(0, i, i + 4);
    }
  }
  return ground;
}

export function paintWoodTrees() {
  const big = new Img(WOOD.w * 3, WOOD.h * 3);
  const trees = woodTrees().flatMap((t) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => ({ ...t, x: t.x + i * WOOD.w, y: t.y + j * WOOD.h }))));
  plant(big, trees);
  const img = new Img(WOOD.w, WOOD.h);
  for (let y = 0; y < WOOD.h; y++) img.d.set(big.d.subarray(((y + WOOD.h) * big.w + WOOD.w) * 4, ((y + WOOD.h) * big.w + 2 * WOOD.w) * 4), y * WOOD.w * 4);
  return img;
}

