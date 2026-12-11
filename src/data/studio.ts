import type { Locale } from "../lib/i18n";

export interface ServiceOffering {
  id: string;
  num: string;
  scopeKey: "fullstack" | "custom-software" | "advisory" | "remote-role";
  eyebrowZh: string;
  eyebrowEn: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  deliverablesZh: string[];
  deliverablesEn: string[];
  fitZh: string;
  fitEn: string;
}

export const SERVICE_OFFERINGS: readonly ServiceOffering[] = [
  {
    id: "fullstack",
    num: "01",
    scopeKey: "fullstack",
    eyebrowZh: "END-TO-END DELIVERY",
    eyebrowEn: "END-TO-END DELIVERY",
    titleZh: "全栈开发",
    titleEn: "Full-Stack Development",
    summaryZh:
      "从架构选型、界面交互、后端 API 到数据库与容器部署，独立或协作完成生产级 Web 应用与 MVP 交付。",
    summaryEn:
      "From architecture, UI engineering, and APIs to database design and containerized deployment — shipping production Web apps and MVPs end to end.",
    deliverablesZh: [
      "现代 Web 应用（TypeScript / React / Next.js / Astro / Node）",
      "高交互官网、动效体验重构与 SEO 性能优化",
      "REST / GraphQL API、鉴权与数据库建模",
      "自动化测试、CI/CD 与 Docker 部署方案",
    ],
    deliverablesEn: [
      "Modern Web apps (TypeScript / React / Next.js / Astro / Node)",
      "Interactive marketing sites, motion craft & SEO optimization",
      "APIs, authentication & relational database modeling",
      "Automated testing, CI/CD & Docker deployment",
    ],
    fitZh: "适合：创业团队 0→1 产品、需要快速落地且重视代码质量的项目",
    fitEn: "Best for: Startups building 0→1 products or teams shipping high-craft web apps",
  },
  {
    id: "custom-software",
    num: "02",
    scopeKey: "custom-software",
    eyebrowZh: "TAILORED SYSTEMS",
    eyebrowEn: "TAILORED SYSTEMS",
    titleZh: "软件定制",
    titleEn: "Custom Software",
    summaryZh:
      "针对具体业务流定制内部工具、内容管理后台、数据工作台、桌面端工具及 AI 自动化工作流，减少重复人力消耗。",
    summaryEn:
      "Purpose-built internal tools, CMS dashboards, desktop utilities, and AI-assisted automation workflows tailored directly to your operations.",
    deliverablesZh: [
      "业务管理后台、工作台与数据看板",
      "私有化部署工具与第三方系统集成",
      "LLM / Agent 工作流集成与效率工具",
      "完整源码交付与清晰维护文档",
    ],
    deliverablesEn: [
      "Internal dashboards, CMS tools & operational portals",
      "Self-hosted software & third-party API integrations",
      "LLM / AI workflow integration & automation utilities",
      "Clean source handover with clear technical documentation",
    ],
    fitZh: "适合：有明确流程痛点、通用 SaaS 无法贴合的中小团队与企业",
    fitEn: "Best for: Teams outgrowing generic SaaS with specific workflow needs",
  },
  {
    id: "advisory",
    num: "03",
    scopeKey: "advisory",
    eyebrowZh: "ARCHITECTURE & AUDIT",
    eyebrowEn: "ARCHITECTURE & AUDIT",
    titleZh: "技术顾问",
    titleEn: "Technical Advisory",
    summaryZh:
      "提供技术选型评审、代码库重构诊断、前端性能与 SEO 审计，以及 1 对 1 工程实践辅导，帮团队少走弯路。",
    summaryEn:
      "Pragmatic architecture reviews, codebase refactoring roadmaps, Web performance & SEO audits, and senior engineering guidance without agency bloat.",
    deliverablesZh: [
      "系统架构评估与技术债务拆解路线",
      "核心链路性能调优（LCP / INP / CLS / SSR）",
      "代码审查规范、测试体系与发布流程梳理",
      "AI 工程提效与产品技术可行性评估",
    ],
    deliverablesEn: [
      "Architecture evaluation & pragmatic refactoring roadmaps",
      "Core Web Vitals & SSR performance profiling",
      "Code review standards, testing & release hygiene",
      "Technical due diligence & AI feasibility reviews",
    ],
    fitZh: "适合：面临架构瓶颈、重构决策或关键版本冲刺的技术团队",
    fitEn: "Best for: Engineering leads tackling refactors, scale decisions, or key launches",
  },
  {
    id: "remote-role",
    num: "04",
    scopeKey: "remote-role",
    eyebrowZh: "LONG-TERM COLLABORATION",
    eyebrowEn: "LONG-TERM COLLABORATION",
    titleZh: "远程岗位",
    titleEn: "Remote Roles",
    summaryZh:
      "对高自驱、重视产品体验与工程文化的全球远程团队保持开放。擅长异步书面沟通、双语文档与跨时区协作。",
    summaryEn:
      "Open to select remote opportunities with product-minded engineering teams worldwide. Comfortable with async workflows, clear RFC writing, and bilingual collaboration.",
    deliverablesZh: [
      "岗位方向：Senior Full-Stack / Design Engineer / Product Engineer",
      "强自驱力：能直接对接需求、设计细节与线上运维",
      "中英文双语异步协作与清晰的技术文档习惯",
      "支持全职远程或长期稳定嵌入式合作",
    ],
    deliverablesEn: [
      "Roles: Senior Full-Stack / Design Engineer / Product Engineer",
      "High ownership from discovery and UI polish to production ops",
      "Fluent async documentation across Chinese & English teams",
      "Open to full-time remote or long-term embedded contracts",
    ],
    fitZh: "适合：重视产品品味与工程自主权的全球/国内远程团队",
    fitEn: "Best for: Distributed product companies valuing craft, autonomy & speed",
  },
] as const;

