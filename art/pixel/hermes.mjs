import { Img, P, clamp, selout, softShadow } from './draw.mjs';

const w = 88,
  h = 108;
const bronze = ['#1c1821', '#382124', '#60322a', '#85472b', '#ac622f', '#cc833d', '#e7a953', '#f6cc77', '#ffebaa', '#fff7d9'];
const patina = ['#121923', '#1d3034', '#29504c', '#417769', '#6ca38b', '#b5ccb0'];
const ivory = ['#282631', '#49404a', '#645961', '#877974', '#afa08b', '#d4c5a5', '#f0dfb9', '#fff4d6'];
const b = (v) => bronze[clamp(Math.round(v), 0, 9)];
const metal = [...bronze];
const paints = { ...metal, a: patina[0], c: patina[1], d: patina[2], e: patina[3], f: patina[4], g: patina[5] };
function stamp(img, x, y, rows, palette = paints, flip = 1) {
  rows.forEach((row, j) =>
    [...row].forEach((p, i) => {
      if (p !== '.') img.set(x + i * flip, y + j, palette[p]);
    }),
  );
}

// Convex hammered bronze. A narrow band of polished metal reflects the sky.
function shell(img, x, y, rx, ry, light = 0) {
  img.ellipse(x + 0.5, y + 0.5, rx, ry, (i, j) => {
    const u = (i - x) / rx,
      v = (j - y) / ry,
      d = u * u + v * v;
    const s = (u + 0.42) ** 2 + (v + 0.55) ** 2;
    return b(4.1 + light - 1.75 * u - 2.3 * v - d * 1.6 + (s < 0.06 ? 2 : s < 0.16 ? 0.8 : 0) + (u > 0.78 ? 0.9 : 0));
  });
}
// Pins are set in a dark socket with the flange standing proud.
function pin(img, x, y, r = 3) {
  img.ellipse(x + 0.5, y + 1, r + 0.8, r + 0.9, bronze[0]);
  shell(img, x, y, r + 0.25, r + 0.25);
  img.ellipse(x + 0.5, y + 0.5, r - 0.9, r - 0.9, patina[0]);
  img.set(x + 1, y + 1, patina[3]);
  img.set(x, y, b(6));
  img.set(x, y - 1, b(8));
  img.set(x + 1, y, b(3));
}

// The polished rod stays visible through a gap at each end of its sleeve.
function shaft(img, [x, y], [x1, y1], r, shadow = 0) {
  const length = Math.hypot(x1 - x, y1 - y);
  const u = (x1 - x) / length,
    v = (y1 - y) / length;
  const sign = v - u < 0 ? -1 : 1;
  for (let j = Math.min(y, y1) - 4; j <= Math.max(y, y1) + 4; j++) {
    for (let i = Math.min(x, x1) - 4; i <= Math.max(x, x1) + 4; i++) {
      const t = ((i - x) * u + (j - y) * v) / length,
        q = ((i - x) * v - (j - y) * u) * sign;
      if (t < 0 || t > 1) continue;
      const end = t < 0.25 || t > 0.84;
      const rim = t < 0.37 || t > 0.73;
      const radius = end ? 1.85 : r + (rim ? 0.25 : 0);
      if (Math.abs(q) > radius) continue;
      const k = q / radius;
      const level = 4.3 - 2.6 * k - 2.1 * k * k + (Math.abs(k + 0.38) < 0.23 ? 2 : 0);
      const color = end
        ? patina[clamp(Math.floor(1.7 - 1.9 * k), 0, 4)]
        : b(level + shadow + (rim ? (t < 0.31 || t > 0.79 ? 1.3 : -1.1) : 0));
      img.set(i, j, color);
    }
  }
}

function leg(img, x, y, toe) {
  const knee = [x, y - 16];
  shaft(img, [x, y - 30], knee, 3.2, -0.5);
  stamp(img, x - 3, y - 21, ['3654421', 'ceddcc0', '3765431']);
  shaft(img, knee, [x, y - 3], 2.6);
  pin(img, ...knee, 3);
  stamp(img, x - 2, y - 10, ['75431', 'edcc0', '32211']);
  const boot =
    toe === 1
      ? ['.367531...', '.55424531.', '2651786542', '4427644332', '3225332211', '0dc1111ca0', '.00aaaa00.']
      : ['...467542.', '.57624653.', '7986515421', '5754442322', '3443332111', '0eddc11ca0', '.00aaaa00.'];
  stamp(img, x + (toe === 1 ? -3 : -6), y - 6, boot);
}

