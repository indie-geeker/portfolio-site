import gsap from "gsap";
import { damp, tickerDt } from "../motion-math";

/**
 * Paper planes: two small planes patrol the viewport as steering
 * agents. Each flies at constant speed toward a random waypoint, turning at most
 * `maxTurn` rad/s, banking with its turn rate, and leaving a dashed trail that fades.
 * After a few legs it exits through an edge and comes back later. Clicking a plane
 * "shoos" it: a word pops, a few particles burst, the plane loops once with a
 * squash-and-stretch and leaves fast.
 */

type Stage = "away" | "patrol" | "exit" | "loop";

interface TrailPoint {
  x: number;
  y: number;
  t: number;
  d: number; // cumulative distance, keeps the dash pattern anchored to the path
}

interface Plane {
  el: HTMLElement;
  body: HTMLElement;
  shadow: HTMLElement;
  color: string;
  speed: number;
  maxTurn: number;
  x: number;
  y: number;
  heading: number;
  turnRate: number; // rad/s, damped so the heading never snaps
  bank: number;
  phase: number; // wander noise phase
  side: -1 | 1; // which gutter it prefers (left/right of the reading column)
  stage: Stage;
  legs: number;
  legTarget: number;
  tx: number;
  ty: number;
  awayUntil: number;
  loopStart: number;
  loopDir: number;
  shooed: boolean;
  trail: TrailPoint[];
  dist: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
  color: string;
}

const TRAIL_LIFE = 1.6; // s
const LOOP_TIME = 0.8; // s
const SIZE = 48; // px, square box; the plane's centre of mass sits at its centre
const HALF = SIZE / 2;

/** Dart seen from above, nose on +x so `rotate(heading)` points it where it flies.
 *  Two wings in two tones of the plane's colour, a darker keel fold underneath,
 *  and a light crease along the spine. `uid` keeps gradient ids unique per plane. */
const planeSvg = (uid: string) =>
  `<svg viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" aria-hidden="true">` +
  `<defs>` +
  `<linearGradient id="pw-a-${uid}" x1="0" y1="0" x2="1" y2="1">` +
  `<stop offset="0" stop-color="color-mix(in srgb, currentColor 55%, white)"/>` +
  `<stop offset="1" stop-color="currentColor"/></linearGradient>` +
  `<linearGradient id="pw-b-${uid}" x1="0" y1="1" x2="1" y2="0">` +
  `<stop offset="0" stop-color="color-mix(in srgb, currentColor 70%, black)"/>` +
  `<stop offset="1" stop-color="currentColor"/></linearGradient>` +
  `</defs>` +
  `<path class="plane__keel" d="M45 24 L17 24 L13 30.5 Z"/>` +
  `<path class="plane__wing" fill="url(#pw-a-${uid})" d="M45 24 L4 8.5 L17 24 Z"/>` +
  `<path class="plane__wing" fill="url(#pw-b-${uid})" d="M45 24 L4 39.5 L17 24 Z"/>` +
  `<path class="plane__crease" d="M44 24 L17 24" fill="none"/></svg>`;

