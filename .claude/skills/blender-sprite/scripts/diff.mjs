// How two PNGs differ: node diff.mjs <repo> <a.png> <b.png> [dx dy]. dx and dy move b before the comparison,
// which covers a's frame alone. What b holds outside it is not counted.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [repo, a, b] = process.argv.slice(2, 5).map((p) => resolve(p));
const [dx, dy] = process.argv.slice(5).map(Number);
const { Img, decodePNG } = await import(join(repo, 'scripts/pixel/lib.mjs'));
const p = decodePNG(readFileSync(a));
const q = new Img(p.w, p.h).blit(decodePNG(readFileSync(b)), dx || 0, dy || 0);
let pixels = 0, most = 0;
for (let i = 0; i < p.d.length; i += 4) {
	const gap = Math.max(...[0, 1, 2, 3].map((k) => Math.abs(p.d[i + k] - q.d[i + k])));
	if (gap) pixels++;
	most = Math.max(most, gap);
}
console.log(`${pixels} of ${p.w * p.h} pixels differ, by at most ${most}`);
