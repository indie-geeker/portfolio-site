import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { database } from "./db";
import { AppError } from "./http";

export const INQUIRY_SCOPES = [
  "fullstack",
  "custom-software",
  "advisory",
  "remote-role",
  "website",
  "other",
] as const;

export const INQUIRY_STATUSES = [
  "new",
  "replied",
  "in-progress",
  "archived",
] as const;

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const inquiryInputSchema = z.object({
  scopes: z.array(z.enum(INQUIRY_SCOPES)).min(1, "请至少选择一项合作方向").max(6),
  message: z.string().trim().min(10, "请简要描述你的需求（至少 10 个字）").max(5000),
  timeline: z.string().trim().max(120).default(""),
  name: z.string().trim().min(1, "请填写你的称呼").max(100),
  email: z.string().trim().email("请输入有效的邮箱地址").max(160),
  company: z.string().trim().max(120).default(""),
  channel: z.string().trim().max(120).default(""),
  locale: z.enum(["zh-CN", "en"]).default("zh-CN"),
  /** Honeypot anti-spam field — must stay empty */
  website: z.string().max(0).optional().default(""),
});

export const inquiryUpdateSchema = z
  .object({
    status: z.enum(INQUIRY_STATUSES).optional(),
    notes: z.string().max(2000).optional(),
    read: z.boolean().optional(),
  })
  .refine(
    (v) => v.status !== undefined || v.notes !== undefined || v.read !== undefined,
    "没有需要更新的字段",
  );

export const INQUIRY_BULK_ACTIONS = [
  "read",
  "unread",
  "archive",
  "unarchive",
  "delete",
] as const;

export const inquiryBulkSchema = z.object({
  ids: z.array(z.string().uuid()).min(1, "请至少选择一条询盘").max(500),
  action: z.enum(INQUIRY_BULK_ACTIONS),
});

export const subscriberInputSchema = z.object({
  email: z.string().trim().email("请输入有效的邮箱地址").max(160),
  locale: z.enum(["zh-CN", "en"]).default("zh-CN"),
  source: z.string().trim().max(60).default("footer"),
  website: z.string().max(0).optional().default(""),
});

