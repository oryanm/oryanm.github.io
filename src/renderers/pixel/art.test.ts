import { describe, expect, it } from 'vitest';
import { checkArtSet, wildlife } from '../../garden';
import { ART_PX, art, extras } from './art.generated';

describe('pixel art set', () => {
  it('satisfies the art contract', () => {
    expect(checkArtSet(art)).toEqual([]);
  });

  it('keeps every frame on whole art pixels', () => {
    const off = Object.entries({ ...art, ...extras }).filter(([, a]) => [a.frame.w, a.frame.h, a.pivot.x, a.pivot.y].some((n) => !Number.isInteger(n / ART_PX)));
    expect(off.map(([name]) => name)).toEqual([]);
  });

  it('has every visiting animal, with the clips its species plays', () => {
    const clipsOf = (sprite: string) => Object.keys(Object.entries(extras).find(([name]) => name === sprite)?.[1].clips ?? {});
    const missing = wildlife.flatMap(({ sprite, stride, settle }) =>
      ['idle', ...(stride ? ['walk'] : []), ...(settle ? [settle] : [])].filter((clip) => !clipsOf(sprite).includes(clip)).map((clip) => `${sprite}.${clip}`),
    );
    expect(missing).toEqual([]);
  });
});
