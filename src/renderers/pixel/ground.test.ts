import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodePNG, decodeWebP } from '../../../scripts/pixel/lib.mjs';
import { ground } from './ground.generated';

const MOST_PX = 512;
const dir = new URL('../../../public/art/pixel/ground/', import.meta.url);
const onDisk = (url: string) => new URL(`../../../public${url.split('?')[0]}`, import.meta.url);

describe('the ground', () => {
  it(`ships no picture over ${MOST_PX} px a side`, async () => {
    const files = readdirSync(dir);
    expect(files.length).toBeGreaterThan(0);
    const sizes = await Promise.all(
      files.map(async (file) => {
        const bytes = readFileSync(new URL(file, dir));
        const { w, h } = file.endsWith('.webp') ? await decodeWebP(bytes) : decodePNG(bytes);
        return { file, w, h };
      }),
    );
    expect(sizes.filter(({ w, h }) => Math.max(w, h) > MOST_PX)).toEqual([]);
  });

  it('names only pictures that exist', () => {
    const urls = ground.flatMap((l) => (l.kind === 'repeat' ? [l.url, ...l.masks] : l.sheets.map((s) => s.url)));
    expect(urls.filter((u) => !existsSync(onDisk(u)))).toEqual([]);
  });

  it('places every piece on even px, so none slips at half scale', () => {
    const odd = ground.flatMap((l) =>
      l.kind === 'repeat' ? [] : l.sheets.flatMap((s) => s.pieces.filter((p) => [p.x, p.y, p.w, p.h, p.sx, p.sy].some((n) => n % 2)).map((p) => `${s.url} ${JSON.stringify(p)}`)),
    );
    expect(odd).toEqual([]);
  });
});
