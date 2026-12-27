/* The Crystal: a regular tetrahedron with a cardinal virtue at each corner and Love in the middle.
   Where a virtue sits is worked out from its links, in layout(). The page inlines this file as a classic script. */
const Crystal = (() => {
const CORNERS = ["wis","cou","tem","jus"];
const S3 = 1/Math.sqrt(3);
/* Wisdom and Courage share the top edge, Temperance and Justice the bottom one, so no corner ranks above the rest. */
const CORNER = { wis:[-S3,S3,-S3], cou:[S3,S3,S3], tem:[-S3,-S3,S3], jus:[S3,-S3,-S3] };
const TAU = Math.PI*2;
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul = (a,s) => [a[0]*s,a[1]*s,a[2]*s];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len = a => Math.hypot(a[0],a[1],a[2]);
const unit = a => mul(a,1/(len(a)||1));
const lerp = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

/* Rotations are 3x3 matrices, a list of rows. */
const upright = (yaw,pitch) => { const c=Math.cos(yaw),s=Math.sin(yaw),C=Math.cos(pitch),S=Math.sin(pitch); return [[c,0,s],[S*s,C,-S*c],[-C*s,S,C*c]]; };
const flip = m => [0,1,2].map(i=>m.map(r=>r[i]));
const times = (a,b) => { const c = flip(b); return a.map(r=>c.map(k=>dot(r,k))); };
const square = m => { const x = unit(m[0]), y = unit(add(m[1],mul(x,-dot(m[1],x)))); return [x,y,cross(x,y)]; };
function about([x,y,z],a){ const c=Math.cos(a),s=Math.sin(a),k=1-c; return [[c+x*x*k,x*y*k-z*s,x*z*k+y*s],[y*x*k+z*s,c+y*y*k,y*z*k-x*s],[z*x*k-y*s,z*y*k+x*s,c+z*z*k]]; }
/* The single turn that takes rotation a to rotation b. */
function turnBetween(a,b){
  const m = times(b,flip(a)), angle = Math.acos(clamp((m[0][0]+m[1][1]+m[2][2]-1)/2,-1,1));
  let axis = [m[2][1]-m[1][2],m[0][2]-m[2][0],m[1][0]-m[0][1]];
  if(len(axis)<1e-4) axis = [0,1,2].map(i=>m[i].map((v,j)=>v+(i===j?1:0))).sort((p,q)=>len(q)-len(p))[0];
  return { axis:unit(axis), angle };
}
/* The upright rotation closest to m. */
const righted = (m,pitch) => { const C=Math.cos(pitch),S=Math.sin(pitch); return upright(Math.atan2(m[0][2]+S*m[1][0]-C*m[2][0],m[0][0]-S*m[1][2]+C*m[2][2]),pitch); };

function links(NODES, XPAIRS){
  const byId = Object.fromEntries(NODES.map(n=>[n.id,n])), key = (a,b)=>[a,b].sort().join("|"), all = new Map();
  NODES.forEach(n=>(n.seeAlso||[]).forEach(m=>byId[m] && !all.has(key(n.id,m)) && all.set(key(n.id,m),{a:n.id,b:m,contested:false})));
  XPAIRS.forEach(([a,b])=>{ const e = all.get(key(a,b)); if(e) e.contested = true; else all.set(key(a,b),{a,b,contested:true}); });
  const near = Object.fromEntries(NODES.map(n=>[n.id,new Set()]));
  all.forEach(e=>{ near[e.a].add(e.b); near[e.b].add(e.a); });
  return { byId, edges:[...all.values()], near };
}

function layout(NODES, byId, near){
  const pos = {}, kind = {};
  const put = (id,p,k) => { pos[id]=p; kind[id]=k; };
  CORNERS.forEach(f=>put("hub-"+f,CORNER[f],"corner"));
  put("caritas",[0,0,0],"centre");
  put("spes",[0,.43,0],"inside");
  put("fides",[0,-.43,0],"inside");

  /* Love's eight stand on the corners of a cube, each on the free corner nearest to what it is linked to. */
  const cube = [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>mul([x,y,z],.185))));
  const pull = n => [...near[n.id]].reduce((s,m)=>add(s,CORNER[byId[m].family]||[0,0,0]),[0,0,0]);
  NODES.filter(n=>n.family==="lov"&&!n.hub).map(n=>[n,pull(n)]).sort((a,b)=>len(b[1])-len(a[1])).forEach(([n,p])=>{
    cube.sort((a,b)=>dot(b,p)-dot(a,p)); put(n.id,cube.shift(),"inside");
  });

  const groups = {};
  NODES.filter(n=>!pos[n.id]).forEach(n=>{
    const out = [...near[n.id]].filter(m=>byId[m].family!==n.family);
    const to = new Set(out.map(m=>CORNERS.includes(byId[m].family)?byId[m].family:m==="fides"||m==="spes"?m:"caritas"));
    if(to.size>1){
      const sum = out.reduce((s,m)=>add(s,CORNER[byId[m].family]||pos[m]||[0,0,0]),mul(CORNER[n.family],1.7));
      put(n.id,mul(sum,1/(1.7+out.length)),"between");
    } else (groups[n.family+">"+([...to][0]||"")] ??= []).push(n);
  });
  for(const k in groups){
    const [f,to] = k.split(">"), g = groups[k], o = CORNER[f];
    if(!to){ /* no link outside the family: a ring around the corner */
      const ax = unit(o), u = unit(cross(ax,[0,1,0])), v = cross(ax,u);
      g.forEach((n,i)=>{ const a = TAU*(i+.5)/g.length; put(n.id,add(mul(o,1.02),add(mul(u,.27*Math.cos(a)),mul(v,.27*Math.sin(a)))),"ring"); });
    } else { /* one outside link: on the line toward it */
      const end = CORNER[to]||pos[to], [t0,t1] = CORNER[to]?[.17,.445]:[.36,.6];
      g.sort((a,b)=>near[a.id].size-near[b.id].size).forEach((n,i)=>put(n.id,lerp(o,end,g.length>1?t0+(t1-t0)*i/(g.length-1):(t0+t1)/2),CORNER[to]?"edge":"inside"));
    }
  }
  /* Only the virtues between several families may move, and only enough to clear a neighbour. */
  const free = NODES.filter(n=>kind[n.id]==="between").map(n=>[n.id,pos[n.id]]);
  for(let i=0;i<200;i++) free.forEach(([id,home])=>{
    let p = pos[id];
    for(const m in pos) if(m!==id){ const d = add(p,mul(pos[m],-1)), l = len(d)||.01; if(l<.17) p = add(p,mul(d,(.17-l)/l*.3)); }
    pos[id] = lerp(p,home,.05);
  });
  return { pos, kind };
}

