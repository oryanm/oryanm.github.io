import { fromStrips } from './strips.mjs';

// The visiting beaver, nose to +v. Its strips carry their own shadow.
export const beaver = fromStrips('beaver', {
  w: 76,
  h: 52,
  pivot: [35, 40],
  clips: {
    idle: { frames: 69, ms: 100, loop: true },
    walk: { frames: 16, ms: 70, loop: true },
    sit: { frames: 18, ms: 70, loop: false },
  },
});
