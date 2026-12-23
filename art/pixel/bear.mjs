import { fromStrips } from './strips.mjs';

// The visiting bear, nose to +v. Its strips carry their own shadow.
export const bear = fromStrips('bear', {
  w: 108, h: 88, pivot: [54, 61],
  clips: { idle: { frames: 70, ms: 100, loop: true }, walk: { frames: 20, ms: 70, loop: true }, stand: { frames: 12, ms: 70, loop: false } },
});
