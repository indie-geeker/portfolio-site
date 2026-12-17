import { z } from "zod";

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface ThemePreset {
  id: ThemePresetId;
  labelZh: string;
  labelEn: string;
  descriptionZh: string;
  descriptionEn: string;
  accent: string;
  accentLight: string;
  accentOn: string;
  paper: string;
  paperCard: string;
  paperSubtle: string;
  paperInk: string;
  paperMuted: string;
  paperBorder: string;
  dark: string;
  darkCard: string;
  darkSubtle: string;
  darkInk: string;
  darkMuted: string;
  darkBorder: string;
}

export const THEME_PRESET_IDS = [
  "signal-orange",
  "electric-mint",
  "cobalt-studio",
  "amber-atelier",
  "vermilion-press",
  "monochrome-gallery",
] as const;

export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: "signal-orange",
    labelZh: "国际信号橙 · 暖纸编辑",
    labelEn: "Signal Orange · Editorial",
    descriptionZh: "暖纸白与深墨黑交替，配高辨识国际信号橙（默认推荐）",
    descriptionEn: "Warm paper & deep ink chapters accented with vivid signal orange.",
    accent: "#FF4D1A",
    accentLight: "#C9350A",
    accentOn: "#FFFFFF",
    paper: "#F4F3EF",
    paperCard: "#FFFFFF",
    paperSubtle: "#EAE8E1",
    paperInk: "#111214",
    paperMuted: "#55524B",
    paperBorder: "#DCD8CE",
    dark: "#0A0B0F",
    darkCard: "#12141B",
    darkSubtle: "#181B24",
    darkInk: "#F5F5F2",
    darkMuted: "#9A9DA8",
    darkBorder: "rgba(255, 255, 255, 0.12)",
  },
  {
    id: "electric-mint",
    labelZh: "电光薄荷 · 瑞士深海",
    labelEn: "Electric Mint · Swiss Navy",
    descriptionZh: "纯白与深海墨蓝高对比，冷静先锋的工程气质",
    descriptionEn: "Crisp white & ink navy contrast with electric mint syntax marks.",
    accent: "#00E5B0",
    accentLight: "#007458",
    accentOn: "#05140E",
    paper: "#F8F9FA",
    paperCard: "#FFFFFF",
    paperSubtle: "#EEF0F4",
    paperInk: "#080C21",
    paperMuted: "#4E5468",
    paperBorder: "#DFE3EC",
    dark: "#080C21",
    darkCard: "#0F1530",
    darkSubtle: "#161E40",
    darkInk: "#FFFFFF",
    darkMuted: "#9DA4BB",
    darkBorder: "rgba(255, 255, 255, 0.13)",
  },
  {
    id: "cobalt-studio",
    labelZh: "钴蓝墨水 · 冷静纸感",
    labelEn: "Cobalt Ink · Studio",
    descriptionZh: "中性灰白底配经典钴蓝，沉稳可靠的软件工程感",
    descriptionEn: "Cool neutral canvas with crisp architectural cobalt accents.",
    accent: "#3B82F6",
    accentLight: "#1D4ED8",
    accentOn: "#FFFFFF",
    paper: "#F5F6F8",
    paperCard: "#FFFFFF",
    paperSubtle: "#EAECEF",
    paperInk: "#0F172A",
    paperMuted: "#475569",
    paperBorder: "#D9DFE8",
    dark: "#0B0E17",
    darkCard: "#121726",
    darkSubtle: "#181F33",
    darkInk: "#F8FAFC",
    darkMuted: "#94A3B8",
    darkBorder: "rgba(255, 255, 255, 0.12)",
  },
  {
    id: "amber-atelier",
    labelZh: "琥珀黄铜 · 暖砂工坊",
    labelEn: "Amber Brass · Atelier",
    descriptionZh: "仿石膏暖砂纸配琥珀黄铜，带实体暗房与工坊温度",
    descriptionEn: "Weathered bone & dark espresso warmed by muted amber brass.",
    accent: "#F59E0B",
    accentLight: "#A15C04",
    accentOn: "#140E04",
    paper: "#F3EFE6",
    paperCard: "#FAF7F1",
    paperSubtle: "#E7E1D4",
    paperInk: "#141311",
    paperMuted: "#5B564D",
    paperBorder: "#D7CFC0",
    dark: "#12110E",
    darkCard: "#1C1A15",
    darkSubtle: "#25221B",
    darkInk: "#F4F0E8",
    darkMuted: "#A9A192",
    darkBorder: "rgba(244, 240, 232, 0.14)",
  },
  {
    id: "vermilion-press",
    labelZh: "朱砂绯红 · 画册骨白",
    labelEn: "Vermilion · Gallery Bone",
    descriptionZh: "柔骨白与曜石黑配朱砂绯红，强烈视觉出版物风格",
    descriptionEn: "Gallery bone & obsidian punctuated by rich vermilion red.",
    accent: "#FB3B5C",
    accentLight: "#B81434",
    accentOn: "#FFFFFF",
    paper: "#F6F4F2",
    paperCard: "#FFFFFF",
    paperSubtle: "#ECE8E4",
    paperInk: "#121012",
    paperMuted: "#575256",
    paperBorder: "#DFD9D3",
    dark: "#0D0B0E",
    darkCard: "#161318",
    darkSubtle: "#201B24",
    darkInk: "#FAF8FA",
    darkMuted: "#A39AA7",
    darkBorder: "rgba(255, 255, 255, 0.12)",
  },
  {
    id: "monochrome-gallery",
    labelZh: "纯粹黑白 · 美术馆",
    labelEn: "Monochrome · Gallery",
    descriptionZh: "极简无彩色展台，将全部色彩焦点留给作品本身",
    descriptionEn: "Zero-chroma gallery plinth letting your work supply all color.",
    accent: "#FFFFFF",
    accentLight: "#111111",
    accentOn: "#0A0A0A",
    paper: "#FFFFFF",
    paperCard: "#F7F7F7",
    paperSubtle: "#EFEFEF",
    paperInk: "#0A0A0A",
    paperMuted: "#525252",
    paperBorder: "#E5E5E5",
    dark: "#0A0A0A",
    darkCard: "#141414",
    darkSubtle: "#1D1D1D",
    darkInk: "#FFFFFF",
    darkMuted: "#A3A3A3",
    darkBorder: "rgba(255, 255, 255, 0.14)",
  },
] as const;

