export type MarkdownAction =
  | "h2"
  | "bold"
  | "italic"
  | "quote"
  | "ul"
  | "code"
  | "codeblock"
  | "link";

export function setSaveStatus(status: string) {
  const el = document.querySelector<HTMLElement>("#save-status");
  if (!el) return;
  el.textContent = status;
  el.dataset.status = status;
}

export function updateEditorStats(text: string) {
  const root = document.querySelector<HTMLElement>("#editor-metrics");
  if (!root) return;
  const trimmed = text.trim();
  const cjk = (trimmed.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || [])
    .length;
  const latin = (
    trimmed
      .replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, " ")
      .match(/[A-Za-z0-9_'-]+/g) || []
  ).length;
  const words = cjk + latin;
  const lines = text ? text.split(/\r?\n/).length : 1;
  const minutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 280));

  const set = (key: string, val: number) => {
    const node = root.querySelector<HTMLElement>(`[data-metric="${key}"]`);
    if (node) node.textContent = String(val);
  };
  set("words", words);
  set("lines", lines);
  set("minutes", minutes);
}

export function applyMarkdownAction(
  textarea: HTMLTextAreaElement,
  action: MarkdownAction,
) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end);
  const needsLeadingNewline =
    start > 0 && textarea.value[start - 1] !== "\n" ? "\n" : "";

  const wrap = (before: string, after: string, placeholder: string) => {
    const content = selected || placeholder;
    const snippet = `${before}${content}${after}`;
    textarea.setRangeText(snippet, start, end, "end");
    const selStart = start + before.length;
    textarea.setSelectionRange(selStart, selStart + content.length);
  };

  const prefixLines = (prefix: string, placeholder: string) => {
    const block = selected || placeholder;
    const prefixed = block
      .split(/\r?\n/)
      .map((line) => `${prefix}${line}`)
      .join("\n");
    const snippet = `${needsLeadingNewline}${prefixed}`;
    textarea.setRangeText(snippet, start, end, "end");
    if (!selected) {
      const selStart = start + needsLeadingNewline.length + prefix.length;
      textarea.setSelectionRange(selStart, selStart + placeholder.length);
    }
  };

  switch (action) {
    case "bold":
      wrap("**", "**", "粗体文字");
      break;
    case "italic":
      wrap("*", "*", "斜体文字");
      break;
    case "code":
      wrap("`", "`", "code");
      break;
    case "h2":
      prefixLines("## ", "小节标题");
      break;
    case "quote":
      prefixLines("> ", "引用内容");
      break;
    case "ul":
      prefixLines("- ", "列表项");
      break;
    case "codeblock": {
      const content = selected || "// code";
      const snippet = `${needsLeadingNewline}\`\`\`\n${content}\n\`\`\`\n`;
      textarea.setRangeText(snippet, start, end, "end");
      const selStart = start + needsLeadingNewline.length + 4;
      textarea.setSelectionRange(selStart, selStart + content.length);
      break;
    }
    case "link": {
      const label = selected || "链接文字";
      const snippet = `[${label}](https://)`;
      textarea.setRangeText(snippet, start, end, "end");
      const urlStart = start + label.length + 3;
      textarea.setSelectionRange(urlStart, urlStart + "https://".length);
      break;
    }
  }
  textarea.focus();
}

export function bindMarkdownToolbar(
  getTextarea: () => HTMLTextAreaElement,
  onMutate: () => void,
) {
  const toolbar = document.querySelector<HTMLElement>("#md-toolbar");
  if (!toolbar) return;
  toolbar.addEventListener("click", (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-md-action]",
    );
    const action = btn?.dataset.mdAction as MarkdownAction | undefined;
    if (!action) return;
    applyMarkdownAction(getTextarea(), action);
    onMutate();
  });
}

export function setToolbarEnabled(enabled: boolean) {
  const toolbar = document.querySelector<HTMLElement>("#md-toolbar");
  if (!toolbar) return;
  toolbar.classList.toggle("is-disabled", !enabled);
  toolbar.setAttribute("aria-disabled", String(!enabled));
}

export function bindSaveShortcut(triggerSave: () => void) {
  window.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      const saveBtn = document.querySelector<HTMLButtonElement>("#save");
      if (saveBtn && !saveBtn.disabled) {
        triggerSave();
      }
    }
  });
}

export function syncAssetCounter() {
  const count = document.querySelectorAll("#asset-list > li").length;
  const badge = document.querySelector<HTMLElement>("#asset-count");
  if (badge) badge.textContent = String(count);
  const empty = document.querySelector<HTMLElement>("#asset-empty");
  if (empty) empty.hidden = count > 0;
}
