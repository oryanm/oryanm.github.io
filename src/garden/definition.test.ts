import { describe, expect, it } from 'vitest';
import { compileScene, pictureOf, scene, type GardenObject } from './definition';
import { homeOf, standsAt } from './session';
import { isLegal } from './space';

describe('registry', () => {
  it('has the eleven objects and eight features', () => {
    expect(scene.objects.map((o) => o.id).sort()).toEqual(
      ['about', 'blogs', 'darcula-forest', 'frog', 'gql-tools', 'guestbook', 'hermes', 'links', 'pihole', 'stalker', 'virtues'].sort(),
    );
    expect(scene.objects.filter((o) => o.href === null).map((o) => o.id)).toEqual(['frog']);
    expect(Object.keys(scene.features).sort()).toEqual(['benchLeft', 'benchRight', 'bonfire', 'hammock', 'pond', 'tent', 'treeHouse', 'well'].sort());
  });

  it('keeps the number keys of the first six features and puts the benches last', () => {
    expect(scene.featureIds).toEqual(['bonfire', 'treeHouse', 'hammock', 'well', 'pond', 'tent', 'benchLeft', 'benchRight']);
  });

  it('puts every home on legal ground or on a feature the object docks on', () => {
    for (const o of scene.objects) {
      if (typeof o.home === 'string') expect(o.interactions[o.home]?.settle, o.id).toBe('dock');
      else expect(isLegal(scene.ground, o.home), o.id).toBe(true);
    }
  });

  it('resolves former ids to current ones', () => {
    expect(scene.aliases.get('prism')).toBe('gql-tools');
    expect(scene.aliases.get('me')).toBe('about');
  });

  it('orders features by priority, highest first', () => {
    const priorities = scene.featureIds.map((f) => scene.features[f].priority);
    expect(priorities).toEqual([...priorities].sort((a, b) => b - a));
  });
});

describe('pictureOf', () => {
  const man = scene.byId.get('about')!;

  it('dresses the man in his sweater when the weather turns, his t-shirt otherwise', () => {
    for (const w of ['rain', 'storm', 'snow', 'fog'] as const) expect(pictureOf(man, 'sit', w), w).toBe('sitSweater');
    for (const w of ['clear', 'cloud'] as const) expect(pictureOf(man, 'sit', w), w).toBe('sit');
  });

  it('keeps the plain picture with no weather known, in the tent, and for objects without an outfit', () => {
    expect(pictureOf(man, 'idle', undefined)).toBe('idle');
    expect(pictureOf(man, 'sleep', 'snow')).toBe('sleep');
    expect(pictureOf(scene.byId.get('stalker')!, 'idle', 'rain')).toBe('idle');
  });
});

describe('compileScene', () => {
  const base = scene.objects;
  const with_ = (i: number, patch: Partial<GardenObject>) => base.map((o, j) => (j === i ? { ...o, ...patch } : o));

  it('rejects a home inside the pond', () => {
    expect(() => compileScene(with_(0, { home: scene.features.pond.dock }))).toThrow(/blogs: home is not on legal ground/);
  });

  it('rejects duplicate ids and hrefs', () => {
    expect(() => compileScene([...base, { ...base[0]!, home: { u: 6, v: 3 } }])).toThrow(/blogs: duplicate id[\s\S]*duplicate href/);
  });

  it('rejects an alias that collides with a live id', () => {
    expect(() => compileScene(with_(1, { was: ['blogs'] }))).toThrow(/alias blogs is already taken/);
  });

  it('rejects a home on a feature the object does not dock on', () => {
    expect(() => compileScene(with_(0, { home: 'pond' }))).toThrow(/blogs: home is a feature it does not dock on/);
  });

  it('rejects meeting an object that is not there, or one that meets others itself', () => {
    const rule = { clip: 'gaze', hostClip: 'open', say: '' };
    const man = base.findIndex((o) => o.id === 'about');
    expect(() => compileScene(with_(man, { meets: { ghost: rule } as GardenObject['meets'] }))).toThrow(/about: meets unknown object ghost/);
    expect(() => compileScene(with_(0, { meets: { about: rule } }))).toThrow(/blogs: meets about, which meets others itself/);
  });

  it('rejects overlapping homes', () => {
    const first = standsAt(scene, homeOf(base[0]!));
    expect(() => compileScene(with_(1, { home: { u: first.u + 0.5, v: first.v } }))).toThrow(/blogs and links: homes overlap/);
  });

  it('accepts homes that share a dock', () => {
    const atTheFire = base.map((o) => (o.id === 'about' || o.id === 'hermes' ? { ...o, home: 'bonfire' as const } : o));
    expect(() => compileScene(atTheFire)).not.toThrow();
  });

  it('lists every problem at once', () => {
    const bad = with_(0, { home: { u: -5, v: -5 } }).map((o, j) => (j === 1 ? { ...o, was: ['blogs'] } : o));
    expect(() => compileScene(bad)).toThrow(/home is not on legal ground[\s\S]*alias blogs/);
  });
});
