import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { moved } from '../../src/legacy.ts';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DEBUG_PORT = Number(process.env.DEBUG_PORT ?? 9342);
const OLD_ORIGIN = 'https://oryanm.github.io';
const SAME_BYTES = ['pres.html', 'images/for.gif'];
const base = process.argv[2]?.replace(/\/$/, '');
if (!base) {
  console.error('usage: node scripts/parity/check.mjs <base URL>\nServe the build first: pnpm preview --port 4401');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const snapshot = (path) => readFileSync(new URL(`oracle${path.endsWith('/') ? `${path}index.html` : path}`, import.meta.url), 'utf8');
const get = (path) => fetch(`${base}${path}`);

const inPage = {
  contentOf: (html, rootSelector, oldOrigin) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.querySelector(rootSelector);
    if (!root) return null;
    const rtl = root.getAttribute('dir') === 'rtl' || doc.querySelector('link[href$="rtl.css"]') !== null;
    root.querySelectorAll('.title, style, link').forEach((el) => el.remove());
    const code = [...root.querySelectorAll('pre')].map((pre) => pre.textContent.trimEnd());
    root.querySelectorAll('p, li, ul, ol, h1, h2, h3, h4, h5, h6, pre, blockquote, div, br, hr').forEach((block) => {
      block.before(' ');
      block.after(' ');
    });
    return {
      title: doc.title,
      text: root.textContent.replace(/\s+/g, ' ').trim(),
      links: [...root.querySelectorAll('a[href]')].map((a) => [a.textContent.replace(/\s+/g, ' ').trim(), a.getAttribute('href')]),
      embeds: [...root.querySelectorAll('img[src], iframe[src], script[src]')].map((el) => el.getAttribute('src').replace(oldOrigin, '')),
      code,
      rtl,
    };
  },
  postListOf: (html, itemSelector) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return [...doc.querySelectorAll(itemSelector)].map((li) => ({
      text: li.textContent.replace(/\s+/g, ' ').trim(),
      href: li.querySelector('a')?.getAttribute('href'),
    }));
  },
  stubOf: (html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return {
      refresh: doc.querySelector('meta[http-equiv="refresh"]')?.content.split('url=')[1],
      canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    };
  },
};

const profile = mkdtempSync(join(tmpdir(), 'parity-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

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

let failures = 0;
function report(ok, label, why = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok || !why ? '' : `: ${why}`}`);
  if (!ok) failures++;
}

function firstDifference(was, now) {
  for (const key of Object.keys(was)) {
    const a = JSON.stringify(was[key]);
    const b = JSON.stringify(now[key]);
    if (a === b) continue;
    let i = 0;
    while (a[i] === b[i]) i++;
    const from = Math.max(0, i - 30);
    return `${key} differs at ${i}: was ${a.slice(from, i + 50)} now ${b.slice(from, i + 50)}`;
  }
  return '';
}

try {
  const ws = new WebSocket(await connect());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (!pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result.result.value);
  });
  const inChrome = (fn, ...args) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      const expression = `(${fn})(${args.map((a) => JSON.stringify(a)).join(', ')})`;
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
    });

  for (const [from, to] of Object.entries(moved)) {
    const stubResponse = await get(from);
    const stub = stubResponse.ok ? await inChrome(inPage.stubOf, await stubResponse.text()) : {};
    const target = await get(to);
    const page = target.ok ? await target.text() : null;
    // astro preview answers /beta/porn/ from beta/porn.html. GitHub Pages does not, so a stub is not a target.
    const targetWhy = page === null ? `${to} answers ${target.status}` : (await inChrome(inPage.stubOf, page)).refresh ? `${to} is itself a stub` : '';
    const stubWhy = !stubResponse.ok
      ? `old path answers ${stubResponse.status}`
      : stub.refresh !== to || stub.canonical !== to
        ? `redirects to ${stub.refresh}, canonical ${stub.canonical}`
        : targetWhy && `target missing, ${targetWhy}`;
    report(!stubWhy, `stub ${from} to ${to}`, stubWhy);

    const was = await inChrome(inPage.contentOf, snapshot(from), '.site', OLD_ORIGIN);
    const now = targetWhy ? null : await inChrome(inPage.contentOf, page, 'article', OLD_ORIGIN);
    const contentWhy = targetWhy || (now ? firstDifference(was, now) : `${to} has no <article>`);
    report(!contentWhy, `content ${from} at ${to}`, contentWhy);
  }

  const blog = await get('/blog/');
  const listed = (await inChrome(inPage.postListOf, snapshot('/'), 'ul.posts li')).map((post) => ({ ...post, href: moved[post.href] }));
  const listedNow = blog.ok ? await inChrome(inPage.postListOf, await blog.text(), 'main li') : [];
  const listWhy = firstDifference({ posts: listed }, { posts: listedNow });
  report(!listWhy, 'list / at /blog/', listWhy);

  for (const path of SAME_BYTES) {
    const response = await get(`/${path}`);
    const same = response.ok && Buffer.from(await response.arrayBuffer()).equals(execFileSync('git', ['show', `jekyll-final:${path}`]));
    report(same, `bytes /${path}`, response.ok ? 'differs from jekyll-final' : `answers ${response.status}`);
  }
  ws.close();
} catch (e) {
  console.error(e);
  failures++;
} finally {
  chrome.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true });
}
console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
