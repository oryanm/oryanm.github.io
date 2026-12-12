import { Img, clamp, noise, selout, softShadow } from './draw.mjs';
import { ivy, limb, moss } from './branches.mjs';

const w = 66, h = 110;
const pivot = [33, 96];
const marble = ['#282733', '#3a3b49', '#515564', '#696c79', '#87878a', '#a69f94', '#c3b8a6', '#dfd1b7', '#f6e7c9', '#fff7df'];
const bronze = ['#3d2626', '#68412e', '#945a2e', '#ba803c', '#e2aa51', '#ffd778', '#fff3b4'];
const stone = (level) => marble[clamp(Math.round(level), 0, 9)];

// The edge of each moulding follows the same half-ellipse as the top of
// the drum. The flutes crowd together as they turn away from the viewer.
function plinth(img, seed) {
  const profile = [15, 15, 15, 14, 12, 11, 11, 11, 11, 11, 11, 11, 11, 12, 13, 15, 15, 15, 15];
  const trim = [-3, -1, 0, 2, -1, 0, 0, 0, 0, 0, 0, -1, -2, -1, 1, -2, -1, 0, 2];
  for (let j = 0; j < profile.length; j++) {
    const r = profile[j];
    for (let i = -r; i < r; i++) {
      const u = (i + 0.5) / r;
      const x = 33 + i, y = 96 - j + Math.floor(r * Math.sqrt(1 - u * u) / 2);
      const a = Math.asin(u);
      const flute = Math.cos(a * 19) + 0.5 * Math.sin(a * 19);
      const fill = j > 0 && r < profile[j - 1] ? 4 : 1;
      for (let d = 0; d < fill; d++) {
        if (d && img.alpha(x, y + d)) break;
        const fleck = noise(x / 2, (y + d) / 2, seed);
        const shade = 5.6 - 2.6 * u - u * u + trim[j] + (fleck - 0.5) * 1.5;
        img.set(x, y + d, stone(shade + (j > 4 && j < 12 ? flute * 1.45 : 0)));
      }
    }
  }
  img.ellipse(33, 77.5, 15, 7.5, (x, y) => stone(7 - (x - 33) / 10 + noise(x, y, seed)));
  img.ellipse(34, 75.5, 11, 3.5, (x) => stone(x < 28 ? 4 : 2));
}

// Carve the profile, curls and small ornaments a pixel at a time.
function detail(img, x, y, rows, colors = marble) {
  for (const [j, row] of rows.entries())
    for (let i = 0; i < row.length; i++)
      if (row[i] !== '.') img.set(x + i, y + j, colors[Number(row[i])]);
}

const left = [
  '....788876....',
  '..798796765...',
  '.897697566545.',
  '.7689864776434',
  '66997587546323',
  '5899876554532.',
  '.864454563432.',
  '.95167653243..',
  '89698865732...',
  '6879875642....',
  '.66586543.....',
  '.7867543......',
  '..7764........',
];
const right = [
  '.....788876...',
  '...798796765..',
  '.789759767655.',
  '8978698798765.',
  '6789568798764.',
  '.567784787654.',
  '..5679567444..',
  '..6587677156..',
  '...6746877675.',
  '....467876544.',
  '.....5786564..',
  '......576654..',
  '.......5754...',
];

function arm(img, path, light = 0) {
  const shade = path.map(([x, y, r]) => [x, y + 1, r + 0.3]);
  limb(img, shade, 0, [1, 2, 2, 2, 2, 3, 4].map(stone));
  limb(img, path, light, [2, 4, 5, 6, 7, 8, 9].map(stone));
}

