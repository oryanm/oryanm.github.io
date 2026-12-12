import { Img, clamp, hash, noise, softShadow } from './draw.mjs';
import { ivy, leaf, moss } from './branches.mjs';

const w = 152, h = 173;
const pivot = [76, 134];
const turn = 2 * Math.PI;
const stone = ['#1c1a24', '#292734', '#3a3c4a', '#535562', '#716e72', '#8f8982', '#b0a798', '#d9cbb1', '#f9e4c1'];
const wood = ['#211b24', '#37232a', '#55312b', '#75402c', '#985337', '#bc7242', '#df9550', '#f5bd72'];
const tile = ['#2e1a25', '#50222b', '#772f30', '#a14432', '#c15b34', '#e47a3f', '#fa9f51', '#ffd07b'];
const iron = ['#151926', '#292937', '#3f4353', '#656f7e', '#9ca4a1', '#e4dbbe'];
const water = ['#0c1a28', '#123244', '#195066', '#287683', '#56afb0', '#99e1cf', '#edfaca'];

// Wrap three staggered courses around the shaft. A wider course of wedge-shaped
// capstones projects over them, with a chipped bevel catching the sun.
function masonry(img, phase) {
  for (let y = 86; y < 152; y++) {
    for (let x = 40; x < 112; x++) {
      const dx = x + 0.5 - 76, dy = y + 0.5 - 104;
      const r = Math.hypot(dx, dy * 2);
      const chip = noise(x / 2, y / 2, 41) - 0.5;
      if (r < 25) {
        const depth = dy + Math.sqrt(625 - dx * dx) / 2;
        if (depth < 9) {
          img.set(x, y, stone[depth > 5 ? 0 : dx > 10 ? 2 : 1]);
        } else {
          const ripple = Math.sin(phase * 2 + Math.hypot(dx, dy * 3) * 0.7);
          const glint = Math.sin(dx / 4 + dy * 4 + phase);
          img.set(x, y, water[clamp(Math.round(1.3 + dx / 24 + ripple * 0.6 + glint * 0.7), 0, 4)]);
        }
        continue;
      }
      const face = r <= 36;
      const cap = face || (dy >= 0 && dy < Math.sqrt(36 ** 2 - dx * dx) / 2 + 7);
      if (!cap && (Math.abs(dx) > 34 || dy < 0)) continue;
      const radius = cap ? 36 : 34;
      const down = dy - Math.sqrt(radius ** 2 - dx * dx) / 2;
      if (down > 30) continue;
      const row = cap ? 0 : 1 + Math.floor((down - 7) / 8);
      const angle = face ? Math.atan2(dx, dy * 2) : Math.asin(dx / radius);
      const count = [16, 15, 17, 14][row];
      const along = (angle / turn + 0.5) * count + [0.36, 0.42, 0.85, 0.25][row] + chip * 0.065;
      const u = along - Math.floor(along);
      const v = face ? (r - 25) / 11 : cap ? down / 7 : (down - 7) / 8 - row + 1;
      const edge = Math.min(u, 1 - u) * 13;
      const corner = edge + Math.min(v, 1 - v) * 8;
      const light = hash(Math.floor(along), row, 17) - 0.5;
      let k = (face ? 6.4 : 4.3) - dx / 22 + chip * 1.6 + light * 1.6;
      if (face && dy < 0 && dx > -17) k -= 2;
      if (!face && row === 1) k -= v < 0.4 ? 2 : 0.7;
      if (!face && row === 3) k -= 1;
      if (u < 0.16 || v < 0.18) k += 1;
      if (v > 0.69 + chip * 0.2 || u > 0.82 + chip * 0.2) k -= 1.6;
      if (face && v > 0.78) k += 2;
      if (edge < 0.55 || corner < 1.6 || (!face && v > 0.88 + chip * 0.1)) k = face ? 3 : 1;
      if ((face && v < 0.1) || (!face && down > 29)) k = 0;
      img.set(x, y, stone[clamp(Math.round(k), 0, 8)]);
    }
  }
}

