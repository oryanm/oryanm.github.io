// The guest book's API: a Cloudflare Worker over a D1 database. README.md beside it tells how to deploy it.

// The part of D1 the worker uses, so it needs no Cloudflare types and the tests can stand SQLite in for it.
export type Statement = {
  bind(...values: (string | number | null)[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
};
export type Db = { prepare(sql: string): Statement };
export type Env = { DB: Db; SALT: string };

export type Entry = { id: number; name: string; message: string; site: string | null; signedAt: string };

type Field = 'name' | 'message' | 'site';
type Signature = Readonly<Record<'name' | 'message', string> & { site: string | null }>;
type Outcome = { kind: 'signed' } | { kind: 'invalid'; errors: Partial<Record<Field, string>> } | { kind: 'busy' };

const SITE = 'https://oryanm.github.io';
const ORIGINS = [SITE, 'http://localhost:4321'];
const MAX = { name: 40, message: 500, site: 200 } as const;
const SIGNS_PER_HOUR = 3;
const HOUR_MS = 3_600_000;
const SHOWN = 100;
// The page hides this field from people, so whatever fills it in is a bot. It is not called email or the like, which autofill may fill.
const HONEYPOT = 'topic';
const STATUS = { signed: 201, invalid: 400, busy: 429 } as const satisfies Record<Outcome['kind'], number>;

export async function handle(request: Request, env: Env, now = new Date()): Promise<Response> {
  const origin = request.headers.get('origin');
  const allowed = origin !== null && ORIGINS.includes(origin) ? origin : null;
  const cors: Record<string, string> = allowed ? { 'access-control-allow-origin': allowed, vary: 'origin' } : { vary: 'origin' };
  const route = `${request.method} ${new URL(request.url).pathname}`;

  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'accept, content-type' } });
  if (route === 'GET /entries') return Response.json({ entries: await approved(env.DB) }, { headers: { ...cors, 'cache-control': 'public, max-age=60' } });
  if (route !== 'POST /sign') return Response.json({ error: 'not found' }, { status: 404, headers: cors });

  const outcome = await sign(request, env, now);
  if ((request.headers.get('accept') ?? '').includes('application/json')) {
    const body = outcome.kind === 'invalid' ? { errors: outcome.errors } : outcome.kind === 'busy' ? { error: 'Try again in an hour.' } : { ok: true };
    return Response.json(body, { status: STATUS[outcome.kind], headers: cors });
  }
  // A form sent with JS off: back to the page, whose note for the outcome shows when the fragment names it.
  return new Response(null, { status: 303, headers: { ...cors, location: `${allowed ?? SITE}/guestbook/#${outcome.kind}` } });
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };

async function approved(db: Db): Promise<Entry[]> {
  const sql = 'SELECT id, name, message, site, signed_at AS signedAt FROM entries WHERE approved = 1 ORDER BY signed_at DESC, id DESC LIMIT ?';
  return (await db.prepare(sql).bind(SHOWN).all<Entry>()).results;
}

async function sign(request: Request, env: Env, now: Date): Promise<Outcome> {
  const form = await request.formData().catch(() => new FormData());
  if (field(form, HONEYPOT)) return { kind: 'signed' };
  const parsed = parse(form);
  if ('errors' in parsed) return { kind: 'invalid', errors: parsed.errors };

  const ipHash = await sha256(env.SALT + (request.headers.get('cf-connecting-ip') ?? ''));
  const since = new Date(now.getTime() - HOUR_MS).toISOString();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM entries WHERE ip_hash = ? AND signed_at > ?').bind(ipHash, since).first<{ n: number }>();
  if ((recent?.n ?? 0) >= SIGNS_PER_HOUR) return { kind: 'busy' };

  const { name, message, site } = parsed.signature;
  await env.DB.prepare('INSERT INTO entries (name, message, site, signed_at, ip_hash) VALUES (?, ?, ?, ?, ?)').bind(name, message, site, now.toISOString(), ipHash).run();
  return { kind: 'signed' };
}

function parse(form: FormData): { signature: Signature } | { errors: Partial<Record<Field, string>> } {
  const name = field(form, 'name');
  const message = field(form, 'message');
  const rawSite = field(form, 'site');
  const site = rawSite ? webAddress(rawSite) : null;
  const errors: Partial<Record<Field, string>> = {};
  if (!name || [...name].length > MAX.name) errors.name = `Sign with a name of up to ${MAX.name} characters.`;
  if (!message || [...message].length > MAX.message) errors.message = `Leave a message of up to ${MAX.message} characters.`;
  if (rawSite && !site) errors.site = 'A site is a web address, such as example.com.';
  return Object.keys(errors).length ? { errors } : { signature: { name, message, site } };
}

// A form sends each line break as \r\n, which the page's maxlength counts as one character, and so does this.
const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
};

// An http or https address, with https taken when none is typed.
function webAddress(raw: string): string | null {
  if (raw.length > MAX.site) return null;
  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
    const web = (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') && !url.username && !url.password;
    return web ? url.href : null;
  } catch {
    return null;
  }
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
