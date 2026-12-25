import { anyVisitor, parseVisit, poseAt, visitAt, type Visitor } from '../../garden';
import type { Prepared } from './visitor';

const stageIsShown = () => !document.documentElement.classList.contains('garden-hold') && !document.querySelector('.dissolve');

const LOOK_EVERY_MS = 250;

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select'));

// Brings animals into the forest one at a time, when the clock has one. `summon` brings one now, any animal on a fresh
// path unless one is named, in place of any on the stage. A summoned one rests for the least time its species does, so
// its whole visit is known beforehand. Pressing v summons, and so does ?visit once the stage is shown. Any ?visit, even
// one that names no animal, keeps the clock's animals away. With ?mark, each one comes with a dashed box round it that
// nothing hides.
export function startWildlife(root: HTMLElement, { reduced }: { reduced: { readonly matches: boolean } }): { summon: (visitor?: Visitor) => void; stop: () => void } {
  let timer: ReturnType<typeof setInterval> | undefined;
  let frame = 0;
  let onStage: readonly HTMLElement[] = [];
  const query = new URLSearchParams(location.search);
  const marked = query.has('mark');
  const byTheClock = !query.has('visit');
  let lastClockVisit: number | undefined; // when it began, so that none comes twice
  let arrivals = 0; // tells a visitor that is still loading that another has taken its place

  function clear() {
    clearInterval(timer);
    cancelAnimationFrame(frame);
    for (const piece of onStage) piece.remove();
    onStage = [];
    arrivals++;
  }

  // Polls, because a timeout set for the next visit would run late after the computer sleeps or the browser keeps the page
  // for Back.
  function watchClock() {
    if (!byTheClock) return;
    timer = setInterval(() => {
      const due = visitAt(Date.now());
      if (!due || due.startsAt === lastClockVisit || !stageIsShown()) return;
      lastClockVisit = due.startsAt;
      void arrive(due, due.stayMs, due.startsAt);
    }, LOOK_EVERY_MS);
  }

  // Without `startsAt`, the visit begins once its pictures are in.
  async function arrive(visitor: Visitor, stayMs: number, startsAt?: number) {
    clear();
    const arrival = arrivals;
    let prepared: Prepared;
    try {
      const { prepare } = await import('./visitor');
      prepared = await prepare(visitor, { stayMs, still: reduced.matches, marked });
    } catch (e) {
      // It stays away this time, and the next one may still come.
      console.warn(`No ${visitor.species.label} this time:`, e);
      if (arrival === arrivals) watchClock();
      return;
    }
    if (arrival !== arrivals) return;
    const { visit, pieces, draw } = prepared;
    const joinedAt = Date.now();
    const start = startsAt ?? joinedAt;
    const step = () => {
      const pose = poseAt(visit, Date.now() - start, joinedAt - start);
      if (!pose) {
        clear();
        watchClock();
        return;
      }
      draw(pose);
      frame = requestAnimationFrame(step);
    };
    root.append(...pieces);
    onStage = pieces;
    step();
  }

  const summon = (visitor = anyVisitor(Math.random)) => void arrive(visitor, visitor.species.stayMs[0]);

  function summonOnceShown(visitor: Visitor) {
    if (stageIsShown()) summon(visitor);
    else frame = requestAnimationFrame(() => summonOnceShown(visitor));
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'v' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || isTyping(e.target) || document.querySelector(':modal')) return;
    summon();
  };
  document.addEventListener('keydown', onKey);

  const asked = parseVisit(location.search, Math.random);
  if (asked) summonOnceShown(asked);
  else watchClock();

  return {
    summon,
    stop: () => {
      clear();
      document.removeEventListener('keydown', onKey);
    },
  };
}
