-- The guest book. An entry shows on the page once the owner sets `approved` to 1.
-- `ip_hash` is the SHA-256 of the SALT secret and the signer's IP, kept only to limit how often one visitor signs.
CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  site TEXT,
  signed_at TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT NOT NULL
);
