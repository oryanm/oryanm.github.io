import { bonfire } from './bonfire.mjs';
import { well } from './well.mjs';
import { treeHouse } from './tree-house.mjs';
import { tent } from './tent.mjs';
import { hammock } from './hammock.mjs';
import { POND, pond } from './pond.mjs';

const clip = (n, ms, draw, loop = true) => ({ frames: n, ms, loop, draw: (i) => draw(i, n) });

export const features = {
  pond: {
    ...POND, flat: true,
    clips: { idle: clip(16, 180, (i, n) => pond(i, n, false)), ripple: clip(16, 100, (i, n) => pond(i, n, true), false) },
  },
  hammock,
  bonfire,
  well,
  tent,
  treeHouse,
};
