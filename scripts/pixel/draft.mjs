// Usage: node scripts/pixel/draft.mjs <module> [exportName] [--clip <name>] [--ref <module> [exportName]] [--out <png>]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Img, encodePNG } from './lib.mjs';

const MAX_W = 1600;
const MAX_H = 1600;
const PAD = 8;
const GAP = 4;
const TEXT = 2;
const BG = [168, 168, 168, 255];
const CELL = [184, 184, 184, 255];
const INK = [24, 24, 24, 255];
const PIVOT = [255, 0, 255, 255];
const FONT = Object.fromEntries(
  'a25755 b65656 c34443 d65556 e74647 f74644 g34553 h55755 i72227 j11152 k55655 l44447 m57755 n65555 o25552 p65644 q25563 r65655 s34216 t72222 u55557 v55552 w55775 x55255 y55222 z71247 075557 126227 271747 371317 455711 574717 674757 771122 875757 975717 .00002 -00700 ×05250'
    .split(' ')
    .map((g) => [g[0], [...g.slice(1)].map(Number)]),
);

const args = { main: [], ref: [], out: null, clip: null };
let into = args.main;
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === '--ref') into = args.ref;
  else if (a === '--out') args.out = process.argv[++i];
  else if (a === '--clip') args.clip = process.argv[++i];
  else into.push(a);
}
if (args.main.length < 1 || args.main.length > 2 || args.ref.length > 2 || (into === args.ref && !args.ref.length) || args.clip === undefined) {
  console.error('usage: node scripts/pixel/draft.mjs <module> [exportName] [--clip <name>] [--ref <module> [exportName]] [--out <png>]');
  process.exit(1);
}

async function load([file, only], ref) {
  const path = resolve(file);
  const mod = await import(pathToFileURL(path).href).catch((e) => {
    throw new Error(`${file}: ${e?.message ?? e}`);
  });
  const src = readFileSync(path, 'utf8');
  const at = (name) => {
    const i = src.search(new RegExp(`export\\s+(?:const|let|var|function|class)\\s+${name}\\b`));
    return i < 0 ? Infinity : i;
  };
  const names = only ? [only] : Object.keys(mod).filter((k) => mod[k]?.clips).sort((a, b) => at(a) - at(b) || 0);
  if (!names.length || !mod[names[0]]?.clips) throw new Error(`${file}: ${only ? `no asset export ${only}` : 'no asset exports'}`);
  return names.map((name) => ({ name, ref, asset: mod[name] }));
}

function render({ name, ref, asset }) {
  const all = Object.entries(asset.clips);
  const match = all.filter(([clip]) => clip === args.clip);
  const picked = ref ? (match.length ? match : all).slice(0, 1) : args.clip ? match : all;
  return picked.map(([clip, spec]) => {
    const id = `${name}.${clip}`;
    const fails = [];
    const frames = Array.from({ length: spec.frames }, (_, i) => {
      let f;
      try {
        f = spec.draw(i);
      } catch (e) {
        fails.push(`${id} frame ${i}: ${e?.message ?? e}`);
        return null;
      }
      if (f instanceof Img && f.w === asset.w && f.h === asset.h) return f;
      fails.push(`${id} frame ${i}: not an Img of ${asset.w}x${asset.h}`);
      return null;
    });
    return { name, ref, asset, clip, id, spec, frames, fails };
  });
}

function check({ asset: { w, h }, id, frames, fails }) {
  const sides = { top: [], bottom: [], left: [], right: [] };
  const colors = new Set();
  let [x0, x1, y0, y1] = [w, -1, h, -1];
  frames.forEach((f, i) => {
    if (!f) return colors.add(0);
    const hit = new Set();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = (y * w + x) * 4;
        const a = f.d[k + 3];
        colors.add(a ? ((f.d[k] << 24) | (f.d[k + 1] << 16) | (f.d[k + 2] << 8) | a) >>> 0 : 0);
        if (!a) continue;
        [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
        if (a < 255) continue;
        if (y === 0) hit.add('top');
        if (y === h - 1) hit.add('bottom');
        if (x === 0) hit.add('left');
        if (x === w - 1) hit.add('right');
      }
    for (const side of hit) sides[side].push(i);
    if (!f.d.some((v, k) => k % 4 === 3 && v)) fails.push(`${id} frame ${i}: empty`);
  });
  for (const [side, at] of Object.entries(sides)) if (at.length) fails.push(`${id} opaque pixel on the ${side} edge in frames ${at.join(',')}`);
  if (colors.size > 256) fails.push(`${id} ${colors.size} colors, over the 256 an indexed PNG holds`);
  const bytes = frames.map((f) => f && Buffer.from(f.d.buffer, f.d.byteOffset, f.d.byteLength));
  const repeats = [];
  for (let i = 1; i < bytes.length; i++) {
    const j = bytes[i] ? bytes.findIndex((b, k) => k < i && b?.equals(bytes[i])) : -1;
    if (j >= 0) repeats.push(`${j}=${i}`);
  }
  if (bytes.length > 1 && bytes.every((b) => b?.equals(bytes[0]))) fails.push(`${id} every frame is identical`);
  const bounds = x1 < 0 ? 'none' : `x${x0}-${x1} y${y0}-${y1}`;
  return `${id} ${frames.length}f ${w}x${h} bounds ${bounds} colors ${colors.size}${repeats.length ? ` repeats ${repeats.join(',')}` : ''}`;
}

