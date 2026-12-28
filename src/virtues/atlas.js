/* The Atlas's wheel, index, search and dossier. The page inlines this file as a classic script, after the text it draws:
   FAMILIES, NODES, XPAIRS and INSTRUMENT_NOTE. */
const SVG_NS = "http://www.w3.org/2000/svg";
const rota = document.getElementById("rota");
const C = 590, R_CORE = 92, R_RING = 132, R_HUB = 207, R_A1 = 302, R_A2 = 348, R_SEC_IN = 160, R_SEC_OUT = 558, R_HALO = 570;
const QUAD = { wis:{s:-88,e:-2,c:-45,label:"WISDOM"}, jus:{s:2,e:88,c:45,label:"JUSTICE"}, cou:{s:92,e:178,c:135,label:"COURAGE"}, tem:{s:182,e:268,c:225,label:"TEMPERANCE"} };
const rad = d => d*Math.PI/180;
const pt = (a,r) => [C + r*Math.cos(rad(a)), C + r*Math.sin(rad(a))];
const el = (name, attrs, parent) => { const e = document.createElementNS(SVG_NS,name); for(const k in attrs) e.setAttribute(k,attrs[k]); if(parent) parent.appendChild(e); return e; };
const famC = f => `var(--q-${f})`, famS = f => `var(--q-${f}-soft)`;
const byId = {}; NODES.forEach(n=>byId[n.id]=n);
const pos = {};

function innerBetweenOuter(q){
  const along = arc => NODES.filter(n=>n.family===q && n.arc===arc).map((n,i,arr)=>({n, at:(i+0.5)/arr.length}));
  return [...along(1), ...along(2)].sort((a,b)=>a.at-b.at).map(o=>o.n);
}
for(const q in QUAD){
  const Q = QUAD[q];
  const fan = innerBetweenOuter(q);
  fan.forEach((n,i)=>{
    n._a = Q.s + (i+0.5)*(Q.e-Q.s)/fan.length;
    pos[n.id] = pt(n._a, n.arc===1 ? R_A1 : R_A2);
  });
  pos["hub-"+q] = pt(Q.c, R_HUB);
}
NODES.filter(n=>n.ring).forEach(n=>{ n._a = n.angle; pos[n.id] = pt(n.angle, R_RING); });
pos["caritas"] = [C,C];

const gSec = el("g",{},rota), gSpk = el("g",{"class":"spokes"},rota), gX = el("g",{},rota), gPath = el("g",{},rota), gN = el("g",{},rota);

for(const q in QUAD){
  const Q = QUAD[q], s = Q.s+1, e = Q.e-1;
  const [x1,y1] = pt(s,R_SEC_IN), [x2,y2] = pt(s,R_SEC_OUT), [x3,y3] = pt(e,R_SEC_OUT), [x4,y4] = pt(e,R_SEC_IN);
  el("path",{d:`M${x1} ${y1} L${x2} ${y2} A${R_SEC_OUT} ${R_SEC_OUT} 0 0 1 ${x3} ${y3} L${x4} ${y4} A${R_SEC_IN} ${R_SEC_IN} 0 0 0 ${x1} ${y1} Z`, fill:famS(q), "class":"sector"},gSec);
}
[R_CORE+6,R_SEC_OUT,R_SEC_OUT+6].forEach(r=>el("circle",{cx:C,cy:C,r,"class":"ring"},gSec));
{
  const [hx1,hy1] = pt(-180,R_HALO), [hx2,hy2] = pt(0,R_HALO);
  el("path",{id:"haloPath",d:`M ${hx1} ${hy1} A ${R_HALO} ${R_HALO} 0 0 1 ${hx2} ${hy2}`,fill:"none",stroke:"none"},gSec);
  const ht = el("text",{"class":"halotext"},gSec);
  const htp = el("textPath",{startOffset:"50%","text-anchor":"middle",href:"#haloPath"},ht);
  htp.textContent = "ΘΕΩΣΙΣ · THE WHEEL OPENS UPWARD — LIKENESS BY GRACE · THEAETETUS 176B · 2 PETER 1:4 · MAXIMUS · PALAMAS";
}
for(const q in QUAD){
  const [hx,hy] = pos["hub-"+q];
  const [cx0,cy0] = pt(QUAD[q].c, R_CORE);
  el("line",{x1:cx0,y1:cy0,x2:hx,y2:hy,stroke:famC(q),"class":"spoke major"},gSpk);
  NODES.filter(n=>n.family===q && n.arc).forEach(n=>{
    const [sx,sy] = pos[n.id];
    el("line",{x1:hx,y1:hy,x2:sx,y2:sy,stroke:famC(q),"class":"spoke"},gSpk);
  });
}
NODES.filter(n=>n.ring).forEach(n=>{
  const [x1,y1] = pt(n._a,R_CORE), [x2,y2] = pt(n._a,R_RING-9);
  el("line",{x1,y1,x2,y2,stroke:famC(n.family),"class":"spoke"},gSpk);
});