const VERT = `#version 300 es
in vec2 q; void main(){ gl_Position=vec4(q,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform mat3 R; uniform vec2 C; uniform float K, CAM, DARK, DIM; uniform int AA;
uniform vec4 P[14]; uniform vec3 RIM[24], V[4], T[4], LOVE, GROUND;
out vec4 o;
vec3 env(vec3 d){
  d = R*d;
  float up = smoothstep(-.9,.9,d.y);
  float box = smoothstep(.72,.9,dot(d,normalize(vec3(-.55,.62,.56)))), strip = smoothstep(.93,.985,dot(d,normalize(vec3(.82,.1,.42))));
  float floorShade = 1.-smoothstep(-.75,.1,d.y);
  vec3 day = mix(vec3(.93,.90,.84),vec3(1.,.99,.965),up) - .10*floorShade + .14*box + .1*strip;
  vec3 night = mix(vec3(.055,.045,.04),vec3(.19,.165,.14),up) + vec3(1.,.92,.8)*(.5*box+.3*strip);
  return mix(day,night,DARK);
}
vec3 stain(vec3 p){ vec3 c=vec3(0.); float s=0.; for(int i=0;i<4;i++){ float w=max(0.,.25+.75*dot(p,V[i])); w=w*w*w+.0004; c+=w*T[i]; s+=w; } c/=s; vec3 v=clamp(mix(vec3(dot(c,vec3(.333))),c,1.3),0.,1.); return mix(v/max(v.r,max(v.g,v.b))*.97,c,DARK); }
float glow(vec3 a, vec3 d, float t){ float u=clamp(-dot(a,d),0.,t); vec3 c=a+d*u; return exp(-dot(c,c)*9.); }
int inside(vec3 p, vec3 d, out float t){ t=1e9; int k=0; for(int i=0;i<14;i++){ float n=dot(P[i].xyz,d); if(n>1e-5){ float s=(P[i].w-dot(P[i].xyz,p))/n; if(s<t){t=s;k=i;} } } return k; }
vec4 trace(vec2 px){
  vec3 eye=vec3(0.,0.,CAM), d=normalize(vec3((px-C)/K,0.)-eye);
  eye=eye*R; d=d*R;
  float a=-1e9,b=1e9; int k=0; 
  for(int i=0;i<14;i++){ float n=dot(P[i].xyz,d), s=(P[i].w-dot(P[i].xyz,eye))/n; if(n<0.){ if(s>a){a=s;k=i;} } else b=min(b,s); }
  if(a>b) return vec4(0.);
  vec3 p=eye+d*a, n=P[k].xyz;
  float rim=1e9; for(int i=0;i<14;i++) if(i!=k){ float c=dot(n,P[i].xyz); rim=min(rim,(P[i].w-dot(P[i].xyz,p))/sqrt(max(1e-4,1.-c*c))); }
  float cosi=-dot(d,n), F=.04+.96*pow(1.-cosi,5.);
  vec3 col=env(reflect(d,n))*F, th=vec3(1.-F);
  vec3 r=refract(d,n,1./1.46);
  for(int i=0;i<5;i++){
    float t; int j=inside(p,r,t); vec3 m=p+r*t*.5, s=mix(stain(p+r*t*.12),stain(m),.5);
    float dens=1.-exp(-t*mix(.42,1.3,DARK));
    th*=mix(vec3(1.),mix(vec3(1.),s,mix(.62,.8,DARK)),dens);
    col+=th*mix(LOVE*.1,LOVE*.55,DARK)*glow(p,r,t)*(i==0?1.:.35)+th*s*DARK*.17*dens;
    th*=mix(vec3(1.),mix(vec3(1.),LOVE,.22),(1.-DARK)*glow(p,r,t)*(i==0?1.:.3));
    p+=r*t; vec3 ni=-P[j].xyz; vec3 ex=refract(r,ni,1.46);
    if(dot(ex,ex)>0.){ float f=.04+.96*pow(1.-max(0.,dot(ex,-ni)),5.); col+=th*(1.-f)*env(ex); th*=f; }
    r=reflect(r,ni); p+=ni*1e-4;
    if(max(th.r,max(th.g,th.b))<.02) break;
  }
  col+=th*env(r)*.8;
  float line=1.-smoothstep(.0,.013,rim);
  col=mix(col,mix(vec3(1.),vec3(1.,.95,.86),DARK),line*mix(.75,.42,DARK));
  col=mix(col,GROUND,DIM);
  return vec4(col,1.);
}
/* How far inside the outline a point is, in pixels, and which way is in. */
float inOutline(vec2 p, out vec2 n){ float m=1e9; for(int i=0;i<24;i++){ float d=dot(RIM[i].xy,p)+RIM[i].z; if(d<m){ m=d; n=RIM[i].xy; } } return m; }
void main(){
  /* The outline is smoothed exactly, from its distance. The samples smooth what is seen through the glass. */
  vec2 n; float cover=clamp(inOutline(gl_FragCoord.xy,n)+.5,0.,1.);
  if(cover==0.){ o=vec4(0.); return; }
  vec4 s=vec4(0.);
  for(int i=0;i<AA;i++){
    vec2 j = AA==1 ? vec2(0.) : AA==2 ? vec2(.25)*float(2*i-1) : vec2(i<2?-.125:.125,i<2?-.375:.375)*(i%2==0?vec2(1.):vec2(-3.,1./3.));
    vec2 p=gl_FragCoord.xy+j; float d=inOutline(p,n); s+=trace(p+n*max(0.,.6-d));
  }
  o = s.a>0. ? vec4(clamp(s.rgb/s.a,0.,1.)*cover,cover) : vec4(0.);
}`;

