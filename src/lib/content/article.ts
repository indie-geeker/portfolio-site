import { z } from "zod";
export const articleSchema = z.object({
  title: z.string().max(200).default(""),
  title_en: z.string().max(200).default(""),
  description: z.string().max(2000).default(""),
  description_en: z.string().max(2000).default(""),
  language: z.enum(["zh-CN", "en"]).default("zh-CN"),
  publishDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (v) =>
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v,
      "日期无效",
    ),
  tags: z.array(z.string().max(40)).max(20).default([]),
  read: z.number().int().min(0).max(10000).optional(),
  featured: z.boolean().default(false),
  featuredOrder: z.number().int().min(0).max(999999).optional(),
  assetMap: z.record(z.string().uuid()).default({}),
  cover: z.string().uuid().nullable().default(null),
  body: z
    .string()
    .max(2 * 1024 * 1024)
    .default(""),
});
export type ArticleInput = z.infer<typeof articleSchema>;
export interface ArticleSummary {
  slug: string;
  source: "database" | "repository";
  data: {
    title: string;
    title_en?: string;
    description?: string;
    description_en?: string;
    publishDate: Date;
    read?: number;
    tags?: string[];
    featured?: boolean;
    featuredOrder?: number;
  };
}
export function normalizeSlug(value: string) {
  const slug = value.normalize("NFKC").trim().toLowerCase();
  if (!/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,119}$/u.test(slug))
    throw new Error("链接标识只能包含文字、数字、横线和下划线");
  return slug;
}
