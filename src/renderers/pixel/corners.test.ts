import { expect, it } from 'vitest';
import { homeOf, scene, standsAt, toScreen, type SpriteArt, type UV } from '../../garden';
import { art, campTrees, offsetOf, restingClip } from './markup';
import { stampsIn } from './thicket';

const boxOf = ({ pivot, frame }: SpriteArt, at: UV, by = { x: 0, y: 0 }) => {
  const { x, y } = toScreen(at);
  return { x: x - pivot.x + by.x, y: y - pivot.y + by.y, ...frame };
};

it("leaves every object's frame clear of the nearer trees at its home", () => {
  expect(campTrees.length).toBeGreaterThan(0);
  const hidden = scene.objects.filter((o) => {
    const home = homeOf(o);
    const at = standsAt(scene, home);
    const pose = restingClip(o.id, home.kind === 'docked' ? home.feature : undefined);
    const box = boxOf(art[o.sprite], at, offsetOf(o.sprite, pose, 'piece'));
    const meets = (b: typeof box) => b.x < box.x + box.w && box.x < b.x + b.w && b.y < box.y + box.h && box.y < b.y + b.h;
    const nearer = campTrees.filter((t) => t.at.u + t.at.v > at.u + at.v);
    return stampsIn(box).some((s) => s.layer === 'front') || nearer.some((t) => meets(boxOf(t.a, t.at)));
  });
  expect(hidden.map((o) => o.id)).toEqual([]);
});
