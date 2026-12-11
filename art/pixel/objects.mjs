import { Img, P, box, compose, cylinder, fx, hash, iso, leaves, limb, selout, shear, softShadow, tone, wave } from './draw.mjs';
import { HAMMOCK_LOW } from './features.mjs';
import { fromStrips } from './strips.mjs';

const clip = (n, ms, draw, loop) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });

// A stroke of width w from (x0, y0) to (x1, y1); `c` may be a function of (x, y, t along the stroke).
function thick(img, x0, y0, x1, y1, w, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    img.rect(Math.round(x - (w - 1) / 2), Math.round(y - (w - 1) / 2), w, w, typeof c === 'function' ? (xx, yy) => c(xx, yy, i / n) : c);
  }
}

function glyphZ(img, x, y, c) {
  img.rect(x, y, 5, 1, c);
  img.set(x + 3, y + 1, c);
  img.set(x + 2, y + 2, c);
  img.set(x + 1, y + 3, c);
  img.rect(x, y + 4, 5, 1, c);
}

function note(img, x, y, c) {
  img.ellipse(x + 1.5, y + 7, 2, 1.5, c);
  img.rect(x + 3, y, 1, 7, c);
  img.line(x + 3, y, x + 6, y + 2, c);
}

// ---------- book: tooled leather, gilt emblem, a ribbon bookmark ----------
function closedBook(img, cx, cy, f, n) {
  box(img, cx, cy, 0.24, 0.17, 7, {
    top: (x, y) => tone(P.leather, 0.85 - (x - cx) / 50 + (y - cy) / 60, x, y),
    left: (x, y) => ((y + Math.round(x / 2)) % 2 ? P.paper[3] : P.paper[1]),
    right: (x, y) => ((y - Math.round(x / 2)) % 2 ? P.paper[1] : P.paper[0]),
  });
  const t = { x: cx, y: cy - 7 };
  const inner = (du, dv) => {
    const p = iso(du, dv);
    return [t.x + p.x, t.y + p.y];
  };
  const r = [inner(-0.19, -0.12), inner(0.19, -0.12), inner(0.19, 0.12), inner(-0.19, 0.12)];
  for (let i = 0; i < 4; i++) img.line(...r[i], ...r[(i + 1) % 4], P.leather[1]);
  img.poly([[t.x, t.y - 4], [t.x + 6, t.y], [t.x, t.y + 4], [t.x - 6, t.y]], (x, y) => (x + y < t.x + t.y ? P.gold[2] : P.gold[1]));
  img.rect(t.x - 1, t.y - 1, 2, 2, P.gold[3]);
  const glint = Math.floor((f / n) * 16) - 4;
  if (glint >= -3 && glint <= 3) {
    img.set(t.x + glint, t.y - 1, P.paper[3]);
    img.set(t.x + glint + 1, t.y, P.paper[3]);
  }
  const rb = iso(0.24, 0.17);
  const rx = cx + rb.x - 6;
  const ry = cy + rb.y - 2;
  for (let k = 0; k < 6; k++) img.rect(rx + Math.round(Math.sin((k + f) * 0.9) * (k / 4)), ry + k, 2, 1, k > 3 ? P.cloth[1] : P.cloth[3]);
}

function book(f, n, mode) {
  return compose(64, 60, {
    shadow: [34, 49, 18, 6],
    body(img) {
      if (mode === 'idle') return closedBook(img, 32, 48, f, n);
      // flinch
      const hop = [0, -6, -8, -4, -2, 0][f] ?? 0;
      const sh = [0, 2, -2, 2, -2, 0][f] ?? 0;
      closedBook(img, 32 + sh, 48 + hop, 0, n);
      if (f > 0 && f < 5) {
        img.rect(46, 18 + hop, 2, 8, P.cloth[3]);
        img.rect(46, 28 + hop, 2, 2, P.cloth[3]);
        img.rect(18, 24 + hop + (f % 2) * 2, 2, 2, fx(P.water[5]));
        img.rect(18, 26 + hop + (f % 2) * 2, 2, 2, fx(P.foam));
      }
    },
  });
}

// ---------- papers: a plank crate of drafts and scrolls ----------
function crate(img, cx, cy) {
  box(img, cx, cy, 0.27, 0.27, 18, {
    top: P.wood[0],
    left: (x, y) => ((y - Math.round((x - cx) / 2)) % 6 === 0 ? P.wood[1] : tone(P.wood, 0.72 + hash(0, Math.floor((y - (x - cx) / 2) / 6), 3) * 0.12, x, y)),
    right: (x, y) => ((y + Math.round((x - cx) / 2)) % 6 === 0 ? P.wood[0] : tone(P.wood, 0.4, x, y)),
  });
  const L = iso(-0.27, 0.27);
  const R = iso(0.27, -0.27);
  img.line(cx + L.x + 1, cy + L.y - 1, cx + L.x + 1, cy + L.y - 17, P.wood[2]);
  img.line(cx + R.x - 1, cy + R.y - 1, cx + R.x - 1, cy + R.y - 17, P.wood[0]);
  img.line(cx, cy + 16, cx, cy - 1, P.wood[1]);
}

