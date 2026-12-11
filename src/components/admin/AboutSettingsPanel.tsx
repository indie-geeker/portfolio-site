import {
  DEFAULT_ABOUT_NOW,
  DEFAULT_ABOUT_PRINCIPLES,
  DEFAULT_ABOUT_STACK,
  renderRichText,
  withBrand,
  type AboutNowItem,
  type AboutPrinciple,
  type AboutStackGroup,
  type SiteAboutConfig,
} from "../../lib/content/settings";
import { LinesField, Pair, PhotoField, move, newId } from "./settings-fields";

interface Props {
  about: SiteAboutConfig;
  heroPhotoId: string | null;
  brandZh: string;
  brandEn: string;
  hasResume: boolean;
  onChange: (patch: Partial<SiteAboutConfig>) => void;
}

function ListTools({
  index,
  length,
  min = 0,
  onMove,
  onRemove,
}: {
  index: number;
  length: number;
  min?: number;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="actions">
      <button type="button" className="mini-btn quiet" aria-label="上移" disabled={index === 0} onClick={() => onMove(-1)}>
        ↑
      </button>
      <button type="button" className="mini-btn quiet" aria-label="下移" disabled={index === length - 1} onClick={() => onMove(1)}>
        ↓
      </button>
      <button type="button" className="mini-btn danger" disabled={length <= min} onClick={onRemove}>
        删除
      </button>
    </div>
  );
}

