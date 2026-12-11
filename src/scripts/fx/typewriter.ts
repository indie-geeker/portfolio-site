/**
 * Typewriter phrase rotator for [data-typewriter] elements.
 *
 * Markup:
 *   <p data-typewriter data-words='["one","two"]'>
 *     Prefix
 *     <span class="word">
 *       <span data-typewriter-sizer>longest word</span>   (invisible, reserves the width)
 *       <span><span data-typewriter-text>one</span><span class="caret"></span></span>
 *     </span>
 *   </p>
 * The sizer keeps the line's width and baseline fixed, so typing never reflows the
 * hero. The sizer is re-measured once fonts load in case another word is wider.
 *
 * Types each word at a slightly irregular human pace, holds it, deletes it faster,
 * then moves to the next. It waits for `ready` (the intro loader), pauses while the
 * element is off screen or the tab is hidden, and under reduced motion simply shows
 * the first word. Screen readers get one static sentence via an sr-only copy.
 */

const TYPE_MIN = 55; // ms per character
const TYPE_MAX = 90;
const DELETE_MS = 32;
const HOLD_MS = 1700;
const GAP_MS = 380; // empty pause between words

export function mountTypewriter(
  el: HTMLElement,
  opts: { signal: AbortSignal; reduced: boolean; ready?: Promise<unknown> },
): () => void {
  const target = el.querySelector<HTMLElement>("[data-typewriter-text]");
  if (!target || el.dataset.typewriterReady === "true") return () => {};

  let words: string[] = [];
  try {
    const parsed = JSON.parse(el.dataset.words || "[]");
    if (Array.isArray(parsed)) words = parsed.map(String).filter(Boolean);
  } catch {
    words = [];
  }
  if (!words.length) words = [target.textContent?.trim() || ""];
  el.dataset.typewriterReady = "true";

  // Reserve the widest word (by rendered width, not character count).
  const sizer = el.querySelector<HTMLElement>("[data-typewriter-sizer]");
  const fitSizer = () => {
    if (!sizer) return;
    let widest = sizer.textContent || "";
    let best = 0;
    const probe = sizer.cloneNode() as HTMLElement;
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;";
    sizer.parentElement?.appendChild(probe);
    for (const w of words) {
      probe.textContent = w;
      const width = probe.getBoundingClientRect().width;
      if (width > best) {
        best = width;
        widest = w;
      }
    }
    probe.remove();
    sizer.textContent = widest;
  };
  fitSizer();
  void document.fonts?.ready.then(fitSizer);

  // One readable sentence for assistive tech; the animated text is hidden from it.
  const bare = el.cloneNode(true) as HTMLElement;
  bare.querySelectorAll("[data-typewriter-sizer], [data-typewriter-text]").forEach((n) => n.remove());
  const prefix = (bare.textContent || "").replace(/\s+/g, " ").trim();
  const sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = `${prefix} ${words.join(", ")}`.trim();
  Array.from(el.childNodes).forEach((n) => {
    if (n.nodeType === Node.ELEMENT_NODE) (n as HTMLElement).setAttribute("aria-hidden", "true");
  });
  // Wrap loose prefix text so it can be hidden from assistive tech as well.
  Array.from(el.childNodes).forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
      const span = document.createElement("span");
      span.setAttribute("aria-hidden", "true");
      span.textContent = n.textContent;
      el.replaceChild(span, n);
    }
  });
  el.appendChild(sr);

  target.textContent = words[0];
  if (opts.reduced || words.length < 2) {
    return () => {
      sr.remove();
      delete el.dataset.typewriterReady;
    };
  }

  let timer = 0;
  let visible = true;
  let pendingStep: (() => void) | null = null;
  let wordIdx = 0;
  let chars = words[0].length;
  let mode: "hold" | "delete" | "type" = "hold";

  const graphemes = (s: string) => Array.from(s);

  const schedule = (fn: () => void, ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (opts.signal.aborted) return;
      if (!visible || document.hidden) {
        pendingStep = fn; // resume exactly here when we come back
        return;
      }
      fn();
    }, ms);
  };

  const step = () => {
    const word = graphemes(words[wordIdx]);
    if (mode === "hold") {
      mode = "delete";
      el.classList.remove("is-typing");
      schedule(step, HOLD_MS);
      return;
    }
    if (mode === "delete") {
      el.classList.add("is-typing");
      chars--;
      target.textContent = word.slice(0, Math.max(0, chars)).join("");
      if (chars <= 0) {
        mode = "type";
        wordIdx = (wordIdx + 1) % words.length;
        schedule(step, GAP_MS);
      } else schedule(step, DELETE_MS);
      return;
    }
    // type
    chars++;
    target.textContent = word.slice(0, chars).join("");
    if (chars >= word.length) {
      mode = "hold";
      schedule(step, 0);
    } else {
      // Slightly irregular rhythm, with a small breath after spaces.
      const ch = word[chars - 1];
      const base = TYPE_MIN + Math.random() * (TYPE_MAX - TYPE_MIN);
      schedule(step, ch === " " ? base + 70 : base);
    }
  };

  const resume = () => {
    if (pendingStep && visible && !document.hidden) {
      const fn = pendingStep;
      pendingStep = null;
      fn();
    }
  };

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    resume();
  });
  io.observe(el);
  document.addEventListener("visibilitychange", resume, { signal: opts.signal });

  void Promise.resolve(opts.ready).then(() => {
    if (!opts.signal.aborted) schedule(step, 900);
  });

  return () => {
    window.clearTimeout(timer);
    io.disconnect();
    sr.remove();
    el.classList.remove("is-typing");
    delete el.dataset.typewriterReady;
  };
}
