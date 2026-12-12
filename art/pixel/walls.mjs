import { Img, P, hash, noise, softShadow } from './draw.mjs';
import { ivy, moss } from './branches.mjs';
import { block, coping, debris, foot, shard, spray, wallHeight, wallSet, wallWidth } from './masonry.mjs';

const { limestone: stone, roofTile: clay } = P;

// Distance along the wall is measured on the front face. Each successive
// course changes the bond. The exposed tops also form the stepped breaks.
function masonry(img, wear) {
  const worn = wear === 'worn', broken = wear === 'broken', rubble = wear === 'rubble';
  const courses = [
    [0, 4, [0, 20, 40, 64]],
    [4, 8, [0, 14, 31, 48, 64]],
    [12, 8, [0, 8, 23, 40, 55, 64]],
    [20, 8, [0, 17, 34, 49, 64]],
    [28, 8, [0, 10, 25, 41, 56, 64]],
  ];
  const ends = rubble ? [48, 14, 0, 0, 0] : broken ? [64, 55, 40, 34, 18] : [64, 64, 64, 64, 64];
  for (const [row, [z, height, joints]] of courses.entries()) {
    for (let j = 0; j < joints.length - 1; j++) {
      const u = joints[j], x = 10 + u;
      const len = Math.min(joints[j + 1], ends[row]) - u;
      if (len <= 0) break;
      if (worn && z === 28 && u === 25) continue;
      const light = 3.95 + hash(u, z, worn ? 25 : 19) * 1.6 - (row === 0 ? 0.9 : 0);
      block(img, x, foot(x) - z, len, 12, height, light);
    }
  }
  if (rubble) return;
  // The ochre meander is inlaid in a recessed limestone frieze.
  const key = ['1111111100', '0000000100', '1111100100', '1000100100', '1000111100', '1000000000', '1111111111'];
  const spans = worn ? [[0, 23], [41, 64]] : broken ? [[0, 12]] : [[0, 64]];
  for (const [a,b] of spans) {
    const x0 = 10 + a;
    block(img, x0 - 1, foot(x0) - 35, b - a, 13, 4, 5.4);
    block(img, x0, foot(x0) - 39, b - a, 12, 9, 5.1);
    for (let u = a; u < b - 1; u++) {
      const x = 10 + u;
      for (let j = 0; j < 7; j++) {
        const y = foot(x) - 47 + j;
        const lit = noise(u / 4, j / 3, 25);
        const line = key[j][u % 10] === '1';
        img.set(x, y, line ? stone[lit > 0.38 ? 7 : 6] : clay[lit > 0.45 ? 3 : 2]);
      }
    }
    block(img, x0 - 1, foot(x0) - 48, b - a, 14, 3, 4.6);
  }
  if (worn) {
    block(img, 33, foot(33) - 27, 7, 9, 5, 3.8);
    block(img, 34, foot(34) - 32, 4, 5, 4, 4.1);
    block(img, 46, foot(46) - 27, 6, 10, 4, 3.8);
    block(img, 51, foot(51) - 36, 7, 10, 7, 4.4);
    const crack = [[24, 36], [26, 31], [25, 28], [30, 23], [29, 20], [33, 17], [31, 12], [34, 8]];
    for (let i = 1; i < crack.length; i++) {
      const [x, z] = crack[i - 1], [u, t] = crack[i];
      img.line(x, foot(x) - z, u, foot(u) - t, stone[1]);
    }
  }
}

// The pilaster projects four pixels beyond the masonry. Its plinth is
// part of the foundation and its capital takes the weight of the eave.
function pilaster(img, rubble) {
  block(img, 2, 96, 14, 10, 5, 4.2);
  block(img, 3, 91, 12, 8, 3, 5.8);
  block(img, 4, 88, 10, 6, rubble ? 5 : 34, 5.7, true);
  if (rubble) return;
  block(img, 3, 54, 12, 7, 3, 5.5);
  block(img, 2, 51, 14, 8, 4, 5.9);
}

// The facing has come away here, leaving the ragged inner courses
// and part of the clay tile bed exposed above the fracture.
function fracture(img, worn) {
  const fragments = worn
    ? [[34, 35, 5], [37, 32, 6], [40, 28, 6], [51, 33, 4], [31, 51, 7], [56, 48, 6]]
    : [[22, 43, 7], [29, 33, 5], [36, 28, 4], [47, 20, 6], [53, 12, 7]];
  for (const [x, z, n] of fragments) {
    block(img, x, foot(x) - z, n, 5, 3, 3.6);
    for (let i = 0; i < n; i++) {
      const y = foot(x + i) - z - 3;
      img.set(x + i, y, clay[i === n - 1 ? 1 : 3]);
      if (i > 0 && i < n - 1) img.set(x + i, y - 1, clay[hash(i, x) > 0.4 ? 4 : 5]);
    }
  }
}

function frame(wear, f) {
  const img = new Img(wallWidth, wallHeight);
  const worn = wear === 'worn', broken = wear === 'broken', rubble = wear === 'rubble';
  const shadow = softShadow(new Img(wallWidth, wallHeight), 15, 97, 15, 6);
  // A core of dark stone in the gaps between the tumbled blocks.
  if (broken) img.poly([[25, 99], [64, 112], [64, 123], [38, 116], [25, 111]], stone[1]);
  if (rubble) img.poly([[16, 98], [58, 108], [68, 125], [31, 117], [20, 112]], stone[1]);
  masonry(img, wear);
  if (worn || broken) fracture(img, worn);
  pilaster(img, rubble);
  if (!rubble) coping(img, wear);
  if (rubble || broken) debris(img, shadow, rubble);
  if (rubble) {
    moss(img, 11, 82, 6);
    spray(img, 22, 94, 6, f);
    moss(img, 58, 109, 4);
  } else if (broken) {
    spray(img, 19, 50, 8, f);
    ivy(img, 22, 54, 24, f);
    moss(img, 39, 77, 7);
    spray(img, 32, 87, 5, f);
  } else if (worn) {
    block(img, 31, 110, 9, 6, 5, 4.1);
    block(img, 25, 111, 5, 6, 4, 4.5);
    softShadow(shadow, 34, 111, 13, 4);
    shard(img, shadow, 31, 115, 7);
    shard(img, shadow, 43, 116, 5);
    spray(img, 18, 45, 6, f);
    spray(img, 54, 66, 11, f);
    ivy(img, 56, 69, 20, f);
    moss(img, 37, 79, 5);
    spray(img, 51, 99, 6, f);
  } else {
    ivy(img, 17, 49, 26, f);
    spray(img, 17, 48, 6, f);
    moss(img, 16, 96, 6);
    moss(img, 55, 115, 8);
  }
  return shadow.blit(img, 0, 0);
}

export const walls = wallSet(frame);
