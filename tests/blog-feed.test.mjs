import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSite, siteDir, siteOrigin } from "./helpers/build-site.mjs";
await buildSite();
test("blog HTTP routes do not publish missing articles, hidden templates or drafts", async () => {
  for (const slug of [
    "missing-article-fixture",
    "article-template",
    "chinese-article-template",
    "future-draft-feed-fixture",
  ])
    assert.equal((await fetch(`${siteOrigin}/blog/${slug}`)).status, 404);
});
test("rss excludes hidden and draft blog entries while keeping publish dates", () => {
  const xml = readFileSync(join(siteDir, "rss.xml"), "utf8");
  assert.doesNotMatch(
    xml,
    /article-template|chinese-article-template|Future Draft Feed Fixture|future-draft-feed-fixture/,
  );
  assert.match(xml, /<pubDate>.*GMT<\/pubDate>/);
  assert.match(xml, /<\?xml-stylesheet[^>]+href="\/rss\/feed\.xsl"/);
});
