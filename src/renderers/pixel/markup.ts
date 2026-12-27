import { scene, uv, type FeatureId, type Layout, type Light, type ObjectId, type SpriteArt, type SpriteName, type UV } from '../../garden';
import { art, campTrees as planted, extras, flat, flora, frontDepth, liveFront, pools } from './art.generated';

export type PieceKind = 'object' | 'feature' | 'wall' | 'tree' | 'extra';

// Inline style for a piece: ground position, pivot and frame size.
export function pieceStyle(a: SpriteArt, at: UV, extra = ''): string {
  return `${uv(at)};--px:${a.pivot.x};--py:${a.pivot.y};width:${a.frame.w}px;height:${a.frame.h}px${extra ? ';' + extra : ''}`;
}

// Inline style for a sprite playing `clip` as a CSS steps() strip.
export function clipStyle(a: SpriteArt, clip: string, delayMs = 0): string {
  const c = a.clips[clip] ?? a.clips.idle!;
  return `--img:url("${c.url}");--n:${c.frames};--ms:${c.frameMs};--fw:${a.frame.w};--delay:${-Math.round(delayMs)}ms`;
}

export type Lamp = Omit<Light, 'at'>;

// The lamp each light-giving object carries, centred `lift` px above its foot.
export const lamps: Partial<Record<SpriteName, Lamp>> = {
  radio: { radius: 0.75, lift: 14, color: '#ffd77a', flicker: false },
  door: { radius: 1, lift: 40, color: '#ffd77a', flicker: false },
  automaton: { radius: 0.75, lift: 58, color: '#fff1b8', flicker: false },
  papers: { radius: 0.75, lift: 32, color: '#ffa42e', flicker: true },
  stump: { radius: 0.75, lift: 20, color: '#ff8a2a', flicker: true },
};

// How strongly a sprite's lamps shine in each clip; a clip not listed is dark. Sprites not listed always shine at 1.
const shining: Partial<Record<SpriteName, Record<string, number>>> = {
  bonfire: { idle: 1, flare: 1.5 },
  radio: { idle: 0.6, tune: 0.8, fizz: 1 },
  door: { idle: 0.5, open: 1 },
  automaton: { idle: 0.5, warm: 0.7, refuse: 1 },
  papers: { singe: 1 },
  stump: { smoulder: 1 },
};

export const shine = (sprite: SpriteName, clip: string): number => {
  const s = shining[sprite];
  return s ? (s[clip] ?? 0) : 1;
};

// How far in front of its foot a pose sorts (--sort), in hundredths of a tile. Seated, the man's foot is on the bench's
// centre line, and of the bench slices his body covers the furthest ahead sorts 12 ahead of that line, so he sorts 13
// ahead. A piece set just in front of the bench sorts 25 ahead, so this must stay below that. In the hammock his foot
// is on its dock, where its cloth sorts, so he sorts 1 ahead of the cloth and stays well behind its near tree. At the
// door he shares its foot and is drawn 17 px below it, which is 106 hundredths of a tile nearer.
const sorting: Partial<Record<SpriteName, Record<string, number>>> = {
  man: { sit: 13, nap: 1, gaze: 106 },
  radio: { tune: -1 },
};

export const sortAhead = (sprite: SpriteName, clip: string): number => sorting[sprite]?.[clip] ?? 0;

type Offset = Readonly<{ x: number; y: number }>;
const ON_ITS_FOOT: Offset = { x: 0, y: 0 };

// How far from its foot a pose draws the piece, hit area included, and its lamp, in px. A pose not listed draws on it.
const offsets: Partial<Record<SpriteName, Record<string, Readonly<{ piece?: Offset; lamp?: Offset }>>>> = {
  // By the fire the radio stands behind it, clear of Hermes on the left. Its tune frames already shift the set by
  // (-34, -10).
  radio: { idle: { lamp: { x: 9, y: 0 } }, fizz: { lamp: { x: 9, y: 0 } }, tune: { piece: { x: 34, y: -41 }, lamp: { x: 9, y: -51 } } },
  // Hermes warms to the fire's left and a little in front of it. Its lamp moves to the helmet, 3px left of and 2px
  // above where it sits standing.
  automaton: { warm: { piece: { x: -55, y: 17 }, lamp: { x: -58, y: 15 } } },
  // The warm frames put his boots 31px right and 14px below the fire's centre. This moves him clear of the stones,
  // opposite Hermes. The gaze frames put them in the same place. At the door he stands by its right jamb, clear of the
  // view.
  man: { warm: { piece: { x: 24, y: 3 } }, gaze: { piece: { x: -9, y: 3 } } },
};

