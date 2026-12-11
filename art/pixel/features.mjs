import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG } from '../../scripts/pixel/lib.mjs';
import { Img, P, box, fromIso, fx, hash, iso, leaves, limb, noise, selout, shear, softShadow, tone, wave } from './draw.mjs';
import { fromStrips } from './strips.mjs';

const clip = (n, ms, draw, loop = true) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });
const frac = (t) => t - Math.floor(t);

// Roof shingles on one face of a pyramid roof: staggered rows, each shingle its own tone, dark seams between.
function shingle(x, y, apexY, lit) {
  const dy = y - apexY;
  const row = Math.floor(dy / 4);
  const col = Math.floor((x + (row % 2) * 3) / 6);
  if (dy % 4 === 3) return lit ? P.roof[1] : P.roof[0];
  if ((x + (row % 2) * 3) % 6 === 0) return lit ? P.roof[2] : P.roof[0];
  return tone(P.roof, (lit ? 0.72 : 0.36) + (hash(col, row, 5) - 0.5) * 0.2 + (dy % 4 === 0 ? 0.1 : 0), x, y);
}

// ---------- tree house: a great plane tree with a plank hut, a shingled roof and a pennant ----------
function treeHouse(f, n, big) {
  const W = 176;
  const H = 244;
  const pv = { x: 88, y: 216 };
  const img = new Img(W, H);
  softShadow(img, pv.x + 14, pv.y - 2, 74, 26);
  const amp = big ? 3 : 1.2;
  const sway = (y) => wave(f, n) * amp * Math.max(0, Math.min(1, (130 - y) / 120)) ** 1.5;

  const back = new Img(W, H);
  limb(back, 86, 100, 72, 50, 8, 3, P.bark, 0.6);
  limb(back, 90, 100, 110, 52, 7, 3, P.bark, 0.4);
  leaves(back, 88, 50, 56, 38, P.leaf, 101, { blob: 6, bias: 0.06 });
  leaves(back, 44, 86, 40, 30, P.leaf, 102, { blob: 6, bias: -0.02 });
  leaves(back, 134, 82, 40, 30, P.leaf, 103, { blob: 6, bias: -0.06 });

  const trunk = new Img(W, H);
  limb(trunk, 82, 124, 38, 88, 10, 3, P.bark, 0.62);
  limb(trunk, 94, 120, 138, 86, 10, 3, P.bark, 0.38);
  limb(trunk, 88, 222, 87, 84, 26, 15, P.bark, 0.52);
  limb(trunk, 80, 216, 60, 224, 9, 2, P.bark, 0.6);
  limb(trunk, 96, 216, 118, 223, 9, 2, P.bark, 0.3);
  limb(trunk, 88, 218, 92, 229, 7, 2, P.bark, 0.45);
  // plane-tree bark sheds in pale patches
  for (let i = 0; i < 18; i++) {
    const x = 78 + hash(i, 1, 6) * 20;
    const y = 96 + hash(i, 2, 6) * 116;
    const c = hash(i, 3, 6) < 0.5 ? P.sand[2] : P.bark[5];
    trunk.fill(x - 3, y - 4, x + 3, y + 4, (xx, yy) => trunk.alpha(xx, yy) && ((xx + 0.5 - x) / 2.6) ** 2 + ((yy + 0.5 - y) / 4) ** 2 <= 1, (xx) => (xx > 92 ? P.bark[3] : c));
  }
  selout(trunk, { skipBottom: true });

  const hut = new Img(W, H);
  const deck = { x: 88, y: 146 };
  limb(hut, 70, 172, 58, 152, 4, 3, P.wood, 0.55);
  limb(hut, 106, 172, 120, 152, 4, 3, P.wood, 0.3);
  box(hut, deck.x, deck.y, 0.85, 0.8, 7, {
    top: (x, y) => {
      const { u } = fromIso(x + 0.5 - deck.x, y + 0.5 - deck.y + 7);
      const band = (u + 0.85) / 0.16;
      return frac(band) < 0.16 ? P.wood[1] : tone(P.wood, 0.62 + hash(Math.floor(band), 0, 7) * 0.2, x, y);
    },
    left: (x, y) => tone(P.wood, (y - x / 2) % 4 < 1 ? 0.25 : 0.48, x, y),
    right: (x, y) => tone(P.wood, (y + x / 2) % 4 < 1 ? 0.1 : 0.24, x, y),
  });
  const room = { x: deck.x + 2, y: deck.y - 8 };
  box(hut, room.x, room.y, 0.5, 0.45, 32, {
    top: P.wood[3],
    left: (x, y) => ((x - room.x) % 5 === 0 ? P.wood[2] : tone(P.wood, 0.72 + hash(Math.floor((x - room.x) / 5), 0, 8) * 0.12 - (y > room.y - 4 ? 0.2 : 0), x, y)),
    right: (x, y) => ((x - room.x) % 5 === 0 ? P.wood[0] : tone(P.wood, 0.36 + hash(Math.floor((x - room.x) / 5), 1, 8) * 0.1, x, y)),
  });
  // window on the lit face, warm inside; door on the shaded face
  const wx = room.x - 20;
  const wy = room.y - 21 + Math.round((wx - room.x) / 2) + 8;
  hut.poly([[wx - 2, wy - 1], [wx + 12, wy + 6], [wx + 12, wy + 21], [wx - 2, wy + 14]], P.wood[1]);
  hut.poly([[wx, wy + 1], [wx + 10, wy + 6], [wx + 10, wy + 18], [wx, wy + 13]], (x, y) => (y - (wy + (x - wx) / 2) < 5 ? P.glow : P.lamp[1]));
  hut.line(wx + 5, wy + 3, wx + 5, wy + 16, P.wood[1]);
  hut.line(wx, wy + 7, wx + 10, wy + 12, P.wood[1]);
  hut.line(wx - 2, wy + 15, wx + 12, wy + 22, P.wood[4]);
  const dx0 = room.x + 9;
  const dy0 = room.y + 9 - Math.round((dx0 - room.x) / 2);
  hut.poly([[dx0, dy0 - 22], [dx0 + 11, dy0 - 27], [dx0 + 11, dy0 - 5], [dx0, dy0]], (x, y) => ((x - dx0) % 4 === 0 ? P.wood[0] : tone(P.wood, 0.18, x, y)));
  hut.set(dx0 + 8, dy0 - 14, P.bronze[5]);
  // roof
  const roofBase = room.y - 32;
  const corner = (du, dv) => {
    const p = iso(du, dv);
    return [room.x + p.x, roofBase + p.y];
  };
  const apex = [room.x, roofBase - 34];
  const Wc = corner(-0.66, 0.6);
  const Sc = corner(0.66, 0.6);
  const Ec = corner(0.66, -0.6);
  const Nc = corner(-0.66, -0.6);
  hut.poly([Nc, Ec, apex], (x, y) => shingle(x, y, apex[1], false));
  hut.poly([Wc, Nc, apex], (x, y) => shingle(x, y, apex[1], true));
  hut.poly([Wc, Sc, apex], (x, y) => shingle(x, y, apex[1], true));
  hut.poly([Sc, Ec, apex], (x, y) => shingle(x, y, apex[1], false));
  hut.line(Wc[0], Wc[1] + 1, Sc[0], Sc[1] + 1, P.roof[0]);
  hut.line(Sc[0], Sc[1] + 1, Ec[0], Ec[1] + 1, P.roof[0]);
  hut.line(apex[0], apex[1], Sc[0], Sc[1], P.roof[4]);
  // railing along the deck's front edges
  const dW = iso(-0.85, 0.8);
  const dS = iso(0.85, 0.8);
  const dE = iso(0.85, -0.8);
  const rail = (a, b) => {
    for (let t = 0; t <= 1.001; t += 0.125) {
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      hut.line(x, y - 8, x, y - 17, P.wood[2]);
      hut.set(x - 1, y - 17, P.wood[4]);
    }
    hut.line(a[0], a[1] - 18, b[0], b[1] - 18, P.wood[4]);
    hut.line(a[0], a[1] - 17, b[0], b[1] - 17, P.wood[1]);
  };
  rail([deck.x + dW.x, deck.y + dW.y], [deck.x + dS.x - 12, deck.y + dS.y - 6]);
  rail([deck.x + dS.x + 4, deck.y + dS.y - 2], [deck.x + dE.x, deck.y + dE.y]);
  // pennant
  const pole = [apex[0], apex[1] - 14];
  hut.line(apex[0], apex[1], pole[0], pole[1], P.wood[1]);
  for (let k = 0; k < 13; k++) {
    const yy = pole[1] + Math.round(Math.sin((k / 5 + (f / n) * 2) * Math.PI) * (big ? 2.5 : 1.5));
    const len = 6 - Math.floor(k / 2.4);
    for (let j = 0; j < len; j++) hut.set(pole[0] + 1 + k, yy + j, j === 0 ? P.cloth[4] : k % 4 < 2 ? P.cloth[3] : P.cloth[2]);
  }
  selout(hut);
  // rope ladder to the ground
  const ladder = new Img(W, H);
  const lx = deck.x + dS.x - 8;
  const ly = deck.y + dS.y - 2;
  ladder.line(lx - 4, ly, lx - 6, pv.y - 3, P.bark[3]);
  ladder.line(lx + 4, ly, lx + 6, pv.y - 2, P.bark[3]);
  for (let y = ly + 5; y < pv.y - 4; y += 7) {
    ladder.line(lx - 4, y, lx + 4, y + 1, P.wood[4]);
    ladder.line(lx - 4, y + 1, lx + 4, y + 2, P.wood[1]);
  }

  const front = new Img(W, H);
  leaves(front, 34, 118, 28, 18, P.leaf, 104, { blob: 5, bias: -0.06 });
  leaves(front, 144, 114, 28, 18, P.leaf, 105, { blob: 5, bias: -0.1 });

  img.blit(selout(shear(back, sway), { skipBottom: true }), 0, 0);
  img.blit(trunk, 0, 0);
  img.blit(hut, 0, 0);
  img.blit(ladder, 0, 0);
  img.blit(selout(shear(front, sway)), 0, 0);
  if (big)
    for (let k = 0; k < 12; k++) {
      const t = (k / 12 + f / n) % 1;
      const x = 24 + hash(k, 1, 4) * 128 + Math.sin(t * 9 + k) * 4;
      const y = 80 + t * 120;
      img.set(x, y, fx(k % 2 ? P.leaf[5] : P.leaf[4]));
      img.set(x + 1, y, fx(P.leaf[3]));
    }
  return img;
}

