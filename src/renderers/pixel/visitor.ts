import { hauntOf, planVisit, setUV, toScreen, type Pose, type SpriteArt, type UV, type Visit, type Visitor } from '../../garden';
import { extras, layerOutside, pieceStyle } from './markup';
import { footprints, stampsIn, type Stamp } from './thicket';

// Draws a visiting animal among the woods' trees. wildlife.ts loads this module when the first one comes.

const sprites: Readonly<Record<string, SpriteArt>> = extras;

// Puts it just over the front wood's z-index in pixel.css, and under a dragged object's.
const OVER_FRONT_WOOD = 2.3;

type Pictures = ReadonlyMap<string, HTMLImageElement>;

async function loadPictures(urls: Iterable<string>): Promise<Pictures> {
  const load = async (url: string) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    return [url, img] as const;
  };
  return new Map(await Promise.all([...new Set(urls)].map(load)));
}

// The box a visitor is drawn in: its frame, widened on the narrower side of the pivot so that the frame's mirror image
// about the pivot fits in it too. `left` is where the frame's own left edge sits in it.
export function visitorBox({ frame: { w, h }, pivot }: SpriteArt) {
  const half = Math.max(pivot.x, w - pivot.x);
  return { w: 2 * half, h, pivot: { x: half, y: pivot.y }, left: half - pivot.x };
}

// setUV writes three decimals, so this is where the page draws a piece.
const written = ({ u, v }: UV): UV => ({ u: Math.round(u * 1000) / 1000, v: Math.round(v * 1000) / 1000 });

// The pieces for a visitor, and a function that draws a pose on them and writes only what changed. They have no CSS
// animation or transition: each frame comes from the pose.
// The piece sorts with the live trees by its depth. A layer of the painted woods is one element to the page's draw
// order, so nothing can sort between two of its trees. The animal draws over the layer instead, with the shape of each
// nearer tree cut out of it, which looks the same.
// With `marked`, a second piece goes with it: a dashed box with the visitor's name, drawn over everything, so that an
// animal the trees hide can still be found.
function makePieces({ species, seed }: Visitor, lift: number, pictures: Pictures, around: readonly Stamp[], marked: boolean) {
  const art = sprites[species.sprite]!;
  const box = visitorBox(art);
  const { w, h, left } = box;
  const pivot = { x: box.pivot.x, y: box.pivot.y + lift };
  const style = pieceStyle({ ...art, frame: { w, h }, pivot }, { u: 0, v: 0 });
  const piece = document.createElement('div');
  piece.className = 'piece';
  piece.dataset.visitor = species.id;
  piece.dataset.visitorSeed = String(seed); // ?visit=<species>:<seed> brings the same path again
  piece.setAttribute('aria-hidden', 'true');
  piece.setAttribute('style', style);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.style.position = 'absolute';
  piece.append(canvas);
  const g = canvas.getContext('2d')!;
  const mark = marked ? document.createElement('div') : undefined;
  if (mark) {
    mark.className = 'piece visitor-mark';
    mark.dataset.label = `${species.id}:${seed}`;
    mark.setAttribute('aria-hidden', 'true');
    mark.setAttribute('style', style);
  }

  // Draws the frame at `sx` of a strip with its corner at (x, y), or its mirror image about the column `axis`.
  const paint = (url: string, sx: number, frameW: number, x: number, y: number, axis?: number) => {
    const img = pictures.get(url)!;
    if (axis === undefined) g.resetTransform();
    else g.setTransform(-1, 0, 0, 1, 2 * axis, 0);
    g.drawImage(img, sx, 0, frameW, img.naturalHeight, x, y, frameW, img.naturalHeight);
  };

  function drawFrame({ at, clip, frame, mirror }: Pose) {
    const foot = toScreen(written(at));
    const [x, y] = [Math.round(foot.x - pivot.x), Math.round(foot.y - pivot.y)];
    const touching = stampsIn({ x, y, w, h }, around);
    g.resetTransform();
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    paint(art.clips[clip]!.url, frame * art.frame.w, art.frame.w, left, 0, mirror ? pivot.x : undefined);
    g.globalCompositeOperation = 'destination-out';
    for (const s of touching) if (s.foot.y > foot.y) paint(s.url, 0, s.w, s.x - x, s.y - y, s.flip ? s.x - x + s.w / 2 : undefined);
    setUV(piece, at);
    if (mark) setUV(mark, at);
    const hidesFrontTree = touching.some((s) => s.layer === 'front' && s.foot.y <= foot.y);
    piece.style.setProperty('--layer', String(hidesFrontTree ? OVER_FRONT_WOOD : layerOutside(at)));
  }

  let last: Pose | undefined;
  const draw = (pose: Pose) => {
    // It moves only when its frame changes.
    if (pose.clip !== last?.clip || pose.frame !== last.frame || pose.mirror !== last.mirror) drawFrame(pose);
    if (pose.opacity !== last?.opacity) piece.style.opacity = String(pose.opacity);
    last = pose;
  };
  return { pieces: mark ? [piece, mark] : [piece], draw };
}

export type Prepared = Readonly<{ visit: Visit; pieces: readonly HTMLElement[]; draw: (pose: Pose) => void }>;

// Finds a visitor its path, and loads every picture its visit draws.
export async function prepare(visitor: Visitor, { marked, ...options }: Readonly<{ stayMs: number; still: boolean; marked: boolean }>): Promise<Prepared> {
  const { species } = visitor;
  const art = sprites[species.sprite]!;
  const haunt = hauntOf(visitor, footprints);
  const visit = planVisit(species, haunt, art.clips, options);
  const ends = visit.beats.flatMap(({ from, to }) => [toScreen(from), toScreen(to)]);
  const box = visitorBox(art);
  const reach = { x: box.w, y: box.h + (haunt.lift ?? 0) };
  const [x, y] = [Math.min(...ends.map((p) => p.x)) - reach.x, Math.min(...ends.map((p) => p.y)) - reach.y];
  const around = stampsIn({ x, y, w: Math.max(...ends.map((p) => p.x)) + reach.x - x, h: Math.max(...ends.map((p) => p.y)) + reach.y - y });
  const pictures = await loadPictures([...Object.values(art.clips), ...around].map((p) => p.url));
  return { visit, ...makePieces(visitor, haunt.lift ?? 0, pictures, around, marked) };
}
