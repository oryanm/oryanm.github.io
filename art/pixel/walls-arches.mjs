// Each arch has both feet complete in one sprite.
// Neighbours share the masonry and column at their common end.
import { Img, P, clamp, hash, noise, softShadow } from './draw.mjs';
import { ivy, moss } from './branches.mjs';
import { block, coping, debris, foot, shard, spray, wallHeight, wallSet, wallWidth } from './masonry.mjs';

const stone = P.limestone;
const span = 64;
const sill = 20, spring = 41, crown = 71;
const breakStart = 12, breakEnd = 51;

// u runs along the wall, d through its thickness. The 12×12 plinth
// exactly covers a coping stone. Narrower courses step in on all sides.
function course(img, u, z, width, height, light, inset = 0, fluted = false) {
  const x = 10 + u + inset;
  block(img, x, foot(x) - inset - z, width, 12 - 2 * inset, height, light, fluted);
}

function base(img, broken, rubble) {
  const rows = [
    [0, 4, [-6, 6, 24, 40, 58, 70]],
    [4, 8, [-6, 6, 18, 34, 48, 58, 70]],
    [12, 5, [-6, 6, 24, 40, 58, 70]],
    [17, 3, [-6, 6, 18, 32, 46, 58, 70]],
  ];
  const ends = rubble ? [50, 26, 6, 6] : broken ? [70, 58, 40, 32] : [70, 70, 70, 70];
  for (const [i, [z, height, joints]] of rows.entries()) {
    for (let j = 1; j < joints.length; j++) {
      const u = joints[j - 1];
      const length = Math.min(joints[j], ends[i]) - u;
      if (length <= 0) break;
      const light = [3.4, 4.1, 3.8, 4.9][i] + hash(u, z, 30) * 0.9;
      course(img, u, z, length, height, light);
    }
  }
}

function column(img, u) {
  course(img, u - 6, sill, 12, 3, 5.4);
  course(img, u - 5, sill + 3, 10, 2, 6.2, 1);
  course(img, u - 4, sill + 5, 8, spring - sill - 10, 6, 2, true);
  course(img, u - 5, spring - 5, 10, 2, 5.1, 1);
  course(img, u - 6, spring - 3, 12, 3, 5.9);
}

// Lay the spandrels in the same bond as the base. The arch cuts through
// these courses, leaving the ends of individual blocks visible at the break.
function spandrels(worn) {
  const blocks = new Img(wallWidth, wallHeight);
  const courses = [
    [45, [0, 12, 22, 36, 50, 56, span]],
    [53, [0, 8, 19, 32, 47, 60, span]],
    [61, [0, 12, 26, 39, 50, 56, span]],
  ];
  const runs = worn ? [[0, breakStart], [breakEnd, span]] : [[0, span]];
  for (const [z, joints] of courses) {
    for (const [start, end] of runs) {
      for (let i = 1; i < joints.length; i++) {
        const u = Math.max(start, joints[i - 1]);
        const length = Math.min(end, joints[i]) - u;
        if (length <= 0) continue;
        course(blocks, u, z, length, 8, 4.5 + hash(u, z, 30) * 1.15, 1);
      }
    }
  }
  return blocks;
}