// The tree house cut from a picture (scripts/pixel/cut-treehouse.mjs), when art/sprites has one: the same clips as
// the painted tree. Only the leaves sway, over a still copy of themselves so no gap opens; the trunk and hut stand.
const CUT = join(dirname(fileURLToPath(import.meta.url)), '../sprites/treeHouse');
function cutTreeHouse() {
  if (!existsSync(`${CUT}.png`)) return null;
  const tree = decodePNG(readFileSync(`${CUT}.png`));
  const { pivot } = JSON.parse(readFileSync(`${CUT}.json`, 'utf8'));
  const PAD = 4;
  const SHADE = { rx: 80, ry: 28 };
  const W = tree.w + 2 * PAD;
  const H = Math.max(tree.h, pivot[1] + SHADE.ry);
  const pv = { x: pivot[0] + PAD, y: pivot[1] };
  const leafy = (c) => c[1] > c[0] * 1.25 && c[1] > c[2] * 1.1;
  const whole = new Img(W, H).blit(tree, PAD, 0);
  const crown = whole.clone().map((c) => (leafy(c) ? c : null));
  const wood = whole.clone().map((c) => (leafy(c) ? null : c));
  const greens = [...new Set(crown.d.length ? Array.from({ length: W * H }, (_, k) => crown.get(k % W, Math.floor(k / W))?.join()) : [])].filter(Boolean).map((k) => k.split(',').map(Number)).sort((a, b) => b[1] - a[1]);
  const frame = (f, n, big) => {
    const amp = big ? 3 : 1.2;
    const sway = (y) => wave(f, n) * amp * Math.max(0, Math.min(1, (pv.y - 80 - y) / 120)) ** 1.5;
    const img = new Img(W, H);
    softShadow(img, pv.x + 10, pv.y - 2, SHADE.rx, SHADE.ry - 2);
    img.blit(whole, 0, 0).blit(shear(crown, sway), 0, 0).blit(wood, 0, 0);
    if (big)
      for (let k = 0; k < 12; k++) {
        const t = (k / 12 + f / n) % 1;
        const x = 30 + hash(k, 1, 4) * (W - 60) + Math.sin(t * 9 + k) * 4;
        const y = pv.y - 130 + t * 120;
        img.set(x, y, fx(greens[k % 2]));
        img.set(x + 1, y, fx(greens[2] ?? greens[0]));
      }
    return img;
  };
  return { w: W, h: H, pivot: [pv.x, pv.y], flat: false, clips: { idle: clip(6, 320, (i, n) => frame(i, n, false)), sway: clip(6, 140, (i, n) => frame(i, n, true), false) } };
}

