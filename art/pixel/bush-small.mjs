import { Img, softShadow } from './draw.mjs';
import { leaf, limb } from './branches.mjs';

const green = [leaf[0], leaf[1], leaf[2], '#21463d', '#2b6046', '#407a51',
  '#609457', '#86ac5e', '#aec965', '#d4db7a', leaf[10]];

// The main rib runs from the sharp point to the foot of each blade.
// Pairs of smaller veins sweep back from the rib to the teeth of the leaf.
const rising = [
  '77',
  ' 78677',
  '  586676',
  '  6585657',
  '   5587755',
  '   46585556',
  '    3548755',
  '    34547545',
  '      345754',
  '       34365',
  '         344',
];
const spear = [
  '     78',
  '    877',
  '  78775',
  ' 676865',
  ' 768545',
  '678455',
  '568553',
  ' 5744',
  ' 4633',
  '  43',
];
const side = [
  '      77766',
  '    77667576',
  '   7657656755',
  '  778888876654',
  ' 7654554355765',
  '6543564354434',
  '4  343 443',
];
const arched = [
  '       6776',
  '     77665766',
  '    767557765',
  '   76778888765',
  '  678855454565',
  ' 6874545454434',
  '67435445433',
  '5  3433',
];
const falling = [
  '       6765',
  '     7765784',
  '    76657843',
  '   867687454',
  '   65785443',
  '  75784454',
  '  6674353',
  '  684443',
  ' 57433',
  ' 643',
  '5',
];
const folded = [
  '      6766',
  '    6777865',
  '   66778554',
  '  676785453',
  '  65784553',
  ' 65775443',
  ' 6574453',
  ' 574533',
  ' 6643',
  ' 543',
  '43',
];
const pendant = [
  '     66',
  '   78775',
  '  7687545',
  ' 67684553',
  ' 76874544',
  '65684553',
  ' 6775543',
  ' 685433',
  ' 57443',
  ' 6733',
  ' 54',
  ' 4',
];

function draw(frame) {
  const img = new Img(37, 29);
  softShadow(img, 19, 22, 15, 4, .65);
  softShadow(img, 19, 22, 10, 3, .95);
  softShadow(img, 20, 23, 5, 2, 1.35);
  limb(img, [[20, 23, 1.4], [18, 17, 1.1], [18, 9, .8]], -1);
  limb(img, [[19, 21, 1], [13, 16, 1], [11, 11, .7]], -1);
  limb(img, [[19, 21, 1], [25, 17, 1], [26, 11, .6]], -1);

  const breeze = [0, 1, 0, -1][frame];
  const lift = [0, -1, -1, 0][frame];
  const follow = [0, 0, 1, 0][frame];

  function blade(rows, x, y, tone, dir = 1, wind = 0) {
    const pixels = [];
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === ' ') continue;
        const tip = rows === falling || rows === folded || rows === pendant ? j >= 7 : j < 4;
        const horizontal = rows === side || rows === arched;
        const dx = !horizontal && tip ? wind : 0;
        const dy = horizontal && i < 6 ? wind : 0;
        pixels.push([x + dir * i + dx, y + j + dy, Math.max(1, Number(row[i]) + tone)]);
      }
    });
    for (const [u, v] of pixels) {
      img.set(u, v - 1, green[2]);
      img.set(u - 1, v, green[1]);
      img.set(u + 1, v, green[1]);
      img.set(u, v + 1, green[1]);
    }
    for (const [u, v, ink] of pixels) img.set(u, v, green[ink]);
  }

  blade(spear, 21, 2, -2, -1, follow);
  blade(side, 5, 6, -2);
  blade(side, 31, 5, -2, -1);
  blade(falling, 10, 13, -3);
  blade(falling, 25, 14, -3, -1);
  blade(side, 4, 12, -2);
  blade(side, 33, 12, -2, -1);
  blade(spear, 20, 2, 0, 1, follow);
  blade(rising, 7, 2, 1, 1, breeze);
  blade(side, 2, 8, 0, 1, lift);
  blade(arched, 34, 7, 0, -1, -follow);
  blade(falling, 5, 11, 0, 1, follow);
  blade(folded, 30, 12, 0, -1);
  blade(pendant, 14, 12, 0, 1, follow);
  return img;
}

export const bushSmall = {
  w: 37, h: 29, pivot: [20, 23],
  clips: { idle: { frames: 4, ms: 300, loop: true, draw } },
};
