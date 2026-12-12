import { Img, clamp, softShadow } from './draw.mjs';

// Blue in the shade, through juniper green to the pale tips of this year's growth.
const blue = [
  '#0e1a22', '#11262d', '#1a3737', '#244241', '#285551', '#37665b',
  '#4d7961', '#689171', '#7ea179', '#abc585',
];

// Warmer new growth on trees reaching above the canopy and along the clearing.
const green = [
  '#0c191b', '#152826', '#203d38', '#2a4b42', '#345848', '#486850',
  '#597b5c', '#6b8e6a', '#7ea179', '#abc585',
];
const olive = [
  '#101f22', '#163031', '#28443b', '#385547', '#46634c', '#5a7657',
  '#657f59', '#7e9363', '#8c9b68', '#abc585',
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

// A soft leader swept to the left, and a narrow upright one for the spires.
const bent = [
  '....9......',
  '.....76....',
  '....8765...',
  '..687654...',
  '.86555543..',
  '64..465432.',
  '...5765432.',
  '..786543321',
  '..54332331.',
  '.431.231...',
  '.2....1....',
];
const spire = [
  '...7...',
  '...65..',
  '..865..',
  '...64..',
  '..7653.',
  '.86543.',
  '...6432',
  '..76532',
  '.675432',
  '7543242',
  '43.3211',
  '1...2..',
];
const spray = [
  '...........664',
  '........667754',
  '.....6.7876543',
  '....7856654432',
  '..6.6554433421',
  '..87654453221.',
  '876543576431..',
  '.6544665432...',
  '64235643321...',
  '31.464321.....',
  '...543.2......',
  '..32..1.......',
  '..2...........',
];
const drape = [
  '......53',
  '....6654',
  '...76543',
  '..755432',
  '...64642',
  '.5755431',
  '76563421',
  '.553321.',
  '.43221..',
  '32.41...',
  '1.32....',
  '..1.....',
];
const shoot = [
  '....86',
  '..7875',
  '.76554',
  '885643',
  '.55432',
  '64321.',
  '21....',
];

const bark = ['#231f23', '#382a29', '#5b352c', '#875037', '#b56b3e', '#e6a758'];
const matureTrunk = [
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
const youngTrunk = [
  '...110...',
  '...210...',
  '...320...',
  '...320...',
  '...420...',
  '...320...',
  '...431...',
  '..34210..',
  '.3422110.',
  '12.310110',
  '...1.....',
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
const full = [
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

// A narrow, wind-bent top with one long limb reaching out into the light.
const windswept = [
  [fan, 25, 70, -2], [hook, 30, 70, -2, -1], [pendant, 28, 75, -2],
  [sweep, 24, 67, -1], [curl, 34, 65, -2, -1], [fringe, 32, 70, -1, -1],
  [spray, 27, 70, 0], [pendant, 29, 65, -1], [fringe, 30, 57, -2, -1], [drape, 28, 59, -1], [shoot, 33, 52, -1, -1],
  [tuft, 24, 59, -1], [tuft, 30, 50, -2, -1], [shoot, 30, 51, -1],
  [fringe, 15, 53, -1], [fan, 21, 49, 0], [sweep, 18, 51, 1],
  [drape, 15, 50, 0], [spray, 25, 47, 1], [pendant, 26, 47, -1], [curl, 27, 43, -2, -1],
  [fringe, 28, 40, 0], [shoot, 29, 36, -2, -1], [curl, 26, 33, 1],
  [drape, 29, 28, -2, -1], [fringe, 29, 24, 0], [shoot, 28, 19, -1, -1],
  [drape, 28, 15, 0], [tuft, 27, 10, 0], [shoot, 28, 9, -2, -1],
];

// The slender spire leans the other way, with daylight between its high branches.
const slender = [
  [hook, 26, 74, -2], [fringe, 26, 72, -2, -1], [pendant, 24, 74, -1],
  [sweep, 18, 71, 0], [fringe, 33, 66, -2, -1], [spray, 26, 69, 0],
  [tuft, 29, 65, -1, -1], [curl, 30, 59, -2, -1], [pendant, 26, 61, -1], [hook, 23, 59, 1],
  [fringe, 26, 56, 0], [drape, 29, 54, -1, -1], [tuft, 28, 51, -1], [fan, 30, 44, -1, -1],
  [pendant, 31, 45, -2], [spray, 29, 43, 0], [tuft, 30, 37, -1], [drape, 34, 35, -2, -1],
  [sweep, 31, 31, -2, -1], [pendant, 34, 33, -1], [curl, 30, 31, 1],
  [tuft, 31, 26, -2, -1], [spray, 33, 22, 0], [shoot, 32, 20, 1], [shoot, 34, 18, -1, -1],
  [tuft, 33, 13, 0], [shoot, 33, 10, -1, -1],
];

// Young trees have shorter sprays and carry their lowest branches close to the ground.
const young = [
  [sweep, 21, 50, -2], [fan, 27, 49, -2, -1], [pendant, 26, 51, -2],
  [hook, 17, 47, 0], [curl, 32, 46, -1, -1], [fringe, 22, 50, 0], [shoot, 12, 49, 1], [drape, 13, 47, 0],
  [pendant, 29, 46, -1], [spray, 25, 43, 1], [fan, 26, 36, -2, -1],
  [tuft, 31, 35, -1, -1], [sweep, 21, 35, 0], [pendant, 23, 35, -1],
  [curl, 27, 28, -1, -1], [hook, 26, 26, 1], [shoot, 25, 30, 0], [fringe, 24, 23, 0],
  [tuft, 25, 19, -1, -1], [curl, 24, 15, 1], [tuft, 25, 10, -1, -1],
  [shoot, 24, 9, 1],
];

const leaning = [
  [fringe, 22, 50, -2], [hook, 27, 50, -2, -1], [pendant, 26, 52, -1],
  [sweep, 24, 49, 0], [curl, 30, 44, -1, -1], [fringe, 25, 45, 0],
  [tuft, 25, 39, -1, -1], [drape, 25, 39, -1], [spray, 17, 34, -1], [fringe, 16, 34, 0], [hook, 21, 33, 1],
  [fringe, 24, 31, 1], [tuft, 26, 28, -1, -1], [curl, 24, 24, 0],
  [shoot, 25, 19, -1, -1], [curl, 24, 17, 1], [shoot, 24, 9, -1, -1], [tuft, 24, 10, 0],
];

const compact = [
  [fringe, 18, 50, -2], [spray, 27, 51, -3, -1], [pendant, 24, 52, -2],
  [curl, 33, 45, -2, -1], [fringe, 14, 44, 0], [shoot, 9, 47, 1], [sweep, 24, 47, 0],
  [pendant, 30, 46, -1], [pendant, 20, 49, 0], [drape, 35, 39, -2, -1], [hook, 27, 37, -1, -1],
  [hook, 20, 34, 0], [spray, 24, 36, 1], [pendant, 25, 37, -1], [curl, 27, 29, -2, -1],
  [fringe, 29, 26, -1, -1], [sweep, 25, 26, 0], [pendant, 28, 25, -1], [shoot, 23, 27, 1],
  [tuft, 26, 18, -1, -1], [curl, 25, 16, 1], [shoot, 25, 11, -1, -1],
  [tuft, 25, 9, 0], [shoot, 26, 7, -1, -1],
];

// The dark interior sits behind the boughs. The leader and cones are stamped over them.
// A cone can also name its branch's starting row and whether it lifts in the breeze.
export const spruces = {
  spruce: {
    needles: blue, ms: 240, boughs: full, leader: [crown, 24, 2],
    inside: [[27, 8], [34, 50], [38, 74], [26, 83], [13, 75], [19, 43]],
    cones: [[cone, 12, 58, 0, 51, true], [smallCone, 16, 58, 0, 51, true], [cone, 37, 51, -1], [smallCone, 32, 29, 0, 26]],
  },
  spruce2: {
    needles: green, ms: 255, boughs: windswept, leader: [bent, 20, 3],
    inside: [[28, 7], [32, 39], [34, 69], [26, 84], [16, 72], [21, 63], [16, 53], [24, 35]],
    cones: [[smallCone, 8, 60, 0, 53, true], [cone, 33, 75, -1]],
  },
  spruce3: {
    needles: blue, ms: 220, boughs: slender, leader: [spire, 30, 2],
    inside: [[33, 8], [37, 36], [32, 47], [28, 54], [36, 72], [24, 84], [14, 75], [25, 60], [28, 34]],
    cones: [[cone, 22, 32, -1, 22, true], [smallCone, 19, 32, 0, 22, true], [smallCone, 37, 51, -1]],
  },
  spruceSmall: {
    needles: green, ms: 210, boughs: young, trunk: youngTrunk, leader: [crown, 20, 2],
    inside: [[24, 7], [35, 42], [37, 54], [24, 62], [12, 54], [16, 31]],
    cones: [[smallCone, 12, 43, 0, 35, true], [smallCone, 31, 34, -1]],
  },
  spruceSmall2: {
    needles: olive, ms: 230, boughs: leaning, trunk: youngTrunk, leader: [crown, 20, 3],
    inside: [[25, 8], [29, 36], [26, 41], [34, 55], [23, 60], [16, 55], [23, 45], [14, 38], [21, 28]],
    cones: [],
  },
  spruceSmall3: {
    needles: blue, ms: 195, boughs: compact, trunk: youngTrunk, leader: [spire, 22, 2],
    inside: [[25, 9], [35, 36], [38, 54], [24, 63], [9, 54], [17, 32]],
    cones: [[smallCone, 31, 47, -1], [smallCone, 35, 46, -1]],
  },
};

const loose = new Set([fringe, sweep, spray, drape]);

export function drawSpruce({ needles, boughs, trunk = matureTrunk, leader, inside, cones }, { w, h, pivot }, shadow, phase) {
  const tree = new Img(w, h);
  const [x, y] = pivot;
  // The last two rows are roots spreading either side of the foot.
  stamp(tree, trunk, x - Math.ceil(trunk[0].length / 2), y - trunk.length + 2, bark);
  tree.poly(inside, needles[1]);
  // The leader bends furthest. Loose sprays lift a pixel as the breeze passes.
  const lift = (row, dir) => Math.round(0.64 * Math.sin(phase - row / 18 + dir));
  const wind = (row) => 2.1 * Math.sin(phase - row / 39) * (1 - row / y) ** 2;
  for (const [rows, ox, oy, light, dir = 1] of boughs) {
    const start = rows === pendant ? 5 : rows[0].length - 1;
    const dy = loose.has(rows) ? lift(oy, dir) : 0;
    stamp(tree, rows, ox + wind(oy) - dir * start, oy + dy, needles, light, dir);
  }
  const [tip, tx, ty] = leader;
  stamp(tree, tip, tx + wind(ty), ty, needles);
  for (const [shape, cx, cy, light = 0, branch = cy, lifts] of cones) {
    stamp(tree, shape, cx + wind(branch), cy + (lifts ? lift(branch, 1) : 0), bark, light);
  }
  return softShadow(new Img(w, h), ...shadow).blit(tree.outline(needles[0]), 0, 0);
}
