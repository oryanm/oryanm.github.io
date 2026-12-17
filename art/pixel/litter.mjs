// The boulders, pebbles and fallen wood, each variant a one-frame sprite, and where the ground paints them.
import { boulders } from './boulders.mjs';
import { pebbles } from './pebbles.mjs';
import { wood } from './fallen-wood.mjs';

const variants = (spec) =>
  Array.from({ length: spec.clips.idle.frames }, (_, i) => ({
    w: spec.w,
    h: spec.h,
    pivot: spec.pivot,
    clips: { idle: { frames: 1, ms: 0, loop: false, draw: () => spec.clips.idle.draw(i) } },
  }));

export const pieces = { boulder: variants(boulders), pebbles: variants(pebbles), wood: variants(wood) };

// [kind, variant, u, v, why]. Variants count from 0 (A). Nothing is flipped, so the upper-left light holds.
export const placements = [
  ['boulder', 0, 7.6, 24.6, 'front-left treeline, seated against the trunks'],
  ['pebbles', 2, 8.9, 24.5, 'trailing from that boulder along the dirt strip'],
  ['boulder', 4, 21.4, -1.8, 'in the trees past the broken end of the right wall'],
  ['pebbles', 1, 22.7, 3.6, 'at the foot of the right corner\'s trees'],
  ['pebbles', 0, 6.45, 19.4, 'trailing off the pond bank, clear of the pond sprite'],
  ['boulder', 3, -2.2, 21.2, 'low broken ledge in the trees past the broken end of the left wall'],
  ['wood', 0, 23.9, 7.6, 'mossy trunk lying along the front-right treeline'],
  ['wood', 1, 15.5, 23.9, 'forked limb lying along the front treeline, past the well'],
];
