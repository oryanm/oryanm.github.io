import { expect, test } from 'vitest';
import { fireflies, rings, treeline, treelineSvg } from './draw';

test('the same seed draws the same picture, so a rebuild changes no file', () => {
  expect(treelineSvg()).toBe(treelineSvg());
  expect(treeline(3)).toEqual(treeline(3));
  expect(treeline(3)).not.toEqual(treeline(4));
  expect(rings()).toEqual(rings());
  expect(fireflies(9, 5)).toEqual(fireflies(9, 5));
});

test('the treeline is three closed layers of trees', () => {
  const layers = treeline();
  expect(layers).toHaveLength(3);
  for (const layer of layers) expect(layer.d).toMatch(/^M.*Z$/);
});

test('fireflies stay inside the box they fly in', () => {
  const flies = fireflies(40, 1, [8, 92]);
  expect(flies).toHaveLength(40);
  for (const fly of flies) {
    expect(fly.left).toBeGreaterThanOrEqual(0);
    expect(fly.left).toBeLessThanOrEqual(100);
    expect(fly.top).toBeGreaterThanOrEqual(8);
    expect(fly.top).toBeLessThanOrEqual(92);
  }
});
