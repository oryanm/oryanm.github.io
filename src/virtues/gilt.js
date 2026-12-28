/* The page's lines are gold ink, and one lamp lights them. It hangs under the pointer. With no mouse it stays put in the
   window, so the page scrolls through its light. The page inlines this file after atlas.js, which draws the wheel. */
{
  const calm = matchMedia("(prefers-reduced-motion:reduce)"), root = document.documentElement, REACH = 430;
  const FADE = [[0,1],[.18,.86],[.45,.36],[.75,.08],[1,0]];

  /* Over each line lies a copy, painted with the light and clear everywhere else. A virtue's line gleams in its own hue. */
  const drawings = [...document.querySelectorAll("main .rosette, main figure svg, main .tlwrap svg, #rota")].map((svg,i)=>{
    const defs = el("defs",{},svg), lamp = el("radialGradient",{id:`lamp${i}`,gradientUnits:"userSpaceOnUse"},defs), hues = new Set();
    const paint = line => {
      const hue = (line.closest("[stroke]")?.getAttribute("stroke").match(/--q-(\w+)/)||[])[1]||"gold", id = `lamp${i}-${hue}`;
      if(!hues.has(hue)){ hues.add(hue); const g = el("radialGradient",{id,href:`#lamp${i}`},defs); FADE.forEach(([offset,o])=>el("stop",{offset,"stop-opacity":o,style:`stop-color:var(--gleam-${hue})`},g)); }
      return `url(#${id})`;
    };
    for(const line of svg.querySelectorAll("line,path,rect,circle,ellipse")){
      const s = getComputedStyle(line);
      if(s.stroke==="none"||line.closest("defs,.xlink,.vnode:not(.hub)")) continue;
      const light = paint(line), copy = line.cloneNode();
      for(const a of ["id","style","marker-end"]) copy.removeAttribute(a);
      copy.setAttribute("class","shine"); copy.setAttribute("fill","none"); copy.setAttribute("stroke",light); copy.setAttribute("stroke-width",s.strokeWidth);
      line.after(copy);
      if(line.hasAttribute("marker-end")) copy.after(arrowhead(line,parseFloat(s.strokeWidth),light));
    }
    return { box:svg, lamp };
  });
  /* A marker cannot take the light's place on the page, so its lit copy is a shape of its own. */
  function arrowhead(line,width,light){
    const marker = document.getElementById(line.getAttribute("marker-end").slice(5,-1)), k = marker.markerWidth.baseVal.value*width/10;
    const end = line.getTotalLength(), tip = line.getPointAtLength(end), back = line.getPointAtLength(end-.5), a = Math.atan2(tip.y-back.y,tip.x-back.x);
    const at = (x,y) => `${tip.x+k*((x-8)*Math.cos(a)-(y-5)*Math.sin(a))} ${tip.y+k*((x-8)*Math.sin(a)+(y-5)*Math.cos(a))}`;
    return el("path",{"class":"shine",d:`M${at(0,0)}L${at(10,5)}L${at(0,10)}z`,fill:light,stroke:"none"});
  }
  const surfaces = [...document.querySelectorAll("main h1, main h2, .dropcap, main .eyebrow, header.hero, blockquote")].map(box=>({box}));

  const rest = () => [innerWidth*.62,innerHeight*.34];
  let at = rest(), pointer = null, frame = 0, last = 0;
  const seen = new Set();
  function light(t){
    frame = 0;
    const [x,y] = pointer||rest(), k = 1-Math.exp(-Math.min(50,t-last)/90); last = t;
    at = [at[0]+(x-at[0])*k,at[1]+(y-at[1])*k];
    /* every place is read before any light is moved, so the browser lays the page out once a frame */
    const places = [...seen].map(o=>{
      if(o.lamp) return o.box.getScreenCTM();
      const b = o.box.getBoundingClientRect();
      /* the rule after a heading's number starts where the number ends */
      return { left:o.box.matches(".eyebrow") ? b.right-parseFloat(getComputedStyle(o.box,"::after").width) : b.left, top:o.box.matches("header.hero") ? b.bottom : b.top };
    });
    [...seen].forEach((o,i)=>{
      const m = places[i]; if(!m) return;
      if(!o.lamp){
        o.box.style.setProperty("--lx",`${(at[0]-m.left).toFixed(1)}px`); o.box.style.setProperty("--ly",`${(at[1]-m.top).toFixed(1)}px`);
        return;
      }
      const p = new DOMPoint(...at).matrixTransform(m.inverse());
      o.lamp.setAttribute("cx",p.x); o.lamp.setAttribute("cy",p.y); o.lamp.setAttribute("r",REACH/Math.hypot(m.a,m.b));
    });
    if(Math.hypot(x-at[0],y-at[1])>.4) wake();
  }
  const wake = () => { if(!calm.matches) frame ||= requestAnimationFrame(light); };
  const start = () => { root.classList.toggle("lamplit",!calm.matches); wake(); };
  addEventListener("pointermove",e=>{ if(e.pointerType==="mouse"){ pointer = [e.clientX,e.clientY]; wake(); } },{passive:true});
  addEventListener("scroll",wake,{passive:true,capture:true}); /* the timeline scrolls inside its own box */
  addEventListener("resize",wake);
  calm.addEventListener("change",start);
  const lit = new Map([...drawings,...surfaces].map(o=>[o.box,o]));
  const watch = new IntersectionObserver(es=>{ es.forEach(e=>seen[e.isIntersecting?"add":"delete"](lit.get(e.target))); wake(); });
  lit.forEach((_,box)=>watch.observe(box));
  start();
}
