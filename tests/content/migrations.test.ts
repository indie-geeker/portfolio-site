import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { closeDatabase, openDatabase } from "../../src/lib/server/db";

function withTempDataDir(fn: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "portfolio-migrate-"));
  const prev = process.env.CONTENT_DATA_DIR;
  process.env.CONTENT_DATA_DIR = dir;
  try {
    fn(dir);
  } finally {
    closeDatabase();
    if (prev === undefined) delete process.env.CONTENT_DATA_DIR;
    else process.env.CONTENT_DATA_DIR = prev;
    rmSync(dir, { recursive: true, force: true });
  }
}

test("migration 004 succeeds when read_at was already added at runtime", () => {
  withTempDataDir((dir) => {
    const file = join(dir, "content.sqlite");
    const seed = new Database(file);
    seed.exec(readFileSync("migrations/001_content.sql", "utf8"));
    seed.exec(readFileSync("migrations/002_products.sql", "utf8"));
    seed.exec(readFileSync("migrations/003_site_settings.sql", "utf8"));
    // Simulate runtime ensureInboxSchema() / ensureSchema() having run before db:migrate.
    seed.exec("ALTER TABLE inquiries ADD COLUMN read_at TEXT");
    seed.exec(`CREATE TABLE IF NOT EXISTS site_assets(
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL DEFAULT 'photo',
      mime TEXT NOT NULL,
      size INTEGER NOT NULL,
      hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`);
    seed
      .prepare(
        `INSERT INTO inquiries(id, message, name, email, status, read_at, created_at, updated_at)
         VALUES('inq-1', 'hello', 'Alex', 'alex@example.com', 'replied', NULL, '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z')`,
      )
      .run();
    seed.close();

    const db = openDatabase(true);
    try {
      const versions = (
        db
          .prepare("SELECT version FROM schema_migrations ORDER BY version")
          .all() as { version: number }[]
      ).map((r) => r.version);
      assert.deepEqual(versions, [1, 2, 3, 4, 5, 6, 7]);

      const idx = db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='index' AND name='inquiries_read'",
        )
        .get();
      assert.ok(idx, "inquiries_read index should be created");

      const row = db
        .prepare("SELECT read_at FROM inquiries WHERE id='inq-1'")
        .get() as { read_at: string | null };
      assert.equal(
        row.read_at,
        null,
        "existing read_at state should not be overwritten",
      );
    } finally {
      db.close();
    }
  });
});

test("migration 006 replaces stored identity defaults and preserves custom settings", () => {
  withTempDataDir(() => {
    const seed = openDatabase(true);
    try {
      seed.exec("DELETE FROM schema_migrations WHERE version=6");
      seed.prepare("INSERT INTO site_settings VALUES (?, ?, ?)").run(
        "site_config_v1",
        JSON.stringify({
          profile: {
            brandEn: "IndieGeeker",
            locationZh: "中国 · 上海",
            locationEn: "My studio",
            timezone: "Asia/Shanghai",
          },
          about: { introEn: "A custom introduction" },
          hero: { showAvatar: false },
        }),
        "2026-01-01T00:00:00.000Z",
      );
    } finally {
      seed.close();
    }

    const db = openDatabase(true);
    let version: string;
    try {
      const row = db
        .prepare("SELECT value, updated_at FROM site_settings WHERE key='site_config_v1'")
        .get() as { value: string; updated_at: string };
      assert.deepEqual(JSON.parse(row.value), {
        profile: {
          brandEn: "indiegeeker",
          locationZh: "UTC+8",
          locationEn: "My studio",
          timezone: "Asia/Shanghai",
        },
        about: { introEn: "A custom introduction" },
        hero: { showAvatar: false },
      });
      assert.notEqual(row.updated_at, "2026-01-01T00:00:00.000Z");
      version = row.updated_at;
    } finally {
      db.close();
    }

    const retried = openDatabase(true);
    try {
      const row = retried
        .prepare("SELECT updated_at FROM site_settings WHERE key='site_config_v1'")
        .get();
      assert.deepEqual(row, { updated_at: version });
    } finally {
      retried.close();
    }
  });
});

test("migration 007 removes only unused seeded social entries", () => {
  withTempDataDir(() => {
    const github = { id: "github", platform: "github", url: "https://github.com/indie-geeker" };
    const seedX = { id: "x", platform: "x", placeholder: true, url: "" };
    const linkedX = { ...seedX, url: "https://x.com/example-profile" };
    const draft = { id: "custom-draft", platform: "globe", placeholder: true, url: "" };
    const seed = openDatabase(true);
    try {
      seed.exec("DELETE FROM schema_migrations WHERE version=7");
      seed.prepare("INSERT INTO site_settings VALUES (?, ?, ?)").run(
        "site_config_v1",
        JSON.stringify({ socials: [seedX, github, linkedX, draft], modules: { socials: true } }),
        "2026-01-01T00:00:00.000Z",
      );
    } finally {
      seed.close();
    }

    const db = openDatabase(true);
    try {
      const value = db.prepare("SELECT value FROM site_settings WHERE key=?")
        .pluck()
        .get("site_config_v1") as string;
      assert.deepEqual(JSON.parse(value), {
        socials: [github, linkedX, draft],
        modules: { socials: true },
      });
    } finally {
      db.close();
    }
  });
});
