import { Img, clamp, P, selout, softShadow } from './draw.mjs';

const w = 120,
  h = 88,
  pivot = [60, 62];
const cherry = ['#291923', '#451d29', '#622130', '#85292e', '#a83831', '#c44e39', '#e47750', '#ffaf71', '#ffdc98'];
const cloth = ['#32212a', '#50322c', '#75503c', '#996b45', '#bb915e', '#d4b27a', '#e6ca94', '#fae2af'];
const glass = ['#101722', '#1a2a31', '#264447', '#42706b', '#78ad98'];
const brass = P.bronze;
const chrome = ['#191822', '#363443', '#596073', '#8a9599', '#c9cfc2', '#ffefd3'];
const ink = P.ink;
const tone = (palette, k) => palette[clamp(Math.round(k), 0, palette.length - 1)];
const slope = (u) => Math.floor(u / 5);
const face = (u, v) => [39 + u, 37 + slope(u) + v];

function casework() {
  const img = new Img(w, h);
  for (const [x, y] of [
    [42, 61],
    [68, 66],
    [76, 61],
  ]) {
    img
      .rect(x, y - 3, 4, 4, ink)
      .rect(x, y - 2, 3, 2, P.leather[1])
      .set(x, y - 2, brass[2]);
  }
  // Rounded shell, with a fine parting line around the back cover.
  for (let d = 7; d >= 0; d--) {
    for (let u = 0; u < 36; u++) {
      const side = Math.min(u, 35 - u);
      for (let v = 0; v < 23; v++) {
        const end = Math.min(v, 22 - v);
        if (side + end < 2 || (side === 0 && end === 2)) continue;
        const [x, y] = face(u, v);
        let k;
        if (d > 0) {
          k = 6 - u / 30 + (d === 1 ? 0.7 : 0);
          if (u >= 33) k -= (u - 32) * 1.1 + v / 22;
          if (d === 6) k -= 1.5;
          if (d === 7) k += 0.4;
          if (v >= 20) k -= 0.8;
        } else {
          k = 5.3 - v / 15 - u / 30;
          if (v === 0 || u === 0) k += 1.5;
          if (u === 35 || v === 22) k -= 1.6;
          if (u === 34 || v === 21) k -= 0.6;
          if (v === 0 && u < 10) k += 0.9;
        }
        let c = tone(cherry, k);
        if (u === 35 && d >= 2 && d <= 5) {
          // Side louvers, lit along the bottom return.
          if (v >= 6 && v <= 15) {
            if (v % 3 === 0) c = ink;
            if (v % 3 === 1) c = cherry[3];
          }
          if (d === 4 && v === 18) c = brass[2];
        }
        img.set(x + d, y - d, c);
      }
    }
  }
  // The leather strap seats in a pair of brass brackets.
  for (let i = 0; i <= 22; i++) {
    const x = 49 + i,
      y = 34 + slope(i + 2),
      edge = Math.min(i, 22 - i);
    const rise = [10, 12, 13][edge] ?? 14;
    img.rect(x + 2, y, 1, 2, cherry[3]);
    if (edge < 2) img.rect(x, y - rise, 1, rise, i === 0 || i === 21 ? brass[4] : brass[1]);
    img.rect(x, y - rise, 1, 4, P.leather[0]).set(x, y - rise + 1, P.leather[3]);
    img.set(x, y - rise, i < 9 ? cloth[5] : cloth[3]);
    if (edge === 2) img.set(x, y - rise + 3, brass[2]);
  }
  for (const [x, y] of [
    [49, 34],
    [71, 38],
  ]) {
    img.rect(x - 1, y, 4, 2, cherry[1]).rect(x - 1, y - 1, 4, 2, brass[2]);
    img.line(x - 1, y - 1, x + 1, y - 1, brass[4]).set(x - 1, y, brass[6]);
  }
  // The weave is darker where the hollow space behind the cloth begins.
  for (let u = 2; u <= 33; u++) {
    for (let v = 2; v <= 20; v++) {
      const l = Math.min(u - 2, 33 - u),
        t = Math.min(v - 2, 20 - v);
      if (l + t === 0) continue;
      let c = v === 20 || u === 33 ? brass[3] : P.leather[0];
      if (l > 0 && t > 0) {
        if (v <= 7) c = glass[1];
        else if (v === 8) c = brass[u < 16 ? 5 : 4];
        else if (u < 23) {
          const radius = Math.hypot((u - 12) * 0.77, v - 14.5);
          const shadow = (radius < 5.3 ? 1.65 : 0) + (v === 9 || u === 3 ? 1.7 : 0);
          const weave = (u + v + slope(u)) % 2 ? 0.65 : -0.55;
          c = tone(cloth, 6.5 - u / 20 - (v - 9) / 11 + weave - shadow);
        } else if (u === 23) c = brass[3];
        else c = tone(cherry, 3.8 - (v - 9) / 8 - (v === 9 ? 1 : 0));
      }
      img.set(...face(u, v), c);
    }
  }
  return img;
}

