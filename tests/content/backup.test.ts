import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import Database from "better-sqlite3";
const dir = mkdtempSync(join(tmpdir(), "portfolio-backup-"));
process.env.CONTENT_DATA_DIR = join(dir, "source");
process.env.APP_ORIGIN = "http://127.0.0.1:4321";
const { openDatabase, closeDatabase } = await import("../../src/lib/server/db");
openDatabase(true).close();
after(() => {
  closeDatabase();
  rmSync(dir, { recursive: true, force: true });
});
test("backup restores published content and verified attachments into an empty directory", async (t) => {
  const { createArticle, saveArticle, publishArticle } =
    await import("../../src/lib/server/articles");
  const { storeImage } = await import("../../src/lib/server/assets");
  const a = createArticle(
    { title: "恢复验收", publishDate: "2026-09-19", body: "![x](x.png)" },
    "restore-proof",
  );
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
    "base64",
  );
  const file = join(dir, "x.png");
  writeFileSync(file, bytes);
  const asset = await storeImage(
    a.id,
    { file, name: "x.png", size: bytes.length },
    "x.png",
  );
  const saved = saveArticle(
    a.id,
    { ...a.revision.data, assetMap: { "x.png": asset.id } },
    a.slug,
    a.lock_version,
  );
  await publishArticle(
    a.id,
    saved.latest_revision_id,
    saved.lock_version,
    randomUUID(),
  );
  const backup = join(dir, "backup"),
    restored = join(dir, "restored");
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/admin.ts", "backup", backup],
    { env: process.env },
  );
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/admin.ts", "restore", backup],
    { env: { ...process.env, CONTENT_DATA_DIR: restored } },
  );
  const db = new Database(join(restored, "content.sqlite"), { readonly: true });
  assert.ok(
    db
      .prepare("SELECT published_revision_id FROM articles WHERE slug=?")
      .get("restore-proof"),
  );
  assert.equal(
    (db.prepare("SELECT count(*) n FROM sessions").get() as { n: number }).n,
    0,
  );
  db.close();
  assert.deepEqual(readFileSync(join(restored, "assets", asset.id)), bytes);
  assert.throws(() =>
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/admin.ts", "restore", backup],
      { env: { ...process.env, CONTENT_DATA_DIR: restored }, stdio: "pipe" },
    ),
  );
  const manifestPath = join(backup, "manifest.json");
  const originalManifest = readFileSync(manifestPath, "utf8");
  await t.test(
    "restore rejects omitted attachments before writing the destination",
    () => {
      const manifest = JSON.parse(originalManifest);
      delete manifest.assets[asset.id];
      writeFileSync(manifestPath, JSON.stringify(manifest));
      const destination = join(dir, "omitted");
      try {
        assert.throws(
          () =>
            execFileSync(
              process.execPath,
              ["--import", "tsx", "scripts/admin.ts", "restore", backup],
              {
                env: { ...process.env, CONTENT_DATA_DIR: destination },
                stdio: "pipe",
              },
            ),
          (error: Error & { stderr?: Buffer }) => {
            assert.match(String(error.stderr), /附件清单与数据库不一致/);
            return true;
          },
        );
        assert.equal(existsSync(destination), false);
      } finally {
        writeFileSync(manifestPath, originalManifest);
      }
    },
  );
  await t.test(
    "restore rejects attachment hashes that disagree with the database",
    () => {
      const manifest = JSON.parse(originalManifest);
      const alteredBytes = Buffer.from("altered attachment");
      manifest.assets[asset.id] = createHash("sha256")
        .update(alteredBytes)
        .digest("hex");
      writeFileSync(manifestPath, JSON.stringify(manifest));
      writeFileSync(join(backup, "assets", asset.id), alteredBytes);
      const destination = join(dir, "mismatched");
      try {
        assert.throws(
          () =>
            execFileSync(
              process.execPath,
              ["--import", "tsx", "scripts/admin.ts", "restore", backup],
              {
                env: { ...process.env, CONTENT_DATA_DIR: destination },
                stdio: "pipe",
              },
            ),
          (error: Error & { stderr?: Buffer }) => {
            assert.match(String(error.stderr), /附件清单与数据库不一致/);
            return true;
          },
        );
        assert.equal(existsSync(destination), false);
      } finally {
        writeFileSync(manifestPath, originalManifest);
        writeFileSync(join(backup, "assets", asset.id), bytes);
      }
    },
  );
  writeFileSync(join(backup, "assets", asset.id), "corrupt");
  assert.throws(() =>
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/admin.ts", "restore", backup],
      {
        env: { ...process.env, CONTENT_DATA_DIR: join(dir, "bad") },
        stdio: "pipe",
      },
    ),
  );
});

test("backup without attachments can still be restored", () => {
  const source = join(dir, "empty-source");
  const backup = join(dir, "empty-backup");
  const restored = join(dir, "empty-restored");
  const env = { ...process.env, CONTENT_DATA_DIR: source };
  for (const args of [["migrate"], ["backup", backup]])
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/admin.ts", ...args],
      {
        env,
        stdio: "pipe",
      },
    );
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/admin.ts", "restore", backup],
    { env: { ...env, CONTENT_DATA_DIR: restored }, stdio: "pipe" },
  );
  const db = new Database(join(restored, "content.sqlite"), { readonly: true });
  try {
    assert.equal(
      (db.prepare("SELECT count(*) n FROM assets").get() as { n: number }).n,
      0,
    );
    assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
  } finally {
    db.close();
  }
});
