import { Img, P, amphora, box, clamp, column, compose, hash, iso, leaves, limb, selout, shear, softShadow, swayRow, tone, wave } from './draw.mjs';
import { darker } from '../../scripts/pixel/lib.mjs';
import { fromStrips, hasStrip } from './strips.mjs';
import { tiles } from './tileset.mjs';
import { oaks, oakSpec } from './oaks.mjs';
import { drawSpruce, spruces } from './blue-spruce.mjs';

// ---------- walls ----------

// A Greek key strip: one 8×4 period, read as rows of bits.
const KEY = ['11111110', '00000010', '11111010', '10000010'];

// A 2-tile wall segment along u: an ashlar base in stone courses, a plaster upper with a meander band,
// terracotta tile coping, a marble pilaster at its start and ivy working up it.
function wallFrame(f) {
  const img = new Img(84, 128);
  const A = { x: 10, y: 92 };
  const HT = 50;
  for (let x = A.x; x <= A.x + 64; x++) {
    const yb = A.y + (x - A.x) / 2;
    const run = x - A.x;
    for (let hgt = 0; hgt <= HT; hgt++) {
      const y = Math.round(yb - hgt);
      let c;
      if (hgt < 5) c = tone(P.stone, hgt === 4 ? 0.55 : 0.28, x, y);
      else if (hgt < 28) {
        const row = Math.floor((hgt - 5) / 6);
        const yIn = (hgt - 5) % 6;
        const off = run + (row % 2) * 7;
        const xIn = off % 14;
        const id = hash(Math.floor(off / 14), row, 3);
        if (yIn === 0 || xIn === 0) c = P.stone[1];
        else {
          let t = 0.42 + id * 0.22 + (yIn === 5 ? 0.18 : 0) + (xIn === 1 ? 0.08 : xIn === 13 ? -0.12 : 0) + (hash(x, y, 4) - 0.5) * 0.08;
          if (row === 0 && hash(x, 0, 5) < 0.35 && yIn < 3) c = tone(P.laurel, 0.3 + hash(x, y, 6) * 0.3, x, y);
          else c = tone(P.stone, t, x, y);
        }
      } else if (hgt < 30) c = tone(P.marble, hgt === 29 ? 0.85 : 0.5, x, y);
      else if (hgt < 44) {
        const band = hgt - 32;
        if (band >= 0 && band < 6) {
          if (band === 0 || band === 5) c = P.terracotta[2];
          else c = KEY[band - 1][run % 8] === '1' ? P.terracotta[3] : P.plaster[3];
        } else c = tone(P.plaster, 0.72 - (hgt === 43 ? 0.35 : 0) + (hash(x, y, 7) - 0.5) * 0.12, x, y, 0.6);
      } else {
        const k = run % 5;
        const lit = [0.25, 0.75, 0.6, 0.45, 0.3][k];
        c = tone(P.roof, lit + (hgt === HT ? 0.15 : 0) - (hgt === 44 ? 0.25 : 0), x, y);
      }
      img.set(x, y, c);
    }
  }
  const topY = (x) => A.y + (x - A.x) / 2 - HT;
  img.poly([[A.x, topY(A.x)], [A.x + 65, topY(A.x + 65)], [A.x + 70, topY(A.x + 65) - 3], [A.x + 5, topY(A.x) - 3]], (x) => tone(P.roof, (x - A.x) % 5 < 2 ? 0.95 : 0.7, x, 0));
  column(img, A.x + 2, A.y + 3, 70, 10);
  const ivy = new Img(84, 128);
  leaves(ivy, A.x + 12, A.y - 36, 7, 10, P.laurel, 41 + f, { blob: 3, density: 0.9 });
  leaves(ivy, A.x + 8, A.y - 18, 6, 12, P.laurel, 42, { blob: 3, density: 0.8 });
  leaves(ivy, A.x + 46, A.y - 6, 8, 6, P.laurel, 43, { blob: 3, density: 0.8, bias: -0.1 });
  img.blit(ivy, 0, 0);
  return selout(img, { skipBottom: true });
}

// The worn, broken and fallen pieces are the whole wall's frame, damaged. Each keeps its frame and pivot, so the page
// places and mirrors it as it does the wall, and the worn and broken ones keep the wall's near end (frame left, toward the tree corner).
const WALL = { w: 84, h: 128, pivot: [42, 108] };
const wallAt = (f) => wall.clips.idle.draw(f);
// The finished wall's own colours, darkest first, so a damaged piece beside a whole one reads as the same wall.
const STONE = ['#1e272a', '#29393b', '#354747', '#444c4e', '#4f5859', '#5e6562', '#656b6d', '#6f7271', '#777877', '#8b8278', '#918e8c', '#a49a85', '#b2a390', '#b9ad8f'];
const COPING = ['#422720', '#693224', '#8c3f29', '#b14d2c', '#ce5c2f', '#d36636', '#e7783d', '#e28b59'];
const IVY = ['#29393b', '#354747', '#4f5f4d', '#676f64', '#6e7664', '#7c846a'];
const MARBLE = ['#bc8366', '#ccb5a2', '#ddc1a5', '#f2c5a0', '#f4d0b0', '#f7d8b9', '#fce5c8'];
// Columns left of this hold the pilaster at the near end. The worn and broken pieces leave them as the wall has them,
// so a whole wall meets either one exactly as it meets another whole wall.
const PILASTER = 22;
// The wall's foot row in column x: the run's base line, 1 px down for every 2 across, and across the pilaster the bottom
// of its middle column, when there is a frame to read it from.
function foot(img, x) {
  if (x >= PILASTER || !img) return Math.floor(WALL.pivot[1] - 1 + (x - WALL.pivot[0]) / 2);
  for (let y = img.h - 1; y >= 0; y--) if (img.alpha(PILASTER / 2, y)) return y;
  return -1;
}
// A column's height in px above its foot, from steps of [first column, height]. Along the run it drops a pixel here
// and there; the pilaster breaks level.
const stepped = (steps, seed) => (x) => steps.findLast(([x0]) => x >= x0)[1] - (x >= PILASTER && hash(x, 0, seed) < 0.35 ? 1 : 0);