const xEls = [];
XPAIRS.forEach(([a,b])=>{
  const [x1,y1]=pos[a],[x2,y2]=pos[b];
  const mx=(x1+x2)/2, my=(y1+y2)/2;
  const cx2 = mx+(C-mx)*0.42, cy2 = my+(C-my)*0.42;
  const p = el("path",{d:`M${x1} ${y1} Q${cx2} ${cy2} ${x2} ${y2}`,stroke:"var(--gold)","class":"xlink"},gX);
  xEls.push({a,b,el:p});
});

const nodeEls = {};
function nodeGroup(n){
  const g = el("g",{"class":"vnode","tabindex":"0",role:"button","aria-label":`${n.name} — ${FAMILIES[n.family]}`},gN);
  g.dataset.id = n.id; g.style.setProperty("--c",famC(n.family)); g.style.setProperty("--lit",`var(--gleam-${n.family})`);
  g.addEventListener("click",()=>openDossier(n.id));
  g.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); openDossier(n.id);} });
  nodeEls[n.id]=g;
  return g;
}
NODES.filter(n=>n.arc).forEach(n=>{
  const g = nodeGroup(n);
  const [x,y] = pos[n.id];
  el("circle",{cx:x,cy:y,r:5,fill:famC(n.family),"class":"core"},g);
  const flip = n._a>90 && n._a<270;
  const t = el("text",{x,y,transform:`rotate(${flip?n._a-180:n._a} ${x} ${y})`, "text-anchor":flip?"end":"start", dx:flip?-14:14, dy:6.5},g);
  t.textContent = n.name;
  if(n.instrument){ el("rect",{x:x-8.5,y:y-8.5,width:17,height:17,fill:"none",stroke:"var(--ink-soft)","stroke-width":1,opacity:.85,transform:`rotate(45 ${x} ${y})`},g); }
});
NODES.filter(n=>n.ring).forEach(n=>{
  const g = nodeGroup(n);
  const [x,y] = pos[n.id];
  el("circle",{cx:x,cy:y,r:6,fill:famC(n.family),"class":"core"},g);
  const c = Math.cos(rad(n._a)), s = Math.sin(rad(n._a));
  const t = el("text",{x,y},g);
  if(Math.abs(c)<0.3){ t.setAttribute("text-anchor","middle"); t.setAttribute("dy", s>0? 28 : -15); }
  else { t.setAttribute("text-anchor", c>0?"start":"end"); t.setAttribute("dx", c>0?14:-14); t.setAttribute("dy",6.5); }
  const [first, ...rest] = n.name.split(" ");
  t.textContent = rest.length ? first+" " : first;
  if(rest.length) el("tspan",{x, dx:c>0?14:-14, dy:20},t).textContent = rest.join(" ");
});
for(const q in QUAD){
  const n = byId["hub-"+q]; const g = nodeGroup(n); g.classList.add("hub");
  const [x,y] = pos[n.id];
  const w = 30 + QUAD[q].label.length*14.6, h=38;
  el("rect",{x:x-w/2,y:y-h/2,width:w,height:h,rx:h/2,fill:"var(--surface)",stroke:famC(q),"stroke-width":1.8},g);
  const t = el("text",{x,y,dy:6.5,"text-anchor":"middle",fill:famC(q)},g);
  t.textContent = QUAD[q].label;
}
{
  const n = byId["caritas"]; const g = nodeGroup(n); g.classList.add("hub");
  el("circle",{cx:C,cy:C,r:R_CORE,fill:"var(--surface)"},g); /* hides the contested links that end at love */
  el("circle",{cx:C,cy:C,r:R_CORE,fill:famS("lov"),stroke:famC("lov"),"stroke-width":2},g);
  const t1 = el("text",{x:C,y:C-28,"text-anchor":"middle",fill:famC("lov"),"font-size":"24","letter-spacing":".16em"},g); t1.textContent="LOVE";
  const t2 = el("text",{x:C,y:C,"text-anchor":"middle",fill:"var(--ink-soft)","font-style":"italic",style:"letter-spacing:.02em"},g); t2.textContent="agapē · caritas";
  const t3 = el("text",{y:C+28,"text-anchor":"middle",fill:"var(--ink-soft)"},g);
  el("tspan",{x:C},t3).textContent = "the form of ";
  el("tspan",{x:C,dy:24},t3).textContent = "the virtues";
}

