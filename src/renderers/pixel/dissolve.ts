// The stage's opening: a cover of backdrop-coloured blocks that vanish one by one, in random order. Most go at once and
// the last ones linger.

const BLOCKS_ALONG_LONG_SIDE = 96;
const DURATION_MS = 400;
const easeOut = (p: number) => 1 - (1 - p) ** 3;

export function dissolve(stage: HTMLElement): void {
  const { width, height } = stage.getBoundingClientRect();
  const block = Math.ceil(Math.max(width, height) / BLOCKS_ALONG_LONG_SIDE);
  const cols = Math.ceil(width / block);
  const rows = Math.ceil(height / block);

  // one canvas pixel per block; the CSS size scales it up
  const cover = document.createElement('canvas');
  cover.className = 'dissolve';
  cover.width = cols;
  cover.height = rows;
  cover.style.width = `${cols * block}px`;
  cover.style.height = `${rows * block}px`;
  const ctx = cover.getContext('2d')!;
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
  ctx.fillRect(0, 0, cols, rows);

  const order = Array.from({ length: cols * rows }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }

  stage.append(cover);
  let gone = 0;
  let start: number | undefined;
  const step = (now: number) => {
    start ??= now;
    const due = Math.floor(easeOut(Math.min(1, (now - start) / DURATION_MS)) * order.length);
    for (; gone < due; gone++) ctx.clearRect(order[gone]! % cols, Math.floor(order[gone]! / cols), 1, 1);
    if (gone < order.length) requestAnimationFrame(step);
    else cover.remove();
  };
  requestAnimationFrame(step);
}