export const SOCIAL_PLATFORM_KEYS = [
  "github",
  "x",
  "rednote",
  "wechat",
  "douyin",
  "linkedin",
  "bilibili",
  "jike",
  "youtube",
  "email",
  "globe",
] as const;

export type SocialPlatformKey = (typeof SOCIAL_PLATFORM_KEYS)[number];

const safeOptionalUrl = (v: string) => {
  const trimmed = v.trim();
  if (!trimmed || trimmed === "#") return true;
  if (trimmed.startsWith("mailto:") || trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export const socialLinkSchema = z.object({
  id: z.string().min(1).max(60),
  platform: z.enum(SOCIAL_PLATFORM_KEYS).default("globe"),
  nameZh: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(60),
  handle: z.string().trim().max(80).default(""),
  descriptionZh: z.string().trim().max(180).default(""),
  descriptionEn: z.string().trim().max(180).default(""),
  url: z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine(safeOptionalUrl, "链接必须是有效的 http(s)、mailto 或站内路径"),
  placeholder: z.boolean().default(false),
  enabled: z.boolean().default(true),
});

export type SocialLinkItem = z.infer<typeof socialLinkSchema>;

export function isPublishedSocialLink({ enabled, placeholder, url }: SocialLinkItem): boolean {
  const target = url.trim();
  return enabled && !placeholder && target !== "" && target !== "#";
}

export const voiceItemSchema = z.object({
  id: z.string().min(1).max(60),
  company: z.string().trim().min(1).max(80),
  author: z.string().trim().min(1).max(80),
  roleZh: z.string().trim().max(100).default(""),
  roleEn: z.string().trim().max(100).default(""),
  quoteZh: z.string().trim().min(1).max(600),
  quoteEn: z.string().trim().min(1).max(600),
  enabled: z.boolean().default(true),
});

export type VoiceItem = z.infer<typeof voiceItemSchema>;

export const modulesSchema = z.object({
  heroVisual: z.boolean().default(true),
  marquee: z.boolean().default(true),
  products: z.boolean().default(true),
  blog: z.boolean().default(true),
  services: z.boolean().default(true),
  process: z.boolean().default(true),
  lab: z.boolean().default(true),
  voices: z.boolean().default(false),
  faq: z.boolean().default(true),
  socials: z.boolean().default(true),
  newsletter: z.boolean().default(true),
  contact: z.boolean().default(true),
  about: z.boolean().default(true),
  footer: z.boolean().default(true),
});

export type ModuleVisibility = z.infer<typeof modulesSchema>;

export const SCROLL_FEEL_IDS = ["silk", "balanced", "crisp"] as const;
export type ScrollFeelId = (typeof SCROLL_FEEL_IDS)[number];

export const SCROLL_FEEL_PRESETS: Record<
  ScrollFeelId,
  {
    lerp: number;
    wheelMultiplier: number;
    scrubFactor: number;
    labelZh: string;
    labelEn: string;
    descZh: string;
  }
> = {
  silk: {
    lerp: 0.068,
    wheelMultiplier: 0.62,
    scrubFactor: 1.15,
    labelZh: "Silk · 丝绒厚重",
    labelEn: "Silk (Heavy)",
    descZh: "lerp 0.068 · 步幅 0.62× · 约 1.05s 细腻尾迹，画册沉浸感最强",
  },
  balanced: {
    lerp: 0.078,
    wheelMultiplier: 0.76,
    scrubFactor: 0.9,
    labelZh: "Balanced · 平衡推荐（默认）",
    labelEn: "Balanced",
    descZh: "lerp 0.078 · 步幅 0.76× · 约 0.88s 丝滑阻尼，兼顾沉浸与阅读效率",
  },
  crisp: {
    lerp: 0.095,
    wheelMultiplier: 0.95,
    scrubFactor: 0.65,
    labelZh: "Crisp · 利落疾速",
    labelEn: "Crisp (Fast)",
    descZh: "lerp 0.095 · 步幅 0.95× · 约 0.74s 快速落位，适合长页面浏览",
  },
};

export const siteThemeSchema = z.object({
  preset: z.enum(THEME_PRESET_IDS).default("signal-orange"),
  mode: z.enum(["editorial", "light", "dark"]).default("editorial"),
  surface: z.enum(["dotted", "grain", "clean"]).default("dotted"),
  scrollFeel: z.enum(SCROLL_FEEL_IDS).default("balanced"),
  // Rolling-digit intro loader, once per browser session.
  enableIntroCurtain: z.boolean().default(true),
  useCustomAccent: z.boolean().default(false),
  customAccent: z
    .string()
    .regex(HEX_COLOR_RE, "请输入合法的十六进制颜色，例如 #FF4D1A")
    .default("#FF4D1A"),
  allowVisitorThemeToggle: z.boolean().default(true),
  enableSoundToggle: z.boolean().default(true),
});

export type SiteThemeConfig = z.infer<typeof siteThemeSchema>;

export const siteProfileSchema = z.object({
  brandZh: z.string().trim().min(1).max(80).default("独立极客"),
  brandEn: z.string().trim().min(1).max(80).default("indiegeeker"),
  heroEyebrowZh: z
    .string()
    .trim()
    .max(120)
    .default("全栈工程 · 独立产品 · 技术写作"),
  heroEyebrowEn: z
    .string()
    .trim()
    .max(120)
    .default("FULL-STACK ENGINEERING · PRODUCTS · WRITING"),
  heroTitleZh: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .default("把复杂想法，\n打磨成可靠的数字产品。"),
  heroTitleEn: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .default("Building sharp,\nreliable digital products."),
  heroSummaryZh: z
    .string()
    .trim()
    .max(400)
    .default(
      "独立全栈开发者与产品创作者。这里集中呈现我的作品集与长期技术写作；同时开放全栈开发、软件定制、技术顾问与远程岗位合作。",
    ),
  heroSummaryEn: z
    .string()
    .trim()
    .max(400)
    .default(
      "Independent full-stack engineer and product maker. Showcasing selected work and engineering essays — available for full-stack builds, custom software, advisory, and remote roles.",
    ),
  availabilityEnabled: z.boolean().default(true),
  availabilityZh: z
    .string()
    .trim()
    .max(100)
    .default("开放合作与远程机会"),
  availabilityEn: z
    .string()
    .trim()
    .max(100)
    .default("Available for projects & remote roles"),
  locationZh: z.string().trim().max(80).default("UTC+8"),
  locationEn: z.string().trim().max(80).default("UTC+8"),
  timezone: z.string().trim().max(60).default("Asia/Shanghai"),
  email: z.string().trim().email("请输入有效的邮箱地址").max(120).default("indiegeeker@gmail.com"),
  wechatId: z.string().trim().max(80).default(""),
  bookingUrl: z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine(safeOptionalUrl, "预约链接格式无效"),
  resumeUrl: z
    .string()
    .trim()
    .max(500)
    .default("")
    .refine(safeOptionalUrl, "简历链接格式无效"),
  responseSlaZh: z.string().trim().max(120).default("通常在 24 小时内回复"),
  responseSlaEn: z.string().trim().max(120).default("Usually replies within 24 hours"),
  footerHeadlineZh: z
    .string()
    .trim()
    .max(160)
    .default("有新项目或远程机会？\n一起聊聊。"),
  footerHeadlineEn: z
    .string()
    .trim()
    .max(160)
    .default("Have a project or role?\nLet’s talk."),
  footerWordmark: z.string().trim().max(40).default("INDIEGEEKER"),
  icpEnabled: z.boolean().default(false),
  icpZhOnly: z.boolean().default(true),
  icpSubjectNumber: z.string().trim().max(80).default(""),
  icpServiceNumber: z.string().trim().max(80).default(""),
  icpUrl: z
    .string()
    .trim()
    .max(500)
    .default("https://beian.miit.gov.cn/")
    .refine(safeOptionalUrl, "备案查询链接格式无效"),
  personalComplianceMode: z.boolean().default(false),
});

export type SiteProfileConfig = z.infer<typeof siteProfileSchema>;

export interface IcpEntry {
  kind: "subject" | "service";
  labelZh: string;
  labelEn: string;
  number: string;
}

/** Active ICP filing entries (subject + service) to render for the given locale. */
export function getVisibleIcpEntries(
  profile: Pick<
    SiteProfileConfig,
    "icpEnabled" | "icpZhOnly" | "icpSubjectNumber" | "icpServiceNumber"
  > & { personalComplianceMode?: boolean },
  locale: string,
): IcpEntry[] {
  if (!profile.icpEnabled) return [];
  if (
    !profile.personalComplianceMode &&
    profile.icpZhOnly &&
    locale !== "zh-CN" &&
    locale !== "zh"
  ) {
    return [];
  }
  const entries: IcpEntry[] = [];
  const subject = profile.icpSubjectNumber.trim();
  const service = profile.icpServiceNumber.trim();
  if (subject) {
    entries.push({
      kind: "subject",
      labelZh: "主体备案号",
      labelEn: "Subject ICP",
      number: subject,
    });
  }
  if (service) {
    entries.push({
      kind: "service",
      labelZh: "服务备案号",
      labelEn: "Service ICP",
      number: service,
    });
  }
  return entries;
}

/** Whether at least one domain ICP filing number should be displayed for the given locale. */
export function shouldShowIcp(
  profile: Pick<
    SiteProfileConfig,
    "icpEnabled" | "icpZhOnly" | "icpSubjectNumber" | "icpServiceNumber"
  > & { personalComplianceMode?: boolean },
  locale: string,
): boolean {
  return getVisibleIcpEntries(profile, locale).length > 0;
}

/** Normalized target URL for the ICP filing link, or null when unlinked. */
export function resolveIcpHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed || trimmed === "#") return null;
  return trimmed;
}

