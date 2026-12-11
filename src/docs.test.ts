import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('..', import.meta.url).pathname;
const roots = ['src', 'scripts', 'art', 'public', 'integrations', '.github'];
const pathRe = new RegExp(`(?<![\\w/.-])(?:\\./)?((?:${roots.map((r) => r.replace('.', '\\.')).join('|')})/[\\w./\\[\\]-]*[\\w\\]])`, 'g');
const commentRe = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?:\/\/|#)\s.*$/gm;

const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter(
    (f) =>
      /\.(md|ts|mjs|astro|css|yml)$/.test(f) &&
      !f.endsWith('.generated.ts') &&
      !f.startsWith('src/content/') &&
      existsSync(join(root, f)),
  );
const ignored = readFileSync(join(root, '.gitignore'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((line) => line.replace(/\/$/, ''));

const exists = (path: string) =>
  existsSync(join(root, path)) || ignored.some((g) => path === g || path.startsWith(`${g}/`));

function prose(file: string, src: string): { at: number; text: string }[] {
  if (file.endsWith('.md')) return [{ at: 0, text: src }];
  return [...src.matchAll(commentRe)].map((m) => ({ at: m.index, text: m[0] }));
}

describe('docs', () => {
  it('every repo path a doc or comment names exists', () => {
    const dead = tracked.flatMap((file) => {
      const src = readFileSync(join(root, file), 'utf8');
      return prose(file, src).flatMap(({ at, text }) =>
        [...text.matchAll(pathRe)]
          .filter((m) => !exists(m[1]!))
          .map((m) => `${file}:${src.slice(0, at + m.index).split('\n').length} names ${m[1]}`),
      );
    });
    expect(dead).toEqual([]);
  });
});