export function mountPaperPlanes(opts: { signal: AbortSignal; isZh: boolean }): () => void {
  const { signal, isZh } = opts;
  const root = document.documentElement;
  const words = isZh ? ["走开!", "嗖~", "拜拜!", "溜了!"] : ["Shoo!", "Whoosh!", "Bye!", "Off I go!"];

  const layer = document.createElement("div");
  layer.className = "paper-planes";
  layer.setAttribute("aria-hidden", "true");
  const canvas = document.createElement("canvas");
  canvas.className = "paper-planes__trails";
  layer.appendChild(canvas);
  document.body.appendChild(layer);
  const ctx = canvas.getContext("2d");

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const resize = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5); // thin dashed trails: 1.5x is plenty
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize, { passive: true, signal });

  const accent =
    getComputedStyle(root).getPropertyValue("--accent").trim() || "#FF4D1A";
  const now = () => performance.now() / 1000;

  // Waypoints sit mostly in the side gutters so planes circle the content rather than
  // crossing the reading column; now and then a plane switches sides in a long arc.
  const pickTarget = (p: Plane, allowSwitch = true) => {
    if (allowSwitch && Math.random() < 0.22) p.side = p.side === 1 ? -1 : 1;
    const minDist = 0.3 * Math.min(vw, vh);
    for (let i = 0; i < 14; i++) {
      const band = 0.05 + 0.19 * Math.random();
      const x = vw * (p.side === -1 ? band : 1 - band);
      const y = vh * (0.14 + 0.72 * Math.random());
      if (Math.hypot(x - p.x, y - p.y) >= minDist) return { x, y };
    }
    return { x: vw * (p.side === -1 ? 0.14 : 0.86), y: vh / 2 };
  };

  // Keep flying roughly the current way until an edge, then a bit beyond it.
  const exitPoint = (x: number, y: number, heading: number) => {
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    if (Math.abs(c) > Math.abs(s)) {
      return { x: c > 0 ? vw + 140 : -140, y: Math.max(60, Math.min(vh - 60, y + 320 * s)) };
    }
    return { x: Math.max(60, Math.min(vw - 60, x + 320 * c)), y: s > 0 ? vh + 140 : -140 };
  };

  const makePlane = (color: string, speed: number, maxTurn: number, delay: number, uid: string): Plane => {
    const el = document.createElement("div");
    el.className = "paper-plane";
    el.style.color = color;
    el.dataset.cursor = isZh ? "点我" : "SHOO";
    const body = document.createElement("div");
    body.className = "paper-plane__body";
    body.innerHTML = planeSvg(uid);
    el.appendChild(body);
    const shadow = document.createElement("div");
    shadow.className = "paper-plane__shadow";
    shadow.innerHTML = planeSvg(`${uid}s`);
    layer.append(shadow, el);
    return {
      el,
      body,
      shadow,
      color,
      speed,
      maxTurn,
      x: -200,
      y: -200,
      heading: 0,
      turnRate: 0,
      bank: 0,
      phase: Math.random() * 10,
      side: uid === "a" ? -1 : 1,
      stage: "away",
      legs: 0,
      legTarget: 3,
      tx: 0,
      ty: 0,
      awayUntil: now() + delay,
      loopStart: 0,
      loopDir: 1,
      shooed: false,
      trail: [],
      dist: 0,
    };
  };

  const planes: Plane[] = [
    makePlane(accent, 170, 1.7, 0.9, "a"),
    makePlane("#8b7cf6", 155, 1.6, 2.6, "b"),
  ];
  const particles: Particle[] = [];

  const enter = (p: Plane) => {
    // Enter from the edge on the plane's own side, so it reaches its gutter quickly.
    p.x = p.side === -1 ? -60 : vw + 60;
    p.y = vh * (0.2 + 0.6 * Math.random());
    const t = pickTarget(p, false);
    p.tx = t.x;
    p.ty = t.y;
    p.heading = Math.atan2(p.ty - p.y, p.tx - p.x);
    p.turnRate = 0;
    p.bank = 0;
    p.stage = "patrol";
    p.legs = 0;
    p.legTarget = 2 + Math.floor(Math.random() * 3);
    p.shooed = false;
    p.trail = [];
    p.el.style.visibility = "visible";
    p.shadow.style.visibility = "visible";
  };

  const popWord = (x: number, y: number, color: string) => {
    const word = document.createElement("span");
    word.className = "paper-plane__word";
    word.textContent = words[Math.floor(Math.random() * words.length)];
    word.style.color = color;
    layer.appendChild(word);
    const tilt = (Math.random() - 0.5) * 24;
    const base = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    const anim = word.animate(
      [
        { transform: `${base} translateY(0) rotate(${tilt}deg) scale(0.6)`, opacity: 0 },
        { transform: `${base} translateY(-26px) rotate(${tilt}deg) scale(1.1)`, opacity: 1, offset: 0.25 },
        { transform: `${base} translateY(-46px) rotate(${tilt}deg) scale(1)`, opacity: 0 },
      ],
      { duration: 950, easing: "cubic-bezier(0.18, 1, 0.32, 1)" },
    );
    anim.onfinish = () => word.remove();
  };

  const shoo = (p: Plane) => {
    if (p.shooed || p.stage === "away") return;
    p.shooed = true;
    p.stage = "loop";
    p.loopStart = now();
    p.loopDir = Math.random() < 0.5 ? -1 : 1;
    popWord(p.x, p.y - 18, p.color);
    const t = now();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.5;
      particles.push({
        x: p.x + 10 * Math.cos(a),
        y: p.y + 8 * Math.sin(a),
        vx: 70 * Math.cos(a),
        vy: 55 * Math.sin(a) - 40,
        born: t,
        life: 0.9 + Math.random() * 0.5,
        size: 2 + Math.random() * 2.5,
        color: Math.random() < 0.7 ? p.color : "#ffffff",
      });
    }
  };

  planes.forEach((p) => {
    p.el.addEventListener("pointerdown", () => shoo(p), { signal });
  });

  const drawTrail = (c: CanvasRenderingContext2D, p: Plane, t: number) => {
    const pts = p.trail;
    if (pts.length < 2) return;
    c.strokeStyle = p.color;
    c.lineWidth = 1.4;
    c.lineCap = "round";
    c.setLineDash([4, 8]);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const age = t - b.t;
      const life = Math.max(0, 1 - age / TRAIL_LIFE);
      c.globalAlpha = life * life * 0.55;
      c.lineDashOffset = -a.d;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    c.setLineDash([]);
    c.globalAlpha = 1;
  };

  const update = (dt: number) => {
    const t = now();
    for (const p of planes) {
      if (p.stage === "away") {
        if (t >= p.awayUntil) enter(p);
        continue;
      }

      if (p.stage === "loop") {
        p.turnRate = p.loopDir * ((Math.PI * 2) / LOOP_TIME);
        p.heading += p.turnRate * dt;
        p.bank = damp(p.bank, 50 * p.loopDir, 12, dt);
        p.x += Math.cos(p.heading) * p.speed * 1.4 * dt;
        p.y += Math.sin(p.heading) * p.speed * 1.4 * dt;
        if (t - p.loopStart >= LOOP_TIME) {
          const e = exitPoint(p.x, p.y, p.heading);
          p.tx = e.x;
          p.ty = e.y;
          p.stage = "exit";
        }
      } else {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const distToTarget = Math.hypot(dx, dy);
        let diff = Math.atan2(dy, dx) - p.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        // Desired turn rate: proportional to the heading error plus a slow two-tone
        // wander, so straight legs still drift a little like real paper. The actual
        // rate is damped toward it, which rounds every corner into an arc.
        const wander =
          p.stage === "patrol"
            ? 0.32 * Math.sin(t * 0.8 + p.phase) + 0.16 * Math.sin(t * 2.1 + p.phase * 1.7)
            : 0;
        const desired = Math.max(-p.maxTurn, Math.min(p.maxTurn, diff * 1.5 + wander));
        p.turnRate = damp(p.turnRate, desired, 3.2, dt);
        p.heading += p.turnRate * dt;
        const bankTarget = Math.max(-38, Math.min(38, p.turnRate * 26));
        p.bank = damp(p.bank, bankTarget, 5, dt);
        // Glide: a touch slower in tight turns, faster on the straight.
        const glide = 1.08 - 0.22 * Math.min(1, Math.abs(p.turnRate) / p.maxTurn);
        const speedMul = p.stage === "exit" ? (p.shooed ? 2.8 : 1.7) : glide;
        p.x += Math.cos(p.heading) * p.speed * speedMul * dt;
        p.y += Math.sin(p.heading) * p.speed * speedMul * dt;

        if (p.stage === "patrol") {
          const behind = Math.cos(diff) < 0 && distToTarget < 200;
          if (distToTarget < 140 || behind) {
            p.legs++;
            if (p.legs >= p.legTarget) {
              const e = exitPoint(p.x, p.y, p.heading);
              p.tx = e.x;
              p.ty = e.y;
              p.stage = "exit";
            } else {
              const n = pickTarget(p);
              p.tx = n.x;
              p.ty = n.y;
            }
          }
        } else if (p.x < -90 || p.x > vw + 90 || p.y < -90 || p.y > vh + 90) {
          p.stage = "away";
          p.awayUntil = t + (p.shooed ? 7 + Math.random() * 3 : 1.8 + Math.random() * 1.6);
          p.el.style.visibility = "hidden";
          p.shadow.style.visibility = "hidden";
        }
      }

      // Trail from the tail, just behind the wing roots.
      const tailX = p.x - Math.cos(p.heading) * 10;
      const tailY = p.y - Math.sin(p.heading) * 10;
      const last = p.trail[p.trail.length - 1];
      const step = last ? Math.hypot(tailX - last.x, tailY - last.y) : 0;
      if (!last || step > 2) {
        p.dist += step;
        p.trail.push({ x: tailX, y: tailY, t, d: p.dist });
      }
    }

    for (const p of planes) {
      while (p.trail.length && t - p.trail[0].t > TRAIL_LIFE) p.trail.shift();
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      if (t - q.born > q.life) {
        particles.splice(i, 1);
        continue;
      }
      q.vx *= Math.exp(-2.2 * dt);
      q.vy = q.vy * Math.exp(-2.2 * dt) + 60 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
  };

  let canvasClean = false;
  const render = () => {
    const t = now();
    for (const p of planes) {
      if (p.stage === "away") continue;
      const deg = (p.heading * 180) / Math.PI;
      let squash = "";
      if (p.stage === "loop") {
        const k = Math.min(1, (t - p.loopStart) / 0.36);
        const s = Math.sin(k * Math.PI * 2.5) * (1 - k) * 0.45;
        squash = ` scale(${(1 + s).toFixed(3)}, ${(1 - 0.8 * s).toFixed(3)})`;
      }
      // Outer: position + heading. Inner body: bank as a real roll about the
      // nose axis (rotateX under perspective), so one wing dips and darkens.
      p.el.style.transform = `translate3d(${(p.x - HALF).toFixed(1)}px, ${(p.y - HALF).toFixed(1)}px, 0) rotate(${deg.toFixed(2)}deg)${squash}`;
      p.body.style.transform = `perspective(240px) rotateX(${p.bank.toFixed(2)}deg)`;
      // Shadow falls down-right as if lit from the top-left, and narrows with the roll.
      const roll = Math.cos((p.bank * Math.PI) / 180);
      p.shadow.style.transform = `translate3d(${(p.x - HALF + 9).toFixed(1)}px, ${(p.y - HALF + 17).toFixed(1)}px, 0) rotate(${deg.toFixed(2)}deg) scale(0.8, ${(0.8 * roll).toFixed(3)})`;
    }

    if (!ctx) return;
    // Nothing in the air and the canvas already blank: skip the full-screen clear.
    const busy = particles.length > 0 || planes.some((p) => p.stage !== "away" || p.trail.length > 0);
    if (!busy) {
      if (canvasClean) return;
      ctx.clearRect(0, 0, vw, vh);
      canvasClean = true;
      return;
    }
    canvasClean = false;
    ctx.clearRect(0, 0, vw, vh);
    for (const p of planes) drawTrail(ctx, p, t);
    for (const q of particles) {
      ctx.globalAlpha = Math.max(0, 1 - (t - q.born) / q.life);
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  // Planes step aside while the menu is open or the reader turned on focus mode.
  const paused = () =>
    root.classList.contains("overflow-hidden") || root.classList.contains("is-focus-reading");

  const tick = (_time: number, deltaMs: number) => {
    const quiet = paused();
    layer.classList.toggle("is-paused", quiet);
    if (quiet) return;
    update(tickerDt(deltaMs));
    render();
  };
  gsap.ticker.add(tick);

  return () => {
    gsap.ticker.remove(tick);
    layer.remove();
  };
}
