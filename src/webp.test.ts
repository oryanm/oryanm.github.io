import { describe, expect, it } from 'vitest';
import { Img, decodeWebP, encodeWebP, fitsPalette } from '../scripts/pixel/lib.mjs';

// 371 distinct colours, a transparent column and a half-transparent one.
function wide() {
  const img = new Img(32, 12);
  for (let y = 0; y < img.h; y++)
    for (let x = 1; x < img.w; x++) {
      const n = y * img.w + x;
      img.set(x, y, [n & 255, n >> 8, 90, x === 1 ? 128 : 255]);
    }
  return img;
}

describe('encodeWebP', () => {
  it('is for images past the palette', () => {
    const small = new Img(4, 4);
    small.set(1, 1, [10, 20, 30, 255]);
    expect(fitsPalette(small)).toBe(true);
    expect(fitsPalette(wide())).toBe(false);
  });

  it('gives back every pixel exactly', async () => {
    const img = wide();
    const out = await decodeWebP(await encodeWebP(img));
    expect([out.w, out.h]).toEqual([img.w, img.h]);
    expect([...out.d]).toEqual([...img.d]);
  });
});
