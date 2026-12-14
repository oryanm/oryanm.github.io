import { Img, iso, selout, tone, softShadow } from './draw.mjs';
import { pines } from './pines.mjs';

const w = 184,
  h = 208,
  pivot = [92, 170];
const foot = (v) => [pivot[0] + iso(0, v).x, pivot[1] + iso(0, v).y];
const far = foot(-1.75),
  near = foot(1.75);
const parts = [
  {
    foot: far,
    region: [
      [112, 0],
      [184, 0],
      [184, h],
      [134, h],
      [134, 134],
      [138, 134],
      [138, 100],
      [112, 100],
    ],
  },
  {
    foot: near,
    region: [
      [0, 0],
      [72, 0],
      [72, 137],
      [50, 137],
      [50, 150],
      [44, 150],
      [44, 190],
      [58, 190],
      [58, h],
      [0, h],
    ],
  },
];
const flax = ['#291e28', '#4a3330', '#765040', '#ae7751', '#bc8d61', '#e5bc81', '#ffe3a6'];
// Two turns around the trunk with a half hitch and a tucked, fraying tail.
function pine(img, spec, [fx, fy], side) {
  img.blit(spec.clips.idle.draw(0), fx - spec.pivot[0], fy - spec.pivot[1]);
  const x = fx - 2,
    y = fy - 34 - (side === 1 ? 3 : 0);
  for (let i = -4; i <= 4; i++) {
    const dy = Math.round((i * i) / 12);
    for (const j of [0, -3]) {
      const k = i < -3 ? 3 : i < 1 ? 5 : i < 4 ? 4 : 2;
      img.set(x + i, y + j + 2 - dy, flax[0]);
      img.set(x + i, y + j + 1 - dy, flax[k - 2 + (i & 1)]);
      img.set(x + i, y + j - dy, flax[k + (i & 1)]);
    }
  }
  const k = x + side * 4;
  img.line(k, y, k - side, y + 7, flax[0]);
  img.line(k + side, y, k, y + 6, flax[4]);
  img.set(k, y + 4, flax[2]);
  img.set(k + side, y + 7, flax[3]);
  const hitch = ['..00..', '.06520', '064462', '036540', '.03210', '..00..'];
  hitch.forEach((row, j) =>
    [...row].forEach((p, i) => {
      if (p !== '.') img.set(k + (i - 2) * side, y + j - 3, flax[+p]);
    }),
  );
}

// Cast the shadow along the ground line between the trunks.
const fixed = new Img(w, h);
const shade = softShadow(new Img(w, h), 96, 172, 39, 11);
for (let x = 55; x <= 139; x++)
  for (let y = 162; y <= 186; y++) {
    const c = shade.get(x, y);
    if (c) fixed.set(x, y - Math.round((x - 96) * 0.49), c);
  }
function cord(ax, ay, bx, by) {
  for (const [i, c] of [
    [2, 0],
    [1, 2],
    [0, 5],
  ]) {
    fixed.line(ax, ay + i, bx, by + i, (x) => flax[c + (i === 1 && x % 3 === 1 ? 1 : i === 0 && x % 3 === 2 ? -1 : 0)]);
  }
}
cord(38, 160, 48, 163);
cord(132, 119, 143, 107);
pine(fixed, pines.forestTree, far, -1);
pine(fixed, pines.forestTree2, near, 1);

// Sun-faded canvas in broad bands across the bed.
const linen = ['#292332', '#423143', '#68505a', '#885e53', '#a77958', '#c99867', '#e3b781', '#f9d79f', '#ffebbd', '#fff7d9'];
const brick = ['#281927', '#421f30', '#612231', '#852835', '#a33936', '#c34a37', '#df6040', '#ef7f50', '#ffa66d', '#ffd895'];
const blue = ['#121526', '#191e33', '#242f49', '#2c4060', '#385776', '#496f92', '#628aaa', '#8eafbf', '#b6cdd1', '#e1e2d5'];

