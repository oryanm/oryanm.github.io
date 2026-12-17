// Build an animal's clips: render every frame with <dir>/model.py, pixelize it, and join the strips, sheets and GIFs.
//
//   node animate.mjs <dir> [--clip sit] [--only 3,4] [--pixels] [--look] [--jobs 6] [--repo <root>]
//
// <dir>/model.py   gets --clip, --frame and --out, and writes the passes of that one frame. It may also write
//                  motion.json there, which sprite.mjs gets back as `motion`. Its `paws`, { name: [x, y, lift] }, are checked for sliding in a clip with no stride.
// <dir>/sprite.mjs the options, as for build.mjs. `shadows` may be a function of { clip, frame, motion }.
// <dir>/clips.mjs  { clips: { name: { frames, ms, loop, play, stride } }, scene: { size, start, drop, play } }
//
// `play` lists which rendered frame each frame of the strip shows, so a clip can hold or repeat one. --pixels skips
// Blender. --look also saves the 8x previews side by side. $BLENDER overrides where Blender is. The GIFs need ffmpeg,
// and --look needs ImageMagick.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, clipOf } from './check.mjs';
import { pixelizer } from './pixelize.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [HALF_TILE_W, HALF_TILE_H] = [32, 16];
const args = process.argv.slice(2);
const take = (name) => {
	const i = args.indexOf(name);
	return i < 0 ? null : args.splice(i, 2)[1];
};
const flag = (name) => {
	const i = args.indexOf(name);
	return i >= 0 && !!args.splice(i, 1);
};
const repo = resolve(take('--repo') ?? execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim());
const [onlyClip, only, jobs] = [take('--clip'), take('--only')?.split(',').map(Number), Number(take('--jobs') ?? 6)];
const [pixels, look] = [flag('--pixels'), flag('--look')];
const [dir] = args.map((a) => resolve(a));
if (!dir || args.length > 1) throw new Error('usage: node animate.mjs <dir> [--clip name] [--only 3,4] [--pixels] [--look] [--jobs 6] [--repo <root>]');

const name = basename(dir);
const { clips, scene } = (await import(join(dir, 'clips.mjs'))).default;
const config = (await import(join(dir, 'sprite.mjs'))).default;
const unknown = (clip) => !Object.hasOwn(clips, clip);
const stray = scene?.play.map(clipOf).find(unknown);
if (stray) throw new Error(`scene.play names "${stray}", and clips.mjs has no such clip`);
if (onlyClip && unknown(onlyClip)) throw new Error(`--clip names "${onlyClip}", and clips.mjs has no such clip`);
const { Img, P, encodePNG, lawn, layers, load, shadowsOf, sprite } = await pixelizer({ repo, config });
const out = join(dir, 'out');
mkdirSync(out, { recursive: true });
const save = (file, img) => writeFileSync(join(out, file), encodePNG(img));
const at = (clip, i) => join(dir, 'passes', clip, String(i).padStart(2, '0'));

const mac = '/Applications/Blender.app/Contents/MacOS/Blender';
const blender = process.env.BLENDER ?? (existsSync(mac) ? mac : 'blender');
function render({ clip, frame }) {
	const to = at(clip, frame);
	rmSync(to, { recursive: true, force: true });
	mkdirSync(to, { recursive: true });
	return new Promise((done, fail) => {
		// Smoothing rounds differently with another thread count, so a pinned one keeps a rebuild the same.
		const run = spawn(blender, ['-b', '--factory-startup', '-t', '6', '--python-exit-code', '1',
			'--python-expr', `import sys; sys.dont_write_bytecode = True; sys.path.insert(0, ${JSON.stringify(here)})`,
			'-P', join(dir, 'model.py'), '--', '--out', to, '--clip', clip, '--frame', String(frame), '--no-turnaround']);
		let log = '';
		for (const pipe of [run.stdout, run.stderr]) pipe.on('data', (d) => (log += d));
		run.on('close', (code) => {
			for (const line of log.split('\n')) if (line.includes('WARNING')) console.log(`${clip} ${frame}: ${line}`);
			code ? fail(new Error(`${clip} ${frame} failed\n${log}`)) : done();
		});
	});
}
const wanted = Object.entries(clips).filter(([c]) => !onlyClip || c === onlyClip);
if (!pixels) {
	const queue = wanted.flatMap(([clip, { frames }]) => [...Array(frames).keys()].filter((i) => !only || only.includes(i)).map((frame) => ({ clip, frame })));
	if (!queue.length) throw new Error(`--only ${only} names no frame of ${wanted.map(([clip]) => clip).join(', ')}`);
	const started = Date.now();
	const worker = async () => {
		while (queue.length) await render(queue.shift());
	};
	const count = queue.length;
	await Promise.all(Array.from({ length: jobs }, worker));
	console.log(`rendered ${count} frames in ${Math.round((Date.now() - started) / 1000)} s`);
}

