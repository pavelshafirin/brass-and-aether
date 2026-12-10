// Brass & Aether, oblique view: Verdant Court buildings, and the neutral (Ancient Spire, Relic Engine) and Syndicate
// (Blockhouse) ones. Same frame and rules as oblique/bld_concord.js (README.md): origin at the footprint's north-west
// corner, x east (0..n), y south (0..D = n / S), z up, real px.
//
// The look follows the top-down art (buildings/court_a.js, court_b.js, kit.js yardCourt): every Court building is
// grown, not built, and stands on a plot of earth and moss soaked in the owner's colour toward a wide fairy ring of
// team-coloured moss with a glowing inner edge, ringed by colour-capped toadstools and rune-gems on stone plinths
// (yard()). Banners in the owner's colour hang from boughs and posts, crystals take the owner's tint. They are drawn
// squat and wide rather than tall (the height budget: one tile above the footprint's back edge): crowns spread
// sideways, spires stand in the middle of the footprint where they may rise further.
//
// Live overlays (drawn every frame, so kept light): glows and motes, the gems' and lanterns' pulse, what a building
// shows while it works. Everything else is baked (README: Buildings), through court() (section "growth, damage and
// light"): construction as consBody (a generic growth cocoon over the plot for the first half, then each building's
// own parts growing in order, grower()), damage by health bucket in each building's own parts (st.dmg: wilting and
// bare branches, split bark bleeding sap, cracked crystals and lantern glass, torn banners and pods, litter), and
// its light at dusk and night as lights(st) (night: true for lamps and windows, false for magic glows).
"use strict";
(() => {
  const { TAU, PAL, rng, css, rgb, foliage, S, C, sh, hash } = OB;
  const cl01 = (u) => Math.max(0, Math.min(1, u));
  const ez = (u) => u * u * (3 - 2 * u);
  const rgba = (c, a) => css(rgb(c), a);

  // ================================================================ shared Court parts
  // the most a point at depth y may rise (real z) and still be within the hall budget (1 tile over the back edge)
  const zMax = (y, r) => (32 + y * S - (r || 0)) / C - 1;

  // A crystal prism (n-sided, pointed) standing at (x, y, z), height h, radius r; o.lean (tips +x down), o.roll, o.yaw,
  // o.a0 (turn of the facets). Each facet is lit on its own, so it reads as cut stone.
  function crystal(p, x, y, z, h, r, col, o) {
    o = o || {};
    p.push(); p.tr(x, y, z); if (o.yaw) p.rz(o.yaw); if (o.lean) p.ry(o.lean); if (o.roll) p.rx(o.roll);
    const n = o.n || 6, hb = h * (o.body || 0.7), a0 = o.a0 == null ? 0.3 : o.a0;
    const ring = (rr, zz) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + a0; return [Math.cos(a) * rr, Math.sin(a) * rr, zz]; });
    if (o.cracked) { col = OB.hex(OB.mix(col, "#3a3440", 0.35)); h *= 0.82; }
    const lo = ring(r, 0), hi = ring(r * 0.94, hb), tip = [0, 0, h], lt = sh(col, 0.3), ol = rgba(sh(col, -0.6), 0.8);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      p.poly([lo[i], lo[j], hi[j], hi[i]], i % 2 ? col : sh(col, 0.14), { cull: true, ol, lw: 0.5 });
      p.poly([hi[i], hi[j], tip], i % 2 ? lt : sh(col, 0.45), { cull: true, ol, lw: 0.5 });
    }
    if (o.glint !== false && !o.cracked) p.seg(lo[1][0] * 0.4, lo[1][1] * 0.4, hb * 0.15, hi[1][0] * 0.4, hi[1][1] * 0.4, hb * 0.95, "rgba(255,255,255,.55)", Math.max(0.35, r * 0.12), { db: 2 });
    if (o.cracked) {          // a split down the facing side
      const q = (u, s2) => [Math.cos(a0 + 1.6) * r * 1.02 + s2, Math.sin(a0 + 1.6) * r * 1.02, hb * u];
      for (const [u0, u1, s0, s1] of [[0.1, 0.35, 0, 0.8], [0.35, 0.55, 0.8, -0.5], [0.55, 0.85, -0.5, 0.4]]) { const A = q(u0, s0), B = q(u1, s1); p.seg(A[0], A[1] + 0.6, A[2], B[0], B[1] + 0.6, B[2], "rgba(20,14,24,.9)", Math.max(0.35, r * 0.14), { db: 2 }); }
    }
    p.pop();
  }
  // a cluster of prisms bursting from the ground (the Sanctum, the Moonlit Eyrie, the gems)
  function cluster(p, x, y, h, col, seed) {
    const R = rng(seed);
    const parts = [[-0.34, 0.2, 0.6, -0.45], [0.32, -0.15, 0.7, 0.4], [0, 0, 1, (R() - 0.5) * 0.15], [0.12, 0.3, 0.45, 0.2], [-0.12, -0.3, 0.5, -0.2]];
    for (const [dx, dy, k, lean] of parts) crystal(p, x + dx * h * 0.6, y + dy * h * 0.5, 0, h * k, h * 0.17 * (0.7 + k * 0.3), col, { lean: lean * 0.7, roll: (R() - 0.5) * 0.4, a0: R() * 3, glint: k > 0.6 });
  }
  // a toadstool: a pale stalk and a cap (col) dotted white
  function toad(p, x, y, s, col, o) {
    o = o || {};
    p.cap(x, y, 0, x + 0.15 * s, y, s * 1.05, s * 0.26, o.stem || "#ece2c6", { r1: s * 0.2 });
    p.dome(x, y, s * 0.95, s * 0.78, s * 0.55, col, { mat: o.mat });
    if (s > 1.4) for (const [dx, dy, dz] of [[-0.32, 0.25, 0.32], [0.18, 0.36, 0.22], [0.05, -0.05, 0.5]]) p.ell(x + dx * s, y + dy * s, s * (0.95 + dz), s * 0.12, s * 0.12, s * 0.06, "#fffaf0", { ol: false, emit: true, db: 0.5 });
  }
  // a rune-gem on a little stone plinth (the ring's standing lights); returns its tip for the live glow
  function gem(p, x, y, h, col, cracked) {
    p.box(x, y, h * 0.22, h * 0.3, h * 0.26, h * 0.22, "#8e887a", { mat: { name: "fieldstone", a: 0.7 }, bevel: true });
    crystal(p, x, y, h * 0.44, h * 0.9, h * 0.2, sh(col, 0.15), { a0: 0.5, glint: false, cracked });
    return [x, y, h * 1.2];
  }
  // a banner in the owner's colour hung from a rod at (x, y, z), w wide and h long, facing south (o.yaw turns it):
  // shaded in folds, a pale trim and the Court's device (a pale seed with a sprout)
  function banner(p, x, y, z, w, h, col, o) {
    o = o || {};
    const g = o.g == null ? 1 : o.g, torn = o.torn || 0;
    if (g <= 0.05) return;
    h *= g;
    p.push(); p.tr(x, y, z); if (o.yaw) p.rz(o.yaw);
    const hw = w / 2, tail = w * 0.42 * g, sway = (o.sway || 0) + torn * w * 0.25;
    // torn (damage): the hem ripped up into ragged tongues, one side shorter
    const outline = torn ? [[-hw, 0, 0], [hw, 0, 0], [hw + sway, 0, -h * (1 - torn * 0.55)], [hw * 0.45 + sway, 0, -h * (1 - torn * 0.2)], [hw * 0.1 + sway, 0, -h * (1 - torn * 0.75)],
      [-hw * 0.25 + sway, 0, -h * (1 - torn * 0.1)], [-hw * 0.6 + sway, 0, -h * (1 - torn * 0.5)], [-hw + sway, 0, -h * (1 - torn * 0.3)]]
      : [[-hw, 0, 0], [hw, 0, 0], [hw + sway, 0, -h], [sway, 0, -h + tail], [-hw + sway, 0, -h]];
    p.poly(outline, col, {
      back: sh(col, -0.35), frame: [[-hw, 0, 0], [1, 0, 0], [0, 0, -1]], w, h, ol: rgba(sh(col, -0.7), 0.9), lw: 0.5,
      decor: (ctx, pass) => {
        if (pass) return;
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, sh(col, 0.18)); g.addColorStop(0.3, col); g.addColorStop(0.5, sh(col, -0.18)); g.addColorStop(0.72, col); g.addColorStop(1, sh(col, -0.42));
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(240,214,150,.85)"; ctx.fillRect(0, 0.5, w, Math.max(0.5, h * 0.04));
        ctx.strokeStyle = rgba(sh(col, -0.55), 0.8); ctx.lineWidth = Math.max(0.35, w * 0.06); ctx.strokeRect(w * 0.08, h * 0.08, w * 0.84, h * 0.68);
        const cx = w / 2, cy = h * 0.4, r = Math.min(w * 0.24, h * 0.16);
        ctx.fillStyle = "rgba(240,236,206,.92)"; ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.55, r, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.3, r * 0.18); ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.9); ctx.lineTo(cx, cy + r * 0.9); ctx.stroke();
        if (torn) { const gg = ctx.createLinearGradient(0, h * (1 - torn * 0.8), 0, h); gg.addColorStop(0, "rgba(30,18,10,0)"); gg.addColorStop(1, "rgba(30,18,10,.6)"); ctx.fillStyle = gg; ctx.fillRect(0, 0, w, h); }
      },
    });
    if (!o.noRod) p.cap(-hw - 0.9, 0, 0.2, hw + 0.9, 0, 0.2, Math.max(0.35, w * 0.07), o.rod || "#5a3e24");
    p.pop();
  }
  // a seed-lantern hanging on a cord from (x, y, z), len long: a warm glass bead; returns its centre for the glow
  function lantern(p, x, y, z, len, c, broken) {
    p.seg(x, y, z, x, y, z - len, "rgba(40,28,16,.85)", 0.35);
    if (broken) { p.ell(x + 0.3, y, z - len - 1.1, 1.3, 1.3, 1.4, OB.hex(OB.mix(c || "#ffd88a", "#2a1a10", 0.65)), { ol: "rgba(40,24,10,.9)", lw: 0.35, spec: true }); p.seg(x - 0.8, y + 1.3, z - len - 0.2, x + 0.5, y + 1.3, z - len - 2.4, "rgba(255,240,200,.7)", 0.25, { db: 1 }); }
    else p.ell(x, y, z - len - 1.3, 1.3, 1.3, 1.7, c || "#ffd88a", { emit: true, ol: "rgba(90,60,20,.8)", lw: 0.35 });
    p.ell(x, y, z - len + 0.4, 0.9, 0.9, 0.45, "#5a3e24", { ol: false });
    return [x, y, z - len - 1.3];
  }
  // a wash of light laid over a wall after the scene's light (decor pass 1): the view lights south faces from behind,
  // which leaves pale living wood and fungus grey; a little of their own glow brings back the top-down art's warmth
  function lift(ctx, a, c) { ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = c || `rgba(255,236,200,${a})`; ctx.fillRect(-1e4, -1e4, 2e4, 2e4); ctx.restore(); ctx.save(); ctx.fillStyle = `rgba(255,240,210,${a * 0.35})`; ctx.fillRect(-1e4, -1e4, 2e4, 2e4); ctx.restore(); }
  // a mossy boulder: a fieldstone ellipsoid with a cushion of moss on top
  function rock(p, x, y, rx, ry, rz, o) {
    o = o || {};
    p.ell(x, y, rz * 0.55, rx, ry, rz, o.col || "#8a8676", { mat: { name: "fieldstone", a: 0.9 }, matA: 0.75 });
    if (o.moss !== false) p.ell(x - rx * 0.1, y - ry * 0.05, rz * 1.15, rx * 0.72, ry * 0.7, rz * 0.32, o.moss || "#5c7a34", { mat: { name: "moss", a: 0.9 }, ol: "rgba(30,44,16,.7)" });
  }
  // a fern: arching fronds of paired leaflets from (x, y)
  function fern(p, x, y, L, a, col) {
    for (let i = -1; i <= 1; i++) {
      const b = a + i * 0.55, dx = Math.cos(b), dy = Math.sin(b);
      p.chain([[x, y, 0.5], [x + dx * L * 0.5, y + dy * L * 0.5, L * 0.45], [x + dx * L, y + dy * L, L * 0.2]], 0.55, 0.25, col || "#4e7a30", { ol: false });
      for (let k = 1; k <= 3; k++) { const u = k / 4, px = x + dx * L * u, py = y + dy * L * u, pz = L * (0.45 * Math.sin(u * Math.PI) + 0.1); p.ell(px, py, pz, L * 0.12, L * 0.12, L * 0.04, i ? "#6a9a3a" : "#7aa848", { ol: false }); }
    }
  }
  // A mass of foliage at (x, y, z), rx wide and ry tall on screen (real px at the pen's scale), painted as a lobed
  // clump-of-clumps rather than a ball: a ragged outline, each lobe its own irregular cushion lit from the upper left
  // with a dark gap under it where the next overlaps, covered in individual leaves (or needles) coloured by where
  // they face, a few bright leaves breaking the lit rim and dark holes inside. pal: five tones, shadow to sunlit.
  // o: lobes, leaf (size), needle (strokes, not leaves), flowers [colours], snow (white on the tops), sparse (0..1
  // fewer leaves: ash, autumn thinning), droop (hanging fringe, willows), seed. In shadow mode: a flattened ellipsoid.
  // o.grow (0..1, growing: smaller and thinner, no flowers yet), o.wilt (0..1, damage: browning, thinning, then
  // patches of bare dead twigs instead of leaves), o.lights [colours]: fairy lights glinting among the leaves.
  const DEAD = ["#1e140a", "#3e2a14", "#5e4420", "#806030", "#a08048"];
  function leafMass(p, x, y, z, rx, ry, pal, seed, o) {
    o = o || {};
    const gr = o.grow == null ? 1 : o.grow, wilt = o.wilt || 0, pk = penK(p);
    if (gr <= 0.02) return;
    if (pk < 0.999) { rx *= pk; ry *= pk; }
    if (gr < 1) { rx *= 0.3 + 0.7 * gr; ry *= 0.3 + 0.7 * gr; z -= ry * (1 - gr) * 0.5; o = Object.assign({}, o, { sparse: Math.min(0.9, (o.sparse || 0) + (1 - gr) * 0.7), flowers: gr > 0.8 ? o.flowers : null, lights: null }); }
    if (wilt) {
      pal = pal.map((c, i) => OB.hex(OB.mix(c, DEAD[i], Math.min(0.85, wilt * 0.95))));
      o = Object.assign({}, o, { sparse: Math.min(0.92, (o.sparse || 0) + wilt * 0.55), flowers: wilt > 0.5 ? null : o.flowers, lights: wilt > 0.7 ? null : o.lights });
    }
    if (p.shadow) { p.ell(x, y, z, rx * 0.92, rx * 0.8, ry * 0.95 * (1 - wilt * 0.3), "#000"); return; }
    p.at(x, y, z, (ctx) => {
      const R = rng(seed | 0 || 1), lobes = [], mn = Math.min(rx, ry * 1.1);
      const n = o.lobes || Math.max(5, Math.min(13, Math.round((rx + ry) / 4.2)));
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + R() * 0.6, lr = mn * (0.3 + R() * 0.2) * (Math.sin(a) < 0 ? 1.08 : 0.95);
        const k = 0.88 + R() * 0.16;
        lobes.push([Math.cos(a) * (rx - lr) * k, Math.sin(a) * (ry - lr) * k + ry * 0.04, lr]);
      }
      const ni = Math.max(2, Math.round(n * 0.45));
      for (let i = 0; i < ni; i++) { const a = R() * TAU, d = R() * 0.45; lobes.push([Math.cos(a) * rx * d, Math.sin(a) * ry * d - ry * 0.08, mn * (0.34 + R() * 0.18)]); }
      lobes.sort((a, b) => (a[1] - a[2] * 0.3) - (b[1] - b[2] * 0.3));
      // dead patches (damage): those lobes lose their cushion and show bare grey twigs instead
      const Rd = rng((seed | 0) * 3 + 1), dead = lobes.map((l, i) => wilt > 0.3 && Rd() < (wilt - 0.3) * 0.9 && i % 4 !== 1);
      const lobePath = (cx, cy, lr, grow, Rj) => {
        const m = 11; ctx.beginPath();
        for (let k = 0; k <= m; k++) { const b = k / m * TAU, rr = lr * (0.86 + 0.2 * Rj[k % m]) + grow; k ? ctx.lineTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.92) : ctx.moveTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.92); }
        ctx.closePath();
      };
      const jit = lobes.map(() => Array.from({ length: 11 }, () => R()));
      // the outline: every lobe a little larger, in the darkest tone
      ctx.fillStyle = o.ol || "rgba(12,18,8,.85)";
      lobes.forEach(([cx, cy, lr], i) => { if (!dead[i]) { lobePath(cx, cy, lr, 0.9, jit[i]); ctx.fill(); } });
      lobes.forEach(([cx, cy, lr], i) => {
        if (!dead[i]) return;
        ctx.lineCap = "round";
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI / 2 + (Rd() - 0.5) * 2.2, L = lr * (0.7 + Rd() * 0.5), bx = cx + (Rd() - 0.5) * lr * 0.6, by = cy + lr * 0.5;
          const ex = bx + Math.cos(a) * L, ey = by + Math.sin(a) * L;
          ctx.strokeStyle = "rgba(20,14,8,.9)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + (ex - bx) * 0.3, by + (ey - by) * 0.7, ex, ey); ctx.stroke();
          ctx.strokeStyle = k % 2 ? "#8a8078" : "#a09890"; ctx.lineWidth = 0.8; ctx.stroke();
          for (const u of [0.5, 0.75]) { const qx = bx + (ex - bx) * u, qy = by + (ey - by) * u, b = a + (Rd() < 0.5 ? -0.7 : 0.7); ctx.lineWidth = 0.45; ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + Math.cos(b) * L * 0.3, qy + Math.sin(b) * L * 0.3); ctx.stroke(); }
        }
      });
      const leafN = (lr) => Math.round(lr * lr * (o.needle ? 1.1 : 0.55) * (1 - (o.sparse || 0) * 0.7));
      const lsz = o.leaf || Math.max(1.1, mn * 0.11);
      lobes.forEach(([cx, cy, lr], i) => {
        if (dead[i]) return;
        // the gap shadow below and right, then the cushion
        ctx.fillStyle = pal[0]; lobePath(cx + lr * 0.12, cy + lr * 0.16, lr, 0, jit[i]); ctx.fill();
        const g = ctx.createRadialGradient(cx - lr * 0.38, cy - lr * 0.45, lr * 0.05, cx, cy, lr * 1.05);
        g.addColorStop(0, pal[3]); g.addColorStop(0.45, pal[2]); g.addColorStop(1, pal[1]);
        ctx.fillStyle = g; lobePath(cx, cy, lr, -0.2, jit[i]); ctx.fill();
        ctx.save(); lobePath(cx, cy, lr, 0.6, jit[i]); ctx.clip();
        // dark holes into the crown, then the leaves, lit by where on the cushion they sit
        for (let k = 0; k < lr * 0.35; k++) { const a = R() * TAU, d = Math.sqrt(R()) * lr * 0.8; ctx.fillStyle = "rgba(8,14,6,.45)"; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, lsz * 0.9, lsz * 0.6, R() * 3, 0, TAU); ctx.fill(); }
        const m = leafN(lr);
        for (let k = 0; k < m; k++) {
          const a = R() * TAU, d = Math.sqrt(R()) * lr * 1.02, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
          const lam = (-(px - cx) * 0.62 - (py - cy) * 0.78) / lr + (R() - 0.5) * 0.7;
          const ci = lam > 0.55 ? 4 : lam > 0.1 ? 3 : lam > -0.4 ? 2 : 1, ang = a + (R() - 0.5) * 1.6, L = lsz * (0.8 + R() * 0.6);
          ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
          if (o.needle) { ctx.strokeStyle = pal[ci]; ctx.lineWidth = Math.max(0.35, lsz * 0.3); ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L, 0); ctx.stroke(); }
          else {
            if (ci < 4 && R() < 0.4) { ctx.fillStyle = "rgba(10,16,6,.35)"; ctx.beginPath(); ctx.ellipse(0.4, 0.5, L, L * 0.5, 0, 0, TAU); ctx.fill(); }
            ctx.fillStyle = pal[ci]; ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(0, -L * 0.62, L, 0); ctx.quadraticCurveTo(0, L * 0.62, -L, 0); ctx.fill();
          }
          ctx.restore();
        }
        if (o.flowers) for (let k = 0; k < lr * 0.6; k++) { const a = R() * TAU, d = Math.sqrt(R()) * lr * 0.85; ctx.fillStyle = o.flowers[k % o.flowers.length]; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, (0.5 + R() * 0.45) * (o.fsz || 1), 0, TAU); ctx.fill(); }
        if (o.snow) {                                                   // snow lying on the cushion's top
          const sg = ctx.createLinearGradient(0, cy - lr, 0, cy); sg.addColorStop(0, "rgba(250,252,255,.95)"); sg.addColorStop(0.55, "rgba(230,240,252,.75)"); sg.addColorStop(1, "rgba(230,240,252,0)");
          ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(cx - lr * 0.1, cy - lr * 0.35, lr * 0.85, lr * 0.55, 0, 0, TAU); ctx.fill();
        }
        // a soft shade toward the lower right of the cushion
        const sg2 = ctx.createLinearGradient(cx - lr, cy - lr, cx + lr, cy + lr); sg2.addColorStop(0.55, "rgba(8,14,20,0)"); sg2.addColorStop(1, "rgba(8,14,20,.32)");
        ctx.fillStyle = sg2; ctx.fillRect(cx - lr - 2, cy - lr - 2, lr * 2 + 4, lr * 2 + 4);
        ctx.restore();
        // bright leaves breaking the lit rim
        for (let k = 0; k < lr * 0.5; k++) {
          const a = Math.PI * 1.05 + R() * Math.PI * 0.75, px = cx + Math.cos(a) * lr * (0.92 + R() * 0.12), py = cy + Math.sin(a) * lr * 0.92;
          ctx.save(); ctx.translate(px, py); ctx.rotate(a + (R() - 0.5)); ctx.fillStyle = R() < 0.5 ? pal[4] : pal[3];
          const L = lsz * (0.8 + R() * 0.5);
          if (o.needle) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(0.35, lsz * 0.3); ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(L, 0); ctx.stroke(); }
          else { ctx.beginPath(); ctx.moveTo(-L, 0); ctx.quadraticCurveTo(0, -L * 0.6, L, 0); ctx.quadraticCurveTo(0, L * 0.6, -L, 0); ctx.fill(); }
          ctx.restore();
        }
      });
      if (o.lights) {                                                   // fairy lights: warm points with a soft halo
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        lobes.forEach(([cx, cy, lr], i) => {
          if (dead[i]) return;
          for (let k = 0; k < Math.max(1, lr * 0.12); k++) {
            const a = R() * TAU, d = Math.sqrt(R()) * lr * 0.8, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, c = o.lights[k % o.lights.length];
            const g = ctx.createRadialGradient(px, py, 0, px, py, 2.2); g.addColorStop(0, rgba(c, 0.45)); g.addColorStop(1, rgba(c, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, 2.2, 0, TAU); ctx.fill();
            ctx.fillStyle = "rgba(255,252,235,.95)"; ctx.beginPath(); ctx.arc(px, py, 0.55, 0, TAU); ctx.fill();
          }
        });
        ctx.restore();
      }
      if (o.droop) {                                                    // a hanging fringe (willow, wisteria-like)
        for (let k = 0; k < rx * 1.2; k++) {
          const u = R() * 2 - 1, px = u * rx * 0.92, py = ry * Math.sqrt(1 - u * u) * 0.7, L = ry * (0.35 + R() * 0.5);
          ctx.strokeStyle = pal[1 + (R() * 3 | 0)]; ctx.lineWidth = Math.max(0.4, lsz * 0.4); ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + 1, py + L * 0.5, px + (R() - 0.5) * 2, py + L); ctx.stroke();
        }
      }
    }, o.dp ? { dp: o.dp } : o.db ? { db: o.db } : undefined);
  }
  // grass tufts painted on a ground face (decor, face frame = real x / y)
  function tufts(ctx, pts, R) {
    ctx.lineCap = "round";
    for (const [x, y, h] of pts) for (let i = 0; i < 4; i++) {
      const dx = (i - 1.5) * 0.9 + (R() - 0.5);
      ctx.strokeStyle = i % 2 ? "#4a6a2a" : "#7a9a42"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(x + dx * 0.4, y); ctx.quadraticCurveTo(x + dx, y - h * 0.4, x + dx * 1.8, y - h * 0.8); ctx.stroke();
    }
  }
  // A Court plot (kit.js yardCourt, the same ring as top-down): earth and moss inside a map-round edge, the owner's
  // colour soaking it toward the rim, a wide band of team moss with a glowing inner edge, grass at the edge, pale
  // flowers; then the standing lights round the sides and front (all round with o.full, for low buildings):
  // colour-capped toadstools and rune-gems on plinths. o.paint(ctx, pass, W, D): more painted on the plot (paths,
  // pools of light); o.m: margin; o.skip(angle): leave a light out. Returns the gems' tips (for yardLive).
  function yardGeo(n, D, o) {
    const m = o && o.m != null ? o.m : 1.5, cx = n / 2, cy = D / 2, rx = n / 2 - m, ry = rx / S;
    return { cx, cy, rx, ry };
  }
  function yardGems(st, o) {
    const { cx, cy, rx, ry } = yardGeo(st.n, st.D, o), out = [], nG = st.n >= 64 ? 8 : 6, full = o && o.full;
    for (let i = 0; i < nG; i++) {
      const a = (i + 0.5) / nG * TAU;
      if (!full && Math.sin(a) < -0.5) continue;
      if (o && o.skip && o.skip(a)) continue;
      out.push([cx + Math.cos(a) * rx * 0.95, cy + Math.sin(a) * ry * 0.95, Math.max(3.4, st.n * 0.05)]);
    }
    return out;
  }
  function yard(p, st, o) {
    o = o || {};
    const W = st.n, D = st.D, col = st.col, { cx, cy, rx, ry } = yardGeo(W, D, o), N = 56, pts = [];
    const G = grower(st), ringA = G.on ? cl01((st.p - 0.05) / 0.35) : 1, kL = G.k(0.8, 1), dm = dmgOf(st);
    for (let i = 0; i < N; i++) { const a = i / N * TAU, k = 0.97 + 0.03 * hash(i, W, 141); pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, 0.1]); }
    const el = (ctx, k) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, TAU); };
    p.poly(pts, "#4a3a28", { ol: false, noShadow: true, db: -1e5, frame: [[0, 0, 0.1], [1, 0, 0], [0, 1, 0]], w: W, h: D, decor: (ctx, pass) => {
      if (pass === 0) {
        OB.matFill(ctx, { name: "earth" }, W, D);
        const R = rng(W * 7 + 3);
        for (let i = 0; i < 9; i++) {
          const a = R() * TAU, d = 0.2 + 0.45 * R(), r = W * (0.08 + 0.1 * R()), px = cx + Math.cos(a) * rx * d, py = cy + Math.sin(a) * ry * d;
          ctx.save(); ctx.beginPath(); for (let k = 0; k < 12; k++) { const b = k / 12 * TAU, rr = r * (0.7 + 0.5 * R()); ctx.lineTo(px + Math.cos(b) * rr, py + Math.sin(b) * rr / S); } ctx.closePath(); ctx.clip();
          OB.matFill(ctx, { name: "moss", a: 0.8 }, W, D); ctx.restore();
        }
        ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 1 / S); ctx.globalAlpha = ringA;
        const vg = ctx.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.32)");
        ctx.fillStyle = vg; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
        const wash = ctx.createRadialGradient(0, 0, rx * 0.3, 0, 0, rx); wash.addColorStop(0, rgba(col, 0)); wash.addColorStop(0.7, rgba(col, 0.2)); wash.addColorStop(1, rgba(col, 0.55));
        ctx.fillStyle = wash; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
        ctx.restore(); ctx.globalAlpha = 1;
        if (o.paint) o.paint(ctx, 0, W, D);
        // pebbles and flowers, some in the owner's colour
        for (let i = 0; i < W * 0.14; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.85; ctx.fillStyle = R() < 0.5 ? "#8e8676" : "#a49c8a"; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 0.8 + R(), (0.8 + R()) / S * 0.8, 0, 0, TAU); ctx.fill(); }
        for (let i = 0; i < W * 0.12; i++) {
          const a = R() * TAU, d = 0.25 + 0.6 * R(), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d, c = R() < 0.4 ? "#f2e6f0" : R() < 0.5 ? "#e9d870" : col;
          for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + Math.cos(b) * 0.8, y + Math.sin(b) * 0.8 / S, 0.6, 0, TAU); ctx.fill(); }
          ctx.fillStyle = "#e8b030"; ctx.beginPath(); ctx.arc(x, y, 0.4, 0, TAU); ctx.fill();
        }
        // the fairy ring: a dark bed, the team band (mossy), a pale inner line and a soft inner wash (spreading
        // over the plot as the building grows)
        ctx.lineJoin = "round"; ctx.globalAlpha = ringA;
        el(ctx, 0.95); ctx.strokeStyle = rgba(sh(col, -0.6), 0.9); ctx.lineWidth = Math.max(3.4, W * 0.075); ctx.stroke();
        el(ctx, 0.95); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.4, W * 0.052); ctx.stroke();
        el(ctx, 0.89); ctx.strokeStyle = rgba(sh(col, 0.45), 0.65); ctx.lineWidth = Math.max(0.8, W * 0.014); ctx.stroke();
        el(ctx, 0.85); ctx.strokeStyle = rgba(col, 0.32); ctx.lineWidth = Math.max(1.4, W * 0.03); ctx.stroke();
        const tp = [];
        for (let i = 0; i < W * 0.8; i++) { const a = R() * TAU, k = 0.99 + 0.05 * R(); tp.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, 2 + R() * 2]); }
        tufts(ctx, tp, R); ctx.globalAlpha = 1;
      } else {
        ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = ringA * (1 - dm * 0.15);
        el(ctx, 0.9); ctx.strokeStyle = rgba(sh(col, 0.3), 0.42); ctx.lineWidth = Math.max(1.2, W * 0.022); ctx.stroke();
        el(ctx, 0.95); ctx.strokeStyle = rgba(col, 0.18); ctx.lineWidth = Math.max(2, W * 0.04); ctx.stroke();
        ctx.restore();
        if (o.paint) o.paint(ctx, 1, W, D);
      }
    } });
    // the standing lights: toadstools all round (the back ones hide behind the building), gems on plinths
    const nT = Math.max(6, Math.round(W / 8)), RS = rng(W * 13 + 5);
    for (let i = 0; i < nT; i++) {
      const a = (i + 0.3 * RS()) / nT * TAU, s = Math.max(1.5, W * 0.024) * (0.8 + 0.5 * RS());
      if (!o.full && Math.sin(a) < -0.35) continue;
      if (o.skip && o.skip(a)) continue;
      if (kL < 0.05 || (dm >= 2 && i % 3 === 1) || (dm >= 4 && i % 3 === 2)) continue;     // (trampled with damage)
      toad(p, cx + Math.cos(a) * rx * 0.97, cy + Math.sin(a) * ry * 0.97, s * kL, col);
    }
    const gems = yardGems(st, o);
    if (kL > 0.05) for (const [i, [x, y, h]] of gems.entries()) gem(p, x, y, h * kL, col, dm >= 3 && i % 2 === 0 || dm >= 4);
    return gems;
  }
  // the gems' glow and pulse (live)
  function yardLive(p, st, o) {
    const t = st.t, d = dmgOf(st);
    for (const [i, [x, y, h]] of yardGems(st, o).entries()) {
      if (d >= 4 || (d >= 3 && i % 2 === 0)) { if (Math.sin(t * 6 + i * 3) > 0.6) p.glow(x, y, h * 0.9, h * 1.4, st.col, 0.25); continue; }
      p.glow(x, y, h * 1.05, h * 2.2, st.col, (0.42 + 0.18 * Math.sin(t * 2 + i * 1.3)) * (1 - d * 0.12));
    }
  }
  // drifting motes of light rising in a box (live): n motes, x0..x1 / y0..y1 / z0..z0+rise
  function motes(p, t, n, x0, x1, y0, y1, z0, rise, cols, seed) {
    const R = rng(seed || 7);
    for (let i = 0; i < n; i++) {
      const ph = (t * (0.12 + R() * 0.1) + R()) % 1, x = x0 + (x1 - x0) * R() + Math.sin(t * 1.3 + i) * 2.5, y = y0 + (y1 - y0) * R(), z = z0 + ph * rise;
      p.glow(x, y, z, 2.2, cols[i % cols.length], 0.65 * Math.sin(ph * Math.PI));
    }
  }
  // ================================================================ growth, damage and light
  // Construction is baked in steps (consBody, st.p quantised to 1/20). For the first half every Court building grows
  // the same way (cocoon()): pale roots crawl out over the plot from the seed the Sprig gave itself to, and a cocoon of
  // woven roots and vines rises round it, the seams between the vines glowing in the owner's colour with the seed's
  // light. From halfway the cocoon peels open from the front and sinks back into the earth while the building's own
  // parts grow out of it in a sensible order (roots and trunk or walls first, then boughs and structure, then crowns
  // filling in, then flowers, banners and lights): each part asks grower(st).k(a, b) how far it has grown (0..1 as
  // the second half's progress u runs from a to b; always 1 once built). At 100% a short flourish plays (live).
  const SPLIT = 0.5;
  function grower(st) {
    const on = !!st && st.stage === "cons" && st.p < 1, u = on ? cl01((st.p - SPLIT) / (0.95 - SPLIT)) : 1;
    return { on, u, k: (a, b) => on ? ez(cl01((u - a) / (b - a))) : 1 };
  }
  // the first fraction k of a polyline's length (a root or bough growing out from its base)
  function trim(pts, k) {
    if (k >= 1) return pts;
    const L = []; let tot = 0;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); L.push(l); tot += l; }
    let rem = tot * Math.max(0.001, k); const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (rem >= L[i - 1]) { out.push(b); rem -= L[i - 1]; continue; }
      const f = rem / (L[i - 1] || 1); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]); break;
    }
    return out.length < 2 ? [pts[0], pts[0].map((v, i) => v + (i === 2 ? 0.01 : 0))] : out;
  }
  // a chain grown to k of its length (skipped when not begun), the radii shrunk a little while young
  function gchain(p, pts, r0, r1, col, o, k) {
    if (k == null) k = 1; if (k <= 0.02) return;
    const q = trim(pts, k), s = 0.55 + 0.45 * k;
    p.chain(q, r0 * s, Math.max(0.2, (r0 + (r1 - r0) * Math.min(1, k)) * s), col, o);
  }
  // sprout(): a group of parts grown to k about its base (x, y, z), with a little spring past full size near the end.
  // The pen scales what it draws through its transform; vcyl() and leafMass() below take the scale into their radii.
  function sprout(p, k, x, y, z, fn) {
    if (k <= 0.02) return;
    if (k >= 1) { fn(1); return; }
    const s = k < 0.75 ? k / 0.75 * 1.06 : 1.06 - 0.06 * (k - 0.75) / 0.25;
    p.push(); p.tr(x, y, z); p.sc(s); p.tr(-x, -y, -z); fn(k); p.pop();
  }
  const penK = (p) => Math.hypot(p.M[0], p.M[4], p.M[8]);
  function vcyl(p, x, y, z0, z1, r, col, o) {
    const k = penK(p);
    if (k < 0.999) { r *= k; if (o && o.r1 != null) o = Object.assign({}, o, { r1: o.r1 * k }); if (o && o.dome) o = Object.assign({}, o, { dome: o.dome * k }); }
    p.vcyl(x, y, z0, z1, r, col, o);
  }
  const cone = (p, x, y, z0, z1, r, col, o) => vcyl(p, x, y, z0, z1, r, col, Object.assign({ r1: 0.001, top: false }, o));
  // a root or limb with bark: the chain, then dark grain lines and a pale ridge running along it (chains take no
  // texture), so roots read as wood and not as smooth tubes
  function barkChain(p, pts, r0, r1, col, o, k) {
    if (k == null) k = 1; if (k <= 0.02) return;
    const q = trim(pts, k), s = 0.55 + 0.45 * k, R0 = r0 * s, R1 = Math.max(0.2, (r0 + (r1 - r0) * Math.min(1, k)) * s);
    p.chain(q, R0, R1, col, Object.assign({ ol: "rgba(30,20,12,.85)" }, o));
    if (R0 < 1.6 || p.shadow) return;
    const n = q.length - 1, dk = rgba(sh(col, -0.55), 0.75), lt = rgba(sh(col, 0.3), 0.55);
    for (let i = 0; i < n; i++) {
      const a = q[i], b = q[i + 1], ra = R0 + (R1 - R0) * i / n, rb = R0 + (R1 - R0) * (i + 1) / n;
      for (const [f, c, w] of [[0.55, dk, 0.45], [-0.15, dk, 0.35], [0.25, lt, 0.3]]) p.seg(a[0], a[1] + ra * f * 0.3, a[2] + ra * f, b[0], b[1] + rb * f * 0.3, b[2] + rb * f, c, Math.max(0.25, w * Math.min(ra, 3) / 2), { db: 0.2 + (o && o.db || 0) });
    }
  }
  // where the cocoon stands and how high it may rise (the budget at its back): default round the footprint's middle
  function formDims(st, F) {
    F = F || {};
    const n = st.n, D = st.D, cx = F.cx == null ? n / 2 : F.cx, cy = F.cy == null ? D * 0.56 : F.cy;
    const rx = F.rx || n * 0.31, ry = F.ry || Math.min(rx / S * 0.8, D * 0.34);
    let H = F.h || rx * 1.5;
    for (let i = 1; i <= 8; i++) { const e = i / 8 * Math.PI / 2, ce = Math.pow(Math.cos(e), 0.8); H = Math.min(H, (30 + (cy - ry * ce) * S) / (C * Math.sin(e)) - 2); }
    return { cx, cy, rx, ry, H };
  }
  // The growth form for the first half (and its peeling away in the second), drawn into the baked step.
  function cocoon(p, st, F) {
    const g = st.p, col = st.col, { cx, cy, rx, ry, H } = formDims(st, F), n = st.n;
    const rise = ez(cl01((g - 0.04) / 0.42)), open = cl01((g - SPLIT + 0.02) / 0.3), R = rng(n * 3 + 7);
    if (open >= 1) return;
    const seam = OB.hex(OB.mix(col, "#e8ffd0", 0.38)), gone = ez(open);
    // turned earth round the seed, pale roots crawling out over the plot, their tips glowing
    const ke = cl01(g / 0.12) * (1 - gone);
    if (ke > 0) {
      p.ell(cx, cy, 0.4, rx * (0.35 + 0.75 * rise), ry * (0.35 + 0.75 * rise), 1.6 + 2 * rise, "#5a4030", { mat: { name: "earth", a: 0.8 }, ol: "rgba(40,28,16,.6)", db: -40 });
      const nr = 6 + Math.round(n / 16);
      for (let i = 0; i < nr; i++) {
        const a = i / nr * TAU + R() * 0.5, L = (0.55 + 0.35 * R()) * cl01(g / 0.3) * (1 - gone * 0.6), bend = (R() - 0.5) * 0.8;
        if (L < 0.05) continue;
        const pts = [0, 0.33, 0.66, 1].map((u) => { const b = a + bend * u; return [cx + Math.cos(b) * rx * 1.25 * u * L, cy + Math.sin(b) * ry * 1.25 * u * L, 0.6]; });
        p.chain(pts, Math.max(1, n * 0.02), 0.4, i % 2 ? "#8a6a48" : "#a08058", { ol: "rgba(30,20,10,.7)", db: -30 });
        const e = pts[3]; p.ell(e[0], e[1], 0.9, 1, 0.8, 0.6, "#d8ffb0", { emit: true, ol: false, db: -29 });
      }
    }
    // the seed the Sprig gave itself to: a glowing nut cracked open by a sprout (seen until the weave closes)
    if (rise < 0.7 && g < SPLIT) {
      const s = Math.max(1.6, n * 0.035);
      p.ell(cx, cy, s * 0.9, s * 1.1, s, s * 0.9, "#8a6038", { spec: true, ol: "rgba(40,24,10,.8)" });
      p.ell(cx, cy + s * 0.2, s * 1.3, s * 0.5, s * 0.4, s * 0.5, seam, { emit: true, ol: false });
      gchain(p, [[cx, cy, s * 1.6], [cx + s * 0.4, cy, s * 3], [cx - s * 0.2, cy, s * 4.2]], 0.5, 0.3, "#6a9a3a", { ol: false }, cl01(g / 0.1));
    }
    if (rise <= 0.02) return;
    // the seed's light inside, showing between the vines (additive, so the back of the weave shows through it)
    const hh = H * rise;
    p.at(cx, cy, hh * 0.42, (c) => {
      c.globalCompositeOperation = "lighter";
      const r = Math.max(rx, hh * C) * 0.95, gr = c.createRadialGradient(0, 0, 1, 0, 0, r);
      gr.addColorStop(0, rgba("#f4ffe0", 0.8 * (1 - gone))); gr.addColorStop(0.35, rgba(seam, 0.55 * (1 - gone))); gr.addColorStop(1, rgba(col, 0));
      c.fillStyle = gr; c.beginPath(); c.ellipse(0, 0, rx * 0.95, Math.max(hh * C, ry * S) * 0.62, 0, 0, TAU); c.fill();
    });
    // the weave: two families of vines spiralling up over a dome, crossing; the front ones peel open first, flopping
    // outward and sinking back into the ground
    const N = 6 + Math.round(n / 32), rv = Math.max(1, n * 0.017);
    for (const f of [1, -1]) for (let i = 0; i < N; i++) {
      const a0 = (i + (f > 0 ? 0 : 0.5)) / N * TAU, front = (Math.sin(a0) + 1) / 2;
      const oi = ez(cl01(open * 1.7 - (1 - front) * 0.7)), etop = (Math.PI / 2 - 0.12) * (1 - oi * 0.9);
      if (etop < 0.08) continue;
      const pts = [];
      for (let k = 0; k <= 7; k++) {
        const e = k / 7 * etop, a = a0 + f * e * 1.15, ce = Math.pow(Math.cos(e), 0.8), spread = 1 + oi * 0.7;
        pts.push([cx + Math.cos(a) * rx * ce * spread, cy + Math.sin(a) * ry * ce * spread, hh * Math.sin(e) * (1 - oi * 0.75) + 0.4]);
      }
      p.chain(pts, rv * 1.25, rv * 0.55, f > 0 ? (i % 2 ? "#7a5a3a" : "#6a4c30") : (i % 3 ? "#5a7a30" : "#6a8a3a"), { ol: "rgba(24,18,10,.85)", mat: f > 0 ? { name: "bark", a: 0.4 } : null });
      // leaves along the vine and a seam-light where it crosses the other family
      for (let k = 1; k < 7; k += 2) { const q = pts[k]; p.ell(q[0] + Math.cos(a0 + k) * 1.2, q[1] + 1, q[2] + 0.6, rv * 1.3, rv * 0.7, rv * 0.35, k % 4 === 1 ? "#6a9a3a" : "#4e7a2c", { ol: "rgba(20,36,10,.7)", lw: 0.3 }); }
      if (f > 0 && oi < 0.6) for (const k of [2, 4]) { const q = pts[k]; p.ell(q[0], q[1] + 0.5, q[2], rv * 0.7, rv * 0.6, rv * 0.6, seam, { emit: true, ol: false, db: 2 }); }
    }
  }
  // the live part of growing: motes drawn in toward the seed and rising from the weave, the seams pulsing
  function consLive(p, st, F) {
    const { cx, cy, rx, ry, H } = formDims(st, F), t = st.t, g = st.p, col = st.col, rise = ez(cl01((g - 0.04) / 0.42));
    p.sort = false;
    const seam = OB.hex(OB.mix(col, "#e8ffd0", 0.38)), R = rng(5);
    for (let i = 0; i < 7; i++) {                                       // motes of the Bloom drawn in to the seed
      const ph = (t * 0.45 + R()) % 1, a = R() * TAU, d = 1 - ph;
      p.glow(cx + Math.cos(a) * rx * 1.6 * d, cy + Math.sin(a) * ry * 1.6 * d, 2 + H * rise * 0.4 * ph, 2.4, i % 2 ? "#c8ffb0" : seam, 0.7 * Math.sin(ph * Math.PI));
    }
    motes(p, t, 6, cx - rx, cx + rx, cy - ry * 0.4, cy + ry * 0.6, H * rise * 0.6, 34, ["#d8ffc0", seam, "#fff4c0"], 11);
    p.glow(cx, cy, Math.max(3, H * rise * 0.45), Math.max(10, rx * 0.8), seam, (0.18 + 0.1 * Math.sin(t * 2.6)) * (1 - cl01((g - SPLIT) / 0.4)));
    // its light at dusk and night (the view calls no lights() while a building grows): the seam glow, fading as it opens
    if (p.light) p.light(cx, cy, Math.max(3, H * rise * 0.45), rx * 2, seam, 0.55 * (1 - 0.6 * cl01((g - SPLIT) / 0.4)), { night: false });
  }
  // the short flourish when a building has grown: a ring of light running out over the plot, a burst of motes
  const grownAt = new Map(), growing = new Set();
  function flourish(p, st) {
    const id = st.e && st.e.id; if (id == null) return;
    const now = performance.now() / 1000;                              // (real time: a still picture never replays it)
    if (growing.has(id)) { growing.delete(id); grownAt.set(id, now); }
    const t0 = grownAt.get(id); if (t0 == null) return;
    const u = (now - t0) / 1.6; if (u > 1 || u < 0) { grownAt.delete(id); return; }
    const { cx, cy, rx, ry, H } = formDims(st), seam = OB.hex(OB.mix(st.col, "#e8ffd0", 0.4)), e = 1 - (1 - u) ** 2;
    p.at(cx, cy, 0.5, (c) => { c.globalCompositeOperation = "lighter"; c.strokeStyle = rgba(seam, 0.8 * (1 - u)); c.lineWidth = 2.5 * (1 - u) + 0.5; c.beginPath(); c.ellipse(0, 0, rx * (0.3 + 1.2 * e), ry * S * (0.3 + 1.2 * e), 0, 0, TAU); c.stroke(); });
    const R = rng(id * 7 + 1);
    for (let i = 0; i < 16; i++) { const a = R() * TAU, d = (0.3 + R() * 0.9) * e, z = H * (0.2 + R() * 0.6) + e * 20 * R(); p.glow(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, z, 2.6, i % 3 ? seam : "#fff4c0", 0.9 * (1 - u)); }
    p.glow(cx, cy, H * 0.4, rx * 1.1, seam, 0.35 * (1 - u));
  }
  // Damage, baked by health bucket (st.dmg 0..4) into each building's own parts: wilt() for its leaves (browning,
  // thinning, then bare dead branches in patches), cracks() for its bark (split, sap bleeding light), banners torn,
  // lantern glass and crystals cracked, pods torn open, litter() of fallen branches and leaves on the ground; glows
  // dim and gutter (lights, live). hurtLive adds a few falling leaves, and embers and smoke only at the worst.
  const dmgOf = (st) => (st && st.dmg) || 0;
  const wiltOf = (st) => [0, 0.18, 0.4, 0.62, 0.85][dmgOf(st)];
  // split bark on a vcyl wall (call from its decor in both passes): jagged dark splits at the given [angle, z, len],
  // from the first `n` of them, amber sap bleeding from each and glowing in the light pass
  // bark fissures on a vcyl wall (call in its first decor pass): n deep twisting splits from up to z0max, up to Lmax
  // long, with pale ridges beside them; skip(a, z0) leaves room for a door or a window
  function fissures(at, seed, n, z0max, Lmax, skip) {
    const Rf = rng(seed);
    for (let i = 0; i < n; i++) {
      const a = -1.55 + (i / n) * 3.1 + (Rf() - 0.5) * 0.06, z0 = 2 + Rf() * z0max, L = Lmax * (0.4 + Rf() * 0.6), w = 0.9 + Rf() * 1.2;
      if (skip && skip(a, z0)) continue;
      at(a, z0 + L, (c) => { c.lineCap = "round"; c.strokeStyle = "rgba(26,14,6,.7)"; c.lineWidth = w; c.beginPath(); c.moveTo(0, L); c.bezierCurveTo(2, L * 0.7, -2, L * 0.4, 1.2, 0); c.stroke();
        c.strokeStyle = "rgba(230,200,150,.4)"; c.lineWidth = 0.5; c.beginPath(); c.moveTo(-w - 0.4, L - 1); c.bezierCurveTo(1.6 - w, L * 0.7, -2.4 - w, L * 0.4, 0.6 - w, 1); c.stroke(); });
    }
  }
  function cracks(ctx, at, pass, spots, n, sap) {
    for (let i = 0; i < Math.min(n, spots.length); i++) {
      const [a, z, len] = spots[i], R = rng(i * 13 + 5), pts = [[0, 0]];
      for (let k = 1; k <= 5; k++) pts.push([(R() - 0.5) * 3.2, k / 5 * len]);
      at(a, z, (c) => {
        if (!pass) {
          c.strokeStyle = "rgba(20,12,6,.95)"; c.lineWidth = 1.6; c.lineJoin = "miter"; c.beginPath(); pts.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
          c.strokeStyle = "rgba(200,170,130,.5)"; c.lineWidth = 0.4; c.beginPath(); pts.forEach(([x, y], k) => k ? c.lineTo(x - 0.9, y) : c.moveTo(x - 0.9, y)); c.stroke();
          return;
        }
        c.save(); c.globalCompositeOperation = "lighter";
        c.strokeStyle = rgba(sap || "#ffb040", 0.75); c.lineWidth = 0.7; c.beginPath(); pts.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
        const [ex, ey] = pts[5]; c.fillStyle = rgba(sap || "#ffb040", 0.6); c.beginPath(); c.moveTo(ex - 0.6, ey); c.quadraticCurveTo(ex, ey + 5, ex + 0.6, ey); c.fill();
        c.beginPath(); c.ellipse(ex, ey + 5.2, 0.8, 1.1, 0, 0, TAU); c.fill();
        c.restore();
      });
    }
  }
  // fallen branches and leaf litter on the ground round (x, y), rx by ry, more with damage (pal: leaf colours)
  function litter(p, x, y, rx, ry, dmg, seed, pal, o) {
    if (!dmg) return;
    o = o || {};
    const R = rng(seed || 3), nl = dmg * 9, BR = ["#8a6a2a", "#6a5424", "#a07a34", "#5a4a20"];
    p.at(x, y, 0.3, (c) => {
      for (let i = 0; i < nl; i++) {
        const a = R() * TAU, d = Math.sqrt(R()), px = Math.cos(a) * rx * d, py = Math.sin(a) * ry * d * S;
        c.fillStyle = R() < 0.35 && pal ? pal[2 + (i % 2)] : BR[i % 4]; c.save(); c.translate(px, py); c.rotate(R() * 3); c.beginPath(); c.ellipse(0, 0, 1.4, 0.7, 0, 0, TAU); c.fill(); c.restore();
      }
      if (o.petals) for (let i = 0; i < dmg * 4; i++) { const a = R() * TAU, d = Math.sqrt(R()); c.fillStyle = o.petals[i % o.petals.length]; c.beginPath(); c.ellipse(Math.cos(a) * rx * d, Math.sin(a) * ry * d * S, 1, 0.6, R() * 3, 0, TAU); c.fill(); }
    }, { db: -1e4 });
    const nb = dmg >= 2 ? dmg - 1 : 0, bark = o.bark || "#6a4c34";
    for (let i = 0; i < nb; i++) {
      const a = R() * TAU, d = 0.4 + R() * 0.5, bx = x + Math.cos(a) * rx * d, by = y + Math.sin(a) * ry * d, b = R() * TAU, L = 9 + R() * 7;
      const e = [bx + Math.cos(b) * L, by + Math.sin(b) * L * 0.7, 0.9];
      p.chain([[bx, by, 1.2], [(bx + e[0]) / 2, (by + e[1]) / 2, 1.5], e], 1.5, 0.6, bark, { ol: "rgba(30,20,10,.8)" });
      for (const s of [0.4, 0.7]) { const q = [bx + (e[0] - bx) * s, by + (e[1] - by) * s, 1.2]; p.chain([q, [q[0] + Math.cos(b + 1) * 4, q[1] + Math.sin(b + 1) * 3, 2.5]], 0.6, 0.25, bark, { ol: false }); }
      for (let k = 0; k < 3; k++) p.ell(e[0] + (R() - 0.5) * 5, e[1] + (R() - 0.5) * 4, 1.6, 2.2, 1.6, 1, BR[k], { ol: false });
    }
  }
  // the live side of damage: a leaf drifting down now and then from the spots given (st.dmg >= 2), a sap drip glint
  // (3+), embers in split wood and a thread of smoke at the worst (4)
  function hurtLive(p, st, spots) {
    const d = dmgOf(st), t = st.t;
    if (d < 2 || !spots) return;
    for (const [i, [x, y, z]] of spots.entries()) {
      for (let j = 0; j < d - 1; j++) {
        const ph = (t * 0.3 + i * 0.37 + j * 0.45) % 1, fx = x + Math.sin(t * 2 + i + j * 3) * 4 + ph * 6, fz = z - ph * Math.min(z, 34);
        p.at(fx, y + j * 3, fz, (c) => { c.globalAlpha = Math.sin(ph * Math.PI); c.fillStyle = j % 2 ? "#8a6a2a" : "#a07a34"; c.rotate(t * 3 + i); c.beginPath(); c.ellipse(0, 0, 1.6, 0.8, 0, 0, TAU); c.fill(); });
      }
      if (d >= 4 && i < 2) {
        const f = 0.5 + 0.5 * Math.sin(t * 9 + i * 2.3) * Math.sin(t * 5.1 + i);
        p.glow(x, y, z * 0.5, 4 + 2 * f, "#ff7a2a", 0.35 + 0.3 * f); p.glow(x, y, z * 0.5, 1.4, "#ffd080", 0.6 * f);
        if (i === 0) p.puffs(x, y, z * 0.5, t, 2, { rise: 26, size: 2, dark: true, rate: 0.3, drift: 6 });
      }
    }
  }
  const hurt = hurtLive;
  // Lights for the lighting system (def.lights(st), README "Lights"): L() builds one; dim() takes them down with
  // damage, the worst buckets guttering
  const L = (x, y, z, r, col, a, night, cone) => ({ x, y, z, r, col, a, night: !!night, cone });
  function dim(st, ls) {
    const d = dmgOf(st), t = st.t || 0;
    if (!d) return ls;
    return ls.map((l, i) => { const fl = d >= 3 ? 0.6 + 0.4 * Math.max(0, Math.sin(t * (7 + i) + i * 2) * Math.sin(t * 3.1 + i)) : 1; return Object.assign({}, l, { a: l.a * (1 - d * 0.13) * fl }); });
  }
  // the yard's gems as lights (magical: they always glow)
  function yardLights(st, o) { return yardGems(st, o).map(([x, y, h]) => L(x, y, h * 1.05, 14 + h * 2, st.col, 0.32)); }
  // Register a Court building: its consBody (the growth form over the body's growing parts), cons (live motes),
  // the flourish and live damage over its own live overlay, its lights (dimmed by damage; the cocoon's light while
  // it grows). F: where the cocoon stands (formDims). def.keep: the object whose lists the body fills for its live
  // overlay (the lanterns', pods' and windows' points): they are kept per damage bucket (and variant) from finished
  // bakes only, so a building growing (a construction step baked) or one damaged elsewhere never takes the glows
  // off the others of its kind.
  // Over the last construction steps (from FADE_IN) the building's own live overlay and lights fade in over the
  // grown body, so nothing pops in at once when it is finished.
  const FADE_IN = 0.8;
  function court(kind, def, F) {
    const body = def.body, live = def.live, lights = def.lights, keep = def.keep;
    const snaps = new Map();
    const snap = () => { const o = {}; for (const k in keep) if (Array.isArray(keep[k])) o[k] = keep[k]; return o; };
    const vOf = (st) => def.variant && st.e ? String(def.variant(st.e)) : (st.v || "");
    const keyOf = (st) => dmgOf(st) + "|" + vOf(st);
    // the lists for this state: from its finished bake, else drawn once with a pen that only records (never painted)
    function useState(st) {
      if (!keep) return;
      const key = keyOf(st);
      let o = snaps.get(key);
      if (!o) {
        const saved = snap();
        try { body(new OB.Pen(null, 1, 0, 0, "lit"), Object.assign({}, st, { stage: "done", p: 1, shadow: false, v: vOf(st) })); } catch (err) { /* (the lists stay as they were) */ }
        o = snap(); snaps.set(key, o); Object.assign(keep, saved);
      }
      Object.assign(keep, o);
    }
    def.body = (p, st) => { body(p, st); if (keep && !st.shadow) snaps.set(keyOf(st), snap()); };
    def.consBody = (p, st) => {
      const saved = keep && snap();
      body(p, st);
      if (keep) Object.assign(keep, saved);
      // a turret (drawn apart from the body once built) grows on top late in the second half
      const tu = def.turret, k = tu ? grower(st).k(0.7, 0.98) : 0;
      if (k > 0.03) { p.push(); p.tr(tu.at[0], tu.at[1], tu.at[2]); p.sc(0.3 + 0.7 * k); tu.draw(p, { pose: "idle", i: 0, f: 0, n: 1, col: st.col, dir: 0, yaw: 0, grow: k }); p.pop(); }
      cocoon(p, st, F);
    };
    def.cons = (p, st) => {
      if (st.e && st.e.id != null) growing.add(st.e.id);
      consLive(p, st, F);
      const q = st.pq == null ? st.p : st.pq, f = ez(cl01((q - FADE_IN) / (1 - FADE_IN)));
      if (f < 0.02) return;
      const s2 = Object.assign({}, st, { stage: "done", p: 1 });
      useState(s2);
      // (its glows and puffs through a pen whose 2D drawings are faded; a turret's overlay waits for the turret)
      if (live && !def.turret) {
        const w = Object.create(p);
        w.at = (x, y, z, fn, o) => p.at.call(w, x, y, z, (c) => { c.globalAlpha *= f; fn(c); }, o);
        try { live(w, s2); } catch (err) { /* (drawn once finished) */ }
      }
      if (lights && p.light) for (const l of dim(s2, lights(s2))) if (l) p.light(l.x, l.y, l.z, l.r, l.col, (l.a == null ? 1 : l.a) * f, { night: l.night, cone: l.cone, glow: l.glow });
    };
    def.live = (p, st) => { useState(st); if (live) live(p, st); p.sort = false; flourish(p, st); };
    def.lights = (st) => { useState(st); return dim(st, lights ? lights(st) : yardLights(st)); };
    def.dmgArt = true;                                                  // (its art draws its own damage: no soot overlay)
    OB.building(kind, def);
  }

  // ================================================================ Heart Grove (4x4)
  // The Court's seat: an ancient tree hall. A massive trunk of stems fused and twisted together stands on great
  // buttress roots; a tall pointed hollow opens in its front between braided root-pillars, warm light inside, the
  // owner's drapes pulled back and a crystal in the owner's tint for a keystone, worn stone steps rising to it. Above,
  // a gallery of living wood is grown round the trunk (a twig railing, the owner's banners, lanterns, root brackets),
  // lit round windows over it, and a root bridge runs down to each of two leaf-thatched huts nestled in the roots.
  // Thick boughs spread into a layered crown (a high back tier, middle masses, low side shelves with the limbs
  // showing between them), blossoms in the owner's colour, wisteria and glowing pods in the owner's colour hanging
  // under it, fairy lights inside it; a glowing spring in a ring of stones before the steps, on the owner's ring.
  // live: the hollow's, the spring's, the lanterns' and the pods' glow (a Sprig of light in the door while it works),
  // fairy lights twinkling, motes, the gems.
  const HG = { cx: 64, cy: 94, r0: 27, r1: 19, top: 76, gal: 48, well: [64, 154], lanterns: [], pods: [] };
  const HGR = (z) => HG.r0 + (HG.r1 - HG.r0) * z / HG.top;                           // the trunk's radius at z
  const onTrunk = (a, z, d) => { const r = HGR(z) + (d || 0); return [HG.cx + Math.sin(a) * r, HG.cy + Math.cos(a) * r, z]; };   // a = 0: the front
  const DOME = [[0, 1], [0.3, 0.95], [0.55, 0.82], [0.75, 0.62], [0.9, 0.38], [1, 0.06]];
  // a pod hanging on a cord from (x, y, z): a translucent seed-pod in the owner's colour, lit from within; torn open
  // (damage) it hangs as two split husks, dark inside. Returns its centre (for the glow).
  function pod(p, x, y, z, len, r, col, torn) {
    p.seg(x, y, z, x, y, z - len, "rgba(40,28,16,.85)", 0.35);
    const c = [x, y, z - len - r * 1.5], lt = OB.hex(OB.mix(col, "#fff4e0", 0.35));
    p.ell(x, y, z - len - 0.3, r * 0.5, r * 0.5, r * 0.35, "#5a3e24", { ol: false });
    if (torn) {
      for (const sd of [-1, 1]) { p.push(); p.tr(c[0], c[1], c[2] + r); p.ry(sd * 0.5); p.ell(sd * r * 0.55, 0, -r * 1.1, r * 0.45, r * 0.75, r * 1.3, sh(col, -0.35), { mat: { name: "fibre", a: 0.4 }, clip: [0, sd > 0 ? 0 : -9, sd > 0 ? 9 : 0] }); p.pop(); }
      p.ell(c[0], c[1] + 0.3, c[2], r * 0.35, r * 0.3, r * 0.8, "#1a0e08", { ol: false });
      return null;
    }
    p.ell(c[0], c[1], c[2], r, r, r * 1.5, col, { spec: true, mat: { name: "fibre", a: 0.2, rot: 90 } });
    p.ell(c[0] + r * 0.1, c[1] + r * 0.25, c[2] - r * 0.1, r * 0.6, r * 0.6, r * 1.05, lt, { emit: true, ol: false, db: 0.5 });
    for (const a of [-0.6, 0, 0.6]) p.seg(c[0] + Math.sin(a) * r * 0.95, c[1] + Math.cos(a) * r * 0.95, c[2] + r * 1.3, c[0] + Math.sin(a) * r * 0.95, c[1] + Math.cos(a) * r * 0.95, c[2] - r * 1.3, rgba(sh(col, -0.5), 0.55), 0.3, { db: 1 });
    return c;
  }
  function hut(p, hx, hy, col, k, dm) {
    if (k <= 0.03) return;
    const wh = 9 * Math.min(1, k * 1.6), rk = cl01(k * 1.6 - 0.6);
    vcyl(p, hx, hy, 0, wh, 15 * (0.7 + 0.3 * k), "#6a4a2c", { top: false, mat: { name: "planks", a: 0.85, rot: 90 }, ao: 0.6, decor: (ctx, at, pass) => {
      at(0, 8.6, (c) => { if (!pass) { c.fillStyle = "#2a1a0e"; c.beginPath(); c.moveTo(-3, 7); c.lineTo(-3, 1.6); c.quadraticCurveTo(0, -1.6, 3, 1.6); c.lineTo(3, 7); c.fill(); c.fillStyle = col; c.fillRect(-3.4, -0.2, 6.8, 1.1); } else if (rk > 0.9) { c.fillStyle = "rgba(255,210,120,.85)"; c.beginPath(); c.moveTo(-2.2, 7); c.lineTo(-2.2, 1.9); c.quadraticCurveTo(0, -0.6, 2.2, 1.9); c.lineTo(2.2, 7); c.fill(); } });
      for (const a of [-0.8, 0.8]) at(a, 4, (c) => { if (!pass) { c.fillStyle = "#3a2414"; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); } else if (rk > 0.9) { c.fillStyle = "rgba(255,200,110,.9)"; c.beginPath(); c.arc(0, 0, 1.4, 0, TAU); c.fill(); c.strokeStyle = "#3a2414"; c.lineWidth = 0.35; c.beginPath(); c.moveTo(-1.4, 0); c.lineTo(1.4, 0); c.moveTo(0, -1.4); c.lineTo(0, 1.4); c.stroke(); } });
    } });
    if (rk <= 0.02) return;
    const thatch = dm >= 2 ? OB.hex(OB.mix("#8aaa40", "#9a8040", dm * 0.2)) : "#8aaa40";
    leafSpire(p, hx, hy, 8.5, 16.5, 15.5 * rk, thatch, { prof: DOME, rim: "#7a5a34" });
    for (let i = 0; i < 6; i++) {                                         // woven ribs over the thatch
      const a = i / 6 * TAU + 0.3, pts = [];
      for (let q = 0; q <= 4; q++) { const e = q / 4 * Math.PI / 2; pts.push([hx + Math.cos(a) * 16.8 * Math.cos(e), hy + Math.sin(a) * 16.8 * Math.cos(e), 8.5 + 15.3 * rk * Math.sin(e)]); }
      p.chain(pts, 0.7, 0.45, "#7a5a34", { ol: "rgba(30,20,10,.6)" });
    }
    if (rk > 0.4) p.band(hx, hy, 8.5, 16.6, 16.6, 15.1 * rk, 2, 0.2, 2.4, col, { db: 0.05 });       // (flat, early, it would be a disc)
    if (rk > 0.9) { p.cap(hx, hy, 23, hx, hy, 27, 0.6, "#7a5a34"); crystal(p, hx, hy, 26.5, 5, 1.2, sh(OB.hex(OB.mix(col, "#e8f4ff", 0.35)), 0.1), { glint: false, cracked: dm >= 3 }); }
  }
  // a buttress root: a fin of bark standing out from the trunk at angle a (from the front), z0 high where it leaves
  // the bole and running L out along the ground, its crest a rounded ridge of bark
  function buttress(p, a, z0, L, col, k) {
    if (k <= 0.02) return;
    L *= 0.3 + 0.7 * k; z0 *= 0.4 + 0.6 * k;
    const crest = []; for (let i = 0; i <= 6; i++) { const u = i / 6, b = a + Math.sign(a) * 0.12 * u * u; crest.push(onTrunk(b, z0 * Math.pow(1 - u, 1.7) + 0.6 * u, -1 + L * u)); }
    const foot = onTrunk(a + Math.sign(a) * 0.12, 0, L), inner = onTrunk(a, 0, -1);
    p.poly([inner].concat(crest, [foot]), sh(col, 0.1), { back: sh(col, -0.15), mat: { name: "bark", a: 0.7, rot: 90 }, w: L + 4, h: z0 + 4, ol: "rgba(30,20,12,.85)" });
    barkChain(p, crest, 2.4, 0.9, col, {}, 1);
  }
  function heartBody(p, st) {
    const col = st.col, D = st.D, { cx, cy, r0, top, gal } = HG, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st);
    const tint = sh(OB.hex(OB.mix(col, "#f0f8ff", 0.3)), 0.05), bloom = OB.hex(OB.mix(col, "#fff0f8", 0.35));
    const kR = G.k(0, 0.3), kT = G.k(0.05, 0.45), kF = G.k(0.1, 0.5), kD = G.k(0.4, 0.6), kS = G.k(0.2, 0.5), kB = G.k(0.35, 0.65), kG = G.k(0.45, 0.7);
    const kBr = G.k(0.55, 0.75), kW = G.k(0.75, 0.95), kBn = G.k(0.7, 0.92), kL = G.k(0.8, 1);
    const [wx, wy] = HG.well;
    yard(p, st, { paint: (ctx, pass) => {
      if (pass) return;
      // the trodden ground round the roots and up to the steps, a path of stepping stones from the spring
      ctx.fillStyle = "rgba(40,28,16,.38)"; ctx.beginPath(); ctx.ellipse(cx, cy + 22, 48, 40, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(60,44,26,.3)"; ctx.beginPath(); ctx.ellipse(cx, cy + 50, 16, 26, 0, 0, TAU); ctx.fill();
    } });
    // the buttress roots: great flaring ribs down to the ground all round, smaller roots crawling between
    const R = rng(11), BARK = "#a07a52";
    for (const [a, L, z0] of [[0.68, 24, 22], [-0.68, 24, 22], [1.18, 30, 26], [-1.18, 30, 26], [1.7, 28, 24], [-1.7, 28, 24], [2.35, 22, 20], [-2.35, 22, 20]]) buttress(p, a, z0, L, BARK, kR);
    for (let i = 0; i < 7; i++) {                                         // smaller roots crawling out between
      const a = -1.95 + i / 6 * 3.9 + (R() - 0.5) * 0.2, L = 30 + R() * 12, s = R() < 0.5 ? -1 : 1;
      if (Math.abs(a) < 0.3) continue;
      barkChain(p, [onTrunk(a, 1.2, 2), onTrunk(a + s * 0.12, 0.8, L * 0.45), onTrunk(a - s * 0.04, 0.6, L * 0.75), onTrunk(a + s * 0.14, 0.4, L)], 1.9, 0.6, "#6e5034", { ol: "rgba(30,20,12,.7)" }, kR);
    }
    // the trunk: stems fused and twisting together (flutes standing out of the bark); the hollow, its glow and the
    // owner's drapes, round windows over the gallery, sap veins; split bark bleeding light with damage
    const CR = [[-0.95, 30, 14], [0.75, 52, 12], [-0.55, 62, 10], [1.25, 20, 16], [0.35, 14, 9]];
    if (kT > 0.02) vcyl(p, cx, cy, 0, top * kT, r0 * (0.6 + 0.4 * kT), "#a27852", { r1: HG.r1 * (0.6 + 0.4 * kT), top: kT < 0.97 ? "#c8a070" : false, topDecor: (c, rr) => { c.strokeStyle = "rgba(90,60,30,.6)"; c.lineWidth = 0.6; for (let k = 1; k < 5; k++) { c.beginPath(); c.arc(0, 0, rr * k / 5, 0, TAU); c.stroke(); } }, mat: { name: "bark", a: 0.85, scale: 0.8 }, ao: 0.6, decor: (ctx, at, pass) => {
      const door = (c, w, hh) => { c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w, -hh * 0.55); c.quadraticCurveTo(-w, -hh * 0.92, 0, -hh); c.quadraticCurveTo(w, -hh * 0.92, w, -hh * 0.55); c.lineTo(w, 0); c.closePath(); };
      if (!pass) {
        // bark fissures, moss at the foot on the shaded side, knots
        // deep fissures twisting up the bole with pale ridges beside them, the stems it grew from
        const Rf = rng(4);
        for (let i = 0; i < 64; i++) {
          const a = -1.55 + (i / 64) * 3.1 + (Rf() - 0.5) * 0.06, z0 = 2 + Rf() * 30, L = 16 + Rf() * 30, w = 1 + Rf() * 1.6;
          if (Math.abs(a) < 0.48 && z0 < 42) continue;
          at(a, z0, (c) => { c.lineCap = "round"; c.strokeStyle = "rgba(20,10,4,.82)"; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(2, -L * 0.3, -2, -L * 0.6, 1.2, -L); c.stroke();
            c.strokeStyle = "rgba(60,36,18,.35)"; c.lineWidth = w * 2.4; c.stroke();
            c.strokeStyle = "rgba(230,200,150,.42)"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-w - 0.4, -1); c.bezierCurveTo(1.6 - w, -L * 0.3, -2.4 - w, -L * 0.6, 0.6 - w, -L + 1); c.stroke(); });
        }
        // bark plates between the fissures: short cross-cracks, lit on their upper lip
        const Rp = rng(23);
        for (let i = 0; i < 100; i++) {
          const a = -1.5 + Rp() * 3, z = 4 + Rp() * 70, w = 2.5 + Rp() * 3;
          if (Math.abs(a) < 0.5 && z < 42) continue;
          at(a, z, (c) => { c.strokeStyle = "rgba(24,12,6,.7)"; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-w / 2, 0); c.quadraticCurveTo(0, 0.8, w / 2, 0.1); c.stroke(); c.strokeStyle = "rgba(235,205,160,.35)"; c.lineWidth = 0.45; c.beginPath(); c.moveTo(-w / 2, -0.7); c.quadraticCurveTo(0, 0.1, w / 2, -0.6); c.stroke(); });
        }
        for (const [a, z] of [[0.9, 40], [-1.2, 52], [0.55, 66]]) at(a, z, (c) => { c.fillStyle = "#4a3020"; c.beginPath(); c.ellipse(0, 0, 2.6, 3.4, 0, 0, TAU); c.fill(); c.strokeStyle = "rgba(200,170,120,.5)"; c.lineWidth = 0.5; c.beginPath(); c.ellipse(0, 0, 3.6, 4.6, 0, 0, TAU); c.stroke(); });
        for (const a of [0.7, 1.0, 1.3]) at(a, 12, (c) => { c.fillStyle = "rgba(70,100,40,.55)"; c.beginPath(); c.ellipse(0, 4, 6, 5, 0, 0, TAU); c.fill(); });
        if (kD > 0) at(0, 4, (c) => {                                      // the hollow
          c.fillStyle = "#3a2414"; door(c, 12.5, 36); c.fill();
          c.fillStyle = "#1a0c06"; door(c, 10, 33); c.fill();
        });
        for (const [a, z, r] of [[-0.36, 60, 3.2], [0.36, 60, 3.2], [0, 68, 4.2], [-1.05, 30, 2.4], [1.05, 30, 2.4]]) at(a, z, (c) => { c.fillStyle = "#3a2414"; c.beginPath(); c.arc(0, 0, r + 1.2, 0, TAU); c.fill(); c.fillStyle = "#1a0c06"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); });
        if (dm) cracks(ctx, at, 0, CR, dm + (dm > 2 ? 1 : 0));
        return;
      }
      lift(ctx, 0.24, "rgba(255,186,120,.45)");                         // (light: a stronger wash flattens the bark)
      if (kD > 0) at(0, 4, (c) => {
        c.save(); door(c, 10, 33); c.clip();
        const g = c.createLinearGradient(0, -33, 0, 0); g.addColorStop(0, "rgba(255,240,190,1)"); g.addColorStop(0.55, "rgba(255,196,100,1)"); g.addColorStop(1, "rgba(220,130,50,1)");
        c.globalAlpha = kD * (1 - dm * 0.12); c.fillStyle = g; c.fillRect(-12, -34, 24, 34);
        c.fillStyle = "rgba(140,70,20,.55)";                                // the stair winding up inside, a hanging lantern
        for (let i = 0; i < 6; i++) { const y = -3 - i * 5.2, x = Math.sin(i * 0.9) * 5; c.beginPath(); c.ellipse(x, y, 5.5, 1.2, Math.sin(i * 0.9) * 0.2, 0, TAU); c.fill(); }
        c.fillStyle = "rgba(255,255,230,.9)"; c.beginPath(); c.arc(-3, -22, 1.6, 0, TAU); c.fill();
        c.restore();
        // the owner's drapes, pulled back to either side
        for (const sd of [-1, 1]) { c.fillStyle = col; c.strokeStyle = rgba(sh(col, -0.6), 0.9); c.lineWidth = 0.5; c.beginPath(); c.moveTo(sd * 10, -30); c.quadraticCurveTo(sd * 3, -24, sd * 7.5, -14); c.quadraticCurveTo(sd * 6, -6, sd * 9, 0); c.lineTo(sd * 10.5, 0); c.lineTo(sd * 10.5, -30); c.closePath(); c.fill(); c.stroke();
          c.strokeStyle = rgba(sh(col, 0.35), 0.7); c.beginPath(); c.moveTo(sd * 9.5, -27); c.quadraticCurveTo(sd * 5, -22, sd * 8.3, -14); c.stroke(); c.fillStyle = "#e8c860"; c.fillRect(sd * 8 - 1, -15, 2, 1.4); }
      });
      if (kG > 0.5) for (const [a, z, r] of [[-0.36, 60, 3.2], [0.36, 60, 3.2], [0, 68, 4.2], [-1.05, 30, 2.4], [1.05, 30, 2.4]]) at(a, z, (c) => {
        c.fillStyle = dm >= 3 && a < 0 ? "rgba(160,90,40,.7)" : "rgba(255,206,110,.95)"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
        c.strokeStyle = "#4a2a10"; c.lineWidth = 0.5; for (let k = 0; k < 3; k++) { const b = k / 3 * Math.PI; c.beginPath(); c.moveTo(Math.cos(b) * r, Math.sin(b) * r); c.lineTo(-Math.cos(b) * r, -Math.sin(b) * r); c.stroke(); }
      });
      // sap veins climbing the bark (cyan, the Court's aether), dimmed by damage
      if (kT > 0.6) for (const [a0, ph] of [[-0.75, 0], [0.62, 1.3], [-1.25, 2.4], [1.2, 3.1]]) for (let z = 8; z < top - 4; z += 4) {
        const a = a0 + Math.sin(z * 0.12 + ph) * 0.12;
        at(a, z, (c) => { c.strokeStyle = `rgba(140,255,230,${0.5 - dm * 0.08})`; c.lineWidth = 0.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(z * 0.12 + ph) * 1.2, -4); c.stroke(); });
      }
      if (dm) cracks(ctx, at, 1, CR, dm + (dm > 2 ? 1 : 0));
    } });
    // the fused stems: flutes twisting up the trunk, framing the hollow
    for (const [a, r] of [[1.08, 2.6], [-1.08, 2.6], [1.5, 2.8], [-1.5, 2.8], [0.68, 1.9], [-0.7, 1.9], [0.86, 1.5], [-0.9, 1.6], [1.3, 1.8], [-1.28, 1.8]]) {
      const pts = []; for (let i = 0; i <= 5; i++) { const z = 8 + i / 5 * (gal - 10), b = a + Math.sin(i * 0.9 + a * 4) * 0.06 + i * 0.03 * Math.sign(a); pts.push(onTrunk(b, z, -r * 0.7)); }
      barkChain(p, pts, r * 1.3, r * 0.9, "#86643f", { ol: "rgba(30,20,10,.7)" }, kF * (kT > 0.9 ? 1 : kT));
    }
    // burls swelling out of the bole, rough with bark
    if (kT > 0.8) for (const [a, z, rr] of [[-0.95, 24, 4.2], [1.18, 38, 3.6], [-1.35, 44, 3.2], [0.72, 16, 3]]) { const q = onTrunk(a, z, -0.5); p.ell(q[0], q[1], q[2], rr, rr * 0.8, rr * 1.15, "#8a6440", { mat: { name: "bark", a: 0.8 }, ol: "rgba(30,20,12,.8)", lw: 0.4 }); }
    // the hollow's frame: braided root-pillars up its sides into a pointed arch, the keystone crystal
    if (kD > 0.05) {
      const arch = []; for (let i = 0; i <= 8; i++) { const u = i / 8, w = 12.5 * (u < 0.5 ? 1 : Math.cos((u - 0.5) * Math.PI * 0.95)), z = 4 + u * 33; arch.push([w, z]); }
      for (const sd of [-1, 1]) {
        const pts = arch.map(([w, z]) => onTrunk(sd * w / HGR(z), z, 1.6));
        barkChain(p, pts, 2.8, 1.8, "#7e5c3c", {}, kD);
        gchain(p, pts.map(([x, y, z], i) => [x + Math.sin(i * 1.7) * 1.2 * sd, y + 0.9, z + 0.6]), 1.6, 0.9, "#7a5a3a", { ol: "rgba(30,20,12,.8)" }, kD);
      }
      if (kL > 0.05) { const [x, y] = onTrunk(0, 38, 2.5); crystal(p, x, y, 35.5, 8 * kL, 2.4, tint, { a0: 0.4, cracked: dm >= 3 }); }
    }
    // the steps up to the hollow: worn stone, moss in the joints
    if (kS > 0.02) for (const [i, [y, z, r]] of [[121, 5.2, 11], [126, 3.5, 13], [131, 1.8, 15]].entries()) vcyl(p, cx, y, 0, z * kS, r, i % 2 ? "#6e685c" : "#787266", { top: i % 2 ? "#4a463e" : "#524c42", mat: { name: "fieldstone", a: 0.8 }, topDecor: (ctx, rr) => { ctx.strokeStyle = "rgba(30,26,20,.55)"; ctx.lineWidth = 0.6; for (const a of [0.6, 1.4, 2.2]) { ctx.beginPath(); ctx.moveTo(Math.cos(a) * rr * 0.4, Math.sin(a) * rr * 0.4); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); ctx.stroke(); } ctx.fillStyle = "rgba(80,110,50,.5)"; ctx.beginPath(); ctx.arc(-rr * 0.6, rr * 0.3, 1.6, 0, TAU); ctx.fill(); } });
    // boughs from the trunk's crown out under every mass of the canopy
    const M = [   // x, y, z, rx, ry: the high back tier, the middle masses, the low side shelves, the front mass
      [64, 50, 76, 46, 22], [24, 66, 82, 25, 16], [104, 66, 82, 25, 16], [36, 88, 74, 22, 14], [92, 88, 74, 22, 14], [14, 102, 54, 16, 10], [114, 102, 54, 16, 10], [64, 98, 76, 26, 14]];
    const crown = M.map(([x, y, z, rx, ry], i) => [x, y, Math.min(z, zMax(y, ry) - 1), rx, ry, i]);
    // the limbs: the trunk forks into great limbs that curve out under the masses (mostly hidden by them)
    for (const [x, y, z, , , i] of crown) {
      if (i === 0 || i === 3 || i === 4 || i === 7) continue;
      const s = Math.sign(x - cx), from = onTrunk(s * 0.9, i > 4 ? 44 : 62, -4), mid = [cx + (x - cx) * 0.5, (cy + y) / 2 + 2, (from[2] + z) / 2 + (i > 4 ? 6 : 2)];
      barkChain(p, [from, mid, [x - s * 4, y + 4, z - 6]], i > 4 ? 4.4 : 5.6, 1.8, "#6e5034", {}, kB);
      if (i > 4 && kB > 0.5) gchain(p, [mid, [mid[0] + s * 8, mid[1] + 8, mid[2] - 6], [x + s * 6, y + 10, z - 10]], 2, 0.7, "#6e5034", { ol: "rgba(30,20,12,.8)" }, kB);
    }
    // the gallery round the trunk: a deck of living wood on root brackets, a twig railing, banners and lanterns
    const g0 = Math.PI / 2 - 1.2, g1 = Math.PI / 2 + 1.2, rin = HGR(gal) - 1, rout = rin + 9;
    if (kG > 0.02) {
      const arc = (r, z, n) => Array.from({ length: n + 1 }, (_, i) => { const a = g0 + (g1 - g0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]; });
      const ro = rin + 9 * kG, outer = arc(ro, gal, 14), inner = arc(rin, gal, 14).reverse();
      p.poly(outer.concat(inner), "#8a6440", { mat: { name: "planks", a: 0.7, rot: 0 }, ol: "rgba(30,20,10,.8)" });
      for (let i = 0; i < 14; i++) { const a = outer[i], b = outer[i + 1]; p.poly([a, b, [b[0], b[1], gal - 2.6], [a[0], a[1], gal - 2.6]], "#6a4a2c", { cull: true, mat: { name: "bark", a: 0.5 }, ol: "rgba(30,20,10,.7)" }); }
      for (const a of [g0 + 0.25, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, g1 - 0.25]) gchain(p, [[cx + Math.cos(a) * (rin - 2), cy + Math.sin(a) * (rin - 2), gal - 10], [cx + Math.cos(a) * (rin + 3), cy + Math.sin(a) * (rin + 3), gal - 5.5], [cx + Math.cos(a) * (ro - 1.5), cy + Math.sin(a) * (ro - 1.5), gal - 2]], 2.4, 1.4, "#6e5034", { ol: "rgba(30,20,12,.8)" }, kG);
      if (kG > 0.6) {
        const rail = arc(ro - 0.6, gal + 6, 14), broke = dm >= 3 ? [5, 6] : [];
        for (let i = 0; i <= 14; i += 2) if (!broke.includes(i)) p.cap(rail[i][0], rail[i][1], gal, rail[i][0], rail[i][1], gal + 6.4, 0.55, "#7a5a34");
        for (let i = 0; i < 14; i++) { if (broke.includes(i) || broke.includes(i + 1)) continue; const a = rail[i], b = rail[i + 1]; p.cap(a[0], a[1], a[2] + Math.sin(i * 2.1) * 0.4, b[0], b[1], b[2] + Math.sin(i * 2.1 + 2.1) * 0.4, 0.5, "#8a6a40", { ol: "rgba(30,20,10,.7)" }); }
        if (dm >= 3) { const a = rail[4]; p.cap(a[0], a[1], a[2], a[0] + 2, a[1] + 5, gal - 6, 0.5, "#8a6a40"); }
        // banners in the owner's colour from the rail, seed-lanterns from the deck's edge
        for (const [i, w, hh] of [[3, 7, 22], [11, 7, 22], [1, 5.5, 15], [13, 5.5, 15]]) { const a = outer[i], ang = Math.atan2(a[1] - cy, a[0] - cx) - Math.PI / 2; banner(p, a[0] + Math.cos(ang + Math.PI / 2) * 0.8, a[1] + Math.sin(ang + Math.PI / 2) * 0.8, gal + 5, w, hh, col, { yaw: ang * 0.8, rod: "#6a4c34", g: kBn, torn: dm >= 2 ? [0, 0, 0.35, 0.6, 0.9][dm] * (i % 2 ? 1 : 0.7) : 0 }); }
      }
    }
    HG.lanterns = [];
    if (kL > 0.3) for (const [k, i] of [[0, 5], [1, 9], [2, 7]]) { const a = g0 + (g1 - g0) * i / 14, x = cx + Math.cos(a) * (rin + 8), y = cy + Math.sin(a) * (rin + 8); HG.lanterns.push(lantern(p, x, y, gal - 2.6, 4 + k, "#ffd88a", dm >= 3 && k === 1 || dm >= 4)); }
    // huts in the roots and the root bridges down to them from the gallery
    hut(p, 20, 134, col, G.k(0.25, 0.65), dm); hut(p, 108, 134, col, G.k(0.3, 0.7), dm);
    // the canopy: masses from the back forward, wilting with damage; blossoms in the owner's colour, fairy lights
    const GPAL = ["#13230b", "#2a4418", "#426a26", "#6a9a38", "#a2c85a"];
    for (const [x, y, z, rx, ry, i] of crown) leafMass(p, x, y, z, rx, ry, GPAL, i * 37 + 5, { grow: G.k(0.5 + i * 0.03, 0.82 + i * 0.02), wilt, flowers: [bloom, "#f4e8fa", bloom, "#fff6d0"], fsz: 0.85, lights: ["#fff0b0", "#c8ffd8"] });
    // wisteria and pods in the owner's colour hanging from under the crown
    const RW = rng(17);
    // (racemes: a thread of stalk with florets tapering down it, in three soft tints, so they read as blossom, not
    // as sticks)
    const WIS = wilt > 0.3 ? ["#7a6080", "#8a7090", "#9a84a0"] : ["#8a68c8", "#a888e0", "#cab0f4"];
    if (kW > 0.02) for (let i = 0; i < 44; i++) {
      const [x0, y0, z0, rx0, ry0] = crown[[1, 2, 4, 5, 6, 7][i % 6]], a = Math.PI * (0.12 + RW() * 0.76), x = x0 + Math.cos(a) * rx0 * 0.72, y = y0 + Math.sin(a) * ry0 * 0.9 + 4, z = z0 - ry0 * 0.55, len = (8 + RW() * 10) * kW * (1 - wilt * 0.5), sw = (RW() - 0.5) * 1.4;
      if (dm >= 3 && i % 3 === 0) continue;
      p.seg(x, y, z, x + sw, y, z - len, "rgba(70,50,60,.8)", 0.25);
      const nF = Math.max(2, Math.round(len / 1.7));
      for (let k = 0; k < nF; k++) { const u = (k + 0.5) / nF, rf = 0.9 * (1 - u * 0.6); p.ell(x + sw * u + (k % 2 ? 0.35 : -0.35), y + 0.2, z - len * u, rf, rf * 0.8, rf * 0.9, WIS[(k + i) % 3], { ol: k === 0 ? "rgba(60,40,90,.45)" : false, db: 0.1 * k }); }
    }
    HG.pods = [];
    if (kL > 0.3) for (const [i, [x, y, z, l]] of [[20, 106, 50, 6], [108, 106, 50, 7], [34, 96, 64, 9], [94, 96, 64, 8], [50, 100, 74, 12], [78, 100, 74, 11]].entries()) {
      const c = pod(p, x, y, z, l, 2.2 * kL, col, dm >= 2 && i === 1 || dm >= 3 && i % 2 === 0 || dm >= 4);
      if (c) HG.pods.push(c);
    }
    // the spring before the steps: a pool of glowing water in a ring of stones, reeds, lilies
    if (kS > 0.02) {
      vcyl(p, wx, wy, 0, 3 * kS, 11, "#a4a29a", { top: "#4ab8d8", mat: { name: "fieldstone", a: 0.8 }, topDecor: (ctx, r) => {
        ctx.fillStyle = "#8a8a84"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
        const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r - 2); g.addColorStop(0, dm >= 3 ? "#7ab0c0" : "#d8f8ff"); g.addColorStop(0.5, dm >= 3 ? "#3a7890" : "#5ac8e8"); g.addColorStop(1, "#1a4a6a");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r - 2.4, 0, TAU); ctx.fill();
        ctx.fillStyle = "#4a8a3a"; for (const [x, y] of [[-4, 3], [3, -4]]) { ctx.beginPath(); ctx.arc(x, y, 1.4, 0.4, TAU - 0.4); ctx.fill(); }
        ctx.fillStyle = "#f8d0f0"; ctx.beginPath(); ctx.arc(-4, 2.4, 0.7, 0, TAU); ctx.fill();
      } });
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.2; p.ell(wx + Math.cos(a) * 12.5, wy + Math.sin(a) * 12.5, 1.2, 2.4, 2, 1.6 * kS, i % 3 ? "#9a988e" : "#8a887e", { mat: { name: "fieldstone", a: 0.6 } }); }
      if (kS > 0.6) for (const [x, sd] of [[wx - 13, -1], [wx + 14, 1]]) for (let k = 0; k < 4; k++) p.cap(x + k * sd * 0.8, wy - 4 + k, 0, x + k * sd * 1.4 + sd, wy - 5 + k, 7 + k * 1.5, 0.35, k % 2 ? "#6a8a3a" : "#8aa848", { r1: 0.1, ol: false });
    }
    litter(p, cx, cy + 34, 52, 34, dm, 9, GPAL, { petals: [bloom, "#c0a0f0"] });
  }
  function heartLive(p, st) {
    const t = st.t, { cx } = HG, dm = dmgOf(st), fl = dm >= 3 ? 0.55 + 0.45 * Math.max(0, Math.sin(t * 9) * Math.sin(t * 3.7)) : 1;
    p.sort = false;
    yardLive(p, st);
    const [dx, dy, dz] = onTrunk(0, 20, 3);
    p.glow(dx, dy, dz, 30, "#ffd890", (0.32 + (st.work ? 0.2 : 0) + 0.05 * Math.sin(t * 1.7)) * fl * (1 - dm * 0.1));
    p.glow(HG.well[0], HG.well[1], 4, 20 * (0.9 + 0.1 * Math.sin(t * 2)), "#80e0ff", 0.4 * (1 - dm * 0.12));
    if (st.work) {                                                     // a Sprig of light taking shape in the hollow
      const k = 0.5 + 0.5 * Math.sin(t * 2.4);
      p.glow(dx, dy, 12, 6 + k * 2, "#f0fff0", 0.55); p.glow(dx, dy, 20, 3.5, "#ffffff", 0.5 * k);
    }
    const r3 = rng(5);
    for (let i = 0; i < 10 - dm * 2; i++) {                           // fairy lights twinkling in the crown
      const a = r3() * TAU, d = 16 + r3() * 44, x = cx + Math.cos(a) * d * 1.15, y = 70 + Math.sin(a) * d * 0.5, z = 62 + r3() * 26, ph = r3() * TAU;
      const tw = 0.5 + 0.5 * Math.sin(t * 2.5 + ph);
      p.glow(x, y + 14, z, 2.6 + tw * 2, i % 3 ? "#fff0b0" : "#c0ffd8", (0.45 + tw * 0.4) * fl);
    }
    for (const [i, [x, y, z]] of HG.lanterns.entries()) p.glow(x, y, z, 6, "#ffcf70", (0.5 + 0.15 * Math.sin(t * 2.2 + i)) * fl);
    for (const [i, [x, y, z]] of HG.pods.entries()) p.glow(x, y, z, 6.5, st.col, (0.45 + 0.15 * Math.sin(t * 1.6 + i * 1.7)) * fl);
    motes(p, t, 6, cx - 40, cx + 40, 90, st.D - 24, 8, 60, ["#c8ffb8", "#fff0b0", st.col], 3);
    hurt(p, st, [[cx - 40, 98, 70], [cx + 30, 104, 72], [cx, 116, 40], [20, 128, 18]]);
  }
  function heartLights(st) {
    const [dx, dy] = onTrunk(0, 18, 4);
    return yardLights(st).concat([
      L(dx, dy, 18, 64, "#ffc070", 0.9, true),                                                  // the hollow's hearth-light
      L(HG.cx, HG.cy + 26, 60, 40, "#ffd080", 0.55, true),                                      // the gallery's windows and lanterns
      L(HG.well[0], HG.well[1], 4, 34, "#80e0ff", 0.6),                                         // the spring
      L(24, 104, 46, 26, st.col, 0.5), L(104, 104, 46, 26, st.col, 0.5),                        // the pods
      L(HG.cx, 70, 84, 70, "#fff0b0", 0.4, true),                                               // fairy lights in the crown
      L(20, 134, 6, 22, "#ffc070", 0.5, true), L(108, 134, 6, 22, "#ffc070", 0.5, true)]);      // the huts' doors
  }
  court("heartgrove", { keep: HG, h: 116, body: heartBody, live: heartLive, lights: heartLights, hit: 36 }, { cx: 64, cy: 100, rx: 38 });

  // ================================================================ Glade Court (3x3)
  // A small forest palace: two great trunks rise and braid into a pointed gothic arch walled with living lattice, a
  // rose window of leaf tracery over a tall glowing door, a spire of golden leaf-scales above. Two tower-trees with
  // their own spires (round amber windows, crystal finials) flank it, joined by bough bridges hung with seed-lanterns.
  // In front, the warriors' yard: a straw butt with arrows in it, a rack of thornspears and bows, the owner's banners.
  // live: the door's and the rose window's glow, the finials; while it trains, arrows fly to the butt and a warrior of
  // light takes shape in the door.
  const GL = { hall: { x: 48, yf: 78, yb: 42, a: 19, hw: 24, ha: 60 }, towers: [[15, 62], [81, 62]], butt: [80, 104], lanterns: [] };
  // the outline of a pointed (gothic) arch of half-width a, walls hw high, apex ha: [x, z] from the left foot round
  function archPts(a, hw, ha, n) {
    const left = [];
    for (let i = 0; i <= n; i++) { const u = i / n, x = -a * (1 - u * u), z = hw + (ha - hw) * Math.sin(u * Math.PI / 2) ** 1.3; left.push([x, z]); }
    const pts = [[-a, 0]].concat(left);
    for (let i = n - 1; i >= 0; i--) pts.push([-left[i][0], left[i][1]]);
    pts.push([a, 0]);
    return pts;
  }
  // an ogee spire of leaf scales on a ring at (x, y, z), radius r, rising h, tinted c
  function leafSpire(p, x, y, z, r, h, c, o) {
    o = o || {};
    const prof = o.prof || [[0, 1], [0.18, 1.12], [0.42, 0.92], [0.68, 0.5], [0.88, 0.18], [1, 0.02]];
    const rad = (u) => { for (let i = 1; i < prof.length; i++) if (u <= prof[i][0]) { const [u0, k0] = prof[i - 1], [u1, k1] = prof[i]; return r * (k0 + (k1 - k0) * (u - u0) / (u1 - u0)); } return 0; };
    if (o.wilt) c = OB.hex(OB.mix(c, "#6a5030", o.wilt * 0.8));
    const pal = [sh(c, -0.45), sh(c, -0.2), c, sh(c, 0.25), sh(c, 0.5)], ac = o.accent, apal = ac && [sh(ac, -0.45), sh(ac, -0.15), ac, sh(ac, 0.25), sh(ac, 0.5)];
    for (let i = 0; i < prof.length - 1; i++) {
      const [u0, k0] = prof[i], [u1, k1] = prof[i + 1], z0 = z + u0 * h, z1 = z + u1 * h;
      vcyl(p, x, y, z0, z1, r * k0, pal[1], { r1: Math.max(0.05, r * k1), top: false, dp: [x, y, z + h * 0.5], db: i * 0.01, decor: (ctx, at, pass) => {
        if (pass) { if (o.lift) lift(ctx, o.lift); return; }
        // overlapping leaf shingles in rows, each with a pale rib, lit by the wall's own light afterwards
        const rowH = Math.max(1.6, r * 0.24);
        for (let zz = z1 - rowH * 0.4; zz > z0; zz -= rowH) {
          const rr = rad((zz - z) / h), n = Math.max(3, Math.round(rr * (o.dens || 0.6))), row = ((zz - z) / rowH) | 0, off = row % 2 ? 0.5 : 0;
          const P = apal && row % (o.every || 3) === 1 ? apal : pal;
          for (let k = -n; k <= n; k++) {
            const a = (k + off) / n * 1.45; if (Math.abs(a) > 1.5) continue;
            if (o.wilt > 0.4 && hash(k + 50, row, 77) < (o.wilt - 0.4) * 0.8) continue;      // (shingles shed with damage)
            at(a, zz, (q) => {
              const w = Math.max(1.2, rr * 1.45 / n), hh = rowH * 1.35;
              q.fillStyle = P[(k + 99 + (zz | 0)) % 3 + 1]; q.beginPath(); q.moveTo(-w * 0.55, 0); q.quadraticCurveTo(-w * 0.6, hh * 0.8, 0, hh); q.quadraticCurveTo(w * 0.6, hh * 0.8, w * 0.55, 0); q.closePath(); q.fill();
              q.strokeStyle = rgba(pal[0], 0.7); q.lineWidth = 0.25; q.stroke();
              q.strokeStyle = P[4]; q.lineWidth = 0.3; q.beginPath(); q.moveTo(0, hh * 0.15); q.lineTo(0, hh * 0.8); q.stroke();
            });
          }
        }
      } });
    }
    p.band(x, y, z + 0.6, r * 1.02, r * 1.02, 1.6, 2, -1, 1, o.rim || "#6a4c34", {});
  }
  function gladeBody(p, st) {
    const col = st.col, H = GL.hall, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    const glass = OB.hex(OB.mix(col, "#ffe0a0", 0.45));
    yard(p, st, { paint: (ctx, pass) => {
      if (pass) return;
      ctx.fillStyle = "rgba(60,44,26,.5)"; ctx.beginPath(); ctx.ellipse(48, 98, 30, 22, 0, 0, TAU); ctx.fill();         // the trodden yard
      for (let i = 0; i < 5; i++) { ctx.fillStyle = "#a8a08c"; ctx.beginPath(); ctx.ellipse(48 + (i % 2 ? 2.5 : -2.5), 84 + i * 7.5, 3.6, 2.4, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(40,30,20,.6)"; ctx.lineWidth = 0.4; ctx.stroke(); }
    } });
    // the tower-trees: bark trunks with round windows of amber and the owner's glass, leaf-scale spires banded in the
    // owner's colour, crystal finials, banners (grown first: roots and trunk, then the spire, then the finial)
    for (const [ti, [tx, ty]] of GL.towers.entries()) {
      const kt = G.k(0.0 + ti * 0.05, 0.45 + ti * 0.05), ks = G.k(0.35, 0.75);
      for (let i = 0; i < 5; i++) { const a = Math.PI * 0.1 + i / 4 * Math.PI * 0.8; barkChain(p, [[tx + Math.cos(a) * 5, ty + Math.sin(a) * 4, 6], [tx + Math.cos(a) * 8.5, ty + Math.sin(a) * 7.5, 2], [tx + Math.cos(a) * 12, ty + Math.sin(a) * 11, 0.5]], 3.2, 1, "#6a4c34", {}, G.k(0, 0.3)); }
      if (kt > 0.02) vcyl(p, tx, ty, 0, 44 * kt, 8.5, "#a88460", { r1: 7, top: kt < 0.97 ? "#c8a070" : false, mat: { name: "bark", a: 0.55 }, ao: 0.5, decor: (ctx, at, pass) => {
        for (const [a, z] of [[0.15, 32], [-0.2, 16]]) at(a, z, (c) => {
          if (!pass) { c.fillStyle = "#3a2414"; c.beginPath(); c.arc(0, 0, 3.4, 0, TAU); c.fill(); return; }
          if (kt < 0.9) return;
          c.fillStyle = dm >= 3 && z > 20 ? "rgba(120,70,40,.8)" : z > 20 ? glass : "rgba(255,190,90,.95)"; c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill();
          c.strokeStyle = "#5a3414"; c.lineWidth = 0.45; for (let k = 0; k < 4; k++) { const b = k / 4 * Math.PI; c.beginPath(); c.moveTo(Math.cos(b) * 2.6, Math.sin(b) * 2.6); c.lineTo(-Math.cos(b) * 2.6, -Math.sin(b) * 2.6); c.stroke(); }
        });
        if (dm) cracks(ctx, at, pass, [[0.55, 22, 10], [-0.6, 34, 8], [0.1, 8, 7]], dm);
      } });
      if (kt > 0.9) leafSpire(p, tx, ty, 42, 10.5, 50 * ks, "#b0b848", { lift: 0.4, accent: col, wilt });
      if (G.k(0.85, 1) > 0.1) crystal(p, tx, ty, 42 + 50 * ks - 1, 7 * G.k(0.85, 1), 1.6, OB.hex(OB.mix(col, "#f0e6ff", 0.55)), { glint: false, cracked: dm >= 3 });
      banner(p, tx + (tx < 48 ? 3 : -3), ty + 9.4, 38, 7.5, 24, col, { yaw: tx < 48 ? -0.25 : 0.25, g: G.k(0.7, 0.92), torn });
    }
    // the hall: an extruded pointed arch roofed in golden leaf scales, its front a wall of living lattice (grown from
    // the ground up after the towers' trunks)
    const P = archPts(H.a, H.hw, H.ha, 6), X = H.x, kh = G.k(0.15, 0.55);
    sprout(p, kh, X, (H.yb + H.yf) / 2, 0, () => {
      for (let i = 0; i < P.length - 1; i++) {
        const [x0, z0] = P[i], [x1, z1] = P[i + 1], roof = z0 > H.hw - 0.5 && z1 > H.hw - 0.5;
        p.poly([[X + x0, H.yb, z0], [X + x1, H.yb, z1], [X + x1, H.yf, z1], [X + x0, H.yf, z0]], roof ? "#8a9a3a" : "#4a3a24", { cull: true,
          mat: roof ? { name: "scales", tint: wilt > 0.3 ? "#b0a060" : "#d8d070", ta: 0.75, scale: 0.8 } : { name: "bark", a: 0.9 }, frame: [[X + x0, H.yb, z0], [0, 1, 0], null], w: H.yf - H.yb, h: Math.hypot(x1 - x0, z1 - z0) });
      }
      const fw = H.a * 2;
      p.poly(P.map(([x, z]) => [X + x, H.yf, z]), "#3a4a24", { frame: [[X - H.a, H.yf, H.ha], [1, 0, 0], [0, 0, -1]], w: fw, h: H.ha, decor: (ctx, pass) => {
        const cx = H.a, dy = (z) => H.ha - z;
        if (pass === 0) {
          ctx.fillStyle = "#2e3e1e"; ctx.fillRect(0, 0, fw, H.ha);
          ctx.strokeStyle = "#7a5a34"; ctx.lineWidth = 0.9;                               // the living lattice
          for (let k = -60; k < 80; k += 5) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H.ha * 0.8, H.ha); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k + H.ha * 0.8, 0); ctx.lineTo(k, H.ha); ctx.stroke(); }
          const r2 = rng(5); for (let k = 0; k < 40 * (1 - wilt * 0.6); k++) { ctx.fillStyle = r2() < wilt ? "#8a7a3a" : "#6a9a3a"; ctx.beginPath(); ctx.ellipse(r2() * fw, r2() * H.ha, 1.2, 0.7, r2() * 3, 0, TAU); ctx.fill(); }
          ctx.fillStyle = "#4a3020"; ctx.beginPath(); ctx.moveTo(cx - 8.5, H.ha); ctx.lineTo(cx - 8.5, dy(17)); ctx.quadraticCurveTo(cx - 8.5, dy(29), cx, dy(33)); ctx.quadraticCurveTo(cx + 8.5, dy(29), cx + 8.5, dy(17)); ctx.lineTo(cx + 8.5, H.ha); ctx.fill();
          ctx.fillStyle = "#4a3020"; ctx.beginPath(); ctx.arc(cx, dy(41), 6, 0, TAU); ctx.fill();
          if (dm >= 2) { ctx.strokeStyle = "rgba(20,12,6,.9)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx + 12, dy(8)); ctx.lineTo(cx + 14, dy(18)); ctx.lineTo(cx + 11, dy(26)); if (dm >= 3) { ctx.moveTo(cx - 13, dy(30)); ctx.lineTo(cx - 10, dy(40)); } ctx.stroke(); }
        } else if (kh > 0.9) {
          const g = ctx.createLinearGradient(0, dy(31), 0, H.ha); g.addColorStop(0, "rgba(255,248,210,1)"); g.addColorStop(0.5, "rgba(255,206,110,.98)"); g.addColorStop(1, "rgba(255,160,64,.95)");
          ctx.globalAlpha = 1 - dm * 0.12;
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 6.5, H.ha); ctx.lineTo(cx - 6.5, dy(17)); ctx.quadraticCurveTo(cx - 6.5, dy(27.5), cx, dy(31)); ctx.quadraticCurveTo(cx + 6.5, dy(27.5), cx + 6.5, dy(17)); ctx.lineTo(cx + 6.5, H.ha); ctx.fill();
          // the rose window: amber petals round a heart of the owner's glass
          ctx.fillStyle = "rgba(255,170,80,.92)"; ctx.beginPath(); ctx.arc(cx, dy(41), 4.8, 0, TAU); ctx.fill();
          ctx.fillStyle = glass; for (let k = 0; k < 8; k += 2) { const b = k / 8 * TAU; ctx.beginPath(); ctx.ellipse(cx + Math.cos(b) * 2.4, dy(41) + Math.sin(b) * 2.4, 2, 0.9, b, 0, TAU); ctx.fill(); }
          ctx.strokeStyle = "#5a3414"; ctx.lineWidth = 0.6;
          for (let k = 0; k < 8; k++) { const b = k / 8 * TAU; ctx.beginPath(); ctx.ellipse(cx + Math.cos(b) * 2.4, dy(41) + Math.sin(b) * 2.4, 2.2, 1, b, 0, TAU); ctx.stroke(); }
          ctx.fillStyle = "rgba(255,250,220,1)"; ctx.beginPath(); ctx.arc(cx, dy(41), 1.2, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1;
        }
      } });
    });
    // the two trunks braiding into the arch, round its front edge (growing up it)
    const kb = G.k(0.2, 0.6);
    for (const sd of [-1, 1]) {
      const edge = sd < 0 ? P.slice(1, 8) : P.slice(7, P.length - 1).reverse();
      const ch = edge.map(([x, z], k) => [X + x * 1.06 + sd * Math.sin(k * 1.3) * 0.8, H.yf + 1.6, z + 0.4]);
      ch.unshift([X + sd * (H.a + 7), H.yf + 5, 0]);
      barkChain(p, ch, 4.4, 1.6, "#a88460", {}, kb);
      gchain(p, ch.map(([x, y, z], k) => [x - sd * 1.2 + Math.sin(k * 1.9) * 1.1, y + 0.8, z + 1]), 2.4, 1, "#8a6a48", { ol: "rgba(30,20,12,.8)" }, kb);
    }
    const ksp = G.k(0.5, 0.85);
    if (ksp > 0.02) leafSpire(p, X, (H.yf + H.yb) / 2 + 4, H.ha - 6, 9, 50 * ksp, "#d0b440", { rim: "#8a6a48", lift: 0.4, accent: col, wilt });
    if (G.k(0.85, 1) > 0.1) crystal(p, X, (H.yf + H.yb) / 2 + 4, H.ha - 6 + 50 * ksp - 2, 9 * G.k(0.85, 1), 1.9, "#fff0e0", { glint: false, cracked: dm >= 3 });
    banner(p, X - H.a - 1.5, H.yf + 2.5, 26, 7, 22, col, { g: G.k(0.7, 0.92), torn }); banner(p, X + H.a + 1.5, H.yf + 2.5, 26, 7, 22, col, { g: G.k(0.72, 0.94), torn: torn * 0.7 });
    // bough bridges from the towers to the hall, hung with seed-lanterns
    GL.lanterns = [];
    const kbr = G.k(0.55, 0.8);
    for (const [tx, ty] of GL.towers) {
      const sd = tx < X ? 1 : -1, a = [tx + sd * 6, ty + 3, 40], b = [X - sd * (H.a - 2), H.yf - 10, 40];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 36];
      barkChain(p, [a, m, b], 2.2, 1.6, "#6a4c34", {}, kbr);
      if (kbr > 0.95) p.chain([[a[0], a[1], a[2] + 4], [m[0], m[1], 40], [b[0], b[1], b[2] + 4]], 0.4, 0.4, "#c8b890", { ol: false });
      if (G.k(0.85, 1) > 0.3) for (const u of [0.3, 0.7]) { const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; GL.lanterns.push(lantern(p, x, y, 36.5, 5 + u * 3, "#ffd88a", dm >= 3 && u < 0.5 || dm >= 4)); }
    }
    // the warriors' yard: the straw butt with arrows in it, the rack of spears and bows
    sprout(p, G.k(0.5, 0.8), GL.butt[0], GL.butt[1], 0, () => {
      const [bx, by] = GL.butt;
      for (const sd of [-1, 1]) p.cap(bx + sd * 4, by + 2, 0, bx + sd * 1.5, by - 1, 14, 0.6, "#6a4c30");
      p.cap(bx, by - 3, 0, bx, by - 1, 13, 0.6, "#6a4c30");
      p.poly(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU; return [bx + Math.cos(a) * 7, by + 0.5, 10 + Math.sin(a) * 7]; }), "#d8bc70", {
        frame: [[bx - 7, by + 0.5, 17], [1, 0, 0], [0, 0, -1]], w: 14, h: 14, mat: { name: "thatch", a: 0.6 }, decor: (ctx, pass) => {
          if (pass) return;
          for (const [r, c] of [[6, "#f2ead0"], [4.6, col], [3.2, "#f2ead0"], [1.7, col]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(7, 7, r, 0, TAU); ctx.fill(); }
        } });
      for (const [dx, dz, a] of [[-2, 1.5, 0.3], [1.5, -2, -0.2], [0.6, 0.8, 0.1]]) p.cap(bx + dx, by + 1, 10 + dz, bx + dx + Math.sin(a) * 2, by + 7, 10 + dz + 1.5, 0.3, "#e8dcc0", { db: 3 });
    });
    sprout(p, G.k(0.55, 0.85), 15, 100, 0, () => {
      const rx = 15, ry = 100;
      for (const sd of [-1, 1]) p.cap(rx + sd * 7, ry, 0, rx + sd * 7, ry, 11, 0.8, "#6a4c30");
      p.cap(rx - 7, ry, 10, rx + 7, ry, 10, 0.7, "#6a4c30"); p.cap(rx - 7, ry, 4, rx + 7, ry, 4, 0.6, "#6a4c30");
      for (let i = 0; i < 5; i++) { if (dm >= 3 && i === 2) continue; const x = rx - 5.5 + i * 2.7; p.cap(x, ry + 1.5, 0, x + 0.6, ry - 0.5, 19, 0.38, "#8a6a40"); crystal(p, x + 0.65, ry - 0.55, 18.5, 3, 0.7, i % 2 ? "#d8e8c0" : OB.hex(OB.mix(col, "#e8f0d8", 0.4)), { glint: false }); }
      p.chain([[rx + 9, ry + 1, 1], [rx + 10.5, ry + 1.5, 7], [rx + 9, ry + 1, 13]], 0.5, 0.4, "#7a5a30");
    });
    litter(p, 48, 96, 36, 22, dm, 5, ["#14240c", "#24401a", "#b0b848", "#d0b440"], { bark: "#6a4c34" });
  }
  function gladeLive(p, st) {
    const t = st.t, H = GL.hall, X = H.x, dm = dmgOf(st), fl = dm >= 3 ? 0.55 + 0.45 * Math.max(0, Math.sin(t * 9) * Math.sin(t * 3.7)) : 1;
    p.sort = false;
    yardLive(p, st);
    p.glow(X, H.yf + 1, 12, 20, "#ffd080", (0.35 + (st.work ? 0.2 : 0)) * fl);
    p.glow(X, H.yf + 1, 41, 9, "#ffb860", (0.35 + 0.1 * Math.sin(t * 1.6)) * fl);
    for (const [tx, ty] of GL.towers) p.glow(tx, ty, 95, 8, OB.hex(OB.mix(st.col, "#f0e0ff", 0.5)), (0.45 + 0.15 * Math.sin(t * 2 + tx)) * (1 - dm * 0.15));
    p.glow(X, (H.yf + H.yb) / 2 + 4, H.ha + 48, 9, "#fff0d0", 0.5 * (1 - dm * 0.15));
    for (const [i, [x, y, z]] of GL.lanterns.entries()) p.glow(x, y, z, 5, "#ffcf70", (0.5 + 0.15 * Math.sin(t * 2.1 + i)) * fl);
    if (st.work) {
      const k = 0.5 + 0.5 * Math.sin(t * 2.2);                       // a warrior of light in the door
      p.glow(X, H.yf + 1, 10, 7 + k * 2, "#f0fff0", 0.5); p.glow(X, H.yf + 1, 22, 3, "#ffffff", 0.5 * k);
      const [bx, by] = GL.butt;
      for (let i = 0; i < 2; i++) {                                   // arrows loosed at the butt
        const u = (t * 1.3 + i * 0.5) % 1, x0 = X + 6, y0 = H.yf + 8, x = x0 + (bx - x0) * u, y = y0 + (by - y0) * u, z = 12 + Math.sin(u * Math.PI) * 8;
        const dx = (bx - x0) * 0.08, dy = (by - y0) * 0.08, dz = Math.cos(u * Math.PI) * 1.2;
        p.seg(x - dx, y - dy, z - dz, x, y, z, "#e8dcc0", 0.4); p.glow(x, y, z, 2, "#fff0c0", 0.5);
      }
    }
    hurt(p, st, [[15, 62, 50], [81, 62, 50], [48, 70, 40]]);
  }
  function gladeLights(st) {
    const H = GL.hall, X = H.x, tc = OB.hex(OB.mix(st.col, "#f0e0ff", 0.5));
    return yardLights(st).concat([L(X, H.yf + 2, 14, 44, "#ffc070", 0.85, true), L(X, H.yf + 1, 41, 18, "#ffb860", 0.5, true),
      L(GL.towers[0][0], GL.towers[0][1] + 8, 30, 18, "#ffc070", 0.45, true), L(GL.towers[1][0], GL.towers[1][1] + 8, 30, 18, "#ffc070", 0.45, true),
      L(GL.towers[0][0], GL.towers[0][1], 95, 16, tc, 0.45), L(GL.towers[1][0], GL.towers[1][1], 95, 16, tc, 0.45), L(X, (H.yf + H.yb) / 2 + 4, H.ha + 46, 16, "#fff0d0", 0.45),
      L(24, 56, 32, 22, "#ffcf70", 0.5, true), L(72, 56, 32, 22, "#ffcf70", 0.5, true)]);
  }
  court("glade", { keep: GL, h: 100, body: gladeBody, live: gladeLive, lights: gladeLights, hit: 26 }, { cy: 66 });

  // ================================================================ Lanternshroom (2x2)
  // One enormous mushroom grown into a dwelling: a pale fibrous stem with a round door and windows, the owner's sash
  // tied round it, a frilled ring, a vast indigo cap freckled with glowing spots whose gills shed cyan light, seed-
  // lanterns hung from the rim, glowing toadstools round the mossy root-foot. live: the spots' and gills' pulse, the
  // lanterns, spores drifting up from the cap.
  const LS = { cx: 32, cy: 48, capY: 36, capZ: 36, rx: 30, ry: 21, rz: 23, spots: [], lanterns: [] };
  function shroomBody(p, st) {
    const col = st.col, { cx, cy, capY, capZ, rx, ry, rz } = LS, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st);
    const band = OB.hex(OB.mix(col, "#e8c8f0", 0.3)), capC = OB.hex(OB.mix("#5a34a0", "#4a3a3a", wilt * 0.6));
    yard(p, st, { m: 1 });
    for (let i = 0; i < 7; i++) { const a = Math.PI * 0.08 + i / 6 * Math.PI * 0.84; gchain(p, [[cx + Math.cos(a) * 7, cy + Math.sin(a) * 6, 5], [cx + Math.cos(a) * 11, cy + Math.sin(a) * 10, 2], [cx + Math.cos(a) * 14, cy + Math.sin(a) * 13, 0.4]], 3, 0.8, "#d8ccb0", { ol: "rgba(80,70,50,.6)" }, G.k(0, 0.3)); }
    sprout(p, G.k(0, 0.25), cx, cy, 0, () => p.ell(cx, cy, 1.5, 13, 12, 3, "#5c7a34", { mat: { name: "moss" } }));      // the mossy root-foot
    // the stem pushes up first, then the cap unfurls over it, then the spots, the sash and the lanterns
    const kS = G.k(0.05, 0.5), kC = G.k(0.35, 0.8);
    if (kS > 0.02) vcyl(p, cx, cy, 0, capZ * kS, 10.5 * (0.7 + 0.3 * kS), "#f4ecda", { r1: 7.5, top: kC < 0.1 ? "#e8dcc4" : false, mat: { name: "fibre", a: 0.25 }, ao: 0.5, decor: (ctx, at, pass) => {
      if (pass) lift(ctx, 0.9);
      at(0, 11.5, (c) => { if (!pass) { c.fillStyle = "#5a4030"; c.beginPath(); c.moveTo(-4.4, 11); c.lineTo(-4.4, 4); c.arc(0, 4, 4.4, Math.PI, 0); c.lineTo(4.4, 11); c.fill(); } else if (kC > 0.8) { c.fillStyle = `rgba(255,214,130,${0.95 - dm * 0.12})`; c.beginPath(); c.moveTo(-3.3, 11); c.lineTo(-3.3, 4); c.arc(0, 4, 3.3, Math.PI, 0); c.lineTo(3.3, 11); c.fill(); } });
      for (const [a, z] of [[-0.75, 20], [0.7, 15], [0.2, 25]]) at(a, z, (c) => { if (!pass) { c.fillStyle = "#6a5040"; c.beginPath(); c.arc(0, 0, 2.2, 0, TAU); c.fill(); } else if (kC > 0.8) { c.fillStyle = dm >= 3 && a > 0 ? "rgba(140,90,60,.8)" : "rgba(255,206,120,.9)"; c.beginPath(); c.arc(0, 0, 1.5, 0, TAU); c.fill(); c.strokeStyle = "#6a5040"; c.lineWidth = 0.35; c.beginPath(); c.moveTo(-1.5, 0); c.lineTo(1.5, 0); c.stroke(); } });
      if (dm) cracks(ctx, at, pass, [[0.45, 22, 9], [-0.4, 30, 7], [0.9, 10, 8]], dm, "#7ae0f0");
    } });
    if (G.k(0.7, 0.9) > 0.05) {
      const kb = G.k(0.7, 0.9);
      p.band(cx, cy, 14, 10, 10, 6, 2, -1.4, 1.4 * kb, col, {});                                      // the sash, a knot and its tails
      p.ell(cx + 4, cy + 8.4, 13.8, 1.6, 1, 1.4, sh(col, -0.1), {});
      for (const d of [0, 1.8]) p.poly([[cx + 3 + d, cy + 9, 13], [cx + 4.6 + d, cy + 9, 13], [cx + 5.6 + d, cy + 9.2, 13 - 7.5 * kb], [cx + 4.4 + d, cy + 9.2, 13 - 6.5 * kb]], col, { back: sh(col, -0.3) });
    }
    sprout(p, kC, cx, capY, capZ - 6, () => {
      p.ell(cx, cy, capZ - 8, 10, 10, 1.4, "#a8e0e8", { ol: "rgba(60,90,100,.6)" });            // the frilled ring
      p.ell(cx, capY, capZ - 0.5, rx * 0.97, ry * 0.97, 3.2, dm >= 3 ? "#4a8a90" : "#7ad8e0", { emit: true, ol: "rgba(30,60,80,.6)" });   // the gills
      p.dome(cx, capY, capZ, rx, rz, capC, { mat: { name: "fibre", a: 0.45, rot: 90 } });
      p.band(cx, capY, capZ, rx * 1.005, ry * 1.005, rz, 2, 0.2, 4, col, { db: 0.1 }); p.band(cx, capY, capZ, rx * 1.008, ry * 1.008, rz, 2, 4, 4.8, band, { db: 0.11, ol: false });   // the rim in the owner's colour
      if (dm >= 2) for (const a of dm >= 4 ? [0.6, 2.2, 1.4] : dm >= 3 ? [0.6, 2.2] : [0.6]) {       // bites torn from the rim, the gills showing
        p.ell(cx + Math.cos(a) * rx * 0.9, capY + Math.sin(a) * ry * 0.9, capZ + 1.5, 4.5, 3.4, 3, "#2a1a3a", { ol: "rgba(20,10,30,.8)", db: 0.3 });
        p.ell(cx + Math.cos(a) * rx * 0.86, capY + Math.sin(a) * ry * 0.86, capZ + 0.4, 3.6, 2.6, 1, "#4a9aa8", { emit: true, ol: false, db: 0.4 });
      }
    });
    // glowing spots over the cap, those that face the viewer (some in the owner's tint; fewer and dimmer with damage)
    const R = rng(77), kSp = G.k(0.75, 0.95); LS.spots = [];
    if (kSp > 0.05) for (let i = 0; i < 26; i++) {
      const th = R() * TAU, ph = Math.acos(1 - R() * 0.95), nx = Math.sin(ph) * Math.cos(th), ny = Math.sin(ph) * Math.sin(th), nz = Math.cos(ph), s = (1.1 + R() * 1.6) * kSp, c0 = R();
      if (ny * C + nz * S < 0.2) continue;
      if (dm >= 2 && i % (6 - dm) === 0) continue;
      const x = cx + nx * rx, y = capY + ny * ry, z = capZ + nz * rz;
      p.ell(x, y, z + 0.2, s, s * 0.8, s * 0.35, dm >= 3 ? "#5a8a98" : c0 < 0.3 ? "#e0f8ff" : c0 < 0.55 ? OB.hex(OB.mix(col, "#f0f8ff", 0.45)) : "#8adcf0", { emit: true, ol: "rgba(40,30,90,.5)", lw: 0.3, db: 1 });
      LS.spots.push([x, y, z, s]);
    }
    LS.lanterns = [];
    if (G.k(0.85, 1) > 0.3) for (const [i, a] of [0.35, 1.1, 1.75, 2.45].entries()) LS.lanterns.push(lantern(p, cx + Math.cos(a) * rx * 0.86, capY + Math.sin(a) * ry * 0.86, capZ - 1, 6 + (a * 3 % 3), i % 2 ? OB.hex(OB.mix(col, "#fff0d0", 0.45)) : "#ffd0a0", dm >= 3 && i === 1 || dm >= 4 && i === 2));
    sprout(p, G.k(0.6, 0.9), cx, cy + 10, 0, () => { for (const [x, y, s, c] of [[cx - 13, cy + 8, 2.2, "#b48aff"], [cx - 10, cy + 12, 1.6, "#7ae0f0"], [cx + 12, cy + 10, 2, "#7ae0f0"], [cx + 15, cy + 6, 1.4, "#b48aff"], [cx + 8, cy + 15, 1.5, "#b48aff"]]) toad(p, x, y, s, c); });
    litter(p, cx, cy + 6, 22, 14, dm, 4, ["#5a34a0", "#c890d8", "#7ad8e0", "#5a34a0"], { petals: ["#7ad8e0", "#5a34a0"] });
  }
  function shroomLive(p, st) {
    const t = st.t, { cx, capY, capZ, ry } = LS, dm = dmgOf(st);
    p.sort = false;
    yardLive(p, st, { m: 1 });
    const k = (0.75 + 0.25 * Math.sin(t * 1.3)) * (1 - dm * 0.15) * (dm >= 3 ? 0.6 + 0.4 * Math.max(0, Math.sin(t * 8) * Math.sin(t * 2.9)) : 1);
    p.glow(cx, capY + ry * 0.7, capZ - 3, 26, "#6ae0f0", 0.3 * k);
    p.glow(cx, LS.cy + 10, 6, 10, "#ffd890", 0.35 * (1 - dm * 0.15));
    for (const [i, [x, y, z, s]] of LS.spots.entries()) if (i % 2 === 0) p.glow(x, y, z, s * 2.6, "#8ae8ff", (0.35 + 0.25 * Math.sin(t * 1.8 + i)) * k);
    for (const [i, [x, y, z]] of LS.lanterns.entries()) p.glow(x, y, z, 5, i % 2 ? st.col : "#ffcf90", 0.5 + 0.15 * Math.sin(t * 2.3 + i));
    motes(p, t, 6, cx - 22, cx + 22, capY - 10, capY + 14, capZ + 10, 30, ["#a8f0ff", "#d8c0ff"], 9);
    hurt(p, st, [[cx - 18, capY + 10, capZ + 6], [cx + 16, capY + 12, capZ + 4], [cx, LS.cy + 8, 20]]);
  }
  const shroomLights = (st) => yardLights(st, { m: 1 }).concat([L(LS.cx, LS.capY + LS.ry * 0.6, LS.capZ - 4, 46, "#6ae0f0", 0.7), L(LS.cx, LS.cy + 10, 8, 22, "#ffd890", 0.6, true),
    L(LS.cx, LS.capY, LS.capZ + LS.rz, 30, "#8ae8ff", 0.35), L(LS.cx - 20, LS.capY + 10, LS.capZ - 8, 14, "#ffcf90", 0.45, true), L(LS.cx + 20, LS.capY + 10, LS.capZ - 8, 14, st.col, 0.45, true)]);
  court("lanternshroom", { keep: LS, h: 60, body: shroomBody, live: shroomLive, lights: shroomLights, hit: 22 });

  // ================================================================ Bloom Bulb (1x1)
  // A seed-bulb sown in a rosette of broad leaves: a translucent rose-violet onion whose light beats through the skin
  // like a heart, ribbed with glowing veins, its tip a furled bud in the owner's colour; pale root-threads spread the
  // Bloom into the moss round it, the leaves' midribs and rims in the owner's colour. Grows: the rosette, the bulb
  // swelling, the bud. Damage: the leaves brown and wilt, the skin splits and bleeds light, the bud droops.
  // live: the heartbeat.
  const BB = { cx: 16, cy: 22 };
  function bulbBody(p, st) {
    const col = st.col, { cx, cy } = BB, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st);
    yard(p, st, { m: 0.5, paint: (ctx, pass) => {
      ctx.save();
      if (pass) { ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "rgba(220,170,255,.45)"; ctx.lineWidth = 0.5; } else { ctx.strokeStyle = "rgba(240,230,210,.7)"; ctx.lineWidth = 0.6; }
      const R = rng(3); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * 0.4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + Math.cos(a + 0.4) * 8, cy + Math.sin(a + 0.4) * 10, cx + Math.cos(a) * 14, cy + Math.sin(a) * 18); ctx.stroke(); }
      ctx.restore();
    } });
    const kL = G.k(0, 0.45), rib = OB.hex(OB.mix(col, "#e8f0c0", 0.35));
    for (let i = 0; i < 7; i++) {                                                       // the rosette of broad leaves
      const a = i / 7 * TAU + 0.2, l = (12 + (i % 2) * 2.5) * (0.3 + 0.7 * kL), droop = wilt * (i % 2 ? 1.6 : 0.8);
      if (kL < 0.02 || (dm >= 4 && i % 3 === 0)) continue;
      const c0 = OB.hex(OB.mix(i % 2 ? "#4a7a30" : "#5a8a38", "#8a6a30", wilt * 0.8));
      p.push(); p.tr(cx, cy, 0.6); p.rz(a);
      p.poly([[1.5, 0, 1.5], [l * 0.35, -4.2, 2.5 - droop], [l * 0.8, -2.6, 2.2 - droop * 1.5], [l, 0, 1.2 - droop * 1.5], [l * 0.8, 2.6, 2.2 - droop * 1.5], [l * 0.35, 4.2, 2.5 - droop]], c0, {
        back: sh(col, -0.2), frame: [[0, 0, 2], [1, 0, 0], [0, 1, 0]], w: l, h: 9, decor: (ctx, pass) => { if (!pass) { ctx.strokeStyle = rib; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(1.5, 0); ctx.lineTo(l, 0); for (let x = 4; x < l - 1; x += 2.5) { ctx.moveTo(x, 0); ctx.lineTo(x + 1.6, -2.6); ctx.moveTo(x, 0); ctx.lineTo(x + 1.6, 2.6); } ctx.stroke(); } } });
      p.pop();
    }
    const kB = G.k(0.25, 0.75);
    sprout(p, kB, cx, cy, 0, () => {
      p.ell(cx, cy, 9.5, 7.6, 7.6, 9.5, dm >= 3 ? "#9a4a7a" : "#c25a9a", { spec: true });
      for (let i = 0; i < 6; i++) { const a0 = i / 6 * TAU; p.band(cx, cy, 9.5, 7.7, 7.7, 9.6, 0, Math.cos(a0) * 7.7 - 0.35, Math.cos(a0) * 7.7 + 0.35, dm >= 3 ? "#b07aa0" : "#f0b0e0", { ol: false, emit: true }); }
      if (dm >= 2) {                                                                      // the skin split, light bleeding out
        p.seg(cx - 2, cy + 7.2, 14, cx + 1, cy + 7.6, 9, "#ffe0f4", 0.9, { db: 2 }); p.seg(cx + 1, cy + 7.6, 9, cx - 1, cy + 7.4, 5, "#ffe0f4", 0.7, { db: 2 });
        if (dm >= 3) p.seg(cx + 4, cy + 6, 13, cx + 5.5, cy + 4.5, 7, "#ffe0f4", 0.7, { db: 2 });
      }
    });
    const kD = G.k(0.6, 0.92);
    sprout(p, kD, cx, cy, 16.5, () => {
      p.push(); if (dm >= 2) { p.tr(cx, cy, 16.5); p.ry(0.25 * (dm - 1)); p.tr(-cx, -cy, -16.5); }
      cone(p, cx, cy, 16.5, 24, 2.6, dm >= 3 ? sh(col, -0.3) : col, {});                                                   // the furled bud
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; p.cap(cx + Math.cos(a) * 1.2, cy + Math.sin(a) * 1.2, 16.5, cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, 20, 0.7, "#5a8a38", { r1: 0.15 }); }
      p.pop();
    });
    litter(p, cx, cy, 13, 10, dm >= 2 ? dm - 1 : 0, 2, ["#4a7a30", "#5a8a38", "#4a7a30", "#5a8a38"]);
  }
  function bulbLive(p, st) {
    const t = st.t, { cx, cy } = BB, dm = dmgOf(st), beat = Math.max(0, Math.sin(t * (6.3 + dm))) ** 6 + 0.6 * Math.max(0, Math.sin(t * (6.3 + dm) - 1.1)) ** 6;
    p.sort = false;
    yardLive(p, st, { m: 0.5 });
    p.glow(cx, cy, 10, 12 + beat * 4, "#ff9ad8", (0.3 + 0.35 * beat) * (1 - dm * 0.15));
    p.glow(cx, cy, 23, 4, st.col, 0.4);
    hurt(p, st, [[cx, cy, 14]]);
  }
  const bulbLights = (st) => yardLights(st, { m: 0.5 }).concat([L(BB.cx, BB.cy, 10, 26, "#ff9ad8", 0.6), L(BB.cx, BB.cy, 23, 10, st.col, 0.4)]);
  court("bulb", { h: 30, body: bulbBody, live: bulbLive, lights: bulbLights, hit: 10 }, { cy: 22, rx: 11 });

  // ================================================================ more shared parts
  // a standing stone (menhir): a leaning slab of fieldstone with a moss cap and a carved rune (glowing in rc), facing
  // the viewer turned by yaw; o.cloth: the owner's cloth wound round it
  function menhir(p, x, y, w, h, o) {
    o = o || {};
    p.push(); p.tr(x, y, 0); p.rz(o.yaw || 0); if (o.lean) p.rx(o.lean);
    const d = w * 0.42, k = 0.72;
    const B = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], Tp = B.map(([a, b]) => [a * k, b * k]);
    const col = o.col || "#9a968a", rc = o.rune || "#a0e8ff", mt = o.mat || { name: "lichen", a: 0.7 };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, front = i === 2;
      p.poly([[B[i][0], B[i][1], 0], [B[j][0], B[j][1], 0], [Tp[j][0], Tp[j][1], h], [Tp[i][0], Tp[i][1], h]], col, { cull: true, mat: mt,
        frame: [[Tp[j][0], Tp[j][1], h], [B[i][0] - B[j][0], B[i][1] - B[j][1], 0], null], w, h, ao: 0.5,
        decor: front ? (ctx, pass) => {
          if (!pass) { ctx.fillStyle = "rgba(60,90,40,.6)"; ctx.fillRect(0, 0, w, h * 0.12); return; }
          const cx = w / 2, cy = h * 0.42, r = Math.min(w * 0.22, h * 0.12);
          ctx.save(); if (!o.carve) ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = rc; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(0.4, r * 0.28);
          if (o.crescent) { ctx.beginPath(); ctx.arc(cx, cy, r, 0.6, TAU - 0.6); ctx.stroke(); }
          else { ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.4); ctx.lineTo(cx, cy + r * 1.4); ctx.moveTo(cx - r, cy - r * 0.4); ctx.lineTo(cx, cy + r * 0.2); ctx.lineTo(cx + r, cy - r * 0.4); ctx.moveTo(cx - r * 0.7, cy + r * 1.1); ctx.lineTo(cx + r * 0.7, cy + r * 1.1); ctx.stroke(); }
          ctx.restore();
        } : null });
    }
    p.poly(Tp.map(([a, b]) => [a, b, h]), sh(col, 0.1), { mat: { name: "fieldstone", a: 0.6 }, frame: [[Tp[0][0], Tp[0][1], h], [1, 0, 0], [0, 1, 0]], w, h: d });
    p.ell(0, 0, h + 0.4, w * 0.36 * k, d * 0.42, Math.max(0.8, w * 0.12), "#5c7a34", { mat: { name: "moss" } });
    if (o.cloth) { p.poly([[-w * 0.5, d * 0.52, h * 0.62], [w * 0.5, d * 0.52, h * 0.5], [w * 0.5, d * 0.52, h * 0.38], [-w * 0.5, d * 0.52, h * 0.5]], o.cloth, { back: sh(o.cloth, -0.3) }); p.poly([[w * 0.1, d * 0.55, h * 0.45], [w * 0.38, d * 0.55, h * 0.45], [w * 0.42, d * 0.56, h * 0.1], [w * 0.24, d * 0.56, h * 0.16], [w * 0.08, d * 0.56, h * 0.1]], o.cloth, { back: sh(o.cloth, -0.3) }); }
    p.pop();
    return [x, y, h * 0.42];
  }
  // a bone with knuckled ends
  function bone(p, x0, y0, z0, x1, y1, z1, r, c) {
    c = c || "#e6dcc0";
    p.cap(x0, y0, z0, x1, y1, z1, r, c);
    for (const [x, y, z] of [[x0, y0, z0], [x1, y1, z1]]) { p.ball(x, y, z + r * 0.3, r * 1.25, c); }
  }
  // a woven twig nest (a ring of twigs round a dark bowl) at (x, y), radius r
  function nest(p, x, y, z, r, o) {
    o = o || {};
    p.ell(x, y, z + r * 0.12, r * 0.86, r * 0.86, r * 0.22, "#2a1c10", { ol: false });
    const R = rng((x * 7 + y * 3) | 0);
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU + R() * 0.3, b = a + 0.9 + R() * 0.5, rr = r * (0.88 + R() * 0.16), zz = z + r * (0.12 + R() * 0.22);
      p.chain([[x + Math.cos(a) * rr, y + Math.sin(a) * rr, zz], [x + Math.cos((a + b) / 2) * rr * 1.06, y + Math.sin((a + b) / 2) * rr * 1.06, zz + r * 0.1], [x + Math.cos(b) * rr, y + Math.sin(b) * rr, zz]], Math.max(0.45, r * 0.08), Math.max(0.3, r * 0.05), i % 3 ? "#8a6a40" : "#6a4c2c", { ol: "rgba(30,20,10,.6)", lw: 0.3 });
    }
    if (o.down) for (let i = 0; i < 5; i++) { const a = R() * TAU; p.ell(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, z + r * 0.4, r * 0.14, r * 0.1, r * 0.06, "#f0ece0", { ol: false }); }
  }

  // ================================================================ Moonwell (3x3)
  // A round pool of moonlight in a ring of carved moonstone blocks. Two silver birches bow toward each other over its
  // far side into a crescent arch, a moon-orb hanging where they meet; silver willows weep behind. The water holds the
  // moon's reflection and lilies with glowing blooms; moonstones carved with crescents stand round it, the front pair
  // wound with the owner's cloth. live: the pool's shimmer, the orb, the lilies, a faint shaft of moonlight; while it
  // calls casters the water brightens and rings spread.
  const MW = { cx: 48, cy: 74, r: 27, orb: [48, 46, 58], lilies: [[36, 70], [60, 82], [56, 64], [40, 86]] };
  function mwBody(p, st) {
    const col = st.col, { cx, cy, r } = MW, ry = r / S, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st);
    const lily = OB.hex(OB.mix(col, "#fff0fa", 0.45));
    yard(p, st, { full: true, skip: (a) => Math.sin(a) < -0.3 && Math.abs(Math.cos(a)) < 0.5 });
    const WPAL = ["#162630", "#243c46", "#3a5a5e", "#6a8c88", "#a8c8c0"];
    for (const [i, x] of [16, 80].entries()) gchain(p, [[x, x < 48 ? 36 : 34, 0], [x, 34, 12], [x, 34, 22]], 2.4, 1.6, "#c8ccc8", { ol: "rgba(60,60,60,.7)" }, G.k(0.1 + i * 0.05, 0.45));
    leafMass(p, 16, 34, 36, 20, 18, WPAL, 41, { droop: true, grow: G.k(0.45, 0.8), wilt });                       // silver willows behind
    leafMass(p, 80, 32, 38, 21, 18, WPAL, 43, { droop: true, grow: G.k(0.5, 0.85), wilt });
    leafMass(p, 48, 22, 30, 18, 14, WPAL, 45, { droop: true, grow: G.k(0.55, 0.9), wilt });
    // the pool: water inside a ring of carved moonstone blocks (the water rises; murky and dim with damage)
    const kP = G.k(0, 0.4);
    if (kP > 0.02) p.poly(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry, 2.2 * kP]; }), "#3a90b8", {
      ol: false, frame: [[cx - r, cy - ry, 2.2 * kP], [1, 0, 0], [0, 1, 0]], w: r * 2, h: ry * 2, decor: (ctx, pass) => {
        const X = r, Y = ry, mud = Math.min(1, dm * 0.22 + (1 - kP) * 0.6);
        if (!pass) {
          const g = ctx.createRadialGradient(X, Y, 2, X, Y, ry); g.addColorStop(0, OB.hex(OB.mix("#9ae8f8", "#5a7068", mud))); g.addColorStop(0.55, OB.hex(OB.mix("#3a9ac0", "#3a5048", mud))); g.addColorStop(1, "#163a5a");
          ctx.fillStyle = g; ctx.fillRect(0, 0, X * 2, Y * 2);
          ctx.strokeStyle = "rgba(220,250,255,.35)"; ctx.lineWidth = 0.6;
          for (const k of [0.35, 0.6, 0.85]) { ctx.beginPath(); ctx.ellipse(X, Y, X * k, Y * k, 0, 0, TAU); ctx.stroke(); }
          for (const [lx, ly] of MW.lilies) { ctx.fillStyle = "#3e7a3a"; ctx.beginPath(); ctx.arc(lx - cx + X, ly - cy + Y, 3, 0.5, TAU - 0.2); ctx.fill(); ctx.fillStyle = "#5a9a48"; ctx.beginPath(); ctx.arc(lx - cx + X - 0.6, ly - cy + Y - 0.8, 1.8, 0.5, TAU - 0.2); ctx.fill(); }
          if (dm) { const R = rng(8); for (let i = 0; i < dm * 6; i++) { ctx.fillStyle = i % 2 ? "#8a6a2a" : "#6a5424"; ctx.beginPath(); ctx.ellipse(R() * X * 2, R() * Y * 2, 1.4, 0.8, R() * 3, 0, TAU); ctx.fill(); } }
        } else if (kP > 0.9) {
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 1 - dm * 0.18;
          const g = ctx.createRadialGradient(X, Y * 0.9, 0, X, Y * 0.9, X * 0.55); g.addColorStop(0, "rgba(255,255,255,.85)"); g.addColorStop(0.4, "rgba(200,240,255,.35)"); g.addColorStop(1, "rgba(120,200,255,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X, Y * 0.9, X * 0.55, Y * 0.55, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(255,255,250,.9)"; ctx.beginPath(); ctx.ellipse(X, Y * 0.9, 4.5, 4.5 / S * 0.8, 0, 0, TAU); ctx.fill();   // the moon's reflection
          ctx.restore();
        }
      } });
    const nb = 22, kR = G.k(0.05, 0.45);
    for (let i = 0; i < nb; i++) {
      if (kR < 0.02 || (i / nb) > kR * 1.05) continue;                  // (the ring of blocks laid round, one after another)
      const a = (i + 0.5) / nb * TAU, x = cx + Math.cos(a) * (r + 3.2), y = cy + Math.sin(a) * (ry + 3.2 / S);
      p.push(); p.tr(x, y, 0); p.rz(a + Math.PI / 2); if (dm >= 3 && i % 7 === 3) p.rx(0.3);
      p.box(0, 0, 2.4, (TAU * r / nb) * 0.5 - 0.3, 3.4, 2.4, i % 3 ? "#e4e8f0" : "#d4d8e4", { mat: { name: "ashlar", a: 0.35 }, bevel: true, decor: i % 3 === 0 ? { t: (c, w, h, pass) => { if (pass) { c.fillStyle = rgba(sh(col, 0.2), 0.8 - dm * 0.15); c.beginPath(); c.arc(w / 2, h / 2, 1.1, 0, TAU); c.fill(); } } } : null });
      p.pop();
    }
    // lilies with blooms in the owner's tint
    const kLi = G.k(0.7, 0.92);
    if (kLi > 0.05) for (const [j, [lx, ly]] of MW.lilies.entries()) { if (dm >= 2 && j === 1 || dm >= 4 && j === 3) continue; for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; p.ell(lx + Math.cos(b) * 1, ly + Math.sin(b) * 1, 3.3, 1.3 * kLi, 0.7 * kLi, 0.8 * kLi, j % 2 ? lily : "#f8d0f0", { ol: "rgba(120,60,110,.6)", lw: 0.3 }); } }
    // the birches bowing into a crescent arch, the moon-orb hanging where they meet
    const kBi = G.k(0.15, 0.6);
    const birch = (sd) => {
      const pts = [[cx + sd * 30, 52, 0], [cx + sd * 31, 50, 16], [cx + sd * 27, 48, 34], [cx + sd * 18, 46, 50], [cx + sd * 6, 45, 60], [cx, 45, 62]];
      gchain(p, pts, 3.4, 1.6, "#eceee8", { ol: "rgba(60,60,60,.7)" }, kBi);
      if (kBi < 0.95) return;
      for (let k = 0; k < 9; k++) { const u = k / 9, i = Math.min(4, (u * 5) | 0), f = u * 5 - i, q = pts[i], q2 = pts[i + 1]; const x = q[0] + (q2[0] - q[0]) * f, y = q[1] + (q2[1] - q[1]) * f + 2.5, z = q[2] + (q2[2] - q[2]) * f; p.ell(x, y, z, 1.6, 0.4, 0.45, "#2a2a28", { ol: false, db: 1 }); }
      for (let k = 0; k < 4; k++) { const q = pts[1 + k]; gchain(p, [[q[0], q[1], q[2]], [q[0] - sd * 6, q[1] + 3, q[2] + 2], [q[0] - sd * 9, q[1] + 4, q[2] - 6]], 0.6, 0.3, "#d8dad4", { ol: false }, G.k(0.55, 0.8)); }
      for (let k = 0; k < 6 - (dm >= 2 ? dm : 0); k++) { const q = pts[1 + (k % 4)]; gchain(p, [[q[0] - sd * 3, q[1] + 2, q[2] + 1], [q[0] - sd * 4, q[1] + 3, q[2] - 6 - k], [q[0] - sd * 4.5, q[1] + 3, q[2] - 12 - k * 1.5]], 0.5, 0.25, wilt > 0.3 ? "#a8a080" : k % 2 ? "#a8c8b8" : "#c8e0d0", { ol: false }, G.k(0.65, 0.9)); }
    };
    birch(-1); birch(1);
    const kO = G.k(0.85, 1);
    if (kO > 0.05) {
      p.seg(MW.orb[0], MW.orb[1], 62, MW.orb[0], MW.orb[1], MW.orb[2] + 3.5, "rgba(220,230,240,.8)", 0.3);
      p.ball(MW.orb[0], MW.orb[1], MW.orb[2], 3.6 * kO, dm >= 3 ? "#a8b0c0" : "#f4f8ff", { emit: dm < 3, ol: "rgba(120,140,170,.7)" });
      if (dm >= 3) p.seg(MW.orb[0] - 2, MW.orb[1] + 3.4, MW.orb[2] + 2, MW.orb[0] + 1, MW.orb[1] + 3.5, MW.orb[2] - 2.5, "rgba(30,30,50,.9)", 0.4, { db: 2 });
      // the owner's ribbons tied where the birches meet
      for (const sd of [-1, 1]) p.poly([[MW.orb[0] + sd * 1.4, MW.orb[1] + 1, 63], [MW.orb[0] + sd * 2.6, MW.orb[1] + 1, 63], [MW.orb[0] + sd * 4.2, MW.orb[1] + 1.4, 52 + (dm >= 2 ? 4 : 0)], [MW.orb[0] + sd * 3, MW.orb[1] + 1.4, 53 + (dm >= 2 ? 4 : 0)]], col, { back: sh(col, -0.3) });
    }
    // moonstones round the pool, the front pair wound with the owner's cloth, crescents glowing in its tint
    sprout(p, G.k(0.2, 0.6), cx, cy, 0, () => { for (const [i, [a, h, cl]] of [[-2.6, 18, 0], [-0.55, 18, 0], [2.35, 16, 1], [0.8, 16, 1]].entries()) menhir(p, cx + Math.cos(a) * (r + 11), cy + Math.sin(a) * (ry + 11 / S), 7, h, { yaw: 0, crescent: true, col: "#cfd4e0", cloth: cl ? col : null, rune: dm >= 3 && i % 2 ? "#6a7a88" : OB.hex(OB.mix(col, "#d8f4ff", 0.5)), lean: dm >= 4 && i === 2 ? 0.25 : 0 }); });
    litter(p, cx, cy - 6, 40, 30, dm, 6, WPAL);
  }
  function mwLive(p, st) {
    const t = st.t, { cx, cy, orb } = MW, dm = dmgOf(st), k = (st.work ? 1.4 : 1) * (1 - dm * 0.16);
    p.sort = false;
    yardLive(p, st, { full: true, skip: (a) => Math.sin(a) < -0.3 && Math.abs(Math.cos(a)) < 0.5 });
    p.glow(cx, cy, 3, 34, "#7ad8ff", 0.22 * k + 0.05 * Math.sin(t * 1.4));
    if (dm < 3 || Math.sin(t * 7) > 0) p.glow(orb[0], orb[1], orb[2], 12, "#e8f4ff", (0.55 + 0.1 * Math.sin(t * 1.1)) * (1 - dm * 0.18));
    p.at(cx, cy - 4, 2, (c) => {                                        // a faint shaft of moonlight into the pool
      c.globalCompositeOperation = "lighter"; const g = c.createLinearGradient(0, -36, 0, 0); g.addColorStop(0, "rgba(200,230,255,0)"); g.addColorStop(1, `rgba(200,230,255,${0.16 * k})`);
      c.fillStyle = g; c.beginPath(); c.moveTo(-7, -36); c.lineTo(7, -36); c.lineTo(12, 0); c.lineTo(-12, 0); c.fill();
    });
    for (const [i, [x, y]] of MW.lilies.entries()) p.glow(x, y, 4, 4, i % 2 ? st.col : "#ffc8f0", (0.4 + 0.2 * Math.sin(t * 2 + i)) * (1 - dm * 0.18));
    if (st.work) for (let i = 0; i < 2; i++) { const u = (t * 0.5 + i * 0.5) % 1; p.at(cx, cy, 2.4, (c) => { c.strokeStyle = `rgba(220,250,255,${0.6 * (1 - u)})`; c.lineWidth = 0.7; c.beginPath(); c.ellipse(0, 0, 6 + u * 20, (6 + u * 20) * 0.62, 0, 0, TAU); c.stroke(); }); }
    motes(p, t, 6, cx - 24, cx + 24, cy - 20, cy + 20, 4, 40, ["#e0f4ff", "#c8f0ff"], 4);
    hurt(p, st, [[16, 36, 36], [80, 34, 38], [cx, 45, 58]]);
  }
  const mwLights = (st) => yardLights(st, { full: true, skip: (a) => Math.sin(a) < -0.3 && Math.abs(Math.cos(a)) < 0.5 }).concat([L(MW.cx, MW.cy, 4, 60, "#7ad8ff", 0.7), L(MW.orb[0], MW.orb[1], MW.orb[2], 34, "#e8f4ff", 0.6),
    L(MW.cx - 38, MW.cy + 10, 8, 14, st.col, 0.35), L(MW.cx + 38, MW.cy + 10, 8, 14, st.col, 0.35)]);
  court("moonwell", { h: 80, body: mwBody, live: mwLive, lights: mwLights, hit: 20 }, { cy: 70 });

  // ================================================================ Starlit Sanctum (3x3)
  // A crystal shrine of the old stars: a stepped moonstone dais inlaid with a star-chart, from which a great crystal
  // spire in the owner's tint breaks out among lesser prisms of ice-blue and lilac; a ring of mossy menhirs carved with
  // star-runes stands round it, the owner's cloth runs down the steps and hangs from the front stones. live: the
  // crystals' inner light, constellations glinting round the spire's tip, shards of crystal floating above it (the
  // stars wheel faster while it works).
  const SC = { cx: 48, cy: 62 };
  function sanctumBody(p, st) {
    const col = st.col, { cx, cy } = SC, tint = sh(OB.hex(OB.mix(col, "#e8dcff", 0.42)), 0.1), G = grower(st), dm = dmgOf(st);
    const rune = OB.hex(OB.mix(col, "#c8e4ff", 0.55));
    yard(p, st, { full: true });
    // the ring of menhirs, the back ones first (raised one after another round the ring; a fallen-over one and dark
    // runes with damage)
    const stones = [];
    for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i + 0.5) / 8 * TAU; stones.push([cx + Math.cos(a) * 39, cy + Math.sin(a) * 48, a, i]); }
    const stone = (x, y, a, i, cloth) => sprout(p, G.k(0.02 + i * 0.03, 0.3 + i * 0.03), x, y, 0, () => menhir(p, x, y, 8.5, (cloth ? 20 : 22) + 4 * Math.abs(Math.sin(a + 0.5)), { yaw: Math.cos(a) * 0.3, col: "#9a9888", rune: dm >= 3 && i % 2 ? "#5a6470" : rune, cloth: cloth ? col : null, lean: dm >= 4 && i === 2 ? 0.35 : dm >= 2 && i === 5 ? 0.18 : 0 }));
    for (const [x, y, a, i] of stones) if (y < cy) stone(x, y, a, i, false);
    // the stepped dais with its star-chart
    const chart = (ctx, r) => {
      ctx.fillStyle = "#c8ccd8"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(90,100,150,.8)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.stroke();
      for (let k = 0; k < 12; k++) { const b = k / 12 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(b) * r * 0.55, Math.sin(b) * r * 0.55); ctx.lineTo(Math.cos(b) * r * 0.82, Math.sin(b) * r * 0.82); ctx.stroke(); }
      const R = rng(9); ctx.fillStyle = "#e8c860"; for (let k = 0; k < 18; k++) { const b = R() * TAU, d = r * (0.6 + R() * 0.2); ctx.beginPath(); ctx.arc(Math.cos(b) * d, Math.sin(b) * d, 0.6 + R() * 0.5, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = "rgba(232,200,96,.8)"; ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 0; k < 6; k++) { const b = k * 1.1; ctx.lineTo(Math.cos(b) * r * 0.7, Math.sin(b) * r * 0.68); } ctx.stroke();
    };
    sprout(p, G.k(0, 0.35), cx, cy, 0, () => {
    vcyl(p, cx, cy, 0, 5, 36, "#d8dce6", { top: "#c8ccd8", mat: { name: "ashlar", a: 0.4 }, bevel: true, topDecor: (c, r) => { chart(c, r); if (dm >= 2) { c.strokeStyle = "rgba(40,40,50,.8)"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(-r * 0.9, r * 0.2); c.lineTo(-r * 0.5, r * 0.35); c.lineTo(-r * 0.3, r * 0.7); if (dm >= 3) { c.moveTo(r * 0.8, -r * 0.1); c.lineTo(r * 0.45, r * 0.15); } c.stroke(); } }, decor: (ctx, at, pass) => { if (pass) lift(ctx, 0.4); } });
    vcyl(p, cx, cy - 2, 5, 10, 24, "#e2e6ee", { top: "#d0d4e0", mat: { name: "ashlar", a: 0.4 }, topDecor: (ctx, r) => { ctx.fillStyle = "#c0c4d4"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(232,200,96,.9)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0, TAU); ctx.stroke(); }, decor: (ctx, at, pass) => { if (pass) lift(ctx, 0.4); } });
    for (let i = 0; i < 3; i++) p.box(cx, cy + 36 + 4 - i * 4, 1 + i * 2.4, 11 - i, 3, 1 + i * 2.4, "#dde0ea", { mat: { name: "ashlar", a: 0.4 }, bevel: true });
    });
    // the owner's cloth down the steps
    if (G.k(0.7, 0.9) > 0.5) p.poly([[cx - 5, cy + 22, 10.1], [cx + 5, cy + 22, 10.1], [cx + 5, cy + 30, 10.1], [cx + 5, cy + 37, 5.6], [cx + 5, cy + 44, 0.3], [cx - 5, cy + 44, 0.3], [cx - 5, cy + 37, 5.6], [cx - 5, cy + 30, 10.1]], col, { ol: rgba(sh(col, -0.6), 0.8), frame: [[cx - 5, cy + 22, 10.1], [1, 0, 0], [0, 1, 0]], w: 10, h: 22, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = col; ctx.fillRect(0, 0, 10, 22); ctx.fillStyle = "rgba(240,214,150,.8)"; ctx.fillRect(1, 0, 0.6, 22); ctx.fillRect(8.4, 0, 0.6, 22); ctx.fillStyle = "rgba(255,240,200,.9)"; for (let y = 4; y < 22; y += 6) { ctx.beginPath(); ctx.moveTo(5, y - 1.4); ctx.lineTo(5.6, y); ctx.lineTo(5, y + 1.4); ctx.lineTo(4.4, y); ctx.fill(); } } });
    // the great spire and the lesser prisms round it
    // (the prisms break out of the dais one after another, the great spire last; damage cracks them, a shattered
    // stump where a lesser prism stood, its shards on the steps)
    for (const [i, [dx, dy, h, rr, lean, c]] of [[-14, -6, 26, 3.6, -0.5, "#c8e4ff"], [13, -8, 30, 3.8, 0.45, "#dccfff"], [-9, 8, 20, 3, -0.35, "#dccfff"], [11, 7, 22, 3.2, 0.4, "#c8e4ff"], [-4, -12, 34, 4, -0.15, tint], [5, 4, 18, 2.8, 0.25, tint]].entries()) {
      const k = G.k(0.2 + i * 0.05, 0.55 + i * 0.05), gone = dm >= 2 && i === 3 || dm >= 4 && i === 0;
      if (k > 0.05) crystal(p, cx + dx, cy - 2 + dy, 9, gone ? h * 0.3 : h * k, rr * (0.6 + 0.4 * k), c, { lean, a0: dx, cracked: dm >= 3 || gone, glint: !gone && dm < 2 });
    }
    const kS = G.k(0.45, 0.92);
    if (kS > 0.03) crystal(p, cx, cy - 2, 9, 82 * kS, 8.5 * (0.5 + 0.5 * kS), tint, { a0: 0.1, cracked: dm >= 4 });
    if (dm >= 3) p.seg(cx - 4, cy + 5.6, 40, cx - 1, cy + 6.2, 22, "rgba(30,24,50,.9)", 0.7, { db: 2 });              // a split up the spire
    for (const [x, y, a, i] of stones) if (y >= cy) stone(x, y, a, i, Math.abs(Math.cos(a)) < 0.5);
    const torn = [0, 0, 0.35, 0.6, 0.9][dm];
    for (const sd of [-1, 1]) banner(p, cx + sd * 18, cy + 40, 16, 6, 14, col, { rod: "#8a8478", g: G.k(0.75, 0.95), torn: sd < 0 ? torn : torn * 0.6 });
    for (const sd of [-1, 1]) sprout(p, G.k(0.6, 0.8), cx + sd * 21.6, cy + 40, 0, () => p.cap(cx + sd * 18 + sd * 3.6, cy + 40, 0, cx + sd * 18 + sd * 3.6, cy + 40, 17, 0.6, "#8a8478"));
    litter(p, cx, cy + 14, 38, 30, dm, 9, ["#c8e4ff", "#dccfff", tint, "#9a9888"], { petals: ["#e8f0ff", tint] });
  }
  const sanctumLights = (st) => { const tint = OB.hex(OB.mix(st.col, "#e8dcff", 0.42)); return yardLights(st, { full: true }).concat([L(SC.cx, SC.cy, 40, 70, tint, 0.7), L(SC.cx, SC.cy - 2, 88, 26, "#ffffff", 0.55), L(SC.cx, SC.cy + 2, 14, 40, "#c8e4ff", 0.4)]); };
  function sanctumLive(p, st) {
    const t = st.t, { cx, cy } = SC, sp = st.work ? 2.4 : 1, tint = OB.hex(OB.mix(st.col, "#e8dcff", 0.42)), dm = dmgOf(st);
    const fk = (1 - dm * 0.17) * (dm >= 3 ? 0.6 + 0.4 * Math.max(0, Math.sin(t * 7) * Math.sin(t * 2.3)) : 1);
    p.sort = false;
    yardLive(p, st, { full: true });
    p.glow(cx, cy, 40, 30, tint, (0.22 + 0.06 * Math.sin(t * 1.5)) * fk);
    p.glow(cx, cy - 2, 88, 10, "#ffffff", 0.5 * fk);
    for (let i = 0; i < 3 - (dm >= 3 ? 1 : 0) - (dm >= 4 ? 1 : 0); i++) {                                     // floating shards
      const a = t * 0.5 * sp + i * TAU / 3, x = cx + Math.cos(a) * 12, y = cy - 2 + Math.sin(a) * 8, z = 96 + Math.sin(t * 1.3 + i) * 3;
      crystal(p, x, y, z, 6, 1.3, i ? "#e0e8ff" : tint, { glint: false, lean: 0.2 }); p.glow(x, y, z + 3, 6, "#e8f0ff", 0.45);
    }
    const R = rng(3);
    for (let i = 0; i < 9; i++) { const a = R() * TAU + t * 0.15 * sp, d = 14 + R() * 18, x = cx + Math.cos(a) * d, y = cy - 6 + Math.sin(a) * d * 0.6, z = 70 + R() * 30; const tw = Math.max(0, Math.sin(t * 2.6 + i * 1.7)); if (tw > 0.2) p.at(x, y, z, (c) => { c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(255,255,255,${tw})`; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-2 * tw, 0); c.lineTo(2 * tw, 0); c.moveTo(0, -2 * tw); c.lineTo(0, 2 * tw); c.stroke(); }); }
    motes(p, t, 5, cx - 30, cx + 30, cy - 30, cy + 30, 8, 50, ["#d8e8ff", tint], 8);
    hurt(p, st, [[cx - 30, cy + 10, 20], [cx + 30, cy + 10, 20]]);
  }
  court("sanctum", { h: 100, body: sanctumBody, live: sanctumLive, lights: sanctumLights, hit: 26 }, { cy: 60 });

  // ================================================================ Brood Hollow (3x3)
  // A mossy hill burrowed into by a cave: cushions of moss over bare rock, great roots crawling down its flanks, ferns
  // and shelf-fungi, a dark mouth fringed with hanging roots and glowing toadstools. Silk cocoons hang in the mouth
  // (extra.cc: they glow as they ripen); in a twig nest on the threshold lie six brood pods, one per Brood charge
  // (extra.ch: full pods glow, the one refilling is dim, spent ones are husks). A totem painted in the owner's colours.
  const BH = { mouth: [48, 74], nest: [52, 96], pods: [], cocoons: [[40, 70, 24], [48, 69, 28], [56, 70, 23]] };
  function hollowBody(p, st) {
    const col = st.col, [mx, my] = BH.mouth, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    const bloom = OB.hex(OB.mix(col, "#f8e8ff", 0.3));
    yard(p, st);
    // the hill: rock heaved up out of the ground, then cushions of moss over it (flowering in the owner's tint),
    // browning and bare in patches with damage
    const MOSS = ["#1e2c10", "#34481c", "#4e6a28", "#6e8c36", "#9ab452"];
    sprout(p, G.k(0, 0.45), 50, 50, 0, () => {
      for (const [x, y, rx, ry, rz] of [[30, 46, 30, 26, 28], [70, 40, 30, 28, 40], [50, 34, 26, 20, 36], [16, 64, 16, 16, 20], [84, 62, 16, 18, 26], [62, 58, 22, 16, 30], [34, 60, 20, 14, 24]]) p.ell(x, y, rz * 0.35, rx, ry, rz, "#7a7666", { mat: { name: "fieldstone", a: 0.85 } });
    });
    for (const [x, y, z, rx, ry, sd] of [[30, 46, 24, 26, 16, 1], [70, 40, 36, 26, 20, 2], [50, 34, 34, 20, 14, 3], [16, 64, 16, 13, 10, 4], [84, 62, 22, 14, 12, 5], [62, 58, 26, 18, 12, 6], [34, 60, 20, 16, 10, 7]]) leafMass(p, x, y, z, rx, ry, MOSS, sd * 13, { leaf: 0.75, lobes: 7, flowers: sd % 2 ? null : [bloom, "#f0e8f8"], grow: G.k(0.3 + sd * 0.03, 0.7 + sd * 0.03), wilt });
    sprout(p, G.k(0.3, 0.6), 50, 50, 0, () => { for (const [x, y, z, rx, rz] of [[20, 52, 20, 7, 6], [78, 50, 34, 8, 7], [60, 44, 46, 6, 5], [86, 72, 14, 6, 6]]) p.ell(x, y, z, rx, rx * 0.8, rz, "#8e8a7c", { mat: { name: "fieldstone", a: 0.9 } }); });
    // the dark mouth, its fringe of roots and its lit threshold
    p.poly(Array.from({ length: 16 }, (_, i) => { const u = i / 15, a = Math.PI * u; return [mx - Math.cos(a) * 15, my + 6 - Math.sin(a) * 2, Math.sin(a) * 30]; }), "#0e0a08", {
      ol: "rgba(20,14,8,.9)", dp: [mx, my + 8, 10], frame: [[mx - 15, my + 6, 30], [1, 0, 0], [0, 0, -1]], w: 30, h: 30, decor: (ctx, pass) => {
        if (pass) return;
        const g = ctx.createRadialGradient(15, 26, 2, 15, 22, 22); g.addColorStop(0, "#2a1a10"); g.addColorStop(1, "#060404"); ctx.fillStyle = g; ctx.fillRect(0, 0, 30, 30);
      } });
    const kF = G.k(0.55, 0.8), kRo = G.k(0.25, 0.6);
    for (let i = 0; i < 11; i++) { const u = (i + 0.5) / 11, a = Math.PI * u, x = mx - Math.cos(a) * 14, z = Math.sin(a) * 29, L = 6 + (i * 7 % 5) * 2; gchain(p, [[x, my + 7, z], [x + 0.8, my + 7.4, z - L * 0.5], [x, my + 7.6, z - L]], 0.7, 0.3, "#6a4c30", { db: 4, ol: "rgba(30,20,10,.7)" }, kF); }
    for (const sd of [-1, 1]) for (const k of [0, 1]) barkChain(p, [[mx + sd * (32 - k * 8), my - 16 + k * 4, 36 - k * 4], [mx + sd * (24 - k * 2), my - 6, 33], [mx + sd * (18 + k * 2), my + 2, 24 - k * 3], [mx + sd * (15 + k * 3), my + 8, 12], [mx + sd * (19 + k * 4), my + 11, 4], [mx + sd * (23 + k * 5), my + 13, 0.4]].reverse(), 3 - k, 0.9, k ? "#7a5a3c" : "#94724e", { ol: "rgba(30,20,12,.8)" }, kRo);
    // silk cocoons in the mouth, bound with a thread of the owner's colour (one cut down and split with damage)
    if (G.k(0.7, 0.9) > 0.3) for (const [i, [x, y, z]] of BH.cocoons.entries()) {
      if (dm >= 3 && i === 1) { p.ell(x, y + 7, 1.2, 2, 1.6, 1.4, "#c8c4b8", { mat: { name: "fibre", a: 0.4 } }); p.ell(x + 0.6, y + 8, 2, 1, 0.6, 0.8, "#3a2a18", { ol: false, db: 1 }); continue; }
      p.seg(x, y + 6, z + 8, x, y + 6, z + 3, "rgba(240,240,230,.8)", 0.3); p.ell(x, y + 6, z, 1.8, 1.6, 3.2, "#e8e4d8", { mat: { name: "fibre", a: 0.4 }, db: 5 });
      p.band(x, y + 6, z, 1.85, 1.65, 3.25, 0, -0.4, 0.4, col, { ol: false, db: 5.1 });
    }
    // ferns, shelf fungi, glowing toadstools
    sprout(p, G.k(0.6, 0.85), 50, 80, 0, () => {
      for (const [x, y, a] of [[18, 84, -2.2], [80, 86, -0.9], [28, 78, -1.8], [70, 80, -1.3]]) fern(p, x, y, 9, a);
      for (const [x, y, z] of [[22, 54, 22], [26, 55, 18], [80, 56, 30], [83, 58, 26]]) p.ell(x, y + 5, z, 3, 2, 0.8, "#d8b070", { ol: "rgba(80,50,20,.7)" });
      for (const [i, [x, y, s]] of [[mx - 17, my + 10, 1.8], [mx - 20, my + 14, 1.3], [mx + 17, my + 11, 1.6], [mx + 21, my + 8, 1.2]].entries()) if (!(dm >= 2 && i === 1) && !(dm >= 4 && i === 2)) toad(p, x, y, s, i % 2 ? bloom : "#8ae8d0");
    });
    // the nest on the threshold with six brood pods (lit live by charge; torn-open husks with damage)
    const [nx, ny] = BH.nest; sprout(p, G.k(0.55, 0.8), nx, ny, 0, () => nest(p, nx, ny, 0, 11));
    BH.pods = [];
    const kPd = G.k(0.75, 0.95);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + 0.3, x = nx + Math.cos(a) * 5.4, y = ny + Math.sin(a) * 5, z = 3.2; BH.pods.push([x, y, z]);
      if (kPd < 0.05) continue;
      if (dm >= 3 && i % (dm >= 4 ? 2 : 3) === 0) { for (const sd of [-1, 1]) p.ell(x + sd * 1.1, y, 1.6, 1.3, 1.6, 1.4, "#a87060", { ol: "rgba(60,30,20,.8)" }); p.ell(x, y, 1.2, 0.9, 0.9, 0.4, "#2a140a", { ol: false, db: 1 }); continue; }
      p.ell(x, y, z * kPd, 2.3 * kPd, 2 * kPd, 2.8 * kPd, "#d89a80", { spec: true }); p.band(x, y, z * kPd, 2.32 * kPd, 2.02 * kPd, 2.82 * kPd, 1, -0.3, 0.3, sh(col, 0.15), { ol: false });
    }
    // the totem: a carved post in the owner's colours, antlers on top
    const tx = 18, ty = 96;
    sprout(p, G.k(0.5, 0.8), tx, ty, 0, () => {
    vcyl(p, tx, ty, 0, 26, 2.6, "#8a6a48", { r1: 2.2, top: "#6a4c30", mat: { name: "bark", a: 0.5 }, decor: (ctx, at, pass) => { if (pass) return; for (const z of [22, 15, 8]) at(0, z, (c) => { c.fillStyle = col; c.fillRect(-4, 0, 8, 2.2); c.fillStyle = "#f0e8d0"; c.fillRect(-4, 2.6, 8, 0.8); }); at(0, 19.5, (c) => { c.fillStyle = "#1a1008"; c.fillRect(-1.6, 0, 1, 1); c.fillRect(0.6, 0, 1, 1); }); } });
    for (const sd of [-1, 1]) if (!(dm >= 3 && sd > 0)) p.chain([[tx + sd * 1, ty, 26], [tx + sd * 4, ty, 30], [tx + sd * 5, ty - 1, 35]], 0.6, 0.3, "#e6dcc0");
    });
    const gB = G.k(0.75, 0.95);
    banner(p, 80, 92, 22, 6.5, 18, col, { rod: "#6a4c30", g: gB, torn }); if (gB > 0.05) p.cap(80, 92, 0, 80, 92, 23, 0.6, "#6a4c30");
    banner(p, 40, 84, 36, 5.5, 14, col, { rod: "#6a4c30", yaw: 0.2, g: gB, torn: torn * 0.7 }); banner(p, 58, 84, 36, 5.5, 14, col, { rod: "#6a4c30", yaw: -0.2, g: gB, torn });
    litter(p, 50, 88, 36, 18, dm, 11, MOSS, { petals: [bloom, "#d8b070"] });
  }
  const hollowLights = (st) => yardLights(st).concat([L(BH.mouth[0], BH.mouth[1] + 8, 10, 34, "#ffb060", 0.6, true), L(BH.nest[0], BH.nest[1], 4, 22, "#ffb070", 0.5),
    L(BH.mouth[0] - 19, BH.mouth[1] + 11, 3, 12, "#8ae8d0", 0.4), L(BH.mouth[0] + 19, BH.mouth[1] + 10, 3, 12, OB.hex(OB.mix(st.col, "#f8e8ff", 0.3)), 0.4)]);
  function hollowLive(p, st) {
    const t = st.t, x = st.extra || {}, ch = x.ch == null ? 6 : x.ch, cc = x.cc == null ? 2 : x.cc, dm = dmgOf(st);
    p.sort = false;
    yardLive(p, st);
    p.glow(BH.mouth[0], BH.mouth[1] + 6, 8, 16, "#ffb060", 0.18 * (1 - dm * 0.15));
    for (const [i, [px, py, pz]] of BH.pods.entries()) {
      const full = i < Math.floor(ch), part = i === Math.floor(ch) ? ch % 1 : 0;
      if (full) p.glow(px, py, pz, 4.5, "#ffb070", 0.55 + 0.15 * Math.sin(t * 2.5 + i));
      else if (part > 0 || i === Math.floor(ch)) p.glow(px, py, pz, 3, "#ffb070", 0.15 + 0.2 * part);
      else p.glow(px, py, pz, 2, "#402010", 0.0);
    }
    for (const [i, [cx, cy, cz]] of BH.cocoons.entries()) if (i < cc) p.glow(cx, cy + 6, cz, 4, "#fff0c0", 0.4 + 0.2 * Math.sin(t * 1.7 + i));
    for (let i = 0; i < 2; i++) { const bl = Math.sin(t * 0.7 + i * 2) > 0.92 ? 0 : 1; if (bl) for (const sd of [-1, 1]) p.glow(BH.mouth[0] - 5 + i * 10 + sd * 1.2, BH.mouth[1] + 4, 6 + i * 3, 1.4, "#ffd040", 0.8); }
    hurt(p, st, [[30, 46, 34], [70, 40, 50], [18, 96, 20]]);
  }
  court("hollow", { keep: BH, h: 80, body: hollowBody, live: hollowLive, lights: hollowLights, hit: 24 }, { cy: 56 });

  // ================================================================ Primal Den (3x3)
  // The alpha's lair: the skull of some colossal horned beast lies at the foot of a mossy crag, its gaping jaws the
  // doorway, war-paint in the owner's colour on its brow. Behind it giant ribs arch over a lodge of stitched hides.
  // Bones litter the trampled ground; a drying frame holds a painted hide; a claw-scored post hangs with teeth; a fire
  // smoulders. live: eyes burning in the dark of the jaws (the sockets flare while it works), the fire and its smoke.
  const DN = { sk: [48, 84, 20], fire: [80, 108] };
  function denBody(p, st) {
    const col = st.col, [sx, sy, sz] = DN.sk, BONE = "#ece2c8", G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    yard(p, st, { paint: (ctx, pass) => { if (!pass) { ctx.fillStyle = "rgba(80,60,36,.45)"; ctx.beginPath(); ctx.ellipse(48, 96, 38, 30, 0, 0, TAU); ctx.fill(); } } });
    // the crag behind (heaved up first, then its moss)
    sprout(p, G.k(0, 0.4), 48, 34, 0, () => {
      for (const [x, y, rx, ry, rz] of [[22, 36, 22, 20, 30], [74, 34, 24, 20, 36], [48, 28, 22, 16, 40]]) p.ell(x, y, rz * 0.3, rx, ry, rz, "#7e7a6c", { mat: { name: "fieldstone", a: 0.85 } });
    });
    for (const [x, y, z, rx, ry, sd] of [[22, 34, 24, 17, 11, 1], [74, 32, 30, 18, 12, 2], [48, 26, 34, 16, 10, 3]]) leafMass(p, x, y, z, rx, ry, ["#1e2c10", "#34481c", "#4e6a28", "#6e8c36", "#9ab452"], sd * 17, { leaf: 0.7, lobes: 6, sparse: true, grow: G.k(0.3, 0.7), wilt });
    // the hide lodge (its hides banded in the owner's colour) and the ribs arching over it, one after another
    const kLo = G.k(0.2, 0.55);
    if (kLo > 0.03) leafSpire(p, 48, 52, 0, 26 * (0.7 + 0.3 * kLo), 34 * kLo, "#a88058", { prof: DOME, rim: "#6a4c30", accent: col, every: 3, wilt: dm >= 2 ? wilt * 0.5 : 0 });
    for (let i = 0; i < 5; i++) {
      const y = 36 + i * 8, s = 1 - Math.abs(i - 2) * 0.12, kr = G.k(0.35 + i * 0.04, 0.6 + i * 0.04);
      if (dm >= 3 && i === 3) { gchain(p, [[48 - 30 * s, y, 0], [48 - 30 * s, y, 22 * s], [48 - 18 * s, y, 40 * s]], 2.6, 2, BONE, { ol: "rgba(70,60,40,.8)" }, kr); continue; }   // (a rib snapped)
      gchain(p, [[48 - 30 * s, y, 0], [48 - 30 * s, y, 22 * s], [48 - 18 * s, y, 40 * s], [48, y, 44 * s], [48 + 18 * s, y, 40 * s], [48 + 30 * s, y, 22 * s], [48 + 30 * s, y, 0]].map(([a, b, c], k) => [a, b + Math.sin(k) * 1.2, c]), 2.6, 2, BONE, { ol: "rgba(70,60,40,.8)" }, kr);
    }
    gchain(p, Array.from({ length: 6 }, (_, i) => [48, 30 + i * 8, 46 - Math.abs(i - 2.5) * 1.5]), 2.6, 2.4, "#d8ceb2", {}, G.k(0.55, 0.75));    // the spine
    // the skull, risen out of the earth
    sprout(p, G.k(0.4, 0.82), sx, sy, 0, () => {
    // the skull: cranium, brow with war-paint, sockets, snout, horns, jaws with fangs, the dark doorway between
    p.ell(sx, sy - 6, sz + 2, 17, 13, 16, BONE, { mat: { name: "bonegrain", a: 0.8 } });
    for (const dx of [-4.5, 0, 4.5]) p.band(sx, sy - 6, sz + 2, 17.1, 13.1, 16.1, 0, dx - 1, dx + 1, col, { ol: false, dp: [sx, sy + 4, sz + 8] });
    p.ell(sx, sy + 2, sz - 4, 11, 10, 9, BONE, { mat: { name: "bonegrain", a: 0.8 } });
    for (const sd of [-1, 1]) {
      p.ell(sx + sd * 7, sy + 4, sz + 6, 4.2, 2, 3.4, "#120a06", { ol: "rgba(60,50,30,.8)" });
      const horn = [[sx + sd * 13, sy - 6, sz + 10], [sx + sd * 26, sy - 4, sz + 12], [sx + sd * 33, sy + 2, sz + 22], [sx + sd * 31, sy + 6, sz + 32]];
      p.chain(dm >= 3 && sd > 0 ? horn.slice(0, 3) : horn, 4, dm >= 3 && sd > 0 ? 2.4 : 0.8, "#e8dcc0", { ol: "rgba(70,60,40,.8)" });     // (a horn snapped off)
      if (G.k(0.8, 1) > 0.5) p.band(sx + sd * 29, sy - 1, sz + 16, 3.4, 3.4, 3.4, 0, -0.8, 0.8, col, { ol: false });                 // the owner's binding on each horn
      for (let k = 0; k < 3; k++) p.band(sx + sd * 22, sy - 4, sz + 13, 3.6, 3.6, 3.6, 0, -0.5 + k, k, "#a89878", { ol: false });
    }
    for (const sd of [-1, 1]) p.ell(sx + sd * 2.2, sy + 11, sz - 4, 1.4, 1, 2, "#1a1008", { ol: false });
    // the open jaws: the doorway is the dark between them
    p.ell(sx, sy + 8, 7, 12, 4, 8, "#0c0806", { ol: "rgba(40,30,20,.9)" });
    for (let i = 0; i < 7; i++) { const x = sx - 10 + i * 3.3; cone(p, x, sy + 11, 15 - Math.abs(i - 3) * 0.5, 9 - (i % 2) * 2, 1.2, BONE, { dp: [x, sy + 13, 12] }); }
    p.ell(sx, sy + 9, 1.8, 14, 7, 2.6, BONE, { mat: { name: "bonegrain", a: 0.8 } });
    for (let i = 0; i < 6; i++) { if (dm >= 2 && i === 2 || dm >= 4 && i === 4) continue; const x = sx - 9 + i * 3.6; p.cap(x, sy + 13, 2.5, x, sy + 13.4, 7.5 - (i % 2) * 2, 1, BONE, { r1: 0.15 }); }
    if (dm >= 2) { p.seg(sx - 6, sy + 4.5, sz + 16, sx - 2, sy + 6, sz + 11, "rgba(40,28,16,.9)", 0.5, { db: 3 }); p.seg(sx - 2, sy + 6, sz + 11, sx - 3, sy + 7, sz + 8, "rgba(40,28,16,.9)", 0.4, { db: 3 }); }
    if (dm >= 3) p.seg(sx + 9, sy + 3, sz + 14, sx + 12, sy + 4, sz + 8, "rgba(40,28,16,.9)", 0.5, { db: 3 });
    });
    // the yard: bones, a drying frame with a painted hide, a claw-scored post hung with teeth, the fire (put up last)
    sprout(p, G.k(0.7, 0.95), 48, 96, 0, () => {
    for (const [x0, y0, x1, y1] of [[20, 100, 30, 106], [62, 112, 70, 108], [36, 112, 40, 118], [74, 96, 84, 98]]) bone(p, x0, y0, 0.9, x1, y1, 0.9, 0.7);
    p.ball(26, 112, 1.8, 2.2, BONE); p.ell(26.6, 113.6, 2, 0.6, 0.4, 0.6, "#1a1008", { ol: false });
    for (const sd of [-1, 1]) p.cap(14 + sd * 7, 78, 0, 14 + sd * 7, 78, 24, 0.8, "#7a5a38");
    p.cap(5, 78, 23, 23, 78, 23, 0.7, "#7a5a38"); p.cap(5, 78, 4, 23, 78, 4, 0.6, "#7a5a38");
    p.poly([[8, 78.5, 22], [20, 78.5, 22], [21, 78.5, 13], [19, 78.5, 6], [9, 78.5, 6], [7, 78.5, 13]], "#c8a070", { frame: [[7, 78.5, 22], [1, 0, 0], [0, 0, -1]], w: 14, h: 16, mat: { name: "grain", a: 0.25 }, decor: (ctx, pass) => { if (pass) return; ctx.strokeStyle = col; ctx.lineWidth = 1.2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(4 + k * 3, 3); ctx.quadraticCurveTo(5 + k * 3, 8, 3.5 + k * 3, 13); ctx.stroke(); } ctx.strokeStyle = "rgba(60,40,20,.6)"; ctx.lineWidth = 0.35; ctx.setLineDash([0.8, 0.8]); ctx.strokeRect(0.6, 0.6, 12.8, 14.8); ctx.setLineDash([]); } });
    vcyl(p, 86, 80, 0, 22, 2.4, "#8a6a48", { r1: 2, top: "#6a4c30", mat: { name: "bark", a: 0.5 }, decor: (ctx, at, pass) => { if (pass) return; for (let k = 0; k < 3; k++) at(-0.2 + k * 0.2, 14 - k, (c) => { c.strokeStyle = "#3a2414"; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-0.4, 0); c.lineTo(0.4, 6); c.stroke(); }); } });
    for (let k = 0; k < 4; k++) { p.seg(86 - 1.5 + k, 82.4, 20, 86 - 1.5 + k, 82.4, 16 - k, "rgba(40,28,16,.8)", 0.25); cone(p, 86 - 1.5 + k, 82.4, 15.6 - k, 13 - k, 0.5, BONE, {}); }
    });
    banner(p, 86, 81, 19, 5, 13, col, { yaw: 0, rod: "#7a5a38", g: G.k(0.8, 0.95), torn });
    const [fx, fy] = DN.fire;
    sprout(p, G.k(0.75, 0.95), fx, fy, 0, () => {
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; p.ell(fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 1, 1.8, 1.5, 1.3, "#8a8678", { mat: { name: "fieldstone", a: 0.6 } }); }
    for (const a of [0.4, 1.9, 3.3]) p.cap(fx + Math.cos(a) * 3.6, fy + Math.sin(a) * 3.6, 0.8, fx - Math.cos(a) * 0.6, fy - Math.sin(a) * 0.6, 3, 0.8, "#4a3020");
    p.ell(fx, fy, 1.2, 2.6, 2.4, 1, G.on ? "#4a3020" : "#ff8a3a", { emit: !G.on, ol: false });
    });
    for (const [x, sd] of [[14, -1], [82, 1]]) { const g = G.k(0.7, 0.9); banner(p, x, 64, 34, 7, 20, col, { rod: "#7a5a38", yaw: sd * 0.2, g, torn: sd < 0 ? torn : torn * 0.6 }); sprout(p, g, x, 63, 0, () => { p.cap(x, 63, 0, x, 63, 35, 0.8, "#7a5a38"); p.ball(x, 63, 36, 1.3, BONE); }); }
    litter(p, 48, 100, 36, 18, dm, 13, ["#1e2c10", "#34481c", "#a88058", BONE], { bark: BONE });
  }
  const denLights = (st) => yardLights(st).concat([L(DN.sk[0], DN.sk[1] + 6, DN.sk[2] + 6, 26, "#ff6a20", 0.5 + (st.work ? 0.3 : 0)), L(DN.fire[0], DN.fire[1], 4, 40, "#ff8030", 0.8, true),
    L(DN.sk[0], DN.sk[1] + 10, 5, 24, "#ff9a40", 0.35, true)]);
  function denLive(p, st) {
    const t = st.t, [sx, sy, sz] = DN.sk, [fx, fy] = DN.fire, fl = 0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 5.3), dm = dmgOf(st);
    p.sort = false;
    yardLive(p, st);
    const k = (st.work ? 1 : 0.55) * (1 - dm * 0.12);
    for (const sd of [-1, 1]) { p.glow(sx + sd * 7, sy + 5, sz + 6, 5 + k * 3, "#ff6a20", 0.3 + 0.35 * k); p.glow(sx + sd * 7, sy + 5, sz + 6, 1.4, "#ffe080", 0.8 * k); }
    for (const sd of [-1, 1]) p.glow(sx + sd * 3.2, sy + 9, 6, 1.3, "#ffd040", Math.sin(t * 0.6) > 0.9 ? 0 : 0.9);
    p.glow(sx, sy + 9, 5, 12, "#ff9a40", 0.15);
    p.glow(fx, fy, 3, 10 + fl * 3, "#ff8030", 0.4 + 0.2 * fl); p.glow(fx, fy, 4, 3, "#ffe0a0", 0.6 * fl);
    p.puffs(fx, fy, 6, t, 3, { rise: 30, size: 2.4, dark: true, rate: 0.25, drift: 8 });
    hurt(p, st, [[22, 36, 30], [74, 34, 36], [48, 52, 34]]);
  }
  court("den", { h: 80, body: denBody, live: denLive, lights: denLights, hit: 24 }, { cy: 60 });

  // ================================================================ thorny parts
  // a serrated leaf lying out from (x, y, z) along angle a, l long, w wide, its tip curling up by rise; thorn teeth
  // along its edges, a pale midrib (o.vein: a sap vein in that colour instead), side veins
  function spikyLeaf(p, x, y, z, a, l, w, rise, c, o) {
    o = o || {};
    if (o.wilt) { c = OB.hex(OB.mix(c, "#7a5a28", o.wilt)); rise = rise * (1 - o.wilt * 0.9) - o.wilt * 2; }
    if (o.grow != null) { if (o.grow <= 0.03) return; l *= o.grow; w *= 0.4 + 0.6 * o.grow; rise *= o.grow; }
    const N = 9, up = [], dn = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, hw = w * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.75), zz = rise * u * u;
      const tooth = i % 2 && i < N ? 1.35 : 1;
      up.push([u * l, -hw * tooth, zz]); dn.unshift([u * l, hw * tooth, zz]);
    }
    p.push(); p.tr(x, y, z); p.rz(a);
    const lt = sh(c, 0.35), dk = sh(c, -0.4), vein = o.vein, under = o.under;
    p.poly(up.concat(dn), c, { back: under ? sh(OB.hex(OB.mix(under, c, 0.25)), -0.15) : dk, ol: rgba(sh(c, -0.7), 0.9), lw: 0.35, frame: [[0, -w * 1.4, 0], [1, 0, 0], [0, 1, 0]], w: l, h: w * 2.8, dp: o.dp, db: o.db,
      decor: (ctx, pass) => {
        if (pass) { if (vein) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = rgba(vein, 0.5); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(0, w * 1.4); ctx.lineTo(l * 0.9, w * 1.4); ctx.stroke(); ctx.restore(); } return; }
        const g = ctx.createLinearGradient(0, 0, 0, w * 2.8); g.addColorStop(0, lt); g.addColorStop(0.5, c); g.addColorStop(1, dk);
        ctx.fillStyle = g; ctx.fillRect(0, 0, l, w * 2.8);
        if (under) { const b = ctx.createLinearGradient(0, 0, l * 0.45, 0); b.addColorStop(0, rgba(under, 0.75)); b.addColorStop(1, rgba(under, 0)); ctx.fillStyle = b; ctx.fillRect(0, 0, l * 0.45, w * 2.8); }   // (the owner's colour flushing up from the base)
        ctx.strokeStyle = rgba(sh(c, 0.55), 0.8); ctx.lineWidth = 0.35;
        for (let u = 0.15; u < 0.9; u += 0.14) { ctx.beginPath(); ctx.moveTo(u * l, w * 1.4); ctx.lineTo(u * l + w * 0.6, w * 0.6); ctx.moveTo(u * l, w * 1.4); ctx.lineTo(u * l + w * 0.6, w * 2.2); ctx.stroke(); }
        ctx.strokeStyle = vein || sh(c, 0.6); ctx.lineWidth = vein ? 0.8 : 0.5; ctx.beginPath(); ctx.moveTo(0, w * 1.4); ctx.lineTo(l * 0.95, w * 1.4); ctx.stroke();
      } });
    for (let i = 1; i < N; i += 2) for (const [q, s] of [[up[i], -1], [dn[N - i], 1]]) p.cap(q[0], q[1], q[2], q[0] + 1.2, q[1] + s * 1.4, q[2] + 0.4, 0.35, "#efe2c0", { r1: 0.05, ol: false });
    p.pop();
  }
  // a thorny cane: a chain along pts with hooked thorns every few px, o.sap: a glowing sap line in that colour
  function cane(p, pts, r0, r1, c, o) {
    o = o || {};
    p.chain(pts, r0, r1, c, { ol: rgba(sh(c, -0.7), 0.9), lw: 0.35 });
    const R = rng(o.seed || 7);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / (o.every || 5)));
      for (let k = 0; k < n; k++) {
        const u = (k + R()) / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u, ang = R() * TAU, r = r0 + (r1 - r0) * (i + u) / (pts.length - 1);
        p.cap(x + Math.cos(ang) * r * 0.8, y + Math.sin(ang) * r * 0.8, z, x + Math.cos(ang) * (r + 2.2), y + Math.sin(ang) * (r + 2.2), z + 1, 0.45, o.thorn || "#e8dcb8", { r1: 0.05, ol: false });
      }
    }
  }
  // a wild rose: five petals round a gold heart (o.open 0..1)
  function rose(p, x, y, z, r, c) {
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; p.ell(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.5, z + 0.2, r * 0.55, r * 0.48, r * 0.22, c, { ol: rgba(sh(c, -0.6), 0.8), lw: 0.3 }); }
    p.ell(x, y, z + 0.5, r * 0.3, r * 0.28, r * 0.2, "#f0d050", { ol: false });
  }
  // a cone of quads along +x from (x0, r0) to (x1, r1): the outside c, the inside back (a trumpet, a gullet)
  function trumpetX(p, x0, x1, r0, r1, c, back, n, o) {
    n = n || 12; o = o || {};
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, b = (i + 1) / n * TAU, P = (x, r, t) => [x, Math.cos(t) * r, Math.sin(t) * r];
      p.poly([P(x0, r0, a), P(x0, r0, b), P(x1, r1, b), P(x1, r1, a)], c, Object.assign({ back, ol: rgba(sh(c, -0.7), 0.6), lw: 0.3 }, o));
    }
  }

  // ================================================================ Thornspitter (2x2, a tall turret)
  // A rooted thorn-cannon: a rosette of great serrated, thorn-edged leaves round a twisted briar stalk, crowned by an
  // armoured seed-pod head on leafy sepals; the flared, thorn-toothed gullet (the turret) turns to its target and spits
  // volleys of thorns, the pod swelling as it fires. Sap veins glow in the owner's colour; spent thorns litter the
  // ground; the owner's banners stand at the yard's front.
  const TS = { cx: 32, cy: 48, top: 46 };
  function spitBody(p, st) {
    const col = st.col, { cx, cy, top } = TS, R = rng(11), G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    yard(p, st);
    // the rosette: green, the owner's colour flushing up from each leaf's base and under it; browning, drooping and
    // torn away with damage
    const kL = G.k(0, 0.5);
    for (let i = 0; i < 9; i++) { if (dm >= 3 && i % 4 === 1 || dm >= 4 && i % 3 === 0) continue; const a = i / 9 * TAU + 0.35, l = 15 + (i % 3) * 3; spikyLeaf(p, cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, 1 + (i % 2), a, l, 4.2 + (i % 2) * 0.8, 6 + (i % 3) * 2, i % 2 ? "#3e7030" : "#4a8036", { vein: col, under: col, grow: kL, wilt: wilt * (i % 2 ? 1 : 0.7) }); }
    if (G.k(0.85, 1) > 0.5) for (let i = 0; i < 12; i++) { const x = cx + (R() - 0.5) * 50, y = cy + 8 + R() * 26; p.cap(x, y, 0.5, x + (R() - 0.5) * 4, y + (R() - 0.5) * 3, 0.7, 0.4, "#d8c8a0", { r1: 0.05, ol: false }); }
    // the twisted briar stalk: two canes winding round each other, a sap vein spiralling up them (it pushes up
    // after the rosette; split bark bleeding sap with damage)
    const kS = G.k(0.15, 0.7);
    sprout(p, kS, cx, cy, 0, () => {
      const tw = (ph) => Array.from({ length: 8 }, (_, i) => { const u = i / 7, a = ph + u * 5; return [cx + Math.cos(a) * 2.6 * (1 - u * 0.3), cy + Math.sin(a) * 2.2, u * (top - 3)]; });
      cane(p, tw(0), 4.4, 3.2, "#7a8a3a", { seed: 3, every: 4 }); cane(p, tw(Math.PI), 4, 3, "#6a7a32", { seed: 5, every: 4 });
      p.chain(Array.from({ length: 14 }, (_, i) => { const u = i / 13, a = u * 9; return [cx + Math.cos(a) * 4.6, cy + Math.sin(a) * 4, 3 + u * (top - 8)]; }), 0.7, 0.6, dm >= 3 ? sh(col, -0.35) : col, { ol: false, emit: dm < 3 });
      if (dm >= 2) for (const [z, dx] of dm >= 4 ? [[14, -1], [26, 1.5], [34, -0.5]] : dm >= 3 ? [[14, -1], [26, 1.5]] : [[20, 0.5]]) { p.seg(cx + dx, cy + 4.6, z + 4, cx + dx + 0.8, cy + 4.8, z - 2, "#1a0e04", 0.8, { db: 3 }); p.seg(cx + dx + 0.8, cy + 4.9, z - 2, cx + dx + 0.6, cy + 5, z - 6, "#ffb040", 0.45, { db: 3.1, emit: true }); }
      // leafy sepals cradling the head
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; spikyLeaf(p, cx, cy, top - 4, a, 10, 3, 5, "#5a8a3a", { under: col, wilt: wilt * 0.8 }); }
    });
    for (const sd of [-1, 1]) { const g = G.k(0.75, 0.95); banner(p, cx + sd * 25, 74, 22, 6, 16, col, { rod: "#6a4c30", g, torn: sd < 0 ? torn : torn * 0.6 }); sprout(p, g, cx + sd * 25, 74, 0, () => p.cap(cx + sd * 25 - sd * 0.1, 74, 0, cx + sd * 25, 74, 23, 0.6, "#6a4c30")); }
    litter(p, cx, cy + 14, 24, 14, dm, 15, ["#2a4a1c", "#3e7030", "#4a8036", "#7a8a3a"], { petals: [col, "#d8c8a0"] });
  }
  // the maw's light: a faint glow of the owner's sap always, a flash of green-gold for a moment after each volley
  // (st.since: seconds since its last shot), out along its aim
  function spitLights(st) {
    const { cx, cy, top } = TS, a = st.aim || 0, hz = top + 8, f = st.since == null ? 99 : st.since;
    const ls = yardLights(st).concat([L(cx, cy, 20, 20, st.col, 0.35), L(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, hz, 18, "#c8ff80", 0.25)]);
    if (f < 0.4) ls.push(L(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, hz, 46, "#d8ff90", 0.95 * (1 - f / 0.4)));
    return ls;
  }
  function spitTurret(p, st) {
    const col = st.col, firing = st.pose === "attack", f = firing ? st.f : 1;
    const swell = firing ? 1 + 0.1 * Math.max(0, 1 - f * 3) : 1, flare = firing ? 1 + 0.25 * Math.max(0, 1 - f * 2) : 1;
    p.ry(-0.12); p.sc(1.25);
    // the armoured seed-pod: rows of plates, each tipped with a spine, the seams in the owner's colour
    p.ell(-3, 0, 1, 10 * swell, 9 * swell, 9.5 * swell, "#5e8a34", { mat: { name: "moss", a: 0.3 }, spec: true });
    for (let r = 0; r < 4; r++) {
      const x = -10 + r * 3.4;
      p.band(-3, 0, 1, 10.1 * swell, 9.1 * swell, 9.6 * swell, 0, x - 3 - 0.45, x - 3 + 0.45, r % 2 ? "#3a6020" : col, { ol: false });
      const rr = Math.sqrt(Math.max(0, 1 - ((x + 0.5) / 10) ** 2));
      for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + r * 0.45, cy = Math.cos(a) * 9 * rr * swell, cz = Math.sin(a) * 9.5 * rr * swell + 1; if (cz < -4) continue; p.cap(x - 2.5, cy, cz, x - 4.2, cy * 1.18, cz * 1.18 + 0.6, 0.55, "#e8dcb8", { r1: 0.05, ol: false }); }
    }
    // the flared gullet with its ring of thorn teeth, dark and wet inside
    trumpetX(p, 4.5, 12 * flare, 5, 7.2 * flare, "#6a9a3c", "#4a0c10", 12);
    p.poly(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [6, Math.cos(a) * 5.3, Math.sin(a) * 5.3]; }), "#1a0406", { ol: false });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, r = 7 * flare; p.cap(12 * flare, Math.cos(a) * r, Math.sin(a) * r, 11 * flare, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0.65, "#f0e4c4", { r1: 0.06, ol: false }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; p.cap(4.5, Math.cos(a) * 5, Math.sin(a) * 5, 8.5, Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0.5, col, { ol: false, r1: 0.4 }); }
    p.mark("muzzle", 13 * flare, 0, 0);
    if (firing && f < 0.35) p.glow(12, 0, 0, 9, "#d8ff90", 0.8 * (1 - f / 0.35), { db: 90 });
  }
  function spitLive(p, st) {
    p.sort = false;
    yardLive(p, st);
    const t = st.t, dm = dmgOf(st);
    p.glow(TS.cx, TS.cy, 18, 9, st.col, (0.12 + 0.06 * Math.sin(t * 2)) * (1 - dm * 0.2));
    hurt(p, st, [[TS.cx, TS.cy, 30], [TS.cx, TS.cy, 50]]);
  }
  court("thornspitter", { h: 70, tall: true, body: spitBody, live: spitLive, lights: spitLights, hit: 24,
    turret: { at: [TS.cx, TS.cy, TS.top + 8], r: 26, h: 24, draw: spitTurret, attack: { n: 3, dur: 0.3 } } });

  // ================================================================ Quillspire (watcher, 2x2, a tall turret)
  // A barbed living spire: a bulb-footed cone of overlapping bark scales, each tipped with a spine, spiral seams glowing
  // in the owner's colour, clawed roots gripping the earth. Amber slit eyes open between the scales and scan for the
  // hidden (it is a detector); its crown (the turret) is a quiver of long barbed quills cocked at the sky, leaning
  // toward its quarry; those it has just loosed regrow from stubs before the next volley.
  const QS = { cx: 32, cy: 46, h: 62, eyes: [[0.1, 40], [-0.45, 28], [0.5, 22], [-0.1, 14], [0.75, 44]] };
  const BULB = [[0, 0.82], [0.1, 1], [0.22, 0.96], [0.4, 0.78], [0.6, 0.56], [0.8, 0.36], [1, 0.22]];
  function quillBody(p, st) {
    const col = st.col, { cx, cy } = QS, R0 = 15, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    const kH = G.k(0.15, 0.75), h = QS.h * kH, full = kH > 0.97;
    yard(p, st);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2, l = 15 + (i % 2) * 5; gchain(p, [[cx + Math.cos(a) * 9, cy + Math.sin(a) * 8, 8], [cx + Math.cos(a) * (l - 4), cy + Math.sin(a) * (l - 4) * 0.95, 2.5], [cx + Math.cos(a) * l, cy + Math.sin(a) * l, 0.3], [cx + Math.cos(a + 0.25) * (l + 3), cy + Math.sin(a + 0.25) * (l + 3), 0.2]], 3, 0.5, "#7a5a3a", { ol: "rgba(30,20,10,.8)" }, G.k(0, 0.35)); }
    if (kH < 0.03) return;
    leafSpire(p, cx, cy, 0, R0 * (0.6 + 0.4 * kH), h, "#c89a62", { prof: BULB, rim: "#5a3e26", lift: 0.6, accent: col, every: 5, wilt: wilt * 0.7 });
    // spines from the scales (snapped off with damage), the spiral seams in the owner's colour, split bark
    if (G.k(0.6, 0.9) > 0.5) for (let i = 0; i < 34; i++) {
      const u = 0.06 + (i / 34) * 0.86, a = i * 2.4, rr = R0 * prof(BULB, u), z = u * h;
      if (Math.sin(a) < -0.5 || (dm >= 2 && i % (7 - dm) === 0)) continue;
      p.cap(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z, cx + Math.cos(a) * (rr + 4), cy + Math.sin(a) * (rr + 4), z + 1.5, 0.45, "#efe4c8", { r1: 0.05, ol: false });
    }
    for (const ph of [0, Math.PI]) gchain(p, Array.from({ length: 18 }, (_, i) => { const u = 0.04 + i / 17 * 0.9, a = ph + u * 7, rr = R0 * prof(BULB, u) + 0.4; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, u * h]; }), 0.8, 0.5, dm >= 3 ? sh(col, -0.35) : col, { ol: false, emit: dm < 3 }, G.k(0.5, 0.9));
    if (dm >= 2) for (const [a0, z, L] of [[0.3, 30, 12], [-0.6, 18, 9], [0.9, 44, 8]].slice(0, dm - 1)) {
      const a = Math.PI / 2 + a0, rr = R0 * prof(BULB, z / QS.h) + 0.5, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      p.seg(x, y, z + L / 2, x + 1, y + 0.3, z, "#1a0c04", 0.9, { db: 4 }); p.seg(x + 1, y + 0.3, z, x + 0.4, y + 0.4, z - L / 2, "#1a0c04", 0.7, { db: 4 });
      p.seg(x + 0.6, y + 0.5, z - 1, x + 0.7, y + 0.6, z - L * 0.6, "#ffb040", 0.4, { db: 4.1, emit: true });
    }
    // amber slit eyes between the scales (on the faces the viewer sees)
    if (full) for (const [a0, z] of QS.eyes) { const a = Math.PI / 2 + a0, rr = R0 * prof(BULB, z / h) + 0.3; p.ell(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z, 2.4, 1.2, 1.4, "#1a0c04", { ol: false }); }
    for (const sd of [-1, 1]) { const g = G.k(0.75, 0.95); banner(p, cx + sd * 24, 70, 22, 6, 16, col, { rod: "#6a4c30", g, torn: sd < 0 ? torn : torn * 0.6 }); sprout(p, g, cx + sd * 24, 70, 0, () => p.cap(cx + sd * 24, 70, 0, cx + sd * 24, 70, 23, 0.6, "#6a4c30")); }
    litter(p, cx, cy + 14, 24, 14, dm, 17, ["#5a3e26", "#c89a62", "#8a6a44", "#efe4c8"], { bark: "#c89a62" });
  }
  // the eyes' amber light, and the crown flaring for a moment after each volley (st.since)
  function quillLights(st) {
    const { cx, cy, h } = QS, f = st.since == null ? 99 : st.since, dm = dmgOf(st);
    const ls = yardLights(st).concat([L(cx, cy + 14, 30, 26, "#ffb030", 0.45 * (1 - dm * 0.15)), L(cx, cy, h * 0.5, 22, st.col, 0.3), L(cx, cy, h + 20, 16, "#fff0c0", 0.25)]);
    if (f < 0.45) ls.push(L(cx, cy, h + 24, 44, "#fff0c0", 0.9 * (1 - f / 0.45)));
    return ls;
  }
  function prof(P, u) { for (let i = 1; i < P.length; i++) if (u <= P[i][0]) { const f = (u - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f; } return P[P.length - 1][1]; }
  function quillTurret(p, st) {
    const col = st.col, firing = st.pose === "attack", f = firing ? st.f : 1;
    p.ry(-0.35);                                   // the quiver leans toward its quarry
    p.ell(0, 0, 0, 5, 5, 3, "#8a6a44", { mat: { name: "bark", a: 0.6 } });
    const Q = [];
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, r = i % 2 ? 2.6 : 3.6; Q.push([Math.cos(a) * r, Math.sin(a) * r, a, i]); }
    Q.push([0, 0, 0, 11]);
    for (const [x, y, a, i] of Q) {
      const spent = firing && f < 0.8 && i % 3 === 0, L = spent ? 4 + f * 10 : 22 + (i % 3) * 3, sp = i === 11 ? 0 : 0.16;
      const x1 = x + Math.cos(a) * L * sp, y1 = y + Math.sin(a) * L * sp;
      p.cap(x, y, 1, x1, y1, L, 0.75, "#f0e6cc", { r1: 0.25 });
      if (!spent) { p.cap(x + (x1 - x) * 0.6, y + (y1 - y) * 0.6, L * 0.6, x + (x1 - x) * 0.64, y + (y1 - y) * 0.64, L * 0.64, 0.8, i % 2 ? "#5a3a22" : col); p.cap(x + (x1 - x) * 0.92, y + (y1 - y) * 0.92, L * 0.92, x1, y1, L + 2, 0.5, "#4a2e1a", { r1: 0.05 }); }
    }
    p.mark("muzzle", 0, 0, 26);
    if (firing && f < 0.3) p.glow(0, 0, 24, 8, "#fff0c0", 0.7 * (1 - f / 0.3), { db: 90 });
  }
  function quillLive(p, st) {
    const t = st.t, { cx, cy, h } = QS, dm = dmgOf(st);
    p.sort = false;
    yardLive(p, st);
    for (const [i, [a0, z]] of QS.eyes.entries()) {
      const open = Math.sin(t * 0.8 + i * 1.9) > -0.85 && !(dm >= 3 && i % 2) && !(dm >= 4 && i === 0), a = Math.PI / 2 + a0 + 0.1 * Math.sin(t * 0.7 + i), rr = R(z) + 0.6;
      if (open) { const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; p.glow(x, y, z, 3.2, "#ffb030", 0.5); p.ell(x, y, z, 1.8, 0.6, 0.7, "#ffc040", { emit: true, ol: false }); p.ell(x, y + 0.3, z, 0.3, 0.3, 0.6, "#1a0800", { ol: false }); }
    }
    function R(z) { return 15 * prof(BULB, z / h); }
    p.glow(cx, cy, h * 0.5, 12, st.col, 0.1 + 0.05 * Math.sin(t * 1.5));
    hurt(p, st, [[cx, cy, 40]]);
  }
  court("watcher", { h: 92, tall: true, body: quillBody, live: quillLive, lights: quillLights, hit: 20,
    turret: { at: [QS.cx, QS.cy, QS.h - 2], r: 18, h: 34, draw: quillTurret, attack: { n: 3, dur: 0.3 } } });

  // ================================================================ Thornwall (2x2)
  // A living briar wall called up out of the earth: gnarled canes twisting up through a lattice of arching bramble
  // stems armed with hooked thorns, serrated leaves and wild roses in the owner's colour, sap glowing along the canes.
  // extra.wl is its remaining life (1..0), baked as stages: "r" heaving up out of the torn earth, "" full, "b"
  // browning and shedding, "d" drooped and sinking back.
  function wallStage(e) { const wl = e && e.extra && e.extra.wl; return wl == null ? "" : wl > 0.94 ? "r" : wl > 0.2 ? "" : wl > 0.08 ? "b" : "d"; }
  function wallBody(p, st) {
    const col = st.col, v = st.v || "", k = v === "r" ? 0.55 : v === "d" ? 0.55 : v === "b" ? 0.9 : 1, brown = Math.max(v === "b" ? 0.6 : v === "d" ? 1 : 0, wiltOf(st) * 0.8), R = rng(21);
    const cane0 = OB.hex(OB.mix("#8a7038", "#8a6440", brown)), LP = brown ? ["#2a1c0c", "#4a3418", "#6e5224", "#94743a", "#b89a58"] : ["#14240c", "#24401a", "#3a6426", "#5a8a36", "#88b450"];
    const dm = dmgOf(st);
    // the torn earth: a ridge of dark soil heaved up along the wall, slabs of turf flipped up at its edges with the
    // grass still on them, stones turned out, root tendrils, and seams in the ground glowing with the owner's sap
    // where the briar broke through (dim as the wall dies)
    p.ell(32, 42, 0, 31, 36, 2.4, "#6a4a2e", { mat: { name: "earth", a: 0.7 }, db: -50 });
    for (let i = 0; i < 6; i++) p.ell(8 + i * 9.6, 40 + (i % 2) * 5, 1.2, 8 + (i % 3), 10, 4.6 - (i % 2), i % 2 ? "#4e3620" : "#5a3e24", { mat: { name: "earth", a: 0.8 }, db: -40 });
    for (const [i, [x, y, a]] of [[3, 24, -0.6], [16, 18, 0.2], [34, 16, -0.1], [52, 19, 0.4], [61, 30, 0.9], [4, 58, -2.4], [22, 68, 3.0], [44, 68, 2.8], [60, 58, 2.2]].entries()) {
      p.push(); p.tr(x, y, 1); p.rz(a); p.rx(0.55 + (i % 3) * 0.15);
      p.box(0, 0, 0, 4.2, 2.6, 0.9, "#4a3420", { mat: { name: "earth", a: 0.6 } });
      p.ell(0, 0, 1, 4.4, 2.7, 0.8, brown > 0.5 ? "#8a7a40" : "#5c7a34", { mat: { name: "moss", a: 0.5 } });
      p.pop();
    }
    for (const [x, y, s] of [[12, 70, 2.6], [50, 72, 3], [58, 22, 2.2], [6, 36, 2]]) rock(p, x, y, s * 1.4, s, s * 0.9);
    for (let i = 0; i < 12; i++) { const a = R() * TAU, d = 0.8 + R() * 0.2; p.ell(32 + Math.cos(a) * 30 * d, 42 + Math.sin(a) * 35 * d, 1.4, 2.4 + R() * 2, 1.8 + R() * 1.4, 1.8, i % 2 ? "#6a4a2c" : "#5a3e24", { mat: { name: "earth" } }); }
    for (let i = 0; i < 7; i++) { const x = 6 + i * 8.5, y = 58 + (i % 3) * 3; p.chain([[x, y, 1], [x + 2, y + 2.5, 3.5], [x + 1, y + 4.5, 2]], 0.7, 0.3, "#8a6a44", { ol: "rgba(30,20,10,.7)" }); }
    const seam = OB.hex(OB.mix(col, "#e8ff90", 0.35)), live = v === "d" ? 0 : v === "b" ? 0.45 : 1;
    if (live) for (let i = 0; i < 6; i++) { const x = 6 + i * 10.5, y = 60 + (i % 2) * 4; p.seg(x - 3, y, 0.35, x + 1, y + 1.5, 0.35, live > 0.5 && dm < 3 ? seam : sh(seam, -0.4), 0.7, { emit: live > 0.5 && dm < 3, db: -30 }); p.seg(x + 1, y + 1.5, 0.35, x + 3.5, y - 0.5, 0.35, seam, 0.5, { emit: live > 0.5 && dm < 3, db: -30 }); }
    // the canes in two staggered rows: gnarled, twisting up, then hooking over
    const canes = [];
    for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++) {
      const x0 = 7 + i * 8.4 + row * 4 + (R() - 0.5) * 3, y0 = 26 + row * 22 + R() * 8, hh = (30 + R() * 12 - row * 4) * k, lean = (R() - 0.5) * 12, droop = v === "d" ? 14 : v === "b" ? 5 : 0;
      if (row && i === 6) continue;
      const pts = [[x0, y0, 0], [x0 + lean * 0.15, y0 + 0.6, hh * 0.35], [x0 + lean * 0.5, y0 + 1.2, hh * 0.72], [x0 + lean * 0.9 + (droop ? lean * 0.5 : 0), y0 + 2 + droop * 0.4, hh - droop], [x0 + lean * 1.3 + (droop ? lean : 0), y0 + 3 + droop * 0.6, hh - 4 - droop * 1.6]];
      canes.push(pts);
      cane(p, pts, 2.8, 1.1, (i + row) % 2 ? cane0 : sh(cane0, -0.14), { seed: i * 3 + row + 3, every: 4.5 });
    }
    for (let i = 0; i + 2 < canes.length; i += 1) {          // arching bramble stems between the canes
      if (i === 6) continue;
      const a = canes[i][2], b = canes[i + 2 < canes.length && i < 6 ? i + 2 : i + 1][2];
      cane(p, [[a[0], a[1], a[2]], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2, Math.max(a[2], b[2]) + 4 * k], [b[0], b[1] + 1, b[2] * 0.8]], 1, 0.6, sh(cane0, 0.12), { seed: 30 + i, every: 4 });
    }
    // leaves in clumps along the canes (fewer as it browns), and wild roses in the owner's colour
    const nl = Math.max(3, (v === "d" ? 4 : v === "b" ? 10 : 20) - dmgOf(st) * 3);
    for (let i = 0; i < nl; i++) {
      const c = canes[(i * 5) % canes.length], q = c[i % 2 ? 1 : 2], q2 = c[i % 2 ? 2 : 3], u = R();
      leafMass(p, q[0] + (q2[0] - q[0]) * u + (R() - 0.5) * 3, q[1] + 2.5, q[2] + (q2[2] - q[2]) * u, 3.6 + R() * 1.6, 2.6 + R() * 1.2, LP, 70 + i, { leaf: 0.5, lobes: 3, sparse: true });
    }
    if (v !== "d") for (let i = 0; i < (v === "b" ? 3 : v === "r" ? 4 : 9) - dmgOf(st) * 2; i++) { const c = canes[(i * 3 + 1) % canes.length], q = c[2 + (i % 2)]; rose(p, q[0] + (R() - 0.5) * 4, q[1] + 3.5, q[2] + 1, 3.4, brown ? OB.hex(OB.mix(col, "#6a3a20", 0.5)) : col); }
    if (v === "d" || v === "b") for (let i = 0; i < 12; i++) { const x = 4 + R() * 56, y = 54 + R() * 22; p.ell(x, y, 0.4, 1.6, 0.9, 0.3, i % 2 ? "#8a6a2a" : "#6a5a24", { ol: false }); }
  }
  function wallLive(p, st) {
    const t = st.t, x = st.extra || {}, wl = x.wl == null ? 1 : x.wl;
    p.sort = false;
    if (wl > 0.3) for (let i = 0; i < 4; i++) p.glow(10 + i * 14, 42 + (i % 2) * 10, 14 + (i % 3) * 5, 5, st.col, (0.18 + 0.08 * Math.sin(t * 2 + i)) * Math.min(1, (wl - 0.3) * 4));
    if (wl > 0.94) p.puffs(32, 50, 2, t, 4, { rise: 10, size: 4, dark: true, rate: 0.6, drift: 10 });
    hurt(p, st, [[20, 40, 20], [44, 44, 20]]);
  }
  const wallLights = (st) => { const x = st.extra || {}, wl = x.wl == null ? 1 : x.wl; return wl > 0.3 ? [L(20, 56, 3, 22, st.col, 0.35 * Math.min(1, (wl - 0.3) * 4)), L(46, 60, 3, 22, st.col, 0.35 * Math.min(1, (wl - 0.3) * 4))] : []; };
  OB.building("thornwall", { h: 44, body: wallBody, live: wallLive, lights: wallLights, variant: wallStage, dmgArt: true, hit: 14 });

  // ================================================================ Dragon Roost (3x3)
  // A great nest of living stone and thorn round a slumbering egg: a mossy mound ringed by eight standing stones that
  // roots have grown over and briars bind together, bands of the owner's colour round them, a bowl of woven thorn
  // branches and stone shards in the middle, and the egg: dark, scaled, veined in the owner's colour. State (from the
  // boss's extra: sp, hx, ht, or the same inside extra.boss): each stone's rune lights for a Sprig given (8 start the
  // hatching), extra Sprigs circle the egg as wisps; while it hatches (ht >= 0) the egg glows and cracks open
  // (hx/100, baked as crack stages), light leaking through.
  const RS = { cx: 48, cy: 66, egg: [48, 64, 22], stones: [] };
  function roostX(e) { const x = e && e.extra; return x ? (x.boss || x) : {}; }
  function roostStage(e) { const x = roostX(e); return x.ht != null && x.ht >= 0 ? "c" + Math.min(3, Math.floor((x.hx || 0) / 34) + 1) : ""; }
  function roostBody(p, st) {
    const col = st.col, { cx, cy } = RS, crack = st.v ? +st.v.slice(1) : 0, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st);
    yard(p, st, { full: true });
    sprout(p, G.k(0, 0.3), cx, cy, 0, () => p.ell(cx, cy, 0, 40, 46, 6, OB.hex(OB.mix("#6a8a3a", "#8a7a3a", wilt)), { mat: { name: "moss", a: 0.6 }, db: -50 }));
    RS.stones = [];
    for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i + 0.5) / 8 * TAU; RS.stones.push([cx + Math.cos(a) * 36, cy + Math.sin(a) * 42, a]); }
    const st8 = RS.stones;
    const kBr = G.k(0.55, 0.8);
    if (kBr > 0.9) for (let i = 0; i < 8; i++) {          // briars binding each stone to the next (cut through with damage)
      if (dm >= 2 && i === 2 || dm >= 3 && i === 5 || dm >= 4 && i === 7) continue;
      const [x0, y0] = st8[i], [x1, y1] = st8[(i + 1) % 8];
      cane(p, [[x0, y0, 12], [(x0 + x1) / 2 + (cx - (x0 + x1) / 2) * 0.08, (y0 + y1) / 2 + (cy - (y0 + y1) / 2) * 0.08, 7], [x1, y1, 14]], 1, 1, "#4a4a24", { seed: i, every: 5 });
    }
    // the bowl of woven thorn branches and stone shards
    const bowl = (front) => {
      const R = rng(front ? 5 : 6);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU + R() * 0.2, b = a + 0.8 + R() * 0.4, mid = (a + b) / 2;
        if ((Math.sin(mid) > 0) !== front) continue;
        const r = 15 + R() * 3, z = 7 + R() * 5;
        cane(p, [[cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], [cx + Math.cos(mid) * (r + 2), cy + Math.sin(mid) * (r + 2), z + 3], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z]], 1.6, 1.1, i % 3 ? "#5a4026" : "#4a3420", { seed: i, every: 7 });
      }
      for (let i = 0; i < 5; i++) { const a = R() * Math.PI * (front ? 1 : -1), r = 17; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; crystal(p, x, y, 6, 8 + R() * 4, 2, "#8a8a80", { lean: (R() - 0.5) * 0.8, glint: false }); }
    };
    const kBo = G.k(0.2, 0.6), kE = G.k(0.6, 0.95);
    sprout(p, kBo, cx, cy, 0, () => { p.ell(cx, cy, 5, 16, 16, 5, "#2a1c10", { ol: false }); bowl(false); });
    // the egg: scaled, veined in the owner's colour, cracked open while it hatches (laid last, swelling into the bowl)
    const [ex, ey, ez] = RS.egg;
    if (kE > 0.03) {
    p.push(); if (kE < 1) { p.tr(ex, ey, 6); p.sc(0.3 + 0.7 * kE); p.tr(-ex, -ey, -6); }
    p.ell(ex, ey, ez, 10.5, 10.5, 15, sh(col, -0.35), { mat: { name: "scales", a: 0.7 }, spec: true });
    p.at(ex, ey + 10.5, ez, (c) => {
      c.translate(0, -10.5 * S); c.save(); c.beginPath(); c.ellipse(0, 0, 10.3, Math.hypot(10.5 * S, 15 * C), 0, 0, TAU); c.clip();
      for (let r = -14; r < 14; r += 2.6) for (let q = -12; q < 12; q += 3) { const x = q + ((r / 2.6) & 1 ? 1.5 : 0), sx = 1 - Math.abs(x) / 11; c.fillStyle = rgba(sh(col, -0.6 + 0.3 * sx), 0.55); c.beginPath(); c.arc(x, r, 1.6, 0, Math.PI); c.fill(); c.strokeStyle = rgba(sh(col, 0.3), 0.35 * sx); c.lineWidth = 0.3; c.beginPath(); c.arc(x, r, 1.6, 0.2, Math.PI - 0.2); c.stroke(); }
      c.restore();
      c.strokeStyle = rgba(sh(col, 0.4), 0.85); c.lineWidth = 0.6;
      for (const [x, s] of [[-5, -1], [0, 1], [5, -1]]) { c.beginPath(); c.moveTo(x, -16); c.quadraticCurveTo(x + s * 3, -4, x, 8); c.stroke(); }
      if (dm >= 3 && !crack) { c.strokeStyle = "rgba(20,10,4,.9)"; c.lineWidth = 0.7; c.beginPath(); c.moveTo(4, -14); c.lineTo(2.5, -9); c.lineTo(4.5, -6); c.lineTo(3, -1); c.stroke(); }    // (a scar across its shell)
      if (crack) { c.strokeStyle = "#ffe8a0"; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-6, -8 + crack); for (let i = 0; i < 4 + crack * 2; i++) c.lineTo(-6 + i * 2.2, -8 + crack + (i % 2 ? -2 : 2) - i * 0.3); c.stroke(); if (crack > 1) { c.beginPath(); c.moveTo(0, -18); c.lineTo(-1.5, -12); c.lineTo(1, -9); c.lineTo(-0.5, -4); c.stroke(); } }
    });
    p.pop();
    }
    sprout(p, kBo, cx, cy, 0, () => bowl(true));
    // the standing stones, grown over by roots, banded in the owner's colour (raised round the ring in turn; one
    // toppled with damage)
    for (const [i, [x, y, a]] of st8.entries()) {
      sprout(p, G.k(0.05 + i * 0.04, 0.35 + i * 0.04), x, y, 0, () => {
        menhir(p, x, y, 10, 34, { yaw: Math.cos(a) * 0.4, lean: dm >= 4 && i === 3 ? 0.4 : (Math.sin(a * 3) * 0.08), col: "#b4b0a2", rune: "#4a4a40", carve: true });
        if (G.k(0.7, 0.9) > 0.5 && !(dm >= 3 && i % 3 === 1)) p.band(x, y, 22, 4.4, 2.6, 8, 2, -1.6, 1.6, col, { ol: false });
        p.chain([[x - 3, y + 2, 14], [x - 2, y + 2.8, 8], [x - 4, y + 3, 0.5]], 0.9, 0.6, "#6a4c30", { ol: false });
      });
    }
    litter(p, cx, cy + 10, 36, 30, dm, 19, ["#4a4a24", "#5a4026", "#6a8a3a", "#8a8a80"], { bark: "#5a4026" });
  }
  const roostLights = (st) => { const x = roostX(st), sp = x.sp || 0, h = x.ht != null && x.ht >= 0, [ex, ey, ez] = RS.egg;
    return yardLights(st, { full: true }).concat([L(ex, ey, ez, h ? 60 : 30, h ? "#ffd080" : st.col, h ? 0.9 : 0.35)], RS.stones.slice(0, sp).map(([sx, sy]) => L(sx, sy + 3, 16, 14, "#9af0ff", 0.45))); };
  function roostLive(p, st) {
    const t = st.t, x = roostX(st), sp = x.sp || 0, hatching = x.ht != null && x.ht >= 0, [ex, ey, ez] = RS.egg;
    p.sort = false;
    yardLive(p, st, { full: true });
    for (const [i, [sx, sy]] of RS.stones.entries()) if (i < sp) { p.glow(sx, sy + 3, 14, 6, "#9af0ff", 0.55 + 0.15 * Math.sin(t * 2 + i)); p.at(sx, sy + 3.4, 17, (c) => { c.globalCompositeOperation = "lighter"; c.strokeStyle = "#c8f8ff"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 5); c.moveTo(-1.5, 1.5); c.lineTo(0, 2.5); c.lineTo(1.5, 1.5); c.stroke(); }); }
    for (let i = 0; i < Math.max(0, sp - 8); i++) { const a = t * 0.9 + i * TAU / Math.max(1, sp - 8); p.glow(ex + Math.cos(a) * 16, ey + Math.sin(a) * 12, ez + 10 + Math.sin(t * 2 + i) * 3, 4, "#c8ffb0", 0.7); }
    const k = hatching ? 0.5 + 0.3 * Math.sin(t * 6) : 0.12 + 0.06 * Math.sin(t * 1.2);
    p.glow(ex, ey, ez, 18, hatching ? "#ffd080" : st.col, k);
    if (hatching) motes(p, t, 6, ex - 10, ex + 10, ey - 8, ey + 8, ez, 30, ["#ffe8a0", "#fff4d0"], 3);
    hurt(p, st, [[ex, ey, ez + 6]]);
  }
  court("roost", { keep: RS, h: 46, body: roostBody, live: roostLive, lights: roostLights, variant: roostStage, hit: 22 }, { cy: 64 });

  // ================================================================ Skyroot Eyrie and Moonlit Eyrie (3x3)
  // Eyrie: a great nesting tree rooted in a knoll of rock, its trunk winding up into a broad, low crown (kept within
  // a tile of the back edge, so the tree leans its height into breadth); huge woven nests with eggs sit in its forks,
  // banners in the owner's colour hang from the limbs, an owl-hole peers from the bole, a lantern hangs at the door.
  // Moonlit: the same tree soaked through with fey magic: silver bark, blue-silver leaves, a captured moon in the
  // crown, pearl eggs, glowing moth cocoons on silk, moonstone crystals bursting from the knoll and a moon-pool.
  // live: eyes in the owl-hole, the lantern (moon, cocoons, pool), motes; working: a parent bird wheels round the
  // crown and the great nest's egg glows.
  const EY = { cx: 50, cy: 70, nests: [[28, 60, 50, 9], [74, 56, 56, 10], [50, 44, 74, 11]], hole: [50, 82, 30] };
  function eyrieBody(p, st, moon) {
    const col = st.col, { cx, cy } = EY, BARK = moon ? "#cfd2d8" : "#9a7650", R = rng(moon ? 3 : 2), G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    const LP = moon ? ["#0e1a2c", "#22385a", "#3c5e8a", "#6a90c0", "#b0d0f0"] : ["#12220c", "#24401a", "#3c6626", "#62943a", "#9cc858"];
    yard(p, st);
    // the knoll of rock (moss, or moonstone bursting out), heaved up first
    sprout(p, G.k(0, 0.35), cx, cy + 10, 0, () => {
    for (const [x, y, rx, ry, rz] of [[28, 82, 11, 8, 7], [72, 84, 12, 8, 8], [40, 92, 8, 6, 5], [62, 94, 9, 6, 5], [34, 66, 9, 7, 6], [68, 64, 10, 7, 7], [20, 72, 6, 5, 4], [82, 74, 7, 5, 5]]) {
      p.ell(x, y, rz * 0.3, rx, ry, rz, moon ? "#b4b4c2" : "#8e8a7a", { mat: { name: moon ? "lichen" : "fieldstone", a: 0.7 } });
      if (!moon) p.ell(x - rx * 0.1, y - ry * 0.15, rz * 0.95, rx * 0.62, ry * 0.55, rz * 0.3, "#5c7e34", { mat: { name: "moss" } });
    }
    });
    const tint = moon ? OB.hex(OB.mix(col, "#e8f0ff", 0.4)) : null;
    if (moon) sprout(p, G.k(0.5, 0.85), cx, cy + 20, 0, () => { for (const [i, [x, y, h, c]] of [[20, 88, 14, "#f0d8f0"], [80, 90, 16, "#e0e8ff"], [30, 98, 9, "#f8e0f0"], [72, 98, 10, "#f0d8f0"]].entries()) cluster(p, x, y, h * (dm >= 3 && i % 2 ? 0.5 : 1), i % 2 ? c : tint, x); });
    // roots flaring from the bole over the rocks
    const kR = G.k(0.05, 0.4), kT = G.k(0.1, 0.5), kLi = G.k(0.35, 0.65);
    for (let i = 0; i < 9; i++) { const a = -Math.PI * 0.05 + i / 8 * Math.PI * 1.1 + (R() - 0.5) * 0.2, L = 24 + R() * 10; barkChain(p, [[cx + Math.cos(a) * 8, cy + Math.sin(a) * 7, 7], [cx + Math.cos(a) * 15, cy + Math.sin(a) * 13, 2.5], [cx + Math.cos(a) * L, cy + Math.sin(a) * L * 0.9, 0.5]], 3, 0.9, sh(BARK, -0.12), { ol: "rgba(30,20,12,.8)" }, kR); }
    if (kT < 0.03) return;
    // the winding trunk
    vcyl(p, cx, cy, 0, 46 * kT, 11 * (0.7 + 0.3 * kT), BARK, { r1: 8.5, top: kT < 0.97 ? sh(BARK, 0.2) : false, mat: { name: "bark", a: moon ? 0.35 : 0.55 }, ao: 0.5, decor: (ctx, at, pass) => {
      if (dm) cracks(ctx, at, pass, [[0.5, 26, 12], [-0.55, 18, 10], [0.2, 40, 8], [-0.2, 6, 7]], dm, moon ? "#9ad8ff" : null);
      if (kT < 0.97) return;
      if (pass) { lift(ctx, 0.45); if (moon) { ctx.save(); ctx.globalCompositeOperation = "lighter"; for (const a of [-0.3, 0.4]) at(a, 44, (c) => { c.strokeStyle = "rgba(140,200,255,.55)"; c.lineWidth = 0.7; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(3, 10, -3, 22, 1, 40); c.stroke(); }); ctx.restore(); } return; }
      at(0, 34, (c) => { c.fillStyle = "#1a0e06"; c.beginPath(); c.ellipse(0, 3, 3.2, 3.8, 0, 0, TAU); c.fill(); c.strokeStyle = sh(BARK, -0.4); c.lineWidth = 1; c.stroke(); });
      at(0.05, 12, (c) => { c.fillStyle = "#2a160a"; c.beginPath(); c.moveTo(-3.5, 12); c.lineTo(-3.5, 3); c.quadraticCurveTo(0, -1.5, 3.5, 3); c.lineTo(3.5, 12); c.fill(); c.strokeStyle = sh(BARK, -0.45); c.lineWidth = 0.8; c.stroke(); });
    } });
    gchain(p, [[cx, cy, 44], [cx - 3, cy - 4, 56], [cx + 2, cy - 10, 66], [cx, cy - 16, 74]], 7.5, 5, BARK, { ol: "rgba(30,20,12,.8)" }, kLi);
    // limbs out to the nests (one broken off with damage), and the nests in the forks
    for (const [i, [x, y, z]] of EY.nests.entries()) gchain(p, [[cx, cy - 8, 54], [(cx + x) / 2, (cy - 8 + y) / 2, z - 2], [x, y, z - 2]], 4, 2.2, BARK, { ol: "rgba(30,20,12,.8)" }, dm >= 4 && i === 0 ? 0.5 : kLi);
    // the low crown: masses behind and beside the nests, kept within the budget (blossom in the owner's tint)
    const bloom = OB.hex(OB.mix(col, moon ? "#f0f4ff" : "#fff0f0", 0.35));
    for (const [i, [x, y, z, rx, ry, sd]] of [[50, 34, 78, 30, 16, 1], [20, 46, 60, 20, 14, 2], [82, 42, 64, 22, 14, 3], [36, 46, 70, 18, 12, 4], [66, 44, 72, 18, 12, 5]].entries()) leafMass(p, x, y, Math.min(z, zMax(y, ry) - 2), rx, ry, LP, sd * 31 + (moon ? 7 : 0), { flowers: moon ? ["#f0f4ff", bloom] : [bloom, "#fff8e0"], droop: moon, grow: G.k(0.5 + i * 0.04, 0.82 + i * 0.03), wilt, lights: moon ? ["#e8f4ff", bloom] : null });
    const kN = G.k(0.6, 0.85);
    if (kN > 0.05) for (const [i, [x, y, z, r]] of EY.nests.entries()) {
      if (dm >= 4 && i === 0) { nest(p, x - 4, y + 14, 0, r * 0.8); continue; }                // (fallen out of the tree)
      sprout(p, kN, x, y, z - 4, () => nest(p, x, y, z - 4, r, { down: true }));
      if (G.k(0.8, 0.95) < 0.5) continue;
      const egg = moon ? "#f4f0f8" : ["#c8d8c0", "#e0d4b0", "#d0c8e8"][i];
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; if (dm >= 3 && k === 1) continue; p.ell(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.3, z - 4 + r * 0.32, r * 0.22, r * 0.2, r * 0.26, egg, { spec: true, ol: "rgba(60,60,60,.6)" }); }
    }
    // banners from the limbs, a lantern at the door, cocoons on silk (moon)
    for (const [i, [x, y, z]] of [[28, 66, 46], [72, 62, 50], [38, 74, 40], [62, 72, 42]].entries()) banner(p, x, y, z, 6.5, 18, col, { rod: sh(BARK, -0.3), yaw: (x - cx) * 0.01, g: G.k(0.75, 0.95), torn: i % 2 ? torn : torn * 0.7 });
    EY.lant = G.k(0.85, 1) > 0.3 ? lantern(p, cx + 9, cy + 8, 30, 6, moon ? "#c8e8ff" : "#ffcc66", dm >= 3) : null;
    if (moon) {
      EY.coc = [];
      if (G.k(0.8, 0.95) > 0.3) for (const [i, [x, y, z, L]] of [[24, 66, 52, 12], [78, 62, 56, 14], [40, 76, 50, 10], [62, 76, 52, 11]].entries()) { if (dm >= 3 && i % 2) continue; p.seg(x, y, z, x, y, z - L, "rgba(240,244,255,.8)", 0.25); p.ell(x, y, z - L - 2, 1.6, 1.4, 2.8, i % 2 ? "#f0f0ff" : tint, { mat: { name: "fibre", a: 0.3 } }); EY.coc.push([x, y, z - L - 2]); }
      const kM = G.k(0.85, 1);
      if (kM > 0.05) p.ball(52, 40, 86, 6 * kM, dm >= 3 ? "#b0b8c8" : "#f4f8ff", { emit: dm < 3, ol: "rgba(120,140,180,.6)" });
      if (G.k(0.6, 0.85) > 0.5) p.poly(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU; return [82 + Math.cos(a) * 9, 104 + Math.sin(a) * 6, 0.6]; }), "#5ab0e0", { ol: "rgba(200,220,240,.9)", lw: 0.8, emit: true });
    }
    litter(p, cx, cy + 22, 36, 16, dm, moon ? 23 : 21, LP, { bark: BARK });
  }
  function eyrieLights(st, moon) {
    const [hx, hy, hz] = EY.hole, ls = yardLights(st).concat([L(hx, hy + 2, hz + 3, 10, "#ffd040", 0.4), L(EY.cx + 9, EY.cy + 8, 26, 30, moon ? "#c8e8ff" : "#ffcc66", 0.7, true), L(EY.cx, EY.cy + 10, 12, 24, "#ffc070", 0.45, true)]);
    if (moon) ls.push(L(52, 40, 86, 60, "#e0f0ff", 0.7), L(82, 104, 2, 30, "#8ad8ff", 0.45), L(30, 70, 40, 20, OB.hex(OB.mix(st.col, "#e8f0ff", 0.4)), 0.35), L(70, 68, 42, 20, "#e8f0ff", 0.35));
    else ls.push(L(28, 62, 40, 20, st.col, 0.25), L(72, 58, 44, 20, st.col, 0.25));
    return ls;
  }
  function eyrieLive(p, st, moon) {
    const t = st.t, [hx, hy, hz] = EY.hole, dm = dmgOf(st);
    p.sort = false;
    yardLive(p, st);
    if (Math.sin(t * 0.9) > -0.8) for (const sd of [-1, 1]) p.glow(hx + sd * 1.2, hy + 2, hz + 3.5, 1.2, "#ffd040", 0.9);
    if (EY.lant) p.glow(EY.lant[0], EY.lant[1], EY.lant[2], 6, moon ? "#c8e8ff" : "#ffcc66", (0.6 + 0.1 * Math.sin(t * 3)) * (dm >= 3 ? 0.4 : 1));
    if (moon) {
      if (dm < 3 || Math.sin(t * 6) > 0.2) p.glow(52, 40, 86, 18, "#e0f0ff", (0.45 + 0.08 * Math.sin(t)) * (1 - dm * 0.15));
      for (const [i, [x, y, z]] of (EY.coc || []).entries()) p.glow(x, y, z, 4, "#e8f0ff", 0.45 + 0.2 * Math.sin(t * 1.6 + i));
      p.glow(82, 104, 1, 12, "#8ad8ff", 0.25);
    }
    if (st.work) {
      const [nx, ny, nz] = EY.nests[2]; p.glow(nx, ny, nz, 8, moon ? "#ffffff" : "#ffe0a0", 0.4 + 0.2 * Math.sin(t * 4));
      const a = t * 1.3, bx = 50 + Math.cos(a) * 34, by = 56 + Math.sin(a) * 22, bz = 90 + Math.sin(t * 2.6) * 4, fl = Math.sin(t * 14);
      p.at(bx, by, bz, (c) => { c.fillStyle = moon ? "#e8ecf8" : "#5a4430"; c.strokeStyle = "rgba(20,14,8,.8)"; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-6, fl * 2.5); c.quadraticCurveTo(-3, -1.5, 0, 0); c.quadraticCurveTo(3, -1.5, 6, fl * 2.5); c.quadraticCurveTo(3, 1, 0, 1.6); c.quadraticCurveTo(-3, 1, -6, fl * 2.5); c.fill(); c.stroke(); });
    }
    motes(p, t, moon ? 7 : 4, 20, 80, 30, 80, 20, 50, moon ? ["#e0f0ff", "#c8e0ff"] : ["#fff4c0", "#e0ffb0"], 5);
    hurt(p, st, [[50, 40, 76], [24, 46, 60], [80, 44, 62]]);
  }
  court("eyrie", { keep: EY, h: 100, body: (p, st) => eyrieBody(p, st, false), live: (p, st) => eyrieLive(p, st, false), lights: (st) => eyrieLights(st, false), hit: 30 }, { cy: 66 });
  court("mooneyrie", { keep: EY, h: 100, body: (p, st) => eyrieBody(p, st, true), live: (p, st) => eyrieLive(p, st, true), lights: (st) => eyrieLights(st, true), hit: 30 }, { cy: 66 });

  // ================================================================ Heartwood Shrine (3x3)
  // An ancient oak split open at the heart: the bole parts in a tall vesica whose lips have rolled into thick bark, and
  // inside the heartwood glows amber, its rings alive with light round an altar where a heart-seed floats. The crown
  // is old gold, stag-headed with bare silver limbs (kept low, within the budget); prayer ribbons in the owner's colour
  // hang from the low boughs, moss-cairn lanterns stand at the path, runes are cut round the opening. live: the
  // heartwood's glow and the floating seed; researching: the runes kindle one after another and motes rise.
  const SH = { cx: 48, cy: 70, r: 25, ves: 40, runes: [] };
  function shrineBody(p, st) {
    const col = st.col, { cx, cy, r } = SH, G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    const BARK = "#b48c60", rune = OB.hex(OB.mix(col, "#ffe8b0", 0.45));
    yard(p, st, { paint: (ctx, pass) => { if (pass) return; ctx.fillStyle = "rgba(200,190,160,.5)"; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(48 + (i % 2 ? 3 : -3), 100 + i * 4.5, 4, 2.4, 0, 0, TAU); ctx.fill(); } } });
    const kR = G.k(0, 0.35), kT = G.k(0.08, 0.5), kV = G.k(0.45, 0.7), kLi = G.k(0.4, 0.7);
    for (let i = 0; i < 7; i++) { const a = 0.05 + i / 6 * (Math.PI - 0.1), L = 32 + (i % 2) * 5; if (Math.abs(Math.cos(a)) < 0.3) continue; barkChain(p, [[cx + Math.cos(a) * 18, cy + Math.sin(a) * 15, 14], [cx + Math.cos(a) * 26, cy + Math.sin(a) * 22, 4], [cx + Math.cos(a) * L, cy + Math.sin(a) * L * 0.9, 0.5]], 5.5, 1.4, "#a07a50", { ol: "rgba(30,20,12,.8)" }, kR); }
    // the great bole: warm old bark, deep fissures with pale ridges, moss, the glowing vesica cut with runes in the
    // owner's tint (split bark bleeding light with damage)
    SH.runes = [];
    if (kT > 0.02) vcyl(p, cx, cy, 0, 58 * kT, r * (0.6 + 0.4 * kT), BARK, { r1: r * 0.82 * (0.6 + 0.4 * kT), top: kT < 0.97 ? "#d0a878" : false, mat: { name: "bark", a: 0.55 }, ao: 0.4, decor: (ctx, at, pass) => {
      if (!pass) {
        fissures(at, 7, 34, 26, 30, (a, z0) => Math.abs(a) < 0.62 && z0 < SH.ves + 2);
        for (const a of [-1.1, -1.35, 1.2]) at(a, 10, (c) => { c.fillStyle = "rgba(70,100,40,.55)"; c.beginPath(); c.ellipse(0, 3, 6, 5, 0, 0, TAU); c.fill(); });
        at(0, SH.ves + 1, (c) => {                                    // the rolled lips of the split
          const H = SH.ves, W = 12.5;
          c.fillStyle = "#5a3c20"; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(W * 1.25, H * 0.55, 0, H); c.quadraticCurveTo(-W * 1.25, H * 0.55, 0, 0); c.fill();
        });
        at(0, SH.ves, (c) => {
          const H = SH.ves - 1, W = 11;
          c.fillStyle = "#3a1e0a"; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(W * 1.25, H * 0.55, 0, H); c.quadraticCurveTo(-W * 1.25, H * 0.55, 0, 0); c.fill();
        });
        if (dm) cracks(ctx, at, 0, [[-1.0, 40, 14], [0.95, 30, 12], [-0.75, 18, 9], [1.3, 46, 10]], dm);
        return;
      }
      lift(ctx, 0.5, "rgba(255,196,130,.6)");
      if (dm) cracks(ctx, at, 1, [[-1.0, 40, 14], [0.95, 30, 12], [-0.75, 18, 9], [1.3, 46, 10]], dm);
      if (kV < 0.05) return;
      at(0, SH.ves - 1.5, (c) => {
        const H = SH.ves - 4, W = 9;
        c.save(); c.globalAlpha = kV * (1 - dm * 0.13); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(W * 1.25, H * 0.55, 0, H); c.quadraticCurveTo(-W * 1.25, H * 0.55, 0, 0); c.clip();
        const g = c.createRadialGradient(0, H * 0.62, 1, 0, H * 0.6, H * 0.6); g.addColorStop(0, "#fff4c0"); g.addColorStop(0.4, "#ffc04a"); g.addColorStop(1, "#a04a10"); c.fillStyle = g; c.fillRect(-W * 2, 0, W * 4, H);
        c.strokeStyle = "rgba(255,240,180,.6)"; c.lineWidth = 0.5; for (let k = 1; k < 6; k++) { c.beginPath(); c.ellipse(0, H * 0.62, k * 2.2, k * 3, 0, 0, TAU); c.stroke(); }
        c.restore();
        c.save(); c.globalCompositeOperation = "lighter"; c.strokeStyle = rgba(rune, 0.85 * kV * (1 - dm * 0.15)); c.lineWidth = 0.7;
        for (let k = 0; k < 7; k++) { if (dm >= 3 && k % 2) continue; const u = k / 6, y = H * (0.08 + u * 0.84), x = (W * 1.5) * Math.sin(Math.PI * (0.08 + u * 0.84)) * 0.95 + 3; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * x, y - 1.4); c.lineTo(sd * x, y + 1.4); c.moveTo(sd * x - 1, y - 0.4); c.lineTo(sd * x + 1, y + 0.6); c.stroke(); } }
        c.restore();
      });
    } });
    if (kT > 0.9) for (const sd of [-1, 1]) barkChain(p, Array.from({ length: 7 }, (_, i) => { const u = i / 6, z = 2 + u * (SH.ves - 3); return [cx + sd * (2.5 + 11.5 * Math.sin(Math.PI * (0.05 + u * 0.9))), cy + r - 2 + 0.8, z]; }), 3, 2.4, "#8a6a44", { ol: "rgba(30,20,12,.8)" }, G.k(0.4, 0.6));
    // the altar and the seed's cradle in the opening
    sprout(p, G.k(0.5, 0.75), cx, cy + r - 1, 0, () => vcyl(p, cx, cy + r - 1, 0, 6, 5, "#b8ae98", { top: "#d0c6b0", mat: { name: "fieldstone", a: 0.5 } }));
    // the main limbs, thick bark heaving up out of the bole's crown into the old gold, then the bare silver
    // stag-head limbs above it (a limb snapped with damage)
    const kC = G.k(0.5, 0.88);
    // (the bole's crown: a gnarled cap of bark the limbs heave out of, so the crown sits on the trunk, not over it)
    if (kT > 0.97) vcyl(p, cx, cy, 56, 63, r * 0.8, "#a07a50", { r1: r * 0.5, top: "#8a6844", mat: { name: "bark", a: 0.6 }, ao: 0.3 });
    // the limbs: thick from the bole's rim, flaring up and out under every mass of the crown (the side masses too)
    for (const [i, [a, dx, dy, z, r0]] of [[-2.2, -30, -14, 64, 7], [-1.6, -6, -20, 68, 6.5], [-1.0, 30, -16, 64, 7], [-2.6, -18, -6, 62, 5.5], [-0.5, 18, -8, 62, 5.5]].entries()) {
      const bx = cx + Math.cos(a) * r * 0.62, by = cy + Math.sin(a) * r * 0.62, ex = cx + dx, ey = cy + dy, ez2 = Math.min(z, zMax(ey, 6) - 4);
      barkChain(p, [[bx, by, 50], [bx + (ex - bx) * 0.35, by + (ey - by) * 0.35, 60], [bx + (ex - bx) * 0.75, by + (ey - by) * 0.75, ez2 - 3], [ex, ey, ez2]], r0, 2.4, BARK, { ol: "rgba(30,20,12,.8)" }, dm >= 4 && i === 2 ? 0.45 : kLi);
    }
    if (kC > 0.6) for (const [i, [dx, dy, z]] of [[-20, -26, 98], [2, -30, 102], [20, -24, 96]].entries()) {
      if (dm >= 3 && i === 2) continue;
      const top = [cx + dx, cy + dy, Math.min(z, zMax(cy + dy, 0) - 3)];
      p.chain([[cx + dx * 0.2, cy - 10, 64], [cx + dx * 0.7, cy + dy * 0.6, 80], top], 2.2, 0.6, "#d8dad4", { ol: "rgba(60,60,60,.7)" });
      for (const sd of [-1, 1]) p.chain([[top[0] + (cx + dx * 0.7 - top[0]) * 0.3, top[1], top[2] - 6], [top[0] + sd * 5, top[1] + 1, top[2] - 1]], 0.8, 0.3, "#d8dad4", { ol: "rgba(60,60,60,.7)" });
    }
    const GOLD = ["#2a1a06", "#5a3a0c", "#94661a", "#c8962e", "#f0cc5a"], bloom = OB.hex(OB.mix(col, "#fff0d0", 0.3));
    for (const [i, [x, y, z, rx, ry, sd]] of [[48, 44, 80, 30, 16, 1], [18, 56, 64, 18, 13, 2], [78, 54, 66, 19, 13, 3], [32, 62, 68, 16, 11, 4], [64, 62, 68, 16, 11, 5], [48, 68, 62, 13, 8, 6]].entries()) leafMass(p, x, y, Math.min(z, zMax(y, ry) - 2), rx, ry, GOLD, sd * 23 + 3, { sparse: sd > 5 ? 0.15 : sd > 3 ? 0.3 : 0, flowers: sd % 2 ? [bloom] : null, grow: G.k(0.55 + i * 0.04, 0.85 + i * 0.02), wilt });
    // low boughs hung with prayer ribbons in the owner's colour (torn away with damage)
    const kRb = G.k(0.75, 0.95);
    for (const sd of [-1, 1]) {
      const bough = [[cx + sd * 18, cy + 4, 46], [cx + sd * 30, cy + 10, 44], [cx + sd * 40, cy + 14, 38]];
      barkChain(p, bough, 3.2, 1.2, "#9a7a52", { ol: "rgba(30,20,12,.8)" }, G.k(0.45, 0.7));
      if (kRb > 0.05) for (let k = 0; k < 6; k++) { if (torn && hash(k, sd + 3, 5) < torn * 0.7) continue; const u = 0.2 + k * 0.14, x = cx + sd * (18 + 22 * u), y = cy + 4 + 10 * u, z = 46 - 8 * u * u, L = (7 + (k % 3) * 3) * kRb; p.poly([[x - 0.8, y + 1.5, z], [x + 0.8, y + 1.5, z], [x + 0.9, y + 1.6, z - L], [x, y + 1.6, z - L + 1.2], [x - 0.9, y + 1.6, z - L]], k % 3 === 2 ? "#f0e6cc" : col, { back: sh(col, -0.3), ol: rgba(sh(col, -0.6), 0.6), lw: 0.25 }); }
    }
    for (const sd of [-1, 1]) banner(p, cx + sd * 15, cy + r + 4, 26, 7, 20, col, { rod: "#6a4c30", g: G.k(0.7, 0.92), torn: sd < 0 ? torn : torn * 0.6 });
    // moss-cairn lanterns at the path, their flames in the owner's tint
    SH.lant = [];
    const lf = OB.hex(OB.mix(col, "#ffd070", 0.55));
    for (const sd of [-1, 1]) sprout(p, G.k(0.6, 0.85), cx + sd * 15, 108, 0, () => {
      const x = cx + sd * 15, y = 108, broken = dm >= 3 && sd > 0 || dm >= 4;
      for (let k = 0; k < 3; k++) p.ell(x, y, 1.6 + k * 3, 4.4 - k * 0.9, 3.8 - k * 0.8, 1.8, k % 2 ? "#a49e8c" : "#8e897a", { mat: { name: "fieldstone", a: 0.6 } });
      p.box(x, y, 11, 2.2, 2.2, 2, broken ? "#4a3a2a" : lf, { emit: !broken }); p.box(x, y, 13.6, 3, 3, 0.6, "#6a6458", {}); if (!broken) SH.lant.push([x, y, 11]);
      p.ell(x, y, 15, 2, 2, 1, "#5c7a34", { mat: { name: "moss" } });
    });
    litter(p, cx, cy + 20, 38, 22, dm, 25, GOLD, { bark: BARK, petals: [bloom, "#f0cc5a"] });
  }
  const shrineLights = (st) => { const lf = OB.hex(OB.mix(st.col, "#ffd070", 0.55)); return yardLights(st).concat([L(SH.cx, SH.cy + SH.r + 2, SH.ves * 0.45, 50, "#ffb040", 0.8), L(SH.cx, SH.cy + SH.r + 1, 14, 16, "#fff0b0", 0.6),
    L(SH.cx - 15, 108, 11, 22, lf, 0.6, true), L(SH.cx + 15, 108, 11, 22, lf, 0.6, true), L(SH.cx, SH.cy - 14, 84, 40, "#f0cc5a", 0.25)]); };
  function shrineLive(p, st) {
    const t = st.t, { cx, cy, r } = SH, dm = dmgOf(st), k = (st.work ? 1.4 : 1) * (1 - dm * 0.15) * (dm >= 3 ? 0.6 + 0.4 * Math.max(0, Math.sin(t * 7) * Math.sin(t * 2.3)) : 1);
    p.sort = false;
    yardLive(p, st);
    p.glow(cx, cy + r, SH.ves * 0.4, 16, "#ffb040", (0.35 + 0.08 * Math.sin(t * 1.3)) * k);
    const sz = 13 + Math.sin(t * 1.4) * 1.5;
    p.ell(cx, cy + r + 1, sz, 2, 2, 2.6, "#ffd870", { emit: true, ol: "rgba(120,60,10,.7)" }); p.glow(cx, cy + r + 1, sz, 6, "#fff0b0", 0.7);
    for (const [x, y, z] of SH.lant || []) p.glow(x, y, z, 6, OB.hex(OB.mix(st.col, "#ffd070", 0.55)), 0.55 + 0.1 * Math.sin(t * 3 + x));
    if (st.work) { const n = 7, lit = Math.floor(t * 3) % (n + 2); for (let i = 0; i < Math.min(n, lit); i++) for (const sd of [-1, 1]) { const u = i / 6; p.glow(cx + sd * (3 + 13.5 * Math.sin(Math.PI * (0.08 + u * 0.84))), cy + r + 1, SH.ves - 1.5 - (SH.ves - 4) * (0.08 + u * 0.84), 2.5, "#ffe090", 0.8); } motes(p, t, 6, cx - 6, cx + 6, cy + r - 2, cy + r + 4, 14, 40, ["#fff0b0", "#ffd870"], 2); }
    hurt(p, st, [[48, 44, 78], [18, 56, 62], [78, 54, 64]]);
  }
  court("shrine", { keep: SH, h: 104, body: shrineBody, live: shrineLive, lights: shrineLights, hit: 30 }, { cy: 66 });

  // ================================================================ Nightshade Bower (3x3)
  // A hollow of nightshade grown into a tall pointed dome of violet-black leaves over bent black-thorn ribs, all of it
  // lying in its own dusk: violet mist pools on the ground, nightshade stars climb the ribs, pale moonflowers glow, a
  // silver crescent crowns it, and the doorway is moonless shadow behind a veil in the owner's colour with eyes
  // glinting inside. Witch-light lanterns of violet fire hang from thorn posts; two dark trees stand behind.
  // live: the mist, the lanterns, the crescent; working: the veil parts and a shadow-figure gathers in the door.
  const NB = { cx: 48, cy: 64, r: 30, h: 76, lant: [] };
  const POINTED = [[0, 1], [0.25, 0.98], [0.5, 0.86], [0.7, 0.64], [0.86, 0.38], [1, 0.03]];
  function bowerBody(p, st) {
    const col = st.col, { cx, cy, r, h } = NB, VP = ["#0c0614", "#1e1030", "#34204e", "#56387a", "#8a68b0"], G = grower(st), dm = dmgOf(st), wilt = wiltOf(st), torn = [0, 0, 0.35, 0.6, 0.9][dm];
    const star = OB.hex(OB.mix(col, "#e8c8ff", 0.4));
    yard(p, st, { paint: (ctx, pass) => { if (pass) return; const g = ctx.createRadialGradient(48, 70, 4, 48, 70, 56); g.addColorStop(0, "rgba(40,10,60,.55)"); g.addColorStop(1, "rgba(40,10,60,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 96, 126); } });
    for (const [i, [x, y, z, rx, ry]] of [[12, 30, 62, 15, 11], [84, 28, 64, 16, 11]].entries()) { gchain(p, [[x, y + 8, 0], [x + (x < 48 ? 2 : -2), y + 6, 30], [x, y + 4, z - 6]], 3, 1.6, "#2a2030", { ol: "rgba(10,6,12,.9)" }, G.k(0.1, 0.5)); leafMass(p, x, y, Math.min(z, zMax(y, ry) - 2), rx, ry, VP, x, { droop: true, grow: G.k(0.5 + i * 0.05, 0.85), wilt }); }
    // the dome: violet-black leaf scales, every fourth row in the owner's dusk colour, a second skin of nightshade
    // leaves over its shoulders and foot so it is not one even shell; it rises from the ground up
    const kD = G.k(0.1, 0.6), hh = h * kD;
    if (kD > 0.03) leafSpire(p, cx, cy, 0, r * (0.7 + 0.3 * kD), hh, "#5a3290", { prof: POINTED, rim: "#1a1020", dens: 0.45, accent: OB.hex(OB.mix(col, "#3a1a50", 0.45)), every: 4, wilt: wilt * 0.6 });
    const kS = G.k(0.5, 0.85);
    for (const [i, [a, u, rx, ry]] of [[0.35, 0.14, 13, 9], [2.8, 0.16, 13, 9], [0.95, 0.45, 11, 8], [2.2, 0.42, 11, 8], [1.57, 0.72, 9, 7], [0.2, 0.55, 9, 7], [2.95, 0.58, 9, 7]].entries()) {
      const k = POINTED.reduce((acc, [uu, kk], j) => uu <= u ? kk + (j + 1 < POINTED.length ? (POINTED[j + 1][1] - kk) * (u - uu) / (POINTED[j + 1][0] - uu) : 0) : acc, 1);
      leafMass(p, cx + Math.cos(a) * r * k * 0.92, cy + Math.sin(a) * r * k * 0.92 - (Math.sin(a) > 0.9 ? 4 : 0), u * h, rx, ry, VP, 90 + i * 7, { leaf: 0.8, lobes: 5, droop: true, flowers: i % 2 ? [star, "#f0e0ff"] : null, grow: G.k(0.55 + i * 0.03, 0.85 + i * 0.015), wilt });
    }
    // the black-thorn ribs bent over the dome, nightshade stars in the owner's tint climbing them
    const kRb = G.k(0.3, 0.7);
    for (let i = 0; i < 6; i++) {
      const a = 0.12 + (i / 5) * (Math.PI - 0.24);                       // the front half (the back ones are hidden by the dome)
      if (dm >= 3 && i === 1 || dm >= 4 && i === 4) continue;
      const pts = POINTED.map(([u, k]) => [cx + Math.cos(a) * r * k * 1.03, cy + Math.sin(a) * r * k * 1.03, u * h]);
      if (kRb < 0.95) { gchain(p, pts, 2.2, 1, "#241a26", { ol: "rgba(10,6,12,.9)" }, kRb); continue; }
      cane(p, pts, 2.2, 1, "#241a26", { seed: i, every: 6, thorn: "#4a3a50" });
      if (G.k(0.8, 0.95) > 0.5) for (let k = 1; k < 5; k++) { const q = pts[k]; if ((i + k) % 2 && !(wilt > 0.3 && k > 2)) p.ell(q[0], q[1] + 0.8, q[2] - 2, 1.4, 1, 1.2, k % 2 ? star : "#f4f0ff", { ol: "rgba(40,20,60,.7)", lw: 0.3 }); }
    }
    // its windows of witch-light, set into the leaves on the dome's slope: one tall lancet over the door with a
    // mullion and a transom, a round window with a lattice low on the left, a narrow slit high on the right (not a
    // matched pair: a pair at one height read as eyes); dark when cracked
    NB.win = [];
    const kAt = (z) => { const u = Math.max(0, Math.min(1, z / h)); for (let j = 1; j < POINTED.length; j++) if (u <= POINTED[j][0]) { const [u0, k0] = POINTED[j - 1], [u1, k1] = POINTED[j]; return k0 + (k1 - k0) * (u - u0) / (u1 - u0); } return 0; };
    const onDome = (a, z, d) => { const rr = r * kAt(z) + (d || 0); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z]; };
    if (kD > 0.95) {
      const z0 = 40, front = (x, z, d) => { const q = onDome(Math.PI / 2, z, d); return [cx + x, q[1], z]; };
      const lanc = archPts(3.6, 6.5, 13, 10), inner = archPts(2.6, 6, 11.6, 10), dark = dm >= 3;
      p.poly(lanc.map(([x, z]) => front(x, z0 + z, 0.9)), "#140a1c", { ol: "rgba(10,4,16,.9)", db: 8 });
      p.poly(inner.map(([x, z]) => front(x, z0 + 0.6 + z, 1.3)), dark ? "#3a2a4a" : "#c890ff", { emit: !dark, ol: false, db: 9 });
      for (const [a0, b0] of [[[0, z0 + 0.6], [0, z0 + 11.4]], [[-2.6, z0 + 6.2], [2.6, z0 + 6.2]]]) { const A = front(a0[0], a0[1], 1.6), B = front(b0[0], b0[1], 1.6); p.seg(A[0], A[1], A[2], B[0], B[1], B[2], "#1c0e26", 0.6, { db: 16 }); }
      if (!dark) NB.win.push(front(0, z0 + 6, 1.8));
      const [lx, ly] = onDome(1.12, 25, 0.6), [sx, sy] = onDome(2.08, 37, 0.6), dk2 = dm >= 3;
      p.ell(lx, ly + 0.5, 25, 3.6, 1.2, 3.8, "#140a1c", { ol: "rgba(10,4,16,.9)", db: 8 });
      p.ell(lx, ly + 0.9, 25, 2.6, 0.8, 2.8, dk2 ? "#3a2a4a" : "#c890ff", { emit: !dk2, ol: false, db: 9 });
      for (const [dx, dz, ex, ez2] of [[-2.6, 0, 2.6, 0], [0, -2.8, 0, 2.8], [-1.9, -1.9, 1.9, 1.9]]) p.seg(lx + dx * 0.98, ly + 1.4, 25 + dz, lx + ex * 0.98, ly + 1.4, 25 + ez2, "#1c0e26", dx && dz ? 0.3 : 0.45, { db: 10 });
      if (!dk2) NB.win.push([lx, ly + 1, 25]);
      p.ell(sx, sy + 0.5, 37, 1.7, 1, 4.6, "#140a1c", { ol: "rgba(10,4,16,.9)", db: 8 });
      p.ell(sx, sy + 0.8, 37, 0.9, 0.7, 3.6, "#c890ff", { emit: true, ol: false, db: 9 });
      NB.win.push([sx, sy + 1, 37]);
    }
    // the doorway: moonless shadow behind a veil in the owner's colour (torn with damage)
    const dy = cy + r * 0.98 + 0.5, dh = 26, dw = 9;
    if (kD > 0.6) p.poly(archPts(dw, dh * 0.5, dh, 10).map(([x, z]) => [cx + x, dy, z]), "#06030a", { ol: "rgba(20,10,30,.9)", db: 60 });
    const kVe = G.k(0.75, 0.95);
    if (kVe > 0.05) p.at(cx, dy + 1.2, dh, (c) => {
      for (const sd of [-1, 1]) {
        const tr = sd > 0 ? torn : torn * 0.6, bot = dh * C * (kVe - tr * 0.4);
        c.fillStyle = col; c.strokeStyle = rgba(sh(col, -0.6), 0.9); c.lineWidth = 0.4;
        c.beginPath(); c.moveTo(sd * dw * 0.2, -0.5); c.quadraticCurveTo(sd * dw * 0.9, 1, sd * dw * 1.02, dh * 0.5 * C * kVe); c.lineTo(sd * dw * 1.02, bot);
        if (tr) for (let k = 1; k <= 4; k++) c.lineTo(sd * dw * (1.02 - k * 0.12), bot - (k % 2 ? 2.5 * tr * 3 : 0)); else c.lineTo(sd * dw * 0.55, bot);
        c.quadraticCurveTo(sd * dw * 0.5, dh * 0.45 * C * kVe, sd * dw * 0.2, -0.5); c.fill(); c.stroke();
        c.strokeStyle = rgba(sh(col, -0.45), 0.6); for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(sd * dw * (0.3 + k * 0.15), 1); c.lineTo(sd * dw * (0.55 + k * 0.12), bot); c.stroke(); }
        if (!tr) { c.fillStyle = "rgba(240,220,255,.8)"; c.fillRect(sd > 0 ? dw * 0.55 : -dw * 1.02, bot - 1, dw * 0.47, 1); }
      }
    }, { db: 61 });
    if (kD > 0.6) p.box(cx, dy + 3, 0.6, 12, 2.2, 0.6, "#4a4458", { mat: { name: "fieldstone", a: 0.5 }, db: 62 });
    // the silver crescent on the crown (tarnished and bent with damage)
    if (G.k(0.85, 1) > 0.5) p.chain(Array.from({ length: 9 }, (_, i) => { const a = -2.3 + i / 8 * 4.6; return [cx + Math.sin(a) * 4.6, cy + 1, h + 5 + Math.cos(a) * 4.6 - (dm >= 3 && i > 5 ? (i - 5) * 1.2 : 0)]; }), 1.1, 1.1, dm >= 3 ? "#8a8ca0" : "#e8ecf8", { emit: dm < 3, ol: false });
    // thorn posts with witch-light lanterns; moonflowers and nightshade at the dome's foot
    NB.lant = [];
    for (const sd of [-1, 1]) {
      const x = cx + sd * 30, y = cy + 34, g = G.k(0.65, 0.9);
      sprout(p, g, x, y, 0, () => cane(p, [[x, y, 0], [x, y, 16], [x - sd * 4, y, 20]], 1.4, 0.8, "#1a1418", { seed: 9 + sd, every: 4, thorn: "#3a3040" }));
      if (g > 0.9) { const broken = dm >= 3 && sd > 0 || dm >= 4; const q = lantern(p, x - sd * 4, y, 20, 4, "#c080ff", broken); if (!broken) NB.lant.push(q); }
      banner(p, x + sd * 0.5, y + 1, 15, 5.5, 13, col, { rod: "#1a1418", g: G.k(0.75, 0.95), torn: sd < 0 ? torn : torn * 0.6 });
    }
    if (G.k(0.6, 0.85) > 0.5) for (let i = 0; i < 12; i++) { const a = 0.1 + i / 11 * (Math.PI - 0.2), x = cx + Math.cos(a) * (r + 3), y = cy + Math.sin(a) * (r + 3); if (Math.abs(x - cx) < 12 && y > cy + 20) continue; p.ell(x, y, 2, 2.6, 2, 1.6, i % 3 ? "#2a1a3a" : "#3a2a4a", { ol: false }); if (i % 2 && !(dm >= 2 && i % 4 === 3)) p.ell(x, y + 1, 3.6, 1.4, 1.2, 0.6, i % 4 === 1 ? "#f8f4ff" : star, { ol: "rgba(40,20,60,.6)", lw: 0.3 }); }
    litter(p, cx, cy + 26, 36, 14, dm, 27, VP, { petals: [star, "#f8f4ff"] });
  }
  const bowerLights = (st) => yardLights(st).concat([L(NB.cx, NB.cy + NB.r, 14, 30, "#8040c0", 0.5), L(NB.cx, NB.cy + 1, NB.h + 5, 30, "#e8f0ff", 0.45),
    L(NB.cx - 34, NB.cy + 34, 18, 22, "#c080ff", 0.65, true), L(NB.cx + 34, NB.cy + 34, 18, 22, "#c080ff", 0.65, true), L(NB.cx, NB.cy + NB.r, 38, 34, "#c890ff", 0.45, true)]);
  function bowerLive(p, st) {
    const t = st.t, { cx, cy, r, h } = NB, dy = cy + r * 0.98 + 0.5, dm = dmgOf(st);
    p.sort = false;
    yardLive(p, st);
    for (let i = 0; i < 5; i++) { const a = t * 0.15 + i * 1.3, x = cx + Math.cos(a) * 30, y = cy + 20 + Math.sin(a) * 14; p.at(x, y, 1, (c) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 16); g.addColorStop(0, "rgba(120,70,170,.22)"); g.addColorStop(1, "rgba(120,70,170,0)"); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 16, 9, 0, 0, TAU); c.fill(); }); }
    for (const [i, q] of NB.lant.entries()) p.glow(q[0], q[1], q[2], 6, "#c080ff", 0.6 + 0.2 * Math.sin(t * 5 + i * 2));
    if (dm < 3) p.glow(cx, cy + 1, h + 5, 8, "#e8f0ff", 0.4 + 0.1 * Math.sin(t * 0.8));
    for (const [i, [x, y, z]] of (NB.win || []).entries()) p.glow(x, y, z, 4, "#c890ff", (0.4 + 0.15 * Math.sin(t * 1.7 + i)) * (1 - dm * 0.15));
    if (Math.sin(t * 0.7) > -0.7) for (const sd of [-1, 1]) p.glow(cx + sd * 1.5, dy + 1, 15, 1.2, "#d0a0ff", 0.9);
    if (st.work) { p.glow(cx, dy + 1, 12, 10, "#8040c0", 0.35 + 0.15 * Math.sin(t * 3)); motes(p, t, 8, cx - 12, cx + 12, dy - 2, dy + 8, 2, 30, ["#c080ff", "#e0c0ff"], 3); }
    hurt(p, st, [[cx, cy, h * 0.6], [cx - 14, cy + 10, 30], [cx + 14, cy + 10, 30]]);
  }
  court("nightbower", { keep: NB, h: 86, body: bowerBody, live: bowerLive, lights: bowerLights, hit: 26 }, { cy: 62 });

  // ================================================================ neutral ruins: Ancient Spire, Relic Engine (2x2)
  // Neither belongs to anyone until captured: unowned they stand grey and dark, held they burn in the holder's colour.
  // (Unowned buildings are drawn in "#8a8a8a".)
  // a patch of worn ground under a building that has no yard: a soft-edged disc with pebbles
  function patch(p, x, y, rx, ry, c) {
    p.at(x, y, 0, (ctx) => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(${c},.85)`); g.addColorStop(0.75, `rgba(${c},.6)`); g.addColorStop(1, `rgba(${c},0)`);
      ctx.save(); ctx.scale(1, ry * S / rx); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
      const R = rng(x * 3 + y); ctx.fillStyle = "rgba(60,54,44,.35)"; for (let i = 0; i < 18; i++) { const a = R() * TAU, d = R() * rx * 0.85; ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 0.6 + R(), 0, TAU); ctx.fill(); }
      ctx.restore();
    }, { db: -1e5 });
  }
  const held = (col) => col !== "#8a8a8a";
  const heldC = (col) => OB.hex(OB.mix(col, "#ffffff", 0.35));
  // Ancient Spire (2x2, tall): a slender four-sided obelisk of pale stone banded in old bronze, on a stepped plinth,
  // glyphs climbing it and moss creeping up its foot, holding a crystal lens aloft in a bronze claw. Held, the lens
  // and glyphs burn in the holder's colour and a pale beacon rises from it with pulses of sight.
  const SP = { cx: 32, cy: 44, H: 70, lens: [32, 44, 84] };
  function spireBody(p, st) {
    const col = st.col, { cx, cy, H } = SP, live = held(col), lc = live ? heldC(col) : "#5e584a", dm = dmgOf(st);
    patch(p, cx, cy + 4, 27, 30, [138, 128, 108]);
    p.box(cx, cy, 2.5, 15, 15, 2.5, "#a29a88", { mat: { name: "ashlar", a: 0.5 }, bevel: true });
    p.box(cx, cy, 7, 11.5, 11.5, 2, "#b4ac9a", { mat: { name: "ashlar", a: 0.5 }, bevel: true });
    // the obelisk: four tapering faces, bronze bands, glyphs on the front face
    const w0 = 7.5, w1 = 4, z0 = 9, z1 = 9 + H;
    const B = [[-w0, -w0], [w0, -w0], [w0, w0], [-w0, w0]], T = B.map(([a, b]) => [a * w1 / w0, b * w1 / w0]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, front = i === 2;
      p.poly([[cx + B[i][0], cy + B[i][1], z0], [cx + B[j][0], cy + B[j][1], z0], [cx + T[j][0], cy + T[j][1], z1], [cx + T[i][0], cy + T[i][1], z1]], "#c8c0ac", { cull: true, mat: { name: "ashlar", a: 0.35 }, ao: 0.4,
        frame: [[cx + T[j][0], cy + T[j][1], z1], [B[i][0] - B[j][0], B[i][1] - B[j][1], 0], null], w: 2 * w0, h: H, decor: (ctx, pass) => {
          if (!pass) {
            for (let k = 1; k < 4; k++) { ctx.fillStyle = "#7a6a40"; ctx.fillRect(-2, H * k / 4 - 1.4, 2 * w0 + 4, 2.4); ctx.fillStyle = "rgba(255,230,160,.35)"; ctx.fillRect(-2, H * k / 4 - 1.4, 2 * w0 + 4, 0.6); }
            ctx.fillStyle = "rgba(70,100,40,.7)"; for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.arc(2 + (k * 3.7) % (2 * w0 - 2), H - 1 - (k % 4) * 2.2, 1.6, 0, TAU); ctx.fill(); }
            if (dm >= 2 && i >= 2) { ctx.strokeStyle = "rgba(30,24,16,.9)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(w0 * (i === 2 ? 0.5 : 1.4), H * 0.2); ctx.lineTo(w0 * 0.9, H * 0.35); ctx.lineTo(w0 * 1.2, H * 0.5); if (dm >= 3) { ctx.moveTo(w0 * 0.3, H * 0.7); ctx.lineTo(w0 * 0.8, H * 0.82); } ctx.stroke(); }
            return;
          }
          if (!front) return;
          ctx.save(); if (live) ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = lc; ctx.lineWidth = 0.7;
          for (let k = 0; k < 4; k++) { const y = H * (k + 0.5) / 4, x = w0 * (1 + (k % 2 ? 0.1 : -0.1)), r = 2; ctx.beginPath(); if (k % 2) { ctx.arc(x, y, r, 0.4, TAU - 0.4); } else { ctx.moveTo(x - r, y - r); ctx.lineTo(x, y + r); ctx.lineTo(x + r, y - r); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x, y + r * 0.2); } ctx.stroke(); }
          ctx.restore();
        } });
    }
    p.ell(cx, cy, z1 + 0.5, 4.2, 4.2, 1.4, "#8a7a4a", { spec: true });
    // the bronze claw and the lens
    const [lx, ly, lz] = SP.lens;
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.6; p.chain([[cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, z1], [cx + Math.cos(a) * 6.5, cy + Math.sin(a) * 6.5, lz - 6], [cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, lz + 2]], 1.2, 0.6, "#8a7a48", { ol: "rgba(40,30,10,.8)" }); }
    crystal(p, lx, ly, lz - 6, dm >= 4 ? 7 : 13, 3.6, live ? heldC(col) : "#9aa0a8", { n: 4, a0: 0.3, glint: live && dm < 3, cracked: dm >= 3 });
    for (const [x, y] of [[cx - 15, cy + 16], [cx + 14, cy + 17], [cx - 12, cy - 14]]) rock(p, x, y, 4, 3, 2.6);
    if (dm >= 2) for (const [x, y, s] of [[cx + 10, cy + 12, 2], [cx - 8, cy + 14, 1.6], [cx + 4, cy + 18, 1.3]].slice(0, dm - 1)) p.box(x, y, s * 0.6, s, s * 0.8, s * 0.6, "#c8c0ac", { mat: { name: "ashlar", a: 0.35 } });
  }
  const spireLights = (st) => held(st.col) ? [L(SP.lens[0], SP.lens[1], SP.lens[2], 46, heldC(st.col), 0.75 * (1 - dmgOf(st) * 0.15)), L(SP.cx, SP.cy + 8, 40, 20, heldC(st.col), 0.35)] : [];
  function spireLive(p, st) {
    const col = st.col; if (!held(col)) return;
    const t = st.t, lc = heldC(col), [lx, ly, lz] = SP.lens, pulse = 0.6 + 0.4 * Math.sin(t * 1.6);
    p.sort = false;
    p.glow(SP.cx, SP.cy + 2, 1, 30, lc, 0.18 + 0.1 * pulse);
    p.glow(lx, ly, lz, 14, lc, 0.45 + 0.2 * pulse);
    p.at(lx, ly, lz + 4, (c) => { c.globalCompositeOperation = "lighter"; const g = c.createLinearGradient(0, -50, 0, 0); g.addColorStop(0, rgba(lc, 0)); g.addColorStop(1, rgba(lc, 0.25 + 0.1 * pulse)); c.fillStyle = g; c.beginPath(); c.moveTo(-2.5, 0); c.lineTo(-8, -50); c.lineTo(8, -50); c.lineTo(2.5, 0); c.fill(); });
    for (let i = 0; i < 3; i++) { const r = (t * 0.5 + i / 3) % 1; p.at(lx, ly, lz, (c) => { c.strokeStyle = rgba(lc, (1 - r) * 0.5); c.lineWidth = 0.8; c.beginPath(); c.ellipse(0, 0, 6 + r * 16, (6 + r * 16) * 0.4, 0, 0, TAU); c.stroke(); }); }
  }
  OB.building("spire", { h: 100, tall: true, body: spireBody, live: spireLive, lights: spireLights, dmgArt: true, hit: 18 });

  // Relic Engine (2x2): an overgrown ancient machine-shrine: a bronze core in a stone cradle between two weathered
  // pylons, girdled by a great studded ring, a piston at its back, vines and moss reclaiming it. Held, the core glows in
  // the holder's colour, the ring's studs light and turn, the piston nods and motes rise as it yields its tribute.
  const RE = { cx: 32, cy: 46, cz: 22, rr: 17 };
  function relicBody(p, st) {
    const col = st.col, { cx, cy, cz, rr } = RE, live = held(col), dm = dmgOf(st);
    patch(p, cx, cy + 4, 27, 30, [138, 128, 108]);
    vcyl(p, cx, cy, 0, 10, 15, "#a29a86", { top: "#b4ac98", mat: { name: "ashlar", a: 0.5 }, bevel: true });
    for (const sd of [-1, 1]) { p.box(cx + sd * 19, cy, 9, 4, 5, 9, "#9a927e", { mat: { name: "ashlar", a: 0.5 }, bevel: true }); if (dm >= 3 && sd > 0) p.box(cx + 26, cy + 10, 1.6, 5, 6, 1.6, "#b4ac98", { mat: { name: "ashlar", a: 0.4 } }); else p.box(cx + sd * 19, cy, 19.5, 5, 6, 1.6, "#b4ac98", { mat: { name: "ashlar", a: 0.4 } }); }
    // the piston at the back (its rod is drawn live), the core, the ring round it
    vcyl(p, cx + 9, cy - 10, 10, 30, 2.4, "#6a7a5a", { top: "#8a9a6a", mat: { name: "iron", a: 0.3 } });
    p.ball(cx, cy, cz, 8, live ? heldC(col) : "#6a7062", { spec: true, emit: live, mat: live ? null : { name: "mottle", a: 0.4 } });
    p.band(cx, cy, cz, 8.05, 8.05, 8.05, 2, -0.6, 0.6, "#3a4030", { ol: false });
    if (dm >= 2) { p.seg(cx - 3, cy + 7.4, cz + 5, cx - 1, cy + 7.9, cz + 1, "#101408", 0.6, { db: 2 }); p.seg(cx - 1, cy + 7.9, cz + 1, cx - 2.5, cy + 7.6, cz - 3, "#101408", 0.5, { db: 2 }); }
    for (const sd of [-1, 1]) p.cap(cx + sd * 8, cy, cz, cx + sd * 15, cy, cz, 1.2, "#5a6a48");
    const ring = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz]; });
    p.chain(ring, 2.3, 2.3, "#7a8a5a", { ol: "rgba(30,40,20,.9)", mat: { name: "iron", a: 0.2 } });
    // vines and moss
    for (const sd of [-1, 1]) p.chain([[cx + sd * 22, cy + 6, 0.5], [cx + sd * 21, cy + 6.5, 10], [cx + sd * 17, cy + 5, 18], [cx + sd * 13, cy + 3, cz + 1]], 0.7, 0.5, "#2c4a1c", { ol: false });
    for (let i = 0; i < 7; i++) p.ell(cx - 15 + i * 5, cy + 15 + (i % 2), 6 + (i % 3), 2.4, 1.4, 1.4, i % 2 ? "#5c7a34" : "#4a6a2a", { mat: { name: "moss" } });
    for (const [x, y] of [[cx - 22, cy + 22], [cx + 20, cy + 24]]) rock(p, x, y, 4, 3, 2.6);
  }
  function relicLive(p, st) {
    const col = st.col, live = held(col), t = st.t, { cx, cy, cz, rr } = RE, lc = live ? heldC(col) : "#4a5240", rot = live ? t * 0.6 : 0.35;
    p.sort = true;
    const pl = live ? 4 + Math.sin(t * 2) * 4 : 1;
    p.cap(cx + 9, cy - 10, 30, cx + 9, cy - 10, 34 + pl, 1.2, "#8a9a6a");
    p.box(cx + 9, cy - 10, 35 + pl, 3, 1.6, 1.2, "#6a7a5a", {});
    for (let i = 0; i < 8; i++) { const a = rot + i / 8 * TAU; p.ball(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz + 2, 1.5, lc, { emit: live, ol: "rgba(20,26,14,.8)" }); }
    if (!live) return;
    p.glow(cx, cy, cz, 18, lc, 0.4 + 0.2 * Math.sin(t * 1.6));
    motes(p, t, 6, cx - 6, cx + 6, cy - 6, cy + 6, cz + 6, 36, [lc, "#ffffff"], 6);
  }
  const relicLights = (st) => held(st.col) ? [L(RE.cx, RE.cy, RE.cz, 44, heldC(st.col), 0.7 * (1 - dmgOf(st) * 0.15))] : [];
  OB.building("relic", { h: 44, body: relicBody, live: relicLive, lights: relicLights, dmgArt: true, hit: 18 });

  // ================================================================ Syndicate Blockhouse (3x3, co-op)
  // A low casemate of poured stone and iron plate: a battered foot, pour lines, gun loops and an iron door, the owner's
  // stripe round its brow, sandbags along the roof's edge and an iron plate in its middle; a lookout lamp on a mast
  // sweeps the ground (it spots hidden units) and a flag flies. The turret: a heavy iron cupola banded in the owner's
  // colour, its cannon turning to the target and recoiling as it fires (muzzle marked).
  const BK = { x0: 10, x1: 86, y0: 34, y1: 98, h: 22, cup: [44, 62], lamp: [74, 44] };
  function blockBody(p, st) {
    const col = st.col, { x0, x1, y0, y1, h } = BK, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, dm = dmgOf(st);
    patch(p, cx, cy + 4, 46, 58, [106, 96, 80]);
    // the battered foot and the walls
    p.box(cx, cy, 2.5, hx + 3, hy + 3, 2.5, "#4a4743", { mat: { name: "ashlar", a: 0.3 }, bevel: true });
    p.box(cx, cy, 5 + (h - 5) / 2, hx, hy, (h - 5) / 2, "#8a8680", { mat: { name: "ashlar", a: 0.25 }, ao: 0.5, decor: { f: (ctx, w, hh, pass) => {
      if (pass) return;
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 0.6; for (let y = 4; y < hh; y += 4.5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.fillStyle = col; ctx.fillRect(0, 0.6, w, 3.6); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 4.2, w, 0.5);
      for (const ex of [8, 22, w - 30, w - 16]) { ctx.fillStyle = "#0d0c0b"; ctx.fillRect(ex, 6, 8, 3.2); ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(ex, 9.2, 8, 0.6); }
      ctx.fillStyle = "#2e2d2f"; ctx.fillRect(w / 2 - 5, hh - 12.5, 10, 12.5); ctx.strokeStyle = "#0c0c0d"; ctx.lineWidth = 0.8; ctx.strokeRect(w / 2 - 5, hh - 12.5, 10, 12.5);
      ctx.fillStyle = "#9a9ca4"; for (const [x, y] of [[-3.5, -10.5], [3.5, -10.5], [-3.5, -2.5], [3.5, -2.5]]) { ctx.beginPath(); ctx.arc(w / 2 + x, hh + y, 0.6, 0, TAU); ctx.fill(); }
      // shell scars: chipped pockmarks and cracks running from them, more with each bucket
      const Rd = rng(31); for (let k = 0; k < dm * 3; k++) { const x = Rd() * w, y = 5 + Rd() * (hh - 7), r = 1 + Rd() * 1.6; ctx.fillStyle = "rgba(40,36,32,.85)"; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(30,28,26,.8)"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (Rd() - 0.5) * 8, y + Rd() * 6); ctx.stroke(); }
    }, e: (ctx, w, hh, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0.8, w, 2.6); ctx.fillStyle = "#0d0c0b"; for (const ex of [w * 0.3, w * 0.65]) ctx.fillRect(ex, 6, 7, 3); } },
       w: (ctx, w, hh, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0.8, w, 2.6); ctx.fillStyle = "#0d0c0b"; for (const ex of [w * 0.3, w * 0.65]) ctx.fillRect(ex, 6, 7, 3); } } } });
    // the roof slab, the iron plate, sandbags round the edge
    p.box(cx, cy, h + 0.8, hx + 1.5, hy + 1.5, 0.8, "#6e6a64", { mat: { name: "ashlar", a: 0.25 } });
    p.box(cx, cy + 2, h + 1.9, hx - 12, hy - 10, 0.4, "#5a5c64", { mat: { name: "iron", a: 0.5 }, spec: true });
    const bag = (x, y, a, c) => { p.push(); p.tr(x, y, h + 3); p.rz(a); p.ell(0, 0, 0, 4.2, 2.5, 1.9, c, { mat: { name: "fibre", a: 0.35 }, ol: "rgba(74,63,40,.9)" }); p.pop(); };
    let nb = 0; const gone = () => dm >= 2 && (nb++ * 7) % 10 < dm * 1.5;
    for (let x = x0 + 3; x <= x1 - 3; x += 8) { if (!gone()) bag(x, y0 + 1, 0, "#9a8a66"); if (!gone()) bag(x, y1 - 1, 0, "#a8976f"); }
    for (let y = y0 + 9; y <= y1 - 9; y += 8) { if (!gone()) bag(x0 + 1, y, Math.PI / 2, "#9a8a66"); if (!gone()) bag(x1 - 1, y, Math.PI / 2, "#a8976f"); }
    if (dm >= 2) for (let k = 0; k < dm * 2; k++) { const R2 = rng(k + 40), x = cx + (R2() - 0.5) * 90, y = y1 + 4 + R2() * 14; p.box(x, y, 0.8, 1.6 + R2() * 1.6, 1.2 + R2(), 0.8, k % 2 ? "#8a8680" : "#6e6a64", { mat: { name: "ashlar", a: 0.3 } }); }
    // the lookout mast and its lamp, the flag
    const [lx, ly] = BK.lamp;
    p.cap(lx, ly, h + 2, lx, ly, h + 22, 0.9, "#2a2420");
    p.ell(lx, ly, h + 23, 3, 3, 2.6, "#c8a050", { spec: true }); p.ell(lx, ly + 1.5, h + 23, 2, 1.4, 1.8, "#fff2c0", { emit: true, ol: false });
    p.cap(x0 + 6, y0 + 6, h + 2, x0 + 6, y0 + 6, h + 26, 0.6, "#2a2420");
    p.poly([[x0 + 6, y0 + 6, h + 26], [x0 + 22, y0 + 7, h + 24], [x0 + 6, y0 + 6, h + 19]], col, { back: sh(col, -0.3) });
    // the cupola ring the turret turns on
    vcyl(p, BK.cup[0], BK.cup[1], h + 1, h + 4, 15, "#232428", { top: "#2e3034", mat: { name: "iron", a: 0.4 } });
  }
  function blockTurret(p, st) {
    const col = st.col, firing = st.pose === "attack", f = firing ? st.f : 1, rc = firing ? -6 * Math.max(0, 1 - f * 2) : 0;
    p.dome(0, 0, 0, 13, 9, "#4a4c54", { mat: { name: "iron", a: 0.5 }, spec: true });
    p.band(0, 0, 0, 13.05, 13.05, 9.05, 2, 1, 3.4, col, { ol: false });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; p.ball(Math.cos(a) * 12.2, Math.sin(a) * 12.2, 4.6, 0.6, "#9a9ca4", { ol: false }); }
    p.box(10 + rc / 2, 0, 4, 4, 5, 3.6, "#34363c", { mat: { name: "iron", a: 0.4 } });
    p.cap(12 + rc, 0, 4, 31 + rc, 0, 4, 2.6, "#585a62", { r1: 2.3 });
    p.cap(29 + rc, 0, 4, 34 + rc, 0, 4, 3.2, "#2a2b2f");
    p.ell(34.4 + rc, 0, 4, 0.6, 1.8, 1.8, "#050505", { ol: false });
    p.ell(-3, -3, 9.4, 3, 3, 1.2, "#3a3c42", { spec: true });
    p.mark("muzzle", 35 + rc, 0, 4);
    if (firing && f < 0.25) p.glow(37, 0, 4, 12, "#ffb060", 0.8 * (1 - f / 0.25), { db: 90 });
  }
  function blockLive(p, st) {
    const t = st.t, [lx, ly] = BK.lamp, z = BK.h + 23, la = t * 0.9;
    p.sort = false;
    p.glow(lx, ly, z, 6, "#fff2c0", 0.6);
    p.at(lx, ly, z, (c) => { c.globalCompositeOperation = "lighter"; const g = c.createRadialGradient(0, 0, 2, 0, 0, 60); g.addColorStop(0, "rgba(255,244,200,.28)"); g.addColorStop(1, "rgba(255,244,200,0)"); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.ellipse(0, 0, 60, 60 * S, 0, la - 0.28, la + 0.28); c.closePath(); c.fill(); });
    if (st.hp < 0.5) { const sm = st.hp < 0.25 ? 4 : 2; p.puffs(48, 60, BK.h + 2, t, sm, { rise: 40, size: 4, dark: true, rate: 0.4, drift: 10 }); }
  }
  // the lookout lamp's sweeping beam (the same angle as the live sweep), and its gun loops lit from inside
  function blockLights(st) {
    const [lx, ly] = BK.lamp, la = (st.t || 0) * 0.9;
    return [{ x: lx, y: ly, z: BK.h + 23, r: 14, col: "#fff2c0", a: 0.9, night: true, cone: { yaw: la, spread: 0.28, len: 90 } },
      L(30, BK.y1 + 1, 12, 16, "#ffcf80", 0.45, true), L(66, BK.y1 + 1, 12, 16, "#ffcf80", 0.45, true), L(48, BK.y1 + 2, 6, 18, "#ffcf80", 0.35, true)];
  }
  OB.building("blockhouse", { h: 60, body: blockBody, live: blockLive, lights: blockLights, dmgArt: true, hit: 30,
    turret: { at: [BK.cup[0], BK.cup[1], BK.h + 4], r: 40, h: 16, draw: blockTurret, attack: { n: 3, dur: 0.3 } } });

  // the shared parts, for the other art files (and the props) to reuse
  OB.COURT = { crystal, cluster, toad, gem, banner, lantern, rock, fern, yard, yardLive, motes, hurt, zMax, leafMass, leafSpire, menhir, bone, nest, lift, grower, cocoon, litter, cracks, pod, L };
  void PAL;
})();
