// Cuts the tree house out of its source picture and writes it to art/sprites, with its pivot beside it, for the art
// build to pick up (art/pixel/features.mjs). Rerun it after changing the outlines below.
// Usage: node scripts/pixel/cut-treehouse.mjs [source.png]   (default art/midjourney/in/treehouse.png)
// art/sprites/treeHouse.png now holds an image-generated tree (README.md, "What is not in this repo"). Running this
// overwrites it.
//
// The picture is painted to look like pixel art but has no pixel grid, so it is averaged down by SHRINK, cut out, and
// reduced to few flat colours: the leaves onto the tileset oak's greens, so the tree belongs to the same wood, and
// the trunk and hut onto a handful of their own.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, decodePNG, encodePNG } from './lib.mjs';
import { tiles } from '../../art/pixel/tileset.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.argv[2] ?? join(root, 'art/midjourney/in/treehouse.png');
const out = join(root, 'art/sprites/treeHouse.png');
const SHRINK = 7;

const src = decodePNG(readFileSync(source));
const [w, h] = [Math.floor(src.w / SHRINK), Math.floor(src.h / SHRINK)];
const small = new Img(w, h);
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    let [r, g, b, n] = [0, 0, 0, 0];
    for (let yy = y * SHRINK; yy < (y + 1) * SHRINK; yy++)
      for (let xx = x * SHRINK; xx < (x + 1) * SHRINK; xx++) {
        const i = (yy * src.w + xx) * 4;
        [r, g, b, n] = [r + src.d[i], g + src.d[i + 1], b + src.d[i + 2], n + 1];
      }
    small.set(x, y, [Math.round(r / n), Math.round(g / n), Math.round(b / n), 255]);
  }

// Outlines in shrunk pixels. They only need to be exact where the tree touches something its own colour: the bushes
// behind its right side and at its roots. Sky, lawn and river are told apart by colour.
// The crown runs off the top of the picture, so its top is rounded off here; its lower right edge is scalloped into
// clumps where it is cut away from the bushes.
const CROWN = [
  [31, 100], [31, 70], [40, 45], [60, 20], [85, 8], [104, 5], [118, 2], [138, 0], [166, 0], [182, 3], [196, 9], [215, 20], [240, 50], [250, 78],
  [247, 92], [238, 98], [237, 105], [232, 107], [229, 115], [219, 113], [213, 120], [203, 118], [197, 125], [187, 123], [181, 130], [173, 129], [168, 135],
  [150, 141], [120, 141], [100, 132], [96, 129], [60, 128], [37, 124], [31, 115],
];
const TRUNK = [[97, 87], [106, 82], [128, 83], [139, 90], [146, 98], [159, 99], [154, 110], [168, 133], [153, 148], [148, 165], [147, 181], [158, 190], [177, 198], [172, 209], [150, 212], [128, 207], [112, 213], [88, 218], [85, 214], [99, 204], [92, 196], [84, 199], [84, 196], [97, 188], [109, 180], [114, 170], [120, 155], [118, 142], [98, 131], [97, 113], [94, 100]];
// Where the trunk meets the ground, in shrunk pixels: the sprite's pivot.
const FOOT = [138, 204];

function inside(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const leafy = ([r, g, b]) => g > r * 1.25 && g > b * 1.1;
// Lawn and far hills are lighter than any leaf but the most sunlit; those come back when pinholes are filled.
const lawn = ([r, g]) => r > 52 && g > 125;
const water = ([r, g, b]) => b > g;
// The river runs below this row; above it the only blue is the hut's roof.
const RIVER = 150;

const keep = new Uint8Array(w * h);
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const c = small.get(x, y);
    const [px, py] = [x + 0.5, y + 0.5];
    if (inside(TRUNK, px, py)) keep[y * w + x] = !lawn(c) && !(y > RIVER && water(c)) ? 1 : 0;
    else if (inside(CROWN, px, py)) keep[y * w + x] = leafy(c) && !lawn(c) ? 1 : 0;
  }

// Keep the one piece that holds the foot; drop stray specks and fill pinholes.
const seen = new Uint8Array(w * h);
const stack = [FOOT[1] * w + FOOT[0]];
if (!keep[stack[0]]) throw new Error('the foot is not on the tree; move FOOT');
seen[stack[0]] = 1;
while (stack.length) {
  const k = stack.pop();
  const [x, y] = [k % w, Math.floor(k / w)];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [nx, ny] = [x + dx, y + dy];
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const nk = ny * w + nx;
    if (keep[nk] && !seen[nk]) {
      seen[nk] = 1;
      stack.push(nk);
    }
  }
}
// Fill pinholes: gaps of a few pixels the cut left inside the tree, which are sunlit leaves. Larger gaps are sky
// between the boughs and stay open.
const PINHOLE = 30;
const gap = new Uint8Array(w * h);
for (let k = 0; k < w * h; k++) {
  if (seen[k] || gap[k]) continue;
  const cells = [k];
  let open = false;
  gap[k] = 1;
  for (let at = 0; at < cells.length; at++) {
    const [x, y] = [cells[at] % w, Math.floor(cells[at] / w)];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
        open = true;
        continue;
      }
      const nk = ny * w + nx;
      if (!seen[nk] && !gap[nk]) {
        gap[nk] = 1;
        cells.push(nk);
      }
    }
  }
  if (!open && cells.length <= PINHOLE) for (const c of cells) seen[c] = 1;
}

