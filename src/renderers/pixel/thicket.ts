import { TILE, toGrid, toScreen, type Footprint, type Point } from '../../garden';
import { bleed } from './art.generated';
import { rimTrees } from './markup';
import { sprites, woods } from './woods.generated';

// The woods as a visiting animal meets them: what stands where, and which pictures may hide it. The list is long, so a
// page loads this module only when an animal comes.

export type Stamp = Readonly<{ layer: 'back' | 'front'; url: string; flip: boolean; x: number; y: number; w: number; h: number; foot: Point; r: number }>;

// Every stamp of the painted woods but the pebbles, in px of the world box. A mirrored stamp is mirrored within its
// frame. Pebbles lie flat, so an animal may stand on them and they hide nothing of it.
const stamps: readonly Stamp[] = (['back', 'front'] as const).flatMap((layer) =>
  woods[layer].flatMap(({ flip, stamps }) =>
    stamps.flatMap(([s, boxX, boxY]) => {
      const { url, w, h, foot } = sprites[s]!;
      if (url.includes('/pebbles-')) return [];
      const [x, y] = [boxX - bleed.x, boxY - bleed.y];
      return [{ layer, url, flip, x, y, w, h, foot: { x: x + (flip ? w - foot.x : foot.x), y: y + foot.y }, r: foot.r }];
    }),
  ),
);

// The live trees and shrubs. The painted woods use the same sprites, so their feet are known.
const live = rimTrees().map(({ p, a }) => {
  const { url } = a.clips.idle!;
  const sprite = sprites.find((s) => s.url === url);
  if (!sprite) throw new Error(`no foot is known for ${url}: the painted woods do not use it`);
  const { x, y } = toScreen(p);
  return { foot: { x: x - a.pivot.x + sprite.foot.x, y }, r: sprite.foot.r };
});

// Half the width on screen of a round patch of ground 1 tile in radius.
const PX_PER_TILE = TILE.w / Math.SQRT2;

// The trunks, shrubs, rocks and logs that an animal must not stand on.
export const footprints: readonly Footprint[] = [...stamps, ...live].map(({ foot, r }) => ({ at: toGrid(foot), radius: r / PX_PER_TILE }));

type Box = Readonly<{ x: number; y: number; w: number; h: number }>;
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// The stamps whose pictures meet `box`.
export const stampsIn = (box: Box, from = stamps): readonly Stamp[] => from.filter((s) => meet(s, box));
