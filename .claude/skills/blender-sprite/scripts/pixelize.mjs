// Turn a frame's passes into sprites with the options of a sprite.mjs. build.mjs uses it for a still and animate.mjs
// for each frame of a clip.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PASSES = ['id', 'normal', 'depth', 'light', 'ao'];
const TIDY_PASSES = 2;

export async function pixelizer({ repo, config: makeConfig }) {
	const { Img, decodePNG, decodePicture, encodePNG, selout } = await import(join(repo, 'scripts/pixel/lib.mjs'));
	const { softShadow, P, clamp } = await import(join(repo, 'art/pixel/draw.mjs'));
	const config = makeConfig({ P, clamp });
	const {
		materials, shade = defaultShade, cover = 0.48, sharpen = 0.32, kin = 2.5, crease = 2.9, creaseDrop = 1,
		outline = 0.38, clean = false, glint, tidy, detail, rim, layers = [''],
	} = config;

	function defaultShade({ sun, nx, ny, nz, ao }) {
		const sky = 0.5 + 0.5 * (0.89 * ny + 0.454 * nz);
		const fill = clamp(0.43 - 0.38 * nx + 0.21 * ny + 0.42 * nz, 0, 1);
		const back = Math.max(0, nx * 0.84 + ny * 0.54);
		return (0.43 * sun + 0.39 * sky + 0.1 * fill + 0.23 * back ** 3) * (0.35 + 0.65 * ao);
	}

	async function picture(name) {
		const file = ['png', 'webp'].map((ext) => join(repo, 'public/art/pixel', `${name}.${ext}`)).find(existsSync);
		if (!file) throw new Error(`public/art/pixel has no ${name}.png or ${name}.webp`);
		return decodePicture(readFileSync(file));
	}
	const matchTo = {};
	for (const { match } of Object.values(materials)) if (match) matchTo[match.sprite] ??= await picture(match.sprite);

	const block = await picture('ground/lawn');
	function lawn(w, h) {
		const patch = new Img(w, h);
		for (let j = 0; j < h; j += block.h) for (let i = 0; i < w; i += block.w) patch.blit(block, i, j);
		return patch;
	}

	function load(dir) {
		const [base, ...tops] = layers.map((layer) => ({
			meta: JSON.parse(readFileSync(join(dir, layer, 'meta.json'), 'utf8')),
			...Object.fromEntries(PASSES.map((p) => [p, decodePNG(readFileSync(join(dir, layer, `${p}.png`)))])),
		}));
		for (const top of tops) {
			if (String(top.meta.frame) !== String(base.meta.frame)) throw new Error(`${dir}: a layer's frame is ${top.meta.frame} and the first layer's is ${base.meta.frame}, and every layer needs the same`);
			layOver(base, top);
		}
		return base;
	}

	const depthAt = (pass, i) => pass.depth.d[i] + pass.depth.d[i + 1] / 255;

	function layOver(base, top) {
		for (let i = 0; i < base.id.d.length; i += 4) {
			if (!top.id.d[i + 3]) continue;
			const justInFrontOfBase = base.id.d[i + 3] ? depthAt(base, i) - crease - 0.1 : Infinity;
			for (const p of PASSES) base[p].d.set(top[p].d.subarray(i, i + 4), i);
			const d = Math.max(0, Math.min(depthAt(top, i), justInFrontOfBase));
			base.depth.d[i] = Math.floor(d);
			base.depth.d[i + 1] = Math.round((d % 1) * 255);
		}
		Object.assign(base.meta.landmarks, top.meta.landmarks);
	}

	function shadowsOf(pass, frame) {
		if (typeof config.shadows === 'function') {
			if (!frame) throw new Error('sprite.mjs gives its shadows as a function of a frame: build it with animate.mjs');
			return config.shadows(frame);
		}
		const [cx, cy, rx, ry] = pass.meta.footprint;
		return config.shadows ?? [[cx + 1, cy + 1, rx * 1.1 + 2, ry * 1.1 + 2, 0.9].map((v) => Math.round(v * 10) / 10)];
	}

	function blocks(pass, scale) {
		const { meta, id, normal, light, ao, depth } = pass;
		const [W, H] = meta.frame;
		const f = 8 / scale, w = W * scale, h = H * scale;
		const grid = Array(w * h).fill(null);
		for (let y = 0; y < h; y++)
			for (let x = 0; x < w; x++) {
				const votes = new Map();
				let covered = 0;
				for (let j = 0; j < f; j++)
					for (let k = 0; k < f; k++) {
						const i = 4 * ((y * f + j) * id.w + x * f + k);
						if (!id.d[i + 3]) continue;
						covered++;
						const code = id.d[i];
						if (!materials[code]) throw new Error(`sprite.mjs has no material ${code}`);
						const m = (scale === 1 && materials[code].at1x) || code;
						const [nx, ny, nz] = [0, 1, 2].map((c) => normal.d[i + c] / 127.5 - 1);
						const lambert = Math.max(0, nx * meta.sun[0] + ny * meta.sun[1] + nz * meta.sun[2]);
						const b = votes.get(m) ?? { m, n: 0, sum: 0, glint: 0, d: Infinity, part: id.d[i + 1] };
						b.n++;
						if (code === glint?.material) b.glint++;
						b.sum += shade({ sun: light.d[i] / 255, lambert, nx, ny, nz, ao: ao.d[i] / 255, scale, material: code });
						b.d = Math.min(b.d, depth.d[i] + depth.d[i + 1] / 255);
						votes.set(m, b);
					}
				if (covered < cover * f * f) continue;
				const weight = (b) => b.n * (materials[b.m].weight ?? 1);
				const [p] = [...votes.values()].sort((a, b) => weight(b) - weight(a));
				p.v = p.sum / p.n;
				grid[y * w + x] = p;
			}
		return grid;
	}

	function matched(levels, ramp, { sprite, frame }) {
		const ref = matchTo[sprite];
		const hex = (c) => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
		const counts = ramp.map(() => 0);
		for (let y = 0; y < ref.h; y++)
			for (let x = 0; x < frame; x++) {
				const c = ref.get(x, y);
				const step = c ? ramp.indexOf(hex(c)) : -1;
				if (step >= 0) counts[step]++;
			}
		const total = counts.reduce((a, b) => a + b, 0);
		if (!total) throw new Error(`${sprite} has no pixel on the ramp to match`);
		levels.sort((a, b) => a - b);
		let sum = 0;
		const cuts = counts.slice(0, -1).map((n) => levels[Math.min(levels.length - 1, Math.floor(((sum += n) / total) * levels.length))]);
		return (v) => cuts.filter((c) => v > c).length;
	}

	const neighbours = (grid, w, i) => [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w].map((j) => grid[j]).filter(Boolean);
	const isNotch = (n) => n.length > 2;
	const copyOfFarthest = (n) => ({ ...n.sort((a, b) => b.d - a.d)[0] });

	function smoothEdge(grid, w) {
		const next = grid.map((p, i) => {
			const n = neighbours(grid, w, i);
			return p ? (n.length > 1 ? p : null) : isNotch(n) ? copyOfFarthest(n) : null;
		});
		next.forEach((p, i) => (grid[i] = p));
	}

	function loners(grid, w, { materials: may, spurs = [], sideways = [] }) {
		const next = grid.map((p, i) => {
			const n = neighbours(grid, w, i);
			if (!p) return isNotch(n) ? copyOfFarthest(n) : p;
			if (n.length < 2 && (spurs.includes(p.part) || (sideways.includes(p.part) && !grid[i + w]))) return null;
			if (!may.includes(p.m) || n.length < 2 || n.some((q) => q.m === p.m)) return p;
			const count = (m) => n.filter((q) => q.m === m).length;
			const [most] = n.filter((q) => may.includes(q.m)).sort((a, b) => count(b.m) - count(a.m));
			return most ? { ...p, m: most.m, v: most.v } : p;
		});
		next.forEach((p, i) => (grid[i] = p));
	}

	function sprite(pass, scale, shadows, motion) {
		const { meta } = pass;
		const [W, H] = meta.frame;
		const w = W * scale, h = H * scale, grid = blocks(pass, scale);
		if (clean) smoothEdge(grid, w);
		if (scale === 1 && tidy) for (let pass = 0; pass < TIDY_PASSES; pass++) loners(grid, w, tidy);
		for (const [i, p] of grid.entries()) {
			if (!p) continue;
			p.near = [-1, 1, -w, w].map((d) => grid[i + d]).filter(Boolean);
			const same = p.near.filter((q) => q.m === p.m && Math.abs(q.d - p.d) < kin);
			const mean = same.reduce((s, q) => s + q.v, p.v) / (same.length + 1);
			p.level = clamp(p.v + sharpen * (p.v - mean), 0, 1);
		}
		const step = {};
		for (const [m, { ramp, min = 0, level = (v) => v * (ramp.length - 1), match }] of Object.entries(materials)) {
			const mine = match ? grid.filter((p) => p && p.m === Number(m)).map((p) => p.level) : [];
			const pick = mine.length ? matched(mine, ramp, match) : level;
			step[m] = (v) => clamp(Math.round(pick(v)), min, ramp.length - 1);
		}
		for (const p of grid) if (p) p.step = step[p.m](p.level);
		if (clean)
			for (const p of grid) {
				const same = p?.near.filter((q) => q.m === p.m) ?? [];
				if (same.length > 2 && same.every((q) => q.step === same[0].step) && same[0].step > p.step - 2) p.step = same[0].step;
			}
		const img = new Img(w, h);
		grid.forEach((p, i) => {
			if (!p) return;
			const { ramp } = materials[p.m];
			const behind = p.near.some((q) => q.part !== p.part && q.d < p.d - crease);
			const lit = scale === 1 && p.m !== glint?.material && p.glint >= glint?.min;
			img.set(i % w, Math.floor(i / w), lit ? glint.color : ramp[behind ? Math.max(0, p.step - creaseDrop) : p.step]);
		});
		const at = (key) => {
			if (!meta.landmarks[key]) throw new Error(`model.py sets no landmark "${key}"`);
			return meta.landmarks[key].map((v) => Math.floor(v * scale));
		};
		detail?.(img, { scale, at, solid: (x, y) => !!grid[y * w + x], motion });
		selout(img, { k: outline });
		if (rim)
			for (let y = 0; y < h; y++)
				for (let x = 0; x < w; x++) {
					if (grid[y * w + x] || !img.alpha(x, y)) continue;
					const cell = (i, j) => (i >= 0 && j >= 0 && i < w && j < h ? grid[j * w + i] : null);
					const from = cell(x, y + 1) ?? cell(x - 1, y) ?? cell(x + 1, y) ?? cell(x, y - 1);
					if (rim[from?.m]) img.set(x, y, rim[from.m]);
				}
		const full = new Img(w, h);
		for (const [x, y, a, b, k] of shadows) softShadow(full, x * scale, y * scale, a * scale, b * scale, k);
		if (motion) dropShadowSpecks(img, full);
		return { bare: img, full: full.blit(img, 0, 0) };
	}

	function dropShadowSpecks(img, shadow) {
		const { w, h } = img;
		const cells = [...Array(w * h).keys()].map((i) => [i % w, Math.floor(i / w)]);
		const drawn = ([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !!(img.alpha(x, y) || shadow.alpha(x, y));
		const beside = ([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(drawn);
		for (let dots; dots?.length !== 0; ) {
			dots = cells.filter((c) => shadow.alpha(...c) && !img.alpha(...c) && beside(c).length < 2);
			for (const c of dots) shadow.set(...c, null);
		}
		const held = new Set(cells.filter((c) => img.alpha(...c)).map(String));
		const reach = (todo) => {
			while (todo.length)
				for (const c of beside(todo.pop())) if (!held.has(String(c))) {
					held.add(String(c));
					todo.push(c);
				}
		};
		reach(cells.filter((c) => img.alpha(...c)));
		for (const c of cells) if (!held.has(String(c))) shadow.set(...c, null);
	}

	return { Img, P, encodePNG, picture, lawn, layers, load, shadowsOf, sprite };
}
