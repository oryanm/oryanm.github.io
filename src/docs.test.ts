import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('..', import.meta.url).pathname;
const roots = ['src', 'scripts', 'art', 'public', 'integrations', '.github'];
const pathRe = new RegExp(`(?<![\\w/.-])((?:${roots.map((r) => r.replace('.', '\\.')).join('|')})/[\\w./\\[\\]-]*[\\w\\]])`, 'g');
const commentRe = /(?:\/\/|\/\*|\*|#)\s.*$/;

const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.(md|ts|mjs|astro|css|yml)$/.test(f) && !f.endsWith('.generated.ts') && existsSync(join(root, f)));
const ignored = readFileSync(join(root, '.gitignore'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => line.replace(/\/$/, ''));

const exists = (path: string) =>
  existsSync(join(root, path)) || ignored.some((g) => path === g || path.startsWith(`${g}/`));

describe('docs', () => {
  it('every repo path a doc or comment names exists', () => {
    const dead = tracked.flatMap((file) =>
      readFileSync(join(root, file), 'utf8')
        .split('\n')
        .flatMap((line, i) => {
          const text = file.endsWith('.md') ? line : (line.match(commentRe)?.[0] ?? '');
          return [...text.matchAll(pathRe)]
            .map((m) => m[1]!)
            .filter((path) => !exists(path))
            .map((path) => `${file}:${i + 1} names ${path}`);
        }),
    );
    expect(dead).toEqual([]);
  });
});
