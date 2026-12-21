import { describe, expect, it } from 'vitest';
import { hauntOf, planVisit, poseAt, restSpot, scene, toScreen, wildlife, WORLD, type SpriteArt, type UV } from '../../garden';
import { extras } from './art.generated';
import { footprints } from './thicket';

const sprites: Readonly<Record<string, SpriteArt>> = extras;
// Tiles of meadow past each of the camp's two open edges, up to the first trees. No wall marks those edges, so an
// animal there looks as if it were in the camp.
const MEADOW = 2;
const inCampOrMeadow = ({ u, v }: UV) => Math.min(u, v) > 0 && Math.max(u, v) < scene.world.size + MEADOW;

describe('the painted woods', () => {
  // src/garden/wildlife.test.ts holds a path to its rules in a made-up wood. These ask that the real woods leave room
  // for them, and that the paths they leave keep out of the camp.
  it.each(wildlife.map((s) => [s.id, s] as const))('leave the %s a path for every seed, and a rest spot in every corner of the world box', (_, species) => {
    const quarters = Array.from({ length: 400 }, (_, seed) => {
      const { x, y } = toScreen(restSpot(species, hauntOf({ species, seed }, footprints)));
      const side = (at: number, size: number) => (at < size / 4 ? 'near' : at > (size * 3) / 4 ? 'far' : 'mid');
      return `${side(x, WORLD.w)} ${side(y, WORLD.h)}`;
    });
    expect(quarters).toEqual(expect.arrayContaining(['near near', 'near far', 'far near', 'far far']));
  });

  it.each(wildlife.map((s) => [s.id, s] as const))('keep the %s out of the camp, and out of the meadow past its two open edges, for every seed', (_, species) => {
    const trespasses = Array.from({ length: 400 }, (_, seed) => {
      const visit = planVisit(species, hauntOf({ species, seed }, footprints), sprites[species.sprite]!.clips, { stayMs: species.stayMs[0], still: false });
      for (let t = 0; t < visit.durationMs; t += 10) {
        const { at } = poseAt(visit, t)!;
        if (inCampOrMeadow(at)) return { seed, t, at };
      }
      return undefined;
    }).filter(Boolean);
    expect(trespasses).toEqual([]);
  });
});
