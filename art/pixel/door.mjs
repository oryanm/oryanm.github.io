import { Img, clamp, hash, noise, softShadow } from './draw.mjs';
import { ivy, leaf, moss } from './branches.mjs';

const w = 80, h = 108;
const pivot = [48, 84];
const stone = ['#251f29', '#3a3240', '#514757', '#69616c', '#817879', '#a39587', '#bfac94', '#dac4a6', '#f0dbb4', '#fff1cf'];
const teal = ['#121926', '#122532', '#163745', '#204957', '#29606a', '#347879', '#48948a', '#6db6a0', '#a1d1af'];
const brass = ['#311f25', '#6e3824', '#ae612b', '#e79833', '#ffce60', '#fff3b4'];
const iron = ['#151620', '#323140', '#535162'];
const ink = '#181822';

// The sill runs along one garden axis. The open leaf turns a quarter turn
// about the left jamb, sharing its height profile with the stone arch.
const sill = (u) => pivot[1] + Math.floor(u / 2);
const spring = 44;
const rise = 1.38;

function frame(img) {
  // Sweep back to front. The exposed depth is sunlit on top, cool at the sides.
  for (let d = 6; d >= 0; d--) {
    for (let u = -24; u <= 24; u++) {
      const x = pivot[0] + u + d;
      for (let z = 0; z <= 77; z++) {
        const v = Math.max(0, z - spring) / rise;
        const r = Math.hypot(u, v);
        const arch = z > spring;
        const wedge = Math.atan2(u, v) * 9 / Math.PI;
        const key = arch && Math.abs(wedge) < 0.5;
        const ledge = z < 7 || (z >= 40 && z <= 44);
        const outer = key ? 23 : ledge ? 23 : 21;
        if (r > outer || r < (key ? 13 : 14)) continue;
        const y = sill(u) - z - Math.ceil(d / 2);
        const block = Math.round(wedge);
        let k;
        if (d) {
          k = arch && v > u * 0.6 ? 7 : 3;
          if (d === 1 || d === 6) k--;
        } else {
          k = 5.6 - u / 22 + (arch ? hash(block, 5) : hash(Math.floor(z / 11), Math.sign(u))) * 1.6;
          if (r < 15) k -= 3;
          if (r > outer - 1) k += u < 0 ? 1 : -1;
          if (key) k += 1;
          if (ledge) k += z === 44 || z === 6 ? 2 : -1;
        }
        const seam = (wedge - block) * 9;
        if (arch ? seam < -3.4 : [0, 7, 18, 29, 39, 44].includes(z)) k -= 3;
        if (arch ? seam > 3.5 : [6, 17, 28, 38, 43].includes(z)) k += 1;
        k += (noise(x / 2, y / 3, 49) - 0.55) * 1.7;
        img.set(x, y, stone[clamp(Math.round(k), 0, 9)]);
      }
    }
  }
  // A worn projecting step.
  for (let d = 0; d <= 6; d++) {
    for (let u = -15; u <= 15; u++) {
      const x = pivot[0] + u - d, y = sill(u - d) + d;
      img.rect(x, y, 1, 3, stone[u === 15 ? 2 : 4]);
      img.set(x, y, stone[d === 6 ? 8 : d < 2 ? 4 : u === -4 ? 5 : 6]);
    }
  }
}

// The planks, strap hinges and little round light all turn with the leaf.
function panel(img, open, phase) {
  const sign = open ? -1 : 1;
  const x0 = pivot[0] - (open ? 28 : 0);
  for (let u = -13; u <= 13; u++) {
    const top = Math.floor(spring + rise * Math.sqrt(196 - u * u));
    const x = x0 + sign * u;
    const y = sill(u);
    for (let z = 1; z <= top; z++) {
      const plank = Math.floor((u + 13) / 7);
      const edge = (u + 13) % 7;
      const grain = noise(u * 1.5, z / 10, 54);
      let k = 5 + (grain - 0.5) * 2.2 + hash(plank, 2) - u / 20;
      if (!edge) k -= 2.5;
      if (edge === 1) k++;
      if (z < 8 || top - z < 4) k -= 1.5;
      if (open) k -= 1.5;
      let c = teal[clamp(Math.round(k), 1, 8)];
      if (Math.abs(u) === 13 || z === 1 || z === top) c = teal[0];
      for (const level of [11, 35]) {
        const a = z - level;
        if (u < -3 && Math.abs(a) <= (u < -10 ? 2 : 1)) {
          c = iron[a === 1 ? 2 : a === 0 ? 1 : 0];
          if (!a && (u === -11 || u === -6)) c = brass[4];
        }
      }
      const v = z - 46;
      const r = Math.hypot(u, v * 0.77);
      if (r < 8.3) {
        c = ink;
        if (r < 7) c = brass[sign * u < v ? 4 : 2];
        if (r < 5.8) c = brass[0];
        if (r < 5 && u && v) c = brass[clamp(Math.round(5 - r / 3 + phase * 0.35), 3, 5)];
      }
      img.set(x, y - z, c);
    }
    if (open) {
      img.set(x, y - top - 1, brass[3]);
      img.set(x, y - top - 2, brass[5]);
    }
  }
  const x = x0 + sign * 8, y = sill(8) - 25;
  img.ellipse(x, y, 4, 5, ink);
  img.ellipse(x, y, 3, 4, brass[2]);
  img.ellipse(x, y, 2, 3, teal[1]);
  img.line(x - 3, y - 1, x - 3, y + 1, brass[4]);
  img.rect(x - 1, y + 3, 2, 1, brass[4]);
  img.ball(x, y - 3, 2, 2, brass);
  img.set(x - 1, y - 4, brass[5]);
  if (phase > 0.8) {
    const length = phase > 0.95 ? 2 : 1;
    img.line(x - 1, y - 4 - length, x - 1, y - 4 + length, brass[5]);
    img.line(x - 1 - length, y - 4, x - 1 + length, y - 4, brass[5]);
  }
}

