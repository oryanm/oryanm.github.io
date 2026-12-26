import type { Frame } from './timeline';

const LONGEST_STEP = 100;

// It counts animation frames, so a hidden tab pauses it. `skip` finishes the beat and leaves it up to be read,
// or moves on from a finished one.
export function play(screen: HTMLElement, frames: readonly Frame[]) {
  let at = -1;
  let left = 0;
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
      left -= Math.min(now - (last ?? now), LONGEST_STEP);
      last = now;
      let next = at;
      while (left <= 0) {
        next++;
        if (next >= frames.length) return done();
        left += frames[next]!.ms;
      }
      if (next !== at) draw(frames[(at = next)]!);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  return {
    finished,
    skip() {
      const beat = frames[at]?.beat;
      const next = frames.findIndex((frame, i) => i > at && frame.beat !== beat);
      if (next < 1) return;
      const end = next - 1;
      left = at < end ? frames[end]!.ms : 0;
      at = end;
      draw(frames[end]!);
    },
  };
}
