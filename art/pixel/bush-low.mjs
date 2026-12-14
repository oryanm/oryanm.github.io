import { Img, softShadow } from './draw.mjs';
import { limb, leaf } from './branches.mjs';

// Paired, folded leaves. The newest leaves turn up at the ends of the shoots.
const sprays = {
  spear: [
    '    88',
    '   876  78',
    ' 8 766 776',
    ' 8756 765',
    '  764655  77',
    '76 554567765',
    '66544554655',
    ' 54434455',
    '  4334344',
    '    323 3',
  ],
  sweep: [
    '      87   87',
    '  87 776  765',
    '  76565 6765',
    '  665457655 77',
    ' 7654445567765',
    '6554356445655',
    '54 46554444',
    '   554334 4',
    '   4  3',
  ],
  curl: [
    '   887   7',
    '  8766 776',
    ' 7655 7655',
    ' 65567644 76',
    ' 54765445665',
    '45665534554',
    '4554543344',
    '34 44 33 3',
    '3  4   2',
  ],
  bud: [
    '   87',
    '  876 77',
    ' 765 765',
    '7654655',
    ' 54544',
    ' 4343',
    '  3',
  ]
};

function draw(frame) {
  const img = new Img(61,40);
  softShadow(img,31,34,25,4.5,.75);
  softShadow(img,30,34,16,3.3,1.1);
  softShadow(img,29,34,7,2,1.4);
  const branch = (...points) => limb(img,points,-1);

  function shoot(name,x,y,light,dir=1,wind=0,movingRows=4) {
    const rows = sprays[name];
    const half = Math.floor(Math.max(...rows.map(row=>row.length))/2);
    const shift = [[0,0,0,0],[0,1,0,-1],[0,1,1,0],[0,0,1,0]][wind][frame];
    const pixels = [];
    rows.forEach((row,j)=>{
      for(let i=0;i<row.length;i++) {
        if (row[i]===' ') continue;
        const u = x+dir*(i-half)+(j<movingRows ? shift : 0);
        pixels.push([u,y+j,Math.max(1,+row[i]+light)]);
      }
    });
    for (const [u,v] of pixels) {
      img.set(u,v-1,leaf[Math.max(2,light+3)]);
      img.set(u-1,v,leaf[2]); img.set(u+1,v,leaf[1]);
      img.set(u,v+1,leaf[1]);
    }
    for (const [u,v,t] of pixels) img.set(u,v,leaf[t]);
  }

  // Back growth, rising to the left of the crown.
  branch([30,34,1.3],[32,29,1],[32,21,.9],[36,14,.6]);
  shoot('curl',31,13,-2);
  shoot('spear',36,8,-1,1,2);
  branch([28,34,1.4],[23,28,1.2],[21,19,1],[23,10,.6]);
  branch([22,24,1],[16,18,.7],[14,12,.5]);
  shoot('sweep',18,13,-2,-1);
  shoot('curl',25,11,-2);
  shoot('bud',16,8,0,-1,1);
  shoot('spear',23,3,1,-1,1);
  shoot('sweep',27,8,0,1,2);
  shoot('curl',19,10,0,-1);

  // Long stems arch out, with short vertical spurs along the upper side.
  branch([29,34,1.5],[24,31,1.3],[19,26,1],[12,25,1],[7,23,.6]);
  branch([16,26,1],[12,20,.7],[10,17,.5]);
  shoot('sweep',11,20,-2,-1);
  shoot('spear',11,14,0,-1,1);
  shoot('curl',8,20,0,-1,2);
  shoot('bud',16,19,-1);
  branch([29,34,1.5],[35,30,1.2],[40,23,1],[48,20,.8],[53,20,.5]);
  branch([40,24,1],[42,18,.7],[41,14,.5]);
  shoot('sweep',46,18,-2);
  shoot('spear',42,11,-1,-1,2);
  shoot('sweep',49,13,0,1,3);
  // Keep the outer leaf below the moving tips so its outline clears the frame.
  shoot('curl',53,19,-1,1,3,3);
  shoot('curl',42,17,0);

  // Shorter shoots in front shield the root crown.
  branch([30,34,1.4],[36,32,1.1],[45,28,.8],[50,25,.6]);
  branch([28,34,1.3],[27,28,.9],[25,22,.5]);
  shoot('sweep',41,25,-2);
  shoot('spear',47,22,-1,1,3);
  shoot('bud',38,24,-1,-1);
  shoot('sweep',25,24,-2,-1);
  shoot('spear',27,19,0,1,2);
  shoot('curl',19,23,0,-1,1);
  shoot('curl',33,25,-1);
  shoot('bud',26,28,-1,-1);
  return img;
}

export const bushLow = {w:61,h:40,pivot:[29,29],clips:{idle:{frames:4,ms:340,loop:true,draw}}};
