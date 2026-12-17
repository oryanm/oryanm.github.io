import {
  openSession,
  pictureOf,
  scene,
  setUV,
  targetAt,
  toGrid,
  toScreen,
  watchEnvironment,
  whereIs,
  WORLD,
  type Environment,
  type ObjectId,
  type Outcome,
  type Snapshot,
  type UV,
} from '../../garden';
import { dissolve } from './dissolve';
import { keepMiddle } from './pan';
import { art, clipStyle, keyStops, poseIn, shine, sortAhead } from './markup';
import { startParticles } from './particles';
import { startWildlife } from './wildlife';

const DRAG_PX = 6;
const EFFECT_MIN_MS = 1600;

type Effect = { clip: string; at?: UV; until: number };

function mix(a: string, b: string, t: number): [number, number, number] {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return pa.map((x, i) => Math.round(x + (pb[i]! - x) * t)) as [number, number, number];
}

// How the environment reads on screen: the light map's ambient colour, how much the lamps shine, and the weather layers.
function look(env: Environment) {
  const dark = env.light.darkness;
  const strength = env.phase === 'day' ? 0.12 : env.phase === 'night' ? 1 : 0.75;
  let [r, g, b] = mix('#ffffff', env.light.ambient, strength);
  const grey = env.weather === 'storm' ? 0.45 : env.weather === 'rain' ? 0.42 : env.weather === 'fog' ? 0.2 : env.light.cloud * 0.15;
  [r, g, b] = [r, g, b].map((c, i) => c + ([168, 176, 196][i]! - c) * grey) as [number, number, number];
  const night = Math.max(0, Math.min(1, (dark - 0.15) / 0.55));
  // the ambient colour carries the dark: night is a deep slate blue the lamps' warm pools read against, not black
  const bright = 1 - dark * 0.18 - (env.weather === 'storm' ? 0.12 : env.weather === 'rain' ? 0.1 : 0);
  const tint = `rgb(${Math.round(r * bright)} ${Math.round(g * bright)} ${Math.round(b * bright)})`;
  return {
    tint,
    night,
    cloud: env.weather === 'clear' ? 0 : Math.min(0.9, 0.3 + env.light.cloud * 0.6),
    fog: (env.weather === 'fog' ? 0.7 : env.weather === 'rain' || env.weather === 'storm' ? 0.1 : 0) * (1 - dark * 0.6),
  };
}

