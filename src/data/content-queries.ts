import { getCollection, type CollectionEntry } from "astro:content";
import { isVisibleBlogPost } from "./site-utils";
import type { ArticleSummary } from "../lib/content/article";
import type { ProductSummary } from "../lib/content/product";

type ProjectEntry = CollectionEntry<"projects">;

type FeaturedEntryLike = {
  slug?: string;
  id?: string;
  data: {
    publishDate: Date;
    featured?: boolean;
    featuredOrder?: number;
    draft?: boolean;
  };
};

const sortByPublishDateDesc = <T extends FeaturedEntryLike>(a: T, b: T) =>
  b.data.publishDate.valueOf() - a.data.publishDate.valueOf() ||
  (a.slug || a.id || "").localeCompare(b.slug || b.id || "");

const sortByFeaturedPriority = <T extends FeaturedEntryLike>(a: T, b: T) => {
  const aOrder = a.data.featuredOrder ?? Number.MAX_SAFE_INTEGER;
  const bOrder = b.data.featuredOrder ?? Number.MAX_SAFE_INTEGER;

  if (aOrder !== bOrder) {
    return aOrder - bOrder;
  }

  return sortByPublishDateDesc(a, b);
};

export const selectFeaturedEntries = <T extends FeaturedEntryLike>(
  entries: T[],
  limit = 3,
) => {
  const explicitFeatured = entries
    .filter((entry) => entry.data.featured === true)
    .sort(sortByFeaturedPriority);

  if (explicitFeatured.length >= limit) {
    return explicitFeatured.slice(0, limit);
  }

  const fallbackEntries = entries
    .filter((entry) => entry.data.featured !== true)
    .sort(sortByPublishDateDesc);

  return [...explicitFeatured, ...fallbackEntries].slice(0, limit);
};

const isVisibleProjectEntry = (entry: ProjectEntry) =>
  entry.data.draft !== true;

export const getVisibleBlogPosts = async (limit?: number) => {
  const { publishedArticles } = await import("../lib/server/articles");
  const legacy = (await getCollection("blog")).filter(isVisibleBlogPost);
  const databasePosts = publishedArticles();
  const reserved = new Set(
    (await getCollection("blog")).map((p) =>
      p.id.normalize("NFKC").toLowerCase(),
    ),
  );
  if (databasePosts.some((p) => reserved.has(p.slug)))
    throw new Error("Article slug conflicts with repository content");
  const posts: ArticleSummary[] = [
    ...legacy.map((p) => ({
      slug: p.id,
      source: "repository" as const,
      data: p.data,
    })),
    ...databasePosts,
  ].sort(sortByPublishDateDesc);

  return typeof limit === "number" ? posts.slice(0, limit) : posts;
};

export const getFeaturedBlogPosts = async (limit = 3) => {
  const posts = await getVisibleBlogPosts();
  return selectFeaturedEntries(posts, limit);
};

export const getVisibleProjects = async (
  limit?: number,
): Promise<ProductSummary[]> => {
  const { publishedProducts } = await import("../lib/server/products");
  const repoAll = await getCollection("projects");
  const legacy = repoAll.filter(isVisibleProjectEntry);
  const databaseProjects = publishedProducts();
  const reserved = new Set(
    repoAll.map((p) => p.id.normalize("NFKC").toLowerCase()),
  );
  if (databaseProjects.some((p) => reserved.has(p.slug)))
    throw new Error("Product slug conflicts with repository content");
  const projects: ProductSummary[] = [
    ...legacy.map((p) => ({
      id: p.id,
      slug: p.id,
      source: "repository" as const,
      data: {
        ...p.data,
        tags: p.data.tags ?? [],
        tags_en: p.data.tags_en ?? [],
        gallery: p.data.gallery ?? [],
      },
    })),
    ...databaseProjects,
  ].sort(sortByPublishDateDesc);

  return typeof limit === "number" ? projects.slice(0, limit) : projects;
};

export const getFeaturedProjects = async (limit = 3) => {
  const projects = await getVisibleProjects();
  return selectFeaturedEntries(projects, limit);
};