// The wall cut down to height(x) px above its foot in every column from x0: an outline along the break, a lit broken top
// under it, and an outlined end wherever the break steps up or down.
function cutWall(img, height, x0) {
  const out = img.clone();
  const top = (x) => (x < x0 ? -Infinity : foot(img, x) - height(x));
  for (let x = x0; x < img.w; x++) {
    const t = top(x);
    for (let y = 0; y < t; y++) out.set(x, y, null);
    if (!out.get(x, t)) continue;
    out.set(x, t, STONE[0]);
    const core = x < PILASTER ? MARBLE : STONE;
    for (let k = 1; k <= 2; k++) if (out.get(x, t + k)) out.set(x, t + k, tone(core, 0.82 - k * 0.12 + (hash(x >> 1, k, 31) - 0.5) * 0.3, x, t + k));
  }
  for (let x = x0; x < img.w - 1; x++) {
    const [a, b] = [top(x), top(x + 1)];
    if (b > a + 1) for (let y = a; y < b; y++) out.get(x, y) && out.set(x, y, STONE[0]);
    if (a > b + 1 && x > x0) for (let y = b; y < a; y++) out.get(x + 1, y) && out.set(x + 1, y, STONE[0]);
  }
  return out;
}

// Fallen pieces, each [kind, x along the run, out from its face toward the garden in px, lift in px, size in px]:
// ashlar off the courses, a coping tile, or marble off the pilaster. Drawn back to front, outlined, each on its own
// shadow when it lies on the ground.
const FALLEN = { ashlar: STONE, marble: MARBLE };
const fell = (blocks) => blocks.map(([kind, x, out, lift, size]) => ({ kind, x: x - out, y: foot(null, x) + Math.round(out / 2) - lift, lift, size }));
const shadowsOf = (blocks) => fell(blocks).filter((b) => !b.lift).map(({ x, y, size }) => [x + 1, y + 1, size * 0.8 + 1, size * 0.3 + 1]);
function fallen(img, blocks) {
  const layer = new Img(img.w, img.h);
  for (const { kind, x, y, size } of fell(blocks).sort((p, q) => p.y - q.y)) {
    // A block lies along the run or across it, its length `size` px, half as deep and about as high.
    const across = hash(x, y, 34) < 0.4;
    if (kind === 'tile') {
      const s = across ? -1 : 1;
      layer.poly([[x - size, y - s], [x + size, y + s], [x + size, y + s + 2], [x - size, y - s + 2]], (px, py) => tone(COPING, 0.85 - (py - y + 1) * 0.2, px, py));
      continue;
    }
    const [du, dv] = [size / 72, size / 150];
    const lit = (hash(x, y, 33) - 0.5) * 0.2;
    box(layer, x, y, across ? dv : du, across ? du : dv, Math.ceil(size * 0.55), {
      top: (px, py) => tone(FALLEN[kind], 0.68 + lit, px, py),
      left: (px, py) => tone(FALLEN[kind], 0.48 + lit, px, py),
      right: (px, py) => tone(FALLEN[kind], 0.26 + lit, px, py),
    });
  }
  return img.blit(selout(layer), 0, 0);
}

// Worn: tiles gone from the coping, a crack down the face, plaster fallen off the band, and more ivy.
// Runs of columns that lost their top tiles, and the height in px the coping is left at there.
const NOTCHES = [[33, 44], [56, 59]];
const NOTCH = 51;
const CRACK = [[47, 42], [48, 37], [46, 32], [48, 27], [47, 21], [50, 15], [49, 9]];
function wornFrame(f) {
  const img = cutWall(wallAt(f), (x) => (NOTCHES.some(([a, b]) => x >= a && x <= b) ? NOTCH + (hash(x, 1, 41) < 0.4 ? 1 : 0) : 99), PILASTER);
  // The tiles' dark bed where they fell, streaked down the plaster.
  for (const [a, b] of NOTCHES)
    for (let x = a; x <= b; x++) {
      const t = foot(img, x) - NOTCH;
      img.set(x, t + 1, COPING[1]);
      img.set(x, t + 2, COPING[2]);
      for (let y = t + 3; y < t + 3 + hash(x, 2, 41) * 9; y++) if ((x + y) % 2) img.set(x, y, darker(img.get(x, y) ?? COPING[1], 0.85));
    }
  // Plaster off the band: the stone courses behind it, ragged at the edge.
  const spall = { x: 62, h: 35 };
  for (let x = spall.x - 7; x <= spall.x + 7; x++)
    for (let h = spall.h - 5; h <= spall.h + 5; h++) {
      const d = ((x - spall.x) / 7) ** 2 + ((h - spall.h) / 5) ** 2;
      if (d > 0.75 + (hash(x, h, 43) - 0.5) * 0.5) continue;
      const y = foot(img, x) - h;
      const course = (h + 1) % 4 === 0 || (x + (Math.floor(h / 4) % 2) * 3) % 7 === 0;
      img.set(x, y, d > 0.55 ? STONE[2] : course ? STONE[3] : tone(STONE, 0.55 + hash(x >> 2, h >> 2, 44) * 0.3, x, y));
    }
  for (let i = 0; i < CRACK.length - 1; i++) {
    const [[x0, h0], [x1, h1]] = [CRACK[i], CRACK[i + 1]];
    img.line(x0, foot(img, x0) - h0, x1, foot(img, x1) - h1, (x, y) => darker(img.get(x, y) ?? STONE[1], 0.5));
  }
  const ivy = new Img(WALL.w, WALL.h);
  leaves(ivy, 36, foot(img, 36) - 8, 5, 8, IVY, 51 + f, { blob: 2, density: 0.9 });
  leaves(ivy, 55, foot(img, 55) - 6, 6, 6, IVY, 53 + f, { blob: 2, density: 0.85, bias: -0.05 });
  return img.blit(selout(ivy, { skipBottom: true }), 0, 0);
}

