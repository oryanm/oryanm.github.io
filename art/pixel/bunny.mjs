import { fromStrips } from './strips.mjs';

// The visiting bunny, nose to +v. Its walk is a hop, and it lands in the seated pose its idle begins on, so it needs no
// settle clip. Its strips carry their own shadow.
export const bunny = fromStrips('bunny', {
  w: 56,
  h: 60,
  pivot: [28, 46],
  clips: {
    walk: { frames: 12, ms: 50, loop: true },
    idle: { frames: 60, ms: 100, loop: true },
  },
});
