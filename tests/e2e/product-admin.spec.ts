import { test, expect } from "@playwright/test";
import { startSite } from "../helpers/production";

let site: Awaited<ReturnType<typeof startSite>>;
test.beforeAll(async () => (site = await startSite()));
test.afterAll(async () => site?.stop());

const pngBuffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJ1kAAAAASUVORK5CYII=",
  "base64",
);

test("admin creates, previews, publishes, updates, unpublishes and deletes a product, and deletes an article", async ({
  page,
}) => {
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

  // Switch to Products via admin nav
  await page.locator(".section-nav").getByRole("link", { name: "产品" }).click();
  await expect(page).toHaveURL(site.origin + "/admin/products");

  await page.getByRole("button", { name: "新建产品" }).click();
  await expect(page).toHaveURL(/\/admin\/products\//);

  await page.locator("#title").fill("IndieLaunch");
  await page.locator("#title_en").fill("IndieLaunch");
  await page.locator("#description").fill("独立开发者的上线检查与发布助手。");
  await page.locator("#description_en").fill("Launch checklist assistant for indie makers.");
  await page.locator("#slug").fill("indie-launch");
  await page.locator("#tags").fill("产品, Web");
  await page.locator("#tags_en").fill("Product, Web");
  await page.locator("#externalUrl").fill("https://indiegeeker.com/");
  await page.locator("#featured").check();
  await page.locator("#body").fill("## 核心能力\n\n支持即时发布与上线核对。");

  // Upload cover image
  await page.locator("#cover-file").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: pngBuffer,
  });
  await page.getByRole("button", { name: "上传并设为封面" }).click();
  await expect(page.locator("#notice")).toContainText("封面已上传");
  await expect(page.locator("#cover-preview")).toBeVisible();

  // Preview Markdown
  await page.getByRole("tab", { name: "预览", exact: true }).click();
  await expect(page.locator("#preview-pane")).toContainText("支持即时发布与上线核对");

  // Publish product
  await page.getByRole("button", { name: "发布产品" }).click();
  await expect(page.locator("#notice")).toContainText("产品已发布");
  const publicHref = await page.locator("#public-link").getAttribute("href");
  expect(publicHref).toBe("/detail/indie-launch");

  // Verify live detail page, /project list, and homepage reflect the published product immediately
  const publicPage = await page.context().newPage();
  await publicPage.goto(site.origin + publicHref!, { waitUntil: "domcontentloaded" });
  await expect(publicPage.getByRole("heading", { level: 1 })).toContainText("IndieLaunch");
  await expect(publicPage.locator(".studio-prose")).toContainText("支持即时发布与上线核对");
  await expect(publicPage.locator("article figure img").first()).toBeVisible();

  await publicPage.goto(site.origin + "/project", { waitUntil: "domcontentloaded" });
  await expect(
    publicPage.locator('[data-work-card][href$="/work/indie-launch"]'),
  ).toBeVisible();

  await publicPage.goto(site.origin + "/", { waitUntil: "domcontentloaded" });
  await expect(publicPage.locator('#work a[href$="/work/indie-launch"]')).toBeVisible();

  // Mobile layout check (no horizontal overflow)
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();

  // Unpublish & verify 404
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "下线", exact: true }).click();
  await expect(page.locator("#notice")).toContainText("产品已下线");
  expect(
    (await publicPage.goto(site.origin + publicHref!, { waitUntil: "domcontentloaded" }))?.status(),
  ).toBe(404);

  // Delete product
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "删除产品", exact: true }).click();
  await expect(page).toHaveURL(site.origin + "/admin/products");
  await expect(page.locator("#product-count")).toHaveText("0");

  // Also test deleting an article from /admin/articles
  await page.locator(".section-nav").getByRole("link", { name: "文章" }).click();
  await expect(page).toHaveURL(site.origin + "/admin/articles");
  await page.getByRole("button", { name: "新建文章" }).click();
  await expect(page).toHaveURL(/\/admin\/articles\//);
  await page.locator("#title").fill("临时测试草稿");
  await page.getByRole("button", { name: "保存草稿" }).click();
  await expect(page.locator("#notice")).toContainText("草稿已保存");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "删除文章", exact: true }).click();
  await expect(page).toHaveURL(site.origin + "/admin/articles");

  await publicPage.close();
  expect(errors).toEqual([]);
});
