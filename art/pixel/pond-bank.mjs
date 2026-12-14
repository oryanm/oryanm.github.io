import { Img, hash, noise } from './draw.mjs';

// G4 pond surround: damp clay, flat stone chips and moss tufts round the pond's existing stone shoreline.
// `bank` paints it in ground pixels about the pond's centre at (106, 53). ground.mjs lays that centre on the pond's
// and lets the lawn show wherever the bank is transparent.

const colors=s=>s.split(' ').map(c=>'#'+c);
const clay=colors('302d30 403535 51403a 634d3c 775d43 896f4c 9e8559 b79c69');
const moss=colors('35432b 4c572d 626c33 80883d 9da64a c5c561');
const rock=colors('363838 515553 75796b 9a9982 c7ba94');
export function bank(){
  const img=new Img(213,107);
  const put=(x,y,c)=>img.set(106+x,53+y,c);
  for(let y=-53;y<=53;y++)for(let x=-106;x<=106;x++){
    const u=x/64+y/32,v=y/32-x/64;
    const reach=Math.hypot(u/1.6,v/1.4)/1.3;
    if(reach>=1.195)continue;
    const silt=noise(x/6,y/2.5,13)-.5, wash=noise(x/19,y/8,23)-.5;
    const grain=hash(x,y,44)-.5;
    const d=Math.hypot(x,(y-1)*2.02)-77 + 11*wash+5*silt;
    const lip=d+8*(noise((x+y)/4,y/3,36)-.5)+grain*2;
    if(lip>13 && reach>=.8)continue;
    const level=Math.floor(2.5+d*.26+wash*2+silt*3+grain*1.6);
    let c=clay[Math.max(0,Math.min(7,level))];
    if(lip>8+wash*4)c=moss[Math.max(0,Math.min(4,Math.floor(1+(lip-8)*.44+silt*3)))];
    if(d>3 && lip<8 && grain>.455)c=clay[6];
    put(x,y,c);
  }
  // Flat chips pressed into wet earth, with a darker lower edge.
  for(const [x,y,w] of [[-81,6,4],[-77,9,2],[-84,4,2],[-63,26,3],[-59,27,2],
    [-40,36,4],[-34,37,2],[-16,40,2],[23,40,4],[29,39,2],[34,38,2],
    [62,28,3],[66,26,2],[78,14,4],[84,12,2],[82,-8,3],[66,-24,3],
    [-73,-18,3],[-68,-22,2],[-30,-39,3],[35,-38,2]]){
    for(let i=-w;i<=w;i++){
      put(x+i,y+1,clay[1]);
      put(x+i,y,rock[i===w?0:i>0?1:2]);
      if(Math.abs(i)<w)put(x+i,y-1,rock[i<0?4:3]);
    }
  }
  for(const [x,y] of [[-85,-4],[-76,17],[-53,33],[-24,40],[13,43],[48,35],[72,22],[86,4],[79,-14],[-50,-33],[48,-33]]){
    for(let i=-4;i<=4;i++)put(x+i,y,moss[i>2?1:0]);
    for(const [dx,h,lean] of [[2,4,3],[-2,3,-3],[1,6,1],[0,5,-2],[-1,3,0]]){
      for(let j=0;j<h;j++){
        const a=x+dx+Math.round(lean*(j/h)**2);
        put(a+1,y-j,moss[1]);
        put(a,y-j,moss[j===h-1?5:j>1?4:2]);
      }
    }
  }
  return img;
}