/** First-screen (hero) copy, portrait and SEO lines. Defaults equal the previous hard-coded text. */
const shortText = (max: number) => z.string().trim().max(max);

export const heroShowcaseCardSchema = z.object({
  id: z.string().min(1).max(60),
  titleZh: z.string().trim().min(1, "卡片标题不能为空").max(60),
  titleEn: z.string().trim().min(1, "Card title is required").max(60),
  subtitleZh: shortText(140).default(""),
  subtitleEn: shortText(140).default(""),
  tag: shortText(24).default(""),
});

export type HeroShowcaseCard = z.infer<typeof heroShowcaseCardSchema>;

export const marqueeTokenSchema = z.object({
  label: z.string().trim().min(1, "跑马灯关键词不能为空").max(40),
  accent: z.boolean().default(false),
});

export type MarqueeToken = z.infer<typeof marqueeTokenSchema>;

const typewriterWords = z
  .array(z.string().trim().min(1).max(40))
  .min(1, "打字机至少需要一个词组")
  .max(8, "打字机最多 8 个词组");

export const DEFAULT_SHOWCASE_CARDS: HeroShowcaseCard[] = [
  {
    id: "craft-fullstack",
    titleZh: "全栈产品工程",
    titleEn: "Full-Stack Architecture",
    subtitleZh: "TypeScript · Astro / React · Node · SQLite / Postgres",
    subtitleEn: "TypeScript · Astro / React · Node · SQLite / Postgres",
    tag: "01 / SYSTEM",
  },
  {
    id: "craft-motion",
    titleZh: "交互与动效系统",
    titleEn: "Motion & Interface Craft",
    subtitleZh: "Lenis 指数阻尼 · GSAP Scrub · WebGL · 60fps 降级",
    subtitleEn: "Lenis lerp · GSAP Scrub · WebGL · Reduced-motion safe",
    tag: "02 / MOTION",
  },
  {
    id: "craft-custom",
    titleZh: "软件定制与 AI 工作流",
    titleEn: "Custom Software & AI",
    subtitleZh: "私有化后台 · 业务自动化 · 完整源码交付",
    subtitleEn: "Self-hosted CMS · Workflow automation · Clean IP handover",
    tag: "03 / SHIP",
  },
  {
    id: "craft-writing",
    titleZh: "工程写作与笔记",
    titleEn: "Engineering Notes",
    subtitleZh: "架构取舍 · 性能调优 · 产品复盘",
    subtitleEn: "Architecture trade-offs · Performance · Post-mortems",
    tag: "04 / WRITE",
  },
];

