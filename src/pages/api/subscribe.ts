import type { APIRoute } from "astro";
import { AppError, failure, json, readJson } from "../../lib/server/http";
import { clientIpFromRequest, subscribeEmail } from "../../lib/server/leads";
import { config } from "../../lib/server/config";
import { getPublicSiteSettings } from "../../lib/server/settings";

export const prerender = false;

function assertSameOrigin(request: Request, url: URL) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const allowed = new Set([url.origin]);
  try {
    allowed.add(config().origin);
  } catch {
    // ignore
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
    if (!settings.modules.newsletter) {
      throw new AppError(403, "DISABLED", "邮件订阅当前未开放");
    }
    const body = await readJson(request);
    const result = subscribeEmail(body, clientIpFromRequest(request));
    return json(result, result.alreadyExists ? 200 : 201);
  } catch (error) {
    return failure(error);
  }
};
