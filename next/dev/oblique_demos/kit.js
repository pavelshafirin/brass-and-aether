// Brass & Aether, oblique view demos (dev/oblique_demos.html): the shared kit. Not loaded by the game.
//
// The idea that makes most demos generic: a RecPen records what a building's oblique art draws (oblique/bld_*.js),
// primitive by primitive ("pieces": a wall, a roof slope, a chimney, a foliage blob, a glow), with each piece's
// position and height, instead of drawing it at once. A demo can then replay the recording with any piece hidden,
// faded, moved, scaled, tinted or drawn as a blueprint line, in the art's own depth order. So "build it piece by
// piece", "grow it from the trunk out", "knock the chimney off" need no per-building art: the order and the look
// come from the art itself. In the game the replayed frames would be baked into a handful of sprites per stage.
//
// Also here: scenes (a patch of terrain painted by the game's own R.terrain, buildings, units), a particle system
// (smoke, steam, sparks, embers, dust, leaves, petals, motes, sap), flames, a low-resolution light buffer, the
// time-of-day grade, and the card renderer every topic uses.
"use strict";
const DM = (() => {
  const T = 32, { S, C, TAU, rgb, css } = OB;
  const GD = window.GAME_DATA;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));
  const hash = (i, j) => OB.hash(i | 0, j | 0, 7);
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

  // ------------------------------------------------------------------ the recording pen
  // extent of a primitive from its arguments: [x, y, zLow, zHigh] in the pen's local frame (a rough box is enough:
  // it orders and anchors the piece)
  // (the fifth number: the piece's front, its largest y, where a cut through it by height shows)
  const pz = (pts) => { let x = 0, y = 0, lo = 1e9, hi = -1e9, f = -1e9; for (const q of pts) { x += q[0] / pts.length; y += q[1] / pts.length; lo = Math.min(lo, q[2]); hi = Math.max(hi, q[2]); f = Math.max(f, q[1]); } return [x, y, lo, hi, f]; };
  const plan = (pl, z0, z1) => { let x = 0, y = 0, f = -1e9; for (const q of pl) { x += q[0] / pl.length; y += q[1] / pl.length; f = Math.max(f, q[1]); } return [x, y, z0, z1, f]; };
  const PRIM = {
    ell: (a) => [a[0], a[1], a[2] - a[5], a[2] + a[5], a[1] + a[4]],
    ball: (a) => [a[0], a[1], a[2] - a[3], a[2] + a[3], a[1] + a[3]],
    band: (a) => [a[0], a[1], a[2] - a[5], a[2] + a[5], a[1] + a[4]],
    cap: (a) => [(a[0] + a[3]) / 2, (a[1] + a[4]) / 2, Math.min(a[2], a[5]) - a[6], Math.max(a[2], a[5]) + a[6], Math.max(a[1], a[4]) + a[6]],
    chain: (a) => pz(a[0]),
    seg: (a) => [(a[0] + a[3]) / 2, (a[1] + a[4]) / 2, Math.min(a[2], a[5]), Math.max(a[2], a[5])],
    poly: (a) => pz(a[0]),
    box: (a) => [a[0], a[1], a[2] - a[5], a[2] + a[5], a[1] + a[4]],
    vcyl: (a) => [a[0], a[1], a[2], a[3], a[1] + a[4]],
    cone: (a) => [a[0], a[1], a[2], a[3], a[1] + a[4]],
    dome: (a) => [a[0], a[1], a[2], a[2] + a[4], a[1] + a[3]],
    walls: (a) => plan(a[0], a[1], a[2]),
    hip: (a) => plan(a[0], a[2], a[3]),
    gable: (a) => [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[4], a[4] + a[5], Math.max(a[1], a[3])],
    at: (a) => [a[0], a[1], a[2], a[2]],
    glow: (a) => [a[0], a[1], a[2], a[2]],
    puffs: (a) => [a[0], a[1], a[2], a[2]],
    flash: (a) => [a[0], a[1], a[2], a[2]],
  };
  const colOf = (name, a) => { for (const v of a) if (typeof v === "string" && (v[0] === "#" || v.startsWith("rgb"))) return v; return null; };
  class RecPen extends OB.Pen {
    constructor(k, ox, oy, mode, shared) { super(null, k, ox, oy, mode); this.rec = []; this.nest = 0; this.cur = null; this.sh = shared; }
    add(d, f) { this.rec.push({ d, s: this.seq++, f, pen: this, pc: this.cur, face: this.face }); }
  }
  for (const [name, ext] of Object.entries(PRIM)) {
    const orig = OB.Pen.prototype[name];
    RecPen.prototype[name] = function (...a) {
      if (this.nest++ === 0) {
        const e = ext(a), lo = this.w(e[0], e[1], e[2]), hi = this.w(e[0], e[1], e[3]), sh = this.sh, i = sh.n++;
        let pc = sh.pieces[i];
        if (!pc) {
          const s0 = this.P(lo), s1 = this.P(hi), col = colOf(name, a), yf = e[4] == null ? e[1] : e[4];
          const f0 = this.P(this.w(e[0], yf, e[2])), f1 = this.P(this.w(e[0], yf, e[3]));
          pc = sh.pieces[i] = { i, prim: name, grp: sh.grp, x: lo[0], y: lo[1], z0: Math.min(lo[2], hi[2]), z1: Math.max(lo[2], hi[2]), sx: s0[0], sy: s0[1], tx: s1[0], ty: s1[1], col,
            fy0: f0[1], fy1: f1[1],
            glow: name === "glow" ? { r: a[3], col: a[4], a: a[5] } : null };
          const c = col ? rgb(col) : null;
          pc.leafy = name === "at" || (c && c[1] > c[0] * 1.05 && c[1] > c[2] * 1.1);
        }
        this.cur = pc;
      }
      // a flat face also keeps its own front edge (screen y at its lowest and highest point there), so a cut by
      // height crosses each wall of a building where it should, front and back
      let face = null;
      if (name === "poly") {
        const W = a[0].map((q) => this.w(q[0], q[1], q[2])), lo = Math.min(...W.map((q) => q[2])), hi = Math.max(...W.map((q) => q[2]));
        const ym = Math.max(...W.map((q) => q[1])), xm = W.reduce((s2, q) => s2 + q[0], 0) / W.length;
        face = { z0: lo, z1: hi, fy0: this.P([xm, ym, lo])[1], fy1: this.P([xm, ym, hi])[1] };
        if (hi - lo > 0.5) { const back = Math.min(...W.map((q) => q[1])); face.by1 = this.P([xm, back, hi])[1]; }
      }
      const prev = this.face; if (face) this.face = face;
      try { return orig.apply(this, a); } finally { this.nest--; this.face = prev; }
    };
  }
  // the screen y (canvas px) where a cut at height hz crosses an item (its face, else its piece): what is above it
  // is not built yet
  function cutY(it, hz) {
    const f = it.face || it.pc;
    if (!f || f.z1 - f.z0 < 0.5) return f && hz >= f.z0 ? -1e4 : 1e4;
    return f.fy0 + (f.fy1 - f.fy0) * clamp((hz - f.z0) / (f.z1 - f.z0), 0, 1);
  }

  // the canvas box round a building (as oblique/view.js sizes it, with room for pieces dropping in)
  function bldBox(d, n) {
    const h = d.h || 60;
    return { pl: 18 + (d.pad && d.pad.l || 0), pr: 18 + Math.max(16, h * OB.SHX * 0.6) + (d.pad && d.pad.r || 0), up: h * C + 36, dn: 12 };
  }
  // record a building kind: body (sorted by depth), turret (pointing `dir`), live overlay at rest (in call order),
  // the body's shadow; every piece numbered across the three
  const recCache = new Map();
  function record(kind, col, k, dir) {
    dir = dir == null ? 3 : dir;
    const key = kind + "|" + col + "|" + k + "|" + dir;
    if (recCache.has(key)) return recCache.get(key);
    const d = OB.BUILDINGS[kind], n = GD.buildings[kind].size * T, Dd = n / S, b = bldBox(d, n);
    const W = n + b.pl + b.pr, H = n + b.up + b.dn, ox = b.pl * k, oy = b.up * k;
    const sh = { n: 0, pieces: [], grp: "body" };
    const st = { col, n, s: n / T, D: Dd, t: 0, stage: "done", p: 1, v: "", e: null, work: false, fl: 0, face: 0, since: 99, hp: 1 };
    const body = new RecPen(k, ox, oy, "lit", sh); d.body(body, Object.assign({}, st));
    let tur = null;
    if (d.turret) {
      sh.grp = "turret"; tur = new RecPen(k, ox, oy, "lit", sh);
      tur.push(); tur.tr(d.turret.at[0], d.turret.at[1], d.turret.at[2]); tur.rz(OV.yawOfDir(dir));
      d.turret.draw(tur, { pose: "idle", f: 0, i: 0, n: 1, col, dir, yaw: OV.yawOfDir(dir) }); tur.pop();
    }
    let live = null;
    if (d.live) { sh.grp = "live"; live = new RecPen(k, ox, oy, "lit", sh); d.live(live, Object.assign({}, st, { t: 1.3 })); }
    const total = sh.n;
    sh.n = 0; sh.grp = "body";
    const shadow = new RecPen(k, ox, oy, "shadow", sh); d.body(shadow, Object.assign({}, st, { shadow: true }));
    const bySort = (a, b) => a.d - b.d || a.s - b.s;
    const r = { kind, col, k, n, D: Dd, W, H, ox, oy, pl: b.pl, up: b.up, d, size: n / T, faction: GD.buildings[kind].faction,
      pieces: sh.pieces.slice(0, total), body: body.rec.sort(bySort), turret: tur ? tur.rec.sort(bySort) : [], live: live ? live.rec : [],
      shadow: shadow.rec, oblique: true };
    r.zMax = Math.max(...r.pieces.map((p) => p.z1));
    r.cx = n / 2; r.cy = Dd / 2;
    recCache.set(key, r);
    return r;
  }
  // a building with only top-down art, as the oblique view draws it (buildings/kit.js PAD round the footprint)
  function recordFallback(kind, col, k) {
    const key = "fb|" + kind + "|" + col + "|" + k;
    if (recCache.has(key)) return recCache.get(key);
    const s = GD.buildings[kind].size * T, pl = s * 0.32, up = s * 0.9, W = s * 1.87, H = s * 2.12;
    const full = canvas(W * k, H * k), g = full.getContext("2d");
    g.setTransform(k, 0, 0, k, pl * k, up * k);
    R.building(g, kind, col, s, 2, { face: 0, fl: 0 });
    const r = { kind, col, k, n: s, D: s / S, W, H, ox: pl * k, oy: up * k, pl, up, size: s / T, faction: GD.buildings[kind].faction, full, oblique: false, pieces: [], zMax: s * 0.9 / C };
    recCache.set(key, r);
    return r;
  }

  // ---- replay
  // vis(piece) -> false/null (hidden), true (as drawn), or { a, dx, dy, sc, rot (about the piece's ground anchor or
  // o.ax/o.ay, canvas px), tint: [r, g, b, alpha] laid over every fill, blue: blueprint lines, glowA }
  const bound = new WeakMap();
  function proxyFor(g, o) {
    let m = bound.get(g); if (!m) { m = {}; bound.set(g, m); }
    const tint = o.tint ? css(o.tint, o.tint[3]) : null, a = o.a == null ? 1 : o.a, blue = o.blue;
    return new Proxy(g, {
      get(t, p) {
        if (p === "fill" || p === "fillRect") {
          return (...args) => {
            if (blue) { const fs = t.fillStyle; t.fillStyle = blue.fill; t[p](...args); t.fillStyle = fs; return; }
            t[p](...args);
            if (tint) { const fs = t.fillStyle, ga = t.globalAlpha, op = t.globalCompositeOperation; if (op === "lighter") return; t.fillStyle = tint; t.globalAlpha = a; t[p](...args); t.fillStyle = fs; t.globalAlpha = ga; }
          };
        }
        if (p === "stroke" && blue) return (...args) => { const ss = t.strokeStyle, lw = t.lineWidth; t.strokeStyle = blue.line; t.lineWidth = Math.max(lw, blue.w || 0.8); t.stroke(...args); t.strokeStyle = ss; t.lineWidth = lw; };
        if ((p === "drawImage" || p === "fillText") && blue) return () => {};
        const v = t[p];
        if (typeof v === "function") return m[p] || (m[p] = v.bind(t));
        return v;
      },
      set(t, p, v) {
        if (p === "globalAlpha") v *= a;
        if (blue && p === "globalCompositeOperation" && v === "lighter") v = "source-over";
        t[p] = v; return true;
      },
    });
  }
  function drawItem(g, it, v) {
    const pen = it.pen;
    if (v === true) { pen.ctx = g; it.f(); return; }
    const pc = it.pc || {};
    g.save();
    const cy = v.cut != null ? cutY(it, v.cut) : v.clipY;
    if (cy != null) { g.beginPath(); g.rect(-1e4, cy, 3e4, 3e4); g.clip(); }
    if (v.above != null) { const ay = cutY(it, v.above); g.beginPath(); g.rect(-1e4, ay - 3e4, 3e4, 3e4); g.clip(); }
    if (v.dx || v.dy) g.translate(v.dx || 0, v.dy || 0);
    if ((v.sc != null && v.sc !== 1) || v.rot || v.sy != null) {
      const ax = v.ax != null ? v.ax : pc.sx, ay = v.ay != null ? v.ay : pc.sy;
      g.translate(ax, ay); if (v.rot) g.rotate(v.rot); g.scale(v.sc == null ? 1 : v.sc, v.sy == null ? (v.sc == null ? 1 : v.sc) : v.sy); g.translate(-ax, -ay);
    }
    const plain = !v.tint && !v.blue && (v.a == null || v.a >= 0.999);
    if (plain) { pen.ctx = g; g.globalAlpha = 1; } else { pen.ctx = proxyFor(g, v); g.globalAlpha = v.a == null ? 1 : v.a; }
    it.f();
    g.restore();
    pen.ctx = g;
  }
  function replay(g, items, vis) {
    for (const it of items) {
      const v = vis ? vis(it.pc || {}, it) : true;
      if (!v || (v.a != null && v.a <= 0.01)) continue;
      drawItem(g, it, v);
    }
  }
  // a building drawn from its recording into its own canvas (reused per slot): shadow, body, turret, live at rest;
  // o: { vis(piece), shadowVis(piece), live: true (record's live pieces) / false, shadowA }
  function render(r, slot, o) {
    o = o || {};
    if (!slot.cv || slot.cv.width !== Math.ceil(r.W * r.k) || slot.cv.height !== Math.ceil(r.H * r.k)) { slot.cv = canvas(r.W * r.k, r.H * r.k); slot.sc = canvas(r.W * r.k, r.H * r.k); }
    const g = slot.cv.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, slot.cv.width, slot.cv.height); g.lineJoin = "round";
    if (!r.oblique) {
      if (!o.vis || o.vis({ i: 0, z0: 0, z1: r.zMax })) g.drawImage(r.full, 0, 0);
      return slot.cv;
    }
    if (o.shadowA !== 0) {
      const sg = slot.sc.getContext("2d"); sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, slot.sc.width, slot.sc.height);
      const sv = o.shadowVis || o.vis;
      replay(sg, r.shadow, sv ? (pc) => { const v = sv(pc); return v ? (v === true || v.a == null || v.a > 0.5 ? true : false) : false; } : null);
      g.globalAlpha = o.shadowA == null ? (r.d.shadowA == null ? 0.3 : r.d.shadowA) : o.shadowA; g.drawImage(slot.sc, 0, 0); g.globalAlpha = 1;
    }
    replay(g, r.body, o.vis); replay(g, r.turret, o.vis);
    if (o.live !== false) replay(g, r.live, o.liveVis || o.vis);
    return slot.cv;
  }
  // the finished building's static sprite (shadow, body, turret; no live) and its opaque mask, cached
  function full(r) {
    if (r.fullCv) return r.fullCv;
    if (!r.oblique) return (r.fullCv = r.full);
    const slot = {}; render(r, slot, { live: false });
    return (r.fullCv = slot.cv);
  }
  function solid(r) {     // the body without its shadow (for masks)
    if (r.solidCv) return r.solidCv;
    if (!r.oblique) return (r.solidCv = r.full);
    const slot = {}; render(r, slot, { live: false, shadowA: 0 });
    return (r.solidCv = slot.cv);
  }
  // the top of the sprite's opaque pixels per column (canvas px rows), for anchoring flames, smoke and bites
  function profile(r) {
    if (r.prof) return r.prof;
    const cv = solid(r), g = cv.getContext("2d"), w = cv.width, h = cv.height, data = g.getImageData(0, 0, w, h).data;
    const top = new Int16Array(w).fill(-1), bot = new Int16Array(w).fill(-1);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 60) { top[x] = y; break; }
      for (let y = h - 1; y >= 0; y--) if (data[(y * w + x) * 4 + 3] > 60) { bot[x] = y; break; }
    }
    return (r.prof = { top, bot, data, w, h });
  }
  const opaque = (r, x, y) => { const p = profile(r); x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < p.w && y < p.h && p.data[(y * p.w + x) * 4 + 3] > 60; };
  // a building's local point (x, y real, z) -> map px on the card
  const bpt = (b, x, y, z) => [b.ox * T + x, b.oy * T + y * S - z * C];
  // the recording's canvas px -> map px on the card
  const cpt = (b, r, cx, cy) => [b.ox * T - r.pl + cx / r.k, b.oy * T - r.up + cy / r.k];
  // draw a building canvas (from render/full) at its footprint on the card
  function put(g, b, r, cv, a) {
    if (a != null) g.globalAlpha = a;
    g.drawImage(cv, b.ox * T - r.pl, b.oy * T - r.up, r.W, r.H);
    if (a != null) g.globalAlpha = 1;
  }
  // the live overlay of a finished building, drawn now (clock hands, flags, glows, smoke emitters returned)
  function live(g, b, r, t, o) {
    if (!r.oblique || !r.d.live) return [];
    const p = new OB.Pen(g, 1, b.ox * T, b.oy * T, "lit");
    if (o && o.a != null) g.globalAlpha = o.a;
    r.d.live(p, { col: r.col, n: r.n, s: r.size, D: r.D, t: t + (b.id || 0), stage: "done", p: 1, v: "", e: null, work: !!(o && o.work), fl: 0, face: 0, since: 99, extra: null, hp: o && o.hp != null ? o.hp : 1 });
    p.flush();
    g.globalAlpha = 1;
    return p.emits.map((m) => [b.ox * T + m.w[0], b.oy * T + m.w[1] * S - m.w[2] * C, m.kind, m.n]);
  }
  // draw a finished building (body sprite, then the live overlay)
  function building(c, b, o) {
    const r = c.rec(b);
    put(c.g, b, r, full(r), o && o.a);
    if (!r.oblique) return [];
    return live(c.g, b, r, c.t, o);
  }

  // ------------------------------------------------------------------ units
  const POSE = { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 8, dur: 0.8, loop: true }, attack: { n: 4, dur: 0.3 }, death: { n: 6, dur: 0.9 } };
  function unitSt(d, pose, f) { const P = Object.assign({}, POSE[pose], d.poses && d.poses[pose]); const i = P.loop ? Math.floor(f * P.n) % P.n : Math.min(P.n - 1, Math.floor(f * P.n)); return { pose, i, f: P.n > 1 ? (P.loop ? i / P.n : i / (P.n - 1)) : 0, n: P.n, dur: P.dur || 1 }; }
  // u: { kind, x, y, face, col, fireT (s, card time) } at card time t; returns { box, muzzle: [x, y] map px, top }
  function unit(g, u, t, o) {
    const d = OB.UNITS[u.kind];
    o = o || {};
    if (!d) {
      g.save(); g.translate(u.x, u.y);
      g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(1.5, 2.5, 6, 4, 0, 0, TAU); g.fill();
      g.scale(1, R.TILT); g.rotate(u.face || 0); const s = R.unitScale(u.kind); g.scale(s, s);
      R.unit(g, u.kind, u.col, t, u.moving ? 1 : 0, t, 0); g.restore();
      return { muzzle: [u.x + Math.cos(u.face) * 8, u.y - 8], top: u.y - 16, hit: [u.x, u.y - 6] };
    }
    const dir = OV.dirOf(u.face || 0), since = u.fireT != null ? t - u.fireT : 99;
    const A = Object.assign({}, POSE.attack, d.poses && d.poses.attack);
    const v = d.variant ? String(d.variant({ face: u.face, turret: u.face, fl: 0 })) : "";
    let st;
    if (since >= 0 && since < A.dur) st = unitSt(d, "attack", since / A.dur);
    else if (u.aiming) st = unitSt(d, "attack", 0.999);
    else if (d.alt && d.poses && d.poses.fly) st = unitSt(d, "fly", ((t + (u.id || 0) * 0.37) / 0.8) % 1);
    else st = unitSt(d, "idle", ((t + (u.id || 0) * 0.61) / 2.4) % 1);
    const bob = d.alt ? Math.sin(t * 1.6 + (u.id || 0)) * 1.5 : 0;
    if (o.shadow !== false) {
      const sh = OV.unitShadow(u.kind, dir, st, v, true);
      g.globalAlpha = 0.28; g.drawImage(sh.cv, u.x - sh.ax / sh.k, u.y - sh.ay / sh.k, sh.cv.width / sh.k, sh.cv.height / sh.k); g.globalAlpha = 1;
    }
    const sp = OV.unitSprite(u.kind, u.col, dir, st, v, true);
    const x0 = u.x - sp.ax / sp.k, y0 = u.y - sp.ay / sp.k + bob;
    if (!o.noBody) g.drawImage(sp.cv, x0, y0, sp.cv.width / sp.k, sp.cv.height / sp.k);
    const spa = OV.unitSprite(u.kind, u.col, dir, unitSt(d, "attack", 0), v, true), m = spa.marks.muzzle;
    const muzzle = m ? [u.x + m.w[0], u.y + m.w[1] * S - m.w[2] * C + bob] : [u.x, u.y - 10];
    const hz = (d.hit != null ? d.hit : (d.top || 24) * 0.55) * (d.sc || 1) + (d.alt || 0);
    return { sp, x0, y0, muzzle, top: u.y - (d.top || 24) * (d.sc || 1) * C - (d.alt || 0) * C, hit: [u.x, u.y - hz * C + bob], dir, st, v };
  }

  // ------------------------------------------------------------------ particles
  // soft round puffs pre-rendered per colour (drawImage with alpha is the cheap way to draw smoke)
  const puffCache = {};
  function puff(col) {
    if (puffCache[col]) return puffCache[col];
    const cv = canvas(64, 64), g = cv.getContext("2d"), c = rgb(col), gr = g.createRadialGradient(28, 26, 2, 32, 32, 31);
    gr.addColorStop(0, css(c.map((v) => Math.min(255, v + 26)), 0.95)); gr.addColorStop(0.55, css(c, 0.7)); gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (puffCache[col] = cv);
  }
  const lightCache = {};
  function lightSprite(col) {
    if (lightCache[col]) return lightCache[col];
    const cv = canvas(64, 64), g = cv.getContext("2d"), c = rgb(col), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, css(c, 1)); gr.addColorStop(0.3, css(c, 0.55)); gr.addColorStop(0.65, css(c, 0.16)); gr.addColorStop(1, css(c, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (lightCache[col] = cv);
  }
  class Parts {
    constructor() { this.a = []; this.rnd = OB.rng(9); }
    clear() { this.a.length = 0; }
    add(p) { p.life = 0; if (this.a.length < 900) this.a.push(p); return p; }
    step(dt) {
      const a = this.a;
      for (let i = a.length - 1; i >= 0; i--) {
        const p = a[i]; p.life += dt;
        if (p.life >= p.max) { a[i] = a[a.length - 1]; a.pop(); continue; }
        p.vx += (p.ax || 0) * dt; p.vy += (p.ay || 0) * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.floor != null && p.y > p.floor) { p.y = p.floor; p.vy *= -0.3; p.vx *= 0.5; if (p.type === "sap") { p.type = "drop"; } }
      }
    }
    // draw the particles of the given types (all when omitted); lights (array) collects light sources
    draw(g, types, lights) {
      for (const p of this.a) {
        if (types && !types.includes(p.type)) continue;
        const f = p.life / p.max;
        switch (p.type) {
          case "smoke": case "dsmoke": case "steam": case "dust": {
            const r = p.r * (1 + f * (p.grow == null ? 2.2 : p.grow)), a = (p.a == null ? 0.5 : p.a) * (f < 0.12 ? f / 0.12 : 1 - (f - 0.12) / 0.88);
            g.globalAlpha = Math.max(0, a);
            g.drawImage(puff(p.col || (p.type === "dsmoke" ? "#2a2624" : p.type === "steam" ? "#f0f0ec" : p.type === "dust" ? "#b8a07a" : "#8a8580")), p.x - r, p.y - r, r * 2, r * 2);
            g.globalAlpha = 1; break;
          }
          case "spark": {
            g.globalCompositeOperation = "lighter"; g.strokeStyle = `rgba(255,${200 - f * 120 | 0},${90 - f * 60 | 0},${1 - f})`; g.lineWidth = p.w || 0.9;
            g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); g.globalCompositeOperation = "source-over";
            if (lights && f < 0.4) lights.push({ x: p.x, y: p.y, r: 10, col: "#ffb050", i: 0.25 });
            break;
          }
          case "ember": case "mote": case "drop": case "sap": {
            const tw = 0.6 + 0.4 * Math.sin(p.life * 17 + p.x), a = (1 - f) * tw, col = p.col || (p.type === "mote" ? "#c8ff90" : p.type === "ember" ? "#ffa040" : "#ffc040");
            g.globalCompositeOperation = "lighter"; g.globalAlpha = a;
            const s = (p.r || 1.2) * 3; g.drawImage(lightSprite(col), p.x - s, p.y - s, s * 2, s * 2);
            g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
            if (p.type === "drop" || p.type === "sap") { g.fillStyle = `rgba(255,190,70,${0.8 * (1 - f)})`; g.beginPath(); g.ellipse(p.x, p.y, p.r || 1, (p.r || 1) * (p.type === "drop" ? 0.5 : 1.4), 0, 0, TAU); g.fill(); }
            if (lights && p.lit) lights.push({ x: p.x, y: p.y, r: 14, col, i: 0.2 * a });
            break;
          }
          case "leaf": case "petal": case "chip": {
            const ang = p.rot + p.life * (p.spin || 3), sw = Math.sin(p.life * 4 + p.x) * 3;
            g.save(); g.translate(p.x + sw, p.y); g.rotate(ang); g.globalAlpha = f > 0.8 ? (1 - f) * 5 : 1;
            g.fillStyle = p.col || (p.type === "petal" ? "#e8b8e8" : p.type === "chip" ? "#3a3430" : "#7a9a3a");
            g.beginPath(); g.ellipse(0, 0, p.r || 1.6, (p.r || 1.6) * (p.type === "chip" ? 0.8 : 0.45) * Math.abs(Math.cos(p.life * 5)) + 0.3, 0, 0, TAU); g.fill();
            g.restore(); break;
          }
          case "ring": {
            g.strokeStyle = p.col || `rgba(210,190,150,${0.6 * (1 - f)})`; g.globalAlpha = 1 - f; g.lineWidth = 1.5 * (1 - f) + 0.3;
            g.beginPath(); g.ellipse(p.x, p.y, p.r * (0.3 + f), p.r * (0.3 + f) * S, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; break;
          }
          case "flash": {
            const a = (1 - f) * (p.a || 1); g.globalCompositeOperation = "lighter"; g.globalAlpha = a;
            const s = p.r * (0.6 + f * 0.8); g.drawImage(lightSprite(p.col || "#ffd080"), p.x - s, p.y - s, s * 2, s * 2);
            g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
            if (lights) lights.push({ x: p.x, y: p.y + (p.lh || 0), r: p.lr || p.r * 4, col: p.col || "#ffb060", i: (p.li || 1) * (1 - f) });
            break;
          }
        }
      }
    }
  }

  // a flame: a few layered tongues that lick upward and flicker; h its height (map px), at (x, y) its root
  function flame(g, x, y, h, t, seed, o) {
    o = o || {};
    const w = h * (o.w || 0.42);
    g.save(); g.translate(x, y);
    const tongues = o.n || 3;
    for (let layer = 0; layer < 3; layer++) {
      const col = layer === 0 ? "rgba(200,60,20,.75)" : layer === 1 ? "rgba(255,140,40,.85)" : "rgba(255,230,150,.9)", k = 1 - layer * 0.28;
      if (layer === 2) g.globalCompositeOperation = "lighter";
      g.fillStyle = col;
      for (let i = 0; i < tongues; i++) {
        const ph = seed * 3.7 + i * 2.1, fl = 0.75 + 0.25 * Math.sin(t * 13 + ph) + 0.12 * Math.sin(t * 29 + ph * 2);
        const hh = h * k * fl * (i === 0 ? 1 : 0.7), ww = w * k * (i === 0 ? 1 : 0.6), ox = (i - (tongues - 1) / 2) * w * 0.55 * k, lean = Math.sin(t * 5 + ph) * ww * 0.5 + (o.wind || 0) * hh;
        g.beginPath(); g.moveTo(ox - ww, 0);
        g.bezierCurveTo(ox - ww, -hh * 0.45, ox + lean - ww * 0.3, -hh * 0.7, ox + lean, -hh);
        g.bezierCurveTo(ox + lean + ww * 0.3, -hh * 0.7, ox + ww, -hh * 0.45, ox + ww, 0);
        g.closePath(); g.fill();
      }
    }
    g.restore();
  }

  // ------------------------------------------------------------------ time of day and the light buffer
  // tod 0 noon .. 0.5 dusk .. 1 night: the ambient light (what the world is multiplied by), a sky tint at the top,
  // how strongly lamps show
  function ambient(tod) {
    const K = [[0, [255, 252, 246]], [0.35, [255, 226, 196]], [0.55, [214, 150, 140]], [0.75, [112, 104, 156]], [1, [62, 76, 128]]];
    for (let i = 1; i < K.length; i++) if (tod <= K[i][0]) { const u = (tod - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return K[i - 1][1].map((v, j) => lerp(v, K[i][1][j], u)); }
    return K[K.length - 1][1];
  }
  const lampK = (tod) => smooth(0.2, 0.75, tod);
  // Light buffer: a low-resolution canvas (1/4 of map px) filled with the ambient light, lights added on top
  // ("lighter"), then multiplied over the world. Static lights can be baked into a cached copy; dynamic ones are
  // added per frame.
  class LightBuf {
    constructor() { this.s = 0.25; this.cv = null; }
    begin(x0, y0, w, h, amb) {
      const W = Math.ceil(w * this.s), H = Math.ceil(h * this.s);
      if (!this.cv || this.cv.width !== W || this.cv.height !== H) { this.cv = canvas(W, H); this.g = this.cv.getContext("2d"); }
      this.x0 = x0; this.y0 = y0; this.w = w; this.h = h;
      const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.fillStyle = css(amb); g.fillRect(0, 0, W, H);
      g.setTransform(this.s, 0, 0, this.s, -x0 * this.s, -y0 * this.s); g.globalCompositeOperation = "lighter";
    }
    // a light at map (x, y) of radius r, colour col, intensity i (0..1+); sq: squash (ground pools are ellipses)
    add(x, y, r, col, i, sq) {
      const g = this.g; g.globalAlpha = clamp(i, 0, 1);
      const ry = r * (sq || 1);
      g.drawImage(lightSprite(col), x - r, y - ry, r * 2, ry * 2);
      if (i > 1) { g.globalAlpha = clamp(i - 1, 0, 1); g.drawImage(lightSprite(col), x - r, y - ry, r * 2, ry * 2); }
      g.globalAlpha = 1;
    }
    apply(g) {
      g.save(); g.globalCompositeOperation = "multiply"; g.imageSmoothingEnabled = true;
      g.drawImage(this.cv, this.x0, this.y0, this.w, this.h); g.restore();
    }
  }

  // ------------------------------------------------------------------ scenes and terrain
  const terrCache = new Map();
  function terrain(sc, theme) {
    const key = sc.id + "|" + theme;
    if (terrCache.has(key)) return terrCache.get(key);
    const ter = new Uint8Array(sc.w * sc.h), lev = new Uint8Array(sc.w * sc.h);
    if (sc.ter) sc.ter(ter, lev);
    const cv = R.terrain(sc.w, sc.h, T, ter, lev, sc.seed || 7, theme, { oblique: true, tree: OV.terrainTree, C: OB.C });
    terrCache.set(key, cv);
    return cv;
  }

  return { cutY, T, S, C, TAU, clamp, ease, lerp, smooth, hash, canvas, RecPen, record, recordFallback, replay, render, full, solid, profile, opaque,
    bpt, cpt, put, live, building, unit, unitSt, Parts, puff, lightSprite, flame, ambient, lampK, LightBuf, terrain, GD };
})();
