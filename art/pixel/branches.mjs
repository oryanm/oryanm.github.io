import { Img, clamp, hash, noise } from './draw.mjs';

export const bark = ['#201d21', '#36292a', '#49322e', '#5d3d35', '#7e5243', '#a46a50', '#c28563', '#dfa563'];
export const leaf = [
  '#0e1a22', '#11262d', '#153535', '#21483c', '#2d5a41', '#406e49',
  '#56814c', '#709656', '#94ae5b', '#b4c36c', '#e5d981',
];

// A path runs from the base of a limb to its tip, with the radius at each bend.
// Find the nearest point along it so the bark grain follows the bend through the joint.
export function limb(img, path, bias = 0, colors = bark) {
  const surface = new Map();
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay, ar] = path[i - 1];
    const [bx, by, br] = path[i];
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy);
    const r = Math.ceil(Math.max(ar, br));
    for (let y = Math.min(ay, by) - r; y <= Math.max(ay, by) + r; y++) {
      for (let x = Math.min(ax, bx) - r; x <= Math.max(ax, bx) + r; x++) {
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / (len * len), 0, 1);
        const u = x - ax - t * dx, v = y - ay - t * dy;
        const width = ar + (br - ar) * t;
        const d = Math.hypot(u, v) / width;
        const key = y * img.w + x;
        if (d > 1 || d >= (surface.get(key)?.d ?? Infinity)) continue;
        const across = (v * dx - u * dy) / len;
        const along = length + t * len;
        const grain = noise(across * 0.5, along * 0.13, ax + ay);
        let light = 3 + bias - (u + v) / width * 2 - d * d;
        if (width > 2) light += (grain - 0.5) * 3;
        const index = d > 0.9 ? 0 : clamp(Math.round(light), 0, 6);
        surface.set(key, { d, x, y, index });
      }
    }
    length += len;
  }
  for (const { x, y, index } of surface.values()) img.set(x, y, colors[index]);
}

// Lobes overlap from the back of the crown to the front. Light falls across the
// whole lobe and catches the upper left of each smaller spray of leaves.
export function foliage([cx, cy, rx, ry, sun], seed, colors) {
  const w = rx + 8, h = ry + 7;
  const img = new Img(w * 2, h * 2);
  img.ellipse(w, h, rx * 0.8, ry * 0.8, colors[1]);
  const count = Math.round(rx * ry / 3.3);
  for (let i = 0; i < count; i++) {
    const a = hash(i, 1, seed) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 2, seed));
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    const edge = 0.79 + 0.37 * noise(u * 3, v * 3, seed);
    const x = w + Math.round(u * rx * edge), y = h + Math.round(v * ry * edge);
    const size = 2.5 + hash(i, 3, seed) * 3.5;
    const lit = sun - u * 1.6 - v * 2.3 + (hash(i, 4, seed) - 0.5) * 2.5;
    const reach = Math.ceil(size);
    for (let j = -reach; j <= reach; j++) {
      for (let k = -reach; k <= reach; k++) {
        const dx = k / size, dy = j / (size * 0.73);
        const d = dx * dx + dy * dy;
        if (d > 1.4) continue;
        const tuft = noise(k / 2, j / 2, seed * 279 + i);
        if (d > 0.36 + tuft * 1.16) continue;
        let light = lit - dx - dy * 1.35 + (tuft - 0.5) * 2;
        if (d > 0.35 && dy < -0.2 && lit > 3 && tuft > 0.48) light++;
        img.set(x + k, y + j, colors[clamp(Math.round(light), 1, colors.length - 1)]);
      }
    }
  }
  // Broken little forks of leaves across the lit edges of each cluster.
  for (let i = 0; i < count * 0.6; i++) {
    const x = Math.round(w + (hash(i, 8, seed) * 2 - 1) * rx);
    const y = Math.round(h + (hash(i, 9, seed) * 2 - 1) * ry);
    if (!img.alpha(x, y)) continue;
    const t = sun - (x - w) / rx * 1.6 - (y - h) / ry * 2.3;
    const light = clamp(Math.round(t + hash(i, 10, seed) * 4 - 1.5), 1, colors.length - 1);
    img.rect(x - 1, y, 2, 1, colors[light]);
    img.set(x + 1, y - 1, colors[light]);
    img.set(x, y + 1, colors[Math.max(1, light - 2)]);
  }
  return { img, x: cx - w, y: cy - h };
}

// Paired strokes pick up the lip of a split in the bark.
export function ridge(img, points, light = 5) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    img.line(a[0] + 1, a[1] + 1, b[0] + 1, b[1] + 1, bark[1]);
    img.line(...a, ...b, bark[light]);
  }
}

export function hollow(img, cx, cy, r) {
  img.ellipse(cx, cy, r + 2, r * 1.65 + 2, (x, y) => {
    const u = (x - cx) / r, v = (y - cy) / (r * 1.6);
    const d = Math.hypot(u + 0.2 * Math.sin(v * 4), v);
    if (d < 0.74) return '#15151d';
    if (d < 0.98) return bark[v > 0.4 ? 4 : 1];
    return bark[u + v < -0.2 ? 5 : 2];
  });
}

export function moss(img, x, y, len) {
  for (let i = 0; i < len; i++) {
    const dy = Math.round(hash(i, x, y) * 2);
    img.rect(x + i, y - dy, 1, dy + 2, leaf[3]);
    img.set(x + i, y - dy, leaf[hash(i, x) > 0.5 ? 6 : 7]);
    if (dy) img.set(x + i, y + 1 - dy, leaf[5]);
  }
}

// Pairs of leaves on runners hanging from the boughs.
export function ivy(img, x, y, len, sway) {
  for (let j = 0; j < len; j++) {
    const u = x + Math.round(Math.sin(j / 2.8) + sway * (j / len) ** 2);
    img.set(u, y + j, leaf[2]);
    if (j % 2) continue;
    const side = j % 4 ? 1 : -1;
    const k = j < len / 2 ? 6 : 5;
    img.rect(u + side - 1, y + j, 3, 2, leaf[k - 2]);
    img.set(u + side, y + j + 1, leaf[k]);
    img.set(u + side * 2, y + j, leaf[k + 1]);
    img.set(u + side * 2, y + j + 2, leaf[2]);
  }
}