const fit = (n, cw) => Math.max(1, Math.min(n, Math.floor((MAX_W - 2 * PAD + GAP) / (cw + GAP))));
function grid(n, cw, ch) {
  const cols = fit(n, cw);
  return { cols, cw, ch, w: cols * (cw + GAP) - GAP, h: Math.ceil(n / cols) * (ch + GAP) - GAP };
}

function text(img, x, y, s) {
  for (const ch of s.toLowerCase()) {
    (FONT[ch] ?? []).forEach((bits, row) => {
      for (let col = 0; col < 3; col++) if (bits & (4 >> col)) img.rect(x + col * TEXT, y + row * TEXT, TEXT, TEXT, INK);
    });
    x += 4 * TEXT;
  }
}

function cells(img, { asset, frames }, g, s, top, pivot) {
  frames.forEach((f, i) => {
    const x0 = PAD + (i % g.cols) * (g.cw + GAP);
    const y0 = top + Math.floor(i / g.cols) * (g.ch + GAP);
    img.rect(x0, y0, g.cw, g.ch, CELL);
    if (f)
      for (let y = 0; y < f.h; y++)
        for (let x = 0; x < f.w; x++) {
          const p = f.get(x, y);
          if (p) img.rect(x0 + x * s, y0 + y * s, s, s, p);
        }
    if (!pivot) return;
    const [cx, cy] = [x0 + asset.pivot[0] * s, y0 + asset.pivot[1] * s];
    img.rect(cx - 2 * s, cy, 4 * s + 1, 1, PIVOT).rect(cx, cy - 2 * s, 1, 4 * s + 1, PIVOT);
  });
}

function sheet(clips, s) {
  const rows = clips.map((c) => {
    const { w, h } = c.asset;
    const label = `${c.ref ? 'ref ' : ''}${c.name} ${c.clip} ${c.frames.length}f ${c.spec.ms}ms ${c.spec.loop ? 'loop' : 'once'} ${w}×${h}`;
    return { c, label, one: grid(c.frames.length, w, h), big: grid(c.frames.length, w * s, h * s) };
  });
  const width = 2 * PAD + Math.max(...rows.flatMap((r) => [r.one.w, r.big.w, r.label.length * 4 * TEXT]));
  const height = rows.reduce((y, r) => y + 5 * TEXT + r.one.h + r.big.h + 2 * GAP + 2 * PAD, 0);
  const img = new Img(width, height).rect(0, 0, width, height, BG);
  let y = PAD;
  for (const r of rows) {
    text(img, PAD, y, r.label);
    y += 5 * TEXT + GAP;
    cells(img, r.c, r.one, 1, y, false);
    y += r.one.h + GAP;
    cells(img, r.c, r.big, s, y, true);
    y += r.big.h + 2 * PAD;
  }
  return img;
}

let entries;
try {
  entries = [...(await load(args.main, false)), ...(args.ref.length ? await load(args.ref, true) : [])];
} catch (e) {
  console.log(`FAIL\n${e?.message ?? e}`);
  process.exit(1);
}
const clips = entries.flatMap(render);
if (args.clip && !clips.some((c) => !c.ref)) {
  console.log(`FAIL\nno clip ${args.clip}`);
  process.exit(1);
}
const own = clips.filter((c) => !c.ref);
const lines = own.map(check);
const out = resolve(args.out ?? join(dirname(resolve(args.main[0])), 'contact.png'));
const scales = [4, 3, 2].filter((s) => clips.every((c) => c.asset.w * s <= MAX_W - 2 * PAD));
const img = scales.map((s) => sheet(clips, s)).find((img) => img.h <= MAX_H) ?? sheet(clips, scales.at(-1) ?? 1);
writeFileSync(out, encodePNG(img));
if (img.h > MAX_H) lines.push(`sheet ${img.w}x${img.h}, over ${MAX_H} px tall: pass --clip to view one clip`);
const fails = own.flatMap((c) => c.fails);
console.log([...lines, out, ...(fails.length ? ['FAIL', ...fails] : ['PASS'])].join('\n'));
process.exitCode = fails.length ? 1 : 0;
