import { test } from "node:test";
import assert from "node:assert/strict";
import { repairSettings } from "../../src/lib/server/settings";
import {
  DEFAULT_SITE_SETTINGS,
  applyPersonalCompliance,
} from "../../src/lib/content/settings";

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
  assert.equal(settings.profile.personalComplianceMode, false);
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

test("applyPersonalCompliance hides commercial/interactive modules and sanitizes defaults without mutating input", () => {
  const input = structuredClone(DEFAULT_SITE_SETTINGS);
  input.profile.personalComplianceMode = true;
  input.profile.icpEnabled = true;
  input.profile.icpZhOnly = true;
  input.profile.icpSubjectNumber = "京ICP备2026000001号";
  input.profile.wechatId = "demo_wechat";

  const effective = applyPersonalCompliance(input);

  // Keeps Home + Blog + pure-showcase Work; disables commercial/interactive modules
  assert.equal(effective.modules.products, true);
  assert.equal(effective.modules.blog, true);
  assert.equal(effective.modules.services, false);
  assert.equal(effective.modules.process, false);
  assert.equal(effective.modules.voices, false);
  assert.equal(effective.modules.faq, false);
  assert.equal(effective.modules.contact, false);
  assert.equal(effective.modules.newsletter, false);
  assert.equal(effective.modules.lab, false);
  assert.equal(effective.modules.about, false);

  // Forces ICP visible on all locales and removes commercial default text
  assert.equal(effective.profile.icpZhOnly, false);
  assert.equal(effective.profile.availabilityEnabled, false);
  assert.equal(effective.profile.wechatId, "");
  assert.doesNotMatch(effective.profile.heroSummaryZh, /软件定制|技术顾问|远程岗位/);
  assert.doesNotMatch(effective.profile.footerHeadlineZh, /新项目|远程机会/);
  assert.doesNotMatch(effective.hero.seoKeywordsZh, /软件定制|技术顾问|远程开发/);

  // Original stored object stays untouched
  assert.equal(input.modules.services, true);
  assert.equal(input.profile.icpZhOnly, true);
  assert.equal(input.profile.wechatId, "demo_wechat");
});
