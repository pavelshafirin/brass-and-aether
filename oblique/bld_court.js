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
// shows while it works, and damage (below two-thirds health leaves wilt and fall; below half embers glow in the wood).
// Construction: a Court building grows from the Sprig that planted it (courtCons): the Sprig sinks into the ground,
// glowing roots spread over the plot, shoots and vines climb with the growth.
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
    const lo = ring(r, 0), hi = ring(r * 0.94, hb), tip = [0, 0, h], lt = sh(col, 0.3), ol = rgba(sh(col, -0.6), 0.8);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      p.poly([lo[i], lo[j], hi[j], hi[i]], i % 2 ? col : sh(col, 0.14), { cull: true, ol, lw: 0.5 });
      p.poly([hi[i], hi[j], tip], i % 2 ? lt : sh(col, 0.45), { cull: true, ol, lw: 0.5 });
    }
    if (o.glint !== false) p.seg(lo[1][0] * 0.4, lo[1][1] * 0.4, hb * 0.15, hi[1][0] * 0.4, hi[1][1] * 0.4, hb * 0.95, "rgba(255,255,255,.55)", Math.max(0.35, r * 0.12), { db: 2 });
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
  function gem(p, x, y, h, col) {
    p.box(x, y, h * 0.22, h * 0.3, h * 0.26, h * 0.22, "#8e887a", { mat: { name: "fieldstone", a: 0.7 }, bevel: true });
    crystal(p, x, y, h * 0.44, h * 0.9, h * 0.2, sh(col, 0.15), { a0: 0.5, glint: false });
    return [x, y, h * 1.2];
  }
  // a banner in the owner's colour hung from a rod at (x, y, z), w wide and h long, facing south (o.yaw turns it):
  // shaded in folds, a pale trim and the Court's device (a pale seed with a sprout)
  function banner(p, x, y, z, w, h, col, o) {
    o = o || {};
    p.push(); p.tr(x, y, z); if (o.yaw) p.rz(o.yaw);
    const hw = w / 2, tail = w * 0.42, sway = o.sway || 0;
    p.poly([[-hw, 0, 0], [hw, 0, 0], [hw + sway, 0, -h], [sway, 0, -h + tail], [-hw + sway, 0, -h]], col, {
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
      },
    });
    if (!o.noRod) p.cap(-hw - 0.9, 0, 0.2, hw + 0.9, 0, 0.2, Math.max(0.35, w * 0.07), o.rod || "#5a3e24");
    p.pop();
  }
  // a seed-lantern hanging on a cord from (x, y, z), len long: a warm glass bead; returns its centre for the glow
  function lantern(p, x, y, z, len, c) {
    p.seg(x, y, z, x, y, z - len, "rgba(40,28,16,.85)", 0.35);
    p.ell(x, y, z - len - 1.3, 1.3, 1.3, 1.7, c || "#ffd88a", { emit: true, ol: "rgba(90,60,20,.8)", lw: 0.35 });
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
  function leafMass(p, x, y, z, rx, ry, pal, seed, o) {
    o = o || {};
    if (p.shadow) { p.ell(x, y, z, rx * 0.92, rx * 0.8, ry * 0.95, "#000"); return; }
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
      const lobePath = (cx, cy, lr, grow, Rj) => {
        const m = 11; ctx.beginPath();
        for (let k = 0; k <= m; k++) { const b = k / m * TAU, rr = lr * (0.86 + 0.2 * Rj[k % m]) + grow; k ? ctx.lineTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.92) : ctx.moveTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.92); }
        ctx.closePath();
      };
      const jit = lobes.map(() => Array.from({ length: 11 }, () => R()));
      // the outline: every lobe a little larger, in the darkest tone
      ctx.fillStyle = o.ol || "rgba(12,18,8,.85)";
      lobes.forEach(([cx, cy, lr], i) => { lobePath(cx, cy, lr, 0.9, jit[i]); ctx.fill(); });
      const leafN = (lr) => Math.round(lr * lr * (o.needle ? 1.1 : 0.55) * (1 - (o.sparse || 0) * 0.7));
      const lsz = o.leaf || Math.max(1.1, mn * 0.11);
      lobes.forEach(([cx, cy, lr], i) => {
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
        if (o.flowers) for (let k = 0; k < lr * 0.6; k++) { const a = R() * TAU, d = Math.sqrt(R()) * lr * 0.85; ctx.fillStyle = o.flowers[k % o.flowers.length]; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.5 + R() * 0.45, 0, TAU); ctx.fill(); }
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
        ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 1 / S);
        const vg = ctx.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.32)");
        ctx.fillStyle = vg; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
        const wash = ctx.createRadialGradient(0, 0, rx * 0.3, 0, 0, rx); wash.addColorStop(0, rgba(col, 0)); wash.addColorStop(0.7, rgba(col, 0.2)); wash.addColorStop(1, rgba(col, 0.55));
        ctx.fillStyle = wash; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
        ctx.restore();
        if (o.paint) o.paint(ctx, 0, W, D);
        // pebbles and flowers, some in the owner's colour
        for (let i = 0; i < W * 0.14; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 0.85; ctx.fillStyle = R() < 0.5 ? "#8e8676" : "#a49c8a"; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 0.8 + R(), (0.8 + R()) / S * 0.8, 0, 0, TAU); ctx.fill(); }
        for (let i = 0; i < W * 0.12; i++) {
          const a = R() * TAU, d = 0.25 + 0.6 * R(), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d, c = R() < 0.4 ? "#f2e6f0" : R() < 0.5 ? "#e9d870" : col;
          for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + Math.cos(b) * 0.8, y + Math.sin(b) * 0.8 / S, 0.6, 0, TAU); ctx.fill(); }
          ctx.fillStyle = "#e8b030"; ctx.beginPath(); ctx.arc(x, y, 0.4, 0, TAU); ctx.fill();
        }
        // the fairy ring: a dark bed, the team band (mossy), a pale inner line and a soft inner wash
        ctx.lineJoin = "round";
        el(ctx, 0.95); ctx.strokeStyle = rgba(sh(col, -0.6), 0.9); ctx.lineWidth = Math.max(3.4, W * 0.075); ctx.stroke();
        el(ctx, 0.95); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.4, W * 0.052); ctx.stroke();
        el(ctx, 0.89); ctx.strokeStyle = rgba(sh(col, 0.45), 0.65); ctx.lineWidth = Math.max(0.8, W * 0.014); ctx.stroke();
        el(ctx, 0.85); ctx.strokeStyle = rgba(col, 0.32); ctx.lineWidth = Math.max(1.4, W * 0.03); ctx.stroke();
        const tp = [];
        for (let i = 0; i < W * 0.8; i++) { const a = R() * TAU, k = 0.99 + 0.05 * R(); tp.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k, 2 + R() * 2]); }
        tufts(ctx, tp, R);
      } else {
        ctx.save(); ctx.globalCompositeOperation = "lighter";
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
      toad(p, cx + Math.cos(a) * rx * 0.97, cy + Math.sin(a) * ry * 0.97, s, col);
    }
    const gems = yardGems(st, o);
    for (const [x, y, h] of gems) gem(p, x, y, h, col);
    return gems;
  }
  // the gems' glow and pulse (live)
  function yardLive(p, st, o) {
    const t = st.t;
    for (const [i, [x, y, h]] of yardGems(st, o).entries()) p.glow(x, y, h * 1.05, h * 2.2, st.col, 0.42 + 0.18 * Math.sin(t * 2 + i * 1.3));
  }
  // drifting motes of light rising in a box (live): n motes, x0..x1 / y0..y1 / z0..z0+rise
  function motes(p, t, n, x0, x1, y0, y1, z0, rise, cols, seed) {
    const R = rng(seed || 7);
    for (let i = 0; i < n; i++) {
      const ph = (t * (0.12 + R() * 0.1) + R()) % 1, x = x0 + (x1 - x0) * R() + Math.sin(t * 1.3 + i) * 2.5, y = y0 + (y1 - y0) * R(), z = z0 + ph * rise;
      p.glow(x, y, z, 2.2, cols[i % cols.length], 0.65 * Math.sin(ph * Math.PI));
    }
  }
  // Damage, the Court's own way (live): below two-thirds health leaves wilt and fall from the spots given; below half,
  // embers glow and flicker in the wood there. spots: [[x, y, z], ...]
  function hurt(p, st, spots) {
    const hp = st.hp == null ? 1 : st.hp, t = st.t;
    if (hp >= 0.66 || !spots) return;
    const k = cl01((0.66 - hp) / 0.4);
    for (const [i, [x, y, z]] of spots.entries()) {
      for (let j = 0; j < 2; j++) {
        const ph = (t * 0.35 + i * 0.37 + j * 0.5) % 1, fx = x + Math.sin(t * 2 + i + j * 3) * 4 + ph * 6, fz = z - ph * Math.min(z, 34);
        p.at(fx, y + j * 3, fz, (c) => { c.globalAlpha = k * Math.sin(ph * Math.PI); c.fillStyle = j ? "#8a6a2a" : "#a07a34"; c.rotate(t * 3 + i); c.beginPath(); c.ellipse(0, 0, 1.6, 0.8, 0, 0, TAU); c.fill(); });
      }
      if (hp < 0.5) {
        const f = 0.5 + 0.5 * Math.sin(t * 9 + i * 2.3) * Math.sin(t * 5.1 + i);
        p.glow(x, y, z * 0.6, 5 + 3 * f, "#ff7a2a", (0.35 + 0.35 * f) * cl01((0.5 - hp) / 0.3 + 0.3));
        p.glow(x, y, z * 0.6, 1.6, "#ffd080", 0.7 * f);
      }
    }
  }
  // A Court building growing (the view reveals the body from the ground up; this draws what grows it): the Sprig that
  // planted it, kneeling at the front of the plot, sinks into the ground in the first third; glowing roots run out
  // over the plot; shoots and vines climb round the footprint with the growth, motes of green light rising.
  function courtCons(p, st) {
    const W = st.n, D = st.D, t = st.t, g = st.p, col = st.col, cx = W / 2, cy = D * 0.66;
    p.sort = false;
    const nr = W >= 96 ? 9 : 6, R = rng(W + 11);
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * TAU + R() * 0.4, L = (0.25 + 0.75 * ez(cl01(g * 2.2))) * (W * 0.42) * (0.75 + 0.35 * R());
      const pts = [[cx, cy, 0.4]];
      for (let k = 1; k <= 3; k++) { const u = k / 3, b = a + Math.sin(i * 3 + k) * 0.35; pts.push([cx + Math.cos(b) * L * u, cy + Math.sin(b) * L * u / S * 0.8, 0.4]); }
      p.chain(pts, 1.4, 0.3, "#6a4c30", { ol: "rgba(30,20,10,.7)" });
      const e = pts[3]; p.glow(e[0], e[1], 1, 4, "#a8f0a0", 0.4 + 0.25 * Math.sin(t * 3 + i));
    }
    // the Sprig, kneeling and sinking into the earth (gone by a third of the way)
    const sk = 1 - cl01(g / 0.34);
    if (sk > 0) {
      const s = 1.5 * (0.45 + 0.55 * sk);
      p.push(); p.tr(cx, cy, 0); p.sc(s);
      p.ell(0, 0, 5, 3.2, 2.8, 4.6, "#5c7a34", { mat: { name: "moss" } });
      p.ell(0, 0.3, 10.5, 2.8, 2.6, 2.6, "#6a8a3c", { mat: { name: "moss" } });
      for (const sd of [-1, 1]) {
        p.chain([[sd * 2.2, 0.5, 8], [sd * 4.5, 1, 11 + Math.sin(t * 4 + sd) * 0.6], [sd * 5.5, 0.6, 14]], 0.55, 0.25, "#6a4c30");
        p.chain([[sd * 1.2, 0, 12.5], [sd * 2.8, -0.5, 15.5], [sd * 3.8, -0.8, 16.5]], 0.4, 0.2, "#7a5a38");
        p.ell(sd * 1.05, 2.4, 10.8, 0.55, 0.3, 0.7, "#d8ffd0", { emit: true, ol: false });
      }
      p.pop();
      p.glow(cx, cy, 6, 12, "#c0ffb0", 0.35 * sk + 0.15);
    }
    // shoots climbing round the footprint, as high as the growth has reached
    const top = Math.max(6, st.hz || 10), ns = W >= 96 ? 8 : W >= 64 ? 6 : 4;
    for (let i = 0; i < ns; i++) {
      const u = (i + 0.5) / ns, x = 4 + (W - 8) * u, y = D - 5 - Math.abs(u - 0.5) * D * 0.5, h = top * (0.55 + 0.45 * Math.sin(i * 2.1 + 1) ** 2) * cl01(g * 1.6 + 0.1);
      if (h < 2) continue;
      const sw = Math.sin(t * 1.2 + i) * 1.2;
      p.chain([[x, y, 0], [x + Math.sin(i) * 3 + sw * 0.3, y - 1, h * 0.5], [x + Math.sin(i * 1.7) * 2 + sw, y - 2, h]], 1.5, 0.35, i % 2 ? "#5a7a30" : "#6a4c30");
      p.ell(x + Math.sin(i * 1.7) * 2 + sw, y - 2, h + 1, 2, 1.4, 1, "#7aa848", { ol: false });
      p.glow(x + Math.sin(i * 1.7) * 2 + sw, y - 2, h + 1, 5, "#a8f0a0", 0.3 + 0.2 * Math.sin(t * 3 + i));
    }
    motes(p, t, 8, 6, W - 6, D * 0.3, D - 6, 2, Math.max(16, top), ["#c8ffb8", "#fff0b0", col], W);
  }

  // ================================================================ Heart Grove (4x4)
  // An ancient tree with a glowing door in its trunk and cyan sap-veins climbing the bark, flaring roots, a broad low
  // canopy hung with wisteria, seed-lanterns and banners in the owner's colour, two leaf-thatched huts with lit round
  // windows, a moonwell before it, all on the owner's fairy ring. The crown spreads wide rather than tall.
  // live: fairy lights twinkling in the crown, the lanterns, the door's and the moonwell's glow (a Sprig of light in
  // the door while it works), motes, the ring's gems.
  const HG = { cx: 64, cy: 100, lanterns: [], banners: [[22, 108], [40, 116], [88, 116], [107, 108]] };
  const DOME = [[0, 1], [0.3, 0.95], [0.55, 0.82], [0.75, 0.62], [0.9, 0.38], [1, 0.06]];
  function hut(p, hx, hy, col) {
    p.vcyl(hx, hy, 0, 9, 15, "#6a4a2c", { top: false, mat: { name: "planks", a: 0.85, rot: 90 }, ao: 0.6, decor: (ctx, at, pass) => {
      at(0, 8.6, (c) => { if (!pass) { c.fillStyle = "#2a1a0e"; c.beginPath(); c.moveTo(-3, 7); c.lineTo(-3, 1.6); c.quadraticCurveTo(0, -1.6, 3, 1.6); c.lineTo(3, 7); c.fill(); } else { c.fillStyle = "rgba(255,210,120,.85)"; c.beginPath(); c.moveTo(-2.2, 7); c.lineTo(-2.2, 1.9); c.quadraticCurveTo(0, -0.6, 2.2, 1.9); c.lineTo(2.2, 7); c.fill(); } });
      for (const a of [-0.8, 0.8]) at(a, 4, (c) => { if (!pass) { c.fillStyle = "#3a2414"; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill(); } else { c.fillStyle = "rgba(255,200,110,.9)"; c.beginPath(); c.arc(0, 0, 1.4, 0, TAU); c.fill(); c.strokeStyle = "#3a2414"; c.lineWidth = 0.35; c.beginPath(); c.moveTo(-1.4, 0); c.lineTo(1.4, 0); c.moveTo(0, -1.4); c.lineTo(0, 1.4); c.stroke(); } });
    } });
    leafSpire(p, hx, hy, 8.5, 16.5, 15.5, "#8aaa40", { prof: DOME, rim: "#7a5a34" });
    for (let i = 0; i < 6; i++) {                                         // woven ribs over the thatch
      const a = i / 6 * TAU + 0.3, pts = [];
      for (let k = 0; k <= 4; k++) { const e = k / 4 * Math.PI / 2; pts.push([hx + Math.cos(a) * 16.8 * Math.cos(e), hy + Math.sin(a) * 16.8 * Math.cos(e), 8.5 + 15.3 * Math.sin(e)]); }
      p.chain(pts, 0.7, 0.45, "#7a5a34", { ol: "rgba(30,20,10,.6)" });
    }
    p.cap(hx, hy, 23, hx, hy, 27, 0.6, "#7a5a34");
    crystal(p, hx, hy, 26.5, 5, 1.1, "#d8fff0", { glint: false });
    p.band(hx, hy, 8.5, 16.6, 16.6, 15.1, 2, 0.2, 2.4, col, { db: 0.05 });
  }
  function heartBody(p, st) {
    const col = st.col, D = st.D, { cx, cy } = HG;
    yard(p, st, { paint: (ctx, pass) => {
      if (pass) return;
      // the trodden ground round the roots, a path of stepping stones from the door to the well
      ctx.fillStyle = "rgba(40,28,16,.35)"; ctx.beginPath(); ctx.ellipse(cx, cy + 8, 40, 34, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 4; i++) { ctx.fillStyle = "#a49c88"; ctx.beginPath(); ctx.ellipse(cx + (i % 2 ? 2 : -2), cy + 30 + i * 8, 3.4, 2.6, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(40,30,20,.6)"; ctx.lineWidth = 0.4; ctx.stroke(); }
    } });
    const R = rng(11);
    for (let i = 0; i < 11; i++) {                                         // flaring roots
      const a = Math.PI * -0.05 + i / 10 * Math.PI * 1.1 + (i % 2 ? 0.08 : -0.08), L = 30 + R() * 10;
      p.chain([[cx + Math.cos(a) * 12, cy + Math.sin(a) * 10, 14], [cx + Math.cos(a) * 22, cy + Math.sin(a) * 19, 5], [cx + Math.cos(a) * L, cy + Math.sin(a) * L * 0.95, 0.6]], 6.5, 1.6, "#94724e", { ol: "rgba(30,20,12,.8)" });
    }
    for (const a of [-2.2, -1.6, -1.0]) p.chain([[cx + Math.cos(a) * 12, cy + Math.sin(a) * 10, 12], [cx + Math.cos(a) * 30, cy + Math.sin(a) * 26, 0.6]], 5, 1.5, "#5e4230");
    // the trunk: bark, the glowing door, cyan sap-veins
    p.vcyl(cx, cy, 0, 64, 21, "#b08860", { r1: 13, top: false, mat: { name: "bark", a: 0.55 }, ao: 0.5, decor: (ctx, at, pass) => {
      if (pass) lift(ctx, 0.5);
      if (pass === 0) {
        at(0, 39, (c) => { c.fillStyle = "#4a3020"; c.beginPath(); c.moveTo(-9, 32); c.lineTo(-9, 10); c.quadraticCurveTo(-9, -4, 0, -7); c.quadraticCurveTo(9, -4, 9, 10); c.lineTo(9, 32); c.fill(); c.fillStyle = "#2a180c"; c.beginPath(); c.moveTo(-7, 32); c.lineTo(-7, 10); c.quadraticCurveTo(-7, -2, 0, -4.4); c.quadraticCurveTo(7, -2, 7, 10); c.lineTo(7, 32); c.fill(); });
        at(-0.2, 44, (c) => { c.fillStyle = "#3a2414"; c.beginPath(); c.ellipse(0, 0, 2.6, 3.6, 0, 0, TAU); c.fill(); });
      } else {
        at(0, 39, (c) => {
          const g = c.createLinearGradient(0, -4, 0, 32); g.addColorStop(0, "rgba(255,250,214,1)"); g.addColorStop(0.6, "rgba(255,206,110,.98)"); g.addColorStop(1, "rgba(255,170,70,.95)");
          c.fillStyle = g; c.beginPath(); c.moveTo(-5.6, 32); c.lineTo(-5.6, 10); c.quadraticCurveTo(-5.6, -1, 0, -2.8); c.quadraticCurveTo(5.6, -1, 5.6, 10); c.lineTo(5.6, 32); c.fill();
          c.strokeStyle = "rgba(120,70,20,.5)"; c.lineWidth = 0.5; c.beginPath(); c.moveTo(0, -2.6); c.lineTo(0, 32); c.stroke();
        });
        for (const [a0, ph] of [[-0.7, 0], [0.55, 1.3], [-0.35, 2.4], [0.9, 3.1]]) for (let z = 8; z < 60; z += 4) {
          const a = a0 + Math.sin(z * 0.12 + ph) * 0.18;
          at(a, z, (c) => { c.strokeStyle = "rgba(140,255,230,.55)"; c.lineWidth = 0.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(z * 0.12 + ph) * 1.2, -4); c.stroke(); });
        }
        at(-0.2, 44, (c) => { c.fillStyle = "rgba(255,190,90,.85)"; c.beginPath(); c.ellipse(0, 0, 1.6, 2.4, 0, 0, TAU); c.fill(); });
      }
    } });
    banner(p, cx - 15, cy + 17, 34, 7, 20, col, { yaw: -0.5 });
    banner(p, cx + 15, cy + 17, 34, 7, 20, col, { yaw: 0.5 });
    // boughs out to the crown: a broad, low crown of leaf masses set back over the trunk, so the door stays in view
    const masses = [[64, 60, 34, 22, 1], [26, 74, 24, 18, 2], [102, 72, 25, 18, 3], [44, 88, 22, 16, 4], [86, 88, 23, 16, 5], [64, 76, 26, 17, 6], [10, 92, 14, 11, 7], [118, 92, 14, 11, 8]];
    const crown = masses.map(([x, y, rx, ry, sd]) => [x, y, Math.min(zMax(y, ry), sd > 6 ? 58 : 84 + (sd === 6 ? 6 : 0)), rx, ry, sd]);
    for (const [x, y, z] of crown) p.chain([[cx + (x - cx) * 0.06, cy - 2, 54], [cx + (x - cx) * 0.5, (cy + y) / 2, z - 10], [x, y + 4, z - 8]], 4.2, 1.8, "#6a4c34", { ol: "rgba(30,20,12,.8)" });
    const GPAL = ["#14240c", "#2a4418", "#426a26", "#6a9a38", "#a2c85a"];
    for (const [x, y, z, rx, ry, sd] of crown) leafMass(p, x, y, z, rx, ry, GPAL, sd * 37 + 5, { flowers: ["#f4e8fa", "#c8a0e8", "#fff6d0"] });
    // wisteria, banners and seed-lanterns hanging from the front of the crown
    for (let i = 0; i < 26; i++) {
      const a = R() * Math.PI, d = 24 + R() * 38, x = cx + Math.cos(a) * d * 1.15, y = cy + 4 + Math.sin(a) * d * 0.55;
      const z = 66 + R() * 6, len = 9 + R() * 12;
      p.chain([[x, y, z], [x + 0.6, y, z - len * 0.5], [x, y, z - len]], 1.4, 0.6, i % 3 ? "#9a78d0" : "#c0a0f0", { ol: "rgba(60,40,90,.5)" });
    }
    for (const [x, y] of HG.banners) { p.seg(x - 3, y, 70, x - 3, y, 60, "#3a2a1a", 0.35); p.seg(x + 3, y, 70, x + 3, y, 60, "#3a2a1a", 0.35); banner(p, x, y, 60, 7.5, 22, col, { rod: "#6a4c34" }); }
    HG.lanterns = [];
    for (const [x, y, z, l] of [[30, 112, 70, 10], [48, 120, 68, 14], [82, 120, 68, 12], [99, 112, 70, 9], [64, 124, 66, 8]]) HG.lanterns.push(lantern(p, x, y, z, l));
    hut(p, 20, 128, col); hut(p, 108, 128, col);
    // the moonwell before the door
    p.vcyl(cx, D - 15, 0, 3.6, 12, "#a4a29a", { top: "#4ab8d8", mat: { name: "fieldstone", a: 0.8 }, topDecor: (ctx, r) => {
      ctx.fillStyle = "#8a8a84"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, r - 2); g.addColorStop(0, "#d8f8ff"); g.addColorStop(0.5, "#5ac8e8"); g.addColorStop(1, "#1a5a8a");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r - 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#4a8a3a"; for (const [x, y] of [[-4, 3], [3, -4]]) { ctx.beginPath(); ctx.arc(x, y, 1.4, 0.4, TAU - 0.4); ctx.fill(); }
    } });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; p.ell(cx + Math.cos(a) * 14, D - 15 + Math.sin(a) * 14, 1, 2.2, 1.8, 1.4, "#9a988e", { mat: { name: "fieldstone", a: 0.6 } }); }
  }
  function heartLive(p, st) {
    const t = st.t, { cx, cy } = HG;
    p.sort = false;
    yardLive(p, st);
    p.glow(cx, cy + 21, 22, 30, "#ffd890", 0.35 + (st.work ? 0.2 : 0) + 0.05 * Math.sin(t * 1.7));
    p.glow(cx, st.D - 15, 4, 22 * (0.9 + 0.1 * Math.sin(t * 2)), "#80e0ff", 0.45);
    if (st.work) {                                                     // a Sprig of light taking shape in the door
      const k = 0.5 + 0.5 * Math.sin(t * 2.4);
      p.glow(cx, cy + 22, 14, 6 + k * 2, "#f0fff0", 0.55); p.glow(cx, cy + 22, 22, 3.5, "#ffffff", 0.5 * k);
    }
    const r3 = rng(5);
    for (let i = 0; i < 26; i++) {
      const a = r3() * TAU, d = 16 + r3() * 46, x = cx + Math.cos(a) * d * 1.15, y = cy - 4 + Math.sin(a) * d * 0.8, z = 64 + r3() * 26, ph = r3() * TAU;
      const tw = 0.5 + 0.5 * Math.sin(t * 2.5 + ph);
      p.glow(x, y + 24, z, 3 + tw * 2, i % 3 ? "#fff0b0" : "#c0ffd8", 0.5 + tw * 0.4);
    }
    for (const [i, [x, y, z]] of HG.lanterns.entries()) p.glow(x, y, z, 6, "#ffcf70", 0.5 + 0.15 * Math.sin(t * 2.2 + i));
    motes(p, t, 6, cx - 40, cx + 40, cy, st.D - 20, 8, 60, ["#c8ffb8", "#fff0b0"], 3);
    hurt(p, st, [[cx - 40, cy + 20, 70], [cx + 30, cy + 26, 72], [cx, cy + 22, 30], [20, 128, 18]]);
  }
  OB.building("heartgrove", { h: 110, body: heartBody, live: heartLive, cons: courtCons, hit: 34 });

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
    const pal = [sh(c, -0.45), sh(c, -0.2), c, sh(c, 0.25), sh(c, 0.5)];
    for (let i = 0; i < prof.length - 1; i++) {
      const [u0, k0] = prof[i], [u1, k1] = prof[i + 1], z0 = z + u0 * h, z1 = z + u1 * h;
      p.vcyl(x, y, z0, z1, r * k0, pal[1], { r1: Math.max(0.05, r * k1), top: false, dp: [x, y, z + h * 0.5], db: i * 0.01, decor: (ctx, at, pass) => {
        if (pass) return;
        // overlapping leaf shingles in rows, each with a pale rib, lit by the wall's own light afterwards
        const rowH = Math.max(1.6, r * 0.24);
        for (let zz = z1 - rowH * 0.4; zz > z0; zz -= rowH) {
          const rr = rad((zz - z) / h), n = Math.max(3, Math.round(rr * 1.1)), off = ((zz / rowH) | 0) % 2 ? 0.5 : 0;
          for (let k = -n; k <= n; k++) {
            const a = (k + off) / n * 1.45; if (Math.abs(a) > 1.5) continue;
            at(a, zz, (q) => {
              const w = Math.max(1.2, rr * 1.45 / n), hh = rowH * 1.35;
              q.fillStyle = pal[(k + 99 + (zz | 0)) % 3 + 1]; q.beginPath(); q.moveTo(-w * 0.55, 0); q.quadraticCurveTo(-w * 0.6, hh * 0.8, 0, hh); q.quadraticCurveTo(w * 0.6, hh * 0.8, w * 0.55, 0); q.closePath(); q.fill();
              q.strokeStyle = rgba(pal[0], 0.7); q.lineWidth = 0.25; q.stroke();
              q.strokeStyle = pal[4]; q.lineWidth = 0.3; q.beginPath(); q.moveTo(0, hh * 0.15); q.lineTo(0, hh * 0.8); q.stroke();
            });
          }
        }
      } });
    }
    p.band(x, y, z + 0.6, r * 1.02, r * 1.02, 1.6, 2, -1, 1, o.rim || "#6a4c34", {});
  }
  function gladeBody(p, st) {
    const col = st.col, H = GL.hall;
    yard(p, st, { paint: (ctx, pass) => {
      if (pass) return;
      ctx.fillStyle = "rgba(60,44,26,.5)"; ctx.beginPath(); ctx.ellipse(48, 98, 30, 22, 0, 0, TAU); ctx.fill();         // the trodden yard
      for (let i = 0; i < 5; i++) { ctx.fillStyle = "#a8a08c"; ctx.beginPath(); ctx.ellipse(48 + (i % 2 ? 2.5 : -2.5), 84 + i * 7.5, 3.6, 2.4, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(40,30,20,.6)"; ctx.lineWidth = 0.4; ctx.stroke(); }
    } });
    // the tower-trees: bark trunks with round amber windows, leaf-scale spires, crystal finials, banners
    for (const [tx, ty] of GL.towers) {
      for (let i = 0; i < 5; i++) { const a = Math.PI * 0.1 + i / 4 * Math.PI * 0.8; p.chain([[tx + Math.cos(a) * 5, ty + Math.sin(a) * 4, 6], [tx + Math.cos(a) * 11, ty + Math.sin(a) * 10, 0.5]], 3.2, 1, "#6a4c34"); }
      p.vcyl(tx, ty, 0, 44, 8.5, "#a88460", { r1: 7, top: false, mat: { name: "bark", a: 0.55 }, ao: 0.5, decor: (ctx, at, pass) => {
        for (const [a, z] of [[0.15, 32], [-0.2, 16]]) at(a, z, (c) => {
          if (!pass) { c.fillStyle = "#3a2414"; c.beginPath(); c.arc(0, 0, 3.4, 0, TAU); c.fill(); return; }
          c.fillStyle = "rgba(255,190,90,.95)"; c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill();
          c.strokeStyle = "#5a3414"; c.lineWidth = 0.45; for (let k = 0; k < 4; k++) { const b = k / 4 * Math.PI; c.beginPath(); c.moveTo(Math.cos(b) * 2.6, Math.sin(b) * 2.6); c.lineTo(-Math.cos(b) * 2.6, -Math.sin(b) * 2.6); c.stroke(); }
        });
      } });
      leafSpire(p, tx, ty, 42, 10.5, 50, "#b0b848");
      crystal(p, tx, ty, 91, 7, 1.6, "#f0e6ff", { glint: false });
      banner(p, tx + (tx < 48 ? 3 : -3), ty + 9.4, 38, 7.5, 24, col, { yaw: tx < 48 ? -0.25 : 0.25 });
    }
    // the hall: an extruded pointed arch roofed in golden leaf scales, its front a wall of living lattice
    const P = archPts(H.a, H.hw, H.ha, 6), X = H.x;
    for (let i = 0; i < P.length - 1; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[i + 1], roof = z0 > H.hw - 0.5 && z1 > H.hw - 0.5;
      p.poly([[X + x0, H.yb, z0], [X + x1, H.yb, z1], [X + x1, H.yf, z1], [X + x0, H.yf, z0]], roof ? "#8a9a3a" : "#4a3a24", { cull: true,
        mat: roof ? { name: "scales", tint: "#d8d070", ta: 0.75, scale: 0.8 } : { name: "bark", a: 0.9 }, frame: [[X + x0, H.yb, z0], [0, 1, 0], null], w: H.yf - H.yb, h: Math.hypot(x1 - x0, z1 - z0) });
    }
    const fw = H.a * 2;
    p.poly(P.map(([x, z]) => [X + x, H.yf, z]), "#3a4a24", { frame: [[X - H.a, H.yf, H.ha], [1, 0, 0], [0, 0, -1]], w: fw, h: H.ha, decor: (ctx, pass) => {
      const cx = H.a, dy = (z) => H.ha - z;
      if (pass === 0) {
        ctx.fillStyle = "#2e3e1e"; ctx.fillRect(0, 0, fw, H.ha);
        ctx.strokeStyle = "#7a5a34"; ctx.lineWidth = 0.9;                               // the living lattice
        for (let k = -60; k < 80; k += 5) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H.ha * 0.8, H.ha); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k + H.ha * 0.8, 0); ctx.lineTo(k, H.ha); ctx.stroke(); }
        ctx.fillStyle = "#6a9a3a"; const r2 = rng(5); for (let k = 0; k < 40; k++) { ctx.beginPath(); ctx.ellipse(r2() * fw, r2() * H.ha, 1.2, 0.7, r2() * 3, 0, TAU); ctx.fill(); }
        ctx.fillStyle = "#4a3020"; ctx.beginPath(); ctx.moveTo(cx - 8.5, H.ha); ctx.lineTo(cx - 8.5, dy(17)); ctx.quadraticCurveTo(cx - 8.5, dy(29), cx, dy(33)); ctx.quadraticCurveTo(cx + 8.5, dy(29), cx + 8.5, dy(17)); ctx.lineTo(cx + 8.5, H.ha); ctx.fill();
        ctx.fillStyle = "#4a3020"; ctx.beginPath(); ctx.arc(cx, dy(41), 6, 0, TAU); ctx.fill();
      } else {
        const g = ctx.createLinearGradient(0, dy(31), 0, H.ha); g.addColorStop(0, "rgba(255,248,210,1)"); g.addColorStop(0.5, "rgba(255,206,110,.98)"); g.addColorStop(1, "rgba(255,160,64,.95)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 6.5, H.ha); ctx.lineTo(cx - 6.5, dy(17)); ctx.quadraticCurveTo(cx - 6.5, dy(27.5), cx, dy(31)); ctx.quadraticCurveTo(cx + 6.5, dy(27.5), cx + 6.5, dy(17)); ctx.lineTo(cx + 6.5, H.ha); ctx.fill();
        ctx.fillStyle = "rgba(255,170,80,.92)"; ctx.beginPath(); ctx.arc(cx, dy(41), 4.8, 0, TAU); ctx.fill();         // the rose window
        ctx.strokeStyle = "#5a3414"; ctx.lineWidth = 0.6;
        for (let k = 0; k < 8; k++) { const b = k / 8 * TAU; ctx.beginPath(); ctx.ellipse(cx + Math.cos(b) * 2.4, dy(41) + Math.sin(b) * 2.4, 2.2, 1, b, 0, TAU); ctx.stroke(); }
        ctx.fillStyle = "rgba(255,250,220,1)"; ctx.beginPath(); ctx.arc(cx, dy(41), 1.2, 0, TAU); ctx.fill();
      }
    } });
    // the two trunks braiding into the arch, round its front edge
    for (const sd of [-1, 1]) {
      const edge = sd < 0 ? P.slice(1, 8) : P.slice(7, P.length - 1).reverse();
      const ch = edge.map(([x, z], k) => [X + x * 1.06 + sd * Math.sin(k * 1.3) * 0.8, H.yf + 1.6, z + 0.4]);
      ch.unshift([X + sd * (H.a + 7), H.yf + 5, 0]);
      p.chain(ch, 4.4, 1.6, "#a88460", { ol: "rgba(30,20,12,.85)" });
      p.chain(ch.map(([x, y, z], k) => [x - sd * 1.2 + Math.sin(k * 1.9) * 1.1, y + 0.8, z + 1]), 2.4, 1, "#8a6a48", { ol: "rgba(30,20,12,.8)" });
    }
    leafSpire(p, X, (H.yf + H.yb) / 2 + 4, H.ha - 6, 9, 50, "#d0b440", { rim: "#8a6a48" });
    crystal(p, X, (H.yf + H.yb) / 2 + 4, H.ha + 42, 9, 1.9, "#fff0e0", { glint: false });
    banner(p, X - H.a - 1.5, H.yf + 2.5, 26, 7, 22, col); banner(p, X + H.a + 1.5, H.yf + 2.5, 26, 7, 22, col);
    // bough bridges from the towers to the hall, hung with seed-lanterns
    GL.lanterns = [];
    for (const [tx, ty] of GL.towers) {
      const sd = tx < X ? 1 : -1, a = [tx + sd * 6, ty + 3, 40], b = [X - sd * (H.a - 2), H.yf - 10, 40];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 36];
      p.chain([a, m, b], 2.2, 1.6, "#6a4c34");
      p.chain([[a[0], a[1], a[2] + 4], [m[0], m[1], 40], [b[0], b[1], b[2] + 4]], 0.4, 0.4, "#c8b890", { ol: false });
      for (const u of [0.3, 0.7]) { const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; GL.lanterns.push(lantern(p, x, y, 36.5, 5 + u * 3)); }
    }
    // the warriors' yard: the straw butt with arrows in it, the rack of spears and bows
    const [bx, by] = GL.butt;
    for (const sd of [-1, 1]) p.cap(bx + sd * 4, by + 2, 0, bx + sd * 1.5, by - 1, 14, 0.6, "#6a4c30");
    p.cap(bx, by - 3, 0, bx, by - 1, 13, 0.6, "#6a4c30");
    p.poly(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU; return [bx + Math.cos(a) * 7, by + 0.5, 10 + Math.sin(a) * 7]; }), "#d8bc70", {
      frame: [[bx - 7, by + 0.5, 17], [1, 0, 0], [0, 0, -1]], w: 14, h: 14, mat: { name: "thatch", a: 0.6 }, decor: (ctx, pass) => {
        if (pass) return;
        for (const [r, c] of [[6, "#f2ead0"], [4.6, col], [3.2, "#f2ead0"], [1.7, col]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(7, 7, r, 0, TAU); ctx.fill(); }
      } });
    for (const [dx, dz, a] of [[-2, 1.5, 0.3], [1.5, -2, -0.2], [0.6, 0.8, 0.1]]) p.cap(bx + dx, by + 1, 10 + dz, bx + dx + Math.sin(a) * 2, by + 7, 10 + dz + 1.5, 0.3, "#e8dcc0", { db: 3 });
    const rx = 15, ry = 100;
    for (const sd of [-1, 1]) p.cap(rx + sd * 7, ry, 0, rx + sd * 7, ry, 11, 0.8, "#6a4c30");
    p.cap(rx - 7, ry, 10, rx + 7, ry, 10, 0.7, "#6a4c30"); p.cap(rx - 7, ry, 4, rx + 7, ry, 4, 0.6, "#6a4c30");
    for (let i = 0; i < 5; i++) { const x = rx - 5.5 + i * 2.7; p.cap(x, ry + 1.5, 0, x + 0.6, ry - 0.5, 19, 0.38, "#8a6a40"); crystal(p, x + 0.65, ry - 0.55, 18.5, 3, 0.7, "#d8e8c0", { glint: false }); }
    p.chain([[rx + 9, ry + 1, 1], [rx + 10.5, ry + 1.5, 7], [rx + 9, ry + 1, 13]], 0.5, 0.4, "#7a5a30");
  }
  function gladeLive(p, st) {
    const t = st.t, H = GL.hall, X = H.x;
    p.sort = false;
    yardLive(p, st);
    p.glow(X, H.yf + 1, 12, 20, "#ffd080", 0.35 + (st.work ? 0.2 : 0));
    p.glow(X, H.yf + 1, 41, 9, "#ffb860", 0.35 + 0.1 * Math.sin(t * 1.6));
    for (const [tx, ty] of GL.towers) p.glow(tx, ty, 95, 8, "#f0e0ff", 0.45 + 0.15 * Math.sin(t * 2 + tx));
    p.glow(X, (H.yf + H.yb) / 2 + 4, H.ha + 48, 9, "#fff0d0", 0.5);
    for (const [i, [x, y, z]] of GL.lanterns.entries()) p.glow(x, y, z, 5, "#ffcf70", 0.5 + 0.15 * Math.sin(t * 2.1 + i));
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
  OB.building("glade", { h: 100, body: gladeBody, live: gladeLive, cons: courtCons, hit: 26 });

  // ================================================================ Lanternshroom (2x2)
  // One enormous mushroom grown into a dwelling: a pale fibrous stem with a round door and windows, the owner's sash
  // tied round it, a frilled ring, a vast indigo cap freckled with glowing spots whose gills shed cyan light, seed-
  // lanterns hung from the rim, glowing toadstools round the mossy root-foot. live: the spots' and gills' pulse, the
  // lanterns, spores drifting up from the cap.
  const LS = { cx: 32, cy: 48, capY: 36, capZ: 36, rx: 30, ry: 21, rz: 23, spots: [], lanterns: [] };
  function shroomBody(p, st) {
    const col = st.col, { cx, cy, capY, capZ, rx, ry, rz } = LS;
    yard(p, st, { m: 1 });
    for (let i = 0; i < 7; i++) { const a = Math.PI * 0.08 + i / 6 * Math.PI * 0.84; p.chain([[cx + Math.cos(a) * 7, cy + Math.sin(a) * 6, 5], [cx + Math.cos(a) * 14, cy + Math.sin(a) * 13, 0.4]], 3, 0.8, "#d8ccb0", { ol: "rgba(80,70,50,.6)" }); }
    p.ell(cx, cy, 1.5, 13, 12, 3, "#5c7a34", { mat: { name: "moss" } });                     // the mossy root-foot
    p.vcyl(cx, cy, 0, capZ, 10.5, "#f4ecda", { r1: 7.5, top: false, mat: { name: "fibre", a: 0.25 }, ao: 0.5, decor: (ctx, at, pass) => {
      if (pass) lift(ctx, 0.9);
      at(0, 11.5, (c) => { if (!pass) { c.fillStyle = "#5a4030"; c.beginPath(); c.moveTo(-4.4, 11); c.lineTo(-4.4, 4); c.arc(0, 4, 4.4, Math.PI, 0); c.lineTo(4.4, 11); c.fill(); } else { c.fillStyle = "rgba(255,214,130,.95)"; c.beginPath(); c.moveTo(-3.3, 11); c.lineTo(-3.3, 4); c.arc(0, 4, 3.3, Math.PI, 0); c.lineTo(3.3, 11); c.fill(); } });
      for (const [a, z] of [[-0.75, 20], [0.7, 15], [0.2, 25]]) at(a, z, (c) => { if (!pass) { c.fillStyle = "#6a5040"; c.beginPath(); c.arc(0, 0, 2.2, 0, TAU); c.fill(); } else { c.fillStyle = "rgba(255,206,120,.9)"; c.beginPath(); c.arc(0, 0, 1.5, 0, TAU); c.fill(); c.strokeStyle = "#6a5040"; c.lineWidth = 0.35; c.beginPath(); c.moveTo(-1.5, 0); c.lineTo(1.5, 0); c.stroke(); } });
    } });
    p.band(cx, cy, 14, 10, 10, 6, 2, -1.4, 1.4, col, {});                                      // the sash, a knot and its tails
    p.ell(cx + 4, cy + 8.4, 13.8, 1.6, 1, 1.4, sh(col, -0.1), {});
    for (const d of [0, 1.8]) p.poly([[cx + 3 + d, cy + 9, 13], [cx + 4.6 + d, cy + 9, 13], [cx + 5.6 + d, cy + 9.2, 5.5], [cx + 4.4 + d, cy + 9.2, 6.5]], col, { back: sh(col, -0.3) });
    p.ell(cx, cy, capZ - 8, 10, 10, 1.4, "#a8e0e8", { ol: "rgba(60,90,100,.6)" });            // the frilled ring
    p.ell(cx, capY, capZ - 0.5, rx * 0.97, ry * 0.97, 3.2, "#7ad8e0", { emit: true, ol: "rgba(30,60,80,.6)" });   // the gills
    p.dome(cx, capY, capZ, rx, rz, "#5a34a0", { mat: { name: "fibre", a: 0.45, rot: 90 } });
    p.band(cx, capY, capZ, rx * 1.005, ry * 1.005, rz, 2, 0.2, 2.2, "#c890d8", { db: 0.1 });
    // glowing spots over the cap, those that face the viewer
    const R = rng(77); LS.spots = [];
    for (let i = 0; i < 26; i++) {
      const th = R() * TAU, ph = Math.acos(1 - R() * 0.95), nx = Math.sin(ph) * Math.cos(th), ny = Math.sin(ph) * Math.sin(th), nz = Math.cos(ph);
      if (ny * C + nz * S < 0.2) continue;
      const x = cx + nx * rx, y = capY + ny * ry, z = capZ + nz * rz, s = 1.1 + R() * 1.6;
      p.ell(x, y, z + 0.2, s, s * 0.8, s * 0.35, R() < 0.3 ? "#e0f8ff" : "#8adcf0", { emit: true, ol: "rgba(40,30,90,.5)", lw: 0.3, db: 1 });
      LS.spots.push([x, y, z, s]);
    }
    LS.lanterns = [];
    for (const a of [0.35, 1.1, 1.75, 2.45]) LS.lanterns.push(lantern(p, cx + Math.cos(a) * rx * 0.86, capY + Math.sin(a) * ry * 0.86, capZ - 1, 6 + (a * 3 % 3), a > 1.4 && a < 2 ? sh(col, 0.4) : "#ffd0a0"));
    for (const [x, y, s, c] of [[cx - 13, cy + 8, 2.2, "#b48aff"], [cx - 10, cy + 12, 1.6, "#7ae0f0"], [cx + 12, cy + 10, 2, "#7ae0f0"], [cx + 15, cy + 6, 1.4, "#b48aff"], [cx + 8, cy + 15, 1.5, "#b48aff"]]) toad(p, x, y, s, c);
  }
  function shroomLive(p, st) {
    const t = st.t, { cx, capY, capZ, ry } = LS;
    p.sort = false;
    yardLive(p, st, { m: 1 });
    const k = 0.75 + 0.25 * Math.sin(t * 1.3);
    p.glow(cx, capY + ry * 0.7, capZ - 3, 26, "#6ae0f0", 0.3 * k);
    p.glow(cx, LS.cy + 10, 6, 10, "#ffd890", 0.35);
    for (const [i, [x, y, z, s]] of LS.spots.entries()) if (i % 2 === 0) p.glow(x, y, z, s * 2.6, "#8ae8ff", (0.35 + 0.25 * Math.sin(t * 1.8 + i)) * k);
    for (const [i, [x, y, z]] of LS.lanterns.entries()) p.glow(x, y, z, 5, "#ffcf90", 0.5 + 0.15 * Math.sin(t * 2.3 + i));
    motes(p, t, 6, cx - 22, cx + 22, capY - 10, capY + 14, capZ + 10, 30, ["#a8f0ff", "#d8c0ff"], 9);
    hurt(p, st, [[cx - 18, capY + 10, capZ + 6], [cx + 16, capY + 12, capZ + 4], [cx, LS.cy + 8, 20]]);
  }
  OB.building("lanternshroom", { h: 60, body: shroomBody, live: shroomLive, cons: courtCons, hit: 22 });

  // ================================================================ Bloom Bulb (1x1)
  // A seed-bulb sown in a rosette of broad leaves: a translucent rose-violet onion whose light beats through the skin
  // like a heart, ribbed with glowing veins, its tip a furled bud in the owner's colour; pale root-threads spread the
  // Bloom into the moss round it. live: the heartbeat.
  const BB = { cx: 16, cy: 22 };
  function bulbBody(p, st) {
    const col = st.col, { cx, cy } = BB;
    yard(p, st, { m: 0.5, paint: (ctx, pass) => {
      ctx.save();
      if (pass) { ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = "rgba(220,170,255,.45)"; ctx.lineWidth = 0.5; } else { ctx.strokeStyle = "rgba(240,230,210,.7)"; ctx.lineWidth = 0.6; }
      const R = rng(3); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * 0.4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + Math.cos(a + 0.4) * 8, cy + Math.sin(a + 0.4) * 10, cx + Math.cos(a) * 14, cy + Math.sin(a) * 18); ctx.stroke(); }
      ctx.restore();
    } });
    for (let i = 0; i < 7; i++) {                                                       // the rosette of broad leaves
      const a = i / 7 * TAU + 0.2, l = 12 + (i % 2) * 2.5;
      p.push(); p.tr(cx, cy, 0.6); p.rz(a);
      p.poly([[1.5, 0, 1.5], [l * 0.35, -4.2, 2.5], [l * 0.8, -2.6, 2.2], [l, 0, 1.2], [l * 0.8, 2.6, 2.2], [l * 0.35, 4.2, 2.5]], i % 2 ? "#4a7a30" : "#5a8a38", {
        back: "#2a4a1c", frame: [[0, 0, 2], [1, 0, 0], [0, 1, 0]], w: l, h: 9, decor: (ctx, pass) => { if (!pass) { ctx.strokeStyle = "#9ac060"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(1.5, 0); ctx.lineTo(l, 0); for (let x = 4; x < l - 1; x += 2.5) { ctx.moveTo(x, 0); ctx.lineTo(x + 1.6, -2.6); ctx.moveTo(x, 0); ctx.lineTo(x + 1.6, 2.6); } ctx.stroke(); } } });
      p.pop();
    }
    p.ell(cx, cy, 9.5, 7.6, 7.6, 9.5, "#c25a9a", { spec: true });
    for (let i = 0; i < 6; i++) { const a0 = i / 6 * TAU; p.band(cx, cy, 9.5, 7.7, 7.7, 9.6, 0, Math.cos(a0) * 7.7 - 0.35, Math.cos(a0) * 7.7 + 0.35, "#f0b0e0", { ol: false, emit: true }); }
    p.cone(cx, cy, 16.5, 24, 2.6, col, {});                                                   // the furled bud
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; p.cap(cx + Math.cos(a) * 1.2, cy + Math.sin(a) * 1.2, 16.5, cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, 20, 0.7, "#5a8a38", { r1: 0.15 }); }
  }
  function bulbLive(p, st) {
    const t = st.t, { cx, cy } = BB, beat = Math.max(0, Math.sin(t * 6.3)) ** 6 + 0.6 * Math.max(0, Math.sin(t * 6.3 - 1.1)) ** 6;
    p.sort = false;
    yardLive(p, st, { m: 0.5 });
    p.glow(cx, cy, 10, 12 + beat * 4, "#ff9ad8", 0.3 + 0.35 * beat);
    p.glow(cx, cy, 23, 4, st.col, 0.4);
    hurt(p, st, [[cx, cy, 14]]);
  }
  OB.building("bulb", { h: 30, body: bulbBody, live: bulbLive, cons: courtCons, hit: 10 });

  // ================================================================ more shared parts
  // a standing stone (menhir): a leaning slab of fieldstone with a moss cap and a carved rune (glowing in rc), facing
  // the viewer turned by yaw; o.cloth: the owner's cloth wound round it
  function menhir(p, x, y, w, h, o) {
    o = o || {};
    p.push(); p.tr(x, y, 0); p.rz(o.yaw || 0); if (o.lean) p.rx(o.lean);
    const d = w * 0.42, k = 0.72;
    const B = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], Tp = B.map(([a, b]) => [a * k, b * k]);
    const col = o.col || "#9a968a", rc = o.rune || "#a0e8ff";
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, front = i === 2;
      p.poly([[B[i][0], B[i][1], 0], [B[j][0], B[j][1], 0], [Tp[j][0], Tp[j][1], h], [Tp[i][0], Tp[i][1], h]], col, { cull: true, mat: { name: "fieldstone", a: 0.75 },
        frame: [[Tp[j][0], Tp[j][1], h], [B[i][0] - B[j][0], B[i][1] - B[j][1], 0], null], w, h, ao: 0.5,
        decor: front ? (ctx, pass) => {
          if (!pass) { ctx.fillStyle = "rgba(60,90,40,.6)"; ctx.fillRect(0, 0, w, h * 0.12); return; }
          const cx = w / 2, cy = h * 0.42, r = Math.min(w * 0.22, h * 0.12);
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.strokeStyle = rc; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(0.4, r * 0.28);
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
    const col = st.col, { cx, cy, r } = MW, ry = r / S;
    yard(p, st, { full: true, skip: (a) => Math.sin(a) < -0.3 && Math.abs(Math.cos(a)) < 0.5 });
    const WPAL = ["#162630", "#243c46", "#3a5a5e", "#6a8c88", "#a8c8c0"];
    leafMass(p, 16, 34, 36, 20, 18, WPAL, 41, { droop: true });                       // silver willows behind
    leafMass(p, 80, 32, 38, 21, 18, WPAL, 43, { droop: true });
    leafMass(p, 48, 22, 30, 18, 14, WPAL, 45, { droop: true });
    for (const x of [16, 80]) p.cap(x, x < 48 ? 36 : 34, 0, x, 34, 22, 2.4, "#c8ccc8", { r1: 1.6 });
    // the pool: water inside a ring of carved moonstone blocks
    p.poly(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry, 2.2]; }), "#3a90b8", {
      ol: false, frame: [[cx - r, cy - ry, 2.2], [1, 0, 0], [0, 1, 0]], w: r * 2, h: ry * 2, decor: (ctx, pass) => {
        const X = r, Y = ry;
        if (!pass) {
          const g = ctx.createRadialGradient(X, Y, 2, X, Y, ry); g.addColorStop(0, "#9ae8f8"); g.addColorStop(0.55, "#3a9ac0"); g.addColorStop(1, "#163a5a");
          ctx.fillStyle = g; ctx.fillRect(0, 0, X * 2, Y * 2);
          ctx.strokeStyle = "rgba(220,250,255,.35)"; ctx.lineWidth = 0.6;
          for (const k of [0.35, 0.6, 0.85]) { ctx.beginPath(); ctx.ellipse(X, Y, X * k, Y * k, 0, 0, TAU); ctx.stroke(); }
          for (const [lx, ly] of MW.lilies) { ctx.fillStyle = "#3e7a3a"; ctx.beginPath(); ctx.arc(lx - cx + X, ly - cy + Y, 3, 0.5, TAU - 0.2); ctx.fill(); ctx.fillStyle = "#5a9a48"; ctx.beginPath(); ctx.arc(lx - cx + X - 0.6, ly - cy + Y - 0.8, 1.8, 0.5, TAU - 0.2); ctx.fill(); }
        } else {
          ctx.save(); ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(X, Y * 0.9, 0, X, Y * 0.9, X * 0.55); g.addColorStop(0, "rgba(255,255,255,.85)"); g.addColorStop(0.4, "rgba(200,240,255,.35)"); g.addColorStop(1, "rgba(120,200,255,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X, Y * 0.9, X * 0.55, Y * 0.55, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(255,255,250,.9)"; ctx.beginPath(); ctx.ellipse(X, Y * 0.9, 4.5, 4.5 / S * 0.8, 0, 0, TAU); ctx.fill();   // the moon's reflection
          ctx.restore();
        }
      } });
    const nb = 22;
    for (let i = 0; i < nb; i++) {
      const a = (i + 0.5) / nb * TAU, x = cx + Math.cos(a) * (r + 3.2), y = cy + Math.sin(a) * (ry + 3.2 / S);
      p.push(); p.tr(x, y, 0); p.rz(a + Math.PI / 2);
      p.box(0, 0, 2.4, (TAU * r / nb) * 0.5 - 0.3, 3.4, 2.4, i % 3 ? "#e4e8f0" : "#d4d8e4", { mat: { name: "ashlar", a: 0.35 }, bevel: true });
      p.pop();
    }
    // lilies with blooms
    for (const [lx, ly] of MW.lilies) for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; p.ell(lx + Math.cos(b) * 1, ly + Math.sin(b) * 1, 3.3, 1.3, 0.7, 0.8, "#f8d0f0", { ol: "rgba(120,60,110,.6)", lw: 0.3 }); }
    // the birches bowing into a crescent arch, the moon-orb hanging where they meet
    const birch = (sd) => {
      const pts = [[cx + sd * 30, 52, 0], [cx + sd * 31, 50, 16], [cx + sd * 27, 48, 34], [cx + sd * 18, 46, 50], [cx + sd * 6, 45, 60], [cx, 45, 62]];
      p.chain(pts, 3.4, 1.6, "#eceee8", { ol: "rgba(60,60,60,.7)" });
      for (let k = 0; k < 9; k++) { const u = k / 9, i = Math.min(4, (u * 5) | 0), f = u * 5 - i, q = pts[i], q2 = pts[i + 1]; const x = q[0] + (q2[0] - q[0]) * f, y = q[1] + (q2[1] - q[1]) * f + 2.5, z = q[2] + (q2[2] - q[2]) * f; p.ell(x, y, z, 1.6, 0.4, 0.45, "#2a2a28", { ol: false, db: 1 }); }
      for (let k = 0; k < 4; k++) { const q = pts[1 + k]; p.chain([[q[0], q[1], q[2]], [q[0] - sd * 6, q[1] + 3, q[2] + 2], [q[0] - sd * 9, q[1] + 4, q[2] - 6]], 0.6, 0.3, "#d8dad4", { ol: false }); }
      for (let k = 0; k < 6; k++) { const q = pts[1 + (k % 4)]; p.chain([[q[0] - sd * 3, q[1] + 2, q[2] + 1], [q[0] - sd * 4, q[1] + 3, q[2] - 6 - k], [q[0] - sd * 4.5, q[1] + 3, q[2] - 12 - k * 1.5]], 0.5, 0.25, k % 2 ? "#a8c8b8" : "#c8e0d0", { ol: false }); }
    };
    birch(-1); birch(1);
    p.seg(MW.orb[0], MW.orb[1], 62, MW.orb[0], MW.orb[1], MW.orb[2] + 3.5, "rgba(220,230,240,.8)", 0.3);
    p.ball(MW.orb[0], MW.orb[1], MW.orb[2], 3.6, "#f4f8ff", { emit: true, ol: "rgba(120,140,170,.7)" });
    // moonstones round the pool, the front pair wound with the owner's cloth
    for (const [a, h, cl] of [[-2.6, 18, 0], [-0.55, 18, 0], [2.35, 16, 1], [0.8, 16, 1]]) menhir(p, cx + Math.cos(a) * (r + 11), cy + Math.sin(a) * (ry + 11 / S), 7, h, { yaw: 0, crescent: true, col: "#cfd4e0", cloth: cl ? col : null, rune: "#c8f0ff" });
  }
  function mwLive(p, st) {
    const t = st.t, { cx, cy, orb } = MW, k = st.work ? 1.4 : 1;
    p.sort = false;
    yardLive(p, st, { full: true, skip: (a) => Math.sin(a) < -0.3 && Math.abs(Math.cos(a)) < 0.5 });
    p.glow(cx, cy, 3, 34, "#7ad8ff", 0.22 * k + 0.05 * Math.sin(t * 1.4));
    p.glow(orb[0], orb[1], orb[2], 12, "#e8f4ff", 0.55 + 0.1 * Math.sin(t * 1.1));
    p.at(cx, cy - 4, 2, (c) => {                                        // a faint shaft of moonlight into the pool
      c.globalCompositeOperation = "lighter"; const g = c.createLinearGradient(0, -36, 0, 0); g.addColorStop(0, "rgba(200,230,255,0)"); g.addColorStop(1, `rgba(200,230,255,${0.16 * k})`);
      c.fillStyle = g; c.beginPath(); c.moveTo(-7, -36); c.lineTo(7, -36); c.lineTo(12, 0); c.lineTo(-12, 0); c.fill();
    });
    for (const [i, [x, y]] of MW.lilies.entries()) p.glow(x, y, 4, 4, "#ffc8f0", 0.4 + 0.2 * Math.sin(t * 2 + i));
    if (st.work) for (let i = 0; i < 2; i++) { const u = (t * 0.5 + i * 0.5) % 1; p.at(cx, cy, 2.4, (c) => { c.strokeStyle = `rgba(220,250,255,${0.6 * (1 - u)})`; c.lineWidth = 0.7; c.beginPath(); c.ellipse(0, 0, 6 + u * 20, (6 + u * 20) * 0.62, 0, 0, TAU); c.stroke(); }); }
    motes(p, t, 6, cx - 24, cx + 24, cy - 20, cy + 20, 4, 40, ["#e0f4ff", "#c8f0ff"], 4);
    hurt(p, st, [[16, 36, 36], [80, 34, 38], [cx, 45, 58]]);
  }
  OB.building("moonwell", { h: 80, body: mwBody, live: mwLive, cons: courtCons, hit: 20 });

  // ================================================================ Starlit Sanctum (3x3)
  // A crystal shrine of the old stars: a stepped moonstone dais inlaid with a star-chart, from which a great crystal
  // spire in the owner's tint breaks out among lesser prisms of ice-blue and lilac; a ring of mossy menhirs carved with
  // star-runes stands round it, the owner's cloth runs down the steps and hangs from the front stones. live: the
  // crystals' inner light, constellations glinting round the spire's tip, shards of crystal floating above it (the
  // stars wheel faster while it works).
  const SC = { cx: 48, cy: 62 };
  function sanctumBody(p, st) {
    const col = st.col, { cx, cy } = SC, tint = sh(OB.hex(OB.mix(col, "#e8dcff", 0.42)), 0.1);
    yard(p, st, { full: true });
    // the ring of menhirs, the back ones first
    const stones = [];
    for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i + 0.5) / 8 * TAU; stones.push([cx + Math.cos(a) * 39, cy + Math.sin(a) * 48, a]); }
    for (const [x, y, a] of stones) if (y < cy) menhir(p, x, y, 8.5, 22 + 4 * Math.abs(Math.sin(a + 0.5)), { yaw: Math.cos(a) * 0.3, col: "#9a9888", rune: "#b8d8ff" });
    // the stepped dais with its star-chart
    const chart = (ctx, r) => {
      ctx.fillStyle = "#c8ccd8"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(90,100,150,.8)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU); ctx.stroke();
      for (let k = 0; k < 12; k++) { const b = k / 12 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(b) * r * 0.55, Math.sin(b) * r * 0.55); ctx.lineTo(Math.cos(b) * r * 0.82, Math.sin(b) * r * 0.82); ctx.stroke(); }
      const R = rng(9); ctx.fillStyle = "#e8c860"; for (let k = 0; k < 18; k++) { const b = R() * TAU, d = r * (0.6 + R() * 0.2); ctx.beginPath(); ctx.arc(Math.cos(b) * d, Math.sin(b) * d, 0.6 + R() * 0.5, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = "rgba(232,200,96,.8)"; ctx.lineWidth = 0.4; ctx.beginPath(); for (let k = 0; k < 6; k++) { const b = k * 1.1; ctx.lineTo(Math.cos(b) * r * 0.7, Math.sin(b) * r * 0.68); } ctx.stroke();
    };
    p.vcyl(cx, cy, 0, 5, 36, "#d8dce6", { top: "#c8ccd8", mat: { name: "ashlar", a: 0.4 }, bevel: true, topDecor: chart, decor: (ctx, at, pass) => { if (pass) lift(ctx, 0.4); } });
    p.vcyl(cx, cy - 2, 5, 10, 24, "#e2e6ee", { top: "#d0d4e0", mat: { name: "ashlar", a: 0.4 }, topDecor: (ctx, r) => { ctx.fillStyle = "#c0c4d4"; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(232,200,96,.9)"; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.75, 0, TAU); ctx.stroke(); }, decor: (ctx, at, pass) => { if (pass) lift(ctx, 0.4); } });
    for (let i = 0; i < 3; i++) p.box(cx, cy + 36 + 4 - i * 4, 1 + i * 2.4, 11 - i, 3, 1 + i * 2.4, "#dde0ea", { mat: { name: "ashlar", a: 0.4 }, bevel: true });
    // the owner's cloth down the steps
    p.poly([[cx - 5, cy + 22, 10.1], [cx + 5, cy + 22, 10.1], [cx + 5, cy + 30, 10.1], [cx + 5, cy + 37, 5.6], [cx + 5, cy + 44, 0.3], [cx - 5, cy + 44, 0.3], [cx - 5, cy + 37, 5.6], [cx - 5, cy + 30, 10.1]], col, { ol: rgba(sh(col, -0.6), 0.8), frame: [[cx - 5, cy + 22, 10.1], [1, 0, 0], [0, 1, 0]], w: 10, h: 22, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = col; ctx.fillRect(0, 0, 10, 22); ctx.fillStyle = "rgba(240,214,150,.8)"; ctx.fillRect(1, 0, 0.6, 22); ctx.fillRect(8.4, 0, 0.6, 22); ctx.fillStyle = "rgba(255,240,200,.9)"; for (let y = 4; y < 22; y += 6) { ctx.beginPath(); ctx.moveTo(5, y - 1.4); ctx.lineTo(5.6, y); ctx.lineTo(5, y + 1.4); ctx.lineTo(4.4, y); ctx.fill(); } } });
    // the great spire and the lesser prisms round it
    for (const [dx, dy, h, rr, lean, c] of [[-14, -6, 26, 3.6, -0.5, "#c8e4ff"], [13, -8, 30, 3.8, 0.45, "#dccfff"], [-9, 8, 20, 3, -0.35, "#dccfff"], [11, 7, 22, 3.2, 0.4, "#c8e4ff"], [-4, -12, 34, 4, -0.15, tint], [5, 4, 18, 2.8, 0.25, tint]]) crystal(p, cx + dx, cy - 2 + dy, 9, h, rr, c, { lean, a0: dx });
    crystal(p, cx, cy - 2, 9, 82, 8.5, tint, { a0: 0.1 });
    for (const [x, y, a] of stones) if (y >= cy) menhir(p, x, y, 8.5, 20 + 4 * Math.abs(Math.sin(a + 0.5)), { yaw: Math.cos(a) * 0.3, col: "#9a9888", rune: "#b8d8ff", cloth: Math.abs(Math.cos(a)) < 0.5 ? col : null });
    for (const sd of [-1, 1]) banner(p, cx + sd * 18, cy + 40, 16, 6, 14, col, { rod: "#8a8478" });
    for (const sd of [-1, 1]) p.cap(cx + sd * 18 + sd * 3.6, cy + 40, 0, cx + sd * 18 + sd * 3.6, cy + 40, 17, 0.6, "#8a8478");
  }
  function sanctumLive(p, st) {
    const t = st.t, { cx, cy } = SC, sp = st.work ? 2.4 : 1, tint = OB.hex(OB.mix(st.col, "#e8dcff", 0.42));
    p.sort = false;
    yardLive(p, st, { full: true });
    p.glow(cx, cy, 40, 30, tint, 0.22 + 0.06 * Math.sin(t * 1.5));
    p.glow(cx, cy - 2, 88, 10, "#ffffff", 0.5);
    for (let i = 0; i < 3; i++) {                                     // floating shards
      const a = t * 0.5 * sp + i * TAU / 3, x = cx + Math.cos(a) * 12, y = cy - 2 + Math.sin(a) * 8, z = 96 + Math.sin(t * 1.3 + i) * 3;
      crystal(p, x, y, z, 6, 1.3, i ? "#e0e8ff" : tint, { glint: false, lean: 0.2 }); p.glow(x, y, z + 3, 6, "#e8f0ff", 0.45);
    }
    const R = rng(3);
    for (let i = 0; i < 9; i++) { const a = R() * TAU + t * 0.15 * sp, d = 14 + R() * 18, x = cx + Math.cos(a) * d, y = cy - 6 + Math.sin(a) * d * 0.6, z = 70 + R() * 30; const tw = Math.max(0, Math.sin(t * 2.6 + i * 1.7)); if (tw > 0.2) p.at(x, y, z, (c) => { c.globalCompositeOperation = "lighter"; c.strokeStyle = `rgba(255,255,255,${tw})`; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-2 * tw, 0); c.lineTo(2 * tw, 0); c.moveTo(0, -2 * tw); c.lineTo(0, 2 * tw); c.stroke(); }); }
    motes(p, t, 5, cx - 30, cx + 30, cy - 30, cy + 30, 8, 50, ["#d8e8ff", tint], 8);
    hurt(p, st, [[cx - 30, cy + 10, 20], [cx + 30, cy + 10, 20]]);
  }
  OB.building("sanctum", { h: 100, body: sanctumBody, live: sanctumLive, cons: courtCons, hit: 26 });

  // ================================================================ Brood Hollow (3x3)
  // A mossy hill burrowed into by a cave: cushions of moss over bare rock, great roots crawling down its flanks, ferns
  // and shelf-fungi, a dark mouth fringed with hanging roots and glowing toadstools. Silk cocoons hang in the mouth
  // (extra.cc: they glow as they ripen); in a twig nest on the threshold lie six brood pods, one per Brood charge
  // (extra.ch: full pods glow, the one refilling is dim, spent ones are husks). A totem painted in the owner's colours.
  const BH = { mouth: [48, 74], nest: [52, 96], pods: [], cocoons: [[40, 70, 24], [48, 69, 28], [56, 70, 23]] };
  function hollowBody(p, st) {
    const col = st.col, [mx, my] = BH.mouth;
    yard(p, st);
    // the hill: rock under cushions of moss, higher to the back right
    const MOSS = ["#1e2c10", "#34481c", "#4e6a28", "#6e8c36", "#9ab452"];
    for (const [x, y, rx, ry, rz] of [[30, 46, 30, 26, 28], [70, 40, 30, 28, 40], [50, 34, 26, 20, 36], [16, 64, 16, 16, 20], [84, 62, 16, 18, 26], [62, 58, 22, 16, 30], [34, 60, 20, 14, 24]]) p.ell(x, y, rz * 0.35, rx, ry, rz, "#7a7666", { mat: { name: "fieldstone", a: 0.85 } });
    for (const [x, y, z, rx, ry, sd] of [[30, 46, 24, 26, 16, 1], [70, 40, 36, 26, 20, 2], [50, 34, 34, 20, 14, 3], [16, 64, 16, 13, 10, 4], [84, 62, 22, 14, 12, 5], [62, 58, 26, 18, 12, 6], [34, 60, 20, 16, 10, 7]]) leafMass(p, x, y, z, rx, ry, MOSS, sd * 13, { leaf: 0.75, lobes: 7, flowers: sd % 3 ? null : ["#f0e8f8", "#e8d870"] });
    for (const [x, y, z, rx, rz] of [[20, 52, 20, 7, 6], [78, 50, 34, 8, 7], [60, 44, 46, 6, 5], [86, 72, 14, 6, 6]]) p.ell(x, y, z, rx, rx * 0.8, rz, "#8e8a7c", { mat: { name: "fieldstone", a: 0.9 } });
    // the dark mouth, its fringe of roots and its lit threshold
    p.poly(Array.from({ length: 16 }, (_, i) => { const u = i / 15, a = Math.PI * u; return [mx - Math.cos(a) * 15, my + 6 - Math.sin(a) * 2, Math.sin(a) * 30]; }), "#0e0a08", {
      ol: "rgba(20,14,8,.9)", dp: [mx, my + 8, 10], frame: [[mx - 15, my + 6, 30], [1, 0, 0], [0, 0, -1]], w: 30, h: 30, decor: (ctx, pass) => {
        if (pass) return;
        const g = ctx.createRadialGradient(15, 26, 2, 15, 22, 22); g.addColorStop(0, "#2a1a10"); g.addColorStop(1, "#060404"); ctx.fillStyle = g; ctx.fillRect(0, 0, 30, 30);
      } });
    for (let i = 0; i < 11; i++) { const u = (i + 0.5) / 11, a = Math.PI * u, x = mx - Math.cos(a) * 14, z = Math.sin(a) * 29, L = 6 + (i * 7 % 5) * 2; p.chain([[x, my + 7, z], [x + 0.8, my + 7.4, z - L * 0.5], [x, my + 7.6, z - L]], 0.7, 0.3, "#6a4c30", { db: 4, ol: "rgba(30,20,10,.7)" }); }
    for (const sd of [-1, 1]) for (const k of [0, 1]) p.chain([[mx + sd * (32 - k * 8), my - 16 + k * 4, 36 - k * 4], [mx + sd * (24 - k * 2), my - 6, 33], [mx + sd * (18 + k * 2), my + 2, 24 - k * 3], [mx + sd * (15 + k * 3), my + 8, 12], [mx + sd * (19 + k * 4), my + 11, 4], [mx + sd * (23 + k * 5), my + 13, 0.4]], 3 - k, 0.9, k ? "#7a5a3c" : "#94724e", { ol: "rgba(30,20,12,.8)" });
    for (const [x, y, z] of BH.cocoons) { p.seg(x, y + 6, z + 8, x, y + 6, z + 3, "rgba(240,240,230,.8)", 0.3); p.ell(x, y + 6, z, 1.8, 1.6, 3.2, "#e8e4d8", { mat: { name: "fibre", a: 0.4 }, db: 5 }); }
    // ferns, shelf fungi, glowing toadstools
    for (const [x, y, a] of [[18, 84, -2.2], [80, 86, -0.9], [28, 78, -1.8], [70, 80, -1.3]]) fern(p, x, y, 9, a);
    for (const [x, y, z] of [[22, 54, 22], [26, 55, 18], [80, 56, 30], [83, 58, 26]]) p.ell(x, y + 5, z, 3, 2, 0.8, "#d8b070", { ol: "rgba(80,50,20,.7)" });
    for (const [x, y, s] of [[mx - 17, my + 10, 1.8], [mx - 20, my + 14, 1.3], [mx + 17, my + 11, 1.6], [mx + 21, my + 8, 1.2]]) toad(p, x, y, s, "#8ae8d0");
    // the nest on the threshold with six brood pods (lit live by charge)
    const [nx, ny] = BH.nest; nest(p, nx, ny, 0, 11);
    BH.pods = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, x = nx + Math.cos(a) * 5.4, y = ny + Math.sin(a) * 5, z = 3.2; p.ell(x, y, z, 2.3, 2, 2.8, "#d89a80", { spec: true }); BH.pods.push([x, y, z]); }
    // the totem: a carved post in the owner's colours, antlers on top
    const tx = 18, ty = 96;
    p.vcyl(tx, ty, 0, 26, 2.6, "#8a6a48", { r1: 2.2, top: "#6a4c30", mat: { name: "bark", a: 0.5 }, decor: (ctx, at, pass) => { if (pass) return; for (const z of [22, 15, 8]) at(0, z, (c) => { c.fillStyle = col; c.fillRect(-4, 0, 8, 2.2); c.fillStyle = "#f0e8d0"; c.fillRect(-4, 2.6, 8, 0.8); }); at(0, 19.5, (c) => { c.fillStyle = "#1a1008"; c.fillRect(-1.6, 0, 1, 1); c.fillRect(0.6, 0, 1, 1); }); } });
    for (const sd of [-1, 1]) p.chain([[tx + sd * 1, ty, 26], [tx + sd * 4, ty, 30], [tx + sd * 5, ty - 1, 35]], 0.6, 0.3, "#e6dcc0");
    banner(p, 80, 92, 22, 6.5, 18, col, { rod: "#6a4c30" }); p.cap(80, 92, 0, 80, 92, 23, 0.6, "#6a4c30");
    banner(p, 40, 84, 36, 5.5, 14, col, { rod: "#6a4c30", yaw: 0.2 }); banner(p, 58, 84, 36, 5.5, 14, col, { rod: "#6a4c30", yaw: -0.2 });
  }
  function hollowLive(p, st) {
    const t = st.t, x = st.extra || {}, ch = x.ch == null ? 6 : x.ch, cc = x.cc == null ? 2 : x.cc;
    p.sort = false;
    yardLive(p, st);
    p.glow(BH.mouth[0], BH.mouth[1] + 6, 8, 16, "#ffb060", 0.18);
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
  OB.building("hollow", { h: 80, body: hollowBody, live: hollowLive, cons: courtCons, hit: 24 });

  // ================================================================ Primal Den (3x3)
  // The alpha's lair: the skull of some colossal horned beast lies at the foot of a mossy crag, its gaping jaws the
  // doorway, war-paint in the owner's colour on its brow. Behind it giant ribs arch over a lodge of stitched hides.
  // Bones litter the trampled ground; a drying frame holds a painted hide; a claw-scored post hangs with teeth; a fire
  // smoulders. live: eyes burning in the dark of the jaws (the sockets flare while it works), the fire and its smoke.
  const DN = { sk: [48, 84, 20], fire: [80, 108] };
  function denBody(p, st) {
    const col = st.col, [sx, sy, sz] = DN.sk, BONE = "#ece2c8";
    yard(p, st, { paint: (ctx, pass) => { if (!pass) { ctx.fillStyle = "rgba(80,60,36,.45)"; ctx.beginPath(); ctx.ellipse(48, 96, 38, 30, 0, 0, TAU); ctx.fill(); } } });
    // the crag behind
    for (const [x, y, rx, ry, rz] of [[22, 36, 22, 20, 30], [74, 34, 24, 20, 36], [48, 28, 22, 16, 40]]) {
      p.ell(x, y, rz * 0.3, rx, ry, rz, "#7e7a6c", { mat: { name: "fieldstone", a: 0.85 } });
    }
    for (const [x, y, z, rx, ry, sd] of [[22, 34, 24, 17, 11, 1], [74, 32, 30, 18, 12, 2], [48, 26, 34, 16, 10, 3]]) leafMass(p, x, y, z, rx, ry, ["#1e2c10", "#34481c", "#4e6a28", "#6e8c36", "#9ab452"], sd * 17, { leaf: 0.7, lobes: 6, sparse: true });
    // the hide lodge and the ribs arching over it
    leafSpire(p, 48, 52, 0, 26, 34, "#a88058", { prof: DOME, rim: "#6a4c30" });
    for (let i = 0; i < 5; i++) {
      const y = 36 + i * 8, s = 1 - Math.abs(i - 2) * 0.12;
      p.chain([[48 - 30 * s, y, 0], [48 - 30 * s, y, 22 * s], [48 - 18 * s, y, 40 * s], [48, y, 44 * s], [48 + 18 * s, y, 40 * s], [48 + 30 * s, y, 22 * s], [48 + 30 * s, y, 0]].map(([a, b, c], k) => [a, b + Math.sin(k) * 1.2, c]), 2.6, 2, BONE, { ol: "rgba(70,60,40,.8)" });
    }
    p.chain(Array.from({ length: 6 }, (_, i) => [48, 30 + i * 8, 46 - Math.abs(i - 2.5) * 1.5]), 2.6, 2.4, "#d8ceb2");    // the spine
    // the skull: cranium, brow with war-paint, sockets, snout, horns, jaws with fangs, the dark doorway between
    p.ell(sx, sy - 6, sz + 2, 17, 13, 16, BONE, { mat: { name: "bonegrain", a: 0.8 } });
    for (const dx of [-4.5, 0, 4.5]) p.band(sx, sy - 6, sz + 2, 17.1, 13.1, 16.1, 0, dx - 1, dx + 1, col, { ol: false, dp: [sx, sy + 4, sz + 8] });
    p.ell(sx, sy + 2, sz - 4, 11, 10, 9, BONE, { mat: { name: "bonegrain", a: 0.8 } });
    for (const sd of [-1, 1]) {
      p.ell(sx + sd * 7, sy + 4, sz + 6, 4.2, 2, 3.4, "#120a06", { ol: "rgba(60,50,30,.8)" });
      p.chain([[sx + sd * 13, sy - 6, sz + 10], [sx + sd * 26, sy - 4, sz + 12], [sx + sd * 33, sy + 2, sz + 22], [sx + sd * 31, sy + 6, sz + 32]], 4, 0.8, "#e8dcc0", { ol: "rgba(70,60,40,.8)" });
      for (let k = 0; k < 3; k++) p.band(sx + sd * 22, sy - 4, sz + 13, 3.6, 3.6, 3.6, 0, -0.5 + k, k, "#a89878", { ol: false });
    }
    for (const sd of [-1, 1]) p.ell(sx + sd * 2.2, sy + 11, sz - 4, 1.4, 1, 2, "#1a1008", { ol: false });
    // the open jaws: the doorway is the dark between them
    p.ell(sx, sy + 8, 7, 12, 4, 8, "#0c0806", { ol: "rgba(40,30,20,.9)" });
    for (let i = 0; i < 7; i++) { const x = sx - 10 + i * 3.3; p.cone(x, sy + 11, 15 - Math.abs(i - 3) * 0.5, 9 - (i % 2) * 2, 1.2, BONE, { dp: [x, sy + 13, 12] }); }
    p.ell(sx, sy + 9, 1.8, 14, 7, 2.6, BONE, { mat: { name: "bonegrain", a: 0.8 } });
    for (let i = 0; i < 6; i++) { const x = sx - 9 + i * 3.6; p.cap(x, sy + 13, 2.5, x, sy + 13.4, 7.5 - (i % 2) * 2, 1, BONE, { r1: 0.15 }); }
    // the yard: bones, a drying frame with a painted hide, a claw-scored post hung with teeth, the fire
    for (const [x0, y0, x1, y1] of [[20, 100, 30, 106], [62, 112, 70, 108], [36, 112, 40, 118], [74, 96, 84, 98]]) bone(p, x0, y0, 0.9, x1, y1, 0.9, 0.7);
    p.ball(26, 112, 1.8, 2.2, BONE); p.ell(26.6, 113.6, 2, 0.6, 0.4, 0.6, "#1a1008", { ol: false });
    for (const sd of [-1, 1]) p.cap(14 + sd * 7, 78, 0, 14 + sd * 7, 78, 24, 0.8, "#7a5a38");
    p.cap(5, 78, 23, 23, 78, 23, 0.7, "#7a5a38"); p.cap(5, 78, 4, 23, 78, 4, 0.6, "#7a5a38");
    p.poly([[8, 78.5, 22], [20, 78.5, 22], [21, 78.5, 13], [19, 78.5, 6], [9, 78.5, 6], [7, 78.5, 13]], "#c8a070", { frame: [[7, 78.5, 22], [1, 0, 0], [0, 0, -1]], w: 14, h: 16, mat: { name: "grain", a: 0.25 }, decor: (ctx, pass) => { if (pass) return; ctx.strokeStyle = col; ctx.lineWidth = 1.2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(4 + k * 3, 3); ctx.quadraticCurveTo(5 + k * 3, 8, 3.5 + k * 3, 13); ctx.stroke(); } ctx.strokeStyle = "rgba(60,40,20,.6)"; ctx.lineWidth = 0.35; ctx.setLineDash([0.8, 0.8]); ctx.strokeRect(0.6, 0.6, 12.8, 14.8); ctx.setLineDash([]); } });
    p.vcyl(86, 80, 0, 22, 2.4, "#8a6a48", { r1: 2, top: "#6a4c30", mat: { name: "bark", a: 0.5 }, decor: (ctx, at, pass) => { if (pass) return; for (let k = 0; k < 3; k++) at(-0.2 + k * 0.2, 14 - k, (c) => { c.strokeStyle = "#3a2414"; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-0.4, 0); c.lineTo(0.4, 6); c.stroke(); }); } });
    for (let k = 0; k < 4; k++) { p.seg(86 - 1.5 + k, 82.4, 20, 86 - 1.5 + k, 82.4, 16 - k, "rgba(40,28,16,.8)", 0.25); p.cone(86 - 1.5 + k, 82.4, 15.6 - k, 13 - k, 0.5, BONE, {}); }
    banner(p, 86, 81, 19, 5, 13, col, { yaw: 0, rod: "#7a5a38" });
    const [fx, fy] = DN.fire;
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; p.ell(fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 1, 1.8, 1.5, 1.3, "#8a8678", { mat: { name: "fieldstone", a: 0.6 } }); }
    for (const a of [0.4, 1.9, 3.3]) p.cap(fx + Math.cos(a) * 3.6, fy + Math.sin(a) * 3.6, 0.8, fx - Math.cos(a) * 0.6, fy - Math.sin(a) * 0.6, 3, 0.8, "#4a3020");
    p.ell(fx, fy, 1.2, 2.6, 2.4, 1, "#ff8a3a", { emit: true, ol: false });
    for (const [x, sd] of [[14, -1], [82, 1]]) { banner(p, x, 64, 34, 7, 20, col, { rod: "#7a5a38", yaw: sd * 0.2 }); p.cap(x, 63, 0, x, 63, 35, 0.8, "#7a5a38"); p.ball(x, 63, 36, 1.3, BONE); }
  }
  function denLive(p, st) {
    const t = st.t, [sx, sy, sz] = DN.sk, [fx, fy] = DN.fire, fl = 0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 5.3);
    p.sort = false;
    yardLive(p, st);
    const k = st.work ? 1 : 0.55;
    for (const sd of [-1, 1]) { p.glow(sx + sd * 7, sy + 5, sz + 6, 5 + k * 3, "#ff6a20", 0.3 + 0.35 * k); p.glow(sx + sd * 7, sy + 5, sz + 6, 1.4, "#ffe080", 0.8 * k); }
    for (const sd of [-1, 1]) p.glow(sx + sd * 3.2, sy + 9, 6, 1.3, "#ffd040", Math.sin(t * 0.6) > 0.9 ? 0 : 0.9);
    p.glow(sx, sy + 9, 5, 12, "#ff9a40", 0.15);
    p.glow(fx, fy, 3, 10 + fl * 3, "#ff8030", 0.4 + 0.2 * fl); p.glow(fx, fy, 4, 3, "#ffe0a0", 0.6 * fl);
    p.puffs(fx, fy, 6, t, 3, { rise: 30, size: 2.4, dark: true, rate: 0.25, drift: 8 });
    hurt(p, st, [[22, 36, 30], [74, 34, 36], [48, 52, 34]]);
  }
  OB.building("den", { h: 80, body: denBody, live: denLive, cons: courtCons, hit: 24 });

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
    p.ell(5.5, 0, 0, 4, 7.2, 6.4, "#3a0c08", { dp: [9, 0, 0] });
    for (const sd of [-1, 1]) {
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

  // the shared parts, for the other art files (and the props) to reuse
  OB.COURT = { crystal, cluster, toad, gem, banner, lantern, rock, fern, yard, yardLive, motes, hurt, courtCons, zMax, leafMass, leafSpire, menhir, bone, nest, lift };
  void PAL;
})();
