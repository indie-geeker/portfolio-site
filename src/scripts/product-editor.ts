import { api, notice } from "./admin-client";
import {
  bindMarkdownToolbar,
  bindSaveShortcut,
  setSaveStatus,
  setToolbarEnabled,
  syncAssetCounter,
  updateEditorStats,
} from "./editor-utils";
import type { ProductInput } from "../lib/content/product";

const root = document.querySelector<HTMLElement>("#product-editor")!;
const id = root.dataset.id!;
let version = Number(root.dataset.version),
  revisionId = root.dataset.revision!,
  assetMap: Record<string, string> = JSON.parse(root.dataset.assetMap || "{}"),
  gallery: string[] = JSON.parse(root.dataset.gallery || "[]"),
  editVersion = 0,
  dirty = false,
  activeBodyField: "body" | "body_en" = "body";

const field = (name: string) =>
  document.getElementById(name) as HTMLInputElement;

const splitTags = (value: string) =>
  value
    .split(/[,，]/)
    .map((v) => v.trim())
    .filter(Boolean);

const collectData = (): ProductInput => ({
  title: field("title").value,
  title_en: field("title_en").value,
  description: field("description").value,
  description_en: field("description_en").value,
  publishDate: field("publishDate").value,
  status: field("status").value,
  status_en: field("status_en").value,
  tags: splitTags(field("tags").value),
  tags_en: splitTags(field("tags_en").value),
  concept: field("concept").checked,
  externalUrl: field("externalUrl").value.trim(),
  featured: field("featured").checked,
  featuredOrder: field("featuredOrder").value
    ? Number(field("featuredOrder").value)
    : undefined,
  cover: field("cover").value || null,
  gallery: [...gallery],
  assetMap,
  body: field("body").value,
  body_en: field("body_en").value,
  role: field("role")?.value.trim() || "",
  role_en: field("role_en")?.value.trim() || "",
  client: field("client")?.value.trim() || "",
  client_en: field("client_en")?.value.trim() || "",
  timeline: field("timeline")?.value.trim() || "",
  timeline_en: field("timeline_en")?.value.trim() || "",
  outcome: field("outcome")?.value.trim() || "",
  outcome_en: field("outcome_en")?.value.trim() || "",
  category: field("category")?.value || "product",
  repoUrl: field("repoUrl")?.value.trim() || "",
  techStack: splitTags(field("techStack")?.value || ""),
});

function syncStats() {
  const textarea = document.getElementById(
    activeBodyField,
  ) as HTMLTextAreaElement;
  updateEditorStats(textarea.value);
}

function syncStagePresetActive() {
  const current = field("status").value.trim();
  root.querySelectorAll<HTMLButtonElement>("[data-stage-zh]").forEach((btn) => {
    btn.classList.toggle("is-active", (btn.dataset.stageZh || "") === current);
  });
}

function mark() {
  editVersion++;
  dirty = true;
  setSaveStatus("未保存");
  syncStats();
  syncStagePresetActive();
}

syncStats();
syncAssetCounter();
syncStagePresetActive();
root.addEventListener("input", mark);
window.addEventListener("beforeunload", (e) => {
  if (dirty) e.preventDefault();
});

function locked(value: boolean) {
  root
    .querySelectorAll<HTMLButtonElement>("button")
    .forEach((b) => (b.disabled = value));
}

