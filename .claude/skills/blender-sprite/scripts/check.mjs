// What can be measured on finished clips: seams, stray pixels, sliding feet and the frame's margin.

const changed = (a, b) => {
	let n = 0;
	for (let i = 0; i < a.d.length; i += 4) if ([0, 1, 2, 3].some((k) => a.d[i + k] !== b.d[i + k])) n++;
	return n;
};

function strayPixels(img) {
	const seen = new Uint8Array(img.w * img.h);
	const groups = [];
	for (let start = 0; start < seen.length; start++) {
		if (seen[start] || !img.d[start * 4 + 3]) continue;
		const todo = [start], group = [];
		seen[start] = 1;
		while (todo.length) {
			const i = todo.pop();
			group.push(i);
			const [x, y] = [i % img.w, Math.floor(i / img.w)];
			for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
				const j = (y + dy) * img.w + x + dx;
				if (img.alpha(x + dx, y + dy) && !seen[j]) {
					seen[j] = 1;
					todo.push(j);
				}
			}
		}
		groups.push(group);
	}
	return groups.sort((a, b) => b.length - a.length).slice(1).flat().length;
}

function margin(img) {
	let least = Infinity;
	for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.alpha(x, y)) least = Math.min(least, x, y, img.w - 1 - x, img.h - 1 - y);
	return least;
}

export const clipOf = (step) => step.replace(/^-/, '');

export function check({ built, scene }) {
	for (const [clip, { shown, poses }] of Object.entries(built)) {
		const steps = shown.slice(1).map((s, i) => changed(shown[i].small.bare, s.small.bare));
		console.log(`${clip}: pixels changed from frame to frame ${steps.join(' ')}`);
		const stray = poses.flatMap((s, i) => [s.small.bare, s.small.full].some((img) => strayPixels(img) > 0) ? [i] : []);
		console.log(`${clip}: frames with loose pixels: ${stray.join(', ') || 'none'}. Least margin: ${Math.min(...poses.map((s) => margin(s.small.full)))} px`);
		for (const paw of new Set(shown.flatMap((s) => Object.keys(s.motion.paws ?? {})))) {
			let held = null, worst = 0;
			for (const s of shown) {
				const now = s.motion.paws?.[paw];
				if (!now || now[2] > 0.02) held = null;
				else if (!held) held = now;
				else worst = Math.max(worst, Math.hypot(now[0] - held[0], now[1] - held[1]));
			}
			if (!built[clip].stride) console.log(`${clip}: ${paw} slides ${worst.toFixed(3)} px while it is down`);
		}
	}
	const order = scene?.play ?? [];
	const seams = new Map();
	for (let i = 1; i < order.length; i++) {
		const [a, b] = [order[i - 1], order[i]];
		if (!built[clipOf(a)] || !built[clipOf(b)]) continue;
		const last = built[clipOf(a)].shown.at(a.startsWith('-') ? 0 : -1);
		const first = built[clipOf(b)].shown.at(b.startsWith('-') ? -1 : 0);
		seams.set(`${a} > ${b}`, `${changed(last.small.bare, first.small.bare)} px on the sprite, ${changed(last.small.full, first.small.full)} with its shadow`);
	}
	for (const [k, v] of seams) console.log(`seam ${k}: ${v}`);
}
