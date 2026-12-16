import { nextVisit, parseVisit, planVisit, poseAt, setUV, visitors, type Pose, type SpriteArt, type UV, type Visitor } from '../../garden';
import { extras, pieceStyle } from './markup';

const sprites: Readonly<Record<string, SpriteArt>> = extras;

// Past a back wall an animal sorts among the trees there, under the wall. Elsewhere it sorts with the garden's pieces.
const layerAt = ({ u, v }: UV) => (u < 0 || v < 0 ? -2 : 0);

// The piece for a visitor, and a function that draws a pose on it and writes only what changed. It has no CSS animation
// or transition: each frame comes from the pose.
function makePiece({ species, haunt }: Visitor) {
  const art = sprites[species.sprite]!;
  const { w } = art.frame;
  const piece = document.createElement('div');
  piece.className = 'piece';
  piece.dataset.visitor = species.id;
  piece.setAttribute('aria-hidden', 'true');
  const pivot = { x: art.pivot.x, y: art.pivot.y + (haunt.lift ?? 0) };
  piece.setAttribute('style', pieceStyle({ ...art, pivot }, haunt.from));
  const picture = document.createElement('span');
  picture.dataset.visitorPicture = species.id;
  picture.setAttribute('style', `position:absolute;inset:0;background-repeat:no-repeat;transform-origin:${art.pivot.x}px 0`);
  piece.append(picture);

  let last: Pose | undefined;
  const draw = (pose: Pose) => {
    if (pose.at.u !== last?.at.u || pose.at.v !== last.at.v) {
      setUV(piece, pose.at);
      piece.style.setProperty('--layer', String(layerAt(pose.at)));
    }
    if (pose.clip !== last?.clip) {
      const clip = art.clips[pose.clip]!;
      picture.style.backgroundImage = `url("${clip.url}")`;
      picture.style.backgroundSize = `${clip.frames * w}px 100%`;
    }
    if (pose.frame !== last?.frame) picture.style.backgroundPositionX = `${-pose.frame * w}px`;
    if (pose.mirror !== last?.mirror) picture.style.transform = pose.mirror ? 'scaleX(-1)' : '';
    if (pose.opacity !== last?.opacity) piece.style.opacity = String(pose.opacity);
    last = pose;
  };
  return { piece, draw };
}

async function loadStrips(sprite: string): Promise<void> {
  await Promise.all(
    Object.values(sprites[sprite]!.clips).map(({ url }) => {
      const img = new Image();
      img.src = url;
      return img.decode();
    }),
  );
}

const stageIsShown = () => !document.documentElement.classList.contains('garden-hold') && !document.querySelector('.dissolve');

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select'));

// Brings animals into the garden one at a time. `summon` brings one now, the next in table order unless one is named,
// in place of any on the stage. A summoned one rests for the least time its species does, so its whole visit is known
// beforehand. Pressing v summons, and so does ?visit once the stage is shown.
export function startWildlife(root: HTMLElement, { reduced }: { reduced: { readonly matches: boolean } }): { summon: (visitor?: Visitor) => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let onStage: HTMLElement | undefined;
  let latest = -1; // index in visitors
  let arrivals = 0; // tells a visitor whose strips are still loading that another has taken its place

  function clear() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    onStage?.remove();
    onStage = undefined;
    arrivals++;
  }

  function schedule(first = false) {
    const { afterMs, stayMs, ...visitor } = nextVisit(Math.random, first);
    timer = setTimeout(() => void arrive(visitor, stayMs), afterMs);
  }

  async function arrive(visitor: Visitor, stayMs: number) {
    clear();
    const arrival = arrivals;
    const { species, haunt } = visitor;
    latest = visitors.findIndex((v) => v.haunt === haunt);
    try {
      await loadStrips(species.sprite);
    } catch {
      // Its strips did not load, so it stays away this time.
      if (arrival === arrivals) schedule();
      return;
    }
    if (arrival !== arrivals) return;
    const visit = planVisit(species, haunt, sprites[species.sprite]!.clips, { stayMs, still: reduced.matches });
    const { piece, draw } = makePiece(visitor);
    const start = performance.now();
    const step = () => {
      const pose = poseAt(visit, performance.now() - start);
      if (!pose) {
        clear();
        schedule();
        return;
      }
      draw(pose);
      frame = requestAnimationFrame(step);
    };
    step();
    root.append(piece);
    onStage = piece;
  }

  const summon = (visitor = visitors[(latest + 1) % visitors.length]!) => void arrive(visitor, visitor.species.stayMs[0]);

  function summonOnceShown(visitor: Visitor) {
    if (stageIsShown()) summon(visitor);
    else frame = requestAnimationFrame(() => summonOnceShown(visitor));
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'v' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || isTyping(e.target)) return;
    summon();
  };
  document.addEventListener('keydown', onKey);

  const asked = parseVisit(location.search);
  if (asked) summonOnceShown(asked);
  else schedule(true);

  return {
    summon,
    stop: () => {
      clear();
      document.removeEventListener('keydown', onKey);
    },
  };
}