function post(img, x, y) {
  for (let i = -6; i <= 6; i++) {
    const foot = y - Math.floor(Math.abs(i) / 2);
    for (let j = 0; j < 86; j++) {
      let k = [0, 6, 4, 5, 5, 4, 5, 3, 3, 2, 3, 2, 0][i + 6];
      if (j < 7 || j > 62) k -= 2;
      if (j < 2) k = 0;
      const grain = noise(i, j / 9, x);
      if (k > 0) k += grain > 0.8 ? 1 : grain < 0.22 ? -1 : 0;
      if (j >= 7 && j <= 12) k = [0, 1, 1, 2, 2, 0][j - 7];
      img.set(x + i, foot - j, wood[Math.max(0, k)]);
    }
  }
  img.line(x - 5, y - 14, x, y - 12, iron[3]);
  img.rect(x - 3, y - 11, 2, 2, iron[3]).set(x - 3, y - 11, iron[5]);
}

// The near gable has a timber truss under a pair of bargeboards. Both eaves
// kick up slightly at the ends, leaving an uneven line of overlapping tiles.
function roof(img) {
  img.poly([[17, 30], [37, 8], [115, 47], [135, 50], [135, 56], [95, 76], [17, 37]], wood[0]);
  img.poly([[96, 70], [115, 46], [135, 50], [134, 54], [96, 74]], (x) => wood[x % 5 === 0 ? 1 : 2]);
  for (let i = 0; i < 6; i++) {
    img.line(17, 32 + i, 95, 71 + i, wood[[1, 4, 2, 3, 2, 0][i]]);
    img.line(95, 71 + i, 135, 50 + i, wood[[1, 4, 3, 3, 2, 0][i]]);
    img.line(112 + i, 49, 112 + i, 63, wood[[0, 4, 3, 3, 2, 1][i]]);
    img.line(94 + i, 70, 114 + i, 46, wood[[0, 6, 5, 3, 2, 1][i]]);
    img.line(115, 46 + i, 135, 50 + i, wood[[0, 5, 4, 3, 2, 1][i]]);
  }
  for (const [x, y] of [[99, 71], [114, 63], [130, 54]]) {
    img.ellipse(x, y, 2, 2, wood[0]).set(x - 1, y - 1, wood[7]);
  }
  // Project into the plane of the roof. Offset alternate rows, round the
  // tile noses and give each tile its own shade of baked clay.
  for (let y = 6; y < 84; y++) {
    for (let x = 11; x < 116; x++) {
      const v = (y - 8 - (x - 37) / 2) / 33;
      const u = x - 37 + v * 20;
      if (u < -1 || u > 78 || v < 0) continue;
      const sag = Math.sin(u / 78 * Math.PI) * 2;
      const d = v * 36 - sag;
      const row = Math.floor(d / 9);
      const a = u + (row % 2) * 5;
      const col = Math.floor(a / 10);
      const s = a - col * 10, t = d - row * 9;
      const edge = Math.abs(s - 5) / 5;
      const end = 8.8 - 1.6 * edge ** 3 - hash(col, row, 47);
      if (row > 3 || (row === 3 && t > end)) continue;
      let k = 4.2 + hash(col, row, 91) * 1.8 - s / 8;
      if (s < 1.1 || t < 2.3) k -= 1.4;
      if (t < 0.9 || t >= end || s < 0.55) k = 1.5;
      else if (t > end - 1.5 && edge < 0.88) k += 1.3;
      if (s > 1.1 && s < 3 && t > 3 && t < 6) k += 0.8;
      img.set(x, y, tile[clamp(Math.round(k), 0, 7)]);
    }
  }
  for (let i = -2; i <= 80; i++) {
    const y = 8 + Math.floor(i / 2) + Math.round(Math.sin(i / 78 * Math.PI) * 2);
    for (let j = -3; j <= 3; j++) {
      let k = [1, 6, 7, 5, 4, 3, 1][j + 3];
      if ((i + Math.floor(j / 2)) % 10 === 0) k -= 2;
      img.set(37 + i, y + j, tile[Math.max(0, k)]);
    }
  }
  for (const [x, y] of [[37, 8], [116, 47]]) {
    img.ellipse(x, y, 5, 5, wood[0]).ellipse(x, y - 1, 4, 4, tile[5]);
    img.ellipse(x + 1, y, 3, 3, tile[2]).ellipse(x + 1, y, 2, 2, tile[4]);
    img.line(x - 2, y - 3, x, y - 4, tile[7]);
  }
}

