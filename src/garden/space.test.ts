import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scene } from './definition';
import { inPolygon, isLegal, nearestLegal, nudgeOff, TILE, toGrid, toScreen, WORLD, type UV } from './space';

const samples: UV[] = [
  { u: 0, v: 0 },
  { u: 7, v: 7 },
  { u: 13.4, v: 0.6 },
  { u: -3, v: 17 },
  { u: 2.25, v: 9.75 },
];

// Evaluates projection.css's own formulas with concrete custom-property values.
function cssProjection(p: UV, pivot = { x: 0, y: 0 }) {
  const css = readFileSync(new URL('./projection.css', import.meta.url), 'utf8');
  const vars: Record<string, number> = { u: p.u, v: p.v, tw: TILE.w, th: TILE.h, ox: WORLD.origin.x, oy: WORLD.origin.y, px: pivot.x, py: pivot.y, layer: 0, sort: 0 };
  const toJs = (expr: string) =>
    expr
      .replace(/var\(--([\w-]+)(?:,\s*([-\d.]+))?\)/g, (_, name: string) => String(vars[name]))
      .replace(/round\(nearest,\s*/g, 'Math.round((')
      .replace(/,\s*1\)/g, '))')
      .replace(/\*\s*1px/g, '')
      .replace(/calc\(/g, '(');
  const evaluate = (expr: string) => Function(`return ${toJs(expr)}`)() as number;
  const translate = css.match(/translate:\s*([^;]+);/)![1]!.trim();
  const [x, y] = splitTopLevel(translate);
  return { x: evaluate(x!), y: evaluate(y!), z: evaluate(css.match(/z-index:\s*([^;]+);/)![1]!) };
}

function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    if (s[i] === ')') depth--;
    if (depth === 0 && /\s/.test(s[i]!) && i > start) {
      parts.push(s.slice(start, i).trim());
      start = i;
    }
  }
  return [...parts, s.slice(start).trim()].filter(Boolean);
}

describe('projection', () => {
  it.each(samples)('toGrid inverts toScreen at %o', (p) => {
    const back = toGrid(toScreen(p));
    expect(back.u).toBeCloseTo(p.u, 9);
    expect(back.v).toBeCloseTo(p.v, 9);
  });

  it.each(samples)('projection.css places %o where toScreen does', (p) => {
    const { x, y } = cssProjection(p);
    expect(x).toBeCloseTo(toScreen(p).x, 6);
    expect(y).toBeCloseTo(toScreen(p).y, 6);
  });

  it('projection.css subtracts the sprite pivot so the foot lands on the ground point', () => {
    const p = { u: 4, v: 5 };
    const { x, y } = cssProjection(p, { x: 20, y: 60 });
    expect(x).toBeCloseTo(toScreen(p).x - 20, 6);
    expect(y).toBeCloseTo(toScreen(p).y - 60, 6);
  });

  it('projection.css draws nearer feet over farther ones', () => {
    expect(cssProjection({ u: 5, v: 5.1 }).z).toBeGreaterThan(cssProjection({ u: 5, v: 5 }).z);
    expect(cssProjection({ u: 3, v: 3 }).z).toBeGreaterThan(cssProjection({ u: -3, v: -3 }).z);
  });

  it('the whole courtyard projects inside the world box', () => {
    for (const c of scene.world.courtyard) {
      const { x, y } = toScreen(c);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(WORLD.w);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(WORLD.h);
    }
  });
});

describe('legality', () => {
  const ground = scene.ground;
  const pond = scene.features.pond.polygon;

  it('open courtyard ground is legal; a feature or the forest is not', () => {
    expect(isLegal(ground, { u: 7, v: 4 })).toBe(true);
    expect(isLegal(ground, scene.features.pond.dock)).toBe(false);
    expect(isLegal(ground, { u: -2, v: 5 })).toBe(false);
  });

  it('nearestLegal leaves legal points alone and pulls outside points to the closest legal spot', () => {
    expect(nearestLegal(ground, { u: 7, v: 4 })).toEqual({ u: 7, v: 4 });
    const pulled = nearestLegal(ground, { u: -2, v: 5 });
    expect(isLegal(ground, pulled)).toBe(true);
    expect(pulled.u).toBeLessThan(1.5);
    expect(pulled.v).toBeCloseTo(5, 1);
  });

  it('nudgeOff lands just outside the feature, on the side the drop came from', () => {
    const drop = { u: scene.features.pond.dock.u, v: scene.features.pond.dock.v + 1.1 };
    const out = nudgeOff(ground, pond, drop);
    expect(isLegal(ground, out)).toBe(true);
    expect(inPolygon(out, pond)).toBe(false);
    expect(out.v).toBeGreaterThan(drop.v);
    expect(Math.hypot(out.u - drop.u, out.v - drop.v)).toBeLessThan(1);
  });
});