const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

// The oak's greens, dark to light, and where along the crown's range of light each gives way to the next. The
// crown takes more of the light ones than the oak does, so it stands out from the wood behind it.
const greens = (() => {
  const count = new Map();
  const oak = tiles.oak[0].img;
  for (let y = 0; y < oak.h; y++)
    for (let x = 0; x < oak.w; x++) {
      const c = oak.get(x, y);
      if (c && leafy(c)) count.set(c.slice(0, 3).join(), (count.get(c.slice(0, 3).join()) ?? 0) + 1);
    }
  return [...count.entries()].filter(([, n]) => n > 500).map(([k]) => k.split(',').map(Number)).sort((a, b) => lum(a) - lum(b));
})();
const SHARE = [0.14, 0.5, 0.84];
// On the trunk and hut, green this far down the crown's range of light is shade on wood, not leaves.
const SHADED = 0.3;

// k-means over the trunk's and hut's colours.
function palette(colours, k) {
  let centres = Array.from({ length: k }, (_, i) => colours[Math.floor(((i + 0.5) / k) * colours.length)]);
  const nearest = (c) => centres.reduce((b, m, i) => ((c[0] - m[0]) ** 2 + (c[1] - m[1]) ** 2 + (c[2] - m[2]) ** 2 < (c[0] - centres[b][0]) ** 2 + (c[1] - centres[b][1]) ** 2 + (c[2] - centres[b][2]) ** 2 ? i : b), 0);
  for (let it = 0; it < 24; it++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    for (const c of colours) {
      const s = sum[nearest(c)];
      [s[0], s[1], s[2], s[3]] = [s[0] + c[0], s[1] + c[1], s[2] + c[2], s[3] + 1];
    }
    centres = sum.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centres[i]));
  }
  return (c) => centres[nearest(c)].map(Math.round);
}

const leaves = [];
const wood = [];
for (let k = 0; k < w * h; k++) if (seen[k]) (leafy(small.get(k % w, Math.floor(k / w))) ? leaves : wood).push(small.get(k % w, Math.floor(k / w)));
const ranked = leaves.map(lum).sort((a, b) => a - b);
const cuts = SHARE.map((s) => ranked[Math.floor(s * ranked.length)]);
const green = (c) => greens[cuts.filter((t) => lum(c) > t).length];
const brown = palette(wood.sort((a, b) => lum(a) - lum(b)), 14);
// The picture shades its bark and planks in dark green. The tileset shades bark in plum, so the darkest green on
// the trunk and hut, and any other greenish wood, takes the oak's plums.
const plums = [[84, 49, 82], [98, 65, 84], [119, 80, 102]];
const plum = (c) => plums.reduce((best, p) => (Math.abs(lum(p) - lum(c)) < Math.abs(lum(best) - lum(c)) ? p : best));
const woody = (c) => (c[1] >= c[0] * 0.95 && c[2] < c[1] ? plum(c) : brown(c));

let [l, t, r, b] = [w, h, 0, 0];
for (let k = 0; k < w * h; k++) if (seen[k]) [l, t, r, b] = [Math.min(l, k % w), Math.min(t, Math.floor(k / w)), Math.max(r, (k % w) + 1), Math.max(b, Math.floor(k / w) + 1)];
const sprite = new Img(r - l, b - t);
for (let y = t; y < b; y++)
  for (let x = l; x < r; x++) {
    if (!seen[y * w + x]) continue;
    const c = small.get(x, y);
    const shade = leafy(c) && lum(c) <= ranked[Math.floor(SHADED * ranked.length)] && inside(TRUNK, x + 0.5, y + 0.5);
    sprite.set(x - l, y - t, [...(shade ? plums[0] : leafy(c) ? green(c) : woody(c)), 255]);
  }
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePNG(sprite));
writeFileSync(out.replace(/png$/, 'json'), `${JSON.stringify({ pivot: [FOOT[0] - l, FOOT[1] - t] })}\n`);
console.log(`wrote ${out}: ${sprite.w}×${sprite.h}, pivot [${FOOT[0] - l}, ${FOOT[1] - t}]`);