// A section of the cloth travels down the inside of the sling, then rolls
// over the near lip. Continue the same transverse stripes around that turn.
const gauss = (x, w) => Math.exp(-((x / w) ** 2));
const dyes = [brick, linen, blue];
function weave(u, y, h, front) {
  const v = y / Math.max(h, 1),
    bow = Math.sin(Math.PI * u),
    pinch = 1 - bow;
  const offset = front ? 4.5 + v * 1.7 - 5 * v * v : -4.6 + v * 9.1 + 1.4 * Math.sin(Math.PI * v);
  const line = 84 * u - offset * bow ** 0.75;
  const dye = dyes[Math.floor((line + 2.2) / 8.35) % 3];
  const ribs = (a, b) => gauss(v - a, b);
  // At each binding the weight pulls the fabric into a fan of pleats.
  // Their crests widen as they travel towards the middle of the span.
  const gather = 0.2 + 0.8 * (1 - bow ** 1.7);
  const pleat = (p, width) => ribs(p - width, width * 0.85) - 1.32 * ribs(p, width);
  let t;
  if (!front) {
    const crease = 0.34 - 0.17 * u + 0.07 * bow;
    t = 0.75 - 0.27 * v - 0.26 * ribs(1, 0.18) - 0.075 * u;
    t += 0.1 * ribs(0.13, 0.09) + (0.092 + 0.18 * gather) * pleat(crease, 0.054 + 0.038 * bow);
    t += (0.09 + 0.16 * gather) * pleat(0.72 - 0.13 * u, 0.058 + 0.033 * bow);
    t += 0.085 * ribs(0.52 - 0.08 * u, 0.065) - 0.055 * ribs(0.77 + 0.045 * bow, 0.08);
  } else {
    const bend = 0.53 + 0.13 * Math.cos(5 * u);
    t = 0.72 - 0.49 * v - 0.07 * u + 0.08 * ribs(0.23, 0.11);
    t += (0.15 + 0.12 * gather) * pleat(bend, 0.12);
    t += 0.08 * ribs(0.83, 0.095) - 0.11 * ribs(0.96, 0.08);
    t -= 0.17 * gauss(y - 1, 0.55);
  }
  t -= 0.22 * pinch ** 3;
  if (y === 0) return tone(dye, 0.96 - 0.26 * pinch - 0.1 * u + 0.05 * Math.sin(18 * u), Math.round(line), y, 0.22);
  if (y === h) return tone(dye, front ? 0.125 : 0.095);
  return tone(dye, t, Math.floor(line), y, 0.32);
}
// Loaded and empty beds share suspension points. The near edge covers the
// occupant, and follows the same moving cross-section as the back.
function sling(swing, man = null) {
  const cloth = new Img(w, h),
    lip = new Img(w, h);
  const occupied = !!man;
  for (let x = 48; x <= 132; x++) {
    let u = (x - 48) / 84;
    for (let k = 0; k < 7; k++) u = (x - 48 - swing * Math.sin(Math.PI * u)) / 84;
    const bow = Math.max(0, Math.sin(Math.PI * u)),
      spread = bow ** 0.7;
    const line = 163 - 44 * u + (occupied ? 0 : 3.2 * bow ** 1.4) + (swing * 0.5 - swing * swing * 0.035) * bow;
    const top = Math.round(line - (8 + 3 * u) * spread);
    const rim = Math.round(line + (occupied ? 9.2 + 10 * u : 3.7 + 6 * u) * spread + 1);
    const low = Math.round(line + (occupied ? 16.2 + 16 * u : 10.8 + 7 * u) * spread + 2);
    for (let y = top; y < rim; y++) cloth.set(x, y, weave(u, y - top, rim - top - 1, false));
    for (let y = rim; y <= low; y++) lip.set(x, y, weave(u, y - rim, low - rim, true));
  }
  const shell = cloth.clone().blit(lip, 0, 0);
  selout(shell, { k: 0.65 });
  for (let y = 112; y <= 178; y++)
    for (let x = 43; x < 137; x++) {
      if (lip.alpha(x, y) || lip.alpha(x, y - 1)) lip.set(x, y, shell.get(x, y));
      else if (shell.alpha(x, y)) cloth.set(x, y, shell.get(x, y));
    }
  if (man) {
    const mx = 44 + swing,
      my = 78 + Math.round(swing * 0.5);
    // Diffuse contact shadow inside the sling, densest where cloth meets skin.
    for (let y = 116; y <= 170; y++)
      for (let x = 50; x < 132; x++) {
        if (!cloth.alpha(x, y)) continue;
        const sx = x - mx,
          sy = y - my;
        let shade = 0;
        for (const [dx, dy, strength] of [
          [-1, 0, 65],
          [0, -1, 76],
          [1, 0, 85],
          [0, 1, 120],
          [1, 1, 145],
          [2, 2, 98],
          [3, 3, 60],
          [4, 4, 32],
        ]) {
          if (man.alpha(sx - dx, sy - dy)) shade = Math.max(shade, strength);
        }
        if (shade) cloth.set(x, y, [24, 15, 35, shade]);
      }
    for (let y = 0; y < man.h; y++)
      for (let x = 0; x < man.w; x++) {
        if (!man.alpha(x, y)) continue;
        if (x > 70 && y > 49 && !cloth.alpha(x + mx, y + my)) continue;
        const a = x + mx,
          b = y + my;
        cloth.set(a, b, man.get(x, y));
        // Soft occlusion from the raised front edge on his clothing.
        for (let k = 1; k <= 3; k++)
          if (lip.alpha(a, b + k)) {
            cloth.set(a, b, [25, 13, 32, [0, 100, 62, 30][k]]);
            break;
          }
      }
  }
  cloth.blit(lip, 0, 0);
  const bind = (x, y, rows) =>
    rows.forEach((row, j) =>
      [...row].forEach((p, i) => {
        if (p !== '.') cloth.set(x + i, y + j, flax[+p]);
      }),
    );
  bind(46, 160, ['..01..', '.1651.', '045651', '135431', '024320', '.11210', '..00..']);
  bind(129, 116, ['..01..', '.1651.', '065541', '025431', '.02321', '..0110', '...00.']);
  return cloth;
}

// The pines, ropes and shadow stay put. Only the empty sling swings on this layer.
const clip = (poses, ms, loop) => ({ frames: poses.length, ms, loop, draw: (i) => sling(poses[i]) });
export const hammock = {
  w,
  h,
  pivot,
  parts,
  flat: false,
  clips: {
    supports: { frames: 1, ms: 1, loop: false, draw: () => fixed },
    idle: clip([0, 2, 1, 0, -2, -1], 260, true),
    sway: clip([0, 6, -5, 3, -1, 0], 140, false),
  },
};

// Wrap the dressed nap frames in the loaded cloth, using the same clock for
// both. The man's pivot [48,92] and the hammock's pivot share the dock.
export function withSling(pose) {
  const motion = [0, 1, 2, 1, 0, -1, -2, -1];
  return {
    frames: motion.length,
    ms: pose.ms / 2,
    loop: true,
    draw(i) {
      const cloth = sling(motion[i], pose.draw(Math.floor(i / 2)));
      return new Img(96, 116).blit(cloth, 48 - pivot[0], 92 - pivot[1]);
    },
  };
}
