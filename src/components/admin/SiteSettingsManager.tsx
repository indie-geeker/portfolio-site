import { useCallback, useEffect, useMemo, useState } from "react";
import {
  COMPLIANCE_HIDDEN_MODULES,
  DEFAULT_SITE_SETTINGS,
  HEX_COLOR_RE,
  MODULE_META,
  SCROLL_FEEL_IDS,
  SCROLL_FEEL_PRESETS,
  SOCIAL_PLATFORM_KEYS,
  THEME_PRESETS,
  applyPersonalCompliance,
  isPublishedSocialLink,
  resolveThemeTokens,
  type ModuleVisibility,
  type ScrollFeelId,
  type SiteSettings,
  type SocialLinkItem,
  type SocialPlatformKey,
  type ThemePresetId,
  type VoiceItem,
} from "../../lib/content/settings";
import { ApiError, api } from "../../scripts/admin-client";
import SitePreview from "./SitePreview";
import HeroSettingsPanel from "./HeroSettingsPanel";
import AboutSettingsPanel from "./AboutSettingsPanel";

interface Props {
  initialSettings: SiteSettings;
  /** updated_at of the stored settings ("none" if never saved); sent as If-Match. */
  initialVersion: string;
  /** Stored fields that failed validation and were shown with their defaults. */
  repairs?: string[];
  /** True when PERSONAL_BEIAN_MODE=true is set in server environment. */
  complianceForcedByEnv?: boolean;
}

type TabKey = "theme" | "hero" | "about" | "modules" | "socials" | "profile" | "voices";

const PLATFORM_LABELS: Record<SocialPlatformKey, string> = {
  github: "GitHub",
  x: "X / Twitter",
  rednote: "小红书 / RedNote",
  wechat: "微信 / 公众号",
  douyin: "抖音 / Douyin",
  linkedin: "LinkedIn",
  bilibili: "Bilibili",
  jike: "即刻 / Jike",
  youtube: "YouTube",
  email: "Email",
  globe: "自定义网址",
};