const dossier = document.getElementById("dossier");
const OPENS_WITH = "caritas"; /* what the dossier shows until the reader picks a virtue */
let selected = null, picked = null, pickedFor = "", showX = false, view = null, crystal = null;
function esc(s){ return s.replace(/&/g,"&amp;").replace(/</g,"&lt;"); }
/* A link counts for both virtues, whichever of the two names it. */
const seeAlso = n => [...new Set([...(n.seeAlso||[]), ...NODES.filter(m=>(m.seeAlso||[]).includes(n.id)).map(m=>m.id)])];
function virtuePanel(n){
  let h = `<div class="fam"><span class="dot" style="background:${famC(n.family)}"></span>${FAMILIES[n.family]}${n.hub?" · principal virtue":""}</div>`;
  h += `<h3 tabindex="-1">${esc(n.name)}</h3>`;
  h += `<div class="names">${esc(n.greek||"")}${n.greek&&n.latin?" — ":""}${esc(n.latin||"")}</div>`;
  if(n.instrument) h += `<div class="instnote">${INSTRUMENT_NOTE}</div>`;
  h += `<p class="brief">${n.about}</p>`;
  if(n.tradition){ h += `<div class="blk"><div class="lbl">Where the tradition files it</div><ul>` + n.tradition.map(p=>`<li><b>${esc(p[0])}:</b> ${p[1]}</li>`).join("") + `</ul></div>`; }
  if(n.anchors){ h += `<div class="blk"><div class="lbl">Anchor text</div>` + n.anchors.map(q=>`<div class="q">“${q[0]}”<span class="s">${esc(q[1])}</span></div>`).join("") + `</div>`; }
  if(n.opposed){ h += `<div class="blk"><div class="lbl">Opposed vices</div><p class="brief">${n.opposed}</p></div>`; }
  const also = seeAlso(n);
  if(also.length){ h += `<div class="blk"><div class="lbl">See also</div>` + also.map(x=>`<button class="xref" data-go="${x}">${esc(byId[x].name)}</button>`).join("") + `</div>`; }
  return h;
}
const CARDINAL = {wis:"Wisdom",jus:"Justice",cou:"Courage",tem:"Temperance"};
function pairsPanel(){
  const pairs = Crystal.CORNERS.flatMap((f,i)=>Crystal.CORNERS.slice(i+1).map(g=>({f,g,links:crystal.crossing(f,g).length}))).sort((a,b)=>b.links-a.links);
  return pairs.map(({f,g,links})=>`<button class="crosspair" data-pair="${f},${g}"><span>${CARDINAL[f]} and ${CARDINAL[g]}</span><b>${links} links</b><u style="width:${links/pairs[0].links*100}%;background:linear-gradient(90deg,${famC(f)},${famC(g)})"></u></button>`).join("");
}
function pairPanel([f,g]){
  const name = n => `<button data-go="${n.id}" style="color:${famC(n.family)}">${esc(n.name)}</button>`;
  const rows = crystal.crossing(f,g).map(e=>[byId[e.a],byId[e.b]]).map(([a,b])=>a.family===f?[a,b]:[b,a]).sort(([a],[b])=>a.name.localeCompare(b.name));
  return `<h3 tabindex="-1">${CARDINAL[f]} and ${CARDINAL[g]}</h3><p class="brief">${rows.length} links</p>` + rows.map(([a,b])=>`<div class="crosslink">${name(a)}${name(b)}</div>`).join("") + `<div class="blk"><button class="xref" data-pairs>All pairs</button></div>`;
}
function show(html){ dossier.innerHTML = html; dossier.scrollTop = 0; }
/* The light that runs from love to the virtue, by way of its cardinal virtue. A cardinal virtue passes it on to all its parts. */
function pathTo(n){
  const [x,y] = pos[n.id], leave = pt(Math.atan2(y-C,x-C)*180/Math.PI,R_CORE);
  if(n.id===OPENS_WITH) return [];
  if(n.ring) return [[[leave,pt(n._a,R_RING)]]];
  const hub = pos["hub-"+n.family], parts = n.hub ? NODES.filter(m=>m.family===n.family&&m.arc) : [n];
  return [[[pt(QUAD[n.family].c,R_CORE),hub]], parts.map(m=>[hub,pos[m.id]])];
}
const pickRing = el("circle",{"class":"pickring",r:11.5});
function light(n){
  gPath.replaceChildren(); pickRing.remove();
  if(!n) return;
  pathTo(n).forEach((lines,step)=>lines.forEach(([[x1,y1],[x2,y2]])=>el("line",{x1,y1,x2,y2,pathLength:1,"class":"path",style:`stroke:var(--gleam-${n.family});animation-delay:${step*.22}s`},gPath)));
  if(!n.hub&&!n.instrument){ const [cx,cy] = pos[n.id]; pickRing.setAttribute("cx",cx); pickRing.setAttribute("cy",cy); nodeEls[n.id].append(pickRing); }
}
/* While a virtue is picked, all but its path and what it is linked to steps back. A search does its own dimming, and hides the path to a virtue it doesn't match. */
function stepBack(){
  rota.classList.toggle("picked",!!selected&&selected!==OPENS_WITH&&!query());
  gPath.style.display = !selected||find(query()).includes(byId[selected]) ? "" : "none";
}
function mark(id){
  if(id!==selected) light(byId[id]);
  selected = id;
  const n = byId[id], near = new Set(n ? [OPENS_WITH,"hub-"+n.family,...seeAlso(n),...XPAIRS.filter(p=>p.includes(id)).flat(),...(n.hub?NODES.filter(m=>m.family===n.family).map(m=>m.id):[])] : []);
  for(const k in nodeEls){ nodeEls[k].classList.toggle("sel",k===id); nodeEls[k].classList.toggle("near",near.has(k)); }
  stepBack();
  xEls.forEach(o=>o.el.classList.toggle("on", showX || o.a===id || o.b===id));
}
/* What the reader chose, and the search it was chosen under. The virtue the page opens with is no choice. */
function pick(id){ picked = id; pickedFor = query(); }
function select(id){
  if(view==="crystal") crystal.pick(id); /* which calls crystalPicked */
  else { mark(id); show(virtuePanel(byId[id])); }
}
function crystalPicked({id,pair}){
  mark(id); pick(id);
  show(id ? virtuePanel(byId[id]) : pair ? pairPanel(pair) : pairsPanel());
}
dossier.addEventListener("click",e=>{
  const b = e.target.closest("button"); if(!b) return;
  if(b.dataset.go){ pick(b.dataset.go); select(b.dataset.go); }
  else if(b.dataset.pair) crystal.pickPair(b.dataset.pair.split(","));
  else crystal.pick(null);
  const top = dossier.querySelector("h3, button");
  if(dossierIsBeside()) top.scrollIntoView({block:"nearest"}); else dossier.scrollIntoView();
  top.focus({preventScroll:true});
});
const dossierIsBeside = () => getComputedStyle(dossier).position==="sticky";
const crystalIntoView = () => document.getElementById("crystal").scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});
function openDossier(id){
  pick(id); select(id);
  if(dossierIsBeside()) dossier.querySelector("h3").scrollIntoView({block:"nearest"});
  else if(view==="crystal") crystalIntoView();
  else {
    dossier.scrollIntoView();
    dossier.querySelector("h3").focus({preventScroll:true});
  }
}