export function mountPixelGarden(root: HTMLElement): () => void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pieces = new Map<ObjectId, HTMLElement>();
  const lamps = new Map<ObjectId, HTMLElement[]>();
  for (const o of scene.objects) {
    pieces.set(o.id, root.querySelector<HTMLElement>(`.object[data-object="${o.id}"]`)!);
    lamps.set(o.id, [...root.querySelectorAll<HTMLElement>(`.lamp[data-object="${o.id}"]`)]);
  }
  const announce = document.querySelector<HTMLElement>('[data-announce]');
  const toast = document.querySelector<HTMLElement>('[data-toast]');
  const hud = document.querySelector<HTMLElement>('[data-hud]');

  let env: Environment | undefined;
  let snapshot: Snapshot;
  const effects = new Map<ObjectId, Effect>();
  const shown = new Map<HTMLElement, string>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  };

  // Swap a piece's strip to `picture`, the clip as it is dressed, and set how brightly its lamps shine in that clip;
  // `iter` limits a one-shot clip to that many plays.
  function play(el: HTMLElement, sprite: keyof typeof art, clip: string, iter: number | undefined, lit: readonly HTMLElement[], picture = clip) {
    const spr = el.querySelector<HTMLElement>('.spr')!;
    spr.setAttribute('style', clipStyle(art[sprite], picture) + (iter ? `;--iter:${iter}` : ''));
    spr.style.animation = 'none';
    void spr.offsetWidth;
    spr.style.animation = '';
    const hit = el.querySelector<HTMLElement>('.hit');
    if (hit) hit.style.clipPath = art[sprite].clips[picture]?.hull ?? art[sprite].hull;
    el.style.setProperty('--sort', String(sortAhead(sprite, clip)));
    // Move the entire radio (including its hit area) behind the fire, clear of
    // Hermes on the left. Its tune frames already shift the set by (-34, -10).
    const tuning = sprite === 'radio' && clip === 'tune';
    if (sprite === 'radio') {
      el.style.left = tuning ? '34px' : '';
      el.style.top = tuning ? '-41px' : '';
    }
    // Hermes, hit area included, warms to the fire's left and a little in front of it. Its lamp moves to the
    // helmet, 3px left of and 2px above where it sits standing.
    const warming = sprite === 'automaton' && clip === 'warm';
    if (sprite === 'automaton') {
      el.style.left = warming ? '-55px' : '';
      el.style.top = warming ? '17px' : '';
    }
    // The warm frames put his boots 31px right and 14px below the fire's centre.
    // Move him and his hit area clear of the stones, opposite Hermes.
    // The gaze frames put them in the same place. At the door he stands by its right jamb, clear of the view.
    if (sprite === 'man') {
      el.style.left = clip === 'warm' ? '24px' : clip === 'gaze' ? '-9px' : '';
      el.style.top = clip === 'warm' || clip === 'gaze' ? '3px' : '';
    }
    for (const l of lit) {
      l.style.setProperty('--k', String(shine(sprite, clip)));
      if (sprite === 'radio') {
        l.style.left = '9px';
        l.style.top = tuning ? '-51px' : '';
      }
      if (sprite === 'automaton') {
        l.style.left = warming ? '-58px' : '';
        l.style.top = warming ? '15px' : '';
      }
    }
    shown.set(el, picture);
  }
  const lampsOf = (id: ObjectId) => lamps.get(id)!;

  const iterationsFor = (sprite: keyof typeof art, clip: string) => {
    const c = art[sprite].clips[clip]!;
    return Math.max(1, Math.round(EFFECT_MIN_MS / (c.frames * c.frameMs)));
  };

  function render(s: Snapshot, outcome?: Outcome) {
    snapshot = s;
    if (outcome) startOutcome(outcome);
    const now = performance.now();
    for (const o of scene.objects) {
      const el = pieces.get(o.id)!;
      const fx = effects.get(o.id);
      const live = fx && fx.until > now ? fx : undefined;
      const at = live?.at ?? whereIs(scene, s, o.id);
      setUV(el, at);
      for (const lamp of lamps.get(o.id)!) setUV(lamp, at);
      const p = s.layout[o.id];
      const on = p.kind === 'docked' ? p.feature : undefined;
      // Docked on a feature lying along v, an object is mirrored with it.
      el.classList.toggle('mirror', !!on && scene.features[on].axis === 'v');
      // On the tree house the door, and the man with it, stand on the forward roots, clear of the cabin's railing.
      const stand = p.kind === 'with' ? s.layout[p.object] : p;
      el.style.marginTop = stand.kind === 'docked' && stand.feature === 'treeHouse' ? '6px' : '';
      const lifted = s.gesture.kind === 'moving' ? s.gesture.object : undefined;
      // A dragged host carries its guest, over everything it passes.
      el.classList.toggle('carried', p.kind === 'with' && p.object === lifted);
      const clip = live?.clip ?? poseIn(s.layout, o.id, lifted);
      if (o.sprite === 'man') root.classList.toggle('napping', clip === 'nap');
      const picture = pictureOf(o, clip, env?.weather);
      if (shown.get(el) !== picture) play(el, o.sprite, clip, live ? iterationsFor(o.sprite, clip) : undefined, lampsOf(o.id), picture);
    }
  }

  let lastDrop: UV | undefined;

  function startOutcome(o: Outcome) {
    say(o.message);
    const obj = scene.byId.get(o.object)!;
    if (o.feature && o.featureReaction !== 'none') {
      const fid = o.feature;
      const sprite = scene.features[fid].sprite;
      // a feature drawn in parts plays on every part, so they stay one picture
      const els = [...root.querySelectorAll<HTMLElement>(`[data-feature="${fid}"]`)];
      const lit = [...root.querySelectorAll<HTMLElement>(`[data-feature-lamp="${fid}"]`)];
      const iter = iterationsFor(sprite, o.featureReaction);
      for (const el of els) play(el, sprite, o.featureReaction, iter, lit);
      const c = art[sprite].clips[o.featureReaction]!;
      later(iter * c.frames * c.frameMs, () => els.forEach((el) => play(el, sprite, 'idle', undefined, lit)));
    }
    if (!o.clip) return;
    const restsThere = o.placement.kind === 'with' || (o.placement.kind === 'docked' && o.placement.feature === o.feature);
    if (restsThere) return; // render() shows the resting pose, which is this clip on loop
    const iter = iterationsFor(obj.sprite, o.clip);
    const c = art[obj.sprite].clips[o.clip]!;
    const ms = iter * c.frames * c.frameMs;
    // a "return" drop plays where it landed, then hops home
    const at = isReturn(o) ? (lastDrop ?? (o.feature ? scene.features[o.feature].dock : undefined)) : undefined;
    effects.set(o.object, { clip: o.clip, at, until: performance.now() + ms });
    later(ms + 20, () => {
      effects.delete(o.object);
      const moving = [pieces.get(o.object)!, ...lampsOf(o.object)];
      const followed = at && inWindow(o.object);
      for (const m of moving) m.classList.add('returning');
      render(snapshot);
      later(500, () => {
        for (const m of moving) m.classList.remove('returning');
        if (followed) follow(o.object);
      });
    });
  }

  function inWindow(id: ObjectId) {
    const r = pieces.get(id)!.getBoundingClientRect();
    return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  }

  // Scrolls the whole of an object with the keyboard's focus into the window. The browser leaves one that is partly in.
  function follow(id: ObjectId) {
    const a = pieces.get(id)!;
    if (a.matches(':focus-visible')) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  const isReturn = (o: Outcome) => {
    const rule = o.feature ? scene.byId.get(o.object)?.interactions[o.feature] : undefined;
    return rule?.settle === 'return';
  };

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function say(message: string) {
    if (announce) announce.textContent = message;
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  const session = openSession(scene, render);
  snapshot = session.read();
  if (!snapshot.persistent) say("Storage is unavailable, so changes won't be saved.");
  render(snapshot);

  // The page holds the stage hidden (.garden-hold) so the first thing seen is the scene as it is now, whole. Reading the
  // layout makes the browser request the images this reading needs before `load` can fire without them. The scene opens
  // with the dissolve, unless the page's 10 s cap has shown it already or a sub-page is cross-fading into it.
  function showWhenLoaded() {
    const html = document.documentElement;
    const show = () => {
      if (html.classList.contains('garden-hold') && !reduced.matches && !crossFading()) dissolve(root.closest<HTMLElement>('.stage')!);
      html.classList.remove('garden-hold');
    };
    void root.offsetWidth;
    if (document.readyState === 'complete') show();
    else addEventListener('load', show, { once: true });
  }

  // :active-view-transition is newer than view transitions themselves, and matches() throws on a selector it does not know.
  function crossFading() {
    try {
      return document.documentElement.matches(':active-view-transition');
    } catch {
      return false;
    }
  }

  // Environment → CSS variables and data attributes; particles follow it.
  const particles = startParticles(root.querySelector('canvas')!, () => reduced.matches);
  const wildlife = startWildlife(root, { reduced });
  const flash = root.querySelector<HTMLElement>('.flash')!;
  let lightning: ReturnType<typeof setTimeout> | undefined;
  function strike() {
    if (!env?.lightning) return;
    if (!reduced.matches && document.visibilityState === 'visible') {
      // a double flicker, timed in JS so it ends even when CSS animations are throttled
      [0.5, 0.08, 0.35, 0].forEach((k, i) => later(i * 70, () => flash.style.setProperty('--flash', String(k))));
      particles.bolt();
    }
    lightning = setTimeout(strike, 3500 + Math.random() * 6000);
  }
  const stopEnv = watchEnvironment((e) => {
    const was = env;
    env = e;
    render(snapshot); // the weather picks what the man wears
    const l = look(e);
    root.dataset.phase = e.phase;
    root.dataset.weather = e.weather;
    root.style.setProperty('--tint', l.tint);
    root.style.setProperty('--night', l.night.toFixed(3));
    root.style.setProperty('--cloud', l.cloud.toFixed(3));
    root.style.setProperty('--fog-k', l.fog.toFixed(3));
    particles.set(e);
    if (hud) hud.textContent = `${e.place.label} · ${e.clock} · ${e.phase} · ${e.weather}${e.source === 'debug' ? ' (debug)' : ''}`;
    if (e.lightning && !was?.lightning) lightning = setTimeout(strike, 1800);
    // the first reading applies instantly; later changes (dusk falling) ease in
    if (!was) {
      requestAnimationFrame(() => root.classList.add('env-live'));
      showWhenLoaded();
    }
  });

  // Pointer: a press under 6 px is a click (only links navigate); past that it is a drag.
  type Press = { id: ObjectId; pointer: number; x: number; y: number; grab: { x: number; y: number }; dragging: boolean };
  let press: Press | undefined;
  let swallowClick = false;
  let target: string | undefined;

  const toWorld = (cx: number, cy: number) => {
    const r = root.getBoundingClientRect();
    const k = r.width / WORLD.w;
    return { x: (cx - r.left) / k, y: (cy - r.top) / k };
  };
  const footAt = (p: Press, cx: number, cy: number): UV => {
    const w = toWorld(cx, cy);
    return toGrid({ x: w.x - p.grab.x, y: w.y - p.grab.y });
  };
  // A bench draws as several slices, so a feature may have more than one element.
  const highlight = (id: ObjectId, at?: UV) => {
    const t = at && targetAt(scene, snapshot.layout, id, at);
    const next = t && (t.kind === 'object' ? `.object[data-object="${t.id}"]` : `[data-feature="${t.id}"]`);
    if (next === target) return;
    root.querySelectorAll('.target').forEach((el) => el.classList.remove('target'));
    if (next) root.querySelectorAll(next).forEach((el) => el.classList.add('target'));
    target = next;
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const a = (e.target as Element).closest<HTMLElement>('.object[data-object]');
    if (!a) return;
    const id = a.dataset.object as ObjectId;
    const foot = toScreen(whereIs(scene, snapshot, id));
    const w = toWorld(e.clientX, e.clientY);
    press = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, grab: { x: w.x - foot.x, y: w.y - foot.y }, dragging: false };
    a.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.pointer) return;
    if (!press.dragging) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return;
      press.dragging = true;
      effects.delete(press.id);
      pieces.get(press.id)!.classList.add('dragging');
      session.send({ type: 'begin', object: press.id });
    }
    const at = footAt(press, e.clientX, e.clientY);
    lastDrop = at;
    highlight(press.id, at);
    session.send({ type: 'preview', at });
  };
  const onUp = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.pointer) return;
    const p = press;
    press = undefined;
    if (!p.dragging) return;
    swallowClick = true;
    pieces.get(p.id)!.classList.remove('dragging');
    highlight(p.id);
    lastDrop = footAt(p, e.clientX, e.clientY);
    if (env) session.send({ type: 'finish', at: lastDrop, env });
    else session.send({ type: 'cancel' });
    lastDrop = undefined;
  };
  const onCancel = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.pointer) return;
    if (press.dragging) {
      pieces.get(press.id)!.classList.remove('dragging');
      session.send({ type: 'cancel' });
    }
    highlight(press.id);
    press = undefined;
  };
  const onClick = (e: MouseEvent) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    const a = (e.target as Element).closest?.<HTMLElement>('.object[data-object]');
    if (!a || !env) return;
    const id = a.dataset.object as ObjectId;
    const to = /^[1-9]$/.test(e.key) ? keyStops(id)[Number(e.key) - 1] : undefined;
    if (e.key === '0') session.send({ type: 'reset', object: id });
    else if (to) session.send({ type: 'arrange', object: id, to, env });
    else return;
    follow(id);
  };
  const onFocus = (e: FocusEvent) => {
    const a = (e.target as Element).closest<HTMLElement>('.object[data-object]');
    if (a) follow(a.dataset.object as ObjectId);
  };
  const onDragStart = (e: DragEvent) => e.preventDefault();
  const onVisible = () => {
    if (document.visibilityState === 'visible') render(session.read());
  };

  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', onClick, true);
  root.addEventListener('keydown', onKey);
  root.addEventListener('focusin', onFocus);
  root.addEventListener('dragstart', onDragStart);
  document.addEventListener('visibilitychange', onVisible);
  const stopPan = keepMiddle(root.closest<HTMLElement>('.pan')!);

  return () => {
    stopPan();
    stopEnv();
    session.dispose();
    particles.stop();
    wildlife.stop();
    clearTimeout(lightning);
    clearTimeout(toastTimer);
    for (const t of timers) clearTimeout(t);
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerup', onUp);
    root.removeEventListener('pointercancel', onCancel);
    root.removeEventListener('click', onClick, true);
    root.removeEventListener('keydown', onKey);
    root.removeEventListener('focusin', onFocus);
    root.removeEventListener('dragstart', onDragStart);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
