// Brass & Aether, building proposal (Concord, set B): Gatling Tower, Cannon Tower, Observation Tower, Landmine,
// Aerodrome, Airship Dock, Landship Slipway. Each is authored at its native footprint (size x 32 px) and scaled to s.
(() => {
  "use strict";
  const K = B2, { TAU, OUT } = K, CP = K.cp;
  const { quoinsV, bandRing, gear, flywheel, drum, valve, lampPost, heap, crate, barrel } = CP;
  const BRASS = "#c99a4a", BRASS_L = "#f0d08a", BRASS_D = "#6a4a1c", IRON = "#3e3a36", IRON_L = "#6a6660", IRON_D = "#1c1a18";

  // ---- the shot age the client hands to the art (R.setShotAge): chained so the original keeps working ----
  const RR = typeof R !== "undefined" ? R : null;
  if (RR && RR.setShotAge && !RR.setShotAge._cbHook) {
    const orig = RR.setShotAge, hook = (a) => { RR._cbShotAge = a; return orig(a); };
    hook._cbHook = true; RR.setShotAge = hook;
  }
  const shotAge = () => (RR && RR._cbShotAge != null ? RR._cbShotAge : 99);

  // =========================================== shared parts ===========================================
  // turret space: x forward along the facing f, y to its right, z up; mapped to the three-quarter view
  function TP(cx, cy, f) { const c = Math.cos(f), s = Math.sin(f); return (x, y, z) => [cx + c * x - s * y, cy + (s * x + c * y) * 0.62 - z]; }
  function quad(g, q, fill, lw = 0.7) { g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) g.lineTo(q[i][0], q[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = OUT; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); }
  // a box in turret space: the sides turned to the viewer, lit from the top-left, then the lid
  function rbox(g, P, f, x0, x1, y0, y1, z0, z1, col, o = {}) {
    const cf = Math.cos(f), sf = Math.sin(f);
    for (const [a, b, nx, ny] of [[[x1, y0], [x1, y1], cf, sf], [[x0, y1], [x0, y0], -cf, -sf], [[x1, y1], [x0, y1], -sf, cf], [[x0, y0], [x1, y0], sf, -cf]]) {
      if (ny <= 0.01) continue;
      quad(g, [P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)], K.shade(col, nx > 0 ? -0.18 - 0.32 * nx : -0.08 + 0.2 * -nx));
      if (o.rivets) { for (let i = 1; i < 4; i++) { const u = i / 4, p = P(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z1 - 0.9); K.circle(g, p[0], p[1], 0.38, o.rivets); } }
    }
    quad(g, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], K.shade(col, 0.2));
  }
  // a round bar along turret x (barrels, tubes); returns the screen point of its far end
  function rbar(g, P, x0, x1, y, z, r, col, dark = "#120e0a") {
    const a = P(x0, y, z), b = P(x1, y, z);
    K.line(g, a[0], a[1], b[0], b[1], dark, r * 2 + 0.9, "butt");
    K.line(g, a[0], a[1], b[0], b[1], col, r * 1.45, "butt");
    K.line(g, a[0], a[1] - r * 0.45, b[0], b[1] - r * 0.45, "rgba(255,248,225,.38)", Math.max(0.4, r * 0.42), "butt");
    return b;
  }
  // a lattice mast or gantry leg: two chords from (x, yb) tapering to the top, with K-bracing, lit on the left
  function lattice(g, x0b, x1b, yb, x0t, x1t, yt, n, col = "#2e2c2a", lw = 1.5) {
    const L = (u) => [x0b + (x0t - x0b) * u, yb + (yt - yb) * u], Rr = (u) => [x1b + (x1t - x1b) * u, yb + (yt - yb) * u];
    for (let i = 0; i < n; i++) {
      const a = L(i / n), b = Rr(i / n), c = L((i + 1) / n), d = Rr((i + 1) / n);
      K.line(g, a[0], a[1], d[0], d[1], col, lw * 0.55); K.line(g, b[0], b[1], c[0], c[1], col, lw * 0.55);
      K.line(g, c[0], c[1], d[0], d[1], col, lw * 0.6);
    }
    K.line(g, x0b, yb, x0t, yt, OUT, lw + 0.9); K.line(g, x1b, yb, x1t, yt, OUT, lw + 0.9);
    K.line(g, x0b, yb, x0t, yt, K.shade(col, 0.35), lw); K.line(g, x1b, yb, x1t, yt, K.shade(col, -0.1), lw);
    K.line(g, x0b - 0.3, yb, x0t - 0.3, yt, "rgba(255,240,210,.3)", 0.4);
  }
  // a horizontal lattice girder from x0 to x1, its top chord at y, depth h
  function girder(g, x0, x1, y, h, col = "#34312e", step = 6) {
    K.rrect(g, x0, y - 0.8, x1 - x0, 2.2, 0.5, K.shade(col, 0.15), OUT, 0.6);
    K.rrect(g, x0, y + h - 1.2, x1 - x0, 2.2, 0.5, K.shade(col, -0.1), OUT, 0.6);
    for (let x = x0; x < x1 - 0.1; x += step) { K.line(g, x, y + 1, Math.min(x1, x + step), y + h - 1, col, 0.8); K.line(g, x, y + 1, x, y + h - 1, col, 0.6); }
    K.line(g, x0 + 1, y - 0.4, x1 - 1, y - 0.4, "rgba(255,240,210,.35)", 0.5, "butt");
  }
  // a riveted iron cylinder band with brass rivets along its front
  function rivetRing(g, cx, y, r, n, c = "#e0c078") { for (let i = 0; i < n; i++) { const a = 0.12 + (Math.PI - 0.24) * i / (n - 1); K.circle(g, cx + Math.cos(a) * r, y + Math.sin(a) * r * 0.42, 0.42, c); } }
  // ammunition / shell rack: brass shells standing in a row
  function shells(g, x, y, n, r = 1.1, h = 4) { for (let i = 0; i < n; i++) { const sx = x + i * r * 2.2; K.cylinder(g, sx, y, r, h, "#c99a4a", { cap: "#7a7c80" }); K.cone(g, sx, y - h, r, r * 1.6, "#9a9ca4"); } }
  function cannonballs(g, x, y, r = 1.6) {
    const rows = [[3, 0], [2, 1], [1, 2]];
    for (const [n, k] of rows) for (let i = 0; i < n; i++) { const bx = x + (i + k * 0.5) * r * 2, by = y - k * r * 1.5; const gr = g.createRadialGradient(bx - r * 0.4, by - r * 0.4, 0, bx, by, r); gr.addColorStop(0, "#8a8a90"); gr.addColorStop(1, "#16161a"); K.circle(g, bx, by, r, gr, OUT, 0.4); }
  }
  // a muzzle flash: a star of fire pointing along `ang`
  function flash(g, x, y, ang, r, a = 1) {
    K.glow(g, x, y, r * 3, "#ffa040", 0.6 * a);
    const pts = [];
    for (let i = 0; i < 10; i++) { const q = ang + i / 10 * TAU, L = i === 0 ? r * 2.2 : i % 2 ? r * 0.34 : (i === 2 || i === 8 ? r * 1.1 : r * 0.7); pts.push([x + Math.cos(q) * L, y + Math.sin(q) * L * 0.8]); }
    K.poly(g, pts, `rgba(255,214,120,${0.95 * a})`);
    K.circle(g, x, y, r * 0.45, `rgba(255,250,225,${a})`);
  }
  // a little upright vertical boiler: riveted copper, dome, stack, gauge
  function vBoiler(g, x, y, r, h, o = {}) {
    K.cylinder(g, x, y, r, h, o.mat || "copper", { scale: 0.4, cap: "#8a5a30" });
    bandRing(g, x, y - h * 0.3, r + 0.05, "#3a3028"); bandRing(g, x, y - h * 0.72, r + 0.05, "#3a3028");
    K.dome(g, x - r * 0.2, y - h, r * 0.55, r * 0.6, "#c9a050");
    K.gauge(g, x - r * 0.35, y - h * 0.5, Math.max(0.9, r * 0.32));
  }
  // a little team pennant pole (cloth in anim)
  function mastHead(g, x, y, h) { K.flagpole(g, x, y, h); }
  // a brass telescope / tube in screen space from (x0,y0) to (x1,y1), widening toward the objective
  function tube(g, x0, y0, x1, y1, r0, r1) {
    const L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    K.poly(g, [[x0 + nx * r0, y0 + ny * r0], [x1 + nx * r1, y1 + ny * r1], [x1 - nx * r1, y1 - ny * r1], [x0 - nx * r0, y0 - ny * r0]], BRASS, OUT, 0.7);
    const up = ny < 0 ? 1 : -1;
    K.line(g, x0 + up * nx * r0 * 0.45, y0 + up * ny * r0 * 0.45, x1 + up * nx * r1 * 0.45, y1 + up * ny * r1 * 0.45, "rgba(255,244,210,.65)", Math.max(0.4, r1 * 0.35));
    K.line(g, x0 - up * nx * r0 * 0.5, y0 - up * ny * r0 * 0.5, x1 - up * nx * r1 * 0.5, y1 - up * ny * r1 * 0.5, "rgba(60,30,8,.55)", Math.max(0.4, r1 * 0.4));
  }


  // a private sprite cache for big moving parts (a dirigible that bobs): painted once at 2x, drawn with one drawImage
  const SPR = new Map();
  function sprite(key, k, x0, y0, w, h, draw) {
    let c = SPR.get(key + "|" + k);
    if (!c) { c = K.canvas(w * k * 2, h * k * 2); const g = c.getContext("2d"); g.scale(k * 2, k * 2); g.translate(-x0, -y0); g.lineJoin = "round"; draw(g); SPR.set(key + "|" + k, c); }
    return c;
  }
  // the machine taking shape in a hangar or a bay: a dark backlit silhouette finished from the floor up to p
  function craftSil(g, kind, cx, fy, sc, p, rim) {
    const shape = () => {
      g.beginPath();
      if (kind === "gyro") {
        g.ellipse(0, -9, 9, 4.5, 0, 0, TAU); g.rect(6, -10, 10, 2); g.rect(-1, -19, 2, 6); g.rect(-13, -20, 26, 1.4); g.fill();
        g.beginPath(); g.moveTo(-5, -4); g.lineTo(-7, 0); g.moveTo(5, -4); g.lineTo(7, 0); g.lineWidth = 1.2; g.stroke();
      } else if (kind === "dropship" || kind === "dreadnought" || kind === "balloon") {
        g.ellipse(0, -16, 17, 7, 0, 0, TAU); g.roundRect(-7, -9, 14, 5, 1.5); g.moveTo(-15, -16); g.lineTo(-21, -23); g.lineTo(-21, -9); g.fill();
        g.beginPath(); g.moveTo(-5, -9); g.lineTo(-8, -15); g.moveTo(5, -9); g.lineTo(8, -15); g.lineWidth = 0.7; g.stroke();
      } else { g.roundRect(-9, -12, 18, 12, 2); g.fill(); }
    };
    g.save(); g.translate(cx, fy); g.scale(sc, sc); g.lineCap = "round";
    g.fillStyle = g.strokeStyle = "rgba(30,16,6,.28)"; shape();
    g.beginPath(); g.rect(-30, -27 * p, 60, 27 * p + 2); g.clip();
    g.fillStyle = g.strokeStyle = "#1a1008"; shape();
    if (rim) { g.translate(0.7, -0.6); g.fillStyle = g.strokeStyle = rim; g.globalAlpha = 0.35; shape(); }
    g.restore();
  }
  const qFrac = (x, t) => (x.qp != null && x.qk ? Math.max(0.05, x.qp / 100) : 0.35 + 0.3 * Math.sin(t * 0.4));
  const isResearch = (k) => { const D = window.GAME_DATA; return !!(k && D && D.upgrades && D.upgrades[k]); };

  // ============================================ Gatling Tower (2x2) ============================================
  // A round brick bastion on a fieldstone plinth, girdled with riveted iron bands and an armoured iron parapet painted
  // in the owner's colour. On the deck a brass ring mount carries the crank-driven six-barrel gatling under a riveted
  // gun shield, its Broadwell drum magazine on top; a little copper boiler behind it feeds the traverse engine.
  const GT = { N: 64, cx: 32, foot: 46, r: 19, top: 27, pivot: [32, 22], stack: [17.6, 2] };
  function gatlingBody(g, col, s) {
    const N = GT.N; g.save(); g.scale(s / N, s / N);
    const { cx, r } = GT;
    K.yardConcord(g, N, col);
    // yard: cartridge crates and a water butt at the front
    crate(g, 4, 59, 6, 4); crate(g, 8, 61, 5, 3.4); barrel(g, 57, 60, 2.6, 4.4);
    K.castEllipse(g, cx + 2, 50, 20, 8, 34, 0.3);
    // plinth of fieldstone, battered, and the brick drum above it
    K.cylinder(g, cx, 53, r + 2.2, 8, "fieldstone", { scale: 0.45, cap: false });
    K.ellipse(g, cx, 45.2, r + 2.2, (r + 2.2) * 0.42, "#8a8272", OUT, 0.7);
    K.ellipse(g, cx, 45.2, r + 2.2, (r + 2.2) * 0.42, "rgba(255,240,210,.18)");
    K.cylinder(g, cx, 46, r, 16, "brick", { scale: 0.45, cap: false });
    bandRing(g, cx, 42, r + 0.1, IRON); bandRing(g, cx, 35.5, r + 0.1, IRON);
    // corbels under the parapet
    for (let i = 0; i < 9; i++) { const a = 0.2 + (Math.PI - 0.4) * i / 8, px = cx + Math.cos(a) * (r - 0.5), py = 31.5 + Math.sin(a) * (r - 0.5) * 0.42; K.rrect(g, px - 1.2, py - 1, 2.4, 2.6, 0.5, "#b0a690", OUT, 0.5); }
    // the armoured parapet: riveted iron, a brass coping, the owner's colour painted round it
    K.cylinder(g, cx, 30.5, r + 1.6, 6.5, "iron", { scale: 0.4, cap: false });
    g.save(); g.beginPath(); g.ellipse(cx, 27.3, r + 1.65, (r + 1.6) * 0.42, 0, 0.02, Math.PI - 0.02); g.strokeStyle = OUT; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.4; g.stroke(); g.restore();
    rivetRing(g, cx, 25.3, r + 1.6, 15); rivetRing(g, cx, 29.6, r + 1.6, 15);
    // top of the parapet: the coping ring, the inside of the back wall, the deck
    const T = GT.top - 3, ro = r + 1.6, ri = r - 1.2;
    K.ellipse(g, cx, T, ro, ro * 0.42, "#c9a050", OUT, 0.8);
    K.ellipse(g, cx, T, ro - 0.6, ro * 0.42 - 0.4, null, "rgba(255,240,200,.5)", 0.5);
    K.ellipse(g, cx, T, ri, ri * 0.42, "#2a2622");
    g.save(); g.beginPath(); g.ellipse(cx, T, ri, ri * 0.42, 0, 0, TAU); g.clip();
    g.fillStyle = K.pat(g, "iron", 0.35, cx - ri, T); g.beginPath(); g.ellipse(cx, T + 2.6, ri, ri * 0.42, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(0,0,0,.25)"; g.fill();
    const dg = g.createLinearGradient(0, T - 6, 0, T + 8); dg.addColorStop(0, "rgba(0,0,0,.4)"); dg.addColorStop(0.5, "rgba(0,0,0,0)"); g.fillStyle = dg; g.fillRect(cx - ri, T - 8, ri * 2, 16);
    g.restore();
    // embrasure notches in the coping, front arc
    for (const a of [0.55, 1.57, 2.6]) { const px = cx + Math.cos(a) * (ro - 1.2), py = T + Math.sin(a) * (ro - 1.2) * 0.42; K.rrect(g, px - 1.6, py - 0.9, 3.2, 1.8, 0.4, "#2a2018"); }
    // the copper traverse boiler on the deck behind the gun, its steam hose to the ring mount, ready ammunition
    vBoiler(g, 18.5, 24.5, 3.2, 9);
    K.cylinder(g, GT.stack[0], 15.6, 1.2, 12, "#2a2622", { cap: "#0c0a09" });
    K.ellipse(g, GT.stack[0], 3.6, 1.2, 0.5, "#050404");
    bandRing(g, GT.stack[0], 8, 1.25, "#8a6a30");
    g.beginPath(); g.moveTo(21, 21.5); g.quadraticCurveTo(25, 18.5, 28, 22.5); g.strokeStyle = OUT; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = "#7a5a3a"; g.lineWidth = 1.3; g.stroke();
    for (let i = 0; i < 3; i++) K.rrect(g, 42 + i * 3.6, 18 + (i % 2) * 0.6, 3.2, 3.6, 0.4, "#6a4a2a", OUT, 0.5);
    K.line(g, 42, 19.5, 52.6, 19.5, "rgba(230,200,140,.5)", 0.4);
    // the brass ring mount the gun turns on
    K.ellipse(g, cx, 24.2, 10, 4.2, "#1a1612");
    K.cylinder(g, cx, 25, 7.5, 3, BRASS, { cap: "#8a6a30" });
    K.ellipse(g, cx, 22, 7.5, 3.15, null, "rgba(255,240,200,.5)", 0.5);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.circle(g, cx + Math.cos(a) * 9, 24.2 + Math.sin(a) * 3.8, 0.35, "#d8b870"); }
    // flagpole on the back of the parapet
    mastHead(g, 47.5, 20.5, 16);
    // the iron door: studded, brass-strapped, under a stone arch, two steps
    const dx = cx, db = 58.6;
    g.beginPath(); g.moveTo(dx - 4.6, db); g.lineTo(dx - 4.6, db - 8); g.arc(dx, db - 8, 4.6, Math.PI, 0); g.lineTo(dx + 4.6, db); g.closePath(); g.fillStyle = "#d8ccb0"; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
    g.beginPath(); g.moveTo(dx - 3.4, db); g.lineTo(dx - 3.4, db - 8); g.arc(dx, db - 8, 3.4, Math.PI, 0); g.lineTo(dx + 3.4, db); g.closePath();
    g.save(); g.clip(); g.fillStyle = K.pat(g, "iron", 0.35, dx - 4, db - 12); g.fillRect(dx - 4, db - 12, 8, 13); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(dx - 4, db - 12, 8, 13); g.restore();
    g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    for (const yy of [db - 8.6, db - 3]) { K.line(g, dx - 3.3, yy, dx + 3.3, yy, BRASS, 1); for (const xx of [-2.2, 0, 2.2]) K.circle(g, dx + xx, yy, 0.42, BRASS_L); }
    K.line(g, dx, db - 11, dx, db, "rgba(0,0,0,.55)", 0.5);
    K.rrect(g, dx - 5.4, db - 0.2, 10.8, 1.6, 0.4, "#a49c8c", OUT, 0.5); K.rrect(g, dx - 6.4, db + 1.3, 12.8, 1.5, 0.4, "#8e8676", OUT, 0.5);
    // gun loops either side, with brass sights, and a gauge on the pressure main
    for (const sd of [-1, 1]) {
      const lx = cx + sd * 12.5;
      K.rrect(g, lx - 1.8, 34, 3.6, 7, 0.6, "#cfc2a4", OUT, 0.5); K.rrect(g, lx - 0.7, 35, 1.4, 5, 0.6, "#120e0a");
    }
    K.pipe(g, cx + 16.5, 51, cx + 16.5, 31, 0.8, "#9a6a34", { flanges: 2 });
    K.gauge(g, cx + 16.5, 46.5, 1.4);
    // brass lamp beside the door
    K.line(g, dx + 6.5, 50, dx + 8, 50, "#2a2420", 0.8);
    K.rrect(g, dx + 7.2, 47.6, 2, 2.8, 0.5, "#ffd890", OUT, 0.5); K.poly(g, [[dx + 6.9, 47.6], [dx + 8.2, 46.4], [dx + 9.5, 47.6]], BRASS, OUT, 0.4);
    g.restore();
  }
  function gatlingAnim(g, col, s, t, x, smoke) {
    const N = GT.N, k = s / N; g.scale(k, k);
    const f = x.face || 0, cf = Math.cos(f), sf = Math.sin(f), sa = shotAge(), fl = x.fl || 0;
    const firing = !!(fl & 2) || sa < 0.5, spin = firing ? t * 26 : t * 0.5;
    const P = TP(GT.pivot[0], GT.pivot[1], f);
    g.save(); g.translate(GT.pivot[0], GT.pivot[1]); g.scale(1.28, 1.28); g.translate(-GT.pivot[0], -GT.pivot[1]);
    const parts = [];
    // yoke cheeks on the turntable
    parts.push([P(-1, 0, 0)[1] - 0.2, () => {
      const c = P(0, 0, 0); K.ellipse(g, c[0], c[1], 6.8, 2.9, "#5a4a30", OUT, 0.6);
      for (const sd of [-1, 1]) rbox(g, P, f, -4, 3, sd * 4.2 - 0.8, sd * 4.2 + 0.8, 0, 6.5, "#4a4640");
    }]);
    // breech housing (brass), the drum magazine on top, the team plate
    parts.push([P(-1, 0, 0)[1], () => {
      rbox(g, P, f, -7.5, 4.5, -3.6, 3.6, 2.5, 8, BRASS, { rivets: "#fff0c0" });
      const d = P(-2, 0, 8); K.cylinder(g, d[0], d[1], 4.3, 2.2, "#b8893c", { cap: "#d8b060" });
      const dt = P(-2, 0, 10.2);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + spin * 0.05; K.line(g, dt[0], dt[1], dt[0] + Math.cos(a) * 3.8, dt[1] + Math.sin(a) * 1.6, "rgba(90,60,20,.7)", 0.4); }
      K.circle(g, dt[0], dt[1], 1, col, OUT, 0.4);
      const bp = P(-7.6, 0, 5.3); K.circle(g, bp[0], bp[1], 1.2, "#2a2018");     // breech end
    }]);
    // the hand crank on the right of the breech
    parts.push([P(-2, 6, 0)[1], () => {
      const o = P(-2.5, 5.2, 5.5), ca = spin * 0.45;
      const rim = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * TAU; rim.push(P(-2.5 + Math.cos(a) * 2.6, 5.4, 5.5 + Math.sin(a) * 2.6)); }
      g.beginPath(); rim.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = OUT; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 0.9; g.stroke();
      const h = P(-2.5 + Math.cos(ca) * 2.6, 6.6, 5.5 + Math.sin(ca) * 2.6), h2 = P(-2.5 + Math.cos(ca) * 2.6, 8.2, 5.5 + Math.sin(ca) * 2.6);
      K.line(g, o[0], o[1], h[0], h[1], "#2a2420", 0.9); K.line(g, h[0], h[1], h2[0], h2[1], "#6a4a2a", 1.4);
      K.circle(g, o[0], o[1], 0.8, BRASS_L, OUT, 0.4);
    }]);
    // the riveted gun shield
    parts.push([P(5, 0, 0)[1], () => {
      const front = sf > -0.05;
      const sh = [P(5, -8, 1), P(5, -8, 7.5), P(5, -6, 9.5), P(5, -2.2, 9.5), P(5, -2.2, 7.6), P(5, 2.2, 7.6), P(5, 2.2, 9.5), P(5, 6, 9.5), P(5, 8, 7.5), P(5, 8, 1)];
      quad(g, sh, front ? K.shade("#5a5650", 0.1 - 0.25 * cf) : "#2e2c2a", 0.8);
      for (let i = 0; i < 7; i++) { const p = P(5, -7 + i * 2.33, 8.3 - (Math.abs(i - 3) < 1 ? 1.5 : 0)); K.circle(g, p[0], p[1], 0.38, "#d0c0a0"); }
      const tp = P(5, 0, 3.5); if (front) K.circle(g, tp[0], tp[1], 1.4, col, OUT, 0.4);
      const e0 = P(5, -8, 7.5), e1 = P(5, 8, 7.5); K.line(g, e0[0], e0[1] - 0.2, e1[0], e1[1] - 0.2, "rgba(255,240,210,.25)", 0.4);
    }]);
    // six barrels round the spindle, brass jacket bands, the muzzle collar
    parts.push([P(14, 0, 0)[1], () => {
      const bs = [];
      for (let i = 0; i < 6; i++) { const a = spin + i / 6 * TAU, yy = Math.cos(a) * 2.2, zz = 5.4 + Math.sin(a) * 2.2; bs.push([cf * yy * 0.62 + zz, yy, zz]); }
      bs.sort((p, q) => p[0] - q[0]);
      rbar(g, P, 4.5, 24, 0, 5.4, 0.7, "#2a2622");
      for (const [d, yy, zz] of bs) rbar(g, P, 4.5, 24.5, yy, zz, 0.8, d > 5.4 ? "#9a9ca4" : "#5a5c62", "#121216");
      for (const bx of [8.5, 16.5]) rbar(g, P, bx, bx + 1.6, 0, 5.4, 3.3, BRASS, "#3a2a10");
      const m = rbar(g, P, 22.6, 24.2, 0, 5.4, 3.2, "#8a6a2e", "#2a1d0a");
      // muzzle: a stutter of flashes while it fires
      const flick = firing && ((t * 22) % 1 < 0.55 || sa < 0.06);
      if (flick) {
        const fp = P(26.5, 0, 5.4), fq = P(30, 0, 5.4);
        flash(g, fp[0], fp[1], Math.atan2(fq[1] - fp[1], fq[0] - fp[0]), 2.6 + ((t * 22) % 1) * 1.2);
      } else K.circle(g, m[0], m[1], 1.1, "#0a0806");
    }]);
    parts.sort((p, q) => p[0] - q[0]);
    for (const p of parts) p[1]();
    // spent cases flicking out to the left of the breech while it fires
    if (firing) for (let i = 0; i < 4; i++) {
      const ph = (t * 3.2 + i * 0.25) % 1, p = P(-1 - ph * 3, -4 - ph * 9, 5 + ph * 6 - ph * ph * 14);
      K.line(g, p[0], p[1], p[0] + 0.9, p[1] + 0.4, `rgba(240,200,110,${1 - ph})`, 0.8);
    }
    g.restore();
    K.pennant(g, 47.5, 4.5, col, t, 9, 4.5);
    smoke.push([GT.stack[0] * k, (GT.stack[1] + 1.5) * k, firing ? 0.85 : 0.35]);
  }
  K.def("tower", { body: gatlingBody, anim: gatlingAnim });

  // ============================================ Cannon Tower (2x2) ============================================
  // A squat square bastion of dressed stone on a battered fieldstone plinth, belted in riveted iron with the owner's
  // stripe. On the gun deck an armoured iron cupola carries one long rifled gun with hydraulic recoil cylinders and a
  // muzzle brake; a shell hoist climbs the face and a pyramid of shot waits in the yard. Heavy, dark and square where
  // the gatling is round and brassy.
  const CT = { N: 64, cup: [32, 15, 11.5], stack: [11, -6.5] };
  function cannonBody(g, col, s) {
    const N = CT.N; g.save(); g.scale(s / N, s / N);
    K.yardConcord(g, N, col);
    cannonballs(g, 5, 59.5, 1.5); crate(g, 52, 60.5, 6, 4);
    K.castBox(g, 4, 2, 56, 53, 30, 0.32);
    // battered fieldstone plinth under a stone weathering
    K.wall(g, 3.5, 46, 57, 54, "fieldstone", { scale: 0.42 });
    K.moulding(g, 3, 44.6, 58, 2.2, "#b8ae98");
    for (let x = 8; x < 58; x += 10) K.line(g, x, 47.5, x - 0.8, 53.5, "rgba(0,0,0,.18)", 0.6);
    K.contact(g, 3.5, 54, 57, 3, 0.45);
    // the gun deck (behind the front wall), rear and side parapets
    K.top(g, 5, 3, 54, 25, "#7e776a");
    g.save(); g.beginPath(); g.rect(5, 3, 54, 22); g.clip(); g.globalAlpha = 0.5; g.fillStyle = K.pat(g, "ashlar", 0.4, 5, 3); g.fillRect(5, 3, 54, 22); g.restore();
    K.wall(g, 5, -2.5, 54, 4, "ashlar", { scale: 0.45, ao: false });
    K.moulding(g, 4, -3.5, 56, 2.2, "#d8ccb0");
    for (const sx of [4, 55]) { K.top(g, sx, -1.5, 5, 24, "ashlar", { scale: 0.45 }); }
    // deck fittings: hydraulic accumulator (a riveted copper cylinder), its stack, shell racks, a ventilator cowl
    vBoiler(g, 13, 15, 3.4, 9);
    K.cylinder(g, CT.stack[0], 8, 1.2, 14, "#2a2622", { cap: "#0c0a09" }); K.ellipse(g, CT.stack[0], -6, 1.2, 0.5, "#050404"); bandRing(g, CT.stack[0], -1, 1.25, "#8a6a30"); bandRing(g, CT.stack[0], 3.5, 1.25, "#8a6a30");
    K.pipe(g, 16, 12.5, 21, 14, 0.7, "#9a6a34", { flanges: 0 });
    shells(g, 45.5, 11, 4, 1, 3.6); shells(g, 46.6, 14, 3, 1, 3.6);
    K.cylinder(g, 50.5, 21.5, 1.5, 4, "#5a5650", { cap: "#1a1614" }); K.ellipse(g, 51.2, 17.3, 2, 1.6, "#6a6660", OUT, 0.5); K.ellipse(g, 51.6, 17.4, 1.2, 1, "#120e0a");
    // the race the cupola turns on
    const [ccx, ccy, cr] = CT.cup;
    K.ellipse(g, ccx, ccy + 2.4, cr + 3, (cr + 3) * 0.42, "#1e1a16", OUT, 0.6);
    K.ellipse(g, ccx, ccy + 2.4, cr + 3, (cr + 3) * 0.42, null, BRASS, 0.9);
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; K.circle(g, ccx + Math.cos(a) * (cr + 2), ccy + 2.4 + Math.sin(a) * (cr + 2) * 0.42, 0.35, "#e0c078"); }
    // front wall: dressed stone, quoins, the iron belt with the owner's stripe as the front parapet
    K.wall(g, 6, 26, 52, 46, "ashlar", { scale: 0.5 });
    quoinsV(g, 6, 26, 46); quoinsV(g, 54, 26, 46);
    K.wall(g, 4.5, 22.5, 55, 29, "iron", { scale: 0.4, ao: false });
    K.line(g, 5, 25.8, 59, 25.8, OUT, 2.6, "butt"); K.line(g, 5, 25.8, 59, 25.8, col, 1.8, "butt");
    K.rivets(g, 6, 23.6, 58, 23.6, 18); K.rivets(g, 6, 28, 58, 28, 18);
    K.line(g, 4.5, 22.9, 59.5, 22.9, "rgba(255,240,210,.4)", 0.6, "butt");
    for (let bx = 8; bx < 56; bx += 6) K.rrect(g, bx, 29, 3, 2.2, 0.5, "#a89c84", OUT, 0.4);
    // gun loops with iron shutters, the coat of arms, the door and its lamps
    for (const ex of [12, 47]) { K.rrect(g, ex, 33, 5, 6, 0.6, "#cfc2a4", OUT, 0.6); K.rrect(g, ex + 1, 34, 3, 4, 0.4, "#0e0c0a"); K.rrect(g, ex + 0.5, 32.4, 4, 1.4, 0.4, "#4a4640", OUT, 0.4); }
    const sx = 32, sy = 31.5;
    K.poly(g, [[sx - 5, sy], [sx + 5, sy], [sx + 5, sy + 5.5], [sx, sy + 9.5], [sx - 5, sy + 5.5]], col, OUT, 0.8);
    K.poly(g, [[sx - 5, sy], [sx + 5, sy], [sx + 5, sy + 5.5], [sx, sy + 9.5], [sx - 5, sy + 5.5]], null, BRASS, 0.7);
    K.line(g, sx - 3, sy + 1.5, sx + 3, sy + 6.5, BRASS_L, 1.1); K.line(g, sx + 3, sy + 1.5, sx - 3, sy + 6.5, BRASS_L, 1.1);
    for (const [a, b] of [[sx - 3, sy + 1.5], [sx + 3, sy + 1.5]]) K.circle(g, a, b, 0.8, "#2a2018");
    gear(g, sx, sy + 4, 1.6, 8, "#e0b860");
    K.door(g, 32, 46, 8, 8.5, { arched: true, frame: "#b8ae98", steps: false, wood: "#2e2a26" });
    for (const xx of [27.5, 36.5]) { K.rrect(g, xx - 0.9, 39.5, 1.8, 2.4, 0.4, "#ffd890", OUT, 0.4); K.line(g, xx, 39.5, xx, 38.4, "#2a2420", 0.6); }
    K.rrect(g, 26.5, 45.6, 11, 1.6, 0.4, "#a49c8c", OUT, 0.5);
    // the shell hoist on the right of the face: two iron rails, a pulley head above the belt, its chain
    for (const hx of [49.5, 55.5]) { K.line(g, hx, 52, hx, 19.5, OUT, 1.9); K.line(g, hx, 52, hx, 19.5, "#4a4640", 1.1); }
    K.line(g, 49, 19.5, 56, 19.5, OUT, 2); K.line(g, 49, 19.5, 56, 19.5, "#5a5650", 1.2);
    K.circle(g, 52.5, 19.5, 2, null, OUT, 1.6); K.circle(g, 52.5, 19.5, 2, null, BRASS, 0.9); K.circle(g, 52.5, 19.5, 0.6, BRASS_L);
    K.line(g, 54.3, 19.5, 54.3, 52, "rgba(40,36,32,.7)", 0.5);
    // a brass optical rangefinder on the rear parapet, and iron finials at its corners
    K.rrect(g, 25.5, -4.5, 3, 3.5, 0.5, "#4a4640", OUT, 0.5);
    K.line(g, 27, -4.5, 27, -7, OUT, 1.6); K.line(g, 27, -4.5, 27, -7, "#6a6660", 0.9);
    tube(g, 19, -8.2, 35, -8.2, 1.3, 1.3);
    for (const ex of [19, 35]) { K.ellipse(g, ex, -8.2, 1.1, 1.8, "#8a6a2e", OUT, 0.5); K.ellipse(g, ex + (ex < 27 ? -0.3 : 0.3), -8.2, 0.5, 1, "#a8d8f0"); }
    K.circle(g, 27, -8.2, 1.2, "#3a3430", OUT, 0.4);
    for (const fx of [6.5, 57.5]) { if (fx > 50) { K.rrect(g, fx - 2, -6, 4, 3.5, 0.5, "#4a4640", OUT, 0.5); K.circle(g, fx, -7.2, 1.5, BRASS, OUT, 0.5); K.circle(g, fx - 0.4, -7.6, 0.5, BRASS_L); } }
    mastHead(g, 6.5, -2, 15);
    g.restore();
  }
  function cannonAnim(g, col, s, t, x, smoke) {
    const N = CT.N, k = s / N; g.scale(k, k);
    const f = x.face || 0, cf = Math.cos(f), sf = Math.sin(f), sa = shotAge();
    const [cx, cy, dr] = CT.cup, rc = sa < 0.5 ? -5.5 * (1 - sa / 0.5) * Math.min(1, sa / 0.03 + 0.3) : 0;
    const P = TP(cx, cy - 4.5, f);
    // the shell cage rides up the hoist to reload after a shot, and waits at the foot otherwise
    const lift = sa > 0.4 && sa < 1.6 ? Math.sin((sa - 0.4) / 1.2 * Math.PI) : 0, cyy = 47 - lift * 22;
    K.line(g, 52.5, 21, 52.5, cyy - 3, "#2a2622", 0.6);
    K.rrect(g, 50, cyy - 3, 5, 5, 0.5, "#4a4640", OUT, 0.6); K.rrect(g, 51, cyy - 2.2, 3, 3.6, 0.4, "#c99a4a"); K.line(g, 52.5, cyy - 2.2, 52.5, cyy + 1.4, "rgba(60,40,10,.6)", 0.5);
    const gun = () => {
      rbox(g, P, f, 7, 12.5, -4.6, 4.6, -3.4, 3.4, "#3c3d42", { rivets: "#a0a0a8" });             // mantlet
      rbar(g, P, 11 + rc, 31 + rc, 0, 0, 2.5, "#5a5c64", "#0d0d0f");                             // the rifled barrel
      for (const sd of [-1, 1]) rbar(g, P, 9 + rc * 0.3, 19 + rc, sd * 2.4, 3, 0.8, "#8a8c94", "#141416");   // recoil cylinders
      for (const bx of [15, 21.5]) rbar(g, P, bx + rc, bx + 1.6 + rc, 0, 0, 3.1, "#3a3c42", "#0d0d0f");
      rbar(g, P, 25 + rc, 26 + rc, 0, 0, 2.9, BRASS, "#2a1d0a");
      rbox(g, P, f, 30 + rc, 34.5 + rc, -3.2, 3.2, -3, 3, "#2c2d31");                            // muzzle brake
      for (const sd of [-1, 1]) { const v = P(32.2 + rc, sd * 3.25, 0); if (sd * cf > -0.3) K.rrect(g, v[0] - 0.9, v[1] - 1.4, 1.8, 2.8, 0.3, "#0a0a0c"); }
      const m = P(34.6 + rc, 0, 0); K.circle(g, m[0], m[1], 1.5, "#050505");
    };
    if (sf < 0) gun();
    // the armoured cupola
    K.ellipse(g, cx, cy + 1.8, dr + 1.6, (dr + 1.6) * 0.42, "#202126", OUT, 0.8);
    g.save(); g.beginPath(); g.ellipse(cx, cy, dr, dr * 0.42, 0, 0, Math.PI); g.ellipse(cx, cy, dr, dr * 0.92, 0, Math.PI, 0); g.closePath(); g.clip();
    g.fillStyle = K.pat(g, "iron", 0.4, cx - dr, cy - dr); g.fillRect(cx - dr, cy - dr, dr * 2, dr * 1.5);
    const dg = g.createRadialGradient(cx - 4, cy - 8, 0.5, cx, cy - 2, dr + 2); dg.addColorStop(0, "rgba(255,240,220,.5)"); dg.addColorStop(0.45, "rgba(40,40,48,.2)"); dg.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = dg; g.fillRect(cx - dr, cy - dr, dr * 2, dr * 1.5);
    for (const ry of [0.42, 0.66]) { g.beginPath(); g.ellipse(cx, cy - dr * (ry - 0.42) * 1.6, dr * (1.2 - ry * 0.5), dr * 0.42 * (1.15 - ry * 0.4), 0, 0.1, Math.PI - 0.1); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 0.6; g.stroke(); }
    g.restore();
    g.beginPath(); g.ellipse(cx, cy, dr, dr * 0.42, 0, 0, Math.PI); g.ellipse(cx, cy, dr, dr * 0.92, 0, Math.PI, 0); g.closePath(); g.strokeStyle = OUT; g.lineWidth = 0.9; g.stroke();
    g.beginPath(); g.ellipse(cx, cy - 0.6, dr - 0.2, dr * 0.42, 0, 0.06, Math.PI - 0.06); g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = col; g.lineWidth = 1.7; g.stroke();
    rivetRing(g, cx, cy - 2.6, dr * 0.92, 9, "#b0b0b8");
    // commander's hatch with a brass periscope, vision slits that turn with the gun
    const hp = P(-4, 0, 9.4); K.ellipse(g, hp[0], hp[1], 3.4, 1.7, "#2c2d32", OUT, 0.6); K.ellipse(g, hp[0] - 0.4, hp[1] - 0.3, 2.4, 1, "rgba(255,255,255,.12)");
    const pp = P(-4.5, 1.6, 9.4), pq = P(-4.5, 1.6, 13); K.line(g, pp[0], pp[1], pq[0], pq[1], OUT, 1.8); K.line(g, pp[0], pp[1], pq[0], pq[1], BRASS, 1); K.circle(g, pq[0], pq[1], 0.8, BRASS_L, OUT, 0.4);
    for (const sy of [-4, 4]) { const v = P(7, sy, 3.5); if (sf * 7 + cf * sy > -2) K.rrect(g, v[0] - 1.3, v[1] - 0.6, 2.6, 1.2, 0.4, "#0a0a0c"); }
    if (sf >= 0) gun();
    // the shot: muzzle blast venting through the brake, then a slow cloud of gun smoke
    if (sa < 0.18) {
      const q = 1 - sa / 0.18, m = P(38, 0, 0), m2 = P(42, 0, 0);
      flash(g, m[0], m[1], Math.atan2(m2[1] - m[1], m2[0] - m[0]), 3 + 3 * q, q);
      for (const sd of [-1, 1]) { const v = P(32.5, sd * 7, 0); K.circle(g, v[0], v[1], 3.4 * q, `rgba(255,200,120,${0.7 * q})`); }
    }
    if (sa < 1.4) { const q = sa / 1.4; for (let i = 0; i < 3; i++) { const m = P(36 + q * (6 + i * 3), (i - 1) * q * 4, q * (8 + i * 3)); K.circle(g, m[0], m[1], 2.5 + q * (6 + i), `rgba(200,195,185,${0.4 * (1 - q)})`); } }
    K.pennant(g, 6.5, -17, col, t, 9, 4.5);
    smoke.push([CT.stack[0] * k, CT.stack[1] * k, sa < 2 ? 0.7 : 0.3]);
  }
  K.def("cannontower", { body: cannonBody, anim: cannonAnim });

  // ============================================== Landmine (1x1) ==============================================
  // A pressure mine buried in a patch of turned earth: only a ring of brass and a pressure cap with three prongs show
  // through, and a tiny arming lamp blinks. Small and nearly invisible, as it should be.
  function mineBody(g, col, s) {
    const N = 32; g.save(); g.scale(s / N, s / N);
    const c = 16;
    // turned earth: a soft-edged patch of dug soil, darker and damper toward the hole, clods and a few stones
    for (const [rx, ry, a] of [[7.4, 5.5, 0.3], [6.4, 4.7, 0.35], [5.2, 3.8, 0.45]]) { g.save(); g.globalAlpha = a; K.ellipse(g, c, c + 0.5, rx, ry, K.pat(g, "earth", 0.35, c, c)); g.restore(); }
    const eg = g.createRadialGradient(c - 1, c - 1, 0, c, c, 7); eg.addColorStop(0, "rgba(96,74,46,.5)"); eg.addColorStop(0.7, "rgba(78,60,38,.35)"); eg.addColorStop(1, "rgba(70,56,36,0)");
    g.fillStyle = eg; g.beginPath(); g.ellipse(c, c + 0.5, 7.5, 5.6, 0, 0, TAU); g.fill();
    for (let i = 0; i < 9; i++) { const a = K.hash(i, 3, 77) * TAU, d = 4 + K.hash(i, 4, 77) * 3, x = c + Math.cos(a) * d, y = c + 0.5 + Math.sin(a) * d * 0.7, r = 0.35 + K.hash(i, 5, 77) * 0.3; K.circle(g, x, y, r, "rgba(60,44,28,.75)"); K.circle(g, x - r * 0.3, y - r * 0.35, r * 0.45, "rgba(150,118,80,.45)"); }
    for (const [x, y, r] of [[c - 5.6, c + 1.6, 0.9], [c + 5.2, c - 0.6, 0.7], [c + 1.2, c + 4.4, 0.6]]) {
      K.ellipse(g, x + 0.2, y + 0.35, r, r * 0.6, "rgba(20,14,8,.4)");
      K.ellipse(g, x, y, r, r * 0.68, K.pat(g, "fieldstone", 0.3, x, y), "rgba(30,24,18,.8)", 0.3); K.ellipse(g, x - r * 0.3, y - r * 0.25, r * 0.4, r * 0.25, "rgba(255,240,210,.3)");
    }
    // the hole's lip: soil heaped up a little round the casing, lit on the far side
    g.beginPath(); g.ellipse(c, c + 0.15, 5.3, 3.3, 0, 0, TAU); g.fillStyle = "rgba(50,36,22,.55)"; g.fill();
    g.beginPath(); g.ellipse(c, c + 0.15, 5.1, 3.1, 0, Math.PI * 1.08, Math.PI * 1.92); g.strokeStyle = "rgba(170,136,92,.45)"; g.lineWidth = 0.5; g.stroke();
    // the brass casing rim showing through the soil: a tarnished brass collar (verdigris in its seams), dark inside
    K.ellipse(g, c, c, 4.4, 2.6, "#3a2e1e");
    g.save(); g.beginPath(); g.ellipse(c, c, 4.4, 2.6, 0, 0, TAU); g.ellipse(c, c, 3.4, 1.8, 0, 0, TAU); g.clip("evenodd");
    g.fillStyle = K.pat(g, "copper", 0.25, c, c); g.fillRect(c - 5, c - 3, 10, 6);
    const rg = g.createLinearGradient(0, c - 2.6, 0, c + 2.6); rg.addColorStop(0, "rgba(255,230,170,.15)"); rg.addColorStop(0.5, "rgba(40,24,8,.25)"); rg.addColorStop(1, "rgba(20,12,4,.6)"); g.fillStyle = rg; g.fillRect(c - 5, c - 3, 10, 6);
    g.restore();
    g.save(); g.beginPath(); g.ellipse(c, c, 3.4, 1.8, 0, 0, TAU); g.clip(); g.fillStyle = K.pat(g, "iron", 0.25, c, c); g.fillRect(c - 4, c - 2, 8, 4); g.fillStyle = "rgba(14,10,6,.55)"; g.fillRect(c - 4, c - 2, 8, 4); g.restore();
    g.beginPath(); g.ellipse(c, c, 4.4, 2.6, 0, 0, TAU); g.strokeStyle = "rgba(20,14,8,.7)"; g.lineWidth = 0.7; g.stroke();
    g.beginPath(); g.ellipse(c, c, 3.9, 2.2, 0, Math.PI * 0.95, Math.PI * 2.05); g.strokeStyle = "#a07a3a"; g.lineWidth = 0.8; g.stroke();
    g.beginPath(); g.ellipse(c, c, 3.9, 2.2, 0, Math.PI * 1.1, Math.PI * 1.5); g.strokeStyle = "rgba(255,230,160,.55)"; g.lineWidth = 0.5; g.stroke();
    for (let i = 0; i < 6; i++) { const a = Math.PI + i / 5 * Math.PI; K.circle(g, c + Math.cos(a) * 3.9, c + Math.sin(a) * 2.2, 0.25, "#e0c078"); }
    // the pressure cap and its three trigger prongs
    const cg = g.createRadialGradient(c - 0.8, c - 1, 0, c, c, 2.2); cg.addColorStop(0, "rgba(220,220,226,.55)"); cg.addColorStop(0.5, "rgba(120,120,128,.1)"); cg.addColorStop(1, "rgba(10,10,14,.55)");
    K.ellipse(g, c, c - 0.2, 2, 1.2, K.pat(g, "iron", 0.2, c - 2, c - 1.4));
    K.ellipse(g, c, c - 0.2, 2, 1.2, cg, OUT, 0.5);
    for (const [dx, dy] of [[-1.1, -0.4], [1.1, -0.4], [0, 0.4]]) { K.line(g, c + dx, c + dy - 0.2, c + dx * 1.15, c + dy - 1.6, "#2a2a2e", 0.5); K.circle(g, c + dx * 1.15, c + dy - 1.6, 0.3, "#8a8a8e"); }
    // a few blades of grass pushed back over it
    for (const [x, y, sd] of [[c - 5, c + 2.5, -1], [c + 4.5, c + 2.8, 1], [c + 2, c - 3, 1]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + sd * 0.5, y - 1.5, x + sd * 1.4, y - 2.6); g.strokeStyle = "#5a7a32"; g.lineWidth = 0.5; g.stroke(); }
    g.restore();
  }
  function mineAnim(g, col, s, t) {
    const k = s / 32; g.scale(k, k);
    const on = (t * 2) % 1 < 0.5;
    K.circle(g, 17.6, 15.6, 0.55, on ? "#ff3a2a" : "#5a1810");
    if (on) K.glow(g, 17.6, 15.6, 2.6, "#ff4030", 0.5);
  }
  K.def("mine", { body: mineBody, anim: mineAnim });

  // ========================================= Observation Tower (2x2) =========================================
  // A tall tapering lookout of cream ashlar on a fieldstone footing, banded in iron, its windows lit. A corbelled iron
  // gallery with a brass rail rings the top; on it a glazed observation room under a verdigris dome with an open
  // observatory slit, and the great brass telescope on its mount sweeping the horizon. A little brick dynamo house at
  // the foot drives the lamp, its stack smoking.
  const WT = { N: 64, cx: 30, foot: 50, rb: 11.5, rt: 8, top: 4, gal: 3.2, stack: [52.5, 21] };
  function watchBody(g, col, s) {
    const N = WT.N; g.save(); g.scale(s / N, s / N);
    const { cx, foot, rb, rt, top } = WT;
    // no cobbled yard: a rough stone apron with grass worn round it
    g.save(); g.globalAlpha = 0.9; g.beginPath(); g.ellipse(cx + 4, foot + 2, 26, 11, 0, 0, TAU); g.fillStyle = "rgba(70,58,40,.45)"; g.fill(); g.restore();
    g.save(); g.beginPath(); g.ellipse(cx + 3, foot + 1.5, 22, 9.5, 0, 0, TAU); g.clip(); g.fillStyle = K.pat(g, "cobbles", 0.8, 0, 0); g.fillRect(0, 30, 64, 34);
    const ag = g.createRadialGradient(cx + 3, foot, 4, cx + 3, foot, 22); ag.addColorStop(0, "rgba(0,0,0,0)"); ag.addColorStop(1, "rgba(30,24,16,.45)"); g.fillStyle = ag; g.fillRect(0, 30, 64, 34); g.restore();
    g.beginPath(); g.ellipse(cx + 3, foot + 1.5, 22, 9.5, 0, 0, TAU); g.strokeStyle = "rgba(60,52,40,.7)"; g.lineWidth = 0.8; g.stroke();
    // the long shadow of a tall tower, falling right
    g.fillStyle = "rgba(6,8,4,.28)"; g.beginPath(); g.moveTo(cx - 2, foot + 3); g.lineTo(cx + 10, foot - 3); g.lineTo(cx + 40, foot + 7); g.lineTo(cx + 36, foot + 13); g.closePath(); g.fill();
    K.ellipse(g, cx + 38, foot + 10, 6, 3.5, "rgba(6,8,4,.26)");
    // the dynamo house: brick, a slate lean-to roof, its stack, a coal bin and a cable up the tower
    K.castBox(g, 40, 30, 18, 50, 12, 0.25);
    K.wall(g, 40, 38, 18, 51, "brick", { scale: 0.45 });
    K.poly(g, [[38.5, 39], [59.5, 39], [59.5, 33.5], [41, 31]], null);
    g.save(); K.poly(g, [[38.5, 39.2], [59.5, 39.2], [59.5, 32.5], [38.5, 32.5]]); g.clip(); g.fillStyle = K.pat(g, "slate", 0.45, 38, 32); g.fillRect(38, 32, 22, 8); g.fillStyle = K.alpha(col, 0.35); g.fillRect(38, 32, 22, 8);
    const rg = g.createLinearGradient(0, 32, 0, 39); rg.addColorStop(0, "rgba(255,240,210,.25)"); rg.addColorStop(1, "rgba(0,0,0,.3)"); g.fillStyle = rg; g.fillRect(38, 32, 22, 8); g.restore();
    K.rrect(g, 38.5, 32.5, 21, 6.7, 0.5, null, OUT, 0.8);
    K.win(g, 44, 42, 4, 5, { arched: true }); K.door(g, 53.5, 51, 5, 8, { arched: false, frame: "#b8ae98", steps: false, wood: "#3a2a1c" });
    K.cylinder(g, WT.stack[0], 34, 1.5, 12, "brick", { scale: 0.35, cap: "#1a1614" }); K.ellipse(g, WT.stack[0], 22, 1.5, 0.6, "#050404");
    bandRing(g, WT.stack[0], 26, 1.55, IRON);
    heap(g, 61, 55.5, 3, 1.6, "#1c1a18", "#3c3632");
    // the dynamo on its bed in front of the house: copper field coils, a brass commutator, a belt to the flywheel
    K.rrect(g, 43, 53.2, 13, 3, 0.6, "#4a4640", OUT, 0.6);
    drum(g, 46, 52.6, 9, 4.6, "copper");
    K.ellipse(g, 55.2, 52.6, 1.3, 2.3, BRASS, OUT, 0.5);
    K.line(g, 42, 50.4, 46, 51, "#1a1410", 0.7); K.line(g, 42, 55.4, 46, 54.4, "#1a1410", 0.7);
    // the tower: fieldstone footing, a tapering shaft of ashlar
    K.cylinder(g, cx, foot + 2, rb + 3, 6, "fieldstone", { scale: 0.4, cap: "#8a8272" });
    const shaft = () => { g.beginPath(); g.moveTo(cx - rb, foot - 3.5); g.lineTo(cx - rt, top); g.lineTo(cx + rt, top); g.lineTo(cx + rb, foot - 3.5); g.ellipse(cx, foot - 3.5, rb, rb * 0.42, 0, 0, Math.PI); g.closePath(); };
    shaft(); g.save(); g.clip();
    g.fillStyle = K.pat(g, "ashlar", 0.42, cx - rb, top); g.fillRect(cx - rb, top, rb * 2, foot - top + 2);
    const sg = g.createLinearGradient(cx - rb, 0, cx + rb, 0); sg.addColorStop(0, "rgba(0,0,0,.2)"); sg.addColorStop(0.18, "rgba(255,240,210,.22)"); sg.addColorStop(0.45, "rgba(255,240,210,0)"); sg.addColorStop(0.78, "rgba(0,0,0,.28)"); sg.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = sg; g.fillRect(cx - rb, top, rb * 2, foot - top + 2);
    const sv = g.createLinearGradient(0, top, 0, foot); sv.addColorStop(0, "rgba(0,0,0,.25)"); sv.addColorStop(0.15, "rgba(0,0,0,0)"); sv.addColorStop(1, "rgba(0,0,0,.18)"); g.fillStyle = sv; g.fillRect(cx - rb, top, rb * 2, foot - top + 2);
    g.restore(); shaft(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    const rAt = (y) => rb + (rt - rb) * (foot - 3.5 - y) / (foot - 3.5 - top);
    // iron bands with rivets, a stone string course, the owner's colour painted round the neck
    for (const y of [40, 26]) bandRing(g, cx, y, rAt(y) + 0.1, IRON);
    g.beginPath(); g.ellipse(cx, 33, rAt(33) + 0.4, (rAt(33) + 0.4) * 0.42, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = "#d8ccb0"; g.lineWidth = 1.6; g.stroke();
    g.beginPath(); g.ellipse(cx, 12, rAt(12) + 0.2, (rAt(12) + 0.2) * 0.42, 0, 0.03, Math.PI - 0.03); g.strokeStyle = OUT; g.lineWidth = 3.6; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.6; g.stroke();
    // windows climbing the shaft, a speaking tube and cable running up its right side
    for (const [wy, wx] of [[36, -3.5], [22, 2], [14, -1.5]]) K.win(g, cx + wx - 1.7, wy - 6, 3.4, 6, { arched: true, frame: "#d8ccb0", sillCol: "#cfc2a4" });
    K.pipe(g, cx + 9.6, foot - 3, cx + 6.6, top + 4, 0.6, "#9a6a34", { flanges: 3 });
    K.line(g, 41, 39, cx + 8.6, 30, "#1a1612", 0.6);
    // the door at the foot: oak under a stone arch, a lamp, two steps; a team banner beside it
    K.door(g, cx, foot + 2.2, 6, 9, { frame: "#d8ccb0", steps: false });
    K.rrect(g, cx - 4.2, foot + 2, 8.4, 1.5, 0.4, "#a49c8c", OUT, 0.5); K.rrect(g, cx - 5.2, foot + 3.4, 10.4, 1.5, 0.4, "#8e8676", OUT, 0.5);
    K.banner(g, cx - 9.8, 30.5, 3.6, 10, col, "gear");
    // the gallery: iron brackets under a riveted deck ring, seen from above
    const gy = WT.gal;
    for (let i = 0; i < 7; i++) { const a = 0.25 + i * 0.44, x0 = cx + Math.cos(a) * rt, y0 = top + 5 + Math.sin(a) * 2.4, x1 = cx + Math.cos(a) * 14, y1 = gy + 1.5 + Math.sin(a) * 5.4; K.line(g, x0, y0, x1, y1, OUT, 2); K.line(g, x0, y0, x1, y1, "#5a5650", 1.1); }
    K.cylinder(g, cx, gy + 1.8, 15.5, 1.8, "iron", { scale: 0.35, cap: "#5e5850" });
    rivetRing(g, cx, gy + 1.2, 15.5, 13, "#d8b870");
    g.save(); g.beginPath(); g.ellipse(cx, gy, 15.5, 6.5, 0, 0, TAU); g.clip(); g.fillStyle = K.pat(g, "planks", 0.3, cx - 16, gy - 7); g.globalAlpha = 0.55; g.fillRect(cx - 16, gy - 7, 32, 14); g.restore();
    // back half of the brass rail
    g.beginPath(); g.ellipse(cx, gy - 4.2, 15, 6.3, 0, Math.PI, TAU); g.strokeStyle = OUT; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 0.8; g.stroke();
    for (let i = 1; i < 8; i++) { const a = Math.PI + i / 8 * Math.PI, px = cx + Math.cos(a) * 15; K.line(g, px, gy + Math.sin(a) * 6.3, px, gy - 4.2 + Math.sin(a) * 6.3, "#5a4a30", 0.6); }
    // the observation room: brass-framed glazing, warm light behind it
    const rr = 8.6, ry0 = gy - 0.5, rh = 9;
    K.cylinder(g, cx, ry0, rr, rh, "#f0d890", { cap: false });
    g.save(); g.beginPath(); g.moveTo(cx - rr, ry0 - rh); g.lineTo(cx - rr, ry0); g.ellipse(cx, ry0, rr, rr * 0.42, 0, Math.PI, 0, true); g.lineTo(cx + rr, ry0 - rh); g.closePath(); g.clip();
    const lg = g.createLinearGradient(0, ry0 - rh, 0, ry0 + 3); lg.addColorStop(0, "#fff0c0"); lg.addColorStop(1, "#d8903a"); g.fillStyle = lg; g.fillRect(cx - rr, ry0 - rh, rr * 2, rh + 4);
    const lsh = g.createLinearGradient(cx - rr, 0, cx + rr, 0); lsh.addColorStop(0, "rgba(255,255,240,.2)"); lsh.addColorStop(0.6, "rgba(0,0,0,0)"); lsh.addColorStop(1, "rgba(60,20,0,.45)"); g.fillStyle = lsh; g.fillRect(cx - rr, ry0 - rh, rr * 2, rh + 4);
    for (let k = -3; k <= 3; k++) { const xx = cx + Math.sin(k / 3.6 * 1.3) * rr; K.line(g, xx, ry0 - rh, xx, ry0 + 4, BRASS_D, 0.9); }
    K.line(g, cx - rr, ry0 - rh * 0.5 + 1.5, cx + rr, ry0 - rh * 0.5 + 1.5, "rgba(106,74,28,.8)", 0.6);
    g.fillStyle = "rgba(255,255,255,.3)"; g.beginPath(); g.moveTo(cx - 6, ry0 - rh); g.lineTo(cx - 3.5, ry0 - rh); g.lineTo(cx - 6.5, ry0 + 2); g.lineTo(cx - 8, ry0 + 1); g.fill();
    g.restore();
    g.beginPath(); g.moveTo(cx - rr, ry0 - rh); g.lineTo(cx - rr, ry0); g.ellipse(cx, ry0, rr, rr * 0.42, 0, Math.PI, 0, true); g.lineTo(cx + rr, ry0 - rh); g.strokeStyle = OUT; g.lineWidth = 0.9; g.stroke();
    // the dome with its open observatory slit, a brass drum ring, a finial and the flagpole
    const dy = ry0 - rh;
    K.ellipse(g, cx, dy, rr + 1.4, (rr + 1.4) * 0.42, BRASS, OUT, 0.7);
    K.dome(g, cx, dy - 0.5, rr + 0.8, 12, "copper", { ribs: 6, scale: 0.42 });
    g.save(); g.beginPath(); g.moveTo(cx + 1.5, dy + 3); g.lineTo(cx + 1.5, dy - 8.5); g.quadraticCurveTo(cx + 3.2, dy - 10.5, cx + 4.8, dy - 8.6); g.lineTo(cx + 5.2, dy + 2.2); g.closePath(); g.fillStyle = "#2a1a0c"; g.fill();
    g.clip(); K.glow(g, cx + 3.4, dy - 2, 6, "#ffc870", 0.6); g.restore();
    g.beginPath(); g.moveTo(cx + 1.5, dy + 3); g.lineTo(cx + 1.5, dy - 8.5); g.quadraticCurveTo(cx + 3.2, dy - 10.5, cx + 4.8, dy - 8.6); g.lineTo(cx + 5.2, dy + 2.2); g.strokeStyle = BRASS; g.lineWidth = 0.7; g.stroke();
    K.circle(g, cx, dy - 9.6, 1.3, BRASS_L, OUT, 0.5);
    K.line(g, cx, dy - 10, cx, dy - 17, OUT, 1.5); K.line(g, cx, dy - 10, cx, dy - 17, "#3a3028", 0.8);   // the anemometer's spindle (cups in anim)
    K.flagpole(g, cx - 14.5, gy - 3, 14);
    // the telescope's pedestal on the gallery (the tube is in anim)
    const [tx, ty] = [cx + 10, gy + 2.6];
    K.cylinder(g, tx, ty, 1.6, 3.2, "#4a4640", { cap: "#6a6660" });
    for (const sd of [-1, 1]) K.line(g, tx, ty - 1.2, tx + sd * 3, ty + 0.8, "#2a2622", 0.8);
    g.restore();
  }
  function watchAnim(g, col, s, t, x, smoke) {
    const N = WT.N, k = s / N; g.scale(k, k);
    const { cx } = WT, gy = WT.gal, work = (x.fl || 0) & 64;
    // the observation room breathes light; a pale beam sweeps the ground
    K.glow(g, cx, gy - 5, 14 + Math.sin(t * 2) * 1.2, "#ffd080", 0.32);
    // the great telescope pans slowly across the horizon, tilted up, a finder scope beside it, a glint on its objective
    const f = 0.2 + Math.sin(t * 0.23) * 0.55, cf = Math.cos(f), sf = Math.sin(f), P = TP(cx + 10, gy - 1.5, f), el = 0.32;
    const at = (u, y = 0, z = 0) => P(u, y, u * el + z);
    const yoke = () => { const a = P(0, 0, -1.8); K.line(g, a[0], a[1], a[0], a[1] + 2.2, OUT, 2.4); for (const sd of [-1, 1]) { const p = P(0, sd * 2.6, 0), q = P(0, sd * 2.6, -2); K.line(g, q[0], q[1], p[0], p[1], OUT, 1.6); K.line(g, q[0], q[1], p[0], p[1], BRASS_D, 0.9); } };
    const finder = () => { const a = at(-3, -3.2, 1.2), b = at(8, -3.2, 1.2); K.line(g, a[0], a[1], b[0], b[1], OUT, 1.9); K.line(g, a[0], a[1], b[0], b[1], BRASS, 1); };
    const main = () => {
      const e = at(-9), o = at(19);
      K.line(g, e[0] + 1, e[1] + 2, o[0] + 1, o[1] + 2, "rgba(0,0,0,.22)", 5.5);
      tube(g, e[0], e[1], o[0], o[1], 1.5, 2.8);
      for (const [u, w] of [[-6.5, 1.9], [0.5, 2.3], [8, 2.6], [15.5, 3.1]]) { const p = at(u), dx = -sf * w, dy = cf * w * 0.62; K.line(g, p[0] - dx, p[1] - dy - w * 0.4, p[0] + dx, p[1] + dy + w * 0.4, BRASS_D, 0.8); }
      const eo = at(19.3); K.ellipse(g, eo[0], eo[1], 1.2 + Math.abs(cf) * 1.6, 2.9, "#6aa8d0", OUT, 0.6); K.ellipse(g, eo[0] - 0.4, eo[1] - 0.6, 0.6, 1.2, "rgba(255,255,255,.6)");
      const ep = at(-9.6); K.circle(g, ep[0], ep[1], 1, "#2a2018", OUT, 0.4);
      const m = at(0); K.circle(g, m[0], m[1] + 0.3, 1.5, "#3a3430", OUT, 0.5); K.circle(g, m[0] - 0.4, m[1], 0.5, BRASS_L);
      if ((t * 0.5) % 1 < 0.1) K.glow(g, eo[0], eo[1], 6, "#ffffff", 0.8);
    };
    // the front half of the gallery rail
    g.beginPath(); g.ellipse(cx, gy - 4.2, 15, 6.3, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 0.8; g.stroke();
    for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI, px = cx + Math.cos(a) * 15; K.line(g, px, gy + Math.sin(a) * 6.3 + 0.2, px, gy - 4.2 + Math.sin(a) * 6.3, "#3a3028", 0.7); }
    yoke();
    if (cf < 0) { main(); finder(); } else { finder(); main(); }
    // the anemometer's cups spin on the dome, the dynamo's flywheel turns
    const ay = WT.gal - 0.5 - 9 - 0.5 - 17, sp = t * (work ? 6 : 3.5);
    for (let i = 0; i < 3; i++) { const a = sp + i / 3 * TAU, ex = cx + Math.cos(a) * 3.6, ey = ay + Math.sin(a) * 1.4; K.line(g, cx, ay, ex, ey, "#3a3028", 0.6); K.circle(g, ex, ey, 0.9, Math.sin(a) > 0 ? BRASS_L : BRASS_D, OUT, 0.3); }
    K.circle(g, cx, ay, 0.6, BRASS_L);
    g.save(); g.translate(41.5, 52.9); g.rotate(t * (work ? 5 : 2.2)); flywheel(g, 0, 0, 2.3); g.restore();
    K.pennant(g, cx - 14.5, WT.gal - 17, col, t, 10, 4.6);
    smoke.push([WT.stack[0] * k, WT.stack[1] * k, work ? 0.7 : 0.35]);
  }
  K.def("watchtower", { body: watchBody, anim: watchAnim });

  // ============================================== Aerodrome (4x4) ==============================================
  // A great barrel-vaulted hangar of riveted iron with a glazed crown, its brick front pierced by a sunburst fanlight
  // over sliding iron doors; a lattice mooring mast with a steam winch at its foot and a pair of hydrogen tanks; and,
  // moored nose-first to the mast and riding above the hangar, a dirigible in doped linen with the owner's colours.
  const AD = { N: 128, x0: 6, x1: 88, ys: 90, ry: 28, D: 36, fy: 118, mast: [109, 70, -4], stack: [118, 66], ship: [58, -4] };
  function aeroBody(g, col, s, v) {
    const N = AD.N; g.save(); g.scale(s / N, s / N);
    const work = v === "work", team = K.alpha(col, 0.38);
    const { x0, x1, ys, ry, D, fy } = AD, cx = (x0 + x1) / 2, rx = (x1 - x0) / 2;
    K.yardConcord(g, N, col);
    // yard: a painted landing ring, crates, a fuel barrow
    g.save(); g.setLineDash([3, 2.4]); K.ellipse(g, 109, 112, 13, 5.4, null, "rgba(240,230,200,.35)", 1.4); g.restore();
    crate(g, 92, 124, 6, 4); crate(g, 98, 125, 5, 3.4); barrel(g, 120, 124, 2.6, 4.4);
    // shadows: the hangar, the mast, the ship's shadow passing over the roof
    K.castBox(g, x0, ys - D - 6, x1 - x0, fy, 40, 0.3);
    g.fillStyle = "rgba(6,8,4,.22)"; g.beginPath(); g.moveTo(AD.mast[0] - 6, AD.mast[1]); g.lineTo(AD.mast[0] + 6, AD.mast[1]); g.lineTo(AD.mast[0] + 30, AD.mast[1] + 22); g.lineTo(AD.mast[0] + 25, AD.mast[1] + 23); g.closePath(); g.fill();
    // ---- the hangar roof: a riveted iron barrel vault seen from the front and above, a glazed strip along its crown ----
    const arch = (dy, rev) => { if (!rev) g.ellipse(cx, ys + dy, rx, ry, 0, Math.PI, TAU); else g.ellipse(cx, ys + dy, rx, ry, 0, TAU, Math.PI, true); };
    const roof = () => { g.beginPath(); g.moveTo(x0, ys); g.lineTo(x0, ys - D); arch(-D); g.lineTo(x1, ys); arch(0, true); g.closePath(); };
    roof(); g.save(); g.clip();
    g.fillStyle = K.pat(g, "iron", 0.55, x0, ys - D - ry); g.fillRect(x0, ys - D - ry - 2, x1 - x0, D + ry + 4);
    g.fillStyle = K.alpha(col, 0.3); g.fillRect(x0, ys - D - ry - 2, x1 - x0, D + ry + 4);
    // corrugations along the barrel and the lighting across its curve
    for (let i = 1; i < 26; i++) { const a = Math.PI + i / 26 * Math.PI, px = cx + Math.cos(a) * rx, py = ys + Math.sin(a) * ry; K.line(g, px, py, px, py - D, i % 2 ? "rgba(255,240,210,.12)" : "rgba(0,0,0,.18)", 1.2, "butt"); }
    const lg = g.createLinearGradient(x0, 0, x1, 0); lg.addColorStop(0, "rgba(255,236,200,.3)"); lg.addColorStop(0.35, "rgba(255,236,200,.08)"); lg.addColorStop(0.62, "rgba(0,0,0,.12)"); lg.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = lg; g.fillRect(x0, ys - D - ry - 2, x1 - x0, D + ry + 4);
    // the glazed crown
    const ga = Math.PI * 1.4, gb = Math.PI * 1.56, gp = (a, dy) => [cx + Math.cos(a) * rx, ys + Math.sin(a) * ry + dy];
    const G0 = gp(ga, 0), G1 = gp(gb, 0), G2 = gp(gb, -D), G3 = gp(ga, -D);
    g.beginPath(); g.moveTo(...G0); g.lineTo(...G1); g.lineTo(...G2); g.lineTo(...G3); g.closePath();
    const gg = g.createLinearGradient(0, G2[1], 0, G0[1]); gg.addColorStop(0, "#9ac0d0"); gg.addColorStop(0.5, "#d8f0f0"); gg.addColorStop(1, "#5a7a88"); g.fillStyle = gg; g.fill();
    g.save(); g.clip(); const wg = g.createRadialGradient(cx, ys - D / 2 - ry, 0, cx, ys - D / 2 - ry, 30); wg.addColorStop(0, work ? "rgba(255,200,110,.6)" : "rgba(255,200,110,.25)"); wg.addColorStop(1, "rgba(255,160,60,0)"); g.fillStyle = wg; g.fillRect(x0, ys - D - ry, x1 - x0, D + 10); g.restore();
    for (let i = 0; i <= 11; i++) { const dy = -D * i / 11; K.line(g, gp(ga, dy)[0], gp(ga, dy)[1], gp(gb, dy)[0], gp(gb, dy)[1], "#2a2622", 0.8, "butt"); }
    K.line(g, ...gp((ga + gb) / 2, 0), ...gp((ga + gb) / 2, -D), "rgba(30,28,26,.8)", 0.6, "butt");
    g.beginPath(); g.moveTo(...G0); g.lineTo(...G1); g.lineTo(...G2); g.lineTo(...G3); g.closePath(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
    // ribs: iron arches with rivets every few metres
    for (let i = 1; i < 6; i++) { g.beginPath(); arch(-D * i / 6); g.strokeStyle = "rgba(20,16,12,.55)"; g.lineWidth = 1.6; g.stroke(); g.beginPath(); g.ellipse(cx, ys - D * i / 6 - 0.8, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.45); g.strokeStyle = "rgba(255,240,210,.22)"; g.lineWidth = 0.5; g.stroke(); }
    g.restore();
    roof(); g.strokeStyle = OUT; g.lineWidth = 1.1; g.stroke();
    // ventilator cowls riding the roof
    for (const [vx, vy] of [[24, ys - D - ry + 18], [70, ys - D - ry + 16]]) { K.cylinder(g, vx, vy + 4, 2, 5, "#5a5650", { cap: false }); K.ellipse(g, vx - 0.6, vy - 1.6, 2.8, 2.4, "#6a6660", OUT, 0.6); K.ellipse(g, vx - 1.3, vy - 1.4, 1.6, 1.5, "#120e0a"); }
    // ---- the front: brick under the arch, stone piers, a riveted girder over the door, a sunburst fanlight ----
    g.save(); g.beginPath(); g.moveTo(x0, fy); g.lineTo(x0, ys); arch(0); g.lineTo(x1, fy); g.closePath(); g.clip();
    g.fillStyle = K.pat(g, "brick", 0.6, x0, ys - ry); g.fillRect(x0, ys - ry, x1 - x0, fy - ys + ry);
    K.lightFace(g, x0, ys - ry, x1 - x0, fy - ys + ry);
    g.restore();
    g.beginPath(); g.moveTo(x0, fy); g.lineTo(x0, ys); arch(0); g.lineTo(x1, fy); g.strokeStyle = OUT; g.lineWidth = 1.1; g.stroke();
    // the arch's iron rim
    g.beginPath(); g.ellipse(cx, ys + 1.2, rx - 1.2, ry - 1.2, 0, Math.PI, TAU); g.strokeStyle = OUT; g.lineWidth = 3.2; g.stroke(); g.strokeStyle = "#4a4640"; g.lineWidth = 2.2; g.stroke();
    for (let i = 1; i < 20; i++) { const a = Math.PI + i / 20 * Math.PI; K.circle(g, cx + Math.cos(a) * (rx - 1.2), ys + 1.2 + Math.sin(a) * (ry - 1.2), 0.45, "#d8b870"); }
    // fanlight: a half wheel of glass with radiating iron bars and a brass hub in the owner's colour
    const fcx = cx, fcy = 83, frx = 25, fry = 19;
    g.beginPath(); g.ellipse(fcx, fcy, frx + 2, fry + 2, 0, Math.PI, TAU); g.closePath(); g.fillStyle = "#d8ccb0"; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
    g.beginPath(); g.ellipse(fcx, fcy, frx, fry, 0, Math.PI, TAU); g.closePath();
    const fg = g.createLinearGradient(0, fcy - fry, 0, fcy); if (work) { fg.addColorStop(0, "#ffe0a0"); fg.addColorStop(1, "#d8782c"); } else { fg.addColorStop(0, "#8ab0c0"); fg.addColorStop(0.5, "#cfe6ea"); fg.addColorStop(1, "#3a5462"); }
    g.fillStyle = fg; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.moveTo(fcx - 20, fcy); g.lineTo(fcx - 6, fcy - fry); g.lineTo(fcx, fcy - fry); g.lineTo(fcx - 14, fcy); g.fill(); g.restore();
    for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI; K.line(g, fcx + Math.cos(a) * 5, fcy + Math.sin(a) * 4, fcx + Math.cos(a) * frx, fcy + Math.sin(a) * fry, "#2a2622", i % 3 ? 0.7 : 1.1); }
    g.beginPath(); g.ellipse(fcx, fcy, frx * 0.6, fry * 0.6, 0, Math.PI, TAU); g.strokeStyle = "#2a2622"; g.lineWidth = 0.8; g.stroke();
    g.beginPath(); g.ellipse(fcx, fcy, frx, fry, 0, Math.PI, TAU); g.closePath(); g.strokeStyle = "#2a2622"; g.lineWidth = 1.4; g.stroke();
    g.beginPath(); g.ellipse(fcx, fcy, 6, 5, 0, Math.PI, TAU); g.closePath(); g.fillStyle = BRASS; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    gear(g, fcx, fcy - 1.6, 3, 10, "#d8b060"); K.circle(g, fcx, fcy - 1.6, 1.2, col);
    // the door girder with the owner's colour along its web
    K.wall(g, 18, 83, 58, 89, "iron", { scale: 0.4, ao: false });
    K.line(g, 18.5, 86, 75.5, 86, col, 2, "butt"); K.line(g, 18.5, 86.8, 75.5, 86.8, "rgba(0,0,0,.3)", 0.5, "butt");
    K.rivets(g, 19.5, 84.2, 74.5, 84.2, 22, "#d8c090"); K.rivets(g, 19.5, 88, 74.5, 88, 22, "#d8c090");
    // the doorway: shut on riveted iron leaves while idle; while it builds they stand open on a lit hangar
    const dx0 = 20, dx1 = 74, dyt = 89;
    if (work) {
      const hg = g.createLinearGradient(0, dyt, 0, fy); hg.addColorStop(0, "#3a2614"); hg.addColorStop(0.55, "#a8602a"); hg.addColorStop(1, "#ffd090"); g.fillStyle = hg; g.fillRect(dx0, dyt, dx1 - dx0, fy - dyt);
      g.save(); g.beginPath(); g.rect(dx0, dyt, dx1 - dx0, fy - dyt); g.clip();
      for (let k = dx0 + 4; k < dx1; k += 8) K.line(g, k, dyt, k, fy, "rgba(40,20,6,.35)", 1, "butt");
      for (const lx of [cx - 14, cx + 14]) { K.line(g, lx, dyt, lx, dyt + 4, "#1a1008", 0.7); K.poly(g, [[lx - 2, dyt + 4], [lx + 2, dyt + 4], [lx + 1.2, dyt + 6], [lx - 1.2, dyt + 6]], "#3a2a18"); }
      K.ellipse(g, cx, fy - 1, 24, 3, "rgba(255,220,150,.35)");
      g.restore();
      for (const [a, b] of [[dx0 - 2, dx0 + 5], [dx1 - 5, dx1 + 2]]) { K.wall(g, a, dyt, b - a, fy, "iron", { scale: 0.4, ao: false }); }
    } else {
      for (const [a, b] of [[dx0, cx], [cx, dx1]]) {
        K.wall(g, a, dyt, b - a, fy, "iron", { scale: 0.45, ao: false });
        K.line(g, a + 1, dyt + 1, b - 1, fy - 1, "rgba(20,16,12,.55)", 1.4); K.line(g, a + 1, fy - 1, b - 1, dyt + 1, "rgba(20,16,12,.55)", 1.4);
        K.line(g, a + 1, dyt + 1.5, b - 1, fy - 0.5, "rgba(255,240,210,.12)", 0.5);
        K.rrect(g, a + 0.8, dyt + 0.8, b - a - 1.6, fy - dyt - 1.6, 0.5, null, "rgba(20,16,12,.7)", 1);
      }
      K.rrect(g, cx + 6, fy - 11, 6, 11, 0.5, "#2a2622", OUT, 0.6); K.circle(g, cx + 10.6, fy - 5.5, 0.6, BRASS_L);    // wicket door
      K.line(g, cx, dyt, cx, fy, OUT, 1.2);
    }
    K.line(g, dx0 - 3, dyt - 0.5, dx1 + 3, dyt - 0.5, "#1a1612", 1, "butt");                     // door track
    for (let x = dx0; x <= dx1; x += 9) K.circle(g, x, dyt + 0.5, 0.9, "#6a6660", OUT, 0.4);
    // stone piers at the corners, with brass lamps
    for (const px of [x0, x1 - 7]) { K.wall(g, px, ys - 6, 7, fy, "ashlar", { scale: 0.45 }); quoinsV(g, px + 1.5, ys - 6, fy); K.moulding(g, px - 1, ys - 8, 9, 2.6, "#d8ccb0"); K.cone(g, px + 3.5, ys - 8, 3.2, 6, "copper", { scale: 0.4 }); if (px > x0) K.circle(g, px + 3.5, ys - 14.4, 0.9, BRASS_L, OUT, 0.4); }
    K.moulding(g, x0 - 1, fy - 3, x1 - x0 + 2, 3, "#a89c84");
    for (const lx of [x0 + 10, x1 - 10]) { K.line(g, lx, 98, lx + 2, 98, "#2a2420", 0.9); K.rrect(g, lx - 1.4, 95, 2.8, 4, 0.5, "#ffd890", OUT, 0.5); K.poly(g, [[lx - 2, 95], [lx, 93.4], [lx + 2, 95]], BRASS, OUT, 0.4); }
    K.contact(g, x0, fy, x1 - x0, 4, 0.4);
    // ---- the mast: a lattice tower on a stone pad, a gallery and the mooring cup at its head ----
    const [mx, mb, mt] = AD.mast;
    K.top(g, mx - 9, mb - 4, 18, mb + 3, "ashlar", { scale: 0.4 });
    lattice(g, mx - 9, mx + 9, mb, mx - 3.5, mx + 3.5, mt + 4, 11, "#4a4640", 1.9);
    // the ladder cage up its middle
    K.line(g, mx, mb, mx, mt + 4, "rgba(30,26,22,.7)", 0.6);
    // the head: a riveted platform and a brass rail
    K.ellipse(g, mx, mt + 4, 6.5, 2.7, "#4a4640", OUT, 0.7);
    K.line(g, mx - 6.5, mt + 4, mx - 6.5, mt + 1.4, BRASS, 0.6); K.line(g, mx + 6.5, mt + 4, mx + 6.5, mt + 1.4, BRASS, 0.6);
    g.beginPath(); g.ellipse(mx, mt + 1.4, 6.5, 2.7, 0, Math.PI, TAU); g.strokeStyle = BRASS; g.lineWidth = 0.6; g.stroke();
    // hydrogen pipe up the mast from the tanks; the winch cable
    K.pipe(g, mx + 4.5, 106, mx + 4.5, mb - 2, 0.8, "#9a6a34", { flanges: 2 });
    // ---- the steam winch house at the mast foot ----
    K.castBox(g, 92, 74, 32, 94, 14, 0.25);
    K.gable(g, 92, 72, 32, 82, 4, "slate", { tint: team, scale: 0.5 });
    K.wall(g, 92, 82, 32, 94, "brick", { scale: 0.5 });
    K.win(g, 96, 85, 4, 5, { arched: true }); K.door(g, 106, 94, 6, 9, { arched: false, frame: "#b8ae98", steps: false, wood: "#3a2a1c" });
    K.cylinder(g, AD.stack[0], 76, 1.6, 10, "iron", { scale: 0.35, cap: "#1a1614" }); K.ellipse(g, AD.stack[0], 66, 1.6, 0.65, "#050404"); bandRing(g, AD.stack[0], 70, 1.65, BRASS_D);
    // the winch drum and its flywheel on the house's front, the cable climbing the mast
    drum(g, 112, 90.5, 8, 4.6, "iron");
    K.line(g, 116, 88.4, mx + 1, mt + 8, "rgba(26,22,18,.75)", 0.6);
    // ---- two hydrogen tanks, riveted, banded, gauged ----
    for (const [tx, h] of [[100, 15], [117, 13]]) {
      K.castEllipse(g, tx, 118, 5.5, 2.3, h, 0.25);
      K.cylinder(g, tx, 118, 5.5, h, "iron", { scale: 0.4, cap: false, tint: "rgba(120,140,150,.15)" });
      K.dome(g, tx, 118 - h, 5.5, 4, "iron", { scale: 0.4 });
      bandRing(g, tx, 118 - h * 0.35, 5.55, "#2a2622"); bandRing(g, tx, 118 - h * 0.75, 5.55, "#2a2622");
      K.gauge(g, tx - 2, 118 - h * 0.55, 1.4);
      K.circle(g, tx, 118 - h - 3.4, 1, "#7a1a10", OUT, 0.4);
    }
    K.pipe(g, 100, 108, 113.5, 108, 0.7, "#9a6a34", { flanges: 1 }); valve(g, 108.5, 108.2, 1.7);
    // brass lamp posts at the doors (the left pier carries the flagstaff)
    K.flagpole(g, x0 + 3.5, ys - 15, 13);
    for (const x of [13, 81]) lampPost(g, x, 124, 13);
    g.restore();
  }
  // the dirigible, painted once into a sprite: doped linen envelope with panel seams, brass nose cap, the owner's
  // colours on a band and on the fins, a long gondola with lit windows and a little funnel, engine nacelles
  function shipSprite(g, col) {
    const L = 46, Hh = 14;
    const env = () => { g.beginPath(); g.moveTo(L, 0); g.bezierCurveTo(L, -Hh * 0.78, L * 0.6, -Hh, 0, -Hh); g.bezierCurveTo(-L * 0.62, -Hh, -L * 0.92, -Hh * 0.6, -L, 0); g.bezierCurveTo(-L * 0.92, Hh * 0.6, -L * 0.62, Hh, 0, Hh); g.bezierCurveTo(L * 0.6, Hh, L, Hh * 0.78, L, 0); g.closePath(); };
    // tail fins behind the envelope: the upper one, then the far horizontal one
    K.poly(g, [[-L + 4, -3], [-L - 2, -Hh - 6], [-L + 12, -Hh - 2], [-L + 16, -5]], K.shade(col, -0.15), OUT, 0.8);
    K.line(g, -L + 1, -Hh - 3, -L + 12, -Hh - 1, "rgba(255,240,210,.5)", 0.6);
    K.poly(g, [[-L + 8, -1], [-L - 4, -6], [-L - 6, -2], [-L + 6, 2]], K.shade(col, -0.35), OUT, 0.7);
    // rigging lines to the gondola (behind the hull)

    // envelope
    env(); g.save(); g.clip();
    const lg = g.createLinearGradient(0, -Hh, 0, Hh); lg.addColorStop(0, "#f2e6c4"); lg.addColorStop(0.35, "#d8c8a0"); lg.addColorStop(1, "#6a5a40"); g.fillStyle = lg; g.fillRect(-L - 2, -Hh - 2, L * 2 + 4, Hh * 2 + 4);
    for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, i * Hh * 0.55, L, 0); g.strokeStyle = "rgba(90,70,40,.35)"; g.lineWidth = 0.5; g.stroke(); }
    for (let x = -L + 6; x < L; x += 6.5) { g.beginPath(); g.moveTo(x, -Hh); g.quadraticCurveTo(x + 1.5, 0, x, Hh); g.strokeStyle = "rgba(90,70,40,.3)"; g.lineWidth = 0.6; g.stroke(); }
    // the owner's colour: a broad band amidships, with brass edges
    g.fillStyle = col; g.fillRect(-10, -Hh - 1, 9, Hh * 2 + 2);
    g.fillStyle = "rgba(255,240,210,.25)"; g.fillRect(-10, -Hh - 1, 9, Hh * 0.7);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(-10, Hh * 0.2, 9, Hh);
    K.line(g, -10, -Hh, -10, Hh, BRASS, 0.8); K.line(g, -1, -Hh, -1, Hh, BRASS, 0.8);
    // light and a sky glint along the top
    const rg = g.createRadialGradient(-L * 0.3, -Hh * 0.7, 2, -L * 0.1, 0, L * 0.9); rg.addColorStop(0, "rgba(255,252,236,.5)"); rg.addColorStop(0.4, "rgba(255,250,230,.05)"); rg.addColorStop(1, "rgba(30,20,10,.35)"); g.fillStyle = rg; g.fillRect(-L - 2, -Hh - 2, L * 2 + 4, Hh * 2 + 4);
    g.restore();
    env(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    // brass nose cap with its mooring spike
    g.save(); env(); g.clip(); g.beginPath(); g.ellipse(L, 0, 7, Hh, 0, 0, TAU); const ng = g.createLinearGradient(L - 7, -Hh, L, Hh); ng.addColorStop(0, "#ffe2a0"); ng.addColorStop(0.5, BRASS); ng.addColorStop(1, "#5a3a10"); g.fillStyle = ng; g.fill(); g.restore();
    g.beginPath(); g.ellipse(L, 0, 7, Hh, 0, Math.PI * 0.5, Math.PI * 1.5); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    // near fins: the lower one and the near horizontal one, striped in the owner's colour
    K.poly(g, [[-L + 4, 3], [-L - 2, Hh + 6], [-L + 12, Hh + 2], [-L + 16, 5]], K.shade(col, -0.3), OUT, 0.8);
    K.poly(g, [[-L + 9, 2], [-L - 3, 6], [-L - 1, 10], [-L + 13, 5]], K.shade(col, 0.05), OUT, 0.8);
    K.line(g, -L + 1, 7.2, -L + 11, 4.5, "rgba(255,240,200,.75)", 0.8);
    // the gondola: varnished wood and brass, a row of lit windows, a funnel, an observation bay at its prow
    const gy = Hh + 2.5;
    for (const [x0, x1] of [[-20, -15], [-8, -9], [4, 2], [16, 12]]) { K.line(g, x0, Hh - 1.5, x1, gy + 0.5, OUT, 1.1); K.line(g, x0, Hh - 1.5, x1, gy + 0.5, "#6a5a40", 0.5); }
    K.rrect(g, -17, gy, 32, 6, 2.5, "#7a5030", OUT, 0.8);
    g.save(); g.beginPath(); g.roundRect(-17, gy, 32, 6, 2.5); g.clip(); g.fillStyle = K.pat(g, "planks", 0.25, -17, gy); g.globalAlpha = 0.5; g.fillRect(-17, gy, 32, 6); g.globalAlpha = 1;
    const gg2 = g.createLinearGradient(0, gy, 0, gy + 6); gg2.addColorStop(0, "rgba(255,240,210,.3)"); gg2.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = gg2; g.fillRect(-17, gy, 32, 6); g.restore();
    K.line(g, -16, gy + 0.6, 14, gy + 0.6, BRASS, 0.7);
    for (let i = 0; i < 7; i++) K.rrect(g, -13 + i * 3.6, gy + 1.8, 2, 2.2, 0.5, "#ffd88a", "rgba(60,30,10,.8)", 0.4);
    K.poly(g, [[15, gy + 0.3], [19, gy + 2], [19, gy + 4.5], [15, gy + 6]], "#9ac0d0", OUT, 0.6);
    K.cylinder(g, -12, gy + 0.5, 1, 3.5, "#2a2420", { cap: "#0a0806" }); bandRing(g, -12, gy - 1.5, 1.05, BRASS);
    // engine nacelles on outriggers, either side (props in anim)
    for (const [nx, ny] of [[-6, gy - 1.5], [-6, gy + 7]]) { K.line(g, nx + 2, gy + 3, nx, ny, "#3a3028", 0.7); K.rrect(g, nx - 5, ny - 1.4, 7, 2.8, 1.3, "#5a5650", OUT, 0.6); K.line(g, nx - 4, ny - 0.6, nx + 1, ny - 0.6, "rgba(255,255,255,.3)", 0.4); }
  }
  function aeroAnim(g, col, s, t, x, smoke, v) {
    const N = AD.N, k = s / N; g.scale(k, k);
    const work = (x.fl || 0) & 64, [mx, mb, mt] = AD.mast;
    // in the open hangar: the craft taking shape, a hook on the crane rail, welding sparks
    if (v === "work") {
      const cx = (AD.x0 + AD.x1) / 2, fy = AD.fy, ak = x.qk && !isResearch(x.qk) ? x.qk : "gyro", p = qFrac(x, t);
      g.save(); g.beginPath(); g.rect(22, 89, 50, fy - 89); g.clip();
      const hx = cx + Math.sin(t * 0.7) * 18; K.line(g, hx, 89, hx, 96 + Math.sin(t * 1.3) * 3, "#1a1008", 0.6);
      craftSil(g, ak, cx, fy - 1, ak === "gyro" ? 1.15 : 0.95, p, "#ffd8a0");
      if (ak === "gyro") { const pr = Math.abs(Math.sin(t * 25)) * 12; K.ellipse(g, cx, fy - 1 - 19 * 1.15, pr + 1, 1.2, "rgba(30,18,8,.6)"); }
      const ph = Math.floor(t * 6); if ((t * 6) % 1 < 0.6 && K.hash(ph, 3, 41) < 0.75) { const sx = cx - 12 + K.hash(ph, 4, 41) * 24, sy = fy - 3 - K.hash(ph, 5, 41) * 16 * p; K.glow(g, sx, sy, 5, "#a8d0ff", 0.8); K.circle(g, sx, sy, 0.9, "#ffffff"); }
      g.restore();
    }
    // the moored dirigible rides gently on its mast, weathervaning a little
    const bob = Math.sin(t * 0.8) * 1.1, yaw = Math.sin(t * 0.37) * 0.025, [sx, sy] = AD.ship;
    K.ellipse(g, 76, 48 + bob * 0.3, 36, 6.5, "rgba(6,8,4,.14)");
    g.save(); g.translate(mx - 5, mt + 1); g.rotate(yaw); g.translate(-(mx - 5), -(mt + 1));
    const spr = sprite("ship" + col, k, -56, -26, 112, 52, (q) => shipSprite(q, col));
    g.drawImage(spr, sx - 56, sy - 26 + bob, 112, 52);
    // propellers: blurred discs and a flicker of blades
    for (const [nx, ny] of [[-6, 16.5 - 1.5], [-6, 16.5 + 7]]) { const px = sx + nx - 5.6, py = sy + ny + bob; K.ellipse(g, px, py, 0.9, 3.6, "rgba(60,50,40,.35)"); const a = t * 40; K.line(g, px, py - Math.cos(a) * 3.4, px, py + Math.cos(a) * 3.4, "rgba(40,30,20,.8)", 0.7); }
    // nav lamps
    K.glow(g, sx + 15, sy + 19.5 + bob, 4, "#ffd890", 0.5);
    if ((t * 1.1) % 1 < 0.15) { K.glow(g, sx - 46, sy + bob, 5, "#ff5040", 0.8); }
    g.restore();
    // the mooring cup at the mast head, over the ship's nose; the beacon blinks while it builds
    K.line(g, mx, mt + 4, mx - 4, mt + bob * 0.5, OUT, 2.2); K.line(g, mx, mt + 4, mx - 4, mt + bob * 0.5, "#4a4640", 1.3);
    K.circle(g, mx - 4.5, mt + bob * 0.5, 1.8, BRASS, OUT, 0.6);
    K.cylinder(g, mx, mt + 2, 1.3, 4, "#3a3632", { cap: "#5a5650" });
    if (work ? (t * 1.4) % 1 < 0.5 : (t * 0.5) % 1 < 0.15) { K.glow(g, mx, mt - 3, 7, "#ff5030", 0.8); K.circle(g, mx, mt - 3, 1.1, "#ffc0a0"); } else K.circle(g, mx, mt - 3, 1, "#6a1a10");
    // the winch flywheel turns while it works; a windsock in the owner's colour; lamps; the gondola's funnel and the winch stack
    g.save(); g.translate(121, 90.5); g.rotate(t * (work ? 3 : 0.6)); flywheel(g, 0, 0, 3.4); g.restore();
    K.pennant(g, AD.x0 + 3.5, AD.ys - 28, col, t, 11, 5);
    for (const lx of [13, 81]) K.glow(g, lx, 109.5, 6 + Math.sin(t * 7 + lx) * 0.5, "#ffb860", 0.45);
    smoke.push([AD.stack[0] * k, AD.stack[1] * k, work ? 0.8 : 0.4]);
    smoke.push([(sx - 12) * k, (sy + 14 + bob) * k, -0.2]);
  }
  K.def("aerodrome", { body: aeroBody, anim: aeroAnim, variant: (x) => ((x.fl || 0) & 64 ? "work" : "") });

  // ============================================ Airship Dock (3x3) ============================================
  // A building berth for the great airships: two lattice gantry towers joined by a walkway truss with a travelling
  // crane, the rigid frame of an airship lying in its cradle, half skinned in silvered linen, gas cells bulging
  // through the open bays; behind it a Victorian gasholder in its cast-iron guide frame, and a flanged gas main
  // with valves and a hose feeding the hull.
  const DK = { N: 96, hull: [48, 57, 36, 14], gas: [31, 40, 16], top: 4, stack: [88, 60] };
  function dockHull(g, col, skin) {
    const [hx, hy, rx, ry] = DK.hull;
    const env = () => { g.beginPath(); g.moveTo(hx + rx, hy); g.bezierCurveTo(hx + rx, hy - ry * 0.8, hx + rx * 0.55, hy - ry, hx, hy - ry); g.bezierCurveTo(hx - rx * 0.6, hy - ry, hx - rx, hy - ry * 0.55, hx - rx, hy); g.bezierCurveTo(hx - rx, hy + ry * 0.55, hx - rx * 0.6, hy + ry, hx, hy + ry); g.bezierCurveTo(hx + rx * 0.55, hy + ry, hx + rx, hy + ry * 0.8, hx + rx, hy); g.closePath(); };
    // the dark inside of the frame, gas cells bulging in each bay
    env(); g.save(); g.clip();
    g.fillStyle = "#2a2622"; g.fillRect(hx - rx, hy - ry, rx * 2, ry * 2);
    for (let i = 0; i < 9; i++) {
      const x0 = hx - rx + 3 + i * 7.2, cg = g.createRadialGradient(x0 + 2, hy - 4, 0, x0 + 3.5, hy, 10); cg.addColorStop(0, "#f4ead0"); cg.addColorStop(0.6, "#bcae88"); cg.addColorStop(1, "#5a4e38");
      K.ellipse(g, x0 + 3.6, hy + 0.5, 3.9, ry * 0.86, cg, "rgba(60,50,30,.6)", 0.5);
    }
    // the skin: silvered doped linen from the nose back to `skin`, the owner's colour band near the nose
    const sx = hx + rx - skin * rx * 2;
    g.save(); g.beginPath(); g.rect(sx, hy - ry - 1, hx + rx - sx + 1, ry * 2 + 2); g.clip();
    const sg = g.createLinearGradient(0, hy - ry, 0, hy + ry); sg.addColorStop(0, "#eef0ec"); sg.addColorStop(0.35, "#b8bcb8"); sg.addColorStop(1, "#4a4e50"); g.fillStyle = sg; g.fillRect(sx, hy - ry - 1, hx + rx - sx + 1, ry * 2 + 2);
    for (let x = hx + rx - 4; x > sx; x -= 5.4) K.line(g, x, hy - ry, x, hy + ry, "rgba(60,64,66,.35)", 0.5);
    g.fillStyle = col; g.fillRect(hx + rx * 0.42, hy - ry - 1, 5, ry * 2 + 2); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(hx + rx * 0.42, hy + ry * 0.2, 5, ry);
    g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(hx + rx * 0.42, hy - ry, 5, ry * 0.5);
    g.restore();
    if (skin < 1) { K.line(g, sx, hy - ry, sx, hy + ry, "rgba(240,240,236,.9)", 0.9); }
    // the frame: ring girders and longitudinal stringers over everything that is not yet skinned
    for (let x = hx - rx + 3; x < sx; x += 7.2) { g.beginPath(); g.ellipse(x, hy, 1.6, ry, 0, 0, TAU); g.strokeStyle = "#1a1612"; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = "#8a8a8e"; g.lineWidth = 0.6; g.stroke(); }
    for (const k of [-0.75, -0.4, 0, 0.4, 0.75]) { g.beginPath(); g.moveTo(hx - rx, hy); g.quadraticCurveTo(hx, hy + k * ry * 2.1, hx + rx, hy); g.strokeStyle = "rgba(150,150,156,.7)"; g.lineWidth = 0.6; g.stroke(); }
    const lg = g.createLinearGradient(0, hy - ry, 0, hy + ry); lg.addColorStop(0, "rgba(255,250,235,.18)"); lg.addColorStop(0.5, "rgba(0,0,0,0)"); lg.addColorStop(1, "rgba(0,0,0,.35)"); g.fillStyle = lg; g.fillRect(hx - rx, hy - ry, rx * 2, ry * 2);
    g.restore();
    env(); g.strokeStyle = OUT; g.lineWidth = 1.1; g.stroke();
    // the tail fins' frames at the stern, a brass nose cap at the bow
    K.poly(g, [[hx - rx + 5, hy - ry * 0.6], [hx - rx - 3, hy - ry - 6], [hx - rx + 8, hy - ry - 3], [hx - rx + 13, hy - ry * 0.8]], null, "#5a5a60", 1);
    K.poly(g, [[hx - rx + 5, hy + ry * 0.6], [hx - rx - 3, hy + ry + 6], [hx - rx + 8, hy + ry + 3], [hx - rx + 13, hy + ry * 0.8]], null, "#5a5a60", 1);
    K.line(g, hx - rx + 3, hy - ry - 4, hx - rx + 9, hy - ry * 0.7, "#5a5a60", 0.6); K.line(g, hx - rx + 3, hy + ry + 4, hx - rx + 9, hy + ry * 0.7, "#5a5a60", 0.6);
    g.save(); env(); g.clip(); g.beginPath(); g.ellipse(hx + rx, hy, 5, ry, 0, 0, TAU); const ng = g.createLinearGradient(hx + rx - 5, hy - ry, hx + rx, hy + ry); ng.addColorStop(0, "#ffe2a0"); ng.addColorStop(0.5, BRASS); ng.addColorStop(1, "#5a3a10"); g.fillStyle = ng; g.fill(); g.restore();
    return sx;
  }
  function dockBody(g, col, s, v) {
    const N = DK.N; g.save(); g.scale(s / N, s / N);
    const work = v[0] === "w", skin = work ? +v.slice(1) / 10 : 0.45, team = K.alpha(col, 0.38);
    K.yardConcord(g, N, col);
    // shadows: the gasholder, the gantry
    K.castEllipse(g, DK.gas[0], DK.gas[1], DK.gas[2] + 2, 6, 40, 0.28);
    K.castBox(g, 6, 2, 86, 84, 50, 0.24);
    // ---- the gasholder: guide columns and girder rings round a riveted iron bell ----
    const [gx, gb, gr] = DK.gas, fr = gr + 2.5, ftop = -13, bellTop = 2, fry = fr * 0.42;
    const cols = 10, colAt = (i) => { const a = i / cols * TAU + 0.15; return [gx + Math.cos(a) * fr, Math.sin(a) * fry, Math.sin(a)]; };
    const ring = (y, front) => { g.beginPath(); g.ellipse(gx, y, fr, fry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.strokeStyle = OUT; g.lineWidth = 2.4; g.stroke(); g.strokeStyle = front ? "#5a5650" : "#3a3632"; g.lineWidth = 1.4; g.stroke(); };
    K.ellipse(g, gx, gb, fr + 1.5, fry + 0.8, "#5e584c", OUT, 0.7);                                   // the tank's rim
    for (let i = 0; i < cols; i++) { const [x, dy, sn] = colAt(i); if (sn < 0) { K.line(g, x, gb + dy, x, ftop + dy, OUT, 2); K.line(g, x, gb + dy, x, ftop + dy, "#3a3632", 1.2); } }
    for (const y of [ftop, 12]) ring(y, false);
    K.cylinder(g, gx, gb, gr, gb - bellTop, "iron", { scale: 0.45, cap: false, tint: "rgba(110,140,118,.32)" });
    for (let y = gb - 5; y > bellTop + 2; y -= 5) { g.beginPath(); g.ellipse(gx, y, gr, gr * 0.42, 0, 0.05, Math.PI - 0.05); g.strokeStyle = "rgba(20,18,16,.45)"; g.lineWidth = 0.6; g.stroke(); }
    rivetRing(g, gx, bellTop + 3, gr, 13, "#a8a49c");
    K.ellipse(g, gx, bellTop, gr, gr * 0.42, "#6a6a66", OUT, 0.8);
    K.dome(g, gx, bellTop, gr, 3.2, "iron", { scale: 0.45 });
    K.cylinder(g, gx - 3, bellTop - 2.6, 1.2, 2.4, "#4a4640", { cap: "#2a2622" });
    for (const y of [ftop, 12]) ring(y, true);
    for (let i = 0; i < cols; i++) { const [x, dy, sn] = colAt(i); if (sn >= 0) { K.line(g, x, gb + dy, x, ftop + dy, OUT, 2.2); K.line(g, x, gb + dy, x, ftop + dy, "#6a6660", 1.3); K.line(g, x - 0.4, gb + dy, x - 0.4, ftop + dy, "rgba(255,240,210,.3)", 0.4); K.circle(g, x, ftop + dy - 0.6, 0.9, BRASS, OUT, 0.4); } }
    // lattice bracing between the front columns
    for (let i = 0; i < cols; i++) { const [x0, d0, s0] = colAt(i), [x1, d1, s1] = colAt(i + 1); if (s0 >= 0 && s1 >= 0) { K.line(g, x0, ftop + d0, x1, 12 + d1, "rgba(60,56,50,.8)", 0.5); K.line(g, x1, ftop + d1, x0, 12 + d0, "rgba(60,56,50,.8)", 0.5); } }
    // ---- the retort house of the gas-works behind the berth: brick, a slate roof, furnace-lit windows, a tall chimney ----
    K.castBox(g, 52, 12, 30, 44, 20, 0.22);
    K.gable(g, 52, 10, 28, 24, 5, "slate", { tint: team, scale: 0.5 });
    K.wall(g, 52, 24, 28, 44, "brick", { scale: 0.5 });
    K.winRow(g, 54, 28, 24, 3, 4.5, 8, { arched: true, glass: "#ffc060", glass2: "#c04a10", lintel: "#d8ccb0" });
    K.cylinder(g, 76, 22, 3, 36, "brick", { scale: 0.4, cap: "#1a1614" }); K.ellipse(g, 76, -14, 3, 1.25, "#050404");
    for (const y of [-8, 2, 12]) bandRing(g, 76, y, 3.05, IRON);
    K.moulding(g, 72.5, -15.5, 7, 2, "#b8ae98");
    // ---- the gantry: back legs, the hull and its cradle, then the front legs and the walkway truss ----
    const T = DK.top, L0 = 6, L1 = 82, gbot = 84;
    for (const lx of [L0, L1]) lattice(g, lx + 2, lx + 10, gbot - 8, lx + 3, lx + 9, T - 6, 8, "#3a3632", 1.2);
    K.top(g, 4, T - 9, 88, T - 4, "planks", { scale: 0.3 });
    girder(g, 4, 92, T - 9, 5, "#2a2826");
    // the cradle: timber trestles on a stone bed, the hull resting in it
    K.wall(g, 16, 70, 68, 76, "ashlar", { scale: 0.45 });
    K.top(g, 16, 66, 68, 70, "ashlar", { scale: 0.45 });
    const [hx, hy, rx, ry] = DK.hull;
    for (const tx of [hx - 20, hx, hx + 20]) { K.poly(g, [[tx - 5, 70], [tx + 5, 70], [tx + 3, hy + ry * 0.75], [tx - 3, hy + ry * 0.75]], K.pat(g, "planks", 0.3, tx - 5, 60), OUT, 0.6); }
    dockHull(g, col, skin);
    for (const tx of [hx - 20, hx, hx + 20]) { K.line(g, tx - 4.5, hy + ry - 1, tx + 4.5, hy + ry - 1, "#2a1a0e", 1.6); }
    // scaffold staging along the unskinned flank
    K.line(g, hx - rx + 4, hy + ry + 3, hx + 6, hy + ry + 3, "#6a4a2a", 1.2);
    // front legs and the truss
    for (const lx of [L0, L1]) { lattice(g, lx, lx + 8, gbot, lx + 1, lx + 7, T, 10, "#5a5650", 1.7); K.rrect(g, lx - 1.5, gbot - 3, 11, 4, 0.6, "#8a8272", OUT, 0.6); }
    girder(g, 3, 93, T, 6, "#3a3632");
    K.rrect(g, 3, T + 5.5, 90, 1.6, 0.4, "#2a2826", OUT, 0.4);
    K.line(g, 3.5, T + 3.2, 92.5, T + 3.2, col, 1.4, "butt");
    for (const lx of [L0 + 4, L1 + 4]) { K.rrect(g, lx - 3, T + 7.5, 6, 3, 0.5, "#4a4640", OUT, 0.5); }   // lamp brackets
    // ---- the gas main along the front: from the holder to a valve stand and a hose up to the hull ----
    K.pipe(g, 18, 87, 18, 82, 1.4, "#8a6a3a", { flanges: 0 }); K.ellipse(g, 18, 87, 2.4, 1, "#3a3430", OUT, 0.5);
    K.pipe(g, 18, 82, 74, 82, 1.4, "#8a6a3a", { flanges: 4 });
    valve(g, 34, 82, 2.4); valve(g, 58, 82, 2.4);
    K.gauge(g, 46, 79, 1.8);
    g.beginPath(); g.moveTo(74, 82); g.bezierCurveTo(80, 82, 80, 72, 74, 68); g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = "#5a4a36"; g.lineWidth = 1.6; g.stroke();
    // a little pump house with its stack at the front right, gas bottles racked by the main
    K.castBox(g, 78, 76, 16, 92, 10, 0.25);
    K.gable(g, 78, 72, 16, 80, 3, "slate", { tint: team, scale: 0.45 });
    K.wall(g, 78, 80, 16, 92, "brick", { scale: 0.45 });
    K.win(g, 81, 83, 3.4, 4.5, { arched: true }); K.door(g, 89.5, 92, 5, 7.5, { arched: false, frame: "#b8ae98", steps: false, wood: "#3a2a1c" });
    K.cylinder(g, DK.stack[0], 74, 1.3, 14, "iron", { scale: 0.35, cap: "#1a1614" }); K.ellipse(g, DK.stack[0], 60, 1.3, 0.55, "#050404"); bandRing(g, DK.stack[0], 66, 1.35, BRASS_D);
    for (let i = 0; i < 3; i++) { const bx = 4 + i * 4.2; K.cylinder(g, bx, 92, 1.8, 7, "#4a5a52", { cap: "#7a8a82" }); K.circle(g, bx, 84.2, 0.7, BRASS); }
    crate(g, 30, 91, 6, 4); crate(g, 37, 92, 5, 3.4); barrel(g, 64, 91, 2.4, 4.2);
    K.flagpole(g, 47, T - 9, 12);
    g.restore();
  }
  function dockAnim(g, col, s, t, x, smoke, v) {
    const N = DK.N, k = s / N; g.scale(k, k);
    const work = (x.fl || 0) & 64, T = DK.top, [hx, hy, rx, ry] = DK.hull;
    // the travelling crane: parked while idle; while it works it ferries skin panels along the berth
    const cx = work ? 16 + ((Math.sin(t * 0.4) + 1) / 2) * 64 : 20, hook = work ? hy - ry - 6 + Math.sin(t * 0.9) * 3 : T + 18;
    K.line(g, cx, T + 5, cx, hook, "#1a1612", 0.7);
    K.rrect(g, cx - 4, T - 1.5, 8, 5, 1, BRASS, OUT, 0.7); K.circle(g, cx - 2, T + 3.5, 1, "#2a2622"); K.circle(g, cx + 2, T + 3.5, 1, "#2a2622");
    g.beginPath(); g.arc(cx, hook + 1.6, 1.4, -Math.PI / 2, Math.PI * 0.9); g.strokeStyle = "#1a1612"; g.lineWidth = 0.8; g.stroke();
    if (work) {
      K.rrect(g, cx - 6, hook + 3, 12, 3, 0.5, "#c8ccc8", OUT, 0.6); K.line(g, cx - 6, hook + 3, cx, hook + 1, "#1a1612", 0.4); K.line(g, cx + 6, hook + 3, cx, hook + 1, "#1a1612", 0.4);
      // riveters' sparks along the skin's edge
      const sx = hx + rx - (+v.slice(1) / 10) * rx * 2;
      const ph = Math.floor(t * 7); if ((t * 7) % 1 < 0.6) { const sy = hy + (K.hash(ph, 2, 9) - 0.5) * ry * 1.6; K.glow(g, sx, sy, 5, "#ffd080", 0.8); K.circle(g, sx, sy, 0.9, "#fff6d0"); for (let i = 0; i < 3; i++) { const f = ((t * 3 + i / 3) % 1); K.circle(g, sx + (i - 1) * f * 5, sy + f * f * 9, 0.5, `rgba(255,210,120,${1 - f})`); } }
      for (const lx of [10, 86]) { K.glow(g, lx, T + 10, 9, "#ffd890", 0.5); K.circle(g, lx, T + 10, 1.1, "#ffe8b0"); }
    } else for (const lx of [10, 86]) K.circle(g, lx, T + 10, 1, "#a08040");
    K.pennant(g, 47, T - 21, col, t, 11, 5);
    smoke.push([DK.stack[0] * k, DK.stack[1] * k, work ? 0.8 : 0.4]);
    smoke.push([76 * k, -15 * k, work ? 0.9 : 0.55]);
    smoke.push([(DK.gas[0] - 3) * k, -1 * k, -0.15]);
  }
  K.def("dock", { body: dockBody, anim: dockAnim, variant: (x) => ((x.fl || 0) & 64 ? "w" + Math.round(Math.min(1, Math.max(0.1, x.qp != null && x.qk ? x.qp / 100 : 0.5)) * 10) : "") });

  // ========================================== Landship Slipway (4x4) ==========================================
  // A granite launching way between two great lattice gantries with a travelling crane, a steam donkey engine and a
  // riveting forge behind. The land battleship lies side-on in its cradle and grows as "Complete the Landship" runs:
  // keel and rust-red frames, then riveted plating creeping from stern to bow, the rhomboid tracks wrapped round
  // the hull, and last the bridge, the twin funnels and the bow turret, with welding sparks at the work front.
  const SW = { N: 128, base: 104, L: 16, Rr: 112, hullTop: 60, deck: 12, stack: [104, -10] };
  const slipP = (x) => (x.qk === "landship" ? Math.max(0, Math.min(1, (x.qp || 0) / 100)) : 0);
  const slipWork = (x) => x.qk === "landship" || !!((x.fl || 0) & 64);
  function slipBody(g, col, s, v) {
    const N = SW.N; g.save(); g.scale(s / N, s / N);
    const p = +v.slice(1, 3) / 20, working = v[3] === "w", team = K.alpha(col, 0.38);
    const { base, L, Rr, hullTop, deck } = SW, keel = base - 3;
    K.yardConcord(g, N, col);
    K.castBox(g, 4, 0, 120, base + 4, 60, 0.24);
    // ---- the back of the yard: the long fitting shop, brick under a slate roof, its forge glowing through the doors ----
    K.gable(g, 12, 2, 104, 20, 6, "slate", { tint: team, scale: 0.55 });
    K.wall(g, 12, 20, 104, 40, "brick", { scale: 0.55 });
    K.moulding(g, 11, 19, 106, 2.4, "#d8ccb0");
    K.winRow(g, 16, 24, 40, 4, 5, 10, { arched: true, lintel: "#d8ccb0" });
    K.winRow(g, 84, 24, 20, 2, 5, 10, { arched: true, lintel: "#d8ccb0" });
    // the forge doors: open on the glow of the furnace
    K.door(g, 68, 40, 14, 17, { arched: true, open: true, frame: "#d8ccb0", steps: false });
    g.save(); g.beginPath(); g.rect(61, 24, 14, 16); g.clip(); K.glow(g, 68, 36, 10, "#ff7020", 0.6); K.rrect(g, 63, 34, 10, 6, 0.5, "#3a2418"); K.rrect(g, 64.5, 34.5, 7, 2, 0.5, "#ffb040"); g.restore();
    for (const xx of [56, 80]) { K.wall(g, xx, 20, 4, 40, "ashlar", { scale: 0.4, ao: false }); }
    K.cylinder(g, SW.stack[0], 16, 2.6, 26, "brick", { scale: 0.4, cap: "#1a1614" }); K.ellipse(g, SW.stack[0], -10, 2.6, 1.1, "#050404");
    for (const y of [-4, 6]) bandRing(g, SW.stack[0], y, 2.65, IRON);
    K.chimney(g, 30, 10, 5, 8, { pots: 2 });
    // the launching floor: tarred timber, a rail siding
    K.top(g, 6, 41, 116, base - 6, "planks", { scale: 0.45 });
    g.fillStyle = "rgba(30,20,12,.35)"; g.fillRect(6, 41, 116, base - 47);
    K.contact(g, 12, 40, 104, 4, 0.5);
    for (let i = 0; i < 4; i++) K.rrect(g, 22 + i * 0.6, 48 - i * 1.6, 20, 2, 0.4, i % 2 ? "#5a5c62" : "#6a6c72", OUT, 0.5);
    barrel(g, 108, 50, 2.6, 4); crate(g, 98, 52, 6, 4);
    // ---- gantries (back legs) and the overhead crane girder ----
    const gant = (gx, back) => lattice(g, gx + (back ? 2 : 0), gx + (back ? 10 : 10), base + (back ? -10 : 4), gx + (back ? 3 : 1), gx + (back ? 9 : 9), -2, 12, back ? "#33302c" : "#5a5650", back ? 1.3 : 2);
    gant(2, true); gant(116, true);
    K.top(g, 2, -9, 124, -4, "planks", { scale: 0.3 });
    girder(g, 2, 126, -9, 5, "#2a2826", 8);
    // ---- the granite slipway, its greased ways and timber chocks ----
    K.top(g, 6, base - 6, 116, base, "ashlar", { scale: 0.5 });
    K.wall(g, 6, base, 116, base + 10, "ashlar", { scale: 0.5 });
    for (const y of [base - 4.5, base - 1.5]) { K.line(g, 7, y, 121, y, "#2a2622", 1.6, "butt"); K.line(g, 7, y - 0.5, 121, y - 0.5, "#a8a8ae", 0.7, "butt"); }
    for (let x = 20; x < 112; x += 16) K.wall(g, x, keel - 4, 8, keel + 1, "planks", { scale: 0.3, ao: false });
    // ---- the hull at its stage of completion ----
    const pl = Math.max(0, Math.min(1, (p - 0.12) / 0.45)), tr = Math.max(0, Math.min(1, (p - 0.5) / 0.25)), top = Math.max(0, Math.min(1, (p - 0.72) / 0.22));
    const ribs = Math.min(1, 0.55 + p * 3);
    const outline = (q) => { q.moveTo(L + 6, keel); q.lineTo(L - 2, keel - 22); q.lineTo(L + 12, hullTop); q.lineTo(Rr - 22, hullTop); q.lineTo(Rr + 4, keel - 20); q.lineTo(Rr - 10, keel); q.closePath(); };
    // keel, the far side's frames seen through, and the near frames in red-lead primer, following the hull's lines
    const yTop = (x) => x < L + 12 ? keel - 22 + (hullTop - keel + 22) * Math.max(0, (x - L + 2) / 14) : x < Rr - 22 ? hullTop : hullTop + (keel - 20 - hullTop) * Math.min(1, (x - Rr + 22) / 26);
    const yBot = (x) => x < L + 6 ? keel - 22 * (L + 6 - x) / 8 : x < Rr - 10 ? keel : keel - 20 * Math.min(1, (x - Rr + 10) / 14);
    K.rrect(g, L + 4, keel - 3, Rr - L - 10, 4, 1, "#2a2624", OUT, 0.6);
    const xEnd = L + 2 + (Rr - L) * ribs;
    for (let x = L + 4; x < xEnd; x += 7) K.line(g, x + 2, yBot(x) - 5, x + 2, yTop(x) - deck + 4, "rgba(60,30,20,.55)", 1.4);
    for (let x = L + 4; x < xEnd; x += 7) { const a = yBot(x) - 1, b = yTop(x) + 1; K.line(g, x, a, x, b, "#2a1810", 3); K.line(g, x, a, x, b, "#a84e2a", 1.6); K.line(g, x - 0.5, a, x - 0.5, b, "rgba(255,200,160,.35)", 0.4); }
    for (const h of [0.35, 0.7]) { g.beginPath(); for (let x = L + 4; x <= Math.min(xEnd, Rr + 2); x += 2) { const y = yBot(x) + (yTop(x) - yBot(x)) * h; x === L + 4 ? g.moveTo(x, y) : g.lineTo(x, y); } g.strokeStyle = "#2a1810"; g.lineWidth = 2.4; g.stroke(); g.strokeStyle = "#8a3e22"; g.lineWidth = 1.2; g.stroke(); }
    g.beginPath(); for (let x = L + 4; x <= Math.min(xEnd, Rr + 2); x += 2) { const y = yTop(x) + 1; x === L + 4 ? g.moveTo(x, y) : g.lineTo(x, y); } g.strokeStyle = "#2a1810"; g.lineWidth = 3.2; g.stroke(); g.strokeStyle = "#b85a30"; g.lineWidth = 1.8; g.stroke();
    // the deck beams across the top of the frames (seen from above), as far as the frames reach
    for (let x = L + 14; x < Math.min(Rr - 22, xEnd); x += 7) K.line(g, x, hullTop + 1, x, hullTop - deck + 1, "#7a3a20", 1.2);
    if (pl > 0) {
      const hp = new Path2D(); outline(hp);
      const wx = L - 2 + (Rr + 6 - L) * pl;
      g.save(); g.beginPath(); g.rect(0, -20, wx, 160); g.clip();
      // the deck, seen from above, and the far side's track run behind it
      K.top(g, L + 12, hullTop - deck, Rr - L - 34, hullTop, "iron", { scale: 0.4 });
      // the near side's plates
      g.save(); g.clip(hp);
      g.fillStyle = K.pat(g, "iron", 0.5, L, hullTop); g.fillRect(L - 4, hullTop - 2, Rr - L + 12, keel - hullTop + 4);
      g.fillStyle = K.alpha(K.mix("#5b5c61", col, 0.2), 0.45); g.fillRect(L - 4, hullTop - 2, Rr - L + 12, keel - hullTop + 4);
      K.lightFace(g, L - 4, hullTop, Rr - L + 12, keel - hullTop);
      for (let x = L + 14; x < Rr; x += 12) { K.line(g, x, hullTop, x, keel, "rgba(0,0,0,.35)", 0.9); K.rivets(g, x + 1.4, hullTop + 3, x + 1.4, keel - 3, 7, "#b0b0b8"); }
      K.line(g, L - 4, hullTop + 15, Rr + 8, hullTop + 15, "rgba(0,0,0,.3)", 0.8);
      // brass portholes along the gun deck
      for (let x = L + 20; x < Rr - 16; x += 11) { K.circle(g, x, hullTop + 9, 2.2, BRASS, OUT, 0.6); K.circle(g, x, hullTop + 9, 1.4, working || p > 0.95 ? "#ffd070" : "#2a3440"); }
      if (p > 0.9) { g.fillStyle = K.alpha(col, Math.min(1, (p - 0.9) * 10)); g.fillRect(L - 4, hullTop + 15.5, Rr - L + 12, 3.2); }
      g.restore();
      g.lineWidth = 1.1; g.strokeStyle = OUT; g.stroke(hp);
      g.restore();
      if (pl < 1) K.line(g, wx, hullTop - deck, wx, keel, "rgba(255,220,160,.5)", 0.8);
    }
    if (tr > 0) {
      // the rhomboid track run round the hull side: a heavy link belt, road wheels, a sprocket
      const tp = new Path2D(); outline(tp);
      g.save(); g.beginPath(); g.rect(0, -20, L - 2 + (Rr + 8 - L) * tr, 160); g.clip();
      g.strokeStyle = OUT; g.lineWidth = 8; g.lineJoin = "round"; g.stroke(tp);
      g.strokeStyle = "#3a3a3e"; g.lineWidth = 6.2; g.stroke(tp);
      g.setLineDash([2, 2.4]); g.strokeStyle = "#6a6a70"; g.lineWidth = 5; g.stroke(tp); g.setLineDash([]);
      g.strokeStyle = "rgba(255,240,220,.18)"; g.lineWidth = 1; g.stroke(tp);
      for (let x = L + 16; x < Rr - 12; x += 10.5) { K.circle(g, x, keel - 5, 3.2, "#2a2a2e", OUT, 0.6); K.circle(g, x, keel - 5, 1.1, BRASS_D); }
      K.circle(g, Rr + 1, keel - 20, 4.5, "#2a2a2e", OUT, 0.7); gear(g, Rr + 1, keel - 20, 3.4, 10, "#6a6a70");
      g.restore();
      if (tr >= 1) {
        // the sponson: a half drum of armour with a stubby gun
        K.dome(g, 64, keel - 14, 8, 8, "iron", { scale: 0.4 });
        K.line(g, 68, keel - 20, 78, keel - 22, OUT, 3.2); K.line(g, 68, keel - 20, 78, keel - 22, "#5a5c64", 2);
        K.line(g, 56, keel - 14, 72, keel - 14, col, 1.6, "butt");
      }
    }
    if (top > 0) {
      g.save(); g.globalAlpha = Math.min(1, top * 2); const hh = top;
      // the bridge: a riveted house with brass-rimmed windows
      const by = hullTop - 6, bh = 16 * hh;
      K.top(g, 40, by - bh - 6, 30, by - bh, "iron", { scale: 0.35 });
      K.wall(g, 40, by - bh, 30, by, "iron", { scale: 0.4, tint: K.alpha(col, 0.2) });
      for (let i = 0; i < 5; i++) K.rrect(g, 42 + i * 5.6, by - bh + 3, 3.6, 3 * hh, 0.6, "#ffd88a", BRASS, 0.6);
      // twin funnels banded in the owner's colour
      for (const fx of [48, 60]) { const fh = 22 * hh; K.cylinder(g, fx, by - bh - 3, 3.6, fh, "iron", { scale: 0.35, cap: "#0c0a09" }); bandRing(g, fx, by - bh - 3 - fh * 0.7, 3.65, col); bandRing(g, fx, by - bh - 3 - fh * 0.35, 3.65, BRASS); }
      // the bow turret and its long gun
      if (p > 0.85) {
        K.cylinder(g, 88, hullTop - 3, 7, 5, "iron", { scale: 0.35, cap: "#5a5c62" });
        K.dome(g, 88, hullTop - 8, 7, 4, "iron", { scale: 0.35 });
        K.line(g, 93, hullTop - 9, 116, hullTop - 12, OUT, 3.6); K.line(g, 93, hullTop - 9, 116, hullTop - 12, "#5a5c64", 2.4); K.line(g, 93, hullTop - 9.8, 116, hullTop - 12.8, "rgba(255,255,255,.3)", 0.6);
        K.rrect(g, 114, hullTop - 14.5, 4, 5, 0.6, "#2c2d32", OUT, 0.6);
      }
      g.restore();
    }
    // ---- timber staging along the hull while it is built: poles, plank decks, ladders ----
    if (p < 0.94) {
      for (const sx of [26, 52, 78, 102]) { K.line(g, sx, keel + 3, sx, hullTop - 6, OUT, 2.2); K.line(g, sx, keel + 3, sx, hullTop - 6, "#8a6038", 1.3); }
      for (const y of [keel - 14, hullTop + 4]) { K.rrect(g, 24, y, 80, 2, 0.4, "#9a7048", OUT, 0.6); K.line(g, 25, y + 0.5, 103, y + 0.5, "rgba(255,230,180,.35)", 0.4); }
      for (const [a, b] of [[26, 52], [78, 102]]) { K.line(g, a, keel - 14, b, hullTop + 4, "rgba(90,60,30,.9)", 0.9); }
      for (let y = keel; y > hullTop + 4; y -= 3) K.line(g, 64, y, 68, y, "#6a4a2a", 0.6);
      K.line(g, 64, keel + 2, 64, hullTop + 4, "#6a4a2a", 0.8); K.line(g, 68, keel + 2, 68, hullTop + 4, "#6a4a2a", 0.8);
    }
    // ---- the front gantry legs, their feet, the crane girder's front face, flags ----
    gant(2, false); gant(116, false);
    for (const gx of [2, 116]) K.rrect(g, gx - 2, base + 1, 14, 5, 0.6, "#8a8272", OUT, 0.6);
    girder(g, 0, 128, -4, 7, "#3a3632", 8);
    K.line(g, 1, -0.5, 127, -0.5, col, 1.6, "butt");
    for (const gx of [7, 121]) K.flagpole(g, gx, -9, 12);
    // a capstan winch and chain at the head of the ways, a brass lamp at each gantry foot
    K.cylinder(g, 10, 120, 3.4, 4, "iron", { scale: 0.35, cap: "#5a5650" }); K.circle(g, 10, 116, 1, BRASS);
    K.line(g, 13, 118, 20, keel - 1, "#2a2622", 0.8);
    for (const lx of [16, 112]) lampPost(g, lx, 122, 11);
    g.restore();
  }
  function slipAnim(g, col, s, t, x, smoke, v) {
    const N = SW.N, k = s / N; g.scale(k, k);
    const p = +v.slice(1, 3) / 20, working = v[3] === "w", { L, Rr, hullTop, deck, base } = SW, keel = base - 3;
    const pl = Math.max(0, Math.min(1, (p - 0.12) / 0.45));
    // the crane trolley on the girder, its hook, a plate swinging on it while the hull is worked
    const trol = working ? 64 + Math.sin(t * 0.6) * 38 : 38, hookY = working ? 26 + Math.sin(t * 0.9) * 6 : 14;
    K.line(g, trol, 2, trol, hookY, "#1a1612", 0.8);
    K.rrect(g, trol - 6, -6, 12, 8, 1, BRASS, OUT, 0.7); K.circle(g, trol - 3, 2, 1.3, "#2a2622"); K.circle(g, trol + 3, 2, 1.3, "#2a2622");
    g.beginPath(); g.arc(trol, hookY + 2, 1.8, -Math.PI / 2, Math.PI * 0.9); g.strokeStyle = "#1a1612"; g.lineWidth = 1; g.stroke();
    if (working) {
      const sw = Math.sin(t * 1.3) * 0.08; g.save(); g.translate(trol, hookY + 3); g.rotate(sw);
      K.line(g, 0, 0, -8, 4, "#1a1612", 0.5); K.line(g, 0, 0, 8, 4, "#1a1612", 0.5);
      K.wall(g, -9, 4, 18, 14, "iron", { scale: 0.35, ao: false }); g.restore();
      // welding at the work front, the forge's glow, the gantry lamps
      if (pl > 0 && pl < 1) {
        const wx = L - 2 + (Rr + 6 - L) * pl, wy = hullTop + 6 + ((t * 7) % 1) * 30;
        K.glow(g, wx, wy, 10, "#b4dcff", 0.6 + 0.4 * Math.sin(t * 40)); K.circle(g, wx, wy, 1.6, "#ffffff");
        for (let i = 0; i < 4; i++) { const f = (t * 3 + i * 0.25) % 1; K.circle(g, wx + f * 10 * (i % 2 ? 1 : -1), wy + f * f * 18, 0.9, `rgba(255,210,120,${1 - f})`); }
      } else if (p < 0.12) {
        const wx = L + 6 + ((t * 0.5) % 1) * (Rr - L - 20), wy = keel - 6;
        K.glow(g, wx, wy, 8, "#ffd080", 0.6); K.circle(g, wx, wy, 1.2, "#fff6d0");
      }
    }
    K.glow(g, 68, 34, 10 + Math.sin(t * 5) * 1.2, "#ff9030", working ? 0.5 : 0.25);
    for (const lx of [16, 112]) K.glow(g, lx, 107.5, 6 + Math.sin(t * 7 + lx) * 0.5, "#ffb860", 0.45);
    for (const gx of [7, 121]) K.pennant(g, gx, -21, col, t + gx, 11, 5);
    smoke.push([SW.stack[0] * k, SW.stack[1] * k, working ? 0.9 : 0.5]);
    smoke.push([30 * k, -1 * k, working ? 0.6 : 0.3]);
    if (p >= 0.94) for (const fx of [48, 60]) smoke.push([fx * k, (hullTop - 6 - 16 - 3 - 22) * k, 0.6]);
  }
  K.def("slipway", { body: slipBody, anim: slipAnim, variant: (x) => "p" + String(Math.round(slipP(x) * 20)).padStart(2, "0") + (slipWork(x) ? "w" : "") });
})();
