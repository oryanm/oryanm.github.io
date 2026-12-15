import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodePNG, decodeWebP } from '../../../scripts/pixel/lib.mjs';
import { ground } from './ground.generated';

const MOST_PX = 512;
const dir = new URL('../../../public/art/pixel/ground/', import.meta.url);
const onDisk = (url: string) => new URL(`../../../public${url.split('?')[0]}`, import.meta.url);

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
