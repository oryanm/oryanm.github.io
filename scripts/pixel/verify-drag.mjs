// Drives the pixel garden in headless Chrome over the DevTools protocol:
// drags the man into the hammock, reloads to confirm he stays docked between its trees, and clicks an object to confirm
// it navigates.
// It sits the man on each bench and checks the draw order round him, in his t-shirt and in his sweater, and checks he
// dresses for the weather in every pose, also when it turns with the page open.
// At night it checks that an object's lamp follows it and that nothing glows on top of a piece standing in front of the fire.
// Usage: node scripts/pixel/verify-drag.mjs [screenshotDir] [port]   (serve the build first: pnpm astro preview --port 4401)
// Set DEBUG_PORT to run two at once.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const outDir = resolve(process.argv[2] ?? 'screenshots/pixel');
const port = process.argv[3] ?? '4401';
const BASE = `http://localhost:${port}/?time=day&weather=clear`;
const DEBUG_PORT = Number(process.env.DEBUG_PORT ?? 9341);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), 'pixel-verify-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, '--window-size=1920,1080', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

let failures = 0;
function check(ok, label) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failures++;
}

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://localhost:${DEBUG_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('Chrome did not expose a page target');
}

const ws = new WebSocket(await connect());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve: res, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : res(msg.result);
  } else if (msg.method) listeners.forEach((l) => l(msg));
});
const send = (method, params = {}) =>
  new Promise((res, reject) => {
    const id = nextId++;
    pending.set(id, { resolve: res, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const waitFor = (method) => new Promise((res) => listeners.push((m) => m.method === method && res(m)));
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
const navigate = async (url) => {
  const loaded = waitFor('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded;
  await sleep(600);
};
const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(outDir, name), Buffer.from(data, 'base64'));
};
// A 4x close-up of the ground round a tile position.
const crop = async (name, at) => {
  const g = await evaluate(geometry('about', at));
  const clip = { x: g.target.x - 80 * g.k, y: g.target.y - 90 * g.k, width: 160 * g.k, height: 120 * g.k, scale: 4 / g.k };
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip });
  writeFileSync(join(outDir, name), Buffer.from(data, 'base64'));
};

// The man's z-index, and each slice of a bench whose drawn pixels his drawn pixels cover, with its z-index. Reads the
// sprite strips, each piece's place and clip, and its mirroring, from the page.
const drawOrder = (bench) => `(async () => {
  const root = document.querySelector('[data-garden]');
  const rb = root.getBoundingClientRect();
  const k = rb.width / parseFloat(getComputedStyle(root).getPropertyValue('--world-w'));
  const place = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round((b.left - rb.left) / k), y: Math.round((b.top - rb.top) / k), w: Math.round(b.width / k) }; };
  const alpha = async (spr) => {
    const img = new Image();
    img.src = spr.style.getPropertyValue('--img').match(/url\\("?([^")]+)"?\\)/)[1];
    await img.decode();
    const g = new OffscreenCanvas(img.width, img.height).getContext('2d');
    g.drawImage(img, 0, 0);
    return { w: img.width, h: img.height, a: g.getImageData(0, 0, img.width, img.height).data };
  };
  const z = (el) => parseFloat(getComputedStyle(el).zIndex);
  const a = document.querySelector('a[data-object="about"]');
  const m = place(a);
  const strip = await alpha(a.querySelector('.spr'));
  const n = parseFloat(a.querySelector('.spr').style.getPropertyValue('--n'));
  const fw = strip.w / n;
  const drawn = new Set();
  for (let f = 0; f < n; f++)
    for (let y = 0; y < strip.h; y++)
      for (let x = 0; x < fw; x++)
        if (strip.a[(y * strip.w + f * fw + x) * 4 + 3]) drawn.add((m.y + y) * 100000 + m.x + (a.classList.contains('mirror') ? fw - 1 - x : x));
  const covered = [];
  for (const s of document.querySelectorAll('[data-feature="${bench}"]')) {
    const p = place(s);
    const [, right, , left] = s.style.clipPath.match(/inset\\(([^)]+)\\)/)[1].split(/\\s+/).map(parseFloat);
    const log = await alpha(s.querySelector('.spr'));
    let px = 0;
    for (let c = left; c < p.w - right; c++)
      for (let r = 0; r < log.h; r++)
        if (log.a[(r * log.w + (s.classList.contains('mirror') ? log.w - 1 - c : c)) * 4 + 3] && drawn.has((p.y + r) * 100000 + p.x + c)) px++;
    if (px) covered.push({ z: z(s), px });
  }
  return { man: z(a), covered };
})()`;

// The hammock's dock. It draws as three parts: its far tree, its cloth and its near tree, each sorting at its own foot.
const HAMMOCK = { u: 3.5, v: 10 };
// The z-index of each hammock part, told apart by how far along v its foot stands, and of a piece, with where it stands.
const hammockOrder = (id) => `(() => {
  const z = (el) => parseFloat(getComputedStyle(el).zIndex);
  const [far, cloth, near] = [...document.querySelectorAll('[data-feature="hammock"]')].sort((a, b) => parseFloat(a.style.getPropertyValue('--v')) - parseFloat(b.style.getPropertyValue('--v')));
  const p = document.querySelector('a[data-object="${id}"]');
  return { far: z(far), cloth: z(cloth), near: z(near), piece: z(p), at: { u: parseFloat(p.style.getPropertyValue('--u')), v: parseFloat(p.style.getPropertyValue('--v')) } };
})()`;

// Screen point of a tile position, and of an object's foot, in client px.
const geometry = (id, target) => `(() => {
  const root = document.querySelector('[data-garden]');
  const r = root.getBoundingClientRect();
  const css = getComputedStyle(root);
  const n = (name) => parseFloat(css.getPropertyValue(name));
  const k = r.width / n('--world-w');
  const scr = (u, v) => ({ x: r.left + (n('--ox') + ((u - v) * n('--tw')) / 2) * k, y: r.top + (n('--oy') + ((u + v) * n('--th')) / 2) * k });
  const a = document.querySelector('[data-object="${id}"]');
  const u = parseFloat(a.style.getPropertyValue('--u'));
  const v = parseFloat(a.style.getPropertyValue('--v'));
  return { foot: scr(u, v), target: scr(${target.u}, ${target.v}), uv: { u, v }, k };
})()`;
const lampAt = (id) => `(() => {
  const l = document.querySelector('.lamp[data-object="${id}"]');
  const a = document.querySelector('a[data-object="${id}"]');
  return l.style.getPropertyValue('--u') === a.style.getPropertyValue('--u') && l.style.getPropertyValue('--v') === a.style.getPropertyValue('--v');
})()`;

// Press an object `lift` px above its foot, drag it in 20 steps to a tile, run `during` mid-drag, then release.
async function drag(id, to, during = async () => {}, lift = 4) {
  const g = await evaluate(geometry(id, to));
  const grab = { x: g.foot.x, y: g.foot.y - lift * g.k };
  const hitId = await evaluate(`document.elementFromPoint(${grab.x}, ${grab.y})?.closest('[data-object]')?.dataset.object`);
  check(hitId === id, `pointer lands on ${id}'s hit area (got ${hitId})`);
  await mouse('mouseMoved', grab.x, grab.y);
  await mouse('mousePressed', grab.x, grab.y, 1);
  const end = { x: g.target.x + (grab.x - g.foot.x), y: g.target.y + (grab.y - g.foot.y) };
  for (let i = 1; i <= 20; i++) {
    await mouse('mouseMoved', grab.x + ((end.x - grab.x) * i) / 20, grab.y + ((end.y - grab.y) * i) / 20, 1);
    await sleep(16);
  }
  await during();
  await mouse('mouseReleased', end.x, end.y, 1);
  await sleep(900);
}

try {
  mkdirSync(outDir, { recursive: true });
  await send('Page.enable');
  await send('Runtime.enable');
  await navigate(BASE);
  await evaluate('localStorage.clear()');
  await navigate(BASE);

  // 0. The stage is held shut while the page loads. Once loaded it opens until even its corner is inside the clip.
  await sleep(400);
  const cornerShown = `!!document.elementFromPoint(innerWidth - 4, 4)?.closest('.stage')`;
  const shown = await evaluate(`!document.documentElement.classList.contains('garden-hold') && ${cornerShown}`);
  check(shown, 'the stage has opened to its corners once the page has loaded');
  // The opening must not replay when the window grows.
  await send('Emulation.setDeviceMetricsOverride', { width: 2400, height: 1400, deviceScaleFactor: 1, mobile: false });
  await sleep(60);
  check(await evaluate(cornerShown), 'the stage is still open to its corners right after the window grows');
  await send('Emulation.clearDeviceMetricsOverride');
  await sleep(300);

  // 1. Drag the man (About me) onto the hammock. He starts in the tent, so stand him on open ground first.
  await evaluate(`localStorage.setItem('garden:v2:about', JSON.stringify({ kind: 'ground', at: { u: 13, v: 21 } }))`);
  await navigate(BASE);
  await drag('about', HAMMOCK, async () => {
    const lit = await evaluate(`[...document.querySelectorAll('[data-feature="hammock"]')].map((p) => p.classList.contains('target'))`);
    check(lit.length === 3 && lit.every(Boolean), `every part of the hammock highlights as the drop target mid-drag (${lit.filter(Boolean).length} of ${lit.length})`);
  });
  const stored = await evaluate(`localStorage.getItem('garden:v2:about')`);
  check(stored === JSON.stringify({ kind: 'docked', feature: 'hammock' }), `the man is stored docked in the hammock (${stored})`);
  const toast = await evaluate(`document.querySelector('[data-announce]').textContent`);
  check(toast === 'A nap in the hammock.', `drop announces its message ("${toast}")`);
  const clip = await evaluate(`document.querySelector('[data-object="about"] .spr').style.getPropertyValue('--img')`);
  check(clip.includes('man-nap.png'), `the man naps in the hammock (${clip})`);
  const swaying = await evaluate(`[...document.querySelectorAll('[data-feature="hammock"] .spr')].map((s) => s.style.getPropertyValue('--img'))`);
  check(swaying.length === 3 && swaying.every((img) => img.includes('hammock-sway')), `every part of the hammock sways together on the drop (${swaying.length} parts)`);
  check((await evaluate('location.pathname')) === '/', 'a drag past 6 px does not navigate');
  await shot('drag-man-hammock.png');

  // 2. Reload: the pre-paint script and the session keep him docked, and he sorts between the hammock's trees.
  await navigate(BASE);
  const after = await evaluate(geometry('about', HAMMOCK));
  check(Math.abs(after.uv.u - HAMMOCK.u) < 1e-6 && Math.abs(after.uv.v - HAMMOCK.v) < 1e-6, `the man is still in the hammock after reload (${JSON.stringify(after.uv)})`);
  const clipAfter = await evaluate(`document.querySelector('[data-object="about"] .spr').style.getPropertyValue('--img')`);
  check(clipAfter.includes('man-nap.png'), 'the man naps on after reload');
  const nap = await evaluate(hammockOrder('about'));
  check(nap.far < nap.piece && nap.cloth < nap.piece && nap.piece < nap.near, `the man draws over the far tree and the cloth and under the near tree (${JSON.stringify(nap)})`);
  await shot('reload-man-docked.png');
  // A piece stood beside a tree sorts against it as against any tree: in front of it nearer the viewer, behind it further off.
  for (const [where, at, tree, ahead] of [
    ['in front of the far tree', { u: 4.4, v: 8.25 }, 'far', true],
    ['behind the far tree', { u: 2.6, v: 8.25 }, 'far', false],
    ['in front of the near tree', { u: 4.4, v: 11.75 }, 'near', true],
    ['behind the near tree', { u: 2.6, v: 11.75 }, 'near', false],
  ]) {
    await evaluate(`localStorage.setItem('garden:v2:pihole', JSON.stringify({ kind: 'ground', at: ${JSON.stringify(at)} }))`);
    await navigate(BASE);
    const o = await evaluate(hammockOrder('pihole'));
    const there = Math.abs(o.at.u - at.u) < 1e-6 && Math.abs(o.at.v - at.v) < 1e-6;
    check(there && (ahead ? o.piece > o[tree] : o.piece < o[tree]), `the stump set ${where} sorts ${ahead ? 'over' : 'under'} it (${JSON.stringify(o)})`);
  }
  await evaluate(`localStorage.removeItem('garden:v2:pihole')`);

  // 3. Click the radio without moving: the link navigates.
  const r = await evaluate(geometry('stalker', { u: 0, v: 0 }));
  const p = { x: r.foot.x, y: r.foot.y - 10 * r.k };
  await mouse('mouseMoved', p.x, p.y);
  const nav = waitFor('Page.frameNavigated');
  await mouse('mousePressed', p.x, p.y, 1);
  await mouse('mouseReleased', p.x, p.y, 1);
  const done = await Promise.race([nav, sleep(4000).then(() => null)]);
  await sleep(400);
  const path = await evaluate('location.pathname');
  check(done !== null && path === '/stalker/', `clicking the radio navigates (now at ${path})`);

  // 4. Every docking pose at once, by day and by night, for eyeballing.
  const docks = { about: 'bonfire', hermes: 'bonfire', links: 'treeHouse', stalker: 'bonfire' };
  for (const [time, file] of [['day', 'docked-day.png'], ['night', 'docked-night.png']]) {
    const url = `http://localhost:${port}/?time=${time}&weather=clear`;
    await navigate(url);
    await evaluate(`(${JSON.stringify(docks)}) && Object.entries(${JSON.stringify(docks)}).forEach(([id, f]) => localStorage.setItem('garden:v2:' + id, JSON.stringify({ kind: 'docked', feature: f })))`);
    await navigate(url);
    await shot(file);
  }
  await evaluate(`localStorage.setItem('garden:v2:about', JSON.stringify({ kind: 'docked', feature: 'hammock' }))`);
  await navigate(`http://localhost:${port}/?time=day&weather=clear`);
  await shot('docked-nap.png');

  // The tent docks the man only at night: dropped there by day he lands beside it, by night he turns in.
  const tentDock = { u: 12, v: 6 };
  for (const time of ['day', 'night']) {
    const url = `http://localhost:${port}/?time=${time}&weather=clear`;
    await navigate(url);
    // He starts in the tent, so stand him on open ground first.
    await evaluate(`localStorage.clear(); localStorage.setItem('garden:v2:about', JSON.stringify({ kind: 'ground', at: { u: 13, v: 21 } }))`);
    await navigate(url);
    await drag('about', tentDock);
    const tentStored = await evaluate(`localStorage.getItem('garden:v2:about')`);
    // The tent is his home, so docking there clears the saved spot he was seeded with.
    const docked = tentStored === null;
    check(time === 'night' ? docked : !docked && JSON.parse(tentStored ?? '{}').kind === 'ground', `by ${time} the man ${time === 'night' ? 'docks on' : 'lands beside'} the tent (${tentStored})`);
  }
  const manImg = () => evaluate(`document.querySelector('[data-object="about"] .spr').style.getPropertyValue('--img')`);
  check((await manImg()).includes('man-sleep.png'), 'the man sleeps in the tent at night');
  await navigate(`http://localhost:${port}/?time=night&weather=clear`);
  check((await manImg()).includes('man-sleep.png'), 'the man is still asleep in the tent after a reload');
  await shot('docked-sleep.png');

  // He dresses for the weather: a sweater picture of each pose when it turns, but the tent shows only his boots.
  const poses = [
    ['standing', 'day', { kind: 'ground', at: { u: 13, v: 21 } }, 'idle'],
    ['on the left bench', 'day', { kind: 'docked', feature: 'benchLeft' }, 'sit'],
    ['on the right bench', 'day', { kind: 'docked', feature: 'benchRight' }, 'sit'],
    ['in the hammock', 'day', { kind: 'docked', feature: 'hammock' }, 'nap'],
    ['at the fire', 'night', { kind: 'docked', feature: 'bonfire' }, 'warm'],
    ['in the tent', 'night', null, 'sleep'],
  ];
  for (const weather of ['clear', 'rain']) {
    for (const [where, time, placement, clip] of poses) {
      const url = `http://localhost:${port}/?time=${time}&weather=${weather}`;
      await navigate(url);
      await evaluate(`localStorage.clear(); ${placement ? `localStorage.setItem('garden:v2:about', ${JSON.stringify(JSON.stringify(placement))})` : ''}`);
      await navigate(url);
      const want = `man-${clip}${weather === 'rain' && clip !== 'sleep' ? 'Sweater' : ''}.png`;
      const img = await manImg();
      check(img.includes(want), `in ${weather} weather the man ${where} shows ${want} (${img})`);
      if (clip === 'idle') await crop(`stand-${weather}.png`, placement.at);
    }
  }

  // The weather turning while the page is open redresses him without a reload. Only ?weather= can force the weather,
  // and it is read once on load, so the change comes the live way: Open-Meteo's answer, held back and then sent as rain.
  // Hold every forecast request from here on, so no real answer lands in the cache.
  await send('Fetch.enable', { patterns: [{ urlPattern: '*api.open-meteo.com*' }] });
  await navigate(`http://localhost:${port}/?time=day`);
  await evaluate(`localStorage.clear(); localStorage.setItem('garden:v2:about', JSON.stringify({ kind: 'ground', at: { u: 13, v: 21 } }))`);
  const forecast = waitFor('Fetch.requestPaused');
  await navigate(`http://localhost:${port}/?time=day`);
  const { params: asked } = await forecast;
  const held = { img: await manImg(), weather: await evaluate(`document.querySelector('[data-garden]').dataset.weather`) };
  const rain = { current: { weather_code: 63, cloud_cover: 90, precipitation: 2, wind_speed_10m: 10, temperature_2m: 8 }, daily: { sunrise: ['2026-12-09T07:00'], sunset: ['2026-12-09T17:00'] } };
  await send('Fetch.fulfillRequest', {
    requestId: asked.requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
    body: Buffer.from(JSON.stringify(rain)).toString('base64'),
  });
  await sleep(500);
  const answered = { img: await manImg(), weather: await evaluate(`document.querySelector('[data-garden]').dataset.weather`) };
  await send('Fetch.disable');
  check(held.weather === 'clear' && held.img.includes('man-idle.png') && answered.weather === 'rain' && answered.img.includes('man-idleSweater.png'), `rain arriving while the page is open puts his sweater on (${JSON.stringify({ held, answered })})`);
  await evaluate('localStorage.clear()');

  // The man sits on either bench at any hour, mirrored on the one lying along v. Each bench is drawn as slices that
  // sort separately: he must draw over every slice his pixels cover, and a piece set just in front of the bench must
  // still draw over him. In his sweater too.
  const benches = { benchLeft: { at: { u: 10.2, v: 12.9 }, front: { u: 10.451, v: 12.9 }, mirror: true }, benchRight: { at: { u: 12.9, v: 10.2 }, front: { u: 12.9, v: 10.451 }, mirror: false } };
  for (const [weather, bench, b] of ['clear', 'rain'].flatMap((w) => Object.entries(benches).map(([bench, b]) => [w, bench, b]))) {
    const url = `http://localhost:${port}/?time=day&weather=${weather}`;
    const dressed = (clip) => `man-${clip}${weather === 'rain' ? 'Sweater' : ''}.png`;
    const as = (name) => (weather === 'clear' ? name : name.replace('.png', `-${weather}.png`));
    await navigate(url);
    await evaluate(`localStorage.clear(); localStorage.setItem('garden:v2:about', JSON.stringify({ kind: 'ground', at: { u: 13, v: 21 } }))`);
    await navigate(url);
    await drag('about', b.at, async () => {
      const lit = await evaluate(`[...document.querySelectorAll('[data-feature="${bench}"]')].map((s) => s.classList.contains('target'))`);
      check(lit.length === 8 && lit.every(Boolean), `every slice of the ${bench} highlights mid-drag in ${weather} weather (${lit.filter(Boolean).length} of ${lit.length})`);
      await crop(as(`sit-highlight-${bench}.png`), b.at);
    });
    const stored = await evaluate(`localStorage.getItem('garden:v2:about')`);
    check(stored === JSON.stringify({ kind: 'docked', feature: bench }), `the man is stored sitting on the ${bench} in ${weather} weather (${stored})`);
    const pose = () => evaluate(`(() => { const a = document.querySelector('a[data-object="about"]'); return { img: a.querySelector('.spr').style.getPropertyValue('--img'), mirror: a.classList.contains('mirror') }; })()`);
    const sat = await pose();
    check(sat.img.includes(dressed('sit')) && sat.mirror === b.mirror, `the man sits on the ${bench}${b.mirror ? ', mirrored' : ''}, in ${dressed('sit')} (${JSON.stringify(sat)})`);
    const order = await evaluate(drawOrder(bench));
    check(order.covered.length > 0 && order.covered.every((s) => s.z < order.man), `in ${dressed('sit')} he draws over every slice of the ${bench} he covers (man ${order.man}, slices ${JSON.stringify(order.covered)})`);
    await navigate(url);
    const again = await pose();
    check(again.img.includes(dressed('sit')) && again.mirror === b.mirror, `the man still sits on the ${bench} in ${dressed('sit')} after a reload`);
    await crop(as(`sit-day-${bench}.png`), b.at);
    for (const id of ['pihole', 'hermes']) {
      await evaluate(`localStorage.setItem('garden:v2:${id}', JSON.stringify({ kind: 'ground', at: ${JSON.stringify(b.front)} }))`);
      await navigate(url);
      const z = await evaluate(`(() => {
        const box = (sel) => document.querySelector(sel).getBoundingClientRect();
        const z = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).zIndex);
        const [m, p] = [box('a[data-object="about"]'), box('a[data-object="${id}"]')];
        return { man: z('a[data-object="about"]'), piece: z('a[data-object="${id}"]'), overlap: m.left < p.right && p.left < m.right && m.top < p.bottom && p.top < m.bottom };
      })()`);
      check(z.overlap && z.piece > z.man, `${id} set just in front of the ${bench} draws over the seated man in ${dressed('sit')} (${JSON.stringify(z)})`);
      await evaluate(`localStorage.removeItem('garden:v2:${id}')`);
    }
    // Hermes's home is in front of the left bench; set him aside to see the man by day and by night.
    await evaluate(`localStorage.setItem('garden:v2:hermes', JSON.stringify({ kind: 'ground', at: { u: 6, v: 3 } }))`);
    await navigate(url);
    await crop(as(`sit-day-${bench}-clear.png`), b.at);
    await navigate(`http://localhost:${port}/?time=night&weather=${weather}`);
    await crop(as(`sit-night-${bench}.png`), b.at);
    await evaluate(`localStorage.removeItem('garden:v2:hermes')`);
    // Picked up by the head: Hermes, at home, stands in front of the left bench and covers his lap.
    await drag('about', { u: 13, v: 21 }, undefined, 45);
    const off = await pose();
    check(off.img.includes(dressed('idle')) && !off.mirror, `picked up off the ${bench}, he stands again in ${dressed('idle')}, not mirrored (${JSON.stringify(off)})`);
  }

  // 5. Night lamps: the radio's lamp follows it mid-drag and after a reload; nothing draws above the pieces.
  const NIGHT = `http://localhost:${port}/?time=night&weather=clear`;
  await navigate(NIGHT);
  await evaluate('localStorage.clear()');
  await navigate(NIGHT);
  await drag('stalker', { u: 4, v: 21 }, async () => check(await evaluate(lampAt('stalker')), "the radio's lamp follows it mid-drag"));
  await navigate(NIGHT);
  const moved = await evaluate(geometry('stalker', { u: 0, v: 0 }));
  check(Math.abs(moved.uv.u - 4) < 0.01 && Math.abs(moved.uv.v - 21) < 0.01, `the radio stayed where it was dropped (${JSON.stringify(moved.uv)})`);
  check(await evaluate(lampAt('stalker')), "the radio's lamp is where the radio is after a reload");
  const above = await evaluate(`[...document.querySelectorAll('[data-garden] .piece')].filter((p) => parseFloat(getComputedStyle(p).zIndex) > 250000).length`);
  check(above === 0, `no piece is stacked above the scene (${above})`);
  await evaluate(`localStorage.setItem('garden:v2:about', JSON.stringify({ kind: 'ground', at: { u: 12.5, v: 13.1 } }))`);
  await navigate(NIGHT);
  const man = await evaluate(`(() => {
    const z = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).zIndex);
    return { man: z('a[data-object="about"]'), fire: z('[data-feature="bonfire"]') };
  })()`);
  check(man.man > man.fire, `the man in front of the bonfire sorts above it (${JSON.stringify(man)})`);
  await shot('night-man-by-fire.png');

  // 6. Reduced motion: still frames, steady lamps and an empty particle canvas, even in a storm.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate(`http://localhost:${port}/?time=night&weather=storm`);
  await sleep(1500);
  const still = await evaluate(`[...document.querySelectorAll('.spr')].every((s) => getComputedStyle(s).animationName === 'none')`);
  check(still, 'reduced motion stops every sprite loop');
  const steady = await evaluate(`[...document.querySelectorAll('.lamp.flicker')].every((l) => getComputedStyle(l).animationName === 'none')`);
  check(steady, 'reduced motion stops the fire flickering');
  const blank = await evaluate(`(() => { const c = document.querySelector('canvas.particles'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; })()`);
  check(blank, 'reduced motion draws no particles');
} catch (e) {
  console.error(e);
  failures++;
} finally {
  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
