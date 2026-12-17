export default ({ P }) => ({
	materials: {
		1: { ramp: P.roofTile, min: 1, level: (v) => 0.4 + 6.5 * v ** 0.81 }, // coat
		2: { ramp: [...P.plaster, '#fff9e8'], min: 1, level: (v) => 1.1 + 4.55 * v ** 0.69, weight: 1.1 }, // bib, cheeks, tail tip
		3: { ramp: ['#16131e', P.ink, P.inkSoft, '#514049', '#72504b'], weight: 1.19 }, // stockings, ear backs
		4: { ramp: ['#100f1a', '#211a25', '#40313a', '#696070'], level: (v) => (v > 0.89 ? 3 : v > 0.69 ? 2 : v > 0.38 ? 1 : 0), weight: 2.1 }, // nose
		5: { ramp: ['#170e17'], weight: 2.35 }, // eyelid
		10: { ramp: [P.roofTile[1], P.roofTile[2], P.roofTile[3], P.terracotta[4]], weight: 1.15 }, // inner ear
		11: { ramp: [P.roofTile[6]], weight: 2.9, at1x: 5 }, // iris
		12: { ramp: ['#fff6dd'], weight: 5, at1x: 5 }, // catchlight
	},
	glint: { material: 12, min: 4, color: P.roofTile[7] },
	shadows: [
		[34, 44, 15, 6, 0.92],
		[29, 48, 9, 3, 0.7],
	],
});
