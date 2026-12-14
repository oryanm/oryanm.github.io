import { Img, hash, noise } from './draw.mjs';

// G3 fire apron: scorched soil and ash round the bonfire's stone ring, thinning through dry turf into the lawn, with no
// stones of its own. `apron` paints it in ground pixels about the fire's centre at (79, 40). ground.mjs lays that
// centre on the fire's and lets the lawn show wherever the apron is transparent.

const ramp=s=>s.split(' ').map(c=>'#'+c);
const earth=ramp('342d30 463638 59433a 70503c 855f42 976f49 aa8053 bd9260 caa16d');
const ash=ramp('332e33 413a3d 514749 625657 776964 908070 ab9880');
const tone=(p,n)=>p[Math.max(0,Math.min(p.length-1,Math.round(n)))];
const margin=[
  ramp('906842 9f7548 ab8050 b78d59 c79c64'),
  ramp('90743f a18047 ac8b4f b79456 c29f63'),
  ramp('897d40 988647 a5904d b19c56 bdab66'),
  ramp('7d8041 8d8b46 9c964c a9a253 b8b05f'),
  ramp('778342 858d47 94984c a1a254 afae61')
];
const grit=(x,y)=>noise(x/4,y/2,57)-.5;

// Ground-space offsets relative to the existing fire pivot.
export function apron(){
  const img=new Img(159,81);
  const put=(x,y,c)=>img.set(x+79,y+40,c);
  for(let y=-39;y<=39;y++)for(let x=-78;x<=78;x++){
    const r=Math.hypot(x,y*2);
    const dust=grit(x,y), wash=noise(x/13,y/6,23)-.5;
    const bank=noise(x/24,y/12,8)-.5;
    const tuft=noise((x+y*.45)/2.6,y/2.1,92)-.5;
    const edge=r+bank*10+wash*7+dust*4+tuft*5;
    if(r>77 || (r>53 && edge>70+tuft*7))continue;
    const fire=r+wash*7+dust*5+bank*5;
    const bed=2.2*wash+1.6*dust+bank;
    let c=tone(earth,3.7+(r-36)*.115+bed);
    if(fire<39)c=tone(earth,1.4+(fire-24)*.105+bed);
    if(fire<28 || (fire<42 && noise(x/9,y/4,4)>.55)){
      c=tone(ash,2.4+bed*1.7+(fire-14)*.058);
    }
    if(r>42 && edge>45){
      const band=Math.min(4,Math.floor((edge-45)/5));
      const light=1.55+wash*1.7+bank+dust*1.5+tuft*1.3;
      c=tone(margin[band],light);
      if(r>53 && edge>58 && tuft<-.18+(edge-64)*.03)continue;
    }
    put(x,y,c);
  }
  for(let k=0;k<185;k++){
    const a=hash(k,1)*Math.PI*2,r=8+hash(k,2)*51;
    const x=Math.round(Math.cos(a)*r),y=Math.round(Math.sin(a)*r*.5);
    const p=r<38?ash:earth,n=r<38?2:5;
    const dark=hash(k,3)<.47;
    const len=1+Math.floor(hash(k,5)*3);
    for(let j=0;j<len;j++)put(x+j,y,p[dark?n-2:n+1]);
    if(k%4===0)put(x,y-1,p[n+2]);
  }
  return img;
}
