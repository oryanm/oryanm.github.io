import { fromStrips } from './strips.mjs';

// The visiting wolf, nose to +v. Its strips carry their own shadow.
export const wolf = fromStrips('wolf', {
  w: 100, h: 80, pivot: [49, 61],
  clips: { idle: { frames: 70, ms: 100, loop: true }, walk: { frames: 16, ms: 70, loop: true }, stand: { frames: 10, ms: 70, loop: false } },
});
