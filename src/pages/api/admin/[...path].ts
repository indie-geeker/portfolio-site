import type { APIRoute } from "astro";
import { z } from "zod";
import { json, failure, readJson, AppError } from "../../../lib/server/http";
import { newSession, login, logout } from "../../../lib/server/auth";
import {
  createArticle,
  deleteArticle,
  detail,
  listArticles,
  saveArticle,
  publishArticle,
  operation,
} from "../../../lib/server/articles";
import {
  createProduct,
  deleteProduct,
  detailProduct,
  listProducts,
  publishProduct,
  renderProductMarkdown,
  saveProduct,
} from "../../../lib/server/products";
import { reservedSlugs, legacyPosts } from "../../../lib/server/legacy-blog";
import {
  legacyProjects,
  reservedProductSlugs,
} from "../../../lib/server/legacy-projects";
import { importArticle } from "../../../lib/server/import-markdown";
import { renderMarkdown } from "../../../lib/server/markdown";
import { articleSchema } from "../../../lib/content/article";
import { productSchema } from "../../../lib/content/product";
import {
  receiveUpload,
  storeImage,
  storeProductImage,
  serveAsset,
} from "../../../lib/server/assets";
import { exportArticle } from "../../../lib/server/export";
import { readSiteSettings, saveSiteSettings } from "../../../lib/server/settings";
import { serveSiteAsset, storeSiteImage } from "../../../lib/server/site-assets";
import { notificationChannels, notifyNewInquiry, sampleInquiry } from "../../../lib/server/notify";
import {
  bulkUpdateInquiries,
  deleteInquiry,
  deleteSubscriber,
  listInquiries,
  listSubscribers,
  updateInquiry,
} from "../../../lib/server/leads";
import { randomUUID } from "node:crypto";
export const prerender = false;
const publishSchema = z.object({
  revisionId: z.string().uuid(),
  expectedVersion: z.number().int().positive(),
  requestId: z.string().uuid(),
});
export const ALL: APIRoute = async (context) => {
  try {
    const path = (context.params.path || "").split("/"),
      method = context.request.method;
    if (path[0] === "session" && method === "GET") {
      const s = context.locals.adminSession || newSession(context.cookies);
      return json({ authenticated: !!s.admin_id, csrf: s.csrf });
    }
    if (path[0] === "login" && method === "POST") {
      const b = z
        .object({
          username: z.string().min(1).max(80),
          password: z.string().min(1).max(200),
        })
        .parse(await readJson(context.request));
      await login(b.username, b.password);
      const s = newSession(context.cookies, 1);
      return json({ authenticated: true, csrf: s.csrf });
    }
    if (path[0] === "logout" && method === "POST") {
      logout(context.cookies);
      return json({ ok: true });
    }
    if (!context.locals.adminSession?.admin_id)
      throw new AppError(401, "AUTH", "请先登录");
    if (path[0] === "operations" && path[1] && method === "GET") {
      const op = operation(path[1]);
      if (!op) throw new AppError(404, "NOT_FOUND", "尚未找到已提交操作");
      return json(op);
    }
    if (path[0] === "assets" && path[1] && method === "GET")
      return (await serveSiteAsset(path[1], [], true)) ?? serveAsset(path[1], true);
    if (path[0] === "site-assets" && path.length === 1 && method === "POST") {
      const upload = await receiveUpload(context.request);
      try {
        if (upload.files.length !== 1)
          throw new AppError(422, "ONE_FILE", "请只选择一张图片");
        const asset = await storeSiteImage(upload.files[0]);
        return json(
          { asset: { ...asset, url: `/api/admin/assets/${asset.id}`, publicUrl: `/media/${asset.id}` } },
          201,
        );
      } finally {
        await upload.cleanup();
      }
    }
    if (path[0] === "imports" && method === "POST")
      return json(
        await importArticle(context.request, await reservedSlugs()),
        201,
      );
    if (path[0] === "articles") {
      if (path.length === 1) {
        if (method === "GET")
          return json({
            articles: listArticles(),
            legacy: (await legacyPosts()).map((p) => ({
              slug: p.id,
              title: p.data.title,
            })),
          });
        if (method === "POST")
          return json(
            createArticle(
              { publishDate: new Date().toISOString().slice(0, 10) },
              `article-${randomUUID().slice(0, 8)}`,
              await reservedSlugs(),
            ),
            201,
          );
      }
      const id = z.string().uuid().parse(path[1]);
      if (path.length === 2) {
        if (method === "GET") return json(detail(id));
        if (method === "DELETE") return json(await deleteArticle(id));
        if (method === "PUT") {
          const b = z
            .object({
              data: articleSchema,
              slug: z.string(),
              expectedVersion: z.number().int().positive(),
            })
            .parse(await readJson(context.request));
          return json(
            saveArticle(
              id,
              b.data,
              b.slug,
              b.expectedVersion,
              await reservedSlugs(),
            ),
          );
        }
      }
      if (path[2] === "preview" && method === "POST") {
        detail(id);
        const data = articleSchema.parse(await readJson(context.request));
        return json(await renderMarkdown(data, id, true));
      }
      if (["publish", "unpublish"].includes(path[2]) && method === "POST") {
        const b = publishSchema.parse(await readJson(context.request));
        return json(
          await publishArticle(
            id,
            b.revisionId,
            b.expectedVersion,
            b.requestId,
            path[2] === "unpublish",
            await reservedSlugs(),
          ),
        );
      }
      if (path[2] === "export" && method === "GET")
        return exportArticle(
          id,
          context.url.searchParams.get("version") === "published",
        );
      if (path[2] === "assets" && method === "POST") {
        detail(id);
        const upload = await receiveUpload(context.request);
        try {
          const assets = [];
          for (const file of upload.files)
            assets.push(
              await storeImage(id, file, upload.fields.path || file.name),
            );
          return json({ assets }, 201);
        } finally {
          await upload.cleanup();
        }
      }
    }
    if (path[0] === "products") {
      if (path.length === 1) {
        if (method === "GET")
          return json({
            products: listProducts(),
            legacy: (await legacyProjects()).map((p) => ({
              slug: p.id,
              title: p.data.title,
            })),
          });
        if (method === "POST")
          return json(
            createProduct(
              { publishDate: new Date().toISOString().slice(0, 10) },
              `product-${randomUUID().slice(0, 8)}`,
              await reservedProductSlugs(),
            ),
            201,
          );
      }
      const id = z.string().uuid().parse(path[1]);
      if (path.length === 2) {
        if (method === "GET") return json(detailProduct(id));
        if (method === "DELETE") return json(await deleteProduct(id));
        if (method === "PUT") {
          const b = z
            .object({
              data: productSchema,
              slug: z.string(),
              expectedVersion: z.number().int().positive(),
            })
            .parse(await readJson(context.request));
          return json(
            saveProduct(
              id,
              b.data,
              b.slug,
              b.expectedVersion,
              await reservedProductSlugs(),
            ),
          );
        }
      }
      if (path[2] === "preview" && method === "POST") {
        detailProduct(id);
        const data = productSchema.parse(await readJson(context.request));
        return json(await renderProductMarkdown(data, id, true));
      }
      if (["publish", "unpublish"].includes(path[2]) && method === "POST") {
        const b = publishSchema.parse(await readJson(context.request));
        return json(
          await publishProduct(
            id,
            b.revisionId,
            b.expectedVersion,
            b.requestId,
            path[2] === "unpublish",
            await reservedProductSlugs(),
          ),
        );
      }
      if (path[2] === "assets" && method === "POST") {
        detailProduct(id);
        const upload = await receiveUpload(context.request);
        try {
          const assets = [];
          for (const file of upload.files)
            assets.push(
              await storeProductImage(
                id,
                file,
                upload.fields.path || file.name,
              ),
            );
          return json({ assets }, 201);
        } finally {
          await upload.cleanup();
        }
      }
    }
    if (path[0] === "settings" && path.length === 1) {
      if (method === "GET") {
        const { settings, version, repairs } = readSiteSettings();
        return json({ settings, version, repairs });
      }
      if (method === "PUT")
        // If-Match carries the version the editor loaded; a mismatch → 409.
        return json(
          saveSiteSettings(await readJson(context.request), {
            expectedVersion: context.request.headers.get("if-match"),
          }),
        );
    }
    if (path[0] === "notifications" && path[1] === "test" && method === "POST") {
      if (!notificationChannels().length)
        throw new AppError(422, "NOT_CONFIGURED", "尚未配置通知渠道（NOTIFY_WEBHOOK_URL 或 RESEND_API_KEY + NOTIFY_EMAIL_TO）");
      return json({ results: await notifyNewInquiry(sampleInquiry()) });
    }
    if (path[0] === "inquiries") {
      if (path.length === 1 && method === "GET") {
        return json({ inquiries: listInquiries() });
      }
      if (path[1] === "bulk" && path.length === 2 && method === "POST") {
        return json(bulkUpdateInquiries(await readJson(context.request)));
      }
      if (path.length === 2) {
        const id = z.string().uuid().parse(path[1]);
        if (method === "PUT") {
          return json({
            inquiry: updateInquiry(id, await readJson(context.request)),
          });
        }
        if (method === "DELETE") {
          return json(deleteInquiry(id));
        }
      }
    }
    if (path[0] === "subscribers") {
      if (path.length === 1 && method === "GET") {
        return json({ subscribers: listSubscribers() });
      }
      if (path[1] === "export" && method === "GET") {
        const rows = listSubscribers();
        const escapeCsv = (value: string) =>
          `"${String(value ?? "").replace(/"/g, '""')}"`;
        const csv = [
          "email,locale,source,status,created_at",
          ...rows.map((r) =>
            [r.email, r.locale, r.source, r.status, r.created_at]
              .map(escapeCsv)
              .join(","),
          ),
        ].join("\n");
        return new Response(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="subscribers.csv"',
            "Cache-Control": "no-store",
          },
        });
      }
      if (path.length === 2 && method === "DELETE") {
        const id = z.string().uuid().parse(path[1]);
        return json(deleteSubscriber(id));
      }
    }
    throw new AppError(404, "NOT_FOUND", "接口不存在");
  } catch (e) {
    return failure(e);
  }
};
