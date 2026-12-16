import { test, expect } from "@playwright/test";
import { startSite } from "../helpers/production";

let site: Awaited<ReturnType<typeof startSite>>;
test.beforeAll(async () => (site = await startSite()));
test.afterAll(async () => site?.stop());

test("admin configures theme preset, accent color, module visibility & socials, and receives contact inquiry", async ({
  page,
}) => {
  await page
    .context()
    .route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.abort(),
    );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. Login to admin
  await page.goto(site.origin + "/admin");
  await page.getByLabel("账号", { exact: true }).fill("owner");
  await page.getByLabel("密码", { exact: true }).fill(site.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(site.origin + "/admin");

  // 2. Open Settings
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator(".section-nav").getByRole("link", { name: "设置" }).click();
  await expect(page).toHaveURL(site.origin + "/admin/settings");

  // Verify two-column alignment across settings tabs (both tall and short tabs)
  for (const tabPattern of [/主题与强调色/, /模块显隐/, /社交媒体/, /品牌与联系方式/, /客户评价/]) {
    await page.getByRole("tab", { name: tabPattern }).click();
    const metrics = await page.evaluate(() => {
      const left = document.querySelector(".sm-editor")!.getBoundingClientRect();
      const right = document.querySelector(".sm-preview-col")!.getBoundingClientRect();
      const viewport = document.querySelector(".pv-viewport")!.getBoundingClientRect();
      return {
        topDiff: Math.abs(left.top - right.top),
        bottomDiff: Math.abs(left.bottom - right.bottom),
        heightDiff: Math.abs(left.height - right.height),
        viewportHeight: viewport.height,
      };
    });
    expect(metrics.topDiff).toBeLessThanOrEqual(1);
    expect(metrics.bottomDiff).toBeLessThanOrEqual(1);
    expect(metrics.heightDiff).toBeLessThanOrEqual(1);
    expect(metrics.viewportHeight).toBeGreaterThan(250);
  }

  // Switch back to Theme tab and pick Electric Mint
  await page.getByRole("tab", { name: /主题与强调色/ }).click();
  await page.getByRole("button", { name: /电光薄荷/ }).click();

  // Switch to Module Visibility tab and hide Lab, FAQ & Global Footer, then enable zh-only ICP
  await page.getByRole("tab", { name: /模块显隐/ }).click();
  await page.locator(".sm-module-card", { hasText: "创意实验室" }).locator("input").uncheck();
  await page.locator(".sm-module-card", { hasText: "常见问题" }).locator("input").uncheck();
  await expect(page.locator(".pv-footer")).toHaveCount(1);
  await page.locator(".sm-module-card", { hasText: "全站深色页脚" }).locator("input").uncheck();
  await expect(page.locator(".pv-footer")).toHaveCount(0);

  await page.locator(".sm-module-card", { hasText: "显示域名备案号" }).locator("input").check();
  await page.getByLabel("主体备案号", { exact: true }).fill("沪ICP备2026001234号");
  await page.getByLabel("服务备案号", { exact: true }).fill("沪ICP备2026001234号-1");
  await expect(page.locator(".pv-icp-bar")).toContainText("沪ICP备2026001234号");
  await expect(page.locator(".pv-icp-bar")).toContainText("沪ICP备2026001234号-1");
  await page.locator('.pv-seg[aria-label="预览语言"]').getByRole("button", { name: "EN" }).click();
  await expect(page.locator(".pv-icp-bar")).toHaveCount(0);
  await page.locator('.pv-seg[aria-label="预览语言"]').getByRole("button", { name: "中" }).click();
  await expect(page.locator(".pv-icp-bar")).toContainText("沪ICP备2026001234号-1");

  // Scroll to bottom so .admin-footer overlaps the bottom viewport, and verify the floating dock buttons are clickable
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const dock = page.locator(".sm-dock");
  await expect(dock).toBeVisible();
  const dockDiscard = dock.getByRole("button", { name: "放弃" });
  const dockSave = dock.getByRole("button", { name: /立即保存/ });
  for (const btn of [dockDiscard, dockSave]) {
    const isTopmost = await btn.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return Boolean(hit && (hit === el || el.contains(hit)));
    });
    expect(isTopmost).toBe(true);
  }

  // Save settings via the bottom floating dock
  await dockSave.click();
  await expect(page.locator(".sm-toast")).toContainText("设置已保存");
  await expect(dock).toHaveCount(0);

  // Verify bottom floating dock "放弃" button also works when scrolled to the footer
  const icpCard = page.locator(".sm-module-card", { hasText: "显示域名备案号" }).locator("input");
  await icpCard.uncheck();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(dock).toBeVisible();
  await dockDiscard.click();
  await expect(dock).toHaveCount(0);
  await expect(icpCard).toBeChecked();

  // 3. Verify live public site reflects preset, hidden modules & Chinese-only homepage ICP footer
  const pub = await page.context().newPage();
  await pub.goto(site.origin + "/zh/", { waitUntil: "domcontentloaded" });
  await expect(pub.locator("html")).toHaveAttribute("data-preset", "electric-mint");
  await expect(pub.locator("#faq")).toHaveCount(0);
  await expect(pub.locator('.header-links a[href="/zh/lab"]')).toHaveCount(0);
  await expect(pub.locator("footer.studio-footer")).toHaveCount(0);
  await expect(pub.locator('footer.studio-icp-bar a[data-icp-link="subject"]')).toHaveText("沪ICP备2026001234号");
  await expect(pub.locator('footer.studio-icp-bar a[data-icp-link="service"]')).toHaveText("沪ICP备2026001234号-1");
  await expect(pub.locator('footer.studio-icp-bar a[data-icp-link="service"]')).toHaveAttribute(
    "href",
    "https://beian.miit.gov.cn/",
  );
  await pub.goto(site.origin + "/en/", { waitUntil: "domcontentloaded" });
  await expect(pub.locator("[data-icp-link]")).toHaveCount(0);

  // Check zero horizontal overflow on desktop & mobile
  await pub.setViewportSize({ width: 1440, height: 900 });
  expect(await pub.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await pub.setViewportSize({ width: 390, height: 844 });
  expect(await pub.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();

  // 4. Submit public 4-step inquiry form on /zh/contact
  await pub.setViewportSize({ width: 1280, height: 900 });
  await pub.goto(site.origin + "/zh/contact?scope=custom-software", {
    waitUntil: "domcontentloaded",
  });
  await pub.locator("#inq-message").fill("需要定制一套内部工单与数据看板系统，支持 Docker 私有部署。");
  await pub.getByLabel(/称呼/).fill("林先生");
  await pub.getByLabel(/电子邮箱/).fill("lin@example.com");
  await pub.getByRole("button", { name: /发送合作消息/ }).click();
  await expect(pub.getByText("已收到你的消息")).toBeVisible();

  // 5. Verify inquiry appears in /admin/leads
  await page.locator(".section-nav").getByRole("link", { name: /询盘/ }).click();
  await expect(page).toHaveURL(/\/admin\/leads(?:\?|$)/);
  const reader = page.locator(".inbox-reader");
  await expect(reader.getByText("林先生")).toBeVisible();
  await expect(reader.getByText("lin@example.com")).toBeVisible();
  // Opening the inquiry marks it read, which clears the sidebar unread badge.
  await expect(page.locator(".section-nav .nav-count")).toHaveCount(0);

  // Delete test inquiry
  page.once("dialog", (d) => d.accept());
  await page.locator("[data-inq-delete]").first().click();

  await pub.close();
  expect(errors).toEqual([]);
});