// A round section along the 2:1 axis. Trace the visible surface back to
// its position along the axle, then close the near end with a tilted disc.
function axleSection(img, start, end, radius, surface, face) {
  const height = radius * Math.sqrt(2.5);
  for (let i = Math.floor(start - radius); i <= end + radius; i++) {
    for (let j = -Math.floor(height); j <= height; j++) {
      const v = j / height;
      const u = i + radius * (Math.sqrt(0.4) * v + Math.sqrt(0.6 * (1 - v * v)));
      if (u < start) continue;
      const x = i - end, y = j + x;
      const r = Math.hypot(x, y / Math.sqrt(1.5)) / radius;
      if (u > end && r > 1) continue;
      img.set(76 + i, 76 + Math.floor(i / 2) + j, r <= 1 ? face(x, y, r) : surface(u, v));
    }
  }
}

const hemp = ['#331f22', '#603424', '#8d4c28', '#b96e32', '#df9747', '#f7be60', '#ffdd87', '#fff3bd'];
const steel = ['#11151d', '#1c252d', '#303a43', '#4d555b', '#777c7b', '#aca79a', '#e9ddbd'];

// A fixed, two-bolt bearing on the visible cheek of each post.
function bearing(img, x, y) {
  for (let i = -4; i <= 3; i++) {
    const top = y - Math.floor(i / 2);
    const half = 11 - Math.max(0, Math.abs(i) - 2);
    for (let j = -half; j <= half; j++) {
      let k = [0, 4, 3, 2, 2, 2, 1, 0][i + 4];
      if (j === -half) k = 0;
      if (j === 1 - half && i > -4 && i < 3) k = 4;
      if (j > half - 2 || (j > 0 && j < 7)) k = 0;
      img.set(x + i, top + j, steel[k]);
    }
  }
  for (const dy of [-8, 8]) {
    img.ellipse(x, y + dy, 2, 2, steel[0]).rect(x - 1, y + dy - 1, 2, 2, steel[3]);
    img.set(x - 1, y + dy - 1, steel[6]);
    img.set(x, y + dy - 1, steel[4]);
  }
}

function sleeve(img, start, end, radius) {
  axleSection(img, start, end, radius, (_u, v) => {
    const k = Math.round(2.2 - v * 1.9 + 2.4 * Math.exp(-((v + 0.48) ** 2) * 22));
    return steel[Math.abs(v) > 0.8 ? 0 : k];
  }, (x, y, r) => steel[r > 0.86 ? 0 : x + y < -2 ? 3 : 1]);
}

