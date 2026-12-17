import type { APIRoute } from "astro";
import { getPublicSiteSettings } from "../lib/server/settings";

export const prerender = false;

export const GET: APIRoute = ({ site, url }) => {
  const origin = site ?? new URL(url.origin);
  const settings = getPublicSiteSettings();
  const sitemapUrl = new URL("/sitemap-index.xml", origin).href;
  const lines = [
    "User-agent: *",
    "Allow: /",
    // In personal compliance mode, omit /admin from robots.txt so scanners aren't tipped off
    // (Nginx handles /admin access control and returns 404 to public traffic).
    ...(settings.profile.personalComplianceMode ? [] : ["Disallow: /admin"]),
    "Disallow: /api/",
    "",
    `Sitemap: ${sitemapUrl}`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};