function papers(f, n, mode) {
  const sheet = (img, x, y, lean, burnt = 0, shade = 0) => {
    for (let k = 0; k < 16; k++) {
      const xx = x + Math.round((k * lean) / 16);
      for (let j = 0; j < 10; j++) {
        const char = k < burnt * 2 || j >= 10 - Math.max(0, burnt * 2 - 6);
        const c = burnt && char ? (k < burnt * 2 - 2 ? P.ink : P.wood[1]) : j === 0 ? P.paper[1] : (k + j) % 5 === 0 && k > 3 && k < 13 && j > 1 && j < 8 ? P.paper[1] : P.paper[3 - shade];
        img.set(xx + j, y - k + Math.floor(j / 2), c);
      }
    }
  };
  return compose(60, 68, {
    shadow: [32, 59, 20, 7],
    body(img) {
      const cx = 30;
      const cy = 58;
      crate(img, cx, cy);
      const burnt = mode === 'singe' ? Math.min(5, f + 1) : 0;
      const flutter = mode === 'idle' ? (f % 2) * 2 : 0;
      sheet(img, cx - 12, cy - 18, -4, burnt, 1);
      sheet(img, cx - 2, cy - 16 - flutter, 2, burnt, 0);
      img.rect(cx + 2, cy - 26, 14, 6, (x, y) => tone(P.paper, y === cy - 26 ? 1 : y > cy - 22 ? 0.35 : 0.7, x, y));
      img.ellipse(cx + 16, cy - 23, 2, 3, P.paper[1]);
      img.set(cx + 16, cy - 23, P.paper[0]);
      img.rect(cx + 8, cy - 26, 2, 6, P.cloth[3]);
      img.rect(cx + 9, cy - 20, 1, 3, P.cloth[2]);
      if (mode === 'singe') {
        for (let k = 0; k < 8; k++) {
          const t = (k / 8 + f / n) % 1;
          img.rect(cx - 8 + k * 3 + Math.sin(t * 7) * 3, cy - 36 - t * 24, 2, 2, fx(k % 2 ? P.smoke[2] : P.smoke[1]));
        }
        if (f > 1) for (let k = 0; k < 4; k++) img.rect(cx - 10 + k * 6, cy - 34 + ((f + k) % 2) * 2, 2, 3, k % 2 ? P.fire[4] : P.fire[3]);
      }
    },
  });
}

// ---------- door: a free-standing Roman doorway, warm light through it ----------
function door(f, n, mode) {
  return compose(60, 104, {
    shadow: [34, 84, 22, 7],
    body(img) {
      const pv = { x: 30, y: mode === 'open' ? 90 : 80 };
      const H = 64;
      const y = (x) => pv.y + (x - pv.x) / 2;
      const open = mode === 'open' ? 0.75 : f === 2 ? 0.12 : 0;
      for (let x = pv.x - 12; x <= pv.x + 12; x++)
        for (let k = 1; k < H; k++) {
          const sparkle = hash(x, k + f * 7, 3) < (mode === 'open' ? 0.08 : 0.03);
          img.set(x, Math.round(y(x) - k), sparkle ? P.glow : tone(P.lamp, 0.35 + (k / H) * 0.6, x, k, 0.8));
        }
      const leafW = Math.round(24 * (1 - open));
      for (let i = 0; i <= leafW; i++) {
        const x = pv.x - 12 + i;
        const drop = Math.round(i * open * 0.5);
        for (let k = 1; k < H; k++) {
          const yy = Math.round(y(pv.x - 12) + i * 0.5 * (1 - open) + drop - k);
          const plank = i % 6 === 0;
          const stud = k % 12 === 6 && i % 6 === 3;
          const band = k === 12 || k === H - 12;
          img.set(x, yy, stud ? P.bronze[5] : band ? P.bronze[2] : tone(P.wood, (plank ? 0.22 : 0.55 + hash(Math.floor(i / 6), 0, 9) * 0.12) - open * 0.3, x, yy));
        }
      }
      if (open < 0.5) {
        img.ellipse(pv.x + 6, y(pv.x + 6) - 28, 2.5, 2.5, P.bronze[3]);
        img.set(pv.x + 5, Math.round(y(pv.x + 5) - 29), P.bronze[5]);
      }
      for (let x = pv.x - 17; x <= pv.x + 17; x++) {
        const jamb = x < pv.x - 12 || x > pv.x + 12;
        if (jamb) for (let k = 0; k <= H + 2; k++) img.set(x, Math.round(y(x) - k), tone(P.marble, x < pv.x ? 0.92 - (x - pv.x + 17) * 0.08 : 0.42 - (x - pv.x - 13) * 0.05, x, k));
        img.set(x, Math.round(y(x) - H - 4), P.marble[5]);
        img.set(x, Math.round(y(x) - H - 3), P.marble[4]);
        img.set(x, Math.round(y(x) - H - 2), P.marble[2]);
        img.set(x, Math.round(y(x) - H - 1), P.marble[1]);
        const peak = Math.max(0, 8 - Math.abs(x - pv.x) * 0.45);
        for (let k = 0; k < peak; k++) img.set(x, Math.round(y(x) - H - 5 - k), tone(P.marble, k > peak - 2 ? 0.95 : 0.7, x, k));
      }
      if (mode === 'open')
        for (let k = 0; k < 8; k++) {
          const t = (k / 8 + f / n) % 1;
          img.rect(pv.x - 20 - t * 12 + Math.sin(k + t * 6) * 4, y(pv.x) - 16 - t * 36, 2, 2, fx(k % 2 ? P.lamp[2] : P.glow));
        }
    },
  });
}

