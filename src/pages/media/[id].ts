import type { APIRoute } from "astro";
import { serveAsset } from "../../lib/server/assets";
import { serveSiteAsset } from "../../lib/server/site-assets";
import { getSiteSettings } from "../../lib/server/settings";
import { failure } from "../../lib/server/http";
export const prerender = false;
export const GET: APIRoute = async ({ params }) => {
  try {
    const id = params.id || "";
    // Site-owned images (the first-screen portrait) are public only while referenced.
    const { hero, about } = getSiteSettings();
    const site = await serveSiteAsset(id, [hero.photoId, about.photoId]);
    return site ?? (await serveAsset(id));
  } catch (e) {
    return failure(e);
  }
};
