# Guest book

The API behind `/guestbook/`: a Cloudflare Worker, `worker.ts`, over a D1 database whose one table is in `schema.sql`. The page lists the approved entries and posts new ones. A new entry waits until you approve it.

| Route | Answers |
|---|---|
| `GET /entries` | `{ entries: [{ id, name, message, signedAt }] }`, the approved entries, newest first, at most 100 |
| `POST /sign` | Takes the form fields `name` (1 to 40 characters) and `message` (1 to 500). With `Accept: application/json` it answers 201, 400 with an error for each bad field, or 429. Otherwise it answers 303 back to the page, to `#signed`, `#invalid` or `#busy`. |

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

`wrangler deploy` prints the worker's address, `https://guestbook.oryan-mat.workers.dev`. If it ever changes, put the new one in `guestbook` in `src/site.config.ts` and push the site.

## Migrate

A table made by the first `schema.sql` can give a new entry the id of a deleted one, and has no indexes. `migrate-1.sql` rebuilds it as `schema.sql` makes it now and keeps every entry. Run it once. A second run would let the next entry take the id of the newest deleted one again.

Then deploy the worker, which counts a visitor's signatures and inserts a new one in one statement. Without the `entries_by_signer` index the migration makes, that count reads every row, so migrate first.

```sh
pnpm dlx wrangler d1 execute guestbook --remote --file migrate-1.sql
pnpm dlx wrangler deploy
```

`worker.test.ts` runs `migrate-1.sql` over a table made by the first `schema.sql`.

## Moderate

List the entries that wait, approve one, or delete one, here with id 7:

```sh
pnpm dlx wrangler d1 execute guestbook --remote --command "SELECT id, signed_at, name, message FROM entries WHERE approved = 0 ORDER BY id"
pnpm dlx wrangler d1 execute guestbook --remote --command "UPDATE entries SET approved = 1 WHERE id = 7"
pnpm dlx wrangler d1 execute guestbook --remote --command "DELETE FROM entries WHERE id = 7"
```

A browser keeps the list for a minute, so an approved entry can take that long to show.