// ---------- sapling: a young olive, staked and tied ----------
function sapling(f, n, mode) {
  const grow = mode === 'stretch' ? [0, 4, 8, 12, 8, 4][f] : 0;
  const droop = mode === 'drink' ? [4, 4, 2, 0, -2, 0][f] : 0;
  const base = compose(48, 80, {
    shadow: [26, 71, 15, 5],
    body(img) {
      img.ellipse(24, 70, 12, 5, (x, y) => tone(P.soil, 0.62 - (y - 66) * 0.07 - (x - 12) / 60, x, y));
      for (let k = 0; k < 5; k++) img.set(16 + k * 4, 68 + (k % 2), P.stone[3]);
      img.rect(30, 50, 2, 20, (x, y) => tone(P.wood, x === 30 ? 0.75 : 0.4, x, y));
      img.rect(30, 49, 2, 1, P.wood[4]);
      limb(img, 24, 70, 24 + (grow > 0 ? 1 : 0), 44 - grow, 4, 2, P.bark, 0.6);
      limb(img, 24, 54, 16, 46 - grow, 2, 1, P.bark, 0.6);
      img.rect(24, 56, 7, 2, P.cloth[3]);
      const bias = mode === 'drink' ? (f > 2 ? 0.16 : -0.14) : 0;
      leaves(img, 15, 42 - grow + droop, 10, 7, P.laurel, 41, { blob: 3, bias });
      leaves(img, 33, 39 - grow + droop, 10, 7, P.laurel, 42, { blob: 3, bias: bias - 0.06 });
      leaves(img, 24, 29 - grow + Math.max(0, droop - 2), 12, 9, P.laurel, 43, { blob: 3, bias: bias + 0.06 });
      if (mode === 'drink' && f > 1)
        for (let k = 0; k < 6; k++) {
          const t = (k / 6 + f / n) % 1;
          img.rect(12 + k * 5, 40 - t * 24, 1, 2, fx(k % 2 ? P.water[6] : P.foam));
        }
    },
  });
  if (mode === 'drink') return base;
  return shear(base, (y) => wave(f, n) * (mode === 'stretch' ? 1 : 2.2) * Math.max(0, (68 - y) / 52) ** 1.5);
}

// ---------- radio: a wooden cathedral set with a whip antenna ----------
function radio(f, n, mode) {
  // by the fire it sits on the far-left stones, clear of the flames
  const off = mode === 'tune' ? { x: -34, y: -10 } : { x: 0, y: 0 };
  return compose(96, 88, {
    shadow: [50 + off.x, 63 + off.y, 18, 6],
    body(img) {
      const sh = mode === 'fizz' ? [0, 2, -2, 2, 0, -2][f] : 0;
      const cx = 48 + sh + off.x;
      const cy = 62 + off.y;
      box(img, cx, cy, 0.26, 0.15, 26, {
        top: P.radio[3],
        left: (x, y) => tone(P.radio, 0.7 - (y - cy + 26) / 90 + ((x - cx) % 9 === 0 ? -0.15 : 0), x, y),
        right: (x, y) => tone(P.radio, 0.18, x, y),
      });
      const L = iso(-0.26, 0.15);
      const S = iso(0.26, 0.15);
      const E = iso(0.26, -0.15);
      img.poly([[cx + L.x, cy + L.y - 26], [cx + S.x, cy + S.y - 26], [cx + S.x - 4, cy + S.y - 34], [cx + L.x + 4, cy + L.y - 36]], (x, y) => tone(P.radio, 0.62 + (cy + L.y - 30 - y) * 0.03, x, y));
      img.poly([[cx + S.x, cy + S.y - 26], [cx + E.x, cy + E.y - 26], [cx + E.x - 3, cy + E.y - 33], [cx + S.x - 4, cy + S.y - 34]], P.radio[1]);
      img.line(cx + L.x + 4, cy + L.y - 36, cx + S.x - 4, cy + S.y - 34, P.radio[3]);
      const gx = cx + L.x + 4;
      const gy = cy + L.y - 22;
      for (let i = 0; i < 12; i++)
        for (let k = 0; k < 12; k++) img.set(gx + i, gy + k + Math.round(i * 0.45), (i + k) % 3 === 0 ? P.canvas[0] : i % 2 ? P.canvas[1] : P.canvas[2]);
      for (let i = 0; i < 9; i++) img.set(gx + 1 + i, gy + 17 + Math.round(i * 0.45), P.lamp[1]);
      const needle = gx + 2 + ((f * 2) % 7);
      img.rect(needle, gy + 16 + Math.round((needle - gx) * 0.45), 1, 2, P.ink);
      img.ellipse(gx + 1, gy + 23, 1.6, 1.6, P.bronze[4]);
      img.ellipse(gx + 10, gy + 27, 1.6, 1.6, P.bronze[4]);
      const ax = cx + S.x - 6;
      const ay = cy + S.y - 32;
      img.line(ax, ay, ax + 8, ay - 22, P.steel[3]);
      img.line(ax + 1, ay, ax + 9, ay - 22, P.steel[1]);
      const on = mode === 'fizz' ? f % 2 === 0 : f < n / 2;
      img.rect(ax + 8, ay - 25, 3, 3, on ? P.led : P.steel[1]);
      if (mode === 'idle') {
        const r = 4 + (f % 2) * 2;
        for (let k = 0; k < 3; k++) {
          img.set(gx - r - 2, gy + 4 + k * 2, P.linen[3]);
          img.set(gx - r - 4 - k, gy + 6 + k * 2, P.linen[2]);
        }
      }
      if (mode === 'fizz')
        for (let k = 0; k < 12; k++) {
          const t = (k / 12 + f / n) % 1;
          const x = cx - 16 + hash(k, 2, 4) * 32;
          img.rect(x, cy - 38 - t * 24, 2, 2, fx(k % 3 === 0 ? P.fire[5] : k % 3 === 1 ? P.water[6] : P.foam));
        }
      if (mode === 'tune')
        for (let k = 0; k < 3; k++) {
          const t = (k / 3 + f / n) % 1;
          note(img, cx - 18 + k * 10 + Math.round(Math.sin(t * 6) * 3), cy - 48 - Math.round(t * 32), t < 0.75 ? P.gold[2] : P.gold[1]);
        }
    },
  });
}

