import type { ImageMetadata } from "astro";
import { z } from "zod";

const isValidOptionalHttpUrl = (value: string) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const productSchema = z.object({
  title: z.string().max(200).default(""),
  title_en: z.string().max(200).default(""),
  description: z.string().max(2000).default(""),
  description_en: z.string().max(2000).default(""),
  publishDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (v) =>
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v,
      "日期无效",
    ),
  status: z.string().max(60).default("开发中"),
  status_en: z.string().max(60).default("In progress"),
  tags: z.array(z.string().max(40)).max(20).default([]),
  tags_en: z.array(z.string().max(40)).max(20).default([]),
  concept: z.boolean().default(false),
  externalUrl: z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine(isValidOptionalHttpUrl, "外部链接必须是有效的 http(s) 地址"),
  featured: z.boolean().default(false),
  featuredOrder: z.number().int().min(0).max(999999).optional(),
  cover: z.string().uuid().nullable().default(null),
  gallery: z.array(z.string().uuid()).max(30).default([]),
  assetMap: z.record(z.string().uuid()).default({}),
  body: z
    .string()
    .max(2 * 1024 * 1024)
    .default(""),
  body_en: z
    .string()
    .max(2 * 1024 * 1024)
    .default(""),
  role: z.string().max(120).default(""),
  role_en: z.string().max(120).default(""),
  client: z.string().max(120).default(""),
  client_en: z.string().max(120).default(""),
  timeline: z.string().max(80).default(""),
  timeline_en: z.string().max(80).default(""),
  outcome: z.string().max(300).default(""),
  outcome_en: z.string().max(300).default(""),
  category: z.string().max(40).default("product"),
  repoUrl: z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine(isValidOptionalHttpUrl, "仓库链接必须是有效的 http(s) 地址"),
  techStack: z.array(z.string().max(40)).max(24).default([]),
});

export type ProductInput = z.infer<typeof productSchema>;

export type ProductMedia = ImageMetadata | string;

export interface ProductSummary {
  id: string;
  slug: string;
  source: "database" | "repository";
  data: {
    title: string;
    title_en?: string;
    description: string;
    description_en?: string;
    publishDate: Date;
    status?: string;
    status_en?: string;
    tags: string[];
    tags_en: string[];
    concept?: boolean;
    cover: ProductMedia | null;
    gallery: ProductMedia[];
    externalUrl?: string;
    featured?: boolean;
    featuredOrder?: number;
    draft?: boolean;
    role?: string;
    role_en?: string;
    client?: string;
    client_en?: string;
    timeline?: string;
    timeline_en?: string;
    outcome?: string;
    outcome_en?: string;
    category?: string;
    repoUrl?: string;
    techStack?: string[];
  };
}
