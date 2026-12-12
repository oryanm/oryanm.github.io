import { Img, P, softShadow, tone } from './draw.mjs';

const w = 60;
const h = 68;
const pivot = [30, 56];
const turn = Math.PI * 2;
const cycle = 32;
const brass = ['#211820', '#472527', '#78402c', '#a55d30', '#cd843c', '#f3b854', '#ffdc83', '#fff1b3'];
const patina = ['#121a29', '#18313a', '#205054', '#35756a', '#66a789', '#b0d9ac'];
const ink = brass[0];

function stand(img) {
  // The case has fallen away, leaving the train mounted on a walnut foot.
  img.poly([[10, 49], [20, 44], [50, 50], [40, 55]], P.wood[4]);
  img.poly([[10, 49], [40, 55], [40, 62], [10, 56]], (x, y) => {
    const row = y - Math.floor((x - 8) / 5);
    return [brass[5], brass[2], P.wood[1], P.wood[3], P.wood[2], brass[3], brass[1]][row - 49];
  });
  img.poly([[40, 55], [50, 50], [50, 57], [40, 62]], (x, y) => {
    const row = y - 55 + Math.ceil((x - 40) / 2);
    return [brass[3], brass[1], P.wood[0], P.wood[1], P.wood[1], brass[2], ink][row];
  });
  for (const x of [12, 36]) {
    const y = x === 12 ? 50 : 55;
    img.rect(x, y, 3, 5, brass[2]).rect(x, y, 2, 4, brass[4]);
    img.set(x, y, brass[6]);
    img.set(x + 1, y + 2, ink);
  }
  img.poly([[12, 49], [19, 38], [42, 30], [47, 51], [39, 54]], patina[0]);
  img.poly([[13, 49], [19, 38], [40, 38], [43, 49], [39, 53]], patina[2]);
  img.line(14, 49, 38, 53, patina[4]);
  img.line(38, 53, 43, 50, patina[1]);
  img.poly([[31, 47], [37, 40], [42, 51], [39, 53]], patina[1]);
  img.line(34, 48, 38, 51, patina[3]);
  img.line(32, 48, 35, 51, patina[4]);
  img.line(36, 47, 40, 50, patina[2]);
}

// Both wheels advance four teeth per cycle. Matching the spoke spacing
// to that step makes the train repeat with the moon, despite their different speeds.
function wheel(img, cx, cy, r, teeth, phase) {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const u = x / 0.9;
      const v = y - x * 0.18;
      const d = Math.hypot(u, v);
      const a = Math.atan2(v, u) - phase;
      if (d > r || (d > r - 1.5 && Math.cos(a * teeth) < 0)) continue;
      const gap = d > 2 && d < r - 3 && Math.cos(a * (teeth === 8 ? 4 : 3)) < 0.58;
      img.set(cx + x, cy + y, gap ? ink : tone(brass, 0.62 - (u + v) * 0.21 / r, x, y, 0));
    }
  }
  img.rect(cx - 1, cy - 1, 3, 3, brass[1]);
  img.set(cx, cy, brass[6]);
}

