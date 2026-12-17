// Put sprites side by side on grass: enlarged to one height, then at true size.
//
//   node compare.mjs <repo> <out.png> <label>=<sprite.png>[@<first frame's width>] ...
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const GLYPHS = Object.fromEntries(
	'a25755 b65656 c34443 d65556 e74647 f74644 g34553 h55755 i72227 j11152 k55655 l44447 m57755 n65555 o25552 p65644 q25563 r65655 s34216 t72222 u55557 v55552 w55775 x55255 y55222 z71247 075557 126227 271747 371317 455711 574717 674757 771122 875757 975717 .00002 -00700'
		.split(' ')
		.map((g) => [g[0], [...g.slice(1)].map(Number)]),
);

// items is [{ label, img }]. Returns the sheet.
export function compare({ Img, P }, items) {
	const pad = 16, tall = 448;
	const big = items.map((it) => ({ ...it, k: Math.max(1, Math.round(tall / it.img.h)) }));
	const rowH = Math.max(...big.map((it) => it.img.h * it.k));
	const width = pad + big.reduce((sum, it) => sum + it.img.w * it.k + pad, 0);
	const sheet = new Img(width, rowH + Math.max(...items.map((it) => it.img.h)) + 3 * pad + 18).rect(0, 0, width, 9999, P.grass[3]);
	let x = pad;
	for (const { label, img, k } of big) {
		[...label.toLowerCase()].forEach((ch, n) => GLYPHS[ch]?.forEach((bits, j) => {
			for (let i = 0; i < 3; i++) if (bits & (4 >> i)) sheet.rect(x + n * 8 + i * 2, 8 + j * 2, 2, 2, '#f0ecdc');
		}));
		for (let j = 0; j < img.h; j++)
			for (let i = 0; i < img.w; i++) {
				const c = img.get(i, j);
				if (c) sheet.rect(x + i * k, 18 + pad + j * k, k, k, c);
			}
		sheet.blit(img, x, 18 + 2 * pad + rowH);
		x += img.w * k + pad;
	}
	return sheet;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	const [repo, out, ...specs] = process.argv.slice(2);
	const { Img, decodePNG, encodePNG } = await import(join(resolve(repo), 'scripts/pixel/lib.mjs'));
	const { P } = await import(join(resolve(repo), 'art/pixel/draw.mjs'));
	const items = specs.map((s) => {
		const [, label, path, frame] = s.match(/^(.*?)=(.*?)(?:@(\d+))?$/);
		const img = decodePNG(readFileSync(path));
		return { label, img: frame ? new Img(Number(frame), img.h).blit(img, 0, 0) : img };
	});
	writeFileSync(out, encodePNG(compare({ Img, P }, items)));
}
