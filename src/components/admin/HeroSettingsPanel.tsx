import {
  DEFAULT_MARQUEE,
  DEFAULT_SHOWCASE_CARDS,
  withBrand,
  type HeroShowcaseCard,
  type MarqueeToken,
  type SiteHeroConfig,
  type SiteProfileConfig,
} from "../../lib/content/settings";
import { LinesField, Pair, PhotoField, move } from "./settings-fields";

interface Props {
  hero: SiteHeroConfig;
  brandZh: string;
  brandEn: string;
  summaryZh: string;
  profile: SiteProfileConfig;
  onProfile: (patch: Partial<SiteProfileConfig>) => void;
  onChange: (patch: Partial<SiteHeroConfig>) => void;
}

export default function HeroSettingsPanel({ hero, brandZh, brandEn, summaryZh, profile, onProfile, onChange }: Props) {
  const updateCard = (index: number, patch: Partial<HeroShowcaseCard>) => {
    const next = [...hero.showcaseCards];
    next[index] = { ...next[index], ...patch };
    onChange({ showcaseCards: next });
  };
  const updateToken = (index: number, patch: Partial<MarqueeToken>) => {
    const next = [...hero.marquee];
    next[index] = { ...next[index], ...patch };
    onChange({ marquee: next });
  };

  const titleZh = withBrand(hero.seoTitleZh, brandZh) || brandZh;
  const titleEn = withBrand(hero.seoTitleEn, brandEn) || brandEn;

  return (
    <div className="sm-stack">
      {/* 00 · Headline */}
      <section className="panel">
        <p className="panel-eyebrow">(00) Headline</p>
        <h2>标题与简介</h2>
        <p className="muted hs-hint">
          标题可换行，最后一行末尾自动加强调色句点。「开放合作」状态徽标在「品牌与联系方式」中设置（联系页与页脚共用）。
        </p>
        <Pair
          labelZh="眉标（中文）"
          labelEn="Eyebrow (EN)"
          zh={profile.heroEyebrowZh}
          en={profile.heroEyebrowEn}
          max={120}
          onZh={(v) => onProfile({ heroEyebrowZh: v })}
          onEn={(v) => onProfile({ heroEyebrowEn: v })}
        />
        <div className="sm-two-cols">
          <label className="sm-label">
            主标题（中文，支持换行）
            <textarea rows={2} maxLength={160} value={profile.heroTitleZh} onChange={(e) => onProfile({ heroTitleZh: e.target.value })} />
          </label>
          <label className="sm-label">
            Headline (EN, line breaks allowed)
            <textarea rows={2} maxLength={160} value={profile.heroTitleEn} onChange={(e) => onProfile({ heroTitleEn: e.target.value })} />
          </label>
          <label className="sm-label">
            简介（中文）
            <textarea rows={3} maxLength={400} value={profile.heroSummaryZh} onChange={(e) => onProfile({ heroSummaryZh: e.target.value })} />
          </label>
          <label className="sm-label">
            Summary (EN)
            <textarea rows={3} maxLength={400} value={profile.heroSummaryEn} onChange={(e) => onProfile({ heroSummaryEn: e.target.value })} />
          </label>
        </div>
      </section>

      {/* 01 · Portrait & identity */}
      <section className="panel">
        <p className="panel-eyebrow">(01) Identity</p>
        <h2>头像与身份</h2>
        <PhotoField
          photoId={hero.photoId}
          hint="显示在首屏标题上方：圆形头像 + 品牌名 + 身份。建议使用 1:1、至少 400×400 像素的照片，可直接拖入左侧方框。"
          onChange={(photoId) => onChange(photoId ? { photoId, showPhoto: true } : { photoId: null })}
        />
        <label className="sm-check hs-show-photo">
          <input
            type="checkbox"
            checked={hero.showPhoto}
            disabled={!hero.photoId}
            onChange={(e) => onChange({ showPhoto: e.target.checked })}
          />
          <span>
            <strong>在首屏显示头像</strong>
            <small>关闭后保留照片，但首屏不显示身份条。</small>
          </span>
        </label>
        <Pair
          labelZh="身份 / 职位（中文）"
          labelEn="Role (EN)"
          zh={hero.roleZh}
          en={hero.roleEn}
          max={100}
          onZh={(v) => onChange({ roleZh: v })}
          onEn={(v) => onChange({ roleEn: v })}
        />
        <p className="muted hs-hint hs-hint--foot">身份也会作为结构化数据中的 jobTitle 提供给搜索引擎。</p>
      </section>

      {/* 02 · Typewriter */}
      <section className="panel">
        <p className="panel-eyebrow">(02) Typewriter</p>
        <h2>打字机标语</h2>
        <p className="muted hs-hint">
          标题下方一行：固定前缀 + 轮流打出的词组，例如「{hero.typewriterPrefixZh} <b>{hero.typewriterWordsZh[0] || "…"}</b>」。
        </p>
        <Pair
          labelZh="前缀（中文）"
          labelEn="Prefix (EN)"
          zh={hero.typewriterPrefixZh}
          en={hero.typewriterPrefixEn}
          max={40}
          onZh={(v) => onChange({ typewriterPrefixZh: v })}
          onEn={(v) => onChange({ typewriterPrefixEn: v })}
        />
        <div className="sm-two-cols">
          <LinesField
            label="轮播词组（中文）"
            value={hero.typewriterWordsZh}
            max={8}
            onChange={(v) => onChange({ typewriterWordsZh: v })}
          />
          <LinesField
            label="Phrases (EN)"
            value={hero.typewriterWordsEn}
            max={8}
            onChange={(v) => onChange({ typewriterWordsEn: v })}
          />
        </div>
      </section>

      {/* 03 · Buttons & services line */}
      <section className="panel">
        <p className="panel-eyebrow">(03) Calls to action</p>
        <h2>按钮与能力摘要</h2>
        <p className="muted hs-hint">按钮是否出现由「模块显隐」中的作品、文章、合作咨询开关决定。</p>
        <Pair
          labelZh="作品按钮（中文）"
          labelEn="Work button (EN)"
          zh={hero.ctaWorkZh}
          en={hero.ctaWorkEn}
          max={40}
          onZh={(v) => onChange({ ctaWorkZh: v })}
          onEn={(v) => onChange({ ctaWorkEn: v })}
        />
        <Pair
          labelZh="文章按钮（中文）"
          labelEn="Writing button (EN)"
          zh={hero.ctaBlogZh}
          en={hero.ctaBlogEn}
          max={40}
          onZh={(v) => onChange({ ctaBlogZh: v })}
          onEn={(v) => onChange({ ctaBlogEn: v })}
        />
        <Pair
          labelZh="合作链接（中文）"
          labelEn="Contact link (EN)"
          zh={hero.ctaContactZh}
          en={hero.ctaContactEn}
          max={60}
          onZh={(v) => onChange({ ctaContactZh: v })}
          onEn={(v) => onChange({ ctaContactEn: v })}
        />
        <Pair
          labelZh="底部能力摘要（中文）"
          labelEn="Services line (EN)"
          zh={hero.servicesLineZh}
          en={hero.servicesLineEn}
          max={120}
          onZh={(v) => onChange({ servicesLineZh: v })}
          onEn={(v) => onChange({ servicesLineEn: v })}
        />
      </section>

      {/* 04 · Showcase cards */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="panel-eyebrow">(04) Showcase</p>
            <h2>右侧卡片堆叠</h2>
          </div>
          <div className="actions">
            <button
              type="button"
              className="quiet btn-pill mini-btn"
              onClick={() => onChange({ showcaseCards: structuredClone(DEFAULT_SHOWCASE_CARDS) })}
            >
              恢复默认
            </button>
            <button
              type="button"
              className="btn-pill mini-btn"
              disabled={hero.showcaseCards.length >= 4}
              onClick={() =>
                onChange({
                  showcaseCards: [
                    ...hero.showcaseCards,
                    {
                      id: `card-${Math.random().toString(36).slice(2, 8)}`,
                      titleZh: "新卡片",
                      titleEn: "New card",
                      subtitleZh: "",
                      subtitleEn: "",
                      tag: `0${hero.showcaseCards.length + 1} / NEW`,
                    },
                  ],
                })
              }
            >
              + 添加卡片
            </button>
          </div>
        </div>
        <p className="muted hs-hint">
          只有在没有任何产品勾选「首页精选」时才显示这些卡片；有精选产品时，卡片自动换成产品封面。最多 4 张。
        </p>
        <div className="sm-list">
          {hero.showcaseCards.map((card, idx) => (
            <div key={card.id} className="sm-item-card">
              <div className="sm-item-head">
                <div className="sm-item-title">
                  <span className="badge">{String(idx + 1).padStart(2, "0")}</span>
                  <strong>{card.titleZh || "未命名"}</strong>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="mini-btn quiet"
                    aria-label="上移"
                    disabled={idx === 0}
                    onClick={() => onChange({ showcaseCards: move(hero.showcaseCards, idx, -1) })}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="mini-btn quiet"
                    aria-label="下移"
                    disabled={idx === hero.showcaseCards.length - 1}
                    onClick={() => onChange({ showcaseCards: move(hero.showcaseCards, idx, 1) })}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="mini-btn danger"
                    disabled={hero.showcaseCards.length <= 1}
                    title={hero.showcaseCards.length <= 1 ? "至少保留一张" : undefined}
                    onClick={() =>
                      onChange({ showcaseCards: hero.showcaseCards.filter((_, i) => i !== idx) })
                    }
                  >
                    删除
                  </button>
                </div>
              </div>
              <div className="sm-three-cols">
                <label className="sm-label">
                  标题（中文）
                  <input type="text" maxLength={60} value={card.titleZh} onChange={(e) => updateCard(idx, { titleZh: e.target.value })} />
                </label>
                <label className="sm-label">
                  Title (EN)
                  <input type="text" maxLength={60} value={card.titleEn} onChange={(e) => updateCard(idx, { titleEn: e.target.value })} />
                </label>
                <label className="sm-label">
                  角标
                  <input type="text" maxLength={24} value={card.tag} placeholder="01 / SYSTEM" onChange={(e) => updateCard(idx, { tag: e.target.value })} />
                </label>
              </div>
              <Pair
                labelZh="副标题（中文）"
                labelEn="Subtitle (EN)"
                zh={card.subtitleZh}
                en={card.subtitleEn}
                max={140}
                onZh={(v) => updateCard(idx, { subtitleZh: v })}
                onEn={(v) => updateCard(idx, { subtitleEn: v })}
              />
            </div>
          ))}
        </div>
      </section>

      {/* 05 · Marquee */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="panel-eyebrow">(05) Marquee</p>
            <h2>关键词跑马灯</h2>
          </div>
          <div className="actions">
            <button
              type="button"
              className="quiet btn-pill mini-btn"
              onClick={() => onChange({ marquee: structuredClone(DEFAULT_MARQUEE) })}
            >
              恢复默认
            </button>
            <button
              type="button"
              className="btn-pill mini-btn"
              disabled={hero.marquee.length >= 20}
              onClick={() => onChange({ marquee: [...hero.marquee, { label: "NEW KEYWORD", accent: false }] })}
            >
              + 添加关键词
            </button>
          </div>
        </div>
        <p className="muted hs-hint">首屏下方滚动的能力关键词（中英文页面共用）。勾选「强调」的词会显示为主题强调色。</p>
        <ol className="hs-tokens">
          {hero.marquee.map((tok, idx) => (
            <li key={idx} className="hs-token">
              <span className="hs-token__index">{String(idx + 1).padStart(2, "0")}</span>
              <input
                type="text"
                aria-label={`关键词 ${idx + 1}`}
                maxLength={40}
                value={tok.label}
                onChange={(e) => updateToken(idx, { label: e.target.value })}
              />
              <label className="hs-token__accent">
                <input
                  type="checkbox"
                  checked={tok.accent}
                  onChange={(e) => updateToken(idx, { accent: e.target.checked })}
                />
                强调
              </label>
              <span className="hs-token__tools">
                <button type="button" className="mini-btn quiet" aria-label="上移" disabled={idx === 0} onClick={() => onChange({ marquee: move(hero.marquee, idx, -1) })}>
                  ↑
                </button>
                <button type="button" className="mini-btn quiet" aria-label="下移" disabled={idx === hero.marquee.length - 1} onClick={() => onChange({ marquee: move(hero.marquee, idx, 1) })}>
                  ↓
                </button>
                <button
                  type="button"
                  className="mini-btn quiet"
                  aria-label="删除"
                  disabled={hero.marquee.length <= 1}
                  onClick={() => onChange({ marquee: hero.marquee.filter((_, i) => i !== idx) })}
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* 06 · SEO */}
      <section className="panel">
        <p className="panel-eyebrow">(06) Search</p>
        <h2>搜索引擎信息</h2>
        <p className="muted hs-hint">
          首页的浏览器标题与关键词。写 <code>{"{brand}"}</code> 会自动替换为对应语言的品牌名；页面描述使用「品牌与联系方式」中的首屏简介。
        </p>
        <Pair
          labelZh="页面标题（中文）"
          labelEn="Page title (EN)"
          zh={hero.seoTitleZh}
          en={hero.seoTitleEn}
          max={140}
          onZh={(v) => onChange({ seoTitleZh: v })}
          onEn={(v) => onChange({ seoTitleEn: v })}
        />
        <div className="sm-two-cols">
          <label className="sm-label">
            关键词（中文，逗号分隔）
            <textarea rows={2} maxLength={300} value={hero.seoKeywordsZh} onChange={(e) => onChange({ seoKeywordsZh: e.target.value })} />
          </label>
          <label className="sm-label">
            Keywords (EN, comma separated)
            <textarea rows={2} maxLength={300} value={hero.seoKeywordsEn} onChange={(e) => onChange({ seoKeywordsEn: e.target.value })} />
          </label>
        </div>
        <div className="hs-serp" aria-label="搜索结果预览">
          <span className="hs-serp__url">indiegeeker.com › zh</span>
          <strong className="hs-serp__title">{titleZh}</strong>
          <span className="hs-serp__desc">{summaryZh}</span>
          <span className="hs-serp__alt">EN · {titleEn}</span>
        </div>
      </section>
    </div>
  );
}
