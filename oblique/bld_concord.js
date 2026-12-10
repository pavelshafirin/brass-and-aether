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
  const { TAU, PAL, DECO, sh, S, C } = OB;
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
  const bodyOf = (ground, parts) => (p, st) => { ground(p, st); layer(p); shade(p, st, parts); parts(p, st); };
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
    const w = x1 - x0, h = z1 - z0;
    spoly(p, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], col, Object.assign({ frame: [[x0, y, z1], [1, 0, 0], [0, 0, -1]], w, h,
      dp: [(x0 + x1) / 2, y, z0], decor: decor ? (ctx, pass) => decor(ctx, w, h, pass) : null }, o));
  }
  // walls round a plan (clockwise from above), each face sorted by its foot (so what stands before it is drawn after)
  function walls(p, plan, z0, z1, col, decor, o) {
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (w < 0.01) continue;
      const n = [(b[1] - a[1]) / w, -(b[0] - a[0]) / w, 0];
      if (n[1] < -0.01) continue;                                                  // (faces turned away)
      p.poly([[b[0], b[1], z1], [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0]], col, soft(n, Object.assign({
        cull: true, frame: [[b[0], b[1], z1], [a[0] - b[0], a[1] - b[1], 0], [0, 0, -1]], w, h: z1 - z0, dp: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z0],
        decor: decor ? (ctx, pass) => decor(ctx, w, z1 - z0, i, pass) : null,
      }, o), w, z1 - z0));
    }
  }
  // a hip (mansard) roof over a plan, softly lit: slopes from the plan at z0 up to the plan inset by ins at z1, then
  // a flat top. decor(ctx, w, slopeLen, i, pass) per slope; o.mat, o.topCol, o.topMat, o.topDecor(ctx, pass), o.bevel
  function roof(p, plan, ins, z0, z1, col, decor, o) {
    o = o || {};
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
    const wrap = (f, tint) => (ctx, ww, hh, pass) => { if (f) f(ctx, ww, hh, pass); if (pass === 0) { ctx.fillStyle = tint; ctx.fillRect(-2, -2, ww + 4, hh + 4); } };
    p.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w / 2, d / 2, h / 2, col, Object.assign({ dp: [(x0 + x1) / 2, y1, z0] }, o,
      o.hard ? {} : { emit: true, decor: Object.assign({}, dec, { f: wrap(dec.f, tf), t: wrap(dec.t, tt) }) }));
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
      DECO.win(ctx, cx - ww / 2, y, ww, h, pass, { dark: o.dark ? o.dark(j) : (j * 7 + Math.round(y)) % 9 === 4, square: o.square, frame: o.frame });
      if (pass === 0 && o.lintel !== false) { ctx.fillStyle = o.frame || STONE; ctx.fillRect(cx - ww / 2 - 0.8, y - 1.4, ww + 1.6, 1); }
    }
  }
  // a brick smokestack: banded with riveted iron, a flared iron crown and a sooty mouth; returns the mouth's z
  function stack(p, x, y, z0, z1, r, o) {
    o = o || {};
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
  function tank(p, x, y, z0, z1, r, col, o) {
    o = o || {};
    p.vcyl(x, y, z0, z1, r, col, { mat: o.mat || (col === COP ? copM : col === BRASS ? "brass" : ironM), top: o.dome ? false : (o.top || sh(col, -0.2)), spec: true, ao: 0.3, dp: o.dp || [x, y + r, z0],
      decor: (ctx, at) => { const n = o.bands || Math.max(1, Math.floor((z1 - z0) / 8)); for (let i = 1; i <= n; i++) { const z = z0 + (z1 - z0) * i / (n + 1); for (let a = -1.4; a <= 1.45; a += 0.2) at(a, z, (c) => { c.fillStyle = "rgba(30,16,8,.55)"; c.fillRect(-1.2, -0.45, 2.4, 0.9); c.fillStyle = "rgba(255,236,190,.7)"; c.fillRect(-0.25, -0.25, 0.5, 0.5); }); } } });
    if (o.dome) p.dome(x, y, z1, r, o.dome, o.domeCol || col, { spec: true, dp: o.dp ? [o.dp[0], o.dp[1], o.dp[2] + 0.1] : [x, y + r, z1] });
  }
  // a horizontal boiler along x (on saddles), with seam bands and a brass dome on top
  function boilerX(p, x0, x1, y, z, r, col, o) {
    o = o || {};
    for (const x of [x0 + r * 0.8, x1 - r * 0.8]) block(p, x - 1.4, y - r * 0.8, x + 1.4, y + r * 0.8, z - r - 0.6, z - r * 0.3, IRONDK);
    p.cap(x0, y, z, x1, y, z, r, col, { spec: true, dp: [(x0 + x1) / 2, y + r, z] });
    for (let x = x0 + r; x < x1 - r * 0.6; x += o.band || 6) p.cap(x, y, z, x + 0.9, y, z, r + 0.3, sh(col, -0.25), { butt: true, dp: [x, y + r + 0.4, z] });
    if (o.dome !== false) p.vcyl((x0 + x1) / 2, y, z + r * 0.7, z + r + 1.5, 1.8, BRASS, { top: BRASSLT, spec: true, dp: [(x0 + x1) / 2, y + r + 1, z + r] });
  }
  // a pipe run through points, flanged at the bends
  function pipe(p, pts, r, col, o) {
    col = col || COP;
    for (let i = 0; i + 1 < pts.length; i++) p.cap(...pts[i], ...pts[i + 1], r, col, Object.assign({ spec: true }, o));
    for (let i = 1; i + 1 < pts.length; i++) p.ball(...pts[i], r * 1.4, sh(col, -0.1), Object.assign({ spec: true }, o));
  }
  // a pressure gauge facing south (a 2D dial at a point; r real px)
  function gauge(p, x, y, z, r, o) {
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
  function valve(p, x, y, z, r, o) {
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
  function gearAt(p, x, y, z, r, n, a, col, o) {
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
  function lamp(p, x, y, h) {
    p.vcyl(x, y, 0, 1.6, 1.4, IRONDK, { top: IRON });
    p.cap(x, y, 1.6, x, y, h, 0.55, "#26262a", { dp: [x, y, 0] });
    p.box(x, y, h + 1.8, 1.4, 1.4, 1.8, LAMP, { emit: true, cols: { t: "#2a2a2e" }, ol: "#2a2a2e", dp: [x, y, 1] });
    p.cone(x, y, h + 3.6, h + 5.4, 2, "#26262a", { dp: [x, y, 1.1] });
  }
  const lampGlow = (p, x, y, h, t) => p.glow(x, y, h + 1.8, 9 * (0.93 + 0.07 * Math.sin(t * 7 + x)), "#ffc060", 0.5);
  // barrels, crates, a coal heap, sandbags: the clutter of a Concord yard
  function barrel(p, x, y, col) { p.vcyl(x, y, 0, 6, 2.8, col || "#6e4c2c", { mat: "planks", top: "#4a3220", topDecor: (c, r) => { c.strokeStyle = "#2a1a10"; c.lineWidth = 0.4; c.beginPath(); c.arc(0, 0, r * 0.75, 0, TAU); c.stroke(); }, decor: (ctx, at) => { for (const z of [1.4, 4.6]) for (let a = -1.4; a <= 1.45; a += 0.35) at(a, z, (c) => { c.fillStyle = "#2a2a2e"; c.fillRect(-0.6, -0.4, 1.2, 0.8); }); } }); }
  function crate(p, x, y, s, z) { p.box(x, y, (z || 0) + s, s, s, s, "#8a6a3e", { mat: "planks", decor: { f: (c, w, h) => { c.strokeStyle = "#3a2614"; c.lineWidth = 0.6; c.strokeRect(0.5, 0.5, w - 1, h - 1); c.beginPath(); c.moveTo(0.5, 0.5); c.lineTo(w - 0.5, h - 0.5); c.stroke(); }, t: (c, w, h) => { c.strokeStyle = "#3a2614"; c.lineWidth = 0.5; c.strokeRect(0.5, 0.5, w - 1, h - 1); } }, dp: [x, y + s, z || 0] }); }
  function coal(p, x, y, r) {
    p.ell(x, y, 0, r, r * 0.75, r * 0.5, "#1b1a1c", { lw: 0.5 });
    for (let i = 0; i < r * 1.6; i++) { const a = i * 2.4, d = r * 0.55 * Math.sqrt((i + 1) / (r * 1.6)); p.ball(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.75, r * 0.4 * (1 - d / r) + 1, 0.9 + (i % 3) * 0.3, "#2e2c30", { ol: false, spec: i % 4 === 0 }); }
  }
  function sandbags(p, x, y, n, rows, dirY) {
    for (let j = 0; j < (rows || 2); j++) for (let i = 0; i < n - j; i++) {
      const u = i * 5 + j * 2.5, bx = dirY ? x : x + u, by = dirY ? y + u : y;
      p.ell(bx, by, 1.4 + j * 2.4, dirY ? 1.8 : 2.7, dirY ? 2.7 : 1.8, 1.4, "#b09a6a", { dp: [bx, by + 2, j] });
    }
  }
  // a pole with a pennant in the owner's colour, waving (live)
  function flag(p, x, y, z, h, col, t, len) {
    len = len || 9;
    p.cap(x, y, z, x, y, z + h, 0.45, BRASS, { flat: true, ol: false });
    p.ball(x, y, z + h + 0.6, 0.8, BRASSLT, { ol: false });
    const w1 = Math.sin(t * 4 + x), w2 = Math.sin(t * 4 - 1.1 + x);
    p.poly([[x, y, z + h], [x + len * 0.5, y + w1 * 1.4, z + h - 0.3 + w2 * 0.4], [x + len, y + w2 * 2, z + h - 1.4 + w1 * 0.6], [x + len * 0.5, y + w1 * 1.4, z + h - 4.6], [x, y, z + h - 5]], col, { back: sh(col, -0.3) });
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
  // roof damage (live): below half health a hole burnt through a roof, below a quarter every one in the list. A hole:
  // { c: [x, y, z], v: direction up the roof's slope (local), r }; charred rafters across it, embers glowing inside
  function damage(p, st, holes) {
    const hp = st.hp == null ? 1 : st.hp;
    if (hp >= 0.5 || !holes) return;
    const n = hp < 0.25 ? holes.length : 1;
    for (let i = 0; i < n; i++) {
      const h = holes[i], [cx, cy, cz] = h.c, u = h.u || [1, 0, 0], vl = Math.hypot(...h.v), v = h.v.map((q) => q / vl), r = h.r || 6, R = OB.rng(31 + i * 7);
      const pts = [];
      for (let k = 0; k < 11; k++) { const a = k / 11 * TAU, rr = r * (0.55 + 0.45 * R()); pts.push([cx + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * rr, cy + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * rr, cz + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * rr + 0.3]); }
      p.poly(pts, "#120a06", { emit: true, ol: "#3a2416", lw: 0.9, db: 3 });
      p.glow(cx, cy, cz - 1, r * 1.1, "#ff6a20", 0.45 + 0.2 * Math.sin(st.t * 7 + i * 2), { db: 4 });
      for (let k = -1; k <= 1; k++) {
        const ox = u.map((q) => q * k * r * 0.42), a = [cx + ox[0] - v[0] * r * 0.85, cy + ox[1] - v[1] * r * 0.85, cz + ox[2] - v[2] * r * 0.85 + 0.6], b = [cx + ox[0] + v[0] * r * 0.85, cy + ox[1] + v[1] * r * 0.85, cz + ox[2] + v[2] * r * 0.85 + 0.6];
        p.cap(...a, ...b, 0.75, "#2a1a10", { db: 5, ol: "#0c0604" });
      }
      p.emit("darksmoke", cx, cy, cz + 2, hp < 0.25 ? 1.2 : 0.7);
    }
  }
  // a hole on a south roof slope from the eave (x, yE, zE) running up `ins` deep and `rise` high, at fraction a
  const slopeHole = (x, yE, zE, ins, rise, a, r) => ({ c: [x, yE - ins * a, zE + rise * a], v: [0, -ins, rise], r: r || 6 });
  const flatHole = (x, y, z, r) => ({ c: [x, y, z], v: [0, 1, 0], r: r || 6 });

  // construction (live): the Concord's timber scaffold round the walls going up, plank decks and a ladder, a steam
  // derrick swinging bricks in, a donkey engine puffing, bricklayers at work; at first only footings and string lines.
  // B = [x0, y0, x1, y1, h]: the walls' plan and their height
  function consC(p, st, B) {
    const [x0, y0, x1, y1, H] = B, P = st.p, t = st.t, wood = "#9a7444", woodD = "#6a4c2a";
    const zmax = (32 + (y0 - 3) * S) / C - 3, top = Math.max(6, Math.min(st.hz + 4, H + 6, zmax));
    // footings and string lines (the first stage)
    if (P < 0.35) {
      for (const [x, y] of [[x0 - 4, y0 - 4], [x1 + 4, y0 - 4], [x1 + 4, y1 + 4], [x0 - 4, y1 + 4]]) p.cap(x, y, 0, x, y, 4, 0.45, wood);
      p.seg(x0 - 4, y1 + 4, 3.4, x1 + 4, y1 + 4, 3.4, "#e8e0c8", 0.25); p.seg(x0 - 4, y0 - 4, 3.4, x0 - 4, y1 + 4, 3.4, "#e8e0c8", 0.25); p.seg(x1 + 4, y0 - 4, 3.4, x1 + 4, y1 + 4, 3.4, "#e8e0c8", 0.25);
      for (let x = x0; x < x1 - 3; x += 7) block(p, x, y1 - 3, x + 6, y1, 0, 1.2 + P * 8, STONED, { mat: ashlar });
    }
    // the scaffold: standards at the corners and along the front, ledgers every lift, plank decks, braces, a ladder
    if (P >= 0.12 && P < 0.97) {
      const fy = y1 + 3, xs = [], nb = Math.max(2, Math.round((x1 - x0) / 26));
      for (let i = 0; i <= nb; i++) xs.push(x0 - 3 + (x1 - x0 + 6) * i / nb);
      const fall = P > 0.85 ? (P - 0.85) / 0.12 : 0;                  // taken down at the end
      for (const x of xs) p.cap(x, fy, 0, x, fy, top, 0.6, wood, { ol: woodD });
      for (const x of [x0 - 3, x1 + 3]) p.cap(x, y0 - 2, 0, x, y0 - 2, top, 0.6, wood, { ol: woodD });
      for (let z = 9; z <= top - 2; z += 10) {
        p.cap(x0 - 3, fy, z, x1 + 3, fy, z, 0.45, wood, { ol: woodD });
        for (const x of [x0 - 3, x1 + 3]) p.cap(x, y0 - 2, z, x, fy, z, 0.4, wood, { ol: woodD });
        if (fall < 0.5 || z < 15) p.box((x0 + x1) / 2, fy - 1.6, z + 0.5, (x1 - x0) / 2 + 3, 2.4, 0.5, "#b88e58", { mat: { name: "planks", rot: 90, scale: 0.5 }, ol: "rgba(50,34,16,.7)", db: 1 });
      }
      for (let i = 0; i < xs.length - 1; i += 2) p.seg(xs[i], fy + 0.3, 1, xs[i + 1], fy + 0.3, Math.min(top, 30), woodD, 0.6);
      const lx = xs[1] - 5, lh = Math.min(top, 22);
      p.cap(lx - 1.6, fy + 1, 0, lx - 1.6, fy + 1, lh, 0.35, wood); p.cap(lx + 1.6, fy + 1, 0, lx + 1.6, fy + 1, lh, 0.35, wood);
      for (let z = 2; z < lh; z += 2.6) p.seg(lx - 1.6, fy + 1, z, lx + 1.6, fy + 1, z, woodD, 0.35);
      // bricklayers on the decks, one swinging a hammer
      const zz = Math.floor((top - 9) / 10) * 10 + 9.6;
      if (zz > 9) {
        const mx = (x0 + x1) / 2 - 8;
        fig(p, mx, fy - 1.5, "#5a4a3a", { z: zz, hat: "#3a3028", s: 0.9 }); fig(p, x1 - 10, fy - 1.5, "#4a3e30", { z: Math.max(9.6, zz - 10), hat: "#2a2620", s: 0.9 });
        const hb = Math.abs(Math.sin(t * 5)); p.cap(mx + 1.4, fy - 1, zz + 6, mx + 3 + hb, fy - 0.5, zz + 3 + hb * 3, 0.3, "#3a2a18"); if (hb > 0.9) p.glow(mx + 3.5, fy, zz + 3, 3, "#ffe0a0", 0.6);
      }
    }
    // the steam derrick at the front-right corner, its jib swinging bricks over the walls
    const cx = x1 + 5, cy = y1 + 7, mz = Math.min(top + 14, (32 + cy * S) / C - 4), a = 2.4 + Math.sin(t * 0.45) * 0.7;
    p.cap(cx, cy, 0, cx, cy, mz, 0.9, woodD); p.cap(cx, cy, 0, cx - 6, cy + 4, 0, 0.6, woodD); p.cap(cx, cy, mz * 0.8, cx - 6, cy + 4, 0, 0.45, woodD);
    const jx = cx + Math.cos(a) * 26, jy = cy + Math.sin(a) * 14, jz = mz - 3, sw = Math.sin(t * 1.3) * 1.2, hz = Math.max(4, jz - 10 - (Math.sin(t * 0.5) + 1) * 6);
    p.cap(cx, cy, 4, jx, jy, jz, 0.6, wood, { ol: woodD }); p.seg(cx, cy, mz, jx, jy, jz, "#2a2018", 0.3);
    p.seg(jx, jy, jz, jx + sw, jy, hz + 2.6, "#2a2018", 0.3);
    p.box(jx + sw, jy, hz, 3, 2, 1.8, BRICK, { mat: brick });
    tank(p, cx + 3, cy - 6, 0, 7, 2.6, IRON, { dome: 2 }); p.cap(cx + 3, cy - 6, 9, cx + 3, cy - 6, 12, 0.6, IRONDK);
    p.emit("steam", cx + 3, cy - 6, 12.5, 0.8);
    // bricks and timber waiting
    block(p, x0 - 1, y1 + 6, x0 + 9, y1 + 12, 0, 5, BRICK, { mat: brick }); block(p, x0 - 1, y1 + 6, x0 + 9, y1 + 12, 5, 5.6, "#c8a870", { mat: "planks" });
    for (let i = 0; i < 4; i++) p.cap(x0 + 12, y1 + 8 + i * 1.6, 0.8 + (i % 2) * 1.2, x0 + 30, y1 + 8 + i * 1.6, 0.8 + (i % 2) * 1.2, 0.8, wood, { ol: woodD });
  }
  const cons = (B) => (p, st) => consC(p, st, B);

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
    // dormers on the wings' south slopes
    for (const x of [22, 34, 94, 106]) {
      block(p, x - 3.6, y1 - 8, x + 3.6, y1 - 3, zW + 2, zW + 9.5, CREAM, { mat: ashlar, decor: { f: (ctx, w, h, pass) => DECO.win(ctx, 1.6, 1.5, w - 3.2, h - 2.4, pass, { dark: x === 34 }) } });
      p.gable(x - 4.6, y1 - 9, x + 4.6, y1 - 2.6, zW + 9.5, 4, col, { alongY: true, mat: slate(col), endCol: CREAM });
    }
    // the council chamber's glazed barrel vault across the back, iron ribs and a ridge
    const vy = 70, vr = 9, vx0 = 24, vx1 = 104, N = 8;
    for (let k = 0; k < N; k++) {
      const a0 = k / N * Math.PI, a1 = (k + 1) / N * Math.PI;
      const P0 = [vy - Math.cos(a0) * vr, zR + Math.sin(a0) * vr], P1 = [vy - Math.cos(a1) * vr, zR + Math.sin(a1) * vr];
      spoly(p, [[vx0, P0[0], P0[1]], [vx1, P0[0], P0[1]], [vx1, P1[0], P1[1]], [vx0, P1[0], P1[1]]], "#a8d0d8", { cull: true, w: vx1 - vx0, h: 3.6, frame: [[vx0, P0[0], P0[1]], [1, 0, 0], [0, P1[0] - P0[0], P1[1] - P0[1]]], decor: (ctx, pass) => {
        if (pass) { if (k === 5 || k === 6) { ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(0, 0.6, vx1 - vx0, 1); } return; }
        const g = ctx.createLinearGradient(0, 0, 0, 3.6); g.addColorStop(0, "rgba(255,255,255,.25)"); g.addColorStop(1, "rgba(30,60,70,.3)"); ctx.fillStyle = g; ctx.fillRect(0, 0, vx1 - vx0, 3.6);
        ctx.fillStyle = "#2a2e34"; for (let x = 0; x <= vx1 - vx0; x += 4) ctx.fillRect(x - 0.25, 0, 0.5, 3.6);
        ctx.fillRect(0, 0, vx1 - vx0, 0.3);
      } });
    }
    for (let x = vx0; x <= vx1 + 0.1; x += 16) { const pts = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI; pts.push([x, vy - Math.cos(a) * (vr + 0.4), zR + Math.sin(a) * (vr + 0.4)]); } for (let k = 0; k < 8; k++) p.cap(...pts[k], ...pts[k + 1], 0.5, IRONDK, { db: 1 }); }
    p.cap(vx0, vy, zR + vr + 0.5, vx1, vy, zR + vr + 0.5, 0.7, IRONDK, { spec: true, db: 2 });
    // the boilers on the wing roofs, piped into the tower, with gauges and valve wheels
    for (const [a, b] of [[22, 40], [88, 106]]) {
      const by = 92, west = a < 64;
      boilerX(p, a, b, by, zR + 5, 4, COPD, { band: 5 });
      gauge(p, a + 3.5, by + 4.2, zR + 5, 1.3); gauge(p, b - 5, by + 4.2, zR + 4, 1.1);
      valve(p, (a + b) / 2 + 4, by, zR + 9.6, 1.5);
      pipe(p, [[west ? b : a, by, zR + 5], [west ? 46 : 82, by, zR + 5]], 0.9, BRASS);
    }
    layer(p);
    // the pavilion: cream ashlar a storey above the wings: a rusticated ground floor with the door, tall arched
    // windows above between engaged columns, banners in the owner's colour
    face(p, px0, px1, py1, 0, pz, STONE, (ctx, w, h, pass) => {
      if (pass === 0) {
        for (let y = h - 16; y < h - 3; y += 3.2) { ctx.fillStyle = "rgba(60,48,30,.3)"; ctx.fillRect(0, y, w, 0.5); }
        ctx.fillStyle = STONED; ctx.fillRect(0, h - 3, w, 3); ctx.fillRect(0, h - 17.5, w, 1.8); ctx.fillRect(0, 0, w, 2.2);
        for (const x of [0.8, w - 3]) for (let y = 3; y < h - 4; y += 4.4) { ctx.fillStyle = STONED; ctx.fillRect(x, y, 2.2, 3.6); }
        DECO.banner(ctx, 3.6, 9, 3.6, 11, col); DECO.banner(ctx, w - 7.2, 9, 3.6, 11, col);
      }
      for (const x of [w / 2 - 15.5, w / 2 - 2.6, w / 2 + 10.3]) DECO.win(ctx, x, 7.5, 5.2, 11.5, pass);
      for (const x of [w / 2 - 15.5, w / 2 + 10.3]) DECO.win(ctx, x, h - 13, 5.2, 7.5, pass, { square: true });
      if (pass === 0) { ctx.fillStyle = STONED; ctx.beginPath(); ctx.moveTo(w / 2 - 5, h); ctx.lineTo(w / 2 - 5, h - 9.5); ctx.arc(w / 2, h - 9.5, 5, Math.PI, 0); ctx.lineTo(w / 2 + 5, h); ctx.fill(); }
      else { const g = ctx.createLinearGradient(0, h - 14, 0, h); g.addColorStop(0, "rgba(255,226,150,.95)"); g.addColorStop(1, "rgba(255,160,60,.95)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(w / 2 - 3.8, h); ctx.lineTo(w / 2 - 3.8, h - 9.5); ctx.arc(w / 2, h - 9.5, 3.8, Math.PI, 0); ctx.lineTo(w / 2 + 3.8, h); ctx.fill(); ctx.fillStyle = "rgba(60,30,10,.6)"; ctx.fillRect(w / 2 - 0.3, h - 13, 0.6, 13); }
    }, { mat: ashlar, ao: 0.3 });
    layer(p);
    roof(p, rect(px0, py0, px1, py1), 4, pz, pz + 5, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.8); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    // the clock tower rising out of the pavilion's roof: brick with stone quoins (as the wings), the great dial
    pipe(p, [[46, 92, 49], [tx - 10, 92, 49], [tx - 10, ty - 2, 52]], 0.8, BRASS); pipe(p, [[82, 92, 49], [tx + 10, 92, 49], [tx + 10, ty - 2, 52]], 0.8, BRASS);
    block(p, tx - 10, ty - 10, tx + 10, ty + 10, pz, tz, BRICK, { mat: brick, bevel: true, cols: { t: STONED }, decor: { f: (ctx, w, h, pass) => {
      if (pass) return;
      for (const right of [false, true]) for (let qy = 0, k = 0; qy < h; qy += 4.4, k++) { const qw = k % 2 ? 2 : 3, x = right ? w - qw : 0; ctx.fillStyle = STONE; ctx.fillRect(x, qy, qw, 3.8); }
      const cy = 12.5;
      ctx.fillStyle = STONE; ctx.beginPath(); ctx.arc(w / 2, cy, 9.4, 0, TAU); ctx.fill();
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(w / 2, cy, 8.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#f4ead0"; ctx.beginPath(); ctx.arc(w / 2, cy, 7.5, 0, TAU); ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.4; ctx.translate(w / 2 - 2.2, cy + 1.8); ctx.fillStyle = BRASSDK; DECO.gear(ctx, 3.4, 10, 0.78); ctx.fill(); ctx.translate(4.8, -3.2); DECO.gear(ctx, 2.4, 8, 0.75); ctx.fill(); ctx.restore();
      ctx.fillStyle = "#2a2018"; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, rr = 6.4; ctx.save(); ctx.translate(w / 2 + Math.cos(a) * rr, cy + Math.sin(a) * rr); ctx.rotate(a); ctx.fillRect(-0.3, -0.6, i % 3 ? 0.6 : 1.3, i % 3 ? 1 : 1.3); ctx.restore(); }
      ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(w / 2, cy, 7, 3.6, 4.6); ctx.stroke();
      ctx.fillStyle = STONE; ctx.fillRect(0, 24, w, 1.6);
      DECO.win(ctx, w / 2 - 2, 27, 4, 6, 0, { dark: true });
    } } });
    block(p, tx - 11.5, ty - 11.5, tx + 11.5, ty + 11.5, tz, tz + 2.4, STONE, { mat: ashlar, bevel: true });
    block(p, tx - 8.5, ty - 8.5, tx + 8.5, ty + 8.5, tz + 2.4, tz + 12, BRICK, { mat: brick, cols: { t: STONED }, decor: { f: (ctx, w, h) => {
      for (const x of [2, 7, 12]) { ctx.fillStyle = STONE; ctx.beginPath(); ctx.moveTo(x - 0.8, h); ctx.lineTo(x - 0.8, 4); ctx.arc(x + 1.5, 4, 2.3, Math.PI, 0); ctx.lineTo(x + 3.8, h); ctx.fill(); ctx.fillStyle = "#1e1810"; ctx.beginPath(); ctx.moveTo(x, h - 0.6); ctx.lineTo(x, 4.2); ctx.arc(x + 1.5, 4.2, 1.5, Math.PI, 0); ctx.lineTo(x + 3, h - 0.6); ctx.fill(); }
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(9, 7, 1.4, 0, Math.PI); ctx.fill();
    } } });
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
    for (const x of [14, 26]) p.cap(x, 132, 3, 20, 132, 12, 0.9, IRONDK);
    p.cap(20, 131, 12, 20, 117, 14, 0.7, IRON, { spec: true });
    for (const x of [36, 92]) lamp(p, x, 150, 16);
    coal(p, 112, 148, 8);
    for (const [x, y] of [[100, 132], [106, 134], [103, 138]]) barrel(p, x, y);
    crate(p, 16, 148, 3.5); crate(p, 24, 151, 2.6);
  }
  function hallLive(p, st) {
    const col = st.col, t = st.t, { tx, ty, tz, pz } = HL;
    p.at(tx, ty + 10.2, tz - 12.5, (ctx) => {                                      // the clock's hands
      ctx.scale(1, OB.C);
      const mh = t / 60 * TAU, hh = t / 720 * TAU + 2;
      ctx.strokeStyle = "#1a1410"; ctx.lineCap = "round"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(hh) * 4.2, -Math.cos(hh) * 4.2); ctx.stroke();
      ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(mh) * 6.2, -Math.cos(mh) * 6.2); ctx.stroke();
      ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(0, 0, 0.8, 0, TAU); ctx.fill();
    });
    void pz;
    gearAt(p, 20, 132.5, 12, 8.5, 18, t * (work(st) ? 2.4 : 0.7), BRASS, { spokes: 6 });       // the flywheel
    p.seg(20, 132, 19.8, 20, 117, 20, "#3a2a1a", 0.7);
    flag(p, tx, ty, tz + 30, 11, col, t, 9);
    for (const x of [22, 106]) p.emit("smoke", x, 56, 89, work(st) ? 1 : 0.5);
    if (work(st)) p.emit("steam", 31, 92, 54, 0.6);
    for (const x of [36, 92]) lampGlow(p, x, 150, 16, t);
    p.glow(64, 129, 8, 14, "#ffc060", work(st) ? 0.4 : 0.22);
    damage(p, st, HALL_HOLES);
  }
  const HALL_HOLES = [slopeHole(28, 116, 30, 11, 14, 0.55, 6), slopeHole(100, 116, 30, 11, 14, 0.45, 5.5), flatHole(30, 84, 44.3, 5)];
  OB.building("hall", { h: 110, body: bodyOf(hallYard, hallParts), live: hallLive, hit: 30, cons: cons([10, 50, 118, 128, 40]) });

  // ================================================================== Gatling Tower (2x2, tall)
  // A low round bastion of brick on a battered fieldstone plinth, girdled with a riveted iron band, ringed by an
  // armoured iron parapet painted in the owner's colour; on its deck the big brass gatling is the whole point: a
  // ring mount, the crank-driven six-barrel gun under a riveted gun shield, its Broadwell drum on top, a little copper
  // boiler behind for the traverse engine, and an ammunition locker.
  const GT = { cx: 32, cy: 44, top: 22, r: 19, gun: 2 };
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
    p.vcyl(cx, cy, top - 2, top + 3.5, r + 1.4, col, { top: false, mat: ironT(col, 0.55), spec: true, decor: (ctx, at) => {
      for (let a = -1.45; a <= 1.46; a += 0.29) at(a, top + 3.5, (c) => { c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(-0.3, 0, 0.6, 5.5); c.fillStyle = "#e8d6a8"; c.fillRect(0.5, 1, 0.55, 0.55); c.fillRect(0.5, 4.2, 0.55, 0.55); });
      for (const a of [-0.7, 0.7]) at(a, top + 3.6, (c) => { c.fillStyle = "#120c08"; c.fillRect(-1.6, 0, 3.2, 1.3); });
    } });
    const ring = (R, z, s) => Array.from({ length: 33 }, (_, i) => { const a = Math.PI + i / 32 * Math.PI * (s || 1); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, z]; });
    const inner = ring(r - 0.4, top + 3.5), innerLo = ring(r - 0.4, top);
    p.poly(inner.concat(innerLo.slice().reverse()), sh(col, -0.45), { mat: ironT(sh(col, -0.3), 0.6), ol: false, db: -5 });
    flat(p, Array.from({ length: 32 }, (_, i) => { const a = i / 32 * TAU; return [cx + Math.cos(a) * (r - 0.4), cy + Math.sin(a) * (r - 0.4)]; }), top, "#8a8070", { mat: { name: "planks", scale: 0.5 }, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = BRASSDK; ctx.beginPath(); ctx.arc(cx, cy, 12.5, 0, TAU); ctx.arc(cx, cy, 11, 0, TAU, true); ctx.fill(); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, TAU); ctx.fill(); }, db: -6 });
    p.poly(Array.from({ length: 48 }, (_, i) => { const a = i / 47 * TAU; return [cx + Math.cos(a) * (r + 1.5), cy + Math.sin(a) * (r + 1.5), top + 3.5]; }).concat(Array.from({ length: 48 }, (_, i) => { const a = (47 - i) / 47 * TAU; return [cx + Math.cos(a) * (r - 0.4), cy + Math.sin(a) * (r - 0.4), top + 3.5]; })), sh(col, 0.15), { ol: sh(col, -0.5), lw: 0.5, db: 20 });
    layer(p);
    // a gas lamp by the door, sandbags and a shot locker at the foot
    p.cap(cx + 6, cy + r - 0.5, top - 4, cx + 8.5, cy + r + 2, top - 4, 0.35, IRONDK); p.box(cx + 8.5, cy + r + 2, top - 5.6, 1.1, 1.1, 1.5, LAMP, { emit: true, ol: "#2a2a2e" });
    sandbags(p, cx - 27, cy + 27, 4, 2);
    crate(p, cx + 22, cy + 25, 2.8);
  }
  function towerLive(p, st) {
    const col = st.col, t = st.t, { cx, cy, top, r } = GT;
    flag(p, cx - 15, cy - 13, 43, 10, col, t, 8);
    p.emit("smoke", cx - 15, cy - 13, 43, 0.35);
    p.glow(cx + 8.5, cy + r + 2, top - 5.6, 6, "#ffc060", 0.45);
    damage(p, st, [flatHole(cx - 9, cy - 6, top + 0.3, 5)]);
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
    p.mark("muzzle", 23, 0, 7);
    if (firing && f < 0.5) p.flash(23, 0, 7, 1, 0, 0, 2.6, 1 - f * 2);
  }
  OB.building("tower", { h: 70, tall: true, body: bodyOf(towerGround, towerParts), live: towerLive, hit: 26, cons: cons([10, 22, 54, 68, 28]),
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
    roof(p, chamf(cx - hw - 4, cy - hd - 4, cx + hw + 4, cy + hd + 4, c + 3, c + 3), 4, 0, 6, STONED, null, { mat: fstone, topCol: false });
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
    const deck = chamf(cx - hw, cy - hd, cx + hw, cy + hd, c, c);
    flat(p, deck, top, "#a8a090", { mat: { name: "ashlar", scale: 0.6 }, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = IRONDK; ctx.beginPath(); ctx.arc(cx, cy, 15.5, 0, TAU); ctx.fill(); ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(cx, cy, 15.5, 0, TAU); ctx.arc(cx, cy, 14.4, 0, TAU, true); ctx.fill(); } });
    layer(p);
    const pw = chamf(cx - hw, cy - hd, cx + hw, cy + hd, c, c);
    walls(p, pw, top, top + 3, STONED, (ctx, w, h) => { for (let x = 4; x < w - 2; x += 7) { ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(x, 0, 0.5, h); } }, { mat: ashlar, bevel: true });
    flat(p, pw, top + 3, STONE, { mat: ashlar, decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = "#a8a090"; const q = chamf(cx - hw + 2.2, cy - hd + 2.2, cx + hw - 2.2, cy + hd - 2.2, c - 1, c - 1); ctx.beginPath(); q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fill(); } } , db: -3, ol: false });
    // the shell hoist up the south-east face, a rack of shells, a pyramid of shot
    for (const x of [cx + 13, cx + 16]) p.cap(x, cy + hd + 1, 6, x, cy + hd + 1, top + 8, 0.5, IRONDK);
    p.cap(cx + 13, cy + hd + 1, top + 8, cx + 16, cy + hd + 1, top + 8, 0.6, IRONDK);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4 - i; j++) for (let k = 0; k < 4 - i; k++) if (j === 3 - i || k === 3 - i || i === 3) p.ball(7 + j * 2.6 + i * 1.3, 72 + k * 2.2 + i * 1.1, 1.2 + i * 2, 1.25, "#2a2a2e", { spec: true, ol: false });
    for (let i = 0; i < 5; i++) p.cap(48 + i * 2.2, 74, 0, 48 + i * 2.2, 74, 6, 0.8, BRASS, { spec: true });
  }
  function cannonLive(p, st) {
    const col = st.col, t = st.t, { cx, cy, hd, top } = CT;
    flag(p, cx - 14, cy - 16, 41, 9, col, t, 8);
    // the hoist's cage rides down after each shot and climbs back with the next shell
    const k = Math.min(1, st.since / 2.5), hz = 8 + (top - 2) * (k < 0.5 ? 1 - k * 2 : (k - 0.5) * 2);
    p.box(cx + 14.5, cy + hd + 1.5, hz, 2, 1.4, 2, IRONDK, { cols: { f: "#3a3a40" } }); p.cap(cx + 14.5, cy + hd + 1.4, hz + 1, cx + 14.5, cy + hd + 1.4, hz + 2.6, 0.8, BRASS, { spec: true });
    p.emit("smoke", cx - 14, cy - 16, 40, 0.3);
    damage(p, st, [flatHole(cx - 13, cy - 9, top + 0.4, 5)]);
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
  OB.building("cannontower", { h: 70, tall: true, body: bodyOf(cannonGround, cannonParts), live: cannonLive, hit: 28, cons: cons([10, 23, 54, 65, 28]),
    turret: { at: [CT.cx, CT.cy, CT.top], r: 46, h: 22, draw: cannonTurret, attack: { n: 4, dur: 0.6 } } });
  // ================================================================== Tenement (2x2)
  // Workers' housing: a narrow three-storey block of sooty brick with stone sills, a mansard slated in the owner's
  // colour with dormers, chimney pots, a timber water tank on an iron trestle on the roof, an iron fire escape down the
  // front, washing strung across the yard, a fire bell on a post and a hose reel by the door. live: chimney smoke, the
  // washing, the lamp.
  const TN = { x0: 7, x1: 53, y0: 20, y1: 62, zW: 31, zR: 46 };
  function tenYard(p, st) { yard(p, st, { drains: [[12, 76]], ruts: [] }); }
  function tenParts(p, st) {
    const col = st.col, { x0, x1, y0, y1, zW, zR } = TN;
    const plan = rect(x0, y0, x1, y1);
    walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [10.5, 20.5], soot: true });
      winRow(ctx, w, 2.5, 6, 4, pass, { m: 3, skip: [[w / 2 - 6, w / 2 + 6]] });
      winRow(ctx, w, 12.5, 6, 4, pass, { m: 3 });
      winRow(ctx, w, 22, 5.5, 4, pass, { m: 3 });
      if (pass === 0) { ctx.fillStyle = STONED; ctx.fillRect(w / 2 - 4, h - 10, 8, 10); ctx.fillStyle = col; ctx.fillRect(w / 2 - 5, h - 11.5, 10, 1.6); }
      else { ctx.fillStyle = "rgba(255,190,100,.95)"; ctx.fillRect(w / 2 - 2.6, h - 8.6, 5.2, 8.6); ctx.fillStyle = "rgba(60,30,10,.6)"; ctx.fillRect(w / 2 - 0.25, h - 8.6, 0.5, 8.6); }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, 11, zW, zR, col, (ctx, w, sl, i, pass) => { if (!pass) { ctx.fillStyle = BRASS; ctx.fillRect(0, sl - 1, w, 0.7); } }, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    layer(p);
    for (const x of [18, 30, 42]) {
      block(p, x - 3, y1 - 6.5, x + 3, y1 - 2.5, zW + 1.5, zW + 7.5, CREAM, { mat: ashlar, decor: { f: (ctx, w, h, pass) => DECO.win(ctx, 1.4, 1.3, w - 2.8, h - 2, pass, { dark: x === 30 }) } });
      p.gable(x - 3.8, y1 - 7.4, x + 3.8, y1 - 2, zW + 7.5, 3.2, col, { alongY: true, mat: slate(col), endCol: CREAM });
    }
    // chimney stacks with pots along the back
    for (const x of [14, 46]) {
      block(p, x - 4, y0 + 2, x + 4, y0 + 7, zW, zR + 9, BRICK, { mat: brick, cols: { t: STONED } });
      for (const k of [-2, 0, 2]) p.vcyl(x + k, y0 + 4.5, zR + 9, zR + 12, 0.9, "#b8683c", { top: "#1a1210" });
    }
    // the water tank on its trestle
    const wx = 33, wy = y0 + 12, wz = zR;
    for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) p.cap(wx + dx, wy + dy, wz, wx + dx * 0.8, wy + dy * 0.8, wz + 6, 0.5, IRONDK);
    p.vcyl(wx, wy, wz + 6, wz + 14, 5.5, "#8a6a3e", { mat: "planks", top: false, decor: (ctx, at) => { for (const z of [wz + 8, wz + 12]) for (let a = -1.4; a <= 1.45; a += 0.35) at(a, z, (c) => { c.fillStyle = "#2a2a2e"; c.fillRect(-0.8, -0.4, 1.6, 0.8); }); } });
    p.cone(wx, wy, wz + 14, wz + 17.5, 6.2, col, { mat: slate(col) });
    p.ball(wx, wy, wz + 18, 0.8, BRASS, { spec: true });
    layer(p);
    // the fire escape: two iron landings and a stair down the front
    const fy = y1 + 2.4;
    for (const z of [10.5, 20.5]) {
      p.box(17, fy - 0.6, z, 8, 1.6, 0.3, IRON, { cols: { t: "#5a5a62" } });
      p.seg(9, fy + 1, z + 3.5, 25, fy + 1, z + 3.5, "#2a2a2e", 0.4);
      for (let x = 9; x <= 25.1; x += 2) p.seg(x, fy + 1, z, x, fy + 1, z + 3.5, "#2a2a2e", 0.22);
    }
    p.cap(23, fy, 10.5, 12, fy, 20.5, 0.8, "#2a2a2e"); p.cap(12, fy + 1, 0, 23, fy + 1, 10.5, 0.8, "#2a2a2e");
    // the steam main along the foot, a hose reel, the fire bell, a lamp, the washing pole
    pipe(p, [[x0, y1 + 1, 2.5], [x1 + 2, y1 + 1, 2.5], [x1 + 2, y1 + 1, 0]], 0.9, COP);
    gauge(p, x1 - 4, y1 + 1.6, 4.6, 1.1);
    p.vcyl(56, 70, 0, 6, 2.6, "#b8322a", { top: "#8a2018" }); gearAt(p, 56, 72.7, 3.2, 2.4, 10, 0.3, BRASS, { spokes: 4 });
    p.cap(4, 72, 0, 4, 72, 14, 0.5, IRONDK); p.dome(4, 72, 14, 1.8, 2.2, BRASS, { spec: true });
    lamp(p, 30, 74, 12);
    for (const x of [6, 40]) p.cap(x, 70, 0, x, 70, 12, 0.4, "#5a4028");
    crate(p, 46, 76, 2.4); barrel(p, 52, 78);
  }
  function tenLive(p, st) {
    const col = st.col, t = st.t, { y0, y1, zR } = TN;
    for (const x of [14, 46]) p.emit("smoke", x, y0 + 4.5, zR + 13, 0.45);
    lampGlow(p, 30, 74, 12, t);
    // washing strung from the fire escape to the pole, flapping
    const ax = 6, ay = 70, az = 11.6, bx = 40, by = 70, bz = 11.6;
    p.seg(ax, ay, az, bx, by, bz, "#d8d0c0", 0.25);
    const cl = ["#e8e0d0", col, "#c8b898", "#e8e0d0", "#8a9ab0"];
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.6) / 5.4, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, z = az + (bz - az) * u - Math.sin(u * Math.PI) * 2, w = Math.sin(t * 3 + i * 1.3) * 0.9;
      p.poly([[x - 1.6, y, z], [x + 1.6, y, z], [x + 1.6, y + w, z - 3.6], [x - 1.6, y + w, z - 3.6]], cl[i], { back: sh(cl[i], -0.3), ol: "rgba(40,30,20,.5)", lw: 0.3 });
    }
    damage(p, st, [slopeHole(24, y1, 31, 11, 15, 0.5, 5)]);
  }
  OB.building("tenement", { h: 60, body: bodyOf(tenYard, tenParts), live: tenLive, hit: 22, cons: cons([7, 20, 53, 62, 31]) });

  // ================================================================== Aether Pump (3x3, on a vent)
  // A walking-beam pump over an aether vent: the iron A-frame carries the rocking beam, its pump rod plunging into
  // a riveted brass well-head capped over the vent (the owner's band round it, a glowing sight-glass, gauges), a
  // flywheel and crank in front of a little brick engine house with its stack; the drawn aether glows in a great
  // glass receiver globe on a brass stand, and filled canisters wait on a handcart. variant "d": the vent is dry
  // (dark vent, empty globe and canisters, the beam at rest).
  const PU = { wx: 64, wy: 86, px: 42, pz: 44, fx: 18, fy: 92, fz: 13 };
  const AE = "#7ff0e0";
  const dryOf = (st) => st.v === "d" || !!(st.extra && st.extra.dry);
  function pumpYard(p, st) {
    const dry = dryOf(st), { wx, wy } = PU;
    yard(p, st, { drains: [[86, 116]], extra: (q) => {
      q.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [wx + Math.cos(a) * 19, wy + Math.sin(a) * 17, 0.3]; }), "#8a8070", { mat: ashlar, ol: "rgba(40,36,30,.6)" });
      q.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [wx + Math.cos(a) * 16, wy + Math.sin(a) * 14, 0.4]; }), dry ? "#3a3632" : "#2a6a6a", { emit: !dry, ol: dry ? "#2a2622" : "#a0fff0", lw: 0.6, decor: (ctx, pass) => {
        if (pass || dry) return;
        const g = ctx.createRadialGradient(wx, wy, 2, wx, wy, 16); g.addColorStop(0, "rgba(220,255,250,.9)"); g.addColorStop(0.6, "rgba(90,220,210,.5)"); g.addColorStop(1, "rgba(20,80,90,.2)"); ctx.fillStyle = g; ctx.fillRect(wx - 20, wy - 20, 40, 40);
      }, frame: [[0, 0, 0.4], [1, 0, 0], [0, 1, 0]], w: 96, h: 125 });
    } });
  }
  function pumpParts(p, st) {
    const col = st.col, dry = dryOf(st), { wx, wy, px, pz, fx, fy, fz } = PU;
    stack(p, 12, 26, 0, 58, 3.6, { band: 12 });
    layer(p);
    // the engine house at the back-left
    const plan = rect(6, 28, 40, 60);
    walls(p, plan, 0, 20, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) dress(ctx, w, h, { courses: [], soot: true });
      if (i === 2) { DECO.win(ctx, 4, 4, 6, 10, pass); DECO.win(ctx, w - 10, 4, 6, 10, pass); if (pass === 0) { ctx.fillStyle = "#3a2416"; ctx.fillRect(w / 2 - 4, h - 12, 8, 12); ctx.fillStyle = "#5a3a20"; for (let x = -3; x <= 3; x += 2) ctx.fillRect(w / 2 + x - 0.2, h - 12, 0.4, 12); } }
    }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, plan, 8, 20, 29, col, null, { mat: slate(col), topCol: "#7a7c80", topMat: { name: "iron", a: 0.35 } });
    p.vcyl(23, 44, 29, 33, 2.5, IRONDK, { top: "#2a2a2e" });
    layer(p);
    // the receiver globe on its brass stand (back-right), piped from the well-head
    const gx = 80, gy = 48;
    p.vcyl(gx, gy, 0, 3, 7, STONED, { top: STONE, mat: ashlar });
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; p.cap(gx + Math.cos(a) * 5, gy + Math.sin(a) * 5, 3, gx + Math.cos(a) * 2, gy + Math.sin(a) * 2, 20, 0.7, BRASS, { spec: true }); }
    p.vcyl(gx, gy, 19, 21, 4, BRASSDK, { top: BRASS });
    p.ball(gx, gy, 29, 9, dry ? "#8a9a9c" : "#9ff8ec", { emit: !dry, a: dry ? 0.55 : 0.85, spec: true, ol: "#2a4a4a" });
    p.band(gx, gy, 29, 9.3, 9.3, 9.3, 2, -0.7, 0.7, BRASSDK, { spec: true });
    p.vcyl(gx, gy, 37.5, 40, 2, BRASS, { top: BRASSLT, spec: true });
    pipe(p, [[wx + 8, wy - 6, 16], [gx, wy - 6, 16], [gx, gy + 4, 16], [gx, gy + 4, 20]], 1, BRASS);
    layer(p);
    // the A-frame: four iron legs meeting at the beam's bearing
    for (const [dx, dy] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) p.cap(px + dx, wy + dy, 0, px + dx * 0.12, wy + dy * 0.12, pz - 1.5, 1.1, IRON, { spec: true });
    for (const dy of [-9, 9]) p.cap(px - 7, wy + dy * 0.75, 10, px + 7, wy + dy * 0.75, 10, 0.6, IRONDK);
    p.box(px, wy, pz - 1.2, 2, 2.4, 1.6, BRASSDK, { cols: { t: BRASS } });
    // the flywheel's crank pit and bearings, the well-head over the vent
    block(p, fx - 8, fy - 5, fx + 8, fy + 3, 0, 4, STONED, { mat: ashlar, bevel: true });
    for (const dy of [-3, 1.5]) p.cap(fx, fy + dy, 4, fx, fy + dy, fz, 0.9, IRONDK);
    p.vcyl(wx, wy, 0, 3, 13, STONED, { top: STONE, mat: ashlar });
    tank(p, wx, wy, 3, 21, 10, BRASS, { dome: 5, bands: 2 });
    p.vcyl(wx, wy, 10.5, 13.5, 10.4, col, { top: false, mat: ironT(col, 0.5), dp: [wx, wy + 11, 3.1] });
    p.vcyl(wx, wy, 25.5, 28, 2.4, IRONDK, { top: "#1a1a1e" });
    // the sight glass, gauges and a valve wheel on the well-head's front
    p.cap(wx - 5, wy + 9.2, 5, wx - 5, wy + 9.2, 18, 1.1, dry ? "#7a8a8c" : AE, { emit: !dry, spec: true, ol: "#2a2a2e" });
    gauge(p, wx + 3, wy + 10.5, 15, 1.6); gauge(p, wx + 6.5, wy + 9.2, 10, 1.2);
    valve(p, wx + 11, wy + 2, 18, 1.6);
    pipe(p, [[wx - 10, wy + 4, 6], [fx + 9, wy + 4, 6]], 0.9, COP);
    layer(p);
    // canisters on a handcart, a lamp, coal for the engine
    const cx = 22, cy = 112;
    p.box(cx, cy, 4, 11, 4, 0.8, "#6e4c2c", { mat: "planks", bevel: true });
    for (const dx of [-8, 8]) gearAt(p, cx + dx, cy + 4.4, 3, 3, 8, 0.4, "#4a3420", { spokes: 4, back: "#2a1a10" });
    for (let i = 0; i < 5; i++) { const x = cx - 8 + i * 4; p.vcyl(x, cy, 4.8, 10, 1.6, dry ? "#8a9a9c" : AE, { emit: !dry, top: BRASS, spec: true, ol: "#2a3a3a" }); p.vcyl(x, cy, 10, 11, 1.7, BRASS, { top: BRASSLT }); }
    lamp(p, 44, 114, 14);
    coal(p, 8, 74, 5.5);
  }
  function pumpLive(p, st) {
    const col = st.col, t = st.t, dry = dryOf(st), { wx, wy, px, pz, fx, fy, fz } = PU;
    // the beam rocks on its bearing; its west end turns the crank, its east end works the pump rod
    const ph = dry ? 0.9 : t * 1.6, a = Math.sin(ph) * 0.16, L = 26, R = 24;
    const ex = px + Math.cos(a) * R, ez = pz + Math.sin(a) * R, wxE = px - Math.cos(a) * L, wzE = pz - Math.sin(a) * L;
    const cr = Math.sin(ph) * 6;                                   // the crank pin's height about the shaft
    gearAt(p, fx, fy + 4.2, fz, 11, 24, ph, BRASS, { spokes: 6 });
    const cpx = fx + Math.cos(ph) * 6, cpz = fz + cr;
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
      // aether rising in the sight glass, the globe pulsing, a shimmer over the vent
      const k = 0.5 + 0.5 * Math.sin(t * 3.2);
      p.glow(80, 48, 29, 14 + k * 3, "#7ff0e0", 0.35 + 0.15 * k);
      p.glow(wx, wy, 2, 22, "#7ff0e0", 0.3 + 0.1 * Math.sin(t * 2));
      for (let i = 0; i < 5; i++) { const u = (t * 0.45 + i / 5) % 1, a2 = i * 2.4; p.ball(wx + Math.cos(a2) * 13, wy + Math.sin(a2) * 11, u * 18, 0.9 * (1 - u), "#c8fff8", { emit: true, ol: false, a: 1 - u }); }
      p.emit("steam", 23, 44, 34, work(st) ? 0.6 : 0.3);
    }
    p.emit("smoke", 12, 26, 61, dry ? 0.15 : 0.5);
    lampGlow(p, 44, 114, 14, t);
    damage(p, st, [slopeHole(23, 60, 20, 8, 9, 0.5, 5)]);
  }
  OB.building("pump", { h: 60, body: bodyOf(pumpYard, pumpParts), live: pumpLive, hit: 22, cons: cons([6, 28, 90, 100, 30]),
    variant: (e) => e.extra && e.extra.dry ? "d" : "" });

  // ================================================================== Barracks (3x3)
  // A fortified depot: a brick block under an owner-slated mansard between two crenellated round towers (a
  // searchlight on the east one), a stone gatehouse in the middle with the drill clock over a portcullis and banners
  // in the owner's colour, a siren on its roof; the sanded drill square in front, a field gun and sandbags at its
  // corner. live: recruits drilling on the square (marching while training), the searchlight sweeping, the clock.
  const BK = { x0: 18, x1: 78, y0: 26, y1: 60, zW: 24, zR: 34, gx0: 36, gx1: 60, gy1: 70, gz: 34, tr: 10.5, tz: 36, ty: 62 };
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
    stack(p, 26, 30, zW, zR + 16, 2.6, { band: 8 }); stack(p, 70, 30, zW, zR + 16, 2.6, { band: 8 });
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
      DECO.banner(ctx, 2.4, 4, 3.8, 11, col); DECO.banner(ctx, w - 6.2, 4, 3.8, 11, col);
      // the arch and its portcullis
      ctx.fillStyle = STONED; ctx.beginPath(); ctx.moveTo(w / 2 - 8, h); ctx.lineTo(w / 2 - 8, h - 12); ctx.arc(w / 2, h - 12, 8, Math.PI, 0); ctx.lineTo(w / 2 + 8, h); ctx.fill();
      ctx.fillStyle = "#1e1610"; ctx.beginPath(); ctx.moveTo(w / 2 - 6.6, h); ctx.lineTo(w / 2 - 6.6, h - 12); ctx.arc(w / 2, h - 12, 6.6, Math.PI, 0); ctx.lineTo(w / 2 + 6.6, h); ctx.fill();
      ctx.fillStyle = "#4a4a50"; for (let x = -6; x <= 6; x += 2) ctx.fillRect(w / 2 + x - 0.3, h - 18, 0.6, 18); for (let y = h - 16; y < h; y += 2.4) ctx.fillRect(w / 2 - 6.6, y, 13.2, 0.5);
    }, { mat: ashlar, ao: 0.4 });
    layer(p);
    flat(p, gp, gz, "#9a9080", { mat: ashlar });
    walls(p, gp, gz, gz + 2.5, STONE, (ctx, w, h) => { for (let x = 2; x < w; x += 4.5) { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(x, 0, 1.6, 1.5); } }, { mat: ashlar });
    // the siren on its post
    p.cap(48, 52, gz, 48, 52, gz + 7, 0.5, IRONDK);
    p.cone(48, 54, gz + 7, gz + 7.1, 2.6, "#c8382c", { r1: 1.2 });
    p.vcyl(48, 52, gz + 6, gz + 9, 1.8, "#c8382c", { top: "#a02820" });
    layer(p);
    // an armoury door with crossed rifles on the west wing, crates; the field gun and sandbags
    p.at(28, y1 + 0.2, 8, (ctx) => { ctx.scale(1, C); ctx.strokeStyle = "#3a2a18"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(3, 3); ctx.moveTo(3, -3); ctx.lineTo(-3, 3); ctx.stroke(); });
    crate(p, 24, 70, 2.6); crate(p, 30, 71, 2.2);
    sandbags(p, 64, 110, 4, 2);
    const gx = 76, gy = 104;
    for (const dy of [-3.4, 3.4]) gearAt(p, gx, gy + dy, 3.4, 3.4, 12, 0.2, "#6a4a2a", { spokes: 6, back: "#2a1a10" });
    p.cap(gx - 2, gy, 3.6, gx - 10, gy, 1, 0.8, "#5a3a20");
    p.cap(gx, gy, 4, gx + 9, gy - 3, 6, 1.4, "#2a2a2e", { r1: 1.1, spec: true });
    barrel(p, 86, 92);
  }
  function barLive(p, st) {
    const col = st.col, t = st.t, { gy1, gz, tz } = BK;
    // the clock's hands
    p.at(48, gy1 + 0.3, gz - 7.5, (ctx) => { ctx.scale(1, C); const m = t / 60 * TAU, h = t / 720 * TAU + 1; ctx.strokeStyle = "#1a1410"; ctx.lineCap = "round"; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(h) * 2.6, -Math.cos(h) * 2.6); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(m) * 3.8, -Math.cos(m) * 3.8); ctx.stroke(); });
    flag(p, 13, BK.ty, tz + 3.5, 10, col, t, 8);
    // the searchlight on the east tower, sweeping
    const sa = -1.4 + Math.sin(t * 0.6) * 0.9, sx = 83, sy = BK.ty, sz = tz + 4;
    p.vcyl(sx, sy, tz, tz + 2, 2, IRONDK, { top: IRON });
    p.cap(sx - Math.cos(sa) * 1.5, sy - Math.sin(sa) * 1.5, sz, sx + Math.cos(sa) * 2, sy + Math.sin(sa) * 2, sz + 0.8, 2, BRASS, { spec: true, butt: true });
    p.ball(sx + Math.cos(sa) * 2.3, sy + Math.sin(sa) * 2.3, sz + 0.8, 1.6, "#fffbe0", { emit: true, ol: false });
    p.glow(sx + Math.cos(sa) * 3, sy + Math.sin(sa) * 3, sz + 1, 6, "#fff4c0", 0.6);
    // the recruits: a squad of fifteen in the owner's colour, marching while one is trained
    const marching = work(st);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) {
      const ph = marching ? t * 2.2 : 0, dx = marching ? Math.sin(t * 0.5) * 6 : 0;
      fig(p, 28 + j * 10 + dx, 86 + i * 8, col, { step: marching ? Math.sin(ph * 3 + i) * 0.9 : 0, rifle: true, hat: "#1a1a22", s: 1.05 });
    }
    fig(p, 20, 94, "#3a3a44", { s: 1.1, hat: "#c8a040" });                        // the sergeant
    p.emit("smoke", 26, 30, BK.zR + 19, 0.35); p.emit("smoke", 70, 30, BK.zR + 19, 0.35);
    damage(p, st, [slopeHole(28, 60, 24, 9, 10, 0.5, 5), slopeHole(68, 60, 24, 9, 10, 0.5, 5)]);
  }
  OB.building("barracks", { h: 50, body: bodyOf(barYard, barParts), live: barLive, hit: 24, cons: cons([10, 26, 86, 70, 34]) });

  // ================================================================== Royal Academy (3x3)
  // Cream ashlar under an owner-slated hipped roof: a columned portico with a pediment bearing the owner's arms, two
  // storeys of tall lit windows, a verdigris observatory dome on the roof with its brass refractor poking from the
  // slit, a brass orrery on the west roof, a glazed lantern on the east one, lamps and clipped hedges along the
  // front. live: the refractor sweeping the sky, the orrery's planets turning, the lamps.
  const AC = { x0: 8, x1: 88, y0: 32, y1: 90, zW: 26, zR: 40, ox: 48, oy: 58, or: 15 };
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
    p.vcyl(ox, oy, zR, zR + 5, or + 1, STONE, { mat: ashlar, top: STONED });
    p.dome(ox, oy, zR + 5, or, 12, VERD, { mat: { name: "copper", tint: VERD, ta: 0.5 }, spec: true });
    for (let i = 0; i < 9; i++) {
      const b = (i - 4) * 0.36, pts = [];
      for (let k = 0; k <= 6; k++) { const e = k / 6 * Math.PI / 2; pts.push([ox + Math.sin(b) * (or + 0.1) * Math.cos(e), oy + Math.cos(b) * (or + 0.1) * Math.cos(e), zR + 5 + 12.1 * Math.sin(e)]); }
      for (let k = 0; k < 6; k++) p.cap(...pts[k], ...pts[k + 1], i === 3 || i === 5 ? 0.6 : 0.28, i === 3 || i === 5 ? BRASSDK : sh(VERD, -0.35), { ol: false, db: 30 });
    }
    { const pts = []; for (let k = 0; k <= 8; k++) { const e = k / 8 * Math.PI / 2; for (const s of [-1, 1]) pts.push([ox + s * 2.2 * Math.cos(e) * 0.9, oy + (or + 0.2) * Math.cos(e), zR + 5 + 12.2 * Math.sin(e)]); }
      const L = pts.filter((_, i) => i % 2 === 0), R = pts.filter((_, i) => i % 2 === 1).reverse(); p.poly(L.concat(R), "#14101a", { emit: true, ol: false, db: 31 }); }
    // the orrery on the west roof, the glazed lantern on the east
    p.vcyl(24, 50, zR, zR + 2, 4, BRASSDK, { top: BRASS });
    p.cap(24, 50, zR + 2, 24, 50, zR + 7, 0.5, BRASS);
    block(p, 68, 46, 78, 56, zR, zR + 5, "#a8d0d8", { hard: true, cols: { t: "#c8e8f0" }, decor: { f: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 2.5) c.fillRect(x - 0.2, 0, 0.4, h); }, t: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 2.5) c.fillRect(x - 0.2, 0, 0.4, h); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, 0, w, h * 0.3); } } });
    p.cone(73, 51, zR + 5, zR + 9, 6.5, "#b8dce4", { ol: IRONDK, spec: true });
    for (const x of [26, 70]) { block(p, x - 2.5, y0 + 2, x + 2.5, y0 + 6, zR - 4, zR + 6, CREAM, { mat: ashlar, cols: { t: STONED } }); }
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
    p.ball(48, y1 + 5.5, 35, 1, BRASS, { spec: true });
    // the door behind the columns
    p.at(48, y1 + 0.2, 9, (ctx) => { ctx.scale(1, C); const g = ctx.createLinearGradient(0, -9, 0, 9); g.addColorStop(0, "#ffe2a0"); g.addColorStop(1, "#ff9a40"); ctx.fillStyle = STONED; ctx.fillRect(-5, -10, 10, 19); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-3.6, 9); ctx.lineTo(-3.6, -5); ctx.arc(0, -5, 3.6, Math.PI, 0); ctx.lineTo(3.6, 9); ctx.fill(); });
    layer(p);
    // hedges, lamps and urns along the front
    for (const [a, b] of [[10, 26], [70, 86]]) block(p, a, y1 + 6, b, y1 + 12, 0, 5, PAL.leaf, { mat: "leaf", bevel: true });
    for (const x of [27, 69]) lamp(p, x, y1 + 16, 14);
    for (const x of [16, 80]) { p.vcyl(x, y1 + 18, 0, 3, 2.4, STONE, { r1: 1.6, top: false }); p.vcyl(x, y1 + 18, 3, 5.5, 2.6, STONE, { top: PAL.leaf }); }
  }
  function acLive(p, st) {
    const t = st.t, { zR, ox, oy } = AC;
    // the refractor: from the slit, sweeping slowly across the southern sky
    const a = Math.PI / 2 + Math.sin(t * 0.25) * 0.5, el = 0.75 + Math.sin(t * 0.17) * 0.12;
    const bx = ox, by = oy + 6, bz = zR + 10, L = 17, tx = bx + Math.cos(a) * Math.cos(el) * L, ty = by + Math.sin(a) * Math.cos(el) * L, tz = bz + Math.sin(el) * L;
    p.cap(bx, by, bz, tx, ty, tz, 1.7, BRASS, { r1: 2.1, spec: true, butt: true, db: 40 });
    p.cap(tx, ty, tz, tx + Math.cos(a) * 0.6, ty + Math.sin(a) * 0.6, tz + 0.5, 2.2, BRASSDK, { butt: true, db: 41 });
    p.cap(bx + (tx - bx) * 0.3, by + (ty - by) * 0.3, bz + (tz - bz) * 0.3 + 2.4, bx + (tx - bx) * 0.55, by + (ty - by) * 0.55, bz + (tz - bz) * 0.55 + 2.4, 0.6, BRASS, { db: 42 });
    // the orrery: the sun and its planets on their arms
    const cx = 24, cy = 50, cz = zR + 8;
    p.ball(cx, cy, cz, 1.6, "#ffd060", { emit: true, spec: true });
    p.glow(cx, cy, cz, 5, "#ffc040", 0.45);
    for (let i = 0; i < 3; i++) { const r = 3.5 + i * 2.2, w = t * (1.2 - i * 0.3) + i * 2, px = cx + Math.cos(w) * r, py = cy + Math.sin(w) * r; p.seg(cx, cy, cz - 0.6, px, py, cz - 0.6, BRASSDK, 0.25); p.ball(px, py, cz - 0.4, 0.7 + i * 0.2, ["#8ab0d8", "#c86a40", "#d8c890"][i], { spec: true, ol: false }); }
    for (const x of [27, 69]) lampGlow(p, x, AC.y1 + 16, 14, t);
    p.glow(48, AC.y1 + 0.5, 6, 9, "#ffc060", 0.3);
    damage(p, st, [slopeHole(24, 90, 26, 14, 14, 0.5, 5), slopeHole(72, 90, 26, 14, 14, 0.5, 5)]);
  }
  OB.building("academy", { h: 55, body: bodyOf(acYard, acParts), live: acLive, hit: 24, cons: cons([8, 32, 88, 90, 36]) });

  // ================================================================== Engineering Works (3x3)
  // A brick workshop under an owner-slated roof with a glazed ridge lantern; on its front the great brass gear train
  // that drives the shop (turning), a roller door, racks of aether jars on the roof; at the front-right a Tesla coil
  // on its riveted dynamo house with hazard stripes, arcing while it works; a clockwork spider prototype hangs from
  // a hoist in the yard. live: the gears, the coil's sparks, the spider swaying, smoke.
  const WK = { x0: 6, x1: 64, y0: 26, y1: 78, zW: 30, zR: 40, cx: 80, cy: 86 };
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
    block(p, 20, 42, 50, 54, zR, zR + 4, "#a8d0d8", { hard: true, cols: { t: "#c0e4ec" }, decor: { f: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 3) c.fillRect(x - 0.2, 0, 0.4, h); } } });
    p.gable(19, 41, 51, 55, zR + 4, 3.5, "#b8dce4", { endCol: IRONDK, decor: (c, w, h) => { c.fillStyle = IRONDK; for (let x = 0; x <= w; x += 3) c.fillRect(x - 0.2, 0, 0.4, h); c.fillStyle = "rgba(255,255,255,.3)"; c.fillRect(0, 0, w, h * 0.4); } });
    for (let i = 0; i < 5; i++) { const x = 24 + i * 5; p.vcyl(x, y1 - 7, zW + 2, zW + 7, 1.6, "#7ff0e0", { emit: true, top: BRASS, spec: true, ol: "#2a3a3a" }); }
    layer(p);
    // the boiler shed behind the coil: brick under a riveted iron roof, a copper boiler's dome through it
    const sp = rect(68, 34, 92, 64);
    walls(p, sp, 0, 16, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], soot: true, quoins: false }); if (i === 2) winRow(ctx, w, 4, 6, 3, pass, { m: 2, square: true }); }, { mat: brick, ao: 0.4 });
    layer(p);
    roof(p, sp, 6, 16, 22, IRON, null, { mat: ironM, topCol: IRONDK });
    p.vcyl(80, 46, 22, 25, 4, COP, { top: false, mat: copM }); p.dome(80, 46, 25, 4, 3, COP, { spec: true });
    pipe(p, [[80, 50, 24], [80, 66, 24], [80, 74, 16]], 1, COP);
    layer(p);
    // the Tesla coil on its dynamo house
    block(p, cx - 13, cy - 12, cx + 13, cy + 8, 0, 14, IRON, { mat: ironM, bevel: true, decor: { f: (ctx, w, h, pass) => {
      if (pass) return;
      DECO.rivets(ctx, 1, 1, w - 1, 2.4); DECO.rivets(ctx, 1, h - 3.5, w - 1, 2.4);
      for (let x = 0; x < w; x += 3) { ctx.fillStyle = (x / 3) % 2 ? "#1a1a1a" : "#e8c030"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 3, h); ctx.lineTo(x + 4.5, h - 2.4); ctx.lineTo(x + 1.5, h - 2.4); ctx.fill(); }
      for (const gx of [w * 0.3, w * 0.7]) { ctx.fillStyle = BRASS; ctx.beginPath(); ctx.arc(gx, 6.5, 2.4, 0, TAU); ctx.fill(); ctx.fillStyle = "#f4ecd8"; ctx.beginPath(); ctx.arc(gx, 6.5, 1.8, 0, TAU); ctx.fill(); ctx.strokeStyle = "#1a1410"; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(gx, 6.5); ctx.lineTo(gx + 1.2, 5.6); ctx.stroke(); }
    } } });
    p.vcyl(cx, cy - 2, 14, 17, 5.5, "#2a2a2e", { top: "#3a3a40" });
    p.vcyl(cx, cy - 2, 17, 50, 4.4, COP, { r1: 3.4, mat: copM, spec: true, top: false, decor: (ctx, at) => { for (let z = 18; z < 50; z += 0.9) for (let a = -1.4; a <= 1.45; a += 0.5) at(a, z, (c) => { c.fillStyle = "rgba(60,24,8,.45)"; c.fillRect(-1.6, 0, 3.2, 0.3); }); } });
    p.ell(cx, cy - 2, 52, 7, 7, 2.6, BRASS, { spec: true });
    p.ball(cx, cy - 2, 55, 1.3, "#e8f4ff", { spec: true });
    // the spider prototype's hoist
    for (const x of [6, 30]) p.cap(x, 100, 0, x, 100, 26, 0.8, IRONDK);
    p.cap(5, 100, 26, 31, 100, 26, 1, IRONDK);
    crate(p, 40, 106, 3); barrel(p, 46, 112); coal(p, 86, 110, 5);
  }
  function wkLive(p, st) {
    const col = st.col, t = st.t, wk = work(st), { y1, cx, cy } = WK, sp = wk ? 1.4 : 0.35;
    // the gear train on the front, meshing
    gearAt(p, 16, y1 + 1.2, 14, 12.5, 22, t * sp, BRASS, { spokes: 6, db: 2 });
    gearAt(p, 31, y1 + 1.4, 21, 5.4, 10, -t * sp * 2.3 + 0.16, BRASS, { spokes: 4, db: 2.2 });
    gearAt(p, 30.5, y1 + 1.4, 8, 4, 8, -t * sp * 3.1, "#b88a40", { spokes: 0, db: 2.2 });
    // the spider prototype swinging on its chain
    const sw = Math.sin(t * 0.9) * 1.6, sx = 18 + sw, sz = 13;
    p.seg(18, 100, 26, sx, 100, sz + 3.5, "#2a2a2e", 0.35);
    p.ell(sx, 100, sz, 4.2, 3.4, 2.6, BRASS, { spec: true });
    p.ball(sx + 3.6, 100, sz + 0.5, 1.6, BRASSDK, { spec: true });
    p.ball(sx + 4.8, 100.8, sz + 0.8, 0.5, col, { emit: true, ol: false });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const lx = sx - 2.6 + i * 1.8, k = Math.sin(t * 2 + i) * 0.6; p.chain([[lx, 100 + s * 2.6, sz], [lx + 0.6, 100 + s * 5, sz + 1.5], [lx + 0.8 + k, 100 + s * 6.2, sz - 4]], 0.45, 0.3, IRONDK); }
    // the coil: sparks and arcs while it works, a crackle at the top now and then otherwise
    const tz = 52, on = wk || (t * 1.3) % 3 < 0.25;
    if (on) {
      const R = OB.rng(Math.floor(t * 14));
      for (let k = 0; k < (wk ? 3 : 1); k++) {
        const a = R() * TAU, len = 8 + R() * 8, pts = [[cx, cy - 2, tz]];
        for (let j = 1; j <= 5; j++) { const u = j / 5; pts.push([cx + Math.cos(a) * len * u + (R() - 0.5) * 2.4, cy - 2 + Math.sin(a) * len * u * 0.8 + (R() - 0.5) * 2.4, tz + (R() - 0.3) * 4 * u - u * u * 6]); }
        for (let j = 0; j < 5; j++) p.seg(...pts[j], ...pts[j + 1], "#e8f4ff", 0.5, { emit: true });
      }
      p.glow(cx, cy - 2, tz, 12, "#a8d8ff", wk ? 0.65 : 0.4);
    }
    p.emit("smoke", 56, 28, 65, wk ? 1 : 0.45);
    if (wk) p.emit("spark", 15, y1 + 2, 4, 0.5);
    damage(p, st, [slopeHole(46, 78, 30, 11, 10, 0.5, 6)]);
  }
  OB.building("works", { h: 55, body: bodyOf(wkYard, wkParts), live: wkLive, hit: 24, cons: cons([6, 26, 92, 96, 30]) });

  // ================================================================== Steam Foundry and Heavy Foundry (4x4)
  // A casting hall of brick under a sawtooth roof: slate in the owner's colour, each tooth's glazing turned to the
  // light (so it shows from the south), ventilator cowls on the ridges; three banded stacks behind; at the west end
  // the riveted iron cupola furnace with its charging bridge, the tap and a ladle of molten iron; on the south face a
  // great arched furnace door glowing, banners, gauges. The Steam Foundry's east bay is an iron-ribbed barrel-vault
  // hangar with a glazed fan over its roller shutter and rails running in; the Heavy Foundry's is an armour-plated
  // bay in the owner's colour with hazard-striped doors under a lattice gantry crane carrying a hull plate, and a
  // fourth, taller stack. live: the furnace's glow and sparks, the pour, smoke, the crane.
  const FD = { x0: 34, x1: 92, y0: 54, y1: 128, zW: 32, rise: 10, fx: 19, fy: 98, fz: 58 };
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
      for (const x of [5, w - 11]) DECO.win(ctx, x, 6, 6, 18, pass);
      if (pass === 0) {
        DECO.banner(ctx, 13, 4, 4, 15, col); DECO.banner(ctx, w - 17, 4, 4, 15, col);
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
    sawtooth(p, col, x0, x1, y0, y1, 4, zW, rise);
    // gauges and a pipe along the front
    pipe(p, [[x0 + 2, y1 + 1, zW - 4], [x1 - 2, y1 + 1, zW - 4]], 0.7, COP);
    gauge(p, x0 + 20, y1 + 1.6, 14, 1.4); gauge(p, x1 - 20, y1 + 1.6, 14, 1.4);
    layer(p);
    // the cupola furnace and its charging bridge
    p.vcyl(fx, fy, 0, 8, 13, BRICK, { mat: brick, top: STONED });
    p.vcyl(fx, fy, 8, fz, 10.5, IRON, { r1: 9.5, mat: ironM, spec: true, top: false, decor: (ctx, at) => { for (let z = 14; z < fz; z += 8) for (let a = -1.45; a <= 1.46; a += 0.2) at(a, z, (c) => { c.fillStyle = "#8a8a90"; c.fillRect(-0.3, -0.3, 0.6, 0.6); }); } });
    for (const z of [18, 34]) p.vcyl(fx, fy, z, z + 2, 10.3 - (z - 8) / (fz - 8) + 0.3, BRASS, { top: false, spec: true });
    p.vcyl(fx, fy, 26, 28.5, 10.2, col, { top: false, mat: ironT(col, 0.5) });
    p.cone(fx, fy, fz, fz + 6, 11.5, IRONDK, { r1: 4, mat: ironM });
    p.vcyl(fx, fy, fz + 6, fz + 9, 3.6, IRONDK, { top: "#0c0a09" });
    gauge(p, fx + 4, fy + 10.2, 22, 1.6);
    p.cap(fx + 8, fy, 44, x0, fy - 6, zW + 4, 1.6, IRON, { db: 2 });
    for (const dy of [-2.6, 2.6]) p.seg(fx + 8, fy + dy, 47.5, x0, fy - 6 + dy, zW + 7.5, "#2a2a2e", 0.5);
    // the tap spout, the ladle on its stand, coal and pig iron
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
    for (let k = 0; k < N; k++) {
      const a0 = Math.PI - k / N * Math.PI, a1 = Math.PI - (k + 1) / N * Math.PI, P0 = [cx + Math.cos(a0) * r, zw + Math.sin(a0) * r * 0.9], P1 = [cx + Math.cos(a1) * r, zw + Math.sin(a1) * r * 0.9];
      const glass = k === 3 || k === 4, w = y1 - y0, hh = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]);
      spoly(p, [[P0[0], y0, P0[1]], [P1[0], y0, P1[1]], [P1[0], y1, P1[1]], [P0[0], y1, P0[1]]], glass ? "#a8d0d8" : col, { mat: glass ? null : ironT(col, 0.5), cull: true, w, h: hh, frame: [[P0[0], y1, P0[1]], [0, -1, 0], [P1[0] - P0[0], 0, P1[1] - P0[1]]], decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = glass ? IRONDK : "rgba(20,20,24,.5)"; for (let y = 0; y <= w; y += glass ? 3 : 9.5) ctx.fillRect(y - 0.3, 0, 0.6, hh); if (glass) { ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(0, 0, w, hh * 0.4); } } });
    }
    layer(p);
    // the south end: a brick gable round the arch, the glazed fan and the roller shutter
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
    const gx0 = 93, gx1 = 127, gy0 = 52, gy1 = 142, gz = 40;
    for (const x of [gx0, gx1]) for (const y of [gy0, gy1]) {
      p.box(x, y, gz / 2, 1.2, 1.2, gz / 2, IRONDK, { hard: true, dp: [x, y + 1.2, 0] });
      for (let z = 0; z < gz - 4; z += 5) p.seg(x - 1.2, y + 1.3, z, x + 1.2, y + 1.3, z + 5, "#5a5a62", 0.35);
    }
    for (const x of [gx0, gx1]) { p.cap(x, gy0, gz, x, gy1, gz, 1.3, "#e8c030", { flat: true, db: 2 }); for (let y = gy0 + 4; y < gy1; y += 8) p.seg(x, y, gz - 1, x, y + 4, gz + 1, IRONDK, 0.35, { db: 3 }); }
  }
  function fdLive(p, st, heavy) {
    const col = st.col, t = st.t, wk = work(st), { fx, fy, fz, y1 } = FD;
    for (const x of [48, 63, 78]) p.emit("smoke", x, 46, 88, wk ? 1 : 0.5);
    if (heavy) p.emit("darksmoke", 110, 50, 96, wk ? 1 : 0.4);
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
      // the crane bridge running along the gantry with a hull plate on its hook
      const by = 97 + Math.sin(t * 0.3) * 36, gz = 40;
      p.cap(93, by, gz + 2, 127, by, gz + 2, 1.5, "#e8c030", { flat: true, db: 4 });
      p.box(110 + Math.sin(t * 0.5) * 8, by, gz + 3.5, 3, 2.6, 1.6, IRONDK, { db: 5 });
      const hx = 110 + Math.sin(t * 0.5) * 8, hz = 26 + Math.sin(t * 0.7) * 2;
      for (const dx of [-1, 1]) p.seg(hx + dx, by, gz + 2, hx + dx * 3, by, hz + 2.5, "#2a2a2e", 0.35, { db: 5 });
      p.box(hx, by, hz, 7, 3, 1.4, col, { mat: ironT(col, 0.5), bevel: true, db: 6, decor: { t: (c, w, h) => DECO.rivets(c, 1, 1, w - 1, 2) } });
    } else {
      p.glow(109, 132.5, 14, 9, "#ffb060", wk ? 0.35 : 0.15);
    }
    damage(p, st, [flatHole(56, 76, 30, 6), flatHole(80, 104, 30, 6)]);
  }
  OB.building("foundry", { h: 70, body: bodyOf(fdYard, (p, st) => { fdParts(p, st, false); hangar(p, st); }), live: (p, st) => fdLive(p, st, false), hit: 30, cons: cons([10, 54, 124, 132, 30]) });
  OB.building("heavyfoundry", { h: 75, body: bodyOf(fdYard, (p, st) => { fdParts(p, st, true); heavyBay(p, st); }), live: (p, st) => fdLive(p, st, true), hit: 30, cons: cons([10, 54, 124, 134, 30]) });

  // ================================================================== Marksman Lodge (3x3)
  // A hunting lodge: a brick ground floor and a timber-framed storey under a steep slate roof in the owner's colour,
  // a chimney, antlers over the door, a weathercock on the ridge; a lattice lookout with a verdigris cap and a brass
  // rangefinder at the back-right; a firing gallery under an iron pent roof with bunting in the owner's colour and
  // marksmen at the rail; the lawn in front with targets running on a clockwork carriage rail. live: the targets
  // sliding, a marksman's shot now and then, the weathercock, smoke.
  const LG = { x0: 8, x1: 56, y0: 34, y1: 78, zB: 13, zW: 25, rise: 17 };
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
      DECO.win(ctx, 5, 2.5, 9, 7, pass); DECO.win(ctx, w - 14, 2.5, 9, 7, pass, { square: true });
      if (pass === 0) { ctx.fillStyle = "#4a2e18"; ctx.fillRect(w / 2 - 3, h - 10, 6, 10); ctx.fillStyle = "#2a1a0c"; for (let x = -2; x <= 2; x += 2) ctx.fillRect(w / 2 + x - 0.2, h - 10, 0.4, 10); ctx.fillStyle = BRASS; ctx.fillRect(w / 2 + 1.6, h - 5, 0.8, 0.8); }
    }, { mat: brick, ao: 0.4 });
    walls(p, rect(x0, y0, x1, y1), zB, zW, "#e8dcc0", (ctx, w, h, i, pass) => {
      if (pass === 0) {
        ctx.fillStyle = "#4a3020";
        ctx.fillRect(0, 0, w, 1.2); ctx.fillRect(0, h - 1.2, w, 1.2);
        for (let x = 0; x <= w; x += 8) ctx.fillRect(x - 0.6, 0, 1.2, h);
        for (let x = 0; x + 8 <= w; x += 16) { ctx.save(); ctx.lineWidth = 1; ctx.strokeStyle = "#4a3020"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 8, 0); ctx.moveTo(x + 16, h); ctx.lineTo(x + 8, 0); ctx.stroke(); ctx.restore(); }
      }
      if (i === 2) for (const x of [12.5, w - 18.5]) DECO.win(ctx, x, 2.5, 6, 6.5, pass);
    }, { mat: { name: "ashlar", a: 0.25 } });
    layer(p);
    // the steep roof, ridge along x, a dormer
    p.gable(x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5, zW, rise, col, { mat: slate(col), endCol: "#e8dcc0", endMat: "planks" });
    block(p, 28, y1 - 9, 36, y1 - 4.5, zW + 4, zW + 10.5, "#e8dcc0", { decor: { f: (ctx, w, h, pass) => DECO.win(ctx, 1.4, 1.2, w - 2.8, h - 2, pass) } });
    p.gable(27, y1 - 10, 37, y1 - 3.6, zW + 10.5, 3.6, col, { alongY: true, mat: slate(col), endCol: "#e8dcc0" });
    // antlers over the door
    p.at(32, y1 + 0.3, zB - 1.5, (ctx) => { ctx.scale(1, C); ctx.strokeStyle = "#e8dcb8"; ctx.lineWidth = 0.7; ctx.lineCap = "round"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 3, -1, s * 4.5, -4.5); ctx.moveTo(s * 2, -0.8); ctx.lineTo(s * 2.6, -3.4); ctx.moveTo(s * 3.6, -2.6); ctx.lineTo(s * 5, -3.2); ctx.stroke(); } ctx.fillStyle = "#6a4a2c"; ctx.beginPath(); ctx.arc(0, 0.6, 1.2, 0, TAU); ctx.fill(); });
    layer(p);
    // the lookout at the back-right: four lattice legs, a deck, a verdigris cap, the rangefinder
    const lx = 78, ly = 34, lz = 32;
    for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) p.cap(lx + dx * 1.3, ly + dy * 1.3, 0, lx + dx, ly + dy, lz, 0.8, "#6a4c2c");
    for (const z of [10, 21]) { p.seg(lx - 6.3, ly + 6.3, z, lx + 6.3, ly + 6.3, z + 8, "#4a3420", 0.5); p.seg(lx + 6.3, ly + 6.3, z, lx - 6.3, ly + 6.3, z + 8, "#4a3420", 0.5); }
    p.box(lx, ly, lz + 0.6, 6.5, 6.5, 0.6, "#8a6a3e", { mat: "planks" });
    for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) p.cap(lx + dx, ly + dy, lz + 1, lx + dx, ly + dy, lz + 7, 0.4, "#4a3420");
    p.seg(lx - 6, ly + 6, lz + 3.5, lx + 6, ly + 6, lz + 3.5, "#4a3420", 0.5);
    p.cone(lx, ly, lz + 7, lz + 14, 8.5, VERD, { mat: { name: "copper", tint: VERD, ta: 0.5 } });
    p.cap(lx - 7, ly + 2, lz + 4, lx + 7, ly + 2, lz + 4, 0.9, BRASS, { spec: true });
    for (const s of [-1, 1]) p.ball(lx + s * 7.4, ly + 2, lz + 4, 1.3, "#a8d8f0", { spec: true });
    layer(p);
    // the firing gallery: a back wall, posts, the pent roof in the owner's colour, bunting
    const gx0 = 60, gx1 = 92, gy0 = 50, gy1 = 80;
    face(p, gx0, gx1, gy0 + 2, 0, 15, BRICK, (ctx, w, h, pass) => { if (!pass) dress(ctx, w, h, { courses: [], quoins: false }); }, { mat: brick });
    p.box((gx0 + gx1) / 2, gy0 + 12, 4, (gx1 - gx0) / 2 - 1, 1.2, 4, "#6a4c2c", { mat: "planks", cols: { t: "#8a6a3e" } });
    for (const x of [gx0 + 1, (gx0 + gx1) / 2, gx1 - 1]) p.cap(x, gy1 - 1, 0, x, gy1 - 1, 15, 0.7, "#4a3420");
    layer(p);
    spoly(p, [[gx0 - 1, gy0, 21], [gx1 + 1, gy0, 21], [gx1 + 1, gy1 + 2, 15], [gx0 - 1, gy1 + 2, 15]], col, { mat: ironT(col, 0.5), w: gx1 - gx0 + 2, h: 33, frame: [[gx0 - 1, gy0, 21], [1, 0, 0], [0, gy1 + 2 - gy0, -6]], decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = "rgba(0,0,0,.3)"; for (let x = 0; x < gx1 - gx0 + 2; x += 3) ctx.fillRect(x, 0, 0.5, 33); } });
    for (let i = 0; i < 8; i++) { const x = gx0 + 2 + i * 4; p.poly([[x, gy1 + 2, 14.6], [x + 3.6, gy1 + 2, 14.6], [x + 1.8, gy1 + 2, 11.6]], i % 2 ? col : "#e8dcc0", { ol: "rgba(40,30,20,.5)", lw: 0.3 }); }
    // the target rail and the lamp
    p.cap(10, 112, 1, 86, 112, 1, 0.6, "#8a8a90", { spec: true });
    lamp(p, 6, 82, 13);
  }
  function lgLive(p, st) {
    const col = st.col, t = st.t, { x1, zW, rise } = LG;
    // the marksmen at the rail, one firing now and then
    for (let i = 0; i < 3; i++) {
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
    // the weathercock on the ridge
    const wa = Math.sin(t * 0.3) * 1.2 + 0.4, rx = x1 - 6, ry = LG.y0 + (LG.y1 - LG.y0) / 2, rz = zW + rise;
    p.cap(rx, ry, rz, rx, ry, rz + 5, 0.3, BRASS);
    p.cap(rx - Math.cos(wa) * 2.6, ry - Math.sin(wa) * 2.6, rz + 5, rx + Math.cos(wa) * 2.6, ry + Math.sin(wa) * 2.6, rz + 5, 0.45, BRASS, { spec: true });
    p.ball(rx + Math.cos(wa) * 2.2, ry + Math.sin(wa) * 2.2, rz + 5.8, 0.9, BRASSLT, { spec: true });
    p.emit("smoke", 18, LG.y0 + 6, zW + rise + 9, 0.35);
    lampGlow(p, 6, 82, 13, t);
    damage(p, st, [slopeHole(30, LG.y1 + 1.5, zW, 23, rise, 0.4, 6)]);
  }
  OB.building("lodge", { h: 50, body: bodyOf(lgYard, lgParts), live: lgLive, hit: 22, cons: cons([8, 34, 92, 80, 25]) });

  // ================================================================== Observation Tower (2x2)
  // A low round lookout of dressed stone on a fieldstone plinth, girdled in the owner's colour, with a brass-railed
  // deck; the point of it is the great brass telescope on its pivot, sweeping the country, and the little keeper's
  // hut with its chimney behind. live: the telescope sweeping, its lens glinting, the hut's smoke.
  const WT = { cx: 30, cy: 48, r: 15, top: 24 };
  function wtGround(p) {
    const { cx, cy } = WT;
    p.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [32 + Math.cos(a) * 30.5, 42 + Math.sin(a) * 38, 0.1]; }), "#86807a", { mat: { name: "cobbles", scale: 0.85 }, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: 64, h: 84, ol: "rgba(40,36,30,.5)" });
    void cx; void cy;
  }
  function wtParts(p, st) {
    const col = st.col, { cx, cy, r, top } = WT;
    // the keeper's hut at the back-right
    walls(p, rect(42, 14, 60, 32), 0, 10, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], quoins: false }); if (i === 2) DECO.win(ctx, w / 2 - 2.5, 2.5, 5, 5, pass); }, { mat: brick });
    layer(p);
    p.gable(41, 13, 61, 33, 10, 7, col, { mat: slate(col), endCol: BRICK });
    stack(p, 56, 18, 10, 24, 1.6, { band: 6, first: 5 });
    layer(p);
    p.vcyl(cx, cy, 0, 4, r + 5, STONED, { r1: r + 3, mat: fstone, top: "#a09888", matTop: ashlar });
    p.vcyl(cx, cy, 4, top, r, STONE, { r1: r - 0.6, mat: ashlar, top: false, ao: 0.35, decor: (ctx, at, pass) => {
      if (pass) return;
      at(0.15, top - 4, (c) => { c.fillStyle = STONED; c.beginPath(); c.moveTo(-3.4, 16); c.lineTo(-3.4, 4); c.arc(0, 4, 3.4, Math.PI, 0); c.lineTo(3.4, 16); c.fill(); c.fillStyle = "#3a2416"; c.beginPath(); c.moveTo(-2.4, 16); c.lineTo(-2.4, 4.2); c.arc(0, 4.2, 2.4, Math.PI, 0); c.lineTo(2.4, 16); c.fill(); });
      for (const a of [-0.9, 0.9]) at(a, top - 6, (c) => { c.fillStyle = STONED; c.fillRect(-1.4, -0.5, 2.8, 6); c.fillStyle = "#140c08"; c.fillRect(-0.5, 0.3, 1, 4.6); });
    } });
    p.vcyl(cx, cy, top - 6.5, top - 4.5, r - 0.1, col, { top: false, mat: ironT(col, 0.5) });
    p.vcyl(cx, cy, top - 1, top, r + 1.5, STONED, { top: "#a8a090", mat: ashlar, topDecor: (c) => { c.fillStyle = BRASSDK; c.beginPath(); c.arc(0, 0, 6.5, 0, TAU); c.arc(0, 0, 5.4, 0, TAU, true); c.fill(); } });
    layer(p);
    // the brass railing round the deck
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; p.cap(cx + Math.cos(a) * (r + 0.6), cy + Math.sin(a) * (r + 0.6), top, cx + Math.cos(a) * (r + 0.6), cy + Math.sin(a) * (r + 0.6), top + 4, 0.3, BRASS, { ol: false }); }
    for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, b = (i + 1) / 32 * TAU; p.cap(cx + Math.cos(a) * (r + 0.6), cy + Math.sin(a) * (r + 0.6), top + 4, cx + Math.cos(b) * (r + 0.6), cy + Math.sin(b) * (r + 0.6), top + 4, 0.35, BRASS, { ol: false, spec: true }); }
    // the telescope's pivot column
    p.vcyl(cx, cy, top, top + 3, 4.2, IRONDK, { top: IRON });
    p.cap(cx, cy, top + 3, cx, cy, top + 9, 1.6, BRASS, { spec: true });
    sandbags(p, 6, 74, 3, 2); crate(p, 54, 70, 2.6);
  }
  function wtLive(p, st) {
    const col = st.col, t = st.t, { cx, cy, top } = WT;
    const a = t * 0.18 + Math.sin(t * 0.5) * 0.6, el = 0.22 + Math.sin(t * 0.31) * 0.08, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(el), se = Math.sin(el);
    const pz = top + 10, F = 19, B = 12;
    const px = (u) => [cx + ca * ce * u, cy + sa * ce * u, pz + se * u];
    p.cap(cx - sa * 2.4, cy + ca * 2.4, top + 9, cx + sa * 2.4, cy - ca * 2.4, top + 9, 0.6, BRASSDK, { db: 10 });
    const [bx, by, bz] = px(-B), [fx, fy, fz] = px(F), [mx, my, mz] = px(F * 0.4);
    p.cap(bx, by, bz, fx, fy, fz, 3, BRASS, { r1: 4, spec: true, butt: true, db: 11 });
    for (const u of [-B + 1.5, 2, F - 1.5]) { const [x, y, z] = px(u); const [x2, y2, z2] = px(u + 1); p.cap(x, y, z, x2, y2, z2, 3.2 + (u + B) / (F + B) * 1.1, u > 0 ? col : BRASSDK, { butt: true, db: 12 }); }
    const [ex, ey, ez] = px(F + 0.6);
    p.ball(ex, ey, ez, 3.3, "#a8d8f0", { spec: true, db: 13, emit: true, ol: BRASSDK });
    p.glow(ex, ey, ez, 5, "#c8f0ff", 0.25 + 0.25 * Math.max(0, Math.sin(a * 2 + t)), { db: 14 });
    p.cap(mx, my, mz + 2.8, mx + ca * 5, my + sa * 5, mz + 3.2, 0.8, BRASS, { db: 13 });              // the finder scope
    const [ix, iy, iz] = px(-B - 1); p.cap(bx, by, bz, ix, iy, iz, 0.9, "#2a2a2e", { db: 12 });       // the eyepiece
    fig(p, cx - 6, cy - 4, "#3a3a44", { z: top, s: 0.9, hat: col });
    p.emit("smoke", 56, 18, 27, 0.3);
    damage(p, st, [flatHole(cx - 6, cy + 4, top + 0.3, 4)]);
  }
  OB.building("watchtower", { h: 45, body: bodyOf(wtGround, wtParts), live: wtLive, hit: 20, cons: cons([12, 30, 50, 64, 24]) });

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
    const { cx, r } = vaultY(p, col, x0, x1, y0, y1, zw, k);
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
    for (const x of [x0 + 4.5, x1 - 4.5]) { p.cone(x, y1 + 1, 24, 30, 1.8, VERD); p.ball(x, y1 + 1, 30.5, 0.7, BRASS); }
    layer(p);
    // the mooring mast: four lattice legs tapering to the mooring head, the winch at its foot
    const L = [[-7, -7], [7, -7], [-7, 7], [7, 7]];
    for (const [dx, dy] of L) p.cap(mx + dx, my + dy, 0, mx + dx * 0.25, my + dy * 0.25, mz, 0.7, IRONDK);
    for (let z = 6; z < mz - 4; z += 8) { const f = 1 - z / mz * 0.75, g = 1 - (z + 8) / mz * 0.75; p.seg(mx - 7 * f, my + 7 * f, z, mx + 7 * g, my + 7 * g, z + 8, "#4a4a50", 0.4); p.seg(mx + 7 * f, my + 7 * f, z, mx - 7 * g, my + 7 * g, z + 8, "#4a4a50", 0.4); p.seg(mx - 7 * f, my + 7 * f, z, mx + 7 * f, my + 7 * f, z, "#4a4a50", 0.4); }
    p.vcyl(mx, my, mz, mz + 3, 2.6, BRASS, { top: BRASSLT, spec: true });
    p.cone(mx, my, mz + 3, mz + 6, 1.6, IRONDK);
    block(p, mx - 4, my + 9, mx + 4, my + 14, 0, 4, IRON, { mat: ironM });
    gearAt(p, mx, my + 14.2, 5, 3.2, 10, 0.2, BRASS, { spokes: 4 });
    // the hydrogen tanks and the office
    for (const [x, y] of [[100, 140], [110, 142], [120, 140]]) { tank(p, x, y, 0, 13, 4, IRONDK, { dome: 2.5, bands: 1 }); gauge(p, x, y + 4.2, 8, 1.1); }
    pipe(p, [[100, 136, 10], [120, 136, 10], [120, 128, 10], [110, 128, 3]], 0.7, COP);
    walls(p, rect(94, 104, 124, 124), 0, 12, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [], quoins: false }); if (i === 2) { DECO.win(ctx, 4, 3, 6, 6, pass); DECO.win(ctx, w - 10, 3, 6, 6, pass); } }, { mat: brick });
    layer(p);
    roof(p, rect(94, 104, 124, 124), 5, 12, 18, col, null, { mat: slate(col), topCol: "#7a7c80" });
    for (const x of [14, 82]) lamp(p, x, 128, 14);
  }
  function adLive(p, st) {
    const col = st.col, t = st.t, { mx, my, mz } = AD;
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
    for (const x of [14, 82]) lampGlow(p, x, 128, 14, t);
    p.glow(48, 122.5, 10, 18, "#ffc070", work(st) ? 0.3 : 0.12);
    damage(p, st, [flatHole(30, 80, 30, 7), flatHole(64, 60, 30, 6)]);
  }
  OB.building("aerodrome", { h: 60, body: bodyOf(adYard, adParts), live: adLive, hit: 28, cons: cons([8, 30, 88, 122, 30]) });

  // ================================================================== Airship Dock (3x3)
  // A gasholder in its lattice guide frame at the back-left, a brick office under owner slate at the back-right,
  // and between two lattice gantries with a walkway truss an airship in its cradle, the stern half skinned in
  // silver doped canvas with the owner's band, the bow still bare girders; the gas main with red valve wheels runs
  // along the front. live: the travelling crane, a welder's sparks on the frame, lamps.
  const DK = { hx: 48, hy: 78, hz: 24, rx: 38, ry: 14, rz: 13 };
  function dkYard(p, st) { yard(p, st, { drains: [[86, 118]] }); }
  function dkParts(p, st) {
    const col = st.col, { hx, hy, hz, rx, ry, rz } = DK;
    // the gasholder and its guide frame
    const gx = 22, gy = 30, gr = 13;
    p.vcyl(gx, gy, 0, 20, gr, "#5a6064", { mat: ironM, top: false, ao: 0.3, decor: (ctx, at) => { for (const z of [7, 14]) for (let a = -1.45; a <= 1.46; a += 0.15) at(a, z, (c) => { c.fillStyle = "rgba(0,0,0,.4)"; c.fillRect(-1, -0.3, 2, 0.6); }); } });
    p.dome(gx, gy, 20, gr, 4, "#6a7074", { mat: ironM });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, x = gx + Math.cos(a) * (gr + 2.5), y = gy + Math.sin(a) * (gr + 2.5); p.cap(x, y, 0, x, y, 30, 0.7, IRONDK, { dp: [x, y, 0] }); }
    for (const z of [15, 30]) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, b = (i + 1) / 6 * TAU + 0.3; p.seg(gx + Math.cos(a) * (gr + 2.5), gy + Math.sin(a) * (gr + 2.5), z, gx + Math.cos(b) * (gr + 2.5), gy + Math.sin(b) * (gr + 2.5), z, "#3a3a40", 0.6); }
    // the office
    const op = rect(56, 16, 90, 40);
    walls(p, op, 0, 14, BRICK, (ctx, w, h, i, pass) => { if (pass === 0) dress(ctx, w, h, { courses: [] }); if (i === 2) winRow(ctx, w, 3, 6.5, 3, pass, { m: 3 }); }, { mat: brick });
    layer(p);
    roof(p, op, 6, 14, 22, col, null, { mat: slate(col), topCol: "#7a7c80" });
    stack(p, 84, 20, 22, 34, 1.8, { band: 6, first: 4 });
    layer(p);
    // the gantries along the slip, the walkway truss between their heads
    const gz = 40;
    for (const x of [6, 90]) {
      for (const y of [50, 108]) { p.box(x, y, gz / 2, 1.3, 1.3, gz / 2, IRONDK, { hard: true, dp: [x, y + 1.3, 0] }); for (let z = 0; z < gz - 5; z += 5) p.seg(x - 1.3, y + 1.4, z, x + 1.3, y + 1.4, z + 5, "#5a5a62", 0.35); }
      p.cap(x, 50, gz, x, 108, gz, 1.2, "#4a4a52", { flat: true });
      for (let y = 53; y < 106; y += 7) p.seg(x, y, gz - 1, x, y + 3.5, gz + 1, "#2a2a2e", 0.35);
    }
    // the cradle's timber trestles, then the airship
    for (const x of [hx - 22, hx - 6, hx + 10, hx + 24]) { block(p, x - 2, hy - 8, x + 2, hy + 8, 0, hz - rz * 0.8, "#8a6a3e", { mat: "planks" }); }
    layer(p);
    // the skinned stern (east), silver with the owner's band; the bare bow: ring frames and stringers
    p.ell(hx, hy, hz, rx, ry, rz, "#c8ccd0", { clip: [0, -2, rx + 1], mat: { name: "canvas", a: 0.4 }, spec: true });
    p.band(hx, hy, hz, rx + 0.3, ry + 0.3, rz + 0.3, 0, 18, 23, col, { db: 1 });
    const ring = (x, th) => { const f = Math.sqrt(Math.max(0, 1 - (x / rx) ** 2)); return [hx + x, hy + Math.cos(th) * ry * f, hz + Math.sin(th) * rz * f]; };
    for (let x = -34; x < -1; x += 5) for (let k = 0; k < 14; k++) p.cap(...ring(x, k / 14 * TAU), ...ring(x, (k + 1) / 14 * TAU), 0.8, "#b8a080", { ol: "#3a2e20" });
    for (let k = 0; k < 10; k++) { const th = k / 10 * TAU; for (let x = -rx + 3; x < -1; x += 5) p.cap(...ring(x, th), ...ring(Math.min(-1, x + 5), th), 0.5, "#a89070", { ol: "#3a2e20" }); }
    p.cap(hx - 2, hy - ry - 1, hz, hx - 2, hy + ry + 1, hz, 0.6, IRONDK);
    p.cap(hx - rx + 1, hy, hz, hx - rx - 3, hy, hz, 0.8, BRASS, { spec: true });
    // the gas main along the front with its valves
    pipe(p, [[gx, gy + gr, 3], [gx, 104, 3], [86, 104, 3]], 1.2, COP);
    for (const x of [30, 52, 74]) { p.cap(x, 104, 3, x, 104, 8, 0.6, BRASS); valve(p, x, 104, 8.5, 1.8); }
    gauge(p, 40, 105.4, 6, 1.4); gauge(p, 64, 105.4, 6, 1.4);
    for (const x of [8, 88]) lamp(p, x, 116, 13);
    barrel(p, 20, 114); crate(p, 64, 116, 2.6);
  }
  function dkLive(p, st) {
    const t = st.t, { hx, hy, hz } = DK, wk = work(st), gz = 40;
    // the travelling crane across the gantries, a girder on its hook
    const cy = 79 + Math.sin(t * 0.25) * 22, tx = 48 + Math.sin(t * 0.4) * 18;
    p.cap(6, cy, gz + 2, 90, cy, gz + 2, 1.4, "#e8c030", { flat: true, db: 4 });
    p.box(tx, cy, gz + 3.4, 2.6, 2.2, 1.4, IRONDK, { db: 5 });
    const hz2 = hz + 14 + Math.sin(t * 0.6) * 2;
    p.seg(tx, cy, gz + 2, tx, cy, hz2 + 1, "#2a2a2e", 0.35, { db: 5 });
    p.cap(tx - 7, cy, hz2, tx + 7, cy, hz2, 0.8, "#8a7a62", { db: 6 });
    // a welder at the bow frame
    if (wk || (t * 0.8) % 2 < 1) {
      const wx = hx - 12, wy = hy + 11, wz = hz - 2;
      p.glow(wx, wy, wz, 5, "#c8e8ff", 0.6 + 0.3 * Math.sin(t * 40));
      p.emit("spark", wx, wy, wz, wk ? 0.8 : 0.3);
    }
    for (const x of [8, 88]) lampGlow(p, x, 116, 13, t);
    p.emit("smoke", 84, 20, 37, 0.3);
    damage(p, st, [slopeHole(72, 40, 14, 6, 8, 0.5, 5)]);
  }
  OB.building("dock", { h: 55, body: bodyOf(dkYard, dkParts), live: dkLive, hit: 24, cons: cons([6, 16, 90, 108, 30]) });

  // ================================================================== Landship Slipway (4x4)
  // A long granite way between two lattice gantries, a brick erecting shop with its forge glowing along the back, a
  // bridge crane on the gantries, a donkey engine and a forge at the front corner; on the way the Landship grows as
  // it is built (variant "1".."5" from the production queue: tracks laid, ribs raised, the hull plated, the
  // superstructure on, the turret and stacks). live: the crane, sparks, the forge's glow.
  const SW = { sx0: 30, sx1: 98, sy0: 58, sy1: 154, cx: 64, ly0: 66, ly1: 146, hw: 19 };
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
    block(p, sx0, sy0, sx1, sy1, 0, 1.2, "#8a7a62", { mat: { name: "planks", rot: 90 } });
    for (const x of [sx0 - 3, sx1]) block(p, x, sy0, x + 3, sy1, 0, 2.2, STONED, { mat: ashlar });
    for (let y = ly0 + 4; y < ly1; y += 12) block(p, cx - 4, y, cx + 4, y + 3, 1.2, 3.4, "#6e4c2c", { mat: "planks" });
    layer(p);
    // the gantries
    const gz = 46;
    for (const x of [16, 112]) {
      for (const y of [58, 152]) { p.box(x, y, gz / 2, 1.5, 1.5, gz / 2, IRONDK, { hard: true, dp: [x, y + 1.5, 0] }); for (let z = 0; z < gz - 5; z += 5) p.seg(x - 1.5, y + 1.6, z, x + 1.5, y + 1.6, z + 5, "#5a5a62", 0.35); }
      p.cap(x, 58, gz, x, 152, gz, 1.4, "#4a4a52", { flat: true });
      for (let y = 61; y < 150; y += 7) p.seg(x, y, gz - 1.2, x, y + 3.5, gz + 1.2, "#2a2a2e", 0.35);
    }
    layer(p);
    // the landship, as far as it is built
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
      block(p, cx - hw + 5, ly0 + 14, cx + hw - 5, ly1 - 10, 18, 25, IRON, { mat: ironM, bevel: true, decor: { f: (c, w, h, pass) => { for (let x = 3; x < w - 3; x += 6) DECO.win(c, x, 2, 2.4, 2.4, pass, { square: true }); } } });
      p.box(cx, ly1 - 6, 13, hw - 2, 3, 5, "#3a3a40", { bevel: true });
    }
    layer(p);
    if (stage >= 5) {
      p.vcyl(cx, ly0 + 42, 25, 31, 9, col, { mat: ironT(col, 0.5), top: sh(col, -0.15), spec: true });
      p.cap(cx, ly0 + 51, 28, cx, ly1 + 6, 28, 1.8, "#2a2a2e", { spec: true });
      for (const s of [-1, 1]) stack(p, cx + s * 8, ly0 + 22, 25, 38, 2.4, { band: 5, first: 3, col: IRONDK, mat: ironM });
    }
    // the donkey engine and the forge at the front-left, a lamp
    tank(p, 14, 150, 0, 10, 3.6, IRON, { dome: 2 }); p.cap(14, 150, 12, 14, 150, 18, 0.7, IRONDK);
    block(p, 6, 156, 22, 164, 0, 5, BRICK, { mat: brick, cols: { t: "#3a2a20" } });
    for (const x of [114]) lamp(p, x, 160, 14);
  }
  function swLive(p, st) {
    const t = st.t, wk = work(st), { cx, ly0, ly1 } = SW, gz = 46, stage = swStage(st.e) || st.v || "";
    // the bridge crane, its trolley and a plate on the hook
    const by = 105 + Math.sin(t * 0.2) * 40, tx = cx + Math.sin(t * 0.35) * 26;
    p.cap(16, by, gz + 2.4, 112, by, gz + 2.4, 1.7, "#e8c030", { flat: true, db: 4 });
    p.box(tx, by, gz + 4, 3, 2.6, 1.6, IRONDK, { db: 5 });
    const hz = 34 + Math.sin(t * 0.5) * 3;
    p.seg(tx, by, gz + 2.4, tx, by, hz + 1, "#2a2a2e", 0.4, { db: 5 });
    p.box(tx, by, hz, 6, 2, 0.8, st.col, { mat: ironT(st.col, 0.5), db: 6 });
    // riveting sparks on the hull while it works
    if (wk && stage) { const R = OB.rng(Math.floor(t * 3)); const y = ly0 + 10 + R() * (ly1 - ly0 - 20); p.glow(cx - 15, y, 14, 4, "#fff0b0", 0.7); p.emit("spark", cx - 15, y, 14, 0.6); }
    p.glow(14, 160, 5, 6, "#ff9040", 0.4 + 0.15 * Math.sin(t * 6));
    p.emit("steam", 14, 150, 18.5, wk ? 0.8 : 0.3);
    p.emit("smoke", 104, 30, 69, wk ? 0.9 : 0.4);
    lampGlow(p, 114, 160, 14, t);
    p.glow(64, 50.5, 7, 12, "#ff9a40", wk ? 0.45 : 0.25);
    damage(p, st, [slopeHole(40, 50, 22, 7, 8, 0.5, 5), slopeHole(90, 50, 22, 7, 8, 0.5, 5)]);
  }
  OB.building("slipway", { h: 55, body: bodyOf(swYard, swParts), live: swLive, hit: 28, cons: cons([12, 26, 116, 154, 22]), variant: swStage });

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
  function mineLive(p, st) {
    const on = (st.t * 1.2) % 1 < 0.15;
    p.ball(19, 22, 1.8, 0.6, on ? "#ff3020" : "#5a1810", { emit: true, ol: false });
    if (on) p.glow(19, 22, 1.8, 4, "#ff3020", 0.6);
  }
  OB.building("mine", { h: 10, body: mineBody, live: mineLive, hit: 2 });
})();
