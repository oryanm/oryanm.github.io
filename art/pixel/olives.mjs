import { Img, P, clamp, fx, hash, softShadow } from './draw.mjs';
import { bark, leaf, limb, moss, ridge } from './branches.mjs';

// Long paired leaves flash silver where the wind turns them over.
const silver = [
  '#0e1a22', '#11262d', '#203d38', '#344e41', '#486850', '#627f58',
  '#7f9869', '#9eb578', '#c0cd94', '#e2e2af',
];
const spray = [
  '.....8....',
  '7...76..87',
  '.76.65.76.',
  '63564554.6',
  '.55443554.',
  '76434343..',
  '.43223234.',
  '32.212..22',
  '1...1.....',
];

function leaves(img, x, y, light, dir) {
  spray.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '.') img.set(x + (i - 5) * dir, y + j - 4, silver[clamp(+row[i] + light, 1, 9)]);
    }
  });
}

function olive(f, n) {
  const img = new Img(96, 88);
  const phase = f * 2 * Math.PI / n;
  for (const path of [
    [[46, 71, 6], [53, 59, 5], [66, 52, 3], [73, 39, 1]],
    [[65, 52, 2], [62, 42, 1], [57, 38, 0.7]],
    [[39, 55, 3], [25, 53, 2], [15, 43, 1]],
    [[25, 52, 2], [27, 41, 1]],
    [[46, 51, 3], [57, 38, 2], [53, 19, 1]],
    [[47, 75, 6], [41, 62, 5], [44, 49, 4], [34, 37, 3], [36, 25, 1]],
    [[44, 70, 4], [39, 76, 3], [28, 79, 0.7]],
    [[49, 72, 4], [52, 78, 3], [64, 79, 0.7]],
    [[47, 75, 4], [43, 82, 1]],
  ]) limb(img, path);
  ridge(img, [[32, 77], [41, 73], [43, 68], [40, 61], [42, 52], [39, 44], [35, 39]], 6);
  ridge(img, [[46, 79], [50, 74], [52, 62], [58, 56], [65, 53]], 4);
  moss(img, 49, 76, 7);
  const pads = [[18, 43, 0], [29, 40, -1], [52, 33, -1], [76, 38, 0], [64, 28, -1], [35, 25, 1], [50, 16, 1], [48, 28, 0]];
  for (const [x, y, sun] of pads) {
    const dx = Math.round(1.5 * Math.sin(phase - x / 27 + y / 17));
    for (let i = 0; i < 14; i++) {
      const a = hash(x, y, i) * Math.PI * 2, r = Math.sqrt(hash(i, x, y));
      const u = Math.cos(a) * r, v = Math.sin(a) * r;
      leaves(img, x + dx + u * 12, y + v * 8, sun - Math.round(u + v * 1.8), i % 2 ? 1 : -1);
    }
    for (const k of [-4, 1, 4]) {
      const u = x + dx + k, v = y + 4 + k % 3;
      img.ellipse(u, v, 1.5, 2, '#251f34');
      img.set(u - 1, v - 1, '#8d7183');
    }
  }
  return softShadow(new Img(96, 88), 51, 77, 25, 6).blit(img.outline(leaf[0]), 0, 0);
}

// The tie stays put. Only the stem above it lengthens as the sapling reaches
// for the tree house. Beside the pond the drooping leaves spring back up.
export function sapling(f, n, mode) {
  const img = new Img(56, 84);
  const drinking = mode === 'drink';
  const grow = mode === 'stretch' ? [0, 5, 10, 12, 8, 3][f] : 0;
  const droop = drinking ? [3, 5, 3, -1, -3, 0][f] : 0;
  const phase = f * 2 * Math.PI / n;
  const sway = Math.round(Math.sin(phase) * 2);
  img.ellipse(27, 74, 12, 3.6, (x, y) => bark[hash(x, y, 3) > 0.65 ? 3 : 2]);
  img.rect(34, 48, 3, 26, bark[2]);
  img.rect(34, 49, 1, 24, bark[6]);
  img.rect(34, 48, 3, 1, bark[7]);
  const tips = [
    [14, 43, 0], [40, 36, -1], [18, 30, 0], [31, 21, 1],
  ].map(([x, y, light]) => [x + sway, y + droop - grow, light]);
  const shoot = (i) => [tips[i][0], tips[i][1], 0.8];
  const joint = [27, 47 - grow, 1.7];
  for (const arm of [
    [[27, 73, 2.7], [29, 63, 2], [27, 55, 2], joint, [24 + sway, 33 - grow, 1.5], shoot(3)],
    [[27, 53 - grow, 1.6], [18, 50 - grow, 1], shoot(0)],
    [joint, [36 + sway, 43 - grow, 1.2], shoot(1)],
    [[25 + sway, 36 - grow, 1.4], shoot(2)],
    [[27, 70, 2], [22, 74, 1], [18, 74, 0.6]],
    [[28, 70, 2], [31, 75, 1], [34, 76, 0.6]],
  ]) limb(img, arm);
  for (const [x, y, light] of tips) {
    for (const [dx, dy, l] of [[4, 1, -2], [0, 3, -1], [-1, -2, 1], [-4, 0, 0]]) {
      leaves(img, x + dx, y + dy, light + l + (drinking && f > 2 ? 1 : 0), dx < 0 ? 1 : -1);
    }
  }
  // Madder cloth around the stake, with a pair of loose ends.
  img.rect(25, 56, 12, 4, '#772635');
  img.rect(26, 56, 10, 2, '#d54b31');
  img.rect(26, 56, 4, 1, '#ff9853');
  img.rect(29, 55, 3, 4, '#f66d3c');
  for (let i = 0; i < 9; i++) {
    const y = 58 + Math.round(i * 0.45 + Math.sin(phase + i / 2) * i / 6);
    img.rect(28 - i, y, 1, 3, '#9f3230');
    img.set(28 - i, y, '#f66d3c');
  }
  for (const [x, y] of [[18, 72], [37, 75], [24, 76]]) {
    img.line(x, y, x - 2, y - 2, leaf[6]);
    img.line(x, y, x + 2, y - 3, leaf[8]);
  }
  if (drinking && f > 0 && f < n - 1) {
    for (let i = 0; i < 7; i++) {
      const t = (i / 7 + f / n) % 1;
      const x = 7 + i * 7, y = 58 - 36 * t;
      img.rect(x, y, 2, 3, fx(P.water[5]));
      img.set(x, y - 1, fx(P.foam));
    }
  }
  return softShadow(new Img(56, 84), 30, 74, 16, 5).blit(img.outline(leaf[0]), 0, 0);
}

export const oliveTree = {
  w: 96, h: 88, pivot: [47, 77],
  clips: { idle: { frames: 12, ms: 225, loop: true, draw: (i) => olive(i, 12) } },
};