const handoff = join(dir, 'handoff');
const isBuilt = (file) => ['clips.json', 'sheet.png', 'sequence.gif'].includes(file) || (file.startsWith(`${name}-`) && file.endsWith('.png'));
for (const file of existsSync(handoff) ? readdirSync(handoff).filter(isBuilt) : []) rmSync(join(handoff, file));
const rendered = (clip, i) => layers.every((layer) => existsSync(join(at(clip, i), layer, 'meta.json')));
const missing = Object.entries(clips).map(([clip, { frames }]) => [clip, [...Array(frames).keys()].filter((i) => !rendered(clip, i))]);
const ready = Object.entries(clips).filter((_, i) => !missing[i][1].length);
const tellMissing = () => {
	for (const [clip, frames] of missing) if (frames.length) console.log(`${clip} is left out and handoff/ is not written, because frames ${frames.join(', ')} have no passes. Render them with --clip ${clip} --only ${frames.join(',')}`);
};
const built = {};
for (const [clip, spec] of ready) {
	const poses = [...Array(spec.frames).keys()].map((frame) => {
		const told = join(at(clip, frame), 'motion.json');
		const motion = existsSync(told) ? JSON.parse(readFileSync(told, 'utf8')) : {};
		const pass = load(at(clip, frame));
		const shadows = shadowsOf(pass, { clip, frame, motion });
		const one = (scale) => sprite(pass, scale, shadows, motion);
		return { motion, pass, small: one(1), large: one(4) };
	});
	const play = spec.play ?? poses.map((_, i) => i);
	built[clip] = { ...spec, play, poses, shown: play.map((i) => poses[i]) };
}
if (!ready.length) {
	tellMissing();
	console.log(`No clip has all its frames in ${join(dir, 'passes')} yet, so there is no strip to join.`);
	process.exit(0);
}
const frames = Object.entries(built).flatMap(([clip, { poses }]) => poses.map(({ pass: { meta } }, i) => ({ clip, i, box: [...meta.frame, ...meta.pivot] })));
const [W, H, PX, PY] = frames[0].box.map(Math.floor);
const odd = frames.find(({ box }) => String(box) !== String(frames[0].box));
if (odd) throw new Error(`${odd.clip} ${odd.i} has frame and pivot ${odd.box}, and ${frames[0].clip} 0 has ${frames[0].box}: every frame needs the same`);
const zoom = (src, k) => {
	const img = new Img(src.w * k, src.h * k);
	for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
		const c = src.get(x, y);
		if (c) img.rect(x * k, y * k, k, k, c);
	}
	return img;
};
const row = (imgs) => imgs.reduce((all, img, i) => all.blit(img, i * img.w, 0), new Img(imgs[0].w * imgs.length, imgs[0].h));
function sheet(imgs, across) {
	const { w, h } = imgs[0];
	const all = new Img(w * across, h * Math.ceil(imgs.length / across)).rect(0, 0, w * across, h * Math.ceil(imgs.length / across), P.grass[5]);
	imgs.forEach((img, i) => all.blit(img, (i % across) * w, Math.floor(i / across) * h));
	return all;
}

