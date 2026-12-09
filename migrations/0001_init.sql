CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  is_zip_site INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT,
  manage_token_hash TEXT NOT NULL,
  expires_at TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shares_slug ON shares(slug);
