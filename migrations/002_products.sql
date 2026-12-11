CREATE TABLE products(
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  latest_revision_id TEXT,
  published_revision_id TEXT,
  lock_version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  first_published_at TEXT,
  FOREIGN KEY(id, latest_revision_id) REFERENCES product_revisions(product_id, id) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY(id, published_revision_id) REFERENCES product_revisions(product_id, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE product_revisions(
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(product_id, id)
);
CREATE TABLE product_assets(
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  path TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE product_revision_assets(
  revision_id TEXT NOT NULL REFERENCES product_revisions(id),
  asset_id TEXT NOT NULL REFERENCES product_assets(id),
  PRIMARY KEY(revision_id, asset_id)
);
CREATE INDEX product_assets_product ON product_assets(product_id);
CREATE INDEX product_revisions_product ON product_revisions(product_id);
INSERT INTO schema_migrations VALUES(2, strftime('%Y-%m-%dT%H:%M:%fZ','now'));
