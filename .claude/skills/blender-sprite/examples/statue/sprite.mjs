const marble = ['#282733', '#3a3b49', '#515564', '#696c79', '#87878a', '#a69f94', '#c3b8a6', '#dfd1b7', '#f6e7c9', '#fff7df'];

export default ({ P }) => ({
	layers: ['plinth', 'figure'],
	materials: {
		1: { ramp: marble, match: { sprite: 'statue-idle', frame: 66 } },
		2: { ramp: P.terracotta, level: (v) => 1 + 3.6 * v, weight: 1.6 },
		3: { ramp: ['#3d2626', '#68412e', '#945a2e', '#ba803c', '#e2aa51'], level: (v) => 1 + 3 * v, weight: 3 },
	},
	// A hard cast shadow breaks a 1x figure into dark blotches, so 1x keeps half of it.
	shade({ sun, lambert, ny, ao, scale }) {
		const light = scale === 1 ? (sun + lambert) / 2 : sun;
		return (0.62 * light + 0.38 * (0.5 + 0.5 * ny)) * (0.45 + 0.55 * ao);
	},
	clean: true,
	sharpen: 0.4,
	crease: 2.5,
	creaseDrop: 3,
	outline: 0.3,
	shadows: [[37, 97, 22, 9, 1]],
	detail(img, { scale, at }) {
		const [x, y] = at('eye');
		img.rect(x, y, scale, scale, marble[2]);
	},
});