export const DEFAULT_MARQUEE: MarqueeToken[] = [
  { label: "FULL-STACK", accent: false },
  { label: "TYPESCRIPT", accent: false },
  { label: "ASTRO · NEXT.JS · REACT", accent: true },
  { label: "CUSTOM SOFTWARE", accent: false },
  { label: "DESIGN ENGINEERING", accent: false },
  { label: "GSAP · WEBGL · MOTION", accent: true },
  { label: "TECHNICAL ADVISORY", accent: false },
  { label: "NODE · SQLITE · POSTGRES", accent: false },
  { label: "REMOTE READY", accent: true },
  { label: "BUILD IN PUBLIC", accent: false },
];

export const siteHeroSchema = z.object({
  // Portrait shown on the first screen (site asset id, served at /media/<id>).
  photoId: z.string().uuid().nullable().default(null),
  showPhoto: z.boolean().default(true),
  roleZh: shortText(100).default("独立全栈开发者 / 产品创作者"),
  roleEn: shortText(100).default("Independent Full-Stack Engineer & Product Maker"),

  typewriterPrefixZh: shortText(40).default("我设计并交付"),
  typewriterPrefixEn: shortText(40).default("I design & ship"),
  typewriterWordsZh: typewriterWords.default([
    "开发者工具",
    "SaaS 产品",
    "有动效的网站",
    "AI 工作流",
    "定制后台系统",
  ]),
  typewriterWordsEn: typewriterWords.default([
    "developer tools",
    "SaaS products",
    "motion-rich websites",
    "AI workflows",
    "custom back offices",
  ]),

  ctaWorkZh: shortText(40).default("浏览作品集 →"),
  ctaWorkEn: shortText(40).default("Explore work →"),
  ctaBlogZh: shortText(40).default("阅读文章"),
  ctaBlogEn: shortText(40).default("Read writing"),
  ctaContactZh: shortText(60).default("咨询合作或远程岗位"),
  ctaContactEn: shortText(60).default("Discuss a project or role"),

  servicesLineZh: shortText(120).default("全栈开发 · 软件定制 · 技术顾问 · 远程岗位"),
  servicesLineEn: shortText(120).default("FULL-STACK · CUSTOM SOFTWARE · ADVISORY · REMOTE"),

  showcaseCards: z
    .array(heroShowcaseCardSchema)
    .min(1, "至少保留一张展示卡片")
    .max(4, "最多 4 张展示卡片")
    .default(DEFAULT_SHOWCASE_CARDS),
  marquee: z
    .array(marqueeTokenSchema)
    .min(1, "跑马灯至少需要一个关键词")
    .max(20, "跑马灯最多 20 个关键词")
    .default(DEFAULT_MARQUEE),

  // "{brand}" is replaced with the brand name for the current language.
  seoTitleZh: shortText(140).default("{brand} — 作品集、技术博客与全栈工程"),
  seoTitleEn: shortText(140).default("{brand} — Portfolio, Writing & Full-Stack Engineering"),
  seoKeywordsZh: shortText(300).default("{brand},作品集,个人博客,全栈开发,软件定制,技术顾问,远程开发"),
  seoKeywordsEn: shortText(300).default(
    "{brand},portfolio,engineering blog,full-stack developer,custom software,technical advisory,remote engineer",
  ),
});

export type SiteHeroConfig = z.infer<typeof siteHeroSchema>;

/** Replace the {brand} token used in SEO fields. */
export function withBrand(template: string, brand: string): string {
  return template.replace(/\{brand\}/g, brand).trim();
}

