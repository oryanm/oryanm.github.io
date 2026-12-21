-- Rebuilds a table made by the first schema.sql into the one schema.sql makes now. Wrangler says that a --remote
-- --file run that fails leaves the database as it was, and D1's import guide says to leave BEGIN and COMMIT out.
CREATE TABLE entries_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  signed_at TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL
);
INSERT INTO entries_new (id, name, message, signed_at, approved, ip_hash)
  SELECT id, name, message, signed_at, approved, ip_hash FROM entries;
DROP TABLE entries;
ALTER TABLE entries_new RENAME TO entries;
CREATE INDEX entries_by_approval ON entries(approved, signed_at);
CREATE INDEX entries_by_signer ON entries(ip_hash, signed_at);
