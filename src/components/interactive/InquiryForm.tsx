import { useEffect, useState, type SyntheticEvent } from "react";
import type { Locale } from "../../lib/i18n";
import { INQUIRY_SCOPE_OPTIONS, TIMELINE_OPTIONS } from "../../data/studio";

type ScopeKey = (typeof INQUIRY_SCOPE_OPTIONS)[number]["key"];

interface Props {
  locale: Locale;
  initialScope?: string;
  responseSla?: string;
  emailFallback: string;
  onSuccess?: () => void;
  compact?: boolean;
}

const VALID_SCOPES = new Set<string>(INQUIRY_SCOPE_OPTIONS.map((o) => o.key));

export default function InquiryForm({
  locale,
  initialScope = "",
  responseSla,
  emailFallback,
  onSuccess,
  compact = false,
}: Props) {
  const isZh = locale === "zh-CN";
  const [scopes, setScopes] = useState<ScopeKey[]>(() =>
    VALID_SCOPES.has(initialScope) ? [initialScope as ScopeKey] : ["fullstack"],
  );
  const [message, setMessage] = useState("");
  const [timeline, setTimeline] = useState("flexible");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [channel, setChannel] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (VALID_SCOPES.has(initialScope)) {
      setScopes([initialScope as ScopeKey]);
    }
  }, [initialScope]);

  const toggleScope = (key: ScopeKey) => {
    setScopes((prev) =>
      prev.includes(key)
        ? prev.length > 1
          ? prev.filter((k) => k !== key)
          : prev
        : [...prev, key],
    );
  };

  const handleSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    if (scopes.length === 0) {
      setErrorMsg(isZh ? "请至少选择一项合作方向。" : "Please pick at least one starting point.");
      return;
    }
    if (message.trim().length < 10) {
      setErrorMsg(
        isZh
          ? "请稍微补充一些背景信息（至少 10 个字）。"
          : "Please share a brief note with at least 10 characters.",
      );
      return;
    }
    setStatus("submitting");
    try {
      const timelineLabel =
        TIMELINE_OPTIONS.find((item) => item.key === timeline)?.[isZh ? "zh" : "en"] ??
        timeline;
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scopes,
          message: message.trim(),
          timeline: timelineLabel,
          name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          channel: channel.trim(),
          locale,
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ||
            (isZh ? "提交失败，请稍后重试或直接发邮件。" : "Submission failed. Please retry or email directly."),
        );
      }
      setStatus("done");
      setMessage("");
      onSuccess?.();
    } catch (err) {
      setStatus("error");
      setErrorMsg((err as Error).message);
    }
  };

  if (status === "done") {
    return (
      <div className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-8 sm:p-10 text-center">
        <div
          className="w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-4"
          style={{ background: "rgba(16,185,129,0.14)", color: "#10b981" }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="m20 6-11 11-5-5" />
          </svg>
        </div>
        <h3 className="font-display text-2xl font-bold tracking-tight">
          {isZh ? "已收到你的消息。" : "Message received."}
        </h3>
        <p className="mt-2.5 text-sm text-[var(--muted)] max-w-md mx-auto leading-relaxed">
          {isZh
            ? `感谢联系！${responseSla || "我通常会在 24 小时内通过邮件回复你"}。`
            : `Thanks for reaching out! ${responseSla || "I usually reply within 24 hours via email"}.`}
        </p>
        <button
          type="button"
          className="mt-6 studio-btn studio-btn--sm"
          onClick={() => setStatus("idle")}
        >
          <span>{isZh ? "再发送一条" : "Send another message"}</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={compact ? "space-y-6" : "space-y-10"}>
      {/* Step 1: Choose starting point */}
      <fieldset className="space-y-3.5">
        <legend className="font-display font-bold text-lg sm:text-xl tracking-tight flex items-baseline gap-2.5">
          <span className="font-mono-label text-[var(--band-accent)]">01 /</span>
          <span>
            {isZh ? "选择合作方向（可多选）" : "Choose a starting point"}
            <span className="dot-accent">.</span>
          </span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {INQUIRY_SCOPE_OPTIONS.map((opt) => {
            const active = scopes.includes(opt.key);
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => toggleScope(opt.key)}
                aria-pressed={active}
                className="text-left p-4 rounded-2xl border transition-all cursor-pointer"
                style={{
                  borderColor: active ? "var(--band-accent)" : "var(--line)",
                  background: active
                    ? "color-mix(in srgb, var(--band-accent) 9%, var(--surface))"
                    : "var(--surface)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm font-semibold text-[var(--ink)]">
                    {isZh ? opt.zh : opt.en}
                  </strong>
                  <span
                    className="w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: active ? "var(--band-accent)" : "var(--line)",
                      background: active ? "var(--band-accent)" : "transparent",
                    }}
                  >
                    {active && (
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--band-accent-on)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m20 6-11 11-5-5" />
                      </svg>
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--muted)] leading-snug">
                  {isZh ? opt.hintZh : opt.hintEn}
                </p>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Step 2: Tell me more */}
      <div className="space-y-3">
        <label
          htmlFor="inq-message"
          className="font-display font-bold text-lg sm:text-xl tracking-tight flex items-baseline gap-2.5"
        >
          <span className="font-mono-label text-[var(--band-accent)]">02 /</span>
          <span>
            {isZh ? "简要介绍项目或岗位" : "Tell me about the project or role"}
            <span className="dot-accent">.</span>
          </span>
        </label>
        <textarea
          id="inq-message"
          required
          rows={compact ? 4 : 5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={
            isZh
              ? "例如：要解决什么问题、目前进展、参考链接或岗位职责简介…"
              : "What are you building, where are things today, key goals, or role details…"
          }
          className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3.5 text-sm leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--band-accent)] transition-colors"
        />
      </div>

      {/* Step 3: Timeline (no pricing!) */}
      <fieldset className="space-y-3">
        <legend className="font-display font-bold text-lg sm:text-xl tracking-tight flex items-baseline gap-2.5">
          <span className="font-mono-label text-[var(--band-accent)]">03 /</span>
          <span>
            {isZh ? "期望节奏与时间" : "Expected timeline"}
            <span className="dot-accent">.</span>
          </span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {TIMELINE_OPTIONS.map((item) => {
            const active = timeline === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTimeline(item.key)}
                aria-pressed={active}
                className="px-4 py-2 rounded-full border text-xs sm:text-sm font-medium cursor-pointer transition-colors"
                style={{
                  borderColor: active ? "var(--band-accent)" : "var(--line)",
                  background: active ? "var(--band-accent)" : "var(--surface)",
                  color: active ? "var(--band-accent-on)" : "var(--ink)",
                }}
              >
                {isZh ? item.zh : item.en}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Step 4: Introduce yourself */}
      <fieldset className="space-y-3.5">
        <legend className="font-display font-bold text-lg sm:text-xl tracking-tight flex items-baseline gap-2.5">
          <span className="font-mono-label text-[var(--band-accent)]">04 /</span>
          <span>
            {isZh ? "如何联系你" : "Introduce yourself"}
            <span className="dot-accent">.</span>
          </span>
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block space-y-1.5 text-xs font-medium text-[var(--muted)]">
            <span>{isZh ? "称呼 *" : "Your name *"}</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isZh ? "怎么称呼你" : "Alex Chen"}
              className="w-full h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--band-accent)]"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-[var(--muted)]">
            <span>{isZh ? "电子邮箱 *" : "Email address *"}</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--band-accent)]"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-[var(--muted)]">
            <span>{isZh ? "公司 / 团队（可选）" : "Company / team (optional)"}</span>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder={isZh ? "个人项目可留空" : "Independent / Studio"}
              className="w-full h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--band-accent)]"
            />
          </label>
          <label className="block space-y-1.5 text-xs font-medium text-[var(--muted)]">
            <span>
              {isZh ? "微信 / 飞书 / Telegram（可选）" : "WeChat / Slack / Telegram (optional)"}
            </span>
            <input
              type="text"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              placeholder={isZh ? "方便快速联系的账号" : "@handle"}
              className="w-full h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--band-accent)]"
            />
          </label>
        </div>
        {/* Honeypot anti-spam */}
        <input
          type="text"
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
      </fieldset>

      {errorMsg && (
        <p className="text-sm font-medium text-rose-500" role="alert">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="studio-btn studio-btn--accent px-7 py-3.5 text-sm font-semibold disabled:opacity-60"
        >
          <span>
            {status === "submitting"
              ? isZh
                ? "正在发送…"
                : "Sending…"
              : isZh
                ? "发送合作消息 →"
                : "Send message →"}
          </span>
        </button>
        <p className="text-xs text-[var(--muted)]">
          {responseSla || (isZh ? "通常在 24 小时内回复" : "Usually replies within 24 hours")}
          {" · "}
          <a href={`mailto:${emailFallback}`} className="underline underline-offset-4 hover:text-[var(--ink)]">
            {emailFallback}
          </a>
        </p>
      </div>
    </form>
  );
}
