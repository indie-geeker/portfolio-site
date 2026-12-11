import { api, notice } from "./admin-client";
import {
  bindMarkdownToolbar,
  bindSaveShortcut,
  setSaveStatus,
  setToolbarEnabled,
  syncAssetCounter,
  updateEditorStats,
} from "./editor-utils";
import type { ArticleInput } from "../lib/content/article";
const root = document.querySelector<HTMLElement>("#editor")!;
const id = root.dataset.id!;
let version = Number(root.dataset.version),
  revisionId = root.dataset.revision!,
  assetMap = JSON.parse(root.dataset.assetMap || "{}"),
  editVersion = 0,
  dirty = false;
const field = (name: string) =>
  document.getElementById(name) as HTMLInputElement;
const data = (): ArticleInput => ({
  title: field("title").value,
  title_en: field("title_en").value,
  description: field("description").value,
  description_en: field("description_en").value,
  body: field("body").value,
  publishDate: field("publishDate").value,
  language: field("language").value as "zh-CN" | "en",
  tags: field("tags")
    .value.split(/[,，]/)
    .map((v) => v.trim())
    .filter(Boolean),
  featured: field("featured").checked,
  featuredOrder: field("featuredOrder").value
    ? Number(field("featuredOrder").value)
    : undefined,
  read: field("read").value ? Number(field("read").value) : undefined,
  cover: field("cover").value || null,
  assetMap,
});
function syncStats() {
  const textarea = document.getElementById("body") as HTMLTextAreaElement;
  updateEditorStats(textarea.value);
}
function mark() {
  editVersion++;
  dirty = true;
  setSaveStatus("未保存");
  syncStats();
}
syncStats();
syncAssetCounter();
root.addEventListener("input", mark);
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
  }
});
function locked(value: boolean) {
  root
    .querySelectorAll<HTMLButtonElement>("button")
    .forEach((b) => (b.disabled = value));
}
async function save() {
  const submittedEditVersion = editVersion;
  const a = await api(`/articles/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      data: data(),
      slug: field("slug").value,
      expectedVersion: version,
    }),
  });
  version = a.lock_version;
  revisionId = a.latest_revision_id;
  dirty = editVersion !== submittedEditVersion;
  setSaveStatus(dirty ? "未保存" : a.status);
  return a;
}
async function action(fn: () => Promise<void>) {
  locked(true);
  try {
    await fn();
  } catch (e) {
    notice((e as Error).message, true);
  } finally {
    locked(false);
  }
}
const handleSave = () =>
  action(async () => {
    await save();
    notice(
      dirty
        ? "提交时的草稿已保存，后续修改尚未保存。"
        : "草稿已保存，线上文章未改变。",
    );
  });
document.querySelector("#save")!.addEventListener("click", handleSave);
bindSaveShortcut(handleSave);
bindMarkdownToolbar(
  () => document.getElementById("body") as HTMLTextAreaElement,
  mark,
);
document.querySelector("#preview-tab")!.addEventListener("click", () =>
  action(async () => {
    const rendered = await api(`/articles/${id}/preview`, {
      method: "POST",
      body: JSON.stringify(data()),
    });
    document.querySelector("#preview-pane")!.innerHTML = rendered.html;
    document.querySelector<HTMLElement>("#body-pane")!.hidden = true;
    document.querySelector<HTMLElement>("#preview-pane")!.hidden = false;
    field("edit-tab").setAttribute("aria-selected", "false");
    field("preview-tab").setAttribute("aria-selected", "true");
    setToolbarEnabled(false);
    notice(
      [...rendered.issues, ...rendered.warnings].join("\n") || "预览已更新。",
    );
  }),
);
document.querySelector("#edit-tab")!.addEventListener("click", () => {
  document.querySelector<HTMLElement>("#body-pane")!.hidden = false;
  document.querySelector<HTMLElement>("#preview-pane")!.hidden = true;
  field("edit-tab").setAttribute("aria-selected", "true");
  field("preview-tab").setAttribute("aria-selected", "false");
  setToolbarEnabled(true);
});
async function publish(unpublish = false) {
  if (unpublish && !confirm("下线后访客将无法访问这篇文章。确定下线？")) return;
  await action(async () => {
    if (dirty && !unpublish) await save();
    if (dirty && !unpublish) {
      notice("保存期间内容已修改，请再次点击发布以保存并发布最新内容。");
      return;
    }
    const requestId = crypto.randomUUID();
    let result;
    try {
      result = await api(
        `/articles/${id}/${unpublish ? "unpublish" : "publish"}`,
        {
          method: "POST",
          body: JSON.stringify({
            revisionId,
            expectedVersion: version,
            requestId,
          }),
        },
      );
    } catch (error) {
      try {
        result = await api(`/operations/${requestId}`);
      } catch {
        throw error;
      }
    }
    version = result.version;
    field("unpublish").hidden = unpublish;
    document.querySelector("#publish")!.textContent = unpublish
      ? "发布文章"
      : "更新发布";
    const link = document.querySelector<HTMLAnchorElement>("#public-link")!;
    link.href = result.url;
    link.hidden = unpublish;
    field("slug").readOnly = true;
    setSaveStatus(dirty ? "未保存" : unpublish ? "已下线" : "已发布");
    notice(
      (unpublish ? "文章已下线。" : "文章已发布，可以打开线上页面查看。") +
        (dirty ? "后续修改尚未保存。" : ""),
    );
  });
}
document.querySelector("#publish")!.addEventListener("click", () => publish());
document
  .querySelector("#unpublish")!
  .addEventListener("click", () => publish(true));
document.querySelector("#upload")!.addEventListener("click", () =>
  action(async () => {
    const files = field("asset-files").files;
    if (!files?.length) throw new Error("请先选择图片");
    const upload = new FormData();
    if (field("asset-path").value) {
      if (files.length !== 1)
        throw new Error("指定相对路径时每次只上传一张图片");
      upload.set("path", field("asset-path").value);
    }
    for (const f of files) upload.append("images", f, f.name);
    const result = await api(`/articles/${id}/assets`, {
      method: "POST",
      body: upload,
    });
    for (const asset of result.assets) {
      assetMap[asset.path] = asset.id;
      const li = document.createElement("li");
      li.className = "asset-item";
      li.dataset.assetId = asset.id;
      li.dataset.assetPath = asset.path;
      li.innerHTML = `<img src="/api/admin/assets/${asset.id}" alt="" loading="lazy" /><div class="asset-item__meta"><span class="asset-item__path"></span><div class="asset-item__actions"><button type="button" class="mini-btn" data-insert-asset="">插入正文</button><button type="button" class="mini-btn" data-cover-asset="">设为封面</button></div></div>`;
      li.querySelector(".asset-item__path")!.textContent = asset.path;
      li.querySelector<HTMLButtonElement>("[data-insert-asset]")!.dataset.insertAsset = asset.path;
      li.querySelector<HTMLButtonElement>("[data-cover-asset]")!.dataset.coverAsset = asset.id;
      document.querySelector("#asset-list")!.append(li);
      const option = new Option(asset.path, asset.id);
      (field("cover") as unknown as HTMLSelectElement).add(option);
    }
    field("asset-files").value = "";
    field("asset-path").value = "";
    syncAssetCounter();
    mark();
    notice("图片已添加，请保存草稿或发布。");
  }),
);

function syncCoverPreview() {
  const coverId = field("cover").value;
  const img = document.querySelector<HTMLImageElement>("#cover-preview");
  if (!img) return;
  if (coverId) {
    img.src = `/api/admin/assets/${coverId}`;
    img.hidden = false;
  } else {
    img.removeAttribute("src");
    img.hidden = true;
  }
}

field("cover").addEventListener("change", syncCoverPreview);

function insertIntoBody(markdown: string) {
  const textarea = document.getElementById("body") as HTMLTextAreaElement;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const prefix = start > 0 && textarea.value[start - 1] !== "\n" ? "\n" : "";
  const snippet = `${prefix}${markdown}\n`;
  textarea.setRangeText(snippet, start, end, "end");
  textarea.focus();
  mark();
}

document.querySelector("#asset-list")!.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const insertBtn = target.closest<HTMLButtonElement>("[data-insert-asset]");
  if (insertBtn?.dataset.insertAsset) {
    insertIntoBody(`![](${insertBtn.dataset.insertAsset})`);
    notice(`已插入图片路径：${insertBtn.dataset.insertAsset}`);
    return;
  }
  const coverBtn = target.closest<HTMLButtonElement>("[data-cover-asset]");
  if (coverBtn?.dataset.coverAsset) {
    field("cover").value = coverBtn.dataset.coverAsset;
    syncCoverPreview();
    mark();
    notice("已设为封面，请保存草稿或发布。");
  }
});

document.querySelector("#delete-article")?.addEventListener("click", () =>
  action(async () => {
    if (!confirm("确定永久删除这篇文章及其全部图片附件？删除后无法恢复。"))
      return;
    await api(`/articles/${id}`, { method: "DELETE" });
    dirty = false;
    location.href = "/admin/articles";
  }),
);
