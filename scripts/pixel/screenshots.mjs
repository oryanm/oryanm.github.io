// Screenshots the pixel garden in each comparison state with headless Chrome.
// Usage: node scripts/pixel/screenshots.mjs [outDir] [port]   (serve the build first: pnpm astro preview --port 4401)
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const out = resolve(process.argv[2] ?? 'screenshots/pixel');
const port = process.argv[3] ?? '4401';
const states = {
  'day-clear': 'time=day&weather=clear',
  'dusk-clear': 'time=dusk&weather=clear',
  'night-clear': 'time=night&weather=clear',
  'day-rain': 'time=day&weather=rain',
  'night-storm': 'time=night&weather=storm',
  'day-snow': 'time=day&weather=snow',
  'dawn-fog': 'time=dawn&weather=fog',
};
const only = process.env.ONLY?.split(',');
mkdirSync(out, { recursive: true });
for (const [name, query] of Object.entries(states)) {
  if (only && !only.includes(name)) continue;
  const profile = mkdtempSync(join(tmpdir(), 'pixel-shot-'));
  const r = spawnSync(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--hide-scrollbars', '--window-size=1920,1080', '--virtual-time-budget=3000', `--screenshot=${join(out, `${name}.png`)}`, `http://localhost:${port}/pixel/?${query}`], { encoding: 'utf8', timeout: 25000 });
  rmSync(profile, { recursive: true, force: true });
  console.log(name, r.status === 0 || r.signal ? 'ok' : r.stderr.slice(-300));
}
