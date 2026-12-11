import { useState, type SyntheticEvent } from "react";
import type { Locale } from "../../lib/i18n";

interface Props {
  locale: Locale;
  source?: string;
  compact?: boolean;
}

export default function NewsletterBox({
  locale,
  source = "footer",
  compact = false,
}: Props) {
  const isZh = locale === "zh-CN";
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "done" | "exists" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const submit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim()) return;
    setState("loading");
    setErrorMsg("");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          locale,
          source,
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ||
            (isZh ? "订阅失败，请稍后重试" : "Unable to subscribe. Please try again."),
        );
      }
      setState(data.alreadyExists ? "exists" : "done");
      setEmail("");
    } catch (err) {
      setState("error");
      setErrorMsg((err as Error).message);
    }
  };

  return (
    <div
      className={
        compact
          ? "rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6"
          : "relative rounded-3xl border border-white/15 bg-white/[0.04] backdrop-blur-md p-6 sm:p-8 max-w-xl mx-auto"
      }
    >
      <p className="font-mono-label mb-2" style={{ color: compact ? "var(--band-accent)" : "var(--accent)" }}>
        / {isZh ? "更新订阅 · DISPATCH" : "DISPATCH · NO SPAM"}
      </p>
      <h3
        className="font-display font-bold tracking-tight"
        style={{
          fontSize: compact ? "1.3rem" : "clamp(1.5rem, 2.8vw, 2.1rem)",
          lineHeight: 1.15,
          color: compact ? "var(--ink)" : "#FFFFFF",
        }}
      >
        {isZh ? "新文章与新作品，直达收件箱。" : "Fresh writing & releases, straight to your inbox."}
      </h3>
      <p
        className="mt-2 text-sm leading-relaxed"
        style={{ color: compact ? "var(--muted)" : "var(--dark-muted)" }}
      >
        {isZh
          ? "低频推送全栈工程实战、独立产品复盘与开源工具发布。随时退订，绝不垃圾群发。"
          : "Occasional notes on full-stack craft, indie product releases, and open-source tools. Unsubscribe anytime."}
      </p>

      <form onSubmit={submit} className="mt-5 flex flex-col sm:flex-row gap-2.5">
        <label className="sr-only" htmlFor={`nl-email-${source}`}>
          {isZh ? "邮箱地址" : "Email address"}
        </label>
        <input
          id={`nl-email-${source}`}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={isZh ? "输入你的邮箱地址…" : "you@company.com"}
          className="flex-1 min-w-0 h-11 px-4 rounded-full text-sm outline-none transition-colors"
          style={{
            background: compact ? "var(--bg)" : "rgba(255,255,255,0.07)",
            border: compact ? "1px solid var(--line)" : "1px solid rgba(255,255,255,0.18)",
            color: compact ? "var(--ink)" : "#FFFFFF",
          }}
        />
        {/* Honeypot anti-spam field */}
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
        <button
          type="submit"
          disabled={state === "loading"}
          className="h-11 px-5 rounded-full text-sm font-semibold cursor-pointer transition-transform hover:-translate-y-0.5 disabled:opacity-60 shrink-0"
          style={{
            background: compact ? "var(--band-accent)" : "var(--accent)",
            color: compact ? "var(--band-accent-on)" : "var(--accent-on)",
          }}
        >
          {state === "loading"
            ? isZh
              ? "提交中…"
              : "Joining…"
            : isZh
              ? "订阅更新"
              : "Subscribe"}
        </button>
      </form>

      {state === "done" && (
        <p className="mt-3 text-xs font-medium text-emerald-400" role="status">
          {isZh ? "✓ 订阅成功！感谢关注。" : "✓ You’re on the list. Thanks for following along."}
        </p>
      )}
      {state === "exists" && (
        <p className="mt-3 text-xs font-medium text-emerald-400" role="status">
          {isZh ? "✓ 该邮箱已在订阅名单中。" : "✓ That email is already subscribed."}
        </p>
      )}
      {state === "error" && (
        <p className="mt-3 text-xs font-medium text-rose-400" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
