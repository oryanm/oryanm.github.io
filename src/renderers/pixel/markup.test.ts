import { describe, expect, it } from 'vitest';
import { deriveEnvironment, homeOf, openSession, parseOverride, pictureOf, scene, standsAt, type Layout, type ObjectId, type Placement } from '../../garden';
import { art, clipStyle, poseIn } from './markup';

const place = { label: 'Test', lat: 0, lon: 0, timeZone: 'UTC' };
const env = (weather: string) => deriveEnvironment(undefined, place, 0, parseOverride(`?time=day&weather=${weather}`));
const homes = Object.fromEntries(scene.objects.map((o) => [o.id, homeOf(o)])) as Layout;

// The strip the page shows for `id` in `layout` in `weather`, as render() in mount.ts picks it.
const strip = (layout: Layout, id: ObjectId, weather = 'clear') => {
  const o = scene.byId.get(id)!;
  return clipStyle(art[o.sprite], pictureOf(o, poseIn(layout, id), env(weather).weather));
};

describe('the picture the man shows', () => {
  const poses: [string, Placement | null, string, string][] = [
    ['standing', { kind: 'ground', at: { u: 13, v: 21 } }, 'idle', 'idleSweater'],
    ['on the left bench', { kind: 'docked', feature: 'benchLeft' }, 'sit', 'sitSweater'],
    ['on the right bench', { kind: 'docked', feature: 'benchRight' }, 'sit', 'sitSweater'],
    ['in the hammock', { kind: 'docked', feature: 'hammock' }, 'nap', 'napSweater'],
    ['at the fire', { kind: 'docked', feature: 'bonfire' }, 'warm', 'warmSweater'],
    ['at the door', { kind: 'with', object: 'links' }, 'gaze', 'gazeSweater'],
    ['in the tent', null, 'sleep', 'sleep'],
  ];
  for (const [where, placement, clear, rain] of poses) {
    for (const [weather, want] of [['clear', clear], ['rain', rain]]) {
      it(`${where} in ${weather} weather shows man-${want}`, () => {
        const layout = { ...homes, about: placement ?? homes.about };
        expect(strip(layout, 'about', weather)).toContain(`/man-${want}.`);
      });
    }
  }
});

describe('the door', () => {
  const doorFoot = standsAt(scene, homeOf(scene.byId.get('links')!));
  const dropOnDoor = (id: ObjectId) => {
    const session = openSession(scene, () => {}, { storage: null, subscribe: () => () => {} });
    session.send({ type: 'begin', object: id });
    session.send({ type: 'preview', at: doorFoot });
    session.send({ type: 'finish', at: doorFoot, env: env('clear') });
    return session.read().layout;
  };

  it('stays shut when the book is dropped on it', () => {
    expect(strip(dropOnDoor('virtues'), 'links')).toContain('/door-idle.');
  });

  it('opens when the man is dropped on it', () => {
    expect(strip(dropOnDoor('about'), 'links')).toContain('/door-open.');
  });
});