function spindle(img, drop) {
  const last = 5 + drop * 3; // Near edge of the winding, advancing one rope width per turn.
  const timber = (u, v) => {
    const angle = Math.asin(v) / turn + drop;
    const grain = noise(u / 8, angle * 32, 17, 32);
    let k = 2.9 - v * 2.4 + 1.9 * Math.exp(-((v + 0.54) ** 2) * 38);
    k += (grain - 0.5) * 2.8;
    if (u >= last && u < last + 3) k -= 2;
    return wood[Math.abs(v) > 0.87 ? 0 : clamp(Math.round(k), 1, 7)];
  };
  const endGrain = (x, y, r) => wood[r > 0.86 ? 0 : r < 0.62 ? 2 : x + y < 0 ? 6 : 4];

  bearing(img, 47, 62);
  sleeve(img, -29, -24, 4.6);
  sleeve(img, -24, -20, 3);
  axleSection(img, -20, last - 15, 4.3, timber, endGrain);

  // The raised turns curl over the barrel, catching light on each crest.
  for (let i = 0; i < 5; i++) {
    const start = last - 15 + i * 3;
    axleSection(img, start, start + 3, 5.6, (u, v) => {
      const crest = Math.sin((u - start) * Math.PI / 3);
      const k = 0.85 - 2.4 * v + 3.6 * crest;
      return hemp[Math.abs(v) > 0.92 ? 0 : clamp(Math.round(k), 0, 7)];
    }, (_x, y, r) => hemp[r > 0.91 ? 0 : r > 0.74 ? (y < -2 ? 4 : 2) : 1]);
  }
  axleSection(img, last, 23, 4.3, timber, endGrain);
  sleeve(img, 23, 26, 4.4);
  sleeve(img, 26, 32, 3);
}

// The near post hides the inner axle. The crank turns on the stub outside it.
function crank(img, drop) {
  bearing(img, 111, 94);
  sleeve(img, 35, 40, 4.6);
  sleeve(img, 40, 45, 2.7);
  const angle = Math.PI / 2 + drop * turn;
  const dx = Math.round(9 * Math.cos(angle));
  const dy = Math.round(11 * Math.sin(angle) - dx / 2);
  const cx = 121, cy = 98;
  const x = cx + dx, y = cy + dy;
  for (const [radius, offset, k] of [[3, 0, 0], [2, 0, 2], [1, -1, 4]]) {
    for (let i = 0; i <= 14; i++) {
      img.ellipse(cx + dx * i / 14 + offset, cy + dy * i / 14 + offset, radius, radius, steel[k]);
    }
  }
  img.line(cx - 2, cy - 2, cx, cy - 1, steel[5]);
  img.ellipse(x, y, 2, 2, steel[2]);
  img.line(x - 2, y - 1, x + 3, y + 1, steel[4]).set(x - 1, y, steel[5]);
  for (let i = 0; i < 12; i++) {
    const top = y + 2 + Math.floor(i / 2);
    img.ellipse(x + 4 + i, top, 3, 4, (_xx, yy) => wood[i < 2 ? 1 : [0, 6, 5, 4, 3, 2, 1, 0][yy - top + 4]]);
  }
  img.ellipse(x + 15, y + 7, 3, 4, wood[0]).ellipse(x + 15, y + 7, 2, 3, wood[3]);
}

