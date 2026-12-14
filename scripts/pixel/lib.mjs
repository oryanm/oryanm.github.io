import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

// Keep the `n` most used RGBA colours and move every other pixel to the nearest of them, in place, so a large image
// with a long tail of rare blends still encodes indexed.
export function quantize(img, n = 256) {
  const { d } = img;
  const key = (i) => ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
  const counts = new Map();
  for (let i = 0; i < d.length; i += 4) counts.set(key(i), (counts.get(key(i)) ?? 0) + 1);
  if (counts.size <= n) return img;
  const keep = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => [k >>> 24, (k >>> 16) & 255, (k >>> 8) & 255, k & 255]);
  const kept = new Set(keep.map((c) => ((c[0] << 24) | (c[1] << 16) | (c[2] << 8) | c[3]) >>> 0));
  const nearest = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const k = key(i);
    if (kept.has(k)) continue;
    if (!nearest.has(k)) {
      let best = keep[0];
      let bd = Infinity;
      for (const c of keep) {
        const dist = (c[0] - d[i]) ** 2 * 2 + (c[1] - d[i + 1]) ** 2 * 3 + (c[2] - d[i + 2]) ** 2 + (c[3] - d[i + 3]) ** 2 * 4;
        if (dist < bd) [bd, best] = [dist, c];
      }
      nearest.set(k, best);
    }
    d.set(nearest.get(k), i);
  }
  return img;
}

// Whether encodePNG can write the image indexed: at most 256 RGBA colours, every transparent pixel counting as one.
export function fitsPalette(img) {
  const { d } = img;
  const seen = new Set();
  for (let i = 0; i < d.length && seen.size <= 256; i += 4) seen.add(d[i + 3] === 0 ? 0 : ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0);
  return seen.size <= 256;
}

// Lossless WebP through the pinned @jsquash/webp build of libwebp. Its WebAssembly is compiled from the package's own
// files, as Node can't fetch them. Every visible pixel comes back exactly; a transparent one keeps no colour.
const webp = {};
const wasm = async (path) => WebAssembly.compile(readFileSync(fileURLToPath(import.meta.resolve(`@jsquash/webp/codec/${path}`))));
async function codec(kind) {
  webp[kind] ??= (async () => {
    const mod = await (kind === 'encode' ? import('@jsquash/webp/encode.js') : import('@jsquash/webp/decode.js'));
    await mod.init(await wasm(kind === 'encode' ? 'enc/webp_enc_simd.wasm' : 'dec/webp_dec.wasm'));
    return mod.default;
  })();
  return webp[kind];
}

export async function encodeWebP(img) {
  const data = new Uint8ClampedArray(img.d.buffer, img.d.byteOffset, img.d.length);
  return Buffer.from(await (await codec('encode'))({ data, width: img.w, height: img.h }, { lossless: 1, quality: 100 }));
}

export async function decodeWebP(buf) {
  const { data, width, height } = await (await codec('decode'))(buf);
  const img = new Img(width, height);
  img.d.set(data);
  return img;
}

