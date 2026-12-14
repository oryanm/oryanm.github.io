import { Img, softShadow } from './draw.mjs';
import { limb, leaf } from './branches.mjs';

// Each spray folds around a single bud. Tips catch light above the older leaves.
const sprays = {
  fan: [
    '        88     ',
    '  888  887  77 ',
    '  8777 76 7776 ',
    '   766 657766  ',
    '    65545765   ',
    '  777748855666 ',
    ' 776648876 5566',
    '766548776443 55',
    '65 347663355  4',
    '   3565 3 544  ',
    '   354  2  33  ',
    '    3          ',
  ],
  arch: [
    '       888      ',
    '   88877776  66 ',
    '  887766556 665 ',
    ' 8766577745655  ',
    ' 65 47776545666 ',
    '   4776644455566',
    ' 664765 45543344',
    '665465 455443  3',
    '54 34 454  33   ',
    '4     43    2   ',
  ],
  spire: [
    '     8     ',
    '    887    ',
    ' 7  876  77',
    ' 77 76 7776',
    ' 776667766 ',
    '  6655565  ',
    '    477  66',
    '  665776665',
    ' 665466555 ',
    '654 35543  ',
    '53  454 33 ',
    '    43   2 ',
  ],
  frond: [
    '   88     ',
    '   877  77',
    '  7 765776',
    ' 77566566 ',
    ' 7664465  ',
    ' 65 45555 ',
    ' 4 4564455',
    '   55 3 44',
    '   4  3  3',
  ],
};

function draw(frame) {
  const img = new Img(61,48);
  softShadow(img,32,42,23,5.3,0.7);
  softShadow(img,31,42,13,3.5,1.25);
  softShadow(img,30,42,7,2.1,1.5);
  const wood = (path, light=0) => limb(img,path,light);

  // A puff travels along the crown and trails off down the flanks.
  function spray(id, x, y, exposure=0, flip=false, phase=-1) {
    const rows = sprays[id];
    const w = rows[0].length;
    const drift = phase<0 ? 0 : (phase===3 ? [0,0,1,0] : [0,1,0,-1])[frame];
    const spots = [];
    rows.forEach((line,j) => {
      const bend = j < (id==='spire' ? 5 : 4) ? drift : 0;
      for (let i=0; i<w; i++) if (line[i] !== ' ') {
        const px = x + (flip ? w-1-i : i) - (w>>1) + bend;
        const py = y + j;
        const lit = +line[i] + exposure;
        spots.push([px,py,Math.max(1,lit)]);
      }
    });
    for(const [u,v] of spots) {
      img.set(u,v-1,leaf[Math.max(2,exposure+3)]);
      img.set(u-1,v,leaf[2]); img.set(u+1,v,leaf[1]); img.set(u,v+1,leaf[1]);
    }
    for(const [u,v,t] of spots) img.set(u,v,leaf[t]);
  }
  // Receding shoots, in shade behind the main fork.
  spray('arch',26,19,-3);
  spray('fan',43,21,-3,true);
  spray('arch',39,14,-2);
  spray('fan',17,17,-2,true);
  wood([[28,42,1.6],[33,37,1.9],[38,31,1.4],[38,20,.7]],0);
  wood([[35,34,1.4],[42,33,1.1],[51,26,.7]]);
  wood([[32,42,1.8],[29,36,1.8],[26,30,1.2],[26,26,1.1],[25,19,1.3],[29,10,.7]]);
  wood([[27,32,1.1],[35,24,1.2],[38,15,.7]]);
  wood([[29,40,1.9],[23,35,1.6],[19,26,1.3],[17,17,.6]]);
  wood([[22,30,1.2],[14,29,.9],[9,25,.5]]);
  wood([[24,43,.6],[29,40,1.6],[29,37,1.2]],.5);
  wood([[29,41,1.3],[34,43,.8]],.3);
  // Broken sun on the ascending leaders.
  for(const [x,y,t] of [[26,32,5],[27,33,4],[27,34,5],[29,36,4],
    [34,34,5],[33,35,5],[32,36,4],[31,37,3],[30,39,4],[30,40,3],
    [23,35,5],[24,36,4],[25,37,4],[26,38,3],[27,40,4],[26,41,4]])
    img.set(x,y,['#271e24','#37262c','#49322e','#674035','#875339','#b5794a'][t]);
  // Far rim of the canopy.
  spray('spire',43,9,-1,true,0);
  spray('frond',50,15,-1,false,0);
  spray('arch',36,14,-1,true);
  spray('fan',18,9,0,true,0);
  spray('spire',26,3,2,false,0);
  spray('frond',35,6,0,true,0);
  spray('arch',25,10,1);
  // Low arms.
  spray('frond',11,15,1,true,0);
  spray('arch',14,19,0);
  spray('frond',7,25,-1,true);
  spray('fan',50,22,-1,true,3);
  spray('arch',46,29,-2,false);
  // Forward growth laps over the fork.
  spray('fan',43,19,0);
  spray('arch',34,16,1,true,3);
  spray('fan',21,18,0,false);
  spray('frond',29,21,-1,false);
  wood([[26,40,1.1],[21,38,.9],[16,31,.6]],.3);
  spray('fan',14,28,-1);
  spray('frond',42,29,-2);
  spray('frond',36,24,-2,true);
  spray('frond',20,29,-2,true);
  spray('frond',13,23,0,false);
  return img;
}
export const bush = {w:61,h:48,pivot:[31,37],clips:{idle:{frames:4,ms:320,loop:true,draw}}};
