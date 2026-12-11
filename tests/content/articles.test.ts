import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
const directory = mkdtempSync(join(tmpdir(), "portfolio-content-"));
process.env.CONTENT_DATA_DIR = directory;
process.env.APP_ORIGIN = "http://127.0.0.1:4321";
const { openDatabase, closeDatabase, database } =
  await import("../../src/lib/server/db");
openDatabase(true).close();
const { createArticle, saveArticle, publishArticle, publishedBySlug, detail } =
  await import("../../src/lib/server/articles");
const { parseMarkdown } = await import("../../src/lib/server/import-markdown");
const { renderMarkdown } = await import("../../src/lib/server/markdown");
const { storeImage, serveAsset, relativePath } =
  await import("../../src/lib/server/assets");
const { setAdmin, login, checkWrite } =
  await import("../../src/lib/server/auth");
const base = {
  title: "测试文章",
  publishDate: "2026-09-19",
  body: "## 内容\n\nHello **world**.",
};
after(() => {
  closeDatabase();
  rmSync(directory, { recursive: true, force: true });
});
test("draft is private, published revision remains stable during editing", async () => {
  const a = createArticle(base, "revision-test");
  assert.equal(publishedBySlug(a.slug), undefined);
  await publishArticle(
    a.id,
    a.latest_revision_id,
    a.lock_version,
    randomUUID(),
  );
  const live = detail(a.id);
  const edited = saveArticle(
    a.id,
    { ...base, title: "未发布标题", body: "private changes" },
    a.slug,
    live.lock_version,
  );
  assert.equal(publishedBySlug(a.slug)!.revision.data.title, "测试文章");
  assert.equal(edited.status, "有未发布修改");
  await publishArticle(
    a.id,
    edited.latest_revision_id,
    edited.lock_version,
    randomUUID(),
  );
  assert.equal(publishedBySlug(a.slug)!.revision.data.title, "未发布标题");
});
test("publish retries are idempotent and conflicting request reuse is rejected", async () => {
  const a = createArticle(base, "idempotent");
  const request = randomUUID();
  const args = [a.id, a.latest_revision_id, a.lock_version, request] as const;
  assert.deepEqual(
    await publishArticle(...args),
    await publishArticle(...args),
  );
  await assert.rejects(
    () => publishArticle(a.id, a.latest_revision_id, 99, request),
    /请求标识/,
  );
});
test("version conflicts and cross-article revisions cannot publish", async () => {
  const a = createArticle(base, "conflict-a"),
    b = createArticle(base, "conflict-b");
  await assert.rejects(
    () =>
      publishArticle(a.id, b.latest_revision_id, a.lock_version, randomUUID()),
    /不属于/,
  );
  saveArticle(a.id, { ...base, title: "new" }, a.slug, a.lock_version);
  await assert.rejects(
    () =>
      publishArticle(a.id, a.latest_revision_id, a.lock_version, randomUUID()),
    /内容已经变更/,
  );
  assert.equal(publishedBySlug(a.slug), undefined);
});
test("database enforces cross-article published pointer", () => {
  const a = createArticle(base, "fk-a"),
    b = createArticle(base, "fk-b");
  assert.throws(() =>
    database()
      .prepare("UPDATE articles SET published_revision_id=? WHERE id=?")
      .run(b.latest_revision_id, a.id),
  );
});
test("unpublish hides detail and keeps the editable draft", async () => {
  const a = createArticle(base, "unpublish");
  await publishArticle(
    a.id,
    a.latest_revision_id,
    a.lock_version,
    randomUUID(),
  );
  const live = detail(a.id);
  await publishArticle(
    a.id,
    live.latest_revision_id,
    live.lock_version,
    randomUUID(),
    true,
  );
  assert.equal(publishedBySlug(a.slug), undefined);
  assert.equal(detail(a.id).status, "已下线");
});
test("invalid calendar dates and reserved or encoded slugs are rejected", () => {
  assert.throws(() =>
    createArticle({ ...base, publishDate: "2026-02-30" }, "bad-date"),
  );
  assert.throws(
    () => createArticle(base, "article-template", ["article-template"]),
    /已被使用/,
  );
  for (const slug of ["../test", "a/b", "%2f", "a?b"])
    assert.throws(() => createArticle(base, slug));
});
test("Markdown import handles headings, YAML and malformed or executable metadata", () => {
  assert.equal(
    parseMarkdown("# 原有文档\n\n正文", "test.md").title,
    "原有文档",
  );
  assert.equal(
    parseMarkdown(
      "---\ntitle: Title\npublishDate: 2026-09-18\n---\nText",
      "test.md",
    ).publishDate,
    "2026-09-18",
  );
  assert.throws(() => parseMarkdown("---\ntitle: [oops\n---\nText", "test.md"));
  assert.throws(
    () => parseMarkdown("---\nlayout: evil\n---\nText", "test.md"),
    /模板/,
  );
});
test("preview and public rendering sanitize executable HTML and preserve code", async () => {
  const a = createArticle(
    {
      ...base,
      body: '<script>alert(1)</script><img src="https://example.org/x.png" onerror="evil()">\n\n[bad](javascript:alert(1))\n\n```js\nconst x = "<script>";\n```',
    },
    "sanitize",
  );
  const output = await renderMarkdown(a.revision.data, a.id);
  assert.doesNotMatch(output.html, /<script|onerror|href="javascript:/);
  assert.match(output.html, /hljs/);
  assert.ok(output.warnings.length);
  assert.equal(
    (await renderMarkdown(a.revision.data, a.id, true)).html,
    output.html,
  );
});
test("missing relative and reference images block publish", async () => {
  const a = createArticle(
    { ...base, body: "![x][photo]\n\n[photo]: images/测试.png" },
    "missing",
  );
  await assert.rejects(
    () =>
      publishArticle(a.id, a.latest_revision_id, a.lock_version, randomUUID()),
    /补齐/,
  );
  const output = await renderMarkdown(a.revision.data, a.id, true);
  assert.match(output.issues[0], /images\/测试.png/);
});
test("private attachment becomes public only with published revision and is hidden on unpublish", async () => {
  const a = createArticle(
    { ...base, body: "![image](images/a.png)" },
    "assets",
  );
  const file = join(directory, "fixture.png");
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
    "base64",
  );
  writeFileSync(file, bytes);
  const image = await storeImage(
    a.id,
    { file, name: "a.png", size: bytes.length },
    "images/a.png",
  );
  await assert.rejects(() => serveAsset(image.id), /不存在/);
  assert.equal((await serveAsset(image.id, true)).status, 200);
  const saved = saveArticle(
    a.id,
    { ...a.revision.data, assetMap: { "images/a.png": image.id } },
    a.slug,
    a.lock_version,
  );
  await publishArticle(
    a.id,
    saved.latest_revision_id,
    saved.lock_version,
    randomUUID(),
  );
  assert.equal((await serveAsset(image.id)).status, 200);
  const live = detail(a.id);
  await publishArticle(
    a.id,
    live.latest_revision_id,
    live.lock_version,
    randomUUID(),
    true,
  );
  await assert.rejects(() => serveAsset(image.id), /不存在/);
});
test("attachment paths reject traversal and absolute paths", () => {
  for (const path of ["../x.png", "/tmp/x.png", "%2e%2e/x.png", "a\\..\\x.png"])
    assert.throws(() => relativePath(path));
  assert.equal(relativePath("./images/a%20b.png"), "images/a b.png");
});
test("administrator login and password reset invalidate sessions", async () => {
  await setAdmin("owner", "correct-password-123");
  await login("owner", "correct-password-123");
  await assert.rejects(() => login("owner", "wrong"), /错误/);
  database()
    .prepare("INSERT INTO sessions VALUES(?,?,?,?)")
    .run("test", 1, "csrf", Date.now() + 10000);
  await setAdmin("owner", "new-password-123", true);
  assert.equal(
    (
      database().prepare("SELECT count(*) n FROM sessions").get() as {
        n: number;
      }
    ).n,
    0,
  );
});
test("CSRF rejects missing token or incorrect origin", () => {
  const s = { csrf: "abc" };
  assert.throws(() =>
    checkWrite(new Request("http://127.0.0.1:4321", { method: "POST" }), s),
  );
  assert.throws(() =>
    checkWrite(
      new Request("http://127.0.0.1:4321", {
        method: "POST",
        headers: { origin: "https://evil.example", "x-csrf-token": "abc" },
      }),
      s,
    ),
  );
  checkWrite(
    new Request("http://127.0.0.1:4321", {
      method: "POST",
      headers: { origin: process.env.APP_ORIGIN!, "x-csrf-token": "abc" },
    }),
    s,
  );
});
