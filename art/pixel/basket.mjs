import { Img, softShadow } from './draw.mjs';

const cane = ['#311f29','#4c2c2a','#67382b','#82472e','#9f5b34','#b9723c','#d4904c','#e9ac61','#ffd587'];
const paper = ['#513031','#835142','#aa7550','#d59e62','#edc082','#ffdfa0','#fff0bf'];
const lac = ['#542330','#8f3031','#c94b32','#f77643'];

function draw() {
  const img = new Img(34, 36);
  softShadow(img,19,31,13,4);
  softShadow(img,17,30,11,3,1.3);
  const put = (x,y,c,p=cane) => img.set(x,y,p[Math.max(0,Math.min(p.length-1,c))]);
  // Deep, oval mouth
  const curve = (x,r,h) => Math.round(h*Math.sqrt(1-(x/r)**2));
  for(let x=-13;x<=13;x++){
    const h=curve(x,13,6);
    for(let y=-h;y<=h;y++){
      const d=y+h;
      put(17+x,15+y,d===0?0:d===1?6-(x>5):d===2?3:d===3?1:0);
    }
  }
  // Rolled charts lean out from a common bed.
  function scroll(x,y,slope,tie) {
    for(let j=0;j<=19-y;j++){
      const u=x+Math.round(j*slope);
      for(let i=-3;i<=3;i++){
        const k=j-Math.round(Math.sqrt(9-i*i)*0.5);
        if(k===tie || k===tie+1) put(u+i,y+j,[0,2,3,2,2,1,0][i+3]-(k>tie),lac);
        else put(u+i,y+j,[0,5,6,5,4,2,0][i+3]-(j+y>15?2:k===tie+2?1:0),paper);
      }
    }
    ['.00000.','0655540','0510020','0635300','1455520'].forEach((row,j)=>{
      for(let i=0;i<7;i++) if(row[i]!=='.') put(x+i-3,y+j-2,+row[i],paper);
    });
  }
  scroll(17,5,0,6);
  scroll(9,9,0.25,5);
  scroll(25,10,-0.28,4);
  // Successive courses taper to the foot. Compress the stakes at the turns.
  for(let x=-12;x<=12;x++){
    const top=15+curve(x,13,6);
    const bottom=Math.abs(x)<=10?27+curve(x,10,5):27-3*(Math.abs(x)-10);
    for(let y=top;y<=bottom;y++){
      const j=y-top;
      const a=Math.asin(x/12);
      const light=Math.round(2*Math.cos(a+0.6)-1);
      const strand=Math.round(a*10);
      const over=(strand+24+2*Math.floor(j/2))%4;
      let c=(j%2?[2,2,1,2]:[6,6,3,4])[over]+light;
      if(j===3) c=2+light;
      if(j>=4 && strand%4===0) c=(j%2?4:6)+light;
      if(Math.abs(x)===11 && y>=21) c=1;
      if(bottom-y<=2 && Math.abs(x)<=10) c=[0,5,2][bottom-y]+light;
      put(17+x,y,y===bottom||Math.abs(x)===12?0:c);
    }
  }
  for(let x=-13;x<=13;x++){
    const y=15+curve(x,13,6);
    const a=Math.asin(x/13);
    const t=(Math.round(a*11)+24)%3;
    for(let j=-1;j<=2;j++){
      const c=[[6,7,4],[7,4,6],[3,5,4],[0,0,0]][j+1][t];
      put(17+x,y+j,Math.abs(x)===13||!c?0:c+Math.round(2*Math.cos(a+.6)-1));
    }
  }
  return img;
}

export const basket = {
  w:34, h:36, pivot:[17,31],
  clips:{idle:{frames:1, ms:1000, loop:true, draw}},
};
