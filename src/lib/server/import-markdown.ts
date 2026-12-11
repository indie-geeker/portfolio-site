import { readFile, mkdir, writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { posix, join } from "node:path";
import { database } from "./db";
import { config } from "./config";
import { parseDocument } from "yaml";
import { articleSchema } from "../content/article";
import {
  createArticle,
  saveArticle,
  hashRequest,
  operation,
  recordOperation,
  detail,
} from "./articles";
import { receiveUpload, storeImage, relativePath, assetFile } from "./assets";
import { AppError } from "./http";
import { renderMarkdown } from "./markdown";
export function parseMarkdown(text: string, filename: string) {
  return parseMarkdownDocument(text, filename).data;
}
function parseMarkdownDocument(text: string, filename: string) {
  let body = text.replace(/^\uFEFF/, "");
  let meta: Record<string, unknown> = {};
  if (/^---\r?\n/.test(body)) {
    const match = body.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!match) throw new AppError(422, "YAML", "文章头部缺少结束标记 ---");
    try {
      const doc = parseDocument(match[1], { uniqueKeys: true });
      if (doc.errors.length) throw doc.errors[0];
      const parsed = doc.toJS({ maxAliasCount: 0 });
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error();
      meta = parsed;
    } catch {
      throw new AppError(422, "YAML", "文章头部格式无效，请检查 YAML");
    }
    body = body.slice(match[0].length);
  }
  if ("layout" in meta)
    throw new AppError(422, "LAYOUT", "上传文章不能指定可执行模板 layout");
  const fields = [
    "title",
    "title_en",
    "description",
    "description_en",
    "publishDate",
    "tags",
    "read",
    "featured",
    "featuredOrder",
    "language",
  ];
  const data = Object.fromEntries(
    fields.filter((k) => k in meta).map((k) => [k, meta[k]]),
  );
  const dataWithBody = articleSchema.parse({
    ...data,
    title:
      data.title ??
      body.match(/^#\s+(.+)$/m)?.[1] ??
      posix.basename(filename).replace(/\.(md|markdown)$/i, ""),
    publishDate: data.publishDate ?? new Date().toISOString().slice(0, 10),
    body,
  });
  return {
    data: dataWithBody,
    coverPath: typeof meta.img === "string" ? meta.img : null,
  };
}
const importing = new Set<string>();
export async function importArticle(request: Request, reserved: string[]) {
  const upload = await receiveUpload(request);
  let lockedRequest: string | undefined;
  let createdId: string | undefined;
  try {
    const docs = upload.files.filter((f) => /\.(md|markdown)$/i.test(f.name));
    if (docs.length !== 1)
      throw new AppError(422, "DOCUMENT", "每次请选择一篇 Markdown 文档");
    const doc = docs[0];
    if (doc.size > 2 * 1024 * 1024)
      throw new AppError(413, "LIMIT", "Markdown 超过 2 MB");
    const bytes = await readFile(doc.file);
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new AppError(422, "ENCODING", "文档必须使用 UTF-8 编码");
    }
    const requestId = upload.fields.requestId;
    if (!requestId || !/^[\w-]{8,100}$/.test(requestId))
      throw new AppError(422, "REQUEST", "缺少导入请求标识");
    const fingerprint = hashRequest({
      text,
      files: await Promise.all(
        upload.files.map(async (f) => ({
          name: f.name,
          hash: hashRequest((await readFile(f.file)).toString("base64")),
        })),
      ),
    });
    if (importing.has(requestId))
      throw new AppError(409, "IMPORTING", "该导入正在处理中，请稍后重试");
    importing.add(requestId);
    lockedRequest = requestId;
    const previous = operation(requestId, fingerprint);
    if (previous && !previous.pending) return previous;
    const { data, coverPath } = parseMarkdownDocument(text, doc.name);
    const article = previous?.pending
      ? detail(previous.articleId)
      : database().transaction(() => {
          const draft = createArticle(
            data,
            `article-${randomUUID().slice(0, 8)}`,
            reserved,
          );
          recordOperation(requestId, "import", fingerprint, {
            pending: true,
            articleId: draft.id,
          });
          return draft;
        })();
    createdId = article.id;
    const documentPath = relativePath(doc.name),
      base = posix.dirname(documentPath);
    const used = new Set<string>();
    for (const file of upload.files.filter((f) => f !== doc)) {
      const relative = relativePath(
        posix.relative(base, relativePath(file.name)),
      );
      if (used.has(relative))
        throw new AppError(422, "DUPLICATE", "图片相对路径重复，请分别选择");
      used.add(relative);
      const asset = await storeImage(article.id, file, relative);
      data.assetMap[asset.path] = asset.id;
    }
    if (coverPath) {
      const path = relativePath(coverPath);
      if (!data.assetMap[path])
        throw new AppError(422, "COVER", "请同时选择文章封面图片");
      data.cover = data.assetMap[path];
    }
    const saved = saveArticle(
      article.id,
      data,
      article.slug,
      article.lock_version,
      reserved,
    );
    const rendered = await renderMarkdown(data, article.id, true);
    const result = {
      ...saved,
      issues: rendered.issues,
      warnings: rendered.warnings,
    };
    await mkdir(join(config().dataDir, "originals"), {
      recursive: true,
      mode: 0o700,
    });
    await writeFile(
      join(config().dataDir, "originals", `${article.id}.md`),
      bytes,
      { mode: 0o600 },
    );
    database()
      .prepare("UPDATE operations SET result=? WHERE request_id=?")
      .run(JSON.stringify(result), requestId);
    createdId = undefined;
    return result;
  } catch (error) {
    if (createdId) {
      const ids = (
        database()
          .prepare("SELECT id FROM assets WHERE article_id=?")
          .all(createdId) as { id: string }[]
      ).map((x) => x.id);
      database().transaction(() => {
        database()
          .prepare(
            "UPDATE articles SET latest_revision_id=NULL,published_revision_id=NULL WHERE id=?",
          )
          .run(createdId);
        database()
          .prepare(
            "DELETE FROM revision_assets WHERE revision_id IN (SELECT id FROM article_revisions WHERE article_id=?)",
          )
          .run(createdId);
        database()
          .prepare("DELETE FROM article_revisions WHERE article_id=?")
          .run(createdId);
        database()
          .prepare("DELETE FROM assets WHERE article_id=?")
          .run(createdId);
        database().prepare("DELETE FROM articles WHERE id=?").run(createdId);
        database()
          .prepare("DELETE FROM operations WHERE request_id=?")
          .run(lockedRequest);
      })();
      await Promise.all(ids.map((id) => unlink(assetFile(id)).catch(() => {})));
      await unlink(
        join(config().dataDir, "originals", `${createdId}.md`),
      ).catch(() => {});
    }
    throw error;
  } finally {
    if (lockedRequest) importing.delete(lockedRequest);
    await upload.cleanup();
  }
}
