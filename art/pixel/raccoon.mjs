import { fromStrips } from './strips.mjs';

// The visiting raccoon, nose to +v. Its strips carry their own shadow.
export const raccoon = fromStrips('raccoon', {
  w: 74, h: 56, pivot: [33, 39],
  clips: { idle: { frames: 66, ms: 100, loop: true }, walk: { frames: 16, ms: 65, loop: true } },
});