// Foam strokes on dark water: short light dashes on a jittered grid, drifting right as the frames advance.
function foamStroke(x, y, f, n) {
  const gx = Math.floor(x / 15);
  const gy = Math.floor(y / 5);
  if (hash(gx, gy, 6) > 0.55) return null;
  const sx = gx * 15 + ((Math.floor(hash(gx, gy, 3) * 10) + Math.floor((f / n) * 15)) % 15);
  const len = 2 + Math.floor(hash(gx, gy, 4) * 5);
  const sy = gy * 5 + Math.floor(hash(gx, gy, 5) * 4);
  return y === sy && x >= sx && x < sx + len ? (hash(gx, gy, 7) < 0.3 ? P.foam : P.foamSoft) : null;
}

// ---------- pond: a stone rim, dark water with foam strokes drifting, lilies, reeds, a koi ----------
function pond(f, n, ripple) {
  const W = 168;
  const H = 108;
  const cx = 84;
  const cy = 56;
  const img = new Img(W, H);
  const at = (x, y) => {
    const { u, v } = fromIso(x + 0.5 - cx, y + 0.5 - cy);
    return { u, v, e: Math.hypot(u / 1.6, v / 1.4) };
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const { u, v, e } = at(x, y);
      if (e < 0.93) {
        const near = Math.max(0, (y - cy) / 40);
        let t = 0.5 - (1 - e) * 0.35 + (e > 0.82 && y < cy ? 0.18 : 0) - (e > 0.8 && y > cy ? 0.22 : 0) + near * 0.05;
        let c = foamStroke(x, y, f, n) ?? tone(P.water, t, x, y, 0.5);
        if (e > 0.88 && hash(x, y + f, 8) < 0.35) c = P.foamSoft;
        if (ripple) {
          const ring = 0.1 + (f / n) * 0.85;
          if (Math.abs(e - ring) < 0.025 || Math.abs(e - ring + 0.22) < 0.02) c = (x + y) % 3 ? P.foam : P.foamSoft;
        }
        img.set(x, y, c);
      } else if (e < 1.12) {
        const ang = Math.atan2(v, u);
        const outer = e > 1.03;
        const k = (ang / (2 * Math.PI)) * 30 + (outer ? 0.5 : 0);
        const cell = Math.floor(k);
        const g = frac(k);
        const sd = Math.cos(ang - 0.4);
        if (g < 0.1 || g > 0.94) img.set(x, y, P.stone[0]);
        else {
          const rim = (outer ? e > 1.09 : e < 0.96) ? -0.18 : 0;
          img.set(x, y, tone(P.stone, 0.5 + hash(cell, outer ? 1 : 0, 3) * 0.2 - sd * 0.15 + (g < 0.3 ? 0.12 : g > 0.75 ? -0.12 : 0) + rim, x, y));
        }
      }
    }
  const pads = [[-0.65, -0.1, 0], [0.55, 0.5, 1], [0.25, -0.75, 2], [-0.2, 0.75, 3], [0.9, -0.2, 4]];
  pads.forEach(([u, v, k]) => {
    const p = iso(u, v);
    const px = cx + p.x;
    const py = cy + p.y + ((f + k) % n < n / 2 ? 0 : 1);
    img.ellipse(px, py, 8, 3.6, (x, y) => tone(P.lily, 0.7 - (x - px) / 18 - (y - py) / 10, x, y));
    img.line(px + 2, py, px + 7, py - 1, P.water[2]);
    img.line(px + 2, py + 1, px + 6, py + 2, P.water[2]);
    if (k === 1 || k === 4) {
      img.rect(px - 2, py - 3, 4, 2, P.flowers[4]);
      img.rect(px - 1, py - 4, 2, 1, P.flowers[5]);
      img.set(px, py - 3, P.gold[2]);
    }
  });
  if (!ripple) {
    const a = (f / n) * Math.PI * 2;
    const fish = iso(Math.cos(a) * 0.7, Math.sin(a) * 0.55);
    const dir = Math.cos(a + Math.PI / 2) - Math.sin(a + Math.PI / 2) > 0 ? 1 : -1;
    for (let k = 0; k < 6; k++) img.set(cx + fish.x - k * dir, cy + fish.y + (k > 3 ? (f % 2) : 0), k === 1 || k === 4 ? P.foam : P.flowers[1]);
  }
  const reeds = [[-48, -22], [-44, -24], [-40, -25], [-36, -26], [30, -24], [34, -23], [38, -21], [-54, -16], [42, -19]];
  reeds.forEach(([dx, dy], i) => {
    const h = 14 + (i % 3) * 4;
    const s = wave(f + i, n) * 1.5;
    for (let k = 0; k < h; k++) {
      const x = cx + dx + Math.round(s * (k / h) ** 2);
      img.set(x, cy + dy - k, tone(P.laurel, 0.3 + (k / h) * 0.5 + (i % 2) * 0.1, x, k));
    }
    if (i % 2 === 0) img.rect(cx + dx + Math.round(s), cy + dy - h - 4, 2, 5, (x, y) => (x === cx + dx + Math.round(s) ? P.bark[4] : P.bark[2]));
  });
  return img;
}

