import { Img, clamp, hash, noise, softShadow } from './draw.mjs';

const w = 96, h = 136;
const pivot = [48, 112];
const [cx, cy] = pivot;
const turn = 2 * Math.PI;
const granite = ['#1c1a24', '#292734', '#3a3c4a', '#535562', '#716e72', '#8f8982', '#b0a798', '#d9cbb1', '#f9e4c1'];
const lit = ['#361d25', '#5a2c2a', '#87402e', '#b35a31', '#e17d38', '#ffab4b', '#ffcf71', '#ffe8a3'];
const coal = ['#1d1520', '#331721', '#5c1a21', '#9c251c', '#dd3717', '#fd651b', '#ffaa29', '#ffdf65'];
const bark = ['#20191b', '#302529', '#514044', '#796057'];
const flame = ['#ac251c', '#db3015', '#f7460b', '#ff6b0e', '#ff9212', '#ffbb1e', '#ffda3d', '#ffed71', '#fff7aa', '#fffddd'];

// Angular fieldstones in a single ring around a bed of coals. The low gap at
// the front leaves a view between the split logs all the way to the embers.
const back = [
  [49, 94, 8, 5], [35, 95, 8, 6], [61, 96, 6, 4], [72, 99, 7, 6],
  [24, 99, 6, 5], [18, 105, 7, 6], [78, 106, 7, 5],
];
const front = [
  [16, 113, 6, 5], [79, 112, 7, 6], [22, 119, 7, 5], [72, 118, 6, 5],
  [35, 124, 8, 5], [62, 124, 8, 5], [48, 125, 7, 4],
];

function stone(img, [x, y, rx, ry], light) {
  const tilt = hash(x, y) - 0.5;
  const shade = hash(y, x) - 0.5;
  const dx = (cx - x) / 31, dy = (cy - 4 - y) / 15;
  for (let j = -ry; j <= ry; j++) {
    for (let i = -rx; i <= rx; i++) {
      const v = j / ry;
      const u = i / rx + v * tilt * 0.6;
      const chip = noise(i / 2, j / 2, x);
      const edge = Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.69) + (chip - 0.5) * 0.15;
      if (edge > 1.07) continue;
      const plane = v + u * tilt + (chip - 0.5) * 0.33;
      const top = plane < -0.25;
      const bevel = Math.abs(plane + 0.3) < 0.15;
      let k = top ? 5.7 : plane < 0.44 ? 3.4 : 2;
      k += shade - u * 1.55 + (chip - 0.5) * 1.8 - (edge > 0.76 ? 1 : 0);
      if (bevel && u < 0.4) k += 1.2;
      // Only the facets facing the fire pick up its flicker.
      const facing = u * dx + v * dy + (top ? 0.18 : 0);
      const heat = facing + light * 0.28 + (chip - 0.5) * 0.4;
      const warm = heat > 0.68 && v < 0.65;
      const rim = edge >= 0.92;
      const color = warm ? lit[clamp(Math.round(k * 0.5 + heat * 1.9 + light - (rim ? 3 : 0)), 1, 7)]
        : granite[rim ? 0 : clamp(Math.round(k), 1, 8)];
      img.set(x + i, y + j, color);
    }
  }
}

function hearth(img, phase, light) {
  softShadow(img, cx + 1, cy + 1, 41, 20);
  img.ellipse(cx, cy, 36, 17, granite[0]);
  img.ellipse(cx, cy - 2, 29, 13, (x, y) => {
    const hot = noise(x / 3, y / 2, 15);
    const pulse = Math.sin(phase * 3 + x / 4 + y);
    return coal[clamp(Math.round(1 + hot * 4 + light + pulse + hash(x, y) * 2), 1, 7)];
  });
  for (let i = 0; i < 58; i++) {
    const a = i * 2.4, r = Math.sqrt(hash(i, 31));
    const x = Math.round(cx + Math.cos(a) * 25 * r);
    const y = Math.round(cy - 1 + Math.sin(a) * 11 * r);
    const s = 1 + Math.floor(hash(i, 7) * 3);
    img.ellipse(x, y, s, s * 0.7, coal[i % 3]);
    img.rect(x - 1, y - 1, s, 1, i % 4 ? coal[3] : granite[3]);
    if (Math.sin(i + phase * 2) > 0.2) img.set(x, y - 1, coal[6]);
  }
  for (const rock of back) stone(img, rock, light);
}