export default function AboutSettingsPanel({ about, heroPhotoId, brandZh, brandEn, hasResume, onChange }: Props) {
  const updateNow = (i: number, patch: Partial<AboutNowItem>) => {
    const next = [...about.nowItems];
    next[i] = { ...next[i], ...patch };
    onChange({ nowItems: next });
  };
  const updatePrinciple = (i: number, patch: Partial<AboutPrinciple>) => {
    const next = [...about.principles];
    next[i] = { ...next[i], ...patch };
    onChange({ principles: next });
  };
  const updateGroup = (i: number, patch: Partial<AboutStackGroup>) => {
    const next = [...about.stackGroups];
    next[i] = { ...next[i], ...patch };
    onChange({ stackGroups: next });
  };

  const fallbackSrc =
    about.useHeroPhoto && heroPhotoId ? `/api/admin/assets/${heroPhotoId}` : "/assets/author.jpg";
  const fallbackLabel = about.useHeroPhoto && heroPhotoId ? "首屏头像" : "默认照片";
  const bgPreview = renderRichText(about.backgroundZh, { brand: brandZh, brandZh, brandEn });

  return (
    <div className="sm-stack">
      {/* 00 · Header */}
      <section className="panel">
        <p className="panel-eyebrow">(00) Header</p>
        <h2>页头</h2>
        <p className="muted hs-hint">关于页顶部的小标签、大标题与一句话介绍。标题末尾会自动加强调色句点。</p>
        <Pair labelZh="小标签（中文）" labelEn="Eyebrow (EN)" zh={about.eyebrowZh} en={about.eyebrowEn} max={60}
          onZh={(v) => onChange({ eyebrowZh: v })} onEn={(v) => onChange({ eyebrowEn: v })} />
        <Pair labelZh="大标题（中文）" labelEn="Title (EN)" zh={about.titleZh} en={about.titleEn} max={120}
          onZh={(v) => onChange({ titleZh: v })} onEn={(v) => onChange({ titleEn: v })} />
        <Pair labelZh="一句话介绍（中文）" labelEn="Intro (EN)" zh={about.introZh} en={about.introEn} max={400} rows={3}
          onZh={(v) => onChange({ introZh: v })} onEn={(v) => onChange({ introEn: v })} />
      </section>

      {/* 01 · Portrait */}
      <section className="panel">
        <p className="panel-eyebrow">(01) Portrait</p>
        <h2>照片与数据卡</h2>
        <PhotoField
          photoId={about.photoId}
          fallbackSrc={fallbackSrc}
          fallbackLabel={fallbackLabel}
          hint="关于页左侧的方形照片。未单独上传时，按顺序使用：首屏头像（若开启下方选项）→ 当前默认照片。建议竖拍或 1:1，至少 800×800 像素。"
          onChange={(photoId) => onChange({ photoId })}
        />
        <div className="hs-checks">
          <label className="sm-check">
            <input type="checkbox" checked={about.useHeroPhoto} onChange={(e) => onChange({ useHeroPhoto: e.target.checked })} />
            <span>
              <strong>未单独上传时沿用首屏头像</strong>
              <small>关闭则在没有单独照片时显示默认照片。</small>
            </span>
          </label>
          <label className="sm-check">
            <input type="checkbox" checked={about.showStats} onChange={(e) => onChange({ showStats: e.target.checked })} />
            <span>
              <strong>显示作品数 / 文章数卡片</strong>
              <small>数字自动统计已发布的作品与文章。</small>
            </span>
          </label>
        </div>
        {about.showStats && (
          <>
            <Pair labelZh="作品数说明（中文）" labelEn="Work label (EN)" zh={about.statWorkZh} en={about.statWorkEn} max={30}
              onZh={(v) => onChange({ statWorkZh: v })} onEn={(v) => onChange({ statWorkEn: v })} />
            <Pair labelZh="文章数说明（中文）" labelEn="Articles label (EN)" zh={about.statPostsZh} en={about.statPostsEn} max={30}
              onZh={(v) => onChange({ statPostsZh: v })} onEn={(v) => onChange({ statPostsEn: v })} />
          </>
        )}
        <p className="muted hs-hint hs-hint--foot">照片下方的名字、身份与所在地分别来自「品牌与联系方式」和「首屏内容」中的身份。</p>
      </section>

      {/* 02 · Background */}
      <section className="panel">
        <p className="panel-eyebrow">(02) Background</p>
        <h2>背景介绍与按钮</h2>
        <p className="muted hs-hint">
          空一行分段；<code>**文字**</code> 加粗；<code>{"{brandZh}"}</code> / <code>{"{brandEn}"}</code> / <code>{"{brand}"}</code> 自动替换为品牌名。
        </p>
        <Pair labelZh="小标题（中文）" labelEn="Label (EN)" zh={about.backgroundLabelZh} en={about.backgroundLabelEn} max={40}
          onZh={(v) => onChange({ backgroundLabelZh: v })} onEn={(v) => onChange({ backgroundLabelEn: v })} />
        <Pair labelZh="正文（中文）" labelEn="Body (EN)" zh={about.backgroundZh} en={about.backgroundEn} max={3000} rows={9}
          onZh={(v) => onChange({ backgroundZh: v })} onEn={(v) => onChange({ backgroundEn: v })} />
        <div className="ab-rich-preview" aria-label="中文正文排版预览">
          <span className="panel-eyebrow">排版预览</span>
          {bgPreview.map((html, i) => (
            <p key={i} dangerouslySetInnerHTML={{ __html: html }} />
          ))}
        </div>
        <Pair labelZh="合作按钮（中文）" labelEn="Contact button (EN)" zh={about.ctaContactZh} en={about.ctaContactEn} max={40}
          onZh={(v) => onChange({ ctaContactZh: v })} onEn={(v) => onChange({ ctaContactEn: v })} />
        <Pair labelZh="简历按钮（中文）" labelEn="CV button (EN)" zh={about.resumeLabelZh} en={about.resumeLabelEn} max={40}
          onZh={(v) => onChange({ resumeLabelZh: v })} onEn={(v) => onChange({ resumeLabelEn: v })} />
        <div className="hs-checks">
          <label className="sm-check">
            <input type="checkbox" checked={about.showEmailButton} onChange={(e) => onChange({ showEmailButton: e.target.checked })} />
            <span>
              <strong>显示「复制邮箱」按钮</strong>
              <small>邮箱地址在「品牌与联系方式」中设置。</small>
            </span>
          </label>
        </div>
        {!hasResume && (
          <p className="muted hs-hint hs-hint--foot">简历按钮只有在「品牌与联系方式」填写了简历链接后才会显示。</p>
        )}
      </section>

      {/* 03 · Now */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="panel-eyebrow">(03) Now</p>
            <h2>近期专注</h2>
          </div>
          <div className="actions">
            <button type="button" className="quiet btn-pill mini-btn" onClick={() => onChange({ nowItems: structuredClone(DEFAULT_ABOUT_NOW) })}>
              恢复默认
            </button>
            <button type="button" className="btn-pill mini-btn" disabled={about.nowItems.length >= 8}
              onClick={() => onChange({ nowItems: [...about.nowItems, { id: newId("now"), zh: "新的近期专注", en: "Something new" }] })}>
              + 添加
            </button>
          </div>
        </div>
        <p className="muted hs-hint">最多 8 条；全部删除则隐藏这一块。</p>
        <Pair labelZh="小标题（中文）" labelEn="Label (EN)" zh={about.nowLabelZh} en={about.nowLabelEn} max={60}
          onZh={(v) => onChange({ nowLabelZh: v })} onEn={(v) => onChange({ nowLabelEn: v })} />
        <div className="sm-list">
          {about.nowItems.map((item, i) => (
            <div key={item.id} className="sm-item-card ab-row-card">
              <span className="badge">{String(i + 1).padStart(2, "0")}</span>
              <input type="text" aria-label={`近期专注 ${i + 1}（中文）`} maxLength={160} value={item.zh} onChange={(e) => updateNow(i, { zh: e.target.value })} />
              <input type="text" aria-label={`Now item ${i + 1} (EN)`} maxLength={160} value={item.en} onChange={(e) => updateNow(i, { en: e.target.value })} />
              <ListTools index={i} length={about.nowItems.length}
                onMove={(d) => onChange({ nowItems: move(about.nowItems, i, d) })}
                onRemove={() => onChange({ nowItems: about.nowItems.filter((_, j) => j !== i) })} />
            </div>
          ))}
        </div>
      </section>

      {/* 04 · Principles */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="panel-eyebrow">(04) Principles</p>
            <h2>工作原则</h2>
          </div>
          <div className="actions">
            <button type="button" className="quiet btn-pill mini-btn" onClick={() => onChange({ principles: structuredClone(DEFAULT_ABOUT_PRINCIPLES) })}>
              恢复默认
            </button>
            <button type="button" className="btn-pill mini-btn" disabled={about.principles.length >= 6}
              onClick={() => onChange({ principles: [...about.principles, { id: newId("principle"), titleZh: "新的原则", titleEn: "New principle", descZh: "", descEn: "" }] })}>
              + 添加
            </button>
          </div>
        </div>
        <p className="muted hs-hint">深色区块中的卡片，每行 3 张，最多 6 条；全部删除则隐藏这一块。</p>
        <Pair labelZh="小标签（中文）" labelEn="Label (EN)" zh={about.principlesLabelZh} en={about.principlesLabelEn} max={40}
          onZh={(v) => onChange({ principlesLabelZh: v })} onEn={(v) => onChange({ principlesLabelEn: v })} />
        <Pair labelZh="区块标题（中文）" labelEn="Section title (EN)" zh={about.principlesTitleZh} en={about.principlesTitleEn} max={80}
          onZh={(v) => onChange({ principlesTitleZh: v })} onEn={(v) => onChange({ principlesTitleEn: v })} />
        <div className="sm-list">
          {about.principles.map((p, i) => (
            <div key={p.id} className="sm-item-card">
              <div className="sm-item-head">
                <div className="sm-item-title">
                  <span className="badge">({String(i + 1).padStart(2, "0")})</span>
                  <strong>{p.titleZh || "未命名"}</strong>
                </div>
                <ListTools index={i} length={about.principles.length}
                  onMove={(d) => onChange({ principles: move(about.principles, i, d) })}
                  onRemove={() => onChange({ principles: about.principles.filter((_, j) => j !== i) })} />
              </div>
              <Pair labelZh="标题（中文）" labelEn="Title (EN)" zh={p.titleZh} en={p.titleEn} max={60}
                onZh={(v) => updatePrinciple(i, { titleZh: v })} onEn={(v) => updatePrinciple(i, { titleEn: v })} />
              <Pair labelZh="说明（中文）" labelEn="Description (EN)" zh={p.descZh} en={p.descEn} max={400} rows={3}
                onZh={(v) => updatePrinciple(i, { descZh: v })} onEn={(v) => updatePrinciple(i, { descEn: v })} />
            </div>
          ))}
        </div>
      </section>

      {/* 05 · Stack */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="panel-eyebrow">(05) Stack</p>
            <h2>技术栈与工具</h2>
          </div>
          <div className="actions">
            <button type="button" className="quiet btn-pill mini-btn" onClick={() => onChange({ stackGroups: structuredClone(DEFAULT_ABOUT_STACK) })}>
              恢复默认
            </button>
            <button type="button" className="btn-pill mini-btn" disabled={about.stackGroups.length >= 6}
              onClick={() => onChange({ stackGroups: [...about.stackGroups, { id: newId("stack"), labelZh: "新分组", labelEn: "New group", items: [] }] })}>
              + 添加分组
            </button>
          </div>
        </div>
        <p className="muted hs-hint">每组一张卡片，工具名称每行一个（中英文页面共用）；全部删除则隐藏这一块。</p>
        <Pair labelZh="小标签（中文）" labelEn="Label (EN)" zh={about.stackLabelZh} en={about.stackLabelEn} max={60}
          onZh={(v) => onChange({ stackLabelZh: v })} onEn={(v) => onChange({ stackLabelEn: v })} />
        <Pair labelZh="区块标题（中文）" labelEn="Section title (EN)" zh={about.stackTitleZh} en={about.stackTitleEn} max={80}
          onZh={(v) => onChange({ stackTitleZh: v })} onEn={(v) => onChange({ stackTitleEn: v })} />
        <div className="ab-stack-grid">
          {about.stackGroups.map((g, i) => (
            <div key={g.id} className="sm-item-card">
              <div className="sm-item-head">
                <div className="sm-item-title">
                  <span className="badge">{String(i + 1).padStart(2, "0")}</span>
                  <strong>{g.labelZh || "未命名"}</strong>
                </div>
                <ListTools index={i} length={about.stackGroups.length}
                  onMove={(d) => onChange({ stackGroups: move(about.stackGroups, i, d) })}
                  onRemove={() => onChange({ stackGroups: about.stackGroups.filter((_, j) => j !== i) })} />
              </div>
              <Pair labelZh="分组（中文）" labelEn="Group (EN)" zh={g.labelZh} en={g.labelEn} max={40}
                onZh={(v) => updateGroup(i, { labelZh: v })} onEn={(v) => updateGroup(i, { labelEn: v })} />
              <LinesField label="工具 / 技术" value={g.items} max={30} rows={6} onChange={(items) => updateGroup(i, { items })} />
            </div>
          ))}
        </div>
      </section>

      {/* 06 · SEO */}
      <section className="panel">
        <p className="panel-eyebrow">(06) Search</p>
        <h2>搜索引擎信息</h2>
        <p className="muted hs-hint">关于页的浏览器标题与描述，<code>{"{brand}"}</code> 自动替换为品牌名。</p>
        <Pair labelZh="页面标题（中文）" labelEn="Page title (EN)" zh={about.seoTitleZh} en={about.seoTitleEn} max={140}
          onZh={(v) => onChange({ seoTitleZh: v })} onEn={(v) => onChange({ seoTitleEn: v })} />
        <Pair labelZh="页面描述（中文）" labelEn="Description (EN)" zh={about.seoDescriptionZh} en={about.seoDescriptionEn} max={300} rows={2}
          onZh={(v) => onChange({ seoDescriptionZh: v })} onEn={(v) => onChange({ seoDescriptionEn: v })} />
        <div className="hs-serp" aria-label="搜索结果预览">
          <span className="hs-serp__url">indiegeeker.com › zh › about</span>
          <strong className="hs-serp__title">{withBrand(about.seoTitleZh, brandZh) || brandZh}</strong>
          <span className="hs-serp__desc">{about.seoDescriptionZh}</span>
          <span className="hs-serp__alt">EN · {withBrand(about.seoTitleEn, brandEn) || brandEn}</span>
        </div>
      </section>
    </div>
  );
}
