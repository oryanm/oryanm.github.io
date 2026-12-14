import { Img, hash, noise } from './draw.mjs';

// G5 tree-house soil: worn earth and leaf litter round the tree's roots, fading through dry turf into the lawn.
// `soil` paints it in ground pixels about the tree's pivot at (96, 50). ground.mjs lays that centre on the tree's and
// lets the lawn show wherever the soil is transparent.

const ramp=s=>s.split(' ').map(c=>'#'+c);
const dirt=ramp('302d30 403535 51403a 634d3c 775d43 896f4c 9e8559 b79c69');
const litter=[
  ramp('503e2d 785336 996e3e b58b4d'),
  ramp('49452a 6c6734 888040 aaa053'),
  ramp('45392b 684631 885339 a46e47')
];

// The fire apron's five bands, matched to the dry turf under the tree.
const margin=[
  dirt.slice(2,7),
  ramp('51403a 634d3c 775d43 896f4c 9e8559'),
  ramp('634d3c 775d43 976f49 aa8053 bd9260'),
  ramp('775d43 886c3c 9f8048 ae9050 bc9d58'),
  ramp('9f8048 ae9050 bc9d58 c9aa64 d9bb74')
];
// Seat the root tips in pockets of leaf mould. Leave a scuffed landing below the ladder.
export function soil(){
  const img=new Img(193,101);
  const put=(x,y,c)=>img.set(x+96,y+50,c);
  const oval=(x,y,w,h)=>(Math.hypot(x/w,y/h)-1)*h;
  for(let y=-49;y<=49;y++)for(let x=-95;x<=95;x++){
    const broad=noise(x/16,y/9,114)-.5;
    const clod=noise(x/4,y/2,72)-.5;
    const fleck=hash(x,y,67)-.5;
    const step=oval(x-23-y*.38,y-19,16,19);
    const bed=Math.min(oval(x,y+3,70,28),oval(x+46,y-4,31,14),
      oval(x-54,y+3,24,12),oval(x+14,y-15,30,14));
    const wear=Math.max(0,Math.min(1,(-step+1)/6, -bed/9));
    const shade=Math.max(0,1-Math.hypot(x/54,y/21));
    const light=4.5+wear*1.2-shade*2.8+broad*1.9+clod*2.3+fleck*1.2;
    const tuft=noise((x+y*.45)/2.6,y/2.1,92)-.5;
    const wash=noise(x/13,y/6,23)-.5;
    const dust=noise(x/4,y/2,57)-.5;
    const edge=57+bed*2+broad*10+wash*7+dust*4+tuft*5;
    if(edge>70+tuft*7)continue;
    let c=dirt[Math.max(1,Math.min(7,Math.floor(light)))];
    if(edge>45){
      const band=Math.min(4,Math.floor((edge-45)/5));
      const value=2.25+wash*1.7+broad+dust*1.5+tuft*1.3;
      c=margin[band][Math.max(0,Math.min(4,Math.round(value)))];
      if(edge>58 && tuft<-.18+(edge-64)*.03)continue;
    }
    put(x,y,c);
  }
  // Foreshortened scuffs in the packed surface.
  for(const [x,y,n] of [[18,7,6],[23,11,4],[14,14,6],[25,19,7],[-39,16,5],[-49,1,7],[-13,23,4]]){
    for(let i=0;i<n;i++){
      put(x+i,y-(i>>2),dirt[i===0?4:5]);
      if(i>0&&i<n-1)put(x+i,y+1-(i>>2),dirt[6]);
    }
  }
  // A few windrows collect in the lee of each root.
  const folds=[['  3 ',' 321','210 ','00  '],[' 33  ','32210',' 100 '],['3  ','231',' 20','  0']];
  for(const [cx,cy,n] of [[-66,7,4],[-55,-12,3],[-49,14,5],[-26,23,4],[-8,21,2],
    [8,28,2],[49,15,4],[68,4,3],[58,-12,4],[-16,-24,3],[33,-22,3],[-36,3,2],[11,9,2]]){
    for(let j=0;j<n;j++){
      const x=cx+Math.round(17*(hash(cx,j,9)-.5)), y=cy+Math.round(9*(hash(cy,j,12)-.5));
      const leaf=folds[Math.floor(hash(x,y,4)*3)],pal=litter[Math.floor(hash(x,y,7)*3)];
      const flip=hash(x,y,16)<.5?1:-1;
      leaf.forEach((row,b)=>[...row].forEach((v,a)=>{
        if(v!==' ')put(x+flip*(a-2),y+b-1,pal[+v]);
      }));
    }
  }
  return img;
}
