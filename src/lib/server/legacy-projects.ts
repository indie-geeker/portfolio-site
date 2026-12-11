import { getCollection } from "astro:content";

export const legacyProjects = async () =>
  (await getCollection("projects")).filter((entry) => entry.data.draft !== true);

export const reservedProductSlugs = async () =>
  (await getCollection("projects")).map((entry) => entry.id);