// Project the grain along each log. A hot fissure runs just under the
// carbonised crust, broken by black patches and cross-grain cracks.
function log(img, x, y, endX, endY, r, phase) {
  const dx = endX - x, dy = endY - y;
  const length = Math.hypot(dx, dy);
  for (let j = Math.min(y, endY) - r; j <= Math.max(y, endY) + r; j++) {
    for (let i = Math.min(x, endX) - r; i <= Math.max(x, endX) + r; i++) {
      const along = ((i - x) * dx + (j - y) * dy) / length;
      const t = along / length;
      const across = ((j - y) * Math.abs(dx) - (i - x) * dy * Math.sign(dx)) / length;
      const v = across / r;
      if (t < 0 || t > 1 || Math.abs(v) > 1) continue;
      const grain = noise(along / 5, across * 1.2, x);
      const split = noise(along / 1.5, across / 4, y) < 0.22;
      const glow = 0.65 * t + grain + Math.sin(phase * 2 + i / 6) * 0.12;
      let color = bark[clamp(Math.round(1.2 + grain * 2 - v - t * 2.5), 0, 3)];
      if (v > 0.45 || split) color = coal[0];
      if (v < -0.5 || (glow > 1.04 && v < 0.45) || (split && t > 0.32)) {
        color = coal[clamp(Math.round(glow * 5 - v * 1.5), 1, 7)];
      }
      img.set(i, j, color);
    }
  }
  // The sawn ends face the viewer, still brown around their blackened rims.
  img.ellipse(x, y, r + 1, r + 1, coal[0]);
  img.ellipse(x, y, r, r, (i, j) => {
    const d = Math.hypot((i - x) / r, (j - y) / (r - 1));
    return lit[d > 0.93 ? 0 : d < 0.3 || (d > 0.49 && d < 0.76) ? 1 : j < y ? 4 : 3];
  });
  img.line(x, y, x + Math.sign(dx) * 2, y - r + 2, coal[0]);
  img.rect(x - 2, y - r + 1, 3, 1, lit[5]);
}

// Each tongue has a separate root, bend and pulse. Its narrow parts travel
// upwards with the hot gas, pinching off the tips into short-lived wisps.
const tongues = [
  [-14, 20, 6, -1, 3], [-8, 24, 7, 1, 4], [0, 29, 10, 2, 2],
  [10, 23, 7, -2, 3], [15, 17, 5, 1, 5], [2, 20, 8, -5, 4],
];
function flames(img, phase, burst) {
  const heat = new Float32Array(w * h);
  const base = cy - 6;
  for (const [index, [offset, height, width, lean, rate]] of tongues.entries()) {
    const angle = phase * rate + index * 2.7;
    const rise = height * (1 + 0.155 * Math.sin(angle) + 0.09 * Math.sin(phase * 5 + index) + burst * 1.5);
    const root = cx + offset * (1 + burst * 0.18);
    for (let j = 0; j < rise; j++) {
      const t = j / rise;
      const curl = angle - j * 0.22;
      const x = root + t * (lean + 3.65 * Math.sin(curl) + 2.2 * Math.sin(phase * 3 - j * 0.16));
      const radius = width * (1 + burst * 0.25) * (1 - t ** 1.35) * (1 + 0.28 * Math.sin(curl + 2));
      const y = base - j;
      for (let i = Math.floor(x - radius - 1); i <= x + radius + 1; i++) {
        const d = Math.abs(i - x) / (radius + 0.35);
        const eddy = Math.sin(phase * 5 - j * 0.57 + i * 0.7) + Math.sin(curl * 2 + i * 0.37);
        const value = (1 - d ** 1.75) * (1.02 - t * 0.69) + eddy * 0.082 - Math.abs(offset) * 0.012;
        const p = y * w + i;
        heat[p] = Math.max(heat[p], value);
      }
    }
  }
  for (let i = 0; i < heat.length; i++) {
    if (heat[i] <= 0) continue;
    const x = i % w, y = Math.floor(i / w);
    const k = Math.floor(heat[i] * 10 + burst * 0.75 - Math.max(0, y - base + 3) * 0.65);
    img.set(x, y, flame[clamp(k, 0, 9)]);
  }
}

