import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import type { Locale } from "../../lib/i18n";
import { damp, tickerDt } from "../../scripts/motion-math";

export interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  year: string;
  href: string;
  cover?: string | null;
}

interface Props {
  locale: Locale;
  slides: HeroSlide[];
  projectCount: number;
  postCount: number;
  workHref: string;
  /** Cards shown when no product is featured; configured in /admin/settings → 首屏. */
  fallbackCards?: { id: string; title: string; subtitle: string; tag: string }[];
}

/** Mirrors the site's motion switch (html[data-motion]) plus the OS setting, live. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () =>
      setReduced(
        root.dataset.motion === "reduced" ||
          (root.dataset.motion !== "full" && media.matches),
      );
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    media.addEventListener("change", read);
    return () => {
      mo.disconnect();
      media.removeEventListener("change", read);
    };
  }, []);
  return reduced;
}

interface Pose {
  x: number;
  y: number;
  r: number; // rotateZ, deg
  s: number;
  rx: number;
  ry: number;
}

const ZERO: Pose = { x: 0, y: 0, r: 0, s: 1, rx: 0, ry: 0 };
const AUTO_MS = 5600; // auto-advance period while the visitor is not interacting
const LEAVE_MS = 220; // how long a card swings out before it tucks in behind the stack
const STAGGER_MS = 70; // gap between cards when several leave at once (dot jumps)
const DRAG_SLOP = 6; // movement (px) before a press turns into a drag instead of a click
const TOUCH_LOCK_Y = 14; // vertical travel (px) before touch yields to page scroll
const SWIPE_PX = 48; // drag distance that counts as a swipe
const FLICK_PX = 18; // a shorter drag still counts when flicked fast enough
const FLICK_V = 0.24; // px/ms (~240 px/s)
const VEL_WINDOW_MS = 140; // trailing velocity window & pause staleness cutoff

/** Pose of a card that has been thrown off the stack (dir -1 = left, 1 = right). */
function outPose(dir: number, k = 0, x = dir * 280): Pose {
  return { x, y: 36 + k * 8, r: dir * 16, s: 0.94, rx: 0, ry: dir * 16 };
}

function poseTransform(p: Pose): string {
  return (
    `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) rotate(${p.r.toFixed(2)}deg) ` +
    `rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) scale(${p.s.toFixed(4)})`
  );
}

interface Flight {
  until: number;
  dir: number;
  x: number;
}

/** Resting pose for a card `d` places down the stack; `fan` spreads the deck on hover. */
function restPose(d: number, fan: boolean): Pose {
  if (d === 0) return { ...ZERO };
  if (fan) {
    return { x: d * 34, y: -d * 22, r: d * 4.5, s: 1 - d * 0.04, rx: 0, ry: 0 };
  }
  const side = d % 2 === 1 ? -1 : 1;
  return { x: side * d * 4, y: -d * 15, r: side * (1.6 + d * 1.3), s: 1 - d * 0.05, rx: 0, ry: 0 };
}

/**
 * Hero card deck. The top card follows the pointer (translate + tilt), the cards
 * behind trail it with less travel and a softer spring (depth parallax), and the
 * whole stack fans out while hovered. Advancing swings the top card out to the left
 * and tucks it in at the back; the top card can also be dragged sideways to swipe:
 * swipe left for the next card, swipe right to bring the previous one back.
 * Every card eases toward its target pose on the shared GSAP ticker, so there is a
 * single source of motion and the loop sleeps once everything has settled.
 * The top card carries [data-hero-card], which the scroll card-flight picks up.
 */
