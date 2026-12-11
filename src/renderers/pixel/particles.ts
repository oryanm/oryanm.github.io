import { scene, toScreen, WORLD, type Environment } from '../../garden';
import { bleed } from './art.generated';

// One Canvas2D overlay at half resolution (1 canvas px = 2 world px). It overhangs the world box as far as the ground
// does, so weather falls over the whole visible map.
type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; seed: number };

export const PARTICLES = { w: (WORLD.w + 2 * bleed.x) / 2, h: (WORLD.h + 2 * bleed.y) / 2 } as const;
const FPS = 24;
const W = PARTICLES.w;
const H = PARTICLES.h;
const canvasAt = (p: { x: number; y: number }) => ({ x: (p.x + bleed.x) / 2, y: (p.y + bleed.y) / 2 });

const fire = (() => {
  const p = canvasAt(toScreen(scene.features.bonfire.dock));
  return { x: p.x, y: p.y - 14 };
})();

export function startParticles(canvas: HTMLCanvasElement, reduced: () => boolean) {
  const ctx = canvas.getContext('2d')!;
  let env: Environment | undefined;
  let weather: P[] = [];
  let embers: P[] = [];
  let bolt: { pts: [number, number][]; ttl: number } | undefined;
  let raf = 0;
  let last = 0;
  let t = 0;

  const rnd = (a: number, b: number) => a + Math.random() * (b - a);

  function spawnWeather(e: Environment): P[] {
    const { kind, intensity, wind } = e.particles;
    const n = kind === 'rain' ? Math.round(120 + intensity * 260) : kind === 'snow' ? Math.round(90 + intensity * 200) : kind === 'fireflies' ? 34 : kind === 'leaves' ? 24 : 0;
    return Array.from({ length: n }, (_, i) => fresh(kind, wind, i, true));
  }

  function fresh(kind: string, wind: number, seed: number, scatter: boolean): P {
    if (kind === 'fireflies') {
      const u = rnd(-1.5, scene.world.size + 1.5);
      const v = rnd(-1.5, scene.world.size + 1.5);
      const p = canvasAt(toScreen({ u, v }));
      return { x: p.x, y: p.y - rnd(4, 20), vx: 0, vy: 0, life: 0, max: 0, seed };
    }
    const y = scatter ? rnd(-H * 0.2, H) : rnd(-40, -4);
    if (kind === 'rain') return { x: rnd(-60, W), y, vx: 1 + wind * 5, vy: rnd(8, 11), life: 0, max: rnd(H * 0.35, H * 1.05), seed };
    if (kind === 'snow') return { x: rnd(-40, W), y, vx: wind * 1.5, vy: rnd(0.5, 1.3), life: 0, max: H + 10, seed };
    return { x: rnd(-40, W), y: rnd(0, H), vx: 1.5 + wind * 3, vy: rnd(0.2, 0.8), life: 0, max: H, seed };
  }

  function step() {
    t++;
    const e = env!;
    const kind = e.particles.kind;
    for (let i = 0; i < weather.length; i++) {
      const p = weather[i]!;
      if (kind === 'fireflies') continue;
      if (kind === 'rain' && p.y >= p.max) {
        p.life++;
        if (p.life > 3) weather[i] = fresh(kind, e.particles.wind, p.seed, false);
        continue;
      }
      p.x += p.vx + (kind === 'snow' ? Math.sin((t + p.seed * 13) * 0.07) * 0.4 : 0);
      p.y += p.vy;
      if (p.y > p.max || p.x > W + 20) weather[i] = fresh(kind, e.particles.wind, p.seed, false);
    }
    if (embers.length < 16 && Math.random() < 0.5) embers.push({ x: fire.x + rnd(-4, 4), y: fire.y + rnd(-2, 4), vx: rnd(-0.3, 0.3), vy: rnd(-1.1, -0.5), life: 0, max: rnd(25, 55), seed: t });
    embers = embers.filter((p) => {
      p.life++;
      p.x += p.vx + Math.sin((p.life + p.seed) * 0.3) * 0.25 + e.particles.wind * 0.4;
      p.y += p.vy;
      return p.life < p.max;
    });
    if (bolt && --bolt.ttl <= 0) bolt = undefined;
  }

  function draw() {
    const e = env!;
    ctx.clearRect(0, 0, W, H);
    const dim = 1 - e.light.darkness * 0.55;
    const kind = e.particles.kind;
    for (const p of weather) {
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (kind === 'rain') {
        if (p.y >= p.max) {
          ctx.fillStyle = `rgba(224,236,250,${0.75 * dim})`;
          ctx.fillRect(x - 1 - (p.life > 1 ? 1 : 0), y - 1, 1, 1);
          ctx.fillRect(x + 1 + (p.life > 1 ? 1 : 0), y - 1, 1, 1);
          continue;
        }
        ctx.fillStyle = `rgba(206,222,244,${0.7 * dim})`;
        const slant = p.vx / p.vy;
        for (let k = 0; k < 6; k++) ctx.fillRect(Math.round(x - slant * k), y - k, 1, 1);
      } else if (kind === 'snow') {
        ctx.fillStyle = `rgba(250,252,255,${0.9 * dim + 0.1})`;
        const s = p.seed % 4 === 0 ? 2 : 1;
        ctx.fillRect(x, y, s, s);
      } else if (kind === 'fireflies') {
        const glow = Math.max(0, Math.sin(t * 0.09 + p.seed * 1.7));
        if (glow < 0.15) continue;
        const fx = Math.round(p.x + Math.sin(t * 0.021 + p.seed) * 9 + Math.sin(t * 0.05 + p.seed * 3) * 3);
        const fy = Math.round(p.y + Math.cos(t * 0.017 + p.seed * 2) * 6);
        ctx.fillStyle = `rgba(214,255,120,${0.35 * glow})`;
        ctx.fillRect(fx - 1, fy, 3, 1);
        ctx.fillRect(fx, fy - 1, 1, 3);
        ctx.fillStyle = `rgba(250,255,190,${glow})`;
        ctx.fillRect(fx, fy, 1, 1);
      } else if (kind === 'leaves') {
        ctx.fillStyle = p.seed % 2 ? '#93a061' : '#6c7a45';
        ctx.fillRect(x, y + Math.round(Math.sin((t + p.seed * 7) * 0.12) * 2), 2, 1);
      }
    }
    for (const p of embers) {
      const k = p.life / p.max;
      ctx.fillStyle = k < 0.35 ? '#ffd75e' : k < 0.7 ? '#ff8a2a' : '#c23a17';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    if (bolt) {
      ctx.fillStyle = 'rgba(170,190,255,0.6)';
      for (const [x, y] of bolt.pts) ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillStyle = '#ffffff';
      for (const [x, y] of bolt.pts) ctx.fillRect(x, y, 1, 1);
    }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / FPS) return;
    last = now;
    step();
    draw();
  }

  function run() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!env || reduced() || document.visibilityState !== 'visible') {
      ctx.clearRect(0, 0, W, H);
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  const onVisible = () => run();
  document.addEventListener('visibilitychange', onVisible);
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', run);

  return {
    set(e: Environment) {
      const changed = !env || env.particles.kind !== e.particles.kind || env.particles.intensity !== e.particles.intensity;
      env = e;
      if (changed) weather = spawnWeather(e);
      run();
    },
    bolt() {
      let x = canvasAt({ x: rnd(0.2, 0.8) * WORLD.w, y: 0 }).x;
      let y = 0;
      const pts: [number, number][] = [];
      const end = canvasAt({ x: 0, y: rnd(180, 300) }).y;
      while (y < end) {
        pts.push([Math.round(x), y]);
        y++;
        if (Math.random() < 0.35) x += Math.random() < 0.5 ? -1 : 1;
        if (Math.random() < 0.06) x += rnd(-4, 4);
      }
      bolt = { pts, ttl: 4 };
    },
    stop() {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisible);
      mq.removeEventListener('change', run);
    },
  };
}