/** About page (/about) copy, lists and portrait. Defaults equal the previous hard-coded page. */
export const aboutPrincipleSchema = z.object({
  id: z.string().min(1).max(60),
  titleZh: z.string().trim().min(1, "原则标题不能为空").max(60),
  titleEn: z.string().trim().min(1, "Principle title is required").max(60),
  descZh: shortText(400).default(""),
  descEn: shortText(400).default(""),
});

export const aboutNowItemSchema = z.object({
  id: z.string().min(1).max(60),
  zh: z.string().trim().min(1, "近期专注条目不能为空").max(160),
  en: z.string().trim().min(1, "Now item is required").max(160),
});

export const aboutStackGroupSchema = z.object({
  id: z.string().min(1).max(60),
  labelZh: z.string().trim().min(1, "分组名称不能为空").max(40),
  labelEn: z.string().trim().min(1, "Group label is required").max(40),
  items: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
});

export type AboutPrinciple = z.infer<typeof aboutPrincipleSchema>;
export type AboutNowItem = z.infer<typeof aboutNowItemSchema>;
export type AboutStackGroup = z.infer<typeof aboutStackGroupSchema>;

export const DEFAULT_ABOUT_PRINCIPLES: AboutPrinciple[] = [
  {
    id: "clarity",
    titleZh: "清晰胜过炫技",
    titleEn: "Clarity over noise",
    descZh: "动效与架构都服务于信息传达和业务结果，去掉不必要的复杂度，让产品快速、直观、耐用。",
    descEn: "Motion and architecture both serve comprehension and real outcomes — cutting bloat so software stays fast, obvious, and durable.",
  },
  {
    id: "ownership",
    titleZh: "端到端的所有权",
    titleEn: "End-to-end ownership",
    descZh: "从需求拆解、界面微交互、数据库建模到 Docker 部署与线上排障，不把问题丢给“下一个环节”。",
    descEn: "From discovery, UI micro-interactions, and schema design to Docker deployment and debugging — full responsibility through launch.",
  },
  {
    id: "writing",
    titleZh: "书面沟通与公开写作",
    titleEn: "Writing & async rigor",
    descZh: "相信清晰的文档与技术写作是远程协作和长期积累的杠杆，所有关键权衡都留有记录。",
    descEn: "Clear written specs and essays compound over time and make distributed async collaboration effortless.",
  },
];

export const DEFAULT_ABOUT_NOW: AboutNowItem[] = [
  {
    id: "now-products",
    zh: "持续打磨个人独立产品与开源工具",
    en: "Shipping independent software products & open-source tools",
  },
  {
    id: "now-writing",
    zh: "更新全栈工程、交互动效与 AI 工作流实战文章",
    en: "Writing deep dives on full-stack craft, motion, and AI workflows",
  },
  {
    id: "now-open",
    zh: "开放精选的全栈开发、软件定制、技术顾问与远程岗位",
    en: "Open to select full-stack contracts, advisory & remote roles",
  },
];

export const DEFAULT_ABOUT_STACK: AboutStackGroup[] = [
  {
    id: "frontend",
    labelZh: "前端与交互",
    labelEn: "Frontend & Craft",
    items: ["TypeScript", "React 19", "Astro", "Next.js", "Tailwind CSS", "GSAP", "Lenis", "Three.js / WebGL", "HTML & A11y"],
  },
  {
    id: "backend",
    labelZh: "后端与数据",
    labelEn: "Backend & Data",
    items: ["Node.js", "Go / Python", "PostgreSQL", "SQLite", "Redis", "REST / GraphQL", "Auth & Security", "Markdown / MDX"],
  },
  {
    id: "infra",
    labelZh: "工程与交付",
    labelEn: "Infra & Delivery",
    items: ["Docker", "Nginx", "Linux", "GitHub Actions", "Playwright E2E", "AI / LLM Workflows", "Performance & SEO"],
  },
];

