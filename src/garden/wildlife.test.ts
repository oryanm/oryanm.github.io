import { describe, expect, it } from 'vitest';
import { toScreen, WORLD, type UV } from './space';
import { hauntOf, parseVisit, planVisit, poseAt, restSpot, ROAM, visitAt, wildlife, type Footprint, type Haunt, type Pose, type Species } from './wildlife';
import { world } from './world';

// A made-up badger that walks in along u, sits down, gets up and leaves along v. One walk loop is 4 frames and 1 tile.
const sett: Haunt = { id: 'sett', from: { u: 2, v: 5 }, steps: [{ walk: 'u', loops: 2 }, 'rest', { walk: 'v', loops: 1 }] };
const badger: Species = { id: 'badger', label: 'badger', sprite: 'badger', stride: 1, settle: 'sit', stayMs: [1000, 2000] };
const clips = { idle: { frames: 2, frameMs: 500 }, walk: { frames: 4, frameMs: 100 }, sit: { frames: 3, frameMs: 100 } };
const WALK_IN = 800;
const SIT = 300;
const STAY = 2000;
const WALK_OUT = 400;
const GET_UP = 200;
const LEAVES = WALK_IN + SIT + STAY + GET_UP + WALK_OUT;

const visit = planVisit(badger, sett, clips, { stayMs: STAY, still: false });
const pose = (t: number): Pose => poseAt(visit, t)!;

// The clip timings of each species' art, as the file named after it in art/pixel gives them.
const artClips: Readonly<Record<string, Parameters<typeof planVisit>[2]>> = {
  fox: { idle: { frames: 60, frameMs: 100 }, walk: { frames: 16, frameMs: 60 }, sit: { frames: 14, frameMs: 70 } },
  deer: { idle: { frames: 58, frameMs: 100 }, walk: { frames: 20, frameMs: 60 }, lower: { frames: 19, frameMs: 60 } },
  bunny: { idle: { frames: 60, frameMs: 100 }, walk: { frames: 12, frameMs: 50 } },
  beaver: { idle: { frames: 69, frameMs: 100 }, walk: { frames: 16, frameMs: 70 }, sit: { frames: 18, frameMs: 70 } },
  boar: { idle: { frames: 70, frameMs: 100 }, walk: { frames: 16, frameMs: 60 }, stand: { frames: 8, frameMs: 60 } },
  raccoon: { idle: { frames: 66, frameMs: 100 }, walk: { frames: 16, frameMs: 65 } },
  wolf: { idle: { frames: 70, frameMs: 100 }, walk: { frames: 16, frameMs: 70 }, stand: { frames: 10, frameMs: 70 } },
  bear: { idle: { frames: 70, frameMs: 100 }, walk: { frames: 20, frameMs: 70 }, stand: { frames: 12, frameMs: 70 } },
  squirrel: { idle: { frames: 70, frameMs: 100 }, walk: { frames: 12, frameMs: 60 }, sit: { frames: 17, frameMs: 70 } },
};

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
    expect(restSpot(badger, sett)).toEqual({ u: 4, v: 5 });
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

  it('fades in where a page joins it part-way', () => {
    const joined = WALK_IN + SIT;
    const seen = (after: number) => poseAt(visit, joined + after, joined)!;
    expect(seen(0)).toEqual({ ...pose(joined), opacity: 0 });
    expect(seen(visit.fadeMs / 2).opacity).toBeCloseTo(0.5);
    expect(seen(visit.fadeMs).opacity).toBe(1);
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

  it('with no settle clip, lands from its walk straight into its rest and leaves from it straight into a walk', () => {
    const hopper = planVisit({ ...badger, settle: undefined }, sett, clips, { stayMs: STAY, still: false });
    const played: string[] = [];
    for (let t = 0; t < hopper.durationMs; t += 50) {
      const { clip, frame } = poseAt(hopper, t)!;
      if (played.at(-1) !== `${clip} ${frame}`) played.push(`${clip} ${frame}`);
    }
    const walk = ['walk 0', 'walk 1', 'walk 2', 'walk 3'];
    expect(played).toEqual([...walk, ...walk, 'idle 0', 'idle 1', 'idle 0', 'idle 1', ...walk]);
    expect(poseAt(hopper, WALK_IN)!.at).toEqual({ u: 4, v: 5 });
  });

  it('refuses a walk with no stride, and a clip the art does not have', () => {
    expect(() => planVisit({ ...badger, stride: undefined }, sett, clips, { stayMs: STAY, still: false })).toThrow(/badger.*stride/);
    expect(() => planVisit({ ...badger, settle: 'curl' }, sett, clips, { stayMs: STAY, still: false })).toThrow(/badger.*curl/);
  });
});