// A path winds down to the last of the sunlight beyond the threshold.
function beyond(img) {
  const x0 = pivot[0], y0 = pivot[1];
  const sky = ['#553451', '#924452', '#d45e48', '#ee8245', '#ffac50', '#ffce63', '#ffe48d'];
  for (let u = -14; u <= 14; u++) {
    for (let j = -68; j <= Math.floor(u / 2); j++) {
      let c = sky[clamp(Math.floor((j + 70) / 6), 0, 6)];
      if ((j === -50 && u < 3) || (j === -47 && u > 4) || (j === -48 && u > 7)) c = '#ffb561';
      if (Math.hypot(u - 3, j + 35) < 5) c = '#fffac2';
      if (j > -29 + Math.sin(u / 4) * 3) c = '#d56e40';
      if (j > -25 - Math.abs(u) * 0.5) c = '#99414a';
      if (j > -19 - Math.abs(u) * 0.5) c = '#572e40';
      for (const [a, b] of [[-6, -47], [13, -48], [10, -41]]) {
        const k = j - b;
        if (k > 0 && k < 28 && Math.abs(a - u) < Math.max(1, k * 0.18 + (k % 5) * 0.45 - 0.8)) c = '#362536';
      }
      if (j > -25) {
        const t = (j + 25) / 25;
        if (Math.abs(u - 2.5 - 3 * Math.sin(2 + t * 7)) < 0.7 + t * t * 7) c = brass[j % 4 ? 4 : 3];
      }
      img.set(x0 + u, y0 + j, c);
    }
  }
}

function draw(t, open) {
  const phase = Math.sin(t * Math.PI * 2);
  const img = new Img(w, h);
  if (open) beyond(img);
  frame(img);
  panel(img, open, phase);
  ivy(img, 28, 15, 25, 1.5 * phase);
  ivy(img, 33, 13, 15, -phase);
  ivy(img, 68, 33, 13, phase);
  for (const [x, y, length] of [[26, 17, 7], [30, 13, 7], [34, 10, 7], [38, 8, 4], [65, 33, 6]]) {
    moss(img, x, y, length);
    for (let i = 0; i < length; i += 2) {
      const j = y - Math.floor(hash(i, x) * 4);
      img.rect(x + i, j, 2, 3, leaf[5 + i % 3]);
      img.set(x + i, j - 1, leaf[8]);
    }
  }
  for (const [x, y] of [[31, 14], [37, 10], [67, 33]]) {
    img.rect(x - 1, y, 3, 2, '#c45131');
    img.rect(x, y - 1, 2, 2, '#ff8841');
    img.set(x, y, '#ffe489');
  }
  const out = new Img(w, h);
  for (let u = -18; u <= 18; u += 6) {
    softShadow(out, pivot[0] + u + 2, sill(u) + 1, 11, 5.5, 0.9);
    if (open && u < 12) softShadow(out, 20 - u, sill(u), 10, 4, 0.7);
  }
  out.blit(img.outline(ink), 0, 0);
  if (open) {
    for (let i = 0; i < 7; i++) {
      const v = (t + i / 7) % 1;
      const x = 51 + Math.sin(i * 5 + v * 5) * 9 - 22 * v;
      const y = 82 - 46 * v;
      out.set(x, y, brass[5]);
      if (v > 0.3 && v < 0.5) {
        out.line(x, y - 2, x, y + 2, brass[4]);
        out.line(x - 1, y, x + 1, y, brass[5]);
      }
    }
  }
  // When docked, stand on the forward roots clear of the cabin's railing.
  return open ? new Img(w, h).blit(out, 0, 6) : out;
}

export const door = {
  w, h, pivot,
  clips: {
    idle: { frames: 12, ms: 220, loop: true, draw: (i) => draw(i / 12, false) },
    open: { frames: 20, ms: 120, loop: true, draw: (i) => draw(i / 20, true) },
  },
};