/* The solid: four faces, six cut edges, four cut corners. */
function planes(){
  const out = CORNERS.map(f=>[...mul(CORNER[f],-1),1/3]);
  CORNERS.forEach((f,i)=>CORNERS.slice(i+1).forEach(g=>out.push([...unit(add(CORNER[f],CORNER[g])),S3-.009])));
  CORNERS.forEach(f=>out.push([...CORNER[f],.975]));
  return out;
}

/* The solid's own corners: every point where three planes meet and no other plane cuts it off. */
function vertices(){
  const P = planes(), out = [];
  P.forEach((a,i)=>P.forEach((b,j)=>P.forEach((c,k)=>{
    if(!(i<j&&j<k)) return;
    const bc = cross(b,c), det = dot(a,bc); if(Math.abs(det)<1e-6) return;
    const p = mul(add(add(mul(bc,a[3]),mul(cross(c,a),b[3])),mul(cross(a,b),c[3])),1/det);
    if(P.every(q=>dot(q,p)<q[3]+1e-6)) out.push(p);
  })));
  return out;
}
/* The outline of a set of points on the screen, as lines [inward x, inward y, offset]. */
function outline(points){
  const pts = [...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]), turn = (o,a,b) => (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const half = list => list.reduce((h,p)=>{ while(h.length>1&&turn(h.at(-2),h.at(-1),p)<=1e-3) h.pop(); h.push(p); return h; },[]).slice(0,-1);
  const hull = [...half(pts),...half(pts.reverse())];
  return hull.map((a,i)=>{ const b = hull[(i+1)%hull.length], l = Math.hypot(b[0]-a[0],b[1]-a[1]), n = [(a[1]-b[1])/l,(b[0]-a[0])/l]; return [...n,-(n[0]*a[0]+n[1]*a[1])]; });
}

function glass(canvas){
  const gl = canvas.getContext("webgl2",{premultipliedAlpha:true,antialias:false,failIfMajorPerformanceCaveat:true});
  /* Without a graphics card the glass would crawl. Some browsers then refuse the context, and others only name the software that stands in for the card. */
  if(!gl||/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL??gl.RENDERER))) return null;
  const prog = gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,VERT],[gl.FRAGMENT_SHADER,FRAG]]){
    const s = gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){ console.error(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog,s);
  }
  gl.linkProgram(prog); if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(prog,"q")); gl.vertexAttribPointer(gl.getAttribLocation(prog,"q"),2,gl.FLOAT,false,0,0);
  const at = n => gl.getUniformLocation(prog,n);
  const u = Object.fromEntries(["R","C","K","CAM","DARK","DIM","AA","P","RIM","V","T","LOVE","GROUND"].map(n=>[n,at(n)]));
  gl.uniform4fv(u.P,planes().flat()); gl.uniform3fv(u.V,CORNERS.flatMap(f=>CORNER[f]));
  const solid = vertices(), rim = new Float32Array(24*3);
  return (view,ink,dim,[scale,samples]) => {
    const d = Math.min(devicePixelRatio||1,scale), w = Math.round(view.W*d), h = Math.round(view.H*d);
    if(canvas.width!==w||canvas.height!==h){ canvas.width=w; canvas.height=h; }
    gl.viewport(0,0,w,h);
    gl.uniformMatrix3fv(u.R,true,view.R.flat()); gl.uniform2f(u.C,view.cx*d,(view.H-view.cy)*d); gl.uniform1f(u.K,view.k*d); gl.uniform1f(u.CAM,view.cam);
    rim.fill(0); for(let i=2;i<rim.length;i+=3) rim[i] = 1e9; /* unused lines lie far outside */
    outline(solid.map(p=>{ const X=dot(view.R[0],p),Y=dot(view.R[1],p),k=view.k*view.cam/(view.cam-dot(view.R[2],p)); return [(view.cx+X*k)*d,(view.H-view.cy+Y*k)*d]; })).slice(0,24).forEach((l,i)=>rim.set(l,i*3));
    gl.uniform3fv(u.RIM,rim);
    gl.uniform1f(u.DARK,ink.dark?1:0); gl.uniform1f(u.DIM,dim); gl.uniform1i(u.AA,samples);
    gl.uniform3fv(u.T,CORNERS.flatMap(f=>ink[f].map(v=>v/255))); gl.uniform3fv(u.LOVE,ink.lov.map(v=>v/255)); gl.uniform3fv(u.GROUND,ink.surface.map(v=>v/255));
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}

