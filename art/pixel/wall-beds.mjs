import {P, hash, noise} from './draw.mjs';

// G6 wall beds: a planting strip and kerb stones along each back wall, thinning into dry turf and loose stones where
// the wall lies broken. `beds(sides, length, dry)` returns a painter of tile (u, v) that gives a colour, or nothing
// where the lawn shows. ground.mjs builds it from the walls' standing heights and the meadow's dryness.

const bands=[
  '403535 51403a 634d3c 775d43 896f4c 9e8559',
  '4f4b36 5d563c 6b6243 786f4e 867b56',
  '49452a 5d563c 6c6734 7d8141 8b8e47',
  '48572e 5a6d36 6b7e3e 798b44 84954a',
  '4c6736 5e783c 6c8541 778f45 839c4e'
].map(row=>row.split(' ').map(s=>'#'+s));
const leaf='283c1d 39512f 4c6736 6c8541 839c4e 97aa57 aebe65'.split(' ').map(s=>'#'+s);
const clamp=x=>Math.min(1,Math.max(0,x));

// Local coordinates are in art pixels from the back corner.
const straw=[
  bands[0],
  '51403a 634d3c 775d43 896f4c 9e8559',
  '634d3c 775d43 886c3c 9f8048 ae9050',
  '705b34 886c3c 9f8048 ae9050 bc9d58',
  '886c3c 9f8048 ae9050 bc9d58 c9aa64'
].map((row,i)=>i?row.split(' ').map(s=>'#'+s):row);
const sage='283c1d 49452a 516231 6c6734 8b8e47 a6a556 cdc571'.split(' ').map(s=>'#'+s);

export function beds(sides,length,dry){
  // Interpolate the same four meadow corners underneath each clump.
  function aridity(u,v){
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    return ((1-a)*((1-b)*dry(i,j)+b*dry(i,j+1))+a*((1-b)*dry(i+1,j)+b*dry(i+1,j+1)))/2;
  }
  const marks=new Map(), key=(x,y)=>y*8192+x;
  function stamp(x,y,rows,palette,flip=false){
    rows.forEach((row,j)=>[...row].forEach((c,i)=>{
      if(c!=='.')marks.set(key(x+(flip?-1:1)*(i-(row.length>>1)),y+j-rows.length+1),palette[c]);
    }));
  }
  const blocks=[
    ['..4444...','.5555443.','455444332','344333222','.3222211.'],
    ['..554..','.544432.','4433322.','.32221..'],
    ['.544.','44332','.221.'],
    ['.44','332'],
    ['43']
  ];
  const plants=[
    ['...4......','...53..4..','.4.53153..','.542333..5','..43212543','642322332.','.3321122..','..11001...'],
    ['.....5..','..4.53..','5.323.54','3421233.','.32112..','..101...'],
    ['.4..5','5233.','.211.']
  ];
  const objects=[];
  for(const dir of [-1,1]){
    const side=dir===1?sides.u:sides.v;
    function place(t,d,rows,pal,flip){
      objects.push([Math.round((t-d)*32)*dir,Math.round((t+d)*16),rows,pal,flip]);
    }
    for(let i=0;i<length*8;i++){
      const r=k=>hash(i,dir,k);
      const t=(i+.5+r(31)*.45)/8, h=side.at(t);
      if(t<.15||t>length)continue;
      if(i%2===0&&r(7)<h*.95)
        place(t,.09,blocks[r(4)<.45?0:1],P.stone,dir<0);
      if(t<.55)continue;
      if(r(11)<.64*h){
        const d=.33+r(13)*.22;
        const foliage=r(39)<(dir>0?aridity(t,d):aridity(d,t))*.83?sage:leaf;
        place(t,d,plants[r(8)<.35?0:1],foliage,r(9)<.5);
        place(t+.095,d+.04,plants[2],foliage,r(22)<.5);
      }
      // Fallen pieces cluster beside masonry and become chips out on the lawn.
      const near=Math.max(h,side.at(t-.6),side.at(t+.6));
      const density=h===0?(near ? .23 : .055):.32+.22*(1-h);
      if(r(18)<density*clamp((length-t)*2)){
        const d=.37+r(23)*(.23+.47*(1-h));
        const n=h<.5?Math.min(3,Math.floor(r(24)*2.5+2*(d-.37))):2+Math.floor(r(25)*3);
        place(t,d,blocks[n],P.stone,r(28)<.5);
        if(n<2){
          place(t+.14,d+.06,blocks[2],P.stone,false);
          place(t-.08,d+.15,blocks[3],P.stone,true);
        }
      }
    }
  }
  objects.sort((a,b)=>a[1]-b[1]).forEach(o=>stamp(...o));
  return (u,v)=>{
    const t=Math.max(u,v), d=Math.min(u,v);
    if(d>1.2||d<0)return;
    const x=Math.round((u-v)*32), y=Math.round((u+v)*16);
    const mark=marks.get(key(x,y));
    if(mark)return mark;
    const side=u>=v?sides.u:sides.v;
    const strength=(side.at(t-.16)+2*side.at(t)+side.at(t+.16))/4;
    const lump=noise(x/8,y/5,76)-.5, grit=noise(x/3,y/2,82)-.5;
    const field=d+.21*lump+.12*grit+.052*(hash(x,y,19)-.5)+.55*(1-strength);
    if(field>.78||field+.32*(1-strength)+.12*lump>.92)return;
    const arid=aridity(u,v);
    const rim=field+.20*(1-strength);
    // Open the last few pixels to the underlying turf, including its cast shade.
    if(rim>.46 && hash(x>>1,y,83)<clamp((rim-.46)/.29+.35*grit))return;
    const index=Math.min(4,Math.max(0,Math.floor((rim-.23)/.11)));
    const warmth=arid+.38*lump+.21*grit;
    const band=warmth>.57?straw[index]:warmth>.25?bands[Math.min(index,2)]:bands[index];
    const light=.44+.21*d+.46*(noise(x/15,y/7,46)-.5)+.54*grit+.2*(hash(x,y,6)-.5);
    return band[Math.round(clamp(light)*(band.length-1))];
  };
}
