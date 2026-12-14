import { Img, P, clamp, noise, selout, softShadow } from './draw.mjs';

const w = 64,
  h = 60;
// Indigo calfskin, linen paper and a silk marker.
const blue = ['#181729', '#202039', '#272d50', '#304272', '#435d91', '#537aac', '#80a2c6', '#c3cfda'];
const leaf = ['#42303a', '#684947', '#936959', '#be9269', '#d8b584', '#f5d5a0', '#ffefc6'];
const silk = ['#4f1b2a', '#882131', '#ba302e', '#e54b32', '#ff8650'];
const gilt = P.bronze;
const shade = (ramp, k) => ramp[clamp(Math.round(k), 0, ramp.length - 1)];

function binding() {
  const img = new Img(w, h);
  // The foot of the book. Groups of folded sheets sit just inside both boards.
  for (let j = 0; j < 16; j++) {
    const x = 35 + j,
      y = 46 - Math.floor(j / 2);
    const bevel = j > 13;
    const rows = [2, 1, 1, 3, 5, 4, 6, 3, 5, 4, 3, 1];
    for (let z = 0; z < rows.length; z++) {
      let c = blue[rows[z]];
      if (z >= 3 && z <= 9) {
        const k = rows[z] + noise(j / 5, z, 4) * 1.1 - 0.6;
        c = shade(leaf, k - (j < 4 ? 4 - j : bevel ? 1 : 0));
      }
      if (j > 12 && (z < 2 || z > 9)) c = gilt[z % 2 ? 2 : 4];
      img.set(x, y + z, c);
    }
  }

  // Round the leather over the sewn back. Cords stand proud under the skin.
  for (let i = 0; i < 22; i++) {
    const x = 13 + i,
      y = 35 + Math.floor(i / 2);
    const band = Math.min(i, 21 - i);
    const raised = band === 3 || band === 7;
    for (let z = 0; z <= 11; z++) {
      let k = [5, 6, 5, 4, 4, 3, 3, 3, 2, 2, 1, 1][z] - i / 32;
      if (i === 4 || i === 8 || i === 15 || i === 19) k -= 1.2;
      if (raised) k += 1;
      const c = shade(band === 3 ? gilt : blue, k);
      img.set(x, y + z, c);
      if (z > 1 && z < 10) img.set(x - 1, y + z, c);
    }
  }
  for (let z = 0; z <= 11; z++) {
    img.set(34, 45 + z, blue[[5, 6, 4, 3, 2, 1, 1, 1, 1, 2, 2, 1][z]]);
  }

  // Both axes of the cover advance in pairs of pixels.
  for (let u = 0; u < 22; u++) {
    for (let v = 0; v < 16; v++) {
      const x = 13 + u + v,
        y = 35 + Math.floor((u - v) / 2);
      const edge = Math.min(u, 21 - u);
      const grain = noise(x / 4, y / 3, 31);
      let k = 4.1 - u / 16 + grain * 1.5;
      if (edge < 2 || v >= 14) k = u >= 20 ? 3 : 6;
      if (v === 2 || v === 3) k = 3;
      if (v < 2) k = 6 - u / 13;
      if (v >= 4 && Math.floor(Math.min(edge, 15 - v) / 2) === 1) k -= 1.4;
      let c = shade(blue, k);
      if (edge + 15 - v <= 4) c = gilt[u < 11 ? 6 - (v % 2) : 5 - (v % 2)];
      if (v < 2 && edge === 3) c = gilt[6];
      img.set(x, y, c);
    }
  }
  for (const x of [16, 31]) {
    const y = 35 + Math.floor((x - 13) / 2);
    img.set(x, y, gilt[6]);
    img.set(x, y + 1, gilt[5]);
    img.set(x - 1, y + 2, gilt[6]);
  }
  return img;
}
const bound = binding();

function volume(shine, drift, lift) {
  const img = bound.clone();
  // Gilt wind rose stamped into the board.
  const mark = ['.....x.....', '....xxx....', '..xxxxxxx..', 'xxxxxxxxxxx', '..xxxxxxx..', '....xxx....', '.....x.....'];
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 11; x++) {
      if (mark[y][x] !== 'x') continue;
      const k = 5.8 - x / 8 - y / 5 + (Math.abs(x - shine) < 2 ? 2 : 0);
      img.set(28 + x, 34 + y, blue[2]);
      img.set(28 + x, 33 + y, shade(gilt, k));
    }
  img.set(33, 36, blue[2]);
  img.set(32, 36, blue[4]);
  img.set(34, 36, blue[4]);
  // The ribbon folds down from between the leaves and curls away from the board.
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = 41 + Math.round((7 + drift) * t * t);
    const y = 47 + i - Math.round(t * t * (lift + 2));
    for (let d = 0; d < 4; d++) {
      if (i === 10 && (d === 1 || d === 2)) continue;
      const k = i < 2 ? 1 : i < 5 ? 3 : i < 7 ? 2 : 3;
      img.set(x + d, y - Math.floor(d / 2), shade(silk, k + (d === 0 ? 1 : d === 3 ? -1 : 0)));
    }
  }
  return selout(img, { k: 0.45 });
}

function idle(i) {
  const drift = [0, 0, 1, 1, 1, 0, -1, -1][i];
  const lift = [0, 0, 1, 2, 1, 1, 0, 0][i];
  const img = softShadow(new Img(w, h), 34, 49, 22, 9);
  return img.blit(volume(3 * i - 4, drift, lift), 0, 0);
}
function flinch(i) {
  const hop = [0, 7, 11, 8, 3, 0][i];
  const dx = [0, 2, -1, 1, -1, 0][i];
  const img = softShadow(new Img(w, h), 34, 49, 22 - hop / 3, 9 - hop / 6, 1 - hop / 22);
  img.blit(volume(-2, [0, -3, -2, 2, 3, 0][i], [0, -3, -2, 2, 4, 0][i]), dx, -hop);
  if (i > 0 && i < 5) {
    const x = 45 + dx,
      y = 16 - hop;
    img
      .rect(x, y, 4, 9, P.ink)
      .rect(x + 1, y + 1, 2, 7, silk[3])
      .set(x + 1, y + 1, silk[4]);
    img.rect(x, y + 10, 4, 4, P.ink).rect(x + 1, y + 11, 2, 2, silk[3]);
    for (const [ox, oy, r] of [
      [17, 21, 2],
      [8, 28, 1.6],
      [10, 35, 1.25],
    ]) {
      const x = ox - i,
        y = oy - hop + (i - 2) ** 2;
      img.ellipse(x, y, r, r, P.water[3]);
      img.set(x - 1, y - 1, P.foam);
      img.set(x, y, P.foamSoft);
    }
  }
  return img;
}

export const book = {
  w,
  h,
  pivot: [32, 48],
  clips: {
    idle: { frames: 8, ms: 180, loop: true, draw: idle },
    flinch: { frames: 6, ms: 110, loop: false, draw: flinch },
  },
};
