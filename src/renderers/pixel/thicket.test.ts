import { describe, expect, it } from 'vitest';
import { hauntOf, restSpot, toScreen, wildlife, WORLD } from '../../garden';
import { footprints } from './thicket';

describe('the painted woods', () => {
  // src/garden/wildlife.test.ts holds a path to its rules. This asks only that the real woods leave room for them.
  it.each(wildlife.map((s) => [s.id, s] as const))('leave the %s a path for every seed, and a rest spot in every corner of the world box', (_, species) => {
    const quarters = Array.from({ length: 400 }, (_, seed) => {
      const { x, y } = toScreen(restSpot(species, hauntOf({ species, seed }, footprints)));
      const side = (at: number, size: number) => (at < size / 4 ? 'near' : at > (size * 3) / 4 ? 'far' : 'mid');
      return `${side(x, WORLD.w)} ${side(y, WORLD.h)}`;
    });
    expect(quarters).toEqual(expect.arrayContaining(['near near', 'near far', 'far near', 'far far']));
  });
});
