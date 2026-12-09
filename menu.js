// Title-screen cinematic for Brass & Aether: the Spire of Aetherholm under a fogged moon, a Concord legion marching
// out of its main gate through ground mist. A three.js scene drawn into #cineCanvas, framed 2.39:1 by the page's
// letterbox. It sleeps while a battle is on (#lobby hidden) or the tab is hidden, and holds still with reduced motion.
// Everything is built here from primitives and textures painted at load (on the GPU for the scene, on 2D canvases
// for the menu's metal): no model or image files.
"use strict";
(() => {
  const stage = document.getElementById("cine");
  const canvas = document.getElementById("cineCanvas");
  const lobby = document.getElementById("lobby");
  const scenePick = document.getElementById("scenePick");

  // ---- Field Manual sheet (opens over the scene) ----
  const howto = document.getElementById("howto"), howBtn = document.getElementById("howtoBtn"), howClose = document.getElementById("howtoClose");
  const setHow = (open) => {
    howto.classList.toggle("open", open);
    howBtn.setAttribute("aria-expanded", String(open));
    (open ? howClose : howBtn).focus();
  };
  howBtn.addEventListener("click", () => setHow(!howto.classList.contains("open")));
  howClose.addEventListener("click", () => setHow(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && howto.classList.contains("open")) setHow(false); });

  // ================= the menu's own metal: rusted riveted plate for the panels, hammered brass for the title =================
  // Painted once on 2D canvases and handed to the CSS as images (--rust, --frame, --gearTL, --gearBR, --brass); the
  // page looks complete without them (plain dark panels, gradient title) until they arrive a moment after load.
  function dressUI() {
    const root = document.documentElement.style;
    const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // rust: a height field first, then colour lit from the upper left so pits and flakes stand out
    const RS = 512, rust = mk(RS, RS);
    {
      const n1 = noise2(8, 8, 101), n2 = noise2(64, 64, 102), n3 = noise2(16, 16, 103), n4 = noise2(128, 4, 104), r = rng(105);
      const H = new Float32Array(RS * RS);
      for (let y = 0; y < RS; y++) for (let x = 0; x < RS; x++) {
        const big = fbm(n1, x / 64, y / 64, 4), pit = fbm(n2, x / 8, y / 8, 3);
        H[y * RS + x] = big * 0.6 + pit * 0.5 + (r() < 0.04 ? -0.25 : 0);
      }
      const g = rust.getContext("2d"), img = g.createImageData(RS, RS), d = img.data;
      for (let y = 0; y < RS; y++) for (let x = 0; x < RS; x++) {
        const i = y * RS + x, hl = H[y * RS + ((x + RS - 1) % RS)], hu = H[((y + RS - 1) % RS) * RS + x], h = H[i];
        const shade = 1 + (h - hl) * 2.2 + (h - hu) * 2.2;
        const flake = sm(0.62, 0.72, fbm(n3, x / 32, y / 32, 4));                 // bare grey metal where the rust flaked off
        const streak = fbm(n4, x / 4, y / 128, 3);
        let cr = 38 + 40 * h, cg = 20 + 18 * h, cb = 15 + 12 * h;
        cr = cr * (1 - flake * 0.45) + 58 * flake * 0.45; cg = cg * (1 - flake * 0.45) + 52 * flake * 0.45; cb = cb * (1 - flake * 0.45) + 48 * flake * 0.45;
        const k = shade * (0.82 + 0.3 * streak);
        d[i * 4] = Math.min(255, cr * k); d[i * 4 + 1] = Math.min(255, cg * k); d[i * 4 + 2] = Math.min(255, cb * k); d[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }
    const rustPat = (g, s = 0.5) => { const p = g.createPattern(rust, "repeat"); p.setTransform(new DOMMatrix().scale(s)); return p; };
    const rivet = (g, x, y, r) => {
      g.save(); g.shadowColor = "rgba(0,0,0,.75)"; g.shadowBlur = r; g.shadowOffsetX = r * 0.4; g.shadowOffsetY = r * 0.5;
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      gr.addColorStop(0, "#a8785a"); gr.addColorStop(0.45, "#4e2616"); gr.addColorStop(1, "#1a0b06");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore();
    };
    // a raised bevel: light on the top and left edges, shadow on the bottom and right
    const bevel = (g, x, y, w, h, up, width = 2) => {
      const L = up ? "rgba(255,200,165,.24)" : "rgba(0,0,0,.85)", D = up ? "rgba(0,0,0,.9)" : "rgba(255,200,165,.16)";
      g.lineWidth = width;
      g.strokeStyle = L; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y); g.lineTo(x + w, y); g.stroke();
      g.strokeStyle = D; g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.stroke();
    };
    function gearPath(g, x, y, r, n, spokes) {
      const t = r * 0.15, ri = r - t, st = (Math.PI * 2) / n;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = i * st;
        const pts = [[a, ri], [a + st * 0.12, r], [a + st * 0.42, r], [a + st * 0.54, ri]];
        for (const [aa, rr] of pts) { const px = x + Math.cos(aa) * rr, py = y + Math.sin(aa) * rr; i === 0 && aa === a ? g.moveTo(px, py) : g.lineTo(px, py); }
      }
      g.closePath();
      const rim = ri * 0.8, hub = ri * 0.3, sw = (Math.PI * 2) / spokes, gap = 0.18;
      for (let k = 0; k < spokes; k++) {
        const a0 = k * sw + gap, a1 = (k + 1) * sw - gap;
        g.moveTo(x + Math.cos(a0) * hub * 1.3, y + Math.sin(a0) * hub * 1.3);
        g.arc(x, y, rim, a0 + 0.05, a1 - 0.05); g.arc(x, y, hub * 1.3, a1, a0, true); g.closePath();
      }
      g.moveTo(x + r * 0.11, y); g.arc(x, y, r * 0.11, 0, Math.PI * 2);
    }
    // an embossed rust gear: shadow beneath, lit from the upper left, a bright rim
    function gear(g, x, y, r, n, spokes, rot) {
      const s = Math.ceil(r * 2 + 12), off = mk(s, s), o = off.getContext("2d"), c = s / 2;
      o.translate(c, c); o.rotate(rot); o.translate(-c, -c);
      gearPath(o, c, c, r, n, spokes);
      o.fillStyle = rustPat(o, 0.6); o.fill("evenodd");
      o.globalCompositeOperation = "source-atop";
      o.setTransform(1, 0, 0, 1, 0, 0);
      const gr = o.createLinearGradient(0, 0, s, s); gr.addColorStop(0, "rgba(255,185,140,.26)"); gr.addColorStop(0.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.6)");
      o.fillStyle = gr; o.fillRect(0, 0, s, s);
      o.translate(c, c); o.rotate(rot); o.translate(-c, -c);
      gearPath(o, c, c, r, n, spokes); o.lineWidth = 1.6; o.strokeStyle = "rgba(255,196,150,.26)"; o.stroke();
      g.save(); g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 7; g.shadowOffsetX = 4; g.shadowOffsetY = 5;
      g.drawImage(off, x - c, y - c); g.restore();
    }
    // the frame, as a 9-slice image: riveted bars, corner squares with a small gear each
    const FS = 192, B = 48, frame = mk(FS, FS);
    {
      const g = frame.getContext("2d");
      g.fillStyle = rustPat(g, 0.5); g.fillRect(0, 0, FS, FS);
      g.fillStyle = "rgba(255,150,110,.04)"; g.fillRect(0, 0, FS, FS);
      bevel(g, 1, 1, FS - 2, FS - 2, true, 2);
      bevel(g, B - 6, B - 6, FS - 2 * B + 12, FS - 2 * B + 12, false, 3);
      for (const p of [B - 2, FS - B + 2]) { bevel(g, p - 1, 3, 0.5, B - 10, false, 2); bevel(g, p - 1, FS - B + 7, 0.5, B - 10, false, 2); bevel(g, 3, p - 1, B - 10, 0.5, false, 2); bevel(g, FS - B + 7, p - 1, B - 10, 0.5, false, 2); }
      for (let p = B + 12; p < FS - B; p += 24) { rivet(g, p, 9, 2.6); rivet(g, p, B - 14, 2.6); rivet(g, p, FS - 9, 2.6); rivet(g, p, FS - B + 14, 2.6); rivet(g, 9, p, 2.6); rivet(g, B - 14, p, 2.6); rivet(g, FS - 9, p, 2.6); rivet(g, FS - B + 14, p, 2.6); }
      for (const [x, y] of [[22, 22], [FS - 22, 22], [22, FS - 22], [FS - 22, FS - 22]]) gear(g, x, y, 13, 12, 6, x * 0.1);
      g.clearRect(B, B, FS - 2 * B, FS - 2 * B);
    }
    // gear clusters for two opposite inner corners
    const cluster = (flip) => {
      const S = 256, c = mk(S, S), g = c.getContext("2d");
      const at = (x, y) => (flip ? [S - x, S - y] : [x, y]);
      for (const [x, y, r, n, sp, rot] of [[40, 70, 52, 22, 6, 0.2], [112, 34, 34, 16, 5, 0.5], [92, 104, 22, 12, 5, 0.1], [20, 150, 26, 14, 5, 0.3]]) { const [px, py] = at(x, y); gear(g, px, py, r, n, sp, rot); }
      return c;
    };
    // hammered brass for the title: the old top-to-bottom gold ramp, dimpled and brushed
    const brass = mk(1024, 256);
    {
      const g = brass.getContext("2d"), img = g.createImageData(1024, 256), d = img.data, n1 = noise2(256, 4, 111), r = rng(112);
      const pts = [];
      for (let i = 0; i < 900; i++) pts.push([r() * 1024, r() * 256, 7 + r() * 9]);
      const grid = new Map();
      for (const p of pts) { const k = `${Math.floor(p[0] / 32)},${Math.floor(p[1] / 32)}`; (grid.get(k) || grid.set(k, []).get(k)).push(p); }
      const ramp = [[0, [232, 210, 160]], [0.3, [206, 170, 100]], [0.62, [158, 118, 50]], [1, [84, 58, 20]]];
      for (let y = 0; y < 256; y++) {
        const v = y / 255; let c0 = ramp[0], c1 = ramp[1];
        for (let k = 1; k < ramp.length; k++) if (v <= ramp[k][0]) { c0 = ramp[k - 1]; c1 = ramp[k]; break; }
        const t = (v - c0[0]) / (c1[0] - c0[0]), base = [0, 1, 2].map((j) => c0[1][j] + (c1[1][j] - c0[1][j]) * t);
        for (let x = 0; x < 1024; x++) {
          // nearest hammer dimple: shade it like a shallow bowl lit from the upper left
          let best = 1e9, bp = null;
          const gx = Math.floor(x / 32), gy = Math.floor(y / 32);
          for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (const p of grid.get(`${gx + ox},${gy + oy}`) || []) { const dd = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (dd < best) { best = dd; bp = p; } }
          let k = 1;
          if (bp && best < bp[2] * bp[2]) { const dx = (x - bp[0]) / bp[2], dy = (y - bp[1]) / bp[2]; k += (dx * 0.6 + dy * 0.7) * 0.22; }
          k *= 0.9 + 0.2 * fbm(n1, x / 4, y / 64, 3);                      // brushed grain
          const o = (y * 1024 + x) * 4;
          d[o] = Math.min(255, base[0] * k); d[o + 1] = Math.min(255, base[1] * k); d[o + 2] = Math.min(255, base[2] * k); d[o + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    }
    root.setProperty("--rust", `url(${rust.toDataURL("image/jpeg", 0.88)})`);
    root.setProperty("--frame", `url(${frame.toDataURL()})`);
    root.setProperty("--gearTL", `url(${cluster(false).toDataURL()})`);
    root.setProperty("--gearBR", `url(${cluster(true).toDataURL()})`);
    root.setProperty("--brass", `url(${brass.toDataURL("image/jpeg", 0.9)})`);
    document.documentElement.classList.add("dressed");
  }
  setTimeout(() => {
    try { dressUI(); } catch (e) { console.warn("menu dressing failed", e); }
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([fonts, new Promise((r) => setTimeout(r, 1200))]).then(() => document.documentElement.classList.add("menu-ready"));
  }, 0);

  // ---- the scene's mood. By default it follows the room: game.js calls TitleScene.setMood(easy, pct) whenever the
  // room changes (easy: every opponent is an Easy automaton or a handicapped commander, so the day is sunny over a
  // meadow; pct: your own handicap, 0-50 % of your units' health, darkening it toward the erupting mountain). The
  // Scene picker in the bottom bar can pin one of the three instead; that choice is remembered in this browser.
  const PINNED = { night: [false, 0], sunny: [true, 0], eruption: [false, 50] };
  let handicap = 0, easyRoom = false, onHandicap = null, room = [false, 0], pin = "auto";
  try { const v = localStorage.getItem("ba-scene"); if (PINNED[v]) pin = v; } catch (e) { /* no storage: follow the room */ }
  function applyMood() {
    const [easy, pct] = PINNED[pin] || room;
    const h = Math.min(1, Math.max(0, (Number(pct) || 0) / 50));
    if (h === handicap && !!easy === easyRoom) return;
    handicap = h; easyRoom = !!easy;
    document.documentElement.dataset.mood = h > 0 ? "hard" : easyRoom ? "easy" : "normal";
    if (onHandicap) onHandicap();
  }
  window.TitleScene = { setMood(easy, pct) { room = [!!easy, pct]; applyMood(); } };
  if (scenePick) {
    scenePick.value = pin;
    scenePick.addEventListener("change", () => {
      pin = PINNED[scenePick.value] ? scenePick.value : "auto";
      try { localStorage.setItem("ba-scene", pin); } catch (e) { /* not remembered */ }
      applyMood();
    });
  }
  applyMood();

  if (!canvas || !window.THREE) { stage.classList.add("nogl"); return; }
  const T = window.THREE;

  // ================= helpers: seeded randomness, tileable value noise =================
  function rng(a) {
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const R = rng(1847);
  const rand = (a, b) => a + (b - a) * R();
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // value noise that tiles with period (px, py); fbm octaves double the frequency, so it keeps tiling
  function noise2(px, py, seed) {
    const r = rng(seed), g = new Float32Array(px * py);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
      const a = g[y0 * px + x0], b = g[y0 * px + x1], c = g[y1 * px + x0], d = g[y1 * px + x1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
  }
  function fbm(n, x, y, oct) { let s = 0, a = 0.5, f = 1, w = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); w += a; a *= 0.5; f *= 2; } return s / w; }

  // GLSL noise shared by the sky, fog and beam shaders
  const GLNOISE = `
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
    float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }`;
  // (each #include has to start its own line, even inside a one-line shader)
  const OUT = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";

  let started = false;
  const boot = () => { if (started) return; started = true; try { init(); } catch (e) { console.warn("title scene failed", e); stage.classList.add("nogl"); } };
  // let the menu paint first; the scene is built a moment later
  if (document.readyState === "complete") setTimeout(boot, 30); else addEventListener("load", () => setTimeout(boot, 30));

  function init() {
    let renderer;
    try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
    catch (e) { stage.classList.add("nogl"); return; }
    const small = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 700;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setClearColor(0x000000);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // ================= canvas-painted textures =================
    function tex(w, h, px, draw, opt = {}) {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d");
      if (px) {
        const img = g.createImageData(w, h), d = img.data, out = [0, 0, 0, 255];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          out[3] = 255; px(x, y, out);
          const o = (y * w + x) * 4;
          d[o] = out[0]; d[o + 1] = out[1]; d[o + 2] = out[2]; d[o + 3] = out[3];
        }
        g.putImageData(img, 0, 0);
      }
      if (draw) draw(g, w, h);
      const t = new T.CanvasTexture(c);
      if (opt.data !== true) t.colorSpace = T.SRGBColorSpace;
      t.wrapS = t.wrapT = opt.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
      t.anisotropy = ANISO;
      return t;
    }

    // ================= surfaces painted on the GPU =================
    // Each surface is a GLSL recipe mat(uv) -> albedo, alpha, height, roughness, metalness, occlusion, glow. It is
    // baked once at load into colour, normal (from the height) and ORM maps (occlusion/roughness/metal in R/G/B, the
    // channels three.js reads them from), read back and kept as ordinary repeating textures. Every pattern tiles,
    // because its noise has a period that divides the texture.
    const TS = small ? 512 : 1024;
    const TEXLIB = `
      struct M { vec3 albedo; float alpha; float height; float rough; float metal; float ao; vec3 emit; };
      M base(){ M m; m.albedo = vec3(0.5); m.alpha = 1.0; m.height = 0.5; m.rough = 0.8; m.metal = 0.0; m.ao = 1.0; m.emit = vec3(0.0); return m; }
      float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
      float tnoise(vec2 p, vec2 per){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash12(mod(i, per)), b = hash12(mod(i + vec2(1.0, 0.0), per)), c = hash12(mod(i + vec2(0.0, 1.0), per)), d = hash12(mod(i + vec2(1.0, 1.0), per));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
      float tfbm(vec2 p, vec2 per, int oct){ float s = 0.0, a = 0.5, w = 0.0;
        for (int i = 0; i < 7; i++){ if (i >= oct) break; s += a * tnoise(p, per); w += a; p *= 2.0; per *= 2.0; a *= 0.5; } return s / w; }
      // tileable Voronoi: (distance to nearest site, gap to the second, the cell's random id)
      vec3 tvor(vec2 p, vec2 per){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)); vec2 c = mod(i + g, per);
          vec2 r = g + hash22(c) * 0.8 + 0.1 - f; float d = dot(r, r);
          if (d < d1){ d2 = d1; d1 = d; id = hash12(c + 7.1); } else if (d < d2) d2 = d; }
        d1 = sqrt(d1); d2 = sqrt(d2); return vec3(d1, d2 - d1, id); }
      float sat(float x){ return clamp(x, 0.0, 1.0); }`;

    const RECIPES = {
      // riveted bronze plate: staggered plates, bevelled seams, domed rivets, rust running down from every seam,
      // verdigris blooming at the edges, soot streaks
      plate: `M mat(vec2 uv){ M m = base();
        vec2 g = uv * vec2(4.0, 8.0); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5;
        vec2 f = fract(g); vec2 cid = mod(floor(g), vec2(4.0, 8.0)); float ph = hash12(cid * 1.37 + 3.1);
        vec2 q = vec2(f.x * 2.0, f.y);
        float ex = min(q.x, 2.0 - q.x), ey = min(q.y, 1.0 - q.y), e = min(ex, ey);
        float groove = 1.0 - smoothstep(0.0, 0.028, e), bevel = smoothstep(0.028, 0.08, e);
        float d1 = length(vec2((fract(q.x / 0.2) - 0.5) * 0.2, ey - 0.075));
        float d2 = length(vec2(ex - 0.075, (fract(q.y / 0.2) - 0.5) * 0.2));
        float d = min(d1, d2), rr = d / 0.03;
        float riv = sqrt(max(0.0, 1.0 - rr * rr)), ring = smoothstep(0.05, 0.03, d) * (1.0 - riv);
        float dent = tfbm(uv * 6.0, vec2(6.0), 4), fine = tfbm(uv * 96.0, vec2(96.0), 4), pit = tfbm(uv * 256.0, vec2(256.0), 2);
        float streak = tfbm(vec2(uv.x * 128.0, uv.y * 6.0), vec2(128.0, 6.0), 4);
        float drip = exp(-(1.0 - f.y) * 3.5) * smoothstep(0.4, 0.75, streak);
        float rust = sat(smoothstep(0.5, 0.72, tfbm(uv * 20.0 + 3.7, vec2(20.0), 5) + drip * 0.45 + groove * 0.25 + ring * 0.35));
        float verd = smoothstep(0.62, 0.8, tfbm(uv * 12.0 + 9.1, vec2(12.0), 4) + (1.0 - bevel) * 0.18) * (1.0 - rust * 0.6);
        vec3 bronze = mix(vec3(0.40, 0.27, 0.15), vec3(0.64, 0.47, 0.27), ph) * (0.78 + 0.42 * fine);
        bronze *= 1.0 - 0.4 * smoothstep(0.45, 0.85, streak);
        vec3 rustC = mix(vec3(0.40, 0.17, 0.07), vec3(0.18, 0.08, 0.04), pit);
        vec3 verdC = mix(vec3(0.22, 0.40, 0.34), vec3(0.42, 0.60, 0.52), fine);
        vec3 c = mix(mix(bronze, rustC, rust), verdC, verd);
        c = mix(c, c * 1.3 + 0.05, riv * (1.0 - rust));
        c *= mix(1.0, 0.3, groove);
        m.albedo = c;
        m.height = 0.55 + bevel * 0.08 + (dent - 0.5) * 0.12 + riv * 0.2 - groove * 0.28 - rust * pit * 0.08;
        m.rough = mix(mix(0.32, 0.6, smoothstep(0.4, 0.85, streak)), 0.92, rust); m.rough = mix(m.rough, 0.8, verd);
        m.metal = (1.0 - rust) * (1.0 - verd * 0.85) * 0.9;
        m.ao = mix(0.5, 1.0, bevel) * (1.0 - ring * 0.45);
        return m; }`,
      // standing-seam copper gone to verdigris, for the cones and caps
      copper: `M mat(vec2 uv){ M m = base();
        float x = uv.x * 24.0, fx = fract(x), col = floor(x);
        float seam = exp(-pow(min(fx, 1.0 - fx) * 28.0, 2.0));
        float yy = uv.y * 6.0 + hash12(vec2(mod(col, 24.0), 1.0)) ; float fy = fract(yy);
        float cross = exp(-pow(min(fy, 1.0 - fy) * 60.0, 2.0)) * (1.0 - seam);
        float fine = tfbm(uv * 128.0, vec2(128.0), 3), dent = tfbm(uv * 8.0, vec2(8.0), 4);
        float streak = tfbm(vec2(uv.x * 160.0, uv.y * 5.0), vec2(160.0, 5.0), 4);
        float verd = sat(smoothstep(0.4, 0.68, tfbm(uv * 10.0, vec2(10.0), 5) * 0.75 + streak * 0.45 + seam * 0.2));
        vec3 cu = mix(vec3(0.46, 0.24, 0.13), vec3(0.62, 0.36, 0.2), fine) * (0.8 + 0.3 * dent);
        vec3 vc = mix(vec3(0.20, 0.42, 0.36), vec3(0.42, 0.62, 0.54), fine);
        m.albedo = mix(cu, vc, verd) * (1.0 - 0.25 * smoothstep(0.55, 0.9, streak));
        m.height = 0.5 + seam * 0.3 + cross * 0.1 + (dent - 0.5) * 0.08 + verd * fine * 0.04;
        m.rough = mix(0.38, 0.85, verd); m.metal = (1.0 - verd) * 0.9; m.ao = 1.0 - (1.0 - seam) * 0.1;
        return m; }`,
      // soot-black iron: bolted straps, hammer marks, scratches, rust blooms
      iron: `M mat(vec2 uv){ M m = base();
        vec2 g = uv * 2.0; vec2 f = fract(g);
        float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float strap = smoothstep(0.08, 0.06, e);
        vec2 b = vec2(fract(f.x * 8.0) - 0.5, (min(f.y, 1.0 - f.y) - 0.035) * 8.0);
        float bolt = smoothstep(0.32, 0.22, length(b)) * strap;
        float fine = tfbm(uv * 128.0, vec2(128.0), 4), ham = tvor(uv * 24.0, vec2(24.0)).x;
        float scratch = smoothstep(0.9, 1.0, tnoise(vec2(uv.x * 900.0, uv.y * 12.0), vec2(900.0, 12.0)));
        float rust = smoothstep(0.62, 0.8, tfbm(uv * 14.0 + 2.0, vec2(14.0), 5) + strap * 0.08);
        vec3 c = vec3(0.13, 0.12, 0.115) * (0.7 + 0.6 * fine) + scratch * 0.08;
        c = mix(c, vec3(0.3, 0.13, 0.06) * (0.7 + 0.5 * fine), rust);
        m.albedo = c; m.height = 0.5 + strap * 0.1 + bolt * 0.2 - ham * 0.06 - scratch * 0.03;
        m.rough = mix(0.5 - scratch * 0.2, 0.9, rust); m.metal = 0.85 * (1.0 - rust); m.ao = 1.0 - (1.0 - strap) * 0.08;
        return m; }`,
      // the city's houses: ashlar ground floor, timber-framed plaster above, glazed windows (some lit), shutters
      facade: `M mat(vec2 uv){ M m = base();
        vec2 bay = uv * vec2(4.0, 3.0); vec2 bid = floor(bay); vec2 f = fract(bay);
        float h = hash12(bid + 1.3), fine = tfbm(uv * 64.0, vec2(64.0), 4), big = tfbm(uv * 6.0, vec2(6.0), 3);
        bool ground = bid.y < 0.5;
        vec3 c = vec3(0.80, 0.74, 0.62) * (0.84 + 0.3 * fine) * (0.84 + 0.25 * big);
        c *= 1.0 - 0.3 * smoothstep(0.4, 0.0, f.y) * tfbm(vec2(uv.x * 40.0, uv.y * 3.0), vec2(40.0, 3.0), 3);
        float hgt = 0.5 + fine * 0.04, rough = 0.92, ao = 1.0;
        if (ground) {
          vec2 sg = uv * vec2(16.0, 12.0); float r = floor(sg.y); sg.x += mod(r, 2.0) * 0.5; vec2 sf = fract(sg);
          float sh = hash12(mod(floor(sg), vec2(16.0, 12.0)));
          float edge = min(min(sf.x, 1.0 - sf.x) * 0.75, min(sf.y, 1.0 - sf.y)), mortar = 1.0 - smoothstep(0.03, 0.09, edge);
          c = vec3(0.56, 0.53, 0.48) * (0.72 + 0.38 * sh) * (0.8 + 0.35 * fine); c = mix(c, vec3(0.16, 0.15, 0.14), mortar);
          hgt = 0.58 - mortar * 0.28 + fine * 0.06; ao = 1.0 - mortar * 0.4;
        } else {
          float post = 1.0 - smoothstep(0.035, 0.045, min(f.x, 1.0 - f.x));
          float beam = 1.0 - smoothstep(0.04, 0.05, min(f.y, 1.0 - f.y));
          float brace = (h > 0.5 && f.x < 0.27) ? 1.0 - smoothstep(0.018, 0.026, abs(f.y - f.x * 2.6) / 2.8) : 0.0;
          float timber = max(max(post, beam), brace);
          vec3 wood = vec3(0.2, 0.13, 0.08) * (0.65 + 0.6 * tfbm(vec2(uv.x * 220.0, uv.y * 24.0), vec2(220.0, 24.0), 3));
          c = mix(c, wood, timber); hgt += timber * 0.12; rough = mix(rough, 0.8, timber);
        }
        vec2 wc = f - vec2(0.5, 0.53), ws = vec2(0.16, 0.26);
        float door = (ground && h > 0.7) ? 1.0 : 0.0;
        if (door > 0.5) { wc = f - vec2(0.5, 0.36); ws = vec2(0.19, 0.36); }
        vec2 aw = abs(wc);
        float win = step(aw.x, ws.x) * step(aw.y, ws.y);
        float frame = step(aw.x, ws.x + 0.035) * step(aw.y, ws.y + 0.035) * (1.0 - win);
        float sill = step(aw.x, ws.x + 0.06) * step(-ws.y - 0.075, wc.y) * step(wc.y, -ws.y - 0.035);
        float mull = sat((1.0 - step(0.012, aw.x)) + (1.0 - step(0.012, abs(wc.y - 0.03))));
        float lit = step(0.48, hash12(bid * 3.7 + 11.0)) * (1.0 - door);
        if (win > 0.5) {
          c = mix(vec3(0.04, 0.045, 0.05), vec3(0.12, 0.09, 0.06), mull); hgt = 0.22 + mull * 0.08; rough = mix(0.08, 0.8, mull); ao = 0.6;
          if (door > 0.5) { c = vec3(0.2, 0.13, 0.08) * (0.7 + 0.5 * tfbm(vec2(uv.x * 140.0, uv.y * 10.0), vec2(140.0, 10.0), 3)); hgt = 0.32; rough = 0.8; }
          m.emit = lit * mix(vec3(1.0, 0.45, 0.14), vec3(1.0, 0.72, 0.38), f.y) * (1.0 - mull) * (0.55 + 0.6 * hash12(bid + 5.0));
        }
        if (frame > 0.5) { c = vec3(0.24, 0.16, 0.1); hgt = 0.62; rough = 0.8; }
        if (sill > 0.5) { c = vec3(0.52, 0.49, 0.44); hgt = 0.64; }
        if (!ground && step(0.6, hash12(bid * 2.1 + 4.0)) > 0.5 && aw.y < ws.y && aw.x > ws.x + 0.035 && aw.x < ws.x * 2.0 + 0.04) {
          c = mix(vec3(0.16, 0.24, 0.2), vec3(0.34, 0.13, 0.09), hash12(bid)) * (0.75 + 0.4 * fine);
          hgt = 0.58 + 0.03 * step(0.5, fract(wc.y * 22.0)); rough = 0.85;
        }
        m.albedo = c; m.height = hgt; m.rough = rough; m.ao = ao;
        return m; }`,
      // roof slates, left neutral so each house's own tint (copper, rust tile, slate) shows through
      tiles: `M mat(vec2 uv){ M m = base();
        vec2 g = uv * vec2(18.0, 14.0); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5;
        vec2 f = fract(g); float sh = hash12(mod(floor(g), vec2(18.0, 14.0)));
        float gap = 1.0 - smoothstep(0.0, 0.07, min(f.x, 1.0 - f.x));
        float fine = tfbm(uv * 96.0, vec2(96.0), 3);
        float moss = smoothstep(0.6, 0.78, tfbm(uv * 8.0, vec2(8.0), 4));
        vec3 c = vec3(0.62) * (0.7 + 0.4 * sh) * (0.85 + 0.3 * fine);
        c = mix(c, vec3(0.35, 0.38, 0.22), moss * 0.6) * mix(1.0, 0.35, gap);
        m.albedo = c; m.height = 0.35 + (1.0 - f.y) * 0.4 - gap * 0.2 + fine * 0.04; m.rough = 0.75; m.metal = 0.15; m.ao = mix(0.6, 1.0, f.y);
        return m; }`,
      // dressed stone: coursed blocks with chipped arrises, mortar, soot runs, moss
      ashlar: `M mat(vec2 uv){ M m = base();
        vec2 g = uv * vec2(8.0, 16.0); float row = floor(g.y); g.x += mod(row, 2.0) * 0.5;
        vec2 f = fract(g); float sh = hash12(mod(floor(g), vec2(8.0, 16.0)) + 2.3);
        vec2 q = vec2(f.x * 2.0, f.y); float e = min(min(q.x, 2.0 - q.x), min(q.y, 1.0 - q.y));
        float chip = tfbm(uv * 64.0, vec2(64.0), 3), fine = tfbm(uv * 128.0, vec2(128.0), 4), big = tfbm(uv * 4.0, vec2(4.0), 3);
        float mortar = 1.0 - smoothstep(0.03, 0.07 + chip * 0.07, e);
        float moss = smoothstep(0.62, 0.8, tfbm(uv * 10.0 + 4.0, vec2(10.0), 4));
        float soot = smoothstep(0.5, 0.85, tfbm(vec2(uv.x * 32.0, uv.y * 3.0), vec2(32.0, 3.0), 4));
        vec3 c = mix(vec3(0.27, 0.25, 0.22), vec3(0.45, 0.41, 0.35), sh) * (0.8 + 0.35 * fine) * (0.85 + 0.3 * big);
        c = mix(c, vec3(0.1, 0.095, 0.085), mortar); c = mix(c, vec3(0.18, 0.22, 0.12), moss * 0.55); c *= 1.0 - soot * 0.4;
        m.albedo = c;
        m.height = 0.5 + smoothstep(0.03, 0.22, e) * 0.12 * (0.6 + chip) - mortar * 0.3 + fine * 0.05;
        m.rough = 0.9; m.ao = 1.0 - mortar * 0.5;
        return m; }`,
      // timber: planks with long grain, seams, the odd knot
      timber: `M mat(vec2 uv){ M m = base();
        vec2 g = uv * vec2(1.0, 6.0); float plank = mod(floor(g.y), 6.0); vec2 f = fract(g);
        float ph = hash12(vec2(plank, 2.0));
        float grain = tfbm(vec2(uv.x * 4.0 + ph * 8.0, uv.y * 192.0), vec2(4.0, 192.0), 4);
        float seam = 1.0 - smoothstep(0.0, 0.05, min(f.y, 1.0 - f.y));
        float knot = smoothstep(0.1, 0.0, length((fract(uv * vec2(3.0, 6.0) + ph) - 0.5) * vec2(1.0, 2.2))) * step(0.65, ph);
        vec3 c = mix(vec3(0.15, 0.095, 0.055), vec3(0.3, 0.2, 0.11), ph) * (0.65 + 0.65 * grain);
        m.albedo = mix(c, vec3(0.05, 0.035, 0.025), clamp(seam * 0.8 + knot * 0.6, 0.0, 1.0));
        m.height = 0.5 + grain * 0.15 - seam * 0.3 - knot * 0.1; m.rough = 0.85; m.ao = 1.0 - seam * 0.5;
        return m; }`,
      // trodden earth: churned by boots, pebbles, puddles that hold the lamplight
      dirt: `M mat(vec2 uv){ M m = base();
        float big = tfbm(uv * 4.0, vec2(4.0), 4), mid = tfbm(uv * 24.0, vec2(24.0), 4), fine = tfbm(uv * 160.0, vec2(160.0), 3);
        vec3 v = tvor(uv * 48.0, vec2(48.0)); float print = smoothstep(0.35, 0.1, v.x) * step(0.55, v.z);
        vec3 st = tvor(uv * 70.0, vec2(70.0)); float pebble = smoothstep(0.22, 0.12, st.x) * step(0.88, st.z);
        float puddle = 0.0;
        vec3 c = mix(vec3(0.12, 0.105, 0.09), vec3(0.23, 0.2, 0.165), mid) * (0.75 + 0.45 * fine) * (0.85 + 0.3 * big);
        c *= 1.0 - print * 0.35;
        c = mix(c, vec3(0.34, 0.32, 0.29) * (0.8 + 0.4 * fine), pebble);
        m.albedo = mix(c, vec3(0.02, 0.02, 0.025), puddle * 0.9);
        m.height = mix(0.45 + mid * 0.2 + fine * 0.08 - print * 0.12 + pebble * 0.25, 0.5, puddle);
        m.rough = mix(0.95, 0.22, puddle); m.ao = 0.7 + 0.3 * (1.0 - print);
        return m; }`,
      // flagstones for the city floor and the ramp
      flags: `M mat(vec2 uv){ M m = base();
        vec3 v = tvor(uv * 14.0, vec2(14.0)); float mortar = 1.0 - smoothstep(0.02, 0.09, v.y);
        float fine = tfbm(uv * 96.0, vec2(96.0), 4);
        vec3 c = mix(vec3(0.36, 0.34, 0.31), vec3(0.54, 0.5, 0.45), v.z) * (0.75 + 0.4 * fine);
        m.albedo = mix(c, vec3(0.1, 0.095, 0.09), mortar);
        m.height = 0.55 - mortar * 0.3 + fine * 0.06 - v.x * 0.06; m.rough = 0.88; m.ao = 1.0 - mortar * 0.5;
        return m; }`,
      // the plain: grass tufts, dry straw, mud, scattered stones
      ground: `M mat(vec2 uv){ M m = base();
        float grass = tfbm(uv * 160.0, vec2(160.0), 3), clump = tfbm(uv * 24.0, vec2(24.0), 4);
        float mud = smoothstep(0.52, 0.68, tfbm(uv * 5.0 + 2.3, vec2(5.0), 4));
        vec3 v = tvor(uv * 40.0, vec2(40.0)); float stone = smoothstep(0.3, 0.18, v.x) * step(0.84, v.z);
        vec3 g = mix(vec3(0.12, 0.15, 0.07), vec3(0.24, 0.26, 0.12), clump) * (0.55 + 0.85 * grass);
        g = mix(g, vec3(0.32, 0.28, 0.16) * (0.7 + 0.5 * grass), smoothstep(0.62, 0.8, clump) * 0.6);
        vec3 c = mix(g, vec3(0.16, 0.13, 0.09) * (0.7 + 0.5 * grass), mud);
        m.albedo = mix(c, vec3(0.34, 0.32, 0.29) * (0.8 + 0.3 * grass), stone);
        m.height = 0.45 + grass * 0.25 * (1.0 - mud) + clump * 0.1 + stone * 0.3 - mud * 0.1;
        m.rough = mix(0.95, 0.55, mud); m.ao = 0.65 + 0.35 * grass;
        return m; }`,
      // the road: setts in rows across it, mud between, worn ruts, puddles that catch the moon, grass at the edges
      // (u runs along the road, v across it)
      road: `M mat(vec2 uv){ M m = base();
        vec2 g = uv * vec2(40.0, 24.0); float colm = floor(g.x); g.y += mod(colm, 2.0) * 0.5;
        vec2 f = fract(g); float sh = hash12(mod(floor(g), vec2(40.0, 24.0)) + 0.7);
        float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float stoneM = smoothstep(0.05, 0.15, e);
        float dome = stoneM * (0.6 + 0.4 * sqrt(max(0.0, 1.0 - (length(f - 0.5) * 1.5) * (length(f - 0.5) * 1.5))));
        float fine = tfbm(uv * vec2(256.0, 128.0), vec2(256.0, 128.0), 3);
        float v = uv.y, en = tfbm(vec2(uv.x * 30.0, uv.y * 4.0), vec2(30.0, 4.0), 3) * 0.14;
        m.alpha = smoothstep(0.03 + en, 0.14 + en, v) * smoothstep(0.97 - en, 0.86 - en, v);
        float r1 = (v - 0.36) * 20.0, r2 = (v - 0.64) * 20.0; float rut = exp(-r1 * r1) + exp(-r2 * r2);
        float puddle = smoothstep(0.6, 0.65, tfbm(uv * vec2(6.0, 4.0) + 1.7, vec2(6.0, 4.0), 4) + rut * 0.14);
        vec3 sc = mix(vec3(0.27, 0.25, 0.22), vec3(0.44, 0.4, 0.35), sh) * (0.75 + 0.4 * fine);
        vec3 c = mix(vec3(0.15, 0.12, 0.09) * (0.8 + 0.4 * fine), sc, stoneM * (1.0 - rut * 0.55));
        float creep = smoothstep(0.32, 0.05, min(v, 1.0 - v)) * (1.0 - stoneM * 0.7);
        c = mix(c, vec3(0.13, 0.16, 0.07), creep * 0.85);
        c = mix(c, vec3(0.025, 0.025, 0.03), puddle * 0.9);
        m.albedo = c;
        m.height = mix(0.35 + dome * 0.35 - rut * 0.12 + fine * 0.04, 0.42, puddle);
        m.rough = mix(mix(0.92, 0.72, stoneM), 0.04, puddle); m.ao = 0.6 + 0.4 * stoneM;
        return m; }`,
      // layered dark rock: strata, cracks, lichen
      rock: `M mat(vec2 uv){ M m = base();
        float strata = tfbm(vec2(uv.x * 6.0, uv.y * 48.0), vec2(6.0, 48.0), 4), n = tfbm(uv * 16.0, vec2(16.0), 5);
        vec3 v = tvor(uv * vec2(12.0, 6.0), vec2(12.0, 6.0)); float crack = 1.0 - smoothstep(0.0, 0.05, v.y);
        float fine = tfbm(uv * 128.0, vec2(128.0), 3);
        vec3 c = mix(vec3(0.14, 0.13, 0.12), vec3(0.3, 0.28, 0.25), n) * (0.7 + 0.5 * strata) * (0.85 + 0.3 * fine);
        c = mix(c, vec3(0.03), crack * 0.85);
        c = mix(c, vec3(0.36, 0.38, 0.3), smoothstep(0.66, 0.8, tfbm(uv * 24.0 + 5.0, vec2(24.0), 3)) * 0.45);
        m.albedo = c; m.height = 0.5 + (n - 0.5) * 0.4 + strata * 0.2 - crack * 0.35 + v.x * 0.1 + fine * 0.05;
        m.rough = 0.9; m.ao = 1.0 - crack * 0.55;
        return m; }`,
    };
    const bakeScene = new T.Scene(), bakeCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bakeQuad = new T.Mesh(new T.PlaneGeometry(2, 2)); bakeQuad.frustumCulled = false; bakeScene.add(bakeQuad);
    const bakedTex = [];
    function bakeSurface(name, normal, withGlow) {
      const size = TS, rt = new T.WebGLRenderTarget(size, size, { depthBuffer: false });
      const k = (normal * size / 1024).toFixed(3), e = (1 / size).toFixed(8);
      const outs = {
        map: "vec4(m.albedo, m.alpha)",
        normal: `vec4(normalize(vec3((H(vUv - vec2(${e}, 0.0)) - H(vUv + vec2(${e}, 0.0))) * ${k}, (H(vUv - vec2(0.0, ${e})) - H(vUv + vec2(0.0, ${e}))) * ${k}, 1.0)) * 0.5 + 0.5, 1.0)`,
        orm: "vec4(m.ao, m.rough, m.metal, 1.0)",
        emit: "vec4(m.emit, 1.0)",
      };
      const set = {};
      for (const key of withGlow ? ["map", "normal", "orm", "emit"] : ["map", "normal", "orm"]) {
        bakeQuad.material = new T.ShaderMaterial({
          vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
          fragmentShader: `varying vec2 vUv; ${TEXLIB}\n${RECIPES[name]}\nfloat H(vec2 p){ return mat(p).height; }\nvoid main(){ M m = mat(vUv); gl_FragColor = ${outs[key]}; }`,
        });
        renderer.setRenderTarget(rt); renderer.render(bakeScene, bakeCam);
        const buf = new Uint8Array(size * size * 4);
        renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
        bakeQuad.material.dispose();
        const tx = new T.DataTexture(buf, size, size);
        tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.magFilter = T.LinearFilter; tx.minFilter = T.LinearMipmapLinearFilter;
        tx.generateMipmaps = true; tx.anisotropy = ANISO;
        tx.colorSpace = key === "map" || key === "emit" ? T.SRGBColorSpace : T.NoColorSpace;
        tx.needsUpdate = true;
        set[key] = tx; bakedTex.push(tx);
      }
      renderer.setRenderTarget(null); rt.dispose();
      return set;
    }
    const SURF = {
      plate: bakeSurface("plate", 7), copper: bakeSurface("copper", 5), iron: bakeSurface("iron", 6), facade: bakeSurface("facade", 5, true),
      tiles: bakeSurface("tiles", 6), flags: bakeSurface("flags", 6), ashlar: bakeSurface("ashlar", 7), timber: bakeSurface("timber", 6), ground: bakeSurface("ground", 9), road: bakeSurface("road", 7), dirt: bakeSurface("dirt", 7), rock: bakeSurface("rock", 8),
    };
    const reps = [];
    const rep = (t, x, y) => { if (!t) return null; const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; reps.push(c); return c; };
    // a PBR material from a baked surface, repeated (rx, ry) times
    function surf(name, rx, ry, o = {}) {
      const s = SURF[name], orm = rep(s.orm, rx, ry);
      const p = { map: rep(s.map, rx, ry), normalMap: rep(s.normal, rx, ry), roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1, envMapIntensity: 0.45, ...o };
      if (s.emit) { p.emissiveMap = rep(s.emit, rx, ry); p.emissive = new T.Color("#ffffff"); }
      return new T.MeshStandardMaterial(p);
    }

    const puffTex = (() => {
      const n1 = noise2(8, 8, 17);
      return tex(128, 128, (x, y, o) => {
        const dx = (x - 64) / 64, dy = (y - 64) / 64, r = Math.sqrt(dx * dx + dy * dy);
        const a = Math.pow(Math.max(0, 1 - r), 1.5) * (0.45 + 0.8 * fbm(n1, x / 16, y / 16, 4));
        o[0] = o[1] = o[2] = 255; o[3] = Math.min(255, a * 255);
      }, null, { clamp: true });
    })();
    const glowTex = tex(128, 128, null, (g) => {
      // a gaussian with a long soft tail, eased to nothing at the rim: no visible edge
      const img = g.createImageData(128, 128);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const r = Math.hypot(x - 63.5, y - 63.5) / 64, a = (0.75 * Math.exp(-r * r * 14) + 0.25 * Math.exp(-r * r * 4)) * smooth(1, 0.6, r), o = (y * 128 + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(255 * a);
      }
      g.putImageData(img, 0, 0);
    }, { clamp: true });
    const raysTex = tex(256, 256, null, (g) => {
      const r = rng(21);
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + r() * 0.2, len = 70 + r() * 58, w = 0.03 + r() * 0.05;
        const gr = g.createRadialGradient(128, 128, 0, 128, 128, len);
        gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr; g.beginPath(); g.moveTo(128, 128);
        g.lineTo(128 + Math.cos(a - w) * len, 128 + Math.sin(a - w) * len); g.lineTo(128 + Math.cos(a + w) * len, 128 + Math.sin(a + w) * len); g.fill();
      }
    }, { clamp: true });
    // the Concord's standard: oxblood cloth, a brass gear, swallow-tailed
    const bannerTex = tex(256, 512, null, (g) => {
      g.scale(2, 2);
      g.fillStyle = "#5c1a15"; g.fillRect(0, 0, 128, 256);
      g.fillStyle = "#3a0f0c"; g.fillRect(0, 0, 128, 10);
      g.strokeStyle = "#b48a3e"; g.lineWidth = 5; g.strokeRect(10, 16, 108, 200);
      g.save(); g.translate(64, 104); g.fillStyle = "#c9a04a";
      for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillRect(-6, -40, 12, 14); }
      g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#5c1a15"; g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#8fd0ff"; g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fill();
      g.restore();
      g.globalCompositeOperation = "destination-out";
      g.beginPath(); g.moveTo(0, 256); g.lineTo(64, 200); g.lineTo(128, 256); g.fill();
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = 0.12; g.fillStyle = "#000";
      for (let i = 0; i < 256; i += 2) { g.fillRect(0, i, 128, 0.5); g.fillRect(i / 2, 0, 0.5, 256); }
    });
    const furnaceTex = tex(64, 128, null, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, "#050302"); gr.addColorStop(0.45, "#2a0e04"); gr.addColorStop(0.8, "#c24f12"); gr.addColorStop(1, "#ffb347");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    }, { clamp: true });

    // ================= scene, camera, light =================
    const scene = new T.Scene();
    const FOG = new T.Color("#342f2a"), FOG_D = 0.0021;
    scene.fog = new T.FogExp2(FOG, FOG_D);
    const ASPECT = 2.39;
    const cam = new T.PerspectiveCamera(32, ASPECT, 0.5, 8000);
    const CAM0 = new T.Vector3(-54, 14, 330);
    const PX = { value: 600 };            // pixels per world unit at distance 1, for point sprites
    const TIME = { value: 0 }, MIST = { value: 1 }, GAIN = { value: 1 }, REFL_TINT = { value: new T.Color(1, 1, 1) };     // GAIN: lifts the glowing things when the handicap lowers the exposure

    // the moon hangs behind and left of the spire; it is also the key light, so everything is rim-lit from behind
    const MOON_DIR = new T.Vector3(-0.13, 0.27, -1).normalize();
    const ORB = new T.Vector3(0.95, 101.4, 0);
    {
      // three.js fog, extended: besides distance haze, a mist that hugs the ground and thins with height, rolls with
      // the wind, and is lit: silver toward the moon, blue round the beacon, orange at the furnace gate. A material
      // can opt out of the distance haze (FOG_HEIGHT_ONLY) or raise the mist (FOG_MIST_H, in metres).
      const v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
      const gth = Math.atan2(CAM0.x, CAM0.z), gate = new T.Vector3(Math.sin(gth) * 52, 5, Math.cos(gth) * 52);
      const C = T.ShaderChunk;
      C.fog_pars_vertex = "#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif";
      C.fog_vertex = `#ifdef USE_FOG
        vFogDepth = - mvPosition.z;
        vec3 fogV = mvPosition.xyz - viewMatrix[3].xyz;
        vFogWorld = vec3(dot(viewMatrix[0].xyz, fogV), dot(viewMatrix[1].xyz, fogV), dot(viewMatrix[2].xyz, fogV));
      #endif`;
      C.fog_pars_fragment = `#ifdef USE_FOG
        uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld; uniform float fogTime, fogMist;
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #else
          uniform float fogNear; uniform float fogFar;
        #endif
        #ifndef FOG_MIST_H
          #define FOG_MIST_H 4.0
        #endif
        float fogHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float fogVal(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(fogHash(i), fogHash(i + vec2(1.0, 0.0)), u.x), mix(fogHash(i + vec2(0.0, 1.0)), fogHash(i + vec2(1.0, 1.0)), u.x), u.y); }
        float fogNoise(vec2 p){ return fogVal(p) * 0.65 + fogVal(p * 2.1 + 3.7) * 0.35; }
      #endif`;
      C.fog_fragment = `#ifdef USE_FOG
        vec3 fogRay = vFogWorld - cameraPosition;
        float fogDist = length(fogRay);
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        #else
          float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        #endif
        #ifdef FOG_HEIGHT_ONLY
          fogFactor = 0.0;
        #endif
        float roll = 0.4 + 1.2 * fogNoise(vFogWorld.xz * 0.011 + vec2(fogTime * 0.035, fogTime * 0.012));
        float mist = (1.0 - exp(-fogDist * 0.007)) * exp(-max(vFogWorld.y, 0.0) / FOG_MIST_H) * roll * fogMist;
        fogFactor = 1.0 - (1.0 - fogFactor) * (1.0 - clamp(mist * 0.75, 0.0, 0.9));
        vec3 fogDir = fogRay / max(fogDist, 0.001);
        vec3 fogC = fogColor * (1.0 + 0.55 * pow(max(dot(fogDir, ${v3(MOON_DIR)}), 0.0), 8.0));
        fogC += vec3(0.02, 0.05, 0.1) * exp(-length(vFogWorld - ${v3(ORB)}) / 60.0);
        fogC += vec3(0.30, 0.11, 0.025) * exp(-length(vFogWorld - ${v3(gate)}) / 20.0);
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
      #endif`;
    }
    const hemi = new T.HemisphereLight("#474a52", "#1a1714", 0.7);
    scene.add(hemi);
    const moon = new T.DirectionalLight("#cfd6e2", 3.2);
    moon.position.copy(MOON_DIR).multiplyScalar(520).add(new T.Vector3(0, 0, 120));
    moon.target.position.set(0, 0, 120);
    moon.castShadow = true;
    moon.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    Object.assign(moon.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 50, far: 1200 });
    moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.06;
    scene.add(moon, moon.target);
    // a low warm wash from the front: furnace-light from the gate and the lamps on the road
    // lightning: a hard white light over everything for a moment, and a jagged bolt over the hills
    const strike = new T.DirectionalLight("#dfe6ff", 0); strike.position.set(-200, 500, -600); scene.add(strike);
    const boltMat = new T.MeshBasicMaterial({ color: new T.Color("#e8eeff").multiplyScalar(12), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide });
    const bolts = [0, 1, 2].map(() => { const b = new T.Mesh(new T.BufferGeometry(), boltMat); b.frustumCulled = false; b.visible = false; scene.add(b); return b; });
    let boltCount = 1;
    const boltDir = new T.Vector3(0, 0.3, -1);
    // no handicap throws one white bolt; a heavy one (over half the 50 % maximum) two or three violet-white ones at once
    function newBolt() {
      const hard = H > 0.5;
      boltCount = hard ? 1 + Math.floor(Math.random() * 3) : 1;
      boltMat.color.set(hard ? "#e4d4ff" : "#e8eeff").multiplyScalar(hard ? 14 : 12);
      bolts.forEach((b, i) => { if (i < boltCount) oneBolt(b, i === 0); });
    }
    function oneBolt(bolt, first) {
      // a ribbon zigzagging down from the cloud base, with forks, somewhere over the hills behind the city
      const pos = [], x0 = (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 520), z = -800 - Math.random() * 400;
      const branch = (x, y, yEnd, w) => {
        let px = x, py = y;
        while (py > yEnd) {
          const nx = px + (Math.random() - 0.5) * 38, ny = py - 14 - Math.random() * 22;
          pos.push(px - w, py, z, px + w, py, z, nx + w, ny, z, px - w, py, z, nx + w, ny, z, nx - w, ny, z);
          if (w > 1.0 && Math.random() < 0.08 + 0.06 * H) branch(nx, ny, ny - 60 - Math.random() * 90, w * 0.5);
          px = nx; py = ny;
        }
      };
      branch(x0, 460, 20, 2.4);
      bolt.geometry.dispose(); bolt.geometry = new T.BufferGeometry(); bolt.geometry.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      if (first) { strike.position.set(x0, 600, z); boltDir.set(x0, 300, z).sub(CAM0).normalize(); }
    }
    const fire = new T.DirectionalLight("#ff9258", 0.9);
    fire.position.set(160, 40, 420); fire.target.position.set(-20, 0, 100);
    scene.add(fire, fire.target);

    // ================= sky: storm cloud, a fogged moon, the beacon's glow =================
    const skyU = {
      uTime: TIME, uFlash: { value: 0 }, uFog: { value: FOG },
      uMoon: { value: MOON_DIR.clone() }, uBeacon: { value: new T.Vector3(0, 0.3, -1).normalize() },
      cHorizon: { value: new T.Color("#4a4036") }, cMid: { value: new T.Color("#2a2622") }, cTop: { value: new T.Color("#0b0b0d") },
      cCloudLit: { value: new T.Color("#6f6556") }, cCloudDark: { value: new T.Color("#141211") },
      cMoon: { value: new T.Color("#efe4c8") }, cGlow: { value: new T.Color("#4aa8ff") },
      uSun: { value: 0 }, uVolc: { value: 0 }, uCover: { value: 0 }, uLocal: { value: 0 }, uBoltDir: { value: boltDir }, uVolcDir: { value: new T.Vector3(0.1, 0.3, -1).normalize() },
    };
    const sky = new T.Mesh(new T.SphereGeometry(3000, 48, 24), new T.ShaderMaterial({
      uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uTime, uFlash, uSun, uVolc, uCover, uLocal; uniform vec3 uFog, uMoon, uBeacon, uVolcDir, uBoltDir, cHorizon, cMid, cTop, cCloudLit, cCloudDark, cMoon, cGlow;
        varying vec3 vDir;
        ${GLNOISE}
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          vec3 col = mix(cHorizon, cMid, smoothstep(0.0, 0.18, h));
          col = mix(col, cTop, smoothstep(0.15, 0.6, h));
          // the moon: a pale disc inside a wide halo, behind whatever cloud drifts across it
          float m = dot(d, uMoon);
          float disc = smoothstep(0.99805, 0.99825, m);
          float halo = pow(max(m, 0.0), 90.0) * 0.6 + pow(max(m, 0.0), 14.0) * 0.22 + pow(max(m, 0.0), 3.0) * 0.05;
          vec2 uv = d.xz / (max(h, 0.0) + 0.12);
          float drift = uTime * 0.008;
          float c1 = fbm(uv * 0.5 + vec2(drift, drift * 0.3));
          float c2 = fbm(uv * 1.6 + vec2(-drift * 1.7, 3.1) + c1);
          float dens = smoothstep(0.4 + uCover, 0.8 + uCover, c1 * 0.75 + c2 * 0.45);
          // crater shading on the disc
          vec2 mp = (d.xy - uMoon.xy) * 40.0;
          float mare = fbm(mp * 1.3 + 4.0);
          vec3 moonCol = cMoon * (1.15 + 0.5 * mare);
          col += cMoon * halo * (1.0 - dens * 0.5) * mix(1.0, 0.22, uSun);
          // by day the disc is a small, fierce sun with a wide warm bloom
          float sunDisc = smoothstep(0.99955, 0.9997, m);
          col += cMoon * (pow(max(m, 0.0), 600.0) * 2.5 + pow(max(m, 0.0), 60.0) * 0.35) * uSun;
          col = mix(col, mix(moonCol, vec3(1.0, 0.93, 0.78) * 5.0, uSun), mix(disc, sunDisc, uSun) * (1.0 - dens * mix(0.45, 0.25, uSun)));
          // clouds: dark undersides, silvered where the moon is behind them
          vec3 cloud = mix(cCloudDark, cCloudLit, clamp(halo * 2.2 + smoothstep(0.35, 0.0, h) * 0.35 * (1.0 - c2), 0.0, 1.0));
          col = mix(col, cloud, dens * 0.85);
          // the aether beacon lights the cloud base above the spire
          float vb = max(dot(d, uVolcDir), 0.0);
          // the volcano lights the cloud from beneath, and the whole horizon smoulders red
          col += vec3(1.0, 0.26, 0.04) * (pow(vb, 70.0) * 0.6 + pow(vb, 9.0) * 0.22 + pow(vb, 2.5) * 0.04) * uVolc * (0.25 + dens * 1.4);
          col += vec3(0.3, 0.07, 0.02) * exp(-max(h, 0.0) * 9.0) * uVolc * (0.5 + 0.5 * dens);
          float b = max(dot(d, uBeacon), 0.0);
          col += cGlow * (pow(b, 40.0) * 0.3 + pow(b, 7.0) * 0.015) * (0.4 + dens);
          col += vec3(0.75, 0.8, 1.0) * uFlash * (0.25 + dens * 1.3) * smoothstep(-0.03, 0.3, h) * mix(1.0, 0.15 + 2.2 * pow(max(dot(d, uBoltDir), 0.0), 10.0), uLocal);
          col = mix(uFog, col, smoothstep(-0.01, 0.11, h));
          gl_FragColor = vec4(col, 1.0);
          ${OUT}
        }`,
    }));
    sky.renderOrder = -10;
    scene.add(sky);

    // ================= the land =================
    const gn = noise2(256, 256, 31);
    let groundMat = null;
    {
      const geo = new T.PlaneGeometry(7000, 7000, 180, 180);
      geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z - 60);
        p.setY(i, (fbm(gn, x / 260 + 64, z / 260 + 64, 4) - 0.35) * 90 * smooth(420, 1500, d));
      }
      geo.computeVertexNormals();
      const col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const v = 0.65 + 0.7 * fbm(gn, p.getX(i) / 90 + 10, p.getZ(i) / 90 + 10, 3); col[i * 3] = v; col[i * 3 + 1] = v * 0.98; col[i * 3 + 2] = v * 0.93; }
      geo.setAttribute("color", new T.BufferAttribute(col, 3));
      // matte: a physically based floor catches a grazing sheen off the moon behind the spire and reads as snow
      const G = SURF.ground;
      const ground = new T.Mesh(geo, new T.MeshLambertMaterial({ map: rep(G.map, 350, 350), normalMap: rep(G.normal, 350, 350), aoMap: rep(G.orm, 350, 350), vertexColors: true, color: "#b4ae9e" }));
      ground.receiveShadow = true; ground.material.userData.lamps = true; groundMat = ground.material;
      scene.add(ground);
    }
    // a rocky cone, its radius broken up by noise (flat-shaded facets)
    function crag(r, h, seg, seed, color, fog = true) {
      const geo = new T.ConeGeometry(r, h, seg, 24, true);
      const n = noise2(64, 64, seed), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const k = 0.78 + 0.45 * fbm(n, x / (r * 0.18) + 32, z / (r * 0.18) + 32 + y / (h * 0.2), 4);
        p.setX(i, x * k); p.setZ(i, z * k); p.setY(i, y + (k - 1) * h * 0.08);
      }
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, surf("rock", 10, 3, { color, flatShading: true, fog, metalness: 0, envMapIntensity: 0.25 }));
      m.position.y = h / 2 - 4;
      return m;
    }
    // the dark mountain behind the spire: kept out of the fog so it stands as a black mass against the moonlit cloud
    const mountain = crag(420, 260, 120, 41, "#1c1815");
    mountain.material.defines = { FOG_HEIGHT_ONLY: "", FOG_MIST_H: "45.0" };       // no haze, only the mist at its foot
    // smooth shading and a softer relief: hard facets catch the moon in bright streaks
    mountain.geometry.computeVertexNormals(); mountain.material.flatShading = false;
    mountain.material.normalScale.set(0.45, 0.45); mountain.material.envMapIntensity = 0;
    mountain.position.set(82, 126, -520); mountain.scale.x = 1.3;
    scene.add(mountain);
    for (const [x, z, r, h] of [[-460, -420, 260, 90], [430, -330, 220, 70], [-900, -700, 400, 160], [900, -800, 420, 140]]) {
      const c = crag(r, h, 48, x * 7 + z, "#6a6258"); c.position.x = x; c.position.z = z; scene.add(c);
    }

    // ================= materials =================
    const metal = (rx, ry, tint = "#ffffff") => surf("plate", rx, ry, { color: tint, side: T.DoubleSide });
    const copper = (rx, ry) => surf("copper", rx, ry, { side: T.DoubleSide });
    const ironMat = surf("iron", 2, 2);
    const stoneMat = surf("flags", 6, 6, { envMapIntensity: 0.3 });
    const glowMat = (hex, mul = 1) => { const m = new T.MeshBasicMaterial({ color: hex }); m.color.multiplyScalar(mul); return m; };
    const shadowed = (m) => { m.castShadow = m.receiveShadow = true; return m; };

    // ================= glows: static points of light (windows, portholes, lamps) =================
    const glowList = [];
    const LAMPS = [];                                     // [x, y, z, intensity, seed]: lights that reach the legion, road and engines
    const glow = (x, y, z, size, color, alpha = 1, flick = 0.15) => { glowList.push([x, y, z, size, color, alpha, flick, R()]); };
    function glowPoints(list) {
      const n = list.length, g = new T.BufferGeometry();
      const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), col = new Float32Array(n * 3), seed = new Float32Array(n), flick = new Float32Array(n);
      list.forEach(([x, y, z, s, c, a, f, sd], i) => {
        pos.set([x, y, z], i * 3); size[i] = s; alpha[i] = a; flick[i] = f; seed[i] = sd;
        col.set([c.r, c.g, c.b], i * 3);
      });
      g.setAttribute("position", new T.BufferAttribute(pos, 3));
      g.setAttribute("aSize", new T.BufferAttribute(size, 1)); g.setAttribute("aAlpha", new T.BufferAttribute(alpha, 1));
      g.setAttribute("aColor", new T.BufferAttribute(col, 3)); g.setAttribute("aSeed", new T.BufferAttribute(seed, 1)); g.setAttribute("aFlick", new T.BufferAttribute(flick, 1));
      const p = new T.Points(g, new T.ShaderMaterial({
        uniforms: { uTex: { value: glowTex }, uPx: PX, uTime: TIME, uFogD: { value: FOG_D }, uGain: GAIN },
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `attribute float aSize, aAlpha, aSeed, aFlick; attribute vec3 aColor; uniform float uPx, uTime, uFogD; varying vec3 vC; varying float vA;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float z = max(-mv.z, 0.1);
            float f = 1.0 - aFlick * (0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 6.0) + aSeed * 50.0)) * (0.6 + 0.4 * sin(uTime * 11.0 + aSeed * 20.0));
            float px = aSize * uPx / z; gl_PointSize = clamp(px, 2.0, 500.0);
            vA = aAlpha * f * mix(0.3, 1.0, exp(-pow(uFogD * z, 2.0))) * clamp(px / 2.0, 0.25, 1.0); vC = aColor; }`,
        fragmentShader: `uniform sampler2D uTex; uniform float uGain; varying vec3 vC; varying float vA;
          void main(){ float t = texture2D(uTex, gl_PointCoord).a; gl_FragColor = vec4(vC * uGain, t * vA); ${OUT} }`,
      }));
      p.frustumCulled = false;
      return p;
    }
    const AMBER = new T.Color("#ffa040").multiplyScalar(2.2), AMBER_DIM = new T.Color("#ff8a30").multiplyScalar(1.4);
    const AETHER = new T.Color("#7cc8ff").multiplyScalar(2.6), RED = new T.Color("#ff4a2a").multiplyScalar(2);

    // ================= drifting particles: smoke, steam, embers =================
    class Particles {
      constructor(max, additive, dragK = 0.6) {
        this.max = max; this.n = 0; this.dragK = dragK;
        this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
        this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.rot = new Float32Array(max);
        this.age = new Float32Array(max); this.life = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
        this.a0 = new Float32Array(max); this.spin = new Float32Array(max); this.rise = new Float32Array(max);
        const g = new T.BufferGeometry();
        this.aPos = new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage);
        this.aSize = new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage);
        this.aAlpha = new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage);
        this.aCol = new T.BufferAttribute(this.col, 3).setUsage(T.DynamicDrawUsage);
        this.aRot = new T.BufferAttribute(this.rot, 1).setUsage(T.DynamicDrawUsage);
        g.setAttribute("position", this.aPos); g.setAttribute("aSize", this.aSize); g.setAttribute("aAlpha", this.aAlpha); g.setAttribute("aColor", this.aCol); g.setAttribute("aRot", this.aRot);
        this.points = new T.Points(g, new T.ShaderMaterial({
          uniforms: { uTex: { value: additive ? glowTex : puffTex }, uPx: PX, uFogD: { value: FOG_D }, uFog: { value: FOG }, uAdd: { value: additive ? 1 : 0 }, uGain: GAIN },
          transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
          vertexShader: `attribute float aSize, aAlpha, aRot; attribute vec3 aColor; uniform float uPx, uFogD; varying float vA, vF, vR; varying vec3 vC;
            void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float z = max(-mv.z, 0.1);
              float px = aSize * uPx / z; gl_PointSize = min(px, 700.0); vA = aAlpha * clamp(px / 2.0, 0.0, 1.0); vC = aColor; vR = aRot; vF = 1.0 - exp(-pow(uFogD * z, 2.0)); }`,
          fragmentShader: `uniform sampler2D uTex; uniform vec3 uFog; uniform float uAdd, uGain; varying float vA, vF, vR; varying vec3 vC;
            void main(){ vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); p = mat2(c, -s, s, c) * p + 0.5;
              float t = texture2D(uTex, p).a; vec3 col = mix(vC * mix(1.0, uGain, uAdd), uFog * (1.0 - uAdd), vF);
              gl_FragColor = vec4(col, t * vA); ${OUT} }`,
        }));
        this.points.frustumCulled = false;
        this.points.renderOrder = 5;
        g.setDrawRange(0, 0);
      }
      emit(x, y, z, vx, vy, vz, life, s0, s1, a, c, rise = 0) {
        if (this.n >= this.max) return;
        const i = this.n++;
        this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
        this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
        this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
        this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a;
        this.rot[i] = R() * 6.28; this.spin[i] = (R() - 0.5) * 0.4; this.rise[i] = rise;
        this.size[i] = s0; this.alpha[i] = 0;
      }
      kill(i) {
        const j = --this.n;
        if (i === j) return;
        for (const [a, k] of [[this.pos, 3], [this.vel, 3], [this.col, 3]]) for (let q = 0; q < k; q++) a[i * k + q] = a[j * k + q];
        for (const a of [this.size, this.alpha, this.rot, this.age, this.life, this.s0, this.s1, this.a0, this.spin, this.rise]) a[i] = a[j];
      }
      update(dt, wind) {
        for (let i = 0; i < this.n; i++) {
          const age = (this.age[i] += dt), k = age / this.life[i];
          if (k >= 1) { this.kill(i); i--; continue; }
          const v = this.vel, o = i * 3, drag = Math.exp(-dt * this.dragK);
          v[o] *= drag; v[o + 2] *= drag; v[o + 1] = v[o + 1] * drag + this.rise[i] * dt;
          this.pos[o] += (v[o] + wind * k) * dt; this.pos[o + 1] += v[o + 1] * dt; this.pos[o + 2] += v[o + 2] * dt;
          this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(k);
          this.alpha[i] = this.a0[i] * smooth(0, 0.12, k) * Math.pow(1 - k, 1.3);
          this.rot[i] += this.spin[i] * dt;
        }
        this.points.geometry.setDrawRange(0, this.n);
        for (const a of [this.aPos, this.aSize, this.aAlpha, this.aCol, this.aRot]) { a.needsUpdate = true; }
      }
    }
    const smoke = new Particles(small ? 900 : 1600, false);
    const sparks = new Particles(400, true);
    scene.add(smoke.points, sparks.points);
    const emitters = [];      // [x, y, z, rate, fn(x, y, z)], spawned at their rate every frame

    // ================= the citadel =================
    const citadel = new T.Group();
    scene.add(citadel);
    const RING = 50, TER = 12;                       // ring wall radius, height of the city terrace inside it
    const GTH = Math.atan2(CAM0.x, CAM0.z);          // the main gate faces the camera
    const gdir = new T.Vector3(Math.sin(GTH), 0, Math.cos(GTH));
    const atR = (r, th, y = 0) => new T.Vector3(r * Math.sin(th), y, r * Math.cos(th));
    const lathe = (pts, seg, a0 = 0, len = Math.PI * 2) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg, a0, len);

    // ring wall: a dressed-stone batter below, riveted plate above (walk and parapet); a gap left for the gate
    const GAP = 0.2, A0 = GTH + GAP / 2, AL = Math.PI * 2 - GAP;
    const ashlar = (rx, ry, tint = "#ffffff") => surf("ashlar", rx, ry, { color: tint, side: T.DoubleSide, envMapIntensity: 0.2 });
    citadel.add(shadowed(new T.Mesh(lathe([[52.5, 0], [50.6, 10.4]], 128, A0, AL), ashlar(28, 1))));
    citadel.add(shadowed(new T.Mesh(lathe([[50.6, 10.4], [50.6, 12.4], [51.3, 12.7], [51.3, 15.2], [49.7, 15.2], [49.7, 13.6], [48.4, 13.6], [48.4, TER]], 128, A0, AL), metal(36, 1.2))));
    // the city floor
    { const f = new T.Mesh(new T.CircleGeometry(48.6, 96), stoneMat); f.rotation.x = -Math.PI / 2; f.position.y = TER; f.receiveShadow = true; citadel.add(f); }
    const offGate = (a, w) => Math.abs(Math.atan2(Math.sin(a - GTH), Math.cos(a - GTH))) > w;
    // merlons along every parapet, gathered here and drawn as one instanced mesh at the end
    const merlons = [];
    const merlonRing = (r, y, step, from = 0, to = Math.PI * 2, gateGap = GAP * 0.8) => { for (let a = from; a < to; a += step / r) if (offGate(a, gateGap)) merlons.push([r, a, y]); };
    merlonRing(50.5, 15.9, 2.6);
    // stone buttresses against the batter
    {
      const list = [];
      for (let a = 0; a < Math.PI * 2; a += 0.17) if (offGate(a, 0.3)) list.push(a + rand(-0.02, 0.02));
      const m = new T.InstancedMesh(new T.BoxGeometry(2.4, 9, 3.4).translate(0, 4.5, 0), ashlar(0.6, 1), list.length);
      const o = new T.Object3D();
      list.forEach((a, i) => { o.position.copy(atR(52.6, a)); o.rotation.set(-0.12, a, 0); o.scale.set(1, rand(0.8, 1.15), 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      citadel.add(shadowed(m));
    }

    // ---- towers: five kinds, each with its own height and girth, a stone foot under riveted plate ----
    const flags = [];
    const plates = ["#ffffff", "#e8d8c4", "#d2c2b0", "#f0e2c8", "#c8b8a8"].map((c) => metal(2, 1.2, c));
    const slate = surf("tiles", 2, 2, { color: "#7a7a84", envMapIntensity: 0.5 });
    const stoneFoot = ashlar(2.5, 0.8);
    const tops = [];                                      // [x, y, z] chimney tops that smoke
    function tower(x, z, out, o) {
      const g = new T.Group(); g.position.set(x, 0, z); citadel.add(g);
      const { r, h, kind } = o, sh = Math.min(h * 0.42, 11), mat = pick(plates);
      const add = (geo, m, y, ry = 0) => { const mesh = shadowed(new T.Mesh(geo, m)); mesh.position.y = y; mesh.rotation.y = ry; g.add(mesh); return mesh; };
      const ring = (rr, y, tube = 0.32) => { const t = new T.Mesh(new T.TorusGeometry(rr, tube, 6, 40), ironMat); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); };
      let top = h;
      if (kind === "square") {
        add(new T.BoxGeometry(r * 1.9, sh, r * 1.9), stoneFoot, sh / 2, out);
        add(new T.BoxGeometry(r * 1.7, h - sh, r * 1.7), mat, sh + (h - sh) / 2, out);
        add(new T.BoxGeometry(r * 2.0, 0.9, r * 2.0), ironMat, h + 0.45, out);
        add(new T.ConeGeometry(r * 1.5, r * 2.6, 4), slate, h + 0.9 + r * 1.3, out + Math.PI / 4);
        top = h + 0.9 + r * 2.6;
      } else {
        add(new T.CylinderGeometry(r * 1.06, r * 1.2, sh, 20), stoneFoot, sh / 2);
        add(new T.CylinderGeometry(r, r * 1.03, h - sh, 20), mat, sh + (h - sh) / 2);
        ring(r * 1.04, sh + 0.2, 0.4); ring(r * 1.02, h - 2, 0.28);
        if (kind === "cone" || kind === "dome" || kind === "tiered") {
          add(new T.CylinderGeometry(r * 1.22, r * 1.05, 1.6, 20), mat, h + 0.8);                    // machicolated gallery
          for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; merlons.push([r * 1.18, a, h + 2.1, x, z]); }
        }
        if (kind === "cone") { add(new T.ConeGeometry(r * 1.35, r * rand(2.1, 2.9), 20), copper(2, 1), h + 1.6 + r * 1.25); top = h + 1.6 + r * 2.6; }
        if (kind === "dome") {
          add(new T.SphereGeometry(r * 1.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), copper(2, 0.6), h + 1.6);
          add(new T.CylinderGeometry(0.08, 0.2, 4, 6), ironMat, h + 1.6 + r * 1.1 + 2);
          glow(x, h + 1.6 + r * 1.1 + 4.2, z, 1.1, AETHER, 0.8, 0.25);
          top = h + 1.6 + r * 1.1;
        }
        if (kind === "tiered") {
          add(new T.CylinderGeometry(r * 0.62, r * 0.7, h * 0.3, 16), mat, h + 1.6 + h * 0.15);
          ring(r * 0.66, h + 1.6 + h * 0.28, 0.22);
          add(new T.ConeGeometry(r * 0.85, r * 2.8, 16), copper(1, 1), h + 1.6 + h * 0.3 + r * 1.4);
          add(new T.CylinderGeometry(0.06, 0.12, 5, 5), ironMat, h + 1.6 + h * 0.3 + r * 2.8 + 2.4);
          const wv = atR(r * 0.72, Math.atan2(x, z), h + 1.6 + h * 0.2); glow(x + wv.x * 0 + Math.sin(out) * r * 0.72, h + 1.6 + h * 0.2, z + Math.cos(out) * r * 0.72, 0.9, AMBER, 0.85, 0.3);
          top = h + 1.6 + h * 0.3 + r * 2.8;
        }
        if (kind === "flat") {
          add(new T.CylinderGeometry(r * 1.15, r * 1.02, 1.4, 20), mat, h + 0.7);
          for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; merlons.push([r * 1.1, a, h + 2.0, x, z]); }
          const ta = out + 1.9, tx = Math.sin(ta) * r * 0.5, tz = Math.cos(ta) * r * 0.5;
          const tur = add(new T.CylinderGeometry(r * 0.32, r * 0.36, 5, 12), mat, h + 3.6); tur.position.x = tx; tur.position.z = tz;
          const tc = add(new T.ConeGeometry(r * 0.45, 2.6, 12), copper(0.5, 0.5), h + 7.4); tc.position.x = tx; tc.position.z = tz;
          const ch = add(new T.CylinderGeometry(0.45, 0.55, 4.5, 8), ironMat, h + 3.4); ch.position.x = -tx * 0.9; ch.position.z = -tz * 0.9;
          tops.push([x - tx * 0.9, h + 5.7, z - tz * 0.9]);
          top = h + 7.4;
        }
      }
      // windows on the outward face: slits low, a lit one or two higher up
      for (let k = 0; k < 3; k++) {
        if (R() < 0.35) continue;
        const a = out + rand(-0.5, 0.5), y = rand(sh + 1.5, h - 2.5);
        glow(x + Math.sin(a) * (r + 0.2), y, z + Math.cos(a) * (r + 0.2), rand(0.7, 1.2), R() < 0.85 ? AMBER_DIM : AETHER, 0.8, 0.3);
      }
      if (R() < 0.5) flags.push({ x, y: top + rand(3, 6), z, h: rand(6, 10) });
    }
    {
      const kinds = ["cone", "flat", "dome", "tiered", "square", "cone", "flat", "cone", "tiered", "square", "dome", "cone"];
      for (let i = 0; i < 12; i++) {
        const a = GTH + 0.42 + i * ((Math.PI * 2 - 0.84) / 11) + rand(-0.06, 0.06), p = atR(51.2, a);
        const kind = kinds[i], tall = kind === "tiered" ? rand(24, 30) : rand(17, 26);
        tower(p.x, p.z, a, { kind, r: rand(3, 4.4) * (kind === "square" ? 0.95 : 1), h: tall });
      }
    }

    // ---- the outer wall: a lower circuit of dressed stone, broken in places, with squat bastions ----
    {
      const RO = 68, segs = [];
      let a = GTH + 0.24;
      while (a < GTH + Math.PI * 2 - 0.24) { const len = Math.min(rand(0.45, 0.95), GTH + Math.PI * 2 - 0.24 - a); segs.push([a, len]); a += len + (R() < 0.45 ? rand(0.08, 0.22) : 0); }
      for (const [a0, len] of segs) {
        const ruined = R() < 0.3, hh = ruined ? rand(3.5, 5) : rand(6.5, 8.5);
        const prof = ruined ? [[RO + 1.3, 0], [RO + 0.9, hh], [RO - 0.7, hh], [RO - 0.8, 0]]
          : [[RO + 1.3, 0], [RO + 0.8, hh], [RO + 1.0, hh], [RO + 1.0, hh + 1.3], [RO - 0.6, hh + 1.3], [RO - 0.6, hh], [RO - 0.8, 0]];
        citadel.add(shadowed(new T.Mesh(lathe(prof, Math.max(8, Math.round(len * 40)), a0, len), ashlar(Math.max(1, Math.round(len * 10)), 0.6, "#d8d0c4"))));
        if (!ruined) merlonRing(RO + 0.2, hh + 1.9, 2.4, a0, a0 + len, 0);
        for (const e of [a0, a0 + len]) {
          if (R() < 0.35 && e !== a0) continue;
          const p = atR(RO, e), br = rand(3.2, 4.2), bh = hh + rand(2, 5);
          const b = shadowed(new T.Mesh(new T.CylinderGeometry(br, br * 1.15, bh, 16), ashlar(2, 0.7, "#d8d0c4"))); b.position.set(p.x, bh / 2, p.z); citadel.add(b);
          if (R() < 0.5) { const c = shadowed(new T.Mesh(new T.ConeGeometry(br * 1.25, br * 1.6, 16), slate)); c.position.set(p.x, bh + br * 0.8, p.z); citadel.add(c); }
          else for (let k = 0; k < 9; k++) merlons.push([br * 0.95, (k / 9) * Math.PI * 2, bh + 0.7, p.x, p.z]);
          if (R() < 0.6) { const w = atR(RO + br, e, bh * 0.6); glow(w.x, w.y, w.z, 1.0, AMBER_DIM, 0.8, 0.35); }
        }
      }
    }
    // all merlons: [r, angle, y] round the citadel's centre, or round (cx, cz)
    {
      const m = new T.InstancedMesh(new T.BoxGeometry(1.2, 1.4, 0.9), ashlar(0.15, 0.15, "#c8c0b4"), merlons.length);
      const o = new T.Object3D();
      merlons.forEach(([r, a, y, cx = 0, cz = 0], i) => { o.position.set(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r); o.rotation.set(0, a, 0); o.scale.set(rand(0.85, 1.1), rand(0.85, 1.15), 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
      citadel.add(shadowed(m));
    }
    for (const [x, y, z] of tops) emitters.push([x, y, z, 1.6, (px, py, pz) => smoke.emit(px, py, pz, rand(-0.2, 0.2), rand(2, 3), rand(-0.2, 0.2), rand(9, 13), 1.2, 12, 0.5, new T.Color("#1e1a17"), 0.12)]);

    // ---- the main gate: a lit tunnel through the wall, pylons, lintel, the Concord's gear ----
    {
      const g = new T.Group(); g.rotation.y = GTH; citadel.add(g);
      const box = (w, h, d, x, y, z, mat) => { const m = shadowed(new T.Mesh(new T.BoxGeometry(w, h, d), mat)); m.position.set(x, y, z); g.add(m); return m; };
      const wallM = metal(3, 3);
      box(2.4, 13.6, 22, -5.7, 6.8, 44.5, wallM); box(2.4, 13.6, 22, 5.7, 6.8, 44.5, wallM);
      box(9.2, 1.8, 22, 0, 11.1, 44.5, ironMat);                       // tunnel roof
      box(6, 25, 10, -8.8, 12.5, 52, metal(2, 4)); box(6, 25, 10, 8.8, 12.5, 52, metal(2, 4));
      for (const x of [-8.8, 8.8]) { const c = shadowed(new T.Mesh(new T.ConeGeometry(4.6, 7, 4), copper(1, 1))); c.position.set(x, 28.5, 52); c.rotation.y = Math.PI / 4; g.add(c); }
      box(24, 7.5, 9, 0, 14, 52.5, metal(4, 1.5));                       // lintel bridge
      // furnace light at the back of the tunnel: the legion steps out of it
      const back = new T.Mesh(new T.PlaneGeometry(9.4, 10.4), new T.MeshBasicMaterial({ map: furnaceTex, fog: false }));
      back.position.set(0, 5.2, 34); g.add(back);
      const furnace = new T.PointLight("#ff7a32", 520, 46, 2); furnace.position.set(0, 4, 38.5); g.add(furnace);
      // portcullis teeth hanging under the lintel
      const bars = new T.InstancedMesh(new T.BoxGeometry(0.32, 3.2, 0.32), ironMat, 9);
      const o = new T.Object3D();
      for (let i = 0; i < 9; i++) { o.position.set(-4 + i, 8.9, 56.2); o.updateMatrix(); bars.setMatrixAt(i, o.matrix); }
      g.add(bars);
      // the brass gear on the lintel, an aether eye at its hub
      const gear = shadowed(new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 0.7, 24), metal(1, 1, "#c8a870"))); gear.rotation.x = Math.PI / 2; gear.position.set(0, 14, 57.2); g.add(gear);
      const teeth = new T.InstancedMesh(new T.BoxGeometry(0.9, 1.2, 0.7), metal(0.2, 0.2, "#c8a870"), 12);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; o.position.set(Math.cos(a) * 3.8, 14 + Math.sin(a) * 3.8, 57.2); o.rotation.set(0, 0, a + Math.PI / 2); o.updateMatrix(); teeth.setMatrixAt(i, o.matrix); }
      g.add(teeth);
      const eye = new T.Mesh(new T.CircleGeometry(1.2, 24), glowMat("#9ad8ff", 2.5)); eye.position.set(0, 14, 57.6); g.add(eye);
      // banners down the pylons
      for (const x of [-8.8, 8.8]) {
        const b = new T.Mesh(new T.PlaneGeometry(4, 12), new T.MeshStandardMaterial({ map: bannerTex, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.9 }));
        b.position.set(x, 13, 57.1); g.add(b);
      }
      g.updateMatrixWorld(true);
      const w = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(g.matrixWorld);
      // braziers on the pylons
      for (const x of [-8.8, 8.8]) {
        const p = w(x, 26.5, 57.6);
        glow(p.x, p.y, p.z, 7, new T.Color("#ff8a3a").multiplyScalar(2.4), 1, 0.5);
        LAMPS.push([p.x, p.y, p.z, 9, R()]);
        emitters.push([p.x, p.y, p.z, 7, (px, py, pz) => sparks.emit(px + rand(-0.6, 0.6), py, pz + rand(-0.6, 0.6), rand(-0.6, 0.6), rand(2, 4.5), rand(-0.6, 0.6), rand(1.2, 2.6), 0.35, 0.15, 1, new T.Color("#ff9a40").multiplyScalar(2.5))]);
        emitters.push([p.x, p.y + 1, p.z, 2.2, (px, py, pz) => smoke.emit(px, py, pz, rand(-0.3, 0.3), rand(1.5, 2.5), rand(-0.3, 0.3), rand(7, 10), 2, 11, 0.45, new T.Color("#2a2420"), 0.2)]);
      }
      // steam breathing out of the gate mouth over the marching column
      const m = w(0, 1.5, 55);
      emitters.push([m.x, m.y, m.z, 6, (px, py, pz) => smoke.emit(px + rand(-3.5, 3.5), py + rand(0, 4), pz, gdir.x * rand(2, 5) + rand(-1, 1), rand(0.3, 1.2), gdir.z * rand(2, 5), rand(6, 9), 3, 16, 0.32, new T.Color("#8d867d"), 0.1)]);
    }

    // ---- the spire: shell, drum, dome, three tiers, the statue that lifts the aether ----
    const SHELL = [[30, TER], [29, 16], [25.5, 27], [21.5, 37], [18, 45], [17, 47]];
    const shellR = (y) => {
      for (let i = 1; i < SHELL.length; i++) if (y <= SHELL[i][1]) { const [r0, y0] = SHELL[i - 1], [r1, y1] = SHELL[i]; return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0); }
      return SHELL[SHELL.length - 1][0];
    };
    const towerProfile = SHELL.concat([[16, 47], [16, 48.2], [17, 48.7], [17, 62], [16, 62.5], [16, 63.5], [15, 64], [11.5, 67], [7.5, 69], [6.2, 69.5]]);
    citadel.add(shadowed(new T.Mesh(lathe(towerProfile, 96), metal(14, 3))));
    const cyl = (rt, rb, h, y, mat, seg = 24, x = 0, z = 0) => { const m = shadowed(new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), mat)); m.position.set(x, y, z); citadel.add(m); return m; };
    const band = (r, y, tube = 0.35) => { const m = new T.Mesh(new T.TorusGeometry(r, tube, 6, 96), ironMat); m.rotation.x = Math.PI / 2; m.position.y = y; citadel.add(m); };
    band(17.1, 49.2); band(17.1, 55.5); band(17.1, 61.8); band(21.6, 37, 0.45); band(25.6, 27, 0.5);
    cyl(5.6, 6.2, 8, 73.5, metal(4, 1.5)); band(6.0, 77.4, 0.3);
    cyl(4, 4.6, 7, 81, metal(3, 1.5)); band(4.3, 84.4, 0.25);
    cyl(2.6, 3.1, 6, 87.5, metal(2, 1.2));
    cyl(3.2, 3.0, 0.8, 90.9, ironMat);
    // small turrets round the first tier, each with a needle and a blue lamp
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, p = atR(6.9, a);
      cyl(0.9, 1.0, 7, 73, metal(0.5, 1), 10, p.x, p.z);
      const c = shadowed(new T.Mesh(new T.ConeGeometry(1.3, 4.5, 10), copper(0.5, 0.5))); c.position.set(p.x, 78.7, p.z); citadel.add(c);
      glow(p.x * 1.08, 76, p.z * 1.08, 0.9, AETHER, 0.7, 0.2);
    }
    // statue holding up the aether
    cyl(0.8, 1.2, 4.5, 93.5, metal(0.4, 0.6, "#c0a878"), 12);
    { const h = shadowed(new T.Mesh(new T.SphereGeometry(0.7, 12, 8), metal(0.2, 0.2, "#c0a878"))); h.position.set(0, 96.4, 0); citadel.add(h); }
    { const arm = shadowed(new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 4.4, 8), metal(0.2, 0.4, "#c0a878"))); arm.position.set(0.6, 97.6, 0); arm.rotation.z = -0.12; citadel.add(arm); }
    // vertical ribs and climbing pipes on the drum and shell
    {
      const ribs = new T.InstancedMesh(new T.BoxGeometry(0.7, 13.4, 0.9), ironMat, 28);
      const pipes = new T.InstancedMesh(new T.CylinderGeometry(0.42, 0.42, 1, 8), ironMat, 40);
      const o = new T.Object3D();
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; o.position.copy(atR(17.3, a, 55.4)); o.rotation.set(0, a, 0); o.scale.set(1, 1, 1); o.updateMatrix(); ribs.setMatrixAt(i, o.matrix); }
      // pipes rise from the terrace up the shell's slope and on up the drum
      for (let i = 0; i < 20; i++) {
        const a = GTH + (i / 20) * Math.PI * 2 + 0.11, y0 = TER + 1, y1 = 47, r0 = shellR(y0) + 0.9, r1 = shellR(y1) + 0.9;
        const p0 = atR(r0, a, y0), p1 = atR(r1, a, y1), mid = p0.clone().add(p1).multiplyScalar(0.5), len = p0.distanceTo(p1);
        o.position.copy(mid); o.scale.set(1, len, 1);
        o.lookAt(p1); o.rotateX(Math.PI / 2); o.updateMatrix(); pipes.setMatrixAt(i, o.matrix);
        const q0 = atR(17.6, a + 0.06, 48), q1 = atR(17.6, a + 0.06, 66.5);
        o.position.copy(q0.clone().add(q1).multiplyScalar(0.5)); o.scale.set(0.8, q0.distanceTo(q1), 0.8); o.rotation.set(0, 0, 0); o.updateMatrix(); pipes.setMatrixAt(20 + i, o.matrix);
      }
      citadel.add(shadowed(ribs), shadowed(pipes));
    }
    // round portholes: amber furnace-eyes on the drum and shell, one blue
    const ported = [];
    const porthole = (a, y, rad, r, color, mul) => {
      const p = atR(r + 0.15, a, y);
      const disc = new T.Mesh(new T.CircleGeometry(rad, 28), glowMat(color, mul)); disc.position.copy(p); disc.rotation.y = a; citadel.add(disc);
      const ring = new T.Mesh(new T.TorusGeometry(rad + 0.3, 0.35, 6, 28), metal(0.3, 0.3, "#d0b080")); ring.position.copy(p); ring.rotation.y = a; citadel.add(ring);
      const g = atR(r + 1.2, a, y); glow(g.x, g.y, g.z, rad * 4.5, color === "#8fd8ff" ? AETHER : AMBER, 0.75, 0.12);
      ported.push(p);
    };
    porthole(GTH - 0.42, 57, 2.4, 17, "#8fd8ff", 2.4);
    porthole(GTH + 0.5, 59, 1.8, 17, "#ffb050", 2.2);
    porthole(GTH + 0.05, 52, 1.5, 17, "#ffa040", 2.0);
    porthole(GTH - 0.15, 31, 2.2, shellR(31), "#ffa040", 2.0);
    porthole(GTH + 0.75, 22, 1.8, shellR(22), "#ff9a3a", 1.8);
    porthole(GTH - 1.1, 40, 1.6, shellR(40), "#ffa040", 1.8);
    porthole(GTH + 0.3, 75, 1.0, 5.85, "#ffb050", 2.2);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, p = atR(17.4, a, 60); glow(p.x, p.y, p.z, 0.8, AMBER_DIM, 0.7, 0.25); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, p = atR(16.3, a, 64.6); glow(p.x, p.y, p.z, 0.7, AETHER, 0.6, 0.2); }
    flags.push({ x: 0, y: 104, z: -0.6, h: 14, s: 1.2, pole: true });

    // ---- the spiral: a walled ramp winding up round the shell, houses crowded along it ----
    const H0 = GTH - 1.2, SPAN = Math.PI * 2.25, HY0 = TER + 2, HY1 = 45, HW = 7.5;
    const helixY = (t) => HY0 + t * (HY1 - HY0);
    function strip(N, f, uRep, vRep) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= N; i++) for (let k = 0; k < 2; k++) { const p = f(i / N, k); pos.push(p.x, p.y, p.z); uv.push((i / N) * uRep, k * vRep); }
      for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    {
      const hp = (t, dr, dy) => { const y = helixY(t), r = shellR(y) + dr; return atR(r, H0 + t * SPAN, y + dy); };
      const lo = (t) => Math.max(TER, helixY(t) - 8) - helixY(t);
      const N = 260, mat = metal(60, 1), matIn = metal(60, 0.4, "#a09080");
      const parts = [
        strip(N, (t, k) => hp(t, HW, k ? 3.4 : lo(t)), 60, 1),            // outer facade, sweeping round like a shell
        strip(N, (t, k) => hp(t, k ? HW : HW - 1.2, 3.4), 60, 0.1),        // parapet top
        strip(N, (t, k) => hp(t, HW - 1.2, k ? 3.4 : 0), 60, 0.3),         // parapet inner face
        strip(N, (t, k) => hp(t, k ? HW - 1.2 : -0.2, 0), 60, 0.4),        // the ramp's street
        strip(N, (t, k) => hp(t, k ? HW : -0.2, lo(t)), 60, 0.4),          // underside
      ];
      parts.forEach((g, i) => citadel.add(shadowed(new T.Mesh(g, i === 3 ? stoneMat : i === 2 ? matIn : mat))));
      // lamps along the parapet and slit windows in the facade
      for (let t = 0.01; t < 1; t += 0.018) {
        const p = hp(t, HW + 0.3, -2.2); glow(p.x, p.y, p.z, 0.9, R() < 0.8 ? AMBER : AETHER, 0.8, 0.25);
        if (R() < 0.3) { const q = hp(t, HW - 0.6, 4.2); glow(q.x, q.y, q.z, 1.3, AMBER_DIM, 0.6, 0.4); }
      }
    }

    // ---- houses: on the terrace and along the ramp ----
    {
      const list = [];
      const tAt = (a) => { let d = (a - H0) % (Math.PI * 2); if (d < 0) d += Math.PI * 2; return d / SPAN; };
      for (let i = 0; i < 700 && list.length < 330; i++) {        // the terrace ring
        const a = R() * Math.PI * 2, r = rand(31, 47);
        const ga = Math.atan2(Math.sin(a - GTH), Math.cos(a - GTH));
        if (r < 38 && helixY(tAt(a)) - 8 < TER + 5) continue;          // under the ramp's first turn
        if (Math.abs(ga) < 0.12 && r > 44) continue;
        list.push([r, a, TER, rand(2, 4.2), rand(2, 4), rand(2, 6.5)]);
      }
      for (let t = 0.02; t < 0.98; t += rand(0.004, 0.009)) {            // the ramp
        const y = helixY(t), a = H0 + t * SPAN;
        list.push([shellR(y) + rand(0.6, HW - 3), a, y, rand(1.6, 3), rand(1.6, 2.8), rand(2, 5)]);
      }
      const hm = surf("facade", 1, 1, { emissiveIntensity: 2.4, envMapIntensity: 0.4 });
      const houses = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), hm, list.length);
      const roofs = new T.InstancedMesh(new T.ConeGeometry(0.75, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), surf("tiles", 1, 1, { envMapIntensity: 0.5 }), list.length);
      const o = new T.Object3D(), c = new T.Color();
      const walls = ["#ffffff", "#efe4d2", "#e0d4c2", "#d2c8ba", "#f6e6cc"], roofsC = ["#86b4a0", "#b06a4c", "#74747e", "#b88a56", "#7a948a"];
      list.forEach(([r, a, y, w, d, h], i) => {
        const p = atR(r, a, y);
        o.position.copy(p); o.rotation.set(0, a + rand(-0.15, 0.15), 0); o.scale.set(w, h, d); o.updateMatrix(); houses.setMatrixAt(i, o.matrix);
        houses.setColorAt(i, c.set(pick(walls)));
        const rh = rand(1.2, 2.6);
        o.position.y = y + h; o.scale.set(w * 1.42, rh, d * 1.42); o.updateMatrix(); roofs.setMatrixAt(i, o.matrix);
        roofs.setColorAt(i, c.set(pick(roofsC)));
        if (R() < 0.55) { const q = atR(r + d / 2 + 0.1, a + rand(-0.4, 0.4) * w / r, y + rand(0.8, h - 0.4)); glow(q.x, q.y, q.z, 0.75, R() < 0.92 ? AMBER : RED, 0.8, 0.35); }
      });
      citadel.add(shadowed(houses), shadowed(roofs));
    }
    // smokestacks of the foundries on the terrace
    for (const [r, a, h] of [[41, GTH + 2.2, 22], [38, GTH + 2.6, 18], [43, GTH - 2.3, 24], [36, GTH + 3.4, 16], [42, GTH - 1.7, 15]]) {
      const p = atR(r, a);
      cyl(1.3, 1.7, h, TER + h / 2, ironMat, 12, p.x, p.z);
      const top = TER + h;
      emitters.push([p.x, top, p.z, 3.2, (px, py, pz) => smoke.emit(px + rand(-0.5, 0.5), py, pz + rand(-0.5, 0.5), rand(-0.3, 0.3), rand(3, 5), rand(-0.3, 0.3), rand(12, 18), 3, 30, 0.6, new T.Color("#1e1a17"), 0.15)]);
      glow(p.x, top - 0.5, p.z, 2.2, new T.Color("#ff6a2a").multiplyScalar(1.6), 0.6, 0.6);
    }
    // vents on the drum hiss steam now and then
    for (const a of [GTH + 1.2, GTH - 0.9]) { const p = atR(17.5, a, 63.6); emitters.push([p.x, p.y, p.z, 1.4, (px, py, pz) => smoke.emit(px, py, pz, Math.sin(a) * 2, rand(2, 3), Math.cos(a) * 2, rand(5, 7), 1.5, 9, 0.35, new T.Color("#9c958c"), 0.2)]); }

    // ---- the beacon: an aether orb in the statue's hand ----
    const orb = new T.Mesh(new T.SphereGeometry(2.1, 24, 16), glowMat("#d8f2ff", 3)); orb.position.copy(ORB); citadel.add(orb);
    const spr = (tx, size, color, opacity) => {
      const m = new T.SpriteMaterial({ map: tx, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, fog: false });
      const s = new T.Sprite(m); s.scale.setScalar(size); s.position.copy(ORB); s.renderOrder = 8; citadel.add(s); return s;
    };
    const B_COL = new T.Color("#6fb8ff").multiplyScalar(2);
    const orbCore = spr(glowTex, 13, B_COL, 1), orbHalo = spr(glowTex, 56, B_COL, 0.32), orbRays = spr(raysTex, 72, B_COL, 0.2);
    const beaconLight = new T.PointLight("#7fc8ff", 3800, 0, 2); beaconLight.position.copy(ORB); citadel.add(beaconLight);
    const beam = new T.Mesh(new T.CylinderGeometry(13.2, 2.1, 70, 24, 1, true).translate(0, 35, 0), new T.ShaderMaterial({
      uniforms: { uTime: TIME, uA: { value: 0.22 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
      vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 n = normalize(normalMatrix * normal); vF = abs(n.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime, uA; varying vec2 vUv; varying float vF; ${GLNOISE}
        void main(){ float n = fbm(vec2(vUv.x * 6.0, vUv.y * 1.4 - uTime * 0.6)); float a = pow(clamp(1.0 - vUv.y * 0.14, 0.0, 1.0), 2.2) * (0.4 + 0.9 * n) * vF * uA;
          gl_FragColor = vec4(vec3(0.45, 0.75, 1.3), a); ${OUT} }`,
    }));
    beam.position.copy(ORB); beam.renderOrder = 7; citadel.add(beam);
    emitters.push([ORB.x, ORB.y, ORB.z, 5, (px, py, pz) => { const a = R() * 6.28, r = rand(2.5, 6); sparks.emit(px + Math.cos(a) * r, py + rand(-2, 2), pz + Math.sin(a) * r, -Math.sin(a) * 2, rand(0.5, 2), Math.cos(a) * 2, rand(2, 4), 0.5, 0.1, 0.9, AETHER); }]);

    // ---- flags: tattered pennants on poles, waving ----
    const flagGeo = new T.PlaneGeometry(1, 1, 12, 3).translate(0.5, -0.5, 0);
    const flagBase = flagGeo.attributes.position.array.slice();
    const flagMat = new T.MeshStandardMaterial({ map: bannerTex, side: T.DoubleSide, roughness: 0.9, alphaTest: 0.5 });
    for (const f of flags) {
      const p = shadowed(new T.Mesh(new T.CylinderGeometry(0.12, 0.16, f.h, 6), ironMat)); p.position.set(f.x, f.y - f.h / 2 + 0.5, f.z); citadel.add(p);
      const m = new T.Mesh(flagGeo, flagMat); m.position.set(f.x, f.y, f.z); m.scale.set(f.h * 0.55, f.h * 0.22, 1); m.rotation.y = -0.4; m.castShadow = true; m.userData.dyn = true; citadel.add(m);
    }

    // static set dressing outside the citadel, merged into a few meshes once built
    const props = new T.Group(); scene.add(props);
    // ================= spires in the fog: other towers of the city, half-seen =================
    // Dressed-stone towers on a broad stone base: a string course, window slits, a corbelled gallery with
    // battlements under the roof, a slate or copper cone with dormers, a finial. One has had half its roof smashed.
    {
      const sm = metal(1, 2, "#3e3732");
      const wall = ashlar(3, 6, "#a49a90"), base = ashlar(5, 2, "#8a8178"), slate = surf("tiles", 3, 3, { color: "#4e4e58", envMapIntensity: 0.4, side: T.DoubleSide }), cu = copper(3, 2);
      const timber = surf("timber", 0.3, 0.3), dark = new T.MeshStandardMaterial({ color: "#0c0a09", roughness: 1 });
      const camA = (x, z) => Math.atan2(CAM0.x - x, CAM0.z - z);
      [[-210, -150, 95, 5], [-260, -60, 70, 4], [-330, -240, 130, 6], [-150, -260, 110, 5], [190, -170, 80, 4.5], [250, -90, 60, 4], [300, -260, 125, 6, true], [140, -300, 100, 5], [-420, -120, 85, 5], [420, -160, 90, 5]].forEach(([x, z, h, r, broken], n) => {
        const g = new T.Group(); g.position.set(x, 0, z); props.add(g);
        const add = (geo, y, mat, px = 0, pz = 0, ry = 0, rx = 0, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(px, y, pz); m.rotation.set(rx, ry, rz); g.add(m); return m; };
        const face = camA(x, z), top = h * 0.85, roof = n % 3 === 1 ? cu : slate;
        // base, string course, battlements on the base
        add(new T.CylinderGeometry(r * 2.2, r * 2.6, h * 0.25, 16), h * 0.125, base);
        add(new T.CylinderGeometry(r * 2.32, r * 2.32, 1.2, 16), h * 0.25, ironMat);
        for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; add(new T.BoxGeometry(1.6, 1.8, 1.0), h * 0.25 + 1.5, base, Math.sin(a) * r * 2.15, Math.cos(a) * r * 2.15, a); }
        // the shaft, banded, with slits on the side we see
        add(new T.CylinderGeometry(r, r * 1.3, h * 0.6, 14), h * 0.55, wall);
        add(new T.CylinderGeometry(r * 1.2, r * 1.2, 0.8, 14), h * 0.45, ironMat);
        for (let k = 0; k < 5; k++) { const a = face + (k - 2) * 0.5, y = h * (0.35 + 0.1 * k), rr = r * (1.25 - 0.3 * (y - h * 0.25) / (h * 0.6)) + 0.05; add(new T.BoxGeometry(0.55, 2.2, 0.3), y, dark, Math.sin(a) * rr, Math.cos(a) * rr, a); }
        // the corbelled gallery under the roof: corbels, a parapet, merlons
        for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; add(new T.BoxGeometry(0.7, 1.6, 1.4), top - 0.6, base, Math.sin(a) * r * 1.1, Math.cos(a) * r * 1.1, a, 0.35); }
        add(new T.CylinderGeometry(r * 1.42, r * 1.12, 1.4, 16), top + 0.5, base);
        add(new T.CylinderGeometry(r * 1.42, r * 1.42, 1.6, 16, 1, true), top + 2.0, wall).material = wall;
        for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; add(new T.BoxGeometry(1.1, 1.3, 0.6), top + 3.4, base, Math.sin(a) * r * 1.38, Math.cos(a) * r * 1.38, a); }
        // the roof: a cone (whole, or half if smashed), two dormers, a finial
        const ch = h * 0.33, cy = top + 1.2 + ch / 2;
        if (!broken) add(new T.ConeGeometry(r * 1.3, ch, 16), cy, roof);
        else {
          // smashed by a stone: the tip is gone, the back half stands as a jagged stump, a low ring of slates is left
          // on the front, and broken rafters stick up out of the dark hole
          const sh = ch * 0.62, hollow = new T.MeshStandardMaterial({ color: "#090807", roughness: 1, side: T.BackSide });
          add(new T.CylinderGeometry(r * 1.3 * (1 - 0.62) + 0.3, r * 1.3, sh, 16, 3, true, face + Math.PI / 2, Math.PI), cy - ch / 2 + sh / 2, roof);
          add(new T.CylinderGeometry(r * 1.3 * (1 - 0.62) + 0.2, r * 1.27, sh, 16, 1, true), cy - ch / 2 + sh / 2, hollow);
          add(new T.CylinderGeometry(r * 1.02, r * 1.3, ch * 0.2, 16, 1, true, face - Math.PI / 2, Math.PI), cy - ch / 2 + ch * 0.1, roof);
          for (let k = 0; k < 6; k++) {
            const a = face - Math.PI / 2 + (k + 0.5) * (Math.PI / 6), full = Math.hypot(ch, r * 1.3), len = full * [0.85, 0.4, 0.7, 0.3, 0.95, 0.55][k], tilt = Math.atan2(r * 1.3, ch);
            const m = add(new T.BoxGeometry(0.7, len, 0.7).translate(0, len / 2, 0), cy - ch / 2, timber, Math.sin(a) * r * 1.22, Math.cos(a) * r * 1.22);
            m.rotation.set(0, a, 0); m.rotateX(-tilt + [0, 0.25, -0.1, 0.4, 0.05, -0.3][k]);
          }
          emitters.push([x, cy, z, 1.2, (px, py, pz) => smoke.emit(px + rand(-2, 2), py, pz + rand(-2, 2), rand(-0.4, 0.4), rand(2, 3.5), rand(-0.4, 0.4), rand(10, 15), 3, 22, 0.4, new T.Color("#2a2420"), 0.15)]);
        }
        for (const da of broken ? [Math.PI] : [0.5, -0.9]) {
          const a = face + da, rr = r * 0.75, y = cy - ch * 0.2;
          add(new T.BoxGeometry(1.2, 1.4, 1.6), y, wall, Math.sin(a) * rr, Math.cos(a) * rr, a);
          add(new T.ConeGeometry(1.0, 1.2, 4), y + 1.3, roof, Math.sin(a) * rr, Math.cos(a) * rr, a + Math.PI / 4);
          glow(x + Math.sin(a) * (rr + 0.9), y, z + Math.cos(a) * (rr + 0.9), 1.1, AMBER_DIM, 0.6, 0.3);
        }
        if (!broken) { add(new T.CylinderGeometry(0.15, 0.15, h * 0.14, 4), cy + ch / 2 + h * 0.07, ironMat); add(new T.SphereGeometry(0.45, 8, 6), cy + ch / 2 + 0.2, sm); }
        glow(x + Math.sin(face) * r * 1.3, h * 0.7, z + Math.cos(face) * r * 1.3, 2.4, AMBER_DIM, 0.5, 0.3);
        if (R() < 0.6) glow(x + Math.sin(face) * r * 2.6, h * 0.2, z + Math.cos(face) * r * 2.6, 2.2, RED, 0.45, 0.2);
      });
      // a lonely tower on the hill to the right, as on the old engravings
      const hill = crag(150, 75, 40, 77, "#221e19"); hill.position.set(330, 33, -480); props.add(hill);
      const tw = new T.Mesh(new T.CylinderGeometry(3.5, 4.5, 34, 10), sm); tw.position.set(330, 85, -480); props.add(tw);
      const tc = new T.Mesh(new T.ConeGeometry(5, 10, 10), sm); tc.position.set(330, 107, -480); props.add(tc);
      glow(330, 95, -475, 3, AMBER, 0.6, 0.3);
    }

    // ================= the road out of the gate =================
    const ctrl = [gdir.clone().multiplyScalar(34), gdir.clone().multiplyScalar(50), gdir.clone().multiplyScalar(64),
      new T.Vector3(-16, 0, 100), new T.Vector3(-27, 0, 155), new T.Vector3(-35, 0, 210), new T.Vector3(-41, 0, 262), new T.Vector3(-45, 0, 308), new T.Vector3(-48, 0, 352)];
    const curve = new T.CatmullRomCurve3(ctrl, false, "centripetal");
    const L = curve.getLength(), NS = 1400;
    const PXs = new Float32Array(NS + 1), PZs = new Float32Array(NS + 1), TXs = new Float32Array(NS + 1), TZs = new Float32Array(NS + 1);
    for (let i = 0; i <= NS; i++) { const u = i / NS, p = curve.getPointAt(u), t = curve.getTangentAt(u); PXs[i] = p.x; PZs[i] = p.z; const l = Math.hypot(t.x, t.z); TXs[i] = t.x / l; TZs[i] = t.z / l; }
    const path = { x: 0, z: 0, tx: 0, tz: 1 };
    const at = (s) => {
      const f = Math.min(NS - 1e-4, Math.max(0, (s / L) * NS)), i = Math.floor(f), k = f - i;
      path.x = PXs[i] + (PXs[i + 1] - PXs[i]) * k; path.z = PZs[i] + (PZs[i + 1] - PZs[i]) * k;
      path.tx = TXs[i] + (TXs[i + 1] - TXs[i]) * k; path.tz = TZs[i] + (TZs[i + 1] - TZs[i]) * k;
      return path;
    };
    {
      // the track: a fine grid so the earth can vary over metres, not just within one texture tile. Lighter and darker
      // patches, two worn cart ruts, the odd tuft of grass in the middle, a greener muddy tinge toward the edges, and
      // a wide ragged edge where clumps of grass break into it.
      const HALF = 17, ROWS = 29, NL = 640, gn2 = noise2(64, 16, 312), gn3 = noise2(64, 16, 313), gn4 = noise2(128, 4, 315);
      const pos = [], uv = [], col = [], idx = [];
      for (let i = 0; i <= NL; i++) {
        const s2 = (i / NL) * L, p = at(s2);
        // the edge itself wanders: each side has its own width, swelling and biting in over a few metres, so the
        // border stays ragged at any distance (texture detail alone blurs away toward the gate)
        const wL = 11.5 + 5 * (fbm(gn4, s2 / 10, 0.5, 4) - 0.5) * 2, wR = 11.5 + 5 * (fbm(gn4, s2 / 10 + 37, 2.5, 4) - 0.5) * 2;
        for (let j = 0; j < ROWS; j++) {
          const lat = -HALF + (2 * HALF * j) / (ROWS - 1), e = Math.abs(lat) / HALF;
          pos.push(p.x + p.tz * lat, 0.07, p.z - p.tx * lat);
          uv.push((s2 / L) * (L / 26), j / (ROWS - 1));
          const blot = 0.72 + 0.6 * fbm(gn2, s2 / 14, lat / 7 + 8, 4);
          const rut = 1 - 0.22 * (Math.exp(-(((Math.abs(lat) - 3.2) / 0.9) ** 2)));
          const tuft = smooth(0.66, 0.78, fbm(gn3, s2 / 6, lat / 3 + 4, 3)) * (1 - smooth(0.5, 0.8, e));
          const verge = smooth(0.45, 0.9, e), green = Math.max(verge * 0.7, tuft);
          // vertex colours multiply the earth texture: tan earth, greener and darker at the verges and on the tufts
          const w = lat < 0 ? wL : wR, alpha = smooth(w + 1.5, w - 3.5, Math.abs(lat));
          col.push(1.7 * blot * rut * (1 - 0.45 * green), 1.45 * blot * rut * (1 - 0.1 * green), 1.15 * blot * rut * (1 - 0.5 * green), alpha);
        }
      }
      for (let i = 0; i < NL; i++) for (let j = 0; j < ROWS - 1; j++) { const a = i * ROWS + j, b = a + ROWS; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const rg = new T.BufferGeometry();
      rg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); rg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); rg.setAttribute("color", new T.Float32BufferAttribute(col, 4));
      rg.setIndex(idx); rg.computeVertexNormals();
      const edge = (() => {
        const n1 = noise2(32, 4, 311), n2 = noise2(128, 16, 314);
        return tex(1024, 128, (x, y, o) => {
          const v = y / 127, n = (fbm(n1, x / 32, y / 32, 5) - 0.5) * 0.36;
          let a = smooth(0.0, 0.14 + n * 0.5, v) * smooth(1.0, 0.86 - n * 0.5, v);
          a *= smooth(0.2, 0.55, a + (fbm(n2, x / 8, y / 8, 3) - 0.5) * 0.7);               // clumps of grass break the edge up
          o[0] = o[1] = o[2] = 255 * a;
        }, null, { data: true });
      })();
      const road = new T.Mesh(rg, surf("dirt", 1, 1, { vertexColors: true, alphaMap: edge, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, metalness: 0, envMapIntensity: 0.3, side: T.DoubleSide }));
      road.material.alphaMap.repeat.set(L / 90, 1);
      road.receiveShadow = true; road.renderOrder = 1; road.material.userData.lamps = true;
      scene.add(road);
    }
    // gas lamps along it, in three levels of detail: ornate cast iron near the camera, plainer further off, a post
    // and a box in the distance where the difference is a pixel or two
    {
      const posts = [];
      for (let s = 66; s < L - 30; s += 24) for (const side of [-1, 1]) { const p = at(s); const x = p.x + p.tz * side * 8.5, z = p.z - p.tx * side * 8.5; posts.push([x, z, Math.hypot(x - CAM0.x, z - CAM0.z)]); }
      const ironL = surf("iron", 0.35, 0.35, { envMapIntensity: 0.6 }), brassL = metal(0.25, 0.25, "#e6c890");
      const glass = new T.MeshStandardMaterial({ color: "#2a1808", emissive: new T.Color("#ffae58"), emissiveIntensity: 3.2, roughness: 0.12, metalness: 0 });
      for (const m of [ironL, brassL]) m.userData.lamps = true;
      const part = (g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
      // ornate: plinth, fluted base, ringed shaft, ladder bar, scroll brackets, a glazed hexagonal lantern under a chimney cap
      const ornate = new T.Group();
      part(ornate, new T.CylinderGeometry(0.42, 0.52, 0.35, 8), ironL, 0, 0.175, 0);
      part(ornate, new T.CylinderGeometry(0.27, 0.37, 0.95, 16), ironL, 0, 0.82, 0);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; part(ornate, new T.BoxGeometry(0.05, 0.85, 0.05), ironL, Math.cos(a) * 0.31, 0.82, Math.sin(a) * 0.31, 0, -a, 0); }
      for (const [y, r] of [[1.32, 0.29], [2.2, 0.15], [3.4, 0.14], [4.5, 0.15]]) part(ornate, new T.TorusGeometry(r, 0.045, 6, 20), brassL, 0, y, 0, Math.PI / 2);
      part(ornate, new T.CylinderGeometry(0.09, 0.14, 3.6, 12), ironL, 0, 3.1, 0);
      part(ornate, new T.CylinderGeometry(0.17, 0.11, 0.4, 12), ironL, 0, 4.85, 0);
      part(ornate, new T.BoxGeometry(1.0, 0.05, 0.05), ironL, 0, 4.55, 0);
      for (const x of [-0.5, 0.5]) part(ornate, new T.SphereGeometry(0.05, 8, 6), brassL, x, 4.55, 0);
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; part(ornate, new T.TorusGeometry(0.2, 0.028, 6, 12, Math.PI), ironL, Math.cos(a) * 0.2, 5.05, Math.sin(a) * 0.2, 0, -a + Math.PI / 2, Math.PI / 2); }
      part(ornate, new T.CylinderGeometry(0.34, 0.2, 0.22, 6), brassL, 0, 5.3, 0);
      part(ornate, new T.CylinderGeometry(0.32, 0.25, 0.9, 6), glass, 0, 5.86, 0);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; part(ornate, new T.BoxGeometry(0.035, 0.92, 0.035), brassL, Math.cos(a) * 0.29, 5.86, Math.sin(a) * 0.29, 0, 0, Math.cos(a) * -0.04); }
      part(ornate, new T.ConeGeometry(0.46, 0.42, 6), ironL, 0, 6.52, 0);
      part(ornate, new T.CylinderGeometry(0.07, 0.11, 0.3, 6), ironL, 0, 6.85, 0);
      part(ornate, new T.SphereGeometry(0.08, 10, 8), brassL, 0, 7.05, 0);
      // plain: a shaft and a square lantern
      const plain = new T.Group();
      part(plain, new T.CylinderGeometry(0.11, 0.17, 5.2, 8), ironL, 0, 2.6, 0);
      part(plain, new T.BoxGeometry(0.62, 0.1, 0.62), brassL, 0, 5.35, 0);
      part(plain, new T.BoxGeometry(0.52, 0.8, 0.52), glass, 0, 5.85, 0);
      part(plain, new T.ConeGeometry(0.52, 0.45, 4), ironL, 0, 6.45, 0, 0, Math.PI / 4);
      // far: the plain lamp's own shape (shaft, brass collar, lit glass, cap), instanced in two draws: the metal, and
      // the glass with the same glow as the nearer lamps (an unlit brown box here read as a lamp left half-built)
      const far = posts.filter((p) => p[2] >= 200);
      const pg = bake([[new T.CylinderGeometry(0.11, 0.17, 5.2, 8).translate(0, 2.6, 0), "#2a2622"], [new T.BoxGeometry(0.62, 0.1, 0.62).translate(0, 5.35, 0), "#b89458"],
        [new T.ConeGeometry(0.52, 0.45, 4).rotateY(Math.PI / 4).translate(0, 6.45, 0), "#2a2622"]]);
      const lamps = new T.InstancedMesh(pg, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5 }), Math.max(1, far.length));
      const panes = new T.InstancedMesh(new T.BoxGeometry(0.52, 0.8, 0.52).translate(0, 5.85, 0), glass, Math.max(1, far.length));
      lamps.count = panes.count = far.length; lamps.castShadow = true; lamps.material.userData.lamps = true;
      const o = new T.Object3D();
      far.forEach(([x, z], i) => { o.position.set(x, 0, z); o.rotation.y = Math.atan2(CAM0.x - x, CAM0.z - z); o.updateMatrix(); lamps.setMatrixAt(i, o.matrix); panes.setMatrixAt(i, o.matrix); });
      scene.add(lamps, panes);
      for (const [x, z, d] of posts) {
        if (d < 200) { const g = (d < 110 ? ornate : plain).clone(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(CAM0.x - x, CAM0.z - z); props.add(g); }
        glow(x, 5.9, z, d < 110 ? 2.6 : 3.2, new T.Color("#ffb060").multiplyScalar(2.2), 0.95, 0.35);
        LAMPS.push([x, 5.9, z, 2.4, R()]);
      }
    }
    // boulders in the near left, framing the menu side: sculpted, weathered, layered, mossy where rain and light fall
    {
      const rockMat = surf("rock", 1, 1, { vertexColors: true, metalness: 0, envMapIntensity: 0.25 });
      rockMat.normalScale.set(1.7, 1.7);
      const n3 = noise2(64, 64, 351), n4 = noise2(64, 64, 352);
      const boulder = (s, seed, squat) => {
        const g = new T.IcosahedronGeometry(1, 4), p = g.attributes.position, uv = g.attributes.uv, ox = seed * 3.7, oz = seed * 5.3;
        for (let i = 0; i < p.count; i++) {
          let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const big = fbm(n3, x * 1.1 + ox + 16, z * 1.1 + oz + 16 + y * 0.9, 4);
          const ridge = 1 - Math.abs(fbm(n4, x * 2.6 + ox + 8, y * 2.6 + z * 1.7 + 8, 3) * 2 - 1);
          const k = 0.66 + 0.5 * big + 0.14 * ridge;
          x *= k * (1 + 0.25 * Math.sin(seed)); z *= k; y *= k * squat;
          if (y < -0.12) y = -0.12 + (y + 0.12) * 0.25;                                    // settled into the turf
          y += Math.round(y * 9) / 9 * 0.06 - y * 0.06 + Math.sin(y * 21 + big * 7) * 0.012;  // a hint of bedding
          p.setXYZ(i, x * s, y * s, z * s);
          uv.setXY(i, (x * 0.6 + z * 0.8) * s / 7, y * s / 7);
        }
        g.computeVertexNormals();
        const nrm = g.attributes.normal, col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
          const moss = smooth(0.5, 0.85, nrm.getY(i)) * (0.5 + 0.5 * n3(p.getX(i) / s * 4 + 40, p.getZ(i) / s * 4 + 40)), v = 0.72 + 0.4 * n4(p.getX(i) / s * 6 + 3, p.getY(i) / s * 6 + 3);
          col.set([v * (1 - moss) + 0.42 * moss, v * (1 - moss) + 0.62 * moss, v * (1 - moss) + 0.3 * moss], i * 3);
        }
        g.setAttribute("color", new T.BufferAttribute(col, 3));
        return g;
      };
      const put = (x, z, s, squat, seed) => { const m = shadowed(new T.Mesh(boulder(s, seed, squat), rockMat)); m.position.set(x, s * 0.04, z); m.rotation.y = seed * 2.3; props.add(m); };
      [[-118, 250, 15], [-100, 272, 9], [-132, 222, 20], [-88, 286, 6], [-150, 190, 24]].forEach(([x, z, s], i) => {
        put(x, z, s, rand(0.55, 0.75), i + 1);
        for (let k = 0; k < 4; k++) { const a = R() * 6.28, d = s * rand(0.9, 1.5); put(x + Math.cos(a) * d, z + Math.sin(a) * d, s * rand(0.12, 0.3), rand(0.5, 0.8), i * 10 + k + 7); }
      });
    }

    // ================= the legion =================
    // geometry baked from primitives with per-vertex colours; legs and the swinging arm are separate meshes
    function bake(parts) {
      let n = 0;
      const gs = parts.map(([g, col]) => { const ng = g.index ? g.toNonIndexed() : g; n += ng.attributes.position.count; return [ng, new T.Color(col)]; });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cl = new Float32Array(n * 3);
      let o = 0;
      for (const [g, c] of gs) {
        const k = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
        for (let i = 0; i < k; i++) { cl[(o + i) * 3] = c.r; cl[(o + i) * 3 + 1] = c.g; cl[(o + i) * 3 + 2] = c.b; }
        o += k;
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("normal", new T.BufferAttribute(nor, 3)); g.setAttribute("color", new T.BufferAttribute(cl, 3));
      return g;
    }
    const P = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const C = { coat: "#5a1d17", coatD: "#3e1410", trou: "#2a2622", boot: "#121010", brass: "#b48c46", iron: "#34322f", skin: "#8a6c58", buff: "#8a7a5a", wood: "#4a3020", steel: "#9aa0a6" };
    const bodyGeo = bake([
      [P(new T.CylinderGeometry(0.27, 0.37, 0.52, 8), 0, 0.84, 0), C.coat],
      [P(new T.CylinderGeometry(0.29, 0.25, 0.6, 8), 0, 1.36, 0), C.coat],
      [P(new T.BoxGeometry(0.07, 0.78, 0.04), 0, 1.36, 0.27, 0, 0, 0.62), C.buff],
      [P(new T.CylinderGeometry(0.265, 0.265, 0.08, 8), 0, 1.08, 0), "#2a1d12"],
      [P(new T.BoxGeometry(0.1, 0.08, 0.04), 0, 1.08, 0.27), C.brass],
      [P(new T.BoxGeometry(0.17, 0.05, 0.17), 0.28, 1.66, 0), C.brass],
      [P(new T.BoxGeometry(0.17, 0.05, 0.17), -0.28, 1.66, 0), C.brass],
      [P(new T.CylinderGeometry(0.1, 0.11, 0.1, 8), 0, 1.71, 0), C.coatD],
      [P(new T.SphereGeometry(0.125, 8, 6), 0, 1.81, 0), C.skin],
      [P(new T.CylinderGeometry(0.13, 0.13, 0.05, 10), 0, 1.83, 0), C.iron],
      [P(new T.CylinderGeometry(0.055, 0.065, 0.1, 8), 0, 1.75, 0.12, Math.PI / 2), C.iron],          // respirator
      [P(new T.SphereGeometry(0.155, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.86, 0), C.brass],
      [P(new T.CylinderGeometry(0.21, 0.21, 0.025, 12), 0, 1.86, 0), C.brass],
      [P(new T.ConeGeometry(0.035, 0.17, 6), 0, 2.07, 0), C.brass],
      [P(new T.CylinderGeometry(0.15, 0.15, 0.52, 10), 0, 1.34, -0.31), C.brass],                    // boiler pack
      [P(new T.CylinderGeometry(0.16, 0.16, 0.04, 10), 0, 1.16, -0.31), C.iron],
      [P(new T.CylinderGeometry(0.16, 0.16, 0.04, 10), 0, 1.52, -0.31), C.iron],
      [P(new T.CylinderGeometry(0.03, 0.03, 0.42, 6), 0.09, 1.78, -0.34), C.iron],
      [P(new T.BoxGeometry(0.13, 0.48, 0.15), 0.34, 1.42, 0.04, -0.15, 0, 0.08), C.coat],             // right arm at the rifle
      [P(new T.BoxGeometry(0.1, 0.12, 0.1), 0.36, 1.16, 0.1), "#2a1d12"],
      [P(new T.BoxGeometry(0.06, 0.62, 0.08), 0.38, 1.1, 0.12, -0.12), C.wood],                      // rifle, shouldered
      [P(new T.BoxGeometry(0.045, 0.66, 0.05), 0.38, 1.72, 0.05, -0.12), C.iron],
      [P(new T.BoxGeometry(0.02, 0.3, 0.02), 0.38, 2.18, 0.0, -0.12), C.steel],
    ]);
    const legGeo = bake([[new T.BoxGeometry(0.18, 0.62, 0.21).translate(0, -0.31, 0), C.trou], [new T.BoxGeometry(0.2, 0.3, 0.3).translate(0, -0.76, 0.03), C.boot], [new T.BoxGeometry(0.2, 0.06, 0.22).translate(0, -0.58, 0), C.brass]]);
    const armGeo = bake([[new T.BoxGeometry(0.13, 0.5, 0.15).translate(0, -0.25, 0), C.coat], [new T.BoxGeometry(0.14, 0.05, 0.16).translate(0, -0.48, 0), C.brass], [new T.BoxGeometry(0.1, 0.12, 0.1).translate(0, -0.58, 0), "#2a1d12"]]);
    const eyeGeo = bake([[new T.SphereGeometry(0.035, 6, 4).translate(-0.05, 1.83, 0.115), "#fff"], [new T.SphereGeometry(0.035, 6, 4).translate(0.05, 1.83, 0.115), "#fff"]]);
    const poleGeo = bake([[new T.CylinderGeometry(0.035, 0.04, 3.8, 6).translate(0.38, 1.95, 0.12), C.wood], [new T.BoxGeometry(1.5, 0.05, 0.05).translate(0.38, 3.55, 0.12), C.brass], [new T.SphereGeometry(0.12, 8, 6).translate(0.38, 3.95, 0.12), C.brass],
      [new T.CylinderGeometry(0.1, 0.12, 0.26, 6).translate(-0.42, 1.25, 0.3), "#8a6a3a"], [new T.ConeGeometry(0.13, 0.12, 6).translate(-0.42, 1.44, 0.3), C.iron], [new T.BoxGeometry(0.02, 0.25, 0.02).translate(-0.42, 1.6, 0.3), C.iron]]);

    // walkers: the column (6 abreast, companies of 14 ranks, a standard-bearer at each company's head) and the men
    // standing about the camp beside the road
    const walkers = [];           // {s, lat} marching; {x, z, h} standing; bearer flag
    const SPEED = 1.25, RANK = 1.7, FILES = 6, COMPANY = 14, GAPC = 6.5;
    // The column is a loop longer than the road: the stretch past the road's end (LOOP - L) is out of sight, inside
    // the city. A troop of ironclads rides in that stretch, so they roll out of the gate IRON_WAIT seconds after the
    // title opens, behind the last company, and the companies come out again behind them. D0 sets the loop so the road
    // is full of men on the first frame shown (t is T_OPEN then: 40, after 8 s of warm-up).
    const T_OPEN = 48, IRON_N = 4, IRON_GAP = 13, IRON_WAIT = 22;
    const LOOP = L + SPEED * IRON_WAIT + IRON_N * IRON_GAP + 14, D0 = SPEED * T_OPEN;
    {
      let s = 0;
      while (s < L - 4) {
        walkers.push({ s: s, lat: 0.4, bearer: true });
        s += 2.8;
        for (let r = 0; r < COMPANY && s < L - 2; r++, s += RANK) for (let f = 0; f < FILES; f++) walkers.push({ s: s + rand(-0.12, 0.12), lat: (f - (FILES - 1) / 2) * 1.3 + rand(-0.08, 0.08) });
        s += GAPC;
      }
    }
    const marching = walkers.length;
    // beside the road, where four regiments used to stand: the camp (built further down). CAMP holds where each group
    // stands, REG keeps the sunny meadow's flowers off them, and a few men stand about each one.
    const spot = (s, lat) => { const p = at(s); return { x: p.x + p.tz * lat, z: p.z - p.tx * lat, h: Math.atan2(p.tx, p.tz) }; };
    const CAMP = { depot: spot(94, 26), ammo: spot(190, 23), gyroA: spot(136, -24), gyroB: spot(150, -32), balloon: spot(182, -28), walkA: spot(224, -21), walkB: spot(233, -28) };
    const REG = Object.values(CAMP).map((c) => [c.x, c.z, 9]);
    const stand = (c, lx, lz, lh, bearer) => { const cs = Math.cos(c.h), sn = Math.sin(c.h); walkers.push({ x: c.x + cs * lx + sn * lz, z: c.z - sn * lx + cs * lz, h: c.h + lh, bearer }); };
    for (const [c, lx, lz, lh, b] of [[CAMP.depot, -4.5, 7, 0.3], [CAMP.depot, 1.5, -1.5, 2.5], [CAMP.depot, 2.4, 6.5, -0.6], [CAMP.depot, 3.2, -0.8, 1.6, true],
      [CAMP.ammo, -3.5, 0.5, 1.2], [CAMP.ammo, 2.2, -3.6, 3.6], [CAMP.gyroA, 3.2, 2.4, -1.2], [CAMP.gyroA, -2.6, 3.8, 2.0], [CAMP.gyroB, 3.4, -1.5, -2.0],
      [CAMP.balloon, 3.0, -3.0, 0.4], [CAMP.balloon, -3.2, -2.5, -0.6], [CAMP.balloon, 0.2, 4.4, 3.1], [CAMP.walkA, -3.0, 3.0, 1.8], [CAMP.walkA, 1.6, 3.2, -1.5, true], [CAMP.walkB, -2.4, -4.2, 0.3]]) stand(c, lx, lz, lh, b);
    // three siege mortars on the right of the road, a crew of four round each
    const ENGINES = [[118, 27], [165, 24], [214, 20]].map(([s, lat]) => { const p = at(s); return { x: p.x + p.tz * lat, z: p.z - p.tx * lat, h: Math.atan2(0.92, 0.4) }; });       // aimed out over the plain, away from the walls
    for (const E of ENGINES) for (const [lx, lz, lh] of [[-3.3, -2.4, 0.9], [3.4, -1.6, -1.4], [3.0, 3.6, 3.6], [-3.0, 3.2, 2.4]]) {
      const c = Math.cos(E.h), sn = Math.sin(E.h); walkers.push({ x: E.x + c * lx + sn * lz, z: E.z - sn * lx + c * lz, h: E.h + lh });
    }
    const NW = walkers.length;
    const bearers = walkers.map((w, i) => (w.bearer ? i : -1)).filter((i) => i >= 0);
    // two models for every man: a detailed one for the ranks near the camera, the light one for everyone further off
    const P2 = (g, x, y, z, rx = 0, ry = 0, rz = 0) => P(g, x, y, z, rx, ry, rz);
    const hose = new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0.1, 1.62, -0.36), new T.Vector3(0.2, 1.85, -0.18), new T.Vector3(0.16, 1.8, 0.05), new T.Vector3(0.05, 1.74, 0.14)]), 12, 0.02, 5);
    const bodyHiGeo = bake([
      [P2(new T.CylinderGeometry(0.27, 0.37, 0.52, 14), 0, 0.84, 0), C.coat],
      [P2(new T.BoxGeometry(0.46, 0.34, 0.05), 0, 0.72, -0.25, 0.12), C.coatD],                            // coat tails
      [P2(new T.CylinderGeometry(0.29, 0.25, 0.6, 14), 0, 1.36, 0), C.coat],
      [P2(new T.BoxGeometry(0.07, 0.78, 0.04), 0, 1.36, 0.27, 0, 0, 0.62), C.buff],
      [P2(new T.BoxGeometry(0.07, 0.78, 0.04), 0, 1.36, 0.275, 0, 0, -0.62), C.buff],
      [P2(new T.CylinderGeometry(0.265, 0.265, 0.08, 14), 0, 1.08, 0), "#2a1d12"],
      [P2(new T.BoxGeometry(0.1, 0.08, 0.04), 0, 1.08, 0.27), C.brass],
      [P2(new T.BoxGeometry(0.12, 0.12, 0.08), -0.15, 1.0, 0.25), "#3a2614"], [P2(new T.BoxGeometry(0.12, 0.12, 0.08), 0.15, 1.0, 0.25), "#3a2614"],   // pouches
      [P2(new T.CylinderGeometry(0.085, 0.085, 0.05, 12), -0.31, 0.96, -0.04, 0, 0, Math.PI / 2), C.iron],          // canteen
      ...[1.22, 1.33, 1.44, 1.55].map((y) => [P2(new T.BoxGeometry(0.03, 0.03, 0.02), 0.05, y, 0.29), C.brass]),
      [P2(new T.BoxGeometry(0.17, 0.05, 0.17), 0.28, 1.66, 0), C.brass], [P2(new T.BoxGeometry(0.17, 0.05, 0.17), -0.28, 1.66, 0), C.brass],
      [P2(new T.CylinderGeometry(0.1, 0.11, 0.1, 12), 0, 1.71, 0), C.coatD],
      [P2(new T.SphereGeometry(0.125, 14, 10), 0, 1.81, 0), C.skin],
      [P2(new T.CylinderGeometry(0.13, 0.13, 0.05, 14), 0, 1.83, 0), C.iron],
      [P2(new T.TorusGeometry(0.042, 0.012, 5, 12), -0.05, 1.83, 0.118), C.brass], [P2(new T.TorusGeometry(0.042, 0.012, 5, 12), 0.05, 1.83, 0.118), C.brass],
      [P2(new T.CylinderGeometry(0.055, 0.065, 0.1, 10), 0, 1.75, 0.12, Math.PI / 2), C.iron],
      [P2(new T.SphereGeometry(0.155, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.86, 0), C.brass],
      [P2(new T.CylinderGeometry(0.21, 0.21, 0.025, 16), 0, 1.86, 0), C.brass],
      [P2(new T.CylinderGeometry(0.17, 0.17, 0.12, 12, 1, true, Math.PI * 0.6, Math.PI * 0.8), 0, 1.8, 0), C.brass],   // neck guard
      [P2(new T.ConeGeometry(0.035, 0.17, 8), 0, 2.07, 0), C.brass],
      [P2(new T.CylinderGeometry(0.15, 0.15, 0.52, 14), 0, 1.34, -0.31), C.brass],
      [P2(new T.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 1.6, -0.31), C.brass],
      [P2(new T.CylinderGeometry(0.16, 0.16, 0.04, 14), 0, 1.16, -0.31), C.iron], [P2(new T.CylinderGeometry(0.16, 0.16, 0.04, 14), 0, 1.45, -0.31), C.iron],
      [P2(new T.CylinderGeometry(0.06, 0.06, 0.025, 12), 0, 1.36, -0.465, Math.PI / 2), C.brass],                    // gauge
      [P2(new T.CylinderGeometry(0.03, 0.03, 0.42, 8), 0.09, 1.78, -0.34), C.iron],
      [hose.clone(), C.iron],
      [P2(new T.BoxGeometry(0.13, 0.48, 0.15), 0.34, 1.42, 0.04, -0.15, 0, 0.08), C.coat],
      [P2(new T.BoxGeometry(0.1, 0.12, 0.1), 0.36, 1.16, 0.1), "#2a1d12"],
      [P2(new T.BoxGeometry(0.06, 0.62, 0.08), 0.38, 1.1, 0.12, -0.12), C.wood],
      [P2(new T.BoxGeometry(0.045, 0.66, 0.05), 0.38, 1.72, 0.05, -0.12), C.iron],
      [P2(new T.BoxGeometry(0.02, 0.3, 0.02), 0.38, 2.18, 0.0, -0.12), C.steel],
      [P2(new T.BoxGeometry(0.02, 0.9, 0.01), 0.42, 1.45, 0.1, -0.12), C.buff],                                    // sling
    ]);
    const legHiGeo = bake([[new T.BoxGeometry(0.18, 0.62, 0.21).translate(0, -0.31, 0), C.trou], [new T.BoxGeometry(0.2, 0.3, 0.3).translate(0, -0.76, 0.03), C.boot],
      [new T.BoxGeometry(0.21, 0.32, 0.23).translate(0, -0.48, 0), "#3a2614"], [new T.BoxGeometry(0.22, 0.04, 0.24).translate(0, -0.36, 0), C.brass], [new T.BoxGeometry(0.22, 0.04, 0.24).translate(0, -0.6, 0), C.brass],
      [new T.BoxGeometry(0.2, 0.06, 0.12).translate(0, -0.87, 0.15), C.iron]]);
    const armHiGeo = bake([[new T.BoxGeometry(0.13, 0.5, 0.15).translate(0, -0.25, 0), C.coat], [new T.BoxGeometry(0.15, 0.09, 0.17).translate(0, -0.46, 0), C.coatD],
      [new T.BoxGeometry(0.14, 0.03, 0.16).translate(0, -0.42, 0), C.brass], [new T.BoxGeometry(0.11, 0.13, 0.11).translate(0, -0.58, 0), "#2a1d12"]]);
    const solMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 });
    solMat.userData.lamps = true;
    const mk = (geo, n, mat = solMat) => { const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(m); return m; };
    const eyeMat = new T.MeshBasicMaterial({ color: new T.Color("#ffb347").multiplyScalar(3) });
    const STANDING = NW - marching, HI_D = 80;            // within HI_D metres of the camera a man gets the detailed model
    function set(bodyG, legG, armG, n) {
      const s = { body: mk(bodyG, n), legs: mk(legG, n * 2), arms: mk(armG, n), eyes: new T.InstancedMesh(eyeGeo, eyeMat, n) };
      s.eyes.instanceMatrix = s.body.instanceMatrix; s.eyes.frustumCulled = false; scene.add(s.eyes);
      s.body.setColorAt(0, new T.Color(1, 1, 1));
      s.BA = s.body.instanceMatrix.array; s.LA = s.legs.instanceMatrix.array; s.AA = s.arms.instanceMatrix.array; s.CA = s.body.instanceColor.array;
      return s;
    }
    const LO = set(bodyGeo, legGeo, armGeo, NW), HI = set(bodyHiGeo, legHiGeo, armHiGeo, marching);
    const poles = mk(poleGeo, bearers.length);
    poles.material = solMat;
    const bFlags = new T.InstancedMesh(new T.PlaneGeometry(1.4, 1.9, 6, 6).translate(0.38, 2.55, 0.14), new T.MeshStandardMaterial({ map: bannerTex, side: T.DoubleSide, alphaTest: 0.5, roughness: 0.9 }), bearers.length);
    bFlags.frustumCulled = false; bFlags.castShadow = true; bFlags.material.userData.lamps = true; scene.add(bFlags);
    const SHADE = Float32Array.from({ length: NW }, () => rand(0.82, 1.1));
    const PA = poles.instanceMatrix.array, FA = bFlags.instanceMatrix.array;
    // write a rotation (yaw by heading (c, s) = (cos h, sin h), then pitch a) and translation into a 4x4 instance slot
    function setM(arr, i, x, y, z, c, s, a) {
      const ca = Math.cos(a), sa = Math.sin(a), o = i * 16;
      arr[o] = c; arr[o + 1] = 0; arr[o + 2] = -s; arr[o + 3] = 0;
      arr[o + 4] = s * sa; arr[o + 5] = ca; arr[o + 6] = c * sa; arr[o + 7] = 0;
      arr[o + 8] = s * ca; arr[o + 9] = -sa; arr[o + 10] = c * ca; arr[o + 11] = 0;
      arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    }
    const WX = new Float32Array(NW), WZ = new Float32Array(NW), WC = new Float32Array(NW), WS = new Float32Array(NW), WB = new Float32Array(NW);
    const SLOT = new Int32Array(NW), HID = new Uint8Array(NW);                      // slot in HI (>= 0) or LO (-1 - slot)
    function pose(M, j, i, x, z, c, s, phase, moving) {
      const sw = moving ? Math.sin(phase) * 0.48 : 0, bob = moving ? Math.abs(Math.cos(phase)) * 0.045 : 0;
      setM(M.BA, j, x, bob, z, c, s, moving ? 0.04 : 0);
      setM(M.LA, j * 2, x + c * -0.11, 0.92 + bob, z - s * -0.11, c, s, sw);
      setM(M.LA, j * 2 + 1, x + c * 0.11, 0.92 + bob, z - s * 0.11, c, s, -sw);
      setM(M.AA, j, x + c * -0.34, 1.6 + bob, z - s * -0.34, c, s, -sw * 1.1);
      M.CA[j * 3] = M.CA[j * 3 + 1] = M.CA[j * 3 + 2] = SHADE[i];
      WX[i] = x; WZ[i] = z; WC[i] = c; WS[i] = s; WB[i] = bob;
      SLOT[i] = M === HI ? j : -1 - j;
    }
    // the men standing about the camp and the guns are not statues: every so often each turns, walks a pace or two off
    // his spot, stands there looking about, and later walks back. All of it is worked out from the time, so seeking works.
    const hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const ROAM = walkers.map((w, i) => (i < marching ? 0 : i >= NW - ENGINES.length * 4 ? 0.9 : 1.3));       // the gun crews keep closer to their pieces
    function standAt(i, t) {
      const w = walkers[i], P = 9 + 7 * hash(i, 0), u = (t + P * hash(i, 1) * 3) / P, k = Math.floor(u), f = (u - k) * P;
      const spotK = (k) => { if (k % 2 === 0) return [w.x, w.z]; const a = hash(i, k + 2) * Math.PI * 2, r = ROAM[i] * (0.5 + 0.5 * hash(i, k + 3)); return [w.x + Math.cos(a) * r, w.z + Math.sin(a) * r]; };
      const look = (k) => w.h + (hash(i, k + 4) - 0.5) * 1.6;
      const [x0, z0] = spotK(k - 1), [x1, z1] = spotK(k), dx = x1 - x0, dz = z1 - z0, dist = Math.hypot(dx, dz), walk = dist / 0.7, go = Math.atan2(dx, dz);
      let x = x1, z = z1, h, moving = false, ph = 0;
      if (f < 0.8) { x = x0; z = z0; h = look(k - 1) + wrapA(go - look(k - 1)) * (f / 0.8); }               // turn to face the way he'll go
      else if (f < 0.8 + walk) { const q = (f - 0.8) / walk; x = x0 + dx * q; z = z0 + dz * q; h = go; moving = true; ph = ((q * dist) / 0.8) * Math.PI; }
      else { const q = Math.min(1, (f - 0.8 - walk) / 0.9); h = go + wrapA(look(k) - go) * q; }              // then look about
      pose(LO, i - marching, i, x, z, Math.cos(h), Math.sin(h), ph, moving);
    }
    for (let i = marching; i < NW; i++) standAt(i, 0);
    function marchTo(t) {
      const d = SPEED * t, phase = (d / 0.8) * Math.PI;           // in step: one stride per 0.8 m
      const cx = cam.position.x, cz = cam.position.z;
      if (!reduce) for (let i = marching; i < NW; i++) standAt(i, t);
      let nh = 0, nl = STANDING;
      for (let i = 0; i < marching; i++) {
        const w = walkers[i], s = (((w.s + d - D0) % LOOP) + LOOP) % LOOP;
        if (s > L) { HID[i] = 1; WX[i] = 0; WZ[i] = -3000; WB[i] = -100; continue; }   // in the hidden stretch, inside the city
        HID[i] = 0;
        const p = at(s), x = p.x + p.tz * w.lat, z = p.z - p.tx * w.lat;
        const near = (x - cx) * (x - cx) + (z - cz) * (z - cz) < HI_D * HI_D;
        if (near) pose(HI, nh++, i, x, z, p.tz, p.tx, phase, true); else pose(LO, nl++, i, x, z, p.tz, p.tx, phase, true);
      }
      for (const [M, n] of [[HI, nh], [LO, nl]]) {
        M.body.count = M.arms.count = M.eyes.count = n; M.legs.count = n * 2;
        M.body.instanceMatrix.needsUpdate = M.legs.instanceMatrix.needsUpdate = M.arms.instanceMatrix.needsUpdate = M.body.instanceColor.needsUpdate = true;
      }
      bearers.forEach((wi, k) => { if (HID[wi]) { PA.fill(0, k * 16, k * 16 + 16); FA.fill(0, k * 16, k * 16 + 16); return; } const sl = SLOT[wi], src = sl >= 0 ? HI.BA : LO.BA, o = (sl >= 0 ? sl : -1 - sl) * 16; for (let q = 0; q < 16; q++) { PA[k * 16 + q] = src[o + q]; FA[k * 16 + q] = src[o + q]; } });
      poles.instanceMatrix.needsUpdate = bFlags.instanceMatrix.needsUpdate = true;
    }
    // lanterns carried by the standard-bearers: a moving glow, and (for the nearest) a moving light
    const LANT = [-0.42, 1.25, 0.3];
    const lanternPts = glowPoints(bearers.map(() => [0, -50, 0, 1.6, new T.Color("#ffb060").multiplyScalar(2.4), 0.95, 0.4, R()]));
    scene.add(lanternPts);
    function lanternAt(i, out) { const c = WC[i], s = WS[i]; out[0] = WX[i] + c * LANT[0] + s * LANT[2]; out[1] = LANT[1] + WB[i]; out[2] = WZ[i] - s * LANT[0] + c * LANT[2]; return out; }

    // (in a block of their own, so their helpers keep short names)
    let engineCycle, campMove; const irons = [];
    {
    // ================= the Concord's machines: siege mortars, the ironclad troop and the camp beside the road =================
    // Shared parts first. Every model is built from primitives under a group and then flattened (one mesh per material);
    // whatever moves is kept apart under a group marked userData.dyn, or drawn as an InstancedMesh (tracks, wheels).
    const woodM = surf("timber", 1, 1, { envMapIntensity: 0.15 }), woodD = surf("timber", 1, 1, { color: "#6a5240", envMapIntensity: 0.1 });
    const brassM = metal(0.35, 0.35, "#f2d6a0"), ironE = surf("iron", 0.5, 0.5), darkM = surf("iron", 0.6, 0.6, { color: "#6a6660" });
    const plateM = metal(0.6, 0.6, "#b4503e"), hullM = metal(0.8, 0.8, "#8e8a86"), copperM = metal(0.6, 0.6, "#d88a58");
    const canvasM = new T.MeshStandardMaterial({ color: "#8a7c5c", roughness: 0.95, metalness: 0 }), sackM = new T.MeshStandardMaterial({ color: "#9a8a66", roughness: 1, metalness: 0 });
    const blackM = new T.MeshStandardMaterial({ color: "#0d0c0b", roughness: 0.7, metalness: 0.4 }), glassM = new T.MeshStandardMaterial({ color: "#5d8a90", roughness: 0.08, metalness: 0.6, envMapIntensity: 1.2 });
    for (const m of [woodM, woodD, brassM, ironE, darkM, plateM, hullM, copperM, canvasM, sackM, blackM, glassM]) m.userData.lamps = true;
    const slitM = glowMat("#ffb347", 2.6), fireM = glowMat("#ff7a30", 2.4), gaugeM = glowMat("#ffcf80", 1.6);
    const UP = new T.Vector3(0, 1, 0), V = new T.Vector3();
    const part = (g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = shadowed(new T.Mesh(geo, m)); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
    const box = (g, w, h, d, m, x, y, z, rx, ry, rz) => part(g, new T.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
    const cyl = (g, rt, rb, h, m, x, y, z, rx, ry, rz, seg = 16) => part(g, new T.CylinderGeometry(rt, rb, h, seg), m, x, y, z, rx, ry, rz);
    const ball = (g, r, m, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) => { const o = part(g, new T.SphereGeometry(r, seg, Math.max(4, seg >> 1)), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
    // a member from point a to point b: a box w (across, along x where it can) by d, or a round rod of radius w
    const orient = (o, a, b) => { V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = V.length(); o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.quaternion.setFromUnitVectors(UP, V.divideScalar(len)); return o; };
    const beam = (g, a, b, w, d, m) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const o = orient(shadowed(new T.Mesh(new T.BoxGeometry(w, len, d), m)), a, b); g.add(o); return o; };
    const rod = (g, a, b, r, m, seg = 8) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const o = orient(shadowed(new T.Mesh(new T.CylinderGeometry(r, r, len, seg), m)), a, b); g.add(o); return o; };
    const ring = (g, r, tube, m, x, y, z, rx = 0, ry = 0, seg = 28) => part(g, new T.TorusGeometry(r, tube, 6, seg), m, x, y, z, rx, ry, 0);
    const rivetGeo = new T.SphereGeometry(0.045, 6, 4);
    const rivets = (g, pts, m = brassM) => { for (const [x, y, z] of pts) part(g, rivetGeo, m, x, y, z); };
    const row = (n, f) => Array.from({ length: n }, (_, i) => f(n > 1 ? i / (n - 1) : 0.5, i));
    // a flat polygon (in the z-y plane) extruded across x: side cheeks, fins, tent gables
    const slab = (g, pts, depth, m, x, y, z, ry = 0) => {
      const sh = new T.Shape(); pts.forEach(([a, b], i) => (i ? sh.lineTo(a, b) : sh.moveTo(a, b)));
      const geo = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
      return part(g, geo, m, x, y, z, 0, ry);
    };
    const lathe = (g, prof, m, x, y, z, seg = 16) => part(g, new T.LatheGeometry(prof.map(([r, h]) => new T.Vector2(r, h)), seg), m, x, y, z);
    function gearGeo(r, n, thick, spokes) {
      const sh = new T.Shape(), t = r * 0.13, ri = r - t, st = (Math.PI * 2) / n;
      for (let i = 0; i < n; i++) {
        const a = i * st;
        for (const [aa, rr] of [[a, ri], [a + st * 0.12, r], [a + st * 0.42, r], [a + st * 0.54, ri]]) (i === 0 && aa === a ? sh.moveTo : sh.lineTo).call(sh, Math.cos(aa) * rr, Math.sin(aa) * rr);
      }
      const sw = (Math.PI * 2) / spokes;
      for (let k = 0; k < spokes; k++) { const a0 = k * sw + 0.22, a1 = (k + 1) * sw - 0.22, h = new T.Path(); h.absarc(0, 0, ri * 0.78, a0, a1, false); h.absarc(0, 0, ri * 0.34, a1, a0, true); sh.holes.push(h); }
      const ax = new T.Path(); ax.absarc(0, 0, r * 0.09, 0, Math.PI * 2, true); sh.holes.push(ax);
      return new T.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.15, bevelSize: thick * 0.1, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -thick / 2);
    }
    const emblem = gearGeo(0.34, 12, 0.05, 4);
    const placed = (c, parent = scene) => { const g = new T.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = c.h; parent.add(g); return g; };
    const toWorld = (g, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(g.matrixWorld);
    // a lamp hung on a part: its glow, and a light that reaches the men and machines round it
    const lampAt = (g, x, y, z, size = 1.7, I = 2.6) => { g.updateMatrixWorld(true); const p = toWorld(g, x, y, z); glow(p.x, p.y, p.z, size, new T.Color("#ffb060").multiplyScalar(2.4), 0.95, 0.35); LAMPS.push([p.x, p.y, p.z, I, R()]); };
    const halo = (color, size, parent) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 })); s.scale.setScalar(size); (parent || scene).add(s); return s; };

    // ---- supplies: crates, barrels, sacks and shells ----
    function crate(g, x, y, z, w, h, d, ry = 0) {
      const c = new T.Group(); c.position.set(x, y, z); c.rotation.y = ry; g.add(c);
      box(c, w, h, d, woodM, 0, h / 2, 0);
      for (const yy of [0.07, h - 0.07]) box(c, w + 0.05, 0.1, d + 0.05, woodD, 0, yy, 0);                     // battens round top and bottom
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(c, 0.08, h, 0.08, woodD, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02));
      beam(c, [-w / 2 + 0.1, 0.12, d / 2 + 0.03], [w / 2 - 0.1, h - 0.12, d / 2 + 0.03], 0.09, 0.03, woodD);      // a diagonal brace
      box(c, w * 0.32, h * 0.22, 0.01, plateM, w * 0.12, h * 0.6, -d / 2 - 0.02);                              // a stencilled red tag
      return c;
    }
    function barrel(g, x, y, z, lying = 0, ry = 0, m = woodM) {
      const b = new T.Group(); b.position.set(x, y, z); b.rotation.set(0, ry, lying ? Math.PI / 2 : 0); g.add(b);
      const H = 0.95;
      lathe(b, [[0, 0]].concat(row(9, (k) => [0.27 + 0.05 * Math.sin(k * Math.PI), k * H]), [[0, H]]), m, 0, lying ? -H / 2 : 0, 0, 18);
      for (const k of [0.1, 0.32, 0.68, 0.9]) ring(b, 0.27 + 0.05 * Math.sin(k * Math.PI) + 0.008, 0.018, ironE, 0, (lying ? -H / 2 : 0) + k * H, 0, Math.PI / 2, 0, 20);
      return b;
    }
    function sacks(g, x, z, n, ry = 0) {
      const s = new T.Group(); s.position.set(x, 0, z); s.rotation.y = ry; g.add(s);
      for (let i = 0; i < n; i++) { const lay = i < 3 ? 0 : 1, k = lay ? i - 3 : i; ball(s, 0.5, sackM, (k - (lay ? 0.5 : 1)) * 0.82, 0.22 + lay * 0.4, rand(-0.06, 0.06), 0.85, 0.5, 0.58, 10); }
    }
    const shellProf = [[0, 0], [0.15, 0], [0.155, 0.04], [0.15, 0.06], [0.15, 0.42], [0.16, 0.45], [0.16, 0.5], [0.14, 0.62], [0.1, 0.78], [0.05, 0.88], [0.02, 0.92], [0, 0.93]];
    function shells(g, x, z, cols, rows, ry = 0) {
      const r = new T.Group(); r.position.set(x, 0, z); r.rotation.y = ry; g.add(r);
      const W = cols * 0.36 + 0.2, D = rows * 0.36 + 0.2;
      box(r, W, 0.12, D, woodD, 0, 0.06, 0);                                                                 // the rack: a pallet and a rail to lean on
      for (const sx of [-1, 1]) box(r, 0.08, 0.7, 0.08, woodD, sx * W / 2, 0.45, -D / 2);
      box(r, W + 0.08, 0.08, 0.08, woodD, 0, 0.78, -D / 2);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const sx = (i - (cols - 1) / 2) * 0.36, sz = (j - (rows - 1) / 2) * 0.36;
        const s = new T.Group(); s.position.set(sx, 0.12, sz); r.add(s);
        lathe(s, shellProf.slice(0, 7), brassM, 0, 0, 0, 12);
        lathe(s, [[0, 0.5]].concat(shellProf.slice(6)), darkM, 0, 0, 0, 12);
        ring(s, 0.162, 0.012, plateM, 0, 0.52, 0, Math.PI / 2, 0, 12);                                         // the red driving band
      }
    }
    function lampPost(g, x, z) {
      cyl(g, 0.06, 0.08, 3.2, ironE, x, 1.6, z, 0, 0, 0, 8); box(g, 0.7, 0.05, 0.05, ironE, x + 0.3, 3.15, z);
      box(g, 0.24, 0.32, 0.24, brassM, x + 0.6, 2.85, z); lampAt(g, x + 0.6, 2.85, z, 1.8, 2.8);
    }

    // ================= siege mortars beside the column =================
    // As in the game: a tall two-legged artillery walker, copper boiler and smokestack at the back, the Concord's red
    // armour plates on the flanks and one long-barrelled siege gun along its spine. Each stands braced with the gun raised
    // over the plain; now and then one fires: the barrel slams back and eases forward, the hull rocks on its hips, flame
    // vents sideways through the muzzle brake, the safety valve lifts, and the shell's burning fuse arcs into the dark.
    const engines = [];
    const ELEV = 0.72, HIP = 4.25;
    ENGINES.forEach((E, n) => {
      const g = placed(E);
      for (const sx of [-1, 1]) {
        // a leg: thigh back and down to the knee, shin forward to the ankle, a splayed foot; a brass ram drives the shin
        const x = sx * 1.6, hip = [x, HIP, 0.15], knee = [x * 1.06, 2.45, -1.2], ankle = [x * 1.1, 0.62, 0.45];
        cyl(g, 0.46, 0.46, 0.62, brassM, x, HIP, 0.15, 0, 0, Math.PI / 2, 20); cyl(g, 0.2, 0.2, 0.9, ironE, x, HIP, 0.15, 0, 0, Math.PI / 2, 10);
        beam(g, hip, knee, 0.5, 0.66, darkM); beam(g, [x + sx * 0.27, HIP - 0.2, 0.05], [knee[0] + sx * 0.27, 2.6, -1.1], 0.06, 0.5, plateM);
        cyl(g, 0.36, 0.36, 0.72, brassM, knee[0], knee[1], knee[2], 0, 0, Math.PI / 2, 18); cyl(g, 0.14, 0.14, 0.85, ironE, knee[0], knee[1], knee[2], 0, 0, Math.PI / 2, 8);
        beam(g, knee, ankle, 0.4, 0.52, darkM);
        rivets(g, row(4, (k) => [x + sx * 0.21, knee[1] + (ankle[1] - knee[1]) * (0.2 + k * 0.6), knee[2] + (ankle[2] - knee[2]) * (0.2 + k * 0.6)]));
        const r0 = [x * 0.84, HIP - 0.55, 1.15], r1 = [knee[0] + (ankle[0] - knee[0]) * 0.45, knee[1] + (ankle[1] - knee[1]) * 0.45, knee[2] + (ankle[2] - knee[2]) * 0.45 + 0.28];
        rod(g, r0, [r0[0] + (r1[0] - r0[0]) * 0.55, r0[1] + (r1[1] - r0[1]) * 0.55, r0[2] + (r1[2] - r0[2]) * 0.55], 0.14, ironE, 10); rod(g, r0, r1, 0.065, brassM, 8);
        cyl(g, 0.26, 0.26, 0.55, brassM, ankle[0], ankle[1], ankle[2], 0, 0, Math.PI / 2, 14);
        box(g, 1.1, 0.34, 1.55, darkM, ankle[0], 0.24, 0.55); box(g, 0.78, 0.12, 1.05, plateM, ankle[0], 0.46, 0.5);
        for (const k of [-1, 0, 1]) beam(g, [ankle[0] + k * 0.32, 0.26, 1.2], [ankle[0] + k * 0.5, 0.07, 2.05], 0.2, 0.16, ironE);
        beam(g, [ankle[0], 0.26, -0.15], [ankle[0], 0.06, -0.95], 0.22, 0.16, ironE);
      }
      // the hull rocks about the hip axis, so it lives in its own group with the gun on top of it
      const body = new T.Group(); body.position.set(0, HIP, 0.15); body.userData.dyn = true; g.add(body);
      box(body, 2.5, 1.75, 3.5, hullM, 0, 0.75, 0.15);
      beam(body, [0, 1.62, 1.55], [0, 1.0, 2.15], 2.5, 0.14, hullM);                                         // the brow, sloping down to the front plate
      box(body, 2.3, 1.0, 0.16, plateM, 0, 0.42, 1.95);
      box(body, 1.2, 0.1, 0.05, slitM, 0, 0.72, 2.04); box(body, 1.36, 0.06, 0.12, brassM, 0, 0.8, 2.04);
      for (const sx of [-1, 1]) {
        box(body, 0.12, 1.05, 3.1, plateM, sx * 1.3, 0.7, 0.15);
        rivets(body, row(7, (k) => [sx * 1.37, 0.28, -1.25 + k * 2.8]).concat(row(7, (k) => [sx * 1.37, 1.14, -1.25 + k * 2.8])));
        part(body, emblem, brassM, sx * 1.38, 0.72, 0.2, 0, sx * Math.PI / 2, 0);
      }
      rivets(body, row(8, (k) => [-1.0 + k * 2.0, 0.88, 2.04]));
      // the boiler at the back: a banded copper drum with domed ends, the firebox under it, stack and safety valve on top
      cyl(body, 0.98, 0.98, 2.3, copperM, 0, 0.95, -2.05, 0, 0, Math.PI / 2, 26);
      for (const sx of [-1, 1]) ball(body, 0.98, copperM, sx * 1.15, 0.95, -2.05, 0.25, 1, 1, 20);
      for (const xx of [-0.7, 0, 0.7]) ring(body, 1.0, 0.055, ironE, xx, 0.95, -2.05, 0, Math.PI / 2, 30);
      box(body, 1.3, 0.62, 0.9, darkM, 0, -0.12, -2.0); box(body, 0.8, 0.26, 0.04, fireM, 0, -0.1, -2.47);
      cyl(body, 0.21, 0.27, 2.7, ironE, -0.7, 2.6, -2.35, 0, 0, 0, 12); cyl(body, 0.36, 0.23, 0.36, darkM, -0.7, 4.05, -2.35, 0, 0, 0, 12);
      ring(body, 0.25, 0.04, brassM, -0.7, 2.0, -2.35, Math.PI / 2, 0, 14);
      cyl(body, 0.08, 0.08, 0.42, brassM, 0.55, 2.05, -2.0, 0, 0, 0, 8); ball(body, 0.12, brassM, 0.55, 2.3, -2.0);
      rod(body, [0.6, 1.6, -1.2], [0.7, 1.75, 0.2], 0.07, brassM); rod(body, [-0.5, 1.7, -1.3], [-0.5, 1.9, -0.2], 0.06, ironE);
      part(body, new T.CircleGeometry(0.16, 16), gaugeM, 0.95, 1.4, -1.4, 0, Math.PI / 2, 0);
      // the gun cradle: trunnion cheeks and recoil cylinders; the barrel slides back in it when it fires
      box(body, 1.5, 0.45, 2.2, darkM, 0, 1.82, 0.25);
      for (const sx of [-1, 1]) { box(body, 0.22, 1.2, 1.1, hullM, sx * 0.66, 2.3, 0.6); cyl(body, 0.24, 0.24, 0.12, brassM, sx * 0.79, 2.7, 0.6, 0, 0, Math.PI / 2, 14); }
      const gun = new T.Group(); gun.position.set(0, 2.7, 0.6); gun.rotation.x = -ELEV; gun.userData.dyn = true; body.add(gun);
      for (const sx of [-1, 1]) { cyl(gun, 0.15, 0.15, 2.6, ironE, sx * 0.33, -0.48, 0.9, Math.PI / 2, 0, 0, 12); ring(gun, 0.17, 0.03, brassM, sx * 0.33, -0.48, 2.15, 0, 0, 12); }
      cyl(gun, 0.2, 0.2, 1.12, ironE, 0, 0, 0, 0, 0, Math.PI / 2, 12);
      const slide = new T.Group(); slide.userData.dyn = true; gun.add(slide);
      box(slide, 1.05, 1.0, 1.7, brassM, 0, 0, -0.55); box(slide, 0.6, 0.6, 0.12, darkM, 0, 0, -1.43); cyl(slide, 0.08, 0.08, 0.5, ironE, 0.25, 0.1, -1.6, Math.PI / 2, 0, 0, 8);
      rivets(slide, [[-0.4, 0.51, -1.1], [0.4, 0.51, -1.1], [-0.4, 0.51, 0.0], [0.4, 0.51, 0.0]], darkM);
      cyl(slide, 0.42, 0.46, 1.7, ironE, 0, 0, 1.0, Math.PI / 2, 0, 0, 22);                                     // the jacket over the chamber
      cyl(slide, 0.27, 0.34, 6.2, ironE, 0, 0, 3.6, Math.PI / 2, 0, 0, 22);                                     // the long barrel
      for (const [z, r] of [[1.9, 0.36], [3.1, 0.33], [4.4, 0.31], [5.6, 0.295]]) ring(slide, r, 0.045, brassM, 0, 0, z, 0, 0, 24);
      box(slide, 0.8, 0.72, 0.95, darkM, 0, 0, 7.05);
      for (const z of [6.85, 7.25]) box(slide, 0.84, 0.5, 0.12, blackM, 0, 0, z);                             // the brake's side ports
      part(slide, new T.CircleGeometry(0.22, 16), blackM, 0, 0, 7.53);
      g.updateMatrixWorld(true);
      lampAt(g, -1.5, 5.6, -1.6, 1.7, 2.6);
      box(body, 0.05, 0.6, 0.05, ironE, -1.5, 1.55, -1.75); box(body, 0.26, 0.34, 0.26, brassM, -1.5, 1.3, -1.75);
      const fb = toWorld(g, 0, HIP - 0.1, -2.5); glow(fb.x, fb.y, fb.z, 1.5, new T.Color("#ff7a30").multiplyScalar(2.4), 0.9, 0.5); LAMPS.push([fb.x, fb.y, fb.z, 2.6, R()]);
      const ch = toWorld(g, -0.7, HIP + 4.3, -2.2); emitters.push([ch.x, ch.y, ch.z, 2.4, (px, py, pz) => smoke.emit(px, py, pz, rand(-0.2, 0.2), rand(2, 3), rand(-0.2, 0.2), rand(8, 12), 0.8, 8, 0.5, new T.Color("#221d19"), 0.15)]);
      // its ammunition: a rack of shells and a couple of crates beside it
      shells(g, -3.6, -4.2, 4, 2, 0.3); crate(g, -1.4, 0, -5.0, 1.1, 0.7, 0.8, 0.2); crate(g, -1.5, 0.7, -5.0, 0.9, 0.55, 0.7, -0.1);
      flatten(body); flatten(slide); flatten(g);
      // the muzzle flash, the shell in flight and the flash's light
      const flash = halo(new T.Color("#ffb060").multiplyScalar(3), 6), fuse = halo(new T.Color("#ffa040").multiplyScalar(3), 1.6);
      const shell = new T.Mesh(new T.SphereGeometry(0.2, 10, 8), blackM); shell.visible = false; scene.add(shell);
      const light = [0, -50, 0, 0, 0]; LAMPS.unshift(light);
      const period = 24 + n * 4;
      engines.push({ n, g, body, gun, slide, flash, fuse, shell, light, period, phase: period - ((T_OPEN + 4 + n * 7) % period), last: 1e9, fly: null });
    });
    // the firing cycle: a crack at u = 0, the barrel thrown back in a twentieth of a second and run out again over a
    // second and a half, the hull rocking on its hips as the shock dies away, then a long quiet while the crew reloads
    const tmpV = new T.Vector3(), fwd = new T.Vector3(), side = new T.Vector3();
    engineCycle = function (t, dt) {
      for (const E of engines) {
        const u = (t + E.phase) % E.period;
        const fired = u < E.last && u < 0.5 && dt > 0; E.last = u;
        const rec = u < 0.05 ? u / 0.05 : Math.max(0, 1 - (u - 0.05) / 1.5) ** 2;
        E.slide.position.z = -0.7 * rec;
        E.body.rotation.x = u < 4 ? -0.07 * Math.exp(-u * 1.6) * Math.sin(u * 6.5 + 0.25) : 0;
        // between shots the crew lays the gun: the hull twists a little on its hips, the barrel trims, the boiler breathes
        E.body.rotation.y = 0.07 * Math.sin(t * 0.05 + E.n * 2.1); E.gun.rotation.x = -(ELEV + 0.05 * Math.sin(t * 0.08 + E.n)); E.body.position.y = HIP + 0.025 * Math.sin(t * 0.9 + E.n);
        E.slide.updateMatrixWorld(true);
        const muzzle = E.slide.localToWorld(tmpV.set(0, 0, 7.7));
        fwd.set(0, 0, 1).transformDirection(E.slide.matrixWorld); side.set(1, 0, 0).transformDirection(E.slide.matrixWorld);
        const f = u < 0.22 ? 1 - u / 0.22 : 0;
        E.flash.position.copy(muzzle).addScaledVector(fwd, 1.2); E.flash.material.opacity = f; E.flash.scale.setScalar(7 + 9 * f);
        E.light[0] = muzzle.x; E.light[1] = muzzle.y; E.light[2] = muzzle.z; E.light[3] = 60 * f * f;
        if (fired && !reduce) {
          // flame and smoke out of the muzzle and sideways through the brake's ports, and the shell on its way
          for (let i = 0; i < 16; i++) { const k = rand(2, 9); smoke.emit(muzzle.x + fwd.x, muzzle.y + fwd.y, muzzle.z + fwd.z, fwd.x * k + rand(-1, 1), fwd.y * k + rand(-0.5, 1.5), fwd.z * k + rand(-1, 1), rand(3, 6), 1.5, rand(6, 10), 0.5, new T.Color("#8e877e"), 0.5); }
          for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const k = rand(6, 12); sparks.emit(muzzle.x - fwd.x * 0.5, muzzle.y - fwd.y * 0.5, muzzle.z - fwd.z * 0.5, side.x * sd * k, side.y * sd * k + rand(0, 2), side.z * sd * k, rand(0.25, 0.5), 1.4, 0.4, 1, AMBER); smoke.emit(muzzle.x, muzzle.y, muzzle.z, side.x * sd * k * 0.4, 1, side.z * sd * k * 0.4, rand(3, 5), 1, 5, 0.45, new T.Color("#9a938a"), 0.4); }
          E.fly = { p: muzzle.clone(), v: fwd.clone().multiplyScalar(48), age: 0 };
        }
        // the safety valve lifts after the shot
        if (u > 0.3 && u < 2.6 && dt > 0 && R() < dt * 12) { E.body.localToWorld(tmpV.set(0.55, 2.4, -2.0)); smoke.emit(tmpV.x, tmpV.y, tmpV.z, rand(-0.3, 0.3), rand(2.5, 4), rand(-0.3, 0.3), rand(1.5, 2.5), 0.5, 3, 0.45, new T.Color("#d8d4cc"), 0.6); }
        if (E.fly && dt) {
          const F = E.fly; F.age += dt; F.v.y -= 9.8 * dt; F.p.addScaledVector(F.v, dt);
          E.shell.visible = true; E.shell.position.copy(F.p); E.fuse.position.copy(F.p); E.fuse.material.opacity = Math.max(0, 1 - F.age / 7);
          if (R() < 0.7) sparks.emit(F.p.x, F.p.y, F.p.z, rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4), rand(0.6, 1.2), 0.5, 0.1, 0.8, AMBER);
          if (F.age > 7) { E.fly = null; E.shell.visible = false; E.fuse.material.opacity = 0; }
        }
      }
    }

    // ================= ironclads: a troop of tanks rolling out of the gate behind the column =================
    // As in the game: tracked, a riveted iron hull with the Concord's red striping, twin exhaust stacks at the back and
    // a brass turret with a long gun and a slotted muzzle brake. They ride in the hidden stretch of the column's loop
    // (see the legion above), so they come out of the gate after the last company and the march carries on behind them.
    {
      const TX = 1.72, TW = 0.82, ZF = 3.05, ZR = -3.15, YC = 0.68, TR = 0.6, LS = ZF - ZR, PER = 2 * LS + 2 * Math.PI * TR;
      const NL = Math.round(PER / 0.3), STEP = PER / NL;
      const linkGeo = bake([[new T.BoxGeometry(TW, 0.07, 0.27), "#3a3936"], [new T.BoxGeometry(TW, 0.06, 0.06).translate(0, 0.06, 0.04), "#4a4844"], [new T.BoxGeometry(0.12, 0.1, 0.2).translate(0, -0.06, 0), "#2a2927"]]);
      const wheelGeo = bake([[new T.CylinderGeometry(0.43, 0.43, 0.3, 22).rotateZ(Math.PI / 2), "#4a4743"], [new T.CylinderGeometry(0.33, 0.33, 0.34, 18).rotateZ(Math.PI / 2), "#2c2b29"],
        [new T.CylinderGeometry(0.13, 0.13, 0.42, 12).rotateZ(Math.PI / 2), "#b48c46"], ...row(6, (_, k) => [new T.BoxGeometry(0.36, 0.05, 0.05).translate(0, 0.22, 0).rotateX(k * Math.PI / 3), "#5a5650"])]);
      const sprGeo = bake([[new T.CylinderGeometry(0.46, 0.46, 0.28, 20).rotateZ(Math.PI / 2), "#3e3c39"], [new T.CylinderGeometry(0.16, 0.16, 0.4, 12).rotateZ(Math.PI / 2), "#b48c46"],
        ...row(10, (_, k) => [new T.BoxGeometry(0.2, 0.12, 0.14).translate(0, 0.52, 0).rotateX(k * Math.PI / 5), "#3e3c39"])]);
      const trackMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.5 }); trackMat.userData.lamps = true;
      const IM = (geo, n, g) => { const m = new T.InstancedMesh(geo, trackMat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); g.add(m); return m; };
      const ROAD = [-2.3, -1.15, 0, 1.15, 2.3];
      for (let k = 0; k < IRON_N; k++) {
        const g = new T.Group(); g.visible = false; scene.add(g);
        const H = new T.Group(); g.add(H);
        // hull: the lower hull between the tracks, the sloped nose, fenders over the tracks and the casemate on top
        box(H, 2.5, 0.92, 6.2, hullM, 0, 1.0, -0.05);
        beam(H, [0, 0.62, 3.0], [0, 1.47, 3.72], 2.5, 0.14, hullM);
        for (const sx of [-1, 1]) {
          box(H, TW + 0.24, 0.07, 7.5, hullM, sx * TX, 1.43, 0.05);
          box(H, 0.06, 0.42, 6.3, hullM, sx * (TX + TW / 2 + 0.14), 1.2, 0.0);                                // skirt over the upper track
          rivets(H, row(13, (q) => [sx * (TX + TW / 2 + 0.18), 1.3, -3.0 + q * 6.0]), darkM);
          box(H, 0.05, 0.27, 4.4, plateM, sx * 1.86, 1.95, -0.5);                                             // the red stripe
          rivets(H, row(10, (q) => [sx * 1.87, 1.58, -2.65 + q * 4.3]).concat(row(10, (q) => [sx * 1.87, 2.18, -2.65 + q * 4.3])), brassM);
          slab(H, [[3.72, 0], [1.8, 0], [1.8, 0.8]], 0.08, hullM, sx * 1.81, 1.46, 0);                          // the cheeks under the glacis
        }
        box(H, 3.7, 0.8, 4.6, hullM, 0, 1.85, -0.5);
        beam(H, [0, 1.46, 3.72], [0, 2.25, 1.8], 3.62, 0.14, hullM);
        rivets(H, row(9, (q) => [-1.6 + q * 3.2, 1.6, 3.42]).concat(row(9, (q) => [-1.6 + q * 3.2, 2.12, 2.1])), brassM);
        box(H, 1.0, 0.3, 0.42, darkM, -0.62, 2.16, 2.0); box(H, 0.72, 0.07, 0.04, slitM, -0.62, 2.18, 2.22);   // the driver's visor
        box(H, 0.9, 0.06, 0.3, darkM, 0.7, 1.9, 2.75, 0.4); box(H, 0.9, 0.06, 0.3, darkM, 0.7, 1.75, 3.1, 0.4);    // spare track links on the glacis
        for (const sx of [-1, 1]) {
          cyl(H, 0.17, 0.21, 0.32, brassM, sx * 1.5, 1.68, 3.35, Math.PI / 2, 0, 0, 14);                      // headlamps
          part(H, new T.CircleGeometry(0.15, 14), slitM, sx * 1.5, 1.68, 3.52);
          cyl(H, 0.07, 0.07, 0.35, ironE, sx * 0.8, 0.72, 3.62, Math.PI / 2, 0, 0, 8);                         // tow hooks
          cyl(H, 0.17, 0.2, 1.35, ironE, sx * 1.15, 2.88, -2.5, 0, 0, 0, 12); ring(H, 0.2, 0.035, brassM, sx * 1.15, 2.6, -2.5, Math.PI / 2, 0, 14);
          cyl(H, 0.27, 0.18, 0.2, darkM, sx * 1.15, 3.6, -2.5, 0, 0, 0, 12);
        }
        box(H, 3.0, 0.3, 0.9, darkM, 0, 1.6, -3.3); for (let q = 0; q < 6; q++) box(H, 2.6, 0.04, 0.06, blackM, 0, 1.77, -3.62 + q * 0.13);   // engine deck and its grille
        crate(H, 0.2, 2.25, -2.3, 0.9, 0.45, 0.5); barrel(H, -0.5, 2.25, -2.35, 0, 0, darkM);
        part(H, emblem, plateM, 0, 2.2, -2.82, 0, Math.PI, 0);
        for (const sx of [-1, 1]) { box(H, 0.1, 0.22, 1.2, darkM, sx * TX, 0.7, ZF - 0.2); box(H, 0.1, 0.22, 1.2, darkM, sx * TX, 0.7, ZR + 0.2); }
        // the turret: brass drum and dome on a race ring, riveted, a red band, the gun in its mantlet
        const tur = new T.Group(); tur.position.set(0, 2.25, 0.25); tur.userData.dyn = true; g.add(tur);
        cyl(tur, 1.38, 1.42, 0.14, darkM, 0, 0.07, 0, 0, 0, 0, 30);
        cyl(tur, 1.16, 1.3, 0.78, brassM, 0, 0.53, 0, 0, 0, 0, 30);
        ball(tur, 1.16, brassM, 0, 0.92, 0, 1, 0.48, 1, 26).geometry = new T.SphereGeometry(1.16, 26, 10, 0, Math.PI * 2, 0, Math.PI / 2);
        cyl(tur, 1.265, 1.275, 0.16, plateM, 0, 0.4, 0, 0, 0, 0, 30);
        rivets(tur, row(18, (_, q) => [Math.cos(q * Math.PI / 9) * 1.3, 0.16, Math.sin(q * Math.PI / 9) * 1.3]).concat(row(18, (_, q) => [Math.cos(q * Math.PI / 9 + 0.17) * 1.17, 0.86, Math.sin(q * Math.PI / 9 + 0.17) * 1.17])), darkM);
        for (const sx of [-1, 1]) { part(tur, emblem, plateM, sx * 1.29, 0.62, -0.1, 0, sx * Math.PI / 2, 0); box(tur, 0.04, 0.06, 0.4, slitM, sx * 0.9, 0.78, 0.82, 0, sx * -0.75, 0); }
        box(tur, 1.0, 0.64, 0.5, darkM, 0, 0.55, 1.18);
        cyl(tur, 0.22, 0.22, 1.0, ironE, 0, 0.55, 1.8, Math.PI / 2, 0, 0, 16);
        cyl(tur, 0.13, 0.16, 3.4, ironE, 0, 0.55, 3.4, Math.PI / 2, 0, 0, 16);
        for (const z of [2.6, 3.7]) ring(tur, 0.165, 0.03, brassM, 0, 0.55, z, 0, 0, 16);
        box(tur, 0.42, 0.38, 0.62, darkM, 0, 0.55, 5.35); box(tur, 0.46, 0.24, 0.1, blackM, 0, 0.55, 5.3);
        cyl(tur, 0.42, 0.45, 0.14, darkM, -0.4, 1.42, -0.35, 0, 0, 0, 18); ball(tur, 0.08, brassM, -0.4, 1.52, -0.1);
        box(tur, 0.16, 0.34, 0.16, darkM, 0.5, 1.5, 0.3); box(tur, 0.12, 0.06, 0.02, slitM, 0.5, 1.6, 0.39);
        flatten(H); flatten(tur);
        // tracks and wheels move, drawn instanced
        const links = IM(linkGeo, NL * 2, g), wheels = IM(wheelGeo, ROAD.length * 2, g), sprs = IM(sprGeo, 4, g);
        const lamps = [-1, 1].map((sx) => { const s = halo(new T.Color("#ffc070").multiplyScalar(2.6), 2.6, H); s.position.set(sx * 1.5, 1.68, 3.75); s.material.opacity = 0.9; return s; });
        irons.push({ g, H, tur, links, wheels, sprs, lamps, c: LOOP - SPEED * IRON_WAIT - k * IRON_GAP, k, smoke: 0 });
      }
      const O = new T.Object3D(), lp = new Float32Array(3);
      // a point on the track loop, distance u round it from the rear end of the top run (top runs forward, the bottom back)
      function loopAt(u) {
        u = ((u % PER) + PER) % PER;
        if (u < LS) { lp[0] = ZR + u; lp[1] = YC + TR; lp[2] = 0; return lp; }
        u -= LS; if (u < Math.PI * TR) { const a = u / TR; lp[0] = ZF + TR * Math.sin(a); lp[1] = YC + TR * Math.cos(a); lp[2] = a; return lp; }
        u -= Math.PI * TR; if (u < LS) { lp[0] = ZF - u; lp[1] = YC - TR; lp[2] = Math.PI; return lp; }
        u -= LS; const a = u / TR; lp[0] = ZR - TR * Math.sin(a); lp[1] = YC - TR * Math.cos(a); lp[2] = Math.PI + a; return lp;
      }
      var ironsMove = (t, d, dt) => {
        for (const I of irons) {
          const s = (((I.c + d - D0) % LOOP) + LOOP) % LOOP;
          I.g.visible = s < L - 2;
          if (!I.g.visible) continue;
          const p = at(s); I.g.position.set(p.x, 0, p.z); I.g.rotation.y = Math.atan2(p.tx, p.tz);
          I.H.position.y = 0.012 * Math.sin(t * 31 + I.k);                                                   // the engine's shudder
          I.tur.position.y = 2.25 + I.H.position.y; I.tur.rotation.y = 0.28 * Math.sin(t * 0.11 + I.k * 1.9);
          let n = 0;
          for (const sx of [-1, 1]) for (let q = 0; q < NL; q++) {
            const P3 = loopAt(q * STEP + d); O.position.set(sx * TX, P3[1], P3[0]); O.rotation.set(P3[2], 0, 0); O.updateMatrix(); I.links.setMatrixAt(n++, O.matrix);
          }
          n = 0; for (const sx of [-1, 1]) for (const z of ROAD) { O.position.set(sx * TX, 0.56, z); O.rotation.set(d / 0.43, 0, 0); O.updateMatrix(); I.wheels.setMatrixAt(n++, O.matrix); }
          n = 0; for (const sx of [-1, 1]) for (const z of [ZF, ZR]) { O.position.set(sx * TX, YC, z); O.rotation.set(d / 0.5, 0, 0); O.updateMatrix(); I.sprs.setMatrixAt(n++, O.matrix); }
          I.links.instanceMatrix.needsUpdate = I.wheels.instanceMatrix.needsUpdate = I.sprs.instanceMatrix.needsUpdate = true;
          // coal smoke from the twin stacks
          if (dt > 0 && !reduce) for (I.smoke += dt * 3; I.smoke >= 1; I.smoke--) {
            const sx = R() < 0.5 ? -1 : 1; I.g.updateMatrixWorld(); const q = I.g.localToWorld(tmpV.set(sx * 1.15, 3.75, -2.5));
            smoke.emit(q.x, q.y, q.z, rand(-0.3, 0.3), rand(1.5, 2.4), rand(-0.3, 0.3), rand(5, 8), 0.5, 4.5, 0.45, new T.Color("#2a2622"), 0.2);
          }
        }
      };
      irons.move = ironsMove;
    }

    // ================= the camp beside the road =================
    // Small groups where the regiments stood: a supply depot, the mortars' ammunition, two gyrocopters down on the grass,
    // an observation aerostat on its tether and a pair of parked steam walkers, a few men standing about each (CAMP and
    // their posts are set with the legion above).
    canvasM.side = T.DoubleSide;
    const campDyn = [];
    function spokeWheel(g, x, y, z, r, n = 10) {
      const w = new T.Group(); w.position.set(x, y, z); g.add(w);
      ring(w, r, r * 0.09, ironE, 0, 0, 0, 0, Math.PI / 2, 30); ring(w, r * 0.9, r * 0.05, woodD, 0, 0, 0, 0, Math.PI / 2, 26);
      cyl(w, r * 0.2, r * 0.2, r * 0.45, brassM, 0, 0, 0, 0, 0, Math.PI / 2, 12);
      for (let i = 0; i < n; i++) box(w, 0.07, r * 1.8, 0.07, woodD, 0, 0, 0, (i / n) * Math.PI, 0, 0);
      return w;
    }
    function gyrocopter(c, spin) {
      const g = placed(c);
      for (const sx of [-1, 1]) {                                                                              // skids and struts
        rod(g, [sx * 0.95, 0.1, -1.6], [sx * 0.95, 0.1, 1.6], 0.06, ironE); rod(g, [sx * 0.95, 0.1, 1.6], [sx * 0.95, 0.32, 2.0], 0.06, ironE);
        for (const z of [-0.9, 0.9]) rod(g, [sx * 0.95, 0.1, z], [sx * 0.42, 0.95, z * 0.8], 0.045, ironE);
      }
      ball(g, 1.0, brassM, 0, 1.55, 0.2, 0.95, 0.88, 1.7, 24);                                                 // the brass fuselage, a red band round it
      ball(g, 1.0, plateM, 0, 1.55, 0.2, 0.965, 0.895, 0.45, 24);
      ball(g, 0.72, glassM, 0, 1.72, 1.25, 1, 0.86, 1, 18);                                                   // the glazed nose and its frame
      ring(g, 0.72, 0.03, brassM, 0, 1.72, 1.25, 0, 0, 24); ring(g, 0.72, 0.03, brassM, 0, 1.72, 1.25, 0, Math.PI / 2, 24);
      g.updateMatrixWorld(true); { const p = toWorld(g, 0, 1.55, 1.2); glow(p.x, p.y, p.z, 0.6, new T.Color("#ffb060").multiplyScalar(1.6), 0.6, 0.2); }
      cyl(g, 0.11, 0.3, 3.7, brassM, 0, 1.75, -2.95, -Math.PI / 2, 0, 0, 14); cyl(g, 0.21, 0.24, 0.5, plateM, 0, 1.75, -2.3, -Math.PI / 2, 0, 0, 14);
      slab(g, [[0, 0], [-0.8, 0], [-1.25, 1.15], [-0.85, 1.15]], 0.07, plateM, 0, 1.78, -4.3);                   // tail fin
      slab(g, [[0, 0], [-0.7, 0], [-0.9, 0.06], [-0.2, 0.06]], 1.6, brassM, 0, 1.72, -4.2);                       // tailplane
      cyl(g, 0.08, 0.08, 0.3, ironE, 0.18, 2.25, -4.75, 0, 0, Math.PI / 2, 8);
      for (const a of [0, Math.PI]) box(g, 0.03, 1.1, 0.12, woodD, 0.33, 2.25, -4.75, a + 0.4, 0, 0);
      cyl(g, 0.36, 0.36, 1.15, copperM, 0, 2.3, -0.85, Math.PI / 2, 0, 0, 16);                                 // the engine behind the cabin
      for (const z of [-1.2, -0.85, -0.5]) ring(g, 0.37, 0.03, ironE, 0, 2.3, z, 0, 0, 16);
      rod(g, [0.3, 2.4, -1.4], [0.45, 2.9, -1.7], 0.06, ironE);
      cyl(g, 0.09, 0.14, 0.95, ironE, 0, 2.75, 0.05, 0, 0, 0, 10);                                              // the rotor mast
      for (const sx of [-0.12, 0, 0.12]) cyl(g, 0.04, 0.04, 0.9, darkM, sx, 0.95, 1.55, Math.PI / 2, 0, 0, 6); // a gatling under the nose
      const rot = new T.Group(); rot.position.set(0, 3.25, 0.05); rot.userData.dyn = true; g.add(rot);
      cyl(rot, 0.26, 0.26, 0.2, brassM, 0, 0, 0, 0, 0, 0, 14);
      for (let i = 0; i < 3; i++) {                                                                            // three long blades, drooping at rest
        const a = (i / 3) * Math.PI * 2 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
        beam(rot, [ca * 0.2, 0, sa * 0.2], [ca * 4.6, -0.42, sa * 4.6], 0.32, 0.04, woodD).rotateY(0);
        box(rot, 0.34, 0.05, 0.3, brassM, ca * 4.5, -0.41, sa * 4.5, 0, -a, 0);
      }
      flatten(rot); flatten(g);
      if (spin) campDyn.push((t) => { rot.rotation.y = t * spin; });
      return g;
    }
    function steamWalker(c, seed) {
      // hull and legs are kept apart (each a dyn group) so the walker can idle: the hull scans and breathes on its hips,
      // and now and then it turns where it stands, lifting one foot and then the other
      const g = placed(c), hull = new T.Group(); hull.userData.dyn = true; g.add(hull);
      const legs = [];
      for (const sx of [-1, 1]) {
        const x = sx * 0.85, H = [x, 2.25, 0], rel = (p) => [p[0] - H[0], p[1] - H[1], p[2] - H[2]];
        const leg = new T.Group(); leg.userData.dyn = true; leg.position.set(...H); g.add(leg); legs.push(leg);
        const knee = rel([x * 1.12, 1.25, 0.5]), ank = rel([x * 1.18, 0.38, -0.05]), a = ank;
        cyl(hull, 0.3, 0.3, 0.45, brassM, x, 2.25, 0, 0, 0, Math.PI / 2, 14);
        beam(leg, [0, 0, 0], knee, 0.34, 0.42, darkM); cyl(leg, 0.24, 0.24, 0.5, brassM, ...knee, 0, 0, Math.PI / 2, 12); beam(leg, knee, ank, 0.28, 0.36, darkM);
        rod(leg, rel([x * 0.7, 2.0, 0.4]), [knee[0], knee[1] - 0.3, knee[2] - 0.12], 0.05, brassM);
        box(leg, 0.7, 0.24, 1.15, darkM, a[0], a[1] - 0.24, a[2] + 0.2); box(leg, 0.5, 0.08, 0.7, plateM, a[0], a[1] - 0.08, a[2] + 0.17);
        for (const k of [-1, 1]) beam(leg, [a[0] + k * 0.2, a[1] - 0.22, a[2] + 0.65], [a[0] + k * 0.3, a[1] - 0.33, a[2] + 1.1], 0.14, 0.1, ironE);
        flatten(leg);
      }
      ball(hull, 1.15, copperM, 0, 3.0, 0, 1, 0.95, 1, 26);                                                      // the copper hull, a red band and rivets round it
      ring(hull, 1.13, 0.13, plateM, 0, 3.0, 0, Math.PI / 2, 0, 32);
      rivets(hull, row(16, (_, i) => [Math.cos(i * Math.PI / 8) * 1.22, 3.2, Math.sin(i * Math.PI / 8) * 1.22]));
      ball(hull, 0.42, glassM, 0, 3.2, 0.92, 1, 0.8, 0.55, 16); ring(hull, 0.42, 0.05, brassM, 0, 3.2, 1.08, 0, 0, 18);
      part(hull, new T.CircleGeometry(0.12, 10), slitM, 0, 3.05, 1.13);
      for (const sx of [-1, 1]) {                                                                              // twin autocannons
        box(hull, 0.42, 0.5, 0.8, copperM, sx * 1.2, 2.9, 0.25); cyl(hull, 0.09, 0.11, 1.9, ironE, sx * 1.2, 2.9, 1.5, Math.PI / 2, 0, 0, 10);
        cyl(hull, 0.14, 0.14, 0.3, darkM, sx * 1.2, 2.9, 2.45, Math.PI / 2, 0, 0, 10); box(hull, 0.12, 0.25, 0.2, brassM, sx * 1.2, 2.55, 0.1);
      }
      cyl(hull, 0.16, 0.2, 1.3, ironE, -0.3, 4.15, -0.75, -0.25, 0, 0, 10); cyl(hull, 0.27, 0.17, 0.2, darkM, -0.3, 4.8, -0.92, -0.25, 0, 0, 10);
      cyl(hull, 0.32, 0.35, 0.12, darkM, 0.25, 4.07, -0.1, 0, 0, 0, 14);
      flatten(hull); flatten(g);
      // one turn every P seconds: two steps of STEP seconds, the yaw walking round a short list of headings
      const h0 = c.h, P = 13 + seed * 5, STEP = 1.1, YAW = [0, 0.45, 0.15, -0.35], ph = seed * 7;
      let lastStep = -1;
      campDyn.push((t) => {
        const u = (t + ph) / P, k = Math.floor(u), f = (u - k) * P, from = YAW[(k + 3) % 4], to = YAW[k % 4];
        let yaw = to, lift = 0, side = 0;
        if (f < 2 * STEP) { side = f < STEP ? 0 : 1; const q = (f % STEP) / STEP; lift = Math.sin(Math.PI * q); yaw = from + (to - from) * ((side + q * q * (3 - 2 * q)) / 2); }
        g.rotation.y = h0 + yaw;
        legs.forEach((L, n) => { const up = n === side ? lift : 0; L.position.y = 2.25 + 0.32 * up; L.rotation.x = -0.3 * up; });
        // the hull leans over the planted foot as the other lifts, and scans slowly from side to side between turns
        hull.rotation.z = (side ? 0.045 : -0.045) * lift; hull.position.y = -0.07 * lift + 0.02 * Math.sin(t * 1.3 + ph);
        hull.rotation.y = 0.28 * Math.sin(t * 0.21 + ph) * Math.min(1, Math.abs(f - STEP * 2) / 2);
        const stepN = k * 2 + side;
        if (lift > 0.9 && stepN !== lastStep && !reduce) { lastStep = stepN; g.updateMatrixWorld(true); const pp = toWorld(hull, -0.3, 4.95, -1.0); for (let n = 0; n < 3; n++) smoke.emit(pp.x, pp.y, pp.z, rand(-0.3, 0.3), rand(1.2, 2), rand(-0.3, 0.3), rand(2, 3), 0.4, 1.6, 0.35, new T.Color("#d8d4cc"), 0.6); }
      });
      return g;
    }
    function lorry(c) {
      // a steam traction lorry: boiler and stack in front, the driver's open cab, a bed of crates under a tarp
      const g = placed(c);
      box(g, 1.7, 0.25, 6.0, darkM, 0, 0.95, 0);
      for (const sx of [-1, 1]) { spokeWheel(g, sx * 1.05, 0.58, 2.1, 0.58, 8); spokeWheel(g, sx * 1.2, 0.88, -1.7, 0.88, 12); }
      cyl(g, 0.16, 0.16, 2.6, ironE, 0, 0.88, -1.7, 0, 0, Math.PI / 2, 8);
      cyl(g, 0.62, 0.62, 2.3, hullM, 0, 1.75, 1.8, Math.PI / 2, 0, 0, 22); cyl(g, 0.66, 0.66, 0.5, darkM, 0, 1.75, 3.0, Math.PI / 2, 0, 0, 22);
      for (const z of [1.1, 1.8, 2.5]) ring(g, 0.64, 0.035, brassM, 0, 1.75, z, 0, 0, 24);
      cyl(g, 0.16, 0.2, 1.6, ironE, 0, 3.0, 2.85, 0, 0, 0, 12); cyl(g, 0.3, 0.17, 0.3, darkM, 0, 3.9, 2.85, 0, 0, 0, 12);
      cyl(g, 0.08, 0.08, 0.35, brassM, 0, 2.5, 1.5, 0, 0, 0, 8); part(g, new T.CircleGeometry(0.11, 12), gaugeM, 0, 2.0, 0.55, 0, 0, 0);
      box(g, 0.5, 0.25, 0.12, fireM, 0, 1.25, 0.52);
      box(g, 2.0, 0.08, 1.5, darkM, 0, 3.05, 0.2); for (const sx of [-1, 1]) for (const z of [-0.45, 0.85]) cyl(g, 0.04, 0.04, 1.95, ironE, sx * 0.9, 2.05, z, 0, 0, 0, 6);
      box(g, 1.0, 0.12, 0.5, woodD, 0, 1.55, -0.1); box(g, 1.0, 0.6, 0.08, woodD, 0, 1.85, -0.35); cyl(g, 0.22, 0.22, 0.04, brassM, 0, 2.0, 0.45, 0.9, 0, 0, 14);
      box(g, 2.3, 0.14, 3.1, woodM, 0, 1.15, -1.65); for (const sx of [-1, 1]) box(g, 0.08, 0.45, 3.1, woodD, sx * 1.12, 1.42, -1.65);
      box(g, 2.3, 0.45, 0.08, woodD, 0, 1.42, -3.2);
      crate(g, 0, 1.22, -1.0, 1.9, 0.8, 1.0); crate(g, 0, 1.22, -2.35, 1.9, 0.8, 1.1, 0.04);
      part(g, new T.CylinderGeometry(1.08, 1.08, 2.9, 18, 1, true, -Math.PI / 2, Math.PI), canvasM, 0, 1.4, -1.65, -Math.PI / 2, 0, 0);
      for (const z of [-2.9, -1.65, -0.4]) ring(g, 1.1, 0.03, woodD, 0, 1.4, z, 0, 0, 24).scale.set(1, 1, 1);
      lampAt(g, -0.95, 2.6, 0.9, 1.4, 2.2); box(g, 0.2, 0.28, 0.2, brassM, -0.95, 2.6, 0.9);
      flatten(g);
      return g;
    }
    function tent(g, x, z, ry) {
      const t = new T.Group(); t.position.set(x, 0, z); t.rotation.y = ry; g.add(t);
      slab(t, [[-1.8, 0], [1.8, 0], [0.05, 2.3], [-0.05, 2.3]], 3.6, canvasM, 0, 0, 0);
      slab(t, [[-0.6, 0], [0.6, 0], [0, 1.6]], 0.04, blackM, 1.81, 0, 0);
      for (const sx of [-1, 1]) cyl(t, 0.04, 0.04, 2.5, woodD, sx * 1.86, 1.25, 0, 0, 0, 0, 6);
      box(t, 3.9, 0.06, 0.06, woodD, 0, 2.32, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(t, [sx * 1.86, 2.3, 0], [sx * 3.0, 0, sz * 1.2], 0.012, woodD, 4);
      lampAt(t, 2.0, 1.2, 0.5, 1.3, 1.8);
      return t;
    }
    function aerostat(c) {
      // the winch wagon on the ground, the balloon riding its tether sixteen metres up and swaying
      const g = placed(c);
      box(g, 2.2, 0.2, 3.4, woodM, 0, 0.95, 0); for (const sx of [-1, 1]) for (const z of [-1.1, 1.1]) spokeWheel(g, sx * 1.25, 0.62, z, 0.62, 10);
      cyl(g, 0.5, 0.5, 1.4, ironE, 0, 1.6, 0.6, 0, 0, Math.PI / 2, 18); for (const sx of [-1, 1]) cyl(g, 0.7, 0.7, 0.08, darkM, sx * 0.72, 1.6, 0.6, 0, 0, Math.PI / 2, 18);
      for (const sx of [-1, 1]) box(g, 0.12, 0.9, 0.5, darkM, sx * 0.85, 1.5, 0.6);
      cyl(g, 0.45, 0.45, 1.2, copperM, 0.3, 1.7, -0.9, 0, 0, 0, 16); cyl(g, 0.1, 0.12, 1.3, ironE, 0.3, 2.9, -0.9, 0, 0, 0, 8);
      rod(g, [0.85, 1.6, 0.6], [1.15, 1.95, 0.6], 0.04, brassM);
      g.updateMatrixWorld(true);
      const ch = toWorld(g, 0.3, 3.6, -0.9); emitters.push([ch.x, ch.y, ch.z, 1.2, (px, py, pz) => smoke.emit(px, py, pz, rand(-0.2, 0.2), rand(1.2, 1.8), rand(-0.2, 0.2), rand(4, 6), 0.4, 3.5, 0.45, new T.Color("#2c2723"), 0.2)]);
      const B = new T.Group(); B.position.set(0, 1.6, 0.6); B.userData.dyn = true; g.add(B);
      const gores = tex(512, 64, null, (x2) => {
        x2.fillStyle = "#cbb894"; x2.fillRect(0, 0, 512, 64);
        for (let i = 0; i < 12; i++) { if (i % 3 === 0) { x2.fillStyle = "#8a2a20"; x2.fillRect(i * 512 / 12, 0, 512 / 12, 64); } x2.fillStyle = "rgba(40,28,16,.35)"; x2.fillRect(i * 512 / 12, 0, 2, 64); }
      });
      const envM = new T.MeshStandardMaterial({ map: gores, roughness: 0.85, metalness: 0 }); envM.userData.lamps = true;
      const env = shadowed(new T.Mesh(new T.SphereGeometry(1, 32, 18).rotateX(Math.PI / 2), envM)); env.scale.set(3.3, 3.3, 6.8); env.position.set(0, 15.5, 0); B.add(env);
      for (const z of [-4.5, -1.5, 1.5, 4.5]) { const r = 3.32 * Math.sqrt(1 - (z / 6.8) ** 2); ring(B, r, 0.03, woodD, 0, 15.5, z, 0, 0, 32); }
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4, f = slab(B, [[0, 0], [-2.4, 0], [-2.9, 2.0], [-1.4, 2.0]], 0.08, envM, 0, 0, 0); f.position.set(0, 15.5, -5.4); f.rotation.set(0, 0, a); f.geometry.translate(0, 1.2, 0); }
      box(B, 1.3, 0.8, 1.3, woodM, 0, 9.6, 0.3); box(B, 1.4, 0.08, 1.4, woodD, 0, 10.02, 0.3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(B, [sx * 0.65, 10.0, 0.3 + sz * 0.65], [sx * 1.6, 13.0, sz * 2.2], 0.015, woodD, 4);
      rod(B, [0, 0, 0], [0, 9.2, 0.3], 0.03, ironE, 4);
      const red = halo(new T.Color("#ff4a2a").multiplyScalar(2.4), 1.6, B); red.position.set(0, 9.2, 0.3); red.material.opacity = 0.9;
      const amb = halo(new T.Color("#ffb060").multiplyScalar(2.4), 1.4, B); amb.position.set(0.7, 9.9, 0.3); amb.material.opacity = 0.8;
      flatten(B); flatten(g);
      campDyn.push((t) => { B.rotation.z = 0.06 * Math.sin(t * 0.31) + 0.02 * Math.sin(t * 0.93); B.rotation.x = 0.05 * Math.sin(t * 0.23 + 1) + 0.015 * Math.sin(t * 0.71); B.rotation.y = 0.3 * Math.sin(t * 0.045); B.position.y = 1.6 + 0.04 * Math.sin(t * 0.4); });
      return g;
    }
    const off = (c, lx, lz, dh = 0) => { const cs = Math.cos(c.h), sn = Math.sin(c.h); return { x: c.x + cs * lx + sn * lz, z: c.z - sn * lx + cs * lz, h: c.h + dh }; };
    {
      // the supply depot, right of the road near the gate
      const D = placed(CAMP.depot);
      tent(D, 5.5, -3.5, 0.15); lorry(off(CAMP.depot, -1.2, 5.5, 0.08));
      crate(D, -2.6, 0, -3.0, 1.2, 0.9, 1.0, 0.1); crate(D, -1.3, 0, -3.2, 1.1, 0.9, 1.0, -0.05); crate(D, -2.0, 0.9, -3.1, 1.1, 0.8, 0.9, 0.3);
      crate(D, -2.4, 0, -4.6, 1.0, 0.7, 0.8, 0.5); sacks(D, 1.4, -6.2, 5, 0.3); sacks(D, 2.6, -5.0, 3, 1.2);
      for (const [x, z] of [[3.0, 3.6], [3.7, 4.2], [3.2, 4.8], [2.5, 4.2]]) barrel(D, x, 0, z, 0, R() * 3);
      barrel(D, 4.2, 0.3, 2.6, 1, 0.4); barrel(D, 3.2, 0.95, 4.2, 0, 1);
      lampPost(D, -3.4, 1.0);
      flatten(D);
      // the mortars' ammunition, between the second and third gun
      const A = placed(CAMP.ammo);
      shells(A, -1.5, -1.5, 5, 3, 0.1); shells(A, 1.2, -2.2, 4, 3, -0.2); shells(A, 0.0, 1.6, 5, 2, 0.05);
      crate(A, 2.6, 0, 1.0, 1.2, 0.8, 0.9, 0.3); crate(A, 2.5, 0.8, 1.0, 1.0, 0.7, 0.8, 0.1); crate(A, 3.4, 0, -0.4, 1.0, 0.8, 0.9, -0.2);
      box(A, 2.4, 1.0, 1.4, canvasM, -2.6, 0.5, 2.4, 0, 0.2, 0);
      lampPost(A, -0.6, 3.8);
      flatten(A);
      // two gyrocopters down on the grass left of the road, one turning its rotor over, fuel and tools beside them
      gyrocopter(off(CAMP.gyroA, 0, 0, 0.9)); gyrocopter(off(CAMP.gyroB, 0, 0, 0.5), 1.4);
      const G = placed(CAMP.gyroA);
      for (const [x, z] of [[-3.6, -2.6], [-4.2, -2.0], [-3.9, -3.3]]) barrel(G, x, 0, z, 0, R() * 3, darkM);
      barrel(G, -4.6, 0.3, -0.8, 1, 0.2, darkM); crate(G, 2.8, 0, -3.6, 1.0, 0.6, 0.7, 0.4);
      flatten(G);
      const G2 = placed(CAMP.gyroB); crate(G2, 3.8, 0, 2.0, 1.1, 0.7, 0.8, -0.3); barrel(G2, 3.5, 0, 3.2, 0, 0, darkM); barrel(G2, 4.2, 0, 3.4, 0, 1, darkM); flatten(G2);
      // the observation aerostat
      aerostat(off(CAMP.balloon, 0, 0, 1.3));
      // two steam walkers parked on the grass, nearest the camera, crates of autocannon rounds by them
      steamWalker(off(CAMP.walkA, 0, 0, -0.5), 0.2); steamWalker(off(CAMP.walkB, 0.5, -1.0, -0.15), 0.75);
      const W2 = placed(CAMP.walkA);
      crate(W2, 2.6, 0, -2.2, 1.0, 0.6, 0.7, 0.2); crate(W2, 2.7, 0.6, -2.2, 0.9, 0.5, 0.6, -0.1); crate(W2, 3.4, 0, -1.1, 0.9, 0.6, 0.7, 0.6);
      sacks(W2, -2.8, 3.4, 4, 0.8); lampPost(W2, 3.6, 1.8);
      flatten(W2);
    }

    // ================= the works behind the city: war machines being built round the foot of the mountain =================
    // Seen through the fog and kept plain: factory chimneys with fire at the top, long sheds with lit windows, gantry
    // cranes slowly swinging, a Landship hull half-plated in its slipway with welders' sparks, and an airship's ribs in a
    // mooring frame. Lights carry the impression; the shapes are only silhouettes at this distance.
    {
      const sootM = new T.MeshStandardMaterial({ color: "#2a231e", roughness: 0.95, metalness: 0.1 }), frameM = new T.MeshStandardMaterial({ color: "#1d1a17", roughness: 0.8, metalness: 0.5 });
      const brickM = new T.MeshStandardMaterial({ color: "#3a2820", roughness: 1, metalness: 0 });
      const FIRE = new T.Color("#ff6a20").multiplyScalar(2.2), WIN = new T.Color("#ffb060").multiplyScalar(1.8), ARC = new T.Color("#bfe4ff").multiplyScalar(3);
      const W = (g, x, y, z) => toWorld(g, x, y, z);
      const chimney = (x, z, h, r) => {
        const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
        cyl(g, r * 0.7, r, h, brickM, 0, h / 2, 0, 0, 0, 0, 12);
        for (const k of [0.3, 0.6, 0.9]) cyl(g, r * (1 - 0.3 * k) + 0.25, r * (1 - 0.3 * k) + 0.25, 1.2, frameM, 0, h * k, 0, 0, 0, 0, 12);
        cyl(g, r * 0.85, r * 0.75, 2.5, frameM, 0, h + 1, 0, 0, 0, 0, 12);
        flatten(g);
        glow(x, h + 2.5, z, r * 4, FIRE, 0.7, 0.35);
        emitters.push([x, h + 3, z, 1.1, (px, py, pz) => smoke.emit(px + rand(-1, 1), py, pz + rand(-1, 1), rand(1, 2.5), rand(3, 5), rand(-0.5, 0.5), rand(12, 18), r * 2, r * 9, 0.5, new T.Color("#1e1a17"), 0.3)]);
      };
      const shed = (x, z, w, d, h, ry) => {
        const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
        box(g, w, h, d, sootM, 0, h / 2, 0);
        for (let k = 0; k < Math.floor(w / 8); k++) slab(g, [[-3.8, 0], [3.8, 0], [3.8, 5]], d, sootM, -w / 2 + 4 + k * 8, h, 0, Math.PI / 2);   // sawtooth roof
        g.updateMatrixWorld(true);
        for (let k = 0; k < w / 5 - 1; k++) { const p = W(g, -w / 2 + 5 + k * 5, h * 0.6, d / 2 + 0.3); glow(p.x, p.y, p.z, 2.2, WIN, 0.55, 0.2); }
        const door = W(g, w * 0.25, h * 0.3, d / 2 + 0.5); glow(door.x, door.y, door.z, h * 0.9, FIRE, 0.6, 0.4);
        flatten(g);
      };
      const cranes = [];
      const crane = (x, z, h, jib, a0) => {
        const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(g, 0.5, h, 0.5, frameM, sx * 1.4, h / 2, sz * 1.4);
        for (let y = 5; y < h; y += 5) { for (const [a, b] of [[[-1.4, -1.4], [1.4, -1.4]], [[1.4, -1.4], [1.4, 1.4]], [[1.4, 1.4], [-1.4, 1.4]], [[-1.4, 1.4], [-1.4, -1.4]]]) beam(g, [a[0], y - 5, a[1]], [b[0], y, b[1]], 0.25, 0.25, frameM); }
        flatten(g);
        const J = new T.Group(); J.userData.dyn = true; J.position.set(0, h, 0); J.rotation.y = a0; g.add(J);
        box(J, 2.2, 2.0, jib, frameM, 0, 1, jib / 2 - 6); box(J, 2.6, 2.4, 3, sootM, 0, 1.2, -7);
        const hook = new T.Group(); hook.position.set(0, 0, jib * 0.7); J.add(hook);
        const cable = cyl(hook, 0.08, 0.08, 1, frameM, 0, -0.5, 0, 0, 0, 0, 4); box(hook, 1.6, 1.0, 1.6, frameM, 0, -1, 0);
        const lamp = halo(RED.clone(), 5, J); lamp.position.set(0, 2.5, jib - 6); lamp.material.opacity = 0.9;
        glow(x, h + 3, z, 4, RED, 0.9, 0.5);
        cranes.push({ J, hook, cable, a0, h, ph: R() * 9 });
      };
      const sparkAt = [];
      const hull = (x, z, ry) => {
        // a Landship on its slipway: the lower hull plated, the upper frames still bare ribs, scaffold towers each side
        const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
        box(g, 60, 2, 26, frameM, 0, 1, 0);                                                     // the slipway bed
        box(g, 46, 9, 18, sootM, 0, 6.5, 0);                                                    // plated lower hull
        beam(g, [23, 2, 0], [31, 11, 0], 18, 1.2, sootM);                                        // the bow, raked
        for (let k = 0; k < 9; k++) { const xx = -20 + k * 5; for (const sz of [-1, 1]) beam(g, [xx, 11, sz * 8.5], [xx, 17, sz * 6], 0.6, 0.6, frameM); box(g, 0.6, 0.6, 12.6, frameM, xx, 17, 0); }
        box(g, 42, 0.6, 0.6, frameM, 0, 17, 6); box(g, 42, 0.6, 0.6, frameM, 0, 17, -6);
        for (const sz of [-1, 1]) for (let k = 0; k < 5; k++) { const xx = -20 + k * 10; for (const sx of [-1, 1]) box(g, 0.5, 22, 0.5, frameM, xx + sx * 2, 11, sz * 12); for (let y = 6; y < 22; y += 5) box(g, 4.6, 0.3, 2.2, frameM, xx, y, sz * 12); }
        flatten(g);
        g.updateMatrixWorld(true);
        for (let k = 0; k < 6; k++) { const p = W(g, -18 + k * 7.5, 11 + (k % 3) * 2, (k % 2 ? 1 : -1) * 8); sparkAt.push(p); }
        for (const [xx, zz] of [[-24, 13], [24, -13], [0, 14]]) { const p = W(g, xx, 20, zz); glow(p.x, p.y, p.z, 4, WIN, 0.8, 0.3); }
      };
      const skeleton = (x, z, ry) => {
        // an airship's ribs in a mooring frame, the first third skinned
        const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
        const Y = 34, L2 = 40, RR = 12;
        for (let k = -8; k <= 8; k++) { const zz = (k / 8) * L2, r = RR * Math.sqrt(Math.max(0.02, 1 - (zz / (L2 + 2)) ** 2)); ring(g, r, 0.35, frameM, 0, Y, zz, 0, 0, 24); }
        for (let a = 0; a < 8; a++) { const ca = Math.cos((a / 8) * Math.PI * 2), sa = Math.sin((a / 8) * Math.PI * 2); for (let k = -8; k < 8; k++) { const z0 = (k / 8) * L2, z1 = ((k + 1) / 8) * L2, r0 = RR * Math.sqrt(Math.max(0.02, 1 - (z0 / (L2 + 2)) ** 2)), r1 = RR * Math.sqrt(Math.max(0.02, 1 - (z1 / (L2 + 2)) ** 2)); beam(g, [ca * r0, Y + sa * r0, z0], [ca * r1, Y + sa * r1, z1], 0.3, 0.3, frameM); } }
        const skin = new T.Mesh(new T.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.35).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: "#6e6352", roughness: 0.9, side: T.DoubleSide }));
        skin.scale.set(RR + 0.3, RR + 0.3, L2 + 2.3); skin.position.set(0, Y, 0); shadowed(skin); g.add(skin);
        for (const zz of [-L2 * 0.75, 0, L2 * 0.75]) { for (const sx of [-1, 1]) box(g, 1.2, Y + 16, 1.2, frameM, sx * (RR + 5), (Y + 16) / 2, zz); box(g, 2 * RR + 12, 1.4, 1.4, frameM, 0, Y + 16, zz); rod(g, [0, Y + 16, zz], [0, Y + RR, zz], 0.15, frameM, 4); }
        flatten(g);
        g.updateMatrixWorld(true);
        for (const zz of [-L2 * 0.75, 0, L2 * 0.75]) { const p = W(g, 0, Y + 16, zz); glow(p.x, p.y, p.z, 3.5, WIN, 0.8, 0.3); }
        const q = W(g, RR + 5, 6, 0); glow(q.x, q.y, q.z, 6, FIRE, 0.5, 0.4);
      };
      // left of the citadel: sheds, chimneys, the airship frame, cranes
      for (const [x, z, h, r] of [[-232, -300, 82, 3.6], [-205, -322, 70, 3.2], [-286, -280, 92, 4], [-95, -240, 96, 4], [-360, -330, 74, 3.4]]) chimney(x, z, h, r);
      shed(-250, -228, 72, 20, 14, 0.12); shed(-190, -268, 48, 18, 12, -0.08); shed(-330, -290, 56, 18, 13, 0.2);
      skeleton(-300, -175, 1.45);
      crane(-168, -240, 58, 34, 0.6); crane(-232, -185, 64, 38, 2.4);
      // right of it: the Landship slipway, more chimneys, sheds and cranes
      for (const [x, z, h, r] of [[232, -332, 86, 3.8], [262, -312, 72, 3.2], [306, -352, 94, 4.2], [112, -228, 90, 3.8], [356, -300, 70, 3.2]]) chimney(x, z, h, r);
      hull(220, -236, -0.18);
      shed(312, -196, 60, 20, 14, -0.15); shed(170, -305, 52, 18, 12, 0.05);
      crane(182, -268, 60, 36, -0.8); crane(262, -206, 66, 40, 2.0); crane(296, -258, 56, 32, 3.6);
      // welders on the hull: bursts of sparks and a blue-white arc flicker, now at one seam, now at another
      const arc = halo(ARC.clone(), 7); const arcL = [0, -50, 0, 0, 0]; let arcAt = 0, arcT = 0;
      campDyn.push((t, dt) => {
        for (const C of cranes) {
          const u = (t * 0.035 + C.ph) % 2, sw = u < 1 ? u : 2 - u;                       // swing out and back, slowly
          C.J.rotation.y = C.a0 + (sw * sw * (3 - 2 * sw) - 0.5) * 1.6;
          const L3 = 10 + 18 * (0.5 + 0.5 * Math.sin(t * 0.07 + C.ph * 2)); C.hook.position.y = -L3 + 1; C.cable.scale.y = L3; C.cable.position.y = L3 / 2 - 1;
        }
        if (!dt || reduce) return;
        arcT -= dt;
        if (arcT <= 0) { arcAt = Math.floor(R() * sparkAt.length); arcT = rand(0.6, 2.4); }
        const p = sparkAt[arcAt], on = Math.sin(t * 37) * Math.sin(t * 23) > -0.2 && arcT > 0.3;
        arc.position.copy(p); arc.material.opacity = on ? rand(0.5, 1) : 0;
        if (on && R() < dt * 30) for (let i = 0; i < 4; i++) sparks.emit(p.x, p.y, p.z, rand(-3, 3), rand(-1, 4), rand(-3, 3), rand(0.4, 0.9), 0.9, 0.2, 1, i % 2 ? AMBER : ARC);
      });
    }
    campMove = (t, dt) => { for (const f of campDyn) f(t, dt); };
    }

    // ================= airships and birds =================
    function airship(scale) {
      const g = new T.Group();
      const env = (new T.Mesh(new T.SphereGeometry(1, 28, 14), surf("plate", 6, 2, { color: "#9a8a7a" })));
      env.scale.set(4.6, 4.6, 16); g.add(env);
      for (let z = -12; z <= 12; z += 4) { const r = 4.62 * Math.sqrt(1 - (z / 16) ** 2); const t = new T.Mesh(new T.TorusGeometry(r, 0.14, 4, 32), ironMat); t.position.z = z; g.add(t); }
      const gon = new T.Mesh(new T.BoxGeometry(2.4, 1.8, 9), metal(1, 1)); gon.position.y = -6; g.add(gon);
      for (const z of [-3, 3]) { const s = new T.Mesh(new T.BoxGeometry(0.15, 2, 0.15), ironMat); s.position.set(0, -4.6, z); g.add(s); }
      for (let i = 0; i < 4; i++) { const f = new T.Mesh(new T.BoxGeometry(0.15, 4, 4.5), metal(1, 1)); f.position.z = -14; f.rotation.z = (i * Math.PI) / 2; f.position.x = Math.sin(f.rotation.z) * -2.6; f.position.y = Math.cos(f.rotation.z) * 2.6; g.add(f); }
      const prop = new T.Mesh(new T.BoxGeometry(0.25, 5.5, 0.3), ironMat); prop.position.z = -16.6; g.add(prop);
      const lamp = (x, y, z, color, size) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.position.set(x, y, z); s.scale.setScalar(size); g.add(s); };
      lamp(0, -6, 4.6, new T.Color("#ffb060").multiplyScalar(2), 3); lamp(-1.3, -6, 0, new T.Color("#ffa040").multiplyScalar(1.5), 2.2); lamp(1.3, -6, 0, new T.Color("#ffa040").multiplyScalar(1.5), 2.2);
      lamp(0, -7.2, -4, RED, 2.4);
      g.scale.setScalar(scale);
      scene.add(g);
      return { g, prop };
    }
    const ships = [Object.assign(airship(1), { cx: 10, cz: -60, rx: 190, rz: 110, y: 92, per: 170, ph: 2.2, dir: 1 }), Object.assign(airship(1.3), { cx: -140, cz: -420, rx: 280, rz: 120, y: 150, per: 260, ph: 0.4, dir: -1 })];
    const BIRDS = 26;
    const birdGeo = new T.BufferGeometry();
    birdGeo.setAttribute("position", new T.Float32BufferAttribute([0, 0, 0.4, -1.4, 0.3, -0.2, 0, 0, -0.3, 0, 0, 0.4, 1.4, 0.3, -0.2, 0, 0, -0.3], 3));
    birdGeo.computeVertexNormals();
    const birds = new T.InstancedMesh(birdGeo, new T.MeshBasicMaterial({ color: "#0c0b0a", side: T.DoubleSide }), BIRDS);
    birds.frustumCulled = false; scene.add(birds);
    const birdP = Array.from({ length: BIRDS }, () => ({ r: rand(30, 70), y: rand(80, 125), sp: rand(0.12, 0.2) * (R() < 0.5 ? 1 : -1), ph: R() * 6.28, fl: rand(7, 10) }));

    // ================= ground fog: layered noise sheets and drifting banks =================
    const fogSheets = [];
    for (const [y, a, sc, wx, wz] of [[0.9, 0.48, 0.02, 0.05, 0.012], [2.4, 0.38, 0.013, 0.035, -0.01], [5, 0.26, 0.008, 0.025, 0.008], [8.5, 0.15, 0.005, 0.018, 0.004]]) {
      const m = new T.ShaderMaterial({
        uniforms: { uTime: TIME, uAlpha: { value: a }, uScale: { value: sc }, uWind: { value: new T.Vector2(wx, wz) }, uColor: { value: new T.Color("#3c3732") }, uBlue: { value: new T.Color("#3e4a56") } },
        transparent: true, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTime, uAlpha, uScale; uniform vec2 uWind; uniform vec3 uColor, uBlue; varying vec3 vW; ${GLNOISE}
          void main(){ vec2 p = vW.xz * uScale;
            float n = fbm(p + uWind * uTime + 1.4 * fbm(p * 0.5 - uWind * uTime * 0.5));
            float a = smoothstep(0.4, 0.85, n) * uAlpha;
            float dist = distance(vW, cameraPosition);
            a *= smoothstep(10.0, 60.0, dist) * (1.0 - smoothstep(1100.0, 1900.0, dist));
            float nearSpire = exp(-dot(vW.xz, vW.xz) / 9000.0);
            gl_FragColor = vec4(mix(uColor, uBlue, nearSpire * 0.55), a); ${OUT} }`,
      });
      const s = new T.Mesh(new T.PlaneGeometry(3200, 3200).rotateX(-Math.PI / 2), m);
      s.position.set(0, y, 0); s.renderOrder = 3; scene.add(s); fogSheets.push(s);
    }
    const banks = [];
    for (let i = 0; i < 44; i++) {
      const size = rand(50, 150);
      const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: "#57524c", transparent: true, opacity: rand(0.12, 0.28), depthWrite: false }));
      s.scale.set(size * 2, size * 0.55, 1); s.position.set(rand(-420, 280), size * 0.1, rand(-200, 130)); s.renderOrder = 4; s.userData.o = s.material.opacity;
      s.userData.v = rand(1.5, 4.5); s.material.rotation = rand(-0.1, 0.1);
      scene.add(s); banks.push(s);
    }

    // ================= a lake on the left of the plain, a still sheet holding the sky and the lamps =================
    const LAKE = [[-133, 157], [-149, 112], [-130, 116], [-125, 110], [-130, 78], [-103, 92], [-79, 105], [-69, 119], [-70, 141], [-78, 172], [-84, 207], [-87, 231], [-84, 256], [-94, 235], [-113, 200]];
    const inLake = (x, z) => { let c = false; for (let i = 0, j = LAKE.length - 1; i < LAKE.length; j = i++) { const [xi, zi] = LAKE[i], [xj, zj] = LAKE[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
    {
      // a smooth, slightly wandering shoreline through the drawn outline
      const curve = new T.CatmullRomCurve3(LAKE.map(([x, z]) => new T.Vector3(x, 0, z)), true, "centripetal");
      const pts = curve.getSpacedPoints(360).slice(0, -1), n1 = noise2(128, 4, 331);
      // coves and points: stronger near the camera, where the shore is seen up close
      const outline = pts.map((p, i) => {
        const q = pts[(i + 1) % pts.length], r = pts[(i + pts.length - 1) % pts.length], tx = q.x - r.x, tz = q.z - r.z, l = Math.hypot(tx, tz) || 1;
        const w = (fbm(n1, i / 4.5, 1, 5) - 0.5) * (6 + 12 * smooth(150, 250, p.z));
        return [p.x + (tz / l) * w, p.z - (tx / l) * w, tz / l, -tx / l];
      });
      // which side is outward: the normal that leaves the polygon
      const out = inLake(outline[0][0] + outline[0][2] * 2, outline[0][1] + outline[0][3] * 2) ? -1 : 1;
      const shape = (grow) => new T.Shape(outline.map(([x, z, nx, nz]) => new T.Vector2(x + nx * grow * out, -(z + nz * grow * out))));
      const shore = new T.Mesh(new T.ShapeGeometry(shape(2.2), 1).rotateX(-Math.PI / 2), surf("dirt", 0.08, 0.08, { color: "#5e574e", metalness: 0, envMapIntensity: 0.05, polygonOffset: true, polygonOffsetFactor: -1 }));
      // a band of trodden mud beyond it, ragged and fading into the grass
      {
        const N = outline.length, n2 = noise2(128, 4, 333), widths = outline.map((_, i) => 4 + 9 * fbm(n2, i / 3.5, 2, 4));
        const band = strip(N, (u, k) => { const i = Math.round(u * N) % N, [x, z, nx, nz] = outline[i], g = k ? 2 + widths[i] : 1.5; return new T.Vector3(x + nx * g * out, 0.06, z + nz * g * out); }, N / 18, 1);
        const fade = (() => { const n3 = noise2(64, 4, 334); return tex(512, 64, (x, y, o) => { const v = y / 63; o[0] = o[1] = o[2] = 255 * smooth(1.0, 0.25 + (fbm(n3, x / 8, y / 16, 3) - 0.5) * 0.5, v); }, null, { data: true }); })();
        const mud = new T.Mesh(band, surf("dirt", N / 18, 1, { color: "#7a7066", alphaMap: fade, transparent: true, depthWrite: false, metalness: 0, envMapIntensity: 0.05, polygonOffset: true, polygonOffsetFactor: -1, side: T.DoubleSide }));
        mud.material.alphaMap.repeat.set(N / 60, 1);
        mud.receiveShadow = true; mud.renderOrder = 1; mud.material.userData.lamps = true; scene.add(mud);
      }
      const water = new T.Mesh(new T.ShapeGeometry(shape(0), 1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: "#090b0e", roughness: 0.05, metalness: 0, envMapIntensity: 2.2, polygonOffset: true, polygonOffsetFactor: -3 }));
      shore.position.y = 0.05; water.position.y = 0.12;
      water.material.userData.extra = (sh) => {
        sh.uniforms.uReflTint = REFL_TINT;
        sh.fragmentShader = sh.fragmentShader.replace("void main() {", "uniform vec3 uReflTint;\nvoid main() {")
          .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= uReflTint;");
      };
      for (const m of [shore, water]) { m.receiveShadow = true; m.material.userData.lamps = true; scene.add(m); }
    }

    // ================= easy room: a sunny meadow over the plain =================
    const meadow = new T.Group(); meadow.visible = false; scene.add(meadow);
    {
      const coarse = []; for (let i = 0; i <= NS; i += 8) coarse.push([PXs[i], PZs[i]]);
      const clear = (x, z) => { if (inLake(x, z)) return false; for (const [px, pz] of coarse) if ((px - x) ** 2 + (pz - z) ** 2 < 16 * 16) return false; for (const E of ENGINES) if ((E.x - x) ** 2 + (E.z - z) ** 2 < 144) return false; return true; };
      const blade = (h, lean, rot, col) => [new T.PlaneGeometry(0.07, h, 1, 2).translate(0, h / 2, 0).rotateX(lean).rotateY(rot), col];
      const tuftGeo = bake([blade(0.7, 0.25, 0, "#4f7a2e"), blade(0.55, -0.3, 1.1, "#6a9a3a"), blade(0.8, 0.2, 2.2, "#3e6a26"), blade(0.5, -0.2, 2.9, "#7aa846")]);
      const stemGeo = bake([[new T.CylinderGeometry(0.012, 0.016, 0.55, 4).translate(0, 0.275, 0), "#3e6a26"], [new T.PlaneGeometry(0.08, 0.16).translate(0.05, 0.25, 0).rotateZ(-0.6), "#5a8a34"]]);
      const petalGeo = bake([[new T.CircleGeometry(0.1, 6).rotateX(-Math.PI / 2).translate(0, 0.56, 0), "#ffffff"], [new T.SphereGeometry(0.035, 6, 4).translate(0, 0.575, 0), "#ffd24a"]]);
      const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
      const NG = small ? 4000 : 10000, NF = small ? 2000 : 5000;
      const grass = new T.InstancedMesh(tuftGeo, mat, NG), stems = new T.InstancedMesh(stemGeo, mat, NF), petals = new T.InstancedMesh(petalGeo, mat, NF);
      petals.instanceMatrix = stems.instanceMatrix;
      const o = new T.Object3D(), c = new T.Color(), cols = ["#ff8fb3", "#ffd84a", "#ffffff", "#b48cff", "#ff5a4a", "#ffb0d8", "#8fc8ff"];
      const spot = () => { for (;;) { const z = rand(-60, 325), x = rand(-280, 210) * (0.5 + z / 650); if (clear(x, z)) return [x, z]; } };
      for (let i = 0; i < NG; i++) { const [x, z] = spot(); o.position.set(x, 0, z); o.rotation.set(0, R() * 6.28, 0); o.scale.setScalar(rand(1.5, 2.6)); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); }
      for (let i = 0; i < NF; i++) { const [x, z] = spot(); o.position.set(x, 0, z); o.rotation.set(0, R() * 6.28, 0); o.scale.set(rand(2.2, 3.2), rand(1.6, 2.4), rand(2.2, 3.2)); o.updateMatrix(); stems.setMatrixAt(i, o.matrix); petals.setColorAt(i, c.set(pick(cols))); }
      for (const m of [grass, stems, petals]) { m.receiveShadow = true; meadow.add(m); }
      // a superbloom on the right of the road, past the engines: drifts of one colour each, and flowering bushes
      const BLOOM = ["#ff7a14", "#ff8f1f", "#ffd02e", "#ffe14a", "#7c5cff", "#9a6cff", "#ea6aa6", "#fff2e2"].map((h) => new T.Color(h));
      const drifts = [];
      // drifts fill what the camera sees right of the road, from the near foreground back past the engines
      const reach = (s2) => { const p = at(s2); return Math.min(150, 0.686 * (CAM0.z - p.z) - 8); };
      for (let i = 0; i < 52; i++) { const s2 = rand(120, 262); drifts.push({ s: s2, lat: rand(32, Math.max(36, reach(s2))), r: rand(7, 16), c: pick(BLOOM) }); }
      const busy = (x, z) => ENGINES.some((E) => (E.x - x) ** 2 + (E.z - z) ** 2 < 24 * 24) || REG.some(([rx, rz, rr]) => (rx - x) ** 2 + (rz - z) ** 2 < (rr + 12) ** 2);
      const place = (d) => {
        for (let k = 0; k < 12; k++) {
          const s2 = Math.min(L - 1, Math.max(0, d.s + (R() - 0.5) * d.r * 1.6)), lat = d.lat + (R() - 0.5) * d.r * 2;
          if (lat < 30) continue;
          const p = at(s2), x = p.x + p.tz * lat, z = p.z - p.tx * lat;
          if (!busy(x, z)) return [x, z];
        }
        return [0, -2000];                                 // (out of sight)
      };
      const NB = small ? 5000 : 13000;
      const bStems = new T.InstancedMesh(stemGeo, mat, NB), bHeads = new T.InstancedMesh(petalGeo, mat, NB);
      bHeads.instanceMatrix = bStems.instanceMatrix;
      for (let i = 0; i < NB; i++) {
        const d = drifts[i % drifts.length], [x, z] = place(d);
        o.position.set(x, 0, z); o.rotation.set(0, R() * 6.28, 0); o.scale.set(rand(3, 4.4), rand(1.2, 2.0), rand(3, 4.4)); o.updateMatrix(); bStems.setMatrixAt(i, o.matrix);
        bHeads.setColorAt(i, c.copy(R() < 0.88 ? d.c : pick(BLOOM)));
      }
      // shrubs: irregular mounds of foliage in several greens, blossoms dotted over their upper side
      const n2 = noise2(16, 16, 341);
      const shrubGeo = (() => {
        const g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, col = new Float32Array(p.count * 3), cc = new T.Color();
        const greens = ["#2f5220", "#3e6a26", "#4a7a2c", "#36592a"];
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.7 + 0.55 * n2(x * 4 + 8, z * 4 + 8 + y * 2);
          p.setXYZ(i, x * k, Math.max(-0.15, y) * 0.7 * k + 0.45, z * k);
          cc.set(greens[Math.floor(R() * greens.length)]).multiplyScalar(0.8 + 0.4 * (y + 1) / 2);
          col.set([cc.r, cc.g, cc.b], i * 3);
        }
        g.setAttribute("color", new T.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
      })();
      const dotGeo = bake([[new T.CircleGeometry(0.11, 5), "#ffffff"], [new T.SphereGeometry(0.035, 5, 3), "#ffd24a"]]);
      const NBU = small ? 260 : 560, PER = 22;
      const bush = new T.InstancedMesh(shrubGeo, mat, NBU), dots = new T.InstancedMesh(dotGeo, mat, NBU * PER);
      const q = new T.Object3D();
      for (let i = 0; i < NBU; i++) {
        const d = drifts[(i * 7) % drifts.length], [x, z] = place(d), w = rand(1.0, 2.2), hgt = rand(0.7, 1.2) * w;
        o.position.set(x, 0, z); o.rotation.set(0, R() * 6.28, 0); o.scale.set(w, hgt, w * rand(0.8, 1.2)); o.updateMatrix(); bush.setMatrixAt(i, o.matrix);
        for (let k = 0; k < PER; k++) {
          // a point on the mound's upper half, facing out
          const a = R() * Math.PI * 2, e = rand(0.25, 1.35), nx = Math.cos(a) * Math.cos(e), ny = Math.sin(e), nz = Math.sin(a) * Math.cos(e);
          q.position.set(x + nx * w * 0.92, (0.45 + ny * 0.7) * hgt + 0.05, z + nz * w * 0.92);
          q.lookAt(x + nx * w * 3, (0.45 + ny * 0.7) * hgt + ny * 3, z + nz * w * 3);
          q.scale.setScalar(rand(1.6, 2.6)); q.updateMatrix(); dots.setMatrixAt(i * PER + k, q.matrix);
          dots.setColorAt(i * PER + k, c.copy(R() < 0.85 ? d.c : pick(BLOOM)));
        }
      }
      for (const m of [bStems, bHeads, bush, dots]) { m.receiveShadow = true; meadow.add(m); }
    }

    // ================= heavy handicap: the mountain wakes =================
    const volcano = new T.Group(); volcano.visible = false; scene.add(volcano);
    const CRATER = new T.Vector3(82, 250, -520);
    const lavaLight = new T.PointLight("#ff4a12", 0, 1500, 1); lavaLight.position.set(82, 300, -430); scene.add(lavaLight);
    const lavaU = { uTime: TIME, uW: { value: 0 }, uGain: GAIN };
    const craterGlow = [[glowTex, 170, "#ff5a14", 0.6], [glowTex, 55, "#ffb040", 0.9]].map(([tx, sz, col, op]) => {
      const s = new T.Sprite(new T.SpriteMaterial({ map: tx, color: new T.Color(col).multiplyScalar(2.2), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.set(sz, sz * 0.6, 1); s.position.copy(CRATER).add(new T.Vector3(0, 12, 0)); s.userData.op = op; volcano.add(s); return s;
    });
    {
      // lava rivers: ribbons laid on the mountain's own surface (found by casting down onto it), flowing
      mountain.updateMatrixWorld(true);
      const rc = new T.Raycaster(), down = new T.Vector3(0, -1, 0), toCam = Math.atan2(CAM0.x - CRATER.x, CAM0.z - CRATER.z);
      const mat = new T.ShaderMaterial({
        uniforms: lavaU, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false,
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `uniform float uTime, uW, uGain; varying vec2 vUv; ${GLNOISE}
          void main(){ float flow = fbm(vec2(vUv.x * 12.0 - uTime * 0.35, vUv.y * 1.6)), crust = fbm(vec2(vUv.x * 26.0 - uTime * 0.2, vUv.y * 2.5));
            float core = clamp(1.0 - abs(vUv.y - 0.5) * 2.0, 0.0, 1.0);
            float heat = pow(core, 1.1) * (0.6 + 0.55 * flow) * (1.0 - vUv.x * 0.5) * smoothstep(0.15, 0.75, crust + core * 0.5) * smoothstep(0.0, 0.35, core);
            vec3 c = mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.55, 0.12), clamp(heat * 1.4, 0.0, 1.0)) * (0.25 + 1.5 * heat);
            gl_FragColor = vec4(c * uGain, clamp(heat * 2.0, 0.0, 1.0) * uW); ${OUT} }`,
      });
      for (let k = 0; k < 6; k++) {
        const th = toCam + (k - 2.5) * 0.32 + rand(-0.08, 0.08), len = rand(140, 330), pts = [];
        for (let d = 4; d < len; d += 4) {
          const a = th + Math.sin(d * 0.025 + k * 2) * 0.22, x = CRATER.x + Math.sin(a) * d * 1.3, z = CRATER.z + Math.cos(a) * d;
          rc.set(new T.Vector3(x, 600, z), down);
          const hit = rc.intersectObject(mountain)[0]; if (!hit) break;
          pts.push(new T.Vector3(x, hit.point.y + 1.2, z));
        }
        if (pts.length < 4) continue;
        const N = pts.length - 1;
        const geo = strip(N, (u, side) => {
          const i = Math.min(N, Math.round(u * N)), p = pts[i], q = pts[Math.min(N, i + 1)], r = pts[Math.max(0, i - 1)];
          const tx = q.x - r.x, tz = q.z - r.z, l = Math.hypot(tx, tz) || 1, w = (5 + i * 0.21) * (side ? 1 : -1);
          return new T.Vector3(p.x - (tz / l) * w, p.y, p.z + (tx / l) * w);
        }, 1, 1);
        const m = new T.Mesh(geo, mat); m.renderOrder = 6; m.frustumCulled = false; volcano.add(m);
      }
    }
    const lava = new Particles(900, true, 0.12); lava.points.material.uniforms.uFogD.value = 0.0004; volcano.add(lava.points);
    const ash = new Particles(360, false, 0.2); ash.points.material.uniforms.uFogD.value = 0.0006; ash.points.material.uniforms.uFog.value = new T.Color("#1a1310"); volcano.add(ash.points);
    let nextBurst = 0;
    const LAVA_A = new T.Color("#ffb040").multiplyScalar(1.8), LAVA_B = new T.Color("#ff3a08").multiplyScalar(1.3), ASH = new T.Color("#2a1610"), tmpC = new T.Color();
    function volcanoStep(t, dt, w) {
      lavaU.uW.value = w;
      for (const s of craterGlow) s.material.opacity = w * s.userData.op * (0.85 + 0.15 * Math.sin(t * 3.1) * Math.sin(t * 1.7));
      lavaLight.intensity = w * 500 * (0.85 + 0.15 * Math.sin(t * 2.3));
      if (dt && w > 0.05) {
        // a steady fountain, and now and then a geyser
        const spurt = (n, vmin, vmax, spread) => { for (let i = 0; i < n; i++) lava.emit(CRATER.x + rand(-6, 6), CRATER.y + rand(0, 4), CRATER.z + rand(-6, 6), rand(-spread, spread), rand(vmin, vmax), rand(-spread, spread), rand(3.5, 6), rand(5, 9), rand(2, 4), 1, tmpC.copy(LAVA_A).lerp(LAVA_B, R()), -26); };
        if (R() < dt * 18 * w) spurt(1, 25, 45, 6);
        if (t > nextBurst) { spurt(Math.round(55 * w), 55, 95, 14); nextBurst = t + rand(1.2, 3.2); }
        if (R() < dt * 5 * w) ash.emit(CRATER.x + rand(-8, 8), CRATER.y + 8, CRATER.z + rand(-8, 8), rand(-1.5, 1.5), rand(5, 9), rand(-1.5, 1.5), rand(26, 38), 25, 170, 0.42 * w, ASH, 0.4);
      }
      if (dt) { lava.update(dt, 0); ash.update(dt, 14); }        // the wind drags the plume off to one side
    }

    // ================= handicap: the Normal scene blended toward the erupting one =================
    const PRE = {
      normal: { exp: 0.98, bloom: 0.38, fog: "#342f2a", fogD: 0.0021, mist: 1, hs: "#474a52", hg: "#1a1714", hi: 0.7, kc: "#cfd6e2", ki: 3.2, fire: 0.9, ground: "#b4ae9e", mtn: "#1c1815",
        hor: "#4a4036", mid: "#2a2622", top: "#0b0b0d", cl: "#6f6556", cd: "#141211", moon: "#efe4c8", sun: 0, volc: 0, meadow: 0, beacon: 1, cover: 0, local: 0, sepia: 0, refl: [1, 1, 1] },
      easy: { exp: 1.1, bloom: 0.4, fog: "#a6b8cc", fogD: 0.0008, mist: 0.2, hs: "#b4cef0", hg: "#6a7040", hi: 2.4, kc: "#fff0c8", ki: 7, fire: 0.3, ground: [2.1, 2.9, 1.25], mtn: [1.1, 1.2, 1.05],
        hor: "#cfe2f6", mid: "#5b97da", top: "#1f55aa", cl: "#ffffff", cd: "#b6c4d8", moon: "#fff6dc", sun: 1, volc: 0, meadow: 1, beacon: 0.5, cover: 0.22, local: 0, sepia: 1, refl: [1, 1, 1] },
      hardcore: { exp: 0.92, bloom: 0.5, fog: "#2e211a", fogD: 0.0023, mist: 1.0, hs: "#4a3028", hg: "#140b07", hi: 0.65, kc: "#e0b8a0", ki: 2.4, fire: 1.1, ground: "#9a8a78", mtn: "#1c1815",
        hor: "#5a2212", mid: "#231009", top: "#070403", cl: "#a2401c", cd: "#0d0806", moon: "#c07050", sun: 0, volc: 1, meadow: 0, beacon: 1, cover: -0.16, local: 1, sepia: 0, refl: [2.6, 0.95, 0.3] },
    };
    const MODES = Object.keys(PRE);
    for (const p of Object.values(PRE)) for (const k in p) { if (typeof p[k] === "string") p[k] = new T.Color(p[k]); else if (Array.isArray(p[k])) p[k] = new T.Color(...p[k]); }
    // H / E: the handicap and the sunny easy room the scene shows (easing toward the lobby's); the weights follow.
    // Your own handicap wins over an easy room: the sun fades as it rises.
    const W = { normal: 1, easy: 0, hardcore: 0 };
    let H = handicap, E = easyRoom ? 1 : 0;
    onHandicap = () => { needFrame = true; wake && wake(); };
    const mixN = (k) => MODES.reduce((a, m) => a + PRE[m][k] * W[m], 0);
    const mixC = (out, k) => { out.setRGB(0, 0, 0); for (const m of MODES) { const c = PRE[m][k]; out.r += c.r * W[m]; out.g += c.g * W[m]; out.b += c.b * W[m]; } return out; };
    const MODE = { exp: 1, hemi: 0.7 };
    function applyModes(dt) {
      // ease toward the handicap set in the lobby over about a second and a half
      const k = dt ? 1 - Math.exp(-dt * 2.2) : 1;
      H += (handicap - H) * k; E += ((easyRoom ? 1 : 0) - E) * k;
      W.hardcore = H; W.easy = E * (1 - H); W.normal = 1 - W.hardcore - W.easy;
      mixC(FOG, "fog"); scene.fog.color.copy(FOG); scene.fog.density = mixN("fogD"); MIST.value = mixN("mist");
      mixC(hemi.color, "hs"); mixC(hemi.groundColor, "hg"); MODE.hemi = mixN("hi");
      mixC(moon.color, "kc"); moon.intensity = mixN("ki"); fire.intensity = mixN("fire");
      mixC(groundMat.color, "ground"); mixC(mountain.material.color, "mtn");
      GAIN.value = 1;
      mixC(skyU.cHorizon.value, "hor"); mixC(skyU.cMid.value, "mid"); mixC(skyU.cTop.value, "top"); mixC(skyU.cCloudLit.value, "cl"); mixC(skyU.cCloudDark.value, "cd"); mixC(skyU.cMoon.value, "moon");
      skyU.uSun.value = mixN("sun"); skyU.uVolc.value = mixN("volc"); skyU.uCover.value = mixN("cover"); skyU.uLocal.value = mixN("local");
      MODE.exp = mixN("exp"); post.u.uBloom.value = mixN("bloom"); post.u.uSepia.value = mixN("sepia"); mixC(REFL_TINT.value, "refl");
      const mw = mixN("meadow"); meadow.visible = mw > 0.01; meadow.scale.y = Math.max(0.01, mw);
      const vw = mixN("volc"); volcano.visible = vw > 0.01; volcanoStep(t, dt, vw);
      const bw = mixN("beacon"); orbHalo.material.opacity = 0.32 * bw; orbRays.material.opacity = 0.2 * bw;
    }

    flatten(citadel); flatten(props);
    // a low band of billowing mist across the foot of the mountain on both sides: clusters of round puffs, lit from
    // above, swelling and drifting slowly; one draw for all of them, tinted by the mode's own fog colour
    {
      const N = 330, pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), rot = new Float32Array(N), spd = new Float32Array(N), seed = new Float32Array(N);
      let n = 0;
      // clusters spread evenly over the whole drifting band (behind the citadel too), so no gap can drift into view
      for (let c = 0; c < 55 && n < N; c++) {
        const cx = -420 + (c + R()) * (840 / 55), cz = rand(-240, -50);
        for (let k = 0; k < 6 && n < N; k++, n++) {
          pos.set([cx + rand(-28, 28), rand(5, 18) + k * 1.2, cz + rand(-14, 14)], n * 3);
          size[n] = rand(38, 88); alpha[n] = rand(0.5, 0.78); rot[n] = R() * 6.28; spd[n] = rand(0.8, 2.2); seed[n] = R();
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("aSize", new T.BufferAttribute(size, 1)); g.setAttribute("aAlpha", new T.BufferAttribute(alpha, 1));
      g.setAttribute("aRot", new T.BufferAttribute(rot, 1)); g.setAttribute("aSpd", new T.BufferAttribute(spd, 1)); g.setAttribute("aSeed", new T.BufferAttribute(seed, 1));
      const billows = new T.Points(g, new T.ShaderMaterial({
        uniforms: { uTex: { value: puffTex }, uPx: PX, uTime: TIME, uFog: { value: FOG }, uFogD: { value: 0.0011 } },
        transparent: true, depthWrite: false,
        vertexShader: `attribute float aSize, aAlpha, aRot, aSpd, aSeed; uniform float uPx, uTime, uFogD; varying float vA, vR, vF;
          void main(){ vec3 p = position; p.x = mod(p.x + uTime * aSpd + 420.0, 840.0) - 420.0;
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float z = max(-mv.z, 0.1);
            gl_PointSize = min(aSize * (1.0 + 0.07 * sin(uTime * 0.25 + aSeed * 6.28)) * uPx / z, 700.0);
            vA = aAlpha * smoothstep(380.0, 330.0, abs(p.x)); vR = aRot + uTime * 0.01 * (aSeed - 0.5); vF = 1.0 - exp(-pow(uFogD * z, 2.0)); }`,
        fragmentShader: `uniform sampler2D uTex; uniform vec3 uFog; varying float vA, vR, vF;
          void main(){ vec2 q = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); vec2 p = mat2(c, -s, s, c) * q + 0.5;
            float t = texture2D(uTex, p).a;
            float top = clamp(0.85 - gl_PointCoord.y, 0.0, 1.0);                               // tops catch the light, bellies sit in shadow
            vec3 col = min(uFog * mix(1.7, 2.9, top) + vec3(0.034, 0.031, 0.028) * mix(1.0, 2.2, top), vec3(1.0));
            gl_FragColor = vec4(mix(col, uFog * 1.4, vF * 0.6), t * vA); ${OUT} }`,
      }));
      billows.frustumCulled = false; billows.renderOrder = 4; scene.add(billows);
    }
    scene.add(glowPoints(glowList));

    // the storm sky as an environment, so metal reflects moonlit cloud rather than black
    {
      const pm = new T.PMREMGenerator(renderer), env = new T.Scene();
      env.add(new T.Mesh(sky.geometry, sky.material));
      scene.environment = pm.fromScene(env, 0.02, 1, 4000).texture;
      pm.dispose();
    }
    // give every built-in material the mist's clock; those near the legion (marked userData.lamps) also take the
    // lamplight: up to 32 warm point lights summed per pixel, without shadows, on those surfaces only
    const LAMP_N = 32;
    const LAMP_P = { value: Array.from({ length: LAMP_N }, () => new T.Vector3()) }, LAMP_I = { value: new Float32Array(LAMP_N) }, LAMP_C = { value: new T.Color("#ff9a4a") };
    const LAMP_GLSL = `{
        vec3 lpos = -vViewPosition, lview = normalize(vViewPosition);
        for (int i = 0; i < ${LAMP_N}; i++) {
          if (uLampI[i] <= 0.0) continue;
          vec3 L = uLampP[i] - lpos; float d2 = dot(L, L);
          if (d2 > 900.0) continue;
          vec3 Ld = L * inversesqrt(d2);
          float att = uLampI[i] / (1.0 + d2 * 0.05) * (1.0 - smoothstep(500.0, 900.0, d2));
          float ndl = max(dot(normal, Ld), 0.0) * 0.85 + 0.15;
          reflectedLight.directDiffuse += uLampC * att * ndl * BRDF_Lambert(material.diffuseColor);
          reflectedLight.directSpecular += uLampC * att * pow(max(dot(normal, normalize(Ld + lview)), 0.0), 24.0) * 0.2;
        }
      }`;
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) {
        if (m.isShaderMaterial || m.userData.fogClock) continue;
        m.userData.fogClock = true;
        const lit = !!m.userData.lamps;
        m.onBeforeCompile = (sh) => {
          sh.uniforms.fogTime = TIME; sh.uniforms.fogMist = MIST;
          if (m.userData.extra) m.userData.extra(sh);
          if (!lit) return;
          sh.uniforms.uLampP = LAMP_P; sh.uniforms.uLampI = LAMP_I; sh.uniforms.uLampC = LAMP_C;
          sh.fragmentShader = sh.fragmentShader.replace("void main() {", `uniform vec3 uLampP[${LAMP_N}]; uniform float uLampI[${LAMP_N}]; uniform vec3 uLampC;\nvoid main() {`)
            .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n" + LAMP_GLSL);
        };
        m.customProgramCacheKey = () => (lit ? "fogClock+lamps" : "fogClock") + (m.userData.extra ? "+refl" : "");
      }
    });
    const lanternTmp = [0, 0, 0], lanternPos = lanternPts.geometry.attributes.position;
    function updateLamps(t) {
      cam.updateMatrixWorld(); const vm = cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      let k = 0;
      for (const [x, y, z, I, sd] of LAMPS) { if (k >= LAMP_N) break; LAMP_P.value[k].set(x, y, z).applyMatrix4(vm); LAMP_I.value[k++] = I * GAIN.value * (0.9 + 0.1 * Math.sin(t * (6 + sd * 5) + sd * 40)); }
      const near = [];
      bearers.forEach((wi, j) => {
        lanternAt(wi, lanternTmp); lanternPos.setXYZ(j, lanternTmp[0], lanternTmp[1], lanternTmp[2]);
        near.push([(lanternTmp[0] - cam.position.x) ** 2 + (lanternTmp[2] - cam.position.z) ** 2, lanternTmp[0], lanternTmp[1], lanternTmp[2]]);
      });
      lanternPos.needsUpdate = true;
      near.sort((a, b) => a[0] - b[0]);
      for (const [, x, y, z] of near) { if (k >= LAMP_N) break; LAMP_P.value[k].set(x, y, z).applyMatrix4(vm); LAMP_I.value[k++] = 1.4 * GAIN.value; }
      for (; k < LAMP_N; k++) LAMP_I.value[k] = 0;
    }

    // Merge every static mesh under root that shares a material into one mesh: draw calls, not triangles, are what
    // a scene like this runs out of. Each texture's repeat is baked into the merged UVs, so pieces that differ only in
    // how often their texture repeats share one material. Moving parts (userData.dyn), instanced, transparent, basic
    // and shader-material meshes are left as they are.
    function flatten(root) {
      root.updateMatrixWorld(true);
      const inv = new T.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map(), victims = [], M4 = new T.Matrix4();
      const skipped = (o) => { for (let p = o; p && p !== root; p = p.parent) if (p.userData.dyn) return true; return false; };
      root.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.children.length || skipped(o)) return;
        const m = o.material, g = o.geometry;
        if (Array.isArray(m) || m.isShaderMaterial || m.isMeshBasicMaterial || m.transparent || !g.attributes.uv || !g.attributes.normal) return;
        const rx = m.map ? m.map.repeat.x : 1, ry = m.map ? m.map.repeat.y : 1;
        const key = [m.type, m.map ? m.map.source.uuid : "-", m.color.getHexString(), m.emissive ? m.emissive.getHexString() + m.emissiveIntensity : "", m.side, m.flatShading, m.vertexColors, m.alphaTest, m.envMapIntensity, !!m.userData.lamps, m.defines ? JSON.stringify(m.defines) : ""].join("|");
        let b = buckets.get(key); if (!b) buckets.set(key, (b = { mat: m, geos: [], cast: false }));
        const ng = g.index ? g.toNonIndexed() : g.clone();
        for (const k of Object.keys(ng.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) ng.deleteAttribute(k);
        ng.applyMatrix4(M4.multiplyMatrices(inv, o.matrixWorld));
        const uv = ng.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
        b.geos.push(ng); b.cast = b.cast || o.castShadow; victims.push(o);
      });
      for (const o of victims) o.parent.remove(o);
      for (const b of buckets.values()) {
        if (b.geos.length < 2 && b.geos[0].attributes.position.count < 4) continue;
        const withColor = b.geos.every((g) => g.attributes.color), names = withColor ? ["position", "normal", "uv", "color"] : ["position", "normal", "uv"];
        const geo = new T.BufferGeometry();
        for (const n of names) {
          const size = b.geos[0].attributes[n].itemSize, arr = new Float32Array(b.geos.reduce((a, g) => a + g.attributes[n].count * size, 0));
          let off = 0; for (const g of b.geos) { arr.set(g.attributes[n].array, off); off += g.attributes[n].array.length; }
          geo.setAttribute(n, new T.BufferAttribute(arr, size));
        }
        const mat = b.mat.clone(), seen = new Map();
        for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"]) if (mat[k]) { if (!seen.has(mat[k])) seen.set(mat[k], rep(mat[k], 1, 1)); mat[k] = seen.get(mat[k]); }
        const mesh = new T.Mesh(geo, mat); mesh.castShadow = b.cast; mesh.receiveShadow = true; root.add(mesh);
        for (const g of b.geos) g.dispose();
      }
    }

    // ================= post: HDR scene -> bloom -> filmic tone, grade, vignette, grain =================
    const post = (() => {
      const hdr = { type: T.HalfFloatType, depthBuffer: false };
      const sceneRT = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: small ? 0 : 4 });
      const N = 5, down = [], up = [];
      for (let i = 0; i < N; i++) down.push(new T.WebGLRenderTarget(4, 4, hdr));
      for (let i = 0; i < N - 1; i++) up.push(new T.WebGLRenderTarget(4, 4, hdr));
      const ps = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; ps.add(quad);
      const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
      const mat = (fs, uniforms) => new T.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
      const pre = mat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uTh; varying vec2 vUv;
        vec3 safe(vec3 c){ return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : clamp(c, 0.0, 200.0); }
        void main(){ vec3 c = safe(texture2D(tSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb) + safe(texture2D(tSrc, vUv + uTexel * vec2(0.5, -0.5)).rgb)
            + safe(texture2D(tSrc, vUv + uTexel * vec2(-0.5, 0.5)).rgb) + safe(texture2D(tSrc, vUv + uTexel * vec2(0.5, 0.5)).rgb); c *= 0.25;
          float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uTh + 0.5, 0.0, 1.0); k = k * k * 0.5;
          gl_FragColor = vec4(min(c * max(k, l - uTh) / max(l, 1e-4), vec3(40.0)), 1.0); }`,
        { tSrc: { value: null }, uTexel: { value: new T.Vector2() }, uTh: { value: 1.25 } });
      const dn = mat(`uniform sampler2D tSrc; uniform vec2 uHp; varying vec2 vUv;
        void main(){ vec4 s = texture2D(tSrc, vUv) * 4.0 + texture2D(tSrc, vUv - uHp) + texture2D(tSrc, vUv + uHp)
          + texture2D(tSrc, vUv + vec2(uHp.x, -uHp.y)) + texture2D(tSrc, vUv - vec2(uHp.x, -uHp.y)); gl_FragColor = s / 8.0; }`,
        { tSrc: { value: null }, uHp: { value: new T.Vector2() } });
      const upm = mat(`uniform sampler2D tSrc, tAdd; uniform vec2 uHp; varying vec2 vUv;
        void main(){ vec4 s = texture2D(tSrc, vUv + vec2(-uHp.x * 2.0, 0.0)) + texture2D(tSrc, vUv + vec2(-uHp.x, uHp.y)) * 2.0
          + texture2D(tSrc, vUv + vec2(0.0, uHp.y * 2.0)) + texture2D(tSrc, vUv + vec2(uHp.x, uHp.y)) * 2.0
          + texture2D(tSrc, vUv + vec2(uHp.x * 2.0, 0.0)) + texture2D(tSrc, vUv + vec2(uHp.x, -uHp.y)) * 2.0
          + texture2D(tSrc, vUv + vec2(0.0, -uHp.y * 2.0)) + texture2D(tSrc, vUv + vec2(-uHp.x, -uHp.y)) * 2.0;
          gl_FragColor = s / 12.0 + texture2D(tAdd, vUv); }`,
        { tSrc: { value: null }, tAdd: { value: null }, uHp: { value: new T.Vector2() } });
      const fin = mat(`uniform sampler2D tScene, tBloom; uniform float uBloom, uExposure, uTime, uSepia; uniform vec2 uRes; varying vec2 vUv;
        vec3 fit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
        vec3 aces(vec3 c){
          const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
          return clamp(O * fit(I * (c * uExposure / 0.6)), 0.0, 1.0); }
        vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        void main(){
          vec3 sc = texture2D(tScene, vUv).rgb, bl = texture2D(tBloom, vUv).rgb;
          if (any(isnan(sc)) || any(isinf(sc))) sc = vec3(0.0);
          if (any(isnan(bl)) || any(isinf(bl))) bl = vec3(0.0);
          vec3 c = aces(max(sc, 0.0) + max(bl, 0.0) * uBloom);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c += vec3(0.006, 0.002, -0.006) * (1.0 - l) + vec3(0.012, 0.004, -0.01) * l;      // a faint warmth, as in old sepia plates
          vec3 sep = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
          c = mix(c, sep, 0.24 * uSepia) * mix(vec3(1.0), vec3(1.07, 1.0, 0.84), uSepia);      // warm white balance, a touch of old print
          vec2 q = (vUv - 0.5) * vec2(1.0, 0.72);
          c *= mix(1.0, smoothstep(0.85, 0.22, length(q)), 0.55);
          c = srgb(clamp(c, 0.0, 1.0));
          c += (h(vUv * uRes + fract(uTime * 7.13) * 917.0) - 0.5) * 0.045;
          gl_FragColor = vec4(c, 1.0); }`,
        { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0.38 }, uExposure: { value: 0.98 }, uSepia: { value: 0 }, uTime: TIME, uRes: { value: new T.Vector2() } });
      const pass = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(ps, bakeCam); };
      return {
        u: fin.uniforms,
        size(w, h) {
          sceneRT.setSize(w, h);
          for (let i = 0; i < N; i++) { const a = Math.max(1, w >> (i + 1)), b = Math.max(1, h >> (i + 1)); down[i].setSize(a, b); if (up[i]) up[i].setSize(a, b); }
          fin.uniforms.uRes.value.set(w, h);
        },
        draw() {
          renderer.setRenderTarget(sceneRT); renderer.render(scene, cam);
          pre.uniforms.tSrc.value = sceneRT.texture; pre.uniforms.uTexel.value.set(1 / sceneRT.width, 1 / sceneRT.height); pass(pre, down[0]);
          for (let i = 1; i < N; i++) { dn.uniforms.tSrc.value = down[i - 1].texture; dn.uniforms.uHp.value.set(0.5 / down[i - 1].width, 0.5 / down[i - 1].height); pass(dn, down[i]); }
          let src = down[N - 1];
          for (let i = N - 2; i >= 0; i--) { upm.uniforms.tSrc.value = src.texture; upm.uniforms.tAdd.value = down[i].texture; upm.uniforms.uHp.value.set(0.5 / src.width, 0.5 / src.height); pass(upm, up[i]); src = up[i]; }
          fin.uniforms.tScene.value = sceneRT.texture; fin.uniforms.tBloom.value = src.texture; pass(fin, null);
        },
      };
    })();

    // ================= quality: the scene watches its own frame time and lowers its resolution if it struggles =================
    // (#perf at the end of the link shows a readout)
    const Q = { scale: 1, cap: 1, frames: 0, ms: 0, changed: 0, from: Infinity, slow: 0, before: 0, prev: 1, stuck: false };
    let perfEl = null;
    const perfOn = () => {
      if (location.hash === "#perf" && !perfEl) { perfEl = document.createElement("div"); perfEl.className = "perf"; stage.querySelector(".frame").appendChild(perfEl); }
      else if (location.hash !== "#perf" && perfEl) { perfEl.remove(); perfEl = null; }
    };
    perfOn(); addEventListener("hashchange", perfOn);
    function govern(ms, now) {
      if (now < Q.from || ms > 250) return;          // still starting up, or a stall (tab switch, shader compile)
      Q.frames++; Q.ms += ms;
      if (Q.frames < 45) return;
      const avg = Q.ms / Q.frames; Q.frames = 0; Q.ms = 0;
      // a lower resolution that bought nothing: the machine is waiting on the processor, not the GPU; put it back
      if (Q.before && avg > Q.before * 0.9) { Q.scale = Q.prev; Q.stuck = true; Q.before = 0; resize(); }
      else Q.before = 0;
      Q.slow = avg > 24 ? Q.slow + 1 : 0;
      if (!Q.stuck && Q.slow >= 2 && Q.scale > 0.5) { Q.before = avg; Q.prev = Q.scale; Q.slow = 0; Q.cap = Math.min(Q.cap, Q.scale); Q.scale = Math.max(0.5, Q.scale * 0.85); Q.changed = now; resize(); }
      else if (avg < 18 && Q.scale < Q.cap * 0.9 && now - Q.changed > 6000) { Q.scale = Math.min(Q.cap * 0.9, Q.scale * 1.12); Q.changed = now; resize(); }
      if (perfEl) { const b = renderer.getDrawingBufferSize(new T.Vector2()); perfEl.textContent = `${(1000 / avg).toFixed(0)} fps · ${avg.toFixed(1)} ms · ${b.x}×${b.y} · scale ${Q.scale.toFixed(2)}`; console.info("perf", perfEl.textContent); }
    }

    // ================= sizing =================
    let t = reduce ? 64 : 40, last = performance.now(), raf = 0, paused = reduce, needFrame = true, nextFlash = 0, flashT = -9;
    let sizeKey = "";
    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const pr = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.75) * Q.scale, key = `${w}x${h}@${pr.toFixed(3)}`;
      if (key === sizeKey) return;
      sizeKey = key;
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      cam.aspect = w / h; cam.updateProjectionMatrix();
      const b = renderer.getDrawingBufferSize(new T.Vector2());
      post.size(b.x, b.y);
      PX.value = b.y / (2 * Math.tan((cam.fov * Math.PI) / 360));
      needFrame = true;
      // resizing blanks the canvas: draw straight away so the empty frame never reaches the screen
      if (stage.classList.contains("live")) { update(0); render(); }
    }

    // ================= the loop =================
    const acc = new Map();
    const dummy = new T.Object3D(), bc = new T.Vector3();
    function update(dt) {
      TIME.value = t;
      // camera: a slow drifting hold, never quite still
      cam.position.set(CAM0.x + Math.sin(t * 0.09) * 6, CAM0.y + Math.sin(t * 0.13) * 1.1, CAM0.z + Math.sin(t * 0.07) * 5);
      cam.lookAt(cam.position.x + Math.sin(t * 0.05) * 1.5, cam.position.y + 9.2 + Math.sin(t * 0.11) * 0.6, cam.position.z - 330);
      sky.position.copy(cam.position);
      skyU.uBeacon.value.copy(ORB).sub(cam.position).normalize();
      marchTo(t);
      engineCycle(t, dt); irons.move(t, SPEED * t, dt); campMove(t, dt);
      updateLamps(t);
      // beacon pulse
      const pulse = 1 + 0.08 * Math.sin(t * 2.1) + 0.04 * Math.sin(t * 5.3);
      orbCore.scale.setScalar(13 * pulse); orbHalo.scale.setScalar(56 * pulse); orbRays.scale.setScalar(72 * (0.95 + 0.1 * Math.sin(t * 0.7)));
      orbRays.material.rotation = t * 0.04;
      beaconLight.intensity = 3800 * pulse;
      // lightning in the cloud, now and then
      // lightning: none on a sunny day, now and then with no handicap, more often as it rises; none in the opening seconds
      applyModes(dt);
      const gap = W.easy > 0.5 ? null : [12 + (1.2 - 12) * H, 26 + (4 - 26) * H];
      if (!nextFlash) nextFlash = t + 25 - 20 * H;
      if (gap) nextFlash = Math.min(nextFlash, t + gap[1]);   // a raised handicap doesn't wait out the calm gap
      if (gap && !reduce && t > nextFlash) { flashT = t; nextFlash = t + rand(gap[0], gap[1]); newBolt(); }
      if (!gap) nextFlash = Math.max(nextFlash, t + 6);
      const ft = t - flashT, flash = ft < 0 || ft > 1 ? 0 : (Math.exp(-((ft / 0.07) ** 2)) + 0.7 * Math.exp(-(((ft - 0.24) / 0.09) ** 2))) * (1 + 0.3 * H);
      // the eye's answer: just after the flash the world drops nearly black, then comes back (under half a second)
      // the dark falls right after the first pulse, the second flares out of it, then the world comes back
      const black = ft < 0 || ft > 1 ? 0 : smooth(0.05, 0.11, ft) * (1 - smooth(0.5, 0.8, ft));
      // with a heavy handicap the bolts carry the strike: the cloud lights round them, the land less
      const loc = skyU.uLocal.value;
      skyU.uFlash.value = flash * 2.4;
      hemi.intensity = MODE.hemi + flash * 3.6 * (1 - 0.55 * loc); strike.intensity = flash * 14 * (1 - 0.4 * loc);
      const dark = 1 - 0.94 * black, lit = 1 + flash * 0.35 * (1 - 0.6 * loc);
      post.u.uExposure.value = MODE.exp * (dark + (lit - dark) * Math.min(1, flash));
      bolts.forEach((b, i) => { b.visible = i < boltCount && flash > 0.12; }); boltMat.opacity = Math.min(1, flash);
      skyU.uVolcDir.value.copy(CRATER).sub(cam.position).normalize();
      // ships, birds, flags
      for (const sh of ships) {
        const a = sh.dir * (t / sh.per) * Math.PI * 2 + sh.ph;
        sh.g.position.set(sh.cx + Math.cos(a) * sh.rx, sh.y + Math.sin(a * 2) * 3, sh.cz + Math.sin(a) * sh.rz);
        sh.g.rotation.y = Math.atan2(-Math.sin(a) * sh.rx * sh.dir, Math.cos(a) * sh.rz * sh.dir);
        sh.prop.rotation.z = t * 9;
      }
      birdP.forEach((b, i) => {
        const a = b.ph + t * b.sp;
        dummy.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.5 + i) * 3, Math.sin(a) * b.r);
        dummy.lookAt(Math.cos(a + 0.1 * Math.sign(b.sp)) * b.r, dummy.position.y, Math.sin(a + 0.1 * Math.sign(b.sp)) * b.r);
        const fl = Math.sin(t * b.fl + i);
        dummy.scale.set(1.6, 1.6 * fl, 1.6); dummy.updateMatrix(); birds.setMatrixAt(i, dummy.matrix);
      });
      birds.instanceMatrix.needsUpdate = true;
      {
        const p = flagGeo.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = flagBase[i * 3], y = flagBase[i * 3 + 1]; p.setZ(i, Math.sin(x * 5 - t * 4.5 + y) * 0.12 * x); p.setY(i, y - x * x * 0.08); }
        p.needsUpdate = true;
      }
      // fog banks drift with the wind and come round again
      for (const b of banks) {
        b.position.x += b.userData.v * dt; if (b.position.x > 320) b.position.x -= 760;
        // a bank drifting near the lens would veil the whole frame: thin it out as it comes close
        b.material.opacity = b.userData.o * smooth(140, 260, b.position.distanceTo(cam.position));
      }
      // emitters
      if (dt > 0) {
        for (const e of emitters) {
          let k = (acc.get(e) || Math.random()) + e[3] * dt;
          while (k >= 1) { e[4](e[0], e[1], e[2]); k -= 1; }
          acc.set(e, k);
        }
        // little puffs from the boiler packs of the men nearest the camera
        for (let q = 0; q < 2; q++) {
          if (Math.random() > dt * 10) continue;
          const i = Math.floor(Math.random() * marching), dx = WX[i] - cam.position.x, dz = WZ[i] - cam.position.z;
          if (dx * dx + dz * dz > 130 * 130) continue;
          bc.set(WX[i] + WC[i] * 0.09 - WS[i] * 0.34, 2.0, WZ[i] - WS[i] * 0.09 - WC[i] * 0.34);
          smoke.emit(bc.x, bc.y, bc.z, rand(-0.2, 0.2), rand(0.8, 1.4), rand(-0.2, 0.2), rand(1.6, 2.4), 0.35, 1.8, 0.5, new T.Color("#a49c92"), 0.3);
        }
        smoke.update(dt, 2.2); sparks.update(dt, 0.6);
      }
    }
    let freed = false;
    function render() {
      post.draw();
      if (!stage.classList.contains("live")) stage.classList.add("live");
      // the baked surfaces now live on the GPU: drop their pixel copies from page memory
      if (!freed) { if (perfEl) console.info("perf", `first frame ${Math.round(performance.now())} ms after opening`); freed = true; Q.from = performance.now() + 4000; for (const tx of reps.concat(bakedTex)) renderer.initTexture(tx); for (const tx of bakedTex) tx.source.data = { data: null, width: TS, height: TS }; if (perfEl) setTimeout(bench, 1500); }
    }
    // #perf: time 40 whole frames, waiting for the GPU each time, so the cost is known even where the browser caps frames
    function bench() {
      const gl = renderer.getContext(), b = renderer.getDrawingBufferSize(new T.Vector2());
      update(1 / 60); post.draw(); gl.finish();
      const t0 = performance.now();
      for (let i = 0; i < 40; i++) { t += 1 / 60; update(1 / 60); post.draw(); gl.finish(); }
      renderer.info.autoReset = false; renderer.info.reset(); renderer.setRenderTarget(null); renderer.render(scene, cam); const calls = renderer.info.render.calls, tris = renderer.info.render.triangles; renderer.info.autoReset = true;
      const tc = performance.now(); for (let i = 0; i < 20; i++) { update(1 / 60); } const upd = (performance.now() - tc) / 20;
      const ms = (performance.now() - t0 - upd * 20) / 40, msg = `frame cost ${ms.toFixed(1)} ms (${(1000 / ms).toFixed(0)} fps possible) at ${b.x}×${b.y} · ${calls} draws · ${(tris / 1e6).toFixed(2)}M tris · update ${upd.toFixed(1)} ms`;
      console.info("perf", msg);
      if (perfEl) perfEl.dataset.bench = msg, perfEl.textContent = msg;
    }
    function frame(now) {
      raf = 0;
      if (lobby.classList.contains("hidden") || document.hidden) return;        // woken again by the observers below
      const real = now - last, dt = Math.min(0.05, real / 1000); last = now;
      if (!paused) { t += dt; update(dt); render(); govern(real, now); }
      else if (needFrame) { update(0); render(); }
      needFrame = false;
      if (!paused) raf = requestAnimationFrame(frame);
    }
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    new MutationObserver(wake).observe(lobby, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", wake);
    new ResizeObserver(() => { resize(); wake(); }).observe(canvas);

    // warm the particles up so smoke is already rising on the first frame
    for (let i = 0; i < 160; i++) { t += 0.05; update(0.05); }
    resize();
    meadow.visible = volcano.visible = true; renderer.compile(scene, cam); applyModes(0);
    // (with reduced motion the scene holds still: one frame, redrawn when its mood changes)
    needFrame = true; wake();
    if (scenePick) scenePick.closest(".scenePick").hidden = false;
  }
})();
