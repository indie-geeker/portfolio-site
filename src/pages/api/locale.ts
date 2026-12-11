import type { APIRoute } from "astro";
import {
  LOCALE_COOKIE,
  localePath,
  parseLocaleCookie,
  stripLocalePrefix,
} from "../../lib/i18n";
import { config } from "../../lib/server/config";

export const prerender = false;

function safeRelativeTarget(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/";
  }
  return raw;
}

export const GET: APIRoute = ({ url, cookies }) => {
  const lang = parseLocaleCookie(url.searchParams.get("lang") ?? undefined) ?? "en";
  const nextRaw = safeRelativeTarget(url.searchParams.get("next"));
  const subPath = stripLocalePrefix(nextRaw);
  const target = localePath(lang, subPath);

  let secure = false;
  try {
    secure = config().secure;
  } catch {
    secure = url.protocol === "https:";
  }

  cookies.set(LOCALE_COOKIE, lang, {
    path: "/",
    httpOnly: false,
    secure,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "no-store",
    },
  });
};
