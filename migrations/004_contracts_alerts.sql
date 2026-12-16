-- Contract template library (versioned) and in-app alerts.
CREATE TABLE IF NOT EXISTS contract_templates (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  entity TEXT NOT NULL,
  version INTEGER NOT NULL,
  body TEXT NOT NULL,
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tpl_type ON contract_templates(type, version);
ALTER TABLE users ADD COLUMN notif_seen_at TEXT;