export interface InquiryRecord {
  id: string;
  scopes: string[];
  message: string;
  timeline: string;
  name: string;
  email: string;
  company: string;
  channel: string;
  locale: string;
  status: InquiryStatus;
  notes: string;
  /** ISO time the inquiry was first opened in the admin inbox; null = unread. */
  read_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriberRecord {
  id: string;
  email: string;
  locale: string;
  source: string;
  status: string;
  created_at: string;
}

let inboxSchemaChecked = false;
/**
 * Older databases may not have run migration 004 yet (e.g. a server started
 * without `db:migrate`). Add the read-state column on first use so the inbox
 * never crashes; the migration file stays the canonical source.
 */
function ensureInboxSchema() {
  if (inboxSchemaChecked) return;
  const db = database();
  const cols = db.prepare("PRAGMA table_info(inquiries)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "read_at")) {
    db.transaction(() => {
      db.exec("ALTER TABLE inquiries ADD COLUMN read_at TEXT");
      db.exec("UPDATE inquiries SET read_at = updated_at WHERE status <> 'new'");
      db.exec("CREATE INDEX IF NOT EXISTS inquiries_read ON inquiries(read_at)");
      db.exec(
        "INSERT OR IGNORE INTO schema_migrations VALUES(4, strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
      );
    })();
  }
  inboxSchemaChecked = true;
}

function hashClientIp(ip: string): string {
  return createHash("sha256")
    .update(`portfolio-rate:${ip || "unknown"}`)
    .digest("hex")
    .slice(0, 24);
}

export function clientIpFromRequest(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (xff) return xff;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "local";
}

export function enforcePublicRateLimit(
  bucket: string,
  ip: string,
  maxHits: number,
  windowMs: number,
) {
  const db = database();
  const now = Date.now();
  const key = `${bucket}:${hashClientIp(ip)}`;
  db.prepare("DELETE FROM public_rate_limits WHERE resets_at < ?").run(now);
  const existing = db
    .prepare("SELECT hits, resets_at FROM public_rate_limits WHERE key=?")
    .get(key) as { hits: number; resets_at: number } | undefined;
  if (existing && existing.resets_at > now && existing.hits >= maxHits) {
    throw new AppError(429, "RATE_LIMIT", "提交过于频繁，请稍后再试 / Too many requests");
  }
  const nextHits = existing && existing.resets_at > now ? existing.hits + 1 : 1;
  const nextReset = existing && existing.resets_at > now ? existing.resets_at : now + windowMs;
  db.prepare(
    `INSERT INTO public_rate_limits(key, hits, resets_at)
     VALUES(?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET hits=excluded.hits, resets_at=excluded.resets_at`,
  ).run(key, nextHits, nextReset);
}

export function createInquiry(raw: unknown, ip: string): InquiryRecord {
  enforcePublicRateLimit("inquiry", ip, 8, 15 * 60 * 1000);
  const parsed = inquiryInputSchema.parse(raw);
  const id = randomUUID();
  const now = new Date().toISOString();
  const ipHash = hashClientIp(ip);
  database()
    .prepare(
      `INSERT INTO inquiries(
        id, scopes, message, timeline, name, email, company, channel,
        locale, status, notes, ip_hash, created_at, updated_at
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      id,
      JSON.stringify(parsed.scopes),
      parsed.message,
      parsed.timeline,
      parsed.name,
      parsed.email.toLowerCase(),
      parsed.company,
      parsed.channel,
      parsed.locale,
      "new",
      "",
      ipHash,
      now,
      now,
    );
  return {
    id,
    scopes: parsed.scopes,
    message: parsed.message,
    timeline: parsed.timeline,
    name: parsed.name,
    email: parsed.email.toLowerCase(),
    company: parsed.company,
    channel: parsed.channel,
    locale: parsed.locale,
    status: "new",
    notes: "",
    read_at: null,
    created_at: now,
    updated_at: now,
  };
}

export function listInquiries(): InquiryRecord[] {
  ensureInboxSchema();
  const rows = database()
    .prepare(
      `SELECT id, scopes, message, timeline, name, email, company, channel,
              locale, status, notes, read_at, created_at, updated_at
       FROM inquiries ORDER BY created_at DESC`,
    )
    .all() as Array<Omit<InquiryRecord, "scopes"> & { scopes: string }>;
  return rows.map((row) => {
    let scopes: string[] = [];
    try {
      const parsed = JSON.parse(row.scopes);
      if (Array.isArray(parsed)) scopes = parsed.map(String);
    } catch {
      scopes = [];
    }
    return { ...row, scopes };
  });
}

export function updateInquiry(id: string, raw: unknown): InquiryRecord {
  ensureInboxSchema();
  const parsed = inquiryUpdateSchema.parse(raw);
  const now = new Date().toISOString();
  const sets: string[] = [];
  const values: (string | null)[] = [];
  if (parsed.status !== undefined) {
    sets.push("status=?");
    values.push(parsed.status);
  }
  if (parsed.notes !== undefined) {
    sets.push("notes=?");
    values.push(parsed.notes);
  }
  if (parsed.read !== undefined) {
    // Keep the first-opened time when re-marking an already read inquiry.
    sets.push(parsed.read ? "read_at=COALESCE(read_at, ?)" : "read_at=?");
    values.push(parsed.read ? now : null);
  } else if (parsed.status !== undefined && parsed.status !== "new") {
    // Handling an inquiry (replied / in progress / archived) implies it was read.
    sets.push("read_at=COALESCE(read_at, ?)");
    values.push(now);
  }
  const result = database()
    .prepare(`UPDATE inquiries SET ${sets.join(", ")}, updated_at=? WHERE id=?`)
    .run(...values, now, id);
  if (result.changes === 0) throw new AppError(404, "NOT_FOUND", "询盘记录不存在");
  const updated = listInquiries().find((item) => item.id === id);
  if (!updated) throw new AppError(404, "NOT_FOUND", "询盘记录不存在");
  return updated;
}

export function deleteInquiry(id: string) {
  const result = database().prepare("DELETE FROM inquiries WHERE id=?").run(id);
  if (result.changes === 0) throw new AppError(404, "NOT_FOUND", "询盘记录不存在");
  return { ok: true };
}

export function bulkUpdateInquiries(raw: unknown): { changed: number } {
  ensureInboxSchema();
  const { ids, action } = inquiryBulkSchema.parse(raw);
  const db = database();
  const now = new Date().toISOString();
  const placeholders = ids.map(() => "?").join(",");
  const statements: Record<(typeof INQUIRY_BULK_ACTIONS)[number], string> = {
    read: `UPDATE inquiries SET read_at=COALESCE(read_at, ?), updated_at=? WHERE id IN (${placeholders})`,
    unread: `UPDATE inquiries SET read_at=NULL, updated_at=? WHERE id IN (${placeholders})`,
    archive: `UPDATE inquiries SET status='archived', read_at=COALESCE(read_at, ?), updated_at=? WHERE id IN (${placeholders})`,
    unarchive: `UPDATE inquiries SET status='in-progress', updated_at=? WHERE status='archived' AND id IN (${placeholders})`,
    delete: `DELETE FROM inquiries WHERE id IN (${placeholders})`,
  };
  const params: string[] =
    action === "read" || action === "archive"
      ? [now, now, ...ids]
      : action === "delete"
        ? [...ids]
        : [now, ...ids];
  const result = db.transaction(() => db.prepare(statements[action]).run(...params))();
  return { changed: result.changes };
}

export function subscribeEmail(
  raw: unknown,
  ip: string,
): { subscribed: true; alreadyExists: boolean } {
  enforcePublicRateLimit("subscribe", ip, 12, 15 * 60 * 1000);
  const parsed = subscriberInputSchema.parse(raw);
  const email = parsed.email.toLowerCase();
  const db = database();
  const existing = db
    .prepare("SELECT id, status FROM subscribers WHERE email=?")
    .get(email) as { id: string; status: string } | undefined;
  if (existing) {
    if (existing.status !== "active") {
      db.prepare("UPDATE subscribers SET status='active', locale=? WHERE id=?").run(
        parsed.locale,
        existing.id,
      );
      return { subscribed: true, alreadyExists: false };
    }
    return { subscribed: true, alreadyExists: true };
  }
  db.prepare(
    `INSERT INTO subscribers(id, email, locale, source, status, created_at)
     VALUES(?,?,?,?,?,?)`,
  ).run(randomUUID(), email, parsed.locale, parsed.source, "active", new Date().toISOString());
  return { subscribed: true, alreadyExists: false };
}

export function listSubscribers(): SubscriberRecord[] {
  return database()
    .prepare(
      "SELECT id, email, locale, source, status, created_at FROM subscribers ORDER BY created_at DESC",
    )
    .all() as SubscriberRecord[];
}

export function deleteSubscriber(id: string) {
  const result = database().prepare("DELETE FROM subscribers WHERE id=?").run(id);
  if (result.changes === 0) throw new AppError(404, "NOT_FOUND", "订阅记录不存在");
  return { ok: true };
}

export function countUnreadInquiries(): number {
  try {
    ensureInboxSchema();
    const row = database()
      .prepare(
        "SELECT count(*) AS count FROM inquiries WHERE read_at IS NULL AND status <> 'archived'",
      )
      .get() as { count: number } | undefined;
    return row?.count ?? 0;
  } catch {
    return 0;
  }
}
