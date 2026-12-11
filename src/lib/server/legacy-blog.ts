import { getCollection } from "astro:content";
import { isVisibleBlogPost } from "../../data/site-utils";
export const legacyPosts = async () =>
  (await getCollection("blog")).filter(isVisibleBlogPost);
export const reservedSlugs = async () =>
  (await getCollection("blog")).map((p) => p.id);
