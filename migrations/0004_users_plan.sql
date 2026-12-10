-- Account plan: 'free' (default) or 'pro'.
-- Pro unlocks 30-day and never-expire shares; enforced in /api/deploy.
ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free';
