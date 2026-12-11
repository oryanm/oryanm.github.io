// World units are tiles on the ground plane. Pixels exist only in the projection.
export type UV = Readonly<{ u: number; v: number }>;
export type Polygon = readonly UV[];
export type Point = Readonly<{ x: number; y: number }>;

// 2:1 dimetric tile, in world pixels at scale 1. Emitted into CSS as --tw/--th by worldVars().
export const TILE = { w: 64, h: 32 } as const;

// The fixed world box, in world pixels at scale 1. Renderers scale it to fit the window.
export const WORLD = { w: 1920, h: 1130, origin: { x: 960, y: 210 } } as const;

// Legal ground: inside `walkable`, outside every `blocked` polygon.
export type Ground = Readonly<{ walkable: Polygon; blocked: readonly Polygon[] }>;

// How far off an edge a nudged or corrected object lands, in tiles.
const MARGIN = 0.35;

export function toScreen(p: UV): Point {
  return {
    x: WORLD.origin.x + ((p.u - p.v) * TILE.w) / 2,
    y: WORLD.origin.y + ((p.u + p.v) * TILE.h) / 2,
  };
}

export function toGrid(p: Point): UV {
  const a = (p.x - WORLD.origin.x) / (TILE.w / 2);
  const b = (p.y - WORLD.origin.y) / (TILE.h / 2);
  return { u: (a + b) / 2, v: (b - a) / 2 };
}

// Self-contained on purpose: the pre-paint script inlines it via Function.prototype.toString.
export function inPolygon(p: UV, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.v > p.v !== b.v > p.v && p.u < ((b.u - a.u) * (p.v - a.v)) / (b.v - a.v) + a.u) inside = !inside;
  }
  return inside;
}

export function isLegal(ground: Ground, p: UV): boolean {
  return inPolygon(p, ground.walkable) && !ground.blocked.some((poly) => inPolygon(p, poly));
}

export function nearestLegal(ground: Ground, p: UV): UV {
  if (isLegal(ground, p)) return p;
  return closestLegalOnEdges(ground, [ground.walkable, ...ground.blocked], p) ?? centroid(ground.walkable);
}

// The nearest legal spot just outside `feature`, for a drop that lands on a feature with no rule.
export function nudgeOff(ground: Ground, feature: Polygon, at: UV): UV {
  return closestLegalOnEdges(ground, [feature], at) ?? nearestLegal(ground, at);
}

function closestLegalOnEdges(ground: Ground, polys: readonly Polygon[], p: UV): UV | undefined {
  let best: UV | undefined;
  let bestD = Infinity;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      const q = closestOnSegment(a, b, p);
      const len = Math.hypot(b.u - a.u, b.v - a.v);
      const n = { u: -(b.v - a.v) / len, v: (b.u - a.u) / len };
      for (const side of [1, -1]) {
        const c = { u: q.u + n.u * MARGIN * side, v: q.v + n.v * MARGIN * side };
        const d = Math.hypot(c.u - p.u, c.v - p.v);
        if (d < bestD && isLegal(ground, c)) {
          best = c;
          bestD = d;
        }
      }
    }
  }
  return best;
}

function closestOnSegment(a: UV, b: UV, p: UV): UV {
  const du = b.u - a.u;
  const dv = b.v - a.v;
  const t = Math.max(0, Math.min(1, ((p.u - a.u) * du + (p.v - a.v) * dv) / (du * du + dv * dv)));
  return { u: a.u + t * du, v: a.v + t * dv };
}

function centroid(poly: Polygon): UV {
  const s = poly.reduce((acc, p) => ({ u: acc.u + p.u, v: acc.v + p.v }), { u: 0, v: 0 });
  return { u: s.u / poly.length, v: s.v / poly.length };
}

// Inline style for a piece's ground position. projection.css turns --u/--v into transform and depth.
export function uv(p: UV): string {
  return `--u:${round(p.u)};--v:${round(p.v)}`;
}

export function setUV(el: HTMLElement, p: UV): void {
  el.style.setProperty('--u', String(round(p.u)));
  el.style.setProperty('--v', String(round(p.v)));
}

// Inline style for the world root: the constants projection.css reads.
export function worldVars(): string {
  return `--tw:${TILE.w};--th:${TILE.h};--ox:${WORLD.origin.x};--oy:${WORLD.origin.y};--world-w:${WORLD.w};--world-h:${WORLD.h}`;
}

// Largest scale at which the world box fits the viewport.
export function fitScale(viewW: number, viewH: number): number {
  return Math.min(viewW / WORLD.w, viewH / WORLD.h);
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
