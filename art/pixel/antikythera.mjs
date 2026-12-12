import { Img, clamp, noise, softShadow } from './draw.mjs';

const w = 60, h = 68;
const pivot = [30, 56];
const turn = Math.PI * 2;
const cycle = 32;
const walnut = ['#21191e', '#392327', '#51312a', '#6c402e', '#895535', '#a76e43', '#c38c56', '#e7b876'];
const bronze = ['#211b21', '#493329', '#70482c', '#966837', '#b98848', '#dab367', '#f5d994'];
const patina = ['#152024', '#213130', '#304640', '#466351', '#62856a', '#95a47a'];

// An open walnut case with a recessed bronze face.
function housing() {
  const img = new Img(w, h);
  const top = [[11, 23], [21, 16], [49, 23], [39, 30]];
  img.poly(top, (x, y) => {
    const row = y - Math.floor((x - 11) / 4) - 14;
    const grain = noise(x / 10, row * 0.8, 7);
    if (row === 7) return walnut[3];
    return walnut[clamp(Math.round(5.3 + 3 * (grain - 0.5) - (x - 22) / 24), 3, 6)];
  });
  img.poly([[39, 30], [49, 23], [49, 54], [39, 61]], (x, y) => {
    const k = noise(x, y / 8, 42);
    return walnut[x === 41 || x === 48 ? 1 : k > 0.7 ? 4 : k < 0.28 ? 2 : 3];
  });
  for (const y of [30, 56]) {
    img.line(39, y, 48, y - 6, walnut[1]);
    img.line(39, y + 1, 48, y - 5, walnut[4]);
  }
  for (let u = 0; u < 28; u++) {
    const x = 11 + u, y = 23 + Math.floor(u / 4);
    for (let v = 0; v < 31; v++) {
      const edge = Math.min(u, 27 - u, v, 30 - v);
      const grain = noise(u / 5, v, 19);
      let c = walnut[grain > 0.6 ? 5 : 4];
      if (edge === 0) c = walnut[u === 0 || v === 0 ? 6 : 1];
      if (edge === 2) c = walnut[u === 25 || v === 28 ? 5 : 1];
      if (edge > 2) c = patina[v < 5 || u < 5 ? 0 : grain > 0.66 ? 2 : 1];
      img.set(x, y + v, c);
    }
  }
  // The corner strips wrap over the lid.
  for (const [x, y] of [[13, 22], [36, 28]]) {
    img.line(x, y, x + 8, y - 5, bronze[3]);
    img.line(x, y - 1, x + 8, y - 6, bronze[5]);
    img.set(x + 5, y - 4, bronze[2]);
  }
  for (const u of [0, 23]) {
    for (const v of [0, 27]) {
      for (let j = 0; j < 5; j++) {
        const x = 11 + u + j, y = 23 + Math.floor((u + j) / 4) + v;
        img.rect(x, y, 1, 2, bronze[4]);
        img.set(x, y, bronze[v === 0 ? 6 : 5]);
        if (u === 0 ? j < 2 : j > 2) img.rect(x, y + 2, 1, 2, bronze[3]);
      }
      img.set(u === 0 ? 12 : 37, (u === 0 ? 24 : 30) + v, bronze[1]);
    }
  }
  // The little winding key comes out through the side plate.
  img.ellipse(44, 42, 3, 4, bronze[0]).ellipse(44, 42, 2, 3, bronze[3]);
  img.line(44, 42, 51, 45, bronze[1]).line(44, 41, 51, 44, bronze[5]);
  for (const y of [42, 46]) {
    img.ellipse(51, y, 2.2, 2.6, bronze[3]).ellipse(51, y, 1.1, 1.2, bronze[0]);
    img.line(49, y - 2, 51, y - 2, bronze[5]);
  }
  img.rect(50, 43, 2, 2, bronze[4]);
  return img;
}

// The wheel sits a pixel proud of the backing plate. Cut the gaps between
// the spokes and the teeth before laying a shadow underneath it.
function wheel(img, phase) {
  for (let y = -11; y <= 11; y++) {
    for (let x = -10; x <= 10; x++) {
      const u = x / 0.91;
      const v = y - x / 4;
      const d = Math.hypot(u, v);
      const a = Math.atan2(v, u) - phase;
      if (d > 10.6 || (d > 9.2 && Math.cos(a * 16) < 0)) continue;
      if (d > 2.3 && d < 7 && d * Math.abs(Math.sin(2 * a)) > 2.2) continue;
      const k = 4 - (u + v) * 0.12 + (d < 7.8 && d >= 7 ? 0.8 : 0) - (d > 8.5 && d < 9.1 ? 1 : 0);
      img.set(24 + x, 40 + y, bronze[0]);
      img.set(24 + x, 39 + y, bronze[clamp(Math.round(k), 1, 6)]);
    }
  }
  img.ellipse(24.5, 39.5, 3, 3, bronze[1]);
  img.ellipse(24, 39, 2, 2, bronze[4]).set(23, 38, bronze[6]);
  img.set(24, 39, bronze[1]);
}

const casework = housing();
function mechanism(phase) {
  const img = casework.clone();
  wheel(img, phase / 4 + 0.5);
  // A smaller calendar dial in the lower corner turns once per quarter
  // revolution of the four-spoked wheel.
  img.ellipse(31, 51, 5, 5.5, bronze[0]);
  img.ellipse(31, 51, 4.5, 5, (x, y) => patina[clamp(Math.round(4 - (x + y - 82) / 4), 2, 5)]);
  img.ellipse(31, 51, 3, 3.5, patina[1]);
  img.line(31, 51, 31 + Math.sin(phase - 0.7) * 3, 51 - Math.cos(phase - 0.7) * 3, bronze[6]);
  img.set(31, 51, bronze[4]);
  return img.outline(walnut[0]);
}

function idle(i) {
  return softShadow(new Img(w, h), 32, 56, 22, 8).blit(mechanism(i * turn / cycle), 0, 0);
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
