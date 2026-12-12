import { treeHouse } from './tree-house.mjs';
import { Img, P, fx, hash, iso, limb, noise, selout, softShadow, tone, wave } from './draw.mjs';
import { pines } from './pines.mjs';
import { POND, pond } from './pond.mjs';
import { fromStrips } from './strips.mjs';

const clip = (n, ms, draw, loop = true) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });
const frac = (t) => t - Math.floor(t);

// ---------- hammock: a striped cloth slung between two forest pines, lying along v ----------
// The pines stand 3.5 tiles apart along v, one either side of the pivot, which is the dock: the far one up and to the
// right, the near one down and to the left. Each is frame 0 of a forest pine, planted on its foot. The cloth is
// tied round each trunk 34 px up and sags to 18 px above the ground under its middle, deep enough to hold the man at
// his full size. The trees and the knots never move; only the cloth swings.
const HAMMOCK = { w: 184, h: 208, pivot: [92, 170] };
const [HX, HY] = HAMMOCK.pivot;
const HAMMOCK_FAR = [HX + iso(0, -1.75).x, HY + iso(0, -1.75).y];
const HAMMOCK_NEAR = [HX + iso(0, 1.75).x, HY + iso(0, 1.75).y];
// Both trunks pass 2 px left of the foot at knot height.
const knot = ([x, y]) => [x - 2, y - 34];
// The cloth's ends, a short rope in from each knot, and its lowest point, 18 px above the ground under its middle.
const along = (t) => {
  const [a, b] = [knot(HAMMOCK_FAR), knot(HAMMOCK_NEAR)];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 2];
};
const [CLOTH_FAR, CLOTH_NEAR] = [along(0.1), along(0.9)];
const CLOTH_LOW = HY - 18;
// Where the cloth is lowest, from the dock. The man lying in it is drawn over this point.
export const HAMMOCK_LOW = { x: (CLOTH_FAR[0] + CLOTH_NEAR[0]) / 2 - HX, y: CLOTH_LOW - HY };
const SLING_SHADOW = [HX + 4, HY + 2, 36, 12];
// The page draws each tree as a part of its own that sorts at its foot, and the rest at the dock (`parts` in
// scripts/pixel/build-art.mjs). These are the regions of the frame each tree owns: its crown above the cloth, its
// trunk, its foot. The cloth never enters them; a rope may, where it meets the trunk.
const FAR_TREE = [[112, 0], [184, 0], [184, HAMMOCK.h], [134, HAMMOCK.h], [134, 134], [138, 134], [138, 100], [112, 100]];
const NEAR_TREE = [[0, 0], [72, 0], [72, 137], [50, 137], [50, 150], [44, 150], [44, 190], [58, 190], [58, HAMMOCK.h], [0, HAMMOCK.h]];

// Pixels of `img` on the wrong side of `poly`: outside it when `inside`, in it otherwise.
function strays(img, poly, inside) {
  let n = 0;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      if (!img.alpha(x, y)) continue;
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [[xi, yi], [xj, yj]] = [poly[i], poly[j]];
        if (yi > y + 0.5 !== yj > y + 0.5 && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) c = !c;
      }
      if (c !== inside) n++;
    }
  return n;
}