export interface ProcessStep {
  num: string;
  tagZh: string;
  tagEn: string;
  shortZh: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  artifactZh: string;
  artifactEn: string;
}

export const PROCESS_STEPS: readonly ProcessStep[] = [
  {
    num: "01",
    tagZh: "DISCOVERY",
    tagEn: "DISCOVERY",
    shortZh: "需求边界",
    titleZh: "明确问题与边界",
    titleEn: "Align on the problem",
    summaryZh:
      "先厘清业务目标、核心用户、约束条件与成功指标，剔除伪需求，把范围收敛到最能产生价值的最小闭环。",
    summaryEn:
      "Clarify business goals, core users, technical constraints, and success criteria first — trimming noise down to the highest-leverage scope.",
    artifactZh: "产出：需求范围说明 & 里程碑计划",
    artifactEn: "Output: Scoped brief & milestone plan",
  },
  {
    num: "02",
    tagZh: "ARCHITECTURE",
    tagEn: "ARCHITECTURE",
    shortZh: "架构原型",
    titleZh: "架构与交互原型",
    titleEn: "Architecture & interface",
    summaryZh:
      "同步确定数据模型、技术栈选型与关键界面流程，用可点击的原型和清晰的视觉系统消除后期返工。",
    summaryEn:
      "Lock in data models, stack decisions, and key user flows early with clear visual systems and interactive references before heavy coding.",
    artifactZh: "产出：技术方案 & 核心界面/交互稿",
    artifactEn: "Output: System design & UI direction",
  },
  {
    num: "03",
    tagZh: "BUILD",
    tagEn: "BUILD",
    shortZh: "迭代开发",
    titleZh: "小步快跑与透明同步",
    titleEn: "Iterative engineering",
    summaryZh:
      "按周交付可访问的预览环境，保持代码可读、类型安全、动效克制流畅，随时可验证进度并微调细节。",
    summaryEn:
      "Ship accessible staging previews every week with strict typing, clean architecture, and fluid motion — zero black-box surprises.",
    artifactZh: "产出：阶段性可测预览 & 干净代码提交",
    artifactEn: "Output: Live preview builds & clean PRs",
  },
  {
    num: "04",
    tagZh: "VERIFY",
    tagEn: "VERIFY",
    shortZh: "测试打磨",
    titleZh: "测试、性能与 SEO 打磨",
    titleEn: "QA, speed & SEO polish",
    summaryZh:
      "覆盖桌面/移动端响应式检查、无障碍键盘导航、减弱动效降级、核心 Web 性能指标与元信息校验。",
    summaryEn:
      "Verify responsive viewports, keyboard navigation, reduced-motion fallbacks, Core Web Vitals, security headers, and SEO metadata.",
    artifactZh: "产出：上线检查清单 & 自动化验证",
    artifactEn: "Output: Release checklist & E2E verification",
  },
  {
    num: "05",
    tagZh: "SHIP",
    tagEn: "SHIP",
    shortZh: "上线交接",
    titleZh: "部署上线与完整交接",
    titleEn: "Launch & handover",
    summaryZh:
      "协助完成生产环境部署、监控与备份策略配置，移交 100% 源码、部署脚本与操作文档，并支持后续迭代。",
    summaryEn:
      "Support production rollout, backups, and monitoring. Full source code, deployment scripts, and clear docs handed over cleanly.",
    artifactZh: "产出：源码仓库 + 运维文档 + 上线支持",
    artifactEn: "Output: Full repo + runbooks + post-launch support",
  },
] as const;