export const siteAboutSchema = z.object({
  // Portrait: a dedicated upload, else the first-screen photo, else /assets/author.jpg.
  photoId: z.string().uuid().nullable().default(null),
  useHeroPhoto: z.boolean().default(true),

  eyebrowZh: shortText(60).default("关于 · PROFILE"),
  eyebrowEn: shortText(60).default("ABOUT · PROFILE"),
  titleZh: z.string().trim().min(1, "关于页标题不能为空").max(120).default("一个人，完整交付好产品"),
  titleEn: z.string().trim().min(1, "About title is required").max(120).default("Design-minded engineering"),
  introZh: shortText(400).default(
    "独立全栈开发者与产品创作者。专注 Web 应用、软件定制、交互体验打磨与长期技术写作。",
  ),
  introEn: shortText(400).default(
    "Independent full-stack engineer and product maker. Focused on reliable web apps, custom software, refined interaction craft, and long-form technical writing.",
  ),

  // Long text: blank line = new paragraph, **text** = bold, {brand}/{brandZh}/{brandEn} = brand names.
  backgroundLabelZh: shortText(40).default("背景与方向"),
  backgroundLabelEn: shortText(40).default("BACKGROUND"),
  backgroundZh: shortText(3000).default(
    "你好，我是 **{brandZh}（{brandEn}）**。我长期同时游走于**产品设计**与**全栈工程**之间，习惯把一个模糊的问题拆解为清晰的信息架构、克制流畅的交互界面和稳定可维护的代码库。\n\n这个网站主要承担两个角色：一方面是我的**作品集与长期博客**，记录独立产品发布、架构实践与踩坑复盘；另一方面也是我的对外合作窗口——我承接**全栈开发、软件定制与技术顾问**服务，同时欢迎注重工程文化与异步协作的**远程岗位**机会。",
  ),
  backgroundEn: shortText(3000).default(
    "Hi, I’m **{brandEn}**. I work at the intersection of **product design** and **full-stack engineering**, turning ambiguous ideas into clear information architecture, crisp interactive interfaces, and maintainable production codebases.\n\nThis site serves two purposes: a living **portfolio and writing archive** documenting builds and architectural trade-offs, and a direct home for **full-stack development, custom software, technical advisory, and remote engineering roles**.",
  ),
  ctaContactZh: shortText(40).default("发起合作 / 远程沟通 →"),
  ctaContactEn: shortText(40).default("Get in touch →"),
  showEmailButton: z.boolean().default(true),
  resumeLabelZh: shortText(40).default("下载简历 PDF ↗"),
  resumeLabelEn: shortText(40).default("Download CV ↗"),

  showStats: z.boolean().default(true),
  statWorkZh: shortText(30).default("已发布作品"),
  statWorkEn: shortText(30).default("PUBLISHED WORK"),
  statPostsZh: shortText(30).default("技术文章"),
  statPostsEn: shortText(30).default("ARTICLES"),

  nowLabelZh: shortText(60).default("近期专注 · NOW"),
  nowLabelEn: shortText(60).default("WHAT I’M DOING NOW"),
  nowItems: z.array(aboutNowItemSchema).max(8, "近期专注最多 8 条").default(DEFAULT_ABOUT_NOW),

  principlesLabelZh: shortText(40).default("工作原则"),
  principlesLabelEn: shortText(40).default("PRINCIPLES"),
  principlesTitleZh: shortText(80).default("我如何写代码与做产品"),
  principlesTitleEn: shortText(80).default("How I approach craft"),
  principles: z.array(aboutPrincipleSchema).max(6, "工作原则最多 6 条").default(DEFAULT_ABOUT_PRINCIPLES),

  stackLabelZh: shortText(60).default("技术栈与工具 · STACK"),
  stackLabelEn: shortText(60).default("STACK & TOOLKIT"),
  stackTitleZh: shortText(80).default("常用技术体系"),
  stackTitleEn: shortText(80).default("Tools I ship with"),
  stackGroups: z.array(aboutStackGroupSchema).max(6, "技术栈最多 6 组").default(DEFAULT_ABOUT_STACK),

  seoTitleZh: shortText(140).default("关于 {brand}"),
  seoTitleEn: shortText(140).default("About {brand}"),
  seoDescriptionZh: shortText(300).default(
    "独立全栈开发者与产品创作者的个人简介、工程原则、常用技术栈与合作方式。",
  ),
  seoDescriptionEn: shortText(300).default(
    "Background, engineering principles, tech stack, and collaboration approach of an independent full-stack developer.",
  ),
});

export type SiteAboutConfig = z.infer<typeof siteAboutSchema>;

/** Portrait URL for the About page: own upload → first-screen photo → bundled default. */
export function aboutPhotoId(settings: { about: SiteAboutConfig; hero: SiteHeroConfig }): string | null {
  return settings.about.photoId ?? (settings.about.useHeroPhoto ? settings.hero.photoId : null);
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Tiny, safe formatter for admin-written long text: HTML is escaped first, then
 * blank lines become paragraphs, single newlines <br>, and **x** <strong>.
 */
export function renderRichText(text: string, tokens: Record<string, string> = {}): string[] {
  const filled = Object.entries(tokens).reduce(
    (acc, [key, value]) => acc.split(`{${key}}`).join(value),
    text,
  );
  return filled
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) =>
      escapeHtml(p)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br />"),
    );
}

export const siteSettingsSchema = z.object({
  theme: siteThemeSchema.default({}),
  modules: modulesSchema.default({}),
  profile: siteProfileSchema.default({}),
  hero: siteHeroSchema.default({}),
  about: siteAboutSchema.default({}),
  socials: z.array(socialLinkSchema).max(20).default([]),
  voices: z.array(voiceItemSchema).max(16).default([]),
});

export type SiteSettings = z.infer<typeof siteSettingsSchema>;

export const DEFAULT_SOCIALS: SocialLinkItem[] = [
  {
    id: "github",
    platform: "github",
    nameZh: "GitHub",
    nameEn: "GitHub",
    handle: "@indie-geeker",
    descriptionZh: "开源项目、工程实验与代码仓库。",
    descriptionEn: "Open-source tools, experiments, and repositories.",
    url: "https://github.com/indie-geeker",
    placeholder: false,
    enabled: true,
  },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  theme: siteThemeSchema.parse({}),
  modules: modulesSchema.parse({}),
  profile: siteProfileSchema.parse({}),
  hero: siteHeroSchema.parse({}),
  about: siteAboutSchema.parse({}),
  socials: DEFAULT_SOCIALS,
  voices: [],
};

/** Modules forcibly disabled when personal ICP compliance mode is active. */
export const COMPLIANCE_HIDDEN_MODULES: readonly (keyof ModuleVisibility)[] = [
  "services",
  "process",
  "voices",
  "faq",
  "contact",
  "newsletter",
  "lab",
  "about",
] as const;