// How far the middle of the cloth swings along u in each frame of the sway one-shot: hard, then settling to rest.
const HAMMOCK_SWING = [0, 6, -5, 3, -1, 0];
function slingFrame(f, n, big) {
  const { w: W, h: H } = HAMMOCK;
  const sw = big ? HAMMOCK_SWING[f] : Math.round(wave(f, n) * 2);
  const rope = new Img(W, H);
  for (const [foot, end] of [[HAMMOCK_FAR, CLOTH_FAR], [HAMMOCK_NEAR, CLOTH_NEAR]]) {
    const [kx, ky] = knot(foot);
    const side = Math.sign(end[0] - kx) * 3;
    rope.line(kx + side, ky - 1, end[0], end[1], P.sand[2]);
    rope.line(kx + side, ky, end[0], end[1] + 2, P.sand[1]);
  }
  // the cloth, swept from end to end: its far lip rises behind where he lies, its belly sags to CLOTH_LOW
  const cloth = new Img(W, H);
  const mid = (CLOTH_FAR[1] + CLOTH_NEAR[1]) / 2;
  for (let s = 0; s <= 600; s++) {
    const t = s / 600;
    const bulge = Math.sqrt(Math.sin(Math.PI * t));
    const swing = sw * Math.sin(Math.PI * t);
    const x = Math.round(CLOTH_FAR[0] + (CLOTH_NEAR[0] - CLOTH_FAR[0]) * t + swing);
    const line = CLOTH_FAR[1] + (CLOTH_NEAR[1] - CLOTH_FAR[1]) * t + swing / 2;
    const top = Math.round(line - 8 * bulge);
    const th = Math.round(line + 2 + (CLOTH_LOW - mid - 2) * bulge) - top;
    const stripe = Math.floor(t * 14) % 3;
    for (let k = 0; k <= th; k++) {
      const base = stripe === 0 ? P.cloth : stripe === 1 ? P.canvas : null;
      const c = k >= th - 1 ? P.cloth[0] : base ? tone(base, 0.85 - (k / th) * 0.55, x, k) : k < 2 ? '#5a7ca6' : P.stripe;
      cloth.set(x, top + k, c);
    }
  }
  selout(cloth);
  if (strays(cloth, FAR_TREE, false) || strays(cloth, NEAR_TREE, false)) throw new Error('Hammock cloth extends into a tree');
  return rope.blit(cloth, 0, 0);
}

// Keep the woven sling and its animation. The old strips include their own trees,
// so retain only the cloth and ropes between the bindings.
const sling = fromStrips('hammock', {
  ...HAMMOCK, h: 204,
  clips: {
    idle: clip(6, 260, (i, n) => slingFrame(i, n, false)),
    sway: clip(6, 140, (i, n) => slingFrame(i, n, true), false),
  },
});

function tiedPine(spec, foot, region) {
  const img = new Img(HAMMOCK.w, HAMMOCK.h);
  img.blit(spec.clips.idle.draw(0), foot[0] - spec.pivot[0], foot[1] - spec.pivot[1]);
  const [x, y] = knot(foot);
  for (const dy of [-3, 0]) {
    img.rect(x - 4, y + dy, 9, 3, P.wood[0]);
    img.rect(x - 4, y + dy, 8, 2, P.sand[2]);
    img.rect(x - 3, y + dy, 4, 1, P.sand[4]);
  }
  if (strays(img, region, true)) throw new Error('Hammock pine extends outside its part');
  return img;
}

const far = tiedPine(pines.forestTree, HAMMOCK_FAR, FAR_TREE);
const near = tiedPine(pines.forestTree2, HAMMOCK_NEAR, NEAR_TREE);
function hammock(source) {
  const cloth = source.clone().poly(FAR_TREE, null).poly(NEAR_TREE, null);
  // Bridge the last few pixels of rope, inside each tree's sorting region.
  cloth.line(137, 116, 143, 110, P.wood[2]);
  cloth.line(137, 115, 143, 109, P.sand[3]);
  cloth.line(38, 163, 44, 163, P.sand[3]);
  cloth.line(38, 164, 44, 164, P.wood[2]);
  const img = softShadow(new Img(HAMMOCK.w, HAMMOCK.h), ...SLING_SHADOW);
  return img.blit(far, 0, 0).blit(cloth, 0, 0).blit(near, 0, 0);
}

