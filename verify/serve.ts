import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

export async function serve(dist = resolve(process.env.DIST ?? 'dist')) {
  if (!existsSync(join(dist, 'index.html'))) throw new Error(`${dist} has no build. Run pnpm build first.`);
  const server = createServer((req, res) => {
    let file = join(dist, normalize(decodeURIComponent(new URL(req.url!, 'http://x').pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!file.startsWith(dist + sep) || !existsSync(file)) return void res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not in this build.');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((done) => (server.close(() => done()), server.closeAllConnections())) };
}

export default async function globalSetup() {
  const { url, close } = await serve();
  process.env.GARDEN_URL = url;
  return close;
}
