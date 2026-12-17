import type { APIRoute } from "astro";
import {
  getVisibleBlogPosts,
  getVisibleProjects,
} from "../data/content-queries";
import { getPublicSiteSettings } from "../lib/server/settings";
import { localePath } from "../lib/i18n";

export const prerender = false;

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export const GET: APIRoute = async ({ site, url }) => {
  const origin = site ?? new URL(url.origin);
  const { modules } = getPublicSiteSettings();

  const entries: Array<{ subPath: string; lastmod?: string }> = [
    { subPath: "/" },
  ];
  if (modules.products) {
    entries.push({ subPath: "/work" });
    const projects = await getVisibleProjects();
    for (const p of projects) {
      entries.push({
        subPath: `/work/${encodeURIComponent(p.id)}`,
        lastmod: p.data.publishDate.toISOString().slice(0, 10),
      });
    }
  }
  if (modules.blog) {
    entries.push({ subPath: "/blog" });
    const posts = await getVisibleBlogPosts();
    for (const p of posts) {
      entries.push({
        subPath: `/blog/${p.slug.split("/").map(encodeURIComponent).join("/")}`,
        lastmod: p.data.publishDate.toISOString().slice(0, 10),
      });
    }
  }
  if (modules.lab) entries.push({ subPath: "/lab" });
  if (modules.about) entries.push({ subPath: "/about" });
  if (modules.contact) entries.push({ subPath: "/contact" });

  const nodes: string[] = [];
  for (const item of entries) {
    const zhHref = esc(new URL(localePath("zh-CN", item.subPath), origin).href);
    const enHref = esc(new URL(localePath("en", item.subPath), origin).href);
    const lastmodXml = item.lastmod ? `<lastmod>${item.lastmod}</lastmod>` : "";
    const linksXml =
      `<xhtml:link rel="alternate" hreflang="zh-CN" href="${zhHref}"/>` +
      `<xhtml:link rel="alternate" hreflang="en" href="${enHref}"/>` +
      `<xhtml:link rel="alternate" hreflang="x-default" href="${enHref}"/>`;

    nodes.push(`<url><loc>${zhHref}</loc>${lastmodXml}${linksXml}</url>`);
    nodes.push(`<url><loc>${enHref}</loc>${lastmodXml}${linksXml}</url>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">` +
    nodes.join("") +
    `</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};