// ---------- bonfire: a ring of stones, teepee logs, flames that never settle ----------
function bonfire(f, n, flare) {
  const W = 88;
  const H = 120;
  const pv = { x: 44, y: 100 };
  const img = new Img(W, H);
  const stones = (front) => {
    const l = new Img(W, H);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      if (Math.sin(a) > 0 !== front) continue;
      const x = pv.x + Math.cos(a) * 26;
      const y = pv.y + Math.sin(a) * 13;
      l.ellipse(x, y, 5.5, 4, (xx, yy) => tone(P.stone, 0.75 - (xx - x + 5) / 16 - (yy - y + 4) / 14 + hash(k, 0, 1) * 0.12, xx, yy));
    }
    return selout(l, { skipBottom: true });
  };
  img.blit(stones(false), 0, 0);
  img.ellipse(pv.x, pv.y, 21, 10, (x, y) => (hash(x, y, 2) < 0.16 ? P.ember : tone(P.smoke, 0.1 + hash(x, y, 3) * 0.35, x, y)));
  const logs = new Img(W, H);
  const log = (x0, y0, x1, y1) => {
    limb(logs, x0, y0, x1, y1, 5, 4, P.wood, 0.5);
    logs.ellipse(x0, y0, 2.4, 2, P.wood[4]);
    logs.set(x0, y0, P.wood[2]);
  };
  log(24, pv.y + 2, 42, pv.y - 24);
  log(64, pv.y + 2, 46, pv.y - 24);
  log(40, pv.y + 8, 44, pv.y - 26);
  img.blit(selout(logs), 0, 0);
  const H0 = flare ? 60 : 34;
  const half = flare ? 24 : 18;
  const base = pv.y - 2;
  for (let x = pv.x - half; x <= pv.x + half; x++) {
    const k = Math.abs(x + 0.5 - pv.x) / half;
    const hgt = H0 * (1 - k * k) * (0.6 + 0.6 * noise(x * 0.22, f * 1.7 + (flare ? 9 : 0), 5));
    for (let y = Math.round(base - hgt); y <= base; y++) {
      const r = (base - y) / Math.max(1, hgt);
      const lick = noise(x * 0.4, y * 0.15 + f * 1.3, 8) > 0.74 && r > 0.62;
      if (lick) continue;
      img.set(x, y, tone(P.fire, 1.02 - r * 0.9 - k * 0.5, x, y + f, 0.7));
    }
  }
  const sparks = flare ? 16 : 7;
  for (let s = 0; s < sparks; s++) {
    const t = (s / sparks + f / n) % 1;
    const x = pv.x + (hash(s, 1, 7) - 0.5) * (flare ? 44 : 24) + Math.sin(t * 6 + s) * 3;
    const y = base - H0 * 0.7 - t * (flare ? 48 : 28);
    img.set(x, y, fx(t < 0.5 ? P.fire[5] : P.ember));
  }
  img.blit(stones(true), 0, 0);
  return img;
}

// ---------- well: a fieldstone well-head under a tiled gable roof, a windlass and a staved bucket ----------
// Drawn at WK times the size of a first sketch: the stone ring is 76 px across.
// Stones, tiles and plank seams grow by √WK, so the bigger well carries more of them rather than fatter pixels.
const WK = 1.6;
const WS = Math.sqrt(WK);
const WELL = { w: 152, h: 173, pivot: [76, 134] };
const wellAt = (u, v, z = 0) => {
  const p = iso(u, v);
  return [WELL.pivot[0] + p.x, WELL.pivot[1] + p.y - z];
};
// How far through its fall the bucket is in each frame of the draw one-shot, and the frame it hits the water.
const WELL_DROP = [0, 0.25, 0.6, 1, 1, 0.6, 0.25, 0];
const WELL_SPLASH = 3;
const WELL_SHADOW = [WELL.pivot[0] + 8 * WK, WELL.pivot[1] + 3 * WK, 36 * WK, 14 * WK];
// the cut ring is 67 px across, centred 8 px left of the pivot, so its shadow is the drawn one shrunk to match
const WELL_CUT_SHADOW = [79, 138, 51, 20];

function stroke(img, [x0, y0], [x1, y1], w, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    img.rect(Math.round(x - (w - 1) / 2), Math.round(y - (w - 1) / 2), w, w, typeof c === 'function' ? (xx, yy) => c(xx, yy, i / n) : c);
  }
}

