import type { APIRoute } from "astro";
import {
  LOCALE_COOKIE,
  LOCALE_VARY_HEADER,
  detectPreferredLocale,
  mapLegacyPublicPath,
} from "../../lib/i18n";

export const prerender = false;

export const GET: APIRoute = ({ request, cookies, url }) => {
  const { locale } = detectPreferredLocale(
    request,
    cookies.get(LOCALE_COOKIE)?.value,
  );
  const target = mapLegacyPublicPath(url.pathname, locale) || `/${locale === "zh-CN" ? "zh" : "en"}/blog`;
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${target}${url.search}`,
      Vary: LOCALE_VARY_HEADER,
      "Cache-Control": "no-store",
    },
  });
};
