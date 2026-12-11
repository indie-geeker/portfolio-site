import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { Locale } from "../../lib/i18n";
import { damp, lerpToRate, tickerDt } from "../../scripts/motion-math";
import { PROCESS_STEPS } from "../../data/studio";

// Round SVG/percent coordinates so server and browser trig agree (no hydration mismatch).
const r3 = (v: number) => Math.round(v * 1000) / 1000;

interface Props {
  locale: Locale;
}

const TOTAL = PROCESS_STEPS.length;
const SIZE = 360;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 138;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TICK_COUNT = 40;

/**
 * Scroll-driven sticky orbital dial:
 * - Desktop (`>= 1024px`, motion full): pins cleanly inside a 260vh runway; vertical scroll
 *   scrubs the dial rotation with exponential secondary damping (no GSAP DOM pin reparenting).
 * - Active pill docks at 3 o'clock right beside a horizontal accent needle + dashed connector
 *   & paper-plane chevron pointing into the live chapter card.
 * - Mobile / reduced-motion: automatically degrades to a compact non-sticky interactive dial.
 */
export default function ProcessDial({ locale }: Props) {
  const isZh = locale === "zh-CN";
  const runwayRef = useRef<HTMLDivElement | null>(null);
  const rotorRef = useRef<HTMLDivElement | null>(null);
  const arcRef = useRef<SVGCircleElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLSpanElement | null>(null);
  const nodeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const smoothPRef = useRef(0);
  const activeRef = useRef(0);

  const [active, setActive] = useState(0);
  const [stickyEnabled, setStickyEnabled] = useState(false);

  useEffect(() => {
    const checkMode = () => {
      // html[data-motion] already folds in the OS setting and the visitor's explicit
      // choice (an explicit "full" must win over the OS preference).
      const motion = document.documentElement.dataset.motion;
      const reduced =
        motion === "reduced" ||
        (motion !== "full" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      setStickyEnabled(!reduced && window.innerWidth >= 1024);
    };
    checkMode();
    window.addEventListener("resize", checkMode, { passive: true });

    const mo = new MutationObserver(checkMode);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });

    return () => {
      window.removeEventListener("resize", checkMode);
      mo.disconnect();
    };
  }, []);

  const applyDialVisual = (p: number) => {
    const clamped = Math.max(0, Math.min(1, p));
    // Step 0 starts at 3 o'clock (0 rad); full scroll rotates (TOTAL-1)/TOTAL turn so step 4 lands at 3 o'clock
    const rotDeg = -clamped * ((TOTAL - 1) / TOTAL) * 360;

    if (rotorRef.current) {
      rotorRef.current.style.transform = `rotate(${rotDeg.toFixed(3)}deg)`;
    }
    nodeRefs.current.forEach((btn, idx) => {
      if (!btn) return;
      const isOn = idx === activeRef.current;
      btn.style.transform = `rotate(${(-rotDeg).toFixed(3)}deg) scale(${isOn ? 1.18 : 1})`;
    });
    if (arcRef.current) {
      const frac = 0.08 + clamped * 0.92;
      arcRef.current.style.strokeDashoffset = (CIRCUMFERENCE * (1 - frac)).toFixed(2);
    }
    if (barRef.current) {
      barRef.current.style.transform = `scaleY(${Math.max(0.06, clamped).toFixed(4)})`;
    }
    if (planeRef.current) {
      // Gentle oscillation along connector path when scrolling between steps
      const stepPhase = (clamped * (TOTAL - 1)) % 1;
      const swayX = Math.sin(stepPhase * Math.PI) * 18;
      const swayY = Math.sin(stepPhase * Math.PI * 2) * 5;
      planeRef.current.style.transform = `translate3d(${swayX.toFixed(1)}px, ${swayY.toFixed(1)}px, 0)`;
    }
  };

  // Continuous secondary-damped scroll scrubbing on desktop sticky mode
  useEffect(() => {
    if (!stickyEnabled) {
      // Sync static/click rotation immediately on mobile or reduced motion
      const p = activeRef.current / (TOTAL - 1);
      smoothPRef.current = p;
      applyDialVisual(p);
      return;
    }

    const el = runwayRef.current;
    if (!el) return;

    // Runs on the shared GSAP ticker (same frame as Lenis), only while the runway is
    // near the viewport, and sleeps once the dial has caught up with the scroll.
    let running = false;
    let onScreen = false;

    const tick = (_time: number, deltaMs: number) => {
      const dt = tickerDt(deltaMs);
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const rawP = Math.max(0, Math.min(1, -rect.top / scrollable));

      // Secondary damping adapts to active admin ScrollFeel preset
      const scrubFactor = window.__studioScroll?.scrubFactor ?? 0.9;
      const baseK = Math.max(0.055, Math.min(0.16, 0.095 / scrubFactor));
      smoothPRef.current = damp(smoothPRef.current, rawP, lerpToRate(baseK), dt);

      const nextIdx = Math.max(
        0,
        Math.min(TOTAL - 1, Math.round(smoothPRef.current * (TOTAL - 1))),
      );
      if (nextIdx !== activeRef.current) {
        activeRef.current = nextIdx;
        setActive(nextIdx);
      }
      applyDialVisual(smoothPRef.current);

      if (Math.abs(rawP - smoothPRef.current) < 0.0002) {
        smoothPRef.current = rawP;
        gsap.ticker.remove(tick);
        running = false;
      }
    };

    const wake = () => {
      if (onScreen && !running) {
        running = true;
        gsap.ticker.add(tick);
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (onScreen) wake();
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(el);
    window.addEventListener("scroll", wake, { passive: true });

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", wake);
      gsap.ticker.remove(tick);
    };
  }, [stickyEnabled]);

  const jumpToStep = (idx: number) => {
    const clampedIdx = Math.max(0, Math.min(TOTAL - 1, idx));
    activeRef.current = clampedIdx;
    setActive(clampedIdx);

    if (stickyEnabled && runwayRef.current) {
      const runwayTop =
        runwayRef.current.getBoundingClientRect().top + (window.scrollY || 0);
      const scrollable = Math.max(1, runwayRef.current.offsetHeight - window.innerHeight);
      const targetY = runwayTop + (clampedIdx / (TOTAL - 1)) * scrollable;
      if (window.__studioScroll) {
        window.__studioScroll.scrollTo(targetY, { duration: 0.9 });
      } else {
        window.scrollTo({ top: targetY, behavior: "smooth" });
      }
    } else {
      const targetP = clampedIdx / (TOTAL - 1);
      smoothPRef.current = targetP;
      applyDialVisual(targetP);
    }
  };

  const step = PROCESS_STEPS[active];
  const nextStep = active < TOTAL - 1 ? PROCESS_STEPS[active + 1] : null;

  return (
    <div
      ref={runwayRef}
      className={stickyEnabled ? "relative h-[260vh]" : "relative"}
    >
      <div
        className={
          stickyEnabled
            ? "sticky top-0 min-h-screen flex flex-col justify-center py-20"
            : "py-[var(--section-space)]"
        }
      >
        <div className="studio-wrap relative">
          {/* Header row inside sticky frame */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 lg:mb-12">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono-label text-[var(--muted)]">
                <span className="slash">/</span>
                {isZh ? "03 · 合作流程" : "03 · HOW WE PARTNER"}
              </p>
              <h2
                id="home-process-heading"
                className="display-section"
              >
                {isZh ? "从想法到稳定上线" : "From idea to shipped software"}
                <span className="dot-accent">.</span>
              </h2>
            </div>
            <p className="font-mono-label text-[11px] text-[var(--muted)] shrink-0">
              {stickyEnabled
                ? isZh
                  ? "↓ 向下滚动连续旋转刻度盘 · 或点击步骤"
                  : "↓ SCROLL TO ROTATE DIAL · OR CLICK A STEP"
                : isZh
                  ? "点击刻度盘或步骤卡查看每步产出"
                  : "CLICK ANY STEP TO INSPECT DELIVERABLES"}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            {/* Left orbital dial (active pill docks at 3 o'clock beside horizontal needle) */}
            <div className="lg:col-span-5 flex items-center justify-center relative">
              <div className="relative w-[290px] h-[290px] sm:w-[350px] sm:h-[350px] shrink-0">
                <svg
                  viewBox={`0 0 ${SIZE} ${SIZE}`}
                  className="w-full h-full overflow-visible"
                  aria-hidden="true"
                >
                  {/* Outer dashed orbit */}
                  <circle
                    cx={CX}
                    cy={CY}
                    r={RADIUS + 20}
                    fill="none"
                    stroke="var(--line)"
                    strokeDasharray="4 6"
                    strokeWidth="1"
                  />
                  {/* Radial instrument tick marks */}
                  {Array.from({ length: TICK_COUNT }, (_, i) => {
                    const a = (i / TICK_COUNT) * Math.PI * 2;
                    const isMajor = i % (TICK_COUNT / TOTAL) === 0;
                    const r1 = RADIUS - (isMajor ? 14 : 8);
                    const r2 = RADIUS - 2;
                    return (
                      <line
                        key={i}
                        x1={r3(CX + Math.cos(a) * r1)}
                        y1={r3(CY + Math.sin(a) * r1)}
                        x2={r3(CX + Math.cos(a) * r2)}
                        y2={r3(CY + Math.sin(a) * r2)}
                        stroke="var(--line)"
                        strokeWidth={isMajor ? 1.5 : 1}
                        opacity={isMajor ? 0.9 : 0.45}
                      />
                    );
                  })}
                  {/* Main ring */}
                  <circle
                    cx={CX}
                    cy={CY}
                    r={RADIUS}
                    fill="none"
                    stroke="var(--line)"
                    strokeWidth="1.5"
                  />
                  {/* Continuous scrubbed progress arc */}
                  <circle
                    ref={arcRef}
                    cx={CX}
                    cy={CY}
                    r={RADIUS}
                    fill="none"
                    stroke="var(--band-accent)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeDasharray={CIRCUMFERENCE}
                    strokeDashoffset={CIRCUMFERENCE * 0.92}
                  />
                  {/* Horizontal 3 o'clock index needle */}
                  <line
                    x1={CX + 62}
                    y1={CY}
                    x2={CX + RADIUS - 24}
                    y2={CY}
                    stroke="var(--band-accent)"
                    strokeWidth="1.8"
                  />
                  <circle
                    cx={CX + RADIUS - 24}
                    cy={CY}
                    r="3.5"
                    fill="var(--band-accent)"
                  />
                  {/* Inner recessed dial face */}
                  <circle
                    cx={CX}
                    cy={CY}
                    r={74}
                    fill="var(--surface)"
                    stroke="var(--line)"
                    strokeWidth="1"
                  />
                </svg>

                {/* Rotating pill ring (driven at 60fps via ref transform) */}
                <div
                  ref={rotorRef}
                  className="absolute inset-0 will-change-transform"
                  style={{
                    transition: stickyEnabled
                      ? "none"
                      : "transform 0.62s cubic-bezier(0.18, 1, 0.32, 1)",
                  }}
                >
                  {PROCESS_STEPS.map((item, idx) => {
                    // Angle 0 = 3 o'clock right beside the chapter card
                    const angle = (idx / TOTAL) * 2 * Math.PI;
                    const xPct = r3(50 + (RADIUS / SIZE) * 100 * Math.cos(angle));
                    const yPct = r3(50 + (RADIUS / SIZE) * 100 * Math.sin(angle));
                    const isOn = idx === active;
                    return (
                      <button
                        key={item.num}
                        ref={(el) => {
                          nodeRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => jumpToStep(idx)}
                        aria-label={`${item.num} ${isZh ? item.titleZh : item.titleEn}`}
                        aria-pressed={isOn}
                        className="absolute w-11 h-11 -ml-[22px] -mt-[22px] rounded-full border font-mono-label text-xs font-bold flex items-center justify-center cursor-pointer shadow-sm"
                        style={{
                          left: `${xPct}%`,
                          top: `${yPct}%`,
                          background: isOn ? "var(--band-accent)" : "var(--surface)",
                          borderColor: isOn ? "var(--band-accent)" : "var(--line)",
                          color: isOn ? "var(--band-accent-on)" : "var(--ink)",
                          transition: stickyEnabled
                            ? "background-color 0.25s ease, color 0.25s ease, border-color 0.25s ease"
                            : "transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.25s ease, color 0.25s ease",
                        }}
                      >
                        {item.num}
                      </button>
                    );
                  })}
                </div>

                {/* Center digital readout */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
                  <span
                    className="font-mono-label text-[10px]"
                    style={{ color: "var(--band-accent)" }}
                  >
                    STEP {step.num} / 0{TOTAL}
                  </span>
                  <strong className="font-display font-bold text-4xl tracking-tight mt-0.5 tabular-nums">
                    {step.num}
                  </strong>
                  <span className="font-mono-label text-[9.5px] text-[var(--muted)] mt-1">
                    {step.tagEn}
                  </span>
                </div>
              </div>

              {/* Dashed connector + paper-plane pointer bridging dial -> card on desktop */}
              <div
                className="hidden lg:flex items-center w-14 -ml-2 -mr-4 relative pointer-events-none"
                aria-hidden="true"
              >
                <div className="w-full border-t border-dashed border-[var(--band-accent)]/60" />
                <span
                  ref={planeRef}
                  className="absolute left-2 will-change-transform"
                  style={{ color: "var(--band-accent)" }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3 11.5 21 3l-5.2 18-3.8-6.2L3 11.5Z" />
                  </svg>
                </span>
              </div>
            </div>

            {/* Right chapter card + stepper pills */}
            <div className="lg:col-span-7 flex items-stretch gap-4">
              <div className="flex-1 min-w-0 space-y-5">
                <div
                  key={step.num}
                  className="process-card-enter rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8 lg:p-9 space-y-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-4">
                    <span
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full font-mono-label text-[10.5px]"
                      style={{
                        background:
                          "color-mix(in srgb, var(--band-accent) 12%, transparent)",
                        color: "var(--band-accent)",
                      }}
                    >
                      CHAPTER {step.num} · {isZh ? step.tagZh : step.tagEn}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => jumpToStep((active - 1 + TOTAL) % TOTAL)}
                        aria-label={isZh ? "上一步" : "Previous step"}
                        className="pop-badge w-8 h-8 rounded-full border border-[var(--line)] hover:border-[var(--band-accent)] flex items-center justify-center text-xs cursor-pointer"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToStep((active + 1) % TOTAL)}
                        aria-label={isZh ? "下一步" : "Next step"}
                        className="pop-badge w-8 h-8 rounded-full border border-[var(--line)] hover:border-[var(--band-accent)] flex items-center justify-center text-xs cursor-pointer"
                      >
                        →
                      </button>
                    </div>
                  </div>

                  <h3 className="font-display font-bold text-2xl sm:text-4xl tracking-tight">
                    {isZh ? step.titleZh : step.titleEn}
                    <span className="dot-accent">.</span>
                  </h3>

                  <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed">
                    {isZh ? step.summaryZh : step.summaryEn}
                  </p>

                  <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)]">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-alt)] font-mono-label text-[11px] text-[var(--ink)]">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: "var(--band-accent)" }}
                      />
                      {isZh ? step.artifactZh : step.artifactEn}
                    </span>
                    <span className="font-mono-label text-[10.5px] text-[var(--muted)]">
                      {nextStep
                        ? `${isZh ? "下一步" : "UP NEXT"} → ${isZh ? nextStep.shortZh : nextStep.tagEn}`
                        : isZh
                          ? "交付完成 ↓ 继续浏览"
                          : "SHIPPED ↓ KEEP SCROLLING"}
                    </span>
                  </div>
                </div>

                {/* Bottom 01–05 quick tab bar (crisp 4-char labels, zero truncation) */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2"
                  role="tablist"
                  aria-label={isZh ? "合作流程步骤" : "Process steps"}
                >
                  {PROCESS_STEPS.map((item, idx) => {
                    const on = idx === active;
                    const passed = idx < active;
                    return (
                      <button
                        key={item.num}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => jumpToStep(idx)}
                        className="pop-badge p-3 rounded-xl border text-left cursor-pointer"
                        style={{
                          borderColor: on ? "var(--band-accent)" : "var(--line)",
                          background: on
                            ? "var(--band-accent)"
                            : passed
                              ? "color-mix(in srgb, var(--band-accent) 8%, var(--surface))"
                              : "var(--surface)",
                          color: on ? "var(--band-accent-on)" : "var(--ink)",
                        }}
                      >
                        <span
                          className="block font-mono-label text-[10.5px]"
                          style={{
                            color: on
                              ? "var(--band-accent-on)"
                              : passed
                                ? "var(--band-accent)"
                                : "var(--muted)",
                            opacity: on ? 0.85 : 1,
                          }}
                        >
                          {item.num}
                        </span>
                        <span className="block mt-1 text-xs font-semibold whitespace-nowrap">
                          {isZh ? item.shortZh : item.tagEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vertical continuous progress rail on desktop */}
              {stickyEnabled && (
                <div
                  className="hidden xl:block w-1 rounded-full bg-[var(--line)] overflow-hidden shrink-0 my-2"
                  aria-hidden="true"
                >
                  <div
                    ref={barRef}
                    className="w-full h-full rounded-full origin-top will-change-transform"
                    style={{
                      background: "var(--band-accent)",
                      transform: "scaleY(0.06)",
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes processCardIn {
          from {
            opacity: 0.35;
            transform: translate3d(0, 14px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }
        .process-card-enter {
          animation: processCardIn 0.42s cubic-bezier(0.18, 1, 0.32, 1) both;
        }
      `}</style>
    </div>
  );
}