// The toothed wheel turns inside the breastplate's recessed green bezel.
function clock(img, x, y, phase, squash) {
  for (let v = -7; v <= 7; v++)
    for (let u = -7; u <= 7; u++) {
      const s = u / squash,
        r = Math.hypot(s, v);
      if (r > 7.4) continue;
      const a = Math.atan2(v, s) - phase;
      const lit = -(s + v) / 5;
      let color = r > 6.7 ? b(2 - lit) : r > 5.7 ? patina[clamp(Math.round(3 + lit), 1, 5)] : patina[v > 3 ? 1 : 0];
      if (r < 4.55 + (Math.cos(a * 8) > 0.15 ? 1.1 : 0) && (r > 3.35 || Math.abs(Math.sin(2 * a)) * r < 0.9))
        color = b(5.6 + lit + (r < 4 ? -0.7 : 0));
      if (r <= 2.1) color = b(2 + lit);
      if (r < 1.3) color = v < 0 ? b(9) : b(7);
      img.set(x + u, y + v, color);
    }
}

function body(img, x, y, phase) {
  shell(img, x, y + 11, 7.7, 4, 0);
  stamp(img, x - 7, y + 8, [
    '011111100011111',
    '5654321aedc2212',
    '2422221cfdc1123',
    '.1345543232321.',
    '..12233221111..',
    '...352342132...',
  ]);
  shell(img, x, y, 10, 10.5);
  // The flanges wrap around the chin of the boiler.
  const width = 9;
  for (let i = -width; i <= width; i++) {
    const j = y + Math.round(9 - 4.7 * (i / width) ** 2);
    img.set(x + i, j, b(2 - i / 8));
    img.set(x + i, j - 1, b(5 - i / 5));
    img.set(x + i, j + 1, b(1 - i / 9));
  }
  for (let i = -6; i <= 6; i++) {
    const j = y - 11 + Math.round(2 * (1 - (i / 6) ** 2));
    img.rect(x + i, j - 3, 1, 4, b(3 - i / 3));
    img.set(x + i, j - 1, patina[0]);
    img.set(x + i, j, b(5 - i / 4));
    img.set(x + i, j + 1, b(1));
  }
  for (let i = 0; i < 3; i++) {
    img.line(x + 7, y - 3 + i * 3, x + 9, y - 4 + i * 3, b(1)).line(x + 7, y - 2 + i * 3, x + 9, y - 3 + i * 3, b(4));
  }
  clock(img, x, y + 1, phase, 0.97);
}

function palm(img, [x, y], pose, side) {
  if (pose === 'rest')
    stamp(img, x - 3 * side, y - 2, ['..6431.', '.376421', '1754321', '5516531', '4213121', '12.2321', '...011.'], paints, side);
  else
    stamp(
      img,
      x - 4 * side,
      y - 7,
      ['....71...', '..715161.', '..6141514', '..5141413', '714321213', '464eee432', '.55dfd432', '.34cdc321', '..132211.', '...131...'],
      paints,
      side,
    );
}

function arm(img, shoulder, elbow, wrist, pose, far) {
  shaft(img, shoulder, elbow, 2.5, far ? -0.8 : 0);
  shaft(img, elbow, wrist, 3.1, far ? -0.5 : 0.2);
  pin(img, ...elbow, 2.6);
  const [x, y] = shoulder;
  shell(img, x, y, 4.9, 5.1, far ? -0.6 : 0);
  for (let k = -4; k <= 4; k++) {
    const j = y + 2 - Math.round(2 * (k / 4) ** 2);
    img.set(x + k, j, patina[1]);
    img.set(x + k, j + 1, b(5 - k / 2));
  }
  img.set(x - 1, y - 1, b(1));
  img.set(x - 1, y - 2, b(8));
  palm(img, wrist, pose, far ? -1 : 1);
}

function wing(img, x, y, s, lift) {
  const rows = [
    '..........7',
    '.........76',
    '........763',
    '......77652',
    '.....77553.',
    '....76543.6',
    '..776534675',
    '.7654357642',
    '7654356532.',
    '6532554345.',
    '5423545642.',
    '423345432..',
    '.2234321...',
    '...221.....',
  ];
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < rows[j].length; i++) {
      const p = rows[j][i];
      if (p === '.') continue;
      const dx = Math.round(i + (lift * (j - 13)) / 11);
      const dy = Math.round(j - (lift * i) / 10);
      img.set(x + s * dx, y - 13 + dy, ivory[+p]);
    }
}

