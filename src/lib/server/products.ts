import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { normalizeSlug } from "../content/article";
import {
  productSchema,
  type ProductInput,
  type ProductSummary,
} from "../content/product";
import { database } from "./db";
import { AppError } from "./http";
import { hashRequest, operation, recordOperation } from "./articles";
import {
  assetFile,
  assetForProduct,
  deleteAssetFiles,
  relativePath,
} from "./assets";
import { renderMarkdownBody } from "./markdown";

export type ProductRecord = {
  id: string;
  slug: string;
  latest_revision_id: string;
  published_revision_id: string | null;
  lock_version: number;
  first_published_at: string | null;
  created_at: string;
};

export function getProduct(id: string) {
  const row = database()
    .prepare("SELECT * FROM products WHERE id=?")
    .get(id) as ProductRecord | undefined;
  if (!row) throw new AppError(404, "NOT_FOUND", "产品不存在");
  return row;
}

export function productRevision(id: string) {
  const row = database()
    .prepare("SELECT * FROM product_revisions WHERE id=?")
    .get(id) as
    | { id: string; product_id: string; data: string; created_at: string }
    | undefined;
  if (!row) throw new AppError(404, "NOT_FOUND", "产品修订不存在");
  return { ...row, data: JSON.parse(row.data) as ProductInput };
}

export function detailProduct(id: string) {
  const p = getProduct(id);
  return {
    ...p,
    revision: productRevision(p.latest_revision_id),
    status: !p.published_revision_id
      ? p.first_published_at
        ? "已下线"
        : "草稿"
      : p.published_revision_id === p.latest_revision_id
        ? "已发布"
        : "有未发布修改",
    assets: database()
      .prepare(
        "SELECT id,path,mime FROM product_assets WHERE product_id=? ORDER BY created_at",
      )
      .all(id) as { id: string; path: string; mime: string }[],
  };
}

function validateProductSlug(value: string, reserved: string[], id?: string) {
  let slug: string;
  try {
    slug = normalizeSlug(value);
  } catch (e) {
    throw new AppError(422, "SLUG", (e as Error).message);
  }
  if (
    reserved.some((s) => s.normalize("NFKC").toLowerCase() === slug) ||
    database()
      .prepare("SELECT id FROM products WHERE slug=? AND id!=?")
      .get(slug, id || "")
  )
    throw new AppError(409, "SLUG_CONFLICT", "产品链接标识已被使用");
  return slug;
}

function insertProductRevision(productId: string, data: ProductInput) {
  for (const path of Object.keys(data.assetMap))
    if (relativePath(path) !== path)
      throw new AppError(422, "PATH", "附件映射必须使用规范的相对路径");
  const referencedIds = [
    ...Object.values(data.assetMap),
    ...(data.cover ? [data.cover] : []),
    ...data.gallery,
  ];
  for (const assetId of referencedIds)
    if (!assetForProduct(assetId, productId))
      throw new AppError(422, "ASSET", "图片附件不属于该产品");
  const id = randomUUID();
  database()
    .prepare("INSERT INTO product_revisions VALUES(?,?,?,?)")
    .run(id, productId, JSON.stringify(data), new Date().toISOString());
  return id;
}

export function createProduct(
  data: unknown,
  slug: string,
  reserved: string[] = [],
) {
  const parsed = productSchema.parse(data);
  const id = randomUUID();
  database().transaction(() => {
    const normalized = validateProductSlug(slug, reserved);
    database()
      .prepare("INSERT INTO products(id,slug,created_at) VALUES(?,?,?)")
      .run(id, normalized, new Date().toISOString());
    const rev = insertProductRevision(id, parsed);
    database()
      .prepare(
        "UPDATE products SET latest_revision_id=?, lock_version=1 WHERE id=?",
      )
      .run(rev, id);
  })();
  return detailProduct(id);
}

export function saveProduct(
  id: string,
  value: unknown,
  slug: string,
  expected: number,
  reserved: string[] = [],
) {
  const data = productSchema.parse(value);
  database().transaction(() => {
    const p = getProduct(id);
    if (p.lock_version !== expected)
      throw new AppError(409, "VERSION", "产品已在其他页面更新，请重新打开");
    const normalized = validateProductSlug(slug, reserved, id);
    if (p.first_published_at && normalized !== p.slug)
      throw new AppError(409, "SLUG_LOCKED", "已发布产品的链接不可修改");
    const rev = insertProductRevision(id, data);
    database()
      .prepare(
        "UPDATE products SET slug=?,latest_revision_id=?,lock_version=lock_version+1 WHERE id=?",
      )
      .run(normalized, rev, id);
  })();
  return detailProduct(id);
}

export async function renderProductMarkdown(
  data: ProductInput,
  productId: string,
  preview = false,
) {
  const hasAsset = (assetId: string) =>
    Boolean(assetForProduct(assetId, productId));
  const zh = await renderMarkdownBody(
    {
      body: data.body,
      assetMap: data.assetMap,
      cover: data.cover,
      hasAsset,
    },
    preview,
  );
  const en = data.body_en.trim()
    ? await renderMarkdownBody(
        {
          body: data.body_en,
          assetMap: data.assetMap,
          hasAsset,
        },
        preview,
      )
    : { html: "", issues: [], warnings: [], assetIds: [] };

  const issues = [...zh.issues, ...en.issues];
  const warnings = [...zh.warnings, ...en.warnings];
  const ids = new Set<string>([...zh.assetIds, ...en.assetIds]);

  for (const galleryId of data.gallery) {
    if (!hasAsset(galleryId) || !existsSync(assetFile(galleryId)))
      issues.push("画廊图片不存在");
    else ids.add(galleryId);
  }

  return {
    html: zh.html,
    html_en: en.html,
    issues: [...new Set(issues)],
    warnings: [...new Set(warnings)],
    assetIds: [...ids],
  };
}

