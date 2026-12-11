import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, decodePNG } from '../../scripts/pixel/lib.mjs';

// Hand-drawn isometric tiles: the "outside" sheets in art/tilesets (or $GARDEN_TILESETS). They are drawn at the
// garden's own scale, so nothing is resized or recoloured.
//
// A sheet is a grid of 64×64 cells. A floor tile is the 64×32 diamond in the lower half of its cell. A block is that
// diamond raised 32 px, with its sides below it. Anything taller grows up through the cells above, and a wide piece
// runs across the cells beside it. Every piece stands on the centre of the floor diamond of its bottom row of cells:
// that point is its pivot, and it goes on the ground point the piece stands on (a tile's centre for a tile).
// Overlays drawn for the top of a block (roads, paths) sit 32 px higher in their cell; `lift` brings them down to it.
//
// Without the sheets `tiles` is null and the build paints everything itself.
export const DIR = resolve(process.env.GARDEN_TILESETS ?? join(dirname(fileURLToPath(import.meta.url)), '../tilesets'));
const A = 'outside.png';
const B = 'outside-extra.png';
const CELL = 64;

const piece = (sheet, col, row, cols = 1, rows = 1, lift = 0) => ({ sheet, col, row, cols, rows, lift });
// Single cells `from`..`to` of one row.
const run = (sheet, row, from, to, lift = 0) => Array.from({ length: to - from + 1 }, (_, i) => piece(sheet, from + i, row, 1, 1, lift));

// Every piece on the two sheets, in sheet order. Rows 5 to 12 of the second sheet repeat the first and are skipped.
const ATLAS = {
  // Floor.
  grass: [...run(A, 0, 0, 6), ...run(A, 1, 0, 7), ...run(A, 2, 0, 3)],
  water: [...run(A, 8, 0, 9), ...run(A, 9, 0, 9), piece(A, 0, 10), piece(A, 2, 10)], // 8/4 and 8/5 are open water
  puddle: [piece(A, 1, 10)],
  // Overlays for a floor tile: whole, halves, corners and ends, the same 13 shapes in each. `blank` is the whole tile.
  road: [...run(B, 2, 1, 9, 32), ...run(B, 3, 0, 3, 32)],
  path: [...run(B, 13, 1, 9, 32), ...run(B, 14, 0, 3, 32)],
  blank: [piece(B, 0, 2, 1, 1, 32)],
  // Blocks, one level (32 px) high.
  earth: [...run(B, 0, 1, 9), ...run(B, 1, 0, 9), piece(A, 4, 3)], // grass on top, earth sides
  cliff: run(A, 7, 1, 9), // grass on top, rock sides
  falls: run(A, 6, 0, 5), // rock with water running off it
  hill: [...run(A, 3, 0, 3), ...run(A, 3, 5, 8), ...run(A, 4, 0, 3)], // slopes, mounds and hollows
  template: run(B, 14, 4, 8), // the artist's size guides: cube, brick cube, slab, half walls
  // Rock.
  boulder: [...run(A, 5, 0, 2), piece(A, 9, 5), piece(A, 0, 7)],
  crag: [piece(A, 3, 5, 4), piece(A, 7, 5, 2)], // outcrops four and two tiles long
  pebble: run(A, 6, 6, 8),
  slab: [piece(A, 9, 6)],
  // Plants.
  tallGrass: [piece(A, 0, 11), piece(A, 8, 11), piece(A, 1, 11, 2), piece(A, 6, 11, 2), piece(A, 3, 11, 3)],
  bush: [piece(A, 7, 12), piece(A, 8, 12), piece(A, 9, 12)],
  flowerBush: run(A, 12, 0, 1),
  ivy: [piece(A, 6, 12)],
  bramble: [piece(A, 9, 11)],
  log: run(A, 12, 4, 5),
  spruce: [piece(A, 2, 12, 1, 2), piece(A, 3, 12, 1, 2)],
  pine: [piece(A, 0, 13, 1, 3), piece(A, 2, 14, 1, 2)],
  snag: [piece(A, 1, 13, 1, 3), piece(A, 3, 14, 1, 2)], // dead pines
  oak: [piece(A, 7, 13, 3, 3)],
  bareOak: [piece(A, 4, 14, 3, 2)],
};