function aerial(img) {
  img.ellipse(76, 37, 3, 2, ink).ellipse(76, 36, 2.5, 1.6, brass[3]);
  img.ellipse(76, 35, 2, 2, chrome[1]).set(75, 34, chrome[4]);
  for (let j = 0; j <= 21; j++) {
    const x = 76 + Math.round(j * 0.57),
      y = 35 - j;
    if (j <= 11) img.set(x + 1, y, chrome[2]);
    img.set(x, y, chrome[j > 11 ? 4 : 5]);
    if (j === 2 || j === 11) img.rect(x - 1, y, 3, 1, chrome[2]).set(x - 1, y, brass[5]);
  }
  img.rect(87, 12, 3, 3, chrome[1]).rect(87, 12, 2, 2, chrome[3]).set(87, 12, chrome[5]);
}

function controls(img, needle, light) {
  const p = (u, v, c) => img.set(...face(u, v), c);
  for (let u = 3; u <= 27; u++) {
    p(u, 3, glass[0]);
    p(u, 4, glass[u === 7 || u === 8 || u === 18 ? 3 : 2]);
    p(u, 5, u > 4 && u < 27 && u % 4 === 0 ? brass[5] : glass[2]);
    if (u > 4 && u < 27 && u % 2 === 0) p(u, 6, brass[u % 4 === 0 ? 5 : 4]);
    if (u === needle) for (let v = 3; v <= 7; v++) p(u, v, v === 3 ? P.fire[4] : '#ff5831');
  }
  const [lx, ly] = face(30, 5);
  img.ellipse(lx + 0.5, ly + 0.5, 2, 2, glass[0]);
  img.set(lx, ly + 1, brass[3]);
  img.set(lx, ly, ['#752622', '#e3501d', '#ff8b26', '#fff2a2'][light]);
  if (light >= 2) img.set(lx - 1, ly, '#ff7728');
  img.set(lx, ly - 1, brass[4]);
  // One ivory tuning knob on a dark brass spindle.
  const [x, y] = face(28, 14);
  img.ellipse(x + 1, y + 1, 4.5, 4.7, cherry[0]);
  img.ellipse(x + 1, y, 4, 4, (a, b) => tone(brass, 2.2 - (a - x) / 3 - (b - y) / 2));
  img.ellipse(x - 0.5, y + 0.5, 3.4, 3.5, (a, b) => tone(cloth, 5.5 - (a - x + b - y) * 0.53));
  const dx = Math.round((needle - 15) / 3);
  img.set(x - 1 + dx, y - 2, ink);
  img.set(x - 1 + Math.sign(dx), y - 1, brass[2]);
}
const base = casework();
aerial(base);
const body = (needle, light) => {
  const img = base.clone();
  controls(img, needle, light);
  return selout(img, { k: 0.44 });
};
function idle(i) {
  return softShadow(new Img(w, h), 62, 63, 24, 8).blit(body(14, [3, 2, 1, 2][i]), 0, 0);
}

