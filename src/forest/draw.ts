// Drawings for the forest pages: the treeline along the footer, the tree rings behind a hero sprite, and fireflies.
// Each one is drawn from a seed, so every build and every page gets the same forest.

type Random = () => number;

export function random(seed: number): Random {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (rnd: Random, a: number, b: number) => a + rnd() * (b - a);
const tenth = (n: number) => Math.round(n * 10) / 10;

export const TREELINE = { width: 1600, height: 200 } as const;

// One spruce as a closed path: tiers that widen toward the ground, then a short trunk.
function spruce(rnd: Random, x: number, base: number, height: number): string {
  const tiers = Math.max(4, Math.min(9, Math.round(height / 15)));
  const half = height * between(rnd, 0.19, 0.25);
  const top = base - height;
  const right: [number, number][] = [];
  const left: [number, number][] = [];
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;
    const y = top + height * 0.93 * Math.pow(t, 0.92);
    const w = half * Math.pow(t, 0.8) * between(rnd, 0.88, 1.1);
    const notch = (height / tiers) * 0.3;
    right.push([x + w, y + 1.5], [x + w * 0.45, y - notch]);
    left.push([x - w * between(rnd, 0.9, 1.08), y + 1.5], [x - w * 0.45, y - notch]);
  }
  right.pop();
  left.pop();
  const trunk = base - height * 0.07;
  const points: [number, number][] = [[x, top], ...right, [x + 2, trunk], [x + 2, base + 6], [x - 2, base + 6], [x - 2, trunk], ...left.reverse()];
  return `M${points.map(([px, py]) => `${tenth(px)} ${tenth(py)}`).join('L')}Z`;
}

export type TreeLayer = Readonly<{ fill: string; d: string }>;

// A row of spruces standing on `base`, with the ground under them filled to the bottom edge.
function layer(rnd: Random, count: number, shortest: number, tallest: number, base: number, fill: string): TreeLayer {
  let d = '';
  for (let i = 0; i < count; i++) {
    const x = (i + between(rnd, 0.1, 0.9)) * (TREELINE.width / count);
    const height = between(rnd, shortest, tallest) * (rnd() < 0.18 ? 0.6 : 1);
    d += spruce(rnd, x, base + between(rnd, -3, 3), height);
  }
  return { fill, d: `${d}M0 ${base - 2}H${TREELINE.width}V${TREELINE.height}H0Z` };
}

// Three rows, far to near. The far row is the lightest, as if seen through mist.
export function treeline(seed = 20261211): readonly TreeLayer[] {
  const rnd = random(seed);
  return [layer(rnd, 52, 50, 96, 152, '#232b1b'), layer(rnd, 34, 78, 138, 176, '#191d15'), layer(rnd, 22, 92, 172, 204, '#0d0f0b')];
}

export function treelineSvg(seed?: number): string {
  const [far, mid, near] = treeline(seed) as [TreeLayer, TreeLayer, TreeLayer];
  const path = (l: TreeLayer) => `<path fill="${l.fill}" d="${l.d}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${TREELINE.width} ${TREELINE.height}" preserveAspectRatio="xMidYMax slice">` +
    `<defs><linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e3a1e" stop-opacity="0"/><stop offset="1" stop-color="#2e3a1e" stop-opacity=".55"/></linearGradient></defs>` +
    `${path(far)}<rect y="90" width="${TREELINE.width}" height="110" fill="url(#mist)"/>${path(mid)}${path(near)}</svg>`
  );
}

export type Ring = Readonly<{ rx: number; ry: number; turn: number; stroke: string; width: number; opacity: number }>;

// Growth rings around the centre of a 300 by 300 box, fading outward. Two of them take the accent colour.
export function rings(seed = 7): readonly Ring[] {
  const rnd = random(seed);
  return Array.from({ length: 11 }, (_, i) => {
    const r = 24 + i * 12.4 + between(rnd, -2.5, 2.5);
    const accent = i === 3 || i === 8;
    return {
      rx: tenth(r + between(rnd, -2, 2)),
      ry: tenth(r * 0.96 + between(rnd, -2, 2)),
      turn: Math.round(between(rnd, -30, 30)),
      stroke: accent ? 'var(--keyword)' : i % 3 ? 'var(--border-variant)' : 'var(--border)',
      width: accent ? 1.2 : 1,
      opacity: tenth(Math.max(0.12, (accent ? 0.75 : 1) - i * 0.075)),
    };
  });
}

export type Firefly = Readonly<{ left: number; top: number; drift: number; blink: number; wait: number; dx: number; dy: number }>;

// `count` fireflies spread over a box: where each one starts, as a percentage, and how it drifts and blinks.
export function fireflies(count: number, seed: number, top: readonly [number, number] = [8, 92]): readonly Firefly[] {
  const rnd = random(seed);
  return Array.from({ length: count }, () => ({
    left: tenth(between(rnd, 4, 96)),
    top: tenth(between(rnd, top[0], top[1])),
    drift: tenth(between(rnd, 6, 13)),
    blink: tenth(between(rnd, 3.2, 6.5)),
    wait: tenth(between(rnd, 0, 6)),
    dx: Math.round(between(rnd, -34, 34)),
    dy: Math.round(between(rnd, -26, 26)),
  }));
}

export const fireflyStyle = (f: Firefly) =>
  `left:${f.left}%;top:${f.top}%;--drift:${f.drift}s;--blink:${f.blink}s;--wait:-${f.wait}s;--dx:${f.dx}px;--dy:${f.dy}px`;
