import type { APIRoute } from "astro";
import { database } from "../lib/server/db";
import { json, failure } from "../lib/server/http";
export const prerender = false;
export const GET: APIRoute = async ({ url }) => {
  try {
    if (url.searchParams.has("ready")) database().prepare("SELECT 1").get();
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
};
