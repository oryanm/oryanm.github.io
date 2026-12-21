-- AUTOINCREMENT never hands out an id again, so a command written for a deleted entry can't reach a new one.
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  signed_at TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS entries_by_approval ON entries(approved, signed_at);
CREATE INDEX IF NOT EXISTS entries_by_signer ON entries(ip_hash, signed_at);
