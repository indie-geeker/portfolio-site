import { test } from "node:test";
import assert from "node:assert/strict";
import { repairSettings } from "../../src/lib/server/settings";
import { DEFAULT_SITE_SETTINGS } from "../../src/lib/content/settings";

test("one invalid stored value reverts only itself, not the whole config", () => {
  const stored = structuredClone(DEFAULT_SITE_SETTINGS) as unknown as Record<string, any>;
  stored.theme.preset = "electric-mint";
  stored.profile.brandZh = "我的品牌";
  stored.hero.typewriterWordsZh = []; // now invalid (min 1)
  stored.hero.ctaWorkZh = "看作品";
  stored.theme.customAccent = "not-a-colour"; // invalid
  stored.socials = [stored.socials[0], { broken: true }];

  const { settings, repairs } = repairSettings(stored);
  assert.equal(settings.theme.preset, "electric-mint", "valid neighbours survive");
  assert.equal(settings.profile.brandZh, "我的品牌");
  assert.equal(settings.hero.ctaWorkZh, "看作品");
  assert.deepEqual(settings.hero.typewriterWordsZh, DEFAULT_SITE_SETTINGS.hero.typewriterWordsZh);
  assert.equal(settings.theme.customAccent, DEFAULT_SITE_SETTINGS.theme.customAccent);
  assert.equal(settings.socials.length, 1, "broken list item is dropped");
  assert.deepEqual(
    repairs.map((r) => r.path).sort(),
    ["hero.typewriterWordsZh", "socials[1]", "theme.customAccent"].sort(),
  );
});

test("older stored settings without new sections get defaults and no repairs", () => {
  const legacy = { theme: { preset: "cobalt-studio" }, profile: { brandEn: "Legacy" } };
  const { settings, repairs } = repairSettings(legacy);
  assert.equal(settings.theme.preset, "cobalt-studio");
  assert.equal(settings.profile.brandEn, "Legacy");
  assert.deepEqual(settings.hero, DEFAULT_SITE_SETTINGS.hero);
  assert.deepEqual(settings.about, DEFAULT_SITE_SETTINGS.about);
  assert.equal(settings.modules.footer, true);
  assert.equal(settings.profile.icpEnabled, false);
  assert.equal(settings.profile.icpZhOnly, true);
  assert.equal(settings.profile.icpSubjectNumber, "");
  assert.equal(settings.profile.icpServiceNumber, "");
  assert.equal(settings.profile.icpUrl, "https://beian.miit.gov.cn/");
  assert.deepEqual(repairs, []);

  // Legacy single icpNumber migrates cleanly without repair warnings.
  const migratedService = repairSettings({ profile: { icpNumber: "京ICP备2026000001号-1" } });
  assert.equal(migratedService.settings.profile.icpServiceNumber, "京ICP备2026000001号-1");
  assert.equal(migratedService.settings.profile.icpSubjectNumber, "");
  assert.deepEqual(migratedService.repairs, []);
  const migratedSubject = repairSettings({ profile: { icpNumber: "京ICP备2026000001号" } });
  assert.equal(migratedSubject.settings.profile.icpSubjectNumber, "京ICP备2026000001号");
  assert.equal(migratedSubject.settings.profile.icpServiceNumber, "");
  assert.deepEqual(migratedSubject.repairs, []);
});
