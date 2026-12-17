import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  aboutPhotoId,
  getVisibleIcpEntries,
  isPublishedSocialLink,
  renderRichText,
  type SiteSettings,
  type resolveThemeTokens,
} from "../../lib/content/settings";
import "./site-preview.css";

type Tokens = ReturnType<typeof resolveThemeTokens>;
type Device = "desktop" | "mobile";
type Locale = "zh" | "en";
type VisitorMode = "site" | "light" | "dark";

type Page = "home" | "about";

interface Props {
  settings: SiteSettings;
  tokens: Tokens;
  dirty: boolean;
  page?: Page;
  onPageChange?: (page: Page) => void;
}

const CANVAS_WIDTH: Record<Device, number> = { desktop: 1280, mobile: 390 };

/**
 * A scaled, static replica of the public homepage (src/pages/[lang]/index.astro)
 * driven entirely by the unsaved settings, so theme / mode / surface / module /
 * copy changes can be judged before saving.
 */
export default function SitePreview({ settings, tokens, dirty, page = "home", onPageChange }: Props) {
  const [device, setDevice] = useState<Device>("desktop");
  const [locale, setLocale] = useState<Locale>("zh");
  const [visitorMode, setVisitorMode] = useState<VisitorMode>("site");
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.35);
  const [canvasHeight, setCanvasHeight] = useState(2400);
  const [host, setHost] = useState("indiegeeker.com");
  useEffect(() => setHost(window.location.host), []);

  const { theme, modules, profile, hero } = settings;
  const isZh = locale === "zh";
  const allowToggle = theme.allowVisitorThemeToggle;
  const effectiveMode = allowToggle && visitorMode !== "site" ? visitorMode : theme.mode;

  useEffect(() => {
    if (!allowToggle) setVisitorMode("site");
  }, [allowToggle]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !canvas) return;
    const measure = () => {
      const available = viewport.clientWidth - (device === "mobile" ? 40 : 0);
      setScale(Math.min(1, available / CANVAS_WIDTH[device]));
      setCanvasHeight(canvas.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(viewport);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [device]);

  const rootStyle = useMemo(
    () =>
      ({
        "--pv-paper": tokens.paper,
        "--pv-paper-card": tokens.paperCard,
        "--pv-paper-subtle": tokens.paperSubtle,
        "--pv-paper-ink": tokens.paperInk,
        "--pv-paper-muted": tokens.paperMuted,
        "--pv-paper-border": tokens.paperBorder,
        "--pv-dark": tokens.dark,
        "--pv-dark-card": tokens.darkCard,
        "--pv-dark-subtle": tokens.darkSubtle,
        "--pv-dark-ink": tokens.darkInk,
        "--pv-dark-muted": tokens.darkMuted,
        "--pv-dark-border": tokens.darkBorder,
        "--pv-accent": tokens.accent,
        "--pv-accent-light": tokens.accentLight,
        "--pv-accent-on": tokens.accentOn,
        width: CANVAS_WIDTH[device],
        transform: `scale(${scale})`,
      }) as CSSProperties,
    [tokens, device, scale],
  );

  const t = (zh: string, en: string) => (isZh ? zh : en);
  const brand = isZh ? profile.brandZh : profile.brandEn;
  const heroTitle = (isZh ? profile.heroTitleZh : profile.heroTitleEn).split("\n");
  const footerHeadline = (isZh ? profile.footerHeadlineZh : profile.footerHeadlineEn).split("\n");
  const icpEntries = getVisibleIcpEntries(profile, locale);
  const socials = settings.socials.filter(isPublishedSocialLink);
  const voices = settings.voices.filter((v) => v.enabled);

  const nav = [
    { on: modules.products, label: t("作品", "Work") },
    { on: modules.blog, label: t("文章", "Writing") },
    { on: modules.services, label: t("服务", "Services") },
    { on: modules.lab, label: t("实验室", "Lab") },
    { on: modules.about, label: t("关于", "About") },
  ].filter((n) => n.on);

  const words = isZh ? hero.typewriterWordsZh : hero.typewriterWordsEn;
  const [wordIndex, setWordIndex] = useState(0);
  useEffect(() => {
    setWordIndex(0);
    if (words.length < 2) return;
    const id = window.setInterval(() => setWordIndex((i) => (i + 1) % words.length), 1800);
    return () => window.clearInterval(id);
  }, [words.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const photoSrc = hero.showPhoto && hero.photoId ? `/api/admin/assets/${hero.photoId}` : null;
  const role = isZh ? hero.roleZh : hero.roleEn;
  const servicesLine = isZh ? hero.servicesLineZh : hero.servicesLineEn;

  const lastLine = heroTitle[heroTitle.length - 1] || "";
  const endsWithStop = /[.。]$/.test(lastLine);

  return (
    <div className="pv">
      <div className="pv-toolbar">
        <div className="pv-seg" role="group" aria-label="预览页面">
          <button type="button" className="pv-seg__btn" aria-pressed={page === "home"} onClick={() => onPageChange?.("home")}>
            首页
          </button>
          <button
            type="button"
            className="pv-seg__btn"
            aria-pressed={page === "about"}
            disabled={!modules.about}
            title={modules.about ? "预览关于页" : "关于页已在当前配置下隐藏"}
            onClick={() => onPageChange?.("about")}
          >
            关于
          </button>
        </div>
        <div className="pv-seg" role="group" aria-label="预览设备">
          <button type="button" className="pv-seg__btn" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>
            桌面
          </button>
          <button type="button" className="pv-seg__btn" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>
            手机
          </button>
        </div>
        <div className="pv-seg" role="group" aria-label="预览语言">
          <button type="button" className="pv-seg__btn" aria-pressed={isZh} onClick={() => setLocale("zh")}>
            中
          </button>
          <button type="button" className="pv-seg__btn" aria-pressed={!isZh} onClick={() => setLocale("en")}>
            EN
          </button>
        </div>
        <div className="pv-seg" role="group" aria-label="访客明暗">
          <button
            type="button"
            className="pv-seg__btn"
            aria-pressed={visitorMode === "site"}
            onClick={() => setVisitorMode("site")}
            title="按站点默认模式显示"
          >
            默认
          </button>
          <button
            type="button"
            className="pv-seg__btn"
            aria-pressed={visitorMode === "light"}
            disabled={!allowToggle}
            onClick={() => setVisitorMode("light")}
            title={allowToggle ? "模拟访客切换为浅色" : "未允许访客切换主题"}
          >
            浅
          </button>
          <button
            type="button"
            className="pv-seg__btn"
            aria-pressed={visitorMode === "dark"}
            disabled={!allowToggle}
            onClick={() => setVisitorMode("dark")}
            title={allowToggle ? "模拟访客切换为深色" : "未允许访客切换主题"}
          >
            深
          </button>
        </div>
      </div>

      <div className={`pv-frame pv-frame--${device}`}>
        <div className="pv-chrome" aria-hidden="true">
          <span />
          <span />
          <span />
          <em>
            {host}/{locale}/{page === "about" ? "about" : ""}
          </em>
          <b className={dirty ? "is-dirty" : ""}>{dirty ? "未保存的预览" : "与线上一致"}</b>
        </div>
        <div className="pv-viewport" ref={viewportRef}>
          <div
            className="pv-sizer"
            style={{
              height: canvasHeight * scale,
              width: CANVAS_WIDTH[device] * scale,
            }}
          >
            <div
              ref={canvasRef}
              className={`pv-canvas pv-mode-${effectiveMode} pv-surface-${theme.surface} pv-device-${device}`}
              style={rootStyle}
              lang={isZh ? "zh-CN" : "en"}
              aria-hidden="true"
            >
              {/* Header capsule */}
              <header className="pv-header">
                <div className="pv-header__bar">
                  <span className="pv-brand">
                    <span className="pv-slash">/</span>
                    {brand}
                    <span className="pv-dot">.</span>
                  </span>
                  <nav className="pv-nav">
                    {nav.map((n, i) => (
                      <span key={n.label}>
                        <i>{String(i + 1).padStart(2, "0")}</i>
                        {n.label}
                      </span>
                    ))}
                  </nav>
                  <span className="pv-header__tools">
                    {theme.enableSoundToggle && <span className="pv-icon">♪</span>}
                    {allowToggle && <span className="pv-icon">◐</span>}
                    {modules.contact && <span className="pv-btn pv-btn--accent">{t("联系合作", "Let’s talk")}</span>}
                    <span className="pv-burger">≡</span>
                  </span>
                </div>
              </header>

              {page === "about" ? (
                <AboutReplica settings={settings} isZh={isZh} brand={brand} />
              ) : (
              <>
              {/* Hero */}
              <section className="pv-band pv-light pv-textured pv-hero">
                <div className={`pv-hero__grid ${modules.heroVisual ? "has-visual" : ""}`}>
                  <div className="pv-hero__copy">
                    {photoSrc && (
                      <div className="pv-id">
                        <img src={photoSrc} alt="" />
                        <span>
                          <b>{brand}</b>
                          {role && <small className="pv-mono">{role}</small>}
                        </span>
                      </div>
                    )}
                    <div className="pv-hero__meta">
                      {profile.availabilityEnabled && (
                        <span className="pv-pill">
                          <span className="pv-beacon" />
                          {isZh ? profile.availabilityZh : profile.availabilityEn}
                        </span>
                      )}
                      <span className="pv-mono">
                        <span className="pv-slash">/</span>
                        {isZh ? profile.heroEyebrowZh : profile.heroEyebrowEn}
                      </span>
                    </div>
                    <h1 className="pv-display">
                      {heroTitle.map((line, i) => (
                        <span key={i} className="pv-line">
                          {i === heroTitle.length - 1 ? (
                            <>
                              {line.replace(/[.。]$/, "")}
                              <span className="pv-dot">{endsWithStop ? line.slice(-1) : "."}</span>
                            </>
                          ) : (
                            line
                          )}
                        </span>
                      ))}
                    </h1>
                    <p className="pv-typer">
                      {isZh ? hero.typewriterPrefixZh : hero.typewriterPrefixEn}{" "}
                      <b>{words[wordIndex % Math.max(words.length, 1)] || ""}</b>
                      <i className="pv-caret" />
                    </p>
                    <p className="pv-summary">{isZh ? profile.heroSummaryZh : profile.heroSummaryEn}</p>
                    <div className="pv-ctas">
                      {modules.products && <span className="pv-btn pv-btn--solid">{isZh ? hero.ctaWorkZh : hero.ctaWorkEn}</span>}
                      {modules.blog && <span className="pv-btn">{isZh ? hero.ctaBlogZh : hero.ctaBlogEn}</span>}
                      {modules.contact && (
                        <span className="pv-link">
                          <span className="pv-slash">/</span>
                          {isZh ? hero.ctaContactZh : hero.ctaContactEn}
                        </span>
                      )}
                    </div>
                    <div className="pv-baseline pv-mono">
                      <span>
                        {isZh ? profile.locationZh : profile.locationEn} · <b>{profile.timezone}</b>
                      </span>
                      {modules.services && servicesLine && <span>{servicesLine}</span>}
                    </div>
                  </div>
                  {modules.heroVisual && (
                    <div className="pv-hero__visual">
                      <div className="pv-stack">
                        {hero.showcaseCards
                          .slice(0, 3)
                          .reverse()
                          .map((card, i, arr) => (
                            <div key={card.id} className={`pv-stack__card ${i === arr.length - 1 ? "is-top" : ""}`} style={{ "--i": arr.length - 1 - i } as CSSProperties}>
                              <span className="pv-mono">{card.tag}</span>
                              <strong>{isZh ? card.titleZh : card.titleEn}</strong>
                              <small>{isZh ? card.subtitleZh : card.subtitleEn}</small>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {modules.marquee && (
                <div className="pv-band pv-dark pv-marquee">
                  {[0, 1].map((k) => (
                    <span key={k}>
                      {hero.marquee.map((tok, i) => (
                        <em key={i} className={tok.accent ? "is-accent" : ""}>
                          {tok.label}
                          <span className="pv-marquee__sep">/</span>
                        </em>
                      ))}
                    </span>
                  ))}
                </div>
              )}

              {modules.products && (
                <section className="pv-band pv-light pv-textured pv-section">
                  <SectionHead index="01" label={t("精选作品", "Selected work")} />
                  <div className="pv-cards">
                    {[0, 1].map((i) => (
                      <div key={i} className="pv-card">
                        <div className="pv-card__media" />
                        <strong>
                          <span className="pv-slash">/</span>
                          {t(i ? "开源工具" : "独立产品", i ? "Open-source tool" : "Indie product")}
                        </strong>
                        <small className="pv-mono">2026 · WEB</small>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {modules.blog && (
                <section className="pv-band pv-light pv-textured pv-section">
                  <SectionHead index="02" label={t("技术写作", "Writing")} />
                  <div className="pv-rows">
                    {[t("工程笔记", "Engineering note"), t("产品复盘", "Product retro"), t("工具链", "Toolchain")].map(
                      (title, i) => (
                        <div key={title} className="pv-row">
                          <span className="pv-mono">0{i + 1}</span>
                          <strong>{title}</strong>
                          <span className="pv-mono">→</span>
                        </div>
                      ),
                    )}
                  </div>
                </section>
              )}

              {modules.services && (
                <section className="pv-band pv-dark pv-section">
                  <SectionHead index="03" label={t("合作方式", "Services")} />
                  <div className="pv-services">
                    {[
                      t("全栈开发", "Full-stack builds"),
                      t("软件定制", "Custom software"),
                      t("技术顾问", "Advisory"),
                      t("远程岗位", "Remote roles"),
                    ].map((s, i) => (
                      <div key={s}>
                        <span className="pv-mono">({String(i + 1).padStart(2, "0")})</span>
                        <strong>{s}</strong>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {modules.process && (
                <section className="pv-band pv-light pv-section pv-process">
                  <SectionHead index="04" label={t("工作流程", "Process")} />
                  <div className="pv-dial">
                    {["01", "02", "03", "04", "05"].map((n) => (
                      <span key={n}>{n}</span>
                    ))}
                  </div>
                </section>
              )}

              {modules.voices && voices.length > 0 && (
                <section className="pv-band pv-light pv-textured pv-section">
                  <SectionHead index="05" label={t("合作评价", "Voices")} />
                  <blockquote className="pv-quote">
                    “{isZh ? voices[0].quoteZh : voices[0].quoteEn}”
                    <cite className="pv-mono">
                      {voices[0].author} · {voices[0].company}
                    </cite>
                  </blockquote>
                </section>
              )}

              {modules.lab && (
                <section className="pv-band pv-dark pv-section pv-lab">
                  <span className="pv-mono">
                    <span className="pv-slash">/</span>LAB
                  </span>
                  <strong className="pv-display-sm">{t("创意实验室", "Creative lab")}</strong>
                </section>
              )}

              {modules.faq && (
                <section className="pv-band pv-light pv-textured pv-section">
                  <SectionHead index="06" label={t("常见问题", "FAQ")} />
                  <div className="pv-rows">
                    {[t("如何开始合作？", "How do we start?"), t("报价方式？", "How is pricing done?")].map((q) => (
                      <div key={q} className="pv-row">
                        <strong>{q}</strong>
                        <span className="pv-mono">+</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {modules.socials && socials.length > 0 && (
                <section className="pv-band pv-light pv-section">
                  <SectionHead index="07" label={t("关注渠道", "Follow along")} />
                  <div className="pv-socials">
                    {socials.map((s) => (
                      <span key={s.id}>{isZh ? s.nameZh : s.nameEn}</span>
                    ))}
                  </div>
                </section>
              )}

              </>
              )}

              {modules.footer && (
                <footer className="pv-band pv-dark pv-keep-dark pv-footer">
                  <div className="pv-footer__top">
                    <strong className="pv-display-sm">
                      {footerHeadline.map((line, i) => (
                        <span key={i} className="pv-line">
                          {line}
                        </span>
                      ))}
                    </strong>
                    {modules.newsletter && (
                      <div className="pv-newsletter">
                        <span className="pv-mono">{t("订阅更新", "Newsletter")}</span>
                        <span className="pv-input">you@example.com</span>
                      </div>
                    )}
                  </div>
                  {icpEntries.length > 0 && (
                    <div className="pv-footer__meta">
                      <span className="pv-icp-list">
                        {icpEntries.map((entry) => (
                          <span key={entry.kind} className="pv-icp">
                            {entry.number}
                          </span>
                        ))}
                      </span>
                    </div>
                  )}
                  <div className="pv-wordmark">{profile.footerWordmark || "INDIEGEEKER"}</div>
                </footer>
              )}

              {!modules.footer && page === "home" && icpEntries.length > 0 && (
                <footer className="pv-band pv-light pv-icp-bar">
                  <span className="pv-icp-list">
                    {icpEntries.map((entry) => (
                      <span key={entry.kind} className="pv-icp">
                        {entry.number}
                      </span>
                    ))}
                  </span>
                </footer>
              )}
            </div>
          </div>
        </div>
      </div>
      <p className="pv-note">
        预览为首页结构示意（作品、文章等为占位内容），颜色、模式、纹理、模块与文案均实时反映当前未保存的设置。
      </p>
    </div>
  );
}

function SectionHead({ index, label }: { index: string; label: string }) {
  return (
    <div className="pv-sechead">
      <span className="pv-mono">({index})</span>
      <strong className="pv-display-sm">
        {label}
        <span className="pv-dot">.</span>
      </strong>
    </div>
  );
}

function AboutReplica({ settings, isZh, brand }: { settings: SiteSettings; isZh: boolean; brand: string }) {
  const { about, profile, hero, modules } = settings;
  const t = (zh: string, en: string) => (isZh ? zh : en);
  const photoId = aboutPhotoId(settings);
  const photoSrc = photoId ? `/api/admin/assets/${photoId}` : "/assets/author.jpg";
  const paragraphs = renderRichText(t(about.backgroundZh, about.backgroundEn), {
    brand,
    brandZh: profile.brandZh,
    brandEn: profile.brandEn,
  });
  const role = t(hero.roleZh, hero.roleEn);
  const title = t(about.titleZh, about.titleEn).replace(/[.。]$/, "");
  return (
    <>
      <section className="pv-band pv-light pv-textured pv-about">
        <div className="pv-about__head">
          <span className="pv-mono">
            <span className="pv-slash">/</span>
            {t(about.eyebrowZh, about.eyebrowEn)}
          </span>
          <h1 className="pv-display">
            {title}
            <span className="pv-dot">.</span>
          </h1>
          {t(about.introZh, about.introEn) && <p className="pv-summary">{t(about.introZh, about.introEn)}</p>}
        </div>
        <div className="pv-about__grid">
          <div className="pv-about__side">
            <div className="pv-about__card">
              <img src={photoSrc} alt="" />
              <div className="pv-about__who">
                <span>
                  <b>{brand}</b>
                  {role && <small>{role}</small>}
                  <i className="pv-mono">{t(profile.locationZh, profile.locationEn)}</i>
                </span>
                {profile.availabilityEnabled && <em className="pv-mono">{t("开放合作", "OPEN")}</em>}
              </div>
            </div>
            {about.showStats && (
              <div className="pv-about__stats">
                <div>
                  <strong>00</strong>
                  <span className="pv-mono">{t(about.statWorkZh, about.statWorkEn)}</span>
                </div>
                <div>
                  <strong>00</strong>
                  <span className="pv-mono">{t(about.statPostsZh, about.statPostsEn)}</span>
                </div>
              </div>
            )}
          </div>
          <div className="pv-about__main">
            <div className="pv-about__bio">
              <span className="pv-mono pv-acc">/ {t(about.backgroundLabelZh, about.backgroundLabelEn)}</span>
              {paragraphs.map((html, i) => (
                <p key={i} dangerouslySetInnerHTML={{ __html: html }} />
              ))}
              <div className="pv-ctas">
                {modules.contact && <span className="pv-btn pv-btn--solid">{t(about.ctaContactZh, about.ctaContactEn)}</span>}
                {about.showEmailButton && profile.email && <span className="pv-btn">{profile.email}</span>}
                {profile.resumeUrl && <span className="pv-btn">{t(about.resumeLabelZh, about.resumeLabelEn)}</span>}
              </div>
            </div>
            {about.nowItems.length > 0 && (
              <div className="pv-about__now">
                <span className="pv-mono">
                  <span className="pv-slash">/</span>
                  {t(about.nowLabelZh, about.nowLabelEn)}
                </span>
                <ul>
                  {about.nowItems.map((item, i) => (
                    <li key={item.id}>
                      <span className="pv-mono pv-acc">{String(i + 1).padStart(2, "0")}</span>
                      {isZh ? item.zh : item.en}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {about.principles.length > 0 && (
        <section className="pv-band pv-dark pv-section">
          <div className="pv-sechead">
            <span className="pv-mono pv-acc">/ {t(about.principlesLabelZh, about.principlesLabelEn)}</span>
            <strong className="pv-display-sm">
              {t(about.principlesTitleZh, about.principlesTitleEn)}
              <span className="pv-dot">.</span>
            </strong>
          </div>
          <div className="pv-about__cards">
            {about.principles.map((p, i) => (
              <div key={p.id}>
                <span className="pv-mono pv-acc">({String(i + 1).padStart(2, "0")})</span>
                <strong>{isZh ? p.titleZh : p.titleEn}</strong>
                <p>{isZh ? p.descZh : p.descEn}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {about.stackGroups.length > 0 && (
        <section className="pv-band pv-light pv-textured pv-section">
          <div className="pv-sechead">
            <span className="pv-mono">
              <span className="pv-slash">/</span>
              {t(about.stackLabelZh, about.stackLabelEn)}
            </span>
            <strong className="pv-display-sm">
              {t(about.stackTitleZh, about.stackTitleEn)}
              <span className="pv-dot">.</span>
            </strong>
          </div>
          <div className="pv-about__cards">
            {about.stackGroups.map((g) => (
              <div key={g.id}>
                <span className="pv-mono pv-acc">/ {isZh ? g.labelZh : g.labelEn}</span>
                <div className="pv-chips">
                  {g.items.map((item, i) => (
                    <span key={i}>{item}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
