import { Img, softShadow } from './draw.mjs';
import { fromStrips } from './strips.mjs';

const body = fromStrips('toad', { w: 54, h: 40, pivot: [26, 24], clips: { idle: { frames: 1, ms: 1000, loop: true } } });
const { w, h } = body;
const frog = body.clips.idle.draw(0);

function standing() {
  const img = new Img(w, h);
  softShadow(img, 26, 24, 21, 9.2, 0.9);
  softShadow(img, 30, 28, 16, 6, 0.55);
  softShadow(img, 43, 26, 5, 2.5, 0.74);
  softShadow(img, 24, 32, 6, 2, 0.72);
  return img.blit(frog, 0, 0);
}

// The waterline curves under his chin. Keep the bank shadow out of the water.
function swimming() {
  const img = new Img(w, h);
  img.ellipse(26, 23, 20, 4, '#164059');
  for (let x = 0; x < w; x++) {
    const edge = 26 - Math.round(((x - 27) / 8) ** 2);
    for (let y = 5; y < edge; y++) {
      const pixel = frog.get(x + 3, y - 5);
      if (pixel) img.set(x, y, pixel);
    }
  }
  img.rect(5, 22, 6, 1, '#83d0bd');
  img.rect(9, 25, 7, 1, '#54b7b1');
  img.rect(16, 26, 12, 1, '#b1e7cc');
  img.rect(30, 26, 6, 1, '#54b7b1');
  img.rect(37, 25, 5, 1, '#83d0bd');
  img.rect(42, 23, 5, 1, '#b1e7cc');
  // Leave room for the two koi on either side of the dock.
  return new Img(w, h).blit(img, -5, -4);
}

export const toad = {
  w, h, pivot: body.pivot,
  clips: {
    idle: { ...body.clips.idle, draw: standing },
    swim: { ...body.clips.idle, draw: swimming, ownHull: true },
  },
};
