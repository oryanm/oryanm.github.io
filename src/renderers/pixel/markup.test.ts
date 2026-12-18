import { describe, expect, it } from 'vitest';
import { deriveEnvironment, homeOf, openSession, parseOverride, pictureOf, scene, standsAt, type Layout, type ObjectId, type Placement } from '../../garden';
import { art, clipStyle, poseIn } from './markup';

const place = { label: 'Test', lat: 0, lon: 0, timeZone: 'UTC' };
const env = (search: string) => deriveEnvironment(undefined, place, 0, parseOverride(search));
const homes = Object.fromEntries(scene.objects.map((o) => [o.id, homeOf(o)])) as Layout;

// The strip the page shows for `id` in `layout` under the query `search`, as render() in mount.ts picks it.
const strip = (layout: Layout, id: ObjectId, search: string) => {
  const o = scene.byId.get(id)!;
  return clipStyle(art[o.sprite], pictureOf(o, poseIn(layout, id), env(search).weather));
};

describe('the picture the man shows', () => {
  const poses: [string, string, Placement | null, string, string][] = [
    ['standing', 'day', { kind: 'ground', at: { u: 13, v: 21 } }, 'idle', 'idleSweater'],
    ['on the left bench', 'day', { kind: 'docked', feature: 'benchLeft' }, 'sit', 'sitSweater'],
    ['on the right bench', 'day', { kind: 'docked', feature: 'benchRight' }, 'sit', 'sitSweater'],
    ['in the hammock', 'day', { kind: 'docked', feature: 'hammock' }, 'nap', 'napSweater'],
    ['at the fire', 'night', { kind: 'docked', feature: 'bonfire' }, 'warm', 'warmSweater'],
    ['at the door', 'day', { kind: 'with', object: 'links' }, 'gaze', 'gazeSweater'],
    ['in the tent', 'night', null, 'sleep', 'sleep'],
  ];
  for (const [where, time, placement, clear, rain] of poses) {
    for (const [weather, want] of [['clear', clear], ['rain', rain]]) {
      it(`${where} in ${weather} weather shows man-${want}`, () => {
        const layout = { ...homes, about: placement ?? homes.about };
        expect(strip(layout, 'about', `?time=${time}&weather=${weather}`)).toContain(`/man-${want}.`);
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
    session.send({ type: 'finish', at: doorFoot, env: env('?time=day&weather=clear') });
    return session.read().layout;
  };

  it('stays shut when the book is dropped on it', () => {
    expect(strip(dropOnDoor('virtues'), 'links', '?time=day')).toContain('/door-idle.');
  });

  it('opens when the man is dropped on it', () => {
    expect(strip(dropOnDoor('about'), 'links', '?time=day')).toContain('/door-open.');
  });
});
