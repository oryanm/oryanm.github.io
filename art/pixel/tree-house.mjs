import { Img, fx, hash, softShadow } from './draw.mjs';
import { bark, foliage, hollow, ivy, leaf, limb, moss, ridge } from './branches.mjs';

const w = 280, h = 248;
const pivot = [140, 218];
const canopy = [
  '#0e1a22', '#11262d', '#143331', '#1b4937', '#2b603d', '#427744',
  '#629449', '#8aad4c', '#acc759', '#d9da73', '#f7e896',
];

// The platform sits in the fork. A heavy left arm doubles back above the
// roof, and the lower limbs reach out to the sides of the balcony.
function planeTree() {
  const img = new Img(w, h);
  for (const arm of [
    [[138, 185, 15], [166, 146, 12], [197, 130, 8], [218, 131, 5], [243, 117, 3], [249, 99, 1]],
    [[196, 131, 7], [209, 110, 5], [208, 85, 3], [227, 63, 1]],
    [[219, 131, 4], [225, 114, 3], [220, 104, 1]],
    [[162, 131, 10], [184, 103, 8], [183, 78, 6], [169, 54, 3], [176, 37, 1]],
    [[183, 82, 6], [203, 66, 4], [213, 42, 1]],
    [[131, 152, 13], [109, 117, 11], [101, 81, 8], [114, 55, 6], [144, 41, 4], [151, 21, 1]],
    [[106, 73, 6], [87, 55, 4], [88, 30, 2]],
    [[113, 66, 4], [144, 60, 3], [149, 50, 1]],
    [[129, 173, 12], [103, 146, 10], [76, 133, 7], [51, 135, 4], [31, 121, 2], [29, 107, 1]],
    [[62, 134, 5], [59, 113, 4], [42, 89, 1]],
    [[75, 133, 6], [82, 110, 5], [77, 86, 4], [56, 64, 2]],
    [[79, 95, 3], [63, 90, 2], [56, 78, 1]],
  ]) limb(img, arm, -0.65);
  limb(img, [[138, 207, 19], [143, 185, 17], [129, 155, 15], [134, 131, 13], [146, 100, 10], [137, 53, 5], [122, 30, 1]]);
  for (const root of [
    [[127, 191, 9], [116, 205, 8], [89, 212, 4], [74, 221, 0.7]],
    [[151, 189, 9], [158, 202, 8], [171, 210, 6], [191, 212, 3], [205, 217, 0.8]],
    [[134, 191, 11], [128, 210, 10], [112, 220, 6], [91, 224, 3], [83, 229, 0.7]],
    [[144, 197, 12], [153, 216, 10], [167, 224, 5], [179, 233, 0.8]],
    [[143, 202, 9], [134, 221, 7], [119, 230, 3], [114, 237, 0.8]],
    [[138, 214, 6], [145, 227, 4], [142, 235, 0.7]],
  ]) limb(img, root, 0.25);
  for (const path of [
    [[78, 218], [91, 210], [110, 206], [121, 198], [125, 189]],
    [[88, 225], [110, 218], [124, 208], [132, 191], [131, 177], [119, 157], [104, 148]],
    [[112, 222], [124, 217], [136, 205], [138, 198]],
    [[117, 232], [128, 225], [135, 218], [144, 193], [145, 183], [141, 169]],
    [[144, 225], [141, 216], [147, 203], [151, 181], [160, 163], [175, 147]],
    [[148, 207], [154, 217], [164, 224], [171, 226]],
    [[153, 196], [163, 207], [173, 210], [190, 211]],
    [[188, 136], [200, 129], [215, 129], [232, 124]],
    [[205, 126], [212, 112], [210, 100]],
    [[107, 145], [80, 133], [69, 132], [54, 134], [42, 128]],
    [[79, 129], [84, 111], [81, 94]],
  ]) ridge(img, path, path[0][0] < 145 ? 5 : 4);
  hollow(img, 138, 178, 5);
  for (const m of [[53, 131, 13], [193, 128, 11], [89, 210, 15], [166, 208, 12], [113, 215, 8]]) moss(img, ...m);
  for (const [x, y, r] of [[119, 183, 5], [122, 178, 3], [115, 189, 4], [154, 217, 3]]) {
    img.ellipse(x, y + 1, r, 2, bark[1]);
    img.ellipse(x, y, r, 1.8, '#ffc478');
    img.rect(x - r + 1, y - 1, r * 2 - 2, 1, '#c26335');
  }
  return img;
}

const timber = ['#211b24', '#37232a', '#55312b', '#75402c', '#985337', '#bc7242', '#df9550', '#f5bd72'];
const slate = ['#161928', '#242337', '#30304a', '#41405a', '#505373', '#676f89', '#949aae', '#bcc2be'];
const gold = '#ffe69a';

