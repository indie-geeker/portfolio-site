import gsap from "gsap";

/**
 * Flying hero card. As the visitor scrolls out of the hero, the
 * showcase card ([data-hero-card]) lifts off, flips once to show its back face, swings
 * along an arc and lands tilted in the dock ([data-card-dock]) beside the "Selected
 * work" heading. Scrolling back reverses the flight. Desktop (>= 1024 px) only.
 *
 * The flight is a scrubbed tween of one progress value, so it inherits the site's
 * scroll-feel smoothing. Positions are measured from layout offsets (not bounding
 * rects), so the hero's own scroll transforms never skew the path.
 */

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Phase = "home" | "flying" | "docked";

function layoutBox(el: HTMLElement): Box {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mountCardFlight(opts: { scrub: number; brand: string }): () => void {
  // The hero deck moves [data-hero-card] to whichever card is on top, so the card is
  // looked up again each time it leaves; all deck cards share one layout box.
  const card = document.querySelector<HTMLElement>("[data-hero-card]");
  const currentCard = () => document.querySelector<HTMLElement>("[data-hero-card]") ?? card;
  let flownCard: HTMLElement | null = null;
  const dock = document.querySelector<HTMLElement>("[data-card-dock]");
  const hero = card?.closest<HTMLElement>("section");
  if (!card || !dock || !hero) return () => {};
  if (!window.matchMedia("(min-width: 1024px)").matches) return () => {};

  dock.classList.add("is-armed");

  const flyer = document.createElement("div");
  flyer.className = "card-flyer";
  flyer.setAttribute("aria-hidden", "true");
  const front = document.createElement("div");
  front.className = "card-flyer__face";
  const back = document.createElement("div");
  back.className = "card-flyer__face card-flyer__face--back";
  const slash = document.createElement("span");
  slash.className = "card-flyer__slash";
  slash.textContent = "/";
  const brand = document.createElement("span");
  brand.className = "card-flyer__brand";
  brand.textContent = opts.brand;
  back.append(slash, brand);
  flyer.append(front, back);
  document.body.appendChild(flyer);

  // The landed card is a real link to the same place as the hero card it copies, so a
  // click there navigates (and morphs, via data-shared) like a click on the original.
  const docked = document.createElement("a");
  docked.className = "card-dock__card";
  docked.tabIndex = -1;
  dock.appendChild(docked);

  let start: Box = layoutBox(card);
  let end: Box = layoutBox(dock);
  let phase: Phase = "home";
  const state = { p: 0 };

  const cloneCard = (src: HTMLElement) => {
    // Copy as a <div>: the docked copy sits inside a link, and links must not nest.
    const clone = document.createElement("div");
    clone.className = src.className;
    clone.innerHTML = src.innerHTML;
    clone.removeAttribute("data-hero-card");
    clone.removeAttribute("data-shared");
    clone.style.zIndex = "";
    clone.removeAttribute("href");
    clone.removeAttribute("data-cursor");
    clone.style.transform = "";
    clone.classList.add("card-clone");
    clone.setAttribute("tabindex", "-1");
    clone.querySelectorAll(".hero-card-swap").forEach((n) => n.classList.remove("hero-card-swap"));
    clone.querySelectorAll("a, button").forEach((n) => n.setAttribute("tabindex", "-1"));
    return clone;
  };

  const measure = () => {
    start = layoutBox(card);
    // Faces and the docked copy use the card's own corner radius, so nothing shows
    // around its rounded corners in flight.
    const radius = getComputedStyle(currentCard() ?? card).borderTopLeftRadius || "16px";
    flyer.style.setProperty("--flyer-radius", radius);
    docked.style.setProperty("--flyer-radius", radius);
    const aspect = start.h / Math.max(1, start.w);
    dock.style.height = `${Math.round(dock.offsetWidth * aspect)}px`;
    end = layoutBox(dock);
    flyer.style.width = `${start.w}px`;
    flyer.style.height = `${start.h}px`;
    docked.style.width = `${start.w}px`;
    docked.style.height = `${start.h}px`;
    docked.style.transform = `scale(${(end.w / Math.max(1, start.w)).toFixed(4)})`;
  };
  measure();

  const setPhase = (next: Phase) => {
    if (next === phase) return;
    if (next !== "home" && phase === "home") {
      // Freshly copy the card each time it leaves, so the current slide flies.
      const src = currentCard() ?? card;
      flownCard = src;
      front.replaceChildren(cloneCard(src));
      docked.replaceChildren(cloneCard(src));
      const href = src.getAttribute("href");
      if (href) docked.setAttribute("href", href);
      else docked.removeAttribute("href");
      if (src.dataset.shared) docked.dataset.shared = src.dataset.shared;
      else delete docked.dataset.shared;
      if (src.dataset.cursor) docked.dataset.cursor = src.dataset.cursor;
    }
    phase = next;
    if (flownCard) flownCard.style.visibility = next === "home" ? "" : "hidden";
    if (next === "home") flownCard = null;
    flyer.classList.toggle("is-flying", next === "flying");
    dock.classList.toggle("is-docked", next === "docked");
  };

  const render = () => {
    const p = state.p;
    if (p <= 0.002) return setPhase("home");
    if (p >= 0.998) return setPhase("docked");
    setPhase("flying");

    const e = easeInOutCubic(p);
    const arc = Math.sin(Math.PI * e);
    const sx = start.x + start.w / 2;
    const sy = start.y + start.h / 2;
    const ex = end.x + end.w / 2;
    const ey = end.y + end.h / 2;
    // Bow away from the straight line toward the open side of the page.
    const bow = (ex < sx ? 1 : -1) * window.innerWidth * 0.08;
    const cx = lerp(sx, ex, e) + arc * bow;
    const cy = lerp(sy, ey, e) - arc * 36;
    const scale = lerp(1, end.w / Math.max(1, start.w), e) * (1 + 0.06 * arc);
    const rotY = 360 * e;
    const rotX = 9 * arc;
    const rotZ = lerp(0, -4, e) + 5 * Math.sin(2 * Math.PI * e);

    flyer.style.transform =
      `translate3d(${(cx - window.scrollX - start.w / 2).toFixed(1)}px, ${(cy - window.scrollY - start.h / 2).toFixed(1)}px, 0) ` +
      `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${rotZ.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
  };

  const tween = gsap.to(state, {
    p: 1,
    ease: "none",
    onUpdate: render,
    scrollTrigger: {
      trigger: hero,
      start: "top top",
      endTrigger: dock,
      end: "center 58%",
      scrub: opts.scrub,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: render,
      onUpdate: render, // the flyer is fixed, so it must follow raw scroll too
    },
  });

  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
    flyer.remove();
    docked.remove();
    dock.classList.remove("is-armed", "is-docked");
    dock.style.removeProperty("height");
    if (flownCard) flownCard.style.visibility = "";
  };
}
