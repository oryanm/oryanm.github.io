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
  ['boulder', 4, 24.3, 2.7, 'front-right treeline by the wall end, beside the fern'],
  ['pebbles', 1, 22.7, 3.6, 'trailing from the low boulder toward the camp'],
  ['pebbles', 0, 6.45, 19.4, 'trailing off the pond bank, clear of the pond sprite'],
  ['boulder', 3, -0.6, 23.3, 'low broken ledge fallen just outside the left wall gap, beside its rubble'],
  ['wood', 1, 23.9, 7.6, 'forked limb at the front-right treeline'],
  ['wood', 0, 22.2, 24.3, 'mossy trunk fallen out of the front wood at the front corner'],
];
