// Buildings for the oblique view sample, modelled from the game's current designs (buildings/*.js): each is drawn
// with the 3D pen in painter's order (back to front), its own frame having x east, y south (real px, the footprint
// is n*32 wide and n*32/SIN deep) and z up, the origin at the footprint's north-west corner on the ground.
// st = { col: owner colour, t: seconds, mode: "static" | "live" | "all", face: turret angle }. The static part is
// cached as a sprite; "live" parts (smoke, glows, turning guns, flags) are drawn each frame over it.
"use strict";
const SVB = (() => {
  const { TAU, SIN, rng, css, rgb } = SV;
  const { C, sh } = SVU;
  const STONE = "#d8cdb4", STONED = "#a89a80", BRICK = "#8a3f2c";

  // ---- facade decoration helpers (face coordinates: real px, x right, y down)
  function bricks(ctx, w, h, col, row) {
    ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
    row = row || 3.2;
    for (let y = 0, r = 0; y < h; y += row, r++) {
      ctx.fillStyle = `rgba(255,255,255,${0.03 + ((r * 7) % 5) * 0.012})`; ctx.fillRect(0, y, w, row * 0.5);
      ctx.fillStyle = "rgba(40,20,12,.35)"; ctx.fillRect(0, y + row - 0.55, w, 0.55);
      for (let x = (r % 2) * 3.5; x < w; x += 7) ctx.fillRect(x, y, 0.5, row);
    }
  }
  function stones(ctx, w, h, col, row) {
    ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
    row = row || 5;
    for (let y = 0, r = 0; y < h; y += row, r++) {
      ctx.fillStyle = "rgba(60,50,36,.35)"; ctx.fillRect(0, y + row - 0.6, w, 0.6);
      for (let x = (r % 2) * 5; x < w; x += 10) ctx.fillRect(x, y, 0.6, row);
      ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(0, y, w, 1);
    }
  }
  function slates(ctx, w, h, col, dy) {
    ctx.fillStyle = col; ctx.fillRect(0, 0, w, h);
    dy = dy || 2.6;
    for (let y = 0, r = 0; y < h; y += dy, r++) {
      ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(0, y + dy - 0.5, w, 0.5);
      ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(0, y, w, 0.6);
      ctx.fillStyle = "rgba(0,0,0,.18)"; for (let x = (r % 2) * 2; x < w; x += 4) ctx.fillRect(x, y, 0.4, dy);
    }
  }
  function cobbles(ctx, w, h, seed, base) {
    const R = rng(seed), b = rgb(base || "#8a8478");
    ctx.fillStyle = base || "#8a8478"; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3.2) for (let x = (y / 3.2 % 2) * 2.2; x < w; x += 4.4) {
      const v = 0.85 + R() * 0.3; ctx.fillStyle = css(b.map((c) => c * v));
      ctx.beginPath(); ctx.ellipse(x + 2, y + 1.5, 1.9, 1.3, 0, 0, TAU); ctx.fill();
    }
  }
  // an arched window: pass 0 the frame and dark glass, pass 1 the lamplight in it
  function win(ctx, x, y, w, h, pass, o) {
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
  }
  function banner(ctx, x, y, w, h, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w / 2, y + h - w * 0.45); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(x + w * 0.72, y, w * 0.28, h - w * 0.2);
    ctx.fillStyle = "#ecd08a"; ctx.fillRect(x - 0.6, y - 0.8, w + 1.2, 1.2);
    ctx.strokeStyle = "#ecd08a"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.4, w * 0.24, 0, TAU); ctx.stroke();
  }
  function louvres(ctx, w, h) { ctx.fillStyle = "#2a2018"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#6a5a48"; for (let y = 0.6; y < h; y += 1.6) ctx.fillRect(0, y, w, 0.8); }
  function gearPath(ctx, r, teeth, inner) {
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) { const a = i / (teeth * 2) * TAU, rr = i % 2 ? r * inner : r; ctx.lineTo(Math.cos(a - 0.12) * rr, Math.sin(a - 0.12) * rr); ctx.lineTo(Math.cos(a + 0.12) * rr, Math.sin(a + 0.12) * rr); }
    ctx.closePath();
  }

  // vertical walls round a plan (clockwise in x-east / y-south), each a one-sided face with decor(ctx, w, h, i, pass)
  function walls(p, plan, z0, z1, col, decor) {
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      p.poly([[b[0], b[1], z1], [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0]], col, {
        cull: true, frame: [[b[0], b[1], z1], [a[0] - b[0], a[1] - b[1], 0], [0, 0, -1]],
        decor: decor ? (ctx, pass) => decor(ctx, w, z1 - z0, i, pass) : null,
      });
    }
  }
  // a mansard / hip roof over a rectangle-ish plan: sloped faces up to the plan inset by `ins` at z1, then a flat top
  function hipRoof(p, plan, ins, z0, z1, col, decor, topDecor, topCol) {
    const xs = plan.map((q) => q[0]), ys = plan.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const inn = plan.map(([x, y]) => [x0 + ins + (x - x0) * (x1 - x0 - 2 * ins) / (x1 - x0), y0 + ins + (y - y0) * (y1 - y0 - 2 * ins) / (y1 - y0)]);
    const faces = [];
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length];
      faces.push({ i, a, b, A: inn[i], B: inn[(i + 1) % plan.length], ny: -(b[0] - a[0]) });
    }
    faces.sort((f, g) => f.ny - g.ny);
    p.poly(inn.map(([x, y]) => [x, y, z1]), topCol || col, { decor: topDecor ? (ctx, pass) => topDecor(ctx, pass) : null, frame: [[0, 0, z1], [1, 0, 0], [0, 1, 0]] });
    for (const f of faces) {
      const w = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), sl = Math.hypot(ins, z1 - z0);
      p.poly([[f.B[0], f.B[1], z1], [f.A[0], f.A[1], z1], [f.a[0], f.a[1], z0], [f.b[0], f.b[1], z0]], col, {
        cull: true, frame: [[f.b[0], f.b[1], z0], [f.a[0] - f.b[0], f.a[1] - f.b[1], 0], [f.B[0] - f.b[0], f.B[1] - f.b[1], z1 - z0]],
        decor: decor ? (ctx, pass) => decor(ctx, w, sl, f.i, pass) : null,
      });
    }
    return inn;
  }
  const smoke = (p, x, y, z, t, n, dark, size) => {
    for (let i = 0; i < n; i++) {
      const k = (t * 0.35 + i / n) % 1, drift = k * k * 16;
      p.at(x + drift + Math.sin(t + i) * 2, y, z + k * 46, (ctx) => {
        const r = (size || 4) + k * 9;
        ctx.fillStyle = dark ? `rgba(58,54,52,${0.5 * (1 - k)})` : `rgba(235,235,230,${0.42 * (1 - k)})`;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,250,240,${0.09 * (1 - k)})`; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.6, 0, TAU); ctx.fill();
      });
    }
  };
  const lampGlow = (p, x, y, z, t, r, col) => p.glow(x, y, z, r * (0.92 + 0.08 * Math.sin(t * 7 + x)), col || "#ffc060", 0.55);

  // ------------------------------------------------------------------ Concord
  function hall(p, st) {
    // the Town Hall: red brick under a mansard roof slated in the owner's colour, a white stone portico with a
    // pediment, a clock tower with a verdigris dome, chimneys, gaslamps, banners and a great brass flywheel
    const S = st.mode !== "live", LV = st.mode !== "static", col = st.col, t = st.t;
    const W = 128, D = 128 / SIN;
    const x0 = 12, x1 = 116, y0 = 46, y1 = 128, c = 14, zW = 42;
    const plan = [[x0, y0], [x1, y0], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c]];
    const tx = 64, ty = 76;
    if (S) {
      p.poly([[2, 18, 0.2], [W - 2, 18, 0.2], [W - 2, D - 2, 0.2], [2, D - 2, 0.2]], "#8a8478", { decor: (ctx) => cobbles(ctx, W, D, 5), frame: [[2, 18, 0.2], [1, 0, 0], [0, 1, 0]], ol: "rgba(40,36,30,.6)" });
      p.poly([[44, D - 2, 0.3], [84, D - 2, 0.3], [84, 140, 0.3], [44, 140, 0.3]], "#c8bca0", { decor: (ctx) => stones(ctx, 40, 30, "#c8bca0", 4), frame: [[44, 140, 0.3], [1, 0, 0], [0, 1, 0]] });
      for (const x of [28, 100]) p.box(x, 60, zW + 23, 4.5, 4.5, 23, BRICK, { decor: { f: (ctx, w, h) => { bricks(ctx, w, h, BRICK); ctx.fillStyle = "#3a3a3a"; ctx.fillRect(0, 0, w, 3); } }, cols: { t: "#1a1a1a" } });
      walls(p, plan, 0, zW, BRICK, (ctx, w, h, i, pass) => {
        if (pass === 0) {
          bricks(ctx, w, h, BRICK);
          ctx.fillStyle = STONE; ctx.fillRect(0, h - 4, w, 4); ctx.fillRect(0, 19, w, 2.2); ctx.fillRect(0, 0, w, 3.2);
          ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(0, 3.2, w, 0.8); ctx.fillRect(0, 21.2, w, 0.6);
          for (const qx of [0, w - 3]) for (let qy = 4; qy < h - 4; qy += 6) { ctx.fillStyle = STONE; ctx.fillRect(qx, qy, 3, 4.6); }
        }
        const n = Math.max(1, Math.round(w / 12)), sp = w / n;
        for (let r = 0; r < 2; r++) for (let j = 0; j < n; j++) {
          const cx = sp * (j + 0.5);
          if (i === 3 && Math.abs(cx - w / 2) < 22) continue;
          win(ctx, cx - 2.6, r ? 25 : 7, 5.2, r ? 11 : 9.5, pass, { dark: (i + j + r) % 5 === 0 });
        }
        if (i === 3 && pass === 0) { banner(ctx, w / 2 - 28, 5, 5, 15, col); banner(ctx, w / 2 + 23, 5, 5, 15, col); }
      });
      hipRoof(p, plan, 13, zW, zW + 24, col, (ctx, w, h, i, pass) => {
        if (pass === 0) { slates(ctx, w, h, col); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, 0, w, 1.2); ctx.fillStyle = "#c39a45"; ctx.fillRect(0, h - 1, w, 1); }
      }, (ctx, pass) => {
        if (pass) return;
        ctx.fillStyle = "#5a5f66"; ctx.fillRect(0, 0, W, D);
        for (const gx of [30, 80]) { ctx.fillStyle = "#cfe4e8"; ctx.fillRect(gx, 64, 18, 44); ctx.strokeStyle = "#2a2e34"; ctx.lineWidth = 0.7; for (let x = gx; x <= gx + 18; x += 6) { ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x, 108); ctx.stroke(); } for (let y = 64; y <= 108; y += 11) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + 18, y); ctx.stroke(); } ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(gx, 64, 18, 3); }
      }, "#5a5f66");
      for (const x of [33, 95]) {
        p.box(x, 121.5, zW + 10, 4.5, 3.5, 7, STONE, { decor: { f: (ctx, w, h, pass) => { if (!pass) { ctx.fillStyle = STONE; ctx.fillRect(0, 0, w, h); } win(ctx, 2, 2.5, w - 4, h - 4, pass); } } });
        p.poly([[x - 5.5, 125, zW + 17], [x, 125, zW + 22.5], [x, 114, zW + 22.5], [x - 5.5, 114, zW + 17]], col);
        p.poly([[x - 5.5, 125, zW + 17], [x + 5.5, 125, zW + 17], [x, 125, zW + 22.5]], STONE);
      }
      p.cap(30, 62, zW + 25, 98, 62, zW + 25, 1.1, C.brass);
      for (const x of [56, 72]) p.vcyl(x, 62, zW + 24, zW + 29, 2.4, C.copper, { top: C.copperDark });
      p.box(tx, ty, zW + 43, 11, 11, 23, STONE, {
        decor: {
          f: (ctx, w, h, pass) => {
            if (pass) return;
            stones(ctx, w, h, STONE, 4);
            ctx.fillStyle = "#3a3024"; ctx.beginPath(); ctx.arc(w / 2, 13, 8.4, 0, TAU); ctx.fill();
            ctx.fillStyle = "#f4ecd8"; ctx.beginPath(); ctx.arc(w / 2, 13, 7.4, 0, TAU); ctx.fill();
            ctx.strokeStyle = "#c39a45"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(w / 2, 13, 7.9, 0, TAU); ctx.stroke();
            ctx.fillStyle = "#2a2018"; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.fillRect(w / 2 + Math.cos(a) * 6.2 - 0.4, 13 + Math.sin(a) * 6.2 - 0.4, 0.8, 0.8); }
            win(ctx, w / 2 - 3, 25, 6, 8, 0, { dark: true });
          },
        }, cols: { t: STONED },
      });
      p.box(tx, ty, zW + 67.5, 12.5, 12.5, 1.6, STONED);
      p.box(tx, ty, zW + 75, 9, 9, 6, STONE, { decor: { f: (ctx, w, h, pass) => { if (!pass) { stones(ctx, w, h, STONE, 4); for (const x of [3, 10.5]) { ctx.fillStyle = "#1e1810"; ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x, 4); ctx.arc(x + 2.25, 4, 2.25, Math.PI, 0); ctx.lineTo(x + 4.5, h); ctx.fill(); } } } } });
      p.vcyl(tx, ty, zW + 81, zW + 83, 10.5, STONED, { top: STONED });
      p.dome(tx, ty, zW + 83, 10, 15, "#4f9a86", {});
      p.vcyl(tx, ty, zW + 96, zW + 101, 2.2, "#4f9a86", { top: C.brass });
      p.cap(tx, ty, zW + 101, tx, ty, zW + 114, 0.6, C.brass);
      p.ball(tx, ty, zW + 102, 1.5, C.brass, { spec: true });
    }
    if (LV) {
      const zc = zW + 66 - 13;
      p.at(tx, ty + 11.1, zc, (ctx) => {
        ctx.scale(1, SV.COS);
        const mh = t / 60 * TAU, hh = t / 720 * TAU + 2;
        ctx.strokeStyle = "#1a1410"; ctx.lineCap = "round"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(hh) * 4, -Math.cos(hh) * 4); ctx.stroke();
        ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(mh) * 6, -Math.cos(mh) * 6); ctx.stroke();
      });
      const fw = Math.sin(t * 4), fw2 = Math.sin(t * 4 - 1);
      p.poly([[tx, ty, zW + 114], [tx + 10, ty + fw * 1.5, zW + 113 + fw2 * 0.5], [tx + 9, ty + fw2 * 1.5, zW + 109], [tx, ty, zW + 110]], col, { back: sh(col, -0.25) });
      for (const x of [28, 100]) smoke(p, x, 60, zW + 47, t + x, 4, true, 3);
    }
    if (S) {
      p.box(64, 137, 2, 22, 9.5, 2, STONE, { decor: { f: (ctx, w, h) => stones(ctx, w, h, STONE, 2) } });
      for (let i = 0; i < 3; i++) p.box(64, 148 + i * 3.2, 1.6 - i * 0.6, 14 + i * 1.5, 1.8, 1.6 - i * 0.6 + 0.3, "#cfc4aa");
      p.poly([[56, 128.2, 4], [72, 128.2, 4], [72, 128.2, 24], [56, 128.2, 24]], "#2a1c10", { decor: (ctx, pass) => {
        if (pass === 0) { ctx.fillStyle = STONE; ctx.fillRect(0, 0, 16, 20); ctx.fillStyle = "#3a2416"; ctx.beginPath(); ctx.moveTo(3, 20); ctx.lineTo(3, 7); ctx.arc(8, 7, 5, Math.PI, 0); ctx.lineTo(13, 20); ctx.fill(); }
        else { const g = ctx.createLinearGradient(0, 4, 0, 20); g.addColorStop(0, "rgba(255,220,140,.95)"); g.addColorStop(1, "rgba(255,170,70,.9)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(4, 20); ctx.lineTo(4, 7); ctx.arc(8, 7, 4, Math.PI, 0); ctx.lineTo(12, 20); ctx.fill(); }
      }, frame: [[56, 128.2, 24], [1, 0, 0], [0, 0, -1]] });
      for (const x of [47, 57, 71, 81]) {
        p.vcyl(x, 142, 4, 6, 3.4, STONED, { top: STONE });
        p.vcyl(x, 142, 6, 31, 2.5, "#efe8d6", { top: STONE, decor: (ctx, at) => { for (const a of [-0.9, -0.3, 0.3, 0.9]) at(a, 7, (c) => { c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(-0.2, 0, 0.4, 24); }); } });
        p.box(x, 142, 32, 3.3, 3.3, 1.2, STONE);
      }
      p.box(64, 137.5, 35.5, 22, 9.5, 2.5, STONE, { decor: { f: (ctx, w, h) => { ctx.fillStyle = STONE; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "rgba(0,0,0,.15)"; for (let x = 1; x < w; x += 2.4) ctx.fillRect(x, h - 1.4, 1, 1.4); } } });
      p.poly([[42, 128, 38], [64, 128, 50], [64, 147, 50], [42, 147, 38]], col, { decor: (ctx, pass) => { if (!pass) slates(ctx, 22, 28, col); }, frame: [[42, 147, 38], [0, -1, 0], [1, 0, 0.545]] });
      p.poly([[86, 128, 38], [86, 147, 38], [64, 147, 50], [64, 128, 50]], col, { decor: (ctx, pass) => { if (!pass) slates(ctx, 22, 28, col); }, frame: [[86, 147, 38], [0, -1, 0], [-1, 0, 0.545]] });
      p.poly([[42, 147, 38], [86, 147, 38], [64, 147, 50]], STONE, { frame: [[42, 147, 50], [1, 0, 0], [0, 0, -1]], decor: (ctx, pass) => {
        if (pass) return;
        ctx.fillStyle = STONE; ctx.fillRect(0, 0, 44, 12);
        ctx.strokeStyle = "rgba(80,60,40,.5)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(3, 11); ctx.lineTo(22, 1.6); ctx.lineTo(41, 11); ctx.stroke();
        ctx.save(); ctx.translate(22, 7.6); ctx.fillStyle = "#c39a45"; gearPath(ctx, 3.2, 8, 0.75); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 1.6, 0, TAU); ctx.fill(); ctx.restore();
      } });
      for (const x of [38, 90]) { p.cap(x, 152, 0, x, 152, 18, 0.7, "#2a2a2e"); p.box(x, 152, 19.5, 1.6, 1.6, 2.2, "#ffe0a0", { cols: { t: "#2a2a2e" } }); }
      for (const [x, y] of [[106, 145], [115, 146], [110, 150]]) p.vcyl(x, y, 0, 7, 3, C.wood, { top: "#5a3e24", decor: (ctx, at) => { for (const z of [1.5, 5.5]) for (let a = -1.4; a <= 1.4; a += 0.35) at(a, z, (c) => { c.fillStyle = "#3a3a3a"; c.fillRect(-0.6, 0, 1.2, 0.7); }); } });
      p.ell(20, 150, 0, 9, 6, 4.5, "#1b1a1c", { lw: 0.6 });
      for (let i = 0; i < 10; i++) { const a = i * 2.4; p.ball(20 + Math.cos(a) * 5, 150 + Math.sin(a) * 3, 2.5 + (i % 3), 1.4, "#2a282c", { ol: false }); }
    }
    if (LV) {
      for (const x of [38, 90]) lampGlow(p, x, 152, 19.5, t, 10);
    }
  }

  function foundry(p, st) {
    // the Steam Foundry: a brick casting hall under a roof in the owner's colour, its great arched furnace door
    // glowing; a riveted black blast-furnace stack bound in brass at the west end, three tall chimneys behind,
    // and a barrel-vaulted machine shed to the east
    const S = st.mode !== "live", LV = st.mode !== "static", col = st.col, t = st.t, W = 128, D = 128 / SIN;
    const brickRing = (ctx, at, pass) => { if (pass) return; for (let z = 4; z < 112; z += 3.2) for (let a = -1.4; a <= 1.4; a += 0.32) at(a + (Math.round(z / 3.2) % 2 ? 0.16 : 0), z, (c) => { c.fillStyle = "rgba(40,20,12,.35)"; c.fillRect(-1.6, 0, 3.2, 0.5); }); for (const z of [20, 60, 104]) at(0, z, (c) => { c.fillStyle = "#c39a45"; c.fillRect(-9, 0, 18, 2); }); };
    if (S) {
      p.poly([[2, 20, 0.2], [W - 2, 20, 0.2], [W - 2, D - 2, 0.2], [2, D - 2, 0.2]], "#6e6a62", { decor: (ctx) => { cobbles(ctx, W, D, 9, "#6e6a62"); ctx.fillStyle = "rgba(20,18,16,.35)"; ctx.beginPath(); ctx.ellipse(64, 158, 30, 10, 0, 0, TAU); ctx.fill(); }, frame: [[2, 20, 0.2], [1, 0, 0], [0, 1, 0]], ol: "rgba(40,36,30,.6)" });
      for (const x of [44, 64, 84]) { p.vcyl(x, 30, 0, 112, 5.5, BRICK, { r1: 4.6, top: false, decor: brickRing }); p.vcyl(x, 30, 108, 113, 5.6, "#2a2a2e", { top: "#0a0a0a" }); }
    }
    if (LV) for (const x of [44, 64, 84]) smoke(p, x, 30, 114, t + x * 0.1, 5, true, 4);
    if (S) {
      const hx0 = 30, hx1 = 98, hy0 = 44, hy1 = 150, zW = 40, zR = 64;
      p.box((hx0 + hx1) / 2, (hy0 + hy1) / 2, zW / 2, (hx1 - hx0) / 2, (hy1 - hy0) / 2, zW / 2, BRICK, {
        decor: {
          f: (ctx, w, h, pass) => {
            if (pass === 0) {
              bricks(ctx, w, h, BRICK); ctx.fillStyle = STONE; ctx.fillRect(0, h - 3, w, 3); ctx.fillRect(0, 0, w, 2.4);
              ctx.fillStyle = STONE; ctx.beginPath(); ctx.moveTo(w / 2 - 15, h); ctx.lineTo(w / 2 - 15, 14); ctx.arc(w / 2, 14, 15, Math.PI, 0); ctx.lineTo(w / 2 + 15, h); ctx.fill();
              ctx.fillStyle = "#1a0e08"; ctx.beginPath(); ctx.moveTo(w / 2 - 12, h); ctx.lineTo(w / 2 - 12, 15); ctx.arc(w / 2, 15, 12, Math.PI, 0); ctx.lineTo(w / 2 + 12, h); ctx.fill();
              banner(ctx, 5, 6, 6, 20, col); banner(ctx, w - 11, 6, 6, 20, col);
              for (const x of [15, w - 21]) win(ctx, x, 8, 6, 14, 0);
              ctx.fillStyle = "#1c1c1e"; ctx.fillRect(w / 2 - 9, 2.8, 18, 3); ctx.fillStyle = "#ecd08a"; for (let x = w / 2 - 8; x < w / 2 + 8; x += 1.6) ctx.fillRect(x, 3.6, 0.8, 1.4);
            } else {
              const g = ctx.createRadialGradient(w / 2, h - 4, 2, w / 2, h - 8, 22); g.addColorStop(0, "rgba(255,240,170,1)"); g.addColorStop(0.45, "rgba(255,150,40,.95)"); g.addColorStop(1, "rgba(150,40,10,.9)");
              ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(w / 2 - 11, h); ctx.lineTo(w / 2 - 11, 15); ctx.arc(w / 2, 15, 11, Math.PI, 0); ctx.lineTo(w / 2 + 11, h); ctx.fill();
              ctx.fillStyle = "rgba(40,16,6,.7)"; for (let x = w / 2 - 10; x < w / 2 + 11; x += 4) ctx.fillRect(x, 10, 1, h - 10);
              for (const x of [15, w - 21]) win(ctx, x, 8, 6, 14, 1);
            }
          },
        },
      });
      p.poly([[hx0 - 3, hy0, zW], [64, hy0, zR], [64, hy1 + 3, zR], [hx0 - 3, hy1 + 3, zW]], col, { decor: (ctx, pass) => { if (!pass) { slates(ctx, 120, 45, col, 3); ctx.fillStyle = "#b8d4dc"; ctx.fillRect(10, 26, 90, 5); ctx.fillStyle = "#2a2e34"; for (let x = 10; x < 100; x += 5) ctx.fillRect(x, 26, 0.6, 5); } }, frame: [[hx0 - 3, hy1 + 3, zW], [0, -1, 0], [64 - hx0 + 3, 0, zR - zW]] });
      p.poly([[hx1 + 3, hy0, zW], [hx1 + 3, hy1 + 3, zW], [64, hy1 + 3, zR], [64, hy0, zR]], col, { decor: (ctx, pass) => { if (!pass) slates(ctx, 120, 45, col, 3); }, frame: [[hx1 + 3, hy1 + 3, zW], [0, -1, 0], [64 - hx1 - 3, 0, zR - zW]] });
      p.poly([[hx0 - 3, hy1 + 3, zW], [hx1 + 3, hy1 + 3, zW], [64, hy1 + 3, zR]], BRICK, { frame: [[hx0 - 3, hy1 + 3, zR], [1, 0, 0], [0, 0, -1]], decor: (ctx, pass) => {
        if (pass === 0) { bricks(ctx, 80, 30, BRICK); ctx.fillStyle = STONE; ctx.beginPath(); ctx.arc(37, 13, 6.5, 0, TAU); ctx.fill(); ctx.fillStyle = "#2a2018"; ctx.beginPath(); ctx.arc(37, 13, 5, 0, TAU); ctx.fill(); }
        else { ctx.fillStyle = "rgba(255,190,90,.85)"; ctx.beginPath(); ctx.arc(37, 13, 4.2, 0, TAU); ctx.fill(); ctx.strokeStyle = "#3a2410"; ctx.lineWidth = 0.6; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI; ctx.beginPath(); ctx.moveTo(37 - Math.cos(a) * 4.2, 13 - Math.sin(a) * 4.2); ctx.lineTo(37 + Math.cos(a) * 4.2, 13 + Math.sin(a) * 4.2); ctx.stroke(); } }
      } });
      // a louvred monitor along the ridge lets the furnace heat out
      p.box(64, (hy0 + hy1) / 2 + 4, zR + 2.5, 6, (hy1 - hy0) / 2 - 8, 4, "#4a3a2c", { decor: { f: louvres, w: louvres, e: louvres } });
      p.poly([[57, hy0 + 12, zR + 6.5], [64, hy0 + 12, zR + 11], [64, hy1 - 4, zR + 11], [57, hy1 - 4, zR + 6.5]], sh(col, -0.15));
      p.poly([[71, hy0 + 12, zR + 6.5], [71, hy1 - 4, zR + 6.5], [64, hy1 - 4, zR + 11], [64, hy0 + 12, zR + 11]], sh(col, -0.15));
      p.poly([[57, hy1 - 4, zR + 6.5], [71, hy1 - 4, zR + 6.5], [64, hy1 - 4, zR + 11]], "#4a3a2c");
      p.cap(64, hy0, zR + 0.5, 64, hy1 + 3, zR + 0.5, 1, C.ironDark);
      // the barrel-vaulted machine shed to the east
      const sx0 = 99, sx1 = 126, sz = 22, sr = (sx1 - sx0) / 2, scx = (sx0 + sx1) / 2, sy0 = 60, sy1 = 152;
      p.box(scx, (sy0 + sy1) / 2, sz / 2, sr, (sy1 - sy0) / 2, sz / 2, BRICK, { decor: { f: (ctx, w, h, pass) => {
        if (pass === 0) { bricks(ctx, w, h, BRICK); ctx.fillStyle = "#1a1612"; ctx.fillRect(3, 3, w - 6, h - 3); }
        else { ctx.fillStyle = "rgba(255,180,90,.35)"; ctx.fillRect(3, 3, w - 6, h - 3); ctx.fillStyle = "rgba(30,24,18,.9)"; for (let x = 4; x < w - 3; x += 3) ctx.fillRect(x, 3, 0.8, h - 3); }
      } } });
      const N = 10;
      for (let i = 0; i < N; i++) {
        const a0 = Math.PI - i / N * Math.PI, a1 = Math.PI - (i + 1) / N * Math.PI;
        const P0 = [scx + Math.cos(a0) * sr, sz + Math.sin(a0) * sr], P1 = [scx + Math.cos(a1) * sr, sz + Math.sin(a1) * sr];
        p.poly([[P0[0], sy1, P0[1]], [P1[0], sy1, P1[1]], [P1[0], sy0, P1[1]], [P0[0], sy0, P0[1]]], i % 2 ? sh(col, -0.06) : col, { ol: false });
      }
      for (let y = sy0 + 8; y <= sy1; y += 14) { const pts = []; for (let i = 0; i <= 12; i++) { const a = Math.PI - i / 12 * Math.PI; pts.push([scx + Math.cos(a) * (sr + 0.4), y, sz + Math.sin(a) * (sr + 0.4)]); } for (let i = 0; i < 12; i++) p.seg(...pts[i], ...pts[i + 1], "rgba(30,20,10,.55)", 0.7); }
      const arch = []; for (let i = 0; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI; arch.push([scx + Math.cos(a) * sr, sy1, sz + Math.sin(a) * sr]); }
      p.poly(arch, "#c8dce0", { frame: [[sx0, sy1, sz + sr], [1, 0, 0], [0, 0, -1]], decor: (ctx, pass) => {
        if (pass === 0) { ctx.fillStyle = "#9cc0c8"; ctx.fillRect(0, 0, 2 * sr, sr); ctx.strokeStyle = "#2a2e34"; ctx.lineWidth = 0.6; for (let x = 0; x < 2 * sr; x += 3.5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, sr); ctx.stroke(); } ctx.beginPath(); ctx.arc(sr, sr, sr * 0.55, Math.PI, 0); ctx.stroke(); }
        else { ctx.fillStyle = "rgba(255,200,120,.25)"; ctx.fillRect(0, sr * 0.5, 2 * sr, sr * 0.5); }
      } });
      // the blast furnace stack at the west end
      p.vcyl(16, 122, 0, 5, 16, "#5a4a3a", { top: "#4a3e32" });
      p.vcyl(16, 122, 5, 82, 14, "#2a2a2e", { r1: 12, top: false, decor: (ctx, at, pass) => {
        if (pass === 0) {
          for (let z = 10; z < 82; z += 6) for (let a = -1.45; a <= 1.45; a += 0.29) at(a, z, (c) => { c.fillStyle = "#6a6a72"; c.beginPath(); c.arc(0, 0, 0.5, 0, TAU); c.fill(); });
          for (const z of [14, 36, 58, 78]) at(0, z, (c) => { c.fillStyle = "#c39a45"; c.fillRect(-20, 0, 40, 2.4); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(-20, 0, 40, 0.6); });
          at(0.35, 44, (c) => { c.fillStyle = col; c.fillRect(-3, 0, 6, 9); c.fillStyle = "#ecd08a"; c.fillRect(-3, -0.5, 6, 0.8); });
          at(-0.2, 26, (c) => { c.fillStyle = "#e8e2cf"; c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill(); c.strokeStyle = "#c39a45"; c.lineWidth = 0.8; c.stroke(); c.strokeStyle = "#a01010"; c.lineWidth = 0.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(1.6, -1.4); c.stroke(); });
        } else at(0, 66, (c) => { c.fillStyle = "rgba(255,170,60,.9)"; c.fillRect(-3.5, 0, 7, 3); });
      } });
      p.vcyl(16, 122, 82, 88, 13, C.brassDark, { top: false });
      p.cone(16, 122, 88, 100, 13, "#1e1e22");
      p.vcyl(16, 122, 98, 108, 3.5, "#1e1e22", { top: "#000" });
      p.vcyl(30, 160, 0, 6, 4, C.ironDark, { top: "#ff9a30" });
    }
    if (LV) {
      smoke(p, 16, 122, 110, t, 4, true, 5);
      p.glow(64, 152, 12, 34 * (0.9 + 0.1 * Math.sin(t * 9) * Math.sin(t * 3.3)), "#ff9030", 0.35);
      p.glow(30, 160, 6, 8, "#ffb050", 0.6);
    }
  }

  function tower(p, st) {
    // the Gatling Tower: a round brick tower on a stone plinth, a band in the owner's colour, a crenellated
    // parapet, a brass gatling turret that turns to its target, and a flag
    const S = st.mode !== "live", LV = st.mode !== "static", col = st.col, t = st.t;
    const cx = 32, cy = 50, face = st.face || 0;
    const merlon = (a) => { p.push(); p.tr(cx + Math.cos(a) * 19.5, cy + Math.sin(a) * 19.5, 64); p.rz(a); p.box(0, 0, 0, 1.6, 3.2, 3, STONE); p.pop(); };
    if (S) {
      const plan = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU - Math.PI / 2; return [cx + Math.cos(a) * 27, cy + Math.sin(a) * 27]; });
      walls(p, plan, 0, 7, STONED, (ctx, w, h) => stones(ctx, w, h, STONED, 3.5));
      p.poly(plan.map(([x, y]) => [x, y, 7]), STONE, { decor: (ctx) => stones(ctx, 64, 84, STONE, 6), frame: [[0, 0, 7], [1, 0, 0], [0, 1, 0]] });
      p.vcyl(cx, cy, 7, 56, 19, BRICK, { r1: 17.5, top: false, decor: (ctx, at, pass) => {
        if (pass) return;
        for (let z = 9; z < 56; z += 3.2) for (let a = -1.5; a <= 1.5; a += 0.2) at(a + (Math.round(z / 3.2) % 2 ? 0.1 : 0), z, (c) => { c.fillStyle = "rgba(40,20,12,.3)"; c.fillRect(-1, 0, 2, 0.5); });
        at(0, 40, (c) => { c.fillStyle = col; c.fillRect(-30, 0, 60, 5); c.fillStyle = "#ecd08a"; c.fillRect(-30, 0, 60, 0.8); c.fillRect(-30, 4.4, 60, 0.6); });
        at(0, 18, (c) => { c.fillStyle = STONE; c.beginPath(); c.moveTo(-4, 14); c.lineTo(-4, 4); c.arc(0, 4, 4, Math.PI, 0); c.lineTo(4, 14); c.fill(); c.fillStyle = "#3a2416"; c.beginPath(); c.moveTo(-3, 14); c.lineTo(-3, 4); c.arc(0, 4, 3, Math.PI, 0); c.lineTo(3, 14); c.fill(); c.fillStyle = "#c39a45"; c.fillRect(1.6, 9, 0.8, 0.8); });
        for (const a of [-0.9, 0.9]) at(a, 24, (c) => { c.fillStyle = "#1a120a"; c.fillRect(-0.7, 0, 1.4, 6); });
        for (const a of [-0.45, 0.45]) at(a, 46, (c) => { c.fillStyle = "#1a120a"; c.fillRect(-0.7, 0, 1.4, 5); });
      } });
      p.vcyl(cx, cy, 56, 61, 21, STONE, { r1: 22, top: "#8a8070", topDecor: (ctx) => { ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill(); } });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (Math.sin(a) < 0) merlon(a); }
    }
    if (LV) {
      p.cap(cx - 12, cy - 12, 61, cx - 12, cy - 12, 92, 0.6, "#2a2a2e");
      const fw = Math.sin(t * 4), fw2 = Math.sin(t * 4 - 1.2);
      p.poly([[cx - 12, cy - 12, 92], [cx - 1, cy - 12 + fw * 2, 91 + fw2], [cx - 2, cy - 12 + fw2 * 2, 85.5], [cx - 12, cy - 12, 86]], col, { back: sh(col, -0.25) });
      const sorted = p.sort; p.sort = true;
      p.push(); p.tr(cx, cy, 61); p.rz(face);
      p.vcyl(0, 0, 0, 3, 10, C.ironDark, { top: false });
      p.dome(0, 0, 3, 9, 8, C.brass, { spec: true });
      p.box(-7, 0, 8, 3.5, 4.5, 3.5, C.brassDark, { dp: [-9, 0, 8] });
      p.box(-6, 6, 8, 3, 2.5, 3.5, "#4a3a22", { dp: [-6, 9, 8] });
      const spin = t * (st.firing ? 30 : 1.5);
      for (let i = 0; i < 6; i++) { const a = spin + i / 6 * TAU; p.cap(6, Math.cos(a) * 1.8, 7 + Math.sin(a) * 1.8, 22, Math.cos(a) * 1.8, 7 + Math.sin(a) * 1.8, 0.65, "#2c2d32", { dp: [14 + Math.sin(a) * 0.01, Math.cos(a) * 1.8, 7] }); }
      p.box(21, 0, 7, 1, 2.8, 2.8, C.brass, { dp: [22, 0, 7] });
      p.box(9.5, 0, 7, 3.5, 2.8, 2.8, C.brass, { dp: [10, 0, 7] });
      p.pop();
      if (!p.shadow) p.flush();
      p.sort = sorted;
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (Math.sin(a) >= 0) merlon(a); }
    }
  }

  // ------------------------------------------------------------------ Court
  function heartgrove(p, st) {
    // the Heart Grove: an ancient tree with a glowing door in its trunk, flaring roots, a vast canopy hung with
    // wisteria, fairy lights and banners in the owner's colour, two leaf-thatched huts, a moonwell before it, and a
    // ring of rune-stones in the owner's colour round it all
    const S = st.mode !== "live", LV = st.mode !== "static", col = st.col, t = st.t, W = 128, D = 128 / SIN;
    const cx = 64, cy = 92;
    const ring = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU + 0.2; return [cx + Math.cos(a) * 58, cy + 8 + Math.sin(a) * 68, a]; });
    const R = rng(11);
    if (S) {
      p.poly(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU; return [cx + Math.cos(a) * 62, cy + 8 + Math.sin(a) * 73, 0.2]; }), "#4a5a2a", {
        ol: false, frame: [[0, 0, 0.2], [1, 0, 0], [0, 1, 0]], decor: (ctx) => {
          const g = ctx.createRadialGradient(cx, cy + 8, 10, cx, cy + 8, 72); g.addColorStop(0, "#3a3020"); g.addColorStop(0.6, "#4a4a26"); g.addColorStop(1, "#56662e");
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, D);
          const r2 = rng(4); for (let i = 0; i < 260; i++) { const a = r2() * TAU, d = 20 + r2() * 50; ctx.fillStyle = ["#6a8a3a", "#7aa04a", "#e8d8f0", "#c8a0e8"][(r2() * 4) | 0]; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + 8 + Math.sin(a) * d * 1.15, 0.8 + r2(), 0, TAU); ctx.fill(); }
          ctx.strokeStyle = css(rgb(col), 0.75); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(cx, cy + 8, 58, 68, 0, 0, TAU); ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 0.6; ctx.stroke();
        },
      });
      for (const [x, y] of ring) if (y < cy + 8) runeStone(p, x, y, col);
      for (const hx of [22, 106]) {
        p.vcyl(hx, 118, 0, 8, 15, "#5a4030", { top: false, decor: (ctx, at, pass) => { if (!pass) for (let a = -1.4; a <= 1.4; a += 0.28) at(a, 0, (c) => { c.fillStyle = "rgba(30,18,10,.5)"; c.fillRect(-0.4, 0, 0.8, 8); }); } });
        p.dome(hx, 118, 7, 16, 15, "#4e7230", {});
        thatch(p, hx, 118, 7, 16, 15, R);
        p.poly([[hx - 3.5, 133.4, 1], [hx + 3.5, 133.4, 1], [hx + 3.5, 133.4, 7], [hx, 133.4, 9.5], [hx - 3.5, 133.4, 7]], "#2a1a0e", { decor: (ctx, pass) => { if (pass) { ctx.fillStyle = "rgba(255,210,120,.9)"; ctx.fillRect(1, 1, 5, 9); } }, frame: [[hx - 3.5, 133.4, 9.5], [1, 0, 0], [0, 0, -1]] });
      }
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 0.05 + i / 8 * Math.PI * 0.9 + (i % 2 ? 0.1 : -0.1);
        p.chain([[cx + Math.cos(a) * 12, cy + Math.sin(a) * 10, 12], [cx + Math.cos(a) * 22, cy + Math.sin(a) * 19, 4], [cx + Math.cos(a) * 34, cy + Math.sin(a) * 30, 0.5]], 6, 1.6, "#6a4c34");
      }
      p.vcyl(cx, cy, 0, 98, 22, "#6a4c34", { r1: 12, top: false, decor: (ctx, at, pass) => {
        if (pass === 0) {
          const r2 = rng(8);
          for (let a = -1.45; a <= 1.45; a += 0.13) at(a, 2 + r2() * 4, (c) => { c.strokeStyle = r2() < 0.5 ? "rgba(30,18,10,.5)" : "rgba(160,120,80,.3)"; c.lineWidth = 0.7; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(r2() * 2 - 1, 20, r2() * 3 - 1.5, 45, r2() * 2 - 1, 74); c.stroke(); });
          at(0, 4, (c) => { c.fillStyle = "#3a2414"; c.beginPath(); c.moveTo(-7, 30); c.lineTo(-7, 9); c.quadraticCurveTo(-7, -2, 0, -4); c.quadraticCurveTo(7, -2, 7, 9); c.lineTo(7, 30); c.fill(); });
          at(-0.75, 40, (c) => { c.fillStyle = "#4a3020"; c.beginPath(); c.ellipse(0, 0, 3, 4, 0, 0, TAU); c.fill(); c.fillStyle = "#24160c"; c.beginPath(); c.ellipse(0, 0.5, 1.6, 2.4, 0, 0, TAU); c.fill(); });
          for (const a of [-0.55, 0.55]) at(a, 18, (c) => { c.fillStyle = col; c.fillRect(-3, 0, 6, 16); c.fillStyle = "#e8e0c0"; c.fillRect(-3, -0.6, 6, 1.2); c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(1.5, 0, 1.5, 16); });
        } else {
          at(0, 4, (c) => { const g = c.createLinearGradient(0, -4, 0, 30); g.addColorStop(0, "rgba(255,250,210,1)"); g.addColorStop(1, "rgba(255,190,90,.95)"); c.fillStyle = g; c.beginPath(); c.moveTo(-5.5, 30); c.lineTo(-5.5, 9); c.quadraticCurveTo(-5.5, -1, 0, -2.6); c.quadraticCurveTo(5.5, -1, 5.5, 9); c.lineTo(5.5, 30); c.fill(); });
        }
      } });
      const blobs = [];
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU + R() * 0.3, d = i < 4 ? 8 + R() * 8 : 24 + R() * 22;
        blobs.push([cx + Math.cos(a) * d * 1.15, cy - 8 + Math.sin(a) * d * 0.9, 112 + R() * 22 + (i < 4 ? 20 : 0) - (Math.sin(a) > 0 ? 8 : 0), 18 + R() * 8]);
      }
      blobs.push([cx, cy - 10, 156, 22]);
      for (const [x, y, z] of blobs) if (Math.hypot(x - cx, y - cy) > 14) p.cap(cx + (x - cx) * 0.1, cy + (y - cy) * 0.1, 88, x * 0.7 + cx * 0.3, y * 0.7 + cy * 0.3, z - 10, 3.6, "#6a4c34", { r1: 1.8 });
      blobs.sort((a, b) => (a[1] * SV.COS + a[2] * SIN) - (b[1] * SV.COS + b[2] * SIN));
      for (const [x, y, z, r] of blobs) SVT.foliage(p, x, y, z, r, ["#1a3214", "#2a4a1a", "#3a6422", "#56842e", "#7aaa3e"], (x * 31 + y * 17) | 0);
      for (let i = 0; i < 22; i++) {
        const a = R() * TAU, d = 20 + R() * 40, x = cx + Math.cos(a) * d * 1.1, y = cy + 4 + Math.sin(a) * d * 0.8;
        if (y < cy - 6) continue;
        const z = 104 + R() * 10, len = 10 + R() * 12;
        p.chain([[x, y, z], [x + 0.5, y, z - len * 0.5], [x, y, z - len]], 1.3, 0.6, i % 3 ? "#9a78d0" : "#b898e8", { ol: false });
      }
      for (const [x, y] of [[30, 112], [100, 108]]) { p.seg(x, y, 106, x, y, 84, "#3a2a1a", 0.4); p.poly([[x - 3.5, y, 104], [x + 3.5, y, 104], [x + 3.5, y, 82], [x, y, 79], [x - 3.5, y, 82]], col, { frame: [[x - 3.5, y, 104], [1, 0, 0], [0, 0, -1]], decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0, 6, 22); ctx.fillStyle = "#e8e0c0"; ctx.fillRect(0, 0, 6, 1); ctx.strokeStyle = "#e8e0c0"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(3, 5); ctx.lineTo(3, 14); ctx.moveTo(1, 8); ctx.lineTo(3, 6); ctx.lineTo(5, 8); ctx.stroke(); } } }); }
      p.vcyl(cx, 152, 0, 3.5, 13, "#9a9a92", { top: "#4ab8d8", decor: (ctx, at) => { for (let a = -1.4; a <= 1.4; a += 0.35) at(a, 0, (c) => { c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(-0.3, 0, 0.6, 3.5); }); }, topDecor: (ctx, r) => { ctx.fillStyle = "#8a8a84"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r - 2); g.addColorStop(0, "#c8f4ff"); g.addColorStop(0.5, "#5ac8e8"); g.addColorStop(1, "#1a5a8a"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r - 2.2, 0, TAU); ctx.fill(); } });
      for (const [x, y] of ring) if (y >= cy + 8) runeStone(p, x, y, col);
    }
    if (LV) {
      p.glow(cx, cy + 21, 18, 26, "#ffd890", 0.35);
      p.glow(cx, 152, 4, 20 * (0.9 + 0.1 * Math.sin(t * 2)), "#80e0ff", 0.45);
      const r3 = rng(5);
      for (let i = 0; i < 26; i++) {
        const a = r3() * TAU, d = 16 + r3() * 44, x = cx + Math.cos(a) * d * 1.1, y = cy - 4 + Math.sin(a) * d * 0.85, z = 96 + r3() * 44, ph = r3() * TAU;
        const tw = 0.5 + 0.5 * Math.sin(t * 2.5 + ph);
        p.glow(x, y + 30, z, 3 + tw * 2, i % 3 ? "#fff0b0" : "#c0ffd8", 0.5 + tw * 0.4);
      }
      for (const [x, y] of ring) p.glow(x, y + 2.1, 6, 5, col, 0.35 + 0.15 * Math.sin(t * 2 + x));
    }
  }
  function runeStone(p, x, y, col) {
    p.push(); p.tr(x, y, 0);
    p.box(0, 0, 5, 2.6, 2, 5, "#8a8a80", { decor: { f: (ctx, w, h) => { ctx.fillStyle = "#8a8a80"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(w / 2, 2); ctx.lineTo(w / 2, h - 2); ctx.moveTo(w / 2 - 1.4, 4); ctx.lineTo(w / 2, 5.5); ctx.lineTo(w / 2 + 1.4, 4); ctx.stroke(); ctx.fillStyle = "#5e7a34"; ctx.fillRect(0, h - 1.5, w, 1.5); } } });
    p.ell(0, 0, 10, 2.6, 2.0, 1.4, "#9a9a90");
    p.pop();
  }
  function thatch(p, x, y, z, r, h, R) {
    for (let ring = 0; ring < 4; ring++) {
      const el = 0.25 + ring * 0.33, rr = r * Math.cos(el), zz = z + h * Math.sin(el), n = Math.round(12 - ring * 2);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + ring * 0.4, nx = Math.cos(a), ny = Math.sin(a);
        if (ny * Math.cos(el) * SV.COS + Math.sin(el) * SIN < 0.15) continue;
        p.ell(x + nx * rr, y + ny * rr, zz, 2.8, 2.8, 1.5, ["#5a8434", "#4a7228", "#6a9a3c"][(R() * 3) | 0], { lw: 0.4, ol: "rgba(20,40,10,.6)" });
      }
    }
  }

  function glade(p, st) {
    // the Glade Court: a pointed gateway of woven living branches glowing from within, between two moss-scaled
    // spires and before a taller one, hung with fairy lights and banners in the owner's colour
    const S = st.mode !== "live", LV = st.mode !== "static", col = st.col, t = st.t, W = 96, D = 96 / SIN;
    const R = rng(21);
    const spire = (x, y, zt, r, h) => {
      p.vcyl(x, y, 0, zt, r * 0.55, "#5a4030", { r1: r * 0.45, top: false, decor: (ctx, at, pass) => { if (!pass) for (let a = -1.3; a <= 1.3; a += 0.4) at(a, 0, (c) => { c.strokeStyle = "rgba(30,18,10,.5)"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0.5, zt); c.stroke(); }); } });
      p.vcyl(x, y, zt - 2, zt + h * 0.35, r, "#5e8236", { r1: r * 0.92, top: false, decor: scales });
      p.vcyl(x, y, zt + h * 0.35, zt + h * 0.78, r * 0.92, "#66883a", { r1: r * 0.5, top: false, decor: scales });
      p.cone(x, y, zt + h * 0.78, zt + h, r * 0.5, "#749444", { decor: scales });
    };
    if (S) {
      p.poly(Array.from({ length: 36 }, (_, i) => { const a = i / 36 * TAU; return [48 + Math.cos(a) * 46, 70 + Math.sin(a) * 54, 0.2]; }), "#4a5a2a", { ol: false, frame: [[0, 0, 0.2], [1, 0, 0], [0, 1, 0]], decor: (ctx) => {
        const g = ctx.createRadialGradient(48, 70, 6, 48, 70, 54); g.addColorStop(0, "#3e3a22"); g.addColorStop(1, "#52662c"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, D);
        ctx.strokeStyle = css(rgb(col), 0.7); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(48, 70, 44, 52, 0, 0, TAU); ctx.stroke();
        for (let i = 0; i < 5; i++) { ctx.fillStyle = "#8a8678"; ctx.beginPath(); ctx.ellipse(48 + (i % 2 ? 2 : -2), 106 + i * 4.5, 4, 2, 0, 0, TAU); ctx.fill(); }
      } });
      spire(48, 40, 26, 15, 66);
      for (const x of [16, 80]) spire(x, 82, 18, 11, 48);
      const ay = 100;
      p.poly([[36, ay - 3, 0], [60, ay - 3, 0], [60, ay - 3, 22], [48, ay - 3, 44], [36, ay - 3, 22]], "#2a1a0e", { frame: [[36, ay - 3, 44], [1, 0, 0], [0, 0, -1]], decor: (ctx, pass) => {
        if (pass) { const g = ctx.createLinearGradient(0, 0, 0, 44); g.addColorStop(0, "rgba(255,250,210,1)"); g.addColorStop(0.6, "rgba(255,210,120,1)"); g.addColorStop(1, "rgba(255,160,80,.95)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(4, 44); ctx.lineTo(4, 22); ctx.quadraticCurveTo(6, 8, 12, 2); ctx.quadraticCurveTo(18, 8, 20, 22); ctx.lineTo(20, 44); ctx.fill(); ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fillRect(11.5, 4, 1, 40); }
      } });
      for (const sd of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const o = (k - 1) * 1.6;
          p.chain([[48 + sd * (15 + o), ay + k * 0.8, 0], [48 + sd * (14.5 + o * 0.6), ay + k * 0.8, 18], [48 + sd * (11 + o * 0.4), ay + k * 0.8, 36], [48 + sd * 5, ay + k * 0.8, 48], [48 - sd * 1.5, ay + k * 0.8, 53]], 3.2 - k * 0.6, 1.2, ["#6a4a30", "#7a5838", "#5a3e28"][k]);
        }
        for (let i = 0; i < 7; i++) { const z = 6 + i * 6.5, xx = 48 + sd * (16 - Math.max(0, z - 20) * 0.32); p.ell(xx + sd * 1.2, ay + 2.5, z, 2.4, 1.6, 1.4, i % 2 ? "#6a9a3c" : "#5a8434", { lw: 0.4 }); }
      }
      p.ball(48, ay + 1, 54, 3, "#d8f0ff", { spec: true });
      for (const x of [16, 80]) p.poly([[x - 3.5, 93, 34], [x + 3.5, 93, 34], [x + 3.5, 93, 12], [x, 93, 9], [x - 3.5, 93, 12]], col, { frame: [[x - 3.5, 93, 34], [1, 0, 0], [0, 0, -1]], decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0, 7, 26); ctx.fillStyle = "#e8e0c0"; ctx.fillRect(0, 0, 7, 1.2); ctx.beginPath(); ctx.arc(3.5, 9, 1.8, 0, TAU); ctx.fill(); } } });
      for (let i = 0; i < 12; i++) { const a = R() * TAU; p.ell(48 + Math.cos(a) * 40, 72 + Math.sin(a) * 50, 1.5, 2.6, 2.2, 1.8, ["#5a8434", "#7aa04a", "#4a7228"][i % 3], { lw: 0.4 }); }
    }
    if (LV) {
      p.glow(48, 104, 18, 30, "#ffd080", 0.4);
      for (const [x, y, z] of [[48, 40, 92], [16, 82, 66], [80, 82, 66]]) p.glow(x, y, z + 2, 7 + Math.sin(t * 3 + x) * 1.5, "#d0fff0", 0.8);
      for (const [ax, az, bx, bz] of [[16, 50, 48, 58], [48, 58, 80, 50]]) for (let i = 1; i < 8; i++) {
        const u = i / 8, x = ax + (bx - ax) * u, z = az + (bz - az) * u - Math.sin(u * Math.PI) * 8, tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7 + ax);
        p.glow(x, 92, z, 2.5 + tw * 1.5, i % 2 ? "#fff0b0" : "#b0ffd0", 0.55 + tw * 0.4);
      }
    }
  }
  function scales(ctx, at, pass) {
    if (pass) return;
    for (let z = 0; z < 70; z += 3.2) for (let a = -1.45; a <= 1.45; a += 0.24) at(a + (Math.round(z / 3.2) % 2 ? 0.12 : 0), z, (c) => {
      c.fillStyle = "rgba(20,40,10,.22)"; c.beginPath(); c.arc(0, 0.4, 2.2, 0, Math.PI); c.fill();
      c.fillStyle = "rgba(190,230,120,.3)"; c.beginPath(); c.arc(0, -0.4, 1.6, Math.PI, TAU); c.fill();
    });
  }

  function thornspitter(p, st) {
    // the Thornspitter: a great carnivorous plant on a thorny stalk rising from broad leaves, its pod-head with a
    // dark maw turning to its target, a ribbon in the owner's colour tied round the stalk and the pod
    const S = st.mode !== "live", LV = st.mode !== "static", col = st.col, t = st.t;
    const cx = 32, cy = 52, face = st.face || 0;
    if (S) {
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU + 0.3, l = 24 + (i % 3) * 3;
        p.push(); p.tr(cx, cy, 1); p.rz(a);
        p.poly([[2, 0, 1], [l * 0.4, -7, 3], [l * 0.85, -3, 3.5], [l, 0, 5], [l * 0.85, 3, 3.5], [l * 0.4, 7, 3]], "#3e6a2a", { back: "#2a4a1c", frame: [[0, 0, 2], [1, 0, 0], [0, 1, 0]], decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = "#4a7a30"; ctx.fillRect(0, -8, l + 2, 16); ctx.strokeStyle = "#8ab050"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(l, 0); for (let x = 6; x < l; x += 5) { ctx.moveTo(x, 0); ctx.lineTo(x + 3, -4); ctx.moveTo(x, 0); ctx.lineTo(x + 3, 4); } ctx.stroke(); } } });
        p.pop();
      }
      p.chain([[cx, cy, 0], [cx - 2, cy + 1, 12], [cx + 1.5, cy, 24], [cx, cy - 1, 32]], 6.5, 4.2, "#4a6a2a");
      p.band(cx - 1, cy + 0.8, 13, 5.6, 5.6, 3, 2, -1.2, 1.2, col, {});
      for (let i = 0; i < 10; i++) { const a = i * 2.1, z = 4 + i * 2.8, r = 6 - i * 0.2; p.cap(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z, cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4), z + 2.5, 0.8, "#d6c8a2", { r1: 0.1 }); }
    }
    if (LV) {
      const breathe = 1 + Math.sin(t * 2.2) * 0.04, sorted = p.sort;
      p.sort = true;
      p.push(); p.tr(cx, cy - 1, 38); p.rz(face); p.ry(-0.1);
      const gape = 0.35 + 0.15 * Math.sin(t * 1.3);
      // a bulbous pod with a ribbed back, ribboned in the owner's colour, opening into a toothed maw at the front
      p.ell(-3, 0, 0, 10 * breathe, 9.5 * breathe, 9.5 * breathe, "#5a8a32");
      for (const x of [-9, -5.5, -2]) p.band(-3, 0, 0, 10.1 * breathe, 9.6 * breathe, 9.6 * breathe, 0, x - 3 - 0.5, x - 3 + 0.5, "#3e6a24", { ol: false });
      p.band(-3, 0, 0, 10.15 * breathe, 9.65 * breathe, 9.65 * breathe, 0, -2.2, 0.4, col, {});
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.4; p.cap(-6, Math.sin(a) * 7, 6 + Math.cos(a) * 3, -10, Math.sin(a) * 9.5, 11 + Math.cos(a) * 3, 1.1, "#3e6a2a", { r1: 0.2 }); }
      p.ell(5.5, 0, 0, 4, 7.2, 6.4, "#3a0c08", { dp: [9, 0, 0] });                          // the throat
      for (const sd of [-1, 1]) {                                                           // upper and lower lips
        p.push(); p.tr(1, 0, sd * 0.5); p.ry(-sd * gape);
        p.ell(6, 0, sd * 2.4, 7, 8, 2.6, "#6a9a3a", { dp: [10, 0, sd * 2] });
        for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.6; p.cap(6 + Math.cos(a) * 6.5, Math.sin(a) * 7.5, sd * 1.4, 6 + Math.cos(a) * 7.5, Math.sin(a) * 8.2, -sd * 1.6, 0.55, "#ece2c8", { r1: 0.08, dp: [12, 0, 0] }); }
        p.pop();
      }
      p.glow(7, 0, 0, 5 + Math.sin(t * 3) * 0.8, "#c0ff80", 0.6, { dp: [13, 0, 0] });
      p.pop();
      if (!p.shadow) p.flush();
      p.sort = sorted;
    }
  }

  const KINDS = {
    hall: { f: hall, n: 4, fac: "concord", name: "Town Hall", h: 175 },
    foundry: { f: foundry, n: 4, fac: "concord", name: "Steam Foundry", h: 170 },
    tower: { f: tower, n: 2, fac: "concord", name: "Gatling Tower", h: 100 },
    heartgrove: { f: heartgrove, n: 4, fac: "court", name: "Heart Grove", h: 185 },
    glade: { f: glade, n: 3, fac: "court", name: "Glade Court", h: 110 },
    thornspitter: { f: thornspitter, n: 2, fac: "court", name: "Thornspitter", h: 60 },
  };
  return { KINDS };
})();
