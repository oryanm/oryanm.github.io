import { Img, P, hash, selout, softShadow, tone } from './draw.mjs';

// A rural mailbox on a wooden post: a galvanized box with a rounded top, its door on the +u end, and a red flag on
// its lit +v side. Drawn as surfaces sampled in 3D, each shaded by its normal and kept where it is nearest.
const w = 60,
  h = 72,
  pivot = [28, 64];

// 3D lengths are in px: one tile is 45.25 along the ground, and up is one screen px.
const S = 32 / 45.25;
const POST = { half: 2.5, h: 38 };
const BOX = { back: -12, front: 14, half: 6, wall: 8 };
const FLAG = { u: BOX.back + 9, z: 5, arm: 16, plate: [7, 5] };
// Toward the light: the top brightest, the +v side lit, the +u end in shade.
const LIGHT = (() => {
  const [u, v, z] = [0.3, 0.55, 0.8];
  const n = Math.hypot(u, v, z);
  return [u / n, v / n, z / n];
})();

const steel = P.stone;
const red = ['#4f1b2a', '#882131', '#ba302e', '#e54b32', '#ff8650'];
const wood = P.wood;

const lit = ([u, v, z]) => Math.max(0, u * LIGHT[0] + v * LIGHT[1] + z * LIGHT[2]);

function canvas() {
  const img = new Img(w, h);
  const near = new Float32Array(w * h).fill(-Infinity);
  // Plots the surface point (u, v, z), moved `dx` screen px, where nothing nearer is drawn yet.
  const plot = (u, v, z, color, dx = 0) => {
    const x = Math.round(pivot[0] + (u - v) * S + dx);
    const y = Math.round(pivot[1] + ((u + v) * S) / 2 - z);
    if (!img.in(x, y)) return;
    const d = u + v + z / S;
    if (d <= near[y * w + x]) return;
    near[y * w + x] = d;
    img.set(x, y, typeof color === 'function' ? color(x, y) : color);
  };
  return { img, plot };
}

const STEP = 0.3;
const span = (a, b, f, step = STEP) => {
  for (let t = a; t <= b; t += step) f(t);
};

function post(plot) {
  const { half, h: top } = POST;
  span(0, top, (z) =>
    span(-half, half, (s) => {
      const grain = (hash(Math.round(s * 2), Math.floor(z / 5), 3) - 0.5) * 0.12;
      plot(s, half, z, (x, y) => tone(wood, 0.25 + lit([0, 1, 0]) * 0.55 + grain, x, y, 0.3));
      plot(half, s, z, (x, y) => tone(wood, 0.1 + lit([1, 0, 0]) * 0.55 + grain, x, y, 0.3));
    }),
  );
}

// The box's cross-section across u: straight walls, then a half-round top. Each point comes with its normal.
function section(f) {
  const { half, wall } = BOX;
  span(0, wall, (z) => {
    f(half, z, [0, 1, 0]);
    f(-half, z, [0, -1, 0]);
  });
  span(0, Math.PI, (a) => f(half * Math.cos(a), wall + half * Math.sin(a), [0, Math.cos(a), Math.sin(a)]), STEP / BOX.half);
}

function box(plot, dx, glint) {
  const { back, front, half, wall } = BOX;
  const base = POST.h;
  const ribs = [back + 2.5, front - 2.5];
  span(back, front, (u) => {
    const rib = ribs.some((r) => Math.abs(u - r) < 0.8) ? 0.14 : 0;
    section((v, z, n) => {
      const shine = glint !== null && n[2] > 0.85 && Math.abs(u - glint) < 1.2 ? 0.35 : 0;
      plot(u, v, base + z, (x, y) => tone(steel, 0.12 + lit(n) * 0.78 + rib + shine, x, y, 0.5), dx);
    });
  });
  // The door on the front end, a shade darker than the body, with its rim and latch catching the light.
  span(-half, half, (v) => {
    const top = wall + Math.sqrt(Math.max(0, half * half - v * v));
    span(0, top, (z) => {
      const edge = Math.min(half - Math.abs(v), z, top - z) < 0.9;
      const latch = Math.abs(v) < 1.2 && Math.abs(z - wall - half + 1.5) < 1.2;
      plot(front + 0.4, v, base + z, latch ? steel[6] : edge ? steel[4] : steel[2], dx);
    });
  });
}

// The flag's arm swings about its pivot on the +v side: `angle` 90 holds it up, 180 lays it along the box.
function flag(plot, dx, angle) {
  const { u: pu, z: pz, arm, plate } = FLAG;
  const v = BOX.half + 1;
  const base = POST.h + pz;
  const a = (angle * Math.PI) / 180;
  const along = [Math.cos(a), Math.sin(a)];
  const across = [-Math.sin(a), Math.cos(a)];
  span(0, arm, (t) => span(-0.6, 0.6, (s) => plot(pu + along[0] * t + across[0] * s, v, base + along[1] * t + across[1] * s, red[1], dx)));
  const end = [pu + along[0] * arm, base + along[1] * arm];
  span(0, plate[0], (s) =>
    span(-plate[1], 0, (t) => {
      const [u, z] = [end[0] + across[0] * s + along[0] * t, end[1] + across[1] * s + along[1] * t];
      plot(u, v, z, (x, y) => tone(red, 0.55 + (t > -1 ? 0.25 : 0) - s / 30, x, y, 0.4), dx);
    }),
  );
  plot(pu, v + 0.2, base, steel[5], dx);
}

function figure({ angle, dx = 0, glint = null }) {
  const { img, plot } = canvas();
  post(plot);
  box(plot, dx, glint);
  flag(plot, dx, angle);
  return selout(img, { k: 0.45 });
}

const ground = () => softShadow(new Img(w, h), pivot[0] + 3, pivot[1], 13, 5);

// The flag ticks in the breeze, and the sun runs along the top now and then.
function idle(i) {
  return ground().blit(figure({ angle: [90, 86, 90, 94][i], glint: [null, null, BOX.back + 4, BOX.front - 6][i] }), 0, 0);
}

// Dropped by the water, it rattles on its post and drops its flag, flicking off the splash, then stands up straight.
function refuse(i) {
  const img = ground().blit(figure({ angle: [90, 150, 180, 175, 130, 90][i], dx: [0, -2, 2, -1, 1, 0][i] }), 0, 0);
  if (i > 0 && i < 4)
    for (const [ox, oy, r] of [
      [14, 18, 1.6],
      [8, 26, 1.3],
      [47, 20, 1.3],
    ]) {
      const x = ox + (ox < w / 2 ? -i : i),
        y = oy + (i - 2) ** 2;
      img.ellipse(x, y, r, r, P.water[3]);
      img.set(x - 1, y - 1, P.foam);
      img.set(x, y, P.foamSoft);
    }
  return img;
}

export const mailbox = {
  w,
  h,
  pivot,
  clips: {
    idle: { frames: 4, ms: 260, loop: true, draw: idle },
    refuse: { frames: 6, ms: 110, loop: false, draw: refuse },
  },
};
