import gsap from "gsap";

/**
 * Mouse ripple background.
 *
 * A small stable-fluids simulation (64 px on the short side) runs only for 3.5 s after
 * the mouse last moved. Its velocity field displaces a slowly drifting light/shade
 * pattern, so moving the mouse leaves a soft wake that swirls and settles. The pattern
 * is rendered once, in viewport space, at a third of the viewport resolution, and each
 * textured section copies the part of it that it covers into its own canvas. It is drawn
 * as translucent black (shade) and white (light), so it reads on light paper and on dark
 * ink bands alike, without blend modes.
 *
 * WebGL2 with float render targets is required; without it nothing is added.
 */

const SIM_SHORT = 64;
const RENDER_SCALE = 0.33;
const ACTIVE_MS = 3500;
const IDLE_FRAME_MS = 80; // ~12 fps for the slow ambient drift (t * 0.18 rad/s): visually identical, far cheaper
const IDLE_STOP_MS = 15000; // after this long without pointer or scroll input, stop drawing entirely
const SPLAT_FORCE = 1400;
const CURL = 2;
const PRESSURE_ITERATIONS = 8;
const PRESSURE_DECAY = 0.8;
const VELOCITY_DISSIPATION = 0.8;

const BASE_VERT = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
uniform vec2 texelSize;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const HEAD = `
precision highp float;
precision highp sampler2D;
varying vec2 vUv;
varying vec2 vL;
varying vec2 vR;
varying vec2 vT;
varying vec2 vB;
`;

const SPLAT_FRAG = `${HEAD}
uniform sampler2D uTarget;
uniform float aspect;
uniform vec2 point;
uniform vec3 color;
uniform float radius;
void main () {
  vec2 p = vUv - point;
  p.x *= aspect;
  vec3 splat = exp(-dot(p, p) / radius) * color;
  gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + splat, 1.0);
}`;

const ADVECT_FRAG = `${HEAD}
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 texelSize;
uniform float dt;
uniform float dissipation;
void main () {
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt);
}`;

const DIVERGENCE_FRAG = `${HEAD}
uniform sampler2D uVelocity;
void main () {
  float L = texture2D(uVelocity, vL).x;
  float R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y;
  float B = texture2D(uVelocity, vB).y;
  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x;
  if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y;
  if (vB.y < 0.0) B = -C.y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;

const CURL_FRAG = `${HEAD}
uniform sampler2D uVelocity;
void main () {
  float L = texture2D(uVelocity, vL).y;
  float R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x;
  float B = texture2D(uVelocity, vB).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;

const VORTICITY_FRAG = `${HEAD}
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float curl;
uniform float dt;
void main () {
  float L = texture2D(uCurl, vL).x;
  float R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x;
  float B = texture2D(uCurl, vB).x;
  float C = texture2D(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 velocity = texture2D(uVelocity, vUv).xy + force * dt;
  gl_FragColor = vec4(clamp(velocity, -1000.0, 1000.0), 0.0, 1.0);
}`;

const PRESSURE_FRAG = `${HEAD}
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main () {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  float divergence = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT_FRAG = `${HEAD}
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
void main () {
  float L = texture2D(uPressure, vL).x;
  float R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x;
  float B = texture2D(uPressure, vB).x;
  vec2 velocity = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);
  gl_FragColor = vec4(velocity, 0.0, 1.0);
}`;

const SCALE_FRAG = `${HEAD}
uniform sampler2D uTexture;
uniform float value;
void main () {
  gl_FragColor = value * texture2D(uTexture, vUv);
}`;

// Three soft blobs drift on slow loops and the fluid's velocity pushes them around.
// Output is premultiplied translucent black (shade) or white (light); the wake itself
// casts a soft shadow so the ripple shows on light paper too.
const DISPLAY_FRAG = `${HEAD}
uniform sampler2D uVelocity;
uniform vec2 uRes;
uniform float uAspect;
uniform float uTime;
uniform float uPhase;
uniform float uWake;

float blob (vec2 p, vec2 c, float r) {
  vec2 d = p - c;
  return exp(-dot(d, d) / r);
}

