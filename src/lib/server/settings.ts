import type { z } from "zod";
import { database } from "./db";
import { AppError } from "./http";
import { pruneSiteAssets, siteAssetExists } from "./site-assets";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SOCIALS,
  applyPersonalCompliance,
  modulesSchema,
  siteAboutSchema,
  siteHeroSchema,
  siteProfileSchema,
  siteSettingsSchema,
  siteThemeSchema,
  socialLinkSchema,
  voiceItemSchema,
  type SiteSettings,
} from "../content/settings";
import { isPersonalComplianceEnv } from "./config";

const SETTINGS_KEY = "site_config_v1";

const SECTION_SCHEMAS = {
  theme: siteThemeSchema,
  modules: modulesSchema,
  profile: siteProfileSchema,
  hero: siteHeroSchema,
  about: siteAboutSchema,
} as const;

type SectionKey = keyof typeof SECTION_SCHEMAS;

export interface SettingsRepair {
  /** Dotted path of the value that was replaced, e.g. "hero.typewriterWordsZh" or "socials[2]". */
  path: string;
  /** What happened: reverted to the default, or the list item was dropped. */
  action: "default" | "dropped";
}

/**
 * Turn whatever is stored into valid settings, one field at a time.
 * A stored value that no longer passes validation (e.g. after a rule change)
 * falls back to its own default instead of resetting the whole site config.
 */
export function repairSettings(raw: unknown): { settings: SiteSettings; repairs: SettingsRepair[] } {
  const repairs: SettingsRepair[] = [];
  if (!raw || typeof raw !== "object") {
    return { settings: structuredClone(DEFAULT_SITE_SETTINGS), repairs };
  }
  const obj = raw as Record<string, unknown>;
  const result = structuredClone(DEFAULT_SITE_SETTINGS) as Record<string, unknown>;

  for (const section of Object.keys(SECTION_SCHEMAS) as SectionKey[]) {
    const stored = obj[section];
    if (stored === undefined) continue;
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      repairs.push({ path: section, action: "default" });
      continue;
    }
    const shape = SECTION_SCHEMAS[section].shape as Record<string, z.ZodTypeAny>;
    const target = result[section] as Record<string, unknown>;
    for (const [key, value] of Object.entries(stored as Record<string, unknown>)) {
      const field = shape[key];
      if (!field) continue; // keys removed from the schema are ignored
      const parsed = field.safeParse(value);
      if (parsed.success) target[key] = parsed.data;
      else repairs.push({ path: `${section}.${key}`, action: "default" });
    }
    if (section === "profile") {
      const legacyIcp = (stored as Record<string, unknown>).icpNumber;
      if (
        typeof legacyIcp === "string" &&
        legacyIcp.trim() &&
        !target.icpSubjectNumber &&
        !target.icpServiceNumber
      ) {
        const cleaned = legacyIcp.trim().slice(0, 80);
        if (/-\d+$/.test(cleaned)) target.icpServiceNumber = cleaned;
        else target.icpSubjectNumber = cleaned;
      }
    }
  }

  const lists = [
    ["socials", socialLinkSchema, DEFAULT_SOCIALS],
    ["voices", voiceItemSchema, []],
  ] as const;
  for (const [key, itemSchema, fallback] of lists) {
    const stored = obj[key];
    if (stored === undefined) {
      result[key] = structuredClone(fallback);
      continue;
    }
    if (!Array.isArray(stored)) {
      repairs.push({ path: key, action: "default" });
      result[key] = structuredClone(fallback);
      continue;
    }
    const items: unknown[] = [];
    stored.forEach((item, index) => {
      const parsed = itemSchema.safeParse(item);
      if (parsed.success) items.push(parsed.data);
      else repairs.push({ path: `${key}[${index}]`, action: "dropped" });
    });
    result[key] = items;
  }

  // Final whole-object check guards list-length limits; on failure keep what is
  // valid per section rather than discarding everything.
  const whole = siteSettingsSchema.safeParse(result);
  if (whole.success) return { settings: whole.data, repairs };
  const settings = structuredClone(DEFAULT_SITE_SETTINGS) as Record<string, unknown>;
  for (const key of Object.keys(siteSettingsSchema.shape)) {
    const part = siteSettingsSchema.shape[key as keyof typeof siteSettingsSchema.shape].safeParse(result[key]);
    if (part.success) settings[key] = part.data;
    else repairs.push({ path: key, action: "default" });
  }
  return { settings: settings as SiteSettings, repairs };
}

