import { useState } from "react";
import type { Locale } from "../../lib/i18n";
import type { VoiceItem } from "../../lib/content/settings";

interface Props {
  locale: Locale;
  voices: VoiceItem[];
}

export default function VoicesSwitcher({ locale, voices }: Props) {
  const isZh = locale === "zh-CN";
  const [index, setIndex] = useState(0);
  if (voices.length === 0) return null;
  const active = voices[index % voices.length];

  return (
    <div className="space-y-8">
      {/* Clickable company tabs */}
      <div
        className="flex flex-wrap gap-2.5 border-b border-[var(--line)] pb-6"
        role="tablist"
        aria-label={isZh ? "选择评价来源" : "Select testimonial"}
      >
        {voices.map((v, i) => {
          const on = i === index % voices.length;
          return (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setIndex(i)}
              className="px-4 py-2 rounded-full border font-mono-label text-xs cursor-pointer transition-colors"
              style={{
                borderColor: on ? "var(--band-accent)" : "var(--line)",
                background: on ? "var(--band-accent)" : "var(--surface)",
                color: on ? "var(--band-accent-on)" : "var(--muted)",
              }}
            >
              {on ? `/ ${v.company}` : v.company}
            </button>
          );
        })}
      </div>

      <blockquote className="max-w-4xl space-y-6">
        <p className="font-display font-medium text-2xl sm:text-3xl lg:text-[2.35rem] leading-[1.28] tracking-tight text-[var(--ink)]">
          “{isZh ? active.quoteZh : active.quoteEn}”
        </p>
        <footer className="flex items-center gap-3 text-sm">
          <span
            className="w-8 h-px inline-block"
            style={{ background: "var(--band-accent)" }}
            aria-hidden="true"
          />
          <strong className="font-semibold text-[var(--ink)]">{active.author}</strong>
          <span className="text-[var(--muted)]">
            {isZh ? active.roleZh : active.roleEn} · {active.company}
          </span>
        </footer>
      </blockquote>
    </div>
  );
}
