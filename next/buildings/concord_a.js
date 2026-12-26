// Brass & Aether, building proposal: Brass Concord set A (tenement, pump, barracks, academy, foundry, heavy foundry,
// engineering works, marksman lodge). Steampunk, Victorian industrial. Each is authored at its native footprint
// (size x 32 px) and scaled to s, on the shared toolkit B2 (K) and the Concord parts K.cp.
(() => {
  "use strict";
  const K = B2, { TAU, OUT } = K;
  const cp = new Proxy({}, { get: (_, k) => K.cp[k] });     // exemplars.js may load after this file: look the parts up when drawing
  const BRASS = "#c99a4a", BRASS_L = "#f0d090", BRASS_D = "#7a5a24", IRON = "#3e3a36", IRON_L = "#6a6660", COP = "#b07a3a", CREAM = "#d8ccb0", STONE = "#cfc2a4";
  const AETH = "#7ff6e6";

  // =============================================== shared helpers ===============================================
  // a brick smokestack with riveted iron bands and a flared iron crown; returns the mouth's y
  function stack(g, x, foot, r, h, o = {}) {
    K.cylinder(g, x, foot, r, h, o.mat || "brick", { scale: o.scale || 0.55, cap: "#1b1714", tint: o.tint });
    const top = foot - h;
    for (let y = top + 7; y < foot - 4; y += o.band || 9) cp.bandRing(g, x, y, r + 0.2, IRON);
    K.cylinder(g, x, top + 4, r + 1.2, 4, "iron", { scale: 0.5, cap: "#0c0a09" });
    K.ellipse(g, x, top, r * 0.8, r * 0.32, "#060505");
    return top;
  }
  // a riveted iron plate wall with seam straps
  function ironWall(g, x, top, w, bot, o = {}) {
    K.wall(g, x, top, w, bot, "iron", { scale: o.scale || 0.6, tint: o.tint, ao: o.ao });
    const st = o.step || 12;
    for (let xx = x + st; xx < x + w - 2; xx += st) {
      K.line(g, xx, top + 1, xx, bot - 1, "rgba(0,0,0,.4)", 1.3, "butt"); K.line(g, xx - 0.8, top + 1, xx - 0.8, bot - 1, "rgba(255,240,210,.14)", 0.5, "butt");
      for (let y = top + 2.5; y < bot - 1; y += 3.2) K.circle(g, xx + 1.3, y, 0.48, "#a8a298");
    }
  }
  // a girder: two chords and a zig-zag web, from (x0,y0) to (x1,y1), depth d (toward screen-up for horizontal runs)
  function truss(g, x0, y0, x1, y1, d, col = "#4a4640", lw = 1.2) {
    const L = Math.hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / L * d, ny = -(x1 - x0) / L * d, n = Math.max(2, Math.round(L / (d * 1.1)));
    const P = (k, up) => [x0 + (x1 - x0) * k + (up ? nx : 0), y0 + (y1 - y0) * k + (up ? ny : 0)];
    g.beginPath(); for (let i = 0; i < n; i++) { const a = P(i / n, i % 2), b = P((i + 1) / n, (i + 1) % 2); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
    g.strokeStyle = OUT; g.lineWidth = lw + 0.8; g.stroke(); g.strokeStyle = col; g.lineWidth = lw * 0.7; g.stroke();
    for (const up of [0, 1]) { const a = P(0, up), b = P(1, up); K.line(g, a[0], a[1], b[0], b[1], OUT, lw + 1.2, "butt"); K.line(g, a[0], a[1], b[0], b[1], col, lw, "butt"); K.line(g, a[0], a[1] - 0.35, b[0], b[1] - 0.35, "rgba(255,240,210,.3)", 0.4, "butt"); }
  }
  // hazard stripes
  function hazard(g, x, y, w, h) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = "#d8a820"; g.fillRect(x, y, w, h);
    for (let k = -h * 2; k < w + h; k += h * 1.6) K.poly(g, [[x + k, y + h], [x + k + h * 0.8, y], [x + k + h * 1.6, y], [x + k + h * 0.8, y + h]], "#1a1612");
    g.restore(); g.strokeStyle = OUT; g.lineWidth = 0.6; g.strokeRect(x, y, w, h);
  }
  // a gear with teeth, spokes and a hub, rotated by a (lit from the top-left whatever its angle)
  function gearPath(g, r, n, ti = 0.8) {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? r * ti : r, a0 = a - TAU / (n * 4) * 0.55, a1 = a + TAU / (n * 4) * 0.55; g.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr); g.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr); }
    g.closePath();
  }
  function bigGear(g, cx, cy, r, n, c, a = 0, o = {}) {
    const sp = o.spokes == null ? (r > 6 ? 5 : 0) : o.spokes;
    g.save(); g.translate(cx + 0.6, cy + 0.8); g.rotate(a); gearPath(g, r, n); g.fillStyle = "rgba(0,0,0,.4)"; g.fill(); g.restore();
    g.save(); g.translate(cx, cy); g.rotate(a); gearPath(g, r, n); g.rotate(-a);
    const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, K.shade(c, 0.45)); gr.addColorStop(0.5, c); gr.addColorStop(1, K.shade(c, -0.5));
    g.fillStyle = gr; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.6; g.stroke();
    if (sp) {
      K.circle(g, 0, 0, r * 0.66, o.back || "#1a120a");
      g.rotate(a);
      for (let i = 0; i < sp; i++) { const b = i / sp * TAU; K.line(g, 0, 0, Math.cos(b) * r * 0.7, Math.sin(b) * r * 0.7, K.shade(c, -0.15), r * 0.16, "butt"); }
      g.rotate(-a);
      K.circle(g, 0, 0, r * 0.66, null, K.shade(c, -0.35), 0.6);
    }
    K.circle(g, 0, 0, r * 0.26, K.shade(c, 0.1), OUT, 0.5); K.circle(g, -r * 0.06, -r * 0.06, r * 0.1, K.shade(c, 0.6));
    g.restore();
  }
  // a little figure, feet at (x, y): a coat in `coat`, a shako, and (optionally) a shouldered rifle
  function figure(g, x, y, coat, o = {}) {
    K.ellipse(g, x + 1.4, y + 0.3, 2.2, 0.7, "rgba(0,0,0,.3)");
    const st = o.step || 0;
    K.line(g, x - 0.6, y - 2.4, x - 0.6 - st, y, "#1e1a22", 1.1); K.line(g, x + 0.6, y - 2.4, x + 0.6 + st, y, "#1e1a22", 1.1);
    K.rrect(g, x - 1.5, y - 5.6, 3, 3.6, 0.9, coat, OUT, 0.4);
    K.line(g, x - 1.2, y - 3.6, x + 1.2, y - 3.6, "#e8d8a8", 0.5, "butt");
    K.circle(g, x, y - 6.6, 1.05, "#e2b88e", OUT, 0.3);
    K.rrect(g, x - 1, y - 9, 2, 2.1, 0.3, o.hat || "#1a1a22");
    if (o.rifle) { K.line(g, x + 1.5, y - 3, x + 2.3, y - 9.5, "#3a2a18", 0.7); K.line(g, x + 2.2, y - 9, x + 2.4, y - 10.5, "#b8b8c0", 0.4); }
  }
  // a riveted vertical boiler / tank: a cylinder with rivet bands and a domed or flat cap
  function tank(g, cx, foot, r, h, mat, o = {}) {
    K.cylinder(g, cx, foot, r, h, mat, { scale: o.scale || 0.5, cap: o.cap || K.shade(mat === "copper" ? COP : "#5a5650", -0.1), tint: o.tint });
    const top = foot - h, n = o.bands || Math.max(1, Math.floor(h / 9));
    for (let i = 1; i <= n; i++) { const y = top + h * i / (n + 1); g.beginPath(); g.ellipse(cx, y, r, r * 0.42, 0, 0, Math.PI); g.strokeStyle = "rgba(30,16,8,.55)"; g.lineWidth = 0.9; g.stroke(); for (let k = -3; k <= 3; k++) K.circle(g, cx + k * r * 0.27, y + Math.sqrt(Math.max(0, 1 - (k * 0.27) ** 2)) * r * 0.42 - 0.6, 0.42, "#f0d090"); }
    return top;
  }
  // a pipe run along a list of points, with elbow knuckles at the bends
  function pipeRun(g, pts, r, col = COP, fl) {
    for (let i = 0; i + 1 < pts.length; i++) K.pipe(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r, col, { flanges: fl == null ? undefined : fl });
    for (let i = 1; i + 1 < pts.length; i++) { K.circle(g, pts[i][0], pts[i][1], r * 1.25, K.shade(col, -0.15), OUT, 0.6); K.circle(g, pts[i][0] - r * 0.35, pts[i][1] - r * 0.35, r * 0.45, "rgba(255,240,200,.45)"); }
  }
  // a brass steam whistle
  function whistle(g, x, y, h = 6) {
    K.line(g, x, y, x, y - h * 0.4, "#5a4a3a", 1.2);
    K.cylinder(g, x, y - h * 0.4, 1.6, h * 0.6, BRASS, { cap: BRASS_D });
    K.cone(g, x, y - h, 1.8, 1.6, BRASS);
  }
  // a gas lamp on a wall bracket
  function wallLamp(g, x, y, dir = 1) {
    K.line(g, x, y, x + dir * 3, y, "#1e1a16", 0.9); K.line(g, x + dir * 3, y, x + dir * 3, y + 1.2, "#1e1a16", 0.6);
    K.rrect(g, x + dir * 3 - 1.4, y + 1.2, 2.8, 3.2, 0.6, "#ffd890", OUT, 0.5);
    K.poly(g, [[x + dir * 3 - 1.9, y + 1.3], [x + dir * 3, y - 0.4], [x + dir * 3 + 1.9, y + 1.3]], BRASS, OUT, 0.4);
  }
  // sandbags
  function sandbags(g, x, y, n, rows = 2) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < n - j; i++) {
      const bx = x + i * 5.2 + j * 2.6, by = y - j * 2.6;
      K.rrect(g, bx, by - 2.6, 5.4, 3, 1.4, "#b09a6a", OUT, 0.5); K.line(g, bx + 1, by - 2, bx + 4.4, by - 2, "rgba(255,246,220,.35)", 0.5);
    }
  }
  // a slanted dormer window on a roof
  function dormer(g, x, y, w, h, team) {
    K.wall(g, x, y, w, y + h, CREAM, { ao: false });
    K.win(g, x + w * 0.2, y + 1.6, w * 0.6, h - 2.6, { arched: true, sill: false });
    K.poly(g, [[x - 1, y + 0.5], [x + w / 2, y - w * 0.45], [x + w + 1, y + 0.5]], "#4a4e58", OUT, 0.6);
    if (team) K.poly(g, [[x - 1, y + 0.5], [x + w / 2, y - w * 0.45], [x + w + 1, y + 0.5]], team);
    K.line(g, x - 1, y + 0.5, x + w / 2, y - w * 0.45, "rgba(255,240,210,.4)", 0.6);
  }
  // a small riveted pressure gauge cluster on a pipe stub
  function gauges(g, x, y, n = 2) { for (let i = 0; i < n; i++) K.gauge(g, x + i * 3.8, y, 1.5); }
  const work = (x) => !!((x && x.fl || 0) & 64);

  // ============================================ Tenement (2x2) ============================================
  // A narrow three-storey workers' tenement: soot-dark brick, a slate mansard with dormers in the owner's colour,
  // a cast-iron fire escape zig-zagging down the front (its fire wardens), a riveted water tank on a trestle on the
  // roof, a steam main up the corner, laundry strung across, and a brass fire bell and hose cart at the door.
  const TEN = { N: 64, chim: [[17, -3.5]], lamp: [6, 36], boil: [57, 26] };
  function tenBody(g, col, s) {
    const N = TEN.N; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.42);
    K.yardConcord(g, N, col);
    K.castBox(g, 8, 20, 42, 56, 40, 0.3);
    K.castBox(g, 44, 0, 10, 20, 52, 0.18);
    // ---- mansard roof, dormers, chimneys ----
    K.hip(g, 8, 6, 42, 22, 3, "slate", { tint: team, scale: 0.6, over: 2, ridgeCol: "#2a2622" });
    for (const x of [13, 26]) dormer(g, x, 13.5, 6.5, 7, team);
    for (const [x] of TEN.chim) {
      K.chimney(g, x - 3, 10.5, 6, 10, { pots: 2 });
    }
    // ---- water tank on a trestle at the roof's east end ----
    const wx = 43, wb = 2;
    for (const [a, b] of [[-4.5, 18], [4.5, 18], [-2, 20], [2, 20]]) K.line(g, wx + a * 0.8, wb, wx + a, b, "#2a2622", 1.2);
    K.line(g, wx - 4, 10, wx + 4, 15, "#2a2622", 0.6); K.line(g, wx + 4, 10, wx - 4, 15, "#2a2622", 0.6);
    tank(g, wx, wb, 5.5, 9, "iron", { bands: 2, cap: false, scale: 0.4 });
    for (const y of [wb - 1.5, wb - 7.5]) cp.bandRing(g, wx, y, 5.6, COP);
    K.cone(g, wx, wb - 9, 6.2, 4.5, "slate", { scale: 0.4, tint: team });
    K.circle(g, wx, wb - 13.6, 0.9, BRASS, OUT, 0.4);
    K.pipe(g, wx + 2, wb + 2, wx + 2, 17, 0.8, COP, { flanges: 1 });
    // ---- the front: three storeys of brick, stone bands, sash windows ----
    K.wall(g, 8, 22, 42, 58, "brick", { scale: 0.5, tint: "rgba(40,20,14,.18)" });
    cp.quoinsV(g, 8, 22, 58); cp.quoinsV(g, 46, 22, 58);
    K.moulding(g, 7, 21, 44, 2.4, CREAM);
    for (const y of [33.5, 45.5]) K.moulding(g, 8, y, 42, 1.4, STONE);
    const lit = [1, 0, 1, 1, 1, 0, 0, 1, 1];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) K.win(g, 13 + c * 12 - 2.5, 24.5 + r * 12, 5, 7.5, { lintel: STONE, lit: !!lit[r * 3 + c] });
    // ground floor: door with a team-colour hood, a shop window
    K.door(g, 29, 57, 6, 9.5, { arched: true, frame: STONE, steps: false });
    K.poly(g, [[24.5, 46.6], [33.5, 46.6], [34.8, 49.3], [23.2, 49.3]], col, OUT, 0.5);
    K.line(g, 23.6, 49, 34.4, 49, "rgba(255,255,255,.35)", 0.5);
    K.win(g, 37.5, 49.5, 8, 5.5, { sill: true, lintel: "#3a2a1a" });
    K.win(g, 10.5, 49.5, 5, 6, { lintel: STONE });
    K.moulding(g, 7, 56.5, 44, 1.8, "#a89c84");
    K.rrect(g, 25, 57.6, 8, 1.6, 0.4, "#a49c8c", OUT, 0.5);
    // fire bell on a bracket by the door
    K.line(g, 22, 47, 20, 47, "#2a2420", 0.7); K.poly(g, [[18.6, 49.4], [19.2, 47.2], [20.8, 47.2], [21.4, 49.4]], BRASS, OUT, 0.4); K.circle(g, 20, 49.6, 0.5, BRASS_D);
    // ---- cast-iron fire escape on the left bay: landings at each floor, zig-zag stairs, drop ladder ----
    const fx0 = 9.5, fx1 = 20.5, fe = "#24201c";
    for (const y of [33, 45]) {
      K.rrect(g, fx0, y - 1, fx1 - fx0, 2.2, 0.3, "#3a3632", OUT, 0.5);
      for (let x = fx0 + 0.5; x <= fx1; x += 1.5) K.line(g, x, y - 1, x, y - 5, fe, 0.45);
      K.line(g, fx0, y - 5, fx1, y - 5, fe, 0.8); K.line(g, fx0, y - 3, fx1, y - 3, fe, 0.35);
    }
    for (const [y0, y1, d] of [[33, 45, 1], [21.5, 33, -1]]) {
      const xa = d > 0 ? fx0 + 2 : fx1 - 1, xb = d > 0 ? fx1 - 1.5 : fx0 + 2;
      K.line(g, xa, y0 + 1, xb, y1 - 1, fe, 1.3); K.line(g, xa, y0 - 2.5, xb, y1 - 4.5, fe, 0.5);
      for (let k = 0.1; k < 1; k += 0.14) K.line(g, xa + (xb - xa) * k - 0.8, y0 + 1 + (y1 - y0 - 2) * k, xa + (xb - xa) * k + 0.8, y0 + 1 + (y1 - y0 - 2) * k, "#5a5650", 0.5);
    }
    K.line(g, fx0 + 1, 46, fx0 + 1, 53, fe, 0.6); K.line(g, fx0 + 3.5, 46, fx0 + 3.5, 53, fe, 0.6);
    for (let y = 47.5; y < 53; y += 1.6) K.line(g, fx0 + 1, y, fx0 + 3.5, y, fe, 0.4);
    // laundry line from the fire escape to the steam main (cloths flutter in anim)
    g.beginPath(); g.moveTo(fx1, 30); g.quadraticCurveTo(34, 33.5, 50, 30); g.strokeStyle = "rgba(40,30,22,.8)"; g.lineWidth = 0.4; g.stroke();
    // ---- the house boiler beside it: a riveted copper heater with its own flue, a steam main into each floor ----
    const [bx, by] = TEN.boil;
    K.castEllipse(g, 57, 50, 4.5, 2, 20, 0.25);
    K.line(g, bx, 40, bx, by + 1, OUT, 3); K.line(g, bx, 40, bx, by + 1, "#4a4640", 2.2); K.line(g, bx - 0.5, 40, bx - 0.5, by + 1, "rgba(255,240,210,.3)", 0.5);
    for (const y of [30, 35]) K.rrect(g, bx - 1.6, y, 3.2, 1, 0.3, IRON_L, OUT, 0.3);
    K.cone(g, bx, by + 0.6, 2.2, 2, "#2a2622");
    tank(g, 57, 50, 4.6, 10, "#b08848", { bands: 1, cap: false });
    K.dome(g, 57, 40, 4.6, 3, "#c99a4a");
    K.rrect(g, 55, 46, 4, 2.6, 0.5, "#2a1a10", OUT, 0.4); K.rrect(g, 55.6, 46.6, 2.8, 1.4, 0.4, "#d8601c");
    for (let x = 56; x < 58.6; x += 0.9) K.line(g, x, 46.6, x, 48, "#2a1a10", 0.3);
    K.line(g, 59.5, 40, 61, 38, "#5a4a3a", 0.7); K.gauge(g, 61.2, 37.6, 1.1);
    pipeRun(g, [[53, 45], [50.5, 45], [50.5, 26]], 0.9, COP, 2);
    for (const y of [28, 40]) K.pipe(g, 50.5, y, 48, y, 0.8, COP, { flanges: 0 });
    cp.valve(g, 50.5, 52, 1.4);
    wallLamp(g, 8, 34, -1);
    // ---- yard: hose cart, coal scuttle, crates ----
    const hx = 56.5, hy = 60.5;
    K.line(g, hx - 6, hy - 2.5, hx - 1, hy - 2.5, "#4a2c18", 0.7);
    for (const dx of [-3, 3]) { K.circle(g, hx + dx, hy - 1.4, 2.2, null, "#2a1a10", 0.9); K.circle(g, hx + dx, hy - 1.4, 0.5, BRASS); }
    K.cylinder(g, hx, hy - 2, 2.6, 2.8, "#8a2a1a", { cap: BRASS });
    K.line(g, hx - 2.6, hy - 3.4, hx + 2.6, hy - 3.4, "rgba(255,230,200,.4)", 0.4);
    cp.barrel(g, 5.5, 60, 1.8, 3.2);
    cp.crate(g, 4, 56.5, 4, 3);
    g.restore();
  }
  function tenAnim(g, col, s, t, x, smoke) {
    const N = TEN.N, k = s / N; g.scale(k, k);
    // laundry: a shirt, a sheet in the owner's colour and a stocking on the line
    for (const [lx, w, h, c] of [[25, 3, 3.2, "#efe6d0"], [31, 4.2, 4.6, col], [39, 2.6, 3.4, "#c8c0b0"]]) {
      const ly = 30 + Math.sin((lx - 20.5) / 28 * Math.PI) * 3.4, sw = Math.sin(t * 3 + lx) * 0.8;
      K.poly(g, [[lx, ly], [lx + w, ly], [lx + w + sw, ly + h], [lx + sw, ly + h]], c, OUT, 0.35);
      K.circle(g, lx + 0.3, ly, 0.35, "#e8d8b0"); K.circle(g, lx + w - 0.3, ly, 0.35, "#e8d8b0");
    }
    K.glow(g, TEN.lamp[0] - 1, TEN.lamp[1] + 2, 5 + Math.sin(t * 7) * 0.4, "#ffb860", 0.5);
    // the shop window and the door glow
    K.glow(g, 41.5, 52, 6, "#ffb860", 0.18 + 0.05 * Math.sin(t * 2.1));
    for (const [sx, sy] of TEN.chim) smoke.push([sx * k, sy * k, 0.35]);
    smoke.push([TEN.boil[0] * k, TEN.boil[1] * k, work(x) ? 0.5 : 0.25]);
  }
  K.def("tenement", { body: tenBody, anim: tenAnim });

  // ============================================ Aether Pump (3x3) ============================================
  // A walking-beam engine over the aether vent: an iron A-frame rocks a great beam whose far end works the pump rod
  // of a riveted brass well-head; a flywheel and crank turn on the near end. Aether rises through a glass sight
  // column into a glowing glass receiver globe and two condenser bottles. Dry: the glow is gone, the beam stopped,
  // rust streaks the brass and a red DRY placard hangs on the well-head.
  const PUMP = { N: 96, piv: [38, 8], half: 25, fly: [14, 54, 10], well: [60, 70], globe: [83, 36, 9], stack: [12, -18] };
  function pumpBody(g, col, s, v) {
    const N = PUMP.N, dry = v === "dry"; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.4);
    K.yardConcord(g, N, col);
    const [wx, wy] = PUMP.well;
    // ---- the vent well: a stone kerb ring with an iron grate over the glowing vent ----
    K.ellipse(g, wx, wy + 8, 30, 12, "#5a544a", OUT, 0.8);
    K.ellipse(g, wx, wy + 7.4, 27, 10.6, "#1a1c1c");
    if (!dry) { const vg = g.createRadialGradient(wx, wy + 8, 2, wx, wy + 8, 27); vg.addColorStop(0, "rgba(190,255,245,.95)"); vg.addColorStop(0.5, "rgba(80,220,210,.7)"); vg.addColorStop(1, "rgba(20,80,90,.4)"); K.ellipse(g, wx, wy + 7.4, 27, 10.6, vg); }
    g.save(); g.beginPath(); g.ellipse(wx, wy + 7.4, 27, 10.6, 0, 0, TAU); g.clip();
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; K.line(g, wx + Math.cos(a) * 5, wy + 8 + Math.sin(a) * 2, wx + Math.cos(a) * 28, wy + 8 + Math.sin(a) * 11, "#2a2826", 1.3, "butt"); }
    for (const r of [0.35, 0.62, 0.86]) { g.beginPath(); g.ellipse(wx, wy + 8, 27 * r, 10.6 * r, 0, 0, TAU); g.strokeStyle = "#1e1c1a"; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = "rgba(160,150,140,.35)"; g.lineWidth = 0.5; g.stroke(); }
    g.restore();
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.rrect(g, wx + Math.cos(a) * 28.6 - 2.2, wy + 8 + Math.sin(a) * 11.2 - 1.2, 4.4, 2.6, 0.6, i % 2 ? "#9a9282" : "#8a8272", OUT, 0.4); }
    // cast shadows
    K.castBox(g, 30, 12, 12, 62, 54, 0.22);
    K.castEllipse(g, wx, wy + 2, 14, 5, 38, 0.28);
    K.castEllipse(g, PUMP.globe[0], 60, 8, 3, 30, 0.25);
    // ---- condenser bottles at the back right, fed from the globe ----
    for (const [bx, by] of [[70, 30], [88, 22]]) {
      K.cylinder(g, bx, by, 3.6, 10, "copper", { scale: 0.4, cap: false });
      K.dome(g, bx, by - 10, 3.6, 6, dry ? "#4a5254" : "#8ff0e4");
      if (!dry) K.glow(g, bx, by - 13, 6, AETH, 0.35);
      K.circle(g, bx, by - 16.4, 0.9, BRASS, OUT, 0.4);
    }
    // ---- the engine house at the back: brick, a slate roof in the owner's colour, the boiler stack ----
    K.castBox(g, 4, 8, 28, 42, 30, 0.25);
    const eh = PUMP.stack;
    stack(g, eh[0], 14, 3.6, 14 - eh[1]);
    K.hip(g, 4, 6, 28, 22, 4, "slate", { tint: team, scale: 0.6, over: 2 });
    K.wall(g, 4, 22, 28, 44, "brick", { scale: 0.5 });
    cp.quoinsV(g, 4, 22, 44);
    K.moulding(g, 3, 21, 30, 2.2, CREAM);
    K.win(g, 8, 25, 5, 8, { arched: true, lintel: STONE }); K.win(g, 22, 25, 5, 8, { arched: true, lintel: STONE });
    K.door(g, 17.5, 43.5, 6, 10, { frame: STONE, steps: false, open: true });
    K.flagpole(g, 30, 6, 16);
    // steam main from the engine house to the beam's cylinder
    pipeRun(g, [[31, 36], [44, 36]], 1.3, COP, 1);
    // ---- the A-frame: two riveted iron legs braced, a brass pivot bearing on top ----
    const [px, py] = PUMP.piv;
    K.rrect(g, px - 10, 60, 20, 5, 1, "#8a8272", OUT, 0.7);                                    // stone plinth
    K.line(g, px - 9, 61, px - 9, 65, "rgba(255,240,210,.2)", 0.6);
    for (const [a, b] of [[px - 9, px - 2.6], [px + 9, px + 2.6]]) truss(g, a + (a < px ? 0 : 2.6), 61, b + (a < px ? 0 : 2.6), py + 4, 2.6, a < px ? "#5e5a54" : "#3e3a36", 1.1);
    for (const y of [24, 40]) { const k = (61 - y) / (61 - py - 3), dx = 8 - 6.6 * k; K.line(g, px - dx, y, px + dx, y, "#3a3632", 1.4, "butt"); }
    K.line(g, px - 5, 40, px + 3.5, 24, "#3a3632", 0.9); K.line(g, px + 5, 40, px - 3.5, 24, "#3a3632", 0.9);
    K.rrect(g, px - 3.5, py + 1, 7, 4, 1, BRASS, OUT, 0.6);
    // ---- the flywheel's iron pedestal, painted in the owner's colour ----
    const [fx, fy, fr] = PUMP.fly;
    K.castBox(g, fx - 4, fy, 8, fy + 14, 14, 0.25);
    K.poly(g, [[fx - 5, fy + 14], [fx - 2, fy], [fx + 2, fy], [fx + 5, fy + 14]], "#4a4640", OUT, 0.7);
    K.poly(g, [[fx - 4, fy + 13], [fx - 1.5, fy + 1.5], [fx + 1.5, fy + 1.5], [fx + 4, fy + 13]], team);
    K.rrect(g, fx - 6.5, fy + 13, 13, 3, 0.6, "#8a8272", OUT, 0.5);
    // ---- the well-head: a riveted brass pressure vessel with a dome, sight column and gauges ----
    const wt = tank(g, wx, wy, 13, 26, dry ? "#7a6a48" : BRASS, { bands: 3, cap: false, scale: 0.5 });
    K.dome(g, wx, wt, 13, 9, dry ? "#6a5a40" : "#d8a850", { ribs: 6 });
    // team-colour band
    g.beginPath(); g.ellipse(wx, wy - 15, 13, 5.46, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.4; g.stroke();
    // stuffing box where the pump rod enters
    K.cylinder(g, wx, wt - 6, 2.8, 4, "#5a5650", { cap: "#2a2622" });
    // sight column (glows in anim) and gauges
    K.rrect(g, wx - 9.5, wy - 22, 4, 18, 1.6, "#1a1e1e", OUT, 0.6);
    if (!dry) { const sg = g.createLinearGradient(0, wy - 22, 0, wy - 4); sg.addColorStop(0, "#d8fff8"); sg.addColorStop(1, "#30b0a8"); K.rrect(g, wx - 9, wy - 21.5, 3, 17, 1.4, sg); }
    for (const y of [wy - 22.5, wy - 4.5]) K.rrect(g, wx - 10.2, y - 0.8, 5.4, 1.8, 0.4, BRASS, OUT, 0.4);
    K.gauge(g, wx + 4, wy - 10, 2.4); K.gauge(g, wx + 9, wy - 7, 1.6);
    // outlet: pipe from the vessel up and over to the globe, with a valve wheel
    pipeRun(g, [[wx + 12, wy - 16], [72, wy - 16], [72, 48], [PUMP.globe[0] - 4, 48]], 1.4, COP, 1);
    cp.valve(g, 72, wy - 22, 2.2);
    // pipe from the vent grate into the vessel foot
    pipeRun(g, [[wx - 18, wy + 10], [wx - 18, wy + 2], [wx - 12, wy + 2]], 1.6, "#8a6a3a", 0);
    if (dry) {
      for (const dx of [-8, -2, 5, 10]) K.line(g, wx + dx, wy - 18, wx + dx + 0.6, wy - 2 + (dx % 3) * 1.5, "rgba(120,60,24,.55)", 1.6);
      K.rrect(g, wx - 7, wy - 6, 14, 7, 1, "#8a1a12", OUT, 0.7);
      g.fillStyle = "#f2e2c0"; g.font = "bold 5.4px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("DRY", wx, wy - 2.3);
    }
    // ---- the receiver globe on its brass stand ----
    const [gx, gy, gr] = PUMP.globe;
    K.rrect(g, gx - 6, 58, 12, 3, 0.6, "#8a8272", OUT, 0.5);
    for (const a of [-1, 1]) K.line(g, gx + a * 5, 58, gx + a * 2, gy + gr - 1, "#5a4a3a", 1.4);
    K.cylinder(g, gx, 50, 3.6, 4, BRASS, { cap: BRASS_D });
    K.circle(g, gx, gy, gr + 0.8, OUT);
    const gg = g.createRadialGradient(gx - 3, gy - 3, 1, gx, gy, gr);
    if (dry) { gg.addColorStop(0, "#8a9294"); gg.addColorStop(1, "#2a3234"); } else { gg.addColorStop(0, "#f0fffc"); gg.addColorStop(0.4, "#8ff4e6"); gg.addColorStop(1, "#1e7c80"); }
    K.circle(g, gx, gy, gr, gg);
    for (const a of [0, Math.PI / 2]) { g.beginPath(); g.ellipse(gx, gy, gr, gr * 0.36, a, 0, TAU); g.strokeStyle = "rgba(122,90,36,.9)"; g.lineWidth = 0.9; g.stroke(); }
    K.circle(g, gx - 3, gy - 3.4, 2, "rgba(255,255,255,.6)");
    K.cylinder(g, gx, gy - gr + 1, 2, 2.4, BRASS, { cap: BRASS_D });
    pipeRun(g, [[gx + 2, gy - gr - 1], [gx + 2, 14], [88, 14], [88, 17]], 0.9, COP, 0);
    pipeRun(g, [[gx - 2, gy - gr - 1], [gx - 2, 20], [70, 20], [70, 22]], 0.9, COP, 0);
    // ---- yard clutter: a coal bunker, oil cans, crates, a pennant mast ----
    cp.heap(g, 86, 86, 7, 3, "#1c1a18", "#3c3632");
    // a hand cart of filled aether canisters waiting for the engineers
    K.ellipse(g, 17, 89, 11, 2, "rgba(0,0,0,.3)");
    K.rrect(g, 7, 84, 20, 4, 0.6, "#5a3a20", OUT, 0.6); K.line(g, 27, 85, 31, 82, "#4a3420", 1);
    for (const x of [10, 24]) { K.circle(g, x, 88.6, 2.4, null, "#2a1a10", 1); K.circle(g, x, 88.6, 0.6, BRASS); }
    for (let i = 0; i < 4; i++) { const x = 10 + i * 4.6; K.cylinder(g, x, 84.5, 1.9, 6, dry ? "#4a5254" : "#8ff0e4", { cap: BRASS }); K.line(g, x - 1.9, 81.5, x + 1.9, 81.5, BRASS_D, 0.6); }
    cp.lampPost(g, 30, 90, 14);
    g.restore();
  }
  function pumpAnim(g, col, s, t, x, smoke, v) {
    const N = PUMP.N, k = s / N, dry = v === "dry"; g.scale(k, k);
    const [px, py] = PUMP.piv, L = PUMP.half, [wx, wy] = PUMP.well, [fx, fy, fr] = PUMP.fly;
    const spd = dry ? 0 : work(x) ? 2.6 : 1.6, ph = t * spd + (dry ? 1.2 : 0);
    const ang = Math.sin(ph) * 0.16;
    // the crank and flywheel turn with the beam
    g.save(); g.translate(fx, fy); g.rotate(ph); cp.flywheel(g, 0, 0, fr); g.restore();
    const cxk = fx + Math.cos(ph) * fr * 0.5, cyk = fy + Math.sin(ph) * fr * 0.5;
    // beam ends
    const lx = px - Math.cos(ang) * L, ly = py + 2 - Math.sin(ang) * L * 0.9 * -1, rx = px + Math.cos(ang) * L, ry = py + 2 - Math.sin(ang) * L * 0.9;
    // connecting rod (crank to the near end) and pump rod (far end into the vessel)
    K.line(g, lx, ly, cxk, cyk, OUT, 2.4); K.line(g, lx, ly, cxk, cyk, "#6a6660", 1.4);
    K.line(g, rx, ry, wx, 38, OUT, 2.4); K.line(g, rx, ry, wx, 38, "#9a948a", 1.4); K.line(g, rx - 0.4, ry, wx - 0.4, 38, "rgba(255,250,230,.5)", 0.4);
    // the beam: a riveted iron girder with brass end caps
    g.save(); g.translate(px, py + 2); g.rotate(-ang);
    K.rrect(g, -L - 2, -2.6, 2 * L + 4, 5.2, 1.6, "#4a4640", OUT, 0.8);
    K.rrect(g, -L - 1, -2, 2 * L + 2, 1.6, 0.8, "#7a746a");
    for (let i = -L + 3; i < L - 2; i += 4) K.circle(g, i, 0.9, 0.45, "#c8c0b0");
    K.rrect(g, -L - 3, -3.4, 4, 6.8, 1.2, BRASS, OUT, 0.5); K.rrect(g, L - 1, -3.4, 4, 6.8, 1.2, BRASS, OUT, 0.5);
    K.rrect(g, -4, -3, 8, 6, 1.2, col, OUT, 0.6); K.circle(g, 0, 0, 1.6, BRASS_L, OUT, 0.5);
    g.restore();
    K.circle(g, cxk, cyk, 1.2, BRASS_L, OUT, 0.4);
    if (!dry) {
      const p = 0.6 + 0.4 * Math.sin(t * 3);
      K.glow(g, wx, wy + 8, 30, AETH, 0.22 + 0.12 * p);
      K.glow(g, PUMP.globe[0], PUMP.globe[1], 16, AETH, 0.3 + 0.2 * p);
      // a bubble rising in the sight column
      const by = wy - 5 - ((t * 9) % 15);
      K.circle(g, wx - 7.5, by, 0.9, "rgba(240,255,252,.9)");
      // motes of aether drifting up from the grate
      for (let i = 0; i < 6; i++) { const q = (t * 0.4 + i / 6) % 1, mx = wx - 20 + ((i * 37) % 40) + Math.sin(t + i) * 2, my = wy + 12 - q * 26; K.glow(g, mx, my, 3, AETH, 0.5 * (1 - q)); }
      smoke.push([wx * k, (PUMP.well[1] - 36) * k, -0.25]);
      for (let i = 0; i < 4; i++) K.glow(g, 10 + i * 4.6, 80, 3.5, AETH, 0.25 + 0.1 * Math.sin(t * 2 + i));
    }
    K.pennant(g, 30, -10, col, t, 9, 4.5);
    smoke.push([PUMP.stack[0] * k, PUMP.stack[1] * k, dry ? 0.25 : 0.6]);
  }
  K.def("pump", { body: pumpBody, anim: pumpAnim, variant: (x) => (x && x.dry ? "dry" : "") });

  // ============================================ Barracks (3x3) ============================================
  // A regimental depot: brick barrack wings under slate in the owner's colour, a rusticated gatehouse with a
  // brass drill clock, an iron portcullis and a steam siren on its battlements fed from a roof boiler, two
  // crenellated round towers (one carrying a brass searchlight), an iron-plated armoury door, and a sanded drill
  // square in front where the recruits stand in rank, and march while it trains.
  const BAR = { N: 96, siren: [55, 2], light: [84, 6], chim: [[22, -2], [74, -2]], ranks: [76, 87] };
  function crenTurret(g, cx, foot, r, h, mat) {
    const top = foot - h;
    K.cylinder(g, cx, foot, r, h, mat, { scale: 0.5, cap: false });
    // corbelled parapet, a deck seen from above, merlons round it
    K.cylinder(g, cx, top + 3, r + 1.6, 5, "ashlar", { scale: 0.4, cap: "#6a645a" });
    for (let i = 0; i < 5; i++) K.line(g, cx - r + 1 + i * (2 * r - 2) / 4, top + 3.5, cx - r + 1.5 + i * (2 * r - 2) / 4, top + 6, "rgba(0,0,0,.35)", 0.7);
    K.ellipse(g, cx, top - 2, r + 0.4, (r + 0.4) * 0.42, "#5a544c");
    const m = (a) => { const x = cx + Math.cos(a) * (r + 1.2), y = top - 2 + Math.sin(a) * (r + 1.2) * 0.42; K.rrect(g, x - 1.6, y - 3.4, 3.2, 3.6, 0.4, "#d8ccb0", OUT, 0.5); K.line(g, x - 1.2, y - 3, x + 1.2, y - 3, "rgba(255,250,235,.6)", 0.5); };
    for (let i = 0; i < 4; i++) m(Math.PI + (i + 0.5) / 4 * Math.PI);
    for (let i = 0; i <= 4; i++) m(i / 4 * Math.PI);
    return top - 2;
  }
  function barBody(g, col, s, v) {
    const N = BAR.N, wk = v === "work"; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.4);
    K.yardConcord(g, N, col);
    // ---- the drill square: sanded, edged in white, worn in two ranks ----
    K.rrect(g, 20, 66, 72, 26, 2, "#b8a078", OUT, 0.6);
    g.save(); g.beginPath(); g.rect(20, 66, 72, 26); g.clip();
    for (let i = 0; i < 260; i++) K.circle(g, 20 + K.hash(i, 1, 77) * 72, 66 + K.hash(i, 2, 77) * 26, 0.3 + K.hash(i, 3, 77) * 0.5, K.hash(i, 4, 77) < 0.5 ? "rgba(90,70,40,.35)" : "rgba(255,240,210,.35)");
    for (const y of BAR.ranks) K.rrect(g, 26, y - 2, 58, 3, 1.5, "rgba(90,66,36,.18)");
    g.restore();
    K.rrect(g, 22, 68, 68, 22, 1.4, null, "rgba(250,244,228,.7)", 0.7);
    // ---- cast shadows ----
    K.castBox(g, 6, 10, 84, 64, 38, 0.3);
    K.castBox(g, 36, 0, 24, 64, 62, 0.18);
    // ---- chimneys and the roof boiler that feeds the siren ----
    for (const [x] of BAR.chim) K.chimney(g, x - 2.5, 12, 5, 10, { pots: 2 });
    // ---- the wings ----
    for (const [x0, x1] of [[8, 37], [59, 88]]) {
      K.hip(g, x0, 8, x1 - x0, 28, 3.5, "slate", { tint: team, scale: 0.6, over: 2, ridgeCol: "#2a2622" });
      K.wall(g, x0, 28, x1 - x0, 64, "brick", { scale: 0.5 });
      K.moulding(g, x0 - 1, 27, x1 - x0 + 2, 2.2, CREAM);
      K.moulding(g, x0, 45, x1 - x0, 1.6, STONE);
      K.moulding(g, x0 - 1, 61, x1 - x0 + 2, 2.6, "#a89c84");
    }
    // the boiler drum on the west roof, its main running to the siren
    cp.drum(g, 20, 21, 16, 6, "copper");
    K.gauge(g, 28, 23.5, 1.4);
    pipeRun(g, [[36, 19], [40, 19], [40, 6]], 1, COP, 1);
    // barred barrack windows (lamplit), the armoury door
    for (const x of [22, 30]) for (const y of [31, 48]) { K.win(g, x - 2.5, y, 5, 9, { lintel: STONE, lit: K.hash(x, y, 3) < 0.7 }); for (let k = 1; k < 4; k++) K.line(g, x - 2.5 + k * 1.25, y + 0.5, x - 2.5 + k * 1.25, y + 8.5, "#1a1410", 0.5); }
    for (const x of [66, 74]) { K.win(g, x - 2.5, 31, 5, 9, { lintel: STONE, lit: x > 70 }); for (let k = 1; k < 4; k++) K.line(g, x - 2.5 + k * 1.25, 31.5, x - 2.5 + k * 1.25, 39.5, "#1a1410", 0.5); }
    // armoury: an iron-plated double door, open on the lit gun racks while it trains
    const ax = 64, aw = 14;
    K.rrect(g, ax - 1.5, 48, aw + 3, 15, 1, "#a89c84", OUT, 0.6);
    if (wk) {
      K.rrect(g, ax, 49.5, aw, 13, 0.5, "#ffcf80");
      for (let i = 0; i < 6; i++) { K.line(g, ax + 2 + i * 2, 51, ax + 2.4 + i * 2, 61, "#3a2614", 0.9); K.circle(g, ax + 2.4 + i * 2, 51, 0.4, "#9a9aa4"); }
      K.line(g, ax + 1, 56, ax + aw - 1, 56, "#5a3a1a", 0.8);
    } else {
      ironWall(g, ax, 49.5, aw, 62.5, { step: aw / 2, scale: 0.35 });
      K.line(g, ax + aw / 2, 49.5, ax + aw / 2, 62.5, "#0e0c0a", 1);
      cp.valve(g, ax + aw / 2, 57.5, 1.8);
    }
    // crossed rifles plaque over it
    K.circle(g, ax + aw / 2, 45.5, 3, col, OUT, 0.6);
    K.line(g, ax + aw / 2 - 2.6, 43, ax + aw / 2 + 2.6, 48, "#efe2c0", 0.7); K.line(g, ax + aw / 2 + 2.6, 43, ax + aw / 2 - 2.6, 48, "#efe2c0", 0.7);
    // ---- round towers at the corners ----
    crenTurret(g, 12, 66, 7.5, 46, "brick");
    for (const y of [32, 48]) K.rrect(g, 11, y, 2.2, 7, 1, "#1a1410", OUT, 0.4);
    const rt = crenTurret(g, 84, 66, 7.5, 50, "brick");
    for (const y of [28, 46]) K.rrect(g, 83, y, 2.2, 7, 1, "#1a1410", OUT, 0.4);
    // the searchlight: a brass drum on a yoke
    const [lx, ly] = BAR.light;
    K.line(g, lx - 3, rt, lx - 3, ly + 1, "#2a2420", 1); K.line(g, lx + 3, rt, lx + 3, ly + 1, "#2a2420", 1);
    K.cylinder(g, lx, ly + 3, 3.2, 5, BRASS, { cap: BRASS_D });
    K.circle(g, lx, ly + 0.6, 2.6, wk ? "#fff6d0" : "#c8d0d0", OUT, 0.6);
    // ---- the gatehouse ----
    K.top(g, 35, 3, 26, 11, "iron", { scale: 0.5 });
    for (let x = 36; x < 60; x += 5) K.rrect(g, x, 0.6, 3, 3, 0.3, "#c8bca0", OUT, 0.4);
    K.wall(g, 35, 11, 26, 64, "ashlar", { scale: 0.55 });
    cp.quoinsV(g, 35, 11, 64); cp.quoinsV(g, 57, 11, 64);
    for (let x = 35; x < 61; x += 5.2) { K.rrect(g, x, 6, 3.6, 5, 0.4, "#ddd2b6", OUT, 0.5); K.line(g, x + 0.4, 6.6, x + 3.2, 6.6, "rgba(255,250,235,.6)", 0.5); }
    K.moulding(g, 34, 10.5, 28, 2, CREAM);
    // siren and flag on the battlements
    whistle(g, 55, 6, 10); whistle(g, 51.5, 6, 7);
    K.flagpole(g, 40, 6, 18);
    // the drill clock
    const cx = 48, cy = 21, cr = 5.2;
    K.circle(g, cx, cy, cr + 2, "#2a1e12");
    const bz = g.createLinearGradient(cx - cr, cy - cr, cx + cr, cy + cr); bz.addColorStop(0, "#ffe2a0"); bz.addColorStop(0.5, BRASS); bz.addColorStop(1, "#6a4a1c");
    K.circle(g, cx, cy, cr + 1.3, bz, OUT, 0.6); K.circle(g, cx, cy, cr, "#efe4c6");
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; K.line(g, cx + Math.cos(a) * cr * 0.72, cy + Math.sin(a) * cr * 0.72, cx + Math.cos(a) * cr * 0.92, cy + Math.sin(a) * cr * 0.92, "#2a2016", i % 3 ? 0.4 : 0.9, "butt"); }
    // regimental banners
    K.banner(g, 37.5, 15, 4, 13, col, "gear"); K.banner(g, 54.5, 15, 4, 13, col, "gear");
    K.moulding(g, 35, 31, 26, 1.8, STONE);
    K.win(g, 41, 34, 4, 7, { arched: true, lit: wk }); K.win(g, 51, 34, 4, 7, { arched: true, lit: wk });
    // the gate: a rusticated arch, the portcullis down on a dark passage (raised on a torchlit yard while it trains)
    const gp = () => { g.beginPath(); g.moveTo(41, 64); g.lineTo(41, 51); g.arc(48, 51, 7, Math.PI, 0); g.lineTo(55, 64); g.closePath(); };
    gp(); g.fillStyle = "#120e0a"; g.fill();
    if (wk) { g.save(); gp(); g.clip(); const ig = g.createLinearGradient(0, 44, 0, 64); ig.addColorStop(0, "#4a2a12"); ig.addColorStop(1, "#ffc878"); g.fillStyle = ig; g.fillRect(40, 43, 16, 22); g.restore(); }
    for (let i = 0; i < 9; i++) { const a = Math.PI + i / 8 * Math.PI; K.line(g, 48 + Math.cos(a) * 7, 51 + Math.sin(a) * 7, 48 + Math.cos(a) * 10, 51 + Math.sin(a) * 10, "rgba(60,50,40,.6)", 0.6); }
    gp(); g.strokeStyle = CREAM; g.lineWidth = 1.6; g.stroke();
    g.save(); gp(); g.clip();
    const pb = wk ? 49 : 64;
    for (let x = 42; x < 55; x += 2.2) { K.line(g, x, 43, x, pb, "#1a1816", 1.2); K.line(g, x - 0.3, 43, x - 0.3, pb, "#5a5650", 0.4); }
    for (let y = 46; y < pb; y += 2.6) K.line(g, 41, y, 55, y, "#2a2826", 0.8);
    g.restore();
    for (let x = 42; x < 55; x += 2.2) K.poly(g, [[x - 0.7, pb], [x + 0.7, pb], [x, pb + 1.6]], BRASS);
    K.rrect(g, 39, 63, 18, 2, 0.5, "#a49c8c", OUT, 0.5);
    // ---- the yard: rifle rack, ammunition boxes, sandbags, a field gun ----
    for (let i = 0; i < 4; i++) { K.line(g, 6 + i * 2.4, 78, 7 + i * 2.4, 70, "#3a2a18", 0.9); K.line(g, 6.8 + i * 2.4, 70.5, 7.2 + i * 2.4, 69, "#9a9aa4", 0.5); }
    K.line(g, 5, 74, 16, 74, "#6a4a2a", 1.4); K.line(g, 5, 78, 16, 78, "#6a4a2a", 1.4);
    cp.crate(g, 5, 88, 6, 4); cp.crate(g, 11, 90, 6, 4); K.rrect(g, 6.5, 85, 3, 1, 0.2, "#c8a040");
    sandbags(g, 70, 94, 4, 2);
    // field gun: brass barrel on a carriage with spoked wheels
    const fx = 84, fy = 80;
    K.ellipse(g, fx + 2, fy + 1.5, 8, 2, "rgba(0,0,0,.3)");
    K.line(g, fx - 2, fy - 1, fx + 8, fy + 2, "#4a3420", 2);
    K.line(g, fx - 9, fy - 6, fx + 1, fy - 3, OUT, 3.6, "butt"); K.line(g, fx - 9, fy - 6, fx + 1, fy - 3, BRASS, 2.6, "butt"); K.line(g, fx - 9, fy - 6.6, fx + 1, fy - 3.6, "rgba(255,240,200,.6)", 0.6, "butt");
    K.circle(g, fx - 9.4, fy - 6.1, 1.5, BRASS_D, OUT, 0.4);
    K.circle(g, fx, fy - 1, 4, null, "#2a1a10", 1.1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; K.line(g, fx, fy - 1, fx + Math.cos(a) * 4, fy - 1 + Math.sin(a) * 4, "#6a4a2a", 0.5); }
    K.circle(g, fx, fy - 1, 0.9, BRASS);
    // shot pyramid
    for (const [x, y] of [[90, 87], [92, 87], [91, 85.6]]) K.circle(g, x, y, 1, "#2a2826", OUT, 0.3);
    // ---- the drill square's kit (the practice dummies and the colours move: barAnim) ----
    // two straw butts on easels at the back of the range, rings painted on them and shot through
    for (const x of [38, 48]) {
      K.line(g, x - 3.4, 77, x - 2, 71, "#4a3420", 0.9); K.line(g, x + 3.4, 77, x + 2, 71, "#4a3420", 0.9);
      K.circle(g, x, 71, 4.4, "#c8a860", OUT, 0.6);
      for (const [r, c] of [[3.6, "#efe6cc"], [2.7, "#b8302a"], [1.8, "#efe6cc"], [0.9, "#b8302a"]]) K.circle(g, x, 71, r, c);
      K.circle(g, x, 71, 0.35, "#1a1410");
      for (const [dx, dy] of [[-1.4, -0.5], [1, 1.3], [2, -1.7]]) K.circle(g, x + dx, 71 + dy, 0.25, "#1a1410");
    }
    // ammunition boxes and a powder keg by the rack
    cp.crate(g, 14, 81, 5, 3.6); K.rrect(g, 15, 81.6, 3, 1, 0.2, "#c8a040");
    K.circle(g, 19.5, 88.5, 2.2, "#5a3a22", OUT, 0.6); K.line(g, 17.6, 88.5, 21.4, 88.5, "#1e1e22", 0.5);
    // the regiment's colours on a staff at the square's corner
    K.circle(g, 25, 91, 1.6, "#a89c84", OUT, 0.5); K.flagpole(g, 25, 90, 20);
    g.restore();
  }
  // a practice dummy (top-down art): a straw sack on a post with a crossbar, a target on its chest; rocks on its post
  // by k when struck (bayonet drill while the depot trains)
  function dummy(g, x, y, k) {
    g.save(); g.translate(x, y); g.rotate(k * 0.3);
    K.ellipse(g, 0.8, 0.6, 3.2, 1.2, "rgba(0,0,0,.25)");
    K.line(g, 0, 0, 0, -12, "#4a3420", 1.2);
    K.line(g, -4.4, -9.2, 4.4, -9.2, "#4a3420", 1);
    for (const sd of [-1, 1]) K.circle(g, sd * 4.4, -9.2, 1, "#c8b080", OUT, 0.4);
    K.ellipse(g, 0, -6.6, 2.8, 3.6, "#b8a070", OUT, 0.6);
    for (const dy of [-8.6, -4.6]) K.line(g, -2.6, dy, 2.6, dy, "#6a5030", 0.6);
    K.circle(g, 0, -11.8, 1.5, "#c0a878", OUT, 0.5);
    for (const [r, c] of [[1.9, "#efe6cc"], [1.25, "#b8302a"], [0.55, "#efe6cc"]]) K.circle(g, 0, -6.4, r, c);
    g.restore();
  }
  function barAnim(g, col, s, t, x, smoke, v) {
    const N = BAR.N, k = s / N, wk = work(x); g.scale(k, k);
    // the clock's hands
    const mh = t * 0.05; K.line(g, 48, 21, 48 + Math.sin(mh / 12 * TAU) * 3, 21 - Math.cos(mh / 12 * TAU) * 3, "#1a120a", 0.9); K.line(g, 48, 21, 48 + Math.sin(mh * TAU) * 4.4, 21 - Math.cos(mh * TAU) * 4.4, "#1a120a", 0.6);
    K.pennant(g, 40, -11.5, col, t, 9, 4.5);
    // the practice dummies: each rocks on its post in turn while a man is trained, still otherwise; the colours
    [50, 59, 68].forEach((dx, i) => { const ph = (t * 0.9 + i / 3) % 1; dummy(g, dx, 89, wk ? Math.exp(-ph * 6) * Math.sin(ph * 34) : 0); });
    K.pennant(g, 25, 70.5, col, t, 9, 4.5);
    // the searchlight: a sweeping beam while it trains, a lamp glow otherwise
    const [lx, ly] = BAR.light;
    if (wk) {
      const a = -2.2 + Math.sin(t * 0.6) * 0.6, L = 40;
      g.save(); const gr = g.createLinearGradient(lx, ly, lx + Math.cos(a) * L, ly + Math.sin(a) * L); gr.addColorStop(0, "rgba(255,250,220,.5)"); gr.addColorStop(1, "rgba(255,250,220,0)");
      g.fillStyle = gr; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + Math.cos(a - 0.12) * L, ly + Math.sin(a - 0.12) * L); g.lineTo(lx + Math.cos(a + 0.12) * L, ly + Math.sin(a + 0.12) * L); g.closePath(); g.fill(); g.restore();
      K.glow(g, lx, ly + 0.6, 8, "#fff0c0", 0.7);
      for (const sx of [39, 57]) K.glow(g, sx, 47, 5 + Math.sin(t * 11 + sx) * 0.6, "#ffb050", 0.6);
      K.glow(g, 71, 56, 9, "#ffc070", 0.3);
      smoke.push([55 * k, -1 * k, -0.6]);
    } else K.glow(g, lx, ly + 0.6, 4, "#fff0c0", 0.25);
    for (const [cx, cy] of BAR.chim) smoke.push([cx * k, cy * k, 0.35]);
  }
  K.def("barracks", { body: barBody, anim: barAnim, variant: (x) => (work(x) ? "work" : "") });

  // ============================================ Royal Academy (3x3) ============================================
  // A learned society in cream ashlar: a columned portico under a pediment bearing the owner's arms, tall arched
  // windows, and on the roof the instruments of natural philosophy: a great copper observatory dome whose slit holds
  // a long brass refractor, a brass orrery turning on its plinth, and a glazed lantern over the library. While it
  // researches the slit glows, the telescope sweeps, the orrery spins and the windows burn late.
  const ACA = { N: 96, dome: [52, 36, 20, 22], orr: [19, 15], scope: [52, 21], anem: [86, 4] };
  function acaBody(g, col, s, v) {
    const N = ACA.N, wk = v === "work"; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.4);
    K.yardConcord(g, N, col);
    // ---- clipped lawns, gravel walk, topiary in brass tubs ----
    for (const [x0, x1] of [[6, 36], [60, 90]]) {
      K.rrect(g, x0, 85, x1 - x0, 7, 1.5, K.pat(g, "moss", 0.5), OUT, 0.6);
      K.rrect(g, x0, 85, x1 - x0, 7, 1.5, "rgba(80,120,40,.35)");
      for (const tx of [x0 + 5, x1 - 5]) { K.cylinder(g, tx, 92, 2.2, 2.4, BRASS, { cap: "#3a2a18" }); K.foliage(g, tx, 86.5, 3, 3.4, { seed: tx * 3, n: 18, leaf: 1.2, pal: ["#1d3414", "#2e5020", "#45722c", "#6a9a3a"] }); }
    }
    // ---- cast shadows ----
    K.castBox(g, 6, 12, 84, 84, 30, 0.3);
    K.castEllipse(g, ACA.dome[0], 34, 20, 8, 40, 0.25);
    // ---- roof: a low slate hip in the owner's colour ----
    K.hip(g, 6, 8, 84, 48, 5, "slate", { tint: team, scale: 0.6, over: 2, ridgeCol: "#2a2622" });
    for (const x of [30, 74]) K.chimney(g, x - 2.5, 16, 5, 7, { pots: 2, mat: "ashlar" });
    // balustrade along the eaves
    for (let x = 7; x < 89; x += 2.2) K.rrect(g, x, 44.5, 1.3, 3.4, 0.5, "#e2d8bc", "rgba(40,30,20,.5)", 0.3);
    K.moulding(g, 5, 43.5, 86, 1.6, "#e6dcc2");
    // ---- the orrery plinth (the rings turn in anim) ----
    const [ox, oy] = ACA.orr;
    K.cylinder(g, ox, oy + 20, 5.5, 9, "ashlar", { scale: 0.4, cap: "#cfc2a4" });
    K.moulding(g, ox - 6.5, oy + 10, 13, 1.6, "#e2d8bc");
    K.line(g, ox, oy + 11, ox, oy, "#5a4a3a", 1.4); K.line(g, ox - 3, oy + 11, ox, oy + 6, "#5a4a3a", 0.7); K.line(g, ox + 3, oy + 11, ox, oy + 6, "#5a4a3a", 0.7);
    // ---- the library lantern ----
    K.wall(g, 66, 30, 22, 38, "ashlar", { scale: 0.4, ao: false });
    K.glassVault(g, 66, 20, 22, 30, 6, { ribs: 7, warm: wk });
    // the weather mast: an anemometer (its cups spin in anim) and a lightning rod
    const [ax, ay] = ACA.anem;
    K.line(g, ax + 0.5, 22, ax + 0.5, ay - 6, "rgba(0,0,0,.4)", 1.4); K.line(g, ax, 22, ax, ay - 6, "#3a3028", 1.1);
    for (const y of [12, 18]) K.line(g, ax - 2.5, y, ax + 2.5, y, "#3a3028", 0.6);
    K.circle(g, ax, ay - 6.5, 0.8, BRASS);
    // ---- the observatory: a drum with pilasters and a ribbed copper dome with its slit ----
    const [dx, dy, dr, dh] = ACA.dome;
    K.cylinder(g, dx, dy + 8, dr, 9, "ashlar", { scale: 0.5, cap: false });
    for (let i = -3; i <= 3; i++) { const xx = dx + i * dr * 0.29; K.line(g, xx, dy, xx, dy + 8 + Math.sqrt(1 - (i * 0.29) ** 2) * dr * 0.42, "rgba(0,0,0,.22)", 1); K.line(g, xx - 0.8, dy, xx - 0.8, dy + 8 + Math.sqrt(1 - (i * 0.29) ** 2) * dr * 0.42, "rgba(255,250,235,.35)", 0.6); }
    for (const i of [-2, 2]) K.win(g, dx + i * dr * 0.29 + (i < 0 ? 1 : -4), dy + 1.5, 3, 4.5, { sill: false, lit: wk });
    g.beginPath(); g.ellipse(dx, dy, dr + 0.8, (dr + 0.8) * 0.42, 0, 0, Math.PI); g.strokeStyle = BRASS; g.lineWidth = 1.4; g.stroke();
    const top = K.dome(g, dx, dy, dr, dh, "copper", { ribs: 10, scale: 0.5 });
    // the slit: two brass shutter rails and the dark (or star-lit) opening
    const sl = () => { g.beginPath(); g.moveTo(dx - 3.5, dy + 6); g.lineTo(dx - 2.6, top - 0.5); g.quadraticCurveTo(dx + 0.5, top - 2.5, dx + 2.6, top - 0.5); g.lineTo(dx + 3.5, dy + 6); g.closePath(); };
    sl(); const sg = g.createLinearGradient(0, top, 0, dy + 6);
    if (wk) { sg.addColorStop(0, "#1a2a5a"); sg.addColorStop(1, "#5aa0d8"); } else { sg.addColorStop(0, "#0e1220"); sg.addColorStop(1, "#24304a"); }
    g.fillStyle = sg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(dx + sd * 4.4, dy + 6); g.lineTo(dx + sd * 3.4, top); g.strokeStyle = OUT; g.lineWidth = 2; g.stroke(); g.strokeStyle = BRASS; g.lineWidth = 1.2; g.stroke(); }
    K.circle(g, dx, top - 1.5, 1.4, BRASS, OUT, 0.5);
    // ---- the front: rusticated ground floor, piano nobile with tall arched windows ----
    K.wall(g, 6, 48, 84, 84, "ashlar", { scale: 0.6, tint: "rgba(255,246,226,.12)" });
    K.moulding(g, 5, 47, 86, 2.4, "#e8dec4");
    for (let y = 68; y < 84; y += 3.4) K.line(g, 6.5, y, 89.5, y, "rgba(70,60,48,.45)", 0.7, "butt");
    K.moulding(g, 6, 66, 84, 1.8, "#e2d8bc");
    for (const x of [10, 19, 28, 63, 72, 81]) {
      K.win(g, x - 2.6, 51, 5.2, 12, { arched: true, lintel: "#e8dec4", lit: wk || K.hash(x, 2, 5) < 0.45, frame: "#f2ead6" });
      K.win(g, x - 2.2, 71, 4.4, 7, { lit: wk && x < 50, frame: "#f2ead6" });
    }
    // ---- the portico: steps, fluted columns, entablature, pediment with the owner's arms ----
    K.rrect(g, 32, 82, 32, 3, 0.6, "#c8beaa", OUT, 0.6); K.rrect(g, 29, 84.5, 38, 3, 0.6, "#b0a690", OUT, 0.6);
    K.wall(g, 35, 52, 26, 82, "ashlar", { scale: 0.55, tint: "rgba(0,0,0,.12)" });
    K.door(g, 48, 82, 9, 17, { open: wk, frame: BRASS, steps: false });
    K.win(g, 45.5, 55, 5, 6, { arched: true, lit: wk, frame: "#f2ead6", sill: false });
    for (const x of [36.5, 43, 53, 59.5]) {
      const gr = g.createLinearGradient(x - 2, 0, x + 2, 0); gr.addColorStop(0, "#cfc4ac"); gr.addColorStop(0.35, "#fbf5e6"); gr.addColorStop(1, "#8a806c");
      K.rrect(g, x - 1.9, 52, 3.8, 29, 0.6, gr, OUT, 0.6);
      for (const k of [-0.9, 0, 0.9]) K.line(g, x + k, 53.5, x + k, 79.5, "rgba(90,80,60,.35)", 0.4, "butt");
      K.rrect(g, x - 2.6, 50.5, 5.2, 2.2, 0.5, "#e8dec4", OUT, 0.5); K.rrect(g, x - 2.6, 80, 5.2, 2.2, 0.5, "#d0c6b0", OUT, 0.5);
    }
    K.moulding(g, 33, 46, 30, 4, "#ece2c8");
    for (let x = 35; x < 62; x += 2.4) K.circle(g, x, 49, 0.5, BRASS);
    K.poly(g, [[32, 46.5], [48, 36], [64, 46.5]], "#efe6cc", OUT, 0.8);
    K.poly(g, [[35.5, 45.6], [48, 38.4], [60.5, 45.6]], "rgba(0,0,0,.14)");
    K.line(g, 32, 46.5, 48, 36, "rgba(255,250,235,.7)", 0.8);
    // the arms: an open book under a brass gear on a team shield
    K.poly(g, [[45.2, 39.6], [50.8, 39.6], [50.8, 42.6], [48, 44.6], [45.2, 42.6]], col, OUT, 0.5);
    bigGear(g, 48, 41.3, 1.8, 8, BRASS, 0, { spokes: 0 });
    // armillary sphere on the apex
    K.line(g, 48, 36, 48, 32.5, "#5a4a3a", 0.8);
    K.circle(g, 48, 30.5, 2.6, null, BRASS, 0.7); g.beginPath(); g.ellipse(48, 30.5, 2.6, 0.9, -0.4, 0, TAU); g.strokeStyle = BRASS; g.lineWidth = 0.6; g.stroke(); K.circle(g, 48, 30.5, 0.7, BRASS_L);
    // banners between the outer columns, lamp posts at the steps
    K.banner(g, 37.9, 54, 3.6, 13, col, "gear"); K.banner(g, 54.5, 54, 3.6, 13, col, "gear");
    for (const x of [27, 69]) cp.lampPost(g, x, 89, 12);
    // a frieze of gilt letters
    for (let i = 0; i < 9; i++) K.rrect(g, 38 + i * 2.3, 47.3, 1.4, 1.2, 0.2, "#d8b060");
    g.restore();
  }
  function acaAnim(g, col, s, t, x, smoke, v) {
    const N = ACA.N, k = s / N, wk = work(x); g.scale(k, k);
    // the orrery: three rings and their planets about a brass sun
    const [ox, oy] = ACA.orr, sp = wk ? 1 : 0.15;
    K.glow(g, ox, oy, 6, "#ffd070", wk ? 0.6 : 0.3);
    for (const [r, n, c, ph] of [[4, 1, "#9ab0c8", 0], [7, 1.6, "#c87a4a", 2], [10, 2.4, "#d8c890", 4]]) {
      g.beginPath(); g.ellipse(ox, oy, r, r * 0.42, 0, 0, TAU); g.strokeStyle = "rgba(201,154,74,.8)"; g.lineWidth = 0.5; g.stroke();
      const a = t * sp * (1.6 / r * 4) + ph; K.line(g, ox, oy, ox + Math.cos(a) * r, oy + Math.sin(a) * r * 0.42, "rgba(160,120,50,.8)", 0.4);
      K.circle(g, ox + Math.cos(a) * r, oy + Math.sin(a) * r * 0.42, n * 0.7, c, OUT, 0.3);
    }
    K.circle(g, ox, oy, 2, "#ffd870", OUT, 0.4);
    // the great refractor in the slit: sweeps the sky while it researches
    const [sx, sy] = ACA.scope, a = wk ? -1.25 + Math.sin(t * 0.35) * 0.35 : -1.1, L = 26;
    g.save(); g.translate(sx, sy); g.rotate(a);
    K.rrect(g, -6, -2.2, 6, 4.4, 1, "#3a3028", OUT, 0.6);
    const tg = g.createLinearGradient(0, -3, 0, 3); tg.addColorStop(0, BRASS_L); tg.addColorStop(0.5, BRASS); tg.addColorStop(1, BRASS_D);
    g.beginPath(); g.moveTo(0, -2.2); g.lineTo(L, -3.2); g.lineTo(L, 3.2); g.lineTo(0, 2.2); g.closePath(); g.fillStyle = tg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    for (const u of [0.3, 0.6, 0.85]) K.line(g, L * u, -2.2 - u, L * u, 2.2 + u, "#6a4a1c", 1, "butt");
    K.rrect(g, L - 1, -4, 3.4, 8, 1, BRASS_D, OUT, 0.6);
    K.rrect(g, 6, -4.6, 8, 1.6, 0.6, "#3a3028");
    g.restore();
    if (wk) {
      const ex = sx + Math.cos(a) * (L + 2), ey = sy + Math.sin(a) * (L + 2);
      K.glow(g, ex, ey, 7, "#a8d8ff", 0.5);
      for (let i = 0; i < 5; i++) { const tw = Math.sin(t * 2.5 + i * 1.9); if (tw > 0.2) { const px = 30 + K.hash(i, 1, 52) * 50, py = -18 + K.hash(i, 2, 52) * 16; K.line(g, px - 1.6 * tw, py, px + 1.6 * tw, py, "rgba(230,240,255,.9)", 0.5); K.line(g, px, py - 1.6 * tw, px, py + 1.6 * tw, "rgba(230,240,255,.9)", 0.5); } }
      K.glow(g, 52, 30, 10, "#7ab8ff", 0.25 + 0.1 * Math.sin(t * 2));
      K.glow(g, 48, 74, 8, "#ffd080", 0.35);
    }
    for (const lx of [27, 69]) K.glow(g, lx, 75.5, 6 + Math.sin(t * 7 + lx) * 0.5, "#ffb860", 0.45);
    const [ax, ay] = ACA.anem;
    for (let i = 0; i < 3; i++) { const b = t * 4 + i / 3 * TAU, ex = ax + Math.cos(b) * 4, ey = ay + Math.sin(b) * 1.6; K.line(g, ax, ay, ex, ey, "#3a3028", 0.6); K.circle(g, ex, ey, 1, Math.sin(b) > 0 ? BRASS : BRASS_D, OUT, 0.3); }
    K.pennant(g, ax, ay - 5, col, t, 7, 3.4);
  }
  K.def("academy", { body: acaBody, anim: acaAnim, variant: (x) => (work(x) ? "work" : "") });

  // ============================================ Engineering Works (3x3) ============================================
  // The Concord's machine laboratory: a brick shop under a slate roof in the owner's colour with a glazed ridge
  // lantern, a great brass gear train set into its front driving a line shaft, a Tesla tower of copper coil and
  // brass torus rising over a riveted dynamo house, and a clockwork spider prototype slung from a test hoist in
  // the yard. While it researches the gears run hard, the coil arcs and the shop windows flicker with welding light.
  const WRK = { N: 96, g1: [21, 64, 14], g2: [41.5, 55, 7.6], g3: [52.2, 47.6, 4.2], coil: [79, 6], stack: [60, -6] };
  function wrkBody(g, col, s, v) {
    const N = WRK.N, wk = v === "work"; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.4);
    K.yardConcord(g, N, col);
    K.castBox(g, 4, 12, 66, 80, 34, 0.3);
    K.castBox(g, 70, 4, 20, 82, 64, 0.2);
    // ---- the shop: slate roof with a glazed ridge lantern, a stack ----
    const ridge = K.gable(g, 4, 8, 64, 36, 6, "slate", { tint: team, scale: 0.6, over: 2, ridgeCol: "#2a2622" });
    stack(g, WRK.stack[0], 20, 3.4, 20 - WRK.stack[1]);
    K.wall(g, 14, ridge - 3, 40, ridge + 4, "iron", { scale: 0.4, ao: false });
    K.glassVault(g, 14, ridge - 9, 40, ridge - 3, 4, { ribs: 10, warm: wk });
    // a bank of Leyden jars on the roof, wired to the tower (they glow in anim)
    for (let i = 0; i < 4; i++) { const jx = 18 + i * 6, jy = 32; K.cylinder(g, jx, jy, 2.2, 6, "#6a8a90", { cap: COP }); K.rrect(g, jx - 2.2, jy - 3, 4.4, 3, 0.8, "rgba(180,220,230,.55)"); K.line(g, jx, jy - 6, jx, jy - 8, COP, 0.6); }
    g.beginPath(); g.moveTo(18, 24); for (let i = 1; i < 4; i++) g.lineTo(18 + i * 6, 24); g.quadraticCurveTo(50, 20, 75, 30); g.strokeStyle = "#1a1410"; g.lineWidth = 0.6; g.stroke();
    // ---- the front: brick, ashlar dressings, a recess for the gear train, iron-framed windows ----
    K.wall(g, 4, 36, 64, 80, "brick", { scale: 0.5 });
    K.moulding(g, 3, 35, 66, 2.4, CREAM);
    cp.quoinsV(g, 64, 36, 80);
    // tall iron-framed shop windows (blue-white welding light inside while it works)
    for (const x of [40, 50, 59]) {
      const o = wk ? { arched: true, lintel: STONE, glass: "#d8f0ff", glass2: "#5a8ac8", frame: "#3a3632" } : { arched: true, lintel: STONE, frame: "#3a3632", lit: x === 59 };
      if (x === 40) continue;
      K.win(g, x - 3, 39, 6, 12, o);
    }
    K.win(g, 37, 64, 8, 13, { arched: false, lintel: STONE, frame: "#3a3632", lit: true, glass: "#ffd890" });
    K.moulding(g, 4, 76.5, 64, 3.5, "#a89c84");
    // the gear recess: a dark arched pit edged in brass; the gears themselves turn in anim
    const [g1x, g1y, g1r] = WRK.g1;
    g.beginPath(); g.moveTo(5.5, 78); g.lineTo(5.5, g1y - 1); g.arc(g1x, g1y - 1, g1x - 5.5, Math.PI, 0); g.lineTo(36.5, 78); g.closePath();
    g.fillStyle = "#140e0a"; g.fill(); g.strokeStyle = BRASS; g.lineWidth = 1.4; g.stroke();
    g.save(); g.clip(); K.glow(g, g1x, 74, 14, "#ff9040", wk ? 0.35 : 0.15); g.restore();
    for (let i = 0; i < 9; i++) { const a = Math.PI + i / 8 * Math.PI, R = g1x - 5.5; K.circle(g, g1x + Math.cos(a) * (R + 1.6), g1y - 1 + Math.sin(a) * (R + 1.6), 0.5, BRASS_L); }
    // the line shaft along the eaves, with pulleys and hangers
    K.line(g, 6, 41, 62, 41, OUT, 2.6, "butt"); K.line(g, 6, 41, 62, 41, "#8a8478", 1.6, "butt"); K.line(g, 6, 40.5, 62, 40.5, "rgba(255,250,230,.45)", 0.5, "butt");
    for (const x of [12, 30, 48]) { K.line(g, x, 37, x, 41, "#2a2622", 1); }
    // the belt from the small gear up to the shaft pulley
    K.line(g, WRK.g3[0] - 2.5, WRK.g3[1], 50 - 2.5, 41, "#2a1a10", 1.1); K.line(g, WRK.g3[0] + 2.5, WRK.g3[1], 50 + 2.5, 41, "#2a1a10", 1.1);
    // the door
    K.door(g, 52, 79, 8, 13, { arched: false, open: wk, frame: STONE, steps: false });
    K.banner(g, 57.5, 56, 4.2, 13, col, "gear");
    // a drafting-office sign of brass letters
    K.rrect(g, 8, 44, 24, 4, 0.5, "#2a1e14", OUT, 0.5); for (let i = 0; i < 8; i++) K.rrect(g, 9.6 + i * 2.8, 45, 1.6, 2, 0.2, "#e0b860");
    // ---- the dynamo house and the Tesla tower ----
    ironWall(g, 70, 52, 22, 82, { step: 11, scale: 0.5 });
    K.top(g, 69, 47, 24, 52, "iron", { scale: 0.45 });
    // dynamo: a green-painted drum with copper windings
    K.rrect(g, 73, 62, 16, 12, 3, "#2e4a3a", OUT, 0.7);
    for (let x = 75; x < 88; x += 1.4) K.line(g, x, 62.6, x, 73.4, "#c07a3a", 0.8, "butt");
    K.rrect(g, 73, 66.5, 16, 3, 0.8, "#24382c", OUT, 0.4);
    K.circle(g, 81, 68, 2, BRASS, OUT, 0.5);
    K.gauge(g, 76, 57, 1.6); K.gauge(g, 86, 57, 1.6);
    hazard(g, 70, 78, 22, 2.4);
    // the tower: an iron lattice core wound with copper, insulator discs, a brass torus and a ball
    const [cx, cy] = WRK.coil;
    K.cylinder(g, cx + 2, 50, 6, 5, "#5a5650", { cap: "#3a3632" });
    K.cylinder(g, cx + 2, 45, 4.2, 30, "#2a2622", { cap: false });
    g.save(); g.beginPath(); g.rect(cx + 2 - 4.4, 14, 8.8, 31); g.clip();
    for (let y = 16; y < 45; y += 1.5) { g.beginPath(); g.ellipse(cx + 2, y, 4.4, 1.6, 0, 0, Math.PI); g.strokeStyle = "#7a4220"; g.lineWidth = 1.2; g.stroke(); g.strokeStyle = "#e09a58"; g.lineWidth = 0.5; g.stroke(); }
    g.restore();
    for (const y of [15, 46]) K.cylinder(g, cx + 2, y, 5.4, 1.6, "#e8e0d0", { cap: "#f4eee2" });
    K.line(g, cx + 2, 13.4, cx + 2, cy + 6, "#3a3028", 1.6);
    g.beginPath(); g.ellipse(cx + 2, cy + 5, 8, 3, 0, 0, TAU); g.strokeStyle = OUT; g.lineWidth = 4.4; g.stroke();
    const tg = g.createLinearGradient(cx - 6, cy, cx + 10, cy + 6); tg.addColorStop(0, BRASS_L); tg.addColorStop(0.5, BRASS); tg.addColorStop(1, BRASS_D);
    g.strokeStyle = tg; g.lineWidth = 3.2; g.stroke();
    K.circle(g, cx + 2, cy, 3, "#d8d8e0", OUT, 0.6); K.circle(g, cx + 1, cy - 1, 1.1, "#ffffff");
    // cables from the dynamo to the tower
    g.beginPath(); g.moveTo(72, 60); g.quadraticCurveTo(66, 52, cx - 2, 42); g.strokeStyle = "#1a1410"; g.lineWidth = 1; g.stroke();
    // ---- yard: the test hoist with a clockwork spider prototype, parts and crates ----
    const hx = 58, hy = 90;
    K.ellipse(g, hx + 2, hy + 0.5, 9, 2, "rgba(0,0,0,.3)");
    for (const [a, b] of [[-9, 0], [9, 0], [-3, -3]]) K.line(g, hx + a, hy + b, hx, hy - 22, "#4a3a2a", 1.2);
    K.circle(g, hx, hy - 22, 1.2, BRASS, OUT, 0.4);
    cp.crate(g, 8, 92, 7, 5); cp.crate(g, 14, 92, 6, 4); cp.barrel(g, 22, 91, 2.2, 4);
    for (let i = 0; i < 3; i++) bigGear(g, 30 + i * 4, 90 - i * 0.6, 2.2 - i * 0.3, 8, i % 2 ? COP : "#8a8478", 0, { spokes: 0 });
    // a blueprint on an easel
    K.line(g, 82, 92, 84, 84, "#4a3420", 0.8); K.line(g, 88, 92, 86, 84, "#4a3420", 0.8);
    K.rrect(g, 80, 82, 10, 6.5, 0.3, "#2a4a8a", OUT, 0.5);
    for (let i = 0; i < 3; i++) K.line(g, 81.5, 83.5 + i * 1.6, 81.5 + 3 + K.hash(i, 1, 9) * 5, 83.5 + i * 1.6, "rgba(220,235,255,.8)", 0.4);
    K.circle(g, 87, 85, 1.3, null, "rgba(220,235,255,.8)", 0.4);
    g.restore();
  }
  function spider(g, x, y, sc, t, col) {
    g.save(); g.translate(x, y); g.scale(sc, sc);
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const kx = sd * (5 + i * 1.6), ky = -1 + i * 1.6 + Math.sin(t * 3 + i) * 0.6; K.line(g, sd * 2, 0, kx, ky - 3, "#2a2622", 1); K.line(g, kx, ky - 3, kx + sd * 1.6, ky + 3, "#2a2622", 0.8); }
    K.ellipse(g, 0, 0, 5, 3.2, BRASS, OUT, 0.6); K.ellipse(g, -1, -1, 2.6, 1.4, "rgba(255,240,200,.5)");
    K.circle(g, 4.2, 0.4, 1.8, "#3a3632", OUT, 0.4); K.circle(g, 4.8, 0.3, 0.6, "#ff5030");
    K.rrect(g, -2.4, -2.6, 4.8, 1.2, 0.4, col);
    g.restore();
  }
  function wrkAnim(g, col, s, t, x, smoke, v) {
    const N = WRK.N, k = s / N, wk = work(x); g.scale(k, k);
    const sp = wk ? 1 : 0.12, a = t * sp;
    const [g1x, g1y, g1r] = WRK.g1, [g2x, g2y, g2r] = WRK.g2, [g3x, g3y, g3r] = WRK.g3;
    g.save(); g.beginPath(); g.moveTo(5.5, 78); g.lineTo(5.5, g1y - 1); g.arc(g1x, g1y - 1, g1x - 5.5, Math.PI, 0); g.lineTo(36.5, 78); g.closePath(); g.clip();
    bigGear(g, g1x, g1y, g1r, 18, BRASS, a * 0.5, { spokes: 6 });
    g.restore();
    bigGear(g, g2x, g2y, g2r, 10, COP, -a * 0.5 * g1r / g2r + 0.3, { spokes: 4 });
    bigGear(g, g3x, g3y, g3r, 7, "#9a948a", a * 0.5 * g1r / g3r, { spokes: 0 });
    // the coil: a crackle of arcs to the torus while it researches, an occasional spark otherwise
    const [cx, cy] = WRK.coil, tx = cx + 2;
    const on = wk ? (t * 6) % 1 < 0.55 : (t * 0.9) % 4 < 0.12;
    K.glow(g, tx, cy, wk ? 14 : 7, "#a8d0ff", wk ? 0.35 + 0.25 * Math.abs(Math.sin(t * 13)) : 0.15);
    if (on) {
      const ph = Math.floor(t * 12);
      for (let j = 0; j < (wk ? 3 : 1); j++) {
        const a0 = K.hash(ph, j, 61) * TAU; let px = tx, py = cy;
        g.beginPath(); g.moveTo(px, py);
        for (let i = 0; i < 6; i++) { px += Math.cos(a0) * 3 + (K.hash(ph, j * 9 + i, 62) - 0.5) * 6; py += Math.sin(a0) * 2 + (K.hash(ph, j * 9 + i, 63) - 0.5) * 6; g.lineTo(px, py); }
        g.strokeStyle = "rgba(150,200,255,.5)"; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = "rgba(240,248,255,.95)"; g.lineWidth = 0.7; g.stroke();
      }
    }
    // the spider prototype on the hoist chain, twitching on test
    const hx = 58, hy = 90, sw = Math.sin(t * 1.3) * (wk ? 1.2 : 0.3);
    K.line(g, hx, hy - 22, hx + sw, hy - 9, "#2a2622", 0.6);
    spider(g, hx + sw, hy - 6, 0.9, wk ? t : 0, col);
    if (wk) {
      const ph = Math.floor(t * 7), on2 = (t * 7) % 1 < 0.5 && K.hash(ph, 3, 41) < 0.8;
      if (on2) { const wx = 49 + K.hash(ph, 1, 41) * 14, wy = 42 + K.hash(ph, 2, 41) * 6; K.glow(g, wx, wy, 6, "#b8d8ff", 0.8); }
      smoke.push([WRK.stack[0] * k, WRK.stack[1] * k, 0.7]);
    } else smoke.push([WRK.stack[0] * k, WRK.stack[1] * k, 0.3]);
    smoke.push([90 * k, 50 * k, -0.15]);
    for (let i = 0; i < 4; i++) K.glow(g, 18 + i * 6, 29, 4, "#a8e0ff", (wk ? 0.35 : 0.12) + (wk ? 0.2 * Math.sin(t * 9 + i * 1.7) : 0));
  }
  K.def("works", { body: wrkBody, anim: wrkAnim, variant: (x) => (work(x) ? "work" : "") });

  // ============================================ Marksman Lodge (3x3) ============================================
  // A gentlemen's shooting club: a steep-roofed lodge, brick below and timber-framed above, a stag's antlers over the
  // door, a stereo rangefinder on the ridge and a brass weathercock; beside it the covered firing gallery under a
  // riveted iron pent roof, and in front the range, its targets riding a clockwork carriage along a rail. While it
  // researches the carriage runs, the marksmen fire from the gallery and the struck targets rock.
  const LOD = { N: 96, chim: [18, -2], rail: [10, 88, 86], vane: [44, 2], tower: [78, 6], trap: [83, 85] };
  function lodBody(g, col, s, v) {
    const N = LOD.N, wk = v === "work"; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.42);
    K.yardConcord(g, N, col);
    // ---- the range: a strip of turf with a sand butt and the target rail ----
    K.rrect(g, 5, 78, 86, 15, 1.5, K.pat(g, "moss", 0.55), OUT, 0.6);
    K.rrect(g, 5, 78, 86, 15, 1.5, "rgba(110,140,60,.3)");
    for (let x = 8; x < 90; x += 6) K.line(g, x, 79, x, 92, "rgba(240,236,210,.18)", 0.6, "butt");
    const [r0, ry, r1] = LOD.rail;
    K.line(g, r0, ry + 1.4, r1, ry + 1.4, "#2a2622", 1.4, "butt"); K.line(g, r0, ry + 0.8, r1, ry + 0.8, "#8a8478", 0.5, "butt");
    for (let x = r0 + 2; x < r1; x += 4) K.line(g, x, ry + 0.4, x, ry + 2.4, "#4a3420", 1);
    // the carriage's drive: a gearbox with a crank wheel at the west end of the rail
    K.rrect(g, 3.5, ry - 5, 6, 7, 1, "#4a4640", OUT, 0.6); K.circle(g, 6.5, ry - 1.5, 2, BRASS, OUT, 0.5);
    K.castBox(g, 6, 8, 52, 78, 46, 0.3);
    K.castBox(g, 60, 38, 32, 74, 24, 0.25);
    // ---- the lodge: a steep slate gable in the owner's colour, a dormer, a big chimney ----
    const ridge = K.gable(g, 6, 10, 52, 38, 13, "slate", { tint: team, scale: 0.6, over: 2.5, ridgeCol: "#2a2622" });
    // half-hipped bargeboards: carved timber along the eaves
    for (let x = 4; x < 60; x += 3) K.poly(g, [[x, 38], [x + 1.5, 40], [x + 3, 38]], "#5a3a20", OUT, 0.3);
    dormer(g, 26, 24, 8, 8, team);
    K.chimney(g, LOD.chim[0] - 4, 22, 8, 22, { pots: 2 });
    // stereo rangefinder on the ridge
    const rfY = ridge - 4;
    K.line(g, 41, ridge, 41, rfY, "#3a3028", 1.2); K.line(g, 49, ridge, 49, rfY, "#3a3028", 1.2);
    K.rrect(g, 36, rfY - 2.2, 18, 3.4, 1.6, BRASS, OUT, 0.6); K.line(g, 37, rfY - 1.6, 53, rfY - 1.6, "rgba(255,240,200,.6)", 0.5);
    for (const x of [35.4, 54.6]) { K.circle(g, x, rfY - 0.5, 1.9, BRASS_D, OUT, 0.5); K.circle(g, x, rfY - 0.5, 1, "#a8d0e8"); }
    // the weathercock
    const [vx, vy] = LOD.vane;
    K.line(g, vx, ridge, vx, vy - 4, "#2a2420", 0.9);
    K.line(g, vx - 3, vy, vx + 3, vy, "#2a2420", 0.5); K.line(g, vx, vy - 1.5, vx, vy + 1.5, "#2a2420", 0.5);
    K.poly(g, [[vx - 3.5, vy - 5], [vx - 1, vy - 6.8], [vx + 1.4, vy - 5.6], [vx + 3.5, vy - 7.4], [vx + 2.4, vy - 4.2], [vx - 2.6, vy - 4]], BRASS, OUT, 0.4);
    // ---- upper floor: timber-framed, jettied over the brick ground floor ----
    K.wall(g, 6, 38, 52, 55, "#e6dcc0", { ao: true });
    K.court.timberFrame(g, 6, 38, 52, 55);
    K.win(g, 14, 42, 6, 8, { lit: true, frame: "#4a3220", sill: false }); K.win(g, 42, 42, 6, 8, { lit: wk, frame: "#4a3220", sill: false });
    K.rrect(g, 5, 54.4, 54, 2.2, 0.4, "#4a3220", OUT, 0.6);
    for (let x = 8; x < 58; x += 6) K.rrect(g, x, 56.4, 1.6, 1.8, 0.3, "#3a2614");
    // ground floor: brick with a stone plinth, a big arched window, the door under the antlers
    K.wall(g, 7, 56.5, 50, 78, "brick", { scale: 0.5 });
    K.win(g, 11, 61, 12, 10, { arched: true, lintel: STONE, frame: "#e8dcc0" });
    K.win(g, 44, 62, 8, 9, { lintel: STONE, lit: wk, frame: "#e8dcc0" });
    K.door(g, 34, 77.5, 7, 12, { frame: STONE, steps: false, open: wk });
    // antlers on a shield
    K.poly(g, [[31.5, 58.5], [36.5, 58.5], [36.5, 61], [34, 62.6], [31.5, 61]], col, OUT, 0.5);
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(34 + sd * 1.2, 59); g.quadraticCurveTo(34 + sd * 5, 58, 34 + sd * 6, 54.5); g.strokeStyle = "#efe4c8"; g.lineWidth = 1; g.stroke(); K.line(g, 34 + sd * 4, 57.6, 34 + sd * 3.6, 55.4, "#efe4c8", 0.7); K.line(g, 34 + sd * 5.4, 56.4, 34 + sd * 6.8, 55, "#efe4c8", 0.6); }
    K.moulding(g, 6, 76, 52, 2.4, "#a89c84");
    wallLamp(g, 39, 62, 1);
    // ---- the spotting tower behind the gallery: an iron lattice, a copper-roofed lookout with a brass telescope ----
    const [tx, tt] = LOD.tower;
    K.castBox(g, tx - 5, 20, 10, 36, 50, 0.2);
    truss(g, tx - 5, 36, tx - 3.5, tt + 8, 2.4, "#4a4640", 1); truss(g, tx + 3, 36, tx + 1.5, tt + 8, 2.4, "#3a3632", 1);
    K.wall(g, tx - 6.5, tt, 13, tt + 9, "planks", { scale: 0.4, ao: false });
    K.win(g, tx - 4.5, tt + 1.6, 9, 4, { lit: true, sill: false, frame: "#4a3220" });
    K.rrect(g, tx - 8, tt + 8.4, 16, 1.8, 0.4, "#5a3a20", OUT, 0.5);
    for (let x = tx - 7.5; x <= tx + 7.5; x += 1.5) K.line(g, x, tt + 8.6, x, tt + 6, "#2a1a10", 0.4);
    K.line(g, tx - 7.5, tt + 6, tx + 7.5, tt + 6, "#2a1a10", 0.7);
    K.cone(g, tx, tt, 9, 8, "copper", { scale: 0.4 });
    g.save(); g.translate(tx + 6, tt + 5); g.rotate(0.3); K.rrect(g, -1, -1, 8, 2, 0.8, BRASS, OUT, 0.5); K.rrect(g, 6, -1.4, 1.6, 2.8, 0.4, BRASS_D); g.restore();
    K.flagpole(g, tx, tt - 8, 8);
    // ---- the firing gallery: posts, a riveted pent roof, the shooting bench, the club's pennants ----
    const gx0 = 60, gx1 = 92;
    K.wall(g, gx0, 46, gx1 - gx0, 74, "#2a1e16", { ao: true });
    g.save(); g.beginPath(); g.rect(gx0, 46, gx1 - gx0, 28); g.clip(); K.glow(g, 76, 70, 18, "#ffb060", wk ? 0.35 : 0.12); g.restore();
    for (let x = gx0 + 3; x < gx1; x += 7) K.line(g, x, 50, x, 66, "rgba(200,170,120,.2)", 0.6);    // gun racks in the back
    K.gable(g, gx0, 30, gx1 - gx0, 46, 1.5, "slate", { tint: team, scale: 0.5, over: 1.5, ridgeCol: "#2a2622" });
    K.rrect(g, gx0 - 1.5, 44.6, gx1 - gx0 + 3, 2, 0.4, "#5a3a20", OUT, 0.5);
    // a copper steam pipe from the lodge's boiler warming the gallery, with a valve
    pipeRun(g, [[58, 50], [61, 50], [61, 44]], 0.8, COP, 0); cp.valve(g, 61, 47, 1.3);
    for (const x of [gx0 + 1, gx0 + 11.5, gx0 + 21, gx1 - 1]) { K.rrect(g, x - 1, 46, 2, 28, 0.3, "#5a3a20", OUT, 0.5); K.line(g, x - 0.5, 46.5, x - 0.5, 73.5, "rgba(255,230,190,.3)", 0.4); }
    K.rrect(g, gx0, 66, gx1 - gx0, 3, 0.5, "#7a5230", OUT, 0.6); K.line(g, gx0, 66.6, gx1, 66.6, "rgba(255,230,190,.35)", 0.5);
    K.rrect(g, gx0, 69, gx1 - gx0, 5, 0.3, "#5a3a20", OUT, 0.5);
    // sandbag rests on the bench
    for (const x of [64, 74, 84]) K.rrect(g, x, 64.6, 4, 1.8, 0.9, "#b09a6a", OUT, 0.4);
    for (const x of [62, 70, 78, 86]) { g.beginPath(); g.moveTo(x, 46.5); g.lineTo(x + 6, 46.5); g.lineTo(x + 3, 50); g.closePath(); g.fillStyle = (x / 8) % 2 ? col : "#efe4c8"; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.3; g.stroke(); }
    // ---- spotting telescope on a tripod, a cartridge chest, a scoreboard ----
    const sx = 72, sy = 84;
    for (const d of [-2.4, 2.4, 0]) K.line(g, sx + d, sy + (d ? 0 : 1), sx, sy - 6, "#3a2a18", 0.7);
    g.save(); g.translate(sx, sy - 6.5); g.rotate(0.35); K.rrect(g, -4, -1, 9, 2, 0.8, BRASS, OUT, 0.5); K.rrect(g, 4, -1.4, 1.6, 2.8, 0.4, BRASS_D); g.restore();
    // the clockwork clay trap: a riveted drum with a spring arm and a stack of clays
    const [cx, cy] = LOD.trap;
    K.ellipse(g, cx + 2, cy + 0.6, 6, 1.6, "rgba(0,0,0,.3)");
    K.cylinder(g, cx, cy, 4, 3.4, "iron", { scale: 0.35, cap: "#5a5650" });
    bigGear(g, cx - 1.6, cy - 1.4, 1.8, 8, BRASS, 0, { spokes: 0 });
    for (let i = 0; i < 4; i++) K.ellipse(g, cx + 6, cy - 0.6 - i * 0.9, 1.8, 0.7, "#d8703a", OUT, 0.3);
    // the score slate on the gallery's end post
    K.rrect(g, 88.5, 48.5, 6, 5, 0.4, "#1e2a22", OUT, 0.5); for (let i = 0; i < 3; i++) K.line(g, 89.5, 50 + i * 1.2, 93.5, 50 + i * 1.2, "rgba(240,236,220,.7)", 0.3);
    g.restore();
  }
  function lodAnim(g, col, s, t, x, smoke, v) {
    const N = LOD.N, k = s / N, wk = work(x); g.scale(k, k);
    const [r0, ry, r1] = LOD.rail;
    // the carriage runs while it researches; three targets on it, the struck one rocks
    const off = wk ? Math.sin(t * 0.5) * 10 : 0;
    const ph = (t * 0.8) % 1, shot = Math.floor(t * 0.8) % 3, hit = wk && ph < 0.35 ? 1 - ph / 0.35 : 0;
    K.circle(g, 6.5, ry - 1.5, 2, null, OUT, 0.4);
    const ca = t * (wk ? 2 : 0); K.line(g, 6.5, ry - 1.5, 6.5 + Math.cos(ca) * 1.8, ry - 1.5 + Math.sin(ca) * 1.8, BRASS_D, 0.7);
    K.line(g, 9.5, ry - 0.5, 30 + off, ry - 0.5, "#2a2622", 0.4);
    for (let i = 0; i < 3; i++) {
      const tx = 30 + i * 22 + off, rk = i === shot ? Math.sin(ph * 30) * hit * 0.22 : 0;
      K.rrect(g, tx - 4, ry - 1, 8, 2.4, 0.5, "#4a4640", OUT, 0.4);
      for (const d of [-2.6, 2.6]) K.circle(g, tx + d, ry + 1.4, 1, "#2a2622");
      g.save(); g.translate(tx, ry - 1); g.rotate(rk);
      K.line(g, 0, 0, 0, -5, "#5a3a20", 1.2);
      K.circle(g, 0, -8.6, 4.6, "#efe6cc", OUT, 0.6); K.circle(g, 0, -8.6, 3.3, null, "#2a2016", 0.5); K.circle(g, 0, -8.6, 2, col); K.circle(g, 0, -8.6, 0.8, "#efe6cc");
      if (wk) for (let j = 0; j < 3; j++) K.circle(g, -2 + K.hash(i, j, 53) * 4, -10.6 + K.hash(i, j + 3, 53) * 4, 0.45, "#1a1008");
      g.restore();
      if (i === shot && hit > 0) for (let j = 0; j < 4; j++) { const a = j * 1.6 + i; K.line(g, tx + Math.cos(a) * 3, ry - 9.6 + Math.sin(a) * 3, tx + Math.cos(a) * (4 + 5 * (1 - hit)), ry - 9.6 + Math.sin(a) * (4 + 5 * (1 - hit)), `rgba(240,220,170,${hit})`, 0.6); }
    }
    // marksmen at the bench: rifles laid on the sandbags, a flash and a puff on each shot
    for (let i = 0; i < 3; i++) {
      const mx = 66 + i * 10;
      K.circle(g, mx, 60.5, 1.4, "#e2b88e", OUT, 0.3); K.rrect(g, mx - 1, 58.4, 2, 1, 0.3, "#3a3a2a");
      K.rrect(g, mx - 2, 62, 4, 4, 1, i === 1 ? col : "#4a5a3a", OUT, 0.4);
      K.line(g, mx + 0.5, 63.5, mx - 2.5, 69, "#2a1a10", 0.9);
      if (wk && i === shot) {
        if (ph < 0.1) { K.glow(g, mx - 2.8, 69.5, 6, "#ffe0a0", 0.9); K.circle(g, mx - 2.8, 69.5, 1.2, "#fff6d0"); }
        if (ph < 0.6) K.circle(g, mx - 3 - ph * 5, 69 - ph * 8, 1.5 + ph * 5, `rgba(225,220,205,${0.55 * (1 - ph / 0.6)})`);
      }
    }
    K.glow(g, 41, 66, 5 + Math.sin(t * 7) * 0.4, "#ffb860", 0.45);
    // the trap's arm: cocked, and while the club shoots it flings a clay out over the range
    const [cx, cy] = LOD.trap, q = (t * 0.45) % 1, fling = wk && q < 0.25;
    const aa = fling ? -0.4 - q * 10 : -0.4;
    K.line(g, cx, cy - 3.4, cx + Math.cos(Math.PI + aa) * 5, cy - 3.4 + Math.sin(Math.PI + aa) * 5, "#3a3028", 0.9);
    if (wk && q < 0.6) { const u = q / 0.6, px = cx - u * 60, py = cy - 6 - Math.sin(u * Math.PI) * 22; K.ellipse(g, px, py, 1.6, 0.6, "#e07a40", OUT, 0.3); if (u > 0.75) { K.glow(g, px, py, 4, "#ffd090", 0.6); } }
    K.pennant(g, LOD.tower[0], LOD.tower[1] - 16, col, t, 9, 4.5);
    smoke.push([LOD.chim[0] * k, LOD.chim[1] * k, 0.4]);
  }
  K.def("lodge", { body: lodBody, anim: lodAnim, variant: (x) => (work(x) ? "work" : "") });

  // ======================================= Steam Foundry / Heavy Foundry (4x4) =======================================
  // The Steam Foundry: a brick casting hall under a north-light sawtooth roof (slates in the owner's colour, glazing
  // catching the sky), three banded stacks, a riveted cupola furnace on the west end with a charging bridge and a
  // glowing tap pouring into a ladle, and on the east an iron-vaulted assembly hangar whose roller shutter rolls up on
  // the lit floor while a machine takes shape; rails run out of it across the yard. The Heavy Foundry is the same
  // works refitted: the hangar replaced by a taller armour-plated heavy bay with hazard-striped doors, a fourth and
  // taller stack, and a lattice gantry crane straddling the bay with a hull plate slung from its trolley.
  const FND = { N: 128, stacks: [[42, -24], [60, -30], [78, -24]], hstack: [118, -40], cup: [18, 112, 10], tap: [18, 106] };
  // a machine silhouette on the assembly floor (what the foundry is building), drawn as a warm-rimmed shape
  function machineSil(g, kind, cx, fy, sc, p, t) {
    g.save(); g.translate(cx, fy); g.scale(sc, sc); g.globalAlpha = 0.35 + 0.65 * p;
    const f = "#2a1608";
    if (kind === "walker") {
      for (const sd of [-1, 1]) { K.line(g, sd * 3, -12, sd * 6, -6, f, 2.2); K.line(g, sd * 6, -6, sd * 4, 0, f, 2.2); }
      K.rrect(g, -7, -20, 14, 9, 3, f); K.rrect(g, -2, -24, 3, 5, 1, f);
    } else if (kind === "ironclad" || kind === "dreadnought") {
      K.rrect(g, -13, -7, 26, 7, 3, f); K.rrect(g, -6, -12, 12, 6, 2, f); K.line(g, 4, -10, 14, -12, f, 2); K.rrect(g, -2, -16, 2.4, 5, 0.6, f);
    } else if (kind === "mortar") {
      K.circle(g, -6, -3, 3.2, f); K.circle(g, 6, -3, 3.2, f); K.rrect(g, -8, -7, 16, 4, 1, f); K.line(g, 0, -6, 5, -15, f, 4.5);
    } else {
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { K.line(g, sd * 2, -6, sd * (7 + i * 2), -10 + i * 2, f, 1.3); K.line(g, sd * (7 + i * 2), -10 + i * 2, sd * (9 + i * 2), 0, f, 1.1); }
      K.ellipse(g, 0, -6, 6, 4, f);
    }
    g.restore();
  }
  function fndBody(g, col, s, v, heavy) {
    const N = FND.N, wk = v === "work"; g.save(); g.scale(s / N, s / N);
    const team = K.alpha(col, 0.4);
    K.yardConcord(g, N, col);
    // ---- yard: rail spur out of the hangar, ingot stacks, coal, a ladle ----
    for (const x of [heavy ? 98 : 100, heavy ? 112 : 110]) { K.line(g, x, 112, x, 126, "#2a2622", 1.6, "butt"); K.line(g, x - 0.4, 112, x - 0.4, 126, "#9a948a", 0.5, "butt"); }
    for (let y = 114; y < 126; y += 3) K.line(g, (heavy ? 96 : 98), y, (heavy ? 114 : 112), y, "#4a3420", 1.2, "butt");
    // ---- cast shadows ----
    K.castBox(g, 28, 14, 58, 112, 42, 0.3);
    K.castEllipse(g, 18, 110, 10, 4, 80, 0.22);
    if (heavy) { K.castBox(g, 84, 24, 42, 114, 70, 0.3); K.castBox(g, 84, 0, 42, 10, 120, 0.12); } else K.castBox(g, 88, 22, 36, 114, 58, 0.3);
    // ---- the stacks behind the hall ----
    for (const [x, top] of FND.stacks) stack(g, x, 22, x === 60 ? 4.6 : 4, 22 - top, { band: 8 });
    if (heavy) stack(g, FND.hstack[0], 26, 5.4, 26 - FND.hstack[1], { band: 8, mat: "iron", scale: 0.45 });
    // ---- the sawtooth roof: slate slopes facing us, glazed north lights catching the sky ----
    const rx0 = 28, rx1 = 88, rb = 16, re = 60, nT = 4, td = (re - rb) / nT;
    for (let i = 0; i < nT; i++) {
      const y0 = rb + i * td;
      // glazing strip (the steep north face's top edge seen over the ridge) and the slate slope
      const gg = g.createLinearGradient(0, y0, 0, y0 + 3.4); gg.addColorStop(0, "#d8f0f4"); gg.addColorStop(1, "#5a7a8a");
      K.rrect(g, rx0, y0, rx1 - rx0, 3.4, 0, gg, OUT, 0.6);
      for (let x = rx0 + 3; x < rx1; x += 4) K.line(g, x, y0, x, y0 + 3.4, "#2a2622", 0.6, "butt");
      if (wk) K.rrect(g, rx0, y0 + 1.4, rx1 - rx0, 2, 0, "rgba(255,170,80,.35)");
      g.save(); g.beginPath(); g.rect(rx0, y0 + 3.4, rx1 - rx0, td - 3.4); g.clip();
      g.fillStyle = K.pat(g, "slate", 0.55, rx0, y0); g.fillRect(rx0, y0 + 3.4, rx1 - rx0, td);
      g.fillStyle = team; g.fillRect(rx0, y0 + 3.4, rx1 - rx0, td);
      const sg = g.createLinearGradient(0, y0 + 3.4, 0, y0 + td); sg.addColorStop(0, "rgba(255,240,210,.18)"); sg.addColorStop(1, "rgba(0,0,0,.4)"); g.fillStyle = sg; g.fillRect(rx0, y0 + 3.4, rx1 - rx0, td);
      g.restore();
      K.line(g, rx0, y0 + td, rx1, y0 + td, OUT, 1, "butt");
    }
    K.rrect(g, rx0 - 1, rb - 1, rx1 - rx0 + 2, re - rb + 1, 0.5, null, OUT, 1);
    // roof vents
    for (const x of [44, 72]) { K.cylinder(g, x, 50, 2.2, 4, "iron", { scale: 0.4, cap: "#1a1816" }); K.cone(g, x, 46, 3, 2.6, "#4a4640"); }
    // ---- the hall's front: brick, ashlar bands, tall iron windows, the great casting-shop door ----
    K.wall(g, 28, 60, 60, 112, "brick", { scale: 0.55 });
    K.moulding(g, 27, 59, 62, 2.6, CREAM);
    cp.quoinsV(g, 84, 60, 112);
    K.moulding(g, 28, 106, 60, 4, "#a89c84");
    for (const x of [36, 80]) K.win(g, x - 3.5, 66, 7, 22, { arched: true, lintel: STONE, frame: "#3a3632", glass: "#ffc070", glass2: "#c04a18" });
    for (const x of [36, 80]) K.win(g, x - 3, 92, 6, 10, { lintel: STONE, frame: "#3a3632", glass: "#ffb060", glass2: "#a03a10", lit: wk || x > 50 });
    // the casting-shop door: an arched opening onto the pour (molten light; it flickers in anim)
    const dx0 = 46, dx1 = 70, dTop = 72;
    const dp = () => { g.beginPath(); g.moveTo(dx0, 108); g.lineTo(dx0, dTop + 12); g.arc((dx0 + dx1) / 2, dTop + 12, (dx1 - dx0) / 2, Math.PI, 0); g.lineTo(dx1, 108); g.closePath(); };
    dp(); g.fillStyle = "#1a0e08"; g.fill();
    g.save(); dp(); g.clip();
    const ig = g.createLinearGradient(0, dTop, 0, 108); ig.addColorStop(0, "#2a1408"); ig.addColorStop(0.6, wk ? "#a8501c" : "#5a2a10"); ig.addColorStop(1, wk ? "#ffb050" : "#a04a18"); g.fillStyle = ig; g.fillRect(dx0, dTop, dx1 - dx0, 36);
    for (let x = dx0 + 3; x < dx1; x += 5) K.line(g, x, dTop, x, 108, "rgba(40,20,8,.5)", 1, "butt");
    // a crucible tipping and a mould line on the floor
    K.line(g, dx0, dTop + 6, dx1, dTop + 6, "#1a0e08", 2, "butt");
    K.rrect(g, 52, 90, 8, 6, 1.5, "#2a1a10"); K.line(g, 56, dTop + 6, 56, 90, "#1a0e08", 0.8);
    for (let x = dx0 + 2; x < dx1 - 2; x += 5) K.rrect(g, x, 104, 3.6, 2.4, 0.5, wk ? "#ffd070" : "#c86020");
    g.restore();
    dp(); g.strokeStyle = STONE; g.lineWidth = 2; g.stroke();
    for (let i = 0; i < 11; i++) { const a = Math.PI + i / 10 * Math.PI, R = (dx1 - dx0) / 2; K.line(g, 58 + Math.cos(a) * R, dTop + 12 + Math.sin(a) * R, 58 + Math.cos(a) * (R + 3), dTop + 12 + Math.sin(a) * (R + 3), "rgba(80,64,48,.7)", 0.7); }
    K.rrect(g, 54, dTop - 4.5, 8, 5, 0.6, col, OUT, 0.6); bigGear(g, 58, dTop - 2, 1.8, 8, BRASS, 0, { spokes: 0 });
    // brass letters over the door, a banner each side, gauges on the steam main
    K.rrect(g, 40, 62, 36, 4, 0.6, "#2a1e14", OUT, 0.6); for (let i = 0; i < 12; i++) K.rrect(g, 42 + i * 2.75, 63, 1.6, 2, 0.2, "#e0b860");
    K.banner(g, 41, 70, 4, 14, col, "gear"); K.banner(g, 71, 70, 4, 14, col, "gear");
    pipeRun(g, [[30, 70], [30, 104]], 1.2, COP, 3); gauges(g, 31, 84, 1);
    // ---- the cupola furnace: brick hearth, riveted iron shell in bands, flared spark arrester ----
    const [cx, cf, cr] = FND.cup;
    // charging bridge from the hall roof to the furnace mouth
    truss(g, 28, 26, 22, 26, 3, "#4a4640", 1); K.line(g, 21, 23, 30, 23, "#2a2622", 0.6);
    K.cylinder(g, cx, cf, cr + 2.5, 14, "brick", { scale: 0.5, cap: "#3a2a20" });
    const ct = tank(g, cx, cf - 14, cr, 58, "iron", { bands: 6, scale: 0.45, cap: false });
    K.cylinder(g, cx, ct + 2, cr + 1.4, 4, "iron", { scale: 0.4, cap: "#1a1210" });
    g.beginPath(); g.moveTo(cx - cr - 1.4, ct - 2); g.lineTo(cx - 6, ct - 14); g.lineTo(cx + 6, ct - 14); g.lineTo(cx + cr + 1.4, ct - 2); g.closePath(); g.fillStyle = "#2a2622"; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
    const cg = g.createLinearGradient(cx - 10, 0, cx + 10, 0); cg.addColorStop(0, "rgba(255,240,210,.2)"); cg.addColorStop(1, "rgba(0,0,0,.4)"); g.fillStyle = cg; g.fill();
    K.ellipse(g, cx, ct - 14, 6, 2.4, "#0a0605", OUT, 0.6);
    K.rrect(g, cx - 7, ct - 20, 14, 2, 0.4, "#3a3632", OUT, 0.5);           // the arrester cap
    for (const x of [cx - 5, cx + 5]) K.line(g, x, ct - 18, x, ct - 14, "#3a3632", 0.8);
    // tuyeres: the blast main ringing the furnace, with its blower pipe
    g.beginPath(); g.ellipse(cx, cf - 22, cr + 2, (cr + 2) * 0.42, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 3.2; g.stroke(); g.strokeStyle = COP; g.lineWidth = 2.2; g.stroke();
    for (const a of [0.3, 1.2, 2, 2.8]) { const x = cx + Math.cos(a) * (cr + 2), y = cf - 22 + Math.sin(a) * (cr + 2) * 0.42; K.line(g, x, y, x, y + 4, OUT, 2); K.line(g, x, y, x, y + 4, COP, 1.2); }
    // the tap hole and the pour into a ladle
    const [tx, ty] = FND.tap;
    K.rrect(g, tx - 3, ty - 4, 6, 5, 2, "#1a0e08", OUT, 0.6);
    K.rrect(g, tx - 2, ty - 3, 4, 3, 1.5, wk ? "#ffe080" : "#c05018");
    K.line(g, tx, ty + 1, 26, 117, OUT, 3); K.line(g, tx, ty + 1, 26, 117, wk ? "#ffc040" : "#7a2a10", 1.8);
    K.cylinder(g, 28, 122, 4, 4, "iron", { scale: 0.4, cap: wk ? "#ffd060" : "#7a3010" });
    K.gauge(g, cx + 6, cf - 30, 1.8);
    K.rrect(g, cx - 2.5, cf - 50, 5, 4, 0.6, col, OUT, 0.5);
    // ingots and coal
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) K.rrect(g, 38 + j * 4 + i * 2, 118 - i * 2, 4, 2, 0.4, "#6a6660", OUT, 0.4);
    cp.heap(g, 62, 122, 9, 3.5, "#1c1a18", "#3c3632");
    if (!heavy) {
      // ---- the assembly hangar: an iron barrel vault running back, its arched front, a roller shutter ----
      const hx0 = 88, hx1 = 124, sp = 62, ap = 46, D = 30;
      const arch = (dy) => { g.moveTo(hx0, sp + dy); g.bezierCurveTo(hx0, ap - 10 + dy, hx1, ap - 10 + dy, hx1, sp + dy); };
      g.save(); g.beginPath(); arch(0); g.lineTo(hx1, sp - D); g.bezierCurveTo(hx1, ap - 10 - D, hx0, ap - 10 - D, hx0, sp - D); g.closePath(); g.clip();
      g.fillStyle = "#6a6e74"; g.fillRect(hx0, ap - D - 12, hx1 - hx0, sp - ap + D + 14);
      for (let xx = hx0 + 1; xx < hx1; xx += 2) K.line(g, xx, ap - D - 12, xx, sp + 2, "rgba(20,20,24,.35)", 0.7, "butt");
      g.fillStyle = K.alpha(col, 0.22); g.fillRect(hx0, ap - D - 12, hx1 - hx0, sp - ap + D + 14);
      const rg = g.createLinearGradient(hx0, 0, hx1, 0); rg.addColorStop(0, "rgba(255,240,210,.25)"); rg.addColorStop(0.4, "rgba(255,240,210,.05)"); rg.addColorStop(1, "rgba(0,0,0,.5)"); g.fillStyle = rg; g.fillRect(hx0, ap - D - 12, hx1 - hx0, sp - ap + D + 14);
      for (let k = 1; k < 6; k++) { g.beginPath(); arch(-D * k / 6); g.strokeStyle = "rgba(20,14,10,.55)"; g.lineWidth = 1; g.stroke(); }
      g.restore();
      g.beginPath(); arch(0); g.lineTo(hx1, sp - D); g.bezierCurveTo(hx1, ap - 10 - D, hx0, ap - 10 - D, hx0, sp - D); g.closePath(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
      // skylight strip along the crown
      K.line(g, 104, ap - 3, 104, ap - 3 - D * 0.85, "rgba(200,235,245,.65)", 2.4, "butt");
      // the front: arched iron-framed fanlight over brick, the shutter
      g.save(); g.beginPath(); arch(0); g.lineTo(hx1, 114); g.lineTo(hx0, 114); g.closePath(); g.clip();
      g.fillStyle = K.pat(g, "brick", 0.55, hx0, ap); g.fillRect(hx0, ap - 10, hx1 - hx0, 70);
      K.lightFace(g, hx0, ap - 10, hx1 - hx0, 124 - ap);
      g.restore();
      g.beginPath(); arch(0); g.lineTo(hx1, 114); g.lineTo(hx0, 114); g.closePath(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
      g.beginPath(); g.moveTo(hx0 + 4, sp + 2); g.bezierCurveTo(hx0 + 4, ap - 4, hx1 - 4, ap - 4, hx1 - 4, sp + 2); g.closePath();
      const fg = g.createLinearGradient(0, ap, 0, sp); fg.addColorStop(0, "#cfe8ee"); fg.addColorStop(1, wk ? "#e0a060" : "#4a6270"); g.fillStyle = fg; g.fill(); g.strokeStyle = "#2a2622"; g.lineWidth = 1.2; g.stroke();
      for (let i = 1; i < 6; i++) K.line(g, hx0 + 4 + i * (hx1 - hx0 - 8) / 6, sp + 2, 106 + (i - 3) * 2.4, ap - 1, "#2a2622", 0.7);
      K.moulding(g, hx0, sp + 2, hx1 - hx0, 2.4, CREAM);
      const sx0 = 94, sx1 = 118, sy0 = 72, sy1 = 112;
      K.rrect(g, sx0 - 2, sy0 - 2, sx1 - sx0 + 4, sy1 - sy0 + 2, 0.5, "#2a2622", OUT, 0.6);
      g.fillStyle = "#120c08"; g.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      const up = wk ? 0.82 : 0, sh = (sy1 - sy0) * (1 - up);
      const shg = g.createLinearGradient(0, sy0, 0, sy0 + sh); shg.addColorStop(0, "#7a7e86"); shg.addColorStop(1, "#3a3d44");
      if (sh > 1) { g.fillStyle = shg; g.fillRect(sx0, sy0, sx1 - sx0, sh); for (let y = sy0 + 2; y < sy0 + sh; y += 2.4) K.line(g, sx0, y, sx1, y, "rgba(0,0,0,.35)", 0.6, "butt"); K.rrect(g, sx0, sy0 + sh - 2, sx1 - sx0, 2, 0.4, "#9a9ea6", OUT, 0.5); }
      K.rrect(g, sx0 - 3, sy0 - 5, sx1 - sx0 + 6, 4, 1.2, BRASS, OUT, 0.7);
      K.rrect(g, hx0, 110, hx1 - hx0, 4, 0.5, "#a89c84", OUT, 0.6);
      // a swing jib bracketed to the hangar front, its trolley over the rail spur
      K.rrect(g, 89.5, 66, 3, 40, 0.6, "#3a3632", OUT, 0.6);
      truss(g, 91, 70, 121, 70, 3, "#5a5650", 0.9);
      K.line(g, 91, 88, 106, 70, OUT, 2); K.line(g, 91, 88, 106, 70, "#4a4640", 1.2);
      K.rrect(g, 119, 66, 3, 5, 0.6, BRASS, OUT, 0.5);
      // a flat wagon on the spur carrying a fresh casting: a great flywheel
      K.ellipse(g, 106, 123, 9, 2, "rgba(0,0,0,.3)");
      K.rrect(g, 97, 118, 18, 3.5, 0.6, "#4a3420", OUT, 0.6);
      for (const x of [100, 112]) { K.circle(g, x, 122, 1.8, "#2a2622", OUT, 0.4); K.circle(g, x, 122, 0.6, BRASS); }
      bigGear(g, 106, 111, 7, 16, "#7a746a", 0.2, { spokes: 5 });
    } else {
      // ---- the heavy bay: armour-plated, the regiment's stripe, hazard-striped doors, warning lamps ----
      const bx0 = 84, bx1 = 126, bt = 42;
      K.top(g, bx0 - 1, 22, bx1 - bx0 + 2, bt, "iron", { scale: 0.5 });
      g.fillStyle = team; g.fillRect(bx0, 23, bx1 - bx0, bt - 23);
      for (let y = 26; y < bt; y += 5) K.line(g, bx0, y, bx1, y, "rgba(0,0,0,.3)", 0.8, "butt");
      ironWall(g, bx0, bt, bx1 - bx0, 114, { step: 10.5, scale: 0.55 });
      K.rrect(g, bx0, bt + 3, bx1 - bx0, 4, 0, col, OUT, 0.5);
      K.rrect(g, bx0 - 1, bt - 1.5, bx1 - bx0 + 2, 3, 0.6, "#5a5650", OUT, 0.6);
      const sx0 = 90, sx1 = 120, sy0 = 60, sy1 = 112;
      K.rrect(g, sx0 - 2, sy0 - 2, sx1 - sx0 + 4, sy1 - sy0 + 2, 0.5, "#1a1c20", OUT, 0.8);
      g.fillStyle = "#120c08"; g.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      const lw = wk ? 0.14 : 0.5, pw = (sx1 - sx0) * lw;
      for (const px of [sx0, sx1 - pw]) {
        ironWall(g, px, sy0, pw, sy1, { step: pw / 2, scale: 0.4 });
        hazard(g, px, sy1 - 6, pw, 6);
      }
      if (!wk) K.line(g, (sx0 + sx1) / 2, sy0, (sx0 + sx1) / 2, sy1, "#0e0c0a", 1.2);
      K.rrect(g, sx0 - 2, sy0 - 6, sx1 - sx0 + 4, 4, 0.6, "#2a2d33", OUT, 0.6);
      for (const lx of [sx0 - 3, sx1 + 3]) { K.circle(g, lx, sy0 - 4, 1.6, wk ? "#ffc040" : "#7a4a10", OUT, 0.5); }
      // the gantry crane: two lattice towers either side of the bay, a box girder in the owner's colour
      const gy = 4;
      for (const lx of [bx0 + 1, bx1 - 1]) {
        truss(g, lx - 2.5, 116, lx - 2.5, gy, 5, lx < 100 ? "#5a5e66" : "#3e424a", 1.1);
        K.rrect(g, lx - 5, 114, 10, 3, 0.6, "#5a5650", OUT, 0.6);
      }
      K.rrect(g, bx0 - 4, gy - 6, bx1 - bx0 + 8, 7, 1, col, OUT, 0.9);
      K.line(g, bx0 - 3, gy - 5.2, bx1 + 3, gy - 5.2, "rgba(255,255,255,.35)", 0.7);
      for (let x = bx0; x < bx1 + 2; x += 5) K.line(g, x, gy - 5, x + 3, gy, "rgba(0,0,0,.3)", 0.8);
      hazard(g, bx0 - 4, gy + 1, 6, 2.4); hazard(g, bx1 - 2, gy + 1, 6, 2.4);
      // a flat wagon on the spur stacked with armour plate for the hulls
      K.ellipse(g, 105, 123, 10, 2, "rgba(0,0,0,.3)");
      K.rrect(g, 95, 118, 20, 3.5, 0.6, "#4a3420", OUT, 0.6);
      for (const x of [98, 112]) { K.circle(g, x, 122, 1.8, "#2a2622", OUT, 0.4); K.circle(g, x, 122, 0.6, BRASS); }
      for (let i = 0; i < 4; i++) { K.rrect(g, 96.5 + i * 0.4, 115.6 - i * 2.2, 17, 2.4, 0.4, i % 2 ? "#6a6e76" : "#5a5e66", OUT, 0.5); for (let x = 99; x < 112; x += 3.5) K.circle(g, x + i * 0.4, 116.8 - i * 2.2, 0.35, "#b8bcc4"); }
      // the extra plating and a team-colour band on the refitted cupola
      g.beginPath(); g.ellipse(cx, cf - 40, cr + 0.5, (cr + 0.5) * 0.42, 0, 0, Math.PI); g.strokeStyle = OUT; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.4; g.stroke();
    }
    g.restore();
  }
  function fndAnim(g, col, s, t, x, smoke, v, heavy) {
    const N = FND.N, k = s / N, wk = work(x); g.scale(k, k);
    const fl = 0.8 + 0.2 * Math.sin(t * 17) * Math.sin(t * 7.3);
    // the pour glows; the casting-shop door breathes
    K.glow(g, 58, 100, 22 * (wk ? fl : 0.7), "#ff8830", wk ? 0.5 : 0.22);
    K.glow(g, FND.tap[0], FND.tap[1], 9, "#ffa040", wk ? 0.7 * fl : 0.25);
    K.glow(g, 28, 120, 6, "#ffb040", wk ? 0.6 : 0.2);
    // sparks from the pour while it works
    if (wk) for (let i = 0; i < 6; i++) { const q = (t * 1.3 + i / 6) % 1, sx = 22 + i * 1.5 + q * 6 * (i % 2 ? 1 : -0.5), sy = 112 - q * 12 + q * q * 10; K.circle(g, sx, sy, 0.5, `rgba(255,220,120,${1 - q})`); }
    // the assembly floor behind the shutter / doors
    const sx0 = heavy ? 90 : 94, sx1 = heavy ? 120 : 118, sy0 = heavy ? 60 : 72, sy1 = 112;
    if (wk) {
      const lw = heavy ? 0.14 : 0, ox0 = sx0 + (sx1 - sx0) * lw, ox1 = sx1 - (sx1 - sx0) * lw, oy0 = heavy ? sy0 : sy0 + (sy1 - sy0) * 0.18;
      g.save(); g.beginPath(); g.rect(ox0, oy0, ox1 - ox0, sy1 - oy0); g.clip();
      const ig = g.createLinearGradient(0, oy0, 0, sy1); ig.addColorStop(0, "#3a2210"); ig.addColorStop(0.55, "#a85a24"); ig.addColorStop(1, "#ffc878"); g.fillStyle = ig; g.fillRect(ox0, oy0, ox1 - ox0, sy1 - oy0);
      for (let xx = ox0 + 4; xx < ox1; xx += 7) K.line(g, xx, oy0, xx, sy1, "rgba(50,24,8,.4)", 1, "butt");
      K.line(g, ox0, oy0 + 2.5, ox1, oy0 + 2.5, "#24160a", 1.6, "butt");
      const hx = (ox0 + ox1) / 2 + Math.sin(t * 0.8) * ((ox1 - ox0) / 2 - 4), hl = (sy1 - oy0) * (0.3 + 0.1 * Math.sin(t * 1.7));
      K.rrect(g, hx - 2.5, oy0 + 1, 5, 3, 1, "#1a1008"); K.line(g, hx, oy0 + 4, hx, oy0 + hl, "#1a1008", 0.7);
      const p = x.qp != null && x.qk ? Math.max(0.05, x.qp / 100) : 0.35 + 0.3 * Math.sin(t * 0.4);
      machineSil(g, x.qk || (heavy ? "ironclad" : "spider"), (ox0 + ox1) / 2, sy1 - 1.5, heavy ? 1.1 : 0.9, p, t);
      const ph = Math.floor(t * 6);
      if ((t * 6) % 1 < 0.6 && K.hash(ph, 3, 41) < 0.75) { const wx = (ox0 + ox1) / 2 + (K.hash(ph, 1, 41) - 0.5) * 18, wy = sy1 - 4 - K.hash(ph, 2, 41) * 12; K.glow(g, wx, wy, 7, "#b4d8ff", 0.85); K.circle(g, wx, wy, 1, "#fff"); }
      g.restore();
      K.line(g, ox0, sy1 - 0.5, ox1, sy1 - 0.5, "rgba(255,220,150,.6)", 1, "butt");
      if (heavy) for (const lx of [sx0 - 3, sx1 + 3]) K.glow(g, lx, sy0 - 4, 5, "#ffb040", 0.5 + 0.4 * Math.sin(t * 6 + lx));
    }
    // the crane: the yard jib's hook with a cast gear, or the gantry trolley with a hull plate
    if (heavy) {
      const bx0 = 84, bx1 = 126, gy = 4, tx = (bx0 + bx1) / 2 + (wk ? Math.sin(t * 0.35) * 14 : 6);
      K.rrect(g, tx - 6, gy - 2, 12, 5, 1, "#3a3d44", OUT, 0.7); K.circle(g, tx - 3, gy + 3, 1, "#1a1a1e"); K.circle(g, tx + 3, gy + 3, 1, "#1a1a1e");
      const hy = gy + 22 + (wk ? Math.sin(t * 0.7) * 3 : 0);
      K.line(g, tx - 2.5, gy + 3, tx - 2.5, hy - 4, "#111", 0.8); K.line(g, tx + 2.5, gy + 3, tx + 2.5, hy - 4, "#111", 0.8);
      g.save(); g.translate(tx, hy); g.rotate(Math.sin(t * 1.1) * (wk ? 0.06 : 0.015));
      K.rrect(g, -12, -4, 24, 8, 2.5, "#5a5e66", OUT, 0.8); K.rrect(g, -11, -3.4, 22, 2.4, 1, "#8a8e96");
      for (let i = -9; i <= 9; i += 4.5) K.circle(g, i, 1.4, 0.6, "#b8bcc4");
      g.restore();
    } else {
      K.glow(g, 106, 111, 9, "#ff9040", 0.18 + 0.06 * Math.sin(t * 2));
      const jt = 106 + (wk ? Math.sin(t * 0.5) * 8 : 6), hy = wk ? 96 + Math.sin(t * 0.8) * 4 : 100;
      K.rrect(g, jt - 2.5, 69, 5, 3, 0.8, "#2a2622", OUT, 0.4);
      K.line(g, jt, 72, jt, hy, "#1a1a1a", 0.6);
      g.beginPath(); g.arc(jt, hy + 1.4, 1.4, -Math.PI / 2, Math.PI * 0.9); g.strokeStyle = "#1a1a1a"; g.lineWidth = 0.9; g.stroke();
    }
    // stacks and steam
    for (const [sx, sy] of FND.stacks) smoke.push([sx * k, sy * k, wk ? 1 : 0.5]);
    if (heavy) smoke.push([FND.hstack[0] * k, FND.hstack[1] * k, wk ? 1 : 0.55]);
    smoke.push([18 * k, (FND.cup[1] - 14 - 58 - 14) * k, wk ? 0.8 : 0.3]);
    if (wk) smoke.push([58 * k, 74 * k, -0.4]);
  }
  K.def("foundry", { body: (g, c, s, v) => fndBody(g, c, s, v, false), anim: (g, c, s, t, x, sm, v) => fndAnim(g, c, s, t, x, sm, v, false), variant: (x) => (work(x) ? "work" : "") });
  K.def("heavyfoundry", { body: (g, c, s, v) => fndBody(g, c, s, v, true), anim: (g, c, s, t, x, sm, v) => fndAnim(g, c, s, t, x, sm, v, true), variant: (x) => (work(x) ? "work" : "") });
})();