// All boards follow the two 2:1 edges of the deck. Draw the window panes
// before their trim, then project shingle courses down the slope of the roof.
function cabin() {
  const img = new Img(w, h);
  const line = (a, b, c, d, k) => img.line(a, b, c, d, timber[k]);
  for (const [x, dir] of [[98, -1], [180, 1]]) {
    for (let j = 0; j < 6; j++) line(x + j, 132, 137 + dir * 10 + j, 168, [1, 5, 4, 3, 2, 1][j]);
  }
  img.poly([[89, 124], [138, 99], [189, 124], [189, 132], [138, 157], [89, 132]], timber[1]);
  img.poly([[89, 124], [138, 99], [189, 124], [138, 149]], (x, y) => timber[(x + 2 * y) % 9 < 2 ? 2 : 5]);
  for (let j = 0; j < 6; j++) {
    line(89, 124 + j, 138, 149 + j, [7, 3, 4, 4, 3, 2][j]);
    line(138, 149 + j, 189, 124 + j, [5, 2, 3, 3, 2, 1][j]);
  }
  for (const [x, side] of [[105, 1], [137, -1]]) {
    for (let i = 0; i < (side === 1 ? 32 : 36); i++) {
      const y = 140 - Math.ceil((side === 1 ? 32 - i : i) / 2);
      const light = (side === 1 ? 5 : 4) - Math.round(hash(Math.floor(i / 5), x) * 1.3);
      for (let j = 0; j < 33; j++) {
        const shade = j > 26 || j < 4 ? 2 : j > 22 ? 1 : 0;
        img.set(x + i, y - j, timber[i % 5 === 0 ? 2 : Math.max(1, light - shade + (i % 5 === 1 ? 1 : 0))]);
      }
    }
  }
  img.poly([[136, 108], [154, 72], [174, 90], [174, 97], [136, 115]], (_x, y) => timber[y % 4 === 0 ? 2 : 3]);
  for (const [x, y] of [[105, 94], [136, 108], [171, 92]]) {
    img.rect(x - 1, y, 4, 31, timber[1]);
    img.rect(x, y, 2, 30, timber[4]);
    img.rect(x, y + 7, 1, 20, timber[6]);
  }
  for (const [x, y, dir] of [[113, 105, 1], [151, 106, -1]]) {
    for (let i = -2; i < 14; i++) {
      const a = y + dir * Math.floor(i / 2);
      img.rect(x + i, a - 2, 1, 18, timber[1]);
      img.set(x + i, a + 15, timber[6]);
      if (i < 0 || i >= 12 || i === 5 || i === 6) continue;
      img.rect(x + i, a, 1, 13, '#e78a3c');
      img.rect(x + i, a + 2, 1, 10, '#ffbc53');
      img.rect(x + i, a + 4, 1, 7, gold);
      img.set(x + i, a + 6, timber[2]);
    }
  }
  line(139, 110, 172, 94, 2);
  img.ellipse(155, 91, 5, 5, timber[1]);
  img.ellipse(155, 91, 4, 4, timber[6]);
  img.ellipse(155, 91, 3, 3, '#ffbd60');
  line(155, 88, 155, 94, 2);
  line(152, 91, 158, 91, 2);

  // A steep slate roof with a copper ridge and bright edges on the eaves.
  img.poly([[94, 90], [115, 51], [156, 71], [179, 94], [175, 98], [155, 80], [136, 115], [94, 94]], timber[1]);
  img.poly([[94, 91], [115, 51], [157, 72], [136, 112]], (x, y) => {
    const down = (2 * (y - 51) - (x - 115)) / 2.5;
    const row = Math.floor(down / 5);
    const across = Math.floor(x - 115 + down / 2 + (row % 2) * 4);
    const light = 3 + Math.floor(hash(Math.floor(across / 8), row, 12) * 3);
    const seam = down % 5 < 1 || across % 8 === 0;
    return slate[seam ? light - 2 : down % 5 > 4 ? light + 1 : light];
  });
  for (let k = 0; k < 4; k++) {
    line(115, 50 + k, 157, 71 + k, [1, 7, 5, 2][k]);
    line(94, 91 + k, 136, 112 + k, [6, 4, 3, 1][k]);
    line(136 + k, 111, 156 + k, 72, [2, 7, 5, 1][k]);
    line(157 + k, 72, 177 + k, 93, [1, 4, 6, 2][k]);
  }
  for (const [start, end, dir] of [[90, 138, 1], [138, 150, -1], [166, 188, -1]]) {
    const base = (x) => 149 + Math.floor((x - 138) * dir / 2);
    for (let x = start; x <= end; x += 6) {
      img.rect(x - 1, base(x) - 12, 3, 13, timber[1]);
      img.rect(x - 1, base(x) - 11, 1, 11, timber[5]);
      img.set(x, base(x) + 2, timber[7]);
    }
    for (let j = 0; j < 3; j++) line(start, base(start) - 13 + j, end, base(end) - 13 + j, [7, 4, 1][j]);
  }
  // A rope ladder bends out over the roots, between the two rails.
  for (let j = 0; j < 77; j++) {
    const x = 151 + Math.round(Math.sin(j / 29) * 5 + j / 18);
    const y = j + 141;
    for (const dx of [0, 12]) {
      img.rect(x + dx - 1, y, 3, 1, timber[1]);
      img.set(x + dx, y, timber[j % 3 ? 6 : 4]);
    }
    if (j % 7 === 3) {
      img.rect(x, y, 13, 3, timber[1]);
      img.rect(x + 1, y, 11, 1, timber[6]);
      img.rect(x + 1, y + 1, 11, 1, timber[4]);
    }
  }
  // Hanging lantern and a small planter on the sunny rail.
  line(94, 129, 94, 138, 1);
  img.rect(90, 137, 9, 11, timber[1]);
  img.rect(91, 139, 7, 7, '#ee8034');
  img.rect(92, 139, 4, 6, gold);
  img.rect(93, 139, 1, 6, '#fff3cc');
  img.rect(89, 136, 11, 2, slate[2]);
  img.rect(91, 135, 7, 1, slate[5]);
  img.rect(92, 148, 5, 1, timber[5]);
  for (let i = 0; i < 16; i++) {
    const y = 119 + Math.floor(i / 2);
    img.rect(104 + i, y, 1, 5, timber[i % 4 ? 4 : 2]);
    img.rect(104 + i, y - 3, 1, 4, leaf[4 + i % 3]);
    if (i % 3 === 1) img.rect(104 + i, y - 4 - i % 2, 2, 2, i % 2 ? '#f6875b' : '#ffe296');
  }
  ivy(img, 108, 122, 14, 0);
  ivy(img, 112, 124, 8, 0);
  return img.outline('#201b24');
}