// Indexed (colour type 3) when the image has at most 256 RGBA colours, truecolour otherwise.
export function encodePNG(img) {
  const { w, h, d } = img;
  const index = new Map();
  for (let i = 0; i < d.length && index.size <= 256; i += 4) {
    const key = d[i + 3] === 0 ? 0 : ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
    if (!index.has(key)) index.set(key, index.size);
  }
  const indexed = index.size <= 256;
  const depth = !indexed ? 8 : index.size <= 2 ? 1 : index.size <= 4 ? 2 : index.size <= 16 ? 4 : 8;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth;
  ihdr[9] = indexed ? 3 : 6;
  const stride = indexed ? Math.ceil((w * depth) / 8) : w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (stride + 1) + 1;
    if (!indexed) {
      Buffer.from(d.buffer, d.byteOffset + y * w * 4, w * 4).copy(raw, row);
      continue;
    }
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const key = d[i + 3] === 0 ? 0 : ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
      const bit = x * depth;
      raw[row + (bit >> 3)] |= index.get(key) << (8 - depth - (bit & 7));
    }
  }
  const chunks = [chunk('IHDR', ihdr)];
  if (indexed) {
    const keys = [...index.keys()];
    chunks.push(chunk('PLTE', Buffer.from(keys.flatMap((k) => [(k >>> 24) & 255, (k >>> 16) & 255, (k >>> 8) & 255]))));
    chunks.push(chunk('tRNS', Buffer.from(keys.map((k) => k & 255))));
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ...chunks,
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Decode a non-interlaced PNG of any colour type at 8 or 16 bits per channel into an Img.
export function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let w = 0;
  let h = 0;
  let depth = 0;
  let type = 0;
  let plte = null;
  let trns = null;
  const idat = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    const kind = buf.toString('ascii', at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (kind === 'IHDR') {
      [w, h, depth, type] = [data.readUInt32BE(0), data.readUInt32BE(4), data[8], data[9]];
      if (data[12]) throw new Error('interlaced PNGs are not supported; re-save without interlacing');
      if (depth < 8 && type !== 3) throw new Error(`unsupported PNG bit depth ${depth}`);
    } else if (kind === 'PLTE') plte = data;
    else if (kind === 'tRNS') trns = data;
    else if (kind === 'IDAT') idat.push(data);
    at += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const bpp = Math.max(1, (channels * depth) >> 3);
  const stride = Math.ceil((w * channels * depth) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  const rows = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? rows[row + i - bpp] : 0;
      const b = y ? rows[row - stride + i] : 0;
      const c = i >= bpp && y ? rows[row - stride + i - bpp] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      rows[row + i] = (raw[src + i] + pred) & 255;
    }
  }
  const img = new Img(w, h);
  const sample = (y, k) => (depth === 16 ? rows[y * stride + k * 2] : depth === 8 ? rows[y * stride + k] : (rows[y * stride + ((k * depth) >> 3)] >> (8 - depth - ((k * depth) & 7))) & ((1 << depth) - 1));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const s = (k) => sample(y, x * channels + k);
      let px;
      if (type === 3) {
        const p = s(0);
        px = [plte[p * 3], plte[p * 3 + 1], plte[p * 3 + 2], trns && p < trns.length ? trns[p] : 255];
      } else if (type === 0 || type === 4) px = [s(0), s(0), s(0), type === 4 ? s(1) : 255];
      else px = [s(0), s(1), s(2), type === 6 ? s(3) : 255];
      img.d.set(px, i);
    }
  return img;
}

const parsed = new Map();
export function rgba(c) {
  if (c === null || c === undefined) return null;
  if (Array.isArray(c)) return c;
  let v = parsed.get(c);
  if (!v) {
    const s = c.replace('#', '');
    v = [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), s.length > 6 ? parseInt(s.slice(6, 8), 16) : 255];
    parsed.set(c, v);
  }
  return v;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// Pick from a dark→light ramp at continuous level t (0..1) with ordered dithering.
export function ramp(colors, t, x, y) {
  const s = Math.max(0, Math.min(0.9999, t)) * (colors.length - 1);
  const i = Math.floor(s);
  return colors[Math.min(colors.length - 1, i + (s - i > bayer(x, y) ? 1 : 0))];
}

export class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8Array(w * h * 4);
  }
  in(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (!this.in(x, y)) return;
    const i = (y * this.w + x) * 4;
    const v = rgba(c);
    if (!v) {
      this.d[i + 3] = 0;
      return;
    }
    if (v[3] < 255) {
      const a = v[3] / 255;
      const da = this.d[i + 3] / 255;
      const oa = a + da * (1 - a);
      for (let k = 0; k < 3; k++) this.d[i + k] = Math.round((v[k] * a + this.d[i + k] * da * (1 - a)) / (oa || 1));
      this.d[i + 3] = Math.round(oa * 255);
      return;
    }
    this.d[i] = v[0];
    this.d[i + 1] = v[1];
    this.d[i + 2] = v[2];
    this.d[i + 3] = 255;
  }
  get(x, y) {
    if (!this.in(x, y)) return null;
    const i = (y * this.w + x) * 4;
    return this.d[i + 3] === 0 ? null : [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }
  alpha(x, y) {
    return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, typeof c === 'function' ? c(Math.round(x + i), Math.round(y + j)) : c);
    return this;
  }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, typeof c === 'function' ? c(x0, y0) : c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return this;
  }
  // Fill every pixel whose centre passes `test`; `color` may be a function of (x, y).
  fill(x0, y0, x1, y1, test, color) {
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++)
      for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) if (test(x, y)) this.set(x, y, typeof color === 'function' ? color(x, y) : color);
    return this;
  }
  ellipse(cx, cy, rx, ry, color) {
    return this.fill(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1, color);
  }
  // A lit ball: ramp is dark→light, light comes from the upper left.
  ball(cx, cy, rx, ry, colors, bias = 0) {
    return this.fill(
      cx - rx - 1,
      cy - ry - 1,
      cx + rx + 1,
      cy + ry + 1,
      (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1,
      (x, y) => {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const t = 0.55 - nx * 0.35 - ny * 0.45 + bias;
        return ramp(colors, t, x, y);
      },
    );
  }
  poly(pts, color) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const inside = (x, y) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    return this.fill(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => inside(x + 0.5, y + 0.5), color);
  }
  blit(src, dx, dy, { flip = false } = {}) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(flip ? src.w - 1 - x : x, y);
        if (c) this.set(dx + x, dy + y, c);
      }
    return this;
  }
  // 1px outline around opaque pixels (4-neighbour), drawn into transparent pixels only.
  outline(c, { skipBottom = false } = {}) {
    const marks = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.alpha(x, y)) continue;
        const solid = (i, j) => this.alpha(i, j) === 255;
        const n = solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || (!skipBottom && solid(x, y + 1));
        if (n) marks.push([x, y]);
      }
    for (const [x, y] of marks) this.set(x, y, c);
    return this;
  }
  clone() {
    const o = new Img(this.w, this.h);
    o.d.set(this.d);
    return o;
  }
  map(fn) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.get(x, y);
        if (c) this.set(x, y, fn(c, x, y) ?? null);
      }
    return this;
  }
}

