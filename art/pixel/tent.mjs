import { Img, noise, softShadow, selout, tone, clamp } from './draw.mjs';

const w = 200,
  h = 144,
  pivot = [100, 94];
const cloth = ['#251f30', '#403040', '#624753', '#876055', '#a9795b', '#c49568', '#d9ac75', '#e8c487', '#f5d89c', '#ffe9b6', '#fff5d1'];
const storm = ['#161521', '#202032', '#2b3043', '#374358', '#475b70', '#63798a', '#8c9c9e', '#b4bbb0'];
const oak = ['#211824', '#40202a', '#603127', '#834332', '#a85a34', '#cb793a', '#e9a856', '#ffdc8b'];
const cord = ['#291b23', '#593027', '#8f5034', '#b67b4a', '#e7b36a', '#ffda8f', '#ffeaba'];
const brick = ['#261524', '#411e2f', '#622734', '#8c3231', '#b74332', '#dc5836', '#f6844a', '#ffb96e'];
const sin = (t) => Math.sin(Math.PI * t);
const bell = (x, s) => Math.exp(-((x / s) ** 2));
const fold = (x, s) => bell(x + s, s) - 1.35 * bell(x, s);

// The shadow follows the skirt on the ground, with a shorter, denser band at the hem.
function shadow(img) {
  for (let x = 8; x < 199; x++)
    for (let y = 49; y < 144; y++) {
      const d = Math.max(Math.abs(x - 103 + 2 * (y - 96)) - 78, Math.abs(x - 103 - 2 * (y - 96)) - 97);
      if (d < 7) img.set(x, y, [13, 16, 30, clamp(Math.round(141 - 21 * d), 0, 158)]);
    }
}

// Three pinned scallops on the fly, over a darker, waterproof skirt.
function wall(img) {
  for (let i = 0; i <= 96; i++) {
    const x = 90 + i,
      y = 137 - Math.ceil(i / 2);
    for (let j = 0; j < 17; j++) {
      const a = sin((i + j * 0.16) / 12),
        b = sin((i - j * 0.32) / 6);
      const seam = i % 32;
      const light = 0.49 - 0.3 * bell(j - 9, 3) + 0.09 * a + 0.09 * b - 0.13 * bell(i, 3) - (seam === 0 ? 0.19 : seam === 1 ? -0.09 : 0);
      img.set(x, y - j, tone(storm, j === 0 ? 0.08 : j === 2 ? light + 0.14 : j === 1 ? light - 0.2 : light, x, y - j, 0.2));
    }
  }
}

// Unroll each pixel into the fly. Both the ridge and eave sag between
// ties. Wind bows the middle of each span while the corners stay pinned.
function fly(img, gust, phase) {
  const lift = (u, v) => {
    const arch = sin(u),
      span = Math.abs(sin(3 * u));
    return 4.3 * arch * (1 - v) + 3 * span ** 1.4 * v + 2 * sin(v) - gust * arch * (1 - v) * (3 + 6 * sin(v) * Math.cos(5 * u - phase));
  };
  for (let y = 9; y < 135; y++)
    for (let x = 50; x < 190; x++) {
      let v = (y - 58 + (x - 52) * 0.5) / 86,
        u = (x - 52 - 38 * v) / 96;
      for (let k = 0; k < 4; k++) {
        v = (y - 58 + (x - 52) * 0.5 - lift(clamp(u, 0, 1), clamp(v, 0, 1))) / 86;
        u = (x - 52 - 38 * v) / 96;
      }
      if (u < -0.012 || u > 1.008 || v < -0.008 || v > 1.01) continue;
      const a = u * 96,
        d = v * 74,
        b = 74 - d;
      const ripple = sin(v) * gust * Math.cos(5 * u - phase);
      let t = 0.75 - 0.24 * v - 0.1 * u + 0.045 * sin(u * 4 + v * 0.5) + 0.05 * sin(v * 2.6 + 0.38 * u) + 0.12 * ripple;
      // Fans pulled out of both ends of the ridge.
      for (const p of [a, 96 - a]) {
        t += 0.21 * fold(d - p * 0.54 + 1.6 * sin(p / 32), 1.7 + p * 0.075) * bell(p, 46);
        t += 0.18 * fold(d - p * 1.52, 2.1 + p * 0.14) * bell(p, 24);
        t += 0.13 * fold(d - p * 0.19, 1 + p * 0.052) * bell(p, 35);
      }
      // Folds open out as they climb away from a pegged eyelet.
      for (const eye of [0, 32, 64, 96]) {
        const p = a - eye + 2.8 * ripple;
        t += 0.175 * fold(b - Math.abs(p) * 1.24, 1.35 + b * 0.085) * bell(b, 23);
        t += 0.105 * fold(b - Math.abs(p) * 0.38, 1.1 + b * 0.045) * bell(p, 14);
        t += 0.21 * fold(p + (eye > 48 ? 1 : -1) * b * 0.2, 1.2 + b * 0.11) * bell(b, 40);
      }
      t += 0.086 * (noise(a / 6, d / 9, 36) - 0.5) + 0.055 * (noise(a / 2, d / 3, 7) - 0.5);
      // Two lapped seams and a heavier doubled facing at each end.
      const seam = a - 32 * Math.round(a / 32);
      if (seam >= -2 && seam < 1.5) t += seam < -0.9 ? 0.09 : seam < 0.42 ? -0.16 : 0.02;
      if (seam > 1.4 && seam < 2.45 && d % 4 < 1.75) t -= 0.11;
      const edge = Math.min(a, 96 - a);
      if (edge < 5) t += edge < 1 ? -0.19 : edge < 2 ? 0.1 : edge < 3 ? 0 : edge < 4 ? -0.16 : 0.06;
      if (b < 4) t += b < 0.7 ? -0.33 : b < 2 ? -0.12 : b < 3 ? 0.15 : -0.12;
      if (d < 5) t += d < 1.3 ? 0.24 : d < 2.7 ? 0.08 : d < 4 ? -0.2 : -0.06;
      img.set(x, y, tone(cloth, t, x, y, 0.25));
    }
}