// A change of stance bends the pleats around the forward knee. The
// heavier mantle crosses them at the hip and falls behind the ankle.
function drapery(img, stance) {
  if (stance === 'victory') img.ellipse(42, 74, 5, 3, marble[3]);
  const turn = stance === 'owl' ? -1 : 1;
  const sweep = { lyre: 1, owl: -3, victory: 9 }[stance];
  const leg = stance === 'owl' ? 36 : 27;
  detail(img, leg - 4, 67, stance === 'owl' ? [
    '4766.....',
    '57664....',
    '57664....',
    '58664....',
    '677654...',
    '565674...',
    '5677764..',
    '45756864.',
    '235765654',
    '..233332.',
  ] : [
    '....6554.',
    '....6554.',
    '....5554.',
    '....6643.',
    '...77643.',
    '...87643.',
    '..765464.',
    '.8759853.',
    '79856542.',
    '7565321..',
    '34321....',
  ]);
  detail(img, stance === 'owl' ? 26 : 35, 73, ['.6443', '.6544', '57654', '34322']);
  for (let y = 40; y <= 76; y++) {
    const t = (y - 40) / 36;
    const fold = Math.sin(t * Math.PI);
    const width = 6 + 3.9 * t + 1.1 * fold + (stance === 'victory' ? 2 * t : 0);
    const mid = 33 + turn * (1.8 * Math.sin(t * 6)) + sweep * t ** 2 / 2;
    for (let x = 18; x < 53; x++) {
      const u = turn * (x - mid) / width;
      const hem = 74 - 1.5 * Math.abs(u) + 1.3 * Math.sin(13 * u) - (stance === 'victory' ? 6 : 3) * Math.max(0, 1 - Math.abs(leg - x) / 5);
      if (u < -1 || u > 1 || y > hem) continue;
      const phase = u * 14 - 1.7 * fold * Math.cos(3 * u) + turn;
      const pleat = Math.cos(phase) + 0.38 * Math.sin(2 * phase);
      const level = 6.35 - 1.7 * turn * u - 1.7 * u * u + pleat * 1.9 - (y > hem - 1 ? 2.2 : 0);
      img.set(x, y, stone(level));
    }
  }
  if (stance === 'victory') {
    img.poly([[36, 40], [44, 45], [47, 56], [54, 63], [51, 64], [49, 68], [45, 70], [38, 60]], (x, y) =>
      stone(4.6 + 1.9 * Math.sin((x - 0.019 * (y - 36) ** 2) * 1.25) - (y > 64 ? 1 : 0)));
  }
  img.poly([[26, 27], [32, 24], [40, 26], [42, 31], [39, 41], [42, 47], [33, 54], [24, 58], [26, 43], [23, 34]], (x, y) => {
    const u = x - 32;
    const folds = y + turn * 0.44 * u + 0.025 * u * u;
    return stone(6.4 - u / 4 + 1.6 * Math.cos(folds * 1.47));
  });
  img.poly([[24, 34], [26, 27], [31, 25], [39, 26], [34, 32], [28, 35]], marble[6]);
  img.line(25, 34, 32, 32, marble[9]);
  img.line(32, 32, 37, 27, marble[8]);
  if (stance === 'owl') {
    img.line(25, 39, 39, 43, marble[3]);
    img.line(26, 38, 38, 41, marble[8]);
    img.poly([[24, 45], [32, 52], [43, 54], [43, 65], [35, 61], [25, 51]], (x, y) =>
      stone(6 - (x - 34) / 4 + 2 * Math.cos((y + 0.025 * (x - 45) ** 2) * 1.6)));
    return;
  }
  img.line(25, 43, 39, 39, marble[3]);
  img.line(25, 42, 38, 38, marble[7]);
  img.line(25, 54, 40, 44, marble[7]);
  img.line(25, 55, 40, 45, marble[4]);
  img.line(25, 56, 34, 51, marble[8]);
}

function head(img, stance) {
  const facingRight = stance === 'owl';
  const x = stance === 'victory' ? 23 : 26;
  img.poly([[x + 3, 22], [x + 9, 21], [35, 26], [37, 27], [31, 30], [28, 27], [x + 5, 26]], (u, v) =>
    stone(6.5 - (u - 31) / 2 - (v < 25 ? 3 : 0)));
  if (stance === 'lyre') detail(img, 35, 12, [
    '.78765', '9687554', '5876433', '6554332', '5655442', '436643', '32653', '245643', '345533', '24532', '.3443', '.423', '..32',
  ]);
  detail(img, x, 12, facingRight ? right : left);
  if (facingRight) {
    detail(img, 24, 10, ['..78875', '79876986', '86543245', '57674562', '..4532']);
    detail(img, 28, 12, ['...34', '..54', '.54', '45', '4'], bronze);
  } else {
    detail(img, x + 3, 12, ['.56', '..55', '...44', '....43', '.....44', '.......3'], bronze);
  }
}

function lyre(img) {
  arm(img, [[26, 29, 3], [19, 40, 2.5], [9, 34, 2.1]]);
  drapery(img, 'lyre');
  head(img, 'lyre');
  const instrument = new Img(w, h);
  for (let x = 16; x <= 23; x += 3) {
    instrument.line(x, 26, x + 1, 39, bronze[1]);
    instrument.line(x - 1, 26, x, 39, bronze[6]);
  }
  for (const side of [-1, 1]) {
    limb(instrument, [[20, 42, 3.3], [20 + side * 6, 39, 2.5], [20 + side * 7, 35, 2], [19 + side * 6, 29, 1.5], [19 + side * 8, 24, 1.6]], 0.45, bronze);
  }
  instrument.line(12, 26, 26, 26, bronze[1]).line(12, 25, 26, 25, bronze[5]);
  instrument.ellipse(20, 40, 5.5, 2.7, bronze[2]).line(16, 39, 23, 39, bronze[6]);
  img.blit(instrument, -4, 2);
  arm(img, [[39, 29, 3.5], [40, 39, 3.1], [37, 42, 2.4], [28, 37, 2.2], [22, 36, 2.3]]);
  detail(img, 18, 33, ['.86', '887555', '698876', '..57654']);
  detail(img, 6, 33, ['.9876', '88764', '79753', '5654']);
}

