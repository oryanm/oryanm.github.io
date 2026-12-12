import { Img, P, hash, noise, tone } from './draw.mjs';

const TAU = 2 * Math.PI;
export const POND = { w: 168, h: 108, pivot: [84, 56] };
const [cx, cy] = POND.pivot;

const pool = ['#101f31', '#143044', '#164059', '#16536a', '#186b7b', '#218393', '#319ea3', '#54b7b1', '#83d0bd', '#b1e7cc', '#e3fff0'];
const moss = ['#162e2a', '#224537', '#396040', '#60833e', '#92a843', '#c6ce64', '#ebe69a'];
const granite = ['#202532', '#333945', '#49535c', '#677273', '#8a8e84', '#aba795', '#d3c5a8', '#f3e0b9'];

// Stone centres and half extents, in rows from the far bank to the near one.
const stones = [
  [72, 22, 11, 5], [91, 21, 10, 6], [105, 23, 6, 4], [119, 26, 10, 6], [131, 31, 7, 6],
  [55, 23, 9, 6], [40, 27, 10, 8], [64, 28, 6, 4], [82, 26, 6, 3], [112, 30, 6, 3],
  [27, 34, 8, 6], [45, 33, 7, 4], [141, 37, 7, 5], [150, 46, 9, 9], [137, 43, 6, 4],
  [18, 42, 8, 6], [29, 40, 6, 4], [14, 51, 6, 5], [156, 55, 5, 4], [148, 55, 5, 4],
  [17, 59, 9, 7], [153, 63, 8, 6], [23, 66, 7, 5], [147, 69, 6, 5],
  [35, 73, 10, 6], [135, 77, 10, 7], [146, 76, 5, 4], [49, 79, 8, 5], [60, 83, 6, 5],
  [122, 83, 7, 5], [73, 87, 10, 6], [89, 89, 8, 5], [108, 87, 10, 6], [99, 91, 5, 4],
];

function rock(img, [cx, cy, w, h], i) {
  const skew = hash(i, 1) - 0.5;
  const warm = hash(i, 2) * 0.24;
  img.ellipse(cx + 1, cy + h - 1, w, 2, '#1a2325');
  for (let y = -h; y <= h; y++) {
    for (let x = -w; x <= w; x++) {
      const v = y / h;
      const u = x / w + v * skew * 0.5;
      // Chamfered corners and a broken bevel along the sunlit edge.
      const d = Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.68);
      if (d > 1) continue;
      const chip = noise(x * 0.45, y * 0.6, i);
      const plane = v + u * skew * 0.65 + chip * 0.3;
      let light = plane < -0.55 ? 0.91 : plane < -0.12 ? 0.69 : plane < 0.32 ? 0.46 : 0.25;
      light += warm - 0.12 - u * 0.19 + (chip - 0.5) * 0.27;
      if (d > 0.82) light -= 0.19;
      if (u + v < -0.6 && chip > 0.59) light += 0.14;
      const green = noise((cx + x) / 5, (cy + y) / 3, 31) + hash(x, y, i) * 0.2 > 0.82;
      img.set(cx + x, cy + y, d > 0.94 ? granite[0] : tone(green ? moss : granite, light, x, y, 0.1));
    }
  }
}

// Folded, arching blades. Each blade tapers to a single pixel at its tip.
function sedge(img, x, y, h, phase) {
  for (let i = 0; i < 13; i++) {
    const lean = (hash(i, x) - 0.5) * 1.25;
    const len = h * (0.63 + hash(i, y) * 0.37) * (1 - Math.abs(lean) * 0.6);
    const foot = x + lean * 6;
    const wind = Math.sin(phase + x + i * 0.15) * h / 24;
    let last = foot;
    for (let j = 0; j < len; j++) {
      const t = j / len;
      const xx = Math.round(foot + len * lean * (0.65 * t + 0.35 * t * t) + wind * t);
      const yy = y - j;
      const k = Math.floor(1 + t * 3 + hash(i, h));
      if (t < 0.85) img.set(xx + 1, yy, moss[k - 1]);
      img.line(last, yy, xx, yy, moss[k + (i % 3 === 0 ? 1 : 0)]);
      last = xx;
    }
  }
}