// The second sheet is drawn one pixel higher in its cells than the first.
const RISE = { [A]: 0, [B]: 1 };

// Cut a piece out of its sheet, trimmed to its opaque pixels: { img, pivot: [x, y] } with the pivot in the image.
// An overlay keeps to the upper half of its cell; the hills in the row below poke a pixel or two into the lower half.
function cut(sheet, { sheet: name, col, row, cols, rows, lift }) {
  const [x0, y0, x1, y1] = [col * CELL, row * CELL, (col + cols) * CELL, (row + rows) * CELL];
  let [l, t, r, b] = [x1, y1, x0, y0];
  for (let y = y0; y < (lift ? y0 + CELL / 2 : y1); y++)
    for (let x = x0; x < x1; x++)
      if (sheet.alpha(x, y)) [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x + 1), Math.max(b, y + 1)];
  if (r <= l) throw new Error(`tileset: cell ${col},${row} is empty`);
  const img = new Img(r - l, b - t);
  for (let y = t; y < b; y++)
    for (let x = l; x < r; x++) {
      const c = sheet.get(x, y);
      if (c) img.set(x - l, y - t, c);
    }
  return { img, pivot: [(x0 + x1) / 2 - l, y1 - CELL / 4 - lift - RISE[name] - t] };
}

function load() {
  if (![A, B].every((f) => existsSync(join(DIR, f)))) return null;
  const sheets = Object.fromEntries([A, B].map((f) => [f, decodePNG(readFileSync(join(DIR, f)))]));
  return Object.fromEntries(Object.entries(ATLAS).map(([name, pieces]) => [name, pieces.map((p) => cut(sheets[p.sheet], p))]));
}

export const tiles = load();

// Every piece standing on its own floor diamond, one row per name, for eyeballing pivots. Null without the sheets.
export function tilesetSheet() {
  if (!tiles) return null;
  const SCALE = 2;
  const pad = 6;
  const left = (p) => Math.max(p.pivot[0], CELL / 2);
  const right = (p) => Math.max(p.img.w - p.pivot[0], CELL / 2);
  const rows = Object.values(tiles).map((list) => {
    const up = Math.max(...list.map((p) => p.pivot[1]));
    const down = Math.max(...list.map((p) => p.img.h - p.pivot[1]), CELL / 4);
    return { list, up, down, w: list.reduce((s, p) => s + left(p) + right(p) + pad, pad) };
  });
  const out = new Img(Math.max(...rows.map((r) => r.w)) * SCALE, rows.reduce((s, r) => s + r.up + r.down + pad, pad) * SCALE);
  out.rect(0, 0, out.w, out.h, '#2b2433');
  const dot = (x, y, c) => out.rect(x * SCALE, y * SCALE, SCALE, SCALE, c);
  let oy = pad;
  for (const r of rows) {
    let ox = pad;
    for (const p of r.list) {
      const [fx, fy] = [ox + left(p), oy + r.up];
      for (let y = -15; y <= 15; y++) for (let x = -32 + Math.abs(y) * 2; x < 32 - Math.abs(y) * 2; x++) dot(fx + x, fy + y, '#3d3548');
      for (let y = 0; y < p.img.h; y++)
        for (let x = 0; x < p.img.w; x++) {
          const c = p.img.get(x, y);
          if (c) dot(fx - p.pivot[0] + x, fy - p.pivot[1] + y, c);
        }
      dot(fx, fy, '#ff3df0');
      ox += left(p) + right(p) + pad;
    }
    oy += r.up + r.down + pad;
  }
  return out;
}
