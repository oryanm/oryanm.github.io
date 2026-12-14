import type { Polygon, UV } from './space';

// Authored, style-independent layout in tiles. Both art styles render this one geometry.
// The camp is the square [0, SIZE]², and `courtyard` is its walkable inset; the ruined walls run along its two back
// edges; the forest rings it.

const SIZE = 24;
const INSET = 0.6;

// What a feature does when something is dropped on it. Closed vocabulary; each is a clip on the feature's sprite.
export type FeatureReaction = 'ripple' | 'sway' | 'flare' | 'draw' | 'none';

export type Light = Readonly<{
  at: UV;
  lift: number; // px above the ground point
  radius: number; // tiles
  color: string;
  flicker: boolean;
}>;

type FeatureSpec = Readonly<{
  label: string;
  polygon: Polygon; // ground footprint, the drop target
  dock: UV; // where a docked object's foot sits; inside the polygon
  priority: number; // highest wins where footprints overlap
  reaction: FeatureReaction;
  lights: readonly Light[];
  sprite?: string; // the sprite it is drawn with; its own id when not given
  axis?: 'u' | 'v'; // a long piece lying along this axis; renderers mirror one sprite for the other, as for walls
}>;

function ellipse(c: UV, ru: number, rv: number, n = 12): Polygon {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { u: Math.round((c.u + Math.cos(a) * ru) * 1000) / 1000, v: Math.round((c.v + Math.sin(a) * rv) * 1000) / 1000 };
  });
}

function rect(u0: number, v0: number, u1: number, v1: number): Polygon {
  return [
    { u: u0, v: v0 },
    { u: u1, v: v0 },
    { u: u1, v: v1 },
    { u: u0, v: v1 },
  ];
}

const FIRE: UV = { u: 12, v: 12 };

// A log bench 1.9 tiles long, lying along `axis`. Its dock is on its centre line.
function bench(label: string, at: UV, axis: 'u' | 'v') {
  const [du, dv] = axis === 'u' ? [0.95, 0.25] : [0.25, 0.95];
  return { label, polygon: rect(at.u - du, at.v - dv, at.u + du, at.v + dv), dock: at, priority: 0, reaction: 'none', lights: [], sprite: 'log', axis } as const;
}

// Two benches behind the fire, on its back left and back right, each lying across the line to it. SEAT tiles back from
// the fire, each slides SLIDE tiles out along its length, so the poses docked at the fire stand clear of its end.
const SEAT = 1.8;
const SLIDE = 0.9;

export const features = {
  treeHouse: {
    label: 'tree house',
    polygon: rect(1.7, 1.7, 4.3, 4.3),
    dock: { u: 3, v: 3 },
    priority: 2,
    reaction: 'sway',
    lights: [],
  },
  pond: {
    label: 'pond',
    polygon: ellipse({ u: 5.5, v: 16 }, 1.6, 1.4, 16),
    dock: { u: 5.5, v: 16 },
    priority: 1,
    reaction: 'ripple',
    lights: [],
  },
  // slung along v between two pines standing at its ends, (3.5, 8.25) and (3.5, 11.75); the statue by the left wall
  // shows between their crowns
  hammock: {
    label: 'hammock',
    polygon: rect(3, 8.25, 4, 11.75),
    dock: { u: 3.5, v: 10 },
    priority: 2,
    reaction: 'sway',
    lights: [],
  },
  bonfire: {
    label: 'bonfire',
    polygon: ellipse(FIRE, 0.8, 0.8, 10),
    dock: FIRE,
    priority: 3,
    reaction: 'flare',
    lights: [{ at: FIRE, lift: 24, radius: 4, color: '#ff9a3c', flicker: true }],
  },
  // The well's capstones reach 0.8 tiles from the centre. The windlass posts stand 1 tile out along u.
  well: {
    label: 'well',
    polygon: ellipse({ u: 16.2, v: 21 }, 1.05, 0.9, 12),
    dock: { u: 16.2, v: 21 },
    priority: 2,
    reaction: 'draw',
    lights: [],
  },
  // a canvas ridge tent, the ridge along v and the door on its +v end facing the camp; the dock is just inside the door
  tent: {
    label: 'tent',
    polygon: rect(10.8, 3.25, 13.2, 6.25),
    dock: { u: 12, v: 6 },
    priority: 1,
    reaction: 'sway',
    lights: [{ at: { u: 12, v: 5.45 }, lift: 18, radius: 1, color: '#ffc46b', flicker: false }],
  },
  benchLeft: bench('left bench', { u: FIRE.u - SEAT, v: FIRE.v + SLIDE }, 'v'),
  benchRight: bench('right bench', { u: FIRE.u + SLIDE, v: FIRE.v - SEAT }, 'u'),
} as const satisfies Record<string, FeatureSpec>;

export type FeatureId = keyof typeof features;
export type FeatureSprite = { [K in FeatureId]: (typeof features)[K] extends { sprite: infer S extends string } ? S : K }[FeatureId];

// How far a stretch of wall has fallen: standing whole, standing with tiles off and cracks, broken down toward its far
// end, or a low heap of rubble.
export type WallWear = 'whole' | 'worn' | 'broken' | 'rubble';

export type WallSegment = Readonly<{
  from: UV;
  to: UV;
  axis: 'u' | 'v'; // the wall runs along this axis; renderers mirror one sprite for the other
  wear: WallWear;
}>;

// Each side is cut into 2-tile segments. `wear` lists them from the tree corner outward; a gap leaves its segment out.
function wallSide(axis: 'u' | 'v', fixed: number, wear: readonly (WallWear | 'gap')[]): WallSegment[] {
  const at = (t: number): UV => (axis === 'u' ? { u: t, v: fixed } : { u: fixed, v: t });
  return wear.flatMap((w, i) => (w === 'gap' ? [] : [{ from: at(i * 2), to: at(i * 2 + 2), axis, wear: w }]));
}

// Deterministic jitter so both renderers plant the same forest.
function jitter(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

function forestTrees(): UV[] {
  const trees: UV[] = [];
  for (let u = -3; u <= SIZE + 3; u += 1.5) {
    for (let v = -3; v <= SIZE + 3; v += 1.5) {
      const ring = u < -0.8 || v < -0.8 || u > SIZE + 0.8 || v > SIZE + 0.8;
      if (!ring) continue;
      const i = trees.length;
      trees.push({ u: u + jitter(i, 1) * 0.8, v: v + jitter(i, 2) * 0.8 });
    }
  }
  return trees;
}

export const world = {
  size: SIZE,
  courtyard: rect(INSET, INSET, SIZE - INSET, SIZE - INSET),
  // The two back walls fall away toward their far ends.
  walls: [
    ...wallSide('u', 0, ['whole', 'whole', 'worn', 'whole', 'whole', 'whole', 'worn', 'whole', 'broken', 'rubble', 'gap', 'rubble']),
    ...wallSide('v', 0, ['whole', 'worn', 'whole', 'whole', 'worn', 'whole', 'whole', 'worn', 'whole', 'broken', 'rubble', 'gap']),
  ],
  forest: {
    outer: rect(-3.5, -3.5, SIZE + 3.5, SIZE + 3.5),
    inner: rect(-0.5, -0.5, SIZE + 0.5, SIZE + 0.5),
    trees: forestTrees(),
  },
} as const;

export type World = typeof world;
