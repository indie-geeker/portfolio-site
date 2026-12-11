import { after } from "node:test";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startSite } from "./production.ts";
const site = await startSite();
export const siteDir = join(site.directory, "rendered");
export const siteOrigin = site.origin;
let captured = false;
after(async () => site.stop());
// Production HTTP snapshots keep the existing HTML assertions while exercising SSR.
export async function buildSite() {
  if (captured) return;
  cpSync(join(process.cwd(), "dist/client"), siteDir, { recursive: true });
  for (const path of [
    "/",
    "/project",
    "/blog",
    "/rss.xml",
    "/robots.txt",
  ]) {
    const response = await fetch(site.origin + path);
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${path}`);
    const target =
      path.endsWith(".xml") || path.endsWith(".txt")
        ? join(siteDir, path)
        : join(siteDir, path, "index.html");
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, await response.text());
  }
  captured = true;
}
