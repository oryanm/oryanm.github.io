import { toGrid, toScreen, WORLD, type UV } from './space';
import { world } from './world';

// Animals that visit the garden. They are not garden objects: nothing about them is saved, dragged or linked.

// Every wait and length of a visit, in ms. A range is [least, most].
const TIMING = {
  stretch: 180_000, // one visit comes in each stretch of this length
  start: [0, 100_000], // how far into its stretch a visit begins; the rest of the stretch is longer than any visit
  stay: [20_000, 45_000], // how long an animal rests, rounded to whole loops of its idle clip
  moving: 30_000, // more than any animal's walks and settling take, on top of its stay
  fade: 900,
} as const;

// Where an animal may go. Distances are in tiles unless marked px.
export const ROAM = {
  camp: 0.1, // clear of the camp's square
  meadow: 2, // past each of the camp's two open edges, the meadow up to the first trees: it reads as part of the camp
  edge: 64, // px inside the world box, the part of the forest that a 1920x1080 window shows
  wall: 0.35, // clear of a wall's line
  tree: 0.35, // clear of the middle of a live tree's foot
  berth: 0.1, // clear of the edge of each footprint
  loops: [3, 4, 5, 6], // how many loops of the walk clip a walk may take, unless its species names its own
  near: 2.5, // how far from the place it heads for it may rest, along each axis
  looks: 200, // rest spots looked at there before it heads for another place
  places: 50, // places tried before giving up
} as const;

// A walk heads toward +u or +v by whole loops of the walk clip, so it ends on the frame it began.
type Walk = Readonly<{ walk: 'u' | 'v'; loops: number }>;
export type Step = 'rest' | Walk;

export type Haunt = Readonly<{
  id: string;
  from: UV;
  steps: readonly Step[]; // exactly one 'rest'
  lift?: number; // px it is drawn above its ground point, as a bird on a branch
}>;

// Sprites are drawn with the nose to +v and mirrored for +u.
export type Species = Readonly<{
  id: string;
  label: string;
  sprite: string;
  stride?: number; // tiles one loop of the walk clip covers; absent for an animal that never walks
  loops?: readonly number[]; // how many loops of the walk clip a walk may take, in place of ROAM's
  // The clip that takes it from standing to resting, played backwards to get up. Its first frame is the pose the walk
  // clip begins on, and its last is the idle clip's first.
  settle?: string;
  stayMs: readonly [number, number];
}>;

export const wildlife: readonly Species[] = [
  { id: 'fox', label: 'fox', sprite: 'fox', stride: 0.625, settle: 'sit', stayMs: TIMING.stay },
  { id: 'deer', label: 'deer', sprite: 'deer', stride: 0.875, settle: 'lower', stayMs: TIMING.stay },
  { id: 'bunny', label: 'bunny', sprite: 'bunny', stride: 0.75, stayMs: TIMING.stay },
  { id: 'beaver', label: 'beaver', sprite: 'beaver', stride: 0.375, loops: [5, 7, 8, 10], settle: 'sit', stayMs: TIMING.stay },
  { id: 'boar', label: 'boar', sprite: 'boar', stride: 0.6875, settle: 'stand', stayMs: TIMING.stay },
  { id: 'raccoon', label: 'raccoon', sprite: 'raccoon', stride: 0.4375, loops: [5, 6, 7, 9], stayMs: TIMING.stay },
  { id: 'wolf', label: 'wolf', sprite: 'wolf', stride: 1, settle: 'stand', stayMs: TIMING.stay },
  { id: 'bear', label: 'bear', sprite: 'bear', stride: 0.875, settle: 'stand', stayMs: TIMING.stay },
  { id: 'squirrel', label: 'squirrel', sprite: 'squirrel', stride: 0.75, settle: 'sit', stayMs: TIMING.stay },
];

// A round patch of ground that something stands on, so an animal may not.
export type Footprint = Readonly<{ at: UV; radius: number }>;

type Rng = () => number; // from 0 up to 1

type Box = Readonly<{ u0: number; v0: number; u1: number; v1: number }>;
const span = (a: UV, b: UV): Box => ({ u0: Math.min(a.u, b.u), v0: Math.min(a.v, b.v), u1: Math.max(a.u, b.u), v1: Math.max(a.v, b.v) });
const gap = (a: Box, b: Box) => Math.hypot(Math.max(0, a.u0 - b.u1, b.u0 - a.u1), Math.max(0, a.v0 - b.v1, b.v0 - a.v1));