// Broken: full height at the pilaster, its coping gone a little way along, then stepping down course by course to
// knee height at the far end, with blocks fallen at its foot.
const BROKEN_STEPS = [[22, 99], [27, 51], [35, 45], [41, 34], [50, 28], [58, 21], [67, 16]];
const BROKEN_BLOCKS = [['ashlar', 50, 8, 0, 9], ['ashlar', 60, 4, 0, 10], ['ashlar', 58, 10, 0, 7], ['tile', 46, 14, 0, 3], ['ashlar', 66, 3, 0, 7], ['ashlar', 61, 5, 4, 7]];
const BROKEN_SHADOW = shadowsOf(BROKEN_BLOCKS);
function brokenFrame(f) {
  const out = new Img(WALL.w, WALL.h);
  for (const s of BROKEN_SHADOW) softShadow(out, ...s);
  return fallen(out.blit(cutWall(wallAt(f), stepped(BROKEN_STEPS, 45), PILASTER), 0, 0), BROKEN_BLOCKS);
}

// Rubble: the pilaster snapped above its plinth, a course or two of the run left in a ragged line, and a low heap of
// fallen ashlar, coping tiles and the pilaster's capital.
const RUBBLE_STEPS = [[0, 15], [22, 13], [28, 10], [36, 7], [44, 9], [50, 5], [58, 6], [66, 4], [72, 3]];
const RUBBLE_BLOCKS = [
  ['ashlar', 32, 2, 0, 10], ['ashlar', 40, 3, 0, 9], ['ashlar', 36, 2, 5, 9], ['ashlar', 48, 2, 0, 10], ['ashlar', 45, 3, 5, 8],
  ['ashlar', 56, 3, 0, 9], ['ashlar', 53, 2, 4, 7], ['ashlar', 64, 2, 0, 8], ['ashlar', 70, 1, 0, 6], ['marble', 30, 14, 0, 8],
  ['ashlar', 44, 12, 0, 8], ['tile', 38, 11, 0, 3], ['ashlar', 58, 10, 0, 6], ['tile', 60, 9, 0, 3], ['ashlar', 62, 8, 0, 5],
  ['tile', 50, 15, 0, 2],
];
const RUBBLE_SHADOW = shadowsOf(RUBBLE_BLOCKS);
function rubbleFrame() {
  const out = new Img(WALL.w, WALL.h);
  for (const s of RUBBLE_SHADOW) softShadow(out, ...s);
  return fallen(out.blit(cutWall(wallAt(0), stepped(RUBBLE_STEPS, 47), 0), 0, 0), RUBBLE_BLOCKS);
}

// ---------- the camp ----------

