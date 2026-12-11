import { useEffect, useRef, useState } from "react";
import { api } from "../../scripts/admin-client";

/** Shared form pieces for the 首屏内容 / 关于页 settings tabs. */

export const move = <T,>(list: T[], index: number, delta: -1 | 1): T[] => {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
};

export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

/** Textarea editing a list of short phrases, one per line, without fighting the caret. */
export function LinesField({
  label,
  value,
  onChange,
  max,
  hint = "每行一个",
  rows,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  max: number;
  hint?: string;
  rows?: number;
}) {
  const [draft, setDraft] = useState(value.join("\n"));
  const clean = (text: string) =>
    text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, max);
  useEffect(() => {
    // Sync when the value changes from outside (discard, reset to defaults).
    if (clean(draft).join("\n") !== value.join("\n")) setDraft(value.join("\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const count = clean(draft).length;
  return (
    <label className="sm-label">
      <span className="hs-label-row">
        {label}
        <small className={count === 0 ? "hs-warn" : ""}>
          {count}/{max} 个 · {hint}
        </small>
      </span>
      <textarea
        rows={rows ?? (max > 5 ? 6 : 5)}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(clean(e.target.value));
        }}
      />
    </label>
  );
}

/** Side-by-side Chinese / English inputs (or textareas when `rows` is set). */
export function Pair({
  zh,
  en,
  labelZh,
  labelEn,
  max,
  onZh,
  onEn,
  placeholderZh,
  placeholderEn,
  rows,
}: {
  zh: string;
  en: string;
  labelZh: string;
  labelEn: string;
  max: number;
  onZh: (v: string) => void;
  onEn: (v: string) => void;
  placeholderZh?: string;
  placeholderEn?: string;
  rows?: number;
}) {
  const field = (value: string, onChange: (v: string) => void, placeholder?: string) =>
    rows ? (
      <textarea rows={rows} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    ) : (
      <input type="text" value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    );
  return (
    <div className="sm-two-cols">
      <label className="sm-label">
        {labelZh}
        {field(zh, onZh, placeholderZh)}
      </label>
      <label className="sm-label">
        {labelEn}
        {field(en, onEn, placeholderEn)}
      </label>
    </div>
  );
}

/** Round photo drop zone + upload/replace/remove buttons, backed by /api/admin/site-assets. */
export function PhotoField({
  photoId,
  fallbackSrc,
  fallbackLabel,
  hint,
  onChange,
}: {
  photoId: string | null;
  /** Shown (dimmed) when no photo of its own is set. */
  fallbackSrc?: string | null;
  fallbackLabel?: string;
  hint: string;
  onChange: (photoId: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      setMsg({ text: "照片仅支持 JPG、PNG、WebP 或 GIF。", error: true });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMsg({ text: "图片不能超过 10 MB。", error: true });
      return;
    }
    setUploading(true);
    setMsg(null);
    try {
      const data = new FormData();
      data.append("photo", file, file.name);
      const res = await api("/site-assets", { method: "POST", body: data });
      onChange(res.asset.id);
      setMsg({ text: "已上传，并自动压缩为 WebP、去除定位等照片信息。保存设置后才会在网站上显示。" });
    } catch (e) {
      setMsg({ text: (e as Error).message, error: true });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const shownSrc = photoId ? `/api/admin/assets/${photoId}` : fallbackSrc;

  return (
    <div className="hs-identity">
      <div
        className={`hs-drop ${dragging ? "is-dragging" : ""} ${photoId ? "has-photo" : ""} ${!photoId && shownSrc ? "is-fallback" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(e.dataTransfer.files[0]);
        }}
      >
        {shownSrc ? (
          <img src={shownSrc} alt={photoId ? "当前照片" : fallbackLabel || "默认照片"} />
        ) : (
          <span className="hs-drop__empty" aria-hidden="true">
            /
          </span>
        )}
        {!photoId && shownSrc && fallbackLabel && <span className="hs-drop__tag">{fallbackLabel}</span>}
      </div>
      <div className="hs-identity__body">
        <p className="muted hs-hint">{hint}</p>
        <div className="actions">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            hidden
            onChange={(e) => void upload(e.target.files?.[0])}
          />
          <button type="button" className="btn-pill" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? "上传中…" : photoId ? "更换照片" : "上传照片"}
          </button>
          {photoId && (
            <button type="button" className="quiet btn-pill" onClick={() => onChange(null)}>
              移除
            </button>
          )}
        </div>
        {msg && (
          <p className={`hs-upload-msg ${msg.error ? "is-error" : ""}`} role="status">
            {msg.text}
          </p>
        )}
      </div>
    </div>
  );
}
