import { Img, clamp, hash, noise, softShadow } from './draw.mjs';

const bark = ['#201d21', '#36292a', '#49322e', '#5d3d35', '#7e5243', '#a46a50', '#c28563', '#dfa563'];
const leaf = [
  '#0e1a22', '#11262d', '#153535', '#21483c', '#2d5a41', '#406e49',
  '#56814c', '#709656', '#94ae5b', '#b4c36c', '#e5d981',
];
const shade = [
  '#0e1a22', '#11262d', '#1a3737', '#21483c', '#2d5a41', '#3f614d',
  '#557659', '#689171', '#7ea179', '#abc585', '#bdce87',
];
const bronze = [
  '#0e1a22', '#11262d', '#1a3737', '#28443b', '#385547', '#486850',
  '#657f59', '#7e9363', '#94ae5b', '#b5b171', '#e5d981',
];

// A path runs from the base of a limb to its tip, with the radius at each bend.
// Find the nearest point along it so the bark grain follows the bend through the joint.
function limb(img, path, bias) {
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
  for (const { x, y, index } of surface.values()) img.set(x, y, bark[index]);
}

// Lobes overlap from the back of the crown to the front. Light falls across the
// whole lobe and catches the upper left of each smaller spray of leaves.
function foliage([cx, cy, rx, ry, sun], seed, colors) {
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
function ridge(img, points, light = 5) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    img.line(a[0] + 1, a[1] + 1, b[0] + 1, b[1] + 1, bark[1]);
    img.line(...a, ...b, bark[light]);
  }
}

function hollow(img, cx, cy, r) {
  img.ellipse(cx, cy, r + 2, r * 1.65 + 2, (x, y) => {
    const u = (x - cx) / r, v = (y - cy) / (r * 1.6);
    const d = Math.hypot(u + 0.2 * Math.sin(v * 4), v);
    if (d < 0.74) return '#15151d';
    if (d < 0.98) return bark[v > 0.4 ? 4 : 1];
    return bark[u + v < -0.2 ? 5 : 2];
  });
}

function moss(img, x, y, len) {
  for (let i = 0; i < len; i++) {
    const dy = Math.round(hash(i, x, y) * 2);
    img.rect(x + i, y - dy, 1, dy + 2, leaf[3]);
    img.set(x + i, y - dy, leaf[hash(i, x) > 0.5 ? 6 : 7]);
    if (dy) img.set(x + i, y + 1 - dy, leaf[5]);
  }
}

function elderDetails(img) {
  ridge(img, [[120, 76], [117, 86], [114, 91], [105, 98], [101, 104], [101, 110]], 4);
  ridge(img, [[111, 89], [109, 93], [99, 99], [97, 106], [98, 112], [96, 122], [92, 127], [84, 130], [75, 135]], 6);
  ridge(img, [[93, 82], [94, 89], [98, 94], [99, 98]], 4);
  ridge(img, [[96, 97], [86, 90], [80, 91], [72, 90], [67, 92], [60, 95]], 5);
  ridge(img, [[62, 83], [66, 88], [66, 92]], 4);
  ridge(img, [[37, 90], [43, 93], [51, 93], [56, 96]], 4);
  ridge(img, [[115, 112], [121, 101], [129, 97], [136, 96], [148, 100], [152, 100], [163, 94]], 4);
  ridge(img, [[121, 94], [130, 88], [134, 82], [135, 74]], 5);
  ridge(img, [[105, 119], [106, 125], [99, 134], [91, 139], [83, 140]], 5);
  ridge(img, [[115, 96], [109, 103], [111, 115], [111, 122], [115, 131], [125, 138]], 4);
  ridge(img, [[118, 125], [125, 130], [136, 130]], 5);
  ridge(img, [[108, 126], [104, 136], [106, 142]], 6);
  ridge(img, [[100, 121], [98, 128], [92, 134], [88, 135]], 6);
  hollow(img, 103, 111, 5);
  ridge(img, [[94, 87], [93, 81], [90, 76], [90, 71]], 3);
  ridge(img, [[113, 66], [117, 73], [117, 79], [115, 84]], 4);
  ridge(img, [[109, 119], [112, 129], [120, 137]], 3);
  ridge(img, [[121, 105], [134, 98], [141, 99]], 3);
  ridge(img, [[106, 101], [110, 97], [116, 95], [124, 88]], 5);
  ridge(img, [[111, 119], [111, 112], [114, 106], [120, 104]], 4);
  moss(img, 71, 87, 10);
  moss(img, 126, 94, 13);
  moss(img, 82, 130, 7);
  moss(img, 125, 129, 10);
  for (const [x, y, r] of [[94, 112, 3], [91, 116, 4], [94, 119, 2]]) {
    img.ellipse(x, y + 1, r, 2, bark[1]);
    img.ellipse(x, y, r, 1.5, '#dfa563');
    img.rect(x - r + 1, y - 1, r * 2 - 2, 1, '#b56b3e');
    img.set(x - 1, y - 1, '#f3cf8a');
  }
}

