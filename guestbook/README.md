# Guest book

The API behind `/guestbook/`: a Cloudflare Worker, `worker.ts`, over a D1 database whose one table is in `schema.sql`. The page lists the approved entries and posts new ones. A new entry waits until you approve it.

| Route | Answers |
|---|---|
| `GET /entries` | `{ entries: [{ id, name, message, site, signedAt }] }`, the approved entries, newest first, at most 100 |
| `POST /sign` | Takes the form fields `name` (1 to 40 characters), `message` (1 to 500) and `site` (optional, an http or https address). With `Accept: application/json` it answers 201, 400 with an error for each bad field, or 429. Otherwise it answers 303 back to the page, to `#signed`, `#invalid` or `#busy`. |

One visitor can sign three times an hour. The worker tells visitors apart by the SHA-256 of the `SALT` secret and their IP, and keeps no IP. A form whose hidden `topic` field is filled gets the answer a signature gets and stores nothing. Only `https://oryanm.github.io` and the dev server, `http://localhost:4321`, can read the answers.

`pnpm test` at the repo root runs `worker.test.ts`, which runs the worker against `schema.sql` in Node's own SQLite.

## Deploy

Run these in this folder. Wrangler is not a dependency of the site, so `pnpm dlx` fetches it.

```sh
pnpm dlx wrangler login
pnpm dlx wrangler d1 create guestbook        # paste the database_id it prints into wrangler.toml
pnpm dlx wrangler d1 execute guestbook --remote --file schema.sql
pnpm dlx wrangler secret put SALT            # any long random string; changing it resets the rate limit
pnpm dlx wrangler deploy
```

`wrangler deploy` prints the worker's address. If it is not `https://guestbook.oryanm.workers.dev`, put it in `guestbook` in `src/site.config.ts` and push the site.

## Moderate

List the entries that wait, approve one, or delete one, here with id 7:

```sh
pnpm dlx wrangler d1 execute guestbook --remote --command "SELECT id, signed_at, name, site, message FROM entries WHERE approved = 0 ORDER BY id"
pnpm dlx wrangler d1 execute guestbook --remote --command "UPDATE entries SET approved = 1 WHERE id = 7"
pnpm dlx wrangler d1 execute guestbook --remote --command "DELETE FROM entries WHERE id = 7"
```

A browser keeps the list for a minute, so an approved entry can take that long to show.
