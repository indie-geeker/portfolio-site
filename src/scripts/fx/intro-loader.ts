import gsap from "gsap";
import { cascadeIn, cascadeOut, splitCascade } from "./text-cascade";

/**
 * Rolling-digit intro loader, once per browser session.
 *
 * - Two digit columns roll to the current percentage (tens 0.9 s, units 0.7 s, power2.out).
 * - The percentage follows real milestones (DOM ready, fonts, window load) and creeps
 *   +1 every 110 ms between them, so it never stalls or jumps to 100 too early.
 * - Exit: digits roll to 99, the text flies up (power3.in), and the panel wipes upward.
 *   The returned promise resolves as the wipe begins, so the page's own reveals start
 *   while the panel is still leaving.
 */

const SESSION_KEY = "studio-intro-seen";
const MIN_SHOW_MS = 1300;
const MAX_SHOW_MS = 4500;

export interface IntroLoader {
  /** Resolves when the page content may start its entrance. */
  done: Promise<void>;
  /** True when the loader actually plays this time. */
  active: boolean;
  cleanup: () => void;
}

function hasSeen(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    // ignore
  }
}

export function mountIntroLoader(el: HTMLElement | null, reduced: boolean): IntroLoader {
  const skip =
    !el ||
    reduced ||
    hasSeen() ||
    document.documentElement.classList.contains("skip-intro");
  if (skip) {
    el?.remove();
    return { done: Promise.resolve(), active: false, cleanup: () => {} };
  }
  markSeen();

  const root = document.documentElement;
  const tensCol = el.querySelector<HTMLElement>("[data-intro-tens]");
  const unitsCol = el.querySelector<HTMLElement>("[data-intro-units]");
  const textLines = Array.from(el.querySelectorAll<HTMLElement>("[data-intro-text]"));
  const started = performance.now();
  const timers: number[] = [];
  let shown = 0;
  let cap = 8;
  let finished = false;
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((r) => (resolveDone = r));

  root.classList.add("intro-playing");
  el.classList.add("is-active");

  const split = textLines.map((line) => splitCascade(line));
  const entrance = gsap.timeline();
  split.forEach((lines, i) => entrance.add(cascadeIn(lines), i * 0.12));

  const show = (value: number) => {
    const v = Math.max(0, Math.min(99, Math.round(value)));
    if (v === shown) return;
    shown = v;
    if (tensCol) {
      gsap.to(tensCol, { yPercent: -Math.floor(v / 10) * 10, duration: 0.9, ease: "power2.out", overwrite: true });
    }
    if (unitsCol) {
      gsap.to(unitsCol, { yPercent: -(v % 10) * 10, duration: 0.7, ease: "power2.out", overwrite: true });
    }
  };

  // Creep toward the current milestone cap so the counter always moves.
  const creep = window.setInterval(() => {
    if (shown < cap) show(shown + 1);
  }, 110);
  timers.push(creep);

  const raise = (to: number) => {
    cap = Math.max(cap, to);
    if (shown < cap - 12) show(cap - 12); // catch up quickly after a big milestone
  };

  const domReady = document.readyState !== "loading"
    ? Promise.resolve()
    : new Promise<void>((r) => document.addEventListener("DOMContentLoaded", () => r(), { once: true }));
  const fontsReady = (document.fonts?.ready ?? Promise.resolve()).then(() => undefined);
  const windowLoaded = document.readyState === "complete"
    ? Promise.resolve()
    : new Promise<void>((r) => window.addEventListener("load", () => r(), { once: true }));

  void domReady.then(() => raise(30));
  void fontsReady.then(() => raise(62));
  void windowLoaded.then(() => raise(92));

  const exit = () => {
    if (finished) return;
    finished = true;
    clearInterval(creep);
    show(99);

    const tl = gsap.timeline({
      delay: 0.25,
      onComplete: () => {
        el.remove();
        root.classList.remove("intro-playing");
      },
    });
    split.forEach((lines, i) => tl.add(cascadeOut(lines), i * 0.06));
    tl.to(
      el,
      { clipPath: "inset(0% 0% 100% 0%)", duration: 0.95, ease: "expo.inOut" },
      0.45,
    );
    tl.call(() => {
      root.classList.remove("intro-playing");
      resolveDone();
    }, undefined, 0.62);
  };

  void Promise.all([domReady, fontsReady, windowLoaded]).then(() => {
    const wait = Math.max(0, MIN_SHOW_MS - (performance.now() - started));
    timers.push(window.setTimeout(exit, wait));
  });
  timers.push(window.setTimeout(exit, MAX_SHOW_MS)); // failsafe for a slow asset

  return {
    done,
    active: true,
    cleanup: () => {
      timers.forEach((t) => clearTimeout(t));
      clearInterval(creep);
      entrance.kill();
      if (!finished) {
        finished = true;
        el.remove();
      }
      root.classList.remove("intro-playing");
      resolveDone();
    },
  };
}
