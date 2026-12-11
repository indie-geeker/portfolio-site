import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { damp, tickerDt } from "./motion-math";
import { cascadeIn, splitCascade } from "./fx/text-cascade";
import { mountIntroLoader } from "./fx/intro-loader";
import { mountMultiplayerCursor } from "./fx/multiplayer-cursor";
import { mountPaperPlanes } from "./fx/paper-planes";
import { mountFluidField } from "./fx/fluid-field";
import { mountCardFlight } from "./fx/card-flight";
import { mountTypewriter } from "./fx/typewriter";
import { installSharedTransitions } from "./fx/shared-transitions";

// Shared-element page transitions: document-level listeners, installed once.
installSharedTransitions();

gsap.registerPlugin(ScrollTrigger);

export interface StudioScrollState {
  scroll: number;
  limit: number;
  progress: number;
  velocity: number;
  smoothVelocity: number;
  direction: 1 | -1 | 0;
  lerp: number;
  wheelMultiplier: number;
  scrubFactor: number;
  scrollTo: (
    target: number | string | HTMLElement,
    opts?: { duration?: number; offset?: number; immediate?: boolean },
  ) => void;
}

declare global {
  interface Window {
    __studioScroll?: StudioScrollState;
    __lenis?: Lenis | null;
  }
}

const MOTION_KEY = "studio-motion";
const SOUND_KEY = "studio-sound";
const THEME_KEY = "studio-theme-override";
const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/";

let audioCtx: AudioContext | null = null;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

export function isReducedMotion(): boolean {
  const stored = readStorage(MOTION_KEY);
  if (stored === "reduced") return true;
  if (stored === "full") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isSoundEnabled(): boolean {
  return readStorage(SOUND_KEY) === "on";
}

/** "Balanced" preset; used only if the layout did not print the resolved numbers. */
const FEEL_FALLBACK = { lerp: 0.078, wheelMultiplier: 0.76, scrubFactor: 0.9 };

/**
 * Reads the scroll-feel numbers that StudioLayout resolves on the server
 * (data-scroll-lerp / -wheel / -scrub). Keeping the preset table server-side
 * means the settings module and zod never reach the client bundle.
 */
function resolveScrollFeel() {
  const ds = document.documentElement.dataset;
  const num = (raw: string | undefined, fallback: number) => {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  return {
    lerp: num(ds.scrollLerp, FEEL_FALLBACK.lerp),
    wheelMultiplier: num(ds.scrollWheel, FEEL_FALLBACK.wheelMultiplier),
    scrubFactor: num(ds.scrollScrub, FEEL_FALLBACK.scrubFactor),
  };
}

/** Synthesizes ultra-subtle tactile UI click/tick sounds via Web Audio (OFF by default). */
export function playUiTone(kind: "tick" | "pop" = "tick") {
  if (!isSoundEnabled() || isReducedMotion()) return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    audioCtx ||= new Ctx();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    osc.type = "sine";
    if (kind === "tick") {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.032);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } else {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.048);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // ignore audio failure
  }
}

/** Lightweight 420ms ASCII scramble decode (leaves CJK untouched so Chinese stays crisp). */
function runAsciiScramble(el: HTMLElement, signal: AbortSignal) {
  const original = el.dataset.scrambleOriginal ?? el.textContent ?? "";
  if (!original || !/[A-Z0-9]/i.test(original)) return;
  el.dataset.scrambleOriginal = original;

  const chars = Array.from(original);
  const duration = 440;
  const start = performance.now();
  let rafId = 0;

  const tick = (now: number) => {
    if (signal.aborted) {
      el.textContent = original;
      return;
    }
    const p = Math.min(1, (now - start) / duration);
    const settled = Math.floor(p * chars.length);
    let out = "";
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (i <= settled || !/[A-Za-z0-9]/.test(ch)) {
        out += ch;
      } else {
        out += SCRAMBLE_CHARS[(Math.floor(now / 36) + i * 7) % SCRAMBLE_CHARS.length];
      }
    }
    el.textContent = out;
    if (p < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      el.textContent = original;
    }
  };
  rafId = requestAnimationFrame(tick);
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(rafId);
    el.textContent = original;
  });
}

let cleanupActive: (() => void) | null = null;
let mountedMain: Element | null = null;

function syncMotionUi() {
  const reduced = isReducedMotion();
  document.documentElement.dataset.motion = reduced ? "reduced" : "full";
  document
    .querySelectorAll<HTMLButtonElement>("[data-motion-toggle]")
    .forEach((btn) => {
      btn.setAttribute("aria-pressed", String(!reduced));
      btn.dataset.state = reduced ? "off" : "on";
    });
}

function syncSoundUi() {
  const on = isSoundEnabled();
  document
    .querySelectorAll<HTMLButtonElement>("[data-sound-toggle]")
    .forEach((btn) => {
      btn.setAttribute("aria-pressed", String(on));
      btn.dataset.state = on ? "on" : "off";
    });
}

