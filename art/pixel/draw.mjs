import { Img, bayer, fbm, hash, noise, selout, shear } from '../../scripts/pixel/lib.mjs';
import { P } from './palette.mjs';

export { Img, bayer, fbm, hash, noise, selout, shear, P };

// One art pixel is one world pixel; a tile is 64×32 art px.
export const ART = 1;
export const iso = (du, dv) => ({ x: (du - dv) * 32, y: (du + dv) * 16 });
export const fromIso = (dx, dy) => ({ u: (dx / 32 + dy / 16) / 2, v: (dy / 16 - dx / 32) / 2 });

export const clamp = (t, a, b) => Math.max(a, Math.min(b, t));

// A ramp colour at level t with only a little ordered dither at the band edges, so materials read as flat clusters.
export function tone(colors, t, x = 0, y = 0, dither = 0.4) {
  const s = clamp(t, 0, 1) * (colors.length - 1) + (bayer(x, y) - 0.5) * dither;
  return colors[clamp(Math.round(s), 0, colors.length - 1)];
}

// Loose particles (smoke, sparks, drops) skip the outline: alpha 254 marks them.
export const fx = (c) => (typeof c === 'string' ? c.slice(0, 7) + 'fe' : [c[0], c[1], c[2], 254]);

// A soft cast shadow: a dense cool core with a dithered skirt. Alpha keeps it a shadow, not a shape.
export function softShadow(img, cx, cy, rx, ry, k = 1) {
  img.fill(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1, (x, y) => {
    const d = Math.sqrt(((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2);
    const core = d < 0.55 || (d < 0.8 && bayer(x, y) > (d - 0.55) / 0.25);
    if (core) return [12, 20, 26, Math.round(118 * k)];
    return bayer(x + 1, y + 2) < 1 - (d - 0.8) / 0.2 ? [12, 20, 26, Math.round(70 * k)] : null;
  });
  return img;
}

// Foliage as many small leaf clusters: each lit on its own upper left, the whole crown lit from the upper left,
// lower clusters overlapping the dark undersides of the ones above.
export function leaves(img, cx, cy, rx, ry, colors, seed, { blob = 4, density = 1, bias = 0, under = 0.3, squash = 0.8, mass = true } = {}) {
  if (mass)
    img.fill(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x + 0.5 - cx) / Math.max(1, rx - blob * 1.8)) ** 2 + ((y + 0.5 - cy) / Math.max(1, ry - blob * 1.6)) ** 2 <= 1, (x, y) =>
      tone(colors, 0.12 + bias * 0.5 - ((y - cy) / ry) * 0.08, x, y, 0.8),
    );
  const n = Math.round(((rx * ry) / (blob * blob)) * 1.9 * density);
  const blobs = [];
  for (let i = 0; i < n; i++) {
    const a = hash(i, 1, seed) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 2, seed));
    blobs.push({
      x: cx + Math.cos(a) * r * Math.max(1, rx - blob * 0.7),
      y: cy + Math.sin(a) * r * Math.max(1, ry - blob * 0.6),
      r: blob * (0.65 + hash(i, 3, seed) * 0.7),
      j: hash(i, 4, seed) - 0.5,
    });
  }
  blobs.sort((p, q) => p.y - q.y);
  for (const b of blobs) {
    const nx = (b.x - cx) / rx;
    const ny = (b.y - cy) / ry;
    const lit = 0.6 - nx * 0.26 - ny * 0.4 + b.j * 0.2 + bias;
    const ryb = b.r * squash;
    for (let y = Math.floor(b.y - ryb - 1); y <= Math.ceil(b.y + ryb + 1); y++)
      for (let x = Math.floor(b.x - b.r - 1); x <= Math.ceil(b.x + b.r + 1); x++) {
        const dx = (x + 0.5 - b.x) / b.r;
        const dy = (y + 0.5 - b.y) / ryb;
        const d = dx * dx + dy * dy;
        if (d > 1 + (hash(x, y, seed + 9) - 0.5) * 0.7) continue;
        let t = lit - dx * 0.2 - dy * 0.26;
        if (dy > 0.35 && d > 0.45) t -= under;
        if (dx < -0.2 && dy < -0.3 && d > 0.3 && d < 0.8) t += 0.12;
        img.set(x, y, tone(colors, t, x, y, 0.3));
      }
  }
  return img;
}

// A tapered limb from (x0, y0) to (x1, y1), lit on its left.
export function limb(img, x0, y0, x1, y1, w0, w1, colors, lit = 0.6) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const w = w0 + (w1 - w0) * t;
    for (let k = Math.floor(-w / 2); k < Math.ceil(w / 2); k++) {
      const s = w <= 1 ? 0.5 : (k + w / 2 + 0.5) / w;
      const groove = w > 4 && hash(Math.round(x + k), Math.round(y / 3), 77) < 0.18 ? -0.18 : 0;
      img.set(x + k, y, tone(colors, lit + 0.25 - s * 0.6 + groove, Math.round(x + k), Math.round(y), 0.3));
    }
  }
  return img;
}

