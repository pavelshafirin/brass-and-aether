// Brass & Aether, oblique view: Verdant Court buildings (and the neutral and Syndicate ones: see README.md for the
// list). Same frame and rules as oblique/bld_concord.js. Worked examples: heartgrove, thornspitter.
"use strict";
(() => {
  const { TAU, PAL, rng, css, rgb, foliage, S, C } = OB;

  function runeStone(p, x, y, col) {
    p.push(); p.tr(x, y, 0);
    p.box(0, 0, 5, 2.6, 2, 5, "#8a8a80", { mat: { name: "fieldstone", a: 0.8 }, decor: { f: (ctx, w, h, pass) => {
      if (pass === 0) { ctx.fillStyle = "#5e7a34"; ctx.fillRect(0, h - 1.5, w, 1.5); return; }
      OB.DECO.rune(ctx, w / 2, h * 0.45, 1.6, col, 0.9);
    } } });
    p.ell(0, 0, 10, 2.6, 2.0, 1.4, "#9a9a90");
    p.pop();
  }
  function thatch(p, x, y, z, r, h, R) {
    for (let ring = 0; ring < 4; ring++) {
      const el = 0.25 + ring * 0.33, rr = r * Math.cos(el), zz = z + h * Math.sin(el), n = Math.round(12 - ring * 2);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + ring * 0.4, nx = Math.cos(a), ny = Math.sin(a);
        if (ny * Math.cos(el) * C + Math.sin(el) * S < 0.15) continue;
        p.ell(x + nx * rr, y + ny * rr, zz, 2.8, 2.8, 1.5, ["#5a8434", "#4a7228", "#6a9a3c"][(R() * 3) | 0], { lw: 0.4, ol: "rgba(20,40,10,.6)" });
      }
    }
  }

  // ------------------------------------------------------------------ Heart Grove (4x4)
  // an ancient tree with a glowing door in its trunk, flaring roots, a broad low canopy hung with wisteria, banners in
  // the owner's colour, two leaf-thatched huts, a moonwell before it and a ring of rune-stones round it all. The tree
  // stands forward on the footprint and its crown is wide rather than tall, to keep within the height budget.
  // live: fairy lights twinkling in the crown, the door's and the moonwell's glow, the rune-stones' shine.
  const HG = { cx: 64, cy: 100 };
  function heartBody(p, st) {
    const col = st.col, W = st.n, D = st.D, { cx, cy } = HG;
    const ring = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU + 0.2; return [cx + Math.cos(a) * 58, cy + Math.sin(a) * 62, a]; });
    const R = rng(11);
    p.poly(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU; return [cx + Math.cos(a) * 62, cy + Math.sin(a) * 66, 0.2]; }), "#4a5a2a", {
      ol: false, frame: [[0, 0, 0.2], [1, 0, 0], [0, 1, 0]], w: W, h: D, decor: (ctx, pass) => {
        if (pass) return;
        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 66); g.addColorStop(0, "#3a3020"); g.addColorStop(0.6, "#4a4a26"); g.addColorStop(1, "#56662e");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, D);
        const r2 = rng(4); for (let i = 0; i < 260; i++) { const a = r2() * TAU, d = 20 + r2() * 46; ctx.fillStyle = ["#6a8a3a", "#7aa04a", "#e8d8f0", "#c8a0e8"][(r2() * 4) | 0]; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 1.05, 0.8 + r2(), 0, TAU); ctx.fill(); }
        ctx.strokeStyle = css(rgb(col), 0.75); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(cx, cy, 58, 62, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 0.6; ctx.stroke();
      },
    });
    for (const [x, y] of ring) if (y < cy) runeStone(p, x, y, col);
    for (const hx of [20, 108]) {                                                    // two leaf-thatched huts
      p.vcyl(hx, 124, 0, 8, 14, "#5a4030", { top: false, mat: { name: "bark", a: 0.7 }, ao: 0.5 });
      p.dome(hx, 124, 7, 15, 13, "#4e7230", { mat: { name: "thatch", tint: "#6a9a3c", ta: 0.6 } });
      thatch(p, hx, 124, 7, 15, 13, R);
      p.poly([[hx - 3.5, 138.4, 1], [hx + 3.5, 138.4, 1], [hx + 3.5, 138.4, 7], [hx, 138.4, 9.5], [hx - 3.5, 138.4, 7]], "#2a1a0e", { decor: (ctx, pass) => { if (pass) { ctx.fillStyle = "rgba(255,210,120,.9)"; ctx.fillRect(1, 1, 5, 9); } }, frame: [[hx - 3.5, 138.4, 9.5], [1, 0, 0], [0, 0, -1]], w: 7, h: 9.5 });
    }
    for (let i = 0; i < 9; i++) {                                                     // flaring roots
      const a = Math.PI * 0.05 + i / 8 * Math.PI * 0.9 + (i % 2 ? 0.1 : -0.1);
      p.chain([[cx + Math.cos(a) * 12, cy + Math.sin(a) * 10, 12], [cx + Math.cos(a) * 22, cy + Math.sin(a) * 19, 4], [cx + Math.cos(a) * 34, cy + Math.sin(a) * 30, 0.5]], 6, 1.6, "#6a4c34");
    }
    p.vcyl(cx, cy, 0, 60, 22, "#6a4c34", { r1: 13, top: false, mat: { name: "bark", a: 0.85 }, ao: 0.6, decor: (ctx, at, pass) => {
      if (pass === 0) {
        at(0, 4, (c) => { c.fillStyle = "#3a2414"; c.beginPath(); c.moveTo(-7, 30); c.lineTo(-7, 9); c.quadraticCurveTo(-7, -2, 0, -4); c.quadraticCurveTo(7, -2, 7, 9); c.lineTo(7, 30); c.fill(); });
        at(-0.75, 34, (c) => { c.fillStyle = "#4a3020"; c.beginPath(); c.ellipse(0, 0, 3, 4, 0, 0, TAU); c.fill(); c.fillStyle = "#24160c"; c.beginPath(); c.ellipse(0, 0.5, 1.6, 2.4, 0, 0, TAU); c.fill(); });
        for (const a of [-0.55, 0.55]) at(a, 18, (c) => { c.fillStyle = col; c.fillRect(-3, 0, 6, 16); c.fillStyle = "#e8e0c0"; c.fillRect(-3, -0.6, 6, 1.2); c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(1.5, 0, 1.5, 16); });
      } else {
        at(0, 4, (c) => { const g = c.createLinearGradient(0, -4, 0, 30); g.addColorStop(0, "rgba(255,250,210,1)"); g.addColorStop(1, "rgba(255,190,90,.95)"); c.fillStyle = g; c.beginPath(); c.moveTo(-5.5, 30); c.lineTo(-5.5, 9); c.quadraticCurveTo(-5.5, -1, 0, -2.6); c.quadraticCurveTo(5.5, -1, 5.5, 9); c.lineTo(5.5, 30); c.fill(); });
      }
    } });
    // the crown: boughs out to a wide, low dome of foliage
    const blobs = [];
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU + R() * 0.3, d = i < 4 ? 8 + R() * 8 : 26 + R() * 24;
      blobs.push([cx + Math.cos(a) * d * 1.2, cy - 4 + Math.sin(a) * d * 0.8, 66 + R() * 8 + (i < 4 ? 8 : 0) - (Math.sin(a) < 0 ? 6 : 0), 16 + R() * 6]);
    }
    blobs.push([cx, cy - 4, 86, 17]);
    for (const [x, y, z] of blobs) if (Math.hypot(x - cx, y - cy) > 14) p.cap(cx + (x - cx) * 0.1, cy + (y - cy) * 0.1, 56, x * 0.7 + cx * 0.3, y * 0.7 + cy * 0.3, z - 10, 3.6, "#6a4c34", { r1: 1.8, mat: { name: "bark", a: 0.6 } });
    blobs.sort((a, b) => (a[1] * C + a[2] * S) - (b[1] * C + b[2] * S));
    for (const [x, y, z, r] of blobs) foliage(p, x, y, z, r, OB.LEAF[0], (x * 31 + y * 17) | 0, { flowers: ["#e8d8f0", "#c8a0e8"] });
    for (let i = 0; i < 22; i++) {                                                     // wisteria hanging from the crown
      const a = R() * TAU, d = 20 + R() * 40, x = cx + Math.cos(a) * d * 1.1, y = cy + 4 + Math.sin(a) * d * 0.8;
      if (y < cy - 6) continue;
      const z = 64 + R() * 8, len = 9 + R() * 10;
      p.chain([[x, y, z], [x + 0.5, y, z - len * 0.5], [x, y, z - len]], 1.3, 0.6, i % 3 ? "#9a78d0" : "#b898e8", { ol: false });
    }
    for (const [x, y] of [[30, 120], [100, 116]]) {                                    // banners hung from the boughs
      p.seg(x, y, 66, x, y, 46, "#3a2a1a", 0.4);
      p.poly([[x - 3.5, y, 64], [x + 3.5, y, 64], [x + 3.5, y, 42], [x, y, 39], [x - 3.5, y, 42]], col, { frame: [[x - 3.5, y, 64], [1, 0, 0], [0, 0, -1]], w: 7, h: 25, decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0, 7, 25); ctx.fillStyle = "#e8e0c0"; ctx.fillRect(0, 0, 7, 1); ctx.strokeStyle = "#e8e0c0"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(3.5, 5); ctx.lineTo(3.5, 14); ctx.moveTo(1.5, 8); ctx.lineTo(3.5, 6); ctx.lineTo(5.5, 8); ctx.stroke(); } } });
    }
    // the moonwell
    p.vcyl(cx, D - 12, 0, 3.5, 12, "#9a9a92", { top: "#4ab8d8", mat: { name: "fieldstone", a: 0.8 }, topDecor: (ctx, r) => { ctx.fillStyle = "#8a8a84"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r - 2); g.addColorStop(0, "#c8f4ff"); g.addColorStop(0.5, "#5ac8e8"); g.addColorStop(1, "#1a5a8a"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r - 2.2, 0, TAU); ctx.fill(); } });
    for (const [x, y] of ring) if (y >= cy) runeStone(p, x, y, col);
  }
  function heartLive(p, st) {
    const col = st.col, t = st.t, { cx, cy } = HG;
    p.sort = false;
    p.glow(cx, cy + 21, 18, 26, "#ffd890", 0.35 + (st.work ? 0.15 : 0));
    p.glow(cx, st.D - 12, 4, 20 * (0.9 + 0.1 * Math.sin(t * 2)), "#80e0ff", 0.45);
    const r3 = rng(5);
    for (let i = 0; i < 26; i++) {
      const a = r3() * TAU, d = 16 + r3() * 44, x = cx + Math.cos(a) * d * 1.1, y = cy - 4 + Math.sin(a) * d * 0.85, z = 58 + r3() * 30, ph = r3() * TAU;
      const tw = 0.5 + 0.5 * Math.sin(t * 2.5 + ph);
      p.glow(x, y + 30, z, 3 + tw * 2, i % 3 ? "#fff0b0" : "#c0ffd8", 0.5 + tw * 0.4);
    }
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.2, x = cx + Math.cos(a) * 58, y = cy + Math.sin(a) * 62; p.glow(x, y + 2.1, 6, 5, col, 0.35 + 0.15 * Math.sin(t * 2 + x)); }
  }
  OB.building("heartgrove", { h: 130, body: heartBody, live: heartLive, hit: 30 });

  // ------------------------------------------------------------------ Thornspitter (2x2, tall)
  // a great carnivorous plant on a thorny stalk rising from broad leaves, its pod-head with a dark maw turning to its
  // target (the turret: at f 0 of attack the maw gapes and spits, then closes), a ribbon in the owner's colour tied
  // round the stalk and the pod.
  const TS = { cx: 32, cy: 50, top: 34 };
  function spitBody(p, st) {
    const col = st.col, { cx, cy, top } = TS;
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + 0.3, l = 24 + (i % 3) * 3;
      p.push(); p.tr(cx, cy, 1); p.rz(a);
      p.poly([[2, 0, 1], [l * 0.4, -7, 3], [l * 0.85, -3, 3.5], [l, 0, 5], [l * 0.85, 3, 3.5], [l * 0.4, 7, 3]], "#3e6a2a", { back: "#2a4a1c", frame: [[0, 0, 2], [1, 0, 0], [0, 1, 0]], w: l, h: 16, decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = "#4a7a30"; ctx.fillRect(0, -8, l + 2, 16); ctx.strokeStyle = "#8ab050"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(l, 0); for (let x = 6; x < l; x += 5) { ctx.moveTo(x, 0); ctx.lineTo(x + 3, -4); ctx.moveTo(x, 0); ctx.lineTo(x + 3, 4); } ctx.stroke(); } } });
      p.pop();
    }
    p.chain([[cx, cy, 0], [cx - 2, cy + 1, 11], [cx + 1.5, cy, 22], [cx, cy - 1, top - 4]], 6.5, 4.2, "#4a6a2a");
    p.band(cx - 1, cy + 0.8, 12, 5.6, 5.6, 3, 2, -1.2, 1.2, col, {});
    for (let i = 0; i < 10; i++) { const a = i * 2.1, z = 4 + i * 2.6, r = 6 - i * 0.2; p.cap(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4), z + 2.5, 0.8, "#d6c8a2", { r1: 0.1 }); }
  }
  function spitTurret(p, st) {
    const col = st.col, firing = st.pose === "attack", f = firing ? st.f : 1;
    const gape = firing ? 0.25 + 0.5 * Math.max(0, 1 - f * 1.5) : 0.35, swell = firing ? 1 + 0.08 * Math.max(0, 1 - f * 3) : 1;
    p.ry(-0.1);
    p.ell(-3, 0, 0, 10 * swell, 9.5 * swell, 9.5 * swell, "#5a8a32", { mat: { name: "moss", a: 0.4 } });
    for (const x of [-9, -5.5, -2]) p.band(-3, 0, 0, 10.1 * swell, 9.6 * swell, 9.6 * swell, 0, x - 3 - 0.5, x - 3 + 0.5, "#3e6a24", { ol: false });
    p.band(-3, 0, 0, 10.15 * swell, 9.65 * swell, 9.65 * swell, 0, -2.2, 0.4, col, {});
    for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.4; p.cap(-6, Math.sin(a) * 7, 6 + Math.cos(a) * 3, -10, Math.sin(a) * 9.5, 11 + Math.cos(a) * 3, 1.1, "#3e6a2a", { r1: 0.2 }); }
    p.ell(5.5, 0, 0, 4, 7.2, 6.4, "#3a0c08", { dp: [9, 0, 0] });                          // the throat
    for (const sd of [-1, 1]) {                                                           // upper and lower lips
      p.push(); p.tr(1, 0, sd * 0.5); p.ry(-sd * gape);
      p.ell(6, 0, sd * 2.4, 7, 8, 2.6, "#6a9a3a", { dp: [10, 0, sd * 2] });
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.6; p.cap(6 + Math.cos(a) * 6.5, Math.sin(a) * 7.5, sd * 1.4, 6 + Math.cos(a) * 7.5, Math.sin(a) * 8.2, -sd * 1.6, 0.55, "#ece2c8", { r1: 0.08, dp: [12, 0, 0] }); }
      p.pop();
    }
    p.glow(7, 0, 0, 5, "#c0ff80", 0.6, { dp: [13, 0, 0] });
    p.mark("muzzle", 12, 0, 0);
    if (firing && f < 0.4) p.glow(12, 0, 0, 10, "#d0ff90", 0.8 * (1 - f / 0.4), { db: 90 });
  }
  OB.building("thornspitter", { h: 60, tall: true, body: spitBody, hit: 24,
    turret: { at: [TS.cx, TS.cy - 1, TS.top + 4], r: 22, h: 14, draw: spitTurret, attack: { n: 3, dur: 0.3 } } });
})();
