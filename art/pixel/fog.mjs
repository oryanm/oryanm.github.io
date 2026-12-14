import {Img} from './draw.mjs';

// W2 fog. `paintFog` paints a 480×160 tile of translucent banks that repeats both ways. build-art saves it as
// fog.png, and the renderer screens two drifting copies of it over the scene.

// Each bank rises from a long shallow shelf. Narrow tendrils peel off
// downwind, leaving clear air between the denser folds.
const folds=[
  [32,47,144,22,.51],[4,37,61,19,.53],[59,30,48,14,.62],
  [98,42,56,11,.52],[151,48,67,5,.43],[186,53,47,3,.22],
  [421,56,72,9,.38],[377,62,54,4,.32],[80,63,64,4,.31],
  [252,114,166,23,.53],[207,102,75,16,.67],[262,91,45,17,.54],
  [299,107,73,12,.55],[367,116,66,6,.51],[386,124,48,3,.27],
  [171,117,50,9,.35],[126,125,77,4,.32],[247,132,66,5,.29],
  [371,3,96,14,.41],[354,154,53,11,.5],[408,9,72,4,.39],
  [12,98,64,7,.36],[44,105,53,3,.18],[254,24,49,5,.25]
];
const wrap=(x,w)=>x-w*Math.round(x/w);
export function paintFog(){
  const img=new Img(480,160);
  for(let y=0;y<160;y++)for(let x=0;x<480;x++){
    const u=x*Math.PI/240,v=y*Math.PI/80;
    const X=x+8*Math.sin(3*v+2*u)+3*Math.sin(6*v-5*u);
    const Y=y+4*Math.sin(3*u+v)+2.5*Math.sin(6*u-2*v)
      +1.4*Math.cos(9*u+3*v)+.6*Math.sin(17*u-4*v);
    let clear=1;
    for(const [cx,cy,w,h,strength] of folds){
      const a=wrap(X-cx,480)/w,b=wrap(Y-cy,160)/h;
      const d=1-a*a-b*b*(b>0?1.45:.72);
      if(d>0)clear*=1-strength*d*d*(3-2*d);
    }
    const mist=(1-clear)*(.91+.06*Math.sin(4*u-3*v)+.03*Math.sin(7*u+5*v));
    img.set(x,y,[232,241,249,Math.round(234*mist)]);
  }
  return img;
}
