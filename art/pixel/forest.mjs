import { Img, hash } from './draw.mjs';
import { tile } from './meadow.mjs';

// G2 forest floor. `floor` turns a pixel of G1 grass into the wood's floor of shaded moss, soil, fallen leaves and
// twigs, as deep as `depth` says; ground.mjs paints the repeating wood floor with it. Its patterns repeat every 960×640
// px, the wood tile's size. `share` is how much of the grass the floor covers, which the lawn's edge into the wood
// shows the wood floor by. `forest` is a sample of meadow fading into the wood.

const W=960,H=640;
const TILE={w:W,h:H};
const mod=(x,m)=>(x%m+m)%m;
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const mix=(a,b,t)=>a+(b-a)*t;
// Noise on cells of about w×h px, stretched to fit span.w × span.h a whole number of times, so it repeats with it.
function field(x,y,w,h,seed,span=TILE){
  const nx=Math.round(span.w/w),ny=Math.round(span.h/h);
  const u=x/(span.w/nx),v=y/(span.h/ny),i=Math.floor(u),j=Math.floor(v);
  const r=(a,b)=>hash(mod(i+a,nx),mod(j+b,ny),seed);
  return mix(mix(r(0,0),r(1,0),ease(u-i)),mix(r(0,1),r(1,1),ease(u-i)),ease(v-j));
}

// How much of the grass at (x, y) the floor covers at `depth`, in fifths: 0 bare grass, 1 all floor. Its noise repeats
// with `span`.
export function share(x,y,depth,span=TILE){
  if(depth<=0)return 0;
  const broad=field(x,y,48,32,81,span), fleck=field(x,y,5,2,76,span), patch=field(x,y,16,8,77,span);
  const t=ease(depth+(patch-.5)*.42+(broad-.5)*.56+(fleck-.5)*.21);
  return Math.round(5*ease(depth+4*depth*(1-depth)*(t-ease(depth))))/5;
}
const ramp=s=>s.split(' ').map(c=>[0,2,4].map(k=>parseInt(c.slice(k,k+2),16)));
const moss=ramp('203728 293f30 324e35 405b39 4e693e 5f7844 728a4d 8c9b58');
const sun=ramp('39512f 4c6736 5e783c 718943 7c9549 8ba252 a2b45e c3cc75');
const mulch=ramp('282f29 36392d 414333 4f4b36 5d563c 6b6243 786f4e 867b56');
const leaves=[
  '2a3026 503e2d 785336 996e3e b58b4d',
  '283127 49452a 6c6734 888040 aaa053',
  '252e27 45392b 684631 885339 a46e47',
  '263425 39492b 536337 697e40 849648'
].map(ramp);
const debris=new Img(W,H);
function scatter(){
  for(let j=0;j<H/5;j++)for(let i=0;i<W/8;i++){
    const r=k=>hash(i,j,1000+k),x=i*8+Math.floor(r(0)*8),y=j*5+Math.floor(r(1)*5);
    const bank=field(x,y,32,16,78);
    if(r(2)>.1+.79*bank**2) continue;
    const p=leaves[Math.floor(r(3)*4)],dir=r(4)<.5?-1:1;
    const put=(a,b,c)=>debris.set(mod(x+a*dir,W),mod(y+b,H),p[c]);
    if(r(5)<.09){
      for(let k=0;k<11;k++){
        const v=-Math.floor((k+(k>5?2:0))/3);
        put(k,v+1,0);put(k,v,1);if(k%4<2)put(k,v,2);
      }
      put(5,-2,1);put(5,-3,2);put(4,-4,2);
    }else if(r(6)<.55){
      put(0,0,0);put(1,0,0);put(1,-1,2);put(2,-1,3);
      if(r(7)>.5)put(0,-1,3);
    }else{
      const blade=r(7)<.5?['    4','  433',' 4321','1210 ',' 00  ']:['  44  ',' 43332','12210 ',' 000  '];
      blade.forEach((row,b)=>[...row].forEach((c,a)=>{if(c!==' ')put(a,b-3,+c)}));
    }
  }
}
scatter();

// x and y are continuous world pixels. Depth varies from 0 at the
// meadow edge to 1 at the start of the repeating woodland.
export function floor(x,y,grass,depth){
  const shade=share(x,y,depth);
  if(!shade)return grass;
  const broad=field(x,y,48,32,81), fleck=field(x,y,5,2,76);
  const patch=field(x,y,16,8,77),bank=field(x,y,32,16,78);
  const soil=bank+.32*(patch-.5)+.24*(fleck-.5)>.66;
  const light=(grass[1]-142)/27;
  const n=Math.max(0,Math.min(7,Math.round(3.4+2.6*(broad-.5)+1.4*(patch-.5)+1.1*(fleck-.5)+light*(soil?.25:.82))));
  const leaf=debris.get(mod(x,W),mod(y,H));
  if(leaf && shade>=.4)return leaf;
  const c=(soil?mulch:moss)[n];
  const base=sun[n];
  return [0,1,2].map(k=>Math.round(mix(base[k],c[k],shade)));
}

function draw(){
  const img=new Img(392,200);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
    const turf=tile(i,j,()=>0);
    for(let v=0;v<31;v++)for(let u=0;u<64;u++){
      const c=turf.get(u,v);
      if(!c)continue;
      const x=164+(i-j)*32+u,y=5+(i+j)*16+v;
      const depth=clamp((x-130+(100-y)*.7)/112);
      img.set(x,y,floor(x,y,c,depth));
    }
  }
  return img;
}
export const forest={w:392,h:200,pivot:[196,196],clips:{idle:{frames:1,ms:0,loop:false,draw}}};
