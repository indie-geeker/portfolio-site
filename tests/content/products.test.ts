import { test, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";

const directory = mkdtempSync(join(tmpdir(), "portfolio-products-"));
process.env.CONTENT_DATA_DIR = join(directory, "data");
process.env.APP_ORIGIN = "http://127.0.0.1:4321";

const { openDatabase, closeDatabase } = await import("../../src/lib/server/db");
openDatabase(true).close();

const {
  createProduct,
  saveProduct,
  publishProduct,
  deleteProduct,
  detailProduct,
  publishedProducts,
  publishedProductBySlug,
} = await import("../../src/lib/server/products");
const { createArticle, deleteArticle, detail } =
  await import("../../src/lib/server/articles");
const { assetFile, serveAsset, storeImage, storeProductImage } =
  await import("../../src/lib/server/assets");

const pngBytes = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
  "base64",
);

after(() => {
  closeDatabase();
  rmSync(directory, { recursive: true, force: true });
});

test("product draft privacy, cover/gallery asset visibility, publish, unpublish and delete", async () => {
  const created = createProduct(
    {
      title: "IndieKit",
      title_en: "IndieKit",
      description: "独立开发者工具箱",
      description_en: "An indie maker toolkit",
      publishDate: "2026-12-01",
      status: "已上线",
      status_en: "Live",
      tags: ["产品", "Web"],
      tags_en: ["Product", "Web"],
      externalUrl: "https://indiegeeker.com/",
      featured: true,
      body: "## 简介\n\n![演示](shot.png)",
      body_en: "## Overview\n\nBuilt for makers.",
    },
    "indie-kit",
  );
  assert.equal(created.status, "草稿");
  assert.equal(publishedProductBySlug("indie-kit"), undefined);

  const coverPath = join(directory, "cover.png");
  const shotPath = join(directory, "shot.png");
  writeFileSync(coverPath, pngBytes);
  writeFileSync(shotPath, pngBytes);

  const cover = await storeProductImage(
    created.id,
    { file: coverPath, name: "cover.png", size: pngBytes.length },
    "cover.png",
  );
  const shot = await storeProductImage(
    created.id,
    { file: shotPath, name: "shot.png", size: pngBytes.length },
    "shot.png",
  );

  // Draft assets stay private until published
  await assert.rejects(() => serveAsset(cover.id), /不存在/);
  assert.equal((await serveAsset(cover.id, true)).status, 200);

  const saved = saveProduct(
    created.id,
    {
      ...created.revision.data,
      cover: cover.id,
      gallery: [shot.id],
      assetMap: { "shot.png": shot.id },
    },
    "indie-kit",
    created.lock_version,
  );

  await publishProduct(
    saved.id,
    saved.latest_revision_id,
    saved.lock_version,
    randomUUID(),
  );

  assert.ok(publishedProductBySlug("indie-kit"));
  assert.equal(publishedProducts().length, 1);
  assert.equal((await serveAsset(cover.id)).status, 200);
  assert.equal((await serveAsset(shot.id)).status, 200);

  // Slug cannot change after first publish
  const live = detailProduct(saved.id);
  assert.throws(
    () =>
      saveProduct(
        live.id,
        live.revision.data,
        "renamed-slug",
        live.lock_version,
      ),
    /不可修改/,
  );

  // Backup & restore includes product_assets cleanly
  const backupDir = join(directory, "backup");
  const restoreDir = join(directory, "restored");
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/admin.ts", "backup", backupDir],
    { env: process.env },
  );
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/admin.ts", "restore", backupDir],
    { env: { ...process.env, CONTENT_DATA_DIR: restoreDir } },
  );
  assert.equal(existsSync(join(restoreDir, "assets", cover.id)), true);
  assert.equal(existsSync(join(restoreDir, "assets", shot.id)), true);

  // Unpublish hides product & assets
  await publishProduct(
    live.id,
    live.latest_revision_id,
    live.lock_version,
    randomUUID(),
    true,
  );
  assert.equal(publishedProductBySlug("indie-kit"), undefined);
  await assert.rejects(() => serveAsset(cover.id), /不存在/);

  // Delete removes DB records and asset files on disk
  await deleteProduct(live.id);
  assert.throws(() => detailProduct(live.id), /不存在/);
  assert.equal(existsSync(assetFile(cover.id)), false);
  assert.equal(existsSync(assetFile(shot.id)), false);
});

test("deleteArticle removes database rows and attached image files", async () => {
  const a = createArticle(
    { title: "待删除文章", publishDate: "2026-12-01", body: "content" },
    "delete-me-article",
  );
  const file = join(directory, "a.png");
  writeFileSync(file, pngBytes);
  const asset = await storeImage(
    a.id,
    { file, name: "a.png", size: pngBytes.length },
    "a.png",
  );
  assert.equal(existsSync(assetFile(asset.id)), true);

  await deleteArticle(a.id);
  assert.throws(() => detail(a.id), /不存在/);
  assert.equal(existsSync(assetFile(asset.id)), false);
});
