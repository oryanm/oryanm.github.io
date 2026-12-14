import { Img, P, clamp, noise, selout, softShadow } from './draw.mjs';

const w = 60,
  h = 68;
const oak = ['#241821', '#392027', '#502929', '#6d3628', '#89452b', '#a65a33', '#c77743', '#e39959', '#fbc77e'];
const vellum = ['#32202a', '#563537', '#7d5041', '#a57250', '#c79968', '#e5b77a', '#f3d29b', '#ffe7b5', '#fff4d4', '#fffbe9'];
const ribbon = ['#451928', '#791f28', '#af2b28', '#dc3e26', '#ff7341', '#ffbd75'];
const ink = ['#4a3541', '#664746', '#8b604e', '#ae815d'];
const tone = (p, k) => p[clamp(Math.round(k), 0, p.length - 1)];
const stamp = (img, x, y, p, rows) =>
  rows.forEach((row, j) =>
    [...row].forEach((n, i) => {
      if (n !== '.') img.set(x + i, y + j, p[Number(n)]);
    }),
  );

// Back and left rims are visible between the loose leaves. The inside of
// the box stays in shade even where the end grain catches the sun.
function inside(img) {
  img.poly(
    [
      [10, 40],
      [27, 31],
      [50, 38],
      [33, 48],
    ],
    oak[0],
  );
  for (let u = 0; u <= 17; u++) {
    const y = 40 - Math.floor((u + 1) / 2);
    img.rect(10 + u, y, 1, 3, oak[4]).set(10 + u, y, oak[u % 4 ? 8 : 7]);
    img.set(10 + u, y + 2, oak[2]);
  }
  for (let u = 0; u < 23; u++) {
    const y = 31 + Math.floor(u / 3);
    img.set(27 + u, y, oak[7]);
    img.set(27 + u, y + 1, oak[5]);
    img.set(27 + u, y + 2, oak[2]);
  }
}

// Three oak boards per side. Alternate the end grain at the corner.
function joinery(img) {
  for (let x = 10; x <= 50; x++) {
    const side = x > 33,
      u = side ? x - 33 : x - 10;
    const y = side ? 48 - Math.floor((u + 1) / 2) : 40 + Math.floor((u + 1) / 3);
    const len = side ? 17 : 23;
    for (let j = 0; j < 16; j++) {
      const board = Math.floor(j / 5),
        v = j % 5;
      const end = (side ? u <= 2 : u >= 21) && (board % 2 === 0) === side;
      const cut = u === 0 || u === len;
      const grain = noise(u / 6 + board * 7, v * 1.13 + board, side ? 23 : 43);
      let k = [6.1, 5, 4.85, 4.45, 2.2][v] - (side ? 1.66 : 0) - 0.32 * board;
      k += (grain - 0.5) * 2.35;
      if (end) k += v === 1 || v === 3 ? 1.5 : 0.45;
      if (cut) k += u === 0 ? 0.6 : -1;
      if (side && u === 1) k += 0.8;
      if (v === 4 && u % 6 > 0) k -= 0.45;
      if (!side && j < 3 && x > 17 && x < 33) k -= 0.6;
      if (!side && u === 21 && board % 2 === 1) k -= 1.4;
      if (side && u === 3 && board % 2 === 0) k -= 1.15;
      if (j === 15) k = 0.9;
      img.set(x, y + j, tone(oak, k));
    }
    // Continuous raised lip, with a narrow strip of light on the inner bevel.
    img.set(x, y - 3, oak[side ? 2 : 3]);
    img.set(x, y - 2, oak[side ? 5 : 7]);
    img.set(x, y - 1, oak[side ? 4 : 6]);
    img.set(x, y, oak[side ? 2 : 3]);
  }
  for (const [x, y] of [
    [12, 42],
    [30, 47],
    [48, 42],
  ]) {
    for (const dy of [0, 10]) {
      img.set(x, y + dy, oak[x > 33 ? 0 : 1]);
      img.set(x, y + dy - 1, oak[x > 33 ? 4 : 7]);
    }
  }
  stamp(img, 16, 46, oak, ['.55543.', '5432345', '.45555.']);
  img.line(38, 54, 43, 51, oak[2]).line(38, 55, 42, 53, oak[4]);
}

