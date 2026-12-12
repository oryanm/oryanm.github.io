import { Img, P, clamp, hash, noise, softShadow } from './draw.mjs';
import { ivy, leaf, moss } from './branches.mjs';

const { limestone: stone, roofTile: clay } = P;
const shade = (k) => stone[clamp(Math.round(k), 0, 8)];
const foot = (x) => 90 + Math.floor(x / 2);
const w = 96, h = 140;

// A course runs 64 pixels from the centre of one pier to the next. Its
// garden face starts at (12, 96). Receding a pixel into the wall moves the
// stone half a pixel up and one to the right.
function block(img, x, y, width, depth, height, light, flute = false) {
  const key = x + 101 * y;
  for (let i = 0; i < width + depth; i++) {
    const side = i >= width;
    const bottom = y + Math.floor(i / 2) - Math.max(0, i - width);
    const top = bottom - height;
    const span = Math.min(i, depth, width + depth - i, width);
    for (let j = -span; j < height; j++) {
      const grain = noise(i / 2, j / 2.5, key) - 0.5;
      const u = side ? i - width : i;
      const len = side ? depth : width;
      let k = light + grain * 1.55;
      if (j < 0) {
        k += 1.4;
        if (j === -1) k += 1.1;
        if (j === -span || (i < depth && j === 1 - span)) k -= 1.3;
        if (width === 13 && j < -3) k -= 2;
      } else {
        if (side) k -= 1.8;
        if (flute) {
          k += [0, 1, -1, 0][u % 4];
          if (j < 3) k -= 2;
          if (j > 12) k -= 0.7;
        }
        if (j === 0 || !u) k += 1;
        if (j > height - 3 || u === len - 2) k -= 0.85;
        if (j === height - 1 || u === len - 1 || Math.min(u, len - u) + Math.min(j, height - j) < 1 + grain * 2) k = light - 2.9;
      }
      img.set(x + i, top + j, shade(k));
    }
  }
}

// The arch is built from radial limestone wedges, with an extra-deep
// keystone. The back of each wedge shows through the opening in shadow.
function arch(img, worn) {
  for (let d = 7; d >= 0; d--) {
    for (let u = 0; u < 64; u++) {
      const x = 12 + u + d;
      for (let z = 30; z <= 64; z++) {
        const y = foot(x) - z - d;
        const a = u + 0.5 - 32, b = z - 30;
        const r = Math.hypot(a, b);
        const angle = Math.atan2(a, b) * 12 / Math.PI + 6.5;
        const id = Math.floor(angle), t = angle - id;
        const chip = noise(u / 2.5, z / 2.5, worn ? 13 : 12) - 0.5;
        const inner = id === 6 ? 23 : 25;
        if (r < inner + chip) continue;
        let k = 4.6 + hash(id, 27) * 1.2 + chip * 1.5;
        if (d) k = 3.1 - d / 3;
        else if (r > 32 && id !== 6) {
          k = 3.5 + chip * 1.6;
          if ((z - 29) % 7 === 0 || (u + Math.floor(z / 7) * 6) % 12 === 0) k = 2;
        } else {
          if (t < 0.27 || r > 30.5) k++;
          if (r < inner + 1.4 || t > 0.73) k -= 1.1;
          if (id === 6) k++;
        }
        if (z > 61) k -= 1.9;
        if ((t < 0.13 && r < 32.5) || (r > 31.2 && r < 32.2 && id !== 6)) k = d ? 0 : 2;
        if (r < inner + 0.8 && d > 5) k = 0;
        if (z === 64 && d) k = 4.4 + chip * 2 + (u % 9 ? 0 : -2);
        img.set(x, y, shade(k));
      }
    }
  }
}

// Two lips of baked clay, the low row of overlapping pans below the ridge.
function coping(img, worn) {
  for (let v = 0; v < 15; v++) {
    for (let u = 0; u < 64; u++) {
      const tile = Math.floor(u / 8), i = u % 8;
      if (worn && (tile === 1 || tile === 2 || tile === 6)) continue;
      const x = 10 + u + Math.floor(v * 0.4);
      const j = v - (i === 0 || i === 7 ? 1 : 0);
      if (j < 0 || j > 13) continue;
      let k = [0, 1, 2, 4, 5, 4, 3, 3, 4, 5, 4, 3, 4, 0][j];
      if (j > 1 && j < 13) k += i === 7 ? -2 : i < 2 ? -1 : hash(tile, 8) > 0.7 ? 1 : 0;
      img.set(x, foot(x) - 61 - v, clay[k]);
    }
  }
}

function pier(img, height) {
  block(img, 3, 95, 12, 12, 5, 4.1);
  block(img, 4, 90, 11, 11, 3, 5.4);
  block(img, 6, 87, 9, 9, height - 8, 5.1, true);
  if (height === 13) return;
  block(img, 5, 95 - height, 10, 10, 3, 4.4);
  block(img, 2, 92 - height, 13, 10, 4, 4.5);
}

function parapet(img, broken, rubble) {
  const lengths = rubble ? [44, 17] : broken ? [64, 42] : [64, 64];
  for (const [row, end] of lengths.entries()) {
    for (let u = 0; u < end;) {
      const n = Math.min(u === 0 && row === 1 ? 8 : 16, end - u);
      const x = 12 + u;
      block(img, x, foot(x) - row * 7, n, 8, 7, 3.5 + hash(u, row) * 0.9);
      u += n;
    }
  }
  const sill = broken ? 24 : rubble ? 0 : 64;
  for (let u = 0; u < sill; u += 16) {
    const x = 11 + u;
    block(img, x, foot(x) - 13, Math.min(sill - u, 16), 9, 4, 4.1);
  }
}