function bank(img, phase) {
  for (const [x, y, h] of [[35, 26, 14], [52, 24, 21], [60, 23, 14], [112, 24, 10], [143, 39, 20], [149, 43, 12]]) {
    sedge(img, x, y, h, phase);
  }
  stones.forEach((s, i) => rock(img, s, i));
  for (const [x, y, r] of [[17, 68, 3], [22, 71, 2], [40, 81, 3], [45, 84, 2], [63, 91, 3],
    [79, 94, 2], [84, 94, 3], [115, 94, 2], [142, 85, 3], [150, 80, 2], [158, 68, 3]]) {
    rock(img, [x, y, r, r - 1], x);
  }
  for (const [x, y, dx, h] of [[28, 35, -5, 18], [34, 36, -1, 26], [38, 37, 3, 20], [137, 44, 3, 20], [142, 46, 6, 16]]) {
    const tip = x + dx + Math.round(Math.sin(phase + x / 5));
    img.line(x, y, tip, y - h, moss[1]);
    img.line(x - 1, y, tip - 1, y - h, moss[4]);
    img.rect(tip - 2, y - h - 5, 3, 6, P.bark[0]);
    img.rect(tip - 2, y - h - 5, 2, 5, P.terracotta[3]);
    img.rect(tip - 2, y - h - 5, 1, 4, P.terracotta[5]);
    img.set(tip - 1, y - h - 6, P.wood[1]);
  }
  for (const [x, y, h] of [[23, 40, 14], [34, 40, 15], [42, 34, 10], [139, 47, 13], [155, 58, 10],
    [16, 66, 13], [28, 75, 11], [55, 87, 8], [116, 91, 10], [130, 86, 14], [144, 82, 9]]) {
    sedge(img, x, y, h, phase);
  }
  for (const [x, y] of [[29, 39], [37, 41], [141, 47], [19, 66], [31, 77], [124, 87], [137, 83]]) {
    for (let i = 0; i < 6; i++) {
      const xx = x + Math.floor(hash(x, i) * 9) - 4;
      const yy = y - Math.floor(hash(y, i) * 5);
      img.ellipse(xx, yy, 3, 2, moss[1]);
      img.ellipse(xx, yy - 1, 2, 1, moss[i % 3 + 2]);
      img.set(xx - 1, yy - 2, moss[5]);
    }
  }
  for (const [x, y] of [[22, 33], [27, 36], [31, 31], [126, 79], [134, 76], [138, 80]]) {
    img.line(x, y + 5, x - 1, y, moss[2]);
    stamp(img, x - 2, y - 2, ['.3.', '323', '.1.'], ['#493449', '#b46b33', '#ffb929', '#fff1ad']);
  }
}

// The bank casts a deep blue reflection. Shafts of sunlight from the left catch the shallows.
function water(img, phase) {
  img.ellipse(cx, cy, 71, 35, '#202b30');
  img.ellipse(cx, cy, 67, 32, (x, y) => {
    const u = (x - cx) / 66;
    const v = (y - cy) / 32;
    const d = Math.hypot(u, v);
    const drift = Math.sin(phase + y * 1.8) * 1.4;
    const wave = noise((x + drift) / 8, y * 0.85, 12);
    const tree = noise(x / 12 + wave * 0.4, y / 14, 7);
    const beam = x - y * 0.8 + wave * 8 + tree * 6;
    let level = 0.39 + v * 0.26 + (wave - 0.5) * 0.14 + (tree - 0.5) * 0.13;
    if ((beam > 14 && beam < 30) || (beam > 32 && beam < 38)) level += 0.09;
    if (tree + Math.abs(u) * 0.6 - v * 0.7 > 1.02) level -= 0.15;
    if (d > 0.77 && v > -0.2) level += wave * 0.2;
    if (d > 0.92 + wave * 0.06) level *= 0.45;
    return tone(pool, level, x, y, 0.08);
  });
}

// Each row is a hand-placed run of pixels. Dots leave the layer underneath visible.
function stamp(img, x, y, rows, colors, flip = 1) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '.') img.set(x + i * flip, y + j, colors[row[i]]);
  });
}

const scales = ['#183950', '#af3d29', '#ee5822', '#ff9a37', '#ffe695', '#fff9d8', '#b9dace', '#6a9caa'];
const gold = ['#172e3b', '#ab4722', '#ef741d', '#ffb033', '#fff9b2', '#ffdf64', '#ffbe51', '#d38031'];
function koi(img, x, y, dir, phase) {
  const at = (i, j, rows) => stamp(img, x + dir * i, y + j, rows, dir > 0 ? scales : gold, dir);
  const flick = Math.round(2 * Math.sin(phase * 3));
  img.ellipse(x - dir * 2, y + 5, 7, 2, '#0d2f4655');
  at(-13, -4 + flick, ['66...', '.567.', '..6557', '.767.', '77...']);
  at(-10, -3 + Math.sign(flick), ['..6655', '723355', '.16627']);
  at(-6, -4, [
    '......66',
    '......655',
    '..654443222',
    '655223355332',
    '7322545552233',
    '..16663222202',
    '....77112566',
    '......6677',
    '.....76',
  ]);
}