void main () {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 o = 6.0 / uRes;
  vec2 v = (texture2D(uVelocity, uv).xy * 2.0
    + texture2D(uVelocity, uv + vec2(o.x, 0.0)).xy
    + texture2D(uVelocity, uv - vec2(o.x, 0.0)).xy
    + texture2D(uVelocity, uv + vec2(0.0, o.y)).xy
    + texture2D(uVelocity, uv - vec2(0.0, o.y)).xy) / 6.0 * uWake;
  float m = length(v);
  if (m > 0.16) {
    v *= 0.16 / m;
    m = 0.16;
  }

  vec2 p = uv - v;
  p.x *= uAspect;
  float t = uTime * 0.18 + uPhase;
  vec2 c1 = vec2(uAspect * (0.30 + 0.22 * sin(t * 1.1)), 0.62 + 0.25 * cos(t * 0.8));
  vec2 c2 = vec2(uAspect * (0.72 + 0.20 * cos(t * 0.9 + 1.7)), 0.35 + 0.22 * sin(t * 1.3 + 0.4));
  vec2 c3 = vec2(uAspect * (0.50 + 0.30 * sin(t * 0.6 + 3.1)), 0.50 + 0.30 * sin(t * 0.7 + 2.2));
  float light = blob(p, c1, 0.09) + 0.8 * blob(p, c2, 0.07);
  float shade = blob(p, c3, 0.12);
  float s = 0.30 * clamp(light, 0.0, 1.2) - 0.26 * clamp(shade, 0.0, 1.0) - m * 1.1;
  float a = s < 0.0 ? min(0.6, -s * 0.6) : min(0.4, s * 0.4);
  vec3 c = s < 0.0 ? vec3(0.0) : vec3(1.0);
  gl_FragColor = vec4(c * a, a);
}`;

interface Program {
  use: () => void;
  u: Record<string, WebGLUniformLocation | null>;
}

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
  attach: (unit: number) => number;
}

interface DoubleTarget {
  read: Target;
  write: Target;
  w: number;
  h: number;
  swap: () => void;
}

function createField(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) throw new Error("shader");
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
    }
    return sh;
  };
  const vert = compile(gl.VERTEX_SHADER, BASE_VERT);
  const program = (frag: string): Program => {
    const p = gl.createProgram();
    if (!p) throw new Error("program");
    gl.attachShader(p, vert);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, "aPosition");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) ?? "link");
    }
    const u: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      if (info) u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { use: () => gl.useProgram(p), u };
  };

  const programs = {
    splat: program(SPLAT_FRAG),
    advect: program(ADVECT_FRAG),
    divergence: program(DIVERGENCE_FRAG),
    curl: program(CURL_FRAG),
    vorticity: program(VORTICITY_FRAG),
    pressure: program(PRESSURE_FRAG),
    gradient: program(GRADIENT_FRAG),
    scale: program(SCALE_FRAG),
    display: program(DISPLAY_FRAG),
  };

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const createTarget = (w: number, h: number): Target => {
    gl.activeTexture(gl.TEXTURE0);
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error("target");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return {
      tex,
      fbo,
      w,
      h,
      attach: (unit: number) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        return unit;
      },
    };
  };
  const createDouble = (w: number, h: number): DoubleTarget => {
    const d: DoubleTarget = {
      read: createTarget(w, h),
      write: createTarget(w, h),
      w,
      h,
      swap: () => {
        const tmp = d.read;
        d.read = d.write;
        d.write = tmp;
      },
    };
    return d;
  };
  const deleteTarget = (t: Target) => {
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fbo);
  };

  const blit = (target: Target | null) => {
    if (target) {
      gl.viewport(0, 0, target.w, target.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    } else {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  let velocity: DoubleTarget | null = null;
  let pressure: DoubleTarget | null = null;
  let divergence: Target | null = null;
  let curlTarget: Target | null = null;
  let simAspect = 0;

  const resizeSim = (aspect: number) => {
    if (Math.abs(aspect - simAspect) < 0.01 && velocity) return;
    simAspect = aspect;
    const long = Math.round(SIM_SHORT * (aspect < 1 ? 1 / aspect : aspect));
    const [w, h] = aspect >= 1 ? [long, SIM_SHORT] : [SIM_SHORT, long];
    for (const d of [velocity, pressure]) if (d) { deleteTarget(d.read); deleteTarget(d.write); }
    for (const t of [divergence, curlTarget]) if (t) deleteTarget(t);
    velocity = createDouble(w, h);
    pressure = createDouble(w, h);
    divergence = createTarget(w, h);
    curlTarget = createTarget(w, h);
  };

  return {
    resizeSim,
    splat(x: number, y: number, dx: number, dy: number, aspect: number) {
      if (!velocity) return;
      const p = programs.splat;
      p.use();
      gl.uniform1f(p.u.aspect, aspect);
      gl.uniform2f(p.u.point, x, y);
      gl.uniform1f(p.u.radius, 0.02 * Math.max(1, aspect));
      gl.uniform1i(p.u.uTarget, velocity.read.attach(0));
      gl.uniform3f(p.u.color, dx * SPLAT_FORCE, dy * SPLAT_FORCE, 0);
      blit(velocity.write);
      velocity.swap();
    },
    step(dt: number) {
      if (!velocity || !pressure || !divergence || !curlTarget) return;
      const tx = 1 / velocity.w;
      const ty = 1 / velocity.h;
      const { curl, vorticity, divergence: div, scale, pressure: pr, gradient, advect } = programs;

      curl.use();
      gl.uniform2f(curl.u.texelSize, tx, ty);
      gl.uniform1i(curl.u.uVelocity, velocity.read.attach(0));
      blit(curlTarget);

      vorticity.use();
      gl.uniform2f(vorticity.u.texelSize, tx, ty);
      gl.uniform1i(vorticity.u.uVelocity, velocity.read.attach(0));
      gl.uniform1i(vorticity.u.uCurl, curlTarget.attach(1));
      gl.uniform1f(vorticity.u.curl, CURL);
      gl.uniform1f(vorticity.u.dt, dt);
      blit(velocity.write);
      velocity.swap();

      div.use();
      gl.uniform2f(div.u.texelSize, tx, ty);
      gl.uniform1i(div.u.uVelocity, velocity.read.attach(0));
      blit(divergence);

      scale.use();
      gl.uniform1i(scale.u.uTexture, pressure.read.attach(0));
      gl.uniform1f(scale.u.value, PRESSURE_DECAY);
      blit(pressure.write);
      pressure.swap();

      pr.use();
      gl.uniform2f(pr.u.texelSize, tx, ty);
      gl.uniform1i(pr.u.uDivergence, divergence.attach(0));
      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        gl.uniform1i(pr.u.uPressure, pressure.read.attach(1));
        blit(pressure.write);
        pressure.swap();
      }

      gradient.use();
      gl.uniform2f(gradient.u.texelSize, tx, ty);
      gl.uniform1i(gradient.u.uPressure, pressure.read.attach(0));
      gl.uniform1i(gradient.u.uVelocity, velocity.read.attach(1));
      blit(velocity.write);
      velocity.swap();

      advect.use();
      gl.uniform2f(advect.u.texelSize, tx, ty);
      gl.uniform1f(advect.u.dt, dt);
      gl.uniform1i(advect.u.uVelocity, velocity.read.attach(0));
      gl.uniform1i(advect.u.uSource, velocity.read.attach(0));
      gl.uniform1f(advect.u.dissipation, VELOCITY_DISSIPATION);
      blit(velocity.write);
      velocity.swap();
    },
    render(time: number, phase: number) {
      if (!velocity) return;
      const d = programs.display;
      d.use();
      gl.uniform1i(d.u.uVelocity, velocity.read.attach(0));
      gl.uniform2f(d.u.uRes, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(d.u.uAspect, gl.drawingBufferWidth / Math.max(1, gl.drawingBufferHeight));
      gl.uniform1f(d.u.uTime, time);
      gl.uniform1f(d.u.uPhase, phase);
      gl.uniform1f(d.u.uWake, 0.5 / velocity.w);
      blit(null);
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

interface Host {
  section: HTMLElement;
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  visible: boolean;
}

export function mountFluidField(opts: { signal: AbortSignal }): () => void {
  const { signal } = opts;
  const sections = Array.from(
    document.querySelectorAll<HTMLElement>(".surface-textured, [data-fluid]"),
  ).filter((s) => s.dataset.fluid !== "off" && !s.closest("[data-fluid='off'] *"));
  if (sections.length === 0) return () => {};

  const fieldCanvas = document.createElement("canvas");
  let field: ReturnType<typeof createField> = null;
  try {
    field = createField(fieldCanvas);
  } catch {
    field = null;
  }
  if (!field) return () => {};
  const sim = field;

  const hosts: Host[] = sections.map((section) => {
    const host = document.createElement("div");
    host.className = "fluid-host";
    host.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    canvas.className = "fluid-canvas";
    host.appendChild(canvas);
    section.classList.add("fluid-section");
    // Prepended: Tailwind v4 `space-y-*` styles every child but the last, and the host is
    // absolutely positioned, so the section's own layout does not change.
    section.prepend(host);
    return { section, host, canvas, ctx: canvas.getContext("2d"), visible: false };
  });

  let vw = 0;
  let vh = 0;
  const resize = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    fieldCanvas.width = Math.max(1, Math.round(vw * RENDER_SCALE));
    fieldCanvas.height = Math.max(1, Math.round(vh * RENDER_SCALE));
    sim.resizeSim(vw / Math.max(1, vh));
    for (const h of hosts) {
      h.canvas.height = Math.max(1, Math.round(vh * RENDER_SCALE));
    }
  };
  resize();
  window.addEventListener("resize", resize, { passive: true, signal });

  const splats: Array<{ x: number; y: number; dx: number; dy: number }> = [];
  let last: { x: number; y: number } | null = null;
  let lastMove = -Infinity;
  window.addEventListener(
    "pointermove",
    (ev) => {
      if (ev.pointerType !== "mouse") return;
      if (last) splats.push({ x: ev.clientX, y: ev.clientY, dx: ev.clientX - last.x, dy: ev.clientY - last.y });
      last = { x: ev.clientX, y: ev.clientY };
      lastMove = performance.now();
      if (splats.length > 24) splats.splice(0, splats.length - 24);
    },
    { passive: true, signal },
  );

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const h = hosts.find((x) => x.section === entry.target);
        if (h) h.visible = entry.isIntersecting;
      }
    },
    { rootMargin: "60px 0px" },
  );
  hosts.forEach((h) => io.observe(h.section));

  // Copy the slice of the viewport-space field that each visible section covers.
  const paintHosts = () => {
    const s = fieldCanvas.width / Math.max(1, vw);
    for (const h of hosts) {
      if (!h.visible || !h.ctx) continue;
      const rect = h.section.getBoundingClientRect();
      const offset = Math.max(0, Math.min(-rect.top, Math.max(0, rect.height - vh)));
      h.canvas.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      const cw = Math.max(1, Math.round(rect.width * RENDER_SCALE));
      if (h.canvas.width !== cw) h.canvas.width = cw;
      const ch = h.canvas.height;
      h.ctx.clearRect(0, 0, cw, ch);

      const fx0 = rect.left * s;
      const fy0 = (rect.top + offset) * s;
      const fw = rect.width * s;
      const fh = vh * s;
      const ix0 = Math.max(0, fx0);
      const iy0 = Math.max(0, fy0);
      const ix1 = Math.min(fieldCanvas.width, fx0 + fw);
      const iy1 = Math.min(fieldCanvas.height, fy0 + fh);
      if (ix1 <= ix0 || iy1 <= iy0) continue;
      const kx = cw / fw;
      const ky = ch / fh;
      h.ctx.drawImage(
        fieldCanvas,
        ix0,
        iy0,
        ix1 - ix0,
        iy1 - iy0,
        (ix0 - fx0) * kx,
        (iy0 - fy0) * ky,
        (ix1 - ix0) * kx,
        (iy1 - iy0) * ky,
      );
    }
  };

  let lastFrame = 0;
  let lastScroll = -1;
  let lastInput = performance.now();
  const startedAt = performance.now();
  const tick = (_time: number, deltaMs: number) => {
    if (!hosts.some((h) => h.visible)) return;
    const now = performance.now();
    const active = now - lastMove < ACTIVE_MS;
    const scrolled = window.scrollY !== lastScroll;
    if (scrolled) lastInput = now;
    if (!active && !scrolled) {
      // Idle: drift slowly, and after a long pause hold the last frame (no GPU work).
      if (now - Math.max(lastMove, lastInput) > IDLE_STOP_MS) return;
      if (now - lastFrame < IDLE_FRAME_MS) return;
    }
    lastFrame = now;
    lastScroll = window.scrollY;

    if (active) {
      const aspect = vw / Math.max(1, vh);
      for (const sp of splats.splice(0)) {
        sim.splat(sp.x / vw, 1 - sp.y / vh, sp.dx / vw, -sp.dy / vh, aspect);
      }
      sim.step(Math.min((deltaMs || 16.7) / 1000, 1 / 30));
    }
    sim.render((now - startedAt) / 1000, (window.scrollY / Math.max(1, vh)) * 0.12);
    paintHosts();
  };
  gsap.ticker.add(tick);

  return () => {
    gsap.ticker.remove(tick);
    io.disconnect();
    for (const h of hosts) {
      h.host.remove();
      h.section.classList.remove("fluid-section");
    }
    sim.dispose();
  };
}