async function save() {
  const submittedEditVersion = editVersion;
  const p = await api(`/products/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      data: collectData(),
      slug: field("slug").value,
      expectedVersion: version,
    }),
  });
  version = p.lock_version;
  revisionId = p.latest_revision_id;
  dirty = editVersion !== submittedEditVersion;
  setSaveStatus(dirty ? "未保存" : p.status);
  return p;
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
        : "草稿已保存，线上产品未改变。",
    );
  });

document.querySelector("#save")!.addEventListener("click", handleSave);
bindSaveShortcut(handleSave);
bindMarkdownToolbar(
  () => document.getElementById(activeBodyField) as HTMLTextAreaElement,
  mark,
);

// Tabs: zh / en / preview
const switchTab = (tab: "zh" | "en" | "preview") => {
  const zhPane = document.getElementById("body-zh-pane")!;
  const enPane = document.getElementById("body-en-pane")!;
  const previewPane = document.getElementById("preview-pane")!;
  zhPane.hidden = tab !== "zh";
  enPane.hidden = tab !== "en";
  previewPane.hidden = tab !== "preview";
  field("edit-zh-tab").setAttribute("aria-selected", String(tab === "zh"));
  field("edit-en-tab").setAttribute("aria-selected", String(tab === "en"));
  field("preview-tab").setAttribute("aria-selected", String(tab === "preview"));
  if (tab === "zh") activeBodyField = "body";
  if (tab === "en") activeBodyField = "body_en";
  setToolbarEnabled(tab !== "preview");
  syncStats();
};

document
  .querySelector("#edit-zh-tab")!
  .addEventListener("click", () => switchTab("zh"));
document
  .querySelector("#edit-en-tab")!
  .addEventListener("click", () => switchTab("en"));
document.querySelector("#preview-tab")!.addEventListener("click", () =>
  action(async () => {
    const rendered = await api(`/products/${id}/preview`, {
      method: "POST",
      body: JSON.stringify(collectData()),
    });
    const previewPane = document.getElementById("preview-pane")!;
    const sections: string[] = [];
    if (rendered.html) {
      sections.push(`<h3>中文介绍预览</h3>${rendered.html}`);
    }
    if (rendered.html_en) {
      sections.push(`<hr /><h3>English Preview</h3>${rendered.html_en}`);
    }
    previewPane.innerHTML =
      sections.join("") || '<p class="muted">暂无正文内容。</p>';
    switchTab("preview");
    notice(
      [...rendered.issues, ...rendered.warnings].join("\n") || "预览已更新。",
    );
  }),
);

// Stage presets
root.querySelectorAll<HTMLButtonElement>("[data-stage-zh]").forEach((btn) => {
  btn.addEventListener("click", () => {
    field("status").value = btn.dataset.stageZh || "";
    field("status_en").value = btn.dataset.stageEn || "";
    mark();
  });
});

// Publish / Unpublish
async function publish(unpublish = false) {
  if (unpublish && !confirm("下线后访客将无法访问这个产品页。确定下线？"))
    return;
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
        `/products/${id}/${unpublish ? "unpublish" : "publish"}`,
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
      ? "发布产品"
      : "更新发布";
    const link = document.querySelector<HTMLAnchorElement>("#public-link")!;
    link.href = result.url;
    link.hidden = unpublish;
    field("slug").readOnly = true;
    setSaveStatus(dirty ? "未保存" : unpublish ? "已下线" : "已发布");
    notice(
      (unpublish ? "产品已下线。" : "产品已发布，可以打开线上页面查看。") +
        (dirty ? "后续修改尚未保存。" : ""),
    );
  });
}

document.querySelector("#publish")!.addEventListener("click", () => publish());
document
  .querySelector("#unpublish")!
  .addEventListener("click", () => publish(true));

// Asset helpers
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

function assetPathFor(assetId: string) {
  const li = document.querySelector<HTMLElement>(
    `#asset-list [data-asset-id="${assetId}"]`,
  );
  return li?.dataset.assetPath || assetId;
}

function renderGalleryList() {
  const ul = document.querySelector<HTMLUListElement>("#gallery-list")!;
  const empty = document.querySelector<HTMLElement>("#gallery-empty");
  const heading = document.querySelector<HTMLElement>(".gallery-block strong");
  ul.innerHTML = "";
  for (const assetId of gallery) {
    const li = document.createElement("li");
    li.className = "asset-item";
    li.dataset.galleryItem = assetId;
    li.innerHTML = `<img src="/api/admin/assets/${assetId}" alt="" loading="lazy" /><div class="asset-item__meta"><span class="asset-item__path"></span><div class="asset-item__actions"><button type="button" class="mini-btn" data-gallery-up="">上移</button><button type="button" class="mini-btn" data-gallery-down="">下移</button><button type="button" class="mini-btn danger" data-gallery-remove="">移出</button></div></div>`;
    li.querySelector(".asset-item__path")!.textContent = assetPathFor(assetId);
    li.querySelector<HTMLButtonElement>("[data-gallery-up]")!.dataset.galleryUp =
      assetId;
    li.querySelector<HTMLButtonElement>(
      "[data-gallery-down]",
    )!.dataset.galleryDown = assetId;
    li.querySelector<HTMLButtonElement>(
      "[data-gallery-remove]",
    )!.dataset.galleryRemove = assetId;
    ul.append(li);
  }
  if (empty) empty.hidden = gallery.length > 0;
  if (heading) heading.textContent = `场景画廊（${gallery.length}）`;
}

function appendAssetItem(asset: { id: string; path: string }) {
  assetMap[asset.path] = asset.id;
  const li = document.createElement("li");
  li.className = "asset-item";
  li.dataset.assetId = asset.id;
  li.dataset.assetPath = asset.path;
  li.innerHTML = `<img src="/api/admin/assets/${asset.id}" alt="" loading="lazy" /><div class="asset-item__meta"><span class="asset-item__path"></span><div class="asset-item__actions"><button type="button" class="mini-btn" data-insert-asset="">插入正文</button><button type="button" class="mini-btn" data-cover-asset="">设为封面</button><button type="button" class="mini-btn" data-add-gallery="">加入画廊</button></div></div>`;
  li.querySelector(".asset-item__path")!.textContent = asset.path;
  li.querySelector<HTMLButtonElement>(
    "[data-insert-asset]",
  )!.dataset.insertAsset = asset.path;
  li.querySelector<HTMLButtonElement>(
    "[data-cover-asset]",
  )!.dataset.coverAsset = asset.id;
  li.querySelector<HTMLButtonElement>(
    "[data-add-gallery]",
  )!.dataset.addGallery = asset.id;
  document.querySelector("#asset-list")!.append(li);
  const option = new Option(asset.path, asset.id);
  (field("cover") as unknown as HTMLSelectElement).add(option);
  syncAssetCounter();
}

