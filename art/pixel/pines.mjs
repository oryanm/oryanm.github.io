import { Img, clamp, hash, softShadow } from './draw.mjs';
import { bark, leaf, limb, moss } from './branches.mjs';

// Pine needles grow in short, upturned fans. A spray of new tips catches the light
// above older needles, with a dark comb of twigs showing through underneath.
const fan = [
  '......7...6..',
  '...7.786.76.5',
  '.6.876667654.',
  '..7655676543.',
  '8755654344536',
  '.56643354443.',
  '654354432332.',
  '..43432321221',
  '.32231211.1..',
  '1..1..1......',
];
const brush = [
  '....7......',
  '.7.87..76.5',
  '.787667655.',
  '7655654543.',
  '.6544364434',
  '5433543332.',
  '.33232312.1',
  '2.12.11....',
];
const teal = ['#0e1a22', '#11262d', '#1a3737', '#244241', '#285551', '#37665b', '#4d7961', '#689171', '#7ea179', '#abc585'];
const jade = ['#0e1a22', '#11262d', '#153535', '#203d38', '#2a4b42', '#345848', '#486850', '#597b5c', '#7ea179', '#abc585'];
const sage = ['#0e1a22', '#152826', '#203d38', '#28443b', '#385547', '#486850', '#657f59', '#7e9363', '#94ae5b', '#b4c36c'];

// Positions are measured from the foot, right and up. Each needle pad has a centre,
// horizontal radius, exposure and slope. Long limbs carry several distinct pads.
const mature = {
  forestTree: {
    height: 135, width: 72, colors: jade, ms: 240,
    stem: [[0, 4, 4], [-2, 28, 3], [-2, 43, 3], [-5, 60, 3], [0, 77, 2.5], [-3, 94, 2], [2, 107, 1.5], [-1, 122, 1]],
    arms: [
      [[-4, 54, 2], [-10, 63, 1.5], [-20, 66, 1], [-25, 75, 0.6]],
      [[-18, 66, 1], [-15, 75, 0.7]],
      [[-4, 62, 2], [6, 68, 2], [18, 69, 1.5], [26, 77, 0.7]],
      [[8, 68, 1.5], [12, 80, 0.8]],
      [[0, 78, 2], [-10, 83, 1.5], [-16, 91, 1], [-23, 95, 0.6]],
      [[-3, 91, 2], [6, 96, 1.5], [16, 98, 1], [20, 106, 0.6]],
      [[2, 105, 1.5], [-9, 111, 1], [-14, 117, 0.6]],
      [[-1, 105, 1.5], [-9, 101, 0.8], [-11, 97, 0.6]],
      [[-3, 47, 1.5], [5, 52, 1], [7, 56, 0.6]],
    ],
    pads: [
      [-21, 74, 11, -1, 2], [-14, 77, 8, -1], [20, 76, 12, -1, -2], [11, 79, 12, 0, -2],
      [-17, 94, 13, 0, 2], [-6, 98, 11, -1],
      [17, 104, 13, -1, -2], [7, 109, 11, 0], [-11, 114, 13, 0, 2], [0, 122, 14, 1, -2],
    ],
    cones: [[-25, 70], [18, 73], [21, 72], [9, 74]],
  },
  forestTree2: {
    height: 131, width: 70, colors: teal, ms: 260,
    stem: [[0, 3, 4], [-2, 34, 3.5], [1, 53, 3], [6, 66, 3], [4, 76, 2.5], [10, 94, 2], [8, 110, 1.5], [14, 120, 0.6]],
    arms: [
      [[3, 58, 2], [-7, 67, 1.5], [-22, 68, 1], [-25, 76, 0.7]],
      [[-11, 67, 1.5], [-14, 78, 1], [-18, 84, 0.6]],
      [[-2, 65, 1], [-7, 74, 0.7]],
      [[6, 68, 2], [15, 73, 1.4], [20, 82, 0.7]],
      [[5, 78, 2], [0, 87, 1.5], [-12, 90, 1], [-19, 96, 0.6]],
      [[-4, 88, 1.4], [-3, 100, 1], [-10, 108, 0.8]],
      [[9, 93, 1.5], [17, 98, 1], [24, 101, 0.8]],
      [[8, 105, 1.5], [1, 112, 1], [-6, 113, 0.6]],
      [[1, 52, 1], [8, 56, 0.8], [11, 55, 0.6]],
    ],
    pads: [
      [20, 82, 10, -2], [-21, 75, 11, 0, 1], [-11, 80, 12, 0, 1],
      [-17, 95, 12, 0, 3], [-4, 97, 13, -1], [18, 101, 12, -1, -2],
      [-10, 108, 10, 0, 2], [6, 112, 13, 0, 1], [12, 119, 12, 1, -1],
    ],
    cones: [[-23, 70], [-20, 71], [22, 96], [-12, 90]],
  },
  forestTree3: {
    height: 147, width: 94, colors: sage, ms: 275,
    stem: [[1, 4, 5], [4, 20, 4], [2, 48, 3.5], [-4, 61, 3.5], [-4, 78, 3], [-12, 91, 2.5], [-10, 111, 2], [-17, 123, 1.5], [-13, 134, 0.8]],
    arms: [
      [[-3, 73, 3], [10, 86, 2.5], [23, 89, 1.5], [31, 102, 0.8]],
      [[15, 87, 2], [15, 97, 1.5], [8, 108, 0.8]],
      [[26, 94, 1], [36, 96, 0.6]],
      [[-5, 77, 2], [-21, 82, 1.5], [-31, 91, 0.6]],
      [[-11, 92, 2], [-19, 98, 1], [-27, 99, 0.6]],
      [[-10, 106, 2], [0, 113, 1.6], [14, 114, 1], [22, 121, 0.7]],
      [[-13, 118, 1.8], [-24, 121, 1], [-34, 119, 0.7]],
      [[-2, 59, 1.5], [8, 65, 1], [14, 64, 0.6]],
      [[3, 42, 1.3], [-5, 49, 0.6]],
    ],
    pads: [
      [-28, 91, 12, -1, 1], [-20, 101, 15, -1, 2], [30, 100, 13, -1, -2],
      [13, 106, 15, 0, -2], [4, 109, 9, -1], [-28, 119, 13, 0, 1],
      [18, 121, 12, -1, -3], [2, 126, 17, 0, -2], [-12, 134, 18, 1, -2],
    ],
    cones: [[-32, 86], [29, 96], [32, 95], [8, 101], [-23, 114]],
  },
};

