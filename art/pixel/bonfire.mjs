import { Img, clamp, hash, noise, softShadow } from './draw.mjs';

const w = 96, h = 136;
const pivot = [48, 112];
const [cx, cy] = pivot;
const turn = 2 * Math.PI;
const granite = ['#1c1a24', '#292734', '#3a3c4a', '#535562', '#716e72', '#8f8982', '#b0a798', '#d9cbb1', '#f9e4c1'];
const lit = ['#361d25', '#5a2c2a', '#87402e', '#b35a31', '#e17d38', '#ffab4b', '#ffcf71', '#ffe8a3'];
const coal = ['#1d1520', '#331721', '#5c1a21', '#9c251c', '#dd3717', '#fd651b', '#ffaa29', '#ffdf65'];
const bark = ['#20191b', '#302529', '#514044', '#796057'];
const wood = ['#23151b', '#3d2420', '#63402c', '#935536', '#ba7540', '#d8924c', '#f6b65e', '#ffdd89'];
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

// Split faces, viewed from the cool end of each piece. The broken dark
// edges are bark, the lighter notches are splinters catching the firelight.
const cuts = {
  left: [
    '..##........',
    '..#75#......',
    '.#67654#....',
    '.#566654#...',
    '.#5546554#..',
    '#453545544#.',
    '#4455134443#',
    '#344201333#.',
    '#23310322#..',
    '.#2111###...',
    '..####......',
  ],
  right: [
    '.......###',
    '.....##76#',
    '...##7555#',
    '..#665435#',
    '##5552144#',
    '#44430443#',
    '.#332033#.',
    '..#3223#..',
    '...#21#...',
    '....##....',
  ],
  back: [
    '..####..',
    '##5443#.',
    '#343324#',
    '#232112#',
    '.#111##.',
    '..###...',
  ],
};

function log(img, cut, x, y, dx, dy, phase) {
  // Sweep each split towards the heart of the fire. Work back from
  // the burnt tip so the sloping sides follow the profile of the cut.
  const length = Math.abs(dx), dir = Math.sign(dx);
  for (let i = length; i > 0; i--) {
    const t = i / length;
    const u = x + i * dir, v = y + Math.round(t * dy);
    for (const [row, pixels] of cut.entries()) {
      const grain = noise(i / 5, row * 0.9, x);
      const fissure = noise(i / 2, row / 3, y) < 0.25;
      const heat = t + grain * 0.5 + 0.1 * Math.sin(phase * 2 + i / 4);
      let color = bark[clamp(Math.round(grain * 6 - 1.6 * t - 1), 0, 3)];
      if (row === cut.length - 1 || fissure) color = coal[0];
      if (row === 0) color = grain > 0.35 ? lit[5] : lit[4];
      if (row === 1 || (row === 2 && grain > 0.65)) color = lit[clamp(Math.round(3 + grain * 3 - t * 3), 1, 6)];
      if ((fissure || grain > 0.75) && heat > 0.61) {
        color = coal[clamp(Math.floor(heat * 5.2), 3, 7)];
      }
      const start = pixels.indexOf('#'), end = pixels.lastIndexOf('#');
      img.rect(u + start, v + row, end - start + 1, 1, color);
    }
  }
  // Long splinters and a glowing seam run with the grain of the wood.
  const stroke = (i, j, n, color) => img.line(x + i, y + j, x + i + dir * n, y + j + dy * n / length, color);
  if (cut === cuts.left) {
    stroke(5, 2, 6, lit[5]);
    stroke(9, 5, 7, bark[3]);
    stroke(10, 6, 8, bark[0]);
    stroke(14, 5, 6, coal[3]);
    stroke(16, 4, 3, coal[4]);
  } else if (cut === cuts.right) {
    stroke(5, 1, 9, lit[4]);
    stroke(3, 1, 5, lit[6]);
    stroke(2, 3, 7, lit[1]);
    stroke(0, 5, 4, bark[0]);
    stroke(-6, 2, 6, coal[3]);
    stroke(-8, 1, 3, coal[5]);
  }
  for (const [j, pixels] of cut.entries()) {
    for (const [i, c] of [...pixels].entries()) {
      if (c !== '.') img.set(x + i, y + j, c === '#' ? coal[0] : wood[Number(c)]);
    }
  }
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
  log(img, cuts.back, 22, 103, 39, -5, phase);
  flames(img, phase, burst);
  log(img, cuts.left, 26, 107, 22, -8, phase);
  log(img, cuts.right, 59, 107, -22, -9, phase);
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