function owl(img) {
  arm(img, [[39, 29, 3.4], [44, 39, 2.9], [53, 33, 2.1]]);
  drapery(img, 'owl');
  head(img, 'owl');
  arm(img, [[26, 30, 3.5], [23, 42, 3], [28, 49, 2.3], [32, 50, 2]]);
  detail(img, 29, 47, ['.9776', '887644', '678765', '..7644', '..432']);
  detail(img, 50, 29, ['.75...76', '..879875', '..988754', '..67543', '..44']);
  detail(img, 47, 15, [
    '8..........6',
    '897.8765.675',
    '798987687654',
    '589987788864',
    '674459754453',
    '481279872142',
    '.7319669135.',
    '.5886475742.',
    '..69735743..',
    '.8768876543.',
    '.8757676533.',
    '.7678767432.',
    '..65756432..',
    '..54676432..',
    '...365553...',
    '...67.56....',
  ]);
}

function victory(img) {
  // Stack the long flight feathers from bottom to top, with a second
  // row of short coverts at the shoulder.
  const tips = [[53, 35], [58, 31], [60, 26], [61, 21], [62, 16], [61, 10], [59, 4]];
  for (const [i, [x, y]] of tips.entries()) {
    const v = 35 - i * 2;
    const path = [[37, v, 3], [47, v - 1, 3.8], [x - 4, y + 4, 2.6], [x, y, 0.5]];
    limb(img, path, 0.7, [2, 3, 4, 5, 6, 7, 8].map(stone));
    img.line(47, v - 2, x - 4, y + 3, marble[7]).line(x - 4, y + 3, x, y, marble[8]);
  }
  for (let i = 0; i < 6; i++) {
    const y = 33 - 2 * i;
    limb(img, [[36, y, 3], [42, y - 1, 3], [49, y - 2 - i, 0.5]], 0, [2, 3, 4, 5, 6, 7, 8].map(stone));
    img.line(42, y - 2, 47, y - 2 - i, marble[8]);
  }
  arm(img, [[26, 29, 3.2], [18, 31, 2.8], [12, 21, 2.2]]);
  for (const dir of [-1, 1]) {
    const laurel = ['#253133', '#42513a', '#728443', '#a8af54', '#ebcb68', '#ffe693'];
    for (let i = 0; i < 6; i++) {
      const a = 0.43 + i * 0.47;
      const x = 12 + dir * 6 * Math.sin(a), y = 15 + 6 * Math.cos(a);
      const u = dir * Math.cos(a), v = -Math.sin(a);
      for (const side of [-1, 1]) {
        const dx = 3 * u + 2 * v * side, dy = 3 * v - 2 * u * side;
        img.line(x, y + 1, x + dx, y + dy + 1, laurel[0]);
        img.line(x, y, x + dx, y + dy, laurel[side < 0 ? 4 : 2]);
        img.line(x, y - 1, x + dx / 2, y + dy / 2 - 1, laurel[side < 0 ? 5 : 3]);
      }
    }
  }
  detail(img, 10, 20, ['.8665', '79763', '57654', '.6543']);
  drapery(img, 'victory');
  head(img, 'victory');
  arm(img, [[37, 29, 3.1], [44, 40, 2.8], [52, 43, 2.2], [55, 42, 1.7]]);
  detail(img, 53, 40, ['...7', '..8987', '687643', '654']);
}

function sculpture(draw, seed, vine) {
  const base = new Img(w, h);
  plinth(base, seed);
  draw(base);
  moss(base, vine - 3, 80, 7);
  moss(base, 63 - vine, 99, 5);
  const frame = (i) => {
    const img = base.clone();
    ivy(img, vine, 80, 12, i ? 1 : 0);
    ivy(img, vine + 3, 81, 6, 0);
    const out = softShadow(new Img(w, h), 37, 97, 22, 9);
    return out.blit(selout(img, { k: 0.30 }), 0, 0);
  };
  return { w, h, pivot, clips: { idle: { frames: 2, ms: 1200, loop: true, draw: frame } } };
}

export const statueLyre = sculpture(lyre, 31, 44);
export const statueOwl = sculpture(owl, 15, 21);
export const statue = sculpture(victory, 25, 23);