export interface FaqItem {
  num: string;
  qZh: string;
  qEn: string;
  aZh: string;
  aEn: string;
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    num: "01",
    qZh: "为什么网站上不直接标明报价？",
    qEn: "Why aren’t fixed prices listed on the site?",
    aZh: "软件定制、全栈开发与技术顾问的工作量取决于范围、复杂度、集成系统与交付节奏。你可以通过联系表单简单说明目标与期望时间，我通常会在 24 小时内回复，并在初步对齐后给出透明的评估与合作方式。",
    aEn: "Custom engineering, full-stack builds, and advisory depend heavily on scope, integrations, and timeline. Share a brief note via the contact form and I’ll respond with a clear, tailored estimate and engagement option after a quick alignment.",
  },
  {
    num: "02",
    qZh: "典型项目的沟通与合作方式是怎样的？",
    qEn: "How do we communicate and collaborate during a project?",
    aZh: "以高效异步沟通为主（邮件、GitHub / Linear、飞书 / Slack / 微信），配合关键节点的短会议同步。每个阶段都会提供线上可体验的预览链接，确保方向始终一致。",
    aEn: "Async-first via email, GitHub/Linear, or Slack/WeChat, paired with focused check-ins at key milestones. You’ll receive live preview URLs throughout the build so progress stays transparent.",
  },
  {
    num: "03",
    qZh: "项目完成后，代码与知识产权归谁？",
    qEn: "Who owns the source code and IP after delivery?",
    aZh: "除通用开源依赖（按各自开源协议）外，为你定制开发的全部源码、配置与文档在结项后 100% 归你或你的团队所有，不绑定任何私有黑盒平台。",
    aEn: "Outside of standard open-source dependencies, 100% of custom source code, assets, and documentation belong to you upon completion — zero proprietary lock-in.",
  },
  {
    num: "04",
    qZh: "是否接受跨时区与英文团队的远程岗位？",
    qEn: "Are you open to cross-timezone remote roles?",
    aZh: "是的。我习惯异步书面协作与中英双语技术文档，可灵活安排部分重叠时段进行同步会议，欢迎不同时区的远程团队联系。",
    aEn: "Yes. I work asynchronously, write bilingual technical documentation, and can arrange meeting times across time zones.",
  },
  {
    num: "05",
    qZh: "只做开发还是也可以负责界面设计与交互动效？",
    qEn: "Do you only write code, or handle UI design and motion too?",
    aZh: "两者皆可。如果你已有 Figma 设计稿，我可以高保真还原并补齐微交互与性能细节；如果你只有想法，我也可以直接完成信息架构、视觉系统、动效编排到全栈上线。",
    aEn: "Both. If you already have Figma files, I implement them faithfully with crisp motion and performance. If you’re starting from an idea, I can design the visual system, prototype flows, and ship the complete stack.",
  },
  {
    num: "06",
    qZh: "上线后如果遇到 Bug 或想加新功能怎么办？",
    qEn: "What happens after launch if we need fixes or new features?",
    aZh: "所有交付项目都会包含合理的上线稳定期 Bug 修复支持；后续如需持续迭代、性能优化或顾问支持，可以按阶段或按需继续合作。",
    aEn: "Every project includes a post-launch stabilization window for bug fixes. Ongoing iterations, performance tuning, or advisory support can be arranged flexibly as your product evolves.",
  },
  {
    num: "07",
    qZh: "你的博客文章可以转载或引用吗？",
    qEn: "Can I share or quote articles from your blog?",
    aZh: "欢迎分享链接或在注明作者与原文 URL 的前提下节选引用。如需全文转载或商业内容合作，请通过邮箱联系确认。",
    aEn: "Feel free to share links or quote excerpts with attribution and a link back to the original URL. For full republication or editorial inquiries, please reach out via email.",
  },
] as const;