const QUICK_SWATCHES = [
  "#FF4D1A",
  "#00E5B0",
  "#3B82F6",
  "#F59E0B",
  "#FB3B5C",
  "#10B981",
  "#0EA5E9",
  "#84CC16",
];

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function SiteSettingsManager({
  initialSettings,
  initialVersion,
  repairs = [],
  complianceForcedByEnv = false,
}: Props) {
  const [version, setVersion] = useState(initialVersion);
  const [conflict, setConflict] = useState(false);
  const [showRepairs, setShowRepairs] = useState(repairs.length > 0);
  const [settings, setSettings] = useState<SiteSettings>(() =>
    structuredClone(initialSettings),
  );
  // With repaired fields the page starts "dirty", so one save writes the fixed values back.
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    repairs.length ? "" : JSON.stringify(initialSettings),
  );
  const [tab, setTab] = useState<TabKey>("theme");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; error?: boolean } | null>(
    null,
  );
  const [hexDraft, setHexDraft] = useState(initialSettings.theme.customAccent);
  const [showPreview, setShowPreview] = useState(true);
  const [previewPage, setPreviewPage] = useState<"home" | "about">("home");
  // Follow the tab being edited: the About tab previews /about, the hero tab the homepage.
  useEffect(() => {
    if (tab === "about") setPreviewPage("about");
    else if (tab === "hero") setPreviewPage("home");
  }, [tab]);

  const isDirty = useMemo(
    () => JSON.stringify(settings) !== savedSnapshot,
    [settings, savedSnapshot],
  );

  const tokens = useMemo(
    () => resolveThemeTokens(settings.theme),
    [settings.theme],
  );

  const effectiveCompliance =
    complianceForcedByEnv || settings.profile.personalComplianceMode;
  const complianceHiddenSet = useMemo(
    () => new Set<keyof ModuleVisibility>(COMPLIANCE_HIDDEN_MODULES),
    [],
  );
  const previewSettings = useMemo(
    () =>
      effectiveCompliance
        ? applyPersonalCompliance(settings, complianceForcedByEnv)
        : settings,
    [settings, effectiveCompliance, complianceForcedByEnv],
  );

  const updateTheme = (patch: Partial<SiteSettings["theme"]>) => {
    setSettings((prev) => ({ ...prev, theme: { ...prev.theme, ...patch } }));
    setStatusMsg(null);
  };

  const updateModule = (key: keyof ModuleVisibility, val: boolean) => {
    setSettings((prev) => ({
      ...prev,
      modules: { ...prev.modules, [key]: val },
    }));
    setStatusMsg(null);
  };

  const updateHero = (patch: Partial<SiteSettings["hero"]>) => {
    setSettings((prev) => ({ ...prev, hero: { ...prev.hero, ...patch } }));
    setStatusMsg(null);
  };

  const updateAbout = (patch: Partial<SiteSettings["about"]>) => {
    setSettings((prev) => ({ ...prev, about: { ...prev.about, ...patch } }));
    setStatusMsg(null);
  };

  const updateProfile = (patch: Partial<SiteSettings["profile"]>) => {
    setSettings((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
    setStatusMsg(null);
  };

  const updateSocial = (index: number, patch: Partial<SocialLinkItem>) => {
    setSettings((prev) => {
      const next = [...prev.socials];
      next[index] = { ...next[index], ...patch };
      return { ...prev, socials: next };
    });
    setStatusMsg(null);
  };

  const moveSocial = (index: number, delta: -1 | 1) => {
    setSettings((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.socials.length) return prev;
      const next = [...prev.socials];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, socials: next };
    });
    setStatusMsg(null);
  };

  const addSocial = () => {
    setSettings((prev) => ({
      ...prev,
      socials: [
        ...prev.socials,
        {
          id: makeId("social"),
          platform: "globe",
          nameZh: "新平台",
          nameEn: "New channel",
          handle: "",
          descriptionZh: "",
          descriptionEn: "",
          url: "",
          placeholder: true,
          enabled: true,
        },
      ],
    }));
    setStatusMsg(null);
  };

  const removeSocial = (index: number) => {
    setSettings((prev) => ({
      ...prev,
      socials: prev.socials.filter((_, i) => i !== index),
    }));
    setStatusMsg(null);
  };

  const addVoice = () => {
    setSettings((prev) => ({
      ...prev,
      voices: [
        ...prev.voices,
        {
          id: makeId("voice"),
          company: "Company",
          author: "Name",
          roleZh: "职位",
          roleEn: "Role",
          quoteZh: "在这里填写中文评价内容。",
          quoteEn: "Write the English testimonial quote here.",
          enabled: true,
        },
      ],
    }));
    setStatusMsg(null);
  };

  const updateVoice = (index: number, patch: Partial<VoiceItem>) => {
    setSettings((prev) => {
      const next = [...prev.voices];
      next[index] = { ...next[index], ...patch };
      return { ...prev, voices: next };
    });
    setStatusMsg(null);
  };

  const removeVoice = (index: number) => {
    setSettings((prev) => ({
      ...prev,
      voices: prev.voices.filter((_, i) => i !== index),
    }));
    setStatusMsg(null);
  };

  const handleSave = async (overwrite = false) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await api("/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
        // Optimistic lock: rejected with 409 if someone saved since we loaded.
        headers: { "if-match": overwrite ? "*" : version },
      });
      const persisted = res.settings as SiteSettings;
      setVersion(res.updatedAt);
      setConflict(false);
      setSettings(persisted);
      setHexDraft(persisted.theme.customAccent);
      setSavedSnapshot(JSON.stringify(persisted));
      // The admin shell shares the site's tokens: re-theme it immediately.
      const next = resolveThemeTokens(persisted.theme);
      const root = document.documentElement;
      const vars: Record<string, string> = {
        "--tk-paper": next.paper,
        "--tk-paper-card": next.paperCard,
        "--tk-paper-subtle": next.paperSubtle,
        "--tk-paper-ink": next.paperInk,
        "--tk-paper-muted": next.paperMuted,
        "--tk-paper-border": next.paperBorder,
        "--tk-dark": next.dark,
        "--tk-dark-card": next.darkCard,
        "--tk-dark-subtle": next.darkSubtle,
        "--tk-dark-ink": next.darkInk,
        "--tk-dark-muted": next.darkMuted,
        "--tk-dark-border": next.darkBorder,
        "--tk-accent": next.accent,
        "--tk-accent-rgb": next.accentRgb,
        "--tk-accent-light": next.accentLight,
        "--tk-accent-light-rgb": next.accentLightRgb,
        "--tk-accent-on": next.accentOn,
      };
      for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
      root.dataset.surface = persisted.theme.surface;
      setStatusMsg({ text: "设置已保存，前台页面立即生效。" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setConflict(true);
      else setStatusMsg({ text: (error as Error).message, error: true });
    } finally {
      setSaving(false);
    }
  };

  /** Drop local edits and load what is stored now (after a conflict). */
  const loadLatest = async () => {
    try {
      const res = await api("/settings");
      const latest = res.settings as SiteSettings;
      setSettings(latest);
      setHexDraft(latest.theme.customAccent);
      setSavedSnapshot(JSON.stringify(latest));
      setVersion(res.version ?? "none");
      setConflict(false);
      setStatusMsg({ text: "已载入最新设置。" });
    } catch (error) {
      setStatusMsg({ text: (error as Error).message, error: true });
    }
  };

  const handleDiscard = () => {
    const saved = JSON.parse(savedSnapshot) as SiteSettings;
    setSettings(saved);
    setHexDraft(saved.theme.customAccent);
    setStatusMsg(null);
  };

  // Warn before leaving with unsaved changes; ⌘/Ctrl+S saves.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const saveRef = useCallback(() => {
    if (isDirty && !saving) void handleSave();
  }, [isDirty, saving, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveRef]);

  const handleResetDefaults = () => {
    if (!confirm("确定重置为默认主题、模块与社媒配置吗？点击保存后生效。")) {
      return;
    }
    const fresh = structuredClone(DEFAULT_SITE_SETTINGS);
    setSettings(fresh);
    setHexDraft(fresh.theme.customAccent);
    setStatusMsg({ text: "已载入默认配置，点击「保存设置」即可生效。" });
  };

  const selectPreset = (id: ThemePresetId) => {
    const p = THEME_PRESETS.find((item) => item.id === id) ?? THEME_PRESETS[0];
    setHexDraft(p.accent);
    updateTheme({ preset: id, useCustomAccent: false, customAccent: p.accent });
  };

  const enabledModuleCount = Object.values(settings.modules).filter(Boolean).length;
  const enabledSocialCount = settings.socials.filter(isPublishedSocialLink).length;

  return (
    <div className="sm-root">
      <div className="topline">
        <div>
          <p className="page-kicker">
            <span className="page-kicker__dot" aria-hidden="true" />
            SITE CONFIGURATION
          </p>
          <h1>站点外观与模块设置</h1>
          <p className="muted">
            配置主题预设、强调色、首页与导航模块显隐、社交媒体链接、品牌文案与客户评价。
          </p>
        </div>
        <div className="actions">
          <button
            type="button"
            className="btn-pill sm-preview-toggle"
            aria-pressed={showPreview}
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? "隐藏预览" : "显示预览"}
          </button>
          <button
            type="button"
            className="quiet btn-pill"
            onClick={handleResetDefaults}
            disabled={saving}
          >
            恢复默认
          </button>
          <button
            type="button"
            className="primary btn-pill"
            onClick={() => void handleSave()}
            disabled={saving || !isDirty}
          >
            {saving ? "保存中…" : isDirty ? "保存设置 *" : "已保存"}
          </button>
        </div>
      </div>

      {conflict && (
        <div className="sm-alert" role="alert">
          <span>
            <strong>设置已在其他页面或设备上被修改</strong>
            你打开此页后，别处保存过一次设置。为避免互相覆盖，这次没有保存。你可以载入最新设置（放弃这里的修改），或确认用这里的修改覆盖。
          </span>
          <span className="actions">
            <button type="button" className="btn-pill mini-btn" onClick={() => void loadLatest()} disabled={saving}>
              载入最新设置
            </button>
            <button type="button" className="danger btn-pill mini-btn" onClick={() => void handleSave(true)} disabled={saving}>
              用我的修改覆盖
            </button>
          </span>
        </div>
      )}

      {showRepairs && (
        <div className="sm-alert" role="status">
          <span>
            <strong>部分已保存的设置无效，已暂时使用默认值</strong>
            涉及：<code>{repairs.join("、")}</code>。检查对应内容后点击保存即可修复。
          </span>
          <span className="actions">
            <button type="button" className="quiet btn-pill mini-btn" onClick={() => setShowRepairs(false)}>
              知道了
            </button>
          </span>
        </div>
      )}

      {statusMsg && (
        <div
          className={`sm-toast ${statusMsg.error ? "is-error" : "is-ok"}`}
          role="status"
          aria-live="polite"
        >
          {statusMsg.text}
        </div>
      )}

      <div className="sm-tabs" role="tablist" aria-label="设置分类">
        {(
          [
            ["theme", "主题与强调色"],
            ["hero", "首屏内容"],
            ["about", "关于页"],
            ["modules", `模块显隐 (${enabledModuleCount}/${MODULE_META.length})`],
            ["socials", `社交媒体 (${enabledSocialCount})`],
            ["profile", "品牌与联系方式"],
            ["voices", `客户评价 (${settings.voices.length})`],
          ] as [TabKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`sm-tab ${tab === key ? "is-active" : ""}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={`sm-layout ${showPreview ? "has-preview" : ""}`}>
      <div className="sm-editor">
      {tab === "theme" && (
        <div className="sm-stack">
          <section className="panel">
            <h2>预设主题方案</h2>
            <p className="muted" style={{ marginTop: -8, marginBottom: 16 }}>
              选择一套经过对比度校准的编辑风配色方案，之后也可单独覆盖强调色。
            </p>
            <div className="sm-preset-grid">
              {THEME_PRESETS.map((preset) => {
                const active = settings.theme.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`sm-preset ${active ? "is-active" : ""}`}
                    onClick={() => selectPreset(preset.id)}
                  >
                    <div className="sm-swatches" aria-hidden="true">
                      <span style={{ backgroundColor: preset.paper }} />
                      <span style={{ backgroundColor: preset.dark }} />
                      <span style={{ backgroundColor: preset.accent }} />
                    </div>
                    <div className="sm-preset-body">
                      <strong>{preset.labelZh}</strong>
                      <small>{preset.descriptionZh}</small>
                    </div>
                    {active && <span className="badge badge--live">当前</span>}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <h2>自定义强调色与版面模式</h2>
            <div className="sm-form-grid">
              <div className="sm-field-box">
                <label className="sm-check">
                  <input
                    type="checkbox"
                    checked={settings.theme.useCustomAccent}
                    onChange={(e) =>
                      updateTheme({ useCustomAccent: e.target.checked })
                    }
                  />
                  <span>
                    <strong>覆盖预设强调色</strong>
                    <small>开启后系统会自动计算浅色底与深色底的可读对比度版本。</small>
                  </span>
                </label>
                <div className="sm-color-row">
                  <input
                    type="color"
                    aria-label="选择自定义强调色"
                    value={
                      HEX_COLOR_RE.test(settings.theme.customAccent)
                        ? settings.theme.customAccent
                        : "#FF4D1A"
                    }
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setHexDraft(val);
                      updateTheme({ useCustomAccent: true, customAccent: val });
                    }}
                  />
                  <input
                    type="text"
                    value={hexDraft}
                    maxLength={7}
                    placeholder="#FF4D1A"
                    aria-label="十六进制色值"
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setHexDraft(val);
                      if (HEX_COLOR_RE.test(val)) {
                        updateTheme({ useCustomAccent: true, customAccent: val });
                      }
                    }}
                  />
                </div>
                <div className="sm-quick-swatches">
                  {QUICK_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className="sm-dot-btn"
                      title={hex}
                      aria-label={`使用色值 ${hex}`}
                      style={{ backgroundColor: hex }}
                      onClick={() => {
                        setHexDraft(hex);
                        updateTheme({ useCustomAccent: true, customAccent: hex });
                      }}
                    />
                  ))}
                </div>
              </div>

              <div className="sm-field-box">
                <label className="sm-label">
                  默认主题模式
                  <select
                    value={settings.theme.mode}
                    onChange={(e) =>
                      updateTheme({
                        mode: e.target.value as SiteSettings["theme"]["mode"],
                      })
                    }
                  >
                    <option value="editorial">明暗章节交替（编辑风 · 推荐）</option>
                    <option value="light">全站浅色暖纸</option>
                    <option value="dark">全站深色墨黑</option>
                  </select>
                </label>

                <label className="sm-label">
                  浅色画布纹理
                  <select
                    value={settings.theme.surface}
                    onChange={(e) =>
                      updateTheme({
                        surface: e.target.value as SiteSettings["theme"]["surface"],
                      })
                    }
                  >
                    <option value="dotted">建筑点阵纸感（Dotted · 推荐）</option>
                    <option value="grain">细腻颗粒纸感（Grain）</option>
                    <option value="clean">纯净扁平（Clean）</option>
                  </select>
                </label>

                <label className="sm-label">
                  滚动阻尼手感（Lenis 物理参数）
                  <select
                    value={settings.theme.scrollFeel || "balanced"}
                    onChange={(e) =>
                      updateTheme({
                        scrollFeel: e.target.value as ScrollFeelId,
                      })
                    }
                  >
                    {SCROLL_FEEL_IDS.map((fid) => (
                      <option key={fid} value={fid}>
                        {SCROLL_FEEL_PRESETS[fid].labelZh}
                      </option>
                    ))}
                  </select>
                  <small style={{ fontWeight: 400, marginTop: 2 }}>
                    {SCROLL_FEEL_PRESETS[settings.theme.scrollFeel || "balanced"].descZh}
                  </small>
                </label>

                <label className="sm-check">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.theme.enableIntroCurtain)}
                    onChange={(e) =>
                      updateTheme({ enableIntroCurtain: e.target.checked })
                    }
                  />
                  <span>
                    <strong>首次访问开场加载动画（滚动数字计数）</strong>
                    <small>每次浏览器会话仅播放一次，进度跟随真实加载（最短约 1.3s，最长 4.5s）；减少动效模式下自动跳过。</small>
                  </span>
                </label>

                <label className="sm-check">
                  <input
                    type="checkbox"
                    checked={settings.theme.allowVisitorThemeToggle}
                    onChange={(e) =>
                      updateTheme({ allowVisitorThemeToggle: e.target.checked })
                    }
                  />
                  <span>
                    <strong>允许访客切换主题</strong>
                    <small>在顶栏与页脚显示明暗切换按钮。</small>
                  </span>
                </label>

                <label className="sm-check">
                  <input
                    type="checkbox"
                    checked={settings.theme.enableSoundToggle}
                    onChange={(e) =>
                      updateTheme({ enableSoundToggle: e.target.checked })
                    }
                  />
                  <span>
                    <strong>显示交互音效开关</strong>
                    <small>默认静音，访客主动点击后启用极轻触感音效。</small>
                  </span>
                </label>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === "modules" && (
        <div className="sm-stack">
          <section className="panel">
            <h2>个人备案合规模式（ICP）</h2>
            <div className="sm-module-grid">
              <label
                className={`sm-module-card ${effectiveCompliance ? "is-on" : "is-off"}`}
              >
                <div className="sm-module-text">
                  <strong>
                    开启个人备案合规模式
                    {complianceForcedByEnv && (
                      <span className="badge badge--warn" style={{ marginLeft: 8 }}>
                        环境变量已强制开启
                      </span>
                    )}
                  </strong>
                  <small>
                    仅对外展示「首页 + 博客 + 纯展示作品」，自动隐藏服务、合作流程、FAQ、客户评价、实验室、关于页、合作咨询与邮件订阅；被隐藏页面直接返回 404，自动去除硬编码接单与“工作室”文案，根路径默认进中文页且中英文均显示备案号。关闭后无损恢复原有配置。
                  </small>
                </div>
                <input
                  type="checkbox"
                  className="sm-switch"
                  checked={effectiveCompliance}
                  disabled={complianceForcedByEnv}
                  onChange={(e) =>
                    updateProfile({ personalComplianceMode: e.target.checked })
                  }
                />
              </label>
            </div>
            {effectiveCompliance && (
              <p className="muted" style={{ marginTop: 10, marginBottom: 0, fontSize: 12.5 }}>
                提示：建议同时配合 <code>deploy/nginx-beian-compliance.example.conf</code> 在 Nginx 层对公网屏蔽 <code>/admin</code>、<code>/contact</code>、<code>/about</code>、<code>/lab</code> 与咨询/订阅接口，并在下方填写备案号开启显示。
              </p>
            )}
          </section>

          {(
            [
              ["content", "核心内容与栏目入口"],
              ["home", "页面视觉与全局结构"],
              ["conversion", "商业服务与获客渠道"],
            ] as const
          ).map(([group, title]) => (
            <section key={group} className="panel">
              <h2>{title}</h2>
              <div className="sm-module-grid">
                {MODULE_META.filter((m) => m.group === group).map((mod) => {
                  const lockedOff =
                    effectiveCompliance && complianceHiddenSet.has(mod.key);
                  const enabled = lockedOff ? false : settings.modules[mod.key];
                  return (
                    <label
                      key={mod.key}
                      className={`sm-module-card ${enabled ? "is-on" : "is-off"}`}
                    >
                      <div className="sm-module-text">
                        <strong>
                          {mod.labelZh}
                          {lockedOff && (
                            <span className="badge" style={{ marginLeft: 8 }}>
                              合规模式已隐藏
                            </span>
                          )}
                        </strong>
                        <small>{mod.descZh}</small>
                      </div>
                      <input
                        type="checkbox"
                        className="sm-switch"
                        checked={enabled}
                        disabled={lockedOff}
                        onChange={(e) => updateModule(mod.key, e.target.checked)}
                      />
                    </label>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="panel">
            <h2>域名备案显示（ICP）</h2>
            <div className="sm-module-grid">
              <label
                className={`sm-module-card ${settings.profile.icpEnabled ? "is-on" : "is-off"}`}
              >
                <div className="sm-module-text">
                  <strong>显示域名备案号</strong>
                  <small>
                    统一控制主体备案号与服务备案号在首页页脚的显示；关闭深色页脚时仍保留极简底部备案栏。
                  </small>
                </div>
                <input
                  type="checkbox"
                  className="sm-switch"
                  checked={settings.profile.icpEnabled}
                  onChange={(e) => updateProfile({ icpEnabled: e.target.checked })}
                />
              </label>
              <label
                className={`sm-module-card ${!effectiveCompliance && settings.profile.icpZhOnly ? "is-on" : "is-off"}`}
              >
                <div className="sm-module-text">
                  <strong>
                    仅在中文页面显示
                    {effectiveCompliance && (
                      <span className="badge" style={{ marginLeft: 8 }}>
                        合规模式已全语言展示
                      </span>
                    )}
                  </strong>
                  <small>
                    开启后仅中文版（/zh/）显示备案号，英文版（/en/）自动隐藏；个人合规模式下强制双语均显示。
                  </small>
                </div>
                <input
                  type="checkbox"
                  className="sm-switch"
                  checked={effectiveCompliance ? false : settings.profile.icpZhOnly}
                  disabled={effectiveCompliance}
                  onChange={(e) => updateProfile({ icpZhOnly: e.target.checked })}
                />
              </label>
            </div>
            <div className="sm-two-cols" style={{ marginTop: 12 }}>
              <label className="sm-label">
                主体备案号
                <input
                  type="text"
                  maxLength={80}
                  value={settings.profile.icpSubjectNumber}
                  placeholder="例如：京ICP备2026000001号"
                  onChange={(e) => updateProfile({ icpSubjectNumber: e.target.value })}
                />
              </label>
              <label className="sm-label">
                服务备案号
                <input
                  type="text"
                  maxLength={80}
                  value={settings.profile.icpServiceNumber}
                  placeholder="例如：京ICP备2026000001号-1"
                  onChange={(e) => updateProfile({ icpServiceNumber: e.target.value })}
                />
              </label>
            </div>
            <label className="sm-label" style={{ marginTop: 12 }}>
              备案查询链接
              <input
                type="url"
                maxLength={500}
                value={settings.profile.icpUrl}
                placeholder="https://beian.miit.gov.cn/"
                onChange={(e) => updateProfile({ icpUrl: e.target.value })}
              />
            </label>
          </section>
        </div>
      )}

      {tab === "socials" && (
        <section className="panel">
          <div className="panel-header">
            <h2>社交媒体与关注渠道</h2>
            <button type="button" className="btn-pill" onClick={addSocial}>
              + 新增渠道
            </button>
          </div>
          <p className="muted" style={{ marginTop: -6, marginBottom: 16 }}>
            填写实际链接、启用渠道并取消草稿标记后，访客即可看到该渠道。
          </p>
          <div className="sm-list">
            {settings.socials.map((item, idx) => (
              <div key={item.id} className="sm-item-card">
                <div className="sm-item-head">
                  <div className="sm-item-title">
                    <span className="badge">{String(idx + 1).padStart(2, "0")}</span>
                    <strong>{item.nameZh || "未命名"}</strong>
                    {item.placeholder && (
                      <span className="badge badge--warn">草稿</span>
                    )}
                    {!item.enabled && <span className="badge">已隐藏</span>}
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="mini-btn quiet"
                      disabled={idx === 0}
                      onClick={() => moveSocial(idx, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="mini-btn quiet"
                      disabled={idx === settings.socials.length - 1}
                      onClick={() => moveSocial(idx, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="mini-btn danger"
                      onClick={() => removeSocial(idx)}
                    >
                      删除
                    </button>
                  </div>
                </div>
                <div className="sm-three-cols">
                  <label className="sm-label">
                    平台图标
                    <select
                      value={item.platform}
                      onChange={(e) =>
                        updateSocial(idx, {
                          platform: e.target.value as SocialPlatformKey,
                        })
                      }
                    >
                      {SOCIAL_PLATFORM_KEYS.map((key) => (
                        <option key={key} value={key}>
                          {PLATFORM_LABELS[key]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sm-label">
                    中文名称
                    <input
                      type="text"
                      value={item.nameZh}
                      onChange={(e) => updateSocial(idx, { nameZh: e.target.value })}
                    />
                  </label>
                  <label className="sm-label">
                    English Name
                    <input
                      type="text"
                      value={item.nameEn}
                      onChange={(e) => updateSocial(idx, { nameEn: e.target.value })}
                    />
                  </label>
                </div>
                <div className="sm-two-cols">
                  <label className="sm-label">
                    链接 URL（留空或 # 表示暂未开放）
                    <input
                      type="url"
                      value={item.url}
                      placeholder="https://..."
                      onChange={(e) =>
                        updateSocial(idx, {
                          url: e.target.value,
                          placeholder:
                            e.target.value.trim().startsWith("http")
                              ? false
                              : item.placeholder,
                        })
                      }
                    />
                  </label>
                  <label className="sm-label">
                    账号 / Handle
                    <input
                      type="text"
                      value={item.handle}
                      placeholder="@indiegeeker"
                      onChange={(e) => updateSocial(idx, { handle: e.target.value })}
                    />
                  </label>
                </div>
                <div className="sm-two-cols">
                  <label className="sm-label">
                    中文简介
                    <input
                      type="text"
                      value={item.descriptionZh}
                      onChange={(e) =>
                        updateSocial(idx, { descriptionZh: e.target.value })
                      }
                    />
                  </label>
                  <label className="sm-label">
                    English Description
                    <input
                      type="text"
                      value={item.descriptionEn}
                      onChange={(e) =>
                        updateSocial(idx, { descriptionEn: e.target.value })
                      }
                    />
                  </label>
                </div>
                <div className="sm-inline-checks">
                  <label>
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(e) =>
                        updateSocial(idx, { enabled: e.target.checked })
                      }
                    />
                    在前台显示
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={item.placeholder}
                      onChange={(e) =>
                        updateSocial(idx, { placeholder: e.target.checked })
                      }
                    />
                    保存为草稿
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "hero" && (
        <HeroSettingsPanel
          hero={settings.hero}
          brandZh={settings.profile.brandZh}
          brandEn={settings.profile.brandEn}
          summaryZh={settings.profile.heroSummaryZh}
          profile={settings.profile}
          onProfile={updateProfile}
          onChange={updateHero}
        />
      )}

      {tab === "about" && (
        <AboutSettingsPanel
          about={settings.about}
          heroPhotoId={settings.hero.photoId}
          brandZh={settings.profile.brandZh}
          brandEn={settings.profile.brandEn}
          hasResume={Boolean(settings.profile.resumeUrl)}
          onChange={updateAbout}
        />
      )}

      {tab === "profile" && (
        <div className="sm-stack">
          <section className="panel">
            <h2>品牌标识</h2>
            <p className="muted" style={{ marginTop: -8, marginBottom: 14 }}>
              首屏标题、眉标、简介与头像已移到「首屏内容」标签。
            </p>
            <div className="sm-two-cols">
              <label className="sm-label">
                品牌中文名
                <input
                  type="text"
                  value={settings.profile.brandZh}
                  onChange={(e) => updateProfile({ brandZh: e.target.value })}
                />
              </label>
              <label className="sm-label">
                Brand Name (EN)
                <input
                  type="text"
                  value={settings.profile.brandEn}
                  onChange={(e) => updateProfile({ brandEn: e.target.value })}
                />
              </label>
            </div>
          </section>

          <section className="panel">
            <h2>档期状态、联系方式与页脚</h2>
            <label className="sm-check" style={{ marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={settings.profile.availabilityEnabled}
                onChange={(e) =>
                  updateProfile({ availabilityEnabled: e.target.checked })
                }
              />
              <span>
                <strong>显示「开放合作」实时状态绿点</strong>
                <small>在首屏、联系页与页脚展示当前可接洽状态。</small>
              </span>
            </label>
            <div className="sm-two-cols">
              <label className="sm-label">
                档期文案（中文）
                <input
                  type="text"
                  value={settings.profile.availabilityZh}
                  onChange={(e) =>
                    updateProfile({ availabilityZh: e.target.value })
                  }
                />
              </label>
              <label className="sm-label">
                Availability (EN)
                <input
                  type="text"
                  value={settings.profile.availabilityEn}
                  onChange={(e) =>
                    updateProfile({ availabilityEn: e.target.value })
                  }
                />
              </label>
              <label className="sm-label">
                联系邮箱
                <input
                  type="email"
                  value={settings.profile.email}
                  onChange={(e) => updateProfile({ email: e.target.value })}
                />
              </label>
              <label className="sm-label">
                微信号（可选，支持一键复制）
                <input
                  type="text"
                  value={settings.profile.wechatId}
                  placeholder="留空则不展示"
                  onChange={(e) => updateProfile({ wechatId: e.target.value })}
                />
              </label>
              <label className="sm-label">
                预约会议链接（可选）
                <input
                  type="url"
                  value={settings.profile.bookingUrl}
                  placeholder="填写你的预约链接"
                  onChange={(e) => updateProfile({ bookingUrl: e.target.value })}
                />
              </label>
              <label className="sm-label">
                简历 PDF 链接（可选，用于远程岗位）
                <input
                  type="url"
                  value={settings.profile.resumeUrl}
                  placeholder="https://... 或 /resume.pdf"
                  onChange={(e) => updateProfile({ resumeUrl: e.target.value })}
                />
              </label>
              <label className="sm-label">
                所在城市（中文）
                <input
                  type="text"
                  value={settings.profile.locationZh}
                  onChange={(e) => updateProfile({ locationZh: e.target.value })}
                />
              </label>
              <label className="sm-label">
                Location (EN)
                <input
                  type="text"
                  value={settings.profile.locationEn}
                  onChange={(e) => updateProfile({ locationEn: e.target.value })}
                />
              </label>
              <label className="sm-label">
                回复时效 SLA（中文）
                <input
                  type="text"
                  value={settings.profile.responseSlaZh}
                  onChange={(e) =>
                    updateProfile({ responseSlaZh: e.target.value })
                  }
                />
              </label>
              <label className="sm-label">
                Response SLA (EN)
                <input
                  type="text"
                  value={settings.profile.responseSlaEn}
                  onChange={(e) =>
                    updateProfile({ responseSlaEn: e.target.value })
                  }
                />
              </label>
              <label className="sm-label">
                页脚主宣言（中文）
                <textarea
                  rows={2}
                  value={settings.profile.footerHeadlineZh}
                  onChange={(e) =>
                    updateProfile({ footerHeadlineZh: e.target.value })
                  }
                />
              </label>
              <label className="sm-label">
                Footer Headline (EN)
                <textarea
                  rows={2}
                  value={settings.profile.footerHeadlineEn}
                  onChange={(e) =>
                    updateProfile({ footerHeadlineEn: e.target.value })
                  }
                />
              </label>
              <label className="sm-label">
                页脚巨幅英文标语字标
                <input
                  type="text"
                  value={settings.profile.footerWordmark}
                  onChange={(e) =>
                    updateProfile({ footerWordmark: e.target.value.toUpperCase() })
                  }
                />
              </label>
              <label className="sm-label">
                实时时钟时区（IANA）
                <input
                  type="text"
                  value={settings.profile.timezone}
                  placeholder="Asia/Shanghai"
                  onChange={(e) => updateProfile({ timezone: e.target.value })}
                />
              </label>
            </div>
          </section>

          <section className="panel">
            <h2>域名备案信息（ICP）</h2>
            <div className="hs-checks">
              <label className="sm-check">
                <input
                  type="checkbox"
                  checked={settings.profile.icpEnabled}
                  onChange={(e) =>
                    updateProfile({ icpEnabled: e.target.checked })
                  }
                />
                <span>
                  <strong>在首页页脚显示域名备案号</strong>
                  <small>
                    统一控制主体备案号与服务备案号显示；即使关闭「全站深色页脚」，首页底部仍会保留极简备案栏。
                  </small>
                </span>
              </label>
              <label className="sm-check">
                <input
                  type="checkbox"
                  checked={settings.profile.icpZhOnly}
                  onChange={(e) =>
                    updateProfile({ icpZhOnly: e.target.checked })
                  }
                />
                <span>
                  <strong>仅在中文页面显示</strong>
                  <small>开启后仅在中文页面（/zh/）展示，英文页面（/en/）不显示。</small>
                </span>
              </label>
            </div>
            <div className="sm-two-cols">
              <label className="sm-label">
                主体备案号
                <input
                  type="text"
                  maxLength={80}
                  value={settings.profile.icpSubjectNumber}
                  placeholder="例如：京ICP备2026000001号"
                  onChange={(e) => updateProfile({ icpSubjectNumber: e.target.value })}
                />
              </label>
              <label className="sm-label">
                服务备案号
                <input
                  type="text"
                  maxLength={80}
                  value={settings.profile.icpServiceNumber}
                  placeholder="例如：京ICP备2026000001号-1"
                  onChange={(e) => updateProfile({ icpServiceNumber: e.target.value })}
                />
              </label>
            </div>
            <label className="sm-label" style={{ marginTop: 12 }}>
              备案查询链接（默认指向工信部）
              <input
                type="url"
                maxLength={500}
                value={settings.profile.icpUrl}
                placeholder="https://beian.miit.gov.cn/"
                onChange={(e) => updateProfile({ icpUrl: e.target.value })}
              />
            </label>
          </section>
        </div>
      )}

      {tab === "voices" && (
        <section className="panel">
          <div className="panel-header">
            <h2>客户评价与合作背书</h2>
            <button type="button" className="btn-pill" onClick={addVoice}>
              + 新增评价
            </button>
          </div>
          <p className="muted" style={{ marginTop: -6, marginBottom: 16 }}>
            记得在「模块显隐」中开启「客户评价 / 合作背书」才会于首页显示。
          </p>
          {settings.voices.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state__title">暂无评价条目</p>
              <p className="muted">点击右上角新增真实客户或同事评价，避免虚构背书。</p>
            </div>
          ) : (
            <div className="sm-list">
              {settings.voices.map((v, idx) => (
                <div key={v.id} className="sm-item-card">
                  <div className="sm-item-head">
                    <strong>
                      {v.company} · {v.author}
                    </strong>
                    <button
                      type="button"
                      className="mini-btn danger"
                      onClick={() => removeVoice(idx)}
                    >
                      删除
                    </button>
                  </div>
                  <div className="sm-two-cols">
                    <label className="sm-label">
                      公司 / 团队名
                      <input
                        type="text"
                        value={v.company}
                        onChange={(e) =>
                          updateVoice(idx, { company: e.target.value })
                        }
                      />
                    </label>
                    <label className="sm-label">
                      评价人姓名
                      <input
                        type="text"
                        value={v.author}
                        onChange={(e) =>
                          updateVoice(idx, { author: e.target.value })
                        }
                      />
                    </label>
                    <label className="sm-label">
                      职位（中文）
                      <input
                        type="text"
                        value={v.roleZh}
                        onChange={(e) =>
                          updateVoice(idx, { roleZh: e.target.value })
                        }
                      />
                    </label>
                    <label className="sm-label">
                      Role (EN)
                      <input
                        type="text"
                        value={v.roleEn}
                        onChange={(e) =>
                          updateVoice(idx, { roleEn: e.target.value })
                        }
                      />
                    </label>
                    <label className="sm-label">
                      评价内容（中文）
                      <textarea
                        rows={3}
                        value={v.quoteZh}
                        onChange={(e) =>
                          updateVoice(idx, { quoteZh: e.target.value })
                        }
                      />
                    </label>
                    <label className="sm-label">
                      Quote (EN)
                      <textarea
                        rows={3}
                        value={v.quoteEn}
                        onChange={(e) =>
                          updateVoice(idx, { quoteEn: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <div className="sm-inline-checks">
                    <label>
                      <input
                        type="checkbox"
                        checked={v.enabled}
                        onChange={(e) =>
                          updateVoice(idx, { enabled: e.target.checked })
                        }
                      />
                      启用该评价
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      </div>
      {showPreview && (
        <aside className="sm-preview-col" aria-label="站点实时预览">
          <div className="sm-preview-sticky">
            <div className="sm-preview-head">
              <p className="panel-eyebrow">Live preview</p>
              <a href="/" target="_blank" rel="noopener noreferrer" className="sm-preview-open">
                打开线上 ↗
              </a>
            </div>
            <SitePreview
              settings={previewSettings}
              tokens={tokens}
              dirty={isDirty}
              page={effectiveCompliance ? "home" : previewPage}
              onPageChange={setPreviewPage}
            />
          </div>
        </aside>
      )}
      </div>

      {isDirty && (
        <div className="sm-dock" role="region" aria-label="未保存的更改">
          <span className="sm-dock__dot" aria-hidden="true" />
          <span className="sm-dock__text">有未保存的更改</span>
          <button type="button" className="sm-dock__btn" onClick={handleDiscard} disabled={saving}>
            放弃
          </button>
          <button
            type="button"
            className="sm-dock__btn sm-dock__btn--save"
            onClick={() => void handleSave()}
            disabled={saving}
            aria-label="立即保存（⌘S）"
          >
            {saving ? "保存中…" : "保存"} <kbd>⌘S</kbd>
          </button>
        </div>
      )}
    </div>
  );
}