// A log bench lying along u for a seat by the fire: a long log split lengthwise, flat face up and round side down,
// resting in notches on two short round logs that lie across it, set in from its ends and standing out a little on
// both sides. End grain shows at the seat's near end and at the supports' front ends. One copy is mirrored for a bench
// lying along v, so the pivot is centred across the frame.
const LOG = { w: 84, h: 56, pivot: [42, 36] };
// Across the ground in 64ths of a tile, up in px. The seat: half its length, half its width, the round's depth below
// its axis, the axis's height, and how far above the axis it was split. A support: its distance from the middle along
// the seat, half its width across, half its height, half its length.
const SEAT = { L: 60, R: 11, D: 6, Z: 12, cut: 2 };
const LEG = { A: 44, R: 7, D: 4, L: 16 };
// A dark gap under the seat between the supports, and a patch under each support.
const LOG_SHADOW = [
  ...[-0.48, -0.24, 0, 0.24, 0.48].map((t) => [LOG.pivot[0] + iso(t, 0.06).x, LOG.pivot[1] + iso(t, 0.06).y, 9, 3, 1.9]),
  ...[-1, 1].map((s) => [LOG.pivot[0] + iso((s * LEG.A) / 64, 0).x + 1, LOG.pivot[1] + iso((s * LEG.A) / 64, 0).y + 1, 9, 5]),
];
function logFrame() {
  const out = new Img(LOG.w, LOG.h);
  for (const s of LOG_SHADOW) softShadow(out, ...s);
  const body = new Img(LOG.w, LOG.h);
  const [cx, cy] = LOG.pivot;
  // Every surface point is projected and the nearest to the eye wins its pixel. `part` tells the seat from each
  // support, so where one stands in front of another the farther one gets a dark edge.
  const near = new Map();
  const light = [-0.15, 0.5, 1].map((n, _, l) => n / Math.hypot(...l));
  const lit = (n) => Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
  const put = (a, b, z, part, color) => {
    const [x, y] = [Math.round(cx + (a - b) / 2), Math.round(cy + (a + b) / 4 - z)];
    const depth = a + b + 2 * z;
    const key = y * LOG.w + x;
    if ((near.get(key)?.depth ?? -Infinity) < depth) near.set(key, { x, y, depth, part, color: color(x, y) });
  };
  // End grain, at r from the pith (1 at the rim): growth rings, a pale core, a check running out from the pith.
  const grain = (r, angle) => (r > 0.84 ? P.wood[3] : r < 0.15 ? P.wood[4] : (r * 3.4) % 1 < 0.3 || (Math.abs(angle - 2.2) < 0.22 && r < 0.75) ? P.wood[4] : P.wood[5]);
  const side = (n, streak) => (x, y) => (streak ? P.wood[2] : tone(P.wood, 0.42 + lit(n) * 0.5, x, y, 0));
  const step = 0.25;

  const { L, R, D, Z, cut } = SEAT;
  const top = Z + cut;
  const halfTop = R * Math.sqrt(1 - (cut / D) ** 2);
  const knots = [[-34, 4], [6, -5], [38, 3]];
  for (let a = -L; a <= L; a += step) {
    // The flat top: weathered grey, long grain lines wandering along it, a few knots. Coloured by the point at the
    // pixel's centre, so the grain runs in clean pixel lines.
    for (let b = -halfTop; b <= halfTop; b += step)
      put(a, b, top, 0, (x, y) => {
        const [a, b] = [x - cx + 2 * (y - cy + top), 2 * (y - cy + top) - (x - cx)];
        const knot = Math.min(...knots.map(([ka, kb]) => Math.hypot((a - ka) / 3, b - kb)));
        if (knot < 1.2) return P.wood[2];
        if (knot < 2.2) return P.sand[1];
        if (b > halfTop - 1.5) return P.sand[3];
        // A pixel row along u is two b's wide; each grain line steps across a row now and then.
        const row = Math.floor(b / 2) + Math.round(Math.sin(a / 23 + b / 7));
        if (row % 3 === 0 && hash(row, a >> 4, 6) < 0.85) return P.sand[1];
        return hash(row, a >> 5, 7) < 0.25 ? P.sand[3] : P.sand[2];
      });
    // The round underside, warmer, with a few long checks.
    for (let phi = -Math.PI; phi <= Math.PI; phi += step / R) {
      const z = Z + D * Math.sin(phi);
      if (z > top) continue;
      const n = [0, Math.cos(phi), Math.sin(phi)];
      put(a, R * Math.cos(phi), z, 0, side(n, hash(Math.round(phi * 4), a >> 4, 8) < 0.15));
    }
  }
  // The near end: a half-round of end grain, coloured by the point at the pixel's centre.
  for (let b = -R; b <= R; b += step)
    for (let z = Z - D; z <= top; z += step / 2)
      if (Math.hypot(b / R, (z - Z) / D) <= 1)
        put(L, b, z, 0, (x, y) => {
          const b = L - 2 * (x - cx);
          const z = (L + b) / 4 - (y - cy);
          return grain(Math.hypot(b / R, (z - Z) / D), Math.atan2(z - Z, b));
        });

  // The supports: short round logs across the seat, end grain at their front ends.
  for (const [part, a0] of [[1, -LEG.A], [2, LEG.A]]) {
    for (let b = -LEG.L; b <= LEG.L; b += step)
      for (let phi = -Math.PI; phi <= Math.PI; phi += step / LEG.R) {
        const n = [Math.cos(phi), 0, Math.sin(phi)];
        put(a0 + LEG.R * Math.cos(phi), b, LEG.D * (1 + Math.sin(phi)), part, side(n, hash(Math.round(phi * 3), b >> 3, 9) < 0.15));
      }
    for (let da = -LEG.R; da <= LEG.R; da += step)
      for (let z = 0; z <= 2 * LEG.D; z += step / 2)
        if (Math.hypot(da / LEG.R, (z - LEG.D) / LEG.D) <= 1)
          put(a0 + da, LEG.L, z, part, (x, y) => {
            const a = 2 * (x - cx) + LEG.L;
            const z = (a + LEG.L) / 4 - (y - cy);
            return grain(Math.hypot((a - a0) / LEG.R, (z - LEG.D) / LEG.D), Math.atan2(z - LEG.D, a0 - a));
          });
  }

  for (const p of near.values()) {
    const behind = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const q = near.get((p.y + dy) * LOG.w + p.x + dx);
      return q && q.part !== p.part && q.depth > p.depth + 4;
    });
    body.set(p.x, p.y, behind ? P.wood[1] : p.color);
  }
  return out.blit(selout(body, { skipBottom: true }), 0, 0);
}

// ---------- trees ----------

// A spruce bough seen from the side: it leaves the trunk at (ox, oy), runs out by dx and down by dy, droops to a point
// and carries pointed needle sprays along its underside.
function bough(img, ox, oy, dx, dy, thick, colors, lit, seed) {
  const dir = dx < 0 ? -1 : 1;
  const len = Math.max(2, Math.abs(Math.round(dx)));
  const droop = len * (0.22 + 0.22 * hash(seed, 1, 7));
  const toothW = len > 20 ? 5 : len > 10 ? 4 : 3;
  const cols = [];
  for (let sx = 0; sx <= len; sx++) {
    const u = sx / len;
    const at = sx + hash(seed, 4, 7) * toothW;
    const k = Math.floor(at / toothW);
    const f = (at % toothW) / toothW;
    const bump = hash(k, 5, seed) < 0.45 && u > 0.15 && u < 0.9 ? -1 : 0;
    const yt = oy + dy * u + droop * u ** 2 + bump;
    const body = Math.max(1, thick * Math.sin(Math.PI * (0.08 + 0.92 * u) ** 0.65) ** 0.6);
    const tall = Math.min(toothW, thick * (0.7 + 0.8 * hash(k, 3, seed))) * Math.sin(Math.PI * clamp(0.1 + u, 0, 1));
    const tooth = tall * (f < 0.65 ? f / 0.65 : (1 - f) / 0.35);
    cols.push({ x: ox + dir * sx, yt, yb: yt + body, yf: yt + body + tooth, u });
  }
  for (const c of cols) for (let y = Math.round(c.yb); y <= Math.round(c.yf) + 2; y++) img.set(c.x, y, colors[hash(c.x, y, seed + 9) < 0.7 ? 0 : 1]);
  for (const c of cols) {
    const y0 = Math.round(c.yt);
    const y1 = Math.round(c.yf);
    for (let y = y0; y <= y1; y++) {
      const v = (y - y0) / Math.max(1, y1 - y0);
      const fleck = (hash((c.x + (y & 1)) >> 1, y, seed + 2) - 0.5) * 0.2;
      img.set(c.x, y, tone(colors, lit + 0.16 - v * 0.44 - c.u * 0.05 - dir * 0.02 + fleck, c.x, y, 0.12));
    }
  }
}