// ---------- stump: hollow, mossy, mushrooms, one blinking light inside ----------
function stump(f, n, mode) {
  const bob = mode === 'float' ? [0, 2, 4, 2, 0, -2][f] : 0;
  const W = 60;
  const H = 68;
  const img = new Img(W, H);
  if (mode === 'float') {
    for (let k = 0; k < 2; k++) {
      const r = 16 + ((f + k * 3) % n) * 2.8;
      img.fill(0, 0, W - 1, H - 1, (x, y) => Math.abs(Math.hypot((x + 0.5 - 30) / r, (y + 0.5 - 56) / (r / 2)) - 1) < 0.05, P.foamSoft);
    }
  } else softShadow(img, 33, 56, 22, 8);
  const body = new Img(W, H);
  const cy = 56 + bob;
  cylinder(body, 30, cy, 0.38, 20, P.bark, (x, y) => {
    const r = Math.hypot((x + 0.5 - 30) / 17.2, (y + 0.5 - (cy - 20)) / 8.6);
    if (r < 0.48) return r < 0.3 ? P.ink : P.soil[1];
    if (r < 0.6) return P.bark[1];
    return tone(P.wood, 0.9 - ((r * 14) % 2 < 1 ? 0.25 : 0) - (x - 30) / 80, x, y);
  });
  for (let x = 14; x < 46; x += 4) body.line(x, cy - 17 + (x % 3), x + (x % 8 === 2 ? 1 : 0), cy + 6, P.bark[1]);
  for (const [x, h] of [[16, 4], [22, 2], [40, 6], [44, 2]]) body.rect(x, cy - 20 - h - 2, 3, h + 3, (xx, yy) => tone(P.bark, 0.5 - (xx - x) * 0.15, xx, yy));
  leaves(body, 19, cy - 6, 6, 5, P.laurel, 52, { blob: 2, bias: 0.05, mass: false });
  leaves(body, 26, cy + 2, 6, 3, P.laurel, 53, { blob: 2, mass: false });
  const mush = (x, y, s) => {
    body.rect(x, y - 4, 2, 5, P.mushroom[2]);
    body.ellipse(x + 1, y - 5, s, s * 0.6, (xx, yy) => (yy < y - 5 ? P.mushroom[1] : P.mushroom[0]));
    body.set(x - 1, y - 6, P.mushroom[2]);
    body.set(x + 2, y - 7, P.mushroom[2]);
  };
  mush(46, cy + 2 - (mode === 'idle' && f % 2 ? 2 : 0), 4);
  mush(52, cy, 2.5);
  const glow = mode === 'smoulder' ? P.ember : mode === 'idle' && f % 4 < 2 ? P.led : P.soil[0];
  body.rect(29, cy - 21, 3, 2, glow);
  selout(body, { skipBottom: mode !== 'float' });
  img.blit(body, 0, 0);
  if (mode === 'float') img.rect(8, 56, 44, 4, (x, y) => (Math.abs(x - 30) < 19 ? (y < 58 ? P.foamSoft : P.water[4]) : null));
  if (mode === 'smoulder')
    for (let k = 0; k < 9; k++) {
      const t = (k / 9 + f / n) % 1;
      img.rect(30 + Math.sin(t * 6 + k) * 5, cy - 24 - t * 40, 2, 2, fx(t < 0.4 ? P.smoke[2] : P.smoke[1]));
      if (k < 3) img.rect(26 + k * 4, cy - 22 + ((f + k) % 2) * 2, 2, 2, P.fire[3 + (k % 2)]);
    }
  return img;
}

// ---------- automaton: Hermes in bronze, a winged helm, a turning heart-gear ----------
function automaton(f, n, mode) {
  const off = mode === 'warm' ? { x: -28, y: 14 } : { x: 0, y: 0 };
  return compose(88, 108, {
    shadow: [47 + off.x, 88 + off.y, 16, 6],
    body(img) {
      const bob = mode === 'idle' && (f === 1 || f === 2) ? 2 : 0;
      const shake = mode === 'refuse' ? [0, -2, 2, -2, 2, 0][f] : 0;
      const x0 = 44 + off.x;
      const y0 = 88 + off.y;
      const br = (x, y, t) => tone(P.bronze, t - (x - x0) / 30, x, y);
      for (const lx of [x0 - 6, x0 + 3]) {
        img.rect(lx, y0 - 24, 4, 22, (x, y) => br(x, y, 0.62 - (y > y0 - 12 ? 0.08 : 0)));
        img.rect(lx - (lx < x0 ? 2 : 0), y0 - 4, 6, 4, (x, y) => br(x, y, 0.4));
        img.rect(lx, y0 - 14, 4, 2, P.verdigris[2]);
      }
      const ty = y0 - 50 + bob;
      img.ellipse(x0, ty + 12, 12, 14, (x, y) => br(x, y, 0.82 - (y - ty) / 60));
      img.rect(x0 - 8, ty + 22, 16, 4, (x, y) => br(x, y, 0.35));
      for (let k = 0; k < 3; k++) img.line(x0 - 9, ty + 4 + k * 5, x0 - 4, ty + 6 + k * 5, P.bronze[2]);
      const g = { x: x0 - 2, y: ty + 10 };
      img.ellipse(g.x, g.y, 5, 5, P.verdigris[1]);
      img.ellipse(g.x, g.y, 3, 3, P.verdigris[2]);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + (f / n) * Math.PI * (mode === 'idle' ? 1 : 2);
        img.rect(Math.round(g.x + Math.cos(a) * 6), Math.round(g.y + Math.sin(a) * 6), 2, 2, P.gold[2]);
      }
      img.rect(g.x - 1, g.y - 1, 2, 2, P.gold[3]);
      const shoulderL = [x0 - 12, ty + 4];
      const shoulderR = [x0 + 12, ty + 4];
      const armL = (c) => (x, y) => tone(P.bronze, c, x, y);
      if (mode === 'warm') {
        thick(img, ...shoulderL, x0 + 8, ty - 4, 4, armL(0.7));
        thick(img, ...shoulderR, x0 + 20, ty - 2, 4, armL(0.45));
      } else if (mode === 'refuse') {
        thick(img, ...shoulderL, x0 - 14, ty + 22, 4, armL(0.6));
        thick(img, ...shoulderR, x0 + 18, ty - 8, 4, armL(0.55));
        img.rect(x0 + 16, ty - 14, 6, 6, P.bronze[4]);
      } else {
        thick(img, ...shoulderL, x0 - 14, ty + 22, 4, armL(0.68));
        thick(img, ...shoulderR, x0 + 14, ty + 22, 4, armL(0.32));
      }
      const hx = x0 + shake;
      const hy = ty - 10;
      img.ellipse(hx, hy, 9, 9, (x, y) => tone(P.bronze, 0.92 - (x - hx + 9) / 26 - (y - hy + 9) / 40, x, y));
      img.rect(hx - 8, hy + 4, 17, 2, P.bronze[1]);
      const blink = mode === 'idle' && f === n - 1;
      img.rect(hx - 5, hy, 9, 2, blink ? P.bronze[1] : mode === 'refuse' ? P.fire[3] : P.glow);
      img.rect(hx - 4, hy - 7, 6, 2, P.bronze[5]);
      const flap = mode === 'idle' ? (f % 2) * 2 : (f % 2) * 4;
      for (const s of [-1, 1]) {
        const wx = hx + s * 9;
        for (let k = 0; k < 4; k++) img.line(wx, hy - 2 + k * 2, wx + s * (8 - k), hy - 9 - flap + k * 3, P.marble[5 - k]);
      }
      if (mode === 'warm')
        for (let k = 0; k < 5; k++) {
          const t = (k / 5 + f / n) % 1;
          img.rect(hx + 4 + k * 4, hy - 12 - t * 20, 2, 2, fx(P.smoke[2]));
        }
    },
  });
}

