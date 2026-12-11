import gsap from "gsap";
import { damp, tickerDt } from "../motion-math";

/**
 * Playful "multiplayer" cursor: an arrow that tracks the pointer
 * tightly and a name tag that trails behind it. Horizontal speed tilts both, the tag
 * swinging the opposite way like a pendulum; a click squashes them and releases with
 * an elastic bounce. Over [data-cursor] targets the tag shows that label instead
 * (this replaces the old contextual cursor pill).
 *
 * Desktop fine pointers only. Text inputs, selects and iframes keep the native cursor.
 */

const ARROW_K = 30; // ~quickTo 0.12 s
const TAG_K = 8; // ~quickTo 0.45 s
const ARROW_ROT_K = 7;
const TAG_ROT_K = 5;
const NATIVE_CURSOR_SELECTOR =
  "input:not([type='checkbox'],[type='radio'],[type='range'],[type='submit'],[type='button'],[type='reset']), textarea, select, [contenteditable='true'], iframe";

export function mountMultiplayerCursor(opts: { signal: AbortSignal; label: string }): () => void {
  const { signal } = opts;
  const root = document.documentElement;

  const wrap = document.createElement("div");
  wrap.className = "mp-cursor";
  wrap.setAttribute("aria-hidden", "true");
  const arrow = document.createElement("div");
  arrow.className = "mp-cursor__arrow";
  arrow.innerHTML =
    '<svg viewBox="0 0 22 24" width="22" height="24"><path d="M3 2.2 L3 19.4 L7.7 15.1 L10.8 21.6 L13.9 20.2 L10.9 13.8 L17.3 13.6 Z"/></svg>';
  const tag = document.createElement("div");
  tag.className = "mp-cursor__tag";
  const labelEl = document.createElement("span");
  labelEl.className = "mp-cursor__label";
  labelEl.textContent = opts.label;
  tag.appendChild(labelEl);
  wrap.append(arrow, tag);
  document.body.appendChild(wrap);
  root.classList.add("mp-cursor-on");

  let tx = -200;
  let ty = -200;
  let ax = tx;
  let ay = ty;
  let gx = tx;
  let gy = ty;
  let prevAx = ax;
  let rotA = 0;
  let rotT = 0;
  let seen = false;
  let running = false;
  const press = { v: 1 };

  const tick = (_time: number, deltaMs: number) => {
    const dt = tickerDt(deltaMs);
    ax = damp(ax, tx, ARROW_K, dt);
    ay = damp(ay, ty, ARROW_K, dt);
    gx = damp(gx, tx, TAG_K, dt);
    gy = damp(gy, ty, TAG_K, dt);

    // Horizontal speed in "px per 60 fps frame", the unit the tilt factors were tuned in.
    const vx = (ax - prevAx) / (dt * 60);
    prevAx = ax;
    rotA = damp(rotA, Math.max(-35, Math.min(35, 2 * vx)), ARROW_ROT_K, dt);
    rotT = damp(rotT, Math.max(-16, Math.min(16, -0.9 * vx)), TAG_ROT_K, dt);

    const s = press.v;
    arrow.style.transform = `translate3d(${(ax - 3).toFixed(1)}px, ${(ay - 2).toFixed(1)}px, 0) rotate(${rotA.toFixed(2)}deg) scale(${s.toFixed(3)})`;
    tag.style.transform = `translate3d(${(gx + 16).toFixed(1)}px, ${(gy + 22).toFixed(1)}px, 0) rotate(${rotT.toFixed(2)}deg) scale(${(0.92 + 0.08 * s).toFixed(3)})`;

    const settled =
      Math.abs(tx - ax) < 0.2 &&
      Math.abs(ty - ay) < 0.2 &&
      Math.abs(tx - gx) < 0.3 &&
      Math.abs(ty - gy) < 0.3 &&
      Math.abs(rotA) < 0.05 &&
      Math.abs(rotT) < 0.05 &&
      Math.abs(press.v - 1) < 0.001;
    if (settled) {
      gsap.ticker.remove(tick);
      running = false;
    }
  };

  const kick = () => {
    if (!running) {
      running = true;
      gsap.ticker.add(tick);
    }
  };

  let currentLabel = opts.label;
  const syncTarget = (el: Element | null) => {
    const native = el?.closest(NATIVE_CURSOR_SELECTOR);
    wrap.classList.toggle("is-hidden", Boolean(native));
    const contextual = el?.closest<HTMLElement>("[data-cursor]")?.dataset.cursor?.trim() || "";
    const next = contextual || opts.label;
    if (next !== currentLabel) {
      currentLabel = next;
      labelEl.textContent = next;
    }
    tag.classList.toggle("is-context", Boolean(contextual));
    wrap.classList.toggle(
      "is-link",
      Boolean(el?.closest("a, button, [role='button'], summary, label")),
    );
  };

  window.addEventListener(
    "pointermove",
    (ev) => {
      if (ev.pointerType !== "mouse" && ev.pointerType !== "pen") return;
      tx = ev.clientX;
      ty = ev.clientY;
      if (!seen) {
        // First sighting: appear at the pointer instead of flying in from the corner.
        seen = true;
        ax = gx = prevAx = tx;
        ay = gy = ty;
        wrap.classList.add("is-visible");
      }
      syncTarget(ev.target as Element | null);
      kick();
    },
    { passive: true, signal },
  );

  // Content moves under a still pointer while scrolling; re-check during the scroll and
  // once more after it settles (late changes such as the hero card landing back home).
  let settleTimer = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (!seen) return;
      syncTarget(document.elementFromPoint(tx, ty));
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => syncTarget(document.elementFromPoint(tx, ty)), 220);
    },
    { passive: true, signal },
  );

  window.addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.pointerType !== "mouse" && ev.pointerType !== "pen") return;
      gsap.to(press, { v: 0.8, duration: 0.12, ease: "power2.out", overwrite: true, onUpdate: kick });
    },
    { passive: true, signal },
  );
  window.addEventListener(
    "pointerup",
    () => {
      gsap.to(press, { v: 1, duration: 0.6, ease: "elastic.out(1, 0.4)", overwrite: true, onUpdate: kick });
    },
    { passive: true, signal },
  );

  root.addEventListener("pointerleave", () => wrap.classList.remove("is-visible"), { passive: true, signal });
  root.addEventListener(
    "pointerenter",
    () => {
      if (seen) wrap.classList.add("is-visible");
    },
    { passive: true, signal },
  );

  return () => {
    clearTimeout(settleTimer);
    gsap.ticker.remove(tick);
    gsap.killTweensOf(press);
    wrap.remove();
    root.classList.remove("mp-cursor-on");
  };
}
