import { useEffect, useRef, useState } from "react";
import type { Locale } from "../../lib/i18n";
import { LAB_EXPERIMENTS, type LabExperiment } from "../../data/studio";

interface Props {
  locale: Locale;
}

function LenticularDemo({ isZh }: { isZh: boolean }) {
  const [pos, setPos] = useState({ x: 0.5, y: 0.5 });
  const phase = pos.x < 0.36 ? 0 : pos.x > 0.64 ? 2 : 1;
  const rx = -(pos.y - 0.5) * 18;
  const ry = (pos.x - 0.5) * 24;

  const frames = [
    {
      label: isZh ? "帧 01 / 构想" : "FRAME 01 / IDEA",
      title: "FLAT",
      bg: "linear-gradient(135deg, #0d1117 0%, #1d2b45 100%)",
    },
    {
      label: isZh ? "帧 02 / 折光" : "FRAME 02 / SHIFT",
      title: "BECOMES",
      bg: "linear-gradient(135deg, #1b1714 0%, #3d1d14 100%)",
    },
    {
      label: isZh ? "帧 03 / 立体" : "FRAME 03 / DEPTH",
      title: "TACTILE",
      bg: "linear-gradient(135deg, #0a1b16 0%, #113a2f 100%)",
    },
  ];
  const f = frames[phase];

  return (
    <div
      className="w-full h-64 sm:h-72 flex items-center justify-center rounded-2xl bg-black/40 border border-white/10 p-6"
      style={{ perspective: "900px" }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setPos({
          x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
          y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
        });
      }}
      onPointerLeave={() => setPos({ x: 0.5, y: 0.5 })}
    >
      <div
        className="relative w-full max-w-[300px] aspect-[16/10] rounded-2xl border border-white/25 overflow-hidden p-5 flex flex-col justify-between shadow-2xl"
        style={{
          background: f.bg,
          transform: `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`,
          transition: "transform 0.14s ease-out, background 0.25s ease",
        }}
      >
        <div
          className="absolute inset-0 pointer-events-none opacity-35"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, transparent, transparent 3px, rgba(255,255,255,0.25) 3px, rgba(255,255,255,0.25) 4px)",
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(${105 + (pos.x - 0.5) * 60}deg, transparent 30%, rgba(255,255,255,0.22) 50%, transparent 70%)`,
          }}
        />
        <span className="relative z-10 font-mono-label text-[10px] text-[var(--accent)]">
          {f.label}
        </span>
        <strong className="relative z-10 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          {f.title}
          <span style={{ color: "var(--accent)" }}>.</span>
        </strong>
        <span className="relative z-10 font-mono-label text-[10px] text-white/55">
          {isZh ? "左右移动鼠标观察光栅切换" : "MOVE HORIZONTALLY TO FLIP"}
        </span>
      </div>
    </div>
  );
}

function WaveFieldDemo({ isZh }: { isZh: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cols = 18;
    const rows = 10;
    const pts = Array.from({ length: cols * rows }, () => ({
      ox: 0,
      oy: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    }));

    let mx = -999;
    let my = -999;
    let w = 400;
    let h = 260;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = Math.max(200, r.width);
      h = Math.max(180, r.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const padX = 28;
      const padY = 26;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const p = pts[j * cols + i];
          p.ox = padX + (i / (cols - 1)) * (w - padX * 2);
          p.oy = padY + (j / (rows - 1)) * (h - padY * 2);
          if (!p.x) {
            p.x = p.ox;
            p.y = p.oy;
          }
        }
      }
    };
    resize();

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
    };
    const onLeave = () => {
      mx = -999;
      my = -999;
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", resize);

    const accent =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .trim() || "#FF4D1A";

    // Fixed 60 Hz physics step: the spring constants were tuned per frame at 60 fps,
    // so stepping once per display frame made the field twice as stiff on 120 Hz screens.
    // The loop sleeps once every point is at rest and the pointer is away.
    const STEP = 1 / 60;
    let acc = 0;
    let last = 0;
    let raf = 0;

    const stepPhysics = (): boolean => {
      let moving = false;
      for (const p of pts) {
        const dx = p.x - mx;
        const dy = p.y - my;
        const dist = Math.hypot(dx, dy);
        if (dist < 82 && dist > 0.1) {
          const force = (1 - dist / 82) * 4.5;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
        p.vx += (p.ox - p.x) * 0.1;
        p.vy += (p.oy - p.y) * 0.1;
        p.vx *= 0.8;
        p.vy *= 0.8;
        p.x += p.vx;
        p.y += p.vy;
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.01 || Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy) > 0.05) {
          moving = true;
        } else {
          p.x = p.ox;
          p.y = p.oy;
          p.vx = 0;
          p.vy = 0;
        }
      }
      return moving;
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        const disp = Math.hypot(p.x - p.ox, p.y - p.oy);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.9 + Math.min(3.2, disp * 0.16), 0, Math.PI * 2);
        ctx.fillStyle = disp > 3 ? accent : "rgba(255,255,255,0.42)";
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      acc += Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      let moving = false;
      while (acc >= STEP) {
        moving = stepPhysics() || moving;
        acc -= STEP;
      }
      draw();
      const pointerNear = mx > -900;
      if (!moving && !pointerNear) {
        raf = 0;
        last = 0;
        acc = 0;
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    canvas.addEventListener("pointermove", wake);
    window.addEventListener("resize", wake);
    draw();

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointermove", wake);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="relative rounded-2xl bg-black/40 border border-white/10 overflow-hidden h-64 sm:h-72">
      <canvas ref={canvasRef} className="w-full h-full block cursor-crosshair" />
      <span className="absolute bottom-3 left-4 font-mono-label text-[10px] text-white/45 pointer-events-none">
        {isZh ? "在画布上滑动触发弹簧波纹" : "HOVER OR DRAG ACROSS FIELD"}
      </span>
    </div>
  );
}

function MagneticMatrixDemo({ isZh }: { isZh: boolean }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const cols = 9;
  const rows = 5;

  return (
    <div
      ref={boxRef}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setCursor({
          x: (e.clientX - r.left) / r.width,
          y: (e.clientY - r.top) / r.height,
        });
      }}
      onPointerLeave={() => setCursor(null)}
      className="relative rounded-2xl bg-black/40 border border-white/10 h-64 sm:h-72 p-6 grid place-items-center"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: cols * rows }, (_, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const nx = (c + 0.5) / cols;
        const ny = (r + 0.5) / rows;
        let angle = -24;
        let near = 0;
        if (cursor) {
          const dx = cursor.x - nx;
          const dy = cursor.y - ny;
          angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          near = Math.max(0, 1 - Math.hypot(dx, dy) * 2.5);
        }
        return (
          <span
            key={idx}
            className="inline-block w-[2px] h-5 rounded-full transition-colors duration-150"
            style={{
              transform: `rotate(${angle.toFixed(1)}deg) scaleY(${(1 + near * 0.45).toFixed(2)})`,
              background: near > 0.2 ? "var(--accent)" : "rgba(255,255,255,0.28)",
            }}
          />
        );
      })}
      <span className="absolute bottom-3 left-4 font-mono-label text-[10px] text-white/45 pointer-events-none">
        {isZh ? "移动指针观察 / 矢量阵列追踪" : "MOVE CURSOR TO ALIGN / VECTORS"}
      </span>
    </div>
  );
}

function KineticTypeDemo({ isZh }: { isZh: boolean }) {
  const [tracking, setTracking] = useState(-4);
  const [stagger, setStagger] = useState(18);
  const word = isZh ? "CRAFT / 匠心" : "INDIEGEEKER";

  return (
    <div className="rounded-2xl bg-black/40 border border-white/10 h-64 sm:h-72 p-5 flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center">
        <div
          className="group cursor-pointer select-none inline-flex font-display font-extrabold text-3xl sm:text-5xl text-white"
          style={{ letterSpacing: `${tracking * 0.01}em` }}
          title={isZh ? "悬停查看字符滚轮效果" : "Hover to preview character roll"}
        >
          {Array.from(word).map((ch, i) => (
            <span
              key={i}
              className="relative inline-flex flex-col h-[1.15em] leading-[1.15em] overflow-hidden"
            >
              <span
                className="transition-transform duration-300 group-hover:-translate-y-full"
                style={{
                  transitionDelay: `${i * stagger}ms`,
                  transitionTimingFunction: "cubic-bezier(0.625, 0.05, 0, 1)",
                }}
              >
                {ch === " " ? "\u00A0" : ch}
              </span>
              <span
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:-translate-y-full"
                style={{
                  color: "var(--accent)",
                  transitionDelay: `${i * stagger}ms`,
                  transitionTimingFunction: "cubic-bezier(0.625, 0.05, 0, 1)",
                }}
              >
                {ch === " " ? "\u00A0" : ch}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 pt-3 border-t border-white/10 text-[11px] font-mono-label text-white/65">
        <label className="flex flex-col gap-1">
          <span>TRACKING: {(tracking * 0.01).toFixed(2)}em</span>
          <input
            type="range"
            min={-8}
            max={12}
            value={tracking}
            onChange={(e) => setTracking(Number(e.target.value))}
            className="accent-[var(--accent)]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>STAGGER: {stagger}ms</span>
          <input
            type="range"
            min={0}
            max={45}
            value={stagger}
            onChange={(e) => setStagger(Number(e.target.value))}
            className="accent-[var(--accent)]"
          />
        </label>
      </div>
    </div>
  );
}

export default function LabWorkbench({ locale }: Props) {
  const isZh = locale === "zh-CN";
  const [selected, setSelected] = useState<LabExperiment | null>(null);

  const renderDemo = (exp: LabExperiment) => {
    switch (exp.demoType) {
      case "lenticular":
        return <LenticularDemo isZh={isZh} />;
      case "shader-wave":
        return <WaveFieldDemo isZh={isZh} />;
      case "magnetic-grid":
        return <MagneticMatrixDemo isZh={isZh} />;
      case "type-kinetic":
        return <KineticTypeDemo isZh={isZh} />;
    }
  };

  return (
    <div className="space-y-8">
      {/* Workbench sticky note accent (subtle nod to Thomas Gertenbach's /lab cutting mat) */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/12">
        <div className="flex flex-wrap items-center gap-2 font-mono-label text-[11px] text-white/60">
          <span className="px-2.5 py-1 rounded border border-white/15 bg-white/[0.04]">
            MAT: 1440 × 900 MM
          </span>
          <span className="px-2.5 py-1 rounded border border-white/15 bg-white/[0.04]">
            TARGET: 60 FPS
          </span>
          <span className="px-2.5 py-1 rounded border border-white/15 bg-white/[0.04] text-[var(--accent)]">
            0{LAB_EXPERIMENTS.length} INTERACTIVE DEMOS
          </span>
        </div>
        <div className="text-xs font-mono-label text-white/50">
          {isZh ? "✓ 全部支持实时指针交互" : "✓ ALL DEMOS ARE LIVE & INTERACTIVE"}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {LAB_EXPERIMENTS.map((exp) => (
          <article
            key={exp.id}
            className="rounded-3xl border border-white/12 bg-white/[0.03] p-5 sm:p-6 flex flex-col gap-5 hover:border-white/28 transition-colors"
          >
            {renderDemo(exp)}

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono-label text-[11px] text-[var(--accent)]">
                  / {exp.num} · {isZh ? exp.kindZh : exp.kindEn} · {exp.year}
                </p>
                <h2 className="font-display font-bold text-xl sm:text-2xl text-white mt-1">
                  {isZh ? exp.titleZh : exp.titleEn}
                </h2>
                <p className="mt-2 text-sm text-white/68 leading-relaxed">
                  {isZh ? exp.summaryZh : exp.summaryEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(exp)}
                className="shrink-0 px-3 py-1.5 rounded-full border border-white/20 text-xs font-mono-label text-white/80 hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer transition-colors"
              >
                {isZh ? "笔记" : "NOTES"}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 mt-auto">
              {exp.stack.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-full border border-white/12 text-[11px] font-mono-label text-white/55"
                >
                  {tag}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>

      {/* Blurred detail modal (Thomas Gertenbach /lab detail overlay nod) */}
      {selected && (
        <div
          className="fixed inset-0 z-[210] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isZh ? selected.titleZh : selected.titleEn}
          onClick={() => setSelected(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl border border-white/15 bg-[#12141b] p-6 sm:p-8 text-white space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-label text-xs text-[var(--accent)]">
                / {selected.num} · {selected.year}
              </span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-8 h-8 rounded-full border border-white/20 flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                aria-label={isZh ? "关闭" : "Close"}
              >
                ×
              </button>
            </div>
            <h3 className="font-display font-bold text-2xl">
              {isZh ? selected.titleZh : selected.titleEn}
            </h3>
            <p className="text-sm text-white/75 leading-relaxed">
              {isZh ? selected.summaryZh : selected.summaryEn}
            </p>
            <div className="p-4 rounded-2xl border border-white/10 bg-black/35 text-xs text-white/70 leading-relaxed">
              <strong className="block font-mono-label text-[10px] text-[var(--accent)] mb-1.5">
                {isZh ? "实现笔记" : "IMPLEMENTATION NOTE"}
              </strong>
              {isZh ? selected.notesZh : selected.notesEn}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selected.stack.map((t) => (
                <span
                  key={t}
                  className="px-2.5 py-1 rounded-full bg-white/8 text-[11px] font-mono-label text-white/75"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
