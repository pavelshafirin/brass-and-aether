// Brass & Aether: coal seams and aether vents, painted with the building kit (B2) so they sit in the same light and
// detail as the buildings beside them. Same two layers as a building: a detailed body baked once per look (variant,
// how much is left, screen scale) and a light animated layer over it (glints, the vent's pulse and vapour).
// R.coal / R.vent in render.js hand over to RES2 when this file is loaded.
"use strict";
const RES2 = (() => {
  const K = B2, { TAU, OUT } = K;
  const LX = -0.6, LY = -0.8;                       // the light comes from the upper left, as on the buildings

  // ---- the bake cache: same rule as the buildings (finest scale shown so far, 2 or 3 canvas pixels per game pixel)
  const CACHE = new Map(); let bakeSC = 2;
  function baked(ctx, key, box, paint) {
    const m = ctx.getTransform(), want = Math.hypot(m.a, m.b) > 2.2 ? 3 : 2;
    if (want > bakeSC) { bakeSC = want; CACHE.clear(); }
    let st = CACHE.get(key);
    if (!st) {
      const [x0, y0, x1, y1] = box, c = K.canvas((x1 - x0) * bakeSC, (y1 - y0) * bakeSC), g = c.getContext("2d");
      g.scale(bakeSC, bakeSC); g.translate(-x0, -y0); g.lineJoin = "round";
      st = { c, box, info: paint(g) || {} };
      CACHE.set(key, st);
    }
    return st;
  }
  function blit(ctx, st, x, y) { const [x0, y0, x1, y1] = st.box; ctx.drawImage(st.c, x + x0, y + y0, x1 - x0, y1 - y0); }

  // a blobby closed outline round (cx, cy), radii rx, ry, roughness k
  function blob(g, cx, cy, rx, ry, k, R, n = 18) {
    g.beginPath();
    for (let i = 0; i < n; i++) { const a = i / n * TAU, r = 1 - k + k * 2 * R(); g.lineTo(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r); }
    g.closePath();
  }
  // ground painted by fill() over the box, then faded out towards a ragged edge so it melts into the terrain; must be
  // the first thing on the bake (the fade cuts everything already there)
  function ground(g, cx, cy, rx, ry, box, R, fill) {
    const [x0, y0, x1, y1] = box;
    fill(x0, y0, x1 - x0, y1 - y0);
    g.save(); g.globalCompositeOperation = "destination-in";
    g.translate(cx, cy); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, rx * 0.35, 0, 0, rx); gr.addColorStop(0, "#000"); gr.addColorStop(0.7, "rgba(0,0,0,.85)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; blob(g, 0, 0, rx, rx, 0.1, R, 22); g.fill();
    g.restore();
  }
  // brightness of a face whose outward direction is (dx, dy), 0 dark .. 1 lit
  const lit = (dx, dy) => { const L = Math.hypot(dx, dy) || 1; return Math.max(0, Math.min(1, ((dx * LX + dy * LY) / L + 1) / 2)); };

  // a faceted lump of rock or coal: an outline of n corners round (cx, cy) and a peak pulled up and to the light; each
  // facet between the peak and an edge takes its own tone from the way it faces, so the lump reads as cut and solid
  function lump(g, cx, cy, r, R, pal, o = {}) {
    const n = 5 + Math.floor(R() * 3), sq = o.sq || 0.72, pts = [];
    for (let i = 0; i < n; i++) { const a = (i + R() * 0.6) / n * TAU, rr = r * (0.72 + R() * 0.4); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * sq]); }
    const px = cx - r * 0.18, py = cy - r * (o.h || 0.55);
    K.ellipse(g, cx + r * 0.25, cy + r * 0.35, r * 1.05, r * 0.42, "rgba(0,0,0,.42)");          // where it sits on the ground
    let best = -1, bi = 0;
    for (let i = 0; i < n; i++) {
      // a facet faces out from the lump's middle and, being under the peak, partly upward
      const a = pts[i], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2 - cx, my = ((a[1] + b[1]) / 2 - cy) / sq;
      const k = Math.max(0, Math.min(0.999, 0.12 + lit(mx, my) * 0.88));
      if (k > best) { best = k; bi = i; }
      const ci = Math.min(pal.length - 1, Math.floor(k * pal.length));
      K.poly(g, [[px, py], a, b], pal[ci]);
    }
    if (o.tex) {
      g.save(); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineTo(px, py); g.closePath(); g.clip();
      K.detail(g, cx - r * 1.3, cy - r * 1.3, r * 2.6, r * 2.6, o.tex, { scale: 0.3, a: 0.5 }); g.restore();
    }
    // the facet edges, faint, and the outline
    for (const [x, y] of pts) K.line(g, px, py, x, y, "rgba(0,0,0,.35)", 0.45);
    K.poly(g, pts, null, OUT, 0.7);
    // a bright ridge along the lit facet: the glossy break that makes coal look like coal
    const a = pts[bi], b = pts[(bi + 1) % n];
    K.line(g, px + (a[0] - px) * 0.15, py + (a[1] - py) * 0.15, px + (a[0] + b[0] - 2 * px) * 0.32, py + (a[1] + b[1] - 2 * py) * 0.32, o.shine || "rgba(225,232,255,.55)", Math.max(0.5, r * 0.08));
    return [px, py];
  }

  // =========================================== coal ===========================================
  // A seam broken open: a fan of coal dust on the ground, a heap of faceted anthracite lumps with glossy breaks, chips
  // spilled round it, and on some an old pit prop or a rusted pick. The heap shrinks as the seam is worked out.
  const COAL_PAL = ["#08080b", "#121218", "#1d1e26", "#2b2d38", "#3e414e", "#565a6a", "#767b8c"];
  function coalBody(g, v, stage) {
    const R = K.rnd(v * 977 + 13), Rg = K.rnd(v * 31 + 7);
    // the ground: trodden earth darkened with dust, thickest under the heap, melting into the grass at the edge
    ground(g, 0, 2, 35, 16, [-36, -20, 36, 20], Rg, (x, y, w, h) => {
      g.fillStyle = K.pat(g, "earth", 0.6, x, y); g.fillRect(x, y, w, h);
      const dg = g.createRadialGradient(0, 1, 2, 0, 2, 30); dg.addColorStop(0, "rgba(10,10,12,.8)"); dg.addColorStop(0.6, "rgba(16,15,16,.45)"); dg.addColorStop(1, "rgba(20,18,16,.1)");
      g.fillStyle = dg; g.fillRect(x, y, w, h);
    });
    // an old pit prop or pick on some of them, lying in the dust
    if (v % 3 === 1) {
      g.save(); g.translate(18, 6); g.rotate(-0.35);
      K.rrect(g, -9, -1.6, 18, 3.2, 1.2, K.pat(g, "planks", 0.3, -9, -2), OUT, 0.6); K.line(g, -8, -0.4, 8, -0.4, "rgba(255,230,190,.25)", 0.6);
      g.restore();
    } else if (v % 3 === 2) {
      g.save(); g.translate(-21, 7); g.rotate(0.5);
      K.line(g, 0, -6, 0, 6, "#5a3f24", 1.6); K.line(g, -0.4, -6, -0.4, 6, "rgba(255,220,170,.3)", 0.5);
      g.beginPath(); g.moveTo(-6, -5); g.quadraticCurveTo(0, -8.5, 6, -5); g.strokeStyle = "#3e3a36"; g.lineWidth = 1.8; g.stroke();
      g.restore();
    }
    // spilled chips round the heap
    for (let i = 0; i < 18; i++) {
      const a = R() * TAU, d = 14 + R() * 14, x = Math.cos(a) * d * 1.05, y = 2 + Math.sin(a) * d * 0.45, r = 0.9 + R() * 1.3;
      K.poly(g, [[x - r, y + r * 0.4], [x - r * 0.2, y - r * 0.8], [x + r, y], [x + r * 0.1, y + r * 0.7]], R() < 0.4 ? "#3a3b46" : "#121216", "rgba(0,0,0,.6)", 0.3);
    }
    // the heap: lumps from the back to the front, the big ones in the middle
    const n = [4, 6, 9, 12][stage], spread = [0.55, 0.72, 0.86, 1][stage], lumps = [];
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * spread, x = Math.cos(a) * d * 21, y = Math.sin(a) * d * 7 + 1;
      lumps.push([x, y, (9 - d * 4) * (0.75 + R() * 0.4), (1 - d) * 5 * spread]);       // the middle of the heap stands higher
    }
    lumps.sort((p, q) => p[1] - q[1] || q[3] - p[3]);
    K.castEllipse(g, 0, 2, 22 * spread + 4, 8 * spread + 2, 6, 0.3);
    const tops = [];
    for (const [x, y, r, up] of lumps) tops.push(lump(g, x, y - r * 0.3 - up, r, R, COAL_PAL, { tex: "slate", h: 0.7 }));
    // a few grass tufts at the edge of the dust, so it sits in the meadow rather than on it
    for (let i = 0; i < 7; i++) { const a = Rg() * TAU, x = Math.cos(a) * 31, y = 3 + Math.sin(a) * 13; if (Math.sin(a) > -0.2) K.tuft(g, x, y, 2 + Rg() * 1.8, Rg); }
    return { tops };
  }
  function coal(ctx, x, y, frac, t, id) {
    const v = ((id | 0) % 6 + 6) % 6, stage = frac > 0.75 ? 3 : frac > 0.5 ? 2 : frac > 0.22 ? 1 : 0;
    const st = baked(ctx, "c" + v + stage, [-36, -20, 36, 20], (g) => coalBody(g, v, stage));
    blit(ctx, st, x, y);
    // glints: now and then a fresh break catches the light
    const tops = st.info.tops || [];
    for (let i = 0; i < tops.length; i += 2) {
      const ph = (t * 0.45 + K.hash(id | 0, i, 5)) % 1;
      if (ph > 0.12) continue;
      const k = Math.sin(ph / 0.12 * Math.PI), [px, py] = tops[i], L = 1.8 * k;
      ctx.save(); ctx.globalAlpha = 0.9 * k;
      K.line(ctx, x + px - L, y + py, x + px + L, y + py, "#f4f7ff", 0.6); K.line(ctx, x + px, y + py - L, x + px, y + py + L, "#f4f7ff", 0.6);
      ctx.restore();
    }
  }

  // =========================================== vent ===========================================
  // A rift where aether wells out of the ground: cracked, heat-darkened stone round a crust of tilted slabs, a deep
  // fissure lit from below, clusters of aether crystal grown on its lips and veins of light in the cracks. Over it the
  // fissure pulses, light washes over the stones and vapour curls up. Worked out, it goes cold and grey.
  const SLAB_PAL = ["#26232b", "#35313b", "#46414c", "#58535f", "#6d6874", "#86818c", "#a29da6"];
  const DEAD_PAL = ["#202023", "#2b2a2e", "#37363a", "#444347", "#525155", "#626165", "#737276"];
  const FISSURE = [[-19, -1], [-11, -4], [-4, -2.5], [3, -5], [11, -3.5], [19, -1], [15, 2], [6, 1.5], [-2, 3.5], [-10, 2], [-17, 1.5]];
  function ventBody(g, v, dead) {
    const R = K.rnd(v * 613 + 5), pal = dead ? DEAD_PAL : SLAB_PAL;
    // the ground: bare rock and grit, scorched dark towards the rift, melting into the terrain at the edge
    ground(g, 0, 1, 44, 34, [-46, -40, 46, 38], R, (x, y, w, h) => {
      g.fillStyle = K.pat(g, "earth", 0.7, x, y); g.fillRect(x, y, w, h);
      K.detail(g, x, y, w, h, "mottle", { scale: 0.8, a: 0.7 });
      const sg = g.createRadialGradient(0, 0, 4, 0, 1, 40); sg.addColorStop(0, "rgba(8,6,14,.92)"); sg.addColorStop(0.5, "rgba(18,14,26,.6)"); sg.addColorStop(1, "rgba(24,20,26,.15)");
      g.fillStyle = sg; g.fillRect(x, y, w, h);
    });
    g.save(); blob(g, 0, 1, 38, 29, 0.08, K.rnd(v + 1), 22); g.clip();          // the cracks stay on the rock
    // cracks running out from the rift: a dark groove with a lit lower lip, and in a live vent a thread of light inside
    for (let i = 0; i < 11; i++) {
      const a = (i + R() * 0.5) / 11 * TAU, pts = [[Math.cos(a) * 14, Math.sin(a) * 10]];
      let ang = a, d = 14;
      while (d < 38) { d += 5 + R() * 5; ang += (R() - 0.5) * 0.5; pts.push([Math.cos(ang) * d, Math.sin(ang) * d * 0.78]); }
      const path = () => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); };
      path(); g.strokeStyle = "rgba(6,5,10,.85)"; g.lineWidth = 1.6; g.lineCap = "round"; g.stroke();
      g.save(); g.translate(0.5, 0.7); path(); g.strokeStyle = "rgba(170,160,150,.22)"; g.lineWidth = 0.6; g.stroke(); g.restore();
      if (!dead) { path(); g.strokeStyle = "rgba(120,240,235,.45)"; g.lineWidth = 0.6; g.stroke(); }
    }
    g.restore();
    // the fissure: a deep slot, lit from below in a live vent
    K.poly(g, FISSURE, "#050409", OUT, 0.8);
    if (!dead) {
      g.save(); K.poly(g, FISSURE); g.clip();
      // dark walls going down, the light coming up from deep inside along the slot's middle
      g.fillStyle = "#0a0716"; g.fillRect(-20, -8, 40, 14);
      g.beginPath(); g.moveTo(-15, 0.5); g.quadraticCurveTo(-6, -2.5, 0, -1.5); g.quadraticCurveTo(8, -3, 15, 0); g.strokeStyle = "rgba(90,200,220,.6)"; g.lineWidth = 3.2; g.stroke();
      g.strokeStyle = "rgba(200,255,250,.95)"; g.lineWidth = 1.2; g.stroke();
      g.restore();
    }
    // the crust of tilted slabs round the rift, back ones first
    const slabs = [];
    for (let i = 0; i < 12; i++) { const a = (i + R() * 0.4) / 12 * TAU, d = 22 + R() * 5; slabs.push([Math.cos(a) * d * 1.08, Math.sin(a) * d * 0.7, 4.5 + R() * 3.5]); }
    slabs.sort((p, q) => p[1] - q[1]);
    K.castEllipse(g, 0, 2, 28, 18, 5, 0.22);
    const tops = [];
    for (const [x, y, r] of slabs) tops.push(lump(g, x, y, r, R, pal, { sq: 0.6, h: 0.42, tex: "slate", shine: dead ? "rgba(200,200,205,.35)" : "rgba(190,255,250,.55)" }));
    // aether crystal on the lips of the rift and among the slabs
    const C1 = dead ? "#5c5a64" : "#6fe6ee", C2 = dead ? "#4c4a52" : "#9a8cff", crys = [];
    const spots = [[-19, -8, 1, -0.45], [20, -6, 0.85, 0.4], [-9, 10, 0.75, -0.15], [12, 9, 0.9, 0.25], [2, -11, 0.6, 0.05], [-27, 4, 0.55, -0.6], [27, 6, 0.6, 0.6]];
    for (const [cx, cy, s0, a0] of spots) {
      if (R() < 0.15) continue;
      for (let j = 0; j < 3; j++) {
        const h = (15 - j * 4) * s0 * (0.8 + R() * 0.4), w = (5.2 - j * 1) * s0, off = (j - 1) * 4.2 * s0;
        K.crystal(g, cx + off, cy, h, w, j === 1 ? C2 : C1, a0 + (j - 1) * 0.35);
        crys.push([cx + off + Math.sin(a0) * h * 0.8, cy - Math.cos(a0) * h * 0.8]);
      }
    }
    return { tops, crys };
  }
  function vent(ctx, x, y, frac, t) {
    const v = Math.floor(K.hash(Math.round(x), Math.round(y), 3) * 3), dead = frac <= 0;
    const st = baked(ctx, "v" + v + (dead ? "d" : ""), [-46, -40, 46, 38], (g) => ventBody(g, v, dead));
    if (dead) { blit(ctx, st, x, y); return; }
    const k = 0.2 + 0.8 * frac, pulse = 0.72 + 0.28 * Math.sin(t * 2.2) + 0.08 * Math.sin(t * 5.3);
    // the light of the rift on the ground round it, under the body's own shading
    K.glow(ctx, x, y, 56, "#5adfe0", 0.32 * k * pulse);
    blit(ctx, st, x, y);
    ctx.save(); ctx.translate(x, y); ctx.globalCompositeOperation = "lighter";
    // the fissure breathes, and its light washes up over the near slabs and crystals
    const fg = ctx.createRadialGradient(0, -1, 1, 0, -1, 26); fg.addColorStop(0, `rgba(170,255,245,${0.55 * k * pulse})`); fg.addColorStop(0.5, `rgba(80,190,220,${0.22 * k * pulse})`); fg.addColorStop(1, "rgba(40,60,120,0)");
    ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(0, -1, 26, 17, 0, 0, TAU); ctx.fill();
    // crystal glints, each on its own slow beat
    for (const [i, [cx, cy]] of (st.info.crys || []).entries()) {
      const ph = (t * 0.6 + i * 0.37) % 1;
      if (ph < 0.15) { const a = Math.sin(ph / 0.15 * Math.PI) * k; K.glow(ctx, cx, cy, 4.5, "#d8fffb", 0.8 * a); }
    }
    // vapour: soft curls rising from the slot, drifting and fading, with bright motes inside
    for (let i = 0; i < 8; i++) {
      const life = (t * 0.32 + i / 8) % 1, sx = FISSURE[1 + (i * 3) % 9][0] * 0.8;
      const wx = sx + Math.sin(life * 5 + i * 1.7) * 5 * life, wy = -2 - life * 40, r = 3 + life * 8;
      const a = Math.sin(life * Math.PI) * 0.3 * k;
      const wg = ctx.createRadialGradient(wx, wy, 0, wx, wy, r); wg.addColorStop(0, `rgba(150,240,250,${a})`); wg.addColorStop(1, "rgba(90,120,220,0)");
      ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(wx, wy, r, 0, TAU); ctx.fill();
      if (i % 2 === 0) K.circle(ctx, wx + Math.sin(t * 3 + i) * 2, wy + 2, 0.8, `rgba(230,255,255,${a * 2.2})`);
    }
    ctx.restore();
  }

  return { coal, vent, clearCache: () => CACHE.clear() };
})();
