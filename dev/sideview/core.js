// Oblique ("3/4", StarCraft-like) view sample: the projection and a tiny painter's-algorithm renderer of shaded 3D
// primitives drawn with canvas 2D. Not part of the game; loaded by dev/sideview.html.
//
// Coordinates
//   real world   x east, y south, z up, in game pixels (32 per tile)
//   map (sim)    (x, y * SIN): what the simulation works in. Ground tiles stay square on screen, as in StarCraft.
//   screen       (x, y * SIN - z * COS) * zoom: an orthographic camera looking north, pitched PITCH below the horizon
// So the map stays exactly what the sim uses (pathing, ranges, tiles unchanged); a unit's foot is drawn at its map
// position and everything with height rises from there. A round thing of radius r is r wide and r*SIN deep on screen.
//
// Light comes from the upper left of the screen (west-north-west, high), so shadows fall right and a little down.
"use strict";
const SV = (() => {
  const TAU = Math.PI * 2;
  const PITCH = 50 * Math.PI / 180, SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
  const V = [0, COS, SIN];                                         // toward the viewer
  const L = norm([-0.62, -0.34, 0.71]);                            // toward the sun
  const SHX = -L[0] / L[2], SHY = -L[1] / L[2];                    // shadow shift on the ground per unit of height (real)
  const AMB = 0.5, DIF = 0.62;

  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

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
  const COOL = [22, 26, 48], WARM = [255, 244, 214];
  // the colour of a surface of base colour c whose normal makes lam = n.L with the light
  const litCache = new Map();
  function lit(c, lam, a) {
    const q = Math.round(Math.max(-1, Math.min(1, lam)) * 24);
    const key = (Array.isArray(c) ? c.join(",") : c) + "|" + q + "|" + (a == null ? 1 : a);
    let s = litCache.get(key);
    if (s) return s;
    const f = AMB + DIF * Math.max(0, q / 24) - (q < 0 ? 0.06 * -q / 24 : 0);
    const v = f < 1 ? mix(c, COOL, 1 - f) : mix(c, WARM, (f - 1) * 0.9);
    s = css(v, a);
    if (litCache.size > 20000) litCache.clear();
    litCache.set(key, s);
    return s;
  }
  function factor(lam) { return AMB + DIF * Math.max(0, lam); }
  // lay the face's light over decoration drawn in plain colours (darkens to the cool shadow tone, lightens warm)
  function tint(ctx, lam, x, y, w, h) {
    const f = factor(lam);
    ctx.fillStyle = f < 1 ? css(COOL, 1 - f) : css(WARM, (f - 1) * 0.9);
    ctx.fillRect(x, y, w, h);
  }
  const dark = (c, a) => css(mix(c, [8, 6, 4], 0.62), a == null ? 0.85 : a);
  const shade = (c, k) => css(k < 0 ? mix(c, [0, 0, 0], -k) : mix(c, [255, 255, 255], k));

  // hash noise
  function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + (s | 0) * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15; }

  // ---------- the pen: a transform stack in real-world units and primitives that project, shade and depth-sort
  // mode "lit": drawn shaded and outlined, sorted back to front on flush() (or in call order with sort = false)
  // mode "shadow": drawn at once as flat black silhouettes thrown onto the ground (z = 0) along the light
  class Pen {
    constructor(ctx, k, ox, oy, mode) {
      this.ctx = ctx; this.k = k; this.ox = ox; this.oy = oy; this.shadow = mode === "shadow";
      this.M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.st = []; this.items = []; this.sort = true; this.seq = 0;
      this.ol = Math.max(0.6, Math.min(1.4, k * 0.42));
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
    P(p) { const k = this.k; return this.shadow ? [this.ox + k * (p[0] + SHX * p[2]), this.oy + k * (p[1] + SHY * p[2]) * SIN] : [this.ox + k * p[0], this.oy + k * (p[1] * SIN - p[2] * COS)]; }
    Pv(v) { const k = this.k; return this.shadow ? [k * (v[0] + SHX * v[2]), k * (v[1] + SHY * v[2]) * SIN] : [k * v[0], k * (v[1] * SIN - v[2] * COS)]; }
    sp(x, y, z) { return this.P(this.w(x, y, z)); }                 // a local point on screen
    depth(p) { return p[1] * COS + p[2] * SIN; }
    add(d, f) { if (this.shadow || !this.sort) f(); else this.items.push({ d, s: this.seq++, f }); }
    flush() { const it = this.items; this.items = []; it.sort((a, b) => a.d - b.d || a.s - b.s); for (const i of it) i.f(); }
    dOf(o, x, y, z) { return o && o.dp ? this.depth(this.w(o.dp[0], o.dp[1], o.dp[2])) + (o.db || 0) : this.depth(this.w(x, y, z)) + (o && o.db || 0); }

    // ellipsoid with semi-axes rx, ry, rz along the local axes. o.clip: [axis, a, b] keeps only the slab a..b along
    // that local axis (a band painted round a body: a belt, a saddle-cloth, armour stripes); o.flat: one colour;
    // o.a: alpha; o.ol: outline colour or false; o.glow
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
        if (o.flat) ctx.fillStyle = typeof o.flat === "string" ? o.flat : lit(col, o.lam == null ? 0.6 : o.lam);
        else {
          // the brightest point is where the surface normal faces the light: u = A^T L normalised, at A u
          let u = [dot(A[0], L), dot(A[1], L), dot(A[2], L)]; u = norm(u);
          const hx = u[0] * p[0][0] + u[1] * p[1][0] + u[2] * p[2][0], hy = u[0] * p[0][1] + u[1] * p[1][1] + u[2] * p[2][1];
          const h1 = hx / k11 * 0.82, h2 = (hy - k21 * hx / k11) / k22 * 0.82;
          const g = ctx.createRadialGradient(h1, h2, 0, h1 * 0.3, h2 * 0.3, 1.0);
          g.addColorStop(0, lit(col, o.spec ? 1.3 : 1)); g.addColorStop(0.3, lit(col, 0.82)); g.addColorStop(0.62, lit(col, 0.45));
          g.addColorStop(0.88, lit(col, 0.08)); g.addColorStop(1, lit(col, -0.3));
          ctx.fillStyle = g;
        }
        ctx.fill();
        ctx.restore();
        if (o.ol !== false && !o.glow) {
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
      const R = [rx, ry, rz], N = 40, ring = (t) => {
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
          const c = lit(col, f.lam); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 0.7; ctx.stroke();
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
    // ends are round only if o.round), shaded across its width like a cylinder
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
        if (o.flat) fill = typeof o.flat === "string" ? o.flat : lit(col, 0.55);
        else {
          const g = ctx.createLinearGradient(mx - ux * rr, my - uy * rr, mx + ux * rr, my + uy * rr);
          for (const t of [0, 0.18, 0.36, 0.5, 0.64, 0.82, 1]) {
            const tau = t * 2 - 1, sq = Math.sqrt(Math.max(0, 1 - tau * tau)) * 0.92;
            const n = [tau * u[0] + sq * wv[0], tau * u[1] + sq * wv[1], tau * u[2] + sq * wv[2]];
            g.addColorStop(t, lit(col, dot(n, L) * (Math.abs(tau) > 0.9 ? 0.6 : 1), o.a));
          }
          fill = g;
        }
        const olc = o.ol === false ? null : (o.ol || dark(col, o.a != null ? o.a : 0.8)), lw = o.lw || this.ol;
        if (r1 === r && !o.butt) {
          ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0] + 0.01, B[1]);
          if (olc) { ctx.lineWidth = 2 * r * k + 2 * lw; ctx.strokeStyle = olc; ctx.stroke(); }
          ctx.lineWidth = 2 * r * k; ctx.strokeStyle = fill; ctx.stroke();
        } else {
          taper(ctx, A, B, r * k, r1 * k, !o.butt);
          ctx.fillStyle = fill; ctx.fill();
          if (olc) { ctx.lineWidth = lw; ctx.strokeStyle = olc; ctx.stroke(); }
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
    poly(pts, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const W = pts.map((p) => this.w(p[0], p[1], p[2])), S = W.map((p) => this.P(p));
      let n = [0, 0, 0];
      for (let i = 0; i < W.length; i++) { const a = W[i], b = W[(i + 1) % W.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }
      n = norm(n);
      let c = [0, 0, 0]; for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; }
      const facing = dot(n, V) >= 0, nn = facing ? n : [-n[0], -n[1], -n[2]];
      if (o.cull && !facing) return;
      const fr = o.decor && this._frame(o.frame || [pts[0], sub(pts[1], pts[0]), null], pts, n);
      this.add(this.dOf(o, c[0], c[1], c[2]), () => {
        const ctx = this.ctx;
        ctx.beginPath(); S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
        if (this.shadow) { ctx.fillStyle = "#000"; ctx.fill(); return; }
        const base = !facing && o.back ? o.back : col, lam = dot(nn, L);
        if (o.a != null) ctx.globalAlpha = o.a;
        ctx.fillStyle = o.decor ? css(rgb(base)) : o.grad ? o.grad(ctx, S, lam) : lit(base, lam); ctx.fill();
        ctx.globalAlpha = 1;
        if (o.decor) this._decor(ctx, S, fr, o.decor, lam, facing);
        if (o.ol !== false) { ctx.beginPath(); S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.lineWidth = o.lw || this.ol; ctx.strokeStyle = o.ol || dark(base, 0.7); ctx.lineJoin = "round"; ctx.stroke(); }
      });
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
    _decor(ctx, S, fr, decor, lam, facing) {
      ctx.save();
      ctx.beginPath(); S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip();
      ctx.save(); ctx.transform(...fr); decor(ctx, 0, facing); ctx.restore();
      const f = factor(lam);
      ctx.fillStyle = f < 1 ? css(COOL, 1 - f) : css(WARM, (f - 1) * 0.9); ctx.fill();
      ctx.save(); ctx.transform(...fr); decor(ctx, 1, facing); ctx.restore();
      ctx.restore();
    }
    // a box centred at (x, y, z) with half-sizes hx, hy, hz. o.cols: per-face colours; o.decor: per-face decoration
    // { f: front (+y), b: back (-y), e: east (+x), w: west (-x), t: top } drawn in face coordinates (u right as seen
    // from outside, v down; the top: u east, v south) with (ctx, w, h, pass)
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
        const S = q.map((p) => this.sp(...p));
        const O = S[0], U = this.Pv(norm(this.wv(...sub(q[1], q[0])))), Vv = this.Pv(norm(this.wv(...sub(q[3], q[0]))));
        vis.push({ name, S, lam: dot(n, L), fr: [U[0], U[1], Vv[0], Vv[1], O[0], O[1]], fw, fh });
      }
      this.add(this.dOf(o, x, y, z), () => {
        const ctx = this.ctx;
        for (const f of vis) {
          ctx.beginPath(); f.S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
          if (this.shadow) { ctx.fillStyle = "#000"; ctx.fill(); continue; }
          const c = (o.cols && o.cols[f.name]) || col, dec = o.decor && o.decor[f.name];
          if (dec) {
            ctx.fillStyle = css(rgb(c)); ctx.fill();
            ctx.save(); ctx.clip();
            ctx.save(); ctx.transform(...f.fr); dec(ctx, f.fw, f.fh, 0); ctx.restore();
            ctx.beginPath(); f.S.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath();
            const fa = factor(f.lam); ctx.fillStyle = fa < 1 ? css(COOL, 1 - fa) : css(WARM, (fa - 1) * 0.9); ctx.fill();
            ctx.save(); ctx.transform(...f.fr); dec(ctx, f.fw, f.fh, 1); ctx.restore();
            ctx.restore();
          } else { ctx.fillStyle = lit(c, f.lam); ctx.fill(); }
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
    // of real units (x along the wall to the right, y down); o.dome: height of a dome on top (o.domeCol)
    vcyl(x, y, z0, z1, r0, col, o) {
      o = o || {};
      if (this.shadow && o.noShadow) return;
      const r1 = o.r1 == null ? r0 : o.r1, k = this.k;
      const B = this.sp(x, y, z0), T = this.sp(x, y, z1);
      const slope = Math.atan2(r0 - r1, z1 - z0);
      this.add(this.dOf(o, x, y, (z0 + z1) / 2), () => {
        const ctx = this.ctx;
        if (this.shadow) {
          ctx.fillStyle = "#000";
          ctx.beginPath(); ctx.ellipse(B[0], B[1], r0 * k, r0 * k * SIN, 0, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.ellipse(T[0], T[1], Math.max(0.1, r1 * k), Math.max(0.1, r1 * k * SIN), 0, 0, TAU); ctx.fill();
          const dx = T[0] - B[0], dy = T[1] - B[1], l = Math.hypot(dx, dy) || 1, px = -dy / l, py = dx / l;
          ctx.beginPath(); ctx.moveTo(B[0] + px * r0 * k, B[1] + py * r0 * k * SIN); ctx.lineTo(T[0] + px * r1 * k, T[1] + py * r1 * k * SIN);
          ctx.lineTo(T[0] - px * r1 * k, T[1] - py * r1 * k * SIN); ctx.lineTo(B[0] - px * r0 * k, B[1] - py * r0 * k * SIN); ctx.closePath(); ctx.fill();
          if (o.dome) { ctx.beginPath(); ctx.ellipse(T[0] + SHX * o.dome * k * 0.5, T[1] + SHY * o.dome * k * SIN * 0.5, r1 * k, r1 * k * SIN + o.dome * k * 0.3, 0, 0, TAU); ctx.fill(); }
          return;
        }
        // wall: left extreme down, along the front half of the bottom ellipse, up, back along the front of the top
        ctx.beginPath();
        ctx.moveTo(T[0] - r1 * k, T[1]); ctx.lineTo(B[0] - r0 * k, B[1]);
        ctx.ellipse(B[0], B[1], r0 * k, r0 * k * SIN, 0, Math.PI, 0, true);
        ctx.lineTo(T[0] + r1 * k, T[1]);
        ctx.ellipse(T[0], T[1], Math.max(0.01, r1 * k), Math.max(0.01, r1 * k * SIN), 0, 0, Math.PI, false);
        ctx.closePath();
        const rm = Math.max(r0, r1) * k, cx = (B[0] + T[0]) / 2;
        const g = ctx.createLinearGradient(cx - rm, 0, cx + rm, 0), cs = Math.cos(slope), sn = Math.sin(slope);
        for (const t of [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1]) {
          const tau = t * 2 - 1, sq = Math.sqrt(1 - tau * tau);
          g.addColorStop(t, o.decor ? "rgba(0,0,0,0)" : lit(col, (tau * L[0] + sq * L[1]) * cs + sn * L[2]));
        }
        if (o.decor) {
          ctx.fillStyle = css(rgb(col)); ctx.fill();
          ctx.save(); ctx.clip();
          const at = (ang, z, fn) => {
            const ca = Math.cos(ang); if (ca < 0.08) return;
            const rz = r0 + (r1 - r0) * (z - z0) / (z1 - z0 || 1);
            const p = this.sp(x + rz * Math.sin(ang), y + rz * ca, z);
            ctx.save(); ctx.transform(ca * k, -Math.sin(ang) * SIN * k, 0, COS * k, p[0], p[1]);
            fn(ctx); ctx.restore();
          };
          o.decor(ctx, at, 0);
          // light across the wall
          const g2 = ctx.createLinearGradient(cx - rm, 0, cx + rm, 0);
          for (const t of [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1]) {
            const tau = t * 2 - 1, sq = Math.sqrt(1 - tau * tau), f = factor((tau * L[0] + sq * L[1]) * cs + sn * L[2]);
            g2.addColorStop(t, f < 1 ? css(COOL, 1 - f) : css(WARM, (f - 1) * 0.9));
          }
          ctx.fillStyle = g2; ctx.fillRect(cx - rm - 2, Math.min(T[1], B[1]) - rm, rm * 2 + 4, Math.abs(B[1] - T[1]) + rm * 2);
          o.decor(ctx, at, 1);
          ctx.restore();
        } else { ctx.fillStyle = g; ctx.fill(); }
        if (o.ol !== false) { ctx.lineWidth = this.ol; ctx.strokeStyle = o.ol || dark(col, 0.75); ctx.stroke(); }
        if (o.top !== false && !o.dome) {
          ctx.beginPath(); ctx.ellipse(T[0], T[1], Math.max(0.01, r1 * k), Math.max(0.01, r1 * k * SIN), 0, 0, TAU);
          ctx.fillStyle = lit(o.top || col, L[2]); ctx.fill();
          if (o.topDecor) { ctx.save(); ctx.clip(); ctx.translate(T[0], T[1]); ctx.scale(k, k * SIN); o.topDecor(ctx, r1); ctx.restore(); }
          if (o.ol !== false) { ctx.lineWidth = this.ol; ctx.strokeStyle = o.ol || dark(o.top || col, 0.75); ctx.stroke(); }
        }
      });
      if (o.dome) this.dome(x, y, z1, r1, o.dome, o.domeCol || col, { db: 0.01, dp: [x, y, (z0 + z1) / 2], spec: o.spec, ol: o.domeOl, after: o.domeAfter });
    }
    // the upper half of an ellipsoid standing on the plane z (domes, mounds, huts)
    dome(x, y, z, r, h, col, o) {
      o = o || {};
      const T = this.sp(x, y, z), k = this.k;
      this.ell(x, y, z, r, r, h, col, Object.assign({}, o, {
        clipPath: this.shadow ? null : (ctx) => {
          ctx.beginPath(); ctx.rect(T[0] - r * k - 4, T[1] - h * k - r * k - 8, r * k * 2 + 8, h * k + r * k + 8);
          ctx.ellipse(T[0], T[1], r * k + 0.3, r * k * SIN + 0.3, 0, 0, TAU); ctx.clip("nonzero");
        },
      }));
    }
    // a vertical cone (r at z0 to a point at z1)
    cone(x, y, z0, z1, r, col, o) { this.vcyl(x, y, z0, z1, r, col, Object.assign({ r1: 0.001, top: false }, o)); }
    // a 2D drawing (smoke, sparks, flashes, glows) at a local point, in screen pixels scaled by the zoom
    at(x, y, z, fn, o) {
      if (this.shadow && !(o && o.shadow)) return;
      const p = this.sp(x, y, z);
      this.add(this.dOf(o, x, y, z), () => { const ctx = this.ctx; ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(this.k, this.k); fn(ctx); ctx.restore(); });
    }
    // an additive glow
    glow(x, y, z, r, col, a, o) {
      this.at(x, y, z, (ctx) => {
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r); const c = rgb(col);
        g.addColorStop(0, css(c, a)); g.addColorStop(0.35, css(c, a * 0.45)); g.addColorStop(1, css(c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      }, o);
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

  return { TAU, PITCH, SIN, COS, V, L, SHX, SHY, Pen, rgb, css, mix, lit, tint, factor, dark, shade, hash, rng, vnoise, fbm, ik, hull, norm, dot, cross, sub };
})();
