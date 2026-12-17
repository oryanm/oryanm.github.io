const still = (n) => Array(n).fill(0);
const idle = [...still(13), 1, 1, ...still(9), 2, 3, 2, ...still(13), 4, 5, 5, 6, 4, ...still(8), 1, ...still(6)];

export default {
	clips: {
		walk: { frames: 16, ms: 60, loop: true, stride: 0.625 },
		sit: { frames: 14, ms: 70 },
		// Six seconds. Pose 0 is the fox sitting still. Both ends of the strip are still, so it joins the sit and itself.
		idle: { frames: 7, ms: 100, loop: true, play: idle },
	},
	// `size` is that of a patch of lawn, `start` is where the fox stands first on it, and `drop` is how far down the
	// screen a tile really goes: the fox is drawn from 27 degrees, a little lower than the 30 of a 2:1 tile.
	scene: {
		size: [170, 104],
		start: [134, 46],
		drop: 0.908,
		play: ['walk', 'walk', 'sit', 'idle', '-sit', 'walk', 'walk'],
	},
};