const young = {
  pineSmall: {
    height: 102, width: 66, colors: teal, ms: 225,
    stem: [[0, 3, 3], [-1, 26, 2.5], [1, 40, 2], [-5, 56, 2], [-2, 71, 1.5], [2, 91, 0.8]],
    arms: [
      [[1, 36, 2], [11, 43, 1.4], [21, 49, 0.8]],
      [[-3, 49, 2], [-13, 52, 1], [-20, 59, 0.8]],
      [[-4, 60, 1.5], [10, 66, 1], [18, 71, 0.8]],
      [[-2, 71, 1.5], [-10, 74, 1], [-14, 81, 0.7]],
      [[-1, 26, 1], [-7, 32, 0.6]],
    ],
    pads: [
      [18, 48, 11, -2, -2], [6, 51, 9, -1], [-17, 58, 12, 0, 2],
      [-6, 64, 11, -1], [15, 70, 12, -1, -1], [3, 76, 11, 0],
      [-11, 80, 11, 0, 2], [2, 91, 10, 1, -2],
    ],
    cones: [[18, 44], [-20, 54]],
  },
  pineSmall2: {
    height: 93, width: 74, colors: sage, ms: 255,
    stem: [[-1, 2, 3.5], [-5, 17, 3], [-4, 33, 2.5], [5, 48, 2], [8, 64, 2], [15, 81, 0.7]],
    arms: [
      [[-3, 32, 2], [-15, 40, 1.5], [-17, 53, 0.7]],
      [[-14, 39, 1], [-24, 43, 0.7]],
      [[3, 46, 1.5], [15, 51, 1], [23, 58, 0.8]],
      [[7, 58, 1.6], [-6, 63, 1], [-14, 71, 0.6]],
      [[12, 73, 1.6], [3, 78, 0.7]],
    ],
    pads: [
      [-23, 45, 10, -1, 2], [-13, 53, 12, 0], [20, 57, 12, -2, -2], [9, 63, 10, -1],
      [-10, 69, 13, 0, 1], [1, 76, 10, 0, 2], [14, 81, 13, 1, -2],
    ],
    cones: [[-23, 40], [22, 52], [25, 51]],
  },
  pineSmall3: {
    height: 111, width: 58, colors: jade, ms: 210,
    stem: [[0, 3, 3], [1, 41, 2.5], [-2, 55, 2], [1, 75, 1.5], [-4, 101, 0.8]],
    arms: [
      [[1, 32, 1.5], [-9, 40, 1], [-15, 43, 0.6]],
      [[-1, 47, 1.5], [12, 54, 1], [14, 59, 0.6]],
      [[-2, 57, 1.3], [-12, 67, 0.8]],
      [[0, 69, 1.3], [13, 76, 0.8]],
      [[0, 80, 1.3], [-12, 85, 0.8]],
    ],
    pads: [
      [-13, 44, 10, -1], [11, 56, 12, -2, -2], [1, 58, 9, -1], [-12, 66, 12, 0, 2],
      [-2, 72, 10, -1], [12, 76, 11, -1], [-9, 85, 11, 0], [4, 90, 11, -1, -2], [-4, 100, 9, 1],
    ],
    cones: [[-14, 39], [12, 51]],
  },
};

