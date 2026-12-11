import { config } from "./config";
import type { InquiryRecord } from "./leads";

/**
 * New-inquiry notifications. Configured only through environment variables, so
 * destinations can't be changed (or pointed at internal hosts) from the admin UI:
 *
 *   NOTIFY_WEBHOOK_URL   one or more URLs, comma-separated. Feishu/Lark, WeCom
 *                        (企业微信), DingTalk, Slack and Discord bot URLs get their
 *                        native message format; any other URL gets generic JSON.
 *   RESEND_API_KEY       send an email through Resend (https://resend.com) …
 *   NOTIFY_EMAIL_TO      … to this address (comma-separated for several)
 *   NOTIFY_EMAIL_FROM    optional sender, default "Portfolio <onboarding@resend.dev>"
 *
 * Delivery never blocks or fails the visitor's form submission.
 */

const SCOPE_LABELS: Record<string, string> = {
  fullstack: "全栈开发",
  "custom-software": "软件定制",
  advisory: "技术顾问",
  "remote-role": "远程岗位",
  website: "官网 / 展示站",
  other: "其他合作",
};

type WebhookKind = "feishu" | "wecom" | "dingtalk" | "slack" | "discord" | "generic";

export interface ChannelResult {
  channel: string;
  ok: boolean;
  detail?: string;
}

const env = (key: string) => (process.env[key] || "").trim();
const list = (value: string) =>
  value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function webhookKind(url: URL): WebhookKind {
  const host = url.hostname;
  if (host.endsWith("feishu.cn") || host.endsWith("larksuite.com")) return "feishu";
  if (host === "qyapi.weixin.qq.com") return "wecom";
  if (host === "oapi.dingtalk.com") return "dingtalk";
  if (host === "hooks.slack.com") return "slack";
  if ((host === "discord.com" || host === "discordapp.com") && url.pathname.startsWith("/api/webhooks")) return "discord";
  return "generic";
}

const KIND_LABELS: Record<WebhookKind, string> = {
  feishu: "飞书",
  wecom: "企业微信",
  dingtalk: "钉钉",
  slack: "Slack",
  discord: "Discord",
  generic: "Webhook",
};

function webhookTargets(): { url: URL; kind: WebhookKind }[] {
  return list(env("NOTIFY_WEBHOOK_URL")).flatMap((raw) => {
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" && url.protocol !== "http:") return [];
      return [{ url, kind: webhookKind(url) }];
    } catch {
      console.warn("[notify] ignoring invalid NOTIFY_WEBHOOK_URL entry");
      return [];
    }
  });
}

function emailConfig() {
  const apiKey = env("RESEND_API_KEY");
  const to = list(env("NOTIFY_EMAIL_TO"));
  if (!apiKey || !to.length) return null;
  return { apiKey, to, from: env("NOTIFY_EMAIL_FROM") || "Portfolio <onboarding@resend.dev>" };
}

/** Human-readable list of configured channels, for the admin UI. Never exposes secrets. */
export function notificationChannels(): string[] {
  const labels = webhookTargets().map((t) => KIND_LABELS[t.kind]);
  const mail = emailConfig();
  if (mail) labels.push(`邮件 → ${mail.to.map(maskEmail).join(", ")}`);
  return labels;
}