// Quick upload cover
document.querySelector("#upload-cover")!.addEventListener("click", () =>
  action(async () => {
    const files = field("cover-file").files;
    if (!files?.length) throw new Error("请先选择封面图片");
    const upload = new FormData();
    upload.append("images", files[0], files[0].name);
    const result = await api(`/products/${id}/assets`, {
      method: "POST",
      body: upload,
    });
    for (const asset of result.assets) {
      appendAssetItem(asset);
      field("cover").value = asset.id;
    }
    field("cover-file").value = "";
    syncCoverPreview();
    mark();
    notice("封面已上传并选中，请保存草稿或发布。");
  }),
);

// General multi-image upload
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
    const result = await api(`/products/${id}/assets`, {
      method: "POST",
      body: upload,
    });
    for (const asset of result.assets) {
      appendAssetItem(asset);
    }
    field("asset-files").value = "";
    field("asset-path").value = "";
    mark();
    notice("图片已添加，可设为封面、加入画廊或插入正文。");
  }),
);

function insertIntoActiveBody(markdown: string) {
  const textarea = document.getElementById(
    activeBodyField,
  ) as HTMLTextAreaElement;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const prefix = start > 0 && textarea.value[start - 1] !== "\n" ? "\n" : "";
  textarea.setRangeText(`${prefix}${markdown}\n`, start, end, "end");
  textarea.focus();
  mark();
}

document.querySelector("#asset-list")!.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const insertBtn = target.closest<HTMLButtonElement>("[data-insert-asset]");
  if (insertBtn?.dataset.insertAsset) {
    insertIntoActiveBody(`![](${insertBtn.dataset.insertAsset})`);
    notice(`已插入图片路径：${insertBtn.dataset.insertAsset}`);
    return;
  }
  const coverBtn = target.closest<HTMLButtonElement>("[data-cover-asset]");
  if (coverBtn?.dataset.coverAsset) {
    field("cover").value = coverBtn.dataset.coverAsset;
    syncCoverPreview();
    mark();
    notice("已设为封面，请保存草稿或发布。");
    return;
  }
  const galleryBtn = target.closest<HTMLButtonElement>("[data-add-gallery]");
  if (galleryBtn?.dataset.addGallery) {
    const assetId = galleryBtn.dataset.addGallery;
    if (!gallery.includes(assetId)) {
      gallery.push(assetId);
      renderGalleryList();
      mark();
      notice("已加入场景画廊，请保存草稿或发布。");
    } else {
      notice("该图片已在画廊中。");
    }
  }
});

document.querySelector("#gallery-list")!.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const upBtn = target.closest<HTMLButtonElement>("[data-gallery-up]");
  if (upBtn?.dataset.galleryUp) {
    const idx = gallery.indexOf(upBtn.dataset.galleryUp);
    if (idx > 0) {
      [gallery[idx - 1], gallery[idx]] = [gallery[idx], gallery[idx - 1]];
      renderGalleryList();
      mark();
    }
    return;
  }
  const downBtn = target.closest<HTMLButtonElement>("[data-gallery-down]");
  if (downBtn?.dataset.galleryDown) {
    const idx = gallery.indexOf(downBtn.dataset.galleryDown);
    if (idx >= 0 && idx < gallery.length - 1) {
      [gallery[idx], gallery[idx + 1]] = [gallery[idx + 1], gallery[idx]];
      renderGalleryList();
      mark();
    }
    return;
  }
  const removeBtn = target.closest<HTMLButtonElement>("[data-gallery-remove]");
  if (removeBtn?.dataset.galleryRemove) {
    gallery = gallery.filter((x) => x !== removeBtn.dataset.galleryRemove);
    renderGalleryList();
    mark();
    notice("已从画廊移出，请保存草稿或发布。");
  }
});

document.querySelector("#delete-product")?.addEventListener("click", () =>
  action(async () => {
    if (!confirm("确定永久删除这个产品及其全部图片附件？删除后无法恢复。"))
      return;
    await api(`/products/${id}`, { method: "DELETE" });
    dirty = false;
    location.href = "/admin/products";
  }),
);