export async function publishProduct(
  id: string,
  revisionId: string,
  expected: number,
  requestId: string,
  unpublish = false,
  reserved: string[] = [],
) {
  const digest = hashRequest({
    kind: "product",
    id,
    revisionId,
    expected,
    unpublish,
  });
  const previous = operation(requestId, digest);
  if (previous) return previous;

  const rev = productRevision(revisionId);
  if (rev.product_id !== id)
    throw new AppError(422, "REVISION", "修订不属于该产品");

  const rendered = unpublish
    ? null
    : await renderProductMarkdown(rev.data, id);
  if (
    !unpublish &&
    (!rev.data.title.trim() ||
      !rev.data.description.trim() ||
      rendered!.issues.length)
  ) {
    const missing: string[] = [];
    if (!rev.data.title.trim()) missing.push("请填写产品标题");
    if (!rev.data.description.trim()) missing.push("请填写产品简介");
    throw new AppError(
      422,
      "PUBLISH",
      "请补齐产品标题、简介和图片后发布",
      [...missing, ...rendered!.issues],
    );
  }

  return database().transaction(() => {
    const repeat = operation(requestId, digest);
    if (repeat) return repeat;
    const p = getProduct(id);
    if (p.lock_version !== expected || p.latest_revision_id !== revisionId)
      throw new AppError(409, "VERSION", "内容已经变更，请重新保存后发布");
    validateProductSlug(p.slug, reserved, id);
    if (rendered) {
      database()
        .prepare("DELETE FROM product_revision_assets WHERE revision_id=?")
        .run(revisionId);
      for (const assetId of rendered.assetIds) {
        if (!assetForProduct(assetId, id))
          throw new AppError(422, "ASSET", "图片附件无效");
        database()
          .prepare("INSERT INTO product_revision_assets VALUES(?,?)")
          .run(revisionId, assetId);
      }
    }
    database()
      .prepare(
        "UPDATE products SET published_revision_id=?, first_published_at=CASE WHEN ? THEN first_published_at ELSE COALESCE(first_published_at,?) END, lock_version=lock_version+1 WHERE id=?",
      )
      .run(
        unpublish ? null : revisionId,
        unpublish ? 1 : 0,
        new Date().toISOString(),
        id,
      );
    const result = {
      productId: id,
      revisionId: unpublish ? null : revisionId,
      url: `/detail/${encodeURIComponent(p.slug)}`,
      version: expected + 1,
    };
    recordOperation(
      requestId,
      unpublish ? "unpublish_product" : "publish_product",
      digest,
      result,
    );
    return result;
  })();
}

export async function deleteProduct(id: string) {
  const assetIds = database().transaction(() => {
    getProduct(id);
    const rows = database()
      .prepare("SELECT id FROM product_assets WHERE product_id=?")
      .all(id) as { id: string }[];
    database()
      .prepare(
        "UPDATE products SET latest_revision_id=NULL, published_revision_id=NULL WHERE id=?",
      )
      .run(id);
    database()
      .prepare(
        "DELETE FROM product_revision_assets WHERE revision_id IN (SELECT id FROM product_revisions WHERE product_id=?)",
      )
      .run(id);
    database()
      .prepare("DELETE FROM product_assets WHERE product_id=?")
      .run(id);
    database()
      .prepare("DELETE FROM product_revisions WHERE product_id=?")
      .run(id);
    database().prepare("DELETE FROM products WHERE id=?").run(id);
    return rows.map((row) => row.id);
  })();
  await deleteAssetFiles(assetIds);
  return { deleted: true, id };
}

export function listProducts() {
  return (
    database()
      .prepare("SELECT id FROM products ORDER BY created_at DESC")
      .all() as { id: string }[]
  ).map((p) => detailProduct(p.id));
}

export function publishedProducts(): ProductSummary[] {
  return (
    database()
      .prepare(
        "SELECT p.slug, r.data FROM products p JOIN product_revisions r ON r.id=p.published_revision_id",
      )
      .all() as { slug: string; data: string }[]
  ).map((row) => {
    const d = JSON.parse(row.data) as ProductInput;
    return {
      id: row.slug,
      slug: row.slug,
      source: "database",
      data: {
        title: d.title,
        title_en: d.title_en || undefined,
        description: d.description,
        description_en: d.description_en || undefined,
        publishDate: new Date(d.publishDate),
        status: d.status || undefined,
        status_en: d.status_en || undefined,
        tags: d.tags,
        tags_en: d.tags_en,
        concept: d.concept,
        cover: d.cover ? `/media/${d.cover}` : null,
        gallery: d.gallery.map((assetId) => `/media/${assetId}`),
        externalUrl: d.externalUrl || undefined,
        featured: d.featured,
        featuredOrder: d.featuredOrder,
        draft: false,
        role: d.role || undefined,
        role_en: d.role_en || undefined,
        client: d.client || undefined,
        client_en: d.client_en || undefined,
        timeline: d.timeline || undefined,
        timeline_en: d.timeline_en || undefined,
        outcome: d.outcome || undefined,
        outcome_en: d.outcome_en || undefined,
        category: d.category || undefined,
        repoUrl: d.repoUrl || undefined,
        techStack: Array.isArray(d.techStack) ? d.techStack : [],
      },
    };
  });
}

export function publishedProductBySlug(slug: string) {
  const p = database()
    .prepare(
      "SELECT * FROM products WHERE slug=? AND published_revision_id IS NOT NULL",
    )
    .get(slug) as ProductRecord | undefined;
  return p
    ? { product: p, revision: productRevision(p.published_revision_id!) }
    : undefined;
}
