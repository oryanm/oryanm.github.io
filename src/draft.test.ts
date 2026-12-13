import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePNG } from '../scripts/pixel/lib.mjs';

const root = new URL('..', import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), 'draft-'));
const draft = (...args: string[]) => spawnSync(process.execPath, [join(root, 'scripts/pixel/draft.mjs'), ...args], { encoding: 'utf8' });

describe('draft', () => {
  it('renders papers to one sheet and passes', () => {
    const out = join(tmp, 'papers.png');
    const run = draft(join(root, 'art/pixel/papers.mjs'), '--out', out);
    expect(run.status).toBe(0);
    const lines = run.stdout.trim().split('\n');
    expect(lines.filter((l) => l.startsWith('papers.')).map((l) => l.split(' ')[0])).toEqual(['papers.idle', 'papers.singe']);
    expect(lines.slice(-2)).toEqual([out, 'PASS']);
    expect(decodePNG(readFileSync(out)).w).toBeLessThanOrEqual(1600);
  });

  it('renders only the clip that --clip names', () => {
    const run = draft(join(root, 'art/pixel/papers.mjs'), '--clip', 'singe', '--out', join(tmp, 'singe.png'));
    expect(run.status).toBe(0);
    expect(run.stdout.split('\n').filter((l) => l.startsWith('papers.')).map((l) => l.split(' ')[0])).toEqual(['papers.singe']);
    expect(draft(join(root, 'art/pixel/papers.mjs'), '--clip', 'nope', '--out', join(tmp, 'nope.png')).stdout).toContain('no clip nope');
  });

  it('fails a frame that touches its edge and names the side', () => {
    const mod = join(tmp, 'edge.mjs');
    writeFileSync(
      mod,
      `import { Img } from '${join(root, 'scripts/pixel/lib.mjs')}';
export const dot = { w: 8, h: 8, pivot: [4, 7], clips: { idle: { frames: 1, ms: 100, loop: true, draw: () => new Img(8, 8).rect(0, 3, 2, 2, '#ff0000') } } };`,
    );
    const run = draft(mod, '--out', join(tmp, 'edge.png'));
    expect(run.status).toBe(1);
    expect(run.stdout).toContain('FAIL\ndot.idle opaque pixel on the left edge');
  });
});
