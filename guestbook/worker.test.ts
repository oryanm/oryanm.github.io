import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { handle, type Db, type Entry, type Env, type Statement } from './worker';

const API = 'https://guestbook.example';
const SITE = 'https://oryanm.github.io';
const SALT = 'pepper';
const NOW = new Date('2026-12-19T12:00:00Z');

// The schema.sql of the first deploy, which the deployed table was made from.
const FIRST_SCHEMA = `CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  signed_at TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL
);`;
const file = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

// D1 answers each statement over the network, so another request's statement can run between two of one request's.
const roundTrip = () => new Promise((resolve) => setTimeout(resolve, 1));

function sqlite(schema: string): { db: Db; sql: DatabaseSync } {
  const sql = new DatabaseSync(':memory:');
  sql.exec(schema);
  const statement = (s: StatementSync, params: SQLInputValue[]): Statement => ({
    bind: (...values) => statement(s, values),
    all: async <T>() => {
      await roundTrip();
      return { results: s.all(...params) as T[] };
    },
    run: async () => {
      await roundTrip();
      return { meta: { changes: Number(s.run(...params).changes) } };
    },
  });
  return { db: { prepare: (query) => statement(sql.prepare(query), []) }, sql };
}

let sql: DatabaseSync;
let env: Env;
const use = (schema: string) => {
  const local = sqlite(schema);
  sql = local.sql;
  env = { DB: local.db, SALT };
};
beforeEach(() => use(file('./schema.sql')));

type Form = Record<string, string>;
const formData = (form: Form) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(form)) data.append(key, value);
  return data;
};
const sign = (form: Form, { json = true, ip = '203.0.113.7', origin = SITE, now = NOW, multipart = false } = {}) =>
  handle(
    new Request(`${API}/sign`, {
      method: 'POST',
      body: multipart ? formData(form) : new URLSearchParams(form),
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
const approve = (id: number) => sql.prepare('UPDATE entries SET approved = 1 WHERE id = ?').run(id);
const hour = (n: number) => new Date(NOW.getTime() + n * 3_600_000);

describe('the guest book', () => {
  it('keeps a new entry off the list until it is approved, then lists it without how it was moderated', async () => {
    expect((await sign({ name: ' Ada ', message: 'Lovely camp.\nThe frog says hi.' })).status).toBe(201);
    expect((await list()).body.entries).toEqual([]);

    approve(1);
    const { res, body } = await list();
    expect(res.status).toBe(200);
    expect(body.entries).toEqual([{ id: 1, name: 'Ada', message: 'Lovely camp.\nThe frog says hi.', signedAt: NOW.toISOString() }]);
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

  it('turns away a sign with no name, or an overlong name or message, and stores nothing', async () => {
    const cases: [Form, string[]][] = [
      [{ name: '   ', message: 'hi' }, ['name']],
      [{ name: 'x'.repeat(41), message: 'y'.repeat(501) }, ['message', 'name']],
    ];
    for (const [form, fields] of cases) {
      const res = await sign(form);
      expect(res.status, JSON.stringify(form)).toBe(400);
      expect(Object.keys(((await res.json()) as { errors: object }).errors).sort()).toEqual(fields);
    }
    expect(rows()).toEqual([]);
  });

  it('takes a signature sent as multipart form data, as the page sends it', async () => {
    expect((await sign({ name: 'Ada', message: 'Lovely camp.' }, { multipart: true })).status).toBe(201);
    expect(rows()).toMatchObject([{ name: 'Ada', message: 'Lovely camp.' }]);
  });

  it('never gives a new entry the id of a deleted one, so approving by id reaches only the entry the owner saw', async () => {
    await sign({ name: 'Ada', message: 'hi' });
    await sign({ name: 'Mallory', message: 'spam' });
    sql.prepare('DELETE FROM entries WHERE id = 2').run();
    await sign({ name: 'Bob', message: 'hi' });
    expect(rows().map((r) => [r.id, r.name])).toEqual([
      [1, 'Ada'],
      [3, 'Bob'],
    ]);
  });

  it('migrate-1.sql keeps every entry of the first table, and leaves it as schema.sql makes a fresh one', async () => {
    use(FIRST_SCHEMA);
    for (const name of ['Ada', 'Bob', 'Mallory']) await sign({ name, message: 'hi' });
    approve(1);
    const before = rows();

    sql.exec(file('./migrate-1.sql'));
    expect(rows()).toEqual(before);
    sql.prepare('DELETE FROM entries WHERE id = 3').run();
    await sign({ name: 'Grace', message: 'hi' }, { ip: '198.51.100.1' });
    expect(rows().map((r) => r.id), 'the deleted newest id is not given again').toEqual([1, 2, 4]);

    const shape = (db: DatabaseSync) =>
      db
        .prepare("SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'index') ORDER BY name")
        .all()
        .map((r) => ({ ...r, sql: String(r.sql).replace(/"/g, '').replace(/\s+/g, ' ') }));
    expect(shape(sql)).toEqual(shape(sqlite(file('./schema.sql')).sql));
  });

  it('takes a name of 40 characters and a message of 500', async () => {
    expect((await sign({ name: '🌲'.repeat(40), message: 'm'.repeat(500) })).status).toBe(201);
    expect(rows()[0]).toMatchObject({ name: '🌲'.repeat(40), approved: 0 });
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

  it('lets through three of five signs one visitor sends at once', async () => {
    const answers = await Promise.all([1, 2, 3, 4, 5].map(() => sign({ name: 'Ada', message: 'hi' })));
    expect(answers.map((r) => r.status).sort()).toEqual([201, 201, 201, 429, 429]);
    expect(rows()).toHaveLength(3);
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
