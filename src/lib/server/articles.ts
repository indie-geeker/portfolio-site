import { randomUUID, createHash } from "node:crypto";
import {
  articleSchema,
  normalizeSlug,
  type ArticleInput,
  type ArticleSummary,
} from "../content/article";
import { database } from "./db";
import { AppError } from "./http";
import { renderMarkdown } from "./markdown";
import { relativePath, assetForArticle, deleteAssetFiles } from "./assets";
export type Article = {
  id: string;
  slug: string;
  latest_revision_id: string;
  published_revision_id: string | null;
  lock_version: number;
  first_published_at: string | null;
  created_at: string;
};
export const hashRequest = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function getArticle(id: string) {
  const a = database().prepare("SELECT * FROM articles WHERE id=?").get(id) as
    Article | undefined;
  if (!a) throw new AppError(404, "NOT_FOUND", "文章不存在");
  return a;
}
export function revision(id: string) {
  const r = database()
    .prepare("SELECT * FROM article_revisions WHERE id=?")
    .get(id) as
    | { id: string; article_id: string; data: string; created_at: string }
    | undefined;
  if (!r) throw new AppError(404, "NOT_FOUND", "修订不存在");
  return { ...r, data: JSON.parse(r.data) as ArticleInput };
}
export function detail(id: string) {
  const a = getArticle(id);
  return {
    ...a,
    revision: revision(a.latest_revision_id),
    status: !a.published_revision_id
      ? a.first_published_at
        ? "已下线"
        : "草稿"
      : a.published_revision_id === a.latest_revision_id
        ? "已发布"
        : "有未发布修改",
    assets: database()
      .prepare(
        "SELECT id,path,mime FROM assets WHERE article_id=? ORDER BY created_at",
      )
      .all(id),
  };
}
function validateSlug(value: string, reserved: string[], id?: string) {
  let slug: string;
  try {
    slug = normalizeSlug(value);
  } catch (e) {
    throw new AppError(422, "SLUG", (e as Error).message);
  }
  if (
    reserved.some((s) => s.normalize("NFKC").toLowerCase() === slug) ||
    database()
      .prepare("SELECT id FROM articles WHERE slug=? AND id!=?")
      .get(slug, id || "")
  )
    throw new AppError(409, "SLUG_CONFLICT", "链接标识已被使用");
  return slug;
}
function insertRevision(articleId: string, data: ArticleInput) {
  for (const path of Object.keys(data.assetMap))
    if (relativePath(path) !== path)
      throw new AppError(422, "PATH", "附件映射必须使用规范的相对路径");
  for (const id of [
    ...Object.values(data.assetMap),
    ...(data.cover ? [data.cover] : []),
  ])
    if (!assetForArticle(id, articleId))
      throw new AppError(422, "ASSET", "附件不属于该文章");
  const id = randomUUID();
  database()
    .prepare("INSERT INTO article_revisions VALUES(?,?,?,?)")
    .run(id, articleId, JSON.stringify(data), new Date().toISOString());
  return id;
}
export function createArticle(
  data: unknown,
  slug: string,
  reserved: string[] = [],
) {
  const parsed = articleSchema.parse(data);
  const id = randomUUID();
  database().transaction(() => {
    const normalized = validateSlug(slug, reserved);
    database()
      .prepare("INSERT INTO articles(id,slug,created_at) VALUES(?,?,?)")
      .run(id, normalized, new Date().toISOString());
    const rev = insertRevision(id, parsed);
    database()
      .prepare(
        "UPDATE articles SET latest_revision_id=?, lock_version=1 WHERE id=?",
      )
      .run(rev, id);
  })();
  return detail(id);
}
export function saveArticle(
  id: string,
  value: unknown,
  slug: string,
  expected: number,
  reserved: string[] = [],
) {
  const data = articleSchema.parse(value);
  database().transaction(() => {
    const a = getArticle(id);
    if (a.lock_version !== expected)
      throw new AppError(409, "VERSION", "文章已在其他页面更新，请重新打开");
    const normalized = validateSlug(slug, reserved, id);
    if (a.first_published_at && normalized !== a.slug)
      throw new AppError(409, "SLUG_LOCKED", "已发布文章的链接不可修改");
    const rev = insertRevision(id, data);
    database()
      .prepare(
        "UPDATE articles SET slug=?,latest_revision_id=?,lock_version=lock_version+1 WHERE id=?",
      )
      .run(normalized, rev, id);
  })();
  return detail(id);
}
export function operation(id: string, digest?: string) {
  const op = database()
    .prepare("SELECT * FROM operations WHERE request_id=?")
    .get(id) as { digest: string; result: string } | undefined;
  if (op && digest && digest !== op.digest)
    throw new AppError(409, "REQUEST_CONFLICT", "请求标识已被其他操作使用");
  return op ? JSON.parse(op.result) : undefined;
}
export function recordOperation(
  id: string,
  action: string,
  digest: string,
  result: unknown,
) {
  database()
    .prepare("INSERT INTO operations VALUES(?,?,?,?,?)")
    .run(id, action, digest, JSON.stringify(result), new Date().toISOString());
}
export async function publishArticle(
  id: string,
  revisionId: string,
  expected: number,
  requestId: string,
  unpublish = false,
  reserved: string[] = [],
) {
  const digest = hashRequest({ id, revisionId, expected, unpublish });
  const previous = operation(requestId, digest);
  if (previous) return previous;
  const rev = revision(revisionId);
  if (rev.article_id !== id)
    throw new AppError(422, "REVISION", "修订不属于该文章");
  const rendered = unpublish ? null : await renderMarkdown(rev.data, id);
  if (
    !unpublish &&
    (!rev.data.title.trim() || !rev.data.body.trim() || rendered!.issues.length)
  )
    throw new AppError(
      422,
      "PUBLISH",
      "请补齐标题、正文和图片后发布",
      rendered!.issues,
    );
  return database().transaction(() => {
    const repeat = operation(requestId, digest);
    if (repeat) return repeat;
    const a = getArticle(id);
    if (
      database()
        .prepare(
          "SELECT 1 FROM operations WHERE action='import' AND json_extract(result,'$.pending')=1 AND json_extract(result,'$.articleId')=?",
        )
        .get(id)
    )
      throw new AppError(409, "IMPORTING", "文档还在导入，请完成导入后再发布");
    if (a.lock_version !== expected || a.latest_revision_id !== revisionId)
      throw new AppError(409, "VERSION", "内容已经变更，请重新保存后发布");
    validateSlug(a.slug, reserved, id);
    if (rendered) {
      database()
        .prepare("DELETE FROM revision_assets WHERE revision_id=?")
        .run(revisionId);
      for (const assetId of rendered.assetIds) {
        if (!assetForArticle(assetId, id))
          throw new AppError(422, "ASSET", "附件无效");
        database()
          .prepare("INSERT INTO revision_assets VALUES(?,?)")
          .run(revisionId, assetId);
      }
    }
    database()
      .prepare(
        "UPDATE articles SET published_revision_id=?, first_published_at=CASE WHEN ? THEN first_published_at ELSE COALESCE(first_published_at,?) END, lock_version=lock_version+1 WHERE id=?",
      )
      .run(
        unpublish ? null : revisionId,
        unpublish ? 1 : 0,
        new Date().toISOString(),
        id,
      );
    const result = {
      articleId: id,
      revisionId: unpublish ? null : revisionId,
      url: `/blog/${encodeURIComponent(a.slug)}`,
      version: expected + 1,
    };
    recordOperation(
      requestId,
      unpublish ? "unpublish" : "publish",
      digest,
      result,
    );
    return result;
  })();
}
export async function deleteArticle(id: string) {
  const assetIds = database().transaction(() => {
    getArticle(id);
    const rows = database()
      .prepare("SELECT id FROM assets WHERE article_id=?")
      .all(id) as { id: string }[];
    database()
      .prepare(
        "UPDATE articles SET latest_revision_id=NULL, published_revision_id=NULL WHERE id=?",
      )
      .run(id);
    database()
      .prepare(
        "DELETE FROM revision_assets WHERE revision_id IN (SELECT id FROM article_revisions WHERE article_id=?)",
      )
      .run(id);
    database().prepare("DELETE FROM assets WHERE article_id=?").run(id);
    database()
      .prepare("DELETE FROM article_revisions WHERE article_id=?")
      .run(id);
    database().prepare("DELETE FROM articles WHERE id=?").run(id);
    return rows.map((row) => row.id);
  })();
  await deleteAssetFiles(assetIds);
  return { deleted: true, id };
}
export function listArticles() {
  return (
    database()
      .prepare(
        "SELECT id FROM articles WHERE id NOT IN (SELECT json_extract(result,'$.articleId') FROM operations WHERE action='import' AND json_extract(result,'$.pending')=1) ORDER BY created_at DESC",
      )
      .all() as { id: string }[]
  ).map((a) => detail(a.id));
}
export function publishedArticles(): ArticleSummary[] {
  return (
    database()
      .prepare(
        "SELECT a.slug,r.data FROM articles a JOIN article_revisions r ON r.id=a.published_revision_id",
      )
      .all() as { slug: string; data: string }[]
  ).map((r) => {
    const d = JSON.parse(r.data) as ArticleInput;
    return {
      slug: r.slug,
      source: "database",
      data: { ...d, publishDate: new Date(d.publishDate) },
    };
  });
}
export function publishedBySlug(slug: string) {
  const a = database()
    .prepare(
      "SELECT * FROM articles WHERE slug=? AND published_revision_id IS NOT NULL",
    )
    .get(slug) as Article | undefined;
  return a
    ? { article: a, revision: revision(a.published_revision_id!) }
    : undefined;
}