const bloom = [
  '.....5.....',
  '..54.54.4..',
  '4.4555445.4',
  '34536463543',
  '.245666542.',
  '..2345432..',
  '...12221...',
];
const petals = ['#45284d', '#96345b', '#d64d76', '#f47f9d', '#ffb9bd', '#fff4e1', '#ffb628'];

function lilies(img, phase) {
  // Duckweed collects in the still pockets between the reeds and the pads.
  for (const [x, y] of [[38, 50], [66, 34], [121, 44], [135, 55], [97, 74], [49, 70]]) {
    for (let i = 0; i < 7; i++) {
      const xx = x + Math.floor(hash(x, i) * 10) - 5;
      const yy = y + Math.floor(hash(y, i) * 5) - 2;
      img.rect(xx, yy, i % 3 === 0 ? 2 : 1, 1, moss[i % 3 + 3]);
    }
  }
  for (const [x, base, r, flower] of [
    [57, 35, 5], [50, 44, 8, true], [62, 41, 5], [38, 46, 4], [52, 49, 3],
    [114, 37, 5], [123, 40, 3], [36, 62, 4], [43, 66, 6],
    [129, 58, 5], [118, 62, 9, true], [130, 66, 4], [106, 68, 6], [116, 70, 4],
  ]) {
    const y = base + Math.round(Math.sin(phase + x / 14) * 0.65);
    img.ellipse(x + 1, y + 2, r + 1, r / 2, pool[1]);
    img.ellipse(x, y + 1, r, r / 2, moss[1]);
    img.ellipse(x, y, r, r / 2, (xx, yy) => {
      const dx = (xx - x + 0.5) / r;
      const dy = (yy - y + 0.5) * 2 / r;
      if (dx * (x % 2 ? 1 : -1) > 0 && Math.abs(dy - dx * 0.3) < Math.abs(dx) * 0.55) return pool[2];
      const rim = Math.hypot(dx, dy) > 0.78;
      return tone(moss, 0.57 - dx * 0.13 - dy * 0.18 + (rim ? 0.14 : 0), xx, yy, 0.25);
    });
    if (flower) stamp(img, x - 6, y - 7, bloom, petals);
  }
}

function reflections(img, phase) {
  for (let i = 0; i < 78; i++) {
    const a = hash(i, 1) * TAU;
    const r = Math.sqrt(hash(i, 2)) * 0.92;
    const t = phase + i * 7;
    const x = cx + Math.cos(a) * r * 63 + Math.sin(t) * 2;
    const y = cy + Math.sin(a) * r * 30;
    const width = Math.round(2 + 2 * Math.cos(t));
    if (width) img.rect(x, y, width, 1, pool[i % 4 === 0 ? 8 : y > cy ? 7 : 5]);
    if (i % 9 === 0 && width === 4) {
      img.rect(x, y, 3, 1, pool[10]);
      img.rect(x + 1, y - 1, 1, 3, pool[10]);
    }
  }
}

// Broken elliptical crests fade as they spread out. The last frame settles back to the idle pose.
function ring(img, x, y, r, strength) {
  if (r < 1 || strength <= 0) return;
  img.fill(x - r, y - r / 2, x + r, y + r / 2, (xx, yy) => {
    const d = Math.hypot(xx - x, 2 * (yy - y));
    return Math.abs(d - r) < 1 && noise(xx / 5, yy / 3, 15) < strength;
  }, (xx, yy) => pool[yy > y ? 9 : 7]);
}

export function pond(f, n, ripple) {
  const img = new Img(POND.w, POND.h);
  const t = ripple ? f / (n - 1) : f / n;
  const phase = TAU * t;
  water(img, phase);
  reflections(img, phase);
  koi(img, 72 + Math.sin(phase) * 3, 61 + Math.sin(phase - 0.6) * 2, 1, phase);
  koi(img, 99 - Math.sin(phase + 1) * 3, 48 + Math.sin(phase + 0.4) * 2, -1, phase + 1);
  if (ripple) {
    for (const lag of [0, 12, 25]) ring(img, cx, cy, 64 * t - lag, 1.3 * (1 - t));
  } else {
    ring(img, 91, 69, t * 15, 1 - t);
  }
  bank(img, phase);
  lilies(img, phase);
  return img;
}