function bucket(img, x, y, full, splash) {
  for (let i = -1; i <= 1; i++) {
    img.line(76 + i, 79, x + i, y - 7, (_x, j) => wood[i === 0 ? (j % 3 ? 7 : 5) : 1]);
    for (const side of [-1, 1]) {
      img.line(x + side * 9 + i, y, x + side * 5 + i, y - 7, iron[i === 0 ? 4 : 0]);
    }
  }
  img.rect(x - 5, y - 8, 11, 3, iron[0]).rect(x - 4, y - 7, 9, 1, iron[4]);
  img.rect(x - 1, y - 10, 3, 3, wood[3]).set(x, y - 9, wood[7]);
  // Draw the staves from the bottom up, hiding the immersed part below the waterline.
  for (let j = 14; j >= 0; j--) {
    const r = 10 - j / 6;
    img.ellipse(x, y + j, r, 4.6, (xx, yy) => {
      if (yy > 114) return img.get(xx, yy);
      const u = (xx - x + 0.5) / r;
      const seam = Math.abs((Math.asin(u) * 5 + 9) % 3 - 1.5) < 0.3;
      const k = Math.round(4 - u * 2.6);
      if (Math.abs(u) > 0.92 || j === 14) return wood[0];
      if (j === 3 || j === 10) return iron[clamp(k - 1, 1, 5)];
      if (j === 4 || j === 11) return iron[1];
      return wood[clamp(k - (seam ? 2 : 0), 1, 6)];
    });
  }
  img.ellipse(x, y, 10, 5, wood[0]).ellipse(x, y, 9, 4, (u, v) => wood[u < x && v >= y ? 7 : u > x + 4 ? 4 : 6]);
  img.ellipse(x, y, 8, 3.3, (u, v) => {
    const dx = u - x + 0.5;
    const depth = v - y + 0.5 + 3.3 * Math.sqrt(1 - (dx / 8) ** 2);
    if (full && depth > 1) return water[depth < 2 ? 2 : 4];
    return wood[clamp(Math.round(2.8 + dx / 6 - depth * 0.92) - (u % 4 === 0 ? 1 : 0), 0, 4)];
  });
  if (full) img.line(x - 5, y, x - 1, y, water[6]);
  if (splash > 0 && splash < 9) {
    for (const side of [-1, 1]) {
      const u = x + side * (8 + splash);
      img.line(u, 112, u + side * 3, 111, water[splash > 5 ? 3 : 5]);
    }
  }
  if (splash > 0 && splash < 6) {
    for (let i = 0; i < 12; i++) {
      const a = turn * i / 12;
      const r = 8 + splash * 2;
      const top = 114 - (8 + hash(i, 7) * 8) * Math.sin(splash * Math.PI / 6);
      img.rect(x + Math.cos(a) * r, top + Math.sin(a) * 2, 2, 2, water[i % 3 + 4]);
    }
  }
}

const descent = [0, 0.05, 0.16, 0.33, 0.56, 0.82, 1, 1, 1, 0.94, 0.8, 0.65, 0.5, 0.37, 0.25, 0.14, 0.06, 0, 0, 0];

function frame(i, draw) {
  const img = softShadow(new Img(w, h), 82, 138, 50, 21);
  const phase = turn * i / (draw ? descent.length : 12);
  const wind = Math.sin(phase);
  const drop = draw ? descent[i] : 0;
  post(img, 44, 119);
  masonry(img, phase);
  const sway = Math.round(wind * 2 * (1 - drop));
  bucket(img, 76 + sway, 96 + Math.round(drop * 14), draw && i > 6, draw ? i - 5 : 0);
  spindle(img, drop);
  post(img, 108, 151);
  crank(img, drop);
  roof(img);
  for (const [x, y, n] of [[25, 33, 20], [32, 36, 12], [41, 41, 27], [47, 44, 17], [56, 118, 13]]) ivy(img, x, y, n, wind);
  for (const m of [[20, 31, 8], [27, 34, 10], [35, 37, 12], [42, 41, 10], [50, 45, 7], [46, 114, 7], [51, 117, 10], [45, 138, 9], [52, 144, 10], [60, 148, 9], [96, 145, 8]]) moss(img, ...m);
  for (const [x, y] of [[23, 33], [30, 31], [39, 39], [47, 41], [53, 117], [52, 143], [60, 146]]) {
    img.ellipse(x, y, 5, 3, leaf[3]);
    for (let j = 0; j < 12; j++) {
      const u = x + Math.round(hash(j, x) * 10 - 5), v = y + Math.round(hash(j, y) * 6 - 3);
      img.rect(u, v, 3, 2, leaf[j % 3 + 4]).set(u, v, leaf[j % 3 + 7]);
    }
  }
  return img;
}

export const well = {
  w, h, pivot, flat: false,
  clips: {
    idle: { frames: 12, ms: 210, loop: true, draw: (i) => frame(i, false) },
    draw: { frames: descent.length, ms: 90, loop: false, draw: (i) => frame(i, true) },
  },
};