const COMPLIANCE_SHOWCASE_CARDS: HeroShowcaseCard[] = [
  {
    id: "craft-fullstack",
    titleZh: "全栈工程实践",
    titleEn: "Full-Stack Engineering",
    subtitleZh: "TypeScript · Astro / React · Node · SQLite / Postgres",
    subtitleEn: "TypeScript · Astro / React · Node · SQLite / Postgres",
    tag: "01 / SYSTEM",
  },
  {
    id: "craft-motion",
    titleZh: "交互与动效探索",
    titleEn: "Motion & Interface Craft",
    subtitleZh: "Lenis 指数阻尼 · GSAP Scrub · WebGL · 60fps 降级",
    subtitleEn: "Lenis lerp · GSAP Scrub · WebGL · Reduced-motion safe",
    tag: "02 / MOTION",
  },
  {
    id: "craft-custom",
    titleZh: "开源工具与效率脚本",
    titleEn: "Open-Source & Utilities",
    subtitleZh: "个人效率工具 · 工作流自动化 · 技术实践归档",
    subtitleEn: "CLI utilities · Workflow automation · Personal builds",
    tag: "03 / BUILD",
  },
  {
    id: "craft-writing",
    titleZh: "工程写作与笔记",
    titleEn: "Engineering Notes",
    subtitleZh: "架构取舍 · 性能调优 · 学习复盘",
    subtitleEn: "Architecture trade-offs · Performance · Study notes",
    tag: "04 / WRITE",
  },
];

const COMPLIANCE_MARQUEE: MarqueeToken[] = [
  { label: "FULL-STACK", accent: false },
  { label: "TYPESCRIPT", accent: false },
  { label: "ASTRO · NEXT.JS · REACT", accent: true },
  { label: "OPEN SOURCE", accent: false },
  { label: "DESIGN ENGINEERING", accent: false },
  { label: "GSAP · WEBGL · MOTION", accent: true },
  { label: "ENGINEERING NOTES", accent: false },
  { label: "NODE · SQLITE · POSTGRES", accent: false },
  { label: "PERSONAL ARCHIVE", accent: true },
  { label: "BUILD IN PUBLIC", accent: false },
];

const COMMERCIAL_MARQUEE_RE = /CUSTOM SOFTWARE|TECHNICAL ADVISORY|REMOTE READY|CONSULTING|FREELANCE|接单|定制|顾问|外包/i;

/**
 * Produces a non-commercial public settings view for China personal ICP filing:
 * keeps Home + Blog + pure-showcase Work, forcibly hides all commercial/interactive
 * modules, replaces untouched commercial defaults, and ensures ICP displays on all locales.
 * Stored settings in SQLite remain untouched so disabling compliance restores them cleanly.
 */
export function applyPersonalCompliance(
  input: SiteSettings,
  forceActive = false,
): SiteSettings {
  const active = forceActive || input.profile.personalComplianceMode;
  if (!active) return input;

  const next = structuredClone(input);
  const def = DEFAULT_SITE_SETTINGS;

  next.profile.personalComplianceMode = true;
  next.profile.availabilityEnabled = false;
  next.profile.icpZhOnly = false;
  next.profile.bookingUrl = "";
  next.profile.wechatId = "";
  next.profile.resumeUrl = "";

  for (const key of COMPLIANCE_HIDDEN_MODULES) {
    next.modules[key] = false;
  }

  if (next.profile.heroSummaryZh === def.profile.heroSummaryZh) {
    next.profile.heroSummaryZh =
      "记录个人软件工程实践、技术学习笔记与独立作品归档，仅作个人经验总结与静态展示。";
  }
  if (next.profile.heroSummaryEn === def.profile.heroSummaryEn) {
    next.profile.heroSummaryEn =
      "Personal software engineering notes, technical writing, and independent project showcase for learning and archival.";
  }
  if (next.profile.footerHeadlineZh === def.profile.footerHeadlineZh) {
    next.profile.footerHeadlineZh = "记录思考，\n沉淀作品与笔记。";
  }
  if (next.profile.footerHeadlineEn === def.profile.footerHeadlineEn) {
    next.profile.footerHeadlineEn = "Notes, code,\nand personal builds.";
  }

  if (next.hero.typewriterPrefixZh === def.hero.typewriterPrefixZh) {
    next.hero.typewriterPrefixZh = "我记录与打磨";
  }
  if (next.hero.typewriterPrefixEn === def.hero.typewriterPrefixEn) {
    next.hero.typewriterPrefixEn = "I explore & build";
  }
  if (
    JSON.stringify(next.hero.typewriterWordsZh) ===
    JSON.stringify(def.hero.typewriterWordsZh)
  ) {
    next.hero.typewriterWordsZh = [
      "个人工具",
      "开源项目",
      "交互界面",
      "技术笔记",
      "工程实践",
    ];
  }
  if (
    JSON.stringify(next.hero.typewriterWordsEn) ===
    JSON.stringify(def.hero.typewriterWordsEn)
  ) {
    next.hero.typewriterWordsEn = [
      "personal tools",
      "open-source apps",
      "interactive UI",
      "tech notes",
      "engineering logs",
    ];
  }
  if (
    JSON.stringify(next.hero.showcaseCards) ===
    JSON.stringify(def.hero.showcaseCards)
  ) {
    next.hero.showcaseCards = structuredClone(COMPLIANCE_SHOWCASE_CARDS);
  }
  if (JSON.stringify(next.hero.marquee) === JSON.stringify(def.hero.marquee)) {
    next.hero.marquee = structuredClone(COMPLIANCE_MARQUEE);
  } else {
    const filtered = next.hero.marquee.filter(
      (item) => !COMMERCIAL_MARQUEE_RE.test(item.label),
    );
    if (filtered.length > 0) next.hero.marquee = filtered;
  }

  if (next.hero.seoTitleZh === def.hero.seoTitleZh) {
    next.hero.seoTitleZh = "{brand} — 个人技术博客与作品展示";
  }
  if (next.hero.seoTitleEn === def.hero.seoTitleEn) {
    next.hero.seoTitleEn = "{brand} — Personal Tech Notes & Projects";
  }
  if (next.hero.seoKeywordsZh === def.hero.seoKeywordsZh) {
    next.hero.seoKeywordsZh = "{brand},个人博客,技术笔记,作品展示,编程学习";
  }
  if (next.hero.seoKeywordsEn === def.hero.seoKeywordsEn) {
    next.hero.seoKeywordsEn = "{brand},personal blog,engineering notes,projects,programming";
  }
  next.hero.servicesLineZh = "";
  next.hero.servicesLineEn = "";

  return next;
}

