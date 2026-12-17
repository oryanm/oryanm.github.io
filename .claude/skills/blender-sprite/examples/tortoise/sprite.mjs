export default ({ P }) => ({
	materials: {
		1: { ramp: P.bronze, min: 1, level: (v) => 1 + 4 * v }, // scutes
		2: { ramp: [P.ink, ...P.bronze.slice(0, 3)] }, // seams, underside
		3: { ramp: P.bronze, min: 2, level: (v) => 1.8 + 3.7 * v }, // scute centres
		4: { ramp: [P.inkSoft, '#504540', P.plaster[0], '#8a8177', P.plaster[1], P.plaster[2]], min: 1, level: (v) => 0.6 + 5.6 * v }, // skin
		5: { ramp: [P.ink], weight: 2.5 }, // eye
		6: { ramp: P.sand, weight: 1.3 }, // claws
		7: { ramp: ['#fff6dd'], weight: 3, at1x: 5 }, // gleam
	},
	glint: { material: 7, min: 16, color: P.plaster[4] },
	kin: 1.6,
	crease: 1.6,
});
