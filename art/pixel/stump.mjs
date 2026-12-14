import { Img, clamp, noise, selout, softShadow } from './draw.mjs';
import { bark, leaf, limb, moss, ridge } from './branches.mjs';

const w = 76, h = 84;
const pivot = [38, 66];
const cut = ['#60372a', '#985734', '#bb7640', '#d99550', '#efb96d', '#ffdc94', '#fff0bc'];

// The trunk flares into buttresses. The cut dips towards the left, with a
// decayed centre and radial checks running into the furrows in the bark.
function timber() {
  const img = new Img(w, h);
  img.poly([[22, 42], [55, 42], [54, 54], [58, 66], [46, 72], [35, 74], [18, 67], [22, 55]], (x, y) => {
    const u = (x - 38) / (1 + Math.max(0, y - 54) * 0.026);
    const grain = noise(u / 2 + Math.sin(y / 4) * 0.38, y / 9, 57);
    return bark[clamp(Math.round(4 - u / 9 - (y - 45) / 12 + (grain - 0.5) * 5), 0, 6)];
  });
  for (const path of [
    [[24, 48, 3], [21, 58, 4], [16, 62, 3], [10, 63, 0.6]],
    [[51, 46, 4], [55, 60, 5], [61, 64, 3], [67, 65, 0.6]],
    [[29, 49, 5], [27, 61, 6], [21, 67, 4], [11, 71, 0.7]],
    [[46, 48, 5], [47, 60, 6], [52, 69, 5], [60, 73, 1]],
    [[37, 51, 4], [36, 66, 6], [31, 73, 4], [25, 77, 0.7]],
  ]) limb(img, path, path[0][0] < 40 ? 0.6 : -0.5);
  for (const line of [
    [[14, 69], [23, 65], [27, 57], [26, 45]],
    [[32, 51], [32, 56], [29, 62]],
    [[29, 74], [36, 67], [37, 58], [35, 49]],
    [[43, 50], [44, 60], [49, 69], [55, 71]],
    [[49, 46], [48, 51], [51, 60]],
  ]) ridge(img, line, line[0][0] > 40 ? 4 : 6);
  for (let y = 31; y <= 53; y++) {
    for (let x = 20; x <= 56; x++) {
      const u = x - 38, v = (y - 42) * 2 + u * 0.17;
      const a = Math.atan2(v, u);
      const r = Math.hypot(u, v) + 0.72 * Math.sin(5 * a) + 0.48 * Math.cos(9 * a);
      if (r > 17.4) continue;
      const sun = (v - u) / 18;
      const rings = 1.15 * Math.cos(r * 2.1 + 0.4 * Math.sin(a * 3));
      let c = cut[clamp(Math.round(3.4 + sun + rings), 1, 6)];
      if (r > 15.3) c = bark[clamp(Math.round(2.8 - u / 10 - r + 16), 0, 5)];
      if (r < 9) c = v < -3 ? bark[Math.round(2 + u / 6)] : '#17131e';
      img.set(x, y, c);
    }
  }
  for (const [x, y, u, v] of [[26, 38, 30, 40], [45, 34, 43, 37], [35, 51, 36, 47], [52, 46, 46, 44]]) {
    img.line(x - 1, y, u - 1, v, cut[5]);
    img.line(x, y, u, v, bark[1]);
  }
  for (const m of [[19, 45, 8], [24, 47, 6], [18, 64, 6], [45, 67, 6]]) moss(img, ...m);

  // Overlapping shelves of bracket fungus with a pale growing edge.
  for (const [x, y, r] of [[55, 47, 5], [51, 52, 6], [55, 57, 4], [22, 57, 3]]) {
    img.ellipse(x, y + 2, r, 2.3, bark[0]);
    img.ellipse(x, y + 1, r, 2.3, (u) => u < x ? '#ffdc91' : '#d78349');
    img.ellipse(x, y, r, 2, (u, v) => v < y && u < x + 1 ? '#ff9941' : '#bc4821');
    img.rect(x - 2, y - 2, 2, 1, '#ffda78');
  }
  return img;
}

