import {Img} from './draw.mjs';

// W1 cloud shadows. `paintClouds` paints a 320×160 tile that repeats both ways: white where the sun falls and
// cool shade under each cloud. build-art saves it as clouds.png, and the renderer draws it multiply over the scene.

// Swollen heads and trailing scraps along two broken wind lanes.
// Centres, half-widths and depths in the repeating plane.
const banks=[
  [301,47,51,22,.74],[15,39,40,24,.97],[44,32,28,15,.82],
  [63,37,25,11,.52],[77,23,18,9,.42],[101,21,12,6,.24],
  [269,60,33,14,.5],[244,58,19,8,.32],[25,61,22,10,.47],
  [109,119,55,25,.87],[145,100,39,21,.97],[179,97,32,15,.71],
  [203,91,20,9,.45],[155,121,24,11,.47],[66,126,35,14,.48],
  [39,136,18,8,.28],[112,144,24,9,.35],
  [224,5,41,16,.56],[248,151,28,13,.66],[267,147,23,8,.38],
  [196,15,23,9,.32],[163,36,16,7,.25],[176,32,10,5,.17],
  [300,104,23,9,.33],[277,110,15,6,.18]
];
const wrap=(x,w)=>x-w*Math.round(x/w);
export function paintClouds(){
  const img=new Img(320,160);
  for(let y=0;y<160;y++)for(let x=0;x<320;x++){
    const u=x*Math.PI/160,v=y*Math.PI/80;
    const X=x+5*Math.sin(3*v+2*u)+2.4*Math.sin(5*v-7*u)+1.2*Math.sin(13*v+9*u);
    const Y=y+3*Math.sin(4*u-v)+1.7*Math.cos(9*u+3*v)+.8*Math.sin(19*u-7*v);
    let light=1;
    for(const [cx,cy,w,h,depth] of banks){
      const dx=wrap(X-cx,320),dy=wrap(Y-cy,160)+.13*dx;
      const r=Math.hypot(dx/w,dy/h);
      const t=Math.min(1,Math.max(0,1.32-r));
      light*=1-depth*t*t*(3-2*t);
    }
    const shade=(1-light)*(.94+.04*Math.sin(5*u+v)+.02*Math.cos(9*u-4*v));
    img.set(x,y,[255,255,255,255].map((c,i)=>c-Math.round([53,42,26,0][i]*shade)));
  }
  return img;
}
