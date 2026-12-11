-- Inbox read-state for inquiries: NULL read_at means unread.
ALTER TABLE inquiries ADD COLUMN read_at TEXT;
UPDATE inquiries SET read_at = updated_at WHERE status <> 'new';
CREATE INDEX IF NOT EXISTS inquiries_read ON inquiries(read_at);

INSERT OR IGNORE INTO schema_migrations VALUES(4, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
