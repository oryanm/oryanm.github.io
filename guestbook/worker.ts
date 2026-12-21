export type Statement = {
  bind(...values: (string | number | null)[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
};
export type Db = { prepare(sql: string): Statement };
export type Env = { DB: Db; SALT: string };

export type Entry = { id: number; name: string; message: string; signedAt: string };

type Field = 'name' | 'message';
type Signature = Readonly<Record<Field, string>>;
type Outcome = { kind: 'signed' } | { kind: 'invalid'; errors: Partial<Record<Field, string>> } | { kind: 'busy' };

const SITE = 'https://oryanm.github.io';
const ORIGINS = [SITE, 'http://localhost:4321'];
const MAX = { name: 40, message: 500 } as const;
const SIGNS_PER_HOUR = 3;
const HOUR_MS = 3_600_000;
const SHOWN = 100;
// It is not called email or the like, which autofill may fill.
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
  return new Response(null, { status: 303, headers: { ...cors, location: `${allowed ?? SITE}/guestbook/#${outcome.kind}` } });
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };

async function approved(db: Db): Promise<Entry[]> {
  const sql = 'SELECT id, name, message, signed_at AS signedAt FROM entries WHERE approved = 1 ORDER BY signed_at DESC, id DESC LIMIT ?';
  return (await db.prepare(sql).bind(SHOWN).all<Entry>()).results;
}

async function sign(request: Request, env: Env, now: Date): Promise<Outcome> {
  const form = await request.formData().catch(() => new FormData());
  if (field(form, HONEYPOT)) return { kind: 'signed' };
  const parsed = parse(form);
  if ('errors' in parsed) return { kind: 'invalid', errors: parsed.errors };

  const ipHash = await sha256(env.SALT + (request.headers.get('cf-connecting-ip') ?? ''));
  const since = new Date(now.getTime() - HOUR_MS).toISOString();
  const { name, message } = parsed.signature;
  // The count and the insert are one statement, so signs sent at once can't all pass the count before any inserts.
  const insert = `INSERT INTO entries (name, message, signed_at, ip_hash) SELECT ?1, ?2, ?3, ?4
    WHERE (SELECT COUNT(*) FROM entries WHERE ip_hash = ?4 AND signed_at > ?5) < ?6`;
  const { meta } = await env.DB.prepare(insert).bind(name, message, now.toISOString(), ipHash, since, SIGNS_PER_HOUR).run();
  return meta.changes ? { kind: 'signed' } : { kind: 'busy' };
}

function parse(form: FormData): { signature: Signature } | { errors: Partial<Record<Field, string>> } {
  const name = field(form, 'name');
  const message = field(form, 'message');
  const errors: Partial<Record<Field, string>> = {};
  if (!name || [...name].length > MAX.name) errors.name = `Sign with a name of up to ${MAX.name} characters.`;
  if (!message || [...message].length > MAX.message) errors.message = `Leave a message of up to ${MAX.message} characters.`;
  return Object.keys(errors).length ? { errors } : { signature: { name, message } };
}

// A form sends each line break as \r\n, which the page's maxlength counts as one character, and so does this.
const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
};

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
