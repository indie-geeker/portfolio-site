import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startSite } from "../helpers/production";
import { DEFAULT_SITE_SETTINGS } from "../../src/lib/content/settings";

let site: Awaited<ReturnType<typeof startSite>>;
let cookie = "";
let csrf = "";

async function adminApi(path: string, method = "GET", body?: unknown) {
  const headers: Record<string, string> = {
    cookie,
    origin: site.origin,
    "x-csrf-token": csrf,
  };
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(`${site.origin}/api/admin${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const set = response.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json() : await response.text();
  if (data && typeof data === "object" && "csrf" in data && typeof data.csrf === "string") {
    csrf = data.csrf;
  }
  return { response, data };
}

before(async () => {
  site = await startSite();
});

after(async () => {
  await site?.stop();
});

test("geo-location, Accept-Language, cookie override and legacy redirects work cleanly", async () => {
  // China region defaults to /zh/
  const cn = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "cf-ipcountry": "CN" },
  });
  assert.equal(cn.status, 302);
  assert.equal(cn.headers.get("location"), "/zh/");
  assert.match(cn.headers.get("vary") || "", /CF-IPCountry/i);

  const hk = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "x-country-code": "HK" },
  });
  assert.equal(hk.status, 302);
  assert.equal(hk.headers.get("location"), "/zh/");

  // Non-China defaults to /en/
  const us = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "cf-ipcountry": "US" },
  });
  assert.equal(us.status, 302);
  assert.equal(us.headers.get("location"), "/en/");

  // Explicit user cookie overrides geo header
  const override = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "cf-ipcountry": "US", cookie: "site_locale=zh-CN" },
  });
  assert.equal(override.status, 302);
  assert.equal(override.headers.get("location"), "/zh/");

  // Fallback to Accept-Language when no geo header exists
  const zhLang = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "accept-language": "zh-CN,zh;q=0.9,en;q=0.8" },
  });
  assert.equal(zhLang.status, 302);
  assert.equal(zhLang.headers.get("location"), "/zh/");

  const frLang = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "accept-language": "fr-FR,fr;q=0.9" },
  });
  assert.equal(frLang.status, 302);
  assert.equal(frLang.headers.get("location"), "/en/");

  // Legacy URLs map cleanly
  const legacyProject = await fetch(`${site.origin}/project`, {
    redirect: "manual",
    headers: { "cf-ipcountry": "CN" },
  });
  assert.equal(legacyProject.status, 302);
  assert.equal(legacyProject.headers.get("location"), "/zh/work");

  const legacyDetail = await fetch(`${site.origin}/detail/sample-app`, {
    redirect: "manual",
    headers: { "cf-ipcountry": "DE" },
  });
  assert.equal(legacyDetail.status, 302);
  assert.equal(legacyDetail.headers.get("location"), "/en/work/sample-app");

  // Unknown single-segment path stays 404 (not caught as a locale)
  const unknown = await fetch(`${site.origin}/nonexistent-route-xyz`, {
    redirect: "manual",
  });
  assert.equal(unknown.status, 404);
});

test("SEO canonical, hreflang, sitemap alternates and dynamic OG image render properly", async () => {
  const zhRes = await fetch(`${site.origin}/zh/`);
  assert.equal(zhRes.status, 200);
  const zhHtml = await zhRes.text();
  assert.match(zhHtml, /<html lang="zh-CN"/);
  assert.match(zhHtml, /rel="canonical" href="[^"]+\/zh\/"/);
  assert.match(zhHtml, /hreflang="zh-CN" href="[^"]+\/zh\/"/);
  assert.match(zhHtml, /hreflang="en" href="[^"]+\/en\/"/);
  assert.match(zhHtml, /hreflang="x-default" href="[^"]+\/en\/"/);
  assert.match(zhHtml, /application\/ld\+json/);
  // Verify core service offerings without pricing
  assert.match(zhHtml, /全栈开发/);
  assert.match(zhHtml, /软件定制/);
  assert.match(zhHtml, /技术顾问/);
  assert.match(zhHtml, /远程岗位/);

  const sitemapRes = await fetch(`${site.origin}/sitemap-0.xml`);
  assert.equal(sitemapRes.status, 200);
  const sitemap = await sitemapRes.text();
  assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  assert.match(sitemap, /\/zh\/work/);
  assert.match(sitemap, /\/en\/work/);

  const ogRes = await fetch(`${site.origin}/og/card.png?title=Hello+World&lang=en`);
  assert.equal(ogRes.status, 200);
  assert.equal(ogRes.headers.get("content-type"), "image/png");
  const buf = Buffer.from(await ogRes.arrayBuffer());
  // PNG magic header
  assert.deepEqual([...buf.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test("admin settings configure theme preset, accent color, socials and module visibility live", async () => {
  assert.equal((await fetch(`${site.origin}/api/admin/settings`)).status, 401);

  await adminApi("/session");
  const login = await adminApi("/login", "POST", {
    username: "owner",
    password: site.password,
  });
  assert.equal(login.response.status, 200);

  const updated = structuredClone(DEFAULT_SITE_SETTINGS);
  updated.theme.preset = "electric-mint";
  updated.theme.scrollFeel = "silk";
  updated.theme.enableIntroCurtain = true;
  updated.theme.useCustomAccent = true;
  updated.theme.customAccent = "#10B981";
  updated.modules.products = false;
  updated.modules.blog = false;
  updated.modules.services = false;
  updated.modules.footer = false;
  updated.socials = [
    {
      id: "custom-x",
      platform: "x",
      nameZh: "我的 X",
      nameEn: "My X",
      handle: "@customhandle",
      descriptionZh: "自定义社媒说明",
      descriptionEn: "Custom social bio",
      url: "https://x.com/customhandle",
      placeholder: false,
      enabled: true,
    },
    {
      ...updated.socials[0],
      id: "social-draft",
      nameZh: "未发布主页测试",
      nameEn: "Unpublished social fixture",
      url: "https://example.com/social-draft",
      placeholder: true,
    },
  ];

  const put = await adminApi("/settings", "PUT", updated);
  assert.equal(put.response.status, 200);

  const html = await (await fetch(`${site.origin}/zh/`)).text();
  assert.match(html, /data-preset="electric-mint"/);
  assert.match(html, /data-scroll-feel="silk"/);
  assert.match(html, /data-intro-curtain/);
  assert.match(html, /--accent:#10B981/i);
  assert.doesNotMatch(html, /id="home-work-heading"/);
  assert.doesNotMatch(html, /id="home-blog-heading"/);
  assert.doesNotMatch(html, /id="home-services-heading"/);
  assert.doesNotMatch(html, /class="studio-footer/);
  assert.match(html, /https:\/\/x\.com\/customhandle/);
  assert.match(html, /@customhandle/);
  assert.doesNotMatch(html, /未发布主页测试|example\.com\/social-draft/);

  const sitemap = await (await fetch(`${site.origin}/sitemap-0.xml`)).text();
  assert.doesNotMatch(sitemap, /\/zh\/work/);
  assert.doesNotMatch(sitemap, /\/zh\/blog/);

  // Restore defaults
  const restore = await adminApi("/settings", "PUT", DEFAULT_SITE_SETTINGS);
  assert.equal(restore.response.status, 200);
  const restoredHtml = await (await fetch(`${site.origin}/zh/`)).text();
  assert.match(restoredHtml, /class="studio-footer/);
});

test("domain ICP filing visibility supports subject/service numbers, Chinese-only mode, and homepage footer display", async () => {
  await adminApi("/session");
  await adminApi("/login", "POST", { username: "owner", password: site.password });

  // 1. Single switch enabled + both subject & service ICP + zhOnly + full dark footer on
  const zhOnly = structuredClone(DEFAULT_SITE_SETTINGS);
  zhOnly.profile.icpEnabled = true;
  zhOnly.profile.icpZhOnly = true;
  zhOnly.profile.icpSubjectNumber = "京ICP备2026000001号";
  zhOnly.profile.icpServiceNumber = "京ICP备2026000001号-1";
  assert.equal((await adminApi("/settings", "PUT", zhOnly)).response.status, 200);

  const zhHtml = await (await fetch(`${site.origin}/zh/`)).text();
  assert.match(zhHtml, /class="studio-footer/);
  assert.match(zhHtml, /data-icp-link="subject"[^>]*>[\s\S]*?京ICP备2026000001号/);
  assert.match(zhHtml, /data-icp-link="service"[^>]*>[\s\S]*?京ICP备2026000001号-1/);
  assert.match(zhHtml, /https:\/\/beian\.miit\.gov\.cn\//);
  const enHtml = await (await fetch(`${site.origin}/en/`)).text();
  assert.doesNotMatch(enHtml, /京ICP备2026000001号/);

  // 2. Enabled + both locales + dark footer hidden -> minimal homepage ICP bar shows both
  const bothLocalesMinimal = structuredClone(zhOnly);
  bothLocalesMinimal.profile.icpZhOnly = false;
  bothLocalesMinimal.modules.footer = false;
  assert.equal((await adminApi("/settings", "PUT", bothLocalesMinimal)).response.status, 200);

  const zhMinimal = await (await fetch(`${site.origin}/zh/`)).text();
  assert.doesNotMatch(zhMinimal, /class="studio-footer/);
  assert.match(zhMinimal, /class="studio-icp-bar/);
  assert.match(zhMinimal, /京ICP备2026000001号\s*<\/a>/);
  assert.match(zhMinimal, /京ICP备2026000001号-1\s*<\/a>/);
  const enMinimal = await (await fetch(`${site.origin}/en/`)).text();
  assert.match(enMinimal, /class="studio-icp-bar/);
  assert.match(enMinimal, /京ICP备2026000001号\s*<\/a>/);
  assert.match(enMinimal, /京ICP备2026000001号-1\s*<\/a>/);

  // 3. Single switch off hides both subject & service numbers together
  const disabled = structuredClone(bothLocalesMinimal);
  disabled.profile.icpEnabled = false;
  assert.equal((await adminApi("/settings", "PUT", disabled)).response.status, 200);
  const zhOff = await (await fetch(`${site.origin}/zh/`)).text();
  assert.doesNotMatch(zhOff, /studio-icp-bar|京ICP备2026000001号/);

  // 4. Reject unsafe javascript: URL
  const badUrl = structuredClone(zhOnly);
  badUrl.profile.icpUrl = "javascript:alert(1)";
  assert.equal((await adminApi("/settings", "PUT", badUrl)).response.status, 422);

  // Restore defaults
  assert.equal((await adminApi("/settings", "PUT", DEFAULT_SITE_SETTINGS)).response.status, 200);
});

test("settings saves are rejected with 409 when the stored version moved on", async () => {
  await adminApi("/session");
  await adminApi("/login", "POST", { username: "owner", password: site.password });
  const put = (body: unknown, ifMatch?: string) =>
    fetch(`${site.origin}/api/admin/settings`, {
      method: "PUT",
      headers: {
        cookie,
        origin: site.origin,
        "x-csrf-token": csrf,
        "content-type": "application/json",
        ...(ifMatch ? { "if-match": ifMatch } : {}),
      },
      body: JSON.stringify(body),
    });

  const loaded = await adminApi("/settings");
  const v0 = loaded.data.version ?? "none";
  const first = await put(DEFAULT_SITE_SETTINGS, v0);
  assert.equal(first.status, 200);
  const v1 = ((await first.json()) as { updatedAt: string }).updatedAt;
  assert.notEqual(v1, v0);

  // A second editor still holding v0 must not overwrite silently.
  const stale = await put(DEFAULT_SITE_SETTINGS, v0);
  assert.equal(stale.status, 409);
  assert.equal(((await stale.json()) as { error: { code: string } }).error.code, "SETTINGS_CONFLICT");

  // Explicit overwrite and the current version both succeed.
  assert.equal((await put(DEFAULT_SITE_SETTINGS, "*")).status, 200);
  const latest = await adminApi("/settings");
  assert.equal((await put(DEFAULT_SITE_SETTINGS, latest.data.version)).status, 200);
});

test("about page copy, lists, stack and portrait are configurable from settings", async () => {
  await adminApi("/session");
  await adminApi("/login", "POST", { username: "owner", password: site.password });

  // Defaults keep the original page.
  const before = await (await fetch(`${site.origin}/zh/about`)).text();
  assert.match(before, /一个人，完整交付好产品/);
  assert.match(before, /\/assets\/author\.jpg/);
  assert.match(before, /<strong>产品设计<\/strong>/);

  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
    "base64",
  );
  const form = new FormData();
  form.append("photo", new Blob([png], { type: "image/png" }), "about.png");
  const uploaded = await fetch(`${site.origin}/api/admin/site-assets`, {
    method: "POST",
    headers: { cookie, origin: site.origin, "x-csrf-token": csrf },
    body: form,
  });
  assert.equal(uploaded.status, 201);
  const { asset } = (await uploaded.json()) as { asset: { id: string } };

  const updated = structuredClone(DEFAULT_SITE_SETTINGS);
  updated.about.photoId = asset.id;
  updated.about.titleZh = "测试关于标题";
  updated.about.backgroundZh = "第一段 **加粗{brandZh}** <script>x</script>\n\n第二段";
  updated.about.nowItems = [{ id: "n1", zh: "测试近期专注", en: "Test now" }];
  updated.about.principles = [];
  updated.about.stackGroups = [{ id: "g1", labelZh: "测试分组", labelEn: "Test group", items: ["TestTool"] }];
  updated.about.showStats = false;
  updated.about.seoTitleZh = "{brand} · 测试关于";
  const put = await adminApi("/settings", "PUT", updated);
  assert.equal(put.response.status, 200);

  const html = await (await fetch(`${site.origin}/zh/about`)).text();
  assert.match(html, /测试关于标题/);
  assert.match(html, new RegExp(`/media/${asset.id}`));
  assert.match(html, /<strong>加粗独立极客<\/strong>/);
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;/, "admin text is escaped");
  assert.doesNotMatch(html, /<script>x<\/script>/);
  assert.match(html, /测试近期专注/);
  assert.match(html, /TestTool/);
  assert.doesNotMatch(html, /清晰胜过炫技/, "empty principles hide the section");
  assert.doesNotMatch(html, /已发布作品/, "stats can be hidden");
  assert.match(html, /<title>[^<]*独立极客 · 测试关于/);
  assert.equal((await fetch(`${site.origin}/media/${asset.id}`)).status, 200);

  const restore = await adminApi("/settings", "PUT", DEFAULT_SITE_SETTINGS);
  assert.equal(restore.response.status, 200);
  assert.equal((await fetch(`${site.origin}/media/${asset.id}`)).status, 404);
});

test("first-screen copy, marquee, SEO title and portrait are configurable from settings", async () => {
  await adminApi("/session");
  await adminApi("/login", "POST", { username: "owner", password: site.password });

  // Portrait upload (multipart) stays private until settings reference it.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
    "base64",
  );
  const form = new FormData();
  form.append("photo", new Blob([png], { type: "image/png" }), "me.png");
  const uploaded = await fetch(`${site.origin}/api/admin/site-assets`, {
    method: "POST",
    headers: { cookie, origin: site.origin, "x-csrf-token": csrf },
    body: form,
  });
  assert.equal(uploaded.status, 201);
  const { asset } = (await uploaded.json()) as { asset: { id: string } };
  assert.equal((await fetch(`${site.origin}/media/${asset.id}`)).status, 404);
  const adminView = await adminApi(`/assets/${asset.id}`);
  assert.equal(adminView.response.status, 200);

  // Large uploads are downscaled to ≤1200px WebP with metadata stripped.
  const big = await sharp({
    create: { width: 3000, height: 2000, channels: 3, background: "#c9350a" },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Copyright: "secret-gps-test" } } })
    .toBuffer();
  const bigForm = new FormData();
  bigForm.append("photo", new Blob([big], { type: "image/jpeg" }), "big.jpg");
  const bigUpload = await fetch(`${site.origin}/api/admin/site-assets`, {
    method: "POST",
    headers: { cookie, origin: site.origin, "x-csrf-token": csrf },
    body: bigForm,
  });
  assert.equal(bigUpload.status, 201);
  const bigAsset = ((await bigUpload.json()) as { asset: { id: string; mime: string } }).asset;
  assert.equal(bigAsset.mime, "image/webp");
  const bigBytes = Buffer.from(
    await (
      await fetch(`${site.origin}/api/admin/assets/${bigAsset.id}`, { headers: { cookie } })
    ).arrayBuffer(),
  );
  const meta = await sharp(bigBytes).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(Math.max(meta.width ?? 0, meta.height ?? 0), 1200);
  assert.equal(meta.exif, undefined, "metadata is stripped");

  const updated = structuredClone(DEFAULT_SITE_SETTINGS);
  updated.hero.photoId = asset.id;
  updated.hero.roleZh = "测试身份";
  updated.hero.typewriterPrefixZh = "我专注于";
  updated.hero.typewriterWordsZh = ["测试词组甲", "测试词组乙"];
  updated.hero.ctaWorkZh = "看看我的作品";
  updated.hero.servicesLineZh = "测试能力摘要";
  updated.hero.marquee = [{ label: "TEST-MARQUEE", accent: true }];
  updated.hero.seoTitleZh = "{brand} · 测试标题";
  updated.hero.showcaseCards = [
    { id: "t1", titleZh: "测试卡片", titleEn: "Test card", subtitleZh: "", subtitleEn: "", tag: "01 / T" },
  ];
  const put = await adminApi("/settings", "PUT", updated);
  assert.equal(put.response.status, 200);

  const html = await (await fetch(`${site.origin}/zh/`)).text();
  assert.match(html, new RegExp(`/media/${asset.id}`));
  assert.match(html, /测试身份/);
  assert.match(html, /我专注于/);
  assert.match(html, /测试词组甲/);
  assert.match(html, /看看我的作品/);
  assert.match(html, /测试能力摘要/);
  assert.match(html, /TEST-MARQUEE/);
  assert.match(html, /<title>[^<]*独立极客 · 测试标题/);
  assert.match(html, /测试卡片/);

  const media = await fetch(`${site.origin}/media/${asset.id}`);
  assert.equal(media.status, 200);
  assert.match(media.headers.get("content-type") || "", /^image\/(webp|png)$/);

  // Unknown portrait ids and empty typewriter lists are rejected.
  const badPhoto = structuredClone(updated);
  badPhoto.hero.photoId = "00000000-0000-4000-8000-000000000000";
  assert.equal((await adminApi("/settings", "PUT", badPhoto)).response.status, 422);
  const noWords = structuredClone(updated);
  noWords.hero.typewriterWordsZh = [];
  assert.equal((await adminApi("/settings", "PUT", noWords)).response.status, 422);

  const restore = await adminApi("/settings", "PUT", DEFAULT_SITE_SETTINGS);
  assert.equal(restore.response.status, 200);
  assert.equal((await fetch(`${site.origin}/media/${asset.id}`)).status, 404);
});

test("public inquiry & newsletter APIs persist to SQLite and expose admin CRUD + CSV export", async () => {
  // Reject honeypot spam
  const spam = await fetch(`${site.origin}/api/inquiries`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({
      scopes: ["fullstack"],
      message: "Automated spam submission content.",
      name: "Bot",
      email: "bot@example.com",
      website: "https://spam.example",
    }),
  });
  assert.equal(spam.status, 422);

  // Legitimate inquiry
  const created = await fetch(`${site.origin}/api/inquiries`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({
      scopes: ["fullstack", "advisory"],
      message: "Looking for a senior full-stack engineer to rebuild our SaaS dashboard.",
      timeline: "Within 1 month",
      name: "Jordan Lin",
      email: "jordan@example.com",
      company: "Northstar Labs",
      locale: "en",
    }),
  });
  assert.equal(created.status, 201);
  const { id } = (await created.json()) as { id: string };
  assert.ok(id);

  // Admin reads, updates, deletes inquiry
  const list = await adminApi("/inquiries");
  assert.equal(list.response.status, 200);
  assert.ok(list.data.inquiries.some((i: { id: string }) => i.id === id));

  const upd = await adminApi(`/inquiries/${id}`, "PUT", {
    status: "replied",
    notes: "Sent intro call link",
  });
  assert.equal(upd.response.status, 200);
  assert.equal(upd.data.inquiry.status, "replied");
  assert.ok(upd.data.inquiry.read_at, "handling an inquiry marks it read");

  // Inbox read-state and bulk actions
  const unread = await adminApi(`/inquiries/${id}`, "PUT", { read: false });
  assert.equal(unread.response.status, 200);
  assert.equal(unread.data.inquiry.read_at, null);
  assert.equal(unread.data.inquiry.notes, "Sent intro call link", "partial update keeps notes");
  const bulk = await adminApi("/inquiries/bulk", "POST", { ids: [id], action: "archive" });
  assert.equal(bulk.response.status, 200);
  assert.equal(bulk.data.changed, 1);
  const afterBulk = await adminApi("/inquiries");
  const archived = afterBulk.data.inquiries.find((i: { id: string }) => i.id === id);
  assert.equal(archived.status, "archived");
  assert.ok(archived.read_at);
  const badBulk = await adminApi("/inquiries/bulk", "POST", { ids: [], action: "read" });
  assert.equal(badBulk.response.status, 422);

  const del = await adminApi(`/inquiries/${id}`, "DELETE");
  assert.equal(del.response.status, 200);

  // Newsletter subscribe + dedupe + CSV export
  const sub1 = await fetch(`${site.origin}/api/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({
      email: "reader@example.com",
      locale: "zh-CN",
      source: "footer",
    }),
  });
  assert.equal(sub1.status, 201);

  const sub2 = await fetch(`${site.origin}/api/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({
      email: "reader@example.com",
      locale: "zh-CN",
      source: "footer",
    }),
  });
  assert.equal(sub2.status, 200);
  assert.equal((await sub2.json()).alreadyExists, true);

  const csvRes = await adminApi("/subscribers/export");
  assert.equal(csvRes.response.status, 200);
  assert.match(String(csvRes.data), /reader@example\.com/);
});

test("personal ICP compliance mode exposes only home + blog + pure-showcase work and returns 404 for disabled routes", async () => {
  await adminApi("/session");
  await adminApi("/login", "POST", { username: "owner", password: site.password });

  // Publish one article and one product so we can verify detail pages stay clean and accessible
  const createdPost = await adminApi("/articles", "POST", {});
  assert.equal(createdPost.response.status, 201);
  const savedPost = await adminApi(`/articles/${createdPost.data.id}`, "PUT", {
    slug: "compliance-note-check",
    expectedVersion: createdPost.data.lock_version,
    data: {
      title: "个人笔记合规测试",
      description: "纯技术笔记测试摘要",
      publishDate: "2026-12-16",
      body: "这是一篇用于验证个人合规模式的测试笔记。",
      language: "zh-CN",
    },
  });
  assert.equal(savedPost.response.status, 200);
  assert.equal(
    (
      await adminApi(`/articles/${createdPost.data.id}/publish`, "POST", {
        revisionId: savedPost.data.latest_revision_id,
        expectedVersion: savedPost.data.lock_version,
        requestId: randomUUID(),
      })
    ).response.status,
    200,
  );

  const createdProduct = await adminApi("/products", "POST", {});
  assert.equal(createdProduct.response.status, 201);
  const savedProduct = await adminApi(`/products/${createdProduct.data.id}`, "PUT", {
    slug: "compliance-cli-demo",
    expectedVersion: createdProduct.data.lock_version,
    data: {
      title: "开源命令行工具",
      description: "纯展示开源工具项目",
      publishDate: "2026-12-16",
      client: "某商业客户名",
      body: "个人业余开发的命令行小工具。",
    },
  });
  assert.equal(savedProduct.response.status, 200);
  assert.equal(
    (
      await adminApi(`/products/${createdProduct.data.id}/publish`, "POST", {
        revisionId: savedProduct.data.latest_revision_id,
        expectedVersion: savedProduct.data.lock_version,
        requestId: randomUUID(),
      })
    ).response.status,
    200,
  );

  // Enable personal compliance mode with ICP (even if icpZhOnly is still true in DB)
  const compliance = structuredClone(DEFAULT_SITE_SETTINGS);
  compliance.profile.personalComplianceMode = true;
  compliance.profile.icpEnabled = true;
  compliance.profile.icpZhOnly = true;
  compliance.profile.icpSubjectNumber = "京ICP备2026000001号";
  compliance.profile.icpServiceNumber = "京ICP备2026000001号-1";
  assert.equal((await adminApi("/settings", "PUT", compliance)).response.status, 200);

  // 1. Root `/` without headers (or even US geo header without cookie) defaults to /zh/
  const rootNoHdr = await fetch(`${site.origin}/`, { redirect: "manual" });
  assert.equal(rootNoHdr.status, 302);
  assert.equal(rootNoHdr.headers.get("location"), "/zh/");

  const rootUs = await fetch(`${site.origin}/`, {
    redirect: "manual",
    headers: { "cf-ipcountry": "US" },
  });
  assert.equal(rootUs.status, 302);
  assert.equal(rootUs.headers.get("location"), "/zh/");

  // 2. Homepage (zh & en) shows blog + work + ICP, and omits commercial/studio copy
  const zhHome = await (await fetch(`${site.origin}/zh/`)).text();
  assert.match(zhHome, /id="home-work-heading"/);
  assert.match(zhHome, /id="home-blog-heading"/);
  assert.match(zhHome, /京ICP备2026000001号/);
  assert.match(zhHome, /京ICP备2026000001号-1/);
  assert.doesNotMatch(zhHome, /id="home-services-heading"|id="process"|id="faq"|id="voices"/);
  assert.doesNotMatch(zhHome, /软件定制|定制软件|技术顾问|远程岗位|工作室体验|开放合作|联系合作|Custom Software|Technical Advisory/);

  const enHome = await (await fetch(`${site.origin}/en/`)).text();
  assert.match(enHome, /京ICP备2026000001号/, "ICP stays visible on /en/ in compliance mode");
  assert.doesNotMatch(enHome, /Custom Software|Technical Advisory|your studio experience/);

  // 3. Pure-showcase work & blog pages stay 200 without commercial CTAs or client label
  const workIndexRes = await fetch(`${site.origin}/zh/work`);
  assert.equal(workIndexRes.status, 200);
  const workIndexHtml = await workIndexRes.text();
  assert.doesNotMatch(workIndexHtml, /定制软件|联系沟通/);

  const workDetailRes = await fetch(`${site.origin}/zh/work/compliance-cli-demo`);
  assert.equal(workDetailRes.status, 200);
  const workDetailHtml = await workDetailRes.text();
  assert.match(workDetailHtml, /开源命令行工具/);
  assert.doesNotMatch(workDetailHtml, /某商业客户名|咨询同类合作|咨询同类项目/);

  const blogDetailRes = await fetch(`${site.origin}/zh/blog/compliance-note-check`);
  assert.equal(blogDetailRes.status, 200);
  const blogDetailHtml = await blogDetailRes.text();
  assert.match(blogDetailHtml, /个人笔记合规测试/);
  assert.doesNotMatch(blogDetailHtml, /开放合作|承接全栈开发|软件定制|技术顾问/);

  // 4. Hidden pages & legacy redirects & interactive APIs all return 404
  for (const blocked of [
    "/contact",
    "/zh/contact",
    "/en/contact",
    "/about",
    "/zh/about",
    "/en/about",
    "/lab",
    "/zh/lab",
    "/en/lab",
  ]) {
    const res = await fetch(`${site.origin}${blocked}`, { redirect: "manual" });
    assert.equal(res.status, 404, `expected 404 for ${blocked}`);
  }

  const inqRes = await fetch(`${site.origin}/api/inquiries`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({
      scopes: ["fullstack"],
      message: "Should be blocked",
      name: "Test",
      email: "test@example.com",
    }),
  });
  assert.equal(inqRes.status, 404);

  const subRes = await fetch(`${site.origin}/api/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: site.origin },
    body: JSON.stringify({ email: "blocked@example.com", locale: "zh-CN" }),
  });
  assert.equal(subRes.status, 404);

  // 5. 404 page never leaks default commercial navbar/footer links
  const notFoundRes = await fetch(`${site.origin}/definitely-missing-compliance-check`);
  assert.equal(notFoundRes.status, 404);
  const notFoundHtml = await notFoundRes.text();
  assert.doesNotMatch(notFoundHtml, /联系合作|软件定制|技术顾问|远程岗位|Full-Stack Dev|Custom Software|工作室体验/);

  // 6. robots.txt omits /admin and sitemap only contains /, /work, /blog
  const robots = await (await fetch(`${site.origin}/robots.txt`)).text();
  assert.doesNotMatch(robots, /\/admin/);

  const sitemap = await (await fetch(`${site.origin}/sitemap-0.xml`)).text();
  assert.match(sitemap, /\/zh\/work/);
  assert.match(sitemap, /\/zh\/blog/);
  assert.doesNotMatch(sitemap, /\/contact|\/about|\/lab/);

  // Clean up fixtures and restore defaults
  await adminApi(`/articles/${createdPost.data.id}`, "DELETE");
  await adminApi(`/products/${createdProduct.data.id}`, "DELETE");
  assert.equal((await adminApi("/settings", "PUT", DEFAULT_SITE_SETTINGS)).response.status, 200);
});