function helmet(img, x, y, look, lift, blink, refuse) {
  for (const side of [-1, 1]) wing(img, x + side * 9, y, side, lift);
  shell(img, x, y - 2, 11.5, 11.5);
  shell(img, x, y + 2, 10.7, 7.4, -0.4);
  // The sight opening is bevelled inward. Both lamps stay recessed under the brim.
  const face = x + look;
  img.ellipse(face + 0.5, y + 1.5, 8, 5.4, (i, j) => b(j < y ? 1 : 4 - (i - face) / 4));
  img.ellipse(face + 0.5, y + 1, 7.7, 4.9, (_, j) => patina[j > y + 2 ? 1 : 0]);
  for (const s of [-1, 1]) {
    const ex = face + s * 4;
    if (blink) img.line(ex - 1, y + 2, ex + 1, y + 2, P.lamp[0]);
    else {
      img.ellipse(ex + 0.5, y + 1.5, 2.5, 3.2, '#914121');
      img.ellipse(ex + 0.5, y + 1.5, 1.75, 2.65, refuse ? '#ff9a36' : '#ffcc5e');
      img.rect(ex - 1, y, 2, 3, refuse ? '#ffed95' : '#fffce4');
    }
  }
  for (let i = -11; i <= 11; i++) {
    const j = y - 3 - Math.round(3.6 * (i / 11) ** 2);
    const k = 5 - i / 5 - 1.65 * (i / 11) ** 2;
    img.set(x + i, j - 2, b(k - 2));
    img.set(x + i, j - 1, patina[clamp(Math.round(k - 2), 1, 4)]);
    img.set(x + i, j, b(k + 1.4));
    img.set(x + i, j + 1, b(k - 0.6));
    img.set(x + i, j + 2, b(1));
  }
  for (let i = -12; i <= -4; i++) {
    const d = face - Math.round(((i + 4) ** 2 * look) / 80);
    img.set(d - 1, y + i, b(8));
    img.set(d, y + i, b(6));
    img.set(d + 1, y + i, b(3));
  }
  stamp(img, face - 2, y - 7, ['..7..', '.875.', '7gfe3', '.5d2.', '..1..']);
}

