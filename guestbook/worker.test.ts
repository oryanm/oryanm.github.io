import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { handle, type Db, type Entry, type Env, type Statement } from './worker';

const API = 'https://guestbook.example';
const SITE = 'https://oryanm.github.io';
const SALT = 'pepper';
const NOW = new Date('2026-12-19T12:00:00Z');

// D1 over an in-memory SQLite that runs the real schema.
function sqlite(): { db: Db; sql: DatabaseSync } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const statement = (s: StatementSync, params: SQLInputValue[]): Statement => ({
    bind: (...values) => statement(s, values),
    all: async <T>() => ({ results: s.all(...params) as T[] }),
    first: async <T>() => (s.get(...params) as T | undefined) ?? null,
    run: async () => s.run(...params),
  });
  return { db: { prepare: (query) => statement(sql.prepare(query), []) }, sql };
}

let sql: DatabaseSync;
let env: Env;
beforeEach(() => {
  const local = sqlite();
  sql = local.sql;
  env = { DB: local.db, SALT };
});

type Form = Record<string, string>;
const sign = (form: Form, { json = true, ip = '203.0.113.7', origin = SITE, now = NOW } = {}) =>
  handle(
    new Request(`${API}/sign`, {
      method: 'POST',
      body: new URLSearchParams(form),
      headers: { origin, 'cf-connecting-ip': ip, ...(json && { accept: 'application/json' }) },
    }),
    env,
    now,
  );
const list = async (origin = SITE) => {
  const res = await handle(new Request(`${API}/entries`, { headers: { origin } }), env, NOW);
  return { res, body: (await res.json()) as { entries: Entry[] } };
};
const rows = () => sql.prepare('SELECT * FROM entries ORDER BY id').all() as Record<string, unknown>[];
// What the owner does by hand: wrangler d1 execute ... "UPDATE entries SET approved = 1 WHERE id = ?"
const approve = (id: number) => sql.prepare('UPDATE entries SET approved = 1 WHERE id = ?').run(id);
const hour = (n: number) => new Date(NOW.getTime() + n * 3_600_000);

describe('the guest book', () => {
  it('keeps a new entry off the list until it is approved, then lists it without how it was moderated', async () => {
    expect((await sign({ name: ' Ada ', message: 'Lovely camp.\nThe frog says hi.', site: 'https://ada.example/' })).status).toBe(201);
    expect((await list()).body.entries).toEqual([]);

    approve(1);
    const { res, body } = await list();
    expect(res.status).toBe(200);
    expect(body.entries).toEqual([{ id: 1, name: 'Ada', message: 'Lovely camp.\nThe frog says hi.', site: 'https://ada.example/', signedAt: NOW.toISOString() }]);
  });

  it('lists the newest first and at most 100', async () => {
    for (let i = 0; i < 101; i++) {
      sql.prepare("INSERT INTO entries (name, message, signed_at, approved, ip_hash) VALUES (?, 'hi', ?, 1, 'x')").run(`n${i}`, hour(i).toISOString());
    }
    const { entries } = (await list()).body;
    expect(entries).toHaveLength(100);
    expect(entries[0]!.name).toBe('n100');
    expect(entries.at(-1)!.name).toBe('n1');
  });

  it('turns away a sign with no name, an overlong name or message, or a site that is not a web address, and stores nothing', async () => {
    const cases: [Form, string[]][] = [
      [{ name: '   ', message: 'hi' }, ['name']],
      [{ name: 'x'.repeat(41), message: 'y'.repeat(501) }, ['message', 'name']],
      [{ name: 'Eve', message: 'hi', site: 'javascript:alert(1)' }, ['site']],
      [{ name: 'Eve', message: 'hi', site: 'ftp://files.example' }, ['site']],
      [{ name: 'Eve', message: 'hi', site: 'not a site' }, ['site']],
    ];
    for (const [form, fields] of cases) {
      const res = await sign(form);
      expect(res.status, JSON.stringify(form)).toBe(400);
      expect(Object.keys(((await res.json()) as { errors: object }).errors).sort()).toEqual(fields);
    }
    expect(rows()).toEqual([]);
  });

  it('takes a name of 40 characters, a message of 500, and a bare domain as an https site', async () => {
    expect((await sign({ name: '🌲'.repeat(40), message: 'm'.repeat(500), site: 'ada.example' })).status).toBe(201);
    expect(rows()[0]).toMatchObject({ name: '🌲'.repeat(40), site: 'https://ada.example/', approved: 0 });
  });

  it('counts a line break as one character, as the page does, and stores it as one', async () => {
    const lines = Array(167).fill('ab').join('\r\n');
    expect((await sign({ name: 'Ada', message: lines })).status).toBe(201);
    expect(rows()[0]!.message).toBe(Array(167).fill('ab').join('\n'));
  });

  it('answers a filled honeypot as if it signed, and stores nothing', async () => {
    const res = await sign({ name: 'Bot', message: 'buy now', topic: 'cheap pills' });
    expect(res.status).toBe(201);
    expect(rows()).toEqual([]);
  });

  it('lets one visitor sign three times an hour, and keeps only a salted hash of their address', async () => {
    for (const _ of [1, 2, 3]) expect((await sign({ name: 'Ada', message: 'hi' })).status).toBe(201);
    expect((await sign({ name: 'Ada', message: 'hi' })).status).toBe(429);
    expect((await sign({ name: 'Bob', message: 'hi' }, { ip: '198.51.100.1' })).status, 'another visitor').toBe(201);
    expect((await sign({ name: 'Ada', message: 'hi' }, { now: hour(1) })).status, 'an hour on').toBe(201);

    expect(rows().map((r) => r.ip_hash)).toContain(createHash('sha256').update(`${SALT}203.0.113.7`).digest('hex'));
    expect(JSON.stringify(rows())).not.toContain('203.0.113.7');
  });

  it('sends a form posted with JS off back to the page, to the note for what happened', async () => {
    const at = async (form: Form) => {
      const res = await sign(form, { json: false });
      expect(res.status).toBe(303);
      return res.headers.get('location');
    };
    expect(await at({ name: 'Ada', message: 'hi' })).toBe(`${SITE}/guestbook/#signed`);
    expect(await at({ name: '', message: 'hi' })).toBe(`${SITE}/guestbook/#invalid`);
    await at({ name: 'Ada', message: 'hi' });
    await at({ name: 'Ada', message: 'hi' });
    expect(await at({ name: 'Ada', message: 'hi' })).toBe(`${SITE}/guestbook/#busy`);
  });

  it('lets only the site and the dev server read its answers', async () => {
    expect((await list(SITE)).res.headers.get('access-control-allow-origin')).toBe(SITE);
    expect((await list('http://localhost:4321')).res.headers.get('access-control-allow-origin')).toBe('http://localhost:4321');
    expect((await list('https://evil.example')).res.headers.get('access-control-allow-origin')).toBeNull();
    expect((await sign({ name: 'Ada', message: 'hi' }, { origin: 'https://evil.example' })).headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers 404 for anything else', async () => {
    expect((await handle(new Request(`${API}/entries/1`), env, NOW)).status).toBe(404);
    expect((await handle(new Request(`${API}/sign`), env, NOW)).status).toBe(404);
  });
});
