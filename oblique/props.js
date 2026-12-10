// Brass & Aether, oblique view: props, the things that are neither units nor buildings: trees (drawn into the
// terrain by R.terrain and again over whatever stands behind them), coal seams and aether vents. One OB.prop(kind,
// def) each: draw(p, st) with the origin at the prop's ground point (a tree's foot; a resource's front edge, centred),
// x east, y south (real px), z up; st.v: the variant. box: [half width, height above, depth below] of its sprite
// (map px at zoom 1). Trees: st.v = "species:variant" (species as in render.js CROWN, 0..12).
"use strict";
(() => {
  const { TAU, rng, foliage, PAL, S } = OB;

  // five tones per species from shadow to sunlit, after render.js's CROWN palettes
  const SPEC = [
    ["#0e240c", "#1e3c18", "#2c5c26", "#467a36", "#5f9a44"], ["#1a3410", "#2e5420", "#4d7634", "#72984e", "#94ba68"],
    ["#1c280c", "#34441a", "#4c6024", "#6c7e36", "#8c9e4a"], ["#553a12", "#8a6420", "#b8962e", "#d4b04a", "#e8cc66"],
    ["#10241a", "#1c3626", "#2a4a34", "#446a48", "#5e8a5c"], ["#0e221e", "#18322c", "#24403a", "#3c6054", "#55806e"],
    ["#10241a", "#1c3626", "#2a4a3a", "#46705a", "#5e8a6c"], ["#2e2a28", "#4e4a46", "#6e6a66", "#9a9894", "#c8c6c4"],
    ["#0a0706", "#16100e", "#241e1c", "#3a302c", "#4e4440"], ["#2a0c0c", "#4a1c1c", "#6a2a2a", "#904038", "#b85a48"],
    ["#553342", "#875e6e", "#b9879a", "#d4aab8", "#ecccd8"], ["#16300e", "#2a4c1c", "#3e6a2a", "#64903c", "#8ab24e"],
    ["#2c2c14", "#4a4a26", "#6a6a3a", "#86844c", "#a4a060"],
  ];
  const CONIFER = (sp) => sp === 4 || sp === 5 || sp === 6, BRANCHY = (sp) => sp === 7 || sp === 8;
  function tree(p, st) {
    const [sp, v] = String(st.v).split(":").map(Number), R = rng(sp * 31 + v * 7 + 3), pal = SPEC[sp] || SPEC[0];
    const bark = sp === 8 ? "#1c1614" : sp === 7 ? "#5a524c" : PAL.bark;
    if (CONIFER(sp)) {
      p.cap(0, 0, 0, 0, 0, 8, 1.8, bark, { r1: 1.3 });
      for (let i = 0; i < 4; i++) p.cone(0, 0, 5 + i * 6, 17 + i * 6, 10.5 - i * 2.2, pal[1 + Math.min(3, i)], { ol: "rgba(16,30,14,.8)", mat: { name: "leaf", a: 0.35 } });
      if (sp === 6) for (let i = 0; i < 4; i++) p.cone(0, 0.6, 9 + i * 6, 17 + i * 6, 7 - i * 1.6, "#f4f8ff", { ol: false, db: 1 });   // snow
      return;
    }
    if (BRANCHY(sp)) {
      p.cap(0, 0, 0, 0.4, 0.3, 24, 2.4, bark, { r1: 1.2, mat: { name: "bark", a: 0.6 } });
      for (let i = 0; i < 6; i++) {
        const a = R() * TAU, z = 10 + R() * 12, l = 7 + R() * 6;
        p.chain([[0, 0, z], [Math.cos(a) * l * 0.6, Math.sin(a) * l * 0.6, z + l * 0.5], [Math.cos(a) * l, Math.sin(a) * l, z + l * 0.9]], 1.1, 0.3, bark);
      }
      return;
    }
    if (sp === 11) {                                                                // palm: a curved trunk and a star of fronds
      const lean = (R() - 0.5) * 6;
      p.chain([[0, 0, 0], [lean * 0.4, 0, 12], [lean, 0, 26]], 1.8, 1.2, "#7a6040", { mat: { name: "bark", a: 0.5 } });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + R() * 0.3; p.chain([[lean, 0, 26], [lean + Math.cos(a) * 7, Math.sin(a) * 7, 28], [lean + Math.cos(a) * 13, Math.sin(a) * 13, 22]], 1.6, 0.3, pal[2 + (i % 2)], { ol: "rgba(16,30,14,.6)" }); }
      return;
    }
    // broadleaf: a trunk forking into boughs under a crown of leaf masses
    const tall = sp === 12 ? 0.7 : 1;
    p.cap(0, 0, 0, 0.5, 0.3, 16 * tall, 2.6, bark, { r1: 1.7, mat: { name: "bark", a: 0.6 } });
    for (const sd of [-1, 1]) p.cap(0, 0, 1, sd * 4, 1.2, -0.2, 1.2, bark, { r1: 0.4 });
    const blobs = [];
    for (let i = 0; i < 6; i++) {
      const a = R() * TAU, d = i === 0 ? 0 : 4 + R() * 5;
      blobs.push([Math.cos(a) * d, Math.sin(a) * d * 0.8, (19 + R() * 6 + (i === 0 ? 4 : 0)) * tall, 6.5 + R() * 3]);
    }
    blobs.sort((a, b) => (a[1] * OB.C + a[2] * S) - (b[1] * OB.C + b[2] * S));
    for (const [x, y, z, r] of blobs) foliage(p, x, y, z, r, pal, sp * 97 + v * 13 + (x * 7 | 0), sp === 10 ? { flowers: ["#fff0f4", "#f4c8d8"] } : null);
  }
  OB.prop("tree", { draw: tree, box: [24, 48, 12], shadowA: 0.3 });

  // ------------------------------------------------------------------ coal seam (2 x 1 tiles)
  // black ore heaped in an outcrop of cracked rock, glinting; v: how much is left (1..3)
  function coal(p, st) {
    const n = +st.v || 3, R = rng(17), hw = 30, dep = 32 / S;
    for (let i = 0; i < 5; i++) p.ell(-hw + 8 + i * 13, -dep * 0.6 + (i % 2) * 6, 3, 7, 6, 5 + n, i % 2 ? "#7a7064" : "#8a8070", { mat: { name: "fieldstone", a: 0.6 } });
    const k = 6 + n * 5;
    const lumps = [];
    for (let i = 0; i < k; i++) lumps.push([(R() - 0.5) * hw * 1.7, -dep * (0.15 + R() * 0.6), 1 + R() * (2 + n * 2), 2 + R() * 2.6]);
    lumps.sort((a, b) => (a[1] * OB.C + a[2] * S) - (b[1] * OB.C + b[2] * S));
    for (const [x, y, z, r] of lumps) p.ell(x, y, z, r * 1.2, r, r * 0.9, "#24222a", { spec: true, mat: { name: "iron", a: 0.3 } });
  }
  OB.prop("coal", { draw: coal, box: [40, 30, 8], shadowA: 0.25 });

  // ------------------------------------------------------------------ aether vent (3 x 3 tiles)
  // a ring of pale stones round a fissure that breathes blue light and mist
  function vent(p, st) {
    const R = rng(23), cx = 0, cy = -48 / S, r = 30;
    p.ell(cx, cy, 0.2, r + 4, (r + 4) / S * 0.75, 0.5, "#4a4a52", { flat: "#3a3c44", ol: false });
    p.ell(cx, cy, 0.4, r * 0.62, r * 0.45 / S, 0.6, "#2a3a4a", { emit: true });
    p.glow(cx, cy, 1, r * 0.8, "#8fd0ff", 0.55);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + R() * 0.2; p.ell(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.75 / S, 3, 4.5 + R() * 2, 3.5, 4 + R() * 3, i % 3 ? "#b8b4a8" : "#9a968c", { mat: { name: "fieldstone", a: 0.7 } }); }
    for (let i = 0; i < 5; i++) p.cap(cx + (R() - 0.5) * 20, cy + (R() - 0.5) * 18, 1, cx + (R() - 0.5) * 20, cy + (R() - 0.5) * 18, 8 + R() * 8, 1.2 + R(), "#9cdcff", { emit: true, ol: false, r1: 0.2 });
  }
  OB.prop("vent", { draw: vent, box: [56, 40, 10], shadowA: 0.2 });
})();
