import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groundLayers, WOOD_INSET } from '../../../art/pixel/ground.mjs';
import { decodePNG, decodeWebP } from '../../../scripts/pixel/lib.mjs';
import { WORLD } from '../../garden';
import { bleed } from './art.generated';
import { ground } from './ground.generated';

const MOST_PX = 512;
const dir = new URL('../../../public/art/pixel/ground/', import.meta.url);
const onDisk = (url: string) => new URL(`../../../public${url.split('?')[0]}`, import.meta.url);

const css = readFileSync(new URL('./pixel.css', import.meta.url), 'utf8');

type Picture = { w: number; h: number; d: Uint8Array };
async function shipped(url: string): Promise<Picture> {
  const bytes = readFileSync(onDisk(url));
  return url.split('?')[0]!.endsWith('.webp') ? decodeWebP(bytes) : decodePNG(bytes);
}

// A layer's pieces drawn on the ground's box, each as { x, y, w, h } on the box and its corner (sx, sy) on `from`.
const [W, H] = [WORLD.w + 2 * bleed.x, WORLD.h + 2 * bleed.y];
type Placed = { x: number; y: number; w: number; h: number; sx: number; sy: number; from: Picture };
function drawn(pieces: Placed[]) {
  const box = new Uint8Array(W * H * 4);
  for (const { x, y, w, h, sx, sy, from } of pieces)
    for (let py = 0; py < h; py++)
      for (let px = 0; px < w; px++) {
        const [i, o] = [((sy + py) * from.w + sx + px) * 4, ((y + py) * W + x + px) * 4];
        if (from.d[i + 3] && x + px >= 0 && y + py >= 0 && x + px < W && y + py < H) box.set(from.d.subarray(i, i + 4), o);
      }
  return box;
}
const differing = (a: Uint8Array, b: Uint8Array) => {
  let n = 0;
  for (let k = 0; k < a.length; k += 4) if (a[k + 3] !== b[k + 3] || (a[k + 3] && (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2]))) n++;
  return n;
};

const urls = ground.flatMap((l) => (l.kind === 'repeat' ? l.urls : l.sheets.map((s) => s.url)));

describe('the ground', () => {
  // Every picture in the folder and every one the manifest names, wherever it lies.
  it(`ships no picture over ${MOST_PX} px a side`, async () => {
    const files = new Set([...readdirSync(dir).map((file) => new URL(file, dir).href), ...urls.filter((u) => existsSync(onDisk(u))).map((u) => onDisk(u).href)]);
    expect(files.size).toBeGreaterThan(0);
    const sizes = await Promise.all(
      [...files].map(async (file) => {
        const bytes = readFileSync(new URL(file));
        const { w, h } = file.endsWith('.webp') ? await decodeWebP(bytes) : decodePNG(bytes);
        return { file: file.slice(file.lastIndexOf('/public/')), w, h };
      }),
    );
    expect(sizes.filter(({ w, h }) => Math.max(w, h) > MOST_PX)).toEqual([]);
  });

  // The art paints the layers, and the build packs them onto sheets and writes the manifest. A slip in either step, or
  // pictures left stale after the art changed, shows here.
  it('ships every layer as the art paints it', async () => {
    const painted = groundLayers();
    expect(ground.map((l) => `${l.kind} ${l.when}`)).toEqual(painted.map((l: { kind: string; when: string }) => `${l.kind} ${l.when}`));
    for (const [n, layer] of ground.entries()) {
      const art = painted[n];
      if (layer.kind === 'repeat') {
        expect(layer.clip, `layer ${n}'s clip`).toBe(art.clip);
        // background-image lists the top picture first, and the art paints the bottom one first.
        const pictures = await Promise.all([...layer.urls].reverse().map(shipped));
        expect(pictures.map((p) => `${p.w}×${p.h}`)).toEqual(art.pictures.map((p: { img: Picture }) => `${p.img.w}×${p.img.h}`));
        for (const [k, p] of pictures.entries()) expect(differing(p.d, art.pictures[k].img.d), `pixels of ${layer.urls.at(-1 - k)} that differ`).toBe(0);
        continue;
      }
      const sheets = await Promise.all(layer.sheets.map((s) => shipped(s.url)));
      const inPage = drawn(layer.sheets.flatMap((s, k) => s.pieces.map((p) => ({ ...p, from: sheets[k]! }))));
      const inArt = drawn(art.pieces.map((p: { x: number; y: number; img: Picture }) => ({ x: p.x, y: p.y, w: p.img.w, h: p.img.h, sx: 0, sy: 0, from: p.img })));
      expect(inArt.some((v) => v), `layer ${n} paints something`).toBe(true);
      expect(differing(inPage, inArt), `pixels of layer ${n} (${layer.sheets[0]?.url}) that differ`).toBe(0);
    }
  }, 120_000);

  // The lawn's edge and its shade in snow carry the wood floor's own pixels, read at the inset the art assumes. If the
  // page repeats the floor from another corner, a seam shows along the edge.
  it('reads the wood floor from the corner the page repeats it from', () => {
    expect(Number(/\.pixel-garden \.wood \{[^}]*inset: -(\d+)px/.exec(css)?.[1])).toBe(WOOD_INSET);
  });

  it('names only pictures that exist', () => {
    expect(urls.filter((u) => !existsSync(onDisk(u)))).toEqual([]);
  });

  it('places every piece on even px, so none slips at half scale', () => {
    const odd = ground.flatMap((l) =>
      l.kind === 'repeat' ? [] : l.sheets.flatMap((s) => s.pieces.filter((p) => Object.values(p).some((n) => n % 2)).map((p) => `${s.url} ${JSON.stringify(p)}`)),
    );
    expect(odd).toEqual([]);
  });
});