export const offsetOf = (sprite: SpriteName, clip: string, part: 'piece' | 'lamp'): Offset => offsets[sprite]?.[clip]?.[part] ?? ON_ITS_FOOT;

// The hit area of a sprite showing `picture`.
export const hullOf = (sprite: SpriteName, picture: string): string => art[sprite].clips[picture]?.hull ?? art[sprite].hull;

// Inline style for a lamp in the light map: a dithered pool centred `lift` px above `at`, tinted the lamp's colour.
export function lampStyle(l: Lamp, at: UV, k: number): string {
  const p = pools[l.radius];
  if (!p) throw new Error(`no light pool of radius ${l.radius}; add it to POOL_RADII in scripts/pixel/build-art.mjs`);
  return `${uv(at)};--px:${p.w / 2};--py:${p.h / 2 + l.lift};width:${p.w}px;height:${p.h}px;--pool:url("${p.url}");--c:${l.color};--k:${k}`;
}

// Where each number key sends an object: 1 up for the features, then the objects it meets.
export const keyStops = (id: ObjectId): readonly (FeatureId | { object: ObjectId })[] => [
  ...scene.featureIds,
  ...(Object.keys(scene.byId.get(id)!.meets ?? {}) as ObjectId[]).map((object) => ({ object })),
];

export const isFlat = (id: FeatureId) => flat.includes(id);

// The pose an object holds when it rests on a feature: its interaction clip there, if that interaction docks.
export function restingClip(id: ObjectId, feature: FeatureId | undefined): string {
  if (!feature) return 'idle';
  const rule = scene.byId.get(id)?.interactions[feature];
  return rule && rule.settle === 'dock' ? rule.clip : 'idle';
}

// The pose an object holds at its placement in `layout`: with a host, its clip there; with company of its own, the clip it
// shows its guest; else its resting clip. An object being lifted (`lifted`) has left its host, hammock or pond already.
export function poseIn(layout: Layout, id: ObjectId, lifted?: ObjectId): string {
  const p = layout[id];
  const { meets } = scene.byId.get(id)!;
  if (p.kind === 'with') return (id !== lifted && meets?.[p.object]?.clip) || 'idle';
  for (const guest of scene.objects) {
    const at = layout[guest.id];
    if (at.kind === 'with' && at.object === id && guest.id !== lifted) return guest.meets![id]!.hostClip;
  }
  const on = p.kind === 'docked' ? p.feature : undefined;
  return restingClip(id, (on === 'hammock' || on === 'pond') && id === lifted ? undefined : on);
}

// Deterministic phase offset so neighbours don't animate in lockstep.
export function phase(i: number, salt = 0): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 4000;
}

const SIZE = scene.world.size;

// The live rim: the core's ring of trees, swaying. The wood's trees stand behind the back walls and at the two side
// corners; one row of low shrubs and the odd tall one lines the front, so the garden stays in view. Everything past
// it, the clearing's shrubs and the wood around it, stands still in the painted woods (Woods.astro), as do the trees
// that fill the camp's corners, but for campTrees.
export function rimTrees(): { p: UV; i: number; a: SpriteArt; layer: number }[] {
  const pastFront = (p: UV) => inFront(p) && Math.max(p.u, p.v) - SIZE > liveFront;
  return scene.world.forest.trees.flatMap((p, i) => (pastFront(p) ? [] : [{ p, i, ...forestPick(p, i) }]));
}

const inFront = (p: UV) => (p.u > SIZE + 0.3 && p.v > -0.3) || (p.v > SIZE + 0.3 && p.u > -0.3);

// The layer of what stands at `p` outside the camp: behind the walls, or in front of the garden. Beside the garden a tree
// nearer than the side corner is in front of it, and sorts with the front shrubs.
export const layerOutside = (p: UV): number => (inFront(p) || p.u + p.v > SIZE + frontDepth ? 2 : -2);

const sprites: Readonly<Record<string, SpriteArt>> = { ...art, ...extras };
const pick = (names: readonly string[], r: number): SpriteArt => sprites[names[Math.floor(r * names.length)]!]!;

export const campTrees: readonly { at: UV; a: SpriteArt }[] = planted.map(({ sprite, at }) => ({ at, a: sprites[sprite]! }));

function forestPick(p: UV, i: number): { a: SpriteArt; layer: number } {
  const r = phase(i, 7) / 4000;
  if (inFront(p)) {
    const corner = Math.min(p.u, p.v) < 1.2;
    const from = corner ? [flora.sapling] : r < 0.14 ? flora.tall : flora.low;
    return { a: pick(from, phase(i, 9) / 4000), layer: layerOutside(p) };
  }
  return { a: pick(flora.wood, r), layer: layerOutside(p) };
}

export { art, extras };
