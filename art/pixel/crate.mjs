import { Img, softShadow } from './draw.mjs';

const oak = ['#261820','#381e21','#4b2524','#602d24','#773823','#914626','#ac5729','#c56c31','#d9843f','#e99b50','#f6b969','#ffda91'];
function draw(){
  const img = new Img(40,40);
  softShadow(img,21,33,17,6);
  softShadow(img,20,32,15,6,1.4);
  const put = (x,y,c)=>img.set(x,y,oak[c] ?? c);
  // Each face runs from the outside upright to the near corner.
  for(const right of [false,true]){
    const face = (u,v,c)=>put(right?37-u:2+u,10+(u>>1)+v,c);
    const s = right ? 2 : 0;
    for(let u=0;u<18;u++)for(let v=0;v<20;v++){
      const t = (u+1)%4;
      let c = [2,5,5,4][t];
      if(u===8 || u===9) c++;
      if((u===5 && v<9)||(u===13 && v>10)) c--;
      if(v===4 || u===4) c-=2;
      if(v===5 || u===14) c--;
      // Diagonal cleat with a proud arris and a deep lower edge.
      const d = v-u;
      if(d>=-1 && d<=5) c=[8,6,7,6,5,2,1][d+1];
      if(d===1 && u>8 && u<12) c=6;
      if(u<4 || u>13) c=[1,7,6,5,2,6,7,5][u<4?u:u-10];
      if(u===16 && v>7 && v<13) c--;
      if(u===2 && v>10) c++;
      if(v<=3) c=[8,7,6,3][v];
      if(v>=15) c=[8,6,6,4,0][v-15];
      if((v===2 && u>6 && u<11)||(v===17 && u>10)) c--;
      if((u===4 || u===13) && (v<4 || v>=15)) c-=2;
      if(u===17) c=right?3:7;
      if(u===14 && v>3 && v<15) c=1;
      if(d===0 && u>5 && u<10) c=7;
      if(d===2 && u===10) c=4;
      if(u===1 && v===7) c=5;
      if(u===16 && v===6) c=5;
      if(u===0 || v===19) c=0;
      face(u,v,Math.max(c===0?0:1,c-s));
    }
    for(const u of [2,15])for(const v of [1,16]){
      face(u,v+1,0);
      face(u+1,v,2-s);
      face(u,v,right?'#876652':'#ce9c64');
    }
  }
  // Lid. Two pixels along a tread give one pixel of rise.
  for(let x=2;x<=37;x++){
    const a = Math.floor(Math.abs(x-18.5)/2);
    for(let y=1+a;y<=18-a;y++){
      const i = y-1+Math.floor((x-18)/2);
      const j = y-1-Math.floor((x-18)/2);
      let c = [4,8,7,7,7][(i+1)%5];
      if(i===6 || i===11) c--;
      if((i===7 && j<10)||(i===12 && j>8)||(i===2 && j>6 && j<10)) c--;
      if(j===4 || j===13) c-=1;
      if(j<4 || j>13) c=[7,8,8,5,4,8,8,9][j<4?Math.max(0,j):Math.min(7,j-10)];
      if(i>=16) c=6;
      if(j===16) c=8;
      if(j===17) c=i>5 && i<10 ? 8 : 9;
      if(i===17 && j<17) c=5;
      if((j===2 || j===14) && (i===2 || i===14) && x%2===1) c=2;
      if((j===2 || j===14) && (i===2 || i===14) && x%2===0) c=9;
      if(j===15 && i>6 && i<11) c=7;
      if(j===1 && i>5 && i<9) c=9;
      if(y===1+a) c=0;
      put(x,y,c>=8 ? c+1 : c);
    }
  }
  return img;
}
export const crate = { w:40,h:40,pivot:[20,35],clips:{idle:{frames:1,ms:1000,loop:true,draw}} };