// Marquee keywords now live in site settings (hero.marquee, /admin/settings → 首屏).

export interface LabExperiment {
  id: string;
  num: string;
  year: string;
  kindZh: string;
  kindEn: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  notesZh: string;
  notesEn: string;
  stack: string[];
  demoType: "magnetic-grid" | "lenticular" | "shader-wave" | "type-kinetic";
}

export const LAB_EXPERIMENTS: readonly LabExperiment[] = [
  {
    id: "lenticular-tilt",
    num: "01",
    year: "2026",
    kindZh: "交互实验",
    kindEn: "INTERACTION",
    titleZh: "光栅视差卡片",
    titleEn: "Lenticular Tilt Card",
    summaryZh:
      "模拟实体光栅印刷卡：随指针水平角度实时切换图层光影、色散条纹与高光反射。",
    summaryEn:
      "Simulates physical lenticular print cards — pointer angle shifts ribbed refraction bands, specular sheen, and layered parallax depth.",
    notesZh:
      "纯 CSS 3D 变换 + 指针归一化坐标，零重型 WebGL 纹理依赖，可在 60fps 下流畅降级。",
    notesEn:
      "Built with normalized pointer coordinates and GPU-composited CSS 3D transforms for crisp 60fps response without heavy video frames.",
    stack: ["CSS 3D", "Pointer Events", "Specular Blend"],
    demoType: "lenticular",
  },
  {
    id: "wireframe-field",
    num: "02",
    year: "2026",
    kindZh: "图形实验",
    kindEn: "GRAPHICS",
    titleZh: "交互式网格波场",
    titleEn: "Reactive Grid Field",
    summaryZh:
      "响应鼠标扰动的 2D Canvas 向量点阵场，拖动或悬停可观察波纹阻尼与弹性回位。",
    summaryEn:
      "Interactive spring-damped vector dot matrix responding to pointer velocity and radial ripples in real time.",
    notesZh:
      "使用简谐弹簧阻尼物理模型与离屏 DPR 适配，支持 reduced-motion 自动静默。",
    notesEn:
      "Uses damped harmonic spring physics scaled to devicePixelRatio, gracefully pausing when prefers-reduced-motion is active.",
    stack: ["Canvas 2D", "Spring Physics", "DPR Scaling"],
    demoType: "shader-wave",
  },
  {
    id: "magnetic-matrix",
    num: "03",
    year: "2026",
    kindZh: "微交互",
    kindEn: "MICRO-UI",
    titleZh: "磁吸矢量罗盘",
    titleEn: "Magnetic Vector Matrix",
    summaryZh:
      "一组随光标实时转向并产生邻近高亮的斜杠阵列，致敬瑞士平面排版的秩序感。",
    summaryEn:
      "An array of Swiss-grid `/` strokes that smoothly rotate toward the cursor with proximity accent modulation.",
    notesZh:
      "演示如何用极简几何符号（`/`）构建有生命力、低视觉噪音的品牌动效语言。",
    notesEn:
      "Explores turning a single geometric brand token (`/`) into a responsive spatial indicator with minimal visual noise.",
    stack: ["React", "atan2 Math", "Design Token"],
    demoType: "magnetic-grid",
  },
  {
    id: "kinetic-type",
    num: "04",
    year: "2026",
    kindZh: "字体排印",
    kindEn: "TYPOGRAPHY",
    titleZh: "可变字距与字符滚轮",
    titleEn: "Kinetic Type Roller",
    summaryZh:
      "实时调节字重、字距与倾斜度，测试双层字符错峰滚动（Text-Roll）缓动曲线。",
    summaryEn:
      "Tune weight, tracking, and stagger delay live to inspect crisp dual-layer text-roll micro-transitions.",
    notesZh:
      "对比标准 ease-out 与指数回落曲线 `cubic-bezier(0.625, 0.05, 0, 1)` 在导航与 CTA 上的体感差异。",
    notesEn:
      "Compares standard ease-out vs exponential snap curves (`cubic-bezier(0.625, 0.05, 0, 1)`) for button and link hover polish.",
    stack: ["Variable Fonts", "Cubic Bezier", "CSS Masks"],
    demoType: "type-kinetic",
  },
] as const;

