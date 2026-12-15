import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paintGround } from '../../../art/pixel/ground.mjs';
import { decodePNG, decodeWebP, quantize } from '../../../scripts/pixel/lib.mjs';
import { backdrop, bleed } from './art.generated';

type Picture = { w: number; h: number; d: Uint8Array };

const css = readFileSync(new URL('./pixel.css', import.meta.url), 'utf8');
const woodInset = Number(/\.pixel-garden \.wood \{[^}]*inset: -(\d+)px/.exec(css)?.[1]);

async function shipped(url: string): Promise<Picture> {
  const file = url.split('?')[0]!;
  const bytes = readFileSync(new URL(`../../../public${file}`, import.meta.url));
  return file.endsWith('.webp') ? decodeWebP(bytes) : decodePNG(bytes);
}

// The RGB the page shows over the ground's box: the ground laid over the repeated wood floor, as pixel.css places both.
function onFloor(ground: Picture, floor: Picture) {
  const out = new Uint8Array(ground.w * ground.h * 3);
  for (let y = 0; y < ground.h; y++)
    for (let x = 0; x < ground.w; x++) {
      const p = y * ground.w + x;
      const j = (((y + woodInset - bleed.y) % floor.h) * floor.w + ((x + woodInset - bleed.x) % floor.w)) * 4;
      const a = ground.d[p * 4 + 3]!;
      for (let k = 0; k < 3; k++) out[p * 3 + k] = Math.round((ground.d[p * 4 + k]! * a + floor.d[j + k]! * (255 - a)) / 255);
    }
  return out;
}

const same = (a: Uint8Array, b: Uint8Array, p: number) => a[p * 3] === b[p * 3] && a[p * 3 + 1] === b[p * 3 + 1] && a[p * 3 + 2] === b[p * 3 + 2];

describe.each([
  ['day', false, backdrop.ground, backdrop.woodFloor],
  ['snow', true, backdrop.groundSnow, backdrop.woodFloorSnow],
])('the ground by %s', (_, snow, groundUrl, floorUrl) => {
  it('looks as painted over the wood floor', async () => {
    const [ground, floor] = await Promise.all([shipped(groundUrl), shipped(floorUrl)]);
    const [shown, painted] = [onFloor(ground, floor), onFloor(quantize(paintGround(snow)), floor)];
    let differing = 0;
    for (let p = 0; p < ground.w * ground.h; p++) if (!same(shown, painted, p)) differing++;
    expect(differing).toBe(0);
  }, 120_000);

  it('ships no pixel the wood floor under it already shows', async () => {
    const [ground, floor] = await Promise.all([shipped(groundUrl), shipped(floorUrl)]);
    const [shown, bare] = [onFloor(ground, floor), onFloor({ ...ground, d: new Uint8Array(ground.d.length) }, floor)];
    let shownTwice = 0;
    for (let p = 0; p < ground.w * ground.h; p++) if (ground.d[p * 4 + 3] === 255 && same(shown, bare, p)) shownTwice++;
    expect(shownTwice).toBe(0);
  });
});