// The round well-head: coursed fieldstone, a ring of capstones, an open shaft with water `depth` px down.
// Marks the shaft's pixels in `hole`.
function wellHead(img, hole, r, h, { rim, depth, f }) {
  const [cx, by] = WELL.pivot;
  const rx = r * 45.25;
  const ry = r * 22.6;
  const top = by - h;
  const course = Math.round(5 * WS);
  const blocks = Math.round(7 * WK);
  img.fill(cx - rx - 1, top - ry - 1, cx + rx + 1, by + ry + 1, (x, y) => {
    const nx = (x + 0.5 - cx) / rx;
    if (Math.abs(nx) > 1) return false;
    return y + 0.5 >= top && y + 0.5 <= by + ry * Math.sqrt(1 - nx * nx);
  }, (x, y) => {
    const nx = (x + 0.5 - cx) / rx;
    const up = by + ry * Math.sqrt(Math.max(0, 1 - nx * nx)) - (y + 0.5);
    const row = Math.floor(up / course);
    const pos = (Math.asin(Math.max(-1, Math.min(1, nx))) / Math.PI) * blocks + row * 0.5 + hash(row, 0, 7) * 0.3;
    if (up % course < 1 || frac(pos) < 0.04 * WS) return tone(P.stone, 0.26 - nx * 0.25, x, y);
    // each stone lit on its upper left, so the courses read as rounded blocks
    const inStone = (up % course) / course;
    return tone(P.stone, 0.7 - nx * 0.45 + inStone * 0.12 + (hash(Math.floor(pos), row, 31) - 0.5) * 0.24, x, y, 0.5);
  });
  const slabs = Math.round(12 * WS);
  img.ellipse(cx, top, rx, ry, (x, y) => {
    const a = Math.atan2((y + 0.5 - top) / ry, (x + 0.5 - cx) / rx);
    const seam = frac((a / (Math.PI * 2)) * slabs) < 0.06 * WS;
    return seam ? P.stone[3] : tone(P.stone, 0.9 - ((x + 0.5 - cx) / rx) * 0.3 + (y < top ? 0.05 : -0.08) + (hash(Math.floor((a / (Math.PI * 2)) * slabs), 0, 9) - 0.5) * 0.12, x, y);
  });
  const hx = rx - rim;
  const hy = ry - rim / 2;
  const water = top + depth;
  img.fill(cx - hx - 1, top - hy - 1, cx + hx + 1, top + hy + 1, (x, y) => ((x + 0.5 - cx) / hx) ** 2 + ((y + 0.5 - top) / hy) ** 2 <= 1, (x, y) => {
    hole.set(x, y, '#ffffff');
    const inWater = ((x + 0.5 - cx) / hx) ** 2 + ((y + 0.5 - water) / hy) ** 2 <= 1;
    if (!inWater) return (water - y) % course < 1 ? P.stone[0] : tone(P.stone, 0.25 - (y - top + hy) / (hy * 5), x, y);
    const glint = Math.sin((x * 0.5) / WS + (y * 1.1) / WS - f * 1.6) > 0.94;
    return glint ? P.water[5] : tone(P.water, 0.45 - (y - water + hy) / (hy * 4), x, y);
  });
  return { top, water };
}

// A staved bucket with two iron bands, its bottom at (x, y); `full` shows water at its lip.
function wellBucket(img, x, y, full) {
  const h = Math.round(9 * WK);
  const w0 = 3 * WK;
  const w1 = 4.5 * WK;
  const staves = Math.round(2.2 * WK);
  for (let j = 0; j <= h; j++) {
    const half = w0 + (j / h) * (w1 - w0);
    for (let xx = Math.floor(x - half); xx <= Math.ceil(x + half); xx++) {
      const nx = (xx + 0.5 - x) / half;
      if (Math.abs(nx) > 1) continue;
      const band = Math.abs(j - Math.round(h * 0.22)) < WK * 0.6 || Math.abs(j - Math.round(h * 0.8)) < WK * 0.6;
      const seam = frac((Math.asin(nx) / Math.PI + 0.5) * staves) < 0.12;
      img.set(xx, y - j, band ? tone(P.steel, 0.75 - nx * 0.5, xx, y - j) : tone(P.wood, (seam ? 0.45 : 0.72) - nx * 0.5, xx, y - j));
    }
  }
  img.ellipse(x, y - h, w1, w1 * 0.36, (xx, yy) => {
    const inner = ((xx + 0.5 - x) / (w1 - WK)) ** 2 + ((yy + 0.5 - (y - h)) / (w1 * 0.36 - WK * 0.4)) ** 2 <= 1;
    return !inner ? P.wood[4] : full ? tone(P.water, 0.6, xx, yy) : P.wood[1];
  });
  const hw = Math.max(1, Math.round(WK / 2));
  stroke(img, [x - w1 - 1, y - h], [x - w1 * 0.6, y - h - 4 * WK], hw, P.steel[2]);
  stroke(img, [x - w1 * 0.6, y - h - 4 * WK], [x + w1 * 0.6, y - h - 4 * WK], hw, P.steel[2]);
  stroke(img, [x + w1 * 0.6, y - h - 4 * WK], [x + w1 + 1, y - h], hw, P.steel[1]);
}

