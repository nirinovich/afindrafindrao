-- Fixed-window throttling counters (see src/lib/rate-limit.ts).
-- Keys are caller-chosen strings like "login:<ip>:<email>"; they never
-- contain raw passwords or tokens.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL
);

-- Supports expiry sweeps / lazy purge lookups.
CREATE INDEX IF NOT EXISTS idx_shares_expires_at ON shares(expires_at);