// ---------- Antikythera mechanism: a wooden case with a bronze dial face and gears ----------
function antikythera(f, n, mode) {
  const sink = mode === 'sink' ? [0, 4, 10, 16, 22, 26][f] : 0;
  const W = 60;
  const H = 68;
  const img = new Img(W, H);
  if (mode === 'idle') softShadow(img, 33, 56, 20, 7);
  const body = new Img(W, H);
  const cx = 30;
  const cy = 56 + sink;
  box(body, cx, cy, 0.25, 0.2, 22, {
    top: (x, y) => tone(P.wood, (x + y * 2) % 7 === 0 ? 0.35 : 0.6, x, y),
    left: (x, y) => tone(P.bronze, 0.58 - (y - cy + 22) / 120 + ((x * 3 + y) % 11 === 0 ? 0.12 : 0), x, y),
    right: (x, y) => tone(P.wood, (y + Math.round(x / 2)) % 5 === 0 ? 0.15 : 0.35, x, y),
  });
  const L = iso(-0.25, 0.2);
  const dc = { x: cx + L.x / 2 + 1, y: cy + L.y / 2 - 13 };
  body.ellipse(dc.x, dc.y, 9, 10, (x, y) => tone(P.bronze, 0.82 - (x - dc.x) / 22 - (y - dc.y) / 40, x, y));
  body.ellipse(dc.x, dc.y, 6, 6.8, (x, y) => tone(P.bronze, 0.42, x, y));
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + (f / n) * Math.PI * 2 * 0.25;
    body.set(dc.x + Math.cos(a) * 9.4, dc.y + Math.sin(a) * 10.4, k % 2 ? P.bronze[5] : P.verdigris[3]);
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    body.set(dc.x + Math.cos(a) * 5, dc.y + Math.sin(a) * 5.6, P.bronze[1]);
  }
  const a = (f / n) * Math.PI * 2;
  body.line(dc.x, dc.y, dc.x + Math.round(Math.cos(a) * 6), dc.y + Math.round(Math.sin(a) * 6), P.ink);
  body.rect(dc.x - 1, dc.y - 1, 2, 2, P.gold[3]);
  const R = iso(0.25, 0.2);
  const gx = cx + R.x / 2 + 2;
  const gy = cy + R.y / 2 - 12;
  body.ellipse(gx, gy, 4.5, 5.2, P.verdigris[1]);
  body.ellipse(gx, gy, 2.4, 2.8, P.verdigris[0]);
  for (let k = 0; k < 6; k++) {
    const b = (k / 6) * Math.PI * 2 - (f / n) * Math.PI;
    body.set(gx + Math.cos(b) * 5, gy + Math.sin(b) * 5.6, P.verdigris[3]);
  }
  selout(body, { skipBottom: true });
  if (mode === 'sink') {
    const water = 56;
    for (let y = water; y < H; y++) for (let x = 0; x < W; x++) body.set(x, y, null);
    img.blit(body, 0, 0);
    img.ellipse(30, water, 22, 6, (x, y) => (Math.abs(Math.hypot((x + 0.5 - 30) / 22, (y + 0.5 - water) / 6) - 0.82) < 0.14 ? P.foam : P.water[4]));
    const drops = f > 2 ? 6 : 0;
    for (let k = 0; k < drops; k++) {
      const t = (k / drops + f / n) % 1;
      const side = k % 2 ? 1 : -1;
      const x = 30 + side * (8 + t * 18);
      const y = water - 4 - t * 20;
      img.rect(x, y, 2, 2, fx(P.foam));
    }
    return img;
  }
  return img.blit(body, 0, 0);
}

