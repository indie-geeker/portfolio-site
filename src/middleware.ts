import { defineMiddleware } from "astro:middleware";
import { session, checkWrite } from "./lib/server/auth";
import { failure, AppError } from "./lib/server/http";
import { getPublicSiteSettings } from "./lib/server/settings";
import {
  LOCALE_COOKIE,
  LOCALE_VARY_HEADER,
  detectPreferredLocale,
  fromUrlLocale,
  isLocalizedSubPathEnabled,
  mapLegacyPublicPath,
  stripLocalePrefix,
} from "./lib/i18n";

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  const rawPath = context.url.pathname;
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath;
  const admin = path === "/admin" || path.startsWith("/admin/");
  const adminApi = path.startsWith("/api/admin/");
  const publicApi = path.startsWith("/api/") && !adminApi;

  const firstSeg = rawPath.split("/")[1];
  const urlLocale = fromUrlLocale(firstSeg);

  const bypassLocale =
    admin ||
    adminApi ||
    publicApi ||
    path === "/health" ||
    path === "/rss.xml" ||
    path === "/robots.txt" ||
    path.startsWith("/sitemap-") ||
    path.startsWith("/media/") ||
    path.startsWith("/og/") ||
    path.startsWith("/_astro/") ||
    path.startsWith("/_image") ||
    path.startsWith("/_server-islands");

  const dynamic =
    admin ||
    adminApi ||
    publicApi ||
    Boolean(urlLocale) ||
    path === "/" ||
    path === "/rss.xml" ||
    path.startsWith("/sitemap-") ||
    path.startsWith("/media/");

  try {
    if (admin || adminApi) {
      const s = session(context.cookies);
      context.locals.adminSession = s;
      const open =
        path === "/admin/login" ||
        path === "/api/admin/login" ||
        path === "/api/admin/session";
      if (!open && !s?.admin_id) {
        if (adminApi) throw new AppError(401, "AUTH", "请先登录");
        return context.redirect("/admin/login");
      }
      if (
        adminApi &&
        !["GET", "HEAD", "OPTIONS"].includes(context.request.method)
      ) {
        checkWrite(context.request, s);
      }
    }

    const publicSettings = !admin && !adminApi ? getPublicSiteSettings() : undefined;
    const preferZhDefault = Boolean(publicSettings?.profile.personalComplianceMode);

    // Redirect unprefixed & legacy public URLs to canonical SEO locale tree (/zh/... or /en/...)
    if (
      !bypassLocale &&
      !urlLocale &&
      ["GET", "HEAD"].includes(context.request.method)
    ) {
      const detected = detectPreferredLocale(
        context.request,
        context.cookies.get(LOCALE_COOKIE)?.value,
        { preferZhDefault },
      );
      const mapped = mapLegacyPublicPath(rawPath, detected.locale);
      if (mapped) {
        if (
          publicSettings &&
          !isLocalizedSubPathEnabled(stripLocalePrefix(mapped), publicSettings.modules)
        ) {
          return new Response("Not Found", {
            status: 404,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "X-Robots-Tag": "noindex, nofollow",
              "Cache-Control": "no-store",
            },
          });
        }
        const target = `${mapped}${context.url.search}`;
        return new Response(null, {
          status: 302,
          headers: {
            Location: target,
            Vary: LOCALE_VARY_HEADER,
            "Cache-Control": "no-store",
          },
        });
      }
    }

    if (urlLocale) {
      // Normalize `/zh` -> `/zh/` and `/en` -> `/en/`
      if (rawPath === "/zh" || rawPath === "/en") {
        return new Response(null, {
          status: 301,
          headers: {
            Location: `${rawPath}/${context.url.search}`,
            "Cache-Control": "no-store",
          },
        });
      }
      context.locals.locale = urlLocale;
      context.locals.siteSettings = publicSettings ?? getPublicSiteSettings();
    } else if (!bypassLocale) {
      const detected = detectPreferredLocale(
        context.request,
        context.cookies.get(LOCALE_COOKIE)?.value,
        { preferZhDefault },
      );
      context.locals.locale = detected.locale;
      context.locals.siteSettings = publicSettings ?? getPublicSiteSettings();
    }

    const response = await next();
    if (dynamic) response.headers.set("Cache-Control", "no-store");
    if (admin || adminApi) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      response.headers.set("X-Frame-Options", "DENY");
    }
    return response;
  } catch (e) {
    return failure(e);
  }
});