// A bough that points at the viewer: a short spray hanging in front of the trunk, ending in a few points.
function spray(img, ox, oy, half, len, colors, lit, seed) {
  const toothW = half > 5 ? 4 : 3;
  for (let dx = -half; dx <= half; dx++) {
    const q = Math.abs(dx) / (half + 0.5);
    const at = dx + 100;
    const k = Math.floor(at / toothW);
    const f = (at % toothW) / toothW;
    const yt = oy + Math.round(q * q * len * 0.4);
    const yb = oy + Math.round(len * (1 - q ** 1.6) * (0.6 + 0.4 * hash(k, 1, seed)) + (f < 0.5 ? f * 4 : (1 - f) * 4) - 1);
    if (yb <= yt) continue;
    img.set(ox + dx, yb + 1, colors[0]);
    img.set(ox + dx, yb + 2, colors[0]);
    for (let y = yt; y <= yb; y++) {
      const v = (y - yt) / Math.max(1, yb - yt);
      const fleck = (hash((ox + dx + (y & 1)) >> 1, y, seed + 2) - 0.5) * 0.2;
      img.set(ox + dx, y, tone(colors, lit + 0.14 - v * 0.42 - (dx / (half + 0.5)) * 0.1 + fleck, ox + dx, y, 0.12));
    }
  }
}

// A spruce standing on (cx, base): a trunk with whorls of separate drooping boughs, each whorl overlapping the one
// below. `reach` is how far the lowest boughs spread; `bare` is the share of trunk left clear at the foot.
function spruce(img, cx, base, h, reach, { colors = P.spruce, seed = 1, lit = 0.58, bare = 0.05 } = {}) {
  const top = base - h;
  const foot = base - Math.max(3, Math.round(h * bare));
  const leader = Math.max(6, h * 0.08);
  const whorls = [];
  let y = top + leader;
  let gap = Math.max(3.2, h * 0.028);
  while (y < foot - gap * 0.4) {
    whorls.push({ y, gap });
    y += gap;
    gap = Math.min(h * 0.062, gap * 1.07 + 0.2);
  }
  const n = whorls.length;
  const span = (i) => reach * (0.1 + 0.9 * ((i + 1) / n) ** 0.95);

  // Dark needles round the trunk, so nothing shows through between the boughs.
  whorls.forEach((w, i) => {
    const hw = span(i) * 0.4;
    const inside = (x, yy) => ((x + 0.5 - cx) / hw) ** 2 + ((yy - w.y - w.gap * 0.5) / (w.gap * 0.9)) ** 2 <= 1 + (hash(x, yy, seed) - 0.5) * 0.5;
    img.fill(cx - hw - 1, w.y - 1, cx + hw + 1, w.y + w.gap + 2, inside, (x, yy) => tone(colors, 0.08 + (hash(x >> 1, yy >> 1, seed + 5) - 0.5) * 0.12, x, yy));
  });

  const tw = h > 150 ? 3 : h > 80 ? 2 : 1;
  for (let yy = top + 5; yy <= base; yy++)
    for (let k = 0; k < tw; k++) {
      const x = cx - (tw >> 1) + k;
      img.set(x, yy, tone(P.spruceBark, (yy > foot ? 0.62 : 0.42) - (tw > 1 ? (k / (tw - 1)) * 0.3 : 0) + (hash(x, yy >> 2, seed) < 0.2 ? -0.15 : 0), x, yy, 0.2));
    }

  for (let i = n - 1; i >= 0; i--) {
    const w = whorls[i];
    const s = span(i);
    const shade = lit - (i / n) * 0.05;
    const thick = (len) => clamp(2 + len * 0.15, 2, 10);
    const jig = (j) => Math.round((hash(i, j, seed) - 0.5) * w.gap * 0.6);
    for (const dir of hash(i, 1, seed) < 0.5 ? [-1, 1] : [1, -1]) {
      const len = s * (0.66 + 0.6 * hash(i, dir + 3, seed));
      bough(img, cx, w.y + jig(dir + 6), dir * len, len * (0.16 + 0.2 * hash(i, dir + 23, seed)), thick(len), colors, shade + (dir < 0 ? 0.09 : -0.1), seed * 31 + i * 8 + dir);
    }
    if (s > 7)
      for (const dir of hash(i, 2, seed) < 0.5 ? [-1, 1] : [1, -1]) {
        if (hash(i, dir + 13, seed) < 0.2) continue;
        const len = s * (0.6 + 0.4 * hash(i, dir + 15, seed));
        bough(img, cx, w.y + 1 + jig(dir + 17), dir * len * 0.55, len * 0.5, thick(len), colors, shade + (dir < 0 ? 0.06 : -0.05), seed * 37 + i * 8 + dir);
      }
    if (s > 4 && hash(i, 9, seed) < 0.8) {
      const half = Math.max(2, Math.round(s * (0.2 + 0.14 * hash(i, 10, seed))));
      const off = Math.round((hash(i, 11, seed) - 0.5) * s * 0.3);
      spray(img, cx + off, w.y + 1, half, Math.max(3, Math.round(w.gap * (0.9 + 0.6 * hash(i, 12, seed)))), colors, shade - off * 0.008, seed + i * 7);
    }
  }

  for (let yy = top; yy < top + leader; yy++) {
    img.set(cx, yy, tone(colors, lit - 0.1, cx, yy));
    const j = yy - top;
    if (j <= 1 || j % 2) continue;
    img.set(cx - 1, yy, colors[4]);
    img.set(cx + 1, yy, colors[2]);
    if (j <= 4) continue;
    img.set(cx - 2, yy + 1, colors[3]);
    img.set(cx + 2, yy + 1, colors[1]);
  }
}

