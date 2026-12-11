import Database from "better-sqlite3";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config";

let connection: Database.Database | undefined;

export function openDatabase(migrate = false) {
  const dir = config().dataDir;
  if (migrate) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, "content.sqlite");
  if (!migrate && !existsSync(file)) throw new Error("Run db:migrate first");
  const db = new Database(file);
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");

  if (
    migrate &&
    !db
      .prepare("SELECT name FROM sqlite_master WHERE name='schema_migrations'")
      .get()
  ) {
    db.transaction(() =>
      db.exec(
        readFileSync(
          new URL("../../../migrations/001_content.sql", import.meta.url),
          "utf8",
        ),
      ),
    )();
  }
  if (
    migrate &&
    !db.prepare("SELECT version FROM schema_migrations WHERE version=2").get()
  ) {
    db.transaction(() =>
      db.exec(
        readFileSync(
          new URL("../../../migrations/002_products.sql", import.meta.url),
          "utf8",
        ),
      ),
    )();
  }
  if (
    migrate &&
    !db.prepare("SELECT version FROM schema_migrations WHERE version=3").get()
  ) {
    db.transaction(() =>
      db.exec(
        readFileSync(
          new URL("../../../migrations/003_site_settings.sql", import.meta.url),
          "utf8",
        ),
      ),
    )();
  }

  if (
    migrate &&
    !db.prepare("SELECT version FROM schema_migrations WHERE version=4").get()
  ) {
    db.transaction(() => {
      const cols = db
        .prepare("PRAGMA table_info(inquiries)")
        .all() as { name: string }[];
      if (cols.some((c) => c.name === "read_at")) {
        db.exec(
          "CREATE INDEX IF NOT EXISTS inquiries_read ON inquiries(read_at);\n" +
            "INSERT OR IGNORE INTO schema_migrations VALUES(4, strftime('%Y-%m-%dT%H:%M:%fZ','now'));",
        );
      } else {
        db.exec(
          readFileSync(
            new URL("../../../migrations/004_inquiry_inbox.sql", import.meta.url),
            "utf8",
          ),
        );
      }
    })();
  }

  if (
    migrate &&
    !db.prepare("SELECT version FROM schema_migrations WHERE version=5").get()
  ) {
    db.transaction(() =>
      db.exec(
        readFileSync(
          new URL("../../../migrations/005_site_assets.sql", import.meta.url),
          "utf8",
        ),
      ),
    )();
  }

  if (migrate) {
    const hasMigration = db.prepare("SELECT 1 FROM schema_migrations WHERE version=?");
    const settingsMigrations = [
      [6, new URL("../../../migrations/006_site_identity.sql", import.meta.url)],
      [7, new URL("../../../migrations/007_remove_social_placeholders.sql", import.meta.url)],
    ] as const;
    for (const [version, file] of settingsMigrations) {
      db.transaction(() => {
        if (!hasMigration.get(version)) db.exec(readFileSync(file, "utf8"));
      }).immediate();
    }
  }

  if (
    !db.prepare("SELECT version FROM schema_migrations WHERE version=2").get()
  ) {
    db.close();
    throw new Error("Database migration missing");
  }
  return db;
}

export function database() {
  return (connection ||= openDatabase());
}

export function closeDatabase() {
  connection?.close();
  connection = undefined;
}