function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 2)}***@${domain}`;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function describe(inquiry: InquiryRecord) {
  let origin = "";
  try {
    origin = config().origin;
  } catch {
    origin = "";
  }
  const adminUrl = `${origin}/admin/leads?id=${inquiry.id}`;
  const scopes = inquiry.scopes.map((s) => SCOPE_LABELS[s] || s).join("、") || "—";
  const who = `${inquiry.name}${inquiry.company ? `（${inquiry.company}）` : ""}`;
  const lines = [
    `合作方向：${scopes}`,
    `联系人：${who}`,
    `邮箱：${inquiry.email}`,
    inquiry.channel ? `其他联系：${inquiry.channel}` : "",
    inquiry.timeline ? `期望周期：${inquiry.timeline}` : "",
    `语言：${inquiry.locale === "en" ? "English" : "中文"}`,
  ].filter(Boolean);
  const message = clip(inquiry.message, 1200);
  return { adminUrl, scopes, who, lines, message, title: `新的合作询盘：${who}` };
}

function webhookBody(kind: WebhookKind, inquiry: InquiryRecord) {
  const d = describe(inquiry);
  const plain = `${d.title}\n\n${d.lines.join("\n")}\n\n${d.message}\n\n在后台查看：${d.adminUrl}`;
  const markdown = `### ${d.title}\n${d.lines.map((l) => `> ${l}`).join("\n")}\n\n${d.message}\n\n[在后台查看](${d.adminUrl})`;
  switch (kind) {
    case "feishu":
      return { msg_type: "text", content: { text: plain } };
    case "wecom":
      return { msgtype: "markdown", markdown: { content: clip(markdown, 4000) } };
    case "dingtalk":
      return { msgtype: "markdown", markdown: { title: d.title, text: markdown } };
    case "slack":
      return { text: plain };
    case "discord":
      return { content: clip(plain, 1900) };
    default:
      return {
        event: "inquiry.created",
        text: plain,
        adminUrl: d.adminUrl,
        inquiry: {
          id: inquiry.id,
          name: inquiry.name,
          company: inquiry.company,
          email: inquiry.email,
          channel: inquiry.channel,
          timeline: inquiry.timeline,
          scopes: inquiry.scopes,
          locale: inquiry.locale,
          message: inquiry.message,
          createdAt: inquiry.created_at,
        },
      };
  }
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const text = await response.text().catch(() => "");
  // Feishu, WeCom and DingTalk answer HTTP 200 with an error code in the body.
  let appError = "";
  try {
    const json = JSON.parse(text) as { code?: number; errcode?: number; msg?: string; errmsg?: string };
    const code = json.code ?? json.errcode;
    if (typeof code === "number" && code !== 0) appError = json.msg || json.errmsg || `code ${code}`;
  } catch {
    // non-JSON bodies are fine
  }
  if (!response.ok || appError) throw new Error(appError || `HTTP ${response.status}`);
}

async function sendEmail(inquiry: InquiryRecord) {
  const mail = emailConfig();
  if (!mail) return;
  const d = describe(inquiry);
  const html = `<h2 style="font-family:system-ui,sans-serif">${escapeHtml(d.title)}</h2>
<ul style="font-family:system-ui,sans-serif;line-height:1.6">${d.lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>
<p style="font-family:system-ui,sans-serif;white-space:pre-wrap;line-height:1.7;padding:12px 16px;border-left:3px solid #c9350a;background:#f4f3ef">${escapeHtml(d.message)}</p>
<p style="font-family:system-ui,sans-serif"><a href="${escapeHtml(d.adminUrl)}">在后台查看与跟进 →</a></p>`;
  await post(
    "https://api.resend.com/emails",
    {
      from: mail.from,
      to: mail.to,
      reply_to: inquiry.email,
      subject: d.title,
      html,
      text: `${d.title}\n\n${d.lines.join("\n")}\n\n${d.message}\n\n${d.adminUrl}`,
    },
    { authorization: `Bearer ${mail.apiKey}` },
  );
}

/** Deliver to every configured channel; resolves with per-channel results, never rejects. */
export async function notifyNewInquiry(inquiry: InquiryRecord): Promise<ChannelResult[]> {
  const jobs: Promise<ChannelResult>[] = webhookTargets().map(({ url, kind }) =>
    post(url.href, webhookBody(kind, inquiry))
      .then(() => ({ channel: KIND_LABELS[kind], ok: true }))
      .catch((e: Error) => ({ channel: KIND_LABELS[kind], ok: false, detail: e.message })),
  );
  if (emailConfig()) {
    jobs.push(
      sendEmail(inquiry)
        .then(() => ({ channel: "邮件", ok: true }))
        .catch((e: Error) => ({ channel: "邮件", ok: false, detail: e.message })),
    );
  }
  const results = await Promise.all(jobs);
  for (const r of results.filter((x) => !x.ok))
    console.warn(`[notify] ${r.channel} delivery failed: ${r.detail}`);
  return results;
}

/** A clearly-labelled sample inquiry for the admin "send test" button. */
export function sampleInquiry(): InquiryRecord {
  const now = new Date().toISOString();
  return {
    id: "00000000-0000-4000-8000-000000000000",
    scopes: ["custom-software"],
    message: "这是一条测试通知，用于确认询盘提醒已正确配置。无需回复。",
    timeline: "—",
    name: "测试通知",
    email: "test@example.com",
    company: "",
    channel: "",
    locale: "zh-CN",
    status: "new",
    notes: "",
    read_at: null,
    created_at: now,
    updated_at: now,
  };
}
