import {Img,hash,noise} from './draw.mjs';

// G7 snow: `blanket` is one 320×160 field of powder with wind ridges, repeating in ground pixels across the lawn,
// the meadow, the forest floor and the wood tile. `thaw` paints the melted ring round the fire in pixels about the
// fire's centre, giving its apron's ash, a wet edge and banked snow before the blanket.

const ice='798ca8 91a6c0 a7bbd1 b9cce0 c6d7e8 cfdfee d8e6f2 e0ecf6 e7f1f9 eff6fc f7fbff fffffb'.split(' ').map(c=>'#'+c);
const mod=(x,n)=>x-n*Math.floor(x/n);
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const clamp=t=>Math.max(0,Math.min(1,t));
// A continuous blanket across five by five staggered tile pairs.
function field(x,y,n,m,seed){
  const u=x*n/320,v=y*m/160,i=Math.floor(u),j=Math.floor(v);
  const row=k=>mix(hash(mod(i,n),mod(k,m),seed),hash(mod(i+1,n),mod(k,m),seed),smooth(u-i));
  return mix(row(j),row(j+1),smooth(v-j))-.5;
}
function powder(x,y){
  const swell=field(x,y,9,8,107), wind=field(x,y,15,19,27);
  const grit=field(x,y,65,76,35), frost=hash(x,y,36);
  let tone=7.5+2.9*swell+1.6*wind+.9*grit;
  // Crescent ridges, shallow at the windward shoulder and steep in the lee.
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const a=Math.floor(x/64)+i,b=Math.floor(y/32)+j;
    const r=k=>hash(mod(a,5),mod(b,5),k);
    const dx=x-64*(a+r(13)),dy=y-32*(b+r(74));
    const u=dx/(9+24*r(24)), end=1-u*u;
    if(end<=0)continue;
    const v=dy+(r(30)-.5)*dx*.35+u*u*(2+4*r(21))+wind*3+grit*1.8;
    const lift=(.45+.65*r(8))*end;
    tone+=lift*(2.6*clamp(1-Math.abs(v+1.6)/5)-3.4*clamp(1-Math.abs(v-1.8)/3.2));
  }
  if(frost>.985 && wind>.06)tone+=2;
  if(frost<.019 && swell<-.08)tone-=1.4;
  return ice[Math.min(11,Math.round(tone))];
}
export function blanket(){
  const img=new Img(320,160);
  for(let y=0;y<160;y++)for(let x=0;x<320;x++)img.set(x,y,powder(x,y));
  return img;
}
// Local coordinates about the stone ring, with the approved ash beneath.
export function thaw(x,y,ash,snow){
  const d=Math.hypot(x,2*y);
  const curl=(noise(x/9,y/4,67)-.5)*11+(noise(x/3,y/2,63)-.5)*5;
  const edge=d-46+curl+(hash(x,y,4)-.5)*2;
  const sun=-(x+3*y)/Math.max(1,d);
  if(edge<0 && ash){
    if(edge< -5 || edge < -hash(x,y,18)*4-1)return ash;
    const wet=clamp((edge+5)/5);
    return [0,1,2].map(i=>Math.round(mix(ash[i],[84,86,99][i],wet)*.125)*8).concat(255);
  }
  if(edge>12)return snow;
  const foot=edge<1?2:edge<3?4:edge<5?5:6.6;
  const level=foot+sun*(edge<5?-.8:.65)+noise(x/4,y/2,22)*1.6;
  const c=ice[Math.max(0,Math.min(11,Math.round(level)))];
  return edge>7+noise(x/5,y/2,51)*5?snow:c;
}