// A split top, a long lightning scar and a weathered fork, each with a few
// strips of hanging lichen. The last point on the stem is the broken end.
const snags = {
  snag: {
    width: 74, height: 129, ms: 310,
    stem: [[0, 6, 6], [-2, 19, 5], [2, 42, 4.5], [0, 66, 4], [4, 79, 4], [2, 96, 3], [-3, 110, 2], [-2, 119, 1.5]],
    arms: [
      [[1, 52, 3], [-9, 63, 2], [-21, 65, 1.5], [-27, 72, 1], [-28, 79, 0.6]],
      [[-20, 65, 1], [-26, 64, 0.8], [-31, 67, 0.6]], [[-10, 63, 1.4], [-14, 72, 0.6]],
      [[4, 79, 3], [15, 86, 2], [21, 98, 1.5], [28, 105, 0.7], [30, 113, 0.6]],
      [[20, 97, 1.5], [19, 107, 1], [14, 112, 0.6]], [[16, 88, 1.5], [27, 90, 0.8], [32, 96, 0.6]],
      [[2, 93, 2], [-11, 99, 1.5], [-20, 112, 0.7]], [[-13, 102, 1], [-21, 102, 0.7], [-25, 106, 0.6]],
      [[2, 36, 2], [11, 43, 0.8]], [[-18, 102, 1], [-21, 107, 0.6]], [[27, 105, 1], [33, 106, 0.6]],
      [[-27, 72, 1], [-32, 74, 0.6]], [[-3, 110, 1], [3, 115, 0.7], [6, 124, 0.6]],
    ],
    cords: [[-23, 66, 12], [-18, 65, 7], [26, 91, 13], [-19, 102, 6]],
    shelves: [[-3, 32], [-4, 28], [6, 76]],
  },
  snag2: {
    width: 70, height: 101, ms: 335,
    stem: [[0, 4, 7], [4, 19, 6], [2, 35, 6], [6, 50, 5], [4, 62, 5], [7, 73, 4.5]],
    arms: [
      [[5, 45, 3.5], [-8, 58, 2.5], [-16, 73, 2], [-16, 87, 1], [-10, 94, 0.7]],
      [[-16, 77, 1.5], [-24, 80, 1], [-29, 88, 0.6]], [[-13, 68, 1.5], [-21, 65, 0.7]],
      [[4, 29, 3], [12, 38, 2], [24, 42, 1.5], [31, 51, 0.6]],
      [[22, 41, 1.5], [22, 52, 1], [18, 58, 0.6]], [[4, 55, 2], [14, 61, 0.8]], [[-16, 87, 1], [-20, 91, 0.6]], [[27, 46, 1], [31, 45, 0.7]],
    ],
    cords: [[-24, 80, 11], [-20, 79, 7], [19, 41, 13]],
    shelves: [[-2, 33], [-4, 30], [-2, 25], [10, 51]],
  },
  snag3: {
    width: 86, height: 120, ms: 290,
    stem: [[1, 5, 6], [-3, 23, 5], [-12, 40, 4], [-14, 57, 4], [-9, 71, 3], [-16, 88, 2], [-23, 96, 1.5]],
    arms: [
      [[-11, 63, 2], [-23, 66, 1.6], [-34, 77, 1], [-37, 86, 0.7]],
      [[-31, 74, 1], [-39, 74, 0.8]], [[-21, 65, 1.5], [-23, 74, 0.8]],
      [[-14, 55, 3.5], [2, 66, 3], [18, 69, 2.5], [29, 77, 1.5], [34, 93, 0.7]],
      [[31, 85, 1], [27, 90, 0.6]], [[-34, 77, 1], [-32, 84, 0.6]],
      [[28, 76, 1.5], [35, 77, 0.8], [39, 81, 0.6]], [[18, 69, 1.5], [16, 78, 1], [21, 84, 0.6]],
      [[-12, 79, 2], [-5, 91, 1.5], [-6, 104, 1], [0, 114, 0.7]],
      [[-6, 101, 1], [-14, 110, 0.8]], [[-6, 30, 2], [6, 38, 1], [10, 45, 0.6]],
    ],
    cords: [[7, 68, 12], [12, 69, 17], [26, 75, 9], [-29, 72, 12]],
    shelves: [[-15, 41], [-18, 45], [-10, 55]],
  },
};

