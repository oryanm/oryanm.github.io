import { fromStrips } from './strips.mjs';

// The visiting fox, nose to +v. Its strips carry their own shadow, and nothing is drawn in place of a missing one.
export const fox = fromStrips('fox', {
  w: 64,
  h: 56,
  pivot: [32, 42],
  clips: {
    idle: { frames: 60, ms: 100, loop: true },
    walk: { frames: 16, ms: 60, loop: true },
    sit: { frames: 14, ms: 70, loop: false },
  },
});
