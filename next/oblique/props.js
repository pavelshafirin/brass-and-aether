// Brass & Aether, oblique view: props, the things that are neither units nor buildings: trees (drawn into the
// terrain by R.terrain and again over whatever stands behind them), coal seams and aether vents. One OB.prop(kind,
// def) each: draw(p, st) with the origin at the prop's ground point (a tree's foot; a resource's front edge, centred),
// x east, y south (real px), z up; st.v: the variant. box: [half width, height above, depth below] of its sprite
// (map px at zoom 1). Trees: st.v = "species:variant" (species as in render.js CROWN, 0..12).
"use strict";
(() => {
  const { TAU, rng, S, sh } = OB;

  // Trees. Species as in render.js CROWN: 0 lush broadleaf, 1 willow, 2 oak, 3 autumn oak, 4 pine, 5 spruce, 6 snowy
  // spruce, 7 bare winter tree, 8 charred dead tree, 9 crimson ashwood, 10 blossom, 11 palm, 12 thorn scrub; v 0..5.
  // Every tree is kept squat (its crown's top about 0.7 of a tile above its foot) so the terrain painter can keep it
  // at its size under the cap of a tile above its own tile, and a wood never stands tall enough to bury the units
  // behind it. Crowns are painted as irregular lobed clumps of single leaves or needle strokes (OB.COURT.leafMass),
  // dark gaps between them and lit rims toward the light; conifers are tiers of drooping needled boughs instead.
  // five tones from shadow to sunlit, from render.js's CROWN palettes [base, light, dark] per variant
  const CROWN = [
    [["#2c5c26", "#5f9a44", "#0e240c"], ["#336224", "#6aa04a", "#10260c"], ["#285428", "#58904c", "#0c220e"]],
    [["#4d7634", "#94ba68", "#1a3410"], ["#567c36", "#9cc06e", "#1c3610"]],
    [["#4c6024", "#8c9e4a", "#1c280c"], ["#56682a", "#98a652", "#202c0e"], ["#425a22", "#7e9644", "#18260c"]],
    [["#b8962e", "#e8cc66", "#553a12"], ["#b8702a", "#e8a858", "#5a2e10"], ["#a49a30", "#dcd068", "#4a4414"]],
    [["#2a4a34", "#5e8a5c", "#10241a"], ["#2e5032", "#669462", "#122a18"]],
    [["#24403a", "#55806e", "#0e221e"], ["#2a4640", "#5c8a78", "#102620"]],
    [["#2a4a3a", "#5e8a6c", "#10241a"], ["#2c4c40", "#628e74", "#122a1e"], ["#264436", "#58846a", "#0e2218"]],
    [["#6e6a66", "#c8c6c4", "#2e2a28"], ["#7a726a", "#d0ccc6", "#322c26"]],
    [["#241e1c", "#4e4440", "#0a0706"], ["#2a2220", "#584a44", "#0c0807"]],
    [["#6a2a2a", "#b85a48", "#2a0c0c"], ["#5a2a3a", "#a04e64", "#220c14"], ["#7a3a24", "#c87a4a", "#2e140a"]],
    [["#b9879a", "#ecccd8", "#553342"], ["#c292a4", "#f0d6de", "#5a3644"], ["#cda2b0", "#f4e0e6", "#603a48"]],
    [["#3e6a2a", "#8ab24e", "#16300e"], ["#466e26", "#94b852", "#1a340e"], ["#4a6a30", "#8cae5a", "#1a2e10"]],
    [["#6a6a3a", "#a4a060", "#2c2c14"], ["#7a6c3c", "#b0a064", "#32280f"], ["#5e6238", "#98985a", "#262812"]],
  ];
  const pal5 = (sp, v) => { const P = CROWN[sp] || CROWN[0], [b, l, d] = P[v % P.length]; return [sh(d, -0.35), d, b, OB.hex(OB.mix(b, l, 0.55)), l]; };
  const BARK = (sp) => sp === 8 ? "#2a201c" : sp === 7 ? "#8a827a" : sp === 11 ? "#a8885a" : sp === 9 ? "#7a5a48" : sp === 1 ? "#8a7a56" : "#9a7650";
  const LM = (...a) => OB.COURT.leafMass(...a);

  // a trunk from the foot up to z, leaning by lx, with root flare and boughs out to the crown's clumps
  function trunk(p, sp, z, lx, r0, boughs) {
    const bark = BARK(sp);
    p.cap(0, 0, 0, lx, 0.3, z, r0, bark, { r1: r0 * 0.62, mat: { name: "bark", a: 0.45 }, ol: "rgba(20,14,8,.85)" });
    for (const a of [2.4, 0.7, 1.6]) p.chain([[0, 0, 2.2], [Math.cos(a) * r0 * 1.6, Math.sin(a) * r0 * 1.3, 0.3]], r0 * 0.55, 0.3, bark, { ol: false });
    for (const [x, y, zz] of boughs || []) p.chain([[lx, 0.3, z * 0.85], [(lx + x) / 2, y * 0.5, (z + zz) / 2 + 1], [x, y, zz]], r0 * 0.45, r0 * 0.25, bark, { ol: "rgba(20,14,8,.8)" });
  }
  // a broadleaf crown: one main clump and a few smaller ones about it, never two the same
  function crown(p, R, cx, cz, W, pal, seed, o, n) {
    const out = [], k = n || 3 + (R() * 2 | 0);
    out.push([cx, 0, cz, W, W * 0.78]);
    for (let i = 0; i < k; i++) {
      const a = Math.PI * (0.15 + 0.7 * (i + R() * 0.6) / k), sd = Math.cos(a), w = W * (0.42 + R() * 0.22);
      out.push([cx + sd * W * (0.55 + R() * 0.2), (R() - 0.3) * 3, cz - W * (0.15 + R() * 0.35) * (1 - Math.abs(sd) * 0.4) + (Math.abs(sd) < 0.4 ? W * 0.35 : 0), w, w * (0.7 + R() * 0.2)]);
    }
    out.sort((a, b) => (a[1] * OB.C + a[2] * S) - (b[1] * OB.C + b[2] * S));
    for (const [i, [x, y, z, rx, ry]] of out.entries()) LM(p, x, y, z, rx, ry, pal, seed + i * 17, o);
    return out;
  }
  // a conifer: stacked tiers of drooping needled boughs, each tier a ragged skirt darker toward the shade, the tip a
  // spike; snow (o.snow) lies along each tier's upper side
  function conifer(p, R, pal, H, W, o) {
    o = o || {};
    if (p.shadow) { p.cone(0, 0, 3, H, W * 0.9, "#000"); return; }
    p.cap(0, 0, 0, 0, 0, 6, 1.6, BARK(5), { r1: 1.2, ol: "rgba(20,14,8,.85)" });
    const tiers = o.tiers || 5;
    p.at(0, 0, 0, (ctx) => {
      const top = -H * OB.C, base = -4;
      for (let t = 0; t < tiers; t++) {
        const u0 = t / tiers, u1 = (t + 1.35) / tiers;
        const yB = base + (top - base) * u0 * 0.92, yT = base + (top - base) * Math.min(1, u1);
        const w = W * (1 - u0 * 0.82) * (0.92 + R() * 0.16), dr = 2.2 + w * 0.12;
        // the skirt: a jagged lower edge of drooping needle-tips, an arched top that the tier above covers
        const pts = [], m = Math.max(6, Math.round(w * 0.9));
        for (let i = 0; i <= m; i++) { const x = -w + 2 * w * i / m, sag = Math.cos(x / w * Math.PI / 2); pts.push([x + (R() - 0.5) * 1.2, yB + sag * dr * 0.6 + (i % 2 ? dr * 0.55 : -dr * 0.2) * (0.6 + R() * 0.5)]); }
        ctx.beginPath(); ctx.moveTo(0, yT); for (const [x, y] of pts) ctx.lineTo(x, y); ctx.closePath();
        const g = ctx.createLinearGradient(-w, yT, w, yB); g.addColorStop(0, pal[3]); g.addColorStop(0.45, pal[2]); g.addColorStop(1, pal[1]);
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(8,16,10,.8)"; ctx.lineWidth = 0.55; ctx.stroke();
        ctx.save(); ctx.clip();
        // the shade under the tier above, needle strokes fanning down from the tier's spine, the lit left edge
        const sg = ctx.createLinearGradient(0, yT, 0, yB); sg.addColorStop(0, "rgba(6,12,8,.45)"); sg.addColorStop(0.35, "rgba(6,12,8,0)"); ctx.fillStyle = sg; ctx.fillRect(-w - 2, yT, 2 * w + 4, yB - yT + dr * 2);
        for (let i = 0; i < w * 5; i++) {
          const x = (R() * 2 - 1) * w, y = yT + (yB - yT) * (0.25 + R() * 0.8), lam = -x / w * 0.7 + (R() - 0.5) * 0.8;
          ctx.strokeStyle = lam > 0.45 ? pal[4] : lam > 0 ? pal[3] : lam > -0.5 ? pal[2] : pal[1]; ctx.lineWidth = 0.4;
          const a = Math.PI / 2 + x / w * 0.9 + (R() - 0.5) * 0.4, L = 1.2 + R() * 1.6;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke();
        }
        if (o.snow) {
          // snow lies on the tier's upper side: the band just under the next tier's skirt
          const y1 = t + 1 < tiers ? base + (top - base) * (t + 1) / tiers * 0.92 : yT + 3, w1 = W * (1 - (t + 1) / tiers * 0.82);
          ctx.fillStyle = "rgba(246,250,255,.96)"; ctx.beginPath(); ctx.moveTo(-w * 0.88, y1 + dr * 0.9 + 1.4);
          for (let i = 0; i <= 10; i++) { const x = -w * 0.88 + 1.76 * w * i / 10, f = Math.abs(x) / w; ctx.lineTo(x, y1 + dr * 0.5 + f * (yB - y1) * 0.55 + (i % 2 ? 1.6 : 0.4)); }
          ctx.lineTo(w * 0.88, y1 - 1); ctx.lineTo(-w * 0.88, y1 - 1); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "rgba(160,184,220,.55)"; for (let i = 0; i < 5; i++) { const x = -w * 0.6 + i * w * 0.3; ctx.beginPath(); ctx.ellipse(x + 0.6, y1 + dr * 0.5 + Math.abs(x) / w * (yB - y1) * 0.55 + 0.8, 1.4, 0.5, 0, 0, TAU); ctx.fill(); }
          void w1;
        }
        ctx.restore();
      }
      ctx.strokeStyle = pal[1]; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(0, top + 2); ctx.lineTo(0.3, top - 3); ctx.stroke();
    });
  }
  // bare branches forking up from a trunk: a few levels of ever finer twigs
  function branches(p, R, sp, z0, n, len, o) {
    o = o || {};
    const bark = BARK(sp);
    const grow = (x, y, z, a, el, l, r, d) => {
      const x1 = x + Math.cos(a) * Math.cos(el) * l, y1 = y + Math.sin(a) * Math.cos(el) * l * 0.7, z1 = z + Math.sin(el) * l;
      p.cap(x, y, z, x1, y1, z1, r, bark, { r1: r * 0.6, ol: o.ol || "rgba(16,12,10,.8)" });
      if (d > 0) for (let k = 0; k < 2; k++) grow(x1, y1, z1, a + (k ? 0.5 : -0.5) + (R() - 0.5) * 0.4, el + (R() - 0.3) * 0.4, l * (0.55 + R() * 0.15), r * 0.6, d - 1);
      else if (o.tips) o.tips(x1, y1, z1);
    };
    p.cap(0, 0, 0, 0.4, 0.2, z0, 1.7, bark, { r1: 1.1, mat: { name: "bark", a: 0.5 }, ol: "rgba(16,12,10,.85)" });
    for (let i = 0; i < n; i++) grow(0.3, 0.1, z0 * (0.55 + R() * 0.45), i / n * TAU + R() * 0.5, 0.55 + R() * 0.45, len * (0.8 + R() * 0.3), 0.9, o.depth == null ? 2 : o.depth);
  }

  function tree(p, st) {
    const [sp, v] = String(st.v).split(":").map(Number), R = rng(sp * 31 + v * 7 + 3), pal = pal5(sp, v), seed = sp * 97 + v * 13;
    const lx = (R() - 0.5) * 2;
    if (sp === 4) {                                                              // pine: a bare bole, tufted flat crown
      p.cap(0, 0, 0, lx, 0, 19, 1.8, "#9a5a34", { r1: 1.1, mat: { name: "bark", a: 0.45 }, ol: "rgba(20,14,8,.85)" });
      for (const [x, z] of [[-6, 16], [5, 18], [lx, 23]]) p.cap(lx * 0.8, 0, z - 4, x, 0.4, z, 0.7, "#8a5030", { r1: 0.45, ol: false });
      const tufts = [[-6.5, 0, 17, 6.5, 4.2], [6, 0.5, 18.5, 6.8, 4.4], [lx, -0.6, 23.5, 7.5, 4.8], [lx - 1, 1, 20, 5, 3.4]];
      tufts.sort((a, b) => (a[1] * OB.C + a[2] * S) - (b[1] * OB.C + b[2] * S));
      for (const [i, [x, y, z, rx, ry]] of tufts.entries()) LM(p, x, y, z, rx, ry, pal, seed + i * 11, { needle: true, lobes: 5 });
      return;
    }
    if (sp === 5 || sp === 6) { conifer(p, R, pal, 30 + R() * 5, 10 + R() * 2, { snow: sp === 6, tiers: 5 }); return; }
    if (sp === 7) {                                                              // bare winter tree, frost on its twigs
      branches(p, R, sp, 14, 5, 7, { tips: (x, y, z) => { if (R() < 0.5) p.ball(x, y, z + 0.4, 0.7, "#eef2f8", { ol: false }); } });
      return;
    }
    if (sp === 8) { branches(p, R, sp, 16, 4, 6.5, { depth: 1, tips: (x, y, z) => { if (R() < 0.3) p.ball(x, y, z, 0.6, "#ff7a30", { emit: true, ol: false }); } }); return; }
    if (sp === 11) {                                                             // palm: a ringed, curving trunk and arching fronds
      const top = [lx * 3, 0, 27];
      p.chain([[0, 0, 0], [lx * 0.8, 0, 9], [lx * 2, 0, 18], top], 1.9, 1.3, "#8a6e48", { mat: { name: "bark", a: 0.5 }, ol: "rgba(30,20,10,.85)" });
      for (let i = 1; i < 9; i++) { const u = i / 9; p.band(lx * 3 * u * u, 0, 27 * u, 1.9 - u * 0.5, 1.9 - u * 0.5, 0.5, 2, -0.25, 0.25, "#5a4430", { ol: false }); }
      const fronds = Array.from({ length: 9 }, (_, i) => i / 9 * TAU + R() * 0.3).sort((a, b) => Math.sin(a) - Math.sin(b));
      for (const a of fronds) frond(p, top, a, 12 + R() * 3, pal);
      for (let i = 0; i < 3; i++) p.ball(top[0] + Math.cos(i * 2) * 1.4, Math.sin(i * 2) * 1.4 + 1, top[2] - 1.5, 1.1, "#5a4020", { ol: "rgba(20,14,8,.8)" });
      return;
    }
    if (sp === 12) {                                                             // thorn scrub: low, wiry, sparse
      branches(p, R, sp, 5, 5, 5, { depth: 1, ol: false });
      crown(p, R, lx, 11, 7.5, pal, seed, { sparse: 0.6, leaf: 0.9 }, 3);
      return;
    }
    if (sp === 1) {                                                              // willow: a fountain of hanging strands
      trunk(p, sp, 14, lx, 2.2, [[-6, 0, 18], [6, 0, 19]]);
      const cs = crown(p, R, lx, 21, 9.5, pal, seed, { droop: true, leaf: 0.9 }, 3);
      for (let i = 0; i < 16; i++) { const a = Math.PI * (0.05 + 0.9 * i / 15), x = lx + Math.cos(a) * 11, y = Math.sin(a) * 4, z = 20 - Math.sin(a) * 2; p.chain([[x, y, z], [x * 1.08, y + 0.6, z - 7], [x * 1.1, y + 1, z - 13 - (i % 3) * 2]], 0.7, 0.35, pal[i % 2 ? 3 : 2], { ol: false }); }
      void cs; return;
    }
    // broadleaves: lush, oak (broader, lower), autumn, crimson ashwood, blossom
    const W = sp === 2 ? 9.5 : sp === 0 ? 9 : 8.5, cz = sp === 2 ? 19 : 21;
    trunk(p, sp, cz - 6, lx, sp === 2 ? 2.6 : 2.2, [[lx - W * 0.6, 0.5, cz - 4], [lx + W * 0.55, 0.3, cz - 3]]);
    const o = sp === 10 ? { flowers: ["#fff6fa", "#f8e0ea"], leaf: 1, fsz: 0.6 } : sp === 3 || sp === 9 ? { leaf: 1.2 } : {};
    crown(p, R, lx, cz, W, pal, seed, o, sp === 2 ? 4 : 3);
    if (sp === 3 || sp === 9) for (let i = 0; i < 4; i++) { const a = R() * TAU; p.ell(Math.cos(a) * 8, Math.sin(a) * 5, 0.3, 1, 0.6, 0.2, pal[3], { ol: false }); }   // fallen leaves
    if (sp === 10) for (let i = 0; i < 5; i++) { const a = R() * TAU; p.ell(Math.cos(a) * 9, Math.sin(a) * 6, 0.3, 0.8, 0.5, 0.2, "#f4d0dc", { ol: false }); }
  }
  // a palm frond: a curved rib from the crown with leaflets either side, drooping toward its tip
  function frond(p, top, a, L, pal) {
    const pts = [], n = 6;
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([top[0] + Math.cos(a) * L * u, top[1] + Math.sin(a) * L * u * 0.8, top[2] + 3 * Math.sin(u * Math.PI * 0.6) - 7 * u * u]); }
    for (let i = 1; i < n; i++) for (const sd of [-1, 1]) {
      const q = pts[i], b = a + sd * 1.1, l = 3.4 * Math.sin(i / n * Math.PI) + 1;
      p.seg(q[0], q[1], q[2], q[0] + Math.cos(b) * l, q[1] + Math.sin(b) * l * 0.8, q[2] - 1.6, pal[sd < 0 ? 3 : 2], 1.1, { ol: false });
    }
    p.chain(pts, 0.5, 0.25, pal[1], { ol: false });
  }
  OB.prop("tree", { draw: tree, box: [40, 44, 16], shadowA: 0.3 });

  // a faceted lump: an irregular ring of facets rising to a ridge, flat-shaded so every face catches its own light
  function lump(p, x, y, z, r, h, c, seed, o) {
    const R = rng(seed), n = 5 + (R() * 2 | 0), a0 = R() * TAU;
    const r0 = Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU + (R() - 0.5) * 0.4, k = r * (0.8 + R() * 0.35); return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.85, z]; });
    const r1 = Array.from({ length: n }, (_, i) => { const a = a0 + (i + 0.5) / n * TAU + (R() - 0.5) * 0.4, k = r * (0.45 + R() * 0.2); return [x + Math.cos(a) * k, y + Math.sin(a) * k * 0.85, z + h * (0.55 + R() * 0.2)]; });
    const top = [x + (R() - 0.5) * r * 0.3, y + (R() - 0.5) * r * 0.3, z + h];
    const oo = Object.assign({ cull: true, ol: "rgba(6,6,10,.8)", lw: 0.3 }, o);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      p.poly([r0[i], r0[j], r1[i]], c, oo);
      p.poly([r1[i], r0[j], r1[j]], c, oo);
      p.poly([r1[i], r1[j], top], c, oo);
    }
  }
  // ------------------------------------------------------------------ coal seam (2 x 1 tiles)
  // A seam of anthracite broken out of a ledge of cracked rock: faceted black lumps heaped before it (fewer and lower
  // as it is mined out: v = 1..3 left), glinting where a facet takes the light, a fan of coal dust spread over the
  // ground in front, a timber pit prop shoring the ledge and a pick left leaning on the heap.
  function coal(p, st) {
    const n = +st.v || 3, R = rng(17), hw = 30, dep = 32 / S;
    // the dust fan and loose chips
    p.at(0, -dep * 0.4, 0, (c) => {
      const g = c.createRadialGradient(0, 2, 1, 0, 4, 30); g.addColorStop(0, "rgba(20,20,26,.7)"); g.addColorStop(0.6, "rgba(30,30,36,.4)"); g.addColorStop(1, "rgba(30,30,36,0)");
      c.save(); c.scale(1, 0.55); c.fillStyle = g; c.beginPath(); c.arc(0, 6, 34, 0, TAU); c.fill(); c.restore();
      c.fillStyle = "rgba(16,16,20,.8)"; for (let i = 0; i < 26; i++) { const a = R() * Math.PI, d = 6 + R() * 22; c.beginPath(); c.arc(Math.cos(a) * d * 1.1, Math.sin(a) * d * 0.4, 0.4 + R() * 0.6, 0, TAU); c.fill(); }
    }, { db: -1e5 });
    // the ledge of rock behind, coal showing in its cracks
    for (let i = 0; i < 5; i++) {
      const x = -hw + 6 + i * 12 + (R() - 0.5) * 3, y = -dep * 0.8 + (i % 2) * 2;
      lump(p, x, y, 0, 5 + R() * 2.5, 5 + R() * 4, i % 2 ? "#5e5a52" : "#6a665c", 300 + i, { mat: { name: "fieldstone", a: 0.4 } });
    }
    for (let i = 0; i < 4; i++) lump(p, -hw + 10 + i * 14, -dep * 0.62, 5 + (i % 2) * 2, 3, 4, "#24242c", 340 + i, { spec: true });
    // the pit prop shoring the ledge
    for (const x of [-hw + 2, -hw + 12]) p.cap(x, -dep * 0.55, 0, x, -dep * 0.55, 16, 1.2, "#7a5a36", { mat: { name: "grain", a: 0.4 } });
    p.cap(-hw + 0.5, -dep * 0.55, 16, -hw + 13.5, -dep * 0.55, 16, 1.2, "#6a4c2c", { mat: { name: "grain", a: 0.4 } });
    // the heap of anthracite, by how much is left
    const k = 6 + n * 7, lumps = [];
    for (let i = 0; i < k; i++) { const u = (R() - 0.5), d = R(); lumps.push([u * hw * (1.3 + n * 0.12), -dep * (0.16 + d * 0.42), Math.max(0, (1 - Math.abs(u) * 1.7) * n * 2.6 * (1 - d * 0.25)) + R(), 2.6 + R() * 2.6]); }
    p.ell(0, -dep * 0.38, 0, hw * (0.62 + n * 0.08), dep * 0.3, n * 2.6, "#1c1c22", { ol: "rgba(6,6,10,.8)" });
    lumps.sort((a, b) => (a[1] * OB.C + a[2] * S) - (b[1] * OB.C + b[2] * S));
    for (const [i, [x, y, z, r]] of lumps.entries()) {
      lump(p, x, y, z, r, r * (0.9 + R() * 0.6), i % 3 ? "#2a2a34" : "#363642", 400 + i, { spec: true });
      if (i % 3 === 0) p.seg(x - r * 0.5, y + r * 0.3, z + r * 0.8, x - r * 0.1, y + r * 0.3, z + r * 1.05, "rgba(220,230,255,.85)", 0.45, { db: 2 });   // a glint on a facet
    }
    // a pick left leaning on the heap
    p.cap(hw * 0.55, -dep * 0.1, 0.5, hw * 0.3, -dep * 0.35, 10, 0.55, "#8a6a40");
    p.cap(hw * 0.3 - 3, -dep * 0.36, 10.3, hw * 0.3 + 3.4, -dep * 0.34, 9.4, 0.6, "#5a5c64", { r1: 0.15 });
  }
  OB.prop("coal", { draw: coal, box: [42, 34, 10], shadowA: 0.25 });

  // ------------------------------------------------------------------ aether vent (3 x 3 tiles)
  // A wound in the ground breathing aether: scorched rock cracked in a web of cyan light round a jagged fissure that
  // glows white-hot blue at its heart, a crust of tilted basalt slabs heaved up round it, and clusters of aether crystal,
  // cyan and violet, grown from the crust. live: the fissure pulses, light runs along the cracks, vapour rises.
  const VT = { cx: 0, cy: -48 / S };
  function vent(p, st) {
    const R = rng(23), { cx, cy } = VT, cr = OB.COURT && OB.COURT.crystal;
    p.at(cx, cy, 0, (c) => {
      const g = c.createRadialGradient(0, 0, 4, 0, 0, 48); g.addColorStop(0, "rgba(28,26,32,1)"); g.addColorStop(0.6, "rgba(44,40,44,.9)"); g.addColorStop(0.85, "rgba(60,54,50,.55)"); g.addColorStop(1, "rgba(60,54,50,0)");
      c.save(); c.scale(1, S); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 48, 0, TAU); c.fill();
      // the web of cracks, lit from within
      c.lineCap = "round";
      for (let i = 0; i < 40; i++) { const a = R() * TAU, d = 10 + R() * 34; c.fillStyle = R() < 0.5 ? "rgba(70,64,60,.6)" : "rgba(16,14,18,.5)"; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, 0.8 + R() * 1.8, 0, TAU); c.fill(); }
      for (let i = 0; i < 11; i++) { let a = i / 11 * TAU + R() * 0.4, x = Math.cos(a) * 14, y = Math.sin(a) * 14; c.beginPath(); c.moveTo(x, y); const m = 2 + (R() * 3 | 0); for (let k = 0; k < m; k++) { a += (R() - 0.5) * 0.8; x += Math.cos(a) * (5 + R() * 5); y += Math.sin(a) * (5 + R() * 5); c.lineTo(x, y); } c.strokeStyle = "rgba(8,8,12,.95)"; c.lineWidth = 2.4; c.stroke(); c.strokeStyle = "rgba(90,200,250,.75)"; c.lineWidth = 1; c.stroke(); c.strokeStyle = "rgba(220,250,255,.8)"; c.lineWidth = 0.35; c.stroke(); }
      c.restore();
    }, { db: -1e5 });
    // the fissure: a jagged slot of light
    const fp = []; for (let i = 0; i <= 8; i++) { const u = i / 8; fp.push([cx - 20 + 40 * u, cy - 3 + Math.sin(u * 9) * 1.5 - 5 * Math.sin(u * Math.PI), 0.4]); }
    for (let i = 8; i >= 0; i--) { const u = i / 8; fp.push([cx - 20 + 40 * u, cy + 3 + Math.sin(u * 7) * 1.5 + 5 * Math.sin(u * Math.PI), 0.4]); }
    p.poly(fp, "#e8fbff", { emit: true, ol: "rgba(20,40,60,.9)", lw: 0.8, frame: [[cx - 20, cy - 8, 0.4], [1, 0, 0], [0, 1, 0]], w: 40, h: 16, decor: (c, pass) => { if (pass) return; const g = c.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, "#3a90c8"); g.addColorStop(0.5, "#f0fcff"); g.addColorStop(1, "#3a90c8"); c.fillStyle = g; c.fillRect(0, 0, 40, 16); } });
    // the crust of tilted slabs heaved up round it
    const slabs = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + R() * 0.3, d = 26 + R() * 10; slabs.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, a, 5 + R() * 3.5, 2.4 + R() * 1.8, 3 + R() * 3]); }
    slabs.sort((a, b) => a[1] - b[1]);
    for (const [x, y, a, w, d, h] of slabs) { p.push(); p.tr(x, y, h * 0.6); p.rz(a + Math.PI / 2); p.rx(-0.45 - R() * 0.3); p.box(0, 0, 0, w, d, h, R() < 0.5 ? "#4a4852" : "#3e3c46", { mat: { name: "fieldstone", a: 0.4 }, bevel: true }); p.pop(); }
    // aether crystals, cyan and violet, grown from the crust
    if (cr) for (const [x, y, h, c] of [[cx - 30, cy - 12, 18, "#8ae8ff"], [cx + 27, cy - 18, 22, "#b8a0ff"], [cx + 32, cy + 12, 14, "#8ae8ff"], [cx - 25, cy + 18, 15, "#c8b0ff"], [cx + 4, cy - 30, 12, "#a8f0ff"], [cx - 6, cy + 30, 11, "#b8a0ff"]]) {
      for (let k = 0; k < 3; k++) cr(p, x + (k - 1) * 2.4, y + (k % 2) * 1.6, 0.5, h * (1 - k * 0.25) + R() * 2, 1.8 + (2 - k) * 0.4, c, { lean: (k - 1) * 0.35, a0: R() * 3, glint: k === 0 });
      if (p.light) p.light(x, y, h * 0.5, 26, c, 0.4);
    }
    // its light at dusk and night (baked with the sprite): the fissure's cold blaze over the crust and whatever stands near
    if (p.light) { p.light(cx, cy, 4, 90, "#8fd0ff", 0.85); p.light(cx, cy, 2, 30, "#f0fcff", 0.6, { glow: false }); }
  }
  // (baked by the view into 24 frames of a loop with the sprite under them, the glows (layer "add") added onto it and
  // the vapour (layer "over") over it; so everything here repeats every VENT_P seconds)
  const VENT_P = 3.5, VW = TAU / VENT_P;
  function ventLive(p, st) {
    const t = st.t, { cx, cy } = VT, pu = 0.55 + 0.45 * Math.sin(t * VW);
    p.sort = false;
    if (st.layer !== "over") {
      p.glow(cx, cy, 1, 30, "#8fd0ff", 0.3 + 0.2 * pu);
      p.glow(cx, cy, 2, 12, "#f0fcff", 0.4 + 0.3 * pu);
      for (const [x, y] of [[cx - 30, cy - 12], [cx + 27, cy - 18], [cx + 32, cy + 12], [cx - 25, cy + 18]]) p.glow(x, y, 8, 7, "#a8e0ff", 0.25 + 0.15 * Math.sin(t * VW * 2 + x));
    }
    if (st.layer !== "add") p.puffs(cx, cy, 2, t * VW, 5, { rise: 46, size: 5, rate: 1 / TAU, drift: 6 });
  }
  OB.prop("vent", { draw: vent, live: ventLive, liveBake: { n: 24, period: VENT_P }, box: [64, 124, 14], shadowA: 0.2 });
})();