// A squared post standing on (x, y): lit west face, shaded south face, grain lines down each.
function wellPost(img, [x, y], h, w) {
  const half = Math.round(w / 2);
  img.rect(x - half, y - h, half, h, (xx, yy) => tone(P.wood, (xx - (x - half)) % Math.round(3 * WS) === 0 ? 0.5 : 0.68, xx, yy));
  img.rect(x, y - h, w - half, h, (xx, yy) => tone(P.wood, (xx - x) % Math.round(3 * WS) === 0 ? 0.18 : 0.32, xx, yy));
}

// idle: the bucket hangs just clear of the rim and sways; draw: it falls until half of it is under the water,
// splashes, and comes back up full while the crank turns.
function well(f, n, draw) {
  const [cx, by] = WELL.pivot;
  const img = new Img(WELL.w, WELL.h);
  softShadow(img, ...WELL_SHADOW);
  const pu = 0.62 * WK;
  const postH = 52 * WK;
  const zAxle = 34 * WK;
  const pw = Math.round(5 * WK * 0.8);

  const back = new Img(WELL.w, WELL.h);
  wellPost(back, wellAt(-pu, 0), postH, pw);
  img.blit(selout(back, { skipBottom: true }), 0, 0);

  const head = new Img(WELL.w, WELL.h);
  const hole = new Img(WELL.w, WELL.h);
  const d = wellHead(head, hole, 0.5 * WK, 18 * WK, { rim: 5 * WK, depth: 7 * WK, f: draw ? 0 : f });
  img.blit(selout(head, { skipBottom: true }), 0, 0);

  const zIdle = 20 * WK;
  const fall = zIdle - (by - d.water) + 4.5 * WK;
  const drop = draw ? WELL_DROP[f] * fall : 0;
  const sway = draw ? 0 : Math.round(Math.sin((f / n) * Math.PI * 2) * WK * 0.7);
  const hang = wellAt(0, 0, zIdle - drop);
  const hung = new Img(WELL.w, WELL.h);
  stroke(hung, wellAt(0, 0, zAxle - 2 * WK), [hang[0] + sway, hang[1] - 13 * WK], Math.max(1, Math.round(WK * 0.6)), (x, y) => ((x + y) % 3 ? P.canvas[1] : P.canvas[0]));
  wellBucket(hung, hang[0] + sway, hang[1], draw && f > WELL_SPLASH);
  // the bucket shows over the far rim and in the shaft above the water; the near rim and the wall hide it
  selout(hung);
  for (let y = 0; y < WELL.h; y++)
    for (let x = 0; x < WELL.w; x++) {
      const c = hung.get(x, y);
      if (!c) continue;
      const inShaft = hole.alpha(x, y);
      if (head.alpha(x, y) && !inShaft && y >= d.top) continue;
      if (inShaft && y > d.water + 1) continue;
      img.set(x, y, c);
    }
  if (draw && (f === WELL_SPLASH || f === WELL_SPLASH + 1)) {
    const t = f - WELL_SPLASH;
    const drops = Math.round(7 * WS);
    const s = Math.max(1, Math.round(WK / 2));
    for (let k = 0; k < drops; k++) {
      const a = (k / drops) * Math.PI * 2;
      const r = (3 + t * 3) * WK;
      img.rect(Math.round(cx + Math.cos(a) * r * 1.6), Math.round(d.water + Math.sin(a) * r * 0.6 - (2 - t) * 2 * WK), s, s, fx(k % 2 ? P.foam : P.water[6]));
    }
  }

  const front = new Img(WELL.w, WELL.h);
  // the windlass: a log between the posts, the rope wound round its middle
  const ax = wellAt(0, 0, zAxle);
  stroke(front, wellAt(-pu, 0, zAxle), wellAt(pu, 0, zAxle), Math.round(4 * WK * 0.9), (x, y) => tone(P.wood, 0.5 - (y - ax[1] - (x - ax[0]) / 2) / (4 * WK), x, y));
  for (let k = -2; k <= 2; k++) {
    const c = wellAt(k * 0.035 * WK, 0, zAxle);
    stroke(front, [c[0], c[1] - 1.6 * WK], [c[0], c[1] + 1.6 * WK], Math.max(1, Math.round(WK * 0.6)), k % 2 ? P.canvas[2] : P.canvas[1]);
  }
  wellPost(front, wellAt(pu, 0), postH, pw);
  const turn = draw ? f * 0.9 : 0;
  const hub = wellAt(pu + 0.08 * WK, 0, zAxle);
  const arm = wellAt(pu + 0.08 * WK, 0.14 * WK * Math.cos(turn), zAxle + 6 * WK * Math.sin(turn));
  stroke(front, wellAt(pu, 0, zAxle), hub, Math.round(WK * 0.8), P.steel[2]);
  stroke(front, hub, arm, Math.round(WK * 0.8), P.steel[1]);
  stroke(front, arm, [arm[0] + 5 * WK, arm[1] + 2 * WK], Math.round(WK * 0.9), P.wood[3]);
  img.blit(selout(front, { skipBottom: true }), 0, 0);

  // the gable roof: tiles in staggered courses, a fascia for its thickness, plank gable boards closing its end
  const roof = new Img(WELL.w, WELL.h);
  const ridge = 66 * WK;
  const eave = 50 * WK;
  const ru = 0.8 * WK;
  const rv = 0.46 * WK;
  const rowH = Math.round(4 * WS);
  const colW = Math.round(5 * WS);
  const tile = (lit) => (x, y) => {
    const along = y + Math.round((x - cx) / 2) * (lit ? 1 : -1);
    const row = Math.floor(along / rowH);
    const col = Math.floor((x + (row % 2) * Math.round(colW / 2)) / colW);
    if (along % rowH === 0) return lit ? P.roof[1] : P.roof[0];
    if ((x + (row % 2) * Math.round(colW / 2)) % colW === 0) return lit ? P.roof[2] : P.roof[0];
    const lip = along % rowH === rowH - 1 ? -0.12 : 0;
    return tone(P.roof, (lit ? 0.76 : 0.36) + lip + (hash(col, row, 5) - 0.5) * 0.25, x, y);
  };
  const th = Math.round(2 * WK);
  roof.poly([wellAt(-ru, 0, ridge - th), wellAt(ru, 0, ridge - th), wellAt(ru, -rv, eave - th), wellAt(-ru, -rv, eave - th)], P.roof[0]);
  roof.poly([wellAt(-ru, 0, ridge - th), wellAt(ru, 0, ridge - th), wellAt(ru, rv, eave - th), wellAt(-ru, rv, eave - th)], (x, y) => tone(P.roof, 0.2, x, y));
  roof.poly([wellAt(-ru, 0, ridge), wellAt(ru, 0, ridge), wellAt(ru, -rv, eave), wellAt(-ru, -rv, eave)], tile(false));
  roof.poly([wellAt(-ru, 0, ridge), wellAt(ru, 0, ridge), wellAt(ru, rv, eave), wellAt(-ru, rv, eave)], tile(true));
  const gu = ru - 0.03 * WK;
  const gable = [wellAt(gu, -rv, eave - th), wellAt(gu, rv, eave - th), wellAt(gu, 0, ridge - th)];
  roof.poly(gable, (x) => tone(P.wood, (x - gable[1][0]) % Math.round(4 * WS) === 0 ? 0.12 : 0.3, x, 0));
  stroke(roof, wellAt(-ru, 0, ridge), wellAt(ru, 0, ridge), Math.round(2 * WK * 0.8), (x, y) => tone(P.roof, 0.95 - ((x - cx) / (ru * 32)) * 0.2, x, y));
  stroke(roof, wellAt(-ru, rv, eave), wellAt(ru, rv, eave), Math.max(1, Math.round(WK * 0.6)), P.roof[0]);
  img.blit(selout(roof), 0, 0);
  return img;
}

