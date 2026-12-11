import { useState } from "react";
import type { Locale } from "../../lib/i18n";
import { FAQ_ITEMS } from "../../data/studio";

interface Props {
  locale: Locale;
  contactHref: string;
  contactEnabled: boolean;
  email: string;
}

/**
 * Sticky two-column FAQ:
 * - Active expanded item turns solid brand accent with giant translucent index watermark
 * - Answer sits inside a crisp inset paper sub-card guaranteeing high contrast on ANY custom accent
 */
export default function FaqAccordion({
  locale,
  contactHref,
  contactEnabled,
  email,
}: Props) {
  const isZh = locale === "zh-CN";
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
      {/* Left sticky helper column */}
      <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-5">
        <span
          className="pop-badge inline-flex items-center px-3 py-1 rounded-full font-mono-label text-[11px]"
          style={{
            background: "var(--band-accent)",
            color: "var(--band-accent-on)",
          }}
        >
          FAQ
        </span>
        <h2
          id="faq-heading"
          className="display-section"
        >
          {isZh ? "常见问题" : "Good questions"}
          <span className="dot-accent">.</span>
        </h2>
        <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed max-w-sm">
          {isZh
            ? "关于合作方式、源码归属、远程岗位与沟通节奏的常见说明。如果有其他问题，欢迎直接来信。"
            : "Straightforward answers on how I work, IP ownership, async communication, and remote availability."}
        </p>
        <div className="pt-1">
          {contactEnabled ? (
            <a href={contactHref} className="studio-btn studio-btn--solid studio-btn--sm">
              <span className="text-roll">
                <span>{isZh ? "直接提问 →" : "Ask a question →"}</span>
                <span aria-hidden="true">{isZh ? "直接提问 →" : "Ask a question →"}</span>
              </span>
            </a>
          ) : (
            <a href={`mailto:${email}`} className="studio-btn studio-btn--solid studio-btn--sm">
              <span>{email} ↗</span>
            </a>
          )}
        </div>
      </div>

      {/* Right single-open card-in-card accordion */}
      <div className="lg:col-span-8 space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.num}
              className="relative rounded-3xl border overflow-hidden"
              style={{
                borderColor: isOpen ? "var(--band-accent)" : "var(--line)",
                backgroundColor: isOpen ? "var(--band-accent)" : "var(--surface)",
                transition:
                  "background-color 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.28s ease, box-shadow 0.32s ease",
                boxShadow: isOpen
                  ? "0 18px 44px rgba(var(--band-accent-rgb), 0.18)"
                  : "none",
              }}
            >
              {/* Giant translucent watermark number inside active card */}
              <span
                aria-hidden="true"
                className="pointer-events-none select-none font-display font-extrabold leading-none tracking-tighter absolute -right-1 bottom-1 text-[104px] sm:text-[132px]"
                style={{
                  color: "var(--band-accent-on)",
                  opacity: isOpen ? 0.14 : 0,
                  transform: isOpen ? "translate3d(0,0,0)" : "translate3d(18px,18px,0)",
                  transition:
                    "opacity 0.38s ease, transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {item.num}
              </span>

              <button
                type="button"
                id={`faq-btn-${item.num}`}
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${item.num}`}
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                className="relative z-10 w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-full font-mono-label text-[11px] font-bold flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: isOpen
                        ? "rgba(0,0,0,0.22)"
                        : "color-mix(in srgb, var(--band-accent) 12%, transparent)",
                      color: isOpen ? "var(--band-accent-on)" : "var(--band-accent)",
                      transition:
                        "transform 0.38s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.28s cubic-bezier(0.22, 1, 0.36, 1), color 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
                      transform: isOpen ? "scale(1.06)" : "scale(1)",
                    }}
                  >
                    {item.num}
                  </span>
                  <span
                    className="font-display font-semibold text-base sm:text-lg leading-snug"
                    style={{
                      color: isOpen ? "var(--band-accent-on)" : "var(--ink)",
                      transition: "color 0.28s cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  >
                    {isZh ? item.qZh : item.qEn}
                  </span>
                </div>
                <span
                  className="w-8 h-8 rounded-full border flex items-center justify-center shrink-0"
                  style={{
                    borderColor: isOpen
                      ? "color-mix(in srgb, var(--band-accent-on) 45%, transparent)"
                      : "var(--line)",
                    backgroundColor: isOpen ? "rgba(0,0,0,0.14)" : "transparent",
                    color: isOpen ? "var(--band-accent-on)" : "var(--muted)",
                    transform: isOpen ? "rotate(45deg) scale(1.06)" : "rotate(0deg)",
                    transition:
                      "transform 0.42s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.28s ease, background-color 0.28s ease, color 0.28s ease",
                  }}
                  aria-hidden="true"
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </button>

              <div
                id={`faq-panel-${item.num}`}
                role="region"
                aria-labelledby={`faq-btn-${item.num}`}
                className="relative z-10 grid"
                style={{
                  gridTemplateRows: isOpen ? "1fr" : "0fr",
                  transition: "grid-template-rows 0.42s cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                <div className="overflow-hidden">
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-0.5 max-w-2xl">
                    {/* Crisp inset paper sub-card (always readable regardless of custom accent!) */}
                    <div
                      className="rounded-2xl p-4 sm:p-5 text-sm sm:text-[15px] leading-relaxed shadow-sm"
                      style={{
                        background: "var(--surface)",
                        color: "var(--ink)",
                      }}
                    >
                      {isZh ? item.aZh : item.aEn}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
