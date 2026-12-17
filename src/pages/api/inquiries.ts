import type { APIRoute } from "astro";
import { AppError, failure, json, readJson } from "../../lib/server/http";
import { clientIpFromRequest, createInquiry } from "../../lib/server/leads";
import { config } from "../../lib/server/config";
import { getPublicSiteSettings } from "../../lib/server/settings";
import { notifyNewInquiry } from "../../lib/server/notify";

export const prerender = false;

function assertSameOrigin(request: Request, url: URL) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const allowed = new Set([url.origin]);
  try {
    allowed.add(config().origin);
  } catch {
    // ignore if APP_ORIGIN not set in edge check
  }
  if (!allowed.has(origin)) {
    throw new AppError(403, "ORIGIN", "非法跨站请求 / Invalid request origin");
  }
}

export const POST: APIRoute = async ({ request, url }) => {
  try {
    assertSameOrigin(request, url);
    const settings = getPublicSiteSettings();
    if (settings.profile.personalComplianceMode) {
      throw new AppError(404, "NOT_FOUND", "Not Found");
    }
    if (!settings.modules.contact) {
      throw new AppError(403, "DISABLED", "咨询表单当前未开放");
    }
    const body = await readJson(request);
    const record = createInquiry(body, clientIpFromRequest(request));
    // Fire-and-forget: notification problems never affect the visitor.
    void notifyNewInquiry(record).catch(() => {});
    return json({ ok: true, id: record.id, createdAt: record.created_at }, 201);
  } catch (error) {
    return failure(error);
  }
};