// Turn the entire figure about 35 degrees away from profile. The near
// shoulder is down and to our right. The same axis runs through both hips.
function warmPose(frame) {
  const img = new Img(w,h);
  const near = [0,1,1,0][frame], far = [1,0,0,1][frame];
  const heat = [6,7,8,7][frame];
  function boot(x,y) {
    stamp(img,x-3,y-8,[
      '....123441..',
      '...234667521',
      '.32455676532',
      '456533445421',
      '56322211210.',
      '34211ccca0..',
      '11cddca0....',
      '00aaa0......',
      '.000........',
    ]);
  }
  function stride(x,y,shade){
    const knee=[x+2,y-16];
    shaft(img,[x,y-29],knee,3.25,shade);
    stamp(img,x-2,y-21,['3544321','1ddcca0','3645321']);
    shaft(img,knee,[x,y-4],2.6,shade);
    pin(img,...knee,3);
    stamp(img,x-2,y-11,['754431','edcca0','322121']);
    boot(x,y);
  }
  // The farther hand is seen over the boiler, the nearer one from the back.
  function hand(x,y,near){
    stamp(img,x-2,y-10,near?[
      '.....76..',
      '...867475',
      '...465354',
      '...354354',
      '54.343342',
      '45244324.',
      '.6734224.',
      '.455433..',
      '.23332...',
      '.1eca....',
      '..12.....'
    ]:[
      '.....75.',
      '...76745',
      '...54534',
      '...43424',
      '...23224',
      '.433223.',
      '.242323.',
      '.25332..',
      '..231...',
      '..153...',
      '..12....'
    ]);
    img.set(x+4,y-8,b(heat));
  }
  function reach(shoulder,elbow,wrist,isNear) {
    shaft(img,shoulder,elbow,2.8,isNear?0:-.8);
    shaft(img,elbow,wrist,3,isNear?.2:-.6);
    pin(img,...elbow,2.8);
    const [x,y]=shoulder;
    shell(img,x,y,5.2,5.1,isNear?0:-.6);
    stamp(img,x-4,y,['........6','65.....35','133444421','.1eccca1.','..13221..']);
    hand(...wrist,isNear);
  }
  stride(36,83,-.65);
  stride(43,87,0);
  reach([35,40],[44,46],[56,42-far],false);
  // Hinged waist and overlapping armoured plates, curved around the back.
  shell(img,40,57,8,4,-.3);
  stamp(img,33,56,[
    '12accdca11.221',
    '13565432101231',
    '.12443211a321.',
    '..1112110121..',
  ]);
  shell(img,40,46,9.6,10.6,0);
  for(let i=-9;i<=9;i++){
    const y=52+Math.round(3-3.8*(i/9)**2);
    img.set(40+i,y-1,b(5-i/4));img.set(40+i,y,b(2-i/6));img.set(40+i,y+1,b(1));
  }
  stamp(img,31,41,[
    '..67655432.',
    '.5632233321',
    '36411aaa111',
    '461ddeeec01',
    '46111111111',
    '351eddddc01',
    '35111111111',
    '251eddccca1',
    '.4311111111',
    '.2455443211',
    '..12222211.',
  ]);
  stamp(img,34,35,['011232322110','354321121234','2cdeeeddcca1','245654433221','123432222111']);
  reach([46,45],[54,51+near],[65,47+near],true);

  // Rear three-quarter helmet. The far wing is largely hidden by the
  // crown, both feathers sweep back from their roots, away from the fire.
  const x=41,y=28;
  wing(img,x-4,y-5,-1,far);
  shell(img,x,y-2,11.5,11.5);
  shell(img,x,y+2,10.7,7.4,-.4);
  for(let i=-11;i<=11;i++){
    const j=y+1-Math.round(4.8*(i/11)**2);
    const k=4.9-i/5-1.65*(i/11)**2;
    img.set(x+i,j-2,b(k-2)); img.set(x+i,j-1,patina[clamp(Math.round(k-2),1,4)]);
    img.set(x+i,j,b(k+1.4));img.set(x+i,j+1,b(k-.6));img.set(x+i,j+2,b(1));
  }
  for(let i=-13;i<=1;i++){
    const u=(i+13)/14, d=x-Math.round(7*Math.sqrt(1-(1-u)**2));
    img.set(d-1,y+i,b(7-u*2));img.set(d,y+i,b(6-u*2));img.set(d+1,y+i,b(3-u));
  }
  stamp(img,x+8,y-3,['..45','..16','.1a6','.1a5','1aa4','12a3','.24.']);
  stamp(img,x-8,y+3,['43221110','36554432','.222111.', '..1100..']);
  wing(img,x+7,y+2,-1,near);
  // Firelight catches only the edges facing the coals.
  for(let j=13;j<80;j++)for(let i=68;i>22;i--){
    if(!img.alpha(i,j)||img.alpha(i+1,j))continue;
    if(i>=48||i>=41&&j>=57)img.set(i,j,[255,131,40,i>51?152:105]);
  }
  selout(img,{k:.45});
  const out=new Img(w,h);
  softShadow(out,38,86,15,6);
  softShadow(out,37,81,7,3,1.1);
  softShadow(out,44,85,7,3,1.1);
  return out.blit(img,0,0);
}


function hermes(mode, f, n) {
  if (mode === 'warm') return warmPose(f);
  const refuse = mode === 'refuse';
  const stage = refuse ? [0, 1, 2, 2, 1, 0][f] : 0;
  const lift = refuse ? [0, 1, 2, 2, 1, 0][f] : [0, 1, 1, 0][f];
  const x = 44,
    y = 47;
  const layer = new Img(w, h);
  leg(layer, 40, 87, -1);
  leg(layer, 47, 87, 1);
  body(layer, x, y, (Math.PI * 0.5 * f) / n);
  for (const side of [-1, 1]) {
    const shoulder = [x + side * 10, y - 3];
    const elbow = [x + side * 11, y + (stage === 2 ? 4 : 6)];
    const wrist = [x + side * [11, 16, 15][stage], y + [15, 6, -2][stage]];
    arm(layer, shoulder, elbow, wrist, stage ? 'stop' : 'rest', side === -1);
  }
  const look = refuse ? [0, -1, 2, -3, 0, 0][f] : f === 2 ? 3 : 0;
  helmet(layer, x, y - 19, look, lift, !refuse && f === 3, stage === 2);
  selout(layer, { k: 0.45 });
  const output = new Img(w, h);
  softShadow(output, 47, 88, 16, 5);
  for (const side of [-1, 1]) softShadow(output, 44 + side * 4, 88, 7, 3, 1.1);
  return output.blit(layer, 0, 0);
}

export const automaton = {
  w,
  h,
  pivot: [44, 88],
  clips: Object.fromEntries(
    [
      ['idle', 4, 280],
      ['refuse', 6, 110],
      ['warm', 4, 260],
    ].map(([name, frames, ms]) => [name, { frames, ms, loop: name !== 'refuse', draw: (i) => hermes(name, i, frames) }]),
  ),
};