// A spruce sprite `h` px tall, swaying. Its shade on the ground is a see-through dark tint, denser at its core.
function spruceSpec(h, reach, ms, opts) {
  const W = reach * 3 + 24;
  const H = h + 14;
  const cx = W >> 1;
  const base = H - 6;
  const tree = new Img(W, H);
  spruce(tree, cx, base, h, reach, opts);
  const d = (x, y) => ((x - cx - reach * 0.15) / (reach * 0.95)) ** 2 + ((y - base) / 5) ** 2;
  const draw = (f, n) => {
    const out = new Img(W, H);
    out.fill(cx - reach, base - 6, cx + reach * 1.3, base + 6, (x, y) => d(x, y) <= 1, (x, y) => [30, 36, 16, d(x, y) < 0.45 ? 130 : 70]);
    return out.blit(shear(tree, swayRow((h / 150) * wave(f, n), base, h, 2)), 0, 0);
  };
  return { w: W, h: H, pivot: [cx, base], clips: { idle: frames(4, ms, draw) } };
}

// A plant off the tileset as a sprite: swaying `sway` px at its top, on the same see-through shade as the spruces.
function tilePlant({ img, pivot }, ms, sway = img.h / 150) {
  const reach = Math.round(img.w * 0.28);
  const ox = Math.max(0, reach - pivot[0]) + 2;
  const W = ox + Math.max(img.w, Math.ceil(pivot[0] + reach * 1.3)) + 2;
  const H = Math.max(img.h, pivot[1] + 6);
  const [cx, base] = [ox + pivot[0], pivot[1]];
  const ry = Math.min(5, reach * 0.3);
  const d = (x, y) => ((x - cx - reach * 0.15) / (reach * 0.95)) ** 2 + ((y - base) / ry) ** 2;
  const plant = new Img(W, H).blit(img, ox, 0);
  const draw = (f, n) => {
    const out = new Img(W, H);
    out.fill(cx - reach, base - 6, cx + reach * 1.3, base + 6, (x, y) => d(x, y) <= 1, (x, y) => [30, 36, 16, d(x, y) < 0.45 ? 130 : 70]);
    return out.blit(shear(plant, swayRow(sway * wave(f, n), base, base, 2)), 0, 0);
  };
  return { w: W, h: H, pivot: [cx, base], clips: { idle: frames(4, ms, draw) } };
}

// A piece off the tileset that only ever gets painted into the ground: no sway, no shade.
const tileStill = ({ img, pivot }) => ({ w: img.w, h: img.h, pivot, clips: still(() => img) });

function oliveFrame(f, n) {
  const W = 80;
  const H = 80;
  const out = new Img(W, H);
  softShadow(out, 46, 74, 30, 8);
  const body = new Img(W, H);
  limb(body, 37, 76, 31, 50, 8, 4, P.bark, 0.5);
  limb(body, 42, 76, 47, 52, 6, 4, P.bark, 0.35);
  limb(body, 32, 54, 18, 36, 4, 2, P.bark, 0.6);
  limb(body, 46, 54, 62, 34, 4, 2, P.bark, 0.4);
  limb(body, 40, 56, 40, 26, 3, 2, P.bark, 0.5);
  body.set(38, 64, P.bark[0]);
  body.set(38, 65, P.bark[0]);
  const crown = new Img(W, H);
  leaves(crown, 40, 26, 22, 13, P.oliveLeaf, 30, { blob: 3, bias: 0.1, density: 0.85 });
  leaves(crown, 20, 36, 16, 11, P.oliveLeaf, 31, { blob: 3, density: 0.8, mass: false });
  leaves(crown, 60, 34, 17, 11, P.oliveLeaf, 32, { blob: 3, density: 0.8, mass: false, bias: -0.05 });
  leaves(crown, 40, 42, 14, 6, P.oliveLeaf, 33, { blob: 3, density: 0.6, mass: false, bias: -0.15 });
  body.blit(shear(crown, swayRow(1.2 * wave(f, n), 50, 40, 1.4)), 0, 0);
  return out.blit(selout(body, { skipBottom: true }), 0, 0);
}

function laurelFrame(f, n) {
  return shear(
    compose(48, 38, {
      shadow: [27, 33, 21, 5],
      body(img) {
        leaves(img, 24, 20, 20, 12, P.laurel, 60, { blob: 3, bias: 0.06 });
        leaves(img, 13, 25, 10, 8, P.laurel, 61, { blob: 3, bias: -0.04 });
        leaves(img, 35, 25, 11, 8, P.laurel, 62, { blob: 3, bias: -0.08 });
      },
    }),
    swayRow(0.8 * wave(f, n), 30, 24, 1),
  );
}

// ---------- ornaments and clutter ----------

