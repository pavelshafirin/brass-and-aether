// Brass & Aether, oblique view: Brass Concord buildings. One OB.building(kind, def) per kind; see oblique/README.md.
// Local frame: origin at the footprint's north-west corner on the ground, x east (0..n), y south (0..D = n / S real
// px), z up. body(p, st) is baked once per owner colour; live(p, st) is drawn every frame over it (smoke, glows,
// flags, clock hands, things in front of a turret); turret: { at, r, h, draw } is baked per direction and drawn
// between them. Keep within the height budget (README.md): nothing more than one tile (32 screen px = 49.8 real px
// of height at the footprint's back edge, more further forward: screen rise = z * C - y * S) above the back edge.
//
// The look follows the top-down Concord buildings (buildings/concord_a.js, concord_b.js, exemplars.js): soot-dark
// red brick with cream stone dressings, slate roofs in the owner's colour, riveted iron and brass, copper boilers,
// banded smokestacks, gauges and valve wheels, gas lamps, cobbled yards with a kerb in the owner's colour. Seen
// mostly from above, so the roofs carry the shape and the south facades carry the detail; walls stay short.
//
// Drawing order: the pen depth-sorts what it is given, which is right for things standing apart but not for parts
// leaning on one another (a dormer on a roof, a lamp before a wall). So each body is drawn in layers, back to front,
// and layer(p) flushes the pen between them: inside a layer the sort decides, between layers the order does.
// Each body is ground (the yard, baked flat) + parts; the parts' shadow is thrown onto the yard (shade), since the
// view's own shadow pass lies under the opaque yard.
"use strict";
(() => {
  const { TAU, PAL, DECO, sh, S, C, lerp3 } = OB;
  const STONE = PAL.stone, STONED = PAL.stoneDk, BRICK = PAL.brick, BRASS = PAL.brass, BRASSDK = PAL.brassDk, BRASSLT = PAL.brassLt;
  const IRON = PAL.iron, IRONDK = PAL.ironDk, COP = PAL.copper, VERD = PAL.verdigris, CREAM = "#e8dcc0";
  const LAMP = "#ffe0a0";
  const brick = { name: "brick" }, ashlar = { name: "ashlar" }, fstone = { name: "fieldstone" };
  const ironM = { name: "iron" }, copM = { name: "copper" };
  // slate (or riveted iron) in the owner's colour: the colour laid over the texture, as the top-down art does
  const slate = (col, a) => ({ name: "slate", tint: col, mode: "source-over", ta: a == null ? 0.42 : a });
  const ironT = (col, a) => ({ name: "iron", tint: col, mode: "source-over", ta: a == null ? 0.55 : a });
  const layer = (p) => p.flush();
  const work = (st) => !!st.work;
  const rnd = (i, s) => OB.hash(i, s || 0, 977);

  // ================================================================== the kit
  // the parts' shadow on the yard, clipped to the footprint (outside it the view's shadow pass already lies)
  function shade(p, st, parts) {
    if (st.shadow || !p.ctx) return;              // (a recording pen, as the demo page's, has no canvas: no yard shadow)
    layer(p);
    const g = p.ctx, cv = document.createElement("canvas"); cv.width = g.canvas.width; cv.height = g.canvas.height;
    const sp = new OB.Pen(cv.getContext("2d"), p.k, p.ox, p.oy, "shadow");
    parts(sp, Object.assign({}, st, { shadow: true }));
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(p.ox, p.oy, st.n * p.k, st.n * p.k); g.clip();
    g.globalAlpha = 0.3; g.drawImage(cv, 0, 0); g.restore();
  }
  // the finished body, broken by st.dmg (0..4) through the stage pen (see "stages" below); spec.kind names the
  // cache of its roof holes (where the live overlay puts its smoke)
  const HOLES = new Map();
  OB.CONCORD_HOLES = HOLES;            // (a body baked in view.js's worker sends its holes back to the page's copy)
  const bodyOf = (ground, parts, spec) => (p, st) => {
    const prev = CUR, lv = st.dmg || 0;
    CUR = { K: null, dmg: lv, seed: (spec && spec.seed) || 1, foot: [], holes: [] };
    try {
      ground(p, st); layer(p);
      shade(p, st, parts);
      parts(lv ? xpen(p, null, { lvl: lv, holes: CUR.holes }) : p, st);
      layer(p);
      if (lv) { rubble(p, lv, CUR.foot); layer(p); }
      if (lv && spec && !st.shadow) HOLES.set(spec.kind + "|" + st.n + "|" + lv, CUR.holes.slice());
    } finally { CUR = prev; }
  };
  // record a footprint's edges standing on the ground (for the footings while it is built and the rubble when broken)
  function footRec(p, pts, z0) {
    if (!p.ph || !CUR || z0 > 0.6 || !CUR.foot) return;
    const s = p.ph(); if (s.n !== "wall" && !s.foot) return;
    for (let i = 0; i + 1 < pts.length; i++) CUR.foot.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  }
  function areaRec(plan) { if (CUR && CUR.foot && CUR.dmg) (CUR.areas || (CUR.areas = [])).push(plan); }
  // decoration of a wall face: no lamplight in its openings while it is being built, damage painted over it
  const wallDecor = (dec, seed) => dec || dmgOf() ? (ctx, w, h, pass, ...r) => {
    if (pass && CUR && CUR.K && CUR.K.P < GLAZE) return;
    if (dec) dec(ctx, w, h, pass, ...r);
    if (pass === 0 && dmgOf()) scar(ctx, w, h, seed);
  } : null;
  // Soft light for the buildings' big faces. The view's light leaves a south wall at half its colour (it faces away
  // from the sun), which made the facades murky next to the top-down art; walls, roofs and blocks drawn with these
  // helpers keep the light's direction (west faces lit, east ones dark) at a gentler strength: the face is painted
  // unlit and a tint for a softened n.L is laid over its texture and dressings, under the lamplight of its windows.
  const softLam = (n) => 0.62 + 0.5 * (n[0] * OB.L[0] + n[1] * OB.L[1] + n[2] * OB.L[2]);
  function soft(n, o, w, h) {
    const tint = OB.tintOf(softLam(n)), dec = o && o.decor;
    return Object.assign({}, o, { emit: true, decor: (ctx, pass, facing) => { if (dec) dec(ctx, pass, facing); if (pass === 0) { ctx.fillStyle = tint; ctx.fillRect(-50, -50, (w || 400) + 100, (h || 400) + 100); } } });
  }
  function normalOf(pts) {
    let n = OB.norm(OB.cross(OB.sub(pts[1], pts[0]), OB.sub(pts[2], pts[0])));
    if (OB.dot(n, OB.V) < 0) n = n.map((q) => -q);
    return n;
  }
  // a softly lit polygon (see soft); o as for p.poly
  function spoly(p, pts, col, o) { o = o || {}; p.poly(pts, col, soft(normalOf(pts), o, o.w, o.h)); }
  // a south-facing wall from x0 to x1 at depth y, z0..z1, sorted by its foot; decor(ctx, w, h, pass) in face px
  function face(p, x0, x1, y, z0, z1, col, decor, o) {
    const w = x1 - x0, h = z1 - z0, dec = wallDecor(decor ? (ctx, ww, hh, pass) => decor(ctx, ww, hh, pass) : null, hz(x0, y, z1));
    footRec(p, [[x0, y], [x1, y]], z0);
    spoly(p, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], col, Object.assign({ frame: [[x0, y, z1], [1, 0, 0], [0, 0, -1]], w, h,
      dp: [(x0 + x1) / 2, y, z0], decor: dec ? (ctx, pass) => dec(ctx, w, h, pass) : null }, o));
  }
  // walls round a plan (clockwise from above), each face sorted by its foot (so what stands before it is drawn after)
  function walls(p, plan, z0, z1, col, decor, o) {
    footRec(p, plan.concat([plan[0]]), z0); areaRec(plan);
    if (p.K && !p.K.survey && p.K.P < ST.roof.b) shell(p, plan, z0, z1, col, o);
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (w < 0.01) continue;
      const n = [(b[1] - a[1]) / w, -(b[0] - a[0]) / w, 0];
      if (n[1] < -0.01) continue;                                                  // (faces turned away)
      const dec = wallDecor(decor ? (ctx, ww, hh, pass) => decor(ctx, ww, hh, i, pass) : null, hz(a[0] + b[0], a[1] + b[1], z1 + i));
      p.poly([[b[0], b[1], z1], [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0]], col, soft(n, Object.assign({
        cull: true, frame: [[b[0], b[1], z1], [a[0] - b[0], a[1] - b[1], 0], [0, 0, -1]], w, h: z1 - z0, dp: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z0],
        decor: dec ? (ctx, pass) => dec(ctx, w, z1 - z0, pass) : null,
      }, o), w, z1 - z0));
    }
  }
  // the inside of walls going up (seen over their tops until the roof closes them): the floor, the inner faces of
  // the walls turned away, and the walls' own tops (their thickness) at the course being laid
  function shell(p, plan, z0, z1, col, o) {
    const s = p.ph(); if (s.n !== "wall" && !s.foot) return;
    const zc = Math.min(z1, p.K.zc(s)); if (zc <= z0 + 0.3) return;
    const xs = plan.map((q) => q[0]), ys = plan.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), t = 2.4;
    const inn = plan.map(([x, y]) => [x0 + t + (x - x0) * (x1 - x0 - 2 * t) / (x1 - x0), y0 + t + (y - y0) * (y1 - y0 - 2 * t) / (y1 - y0)]);
    const raw = p.raw;
    raw.poly(inn.map(([x, y]) => [x, y, z0 + 0.25]), "#3a2c20", { mat: { name: "earth", scale: 0.6, a: 0.6 }, frame: [[0, 0, z0 + 0.25], [1, 0, 0], [0, 1, 0]], w: x1 + 10, h: y1 + 10, ol: false, dp: [(x0 + x1) / 2, y0, z0] });
    for (let i = 0; i < inn.length; i++) {
      const a = inn[i], b = inn[(i + 1) % inn.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 0.01) continue;
      if ((b[0] - a[0]) / w < 0.3) continue;                                        // only the inner faces turned south
      raw.poly([[a[0], a[1], zc], [b[0], b[1], zc], [b[0], b[1], z0], [a[0], a[1], z0]], sh(col, -0.35), { mat: o && o.mat, frame: [[a[0], a[1], zc], [b[0] - a[0], b[1] - a[1], 0], [0, 0, -1]], w, h: zc - z0, dp: [(a[0] + b[0]) / 2, a[1], z0], ao: 0.6 });
    }
    if (p.K.P < ST.roof.a) for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length], A = inn[i], Bq = inn[(i + 1) % inn.length];
      raw.poly([[a[0], a[1], zc], [b[0], b[1], zc], [Bq[0], Bq[1], zc], [A[0], A[1], zc]], sh(col, -0.08), { mat: o && o.mat, frame: [[a[0], a[1], zc], [b[0] - a[0], b[1] - a[1], 0], null], w: 60, h: 4, ol: "rgba(30,20,14,.5)", lw: 0.3, dp: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zc], db: 0.2 });
    }
  }
  // a hip (mansard) roof over a plan, softly lit: slopes from the plan at z0 up to the plan inset by ins at z1, then
  // a flat top. decor(ctx, w, slopeLen, i, pass) per slope; o.mat, o.topCol, o.topMat, o.topDecor(ctx, pass), o.bevel
  function roof(p, plan, ins, z0, z1, col, decor, o) { return under(p, "roof", () => roof0(p, plan, ins, z0, z1, col, decor, o)); }
  function roof0(p, plan, ins, z0, z1, col, decor, o) {
    o = o || {}; areaRec(plan);
    const xs = plan.map((q) => q[0]), ys = plan.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const inn = plan.map(([x, y]) => [x0 + ins + (x - x0) * (x1 - x0 - 2 * ins) / (x1 - x0), y0 + ins + (y - y0) * (y1 - y0 - 2 * ins) / (y1 - y0)]);
    if (o.topCol !== false) spoly(p, inn.map(([x, y]) => [x, y, z1]), o.topCol || col, { mat: o.topMat || o.mat, decor: o.topDecor, frame: [[0, 0, z1], [1, 0, 0], [0, 1, 0]], w: x1 + 50, h: y1 + 50 });
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length], A = inn[i], B = inn[(i + 1) % plan.length];
      const w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 0.01) continue;
      const pts = [[B[0], B[1], z1], [A[0], A[1], z1], [a[0], a[1], z0], [b[0], b[1], z0]];
      const nr = OB.norm(OB.cross(OB.sub(pts[1], pts[0]), OB.sub(pts[2], pts[0])));
      if (OB.dot(nr, OB.V) <= 0) continue;
      const sl = Math.hypot(Math.hypot(B[0] - b[0], B[1] - b[1]), z1 - z0);
      p.poly(pts, col, soft(nr, { cull: true, frame: [[B[0], B[1], z1], [A[0] - B[0], A[1] - B[1], 0], [b[0] - B[0], b[1] - B[1], z0 - z1]], w, h: sl,
        mat: o.mat, bevel: o.bevel, decor: decor ? (ctx, pass) => decor(ctx, w, sl, i, pass) : null }, w, sl));
    }
    return inn;
  }
  // a flat top (a lead roof, a deck, a paved floor) over a plan at height z; decor in plan coordinates
  function flat(p, plan, z, col, o) {
    spoly(p, plan.map(([x, y]) => [x, y, z]), col, Object.assign({ frame: [[0, 0, z], [1, 0, 0], [0, 1, 0]], w: 200, h: 200 }, o));
  }
  // a block (box) sorted by its front foot: x0..x1, y0..y1, z0..z1, its front and top softly lit
  function block(p, x0, y0, x1, y1, z0, z1, col, o) {
    o = o || {};
    const dec = o.decor || {}, w = x1 - x0, d = y1 - y0, h = z1 - z0, tf = OB.tintOf(softLam([0, 1, 0])), tt = OB.tintOf(softLam([0, 0, 1]));
    const sd = hz(x0 + x1, y1, z1), wd = wallDecor(dec.f, sd);
    if (z0 < 0.6 && w > 8 && d > 8 && h > 8) footRec(p, [[x0, y1], [x1, y1]], z0);
    if (w > 8 && d > 8 && h > 4) areaRec(rect(x0, y0, x1, y1));
    const wrap = (f, tint) => (ctx, ww, hh, pass) => { if (f) f(ctx, ww, hh, pass); if (pass === 0) { ctx.fillStyle = tint; ctx.fillRect(-2, -2, ww + 4, hh + 4); } };
    p.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w / 2, d / 2, h / 2, col, Object.assign({ dp: [(x0 + x1) / 2, y1, z0] }, o,
      o.hard ? {} : { emit: true, decor: Object.assign({}, dec, { f: wrap(h > 6 ? wd : dec.f, tf), t: wrap(dec.t, tt) }) }));
  }
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // a plan with its front corners cut by c (and its back ones by cb): clockwise from the north-west
  function chamf(x0, y0, x1, y1, c, cb) {
    cb = cb || 0;
    const pts = [[x0 + cb, y0], [x1 - cb, y0], [x1, y0 + cb], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + cb]];
    return pts.filter((q, i) => { const r = pts[(i + pts.length - 1) % pts.length]; return Math.abs(q[0] - r[0]) + Math.abs(q[1] - r[1]) > 0.01; });
  }

  // a brick facade's dressings (pass 0): a stone plinth, string courses, a cornice, quoins at the ends
  function dress(ctx, w, h, o) {
    o = o || {};
    const st = o.stone || STONE, pl = o.plinth || 3.5, co = o.cornice || 2.6;
    ctx.fillStyle = st; ctx.fillRect(0, h - pl, w, pl);
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, h - pl, w, 0.6);
    if (o.cornice !== false) { ctx.fillStyle = st; ctx.fillRect(0, 0, w, co); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(0, co, w, 0.7); for (let x = 1; x < w; x += 2.4) ctx.fillRect(x, co, 1, 1); }
    for (const y of o.courses || []) { ctx.fillStyle = st; ctx.fillRect(0, y, w, 1.6); ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(0, y + 1.6, w, 0.5); }
    if (o.quoins !== false) for (const right of [false, true]) for (let qy = co + 0.6, k = 0; qy < h - pl - 1; qy += 4.6, k++) {
      const qw = k % 2 ? 2.2 : 3.2, x = right ? w - qw : 0; ctx.fillStyle = st; ctx.fillRect(x, qy, qw, 4); ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(x, qy + 3.6, qw, 0.5);
    }
    if (o.soot) { const g = ctx.createLinearGradient(0, 0, 0, h * 0.6); g.addColorStop(0, "rgba(20,14,10,.3)"); g.addColorStop(1, "rgba(20,14,10,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h * 0.6); }
  }
  // a row of n windows across a face of width w (skipping any whose centre lies in a skip range), from y, h tall
  function winRow(ctx, w, y, h, n, pass, o) {
    o = o || {};
    const m = o.m || 0, sp = (w - m * 2) / n, ww = o.ww || Math.min(6, sp * 0.5);
    for (let j = 0; j < n; j++) {
      const cx = m + sp * (j + 0.5);
      if (o.skip && o.skip.some(([a, b]) => cx > a && cx < b)) continue;
      win(ctx, cx - ww / 2, y, ww, h, pass, { dark: o.dark ? o.dark(j) : (j * 7 + Math.round(y)) % 9 === 4, square: o.square, frame: o.frame });
      if (pass === 0 && o.lintel !== false) { ctx.fillStyle = o.frame || STONE; ctx.fillRect(cx - ww / 2 - 0.8, y - 1.4, ww + 1.6, 1); }
    }
  }
  // a brick smokestack: banded with riveted iron, a flared iron crown and a sooty mouth; returns the mouth's z
  // (broken at damage levels 3 and 4: the shaft snapped off part way up, its crown gone; stackTop says where)
  function stackTop(x, y, z0, z1, lv) {
    if (lv < 3 || OB.hash(Math.round(x), Math.round(y), 41) > (lv >= 4 ? 0.85 : 0.45)) return null;
    return z0 + (z1 - z0) * (0.5 + 0.25 * OB.hash(Math.round(x), Math.round(y), 43));
  }
  function stack(p, x, y, z0, z1, r, o) { return under(p, "stack", () => stack0(p, x, y, z0, z1, r, o)); }
  function stack0(p, x, y, z0, z1, r, o) {
    o = o || {};
    const zb = stackTop(x, y, z0, z1, dmgOf());
    if (zb != null) {
      const rb = r * (1 - 0.14 * (zb - z0) / (z1 - z0));
      p.vcyl(x, y, z0, zb, r, o.col || BRICK, { r1: rb, mat: o.mat || brick, top: "#3a2418", ao: 0.4, dp: [x, y + r, z0], topDecor: (c, rr) => { c.fillStyle = "#0c0806"; c.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = rr * (0.55 + 0.2 * OB.hash(i, Math.round(x), 5)); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); } });
      for (let z = z0 + (o.first || 10); z < zb - 3; z += o.band || 10) p.vcyl(x, y, z, z + 1.6, r * (1 - 0.14 * (z - z0) / (z1 - z0)) + 0.35, IRONDK, { top: false, dp: [x, y + r + 0.5, z] });
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + x; p.box(x + Math.cos(a) * rb * 0.8, y + Math.sin(a) * rb * 0.8, zb + 0.6 + (i % 2) * 0.8, 1, 0.6, 0.5, i % 2 ? BRICK : "#6a3a2a", { dp: [x, y + r + 0.6, zb] }); }
      return zb;
    }
    p.vcyl(x, y, z0, z1, r, o.col || BRICK, { r1: r * 0.86, mat: o.mat || brick, top: false, ao: 0.4, dp: [x, y + r, z0] });
    for (let z = z0 + (o.first || 10); z < z1 - 5; z += o.band || 10) {
      const rr = r * (1 - 0.14 * (z - z0) / (z1 - z0)) + 0.35;
      p.vcyl(x, y, z, z + 1.6, rr, IRONDK, { top: false, dp: [x, y + r + 0.5, z], decor: (ctx, at) => { for (let a = -1.2; a <= 1.25; a += 0.6) at(a, z + 1.6, (c) => { c.fillStyle = "#8a8a90"; c.fillRect(-0.3, -1.1, 0.6, 0.6); }); } });
    }
    const rt = r * 0.86;
    p.vcyl(x, y, z1 - 1, z1 + 3, rt + 0.6, IRONDK, { r1: rt + 1.4, top: "#0c0a09", dp: [x, y + r + 1, z1], topDecor: (ctx, rr) => { ctx.fillStyle = "#050404"; ctx.beginPath(); ctx.arc(0, 0, rr * 0.7, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(255,120,40,.12)"; ctx.beginPath(); ctx.arc(0, 0, rr * 0.4, 0, TAU); ctx.fill(); } });
    return z1 + 3;
  }
  // a riveted vertical tank or boiler (copper, brass, iron) with banded seams and a dome
  function tank(p, x, y, z0, z1, r, col, o) { under(p, "frame", () => tank0(p, x, y, z0, z1, r, col, o)); }
  function tank0(p, x, y, z0, z1, r, col, o) {
    o = o || {};
    p.vcyl(x, y, z0, z1, r, col, { mat: o.mat || (col === COP ? copM : col === BRASS ? "brass" : ironM), top: o.dome ? false : (o.top || sh(col, -0.2)), spec: true, ao: 0.3, dp: o.dp || [x, y + r, z0],
      decor: (ctx, at) => { const n = o.bands || Math.max(1, Math.floor((z1 - z0) / 8)); for (let i = 1; i <= n; i++) { const z = z0 + (z1 - z0) * i / (n + 1); for (let a = -1.4; a <= 1.45; a += 0.2) at(a, z, (c) => { c.fillStyle = "rgba(30,16,8,.55)"; c.fillRect(-1.2, -0.45, 2.4, 0.9); c.fillStyle = "rgba(255,236,190,.7)"; c.fillRect(-0.25, -0.25, 0.5, 0.5); }); } } });
    if (o.dome) p.dome(x, y, z1, r, o.dome, o.domeCol || col, { spec: true, dp: o.dp ? [o.dp[0], o.dp[1], o.dp[2] + 0.1] : [x, y + r, z1] });
  }
  // a horizontal boiler along x (on saddles), with seam bands and a brass dome on top
  function boilerX(p, x0, x1, y, z, r, col, o) { under(p, "frame", () => boilerX0(p, x0, x1, y, z, r, col, o)); }
  function boilerX0(p, x0, x1, y, z, r, col, o) {
    o = o || {};
    for (const x of [x0 + r * 0.8, x1 - r * 0.8]) block(p, x - 1.4, y - r * 0.8, x + 1.4, y + r * 0.8, z - r - 0.6, z - r * 0.3, IRONDK);
    p.cap(x0, y, z, x1, y, z, r, col, { spec: true, dp: [(x0 + x1) / 2, y + r, z] });
    for (let x = x0 + r; x < x1 - r * 0.6; x += o.band || 6) p.cap(x, y, z, x + 0.9, y, z, r + 0.3, sh(col, -0.25), { butt: true, dp: [x, y + r + 0.4, z] });
    if (o.dome !== false) p.vcyl((x0 + x1) / 2, y, z + r * 0.7, z + r + 1.5, 1.8, BRASS, { top: BRASSLT, spec: true, dp: [(x0 + x1) / 2, y + r + 1, z + r] });
  }
  // a pipe run through points, flanged at the bends
  // (bent and burst at damage levels 3 and 4: one length sags and breaks open)
  function pipe(p, pts, r, col, o) { under(p, "frame", () => pipe0(p, pts, r, col, o)); }
  function pipe0(p, pts, r, col, o) {
    col = col || COP;
    const lv = dmgOf(), bi = lv >= 3 ? Math.floor(OB.hash(Math.round(pts[0][0]), Math.round(pts[0][1]), pts.length) * (pts.length - 1)) : -1;
    for (let i = 0; i + 1 < pts.length; i++) {
      const A = pts[i], B = pts[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      if (i !== bi || L < 10) { p.cap(...A, ...B, r, col, Object.assign({ spec: true }, o)); continue; }
      const at = (u, dz) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u - dz];
      const m1 = at(0.46, 1.8 + lv * 0.4), m2 = at(0.56, 1.2);
      p.cap(...A, ...at(0.25, 0.6), r, col, Object.assign({ spec: true }, o)); p.cap(...at(0.25, 0.6), ...m1, r, col, Object.assign({ spec: true }, o));
      p.cap(...m2, ...B, r, col, Object.assign({ spec: true }, o));
      for (const m of [m1, m2]) p.ball(...m, r * 0.8, "#120c08", Object.assign({ ol: false, emit: true }, o, { db: ((o && o.db) || 0) + 0.2 }));
    }
    for (let i = 1; i + 1 < pts.length; i++) p.ball(...pts[i], r * 1.4, sh(col, -0.1), Object.assign({ spec: true }, o));
  }
  // a pressure gauge facing south (a 2D dial at a point; r real px)
  function gauge(p, x, y, z, r, o) { under(p, "trim", () => gauge0(p, x, y, z, r, o)); }
  function gauge0(p, x, y, z, r, o) {
    const na = -2.2 + (x * 0.37 % 1.6);
    p.at(x, y, z, (ctx) => {
      ctx.scale(1, C * 1.1);
      ctx.fillStyle = BRASSDK; ctx.beginPath(); ctx.arc(0.2, 0.3, r + 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(0, 0, r + 0.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#f4ecd8"; ctx.beginPath(); ctx.arc(0, 0, r - 0.3, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#b8322a"; ctx.lineWidth = r * 0.22; ctx.beginPath(); ctx.arc(0, 0, r * 0.68, -0.4, 0.5); ctx.stroke();
      ctx.strokeStyle = "#1a1410"; ctx.lineWidth = Math.max(0.35, r * 0.16); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(na) * r * 0.8, Math.sin(na) * r * 0.8); ctx.stroke();
    }, Object.assign({ db: 0.5 }, o));
  }
  // a red valve handwheel lying flat (or facing south with o.v)
  function valve(p, x, y, z, r, o) { under(p, "trim", () => valve0(p, x, y, z, r, o)); }
  function valve0(p, x, y, z, r, o) {
    o = o || {};
    p.at(x, y, z, (ctx) => {
      ctx.scale(1, o.v ? C : S);
      ctx.strokeStyle = "#3a0c08"; ctx.lineWidth = r * 0.55; ctx.beginPath(); ctx.arc(0.2, 0.25, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = "#c8382c"; ctx.lineWidth = r * 0.36; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.lineWidth = r * 0.2; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke(); }
      ctx.fillStyle = "rgba(255,210,190,.6)"; ctx.beginPath(); ctx.arc(-r * 0.5, -r * 0.6, r * 0.22, 0, TAU); ctx.fill();
    }, Object.assign({ db: 1 }, o));
  }
  // a gear in a south-facing plane (or flat with o.flat), turned by a: teeth, spokes, a hub, lit from the upper left
  function gearAt(p, x, y, z, r, n, a, col, o) { under(p, "trim", () => gearAt0(p, x, y, z, r, n, a, col, o)); }
  function gearAt0(p, x, y, z, r, n, a, col, o) {
    o = o || {};
    p.at(x, y, z, (ctx) => {
      ctx.scale(1, o.flat ? S : C);
      const path = () => { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const b = a + i / (n * 2) * TAU, rr = i % 2 ? r * 0.84 : r, d = TAU / (n * 4) * 0.55; ctx.lineTo(Math.cos(b - d) * rr, Math.sin(b - d) * rr); ctx.lineTo(Math.cos(b + d) * rr, Math.sin(b + d) * rr); } ctx.closePath(); };
      ctx.save(); ctx.translate(0.5, 0.8); path(); ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fill(); ctx.restore();
      path(); const g = ctx.createLinearGradient(-r, -r, r, r); g.addColorStop(0, sh(col, 0.45)); g.addColorStop(0.5, col); g.addColorStop(1, sh(col, -0.5));
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(20,12,6,.8)"; ctx.lineWidth = 0.5; ctx.stroke();
      if (r > 3.5 && o.spokes !== 0) {
        ctx.fillStyle = o.back || "#1a120a"; ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, TAU); ctx.fill();
        ctx.strokeStyle = sh(col, -0.1); ctx.lineWidth = r * 0.16; const ns = o.spokes || 5;
        for (let i = 0; i < ns; i++) { const b = a + i / ns * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(b) * r * 0.72, Math.sin(b) * r * 0.72); ctx.stroke(); }
        ctx.strokeStyle = sh(col, 0.25); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.66, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke();
      }
      ctx.fillStyle = sh(col, 0.1); ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(20,12,6,.8)"; ctx.lineWidth = 0.4; ctx.stroke();
      ctx.fillStyle = sh(col, 0.65); ctx.beginPath(); ctx.arc(-r * 0.06, -r * 0.06, r * 0.09, 0, TAU); ctx.fill();
    }, o);
  }
  // a gas lamp on an iron post (the light is drawn live: lampGlow)
  function lamp(p, x, y, h) { under(p, "trim", () => lamp0(p, x, y, h)); }
  function lamp0(p, x, y, h) {
    p.vcyl(x, y, 0, 1.6, 1.4, IRONDK, { top: IRON });
    p.cap(x, y, 1.6, x, y, h, 0.55, "#26262a", { dp: [x, y, 0] });
    p.box(x, y, h + 1.8, 1.4, 1.4, 1.8, LAMP, { emit: true, cols: { t: "#2a2a2e" }, ol: "#2a2a2e", dp: [x, y, 1] });
    p.cone(x, y, h + 3.6, h + 5.4, 2, "#26262a", { dp: [x, y, 1.1] });
  }
  const lampGlow = (p, x, y, h, t) => p.glow(x, y, h + 1.8, 9 * (0.93 + 0.07 * Math.sin(t * 7 + x)), "#ffc060", 0.5);
  // barrels, crates, a coal heap, sandbags: the clutter of a Concord yard
  function barrel(p, x, y, col) { under(p, "trim", () => p.vcyl(x, y, 0, 6, 2.8, col || "#6e4c2c", { mat: "planks", top: "#4a3220", topDecor: (c, r) => { c.strokeStyle = "#2a1a10"; c.lineWidth = 0.4; c.beginPath(); c.arc(0, 0, r * 0.75, 0, TAU); c.stroke(); }, decor: (ctx, at) => { for (const z of [1.4, 4.6]) for (let a = -1.4; a <= 1.45; a += 0.35) at(a, z, (c) => { c.fillStyle = "#2a2a2e"; c.fillRect(-0.6, -0.4, 1.2, 0.8); }); } })); }
  function crate(p, x, y, s, z) { under(p, "trim", () => p.box(x, y, (z || 0) + s, s, s, s, "#8a6a3e", { mat: "planks", decor: { f: (c, w, h) => { c.strokeStyle = "#3a2614"; c.lineWidth = 0.6; c.strokeRect(0.5, 0.5, w - 1, h - 1); c.beginPath(); c.moveTo(0.5, 0.5); c.lineTo(w - 0.5, h - 0.5); c.stroke(); }, t: (c, w, h) => { c.strokeStyle = "#3a2614"; c.lineWidth = 0.5; c.strokeRect(0.5, 0.5, w - 1, h - 1); } }, dp: [x, y + s, z || 0] })); }
  function coal(p, x, y, r) { under(p, "trim", () => coal0(p, x, y, r)); }
  function coal0(p, x, y, r) {
    p.ell(x, y, 0, r, r * 0.75, r * 0.5, "#1b1a1c", { lw: 0.5 });
    for (let i = 0; i < r * 1.6; i++) { const a = i * 2.4, d = r * 0.55 * Math.sqrt((i + 1) / (r * 1.6)); p.ball(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, r * 0.4 * (1 - d / r) + 1, 0.9 + (i % 3) * 0.3, "#2e2c30", { ol: false, spec: i % 4 === 0 }); }
  }
  function sandbags(p, x, y, n, rows, dirY) { under(p, "trim", () => sandbags0(p, x, y, n, rows, dirY)); }
  function sandbags0(p, x, y, n, rows, dirY) {
    for (let j = 0; j < (rows || 2); j++) for (let i = 0; i < n - j; i++) {
      const u = i * 5 + j * 2.5, bx = dirY ? x : x + u, by = dirY ? y + u : y;
      p.ell(bx, by, 1.4 + j * 2.4, dirY ? 1.8 : 2.7, dirY ? 2.7 : 1.8, 1.4, "#b09a6a", { dp: [bx, by + 2, j] });
    }
  }
  // a pole with a pennant in the owner's colour, waving (live)
  // (damage 3: the pole knocked askew, the pennant torn and hanging; 4: snapped off, the pennant lying on the stump)
  function flag(p, x, y, z, h, col, t, len, lv) {
    len = len || 9;
    if (lv >= 4) {
      p.cap(x, y, z, x + 0.6, y, z + h * 0.3, 0.45, BRASS, { flat: true, ol: false });
      p.cap(x + 0.6, y, z + h * 0.3, x + h * 0.55, y + 2, z + 0.6, 0.4, BRASS, { flat: true, ol: false });
      p.poly([[x + h * 0.3, y + 1, z + h * 0.18], [x + h * 0.55, y + 2.6, z + 0.5], [x + h * 0.4, y + 4, z + 0.4]], sh(col, -0.25), { back: sh(col, -0.4) });
      return;
    }
    const lean = lv >= 3 ? 0.42 : 0, tx = x + Math.sin(lean) * h, tz = z + Math.cos(lean) * h, droop = lv >= 3 ? 0.25 : 1;
    p.cap(x, y, z, tx, y, tz, 0.45, BRASS, { flat: true, ol: false });
    p.ball(tx, y, tz + 0.6, 0.8, BRASSLT, { ol: false });
    const w1 = Math.sin(t * 4 + x) * droop, w2 = Math.sin(t * 4 - 1.1 + x) * droop, L = lv >= 3 ? len * 0.6 : len, sag = lv >= 3 ? 3 : 0;
    p.poly([[tx, y, tz], [tx + L * 0.5, y + w1 * 1.4, tz - 0.3 + w2 * 0.4 - sag], [tx + L, y + w2 * 2, tz - 1.4 + w1 * 0.6 - sag * 2], [tx + L * 0.5, y + w1 * 1.4, tz - 4.6 - sag], [tx, y, tz - 5]], col, { back: sh(col, -0.3) });
    if (lv >= 2) p.poly([[tx + L * 0.55, y + w1 * 1.4, tz - 1 - sag], [tx + L * 0.8, y + w2 * 1.6, tz - 2 - sag * 1.5], [tx + L * 0.6, y + w1 * 1.4, tz - 3.4 - sag]], "#1a1410", { ol: false, back: "#1a1410" });
  }
  // a little figure (soldier, worker, marksman): legs, a coat, a head, a hat; o.step the stride
  function fig(p, x, y, coat, o) {
    o = o || {};
    const st = o.step || 0, z0 = o.z || 0, s = o.s || 1;
    p.cap(x - 0.6 * s, y, z0 + 3.4 * s, x - 0.6 * s + st, y, z0, 0.55 * s, "#1e1a22", { ol: false });
    p.cap(x + 0.6 * s, y, z0 + 3.4 * s, x + 0.6 * s - st, y, z0, 0.55 * s, "#1e1a22", { ol: false });
    p.ell(x, y, z0 + 5 * s, 1.4 * s, 1.1 * s, 2.2 * s, coat, { lw: 0.4 });
    p.ball(x, y, z0 + 8 * s, 0.95 * s, PAL.skin, { lw: 0.4 });
    if (o.hat !== false) p.vcyl(x, y, z0 + 8.6 * s, z0 + 10.4 * s, 0.85 * s, o.hat || "#1a1a22", { top: o.hat || "#26262e", ol: false });
    if (o.rifle) p.cap(x + 1.4 * s, y + 0.4, z0 + 3.5 * s, x + 1.9 * s, y + 0.2, z0 + 10 * s, 0.32 * s, "#3a2a18", { ol: false });
  }
  // a cobbled yard over the footprint, a stone kerb round it, a line in the owner's colour along the front
  function yard(p, st, o) {
    o = o || {};
    const W = st.n, D = st.D, col = st.col, x0 = 1.5, x1 = W - 1.5, y0 = o.y0 == null ? 2 : o.y0, y1 = D - 1.5;
    p.poly([[x0, y0, 0.1], [x1, y0, 0.1], [x1, y1, 0.1], [x0, y1, 0.1]], o.col || "#86807a", { mat: o.mat || { name: "cobbles", scale: 0.85 }, frame: [[x0, y0, 0.1], [1, 0, 0], [0, 1, 0]], w: W, h: D, ol: "rgba(40,36,30,.5)", decor: (ctx, pass) => {
      if (pass) return;
      // wheel ruts and wear toward the door, drain grates, oil stains, a darker margin along the kerb
      ctx.fillStyle = "rgba(30,26,22,.16)";
      for (const rx of o.ruts || []) { ctx.fillRect(rx - 5, o.rutY || D * 0.6, 2.2, D); ctx.fillRect(rx + 3, o.rutY || D * 0.6, 2.2, D); }
      for (const [gx, gy] of o.drains || [[W * 0.15, D - 9], [W * 0.85, D - 9]]) { ctx.fillStyle = "#2a2622"; ctx.fillRect(gx - 2.5, gy - 2, 5, 4); ctx.fillStyle = "#5a5650"; for (let i = 0; i < 4; i++) ctx.fillRect(gx - 2.2 + i * 1.25, gy - 1.7, 0.5, 3.4); }
      for (let i = 0; i < 6; i++) { ctx.fillStyle = "rgba(20,16,12,.1)"; ctx.beginPath(); ctx.ellipse(rnd(i, W) * W, rnd(i, D + 1) * D, 3 + rnd(i, 3) * 5, 2 + rnd(i, 4) * 3, 0, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = "rgba(20,16,12,.25)"; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
    } });
    if (o.extra) o.extra(p);
    // the kerb: dressed stone round the plot, the owner's line along its front, iron posts at the corners
    block(p, x0, y1 - 2.2, x1, y1, 0, 1.6, STONED, { mat: ashlar, decor: { f: (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h * 0.6); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(0, 0, w, 0.4); for (let x = 0; x < w; x += 9) { c.fillStyle = "rgba(0,0,0,.3)"; c.fillRect(x, 0, 0.4, h); } }, t: (c, w, h) => { c.fillStyle = col; c.fillRect(0, h * 0.2, w, h * 0.6); } } });
    for (const x of [x0 + 0.8, x1 - 0.8]) block(p, x - 0.9, y0, x + 0.9, y1 - 2.2, 0, 1.2, STONED, { mat: ashlar });
    for (const x of [x0 + 1.6, x1 - 1.6]) { p.vcyl(x, y1 - 1.4, 0, 4.5, 1.5, IRONDK, { top: col, dp: [x, y1, 0.5] }); p.ball(x, y1 - 1.4, 5, 1.1, BRASS, { spec: true, dp: [x, y1, 0.6] }); }
  }
  // ================================================================== stages: construction and damage
  // Every body is drawn as a sequence of stages, and the parts say which stage they belong to (ph(p, name)); the
  // kit's helpers tag their own pieces (roof slopes "roof", smokestacks "stack", pipes and boilers "frame", gauges,
  // lamps and clutter "trim"). Finished, the stages change nothing. While a building goes up, consBody draws the same
  // parts through a pen that shows each stage as far as the work has gone: the walls ("wall") cut at the height
  // reached, so they rise course by course with their openings left dark; stacks rising on their own clock; frames,
  // pipes and machinery set in place piece by piece from the ground up; roof timbers, then the covering laid from the
  // eaves up; glass in the windows; then the trim, the features and the yard. A stage may be given its own clock
  // (ph(p, "tower", { a, b })): its pieces rise (mode "clip") or are placed (mode "place") between progress a and b.
  // The same pen breaks the finished building at damage levels 1..4 (st.dmg): slates missing and holes punched
  // through its roofs with charred rafters, broken dark windows, cracked and chipped walls, broken chimney tops and
  // bent pipes, rubble at the walls' feet.
  //
  // CUR: what is being drawn (set for the duration of a body's call; decorations read it when the pen flushes,
  // which a body does before it returns): { K: the construction clock or null, dmg: 0..4, seed, foot, holes }
  let CUR = null;
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const sstep = (a, b, x) => clamp01((x - a) / (b - a));
  const ST = {
    wall: { a: 0.12, b: 0.5, mode: "clip" },
    stack: { a: 0.26, b: 0.72, mode: "clip" },
    frame: { a: 0.34, b: 0.6, mode: "place" },
    roof: { a: 0.6, b: 0.82, mode: "clip", timber: 0.5 },
    trim: { a: 0.8, b: 0.95, mode: "place" },
  };
  // (DOWN: when a refit's scaffold is struck. A building put up keeps its whole scaffold to the last step, so it
  // comes away all at once as the building is finished and the finished building stands out: game.js consDone)
  const GLAZE = 0.84, FLAGS = 0.9, PAVE = 0.9, DOWN = [0.85, 0.97];
  const building = () => !!(CUR && CUR.K);
  const built = (at) => !CUR || !CUR.K || CUR.K.P >= at;
  const dmgOf = () => (CUR && !CUR.K ? CUR.dmg : 0);
  // set the stage of what follows (returns the stage before); a no-op on a plain pen
  const ph = (p, n, o) => (p.ph ? p.ph(n, o) : null);
  // run fn under the standard stage n, unless the parts chose a stage of their own for it
  function under(p, n, fn) {
    if (!p.ph) return fn();
    const prev = p.ph();
    if (prev.own) return fn();
    p.ph(n); try { return fn(); } finally { p.ph(prev); }
  }
  const hz = (a, b, c) => OB.hash(Math.round(a * 7), Math.round(b * 7), Math.round(c * 7) + ((CUR && CUR.seed) || 0));

  // clip a polygon (local points) to z <= zc (below) or z >= zc (above)
  function clipZ(pts, zc, above) {
    const out = [], ins = (q) => above ? q[2] >= zc : q[2] <= zc;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], ia = ins(a), ib = ins(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (zc - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, zc]); }
    }
    return out;
  }
  function clipSeg(a, b, zc, above) {
    const ia = above ? a[2] >= zc : a[2] <= zc, ib = above ? b[2] >= zc : b[2] <= zc;
    if (ia && ib) return [a, b];
    if (!ia && !ib) return null;
    const t = (zc - a[2]) / (b[2] - a[2]), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, zc];
    return ia ? [a, m] : [m, b];
  }
  // a plane's in-plane axes: d up the slope (or south on a flat face), u across it
  function planeAxes(pts) {
    const n = normalOf(pts);
    let d = [-n[0] * n[2], -n[1] * n[2], 1 - n[2] * n[2]];
    if (Math.hypot(...d) < 0.05) d = [0, 1, 0];
    d = OB.norm(d);
    return { n, d, u: OB.norm(OB.cross(n, d)) };
  }
  // the extent of a polygon along the lines u = const: [[u, vmin, vmax], ...] every `step` (plane coordinates)
  function spans(pts, ax, step) {
    const o = pts[0], P2 = pts.map((q) => { const r = OB.sub(q, o); return [OB.dot(r, ax.u), OB.dot(r, ax.d)]; });
    const us = P2.map((q) => q[0]), u0 = Math.min(...us), u1 = Math.max(...us), out = [];
    const n = Math.max(1, Math.round((u1 - u0) / step));
    for (let j = 0; j <= n; j++) {
      const u = u0 + 0.8 + (u1 - u0 - 1.6) * j / n; let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < P2.length; i++) {
        const a = P2[i], b = P2[(i + 1) % P2.length];
        if ((a[0] - u) * (b[0] - u) > 0 || a[0] === b[0]) continue;
        const v = a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      if (hi > lo + 0.5) out.push([u, lo, hi]);
    }
    const at = (u, v) => [o[0] + ax.u[0] * u + ax.d[0] * v, o[1] + ax.u[1] * u + ax.d[1] * v, o[2] + ax.u[2] * u + ax.d[2] * v];
    return { lines: out, at };
  }
  const TIMBER = "#9a7048", TIMBERS = "#6a4a2c";

  // The stage pen: a proxy of the real pen that shows each piece as far as its stage has gone (K, the construction
  // clock; null when finished) and breaks the building at damage level D (0..4). In K's survey it only records.
  function xpen(p, K, D) {
    let cur = Object.assign({ n: "wall" }, ST.wall);
    const seq = {}, O = {};
    const q = new Proxy(p, { get(t, k) { if (k in O) return O[k]; const v = t[k]; return typeof v === "function" ? v.bind(t) : v; }, set(t, k, v) { t[k] = v; return true; } });
    O.raw = p; O.K = K;
    O.ph = (n, o) => {
      const prev = cur;
      if (n === undefined) return cur;
      cur = typeof n === "object" ? n : Object.assign({ n }, ST[n] || ST.wall, o, { own: !!o || !ST[n] });
      return prev;
    };
    // a piece from zb to zt: null hidden, Infinity whole, a height: cut there
    const gate = (zb, zt) => {
      if (!K) return Infinity;
      const s = cur;
      if (K.survey) { K.add(s, zb, zt); return null; }
      if (s.mode === "place") { const i = seq[s.n] = (seq[s.n] || 0) + 1; return K.P >= K.thr(s, i - 1) ? Infinity : null; }
      const zc = K.zc(s);
      if (zb >= zc - 0.01) return null;
      return zt <= zc + 0.01 ? Infinity : zc;
    };
    const roofy = () => cur.n === "roof" || cur.roofy;
    O.box = (x, y, z, hx, hy, hz, col, o) => {
      const g = gate(z - hz, z + hz); if (g === null) return;
      if (g === Infinity) return p.box(x, y, z, hx, hy, hz, col, o);
      cutBox(p, x, y, z, hx, hy, hz, col, o || {}, g);
    };
    O.vcyl = (x, y, z0, z1, r0, col, o) => {
      o = o || {};
      if (r0 >= 7 && z1 - z0 >= 4) { const c = Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return [x + Math.cos(a) * r0, y + Math.sin(a) * r0]; }); footRec(q, c, z0); if (z1 - z0 > 6) areaRec(c); }
      const g = gate(z0, z1 + (o.dome || 0)); if (g === null) return;
      if (g === Infinity) {
        // damage painted into the tower's own wall decor (cracks, soot), after whatever it draws itself
        if (D && (o.mat === brick || o.mat === ashlar || o.mat === fstone) && r0 >= 7 && z1 - z0 >= 10) { const d0 = o.decor, d1 = scarRound(x, y, z0, z1); o = Object.assign({}, o, { decor: (ctx, at, pass) => { if (d0) d0(ctx, at, pass); d1(ctx, at, pass); } }); }
        p.vcyl(x, y, z0, z1, r0, col, o); return;
      }
      const zc = Math.min(g, z1), r1 = o.r1 == null ? r0 : o.r1, rc = r0 + (r1 - r0) * (zc - z0) / (z1 - z0 || 1);
      if (zc - z0 < 0.3) return;
      // the section on top: solid (a shaft, a column), the dark inside of a drum (no cap of its own), or nothing for a
      // thin shell round something already built (o.hollow)
      const cap = o.hollow ? { top: false } : o.top === false ? { top: "#241a12", topDecor: (c, r) => { c.strokeStyle = sh(col, -0.1); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r - 1, 0, TAU); c.stroke(); } }
        : { top: sh(col, -0.25), topDecor: (c, r) => { c.fillStyle = "rgba(20,12,8,.75)"; c.beginPath(); c.arc(0, 0, r * 0.72, 0, TAU); c.fill(); } };
      p.vcyl(x, y, z0, zc, r0, col, Object.assign({}, o, { r1: rc, dome: 0, topDecor: null }, cap));
    };
    O.cone = (x, y, z0, z1, r, col, o) => O.vcyl(x, y, z0, z1, r, col, Object.assign({ r1: 0.001, top: false }, o));
    O.dome = (x, y, z, r, h, col, o) => { if (gate(z, z + h) === Infinity) p.dome(x, y, z, r, h, col, o); };
    O.ell = (x, y, z, rx, ry, rz, col, o) => { const g = gate(z - rz, z + rz); if (g === Infinity || (g !== null && z <= g)) p.ell(x, y, z, rx, ry, rz, col, o); };
    O.ball = (x, y, z, r, col, o) => O.ell(x, y, z, r, r, r, col, o);
    O.band = (x, y, z, rx, ry, rz, ax, a, b, col, o) => { if (gate(z - rz, z + rz) === Infinity) p.band(x, y, z, rx, ry, rz, ax, a, b, col, o); };
    const line = (fn) => (x0, y0, z0, x1, y1, z1, ...rest) => {
      const g = gate(Math.min(z0, z1), Math.max(z0, z1)); if (g === null) return;
      if (g === Infinity) return fn(x0, y0, z0, x1, y1, z1, ...rest);
      const s = clipSeg([x0, y0, z0], [x1, y1, z1], g); if (s) fn(...s[0], ...s[1], ...rest);
    };
    O.cap = line((...a) => p.cap(...a));
    O.seg = line((...a) => p.seg(...a));
    O.chain = (pts, r0, r1, col, o) => { const n = pts.length - 1; for (let i = 0; i < n; i++) O.cap(...pts[i], ...pts[i + 1], r0 + (r1 - r0) * i / n, col, Object.assign({}, o, { r1: r0 + (r1 - r0) * (i + 1) / n, round: true })); };
    O.at = (x, y, z, fn, o) => { if (gate(z, z) === Infinity) p.at(x, y, z, fn, o); };
    O.glow = (x, y, z, r, col, a, o) => { if (gate(z, z) === Infinity) p.glow(x, y, z, r, col, a, o); };
    O.poly = (pts, col, o) => {
      o = o || {};
      const zs = pts.map((q) => q[2]), zb = Math.min(...zs), zt = Math.max(...zs);
      const s = cur, g = gate(zb, zt);
      // roof timbers: the rafters of a roof face show above the covering laid so far
      if (K && !K.survey && s.timber != null && K.P >= s.timber && g !== Infinity && zt - zb > 0.5) timbers(p, pts, K, s, g === null ? zb : g);
      if (g === null) return;
      const textured = o.decor || o.mat || o.ao || o.bevel || o.spec;
      const o2 = textured && !o.frame ? Object.assign({}, o, { frame: [pts[0], OB.sub(pts[1], pts[0]), null] }) : o;
      if (g === Infinity) {
        if (D && roofy()) return roofDamage(p, pts, col, o2, D);
        return p.poly(pts, col, o2);
      }
      const cp = clipZ(pts, g);
      if (cp.length < 3) return;
      p.poly(cp, col, o2);
      // fresh mortar along a wall's top course
      if (zt - zb > 3 && Math.abs(normalOf(pts)[2]) < 0.3) { const e = cp.filter((q) => Math.abs(q[2] - g) < 0.01); if (e.length >= 2) p.seg(...e[0], ...e[e.length - 1], "rgba(236,222,190,.75)", 0.5, { dp: o.dp, db: (o.db || 0) + 0.05 }); }
    };
    O.gable = (x0, y0, x1, y1, z0, rise, col, o) => {
      o = o || {};
      const prev = cur;
      if (!cur.own) cur = Object.assign({ n: "roof" }, ST.roof);
      const ov = o.over || 0, z1 = z0 + rise;
      if (o.alongY) {
        const xm = (x0 + x1) / 2, sl = Math.hypot(xm - x0 + ov, rise);
        O.poly([[xm, y0 - ov, z1], [xm, y1 + ov, z1], [x0 - ov, y1 + ov, z0], [x0 - ov, y0 - ov, z0]], col, { mat: o.mat, bevel: o.bevel, frame: [[xm, y0 - ov, z1], [0, 1, 0], [-(xm - x0 + ov), 0, -rise]], w: y1 - y0 + 2 * ov, h: sl });
        O.poly([[xm, y1 + ov, z1], [xm, y0 - ov, z1], [x1 + ov, y0 - ov, z0], [x1 + ov, y1 + ov, z0]], col, { mat: o.mat, bevel: o.bevel, frame: [[xm, y1 + ov, z1], [0, -1, 0], [x1 + ov - xm, 0, -rise]], w: y1 - y0 + 2 * ov, h: sl });
        cur = prev;
        O.poly([[x0, y1, z0], [xm, y1, z1], [x1, y1, z0]], o.endCol || col, { mat: o.endMat, decor: o.endDecor ? (ctx, pass) => o.endDecor(ctx, x1 - x0, rise, pass) : null, frame: [[x0, y1, z1], [1, 0, 0], [0, 0, -1]], w: x1 - x0, h: rise });
      } else {
        const ym = (y0 + y1) / 2, sl = Math.hypot(y1 - ym + ov, rise);
        O.poly([[x0 - ov, ym, z1], [x1 + ov, ym, z1], [x1 + ov, y1 + ov, z0], [x0 - ov, y1 + ov, z0]], col, { mat: o.mat, bevel: o.bevel, frame: [[x0 - ov, ym, z1], [1, 0, 0], [0, y1 - ym + ov, -rise]], w: x1 - x0 + 2 * ov, h: sl, decor: o.decor ? (ctx, pass) => o.decor(ctx, x1 - x0 + 2 * ov, sl, pass) : null });
        O.poly([[x1 + ov, ym, z1], [x0 - ov, ym, z1], [x0 - ov, y0 - ov, z0], [x1 + ov, y0 - ov, z0]], col, { cull: true, mat: o.mat, frame: [[x1 + ov, ym, z1], [-1, 0, 0], [0, -(ym - y0 + ov), -rise]], w: x1 - x0 + 2 * ov, h: sl });
        cur = prev;
        for (const [xx, sd] of [[x0, -1], [x1, 1]]) O.poly([[xx, y1, z0], [xx, ym, z1], [xx, y0, z0]], o.endCol || col, { mat: o.endMat, decor: o.endDecor ? (ctx, pass) => o.endDecor(ctx, y1 - y0, rise, pass) : null, frame: [[xx, sd > 0 ? y1 : y0, z1], [0, sd > 0 ? -1 : 1, 0], [0, 0, -1]], w: y1 - y0, h: rise });
      }
      cur = prev;
    };
    return q;
  }
  // a box cut at height zc: its walls up to the cut and the section on top
  function cutBox(p, x, y, z, hx, hy, hz, col, o, zc) {
    const P = (a, b, c) => [x + a * hx, y + b * hy, z + c * hz], dec = o.decor || {}, cols = o.cols || {};
    const matOf = (f) => o.mat && (typeof o.mat === "string" || o.mat.name ? o.mat : o.mat[f]);
    const faces = [
      ["f", [P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], [1, 0, 0], 2 * hx],
      ["e", [P(1, 1, 1), P(1, -1, 1), P(1, -1, -1), P(1, 1, -1)], [0, -1, 0], 2 * hy],
      ["w", [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], [0, 1, 0], 2 * hy],
    ];
    const dp = o.dp || [x, y, z];
    for (const [f, pts, u, w] of faces) {
      const cp = clipZ(pts, zc); if (cp.length < 3) continue;
      const d = dec[f];
      p.poly(cp, cols[f] || col, { cull: true, mat: matOf(f), emit: o.emit, ao: o.ao, bevel: o.bevel, spec: o.spec, ol: o.ol, lw: o.lw, frame: [pts[0], u, [0, 0, -1]], w, h: 2 * hz, dp, db: o.db, decor: d ? (ctx, pass) => d(ctx, w, 2 * hz, pass) : null });
    }
    p.poly([[x - hx, y - hy, zc], [x + hx, y - hy, zc], [x + hx, y + hy, zc], [x - hx, y + hy, zc]], sh(cols.f || col, -0.12), { mat: matOf("f"), frame: [[x - hx, y - hy, zc], [1, 0, 0], [0, 1, 0]], w: 2 * hx, h: 2 * hy, dp, db: (o.db || 0) + 0.05 });
  }
  // roof timbers over a roof face (pts), shown above the covering's height zc: rafters up the slope (joists on a
  // flat), set up one after another as the work goes on
  function timbers(p, pts, K, s, zc) {
    // (sparse and few: the faces turned east or west, a hipped roof's ends, get none, since their rafters of every
    // length read as loose sticks strewn inside the walls; a site at this stage should read calm)
    const ax = planeAxes(pts), flatF = Math.abs(ax.n[2]) > 0.97;
    if (!flatF && Math.abs(ax.n[0]) > Math.abs(ax.n[1]) * 0.8) return;
    const sp = spans(pts, ax, flatF ? 11 : 8.5);
    const N = sp.lines.length, lift = 0.35;
    sp.lines.forEach(([u, v0, v1], j) => {
      if (K.P < s.timber + 0.08 * j / Math.max(1, N)) return;
      const a = sp.at(u, v0), b = sp.at(u, v1);
      a[0] += ax.n[0] * lift; a[1] += ax.n[1] * lift; a[2] += ax.n[2] * lift; b[0] += ax.n[0] * lift; b[1] += ax.n[1] * lift; b[2] += ax.n[2] * lift;
      const sg = flatF ? (zc < a[2] - 0.2 ? [a, b] : null) : clipSeg(a, b, zc + 0.15, true);
      if (sg) p.cap(...sg[0], ...sg[1], 0.5, TIMBER, { ol: TIMBERS, lw: 0.3 });
    });
    // the purlin across the rafters
    if (!flatF && N > 1) {
      const pts2 = sp.lines.map(([u, v0, v1]) => sp.at(u, v0 + (v1 - v0) * 0.55)), a = pts2[0], b = pts2[pts2.length - 1];
      const sg = clipSeg(a, b, zc + 0.15, true); if (sg && K.P >= s.timber + 0.06) p.cap(...sg[0], ...sg[1], 0.45, TIMBER, { ol: TIMBERS, lw: 0.3 });
    }
  }
  // a roof face of a damaged building: slates gone in patches (all levels), then holes punched through it with
  // charred rafters across (levels 2..4, a few per building)
  function roofDamage(p, pts, col, o, D) {
    const ax = planeAxes(pts), facing = OB.dot(ax.n, OB.V) > 0.05;
    const c = pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0]);
    const sp = spans(pts, ax, 3), area = sp.lines.reduce((s, l) => s + (l[2] - l[1]) * 3, 0), seed = hz(c[0], c[1], c[2]);
    const dec = o.decor, lv = D.lvl, frame = o.frame, f0 = frame[0];
    // slates gone in patches: dark battens showing, in rows down the face (painted in the face's own frame)
    const o2 = Object.assign({}, o, { decor: (ctx, pass, facing2) => {
      if (dec) dec(ctx, pass, facing2);
      if (pass || area < 40) return;
      const R = OB.rng(Math.floor(seed * 1e6)), n = Math.round(area / 260 * lv * lv * 0.6) + lv;
      for (let i = 0; i < n; i++) {
        const x = R() * (o.w || 60), y = R() * (o.h || 20), w = 1.5 + R() * 2.5 * lv, h = 1.2 + R() * 1.4;
        ctx.fillStyle = "rgba(40,26,16,.85)"; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = "rgba(110,80,50,.7)"; ctx.fillRect(x, y + h * 0.45, w, 0.35);
      }
    } });
    p.poly(pts, col, o2);
    if (!facing || lv < 2 || area < 120 || D.holes.length >= [0, 0, 1, 2, 4][lv] || seed > 0.55) return;
    // the hole: a ragged opening round a point well inside the face, its far rim showing the dark inside, rafters
    // charred across it, a few loose slates hanging at its lower edge
    const mid = sp.lines[Math.floor(sp.lines.length * (0.3 + 0.4 * OB.hash(lv, 3, Math.floor(seed * 999))))];
    if (!mid) return;
    const [u, v0, v1] = mid, vm = v0 + (v1 - v0) * (0.35 + 0.3 * seed), half = Math.min(5 + lv * 1.8, (v1 - v0) * 0.36), R = OB.rng(Math.floor(seed * 1e6) + 7);
    const ring = [];
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, rr = half * (0.62 + 0.38 * R()); ring.push(sp.at(u + Math.cos(a) * rr * 1.25, vm + Math.sin(a) * rr)); }
    const off = (q, k) => [q[0] + ax.n[0] * k, q[1] + ax.n[1] * k, q[2] + ax.n[2] * k];
    const dp = o.dp || c, db = (o.db || 0) + 0.4;
    p.poly(ring.map((q) => off(q, 0.05)), "#140c08", { emit: true, ol: "#3a2414", lw: 0.7, dp, db });
    p.poly(ring.slice(0, 7).map((q) => off(q, 0.06)).concat([off(sp.at(u, vm + half * 0.15), 0.06)]), "#2a1a10", { emit: true, ol: false, dp, db: db + 0.01, a: 0.8 });
    for (const k of [-0.55, 0, 0.55]) {
      const a = off(sp.at(u + k * half * 1.25, vm - half * 0.95), 0.1), b = off(sp.at(u + k * half * 1.25 + (R() - 0.5), vm + half * (0.45 + 0.5 * R())), 0.1);
      p.cap(...a, ...b, 0.55, "#2e1c10", { ol: "#0c0604", lw: 0.35, dp, db: db + 0.02 });
    }
    for (let k = 0; k < 3; k++) { const a = off(sp.at(u + (R() - 0.5) * half * 1.8, vm - half * 0.9), 0.15); p.poly([a, off(sp.at(u + (R() - 0.5) * half * 1.8 + 1.6, vm - half * 0.9 + 0.8), 0.15), off(sp.at(u + (R() - 0.5) * half, vm - half * 0.3), 0.15)], sh(col, -0.15), { ol: "rgba(20,14,10,.6)", lw: 0.3, dp, db: db + 0.03 }); }
    D.holes.push(sp.at(u, vm));
  }
  // cracks, chips and scorch up a round masonry tower (damage)
  function scarRound(x, y, z0, z1) {
    const lv = dmgOf();
    return (ctx, at, pass) => {
      if (pass || !lv) return;
      const R = OB.rng(Math.floor(hz(x, y, z1) * 1e6));
      for (let i = 0; i < lv + 1; i++) {
        const a = -1.1 + R() * 2.2, zz = z1 - 1 - R() * (z1 - z0) * 0.35;
        at(a, zz, (c) => crack(c, 0, 0, 6 + lv * 2.5, R));
      }
      if (lv >= 3) for (let i = 0; i < lv - 1; i++) at(-1 + R() * 2, z0 + 2 + R() * (z1 - z0) * 0.5, (c) => soot(c, 0, 0, 4 + R() * 3, 8 + R() * 6));
    };
  }
  // a crack: a zigzag dark line from (x, y) running down len
  function crack(ctx, x, y, len, R) {
    ctx.strokeStyle = "rgba(18,12,8,.85)"; ctx.lineWidth = 0.55; ctx.lineJoin = "miter"; ctx.beginPath(); ctx.moveTo(x, y);
    let cx = x, cy = y;
    while (cy - y < len) { cx += (R() - 0.5) * 3.2; cy += 1 + R() * 2.4; ctx.lineTo(cx, cy); if (R() < 0.18) { ctx.moveTo(cx, cy); ctx.lineTo(cx + (R() - 0.5) * 5, cy + 2 + R() * 2); ctx.moveTo(cx, cy); } }
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,240,220,.18)"; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x + 0.5, y); ctx.lineTo(cx + 0.5, cy); ctx.stroke();
  }
  // soot licking up a wall from (x, y): w wide, h tall
  function soot(ctx, x, y, w, h) {
    const g = ctx.createRadialGradient(x, y, 0.5, x, y - h * 0.4, Math.max(w, h));
    g.addColorStop(0, "rgba(14,10,8,.75)"); g.addColorStop(0.55, "rgba(20,14,10,.35)"); g.addColorStop(1, "rgba(20,14,10,0)");
    ctx.save(); ctx.translate(x, y); ctx.scale(w / Math.max(w, h), 1); ctx.translate(-x, -y); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - h * 0.4, Math.max(w, h), 0, TAU); ctx.fill(); ctx.restore();
  }
  // damage painted on a wall face (pass 0, in face px; w x h): cracks from the top and the openings, bricks knocked
  // out, soot over the lower openings, a breach near the top of the big walls at the last level
  function scar(ctx, w, h, seed) {
    const lv = dmgOf(); if (!lv || w * h < 120) return;
    const R = OB.rng(Math.floor(seed * 1e6) + 11), big = Math.min(1.6, w / 40);
    for (let i = 0; i < Math.round((lv + 0.5) * big); i++) crack(ctx, w * (0.08 + 0.84 * R()), R() * h * 0.25, h * (0.25 + 0.12 * lv) * (0.6 + 0.6 * R()), R);
    if (lv >= 2) for (let i = 0; i < Math.round(lv * big * 1.5); i++) {
      const x = w * R(), y = R() < 0.6 ? R() * 4 : R() * h * 0.7;
      for (let k = 0; k < 2 + lv; k++) { const bx = x + (R() - 0.5) * 5, by = y + (R() - 0.5) * 3; ctx.fillStyle = "rgba(28,18,12,.85)"; ctx.fillRect(bx, by, 2.2, 1); ctx.fillStyle = "rgba(255,230,200,.2)"; ctx.fillRect(bx, by + 1, 2.2, 0.3); }
    }
    if (lv >= 3) for (let i = 0; i < Math.round((lv - 2) * big * 1.5); i++) soot(ctx, w * (0.1 + 0.8 * R()), h * (0.55 + 0.4 * R()), 4 + R() * 4, h * (0.35 + 0.2 * R()));
    if (lv >= 4 && w > 36 && h > 14) {
      const bx = w * (0.2 + 0.6 * R()), bw = 5 + R() * 4, bh = Math.min(h * 0.45, 6 + R() * 5);
      ctx.fillStyle = "#120c08"; ctx.beginPath(); ctx.moveTo(bx - bw, 0);
      for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI; ctx.lineTo(bx - Math.cos(a) * bw * (0.7 + 0.3 * R()), Math.sin(a) * bh * (0.75 + 0.25 * R())); }
      ctx.lineTo(bx + bw, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(160,70,40,.6)"; for (let k = 0; k < 6; k++) ctx.fillRect(bx + (R() - 0.5) * bw * 2.2, bh * (0.2 + 0.8 * R()), 2.2, 1);
    }
  }
  // rubble at the feet of a broken building's walls: fallen bricks and stone in heaps along the faces that show,
  // scorched ground (D: the damage level; foot: [[x0, y0, x1, y1]] wall bases along which to throw it)
  function rubble(p, lv, foot) {
    // (none inside anything that stands: a plan recorded by walls or roofs)
    const areas = (CUR && CUR.areas) || [];
    const inside = (x, y) => areas.some((pl) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const [xi, yi] = pl[i], [xj, yj] = pl[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; });
    const R = OB.rng(Math.floor(((CUR && CUR.seed) || 1) * 977) + 5), cols = ["#8a4a34", "#7a3c2a", "#9a8a78", "#6a5a50", "#a05a3e", "#5a5048"];
    for (const [ax, ay, bx, by] of foot) {
      const len = Math.hypot(bx - ax, by - ay), nx = (by - ay) / (len || 1), ny = -(bx - ax) / (len || 1);
      if (ny < 0.2) continue;                                       // (faces turned away)
      const heaps = Math.round(len / 34 * lv * 0.8);
      for (let h = 0; h < heaps; h++) {
        const u = 0.08 + 0.84 * R(), cx = ax + (bx - ax) * u + nx * (2.5 + R() * 2), cy = ay + (by - ay) * u + ny * (2.5 + R() * 2), sz = 1.2 + lv * 0.5 + R();
        if (inside(cx, cy)) continue;
        if (lv >= 3 && R() < 0.4) p.poly(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU, rr = sz * (1.3 + 0.6 * R()); return [cx + Math.cos(a) * rr * 1.3, cy + Math.sin(a) * rr, 0.15]; }), "#1a1410", { emit: true, ol: false, a: 0.3 });
        for (let k = 0; k < 4 + lv * 2; k++) {
          const a = R() * TAU, d = R() * sz * 1.6, x = cx + Math.cos(a) * d * 1.3, y = cy + Math.sin(a) * d, zz = Math.max(0.4, sz * (1 - d / (sz * 1.7)) * 1.2);
          if (k % 3 === 0) p.ball(x, y, zz * 0.7, 0.7 + R() * 0.7, cols[(k + h) % cols.length], { ol: "rgba(20,14,10,.6)", lw: 0.3 });
          else p.box(x, y, zz * 0.6, 1.1 + R() * 0.5, 0.6, 0.45, cols[(k * 2 + h) % cols.length], { ol: "rgba(20,14,10,.6)", lw: 0.3, dp: [x, y, 0] });
        }
      }
    }
  }
  // a window under construction (an opening, dark) or broken (dark, shards at its corners, soot over it), or
  // DECO.win as it is
  function win(ctx, x, y, w, h, pass, o) {
    o = o || {};
    if (CUR && CUR.K && CUR.K.P < GLAZE) {
      if (pass) return;
      ctx.fillStyle = o.frame || "#e8e0cc"; ctx.fillRect(x - 1.2, y + h, w + 2.4, 1.2);
      ctx.fillStyle = "rgba(34,24,16,.78)"; ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + (o.square ? 0 : w / 2)); if (!o.square) ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); else ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
      return;
    }
    const lv = dmgOf();
    if (!lv) return DECO.win(ctx, x, y, w, h, pass, o);
    const m = ctx.getTransform(), k = Math.round(1000 * m.b / (m.a || 1e-6)), r = OB.hash(Math.round(x * 3) + k, Math.round(y * 3), Math.round(w * 7 + h) + ((CUR && CUR.seed) || 0));
    const broken = r < [0, 0.18, 0.38, 0.62, 0.86][lv];
    if (!broken) return DECO.win(ctx, x, y, w, h, pass, o);
    if (pass === 0) {
      DECO.win(ctx, x, y, w, h, 0, Object.assign({}, o, { dark: true }));
      if (lv >= 3 && r < 0.4) soot(ctx, x + w / 2, y + 0.5, w * 0.7, h * 1.2);
      return;
    }
    // pass 1: the shards left in the frame catch a little light; a few still show a fire inside
    const fire = lv >= 3 && r < 0.12;
    if (fire) { const g = ctx.createLinearGradient(0, y + h, 0, y); g.addColorStop(0, "rgba(255,120,40,.85)"); g.addColorStop(1, "rgba(120,30,10,.4)"); ctx.fillStyle = g; ctx.fillRect(x + 0.6, y + h * 0.3, w - 1.2, h * 0.7 - 0.6); }
    ctx.fillStyle = "rgba(200,220,230,.55)";
    ctx.beginPath(); ctx.moveTo(x + 0.5, y + h - 0.5); ctx.lineTo(x + w * 0.45, y + h - 0.5); ctx.lineTo(x + 0.5, y + h * 0.55); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w - 0.5, y + w / 2); ctx.lineTo(x + w - 0.5, y + h * 0.5); ctx.lineTo(x + w * 0.6, y + w / 2 + 0.4); ctx.fill();
  }
  // a banner: hung at the end of the work; torn and then gone as the building is broken
  function banner(ctx, x, y, w, h, col) {
    if (!built(FLAGS)) return;
    const lv = dmgOf();
    if (lv >= 4) { ctx.fillStyle = "#ecd08a"; ctx.fillRect(x - 0.6, y - 0.8, w + 1.2, 1.2); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.4, y); ctx.lineTo(x + w * 0.15, y + h * 0.35); ctx.closePath(); ctx.fill(); return; }
    DECO.banner(ctx, x, y, w, h, col);
    if (lv >= 2) { ctx.fillStyle = "rgba(20,14,10,.9)"; ctx.beginPath(); ctx.moveTo(x + w * 0.3, y + h); ctx.lineTo(x + w * 0.65, y + h * (lv >= 3 ? 0.35 : 0.6)); ctx.lineTo(x + w * 0.8, y + h); ctx.closePath(); ctx.fill(); }
    if (lv >= 3) soot(ctx, x + w / 2, y + h, w, h * 0.8);
  }

  // ------------------------------------------------------------------ the construction site
  // The survey: the parts drawn once through a recording pen, which learns each stage's pieces (their heights, the
  // order they stand in) and the walls' footprints, cached per kind; the clock at progress P is built from it.
  const SURV = new Map();
  function survey(key, parts, st) {
    let S = SURV.get(key);
    if (S) return S;
    const K = { survey: true, S: {}, add(s, zb, zt) { const r = this.S[s.n] || (this.S[s.n] = { lo: Infinity, hi: -Infinity, z: [] }); r.lo = Math.min(r.lo, zb); r.hi = Math.max(r.hi, zt); r.z.push(zb); } };
    const rec = { poly() {}, box() {}, vcyl() {}, cap() {}, seg() {}, ell() {}, band() {}, dome() {}, at() {}, glow() {}, flush() {}, push() { return this; }, pop() { return this; }, tr() { return this; }, rz() { return this; }, sc() { return this; }, mark() { return this; }, emit() { return this; }, puffs() {}, flash() {}, ctx: null, k: 1, ox: 0, oy: 0 };
    const prev = CUR; CUR = { K, dmg: 0, seed: 1, foot: [] };
    try { parts(xpen(rec, K, 0), Object.assign({}, st, { shadow: true })); } finally { S = { S: K.S, foot: CUR.foot }; CUR = prev; }
    for (const r of Object.values(S.S)) {
      const idx = r.z.map((z, i) => i).sort((a, b) => Math.round(r.z[a] / 2) - Math.round(r.z[b] / 2) || a - b), rk = new Float32Array(r.z.length);
      idx.forEach((i, j) => { rk[i] = j / Math.max(1, idx.length - 1); });
      r.rk = rk;
    }
    SURV.set(key, S);
    return S;
  }
  function clockOf(S, P) {
    return { P, S: S.S,
      zc(s) { const r = this.S[s.n]; if (!r) return Infinity; if (P >= s.b) return Infinity; return r.lo + (r.hi - r.lo) * sstep(s.a, s.b, P); },
      thr(s, i) { const r = this.S[s.n]; return s.a + (s.b - s.a) * (r && r.rk[i] != null ? r.rk[i] : 1); } };
  }
  // footing strips along a footprint's edges: a trench first, then dressed stone in it
  function footings(p, foot, P) {
    const dig = sstep(0.02, 0.07, P), lay = sstep(0.06, 0.12, P);
    for (const [ax, ay, bx, by] of foot) {
      const len = Math.hypot(bx - ax, by - ay); if (len < 1) continue;
      const nx = (by - ay) / len * 2.2, ny = -(bx - ax) / len * 2.2, f = dig;
      const ex = ax + (bx - ax) * f, ey = ay + (by - ay) * f;
      if (lay < 1) p.poly([[ax - nx, ay - ny, 0.2], [ex - nx, ey - ny, 0.2], [ex + nx, ey + ny, 0.2], [ax + nx, ay + ny, 0.2]], "#2e2016", { emit: true, ol: "rgba(20,12,8,.5)", lw: 0.4 });
      if (lay > 0) {
        const lx = ax + (bx - ax) * lay, ly = ay + (by - ay) * lay, z = 1.2;
        p.poly([[ax - nx, ay - ny, z], [lx - nx, ly - ny, z], [lx + nx, ly + ny, z], [ax + nx, ay + ny, z]], "#a09888", { mat: ashlar, frame: [[ax, ay, z], [bx - ax, by - ay, 0], null], w: len, h: 4.4 });
        if (ny > 0.2) p.poly([[ax + nx, ay + ny, z], [lx + nx, ly + ny, z], [lx + nx, ly + ny, 0], [ax + nx, ay + ny, 0]], STONED, { mat: ashlar, frame: [[ax, ay, z], [bx - ax, by - ay, 0], [0, 0, -1]], w: len, h: z });
      }
    }
  }
  // the plot: bare earth staked out with string lines, spoil from the trenches, then the yard laid at the end
  function plot(p, st, foot, P, B) {
    const W = st.n, D = st.D;
    p.poly([[1.5, 2, 0.1], [W - 1.5, 2, 0.1], [W - 1.5, D - 1.5, 0.1], [1.5, D - 1.5, 0.1]], "#7a6248", { mat: { name: "earth", scale: 0.8 }, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: W, h: D, ol: "rgba(50,36,24,.5)", decor: (ctx, pass) => {
      if (pass) return;
      // wheel ruts, puddles of mortar and lime, the marks of the setting-out
      ctx.fillStyle = "rgba(40,28,18,.2)"; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.ellipse(rnd(i, W) * W, rnd(i, D + 3) * D, 4 + rnd(i, 7) * 6, 2 + rnd(i, 8) * 3, 0, 0, TAU); ctx.fill(); }
      ctx.fillStyle = "rgba(230,222,200,.25)"; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(rnd(i, 31) * W, D * 0.6 + rnd(i, 32) * D * 0.35, 2 + rnd(i, 33) * 3, 1.4, 0, 0, TAU); ctx.fill(); }
    } });
    if (P < 0.2) {
      const [x0, y0, x1, y1] = B, k = 1 - sstep(0.12, 0.2, P);
      for (const [x, y] of [[x0 - 3, y0 - 3], [x1 + 3, y0 - 3], [x1 + 3, y1 + 3], [x0 - 3, y1 + 3]]) { p.cap(x, y, 0, x, y, 4.5 * k + 0.5, 0.45, "#c8a878", { ol: "#5a4028" }); p.box(x, y, 4.6 * k + 0.4, 0.55, 0.55, 0.4, "#d84030", { ol: false }); }
      if (k > 0.5) for (const [a, b] of [[[x0 - 3, y1 + 3], [x1 + 3, y1 + 3]], [[x0 - 3, y0 - 3], [x0 - 3, y1 + 3]], [[x1 + 3, y0 - 3], [x1 + 3, y1 + 3]], [[x0 - 3, y0 - 3], [x1 + 3, y0 - 3]]]) p.seg(a[0], a[1], 3.6, b[0], b[1], 3.6, "#f0ead8", 0.28);
    }
    // spoil heaps from the trenches, carted away as the walls go up
    const spoil = sstep(0.02, 0.08, P) * (1 - sstep(0.3, 0.45, P));
    if (spoil > 0) for (const [x, y] of [[B[0] - 1, B[3] + 9], [B[2] - 10, B[3] + 11]]) if (y < D - 6) p.ell(x + 5, y, 0, 6 * spoil + 1, 4 * spoil + 1, 3 * spoil, "#5a4430", { mat: { name: "earth", scale: 0.6 }, lw: 0.5 });
    footings(p, foot, P);
  }
  // building materials stacked at the front of the plot while the work goes on: a pallet of bricks and a mortar tub
  // (gone before the yard is laid; only two, so the front of the site stays calm)
  function materials(p, st, P, B) {
    if (P < 0.04 || P >= 0.86) return;
    const D = st.D, y = Math.min(D - 8, B[3] + 9), xs = [B[0] + 2, (B[0] + B[2]) / 2 + 4, B[2] - 12];
    const used = sstep(0.1, 0.8, P);
    block(p, xs[0], y - 3, xs[0] + 9, y + 3, 0, 0.8, "#8a6a3e", { mat: "planks" });
    const rows = Math.max(1, Math.round(4 * (1 - used)));
    block(p, xs[0] + 0.5, y - 2.5, xs[0] + 8.5, y + 2.5, 0.8, 0.8 + rows * 1.2, BRICK, { mat: brick });
    p.vcyl(xs[2], y, 0, 2.4, 3, "#6a4c2c", { mat: "planks", top: "#d8d0c0", topDecor: (c, r) => { c.fillStyle = "#c8c0b0"; c.beginPath(); c.arc(0, 0, r * 0.8, 0, TAU); c.fill(); } });
  }

  // The scaffold: timber standards round the walls (front, sides and back), ledgers and plank decks every lift,
  // braces, putlogs into the wall, a ladder up the front, and a gin wheel at the top for the hoist; it climbs with the
  // walls, stays for the roof and the trim, and is struck all at once when the building is finished. B = [x0, y0, x1,
  // y1]: the walls' plan; h: its height (real px); side: "back" (drawn behind the work) or "front"
  const WOOD = "#a07a48", WOODD = "#5a3e22", PLANK = "#c09860";
  // (cap: the screen rise above the footprint's back edge the scaffold may reach: the one-tile budget, less a px;
  // a slim tower's own scaffold climbs within the tower budget: o.cap)
  function scafTop(y, h, cap) { return Math.max(0, Math.min(h, ((cap || 31) + (y - 1) * S) / C)); }
  // o.l, o.r: the sides (false: none, [ya, yb]: only that stretch), o.b: the back (false: none), o.wheel: [x, z],
  // o.cap: the screen rise allowed (scafTop)
  function scaffold(p, B, h, side, o) {
    o = o || {};
    if (h < 4) return;
    const [x0, y0, x1, y1] = B, fx0 = x0 - 3.5, fx1 = x1 + 3.5, fy0 = y0 - 3.5, fy1 = y1 + 3.5, lift = 10, z0 = o.z0 || 0;
    const nb = Math.max(1, Math.round((fx1 - fx0) / 17)), xs = Array.from({ length: nb + 1 }, (_, i) => fx0 + (fx1 - fx0) * i / nb);
    const pole = (x, y, top) => { if (top > z0 + 2) p.cap(x, y, z0, x, y, top, 0.5, WOOD, { ol: WOODD, lw: 0.35, dp: [x, y, z0] }); };
    const lifts = (top) => { const out = []; for (let z = z0 + lift; z <= top - 1; z += lift) out.push(z); return out; };
    if (side === "back") {
      if (o.b === false) return;
      const hb = Math.min(h, scafTop(fy0, h, o.cap));
      for (const x of xs) pole(x, fy0, hb);
      for (const z of lifts(hb)) p.cap(fx0, fy0, z, fx1, fy0, z, 0.4, WOOD, { ol: WOODD, lw: 0.3 });
      return;
    }
    const top = h;
    // the sides: standards and ledgers along them, a deck on each lift
    for (const [x, sd] of [[fx0, o.l], [fx1, o.r]]) {
      if (sd === false) continue;
      const ya = sd ? sd[0] + 1 : fy0, yb = sd ? Math.min(fy1, sd[1] + 3.5) : fy1, nd = Math.max(1, Math.round((yb - ya) / 22));
      const ys = Array.from({ length: nd + 1 }, (_, i) => ya + (yb - ya) * i / nd);
      for (const y of ys) pole(x, y, Math.min(top, scafTop(y, top, o.cap)));
      for (const z of lifts(top)) {
        const yy = ys.find((y) => scafTop(y, top, o.cap) >= z); if (yy == null) continue;
        p.cap(x, yy, z, x, yb, z, 0.4, WOOD, { ol: WOODD, lw: 0.3, dp: [x, yb, z] });
        p.box(x + (x === fx0 ? 1.6 : -1.6), (yy + yb) / 2, z + 0.45, 1.7, (yb - yy) / 2, 0.35, PLANK, { mat: { name: "planks", scale: 0.5 }, ol: "rgba(50,34,16,.6)", lw: 0.3, dp: [x, yb, z] });
      }
    }
    if (o.f === false) return;
    // the front: standards, ledgers, a plank deck on each lift with a guard rail on top, putlogs into the wall at the ends
    for (const x of xs) pole(x, fy1, top);
    const L = lifts(top);
    for (const z of L) {
      p.cap(fx0, fy1, z, fx1, fy1, z, 0.42, WOOD, { ol: WOODD, lw: 0.3 });
      p.box((fx0 + fx1) / 2, fy1 - 1.7, z + 0.45, (fx1 - fx0) / 2, 1.8, 0.35, PLANK, { mat: { name: "planks", rot: 90, scale: 0.5 }, ol: "rgba(50,34,16,.6)", lw: 0.3, dp: [(fx0 + fx1) / 2, fy1, z] });
      for (const x of [xs[0], xs[xs.length - 1]]) p.cap(x, fy1, z + 0.2, x, y1 - 0.5, z + 0.2, 0.3, WOODD, { ol: false, dp: [x, fy1, z] });
    }
    if (L.length) { const zr = L[L.length - 1] + 4; if (zr <= top + 1) p.cap(fx0, fy1 + 0.2, zr, fx1, fy1 + 0.2, zr, 0.3, WOOD, { ol: WOODD, lw: 0.3 }); }
    // braces across every other bay (a long front: only the second bay, the rest stays open to show the work)
    const braces = xs.length > 3 ? [1] : xs.map((x, i) => i).filter((i) => i % 2 === 0 && i + 1 < xs.length);
    for (const i of braces) p.seg(xs[i], fy1 + 0.4, z0 + 0.5, xs[i + 1], fy1 + 0.4, z0 + Math.min(top - z0, lift * 2.2), WOODD, 0.45);
    // a ladder up the first bay, lift to lift
    const lx = xs[0] + Math.min(6, (xs[1] - xs[0]) * 0.35), lh = L.length ? L[L.length - 1] + 3 : 0;
    if (lh > z0 + 4) { for (const dx of [-1.3, 1.3]) p.cap(lx + dx, fy1 + 1.4, z0, lx + dx, fy1 + 0.4, lh, 0.28, "#7a5a34", { ol: WOODD, lw: 0.25 }); for (let z = z0 + 1.6; z < lh; z += 2.2) p.seg(lx - 1.3, fy1 + 1.4 - (z - z0) / (lh - z0), z, lx + 1.3, fy1 + 1.4 - (z - z0) / (lh - z0), z, WOODD, 0.3); }
    // the gin wheel: a putlog run out over the top deck with a pulley for the hoist rope (drawn live)
    if (o.wheel && top > 12) {
      const [wx, wz] = o.wheel;
      p.cap(wx, y1 - 1, wz, wx, fy1 + 5, wz, 0.45, WOOD, { ol: WOODD, lw: 0.3 });
      p.at(wx, fy1 + 4.6, wz - 1.2, (c) => { c.scale(1, C); c.strokeStyle = "#2a2018"; c.lineWidth = 0.5; c.beginPath(); c.arc(0, 0, 1.3, 0, TAU); c.stroke(); c.fillStyle = "#6a6a70"; c.beginPath(); c.arc(0, 0, 0.5, 0, TAU); c.fill(); });
    }
  }
  // a little worker (static, baked with the step): o.z the deck he stands on, o.pose "lay" (bent to the wall),
  // "carry" (a hod on the shoulder) or "stand"
  function worker(p, x, y, z, coat, pose) {
    fig(p, x, y, coat, { z, s: 0.85, hat: pose === "carry" ? "#6a5a40" : "#3a3028" });
    if (pose === "carry") p.box(x + 0.6, y, z + 8.6, 1.2, 0.8, 0.9, "#7a3c2a", { ol: "#2a1a10", lw: 0.3 });
    if (pose === "lay") p.cap(x + 0.8, y - 0.4, z + 5.4, x + 2, y - 2, z + 4.2, 0.3, "#3a2a18", { ol: false });
  }
  // what the construction pen needs for a kind (spec): kind; scaf: the scaffolds, [{ B: [x0, y0, x1, y1], top, n
  // (the stage it climbs with, "wall" by default), base (the height it stands on), o: scaffold options }], the
  // first carrying the hoist and the gang; own: the clocks of the parts' own stages ({ name: { a, b, mode } }), for
  // the scaffolds that climb with them; keep(p, st): ground that stays while it is built (the pump's vent); seed
  function scafHeight(S, K, sc, own) {
    const n = sc.n || "wall", r = S.S[n], s = Object.assign({ n }, ST[n] || ST.wall, (own && own[n]) || {}), base = sc.base || 0;
    if (!r || K.P < s.a) return 0;
    const zc = Math.min(r.hi, sc.top || Infinity, K.zc(s));
    return Math.max(0, Math.min((sc.top || r.hi) - base, zc - base) + 4);
  }
  const scafB = (spec) => spec.scaf[0].B;
  const wheelOf = (spec, h) => { const sc = spec.scaf[0]; return [sc.B[2] - 8, (sc.base || 0) + Math.floor((h - 2) / 10) * 10 + 6]; };
  // consBody: the building at progress st.p (baked per step): the plot, the parts through the construction pen,
  // the scaffolds round them, the gang on the decks
  function consOf(ground, parts, spec) {
    return (p, st) => {
      const prev = CUR, key = spec.kind + "|" + st.n + "|" + (st.v || "");
      const S = survey(key, parts, st), P = st.p == null ? 0.5 : st.p, K = clockOf(S, P);
      CUR = { K, dmg: 0, seed: spec.seed || 1, foot: [] };
      try {
        const B = scafB(spec), hs = spec.scaf.map((sc) => scafHeight(S, K, sc, spec.own));
        if (P >= PAVE) ground(p, st); else { plot(p, st, S.foot, P, B); if (spec.keep) spec.keep(p, st); }
        layer(p);
        spec.scaf.forEach((sc, i) => scaffold(p, sc.B, hs[i] + (sc.base || 0), "back", Object.assign({ z0: sc.base || 0 }, sc.o)));
        layer(p);
        if (!st.shadow) shade(p, st, (sp, s2) => parts(xpen(sp, K, 0), s2));
        parts(xpen(p, K, 0), st);
        layer(p);
        spec.scaf.forEach((sc, i) => scaffold(p, sc.B, hs[i] + (sc.base || 0), "front", Object.assign({ z0: sc.base || 0, wheel: i === 0 ? wheelOf(spec, hs[0]) : null }, sc.o)));
        materials(p, st, P, B);
        // the gang: a bricklayer on the top deck while the walls rise, a foreman in the yard
        if (P > 0.02 && !st.shadow) {
          const base = spec.scaf[0].base || 0, top = base + Math.floor((hs[0] - 1) / 10) * 10, fy = B[3] + 1.8, mx = (B[0] + B[2]) / 2;
          // (two figures at most: more read as clutter at this size)
          if (top >= base + 10) worker(p, mx - 9, fy, top + 0.8, "#5a4a3a", "lay");
          else if (P > 0.04) worker(p, mx - 6, B[3] + 6, 0, "#5a4a3a", "lay");
          worker(p, B[2] - 2, Math.min(st.D - 6, B[3] + 13), 0, "#2e3440", "stand");
          // the foreman's brazier and a lantern hung on the scaffold: the site's light after dark
          const bx = B[2] - 4, by = Math.min(st.D - 6, B[3] + 13);
          for (const a of [0.4, 2.5, 4.6]) p.cap(bx + Math.cos(a) * 1.6, by + Math.sin(a) * 1.6, 0, bx + Math.cos(a) * 1, by + Math.sin(a) * 1, 1.6, 0.2, IRONDK);
          p.vcyl(bx, by, 1.4, 2.6, 1.3, IRONDK, { r1: 1.6, top: "#ff8a30", topDecor: (c, r) => { c.fillStyle = "#ffd070"; c.beginPath(); c.arc(0, 0, r * 0.5, 0, TAU); c.fill(); } });
          if (p.light) p.light(bx, by, 3, 30, "#ff9a40", 0.55, { night: false });
          const lz = Math.max(8, base + Math.floor((hs[0] - 1) / 10) * 10 - 2), lx = B[0] + 3;
          p.seg(lx, B[3] + 3.6, lz + 2.5, lx, B[3] + 3.6, lz + 1.2, "#2a2018", 0.2); p.box(lx, B[3] + 3.6, lz, 0.6, 0.6, 0.9, LAMP, { emit: true, ol: "#2a2018" });
          if (p.light) p.light(lx, B[3] + 3.6, lz, 26, "#ffc060", 0.5, { night: true });
        }
        layer(p);
      } finally { CUR = prev; }
    };
  }
  // cons (live, over the baked step): the hoist's bucket going up and down its rope, the bricklayer's trowel ringing
  // with a spark now and then, a little smoke from the foreman's brazier
  function consLiveOf(spec) {
    return (p, st) => {
      // (the survey: made here if the steps were baked in view.js's worker; it only records, it paints nothing)
      const S = survey(spec.kind + "|" + st.n + "|" + (st.v || ""), spec.parts, st);
      const P = st.pq != null ? st.pq : Math.floor((st.p || 0) * 20) / 20, K = clockOf(S, P), t = st.t, B = scafB(spec);
      const h = scafHeight(S, K, spec.scaf[0], spec.own), fy1 = B[3] + 3.5, base = spec.scaf[0].base || 0;
      if (h > 12) {
        const [wx, wz0] = wheelOf(spec, h), wz = wz0 - 1.2, k = 0.5 - 0.5 * Math.cos(t * 0.9), bz = base + 1.5 + (wz - base - 6) * k;
        p.seg(wx, fy1 + 4.6, wz, wx, fy1 + 4.6, bz + 2.6, "#2a2018", 0.3);
        p.seg(wx + 0.9, fy1 + 4.6, wz, wx + 0.9, fy1 + 4.6, base, "#2a2018", 0.3);
        p.vcyl(wx, fy1 + 4.6, bz, bz + 2.4, 1.5, "#5a4a3a", { r1: 1.8, top: "#8a4a34" });
      }
      if (P > 0.02) {
        const top = base + Math.floor((h - 1) / 10) * 10, up = top >= base + 10, mx = (B[0] + B[2]) / 2 - 9, z = up ? top + 0.8 : 0, y = up ? B[3] + 1.8 : B[3] + 6;
        if ((t * 2.3) % 1 < 0.12) { p.glow(mx + 2.2, y - 1.5, z + 4.5, 2.4, "#ffe8b0", 0.7); p.emit("spark", mx + 2.2, y - 1.5, z + 4.5, 0.8); }
        p.emit("smoke", B[2] - 4, Math.min(st.D - 6, B[3] + 13), 1.5, 0.15);
      }
    };
  }
  // A refit (README: Refits; the Steam Foundry's into a Heavy Foundry: the sim's conversion, 45 s in its queue,
  // then the kind changes): the building stands and works on while the part that changes is taken down and the new
  // one goes up in its place inside a scaffold, through the same stage pen as construction (pieces cut at the
  // height their stage has reached). st.p: the refit's progress, baked in steps. R: { kind, keep(p, st) (the parts
  // that stay), from(p, st) (the old part: taken down, last piece first, over the first `down` of the work),
  // to(p, st) (the new part: raised from its footings over the rest; its scaffold comes down at the end), scaf:
  // { B, top, o } (round the new part), seed }. At p 1 it is the new building's body exactly.
  function refitOf(ground, R) {
    const down = R.down || 0.3;
    return (p, st) => {
      const prev = CUR, P = st.p == null ? 0.5 : st.p;
      const Sf = survey(R.kind + "|from|" + st.n, R.from, st), St = survey(R.kind + "|to|" + st.n, R.to, st);
      const Kf = clockOf(Sf, 1 - 0.92 * sstep(0, down, P)), Kt = clockOf(St, 0.08 + 0.92 * sstep(down, 1, P));
      const sc = R.scaf, h = refitScaf(R, P);
      try {
        CUR = { K: null, dmg: 0, seed: R.seed || 1, foot: [] };
        ground(p, st); layer(p);
        scaffold(p, sc.B, h, "back", sc.o);
        layer(p);
        if (!st.shadow) shade(p, st, (sp, s2) => R.keep(sp, s2));
        R.keep(p, st); layer(p);
        CUR = { K: Kf, dmg: 0, seed: R.seed || 1, foot: [] };
        if (Kf.P > 0.09) { R.from(xpen(p, Kf, 0), st); layer(p); }
        CUR = { K: Kt, dmg: 0, seed: R.seed || 1, foot: [] };
        if (P > down) { R.to(xpen(p, Kt, 0), st); layer(p); }
        CUR = { K: null, dmg: 0, seed: R.seed || 1, foot: [] };
        scaffold(p, sc.B, h, "front", Object.assign({ wheel: [sc.B[2] - 6, Math.floor((h - 2) / 10) * 10 + 6] }, sc.o));
        // a fitter on the top deck while it goes up
        if (P > 0.04 && P < 0.9 && !st.shadow && h >= 10) worker(p, (sc.B[0] + sc.B[2]) / 2, sc.B[3] + 1.8, Math.floor((h - 1) / 10) * 10 + 0.8, "#3a3a40", "lay");
        layer(p);
      } finally { CUR = prev; }
    };
  }
  // the refit scaffold's height: put up in the first moments, standing while the old part comes down and the new one
  // goes up, taken down lift by lift at the end
  function refitScaf(R, P) {
    const down = R.down || 0.3, Pt = 0.08 + 0.92 * sstep(down, 1, P);
    return (R.scaf.top + 4) * Math.min(1, P / 0.05) * (1 - sstep(DOWN[0], DOWN[1], Pt));
  }
  // the refit's live drawing over its baked step: the hoist working, welding flashes and sparks where the new part is
  // going up, steam from the riveters; then, as it is finished, a last burst
  function refitLiveOf(R) {
    return (p, st) => {
      const P = st.p || 0, t = st.t, sc = R.scaf, [x0, y0, x1, y1] = sc.B, fy1 = y1 + 3.5;
      const h = refitScaf(R, P);
      if (h > 12 && P < 0.9) {
        const wx = x1 - 6, wz = Math.floor((h - 2) / 10) * 10 + 6 - 1.2, k = 0.5 - 0.5 * Math.cos(t * 0.8), bz = 1.5 + (wz - 7) * k;
        p.seg(wx, fy1 + 4.6, wz, wx, fy1 + 4.6, bz + 2.4, "#2a2018", 0.3);
        p.box(wx, fy1 + 4.6, bz + 1.2, 2.6, 1.4, 1.2, IRONDK, { ol: "#141414" });           // a plate on the hook
      }
      if (P > 0.02 && P < 0.95) {
        // a work lamp hung on the scaffold (the site's light after dark) and the glow of a brazier in the bay
        const lz = Math.max(6, Math.floor((h - 1) / 10) * 10 - 2);
        p.box(x0 + 3, fy1 + 0.2, lz, 0.6, 0.6, 0.9, "#ffd890", { emit: true, ol: "#2a2018" });
        if (p.light) { p.light(x0 + 3, fy1 + 0.2, lz, 30, "#ffc060", 0.55, { night: true }); p.light((x0 + x1) / 2, (y0 + y1) / 2, 4, 34, "#ff9a40", 0.45 + 0.1 * Math.sin(t * 7), { night: true }); }
        // welding: a blue-white flash somewhere on the new part, a shower of sparks falling from it
        const ph = Math.floor(t * 5), on = (t * 5) % 1 < 0.45 && OB.hash(ph, 7, 3) < 0.8;
        if (on) {
          const x = x0 + 3 + OB.hash(ph, 1, 3) * (x1 - x0 - 6), y = OB.hash(ph, 4, 3) < 0.6 ? y1 + 0.5 : y0 + OB.hash(ph, 5, 3) * (y1 - y0), z = 4 + OB.hash(ph, 2, 3) * Math.max(4, Math.min(h, sc.top) - 6);
          p.glow(x, y, z, 7, "#c8e0ff", 0.9); p.glow(x, y, z, 2.2, "#ffffff", 1);
          p.emit("spark", x, y, z, 3);
          if (p.light) p.light(x, y, z, 40, "#b0d0ff", 0.7, { night: false });
        }
        if (OB.hash(Math.floor(t * 1.3), 9, 3) < 0.5) p.emit("steam", x0 + (x1 - x0) * OB.hash(Math.floor(t * 1.3), 8, 3), y1, Math.min(h, sc.top) + 2, 0.5);
      }
    };
  }
  // damage drawn live over the baked body: a thin thread of smoke from a hole in the roof (or the spec's own points),
  // more of them and darker as it is broken (one at level 2, two at 3, three at 4), small fires in them at levels 3
  // and 4 with an ember now and then. Kept light on purpose: a damaged building should read at a glance without its
  // smoke and sparks covering a base fight ("hurtsmoke": game.js draws it thinner and fainter than chimney smoke)
  const dmgLevel = (st) => st.dmg != null ? st.dmg : st.hp == null || st.hp >= 0.8 ? 0 : st.hp >= 0.6 ? 1 : st.hp >= 0.4 ? 2 : st.hp >= 0.2 ? 3 : 4;
  function hurt(p, st, spec) {
    const lv = dmgLevel(st); if (lv < 2) return;
    const H = HOLES.get(spec.kind + "|" + st.n + "|" + lv), pts = (H && H.length ? H : spec.smoke || []).slice(0, lv - 1), t = st.t;
    pts.forEach((q, i) => {
      p.emit("hurtsmoke", q[0], q[1], q[2] + 1, [0, 0, 0.25, 0.45, 0.7][lv]);
      if (lv >= 3) {
        const f = 0.6 + 0.4 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 3.7 + i);
        p.glow(q[0], q[1], q[2] + 1.2, 2.4 + lv * 0.5, "#ff8a30", 0.22 * f + 0.08, { db: 6 });
        p.emit("ember", q[0], q[1], q[2] + 1.5, lv >= 4 ? 0.12 : 0.06);
      }
    });
  }
  // lights(st) for the lighting system: windows and lamps (night), furnaces and aether (always); none while being
  // built; windows go dark and fires light up as the building is broken
  const Lw = "#ffc878";
  const LT = (x, y, z, r, col, a, night, cone) => ({ x, y, z, r, col, a, night: night !== false, cone });
  // a row of window lights along a wall: from x0 to x1 at depth y, height z, n of them
  const winL = (x0, x1, y, z, n, r, a) => Array.from({ length: n }, (_, i) => LT(x0 + (x1 - x0) * (i + 0.5) / n, y + 1, z, r || 10, Lw, a || 0.4));
  // dyn: a light that changes faster than the baked art (work, a sweep, the gun's aim); the rest is baked with the
  // body through p.light. LR scales the art's radii (given as the lamp's reach on the model) to the light map's.
  const DY = (l) => Object.assign(l, { dyn: true }), LR = 2.4;
  const outL = (l) => ({ x: l.x, y: l.y, z: l.z, r: l.r * LR, col: l.col, a: l.a, night: l.night, cone: l.cone, glow: l.glow });
  function lightsOf(fn, spec) {
    // baked: the windows and lamps of this damage level (the broken ones dark)
    spec.bakeL = (p, st) => {
      if (!p.light || st.stage === "cons") return;
      const lv = st.dmg || 0, L = fn(Object.assign({}, st, { t: 0 }), false);
      L.forEach((l, i) => {
        if (l.dyn || l.cone) return;
        if (lv && l.night && l.win !== false && OB.hash(i, Math.round(l.x), 17) < [0, 0.18, 0.38, 0.62, 0.86][lv]) return;
        p.light(l.x, l.y, l.z, l.r * LR, l.col, l.a, { night: l.night, glow: l.glow });
      });
    };
    return (st) => {
      if (st.stage === "cons" || (st.p != null && st.p < 1)) return [];
      const lv = dmgLevel(st), out = [];
      for (const l of fn(st, !!st.work)) if (l.dyn || l.cone) out.push(outL(l));
      if (lv >= 3) {
        const H = HOLES.get(spec.kind + "|" + st.n + "|" + lv) || spec.smoke || [];
        H.slice(0, lv - 1).forEach((q, i) => out.push(outL(LT(q[0], q[1], q[2] + 2, 18 + lv * 4, "#ff8a3a", 0.26 + 0.1 * Math.sin((st.t || 0) * 8 + i), false))));
      }
      return out;
    };
  }
  // one Concord building: its body (broken by damage), the body under construction and its live parts, the live
  // overlay with its damage, its lights. d: { ground, parts, live, lights, h, hit, tall, turret, variant, muzzle,
  // scaf, own, keep, smoke, seed }
  function bld(kind, d) {
    const spec = Object.assign({ kind }, d), lights = d.lights ? lightsOf(d.lights, spec) : undefined, body = bodyOf(d.ground, d.parts, spec);
    OB.building(kind, Object.assign({}, d.def, {
      h: d.h, hit: d.hit, tall: d.tall, turret: d.turret, variant: d.variant, dmgArt: true,
      body: (p, st) => { body(p, st); if (spec.bakeL) spec.bakeL(p, st); },
      consBody: d.scaf ? consOf(d.ground, d.parts, spec) : undefined,
      cons: d.scaf ? consLiveOf(spec) : undefined,
      live: (p, st) => { if (d.live) d.live(p, st, dmgLevel(st)); hurt(p, st, spec); },
      lights,
    }));
  }


  // ================================================================== Town Hall (4x4)
  // A steam-age civic hall (buildings/exemplars.js): red brick wings under a mansard slated in the owner's colour and
  // a cream stone pavilion rising a storey higher in the middle, its own mansard carrying the brick clock tower (the
  // great dial shows its gear train) and the verdigris dome; a columned portico with a pediment bearing the owner's
  // gear; a glazed iron vault over the council chamber behind, riveted copper boilers on the wing roofs piped into
  // the tower, banded smokestacks at the back, a brass flywheel turning in the yard, gas lamps, banners, coal and
  // barrels. live: the clock's hands, the flywheel, the flag, the lamps, chimney smoke.
  const HL = { x0: 10, x1: 118, y0: 50, y1: 116, c: 12, zW: 30, zR: 44, ins: 11, px0: 42, px1: 86, py0: 80, py1: 128, pz: 36, pzr: 47, tx: 64, ty: 104, tz: 70 };
  const COPD = "#9a5a38";
  function hallYard(p, st) { yard(p, st, { ruts: [64], rutY: 150, drains: [[22, 158], [106, 158]] }); }
  // its own stages: the clock tower rises out of the pavilion once the walls are up, the vault's iron ribs go up
  // before its glass, the boilers are craned onto the finished wing roofs, the dome and its finial come last
  const HALL_ST = { tower: { a: 0.4, b: 0.76, mode: "clip" }, ribs: { a: 0.5, b: 0.62, mode: "clip" }, vault: { a: 0.68, b: 0.84, mode: "clip", roofy: true },
    roofgear: { a: 0.74, b: 0.88, mode: "place" }, crown: { a: 0.8, b: 0.93, mode: "place" } };
  function hallParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, c, zW, zR, ins, px0, px1, py0, py1, pz, pzr, tx, ty, tz } = HL;
    const plan = chamf(x0, y0, x1, y1, c);
    for (const x of [22, 106]) stack(p, x, 56, 0, 86, 4.8, { band: 11 });
    layer(p);
    // the wings: two storeys of lit windows between stone dressings
    walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [14.5] });
      const n = Math.max(1, Math.round(w / 11.5));
      winRow(ctx, w, 4.5, 8, n, pass, { m: 3 });
      winRow(ctx, w, 18, 8.5, n, pass, { m: 3 });
      if (pass === 0 && i === 3) for (const x of [w * 0.18, w * 0.82]) { ctx.fillStyle = "#26262a"; ctx.fillRect(x - 0.3, 14, 0.6, 3); ctx.fillStyle = LAMP; ctx.fillRect(x - 0.9, 16.5, 1.8, 2); }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, ins, zW, zR, col, (ctx, w, sl, i, pass) => {
      if (pass) return;
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(0, sl - 1.6, w, 1.6); ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1.2, w, 0.8);
      ctx.fillStyle = "#6a6e74"; ctx.fillRect(0, 0, w, 1.2);
    }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    // dormers on the wings' south slopes, framed with the roof
    ph(p, "roof");
    for (const x of [22, 34, 94, 106]) {
      block(p, x - 3.6, y1 - 8, x + 3.6, y1 - 3, zW + 2, zW + 9.5, CREAM, { mat: ashlar, decor: { f: (ctx, w, h, pass) => win(ctx, 1.6, 1.5, w - 3.2, h - 2.4, pass, { dark: x === 34 }) } });
      p.gable(x - 4.6, y1 - 9, x + 4.6, y1 - 2.6, zW + 9.5, 4, col, { alongY: true, mat: slate(col), endCol: CREAM });
    }
    // the council chamber's glazed barrel vault across the back, iron ribs and a ridge
    ph(p, "vault", HALL_ST.vault);
    const vy = 70, vr = 9, vx0 = 24, vx1 = 104, N = 8;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * Math.PI, a1 = (k + 1) / N * Math.PI;
      const P0 = [vy - Math.cos(a0) * vr, zR + Math.sin(a0) * vr], P1 = [vy - Math.cos(a1) * vr, zR + Math.sin(a1) * vr];
      spoly(p, [[vx0, P0[0], P0[1]], [vx1, P0[0], P0[1]], [vx1, P1[0], P1[1]], [vx0, P1[0], P1[1]]], "#a8d0d8", { cull: true, w: vx1 - vx0, h: 3.6, frame: [[vx0, P0[0], P0[1]], [1, 0, 0], [0, P1[0] - P0[0], P1[1] - P0[1]]], decor: (ctx, pass) => {
        if (pass) {
          // the council chamber's lamps through the glass (the back of the hall shows lit at night)
          const g2 = ctx.createLinearGradient(0, 0, 0, 3.6); g2.addColorStop(0, "rgba(255,214,140,.0)"); g2.addColorStop(1, "rgba(255,200,120,.55)"); ctx.fillStyle = g2;
          for (let x = 2; x < vx1 - vx0; x += 4) if ((x * 7 + k * 3) % 5 !== 1) ctx.fillRect(x + 0.3, 0.3, 3.4, 3.3);
          if (k === 5 || k === 6) { ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(0, 0.6, vx1 - vx0, 1); }
          return;
        }
        const g = ctx.createLinearGradient(0, 0, 0, 3.6); g.addColorStop(0, "rgba(255,255,255,.25)"); g.addColorStop(1, "rgba(30,60,70,.3)"); ctx.fillStyle = g; ctx.fillRect(0, 0, vx1 - vx0, 3.6);
        ctx.fillStyle = "#2a2e34"; for (let x = 0; x <= vx1 - vx0; x += 4) ctx.fillRect(x - 0.25, 0, 0.5, 3.6);
        ctx.fillRect(0, 0, vx1 - vx0, 0.3);
      } });
    }
    ph(p, "ribs", HALL_ST.ribs);
    for (let x = vx0; x <= vx1 + 0.1; x += 16) { const pts = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI; pts.push([x, vy - Math.cos(a) * (vr + 0.4), zR + Math.sin(a) * (vr + 0.4)]); } for (let k = 0; k < 8; k++) p.cap(...pts[k], ...pts[k + 1], 0.5, IRONDK, { db: 1 }); }
    p.cap(vx0, vy, zR + vr + 0.5, vx1, vy, zR + vr + 0.5, 0.7, IRONDK, { spec: true, db: 2 });
    // the boilers on the wing roofs (piped into the tower further on), with gauges and valve wheels
    ph(p, "roofgear", HALL_ST.roofgear);
    for (const [a, b] of [[22, 40], [88, 106]]) {
      const by = 92;
      boilerX(p, a, b, by, zR + 5, 4, COPD, { band: 5 });
      gauge(p, a + 3.5, by + 4.2, zR + 5, 1.3); gauge(p, b - 5, by + 4.2, zR + 4, 1.1);
      valve(p, (a + b) / 2 + 4, by, zR + 9.6, 1.5);
    }
    ph(p, "wall");
    layer(p);
    // the pavilion: cream ashlar a storey above the wings: a rusticated ground floor with the door, tall arched
    // windows above between engaged columns, banners in the owner's colour
    face(p, px0, px1, py1, 0, pz, STONE, (ctx, w, h, pass) => {
      if (pass === 0) {
        for (let y = h - 16; y < h - 3; y += 3.2) { ctx.fillStyle = "rgba(60,48,30,.3)"; ctx.fillRect(0, y, w, 0.5); }
        ctx.fillStyle = STONED; ctx.fillRect(0, h - 3, w, 3); ctx.fillRect(0, h - 17.5, w, 1.8); ctx.fillRect(0, 0, w, 2.2);
        for (const x of [0.8, w - 3]) for (let y = 3; y < h - 4; y += 4.4) { ctx.fillStyle = STONED; ctx.fillRect(x, y, 2.2, 3.6); }
        banner(ctx, 3.6, 9, 3.6, 11, col); banner(ctx, w - 7.2, 9, 3.6, 11, col);
      }
      for (const x of [w / 2 - 15.5, w / 2 - 2.6, w / 2 + 10.3]) win(ctx, x, 7.5, 5.2, 11.5, pass);
      for (const x of [w / 2 - 15.5, w / 2 + 10.3]) win(ctx, x, h - 13, 5.2, 7.5, pass, { square: true });
      if (pass === 0) { ctx.fillStyle = STONED; ctx.beginPath(); ctx.moveTo(w / 2 - 5, h); ctx.lineTo(w / 2 - 5, h - 9.5); ctx.arc(w / 2, h - 9.5, 5, Math.PI, 0); ctx.lineTo(w / 2 + 5, h); ctx.fill(); }
      else { const g = ctx.createLinearGradient(0, h - 14, 0, h); g.addColorStop(0, "rgba(255,226,150,.95)"); g.addColorStop(1, "rgba(255,160,60,.95)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(w / 2 - 3.8, h); ctx.lineTo(w / 2 - 3.8, h - 9.5); ctx.arc(w / 2, h - 9.5, 3.8, Math.PI, 0); ctx.lineTo(w / 2 + 3.8, h); ctx.fill(); ctx.fillStyle = "rgba(60,30,10,.6)"; ctx.fillRect(w / 2 - 0.3, h - 13, 0.6, 13); }
    }, { mat: ashlar, ao: 0.3 });
    layer(p);
    roof(p, rect(px0, py0, px1, py1), 4, pz, pz + 5, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.8); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    // the clock tower rising out of the pavilion's roof: brick with stone quoins (as the wings), the great dial; the
    // boilers' steam mains run whole from each boiler over the pavilion roof into its flanks
    ph(p, "roofgear", HALL_ST.roofgear);
    pipe(p, [[40, 92, zR + 5], [tx - 10.6, 92, zR + 5], [tx - 10.6, ty - 2, 52]], 0.85, BRASS); pipe(p, [[88, 92, zR + 5], [tx + 10.6, 92, zR + 5], [tx + 10.6, ty - 2, 52]], 0.85, BRASS);
    ph(p, "tower", HALL_ST.tower);
    // (a window lit on each storey of its flanks and under the dial, the dial lit from behind at night)
    const towerSide = (ctx, w, h, pass) => {
      if (pass === 0) for (const right of [false, true]) for (let qy = 0, k = 0; qy < h; qy += 4.4, k++) { const qw = k % 2 ? 2 : 3, x = right ? w - qw : 0; ctx.fillStyle = STONE; ctx.fillRect(x, qy, qw, 3.8); }
      for (const y of [7, 20]) win(ctx, w / 2 - 1.8, y, 3.6, 6, pass);
    };
    block(p, tx - 10, ty - 10, tx + 10, ty + 10, pz, tz, BRICK, { mat: brick, bevel: true, cols: { t: STONED }, decor: { e: towerSide, w: towerSide, f: (ctx, w, h, pass) => {
      if (pass) {
        if (!built(HALL_ST.crown.a)) return;
        const g = ctx.createRadialGradient(w / 2, 12.5, 1, w / 2, 12.5, 7.5); g.addColorStop(0, "rgba(255,236,180,.28)"); g.addColorStop(1, "rgba(255,210,140,.1)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w / 2, 12.5, 7.5, 0, TAU); ctx.fill();
        win(ctx, w / 2 - 2, 27, 4, 6, 1);
        return;
      }
      win(ctx, w / 2 - 2, 27, 4, 6, 0);
      for (const right of [false, true]) for (let qy = 0, k = 0; qy < h; qy += 4.4, k++) { const qw = k % 2 ? 2 : 3, x = right ? w - qw : 0; ctx.fillStyle = STONE; ctx.fillRect(x, qy, qw, 3.8); }
      const cy = 12.5;
      ctx.fillStyle = STONE; ctx.beginPath(); ctx.arc(w / 2, cy, 9.4, 0, TAU); ctx.fill();
      if (!built(HALL_ST.crown.a)) { ctx.fillStyle = "#140e0a"; ctx.beginPath(); ctx.arc(w / 2, cy, 8, 0, TAU); ctx.fill(); ctx.fillStyle = TIMBER; ctx.fillRect(w / 2 - 8, cy - 0.5, 16, 1); ctx.fillRect(w / 2 - 0.5, cy - 8, 1, 16); return; }
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(w / 2, cy, 8.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#f4ead0"; ctx.beginPath(); ctx.arc(w / 2, cy, 7.5, 0, TAU); ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.4; ctx.translate(w / 2 - 2.2, cy + 1.8); ctx.fillStyle = BRASSDK; DECO.gear(ctx, 3.4, 10, 0.78); ctx.fill(); ctx.translate(4.8, -3.2); DECO.gear(ctx, 2.4, 8, 0.75); ctx.fill(); ctx.restore();
      ctx.fillStyle = "#2a2018"; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, rr = 6.4; ctx.save(); ctx.translate(w / 2 + Math.cos(a) * rr, cy + Math.sin(a) * rr); ctx.rotate(a); ctx.fillRect(-0.3, -0.6, i % 3 ? 0.6 : 1.3, i % 3 ? 1 : 1.3); ctx.restore(); }
      ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(w / 2, cy, 7, 3.6, 4.6); ctx.stroke();
      if (dmgOf() >= 2) { const R = OB.rng(5); crack(ctx, w / 2 - 3, cy - 7, 9, R); if (dmgOf() >= 4) { ctx.fillStyle = "#140e0a"; ctx.beginPath(); ctx.moveTo(w / 2, cy); ctx.arc(w / 2, cy, 7.4, 0.2, 1.5); ctx.fill(); } }
      ctx.fillStyle = STONE; ctx.fillRect(0, 24, w, 1.6);
    } } });
    block(p, tx - 11.5, ty - 11.5, tx + 11.5, ty + 11.5, tz, tz + 2.4, STONE, { mat: ashlar, bevel: true });
    const belfry = (ctx, w, h, pass) => {
      for (const x of [2, 7, 12]) {
        const arch = () => { ctx.beginPath(); ctx.moveTo(x, h - 0.6); ctx.lineTo(x, 4.2); ctx.arc(x + 1.5, 4.2, 1.5, Math.PI, 0); ctx.lineTo(x + 3, h - 0.6); };
        if (pass === 0) { ctx.fillStyle = STONE; ctx.beginPath(); ctx.moveTo(x - 0.8, h); ctx.lineTo(x - 0.8, 4); ctx.arc(x + 1.5, 4, 2.3, Math.PI, 0); ctx.lineTo(x + 3.8, h); ctx.fill(); ctx.fillStyle = "#1e1810"; arch(); ctx.fill(); }
        else if (built(GLAZE)) { const g = ctx.createLinearGradient(0, 3, 0, h); g.addColorStop(0, "rgba(255,200,110,.15)"); g.addColorStop(1, "rgba(255,190,100,.6)"); ctx.fillStyle = g; arch(); ctx.fill(); }
      }
      if (pass === 0) { ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(9, 7, 1.4, 0, Math.PI); ctx.fill(); }
    };
    block(p, tx - 8.5, ty - 8.5, tx + 8.5, ty + 8.5, tz + 2.4, tz + 12, BRICK, { mat: brick, cols: { t: STONED }, decor: { f: belfry, e: belfry, w: belfry } });
    ph(p, "crown", HALL_ST.crown);
    p.vcyl(tx, ty, tz + 12, tz + 14, 10, STONED, { top: STONE });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; if (Math.sin(a) > -0.3) p.ball(tx + Math.cos(a) * 9.6, ty + Math.sin(a) * 9.6, tz + 15, 0.85, STONE, { ol: false }); }
    p.dome(tx, ty, tz + 14, 9, 11, VERD, { mat: { name: "copper", tint: VERD, ta: 0.5 }, spec: true });
    for (let i = 0; i < 7; i++) {                                                  // the dome's ribs
      const b = (i - 3) * 0.42, pts = [];
      for (let k = 0; k <= 6; k++) { const e = k / 6 * Math.PI / 2; pts.push([tx + Math.sin(b) * 9.1 * Math.cos(e), ty + Math.cos(b) * 9.1 * Math.cos(e), tz + 14 + 11.1 * Math.sin(e)]); }
      for (let k = 0; k < 6; k++) p.cap(...pts[k], ...pts[k + 1], 0.3, sh(VERD, -0.35), { ol: false, db: 30 });
    }
    p.vcyl(tx, ty, tz + 24, tz + 28, 2.3, VERD, { top: BRASS, spec: true, db: 31 });
    p.ball(tx, ty, tz + 29, 1.5, BRASS, { spec: true, db: 32 });
    layer(p);
    // the steps and the engaged portico: four columns, an entablature, the pediment with the owner's gear
    ph(p, "wall");
    for (let i = 0; i < 3; i++) block(p, 46 - i * 1.6, 128, 82 + i * 1.6, 133 + i * 3.4, 0, 4 - i * 1.3, i ? "#d8ceb4" : STONE, { mat: ashlar, bevel: true });
    for (const x of [50.5, 58, 70, 77.5]) {
      p.vcyl(x, 130.6, 4, 5.4, 2.4, STONED, { top: STONE });
      p.vcyl(x, 130.6, 5.4, 27, 1.75, "#f4eedc", { r1: 1.6, top: false, decor: (ctx, at) => { for (const a of [-1, -0.5, 0, 0.5, 1]) at(a, 5.4, (cc) => { cc.fillStyle = "rgba(60,50,30,.16)"; cc.fillRect(-0.12, 0, 0.24, 21); }); } });
      p.box(x, 130.6, 27.8, 2.4, 2.4, 0.8, STONE, { bevel: true });
    }
    block(p, 47, 128, 81, 133, 28.6, 32, STONE, { mat: ashlar, decor: { f: (ctx, w, h) => { ctx.fillStyle = "rgba(0,0,0,.18)"; for (let x = 1; x < w; x += 2.2) ctx.fillRect(x, h - 1.1, 1, 1.1); ctx.fillStyle = BRASSDK; ctx.font = "bold 2.1px serif"; ctx.textAlign = "center"; ctx.fillText("CONCORD", w / 2, 2.2); } } });
    p.gable(46.5, 126, 81.5, 133.5, 32, 7, col, { alongY: true, mat: slate(col), endCol: STONE, endMat: ashlar, endDecor: (ctx, w, h, pass) => {
      if (pass) return;
      ctx.strokeStyle = "rgba(80,60,40,.6)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(3, h - 0.7); ctx.lineTo(w / 2, 1.2); ctx.lineTo(w - 3, h - 0.7); ctx.closePath(); ctx.stroke();
      ctx.save(); ctx.translate(w / 2, h * 0.6); ctx.fillStyle = BRASS; DECO.gear(ctx, 2.6, 9, 0.72); ctx.fill(); ctx.strokeStyle = BRASSDK; ctx.lineWidth = 0.3; ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 1.4, 0, TAU); ctx.fill(); ctx.restore();
    } });
    p.ball(64, 133.5, 39.4, 1.1, BRASS, { spec: true });
    layer(p);
    // the yard: the flywheel's housing, lamps, coal and barrels
    block(p, 10, 128, 30, 136, 0, 3, STONED, { mat: ashlar, bevel: true });
    ph(p, "trim");
    for (const x of [14, 26]) p.cap(x, 132, 3, 20, 132, 12, 0.9, IRONDK);
    p.cap(20, 131, 12, 20, 117, 14, 0.7, IRON, { spec: true });
    for (const x of [36, 92]) lamp(p, x, 150, 16);
    coal(p, 112, 148, 8);
    for (const [x, y] of [[100, 132], [106, 134], [103, 138]]) barrel(p, x, y);
    crate(p, 16, 148, 3.5); crate(p, 24, 151, 2.6);
  }
  // smoke from the stacks: from the mouth, or from the stump of a broken one
  function stackSmoke(p, x, y, z0, z1, n, lv) {
    const zb = stackTop(x, y, z0, z1, lv);
    p.emit(zb != null ? "darksmoke" : "smoke", x, y, zb != null ? zb + 1 : z1 + 3, zb != null ? n * 0.7 : n);
  }
  function hallLive(p, st, lv) {
    const col = st.col, t = st.t, { tx, ty, tz } = HL;
    if (lv < 4) p.at(tx, ty + 10.2, tz - 12.5, (ctx) => {                          // the clock's hands (stopped when it is hit)
      ctx.scale(1, OB.C);
      const tt = lv >= 2 ? 1234 : t, mh = tt / 60 * TAU, hh = tt / 720 * TAU + 2;
      ctx.strokeStyle = "#1a1410"; ctx.lineCap = "round"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(hh) * 4.2, -Math.cos(hh) * 4.2); ctx.stroke();
      ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(mh) * 6.2, -Math.cos(mh) * 6.2); ctx.stroke();
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(0, 0, 0.8, 0, TAU); ctx.fill();
    });
    gearAt(p, 20, 132.5, 12, 8.5, 18, t * (work(st) ? 2.4 : 0.7) * (lv >= 3 ? 0 : 1), BRASS, { spokes: 6 });       // the flywheel
    p.seg(20, 132, 19.8, 20, 117, 20, "#3a2a1a", 0.7);
    flag(p, tx, ty, tz + 30, 11, col, t, 9, lv);
    for (const x of [22, 106]) stackSmoke(p, x, 56, 0, 86, work(st) ? 1 : 0.5, lv);
    if (work(st)) p.emit("steam", 31, 92, 54, 0.6);
    for (const x of [36, 92]) if (lv < 3 || x < 64) lampGlow(p, x, 150, 16, t);
    p.glow(64, 129, 8, 14, "#ffc060", work(st) ? 0.4 : 0.22);
  }
  function hallLights(st, wk) {
    const { tx, ty, tz } = HL, L = [];
    for (const z of [8, 21.5]) { L.push(...winL(22, 42, 116, z, 2, 10), ...winL(86, 106, 116, z, 2, 10), LT(15, 110, z, 9, Lw, 0.35), LT(113, 110, z, 9, Lw, 0.35)); }
    L.push(...winL(46, 82, 128, 22, 3, 11, 0.45), LT(51, 128, 9, 9, Lw, 0.4), LT(77, 128, 9, 9, Lw, 0.4));
    for (const x of [22, 34, 94, 106]) L.push(LT(x, 113, 36, 8, Lw, 0.35));
    for (const x of [34, 54, 74, 94]) L.push(LT(x, 72, 52, 14, "#ffcc88", 0.4));
    L.push(LT(tx, ty + 11, tz - 12.5, 13, "#ffe8b8", 0.45), LT(tx - 11, ty, 52, 8, Lw, 0.35), LT(tx + 11, ty, 52, 8, Lw, 0.35), LT(tx, ty + 9, tz + 7, 11, "#ffc070", 0.45));
    L.push(LT(36, 150, 17.8, 16, "#ffc060", 0.7), LT(92, 150, 17.8, 16, "#ffc060", 0.7), LT(64, 131, 6, 22, "#ffb050", 0.45));
    if (wk) L.push(DY(LT(64, 133, 6, 26, "#ffb050", 0.3)));
    return L;
  }
  bld("hall", { h: 110, hit: 30, ground: hallYard, parts: hallParts, live: hallLive, lights: hallLights, own: HALL_ST, seed: 3,
    scaf: [{ B: [10, 50, 42, 116], top: 30, o: { r: false } }, { B: [86, 50, 118, 116], top: 30, o: { l: false } }, { B: [42, 80, 86, 128], top: 36, o: { l: [116, 128], r: [116, 128], b: false } },
      { B: [HL.tx - 10, HL.ty - 10, HL.tx + 10, HL.ty + 10], n: "tower", base: HL.pz, top: HL.tz + 12 }],
    smoke: [[30, 100, 40], [98, 100, 40], [64, 92, 47]] });

  // ================================================================== Gatling Tower (2x2, tall)
  // A low round bastion of brick on a battered fieldstone plinth, girdled with a riveted iron band, ringed by an
  // armoured iron parapet painted in the owner's colour; on its deck the big brass gatling is the whole point: a
  // ring mount, the crank-driven six-barrel gun under a riveted gun shield, its Broadwell drum on top, a little copper
  // boiler behind for the traverse engine, and an ammunition locker.
  const GT = { cx: 32, cy: 44, top: 22, r: 19, gun: 2 };
  // the towers' own stages: the deck's joists and planks once the drum is up, then the armoured parapet
  const DECK = { a: 0.44, b: 0.5, mode: "clip", timber: 0.38, roofy: true }, PARA = { a: 0.56, b: 0.72, mode: "clip" };
  function towerGround(p) {
    const { cx, cy } = GT;
    p.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [cx + Math.cos(a) * 30.5, cy + Math.sin(a) * 37, 0.1]; }), "#86807a", { mat: { name: "cobbles", scale: 0.85 }, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: 64, h: 84, ol: "rgba(40,36,30,.5)" });
  }
  function towerParts(p, st) {
    const col = st.col, { cx, cy, top, r } = GT;
    p.vcyl(cx, cy, 0, 5, r + 6, STONED, { r1: r + 3.5, mat: fstone, top: "#a09888", ao: 0.4, matTop: ashlar });
    stack(p, cx - 15, cy - 13, 5, 40, 2.2, { band: 9 });
    layer(p);
    p.vcyl(cx, cy, 5, top - 2, r, BRICK, { r1: r - 0.5, top: false, mat: brick, ao: 0.35, decor: (ctx, at, pass) => {
      if (pass) return;
      at(0, top - 2.5, (c) => { c.fillStyle = STONE; c.beginPath(); c.moveTo(-4.2, 12.5); c.lineTo(-4.2, 4); c.arc(0, 4, 4.2, Math.PI, 0); c.lineTo(4.2, 12.5); c.fill(); c.fillStyle = "#3a2416"; c.beginPath(); c.moveTo(-3, 12.5); c.lineTo(-3, 4.2); c.arc(0, 4.2, 3, Math.PI, 0); c.lineTo(3, 12.5); c.fill(); c.fillStyle = "#5a3a20"; for (const x of [-1.8, 0, 1.8]) c.fillRect(x - 0.15, 3, 0.3, 9.5); c.fillStyle = BRASS; c.fillRect(1.5, 8, 0.9, 0.9); });
      for (const a of [-1, 1]) at(a, top - 5, (c) => { c.fillStyle = STONE; c.fillRect(-1.6, -0.6, 3.2, 6.6); c.fillStyle = "#140c08"; c.fillRect(-0.6, 0.4, 1.2, 5); });
    } });
    p.vcyl(cx, cy, 10, 12.4, r + 0.4, IRONDK, { top: false, dp: [cx, cy + r + 1, 10], decor: (ctx, at) => { for (let a = -1.45; a <= 1.46; a += 0.24) at(a, 11.2, (c) => { c.fillStyle = "#a8a298"; c.fillRect(-0.3, -0.3, 0.6, 0.6); }); } });
    layer(p);
    // the armoured parapet in the owner's colour: its outer face, its rim, its inner face behind the deck
    ph(p, "para", PARA);
    p.vcyl(cx, cy, top - 2, top + 3.5, r + 1.4, col, { top: false, hollow: true, mat: ironT(col, 0.55), spec: true, decor: (ctx, at) => {
      for (let a = -1.45; a <= 1.46; a += 0.29) at(a, top + 3.5, (c) => { c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(-0.3, 0, 0.6, 5.5); c.fillStyle = "#e8d6a8"; c.fillRect(0.5, 1, 0.55, 0.55); c.fillRect(0.5, 4.2, 0.55, 0.55); });
      for (const a of [-0.7, 0.7]) at(a, top + 3.6, (c) => { c.fillStyle = "#120c08"; c.fillRect(-1.6, 0, 3.2, 1.3); });
    } });
    const ring = (R, z, s) => Array.from({ length: 33 }, (_, i) => { const a = Math.PI + i / 32 * Math.PI * (s || 1); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, z]; });
    const inner = ring(r - 0.4, top + 3.5), innerLo = ring(r - 0.4, top);
    p.poly(inner.concat(innerLo.slice().reverse()), sh(col, -0.45), { mat: ironT(sh(col, -0.3), 0.6), ol: false, db: -5 });
    ph(p, "deck", DECK);
    flat(p, Array.from({ length: 32 }, (_, i) => { const a = i / 32 * TAU; return [cx + Math.cos(a) * (r - 0.4), cy + Math.sin(a) * (r - 0.4)]; }), top, "#8a8070", { mat: { name: "planks", scale: 0.5 }, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = BRASSDK; ctx.beginPath(); ctx.arc(cx, cy, 12.5, 0, TAU); ctx.arc(cx, cy, 11, 0, TAU, true); ctx.fill(); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, TAU); ctx.fill(); }, db: -6 });
    ph(p, "para", PARA);
    p.poly(Array.from({ length: 48 }, (_, i) => { const a = i / 47 * TAU; return [cx + Math.cos(a) * (r + 1.5), cy + Math.sin(a) * (r + 1.5), top + 3.5]; }).concat(Array.from({ length: 48 }, (_, i) => { const a = (47 - i) / 47 * TAU; return [cx + Math.cos(a) * (r - 0.4), cy + Math.sin(a) * (r - 0.4), top + 3.5]; })), sh(col, 0.15), { ol: sh(col, -0.5), lw: 0.5, db: 20 });
    layer(p);
    // a gas lamp by the door, sandbags and a shot locker at the foot
    ph(p, "trim");
    p.cap(cx + 6, cy + r - 0.5, top - 4, cx + 8.5, cy + r + 2, top - 4, 0.35, IRONDK); p.box(cx + 8.5, cy + r + 2, top - 5.6, 1.1, 1.1, 1.5, LAMP, { emit: true, ol: "#2a2a2e" });
    sandbags(p, cx - 27, cy + 27, 4, 2);
    crate(p, cx + 22, cy + 25, 2.8);
  }
  function towerLive(p, st, lv) {
    const col = st.col, t = st.t, { cx, cy, top, r } = GT;
    flag(p, cx - 15, cy - 13, 43, 10, col, t, 8, lv);
    stackSmoke(p, cx - 15, cy - 13, 5, 40, 0.35, lv);
    if (lv < 3) p.glow(cx + 8.5, cy + r + 2, top - 5.6, 6, "#ffc060", 0.45);
  }
  // the turret's aim in the building's frame (the systems pass it as st.aim, a local yaw; else the map facing)
  const aimOf = (st) => st.aim != null ? st.aim : OB.yawOf(st.face || 0);
  function towerLights(st) {
    const { cx, cy, top, r } = GT, L = [LT(cx + 8.5, cy + r + 2, top - 5.6, 14, "#ffc060", 0.65), LT(cx, cy + r + 1, 8, 12, Lw, 0.4)];
    for (const a of [-1, 1]) L.push(LT(cx + Math.sin(a) * r, cy + Math.cos(a) * r, top - 3, 7, Lw, 0.3));
    // the gun's lamp: a small searchlight on the gun shield, shining where the gun points. Dimmed and short while the
    // tower stands idle (a long beam from every tower across a base at night is noise); full and long while it fires,
    // so it picks out what the gun is shooting at through the muzzle flashes (seen in a real night fight: at idle
    // strength it was lost in them)
    const y = aimOf(st), k = GT.gun, lx = cx + (8 * Math.cos(y) - 3.6 * Math.sin(y)) * k, ly = cy + (8 * Math.sin(y) + 3.6 * Math.cos(y)) * k, lz = top + 12.6 * k;
    const hot = (st.since != null ? st.since : 99) < 1.5;
    L.push(DY(LT(lx, ly, lz, 4, "#fff2c8", hot ? 0.6 : 0.4)), DY(LT(lx, ly, lz, 14, "#fff0c0", hot ? 0.85 : 0.32, true, { yaw: y, spread: hot ? 0.2 : 0.24, len: hot ? 140 : 90 })));
    return L;
  }
  // the turret, in its own frame (x toward the target), drawn GT.gun times its modelled size: f 0 of attack is the shot
  function towerTurret(p, st) {
    const col = st.col, firing = st.pose === "attack", f = firing ? st.f : 1;
    p.sc(GT.gun);
    p.vcyl(0, 0, 0, 2.2, 9.5, BRASSDK, { top: BRASS, spec: true, topDecor: (c) => { c.fillStyle = BRASSDK; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; c.fillRect(Math.cos(a) * 8 - 0.3, Math.sin(a) * 8 - 0.3, 0.6, 0.6); } } });
    p.vcyl(0, 0, 2.2, 5, 4, IRONDK, { top: IRON });
    // the copper boiler behind for the traverse engine, and the ammunition locker
    tank(p, -7, 0, 2.2, 9, 2.6, COP, { dome: 2, bands: 1 });
    p.cap(-7, 0, 10.6, -7, 0, 13, 0.55, IRONDK);
    p.box(-3, -5.5, 4.5, 2.6, 1.8, 2.3, "#5a4428", { mat: "planks", bevel: true });
    // the breech casing and its crank, the drum magazine on top
    p.box(1.5, 0, 7, 4.5, 3.2, 3, BRASS, { mat: "brass", spec: true, bevel: true });
    const ca = firing ? f * TAU * 2 : 0;
    p.cap(0, 3.4, 7, 0, 5.2, 7, 0.5, IRONDK); p.cap(0, 5.2, 7, Math.cos(ca) * 2.4, 5.4, 7 + Math.sin(ca) * 2.4, 0.4, IRONDK); p.ball(Math.cos(ca) * 2.4, 5.8, 7 + Math.sin(ca) * 2.4, 0.6, "#5a3a20");
    p.vcyl(1, 0, 10, 12.4, 3.8, BRASS, { top: BRASSLT, spec: true, topDecor: (c) => { c.fillStyle = BRASSDK; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.fillRect(Math.cos(a) * 2.6 - 0.3, Math.sin(a) * 2.6 - 0.3, 0.6, 0.6); } c.beginPath(); c.arc(0, 0, 0.9, 0, TAU); c.fill(); } });
    // six barrels turning as it fires, brass bands
    const spin = (firing ? f : 0) * TAU * 0.5;
    for (let i = 0; i < 6; i++) { const a = spin + i / 6 * TAU; p.cap(6, Math.cos(a) * 1.7, 7 + Math.sin(a) * 1.7, 22, Math.cos(a) * 1.7, 7 + Math.sin(a) * 1.7, 0.6, "#2c2d32", { spec: true, dp: [14, Math.cos(a) * 1.7, 7 + Math.sin(a) * 1.7] }); }
    for (const x of [10, 20.5]) p.cap(x, 0, 7, x + 1.4, 0, 7, 2.6, BRASS, { butt: true, spec: true, dp: [x, 0, 7.2] });
    // the riveted gun shield in the owner's colour, curved round the breech
    const arc = [-0.95, -0.32, 0.32, 0.95].map((a) => [6.5 - (1 - Math.cos(a)) * 5, Math.sin(a) * 7.5]);
    for (let k = 0; k < 3; k++) {
      const [xa, ya] = arc[k], [xb, yb] = arc[k + 1], w = Math.hypot(xb - xa, yb - ya);
      p.poly([[xa, ya, 2.5], [xb, yb, 2.5], [xb, yb, 12], [xa, ya, 12]], col, { mat: ironT(col, 0.5), back: sh(col, -0.4), bevel: true, w, h: 9.5, frame: [[xa, ya, 12], [xb - xa, yb - ya, 0], [0, 0, -1]], decor: (c, pass) => { if (pass) return; c.fillStyle = "#e8d6a8"; for (let y = 1; y < 9; y += 2.6) { c.beginPath(); c.arc(0.8, y, 0.32, 0, TAU); c.fill(); c.beginPath(); c.arc(w - 0.8, y, 0.32, 0, TAU); c.fill(); } c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(0, 0, w, 0.7); } });
    }
    // the gun's lamp clamped on the shield's top edge, a brass barrel with its lens toward the target
    p.cap(5.4, 3.6, 12.6, 9, 3.6, 12.6, 1.1, BRASS, { spec: true, butt: true });
    p.ell(9.2, 3.6, 12.6, 0.35, 0.95, 0.95, "#fff4d0", { emit: true, ol: BRASSDK });
    p.mark("muzzle", 23, 0, 7);
    if (firing && f < 0.5) p.flash(23, 0, 7, 1, 0, 0, 2.6, 1 - f * 2);
  }
  bld("tower", { h: 70, tall: true, hit: 26, ground: towerGround, parts: towerParts, live: towerLive, lights: towerLights, own: { deck: DECK, para: PARA }, seed: 5,
    scaf: [{ B: [GT.cx - GT.r - 2, GT.cy - GT.r - 2, GT.cx + GT.r + 2, GT.cy + GT.r + 2], top: GT.top + 3 }], smoke: [[GT.cx - 6, GT.cy + 4, GT.top + 1]],
    turret: { at: [GT.cx, GT.cy, GT.top], r: 50, h: 28, draw: towerTurret, attack: { n: 3, dur: 0.2 } } });

  // ================================================================== Cannon Tower (2x2, tall)
  // A low square bastion of dressed stone, its corners cut, on a battered fieldstone plinth, belted in riveted iron
  // with the owner's stripe. The armoured iron cupola on the gun deck and its one long rifled gun (hydraulic recoil
  // cylinders, a muzzle brake) are the point of it; a shell hoist climbs the face and a pyramid of shot waits in the
  // yard. Heavy, dark and square where the gatling is round and brassy.
  const CT = { cx: 32, cy: 44, hw: 22, hd: 21, top: 24, c: 6, gun: 1.35 };
  function cannonGround(p) { p.poly(rect(2, 4, 62, 82).map(([x, y]) => [x, y, 0.1]), "#86807a", { mat: { name: "cobbles", scale: 0.85 }, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: 64, h: 84, ol: "rgba(40,36,30,.5)" }); }
  function cannonParts(p, st) {
    const col = st.col, { cx, cy, hw, hd, top, c } = CT;
    ph(p, "plinth", { a: 0.08, b: 0.18, mode: "clip", foot: true });
    roof(p, chamf(cx - hw - 4, cy - hd - 4, cx + hw + 4, cy + hd + 4, c + 3, c + 3), 4, 0, 6, STONED, null, { mat: fstone, topCol: false });
    ph(p, "wall");
    stack(p, cx - 14, cy - 16, 6, 38, 2, { band: 9 });
    layer(p);
    walls(p, chamf(cx - hw, cy - hd, cx + hw, cy + hd, c, c), 6, top, STONE, (ctx, w, h, i, pass) => {
      if (pass) return;
      for (let y = 3; y < h; y += 4.2) { ctx.fillStyle = "rgba(60,48,30,.22)"; ctx.fillRect(0, y, w, 0.5); }
      ctx.fillStyle = IRONDK; ctx.fillRect(0, 2, w, 4.4); ctx.fillStyle = col; ctx.fillRect(0, 3.2, w, 2); DECO.rivets(ctx, 1, 2.7, w - 1, 2.2); DECO.rivets(ctx, 1, 5.8, w - 1, 2.2);
      if (i === 4) {
        ctx.fillStyle = STONED; ctx.beginPath(); ctx.moveTo(w / 2 - 4.6, h); ctx.lineTo(w / 2 - 4.6, h - 6.5); ctx.arc(w / 2, h - 6.5, 4.6, Math.PI, 0); ctx.lineTo(w / 2 + 4.6, h); ctx.fill();
        ctx.fillStyle = "#2a1c10"; ctx.beginPath(); ctx.moveTo(w / 2 - 3.3, h); ctx.lineTo(w / 2 - 3.3, h - 6.5); ctx.arc(w / 2, h - 6.5, 3.3, Math.PI, 0); ctx.lineTo(w / 2 + 3.3, h); ctx.fill();
        ctx.fillStyle = IRON; for (let y = h - 9; y < h; y += 2.2) ctx.fillRect(w / 2 - 3.3, y, 6.6, 0.45);
        for (const x of [6, w - 8]) { ctx.fillStyle = "#140c08"; ctx.fillRect(x, 8.5, 1.6, 4.5); }
      }
      if (i === 3 || i === 5) { ctx.fillStyle = "#140c08"; ctx.fillRect(w / 2 - 0.8, 8.5, 1.6, 4); }
    }, { mat: ashlar, ao: 0.4, bevel: true });
    layer(p);
    // the gun deck: stone flags inside a low parapet, the brass race of the cupola
    ph(p, "deck", DECK);
    const deck = chamf(cx - hw, cy - hd, cx + hw, cy + hd, c, c);
    flat(p, deck, top, "#a8a090", { mat: { name: "ashlar", scale: 0.6 }, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = IRONDK; ctx.beginPath(); ctx.arc(cx, cy, 15.5, 0, TAU); ctx.fill(); ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(cx, cy, 15.5, 0, TAU); ctx.arc(cx, cy, 14.4, 0, TAU, true); ctx.fill(); } });
    layer(p);
    const pw = chamf(cx - hw, cy - hd, cx + hw, cy + hd, c, c);
    ph(p, "para", PARA);
    walls(p, pw, top, top + 3, STONED, (ctx, w, h) => { for (let x = 4; x < w - 2; x += 7) { ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(x, 0, 0.5, h); } }, { mat: ashlar, bevel: true });
    flat(p, pw, top + 3, STONE, { mat: ashlar, decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = "#a8a090"; const q = chamf(cx - hw + 2.2, cy - hd + 2.2, cx + hw - 2.2, cy + hd - 2.2, c - 1, c - 1); ctx.beginPath(); q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fill(); } } , db: -3, ol: false });
    // the shell hoist up the south-east face, a rack of shells, a pyramid of shot
    ph(p, "frame");
    for (const x of [cx + 13, cx + 16]) p.cap(x, cy + hd + 1, 6, x, cy + hd + 1, top + 8, 0.5, IRONDK);
    p.cap(cx + 13, cy + hd + 1, top + 8, cx + 16, cy + hd + 1, top + 8, 0.6, IRONDK);
    ph(p, "trim");
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4 - i; j++) for (let k = 0; k < 4 - i; k++) if (j === 3 - i || k === 3 - i || i === 3) p.ball(7 + j * 2.6 + i * 1.3, 72 + k * 2.2 + i * 1.1, 1.2 + i * 2, 1.25, "#2a2a2e", { spec: true, ol: false });
    for (let i = 0; i < 5; i++) p.cap(48 + i * 2.2, 74, 0, 48 + i * 2.2, 74, 6, 0.8, BRASS, { spec: true });
    // a bracket lantern beside the door
    p.cap(cx + 6.5, cy + hd + 0.2, 17, cx + 8, cy + hd + 1.6, 17, 0.3, IRONDK); p.box(cx + 8, cy + hd + 1.6, 15, 1, 1, 1.4, LAMP, { emit: true, ol: "#2a2a2e" });
  }
  function cannonLive(p, st, lv) {
    const col = st.col, t = st.t, { cx, cy, hd, top } = CT;
    flag(p, cx - 14, cy - 16, 41, 9, col, t, 8, lv);
    // the hoist's cage rides down after each shot and climbs back with the next shell
    const k = Math.min(1, st.since / 2.5), hz = 8 + (top - 2) * (k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2);
    p.box(cx + 14.5, cy + hd + 1.5, hz, 2, 1.4, 2, IRONDK, { cols: { f: "#3a3a40" } }); p.cap(cx + 14.5, cy + hd + 1.4, hz + 1, cx + 14.5, cy + hd + 1.4, hz + 2.6, 0.8, BRASS, { spec: true });
    stackSmoke(p, cx - 14, cy - 16, 6, 38, 0.3, lv);
    if (lv < 3) p.glow(cx + 8, cy + hd + 1, 15, 4, "#ffc060", 0.4);
  }
  function cannonLights(st) {
    const { cx, cy, hd, top } = CT;
    return [LT(cx, cy + hd + 2, 5, 20, "#ffb050", 0.5), LT(cx - 16, cy + hd + 0.5, 13, 7, Lw, 0.35), LT(cx + 16, cy + hd + 0.5, 13, 7, Lw, 0.35), LT(cx + 8, cy + hd + 1, 15, 14, "#ffc060", 0.6),
      LT(cx - 18, cy + hd - 6, 12, 6, Lw, 0.3), LT(cx + 18, cy + hd - 6, 12, 6, Lw, 0.3), LT(cx, cy, top + 14, 14, "#ffd090", 0.3)];
  }
  function cannonTurret(p, st) {
    const col = st.col, firing = st.pose === "attack", f = firing ? st.f : 1;
    const rc = firing ? -5 * Math.pow(1 - f, 2) : 0;           // the recoil: all the way back at the shot, run out after
    p.sc(CT.gun);
    p.vcyl(0, 0, 0, 3, 10.5, IRONDK, { top: false, mat: ironM });
    p.dome(0, 0, 3, 10.5, 8, IRON, { mat: ironM, spec: true });
    p.band(0, 0, 3, 10.5, 10.5, 8, 2, 1.6, 3.2, col, {});
    p.box(-6, 0, 10.4, 2.5, 2.4, 1.2, IRONDK, { cols: { t: "#3a3a40" } });                // the commander's hatch
    p.cap(-6, 0, 11.8, -6, 0, 14, 0.25, BRASS, { ol: false });                         // and his periscope
    p.box(6.5, 0, 7, 3, 4.4, 2.8, IRONDK, { mat: ironM, bevel: true });                  // the mantlet
    p.cap(4 + rc, 0, 7, 28 + rc, 0, 7, 1.7, "#2a2a2e", { r1: 1.4, spec: true, butt: true });
    for (const s of [-1, 1]) p.cap(5, s * 2.6, 7 + s * 0.6, 12 + rc * 0.6, s * 2.6, 7 + s * 0.6, 0.8, BRASS, { spec: true });
    p.cap(10 + rc, 0, 7, 12 + rc, 0, 7, 2.1, BRASS, { butt: true, spec: true });
    p.box(29.5 + rc, 0, 7, 1.8, 2.2, 1.7, "#2a2a2e", { bevel: true });                  // the muzzle brake
    p.mark("muzzle", 31.5 + rc, 0, 7);
    if (firing && f < 0.6) { p.flash(31.5 + rc, 0, 7, 1, 0, 0, 4, 1 - f / 0.6); p.puffs(32, 0, 8, f * 2, 3, { rise: 8, size: 3, drift: 4 }); }
  }
  bld("cannontower", { h: 70, tall: true, hit: 28, ground: cannonGround, parts: cannonParts, live: cannonLive, lights: cannonLights, own: { deck: DECK, para: PARA }, seed: 7,
    scaf: [{ B: [CT.cx - CT.hw, CT.cy - CT.hd, CT.cx + CT.hw, CT.cy + CT.hd], top: CT.top + 3 }], smoke: [[CT.cx - 8, CT.cy + 2, CT.top + 1]],
    turret: { at: [CT.cx, CT.cy, CT.top], r: 46, h: 22, draw: cannonTurret, attack: { n: 4, dur: 0.6 } } });
  // ================================================================== Tenement (2x2)
  // Workers' housing: a narrow three-storey block of sooty brick with stone sills, a mansard slated in the owner's
  // colour with dormers, chimney pots, a timber water tank on an iron trestle on the roof, an iron fire escape down the
  // front, washing strung across the yard, a fire bell on a post and a hose reel by the door. live: chimney smoke, the
  // washing, the lamp.
  const TN = { x0: 7, x1: 53, y0: 20, y1: 62, zW: 40, zR: 55 };
  // chimneys go up once the walls are, the fire escape is bolted on as they finish, the tank is hoisted last
  const TEN_ST = { chim: { a: 0.48, b: 0.74, mode: "clip" }, escape: { a: 0.5, b: 0.66, mode: "place" }, roofgear: { a: 0.8, b: 0.9, mode: "place" } };
  function tenYard(p, st) { yard(p, st, { drains: [[12, 76]], ruts: [] }); }
  function tenParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zW, zR } = TN;
    const plan = rect(x0, y0, x1, y1);
    walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [10.5, 20.5, 30.5], soot: true });
      winRow(ctx, w, 2.5, 6, 4, pass, { m: 3, skip: [[w / 2 - 6, w / 2 + 6]] });
      winRow(ctx, w, 12.5, 6, 4, pass, { m: 3 });
      winRow(ctx, w, 22.5, 6, 4, pass, { m: 3 });
      winRow(ctx, w, 32, 5.5, 4, pass, { m: 3 });
      if (pass === 0) { ctx.fillStyle = STONED; ctx.fillRect(w / 2 - 4, h - 10, 8, 10); ctx.fillStyle = col; ctx.fillRect(w / 2 - 5, h - 11.5, 10, 1.6); }
      else { ctx.fillStyle = "rgba(255,190,100,.95)"; ctx.fillRect(w / 2 - 2.6, h - 8.6, 5.2, 8.6); ctx.fillStyle = "rgba(60,30,10,.6)"; ctx.fillRect(w / 2 - 0.25, h - 8.6, 0.5, 8.6); }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, 11, zW, zR, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.7); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    for (const x of [18, 30, 42]) {
      block(p, x - 3, y1 - 6.5, x + 3, y1 - 2.5, zW + 1.5, zW + 7.5, CREAM, { mat: ashlar, decor: { f: (ctx, w, h, pass) => win(ctx, 1.4, 1.3, w - 2.8, h - 2, pass, { dark: x === 30 }) } });
      p.gable(x - 3.8, y1 - 7.4, x + 3.8, y1 - 2, zW + 7.5, 3.2, col, { alongY: true, mat: slate(col), endCol: CREAM });
    }
    // chimney stacks with pots along the back
    ph(p, "chim", TEN_ST.chim);
    for (const x of [14, 46]) {
      block(p, x - 4, y0 + 2, x + 4, y0 + 7, zW, zR + 9, BRICK, { mat: brick, cols: { t: STONED } });
      for (const k of [-2, 0, 2]) p.vcyl(x + k, y0 + 4.5, zR + 9, zR + 12, 0.9, "#b8683c", { top: "#1a1210" });
    }
    // the water tank on its trestle
    ph(p, "roofgear", TEN_ST.roofgear);
    const wx = 33, wy = y0 + 12, wz = zR;
    for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) p.cap(wx + dx, wy + dy, wz, wx + dx * 0.8, wy + dy * 0.8, wz + 6, 0.5, IRONDK);
    p.vcyl(wx, wy, wz + 6, wz + 14, 5.5, "#8a6a3e", { mat: "planks", top: false, decor: (ctx, at) => { for (const z of [wz + 8, wz + 12]) for (let a = -1.4; a <= 1.45; a += 0.35) at(a, z, (c) => { c.fillStyle = "#2a2a2e"; c.fillRect(-0.8, -0.4, 1.6, 0.8); }); } });
    p.cone(wx, wy, wz + 14, wz + 17.5, 6.2, col, { mat: slate(col) });
    p.ball(wx, wy, wz + 18, 0.8, BRASS, { spec: true });
    layer(p);
    // the fire escape: two iron landings and a stair down the front
    ph(p, "escape", TEN_ST.escape);
    const fy = y1 + 2.4;
    for (const z of [10.5, 20.5, 30.5]) {
      p.box(17, fy - 0.6, z, 8, 1.6, 0.3, IRON, { cols: { t: "#5a5a62" } });
      p.seg(9, fy + 1, z + 3.5, 25, fy + 1, z + 3.5, "#2a2a2e", 0.4);
      for (let x = 9; x <= 25.1; x += 2) p.seg(x, fy + 1, z, x, fy + 1, z + 3.5, "#2a2a2e", 0.22);
    }
    p.cap(23, fy, 10.5, 12, fy, 20.5, 0.8, "#2a2a2e"); p.cap(12, fy, 20.5, 23, fy, 30.5, 0.8, "#2a2a2e"); p.cap(12, fy + 1, 0, 23, fy + 1, 10.5, 0.8, "#2a2a2e");
    // the steam main along the foot, a hose reel, the fire bell, a lamp, the washing pole
    ph(p, "wall");
    pipe(p, [[x0, y1 + 1, 2.5], [x1 + 2, y1 + 1, 2.5], [x1 + 2, y1 + 1, 0]], 0.9, COP);
    gauge(p, x1 - 4, y1 + 1.6, 4.6, 1.1);
    ph(p, "trim");
    p.vcyl(56, 70, 0, 6, 2.6, "#b8322a", { top: "#8a2018" }); gearAt(p, 56, 72.7, 3.2, 2.4, 10, 0.3, BRASS, { spokes: 4 });
    p.cap(4, 72, 0, 4, 72, 14, 0.5, IRONDK); p.dome(4, 72, 14, 1.8, 2.2, BRASS, { spec: true });
    lamp(p, 30, 74, 12);
    for (const x of [6, 40]) p.cap(x, 70, 0, x, 70, 12, 0.4, "#5a4028");
    crate(p, 46, 76, 2.4); barrel(p, 52, 78);
  }
  function tenLive(p, st, lv) {
    const col = st.col, t = st.t, { y0 } = TN;
    for (const x of [14, 46]) p.emit(lv >= 3 ? "darksmoke" : "smoke", x, y0 + 4.5, TN.zR + 13, 0.45);
    if (lv < 3) lampGlow(p, 30, 74, 12, t);
    // washing strung from the fire escape to the pole, flapping (torn down when the block is badly hit)
    if (lv >= 3) return;
    const ax = 6, ay = 70, az = 11.6, bx = 40, by = 70, bz = 11.6;
    p.seg(ax, ay, az, bx, by, bz, "#d8d0c0", 0.25);
    const cl = ["#e8e0d0", col, "#c8b898", "#e8e0d0", "#8a9ab0"];
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.6) / 5.4, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, z = az + (bz - az) * u - Math.sin(u * Math.PI) * 2, w = Math.sin(t * 3 + i * 1.3) * 0.9;
      p.poly([[x - 1.6, y, z], [x + 1.6, y, z], [x + 1.6, y + w, z - 3.6], [x - 1.6, y + w, z - 3.6]], cl[i], { back: sh(cl[i], -0.3), ol: "rgba(40,30,20,.5)", lw: 0.3 });
    }
  }
  function tenLights(st) {
    const { x0, x1, y1, zW } = TN, L = [];
    for (const z of [35, 25.5, 15.5, 6.5]) L.push(...winL(x0 + 3, x1 - 3, y1, z, 4, 8, 0.38));
    for (const x of [18, 30, 42]) L.push(LT(x, y1 - 2, zW + 4.5, 7, Lw, 0.35));
    L.push(LT(30, y1 + 1, 4, 14, "#ffbe64", 0.5), LT(30, 74, 13.8, 14, "#ffc060", 0.65));
    return L;
  }
  bld("tenement", { h: 66, hit: 22, ground: tenYard, parts: tenParts, live: tenLive, lights: tenLights, own: TEN_ST, seed: 9,
    scaf: [{ B: [TN.x0, TN.y0, TN.x1, TN.y1], top: TN.zW }], smoke: [[24, 48, 38]] });

  // ================================================================== Aether Pump (3x3, on a vent)
  // A walking-beam pump over an aether vent: the iron A-frame carries the rocking beam, its pump rod plunging into
  // a riveted brass well-head capped over the vent (the owner's band round it, a glowing sight-glass, gauges), a
  // flywheel and crank in front of a little brick engine house with its stack; the drawn aether glows in a great
  // glass receiver globe on a brass stand, and filled canisters wait on a handcart. variant "d": the vent is dry
  // (dark vent, empty globe and canisters, the beam at rest).
  const PU = { wx: 64, wy: 86, px: 42, pz: 44, fx: 18, fy: 92, fz: 13 };
  const AE = "#7ff0e0";
  const dryOf = (st) => st.v === "d" || !!(st.extra && st.extra.dry);
  // the vent under the well-head: its stone ring and the glow (part of the yard; it stays while the pump is built)
  function pumpVent(q, st) {
    const dry = dryOf(st), { wx, wy } = PU;
    q.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [wx + Math.cos(a) * 19, wy + Math.sin(a) * 17, 0.3]; }), "#8a8070", { mat: ashlar, ol: "rgba(40,36,30,.6)" });
      q.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [wx + Math.cos(a) * 16, wy + Math.sin(a) * 14, 0.4]; }), dry ? "#3a3632" : "#2a6a6a", { emit: !dry, ol: dry ? "#2a2622" : "#a0fff0", lw: 0.6, decor: (ctx, pass) => {
        if (pass || dry) return;
        const g = ctx.createRadialGradient(wx, wy, 2, wx, wy, 16); g.addColorStop(0, "rgba(220,255,250,.9)"); g.addColorStop(0.6, "rgba(90,220,210,.5)"); g.addColorStop(1, "rgba(20,80,90,.2)"); ctx.fillStyle = g; ctx.fillRect(wx - 20, wy - 20, 40, 40);
      }, frame: [[0, 0, 0.4], [1, 0, 0], [0, 1, 0]], w: 96, h: 125 });
  }
  function pumpYard(p, st) { yard(p, st, { drains: [[86, 116]], extra: (q) => pumpVent(q, st) }); }
  const PUMP_ST = { ab: { a: 0.36, b: 0.64, mode: "clip" }, globe: { a: 0.78, b: 0.9, mode: "place" } };
  function pumpParts(p, st) {
    const col = st.col, dry = dryOf(st), { wx, wy, px, pz, fx, fy, fz } = PU;
    stack(p, 12, 26, 0, 58, 3.6, { band: 12 });
    layer(p);
    // the engine house at the back-left
    const plan = rect(6, 28, 40, 60);
    walls(p, plan, 0, 20, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], soot: true });
      if (i === 2) { win(ctx, 4, 4, 6, 10, pass); win(ctx, w - 10, 4, 6, 10, pass); if (pass === 0) { ctx.fillStyle = "#3a2416"; ctx.fillRect(w / 2 - 4, h - 12, 8, 12); ctx.fillStyle = "#5a3a20"; for (let x = -3; x <= 3; x += 2) ctx.fillRect(w / 2 + x - 0.2, h - 12, 0.4, 12); } }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, 8, 20, 29, col, null, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    ph(p, "trim");
    p.vcyl(23, 44, 29, 33, 2.5, IRONDK, { top: "#2a2a2e" });
    ph(p, "wall");
    layer(p);
    // the receiver globe on its brass stand (back-right), piped from the well-head
    const gx = 80, gy = 48;
    p.vcyl(gx, gy, 0, 3, 7, STONED, { top: STONE, mat: ashlar });
    ph(p, "frame");
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; p.cap(gx + Math.cos(a) * 5, gy + Math.sin(a) * 5, 3, gx + Math.cos(a) * 2, gy + Math.sin(a) * 2, 20, 0.7, BRASS, { spec: true }); }
    p.vcyl(gx, gy, 19, 21, 4, BRASSDK, { top: BRASS });
    ph(p, "globe", PUMP_ST.globe);
    p.ball(gx, gy, 29, 9, dry ? "#8a9a9c" : "#9ff8ec", { emit: !dry, a: dry ? 0.55 : 0.85, spec: true, ol: "#2a4a4a" });
    p.band(gx, gy, 29, 9.3, 9.3, 9.3, 2, -0.7, 0.7, BRASSDK, { spec: true });
    p.vcyl(gx, gy, 37.5, 40, 2, BRASS, { top: BRASSLT, spec: true });
    ph(p, "wall");
    pipe(p, [[wx + 8, wy - 6, 16], [gx, wy - 6, 16], [gx, gy + 4, 16], [gx, gy + 4, 20]], 1, BRASS);
    layer(p);
    // the A-frame: four iron legs meeting at the beam's bearing
    ph(p, "ab", PUMP_ST.ab);
    for (const [dx, dy] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) p.cap(px + dx, wy + dy, 0, px + dx * 0.12, wy + dy * 0.12, pz - 1.5, 1.1, IRON, { spec: true });
    for (const dy of [-9, 9]) p.cap(px - 7, wy + dy * 0.75, 10, px + 7, wy + dy * 0.75, 10, 0.6, IRONDK);
    p.box(px, wy, pz - 1.2, 2, 2.4, 1.6, BRASSDK, { cols: { t: BRASS } });
    // the flywheel's crank pit and bearings, the well-head over the vent
    ph(p, "wall");
    block(p, fx - 8, fy - 5, fx + 8, fy + 3, 0, 4, STONED, { mat: ashlar, bevel: true });
    ph(p, "frame");
    for (const dy of [-3, 1.5]) p.cap(fx, fy + dy, 4, fx, fy + dy, fz, 0.9, IRONDK);
    ph(p, "wall");
    p.vcyl(wx, wy, 0, 3, 13, STONED, { top: STONE, mat: ashlar });
    tank(p, wx, wy, 3, 21, 10, BRASS, { dome: 5, bands: 2 });
    ph(p, "frame");
    p.vcyl(wx, wy, 10.5, 13.5, 10.4, col, { top: false, mat: ironT(col, 0.5), dp: [wx, wy + 11, 3.1] });
    p.vcyl(wx, wy, 25.5, 28, 2.4, IRONDK, { top: "#1a1a1e" });
    ph(p, "trim");
    // the sight glass, gauges and a valve wheel on the well-head's front
    p.cap(wx - 5, wy + 9.2, 5, wx - 5, wy + 9.2, 18, 1.1, dry ? "#7a8a8c" : AE, { emit: !dry, spec: true, ol: "#2a2a2e" });
    gauge(p, wx + 3, wy + 10.5, 15, 1.6); gauge(p, wx + 6.5, wy + 9.2, 10, 1.2);
    valve(p, wx + 11, wy + 2, 18, 1.6);
    pipe(p, [[wx - 10, wy + 4, 6], [fx + 9, wy + 4, 6]], 0.9, COP);
    layer(p);
    // canisters on a handcart, a lamp, coal for the engine
    ph(p, "trim");
    const cx = 22, cy = 112;
    p.box(cx, cy, 4, 11, 4, 0.8, "#6e4c2c", { mat: "planks", bevel: true });
    for (const dx of [-8, 8]) gearAt(p, cx + dx, cy + 4.4, 3, 3, 8, 0.4, "#4a3420", { spokes: 4, back: "#2a1a10" });
    for (let i = 0; i < 5; i++) { const x = cx - 8 + i * 4; p.vcyl(x, cy, 4.8, 10, 1.6, dry ? "#8a9a9c" : AE, { emit: !dry, top: BRASS, spec: true, ol: "#2a3a3a" }); p.vcyl(x, cy, 10, 11, 1.7, BRASS, { top: BRASSLT }); }
    lamp(p, 44, 114, 14);
    coal(p, 8, 74, 5.5);
  }
  function pumpLive(p, st, lv) {
    const col = st.col, t = st.t, dry = dryOf(st), { wx, wy, px, pz, fx, fy, fz } = PU;
    // the beam rocks on its bearing; its west end turns the crank, its east end works the pump rod (seized when the
    // pump is badly hit)
    const ph2 = dry || lv >= 3 ? 0.9 : t * 1.6, a = Math.sin(ph2) * 0.16, L = 26, R = 24;
    const ex = px + Math.cos(a) * R, ez = pz + Math.sin(a) * R, wxE = px - Math.cos(a) * L, wzE = pz - Math.sin(a) * L;
    const cr = Math.sin(ph2) * 6;                                  // the crank pin's height about the shaft
    gearAt(p, fx, fy + 4.2, fz, 11, 24, ph2, BRASS, { spokes: 6 });
    const cpx = fx + Math.cos(ph2) * 6, cpz = fz + cr;
    p.ball(cpx, fy + 5.2, cpz, 1, IRONDK);
    p.cap(wxE, wy + 3, wzE, cpx, fy + 5, cpz, 0.9, IRON, { spec: true, db: 3 });
    p.cap(wxE, wy, wzE, ex, wy, ez, 1.8, col, { mat: ironT(col, 0.5), spec: true, db: 2 });
    p.cap(wxE + 6, wy, wzE + 0.5, ex - 4, wy, ez + 0.5, 1.95, IRONDK, { butt: true, db: 1.5 });
    p.ball(px, wy, pz, 1.4, BRASS, { spec: true, db: 3 });
    // the horse-head and the pump rod into the well-head
    const hx = ex + 1, hz = ez;
    p.cap(hx, wy, hz + 3, hx + 2, wy, hz - 3, 2.2, IRONDK, { db: 2.5 });
    p.cap(wx, wy, hz - 3, wx, wy, 27, 0.7, "#c8ccd0", { spec: true, db: 2 });
    p.box(wx, wy, hz - 4, 1.3, 1.3, 1, BRASS);
    if (!dry) {
      // aether rising in the sight glass, the globe pulsing, a shimmer over the vent (leaking from the hits)
      const k = 0.5 + 0.5 * Math.sin(t * 3.2);
      p.glow(80, 48, 29, 14 + k * 3, "#7ff0e0", 0.35 + 0.15 * k);
      p.glow(wx, wy, 2, 22, "#7ff0e0", 0.3 + 0.1 * Math.sin(t * 2));
      for (let i = 0; i < 5; i++) { const u = (t * 0.45 + i / 5) % 1, a2 = i * 2.4; p.ball(wx + Math.cos(a2) * 13, wy + Math.sin(a2) * 11, u * 18, 0.9 * (1 - u), "#c8fff8", { emit: true, ol: false, a: 1 - u }); }
      p.emit("steam", 23, 44, 34, work(st) ? 0.6 : 0.3);
      if (lv >= 2) p.emit("steam", wx + 9, wy + 4, 14, 0.4 * lv);
    }
    stackSmoke(p, 12, 26, 0, 58, dry ? 0.15 : 0.5, lv);
    if (lv < 3) lampGlow(p, 44, 114, 14, t);
  }
  function pumpLights(st, wk) {
    const dry = dryOf(st), L = [LT(44, 114, 15.8, 14, "#ffc060", 0.6), LT(13, 61, 10, 9, Lw, 0.35), LT(33, 61, 10, 9, Lw, 0.35), LT(23, 61, 4, 12, "#ffb050", 0.35)];
    if (!dry) L.push(LT(80, 48, 29, 18, AE, 0.6, false), LT(PU.wx, PU.wy, 4, 22, AE, 0.5, false), LT(22, 112, 9, 8, AE, 0.4, false));
    if (!dry && wk) L.push(DY(LT(80, 48, 29, 22, AE, 0.25, false)));
    return L;
  }
  bld("pump", { h: 60, hit: 22, ground: pumpYard, parts: pumpParts, live: pumpLive, lights: pumpLights, own: PUMP_ST, seed: 11, keep: pumpVent,
    scaf: [{ B: [6, 28, 40, 60], top: 20, o: {} }], smoke: [[23, 50, 24], [64, 86, 24]],
    variant: (e) => e.extra && e.extra.dry ? "d" : "" });

  // ================================================================== Barracks (3x3)
  // A fortified depot: a brick block under an owner-slated mansard between two crenellated round towers (a
  // searchlight on the east one), a stone gatehouse in the middle with the drill clock over a portcullis and banners
  // in the owner's colour, a siren on its roof; the sanded drill square in front, a field gun and sandbags at its
  // corner. live: recruits drilling on the square (marching while training), the searchlight sweeping, the clock.
  const BK = { x0: 18, x1: 78, y0: 26, y1: 60, zW: 24, zR: 34, gx0: 36, gx1: 60, gy1: 70, gz: 34, tr: 10.5, tz: 36, ty: 62 };
  // the chimneys rise from the roof once the walls are up; the gatehouse's leads and the siren come last
  const BAR_ST = { chim: { a: 0.48, b: 0.74, mode: "clip" }, leads: { a: 0.62, b: 0.76, mode: "clip", timber: 0.54, roofy: true } };
  function barYard(p, st) {
    yard(p, st, { drains: [[10, 116]], extra: (q) => {
      q.poly(rect(10, 76, 86, 116).map(([x, y]) => [x, y, 0.3]), "#c8b48a", { mat: { name: "earth", tint: "#d8c49a", mode: "source-over", ta: 0.6 }, ol: "rgba(80,60,30,.6)", frame: [[0, 0, 0.3], [1, 0, 0], [0, 1, 0]], w: 96, h: 125, decor: (ctx, pass) => {
        if (pass) return; ctx.strokeStyle = "rgba(255,250,230,.55)"; ctx.lineWidth = 0.7; ctx.strokeRect(14, 80, 68, 32);
        ctx.fillStyle = "rgba(90,70,40,.18)"; for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.ellipse(28 + j * 10, 86 + i * 8, 2.6, 1.6, 0, 0, TAU); ctx.fill(); }
      } });
    } });
  }
  function barTower(p, x, y, col) {
    const { tr, tz } = BK;
    p.vcyl(x, y, 0, tz, tr, BRICK, { r1: tr - 0.6, mat: brick, top: false, ao: 0.35, decor: (ctx, at, pass) => {
      if (pass) return;
      for (const a of [-0.5, 0.5]) at(a, tz - 8, (c) => { c.fillStyle = STONE; c.fillRect(-1.5, -0.6, 3, 6.6); c.fillStyle = "#140c08"; c.fillRect(-0.6, 0.4, 1.2, 5); });
      at(0, tz - 22, (c) => { c.fillStyle = STONE; c.fillRect(-1.6, -0.6, 3.2, 7); c.fillStyle = "#140c08"; c.fillRect(-0.6, 0.4, 1.2, 5.4); });
      for (const z of [3, tz - 3]) at(-1.5, z, (c) => { c.fillStyle = STONE; c.fillRect(0, 0, 60, 1.4); });
    } });
    p.vcyl(x, y, tz - 1, tz, tr + 1, STONE, { top: "#9a9080", mat: ashlar });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; p.box(x + Math.cos(a) * tr, y + Math.sin(a) * tr, tz + 1.8, 1.6, 1.6, 1.8, STONE, { mat: ashlar, dp: [x + Math.cos(a) * tr, y + Math.sin(a) * tr, tz] }); }
    void col;
  }
  function barParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zW, zR, gx0, gx1, gy1, gz, ty } = BK;
    ph(p, "chim", BAR_ST.chim);
    stack(p, 26, 30, zW, zR + 16, 2.6, { band: 8 }); stack(p, 70, 30, zW, zR + 16, 2.6, { band: 8 });
    ph(p, "wall");
    layer(p);
    const plan = rect(x0, y0, x1, y1);
    walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [11] });
      winRow(ctx, w, 3, 6.5, 6, pass, { m: 2, skip: [[w / 2 - 14, w / 2 + 14]] });
      winRow(ctx, w, 14, 6.5, 6, pass, { m: 2, skip: [[w / 2 - 14, w / 2 + 14]] });
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, 9, zW, zR, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.7); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    barTower(p, 13, ty, col); barTower(p, 83, ty, col);
    // the gatehouse
    const gp = rect(gx0, 40, gx1, gy1);
    walls(p, gp, 0, gz, STONE, (ctx, w, h, i, pass) => {
      if (pass) return;
      for (let y = 3; y < h; y += 3.6) { ctx.fillStyle = "rgba(60,48,30,.22)"; ctx.fillRect(0, y, w, 0.5); }
      if (i !== 2) return;
      ctx.fillStyle = STONED; ctx.fillRect(0, 0, w, 2.4); ctx.fillRect(0, h - 2.6, w, 2.6);
      // the drill clock
      const cy = 7.5;
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(w / 2, cy, 5.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#f4ead0"; ctx.beginPath(); ctx.arc(w / 2, cy, 4.6, 0, TAU); ctx.fill();
      ctx.fillStyle = "#2a2018"; for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; ctx.fillRect(w / 2 + Math.cos(a) * 3.9 - 0.3, cy + Math.sin(a) * 3.9 - 0.3, 0.6, 0.6); }
      banner(ctx, 2.4, 4, 3.8, 11, col); banner(ctx, w - 6.2, 4, 3.8, 11, col);
      // the arch and its portcullis
      ctx.fillStyle = STONED; ctx.beginPath(); ctx.moveTo(w / 2 - 8, h); ctx.lineTo(w / 2 - 8, h - 12); ctx.arc(w / 2, h - 12, 8, Math.PI, 0); ctx.lineTo(w / 2 + 8, h); ctx.fill();
      ctx.fillStyle = "#1e1610"; ctx.beginPath(); ctx.moveTo(w / 2 - 6.6, h); ctx.lineTo(w / 2 - 6.6, h - 12); ctx.arc(w / 2, h - 12, 6.6, Math.PI, 0); ctx.lineTo(w / 2 + 6.6, h); ctx.fill();
      ctx.fillStyle = "#4a4a50"; for (let x = -6; x <= 6; x += 2) ctx.fillRect(w / 2 + x - 0.3, h - 18, 0.6, 18); for (let y = h - 16; y < h; y += 2.4) ctx.fillRect(w / 2 - 6.6, y, 13.2, 0.5);
    }, { mat: ashlar, ao: 0.4 });
    layer(p);
    ph(p, "leads", BAR_ST.leads);
    flat(p, gp, gz, "#9a9080", { mat: ashlar });
    roof(p, rect(gx0 + 2.5, 42.5, gx1 - 2.5, gy1 - 2.5), 7, gz, gz + 8, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 0.8, w, 0.6); } }, { mat: slate(col), topCol: "#6a6c70", topMat: { name: "iron", a: 0.35 } });
    ph(p, "wall");
    // the parapet with its merlons and the corner bartizans' caps
    walls(p, gp, gz, gz + 2, STONE, null, { mat: ashlar });
    for (let x = gx0 + 1.5; x < gx1 - 1; x += 4) p.box(x + 1, gy1 - 0.9, gz + 3, 1.1, 0.9, 1, STONE, { mat: ashlar, cols: { t: "#d8ceb4" } });
    for (const x of [gx0, gx1]) for (let y = 44; y < gy1 - 2; y += 5) p.box(x + (x === gx0 ? 0.9 : -0.9), y, gz + 3, 0.9, 1.1, 1, STONE, { mat: ashlar, cols: { t: "#d8ceb4" } });
    for (const x of [gx0, gx1]) { p.vcyl(x, gy1, gz - 4, gz + 3.5, 2.4, STONE, { mat: ashlar, top: "#d8ceb4" }); p.cone(x, gy1, gz + 3.5, gz + 7, 2.8, col, { mat: slate(col) }); }
    // the siren on its post on the roof's ridge
    ph(p, "trim");
    p.cap(48, 52, gz + 8, 48, 52, gz + 12, 0.5, IRONDK);
    p.cone(48, 54, gz + 12, gz + 12.1, 2.6, "#c8382c", { r1: 1.2 });
    p.vcyl(48, 52, gz + 11, gz + 14, 1.8, "#c8382c", { top: "#a02820" });
    layer(p);
    // an armoury door with crossed rifles on the west wing, crates; the field gun and sandbags
    p.at(28, y1 + 0.2, 8, (ctx) => { ctx.scale(1, C); ctx.strokeStyle = "#3a2a18"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(3, 3); ctx.moveTo(3, -3); ctx.lineTo(-3, 3); ctx.stroke(); });
    crate(p, 24, 70, 2.6); crate(p, 30, 71, 2.2);
    sandbags(p, 64, 110, 4, 2);
    const gx = 76, gy = 104;
    ph(p, "trim");
    for (const dy of [-3.4, 3.4]) gearAt(p, gx, gy + dy, 3.4, 3.4, 12, 0.2, "#6a4a2a", { spokes: 6, back: "#2a1a10" });
    p.cap(gx - 2, gy, 3.6, gx - 10, gy, 1, 0.8, "#5a3a20");
    p.cap(gx, gy, 4, gx + 9, gy - 3, 6, 1.4, "#2a2a2e", { r1: 1.1, spec: true });
    barrel(p, 86, 92);
    under(p, "trim", () => barSquare(p, st));
  }
  // the drill square's kit (the men themselves are out on the field: figures this small looked silly beside the
  // units): a rifle rack with the company's rifles, ammunition boxes and a powder keg by it, and two straw butts
  // with painted rings on easels at the back of the range; the practice dummies and the colours are live (barLive)
  function barSquare(p, st) {
    // the rifle rack: two trestles, a rail, the rifles leaning on it butt-down, brass bands catching the light
    const ry = 84.5, rx0 = 18, rx1 = 33;
    for (const x of [rx0, rx1]) { p.cap(x, ry - 2.2, 0, x, ry, 7.4, 0.55, WOODD); p.cap(x, ry + 2.2, 0, x, ry, 7.4, 0.55, WOODD); }
    p.cap(rx0 - 0.6, ry, 7.2, rx1 + 0.6, ry, 7.2, 0.55, "#7a5430", { spec: true });
    p.cap(rx0, ry + 1.4, 1.6, rx1, ry + 1.4, 1.6, 0.4, WOODD, { ol: false });
    for (let i = 0; i < 7; i++) {
      const x = rx0 + 1.6 + i * 1.95, b = [x + 0.3, ry + 1.9, 0.4], m = [x - 0.1, ry - 0.5, 9.6];
      p.cap(...b, ...lerp3(b, m, 0.36), 0.62, "#5a3a20", { ol: false });
      p.cap(...lerp3(b, m, 0.3), ...m, 0.32, "#2e3036", { spec: true, ol: false });
      p.cap(...lerp3(b, m, 0.62), ...lerp3(b, m, 0.66), 0.42, BRASS, { ol: false });
    }
    // ammunition boxes, one open on its cartridges, and a powder keg
    crate(p, 15.5, 97, 2.6); crate(p, 15.5, 97, 2.1, 5.2); crate(p, 21.5, 99, 2.4);
    p.box(21.5, 99, 4.95, 2.1, 2.1, 0.12, "#3a2a18", { ol: false, decor: { t: (c, w, h) => { c.fillStyle = BRASS; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(0.6 + i * w / 4, 0.6 + j * h / 4, 0.32, 0, TAU); c.fill(); } } } });
    p.vcyl(26.5, 101, 0, 4.2, 2.1, "#4a3020", { mat: "planks", top: "#3a2418", decor: (ctx, at) => { for (const z of [0.8, 3.4]) for (let a = -1.4; a <= 1.45; a += 0.35) at(a, z, (c) => { c.fillStyle = "#1e1e22"; c.fillRect(-0.6, -0.3, 1.2, 0.6); }); } });
    // the butts: straw boss on a three-legged easel, rings painted on a canvas face toward the square
    for (const x of [46, 60]) {
      const y = 83, zc = 6.4;
      p.cap(x - 3, y + 1.6, 0, x - 2.2, y, zc + 2, 0.4, WOODD); p.cap(x + 3, y + 1.6, 0, x + 2.2, y, zc + 2, 0.4, WOODD); p.cap(x, y - 3.2, 0, x, y - 0.6, zc + 1.6, 0.4, WOODD);
      p.ell(x, y - 0.2, zc, 4.2, 1.4, 4.2, "#c8a860", { mat: { name: "thatch", a: 0.5 } });
      p.at(x, y + 1.25, zc, (c) => {
        c.scale(1, C);
        for (const [r, col] of [[3.7, "#efe6cc"], [2.8, "#b8302a"], [1.9, "#efe6cc"], [1.0, "#b8302a"], [0.4, "#1a1410"]]) { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); }
        c.fillStyle = "#1a1410"; for (const [dx, dy] of [[-1.3, -0.6], [0.9, 1.2], [1.9, -1.6]]) { c.beginPath(); c.arc(dx, dy, 0.22, 0, TAU); c.fill(); }   // shot holes
      }, { dp: [x, y + 4, zc] });
    }
    void st;
  }
  // a practice dummy: a sack of straw on a post with a crossbar for arms, a target painted on its chest; it rocks
  // on its post when struck (k: how far over, -1..1) and lies on the sand when the depot is badly hit (down)
  function dummy(p, x, y, k, down) {
    p.push(); p.tr(x, y, 0);
    if (down) { p.tr(0, 0, 1.2); p.rx(1.45); }
    else p.rx(k * 0.3);
    p.cap(0, 0, 0, 0, 0, 12.5, 0.5, WOODD);
    p.cap(-4.4, 0, 9.6, 4.4, 0, 9.6, 0.45, WOODD);
    for (const sd of [-1, 1]) p.ell(sd * 4.4, 0, 9.6, 1.1, 1.0, 1.0, "#c8b080", { mat: { name: "thatch", a: 0.4 }, ol: false });
    p.ell(0, 0, 7.0, 2.9, 2.5, 3.8, "#b8a070", { mat: { name: "thatch", a: 0.55 } });
    for (const z of [-2.2, 2.2]) p.band(0, 0, 7.0, 2.95, 2.55, 3.85, 2, z - 0.3, z + 0.3, "#6a5030", { ol: false });
    p.ball(0, 0, 12.2, 1.5, "#c0a878", { mat: { name: "thatch", a: 0.4 } });
    p.at(0, 2.6, 7.2, (c) => { c.scale(1, C); for (const [r, col] of [[2.0, "#efe6cc"], [1.35, "#b8302a"], [0.6, "#efe6cc"]]) { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); } }, { dp: [0, 4, 7.2] });
    p.pop();
  }
  function barLive(p, st, lv) {
    const col = st.col, t = st.t, { gy1, gz, tz } = BK;
    // the clock's hands (stopped when it is hit)
    if (lv < 4) p.at(48, gy1 + 0.3, gz - 7.5, (ctx) => { ctx.scale(1, C); const tt = lv >= 2 ? 777 : t, m = tt / 60 * TAU, h = tt / 720 * TAU + 1; ctx.strokeStyle = "#1a1410"; ctx.lineCap = "round"; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(h) * 2.6, -Math.cos(h) * 2.6); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(m) * 3.8, -Math.cos(m) * 3.8); ctx.stroke(); });
    flag(p, 13, BK.ty, tz + 3.5, 10, col, t, 8, lv);
    // the searchlight on the east tower, sweeping (knocked out at the last level)
    const sa = searchA(t), sx = 83, sy = BK.ty, sz = tz + 4;
    p.vcyl(sx, sy, tz, tz + 2, 2, IRONDK, { top: IRON });
    p.cap(sx - Math.cos(sa) * 1.5, sy - Math.sin(sa) * 1.5, sz, sx + Math.cos(sa) * 2, sy + Math.sin(sa) * 2, sz + 0.8, 2, BRASS, { spec: true, butt: true });
    p.ball(sx + Math.cos(sa) * 2.3, sy + Math.sin(sa) * 2.3, sz + 0.8, 1.6, lv >= 4 ? "#3a3a36" : "#fffbe0", { emit: true, ol: false });
    if (lv < 4) p.glow(sx + Math.cos(sa) * 3, sy + Math.sin(sa) * 3, sz + 1, 6, "#fff4c0", 0.6);
    // the practice dummies: each rocks on its post in turn while a man is trained (bayonet drill), still otherwise;
    // knocked askew, then flat, as the depot is broken. The regiment's colours on a staff at the square's corner.
    const drill = work(st);
    [[34, 101], [46, 101], [58, 101]].forEach(([x, y], i) => {
      const ph2 = (t * 0.9 + i / 3) % 1, k = drill ? Math.exp(-ph2 * 6) * Math.sin(ph2 * 34) : 0;
      dummy(p, x, y, lv >= 3 ? (i - 1) * 0.9 : k, lv >= 4 && i !== 1);
    });
    p.vcyl(79, 85, 0, 1.4, 1.6, STONE, { top: "#9a9080" });
    flag(p, 79, 85, 1.4, 19, col, t, 11, lv);
    for (const x of [26, 70]) stackSmoke(p, x, 30, BK.zW, BK.zR + 16, 0.35, lv);
  }
  const searchA = (t) => 0.5 + Math.sin(t * 0.6) * 1.1;   // over the drill yard and the approach, east to south-west
  function barLights(st) {
    const { y1, gy1, ty, tz } = BK, L = [];
    for (const z of [17.5, 6.5]) L.push(...winL(25, 35, y1, z, 2, 8, 0.35), ...winL(61, 71, y1, z, 2, 8, 0.35));
    L.push(LT(48, gy1 + 1, 5, 20, "#ffb050", 0.5), LT(48, gy1 + 1, 26.5, 8, "#ffe0a8", 0.3));
    for (const x of [13, 83]) L.push(LT(x, ty + 10.5, 16, 6, Lw, 0.35), LT(x, ty + 10.5, 30, 6, Lw, 0.35));
    if (dmgLevel(st) < 4) { const a = searchA(st.t || 0); L.push(DY(LT(83 + Math.cos(a) * 3, ty + Math.sin(a) * 3, tz + 5, 14, "#fff4c8", 0.5, true, { yaw: a, spread: 0.18, len: 150 }))); }
    return L;
  }
  bld("barracks", { h: 50, hit: 24, ground: barYard, parts: barParts, live: barLive, lights: barLights, own: BAR_ST, seed: 13,
    scaf: [{ B: [BK.gx0, 40, BK.gx1, BK.gy1], top: BK.gz, o: { l: [60, 70], r: [60, 70], b: false } }, { B: [BK.x0, BK.y0, BK.x1, BK.y1], top: BK.zW, o: { f: false, l: [26, 48], r: [26, 48] } },
      { B: [13 - BK.tr, BK.ty - BK.tr, 13 + BK.tr, BK.ty + BK.tr], top: BK.tz, o: { r: false } }, { B: [83 - BK.tr, BK.ty - BK.tr, 83 + BK.tr, BK.ty + BK.tr], top: BK.tz, o: { l: false } }],
    smoke: [[30, 52, 30], [66, 52, 30]] });

  // ================================================================== Royal Academy (3x3)
  // Cream ashlar under an owner-slated hipped roof: a columned portico with a pediment bearing the owner's arms, two
  // storeys of tall lit windows, a verdigris observatory dome on the roof with its brass refractor poking from the
  // slit, a brass orrery on the west roof, a glazed lantern on the east one, lamps and clipped hedges along the
  // front. live: the refractor sweeping the sky, the orrery's planets turning, the lamps.
  const AC = { x0: 8, x1: 88, y0: 32, y1: 90, zW: 26, zR: 40, ox: 48, oy: 58, or: 15 };
  // chimneys after the walls; the observatory's drum, dome and refractor, the lantern and the orrery on the roof last
  const AC_ST = { chim: { a: 0.48, b: 0.7, mode: "clip" }, obs: { a: 0.74, b: 0.92, mode: "place" } };
  function acYard(p, st) { yard(p, st, { drains: [[14, 116]], ruts: [48], rutY: 98 }); }
  function acParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zW, zR, ox, oy, or } = AC;
    const plan = chamf(x0, y0, x1, y1, 5);
    walls(p, plan, 0, zW, CREAM, (ctx, w, h, i, pass) => {
      if (pass === 0) {
        for (let y = h - 9; y < h - 3; y += 3) { ctx.fillStyle = "rgba(60,48,30,.25)"; ctx.fillRect(0, y, w, 0.5); }
        ctx.fillStyle = STONED; ctx.fillRect(0, h - 3, w, 3); ctx.fillRect(0, 0, w, 2.4); ctx.fillRect(0, 11.5, w, 1.2);
        ctx.fillStyle = "rgba(0,0,0,.2)"; for (let x = 1; x < w; x += 2.4) ctx.fillRect(x, 2.4, 1, 1);
      }
      const n = Math.max(1, Math.round(w / 9));
      winRow(ctx, w, 3.6, 7, n, pass, { m: 2, skip: i === 4 ? [[w / 2 - 15, w / 2 + 15]] : null });
      winRow(ctx, w, 14, 6.5, n, pass, { m: 2, square: true, skip: i === 4 ? [[w / 2 - 15, w / 2 + 15]] : null });
    }, { mat: ashlar, ao: 0.35 });
    layer(p);
    roof(p, plan, 14, zW, zR, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.7); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    // the observatory: a stone drum and the verdigris dome, its shutter slit open to the south
    ph(p, "obs", AC_ST.obs);
    p.vcyl(ox, oy, zR, zR + 5, or + 1, STONE, { mat: ashlar, top: STONED, decor: (ctx, at, pass) => {
      for (let a = -1.25; a <= 1.26; a += 0.5) at(a, zR + 3.6, (c) => {
        if (!pass) { c.fillStyle = STONED; c.beginPath(); c.arc(0, 0, 1.5, 0, TAU); c.fill(); }
        c.fillStyle = pass ? "rgba(255,200,120,.85)" : "#3a2a1a"; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
      });
    } });
    p.cap(ox - or - 1, oy, zR + 5, ox + or + 1, oy, zR + 5, 0.01, STONED);
    p.dome(ox, oy, zR + 5, or, 12, VERD, { mat: { name: "copper", tint: VERD, ta: 0.5 }, spec: true });
    for (let i = 0; i < 9; i++) {
      const b = (i - 4) * 0.36, pts = [];
      for (let k = 0; k <= 6; k++) { const e = k / 6 * Math.PI / 2; pts.push([ox + Math.sin(b) * (or + 0.1) * Math.cos(e), oy + Math.cos(b) * (or + 0.1) * Math.cos(e), zR + 5 + 12.1 * Math.sin(e)]); }
      for (let k = 0; k < 6; k++) p.cap(...pts[k], ...pts[k + 1], i === 3 || i === 5 ? 0.6 : 0.28, i === 3 || i === 5 ? BRASSDK : sh(VERD, -0.35), { ol: false, db: 30 });
    }
    { const pts = []; for (let k = 0; k <= 8; k++) { const e = k / 8 * Math.PI / 2; for (const s of [-1, 1]) pts.push([ox + s * 2.2 * Math.cos(e) * 0.9, oy + (or + 0.2) * Math.cos(e), zR + 5 + 12.2 * Math.sin(e)]); }
      const L = pts.filter((_, i) => i % 2 === 0), R = pts.filter((_, i) => i % 2 === 1).reverse(); p.poly(L.concat(R), "#14101a", { emit: true, ol: false, db: 31 });
      // lamplight inside the slit, warm at its foot and fading up into the dark; the two shutter leaves slid aside
      const lo = (k) => { const e = k / 8 * Math.PI / 2; return [[ox - 2 * Math.cos(e) * 0.9, oy + (or + 0.25) * Math.cos(e), zR + 5 + 12.2 * Math.sin(e)], [ox + 2 * Math.cos(e) * 0.9, oy + (or + 0.25) * Math.cos(e), zR + 5 + 12.2 * Math.sin(e)]]; };
      for (let k = 0; k < 4; k++) { const [a, b] = lo(k), [c2, d2] = lo(k + 1); p.poly([a, b, d2, c2], "#ffb860", { emit: true, ol: false, a: 0.75 - k * 0.18, db: 32 }); }
      for (const s of [-1, 1]) { const q = []; for (let k = 0; k <= 8; k++) { const e = k / 8 * Math.PI / 2, ww = s * (2.4 + 2.6 * (1 - k / 8 * 0.4)); for (const u of [2.3, 2.3 + Math.abs(ww) - 2.3]) q.push([ox + s * Math.abs(u) * Math.cos(e) * 0.9, oy + (or + 0.45) * Math.cos(e), zR + 5 + 12.4 * Math.sin(e)]); }
        const A = q.filter((_, i) => i % 2 === 0), B = q.filter((_, i) => i % 2 === 1).reverse(); p.poly(A.concat(B), sh(VERD, 0.12), { ol: BRASSDK, lw: 0.35, db: 31.5 }); } }
    // the orrery on the west roof, the glazed lantern on the east
    p.vcyl(24, 50, zR, zR + 2, 4, BRASSDK, { top: BRASS });
    p.cap(24, 50, zR + 2, 24, 50, zR + 7, 0.5, BRASS);
    block(p, 68, 46, 78, 56, zR, zR + 5, "#a8d0d8", { hard: true, cols: { t: "#c8e8f0" }, decor: { f: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 2.5) c.fillRect(x - 0.2, 0, 0.4, h); }, t: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 2.5) c.fillRect(x - 0.2, 0, 0.4, h); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, 0, w, h * 0.3); } } });
    p.cone(73, 51, zR + 5, zR + 9, 6.5, "#b8dce4", { ol: IRONDK, spec: true });
    ph(p, "chim", AC_ST.chim);
    for (const x of [26, 70]) { block(p, x - 2.5, y0 + 2, x + 2.5, y0 + 6, zR - 4, zR + 6, CREAM, { mat: ashlar, cols: { t: STONED } }); }
    ph(p, "wall");
    layer(p);
    // the portico: steps, four columns, the entablature, the pediment with the owner's arms
    for (let i = 0; i < 3; i++) block(p, 30 - i * 1.6, y1, 66 + i * 1.6, y1 + 5 + i * 3.2, 0, 4 - i * 1.3, i ? "#d8ceb4" : STONE, { mat: ashlar, bevel: true });
    for (const x of [33, 42, 54, 63]) {
      p.vcyl(x, y1 + 3, 4, 5.4, 2.4, STONED, { top: STONE });
      p.vcyl(x, y1 + 3, 5.4, 22, 1.8, "#f4eedc", { r1: 1.65, top: false, decor: (ctx, at) => { for (const a of [-1, -0.5, 0, 0.5, 1]) at(a, 5.4, (cc) => { cc.fillStyle = "rgba(60,50,30,.16)"; cc.fillRect(-0.12, 0, 0.24, 16.6); }); } });
      p.box(x, y1 + 3, 22.8, 2.4, 2.4, 0.8, STONE, { bevel: true });
    }
    block(p, 30, y1 - 2, 66, y1 + 5, 23.6, 27, STONE, { mat: ashlar, decor: { f: (ctx, w, h) => { ctx.fillStyle = "rgba(0,0,0,.18)"; for (let x = 1; x < w; x += 2.2) ctx.fillRect(x, h - 1.1, 1, 1.1); ctx.fillStyle = BRASSDK; ctx.font = "bold 2px serif"; ctx.textAlign = "center"; ctx.fillText("SCIENTIA", w / 2, 2.2); } } });
    p.gable(29.5, y1 - 4, 66.5, y1 + 5.5, 27, 7.5, col, { alongY: true, mat: slate(col), endCol: STONE, endMat: ashlar, endDecor: (ctx, w, h, pass) => {
      if (pass) return;
      ctx.strokeStyle = "rgba(80,60,40,.6)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(3, h - 0.7); ctx.lineTo(w / 2, 1.2); ctx.lineTo(w - 3, h - 0.7); ctx.closePath(); ctx.stroke();
      ctx.save(); ctx.translate(w / 2, h * 0.62); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-2.2, -2); ctx.lineTo(2.2, -2); ctx.lineTo(2.2, 0.6); ctx.lineTo(0, 2.4); ctx.lineTo(-2.2, 0.6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = BRASS; ctx.lineWidth = 0.5; ctx.stroke(); ctx.fillStyle = BRASSLT; ctx.beginPath(); ctx.arc(0, -0.2, 0.8, 0, TAU); ctx.fill(); ctx.restore();
    } });
    ph(p, "trim");
    p.ball(48, y1 + 5.5, 35, 1, BRASS, { spec: true });
    // the door behind the columns
    p.at(48, y1 + 0.2, 9, (ctx) => { ctx.scale(1, C); const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, "#ffe2a0"); g.addColorStop(1, "#ff9a40"); ctx.fillStyle = STONED; ctx.fillRect(-5, -10, 10, 19); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-3.6, 9); ctx.lineTo(-3.6, -5); ctx.arc(0, -5, 3.6, Math.PI, 0); ctx.lineTo(3.6, 9); ctx.fill(); });
    layer(p);
    // hedges, lamps and urns along the front
    ph(p, "trim");
    for (const [a, b] of [[10, 26], [70, 86]]) block(p, a, y1 + 6, b, y1 + 12, 0, 5, PAL.leaf, { mat: "leaf", bevel: true });
    for (const x of [27, 69]) lamp(p, x, y1 + 16, 14);
    for (const x of [16, 80]) { p.vcyl(x, y1 + 18, 0, 3, 2.4, STONE, { r1: 1.6, top: false }); p.vcyl(x, y1 + 18, 3, 5.5, 2.6, STONE, { top: PAL.leaf }); }
  }
  function acLive(p, st, lv) {
    const t = st.t, { zR, ox, oy } = AC;
    // the refractor: from the slit, sweeping slowly across the southern sky (jammed, then gone when it is hit)
    const tt = lv >= 2 ? 9 : t, a = Math.PI / 2 + Math.sin(tt * 0.25) * 0.5, el = lv >= 3 ? 0.2 : 0.75 + Math.sin(tt * 0.17) * 0.12;
    const bx = ox, by = oy + 6, bz = zR + 10, L = 17, tx = bx + Math.cos(a) * Math.cos(el) * L, ty = by + Math.sin(a) * Math.cos(el) * L, tz = bz + Math.sin(el) * L;
    if (lv < 4) {
      p.cap(bx, by, bz, tx, ty, tz, 1.7, BRASS, { r1: 2.1, spec: true, butt: true, db: 40 });
      p.cap(tx, ty, tz, tx + Math.cos(a) * 0.6, ty + Math.sin(a) * 0.6, tz + 0.5, 2.2, BRASSDK, { butt: true, db: 41 });
      p.cap(bx + (tx - bx) * 0.3, by + (ty - by) * 0.3, bz + (tz - bz) * 0.3 + 2.4, bx + (tx - bx) * 0.55, by + (ty - by) * 0.55, bz + (tz - bz) * 0.55 + 2.4, 0.6, BRASS, { db: 42 });
    }
    // the orrery: the sun and its planets on their arms (stopped when the academy is hit)
    const cx = 24, cy = 50, cz = zR + 8, to = lv >= 2 ? 3 : t;
    p.ball(cx, cy, cz, 1.6, lv >= 3 ? "#8a7a50" : "#ffd060", { emit: lv < 3, spec: true });
    if (lv < 3) p.glow(cx, cy, cz, 5, "#ffc040", 0.45);
    for (let i = 0; i < 3; i++) { const r = 3.5 + i * 2.2, w = to * (1.2 - i * 0.3) + i * 2, px = cx + Math.cos(w) * r, py = cy + Math.sin(w) * r; p.seg(cx, cy, cz - 0.6, px, py, cz - 0.6, BRASSDK, 0.25); p.ball(px, py, cz - 0.4, 0.7 + i * 0.2, ["#8ab0d8", "#c86a40", "#d8c890"][i], { spec: true, ol: false }); }
    for (const x of [27, 69]) if (lv < 3 || x < 48) lampGlow(p, x, AC.y1 + 16, 14, t);
    p.glow(48, AC.y1 + 0.5, 6, 9, "#ffc060", 0.3);
  }
  function acLights(st) {
    const { y1, zR, ox, oy } = AC, L = [];
    for (const z of [19, 9]) L.push(...winL(13, 32, y1, z, 2, 9, 0.38), ...winL(64, 83, y1, z, 2, 9, 0.38), LT(9, y1 - 4, z, 7, Lw, 0.3), LT(87, y1 - 4, z, 7, Lw, 0.3));
    L.push(LT(48, y1 + 1, 6, 22, "#ffc060", 0.55), LT(73, 51, zR + 6, 14, "#ffe0a8", 0.45), LT(ox, oy + 14, zR + 11, 9, "#ffd8a0", 0.35));
    L.push(LT(27, y1 + 16, 15.8, 14, "#ffc060", 0.65), LT(69, y1 + 16, 15.8, 14, "#ffc060", 0.65), LT(24, 50, zR + 8, 8, "#ffc040", 0.4, false));
    return L;
  }
  bld("academy", { h: 55, hit: 24, ground: acYard, parts: acParts, live: acLive, lights: acLights, own: AC_ST, seed: 15,
    scaf: [{ B: [AC.x0, AC.y0, AC.x1, AC.y1], top: AC.zW }], smoke: [[28, 76, 34], [70, 76, 34]] });

  // ================================================================== Engineering Works (3x3)
  // A brick workshop under an owner-slated roof with a glazed ridge lantern; on its front the great brass gear train
  // that drives the shop (turning), a roller door, racks of aether jars on the roof; at the front-right a Tesla coil
  // on its riveted dynamo house with hazard stripes, arcing while it works; a clockwork spider prototype hangs from
  // a hoist in the yard. live: the gears, the coil's sparks, the spider swaying, smoke.
  const WK = { x0: 6, x1: 64, y0: 26, y1: 78, zW: 30, zR: 40, cx: 80, cy: 86 };
  // the ridge lantern and the jar racks go on the finished roof; the coil is wound up its mast once the dynamo house
  // stands, its brass toroid last
  const WK_ST = { lantern: { a: 0.78, b: 0.9, mode: "place" }, coil: { a: 0.5, b: 0.8, mode: "clip" } };
  function wkYard(p, st) { yard(p, st, { drains: [[12, 116]], ruts: [36], rutY: 80 }); }
  function wkParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zW, zR, cx, cy } = WK;
    stack(p, 56, 28, 0, 62, 3.4, { band: 11 });
    layer(p);
    const plan = rect(x0, y0, x1, y1);
    walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], soot: true });
      if (i !== 2) return;
      // the roller door, the gear train's housing behind it, a high row of windows
      winRow(ctx, w, 4, 6, 6, pass, { m: 2, square: true, skip: [[0, 30]] });
      if (pass === 0) {
        ctx.fillStyle = "#1a1208"; ctx.beginPath(); ctx.arc(16, h - 14, 13.5, Math.PI, 0); ctx.lineTo(29.5, h); ctx.lineTo(2.5, h); ctx.fill();
        ctx.fillStyle = STONE; ctx.lineWidth = 1.4; ctx.strokeStyle = STONE; ctx.beginPath(); ctx.arc(16, h - 14, 14.2, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = "#5a5a62"; ctx.fillRect(32, h - 13, 14, 13); ctx.fillStyle = "#3a3a40"; for (let y = h - 12; y < h; y += 1.4) ctx.fillRect(32, y, 14, 0.5);
        ctx.fillStyle = col; ctx.fillRect(31, h - 15, 16, 1.6);
        for (let x = 0; x < 16; x += 2.4) { ctx.fillStyle = x % 4.8 < 2.4 ? "#e8c030" : "#1a1a1a"; ctx.fillRect(31 + x, h - 1.2, 2.4, 1.2); }
      } else { const g = ctx.createRadialGradient(15, h - 4, 1, 15, h - 4, 12); g.addColorStop(0, "rgba(255,170,80,.8)"); g.addColorStop(1, "rgba(255,120,40,0)"); ctx.fillStyle = g; ctx.fillRect(4, h - 22, 22, 22); }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, 11, zW, zR, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.7); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    // the glazed ridge lantern and racks of aether jars on the roof
    ph(p, "lantern", WK_ST.lantern);
    block(p, 20, 42, 50, 54, zR, zR + 4, "#a8d0d8", { hard: true, cols: { t: "#c0e4ec" }, decor: { f: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 3) c.fillRect(x - 0.2, 0, 0.4, h); } } });
    p.gable(19, 41, 51, 55, zR + 4, 3.5, "#b8dce4", { endCol: IRONDK, decor: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 3) c.fillRect(x - 0.2, 0, 0.4, h); c.fillStyle = "rgba(255,255,255,.3)"; c.fillRect(0, 0, w, h * 0.4); } });
    for (let i = 0; i < 5; i++) { const x = 24 + i * 5; p.vcyl(x, y1 - 7, zW + 2, zW + 7, 1.6, "#7ff0e0", { emit: true, top: BRASS, spec: true, ol: "#2a3a3a" }); }
    layer(p);
    // the low shed behind the coil: plain brick under a riveted iron roof (kept quiet, so the coil reads against it)
    ph(p, "wall");
    const sp = rect(68, 34, 92, 64);
    walls(p, sp, 0, 13, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], soot: true, quoins: false }); }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, sp, 6, 13, 18, IRON, null, { mat: ironM, topCol: IRONDK });
    layer(p);
    // the Tesla coil on its dynamo house
    ph(p, "wall");
    block(p, cx - 13, cy - 12, cx + 13, cy + 8, 0, 14, IRON, { mat: ironM, bevel: true, decor: { f: (ctx, w, h, pass) => {
      if (pass) return;
      DECO.rivets(ctx, 1, 1, w - 1, 2.4); DECO.rivets(ctx, 1, h - 3.5, w - 1, 2.4);
      for (let x = 0; x < w; x += 3) { ctx.fillStyle = (x / 3) % 2 ? "#1a1a1a" : "#e8c030"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 3, h); ctx.lineTo(x + 4.5, h - 2.4); ctx.lineTo(x + 1.5, h - 2.4); ctx.fill(); }
      for (const gx of [w * 0.3, w * 0.7]) { ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(gx, 6.5, 2.4, 0, TAU); ctx.fill(); ctx.fillStyle = "#f4ecd8"; ctx.beginPath(); ctx.arc(gx, 6.5, 1.8, 0, TAU); ctx.fill(); ctx.strokeStyle = "#1a1410"; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(gx, 6.5); ctx.lineTo(gx + 1.2, 5.6); ctx.stroke(); }
    } } });
    ph(p, "coil", WK_ST.coil);
    p.vcyl(cx, cy - 2, 14, 17, 5.5, "#2a2a2e", { top: "#3a3a40" });
    p.vcyl(cx, cy - 2, 17, 50, 4.4, COP, { r1: 3.4, mat: copM, spec: true, top: false, decor: (ctx, at) => { for (let z = 18; z < 50; z += 0.9) for (let a = -1.4; a <= 1.45; a += 0.5) at(a, z, (c) => { c.fillStyle = "rgba(60,24,8,.45)"; c.fillRect(-1.6, 0, 3.2, 0.3); }); } });
    p.ell(cx, cy - 2, 52, 7, 7, 2.6, BRASS, { spec: true });
    p.ball(cx, cy - 2, 55, 1.3, "#e8f4ff", { spec: true });
    // the spider prototype's hoist
    ph(p, "frame");
    for (const x of [6, 30]) p.cap(x, 100, 0, x, 100, 26, 0.8, IRONDK);
    p.cap(5, 100, 26, 31, 100, 26, 1, IRONDK);
    ph(p, "trim");
    crate(p, 40, 106, 3); barrel(p, 46, 112);
  }
  function wkLive(p, st, lv) {
    const col = st.col, t = st.t, wk = work(st), { y1, cx, cy } = WK, sp = wk ? 1.4 : 0.35;
    // the gear train on the front, meshing
    gearAt(p, 16, y1 + 1.2, 14, 12.5, 22, t * sp, BRASS, { spokes: 6, db: 2 });
    gearAt(p, 31, y1 + 1.4, 21, 5.4, 10, -t * sp * 2.3 + 0.16, BRASS, { spokes: 4, db: 2.2 });
    gearAt(p, 30.5, y1 + 1.4, 8, 4, 8, -t * sp * 3.1, "#b88a40", { spokes: 0, db: 2.2 });
    // the spider prototype swinging on its chain (fallen off its hook at the last level)
    const sw = Math.sin(t * 0.9) * 1.6, sx = 18 + sw, sz = lv >= 4 ? 2.6 : 13;
    if (lv < 4) p.seg(18, 100, 26, sx, 100, sz + 3.5, "#2a2a2e", 0.35);
    p.ell(sx, 100, sz, 4.2, 3.4, 2.6, BRASS, { spec: true });
    p.ball(sx + 3.6, 100, sz + 0.5, 1.6, BRASSDK, { spec: true });
    p.ball(sx + 4.8, 100.8, sz + 0.8, 0.5, col, { emit: true, ol: false });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const lx = sx - 2.6 + i * 1.8, k = Math.sin(t * 2 + i) * 0.6; p.chain([[lx, 100 + s * 2.6, sz], [lx + 0.6, 100 + s * 5, sz + 1.5], [lx + 0.8 + k, 100 + s * 6.2, sz - 4]], 0.45, 0.3, IRONDK); }
    // the coil: sparks and arcs while it works, a crackle at the top now and then otherwise
    // (a broken coil spits short arcs now and then)
    const tz = 52, on = lv >= 3 ? (t * 2.1) % 2.3 < 0.12 : wk || (t * 1.3) % 3 < 0.25;
    if (on) {
      const R = OB.rng(Math.floor(t * 14));
      for (let k = 0; k < (wk ? 3 : 1); k++) {
        const a = R() * TAU, len = 8 + R() * 8, pts = [[cx, cy - 2, tz]];
        for (let j = 1; j <= 5; j++) { const u = j / 5; pts.push([cx + Math.cos(a) * len * u + (R() - 0.5) * 2.4, cy - 2 + Math.sin(a) * len * u * 0.8 + (R() - 0.5) * 2.4, tz + (R() - 0.3) * 4 * u - u * u * 6]); }
        for (let j = 0; j < 5; j++) p.seg(...pts[j], ...pts[j + 1], "#e8f4ff", 0.5, { emit: true });
      }
      p.glow(cx, cy - 2, tz, 12, "#a8d8ff", wk ? 0.65 : 0.4);
    }
    stackSmoke(p, 56, 28, 0, 62, wk ? 1 : 0.45, lv);
    if (wk) p.emit("spark", 15, y1 + 2, 4, 0.5);
  }
  function wkLights(st, wk) {
    const { y1, zW, cx, cy } = WK, L = [...winL(36, 62, y1, zW - 7, 4, 8, 0.4), LT(16, y1 + 1, 6, 16, "#ffaa50", 0.55, false), LT(35, 48, WK.zR + 4, 14, "#ffd8a0", 0.4)];
    L.push(LT(28, y1 - 4, WK.zW + 4, 6, AE, 0.35, false));
    if (wk) L.push(DY(LT(cx, cy - 2, 52, 18, "#a8d8ff", 0.4 + 0.3 * Math.abs(Math.sin((st.t || 0) * 17)), false)), DY(LT(16, y1 + 2, 4, 16, "#ffb060", 0.3, false)));
    return L;
  }
  bld("works", { h: 55, hit: 24, ground: wkYard, parts: wkParts, live: wkLive, lights: wkLights, own: WK_ST, seed: 17,
    scaf: [{ B: [WK.x0, WK.y0, WK.x1, WK.y1], top: WK.zW }, { B: [WK.cx - 13, WK.cy - 12, WK.cx + 13, WK.cy + 8], top: 14, o: { b: false } }], smoke: [[46, 62, 36], [24, 50, 36]] });

  // ================================================================== Steam Foundry and Heavy Foundry (4x4)
  // A casting hall of brick under a sawtooth roof: slate in the owner's colour, each tooth's glazing turned to the
  // light (so it shows from the south), ventilator cowls on the ridges; three banded stacks behind; at the west end
  // the riveted iron cupola furnace with its charging bridge, the tap and a ladle of molten iron; on the south face a
  // great arched furnace door glowing, banners, gauges. The Steam Foundry's east bay is an iron-ribbed barrel-vault
  // hangar with a glazed fan over its roller shutter and rails running in; the Heavy Foundry's is an armour-plated
  // bay in the owner's colour with hazard-striped doors under a lattice gantry crane carrying a hull plate, and a
  // fourth, taller stack. live: the furnace's glow and sparks, the pour, smoke, the crane.
  const FD = { x0: 34, x1: 92, y0: 54, y1: 128, zW: 38, rise: 10, fx: 19, fy: 98, fz: 58 };
  // the cupola goes up as an iron drum on its brick hearth while the hall's walls rise; the charging bridge is hung
  // when both stand; the bay's vault ribs, glazing and the Heavy Foundry's gantry follow the hall's roof
  const FD_ST = { cupola: { a: 0.22, b: 0.66, mode: "clip" }, bridge: { a: 0.64, b: 0.74, mode: "place" }, bay: { a: 0.62, b: 0.84, mode: "clip", timber: 0.54, roofy: true }, gantry: { a: 0.66, b: 0.86, mode: "clip" } };
  function fdYard(p, st) { yard(p, st, { drains: [[10, 158]], ruts: [109], rutY: 134, extra: (q) => {
    for (const x of [102, 116]) q.cap(x, 134, 0.5, x, 165, 0.5, 0.6, "#8a8a90", { spec: true, ol: "#2a2a2e" });
  } }); }
  // the sawtooth roof over x0..x1, y0..y1: n teeth, each a slate slope rising south to a glazed face
  function sawtooth(p, col, x0, x1, y0, y1, n, z0, rise) {
    const d = (y1 - y0) / n;
    for (let k = 0; k < n; k++) {
      const ya = y0 + d * k, yb = ya + d, w = x1 - x0;
      spoly(p, [[x0, ya, z0], [x1, ya, z0], [x1, yb - 0.01, z0 + rise], [x0, yb - 0.01, z0 + rise]], col, { mat: slate(col), cull: true, frame: [[x0, yb, z0 + rise], [1, 0, 0], [0, -d, -rise]], w, h: Math.hypot(d, rise), decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, 0, w, 0.7); } } });
      p.poly([[x0, yb, z0 + rise], [x1, yb, z0 + rise], [x1, yb, z0], [x0, yb, z0]], "#8ab0b8", { frame: [[x0, yb, z0 + rise], [1, 0, 0], [0, 0, -1]], w, h: rise, dp: [(x0 + x1) / 2, yb, z0], decor: (ctx, pass) => {
        if (pass === 0) {
          const g = ctx.createLinearGradient(0, 0, 0, rise); g.addColorStop(0, "#c8e4ec"); g.addColorStop(1, "#5a7a84"); ctx.fillStyle = g; ctx.fillRect(0, 0, w, rise);
          ctx.fillStyle = IRONDK; for (let x = 0; x <= w; x += 3.2) ctx.fillRect(x - 0.25, 0, 0.5, rise); ctx.fillRect(0, rise / 2 - 0.2, w, 0.4); ctx.fillRect(0, 0, w, 0.6);
        } else { ctx.fillStyle = "rgba(255,150,60,.28)"; ctx.fillRect(0, rise * 0.55, w, rise * 0.45); }
      } });
      for (const x of [x0 + w * 0.3, x0 + w * 0.7]) { p.vcyl(x, ya + d * 0.55, z0 + rise * 0.6, z0 + rise * 0.6 + 4, 1.4, IRON, { top: false }); p.dome(x, ya + d * 0.55, z0 + rise * 0.6 + 4, 2.2, 1.6, IRONDK); }
      layer(p);
    }
  }
  function fdParts(p, st, heavy) {
    const col = st.col, { x0, x1, y0, y1, zW, rise, fx, fy, fz } = FD;
    for (const x of [48, 63, 78]) stack(p, x, 46, 0, 84, 3.8, { band: 11 });
    if (heavy) stack(p, 110, 50, 0, 92, 4.8, { band: 10 });
    layer(p);
    // the casting hall
    const plan = rect(x0, y0, x1, y1);
    walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], soot: true });
      if (i !== 2) return;
      for (const x of [5, w - 11]) win(ctx, x, 6, 6, 18, pass);
      if (pass === 0) {
        banner(ctx, 13, 4, 4, 15, col); banner(ctx, w - 17, 4, 4, 15, col);
        ctx.fillStyle = STONE; ctx.beginPath(); ctx.moveTo(w / 2 - 11, h); ctx.lineTo(w / 2 - 11, h - 15); ctx.arc(w / 2, h - 15, 11, Math.PI, 0); ctx.lineTo(w / 2 + 11, h); ctx.fill();
        ctx.fillStyle = "#2a1408"; ctx.beginPath(); ctx.moveTo(w / 2 - 9.5, h); ctx.lineTo(w / 2 - 9.5, h - 15); ctx.arc(w / 2, h - 15, 9.5, Math.PI, 0); ctx.lineTo(w / 2 + 9.5, h); ctx.fill();
        ctx.fillStyle = BRASS; ctx.fillRect(w / 2 - 10, 1.6, 20, 1.6); ctx.fillStyle = BRASSDK; for (let x = w / 2 - 9; x < w / 2 + 9; x += 1.6) ctx.fillRect(x, 1.9, 0.8, 1);
        ctx.save(); ctx.translate(w / 2, h - 27.5); ctx.fillStyle = col; DECO.gear(ctx, 2.2, 8, 0.6); ctx.fill(); ctx.restore();
      } else {
        const g = ctx.createLinearGradient(0, h - 25, 0, h); g.addColorStop(0, "rgba(255,150,60,.7)"); g.addColorStop(1, "rgba(255,210,120,.95)"); ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(w / 2 - 9.5, h); ctx.lineTo(w / 2 - 9.5, h - 15); ctx.arc(w / 2, h - 15, 9.5, Math.PI, 0); ctx.lineTo(w / 2 + 9.5, h); ctx.fill();
        ctx.fillStyle = "rgba(40,20,8,.7)"; ctx.fillRect(w / 2 - 3, h - 8, 6, 8);
      }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    ph(p, "roof");
    sawtooth(p, col, x0, x1, y0, y1, 4, zW, rise);
    ph(p, "wall");
    // gauges and a pipe along the front
    pipe(p, [[x0 + 2, y1 + 1, zW - 4], [x1 - 2, y1 + 1, zW - 4]], 0.7, COP);
    gauge(p, x0 + 20, y1 + 1.6, 14, 1.4); gauge(p, x1 - 20, y1 + 1.6, 14, 1.4);
    layer(p);
    // the cupola furnace and its charging bridge
    p.vcyl(fx, fy, 0, 8, 13, BRICK, { mat: brick, top: STONED });
    ph(p, "cupola", FD_ST.cupola);
    p.vcyl(fx, fy, 8, fz, 10.5, IRON, { r1: 9.5, mat: ironM, spec: true, top: false, decor: (ctx, at) => { for (let z = 14; z < fz; z += 8) for (let a = -1.45; a <= 1.46; a += 0.2) at(a, z, (c) => { c.fillStyle = "#8a8a90"; c.fillRect(-0.3, -0.3, 0.6, 0.6); }); } });
    for (const z of [18, 34]) p.vcyl(fx, fy, z, z + 2, 10.3 - (z - 8) / (fz - 8) + 0.3, BRASS, { top: false, spec: true });
    p.vcyl(fx, fy, 26, 28.5, 10.2, col, { top: false, mat: ironT(col, 0.5) });
    p.cone(fx, fy, fz, fz + 6, 11.5, IRONDK, { r1: 4, mat: ironM });
    p.vcyl(fx, fy, fz + 6, fz + 9, 3.6, IRONDK, { top: "#0c0a09" });
    ph(p, "trim");
    gauge(p, fx + 4, fy + 10.2, 22, 1.6);
    ph(p, "bridge", FD_ST.bridge);
    p.cap(fx + 8, fy, 44, x0, fy - 6, zW + 4, 1.6, IRON, { db: 2 });
    for (const dy of [-2.6, 2.6]) p.seg(fx + 8, fy + dy, 47.5, x0, fy - 6 + dy, zW + 7.5, "#2a2a2e", 0.5);
    // the tap spout, the ladle on its stand, coal and pig iron
    ph(p, "trim");
    p.cap(fx + 2, fy + 10, 9, fx + 6, fy + 16, 6, 1.4, IRONDK);
    p.vcyl(fx + 8, fy + 22, 0, 2, 4, IRONDK, { top: IRON });
    p.vcyl(fx + 8, fy + 22, 2, 8, 4.4, "#3a3a40", { r1: 5, top: false, mat: ironM });
    p.ell(fx + 8, fy + 22, 7.9, 4.6, 4.6, 0.01, "#ff9a30", { emit: true, ol: "#2a1a10" });
    coal(p, 12, 140, 6.5);
    for (let i = 0; i < 4; i++) p.box(32 + i * 1.6, 146 + i * 0.4, 0.9 + i * 1.6, 5, 1.6, 0.8, "#4a4a50", { bevel: true });
    lamp(p, 93, 140, 16);
  }
  function hangar(p, st) {
    const col = st.col, x0 = 94, x1 = 124, y0 = 50, y1 = 132, zw = 18, cx = (x0 + x1) / 2, r = (x1 - x0) / 2, N = 8;
    walls(p, rect(x0, y0, x1, y1), 0, zw, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], soot: true }); }, { mat: brick, ao: 0.4 });
    layer(p);
    // the iron-ribbed vault, its crown glazed
    ph(p, "bay", FD_ST.bay);
    for (let k = 0; k < N; k++) {
      const a0 = Math.PI - k / N * Math.PI, a1 = Math.PI - (k + 1) / N * Math.PI, P0 = [cx + Math.cos(a0) * r, zw + Math.sin(a0) * r * 0.9], P1 = [cx + Math.cos(a1) * r, zw + Math.sin(a1) * r * 0.9];
      const glass = k === 3 || k === 4, w = y1 - y0, hh = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
      spoly(p, [[P0[0], y0, P0[1]], [P1[0], y0, P1[1]], [P1[0], y1, P1[1]], [P0[0], y1, P0[1]]], glass ? "#a8d0d8" : col, { mat: glass ? null : ironT(col, 0.5), cull: true, w, h: hh, frame: [[P0[0], y1, P0[1]], [0, -1, 0], [P1[0] - P0[0], 0, P1[1] - P0[1]]], decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = glass ? IRONDK : "rgba(20,20,24,.5)"; for (let y = 0; y <= w; y += glass ? 3 : 9.5) ctx.fillRect(y - 0.3, 0, 0.6, hh); if (glass) { ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(0, 0, w, hh * 0.4); } } });
    }
    layer(p);
    // the south end: a brick gable round the arch, the glazed fan and the roller shutter
    ph(p, "wall");
    const arc = (rr, n) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - i / n * Math.PI; return [cx + Math.cos(a) * rr, y1, zw + Math.sin(a) * rr * 0.9]; });
    p.poly([[x0, y1, 0], [x0, y1, zw]].concat(arc(r, 16)).concat([[x1, y1, zw], [x1, y1, 0]]), BRICK, { mat: brick, frame: [[x0, y1, zw + r], [1, 0, 0], [0, 0, -1]], w: x1 - x0, h: zw + r, dp: [cx, y1, 0], decor: (ctx, pass) => {
      const W = x1 - x0, H = zw + r, ox = W / 2, oy = H - zw;
      if (pass === 0) {
        ctx.fillStyle = OB.tintOf(softLam([0, 1, 0])); ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = STONE; ctx.beginPath(); ctx.arc(ox, oy, r - 1, Math.PI, 0); ctx.arc(ox, oy, r - 3, 0, Math.PI, true); ctx.fill();
        ctx.fillStyle = "#9ac4cc"; ctx.beginPath(); ctx.arc(ox, oy, r - 3, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = IRONDK; ctx.lineWidth = 0.5; for (let i = 1; i < 8; i++) { const a = Math.PI + i / 8 * Math.PI; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a) * (r - 3), oy + Math.sin(a) * (r - 3)); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(ox, oy, (r - 3) * 0.45, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = "#5a5a62"; ctx.fillRect(ox - r + 4, oy, 2 * r - 8, zw); ctx.fillStyle = "#3a3a40"; for (let y = oy + 1; y < H; y += 1.5) ctx.fillRect(ox - r + 4, y, 2 * r - 8, 0.5);
        ctx.fillStyle = col; ctx.fillRect(ox - r + 3, oy - 0.8, 2 * r - 6, 1.6);
      } else { ctx.fillStyle = "rgba(255,180,90,.35)"; ctx.beginPath(); ctx.arc(ox, oy, r - 3, Math.PI, 0); ctx.fill(); }
    } });
    layer(p);
    ph(p, "trim");
    gearAt(p, x1 - 3, y1 + 2, 4, 3.6, 10, 0.3, IRON, { spokes: 4 });
  }
  function heavyBay(p, st) {
    const col = st.col, x0 = 96, x1 = 124, y0 = 56, y1 = 134, zw = 26;
    const plan = rect(x0, y0, x1, y1);
    walls(p, plan, 0, zw, col, (ctx, w, h, i, pass) => {
      if (pass) return;
      for (let x = 0; x < w; x += 7) { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(x, 0, 0.5, h); DECO.rivets(ctx, x + 1, 1.2, x + 1, 1); }
      for (let y = 6; y < h; y += 6.5) { ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(0, y, w, 0.5); DECO.rivets(ctx, 1, y + 1.1, w - 1, 2.2); }
      if (i === 2) {
        ctx.fillStyle = "#2a2a2e"; ctx.fillRect(3, h - 20, w - 6, 20); ctx.fillStyle = "#4a4a50"; ctx.fillRect(4, h - 19, w / 2 - 4.5, 19); ctx.fillRect(w / 2 + 0.5, h - 19, w / 2 - 4.5, 19);
        for (let x = 4; x < w - 4; x += 3) { ctx.fillStyle = ((x - 4) / 3) % 2 ? "#1a1a1a" : "#e8c030"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 3, h); ctx.lineTo(x + 5, h - 3); ctx.lineTo(x + 2, h - 3); ctx.fill(); }
        DECO.rivets(ctx, 5, h - 17, w - 5, 2.4);
      }
    }, { mat: ironT(col, 0.55), ao: 0.35 });
    layer(p);
    roof(p, plan, 6, zw, zw + 5, IRONDK, null, { mat: ironM, topCol: col, topMat: ironT(col, 0.5) });
    layer(p);
    // the gantry: four lattice legs and two girders the crane bridge runs on
    ph(p, "gantry", FD_ST.gantry);
    const gx0 = 93, gx1 = 127, gy0 = 52, gy1 = 142, gz = 40;
    for (const x of [gx0, gx1]) for (const y of [gy0, gy1]) {
      p.box(x, y, gz / 2, 1.2, 1.2, gz / 2, IRONDK, { hard: true, dp: [x, y + 1.2, 0] });
      for (let z = 0; z < gz - 4; z += 5) p.seg(x - 1.2, y + 1.3, z, x + 1.2, y + 1.3, z + 5, "#5a5a62", 0.35);
    }
    for (const x of [gx0, gx1]) { p.cap(x, gy0, gz, x, gy1, gz, 1.3, "#e8c030", { flat: true, db: 2 }); for (let y = gy0 + 4; y < gy1; y += 8) p.seg(x, y, gz - 1, x, y + 4, gz + 1, IRONDK, 0.35, { db: 3 }); }
  }
  function fdLive(p, st, heavy, lv) {
    const col = st.col, t = st.t, wk = work(st), { fx, fy, fz, y1 } = FD;
    for (const x of [48, 63, 78]) stackSmoke(p, x, 46, 0, 84, wk ? 1 : 0.5, lv);
    if (heavy) stackSmoke(p, 110, 50, 0, 92, wk ? 1 : 0.4, lv);
    p.emit(wk ? "darksmoke" : "smoke", fx, fy, fz + 10, wk ? 1.2 : 0.4);
    const k = 0.7 + 0.3 * Math.sin(t * 5) * Math.sin(t * 1.7);
    p.glow(63, y1 + 0.5, 7, 16, "#ff9a40", (wk ? 0.55 : 0.3) * k);
    p.glow(fx + 8, fy + 22, 8, 7, "#ffa040", 0.5 * k);
    if (wk) {
      // the tap running: a stream of iron from the spout into the ladle, sparks
      p.cap(fx + 6, fy + 16, 6, fx + 7.5, fy + 20, 8, 0.6, "#ffd080", { emit: true, ol: false });
      p.emit("spark", fx + 7, fy + 19, 8, 0.6);
    }
    lampGlow(p, 93, 140, 16, t);
    if (heavy) {
      // the crane bridge running along the gantry with a hull plate on its hook (jammed when the bay is hit)
      const tc = lv >= 3 ? 4 : t, by = 97 + Math.sin(tc * 0.3) * 36, gz = 40;
      p.cap(93, by, gz + 2, 127, by, gz + 2, 1.5, "#e8c030", { flat: true, db: 4 });
      p.box(110 + Math.sin(tc * 0.5) * 8, by, gz + 3.5, 3, 2.6, 1.6, IRONDK, { db: 5 });
      const hx = 110 + Math.sin(tc * 0.5) * 8, hz = lv >= 4 ? 1 : 26 + Math.sin(tc * 0.7) * 2;
      if (lv < 4) for (const dx of [-1, 1]) p.seg(hx + dx, by, gz + 2, hx + dx * 3, by, hz + 2.5, "#2a2a2e", 0.35, { db: 5 });
      p.box(hx, by, hz, 7, 3, 1.4, col, { mat: ironT(col, 0.5), bevel: true, db: 6, decor: { t: (c, w, h) => DECO.rivets(c, 1, 1, w - 1, 2) } });
    } else {
      p.glow(109, 132.5, 14, 9, "#ffb060", wk ? 0.35 : 0.15);
    }
  }
  function fdLights(heavy) {
    return (st, wk) => {
      const { x0, x1, y0, y1, zW, rise, fx, fy } = FD, d = (y1 - y0) / 4, L = [];
      // the furnace door and the ladle (always), the hall's windows and the glow through the sawtooth glazing
      L.push(LT(63, y1 + 1, 7, 22, "#ff9a40", 0.55, false), LT(fx + 8, fy + 22, 8, 12, "#ffa040", 0.5, false));
      L.push(LT(x0 + 8, y1 + 1, zW - 15, 8, Lw, 0.4), LT(x1 - 8, y1 + 1, zW - 15, 8, Lw, 0.4), LT(93, 140, 17.8, 14, "#ffc060", 0.6));
      for (let k = 1; k <= 4; k++) L.push(LT((x0 + x1) / 2, y0 + d * k, zW + rise * 0.4, 13, "#ffb070", 0.35));
      L.push(LT(fx + 10, fy + 2, 28, 8, Lw, 0.3));
      if (heavy) L.push(LT(110, 134, 18, 10, Lw, 0.35), LT(127, 142, 40, 8, "#ffe0a0", 0.35));
      else L.push(LT(109, 132.5, 30, 14, "#ffcc88", 0.4));
      if (wk) L.push(DY(LT(63, y1 + 3, 6, 26, "#ff9a40", 0.25 + 0.1 * Math.sin((st.t || 0) * 5), false)), DY(LT(fx, fy, 62, 16, "#ff8a30", 0.4, false)));
      return L;
    };
  }
  const FD_SCAF = [{ B: [FD.x0, FD.y0, FD.x1, FD.y1], top: FD.zW }, { B: [FD.fx - 13, FD.fy - 13, FD.fx + 13, FD.fy + 13], top: 40, o: { r: false } }];
  bld("foundry", { h: 70, hit: 30, ground: fdYard, parts: (p, st) => { fdParts(p, st, false); hangar(p, st); }, live: (p, st, lv) => fdLive(p, st, false, lv), lights: fdLights(false), own: FD_ST, seed: 19,
    scaf: FD_SCAF.concat([{ B: [94, 50, 124, 132], top: 18, o: { l: false } }]), smoke: [[50, 80, 38], [76, 104, 38], [109, 90, 30]] });
  // the refit from a Steam Foundry: the hall stays and works on; the hangar's vault and walls come down and the
  // armoured bay, its gantry and the fourth stack go up in their place
  const FD_REFIT = { kind: "heavyfoundry", seed: 21, down: 0.28, own: FD_ST,
    keep: (p, st) => fdParts(p, st, false), from: (p, st) => hangar(p, st),
    to: (p, st) => { stack(p, 110, 50, 0, 92, 4.8, { band: 10 }); layer(p); heavyBay(p, st); },
    scaf: { B: [96, 56, 124, 134], top: 30, o: { l: false } } };
  bld("heavyfoundry", { h: 75, hit: 30, ground: fdYard, parts: (p, st) => { fdParts(p, st, true); heavyBay(p, st); }, live: (p, st, lv) => fdLive(p, st, true, lv), lights: fdLights(true), own: FD_ST, seed: 21,
    scaf: FD_SCAF.concat([{ B: [96, 56, 124, 134], top: 26, o: { l: false } }]), smoke: [[50, 80, 38], [76, 104, 38], [110, 96, 30]],
    def: { refitBody: refitOf(fdYard, FD_REFIT), refit: refitLiveOf(FD_REFIT) } });

  // ================================================================== Marksman Lodge (3x3)
  // A hunting lodge: a brick ground floor and a timber-framed storey under a steep slate roof in the owner's colour,
  // a chimney, antlers over the door, a weathercock on the ridge; a lattice lookout with a verdigris cap and a brass
  // rangefinder at the back-right; a firing gallery under an iron pent roof with bunting in the owner's colour and
  // marksmen at the rail; the lawn in front with targets running on a clockwork carriage rail. live: the targets
  // sliding, a marksman's shot now and then, the weathercock, smoke.
  const LG = { x0: 8, x1: 56, y0: 34, y1: 78, zB: 13, zW: 25, rise: 17 };
  // the lookout's legs go up with the walls, its deck and cap after; the gallery's posts, then its pent roof
  const LG_ST = { look: { a: 0.3, b: 0.68, mode: "clip" }, lookcap: { a: 0.7, b: 0.86, mode: "place" }, pent: { a: 0.58, b: 0.74, mode: "clip", timber: 0.5, roofy: true } };
  function lgYard(p, st) {
    yard(p, st, { drains: [[88, 116]], extra: (q) => {
      q.poly(rect(6, 86, 90, 118).map(([x, y]) => [x, y, 0.3]), "#6a8a44", { mat: { name: "moss", scale: 0.7 }, ol: "rgba(30,40,20,.6)", frame: [[0, 0, 0.3], [1, 0, 0], [0, 1, 0]], w: 96, h: 125, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = "rgba(255,255,255,.12)"; for (let x = 10; x < 90; x += 8) ctx.fillRect(x, 86, 4, 32); } });
    } });
  }
  function lgParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zB, zW, rise } = LG;
    stack(p, 18, y0 + 6, zW, zW + rise + 6, 2.8, { band: 8, first: 6 });
    layer(p);
    walls(p, rect(x0, y0, x1, y1), 0, zB, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], cornice: false });
      if (i !== 2) return;
      win(ctx, 5, 2.5, 9, 7, pass); win(ctx, w - 14, 2.5, 9, 7, pass, { square: true });
      if (pass === 0) { ctx.fillStyle = "#4a2e18"; ctx.fillRect(w / 2 - 3, h - 10, 6, 10); ctx.fillStyle = "#2a1a0c"; for (let x = -2; x <= 2; x += 2) ctx.fillRect(w / 2 + x - 0.2, h - 10, 0.4, 10); ctx.fillStyle = BRASS; ctx.fillRect(w / 2 + 1.6, h - 5, 0.8, 0.8); }
    }, { mat: brick, ao: 0.4 });
    walls(p, rect(x0, y0, x1, y1), zB, zW, "#e8dcc0", (ctx, w, h, i, pass) => {
      if (pass === 0) {
        ctx.fillStyle = "#4a3020";
        ctx.fillRect(0, 0, w, 1.2); ctx.fillRect(0, h - 1.2, w, 1.2);
        for (let x = 0; x <= w; x += 8) ctx.fillRect(x - 0.6, 0, 1.2, h);
        for (let x = 0; x + 8 <= w; x += 16) { ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = "#4a3020"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 8, 0); ctx.moveTo(x + 16, h); ctx.lineTo(x + 8, 0); ctx.stroke(); ctx.restore(); }
      }
      if (i === 2) for (const x of [12.5, w - 18.5]) win(ctx, x, 2.5, 6, 6.5, pass);
    }, { mat: { name: "ashlar", a: 0.25 } });
    layer(p);
    // the steep roof, ridge along x, a dormer
    p.gable(x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5, zW, rise, col, { mat: slate(col), endCol: "#e8dcc0", endMat: "planks" });
    block(p, 28, y1 - 9, 36, y1 - 4.5, zW + 4, zW + 10.5, "#e8dcc0", { decor: { f: (ctx, w, h, pass) => win(ctx, 1.4, 1.2, w - 2.8, h - 2, pass) } });
    p.gable(27, y1 - 10, 37, y1 - 3.6, zW + 10.5, 3.6, col, { alongY: true, mat: slate(col), endCol: "#e8dcc0" });
    // antlers over the door
    ph(p, "trim");
    p.at(32, y1 + 0.3, zB - 1.5, (ctx) => { ctx.scale(1, C); ctx.strokeStyle = "#e8dcb8"; ctx.lineWidth = 0.7; ctx.lineCap = "round"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 3, -1, s * 4.5, -4.5); ctx.moveTo(s * 2, -0.8); ctx.lineTo(s * 2.6, -3.4); ctx.moveTo(s * 3.6, -2.6); ctx.lineTo(s * 5, -3.2); ctx.stroke(); } ctx.fillStyle = "#6a4a2c"; ctx.beginPath(); ctx.arc(0, 0.6, 1.2, 0, TAU); ctx.fill(); });
    layer(p);
    // the lookout at the back-right: four lattice legs, a deck, a verdigris cap, the rangefinder
    const lx = 78, ly = 34, lz = 32;
    ph(p, "look", LG_ST.look);
    for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) p.cap(lx + dx * 1.3, ly + dy * 1.3, 0, lx + dx, ly + dy, lz, 0.8, "#6a4c2c");
    for (const z of [10, 21]) { p.seg(lx - 6.3, ly + 6.3, z, lx + 6.3, ly + 6.3, z + 8, "#4a3420", 0.5); p.seg(lx + 6.3, ly + 6.3, z, lx - 6.3, ly + 6.3, z + 8, "#4a3420", 0.5); }
    ph(p, "lookcap", LG_ST.lookcap);
    p.box(lx, ly, lz + 0.6, 6.5, 6.5, 0.6, "#8a6a3e", { mat: "planks" });
    for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) p.cap(lx + dx, ly + dy, lz + 1, lx + dx, ly + dy, lz + 7, 0.4, "#4a3420");
    p.seg(lx - 6, ly + 6, lz + 3.5, lx + 6, ly + 6, lz + 3.5, "#4a3420", 0.5);
    p.cone(lx, ly, lz + 7, lz + 14, 8.5, VERD, { mat: { name: "copper", tint: VERD, ta: 0.5 } });
    p.cap(lx - 7, ly + 2, lz + 4, lx + 7, ly + 2, lz + 4, 0.9, BRASS, { spec: true });
    for (const s of [-1, 1]) p.ball(lx + s * 7.4, ly + 2, lz + 4, 1.3, "#a8d8f0", { spec: true });
    layer(p);
    // the firing gallery: a back wall, posts, the pent roof in the owner's colour, bunting
    const gx0 = 60, gx1 = 92, gy0 = 50, gy1 = 80;
    ph(p, "wall");
    face(p, gx0, gx1, gy0 + 2, 0, 15, BRICK, (ctx, w, h, pass) => { if (!pass) dress(ctx, w, h, { courses: [], quoins: false }); }, { mat: brick });
    p.box((gx0 + gx1) / 2, gy0 + 12, 4, (gx1 - gx0) / 2 - 1, 1.2, 4, "#6a4c2c", { mat: "planks", cols: { t: "#8a6a3e" } });
    ph(p, "frame");
    for (const x of [gx0 + 1, (gx0 + gx1) / 2, gx1 - 1]) p.cap(x, gy1 - 1, 0, x, gy1 - 1, 15, 0.7, "#4a3420");
    layer(p);
    ph(p, "pent", LG_ST.pent);
    spoly(p, [[gx0 - 1, gy0, 21], [gx1 + 1, gy0, 21], [gx1 + 1, gy1 + 2, 15], [gx0 - 1, gy1 + 2, 15]], col, { mat: ironT(col, 0.5), w: gx1 - gx0 + 2, h: 33, frame: [[gx0 - 1, gy0, 21], [1, 0, 0], [0, gy1 + 2 - gy0, -6]], decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = "rgba(0,0,0,.3)"; for (let x = 0; x < gx1 - gx0 + 2; x += 3) ctx.fillRect(x, 0, 0.5, 33); } });
    ph(p, "trim");
    for (let i = 0; i < 8; i++) { const x = gx0 + 2 + i * 4; p.poly([[x, gy1 + 2, 14.6], [x + 3.6, gy1 + 2, 14.6], [x + 1.8, gy1 + 2, 11.6]], i % 2 ? col : "#e8dcc0", { ol: "rgba(40,30,20,.5)", lw: 0.3 }); }
    // the target rail and the lamp
    p.cap(10, 112, 1, 86, 112, 1, 0.6, "#8a8a90", { spec: true });
    lamp(p, 6, 82, 13);
  }
  function lgLive(p, st, lv) {
    const col = st.col, t = st.t, { x1, zW, rise } = LG;
    // the marksmen at the rail, one firing now and then
    for (let i = 0; i < (lv >= 3 ? 1 : 3); i++) {
      const x = 66 + i * 10, fire = (t * 0.7 + i * 0.37) % 1 < 0.06;
      fig(p, x, 86, i === 1 ? "#3a4a2a" : "#4a3a26", { hat: "#2a2a1e", s: 1.05 });
      p.cap(x + 0.6, 86.5, 6.8, x + 0.6, 92, 6.5, 0.35, "#3a2a18");
      if (fire) p.flash(x + 0.6, 92, 6.5, 0, 1, 0, 1.8, 1);
    }
    // the targets on their carriages, running along the rail
    for (let i = 0; i < 3; i++) {
      const x = 14 + ((t * 6 + i * 25) % 72);
      p.box(x, 112, 1.6, 2, 1.4, 0.8, IRONDK);
      p.cap(x, 112, 2.4, x, 112, 6, 0.3, "#4a3420");
      p.at(x, 112.4, 9, (ctx) => { ctx.scale(1, C); for (const [r, c] of [[3.2, "#f4ecd8"], [2.4, col], [1.6, "#f4ecd8"], [0.8, col]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); } ctx.strokeStyle = "#2a2018"; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, TAU); ctx.stroke(); });
    }
    // the weathercock on the ridge (bent over and stuck at level 2, gone at 4)
    const wa = lv >= 2 ? 0.9 : Math.sin(t * 0.3) * 1.2 + 0.4, rx = x1 - 6, ry = LG.y0 + (LG.y1 - LG.y0) / 2, rz = zW + rise, lean = lv >= 2 ? 2.2 : 0;
    if (lv < 4) {
    p.cap(rx, ry, rz, rx + lean, ry, rz + 5 - lean * 0.4, 0.3, BRASS);
    p.cap(rx - Math.cos(wa) * 2.6, ry - Math.sin(wa) * 2.6, rz + 5, rx + Math.cos(wa) * 2.6, ry + Math.sin(wa) * 2.6, rz + 5, 0.45, BRASS, { spec: true });
    p.ball(rx + Math.cos(wa) * 2.2, ry + Math.sin(wa) * 2.2, rz + 5.8, 0.9, BRASSLT, { spec: true });
    }
    stackSmoke(p, 18, LG.y0 + 6, zW, zW + rise + 6, 0.35, lv);
    if (lv < 3) lampGlow(p, 6, 82, 13, t);
  }
  function lgLights(st) {
    const { x0, x1, y1, zB, zW } = LG;
    return [LT(x0 + 9.5, y1 + 1, zB - 6, 9, Lw, 0.4), LT(x1 - 9.5, y1 + 1, zB - 6, 9, Lw, 0.4), LT(x0 + 15.5, y1 + 1, zW - 6, 8, Lw, 0.35), LT(x1 - 15.5, y1 + 1, zW - 6, 8, Lw, 0.35),
      LT(32, y1 - 3.6, zW + 7, 7, Lw, 0.35), LT(32, y1 + 1, 4, 12, "#ffb050", 0.4), LT(6, 82, 14.8, 14, "#ffc060", 0.6), LT(76, 80, 12, 12, "#ffc878", 0.4), LT(78, 36, 37, 6, Lw, 0.3)];
  }
  bld("lodge", { h: 50, hit: 22, ground: lgYard, parts: lgParts, live: lgLive, lights: lgLights, own: LG_ST, seed: 23,
    scaf: [{ B: [LG.x0, LG.y0, LG.x1, LG.y1], top: LG.zW }], smoke: [[24, 60, 34], [44, 50, 34]] });

  // ================================================================== Observation Tower (2x2, tall)
  // After the top-down tower (buildings/concord_b.js) and its proportions: a tall tapering lookout of cream ashlar on a
  // fieldstone footing, belted with riveted iron bands and a stone string course, the owner's colour painted round its
  // neck, arched windows climbing it (lit), slits on its flanks, a copper speaking tube up its east side, an oak door
  // under a stone arch at the top of three steps with a lamp beside it and the owner's banner above. A corbelled
  // iron gallery on brackets rings the top, a brass rail round it; on it the glazed observation room (brass mullions,
  // warm light behind the glass), a brass drum and the verdigris dome on copper ribs with its open observatory slit,
  // the finial and the anemometer's spindle; the flagpole, the keeper, and the point of it all: the great brass
  // telescope on its pedestal at the rail, sweeping the country, its lens glinting (live). Behind, the little brick
  // dynamo house under a slate lean-to in the owner's colour, its stack smoking; the dynamo and its flywheel on their
  // bed in front of it, a coal heap, a flagged path. Slim and tall: it uses the tower budget (1.75 tiles in the middle
  // half of its width).
  // Built: the footing, the shaft course by course inside its scaffold, the brackets and the gallery deck, the
  // room's frame, the dome's copper ribs and then its skin, the railing and the fittings; the telescope last.
  // Broken: cracks and soot, panes out, the railing going, the deck scorched and burning, a breach torn in the shaft,
  // the dome holed, the telescope jammed nose-down and at last torn off its pedestal; the anemometer stops.
  const WT = { cx: 32, cy: 50, rb: 12, rt: 8.6, z0: 6, zs: 95, zg: 97.5, rg: 15.5, rr: 8.8, zr: 111, zd: 112.6, dr: 9.6, dh: 13.5, ta: 0.75, tr: 12.8 };
  const WT_ST = { foot: { a: 0.08, b: 0.16, mode: "clip" }, shaft: { a: 0.15, b: 0.56, mode: "clip" }, gal: { a: 0.55, b: 0.63, mode: "clip" },
    room: { a: 0.62, b: 0.71, mode: "clip" }, ribs: { a: 0.7, b: 0.77, mode: "clip" }, dome: { a: 0.77, b: 0.82, mode: "place" } };
  // the shaft's radius at height z; a point on its face at angle a (0 toward the viewer, + east), height z, d out
  const wtR = (z) => WT.rb + (WT.rt - WT.rb) * (Math.min(WT.zs, Math.max(WT.z0, z)) - WT.z0) / (WT.zs - WT.z0);
  const wtAt = (a, z, d) => { const r = wtR(z) + (d || 0); return [WT.cx + Math.sin(a) * r, WT.cy + Math.cos(a) * r, z]; };
  // the telescope's pedestal on the gallery, and the tube's pose: its yaw (local, from +x toward +y), elevation
  const wtTel = () => [WT.cx + Math.sin(WT.ta) * WT.tr, WT.cy + Math.cos(WT.ta) * WT.tr, WT.zg + 5];
  const wtAim = (t, lv) => lv >= 3 ? [2.55, -0.42] : [0.55 + Math.sin(t * 0.21) * 1.05 + Math.sin(t * 0.53 + 1) * 0.22, 0.16 + Math.sin(t * 0.31) * 0.08];
  const wtWins = [[-0.42, 37], [0.38, 59], [-0.22, 80]];
  function wtGround(p) {
    const { cx, cy } = WT, F = [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]];
    const ring = (rx, ry, ox, oy, n, wob) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = 1 + wob * Math.sin(a * 5 + 1.3); return [cx + ox + Math.cos(a) * rx * k, Math.min(82.5, cy + oy + Math.sin(a) * ry * k), 0.1]; });
    // worn ground round a rough cobbled apron, a path of flags to the dynamo house
    p.poly(ring(29.5, 33, 1, 1, 28, 0.05), "#6e6448", { ol: false, mat: { name: "earth", scale: 0.8 }, frame: F, w: 64, h: 84 });
    p.poly(ring(23.5, 27.5, 1, 2.5, 28, 0.03), "#86807a", { mat: { name: "cobbles", scale: 0.85 }, frame: F, w: 64, h: 84, ol: "rgba(40,36,30,.5)" });
    p.poly([[45, 35, 0.12], [53, 35, 0.12], [51, 42, 0.12], [43, 44, 0.12]], "#9a9284", { mat: { name: "ashlar", scale: 0.6 }, frame: F, w: 64, h: 84, ol: "rgba(40,36,30,.4)" });
  }
  // a door's arch (half width w, h tall, from its top y 0 down), as the current path
  const archPath = (c, w, h) => { c.beginPath(); c.moveTo(-w, h); c.lineTo(-w, w); c.arc(0, w, w, Math.PI, 0); c.lineTo(w, h); c.closePath(); };
  function wtParts(p, st) {
    const col = st.col, { cx, cy, rb, rt, z0, zs, zg, rg, rr, zr, zd, dr, dh } = WT, lv = dmgOf();
    // the dynamo house behind: brick under a lean-to of slate in the owner's colour, a window and a door, its stack
    walls(p, rect(46, 21, 63, 34), 0, 12, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], quoins: false });
      if (i === 2) { win(ctx, 2.6, 3.4, 4, 5.2, pass); if (pass === 0) { ctx.fillStyle = "#d8ccb0"; ctx.fillRect(10.2, 2.4, 5.4, 9.6); ctx.fillStyle = "#3a2a1c"; ctx.fillRect(11, 3.2, 3.8, 8.8); ctx.fillStyle = "rgba(0,0,0,.3)"; for (const x of [11.9, 12.9, 13.9]) ctx.fillRect(x, 3.2, 0.25, 8.8); ctx.fillStyle = BRASS; ctx.fillRect(14.1, 7.4, 0.5, 0.5); } }
    }, { mat: brick });
    for (const x of [46, 63]) p.poly([[x, 21, 12], [x, 34, 12], [x, 21, 16]], BRICK, { mat: brick });
    layer(p);
    ph(p, "roof");
    p.poly([[45, 19.8, 16.8], [64, 19.8, 16.8], [64, 35.3, 11.3], [45, 35.3, 11.3]], col, { mat: slate(col), bevel: true, frame: [[45, 19.8, 16.8], [1, 0, 0], [0, 15.5, -5.5]], w: 19, h: 16.4, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = "#6a6e74"; ctx.fillRect(0, 0, 19, 1.0); ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(0, 15.2, 19, 1.2); } });
    stack(p, 59.5, 24, 12, 31, 1.7, { band: 7, first: 4 });
    layer(p);
    // the dynamo on its bed before the house: copper field coils, a brass commutator, the flywheel (its spokes turn,
    // live), a cable from the house to the tower
    ph(p, "frame");
    block(p, 47.5, 41.5, 60.5, 46.5, 0, 1.4, "#4a4640", { mat: ironM });
    p.cap(50.6, 44, 4.0, 57, 44, 4.0, 2.5, COP, { spec: true, mat: copM, butt: true });
    for (const x of [51.8, 53.6, 55.4]) p.cap(x, 44, 4.0, x + 0.5, 44, 4.0, 2.65, COPD, { ol: false, butt: true });
    p.cap(57, 44, 4.0, 58.8, 44, 4.0, 1.5, BRASS, { spec: true, butt: true });
    for (const x of [51.4, 56.2]) p.box(x, 44, 1.9, 0.6, 2.3, 0.6, IRONDK, { bevel: true });
    p.cap(47.6, 44, 4.0, 50.6, 44, 4.0, 0.45, IRONDK, { spec: true });
    p.ell(47.8, 44, 4.4, 0.55, 3.3, 3.3, BRASSDK, { spec: true });
    p.ell(47.4, 44, 4.4, 0.25, 2.6, 2.6, "#3a3028", { flat: true, ol: false, dp: [46, 44, 4.4] });
    p.seg(46, 26, 10, ...wtAt(2.3, 36, 0.3), "#1a1612", 0.35);
    coal(p, 61, 52.5, 3.0);
    layer(p);
    // the footing, the steps up to the door
    ph(p, "foot", WT_ST.foot);
    p.vcyl(cx, cy, 0, z0, rb + 2.8, STONED, { r1: rb + 2, mat: fstone, top: "#8a8272", matTop: ashlar, ao: 0.4 });
    for (let k = 0; k < 3; k++) p.box(cx, cy + rb + 2.2 + (2 - k) * 1.4, 1 + k * 2, 4.4 - k * 0.3, 1.6 + k * 0.2, 1, k % 2 ? "#a49c8c" : "#8e8676", { mat: ashlar, bevel: true, dp: [cx, cy + rb + 6 - k, k] });
    layer(p);
    // the shaft: the door, the windows, the flank slits (and, broken, soot and the breach), the bands, the tube
    ph(p, "shaft", WT_ST.shaft);
    p.vcyl(cx, cy, z0, zs, rb, "#f4dfb4", { r1: rt, mat: { name: "ashlar", a: 0.4 }, top: false, ao: 0.3, decor: (ctx, at, pass) => {
      at(0, z0 + 13.5, (c) => {
        if (pass) return;
        c.fillStyle = "#d8ccb0"; archPath(c, 3.9, 13.5); c.fill();
        c.fillStyle = "#4a3020"; archPath(c, 2.8, 13.6); c.fill();
        c.fillStyle = "rgba(0,0,0,.35)"; for (const x of [-1.4, 0, 1.4]) c.fillRect(x - 0.12, 1.5, 0.24, 12);
        c.fillStyle = "#2a2a2e"; c.fillRect(-2.8, 5, 5.6, 0.45); c.fillRect(-2.8, 10, 5.6, 0.45);
        c.fillStyle = BRASS; c.beginPath(); c.arc(1.7, 8.2, 0.38, 0, TAU); c.fill();
        c.fillStyle = "#e8dcc4"; c.fillRect(-0.8, -0.6, 1.6, 1.6);                          // the keystone
      });
      for (const [a, z] of wtWins) at(a, z, (c) => win(c, -1.7, 0, 3.4, 6.5, pass, { frame: "#d8ccb0" }));
      for (const [a, z] of [[-1.15, 28], [1.15, 46], [-1.1, 66], [1.05, 84]]) at(a, z, (c) => win(c, -0.6, 0, 1.2, 4.4, pass, { square: true, frame: "#d8ccb0" }));
      at(-0.75, 56, (c) => { if (!pass) banner(c, -1.8, 0, 3.6, 10, col); });
      // broken: soot up from the windows, then a shell's breach torn in the shaft
      if (!pass && lv >= 2) for (const [a, z] of wtWins.slice(0, lv >= 3 ? 3 : 1)) at(a, z - 6.5, (c) => soot(c, 0, 0, 3 + lv, 6 + lv * 2.5));
      if (!pass && lv >= 3) at(-0.55, 74, (c) => {
        const w = lv >= 4 ? 7.5 : 5, h = lv >= 4 ? 11 : 7.5, R = OB.rng(41 + lv);
        c.fillStyle = "#140c08"; c.beginPath(); c.moveTo(-w, -0.2);
        for (let k = 0; k <= 9; k++) { const b = k / 9 * Math.PI; c.lineTo(-Math.cos(b) * w * (0.65 + 0.35 * R()), Math.sin(b) * h * (0.7 + 0.3 * R())); }
        c.lineTo(w, -0.2); c.closePath(); c.fill();
        c.fillStyle = "rgba(200,190,170,.55)"; for (let k = 0; k < 5; k++) c.fillRect(-w + R() * w * 2, h * (0.2 + 0.7 * R()), 1.6, 0.6);
        soot(c, 0, -0.5, w * 1.3, h * 1.2);
      });
    } });
    // iron bands with rivets, the stone string course, the owner's colour round the neck
    for (const z of [19, 49]) p.vcyl(cx, cy, z, z + 2, wtR(z) + 0.35, IRONDK, { r1: wtR(z + 2) + 0.35, top: false, decor: (ctx, at, pass) => { if (pass) return; for (let a = -1.45; a <= 1.46; a += 0.26) at(a, z + 1.0, (c) => { c.fillStyle = "#a8a298"; c.fillRect(-0.28, -0.28, 0.56, 0.56); }); } });
    p.vcyl(cx, cy, 34, 35.6, wtR(34) + 0.9, "#d8ccb0", { r1: wtR(35.6) + 0.9, top: "#e4dac4", mat: ashlar });
    p.vcyl(cx, cy, 77, 80.6, wtR(77) + 0.25, col, { r1: wtR(80.6) + 0.25, top: false, mat: { name: "ashlar", tint: col, mode: "source-over", ta: 0.78 } });
    // the copper speaking tube up the east side, its flanges and clips
    const tb = wtAt(0.85, z0 + 1, 0.5), tt = wtAt(0.85, zs - 2, 0.5);
    p.cap(...tb, ...tt, 0.45, COP, { spec: true, mat: copM });
    for (const z of [22, 42, 62, 82]) { const q = wtAt(0.85, z, 0.5); p.cap(q[0], q[1], z - 0.4, q[0], q[1], z + 0.4, 0.7, COPD, { ol: false }); }
    layer(p);
    // the gallery: iron brackets corbelled out from the shaft, the riveted deck ring, planked on top
    ph(p, "gal", WT_ST.gal);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + 0.22; if (Math.cos(a) < -0.55) continue;
      const [x0, y0] = wtAt(a, zs - 9, 0), x1 = cx + Math.sin(a) * (rg - 1.2), y1 = cy + Math.cos(a) * (rg - 1.2);
      p.cap(x0, y0, zs - 9, x1, y1, zs - 0.4, 0.75, IRONDK, { spec: true });
      p.cap(x0, y0, zs - 0.8, x1, y1, zs - 0.4, 0.5, IRONDK, { ol: false });
    }
    p.vcyl(cx, cy, zs, zg, rg, IRONDK, { mat: ironM, top: "#7a6a52", matTop: { name: "planks", scale: 0.45 }, decor: (ctx, at, pass) => { if (pass) return; for (let a = -1.5; a <= 1.51; a += 0.18) at(a, zg - 1.2, (c) => { c.fillStyle = "#d8b870"; c.beginPath(); c.arc(0, 0, 0.3, 0, TAU); c.fill(); }); },
      topDecor: (c, r) => {
        c.strokeStyle = "rgba(30,22,14,.55)"; c.lineWidth = 0.4; c.beginPath(); c.arc(0, 0, r - 0.6, 0, TAU); c.stroke();
        c.fillStyle = "rgba(20,14,8,.45)"; c.fillRect(-11.5, -3, 3, 4);                     // the trap to the stair
        if (lv >= 2) { const g = c.createRadialGradient(-6, 8, 1, -6, 8, 5 + lv * 2.5); g.addColorStop(0, "rgba(16,10,6,.85)"); g.addColorStop(1, "rgba(16,10,6,0)"); c.fillStyle = g; c.beginPath(); c.arc(-6, 8, 5 + lv * 2.5, 0, TAU); c.fill(); }
      } });
    if (lv >= 3) { const R = OB.rng(77 + lv); for (let k = 0; k < lv * 3; k++) { const a = R() * TAU, d = rr + 1 + R() * (rg - rr - 2); p.box(cx + Math.cos(a) * d, cy + Math.sin(a) * d, zg + 0.6, 0.9 + R() * 0.7, 0.7 + R() * 0.5, 0.6, k % 2 ? STONE : STONED, { ol: "rgba(20,14,10,.6)", lw: 0.3 }); } }
    layer(p);
    // the observation room: brass-framed panes with warm light behind (dark openings until glazed; broken by damage),
    // a brass drum over it
    ph(p, "room", WT_ST.room);
    const glazed = built(GLAZE), H = zr - zg;
    p.vcyl(cx, cy, zg, zr, rr, "#f0d890", { top: false, emit: true, decor: (ctx, at, pass) => {
      for (let i = -4; i <= 4; i++) {
        const a = i * 0.36, out = !glazed || OB.hash(i + 9, lv, 53) < [0, 0.1, 0.3, 0.55, 0.85][lv];
        at(a, zr, (c) => {
          if (pass) { if (!out) { c.fillStyle = "rgba(255,206,120,.32)"; c.fillRect(-1.5, 1.2, 3.0, H - 2.6); } return; }
          if (out) { c.fillStyle = "#24180e"; c.fillRect(-1.6, 0, 3.2, H); }
          else {
            const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#fff0c0"); g.addColorStop(1, "#d8903a"); c.fillStyle = g; c.fillRect(-1.6, 0, 3.2, H);
            if ((i + 4) % 3 === 0) { c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.moveTo(-1.2, 1.4); c.lineTo(0, 1.4); c.lineTo(-0.6, H - 2); c.lineTo(-1.4, H - 2); c.fill(); }
          }
          c.fillStyle = BRASSDK; c.fillRect(1.25, 0, 0.6, H); c.fillRect(-1.6, H * 0.42, 3.2, 0.45); c.fillRect(-1.6, 0, 3.2, 0.9); c.fillRect(-1.6, H - 1.3, 3.2, 1.3);
        });
      }
    } });
    p.vcyl(cx, cy, zr, zd, rr + 1.2, BRASS, { top: BRASSDK, spec: true, mat: "brass", decor: (ctx, at, pass) => { if (pass) return; for (let a = -1.5; a <= 1.51; a += 0.3) at(a, zd - 0.8, (c) => { c.fillStyle = BRASSDK; c.beginPath(); c.arc(0, 0, 0.3, 0, TAU); c.fill(); }); } });
    layer(p);
    // the dome: its copper ribs go up first, then the verdigris skin with the ribs proud of it, the observatory slit
    // (lamplight inside), the finial and the anemometer's spindle; holed when the tower is badly hit
    const mer = (a, k, d) => { const r = dr * Math.sqrt(Math.max(0, 1 - k * k)) + (d || 0); return [cx + Math.sin(a) * r, cy + Math.cos(a) * r, zd + dh * k + (d || 0) * k]; };
    ph(p, "ribs", WT_ST.ribs);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; p.chain([0, 0.4, 0.7, 0.9, 0.99].map((k) => mer(a, k)), 0.5, 0.35, COPD); }
    layer(p);
    ph(p, "dome", WT_ST.dome);
    p.dome(cx, cy, zd, dr + 0.1, dh, VERD, { spec: true, mat: { name: "copper", a: 0.3 } });
    layer(p);
    const vis = (a, k) => Math.cos(a) * Math.sqrt(1 - k * k) * S + k * C * 1.4 > 0.05;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; for (let j = 0; j < 4; j++) { const k0 = [0, 0.4, 0.7, 0.9][j], k1 = [0.4, 0.7, 0.9, 0.99][j]; if (!vis(a, (k0 + k1) / 2)) continue; p.cap(...mer(a, k0, 0.25), ...mer(a, k1, 0.25), 0.42, COP, { ol: COPD, lw: 0.3, spec: true }); } }
    const sa = 0.42;                                                                  // the observatory slit
    for (const [k0, k1] of [[0.03, 0.3], [0.3, 0.55], [0.55, 0.78]]) {
      p.cap(...mer(sa, k0, 0.35), ...mer(sa, k1, 0.35), 1.15, "#22160c", { ol: false, dp: mer(sa, (k0 + k1) / 2, 4) });
      for (const e of [-0.17, 0.17]) p.cap(...mer(sa + e, k0, 0.4), ...mer(sa + e, k1, 0.4), 0.28, BRASS, { ol: false, dp: mer(sa + e, (k0 + k1) / 2, 4.2) });
    }
    if (!lv) p.glow(...mer(sa, 0.3, 0.6), 4.5, "#ffc870", 0.45, { db: 4 });
    if (lv >= 3) p.at(...mer(-0.35, 0.45, 0.3), (c) => {
      const R = OB.rng(91 + lv), w = lv >= 4 ? 5 : 3.4;
      c.scale(1, 0.8); c.fillStyle = "#120c08"; c.beginPath(); for (let k = 0; k < 10; k++) { const b = k / 10 * TAU, q = w * (0.6 + 0.4 * R()); c.lineTo(Math.cos(b) * q, Math.sin(b) * q); } c.closePath(); c.fill();
      c.strokeStyle = COPD; c.lineWidth = 0.5; c.beginPath(); c.moveTo(-w * 0.8, -w * 0.2); c.lineTo(w * 0.7, w * 0.3); c.moveTo(-w * 0.1, -w * 0.9); c.lineTo(w * 0.2, w * 0.8); c.stroke();
    }, { dp: mer(-0.35, 0.45, 5) });
    p.ball(cx, cy, zd + dh + 0.7, 1.25, BRASSLT, { spec: true });
    if (lv < 4) p.cap(cx, cy, zd + dh + 1.6, cx, cy, zd + dh + 10, 0.35, "#3a3028");
    else p.cap(cx, cy, zd + dh + 1.6, cx + 3, cy + 1, zd + dh + 5, 0.35, "#3a3028");
    layer(p);
    // the railing round the gallery (posts gone and rails hanging, more of them the worse it is hit), the
    // telescope's pedestal, the keeper, the lamp by the door
    ph(p, "trim");
    const gone = [0, 0.1, 0.3, 0.55, 0.8][lv], R0 = rg - 0.5, ra = (a) => [cx + Math.cos(a) * R0, cy + Math.sin(a) * R0];
    for (let i = 0; i < 20; i++) { if (OB.hash(i, lv, 31) < gone) continue; const [x, y] = ra(i / 20 * TAU); p.cap(x, y, zg, x, y, zg + 4.4, 0.28, "#5a4a30", { ol: false }); }
    for (const [zz, w] of [[zg + 4.4, 0.34], [zg + 2.3, 0.22]]) for (let i = 0; i < 40; i++) {
      const h = OB.hash(i, lv, 37); if (h < gone) continue;
      const [x0, y0] = ra(i / 40 * TAU), [x1, y1] = ra((i + 1) / 40 * TAU), sag = lv >= 2 && h < gone + 0.15 ? 2.4 : 0;
      p.cap(x0, y0, zz, x1, y1, zz - sag, w, sag ? BRASSDK : BRASS, { ol: false, spec: !sag });
    }
    const [tx, ty, tz] = wtTel();
    p.vcyl(tx, ty, zg, zg + 0.6, 2.2, IRONDK, { top: IRON });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; p.cap(tx + Math.cos(a) * 2.2, ty + Math.sin(a) * 2.2, zg + 0.5, tx, ty, tz - 2.2, 0.32, IRONDK); }
    p.vcyl(tx, ty, tz - 2.8, tz - 1.2, 0.9, BRASSDK, { top: BRASS, spec: true });
    if (lv < 3) fig(p, cx - 12.2, cy + 2.2, "#3a3a44", { z: zg, s: 0.95, hat: col });
    const [lx, ly] = wtAt(0.5, 16, 0), [mx, my] = wtAt(0.5, 16, 2.4);
    p.cap(lx, ly, 17, mx, my, 17, 0.3, IRONDK);
    p.box(mx, my, 15.4, 0.85, 0.85, 1.3, LAMP, { emit: true, ol: "#2a2a2e", cols: { t: "#2a2a2e" } });
    p.cone(mx, my, 16.7, 18, 1.2, "#26262a");
    sandbags(p, 5, 75, 3, 2); crate(p, 55, 71, 2.4);
  }
  // live: the flag, the telescope sweeping (its lens glinting), the anemometer's cups and the flywheel's spokes
  // turning, smoke from the stack; fire and smoke when it is badly hit
  function wtLive(p, st, lv) {
    const col = st.col, { cx, cy, zg, zd, dh } = WT, t = lv >= 3 ? 5 : st.t;
    flag(p, cx - 10.2, cy + 8.1, zg, 24, col, st.t, 9, lv);
    stackSmoke(p, 59.5, 24, 12, 31, 0.3, lv);
    const sp = lv >= 3 ? 0.6 : st.t * (st.work ? 5 : 2.2);
    for (let i = 0; i < 4; i++) { const a = sp + i / 4 * TAU; p.cap(47.2, 44, 4.4, 47.2, 44 + Math.cos(a) * 2.6, 4.4 + Math.sin(a) * 2.6, 0.28, BRASSLT, { ol: false, db: 5 }); }
    if (lv >= 3) {
      const f = 0.6 + 0.4 * Math.sin(st.t * 9) * Math.sin(st.t * 3.3);
      p.glow(cx - 6, cy + 8, zg + 2, 4 + lv, "#ff8a30", 0.3 * f + 0.15, { db: 9 });
      p.emit("ember", cx - 6, cy + 8, zg + 2, 0.4 * lv); p.emit("darksmoke", cx - 6, cy + 8, zg + 2, 0.35);
    }
    if (lv < 4) {                                                                 // the anemometer's cups
      const az = zd + dh + 9.4, s = lv >= 3 ? 1.1 : st.t * (st.work ? 6 : 3.5);
      for (let i = 0; i < 3; i++) { const a = s + i / 3 * TAU, ex = cx + Math.cos(a) * 3.4, ey = cy + Math.sin(a) * 3.4; p.cap(cx, cy, az, ex, ey, az, 0.18, "#3a3028", { ol: false }); p.ball(ex, ey, az, 0.75, Math.sin(a) > 0 ? BRASSLT : BRASSDK, { ol: false }); }
    }
    if (lv >= 4) return wtFallen(p, st);
    // the great telescope on its yoke: a brass tube tapering out to the objective, bands in brass and the owner's
    // colour, a dew shield, a finder scope and the eyepiece; jammed nose-down when the tower is badly hit
    const [px, py, pz] = wtTel(), [a, el] = wtAim(t, lv), ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(el), se = Math.sin(el), F = 16, B = 3.4;
    const at = (u, v, w) => [px + ca * ce * u - sa * (v || 0) - ca * se * (w || 0), py + sa * ce * u + ca * (v || 0) - sa * se * (w || 0), pz + se * u + ce * (w || 0)];
    for (const sd of [-1, 1]) p.cap(px, py, pz - 2.2, ...at(0, sd * 2.6, 0), 0.35, BRASSDK, { db: 10 });
    p.cap(...at(0, -2.6), ...at(0, 2.6), 0.45, BRASSDK, { db: 10 });
    p.cap(...at(-B), ...at(F), 1.7, BRASS, { r1: 2.6, spec: true, butt: true, db: 11 });
    for (const [u, c2] of [[-B + 1.2, BRASSDK], [1.2, col], [F - 4, BRASSDK]]) p.cap(...at(u), ...at(u + 1), 1.85 + (u + B) / (F + B) * 0.95, c2, { butt: true, db: 12 });
    p.cap(...at(F - 1.2), ...at(F + 1.4), 2.85, BRASSDK, { butt: true, db: 12 });
    const [ex, ey, ez] = at(F + 1.5);
    if (lv >= 3) p.ball(ex, ey, ez, 2.4, "#2a3a44", { db: 13, ol: BRASSDK });                    // (the lens shattered)
    else {
      p.ball(ex, ey, ez, 2.4, "#a8d8f0", { spec: true, db: 13, emit: true, ol: BRASSDK });
      p.glow(ex, ey, ez, 5, "#c8f0ff", 0.25 + 0.3 * Math.max(0, Math.sin(a * 2 + t * 0.7)), { db: 14 });
    }
    p.cap(...at(1, 0, 2.8), ...at(7, 0, 2.8), 0.6, BRASS, { db: 13 });                              // the finder scope
    p.cap(...at(2, 0, 1.6), ...at(2, 0, 2.6), 0.25, BRASSDK, { db: 13 });
    p.cap(...at(-B), ...at(-B - 1.0), 0.7, "#2a2a2e", { db: 12 });                                   // the eyepiece
  }
  // wrecked: the telescope torn off its pedestal, lying across the gallery with its nose over the rail, the lens gone
  function wtFallen(p, st) {
    const { zg } = WT, col = st.col, [tx, ty] = wtTel();
    const a0 = [tx - 9, ty - 3, zg + 3.0], a1 = [tx + 8, ty + 7, zg + 0.4];
    p.cap(...a0, ...a1, 1.7, BRASSDK, { r1: 2.6, butt: true, db: 11 });
    const at = (u) => a0.map((v, i) => v + (a1[i] - v) * u);
    for (const u of [0.15, 0.55]) p.cap(...at(u), ...at(u + 0.05), 2.0 + u * 0.8, u > 0.3 ? col : BRASSDK, { butt: true, db: 12 });
    p.ball(...at(1.03), 2.3, "#1e2a30", { db: 13, ol: BRASSDK });
    p.cap(...at(0.6), ...at(0.6).map((v, i) => v + [1.5, -3, 0.5][i]), 0.6, BRASS, { db: 13 });           // the finder scope, snapped
  }
  function wtLights(st) {
    const { cx, cy, zg, zr } = WT, lv = st.dmg || 0;
    const L = [LT(54.8, 34.6, 6, 8, Lw, 0.4), LT(...wtAt(0.5, 15.4, 2.6), 12, "#ffc060", 0.6)];
    for (const [a, z] of wtWins) L.push(LT(...wtAt(a, z - 3, 0.8), 8, Lw, 0.35));
    L.push(LT(cx, cy + 5, (zg + zr) / 2, 16, "#ffd8a0", 0.5));
    // the lens's glint where the telescope points (it moves faster than the baked art: a live light)
    if (lv < 3) {
      const [px, py, pz] = wtTel(), [a, el] = wtAim(st.t || 0, lv), u = 17.5;
      L.push(DY(LT(px + Math.cos(a) * Math.cos(el) * u, py + Math.sin(a) * Math.cos(el) * u, pz + Math.sin(el) * u, 4, "#c8f0ff", 0.45, false)));
    }
    return L;
  }
  bld("watchtower", { h: 140, tall: true, hit: 36, ground: wtGround, parts: wtParts, live: wtLive, lights: wtLights, own: WT_ST, seed: 25,
    scaf: [{ B: [WT.cx - 12, WT.cy - 12, WT.cx + 12, WT.cy + 12], top: WT.zs, n: "shaft", o: { cap: 54 } }], smoke: [[WT.cx - 6, WT.cy + 8, WT.zg + 1], wtAt(-0.55, 70, 0.5)] });

  // a riveted barrel vault along y over x0..x1, y0..y1 on walls zw high (rise k of its half width), its crown glazed;
  // shared by the Aerodrome's hangar
  function vaultY(p, col, x0, x1, y0, y1, zw, k) {
    const cx = (x0 + x1) / 2, r = (x1 - x0) / 2, N = 10;
    for (let i = 0; i < N; i++) {
      const a0 = Math.PI - i / N * Math.PI, a1 = Math.PI - (i + 1) / N * Math.PI, P0 = [cx + Math.cos(a0) * r, zw + Math.sin(a0) * r * k], P1 = [cx + Math.cos(a1) * r, zw + Math.sin(a1) * r * k];
      const glass = i === 4 || i === 5, w = y1 - y0, hh = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
      spoly(p, [[P0[0], y0, P0[1]], [P1[0], y0, P1[1]], [P1[0], y1, P1[1]], [P0[0], y1, P0[1]]], glass ? "#a8d0d8" : col, { mat: glass ? null : ironT(col, 0.5), cull: true, w, h: hh, frame: [[P0[0], y1, P0[1]], [0, -1, 0], [P1[0] - P0[0], 0, P1[1] - P0[1]]], decor: (ctx, pass) => {
        if (pass) return; ctx.fillStyle = glass ? IRONDK : "rgba(20,20,24,.5)"; for (let y = 0; y <= w; y += glass ? 3 : 10) ctx.fillRect(y - 0.3, 0, 0.6, hh);
        if (glass) { ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(0, 0, w, hh * 0.4); } else DECO.rivets(ctx, 1, hh / 2, w - 1, 2.5, "rgba(230,220,200,.5)");
      } });
    }
    layer(p);
    return { cx, r };
  }

  // ================================================================== Aerodrome (4x4)
  // A riveted barrel-vault hangar slated in the owner's colour with a glazed crown, its brick front framing a
  // sunburst fanlight over the great doors; the lattice mooring mast at the east side with its winch, a cream
  // dirigible striped in the owner's colour moored to it; hydrogen tanks with gauges, a brick office, the flagged
  // apron with the landing ring. live: the dirigible riding at its mast (propellers turning), a windsock, a
  // gyrocopter warming its rotor on the apron while one is built, lamps.
  const AD = { x0: 8, x1: 88, y0: 30, y1: 122, zw: 6, k: 0.78, mx: 110, my: 40, mz: 54 };
  // the vault's ribs and skin go up over the low walls; the mast rises in lifts with them, its head last
  const AD_ST = { vault: { a: 0.3, b: 0.78, mode: "clip", timber: 0.22, roofy: true }, mast: { a: 0.28, b: 0.76, mode: "clip" }, head: { a: 0.78, b: 0.9, mode: "place" } };
  function adYard(p, st) {
    yard(p, st, { drains: [[10, 160]], extra: (q) => {
      q.poly(rect(6, 124, 92, 162).map(([x, y]) => [x, y, 0.3]), "#a09888", { mat: { name: "ashlar", scale: 1.4 }, ol: "rgba(40,36,30,.5)", frame: [[0, 0, 0.3], [1, 0, 0], [0, 1, 0]], w: 128, h: 167, decor: (ctx, pass) => {
        if (pass) return; ctx.strokeStyle = st.col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(48, 144, 14, 12, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = "rgba(255,250,230,.8)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(48, 144, 10.5, 9, 0, 0, TAU); ctx.stroke();
        ctx.fillStyle = "rgba(255,250,230,.8)"; ctx.fillRect(46.6, 139, 2.8, 10);
      } });
    } });
  }
  function adParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zw, k, mx, my, mz } = AD;
    walls(p, rect(x0, y0, x1, y1), 0, zw, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], cornice: false, quoins: false }); }, { mat: brick });
    layer(p);
    ph(p, "vault", AD_ST.vault);
    const { cx, r } = vaultY(p, col, x0, x1, y0, y1, zw, k);
    ph(p, "front", { a: 0.14, b: 0.76, mode: "clip" });
    // the brick front: piers, the sunburst fanlight, the doors with the owner's stripe
    const arcPts = (rr, n) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - i / n * Math.PI; return [cx + Math.cos(a) * rr, y1, zw + Math.sin(a) * rr * k]; });
    const H = zw + r * k;
    p.poly([[x0, y1, 0], [x0, y1, zw]].concat(arcPts(r, 20)).concat([[x1, y1, zw], [x1, y1, 0]]), BRICK, { mat: brick, frame: [[x0, y1, H], [1, 0, 0], [0, 0, -1]], w: x1 - x0, h: H, dp: [cx, y1, 0], decor: (ctx, pass) => {
      const W = x1 - x0, ox = W / 2, oy = H - zw - 8, R = r - 7;
      if (pass === 0) {
        ctx.fillStyle = OB.tintOf(softLam([0, 1, 0])); ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = STONE; ctx.beginPath(); ctx.ellipse(ox, oy, R + 2.4, (R + 2.4) * k, 0, Math.PI, 0); ctx.ellipse(ox, oy, R, R * k, 0, 0, Math.PI, true); ctx.fill();
        for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI; ctx.fillStyle = i % 2 ? STONED : STONE; ctx.fillRect(ox + Math.cos(a) * (R + 1.2) - 0.8, oy + Math.sin(a) * (R + 1.2) * k - 0.8, 1.6, 1.6); }
        ctx.fillStyle = "#9ac4cc"; ctx.beginPath(); ctx.ellipse(ox, oy, R, R * k, 0, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = IRONDK; ctx.lineWidth = 0.6; for (let i = 1; i < 12; i++) { const a = Math.PI + i / 12 * Math.PI; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(a) * R, oy + Math.sin(a) * R * k); ctx.stroke(); }
        for (const f of [0.35, 0.7]) { ctx.beginPath(); ctx.ellipse(ox, oy, R * f, R * f * k, 0, Math.PI, 0); ctx.stroke(); }
        ctx.fillStyle = BRASS; ctx.beginPath(); ctx.ellipse(ox, oy, R * 0.18, R * 0.18 * k, 0, Math.PI, 0); ctx.fill();
        // the doors under the fan
        ctx.fillStyle = "#4a4a50"; ctx.fillRect(ox - R, oy, 2 * R, H - oy); ctx.fillStyle = "#2a2a2e"; ctx.fillRect(ox - 0.4, oy, 0.8, H - oy);
        ctx.strokeStyle = "#2a2a2e"; ctx.lineWidth = 0.5; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(ox + s * 1, oy + 2); ctx.lineTo(ox + s * (R - 1), H - 1); ctx.moveTo(ox + s * (R - 1), oy + 2); ctx.lineTo(ox + s * 1, H - 1); ctx.stroke(); }
        ctx.fillStyle = col; ctx.fillRect(ox - R - 1, oy - 0.6, 2 * R + 2, 2.2); DECO.rivets(ctx, ox - R, oy + 0.5, ox + R, 2.4);
        for (const x of [3, W - 6]) { ctx.fillStyle = STONE; ctx.fillRect(x, H - 24, 3, 24); }
      } else { ctx.fillStyle = "rgba(255,190,100,.3)"; ctx.beginPath(); ctx.ellipse(ox, oy, R, R * k, 0, Math.PI, 0); ctx.fill(); }
    } });
    ph(p, "trim");
    for (const x of [x0 + 4.5, x1 - 4.5]) { p.cone(x, y1 + 1, 24, 30, 1.8, VERD); p.ball(x, y1 + 1, 30.5, 0.7, BRASS); }
    layer(p);
    // the mooring mast: four lattice legs tapering to the mooring head, the winch at its foot
    const L = [[-7, -7], [7, -7], [-7, 7], [7, 7]];
    ph(p, "mast", AD_ST.mast);
    for (const [dx, dy] of L) p.cap(mx + dx, my + dy, 0, mx + dx * 0.25, my + dy * 0.25, mz, 0.7, IRONDK);
    for (let z = 6; z < mz - 4; z += 8) { const f = 1 - z / mz * 0.75, g = 1 - (z + 8) / mz * 0.75; p.seg(mx - 7 * f, my + 7 * f, z, mx + 7 * g, my + 7 * g, z + 8, "#4a4a50", 0.4); p.seg(mx + 7 * f, my + 7 * f, z, mx - 7 * g, my + 7 * g, z + 8, "#4a4a50", 0.4); p.seg(mx - 7 * f, my + 7 * f, z, mx + 7 * f, my + 7 * f, z, "#4a4a50", 0.4); }
    ph(p, "head", AD_ST.head);
    p.vcyl(mx, my, mz, mz + 3, 2.6, BRASS, { top: BRASSLT, spec: true });
    p.cone(mx, my, mz + 3, mz + 6, 1.6, IRONDK);
    // the mast's red warning lamp
    p.ball(mx, my, mz + 6.6, 0.9, "#ff4a30", { emit: true, ol: "#3a1a10" });
    ph(p, "trim");
    block(p, mx - 4, my + 9, mx + 4, my + 14, 0, 4, IRON, { mat: ironM });
    gearAt(p, mx, my + 14.2, 5, 3.2, 10, 0.2, BRASS, { spokes: 4 });
    // the hydrogen tanks and the office
    ph(p, "frame");
    for (const [x, y] of [[100, 140], [110, 142], [120, 140]]) { tank(p, x, y, 0, 13, 4, IRONDK, { dome: 2.5, bands: 1 }); gauge(p, x, y + 4.2, 8, 1.1); }
    pipe(p, [[100, 136, 10], [120, 136, 10], [120, 128, 10], [110, 128, 3]], 0.7, COP);
    ph(p, "wall");
    walls(p, rect(94, 104, 124, 124), 0, 12, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], quoins: false }); if (i === 2) { win(ctx, 4, 3, 6, 6, pass); win(ctx, w - 10, 3, 6, 6, pass); } }, { mat: brick });
    layer(p);
    roof(p, rect(94, 104, 124, 124), 5, 12, 18, col, null, { mat: slate(col), topCol: "#7a7c80" });
    for (const x of [14, 82]) lamp(p, x, 128, 14);
  }
  function adLive(p, st, lv) {
    const col = st.col, t = st.t, { mx, my, mz } = AD;
    // the dirigible casts off when the field is badly hit
    if (lv >= 4) { p.seg(mx, my, mz + 1, mx + 2, my + 4, mz - 14, "#2a2a2e", 0.45); adFieldLive(p, st, lv); return; }
    // the dirigible riding at the mast: nose at the mooring head, the envelope lying south along the east side
    const bob = Math.sin(t * 0.8) * 1.2, sw = Math.sin(t * 0.33) * 1.5, ex = mx + sw, ey = my + 42, ez = mz - 12 + bob;
    p.push().tr(ex, ey, ez);
    p.ell(0, 0, 0, 15, 36, 13, "#e8dcc0", { mat: { name: "canvas", a: 0.5 }, spec: true, db: 20 });
    for (const [a, b, c] of [[-3, 3, col], [-31, -29, BRASS], [20, 23, col]]) p.band(0, 0, 0, 15.3, 36.3, 13.3, 1, a, b, c, { db: 21 });
    for (const pts of [[[0, 25, 9], [0, 33, 15], [0, 37, 15], [0, 35, 6]], [[9, 25, 0], [16, 33, 0], [16, 37, 0], [6, 35, 0]], [[-9, 25, 0], [-16, 33, 0], [-16, 37, 0], [-6, 35, 0]]]) p.poly(pts, col, { back: sh(col, -0.3), db: 22 });
    p.box(0, 4, -15.5, 3, 9, 1.8, "#6e4c2c", { mat: "planks", cols: { t: BRASS }, db: 22, decor: { f: (c, w, h) => { c.fillStyle = "#ffe0a0"; for (let x = 1; x < w - 1; x += 2) c.fillRect(x, 0.6, 1, 1.2); } } });
    for (const s of [-1, 1]) { p.seg(s * 3, -2, -14, s * 7, -6, -10, "#2a2a2e", 0.3, { db: 21 }); p.seg(s * 3, 10, -14, s * 7, 14, -10, "#2a2a2e", 0.3, { db: 21 }); }
    for (const s of [-1, 1]) { const a = t * 18; p.cap(s * 5, 14, -15, s * 5, 15.5, -15, 0.9, BRASS, { db: 23 }); p.at(s * 5, 16, -15, (ctx) => { ctx.scale(1, C); ctx.fillStyle = "rgba(60,50,40,.45)"; ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 3.6 * Math.abs(Math.sin(a)) + 0.4, 0, 0, TAU); ctx.fill(); }, { db: 24 }); }
    p.pop();
    p.seg(mx, my, mz + 1, ex, ey - 35, ez, "#2a2a2e", 0.45);
    adFieldLive(p, st, lv);
  }
  function adFieldLive(p, st, lv) {
    const t = st.t;
    // the windsock on the office
    const wa = Math.sin(t * 0.7) * 0.5;
    p.cap(122, 106, 18, 122, 106, 28, 0.3, IRONDK);
    p.cap(122, 106, 27.5, 122 + Math.cos(wa) * 7, 106 + Math.sin(wa) * 3, 26 - Math.abs(wa) * 2, 1.2, "#e87030", { r1: 0.6, db: 2 });
    // a gyrocopter on the apron while one is built
    if (work(st)) {
      p.ell(48, 144, 3.4, 4, 2.6, 2.6, BRASS, { spec: true });
      p.ball(51.5, 144, 4.4, 1.4, "#a8d8f0", { spec: true });
      p.cap(44.5, 144, 4, 39, 144, 5, 0.7, BRASSDK);
      p.cap(48, 144, 6, 48, 144, 8.5, 0.4, IRONDK);
      const ra = t * 30;
      p.at(48, 144, 8.6, (ctx) => { ctx.scale(1, S); ctx.fillStyle = "rgba(60,50,40,.35)"; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill(); ctx.strokeStyle = "#2a2a2e"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(Math.cos(ra) * 10, Math.sin(ra) * 10); ctx.lineTo(-Math.cos(ra) * 10, -Math.sin(ra) * 10); ctx.stroke(); });
      p.emit("steam", 40, 144, 6, 0.4);
    }
    for (const x of [14, 82]) if (lv < 3 || x < 40) lampGlow(p, x, 128, 14, t);
    p.glow(48, 122.5, 10, 18, "#ffc070", work(st) ? 0.3 : 0.12);
    // the mast's warning lamp blinks
    if (lv < 3 && (t * 0.8) % 1 < 0.5) p.glow(AD.mx, AD.my, AD.mz + 6.6, 3.5, "#ff4a30", 0.7);
  }
  function adLights(st, wk) {
    const { y1, mx, my, mz } = AD, L = [LT(48, y1 + 1, 20, 22, "#ffc070", 0.45), LT(48, y1 + 1, 6, 16, "#ffb050", 0.4), LT(98, 125, 7, 7, Lw, 0.4), LT(120, 125, 7, 7, Lw, 0.4),
      LT(14, 128, 15.8, 14, "#ffc060", 0.6), LT(82, 128, 15.8, 14, "#ffc060", 0.6), LT(48, 76, 40, 14, "#ffd8a0", 0.35)];
    const t = st.t || 0;
    if (dmgLevel(st) < 3 && (t * 0.8) % 1 < 0.5) L.push(DY(LT(mx, my, mz + 6.6, 8, "#ff4a30", 0.6)));
    if (dmgLevel(st) < 4) L.push(DY(LT(mx + Math.sin(t * 0.33) * 1.5, my + 46, mz - 27, 8, "#ffe0a0", 0.4)));
    if (wk) L.push(DY(LT(48, y1 + 3, 6, 20, "#ffb060", 0.3)));
    return L;
  }
  bld("aerodrome", { h: 60, hit: 28, ground: adYard, parts: adParts, live: adLive, lights: adLights, own: AD_ST, seed: 27,
    scaf: [{ B: [AD.x0, 110, AD.x1, AD.y1], top: 30, o: { b: false } }, { B: [94, 104, 124, 124], top: 12 }], smoke: [[30, 80, 32], [64, 60, 32], [108, 114, 16]] });

  // ================================================================== Airship Dock (3x3)
  // A gasholder in its lattice guide frame at the back-left, a brick office under owner slate at the back-right,
  // and between two lattice gantries with a walkway truss an airship in its cradle, the stern half skinned in
  // silver doped canvas with the owner's band, the bow still bare girders; the gas main with red valve wheels runs
  // along the front. live: the travelling crane, a welder's sparks on the frame, lamps.
  const DK = { hx: 48, hy: 78, hz: 24, rx: 38, ry: 14, rz: 13 };
  // the gasholder's tank goes up in rings inside its guide frame; the gantries rise; the cradle is set, then the hull
  // is laid down in it, frames first; the gas main is laid last
  const DK_ST = { holder: { a: 0.16, b: 0.6, mode: "clip" }, gantry: { a: 0.3, b: 0.7, mode: "clip" }, hull: { a: 0.62, b: 0.88, mode: "place" } };
  function dkYard(p, st) { yard(p, st, { drains: [[86, 118]] }); }
  function dkParts(p, st) {
    const col = st.col, { hx, hy, hz, rx, ry, rz } = DK;
    // the gasholder and its guide frame
    const gx = 22, gy = 30, gr = 13;
    ph(p, "holder", DK_ST.holder);
    p.vcyl(gx, gy, 0, 20, gr, "#5a6064", { mat: ironM, top: false, ao: 0.3, decor: (ctx, at) => { for (const z of [7, 14]) for (let a = -1.45; a <= 1.46; a += 0.15) at(a, z, (c) => { c.fillStyle = "rgba(0,0,0,.4)"; c.fillRect(-1, -0.3, 2, 0.6); }); } });
    p.dome(gx, gy, 20, gr, 4, "#6a7074", { mat: ironM });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, x = gx + Math.cos(a) * (gr + 2.5), y = gy + Math.sin(a) * (gr + 2.5); p.cap(x, y, 0, x, y, 30, 0.7, IRONDK, { dp: [x, y, 0] }); }
    for (const z of [15, 30]) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, b = (i + 1) / 6 * TAU + 0.3; p.seg(gx + Math.cos(a) * (gr + 2.5), gy + Math.sin(a) * (gr + 2.5), z, gx + Math.cos(b) * (gr + 2.5), gy + Math.sin(b) * (gr + 2.5), z, "#3a3a40", 0.6); }
    // the office
    ph(p, "wall");
    const op = rect(56, 16, 90, 40);
    walls(p, op, 0, 14, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [] }); if (i === 2) winRow(ctx, w, 3, 6.5, 3, pass, { m: 3 }); }, { mat: brick });
    layer(p);
    roof(p, op, 6, 14, 22, col, null, { mat: slate(col), topCol: "#7a7c80" });
    stack(p, 84, 20, 22, 34, 1.8, { band: 6, first: 4 });
    layer(p);
    // the gantries along the slip, the walkway truss between their heads
    const gz = 40;
    ph(p, "gantry", DK_ST.gantry);
    for (const x of [6, 90]) {
      for (const y of [50, 108]) { p.box(x, y, gz / 2, 1.3, 1.3, gz / 2, IRONDK, { hard: true, dp: [x, y + 1.3, 0] }); for (let z = 0; z < gz - 5; z += 5) p.seg(x - 1.3, y + 1.4, z, x + 1.3, y + 1.4, z + 5, "#5a5a62", 0.35); }
      p.cap(x, 50, gz, x, 108, gz, 1.2, "#4a4a52", { flat: true });
      for (let y = 53; y < 106; y += 7) p.seg(x, y, gz - 1, x, y + 3.5, gz + 1, "#2a2a2e", 0.35);
    }
    // the cradle's timber trestles, then the airship
    ph(p, "frame");
    for (const x of [hx - 22, hx - 6, hx + 10, hx + 24]) { block(p, x - 2, hy - 8, x + 2, hy + 8, 0, hz - rz * 0.8, "#8a6a3e", { mat: "planks" }); }
    layer(p);
    // the skinned stern (east), silver with the owner's band; the bare bow: ring frames and stringers
    ph(p, "hull", DK_ST.hull);
    p.ell(hx, hy, hz, rx, ry, rz, "#c8ccd0", { clip: [0, -2, rx + 1], mat: { name: "canvas", a: 0.4 }, spec: true });
    p.band(hx, hy, hz, rx + 0.3, ry + 0.3, rz + 0.3, 0, 18, 23, col, { db: 1 });
    const ring = (x, th) => { const f = Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)); return [hx + x, hy + Math.cos(th) * ry * f, hz + Math.sin(th) * rz * f]; };
    for (let x = -34; x < -1; x += 5) for (let k = 0; k < 14; k++) p.cap(...ring(x, k / 14 * TAU), ...ring(x, (k + 1) / 14 * TAU), 0.8, "#b8a080", { ol: "#3a2e20" });
    for (let k = 0; k < 10; k++) { const th = k / 10 * TAU; for (let x = -rx + 3; x < -1; x += 5) p.cap(...ring(x, th), ...ring(Math.min(-1, x + 5), th), 0.5, "#a89070", { ol: "#3a2e20" }); }
    p.cap(hx - 2, hy - ry - 1, hz, hx - 2, hy + ry + 1, hz, 0.6, IRONDK);
    p.cap(hx - rx + 1, hy, hz, hx - rx - 3, hy, hz, 0.8, BRASS, { spec: true });
    // the gas main along the front with its valves
    ph(p, "trim");
    pipe(p, [[gx, gy + gr, 3], [gx, 104, 3], [86, 104, 3]], 1.2, COP);
    for (const x of [30, 52, 74]) { p.cap(x, 104, 3, x, 104, 8, 0.6, BRASS); valve(p, x, 104, 8.5, 1.8); }
    gauge(p, 40, 105.4, 6, 1.4); gauge(p, 64, 105.4, 6, 1.4);
    // gas hoses from the main up into the stern's cells, slung in loops
    for (const [x, hx2] of [[52, 56], [74, 70]]) p.chain([[x, 104, 8], [x + 1, 100, 6], [hx2, hy + ry - 1, hz - 6]], 0.5, 0.45, "#3a3028");
    // the walkway truss across the gantries' heads at the back, a ladder up the west gantry
    p.cap(6, 50, gz + 0.5, 90, 50, gz + 0.5, 1, "#4a4a52", { flat: true });
    for (let x = 9; x < 88; x += 6) p.seg(x, 50, gz - 2.5, x + 3, 50, gz, "#2a2a2e", 0.35);
    p.seg(6, 51.5, gz + 3, 90, 51.5, gz + 3, "#2a2a2e", 0.3);
    for (const dx of [-1.2, 1.2]) p.cap(8.5 + dx, 110, 0, 8.5 + dx, 110, gz, 0.25, "#6a4c2c");
    for (let z = 2; z < gz; z += 2.6) p.seg(7.3, 110, z, 9.7, 110, z, "#6a4c2c", 0.22);
    // the riggers' stores: rolls of doped canvas on a rack, a stack of spare girders, a gas cylinder cart
    for (const z of [0.4, 2.6]) p.box(30, 118, z + 0.4, 6, 2.4, 0.4, "#6e4c2c", { mat: "planks" });
    for (let i = 0; i < 3; i++) p.cap(25, 117 + (i % 2) * 2.2, 1.8 + Math.floor(i / 2) * 2.2, 35, 117 + (i % 2) * 2.2, 1.8 + Math.floor(i / 2) * 2.2, 1.05, i === 1 ? "#c8ccd0" : "#d8d0b8", { spec: true, butt: true });
    for (let i = 0; i < 4; i++) p.box(76, 120 - i * 0.3, 0.5 + i * 1, 7, 0.9, 0.45, "#b8a080", { bevel: true, decor: { f: (c, w, h) => { c.fillStyle = "rgba(40,30,20,.5)"; for (let x = 1; x < w; x += 2.2) c.fillRect(x, 0, 0.4, h); } } });
    p.box(46, 120, 1.6, 4, 2.2, 0.4, IRONDK); for (const dx of [-3, 3]) gearAt(p, 46 + dx, 122.3, 1.4, 1.4, 6, 0, IRON, { spokes: 4 });
    for (let i = 0; i < 3; i++) p.cap(43.5 + i * 2.5, 120, 2, 43.5 + i * 2.5, 120, 7, 1, i === 1 ? col : "#5a7a5a", { spec: true });
    for (const x of [8, 88]) lamp(p, x, 116, 13);
    barrel(p, 20, 114); crate(p, 64, 116, 2.6); crate(p, 60, 119, 2);
  }
  function dkLive(p, st, lv) {
    const t = st.t, { hx, hy, hz } = DK, wk = work(st), gz = 40, tc = lv >= 3 ? 3 : t;
    // the travelling crane across the gantries, a girder on its hook (jammed when the dock is badly hit)
    const cy = 79 + Math.sin(tc * 0.25) * 22, tx = 48 + Math.sin(tc * 0.4) * 18;
    p.cap(6, cy, gz + 2, 90, cy, gz + 2, 1.4, "#e8c030", { flat: true, db: 4 });
    p.box(tx, cy, gz + 3.4, 2.6, 2.2, 1.4, IRONDK, { db: 5 });
    const hz2 = hz + 14 + Math.sin(tc * 0.6) * 2;
    p.seg(tx, cy, gz + 2, tx, cy, hz2 + 1, "#2a2a2e", 0.35, { db: 5 });
    p.cap(tx - 7, cy, hz2, tx + 7, cy, hz2, 0.8, "#8a7a62", { db: 6 });
    // a welder at the bow frame
    // riggers: one on the walkway, two at the hoses (gone when the dock is under heavy fire)
    if (lv < 3) {
      fig(p, 20 + ((t * 3) % 60), 50, "#4a4a52", { z: gz + 1, s: 0.85, hat: "#2a2a2e", step: Math.sin(t * 6) * 0.8 });
      fig(p, 54, 108, "#5a4a3a", { s: 0.9, hat: "#2a2a2e" }); fig(p, 71, 109, "#4a4a52", { s: 0.9, hat: st.col });
    }
    if (lv < 3 && (wk || (t * 0.8) % 2 < 1)) {
      const wx = hx - 12, wy = hy + 11, wz = hz - 2;
      p.glow(wx, wy, wz, 5, "#c8e8ff", 0.6 + 0.3 * Math.sin(t * 40));
      p.emit("spark", wx, wy, wz, wk ? 0.8 : 0.3);
    }
    for (const x of [8, 88]) if (lv < 3 || x < 40) lampGlow(p, x, 116, 13, t);
    stackSmoke(p, 84, 20, 22, 34, 0.3, lv);
    // gas hissing from the holder once it is holed
    if (lv >= 2) p.emit("steam", 30, 36, 16, 0.25 * lv);
  }
  function dkLights(st, wk) {
    const L = [...winL(60, 86, 40, 9, 3, 8, 0.4), LT(8, 116, 14.8, 14, "#ffc060", 0.6), LT(88, 116, 14.8, 14, "#ffc060", 0.6), LT(6, 50, 41, 7, "#ffe0a0", 0.35), LT(90, 108, 41, 7, "#ffe0a0", 0.35), LT(48, 78, 12, 14, "#ffd8a0", 0.3)];
    const t = st.t || 0;
    if (dmgLevel(st) < 3 && (wk || (t * 0.8) % 2 < 1)) L.push(DY(LT(DK.hx - 12, DK.hy + 11, DK.hz - 2, 12, "#c8e8ff", 0.4 + 0.25 * Math.sin(t * 40), false)));
    return L;
  }
  bld("dock", { h: 55, hit: 24, ground: dkYard, parts: dkParts, live: dkLive, lights: dkLights, own: DK_ST, seed: 29,
    scaf: [{ B: [56, 16, 90, 40], top: 14 }], smoke: [[72, 30, 20], [22, 30, 22]] });

  // ================================================================== Landship Slipway (4x4)
  // A long granite way between two lattice gantries, a brick erecting shop with its forge glowing along the back, a
  // bridge crane on the gantries, a donkey engine and a forge at the front corner; on the way the Landship grows as
  // it is built (variant "1".."5" from the production queue: tracks laid, ribs raised, the hull plated, the
  // superstructure on, the turret and stacks). live: the crane, sparks, the forge's glow.
  const SW = { sx0: 30, sx1: 98, sy0: 58, sy1: 154, cx: 64, ly0: 66, ly1: 146, hw: 19 };
  const SW_ST = { way: { a: 0.08, b: 0.22, mode: "clip", foot: true }, gantry: { a: 0.3, b: 0.72, mode: "clip" } };
  function swStage(e) { const q = e && e.extra && e.extra.q; return q && q[0] && q[0][0] === "landship" ? String(1 + Math.min(4, Math.floor(q[0][1] / 20))) : ""; }
  function swYard(p, st) { yard(p, st, { drains: [[10, 160], [118, 160]] }); }
  function swParts(p, st) {
    const col = st.col, { sx0, sx1, sy0, sy1, cx, ly0, ly1, hw } = SW, stage = Number(st.v || 0);
    // the erecting shop along the back
    stack(p, 104, 30, 0, 66, 3.4, { band: 10 });
    layer(p);
    const sp = rect(12, 26, 116, 50);
    walls(p, sp, 0, 22, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], soot: true });
      if (i !== 2) return;
      winRow(ctx, w, 4, 9, 9, pass, { m: 3, skip: [[w / 2 - 9, w / 2 + 9]] });
      if (pass === 0) { ctx.fillStyle = STONE; ctx.beginPath(); ctx.moveTo(w / 2 - 8, h); ctx.lineTo(w / 2 - 8, h - 12); ctx.arc(w / 2, h - 12, 8, Math.PI, 0); ctx.lineTo(w / 2 + 8, h); ctx.fill(); ctx.fillStyle = "#2a1408"; ctx.beginPath(); ctx.moveTo(w / 2 - 6.6, h); ctx.lineTo(w / 2 - 6.6, h - 12); ctx.arc(w / 2, h - 12, 6.6, Math.PI, 0); ctx.lineTo(w / 2 + 6.6, h); ctx.fill(); }
      else { const g = ctx.createLinearGradient(0, h - 18, 0, h); g.addColorStop(0, "rgba(255,150,60,.6)"); g.addColorStop(1, "rgba(255,220,130,.95)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(w / 2 - 6.6, h); ctx.lineTo(w / 2 - 6.6, h - 12); ctx.arc(w / 2, h - 12, 6.6, Math.PI, 0); ctx.lineTo(w / 2 + 6.6, h); ctx.fill(); }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, sp, 7, 22, 30, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.7); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    // the way: granite kerbs, a planked floor, keel blocks
    ph(p, "way", SW_ST.way);
    block(p, sx0, sy0, sx1, sy1, 0, 1.2, "#8a7a62", { mat: { name: "planks", rot: 90 } });
    for (const x of [sx0 - 3, sx1]) block(p, x, sy0, x + 3, sy1, 0, 2.2, STONED, { mat: ashlar });
    for (let y = ly0 + 4; y < ly1; y += 12) block(p, cx - 4, y, cx + 4, y + 3, 1.2, 3.4, "#6e4c2c", { mat: "planks" });
    layer(p);
    // the gantries
    const gz = 46;
    ph(p, "gantry", SW_ST.gantry);
    for (const x of [16, 112]) {
      for (const y of [58, 152]) { p.box(x, y, gz / 2, 1.5, 1.5, gz / 2, IRONDK, { hard: true, dp: [x, y + 1.5, 0] }); for (let z = 0; z < gz - 5; z += 5) p.seg(x - 1.5, y + 1.6, z, x + 1.5, y + 1.6, z + 5, "#5a5a62", 0.35); }
      p.cap(x, 58, gz, x, 152, gz, 1.4, "#4a4a52", { flat: true });
      for (let y = 61; y < 150; y += 7) p.seg(x, y, gz - 1.2, x, y + 3.5, gz + 1.2, "#2a2a2e", 0.35);
    }
    layer(p);
    // the landship, as far as it is built
    ph(p, "trim");
    if (stage >= 1) for (const s of [-1, 1]) {
      const tx = cx + s * (hw - 4);
      p.box(tx, (ly0 + ly1) / 2, 4.6, 5, (ly1 - ly0) / 2, 3.6, "#2a2a2e", { bevel: true, mat: ironM });
      for (let y = ly0 + 5; y < ly1 - 3; y += 8) gearAt(p, tx + s * 5.1, y, 4.6, 3, 8, y, IRON, { spokes: 4, flat: false });
    }
    if (stage >= 2 && stage < 4) for (let y = ly0 + 8; y < ly1 - 4; y += 8) {
      const pts = [[cx - hw + 2, y, 8.2], [cx - hw + 4, y, 22], [cx - 8, y, 27], [cx + 8, y, 27], [cx + hw - 4, y, 22], [cx + hw - 2, y, 8.2]];
      for (let k = 0; k < 5; k++) p.cap(...pts[k], ...pts[k + 1], 0.8, "#b8502a", { ol: "#5a2010" });
    }
    if (stage === 2) for (const x of [cx - hw + 4, cx - 8, cx + 8, cx + hw - 4]) p.cap(x, ly0 + 8, x === cx - 8 || x === cx + 8 ? 27 : 22, x, ly1 - 6, x === cx - 8 || x === cx + 8 ? 27 : 22, 0.6, "#b8502a", { ol: "#5a2010" });
    if (stage >= 3) block(p, cx - hw + 2, ly0 + 4, cx + hw - 2, ly1 - 2, 8.2, 18, col, { mat: ironT(col, 0.5), bevel: true, decor: { f: (c, w, h) => { DECO.rivets(c, 1, 1.2, w - 1, 2.2); DECO.rivets(c, 1, h - 1.2, w - 1, 2.2); }, t: (c, w, h) => { c.fillStyle = "rgba(0,0,0,.3)"; for (let y = 0; y < h; y += 9) c.fillRect(0, y, w, 0.5); } } });
    if (stage === 3) for (let y = ly0 + 8; y < ly1 - 4; y += 8) for (const s of [-1, 1]) p.cap(cx + s * (hw - 3), y, 18, cx + s * 8, y, 27, 0.8, "#b8502a", { ol: "#5a2010" });
    if (stage >= 4) {
      block(p, cx - hw + 5, ly0 + 14, cx + hw - 5, ly1 - 10, 18, 25, IRON, { mat: ironM, bevel: true, decor: { f: (c, w, h, pass) => { for (let x = 3; x < w - 3; x += 6) win(c, x, 2, 2.4, 2.4, pass, { square: true }); } } });
      p.box(cx, ly1 - 6, 13, hw - 2, 3, 5, "#3a3a40", { bevel: true });
    }
    layer(p);
    if (stage >= 5) {
      p.vcyl(cx, ly0 + 42, 25, 31, 9, col, { mat: ironT(col, 0.5), top: sh(col, -0.15), spec: true });
      p.cap(cx, ly0 + 51, 28, cx, ly1 + 6, 28, 1.8, "#2a2a2e", { spec: true });
      for (const s of [-1, 1]) stack(p, cx + s * 8, ly0 + 22, 25, 38, 2.4, { band: 5, first: 3, col: IRONDK, mat: ironM });
    }
    // the donkey engine and the forge at the front-left, a lamp
    ph(p, "frame");
    tank(p, 14, 150, 0, 10, 3.6, IRON, { dome: 2 }); p.cap(14, 150, 12, 14, 150, 18, 0.7, IRONDK);
    ph(p, "wall");
    block(p, 6, 156, 22, 164, 0, 5, BRICK, { mat: brick, cols: { t: "#3a2a20" } });
    ph(p, "trim");
    for (const x of [114]) lamp(p, x, 160, 14);
  }
  function swLive(p, st, lv) {
    const t = st.t, wk = work(st), { cx, ly0, ly1 } = SW, gz = 46, stage = swStage(st.e) || st.v || "", tc = lv >= 3 ? 2 : t;
    // the bridge crane, its trolley and a plate on the hook (jammed when the slip is badly hit)
    const by = 105 + Math.sin(tc * 0.2) * 40, tx = cx + Math.sin(tc * 0.35) * 26;
    p.cap(16, by, gz + 2.4, 112, by, gz + 2.4, 1.7, "#e8c030", { flat: true, db: 4 });
    p.box(tx, by, gz + 4, 3, 2.6, 1.6, IRONDK, { db: 5 });
    const hz = 34 + Math.sin(tc * 0.5) * 3;
    p.seg(tx, by, gz + 2.4, tx, by, hz + 1, "#2a2a2e", 0.4, { db: 5 });
    p.box(tx, by, hz, 6, 2, 0.8, st.col, { mat: ironT(st.col, 0.5), db: 6 });
    // riveting sparks on the hull while it works
    if (wk && stage) { const R = OB.rng(Math.floor(t * 3)); const y = ly0 + 10 + R() * (ly1 - ly0 - 20); p.glow(cx - 15, y, 14, 4, "#fff0b0", 0.7); p.emit("spark", cx - 15, y, 14, 0.6); }
    p.glow(14, 160, 5, 6, "#ff9040", 0.4 + 0.15 * Math.sin(t * 6));
    p.emit("steam", 14, 150, 18.5, wk ? 0.8 : 0.3);
    stackSmoke(p, 104, 30, 0, 66, wk ? 0.9 : 0.4, lv);
    if (lv < 3) lampGlow(p, 114, 160, 14, t);
    p.glow(64, 50.5, 7, 12, "#ff9a40", wk ? 0.45 : 0.25);
  }
  function swLights(st, wk) {
    const L = [...winL(18, 54, 50, 13, 4, 8, 0.35), ...winL(74, 110, 50, 13, 4, 8, 0.35), LT(64, 51, 6, 20, "#ff9a40", 0.5, false), LT(14, 160, 5, 12, "#ff9040", 0.45, false), LT(114, 160, 15.8, 14, "#ffc060", 0.6),
      LT(16, 58, 47, 7, "#ffe0a0", 0.35), LT(112, 152, 47, 7, "#ffe0a0", 0.35), LT(64, 106, 16, 16, "#ffd8a0", 0.3)];
    if (wk) L.push(DY(LT(64, 53, 6, 24, "#ff9a40", 0.3, false)));
    return L;
  }
  bld("slipway", { h: 55, hit: 28, ground: swYard, parts: swParts, live: swLive, lights: swLights, own: SW_ST, seed: 31, variant: swStage,
    scaf: [{ B: [12, 26, 116, 50], top: 22 }], smoke: [[40, 40, 28], [90, 40, 28]] });

  // ================================================================== Landmine (1x1)
  // A pressure mine in a patch of turned earth: a brass ring and a pressure cap with three prongs, an arming lamp
  // blinking. Small and nearly invisible, as it should be.
  function mineBody(p) {
    const x = 16, y = 22;
    p.poly(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU, r = 10 + rnd(i, 5) * 2.5; return [x + Math.cos(a) * r, y + Math.sin(a) * r * 1.2, 0.1]; }), "#5a4632", { mat: { name: "earth", scale: 0.8 }, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: 32, h: 42, ol: "rgba(40,30,20,.4)" });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 6 + rnd(i, 9) * 4; p.ball(x + Math.cos(a) * d, y + Math.sin(a) * d * 1.2, 0.4, 0.8 + rnd(i, 2) * 0.6, i % 3 ? "#4a3a28" : "#7a7670", { ol: false }); }
    layer(p);
    p.vcyl(x, y, 0, 1.4, 5.6, BRASS, { top: "#2a2420", spec: true, topDecor: (c) => { c.fillStyle = "#3a3028"; c.beginPath(); c.arc(0, 0, 4.4, 0, TAU); c.fill(); } });
    p.dome(x, y, 1.4, 3, 2, IRON, { spec: true });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; p.cap(x + Math.cos(a) * 1.2, y + Math.sin(a) * 1.2, 2.8, x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7, 5, 0.3, BRASSLT, { ol: false }); }
  }
  function mineCons(p, st) {
    const x = 16, y = 22, k = st.p;
    p.poly(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU, r = (6 + 4 * Math.min(1, k * 2)) + rnd(i, 5) * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r * 1.2, 0.1]; }), "#4a3a28", { mat: { name: "earth", scale: 0.8 }, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: 32, h: 42, ol: "rgba(40,30,20,.4)" });
    p.ell(x, y, 0.15, 5, 5, 0.01, "#1e160e", { ol: false });
    if (k >= 0.5) { p.vcyl(x, y, -1, 1.4 * Math.min(1, (k - 0.5) * 3), 5.6, BRASS, { top: "#2a2420", spec: true }); }
    if (k >= 0.8) p.dome(x, y, 1.4, 3, 2, IRON, { spec: true });
    p.ball(x + 10, y + 4, 1.2, 1.8, "#5a4632", { ol: false });                // the spoil
  }
  function mineLive(p, st) {
    const on = (st.t * 1.2) % 1 < 0.15;
    p.ball(19, 22, 1.8, 0.6, on ? "#ff3020" : "#5a1810", { emit: true, ol: false });
    if (on) p.glow(19, 22, 1.8, 4, "#ff3020", 0.6);
  }
  OB.building("mine", { h: 10, body: mineBody, consBody: mineCons, live: mineLive, hit: 2, dmgArt: true,
    lights: (st) => st.stage === "cons" || (st.t * 1.2) % 1 >= 0.15 ? [] : [{ x: 19, y: 22, z: 2, r: 8, col: "#ff3020", a: 0.35, night: true }] });
})();