// Pairs of leaves on runners hanging from the boughs.
function ivy(img, x, y, len, sway) {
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

const elder = {
  colors: leaf, details: elderDetails,
  ivy: [[38, 89, 15], [44, 91, 9], [67, 90, 7], [134, 96, 16], [138, 96, 9], [170, 89, 12]],
  w: 212, h: 152, pivot: [106, 136], shadow: [110, 135, 47, 9], ms: 245,
  // A great low branch bows under the weight of the left canopy before turning up again.
  branches: [
    [[108, 111, 10], [134, 86, 7], [138, 60, 4], [129, 42, 2], [130, 25, 1]],
    [[137, 69, 4], [149, 63, 3], [151, 54, 2], [158, 50, 1], [159, 44, 0.7]],
    [[154, 52, 1], [154, 48, 0.7], [150, 46, 0.6]],
    [[133, 87, 5], [148, 83, 4], [161, 70, 2], [180, 66, 1]],
    [[101, 96, 8], [93, 74, 6], [104, 58, 4], [103, 42, 2], [89, 31, 1]],
    [[95, 75, 5], [88, 59, 3], [71, 51, 1]],
    [[98, 107, 9], [84, 91, 6], [68, 91, 4], [57, 96, 3], [39, 92, 2], [30, 83, 2], [29, 71, 1]],
    [[51, 94, 3], [47, 86, 2], [48, 74, 1]],
    [[68, 91, 4], [64, 83, 3], [52, 78, 2], [46, 60, 1]],
    [[61, 81, 2], [69, 76, 1], [70, 66, 1]],
    [[84, 91, 4], [82, 77, 2], [76, 72, 1]],
    [[104, 114, 8], [119, 98, 7], [137, 97, 4], [152, 101, 3], [166, 93, 3], [173, 81, 1]],
    [[146, 100, 3], [155, 91, 2], [153, 80, 1]],
    [[164, 94, 1.5], [181, 96, 1], [190, 90, 0.6]],
  ],
  stem: [[107, 129, 12], [102, 116, 11], [103, 100, 11], [114, 88, 7], [117, 75, 5], [112, 59, 4], [119, 40, 1]],
  roots: [
    [[98, 125, 7], [86, 130, 5], [78, 135, 3], [65, 136, 0.6]],
    [[115, 122, 7], [123, 129, 5], [139, 131, 2], [146, 135, 0.7]],
    [[103, 119, 7], [99, 132, 6], [91, 139, 4], [78, 142, 0.7]],
    [[112, 119, 5], [113, 132, 6], [124, 139, 3], [132, 143, 0.7]],
    [[107, 128, 4], [104, 138, 4], [107, 143, 2], [105, 147, 0.6]],
  ],
  back: [[57, 64, 18, 12, 2], [105, 48, 34, 16, 2], [138, 52, 17, 12, 2], [80, 50, 25, 13, 1]],
  front: [
    [119, 34, 23, 18, 3], [84, 33, 32, 22, 5], [53, 51, 23, 14, 4],
    [176, 69, 20, 13, 3], [134, 41, 11, 10, 3], [107, 32, 19, 16, 4],
    [66, 49, 19, 14, 5], [33, 66, 23, 13, 4], [92, 51, 19, 14, 4],
    [182, 79, 21, 13, 3], [156, 78, 19, 11, 4], [119, 52, 17, 12, 3],
    [53, 69, 15, 9, 3], [23, 79, 13, 10, 3], [75, 70, 11, 6, 3],
    [192, 85, 9, 6, 2], [153, 87, 11, 6, 3], [40, 54, 11, 7, 5],
    [84, 19, 16, 11, 5], [40, 79, 8, 7, 3], [114, 62, 12, 7, 3],
    [156, 48, 7, 5, 4], [62, 31, 10, 7, 4], [25, 91, 9, 5, 2],
  ],
};

// A younger oak with an upright trunk and a high crown. Its side limbs turn
// sharply upwards and carry smaller, separate fans of leaves.
const high = {
  colors: shade,
  w: 164, h: 174, pivot: [82, 158], shadow: [86, 157, 35, 7], ms: 210,
  branches: [
    [[82, 109, 6], [94, 94, 5], [107, 86, 3], [113, 70, 2], [107, 51, 1]],
    [[108, 85, 3], [125, 72, 2], [127, 55, 1]],
    [[78, 117, 6], [68, 101, 5], [53, 92, 4], [48, 74, 3], [32, 62, 1]],
    [[51, 84, 3], [56, 68, 2], [71, 55, 1]],
    [[79, 77, 5], [67, 62, 4], [69, 51, 3], [57, 38, 1]],
    [[80, 103, 4], [72, 88, 2], [72, 73, 2], [60, 64, 1]],
    [[79, 124, 6], [91, 116, 5], [110, 111, 4], [119, 102, 3], [138, 94, 1]],
    [[107, 112, 3], [112, 106, 2], [110, 96, 1]],
    [[126, 99, 2], [126, 87, 1], [133, 78, 0.6]],
    [[92, 59, 3], [105, 51, 2], [107, 30, 1]],
    [[72, 112, 3], [59, 108, 2], [49, 109, 2], [34, 100, 1], [25, 88, 0.6]],
    [[44, 105, 1.5], [37, 94, 1], [26, 88, 0.6]],
  ],
  stem: [[82, 153, 9], [78, 135, 8], [79, 115, 7], [84, 103, 6], [80, 82, 5], [81, 70, 4], [94, 56, 3], [88, 32, 1]],
  roots: [
    [[82, 145, 6], [94, 154, 4], [106, 155, 1], [112, 158, 0.7]],
    [[76, 142, 5], [71, 152, 4], [61, 155, 2], [52, 155, 0.7]],
    [[80, 148, 5], [78, 156, 4], [66, 162, 1], [61, 161, 0.7]],
    [[85, 149, 4], [87, 158, 3], [94, 165, 1], [102, 166, 0.7]],
    [[80, 155, 3], [83, 161, 2], [80, 167, 0.6]],
  ],
  back: [[85, 59, 25, 16, 1], [105, 54, 23, 18, 2], [53, 58, 24, 13, 2], [87, 35, 31, 16, 3]],
  front: [
    [82, 34, 27, 24, 5], [110, 44, 26, 17, 4], [50, 47, 21, 19, 4],
    [73, 26, 23, 15, 5], [95, 29, 19, 14, 5], [40, 58, 25, 12, 4],
    [63, 46, 20, 15, 5], [82, 57, 18, 11, 4], [120, 63, 19, 12, 3],
    [106, 65, 15, 9, 4], [86, 74, 11, 7, 3], [89, 49, 15, 12, 4],
    [28, 87, 19, 11, 4], [47, 86, 14, 10, 4], [22, 96, 12, 6, 3],
    [131, 88, 23, 12, 3], [115, 95, 16, 8, 4], [143, 96, 10, 6, 2],
    [75, 85, 7, 5, 3], [126, 47, 12, 8, 3], [55, 63, 10, 7, 4], [136, 59, 10, 7, 3],
  ],
  ivy: [[47, 103, 10], [53, 107, 6], [117, 103, 14]],
  details(img) {
    ridge(img, [[79, 77], [81, 86], [81, 96], [77, 105]], 4);
    ridge(img, [[104, 109], [111, 108], [117, 102]], 5);
    ridge(img, [[75, 142], [77, 148], [73, 154], [68, 156]], 5);
    ridge(img, [[57, 154], [69, 151], [74, 142], [75, 134], [74, 120], [68, 106], [59, 99]], 6);
    ridge(img, [[68, 160], [76, 155], [80, 145], [79, 132], [80, 116], [84, 101], [82, 91]], 4);
    ridge(img, [[84, 151], [82, 137], [86, 123], [97, 116], [111, 112]], 3);
    ridge(img, [[87, 154], [96, 155], [103, 155]], 5);
    ridge(img, [[84, 143], [88, 154], [91, 159]], 4);
    ridge(img, [[86, 104], [92, 97], [103, 90], [108, 83]], 5);
    ridge(img, [[70, 106], [61, 99], [53, 91], [52, 85]], 4);
    hollow(img, 77, 128, 2.5);
    moss(img, 93, 113, 9);
    moss(img, 61, 151, 7);
    moss(img, 89, 154, 6);
  },
};

// A broken leader and a surviving fork that has grown sideways into the light.
const storm = {
  colors: bronze,
  w: 208, h: 155, pivot: [104, 136], shadow: [110, 135, 42, 8], ms: 275,
  branches: [
    [[107, 114, 8], [93, 100, 7], [82, 81, 6], [70, 74, 5], [68, 58, 3], [53, 48, 1]],
    [[69, 66, 3], [75, 56, 2], [90, 47, 1]],
    [[81, 83, 5], [63, 88, 4], [47, 81, 3], [37, 83, 2], [20, 67, 1]],
    [[45, 81, 2], [41, 69, 1], [49, 57, 0.7]],
    [[39, 82, 2], [27, 91, 1], [17, 87, 0.7]],
    [[111, 109, 8], [108, 91, 6], [96, 79, 5], [96, 73, 3]],
    [[124, 93, 6], [147, 84, 5], [156, 70, 3], [151, 54, 1]],
    [[145, 85, 3], [163, 86, 3], [182, 72, 2], [187, 60, 1]],
    [[126, 70, 5], [139, 57, 4], [158, 50, 3], [165, 37, 1]],
    [[120, 66, 4], [101, 48, 3], [100, 36, 2], [114, 22, 1]],
    [[106, 53, 2], [85, 53, 1], [78, 42, 0.7]],
  ],
  stem: [[100, 130, 12], [112, 117, 10], [115, 106, 10], [127, 95, 8], [131, 83, 7], [123, 68, 5], [127, 47, 4], [135, 33, 2], [130, 22, 1]],
  roots: [
    [[99, 124, 8], [84, 130, 4], [74, 129, 2], [62, 134, 0.7]],
    [[108, 124, 7], [118, 131, 5], [130, 132, 2], [140, 136, 0.7]],
    [[106, 121, 6], [93, 137, 4], [80, 141, 2], [72, 145, 0.6]],
    [[109, 124, 5], [110, 136, 4], [120, 142, 2], [121, 146, 0.7]],
    [[105, 130, 4], [100, 142, 3], [102, 147, 0.6]],
  ],
  back: [[117, 41, 33, 16, 2], [145, 61, 27, 16, 2], [94, 37, 26, 15, 2]],
  front: [
    [158, 43, 25, 17, 3], [128, 31, 32, 20, 4], [99, 29, 25, 14, 5],
    [78, 43, 18, 10, 4], [109, 47, 21, 12, 4], [139, 31, 25, 14, 4],
    [163, 56, 19, 12, 4], [132, 54, 18, 11, 3], [131, 61, 12, 8, 4],
    [178, 68, 20, 10, 3], [151, 70, 13, 8, 3], [184, 77, 12, 7, 3],
    [41, 66, 23, 11, 4], [26, 67, 14, 10, 4], [51, 55, 11, 7, 5],
    [15, 79, 8, 7, 3], [52, 75, 10, 7, 3], [65, 64, 10, 6, 4],
  ],
  ivy: [[41, 81, 7], [61, 86, 16], [65, 86, 12], [153, 83, 9]],
  details(img) {
    // The exposed heartwood at the break.
    img.poly([[92, 78], [89, 66], [93, 69], [94, 67], [97, 73], [99, 71], [100, 79]], bark[2]);
    img.line(89, 66, 93, 70, bark[6]);
    img.line(94, 67, 97, 74, bark[5]);
    img.line(96, 73, 98, 80, bark[1]);
    img.line(99, 76, 104, 73, bark[3]);
    img.line(104, 73, 106, 68, bark[2]);
    img.line(104, 73, 110, 72, bark[4]);
    for (const [x, y] of [[103, 67], [106, 65], [108, 70], [111, 69]]) {
      img.ellipse(x, y + 1, 2, 2, leaf[3]);
      img.rect(x - 1, y - 1, 3, 2, leaf[6]);
      img.set(x - 1, y - 1, leaf[9]);
    }
    ridge(img, [[92, 69], [94, 75], [102, 84], [107, 91], [109, 104]], 5);
    ridge(img, [[78, 82], [87, 85], [93, 96], [101, 103], [104, 112], [98, 122], [85, 129], [76, 128]], 5);
    ridge(img, [[81, 140], [91, 136], [108, 116], [111, 104], [124, 93], [129, 82], [125, 74]], 6);
    ridge(img, [[130, 92], [126, 99], [119, 107], [115, 119], [108, 126], [111, 135], [117, 141]], 3);
    ridge(img, [[152, 77], [143, 84], [134, 85], [131, 82], [130, 77]], 4);
    ridge(img, [[124, 132], [119, 131], [113, 126]], 5);
    ridge(img, [[107, 124], [102, 133], [99, 141]], 5);
    ridge(img, [[91, 104], [96, 112], [100, 117]], 3);
    ridge(img, [[65, 86], [77, 82], [82, 83], [86, 89]], 5);
    ridge(img, [[131, 83], [125, 75], [121, 65]], 4);
    ridge(img, [[107, 117], [101, 125], [91, 130]], 4);
    ridge(img, [[99, 137], [94, 140], [85, 140]], 3);
    hollow(img, 118, 100, 3);
    moss(img, 59, 84, 11);
    moss(img, 136, 83, 8);
    moss(img, 79, 126, 10);
  },
};

export const oaks = { oak: elder, oak2: high, oak3: storm };

export function oakSpec(design) {
  const { w, h, pivot, shadow, ms, branches, stem, roots, back, front } = design;
  const tree = new Img(w, h);
  for (const branch of branches) limb(tree, branch, -0.4);
  limb(tree, stem, 0);
  for (const root of roots) limb(tree, root, 0.4);
  design.details(tree);
  const rear = back.map((lobe, i) => foliage(lobe, i + 81, design.colors));
  const near = front.map((lobe, i) => foliage(lobe, i + 1, design.colors));
  const frames = 12;
  function draw(f) {
    const img = new Img(w, h);
    const phase = f * 2 * Math.PI / frames;
    const paint = ({ img: leaves, x, y }) => {
      const wave = Math.sin(phase - x / 39 - y / 26);
      img.blit(leaves, x + Math.round(wave * (1.65 - y / 85)), y);
    };
    rear.forEach(paint);
    img.blit(tree, 0, 0);
    for (const [x, y, len] of design.ivy) ivy(img, x, y, len, Math.sin(phase - x));
    near.forEach(paint);
    return softShadow(new Img(w, h), ...shadow).blit(img.outline(leaf[0]), 0, 0);
  }
  return { w, h, pivot, clips: { idle: { frames, ms, loop: true, draw } } };
}
