import { Img, softShadow } from './draw.mjs';

const palette = ['#0e2526','#103831','#145035','#236b39','#38893b',
  '#5ba637','#85be3c','#afd74c','#d3e964'];

// Rows run from the tip back along the arch. The lighter edge of each
// leaflet curls over a cool underside. Dots leave the layers below visible.
const tall = [
  '..776.5',
  '.57225735.4',
  '4..56527524',
  '..63..527535.3',
  '.4..6752472323',
  '...63..627434..3',
  '..5..67524722332',
  '....63..527433..2',
  '...4..66524722332',
  '.....63..52633',
  '....4..55426123',
  '......52..2532',
  '.....3..444512',
  '.......42..432..1',
  '......2..3332122',
  '........2..32',
  '...........23',
  '............3',
];
const wing = [
  '.....6.76.65.5',
  '...57.5.74.64.54',
  '..6..635.72553543.4',
  '...576777665443.33.3',
  '.676.52.62.526544223',
  '.72.63.63.542.4255422',
  '6..53.53.542.43.32443',
  '2.4..4..53..43.33..233',
  '....2..42..32.32.....2',
  '.......2..2..2',
];
const forward = [
  '...56.65.5',
  '..64.73.54.54',
  '.57677765543.43',
  '63.62.52.676542.3',
  '2.53.53.43.546533',
  '.42.43.43.43.43653',
  '...32.32.43.33.2354',
  '.....2..32.32.32..34',
  '..........2..2..2..3',
];
const under = [
  '.....343.33',
  '...34.344332',
  '..344443322',
  '.42.32.32.21',
  '3..32.21.1',
  '..2',
];
const low = [
  '.......4544',
  '....675636765',
  '..675..774.365',
  '.52..6763565..4',
  '...675.73..55',
  '..53.675355..3',
  '....64.52..4',
  '...4.675344',
  '....54.62..3',
  '.....5633',
  '....4.54.2',
  '.....53',

];

function draw(frame) {
  const img = new Img(42,27);
  softShadow(img,23,23,15,3.5,.65);
  softShadow(img,22,22,7,2,1.1);
  const wind = [0,1,0,-1][frame];
  const lag = [-1,0,1,0][frame];

  function frond(rows,x,y,dir,light,bend) {
    const pixels = [];
    rows.forEach((row,j) => {
      for (const [i,s] of [...row].entries()) {
        if (s === '.') continue;
        const [dx,dy] = bend(i,j);
        const shade = Math.max(1,Math.min(8,Number(s)+light));
        pixels.push([x+i*dir+dx,y+j+dy,shade]);
      }
    });
    // Keep a clear pixel around the frame, including at full sway.
    for (const [u,v] of pixels) {
      if (u>1) img.set(u-1,v,'#11262d');
      if (u<40) img.set(u+1,v,'#11262d');
      if (v>1) img.set(u,v-1,'#153535');
      img.set(u,v+1,'#0e1a22');
    }
    for (const [u,v,k] of pixels) img.set(u,v,u===1 || u===40 || v===1 ? '#11262d' : palette[k]);
  }

  frond(tall,36,2,-1,-1,(_,j) => [j<5 ? lag : 0,0]);
  frond(tall,8,1,1,0,(_,j) => [j<6 ? wind : 0,0]);
  frond(wing,40,8,-1,-1,(i) => [0,i<7 ? lag : 0]);
  frond(wing,1,8,1,0,(i) => [0,i<6 ? wind : 0]);
  frond(under,7,15,1,0,() => [0,0]);
  frond(forward,20,14,1,0,(i) => [0,i>13 ? wind : 0]);
  frond(low,11,13,1,0,(_,j) => [j>6 ? lag : 0,0]);
  return img;
}

export const fern = {
  w: 42, h: 27, pivot: [11,20],
  clips: { idle: { frames: 4, ms: 300, loop: true, draw } },
};
