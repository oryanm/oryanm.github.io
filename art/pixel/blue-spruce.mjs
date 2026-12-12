import { Img, clamp, softShadow } from './draw.mjs';

// Blue in the shade, through juniper green to the pale tips of this year's growth.
const needles = [
  '#0e1a22', '#11262d', '#1a3737', '#244241', '#285551', '#37665b',
  '#4d7961', '#689171', '#7ea179', '#abc585',
];

// Side sprays hang to the left from the upper right corner. The digits mark
// the light on its needles, from the shadow beneath to the exposed tips.
const fan = [
  '.............455',
  '..........557665',
  '........57676554',
  '.....7.687655443',
  '...5.77765545332',
  '...6856544465432',
  '4567544477653241',
  '.65443667543321.',
  '.53357654321.21.',
  '..465432.21..1..',
  '.554332..1......',
  '342.32..........',
  '21..1...........',
  '1...............',
];
const sweep = [
  '............3554',
  '.........4576654',
  '......6.78865543',
  '..6..67766555432',
  '..77876554467432',
  '7.56654445775321',
  '686544577653321.',
  '.445676554221...',
  '..56343221..1...',
  '.432.32.........',
  '.1...1..........',
];
const curl = [
  '.......4654',
  '....6.67654',
  '....6876543',
  '.5.76655432',
  '.6855467432',
  '76534665421',
  '.53576432.1',
  '.4554321...',
  '342.321....',
  '2...1......',
];
const hook = [
  '............654',
  '........6.67654',
  '.......68776543',
  '....5.776554432',
  '....78655546543',
  '.6.665546674332',
  '.78645466543221',
  '6.55476543231..',
  '7765664432.2...',
  '.655433.2..1...',
  '..3321..1......',
  '.....1.........',
];
const fringe = [
  '........664',
  '....6..7764',
  '....8776543',
  '..676654332',
  '.7855464321',
  '.653565421.',
  '753474321..',
  '53256321...',
  '324432.1...',
  '2.3432.....',
  '..23.1.....',
  '..1........',
];
const tuft = [
  '.....565',
  '...58764',
  '..476553',
  '.5865432',
  '86546532',
  '.4464321',
  '3543211.',
  '2311....',
  '1.......',
];
const pendant = [
  '....5654...',
  '...687564..',
  '..78665543.',
  '.576566545.',
  '.8657644321',
  '75566534632',
  '5467543532.',
  '357543442..',
  '246434321..',
  '1.652331...',
  '..4432.1...',
  '.43221.....',
  '.22..1.....',
  '..1........',
];
const crown = [
  '.....8...',
  '....76...',
  '...575...',
  '...675.5.',
  '..85653..',
  '...67532.',
  '..865443.',
  '.7554653.',
  '664565432',
  '.3754432.',
  '.6543321.',
  '543224321',
  '32..221..',
  '1....1...',
];

const bark = ['#231f23', '#382a29', '#5b352c', '#875037', '#b56b3e', '#e6a758'];
const trunk = [
  '....11110....',
  '....21110....',
  '....32110....',
  '....33210....',
  '....43210....',
  '....33220....',
  '....34220....',
  '...2432100...',
  '..244322110..',
  '.34243221220.',
  '21.3310211110',
  '...21...01...',
];
const cone = ['.110', '2430', '3510', '2320', '140.', '.2..'];
const smallCone = ['.20', '341', '220', '.1.'];

function stamp(img, rows, x, y, palette, light = 0, dir = 1) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue;
      img.set(x + i * dir, y + j, palette[clamp(Number(row[i]) + light, 0, palette.length - 1)]);
    }
  });
}

// Arrange the whorls from the ground up. Each row gives the spray, its
// attachment point, how much sun reaches it and which way it faces.
const boughs = [
  [fan, 21, 72, -2], [fringe, 30, 72, -3, -1], [pendant, 27, 75, -2],
  [curl, 22, 72, -2], [hook, 32, 65, -1, -1], [sweep, 18, 68, 0],
  [pendant, 19, 73, -1], [curl, 29, 69, -1, -1],
  [sweep, 30, 58, -2, -1], [fringe, 16, 60, -1], [fan, 24, 60, -1], [hook, 28, 63, 1],
  [pendant, 31, 61, -2, -1], [tuft, 18, 62, -1], [fan, 26, 53, -2, -1],
  [tuft, 31, 53, -2, -1], [fringe, 18, 51, 0], [sweep, 26, 50, 0], [pendant, 24, 52, 0],
  [fan, 28, 43, -1, -1], [curl, 25, 46, -1], [sweep, 27, 43, 1],
  [pendant, 30, 41, -2], [fringe, 28, 32, -2, -1], [hook, 27, 34, 0],
  [tuft, 30, 33, -2, -1], [pendant, 26, 32, 0],
  [curl, 28, 26, -1, -1], [fringe, 25, 25, 1], [tuft, 28, 22, 0],
  [tuft, 27, 19, -2, -1], [curl, 29, 15, 1], [tuft, 28, 11, -1, -1],
  [tuft, 29, 9, 1],
];

export function blueSpruce({ w, h, pivot }, shadow, phase) {
  const tree = new Img(w, h);
  const [x, y] = pivot;
  stamp(tree, trunk, x - 7, y - 10, bark);
  tree.poly([[x, 8], [34, 50], [38, 74], [26, 83], [13, 75], [19, 43]], needles[1]);
  // The leader bends furthest. Loose sprays lift a pixel as the breeze passes.
  const lift = (row, dir) => Math.round(0.64 * Math.sin(phase - row / 18 + dir));
  const wind = (row) => 2.1 * Math.sin(phase - row / 39) * (1 - row / y) ** 2;
  for (const [rows, ox, oy, light, dir = 1] of boughs) {
    const start = rows === pendant ? 5 : rows[0].length - 1;
    const dy = rows === fringe || rows === sweep ? lift(oy, dir) : 0;
    stamp(tree, rows, ox + wind(oy) - dir * start, oy + dy, needles, light, dir);
  }
  stamp(tree, crown, 24 + wind(2), 2, needles);
  stamp(tree, cone, 12, 58 + lift(51, 1), bark);
  stamp(tree, smallCone, 16, 58 + lift(51, 1), bark);
  stamp(tree, cone, 37, 51, bark, -1);
  stamp(tree, smallCone, 32 + wind(26), 29, bark);
  return softShadow(new Img(w, h), ...shadow).blit(tree.outline(needles[0]), 0, 0);
}
