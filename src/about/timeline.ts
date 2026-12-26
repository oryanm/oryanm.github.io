import type { Beat, Voice } from './script';

export type Piece = { text: string; kind?: 'system' | 'noise'; opacity?: number };
export type Frame = { beat: number; firstBeat: number; lines: readonly (readonly Piece[])[]; ms: number };

const PER_CHARACTER: Record<Voice, number> = { gman: 95, glados: 75 };
const HELD = 170;
const BREAK = 400;
const SENTENCE = 500;
const COMMA = 220;
const NOISE = ['▒', '▓░', '█▒#', '░▒%▓▒', '▓░', '▒'];
const NOISE_FRAME = 70;
const NOISE_SHARE = [0.9, 0.6, 0.8, 0.5, 0.6, 0.3, 0.4, 0.1];
const NOISE_SHARE_FRAME = 90;
const SYSTEM: readonly (readonly [opacity: number, ms: number])[] = [
  [1, 600],
  [0, 220],
  [1, 380],
  [0, 220],
  [1, 1100],
  ...Array.from({ length: 12 }, (_, i) => [1 - (i + 1) / 12, 70] as const),
];
const TO_READ = 1300;
const NEXT_BEAT = 700;

const TOKENS = /…\s?|_[^_]+_|~[^~]+~|▒|[^…_~▒]/gu;

const broken = (word: string, amount: number, frame: number) =>
  [...word].map((character, i) => (((i * 7 + frame * 3) % 10) / 10 < amount ? '▒░▓#'[(i + frame) % 4] : character)).join('');

export function timeline(script: readonly Beat[]): Frame[] {
  const frames: Frame[] = [];
  let firstBeat = 0;
  script.forEach(({ lines, blank }, beat) => {
    if (blank) firstBeat = beat;
    const done: Piece[][] = [];
    frames.push({ beat, firstBeat, lines: [], ms: blank ?? NEXT_BEAT });
    for (const { voice, text, silence = SENTENCE } of lines) {
      let typed = '';
      const show = (ms: number, ...extra: Piece[]) => frames.push({ beat, firstBeat, lines: [...done, [{ text: typed }, ...extra]], ms });
      if (voice === 'system') {
        for (const [opacity, ms] of SYSTEM) show(ms, { text, kind: 'system', opacity });
        show(silence);
        continue;
      }
      const type = (character: string, ms: number) => {
        typed += character;
        show(ms);
      };
      for (const [token] of text.matchAll(TOKENS)) {
        if (token.startsWith('…')) show(BREAK);
        else if (token.startsWith('_')) for (const character of token.slice(1, -1)) type(character, HELD);
        else if (token.startsWith('~')) {
          const word = token.slice(1, -1);
          const half = Math.floor(word.length / 2);
          const before = typed;
          for (const character of word.slice(0, half)) type(character, PER_CHARACTER[voice]);
          for (const noise of NOISE) show(NOISE_FRAME, { text: noise, kind: 'noise' });
          typed = before;
          NOISE_SHARE.forEach((amount, frame) => show(NOISE_SHARE_FRAME, { text: broken(word, amount, frame), kind: 'noise' }));
          typed += word;
        } else if (token === '▒') {
          for (const noise of NOISE) show(NOISE_FRAME, { text: noise, kind: 'noise' });
          typed = typed.replace(/[^.]*$/, '');
        } else {
          type(token, PER_CHARACTER[voice]);
          if (/[.?] $/.test(typed)) show(SENTENCE);
          if (token === ',') show(COMMA);
        }
      }
      show(silence);
      done.push([{ text: typed }]);
    }
    frames.push({ beat, firstBeat, lines: done, ms: TO_READ });
  });
  frames.push({ beat: script.length, firstBeat, lines: [], ms: NEXT_BEAT });
  return frames;
}
