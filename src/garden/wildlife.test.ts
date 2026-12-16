import { describe, expect, it } from 'vitest';
import { scene } from './definition';
import { inPolygon } from './space';
import { nextVisit, parseVisit, planVisit, poseAt, restSpot, visitors, wildlife, type Haunt, type Pose, type Species } from './wildlife';

// A made-up badger that walks in along u, sits down, gets up and leaves along v. One walk loop is 4 frames and 1 tile.
const sett: Haunt = { id: 'sett', from: { u: 2, v: 5 }, steps: [{ walk: 'u', loops: 2 }, 'rest', { walk: 'v', loops: 1 }] };
const badger: Species = { id: 'badger', label: 'badger', sprite: 'badger', stride: 1, settle: 'sit', stayMs: [1000, 2000], haunts: [sett] };
const clips = { idle: { frames: 2, frameMs: 500 }, walk: { frames: 4, frameMs: 100 }, sit: { frames: 3, frameMs: 100 } };
const WALK_IN = 800;
const SIT = 300;
const STAY = 2000;
const WALK_OUT = 400;
const GET_UP = 200;
const LEAVES = WALK_IN + SIT + STAY + GET_UP + WALK_OUT;

const visit = planVisit(badger, sett, clips, { stayMs: STAY, still: false });
const pose = (t: number): Pose => poseAt(visit, t)!;

const foxClips = { idle: { frames: 60, frameMs: 100 }, walk: { frames: 16, frameMs: 60 }, sit: { frames: 14, frameMs: 70 } };
const named = visitors.map((v) => [`${v.species.id}:${v.haunt.id}`, v] as const);

describe('a visit', () => {
  it('plays walk, settle, rest, settle backwards to the frame before the walk pose, walk', () => {
    const played: string[] = [];
    for (let t = 0; t < LEAVES; t += 50) {
      const { clip, frame } = pose(t);
      if (played.at(-1) !== `${clip} ${frame}`) played.push(`${clip} ${frame}`);
    }
    const walk = ['walk 0', 'walk 1', 'walk 2', 'walk 3'];
    expect(played).toEqual([...walk, ...walk, 'sit 0', 'sit 1', 'sit 2', 'idle 0', 'idle 1', 'idle 0', 'idle 1', 'sit 2', 'sit 1', ...walk]);
  });

  it('moves a walk by a share of its stride on each new frame, and not between frames', () => {
    expect([0, 99, 100, 199, 200, 700, 799].map((t) => pose(t).at)).toEqual([2, 2, 2.25, 2.25, 2.5, 3.75, 3.75].map((u) => ({ u, v: 5 })));
  });

  it('rests where the walk in ends and leaves from there', () => {
    for (const t of [WALK_IN, WALK_IN + SIT, WALK_IN + SIT + STAY, LEAVES - WALK_OUT]) expect(pose(t).at).toEqual({ u: 4, v: 5 });
    expect(pose(LEAVES - 1).at).toEqual({ u: 4, v: 5.75 });
    expect(restSpot({ species: badger, haunt: sett })).toEqual({ u: 4, v: 5 });
  });

  it('is mirrored while it heads toward +u and while it rests after that', () => {
    expect([0, WALK_IN, WALK_IN + SIT + STAY, LEAVES - WALK_OUT].map((t) => pose(t).mirror)).toEqual([true, true, true, false]);
  });

  it('fades in from nothing and out to nothing', () => {
    expect(pose(0).opacity).toBe(0);
    expect(pose(visit.fadeMs / 2).opacity).toBeCloseTo(0.5);
    expect(pose(LEAVES / 2).opacity).toBe(1);
    expect(pose(LEAVES - visit.fadeMs / 2).opacity).toBeCloseTo(0.5);
    expect(pose(LEAVES - 1).opacity).toBeLessThan(0.01);
  });

  it('shows nothing before it begins or after it is over', () => {
    expect(poseAt(visit, -1)).toBeUndefined();
    expect(poseAt(visit, LEAVES - 1)).toBeDefined();
    expect(poseAt(visit, LEAVES)).toBeUndefined();
    expect(poseAt(visit, LEAVES + 10_000)).toBeUndefined();
  });

  it('rests for whole idle loops, so it gets up from the frame it settled into', () => {
    const uneven = planVisit(badger, sett, clips, { stayMs: 2300, still: false });
    expect(uneven.durationMs).toBe(LEAVES);
  });

  it('held still, is one frame at the rest spot for the whole stay, with the fades', () => {
    const still = planVisit(badger, sett, clips, { stayMs: 5000, still: true });
    for (const t of [0, 1, 700, 2500, 4999]) expect(poseAt(still, t)).toMatchObject({ at: { u: 4, v: 5 }, clip: 'idle', frame: 0, mirror: true });
    expect([0, still.fadeMs / 2, 2500, 5000 - still.fadeMs / 2].map((t) => poseAt(still, t)!.opacity)).toEqual([0, 0.5, 1, 0.5]);
    expect(poseAt(still, 5000)).toBeUndefined();
  });

  it('refuses a walk with no stride, and a clip the art does not have', () => {
    expect(() => planVisit({ ...badger, stride: undefined }, sett, clips, { stayMs: STAY, still: false })).toThrow(/badger.*stride/);
    expect(() => planVisit({ ...badger, settle: 'curl' }, sett, clips, { stayMs: STAY, still: false })).toThrow(/badger.*curl/);
  });
});

