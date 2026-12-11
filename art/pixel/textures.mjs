import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Img, bayer, darker, decodePNG, fbm, rgba } from '../../scripts/pixel/lib.mjs';
import { P, tone } from './draw.mjs';

// Ground textures from Midjourney: tex-<name>.png in art/midjourney/in (or $GARDEN_TEXTURES), plus tex-<name>-2.png
// and up for variants. Each keeps its shapes and loses its colours: it is recoloured onto palette ramps, and the ground
// still lights it. A texture that isn't there leaves the procedural paint in place.
//
// Pixel art drawn big (its fake pixels on a regular grid) is snapped back to its real pixels, reduced by `reduce` with
// a mode filter that keeps outlines, and laid pixel-exact: PIXEL texels per tile, each on two screen pixels. Anything
// else is painted detail: it is averaged down to TEXEL texels per tile and dithered. Only pixel art stays crisp.
export const DIR = resolve(process.env.GARDEN_TEXTURES ?? join(dirname(fileURLToPath(import.meta.url)), '../midjourney/in'));

// `screen` textures are drawn at the game's angle and tiled across the screen, `size` art px wide. `ground` textures
// are drawn top-down, lit from the left, and laid flat on the ground, `span` tiles wide. Either keeps its source's
// aspect, so a strip cut from a larger image works too. The first ramp is the
// material; the others are what else it holds (moss in the grout, leaves in the dirt). `contrast` is how much of the
// ramp the texture's light and dark span; the ground's own light and shade still come on top.
export const SPECS = {
  grass: { space: 'screen', size: 256, ramps: [P.grass], contrast: 0.5 },
  cobble: { space: 'ground', span: 1.5, ramps: [P.sand, P.grass, P.terracotta], contrast: 0.8, reduce: 3 },
  dirt: { space: 'ground', span: 2, ramps: [P.soil, P.oliveLeaf], contrast: 0.8 },
  sand: { space: 'ground', span: 2, ramps: [P.sand, P.stone], contrast: 0.8 },
  forestFloor: { space: 'ground', span: 3, ramps: [P.forestFloor, P.bark, P.oliveLeaf], contrast: 0.8 },
};

// Texels per tile along u or v for painted textures: a tile's edge is √(32² + 16²) ≈ 36 art px long.
const TEXEL = 36;
// For pixel art: 32 per tile puts each texel on exactly two screen pixels, so lines step 2:1 like the sprites'.
const PIXEL = 32;
// Quantised levels in pixel art; the darkest is the outline.
const LEVELS = 6;
const OUTLINE = 255;
const mod = (a, n) => ((a % n) + n) % n;

// Average the source down to w×h texels, wrapping, so a seamless source stays seamless.
function shrink(src, w, h) {
  const out = new Float32Array(w * h * 3);
  const [sx, sy] = [src.w / w, src.h / h];
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      let [r, g, b, n] = [0, 0, 0, 0];
      for (let y = Math.floor(ty * sy); y < Math.max(Math.floor(ty * sy) + 1, Math.floor((ty + 1) * sy)); y++)
        for (let x = Math.floor(tx * sx); x < Math.max(Math.floor(tx * sx) + 1, Math.floor((tx + 1) * sx)); x++) {
          const i = (mod(y, src.h) * src.w + mod(x, src.w)) * 4;
          [r, g, b, n] = [r + src.d[i], g + src.d[i + 1], b + src.d[i + 2], n + 1];
        }
      out.set([r / n, g / n, b / n], (ty * w + tx) * 3);
    }
  return out;
}

const chroma = (r, g, b) => {
  const s = r + g + b + 1;
  return [r / s, g / s];
};
const rampChroma = (ramp) => {
  const cs = ramp.map((c) => chroma(...rgba(c)));
  return [0, 1].map((k) => cs.reduce((s, c) => s + c[k], 0) / cs.length);
};

