import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Code outside src/garden may import the core only through src/garden/index.ts and projection.css.
const root = new URL('../..', import.meta.url).pathname;
const garden = join(root, 'src/garden');
const scanned = ['src', 'integrations'].map((d) => join(root, d));
const allowed = new Set([join(garden, 'index.ts'), join(garden, 'index'), garden, join(garden, 'projection.css')]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return p === garden ? [] : files(p);
    return /\.(ts|tsx|js|mjs|astro)$/.test(e.name) ? [p] : [];
  });
}

describe('core boundary', () => {
  it('nothing outside src/garden reaches into its internals', () => {
    const violations = scanned.flatMap(files).flatMap((file) => {
      const src = readFileSync(file, 'utf8');
      const specs = [...src.matchAll(/(?:import|from)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!);
      return specs
        .filter((s) => s.startsWith('.'))
        .map((s) => join(file, '..', s))
        .filter((target) => target.startsWith(garden) && !allowed.has(target))
        .map((target) => `${relative(root, file)} → ${relative(root, target)}`);
    });
    expect(violations).toEqual([]);
  });
});