// Shift each row by dx(y): wind sway for foliage and fabric.
export function shear(src, dx) {
  const o = new Img(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    const s = Math.round(dx(y));
    for (let x = 0; x < src.w; x++) {
      const c = src.get(x - s, y);
      if (c) o.set(x, y, c);
    }
  }
  return o;
}

export function shift(src, dx, dy) {
  return new Img(src.w, src.h).blit(src, dx, dy);
}

export function strip(frames) {
  const { w, h } = frames[0];
  const out = new Img(w * frames.length, h);
  frames.forEach((f, i) => out.blit(f, i * w, 0));
  return out;
}

// Hit polygon: union of opaque pixels over every frame, traced as left and right edges of 2px row bands.
export function hullOf(frames, scale) {
  const { w, h } = frames[0];
  const BAND = 2;
  const left = [];
  const right = [];
  for (let y0 = 0; y0 < h; y0 += BAND) {
    let min = Infinity;
    let max = -Infinity;
    for (let y = y0; y < Math.min(h, y0 + BAND); y++)
      for (const f of frames)
        for (let x = 0; x < w; x++)
          if (f.alpha(x, y) > 200) {
            min = Math.min(min, x);
            max = Math.max(max, x + 1);
          }
    if (min === Infinity) continue;
    const y1 = Math.min(h, y0 + BAND);
    left.push([min, y0], [min, y1]);
    right.push([max, y0], [max, y1]);
  }
  if (left.length === 0) return `polygon(0px 0px, ${w * scale}px 0px, ${w * scale}px ${h * scale}px)`;
  const pts = simplify([...left, ...right.reverse()]);
  return `polygon(${pts.map(([x, y]) => `${x * scale}px ${y * scale}px`).join(', ')})`;
}

function simplify(pts) {
  const out = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push(p);
    while (out.length >= 3) {
      const [a, b, c] = out.slice(-3);
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) !== 0) break;
      out.splice(out.length - 2, 1);
    }
  }
  return out;
}

// Deterministic value noise, tileable when `period` is given.
export function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y, s = 0, period = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const w = (a) => (period ? ((a % period) + period) % period : a);
  const g = (i, j) => hash(w(xi + i), w(yi + j), s);
  const sm = (t) => t * t * (3 - 2 * t);
  const a = g(0, 0) + (g(1, 0) - g(0, 0)) * sm(fx);
  const b = g(0, 1) + (g(1, 1) - g(0, 1)) * sm(fx);
  return a + (b - a) * sm(fy);
}

export function fbm(x, y, s = 0, oct = 3, period = 0) {
  let t = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    t += noise(x * f, y * f, s + i * 17, period ? period * f : 0) * amp;
    amp /= 2;
    f *= 2;
  }
  return t / (1 - 2 ** -oct);
}

// The outline colour for an edge: the local colour, darker and shifted cool.
export function darker(c, k = 0.52) {
  return [Math.round(c[0] * k * 0.92), Math.round(c[1] * k), Math.round(Math.min(255, c[2] * k * 1.18 + 6)), 255];
}

// A 1px selective outline: each empty pixel touching the sprite takes a darker shade of the colour it touches.
// Particles (alpha 254) and soft shadows (alpha < 250) don't get one.
export function selout(img, { skipBottom = false, k = 0.52 } = {}) {
  const marks = [];
  const solid = (x, y) => img.alpha(x, y) >= 250 && img.alpha(x, y) !== 254;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (solid(x, y)) continue;
      const from = solid(x, y + 1) ? [x, y + 1] : solid(x - 1, y) ? [x - 1, y] : solid(x + 1, y) ? [x + 1, y] : solid(x, y - 1) && !skipBottom ? [x, y - 1] : null;
      if (from) marks.push([x, y, darker(img.get(...from), k)]);
    }
  for (const [x, y, c] of marks) img.set(x, y, c);
  return img;
}