/* A click beside the virtues, or Escape, puts the wheel back as it opened. Focus in the dossier goes back to the virtue it told of. */
function letGo(){
  if(view!=="wheel"||selected===OPENS_WITH) return;
  const from = dossier.contains(document.activeElement) ? nodeEls[selected] : null;
  picked = null; select(OPENS_WITH);
  from?.focus();
}
rota.addEventListener("click",e=>{ if(!e.target.closest(".vnode")) letGo(); });
document.querySelector(".wheelwrap").addEventListener("keydown",e=>{ if(e.key==="Escape") letGo(); });

const NAME_START = 0, ANY_NAME = 1, ALSO_KNOWN_AS = 2, NO_MATCH = -1;
function find(q){
  if(!q) return NODES;
  const rank = n => {
    if(n.name.toLowerCase().startsWith(q)) return NAME_START;
    if((n.name+" "+(n.greek||"")+" "+(n.latin||"")).toLowerCase().includes(q)) return ANY_NAME;
    return (n.alsoKnownAs||"").includes(q) ? ALSO_KNOWN_AS : NO_MATCH;
  };
  return NODES.map(n=>({n, r:rank(n)})).filter(o=>o.r!==NO_MATCH).sort((a,b)=>a.r-b.r).map(o=>o.n);
}