describe.each(wildlife)('a path through the forest for the $id', (animal) => {
  const animalClips = artClips[animal.id]!;
  // A made-up wood: a thing half a tile wide every 1.7 tiles over the whole world box.
  const wood: Footprint[] = [];
  for (let u = -20; u <= 48; u += 1.7) for (let v = -20; v <= 48; v += 1.7) wood.push({ at: { u, v }, radius: 0.25 });

  const paths = Array.from({ length: 300 }, (_, seed) => {
    const haunt = hauntOf({ species: animal, seed }, wood);
    const visit = planVisit(animal, haunt, animalClips, { stayMs: 6000, still: false });
    // Each place it stands, once: it holds one for a whole walk frame, and for its whole rest.
    const stood: UV[] = [];
    for (let t = 0; t < visit.durationMs; t += 10) {
      const { at } = poseAt(visit, t)!;
      const last = stood.at(-1);
      if (at.u !== last?.u || at.v !== last.v) stood.push(at);
    }
    return { seed, haunt, stood };
  });
  const everywhere = paths.flatMap(({ seed, stood }) => stood.map((at) => ({ seed, at })));
  const apart = (a: UV, b: UV) => Math.hypot(a.u - b.u, a.v - b.v);
  const FLOAT = 1e-9;

  it('is never inside the camp, nor in the meadow past its two open edges, nor within its margin', () => {
    const inCamp = ({ at: { u, v } }: { at: UV }) => Math.min(u, v) > -ROAM.camp + FLOAT && Math.max(u, v) < world.size + ROAM.meadow + ROAM.camp - FLOAT;
    expect(everywhere.filter(inCamp)).toEqual([]);
  });

  it('stays in the part of the forest that a desktop window shows', () => {
    const isOut = ({ at }: { at: UV }) => {
      const { x, y } = toScreen(at);
      return Math.min(x, y, WORLD.w - x, WORLD.h - y) < ROAM.edge - FLOAT;
    };
    expect(everywhere.filter(isOut)).toEqual([]);
  });

  it('keeps off the walls, the live trees and whatever is in its way', () => {
    const along = (a: UV, b: UV) => Array.from({ length: 21 }, (_, k) => ({ u: a.u + ((b.u - a.u) * k) / 20, v: a.v + ((b.v - a.v) * k) / 20 }));
    const things = [
      ...world.walls.flatMap(({ from, to }) => along(from, to)).map((at) => ({ at, clear: ROAM.wall })),
      ...world.forest.trees.map((at) => ({ at, clear: ROAM.tree })),
      ...wood.map(({ at, radius }) => ({ at, clear: radius + ROAM.berth })),
    ];
    const hits = paths.flatMap(({ seed, stood }) => {
      const near = things.filter(({ at }) => apart(at, stood[0]!) < 10);
      return stood.filter((at) => near.some((thing) => apart(at, thing.at) < thing.clear - FLOAT)).map((at) => ({ seed, at }));
    });
    expect(hits).toEqual([]);
  });

  it('is a short walk in, one rest and a short walk out', () => {
    const short = { walk: expect.stringMatching(/^[uv]$/), loops: expect.toSatisfy((n: number) => (animal.loops ?? ROAM.loops).includes(n)) };
    for (const { haunt } of paths) expect(haunt.steps).toEqual([short, 'rest', short]);
  });

  it('never jumps: it moves by at most one walk frame at a time', () => {
    const frame = animal.stride! / animalClips.walk!.frames;
    const steps = paths.flatMap(({ stood }) => stood.slice(1).map((b, k) => b.u - stood[k]!.u + b.v - stood[k]!.v));
    expect(steps.filter((step) => Math.abs(step) > FLOAT && Math.abs(step - frame) > FLOAT)).toEqual([]);
    expect(steps.some((step) => Math.abs(step - frame) <= FLOAT)).toBe(true);
  });

  it('is the same every time for one seed, and rests on every side of the camp over many', () => {
    for (const { seed, haunt } of paths.slice(0, 20)) expect(hauntOf({ species: animal, seed }, wood)).toEqual(haunt);
    const sides = paths.map(({ haunt }) => {
      const { u, v } = restSpot(animal, haunt);
      return `${u < 0 ? 'before' : u > world.size ? 'past' : 'along'} ${v < 0 ? 'before' : v > world.size ? 'past' : 'along'}`;
    });
    expect(sides).toEqual(expect.arrayContaining(['along before', 'along past', 'before along', 'past along']));
  });

  it('is a rest alone for an animal that never walks', () => {
    expect(hauntOf({ species: { ...animal, stride: undefined }, seed: 1 }, wood).steps).toEqual(['rest']);
  });

  it('is refused when there is no room for one', () => {
    expect(() => hauntOf({ species: animal, seed: 1 }, [{ at: { u: 12, v: 12 }, radius: 100 }])).toThrow(new RegExp(`no clear path for a ${animal.id}`));
  });
});

