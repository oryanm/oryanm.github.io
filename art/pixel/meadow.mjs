import { Img, hash, noise } from './draw.mjs';

// G1 grass and meadow. `tile` paints ground tile (i, j) for how dry its four grid corners are, 0 green, 1 half-dry and
// 2 dry; ground.mjs paints every grass tile with it. `meadow` is a 6×6 sample of it on a made-up field.

// Each row runs from the shade beneath a tuft to the sunlit seed tips.
const colors = [
  '39512f 4c6736 5e783c 6c8541 778f45 839c4e 97aa57 aebe65 c7cd79',
  '48572e 5a6d36 6b7e3e 798b44 84954a 919f50 a4ae5b bbbf69 d4cf7c',
  '565c31 6a7038 7d8141 8b8e47 989a4e a6a556 b9b562 cdc571 e0d584',
  '655d32 7c703b 908244 9f904b aa9b52 b8a75d c9b66a dcc77e ebd996',
  '705b34 886c3c 9f8048 ae9050 bc9d58 c9aa64 d9bb74 e6cd8a f3dfa3'
].map(row=>row.split(' ').map(c=>'#'+c));
const clamp = t=>Math.max(0,Math.min(1,t));
const smooth = t=>clamp(t)**2*(3-2*clamp(t));
const mix = (a,b,t)=>a+(b-a)*t;
const grid = [
  '0112222',
  '0011222',
  '0001122',
  '0001112',
  '0011111',
  '0001100',
  '0000000'
];
const level=(i,j)=>+grid[Math.max(0,Math.min(6,j))][Math.max(0,Math.min(6,i))];
function material(x,y,corner){
  const u=(y/32+(x+.5)/64), v=(y/32-(x+.5)/64);
  const i=Math.floor(u), j=Math.floor(v), a=smooth(u-i), b=smooth(v-j);
  const d=mix(mix(corner(i,j),corner(i+1,j),a),mix(corner(i,j+1),corner(i+1,j+1),a),b);
  const broad=noise(x/23,y/12,71)-.5, detail=noise(x/6,y/3,82)-.5;
  const dry=Math.round(2*Math.max(0,Math.min(2,d+.55*broad+.33*detail)));
  const tone=Math.round(4+1.6*broad+1.25*detail+.54*(noise(x/3,y,13)-.5));
  return [colors[dry],tone];
}

export function tile(i,j,corner=level){
  const img=new Img(64,31), left=(i-j)*32-32, top=(i+j)*16+1;
  function put(x,y,c){
    const u=x-left,v=y-top;
    if(Math.abs(u-31.5)<2+2*Math.min(v,30-v)) img.set(u,v,c);
  }
  for(let y=top;y<top+31;y++)for(let x=left;x<left+64;x++){
    const [p,t]=material(x,y,corner);
    put(x,y,p[t]);
  }
  // Overlapping patches of short bent blades and longer fans. Sample past
  // the crop so that leaves and their shadows continue into adjacent tiles.
  for(let b=Math.floor((top-3)/4);b<=(top+40)/4;b++)
  for(let a=Math.floor((left-8)/7);a<=(left+71)/7;a++){
    const r=k=>hash(a,b,k);
    const x=a*7+Math.floor(7*r(1)),y=b*4+Math.floor(4*r(2));
    const cover=noise(x/17,y/9,42);
    if(r(3)>.32+cover*.71)continue;
    const [p,t]=material(x,y,corner);
    const tall=r(4)<.36*cover, lean=r(5)>.4?1:-1;
    const dot=(u,v,s)=>put(x+u*lean,y+v,p[Math.max(0,Math.min(8,t+s))]);
    dot(0,0,-2);dot(1,0,-1);dot(2,0,-1);
    if(tall){
      dot(-1,0,-1);dot(0,-1,-2);dot(-1,-2,-1);dot(-2,-3,2);
      dot(1,-1,-1);dot(1,-2,1);dot(2,-3,2);dot(2,-4,3);
      dot(2,-1,1);dot(3,-2,2);dot(-1,-1,1);
    }else{
      dot(-1,-1,1);dot(0,-1,1);
      if(r(6)<.55){dot(1,-1,-1);dot(2,-2,2)}
    }
  }
  // Low islands of clover, with buttercups and a few white daisies.
  for(let b=Math.floor((top-12)/18);b<=(top+46)/18;b++)
  for(let a=Math.floor((left-16)/34);a<=(left+80)/34;a++){
    const r=k=>hash(a,b,k+400);
    const X=a*34+Math.floor(r(1)*34), Y=b*18+Math.floor(r(2)*18);
    const [p]=material(X,Y,corner);
    if(r(3)>(p===colors[4]?.1:.32))continue;
    const white=r(4)<.46;
    for(let k=0;k<8;k++){
      const x=X+Math.floor(18*r(5+k)-9),y=Y+Math.floor(8*r(15+k)-4);
      const d=(u,v,c)=>put(x+u,y+v,c);
      d(0,0,p[1]);d(1,0,p[2]);d(2,0,p[3]);
      d(-1,-1,p[2]);d(-2,-2,p[5]);d(-1,-2,p[6]);
      d(1,-1,p[5]);d(2,-2,p[6]);
      if(k>1+r(28)*2)continue;
      d(0,-1,p[1]);d(0,-2,p[2]);d(0,-3,'#9e642c');
      d(-1,-4,white?'#fff4ce':'#ffdb57');d(0,-4,'#e69731');
      d(1,-4,white?'#e5deaf':'#f9bf37');d(0,-5,white?'#fff9dc':'#ffea81');
    }
  }
  return img;
}
function draw(){
  const sheet=new Img(392,200);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)sheet.blit(tile(i,j),164+(i-j)*32,5+(i+j)*16);
  return sheet;
}
export const meadow={w:392,h:200,pivot:[196,196],clips:{idle:{frames:1,ms:0,loop:false,draw}}};
