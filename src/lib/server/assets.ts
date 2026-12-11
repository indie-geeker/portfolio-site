import { randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, rename, unlink } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { join, posix } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import Busboy from "busboy";
import { fileTypeFromFile } from "file-type";
import { imageSize } from "image-size";
import { database } from "./db";
import { config } from "./config";
import { AppError } from "./http";
export interface Asset {
  id: string;
  article_id: string;
  path: string;
  mime: string;
  size: number;
  hash: string;
}
export function relativePath(input: string) {
  let path: string;
  try {
    path = decodeURIComponent(input).normalize("NFC").replace(/\\/g, "/");
  } catch {
    throw new AppError(422, "PATH", "文件路径编码无效");
  }
  path = path.replace(/^\.\//, "");
  if (
    !path ||
    path.length > 500 ||
    path.startsWith("/") ||
    /[\x00-\x1f:#?]/.test(path) ||
    path.split("/").some((p) => p === ".." || !p)
  )
    throw new AppError(422, "PATH", "图片需要文档目录内的相对路径");
  return posix.normalize(path);
}
export const assetFile = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id))
    throw new AppError(404, "NOT_FOUND", "附件不存在");
  return join(config().dataDir, "assets", id);
};
export type Uploaded = { file: string; name: string; size: number };
export async function receiveUpload(request: Request) {
  const temp = join(config().dataDir, "tmp");
  await mkdir(temp, { recursive: true, mode: 0o700 });
  const files: Uploaded[] = [],
    fields: Record<string, string> = {},
    writes: Promise<unknown>[] = [];
  if (!request.body) throw new AppError(422, "BODY", "请选择文件");
  let parser: ReturnType<typeof Busboy>;
  try {
    parser = Busboy({
      headers: Object.fromEntries(request.headers),
      preservePath: true,
      limits: {
        fileSize: 10 * 1024 * 1024,
        files: 50,
        fields: 8,
        fieldSize: 4000,
        parts: 60,
      },
    });
  } catch {
    throw new AppError(415, "TYPE", "需要上传文件");
  }
  let failure: Error | undefined;
  let total = 0;
  parser.on("file", (_field, stream, info) => {
    const entry = {
      file: join(temp, randomUUID()),
      name: info.filename,
      size: 0,
    };
    files.push(entry);
    stream.on("data", (b) => (entry.size += b.length));
    stream.on("limit", () => {
      failure = new AppError(413, "LIMIT", "单文件超过 10 MB");
    });
    const writing = pipeline(
      stream,
      createWriteStream(entry.file, { mode: 0o600 }),
    ).catch((e) => {
      failure = e;
    });
    writes.push(writing);
  });
  parser.on("field", (name, value, info) => {
    if (info.valueTruncated)
      failure = new AppError(413, "LIMIT", "上传字段过大");
    fields[name] = value;
  });
  for (const event of ["filesLimit", "fieldsLimit", "partsLimit"])
    parser.on(event, () => {
      failure = new AppError(413, "LIMIT", "上传文件数量过多");
    });
  const limiter = new Transform({
    transform(chunk, _encoding, cb) {
      total += chunk.length;
      cb(
        total > 50 * 1024 * 1024
          ? new AppError(413, "LIMIT", "单次上传超过 50 MB")
          : null,
        chunk,
      );
    },
  });
  try {
    await pipeline(
      Readable.fromWeb(
        request.body as import("node:stream/web").ReadableStream,
      ),
      limiter,
      parser,
      { signal: AbortSignal.timeout(120_000) },
    );
    await Promise.all(writes);
    if (failure) throw failure;
    if (!files.length) throw new AppError(422, "EMPTY", "请选择文件");
    return {
      files,
      fields,
      cleanup: () =>
        Promise.all(files.map((f) => unlink(f.file).catch(() => {}))),
    };
  } catch (e) {
    parser.destroy();
    await Promise.all(writes);
    await Promise.all(files.map((f) => unlink(f.file).catch(() => {})));
    if (e instanceof AppError) throw e;
    throw new AppError(422, "UPLOAD", "文件上传中断或格式无效");
  }
}
export async function saveValidatedImage(upload: Uploaded) {
  const type = await fileTypeFromFile(upload.file);
  if (
    !type ||
    !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type.mime)
  )
    throw new AppError(415, "IMAGE_TYPE", "图片仅支持 JPG、PNG、WebP、GIF");
  const bytes = await readFile(upload.file);
  let dimensions;
  try {
    dimensions = imageSize(bytes);
  } catch {
    throw new AppError(422, "IMAGE", "图片无法读取");
  }
  if (
    !dimensions.width ||
    !dimensions.height ||
    dimensions.width * dimensions.height > 40_000_000
  )
    throw new AppError(413, "PIXELS", "图片像素过大");
  const id = randomUUID();
  await mkdir(join(config().dataDir, "assets"), {
    recursive: true,
    mode: 0o700,
  });
  await rename(upload.file, assetFile(id));
  return {
    id,
    mime: type.mime,
    size: bytes.length,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
}
export async function storeImage(
  articleId: string,
  upload: Uploaded,
  path: string,
) {
  const normalized = relativePath(path);
  const saved = await saveValidatedImage(upload);
  try {
    database()
      .prepare("INSERT INTO assets VALUES(?,?,?,?,?,?,?)")
      .run(
        saved.id,
        articleId,
        normalized,
        saved.mime,
        saved.size,
        saved.hash,
        new Date().toISOString(),
      );
  } catch (e) {
    await unlink(assetFile(saved.id)).catch(() => {});
    throw e;
  }
  return { id: saved.id, path: normalized };
}
export async function storeProductImage(
  productId: string,
  upload: Uploaded,
  path: string,
) {
  const normalized = relativePath(path);
  const saved = await saveValidatedImage(upload);
  try {
    database()
      .prepare("INSERT INTO product_assets VALUES(?,?,?,?,?,?,?)")
      .run(
        saved.id,
        productId,
        normalized,
        saved.mime,
        saved.size,
        saved.hash,
        new Date().toISOString(),
      );
  } catch (e) {
    await unlink(assetFile(saved.id)).catch(() => {});
    throw e;
  }
  return { id: saved.id, path: normalized };
}
export function assetForArticle(id: string, articleId: string) {
  return database()
    .prepare("SELECT * FROM assets WHERE id=? AND article_id=?")
    .get(id, articleId) as Asset | undefined;
}
export function assetForProduct(id: string, productId: string) {
  return database()
    .prepare("SELECT * FROM product_assets WHERE id=? AND product_id=?")
    .get(id, productId) as { id: string; product_id: string; path: string; mime: string; size: number; hash: string } | undefined;
}
export async function deleteAssetFiles(ids: string[]) {
  await Promise.all(
    ids.map((id) => unlink(assetFile(id)).catch(() => {})),
  );
}
export async function serveAsset(id: string, privateAccess = false) {
  const db = database();
  const articleAsset = db
    .prepare("SELECT id, mime FROM assets WHERE id=?")
    .get(id) as { id: string; mime: string } | undefined;
  if (articleAsset) {
    const allowed =
      privateAccess ||
      db
        .prepare(
          "SELECT 1 FROM revision_assets r JOIN articles a ON a.published_revision_id=r.revision_id WHERE r.asset_id=?",
        )
        .get(id);
    if (!allowed) throw new AppError(404, "NOT_FOUND", "附件不存在");
    return new Response(new Uint8Array(await readFile(assetFile(id))), {
      headers: {
        "Content-Type": articleAsset.mime,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  }
  const productAsset = db
    .prepare("SELECT id, mime FROM product_assets WHERE id=?")
    .get(id) as { id: string; mime: string } | undefined;
  if (productAsset) {
    const allowed =
      privateAccess ||
      db
        .prepare(
          "SELECT 1 FROM product_revision_assets r JOIN products p ON p.published_revision_id=r.revision_id WHERE r.asset_id=?",
        )
        .get(id);
    if (!allowed) throw new AppError(404, "NOT_FOUND", "附件不存在");
    return new Response(new Uint8Array(await readFile(assetFile(id))), {
      headers: {
        "Content-Type": productAsset.mime,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  }
  throw new AppError(404, "NOT_FOUND", "附件不存在");
}