// A thin, broken ribbon widens as it rises. Move the noise through a full
// period each cycle so the smoke crosses the loop boundary without a jump.
function smoke(img, t) {
  for (let j = 0; j < 72; j++) {
    const age = j / 72;
    const x = cx + 18 * age + Math.sin(age * 10 - t * turn) * (2 + age * 6);
    const r = 4 + 10 * age;
    const lift = age * 6 - t * 6;
    for (let i = Math.floor(x - r); i <= x + r; i++) {
      const u = (i - x) / r;
      const puff = noise(u * 2 + 3, lift, 8, 6) + 0.3 * noise(u * 5, lift * 3, 4, 6);
      const density = (puff - u * u - 0.1) * Math.sin(age * Math.PI) * (1 - age);
      const k = Math.round(density * 14);
      if (k > 0) img.set(i, cy - 25 - j, [213, 202, 193, k * 7]);
    }
  }
}

// The garden's wind carries the usual embers. A flare throws a short
// shower out beyond the flames, leaving only the dimmer tips as it fades.
function sparks(img, t) {
  for (let i = 0; i < 19; i++) {
    const age = (t - 0.08 - hash(i, 11) * 0.37) / 0.54;
    if (age < 0 || age >= 1) continue;
    const side = hash(i, 4) * 2 - 1;
    const x = cx + side * (8 + age * 30) + 2 * Math.sin(12 * age + i);
    const y = cy - 26 - (53 + hash(i, 8) * 40) * age + 19 * age ** 2;
    const k = Math.floor(7 - age * 4);
    img.set(x, y, flame[k]);
    if (age < 0.68) img.set(x, y + 1, flame[k - 2]);
  }
}

function draw(f, frames, flare) {
  const t = f / frames, phase = t * turn;
  const burst = flare ? Math.sin(Math.PI * t ** 0.6) ** 3 : 0;
  const light = 0.36 + 0.23 * Math.sin(phase * 3) + 0.16 * Math.sin(phase * 5 + 1) + burst * 0.86;
  const img = new Img(w, h);
  smoke(img, t);
  hearth(img, phase, light);
  log(img, 27, 107, 60, 95, 4, phase);
  log(img, 69, 108, 39, 96, 4, phase);
  flames(img, phase, burst);
  log(img, 33, 113, 56, 98, 5, phase);
  log(img, 64, 111, 42, 98, 4, phase);
  // Fire shows through the gaps under the crossing logs.
  for (const dx of [-4, 2, 5]) {
    const height = 7 + Math.round(3 * Math.sin(phase * 4 + dx) + 5 * burst);
    for (let j = 0; j < height; j++) {
      const x = cx + dx + Math.round(Math.sin(phase * 3 - j * 0.4 + dx));
      img.rect(x - 1, cy + 3 - j, j < height / 2 ? 4 : 2, 1, coal[j < height * 0.75 ? 4 : 3]);
      if (j < height - 2) img.set(x, cy + 3 - j, flame[j < height / 3 ? 6 : 3]);
    }
  }
  for (const rock of front) stone(img, rock, light);
  if (flare) sparks(img, t);
  return img;
}

const clip = (frames, flare) => ({ frames, ms: 80, loop: !flare, draw: (i) => draw(i, frames, flare) });

export const bonfire = {
  w, h, pivot, flat: false,
  clips: {
    idle: clip(24, false),
    flare: clip(20, true),
  },
};
