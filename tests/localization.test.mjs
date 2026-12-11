import test from "node:test";
import assert from "node:assert/strict";
import { siteOrigin } from "./helpers/build-site.mjs";

test("bilingual pages render localized headings and reciprocal language links", async () => {
  for (const [locale, lang, alternate, expected] of [
    ["zh", "zh-CN", "en", "文章与笔记"],
    ["en", "en", "zh-CN", "Writing &amp; notes"],
  ]) {
    const response = await fetch(`${siteOrigin}/${locale}/blog`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, new RegExp(`<html[^>]+lang="${lang}"`));
    assert.match(html, new RegExp(`hreflang="${alternate}"`));
    assert.match(html, new RegExp(expected));
  }
});

test("the shared shell provides semantic navigation and social metadata", async () => {
  const response = await fetch(`${siteOrigin}/en/`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /href="#main-content"/);
  assert.match(html, /<main[^>]+id="main-content"/);
  assert.match(html, /rel="canonical"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:image"/);
  assert.match(html, /name="twitter:card"/);
  assert.doesNotMatch(html, /user-scalable=no/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-label="Switch to dark theme"/);
});