const wood = timber();
function trunk(f, idle) {
  const img = wood.clone();
  const dx = idle && f >= 6 && f <= 10 ? 1 : 0;
  img.line(24, 41, 22, 34, leaf[2]).line(22, 34, 24 + dx, 28, leaf[3]);
  img.line(21, 34, 24 + dx, 27, leaf[8]);
  for (const [x, y, dir] of [[22, 34, -1], [23, 32, 1], [24, 28, -1]]) {
    const u = x + dx;
    img.poly([[u, y], [u, y - 4], [u + 3 * dir, y - 6], [u + 8 * dir, y - 6], [u + 5 * dir, y - 1]], leaf[6]);
    img.line(u, y - 1, u + 6 * dir, y - 5, leaf[9]);
    img.line(u, y - 2, u + 3 * dir, y - 5, leaf[8]);
    img.line(u + 3 * dir, y - 6, u + 6 * dir, y - 6, leaf[10]);
  }
  // A pair of eyes blinks, then glances out from the hollow.
  if (idle && f !== 9) {
    for (const x of [34, 39]) {
      const u = x + (f >= 10 && f <= 14 ? 2 : 0);
      img.rect(u, 42, 2, 2, '#e0772b').rect(u, 42, 2, 1, '#ffdf73');
    }
  }
  return selout(img);
}

function grounded(f, hot = false) {
  const img = softShadow(new Img(w, h), 42, 67, 31, 11);
  softShadow(img, 37, 67, 23, 9, 1.3);
  return img.blit(trunk(f, !hot), 0, 0);
}

function smoulder(f) {
  const img = grounded(f, true);
  const t = f / 20;
  const heat = Math.sin(Math.PI * t ** 0.7);
  img.ellipse(38, 42, 8, 4, [255, 66, 10, Math.round(heat * 167)]);
  for (let j = 0; j < 3; j++) {
    const x = 33 + 5 * j;
    const rise = Math.round(heat * (3 + 6 * Math.sin(j + 0.6 * f) ** 2));
    for (let y = 0; y < rise; y++) {
      const u = y / rise;
      const r = Math.round(2 * (1 - u));
      const mid = x + Math.round(u * 2 * Math.sin(f * 0.8 + j + u * 4));
      img.rect(mid - r, 44 - y, r * 2 + 1, 1, u < 0.7 ? '#ff9026' : '#ff571b');
      if (r) img.set(mid, 44 - y, '#ffec93');
    }
  }
  // Each wisp drifts right and breaks up as the coals go dark.
  for (let j = 0; j < 16; j++) {
    const age = (f - j * 0.75) / 9;
    if (age < 0 || age >= 1) continue;
    const x = 38 + 9 * age + Math.sin(j * 0.83) * (2 + age * 4);
    const r = 1 + age * 5;
    img.ellipse(x, 41 - 33 * age, r, r * 0.9, [217, 204, 190, Math.round(114 * (1 - age))]);
    if (j % 3 === 0) img.set(x - r * 1.6, 40 - 36 * age, age < 0.5 ? '#ffdf72' : '#ff7727');
  }
  return img;
}

function afloat(f) {
  const t = f / 20;
  const img = new Img(w, h);
  const bob = Math.round(3 + 4 * Math.sin(t * 4 * Math.PI) * (1 - t));
  const body = trunk(f, true);
  // Clip the moving roots to the near edge of a fixed waterline.
  for (let x = 10; x <= 66; x++) {
    const base = 64 + Math.round(7 * Math.sqrt(Math.max(0, 1 - ((x - 38) / 27) ** 2)));
    for (let y = 18; y < base; y++) {
      const c = body.get(x, y - bob);
      if (c) img.set(x, y, c);
    }
    if (body.alpha(x, base - bob)) img.rect(x, base, 1, 2, '#16536a');
  }
  for (const phase of [0, 0.5]) {
    const age = (t * 2 + phase) % 1;
    const r = 21 + 15 * age;
    for (let j = 0; j <= 110; j++) {
      const a = j * Math.PI / 110;
      if (Math.sin(a * 8 + age * 4) < age - 0.85) continue;
      const x = Math.round(38 + r * Math.cos(a)), y = Math.round(64 + r * 0.4 * Math.sin(a));
      if (!img.alpha(x, y)) img.set(x, y, age < 0.45 ? '#b1e7cc' : '#54b7b1');
    }
  }
  return img;
}

export const stump = {
  w, h, pivot,
  clips: {
    idle: { frames: 18, ms: 170, loop: true, draw: grounded },
    smoulder: { frames: 20, ms: 80, loop: false, draw: smoulder },
    float: { frames: 20, ms: 80, loop: false, draw: afloat },
  },
};
