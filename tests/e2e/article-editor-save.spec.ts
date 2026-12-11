import { test, expect, type Page } from "@playwright/test";
import { startSite } from "../helpers/production";

let site: Awaited<ReturnType<typeof startSite>>;
test.beforeAll(async () => (site = await startSite()));
test.afterAll(async () => site?.stop());
test.beforeEach(async ({ page }) => {
  await page
    .context()
    .route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
      route.abort(),
    );
  await page.goto(site.origin + "/admin", { waitUntil: "domcontentloaded" });
  await page.getByLabel("账号", { exact: true }).fill("owner");
  await page.getByLabel("密码", { exact: true }).fill(site.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(site.origin + "/admin");
  await page.getByRole("button", { name: "新建文章" }).click();
  await expect(page).toHaveURL(/\/admin\/articles\//);
  await page.locator("#title").fill("保存期间编辑验收");
  await page.locator("#body").fill("提交时的正文 A");
});

// Hold a real committed response so the race is deterministic without sleeps.
async function holdResponse(page: Page, suffix = "") {
  const id = new URL(page.url()).pathname.split("/").pop();
  let release!: () => void;
  let committed!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const received = new Promise<void>((resolve) => (committed = resolve));
  await page.route(
    `${site.origin}/api/admin/articles/${id}${suffix}`,
    async (route) => {
      const response = await route.fetch();
      committed();
      await gate;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  return { received, release };
}

async function article(page: Page) {
  const id = new URL(page.url()).pathname.split("/").pop();
  return (
    await page.request.get(`${site.origin}/api/admin/articles/${id}`)
  ).json();
}

test("typing during save remains unsaved, warns before leaving and can be saved again", async ({
  page,
}) => {
  const pending = await holdResponse(page);
  await page.locator("#save").click();
  await pending.received;
  await page.locator("#body").fill("响应返回前输入的正文 B");
  pending.release();
  await expect(page.locator("#save")).toBeEnabled();
  await expect(page.locator("#save-status")).toHaveText("未保存");
  await expect(page.locator("#notice")).toContainText("后续修改尚未保存");
  expect((await article(page)).revision.data.body).toBe("提交时的正文 A");

  const dialogPromise = page.waitForEvent("dialog", { timeout: 5000 });
  const reloading = page.evaluate(() => location.reload());
  const dialog = await dialogPromise;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await reloading;
  await expect(page.locator("#body")).toHaveValue("响应返回前输入的正文 B");

  await page.locator("#save").click();
  await expect(page.locator("#save-status")).toHaveText("草稿");
  expect((await article(page)).revision.data.body).toBe(
    "响应返回前输入的正文 B",
  );
});

test("typing during the save before publication prevents publishing the stale revision", async ({
  page,
}) => {
  const pending = await holdResponse(page);
  await page.locator("#publish").click();
  await pending.received;
  await page.locator("#body").fill("发布前继续输入的正文 B");
  pending.release();
  await expect(page.locator("#publish")).toBeEnabled();
  await expect(page.locator("#save-status")).toHaveText("未保存");
  await expect(page.locator("#notice")).toContainText("再次点击发布");
  const draft = await article(page);
  expect(draft.published_revision_id).toBeNull();
  expect(draft.revision.data.body).toBe("提交时的正文 A");

  await page.locator("#publish").click();
  await expect(page.locator("#notice")).toContainText("文章已发布");
  const published = await article(page);
  expect(published.published_revision_id).toBe(published.latest_revision_id);
  expect(published.revision.data.body).toBe("发布前继续输入的正文 B");
  const response = await page.request.get(
    `${site.origin}/blog/${published.slug}`,
  );
  expect(await response.text()).toContain("发布前继续输入的正文 B");
});

test("typing during publication keeps the newer local edits unsaved", async ({
  page,
}) => {
  const pending = await holdResponse(page, "/publish");
  await page.locator("#publish").click();
  await pending.received;
  await page.locator("#body").fill("发布响应返回前输入的正文 B");
  pending.release();
  await expect(page.locator("#publish")).toBeEnabled();
  await expect(page.locator("#save-status")).toHaveText("未保存");
  await expect(page.locator("#notice")).toContainText("后续修改尚未保存");
  const published = await article(page);
  expect(published.revision.data.body).toBe("提交时的正文 A");

  await page.locator("#publish").click();
  await expect(page.locator("#save-status")).toHaveText("已发布");
  expect((await article(page)).revision.data.body).toBe(
    "发布响应返回前输入的正文 B",
  );
});