// One texel grid: which ramp each texel takes, and how light it is on that ramp. Levels are the source's luminance
// stretched between its 2nd and 98th percentiles. Ramps are picked by hue, after white-balancing the source so its
// average hue is the material's; the material wins near-ties so stray tints don't speckle.
function recolour(src, w, h, { ramps, contrast }) {
  const rgb = shrink(src, w, h);
  const n = w * h;
  const lum = new Float32Array(n);
  const mean = [0, 0];
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const c = chroma(r, g, b);
    mean[0] += c[0] / n;
    mean[1] += c[1] / n;
  }
  const sorted = Float32Array.from(lum).sort();
  const [lo, hi] = [sorted[Math.floor(n * 0.02)], sorted[Math.floor(n * 0.98)]];
  const targets = ramps.map(rampChroma);
  const shift = [targets[0][0] - mean[0], targets[0][1] - mean[1]];
  const ramp = new Uint8Array(n);
  const level = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = chroma(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
    let best = 0;
    let bd = Infinity;
    targets.forEach((t, k) => {
      const d = ((c[0] + shift[0] - t[0]) ** 2 + (c[1] + shift[1] - t[1]) ** 2) * (k ? 1 : 0.6);
      if (d < bd) [bd, best] = [d, k];
    });
    ramp[i] = best;
    level[i] = 0.5 + contrast * (Math.max(0, Math.min(1, (lum[i] - lo) / (hi - lo || 1))) - 0.5);
  }
  return { w, h, ramp, level };
}

const lumAt = (img, x, y) => {
  const i = (y * img.w + x) * 4;
  return 0.299 * img.d[i] + 0.587 * img.d[i + 1] + 0.114 * img.d[i + 2];
};

// The pitch and phase of a regular grid of fake pixels: the strongest frequency in the column edge profile. Null when
// no frequency stands well clear of the rest, as in painted art.
function pixelGrid(img) {
  const prof = new Float64Array(img.w);
  for (let x = 1; x < img.w; x++) for (let y = 0; y < img.h; y += 2) prof[x] += Math.abs(lumAt(img, x, y) - lumAt(img, x - 1, y));
  const mean = prof.reduce((a, b) => a + b, 0) / prof.length;
  const scan = [];
  for (let pitch = 3; pitch <= 24; pitch += 0.01) {
    let [re, im] = [0, 0];
    for (let i = 0; i < prof.length; i++) {
      const a = (2 * Math.PI * i) / pitch;
      re += (prof[i] - mean) * Math.cos(a);
      im += (prof[i] - mean) * Math.sin(a);
    }
    scan.push({ pitch, mag: Math.hypot(re, im), phase: mod((Math.atan2(im, re) / (2 * Math.PI)) * pitch, pitch) });
  }
  const best = scan.reduce((a, b) => (b.mag > a.mag ? b : a));
  const median = scan.map((s) => s.mag).sort((a, b) => a - b)[scan.length >> 1];
  return best.mag > median * GRID_CLARITY ? best : null;
}
const GRID_CLARITY = 8;

// Back to real pixels: the median luminance of each cell's inner half, quantised to LEVELS by 1-D k-means.
function snap(img, { pitch, phase }) {
  const [n, m] = [Math.round(img.w / pitch), Math.round(img.h / pitch)];
  const L = new Float32Array(n * m);
  for (let cy = 0; cy < m; cy++)
    for (let cx = 0; cx < n; cx++) {
      const vals = [];
      for (let y = Math.floor(phase + (cy + 0.25) * pitch); y < Math.ceil(phase + (cy + 0.75) * pitch); y++)
        for (let x = Math.floor(phase + (cx + 0.25) * pitch); x < Math.ceil(phase + (cx + 0.75) * pitch); x++) vals.push(lumAt(img, mod(x, img.w), mod(y, img.h)));
      vals.sort((a, b) => a - b);
      L[cy * n + cx] = vals[vals.length >> 1];
    }
  const sorted = Float32Array.from(L).sort();
  let c = Array.from({ length: LEVELS }, (_, k) => sorted[Math.floor(((k + 0.5) / LEVELS) * sorted.length)]);
  const nearest = (v) => c.reduce((b, ck, k) => (Math.abs(v - ck) < Math.abs(v - c[b]) ? k : b), 0);
  for (let it = 0; it < 30; it++) {
    const [sum, cnt] = [new Float64Array(LEVELS), new Float64Array(LEVELS)];
    for (const v of L) {
      const k = nearest(v);
      sum[k] += v;
      cnt[k]++;
    }
    c = c.map((v, k) => (cnt[k] ? sum[k] / cnt[k] : v)).sort((a, b) => a - b);
  }
  return { n, m, Q: Uint8Array.from(L, nearest) };
}

