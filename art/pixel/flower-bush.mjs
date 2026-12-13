import { Img, softShadow } from './draw.mjs';
import { leaf, limb } from './branches.mjs';

const green = [...leaf.slice(0,3),'#21463d','#2b6046','#407a51','#609457','#86ac5e','#aec965','#d4db7a',leaf[10]];
const rose = ['#202f3a','#37496c','#425882','#4f6996','#5e7ca9','#7290b7','#8aa2c0','#8aa2c0','#b86a31','#ffce59','#fff19b'];
const spear = ['9','897','78976','678775','567865',' 567655',' 456754','  45654','    454','      4'];
const wing = ['  8987','98789776',' 67867865','  56786654','    456654','       344'];
const arch = ['     8877','   89777665','  786655645',' 675534  34',' 6543','543','53','3'];
const drop = ['   786','  87665',' 776565',' 665654',' 55654',' 46543',' 4543',' 543',' 43',' 3'];
const open = ['   65 5','  764554','65 5434 54','7654323454','65449a8432',' 23489232','  6544543','  543 32'];
const cup = ['  54 65','65 34545','754398354',' 6543453','  43432','   221'];
const bud = [' 5','654','543',' 32'];

function draw(f) {
  const img = new Img(60,43);
  softShadow(img,29,33,24,6,.7);
  softShadow(img,29,33,17,4,1);
  softShadow(img,28,33,7,2,1.4);
  for (const path of [
    [[28,34,2],[30,25,2],[26,17,1],[29,8,.6]],
    [[28,33,1.4],[23,26,1.3],[15,22,1],[12,17,.6]],
    [[28,32,1.4],[35,26,1],[43,22,1],[48,16,.6]],
    [[31,29,1],[39,30,1],[47,26,.6]],
    [[25,29,1],[17,30,1],[10,26,.6]],
  ]) limb(img,path,-1);
  function paint(rows,x,y,d,t,p=green) {
    const dots=[];
    rows.forEach((row,j)=>[...row].forEach((c,i)=>{
      if(c!==' ') dots.push([x+d*i,y+j,c==='a'?10:+c]);
    }));
    for(const [u,v] of dots){
      img.set(u-1,v,green[1]); img.set(u+1,v,green[1]);
      img.set(u,v-1,green[2]); img.set(u,v+1,green[0]);
    }
    for(const [u,v,k] of dots) img.set(u,v,p[k>=8 && p===rose?k:Math.max(1,Math.min(10,k+t))]);
  }
  const breeze=[0,1,1,0][f], lag=[0,0,1,1][f];
  function spray(x,y,d,t,flower,wind=0) {
    paint(spear,x-6*d+wind,y-9,d,t);
    paint(wing,x+9*d+wind,y-6,-d,t-1);
    paint(wing,x-9*d,y-4,d,t-1);
    if(flower) paint(flower,x-d*Math.floor(flower[0].length/2)+wind,y-9,d,Math.min(t,0),rose);
    paint(drop,x+4*d,y-1,-d,t-2);
    paint(arch,x-10*d,y-2,d,t-1);
  }
  spray(37,16,-1,-1,cup,lag);
  spray(22,17,1,0,null,breeze);
  spray(29,11,1,0,open,breeze);
  spray(46,24,-1,-1,open,lag);
  spray(13,23,1,0,cup,breeze);
  spray(33,20,-1,-1,null);
  spray(22,22,-1,0,open,lag);
  paint(wing,54,24,-1,-2);
  paint(drop,51,26,-1,-2);
  paint(arch,49,28,-1,-1);
  paint(bud,43,23,-1,-1,rose);
  paint(drop,37,26,1,-2);
  paint(drop,9,26,1,-2);
  paint(arch,8,25,1,0);
  paint(wing,13,25,1,-1);
  paint(drop,17,26,1,-2);
  paint(spear,32,17,1,-1);
  paint(wing,43,23,-1,-1);
  paint(cup,31+lag,20,1,0,rose);
  paint(arch,25,23,1,-1);
  paint(drop,31,24,1,-2);
  paint(wing,24,22,1,-1);
  paint(arch,25,25,-1,-2);
  return img;
}

export const flowerBush = {
  w:60,h:43,pivot:[28,32],
  clips:{idle:{frames:4,ms:320,loop:true,draw}},
};
