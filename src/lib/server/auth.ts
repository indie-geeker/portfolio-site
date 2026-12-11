import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import argon2 from "argon2";
import type { AstroCookies } from "astro";
import { database } from "./db";
import { config } from "./config";
import { AppError } from "./http";
const key = "portfolio-session";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export type Session = {
  token_hash: string;
  admin_id: number | null;
  csrf: string;
  expires_at: number;
};
export function session(cookies: AstroCookies) {
  const token = cookies.get(key)?.value;
  return token
    ? (database()
        .prepare("SELECT * FROM sessions WHERE token_hash=? AND expires_at>?")
        .get(digest(token), Date.now()) as Session | undefined)
    : undefined;
}
export function newSession(cookies: AstroCookies, admin: number | null = null) {
  const db = database(),
    token = randomBytes(32).toString("hex"),
    csrf = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at<?").run(Date.now());
  const old = cookies.get(key)?.value;
  if (old)
    db.prepare("DELETE FROM sessions WHERE token_hash=?").run(digest(old));
  const seconds = admin ? 8 * 3600 : 900;
  db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run(
    digest(token),
    admin,
    csrf,
    Date.now() + seconds * 1000,
  );
  cookies.set(key, token, {
    path: "/",
    httpOnly: true,
    secure: config().secure,
    sameSite: "strict",
    maxAge: seconds,
  });
  return { admin_id: admin, csrf };
}
export function logout(cookies: AstroCookies) {
  const token = cookies.get(key)?.value;
  if (token)
    database()
      .prepare("DELETE FROM sessions WHERE token_hash=?")
      .run(digest(token));
  cookies.delete(key, { path: "/" });
}
export function checkWrite(request: Request, s?: Pick<Session, "csrf">) {
  const sent = request.headers.get("x-csrf-token") || "";
  if (
    request.headers.get("origin") !== config().origin ||
    !s ||
    Buffer.byteLength(sent) !== Buffer.byteLength(s.csrf) ||
    !timingSafeEqual(Buffer.from(sent), Buffer.from(s.csrf))
  )
    throw new AppError(403, "CSRF", "会话校验失败，请刷新后重试");
}
export async function login(username: string, password: string) {
  const db = database(),
    now = Date.now();
  const limit = db
    .prepare("SELECT * FROM login_limits WHERE key=?")
    .get("admin") as { failures: number; resets_at: number } | undefined;
  if (limit && limit.resets_at > now && limit.failures >= 10)
    throw new AppError(429, "RATE", "尝试次数过多，请 15 分钟后重试");
  const admin = db.prepare("SELECT * FROM admins WHERE id=1").get() as
    { username: string; password_hash: string } | undefined;
  const validPassword = admin
    ? await argon2.verify(admin.password_hash, password)
    : false;
  if (!admin || admin.username !== username || !validPassword) {
    db.prepare(
      "INSERT INTO login_limits VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET failures=excluded.failures,resets_at=excluded.resets_at",
    ).run(
      "admin",
      limit && limit.resets_at > now ? limit.failures + 1 : 1,
      limit && limit.resets_at > now ? limit.resets_at : now + 900000,
    );
    throw new AppError(401, "LOGIN", "账号或密码错误");
  }
  db.prepare("DELETE FROM login_limits").run();
}
export function minAdminPasswordLength() {
  return process.env.NODE_ENV === "production" ? 12 : 4;
}
export async function setAdmin(
  username: string,
  password: string,
  reset = false,
) {
  const minLength = minAdminPasswordLength();
  if (
    username.length < 2 ||
    username.length > 80 ||
    password.length < minLength ||
    password.length > 200
  )
    throw new Error(
      `账号需要 2–80 个字符，密码需要 ${minLength}–200 个字符`,
    );
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  database().transaction(() => {
    if (!reset && database().prepare("SELECT id FROM admins").get())
      throw new Error("管理员已经存在，请使用重置命令");
    database()
      .prepare(
        "INSERT INTO admins VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET username=excluded.username,password_hash=excluded.password_hash",
      )
      .run(username, hash);
    database().prepare("DELETE FROM sessions").run();
    database().prepare("DELETE FROM login_limits").run();
  })();
}