// The inner curve springs from the inside edges of the capitals. Project
// the back first to reveal the underside of the span through the opening.
function arch(img, worn) {
  const blocks = spandrels(worn);
  for (let d = 10; d >= 1; d--) {
    for (let u = 0; u < span; u++) {
      const x = 10 + u + d;
      const a = u + 0.5 - span / 2;
      for (let z = spring; z < crown; z++) {
        const b = (z - spring) * 1.54;
        const r = Math.hypot(a, b);
        const sector = Math.atan2(a, b) * 12 / Math.PI + 6.5;
        const id = Math.floor(sector), t = sector - id;
        const chip = noise(u / 2, z / 2, 9) - 0.5;
        const key = id === 6;
        const inner = key ? 23 : 26;
        if (r < inner + chip) continue;
        const exposed = worn && u >= breakStart && u < breakEnd;
        const outer = key ? 38 : 35;
        const y = foot(x) - z - d;
        if (r > outer + chip) {
          if (exposed) continue;
          // Blocks measure down from the top edge, the ring up from
          // the foot. Match the half-step on each face of the corner.
          const dy = d === 1 ? 1 + u % 2 : d % 2;
          const face = blocks.get(x, y - dy) ?? stone[1];
          img.set(x, y, z >= crown - 2 ? stone[1] : face);
          continue;
        }
        let k;
        if (d > 1) {
          k = 3.7 - d * 0.18 + chip + (hash(d, z >> 1, 18) - 0.5) * 1.3;
          if (u === span - 1) {
            if (d === 2 || t < 0.28) k++;
            if (d === 10 || t > 0.8) k--;
          }
          if (t < 0.14) k = 1;
          if (exposed && z > spring + 3) {
            k = 6.1 + 2 * chip - d * 0.05;
            if (t < 0.14 || d === 10) k -= 2;
          }
        } else {
          const grain = hash(x >> 1, y, id) - 0.5;
          k = 4.5 + hash(id, 34) * 1.6 + grain * 0.85 + chip * 1.7;
          if (t < 0.28 || r > outer - 2.5) k += 1.05;
          if (r < inner + 1.8 || t > 0.78) k -= 1.6;
          if (key) k += 0.7;
          else if (z < spring + 8) k -= 0.65;
          if (t < 0.14 || r > outer - 1 + chip || r < inner + 0.6) k = 2.4 + grain;
        }
        if (z >= crown - 2 && !exposed) k -= 1.8;
        img.set(x, y, stone[clamp(Math.round(k), 0, 8)]);
      }
    }
  }
}

function frame(wear, f) {
  const img = new Img(wallWidth, wallHeight);
  const worn = wear === 'worn', broken = wear === 'broken', rubble = wear === 'rubble';
  const shadow = softShadow(new Img(wallWidth, wallHeight), 17, 95, 14, 6);
  if (broken || rubble) {
    const bed = rubble ? [[17, 98], [58, 108], [68, 125], [31, 117], [20, 112]]
      : [[25, 99], [64, 112], [64, 123], [38, 116], [25, 111]];
    img.poly(bed, stone[1]);
  }
  base(img, broken, rubble);
  if (!rubble) column(img, 0);
  if (broken) {
    course(img, -4, spring, 12, 7, 4.6, 1);
    course(img, -3, spring + 7, 9, 6, 4.2, 1);
    spray(img, 13, 41, 7, f);
    ivy(img, 14, 47, 17, f);
    moss(img, 32, 83, 6);
  } else if (!rubble) {
    column(img, span);
    // A springer spans each capital, including the outer half at a joint.
    for (const u of [0, span]) course(img, u - 5, spring, 10, 5, 4.6, 1);
    arch(img, worn);
    coping(img, wear, crown - 51);
    if (worn) {
      block(img, 25, foot(25) - 63, 5, 7, 3, 4.2);
      block(img, 30, foot(30) - 63, 5, 5, 2, 4);
      spray(img, 20, 29, 9, f);
      spray(img, 56, 45, 10, f);
      ivy(img, 60, 48, 17, f);
      spray(img, 47, 91, 8, f);
      softShadow(shadow, 37, 111, 11, 4);
      block(img, 31, 110, 8, 6, 5, 4.3);
      shard(img, shadow, 29, 112, 7);
      shard(img, shadow, 38, 116, 5);
    } else {
      spray(img, 13, 31, 7, f);
      ivy(img, 16, 37, 15, f);
      moss(img, 44, 93, 6);
    }
  }
  if (rubble) moss(img, 9, 75, 6);
  if (broken || rubble) {
    debris(img, shadow, rubble);
    spray(img, 26, 96, 6, f);
  }
  return shadow.blit(img, 0, 0);
}

export const walls = wallSet(frame);
