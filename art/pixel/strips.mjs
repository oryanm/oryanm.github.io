import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG } from '../../scripts/pixel/lib.mjs';
import { Img, softShadow } from './draw.mjs';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../sprites');

export const hasStrip = (name, clip = 'idle') => existsSync(join(DIR, `${name}-${clip}.png`));

// Frames cut from generated pictures (README.md, "What is not in this repo") replace a sprite's drawn clips when
// art/sprites has `<name>-<clip>.png`: `frames` frames of w×h side by side, with no shadow. The spec table stays the
// only source of size, pivot and timing; per clip, `shift` moves the cut figure to where the scene expects it and
// `shadow` lays a soft ground shadow under it, or several, as a list, in the order given. A clip with no strip keeps
// its drawn frames.
export function fromStrips(name, spec, opts = {}) {
  for (const clip of Object.keys(opts)) if (!spec.clips[clip]) throw new Error(`${name}: strip options for unknown clip "${clip}"`);
  const clips = Object.fromEntries(
    Object.entries(spec.clips).map(([clip, c]) => {
      const file = join(DIR, `${name}-${clip}.png`);
      if (!existsSync(file)) return [clip, c];
      const src = decodePNG(readFileSync(file));
      if (src.w !== c.frames * spec.w || src.h !== spec.h) throw new Error(`${file}: strip is ${src.w}×${src.h}, expected ${c.frames} frames of ${spec.w}×${spec.h}`);
      const { shadow, shift: [dx, dy] = [0, 0] } = opts[clip] ?? {};
      const frames = Array.from({ length: c.frames }, (_, i) => {
        const out = new Img(spec.w, spec.h);
        for (const s of typeof shadow?.[0] === 'number' ? [shadow] : (shadow ?? [])) softShadow(out, ...s);
        for (let y = 0; y < spec.h; y++)
          for (let x = 0; x < spec.w; x++) {
            const p = src.get(i * spec.w + x, y);
            if (!p) continue;
            if (!out.in(x + dx, y + dy)) throw new Error(`${file}: shift [${dx}, ${dy}] pushes frame ${i}'s pixel (${x}, ${y}) out of the ${spec.w}×${spec.h} frame`);
            out.set(x + dx, y + dy, p);
          }
        return out;
      });
      return [clip, { ...c, draw: (i) => frames[i] }];
    }),
  );
  return { ...spec, clips };
}