// The head of the last arch ends with a handful of blocks still wedged
// over the capital. Its other stones have tumbled into the planting bed.
function remnants(img) {
  block(img, 12, 66, 12, 8, 9, 4.3);
  block(img, 12, 57, 9, 8, 8, 4.4);
  block(img, 12, 49, 5, 8, 7, 4.1);
}

function debris(img, shadow, rubble) {
  const blocks = rubble ? [
    [38, 103, 11, 7, 7], [26, 106, 7, 12, 6], [45, 112, 7, 12, 7],
    [38, 110, 7, 6, 5], [54, 116, 12, 7, 6], [66, 120, 8, 5, 4],
    [18, 107, 9, 6, 6], [33, 115, 10, 9, 7], [50, 124, 4, 7, 4],
    [60, 126, 7, 4, 5], [72, 127, 4, 6, 4], [80, 129, 4, 3, 3],
  ] : [
    [30, 93, 8, 10, 6], [48, 107, 9, 6, 7], [46, 116, 7, 8, 6],
    [34, 114, 10, 5, 7], [27, 112, 6, 4, 4], [40, 121, 5, 4, 3],
    [54, 125, 9, 5, 5], [46, 123, 4, 5, 3],
  ];
  for (const [x, y, a, b, height] of blocks) {
    if (y >= foot(x)) softShadow(shadow, x + (a + b) / 2, y + 1, a + 2, 4, 0.83);
    block(img, x, y, a, b, height, 3.9 + hash(x, y), a === 10);
  }
  for (const [x, y] of rubble ? [[22, 115], [27, 117], [57, 125]] : [[34, 119], [39, 118]]) {
    img.line(x, y, x + 6, y - 2, clay[0]);
    img.line(x, y - 1, x + 5, y - 3, clay[3]);
    img.line(x + 1, y - 2, x + 4, y - 3, clay[5]);
  }
}

// Ivy grows out of the cracks in the coping. The runners swing slightly
// at their tips, leaving their roots and the masonry still.
function spray(img, x, y, size, f) {
  for (let i = 0; i < size; i += 4) {
    const j = Math.round(hash(i, x) * 6);
    ivy(img, x + i, y + Math.floor(i / 2), j + 3 + (i === 4 ? 9 : 0), f ? 1 : -1);
  }
  for (let i = -3; i <= size; i += 2) {
    const k = Math.round(hash(i, y) * 4);
    const b = y + Math.floor(i / 2) - k;
    img.ellipse(x + i, b + 3, 3, 4, leaf[2]);
    img.ellipse(x + i, b + 2, 3, 3, leaf[3 + k % 3]);
    img.rect(x + i - 2, b, 2, 2, leaf[6 + (i % 3 ? 0 : 1)]);
    img.set(x + i, b - 1, leaf[8]);
    img.rect(x + i - 1, b + 4, 2, 1, leaf[5 + k % 2]);
    img.set(x + i - 2, b + 5, leaf[3]);
    img.set(x + i - 3, b + 2, leaf[6 + k % 3]);
  }
}

function frame(wear, f) {
  const img = new Img(w, h);
  const worn = wear === 'worn', broken = wear === 'broken', rubble = wear === 'rubble';
  const shadow = softShadow(new Img(w, h), 15, 97, 15, 6);
  // A core of dark stone in the gaps between the tumbled blocks.
  if (broken) img.poly([[25, 99], [64, 112], [64, 123], [38, 116], [25, 111]], stone[1]);
  if (rubble) img.poly([[16, 98], [58, 108], [68, 125], [31, 117], [20, 112]], stone[1]);
  parapet(img, broken, rubble);
  if (broken) remnants(img);
  if (!broken && !rubble) {
    arch(img, worn);
    coping(img, worn);
  }
  pier(img, rubble ? 13 : 25);
  if (rubble || broken) debris(img, shadow, rubble);
  if (worn) {
    img.line(33, 39, 35, 43, stone[1]).line(35, 44, 32, 45, stone[1]).line(32, 45, 33, 48, stone[2]);
    img.line(53, 95, 55, 99, stone[2]).line(55, 99, 52, 102, stone[1]).line(52, 102, 53, 107, stone[2]);
  }
  if (rubble) {
    moss(img, 11, 82, 6);
    spray(img, 22, 94, 6, f);
    moss(img, 58, 109, 4);
  } else if (broken) {
    spray(img, 13, 40, 8, f);
    spray(img, 10, 64, 8, f);
    moss(img, 46, 94, 7);
    spray(img, 32, 87, 5, f);
  } else if (worn) {
    spray(img, 15, 33, 15, f);
    spray(img, 17, 47, 9, f);
    spray(img, 56, 53, 12, f);
    spray(img, 34, 84, 8, f);
  } else {
    spray(img, 12, 42, 8, f);
    moss(img, 53, 95, 5);
  }
  return shadow.blit(img, 0, 0);
}

function segment(wear) {
  const idle = { frames: wear === 'rubble' ? 1 : 2, ms: 900, loop: true, draw: (f) => frame(wear, f) };
  return { w, h, pivot: [48, 110], clips: { idle } };
}

export const walls = {
  wall: segment('whole'),
  wallWorn: segment('worn'),
  wallBroken: segment('broken'),
  wallRubble: segment('rubble'),
};
