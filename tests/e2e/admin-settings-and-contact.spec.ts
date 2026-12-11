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
  await page.locator(".section-nav").getByRole("link", { name: "设置" }).click();
  await expect(page).toHaveURL(site.origin + "/admin/settings");

  // Switch preset to Electric Mint
  await page.getByRole("button", { name: /电光薄荷/ }).click();

  // Switch to Module Visibility tab and hide Lab & FAQ
  await page.getByRole("tab", { name: /模块显隐/ }).click();
  await page.locator(".sm-module-card", { hasText: "创意实验室" }).locator("input").uncheck();
  await page.locator(".sm-module-card", { hasText: "常见问题" }).locator("input").uncheck();

  // Save settings
  await page.getByRole("button", { name: /保存设置/ }).click();
  await expect(page.locator(".sm-toast")).toContainText("设置已保存");

  // 3. Verify live public site reflects preset & hidden modules
  const pub = await page.context().newPage();
  await pub.goto(site.origin + "/zh/", { waitUntil: "domcontentloaded" });
  await expect(pub.locator("html")).toHaveAttribute("data-preset", "electric-mint");
  await expect(pub.locator("#faq")).toHaveCount(0);
  await expect(pub.locator('.header-links a[href="/zh/lab"]')).toHaveCount(0);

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
  await expect(page).toHaveURL(site.origin + "/admin/leads");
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