// ---------- the man ----------
// What he wears on top. The draw functions below read it, and `man` sets it per outfit.
let shirt = P.linen;

function head(img, x, y, { back = false, blink = false, look = 0 } = {}) {
  img.rect(x - 7, y, 14, 16, (xx, yy) => tone(P.skin, 0.95 - ((xx - x + 7) / 14) * 0.55 - (yy > y + 12 ? 0.1 : 0), xx, yy));
  img.rect(x - 7, y - 2, 14, 4, (xx) => (xx < x ? P.hair[2] : P.hair[1]));
  img.rect(x - 5, y - 4, 10, 2, P.hair[1]);
  img.rect(x - 7, y + 2, 2, 4, P.hair[1]);
  img.rect(x + 5, y + 2, 2, 5, P.hair[0]);
  if (back) {
    img.rect(x - 7, y, 14, 12, (xx, yy) => tone(P.hair, 0.7 - (xx - x + 7) / 30 + ((xx + yy) % 5 === 0 ? 0.2 : 0), xx, yy));
    return;
  }
  img.rect(x - 7, y + 6, 1, 3, P.skin[1]);
  img.set(x - 8, y + 7, P.skin[2]);
  const eye = blink ? P.skin[1] : P.ink;
  img.rect(x - 4 + look, y + 6, 2, blink ? 1 : 2, eye);
  img.rect(x + 2 + look, y + 6, 2, blink ? 1 : 2, eye);
  img.rect(x - 5, y + 4, 4, 1, P.hair[1]);
  img.rect(x + 1, y + 4, 4, 1, P.hair[1]);
  img.rect(x - 1 + look, y + 8, 2, 2, P.skin[1]);
  img.rect(x - 6, y + 10, 12, 6, (xx, yy) => tone(P.hair, 0.75 - (xx - x + 6) / 24, xx, yy));
  img.rect(x - 2, y + 11, 4, 1, P.skin[0]);
  img.rect(x - 7, y + 8, 1, 4, P.hair[2]);
  img.rect(x + 6, y + 8, 1, 4, P.hair[1]);
}

function standing(img, x0, y0, f, n, { back = false, arms = 'down', breath = 0, blink = false, look = 0 } = {}) {
  const y = y0 - breath;
  img.rect(x0 - 8, y0 - 3, 6, 3, P.leather[1]);
  img.rect(x0 + 2, y0 - 3, 6, 3, P.leather[1]);
  img.rect(x0 - 8, y0 - 3, 6, 1, P.leather[3]);
  img.rect(x0 - 7, y0 - 24, 6, 21, (x, yy) => tone(P.denim, 0.85 - (x - x0 + 7) * 0.08 - (yy > y0 - 6 ? 0.1 : 0), x, yy));
  img.rect(x0 + 1, y0 - 24, 6, 21, (x, yy) => tone(P.denim, 0.45 - (x - x0 - 1) * 0.06, x, yy));
  img.rect(x0, y0 - 24, 1, 14, P.denim[0]);
  img.rect(x0 - 8, y - 27, 17, 3, P.leather[2]);
  img.rect(x0 - 2, y - 27, 3, 3, P.gold[2]);
  img.rect(x0 - 9, y - 46, 19, 19, (x, yy) => tone(shirt, 0.98 - ((x - x0 + 9) / 19) * 0.6 - (yy > y - 32 ? 0.08 : 0), x, yy));
  img.rect(x0 - 3, y - 46, 6, 3, P.skin[2]);
  img.rect(x0 - 1, y - 43, 2, 3, P.skin[1]);
  for (let k = 0; k < 4; k++) img.set(x0, y - 40 + k * 3, shirt[0]);
  if (arms === 'down') {
    img.rect(x0 - 13, y - 44, 4, 12, (x, yy) => tone(shirt, 0.85 - (x - x0 + 13) * 0.05, x, yy));
    img.rect(x0 + 10, y - 44, 4, 12, (x, yy) => tone(shirt, 0.45, x, yy));
    img.rect(x0 - 13, y - 32, 4, 9, (x, yy) => tone(P.skin, 0.8 - (x - x0 + 13) * 0.08, x, yy));
    img.rect(x0 + 10, y - 32, 4, 9, P.skin[2]);
  } else if (arms === 'behind') {
    // folded behind his head: elbows out past it, hands under it
    for (const s of [-1, 1]) {
      thick(img, x0 + s * 10, y - 43, x0 + s * 15, y - 58, 4, (x, yy) => tone(shirt, s < 0 ? 0.8 : 0.45, x, yy));
      thick(img, x0 + s * 15, y - 60, x0 + s * 5, y - 63, 3, s < 0 ? P.skin[3] : P.skin[2]);
    }
  } else {
    thick(img, x0 - 10, y - 42, x0 - 16, y - 54, 4, (x, yy) => tone(shirt, 0.8, x, yy));
    thick(img, x0 + 10, y - 42, x0 + 4, y - 56, 4, (x, yy) => tone(shirt, 0.5, x, yy));
    img.rect(x0 - 18, y - 59, 4, 4, P.skin[3]);
    img.rect(x0 + 2, y - 61, 4, 4, P.skin[2]);
  }
  img.rect(x0 - 3, y - 50, 6, 4, P.skin[2]);
  head(img, x0, y - 66, { back, blink, look });
}

