import type { Frame } from './timeline';

const LONGEST_STEP = 100;

export function playhead(frames: readonly Frame[]) {
  let at = -1;
  let left = 0;
  return {
    get frame() {
      return frames[at];
    },
    // False once the last frame has had its time. A long gap between two calls counts as a short one, so a hidden tab pauses it.
    pass(ms: number) {
      left -= Math.min(ms, LONGEST_STEP);
      while (left <= 0) {
        if (++at >= frames.length) return false;
        left += frames[at]!.ms;
      }
      return true;
    },
    // Finishes the beat and leaves it up to be read, or moves on from a finished one.
    skip() {
      const beat = frames[at]?.beat;
      const next = frames.findIndex((frame, i) => i > at && frame.beat !== beat);
      if (next < 1) return false;
      const end = next - 1;
      left = at < end ? frames[end]!.ms : 0;
      at = end;
      return true;
    },
  };
}

export function play(screen: HTMLElement, frames: readonly Frame[]) {
  const head = playhead(frames);
  let last: number | undefined;
  let shownFrom = 0;

  const log = document.createElement('div');
  log.className = 'log';
  screen.replaceChildren(log);
  const cursor = document.createElement('i');
  cursor.className = 'cursor';

  const draw = ({ beat, firstBeat, lines, ms }: Frame) => {
    screen.dataset.beat = String(beat);
    screen.toggleAttribute('data-noise', lines.some((line) => line.some((piece) => piece.kind === 'noise')));
    screen.toggleAttribute('data-waiting', ms > 400);
    const rows = (lines.length ? lines : [[]]).map((line) => {
      const row = document.createElement('p');
      for (const { text, kind, opacity = 1 } of line) {
        const piece = document.createElement('span');
        piece.textContent = text;
        if (kind) piece.className = kind;
        if (opacity < 1) piece.style.opacity = String(opacity);
        row.append(piece);
      }
      return row;
    });
    rows.at(-1)!.append(cursor);
    if (firstBeat !== shownFrom) log.replaceChildren();
    shownFrom = firstBeat;
    if (log.childElementCount <= beat - firstBeat) log.append(document.createElement('div'));
    log.lastElementChild!.replaceChildren(...rows);
  };

  const finished = new Promise<void>((done) => {
    const step = (now: number) => {
      const shown = head.frame;
      if (!head.pass(now - (last ?? now))) return done();
      last = now;
      if (head.frame !== shown) draw(head.frame!);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  return {
    finished,
    skip() {
      if (head.skip()) draw(head.frame!);
    },
  };
}
