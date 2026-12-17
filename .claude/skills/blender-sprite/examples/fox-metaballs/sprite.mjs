export default ({ P }) => ({
	materials: {
		1: { ramp: P.roofTile, min: 1, level: (v) => 0.4 + 6.5 * v ** 0.81 }, // fur
		2: { ramp: [...P.plaster, '#faf6eb'], min: 1, level: (v) => 1.1 + 4.55 * v ** 0.69, weight: 1.25 }, // bib, cheeks, tail tip
		3: { ramp: ['#151218', P.ink, '#2b2329', '#3d3034', '#54403f'], weight: 1.3 }, // stockings, ear backs
		4: { ramp: ['#151218', P.ink, '#352c33', '#6f6a68'], weight: 2 }, // nose
		5: { ramp: ['#141118'], weight: 4 }, // eye
	},
	crease: 1.2,
	kin: 1.6,
	clean: true,
});