export function getPreset(id: ThemePresetId): ThemePreset {
  return (
    THEME_PRESETS.find((preset) => preset.id === id) ?? THEME_PRESETS[0]
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Ensures custom accent color stays readable as text on light paper surfaces
 * and crisp against dark ink surfaces.
 */
export function resolveThemeTokens(theme: SiteThemeConfig) {
  const preset = getPreset(theme.preset);
  if (!theme.useCustomAccent || !HEX_COLOR_RE.test(theme.customAccent)) {
    const [ar, ag, ab] = hexToRgb(preset.accent);
    const [lr, lg, lb] = hexToRgb(preset.accentLight);
    return {
      ...preset,
      accentRgb: `${ar}, ${ag}, ${ab}`,
      accentLightRgb: `${lr}, ${lg}, ${lb}`,
    };
  }

  const base = theme.customAccent.toUpperCase();
  const [r, g, b] = hexToRgb(base);

  // Darken for light-background text if contrast against paper < 4.5
  let accentLight = base;
  let factor = 0.92;
  while (contrastRatio(accentLight, preset.paper) < 4.6 && factor > 0.2) {
    accentLight = rgbToHex(r * factor, g * factor, b * factor);
    factor -= 0.08;
  }

  // Lighten for dark-background highlights if contrast against dark < 4.5
  let accentDark = base;
  let mix = 0.12;
  while (contrastRatio(accentDark, preset.dark) < 4.6 && mix <= 0.85) {
    accentDark = rgbToHex(
      r + (255 - r) * mix,
      g + (255 - g) * mix,
      b + (255 - b) * mix,
    );
    mix += 0.1;
  }

  const lum = relativeLuminance(accentDark);
  const accentOn = lum > 0.42 ? "#0A0B0F" : "#FFFFFF";
  const [ar, ag, ab] = hexToRgb(accentDark);
  const [lr, lg, lb] = hexToRgb(accentLight);

  return {
    ...preset,
    accent: accentDark,
    accentLight,
    accentOn,
    accentRgb: `${ar}, ${ag}, ${ab}`,
    accentLightRgb: `${lr}, ${lg}, ${lb}`,
  };
}

export const MODULE_META: readonly {
  key: keyof ModuleVisibility;
  labelZh: string;
  descZh: string;
  group: "content" | "home" | "conversion";
}[] = [
  {
    key: "products",
    labelZh: "作品集 / 产品板块",
    descZh: "控制首页精选作品展示、顶部/底部导航入口与列表页可见性。",
    group: "content",
  },
  {
    key: "blog",
    labelZh: "文章 / 博客板块",
    descZh: "控制首页精选文章展示、顶部/底部导航入口与博客列表可见性。",
    group: "content",
  },
  {
    key: "lab",
    labelZh: "创意实验室 (/lab)",
    descZh: "展示交互实验、微动效与开源 Demo，提升社交分享曝光。",
    group: "content",
  },
  {
    key: "about",
    labelZh: "关于我 (/about)",
    descZh: "个人背景、技术栈、工作原则与 Now 动态页面。",
    group: "content",
  },
  {
    key: "heroVisual",
    labelZh: "首屏交互视觉舞台",
    descZh: "Hero 右侧/背景的 3D 视差卡片与 WebGL 线框网格。",
    group: "home",
  },
  {
    key: "marquee",
    labelZh: "能力关键词跑马灯",
    descZh: "Hero 下方的双轨/横向动态滚动能力标签条。",
    group: "home",
  },
  {
    key: "services",
    labelZh: "服务与合作方向",
    descZh: "展示全栈开发、软件定制、技术顾问与远程岗位（不展示价格）。",
    group: "conversion",
  },
  {
    key: "process",
    labelZh: "合作流程交互刻度盘",
    descZh: "01–05 交互式轨道流程步骤，建立专业可控的交付信任感。",
    group: "home",
  },
  {
    key: "footer",
    labelZh: "全站深色页脚",
    descZh: "控制全站底部的深色页脚区域（含返回顶部、合作宣言、快捷导航、时钟、版权控制栏与巨幅字标；关闭后页脚订阅卡片一并隐藏）。",
    group: "home",
  },
  {
    key: "voices",
    labelZh: "客户评价 / 合作背书",
    descZh: "需在下方添加真实评价条目后开启；无条目时首页自动隐藏。",
    group: "conversion",
  },
  {
    key: "faq",
    labelZh: "常见问题 (FAQ)",
    descZh: "吸附式双栏手风琴，提前解答周期、沟通、源码归属等顾虑。",
    group: "conversion",
  },
  {
    key: "socials",
    labelZh: "社交媒体渠道",
    descZh: "在首页与页脚展示下方已启用的社交平台链接。",
    group: "conversion",
  },
  {
    key: "newsletter",
    labelZh: "邮件订阅卡片",
    descZh: "在深色页脚上方展示文章更新订阅表单，名单保存在后台。",
    group: "conversion",
  },
  {
    key: "contact",
    labelZh: "合作咨询与表单 (/contact)",
    descZh: "控制 4 步结构化询盘页、导航 CTA 按钮与全局快捷咨询弹窗。",
    group: "conversion",
  },
];
