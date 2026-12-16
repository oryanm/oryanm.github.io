import { scene as defaultScene, pictureOf, type FeatureSprite, type ObjectId, type ObjectSprite, type Scene } from './definition';
import type { WallWear } from './world';

export const WALL_SPRITE = { whole: 'wall', worn: 'wallWorn', broken: 'wallBroken', rubble: 'wallRubble' } as const satisfies Record<WallWear, string>;

// Scenery that is not an object or a feature. Each wall sprite is drawn along u, mirrored for the other axis.
const SCENERY = [...Object.values(WALL_SPRITE), 'forestTree'] as const;

export type SpriteName = ObjectSprite | FeatureSprite | (typeof SCENERY)[number];

export type Clip = Readonly<{
  url: string; // horizontal strip of `frames` frames, each `frame` in aspect (higher-res images are fine)
  frames: number;
  frameMs: number;
  loop: boolean;
  hull?: string; // the hit area in this clip, where the sprite's own would cover what it stands beside
}>;

export type SpriteArt = Readonly<{
  frame: Readonly<{ w: number; h: number }>; // displayed size in world px at scale 1
  pivot: Readonly<{ x: number; y: number }>; // the foot point inside the frame, in px; sits on the ground UV
  hull: string; // CSS polygon() in frame px: the hit area, union of the opaque pixels of every clip without its own
  clips: Readonly<Record<string, Clip>>;
}>;

// What each art style must provide. Missing sprites fail the type-check; missing clips fail checkArtSet.
export type ArtSet = Readonly<Record<SpriteName, SpriteArt>>;

// Every sprite needs `idle`. Objects also need each clip their interactions and meetings play, and its picture in each
// outfit they wear; features need their reaction clip.
export function requiredClips(scene: Scene = defaultScene): Readonly<Record<SpriteName, readonly string[]>> {
  const need = new Map<SpriteName, Set<string>>();
  const add = (name: SpriteName, clip: string) => need.set(name, (need.get(name) ?? new Set(['idle'])).add(clip));
  for (const o of scene.objects) {
    const clips = ['idle', ...[...Object.values(o.interactions), ...Object.values(o.meets ?? {})].flatMap((rule) => (rule ? [rule.clip] : []))];
    for (const clip of clips) for (const weather of [undefined, ...(o.outfit?.weather ?? [])]) add(o.sprite, pictureOf(o, clip, weather));
  }
  for (const o of scene.objects) for (const [host, rule] of Object.entries(o.meets ?? {})) add(scene.byId.get(host as ObjectId)!.sprite, rule!.hostClip);
  for (const f of Object.values(scene.features)) add(f.sprite, f.reaction === 'none' ? 'idle' : f.reaction);
  for (const s of SCENERY) add(s, 'idle');
  return Object.fromEntries([...need].map(([name, clips]) => [name, [...clips]])) as Record<SpriteName, string[]>;
}

// Every problem with an art set, as readable lines. Empty means it satisfies the contract.
export function checkArtSet(set: ArtSet, scene: Scene = defaultScene): string[] {
  const problems: string[] = [];
  for (const [name, clips] of Object.entries(requiredClips(scene)) as [SpriteName, readonly string[]][]) {
    const art = set[name] as SpriteArt | undefined;
    if (!art) {
      problems.push(`${name}: missing sprite`);
      continue;
    }
    if (!(art.frame.w > 0 && art.frame.h > 0)) problems.push(`${name}: frame size must be positive`);
    if (!(art.pivot.x >= 0 && art.pivot.x <= art.frame.w && art.pivot.y >= 0 && art.pivot.y <= art.frame.h)) problems.push(`${name}: pivot is outside the frame`);
    if (!/^polygon\((\s*-?[\d.]+(px|%)?\s+-?[\d.]+(px|%)?\s*,){2,}\s*-?[\d.]+(px|%)?\s+-?[\d.]+(px|%)?\s*\)$/.test(art.hull)) problems.push(`${name}: hull is not a CSS polygon() with 3+ points`);
    for (const clip of clips) if (!art.clips[clip]) problems.push(`${name}: missing clip ${clip}`);
    for (const [clip, c] of Object.entries(art.clips)) {
      if (!c.url) problems.push(`${name}.${clip}: missing url`);
      if (!(Number.isInteger(c.frames) && c.frames >= 1)) problems.push(`${name}.${clip}: frames must be a positive integer`);
      if (!(c.frameMs > 0)) problems.push(`${name}.${clip}: frameMs must be positive`);
    }
  }
  return problems;
}
