import { fromStrips } from './strips.mjs';

// The visiting boar, nose to +v. Its strips carry their own shadow.
export const boar = fromStrips('boar', {
  w: 88, h: 72, pivot: [44, 47],
  clips: { idle: { frames: 70, ms: 100, loop: true }, walk: { frames: 16, ms: 60, loop: true }, stand: { frames: 8, ms: 60, loop: false } },
});
