import { Img, clamp, hash, noise, selout, softShadow } from './draw.mjs';

const w = 84, h = 56;
const pivot = [42, 36];
const [cx, cy] = pivot;
const top = cy - 14;
const timber = ['#201820', '#352124', '#563329', '#794531', '#9d603f', '#b97a4c', '#d39860', '#e7b679', '#ffda93', '#ffedb5'];
const shade = (k) => timber[clamp(Math.round(k), 0, timber.length - 1)];

// Each cross log runs up to the right, under the slab. Paint towards
// the viewer so the sawn face hides the near edge of the bark.
function support(img, x, y) {
  for (let i = 10; i >= -12; i--) {
    const axis = y - 5 - i / 2;
    for (let j = -5; j <= 5; j++) {
      const ridge = noise(i / 5, j, x);
      const light = 4.5 - 0.43 * j - (i + 12) * 0.19;
      img.set(x + i, axis + j, shade(light + (ridge - 0.5) * 3.2));
    }
  }
  for (let j = -5; j <= 5; j++) {
    for (let i = -4; i <= 4; i++) {
      const r = Math.hypot(i / 3.8, (j - i * 0.3) / 4.6);
      if (r > 1.08) continue;
      const light = 5.8 - (i + j) * 0.19;
      const ring = Math.sin(r * 10 + x) * 0.64;
      img.set(x - 12 + i, y + 1 + j, shade(r > 0.89 ? light - 2 : light + ring));
    }
  }
}

// Run the grain around the knots in the plane of the seat.
const knots = [[-16, 1], [12, -2.5]];
function grain(u, v) {
  let across = v + Math.sin(u * 0.24 + v / 3) * 0.55;
  for (const [a, b] of knots) {
    const d = Math.hypot((u - a) / 2.4, v - b);
    if (d < 0.72) return timber[2];
    if (d < 1.35) return timber[4];
    if (d < 1.85) return timber[7];
    across -= 4 * (v - b) / (1 + d * d);
  }
  const streak = noise(u / 10, Math.round(across), 22);
  const k = 6.25 + (streak - 0.5) * 3.5 + (hash(u, v, 7) - 0.5) * 0.47;
  return shade(k - Math.abs(v) * 0.09 - u * 0.012);
}

// u follows the seat down to the right. v crosses it towards the fire.
// The rear edge is untrimmed, the front worn smooth along its lip.
function slab(img) {
  for (let x = 6; x <= 78; x++) {
    const dx = x - cx;
    const axis = top + dx / 2;
    const width = 6 + (noise(dx / 5, 0, 41) - 0.5) * 2;
    const far = Math.round(Math.max(axis - width, top - 30 - dx / 2));
    const near = Math.round(Math.min(axis + width, top + 30 - dx / 2));
    if (near < far) continue;
    const end = dx > 24;
    const depth = end ? Math.round(6.5 * Math.sqrt(1 - ((dx - 30) / 7) ** 2)) : 5;
    for (let j = 1; j <= depth; j++) {
      if (end) {
        const ring = Math.hypot(dx - 31, j * 1.25);
        const check = dx === 29 + Math.floor(j / 3);
        img.set(x, near + j, shade(j === depth || check ? 1 : 5.4 - j / 4 + Math.sin(ring * 2.3) * 1.35));
      } else {
        const bark = noise(dx / 4, j * 1.3, 12);
        const k = 4.5 - j * 0.85 + (bark - 0.5) * 5.1;
        img.set(x, near + j, shade(j === depth ? 0 : k));
      }
    }
    for (let y = far; y <= near; y++) {
      const u = dx / 2 + y - top, v = y - axis;
      let c = grain(u, v);
      if (y === far) c = shade(u < -27 ? 8 : 3 + noise(x / 4, 1) * 2);
      if (y === near) c = shade(end ? 6 : 7 + noise(x / 3, 0) * 2);
      if (u > 21 && Math.round(v) === (u > 26 ? 1 : 0)) c = timber[u > 26 ? 2 : 4];
      if (u < -23 && Math.round(v) === -2) c = timber[3];
      img.set(x, y, c);
    }
  }
}

function draw() {
  const out = new Img(w, h);
  const body = new Img(w, h);
  for (let i = -16; i <= 16; i += 8) softShadow(out, cx + i, cy + i / 2, 10, 4, 0.85);
  for (const i of [-18, 18]) {
    const x = cx + i, y = Math.round(cy + i / 2);
    for (const d of [-10, -4, 2, 7]) softShadow(out, x + d, y - d / 2, 7, 4, 1.3);
    support(body, x, y);
  }
  slab(body);
  return out.blit(selout(body, { k: 0.39 }), 0, 0);
}

export const bench = { w, h, pivot, clips: { idle: { frames: 1, ms: 1000, loop: true, draw } } };