// ---------- hammock: a striped cloth slung between two forest pines, lying along v ----------
// The pines stand 3.5 tiles apart along v, one either side of the pivot, which is the dock: the far one up and to the
// right, the near one down and to the left. Each is frame 0 of a forest tree's strip, planted on its foot. The cloth is
// tied round each trunk 34 px up and sags to 18 px above the ground under its middle, deep enough to hold the man at
// his full size. The trees and the knots never move; only the cloth swings.
const HAMMOCK = { w: 184, h: 204, pivot: [92, 170] };
const [HX, HY] = HAMMOCK.pivot;
const HAMMOCK_FAR = [HX + iso(0, -1.75).x, HY + iso(0, -1.75).y];
const HAMMOCK_NEAR = [HX + iso(0, 1.75).x, HY + iso(0, 1.75).y];
// A forest pine's frame is 65×141 with its foot at (32, 135); its trunk's middle is 2 px left of the foot.
const PINE = { w: 65, h: 141, foot: [32, 135], trunk: -2 };
const knot = ([x, y]) => [x + PINE.trunk, y - 34];
// The cloth's ends, a short rope in from each knot, and its lowest point, 18 px above the ground under its middle.
const along = (t) => {
  const [a, b] = [knot(HAMMOCK_FAR), knot(HAMMOCK_NEAR)];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 2];
};
const [CLOTH_FAR, CLOTH_NEAR] = [along(0.1), along(0.9)];
const CLOTH_LOW = HY - 18;
// Where the cloth is lowest, from the dock. The man lying in it is drawn over this point.
export const HAMMOCK_LOW = { x: (CLOTH_FAR[0] + CLOTH_NEAR[0]) / 2 - HX, y: CLOTH_LOW - HY };
// one shadow under the sling and one at each trunk's foot, as the forest's pines lay
const HAMMOCK_SHADOWS = [[HX + 4, HY + 2, 36, 12], [HAMMOCK_FAR[0] + 3, HAMMOCK_FAR[1], 16, 5], [HAMMOCK_NEAR[0] + 3, HAMMOCK_NEAR[1], 16, 5]];
// The page draws each tree as a part of its own that sorts at its foot, and the rest at the dock (`parts` in
// scripts/pixel/build-art.mjs). These are the regions of the frame each tree owns: its crown above the cloth, its
// trunk, its foot. The cloth never enters them; a rope may, where it meets the trunk.
const FAR_TREE = [[112, 0], [184, 0], [184, 204], [134, 204], [134, 134], [138, 134], [138, 100], [112, 100]];
const NEAR_TREE = [[0, 0], [72, 0], [72, 125], [48, 125], [48, 150], [44, 150], [44, 190], [58, 190], [58, 204], [0, 204]];

