import { describe, expect, it } from 'vitest';
import { checkArtSet, requiredClips, type SpriteArt, type SpriteName } from './art';

const sprite = (clips: readonly string[]): SpriteArt => ({
  frame: { w: 32, h: 48 },
  pivot: { x: 16, y: 44 },
  hull: 'polygon(4px 10px, 28px 10px, 28px 48px, 4px 48px)',
  clips: Object.fromEntries(clips.map((c) => [c, { url: `/art/${c}.png`, frames: 4, frameMs: 120, loop: c === 'idle' }])),
});

const complete = (): Record<SpriteName, SpriteArt> =>
  Object.fromEntries(Object.entries(requiredClips()).map(([name, clips]) => [name, sprite(clips)])) as Record<SpriteName, SpriteArt>;

describe('requiredClips', () => {
  it('asks each object for idle plus every clip its interactions play', () => {
    expect([...requiredClips().radio].sort()).toEqual(['fizz', 'idle', 'tune']);
  });

  it('asks the man for his sweater picture of every clip but sleep', () => {
    expect([...requiredClips().man].sort()).toEqual(['gaze', 'gazeSweater', 'idle', 'idleSweater', 'nap', 'napSweater', 'sit', 'sitSweater', 'sleep', 'warm', 'warmSweater']);
  });

  it('asks the door for the clip it shows while the man is with it', () => {
    expect(requiredClips().door).toContain('open');
  });

  it('asks each feature for idle plus its reaction', () => {
    expect([...requiredClips().pond].sort()).toEqual(['idle', 'ripple']);
    expect([...requiredClips().bonfire].sort()).toEqual(['flare', 'idle']);
  });

  it('covers scenery', () => {
    for (const wall of ['wall', 'wallWorn', 'wallBroken', 'wallRubble'] as const) expect(requiredClips()[wall]).toEqual(['idle']);
    expect(requiredClips().forestTree).toEqual(['idle']);
    expect(requiredClips().log).toEqual(['idle']);
  });
});

describe('checkArtSet', () => {
  it('accepts a set that satisfies the contract', () => {
    expect(checkArtSet(complete())).toEqual([]);
  });

  it('names each missing sprite and clip', () => {
    const set = complete();
    const { nap: _, ...rest } = set.man.clips;
    set.man = { ...set.man, clips: rest };
    delete (set as Partial<Record<SpriteName, SpriteArt>>).pond;
    expect(checkArtSet(set)).toEqual(['man: missing clip nap', 'pond: missing sprite']);
  });

  it('names a missing sweater picture, and needs none for sleep', () => {
    const set = complete();
    expect(set.man.clips.sleepSweater).toBeUndefined();
    const { sitSweater: _, ...rest } = set.man.clips;
    set.man = { ...set.man, clips: rest };
    expect(checkArtSet(set)).toEqual(['man: missing clip sitSweater']);
  });

  it('rejects broken geometry and timing', () => {
    const set = complete();
    set.book = { ...set.book, pivot: { x: 99, y: 0 }, hull: 'circle(50%)', clips: { ...set.book.clips, idle: { url: '', frames: 0, frameMs: 0, loop: true } } };
    expect(checkArtSet(set)).toEqual([
      'book: pivot is outside the frame',
      'book: hull is not a CSS polygon() with 3+ points',
      'book.idle: missing url',
      'book.idle: frames must be a positive integer',
      'book.idle: frameMs must be positive',
    ]);
  });
});
