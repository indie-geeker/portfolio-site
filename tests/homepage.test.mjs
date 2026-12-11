import test from "node:test";
import assert from "node:assert/strict";
import { siteOrigin } from "./helpers/build-site.mjs";

test("bilingual homepages render current work, writing, and contact channels", async () => {
  for (const locale of ["zh", "en"]) {
    const response = await fetch(`${siteOrigin}/${locale}/`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /id="home-work-heading"/);
    assert.match(html, /id="home-blog-heading"/);
    assert.match(html, /Newest Non-Featured Article/);
    assert.match(html, /id="home-socials-heading"/);
    assert.match(html, /href="https:\/\/github\.com\/indie-geeker"/);
    assert.match(html, /mailto:indiegeeker@gmail\.com/);
    assert.match(html, /href="\/rss\.xml"/);
    assert.doesNotMatch(html, /Pending setup|即将开放|X \(Twitter\)|小红书|LinkedIn/);
    assert.match(html, /data-hero-card/);
  }
});