// ---------- tent: an old canvas ridge tent, its door on the +v gable facing the camp with the flaps tied back ----------
// The canvas covers the feature's polygon: TU tiles either side of the ridge along u, TV along v.
const TENT = { w: 200, h: 144, pivot: [100, 94] };
const TU = 1.2;
const TV = 1.5;
const RIDGE = 52;
const EAVE = 7;
const tentAt = (u, v, z = 0) => {
  const p = iso(u, v);
  return [TENT.pivot[0] + p.x, TENT.pivot[1] + p.y - z];
};
const TENT_SHADOW = [TENT.pivot[0] + 4, TENT.pivot[1] + 4, 86, 38];

// idle: the tied flaps stir; sway: a gust runs up the canvas from the door to the back pole, the ridge dips, then
// it settles. The one-shot's first and last frames are the rest pose.
function tent(f, n, gust) {
  const img = new Img(TENT.w, TENT.h);
  softShadow(img, ...TENT_SHADOW);
  const amp = gust ? Math.sin((Math.PI * f) / (n - 1)) : 0;
  const sag = (v) => amp * 4 * Math.sin(Math.PI * (v + TV) / (2 * TV));
  const ripple = (x, y) => amp * 0.22 * Math.sin((y - x / 2) / 5 + (f / n) * Math.PI * 4);
  const stain = (x, y) => (noise(x * 0.09, y * 0.12, 21) > 0.68 ? -0.14 : 0) - (y > TENT.pivot[1] + 20 ? 0.06 : 0);

  const back = new Img(TENT.w, TENT.h);
  for (const s of [1, -1]) back.line(...tentAt(0, -TV, RIDGE + 2), ...tentAt(s * 0.25, -TV - 0.6), P.sand[2]);

  // the canvas, in strips along the ridge so it can dip, seams every third strip. From this side only the +u slope
  // shows: the -u one faces away, behind the ridge.
  const body = new Img(TENT.w, TENT.h);
  const K = 12;
  const vAt = (k) => -TV + (2 * TV * k) / K;
  const ridge = (v) => tentAt(0, v, RIDGE - 1.5 * Math.sin((Math.PI * (v + TV)) / (2 * TV)) - sag(v));
  body.poly([tentAt(TU, -TV, 0), tentAt(TU, TV, 0), tentAt(TU, TV, EAVE), tentAt(TU, -TV, EAVE)], (x, y) => tone(P.canvas, 0.12 + stain(x, y), x, y));
  for (let k = 0; k < K; k++) {
    const [v0, v1] = [vAt(k), vAt(k + 1)];
    body.poly([tentAt(TU, v0, EAVE), ridge(v0), ridge(v1), tentAt(TU, v1, EAVE)], (x, y) => tone(P.canvas, 0.36 + ripple(x, y) + stain(x, y), x, y, 0.15));
  }
  for (let k = 3; k < K; k += 3) body.line(...tentAt(TU, vAt(k), EAVE), ...ridge(vAt(k)), P.canvas[0]);
  // two sewn-on patches, each a quad along the ridge and down the slope
  const slope = [TU * 32, TU * 16 + RIDGE - EAVE];
  const down = slope.map((d) => d / Math.hypot(...slope));
  const along = [-2 / Math.sqrt(5), 1 / Math.sqrt(5)];
  for (const [u, v, a, b] of [[0.55, -0.75, 7, 5], [0.4, 0.6, 5, 4]]) {
    const [x, y] = tentAt(u, v, EAVE + (RIDGE - EAVE) * (1 - u / TU));
    const at = (s, t) => [x + along[0] * s + down[0] * t, y + along[1] * s + down[1] * t];
    body.poly([at(-a, -b), at(a, -b), at(a, b), at(-a, b)], (xx, yy) => tone(P.sand, 0.55 + ripple(xx, yy), xx, yy));
    body.line(...at(-a, -b), ...at(a, -b), P.sand[1]);
  }
  for (let k = 0; k < K; k++) body.line(...ridge(vAt(k)), ...ridge(vAt(k + 1)), P.canvas[3]);
  body.line(...tentAt(TU, -TV, EAVE), ...tentAt(TU, TV, EAVE), P.canvas[0]);

  // the door gable: the flaps tied back either side of a dark opening, where the man's boots show at night
  const zDoor = RIDGE - 12;
  body.poly([tentAt(-TU, TV, 0), tentAt(TU, TV, 0), tentAt(TU, TV, EAVE), ridge(TV), tentAt(-TU, TV, EAVE)], (x, y) => tone(P.canvas, 0.68 + stain(x, y), x, y));
  body.poly([tentAt(-0.46, TV, 0), tentAt(0.46, TV, 0), tentAt(0, TV, zDoor)], (x, y) => tone(P.bark, 0.05 + (y - tentAt(0, TV, zDoor)[1]) / 160, x, y));
  const stir = gust ? Math.round(amp * 2) : f % 2;
  for (const s of [-1, 1]) {
    const top = tentAt(s * 0.08, TV + 0.02, zDoor - 3);
    const tie = tentAt(s * 0.4, TV + 0.02, 15);
    const foot = tentAt(s * 0.62, TV + 0.02, 0);
    thick(body, top, tie, 3, P.canvas[s < 0 ? 3 : 2]);
    thick(body, tie, [foot[0] - s * stir, foot[1]], 4, P.canvas[s < 0 ? 2 : 1]);
    body.rect(tie[0] - 1, tie[1] - 1, 3, 2, P.sand[1]);
  }
  body.line(...tentAt(0, TV, RIDGE - sag(TV)), ...tentAt(0, TV, RIDGE + 6), P.wood[2]);
  body.line(...tentAt(0, -TV, RIDGE - sag(-TV)), ...tentAt(0, -TV, RIDGE + 6), P.wood[3]);
  img.blit(selout(back, { skipBottom: true }), 0, 0);
  img.blit(selout(body, { skipBottom: true }), 0, 0);

  // guy lines to wooden pegs off the front pole and the near eave corners
  const front = new Img(TENT.w, TENT.h);
  const peg = (to) => {
    front.rect(to[0], to[1] - 3, 2, 4, P.wood[2]);
    front.set(to[0], to[1] - 3, P.wood[4]);
  };
  for (const [from, to] of [
    [tentAt(0, TV, RIDGE + 2), tentAt(-0.3, TV + 0.75)],
    [tentAt(0, TV, RIDGE + 2), tentAt(0.3, TV + 0.75)],
    [tentAt(TU, TV - 0.2, EAVE), tentAt(TU + 0.4, TV - 0.05)],
    [tentAt(TU, -TV + 0.2, EAVE), tentAt(TU + 0.4, -TV + 0.05)],
  ]) {
    front.line(...from, ...to, P.sand[2]);
    peg(to);
  }
  return img.blit(front, 0, 0);
}

