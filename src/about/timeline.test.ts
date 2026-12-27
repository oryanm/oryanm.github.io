import { expect, test } from 'vitest';
import type { Beat, Line } from './script';
import { script } from './script';
import { type Frame, timeline } from './timeline';

const glados = (text: string): Line => ({ voice: 'glados', text });
const play = (...beats: Beat[]) => timeline(beats);
const newest = ({ lines }: Frame) => (lines.at(-1) ?? []).map(({ text }) => text).join('');
const lasts = (frames: readonly Frame[]) => frames.reduce((sum, { ms }) => sum + ms, 0);

test('a line is typed a character at a time, and stays up to be read', () => {
  const frames = play({ lines: [glados('Oh.')] });
  expect([...new Set(frames.map(newest))]).toEqual(['', 'O', 'Oh', 'Oh.']);
  expect(lasts(frames.filter((frame) => newest(frame) === 'Oh.'))).toBeGreaterThan(1000);
});

test('one glitch takes its sentence with it', () => {
  const texts = play({ lines: [glados('I know the answer. It is ▒')] }).map(newest);
  expect(texts).toContain('I know the answer. It is ');
  expect(texts.at(-2)!.trim()).toBe('I know the answer.');
});

test('the other glitch breaks its word at its full length, and gives it back', () => {
  const frames = play({ lines: [glados('My ~hobbies.~')] });
  const mending = frames.slice(frames.findLastIndex((frame) => newest(frame) === 'My hobb▒') + 1).filter(({ lines }) => lines.flat().some(({ kind }) => kind === 'noise'));
  expect(mending.length).toBeGreaterThan(3);
  expect(new Set(mending.map((frame) => newest(frame).length))).toEqual(new Set(['My hobbies.'.length]));
  expect(newest(frames.at(-2)!)).toBe('My hobbies.');
});

test('a system line blinks twice, then fades away', () => {
  const frames = play({ lines: [{ voice: 'system', text: '[Done.]' }] });
  const opacities = frames.flatMap(({ lines }) => lines.flat()).filter(({ kind }) => kind === 'system').map(({ opacity }) => opacity!);
  expect(opacities.filter((opacity, i) => opacity === 0 && opacities[i + 1] === 1)).toHaveLength(2);
  const fade = opacities.slice(opacities.lastIndexOf(1));
  expect(fade).toEqual(fade.toSorted((a, b) => b - a));
  expect(fade.length).toBeGreaterThan(5);
  expect(fade.at(-1)).toBe(0);
});

test('the screen clears for five seconds before "You are still here."', () => {
  const frames = timeline(script);
  const typing = frames.findIndex((frame) => newest(frame) === 'Y' && frame.firstBeat > 0);
  const blank = frames[typing - 1]!;
  expect(blank).toMatchObject({ lines: [], ms: 5000, firstBeat: blank.beat });
  expect(newest(frames.findLast(({ beat }) => beat === blank.beat)!)).toBe('You are still here.');
});
