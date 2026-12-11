// Brass & Aether, oblique ("side view", StarCraft-like 3/4) art: the core. The projection, the light, colour and
// material helpers, the "pen" (a painter's-algorithm renderer of shaded 3D primitives drawn with canvas 2D) and the
// registry the art files fill (OB.unit / OB.building / OB.prop). Nothing here knows about the game: oblique/view.js
// bakes what is registered into sprites and draws them. See oblique/README.md for the conventions and the API.
//
// Coordinates
//   map (sim)  x east, y south, in game pixels (32 per tile): what the simulation works in. The ground is drawn 1:1,
//              so tiles stay square on screen (as in StarCraft) and nothing about the map, the camera or the fog
//              changes between the views.
//   real       the models' world: x east, y south, z up, in game pixels. A map y is a real y seen at the camera's
//              pitch: y_map = y_real * S. So a building's footprint of n tiles is n*32 wide and n*32 / S deep.
//   screen     (x, y_real * S - z * C) * zoom = (x, y_map - z * C) * zoom: an orthographic camera looking north,
//              pitched 50 degrees below the horizon. A height of h real px rises h * C screen px.
// Light comes from the upper left of the screen (west-north-west, high), so shadows fall right and a little down.
"use strict";
const OB = (() => {
  const TAU = Math.PI * 2;
  const PITCH = 50 * Math.PI / 180, S = Math.sin(PITCH), C = Math.cos(PITCH);
  const V = [0, C, S];                                            // toward the viewer
  const L = norm([-0.62, -0.34, 0.71]);                           // toward the sun
  const SHX = -L[0] / L[2], SHY = -L[1] / L[2];                   // shadow shift on the ground per unit of height (real)
  const AMB = 0.5, DIF = 0.62;

  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // a map-space facing (atan2 of a map direction) as the model's yaw in the real world, and back
  const yawOf = (face) => Math.atan2(Math.sin(face) / S, Math.cos(face));
  const faceOf = (yaw) => Math.atan2(Math.sin(yaw) * S, Math.cos(yaw));

  // ---------- colour
  const rgbCache = new Map();
  function rgb(c) {
    if (Array.isArray(c)) return c;
    let v = rgbCache.get(c);
    if (v) return v;
    if (c[0] === "#") {
      const h = c.length === 4 ? c.slice(1).split("").map((x) => x + x).join("") : c.slice(1, 7);
      v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    } else { const m = c.match(/[\d.]+/g).map(Number); v = [m[0], m[1], m[2]]; }
    rgbCache.set(c, v);
    return v;
  }
  const css = (v, a) => a == null || a >= 1 ? `rgb(${v[0] | 0},${v[1] | 0},${v[2] | 0})` : `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a})`;
  function mix(a, b, t) { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  const hex = (v) => "#" + rgb(v).map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
  // a lighter (k > 0, toward warm white) or darker (k < 0, toward warm black) version of c, as a hex string
  const sh = (c, k) => hex(k < 0 ? mix(c, [10, 7, 5], -k) : mix(c, [255, 248, 232], k));
  const COOL = [22, 26, 48], WARM = [255, 244, 214];
  // the colour of a surface of base colour c whose normal makes lam = n.L with the light
  const litCache = new Map();
  function lit(c, lam, a) {
    const q = Math.round(Math.max(-1, Math.min(1.4, lam)) * 24);
    const key = (Array.isArray(c) ? c.join(",") : c) + "|" + q + "|" + (a == null ? 1 : a);
    let s = litCache.get(key);
    if (s) return s;
    const f = AMB + DIF * Math.max(0, q / 24) - (q < 0 ? 0.06 * -q / 24 : 0);
    const v = f < 1 ? mix(c, COOL, 1 - f) : mix(c, WARM, Math.min(0.9, (f - 1) * 0.9));
    s = css(v, a);
    if (litCache.size > 30000) litCache.clear();
    litCache.set(key, s);
    return s;
  }
  function factor(lam) { return AMB + DIF * Math.max(0, lam); }
  // the light of a face of normal-to-light lam, as a translucent fill to lay over decoration painted in plain colours
  const tintOf = (lam) => { const f = factor(lam); return f < 1 ? css(COOL, 1 - f) : css(WARM, Math.min(0.9, (f - 1) * 0.9)); };
  const dark = (c, a) => css(mix(c, [8, 6, 4], 0.62), a == null ? 0.85 : a);

  // ---------- noise
  function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + (s | 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15; }

  // ---------- palette: the materials both factions are made of (the same names as the top-down art's)
  const PAL = {
    brass: "#c39a45", brassDk: "#7d5f24", brassLt: "#ecd08a", copper: "#b86a3c", copperDk: "#6e3a1d", verdigris: "#5fa08a",
    iron: "#55565c", ironDk: "#2e2f34", ironLt: "#8d8f96", steel: "#9aa0a8", soot: "#1d1a18",
    brick: "#8a3f2c", brickDk: "#561f14", stone: "#d8cdb4", stoneDk: "#a89a80", slate: "#3d4450", slateLt: "#5c6676",
    wood: "#6e4c2c", woodDk: "#3f2a18", timber: "#5a3b22", plaster: "#e3d6b4", canvas: "#d8ccae", leather: "#6a4a2c",
    skin: "#e2b58b", fey: "#d4b08a", cloth: "#2c2e3e",
    bark: "#5a4430", barkDk: "#2a1c12", moss: "#5c6e3a", mossDk: "#2c3a1c", leaf: "#4a6232", leafLt: "#7c9356", leafDk: "#1e2c14",
    thatch: "#9a8550", thatchDk: "#55451f", petal: "#e8b8d0", glow: "#9cf0b4", aether: "#8fd0ff", rune: "#a0ffd0", fire: "#ffb347",
  };

  // ---------- materials: tileable textures painted onto faces (box, poly, vcyl walls) in the face's own frame.
  // The top-down buildings' textures (buildings/kit.js, B2.T) are reused when that file is loaded, so both views share
  // one look; a few more are added here. A material is named in o.mat: "brick", "ashlar" (or "stone"), "fieldstone",
  // "slate", "copper", "iron" (riveted plate), "planks", "cobbles", "thatch", "bark", "moss", "earth", "wicker",
  // "leaf", "brass" (hammered sheet), "scales" (fey shingles), or { name, scale, rot, ox, oy, a, tint, mode, ta }.
  const MAT = {};
  function pixTile(w, h, f) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"), im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = f(x, y), o = (y * w + x) * 4; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p[3] == null ? 255 : p[3]; }
    g.putImageData(im, 0, 0); return c;
  }
  const tfbm = (x, y, per, seed) => {        // tileable fbm (period per cells)
    let s = 0, a = 0.5, w = 0;
    for (let i = 0; i < 3; i++) {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const P = (q, r) => hash(((q % per) + per) % per, ((r % per) + per) % per, seed + i * 17);
      s += a * ((P(xi, yi) * (1 - u) + P(xi + 1, yi) * u) * (1 - v) + (P(xi, yi + 1) * (1 - u) + P(xi + 1, yi + 1) * u) * v);
      w += a; x *= 2; y *= 2; per *= 2; a *= 0.5;
    }
    return s / w;
  };
  const OWN = {
    // overlapping leaves in rows, each its own green, lit at the tip
    leaf: () => pixTile(48, 48, (x, y) => {
      const row = Math.floor(y / 6), off = (row % 2) * 4, lx = (x + off) % 8 - 4, ly = y % 6 - 3, r = Math.hypot(lx / 4, ly / 3.2);
      const t = hash(Math.floor((x + off) / 8) % 6, row % 8, 201), k = r > 1 ? 0.55 : 0.8 + 0.35 * (1 - r) + (ly < -1 ? 0.12 : 0);
      const base = t < 0.3 ? [74, 98, 50] : t < 0.7 ? [92, 120, 60] : [64, 86, 44];
      return [base[0] * k, base[1] * k, base[2] * k];
    }),
    // hammered brass sheet: soft dimples, a warm sheen and darker seams every 24 px
    brass: () => pixTile(48, 48, (x, y) => {
      const d = tfbm(x / 3, y / 3, 16, 211), seam = (x % 24 < 1 || y % 24 < 1) ? 0.6 : 1;
      const k = (0.82 + 0.32 * d) * seam;
      return [196 * k, 156 * k, 72 * k];
    }),
    // fey shingles: rounded scales in rows, pale-edged (grey: tint it)
    scales: () => pixTile(36, 30, (x, y) => {
      const row = Math.floor(y / 5), off = (row % 2) * 3, lx = (x + off) % 6 - 3, ly = y % 5, r = Math.hypot(lx / 3, (ly - 1) / 4);
      const k = r > 1 ? 0.62 : 0.85 + 0.25 * (1 - r) - (ly > 3.5 ? 0.15 : 0);
      return [160 * k, 160 * k, 160 * k];
    }),
  };
  function matTile(name) {
    let c = MAT[name];
    if (c) return c;
    if (OWN[name]) c = OWN[name]();
    else if (typeof B2 !== "undefined" && B2.T[name]) c = B2.T[name]();
    else if (name === "stone" && typeof B2 !== "undefined") c = B2.T.ashlar();
    else c = pixTile(8, 8, () => [128, 128, 128]);
    MAT[name] = c;
    return c;
  }
  // B2's tiles are painted at 2 texels per game pixel; ours at one
  const MAT_K = { leaf: 1, brass: 1, scales: 1 };
  // fill a w x h rect (or the current clip) with material m, in the face frame already set on ctx (units: real px)
  function matFill(ctx, m, w, h) {
    const spec = typeof m === "string" ? { name: m } : m;
    const tile = matTile(spec.name), k = (MAT_K[spec.name] || 0.5) * (spec.scale || 1);
    const p = ctx.createPattern(tile, "repeat");
    let M = new DOMMatrix().scale(k, k);
    if (spec.rot) M = new DOMMatrix().rotate(spec.rot).scale(k, k);
    if (spec.ox || spec.oy) M = new DOMMatrix().translate(spec.ox || 0, spec.oy || 0).multiply(M);
    p.setTransform(M);
    const W = (w || 400) + 4, H = (h || 400) + 4;
    ctx.save();
    if (spec.a != null) ctx.globalAlpha *= spec.a;
    ctx.fillStyle = p; ctx.fillRect(-2, -2, W, H);
    ctx.restore();
    if (spec.tint) {            // a colour laid over the texture (a slate roof in the owner's colour, painted planks)
      ctx.save(); ctx.globalCompositeOperation = spec.mode || "multiply"; ctx.globalAlpha *= spec.ta == null ? 0.85 : spec.ta;
      ctx.fillStyle = typeof spec.tint === "string" ? spec.tint : css(spec.tint); ctx.fillRect(-2, -2, W, H);
      ctx.restore();
    }
  }
  // what a textured face gets after the light: occlusion toward its foot (o.ao, 0..1), a lit top edge and a dark
  // foot line (o.bevel), a metal sheen band (o.spec); in face coordinates (u right, v down), w x h real px
  function faceFinish(ctx, o, w, h, lam) {
    if (o.ao) {
      const g = ctx.createLinearGradient(0, h * 0.55, 0, h);
      g.addColorStop(0, "rgba(10,8,6,0)"); g.addColorStop(1, `rgba(10,8,6,${0.55 * o.ao})`);
      ctx.fillStyle = g; ctx.fillRect(-1, h * 0.55, w + 2, h * 0.45 + 1);
    }
    if (o.bevel) {
      ctx.fillStyle = `rgba(255,244,220,${0.28 * (lam > 0 ? 1 : 0.5)})`; ctx.fillRect(-1, 0, w + 2, 0.9);
      ctx.fillStyle = "rgba(12,8,6,.35)"; ctx.fillRect(-1, h - 0.8, w + 2, 0.8);
    }
    if (o.spec && lam > 0.1) {
      const g = ctx.createLinearGradient(0, 0, w, h * 0.4);
      g.addColorStop(0.25, "rgba(255,250,235,0)"); g.addColorStop(0.42, `rgba(255,250,235,${0.32 * lam})`); g.addColorStop(0.58, "rgba(255,250,235,0)");
      ctx.fillStyle = g; ctx.fillRect(-1, -1, w + 2, h + 2);
    }
  }

  // a soft additive glow of one colour, full strength (Pen.glow draws it scaled and at its alpha)
  const GLOWS = new Map();
  function glowSprite(col) {
    let cv = GLOWS.get(col);
    if (cv) return cv;
    cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d"), q = g.createRadialGradient(32, 32, 0, 32, 32, 32), c = rgb(col);
    q.addColorStop(0, css(c, 1)); q.addColorStop(0.35, css(c, 0.45)); q.addColorStop(1, css(c, 0));
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    if (GLOWS.size > 400) GLOWS.clear();
    GLOWS.set(col, cv);
    return cv;
  }

  // ---------- the pen: a transform stack in real-world units and primitives that project, shade and depth-sort
  // mode "lit": drawn shaded and outlined, sorted back to front on flush() (or in call order with sort = false)
  // mode "shadow": drawn at once as flat black silhouettes thrown onto the ground (z = 0) along the light
  // p.marks: the named points the drawing marked (p.mark), for muzzles, hands, launch points and the like
  // p.emits: the emitters a live overlay asked for (p.emit), for smoke and steam the game spawns as particles
  class Pen {
    constructor(ctx, k, ox, oy, mode) {
      this.ctx = ctx; this.k = k; this.ox = ox; this.oy = oy; this.shadow = mode === "shadow";
      this.M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.st = []; this.items = []; this.sort = true; this.seq = 0;
      this.ol = Math.max(0.6, Math.min(1.4, k * 0.42));
      this.marks = {}; this.emits = []; this.lights = []; this.gctx = null;
      // part: the name of the part being drawn now (art sets it round a carried load and the like); only: when set,
      // only the primitives of that part are drawn (a unit's overlay, baked apart from its body: README, `over`)
      this.part = null; this.only = undefined;
    }
    push() { this.st.push(this.M.slice()); return this; }
    pop() { this.M = this.st.pop(); return this; }
    tr(x, y, z) { const m = this.M; m[3] += m[0] * x + m[1] * y + m[2] * z; m[7] += m[4] * x + m[5] * y + m[6] * z; m[11] += m[8] * x + m[9] * y + m[10] * z; return this; }
    _rot(i, j, a) { const m = this.M, c = Math.cos(a), s = Math.sin(a); for (let r = 0; r < 12; r += 4) { const u = m[r + i], v = m[r + j]; m[r + i] = c * u + s * v; m[r + j] = -s * u + c * v; } return this; }
    rz(a) { return this._rot(0, 1, a); }     // yaw: +x toward +y
    ry(a) { return this._rot(0, 2, -a); }    // pitch: positive a tips +x (the nose) down
    rx(a) { return this._rot(1, 2, a); }     // roll: positive a lifts +y
    sc(a, b, c) { const m = this.M; b = b == null ? a : b; c = c == null ? a : c; for (let r = 0; r < 12; r += 4) { m[r] *= a; m[r + 1] *= b; m[r + 2] *= c; } return this; }
    w(x, y, z) { const m = this.M; return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]; }
    wv(x, y, z) { const m = this.M; return [m[0] * x + m[1] * y + m[2] * z, m[4] * x + m[5] * y + m[6] * z, m[8] * x + m[9] * y + m[10] * z]; }
    // world (relative to the pen's origin) -> screen
    P(p) { const k = this.k; return this.shadow ? [this.ox + k * (p[0] + SHX * p[2]), this.oy + k * (p[1] + SHY * p[2]) * S] : [this.ox + k * p[0], this.oy + k * (p[1] * S - p[2] * C)]; }
    Pv(v) { const k = this.k; return this.shadow ? [k * (v[0] + SHX * v[2]), k * (v[1] + SHY * v[2]) * S] : [k * v[0], k * (v[1] * S - v[2] * C)]; }
    sp(x, y, z) { return this.P(this.w(x, y, z)); }                 // a local point on screen
    depth(p) { return p[1] * C + p[2] * S; }
    // g: a flat piece of ground (a yard, a plot), drawn into this.gctx when the view gives one (a building's ground
    // layer, graded like the terrain at dusk and night, so a yard is not lit brighter than the ground round it)
    add(d, f, g) {
      if (this.only !== undefined && this.part !== this.only) return;      // (baking one part of a drawing: see OV's overlays)
      if (g) { const ff = f; f = () => { const c = this.ctx; this.ctx = this.gctx; try { ff(); } finally { this.ctx = c; } }; }
      if (this.shadow || !this.sort) f(); else this.items.push({ d, s: this.seq++, f });
    }
    flush() { const it = this.items; this.items = []; it.sort((a, b) => a.d - b.d || a.s - b.s); for (const i of it) i.f(); }
    dOf(o, x, y, z) { return o && o.dp ? this.depth(this.w(o.dp[0], o.dp[1], o.dp[2])) + (o.db || 0) : this.depth(this.w(x, y, z)) + (o && o.db || 0); }
    // a named point of the model (local coordinates): a muzzle, a bow's nock, a caster's hand, a launch rail. The
    // view turns it into the map point and height a shot or an effect starts from, for this facing and frame.
    mark(name, x, y, z) { if (!this.shadow) { const w = this.w(x, y, z); this.marks[name] = { w, s: this.P(w) }; } return this; }
    // ask the game for particles at a local point: kind "smoke" | "darksmoke" | "steam" | "spark" | "ember", n per second
    emit(kind, x, y, z, n) { if (!this.shadow) { const w = this.w(x, y, z); this.emits.push({ kind, w, s: this.P(w), n: n == null ? 1 : n }); } return this; }
    // a light at a local point (oblique/lighting.js; README: Light): recorded with the drawing like a mark, so a baked
    // sprite carries its own lights and they follow every frame and facing exactly (a lit window in a body, a maw
    // glowing as it opens). r: radius (real px, scaled with the pen), col, a: strength 0..1; o: { night: only after
    // dark, cone: { yaw (local), spread, len }, glow: false (no source spot) }. Shown only at dusk and night.
    light(x, y, z, r, col, a, o) {
      if (this.shadow) return this;
      const w = this.w(x, y, z), m = this.M, k = Math.hypot(m[0], m[4], m[8]);
      const l = { x: w[0], y: w[1], z: w[2], r: r * k, col, a: a == null ? 1 : a, night: !!(o && o.night), glow: o ? o.glow : undefined };
      if (o && o.cone) { const d = this.wv(Math.cos(o.cone.yaw || 0), Math.sin(o.cone.yaw || 0), 0); l.cone = { yaw: Math.atan2(d[1], d[0]), spread: o.cone.spread, len: (o.cone.len || 80) * k }; }
      this.lights.push(l);
      return this;
    }

    // ellipsoid with semi-axes rx, ry, rz along the local axes. o.clip: [axis, a, b] keeps only the slab a..b along
    // that local axis (a band painted round a body: a belt, a saddle-cloth, armour stripes); o.flat: one colour;
    // o.a: alpha; o.ol: outline colour or false; o.glow; o.spec: a hot highlight (metal, glass, eyes); o.emit: unlit;
    // o.mat: a material laid over the shading (fur, bark, scales)
    ell(x, y, z, rx, ry, rz, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const c = this.w(x, y, z), A = [this.wv(rx, 0, 0), this.wv(0, ry, 0), this.wv(0, 0, rz)];
      const ctr = this.P(c), p = A.map((v) => this.Pv(v));
      const q11 = p[0][0] ** 2 + p[1][0] ** 2 + p[2][0] ** 2, q12 = p[0][0] * p[0][1] + p[1][0] * p[1][1] + p[2][0] * p[2][1], q22 = p[0][1] ** 2 + p[1][1] ** 2 + p[2][1] ** 2;
      const k11 = Math.sqrt(Math.max(1e-6, q11)), k21 = q12 / k11, k22 = Math.sqrt(Math.max(1e-6, q22 - k21 * k21));
      // the screen ellipse (for the outline): eigen-decomposition of the 2x2 shape matrix
      const tr2 = (q11 + q22) / 2, df = Math.sqrt(Math.max(0, ((q11 - q22) / 2) ** 2 + q12 * q12));
      const ea = Math.sqrt(Math.max(1e-6, tr2 + df)), eb = Math.sqrt(Math.max(1e-6, tr2 - df)), et = 0.5 * Math.atan2(2 * q12, q11 - q22);
      let clipPts = null;
      if (o.clip) {
        const [ax, a, b] = o.clip, R = [rx, ry, rz].map((r) => r * 1.6), corners = [];
        for (const t of [a, b]) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
          const q = [0, 0, 0]; q[ax] = t; q[(ax + 1) % 3] = s1 * R[(ax + 1) % 3]; q[(ax + 2) % 3] = s2 * R[(ax + 2) % 3];
          corners.push(this.P(this.w(x + q[0], y + q[1], z + q[2])));
        }
        clipPts = hull(corners);
      }
      const draw = () => {
        const ctx = this.ctx;
        ctx.save();
        if (o.clipPath) o.clipPath(ctx);
        if (clipPts) { ctx.beginPath(); clipPts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip(); }
        ctx.save();
        ctx.transform(k11, k21, 0, k22, ctr[0], ctr[1]);
        ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU);
        if (this.shadow) { ctx.fillStyle = "#000"; if (o.sa) ctx.globalAlpha = o.sa; ctx.fill(); ctx.restore(); ctx.restore(); return; }
        if (o.a != null) ctx.globalAlpha = o.a;
        if (o.emit) ctx.fillStyle = typeof col === "string" ? col : css(col);
        else if (o.flat) ctx.fillStyle = typeof o.flat === "string" ? o.flat : lit(col, o.lam == null ? 0.6 : o.lam);
        else {
          // the brightest point is where the surface normal faces the light: u = A^T L normalised, at A u
          let u = [dot(A[0], L), dot(A[1], L), dot(A[2], L)]; u = norm(u);
          const hx = u[0] * p[0][0] + u[1] * p[1][0] + u[2] * p[2][0], hy = u[0] * p[0][1] + u[1] * p[1][1] + u[2] * p[2][1];
          const h1 = hx / k11 * 0.82, h2 = (hy - k21 * hx / k11) / k22 * 0.82;
          const g = ctx.createRadialGradient(h1, h2, 0, h1 * 0.3, h2 * 0.3, 1.0);
          g.addColorStop(0, lit(col, o.spec ? 1.4 : 1)); g.addColorStop(o.spec ? 0.12 : 0.3, lit(col, 0.82)); g.addColorStop(0.62, lit(col, 0.45));
          g.addColorStop(0.88, lit(col, 0.08)); g.addColorStop(1, lit(col, -0.3));
          ctx.fillStyle = g;
        }
        ctx.fill();
        if (o.mat) {          // texture over the shading, in roughly real px across the body
          ctx.clip(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha *= o.matA == null ? 0.7 : o.matA;
          ctx.scale(1 / Math.max(k11 / this.k, 0.05) / Math.max(rx, 0.5), 1 / Math.max(k22 / this.k, 0.05) / Math.max(rz, 0.5));
          matFill(ctx, o.mat, 200, 200);
        }
        ctx.restore();
        if (o.ol !== false && !o.glow && !o.emit) {
          ctx.beginPath(); ctx.ellipse(ctr[0], ctr[1], ea, eb, et, 0, TAU);
          ctx.lineWidth = o.lw || this.ol; ctx.strokeStyle = o.ol || dark(col, o.a != null ? o.a * 0.85 : 0.8); ctx.stroke();
        }
        ctx.restore();
        if (o.after) o.after(ctx);
      };
      this.add(this.dOf(o, x, y, z), draw);
    }
    // a band painted round an ellipsoid (belt, saddle-cloth, armour stripe, seam): the part of the surface of the
    // ellipsoid (centre, semi-axes) whose local coordinate along `ax` lies between a and b, as a strip of facets
    band(x, y, z, rx, ry, rz, ax, a, b, col, o) {
      o = o || {};
      if (this.shadow) return;
      // (as many segments as its size on screen needs: a belt a few px across takes 10, a great dome 40)
      const scr = this.k * Math.max(Math.hypot(...this.wv(rx, 0, 0)), Math.hypot(...this.wv(0, ry, 0)), Math.hypot(...this.wv(0, 0, rz)));
      const R = [rx, ry, rz], N = Math.max(10, Math.min(40, Math.ceil(scr * TAU / 2.5) & ~1)), ring = (t) => {
        const f = Math.max(-1, Math.min(1, t / R[ax])), cr = Math.sqrt(1 - f * f), pts = [];
        for (let i = 0; i <= N; i++) {
          const th = i / N * TAU, q = [0, 0, 0];
          q[ax] = f; q[(ax + 1) % 3] = Math.cos(th) * cr; q[(ax + 2) % 3] = Math.sin(th) * cr;
          pts.push([x + q[0] * rx, y + q[1] * ry, z + q[2] * rz]);
        }
        return pts.map((p) => this.w(...p));
      };
      const A = ring(a), B = ring(b), cw = this.w(x, y, z), quads = [];
      for (let i = 0; i < N; i++) {
        const q = [A[i], A[i + 1], B[i + 1], B[i]], m = [0, 1, 2].map((j) => (q[0][j] + q[1][j] + q[2][j] + q[3][j]) / 4);
        let n = norm(cross(sub(q[2], q[0]), sub(q[3], q[1])));
        if (dot(n, sub(m, cw)) < 0) n = [-n[0], -n[1], -n[2]];
        if (dot(n, V) <= 0) continue;
        quads.push({ S: q.map((p) => this.P(p)), lam: dot(n, L), i });
      }
      if (!quads.length) return;
      this.add(this.dOf(o, x, y, z) + (o.db == null ? 0.01 : 0), () => {
        const ctx = this.ctx;
        for (const f of quads) {
          ctx.beginPath(); f.S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
          const c = o.emit ? css(rgb(col)) : lit(col, f.lam); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 0.7; ctx.stroke();
        }
        if (o.ol !== false) {
          ctx.lineWidth = o.lw || this.ol * 0.8; ctx.strokeStyle = o.ol || dark(col, 0.7);
          for (const f of quads) { ctx.beginPath(); ctx.moveTo(f.S[0][0], f.S[0][1]); ctx.lineTo(f.S[1][0], f.S[1][1]); ctx.moveTo(f.S[2][0], f.S[2][1]); ctx.lineTo(f.S[3][0], f.S[3][1]); ctx.stroke(); }
        }
      });
    }
    // a sphere (shorthand)
    ball(x, y, z, r, col, o) { this.ell(x, y, z, r, r, r, col, o); }

    // a limb / rod / barrel between two points: a capsule of radius r (o.r1: tapering to r1 at the far end, then the
    // ends are round only if o.round), shaded across its width like a cylinder; o.spec adds a metal glint line
    cap(x0, y0, z0, x1, y1, z1, r, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const a = this.w(x0, y0, z0), b = this.w(x1, y1, z1), r1 = o.r1 == null ? r : o.r1;
      const A = this.P(a), B = this.P(b), k = this.k;
      const draw = () => {
        const ctx = this.ctx;
        if (this.shadow) {
          ctx.fillStyle = "#000"; ctx.strokeStyle = "#000";
          if (r1 === r) { ctx.lineCap = "round"; ctx.lineWidth = 2 * r * k; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0] + 0.01, B[1]); ctx.stroke(); }
          else { taper(ctx, A, B, r * k, r1 * k, true); ctx.fill(); }
          return;
        }
        let ax = sub(b, a); const len = Math.hypot(ax[0], ax[1], ax[2]) || 1e-6; ax = [ax[0] / len, ax[1] / len, ax[2] / len];
        let u = cross(ax, V); if (Math.hypot(u[0], u[1], u[2]) < 1e-3) u = [1, 0, 0]; u = norm(u);
        const vd = dot(V, ax), wv = norm([V[0] - vd * ax[0], V[1] - vd * ax[1], V[2] - vd * ax[2]]);
        const us = this.Pv(u), ul = Math.hypot(us[0], us[1]) || 1, ux = us[0] / ul, uy = us[1] / ul;
        const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, rr = Math.max(r, r1) * k;
        let fill;
        if (o.emit) fill = typeof col === "string" ? col : css(col);
        else if (o.flat) fill = typeof o.flat === "string" ? o.flat : lit(col, 0.55);
        else {
          const g = ctx.createLinearGradient(mx - ux * rr, my - uy * rr, mx + ux * rr, my + uy * rr);
          for (const t of [0, 0.18, 0.36, 0.5, 0.64, 0.82, 1]) {
            const tau = t * 2 - 1, sq = Math.sqrt(Math.max(0, 1 - tau * tau)) * 0.92;
            const n = [tau * u[0] + sq * wv[0], tau * u[1] + sq * wv[1], tau * u[2] + sq * wv[2]];
            g.addColorStop(t, lit(col, dot(n, L) * (Math.abs(tau) > 0.9 ? 0.6 : 1) * (o.spec ? 1.25 : 1), o.a));
          }
          fill = g;
        }
        const olc = o.ol === false || o.emit ? null : (o.ol || dark(col, o.a != null ? o.a : 0.8)), lw = o.lw || this.ol;
        if (r1 === r && !o.butt) {
          ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0] + 0.01, B[1]);
          if (olc) { ctx.lineWidth = 2 * r * k + 2 * lw; ctx.strokeStyle = olc; ctx.stroke(); }
          ctx.lineWidth = 2 * r * k; ctx.strokeStyle = fill; ctx.stroke();
        } else {
          taper(ctx, A, B, r * k, r1 * k, !o.butt);
          ctx.fillStyle = fill; ctx.fill();
          if (olc) { ctx.lineWidth = lw; ctx.strokeStyle = olc; ctx.stroke(); }
        }
        if (o.spec && r * k > 0.9) {           // a thin hot glint along the lit side
          const gx = -ux * rr * 0.45, gy = -uy * rr * 0.45;
          ctx.beginPath(); ctx.moveTo(A[0] + gx, A[1] + gy); ctx.lineTo(B[0] + gx * (r1 / r), B[1] + gy * (r1 / r));
          ctx.lineCap = "round"; ctx.lineWidth = Math.max(0.5, r * k * 0.28); ctx.strokeStyle = "rgba(255,250,230,.55)"; ctx.stroke();
        }
      };
      this.add(this.dOf(o, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), draw);
    }
    // a chain of capsules through points [[x,y,z],...] with radii tapering from r0 to r1 (tails, bows, branches, vines)
    chain(pts, r0, r1, col, o) {
      const n = pts.length - 1;
      for (let i = 0; i < n; i++) {
        const ra = r0 + (r1 - r0) * i / n, rb = r0 + (r1 - r0) * (i + 1) / n;
        this.cap(...pts[i], ...pts[i + 1], ra, col, Object.assign({}, o, { r1: rb, round: true }));
      }
    }
    // a flat-colour line (straps, strings, cables), sorted at its midpoint
    seg(x0, y0, z0, x1, y1, z1, col, w, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const A = this.sp(x0, y0, z0), B = this.sp(x1, y1, z1);
      this.add(this.dOf(o, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), () => {
        const ctx = this.ctx; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]);
        ctx.lineCap = "round"; ctx.lineWidth = Math.max(0.5, w * this.k); ctx.strokeStyle = this.shadow ? "#000" : col; ctx.stroke();
      });
    }
    // a planar polygon (two-sided). o.decor(ctx, pass) draws on it in the frame o.frame = [origin, u, v] (local
    // points / directions; default: first point, first edge, and in-plane perpendicular) after the base fill; pass 0
    // is lit with the face, pass 1 (glow) is drawn after the light. o.back: the colour of the other side.
    // o.mat: a material laid over the face (in the same frame), o.ao / o.bevel / o.spec: see faceFinish (o.w, o.h:
    // the face's size in its frame, for those); o.emit: unlit
    poly(pts, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const W = pts.map((p) => this.w(p[0], p[1], p[2])), Sc = W.map((p) => this.P(p));
      let n = [0, 0, 0];
      for (let i = 0; i < W.length; i++) { const a = W[i], b = W[(i + 1) % W.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
      n = norm(n);
      let c = [0, 0, 0]; for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; }
      const facing = dot(n, V) >= 0, nn = facing ? n : [-n[0], -n[1], -n[2]];
      if (o.cull && !facing) return;
      const textured = o.decor || o.mat || o.ao || o.bevel || o.spec;
      const fr = textured && this._frame(o.frame || [pts[0], sub(pts[1], pts[0]), null], pts, n);
      const gnd = !!this.gctx && !this.shadow && o.gnd !== false && W.every((q) => q[2] < 0.8);    // (flat on the ground: o.gnd false keeps it with the body)
      this.add(this.dOf(o, c[0], c[1], c[2]), () => {
        const ctx = this.ctx;
        ctx.beginPath(); Sc.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
        if (this.shadow) { ctx.fillStyle = "#000"; ctx.fill(); return; }
        const base = !facing && o.back ? o.back : col, lam = dot(nn, L);
        if (o.a != null) ctx.globalAlpha = o.a;
        ctx.fillStyle = textured || o.emit ? css(rgb(base)) : o.grad ? o.grad(ctx, Sc, lam) : lit(base, lam); ctx.fill();
        if (textured) this._decor(ctx, Sc, fr, o, lam, facing);
        ctx.globalAlpha = 1;
        if (o.ol !== false) { ctx.beginPath(); Sc.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.lineWidth = o.lw || this.ol; ctx.strokeStyle = o.ol || dark(base, 0.7); ctx.lineJoin = "round"; ctx.stroke(); }
      }, gnd);
    }
    // the screen-affine frame of a face: local origin and unit directions u, v (v defaults to "down the face")
    _frame(fr, pts, n) {
      let [o, u, v] = fr;
      const wu = norm(this.wv(u[0], u[1], u[2]));
      let wvv;
      if (v) wvv = norm(this.wv(v[0], v[1], v[2]));
      else { const wn = norm(this.wv(...this._ln(pts))); wvv = norm(cross(wn, wu)); if (wvv[2] > 0 || (Math.abs(wvv[2]) < 1e-3 && wvv[1] < 0)) wvv = [-wvv[0], -wvv[1], -wvv[2]]; }
      const O = this.sp(o[0], o[1], o[2]), U = this.Pv(wu), Vv = this.Pv(wvv);
      // local units in the face are real units, so the scale is already in U and V (k per unit)
      return [U[0], U[1], Vv[0], Vv[1], O[0], O[1]];
    }
    _ln(pts) { let n = [0, 0, 0]; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return n; }
    // texture, decoration (pass 0), light, finish, glow decoration (pass 1), all clipped to the face
    _decor(ctx, Sc, fr, o, lam, facing) {
      ctx.save();
      ctx.beginPath(); Sc.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip();
      ctx.save(); ctx.transform(...fr);
      if (o.mat) matFill(ctx, o.mat, o.w, o.h);
      if (o.decor) o.decor(ctx, 0, facing);
      ctx.restore();
      if (!o.emit) { ctx.fillStyle = tintOf(lam); ctx.fill(); }
      ctx.save(); ctx.transform(...fr);
      if (o.ao || o.bevel || o.spec) faceFinish(ctx, o, o.w || 200, o.h || 30, lam);
      if (o.decor) o.decor(ctx, 1, facing);
      ctx.restore();
      ctx.restore();
    }
    // a box centred at (x, y, z) with half-sizes hx, hy, hz. o.cols: per-face colours; o.decor: per-face decoration
    // { f: front (+y), b: back (-y), e: east (+x), w: west (-x), t: top } drawn in face coordinates (u right as seen
    // from outside, v down; the top: u east, v south) with (ctx, w, h, pass). o.mat: a material for every face, or
    // per face { f, b, e, w, t }; o.ao, o.bevel, o.spec: see faceFinish (the top gets no occlusion)
    box(x, y, z, hx, hy, hz, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const P = (a, b, c) => [x + a * hx, y + b * hy, z + c * hz];
      const faces = [
        ["f", [P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], [0, 1, 0], 2 * hx, 2 * hz],
        ["b", [P(1, -1, 1), P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1)], [0, -1, 0], 2 * hx, 2 * hz],
        ["e", [P(1, 1, 1), P(1, -1, 1), P(1, -1, -1), P(1, 1, -1)], [1, 0, 0], 2 * hy, 2 * hz],
        ["w", [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], [-1, 0, 0], 2 * hy, 2 * hz],
        ["t", [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [0, 0, 1], 2 * hx, 2 * hy],
        ["d", [P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), P(-1, -1, -1)], [0, 0, -1], 2 * hx, 2 * hy],
      ];
      const vis = [];
      for (const [name, q, nl, fw, fh] of faces) {
        const n = norm(this.wv(...nl));
        if (!this.shadow && dot(n, V) <= 1e-4) continue;
        const Sc = q.map((p) => this.sp(...p));
        const O = Sc[0], U = this.Pv(norm(this.wv(...sub(q[1], q[0])))), Vv = this.Pv(norm(this.wv(...sub(q[3], q[0]))));
        // (a face only a few px across on the canvas gets its shaded colour alone: its texture, decor and finish
        // would be lost in it anyway, and they are most of the bake's cost)
        const area = Math.abs((Sc[2][0] - Sc[0][0]) * (Sc[3][1] - Sc[1][1]) - (Sc[3][0] - Sc[1][0]) * (Sc[2][1] - Sc[0][1])) / 2;
        vis.push({ name, S: Sc, lam: dot(n, L), fr: [U[0], U[1], Vv[0], Vv[1], O[0], O[1]], fw, fh, tiny: area < 30 });
      }
      this.add(this.dOf(o, x, y, z), () => {
        const ctx = this.ctx;
        for (const f of vis) {
          ctx.beginPath(); f.S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
          if (this.shadow) { ctx.fillStyle = "#000"; ctx.fill(); continue; }
          const c = (o.cols && o.cols[f.name]) || col, dec = o.decor && o.decor[f.name];
          const m = o.mat && (typeof o.mat === "string" || o.mat.name ? o.mat : o.mat[f.name]);
          const fin = f.name === "t" ? { bevel: o.bevel, spec: o.spec } : { ao: o.ao, bevel: o.bevel, spec: o.spec };
          if (!f.tiny && (dec || m || fin.ao || fin.bevel || fin.spec)) {
            ctx.fillStyle = css(rgb(c)); ctx.fill();
            ctx.save(); ctx.clip();
            ctx.save(); ctx.transform(...f.fr); if (m) matFill(ctx, m, f.fw, f.fh); if (dec) dec(ctx, f.fw, f.fh, 0); ctx.restore();
            ctx.beginPath(); f.S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
            if (!o.emit) { ctx.fillStyle = tintOf(f.lam); ctx.fill(); }
            ctx.save(); ctx.transform(...f.fr); faceFinish(ctx, fin, f.fw, f.fh, f.lam); if (dec) dec(ctx, f.fw, f.fh, 1); ctx.restore();
            ctx.restore();
          } else { ctx.fillStyle = o.emit ? css(rgb(c)) : lit(c, f.lam); ctx.fill(); }
          if (o.ol !== false) {
            ctx.beginPath(); f.S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
            ctx.lineWidth = o.lw || this.ol; ctx.strokeStyle = o.ol || dark(c, 0.75); ctx.lineJoin = "round"; ctx.stroke();
          }
        }
      });
    }
    // a vertical cylinder or frustum (radius r0 at z0, r1 at z1) round (x, y). o.top: the cap's colour (false: none);
    // o.topDecor(ctx, r) in the cap's own frame (x east, y south, real units); o.decor(ctx, at, pass) with
    // at(angle, z, fn): fn draws at that point of the wall (angle 0 faces the viewer, + toward the east) in a frame
    // of real units (x along the wall to the right, y down); o.dome: height of a dome on top (o.domeCol, o.domeMat);
    // o.mat: a material wrapped round the wall (o.matTop for the cap); o.ao: occlusion at the foot; o.spec: sheen
    vcyl(x, y, z0, z1, r0, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const r1 = o.r1 == null ? r0 : o.r1, k = this.k;
      const B = this.sp(x, y, z0), Tp = this.sp(x, y, z1);
      const slope = Math.atan2(r0 - r1, z1 - z0);
      this.add(this.dOf(o, x, y, (z0 + z1) / 2), () => {
        const ctx = this.ctx;
        if (this.shadow) {
          ctx.fillStyle = "#000";
          ctx.beginPath(); ctx.ellipse(B[0], B[1], r0 * k, r0 * k * S, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.ellipse(Tp[0], Tp[1], Math.max(0.1, r1 * k), Math.max(0.1, r1 * k * S), 0, 0, TAU); ctx.fill();
          const dx = Tp[0] - B[0], dy = Tp[1] - B[1], l = Math.hypot(dx, dy) || 1, px = -dy / l, py = dx / l;
          ctx.beginPath(); ctx.moveTo(B[0] + px * r0 * k, B[1] + py * r0 * k * S); ctx.lineTo(Tp[0] + px * r1 * k, Tp[1] + py * r1 * k * S);
          ctx.lineTo(Tp[0] - px * r1 * k, Tp[1] - py * r1 * k * S); ctx.lineTo(B[0] - px * r0 * k, B[1] - py * r0 * k * S); ctx.closePath(); ctx.fill();
          if (o.dome) { ctx.beginPath(); ctx.ellipse(Tp[0] + SHX * o.dome * k * 0.5, Tp[1] + SHY * o.dome * k * S * 0.5, r1 * k, r1 * k * S + o.dome * k * 0.3, 0, 0, TAU); ctx.fill(); }
          return;
        }
        // wall: left extreme down, along the front half of the bottom ellipse, up, back along the front of the top
        const wallPath = () => {
          ctx.beginPath();
          ctx.moveTo(Tp[0] - r1 * k, Tp[1]); ctx.lineTo(B[0] - r0 * k, B[1]);
          ctx.ellipse(B[0], B[1], r0 * k, r0 * k * S, 0, Math.PI, 0, true);
          ctx.lineTo(Tp[0] + r1 * k, Tp[1]);
          ctx.ellipse(Tp[0], Tp[1], Math.max(0.01, r1 * k), Math.max(0.01, r1 * k * S), 0, 0, Math.PI, false);
          ctx.closePath();
        };
        wallPath();
        const rm = Math.max(r0, r1) * k, cx = (B[0] + Tp[0]) / 2, y0s = Math.min(Tp[1], B[1]) - rm, hs = Math.abs(B[1] - Tp[1]) + rm * 2;
        const cs = Math.cos(slope), sn = Math.sin(slope);
        const lightAt = (t) => { const tau = t * 2 - 1, sq = Math.sqrt(1 - tau * tau); return (tau * L[0] + sq * L[1]) * cs + sn * L[2]; };
        if (o.decor || o.mat) {
          ctx.fillStyle = css(rgb(col)); ctx.fill();
          ctx.save(); ctx.clip();
          if (o.mat) {         // the texture wrapped round: in strips squeezed toward the silhouette's edges, as on a drum
            const strips = 12, hreal = z1 - z0;
            for (let i = 0; i < strips; i++) {
              const a0 = -Math.PI / 2 + i / strips * Math.PI, a1 = a0 + Math.PI / strips, xa = Math.sin(a0), xb = Math.sin(a1);
              const sx0 = cx + xa * rm, sw = (xb - xa) * rm, arcLen = (Math.PI / strips) * Math.max(r0, r1);
              ctx.save(); ctx.beginPath(); ctx.rect(sx0 - 0.3, y0s, sw + 0.6, hs); ctx.clip();
              ctx.translate(sx0, Tp[1]); ctx.scale(sw / arcLen, C * k);
              ctx.translate(-(i * arcLen), 0);
              matFill(ctx, o.mat, (i + 1) * arcLen + 2, hreal + Math.max(r0, r1) * 2);
              ctx.restore();
            }
          }
          const at = (ang, z, fn) => {
            const ca = Math.cos(ang); if (ca < 0.08) return;
            const rz = r0 + (r1 - r0) * (z - z0) / (z1 - z0 || 1);
            const p = this.sp(x + rz * Math.sin(ang), y + rz * ca, z);
            ctx.save(); ctx.transform(ca * k, -Math.sin(ang) * S * k, 0, C * k, p[0], p[1]);
            fn(ctx); ctx.restore();
          };
          if (o.decor) o.decor(ctx, at, 0);
          // light across the wall
          const g2 = ctx.createLinearGradient(cx - rm, 0, cx + rm, 0);
          for (const t of [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1]) g2.addColorStop(t, tintOf(lightAt(t)));
          if (!o.emit) { ctx.fillStyle = g2; ctx.fillRect(cx - rm - 2, y0s, rm * 2 + 4, hs); }
          if (o.ao) {
            const g3 = ctx.createLinearGradient(0, B[1] - (z1 - z0) * C * k * 0.4, 0, B[1] + r0 * k * S);
            g3.addColorStop(0, "rgba(10,8,6,0)"); g3.addColorStop(1, `rgba(10,8,6,${0.5 * o.ao})`);
            ctx.fillStyle = g3; ctx.fillRect(cx - rm - 2, y0s, rm * 2 + 4, hs);
          }
          if (o.spec) {
            const g4 = ctx.createLinearGradient(cx - rm, 0, cx + rm, 0);
            g4.addColorStop(0.2, "rgba(255,250,235,0)"); g4.addColorStop(0.3, "rgba(255,250,235,.3)"); g4.addColorStop(0.4, "rgba(255,250,235,0)");
            ctx.fillStyle = g4; ctx.fillRect(cx - rm - 2, y0s, rm * 2 + 4, hs);
          }
          if (o.decor) o.decor(ctx, at, 1);
          ctx.restore();
        } else {
          const g = ctx.createLinearGradient(cx - rm, 0, cx + rm, 0);
          for (const t of [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1]) g.addColorStop(t, o.emit ? css(rgb(col)) : lit(col, lightAt(t) * (o.spec && t > 0.2 && t < 0.4 ? 1.35 : 1)));
          ctx.fillStyle = g; ctx.fill();
          if (o.ao) {
            ctx.save(); ctx.clip();
            const g3 = ctx.createLinearGradient(0, B[1] - (z1 - z0) * C * k * 0.4, 0, B[1] + r0 * k * S);
            g3.addColorStop(0, "rgba(10,8,6,0)"); g3.addColorStop(1, `rgba(10,8,6,${0.5 * o.ao})`);
            ctx.fillStyle = g3; ctx.fillRect(cx - rm - 2, y0s, rm * 2 + 4, hs);
            ctx.restore();
          }
        }
        // (the texture's strips replaced the current path: outline the wall itself)
        if (o.ol !== false) { wallPath(); ctx.lineWidth = this.ol; ctx.strokeStyle = o.ol || dark(col, 0.75); ctx.stroke(); }
        if (o.top !== false && !o.dome) {
          ctx.beginPath(); ctx.ellipse(Tp[0], Tp[1], Math.max(0.01, r1 * k), Math.max(0.01, r1 * k * S), 0, 0, TAU);
          ctx.fillStyle = o.emit ? css(rgb(o.top || col)) : lit(o.top || col, L[2]); ctx.fill();
          if (o.topDecor || o.matTop) {
            ctx.save(); ctx.clip(); ctx.translate(Tp[0], Tp[1]); ctx.scale(k, k * S);
            if (o.matTop) { ctx.translate(-r1, -r1); matFill(ctx, o.matTop, r1 * 2, r1 * 2); ctx.translate(r1, r1); }
            if (o.topDecor) o.topDecor(ctx, r1);
            ctx.restore();
          }
          if (o.ol !== false) { ctx.lineWidth = this.ol; ctx.strokeStyle = o.ol || dark(o.top || col, 0.75); ctx.stroke(); }
        }
      });
      if (o.dome) this.dome(x, y, z1, r1, o.dome, o.domeCol || col, { db: 0.01, dp: [x, y, (z0 + z1) / 2], spec: o.spec, ol: o.domeOl, after: o.domeAfter, mat: o.domeMat });
    }
    // the upper half of an ellipsoid standing on the plane z (domes, mounds, huts)
    dome(x, y, z, r, h, col, o) {
      o = o || {};
      const Tp = this.sp(x, y, z), k = this.k;
      this.ell(x, y, z, r, r, h, col, Object.assign({}, o, {
        clipPath: this.shadow ? null : (ctx) => {
          ctx.beginPath(); ctx.rect(Tp[0] - r * k - 4, Tp[1] - h * k - r * k - 8, r * k * 2 + 8, h * k + r * k + 8);
          ctx.ellipse(Tp[0], Tp[1], r * k + 0.3, r * k * S + 0.3, 0, 0, TAU); ctx.clip("nonzero");
        },
      }));
    }
    // a vertical cone (r at z0 to a point at z1)
    cone(x, y, z0, z1, r, col, o) { this.vcyl(x, y, z0, z1, r, col, Object.assign({ r1: 0.001, top: false }, o)); }
    // walls round a plan (points [x, y] clockwise seen from above, x east / y south), each a one-sided face between
    // z0 and z1 with decor(ctx, w, h, i, pass) in face coordinates; o: options for every face (mat, ao, bevel, ...)
    walls(plan, z0, z1, col, decor, o) {
      for (let i = 0; i < plan.length; i++) {
        const a = plan[i], b = plan[(i + 1) % plan.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
        this.poly([[b[0], b[1], z1], [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0]], col, Object.assign({
          cull: true, frame: [[b[0], b[1], z1], [a[0] - b[0], a[1] - b[1], 0], [0, 0, -1]], w, h: z1 - z0,
          decor: decor ? (ctx, pass) => decor(ctx, w, z1 - z0, i, pass) : null,
        }, o));
      }
    }
    // a hip (mansard) roof over a plan: sloped faces from the plan at z0 up to the plan inset by `ins` at z1, then a
    // flat top. decor(ctx, w, slopeLen, i, pass) per sloped face; o.mat / o.topMat / o.topCol / o.topDecor(ctx, pass);
    // returns the inset plan
    hip(plan, ins, z0, z1, col, decor, o) {
      o = o || {};
      const xs = plan.map((q) => q[0]), ys = plan.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const inn = plan.map(([x, y]) => [x0 + ins + (x - x0) * (x1 - x0 - 2 * ins) / (x1 - x0), y0 + ins + (y - y0) * (y1 - y0 - 2 * ins) / (y1 - y0)]);
      this.poly(inn.map(([x, y]) => [x, y, z1]), o.topCol || col, { mat: o.topMat || o.mat, decor: o.topDecor, frame: [[0, 0, z1], [1, 0, 0], [0, 1, 0]], w: x1, h: y1 });
      for (let i = 0; i < plan.length; i++) {
        const a = plan[i], b = plan[(i + 1) % plan.length], A = inn[i], B = inn[(i + 1) % plan.length];
        const w = Math.hypot(b[0] - a[0], b[1] - a[1]), sl = Math.hypot(ins, z1 - z0);
        this.poly([[B[0], B[1], z1], [A[0], A[1], z1], [a[0], a[1], z0], [b[0], b[1], z0]], col, {
          cull: true, frame: [[B[0], B[1], z1], [A[0] - B[0], A[1] - B[1], 0], [b[0] - B[0], b[1] - B[1], z0 - z1]], w, h: sl,
          mat: o.mat, bevel: o.bevel, decor: decor ? (ctx, pass) => decor(ctx, w, sl, i, pass) : null,
        });
      }
      return inn;
    }
    // a gable roof over the rectangle x0..x1 / y0..y1 from the eaves at z0 to a ridge `rise` higher, its ridge running
    // along x (default) or along y (o.alongY): the two slopes and the two gable ends. o.mat for the slopes,
    // o.endCol / o.endMat / o.endDecor(ctx, w, h, pass) for the gable ends, o.over: how far the eaves overhang
    gable(x0, y0, x1, y1, z0, rise, col, o) {
      o = o || {};
      const ov = o.over || 0, z1 = z0 + rise;
      if (o.alongY) {
        const xm = (x0 + x1) / 2, sl = Math.hypot(xm - x0 + ov, rise);
        this.poly([[xm, y0 - ov, z1], [xm, y1 + ov, z1], [x0 - ov, y1 + ov, z0], [x0 - ov, y0 - ov, z0]], col, { mat: o.mat, bevel: o.bevel, frame: [[xm, y0 - ov, z1], [0, 1, 0], [-(xm - x0 + ov), 0, -rise]], w: y1 - y0 + 2 * ov, h: sl });
        this.poly([[xm, y1 + ov, z1], [xm, y0 - ov, z1], [x1 + ov, y0 - ov, z0], [x1 + ov, y1 + ov, z0]], col, { mat: o.mat, bevel: o.bevel, frame: [[xm, y1 + ov, z1], [0, -1, 0], [x1 + ov - xm, 0, -rise]], w: y1 - y0 + 2 * ov, h: sl });
        this.poly([[x0, y1, z0], [xm, y1, z1], [x1, y1, z0]], o.endCol || col, { mat: o.endMat, decor: o.endDecor ? (ctx, pass) => o.endDecor(ctx, x1 - x0, rise, pass) : null, frame: [[x0, y1, z1], [1, 0, 0], [0, 0, -1]], w: x1 - x0, h: rise });
      } else {
        const ym = (y0 + y1) / 2, sl = Math.hypot(y1 - ym + ov, rise);
        this.poly([[x0 - ov, ym, z1], [x1 + ov, ym, z1], [x1 + ov, y1 + ov, z0], [x0 - ov, y1 + ov, z0]], col, { mat: o.mat, bevel: o.bevel, frame: [[x0 - ov, ym, z1], [1, 0, 0], [0, y1 - ym + ov, -rise]], w: x1 - x0 + 2 * ov, h: sl });
        this.poly([[x1 + ov, ym, z1], [x0 - ov, ym, z1], [x0 - ov, y0 - ov, z0], [x1 + ov, y0 - ov, z0]], col, { cull: true, mat: o.mat, frame: [[x1 + ov, ym, z1], [-1, 0, 0], [0, -(ym - y0 + ov), -rise]], w: x1 - x0 + 2 * ov, h: sl });
        for (const [xx, sd] of [[x0, -1], [x1, 1]]) this.poly([[xx, y1, z0], [xx, ym, z1], [xx, y0, z0]], o.endCol || col, { mat: o.endMat, decor: o.endDecor ? (ctx, pass) => o.endDecor(ctx, y1 - y0, rise, pass) : null, frame: [[xx, sd > 0 ? y1 : y0, z1], [0, sd > 0 ? -1 : 1, 0], [0, 0, -1]], w: y1 - y0, h: rise });
      }
    }
    // a 2D drawing (smoke, sparks, flashes, glows) at a local point, in screen pixels scaled by the zoom
    at(x, y, z, fn, o) {
      if (this.shadow && !(o && o.shadow)) return;
      const p = this.sp(x, y, z);
      this.add(this.dOf(o, x, y, z), () => { const ctx = this.ctx; ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(this.k, this.k); fn(ctx); ctx.restore(); });
    }
    // an additive glow
    // (a sprite per colour, drawn at the glow's strength: live overlays draw dozens a frame, and a gradient made per
    // glow was most of their cost)
    glow(x, y, z, r, col, a, o) {
      if (!(a > 0.003) || !(r > 0)) return;
      this.at(x, y, z, (ctx) => {
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha *= Math.min(1, a);
        ctx.drawImage(glowSprite(col), -r, -r, r * 2, r * 2);
      }, o);
    }
    // rising puffs at a local point for live overlays (t: seconds): n puffs cycling up `rise` real px, drifting east
    // with the wind; dark coal smoke (o.dark) or pale steam. For lasting smoke over the map prefer p.emit.
    puffs(x, y, z, t, n, o) {
      o = o || {};
      const rise = o.rise || 40, size = o.size || 3.5, dk = o.dark;
      for (let i = 0; i < n; i++) {
        const k = (t * (o.rate || 0.35) + i / n) % 1, drift = k * k * (o.drift == null ? 14 : o.drift);
        this.at(x + drift + Math.sin(t + i * 2.1) * 1.6, y, z + k * rise, (ctx) => {
          const r = size + k * size * 2.2;
          ctx.fillStyle = dk ? `rgba(58,54,52,${0.5 * (1 - k)})` : `rgba(235,235,230,${0.42 * (1 - k)})`;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
          ctx.fillStyle = `rgba(255,250,240,${0.09 * (1 - k)})`; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.6, 0, TAU); ctx.fill();
        }, { db: 200 });
      }
    }
    // a muzzle flash at a local point, pointing along the local direction (dx, dy, dz): a hot core, a soft glow and a
    // short tongue of flame; k: 0..1 how fresh (1 at the shot)
    flash(x, y, z, dx, dy, dz, size, k) {
      if (k <= 0 || this.shadow) return;
      const a = this.sp(x, y, z), b = this.sp(x + dx * size * 2.2, y + dy * size * 2.2, z + dz * size * 2.2);
      this.add(1e6, () => {
        const ctx = this.ctx, kk = this.k;
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(a[0], a[1], 0, a[0], a[1], size * 2.2 * kk);
        g.addColorStop(0, `rgba(255,250,220,${k})`); g.addColorStop(0.4, `rgba(255,190,90,${0.6 * k})`); g.addColorStop(1, "rgba(255,120,40,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(a[0], a[1], size * 2.2 * kk, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,240,190,${k})`; ctx.lineWidth = size * 0.7 * kk; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.restore();
      });
    }
  }
  // a tapered capsule outline from A (radius ra) to B (radius rb), in screen pixels
  function taper(ctx, A, B, ra, rb, round) {
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1e-6, nx = -dy / l, ny = dx / l, ang = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(A[0] + nx * ra, A[1] + ny * ra); ctx.lineTo(B[0] + nx * rb, B[1] + ny * rb);
    if (round) ctx.arc(B[0], B[1], rb, ang + Math.PI / 2, ang - Math.PI / 2, true); else ctx.lineTo(B[0] - nx * rb, B[1] - ny * rb);
    ctx.lineTo(A[0] - nx * ra, A[1] - ny * ra);
    if (round) ctx.arc(A[0], A[1], ra, ang - Math.PI / 2, ang + Math.PI / 2, true);
    ctx.closePath();
  }
  function hull(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  // two-bone IK: the joint between a (start) and b (end) with segment lengths l1, l2, bending toward `pole`
  function ik(a, b, l1, l2, pole) {
    let d = sub(b, a); let dl = Math.hypot(d[0], d[1], d[2]) || 1e-6;
    const dm = Math.min(dl, (l1 + l2) * 0.999); d = [d[0] / dl, d[1] / dl, d[2] / dl];
    const x = (l1 * l1 - l2 * l2 + dm * dm) / (2 * dm), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const pd = dot(pole, d); const pp = norm([pole[0] - pd * d[0], pole[1] - pd * d[1], pole[2] - pd * d[2]]);
    return [a[0] + d[0] * x + pp[0] * h, a[1] + d[1] * x + pp[1] * h, a[2] + d[2] * x + pp[2] * h];
  }
  // a two-segment leg or arm drawn as capsules from a to b bending toward pole; returns the joint
  function limb(p, a, b, l1, l2, pole, r1, r2, col, col2, o) {
    const j = ik(a, b, l1, l2, pole);
    p.cap(...a, ...j, r1, col, o); p.cap(...j, ...b, r2, col2 || col, o);
    return j;
  }
  // facade decoration painted in face coordinates (real px, x right, y down): use inside o.decor
  const DECO = {
    // an arched window: pass 0 the frame and dark glass, pass 1 the lamplight in it (o.square, o.dark, o.frame)
    win(ctx, x, y, w, h, pass, o) {
      o = o || {};
      const arch = o.square ? 0 : w / 2;
      const shape = (ix) => { ctx.beginPath(); ctx.moveTo(x + ix, y + h - ix); ctx.lineTo(x + ix, y + arch); if (arch) ctx.arc(x + w / 2, y + arch, w / 2 - ix, Math.PI, 0); else ctx.lineTo(x + w - ix, y + ix); ctx.lineTo(x + w - ix, y + h - ix); ctx.closePath(); };
      if (pass === 0) {
        ctx.fillStyle = o.frame || "#e8e0cc"; shape(-0.8); ctx.fill();
        ctx.fillStyle = "#2a2018"; shape(0.4); ctx.fill();
        ctx.fillStyle = o.frame || "#e8e0cc"; ctx.fillRect(x - 1.2, y + h, w + 2.4, 1.2);
        return;
      }
      if (o.dark) return;
      const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "rgba(255,226,150,.95)"); g.addColorStop(1, "rgba(240,160,70,.95)");
      ctx.fillStyle = g; shape(0.6); ctx.fill();
      ctx.strokeStyle = "rgba(60,40,20,.8)"; ctx.lineWidth = 0.45; ctx.beginPath(); ctx.moveTo(x + w / 2, y + 0.6); ctx.lineTo(x + w / 2, y + h - 0.6); ctx.moveTo(x + 0.6, y + h * 0.55); ctx.lineTo(x + w - 0.6, y + h * 0.55); ctx.stroke();
    },
    // a hanging banner in the owner's colour with a brass rod and a gear device
    banner(ctx, x, y, w, h, col) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w / 2, y + h - w * 0.45); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(x + w * 0.72, y, w * 0.28, h - w * 0.2);
      ctx.fillStyle = "#ecd08a"; ctx.fillRect(x - 0.6, y - 0.8, w + 1.2, 1.2);
      ctx.strokeStyle = "#ecd08a"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.4, w * 0.24, 0, TAU); ctx.stroke();
    },
    // a row of rivets along y from x0 to x1
    rivets(ctx, x0, y, x1, step, col) { ctx.fillStyle = col || "#d8c48a"; for (let x = x0; x <= x1; x += step) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill(); } },
    // a plate's lit top edge and four corner rivets
    plate(ctx, w, h, col) {
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(0, 0, w, 0.8);
      ctx.fillStyle = col || "#e8d6a8"; for (const [x, y] of [[0.9, 0.9], [w - 0.9, 0.9], [0.9, h - 0.9], [w - 0.9, h - 0.9]]) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill(); }
    },
    louvres(ctx, w, h) { ctx.fillStyle = "#2a2018"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#6a5a48"; for (let y = 0.6; y < h; y += 1.6) ctx.fillRect(0, y, w, 0.8); },
    // a glowing rune (Court): a ring with three strokes; for pass 1 (it shines through the light)
    rune(ctx, x, y, r, col, a) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = col || "#a0ffd0"; ctx.globalAlpha = a == null ? 0.9 : a; ctx.lineWidth = r * 0.22;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.moveTo(x, y - r * 0.7); ctx.lineTo(x, y + r * 0.7); ctx.moveTo(x - r * 0.6, y - r * 0.2); ctx.lineTo(x + r * 0.6, y + r * 0.3); ctx.stroke();
      ctx.restore();
    },
    // a gear outline as the current path (fill or stroke it), centred on 0, 0
    gear(ctx, r, teeth, inner) {
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) { const a = i / (teeth * 2) * TAU, rr = i % 2 ? r * inner : r; ctx.lineTo(Math.cos(a - 0.12) * rr, Math.sin(a - 0.12) * rr); ctx.lineTo(Math.cos(a + 0.12) * rr, Math.sin(a + 0.12) * rr); }
      ctx.closePath();
    },
  };

  // ---------- what a unit's draw(p, s) usually wants to know about its pose, in one object:
  // mv: walking; ph: the walk phase 0..1; t: seconds (for idle loops and spinning parts); fire: 0..1 through the attack
  // (0 = the shot leaves, the flash and the kick; -1 when not attacking); aim: in the attack pose at all (hold the
  // weapon up); cast: 0..1 through a cast (-1 otherwise); dead: 0..1 through the death (-1 otherwise)
  function pose(s) {
    const a = s.pose;
    return { mv: a === "walk", ph: a === "walk" ? s.f : 0, t: s.t + (a === "idle" ? 0 : 0), fire: a === "attack" ? s.f : -1, aim: a === "attack",
      cast: a !== "idle" && a !== "walk" && a !== "attack" && a !== "death" && a !== "fly" ? s.f : -1, dead: a === "death" ? s.f : -1, fly: a === "fly", col: s.col };
  }
  // ---------- running and galloping (the long gaits that keep the legs' cadence calm at the units' speeds)
  // A foot through the cycle (u 0..1; the other foot of a pair is half a cycle on, a beast's legs at their own
  // offsets): planted for the first `duty` of it, moving back over the ground at a steady rate from +A to -A (so the
  // feet don't slide when the unit's stride = 2 x A / duty x sc), then off the ground: the heel kicked up behind, the
  // knee driven through and the foot reaching out ahead for the next plant. With duty under a half both feet are off
  // the ground between plants (the moment of flight). Returns [x, lift].
  function runFoot(u, A, lift, duty) {
    u = ((u % 1) + 1) % 1;
    if (u < duty) return [A * (1 - 2 * u / duty), 0];
    const k = (u - duty) / (1 - duty), e = Math.max(0, Math.min(1, (k - 0.12) / 0.8)), s = e * e * (3 - 2 * e);
    return [-A - A * 0.22 * Math.sin(Math.min(1, k / 0.32) * Math.PI) + 2 * A * s, lift * Math.sin(Math.PI * Math.pow(k, 0.62))];
  }
  // the body's bob on a run: lowest as each foot of a pair is under it (mid-plant), highest in the flight between
  // plants; -1..1 (two dips a cycle)
  const runBob = (ph, duty) => -Math.cos((ph - duty / 2) * 2 * TAU);
  const runStride = (A, duty, sc) => 2 * A / duty * (sc || 1);
  // a body falling over in its death (f 0..1): tipped onto its side (sd: +1 right, -1 left) and sinking a little
  function fall(p, f, sd, h) {
    const k = Math.min(1, f * 1.6), e = k * k * (3 - 2 * k);
    p.tr(0, 0, -(h || 0) * 0.15 * e); p.rx((sd || 1) * e * 1.45);
  }
  // ---------- foliage: a round mass of leaves at (x, y, z) of radius r, painted as a shaded ball covered in leaf dabs
  // lit by their own normals; pal: five greens from shadow to sunlit (OB.LEAF has a few); seed: which dabs
  const LEAF = [["#1e3214", "#2e4a1c", "#3e6224", "#5a8030", "#7ea040"], ["#24361a", "#34502a", "#466a32", "#62883c", "#88a84c"],
    ["#2a2a14", "#46401c", "#6a5a26", "#94782e", "#c09a3c"], ["#3a1a10", "#5a2a14", "#8a3e1c", "#b85a24", "#e08a3a"], ["#1a2a24", "#2a4038", "#3e5a4c", "#5a7a66", "#8aa892"]];
  function foliage(p, x, y, z, r, pal, seed, o) {
    if (p.shadow) { p.ball(x, y, z, r * 0.95, "#000"); return; }
    p.at(x, y, z, (ctx) => {
      const R = rng(seed);
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
      g.addColorStop(0, pal[3]); g.addColorStop(0.5, pal[1]); g.addColorStop(1, pal[0]);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      const dabs = [];
      for (let i = 0; i < r * 5; i++) {
        const u = R() * 2 - 1, a = R() * TAU, sq = Math.sqrt(1 - u * u), n = [sq * Math.cos(a), sq * Math.sin(a), u];
        const dv = n[1] * C + n[2] * S; if (dv < -0.1) continue;
        dabs.push([dv, n[0] * r, (n[1] * S - n[2] * C) * r, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]]);
      }
      dabs.sort((a, b) => a[0] - b[0]);
      for (const [, sx, sy, lam] of dabs) {
        const c = lam > 0.55 ? pal[4] : lam > 0.25 ? pal[3] : lam > -0.1 ? pal[2] : pal[1], s = r * (0.16 + R() * 0.1);
        ctx.fillStyle = "rgba(10,20,6,.35)"; ctx.beginPath(); ctx.ellipse(sx + s * 0.25, sy + s * 0.35, s, s * 0.7, R() * 3, 0, TAU); ctx.fill();
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(sx, sy, s, s * 0.72, R() * 3, 0, TAU); ctx.fill();
      }
      if (o && o.flowers) for (let i = 0; i < r * 1.2; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.85; ctx.fillStyle = o.flowers[i % o.flowers.length]; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d * 0.9 - r * 0.1, 0.7 + R() * 0.5, 0, TAU); ctx.fill(); }
    }, o);
  }
  // ---------- the registry the art files fill (see README.md for every field)
  const UNITS = {}, BUILDINGS = {}, PROPS = {};
  const unit = (kind, def) => { UNITS[kind] = Object.assign({ kind }, def); };
  const building = (kind, def) => { BUILDINGS[kind] = Object.assign({ kind }, def); };
  const prop = (kind, def) => { PROPS[kind] = Object.assign({ kind }, def); };

  return {
    TAU, PITCH, S, C, V, L, SHX, SHY, Pen, rgb, css, mix, hex, sh, lit, tintOf, factor, dark, hash, rng, vnoise, fbm,
    ik, limb, hull, norm, dot, cross, sub, lerp3, yawOf, faceOf, PAL, DECO, matTile, matFill,
    UNITS, BUILDINGS, PROPS, unit, building, prop, pose, fall, foliage, LEAF, runFoot, runBob, runStride,
  };
})();