const indexview = document.getElementById("indexview");
function buildIndex(hits){
  let h = "";
  const fams = hits===NODES ? Object.keys(FAMILIES) : new Set(hits.map(n=>n.family));
  for(const f of fams){
    const members = hits.filter(n=>n.family===f);
    if(!members.length) continue;
    h += `<div class="famgroup"><div class="ghead" style="color:${famC(f)}"><span class="dot" style="background:${famC(f)}"></span>${FAMILIES[f]}</div><div class="chips">`;
    h += members.map(n=>`<button data-go="${n.id}" style="${n.hub?`border-color:${famC(f)};font-weight:600`:""}">${esc(n.name)}${n.instrument?" ◇":""}</button>`).join("");
    h += `</div></div>`;
  }
  h += `<p style="font-family:var(--ui);font-size:.76rem;color:var(--ink-soft)">◇ = bodily instrument, not a habit (John of Damascus) · select any virtue to open its dossier</p>`;
  indexview.innerHTML = h;
  indexview.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>openDossier(b.dataset.go)));
}
const TABS = ["wheel","crystal","index"];
const tabs = {wheel:document.getElementById("tabWheel"), crystal:document.getElementById("tabCrystal"), index:document.getElementById("tabIndex")};
const wheelview = document.getElementById("wheelview"), wheelcard = wheelview.querySelector(".wheelcard"), crystalview = document.getElementById("crystalview");
function setTab(to){
  if(to===view) return;
  view = to;
  for(const t of TABS){ tabs[t].setAttribute("aria-selected",t===to?"true":"false"); tabs[t].tabIndex = t===to?0:-1; }
  wheelview.style.display = to==="wheel"?"":"none";
  crystalview.hidden = to!=="crystal";
  indexview.classList.toggle("on",to==="index");
  xt.hidden = to==="index";
  if(to==="wheel") wheelcard.scrollLeft = (wheelcard.scrollWidth-wheelcard.clientWidth)/2;
  if(to==="crystal"){
    crystal ??= Crystal.create(document.getElementById("crystal"),NODES,XPAIRS,{onPick:crystalPicked});
    crystal.showContested(showX);
    filterCrystal();
    crystal.pick(query()&&query()!==pickedFor?null:picked); /* a search typed since the choice shows its matches instead */
  } else if(!selected) select(OPENS_WITH);
}
TABS.forEach((t,i)=>{
  tabs[t].addEventListener("click",()=>setTab(t));
  tabs[t].addEventListener("keydown",e=>{
    const step = {ArrowRight:1,ArrowLeft:-1}[e.key]; if(!step) return;
    e.preventDefault(); const next = tabs[TABS[(i+step+TABS.length)%TABS.length]]; next.click(); next.focus();
  });
});
const xt = document.getElementById("xToggle");
xt.addEventListener("click",()=>{
  showX = !showX;
  xt.setAttribute("aria-pressed",showX?"true":"false");
  mark(selected);
  crystal?.showContested(showX);
});
const search = document.getElementById("vSearch");
const searchNote = document.getElementById("vStatus");
const query = () => search.value.toLowerCase().trim();
function filterCrystal(){ const hits = query() ? find(query()) : []; crystal?.filter(hits.length ? new Set(hits.map(n=>n.id)) : null); }
function applySearch(){
  const hits = find(query());
  buildIndex(hits); stepBack();
  for(const id in nodeEls) nodeEls[id].classList.toggle("dim", !hits.includes(byId[id]));
  filterCrystal();
  searchNote.textContent = hits.length ? "" : `No virtue matches “${search.value.trim()}”.`;
}
search.addEventListener("input",()=>{ applySearch(); if(view==="crystal"&&query()) crystal.pick(null); });
document.querySelector("#crystal .home").addEventListener("click",()=>{ search.value = ""; applySearch(); });
search.addEventListener("keydown",e=>{
  if(e.key!=="Enter") return;
  const q = query(); if(!q) return;
  const [hit] = find(q);
  if(hit) openDossier(hit.id);
});
const sideScrollers = new ResizeObserver(entries=>entries.forEach(({target:box})=>{
  if(box.scrollWidth>box.clientWidth) box.tabIndex = 0;
  else box.removeAttribute("tabindex");
}));
document.querySelectorAll(".figscroll, .scrollx").forEach(box=>{
  box.setAttribute("role","group");
  box.setAttribute("aria-label",(box.querySelector("caption") || box.closest("section").querySelector("h2")).textContent);
  sideScrollers.observe(box);
});
applySearch();
select("caritas");
setTab(window.matchMedia("(max-width:820px)").matches ? "index" : "wheel");
