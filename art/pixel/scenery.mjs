import { Img, P, amphora, box, clamp, compose, hash, leaves, shear, swayRow, tone, wave } from './draw.mjs';
import { bench } from './bench.mjs';
import { oliveTree } from './olives.mjs';
import { pines } from './pines.mjs';
import { fromStrips } from './strips.mjs';
import { statue, statueLyre, statueOwl } from './statues.mjs';
import { tiles } from './tileset.mjs';
import { walls } from './walls-arches.mjs';
import { oaks, oakSpec } from './oaks.mjs';
import { drawSpruce, spruces } from './blue-spruce.mjs';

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

// Spruces take their frame from the tileset. Every other tree has its own footprint.
const spruceTrees = tiles && Object.entries(spruces).map(([name, design]) => {
  const small = name.startsWith('spruceSmall');
  const spec = tilePlant(tiles.spruce[small ? 1 : 0], design.ms);
  const shadow = small ? [27, 69, 11, 3.6] : [29, 93, 12, 3.9];
  const idle = frames(12, design.ms, (i, count) => drawSpruce(design, spec, shadow, (i / count) * 2 * Math.PI));
  return [name, { ...spec, clips: { idle } }];
});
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

// What grows round the camp: the forest and tileset shrubs when the sheets are there, painted spruces, laurels and olives
// when they are not. `forestTree` is the contract's tree; the rest join `extras`.
const wilds = tiles
  ? {
      ...pines,
      ...Object.fromEntries(spruceTrees),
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
      wood: WOOD.flatMap(([name, times]) => [name, name + '2', name + '3'].flatMap((n) => Array(times).fill(n))),
      sapling: 'spruceSmall',
      low: ['bush', 'bushLow', 'bushSmall', 'flowerBush', 'fern'],
      tall: ['spruceSmall'],
    }
  : { wood: Object.keys(wilds), sapling: 'spruceYoung', low: ['laurel'], tall: ['olive'] };

// Still clutter painted into the clearing: rocks and fallen wood off the tileset.
export const litter = tiles ? [...tiles.boulder, ...tiles.pebble, ...tiles.pebble, ...tiles.log, ...tiles.log, ...tiles.slab].map(tileStill) : [];

export const scenery = {
  ...walls,
  forestTree,
  log: bench,
};

// Not in the contract: extra scenery this style plants for variety.
export const extras = {
  ...wildExtras,
  olive: oliveTree,
  laurel: { w: 48, h: 38, pivot: [24, 33], clips: { idle: frames(4, 320, laurelFrame) } },
  statue,
  statueLyre,
  statueOwl,
  amphora: fromStrips('amphora', { w: 26, h: 46, pivot: [13, 42], clips: still(amphoraFrame) }, { idle: { shadow: [15, 42, 10, 3] } }),
  urn: fromStrips('urn', { w: 36, h: 50, pivot: [18, 46], clips: { idle: frames(4, 380, urnFrame) } }, { idle: { shadow: [21, 46, 11, 4] } }),
  crate: fromStrips('crate', { w: 40, h: 40, pivot: [20, 35], clips: still(crateFrame) }, { idle: { shadow: [22, 35, 16, 5] } }),
  basket: fromStrips('basket', { w: 34, h: 36, pivot: [17, 31], clips: still(basketFrame) }, { idle: { shadow: [19, 31, 13, 4] } }),
};