const writing = ['..1221.12121', '..211.12.1121', '..2121.212.11', '..221.12'];
// The bottom of each sheet is held by the rim. Wind bends just the free end.
function page(img, x0, y0, width, lean, slope, wind, light, heat = 0) {
  const sheet = new Img(w, h);
  for (let u = 0; u < width; u++) {
    const t = u / (width - 1),
      bend = Math.sin(t * Math.PI);
    const edge = y0 + Math.round(slope * u + 1.4 * bend - wind * (1 - t) ** 2);
    for (let v = 0; v <= 46 - edge; v++) {
      const y = edge + v;
      const x = x0 + u + Math.round(lean * (1 - v / (46 - edge)));
      if (y > 42 + Math.floor((x - 10) / 3)) continue;
      const hot = u + v - heat + [0, 1, 0, -1, 0][u % 5];
      if (heat && hot < 0) continue;
      let k = light + 1.05 * bend - 0.9 * t - 0.125 * v - 1.4 * Math.max(0, (v - 10) / 8);
      if (u === 0 || v === 0) k += 1.1;
      if (u === width - 1) k -= 2.1;
      if (v === 1 && x0 === 19) k -= 1.2;
      if (t > 0.83 && v < 4) k -= (4 - v) * 0.46;
      let c = tone(vellum, k);
      const mark = writing[(v - 4) / 3]?.[u];
      if (x0 === 19 && u < 2) c = tone(vellum, 5.4 + 1.5 * u - 0.09 * v);
      if (mark && mark !== '.' && u < width - 2) c = ink[Number(mark)];
      if (heat && hot < 5) c = [P.ink, P.fire[0], P.fire[3], P.fire[5], vellum[3]][hot];
      sheet.set(x, y, c);
    }
  }
  for (let y = 14; y <= 47; y++)
    for (let x = 10; x <= 48; x++) {
      if (!img.alpha(x, y)) continue;
      if (sheet.alpha(x + 1, y + 1)) img.set(x, y, [52, 22, 28, 89]);
      else if (sheet.alpha(x - 1, y - 1)) img.set(x, y, [45, 19, 28, 144]);
      else if (sheet.alpha(x - 2, y - 2)) img.set(x, y, [46, 23, 29, 75]);
    }
  img.blit(sheet, 0, 0);
}

function scroll(img) {
  for (let j = 0; j <= 20; j++) {
    const x = 41 - Math.round(0.22 * j);
    for (let i = -4; i <= 4; i++) {
      const y = 23 + j + Math.round(0.26 * i + Math.sqrt(17 - i * i) * 0.48);
      let k = [4, 6, 8, 8, 7, 6, 5, 4, 2][i + 4] - Math.max(0, j - 8) * 0.19;
      if (j === 12) k -= 1.5;
      if (j === 0) k -= 1.8;
      let c = tone(vellum, k);
      if (j >= 9 && j <= 11) c = tone(ribbon, k * 0.65 - 1.9 + (j === 9 ? 0.8 : j === 11 ? -0.9 : 0));
      img.rect(x + i, y, 1, 2, c);
    }
  }
  stamp(img, 37, 21, vellum, ['..99876..', '.8534446.', '752784326', '762327435', '.8642236.', '..66554..']);
  stamp(img, 36, 33, ribbon, ['..343...', '.23532..', '..2112..', '..3.13..', '.23..13.', '.32..12.']);
}

function scorch(img, f) {
  const x = 14 + Math.round(f * 0.6),
    y = 23 + f;
  const height = [0, 3, 7, 11, 7, 4, 0][f];
  for (let j = 0; j < height; j++) {
    const dx = x + Math.round(Math.sin(j * 0.65 + f) * 1.6);
    const r = Math.floor((1 - j / height) * 3);
    img.rect(dx - r, y - j, 2 * r + 1, 1, P.fire[2]);
    if (r) img.rect(dx - r + 1, y - j, 2 * r - 1, 1, P.fire[4]);
    if (j < height * 0.48) img.set(dx, y - j, P.fire[6]);
  }
  for (let i = 0; i < 4; i++) {
    const age = f - i;
    if (age < 1) continue;
    const sx = x + Math.round(Math.sin(age + i * 3) * 3 + age * 0.7),
      sy = 25 - 3 * age - i;
    if (age < 3) img.rect(sx, sy, 1, 2, P.fire[5]);
    else img.ellipse(sx, sy, age * 0.52, age * 0.68, [96, 86, 84, 207 - age * 20]);
  }
}

function draw(wind, heat) {
  const img = new Img(w, h);
  inside(img);
  page(img, 26, 19, 12, 3, 0.24, -wind * 0.55, 5.55);
  page(img, 18, 23, 14, -5, 0.29, wind, 6.75, heat);
  scroll(img);
  page(img, 19, 27, 15, 3, 0.17, wind * 0.52, 8);
  joinery(img);
  selout(img, { k: 0.43 });
  if (heat) scorch(img, heat);
  return softShadow(new Img(w, h), 31, 58, 22, 8).blit(img, 0, 0);
}

export const papers = {
  w,
  h,
  pivot: [30, 58],
  clips: {
    idle: { frames: 4, ms: 260, loop: true, draw: (i) => draw([0, 1, 2, 1][i], 0) },
    singe: { frames: 6, ms: 140, loop: false, draw: (i) => draw([0, 1, 2, 1, 0, 0][i], i + 1) },
  },
};