// A line w px thick from a to b.
function thick(img, [x0, y0], [x1, y1], w, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) img.rect(Math.round(x0 + ((x1 - x0) * i) / n - (w - 1) / 2), Math.round(y0 + ((y1 - y0) * i) / n - (w - 1) / 2), w, w, c);
}

export const features = {
  pond: {
    ...POND, flat: true,
    clips: { idle: clip(16, 180, (i, n) => pond(i, n, false)), ripple: clip(16, 100, (i, n) => pond(i, n, true), false) },
  },
  // the man lies in the cloth at full size; its trees are parts that sort at their own feet
  hammock: {
    ...HAMMOCK, flat: false,
    parts: [{ foot: HAMMOCK_FAR, region: FAR_TREE }, { foot: HAMMOCK_NEAR, region: NEAR_TREE }],
    clips: Object.fromEntries(Object.entries(sling.clips).map(([name, c]) => [name, { ...c, draw: (i) => hammock(c.draw(i)) }])),
  },
  // the cut stone ring is centred 5 px above the pivot; the ground's fire pit is centred on it
  bonfire: fromStrips('bonfire', {
    w: 88, h: 120, pivot: [44, 100], flat: false,
    clips: { idle: clip(6, 100, (i, n) => bonfire(i, n, false)), flare: clip(6, 90, (i, n) => bonfire(i, n, true), false) },
  }, { idle: { shift: [0, 5] }, flare: { shift: [0, 5] } }),
  well: fromStrips('well', {
    ...WELL, flat: false,
    clips: { idle: clip(4, 300, (i, n) => well(i, n, false)), draw: clip(8, 140, (i, n) => well(i, n, true), false) },
  }, { idle: { shadow: WELL_CUT_SHADOW }, draw: { shadow: WELL_CUT_SHADOW } }),
  tent: fromStrips('tent', {
    ...TENT, flat: false,
    clips: { idle: clip(4, 420, (i, n) => tent(i, n, false)), sway: clip(6, 110, (i, n) => tent(i, n, true), false) },
  }, { idle: { shadow: TENT_SHADOW }, sway: { shadow: TENT_SHADOW } }),
  treeHouse,
};
