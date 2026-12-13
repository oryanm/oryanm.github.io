import { Img, softShadow } from './draw.mjs';

const metal = ['#422531','#633638','#854239','#9a5449','#b56953','#ce8467','#e7a17a','#ffce94'];
const green = ['#1a3433','#30564a','#427454','#659052','#7c995b','#99af72','#baca8a'];

function draw(frame) {
  const img = new Img(36,50);
  softShadow(img,22,45.5,14,3.4);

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
  // Square limestone plinth, with an inset step.
  function step(y,r,h) {
    for(let x=-r;x<r;x++) {
      const d=Math.floor(Math.abs(x+.5)/2);
      const front=y-d, back=y-r+d;
      for(let j=back;j<=front+h;j++) {
        const color=j===front+h?'#604335':j<front?'#e3c998':j===front?
          (x<0?'#ffe0ae':'#b99678'):(x<0?'#c5a578':'#997448');
        img.set(18+x,j,color);
      }
    }
  }
  step(45,10,3);
  step(44,9,1);
  edge(39,6.8);
  ring(38.5,6.8,1);
  ring(38,5,0);
  for(let y=38;y>=34;y--) ring(y,3.5,0);
  edge(34.6,5.4);
  ring(33.3,5.4,1);

  // Rounded ceramic bowl.
  const radii=[12,12,12,12,12,12,12,12,12,12,11,11,9,6];
  radii.forEach((r,i)=>{
    for(let x=-r;x<r;x++) {
      const u=(x+.5)/r;
      const light=shine(u)+(i<10?1:0)-(i>11?1:0)-(Math.abs(u)>.9?1:0);
      img.set(18+x,21+i,metal[Math.max(0,Math.min(6,light))]);
    }
  });
  for(let x=-5;x<5;x++) {
    const y=Math.abs(x+.5)<2?36:35;
    img.set(18+x,y,metal[x<0?3:1]);
    img.set(18+x,y-1,metal[x<0?4:2]);
  }
  // Reflected light follows the underside into the collar.
  for(let x=-9;x<9;x++) {
    const u=(x+.5)/9;
    const y=33-Math.floor(2.6*u*u);
    img.set(18+x,y,metal[u<-.25?3:1]);
  }
  oval(23.5,12,6,u=>metal[Math.min(6,shine(u)+2)]);
  oval(22,12,6,u=>metal[shine(u)]);
  edge(22.2,13);
  ring(21.3,13,0);
  for(let x=-6;x<6;x++) {
    const y=Math.abs(x+.5)<3?29:28;
    img.set(18+x,28,metal[x<0?3:2]);
    img.set(18+x,y,metal[0]);
  }
  oval(19.5,13,6.5,(u,v)=>metal[Math.min(7,Math.round(6.5-u-v*.4-1.7*u*u))]);
  oval(19.5,11,5.5,(u,v)=>metal[Math.round(1.5+u-v)]);
  oval(21,10,3.5,(u,v)=>u*u+v*v>.78 ? '#392329' : '#50302a');
  oval(21,5,2,()=>'#2c2026');
  for(const [x,y] of [[10,21],[13,22],[22,22],[24,21],[26,20],[19,23]]) img.set(x,y,'#976244');

  // Each blade bends from a fixed crown. A fold separates the two faces.
  function leaf(cx,cy,tx,ty,width,light,delay=0) {
    const wind=[0,1,0,-1][(frame+delay)%4];
    for(let i=0;i<=48;i++) {
      const t=i/48, s=1-t;
      const x=s*s*18+2*s*t*cx+t*t*(tx+wind);
      const y=s*s*20+2*s*t*cy+t*t*ty;
      const dx=s*(cx-18)+t*(tx+wind-cx), dy=s*(cy-20)+t*(ty-cy);
      const len=Math.hypot(dx,dy)||1;
      const r=.35+width*Math.sin(Math.PI*t**1.6)**.85;
      for(let d=-r;d<=r;d+=.25) {
        const fold=d*(ty>cy && tx<18 ? -1 : 1);
        const shade=Math.abs(d)>r-.36 ? (t>.4?1:0) : light+(fold<0?2:0)+(t>.34?1:0)+(fold<0 && t>.56 && t<.84?1:0);
        img.set(Math.round(x-d*dy/len),Math.round(y+d*dx/len),green[shade]);
      }
    }
  }
  leaf(18,5,15,3,1.7,2);
  leaf(20,6,26,6,2.1,1,1);
  leaf(12,5,7,10,1.8,1,1);
  leaf(24,9,30,13,1.9,1);
  leaf(12,12,7,15,1.4,2);
  img.line(14,22,12,26,'#663839');
  img.line(23,22,25,24,'#573637');
  leaf(11,16,11,26,1.65,2,1);
  leaf(24,14,25,24,1.7,1);
  return img;
}
export const urn = { w:36,h:50,pivot:[18,46],clips:{idle:{frames:4,ms:380,loop:true,draw}} };