/* onPick(state) runs after a choice. state is {id}, {pair:[f,g]} or {}. */
function crystal(stage, NODES, XPAIRS, {onPick}){
  const { byId, edges, near } = links(NODES,XPAIRS), { pos, kind } = layout(NODES,byId,near);
  const calm = matchMedia("(prefers-reduced-motion:reduce)");
  const glassC = stage.querySelector(".glass"), lineC = stage.querySelector(".lines"), x = lineC.getContext("2d");
  let drawGlass = glass(glassC); /* null draws plain edges instead */
  glassC.addEventListener("webglcontextlost",e=>{ e.preventDefault(); drawGlass = null; dirty = true; });
  glassC.addEventListener("webglcontextrestored",()=>{ drawGlass = glass(glassC); dirty = true; });
  const TILT = .03, HOME = { R:upright(-.2,TILT), zoom:1, px:0, py:0 };
  const pose = {...HOME}; let goal = null;
  let state = {}, hover = null, hits = null, contested = false, turning = !calm.matches, held = false, seen = true, dirty = true, ink = {}, dim = 0, still = 0;

  const el = {}, size = {}, side = {}, controls = stage.querySelector(".controls");
  NODES.forEach(n=>{
    const b = document.createElement("button");
    b.type = "button"; b.className = "cnode"+(n.hub?" hub":"")+(n.instrument?" inst":""); b.dataset.id = n.id; b.tabIndex = -1; b.style.setProperty("--c",`var(--q-${n.family})`);
    b.append(document.createElement("i"),document.createElement("span"));
    b.lastChild.textContent = n.hub ? n.name.toUpperCase() : n.name; b.setAttribute("aria-label",n.name);
    stage.insertBefore(b,controls); el[n.id] = b;
  });
  const ORDER = ["lov","theo",...CORNERS].flatMap(f=>NODES.filter(n=>n.family===f).map(n=>n.id));
  let roving = "caritas"; el[roving].tabIndex = 0;

  const view = { W:0, H:0, R:null, cam:9.5 };
  function project(R,p,v){ const X=dot(R[0],p),Y=dot(R[1],p),z=dot(R[2],p),k=v.k*v.cam/(v.cam-z); return {x:v.cx+X*k,y:v.cy-Y*k,z,k}; }
  const base = () => Math.min(view.W*(view.W<560?.42:.445),view.H*.475);
  function aim(){ view.R = pose.R; view.k = base()*pose.zoom; view.cx = view.W/2+pose.px*view.W; view.cy = view.H*.52+pose.py*view.H; }

  const familyOf = id => byId[id].hub ? NODES.filter(n=>n.family===byId[id].family).map(n=>n.id) : [];
  const around = id => new Set([id,...near[id],...familyOf(id)]);
  const crosses = (e,[f,g]) => { const a=byId[e.a].family,b=byId[e.b].family; return (a===f&&b===g)||(a===g&&b===f); };
  function shown(){
    if(state.pair) return new Set([...state.pair.map(f=>"hub-"+f),...edges.filter(e=>crosses(e,state.pair)).flatMap(e=>[e.a,e.b])]);
    if(state.id) return around(state.id);
    if(hits) return hits;
    return null;
  }
  const lit = e => state.pair ? crosses(e,state.pair) : state.id ? (e.a===state.id||e.b===state.id) : false;

  /* Turns to the angle that keeps the chosen virtues furthest apart, then zooms to fit them. */
  function bestPose(ids){
    const pts = [...new Set([...ids,...[...ids].map(i=>byId[i].family).filter(f=>CORNER[f]).map(f=>"hub-"+f)])].map(i=>pos[i]), pick = state.id && pos[state.id], v = {k:1,cam:view.cam,cx:0,cy:0};
    const apart = (a,b) => Math.hypot((a.x-b.x)*.62,(a.y-b.y)*1.7), hubs = NODES.filter(n=>n.hub).map(n=>pos[n.id]).filter(p=>!pts.includes(p));
    let best = null;
    for(let yaw=0;yaw<TAU;yaw+=TAU/48) for(const pitch of [-.45,-.2,.05,.17,.35,.6]){
      const R = upright(yaw,pitch), s = pts.map(p=>project(R,p,v)), others = hubs.map(p=>project(R,p,v)); let min = 1, sum = 0;
      for(let i=0;i<s.length;i++){ let own = 1; for(let j=0;j<s.length;j++) if(i!==j) own = Math.min(own,apart(s[i],s[j])); for(const o of others) own = Math.min(own,apart(s[i],o)); min = Math.min(min,own); sum += Math.min(own,.4); }
      const turn = turnBetween(pose.R,R).angle;
      const score = min*1.2+sum/s.length*1.6+(pick?project(R,pick,v).z*.12:0)-turn*.03-Math.abs(pitch-.17)*.08;
      if(!best||score>best.score) best = {score,R,s};
    }
    const xs = best.s.map(p=>p.x), ys = best.s.map(p=>p.y), pad = view.W<560?84:120, k = base();
    const x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
    /* Never slides the crystal so far that its middle leaves the middle of the stage. */
    const small = view.W<560, slide = small?.4:.2; let zoom = small?1.95:1.35, px, py;
    do { zoom -= .05; px = clamp(-(x0+x1)/2*k*zoom/view.W,-slide,slide); py = clamp(-(y0+y1)/2*k*zoom/view.H,-.16-(small?.2:0),.14+(small?.2:0)); }
    while(zoom>.75&&(view.W*(.5+px)+x0*k*zoom<pad||view.W*(.5+px)+x1*k*zoom>view.W-pad||view.H*(.52+py)+y0*k*zoom<56||view.H*(.52+py)+y1*k*zoom>view.H-76));
    return { R:best.R, zoom, px, py };
  }

  const rgba = (c,a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  function readInk(){
    const cs = getComputedStyle(stage), probe = document.createElement("canvas").getContext("2d",{willReadFrequently:true});
    const read = v => { probe.fillStyle = cs.getPropertyValue(v).trim(); probe.fillRect(0,0,1,1); return [...probe.getImageData(0,0,1,1).data].slice(0,3); };
    ink = { ink:read("--ink"), surface:read("--surface"), strong:read("--line-strong"), soft:read("--ink-soft") };
    ["wis","jus","cou","tem","theo","lov"].forEach(f=>ink[f]=read("--q-"+f));
    ink.dark = ink.surface[0]<128; dirty = true;
  }

  function curve(e){
    const a = pos[e.a], b = pos[e.b], m = mul(add(a,b),.5), d = len(add(a,mul(b,-1))), r = len(m);
    /* Links between families bow away from the middle along an edge and toward it inside, so none hides under an edge. */
    if(byId[e.a].family===byId[e.b].family) return m;
    return r>.5 ? add(m,mul(unit(m),d*.2)) : add(m,mul(m,-.35));
  }
  const bow = new Map(edges.map(e=>[e,curve(e)]));

  function drawLines(show){
    const d = Math.min(devicePixelRatio||1,2), W = view.W, H = view.H;
    if(lineC.width!==Math.round(W*d)||lineC.height!==Math.round(H*d)){ lineC.width=Math.round(W*d); lineC.height=Math.round(H*d); }
    x.setTransform(d,0,0,d,0,0); x.clearRect(0,0,W,H); x.lineCap = "round";
    const P = p => project(view.R,p,view), near01 = z => clamp(.5+z*.55,.12,1);
    if(!drawGlass) CORNERS.forEach((f,i)=>CORNERS.slice(i+1).forEach(g=>{ const a=P(CORNER[f]),b=P(CORNER[g]); x.strokeStyle=rgba(ink.strong,.9); x.lineWidth=1.5; x.beginPath(); x.moveTo(a.x,a.y); x.lineTo(b.x,b.y); x.stroke(); }));
    CORNERS.forEach(f=>{ /* the ring around each corner */
      const o = CORNER[f], ax = unit(o), u = unit(cross(ax,[0,1,0])), v = cross(ax,u), on = !show||[...show].some(i=>byId[i].family===f&&kind[i]==="ring");
      let prev = null;
      for(let i=0;i<=64;i++){ const a=TAU*i/64, s=P(add(mul(o,1.02),add(mul(u,.27*Math.cos(a)),mul(v,.27*Math.sin(a))))); if(prev){ x.strokeStyle=rgba(ink[f],(on?.75:.16)*near01(s.z)); x.lineWidth=1.1; x.beginPath(); x.moveTo(prev.x,prev.y); x.lineTo(s.x,s.y); x.stroke(); } prev=s; }
    });
    const stroke = (e,alpha,w,dash) => {
      const a=P(pos[e.a]), b=P(pos[e.b]), c=P(bow.get(e)), A=ink[byId[e.a].family], B=ink[byId[e.b].family];
      const g=x.createLinearGradient(a.x,a.y,b.x+.01,b.y); g.addColorStop(0,rgba(A,alpha)); g.addColorStop(1,rgba(B,alpha));
      x.setLineDash(dash||[]); x.strokeStyle=g; x.lineWidth=w; x.beginPath(); x.moveTo(a.x,a.y); x.quadraticCurveTo(c.x,c.y,b.x,b.y); x.stroke(); x.setLineDash([]);
    };
    const active = state.id||state.pair;
    edges.forEach(e=>{ if(active&&lit(e)) return; const z=(dot(view.R[2],pos[e.a])+dot(view.R[2],pos[e.b]))/2; stroke(e,(active||hits?.07:ink.dark?.42:.34)*near01(z),1); });
    if(state.id&&byId[state.id].hub) familyOf(state.id).forEach(i=>{ if(i===state.id||near[state.id].has(i)) return; const a=P(pos[state.id]),b=P(pos[i]); x.strokeStyle=rgba(ink[byId[i].family],.34); x.lineWidth=1.2; x.beginPath(); x.moveTo(a.x,a.y); x.lineTo(b.x,b.y); x.stroke(); });
    if(active) edges.filter(lit).forEach(e=>stroke(e,.95,2.4,e.contested?[7,6]:null));
    if(contested) edges.filter(e=>e.contested&&!lit(e)).forEach(e=>{ const on = !active&&(!hits||hits.has(e.a)||hits.has(e.b)); stroke(e,on?.95:.2,on?2:1.4,[7,6]); });
    if(hover&&hover!==state.id) edges.filter(e=>e.a===hover||e.b===hover).forEach(e=>stroke(e,.95,2,e.contested?[7,6]:null));
  }

  /* The dots are drawn, not page elements: a browser snaps an element to whole pixels, so a dot that moves slowly would wobble. */
  const strength = {}; let drawnAt = 0;
  function drawDots(P,radius,show){
    const now = performance.now(), t = calm.matches?1:1-Math.exp(-Math.min(50,now-drawnAt)/70); drawnAt = now;
    const ring = (s,r,w,c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(s.x,s.y,r+w/2,0,TAU); x.stroke(); };
    [...NODES].sort((a,b)=>(show?show.has(a.id)-show.has(b.id):0)||P[a.id].z-P[b.id].z).forEach(n=>{
      const i = n.id, s = P[i], r = radius[i], want = !show||show.has(i)||i===hover ? clamp(.8+s.z*.35,n.hub?.9:.74,1) : .16, was = strength[i]??want;
      strength[i] = Math.abs(want-was)<.01 ? want : was+(want-was)*t; if(strength[i]!==want) dirty = true;
      x.globalAlpha = strength[i];
      x.fillStyle = rgba(ink[n.family],1); x.beginPath(); x.arc(s.x,s.y,r,0,TAU); x.fill();
      ring(s,r,i===state.id?2:1.5,rgba(ink.surface,1)); if(i===state.id) ring(s,r+2,2,rgba(ink[n.family],1));
      if(n.instrument){ const d = (r+3.5)*Math.SQRT2; x.strokeStyle = rgba(ink.soft,1); x.lineWidth = 1; x.beginPath(); x.moveTo(s.x,s.y-d); x.lineTo(s.x+d,s.y); x.lineTo(s.x,s.y+d); x.lineTo(s.x-d,s.y); x.closePath(); x.stroke(); }
    });
    x.globalAlpha = 1;
  }

  const SIDES = [[1,0],[-1,0],[0,1],[0,-1],[.8,.8],[-.8,.8],[.8,-.8],[-.8,-.8]];
  function place(show){
    const adrift = turning&&!held&&!show&&!hover&&!down;
    const P = {}, radius = {}; NODES.forEach(n=>P[n.id]=project(view.R,pos[n.id],view));
    const small = view.W<560, peek = hover ? around(hover) : null, contestedIds = contested ? new Set(edges.filter(e=>e.contested).flatMap(e=>[e.a,e.b])) : null;
    const rank = n => { const i=n.id; if(i===state.id||i===hover) return 0; if(show&&show.has(i)) return n.hub?1:2; if(n.hub) return show?2.5:1; if(peek&&!byId[hover].hub&&peek.has(i)) return 3; if(show) return 9; if(contestedIds&&contestedIds.has(i)) return 4; if(small) return 9; return kind[i]==="between"?5:P[i].z>(el[i].classList.contains("named")?-.7:adrift?-.1:-.62)?6:8; };
    const order = NODES.map(n=>[rank(n),-P[n.id].z-(el[n.id].classList.contains("named")?.4:0),n]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const boxes = [[controls.offsetLeft-4,controls.offsetTop-4,controls.offsetWidth+8,controls.offsetHeight+8]], dots = NODES.filter(n=>!show||show.has(n.id)).map(n=>[P[n.id].x,P[n.id].y,n.id,(n.hub?small?9:12:small?4:5)]);
    order.forEach(([r,,n])=>{
      const i=n.id, s=P[i], b=el[i], [w,h]=size[i], must=r<3, on=!show||show.has(i)||i===hover, rad=(small?(n.hub?7:3.8):(n.hub?9:5))*s.k/view.k;
      radius[i] = rad;
      const out=[s.x-view.cx,s.y-view.cy], ol=Math.hypot(...out)||1;
      let got = null;
      if(r<8){
        const sorted = SIDES.map((d,j)=>[d,j,(d[0]*out[0]+d[1]*out[1])/ol+(j===side[i]?1.2:0)+(j<2?.35:0)-(j>3?.2:0)+(n.hub&&i!=="caritas"?(d[0]*out[0]+d[1]*out[1])/ol:0)]).sort((a,b)=>b[2]-a[2]);
        search: for(const [reach,strict] of n.hub?[[1,1],[1,0],[2.1,0],[3.4,0]]:must?[[1,1],[2.1,1],[3.4,1],[5,1],[6.6,1],[8.4,1],[1,0],[2.1,0],[3.4,0],[5,0],[6.6,0],[8.4,0]]:[[1,1]]) for(const [d,j] of sorted){
          const gap=(rad+7)*reach, cx=s.x+d[0]*(gap+w/2), cy=s.y+d[1]*(gap+h/2-(d[0]?4:0)), B=[cx-w/2,cy-h/2,w,h];
          if(B[0]<5||B[1]<5||B[0]+w>view.W-5||B[1]+h>view.H-5) continue;
          if(boxes.some(o=>B[0]<o[0]+o[2]+3&&o[0]<B[0]+w+3&&B[1]<o[1]+o[3]&&o[1]<B[1]+h)) continue;
          if(strict&&dots.some(([X,Y,k,R])=>k!==i&&X>B[0]-R&&X<B[0]+w+R&&Y>B[1]-R+3&&Y<B[1]+h+R-3)) continue;
          got = {B,j,reach}; break search;
        }
      }
      if(got){ boxes.push(got.B); side[i]=got.j; }
      const depth = on ? (show?1:clamp(.8+s.z*.35,n.hub?.9:.74,1)) : .16;
      /* The turn is too small to see. It stops the browser from snapping the name to whole pixels, which would make it wobble. */
      b.style.transform = `translate(${s.x.toFixed(3)}px,${s.y.toFixed(3)}px) rotate(.01deg)`; b.style.zIndex = Math.round(100+s.z*50)+(must?200:0);
      b.style.setProperty("--r",rad.toFixed(1)+"px"); b.style.setProperty("--o",depth.toFixed(2));
      if(got) b.lastChild.style.transform = `translate(${(got.B[0]-s.x).toFixed(3)}px,${(got.B[1]-s.y).toFixed(3)}px)`;
      b.classList.toggle("named",!!got); b.classList.toggle("dim",!on); b.classList.toggle("sel",i===state.id);
      if(got&&got.reach>1){ const B=got.B, tx=clamp(s.x,B[0],B[0]+w), ty=clamp(s.y,B[1]+3,B[1]+h-3); x.strokeStyle=rgba(ink[n.family],.6); x.lineWidth=1; x.beginPath(); x.moveTo(s.x,s.y); x.lineTo(tx,ty); x.stroke(); }
    });
    drawDots(P,radius,show);
  }

  /* [most pixels per CSS pixel, samples per pixel]. A machine that drops frames steps down while the crystal moves, and stops the slow turn if that is not enough. */
  const turnButton = controls.querySelector(".turn");
  function setTurning(on){ turning = on; turnButton.textContent = on ? "Pause" : "Turn"; }
  turnButton.addEventListener("click",()=>{ setTurning(!turning); held = false; }); /* the pointer rests on the button, and must not hold the crystal still */
  calm.addEventListener("change",()=>{ if(calm.matches){ setTurning(false); fling = null; } });
  controls.querySelector(".home").addEventListener("click",()=>{ state = {}; goal = {...HOME}; fling = null; dirty = true; onPick(state); });
  const QUALITY = [[2,4],[1.5,4],[1,2],[.6,1]]; let level = 1, slow = 0, frames = 0;
  function pace(dt){ frames++; if(dt>24) slow++; if(frames===30){ if(slow>12){ if(level<QUALITY.length-1) level++; else if(turning){ setTurning(false); } } frames = slow = 0; } }
  function draw(moving){
    aim(); const show = shown();
    if(drawGlass) drawGlass(view,ink,dim,moving?QUALITY[level]:QUALITY[level>2?2:0]);
    drawLines(show); place(show); stage.classList.toggle("near",!!(state.id||state.pair)||view.R[1][1]<.95);
  }
  const halo = stage.querySelector(".halo");
  function bendHalo(){
    const w = view.W, r = w*.95, y = 34+r-Math.sqrt(r*r-(w*.48)**2);
    halo.querySelector("path").setAttribute("d",`M ${w*.02} ${y} A ${r} ${r} 0 0 1 ${w*.98} ${y}`);
    halo.querySelector("textPath").textContent = "ΘΕΩΣΙΣ · LIKENESS BY GRACE"+(w<800?"":" · 2 PETER 1:4 · PALAMAS");
  }
  function fit(){
    view.W = stage.clientWidth; view.H = stage.clientHeight;
    if(!view.W) return; /* its tab is closed */
    bendHalo();
    NODES.forEach(n=>{ const s = el[n.id].lastChild; size[n.id] = [s.offsetWidth,s.offsetHeight]; }); dirty = true;
    if(state.id||state.pair) goal = bestPose(shown());
  }

  /* Turns about the screen's own axes, so a drag always follows the hand, whichever way up the crystal is. */
  function roll(right,down){ pose.R = square(times(about([1,0,0],down),times(about([0,1,0],right),pose.R))); }
  let last = 0, sharp = false, running = false;
  function run(){ if(!running){ running = true; requestAnimationFrame(tick); } }
  function tick(now){
    if(!seen){ running = false; return; }
    requestAnimationFrame(tick);
    const dt = Math.min(50,now-last); last = now;
    if(!view.W) return;
    let moving = false;
    if(goal){
      const t = calm.matches?1:1-Math.exp(-dt/210); let left = 0;
      const { axis, angle } = turnBetween(pose.R,goal.R); left = angle; pose.R = square(times(about(axis,angle*t),pose.R));
      for(const k of ["zoom","px","py"]){ const d = goal[k]-pose[k]; pose[k] += d*t; left = Math.max(left,Math.abs(d)); }
      if(left<.0012){ Object.assign(pose,goal); goal = null; } moving = true;
    } else if(fling&&!down){ roll(fling[0]*dt,fling[1]*dt); fling = fling.map(v=>v*Math.exp(-dt/320)); if(Math.hypot(...fling)<.00004) fling = null; moving = true; }
    else if(down) moving = dirty; /* a drag */
    else if(turning&&!held&&!state.id&&!state.pair&&!hits&&!hover){ roll(dt*.00008,0); moving = true; }
    const want = state.id||state.pair||hits?.5:0;
    if(Math.abs(want-dim)>.004){ dim = calm.matches?want:dim+(want-dim)*(1-Math.exp(-dt/160)); moving = true; }
    if(moving) pace(dt);
    if(moving||dirty){ dirty = false; draw(moving); still = 0; sharp = !moving; }
    else if(!sharp&&++still>2){ draw(false); sharp = true; }
  }

  function set(next){ state = next; hover = null; fling = null; goal = next.id||next.pair ? bestPose(shown()) : {...HOME,R:righted(pose.R,TILT)}; if(next.id) rove(next.id); else reachable(); dirty = true; onPick(state); }
  function rove(id){ el[roving].tabIndex = -1; roving = id; el[id].tabIndex = 0; }
  /* Tab must land on a virtue that is lit. */
  function reachable(){ const show = shown(); if(show&&!show.has(roving)) rove(ORDER.find(i=>show.has(i))); }

  let down = null, moved = 0, fling = null;
  stage.addEventListener("pointerdown",e=>{ if(e.target.closest(".controls")||e.button) return; down = {x:e.clientX,y:e.clientY,t:e.timeStamp,id:e.pointerId}; moved = 0; fling = null; });
  stage.addEventListener("pointermove",e=>{
    if(!down){ const b = e.target.closest?.(".cnode"), h = b&&!b.classList.contains("dim") ? b.dataset.id : null; if(e.pointerType==="mouse"&&h!==hover){ hover = h; dirty = true; } return; }
    const dx = e.clientX-down.x, dy = e.clientY-down.y; moved += Math.abs(dx)+Math.abs(dy);
    if(moved<5) return;
    if(!stage.hasPointerCapture(down.id)) stage.setPointerCapture(down.id);
    stage.classList.add("held"); goal = null; hover = null;
    roll(dx*.0075,dy*.0075);
    fling = [dx,dy].map(v=>clamp(v*.0075/Math.max(8,e.timeStamp-down.t),-.004,.004)); down.x = e.clientX; down.y = e.clientY; down.t = e.timeStamp; dirty = true;
  });
  const release = e => { if(down&&e.timeStamp-down.t>60||calm.matches) fling = null; down = null; stage.classList.remove("held"); };
  addEventListener("pointerup",release); addEventListener("pointercancel",release); /* on the window, since a quick drag can end outside the crystal */
  stage.addEventListener("pointerenter",e=>{ if(e.pointerType==="mouse") held = true; });
  stage.addEventListener("pointerleave",()=>{ held = stage.contains(document.activeElement)&&document.activeElement.matches(":focus-visible"); if(hover){ hover = null; dirty = true; } });
  /* A press beside a name picks the closest dot, since dots crowd together on a phone. */
  function nearest(e){
    const box = stage.getBoundingClientRect(), X = e.clientX-box.left, Y = e.clientY-box.top, show = shown(); let best = null;
    NODES.forEach(n=>{ if(show&&!show.has(n.id)&&!n.hub) return; const s = project(view.R,pos[n.id],view), d = Math.hypot(s.x-X,s.y-Y)-(n.hub?6:0); if(d<18&&(!best||d<best.d)) best = {d,id:n.id}; });
    return best?.id;
  }
  stage.addEventListener("click",e=>{
    if(moved>5){ moved = 0; return; }
    if(e.target.closest(".controls")) return;
    const onName = e.target.closest(".cnode span"), id = onName||!e.detail ? e.target.closest(".cnode")?.dataset.id : nearest(e);
    if(id) set({id}); else if(state.id||state.pair) set({});
  });
  stage.addEventListener("focusin",e=>{ const b = e.target.closest(".cnode"); if(b&&b.matches(":focus-visible")){ held = true; hover = b.dataset.id; rove(b.dataset.id); dirty = true; } });
  stage.addEventListener("focusout",()=>{ held = stage.matches(":hover"); hover = null; dirty = true; });
  stage.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&(state.id||state.pair)){ set({}); return; }
    const step = {PageDown:1,PageUp:-1}[e.key], on = e.target.closest(".cnode");
    if(step&&on){ /* every virtue in turn, family by family */
      e.preventDefault(); const show = shown(), line = ORDER.filter(i=>!show||show.has(i)||i===on.dataset.id);
      el[line[(line.indexOf(on.dataset.id)+step+line.length)%line.length]].focus(); return;
    }
    const dir = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key], b = e.target.closest(".cnode");
    if(!dir||!b) return;
    e.preventDefault();
    const show = shown(), from = project(view.R,pos[b.dataset.id],view); let best = null;
    NODES.forEach(n=>{ if(n.id===b.dataset.id||(show&&!show.has(n.id))) return; const s = project(view.R,pos[n.id],view), dx = s.x-from.x, dy = s.y-from.y, along = dx*dir[0]+dy*dir[1], off = Math.abs(dx*dir[1])+Math.abs(dy*dir[0]); if(along>3){ const c = along+off*1.3; if(!best||c<best.c) best = {c,id:n.id}; } });
    if(best) el[best.id].focus();
  });

  new ResizeObserver(fit).observe(stage);
  new IntersectionObserver(es=>{ seen = es.at(-1).isIntersecting; if(seen) run(); }).observe(stage);
  matchMedia("(prefers-color-scheme:dark)").addEventListener("change",readInk);
  new MutationObserver(readInk).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  readInk(); fit(); document.fonts?.ready.then(fit); run();

  setTurning(turning);
  return {
    pick:id=>set(id?{id}:{}), pickPair:pair=>set({pair}),
    showContested(on){ contested = on; dirty = true; },
    filter(ids){ hits = ids; reachable(); dirty = true; },
    crossing:(f,g)=>edges.filter(e=>crosses(e,[f,g])),
  };
}

return { CORNERS, create:crystal };
})();
