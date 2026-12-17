// Build one sprite: run <dir>/model.py in Blender, then turn its passes into pixels with <dir>/sprite.mjs.
//
//   node build.mjs <dir> [--repo <root>] [--pixels] [--passes cycles] [--save-model] [flags for model.py]
//
// --pixels skips Blender and reuses <dir>/passes. $BLENDER overrides where Blender is.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare } from './compare.mjs';
import { pixelizer } from './pixelize.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const take = (name) => {
	const i = args.indexOf(name);
	return i < 0 ? null : args.splice(i, 2)[1];
};
const repo = resolve(take('--repo') ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim());
const pixels = args.includes('--pixels');
const [dir, ...flags] = args.filter((a) => a !== '--pixels');
if (!dir || dir.startsWith('-')) throw new Error('usage: node build.mjs <dir> [--repo <root>] [--pixels] [flags for model.py]');
const root = resolve(dir);

if (!pixels) {
	const mac = '/Applications/Blender.app/Contents/MacOS/Blender';
	const blender = process.env.BLENDER ?? (existsSync(mac) ? mac : 'blender');
	mkdirSync(join(root, 'passes'), { recursive: true });
	execFileSync(
		blender,
		// Smoothing rounds differently with another thread count, so a pinned one keeps a rebuild byte-identical.
		['-b', '--factory-startup', '-t', '6', '--python-exit-code', '1', '--python-expr', `import sys; sys.dont_write_bytecode = True; sys.path.insert(0, ${JSON.stringify(here)})`,
			'-P', join(root, 'model.py'), '--', '--out', join(root, 'passes'), ...flags],
		{ stdio: 'inherit' },
	);
}

const name = basename(root);
const { Img, P, encodePNG, picture, lawn, load, shadowsOf, sprite } = await pixelizer({ repo, config: (await import(join(root, 'sprite.mjs'))).default });
const out = join(root, 'out');
mkdirSync(out, { recursive: true });
const save = (file, img) => writeFileSync(join(out, `${file}.png`), encodePNG(img));
const pass = load(join(root, 'passes'));
const { meta } = pass;
const [W, H] = meta.frame;
const shadows = shadowsOf(pass);
const sprites = [1, 2, 4].map((scale) => {
	const s = sprite(pass, scale, shadows);
	save(`${name}-${scale}x`, s.full);
	if (scale === 1) save(`${name}-strip`, s.bare);
	return s.full;
});
save('scales', compare({ Img, P }, sprites.map((img, i) => ({ label: `${2 ** i}x`, img }))));

const { art, extras } = await import(join(repo, 'src/renderers/pixel/art.generated.ts'));
const drawn = async (id) => {
	const { frame: f, pivot } = art[id] ?? extras[id];
	return { img: new Img(f.w, f.h).blit(await picture(`${id}-idle`), 0, 0), pivot };
};
const [statue, man] = [await drawn('statue'), await drawn('man')];
const foot = Math.floor(meta.pivot[1]), line = Math.max(108, foot + 12);
const garden = lawn(W + 142, line + 22);
garden.blit(statue.img, 9, line - statue.pivot.y);
garden.blit(sprites[0], 76, line - foot);
garden.blit(man.img, W + 52, line - man.pivot.y);
const large = new Img(garden.w * 5, garden.h * 5);
for (let y = 0; y < garden.h; y++) for (let x = 0; x < garden.w; x++) large.rect(x * 5, y * 5, 5, 5, garden.get(x, y));
save('garden', large);
console.log(`wrote ${out}`);
console.log(`fromStrips('${name}', { w: ${W}, h: ${H}, pivot: [${meta.pivot.map(Math.floor).join(', ')}], clips: { idle: { frames: 1, ms: 1000, loop: true } } }, { idle: { shadow: ${JSON.stringify(shadows)} } })`);
