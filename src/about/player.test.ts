import { expect, test } from 'vitest';
import { playhead } from './player';
import type { Frame } from './timeline';

const frame = (beat: number, text: string, ms: number): Frame => ({ beat, firstBeat: 0, lines: [[{ text }]], ms });
const FRAMES = [frame(0, 'O', 75), frame(0, 'Oh', 75), frame(0, 'Oh.', 1300), frame(1, 'W', 75), frame(1, 'We', 1300)];
const shown = (head: ReturnType<typeof playhead>) => head.frame?.lines[0]![0]!.text;

function started() {
  const head = playhead(FRAMES);
  head.pass(0);
  return head;
}

test('each frame shows for its time, and the last one ends the script', () => {
  const head = started();
  expect(shown(head)).toBe('O');
  head.pass(74);
  expect(shown(head)).toBe('O');
  head.pass(1);
  expect(shown(head)).toBe('Oh');
  let ms = 75;
  while (head.pass(50)) ms += 50;
  expect(Math.abs(ms - 2825)).toBeLessThanOrEqual(50);
});

test('a skip finishes the part and leaves it up to be read, and a second one moves on', () => {
  const head = started();
  head.skip();
  expect(shown(head)).toBe('Oh.');
  for (let ms = 0; ms < 1200; ms += 100) head.pass(100);
  expect(shown(head), 'it stays for as long as if it had been typed').toBe('Oh.');
  head.skip();
  head.pass(16);
  expect(shown(head)).toBe('W');
});

test('a skip does nothing before the first frame or in the last part once it is finished', () => {
  expect(playhead(FRAMES).skip()).toBe(false);
  const head = started();
  while (shown(head) !== 'We') head.pass(50);
  expect(head.skip()).toBe(false);
});

test('a minute in a hidden tab passes for a tenth of a second', () => {
  const head = started();
  head.skip();
  head.pass(60_000);
  expect(shown(head)).toBe('Oh.');
});
