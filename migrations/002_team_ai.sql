CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  pw_hash TEXT,
  pw_salt TEXT,
  invite_token TEXT,
  invite_expires TEXT,
  api_key_enc TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login TEXT
);
ALTER TABLE onboardings ADD COLUMN owner_id TEXT;
