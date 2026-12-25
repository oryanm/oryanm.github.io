import { describe, expect, it } from 'vitest';
import { hauntOf, planVisit, poseAt, restSpot, scene, toScreen, visitAt, wildlife, WORLD, type SpriteArt, type UV } from '../../garden';
import { extras } from './art.generated';
import { footprints } from './thicket';

const sprites: Readonly<Record<string, SpriteArt>> = extras;
// Tiles of meadow past each of the camp's two open edges, up to the first trees. No wall marks those edges, so an
// animal there looks as if it were in the camp.
const MEADOW = 2;
const inCampOrMeadow = ({ u, v }: UV) => Math.min(u, v) > 0 && Math.max(u, v) < scene.world.size + MEADOW;

describe.each(wildlife.map((s) => [s.id, s] as const))('the painted woods, for the %s,', (_, species) => {
  const haunts = Array.from({ length: 400 }, (_, seed) => hauntOf({ species, seed }, footprints));

  // src/garden/wildlife.test.ts holds a path to its rules in a made-up wood. These ask that the real woods leave room
  // for them, and that the paths they leave keep out of the camp.
  it('leave a path for every seed, and a rest spot in every corner of the world box', () => {
    const quarters = haunts.map((haunt) => {
      const { x, y } = toScreen(restSpot(species, haunt));
      const side = (at: number, size: number) => (at < size / 4 ? 'near' : at > (size * 3) / 4 ? 'far' : 'mid');
      return `${side(x, WORLD.w)} ${side(y, WORLD.h)}`;
    });
    expect(quarters).toEqual(expect.arrayContaining(['near near', 'near far', 'far near', 'far far']));
  });

  it('keep it out of the camp, and out of the meadow past its two open edges, for every seed', () => {
    const trespasses = haunts.map((haunt, seed) => {
      const visit = planVisit(species, haunt, sprites[species.sprite]!.clips, { stayMs: species.stayMs[0], still: false });
      for (let t = 0; t < visit.durationMs; t += 10) {
        const { at } = poseAt(visit, t)!;
        if (inCampOrMeadow(at)) return { seed, t, at };
      }
      return undefined;
    }).filter(Boolean);
    expect(trespasses).toEqual([]);
  });
});

it('each visit of a day is on by the clock until the animal has gone, which is before the next one begins', () => {
  const start = Date.UTC(2026, 11, 11);
  const visits = new Map(
    Array.from({ length: 24 * 60 * 6 }, (_, i) => visitAt(start + i * 10_000)).flatMap((v) => (v ? [[v.startsAt, v] as const] : [])),
  );
  const spans = [...visits.values()].map((v) => {
    const { durationMs } = planVisit(v.species, hauntOf(v, footprints), sprites[v.species.sprite]!.clips, { stayMs: v.stayMs, still: false });
    return { ...v, durationMs };
  });
  expect(spans.length).toBeGreaterThan(280);
  expect(spans.filter(({ startsAt, durationMs }) => visitAt(startsAt + durationMs - 1)?.startsAt !== startsAt)).toEqual([]);
  expect(spans.filter(({ startsAt, durationMs }, i) => startsAt + durationMs > (spans[i + 1]?.startsAt ?? Infinity))).toEqual([]);
});
