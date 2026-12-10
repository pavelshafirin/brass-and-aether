// Brass & Aether, oblique view: Brass Concord buildings. One OB.building(kind, def) per kind; see oblique/README.md.
// Local frame: origin at the footprint's north-west corner on the ground, x east (0..n), y south (0..D = n / S real
// px), z up. body(p, st) is baked once per owner colour; live(p, st) is drawn every frame over it (smoke, glows,
// flags, clock hands, things in front of a turret); turret: { at, r, h, draw } is baked per direction and drawn
// between them. Keep within the height budget (README.md): nothing more than one tile (32 screen px = 49.8 real px
// of height at the footprint's back edge, more further forward: screen rise = z * C - y * S) above the back edge.
// Worked examples: hall, tower.
"use strict";
(() => {
  const { TAU, PAL, DECO, sh, S } = OB;
  const STONE = PAL.stone, STONED = PAL.stoneDk, BRICK = PAL.brick;
  const brick = { name: "brick" }, ashlar = { name: "ashlar" };
  const slate = (col) => ({ name: "slate", tint: col, ta: 0.75 });

  // ------------------------------------------------------------------ Town Hall (4x4)
  // red brick under a mansard roof slated in the owner's colour, a white stone portico with a pediment, a clock tower
  // with a verdigris dome (set forward, over the portico, so it stays inside the height budget), chimneys, gaslamps,
  // banners and coal stacked by the door. live: the clock's hands, the flag, chimney smoke, the lamps.
  const HALL = { x0: 12, x1: 116, y0: 40, y1: 124, c: 14, zW: 40, tx: 64, ty: 96 };
  function hallBody(p, st) {
    const col = st.col, W = st.n, D = st.D, { x0, x1, y0, y1, c, zW, tx, ty } = HALL;
    const plan = [[x0, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c]];
    p.poly([[2, 14, 0.2], [W - 2, 14, 0.2], [W - 2, D - 2, 0.2], [2, D - 2, 0.2]], "#8a8478", { mat: "cobbles", frame: [[2, 14, 0.2], [1, 0, 0], [0, 1, 0]], w: W, h: D, ol: "rgba(40,36,30,.6)" });
    p.poly([[44, D - 2, 0.3], [84, D - 2, 0.3], [84, y1 + 2, 0.3], [44, y1 + 2, 0.3]], "#c8bca0", { mat: ashlar, frame: [[44, y1, 0.3], [1, 0, 0], [0, 1, 0]], w: 40, h: 40 });
    for (const x of [28, 100]) p.box(x, y0 + 12, zW + 21, 4.5, 4.5, 21, BRICK, { mat: brick, cols: { t: "#1a1a1a" }, decor: { f: (ctx, w) => { ctx.fillStyle = "#3a3a3a"; ctx.fillRect(0, 0, w, 3); } } });
    p.walls(plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
      if (pass === 0) {
        ctx.fillStyle = STONE; ctx.fillRect(0, h - 4, w, 4); ctx.fillRect(0, 19, w, 2.2); ctx.fillRect(0, 0, w, 3.2);
        ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(0, 3.2, w, 0.8); ctx.fillRect(0, 21.2, w, 0.6);
        for (const qx of [0, w - 3]) for (let qy = 4; qy < h - 4; qy += 6) { ctx.fillStyle = STONE; ctx.fillRect(qx, qy, 3, 4.6); ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.fillRect(qx, qy + 4.2, 3, 0.4); }
      }
      const n = Math.max(1, Math.round(w / 12)), sp = w / n;
      for (let r = 0; r < 2; r++) for (let j = 0; j < n; j++) {
        const cx = sp * (j + 0.5);
        if (i === 4 && Math.abs(cx - w / 2) < 22) continue;
        DECO.win(ctx, cx - 2.6, r ? 24 : 7, 5.2, r ? 11 : 9.5, pass, { dark: (i + j + r) % 5 === 0 });
      }
      if (i === 4 && pass === 0) { DECO.banner(ctx, w / 2 - 28, 5, 5, 15, col); DECO.banner(ctx, w / 2 + 23, 5, 5, 15, col); }
    }, { mat: brick, ao: 0.6 });
    p.hip(plan, 12, zW, zW + 22, col, (ctx, w, h, i, pass) => {
      if (pass === 0) { ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, 0, w, 1.2); ctx.fillStyle = PAL.brass; ctx.fillRect(0, h - 1, w, 1); }
    }, { mat: slate(col), topCol: "#5a5f66", topMat: { name: "iron", a: 0.6 }, topDecor: (ctx, pass) => {
      if (pass) return;
      for (const gx of [30, 80]) {                                             // glazed roof lights
        ctx.fillStyle = "#cfe4e8"; ctx.fillRect(gx, y0 + 18, 18, 30); ctx.strokeStyle = "#2a2e34"; ctx.lineWidth = 0.7;
        for (let x = gx; x <= gx + 18; x += 6) { ctx.beginPath(); ctx.moveTo(x, y0 + 18); ctx.lineTo(x, y0 + 48); ctx.stroke(); }
        for (let y = y0 + 18; y <= y0 + 48; y += 10) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + 18, y); ctx.stroke(); }
        ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(gx, y0 + 18, 18, 3);
      }
    } });
    for (const x of [33, 95]) {                                                  // dormers
      p.box(x, y1 - 6.5, zW + 9, 4.5, 3.5, 7, STONE, { mat: ashlar, decor: { f: (ctx, w, h, pass) => DECO.win(ctx, 2, 2.5, w - 4, h - 4, pass) } });
      p.gable(x - 5.5, y1 - 10, x + 5.5, y1 - 3, zW + 16, 5, col, { alongY: true, mat: slate(col), endCol: STONE });
    }
    p.cap(30, y0 + 16, zW + 23, 98, y0 + 16, zW + 23, 1.1, PAL.brass, { spec: true });   // a steam main along the roof
    for (const x of [48, 80]) p.vcyl(x, y0 + 16, zW + 22, zW + 27, 2.4, PAL.copper, { top: PAL.copperDk, mat: "copper" });
    // the clock tower, rising from behind the portico
    p.box(tx, ty, zW + 30, 11, 11, 30, STONE, { mat: ashlar, cols: { t: STONED }, bevel: true, decor: {
      f: (ctx, w, h, pass) => {
        if (pass) return;
        ctx.fillStyle = "#3a3024"; ctx.beginPath(); ctx.arc(w / 2, 13, 8.4, 0, TAU); ctx.fill();
        ctx.fillStyle = "#f4ecd8"; ctx.beginPath(); ctx.arc(w / 2, 13, 7.4, 0, TAU); ctx.fill();
        ctx.strokeStyle = PAL.brass; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(w / 2, 13, 7.9, 0, TAU); ctx.stroke();
        ctx.fillStyle = "#2a2018"; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.fillRect(w / 2 + Math.cos(a) * 6.2 - 0.4, 13 + Math.sin(a) * 6.2 - 0.4, 0.8, 0.8); }
        DECO.win(ctx, w / 2 - 3, 25, 6, 8, 0, { dark: true });
      } } });
    p.box(tx, ty, zW + 61, 12.5, 12.5, 1.6, STONED);
    p.box(tx, ty, zW + 68, 9, 9, 6, STONE, { mat: ashlar, decor: { f: (ctx, w, h, pass) => { if (pass) return; for (const x of [3, 10.5]) { ctx.fillStyle = "#1e1810"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x, 4); ctx.arc(x + 2.25, 4, 2.25, Math.PI, 0); ctx.lineTo(x + 4.5, h); ctx.fill(); } } } });
    p.vcyl(tx, ty, zW + 74, zW + 76, 10.5, STONED, { top: STONED });
    p.dome(tx, ty, zW + 76, 10, 13, PAL.verdigris, { mat: { name: "copper", tint: PAL.verdigris, ta: 0.6 }, spec: true });
    p.vcyl(tx, ty, zW + 87, zW + 91, 2.2, PAL.verdigris, { top: PAL.brass });
    p.ball(tx, ty, zW + 92, 1.5, PAL.brass, { spec: true });
    // the portico
    p.box(64, y1 + 9, 2, 22, 9.5, 2, STONE, { mat: ashlar });
    for (let i = 0; i < 3; i++) p.box(64, y1 + 20 + i * 3.2, 1.6 - i * 0.6, 14 + i * 1.5, 1.8, 1.6 - i * 0.6 + 0.3, "#cfc4aa");
    p.poly([[56, y1 + 0.2, 4], [72, y1 + 0.2, 4], [72, y1 + 0.2, 24], [56, y1 + 0.2, 24]], "#2a1c10", { frame: [[56, y1 + 0.2, 24], [1, 0, 0], [0, 0, -1]], w: 16, h: 20, decor: (ctx, pass) => {
      if (pass === 0) { ctx.fillStyle = STONE; ctx.fillRect(0, 0, 16, 20); ctx.fillStyle = "#3a2416"; ctx.beginPath(); ctx.moveTo(3, 20); ctx.lineTo(3, 7); ctx.arc(8, 7, 5, Math.PI, 0); ctx.lineTo(13, 20); ctx.fill(); }
      else { const g = ctx.createLinearGradient(0, 4, 0, 20); g.addColorStop(0, "rgba(255,220,140,.95)"); g.addColorStop(1, "rgba(255,170,70,.9)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(4, 20); ctx.lineTo(4, 7); ctx.arc(8, 7, 4, Math.PI, 0); ctx.lineTo(12, 20); ctx.fill(); }
    } });
    for (const x of [47, 57, 71, 81]) {
      p.vcyl(x, y1 + 14, 4, 6, 3.4, STONED, { top: STONE });
      p.vcyl(x, y1 + 14, 6, 31, 2.5, "#efe8d6", { top: STONE, spec: true, decor: (ctx, at) => { for (const a of [-0.9, -0.3, 0.3, 0.9]) at(a, 7, (c) => { c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(-0.2, 0, 0.4, 24); }); } });
      p.box(x, y1 + 14, 32, 3.3, 3.3, 1.2, STONE);
    }
    p.box(64, y1 + 9.5, 35.5, 22, 9.5, 2.5, STONE, { mat: ashlar, decor: { f: (ctx, w, h) => { ctx.fillStyle = "rgba(0,0,0,.15)"; for (let x = 1; x < w; x += 2.4) ctx.fillRect(x, h - 1.4, 1, 1.4); } } });
    p.gable(42, y1, 86, y1 + 19, 38, 12, col, { alongY: true, mat: slate(col), endCol: STONE, endDecor: (ctx, w, h, pass) => {
      if (pass) return;
      ctx.strokeStyle = "rgba(80,60,40,.5)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(3, h - 1); ctx.lineTo(w / 2, 1.6); ctx.lineTo(w - 3, h - 1); ctx.stroke();
      ctx.save(); ctx.translate(w / 2, h * 0.62); ctx.fillStyle = PAL.brass; DECO.gear(ctx, 3.2, 8, 0.75); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, TAU); ctx.fill(); ctx.restore();
    } });
    for (const x of [38, 90]) { p.cap(x, D - 6, 0, x, D - 6, 18, 0.7, "#2a2a2e"); p.box(x, D - 6, 19.5, 1.6, 1.6, 2.2, "#ffe0a0", { cols: { t: "#2a2a2e" }, emit: true }); }
    for (const [x, y] of [[106, D - 14], [115, D - 13], [110, D - 9]]) p.vcyl(x, y, 0, 7, 3, PAL.wood, { top: "#5a3e24", mat: "planks" });   // barrels
    p.ell(20, D - 10, 0, 9, 6, 4.5, "#1b1a1c", { lw: 0.6 });                     // the coal heap
    for (let i = 0; i < 10; i++) { const a = i * 2.4; p.ball(20 + Math.cos(a) * 5, D - 10 + Math.sin(a) * 3, 2.5 + (i % 3), 1.4, "#2a282c", { ol: false }); }
  }
  function hallLive(p, st) {
    const col = st.col, t = st.t, { zW, tx, ty } = HALL;
    p.sort = false;
    p.at(tx, ty + 11.1, zW + 47, (ctx) => {                                        // the clock's hands
      ctx.scale(1, OB.C);
      const mh = t / 60 * TAU, hh = t / 720 * TAU + 2;
      ctx.strokeStyle = "#1a1410"; ctx.lineCap = "round"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(hh) * 4, -Math.cos(hh) * 4); ctx.stroke();
      ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(mh) * 6, -Math.cos(mh) * 6); ctx.stroke();
    });
    const fw = Math.sin(t * 4), fw2 = Math.sin(t * 4 - 1);
    p.cap(tx, ty, zW + 92, tx, ty, zW + 104, 0.5, PAL.brass, { flat: true, ol: false });
    p.poly([[tx, ty, zW + 104], [tx + 10, ty + fw * 1.5, zW + 103 + fw2 * 0.5], [tx + 9, ty + fw2 * 1.5, zW + 99], [tx, ty, zW + 100]], col, { back: sh(col, -0.25) });
    for (const x of [28, 100]) p.emit("smoke", x, HALL.y0 + 12, zW + 44, st.work ? 0.9 : 0.45);
    for (const x of [38, 90]) p.glow(x, st.D - 6, 19.5, 10 * (0.92 + 0.08 * Math.sin(t * 7 + x)), "#ffc060", 0.55);
  }
  OB.building("hall", { h: 150, body: hallBody, live: hallLive, hit: 30 });

  // ------------------------------------------------------------------ Gatling Tower (2x2, tall)
  // a round brick tower on a stone plinth, a band in the owner's colour, a crenellated parapet, a brass gatling turret
  // that turns to its target (its barrels spin and flash when it fires) and a flag. The parapet's front merlons are
  // drawn live, over the turret.
  const TW = { cx: 32, cy: 46, top: 52 };
  const merlon = (p, a) => { p.push(); p.tr(TW.cx + Math.cos(a) * 19.5, TW.cy + Math.sin(a) * 19.5, TW.top + 8); p.rz(a); p.box(0, 0, 0, 1.6, 3.2, 3, STONE, { mat: ashlar }); p.pop(); };
  function towerBody(p, st) {
    const col = st.col, { cx, cy, top } = TW;
    const plan = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU - Math.PI / 2; return [cx + Math.cos(a) * 27, cy + Math.sin(a) * 27]; });
    p.walls(plan, 0, 6, STONED, null, { mat: ashlar, ao: 0.5 });
    p.poly(plan.map(([x, y]) => [x, y, 6]), STONE, { mat: ashlar, frame: [[0, 0, 6], [1, 0, 0], [0, 1, 0]], w: 64, h: 84 });
    p.vcyl(cx, cy, 6, top, 19, BRICK, { r1: 17.5, top: false, mat: brick, ao: 0.5, decor: (ctx, at, pass) => {
      if (pass) return;
      at(0, top - 20, (c) => { c.fillStyle = col; c.fillRect(-30, 0, 60, 5); c.fillStyle = PAL.brassLt; c.fillRect(-30, 0, 60, 0.8); c.fillRect(-30, 4.4, 60, 0.6); });
      at(0, 16, (c) => { c.fillStyle = STONE; c.beginPath(); c.moveTo(-4, 14); c.lineTo(-4, 4); c.arc(0, 4, 4, Math.PI, 0); c.lineTo(4, 14); c.fill(); c.fillStyle = "#3a2416"; c.beginPath(); c.moveTo(-3, 14); c.lineTo(-3, 4); c.arc(0, 4, 3, Math.PI, 0); c.lineTo(3, 14); c.fill(); c.fillStyle = PAL.brass; c.fillRect(1.6, 9, 0.8, 0.8); });
      for (const a of [-0.9, 0.9]) at(a, 22, (c) => { c.fillStyle = "#1a120a"; c.fillRect(-0.7, 0, 1.4, 6); });
      for (const a of [-0.45, 0.45]) at(a, top - 12, (c) => { c.fillStyle = "#1a120a"; c.fillRect(-0.7, 0, 1.4, 5); });
    } });
    p.vcyl(cx, cy, top, top + 5, 21, STONE, { r1: 22, top: "#8a8070", mat: ashlar, topDecor: (ctx) => { ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill(); } });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (Math.sin(a) < 0) merlon(p, a); }
    p.cap(cx - 12, cy - 12, top + 5, cx - 12, cy - 12, top + 30, 0.6, "#2a2a2e");
  }
  function towerLive(p, st) {
    const col = st.col, t = st.t, { cx, cy, top } = TW;
    const fw = Math.sin(t * 4), fw2 = Math.sin(t * 4 - 1.2);
    p.poly([[cx - 12, cy - 12, top + 30], [cx - 1, cy - 12 + fw * 2, top + 29 + fw2], [cx - 2, cy - 12 + fw2 * 2, top + 23.5], [cx - 12, cy - 12, top + 24]], col, { back: sh(col, -0.25) });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (Math.sin(a) >= 0) merlon(p, a); }
  }
  // the turret, in its own frame (x toward the target): f 0 of attack is the shot
  function towerTurret(p, st) {
    const firing = st.pose === "attack", f = firing ? st.f : 1;
    p.vcyl(0, 0, 0, 3, 10, PAL.ironDk, { top: false });
    p.dome(0, 0, 3, 9, 8, PAL.brass, { spec: true, mat: { name: "brass", a: 0.35 } });
    p.box(-7, 0, 8, 3.5, 4.5, 3.5, PAL.brassDk, { dp: [-9, 0, 8] });
    p.box(-6, 6, 8, 3, 2.5, 3.5, "#4a3a22", { dp: [-6, 9, 8], mat: "planks" });     // the ammunition box
    const spin = (firing ? f : 0) * TAU * 0.5;
    for (let i = 0; i < 6; i++) { const a = spin + i / 6 * TAU; p.cap(6, Math.cos(a) * 1.8, 7 + Math.sin(a) * 1.8, 22, Math.cos(a) * 1.8, 7 + Math.sin(a) * 1.8, 0.65, "#2c2d32", { dp: [14 + Math.sin(a) * 0.01, Math.cos(a) * 1.8, 7] }); }
    p.box(21, 0, 7, 1, 2.8, 2.8, PAL.brass, { dp: [22, 0, 7], spec: true });
    p.box(9.5, 0, 7, 3.5, 2.8, 2.8, PAL.brass, { dp: [10, 0, 7], spec: true });
    p.mark("muzzle", 23, 0, 7);
    if (firing && f < 0.5) p.flash(23, 0, 7, 1, 0, 0, 2.6, 1 - f * 2);
  }
  OB.building("tower", { h: 100, tall: true, body: towerBody, live: towerLive, hit: 40,
    turret: { at: [TW.cx, TW.cy, TW.top + 5], r: 26, h: 16, draw: towerTurret, attack: { n: 3, dur: 0.2 } } });
})();