const SPRITES = join(dirname(fileURLToPath(import.meta.url)), '../sprites');
function pine(name) {
  const src = decodePNG(readFileSync(join(SPRITES, `${name}-idle.png`)));
  if (src.h !== PINE.h || src.w % PINE.w) throw new Error(`${name}-idle.png: expected frames of ${PINE.w}×${PINE.h}, got a ${src.w}×${src.h} strip`);
  const img = new Img(PINE.w, PINE.h);
  for (let y = 0; y < PINE.h; y++) for (let x = 0; x < PINE.w; x++) img.set(x, y, src.get(x, y));
  return img;
}
const PINES = { far: pine('forestTree'), near: pine('forestTree2') };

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
function hammock(f, n, big) {
  const { w: W, h: H } = HAMMOCK;
  const img = new Img(W, H);
  for (const s of HAMMOCK_SHADOWS) softShadow(img, ...s);
  const tree = (pic, foot) => {
    const l = new Img(W, H).blit(pic, foot[0] - PINE.foot[0], foot[1] - PINE.foot[1]);
    const ky = knot(foot)[1];
    for (let x = foot[0] - 5; x <= foot[0] + 1; x++) {
      l.set(x, ky - 1, P.sand[2]);
      l.set(x, ky, P.sand[1]);
    }
    return l;
  };
  const far = tree(PINES.far, HAMMOCK_FAR);
  const near = tree(PINES.near, HAMMOCK_NEAR);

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
  const sling = softShadow(new Img(W, H), ...HAMMOCK_SHADOWS[0]).blit(cloth, 0, 0);
  for (const [name, layer, poly, inside] of [['far tree', far, FAR_TREE, true], ['near tree', near, NEAR_TREE, true], ['cloth', sling, FAR_TREE, false], ['cloth', sling, NEAR_TREE, false]]) {
    const k = strays(layer, poly, inside);
    if (k) throw new Error(`hammock frame ${f}: ${k} px of the ${name} ${inside ? 'outside' : 'inside'} a tree's part`);
  }
  return img.blit(far, 0, 0).blit(rope, 0, 0).blit(cloth, 0, 0).blit(near, 0, 0);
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
  // the cut stone ring matches the drawn one; it has no reeds, and the ground paints the bank round it
  pond: fromStrips('pond', {
    w: 168, h: 108, pivot: [84, 56], flat: true,
    clips: { idle: clip(8, 220, (i, n) => pond(i, n, false)), ripple: clip(6, 130, (i, n) => pond(i, n, true), false) },
  }),
  // the man lies in the cloth at full size; its trees are parts that sort at their own feet
  hammock: fromStrips('hammock', {
    ...HAMMOCK, flat: false,
    parts: [{ foot: HAMMOCK_FAR, region: FAR_TREE }, { foot: HAMMOCK_NEAR, region: NEAR_TREE }],
    clips: { idle: clip(6, 260, (i, n) => hammock(i, n, false)), sway: clip(6, 140, (i, n) => hammock(i, n, true), false) },
  }, { idle: { shadow: HAMMOCK_SHADOWS }, sway: { shadow: HAMMOCK_SHADOWS } }),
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
  treeHouse: cutTreeHouse() ?? {
    w: 176, h: 244, pivot: [88, 216], flat: false,
    clips: { idle: clip(6, 320, (i, n) => treeHouse(i, n, false)), sway: clip(6, 140, (i, n) => treeHouse(i, n, true), false) },
  },
};