// Reduce by f: each block takes its most common level, except that the outline wins wherever it covers a quarter of
// the block, so one-pixel outlines survive.
function pixelRecolour(img, grid, f) {
  const { n, m, Q } = snap(img, grid);
  const [w, h] = [Math.floor(n / f), Math.floor(m / f)];
  const ramp = new Uint8Array(w * h);
  const level = new Float32Array(w * h);
  for (let by = 0; by < h; by++)
    for (let bx = 0; bx < w; bx++) {
      const count = new Array(LEVELS).fill(0);
      for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) count[Q[(by * f + y) * n + bx * f + x]]++;
      let k = count.indexOf(Math.max(...count));
      if (count[0] * 4 >= f * f) k = 0;
      ramp[by * w + bx] = k ? 0 : OUTLINE;
      level[by * w + bx] = (k - 1) / (LEVELS - 2);
    }
  return { w, h, ramp, level, density: PIXEL, dither: 0 };
}

function load(name, spec) {
  const files = [`tex-${name}.png`, ...Array.from({ length: 7 }, (_, i) => `tex-${name}-${i + 2}.png`)].map((f) => join(DIR, f)).filter(existsSync);
  if (!files.length) return null;
  const w = spec.space === 'screen' ? spec.size : Math.round(spec.span * TEXEL);
  const grids = files.map((f) => {
    const src = decodePNG(readFileSync(f));
    const grid = pixelGrid(src);
    if (grid) return pixelRecolour(src, grid, spec.reduce ?? 1);
    return { ...recolour(src, w, Math.round((w * src.h) / src.w), spec), density: TEXEL, dither: 0.3 };
  });
  const seed = [...name].reduce((s, ch) => s + ch.charCodeAt(0), 0);

  // Variants take turns in broad patches with a dithered seam, so the repeat is hard to spot.
  const pick = ({ u, v, x, y }) => {
    if (grids.length === 1) return grids[0];
    const t = (fbm(u * 0.2, v * 0.2, seed) - 0.25) / 0.5 + (bayer(x, y) - 0.5) * 0.12;
    return grids[Math.max(0, Math.min(grids.length - 1, Math.floor(t * grids.length)))];
  };
  const texel = (p) => {
    const g = pick(p);
    const [tx, ty] = spec.space === 'screen' ? [mod(p.x, g.w), mod(p.y, g.h)] : [mod(Math.floor(p.u * g.density), g.w), mod(Math.floor(p.v * g.density), g.h)];
    return [g, ty * g.w + tx];
  };
  return {
    files,
    grids,
    // The texture's colour at p = { u, v, x, y }, `shift` lighter (negative is darker) on its ramp.
    at(p, shift = 0) {
      const [g, i] = texel(p);
      return colourOf(spec, g, i, shift, p.x, p.y);
    },
  };
}

const outline = (spec) => darker(rgba(spec.ramps[0][0]));
const colourOf = (spec, g, i, shift, x, y) => (g.ramp[i] === OUTLINE ? outline(spec) : tone(spec.ramps[g.ramp[i]], g.level[i] + shift, x, y, g.dither));

export const textures = Object.fromEntries(Object.entries(SPECS).map(([name, spec]) => [name, load(name, spec)]).filter(([, t]) => t));

// Every loaded texture, recoloured and tiled 2×2 so seams show, at 3× for eyeballing. Null when none loaded.
export function textureSheet() {
  const cells = Object.entries(textures).flatMap(([name, t]) => t.grids.map((g) => ({ name, g })));
  if (!cells.length) return null;
  const SCALE = 3;
  const pad = 8;
  const img = new Img(cells.reduce((s, c) => s + c.g.w * 2 + pad, 0) * SCALE, Math.max(...cells.map((c) => c.g.h * 2)) * SCALE);
  img.rect(0, 0, img.w, img.h, P.slate);
  let ox = 0;
  for (const { name, g } of cells) {
    for (let y = 0; y < g.h * 2; y++)
      for (let x = 0; x < g.w * 2; x++) {
        const i = mod(y, g.h) * g.w + mod(x, g.w);
        img.rect((ox + x) * SCALE, y * SCALE, SCALE, SCALE, colourOf(SPECS[name], g, i, 0, x, y));
      }
    ox += g.w * 2 + pad;
  }
  return img;
}