const dry = ['#201d21', '#352b2e', '#483a39', '#614d46', '#7c6757', '#97846a', '#c1a580', '#e4c899'];

function timber({ stem, arms, height, width, shelves }) {
  const x = width / 2, y = height;
  const img = new Img(width, height + 9);
  const colors = shelves ? dry : bark;
  const path = (points) => points.map(([u, v, r]) => [x + u, y - v, r]);
  for (const arm of arms) limb(img, path(arm), -0.15, colors);
  limb(img, path(stem), 0, colors);

  const [base, z, r] = stem[0];
  for (const [dir, length, depth] of [[1, 2.2, 1], [-1, 2.5, 0], [-1, 0.9, -3], [1, 0.4, -4]]) {
    limb(img, path([[base, z, r * 0.8], [base + dir * r * length / 2, 1, r * 0.56], [dir * Math.round(r * length), depth, 0.65]]), 0.2, colors);
  }
  // Strips of sun break up at the branch collars.
  for (let i = 1; i < stem.length; i++) {
    const [a, b, radius] = stem[i - 1], [u, v, tip] = stem[i];
    for (let j = b; j < v; j++) {
      const t = (j - b) / (v - b);
      const left = x + a + (u - a) * t - (radius + (tip - radius) * t) * 0.55;
      if (hash(i, Math.floor(j / 4), x) > 0.25) img.set(left, y - j, colors[j < v - 3 ? 5 : 3]);
      if (radius >= 3 && hash(i, Math.floor(j / 5), y) < 0.6) img.set(left + 2, y - j, colors[2]);
    }
  }
  if (shelves) {
    const [u, v, thick] = stem.at(-1);
    for (let i = -Math.floor(thick); i < thick; i++) {
      const len = Math.floor(hash(i, x, y) * 7) + 1;
      img.rect(x + u + i, y - v - len, 1, len + 3, colors[i % 2 ? 5 : 3]);
      img.set(x + u + i, y - v - len, dry[7]);
    }
    for (const [a, b] of shelves) {
      img.ellipse(x + a, y - b, 3, 2, bark[2]);
      img.rect(x + a - 2, y - b - 1, 5, 2, bark[5]);
      img.rect(x + a - 2, y - b, 4, 1, dry[7]);
    }
    // Short cracks where the bark has opened around the holes.
    for (let i = 1; i < stem.length; i++) {
      const [a, b, r] = stem[i - 1], [u, v] = stem[i];
      if (r < 3) continue;
      for (let k = 0; k < v - b - 3; k++) {
        const cx = x + a + (u - a) * k / (v - b) + Math.sin(k / 3) * 0.9;
        img.set(cx, y - b - k, dry[1]);
        if (k % 6) img.set(cx - 1, y - b - k, dry[5]);
      }
    }
    for (const k of [-1, 3, 8]) {
      const a = stem[2][0], b = stem[2][1] + k;
      img.ellipse(x + a, y - b + 1, 1.6, 2, dry[5]);
      img.ellipse(x + a, y - b, 1.6, 2, dry[0]);
    }
    moss(img, x - 8, y - 2, 9);
  }
  return img;
}