function statueFrame(f) {
  return compose(40, 100, {
    shadow: [24, 94, 18, 5],
    body(img) {
      img.rect(8, 72, 24, 22, (x, y) => tone(P.marble, 0.88 - ((x - 8) / 24) * 0.6, x, y));
      img.rect(6, 70, 28, 3, (x) => (x < 22 ? P.marble[5] : P.marble[3]));
      img.rect(6, 92, 28, 2, P.marble[1]);
      img.poly([[14, 70], [27, 70], [24, 44], [16, 44]], (x, y) => tone(P.marble, 0.85 - ((x - 14) / 13) * 0.55 - ((x + Math.floor(y / 2)) % 4 === 0 ? 0.14 : 0), x, y));
      img.rect(16, 30, 8, 16, (x, y) => tone(P.marble, 0.9 - (x - 16) * 0.07, x, y));
      img.poly([[16, 32], [24, 32], [22, 46], [15, 40]], (x, y) => tone(P.marble, 0.6 - (x - 16) * 0.04, x, y));
      img.ellipse(20, 24, 5, 5.5, (x, y) => tone(P.marble, 0.95 - (x - 15) * 0.06 - (y - 19) * 0.03, x, y));
      img.rect(17, 19, 7, 2, P.marble[2]);
      const lift = f % 2;
      limb(img, 24, 32, 29, 21 - lift, 3, 2, P.marble, 0.6);
      limb(img, 16, 33, 12, 43, 3, 2, P.marble, 0.75);
      leaves(img, 30, 18 - lift, 3, 2.5, P.laurel, 70, { blob: 2, mass: false });
    },
  });
}

function amphoraFrame() {
  return compose(26, 46, {
    shadow: [15, 42, 10, 3],
    body(img) {
      amphora(img, 13, 42, { r: 8, h: 34 });
      img.rect(7, 22, 12, 1, P.terracotta[1]);
      for (let x = 8; x < 18; x += 3) img.set(x, 20, P.ink);
    },
  });
}

function urnFrame(f, n) {
  return compose(36, 50, {
    shadow: [21, 46, 14, 4],
    body(img) {
      box(img, 18, 46, 0.18, 0.18, 10, {
        top: P.marble[4],
        left: (x, y) => tone(P.marble, 0.75, x, y),
        right: (x, y) => tone(P.marble, 0.35, x, y),
      });
      img.fill(6, 22, 30, 36, (x, y) => ((x + 0.5 - 18) / 11) ** 2 + ((y + 0.5 - 24) / 12) ** 2 <= 1 && y >= 24, (x, y) => tone(P.bronze, 0.75 - (x - 7) / 26 - (y - 24) * 0.02, x, y));
      img.rect(15, 35, 6, 2, P.bronze[2]);
      img.rect(5, 23, 26, 2, (x) => (x < 20 ? P.bronze[5] : P.bronze[3]));
      img.rect(8, 27, 20, 1, P.verdigris[2]);
      leaves(img, 18 + Math.round(wave(f, n) * 0.6), 16, 13, 8, P.laurel, 90, { blob: 3 });
    },
  });
}

function crateFrame() {
  return compose(40, 40, {
    shadow: [22, 35, 16, 5],
    body(img) {
      box(img, 20, 35, 0.27, 0.27, 17, {
        top: (x, y) => tone(P.wood, (x + 2 * y) % 7 === 0 ? 0.3 : 0.75, x, y),
        left: (x, y) => tone(P.wood, (y - Math.floor((x - 20) / 2)) % 6 === 0 ? 0.25 : 0.6 + ((x * 7) % 5 === 0 ? -0.05 : 0), x, y),
        right: (x, y) => tone(P.wood, (y + Math.floor((x - 20) / 2)) % 6 === 0 ? 0.1 : 0.38, x, y),
      });
      img.line(4, 26, 19, 34, P.wood[1]);
      img.line(21, 34, 36, 26, P.wood[0]);
    },
  });
}

function basketFrame() {
  return compose(34, 36, {
    shadow: [19, 31, 13, 4],
    body(img) {
      const scrolls = [[11, 12, 0.35], [17, 9, 0.5], [22, 13, 0.25]];
      for (const [x, y] of scrolls) {
        img.rect(x - 2, y, 5, 12, (xx, yy) => tone(P.paper, 0.85 - (xx - x + 2) * 0.15, xx, yy));
        img.ellipse(x, y, 2.5, 1.4, P.paper[3]);
        img.set(x, y, P.paper[1]);
        img.rect(x - 2, y + 5, 5, 1, P.cloth[2]);
      }
      img.fill(4, 16, 30, 32, (x, y) => Math.abs(x + 0.5 - 17) <= 13 - (y - 16) * 0.2, (x, y) => tone(P.sand, ((x + y) % 4 < 2 ? 0.7 : 0.45) - (x - 4) / 60 - (y - 16) * 0.02, x, y));
      img.ellipse(17, 16, 13, 3.5, (x, y) => (y < 16 ? P.sand[1] : P.sand[3]));
      img.ellipse(17, 16, 10, 2.2, P.soil[3]);
    },
  });
}

const frames = (n, ms, draw, loop = true) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });
const still = (draw) => ({ idle: frames(1, 1000, draw) });

// Oaks have individual frames. Spruces use the tileset frames. For the other trees
// the extra pictures `<name>2` and `<name>3` join the forest when their strips are in art/sprites.
const TREES = tiles && {
  forestTree: [tiles.pine[0], 340, [35, 135, 16, 5]],
  pineSmall: [tiles.pine[1], 300, [29, 104, 12, 3.9]],
  spruce: [tiles.spruce[0], spruces.spruce.ms, [29, 93, 12, 3.9]],
  spruceSmall: [tiles.spruce[1], spruces.spruceSmall.ms, [27, 69, 11, 3.6]],
  snag: [tiles.snag[0], 360, [30, 129, 15, 4.8], 0.5],
};
const pictures = (name) => name === 'oak' ? Object.keys(oaks)
  : [name, ...[2, 3].map((i) => `${name}${i}`).filter((n) => spruces[n] || hasStrip(n))];