// In the hammock, docked on its dock: on his back along the cloth at his full standing size, arms folded behind his
// head, head up to the right and boots down to the left. He is drawn standing and turned onto the cloth's line, his
// middle 18 px above the cloth's lowest point, so he sinks into it. He breathes, and Zs drift up from his head.
function napping(img, f, n) {
  const up = new Img(40, 80);
  const [x0, y0] = [20, 76];
  standing(up, x0, y0, f, n, { arms: 'behind', breath: f === 1 || f === 2 ? 1 : 0, blink: true });
  // his head-to-boots line runs along v: up his body is (2, -1)/√5 on screen, his left side (1, 2)/√5
  const c = { x: 48 + HAMMOCK_LOW.x, y: 92 + HAMMOCK_LOW.y - 18 };
  const k = 1 / Math.sqrt(5);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const [sx, sy] = [x + 0.5 - c.x, y + 0.5 - c.y];
      const col = up.get(Math.floor(x0 + (sx + 2 * sy) * k), Math.floor(y0 - 35 - (2 * sx - sy) * k));
      if (col) img.set(x, y, col);
    }
  for (let j = 0; j < 2; j++) {
    const t = (j / 2 + f / n) % 1;
    glyphZ(img, c.x + 28 + j * 6 + Math.round(t * 6), c.y - 24 - Math.round(t * 22), t < 0.7 ? P.linen[3] : P.linen[1]);
  }
}

// Asleep in the tent: docked on it his foot is 0.25 tiles inside the door, so the door's sill is at (40, 96). Only his
// boots show, toes up in the doorway, and the Zs drift out over the door.
function asleep(img, f, n) {
  for (const [bx, by] of [[36, 94], [44, 98]]) {
    thick(img, bx + 2, by - 5, bx + 6, by - 7, 4, (x, y) => tone(P.denim, 0.6, x, y));
    img.rect(bx - 2, by - 7, 5, 7, (x) => (x === bx - 2 ? P.leather[1] : P.leather[2]));
    img.rect(bx - 2, by - 9, 5, 2, P.leather[3]);
    img.rect(bx - 1, by - 5, 3, 1, P.leather[3]);
  }
  for (let k = 0; k < 2; k++) {
    const t = (k / 2 + f / n) % 1;
    glyphZ(img, 38 + k * 6 + Math.round(t * 8), 58 - Math.round(t * 30), t < 0.7 ? P.linen[3] : P.linen[1]);
  }
}

// On a log bench lying along u, turned toward the fire on its +v side, down and to the left. The page mirrors him on a
// bench along v. The pivot is on the bench's centre line, the seat 14 px above it, his boots on the ground in front.
// From seat height down nothing reaches past 7 px right of the pivot column: the bench slices there sort ahead of the
// one he sits over, and would draw over him. He lays no shadow for the same reason. He breathes, looks round, blinks
// and taps a boot.
function seated(img, x0, y0, f) {
  const at = (dx, dy) => [x0 + dx, y0 + dy];
  const y1 = y0 - (f === 1 || f === 2 ? 1 : 0);
  const up = (dx, dy) => [x0 + dx, y1 + dy];
  // far leg, then near leg: thigh down-left to the knee, shin down to the boot, toes to the left
  for (const [ox, oy, shade, lift] of [[2, -1, -0.25, f === 2 ? 1 : 0], [-2, 0, 0, 0]]) {
    thick(img, ...at(ox + 1, oy - 14), ...at(ox - 8, oy - 10), 6, (x, y) => tone(P.denim, 0.75 + shade, x, y));
    thick(img, ...at(ox - 9, oy - 8), ...at(ox - 9, oy + 1 - lift), 5, (x, y) => tone(P.denim, 0.45 + shade, x, y));
    img.rect(...at(ox - 15, oy + 2 - lift), 9, 4, P.leather[1]);
    img.rect(...at(ox - 15, oy + 2 - lift), 9, 1, P.leather[3]);
    img.rect(...at(ox - 15, oy + 5 - lift), 9, 1, P.leather[0]);
  }
  img.rect(...at(-6, -17), 13, 3, P.leather[2]);
  img.rect(...at(-5, -17), 3, 3, P.gold[2]);
  // far arm at his side
  thick(img, ...up(6, -33), ...up(7, -22), 3, (x, y) => tone(shirt, 0.3, x, y));
  for (let dy = -36; dy < -17; dy++) img.rect(...up(-7, dy), 14, 1, (x, y) => tone(shirt, 0.98 - ((x - x0 + 7) / 14) * 0.55, x, y));
  img.rect(...up(-5, -36), 5, 3, P.skin[2]);
  for (let k = 0; k < 4; k++) img.set(...up(-3, -30 + k * 3), shirt[0]);
  // near arm forward, the hand on the knee
  thick(img, ...up(-7, -33), ...up(-8, -24), 3, (x, y) => tone(shirt, 0.7, x, y));
  thick(img, ...up(-8, -23), ...up(-10, -15), 3, (x, y) => tone(shirt, 0.6, x, y));
  img.rect(...at(-12, -14), 4, 3, P.skin[3]);
  img.rect(...up(-4, -40), 6, 4, P.skin[2]);
  head(img, x0 - 1, y1 - 56, { blink: f === 3, look: -2 + (f === 2 ? 1 : 0) });
}

function man(f, n, mode, outfit = 'tee') {
  return compose(96, 116, {
    shadow: mode === 'idle' ? [51, 92, 15, 5] : mode === 'warm' ? [79, 106, 15, 5] : null,
    body(img) {
      shirt = outfit === 'sweater' ? P.sweater : P.linen;
      if (mode === 'idle') return standing(img, 48, 92, f, n, { breath: f === 1 || f === 2 ? 1 : 0, blink: f === 3, look: f === 2 ? 1 : 0 });
      if (mode === 'warm') return standing(img, 76, 106, f, n, { back: true, arms: 'up', breath: f % 2 });
      if (mode === 'sleep') return asleep(img, f, n);
      if (mode === 'sit') return seated(img, 48, 92, f);
      napping(img, f, n);
    },
  });
}