export default function HeroStage({ locale, slides, projectCount, postCount, workHref, fallbackCards: configured }: Props) {
  const isZh = locale === "zh-CN";
  const reduced = useReducedMotion();

  const hasSlides = slides.length > 0;
  const builtInFallback: HeroSlide[] = [
    {
      id: "craft-fullstack",
      title: isZh ? "全栈产品工程" : "Full-Stack Architecture",
      subtitle: "TypeScript · Astro / React · Node · SQLite / Postgres",
      tag: "01 / SYSTEM",
      year: "2026",
      href: workHref,
    },
    {
      id: "craft-motion",
      title: isZh ? "交互与动效系统" : "Motion & Interface Craft",
      subtitle: isZh
        ? "Lenis 指数阻尼 · GSAP Scrub · WebGL · 60fps 降级"
        : "Lenis lerp · GSAP Scrub · WebGL · Reduced-motion safe",
      tag: "02 / MOTION",
      year: "2026",
      href: workHref,
    },
    {
      id: "craft-custom",
      title: isZh ? "软件定制与 AI 工作流" : "Custom Software & AI",
      subtitle: isZh
        ? "私有化后台 · 业务自动化 · 完整源码交付"
        : "Self-hosted CMS · Workflow automation · Clean IP handover",
      tag: "03 / SHIP",
      year: "2026",
      href: workHref,
    },
    {
      id: "craft-writing",
      title: isZh ? "工程写作与笔记" : "Engineering Notes",
      subtitle: isZh ? "架构取舍 · 性能调优 · 产品复盘" : "Architecture trade-offs · Performance · Post-mortems",
      tag: "04 / WRITE",
      year: "2026",
      href: workHref,
    },
  ];
  const fallbackCards: HeroSlide[] = configured?.length
    ? configured.map((card) => ({ ...card, year: String(new Date().getFullYear()), href: workHref }))
    : builtInFallback;
  const items = (hasSlides ? slides : fallbackCards).slice(0, 4);
  const n = items.length;

  // order[d] = index into items of the card sitting d places down the stack. The ref is
  // the source of truth (updated synchronously, so rapid clicks all count); the state
  // copy drives rendering.
  const [order, setOrder] = useState<number[]>(() => items.map((_, i) => i));
  const orderRef = useRef(order);

  const deckRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const poses = useRef<Pose[]>(items.map((_, d) => restPose(d, false)));
  const pointer = useRef({ u: 0, v: 0, inside: false });
  const drag = useRef<{
    active: boolean;
    id: number;
    pointerType: string;
    x0: number;
    y0: number;
    t0: number;
    dx: number;
    dy: number;
    axis: "none" | "x" | "y";
    moved: boolean;
    captured: boolean;
    sawButtonDown: boolean;
    samples: Array<{ x: number; t: number }>;
  }>({
    active: false,
    id: -1,
    pointerType: "mouse",
    x0: 0,
    y0: 0,
    t0: 0,
    dx: 0,
    dy: 0,
    axis: "none",
    moved: false,
    captured: false,
    sawButtonDown: false,
    samples: [],
  });
  const detachWindowDrag = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false);
  const suppressTimer = useRef<number | null>(null);
  // Cards currently thrown off the top: they keep the highest z-index and the out pose
  // until `until`, then slide in behind the rest. Map order = order they left in.
  const flights = useRef(new Map<number, Flight>());
  const wakeRef = useRef<() => void>(() => {});
  const lastInteract = useRef(0);

  const clearClickSuppression = useCallback(() => {
    suppressClick.current = false;
    if (suppressTimer.current !== null) {
      window.clearTimeout(suppressTimer.current);
      suppressTimer.current = null;
    }
  }, []);

  const armClickSuppression = useCallback(() => {
    suppressClick.current = true;
    if (suppressTimer.current !== null) window.clearTimeout(suppressTimer.current);
    suppressTimer.current = window.setTimeout(() => {
      suppressClick.current = false;
      suppressTimer.current = null;
    }, 400);
  }, []);

  const resetDrag = useCallback(() => {
    detachWindowDrag.current?.();
    detachWindowDrag.current = null;
    const dr = drag.current;
    if (dr.captured && dr.id !== -1) {
      try {
        if (deckRef.current?.hasPointerCapture?.(dr.id)) {
          deckRef.current.releasePointerCapture(dr.id);
        }
      } catch {
        // ignore if capture was already released
      }
    }
    dr.active = false;
    dr.id = -1;
    dr.dx = 0;
    dr.dy = 0;
    dr.axis = "none";
    dr.moved = false;
    dr.captured = false;
    dr.sawButtonDown = false;
    dr.samples = [];
  }, []);

  useEffect(
    () => () => {
      resetDrag();
      clearClickSuppression();
    },
    [resetDrag, clearClickSuppression],
  );

  /** z-index for card `idx` at depth `d`, keeping cards in flight above the stack. */
  const zFor = (idx: number, d: number) => {
    const f = flights.current;
    if (f.has(idx)) {
      const keys = Array.from(f.keys());
      return 2 * n - keys.indexOf(idx);
    }
    return n - d;
  };

  const commit = (next: number[]) => {
    orderRef.current = next;
    setOrder(next);
    wakeRef.current();
  };

  /** Send the top `steps` cards to the back, each thrown off toward `dir`. */
  const throwTop = useCallback(
    (steps: number, dir: number) => {
      if (n < 2 || steps < 1) return;
      resetDrag();
      lastInteract.current = performance.now();
      let next = orderRef.current.slice();
      const now = performance.now();
      for (let k = 0; k < steps; k++) {
        const top = next[0];
        next = [...next.slice(1), top];
        if (!reduced) {
          flights.current.delete(top);
          const curX = poses.current[top]?.x ?? 0;
          const extra = Math.sign(curX) === Math.sign(dir) ? Math.abs(curX) + 40 : 0;
          const x = dir * Math.min(460, Math.max(280, extra));
          flights.current.set(top, { until: now + LEAVE_MS + k * STAGGER_MS, dir, x });
          // Never let a departing card block rapid consecutive drags on the new top card.
          const el = cardRefs.current[top];
          if (el) el.style.pointerEvents = "none";
        }
      }
      commit(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [n, reduced, resetDrag],
  );

  /** Bring the bottom card back on top, sliding in from the left. */
  const pullBack = useCallback(() => {
    if (n < 2) return;
    resetDrag();
    lastInteract.current = performance.now();
    const cur = orderRef.current;
    const last = cur[cur.length - 1];
    const wasFlying = flights.current.delete(last);
    const lastEl = cardRefs.current[last];
    if (lastEl) lastEl.style.pointerEvents = "";
    if (!reduced && !wasFlying) {
      const entry = outPose(-1);
      poses.current[last] = entry;
      // Sync the DOM transform before React promotes z-index, avoiding a 1-frame flash at the back pose.
      if (lastEl) lastEl.style.transform = poseTransform(entry);
    }
    commit([last, ...cur.slice(0, -1)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, reduced, resetDrag]);

  const advance = useCallback(
    (dir: 1 | -1 = 1) => (dir === 1 ? throwTop(1, -1) : pullBack()),
    [throwTop, pullBack],
  );

  const bringToFront = useCallback(
    (idx: number) => {
      const d = orderRef.current.indexOf(idx);
      if (d > 0) throwTop(d, -1);
    },
    [throwTop],
  );

  // One loop for the whole deck: damp each card toward its target pose.
  useEffect(() => {
    const apply = (idx: number, p: Pose, d: number) => {
      const el = cardRefs.current[idx];
      if (!el) return;
      el.style.transform = poseTransform(p);
      el.style.zIndex = String(zFor(idx, d));
      el.style.pointerEvents = flights.current.has(idx) ? "none" : "";
    };

    if (reduced) {
      orderRef.current.forEach((idx, d) => {
        poses.current[idx] = restPose(d, false);
        apply(idx, poses.current[idx], d);
      });
      wakeRef.current = () => {
        orderRef.current.forEach((idx, d) => apply(idx, restPose(d, false), d));
      };
      return;
    }

    let running = false;
    let onScreen = true;

    const target = (idx: number, d: number, now: number): Pose => {
      const { u, v, inside } = pointer.current;
      const fl = flights.current.get(idx);
      if (fl && now < fl.until) {
        const k = Array.from(flights.current.keys()).indexOf(idx);
        return outPose(fl.dir, k, fl.x);
      }
      const base = restPose(d, inside && n > 1);
      const f = Math.max(0.15, 1 - d * 0.32); // closer cards travel further
      const t: Pose = {
        x: base.x + u * 22 * f,
        y: base.y + v * 14 * f,
        r: base.r + u * 1.5 * f,
        s: base.s + (inside && d === 0 ? 0.02 : 0),
        rx: -v * 9 * f,
        ry: u * 12 * f,
      };
      if (drag.current.active && drag.current.axis === "x") {
        const dx = drag.current.dx;
        if (d === 0) {
          t.x += dx;
          t.r += Math.max(-22, Math.min(22, dx * 0.05));
          t.ry += Math.max(-24, Math.min(24, dx * 0.04));
        } else if (d === 1 && dx < 0) {
          // Gently bring the next card forward as the top card is dragged toward the threshold.
          const pull = Math.min(1, Math.abs(dx) / SWIPE_PX);
          t.s += 0.025 * pull;
          t.y *= 1 - 0.35 * pull;
        }
      }
      return t;
    };

    const tick = (_time: number, deltaMs: number) => {
      const dt = tickerDt(deltaMs);
      const now = performance.now();
      let settled = true;
      flights.current.forEach((fl, idx) => {
        if (now >= fl.until) flights.current.delete(idx);
      });
      orderRef.current.forEach((idx, d) => {
        const p = poses.current[idx];
        const t = target(idx, d, now);
        const flying = flights.current.has(idx);
        const draggingTop = d === 0 && drag.current.active && drag.current.axis === "x";
        const k = flying ? 12 : d === 0 ? 10 : 6 - Math.min(3, d);
        (Object.keys(t) as Array<keyof Pose>).forEach((key) => {
          const rate = draggingTop ? (key === "x" ? 48 : 24) : k;
          p[key] = damp(p[key], t[key], rate, dt);
          if (Math.abs(p[key] - t[key]) > (key === "s" ? 0.0005 : 0.03)) settled = false;
        });
        apply(idx, p, d);
      });
      if (flights.current.size) settled = false;
      if (settled) {
        gsap.ticker.remove(tick);
        running = false;
      }
    };

    const wake = () => {
      if (!running && onScreen) {
        running = true;
        gsap.ticker.add(tick);
      }
    };
    wakeRef.current = wake;

    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) wake();
      else if (running) {
        gsap.ticker.remove(tick);
        running = false;
      }
    });
    if (deckRef.current) io.observe(deckRef.current);
    wake();

    return () => {
      io.disconnect();
      gsap.ticker.remove(tick);
      running = false;
    };
  }, [reduced, n]);

  // Gentle auto-advance while nobody is touching the deck and the tab is visible.
  useEffect(() => {
    if (reduced || n < 2) return;
    const id = window.setInterval(() => {
      if (document.hidden || pointer.current.inside || drag.current.active) return;
      if (deckRef.current?.parentElement?.contains(document.activeElement)) return;
      if (performance.now() - lastInteract.current < AUTO_MS) return;
      const r = deckRef.current?.getBoundingClientRect();
      if (!r || r.bottom < 0 || r.top > window.innerHeight) return;
      // Card flight hides the top card while it is in the air: leave the deck alone.
      if (cardRefs.current[orderRef.current[0]]?.style.visibility === "hidden") return;
      advance(1);
    }, AUTO_MS);
    return () => window.clearInterval(id);
  }, [reduced, n, advance]);

  const syncHoverPointer = (clientX: number, clientY: number) => {
    const el = deckRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    pointer.current.u = Math.max(-1, Math.min(1, ((clientX - r.left) / Math.max(1, r.width) - 0.5) * 2));
    pointer.current.v = Math.max(-1, Math.min(1, ((clientY - r.top) / Math.max(1, r.height) - 0.5) * 2));
    pointer.current.inside = true;
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (ev.pointerType === "touch" || drag.current.active) return;
    syncHoverPointer(ev.clientX, ev.clientY);
    wakeRef.current();
  };

  const onPointerLeave = () => {
    // Keep the deck fanned while the user is actively dragging past its bounds.
    if (drag.current.active) return;
    pointer.current = { u: 0, v: 0, inside: false };
    wakeRef.current();
  };

  /**
   * Track active drags on `window` rather than relying solely on element pointer capture.
   * Pointer capture is deferred until horizontal motion exceeds DRAG_SLOP so plain clicks
   * still hit the underlying <a>, and if capture is lost mid-whip (window edge, Safari/OS
   * interruption) the window listeners keep tracking and still honor the swipe.
   */
  const onDeckPointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (n < 2 || drag.current.active) return;
    if (ev.pointerType === "mouse" && (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.altKey)) return;
    if (cardRefs.current[orderRef.current[0]]?.style.visibility === "hidden") return;

    clearClickSuppression();
    const startT = performance.now();
    drag.current = {
      active: true,
      id: ev.pointerId,
      pointerType: ev.pointerType,
      x0: ev.clientX,
      y0: ev.clientY,
      t0: startT,
      dx: 0,
      dy: 0,
      axis: "none",
      moved: false,
      captured: false,
      sawButtonDown: (ev.buttons & 1) !== 0,
      samples: [{ x: ev.clientX, t: startT }],
    };

    const finishDrag = (endX: number, endY: number, isCancel: boolean) => {
      const dr = drag.current;
      if (!dr.active) return;
      const now = performance.now();
      const pointerType = dr.pointerType;
      const axis = dr.axis;
      // On cancel/blur, browsers may report (0, 0); always trust the last real move delta.
      const rawDx = isCancel ? dr.dx : endX - dr.x0;
      const rawDy = isCancel ? dr.dy : endY - dr.y0;
      const verticalScroll =
        axis === "y" ||
        (pointerType === "touch" && axis === "none" && Math.abs(rawDy) > Math.abs(rawDx) * 1.5);
      const dx = verticalScroll ? 0 : rawDx;
      const moved = !verticalScroll && (dr.moved || (!isCancel && Math.abs(dx) > DRAG_SLOP));

      const samples = dr.samples;
      const lastSample = samples[samples.length - 1] ?? { x: dr.x0, t: dr.t0 };
      const lastX = isCancel ? lastSample.x : endX;
      const lastT = isCancel ? lastSample.t : now;
      let ref = samples[0] ?? lastSample;
      for (let i = samples.length - 1; i >= 0; i--) {
        ref = samples[i];
        if (lastT - ref.t >= 45) break;
      }
      const stale = now - lastSample.t > VEL_WINDOW_MS;
      const span = lastT - ref.t;
      const trailV = stale || span <= 0 ? 0 : (lastX - ref.x) / span;
      const totalDt = lastT - dr.t0;
      const avgV = !stale && totalDt > 0 && totalDt < 220 ? dx / totalDt : 0;
      const sameDir = (v: number) => v !== 0 && Math.sign(v) === Math.sign(dx);
      const peakV = Math.max(
        sameDir(trailV) ? Math.abs(trailV) : 0,
        sameDir(avgV) ? Math.abs(avgV) : 0,
      );
      const flicked = Math.abs(dx) >= FLICK_PX && peakV >= FLICK_V;
      const swiped =
        !verticalScroll &&
        (isCancel
          ? pointerType === "touch"
            ? axis === "x" && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(rawDy) * 1.25
            : axis === "x" && (Math.abs(dx) >= SWIPE_PX || flicked)
          : Math.abs(dx) >= SWIPE_PX || flicked);

      resetDrag();
      if (pointerType === "touch" || isCancel) {
        pointer.current = { u: 0, v: 0, inside: false };
      } else if (deckRef.current) {
        const r = deckRef.current.getBoundingClientRect();
        if (endX < r.left || endX > r.right || endY < r.top || endY > r.bottom) {
          pointer.current = { u: 0, v: 0, inside: false };
        }
      }
      if (moved || swiped) armClickSuppression();
      if (swiped) {
        if (dx < 0) throwTop(1, -1);
        else pullBack();
      }
      wakeRef.current();
    };

    const onWinMove = (e: PointerEvent) => {
      const dr = drag.current;
      if (!dr.active || e.pointerId !== dr.id) return;
      // Button was released outside the window without delivering pointerup.
      if (e.pointerType === "mouse" && dr.sawButtonDown && (e.buttons & 1) === 0) {
        finishDrag(dr.x0 + dr.dx, dr.y0 + dr.dy, true);
        return;
      }
      if (e.pointerType === "mouse" && (e.buttons & 1) !== 0) dr.sawButtonDown = true;
      if (e.pointerType !== "touch") syncHoverPointer(e.clientX, e.clientY);
      const rawDx = e.clientX - dr.x0;
      const rawDy = e.clientY - dr.y0;
      if (dr.axis === "none") {
        if (e.pointerType === "touch" && Math.abs(rawDy) > TOUCH_LOCK_Y && Math.abs(rawDy) > Math.abs(rawDx) * 1.5) {
          dr.axis = "y";
          dr.dx = 0;
          wakeRef.current();
          return;
        }
        if (Math.abs(rawDx) > DRAG_SLOP) {
          dr.axis = "x";
          dr.moved = true;
          try {
            deckRef.current?.setPointerCapture?.(e.pointerId);
            dr.captured = true;
          } catch {
            // window listeners continue tracking even if pointer capture is unavailable
          }
        }
      }
      if (dr.axis === "y") return;
      dr.dx = rawDx;
      dr.dy = rawDy;
      const now = performance.now();
      dr.samples.push({ x: e.clientX, t: now });
      while (dr.samples.length > 2 && now - dr.samples[0].t > VEL_WINDOW_MS) {
        dr.samples.shift();
      }
      wakeRef.current();
    };

    const onWinUp = (e: PointerEvent) => {
      if (!drag.current.active || e.pointerId !== drag.current.id) return;
      finishDrag(e.clientX, e.clientY, false);
    };

    const onWinCancel = (e: PointerEvent) => {
      if (!drag.current.active || e.pointerId !== drag.current.id) return;
      finishDrag(e.clientX, e.clientY, true);
    };

    const onWinMouseUp = (e: MouseEvent) => {
      if (!drag.current.active || drag.current.pointerType !== "mouse") return;
      finishDrag(e.clientX, e.clientY, false);
    };

    const onWinBlur = () => {
      const dr = drag.current;
      if (!dr.active) return;
      finishDrag(dr.x0 + dr.dx, dr.y0 + dr.dy, true);
    };

    window.addEventListener("pointermove", onWinMove);
    window.addEventListener("pointerup", onWinUp);
    window.addEventListener("pointercancel", onWinCancel);
    window.addEventListener("mouseup", onWinMouseUp);
    window.addEventListener("blur", onWinBlur);
    detachWindowDrag.current = () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinCancel);
      window.removeEventListener("mouseup", onWinMouseUp);
      window.removeEventListener("blur", onWinBlur);
    };
  };

  const onCardClick = (ev: React.MouseEvent<HTMLAnchorElement>, idx: number, d: number) => {
    // Must check before `d > 0`: a post-swipe click can target the card that just moved behind the stack.
    if (suppressClick.current) {
      clearClickSuppression();
      ev.preventDefault();
      return;
    }
    if (d > 0) {
      // A peeking card comes to the front instead of navigating.
      ev.preventDefault();
      bringToFront(idx);
    }
  };

  const onStepperKey = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      advance(1);
    } else if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      advance(-1);
    }
  };

  const depthOf = (idx: number) => order.indexOf(idx);
  const topIdx = order[0];

  return (
    <div className="hero-deck-wrap select-none">
      <div
        ref={deckRef}
        className="hero-deck"
        onPointerDown={onDeckPointerDown}
        onLostPointerCapture={() => {
          drag.current.captured = false;
        }}
        onKeyDownCapture={(ev) => {
          if (ev.key === "Enter" || ev.key === " ") clearClickSuppression();
        }}
        onClickCapture={(ev) => {
          if (!suppressClick.current) return;
          clearClickSuppression();
          ev.preventDefault();
          ev.stopPropagation();
        }}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        {items.map((item, idx) => {
          const d = depthOf(idx);
          const top = d === 0;
          return (
            <a
              key={item.id}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              href={item.href}
              className={`hero-deck__card hero-deck__card--t${idx % 4}${top ? " is-top" : ""}`}
              data-hero-card={top ? "" : undefined}
              data-shared={hasSlides ? `work-${item.id}` : `deck-${item.id}`}
              data-cursor={top ? (isZh ? "查看" : "VIEW") : isZh ? "切换" : "BRING UP"}
              aria-hidden={top ? undefined : true}
              tabIndex={top ? 0 : -1}
              draggable={false}
              onMouseDown={(ev) => {
                // Prevent native <a> link drag / text selection on fast mouse drags across browsers.
                if (ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey) {
                  ev.preventDefault();
                }
              }}
              onDragStart={(ev) => ev.preventDefault()}
              onClick={(ev) => onCardClick(ev, idx, d)}
              style={{
                zIndex: zFor(idx, d),
                pointerEvents: flights.current.has(idx) ? "none" : undefined,
              }}
            >
              <span className="hero-deck__meta">
                <span>{item.tag}</span>
                <span className="tabular-nums">{item.year}</span>
              </span>

              <span className="hero-deck__art" aria-hidden="true">
                {item.cover ? (
                  <img src={item.cover} alt="" loading={top ? "eager" : "lazy"} draggable={false} />
                ) : (
                  <>
                    <span className="hero-deck__glyph">/</span>
                    <span className="hero-deck__num">{String(idx + 1).padStart(2, "0")}</span>
                  </>
                )}
              </span>

              <span className="hero-deck__foot">
                <span className="min-w-0">
                  <span className="hero-deck__title">{item.title}</span>
                  <span className="hero-deck__sub">{item.subtitle}</span>
                </span>
                <span className="hero-deck__go" aria-hidden="true">↗</span>
              </span>
            </a>
          );
        })}
      </div>

      <div className="hero-deck__bar">
        <div
          className="flex items-center gap-1.5"
          role="group"
          aria-label={isZh ? "切换展示卡片" : "Switch showcase card"}
          onKeyDown={onStepperKey}
        >
          {items.map((item, i) => {
            const on = i === topIdx;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                aria-label={`${i + 1} / ${n}: ${item.title}`}
                onClick={() => bringToFront(i)}
                className="h-1.5 rounded-full cursor-pointer"
                style={{
                  width: on ? "28px" : "8px",
                  background: on ? "var(--accent)" : "color-mix(in srgb, var(--ink) 22%, transparent)",
                  transition: "width 0.42s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.25s ease",
                }}
              />
            );
          })}
        </div>

        <span className="font-mono-label text-[11px] text-[var(--muted)] tabular-nums hidden sm:inline">
          {String(projectCount).padStart(2, "0")} {isZh ? "作品" : "WORK"} · {String(postCount).padStart(2, "0")}{" "}
          {isZh ? "文章" : "NOTES"}
        </span>

        {n > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => advance(-1)}
              aria-label={isZh ? "上一张" : "Previous card"}
              className="pop-badge hero-deck__arrow"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => advance(1)}
              aria-label={isZh ? "下一张" : "Next card"}
              className="pop-badge hero-deck__arrow"
            >
              →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
