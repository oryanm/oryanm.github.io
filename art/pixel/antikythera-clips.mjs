import { Img, softShadow } from './draw.mjs';

export const w = 60, h = 68;
const cycle = 32;

// The pond supplies the long ripples. Here only the foam touching the
// metal and the last pockets of air move with the instrument.
function sink(body, i) {
  const img = new Img(w, h);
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

// Both versions use the same animation timing, ground point and pond reaction.
export function instrument(mechanism, shadowRadius) {
  const frame = (i) => mechanism(i * Math.PI * 2 / cycle);
  const idle = (i) => softShadow(new Img(w, h), 32, 56, shadowRadius, 8).blit(frame(i), 0, 0);
  return {
    w, h, pivot: [30, 56],
    clips: {
      idle: { frames: cycle, ms: 180, loop: true, draw: idle },
      sink: { frames: 16, ms: 100, loop: false, draw: (i) => sink(frame(i), i) },
    },
  };
}