function dial(img, phase) {
  const cx = 24;
  const cy = 32;
  // Turn the disc a little to show the spacing between the plates.
  const point = (a, r) => [cx + 0.91 * r * Math.cos(a), cy + r * (Math.sin(a) + 0.18 * Math.cos(a))];
  for (let y = -17; y <= 17; y++) {
    for (let x = -15; x <= 15; x++) {
      const u = x / 0.91;
      const v = y - 0.18 * x;
      const d = Math.hypot(u, v);
      if (d > 16) continue;
      const light = -(u + v) / 24;
      const metal = (k) => tone(brass, k + 0.26 * light, x, y, 0);
      let color;
      if (d > 14.6) color = metal(0.76);
      else if (d > 13.8) color = brass[2];
      else if (d > 11.7) color = metal(0.59);
      else if (d > 10.8) color = metal(0.76 - 0.45 * light);
      else color = d > 9.4 ? patina[0] : tone(patina, 0.29 - light * 0.2, x, y, 0);
      img.set(cx + x, cy + y, color);
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = i * turn / 24;
    if (i % 2) img.set(...point(a, 12.5), brass[2]);
    else img.line(...point(a, 11.7), ...point(a, 13.5), brass[0]);
  }
  for (let i = 0; i < 12; i++) img.set(...point(i * turn / 12, 9.4), patina[4]);

  // A silver moon on the long arm circles a gilt sun.
  const a = phase - 0.84;
  img.line(...point(a, -7), ...point(a, 8), brass[5]);
  const [mx, my] = point(a, 8).map(Math.round);
  img.ellipse(mx + 0.5, my + 0.5, 2.4, 2.4, patina[0]);
  img.ellipse(mx + 0.5, my + 0.5, 2.1, 2.1, '#94bac9');
  img.ellipse(mx, my, 1.5, 1.5, '#fffbe3');
  for (let i = 0; i < 8; i++) img.line(cx, cy, ...point(i * turn / 8, i % 2 ? 5.3 : 6), brass[6]);
  img.ball(cx + 0.5, cy + 0.5, 3.3, 3.3, brass, 0.15);
}

function mechanism(phase) {
  const img = new Img(w, h);
  stand(img);
  img.ellipse(31, 30, 15, 17, patina[1]);
  img.ellipse(30, 30, 15, 17, patina[3]);
  for (let i = 0; i < 20; i++) {
    const a = i * turn / 20;
    const x = 29 + 15.4 * Math.cos(a);
    const y = 30 + 17.8 * Math.sin(a);
    img.rect(x - 1, y - 1, 3, 3, patina[1]).rect(x - 1, y - 1, 2, 1, patina[4]);
  }
  img.ellipse(28, 31, 15, 17, ink);
  img.ellipse(27.5, 31, 15, 16.8, (x, y) => tone(brass, 0.82 - (x - 28 + y - 14) / 42, x, y, 0));
  img.ellipse(41, 26, 7, 8, ink);
  img.ellipse(45, 40, 8, 9, ink);
  wheel(img, 41, 26, 7, 8, -phase / 2);
  wheel(img, 45, 40, 8, 12, phase / 3);
  img.line(46, 40, 51, 36, brass[1]);
  img.line(46, 39, 51, 35, brass[6]);
  img.rect(50, 32, 6, 4, brass[2]).rect(51, 32, 4, 2, brass[4]);
  img.line(51, 32, 53, 32, brass[6]);
  img.ellipse(24.5, 32.5, 15.5, 17.5, ink);
  dial(img, phase);
  return img.outline(ink);
}

function idle(i) {
  return softShadow(new Img(w, h), 32, 56, 23, 8).blit(mechanism(i * turn / cycle), 0, 0);
}

// The pond supplies the long ripples. Here only the foam touching the
// metal and the last pockets of air move with the instrument.
function sink(i) {
  const img = new Img(w, h);
  const body = mechanism(i * turn / cycle);
  const depth = Math.round(0.36 * i * i);
  const angle = 0.032 * i;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let y = 0; y < 59; y++) {
    for (let x = 1; x < w - 1; x++) {
      const u = x - 30;
      const v = y - 32 - depth;
      const c = body.get(Math.round(30 + u * cos + v * sin), Math.round(32 - u * sin + v * cos));
      if (!c) continue;
      const water = 56 + Math.round(Math.sin(i + x * 0.5)) - Math.floor((u / 11) ** 2);
      if (y < water) img.set(x, y, c);
      else if (y === water) img.set(x, y, '#e3fff0');
      else if (y === water + 1) img.set(x, y, '#54b7b1');
    }
  }
  for (let k = 0; k < 8; k++) {
    const t = (i - (k % 3) - 1) / 6;
    if (t < 0 || t > 1) continue;
    const x = 30 + (k % 2 ? -1 : 1) * (11 + 1.7 * k + t * 4);
    const y = 57 - (32 + 4 * k) * t * (1 - t);
    img.rect(x, y, 2, 2, '#54b7b1');
    img.set(x, y, '#e3fff0');
  }
  for (const [x, y, start] of [[37, 55, 8], [21, 58, 9], [34, 59, 11], [28, 54, 12]]) {
    const age = i - start;
    if (age < 0 || age > 3) continue;
    if (age === 3) {
      img.set(x - 2, y, '#b1e7cc');
      img.set(x + 2, y, '#b1e7cc');
    } else {
      const r = 1 + age * 0.5;
      img.ellipse(x, y, r, r, '#54b7b1').ellipse(x, y, r - 0.7, r - 0.7, '#16536a');
      img.set(x - 1, y - 1, '#e3fff0');
    }
  }
  return img;
}

export const antikythera = {
  w, h, pivot,
  clips: {
    idle: { frames: cycle, ms: 180, loop: true, draw: idle },
    sink: { frames: 16, ms: 100, loop: false, draw: sink },
  },
};
