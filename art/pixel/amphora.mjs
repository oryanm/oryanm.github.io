import { Img, P, softShadow } from './draw.mjs';

const colors = {
  a: '#311c25', b: P.terracotta[0], c: '#5d2926', d: '#783329',
  e: '#97412e', f: '#af4c32', g: '#c65b39', h: '#d66e44',
  i: '#e58150', j: '#e68e59', k: '#fbb979',
  m: '#241b28', n: '#342433', o: '#4a303b', p: '#634044', q: '#80504b',
};

function draw() {
  const img = new Img(26, 46);
  const paint = (x, y, rows) => rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      if (row[dx] !== '.') img.set(x + dx, y + dy, colors[row[dx]]);
    }
  });
  const centered = (y, rows) => rows.forEach((row, dy) => paint(13 - (row.length >> 1), y + dy, [row]));

  softShadow(img, 14, 42, 9, 3);
  softShadow(img, 13, 42, 7, 2, 1.3);
  centered(36, [
    'adfggfedcca',
    'ahijhgfeedeca',
    'ahjgddcccdefhda',
    'aijhedddddeghfa',
    'afhjkjiihhhgeda',
    '.acdeffffeddca.',
    '...aabbbbbaa...',
  ]);

  // The clay changes radius as it rises from the stem to the shoulder.
  const clay = [
    'acddcba', 'afhgfda', 'ahihgea', 'ahihgda', 'aghgfda', 'agihfea', 'afhhgda', 'adiihgfda',
    'afhiihhgfda', 'ahiiihhhgfeda', 'aghiihihhgffeca', 'afhihihhhhggfedca',
    'afhhhiiihhhggffedca', 'ahiiihihhhgggffedca',
    'afhijiiihhhhgggfeedca', 'afhiiiihhhhggggfeedca',
    'afhiiihhhhggggffeedca', 'afhhihhhhggggfffeedca',
    'afhihhhhgggfffeedca', 'afhhhhhggggffeeedca',
    'aefhhhhgggfffeeddca', 'afhhggggfffeeddca', 'aefhhgggfffeeddca',
    'afhhgggfffeedca', 'afhgggffeedca', 'afhggffedca', 'afhgfeeda', 'adfeeda',
  ];
  centered(10, clay);

  // The two fine painted lines dip into the foreground together.
  const arc = [0, 1, 2, 3, 3, 4, 4, 4, 4, 4, 4, 4, 3, 3, 2, 1, 0];
  const slip = 'opppoooonnnnnmmmm';
  const ochre = 'fghijjkjjiihhggfe';
  for (let i = 0; i < arc.length; i++) {
    for (let j = 0; j < 7; j++) {
      const trim = j === 0 || j === 6;
      img.set(5 + i, 22 + arc[i] + j, colors[trim ? ochre[i] : slip[i]]);
    }
  }
  paint(4, 24, ['o','o','o','o']);
  paint(22, 24, ['m','m','m','m']);
  // One lozenge with smaller buds receding on each side.
  paint(11, 27, ['..k..', '.j.i.', 'i...h', '.j.i.', '..i..']);
  paint(7, 25, ['.k.', 'jk.', '.i.']);
  paint(17, 25, ['.h.', '.ih', '.g.']);

  // Each strap bends away from the neck, leaving the ground visible through it.
  paint(3, 9, [
    '....aaaaa.',
    '..aahijhga',
    '.ahjifefca',
    '.aigaa.ac.',
    'aiga......',
    'ahfa......',
    'agfa......',
    'afga......',
    '.ahga.....',
    '.afhga....',
    '..afijha..',
    '...agihfc.',
    '....cdec..',
    '.....bb...',
  ]);
  paint(14, 9, [
    '.aaaaa....',
    'afghhhga..',
    'acedegiga.',
    '.ac..aiga.',
    '......agfa',
    '......ahfa',
    '......agda',
    '......afda',
    '.....agfa.',
    '....ageca.',
    '..afhgea..',
    '.afgeda...',
    '..cedc....',
    '...bb.....',
  ]);

  centered(2, [
    'aaaaa',
    'ahijjihga',
    'ajihhgfga',
    'ajceddddcfa',
    'akfmmmmmeha',
    'aihcmmmdhga',
    'afjkjjiga',
    'achhggfca',
    'abcdcba',
  ]);
  return img;
}

export const amphora = {
  w: 26, h: 46, pivot: [13, 42],
  clips: { idle: { frames: 1, ms: 1000, loop: true, draw } },
};
