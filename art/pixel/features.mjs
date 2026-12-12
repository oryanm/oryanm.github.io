import { bonfire } from './bonfire.mjs';
import { well } from './well.mjs';
import { treeHouse } from './tree-house.mjs';
import { Img, P, iso, noise, selout, softShadow, tone, wave } from './draw.mjs';
import { pines } from './pines.mjs';
import { POND, pond } from './pond.mjs';
import { fromStrips } from './strips.mjs';

const clip = (n, ms, draw, loop = true) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });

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
  bonfire,
  well,
  tent: fromStrips('tent', {
    ...TENT, flat: false,
    clips: { idle: clip(4, 420, (i, n) => tent(i, n, false)), sway: clip(6, 110, (i, n) => tent(i, n, true), false) },
  }, { idle: { shadow: TENT_SHADOW }, sway: { shadow: TENT_SHADOW } }),
  treeHouse,
};
