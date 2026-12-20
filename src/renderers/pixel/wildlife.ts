import { anyVisitor, nextVisit, parseVisit, poseAt, type Visitor } from '../../garden';
import type { Prepared } from './visitor';

const stageIsShown = () => !document.documentElement.classList.contains('garden-hold') && !document.querySelector('.dissolve');

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select'));

// Brings animals into the forest one at a time. `summon` brings one now, any animal on a fresh path unless one is named,
// in place of any on the stage. A summoned one rests for the least time its species does, so its whole visit is known
// beforehand. Pressing v summons, and so does ?visit once the stage is shown. With ?mark, each one comes with a dashed
// box round it that nothing hides.
export function startWildlife(root: HTMLElement, { reduced }: { reduced: { readonly matches: boolean } }): { summon: (visitor?: Visitor) => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let onStage: readonly HTMLElement[] = [];
  const marked = new URLSearchParams(location.search).has('mark');
  let arrivals = 0; // tells a visitor that is still loading that another has taken its place

  function clear() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    for (const piece of onStage) piece.remove();
    onStage = [];
    arrivals++;
  }

  function schedule(first = false) {
    const { afterMs, stayMs, ...visitor } = nextVisit(Math.random, first);
    timer = setTimeout(() => void arrive(visitor, stayMs), afterMs);
  }

  async function arrive(visitor: Visitor, stayMs: number) {
    clear();
    const arrival = arrivals;
    let prepared: Prepared;
    try {
      const { prepare } = await import('./visitor');
      prepared = await prepare(visitor, { stayMs, still: reduced.matches, marked });
    } catch (e) {
      // It stays away this time, and the next one may still come.
      console.warn(`No ${visitor.species.label} this time:`, e);
      if (arrival === arrivals) schedule();
      return;
    }
    if (arrival !== arrivals) return;
    const { visit, pieces, draw } = prepared;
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
    root.append(...pieces);
    onStage = pieces;
  }

  const summon = (visitor = anyVisitor(Math.random)) => void arrive(visitor, visitor.species.stayMs[0]);

  function summonOnceShown(visitor: Visitor) {
    if (stageIsShown()) summon(visitor);
    else frame = requestAnimationFrame(() => summonOnceShown(visitor));
  }

  const onKey = (e: KeyboardEvent) => {
    // Under a modal dialog, such as the guest book, the garden takes no keys.
    if (e.key !== 'v' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || isTyping(e.target) || document.querySelector(':modal')) return;
    summon();
  };
  document.addEventListener('keydown', onKey);

  const asked = parseVisit(location.search, Math.random);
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