function needles([cx, z, r, sun, tilt = 0], seed, colors) {
  const pad = new Img(r * 2 + 4, 25);
  const count = Math.ceil((2 * r - 12) / 5) + 1;
  for (let tier = 0; tier < 2; tier++) {
    const n = count - tier;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : 2 * i / (n - 1) - 1;
      const pattern = hash(seed, i, tier) < 0.5 ? brush : fan;
      const facing = hash(i, tier, seed) < 0.5 ? -1 : 1;
      const x = r + 2 + t * (r - 6 - tier * 2);
      const y = 8 - tier * 5 + t * tilt + t * t * 2 + hash(seed, tier, i) * 2;
      const light = Math.round(sun - t * 0.95 + (tier ? 1 : -1) + hash(i, seed, tier) - 0.5);
      pattern.forEach((row, j) => {
        for (let k = 0; k < row.length; k++) {
          if (row[k] !== '.') pad.set(x + (k - (row.length - 1) / 2) * facing, y + j, colors[clamp(+row[k] + light, 1, 9)]);
        }
      });
    }
  }
  return { pad, x: cx - r - 2, z: z + 12 };
}

function pineSpec(design) {
  const { width: w, height: y, colors, ms, pads, cones, cords } = design;
  const x = w / 2, h = y + 9;
  const wood = timber(design);
  const sprays = pads?.map((p, i) => needles(p, i + y, colors));
  const frames = 12;
  function draw(f) {
    const tree = wood.clone();
    const phase = 2 * Math.PI * f / frames;
    const wind = (a, b) => Math.round(1.8 * (b / y) ** 2 * Math.sin(phase - a / 45 + b / 23));
    for (const { pad, x: a, z } of sprays ?? []) tree.blit(pad, x + a + wind(a, z), y - z);
    for (const [a, b] of cones ?? []) {
      const cx = x + a + wind(a, b);
      tree.ellipse(cx, y - b + 1, 2, 3, bark[2]);
      tree.rect(cx - 1, y - b, 2, 2, bark[5]);
      tree.set(cx - 1, y - b, bark[7]);
      tree.set(cx, y - b + 2, bark[5]);
      tree.set(cx + 1, y - b, bark[4]);
      tree.set(cx - 1, y - b + 3, bark[3]);
    }
    for (const [a, b, len] of cords ?? []) {
      for (let j = 0; j < len; j++) {
        const u = x + a + Math.round(Math.sin(phase + a / 10) * 1.7 * (j / len) ** 2);
        tree.set(u, y - b + j, leaf[3]);
        if (j % 3 !== 2) tree.set(u - 1, y - b + j, leaf[j < len / 2 ? 6 : 4]);
      }
      moss(tree, x + a - 2, y - b, 5);
    }
    const radius = y > 115 ? 16 : 13;
    return softShadow(new Img(w, h), x + 3, y, radius, 5).blit(tree.outline(leaf[0]), 0, 0);
  }
  return { w, h, pivot: [x, y], clips: { idle: { frames, ms, loop: true, draw } } };
}

export const pines = Object.fromEntries(Object.entries({ ...mature, ...young, ...snags }).map(([name, design]) => [name, pineSpec(design)]));