// A rolled blanket lies against the inner wall, in reflected amber light.
function bedding(img) {
  for (let y = 60; y <= 136; y++)
    for (let x = 24; x <= 78; x++) {
      const a = x - 52,
        z = 118 + 0.5 * a - y,
        depth = 11 + a * 0.22 - z;
      const light = bell(x - 70, 18) * bell(y - 92, 18);
      let value = 0.036 + 0.3 * light + 0.055 * bell(x - 40, 7) + 0.03 * sin((x + y * 0.4) / 5);
      let dye = cloth;
      if (depth >= 0) {
        value = 0.22 + 0.2 * light + 0.045 * sin((x + 2 * y) / 6) + 0.03 * sin((x - 2 * y) / 9);
        if (z < 3.5) value = z >= 2.5 ? 0.44 : z >= 1.5 ? 0.23 : 0.1;
      }
      // A low pallet running back from the threshold.
      const across = (a - z) * 0.5,
        along = (a + z) * 0.5;
      if (Math.abs(across) < 10 && along > 1) {
        const side = Math.abs(across) > 8.5;
        value = 0.25 + 0.2 * light + 0.13 * bell(along - 3, 2) - 0.1 * Number(side) + 0.06 * sin(across / 3);
        if (along > 7) {
          dye = brick;
          value =
            0.25 +
            0.32 * light -
            0.13 * Number(side) +
            0.1 * fold(along - 10 + 0.5 * sin(across / 9), 1.2) +
            0.12 * fold(across + 6, 2) +
            0.06 * fold(across - 3, 2);
          if (along <= 8) value -= 0.15;
          if (along > 10 && along <= 11) value += 0.14;
        }
      }
      img.set(x, y, tone(dye, value, x, y, 0.14));
    }
}

function entrance(img, breeze) {
  const interior = new Img(w, h);
  bedding(interior);
  // The gable in local coordinates. The threshold centre is the sleep pose's [40,96].
  for (let x = 14; x <= 90; x++) {
    const s = x < 52 ? -1 : 1,
      dx = Math.abs(x - 52),
      floor = 118 + Math.floor((x - 52) / 2);
    for (let z = 0; z <= 60 - (dx * 48) / 38 + 1; z++) {
      const y = floor - z;
      // The cut edges gather to leather ties, then fall loose again below.
      const fall = clamp((16 - z) / 16, 0, 1),
        top = clamp((z - 16) / 36, 0, 1);
      const cut = 15 * (1 - top ** 1.32) - 2 * fall ** 0.7 + s * breeze * (fall ** 1.55 + 0.3 * sin(top));
      if (dx < cut) {
        img.set(x, y, interior.get(x, y));
        if (dx > cut - 3) img.set(x, y, [19, 15, 26, 100]);
        continue;
      }
      const dist = dx - cut,
        edge = 60 - (48 * dx) / 38 - z;
      const roll = 2.6 + top * 2 + fall * 1.65;
      const pole = 60 - (dx * 60) / 38 - z;
      let value = 0.7 - 0.085 * s - 0.1 * fall - 0.29 * bell(edge - 1, 3) - 0.21 * bell(z, 3);
      value += 0.19 * fold(edge - 5, 2) - 0.16 * bell(pole - 3, 2.6);
      value += 0.25 * fold(dist - roll * 1.4, roll * 0.5) + 0.19 * fold(dist - roll * 2.6, roll * 0.68);
      value += 0.16 * fold(dist * 0.43 - Math.abs(z - 16), 1.4 + dist * 0.14);
      value += 0.06 * (noise(x / 3, y / 5, 18) - 0.5);
      if (dist < roll) {
        value = dist < 0.78 ? 0.19 : dist < 1.75 ? 0.49 : 0.95 - 0.07 * s - 0.16 * fall;
      }
      if (z < 2) value -= 0.2;
      value -= 0.23 * bell(x - (52 - 0.52 * (y - 58)), 1.2);
      img.set(x, y, tone(cloth, value, x, y, 0.23));
    }
  }
}

