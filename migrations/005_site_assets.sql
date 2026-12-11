-- Images owned by site settings (e.g. the first-screen portrait).
CREATE TABLE IF NOT EXISTS site_assets(
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'photo',
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO schema_migrations VALUES(5, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
