-- Bundles multi-fichiers et transferts CLI, intégrés au Worker principal
-- (ils vivaient avant dans un second Worker, afindrafindrao-api, stockage R2 seul).
CREATE TABLE IF NOT EXISTS bundles (
  id TEXT PRIMARY KEY,
  expediteur TEXT NOT NULL DEFAULT 'Anonyme',
  message TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bundle_files (
  bundle_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  size INTEGER NOT NULL,
  PRIMARY KEY (bundle_id, filename)
);

CREATE TABLE IF NOT EXISTS cli_transfers (
  code TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  size INTEGER NOT NULL,
  content_type TEXT,
  expediteur TEXT,
  message TEXT,
  expires_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bundles_expires_at ON bundles(expires_at);
CREATE INDEX IF NOT EXISTS idx_cli_transfers_expires_at ON cli_transfers(expires_at);
