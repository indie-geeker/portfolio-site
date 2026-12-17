import type { APIRoute } from "astro";
import {
  LOCALE_COOKIE,
  LOCALE_VARY_HEADER,
  detectPreferredLocale,
  mapLegacyPublicPath,
} from "../../lib/i18n";
import { getPublicSiteSettings } from "../../lib/server/settings";

export const prerender = false;

export const GET: APIRoute = ({ request, cookies, url }) => {
  const settings = getPublicSiteSettings();
  if (!settings.modules.products) {
    return new Response("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store",
      },
    });
  }
  const { locale } = detectPreferredLocale(
    request,
    cookies.get(LOCALE_COOKIE)?.value,
    { preferZhDefault: settings.profile.personalComplianceMode },
  );
  const target = mapLegacyPublicPath(url.pathname, locale) || `/${locale === "zh-CN" ? "zh" : "en"}/work`;
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${target}${url.search}`,
      Vary: LOCALE_VARY_HEADER,
      "Cache-Control": "no-store",
    },
  });
};