// What the core itself puts in an animal's way, and how far clear of it to keep.
// No wall marks the camp's two front edges, so its meadow counts as the camp.
const camp = { box: span({ u: 0, v: 0 }, { u: world.size + ROAM.meadow, v: world.size + ROAM.meadow }), clear: ROAM.camp };
const standing: readonly Readonly<{ box: Box; clear: number }>[] = [
  camp,
  ...world.walls.map(({ from, to }) => ({ box: span(from, to), clear: ROAM.wall })),
  ...world.forest.trees.map((at) => ({ box: span(at, at), clear: ROAM.tree })),
];

// A short path through the forest round the camp: a walk in, a rest and a walk out. Each walk runs along one axis, so its
// whole way is checked as one box. The animal heads for a place drawn evenly from the forest, and rests at the first spot
// looked at near there that has a clear way in and out. Most spots with room for that are near the camp, so a rest spot
// drawn evenly, with no place to head for, would leave the deep wood nearly empty. The haunt is named after its rest spot.
export function wander({ id, stride, loops: counts = ROAM.loops }: Species, rng: Rng, inTheWay: readonly Footprint[]): Haunt {
  const between = (least: number, most: number) => least + rng() * (most - least);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const blocks = [...standing, ...inTheWay.map(({ at, radius }) => ({ box: span(at, at), clear: radius + ROAM.berth }))];
  const isInside = (p: UV) => {
    const { x, y } = toScreen(p);
    return x >= ROAM.edge && x <= WORLD.w - ROAM.edge && y >= ROAM.edge && y <= WORLD.h - ROAM.edge;
  };
  const walks: readonly Walk[] = (['u', 'v'] as const).flatMap((walk) => counts.map((loops) => ({ walk, loops })));
  const longest = Math.max(...counts) * (stride ?? 0);

  for (let n = 0; n < ROAM.places; n++) {
    const place = toGrid({ x: between(ROAM.edge, WORLD.w - ROAM.edge), y: between(ROAM.edge, WORLD.h - ROAM.edge) });
    if (gap(span(place, place), camp.box) < camp.clear) continue;
    const reach = span({ u: place.u - ROAM.near - longest, v: place.v - ROAM.near - longest }, { u: place.u + ROAM.near + longest, v: place.v + ROAM.near + longest });
    const nearby = blocks.filter(({ box, clear }) => gap(reach, box) < clear);
    const isClear = (a: UV, b: UV) => {
      const way = span(a, b);
      return isInside(a) && isInside(b) && nearby.every(({ box, clear }) => gap(way, box) >= clear);
    };
    for (let look = 0; look < ROAM.looks; look++) {
      const spot = { u: place.u + between(-ROAM.near, ROAM.near), v: place.v + between(-ROAM.near, ROAM.near) };
      if (!isClear(spot, spot)) continue;
      const name = `${spot.u.toFixed(1)},${spot.v.toFixed(1)}`;
      if (stride === undefined) return { id: name, from: spot, steps: ['rest'] };
      const far = ({ walk, loops }: Walk, way: 1 | -1) => ({ ...spot, [walk]: spot[walk] + way * loops * stride });
      const into = walks.filter((w) => isClear(far(w, -1), spot));
      const out = walks.filter((w) => isClear(spot, far(w, 1)));
      if (!into.length || !out.length) continue;
      const first = pick(into);
      return { id: name, from: far(first, -1), steps: [first, 'rest', pick(out)] };
    }
  }
  throw new Error(`no clear path for a ${id} near any of ${ROAM.places} places`);
}

// The seed stands for the path: with the same things in the way, it gives the same one every time.
export type Visitor = Readonly<{ species: Species; seed: number }>;

export const hauntOf = ({ species, seed }: Visitor, inTheWay: readonly Footprint[]): Haunt => wander(species, seeded(seed), inTheWay);

