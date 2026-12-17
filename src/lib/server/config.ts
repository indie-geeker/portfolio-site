import { resolve } from "node:path";
export function isPersonalComplianceEnv(): boolean {
  const raw = (process.env.PERSONAL_BEIAN_MODE || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

export function config() {
  const origin =
    process.env.APP_ORIGIN ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:4321");
  if (!origin) throw new Error("APP_ORIGIN is required");
  const url = new URL(origin);
  if (
    process.env.PUBLIC_SITE_URL &&
    new URL(process.env.PUBLIC_SITE_URL).origin !== url.origin
  )
    throw new Error("PUBLIC_SITE_URL and APP_ORIGIN must match");
  if (url.origin !== origin || !["http:", "https:"].includes(url.protocol))
    throw new Error("APP_ORIGIN must be an origin");
  if (
    process.env.NODE_ENV === "production" &&
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    throw new Error("HTTPS is required");
  if (!process.env.CONTENT_DATA_DIR && process.env.NODE_ENV === "production")
    throw new Error("CONTENT_DATA_DIR is required");
  return {
    origin,
    secure: url.protocol === "https:",
    dataDir: resolve(process.env.CONTENT_DATA_DIR || ".content-data"),
  };
}
