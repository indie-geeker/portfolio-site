import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSite, siteOrigin } from './helpers/build-site.mjs';

const contentConfigPath = join(process.cwd(), 'src', 'content.config.ts');
await buildSite();

test('work index renders the empty state and owner contact links in both languages', async () => {
  for (const [locale, emptyState] of [
    ['zh', /首批作品案例正在整理发布中/],
    ['en', /Case studies are currently being published/],
  ]) {
    const response = await fetch(`${siteOrigin}/${locale}/work`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, emptyState);
    assert.match(html, /https:\/\/github\.com\/indie-geeker/);
    assert.match(html, /mailto:indiegeeker@gmail\.com/);
    assert.doesNotMatch(html, /href="\/(?:zh|en)\/work\/[^"/]+/);
  }
});

test('missing product detail routes return 404 for current and legacy URLs', async () => {
  for (const path of ['/zh/work/missing-product-fixture', '/detail/missing-product-fixture']) {
    const response = await fetch(siteOrigin + path);
    assert.equal(response.status, 404);
  }
});

test('project content schema keeps image-validated cover and gallery fields ready for future products', () => {
  const contentConfig = readFileSync(contentConfigPath, 'utf8');
  assert.match(contentConfig, /schema:\s*\(\{\s*image\s*\}\)\s*=>\s*z\.object\(/);
  assert.match(contentConfig, /cover:\s*image\(\)/);
  assert.match(contentConfig, /gallery:\s*z\.array\(image\(\)\)/);
});