// About-page tech stack now lives in site settings (about.stackGroups, /admin/settings → 关于页).

export const INQUIRY_SCOPE_OPTIONS = [
  {
    key: "fullstack" as const,
    zh: "全栈开发",
    en: "Full-Stack Build",
    hintZh: "Web 应用 / SaaS / MVP 交付",
    hintEn: "Web apps, SaaS, or 0→1 MVPs",
  },
  {
    key: "custom-software" as const,
    zh: "软件定制",
    en: "Custom Software",
    hintZh: "内部工具 / 后台 / AI 自动化工作流",
    hintEn: "Internal tools, CMS, or AI workflows",
  },
  {
    key: "website" as const,
    zh: "高交互官网",
    en: "Interactive Website",
    hintZh: "品牌站 / 作品集 / 动效与 SEO 重构",
    hintEn: "Brand site, motion craft & SEO rebuild",
  },
  {
    key: "advisory" as const,
    zh: "技术顾问",
    en: "Technical Advisory",
    hintZh: "架构评审 / 重构诊断 / 性能审计",
    hintEn: "Architecture review, audit & coaching",
  },
  {
    key: "remote-role" as const,
    zh: "远程岗位",
    en: "Remote Role",
    hintZh: "全职远程或长期嵌入式工程合作",
    hintEn: "Full-time remote or long-term contract",
  },
  {
    key: "other" as const,
    zh: "其他交流",
    en: "General / Other",
    hintZh: "开源合作、内容邀约或想法探讨",
    hintEn: "Open source, writing, or quick hello",
  },
] as const;

export const TIMELINE_OPTIONS = [
  { key: "asap", zh: "越快越好（2 周内启动）", en: "ASAP (within 2 weeks)" },
  { key: "1-month", zh: "1 个月内启动", en: "Within 1 month" },
  { key: "quarter", zh: "本季度规划中", en: "This quarter" },
  { key: "ongoing", zh: "长期 / 全职远程", en: "Ongoing / Full-time remote" },
  { key: "flexible", zh: "时间灵活，先聊聊", en: "Flexible — just exploring" },
] as const;

export function t(locale: Locale, zh: string, en: string): string {
  return locale === "zh-CN" ? zh : en;
}