function gif(file, shots) {
	const tmp = mkdtempSync(join(tmpdir(), 'clip-'));
	const images = new Map();
	const list = shots.map(([img, ms]) => {
		if (!images.has(img)) {
			images.set(img, join(tmp, `${images.size}.png`));
			writeFileSync(images.get(img), encodePNG(img));
		}
		// Without its own frame rate a still counts in 25ths of a second, and 60 ms becomes 40 or 80.
		return `file '${images.get(img)}'\noption framerate 100\nduration ${ms / 1000}`;
	});
	writeFileSync(join(tmp, 'list.txt'), `${list.join('\n')}\n`);
	execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-fps_mode', 'vfr',
		'-filter_complex', '[0]settb=1/100,split[p][v];[p]palettegen=reserve_transparent=0:stats_mode=full[pal];[v][pal]paletteuse=dither=none',
		'-loop', '0', '-final_delay', String(Math.round(shots.at(-1)[1] / 10)), file]);
	rmSync(tmp, { recursive: true });
}

for (const [clip, { shown, poses, ms }] of Object.entries(built)) {
	save(`${name}-${clip}.png`, row(shown.map((s) => s.small.full)));
	save(`${name}-${clip}-bare.png`, row(shown.map((s) => s.small.bare)));
	save(`${clip}-sheet.png`, sheet(poses.map((s) => zoom(s.small.full, 4)), 7));
	save(`${clip}-sheet-fine.png`, sheet(poses.map((s) => s.large.full), 7));
	gif(join(out, `${clip}.gif`), shown.map((s) => [zoom(new Img(W, H).rect(0, 0, W, H, P.grass[5]).blit(s.small.full, 0, 0), 4), ms]));
	if (look)
		execFileSync('magick', ['montage', ...poses.map((_, i) => join(at(clip, i), layers.at(-1), 'beauty.png')), '-background', P.grass[5], '-tile', '5x', '-geometry', `${W * 6}x${H * 6}+2+2`, join(out, `${clip}-look.png`)]);
}
const blank = new Img(W * 4, H * 4);
save('sheet.png', sheet(Object.values(built).flatMap(({ shown }) => [...shown.map((s) => zoom(s.small.full, 4)), ...Array((8 - (shown.length % 8)) % 8).fill(blank)]), 8));
writeFileSync(join(out, 'clips.json'), `${JSON.stringify(Object.fromEntries(Object.entries(built).map(([c, { play, ms, loop, stride }]) => [c, { frames: play.length, ms, loop: !!loop, ...(stride && { stride }) }])), null, 2)}\n`);

if (scene && scene.play.every((c) => built[clipOf(c)])) {
	const K = 4, [w, h] = scene.size;
	const ground = zoom(lawn(w, h), K);
	let [x, y] = scene.start;
	const shots = [];
	for (const step of scene.play) {
		const { shown, ms, stride = 0 } = built[clipOf(step)];
		(step.startsWith('-') ? [...shown].reverse() : shown).forEach((s, i) => {
			const go = (i / shown.length) * stride;
			const img = ground.clone().blit(zoom(s.small.full, K), Math.round((x - HALF_TILE_W * go) * K) - PX * K, Math.round((y + HALF_TILE_H * go * scene.drop) * K) - PY * K);
			shots.push([img, ms]);
		});
		x -= HALF_TILE_W * stride;
		y += HALF_TILE_H * stride * scene.drop;
	}
	gif(join(out, 'sequence.gif'), shots);
}
check({ built, scene });
console.log(`wrote ${out}`);

tellMissing();
if (ready.length === Object.keys(clips).length) {
	const to = handoff;
	mkdirSync(to, { recursive: true });
	for (const file of [...ready.map(([clip]) => `${name}-${clip}.png`), 'clips.json', 'sheet.png', ...(scene ? ['sequence.gif'] : [])]) copyFileSync(join(out, file), join(to, file));
	console.log(`wrote ${to}`);
	const key = (clip) => (/^[A-Za-z_$][\w$]*$/.test(clip) ? clip : JSON.stringify(clip));
	const spec = Object.entries(built).map(([clip, { play, ms, loop }]) => `${key(clip)}: { frames: ${play.length}, ms: ${ms}, loop: ${!!loop} }`);
	console.log(`fromStrips('${name}', { w: ${W}, h: ${H}, pivot: [${PX}, ${PY}], clips: { ${spec.join(', ')} } })`);
}
