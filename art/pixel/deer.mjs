import { fromStrips } from './strips.mjs';

// The visiting buck, nose to +v. Its strips carry their own shadow, and nothing is drawn in place of a missing one.
export const deer = fromStrips('deer', {
  w: 106,
  h: 106,
  pivot: [70, 79],
  clips: {
    idle: { frames: 58, ms: 100, loop: true },
    walk: { frames: 20, ms: 60, loop: true },
    lower: { frames: 19, ms: 60, loop: false },
  },
});