export const objects = {
  book: fromStrips('book', {
    w: 64, h: 60, pivot: [32, 48],
    clips: {
      idle: clip(8, 180, (i, n) => book(i, n, 'idle'), true),
      flinch: clip(6, 110, (i, n) => book(i, n, 'flinch'), false),
    },
  }, {
    idle: { shadow: [34, 49, 18, 6] },
    flinch: { shadow: [34, 49, 18, 6] },
  }),
  papers: fromStrips('papers', {
    w: 60, h: 68, pivot: [30, 58],
    clips: {
      idle: clip(4, 260, (i, n) => papers(i, n, 'idle'), true),
      singe: clip(6, 140, (i, n) => papers(i, n, 'singe'), false),
    },
  }, {
    idle: { shadow: [32, 59, 20, 7] },
    singe: { shadow: [32, 59, 20, 7] },
  }),
  door: fromStrips('door', {
    w: 60, h: 104, pivot: [30, 80],
    clips: {
      idle: clip(4, 400, (i, n) => door(i, n, 'idle'), true),
      open: clip(6, 160, (i, n) => door(i, n, 'open'), true),
    },
  }, {
    idle: { shadow: [34, 84, 22, 7] },
    open: { shadow: [34, 84, 22, 7] },
  }),
  sapling: fromStrips('sapling', {
    w: 48, h: 80, pivot: [24, 70],
    clips: {
      idle: clip(6, 260, (i, n) => sapling(i, n, 'idle'), true),
      drink: clip(6, 180, (i, n) => sapling(i, n, 'drink'), false),
      stretch: clip(6, 180, (i, n) => sapling(i, n, 'stretch'), false),
    },
  }, {
    idle: { shadow: [26, 71, 15, 5] },
    drink: { shadow: [26, 71, 15, 5] },
    stretch: { shadow: [26, 71, 15, 5] },
  }),
  radio: fromStrips('radio', {
    w: 96, h: 88, pivot: [48, 62],
    clips: {
      idle: clip(4, 300, (i, n) => radio(i, n, 'idle'), true),
      fizz: clip(6, 90, (i, n) => radio(i, n, 'fizz'), false),
      tune: clip(6, 180, (i, n) => radio(i, n, 'tune'), true),
    },
  }, {
    idle: { shadow: [50, 63, 18, 6] },
    fizz: { shadow: [50, 63, 18, 6] },
    tune: { shadow: [16, 53, 18, 6] },
  }),
  // afloat it sits in its own ripples, so it lays no shadow
  stump: fromStrips('stump', {
    w: 60, h: 68, pivot: [30, 56],
    clips: {
      idle: clip(4, 320, (i, n) => stump(i, n, 'idle'), true),
      smoulder: clip(6, 150, (i, n) => stump(i, n, 'smoulder'), false),
      float: clip(6, 160, (i, n) => stump(i, n, 'float'), false),
    },
  }, {
    idle: { shadow: [33, 56, 22, 8] },
    smoulder: { shadow: [33, 56, 22, 8] },
  }),
  // the cut stands 1 px high and warms off-centre; each shift puts its feet on the drawn footing, so the drawn shadows hold
  automaton: fromStrips('automaton', {
    w: 88, h: 108, pivot: [44, 88],
    clips: {
      idle: clip(4, 280, (i, n) => automaton(i, n, 'idle'), true),
      refuse: clip(6, 110, (i, n) => automaton(i, n, 'refuse'), false),
      warm: clip(4, 260, (i, n) => automaton(i, n, 'warm'), true),
    },
  }, {
    idle: { shadow: [47, 88, 16, 6], shift: [0, 1] },
    refuse: { shadow: [47, 88, 16, 6], shift: [0, 1] },
    warm: { shadow: [19, 102, 16, 6], shift: [2, 1] },
  }),
  // in the pond it sinks into the water, so it lays no shadow
  antikythera: fromStrips('antikythera', {
    w: 60, h: 68, pivot: [30, 56],
    clips: {
      idle: clip(8, 240, (i, n) => antikythera(i, n, 'idle'), true),
      sink: clip(6, 160, (i, n) => antikythera(i, n, 'sink'), false),
    },
  }, {
    idle: { shadow: [33, 56, 20, 7] },
  }),
  // by the fire he stands beside his pivot, and the warm strips are drawn there
  man: fromStrips('man', {
    w: 96, h: 116, pivot: [48, 92],
    clips: {
      idle: clip(4, 340, (i, n) => man(i, n, 'idle'), true),
      nap: clip(4, 480, (i, n) => man(i, n, 'nap'), true),
      warm: clip(4, 300, (i, n) => man(i, n, 'warm'), true),
      sleep: clip(4, 520, (i, n) => man(i, n, 'sleep'), true),
      sit: clip(4, 420, (i, n) => man(i, n, 'sit'), true),
      // The same poses in his green sweater, which he wears when the weather turns. `sleep` shows only his boots.
      idleSweater: clip(4, 340, (i, n) => man(i, n, 'idle', 'sweater'), true),
      napSweater: clip(4, 480, (i, n) => man(i, n, 'nap', 'sweater'), true),
      warmSweater: clip(4, 300, (i, n) => man(i, n, 'warm', 'sweater'), true),
      sitSweater: clip(4, 420, (i, n) => man(i, n, 'sit', 'sweater'), true),
    },
  }, {
    idle: { shadow: [51, 92, 15, 5] },
    warm: { shadow: [79, 106, 15, 5] },
    idleSweater: { shadow: [51, 92, 15, 5] },
    warmSweater: { shadow: [79, 106, 15, 5] },
  }),
};