function stamp(img, x, y, ramp, rows) {
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c !== '.') img.set(x + i, y + j, ramp[+c]);
    }),
  );
}

function frame(img, x, y, back) {
  for (const s of [1, -1]) {
    const bottom = back ? 0 : 38,
      tip = back && s === 1 ? 3 : 5;
    const to = bottom * s,
      dy = bottom * (60 / 38 + s * 0.5);
    for (let i = -2; i <= 2; i++) {
      img.line(x - tip * s + i, y - tip * (1.58 + 0.5 * s), x + to + i, y + dy, (_, j) => {
        const k = [0, 6, 4, 2, 0][i + 2];
        return oak[clamp(k - (j < y + 6 || back ? 1 : 0) + (noise(i, j / 6, 72) > 0.66 ? 1 : 0), 0, 7)];
      });
    }
    stamp(img, x - s * tip - 2, Math.round(y - tip * (1.58 + 0.5 * s)) - 1, oak, ['.070.', '07640', '.340.']);
  }
  stamp(img, x - 4, y - 4, cord, ['.00...00.', '165100420', '03655431.', '103213410', '155665420', '014332110', '.0200010.']);
}

function peg(img, x, y) {
  softShadow(img, x + 1, y + 1, 6, 2, 0.85);
  stamp(img, x - 2, y - 8, oak, ['.0770', '07650', '04220', '06410', '05310', '05210', '0410.', '0310.', '0100.']);
}
function rope(img, x0, y0, x1, y1) {
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  img.line(x0 + Number(steep), y0 + Number(!steep), x1 + Number(steep), y1 + Number(!steep), cord[0]);
  img.line(x0, y0, x1, y1, (x, y) => cord[(x + y) % 5 === 1 ? 4 : 5]);
  stamp(img, x1 - 2, y1 - 1, cord, ['.6410', '05320', '.0120']);
}

function draw(gust, phase, breeze) {
  const out = new Img(w, h),
    body = new Img(w, h);
  shadow(out);
  peg(out, 183, 53);
  rope(out, 148, 10, 183, 49);
  frame(body, 148, 10, true);
  wall(body);
  fly(body, gust, phase);
  entrance(body, breeze);
  for (const [x, y] of [
    [34, 93],
    [70, 111],
  ]) {
    stamp(body, x - 4, y - 2, brick, ['..010101.', '046554342', '133213221', '.0110110.']);
    stamp(body, x - 1, y - 2, cord, ['652', '414', '431']);
  }
  frame(body, 52, 58, false);
  out.blit(selout(body, { k: 0.63 }), 0, 0);
  peg(out, 10, 130);
  rope(out, 51, 57, 10, 126);
  stamp(out, 15, 110, oak, ['...04.', '..0650', '.05410', '04310.', '0220..', '.00...']);
  for (let i = 0; i <= 96; i += 32) {
    const x = 90 + i,
      y = 125 - i / 2;
    stamp(out, x - 3, y - 5, brick, ['..01...', '.1431..', '.15431.', '0345321', '1233210', '.01010.']);
    stamp(out, x - 1, y - 3, cord, ['650', '303', '032']);
    const end = x + (i === 96 ? 7 : 11);
    peg(out, end, y + 15);
    rope(out, x + 1, y - 1, end, y + 11);
  }
  return out;
}

const clip = (poses, ms, loop) => ({ frames: poses.length, ms, loop, draw: (i) => draw(...poses[i]) });
export const tent = {
  w,
  h,
  pivot,
  flat: false,
  clips: {
    idle: clip(
      [
        [0, 0, 0],
        [0, 0, 1.4],
        [0, 0, 0.55],
        [0, 0, -1.1],
      ],
      420,
      true,
    ),
    sway: clip(
      [
        [0, 0, 0],
        [0.65, 0.3, -3],
        [1, 2, -4],
        [0.75, 3.7, 2],
        [-0.35, 4.8, 1],
        [0, 0, 0],
      ],
      110,
      false,
    ),
  },
};