// The lower edge disappears in the water as the set splutters.
function fizz(i) {
  const img = new Img(w, h);
  const dx = [0, 1, -1, 1, 0, 0][i],
    dy = [0, 2, 4, 3, 2, 1][i];
  const set = body([14, 17, 9, 20, 16, 14][i], [3, 0, 3, 0, 2, 0][i]);
  const blue = ['#22435a', '#40829b', '#65bec6', '#ade9dc', '#f6fff0'];
  for (let x = 35; x < 96; x++) {
    const line = 62 + Math.round(Math.sin(x * 0.5 + i));
    for (let y = 0; y < line; y++) {
      const c = set.get(x - dx, y - dy);
      if (c) img.set(x, y, c);
    }
    if (set.alpha(x - dx, line - dy)) {
      img.set(x, line, blue[4]);
      img.set(x, line + 1, blue[2]);
      if ((x + i) % 6 < 4) img.set(x, line + 2, blue[0]);
    }
  }
  for (let j = 0; j < 12; j++) {
    const t = (i - (j % 3) + 1) / 5;
    if (t <= 0 || t >= 1) continue;
    const x = 60 + (j % 2 ? -1 : 1) * (15 + (j + 4) * t);
    const y = 63 - 4 * t * (1 - t) * (7 + ((j * 5) % 13));
    img.rect(x, y, 2, j < 6 ? 3 : 2, blue[1]).set(x, y + 1, blue[2]);
    img.set(x, y, blue[4]);
  }
  // A short discharge breaks across the aerial. Two smaller pin sparks
  // spit out of the tuning dial and fade as the pilot goes out.
  if (i === 0 || i === 2) {
    const x = 88 + dx,
      y = 13 + dy;
    const s = i === 0 ? -1 : 1;
    for (const [ox, oy] of [
      [2, -3],
      [3, -4],
      [4, -5],
      [5, -5],
      [5, -6],
      [5, -7],
      [6, -8],
      [7, -9],
    ]) {
      img.set(x + ox * s, y + oy + 1, blue[2]);
      img.set(x + ox * s, y + oy, brass[6]);
    }
  }
  for (const [x, y, birth] of [
    [69, 48, 0],
    [67, 47, 2],
    [72, 47, 1],
    [70, 46, 3],
  ]) {
    const age = i - birth;
    if (age < 0 || age > 2) continue;
    const a = x + age * (x % 2 ? 3 : -2),
      b = y - age * 5;
    if (age === 1) img.line(a - 1, b, a + 1, b, blue[3]).line(a, b - 1, a, b + 1, blue[3]);
    img.set(a, b, brass[6]);
  }
  return img;
}

// Keep the original contact on the stones. Warm reflected light grazes
// the far corner and the ivory cap as the station comes into focus.
function tune(i) {
  const img = softShadow(new Img(w, h), 28, 53, 22, 8);
  const set = body([10, 12, 15, 17, 15, 12][i], [3, 2, 3, 2, 2, 3][i]);
  for (let y = 33; y < 60; y++) {
    if (set.alpha(81, y) && set.alpha(80, y)) set.set(81, y, cherry[y < 40 || (y + i) % 7 === 0 ? 6 : 5]);
    if (set.alpha(80, y)) set.set(80, y, cherry[3]);
  }
  img.blit(set, -34, -10);
  for (const age of [i, (i + 3) % 6]) {
    const x = [4, 5, 7, 9, 11, 12][age],
      y = [15, 13, 10, 7, 5, 2][age];
    const c = brass[age === 5 ? 3 : 5];
    img.ellipse(x, y + 6, 2.3, 1.8, brass[0]).line(x + 1, y + 6, x + 1, y, brass[0]);
    img.line(x + 1, y, x + 5, y + 2, brass[0]).line(x + 2, y, x + 2, y + 6, brass[0]);
    img.ellipse(x - 0.3, y + 5.5, 1.6, 1.1, c);
    img.line(x + 1, y + 5, x + 1, y - 1, c).line(x + 1, y - 1, x + 4, y + 1, c);
    img.set(x - 1, y + 5, brass[6]);
  }
  return img;
}
export const radio = {
  w,
  h,
  pivot,
  clips: {
    idle: { frames: 4, ms: 300, loop: true, draw: idle },
    fizz: { frames: 6, ms: 90, loop: false, draw: fizz },
    tune: { frames: 6, ms: 180, loop: true, draw: tune },
  },
};