// Iso box standing on ground point (cx, cy): half extents du, dv in tiles, height h in px.
export function box(img, cx, cy, du, dv, h, { top, left, right }) {
  const at = (u, v, z = 0) => {
    const p = iso(u, v);
    return [cx + p.x, cy + p.y - z];
  };
  const N = (z) => at(-du, -dv, z);
  const E = (z) => at(du, -dv, z);
  const S = (z) => at(du, dv, z);
  const W = (z) => at(-du, dv, z);
  img.poly([W(0), S(0), S(h), W(h)], left);
  img.poly([S(0), E(0), E(h), S(h)], right);
  img.poly([N(h), E(h), S(h), W(h)], top);
  return img;
}

// Vertical cylinder of radius r tiles: shaded side, then a cap coloured by `cap(x, y)`.
export function cylinder(img, cx, cyBottom, r, h, side, cap) {
  const rx = r * 45.25;
  const ry = r * 22.6;
  const top = cyBottom - h;
  img.fill(cx - rx - 1, top - 1, cx + rx + 1, cyBottom + ry + 1, (x, y) => {
    const nx = (x + 0.5 - cx) / rx;
    if (Math.abs(nx) > 1) return false;
    const dy = ry * Math.sqrt(1 - nx * nx);
    return y + 0.5 >= top && y + 0.5 <= cyBottom + dy;
  }, (x, y) => tone(side, 0.78 - ((x + 0.5 - cx) / rx) * 0.5 - (y > cyBottom ? 0.1 : 0), x, y, 0.6));
  img.ellipse(cx, top, rx, ry, cap);
  return { rx, ry, top };
}

// A fluted marble column with a Doric capital, standing on (cx, base).
export function column(img, cx, base, h, w = 10) {
  const half = w / 2;
  img.rect(Math.round(cx - half - 2), base - 4, w + 4, 4, (x, y) => tone(P.marble, 0.62 - (x - cx) / (w + 4), x, y));
  img.rect(Math.round(cx - half - 1), base - 5, w + 2, 1, P.marble[4]);
  for (let y = base - h + 5; y < base - 5; y++)
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) {
      const s = (x - (cx - half)) / w;
      const flute = (x - Math.round(cx - half)) % 3 === 2 ? 0.16 : 0;
      img.set(x, y, tone(P.marble, 0.92 - s * 0.7 - flute, x, y, 0.5));
    }
  img.rect(Math.round(cx - half - 2), base - h + 2, w + 4, 3, (x, y) => tone(P.marble, 0.95 - ((x - cx + half + 2) / (w + 4)) * 0.6 - (y === base - h + 4 ? 0.25 : 0), x, y));
  img.rect(Math.round(cx - half - 2), base - h, w + 4, 2, (x) => (x < cx + half ? P.marble[5] : P.marble[3]));
  img.rect(Math.round(cx - half), base - h + 5, w, 1, P.marble[1]);
  return img;
}

// A terracotta amphora: tall, with a narrow neck and two handles.
export function amphora(img, cx, base, { r, h }) {
  const colors = P.terracotta;
  for (let y = base - h; y <= base; y++) {
    const k = (y - (base - h)) / h;
    const belly = Math.sin(Math.min(1, k * 1.25) * Math.PI) ** 0.7 * (k < 0.15 ? 0.45 : 1);
    const wy = Math.max(1.6, r * belly);
    for (let x = Math.floor(cx - wy); x <= Math.ceil(cx + wy); x++) {
      const nx = (x + 0.5 - cx) / wy;
      if (Math.abs(nx) > 1) continue;
      img.set(x, y, tone(colors, 0.72 - nx * 0.45 - k * 0.18 + (y === base ? -0.3 : 0), x, y, 0.5));
    }
  }
  img.rect(cx - 3, base - h - 2, 7, 2, (x, y) => tone(colors, y === base - h - 2 ? 0.9 : 0.6, x, y));
  img.rect(Math.round(cx - r * 0.7), base - Math.round(h * 0.55), Math.round(r * 1.4), 1, colors[2]);
  for (const s of [-1, 1]) {
    img.line(cx + s * 3, base - h + 1, cx + s * (r - 1), base - h + 3, colors[1]);
    img.line(cx + s * (r - 1), base - h + 3, cx + s * (r - 2), base - h + 7, colors[1]);
  }
  return img;
}

// Sway: each row shifts in proportion to its height above `foot`.
export function swayRow(amount, foot, height, power = 2) {
  return (y) => amount * Math.max(0, Math.min(1, (foot - y) / height)) ** power;
}

export const wave = (i, n) => Math.sin((i / n) * Math.PI * 2);

// A sprite drawn on its own layer, outlined in its own darker shade, then laid over its soft ground shadow.
export function compose(w, h, { shadow, body, skipBottom = true }) {
  const out = new Img(w, h);
  if (shadow) softShadow(out, ...shadow);
  const layer = new Img(w, h);
  body(layer);
  selout(layer, { skipBottom });
  return out.blit(layer, 0, 0);
}