describe('the wildlife table', () => {
  it.each(named)('%s rests exactly once', (_, { haunt }) => {
    expect(haunt.steps.filter((s) => s === 'rest')).toHaveLength(1);
  });

  it.each(named)('%s rests clear of every feature', (_, visitor) => {
    const at = restSpot(visitor);
    expect(scene.featureIds.filter((f) => inPolygon(at, scene.features[f].polygon))).toEqual([]);
  });

  it.each(named)('%s never jumps: it moves by at most one walk frame at a time', (_, { species, haunt }) => {
    const steps = new Set<string>();
    const v = planVisit(species, haunt, foxClips, { stayMs: species.stayMs[0], still: false });
    for (let t = 1; t < v.durationMs; t++) {
      const [a, b] = [poseAt(v, t - 1)!.at, poseAt(v, t)!.at];
      steps.add((b.u - a.u + b.v - a.v).toFixed(4));
    }
    expect([...steps].sort()).toEqual(['0.0000', (species.stride! / foxClips.walk.frames).toFixed(4)]);
  });

  it('gives every haunt of a species its own id', () => {
    for (const s of wildlife) expect(new Set(s.haunts.map((h) => h.id)).size).toBe(s.haunts.length);
  });
});

describe('nextVisit', () => {
  const rolls = [0, 0.25, 0.5, 0.75, 1 - Number.EPSILON];

  it.each([
    [true, 60_000, 180_000],
    [false, 120_000, 360_000],
  ])('first=%s waits from %i to %i ms and keeps the fox for 20 to 45 s', (first, least, most) => {
    for (const roll of rolls) {
      const next = nextVisit(() => roll, first);
      expect(visitors).toContainEqual({ species: next.species, haunt: next.haunt });
      expect(next.afterMs).toBeCloseTo(least + roll * (most - least));
      expect(next.stayMs).toBeCloseTo(20_000 + roll * 25_000);
    }
  });

  it('can choose every haunt', () => {
    const chosen = new Set(Array.from({ length: 100 }, (_, i) => nextVisit(() => i / 100, true).haunt));
    expect(chosen.size).toBe(visitors.length);
  });
});

describe('parseVisit', () => {
  it('reads a species, at its first haunt, or a species and a haunt', () => {
    const [first, second] = wildlife[0]!.haunts;
    expect(parseVisit('?visit=fox')?.haunt).toBe(first);
    expect(parseVisit(`?time=night&visit=fox:${second!.id}`)?.haunt).toBe(second);
  });

  it.each(['', '?visit=', '?visit=heron', '?visit=fox:', '?visit=fox:moon', '?visit=:left-gap', '?visit=fox:left-gap:x'])('takes %j as no visit', (search) => {
    expect(parseVisit(search)).toBeUndefined();
  });
});
