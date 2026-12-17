const BODY = [-2, -1, 0, 1, 2].map((i) => [33 + 4 * i, 42 - 1.8 * i, 7, 4, 0.44]); // under the standing fox
const SEAT = [[34, 44, 15, 6, 0.28], [29, 48, 9, 3, 0.7]]; // under the seated one. Four blobs at 0.28 lie on each other, as dark as one at 0.92
const MOVED = [-7, 3]; // how far the sit carries it over the planted forepaw

const paw = ([x, y, lift]) => [Math.round(x), Math.round(y), 3, 1.5, 0.96 / (1 + lift)];
const ease = (a, b, t) => {
	const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
	return u * u * (3 - 2 * u);
};

export default ({ P }) => {
	const cream = { ramp: [...P.plaster, '#fff9e8'], min: 1, level: (v) => 1.1 + 4.55 * v ** 0.69, weight: 1.1 };
	const lid = { ramp: ['#170e17'], weight: 2.35, at1x: 1 };
	const iris = { ramp: [P.roofTile[6]], weight: 2.9, at1x: 1 };
	const catchlight = { ramp: ['#fff6dd'], weight: 5, at1x: 1 };
	return {
		materials: {
			1: { ramp: P.roofTile, min: 1, level: (v) => 0.4 + 6.5 * v ** 0.81 }, // coat
			2: cream, // bib, cheeks, tail tip
			3: { ramp: ['#16131e', P.ink, P.inkSoft, '#514049', '#72504b'], weight: 1.19 }, // stockings, ear backs
			4: { ramp: ['#100f1a', '#211a25', '#40313a', '#696070'], level: (v) => (v > 0.89 ? 3 : v > 0.69 ? 2 : v > 0.38 ? 1 : 0), weight: 2.1 }, // nose
			5: lid,
			10: { ramp: [P.roofTile[1], P.roofTile[2], P.roofTile[3], P.terracotta[4]], weight: 1.15 }, // inner ear
			11: iris,
			12: catchlight,
			// The far side of the face. At 1x it is a pixel or two that came and went, so there it counts as coat.
			13: { ...cream, at1x: 1 },
			14: lid,
			15: iris,
			16: catchlight,
			17: { ...cream, at1x: 10 }, // the near ear's lining
		},
		tidy: { materials: [1, 2], spurs: [1, 2], sideways: [8] },
		rim: { 2: '#7b6a5c', 13: '#7b6a5c' }, // a warm edge for cream, where the outline pass turned it slate
		// The eyes and the ear's lining at 1x, set pixel by pixel. A vote drew them in a new shape on every frame.
		detail(img, { scale, at, solid, motion: { shut } }) {
			if (scale !== 1) return;
			const [lash, gold] = ['#170e17', P.roofTile[7]];
			const [x, y] = at('near').map(Math.floor);
			for (const [i, j, c] of shut ? [[-1, 1, lash], [0, 1, lash], [1, 1, lash]] : [[-1, 1, lash], [0, 1, lash], [0, 0, gold], [1, 0, lash]]) img.set(x + i, y + j, c);
			const [p, q] = at('ear').map(Math.floor);
			for (const [i, j] of [[0, 0], [-1, 1]]) img.set(p + i, q + j, P.plaster[4]);
			const [u, v] = at('far').map(Math.floor);
			const edge = [u - 1, u, u + 1, u + 2].find((i) => solid(i, v) && solid(i, v - 1));
			if (edge !== undefined) for (const j of shut ? [0] : [-1, 0]) img.set(edge, v + j, lash);
		},
		// One shadow for all three clips, so it never pops at a seam: the walk's blobs slide and swell into the seat's.
		shadows({ clip, frame, motion }) {
			const t = clip === 'walk' ? 0 : clip === 'sit' ? frame : 13;
			const u = ease(1, 11, t);
			const seat = SEAT.map(([x, y, ...r]) => [x + MOVED[0], y + MOVED[1], ...r]);
			const body = BODY.map((b, i) => b.map((v, k) => v + (seat[i === 0 ? 1 : 0][k] - v) * u));
			return [...body, ...(u < 1 ? Object.values(motion.paws).map(paw) : [])];
		},
	};
};