const rear = [
  [133, 61, 49, 32, 2], [96, 75, 28, 26, 2], [172, 73, 39, 22, 1],
  [193, 88, 22, 15, 2], [78, 93, 26, 18, 1], [226, 83, 21, 12, 2],
];
const front = [
  [174, 46, 33, 19, 4], [132, 38, 32, 22, 5], [94, 36, 33, 24, 5],
  [203, 58, 28, 18, 4], [67, 58, 31, 19, 4], [160, 42, 23, 15, 4],
  [219, 68, 21, 13, 3], [110, 24, 23, 14, 5], [82, 50, 22, 14, 5],
  [46, 76, 25, 17, 4], [190, 61, 18, 13, 4], [67, 80, 27, 19, 4],
  [89, 67, 14, 10, 3], [42, 95, 21, 13, 4], [248, 97, 22, 15, 3],
  [225, 100, 19, 12, 4], [29, 111, 21, 13, 3], [53, 106, 15, 12, 4],
  [75, 92, 13, 10, 3], [250, 113, 12, 8, 2], [204, 92, 12, 9, 3],
  [65, 39, 13, 10, 5], [97, 43, 17, 10, 5], [146, 21, 15, 10, 5],
  [58, 119, 10, 7, 3], [18, 119, 8, 6, 3], [232, 62, 9, 6, 4], [253, 88, 11, 8, 4],
];

const crown = (pads, seed) => pads.map((p, i) => foliage(p, seed + i, canopy));
const back = crown(rear, 281), near = crown(front, 105);
const tree = planeTree(), hut = cabin();

function draw(f, n, gust) {
  const img = new Img(w, h);
  const phase = f * 2 * Math.PI / n;
  const strength = gust ? 1 + 2 * Math.sin(phase / 2) : 1;
  function paint({ img: pad, x, y }) {
    const dx = Math.sin(phase - x / 54 - y / 36) * (1.7 - y / 110);
    img.blit(pad, x + dx * strength, y);
  }
  back.forEach(paint);
  img.blit(tree, 0, 0);
  for (const [x, y, len] of [[47, 132, 11], [58, 132, 21], [62, 133, 14], [77, 133, 9], [202, 129, 20], [208, 129, 12], [233, 122, 15]]) {
    ivy(img, x, y, len, strength * Math.sin(phase - x / 50));
  }
  img.blit(hut, 0, 0);
  near.forEach(paint);
  if (gust) {
    for (let i = 0; i < 13; i++) {
      const t = (i / 13 + f / n) % 1;
      const x = 26 + hash(i, 1) * 222 + Math.sin(t * 9 + i) * 7;
      const y = 83 + t * 123;
      img.rect(x, y, 2, 1, fx(canopy[7 + i % 3]));
      img.set(x + 1, y + 1, fx(leaf[5]));
    }
  }
  return softShadow(new Img(w, h), 150, 216, 81, 26).blit(img.outline(leaf[0]), 0, 0);
}

export const treeHouse = {
  w, h, pivot, flat: false,
  clips: {
    idle: { frames: 12, ms: 245, loop: true, draw: (i) => draw(i, 12, false) },
    sway: { frames: 8, ms: 110, loop: false, draw: (i) => draw(i, 8, true) },
  },
};
