import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paintBackWood, paintFrontWood } from '../../../art/pixel/ground.mjs';
import { Img, decodePNG } from '../../../scripts/pixel/lib.mjs';
import { sprites, woods, type WoodsRun } from './woods.generated';

const MOST_PX = 512;

// Each sprite's shipped picture, and its first frame cut from it.
const pictures = sprites.map((s) => decodePNG(readFileSync(new URL(`../../../public${s.url.split('?')[0]}`, import.meta.url))) as Img);
const firsts = pictures.map((p, n) => {
  const { w, h } = sprites[n]!;
  const frame = new Img(w, h);
  for (let y = 0; y < h; y++) frame.d.set(p.d.subarray(y * p.w * 4, (y * p.w + w) * 4), y * w * 4);
  return frame;
});

// A layer as the page draws it: each stamp's first frame over the ones before it, run by run, blended as the art blends
// them.
function drawn(runs: readonly WoodsRun[], { w, h }: Img) {
  const img = new Img(w, h);
  for (const { flip, stamps } of runs) for (const [s, x, y] of stamps) img.blit(firsts[s]!, x, y, { flip });
  return img;
}
const differing = (a: Uint8Array, b: Uint8Array) => {
  let n = 0;
  for (let k = 0; k < a.length; k += 4) if (a[k + 3] !== b[k + 3] || (a[k + 3] && (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2]))) n++;
  return n;
};

describe('the woods', () => {
  // The art plants the woods, and the build leaves out the stamps that never show and writes the rest with their
  // pictures. A slip in either step, or pictures left stale after the art changed, shows here.
  for (const [layer, paint] of [['back', paintBackWood], ['front', paintFrontWood]] as const)
    it(`draws the ${layer} wood as the art paints it`, () => {
      const art = paint() as Img;
      expect(woods[layer].length, `stamps in the ${layer} wood`).toBeGreaterThan(0);
      expect(differing(drawn(woods[layer], art).d, art.d), `pixels of the ${layer} wood that differ`).toBe(0);
    });

  it(`draws every sprite from a frame no more than ${MOST_PX} px a side`, () => {
    expect(sprites.filter((s) => Math.max(s.w, s.h) > MOST_PX)).toEqual([]);
  });

  it('draws every sprite from a picture that holds its frame', () => {
    expect(sprites.filter((s, n) => pictures[n]!.h !== s.h || pictures[n]!.w % s.w).map((s) => s.url)).toEqual([]);
  });

  // An element shows the first frame of a strip. At half scale a screen pixel spans two of the picture's, so the column
  // past the frame could show beside its last one.
  it("leaves the columns where a strip's first frame meets its second clear", () => {
    const clear = (p: Img, x: number) => Array.from({ length: p.h }, (_, y) => p.alpha(x, y)).every((a) => !a);
    const touching = sprites.filter((s, n) => pictures[n]!.w > s.w && !(clear(pictures[n]!, s.w - 1) && clear(pictures[n]!, s.w)));
    expect(sprites.some((s, n) => pictures[n]!.w > s.w), 'strips of more than one frame').toBe(true);
    expect(touching.map((s) => s.url)).toEqual([]);
  });
});
