export type Locale = "zh-CN" | "en";
export type UrlLocale = "zh" | "en";

export const LOCALE_COOKIE = "site_locale";

/** Country codes treated as Chinese-region default visitors */
const CHINA_REGION_CODES = new Set(["CN", "HK", "MO", "TW"]);

/** Common CDN / reverse-proxy geo country headers */
const GEO_COUNTRY_HEADERS = [
  "cf-ipcountry",
  "x-vercel-ip-country",
  "x-country-code",
  "geoip-country-code",
  "x-geo-country",
  "x-appengine-country",
  "fastly-geo-country",
  "fly-client-country",
  "cloudfront-viewer-country",
  "x-client-country",
] as const;

export function toUrlLocale(locale: Locale): UrlLocale {
  return locale === "zh-CN" ? "zh" : "en";
}

export function fromUrlLocale(segment: string | undefined): Locale | null {
  if (segment === "zh") return "zh-CN";
  if (segment === "en") return "en";
  return null;
}

export function parseLocaleCookie(value: string | undefined): Locale | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "zh-cn" || normalized === "zh") return "zh-CN";
  if (normalized === "en" || normalized.startsWith("en-")) return "en";
  return null;
}

/**
 * Resolves visitor default locale:
 * 1. Explicit user choice cookie (`site_locale`)
 * 2. Reverse proxy / CDN country header: China region -> zh-CN, all other valid countries -> en
 * 3. Fallback when no country header is present (e.g. local dev / direct Node): Accept-Language `zh*` -> zh-CN, else `en`
 */
export function detectPreferredLocale(
  request: Request,
  cookieValue?: string,
  options?: { preferZhDefault?: boolean },
): { locale: Locale; source: "cookie" | "geo" | "accept-language" | "default"; country?: string } {
  const fromCookie = parseLocaleCookie(cookieValue);
  if (fromCookie) {
    return { locale: fromCookie, source: "cookie" };
  }

  // In personal ICP compliance mode, default un-cookied root traffic to Chinese so
  // domestic inspection crawlers (often without geo/Accept-Language headers) land on /zh/.
  if (options?.preferZhDefault) {
    return { locale: "zh-CN", source: "default" };
  }

  for (const header of GEO_COUNTRY_HEADERS) {
    const raw = request.headers.get(header)?.trim().toUpperCase();
    if (raw && /^[A-Z]{2}$/.test(raw) && raw !== "XX" && raw !== "T1") {
      return {
        locale: CHINA_REGION_CODES.has(raw) ? "zh-CN" : "en",
        source: "geo",
        country: raw,
      };
    }
  }

  const acceptLanguage = request.headers.get("accept-language") || "";
  if (acceptLanguage) {
    const primary = acceptLanguage
      .split(",")
      .map((part) => {
        const [tag, ...params] = part.trim().split(";");
        const qParam = params.find((p) => p.trim().startsWith("q="));
        const q = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
        return {
          tag: tag.trim().toLowerCase(),
          q: Number.isFinite(q) ? q : 0,
        };
      })
      .filter((item) => item.tag && item.q > 0)
      .sort((a, b) => b.q - a.q)[0];

    if (primary?.tag.startsWith("zh")) {
      return { locale: "zh-CN", source: "accept-language" };
    }
    if (primary) {
      return { locale: "en", source: "accept-language" };
    }
  }

  return { locale: "en", source: "default" };
}

/**
 * Builds canonical localized internal path (e.g. `localePath("zh-CN", "/work")` -> `"/zh/work"`).
 */
export function localePath(locale: Locale, subPath = "/"): string {
  const prefix = `/${toUrlLocale(locale)}`;
  const clean = subPath.startsWith("/") ? subPath : `/${subPath}`;
  if (clean === "/" || clean === "") return `${prefix}/`;
  return `${prefix}${clean}`;
}

/**
 * Maps an unprefixed or legacy public path to its canonical localized path.
 * Returns null if the path is not a recognized public page route.
 */
export function mapLegacyPublicPath(pathname: string, locale: Locale): string | null {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (trimmed === "/" || trimmed === "") return localePath(locale, "/");
  if (trimmed === "/project" || trimmed === "/work") return localePath(locale, "/work");
  if (trimmed.startsWith("/detail/")) {
    const slug = trimmed.slice("/detail/".length);
    return slug ? localePath(locale, `/work/${slug}`) : localePath(locale, "/work");
  }
  if (trimmed.startsWith("/work/")) {
    return localePath(locale, trimmed);
  }
  if (trimmed === "/blog" || trimmed.startsWith("/blog/")) {
    return localePath(locale, trimmed);
  }
  if (trimmed === "/lab" || trimmed === "/about" || trimmed === "/contact") {
    return localePath(locale, trimmed);
  }
  return null;
}

/**
 * Strips `/zh` or `/en` prefix from a localized pathname so alternate hreflang URLs can be built cleanly.
 */
export function stripLocalePrefix(pathname: string): string {
  if (pathname === "/zh" || pathname === "/zh/") return "/";
  if (pathname === "/en" || pathname === "/en/") return "/";
  if (pathname.startsWith("/zh/")) return pathname.slice(3) || "/";
  if (pathname.startsWith("/en/")) return pathname.slice(3) || "/";
  return pathname || "/";
}

export function isLocalizedSubPathEnabled(
  subPath: string,
  modules: {
    products: boolean;
    blog: boolean;
    lab: boolean;
    about: boolean;
    contact: boolean;
  },
): boolean {
  const clean = subPath.length > 1 ? subPath.replace(/\/+$/, "") : subPath;
  if (clean === "/work" || clean.startsWith("/work/")) return modules.products;
  if (clean === "/blog" || clean.startsWith("/blog/")) return modules.blog;
  if (clean === "/lab" || clean.startsWith("/lab/")) return modules.lab;
  if (clean === "/about" || clean.startsWith("/about/")) return modules.about;
  if (clean === "/contact" || clean.startsWith("/contact/")) return modules.contact;
  return true;
}

export function pickText(locale: Locale, zh: string | undefined, en?: string | undefined): string {
  if (locale === "zh-CN") return (zh || en || "").trim();
  return (en || zh || "").trim();
}

export const LOCALE_VARY_HEADER =
  "Cookie, Accept-Language, CF-IPCountry, X-Vercel-IP-Country, X-Country-Code, X-Geo-Country";
