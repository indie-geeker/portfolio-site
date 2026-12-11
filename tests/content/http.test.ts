import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { startSite } from "../helpers/production";
let site: Awaited<ReturnType<typeof startSite>>,
  cookie = "",
  csrf = "";
async function api(path: string, method = "GET", body?: unknown) {
  const headers: Record<string, string> = {
    cookie,
    origin: site.origin,
    "x-csrf-token": csrf,
  };
  if (body && !(body instanceof FormData))
    headers["content-type"] = "application/json";
  const response = await fetch(`${site.origin}/api/admin${path}`, {
    method,
    headers,
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const set = response.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const data = await response.json();
  if (data.csrf) csrf = data.csrf;
  return { response, data };
}
before(async () => {
  site = await startSite();
});
after(async () => {
  await site?.stop();
});
test("authentication, CSRF and session expiry boundaries", async () => {
  assert.equal((await fetch(`${site.origin}/api/admin/articles`)).status, 401);
  const denied = await fetch(`${site.origin}/admin`, { redirect: "manual" });
  assert.equal(denied.status, 302);
  await api("/session");
  assert.equal(
    (
      await api("/login", "POST", {
        username: "owner",
        password: site.password,
      })
    ).response.status,
    200,
  );
  const forgery = await fetch(`${site.origin}/api/admin/articles`, {
    method: "POST",
    headers: {
      cookie,
      origin: "https://evil.example",
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(forgery.status, 403);
});
test("Markdown upload becomes public without rebuilding; update, draft privacy and unpublish", async () => {
  const form = new FormData();
  form.set("requestId", randomUUID());
  form.append(
    "document",
    new Blob([
      "---\nimg: images/screen.png\n---\n# Browser uploaded note\n\n![画面](images/screen.png)\n\nFirst version.",
    ]),
    "note.md",
  );
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
    "base64",
  );
  form.append(
    "images",
    new Blob([bytes], { type: "image/png" }),
    "images/screen.png",
  );
  const imported = await api("/imports", "POST", form);
  assert.equal(imported.response.status, 201, JSON.stringify(imported.data));
  let a = imported.data;
  const assetId = a.revision.data.assetMap["images/screen.png"];
  assert.ok(assetId);
  assert.equal(a.revision.data.cover, assetId);
  assert.equal((await fetch(`${site.origin}/media/${assetId}`)).status, 404);
  const missing = await fetch(`${site.origin}/zh/blog/${a.slug}`);
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /文章不存在/);
  const missingEn = await fetch(`${site.origin}/en/blog/${a.slug}`);
  assert.equal(missingEn.status, 404);
  assert.match(await missingEn.text(), /Article not found/);
  const p = await api(`/articles/${a.id}/publish`, "POST", {
    revisionId: a.latest_revision_id,
    expectedVersion: a.lock_version,
    requestId: randomUUID(),
  });
  assert.equal(p.response.status, 200, JSON.stringify(p.data));
  for (const path of [
    `/blog/${a.slug}`,
    "/blog",
    "/",
    "/rss.xml",
    "/sitemap-0.xml",
  ]) {
    const response = await fetch(site.origin + path);
    assert.equal(
      response.status,
      200,
      `${path}: ${await response.clone().text()}`,
    );
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(await response.text(), new RegExp(a.slug));
  }
  assert.equal((await fetch(`${site.origin}/media/${assetId}`)).status, 200);
  a = (await api(`/articles/${a.id}`)).data;
  const draft = await api(`/articles/${a.id}`, "PUT", {
    data: { ...a.revision.data, title: "Unpublished secret", body: "changed" },
    slug: a.slug,
    expectedVersion: a.lock_version,
  });
  assert.equal(draft.response.status, 200);
  a = draft.data;
  assert.doesNotMatch(
    await (await fetch(`${site.origin}/blog/${a.slug}`)).text(),
    /Unpublished secret/,
  );
  const updated = await api(`/articles/${a.id}/publish`, "POST", {
    revisionId: a.latest_revision_id,
    expectedVersion: a.lock_version,
    requestId: randomUUID(),
  });
  assert.equal(updated.response.status, 200);
  assert.match(
    await (await fetch(`${site.origin}/blog/${a.slug}`)).text(),
    /Unpublished secret/,
  );
  a = (await api(`/articles/${a.id}`)).data;
  const removed = await api(`/articles/${a.id}/unpublish`, "POST", {
    revisionId: a.latest_revision_id,
    expectedVersion: a.lock_version,
    requestId: randomUUID(),
  });
  assert.equal(removed.response.status, 200);
  assert.equal((await fetch(`${site.origin}/blog/${a.slug}`)).status, 404);
  assert.equal((await fetch(`${site.origin}/media/${assetId}`)).status, 404);
  assert.equal(
    (
      await fetch(`${site.origin}/api/admin/articles/${a.id}/export`, {
        headers: { cookie },
      })
    ).status,
    200,
  );
});
test("public pages stay available while missing content routes, templates and drafts return 404", async () => {
  for (const path of ["/", "/project", "/blog", "/about", "/robots.txt"])
    assert.equal((await fetch(site.origin + path)).status, 200);
  const robots = await (await fetch(site.origin + "/robots.txt")).text();
  assert.match(robots, /Disallow:\s*\/admin/);
  assert.match(robots, /Disallow:\s*\/api\//);
  assert.match(robots, /Sitemap:.*sitemap-index\.xml/);
  for (const path of [
    "/detail/missing-product-fixture",
    "/blog/missing-article-fixture",
    "/blog/article-template",
    "/blog/future-draft-feed-fixture",
  ])
    assert.equal((await fetch(site.origin + path)).status, 404);
  const rss = await (await fetch(site.origin + "/rss.xml")).text();
  assert.doesNotMatch(rss, /Future Draft Feed Fixture/);
  await api("/logout", "POST", {});
  assert.equal((await api("/articles")).response.status, 401);
});
test("failed imports roll back drafts and repeated imports do not duplicate content", async () => {
  await api("/session");
  await api("/login", "POST", { username: "owner", password: site.password });
  const before = (await api("/articles")).data.articles.length;
  const invalid = new FormData();
  invalid.set("requestId", randomUUID());
  invalid.append("document", new Blob(["# Invalid attachment"]), "note.md");
  invalid.append("images", new Blob(["not a PNG"]), "bad.png");
  assert.equal((await api("/imports", "POST", invalid)).response.status, 415);
  assert.equal((await api("/articles")).data.articles.length, before);
  const requestId = randomUUID();
  const form = () => {
    const f = new FormData();
    f.set("requestId", requestId);
    f.append("document", new Blob(["# Idempotent import"]), "note.md");
    return f;
  };
  const first = await api("/imports", "POST", form()),
    second = await api("/imports", "POST", form());
  assert.equal(first.response.status, 201);
  assert.equal(first.data.id, second.data.id);
  assert.equal((await api("/articles")).data.articles.length, before + 1);
});

test("exported Markdown and images can be imported again", async () => {
  const { unzipSync, strFromU8 } = await import("fflate");
  const listing = (await api("/articles")).data.articles;
  const original = listing.find(
    (a: {
      slug: string;
      revision?: { data: { assetMap: Record<string, string> } };
    }) =>
      a.slug.startsWith("article-") &&
      a.revision?.data.assetMap &&
      Object.keys(a.revision.data.assetMap).length,
  );
  assert.ok(original);
  const response = await fetch(
    `${site.origin}/api/admin/articles/${original.id}/export`,
    { headers: { cookie } },
  );
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  assert.ok(files["index.md"]);
  assert.ok(files["_original.md"]);
  const form = new FormData();
  form.set("requestId", randomUUID());
  form.append("document", new Blob([strFromU8(files["index.md"])]), "index.md");
  for (const [name, bytes] of Object.entries(files))
    if (!name.endsWith(".md"))
      form.append("images", new Blob([new Uint8Array(bytes)]), name);
  const result = await api("/imports", "POST", form);
  assert.equal(result.response.status, 201, JSON.stringify(result.data));
  assert.equal(result.data.revision.data.body, original.revision.data.body);
  assert.equal(
    result.data.revision.data.cover,
    result.data.revision.data.assetMap["images/screen.png"],
  );
  assert.equal(
    Object.keys(result.data.revision.data.assetMap).length,
    Object.keys(original.revision.data.assetMap).length,
  );
});

test(
  "oversized uploads are rejected before creating a draft",
  { timeout: 10000 },
  async () => {
    const before = (await api("/articles")).data.articles.length;
    const form = new FormData();
    form.set("requestId", randomUUID());
    form.append("document", new Blob(["# Limits"]), "limits.md");
    form.append(
      "images",
      new Blob([new Uint8Array(11 * 1024 * 1024)]),
      "large.png",
    );
    assert.equal((await api("/imports", "POST", form)).response.status, 413);
    assert.equal((await api("/articles")).data.articles.length, before);
  },
);
