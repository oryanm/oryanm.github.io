import { P, clamp, hash, noise, softShadow } from './draw.mjs';
import { ivy, leaf } from './branches.mjs';

const { limestone: stone, roofTile: clay } = P;
export const wallWidth = 96, wallHeight = 140;
const shade = (k) => stone[clamp(Math.round(k), 0, 8)];
export const foot = (x) => 91 + Math.floor(x / 2);

// A course runs 64 pixels from the centre of one pier to the next. Its
// garden face starts at (10, 96). Receding a pixel into the wall moves the
// stone half a pixel up and one to the right.
export function block(img, x, y, width, depth, height, light, flute = false) {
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
        if (j < -3 && depth < 11) k -= 1.3;
        if (depth >= 11 && hash(i, j, key) > 0.87) k -= 1.3;
      } else {
        if (side) k -= 1.8;
        if (flute) {
          k += [1, 0, -1.1][u % 3] - u / 15;
          if (j < 3) k -= 2;
          if (j > height - 6) k -= 0.8;
        } else if (height === 8) {
          // Chipped bevels, flakes of pale stone and damp lower courses.
          k += (hash(i >> 1, j, key) - 0.5) * 1.35 - j * 0.11;
          if (j === 1 && u > 1 && grain > 0.15) k++;
          if (j === 0 && hash(i >> 1, 0, key) < 0.23) k -= 2;
          if (depth === 12 && !side) {
            const along = x + i - 10;
            k -= clamp((13 - along) / 2, 0, 1.7);
            k -= clamp((13 - foot(x + i) + top + j) / 6, 0, 1.3);
          }
        }
        if (j === 0 || !u) k += 1;
        if (j > height - 3 || u === len - 2) k -= 0.85;
        if (j === height - 1 || u === len - 1 || Math.min(u, len - u) + Math.min(j, height - j) < 1.7 + grain * 3) k = light - 2.8 + grain;
      }
      img.set(x + i, top + j, shade(k));
    }
  }
}

// Three overlapping rows of curved tiles laid from the eave to the ridge.
// Missing sections expose the stone bed as well as individual tile edges.
export function coping(img, wear, lift = 0) {
  const left = wear === 'worn' ? [16, 12, 8, 8] : [8, 4, 0, 0];
  const right = [56, 52, 48, 48];
  // Back the pitch with a solid gable. At a join the next run covers
  // its end. At a break the short face remains in sight below the clay.
  for (let u = 0; u < 64; u++) {
    if ((wear === 'worn' && u >= 9 && u < 54) || (wear === 'broken' && u >= 5)) continue;
    for (let d = 0; d < 17; d++) {
      const x = 7 + u + d;
      const rise = Math.min(d * 2, 21 - Math.max(0, d - 10));
      for (let v = d; v <= rise; v++) {
        const bed = (v - d) % 4 === 1 ? 1 : d % 3 === 1 ? 3 : 2;
        const edge = v === rise ? clay[1] : clay[3];
        img.set(x, foot(x) - lift - 49 - v, v >= rise - 1 ? edge : stone[bed]);
      }
    }
  }
  for (let v = 0; v < 24; v++) {
    const row = Math.floor(v / 7);
    for (let u = 0; u < 64; u++) {
      const a = u + (row % 2) * 4;
      const i = a % 8, tile = Math.floor(a / 8);
      if (wear === 'worn' && u >= left[row] && u < right[row]) continue;
      if (wear === 'broken' && u >= left[row]) continue;
      const x = 6 + u + Math.floor(v / 2);
      const y = foot(x) - lift - 48 - v;
      const t = v % 7;
      const lip = i === 0 || i === 7;
      if (lip && v === 0) continue;
      let k = [1, 3, 6, 5, 4, 4, 2][t] + (hash(tile % 8, row, 91) > 0.6 ? 1 : 0);
      if (i > 4) k--;
      if (lip) k = i === 0 ? 2 : 1;
      if (row === 3) k = i === 7 ? 1 : [3, 6, 1][t];
      else if (!lip && t > 1) {
        if (i >= 5 && t === 2) k--;
        if (i === 1 && t === 3) k++;
        if (hash(tile % 8, row, 102) < 0.23) k--;
      }
      img.set(x, y, clay[clamp(k, 0, 7)]);
    }
  }
}

export function shard(img, shadow, x, y, len) {
  softShadow(shadow, x + len / 2, y + 1, len, 2);
  for (let i = 0; i < len; i++) {
    const j = y - Math.floor(i / 2);
    img.set(x + i, j, clay[0]);
    img.set(x + i, j - 1, clay[i ? 3 : 1]);
    if (i && i !== len - 1) img.set(x + i, j - 2, clay[i > 2 ? 5 : 4]);
  }
}

export function debris(img, shadow, rubble) {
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
    shard(img, shadow, x, y, 6);
  }
}

// Ivy grows out of the cracks in the coping. The runners swing slightly
// at their tips, leaving their roots and the masonry still.
export function spray(img, x, y, size, f) {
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

// Both wall sets use the same 64×32 step and ground anchor.
export function wallSet(draw) {
  function segment(wear) {
    const idle = { frames: wear === 'rubble' ? 1 : 2, ms: 900, loop: true, draw: (f) => draw(wear, f) };
    return { w: wallWidth, h: wallHeight, pivot: [48, 110], clips: { idle } };
  }
  return {
    wall: segment('whole'),
    wallWorn: segment('worn'),
    wallBroken: segment('broken'),
    wallRubble: segment('rubble'),
  };
}