const trees = Object.entries(TREES ?? {}).flatMap(([name, [tile, ms, shadow, sway]]) =>
  pictures(name).map((n) => {
    const spec = tilePlant(tile, ms, sway);
    const tree = spruces[n];
    if (tree) {
      const idle = frames(12, tree.ms, (i, count) => drawSpruce(tree, spec, shadow, (i / count) * 2 * Math.PI));
      return [n, { ...spec, clips: { idle } }];
    }
    return [n, fromStrips(n, spec, { idle: { shadow } })];
  }),
);
// The clearing's shrubs, finished strips on their tileset piece's frame, each with its shadow under the foot.
const SHRUBS = tiles && {
  bush: [tiles.bush[2], 320, [30.5, 44, 24, 5], 0.8],
  bushLow: [tiles.bush[1], 340, [30.5, 36, 24, 5], 0.8],
  bushSmall: [tiles.bush[0], 300, [18.5, 21, 14, 3.5], 0.6],
  flowerBush: [tiles.flowerBush[1], 320, [30, 39, 23, 5], 0.8],
  fern: [tiles.flowerBush[0], 300, [23.5, 24, 14, 3.5], 0.6],
};
const shrubs = Object.entries(SHRUBS ?? {}).map(([name, [tile, ms, shadow, sway]]) => [name, fromStrips(name, tilePlant(tile, ms, sway), { idle: { shadow } })]);
// How often each kind is picked for the wood, shortest tree last. Its pictures share the kind's turns. One tree in
// 23 is a dead snag and one in 57 an oak.
const WOOD = [['oak', 2], ['forestTree', 33], ['snag', 5], ['pineSmall', 21], ['spruce', 33], ['spruceSmall', 21]];

// What grows round the camp: the tileset's plants when its sheets are there, painted spruces, laurels and olives
// when they are not. `forestTree` is the contract's tree; the rest join `extras`.
const wilds = tiles
  ? {
      ...Object.fromEntries(trees),
      ...Object.fromEntries(Object.entries(oaks).map(([name, design]) => [name, oakSpec(design)])),
      ...Object.fromEntries(shrubs),
    }
  : {
      forestTree: spruceSpec(260, 44, 340, { seed: 3, lit: 0.64 }),
      spruceFull: spruceSpec(250, 48, 380, { seed: 11, lit: 0.62 }),
      spruceOlive: spruceSpec(236, 39, 320, { seed: 21, lit: 0.62, colors: P.spruceOlive }),
      spruceSlim: spruceSpec(210, 35, 360, { seed: 8, lit: 0.6 }),
      spruceMid: spruceSpec(170, 29, 300, { seed: 34, lit: 0.64 }),
      spruceYoung: spruceSpec(132, 23, 400, { seed: 5, lit: 0.62 }),
      spruceSmall: spruceSpec(96, 17, 280, { seed: 55, lit: 0.64 }),
    };
const { forestTree, ...wildExtras } = wilds;

// Who stands where round the camp, by sprite name; a name listed twice is picked twice as often. `wood` is the
// forest, shortest tree last; `sapling` the tree at the front corners, `low` and `tall` the shrubs of the clearing.
export const flora = tiles
  ? {
      wood: WOOD.flatMap(([name, times]) => pictures(name).flatMap((n) => Array(times).fill(n))),
      sapling: 'spruceSmall',
      low: ['bush', 'bushLow', 'bushSmall', 'flowerBush', 'fern'],
      tall: ['spruceSmall'],
    }
  : { wood: Object.keys(wilds), sapling: 'spruceYoung', low: ['laurel'], tall: ['olive'] };

// Still clutter painted into the clearing: rocks and fallen wood off the tileset.
export const litter = tiles ? [...tiles.boulder, ...tiles.pebble, ...tiles.pebble, ...tiles.log, ...tiles.log, ...tiles.slab].map(tileStill) : [];

const wall = fromStrips('wall', { ...WALL, clips: { idle: frames(2, 900, wallFrame) } });

export const scenery = {
  wall,
  wallWorn: fromStrips('wallWorn', { ...WALL, clips: { idle: frames(2, 900, wornFrame) } }),
  wallBroken: fromStrips('wallBroken', { ...WALL, clips: { idle: frames(2, 900, brokenFrame) } }, { idle: { shadow: BROKEN_SHADOW } }),
  wallRubble: fromStrips('wallRubble', { ...WALL, clips: still(rubbleFrame) }, { idle: { shadow: RUBBLE_SHADOW } }),
  forestTree,
  log: fromStrips('log', { ...LOG, clips: still(logFrame) }, { idle: { shadow: LOG_SHADOW } }),
};

// Not in the contract: extra scenery this style plants for variety.
export const extras = {
  ...wildExtras,
  olive: fromStrips('olive', { w: 80, h: 80, pivot: [39, 75], clips: { idle: frames(4, 320, oliveFrame) } }, { idle: { shadow: [46, 74, 30, 8] } }),
  laurel: { w: 48, h: 38, pivot: [24, 33], clips: { idle: frames(4, 320, laurelFrame) } },
  statue: fromStrips('statue', { w: 40, h: 100, pivot: [20, 94], clips: { idle: frames(2, 1200, statueFrame) } }, { idle: { shadow: [21, 94, 14, 5] } }),
  amphora: fromStrips('amphora', { w: 26, h: 46, pivot: [13, 42], clips: still(amphoraFrame) }, { idle: { shadow: [15, 42, 10, 3] } }),
  urn: fromStrips('urn', { w: 36, h: 50, pivot: [18, 46], clips: { idle: frames(4, 380, urnFrame) } }, { idle: { shadow: [21, 46, 11, 4] } }),
  crate: fromStrips('crate', { w: 40, h: 40, pivot: [20, 35], clips: still(crateFrame) }, { idle: { shadow: [22, 35, 16, 5] } }),
  basket: fromStrips('basket', { w: 34, h: 36, pivot: [17, 31], clips: still(basketFrame) }, { idle: { shadow: [19, 31, 13, 4] } }),
};
