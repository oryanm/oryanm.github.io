import { Img, softShadow } from './draw.mjs';

const flint = ['#363542','#484857','#62636e','#838387','#a5a198','#c8bfab','#ead8b5'];
const sand = ['#3d3940','#544e53','#736869','#948479','#b49e86','#d2b999','#efdbb2'];
const scatter = [
  // A loose seam, with a long flat stone across its lower end.
  [
    [3,-23,sand,['.54','421']],
    [-5,-18,flint,['..55.','.6543','44321','.211.']],
    [0,-14,flint,['.43','321']],
    [-3,-6,sand,['.654','5432','.21.']],
    [1,-4,flint,['....554.','..665543','.5544322','4322211.','.1100...']],
    [-8,1,flint,['.54','321']],
    [-1,5,sand,['64','32']],
  ],
  // Two shoulders touching, with chips spilling off to the right.
  [
    [19,-13,flint,['.654.','54332','.211.']],
    [24,-10,sand,['53','21']],
    [15,-9,sand,['.554..','66443.','543322','.32111','..110.']],
    [10,-7,flint,['..554..','.66543.','5544322','4333211','.21100.']],
    [18,-4,flint,['.653','5432','211.']],
    [23,-2,sand,['.54','321']],
  ],
  // A high edge on the left and a low, sunlit face running down to the right.
  [
    [-7,-22,sand,['.54','321']],
    [-3,-19,flint,['.65.','5432','3211']],
    [-8,-15,flint,['..54.','.6543','.5432','44221','3211.','.10..']],
    [-2,-13,sand,['.554....','665554..','5444543.','.3334322','..22111.','....00..']],
    [6,-9,flint,['54','21']],
    [2,-7,flint,['.654','4321']],
  ],
];

function draw(i) {
  const img = new Img(64,48);
  const stones = scatter[i];
  for (const [x,y,,rows] of stones) {
    const w = rows[0].length;
    softShadow(img, 33+x+Math.floor(w/2), 31+y+rows.length, Math.ceil(w/2)+1, w>4?2:1, 0.8);
  }
  for (const [x,y,palette,rows] of stones) {
    rows.forEach((row,v) => [...row].forEach((tone,u) => {
      if (tone !== '.') img.set(32+x+u,32+y+v,palette[tone]);
    }));
  }
  return img;
}

export const pebbles = {w:64,h:48,pivot:[32,32],clips:{idle:{frames:3,ms:0,loop:false,draw}}};
