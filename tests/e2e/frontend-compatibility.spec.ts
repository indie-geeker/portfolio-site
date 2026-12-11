import { test, expect } from "@playwright/test";
import { startSite } from "../helpers/production";

let site: Awaited<ReturnType<typeof startSite>>;
test.beforeAll(async () => (site = await startSite()));
test.afterAll(async () => site?.stop());

test("redesigned bilingual SEO routes, theme cycling, interactive modules, and mobile menu work cleanly", async ({
  page,
}) => {
  await page
    .context()
    .route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.abort(),
    );
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // Default English visit via root redirect
  await page.goto(site.origin + "/en/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Navigate to Work via header link
  await page.locator(".header-links").getByRole("link", { name: "Work" }).click();
  await expect(page).toHaveURL(site.origin + "/en/work");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Selected work");

  // Switch to Chinese via direct hreflang link (sets site_locale cookie)
  await page.locator('header [data-set-locale="zh-CN"]').click();
  await expect(page).toHaveURL(site.origin + "/zh/work");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");

  // Cycle theme mode (editorial -> light -> dark)
  const initialMode = await page.locator("html").getAttribute("data-theme-mode");
  await page.locator("header [data-theme-cycle]").click();
  await expect
    .poll(() => page.locator("html").getAttribute("data-theme-mode"))
    .not.toBe(initialMode);

  // Mobile fullscreen numbered menu overlay
  await page.setViewportSize({ width: 390, height: 844 });
  const menuBtn = page.locator("header [data-menu-toggle]");
  await menuBtn.click();
  await expect(menuBtn).toHaveAttribute("aria-expanded", "true");
  await page
    .locator("#studio-menu-overlay")
    .getByRole("link", { name: /文章/ })
    .click();
  await expect(page).toHaveURL(site.origin + "/zh/blog");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("文章与笔记");

  // Legacy unprefixed URL still redirects to user's saved Chinese locale
  await page.goto(site.origin + "/project", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(site.origin + "/zh/work");

  expect(errors).toEqual([]);
});