// mulberry32
function seeded(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

type Beat = Readonly<{
  clip: string;
  frames: number;
  frameMs: number;
  start: number;
  end: number;
  from: UV;
  to: UV;
  mirror: boolean;
  backwards: boolean;
}>;

export type Visit = Readonly<{ beats: readonly Beat[]; durationMs: number; fadeMs: number }>;
export type Pose = Readonly<{ at: UV; clip: string; frame: number; mirror: boolean; opacity: number }>;

type ClipTiming = Readonly<{ frames: number; frameMs: number }>;

// Where a walk from `at` ends.
function walked({ id, stride }: Species, at: UV, { walk, loops }: Walk): UV {
  if (stride === undefined) throw new Error(`${id} has a walk step and no stride`);
  return { ...at, [walk]: at[walk] + loops * stride };
}

export function restSpot(species: Species, haunt: Haunt): UV {
  let at = haunt.from;
  for (const step of haunt.steps) {
    if (step === 'rest') break;
    at = walked(species, at, step);
  }
  return at;
}

// The whole visit as beats, back to back from 0. `still` is for reduced motion: one held frame at the rest spot.
export function planVisit(species: Species, haunt: Haunt, clips: Readonly<Record<string, ClipTiming>>, { stayMs, still }: Readonly<{ stayMs: number; still: boolean }>): Visit {
  const beats: Beat[] = [];
  let at = still ? restSpot(species, haunt) : haunt.from;
  let mirror = false;
  let now = 0;
  const add = (clip: string, { frames, frameMs }: ClipTiming, loops: number, to = at, backwards = false) => {
    // Backwards, a clip stops a frame short: its first frame is the pose the next walk begins on.
    const end = now + (loops * frames - (backwards ? 1 : 0)) * frameMs;
    beats.push({ clip, frames, frameMs, start: now, end, from: at, to, mirror, backwards });
    at = to;
    now = end;
  };
  const timing = (clip: string): ClipTiming => {
    const c = clips[clip];
    if (!c) throw new Error(`${species.id} has no ${clip} clip`);
    return c;
  };

  for (const step of haunt.steps) {
    if (step !== 'rest') {
      mirror = step.walk === 'u';
      if (!still) add('walk', timing('walk'), step.loops, walked(species, at, step));
      continue;
    }
    if (still) {
      add('idle', { frames: 1, frameMs: stayMs }, 1);
      break;
    }
    const { settle } = species;
    const idle = timing('idle');
    if (settle) add(settle, timing(settle), 1);
    // whole loops, so it gets up from the frame it settled into
    add('idle', idle, Math.max(1, Math.round(stayMs / (idle.frames * idle.frameMs))));
    if (settle) add(settle, timing(settle), 1, at, true);
  }
  return { beats, durationMs: now, fadeMs: TIMING.fade };
}

// What to draw `t` ms into a visit, or undefined when it has not begun or is over. The animal moves only when its frame
// changes, so its feet do not slide. `joined` is how far into the visit the page joined it, and the animal fades in from
// there.
export function poseAt({ beats, durationMs, fadeMs }: Visit, t: number, joined = 0): Pose | undefined {
  const beat = t < 0 ? undefined : beats.find((b) => t < b.end);
  if (!beat) return undefined;
  const { clip, frames, frameMs, start, end, from, to, mirror, backwards } = beat;
  const step = Math.floor((t - start) / frameMs);
  const done = (step * frameMs) / (end - start);
  const frame = step % frames;
  return {
    at: { u: from.u + (to.u - from.u) * done, v: from.v + (to.v - from.v) * done },
    clip,
    frame: backwards ? frames - 1 - frame : frame,
    mirror,
    opacity: Math.min(1, (t - joined) / fadeMs, (durationMs - t) / fadeMs),
  };
}

const SEEDS = 100_000;
const anySeed = (rng: Rng) => Math.floor(rng() * SEEDS);

// Any animal, on a path of its own.
export const anyVisitor = (rng: Rng): Visitor => ({ species: wildlife[Math.floor(rng() * wildlife.length)]!, seed: anySeed(rng) });

// The visit that is on at `now`, in ms since 1970, worked out from `now` alone, so every page shows the same animal at the
// same moment. The art's clips set a visit's exact length, which is not known here, so it may be over a little sooner.
export function visitAt(now: number): (Visitor & Readonly<{ startsAt: number; stayMs: number }>) | undefined {
  const stretch = Math.floor(now / TIMING.stretch);
  const rng = seeded(stretch);
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const visitor = anyVisitor(rng);
  const startsAt = stretch * TIMING.stretch + between(TIMING.start);
  const stayMs = between(visitor.species.stayMs);
  return now >= startsAt && now < startsAt + stayMs + TIMING.moving ? { ...visitor, startsAt, stayMs } : undefined;
}

// ?visit=fox brings a fox on a fresh path, and ?visit=fox:7 on the path of seed 7.
export function parseVisit(search: string, rng: Rng): Visitor | undefined {
  const [, id, seed] = /^(\w+)(?::(\d{1,9}))?$/.exec(new URLSearchParams(search).get('visit') ?? '') ?? [];
  const species = wildlife.find((s) => s.id === id);
  return species && { species, seed: seed === undefined ? anySeed(rng) : Number(seed) };
}
