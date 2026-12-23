import { fromStrips } from './strips.mjs';

// The visiting squirrel, nose to +v. Its strips carry their own shadow.
export const squirrel = fromStrips('squirrel', {
  w: 72, h: 56, pivot: [28, 43],
  clips: { idle: { frames: 70, ms: 100, loop: true }, walk: { frames: 12, ms: 60, loop: true }, sit: { frames: 17, ms: 70, loop: false } },
});