describe('visitAt', () => {
  const MINUTE = 60_000;
  const noon = Date.UTC(2026, 11, 11, 12);
  const visits = new Map<number, { visit: NonNullable<ReturnType<typeof visitAt>>; seconds: number[] }>();
  for (let t = noon; t < noon + 30 * 24 * 60 * MINUTE; t += 1000) {
    const visit = visitAt(t);
    if (!visit) continue;
    if (!visits.has(visit.startsAt)) visits.set(visit.startsAt, { visit, seconds: [] });
    visits.get(visit.startsAt)!.seconds.push(t);
  }
  const all = [...visits.values()];

  it('has one visit about every five minutes, and never two less than 2.5 minutes apart', () => {
    expect(all.length).toBeGreaterThan(8630);
    const waits = all.slice(1).map(({ visit }, i) => visit.startsAt - all[i]!.visit.startsAt);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(2.5 * MINUTE);
    expect(Math.max(...waits)).toBeLessThanOrEqual(7.5 * MINUTE);
  });

  it('gives the same visit whenever it is asked during one, which stays 20 to 45 s', () => {
    for (const { visit, seconds } of all.slice(1, 200)) {
      expect(visit.stayMs).toBeGreaterThanOrEqual(20_000);
      expect(visit.stayMs).toBeLessThanOrEqual(45_000);
      expect(visitAt(seconds[0]!)).toEqual(visitAt(seconds.at(-1)!));
    }
  });

  it('brings each animal about as often as any other', () => {
    for (const { id } of wildlife) {
      const share = all.filter(({ visit }) => visit.species.id === id).length / all.length;
      expect(Math.abs(share * wildlife.length - 1), id).toBeLessThan(0.1);
    }
  });

  it('gives nearly every visit of a day a path of its own', () => {
    expect(new Set(all.slice(0, 288).map(({ visit }) => visit.seed)).size).toBeGreaterThan(280);
  });
});

describe('parseVisit', () => {
  const half = () => 0.5;

  it('reads a species and a seed, or a species alone with a fresh seed', () => {
    for (const species of wildlife) {
      expect(parseVisit(`?time=night&visit=${species.id}:7`, half)).toEqual({ species, seed: 7 });
      expect(parseVisit(`?visit=${species.id}:0`, half)).toEqual({ species, seed: 0 });
      expect(parseVisit(`?visit=${species.id}`, half)).toEqual({ species, seed: 50_000 });
    }
  });

  it.each(['', '?visit=', '?visit=heron', '?visit=heron:7', '?visit=fox:', '?visit=fox:left-gap', '?visit=fox:-1', '?visit=fox:1.5', '?visit=:7', '?visit=fox:7:x'])('takes %j as no visit', (search) => {
    expect(parseVisit(search, half)).toBeUndefined();
  });
});
