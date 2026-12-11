import { createHash } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { database } from "./db";
import { AppError } from "./http";
import { assetFile, saveValidatedImage, type Uploaded } from "./assets";

/**
 * Images that belong to site settings rather than to an article or product —
 * currently the first-screen portrait. An upload stays private (admin preview only)
 * until the settings that reference it are saved.
 */

let schemaChecked = false;
function ensureSchema() {
  if (schemaChecked) return;
  // Mirrors migrations/005_site_assets.sql for servers started without db:migrate.
  database().exec(`CREATE TABLE IF NOT EXISTS site_assets(
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL DEFAULT 'photo',
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`);
  schemaChecked = true;
}

/** Longest edge for stored portraits; 2× the largest on-page display size. */
const PORTRAIT_MAX_EDGE = 1200;

/**
 * Re-encode a validated upload as a web-sized WebP: honours EXIF orientation,
 * caps the longest edge, and drops all metadata (GPS, camera, timestamps).
 * Returns null when re-encoding fails so the validated original is kept.
 */
async function optimizePortrait(file: string) {
  try {
    const data = await sharp(file, { animated: true })
      .rotate()
      .resize({
        width: PORTRAIT_MAX_EDGE,
        height: PORTRAIT_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
    return data;
  } catch (e) {
    console.warn("[site-assets] portrait optimisation failed, keeping original:", (e as Error).message);
    return null;
  }
}

export async function storeSiteImage(upload: Uploaded, kind = "photo") {
  ensureSchema();
  const saved = await saveValidatedImage(upload);
  const optimized = await optimizePortrait(assetFile(saved.id));
  if (optimized && optimized.length < saved.size * 1.05) {
    await writeFile(assetFile(saved.id), optimized, { mode: 0o600 });
    saved.mime = "image/webp";
    saved.size = optimized.length;
    saved.hash = createHash("sha256").update(optimized).digest("hex");
  }
  try {
    database()
      .prepare(
        "INSERT INTO site_assets(id, kind, mime, size, hash, created_at) VALUES(?,?,?,?,?,?)",
      )
      .run(saved.id, kind, saved.mime, saved.size, saved.hash, new Date().toISOString());
  } catch (e) {
    await unlink(assetFile(saved.id)).catch(() => {});
    throw e;
  }
  return { id: saved.id, mime: saved.mime, size: saved.size };
}

export function siteAssetExists(id: string): boolean {
  ensureSchema();
  return !!database().prepare("SELECT 1 FROM site_assets WHERE id=?").get(id);
}

/**
 * Serve a site asset. Public requests only get images the saved settings
 * currently reference; admin requests (privateAccess) can see any upload.
 * Returns null when the id is not a site asset so callers can fall through.
 */
export async function serveSiteAsset(
  id: string,
  publicIds: (string | null)[],
  privateAccess = false,
): Promise<Response | null> {
  ensureSchema();
  const row = database()
    .prepare("SELECT id, mime FROM site_assets WHERE id=?")
    .get(id) as { id: string; mime: string } | undefined;
  if (!row) return null;
  const isPublic = publicIds.includes(id);
  if (!privateAccess && !isPublic) throw new AppError(404, "NOT_FOUND", "附件不存在");
  return new Response(new Uint8Array(await readFile(assetFile(id))), {
    headers: {
      "Content-Type": row.mime,
      // Ids are never reused, so the live portrait can be cached safely.
      "Cache-Control": isPublic && !privateAccess ? "public, max-age=86400" : "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

/**
 * Remove portraits no longer referenced by the saved settings. Uploads younger
 * than an hour are kept so an unsaved upload in another tab is not lost.
 */
export async function pruneSiteAssets(keepIds: (string | null)[]) {
  ensureSchema();
  const keep = new Set(keepIds.filter(Boolean) as string[]);
  const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const db = database();
  const stale = (
    db.prepare("SELECT id FROM site_assets WHERE created_at < ?").all(cutoff) as { id: string }[]
  ).filter((r) => !keep.has(r.id));
  if (!stale.length) return;
  const remove = db.prepare("DELETE FROM site_assets WHERE id=?");
  db.transaction(() => stale.forEach((r) => remove.run(r.id)))();
  await Promise.all(stale.map((r) => unlink(assetFile(r.id)).catch(() => {})));
}
