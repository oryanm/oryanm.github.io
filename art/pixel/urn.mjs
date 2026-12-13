import { Img, P, softShadow } from './draw.mjs';

const metal = ['#33232a', '#50302a', '#75402a', '#95542b', '#b87436', '#d8994b', '#efbf6b', '#ffe3a1'];
const green = ['#142e32','#20453c','#306344','#4a8444','#79a548','#afc855','#e0e578'];

function draw(frame) {
  const img = new Img(36,50);
  softShadow(img,20,46,12,3.7);
  softShadow(img,18,46,8,2.7,1.4);
  function oval(cy, rx, ry, paint) {
    for(let y=Math.floor(cy-ry); y<=cy+ry; y++) {
      for(let x=0; x<36; x++) {
        const u=(x+0.5-18)/rx, v=(y+0.5-cy)/ry;
        if(u*u+v*v<=1) img.set(x,y,paint(u,v));
      }
    }
  }
  const shine = u => Math.round(2.1-1.6*u+1.7*Math.exp(-((u+.46)**2)/.036));
  const ring = (y,r,b) => oval(y,r,r/2,u=>metal[Math.min(7,b+shine(u))]);
  const edge = (y,r) => oval(y,r,r/2,()=>metal[0]);
  // Stepped circular foot and knopped stem.
  edge(44,8);
  ring(43,8,0);
  ring(42,7.6,2);
  ring(42,6,0);
  ring(41,5,1);
  for(let y=40;y>=36;y--) ring(y,3,0);
  edge(38,4.5);
  ring(37,4.5,1);
  ring(36,4,0);

  // The lower envelope of each lathe section forms the curved ribs.
  for(let i=0;i<=64;i++) {
    const t=i/64, r=3+9*Math.sin(t*Math.PI/2);
    oval(36-13*t,r,r/2,(u,v)=>{
      const phase=Math.asin(u)*14;
      const rib=Math.sin(phase)*.9-Math.cos(phase)*.6;
      const light=shine(u)+rib+t*2.2-1.1;
      return metal[Math.max(0,Math.min(6,Math.round(light)))];
    });
  }
  edge(26.5,12);
  ring(26,12,1);
  oval(25.8,12,6,u=>P.verdigris[Math.min(5,shine(u))]);
  edge(23.5,13.2);
  ring(23,13.5,1);
  ring(22,13.5,1);
  oval(21,13.5,6.75,(u,v)=>metal[Math.min(7,Math.round(5.9-1.5*u-v*.4))]);
  oval(21,11.5,5.5,(u,v)=>metal[Math.round(1.6+u-v)]);
  oval(22,11,4,(u,v)=>u*u+v*v>.78 ? '#342129' : '#50302a');
  oval(21.6,6,1.9,()=>'#291d24');
  for(const [x,y] of [[11,23],[13,24],[22,23],[24,24],[26,22],[19,24]]) img.set(x,y,'#976244');

  // Each blade bends from a fixed crown. A fold separates the two faces.
  function leaf(x0,y0,cx,cy,tx,ty,width,light,delay=0) {
    const wind=[0,1,0,-1][(frame+delay)%4];
    for(let i=0;i<=48;i++) {
      const t=i/48, s=1-t;
      const x=s*s*x0+2*s*t*cx+t*t*(tx+wind);
      const y=s*s*y0+2*s*t*cy+t*t*ty;
      const dx=s*(cx-x0)+t*(tx+wind-cx), dy=s*(cy-y0)+t*(ty-cy);
      const len=Math.hypot(dx,dy)||1;
      const r=.35+width*Math.sin(Math.PI*t)**.8;
      for(let d=-r;d<=r;d+=.25) {
        const fold=d*(ty>cy && tx<x0 ? -1 : 1);
        const shade=Math.abs(d)>r-.44 ? 0 : light+(fold<0?2:0)+(t>.34?1:0)+(fold<0 && t>.56 && t<.84?1:0);
        img.set(Math.round(x-d*dy/len),Math.round(y+d*dx/len),green[shade]);
      }
    }
  }
  leaf(17,21,16,7,9,5,2.6,1);
  leaf(18,21,21,5,28,5,2.7,1,1);
  leaf(18,21,15,8,19,2,2.4,2);
  leaf(16,21,10,9,2,13,2.8,2,1);
  leaf(19,21,27,8,33,12,3,1);
  leaf(17,22,15,12,8,10,2.5,2);
  leaf(18,21,20,12,24,9,2.4,2,1);
  leaf(16,22,9,14,3,19,2.3,1);
  leaf(20,22,27,13,32,19,2.3,1,1);
  leaf(17,22,14,17,10,22,1.8,2,1);
  leaf(19,22,23,16,27,22,1.8,1);
  leaf(18,22,16,16,17,13,1.9,2);
  return img;
}
export const urn = { w:36,h:50,pivot:[18,46],clips:{idle:{frames:4,ms:380,loop:true,draw}} };