interface StoredSettings {
  settings: SiteSettings;
  /** updated_at of the stored row; null when nothing has been saved yet. */
  version: string | null;
  repairs: SettingsRepair[];
}

let loggedRepairsFor: string | null = null;

export function readSiteSettings(): StoredSettings {
  try {
    const row = database()
      .prepare("SELECT value, updated_at FROM site_settings WHERE key=?")
      .get(SETTINGS_KEY) as { value: string; updated_at: string } | undefined;
    if (!row) return { settings: structuredClone(DEFAULT_SITE_SETTINGS), version: null, repairs: [] };
    let raw: unknown;
    try {
      raw = JSON.parse(row.value);
    } catch {
      return {
        settings: structuredClone(DEFAULT_SITE_SETTINGS),
        version: row.updated_at,
        repairs: [{ path: "*", action: "default" }],
      };
    }
    const { settings, repairs } = repairSettings(raw);
    if (repairs.length && loggedRepairsFor !== row.updated_at) {
      loggedRepairsFor = row.updated_at;
      console.warn(
        "[settings] invalid stored values reverted to defaults:",
        repairs.map((r) => r.path).join(", "),
      );
    }
    return { settings, version: row.updated_at, repairs };
  } catch {
    return { settings: structuredClone(DEFAULT_SITE_SETTINGS), version: null, repairs: [] };
  }
}

export function getSiteSettings(): SiteSettings {
  return readSiteSettings().settings;
}

/**
 * Effective settings for public visitors, sitemap, RSS, and public APIs.
 * Applies personal ICP compliance mode when enabled in settings or via PERSONAL_BEIAN_MODE=true.
 */
export function getPublicSiteSettings(): SiteSettings {
  return applyPersonalCompliance(readSiteSettings().settings, isPersonalComplianceEnv());
}

export interface SaveOptions {
  /**
   * Version (updated_at) the editor started from. When it no longer matches the
   * stored row, the save is rejected with 409 so concurrent edits are not lost.
   * "*" or undefined skips the check (explicit overwrite / API clients).
   */
  expectedVersion?: string | null;
}

export function saveSiteSettings(
  input: unknown,
  options: SaveOptions = {},
): { settings: SiteSettings; updatedAt: string } {
  const parsed = siteSettingsSchema.parse(input);
  if (parsed.hero.photoId && !siteAssetExists(parsed.hero.photoId))
    throw new AppError(422, "PHOTO", "头像图片不存在，请重新上传");
  if (parsed.about.photoId && !siteAssetExists(parsed.about.photoId))
    throw new AppError(422, "PHOTO", "关于页照片不存在，请重新上传");

  const db = database();
  const expected = options.expectedVersion;
  let now = new Date().toISOString();
  db.transaction(() => {
    const current = db
      .prepare("SELECT updated_at FROM site_settings WHERE key=?")
      .get(SETTINGS_KEY) as { updated_at: string } | undefined;
    if (expected && expected !== "*") {
      // "none" = the editor started before anything was ever saved.
      const currentVersion = current?.updated_at ?? "none";
      if (currentVersion !== expected) {
        throw new AppError(
          409,
          "SETTINGS_CONFLICT",
          "设置已在其他页面或设备上被修改",
          { currentVersion },
        );
      }
    }
    // Versions must strictly increase even for two saves in the same millisecond.
    if (current && now <= current.updated_at) {
      now = new Date(new Date(current.updated_at).getTime() + 1).toISOString();
    }
    db.prepare(
      `INSERT INTO site_settings(key, value, updated_at)
       VALUES(?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
    ).run(SETTINGS_KEY, JSON.stringify(parsed), now);
  })();

  // Old portraits are cleaned up in the background; failure never blocks a save.
  void pruneSiteAssets([parsed.hero.photoId, parsed.about.photoId]).catch(() => {});
  return { settings: parsed, updatedAt: now };
}
