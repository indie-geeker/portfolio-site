import { test, expect } from "@playwright/test";
import { startSite } from "../helpers/production";
let site: Awaited<ReturnType<typeof startSite>>;
test.beforeAll(async () => (site = await startSite()));
test.afterAll(async () => site?.stop());
test("browser imports, previews, publishes, updates and unpublishes an article", async ({
  page,
}, info) => {
  // This local workflow must not depend on the external font CDN completing.
  await page
    .context()
    .route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.abort(),
    );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(site.origin + "/admin");
  await page.getByLabel("账号", { exact: true }).fill("owner");
  await page.getByLabel("密码", { exact: true }).fill(site.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(site.origin + "/admin");
  await page.locator(".section-nav").getByRole("link", { name: "文章" }).click();
  await expect(page).toHaveURL(site.origin + "/admin/articles");
  await page
    .getByRole("button", { name: "导入 Markdown", exact: true })
    .click();
  await page.locator("#markdown-file").setInputFiles({
    name: "note.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "# 浏览器发布验收\n\n这里是第一版正文。\n\n![配图](screen.png)",
    ),
  });
  await page.locator("#image-files").setInputFiles({
    name: "screen.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page.getByRole("button", { name: "导入为草稿" }).click();
  await expect(page).toHaveURL(/\/admin\/articles\//);
  await expect(page.locator("#title")).toHaveValue("浏览器发布验收");
  await page.getByRole("tab", { name: "预览", exact: true }).click();
  await expect(page.locator("#preview-pane")).toContainText("这里是第一版正文");
  await expect(page.locator("#preview-pane img")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("editor-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "发布文章" }).click();
  await expect(page.locator("#notice")).toContainText("文章已发布");
  const publicPath = await page.locator("#public-link").getAttribute("href");
  const publicPage = await page.context().newPage();
  await publicPage.goto(site.origin + publicPath, {
    waitUntil: "domcontentloaded",
  });
  await expect(publicPage.locator(".studio-prose")).toContainText("第一版正文");
  await page.getByRole("tab", { name: "编辑正文" }).click();
  await page.locator("#body").fill("## 第二版\n\n这段修改暂时只在草稿。");
  await page.getByRole("button", { name: "保存草稿" }).click();
  await expect(page.locator("#notice")).toContainText("草稿已保存");
  await publicPage.reload({ waitUntil: "domcontentloaded" });
  await expect(publicPage.locator(".studio-prose")).toContainText("第一版正文");
  await page.getByRole("button", { name: /发布/ }).click();
  await expect(page.locator("#notice")).toContainText("文章已发布");
  await publicPage.reload({ waitUntil: "domcontentloaded" });
  await expect(publicPage.locator(".studio-prose")).toContainText("第二版");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: info.outputPath("editor-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "下线", exact: true }).click();
  await expect(page.locator("#notice")).toContainText("已下线");
  expect(
    (
      await publicPage.goto(site.origin + publicPath, {
        waitUntil: "domcontentloaded",
      })
    )?.status(),
  ).toBe(404);
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  expect(errors).toEqual([]);
});
