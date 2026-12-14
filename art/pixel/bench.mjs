import { readFileSync } from 'node:fs';
import { decodePNG } from '../../scripts/pixel/lib.mjs';
import { Img, clamp, iso, noise, softShadow } from './draw.mjs';

const pivot = [42, 36];
const [cx, cy] = pivot;
const seatY = cy - 14;
const halfLength = 30;
const timber = ['#211922', '#38232a', '#53322b', '#73432f', '#985937', '#b67949', '#d89b5e', '#efb874', '#ffda98', '#ffebbb'];
const heartwood = ['#36242a', '#553831', '#755040', '#8f6350', '#ab7350', '#be8c60', '#d4a474', '#e6bb89', '#f8d49f', '#ffebbf'];
const tone = (ramp, k) => ramp[clamp(Math.round(k), 0, ramp.length - 1)];

// Follow the long fibres of the split, bending around the two knots.
function grain(u, v, value) {
  let row = v + 0.26 * Math.sin(u / 9 + v / 3);
  for (const [a, b] of [[-17, 2], [13, -2]]) {
    const d = Math.hypot((u - a) / 2, v - b);
    if (d < 0.9) return timber[2];
    if (d < 1.55) return timber[4];
    if (d < 2.1) return heartwood[8];
    row -= 3 * (v - b) / (1 + d * d);
  }
  const streak = noise(u / 12, Math.floor(row + 0.25), 22);
  return tone(heartwood, 5.7 + (value - 155) / 40 + (streak - 0.5) * 4);
}

// The flat cut across the top is the diameter of the half log. Measure
// the growth rings down from it, allowing for the tilt of the end face.
function endGrain(x, depth) {
  const r = Math.hypot(x, depth * 0.86);
  if (r > 6.8) return timber[1];
  if (r > 6.05) return timber[3];
  if (depth > 3 && x === Math.floor(depth / 3) - 4) return timber[2];
  if (depth < 1.5) return timber[4];
  return tone(timber, 5.6 + Math.sin(r * 2.3) * 1.15 - depth * 0.1);
}

function draw() {
  // Use the original cutout for the silhouette and the light on the two cross logs.
  const src = decodePNG(readFileSync(new URL('../sprites/log-idle.png', import.meta.url)));
  const img = new Img(src.w, src.h);
  for (const t of [-0.48, -0.24, 0, 0.24, 0.48]) {
    const p = iso(t, 0.06);
    softShadow(img, cx + p.x, cy + p.y, 9, 3, 1.9);
  }
  for (const side of [-1, 1]) softShadow(img, cx + side * 22 + 1, cy + side * 11 + 1, 9, 5);

  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const pixel = src.get(x, y);
      if (!pixel) continue;
      const [r, g, b] = pixel;
      const value = (r + g * 2 + b) / 4;
      // In the seat plane u runs along the trunk and v across the split.
      // Below the rounded belly (v > 12) only the supports are visible.
      const u = (x - cx) / 2 + y - seatY;
      const v = y - (x - cx) / 2 - seatY;
      let c;
      if (value < 70) c = timber[0];
      else if (v > 12) c = tone(timber, (value - 21) / 22);
      else if (u > halfLength && x >= cx + halfLength - 7) c = endGrain(x - cx - halfLength, u - halfLength);
      else if (v < -5) c = tone(timber, (value - 38) / 29);
      else if (v < 5 && u < halfLength) c = grain(u, v, value);
      else if (v < 6) c = tone(timber, 8.3 + (value - 160) / 42);
      else {
        const bark = noise(u / 5, Math.round(v), 8);
        c = tone(timber, (value - 36) / 24 + (bark - 0.5) * 3.1 - (v - 9) * 0.3);
      }
      img.set(x, y, c);
    }
  }
  return img;
}

export const bench = { w: 84, h: 56, pivot, clips: { idle: { frames: 1, ms: 1000, loop: true, draw } } };
