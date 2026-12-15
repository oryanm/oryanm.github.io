import { Img, hash, noise } from './draw.mjs';

// G1 grass and meadow. `tile` paints ground tile (i, j) for how dry its four grid corners are, 0 green, 1 half-dry and
// 2 dry; the wood floor is painted with it. Its parts are shared with the ground's lawn pieces: `fields` and `material`
// for the grass, `tufts` and `tuft` for its blades, `clover` and `island` for the clover. `meadow` is a 6×6 sample of it
// on a made-up field.

// Each row runs from the shade beneath a tuft to the sunlit seed tips.
export const colors = [
  '39512f 4c6736 5e783c 6c8541 778f45 839c4e 97aa57 aebe65 c7cd79',
  '48572e 5a6d36 6b7e3e 798b44 84954a 919f50 a4ae5b bbbf69 d4cf7c',
  '565c31 6a7038 7d8141 8b8e47 989a4e a6a556 b9b562 cdc571 e0d584',
  '655d32 7c703b 908244 9f904b aa9b52 b8a75d c9b66a dcc77e ebd996',
  '705b34 886c3c 9f8048 ae9050 bc9d58 c9aa64 d9bb74 e6cd8a f3dfa3'
].map(row=>row.split(' ').map(c=>'#'+c));
const clamp = t=>Math.max(0,Math.min(1,t));
const smooth = t=>clamp(t)**2*(3-2*clamp(t));
const mix = (a,b,t)=>a+(b-a)*t;
const mod = (a,n)=>((a%n)+n)%n;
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

// The value noise behind the material, by name: [cell width, cell height, seed]. `fields(span)` stretches each field's
// cells to fit span.w × span.h a whole number of times, so the field repeats with it; without a span the cells keep
// these sizes. `seeds` swaps a field's seed for another, for a field of the same grain that does not match this one.
const CELLS={broad:[23,12,71],detail:[6,3,82],fine:[3,1,13],cover:[17,9,42]};
export function fields(span,seeds={}){
  return Object.fromEntries(Object.entries(CELLS).map(([name,[cw,ch,seed]])=>{
    const s=seeds[name]??seed;
    if(!span)return[name,(x,y)=>noise(x/cw,y/ch,s)];
    const [nx,ny]=[Math.round(span.w/cw),Math.round(span.h/ch)];
    const [w,h]=[span.w/nx,span.h/ny];
    return[name,(x,y)=>noise(x/w,y/h,s,[nx,ny])];
  }));
}
const MEADOW=fields();

// The grass at (x, y), x and y counted from the grid's corner (0, 0): [row of colors, step along it]. `corner(i, j)` is
// how dry grid corner (i, j) is.
export function material(x,y,corner,f=MEADOW){
  const u=(y/32+(x+.5)/64), v=(y/32-(x+.5)/64);
  const i=Math.floor(u), j=Math.floor(v), a=smooth(u-i), b=smooth(v-j);
  const d=mix(mix(corner(i,j),corner(i+1,j),a),mix(corner(i,j+1),corner(i+1,j+1),a),b);
  const broad=f.broad(x,y)-.5, detail=f.detail(x,y)-.5;
  const dry=Math.round(2*Math.max(0,Math.min(2,d+.55*broad+.33*detail)));
  const tone=Math.round(4+1.6*broad+1.25*detail+.54*(f.fine(x,y)-.5));
  return [dry,tone];
}

// Each tuft rooted in [x0, x1] × [y0, y1], in order: `each(x, y, r, cover)` with the tuft's root, its randoms and how
// thick the grass is there. Roots sit on a jittered grid of about 7×4 px. With `span` the grid is stretched to fit it,
// its jitter and the cover repeat with it, and `seed` picks the jitter.
export function tufts(x0,y0,x1,y1,each,{span,seed=0,f=MEADOW}={}){
  const [nx,ny]=span?[Math.round(span.w/7),Math.round(span.h/4)]:[0,0];
  const [cw,ch]=span?[span.w/nx,span.h/ny]:[7,4];
  const thin=cw*ch/28;
  for(let b=Math.floor(y0/ch);b<=y1/ch;b++)
  for(let a=Math.floor(x0/cw);a<=x1/cw;a++){
    const r=span?k=>hash(mod(a,nx),mod(b,ny),seed+k):k=>hash(a,b,seed+k);
    const x=Math.floor(a*cw)+Math.floor(cw*r(1)),y=Math.floor(b*ch)+Math.floor(ch*r(2));
    const cover=f.cover(x,y);
    if(r(3)>(.32+cover*.71)*thin)continue;
    each(x,y,r,cover);
  }
}

// One tuft of short bent blades, or of longer fans where the grass is thick. `put(x, y, step)` paints a pixel `step`
// along the tuft's row of colors, `t` the step of the grass at its root.
export function tuft(put,x,y,r,t,cover){
  const tall=r(4)<.36*cover, lean=r(5)>.4?1:-1;
  const dot=(u,v,s)=>put(x+u*lean,y+v,Math.max(0,Math.min(8,t+s)));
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

// The clover island of grid cell (a, b), 34×18 px, if it has one: its centre and its row of colors. `r(k)` is the
// island's k-th random, which `island` draws it with too.
export function clover(a,b,corner,r){
  const X=a*34+Math.floor(r(1)*34), Y=b*18+Math.floor(r(2)*18);
  const [row]=material(X,Y,corner);
  return r(3)>(row===4?.1:.32)?null:{X,Y,row};
}

// A low island of eight clover sprigs round (X, Y) in `p`, a row of colors, with buttercups and a few white daisies.
export function island(put,X,Y,p,r){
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

export function tile(i,j,corner=level){
  const img=new Img(64,31), left=(i-j)*32-32, top=(i+j)*16+1;
  function put(x,y,c){
    const u=x-left,v=y-top;
    if(Math.abs(u-31.5)<2+2*Math.min(v,30-v)) img.set(u,v,c);
  }
  for(let y=top;y<top+31;y++)for(let x=left;x<left+64;x++){
    const [row,t]=material(x,y,corner);
    put(x,y,colors[row][t]);
  }
  // Overlapping patches of short bent blades and longer fans. Sample past
  // the crop so that leaves and their shadows continue into adjacent tiles.
  tufts(left-8,top-3,left+71,top+40,(x,y,r,cover)=>{
    const [row,t]=material(x,y,corner);
    tuft((x,y,s)=>put(x,y,colors[row][s]),x,y,r,t,cover);
  });
  // Low islands of clover, with buttercups and a few white daisies.
  for(let b=Math.floor((top-12)/18);b<=(top+46)/18;b++)
  for(let a=Math.floor((left-16)/34);a<=(left+80)/34;a++){
    const r=k=>hash(a,b,k+400);
    const at=clover(a,b,corner,r);
    if(at)island(put,at.X,at.Y,colors[at.row],r);
  }
  return img;
}
function draw(){
  const sheet=new Img(392,200);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)sheet.blit(tile(i,j),164+(i-j)*32,5+(i+j)*16);
  return sheet;
}
export const meadow={w:392,h:200,pivot:[196,196],clips:{idle:{frames:1,ms:0,loop:false,draw}}};
