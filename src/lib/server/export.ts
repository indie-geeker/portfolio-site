import { zipSync, strToU8 } from "fflate";
import { stringify } from "yaml";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { config } from "./config";
import { AppError } from "./http";
import { detail, revision } from "./articles";
import { assetFile, assetForArticle } from "./assets";
export async function exportArticle(id: string, published = false) {
  const a = detail(id);
  if (published && !a.published_revision_id)
    throw new AppError(404, "NOT_PUBLISHED", "文章尚未发布");
  const r =
    published && a.published_revision_id
      ? revision(a.published_revision_id)
      : a.revision;
  const { body, assetMap, cover, ...meta } = r.data;
  const files: Record<string, Uint8Array> = {};
  for (const [path, assetId] of Object.entries(assetMap)) {
    if (assetForArticle(assetId, id))
      files[path] = new Uint8Array(await readFile(assetFile(assetId)));
  }
  if (cover) {
    const asset = assetForArticle(cover, id);
    if (asset) {
      files[asset.path] = new Uint8Array(await readFile(assetFile(cover)));
      Object.assign(meta, { img: asset.path });
    }
  }
  const original = join(config().dataDir, "originals", `${id}.md`);
  if (existsSync(original))
    files["_original.md"] = new Uint8Array(await readFile(original));
  files["index.md"] = strToU8(`---\n${stringify(meta)}---\n${body}`);
  return new Response(new Uint8Array(zipSync(files)), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(a.slug)}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
