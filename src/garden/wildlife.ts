import type { UV } from './space';

// Animals that visit the garden. They are not garden objects: nothing about them is saved, dragged or linked.

// Every wait and length of a visit, in ms. A range is [least, most].
const TIMING = {
  first: [60_000, 180_000], // from the page's start to the first visitor
  gap: [120_000, 360_000], // from one visitor's leaving to the next one's arrival
  foxStay: [20_000, 45_000], // rounded to whole loops of its idle clip
  fade: 900,
} as const;

// A walk heads toward +u or +v by whole loops of the walk clip, so it ends on the frame it began.
export type Step = 'rest' | Readonly<{ walk: 'u' | 'v'; loops: number }>;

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
  // The clip that takes it from standing to resting, played backwards to get up. Its first frame is the pose the walk
  // clip begins on, and its last is the idle clip's first.
  settle?: string;
  stayMs: readonly [number, number];
  haunts: readonly Haunt[];
}>;

export const wildlife: readonly Species[] = [
  {
    id: 'fox',
    label: 'fox',
    sprite: 'fox',
    stride: 0.625,
    settle: 'sit',
    stayMs: TIMING.foxStay,
    haunts: [
      // in past the far end of the left wall, in front of the boulder there, and out under the front trees
      { id: 'left-gap', from: { u: -2.7, v: 24.1 }, steps: [{ walk: 'u', loops: 6 }, 'rest', { walk: 'v', loops: 7 }] },
      // in through the gap in the right wall, and out past the right edge
      { id: 'right-gap', from: { u: 21.6, v: -2.2 }, steps: [{ walk: 'v', loops: 5 }, 'rest', { walk: 'u', loops: 8 }] },
      // in through the same gap and far across the camp, and out under the trees on the right. The one a phone shows: at
      // 390 px wide the others are off the sides.
      { id: 'clearing', from: { u: 21.35, v: -2.2 }, steps: [{ walk: 'v', loops: 22 }, 'rest', { walk: 'u', loops: 8 }] },
    ],
  },
];

export type Visitor = Readonly<{ species: Species; haunt: Haunt }>;

// Every species at every haunt, in table order.
export const visitors: readonly Visitor[] = wildlife.flatMap((species) => species.haunts.map((haunt) => ({ species, haunt })));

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
function walked({ id, stride }: Species, at: UV, { walk, loops }: Exclude<Step, 'rest'>): UV {
  if (stride === undefined) throw new Error(`${id} has a walk step and no stride`);
  return { ...at, [walk]: at[walk] + loops * stride };
}

export function restSpot({ species, haunt }: Visitor): UV {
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
  let at = still ? restSpot({ species, haunt }) : haunt.from;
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
// changes, so its feet do not slide.
export function poseAt({ beats, durationMs, fadeMs }: Visit, t: number): Pose | undefined {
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
    opacity: Math.min(1, t / fadeMs, (durationMs - t) / fadeMs),
  };
}

// Who comes next, how long until then and how long it rests. `rng` returns a number from 0 up to 1.
export function nextVisit(rng: () => number, first: boolean): Visitor & Readonly<{ afterMs: number; stayMs: number }> {
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const species = pick(wildlife);
  return { species, haunt: pick(species.haunts), afterMs: between(first ? TIMING.first : TIMING.gap), stayMs: between(species.stayMs) };
}

// ?visit=fox or ?visit=fox:<haunt id>. A species alone comes to its first haunt.
export function parseVisit(search: string): Visitor | undefined {
  const asked = new URLSearchParams(search).get('visit');
  return visitors.find(({ species, haunt }) => asked === species.id || asked === `${species.id}:${haunt.id}`);
}