function syncThemeUi() {
  const mode = document.documentElement.dataset.themeMode || "editorial";
  const dark = mode === "dark";
  document
    .querySelectorAll<HTMLButtonElement>("[data-theme-cycle]")
    .forEach((btn) => {
      btn.dataset.mode = dark ? "dark" : "light";
      btn.setAttribute("aria-pressed", String(dark));
      const label = (dark ? btn.dataset.labelToLight : btn.dataset.labelToDark) || "";
      if (label) {
        btn.setAttribute("aria-label", label);
        btn.title = label;
      }
    });
}

export function mountStudioEngine(force = false) {
  const mainEl = document.querySelector("main") || document.body;
  if (!force && mountedMain === mainEl && cleanupActive) {
    syncMotionUi();
    syncSoundUi();
    syncThemeUi();
    return;
  }

  cleanupActive?.();
  cleanupActive = null;
  mountedMain = mainEl;

  const abort = new AbortController();
  const { signal } = abort;
  const timers: number[] = [];
  const observers: IntersectionObserver[] = [];

  syncMotionUi();
  syncSoundUi();
  syncThemeUi();

  const reduced = isReducedMotion();
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const feel = resolveScrollFeel();

  // Rolling-digit intro loader (once per session). Everything "above the fold" waits
  // for `introDone`, which resolves as the loader starts wiping away.
  const intro = mountIntroLoader(
    document.querySelector<HTMLElement>("[data-intro-curtain]"),
    reduced,
  );
  const introDone = intro.done;
  const afterIntro = (fn: () => void, extraMs = 0) => {
    void introDone.then(() => {
      if (signal.aborted) return;
      if (extraMs > 0) timers.push(window.setTimeout(fn, extraMs));
      else fn();
    });
  };

  // 1. Exponential first-order lerp Lenis smooth scroll
  const scrollState: StudioScrollState = {
    scroll: window.scrollY || 0,
    limit: Math.max(1, document.documentElement.scrollHeight - window.innerHeight),
    progress: 0,
    velocity: 0,
    smoothVelocity: 0,
    direction: 0,
    lerp: feel.lerp,
    wheelMultiplier: feel.wheelMultiplier,
    scrubFactor: feel.scrubFactor,
    scrollTo: (target, opts) => {
      if (lenis && !opts?.immediate) {
        lenis.scrollTo(target, {
          duration: opts?.duration ?? 1.05,
          offset: opts?.offset ?? 0,
        });
      } else if (typeof target === "number") {
        window.scrollTo({ top: target + (opts?.offset ?? 0), behavior: "auto" });
      } else if (typeof target === "string") {
        const el = document.querySelector<HTMLElement>(target);
        if (el) el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      } else {
        target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      }
    },
  };
  window.__studioScroll = scrollState;

  let lenis: Lenis | null = null;
  let tickFn: ((time: number, deltaTime: number) => void) | null = null;
  let idleThumbTimer = 0;

  const header = document.querySelector<HTMLElement>("[data-studio-header]");
  const hairline = document.querySelector<HTMLElement>("[data-scroll-hairline]");
  const thumbRail = document.querySelector<HTMLElement>("[data-scroll-thumb-rail]");
  const thumbEl = document.querySelector<HTMLElement>("[data-scroll-thumb]");

  const updateScrollChrome = (sy: number, isActiveScroll = false) => {
    const limit = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, sy / limit));
    scrollState.scroll = sy;
    scrollState.limit = limit;
    scrollState.progress = progress;

    if (header) {
      // Hysteresis: collapse past 96 px, expand again only above 64 px, so small
      // wheel jitters around one threshold never make the bar flap.
      const scrolled = header.classList.contains("is-scrolled");
      if (!scrolled && sy > 96) header.classList.add("is-scrolled");
      else if (scrolled && sy < 64) header.classList.remove("is-scrolled");
    }
    if (hairline) {
      hairline.style.transform = `scaleX(${progress.toFixed(4)})`;
      hairline.classList.toggle("is-visible", sy > 36);
    }
    if (thumbRail && thumbEl) {
      const showRail = limit > window.innerHeight * 0.45 && sy > 24;
      thumbRail.classList.toggle("is-visible", showRail);
      if (showRail) {
        const railH = thumbRail.clientHeight || Math.max(120, window.innerHeight - 128);
        const maxTravel = Math.max(0, railH - 44);
        thumbEl.style.transform = `translate3d(0, ${(progress * maxTravel).toFixed(1)}px, 0)`;
      }
      if (isActiveScroll) {
        thumbRail.classList.add("is-scrolling");
        if (idleThumbTimer) clearTimeout(idleThumbTimer);
        idleThumbTimer = window.setTimeout(() => {
          thumbRail.classList.remove("is-scrolling");
        }, 550);
      }
    }
  };

  // Velocity-reactive bidirectional marquees (M4)
  interface MarqueeCtrl {
    track: HTMLElement;
    x: number;
    halfWidth: number;
    baseSpeed: number;
    dir: number;
    smoothBoost: number;
    hovered: boolean;
    visible: boolean;
  }
  const marquees: MarqueeCtrl[] = [];
  if (!reduced) {
    document.querySelectorAll<HTMLElement>("[data-velocity-marquee]").forEach((track) => {
      const half = track.scrollWidth / 2;
      if (half <= 0) return;
      track.classList.add("is-js-driven");
      const ctrl: MarqueeCtrl = {
        track,
        x: 0,
        halfWidth: half,
        baseSpeed: Number(track.dataset.marqueeSpeed || "38"),
        dir: track.dataset.marqueeReverse === "true" ? -1 : 1,
        smoothBoost: 0,
        hovered: false,
        visible: true,
      };
      const shell = track.closest(".marquee-shell") || track;
      shell.addEventListener("pointerenter", () => (ctrl.hovered = true), { signal, passive: true });
      shell.addEventListener("pointerleave", () => (ctrl.hovered = false), { signal, passive: true });
      marquees.push(ctrl);
    });
  }

  const refreshMarqueeWidths = () => {
    for (const m of marquees) {
      const next = m.track.scrollWidth / 2;
      if (next > 0) m.halfWidth = next;
    }
  };
  let marqueeResize: ResizeObserver | null = null;
  if (marquees.length > 0) {
    // Late-loading logos/fonts change the track width without a window resize.
    if (typeof ResizeObserver !== "undefined") {
      marqueeResize = new ResizeObserver(refreshMarqueeWidths);
      marquees.forEach((m) => marqueeResize?.observe(m.track));
    } else {
      window.addEventListener("resize", refreshMarqueeWidths, { passive: true, signal });
    }
    // Skip per-frame work for marquees that are off screen.
    if (typeof IntersectionObserver !== "undefined") {
      const marqueeIo = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const ctrl = marquees.find((m) => m.track === entry.target);
            if (ctrl) ctrl.visible = entry.isIntersecting;
          }
        },
        { rootMargin: "120px 0px" },
      );
      marquees.forEach((m) => marqueeIo.observe(m.track));
      observers.push(marqueeIo);
    }
  }

  if (!reduced) {
    lenis = new Lenis({
      lerp: feel.lerp,
      wheelMultiplier: feel.wheelMultiplier,
      touchMultiplier: 1.35,
      smoothWheel: true,
      autoRaf: false,
    });
    window.__lenis = lenis;
    if (intro.active) {
      lenis.stop();
      afterIntro(() => lenis?.start());
    }

    lenis.on("scroll", (e: Lenis) => {
      scrollState.velocity = e.velocity || 0;
      scrollState.direction = (e.direction as 1 | -1 | 0) || 0;
      updateScrollChrome(e.scroll, Math.abs(e.velocity) > 0.25);
      ScrollTrigger.update();
    });

    tickFn = (time: number, deltaTime: number) => {
      lenis?.raf(time * 1000);
      const dtSec = Math.min(0.05, Math.max(0.001, (deltaTime || 16.67) / 1000));
      const dtFactor = Math.min(2.5, dtSec * 60);

      // Smoothly damp velocity for consumers (HeroStage 3D tilt, marquee boost)
      const targetV = lenis?.velocity || 0;
      scrollState.smoothVelocity +=
        (targetV - scrollState.smoothVelocity) * (1 - Math.pow(1 - 0.08, dtFactor));

      // Advance velocity-reactive bidirectional marquees
      for (const m of marquees) {
        if (!m.visible) continue;
        if (Math.abs(targetV) > 2.2) {
          const sign = m.track.dataset.marqueeReverse === "true" ? -1 : 1;
          m.dir = (targetV > 0 ? 1 : -1) * sign;
        }
        const clampedV = Math.max(-75, Math.min(75, targetV));
        const targetBoost = clampedV * 6.5 * (m.track.dataset.marqueeReverse === "true" ? -1 : 1);
        m.smoothBoost += (targetBoost - m.smoothBoost) * (1 - Math.pow(1 - 0.07, dtFactor));

        const cruise = (m.hovered ? m.baseSpeed * 0.28 : m.baseSpeed) * m.dir;
        m.x -= (cruise + m.smoothBoost) * dtSec;
        if (m.x <= -m.halfWidth) m.x += m.halfWidth;
        if (m.x > 0) m.x -= m.halfWidth;
        m.track.style.transform = `translate3d(${m.x.toFixed(2)}px, 0, 0)`;
      }
    };
    gsap.ticker.add(tickFn);
    gsap.ticker.lagSmoothing(0);
  } else {
    window.__lenis = null;
    window.addEventListener(
      "scroll",
      () => updateScrollChrome(window.scrollY || 0, true),
      { passive: true, signal },
    );
  }
  // First paint of this page: put the header in its scroll state without animating.
  syncHeaderInstantly();
  updateScrollChrome(window.scrollY || 0, false);

  // Back-to-top & smooth anchor links
  document.querySelectorAll<HTMLElement>("[data-scroll-top]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        playUiTone("pop");
        scrollState.scrollTo(0, { duration: 1.15 });
      },
      { signal },
    );
  });

  // Pages dispatch this after filtering/re-flowing content (work grid, blog list):
  // re-measure triggers so un-hidden items get their entrance instead of staying at opacity 0.
  let layoutRaf = 0;
  window.addEventListener(
    "studio:layout-change",
    () => {
      if (layoutRaf) return;
      layoutRaf = requestAnimationFrame(() => {
        layoutRaf = 0;
        lenis?.resize();
        ScrollTrigger.refresh();
        updateScrollChrome(window.scrollY || 0, false);
      });
    },
    { signal },
  );

  // Pause/resume Lenis when fullscreen menu or modal opens
  window.addEventListener(
    "studio:scroll-lock",
    (ev: Event) => {
      const locked = Boolean((ev as CustomEvent<{ locked: boolean }>).detail?.locked);
      if (locked) lenis?.stop();
      else lenis?.start();
    },
    { signal },
  );

  // 2. Language cookie persistence on direct SEO hreflang link click
  document.querySelectorAll<HTMLAnchorElement>("[data-set-locale]").forEach((a) => {
    a.addEventListener(
      "click",
      () => {
        const lang = a.dataset.setLocale;
        if (lang === "zh-CN" || lang === "en") {
          const secure = location.protocol === "https:" ? "; Secure" : "";
          document.cookie = `site_locale=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
        }
        playUiTone("tick");
      },
      { signal },
    );
  });

  // 3. Motion, sound, focus mode, and visitor theme toggles
  document.querySelectorAll<HTMLButtonElement>("[data-motion-toggle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const next = isReducedMotion() ? "full" : "reduced";
        writeStorage(MOTION_KEY, next);
        syncMotionUi();
        mountStudioEngine(true);
      },
      { signal },
    );
  });

  document.querySelectorAll<HTMLButtonElement>("[data-sound-toggle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const next = isSoundEnabled() ? "off" : "on";
        writeStorage(SOUND_KEY, next);
        syncSoundUi();
        if (next === "on") playUiTone("pop");
      },
      { signal },
    );
  });

  document.querySelectorAll<HTMLButtonElement>("[data-focus-toggle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const active = document.documentElement.classList.toggle("is-focus-reading");
        btn.setAttribute("aria-pressed", String(active));
        btn.dataset.state = active ? "on" : "off";
        playUiTone("tick");
      },
      { signal },
    );
  });

  document.querySelectorAll<HTMLButtonElement>("[data-theme-cycle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        // Visitors get a plain light/dark switch. "Light" is the site's own light look
        // (the admin default, usually Editorial with its dark bands), so every click
        // visibly changes the page; the old 3-step cycle had an Editorial -> Light step
        // that only changed the dark bands and looked like a dead click.
        const defaultMode = document.documentElement.dataset.defaultThemeMode || "editorial";
        const current = document.documentElement.dataset.themeMode || defaultMode;
        const lightMode = defaultMode === "dark" ? "editorial" : defaultMode;
        const next = current === "dark" ? lightMode : "dark";
        document.documentElement.dataset.themeMode = next;
        writeStorage(THEME_KEY, next === defaultMode ? null : next);
        syncThemeUi();
        playUiTone("tick");
      },
      { signal },
    );
  });

  // 4. Live studio clock
  const clocks = Array.from(document.querySelectorAll<HTMLElement>("[data-studio-clock]"));
  if (clocks.length > 0) {
    const updateClock = () => {
      for (const el of clocks) {
        const tz = el.dataset.timezone || "Asia/Shanghai";
        try {
          el.textContent = new Intl.DateTimeFormat("en-GB", {
            timeZone: tz,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          }).format(new Date());
        } catch {
          el.textContent = "UTC+8";
        }
      }
    };
    updateClock();
    timers.push(window.setInterval(updateClock, 1000));
  }

  // 5. Copy-to-clipboard triggers + markdown code copy buttons
  document.querySelectorAll<HTMLElement>("[data-copy-text]").forEach((btn) => {
    btn.addEventListener(
      "click",
      async () => {
        const text = btn.dataset.copyText || "";
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          btn.dataset.copied = "true";
          playUiTone("pop");
          timers.push(window.setTimeout(() => delete btn.dataset.copied, 1800));
        } catch {
          if (text.includes("@")) location.href = `mailto:${text}`;
        }
      },
      { signal },
    );
  });

  const isZh = document.documentElement.lang === "zh-CN";
  document.querySelectorAll<HTMLPreElement>(".studio-prose pre").forEach((pre) => {
    if (pre.querySelector(".code-copy-btn")) return;
    pre.classList.add("has-copy-btn");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "code-copy-btn";
    btn.textContent = isZh ? "复制" : "Copy";
    btn.addEventListener(
      "click",
      async () => {
        const code = pre.querySelector("code")?.innerText ?? pre.innerText;
        try {
          await navigator.clipboard.writeText(code.trimEnd());
          btn.classList.add("is-copied");
          btn.textContent = isZh ? "已复制" : "Copied";
          playUiTone("pop");
          timers.push(
            window.setTimeout(() => {
              btn.classList.remove("is-copied");
              btn.textContent = isZh ? "复制" : "Copy";
            }, 1600),
          );
        } catch {
          // ignore
        }
      },
      { signal },
    );
    pre.appendChild(btn);
  });

  // 6. Auto-build TOC links on article pages
  const tocContainer = document.querySelector<HTMLElement>("[data-article-toc]");
  const prose = document.querySelector<HTMLElement>(".studio-prose");
  if (tocContainer && prose) {
    const headings = Array.from(prose.querySelectorAll<HTMLHeadingElement>("h2, h3"));
    if (headings.length >= 2) {
      const list = document.createElement("ul");
      list.className = "space-y-1.5 text-[13px]";
      const used = new Set<string>();
      headings.forEach((h, i) => {
        const base =
          (h.id ||
            (h.textContent || "")
              .trim()
              .toLowerCase()
              .replace(/[^\p{L}\p{N}]+/gu, "-")
              .replace(/^-|-$/g, "")) ||
          `sec-${i + 1}`;
        let id = base;
        let n = 2;
        while (used.has(id)) id = `${base}-${n++}`;
        used.add(id);
        h.id = id;
        const li = document.createElement("li");
        if (h.tagName === "H3") li.className = "pl-3";
        const link = document.createElement("a");
        link.href = `#${id}`;
        link.textContent = h.textContent || "";
        link.className =
          "toc-link block py-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors";
        link.dataset.tocTarget = id;
        li.appendChild(link);
        list.appendChild(li);
      });
      tocContainer.innerHTML = "";
      tocContainer.appendChild(list);
      tocContainer.closest<HTMLElement>("[data-toc-wrap]")?.removeAttribute("hidden");

      const tocIo = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const activeId = entry.target.id;
            tocContainer
              .querySelectorAll<HTMLAnchorElement>("[data-toc-target]")
              .forEach((a) => {
                const on = a.dataset.tocTarget === activeId;
                a.style.color = on ? "var(--band-accent)" : "";
                a.style.fontWeight = on ? "600" : "";
              });
          }
        },
        { rootMargin: "-15% 0px -70% 0px", threshold: 0 },
      );
      headings.forEach((h) => tocIo.observe(h));
      observers.push(tocIo);
    }
  }

  // 7. Radial cursor fill tracking on .studio-btn
  if (finePointer && !reduced) {
    document.querySelectorAll<HTMLElement>(".studio-btn").forEach((btn) => {
      btn.addEventListener(
        "pointerenter",
        (ev) => {
          const r = btn.getBoundingClientRect();
          btn.style.setProperty("--rx", `${ev.clientX - r.left}px`);
          btn.style.setProperty("--ry", `${ev.clientY - r.top}px`);
          playUiTone("tick");
        },
        { passive: true, signal },
      );
      btn.addEventListener(
        "pointermove",
        (ev) => {
          const r = btn.getBoundingClientRect();
          btn.style.setProperty("--rx", `${ev.clientX - r.left}px`);
          btn.style.setProperty("--ry", `${ev.clientY - r.top}px`);
        },
        { passive: true, signal },
      );
    });
  }

  // 8. Playful multiplayer cursor + paper planes. Desktop fine pointer with
  //    motion on; the planes take off once the intro loader has gone.
  const fxCleanups: Array<() => void> = [];
  // Hero typewriter (all devices; static first word under reduced motion).
  document.querySelectorAll<HTMLElement>("[data-typewriter]").forEach((el) => {
    fxCleanups.push(mountTypewriter(el, { signal, reduced, ready: introDone }));
  });
  if (finePointer && !reduced) {
    fxCleanups.push(mountMultiplayerCursor({ signal, label: isZh ? "你" : "You" }));
    // Mouse ripple background in every textured section.
    fxCleanups.push(mountFluidField({ signal }));
    if (window.innerWidth >= 768) {
      afterIntro(() => fxCleanups.push(mountPaperPlanes({ signal, isZh })));
    }
  }

  // 8b. Damped 3D pointer tilt on [data-tilt] cards (desktop fine pointer only).
  //     rotateX/rotateY follow the pointer with k = 7/s and ease back to rest on leave.
  const tiltCards = finePointer && !reduced
    ? Array.from(document.querySelectorAll<HTMLElement>("[data-tilt]"))
    : [];
  const tiltTicks: Array<(time: number, deltaTime: number) => void> = [];
  tiltCards.forEach((card) => {
    const maxDeg = Number(card.dataset.tilt) || 4;
    const TILT_K = 7;
    let rx = 0;
    let ry = 0;
    let trx = 0;
    let try_ = 0;
    let running = false;

    const tick = (_time: number, deltaTime: number) => {
      // Let the entrance tween own the transform until it finishes.
      if (card.classList.contains("motion-entering")) return;
      const dt = tickerDt(deltaTime);
      rx = damp(rx, trx, TILT_K, dt);
      ry = damp(ry, try_, TILT_K, dt);
      const atRest = trx === 0 && try_ === 0;
      if (Math.abs(trx - rx) < 0.01 && Math.abs(try_ - ry) < 0.01) {
        rx = trx;
        ry = try_;
        gsap.ticker.remove(tick);
        running = false;
      }
      card.style.transform =
        atRest && !running
          ? ""
          : `perspective(1100px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
    };
    tiltTicks.push(tick);

    const kick = () => {
      if (!running) {
        running = true;
        gsap.ticker.add(tick);
      }
    };

    card.addEventListener(
      "pointermove",
      (ev) => {
        if (ev.pointerType !== "mouse") return;
        const r = card.getBoundingClientRect();
        const px = (ev.clientX - r.left) / Math.max(1, r.width) - 0.5;
        const py = (ev.clientY - r.top) / Math.max(1, r.height) - 0.5;
        // Wide cards tilt less around Y so the motion feels the same size on every card.
        const aspect = Math.min(1, r.height / Math.max(1, r.width) * 1.6);
        trx = -py * maxDeg;
        try_ = px * maxDeg * aspect;
        kick();
      },
      { passive: true, signal },
    );
    card.addEventListener(
      "pointerleave",
      () => {
        trx = 0;
        try_ = 0;
        kick();
      },
      { passive: true, signal },
    );
  });

  // 9. Standard [data-reveal] observer (with early trigger top 86% + fallback)
  const revealEls = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
  const showEl = (el: HTMLElement) => {
    if (el.classList.contains("is-in")) return;
    el.classList.add("is-in");
    const delay = Number(el.dataset.revealDelay || "0") || 0;
    timers.push(window.setTimeout(() => el.classList.add("is-in-done"), 820 + delay));
  };

  if (reduced || typeof IntersectionObserver === "undefined") {
    revealEls.forEach((el) => el.classList.add("is-in", "is-in-done"));
  } else if (revealEls.length > 0) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            showEl(entry.target as HTMLElement);
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.01 },
    );
    const vh = window.innerHeight || 900;
    revealEls.forEach((el) => {
      const delay = el.dataset.revealDelay;
      if (delay) el.style.setProperty("--reveal-delay", `${delay}ms`);
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.98) {
        afterIntro(() => showEl(el), 20);
      } else {
        io.observe(el);
      }
    });
    observers.push(io);
    afterIntro(() => {
      const curVh = window.innerHeight || 900;
      revealEls.forEach((el) => {
        if (el.getBoundingClientRect().top < curVh * 1.12) showEl(el);
      });
    }, 950);
  }

  // 10. GSAP ScrollTrigger Triple-Damped Choreography (M2, M5, M7)
  const gsapCtx = !reduced
    ? gsap.context(() => {
        const sf = feel.scrubFactor;

        // M5a: Hero eyebrow ASCII scramble (once per mount)
        document.querySelectorAll<HTMLElement>("[data-scramble]").forEach((el) => {
          afterIntro(() => runAsciiScramble(el, signal), 80);
        });

        // M5b: Character cascade on every display heading: masked lines,
        // letters rise with a per-line offset. React islands are skipped so hydration
        // never sees a changed DOM.
        const vh = window.innerHeight || 900;
        document
          .querySelectorAll<HTMLElement>("[data-split-reveal], .display-hero, .display-section")
          .forEach((heading) => {
            if (heading.closest("astro-island, [data-split-ignore], [data-intro-curtain]")) return;
            const lines = splitCascade(heading);
            if (lines.length === 0) return;
            const isAboveFold = heading.getBoundingClientRect().top < vh * 0.9;
            if (isAboveFold) {
              // Hold the letters below their masks until the loader has gone.
              gsap.set(lines.flatMap((l) => l.chars), { yPercent: 115, opacity: 0 });
              afterIntro(() => gsapCtx?.add(() => cascadeIn(lines, { delay: 0.05 })));
            } else {
              cascadeIn(lines, {
                scrollTrigger: { trigger: heading, start: "top 85%", once: true },
              });
            }
          });

        // M2: Hero exit curtain dim & scale-down
        document.querySelectorAll<HTMLElement>("[data-hero-curtain]").forEach((heroSec) => {
          const inner = heroSec.querySelector<HTMLElement>("[data-hero-inner]");
          const shade = heroSec.querySelector<HTMLElement>("[data-hero-shade]");
          if (inner) {
            gsap.to(inner, {
              scale: 0.962,
              y: 48,
              ease: "none",
              scrollTrigger: {
                trigger: heroSec,
                start: "top top",
                end: "bottom top",
                scrub: 1.0 * sf,
                invalidateOnRefresh: true,
              },
            });
          }
          if (shade) {
            gsap.to(shade, {
              opacity: 0.34,
              ease: "none",
              scrollTrigger: {
                trigger: heroSec,
                start: "top top",
                end: "bottom top",
                scrub: 0.9 * sf,
                invalidateOnRefresh: true,
              },
            });
          }
        });

        // M2b: Flying hero card - homepage hero card docks into Selected Work.
        fxCleanups.push(
          mountCardFlight({
            scrub: 0.9 * sf,
            brand: document.documentElement.dataset.brand || "",
          }),
        );

        // M7a: Giant horizontal scrubbed display statement
        document.querySelectorAll<HTMLElement>("[data-scrub-x]").forEach((track) => {
          const fromPct = Number(track.dataset.scrubFrom ?? "4");
          const toPct = Number(track.dataset.scrubTo ?? "-22");
          gsap.fromTo(
            track,
            { xPercent: fromPct },
            {
              xPercent: toPct,
              ease: "none",
              scrollTrigger: {
                trigger: track.parentElement || track,
                start: "top bottom",
                end: "bottom top",
                scrub: 1.1 * sf,
                invalidateOnRefresh: true,
              },
            },
          );
        });

        // M7b: Media reveal scale-settle (1.12 -> 1.0) + secondary-damped parallax
        document.querySelectorAll<HTMLElement>("[data-media-reveal]").forEach((box) => {
          const img = box.querySelector<HTMLElement>("img");
          if (!img) return;
          // A CSS transition on `transform` would re-smooth every scrub frame (laggy parallax).
          img.style.transitionProperty = "scale";
          gsap.fromTo(
            img,
            { scale: 1.12, yPercent: -4 },
            {
              scale: 1.0,
              yPercent: 4,
              ease: "none",
              scrollTrigger: {
                trigger: box,
                start: "top bottom",
                end: "bottom top",
                scrub: 1.0 * sf,
                invalidateOnRefresh: true,
              },
            },
          );
        });

        // General secondary-damped [data-parallax] (never instant scrub:true!)
        document.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
          const amount = Number(el.dataset.parallax || "32");
          gsap.fromTo(
            el,
            { y: -amount * 0.5 },
            {
              y: amount * 0.5,
              ease: "none",
              scrollTrigger: {
                trigger: el.parentElement || el,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.95 * sf,
                invalidateOnRefresh: true,
              },
            },
          );
        });

        // M7c: Subtle batch stagger entrance for card grids & writing rows
        // Skip the card a shared-element transition is landing on: the view transition
        // shows it live, so hiding it for the entrance would blank the morph.
        const inSharedMorph = (el: HTMLElement) =>
          el.matches("[style*='view-transition-name']") ||
          !!el.querySelector("[style*='view-transition-name']");
        const staggerItems = Array.from(
          document.querySelectorAll<HTMLElement>("[data-stagger-item]"),
        ).filter((el) => !inSharedMorph(el));
        if (staggerItems.length > 0) {
          const revealBatch = (batch: Element[]) => {
            const pending = batch.filter((el) => el.classList.contains("motion-entering"));
            if (pending.length === 0) return;
            gsap.to(pending, {
              y: 0,
              opacity: 1,
              duration: 0.78,
              stagger: 0.07,
              ease: "expo.out",
              clearProps: "transform,opacity",
              onComplete: () => pending.forEach((el) => el.classList.remove("motion-entering")),
            });
          };
          // .motion-entering disables CSS transitions so they do not smear the tween.
          staggerItems.forEach((el) => el.classList.add("motion-entering"));
          gsap.set(staggerItems, { y: 30, opacity: 0 });
          ScrollTrigger.batch(staggerItems, {
            start: "top 86%",
            once: true,
            onEnter: revealBatch,
          });
          // Items already above the viewport (restored scroll, anchor jump) never "enter".
          timers.push(
            window.setTimeout(() => {
              revealBatch(staggerItems.filter((el) => el.getBoundingClientRect().bottom < 0));
            }, 900),
          );
        }

        // Subtle spring pop-in on Hero availability badge
        document.querySelectorAll<HTMLElement>("[data-spring-pop]").forEach((badge) => {
          gsap.set(badge, { scale: 0.86, opacity: 0, y: 10 });
          afterIntro(() =>
            gsapCtx?.add(() =>
              gsap.to(badge, {
                scale: 1,
                opacity: 1,
                y: 0,
                duration: 0.62,
                delay: 0.04,
                ease: "back.out(1.6)",
                clearProps: "transform",
              }),
            ),
          );
        });

        // Refresh ScrollTrigger once fonts / dynamic islands settle
        timers.push(window.setTimeout(() => ScrollTrigger.refresh(), 350));
      })
    : null;

  // 11. Fullscreen numbered menu overlay
  const menuOverlay = document.querySelector<HTMLElement>("[data-menu-overlay]");
  const setMenuOpen = (open: boolean) => {
    if (!menuOverlay) return;
    menuOverlay.hidden = !open;
    menuOverlay.dataset.open = String(open);
    document.documentElement.classList.toggle("overflow-hidden", open);
    window.dispatchEvent(
      new CustomEvent("studio:scroll-lock", { detail: { locked: open } }),
    );
    document
      .querySelectorAll<HTMLButtonElement>("[data-menu-toggle]")
      .forEach((b) => b.setAttribute("aria-expanded", String(open)));
    if (open && !reduced) {
      const links = menuOverlay.querySelectorAll<HTMLElement>(".menu-big-link");
      gsap.fromTo(
        links,
        { y: 26, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.52,
          stagger: 0.04,
          ease: "expo.out",
          clearProps: "transform",
        },
      );
    }
    playUiTone(open ? "pop" : "tick");
  };

  document.querySelectorAll<HTMLButtonElement>("[data-menu-toggle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const isOpen = menuOverlay?.dataset.open === "true";
        setMenuOpen(!isOpen);
      },
      { signal },
    );
  });

  menuOverlay?.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => setMenuOpen(false), { signal });
  });

  window.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key === "Escape" && menuOverlay?.dataset.open === "true") {
        setMenuOpen(false);
      }
    },
    { signal },
  );

  cleanupActive = () => {
    abort.abort();
    intro.cleanup();
    timers.forEach((t) => clearTimeout(t));
    if (idleThumbTimer) clearTimeout(idleThumbTimer);
    observers.forEach((o) => o.disconnect());
    fxCleanups.forEach((fn) => fn());
    tiltTicks.forEach((t) => gsap.ticker.remove(t));
    tiltCards.forEach((card) => card.style.removeProperty("transform"));
    marqueeResize?.disconnect();
    if (layoutRaf) cancelAnimationFrame(layoutRaf);
    if (tickFn) gsap.ticker.remove(tickFn);
    for (const m of marquees) {
      m.track.classList.remove("is-js-driven");
      m.track.style.removeProperty("transform");
    }
    lenis?.destroy();
    window.__lenis = null;
    // Reverting the context kills only the ScrollTriggers this engine created, so the
    // pinned ProcessDial / other islands survive a motion-toggle re-mount.
    gsapCtx?.revert();
    document
      .querySelectorAll(".motion-entering")
      .forEach((el) => el.classList.remove("motion-entering"));
    document.documentElement.classList.remove("overflow-hidden");
    document.documentElement.classList.remove("is-focus-reading");
  };
}

/** Set the header's collapsed state for the current scroll position with transitions
 *  off for two frames, so a page that opens scrolled (hash link, back, reload) shows
 *  the right bar at once instead of animating into it. */
function syncHeaderInstantly() {
  const header = document.querySelector<HTMLElement>("[data-studio-header]");
  if (!header) return;
  header.classList.add("is-instant");
  header.classList.toggle("is-scrolled", (window.scrollY || 0) > 80);
  void header.offsetWidth; // commit the state before transitions come back
  requestAnimationFrame(() =>
    requestAnimationFrame(() => header.classList.remove("is-instant")),
  );
}

// Freeze smooth-scroll inertia as soon as a navigation starts, so the old page holds
// still while the next one loads and its view-transition snapshot is taken.
document.addEventListener("astro:before-preparation", () => {
  // Pin the target to where we are; lenis.stop() would add overflow:hidden and remove
  // the scrollbar, shifting the whole page sideways during the transition.
  const lenis = window.__lenis;
  if (lenis) lenis.scrollTo(lenis.scroll, { immediate: true, force: true });
});

document.addEventListener("astro:before-swap", () => {
  cleanupActive?.();
  cleanupActive = null;
  mountedMain = null;
  // The whole page is being replaced: drop any trigger an island forgot to clean up.
  ScrollTrigger.getAll().forEach((st) => st.kill());
});

// The client router copies <html> attributes from the incoming page, which drops the
// `js` class set by the inline head script; restore it before the new page paints.
document.addEventListener("astro:after-swap", () => {
  document.documentElement.classList.add("js");
  // The router has already scrolled (top, hash target or history position): match the
  // new header to it before the view transition captures the new page.
  syncHeaderInstantly();
});

document.addEventListener("astro:page-load", () => {
  document.documentElement.classList.add("js");
  mountStudioEngine(false);
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => mountStudioEngine(false), {
    once: true,
  });
} else {
  mountStudioEngine(false);
}
