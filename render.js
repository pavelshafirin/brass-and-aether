// Procedural steampunk art: terrain, units, buildings, resources, icons.
"use strict";
const R = (() => {
  const TAU = Math.PI * 2;
  const C = {
    brass: "#c39a45", brassDark: "#7d5f24", brassLight: "#ecd08a",
    copper: "#b86a3c", copperDark: "#6e3a1d", iron: "#55565c", ironDark: "#2e2f34", ironLight: "#8d8f96",
    wood: "#6e4c2c", woodLight: "#9a7146", brick: "#8a3f2c", brickDark: "#5b2619", slate: "#3f4652", slateLight: "#5a6372",
    skin: "#e2b58b", coat: "#d8d0bb", aether: "#5ff3e0", coal: "#1b1a1c",
  };

  // ---------- helpers
  function circle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 1; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function ellipse(ctx, x, y, rx, ry, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 1; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function rrect(ctx, x, y, w, h, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw || 1; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function line(ctx, x1, y1, x2, y2, col, lw, cap) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = col; ctx.lineWidth = lw || 1; ctx.lineCap = cap || "round"; ctx.stroke();
  }
  function rivets(ctx, pts, col) {
    ctx.fillStyle = col || C.brassLight;
    for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, 0.9, 0, TAU); ctx.fill(); }
  }
  // The light comes from the top-left of the screen. Units are drawn rotated to their facing, so unit() turns that
  // direction into the unit's own frame (LX, LY) and the highlights of metal() / org() stay top-left whichever way
  // the unit faces; buildings and icons are drawn unrotated and get the plain top-left.
  // The facing is rounded to 1/24 of a turn (LQ) so the gradients below can be cached: a gradient is defined in
  // the drawing's own frame, so the same one serves every unit of a kind and colour facing about the same way, and
  // the units of a big battle stop making a thousand new gradients each frame.
  let LX = -0.35, LY = -0.35, LQ = 0;
  function lightFrom(ctx) {
    const m = ctx.getTransform();
    LQ = Math.round(Math.atan2(m.b, m.a) / TAU * 24) & 23;
    const a = LQ / 24 * TAU, c = Math.cos(a), s = Math.sin(a);
    LX = -0.35 * c - 0.35 * s; LY = 0.35 * s - 0.35 * c;
  }
  const gradCache = new WeakMap();
  function cachedGrad(ctx, key, make) {
    let m = gradCache.get(ctx);
    if (!m) { m = new Map(); gradCache.set(ctx, m); }
    let g = m.get(key);
    if (!g) { if (m.size > 6000) m.clear(); g = make(); m.set(key, g); }
    return g;
  }
  const q2 = (v) => Math.round(v * 2) / 2;            // positions to half a pixel (animated parts move a little)
  function metal(ctx, x, y, r, base, light, dark) {
    x = q2(x); y = q2(y);
    return cachedGrad(ctx, "m" + x + "," + y + "," + r + base + light + dark + LQ, () => {
      const g = ctx.createRadialGradient(x + r * LX, y + r * LY, r * 0.1, x, y, r);
      g.addColorStop(0, light); g.addColorStop(0.6, base); g.addColorStop(1, dark);
      return g;
    });
  }
  function gear(ctx, x, y, r, teeth, rot, fill, hub) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a0 = (i / (teeth * 2)) * TAU, a1 = ((i + 1) / (teeth * 2)) * TAU;
      const rr = i % 2 ? r * 0.78 : r;
      ctx.arc(0, 0, rr, a0, a1);
    }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 1; ctx.stroke();
    circle(ctx, 0, 0, r * 0.45, hub || "rgba(0,0,0,.35)");
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      line(ctx, Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, fill, r * 0.14);
    }
    circle(ctx, 0, 0, r * 0.16, C.ironDark);
    ctx.restore();
  }
  function rgbOf(c) {
    if (c[0] === "#") { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    return c.slice(c.indexOf("(") + 1, c.indexOf(")")).split(",").slice(0, 3).map(Number);
  }
  function mix(a, b, k) {                    // blend colour a toward b by k
    const A = rgbOf(a), B = rgbOf(b);
    return "rgb(" + A.map((v, i) => (v + (B[i] - v) * k) | 0).join(",") + ")";
  }
  function alpha(c, a) { const A = rgbOf(c); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; }
  // soft organic shading (hide, bark, cloth) lit from the top-left, like metal() for machines
  function org(ctx, x, y, r, base) {
    x = q2(x); y = q2(y);
    return cachedGrad(ctx, "o" + x + "," + y + "," + r + base + LQ, () => {
      const g = ctx.createRadialGradient(x + r * LX, y + r * LY * 1.15, r * 0.08, x, y, r * 1.05);
      g.addColorStop(0, shade(base, 0.22)); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, -0.45));
      return g;
    });
  }
  function shade(hex, f) {
    let [r, g, b] = rgbOf(hex);
    if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
  }

  // ---------- noise
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177; h = h ^ (h >>> 16);
    return ((h >>> 0) % 100000) / 100000;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15; }

  // ---------- terrain
  // ter codes: 0 ground, 1 rock, 2 water, 3 cliff, 4 ramp, 5 forest.  lev: height level 0..2 per tile
  // Map themes (the server names one per map). Each gives, per height (0 low .. 2 high): the ground (`biome`: a base
  // colour, how far its tone drifts, a second and third ground type that come in patches, bare earth), the scree
  // colour by cliffs and rock, cliff faces [rim, foot], rock, the woods' floor, banks; then what water is (water /
  // ice / lava) with its shallow and deep colours, the trees, the bridge style and the small ground detail.
  //   temperate: marshy lowland, golden grassland, dusty highland; lakes; broadleaf, willow, blossom, oak, pine
  //   autumn:    olive lowland, amber grassland, grey highland under turning oaks, crimson ashwood and bare trees
  //   snow:      drifts over frozen ground, ice where the lakes were, blue-grey rock with snowy rims, snow-laden pines
  //   desert:    pale dunes, red clay and dark red rock; turquoise oases; palms and thorn scrub
  //   volcanic:  ash plains, cinder fields and black basalt; lava where the lakes were (with a glow layer the game
  //              pulses), basalt columns, charred trees and crimson ashwood
  // trees(L, u): the crown species for a tree at height L (u: a random 0..1); see CROWN for the species numbers
  // tuft: [dark, light] blade colours per height for the grass detail
  const THEMES = {
    temperate: {
      biome: [
        { base: [64, 100, 56], var: [14, 16, 9], alt: [50, 86, 52], alt2: [90, 116, 62], dirt: [94, 84, 54] },
        { base: [136, 124, 68], var: [18, 15, 8], alt: [158, 140, 82], alt2: [114, 118, 62], dirt: [146, 116, 76] },
        { base: [140, 126, 104], var: [16, 14, 11], alt: [122, 114, 100], alt2: [130, 126, 90], dirt: [112, 98, 82] },
      ],
      ramp: [150, 126, 86], rut: "rgba(60,44,22,.3)",
      face: [null, [[166, 136, 94], [62, 48, 32]], [[150, 141, 126], [52, 48, 44]]],
      rock: [[104, 104, 90], [122, 112, 96], [130, 120, 106]],
      under: [[26, 44, 24], [40, 40, 20], [22, 34, 28]],
      scree: [[84, 80, 56], [134, 110, 74], [110, 100, 88]],
      water: "water", bank: [[78, 68, 40], [166, 144, 96], [128, 118, 102]],
      shallow: [[98, 136, 98], [108, 150, 138], [116, 152, 156]], deep: [[26, 66, 70], [28, 72, 94], [32, 70, 96]],
      trees: (L, u) => L === 0 ? (u < 0.6 ? 0 : u < 0.94 ? 1 : 10) : L === 1 ? (u < 0.78 ? 2 : u < 0.95 ? 3 : 10) : (u < 0.7 ? 4 : 5),
      tuft: [["rgba(28,62,26,.75)", "rgba(100,144,64,.6)"], ["rgba(116,98,44,.7)", "rgba(208,188,106,.6)"], ["rgba(84,84,50,.6)", "rgba(160,156,104,.5)"]],
      bridge: "wood", detail: "grass",
    },
    autumn: {
      biome: [
        { base: [100, 98, 54], var: [14, 13, 8], alt: [84, 90, 52], alt2: [126, 108, 56], dirt: [98, 76, 50] },
        { base: [152, 114, 62], var: [18, 13, 8], alt: [172, 130, 68], alt2: [130, 106, 60], dirt: [140, 100, 70] },
        { base: [132, 120, 106], var: [16, 14, 11], alt: [118, 108, 98], alt2: [142, 118, 86], dirt: [108, 92, 80] },
      ],
      ramp: [156, 124, 84], rut: "rgba(60,40,20,.3)",
      face: [null, [[152, 120, 88], [56, 42, 30]], [[146, 136, 124], [50, 46, 44]]],
      rock: [[108, 102, 92], [120, 110, 98], [128, 120, 110]],
      under: [[46, 36, 20], [58, 40, 20], [30, 32, 26]],
      scree: [[98, 84, 58], [134, 102, 70], [110, 100, 90]],
      water: "water", bank: [[84, 70, 44], [150, 124, 84], [124, 114, 100]],
      shallow: [[96, 124, 104], [104, 134, 128], [112, 140, 146]], deep: [[30, 58, 66], [30, 62, 84], [32, 62, 88]],
      trees: (L, u) => L === 0 ? (u < 0.5 ? 3 : u < 0.74 ? 9 : u < 0.9 ? 0 : 7) : L === 1 ? (u < 0.55 ? 3 : u < 0.86 ? 9 : 7) : (u < 0.6 ? 4 : u < 0.85 ? 3 : 7),
      tuft: [["rgba(74,70,30,.7)", "rgba(172,152,72,.6)"], ["rgba(120,80,36,.7)", "rgba(216,172,92,.6)"], ["rgba(84,84,50,.6)", "rgba(160,156,104,.5)"]],
      bridge: "wood", detail: "grass", leafy: true,
    },
    snow: {
      biome: [
        { base: [206, 216, 227], var: [9, 9, 7], alt: [224, 231, 239], alt2: [188, 202, 219], dirt: [176, 182, 190] },
        { base: [221, 228, 236], var: [8, 8, 6], alt: [236, 241, 246], alt2: [203, 215, 229], dirt: [188, 192, 198] },
        { base: [196, 208, 225], var: [10, 10, 8], alt: [216, 226, 238], alt2: [170, 190, 215], dirt: [134, 142, 158] },
      ],
      ramp: [182, 190, 202], rut: "rgba(84,100,134,.32)", rampLine: "rgba(255,255,255,.5)", rampLo: "rgba(40,60,100,.16)", rampHi: "rgba(255,255,255,.3)",
      face: [null, [[168, 178, 194], [62, 68, 84]], [[182, 192, 208], [56, 62, 78]]],
      rock: [[134, 142, 156], [146, 154, 166], [156, 164, 178]],
      under: [[150, 166, 182], [160, 174, 190], [146, 160, 180]],
      scree: [[172, 184, 202], [184, 194, 210], [164, 176, 198]],
      water: "ice", bank: [[226, 234, 242], [232, 238, 244], [220, 230, 242]],
      shallow: [[208, 232, 240], [212, 234, 242], [204, 228, 240]], deep: [[112, 162, 196], [118, 166, 200], [104, 152, 192]],
      trees: (L, u) => L === 0 ? (u < 0.6 ? 6 : u < 0.85 ? 7 : 5) : L === 1 ? (u < 0.75 ? 6 : 7) : (u < 0.9 ? 6 : 5),
      bridge: "stone", snowy: true, detail: "snow", dirtK: 0.4,
    },
    desert: {
      biome: [
        { base: [200, 166, 114], var: [12, 12, 9], alt: [214, 182, 128], alt2: [184, 148, 102], dirt: [166, 126, 90] },
        { base: [188, 132, 88], var: [14, 11, 8], alt: [202, 148, 100], alt2: [170, 116, 80], dirt: [152, 104, 74] },
        { base: [158, 108, 80], var: [14, 10, 8], alt: [174, 122, 88], alt2: [140, 96, 74], dirt: [124, 90, 70] },
      ],
      ramp: [208, 172, 124], rut: "rgba(110,66,36,.3)",
      face: [null, [[210, 152, 102], [96, 52, 36]], [[186, 122, 86], [78, 42, 32]]],
      rock: [[168, 126, 92], [158, 110, 80], [140, 96, 74]],
      under: [[150, 124, 80], [150, 108, 72], [124, 88, 66]],
      scree: [[176, 140, 100], [160, 112, 78], [132, 90, 68]],
      water: "water", bank: [[216, 190, 138], [206, 164, 116], [178, 130, 98]],
      shallow: [[108, 190, 180], [100, 182, 176], [94, 172, 170]], deep: [[20, 108, 124], [22, 102, 124], [24, 94, 118]],
      trees: (L, u) => L === 0 ? (u < 0.6 ? 11 : 12) : L === 1 ? (u < 0.25 ? 11 : u < 0.85 ? 12 : 7) : (u < 0.7 ? 12 : 7),
      tuft: [["rgba(128,112,58,.7)", "rgba(222,204,130,.6)"], ["rgba(120,86,48,.7)", "rgba(214,176,112,.6)"], ["rgba(104,74,50,.6)", "rgba(190,150,110,.5)"]],
      bridge: "stone", detail: "sand",
    },
    volcanic: {
      biome: [
        { base: [68, 60, 56], var: [10, 8, 7], alt: [54, 48, 48], alt2: [84, 73, 65], dirt: [98, 60, 46] },
        { base: [86, 76, 68], var: [11, 9, 8], alt: [72, 64, 60], alt2: [104, 92, 80], dirt: [116, 74, 52] },
        { base: [56, 52, 58], var: [9, 8, 9], alt: [45, 42, 50], alt2: [74, 70, 76], dirt: [96, 90, 62] },
      ],
      ramp: [100, 88, 80], rut: "rgba(14,10,8,.4)", rampLine: "rgba(255,220,190,.12)",
      face: [null, [[104, 92, 86], [30, 24, 24]], [[88, 82, 86], [22, 20, 24]]],
      rock: [[62, 56, 56], [70, 62, 60], [58, 54, 60]],
      under: [[30, 24, 22], [36, 28, 24], [26, 22, 24]],
      scree: [[46, 40, 40], [60, 50, 46], [40, 38, 46]],
      water: "lava", bank: [[34, 26, 24], [40, 30, 26], [32, 26, 28]],
      trees: (L, u) => L === 0 ? (u < 0.45 ? 8 : 9) : L === 1 ? (u < 0.6 ? 8 : 9) : (u < 0.85 ? 8 : 9),
      bridge: "iron", glow: true, detail: "ash",
    },
  };
  // a repeating square of fine speckle laid over the ground colour, one per kind of ground: dark and light flecks,
  // short blades for grass, wind streaks for snow, pits for ash, ripples for sand. It wraps, so no seams show.
  const grains = {};
  function grainTile(TH) {
    const kind = TH.detail || "grass";
    if (grains[kind]) return grains[kind];
    const S = 256, cv = document.createElement("canvas"); cv.width = cv.height = S;
    const c = cv.getContext("2d");
    let s0 = 24601; const r = () => (s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296;
    // every mark is drawn four times (shifted by the square's size), so one that runs off an edge comes back on the other
    const wrap = (fn) => { for (const ox of [0, -S]) for (const oy of [0, -S]) { c.setTransform(1, 0, 0, 1, ox, oy); fn(); } };
    const fleck = (n, rgb, a0, a1, r0, r1) => { for (let i = 0; i < n; i++) { const x = 6 + r() * S, y = 6 + r() * S, rad = r0 + r() * (r1 - r0); c.fillStyle = `rgba(${rgb},${(a0 + r() * (a1 - a0)).toFixed(3)})`; wrap(() => { c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); }); } };
    const dash = (n, rgb, a, dx, dy0, dy1, lw) => { c.lineWidth = lw; c.lineCap = "round"; for (let i = 0; i < n; i++) { const x = 6 + r() * S, y = 6 + r() * S, ex = x + (r() - 0.5) * dx, ey = y + dy0 + r() * (dy1 - dy0); c.strokeStyle = `rgba(${rgb},${a})`; wrap(() => { c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); }); } };
    if (kind === "snow") {
      fleck(900, "104,136,190", 0.03, 0.08, 0.6, 1.7); fleck(520, "255,255,255", 0.2, 0.42, 0.5, 1.1);
      for (let i = 0; i < 130; i++) { const x = 8 + r() * S, y = 8 + r() * S, l = 3 + r() * 5; c.fillStyle = "rgba(130,158,204,.08)"; wrap(() => { c.beginPath(); c.ellipse(x, y, l, 0.8, -0.35, 0, TAU); c.fill(); }); }
    } else if (kind === "ash") {
      fleck(1500, "8,6,6", 0.07, 0.17, 0.5, 1.4); fleck(700, "206,194,184", 0.03, 0.08, 0.5, 1.2);
      for (let i = 0; i < 160; i++) { const x = 8 + r() * S, y = 8 + r() * S, rad = 1 + r() * 1.4; wrap(() => { c.fillStyle = "rgba(6,4,4,.22)"; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); c.strokeStyle = "rgba(220,206,196,.1)"; c.lineWidth = 0.7; c.beginPath(); c.arc(x, y, rad + 0.5, 0.3, 1.9); c.stroke(); }); }
    } else if (kind === "sand") {
      fleck(1300, "96,54,22", 0.04, 0.1, 0.5, 1.3); fleck(900, "255,242,206", 0.05, 0.12, 0.5, 1.2);
      for (let i = 0; i < 150; i++) { const x = 10 + r() * S, y = 10 + r() * S, l = 4 + r() * 6; c.strokeStyle = "rgba(120,76,36,.08)"; c.lineWidth = 0.9; wrap(() => { c.beginPath(); c.moveTo(x - l, y + 1); c.quadraticCurveTo(x, y - 1.5, x + l, y + 0.5); c.stroke(); }); }
    } else {
      fleck(1400, "10,28,8", 0.05, 0.12, 0.5, 1.3); fleck(800, "236,240,170", 0.04, 0.09, 0.5, 1.2);
      dash(520, "14,38,10", 0.16, 2.6, -2.5, -4.8, 1); dash(320, "214,232,150", 0.12, 2.6, -2.5, -4.4, 0.9);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    return (grains[kind] = cv);
  }
  // Smooth shapes: a tile mask becomes a field sampled TQ times per tile (smoothstep-blended tile centres plus a little
  // noise where it crosses over), then marching squares give a crisp contoured outline (one Path2D, filled in one go so
  // the cells never seam) and the edge segments [x1,y1,x2,y2,nx,ny] (n = outward normal) for rims, foam and scree.
  // Colour that varies smoothly (depth, rock relief, cliff shading) is painted per field node into a small image and
  // filled through the outline as a pattern scaled up with smoothing: crisp edges, smooth insides, no per-pixel work.
  const TQ = 4;
  function tfield(w, h, memb, amp, sc, ns) {
    const nw = w * TQ + 1, nh = h * TQ + 1, f = new Float32Array(nw * nh);
    const M = (x, y) => memb[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)], H = TQ / 2;
    // walk the squares between neighbouring tile centres; empty ones are skipped whole
    for (let ty = -1; ty < h; ty++) for (let tx = -1; tx < w; tx++) {
      const a = M(tx, ty), b = M(tx + 1, ty), c = M(tx, ty + 1), d = M(tx + 1, ty + 1);
      if (a + b + c + d === 0) continue;
      const i0 = Math.max(0, tx * TQ + H), i1 = Math.min(nw, tx * TQ + H + TQ), j0 = Math.max(0, ty * TQ + H), j1 = Math.min(nh, ty * TQ + H + TQ);
      for (let j = j0; j < j1; j++) {
        let fy = j / TQ - 0.5 - ty; fy = fy * fy * (3 - 2 * fy);
        for (let i = i0; i < i1; i++) {
          let fx = i / TQ - 0.5 - tx; fx = fx * fx * (3 - 2 * fx);
          f[j * nw + i] = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
        }
      }
    }
    // a half-tile box blur rounds off the tile staircase, then noise roughens the crossing zone
    const R = 2, n = 2 * R + 1, line = new Float32Array(Math.max(nw, nh)), out = new Float32Array(Math.max(nw, nh));
    const pass = (len, cnt, st, step) => {
      for (let c = 0; c < cnt; c++) {
        const o = c * st; let any = 0;
        for (let i = 0; i < len; i++) { line[i] = f[o + i * step]; any += line[i]; }
        if (!any || any === len) continue;
        let acc = 0;
        for (let i = -R; i <= R; i++) acc += line[i < 0 ? 0 : i >= len ? len - 1 : i];
        for (let i = 0; i < len; i++) { out[i] = acc / n; const a = i + R + 1, b = i - R; acc += line[a >= len ? len - 1 : a] - line[b < 0 ? 0 : b]; }
        for (let i = 0; i < len; i++) f[o + i * step] = out[i];
      }
    };
    pass(nw, nh, nw, 1); pass(nh, nw, 1, nw);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      const k = j * nw + i, v = f[k];
      if (v > 0.01 && v < 0.99) f[k] = v + (fbm((i / TQ - 0.5) * sc, (j / TQ - 0.5) * sc, ns) - 0.5) * amp;
    }
    return f;
  }
  // marching squares: crossings sit on grid edges; each boundary cell links the edge where the outline leaves an inside
  // corner to the next one (clockwise), so the links chain into closed loops (one lineTo per cell). Off-grid nodes
  // count as outside, so shapes touching the map edge still close (just beyond it).
  let tbuf = null;
  function tcontour(f, nw, nh, s, thr, segs, noPath) {
    const P2 = nw + 2, EN = 2 * P2 * (nh + 2);
    if (!noPath && (!tbuf || tbuf.n.length < EN)) tbuf = { n: new Int32Array(EN).fill(-1), x: new Float32Array(EN), y: new Float32Array(EN) };
    const nxt = noPath ? null : tbuf.n, ptx = noPath ? null : tbuf.x, pty = noPath ? null : tbuf.y, starts = [];
    const V = [0, 0, 0, 0], X = [0, 1, 1, 0], Y = [0, 0, 1, 1], EI = [0, 0, 0, 0], cx = [], cy = [], ce = [], co = [], out = thr - 1;
    for (let j = -1; j < nh; j++) for (let i = -1; i < nw; i++) {
      if (i >= 0 && j >= 0 && i < nw - 1 && j < nh - 1) {
        const k = j * nw + i; V[0] = f[k]; V[1] = f[k + 1]; V[2] = f[k + nw + 1]; V[3] = f[k + nw];
      } else {
        const g = (x, y) => (x < 0 || y < 0 || x >= nw || y >= nh) ? out : f[y * nw + x];
        V[0] = g(i, j); V[1] = g(i + 1, j); V[2] = g(i + 1, j + 1); V[3] = g(i, j + 1);
      }
      const n = (V[0] >= thr) + (V[1] >= thr) + (V[2] >= thr) + (V[3] >= thr);
      if (!n || n === 4) continue;
      const e0 = ((j + 1) * P2 + i + 1) << 1;
      EI[0] = e0; EI[1] = e0 + 2 + 1; EI[2] = e0 + 2 * P2; EI[3] = e0 + 1;      // top, right, bottom, left edges
      cx.length = cy.length = ce.length = co.length = 0;
      for (let m = 0; m < 4; m++) {
        const m2 = (m + 1) & 3, inA = V[m] >= thr;
        if (inA === (V[m2] >= thr)) continue;
        const t = (thr - V[m]) / (V[m2] - V[m]);
        const px = (i + X[m] + (X[m2] - X[m]) * t) * s, py = (j + Y[m] + (Y[m2] - Y[m]) * t) * s;
        cx.push(px); cy.push(py); ce.push(EI[m]); co.push(inA);
        if (ptx) { ptx[EI[m]] = px; pty[EI[m]] = py; }
      }
      const edge = i < 0 || j < 0 || i >= nw - 1 || j >= nh - 1;
      let gx = V[1] + V[2] - V[0] - V[3], gy = V[3] + V[2] - V[0] - V[1]; const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      for (let e = 0; e < co.length; e++) if (co[e]) {
        const e2 = (e + 1) % co.length;
        if (nxt) { nxt[ce[e]] = ce[e2]; starts.push(ce[e]); }
        if (segs && !edge) segs.push(cx[e], cy[e], cx[e2], cy[e2], -gx, -gy);
      }
    }
    if (noPath) return null;
    const p = new Path2D();
    for (const a of starts) {
      if (nxt[a] < 0) continue;
      p.moveTo(ptx[a], pty[a]);
      let e = nxt[a]; nxt[a] = -1;
      while (e >= 0 && e !== a) { p.lineTo(ptx[e], pty[e]); const n2 = nxt[e]; nxt[e] = -1; e = n2; }
      p.closePath();
    }
    return p;
  }
  // chamfer distance (in nodes) from each inside node to the nearest outside one
  function tdist(f, nw, nh, thr) {
    const d = new Float32Array(nw * nh), D = 1.414;
    for (let k = 0; k < d.length; k++) d[k] = f[k] >= thr ? 1e6 : 0;
    for (let j = 1; j < nh; j++) for (let i = 1; i < nw - 1; i++) { const k = j * nw + i; if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - nw] + 1, d[k - nw - 1] + D, d[k - nw + 1] + D); }
    for (let j = nh - 2; j >= 0; j--) for (let i = nw - 2; i > 0; i--) { const k = j * nw + i; if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + nw] + 1, d[k + nw + 1] + D, d[k + nw - 1] + D); }
    return d;
  }
  // tree crowns, seen from above and lit from the top-left: a few variants per species, drawn once and stamped
  // species: 0 lush broadleaf, 1 willow (lowland); 2 oak, 3 autumn oak (grassland); 4 pine, 5 spruce (highland)
  const CROWN = [
    [["#2c5c26", "#5f9a44", "#0e240c"], ["#336224", "#6aa04a", "#10260c"], ["#285428", "#58904c", "#0c220e"]],
    [["#4d7634", "#94ba68", "#1a3410"], ["#567c36", "#9cc06e", "#1c3610"]],
    [["#4c6024", "#8c9e4a", "#1c280c"], ["#56682a", "#98a652", "#202c0e"], ["#425a22", "#7e9644", "#18260c"]],
    [["#b8962e", "#e8cc66", "#553a12"], ["#b8702a", "#e8a858", "#5a2e10"], ["#a49a30", "#dcd068", "#4a4414"]],
    [["#2a4a34", "#5e8a5c", "#10241a"], ["#2e5032", "#669462", "#122a18"]],
    [["#24403a", "#55806e", "#0e221e"], ["#2a4640", "#5c8a78", "#102620"]],
    // 6 snow-laden pine, 7 bare winter tree (branches), 8 charred dead tree (branches), 9 crimson ashwood, 10 blossom
    [["#2a4a3a", "#5e8a6c", "#10241a"], ["#2c4c40", "#628e74", "#122a1e"], ["#264436", "#58846a", "#0e2218"]],
    [["#6e6a66", "#c8c6c4", "#2e2a28"], ["#7a726a", "#d0ccc6", "#322c26"]],
    [["#241e1c", "#4e4440", "#0a0706"], ["#2a2220", "#584a44", "#0c0807"]],
    [["#6a2a2a", "#b85a48", "#2a0c0c"], ["#5a2a3a", "#a04e64", "#220c14"], ["#7a3a24", "#c87a4a", "#2e140a"]],
    [["#b9879a", "#ecccd8", "#553342"], ["#c292a4", "#f0d6de", "#5a3644"], ["#cda2b0", "#f4e0e6", "#603a48"]],
    // 11 palm (a star of fronds), 12 thorn scrub (dry, olive)
    [["#3e6a2a", "#8ab24e", "#16300e"], ["#466e26", "#94b852", "#1a340e"], ["#4a6a30", "#8cae5a", "#1a2e10"]],
    [["#6a6a3a", "#a4a060", "#2c2c14"], ["#7a6c3c", "#b0a064", "#32280f"], ["#5e6238", "#98985a", "#262812"]],
  ];
  const CONIFER = (sp) => sp === 4 || sp === 5 || sp === 6, BRANCHY = (sp) => sp === 7 || sp === 8;
  const CR = 16, CS = 48, CO = 21;                       // crown sprite radius, canvas size, crown centre (room for its shadow)
  let crowns = null;
  function crownSprites() {
    if (crowns) return crowns;
    let s0 = 97531; const r = () => (s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296;
    crowns = CROWN.map((pals, sp) => {
      const out = [];
      for (let v = 0; v < 6; v++) {
        const [b0, lt, dk] = pals[v % pals.length], base = mix(b0, dk, (v % 3) * 0.12);
        const cv = document.createElement("canvas"); cv.width = cv.height = CS;
        const c = cv.getContext("2d"), o = CO;
        if (BRANCHY(sp)) {                                 // leafless: a trunk seen from above with forking boughs
          const bough = (x, y, a, len, wd, depth) => {
            const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
            c.strokeStyle = depth === 0 ? dk : mix(dk, base, Math.min(1, depth * 0.4)); c.lineWidth = wd; c.lineCap = "round";
            c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
            if (sp === 7 && depth > 0) { c.strokeStyle = alpha("#ffffff", 0.75); c.lineWidth = wd * 0.5; c.beginPath(); c.moveTo(x - 0.4, y - 0.6); c.lineTo(x2 - 0.4, y2 - 0.6); c.stroke(); }
            if (depth < 3 && len > 3) for (let q = 0; q < 2; q++) bough(x2, y2, a + (q ? 1 : -1) * (0.35 + r() * 0.4), len * (0.55 + r() * 0.15), wd * 0.6, depth + 1);
          };
          const n = 5 + (r() * 3 | 0), a0 = r() * TAU;
          for (let q = 0; q < n; q++) bough(o, o, a0 + q / n * TAU + r() * 0.3, CR * (0.42 + r() * 0.18), sp === 8 ? 2.6 : 2.0, 0);
          circle(c, o, o, sp === 8 ? 3.2 : 2.6, dk); circle(c, o - 0.8, o - 0.8, 1.4, lt);
          if (sp === 8) for (let q = 0; q < 3; q++) { const a = r() * TAU, d = CR * (0.2 + r() * 0.5); circle(c, o + Math.cos(a) * d, o + Math.sin(a) * d, 0.9, "rgba(255,120,40,.8)"); }
        } else if (sp === 11) {                            // palm: fronds arching out from the crown, each with its midrib
          const n = 8 + (r() * 3 | 0), a0 = r() * TAU;
          for (let pass = 0; pass < 2; pass++) for (let q = pass; q < n; q += 2) {
            const a = a0 + q / n * TAU + (r() - 0.5) * 0.25, len = CR * (0.82 + r() * 0.2), wd = CR * 0.2;
            const ex = o + Math.cos(a) * len, ey = o + Math.sin(a) * len, mx = o + Math.cos(a) * len * 0.5, my = o + Math.sin(a) * len * 0.5, px = -Math.sin(a) * wd, py = Math.cos(a) * wd;
            c.beginPath(); c.moveTo(o, o); c.quadraticCurveTo(mx + px, my + py, ex, ey); c.quadraticCurveTo(mx - px, my - py, o, o); c.closePath();
            c.fillStyle = pass ? base : mix(base, dk, 0.4); c.fill(); c.strokeStyle = alpha(dk, 0.7); c.lineWidth = 0.7; c.stroke();
            c.strokeStyle = alpha(lt, 0.55); c.lineWidth = 0.8; c.beginPath(); c.moveTo(o, o); c.lineTo(ex, ey); c.stroke();
          }
          circle(c, o, o, 2.6, "#5a4426", dk, 0.8); circle(c, o - 0.7, o - 0.7, 1.1, "#9a7a48");
        } else if (CONIFER(sp)) {                          // conifer: stacked star whorls with a light tip
          const layers = [[1, dk], [0.74, mix(dk, base, 0.6)], [0.5, base], [0.28, mix(base, lt, 0.5)]];
          for (const [k, col] of layers) {
            const n = 9 + (r() * 4 | 0), a0 = r() * TAU;
            c.beginPath();
            for (let q = 0; q < n * 2; q++) {
              const a = a0 + q / (n * 2) * TAU, rr = CR * k * (q % 2 ? 0.6 : 0.92 + r() * 0.12);
              q ? c.lineTo(o + Math.cos(a) * rr, o + Math.sin(a) * rr) : c.moveTo(o + Math.cos(a) * rr, o + Math.sin(a) * rr);
            }
            c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = alpha(dk, 0.6); c.lineWidth = 0.7; c.stroke();
          }
          c.strokeStyle = alpha(lt, 0.35); c.lineWidth = 0.7;
          for (let q = 0; q < 14; q++) { const a = r() * TAU, r1 = CR * (0.2 + r() * 0.3); c.beginPath(); c.moveTo(o + Math.cos(a) * r1, o + Math.sin(a) * r1); c.lineTo(o + Math.cos(a) * (r1 + 4), o + Math.sin(a) * (r1 + 4)); c.stroke(); }
          circle(c, o - 1, o - 1, 2, lt);
          if (sp === 6) {                                  // snow lying on the boughs, thickest on the lit side
            for (let q = 0; q < 26; q++) {
              const a = r() * TAU, d = CR * (0.15 + r() * 0.75), lit = Math.cos(a + 2.36);
              if (lit < -0.3 && r() < 0.7) continue;
              ellipse(c, o + Math.cos(a) * d, o + Math.sin(a) * d, 1.6 + r() * 2.4, 1.1 + r() * 1.4, alpha("#f4f8ff", 0.65 + 0.3 * Math.max(0, lit)));
            }
            circle(c, o - 1.5, o - 1.5, 3, "#f8fbff");
          }
        } else {                                           // broadleaf: a clump of leafy lobes around a central one
          const n = 6 + (r() * 3 | 0), a0 = r() * TAU, lobes = [];
          for (let q = 0; q < n; q++) { const a = a0 + q / n * TAU + r() * 0.4, d = CR * (0.4 + r() * 0.14); lobes.push([o + Math.cos(a) * d, o + Math.sin(a) * d, CR * (0.42 + r() * 0.14)]); }
          lobes.sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]));
          lobes.push([o - 1, o - 1, CR * 0.52]);
          for (const [x, y, rr] of lobes) circle(c, x, y, rr + 1.2, dk);
          for (const [x, y, rr] of lobes) {
            const g = c.createRadialGradient(x - rr * 0.4, y - rr * 0.45, rr * 0.1, x, y, rr);
            g.addColorStop(0, lt); g.addColorStop(0.45, base); g.addColorStop(1, mix(base, dk, 0.6));
            circle(c, x, y, rr, g);
          }
          c.globalCompositeOperation = "source-atop";
          for (let q = 0; q < 40; q++) { const a = r() * TAU, d = r() * CR; circle(c, o + Math.cos(a) * d, o + Math.sin(a) * d, 0.8 + r() * 1.2, r() < 0.5 ? alpha(dk, 0.35) : alpha(lt, 0.3)); }
          if (sp === 10) for (let q = 0; q < 30; q++) { const a = r() * TAU, d = r() * CR * 0.95; circle(c, o + Math.cos(a) * d, o + Math.sin(a) * d, 0.9 + r() * 0.8, r() < 0.7 ? "rgba(255,240,246,.85)" : "rgba(250,200,90,.7)"); }   // blossom
          if (sp === 9) for (let q = 0; q < 10; q++) { const a = r() * TAU, d = r() * CR * 0.9; circle(c, o + Math.cos(a) * d, o + Math.sin(a) * d, 0.8, "rgba(255,150,60,.6)"); }   // ember-lit leaves
          if (sp === 1) {                                  // willow: drooping strands
            for (let q = 0; q < 22; q++) {
              const a = r() * TAU, r1 = CR * 0.25, r2 = CR * (0.85 + r() * 0.15);
              c.beginPath(); c.moveTo(o + Math.cos(a) * r1, o + Math.sin(a) * r1);
              c.quadraticCurveTo(o + Math.cos(a) * r2 * 0.8, o + Math.sin(a) * r2 * 0.8 - 2, o + Math.cos(a) * r2, o + Math.sin(a) * r2 + 2);
              c.strokeStyle = q % 3 ? alpha(lt, 0.45) : alpha(dk, 0.4); c.lineWidth = 0.8; c.stroke();
            }
          }
          c.globalCompositeOperation = "source-over";
        }
        // overall volume: lit top-left, shaded bottom-right; then the shadow it throws, slipped in underneath
        c.globalCompositeOperation = "source-atop";
        const g = c.createRadialGradient(o - CR * 0.45, o - CR * 0.5, 1, o, o, CR * 1.15);
        g.addColorStop(0, "rgba(255,250,210,.18)"); g.addColorStop(0.5, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,10,0,.45)");
        c.fillStyle = g; c.fillRect(0, 0, CS, CS);
        c.globalCompositeOperation = "destination-over";
        ellipse(c, o + 6, o + 7, CR * (BRANCHY(sp) ? 0.7 : 1.02), CR * (BRANCHY(sp) ? 0.55 : 0.85), BRANCHY(sp) ? "rgba(4,10,2,.16)" : "rgba(4,10,2,.3)");
        c.globalCompositeOperation = "source-over";
        out.push(cv);
      }
      return out;
    });
    return crowns;
  }
  // a forest tree in the oblique view from the top-down crown sprites: trunk up from its ground point (x, y), the
  // crown on top, seen a little from the side; shadow: its shadow on the ground too (the terrain painter)
  function obTree(c, tr, shadow) {
    const sprites = crownSprites(), z = tr.r0 / CR, cw = CS * z, ch = CS * z * 0.84;
    const hgt = Math.min(tr.r0 * 1.05, Math.max(4, (tr.cap || 99) - CO * z * 0.84 - 1));
    const bark = tr.sp === 8 ? "#1c1614" : tr.sp === 7 ? "#5a524c" : "#4a3420";
    if (shadow) { ellipse(c, tr.x + hgt * 0.7 + 3, tr.y + hgt * 0.25 + 1, tr.r0 * 0.95, tr.r0 * 0.5, "rgba(8,10,4,.32)"); ellipse(c, tr.x + 1, tr.y + 1, 3.5, 1.6, "rgba(8,10,4,.4)"); }
    line(c, tr.x, tr.y, tr.x + 0.4, tr.y - hgt - 2, bark, 2.8); line(c, tr.x - 0.7, tr.y - 0.5, tr.x - 0.4, tr.y - hgt, "rgba(150,110,70,.45)", 0.8);
    c.drawImage(sprites[tr.sp][tr.v], tr.x - CO * z, tr.y - hgt - CO * z * 0.84, cw, ch);
  }
  // opts.oblique: painted for the oblique view (oblique/view.js): cliff faces turned toward the camera stand as walls
  // (rock columns and cracks straight down, strata level, lit by how they face the light), faces turned away are
  // hidden behind their rim, and trees stand up (opts.tree(ctx, x, y, r0, species, variant, cap) draws one with the
  // oblique art and returns its scale; else obTree). The trees are listed on cv.trees so the game can draw the ones
  // in front of a unit or building again over it.
  function terrain(w, h, T, ter, lev, seed, theme, opts) {
    const OBQ = !!(opts && opts.oblique);
    const TH = THEMES[theme] || THEMES.temperate, BIO = TH.biome;
    const cv = document.createElement("canvas");
    cv.width = w * T; cv.height = h * T;
    const ctx = cv.getContext("2d");
    // the glow layer (volcanic): lava, embers and hot cracks at a quarter of the size, which the game lays over the
    // terrain with "lighter" and pulses (cv.glow); everything drawn to it goes through gx (map coordinates)
    const GS = 0.25, glow = TH.glow ? document.createElement("canvas") : null, gx = glow && glow.getContext("2d");
    if (glow) { glow.width = Math.ceil(w * T * GS); glow.height = Math.ceil(h * T * GS); gx.setTransform(GS, 0, 0, GS, 0, 0); cv.glow = glow; }
    // cv.prof: [name, ms, ...] where the painting time went (read by dev/terr.html)
    const prof = cv.prof = [], mark = (n) => { prof.push(n, performance.now()); }; mark("start");
    const ember = (x, y, r, a) => { if (!gx) return; const g = gx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,170,70,${a})`); g.addColorStop(1, "rgba(255,80,10,0)"); gx.fillStyle = g; gx.fillRect(x - r, y - r, 2 * r, 2 * r); };
    const rnd = (() => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : ter[y * w + x];
    const lv = (x, y) => lev[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
    const mix = (a, b, f) => a + (b - a) * f;
    const cl = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
    const ns = seed % 1000;
    // ---- smooth shapes (see tfield): field nodes every s px
    const N = w * h, nw = w * TQ + 1, nh = h * TQ + 1, s = T / TQ;
    const mask = (fn) => { const m = new Uint8Array(N); let any = 0; for (let i = 0; i < N; i++) if (fn(i)) { m[i] = 1; any = 1; } return any ? m : null; };
    const fAt = (f, px, py) => {
      let u = px / s, v = py / s; u = u < 0 ? 0 : u > nw - 1.001 ? nw - 1.001 : u; v = v < 0 ? 0 : v > nh - 1.001 ? nh - 1.001 : v;
      const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * nw + i;
      return f[k] + (f[k + 1] - f[k]) * fx + (f[k + nw] - f[k]) * fy + (f[k] - f[k + 1] - f[k + nw] + f[k + nw + 1]) * fx * fy;
    };
    const lvNode = (i, j) => Math.min(2, lv(Math.floor(i / TQ - 0.001), Math.floor(j / TQ - 0.001)));
    const outside = (p) => { const o = new Path2D(); o.rect(-2 * T, -2 * T, w * T + 4 * T, h * T + 4 * T); o.addPath(p); return o; };
    // node paint: put(k, r, g, b) per node, then fill a path with it scaled up smoothly
    const paint = () => { const c = document.createElement("canvas"); c.width = nw; c.height = nh; const x = c.getContext("2d"), img = x.createImageData(nw, nh); return { c, x, img, d: img.data }; };
    const put = (P, k, r, g, b, a) => { const o = k * 4; P.d[o] = r; P.d[o + 1] = g; P.d[o + 2] = b; P.d[o + 3] = a == null ? 255 : a; };
    const fillPaint = (P, path, rule, sc, off) => {
      P.x.putImageData(P.img, 0, 0);
      const pat = ctx.createPattern(P.c, "no-repeat"); sc = sc || s;
      pat.setTransform(new DOMMatrix([sc, 0, 0, sc, off === undefined ? -sc / 2 : off, off === undefined ? -sc / 2 : off]));
      ctx.fillStyle = pat; ctx.fill(path, rule || "nonzero");
    };
    // cast shadows all go into one eighth-size mask: each shape is filled shifted towards the bottom-right and blurred
    // (cheap at that size), high ground is cut back out of its own shadow, and the mask is laid over the map once
    const SD = 8, shd = document.createElement("canvas"); shd.width = Math.ceil(w * T / SD); shd.height = Math.ceil(h * T / SD);
    const sx = shd.getContext("2d");
    const drop = (p, ox, oy, a, blur, cut) => {
      sx.save(); sx.filter = `blur(${blur / SD}px)`; sx.globalAlpha = a; sx.setTransform(1 / SD, 0, 0, 1 / SD, ox / SD, oy / SD); sx.fill(p); sx.restore();
      if (cut) { sx.save(); sx.globalCompositeOperation = "destination-out"; sx.setTransform(1 / SD, 0, 0, 1 / SD, 0, 0); sx.fill(cut); sx.restore(); }
    };
    const strokeSegs = (segs, pick, col, lw, shift) => {
      const p = new Path2D(); let any = false;
      for (let q = 0; q < segs.length; q += 6) {
        if (pick && !pick(q)) continue;
        const ox = shift ? segs[q + 4] * shift : 0, oy = shift ? segs[q + 5] * shift : 0;
        p.moveTo(segs[q] + ox, segs[q + 1] + oy); p.lineTo(segs[q + 2] + ox, segs[q + 3] + oy); any = true;
      }
      if (any) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.stroke(p); }
    };
    const LX = -Math.SQRT1_2, LY = -Math.SQRT1_2;          // towards the light (top-left)

    // ---- cliffs: for each level step k the high ground (lev >= k) and its top surface (minus the cliff band); the
    // escarpment face is the band between the rim (top outline) and the foot (high-ground outline)
    const cliffs = [], mRamp = mask((i) => ter[i] === 4), fRamp = mRamp && tfield(w, h, mRamp, 0, 1, 0);
    for (let k = 1; k <= 2; k++) {
      const nb = (i, lo) => { const x = i % w, y = (i / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && (lev[ny * w + nx] < k) === lo) return true; } return false; };
      if (!mask((i) => lev[i] >= k) || !mask((i) => lev[i] < k)) continue;
      // high ground: lev >= k, a ramp between the levels counting half (whichever level the map gives it)
      const mA = new Float32Array(N);
      for (let i = 0; i < N; i++) mA[i] = ter[i] === 4 && nb(i, true) && nb(i, false) ? 0.5 : lev[i] >= k ? 1 : 0;
      const mB = mask((i) => lev[i] >= k && ter[i] !== 4 && !(ter[i] === 3 && nb(i, true))) || new Uint8Array(N);
      // fA is lifted by .1 so the foot sits a little out on the low ground; on and around ramps the top takes fA's exact
      // values so the two outlines coincide and the face vanishes without a sliver
      const fA = tfield(w, h, mA, 0.16, 0.9, ns + 11 + k), fB = tfield(w, h, mB, 0.42, 0.75, ns + 21 + k);
      for (let q = 0; q < fB.length; q++) {
        fA[q] += 0.1;
        if (fRamp && fRamp[q] > 0) fB[q] = fRamp[q] > 0.35 ? fA[q] : fB[q] + (fA[q] - fB[q]) * fRamp[q] / 0.35;
        if (fB[q] > fA[q]) fB[q] = fA[q];
      }
      const sA = [], sB = [];
      const pA = tcontour(fA, nw, nh, s, 0.5, sA), pB = tcontour(fB, nw, nh, s, 0.5, sB);
      const face = new Path2D(); face.addPath(pA); face.addPath(pB);
      // shadows are thrown from a little inside the foot, so ramps (half height) cast none
      cliffs.push({ k, fA, fB, sA, sB, pA, face, pS: tcontour(fA, nw, nh, s, 0.8, null) });
    }
    function segs2mx(sg, q) { return (sg[q] + sg[q + 2]) / 2; }
    function segs2my(sg, q) { return (sg[q + 1] + sg[q + 3]) / 2; }
    // rock outcrops and forest outlines (drawn further down; their shadows go in with the cliffs')
    const mR = mask((i) => ter[i] === 1), mF = mask((i) => ter[i] === 5), sR = [];
    const fR = mR && tfield(w, h, mR, 0.5, 1.2, ns + 51), pR = mR && tcontour(fR, nw, nh, s, 0.5, sR);
    const fF = mF && tfield(w, h, mF, 0.36, 1.0, ns + 61), pF = mF && tcontour(fF, nw, nh, s, 0.5, null);
    const mW = mask((i) => ter[i] === 2 || ter[i] === 6);           // water (bridges are drawn over it afterwards)
    const fW = mW && tfield(w, h, mW, 0.3, 0.8, ns + 31);
    mark("fields");
    // ---- ground. Its colour is worked out per field node (every s px) and scaled up smoothly. Each height has its own
    // biome; within one the tone drifts broadly and patches of a second and third ground type and of bare earth come and
    // go (noise at tile scale, roughened per node so the patch edges stay organic). Edges get their own treatment: scree
    // and worn earth by cliffs and rock, the bank's colour by water, the woods' floor by forest, a touch of shadow at a
    // cliff's foot. Near a level change the biome follows the smooth high-ground outlines, so it blends across ramps and
    // meets the cliff foot instead of stepping tile by tile. Open ground stays calm; the eye is led to the edges.
    const blurT = (a, r) => {                              // box blur of a per-tile array, in place
      const n = Math.max(w, h), ln = new Float32Array(n), k = 1 / (2 * r + 1);
      const pass = (len, cnt, st, step) => {
        for (let c = 0; c < cnt; c++) {
          const o = c * st; let acc = 0;
          for (let i = 0; i < len; i++) ln[i] = a[o + i * step];
          for (let i = -r; i <= r; i++) acc += ln[i < 0 ? 0 : i >= len ? len - 1 : i];
          for (let i = 0; i < len; i++) { a[o + i * step] = acc * k; const p = i + r + 1, m = i - r; acc += ln[p >= len ? len - 1 : p] - ln[m < 0 ? 0 : m]; }
        }
      };
      pass(w, h, w, 1); pass(h, w, 1, w);
      return a;
    };
    // nearness maps per tile (0 far .. about .5 at the edge .. 1 deep inside), fading over two or three tiles
    const prox = (fn) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = fn(i) ? 1 : 0; return blurT(blurT(a, 1), 1); };
    const pEdge = prox((i) => ter[i] === 3 || ter[i] === 1), pWat = prox((i) => ter[i] === 2), pFor = prox((i) => ter[i] === 5);
    const pAny = new Float32Array(N); for (let i = 0; i < N; i++) pAny[i] = Math.max(pEdge[i], pWat[i], pFor[i]);
    const tAt = (A, px, py) => {                           // a per-tile array sampled at a pixel
      let u = px / T - 0.5, v = py / T - 0.5; u = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u; v = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v;
      const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * w + i;
      return A[k] + (A[k + 1] - A[k]) * fx + (A[k + w] - A[k]) * fy + (A[k] - A[k + 1] - A[k + w] + A[k + w + 1]) * fx * fy;
    };
    // noise per tile: broad tone, two patch layers, bare earth; and a fine one per node (a repeating 64-node square)
    const nTone = new Float32Array(N), nA = new Float32Array(N), nB = new Float32Array(N), nD = new Float32Array(N), FS = 64, fine = new Float32Array(FS * FS);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      nTone[i] = fbm(x / 13, y / 13, ns); nA[i] = fbm(x / 4.6 + 50, y / 4.6, ns + 3); nB[i] = fbm(x / 6.3, y / 6.3 + 80, ns + 5); nD[i] = fbm(x / 3.1 + 20, y / 3.1 + 20, ns + 9);
    }
    for (let i = 0; i < FS * FS; i++) fine[i] = vnoise((i % FS) / 2.2, ((i / FS) | 0) / 2.2, ns + 15) * 0.7 + hash(i % FS, (i / FS) | 0, ns + 17) * 0.3;
    const DK = TH.dirtK || 0.6;
    const Lmin = Math.min(lev.reduce((a, b) => Math.min(a, b), 9), 2);
    const SCREE = TH.scree, BANKC = TH.bank, UNDC = TH.under, cA = [0, 0, 0], cB = [0, 0, 0];
    const st = (v, a, b) => { v = (v - a) / (b - a); return v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v); };
    const biomeCol = (Bm, out, tone, pa, pb, pd) => {
      for (let c = 0; c < 3; c++) {
        let v = Bm.base[c] + (tone - 0.5) * Bm.var[c] * 2.6;
        v += (Bm.alt[c] - Bm.base[c]) * pa; v += (Bm.alt2[c] - v) * pb; v += (Bm.dirt[c] - v) * pd;
        out[c] = v;
      }
    };
    const GP = paint(), XI = new Int32Array(nw), XF = new Float32Array(nw);
    for (let i = 0; i < nw; i++) { let u = i / TQ - 0.5; u = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u; XI[i] = u | 0; XF[i] = u - (u | 0); }
    for (let j = 0; j < nh; j++) {
      let v = j / TQ - 0.5; v = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v;
      const y0 = v | 0, fy = v - y0;
      for (let i = 0; i < nw; i++) {
        const q = j * nw + i, fx = XF[i], k0 = y0 * w + XI[i], k1 = k0 + 1, k2 = k0 + w, k3 = k2 + 1;
        const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
        const fn = fine[(j & (FS - 1)) * FS + (i & (FS - 1))] - 0.5;
        const tone = nTone[k0] * w0 + nTone[k1] * w1 + nTone[k2] * w2 + nTone[k3] * w3;
        const pa = st(nA[k0] * w0 + nA[k1] * w1 + nA[k2] * w2 + nA[k3] * w3 + fn * 0.09, 0.5, 0.62) * 0.72;
        const pb = st(nB[k0] * w0 + nB[k1] * w1 + nB[k2] * w2 + nB[k3] * w3 + fn * 0.09, 0.54, 0.66) * 0.7;
        const pd = st(nD[k0] * w0 + nD[k1] * w1 + nD[k2] * w2 + nD[k3] * w3 + fn * 0.12, 0.63, 0.75) * DK;
        let L = Lmin, foot = 0;
        for (const C of cliffs) { const a = C.fA[q]; L += a <= 0.3 ? 0 : a >= 0.7 ? 1 : (a - 0.3) / 0.4; if (a > 0.14 && a < 0.5) foot = Math.max(foot, (a - 0.14) / 0.36); }
        const l0 = L >= 2 ? 2 : L | 0, f = L - l0;
        biomeCol(BIO[l0], cA, tone, pa, pb, pd);
        if (f > 0.01) { biomeCol(BIO[Math.min(2, l0 + 1)], cB, tone, pa, pb, pd); cA[0] += (cB[0] - cA[0]) * f; cA[1] += (cB[1] - cA[1]) * f; cA[2] += (cB[2] - cA[2]) * f; }
        let r = cA[0], g = cA[1], b = cA[2];
        const Lr = f > 0.5 ? Math.min(2, l0 + 1) : l0, rp = fRamp ? fRamp[q] : 0;
        // edges: scree by cliffs and rock, the bank by water, the woods' floor by forest
        let e = (pEdge[k0] * w0 + pEdge[k1] * w1 + pEdge[k2] * w2 + pEdge[k3] * w3 - 0.1 + fn * 0.12) * 2.2; e = e < 0 ? 0 : e > 1 ? 1 : e;
        if (e > 0 && rp < 0.5) { const S = SCREE[Lr]; e *= 0.62 * (1 - rp * 2); r += (S[0] - r) * e; g += (S[1] - g) * e; b += (S[2] - b) * e; }
        let ew = (pWat[k0] * w0 + pWat[k1] * w1 + pWat[k2] * w2 + pWat[k3] * w3 - 0.08 + fn * 0.1) * 2.4; ew = ew < 0 ? 0 : ew > 1 ? 1 : ew;
        if (ew > 0) { const S = BANKC[Lr]; ew *= 0.55; r += (S[0] - r) * ew; g += (S[1] - g) * ew; b += (S[2] - b) * ew; }
        let ef = (pFor[k0] * w0 + pFor[k1] * w1 + pFor[k2] * w2 + pFor[k3] * w3 - 0.1 + fn * 0.1) * 2; ef = ef < 0 ? 0 : ef > 1 ? 1 : ef;
        if (ef > 0) { const S = UNDC[Lr]; ef *= 0.42; r += (S[0] - r) * ef; g += (S[1] - g) * ef; b += (S[2] - b) * ef; }
        if (rp > 0) { const k = (rp > 0.7 ? 1 : rp / 0.7) * 0.62, RC = TH.ramp; r += (RC[0] - r) * k; g += (RC[1] - g) * k; b += (RC[2] - b) * k; }
        const m = (1 - 0.2 * foot * (1 - Math.min(1, rp * 2))) * (1 + fn * 0.05);
        put(GP, q, r * m, g * m, b * m);
      }
    }
    GP.x.putImageData(GP.img, 0, 0);
    mark("groundcalc");
    ctx.drawImage(GP.c, -s / 2, -s / 2, nw * s, nh * s);
    // a fine grain over everything (one repeating square per theme), so flat colour reads as ground rather than paint
    ctx.fillStyle = ctx.createPattern(grainTile(TH), "repeat"); ctx.fillRect(0, 0, w * T, h * T);
    mark("ground");
    // ground detail: sparse on open ground, gathering along edges (cliffs, rock, water, woods)
    const detail = TH.detail === "snow" ? snowDetail : TH.detail === "ash" ? ashDetail : TH.detail === "sand" ? sandDetail : grassDetail;
    for (let i = 0; i < w * h * 2.4; i++) {
      const x = rnd() * w * T, y = rnd() * h * T;
      const tx = Math.floor(x / T), ty = Math.floor(y / T), c = at(tx, ty);
      if (c !== 0) continue;
      const e = tAt(pAny, x, y), q = rnd();
      if (rnd() > 0.26 + e * 2) continue;
      detail(x, y, Math.min(2, lv(tx, ty)), q, e);
    }
    mark("details");
    // ---- ramps: each one is shaded down its slope (darker at the bottom, lighter at the top) and crossed by worn
    // steps, so it reads as a way up at a glance; the middle is trodden paler and stones line its two sides
    if (fRamp) {
      const sRp = [], pRamp = tcontour(fRamp, nw, nh, s, 0.5, sRp), seenR = new Uint8Array(N), dirX = new Float32Array(N), dirY = new Float32Array(N);
      ctx.save(); ctx.clip(pRamp); ctx.lineCap = "butt";
      for (let i0 = 0; i0 < N; i0++) {
        if (ter[i0] !== 4 || seenR[i0]) continue;
        const tiles = [i0]; seenR[i0] = 1;
        // the way up: where the open ground round the ramp is higher than that ground's mean height
        let ux = 0, uy = 0, mx = 0, my = 0, sl = 0, cnt = 0, sdx = 0, sdy = 0;
        for (let hd = 0; hd < tiles.length; hd++) {
          const i = tiles[hd], x = i % w, y = (i / w) | 0; mx += x + 0.5; my += y + 0.5;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const c = at(x + dx, y + dy); if (c < 0) continue;
            if (c === 4) { const j = (y + dy) * w + x + dx; if (!seenR[j]) { seenR[j] = 1; tiles.push(j); } }
            else if (c !== 3) { const l = lv(x + dx, y + dy); ux += dx * l; uy += dy * l; sdx += dx; sdy += dy; sl += l; cnt++; }
          }
        }
        if (!cnt) continue;
        ux -= sdx * sl / cnt; uy -= sdy * sl / cnt;
        const ul = Math.hypot(ux, uy); if (ul < 0.01) continue;
        ux /= ul; uy /= ul; mx = mx / tiles.length * T; my = my / tiles.length * T;
        let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
        for (const i of tiles) { dirX[i] = ux; dirY[i] = uy; const px = (i % w + 0.5) * T - mx, py = (((i / w) | 0) + 0.5) * T - my, a = px * ux + py * uy, b = py * ux - px * uy; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
        a0 -= T * 0.9; a1 += T * 0.9; b0 -= T; b1 += T;
        ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.atan2(uy, ux));       // x now runs up the slope
        const g = ctx.createLinearGradient(a0, 0, a1, 0);
        g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.22, TH.rampLo || "rgba(20,14,6,.26)"); g.addColorStop(0.55, "rgba(0,0,0,0)"); g.addColorStop(0.82, TH.rampHi || "rgba(255,244,214,.2)"); g.addColorStop(1, "rgba(255,244,214,0)");
        ctx.fillStyle = g; ctx.fillRect(a0, b0, a1 - a0, b1 - b0);
        const gm = ctx.createLinearGradient(0, b0, 0, b1);                        // trodden paler down the middle
        gm.addColorStop(0.15, "rgba(255,246,220,0)"); gm.addColorStop(0.5, "rgba(255,246,220,.1)"); gm.addColorStop(0.85, "rgba(255,246,220,0)");
        ctx.fillStyle = gm; ctx.fillRect(a0, b0, a1 - a0, b1 - b0);
        const dk = new Path2D(), lt = new Path2D();
        for (let a = a0 + 8; a < a1 - 6; a += 11) {
          let y = b0; dk.moveTo(a, y); lt.moveTo(a + 1.6, y);
          while (y < b1) { y += 9 + rnd() * 9; const o = (rnd() - 0.5) * 1.8; dk.lineTo(a + o, y); lt.lineTo(a + 1.6 + o, y); }
        }
        ctx.strokeStyle = TH.rut; ctx.lineWidth = 2; ctx.stroke(dk);
        ctx.strokeStyle = TH.rampLine || "rgba(255,244,214,.3)"; ctx.lineWidth = 1.2; ctx.stroke(lt);
        ctx.restore();
      }
      ctx.restore();
      // kerb stones along the two sides (where the ramp's outline runs up the slope rather than across it)
      for (let q = 0; q < sRp.length; q += 6) {
        const x = segs2mx(sRp, q), y = segs2my(sRp, q), tx = Math.floor(x / T), ty = Math.floor(y / T); let i = -1;
        for (let dy = -1; dy <= 1 && i < 0; dy++) for (let dx = -1; dx <= 1; dx++) if (at(tx + dx, ty + dy) === 4 && (dirX[(ty + dy) * w + tx + dx] || dirY[(ty + dy) * w + tx + dx])) { i = (ty + dy) * w + tx + dx; break; }
        if (i < 0 || Math.abs(sRp[q + 4] * dirX[i] + sRp[q + 5] * dirY[i]) > 0.45 || rnd() > 0.55) continue;
        const C = TH.rock[Math.min(2, lev[i])], r0 = 1.8 + rnd() * 2.6, m = 0.9 + rnd() * 0.4, px = x + sRp[q + 4] * (rnd() * 4 - 1), py = y + sRp[q + 5] * (rnd() * 4 - 1);
        ellipse(ctx, px + r0 * 0.5, py + r0 * 0.5, r0 * 1.1, r0 * 0.7, "rgba(10,10,8,.3)");
        rock(px, py, r0, `rgb(${C[0] * m | 0},${C[1] * m | 0},${C[2] * m | 0})`, "rgba(20,16,12,.55)");
        if (r0 > 2.4) line(ctx, px - r0 * 0.5, py - r0 * 0.15, px - r0 * 0.05, py - r0 * 0.5, "rgba(255,250,230,.4)", 0.9);
      }
    }
    decor();
    mark("ramps");
    for (const C of cliffs) {
      const foot = new Path2D();                            // a dark crease along the foot, plus the cast shadow
      for (let q = 0; q < C.sA.length; q += 6) if (fAt(C.fB, segs2mx(C.sA, q), segs2my(C.sA, q)) < 0.3) { foot.moveTo(C.sA[q], C.sA[q + 1]); foot.lineTo(C.sA[q + 2], C.sA[q + 3]); }
      sx.save(); sx.setTransform(1 / SD, 0, 0, 1 / SD, 0, 0); sx.lineWidth = 6; sx.globalAlpha = 0.5; sx.lineCap = "round"; sx.stroke(foot); sx.restore();
      drop(C.pS, 14, 20, 0.75, 10, C.pA);
    }
    if (fRamp) { sx.save(); sx.globalCompositeOperation = "destination-out"; sx.filter = `blur(${6 / SD}px)`; sx.setTransform(1 / SD, 0, 0, 1 / SD, 0, 0); sx.fill(tcontour(fRamp, nw, nh, s, 0.3, null)); sx.restore(); }   // ramps are slopes: no shadow on them
    if (mR) drop(pR, 5, 7, 0.6, 7);
    if (mF) drop(pF, 7, 10, 0.65, 9);
    const sdat = sx.getImageData(0, 0, shd.width, shd.height).data, CH = 32;    // lay it over only where there is shadow
    ctx.globalAlpha = 0.85;
    for (let cy = 0; cy < shd.height; cy += CH) for (let cx = 0; cx < shd.width; cx += CH) {
      const cw = Math.min(CH, shd.width - cx), chh = Math.min(CH, shd.height - cy); let any = false;
      for (let y = cy; y < cy + chh && !any; y++) for (let x = cx; x < cx + cw; x++) if (sdat[(y * shd.width + x) * 4 + 3]) { any = true; break; }
      if (any) ctx.drawImage(shd, cx, cy, cw, chh, cx * SD, cy * SD, cw * SD, chh * SD);
    }
    ctx.globalAlpha = 1;

    mark("shadows");
    // ---- water: smooth shores, a muddy/sandy bank, shallow light rim fading to deep teal, foam, ripples, reflections
    if (mW) {
      const sW = [], sF = [];
      const pW = tcontour(fW, nw, nh, s, 0.5, sW), pBank = tcontour(fW, nw, nh, s, 0.3), pWet = tcontour(fW, nw, nh, s, 0.17);
      tcontour(fW, nw, nh, s, 0.62, sF, true);
      const dW = tdist(fW, nw, nh, 0.5);
      if (TH.water === "lava") lavaPools(fW, sW, sF, pW, pBank, pWet, dW);
      else if (TH.water === "ice") icePools(fW, sW, sF, pW, pBank, pWet, dW);
      else {
      const PB = paint(), PW = paint();
      const BANK = TH.bank, SH = TH.shallow, DP = TH.deep;
      for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
        const q = j * nw + i, f = fW[q];
        if (f < 0.05) continue;
        const L = lvNode(i, j), n = (f < 0.6 ? fbm(i / 9, j / 9, ns + 33) : vnoise(i / 9, j / 9, ns + 33)) - 0.5;
        const wet = 1 - 0.4 * cl((f - 0.25) / 0.25), B = BANK[L];
        if (f < 0.6) put(PB, q, (B[0] + n * 30) * wet, (B[1] + n * 26) * wet, (B[2] + n * 20) * wet);
        const dd = cl(dW[q] / TQ / 1.7), k = dd * dd * (3 - 2 * dd), S = SH[L], D = DP[L];
        put(PW, q, mix(S[0], D[0], k) + n * 16, mix(S[1], D[1], k) + n * 18, mix(S[2], D[2], k) + n * 16);
      }
      ctx.globalAlpha = 0.45; fillPaint(PB, pWet); ctx.globalAlpha = 1; fillPaint(PB, pBank);
      fillPaint(PW, pW);
      ctx.save(); ctx.clip(pW);
      ctx.save(); ctx.translate(3, 4); ctx.fillStyle = "rgba(14,24,18,.35)"; ctx.fill(outside(pW), "evenodd"); ctx.restore();   // the bank's shadow
      const rip = new Path2D();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 2) {
        if (rnd() < 0.09) {                               // sky reflection streaks
          const px = (x + rnd()) * T, py = (y + rnd()) * T, L = 14 + rnd() * 26;
          ctx.save(); ctx.translate(px, py); ctx.rotate(-0.42); ellipse(ctx, 0, 0, L, 1.6 + rnd() * 1.5, "rgba(210,236,245,.13)"); ctx.restore();
        }
        for (let q = 0; q < 2; q++) {                     // ripples (all stroked in one go below; fewer far out on open water)
          const px = (x + rnd()) * T, py = (y + rnd()) * T, r0 = 4 + rnd() * 7, dd = dW[(y * TQ + 2) * nw + x * TQ + 2];
          if (dd < 3 || (dd > 22 && q)) continue;
          rip.moveTo(px + r0 * Math.cos(-Math.PI / 2 - 0.6), py + r0 + r0 * Math.sin(-Math.PI / 2 - 0.6)); rip.arc(px, py + r0, r0, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6);
        }
      }
      ctx.strokeStyle = "rgba(200,236,236,.2)"; ctx.lineWidth = 1; ctx.stroke(rip);
      strokeSegs(sW, null, "rgba(196,226,200,.35)", 3);                                                        // light shallow rim
      strokeSegs(sF, (q) => vnoise(sF[q] / 11, sF[q + 1] / 11, ns + 35) > 0.45, "rgba(232,244,236,.55)", 1.1);  // foam
      ctx.restore();
      // lowland water: lily pads in the shallows, reeds along the bank
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 2 && lv(x, y) === 0 && dW[(y * TQ + 2) * nw + x * TQ + 2] < 8) for (let q = 0; q < 3; q++) {
        const px = (x + rnd()) * T, py = (y + rnd()) * T, dd = fAt(dW, px, py), u = rnd();
        if (dd < 0.6 || dd > 4 || u > 0.4) continue;
        const r0 = 2.4 + rnd() * 1.8, a = rnd() * TAU;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, r0, a + 0.5, a + TAU - 0.1); ctx.closePath();
        ctx.fillStyle = rnd() < 0.5 ? "#4f8a3a" : "#3f7a36"; ctx.fill(); ctx.strokeStyle = "rgba(20,40,15,.5)"; ctx.lineWidth = 0.6; ctx.stroke();
        if (u < 0.05) circle(ctx, px + 1, py - 1, 1.2, "#f0b8d0");
      }
      for (let q = 0; q < sW.length; q += 6) {
        const mx = segs2mx(sW, q), my = segs2my(sW, q);
        if (lv(Math.floor(mx / T), Math.floor(my / T)) !== 0 || rnd() > 0.2) continue;
        const bx = mx + sW[q + 4] * (rnd() * 6 - 2), by = my + sW[q + 5] * (rnd() * 6 - 2);
        for (let e = 0; e < 5; e++) {
          const ex = bx + (rnd() - 0.5) * 6, ey = by + (rnd() - 0.5) * 3, tx = ex + (rnd() - 0.5) * 5, ty = ey - 6 - rnd() * 6;
          line(ctx, ex, ey, tx, ty, rnd() < 0.5 ? "rgba(96,118,52,.9)" : "rgba(70,96,40,.9)", 1);
          if (rnd() < 0.35) ellipse(ctx, tx, ty, 1.1, 2.4, "#5b4226");
        }
      }
      }
    }
    mark("water");
    bridges();

    // ---- cliff faces: shaded rock (dark toward the foot, darker facing down/right), strata following the rim,
    // vertical cracks, a lit lip on the rim, a crisp foot and scree below
    const FACE = TH.face;
    for (const C of cliffs) {
      const { k, fA, fB, sA, sB, face } = C, P = paint(), tf = new Float32Array(nw * nh), [top, foot] = FACE[k];
      for (let j = 1; j < nh - 1; j++) for (let i = 1; i < nw - 1; i++) {
        const q = j * nw + i, a = fA[q], b = fB[q];
        if (a < 0.18 || b > 0.92) { tf[q] = a < 0.18 ? 2 : -1; continue; }
        const t = cl(((0.5 - b) + (1.1 - a)) / 1.1);
        tf[q] = t + (fbm(i / 6, j / 6, ns + 41 + k) - 0.5) * 0.18;
        let gx = fA[q + 1] + fB[q + 1] - fA[q - 1] - fB[q - 1], gy = fA[q + nw] + fB[q + nw] - fA[q - nw] - fB[q - nw];
        const gl = Math.hypot(gx, gy) || 1;
        // (oblique: the face is a wall with the outward normal (-gx, -gy) lit by the oblique light, west lit, south a
        // little dark; a face turned away from the camera fades out, its rim hides it)
        const lum = OBQ ? 0.86 + 0.55 * ((gx * 0.62 + gy * 0.34) / gl) : 0.76 + 0.3 * (-(gx * LX + gy * LY) / gl);
        const al = OBQ ? 255 * cl((-gy / gl + 0.55) / 0.4) : 255;
        const band = 0.07 * Math.sin(t * 15 + fbm(i / 5, j / 5, ns + 43) * 7), grain = (hash(i, j, ns + 45) - 0.5) * 0.08;
        const tt = Math.pow(t, 1.25), m = lum + band + grain;
        put(P, q, mix(top[0], foot[0], tt) * m, mix(top[1], foot[1], tt) * m, mix(top[2], foot[2], tt) * m, al);
      }
      fillPaint(P, face, "evenodd");
      // rock columns: each stretch of rim drops a quad down to the foot, shaded lighter or darker in runs
      const cols = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (let q = 0; q < sB.length; q += 6) {
        if (OBQ && sB[q + 5] < 0.15) continue;               // (oblique: only faces toward the camera, columns straight down)
        const nx = OBQ ? 0 : sB[q + 4], ny = OBQ ? 1 : sB[q + 5]; let d = 0;
        while (d < 48 && fAt(fA, segs2mx(sB, q) + nx * (d + 3), segs2my(sB, q) + ny * (d + 3)) > 0.52) d += 3;
        if (d < 6) continue;
        const tone = vnoise(segs2mx(sB, q) / 10, segs2my(sB, q) / 10, ns + 49 + k), b = tone < 0.3 ? 0 : tone < 0.5 ? 1 : tone < 0.7 ? 2 : 3, p = cols[b];
        p.moveTo(sB[q], sB[q + 1]); p.lineTo(sB[q + 2], sB[q + 3]); p.lineTo(sB[q + 2] + nx * d, sB[q + 3] + ny * d); p.lineTo(sB[q] + nx * d, sB[q + 1] + ny * d); p.closePath();
      }
      ["rgba(20,12,4,.2)", "rgba(20,12,4,.08)", "rgba(255,240,210,.05)", "rgba(255,240,210,.13)"].forEach((c, b) => { ctx.fillStyle = c; ctx.fill(cols[b]); });
      const onFace = (sg) => (q) => { const x = segs2mx(sg, q), y = segs2my(sg, q); return fAt(fA, x, y) > 0.55 && fAt(fB, x, y) < 0.45 && (!OBQ || fAt(fB, x, y - 6) > fAt(fB, x, y + 6)); };   // (oblique: not on a hidden face)
      for (const lvT of [0.3, 0.62]) {                      // strata: broken ledges following the rim
        const st = []; tcontour(tf, nw, nh, s, lvT, st, true);
        const ok0 = onFace(st), ok = (q) => vnoise(segs2mx(st, q) / 13, segs2my(st, q) / 13, ns + 51 + lvT * 10) > 0.38 && ok0(q);
        strokeSegs(st, ok, "rgba(255,238,205,.13)", 1, 1.3);
        strokeSegs(st, ok, "rgba(28,20,12,.32)", 1);
      }
      const dark = new Path2D(), light = new Path2D();     // vertical cracks down the face
      for (let q = 0; q < sB.length; q += 6) {
        if (hash(q, k, ns + 47) > 0.22 || (OBQ && sB[q + 5] < 0.15)) continue;
        const nx = OBQ ? 0 : sB[q + 4], ny = OBQ ? 1 : sB[q + 5], d0 = rnd() * 9, n = 3 + rnd() * 8;
        let x = segs2mx(sB, q) + nx * d0, y = segs2my(sB, q) + ny * d0;
        dark.moveTo(x, y); light.moveTo(x + 1.1, y + 0.2);
        for (let e = 0; e < n; e++) {
          const j = (rnd() - 0.5) * 3; x += nx * 3.5 - ny * j; y += ny * 3.5 + nx * j;
          if (fAt(fA, x, y) < 0.55) break;
          dark.lineTo(x, y); light.lineTo(x + 1.1, y + 0.2);
        }
      }
      ctx.strokeStyle = "rgba(255,236,200,.14)"; ctx.lineWidth = 1; ctx.stroke(light);
      ctx.strokeStyle = "rgba(24,16,8,.5)"; ctx.lineWidth = 1; ctx.stroke(dark);
      // the rim: a shadowed crease just below the lip, then the sunlit lip itself (brighter where the face is lit)
      const rim = (q) => fAt(fA, segs2mx(sB, q), segs2my(sB, q)) > 0.8, lit = (q) => sB[q + 4] * LX + sB[q + 5] * LY;
      strokeSegs(sB, rim, "rgba(30,20,10,.4)", 1.4, 1.8);
      strokeSegs(sB, (q) => rim(q) && lit(q) > 0.3, "rgba(255,240,200,.5)", 1.5, -0.6);
      strokeSegs(sB, (q) => rim(q) && lit(q) <= 0.3 && lit(q) > -0.4, "rgba(255,236,196,.4)", 1.4, -0.6);
      strokeSegs(sB, (q) => rim(q) && lit(q) <= -0.4, "rgba(250,230,190,.22)", 1.3, -0.6);
      // (oblique: a rim turned away from the camera is the plateau's far edge against the low ground behind it)
      if (OBQ) strokeSegs(sB, (q) => sB[q + 5] < -0.3, "rgba(18,12,6,.55)", 1.6, 0.8);
      if (TH.snowy) {
        // snow lying along the lip, deepest where it faces the light, and a few runs of it down the face
        strokeSegs(sB, (q) => rim(q) && vnoise(segs2mx(sB, q) / 9, segs2my(sB, q) / 9, ns + 61) > 0.3, "rgba(246,250,255,.9)", 3.2, -1.2);
        strokeSegs(sB, (q) => rim(q) && lit(q) > -0.2, "rgba(255,255,255,.75)", 2, -2.2);
        for (let q = 0; q < sB.length; q += 6) {
          if (!rim(q) || hash(q, k, ns + 63) > 0.12) continue;
          const nx = sB[q + 4], ny = sB[q + 5], x0 = segs2mx(sB, q), y0 = segs2my(sB, q), len = 4 + rnd() * 10;
          line(ctx, x0, y0, x0 + nx * len, y0 + ny * len, "rgba(240,246,255,.55)", 1.6);
        }
      }
      if (gx) {
        // hot seams: a few of the cracks glow from within
        for (let q = 0; q < sB.length; q += 6) {
          if (hash(q, k, ns + 67) > 0.05) continue;
          const nx = sB[q + 4], ny = sB[q + 5]; let x = segs2mx(sB, q) + nx * 3, y = segs2my(sB, q) + ny * 3;
          const pth = new Path2D(); pth.moveTo(x, y);
          for (let e = 0; e < 6; e++) { x += nx * 3 + (rnd() - 0.5) * 2; y += ny * 3 + (rnd() - 0.5) * 2; if (fAt(fA, x, y) < 0.55) break; pth.lineTo(x, y); }
          ctx.strokeStyle = "rgba(255,120,40,.75)"; ctx.lineWidth = 1.2; ctx.stroke(pth);
          gx.strokeStyle = "rgba(255,120,40,.9)"; gx.lineWidth = 5; gx.stroke(pth);
        }
      }
      // the foot, and scree spilling onto the low ground
      const ft = (q) => fAt(fB, segs2mx(sA, q), segs2my(sA, q)) < 0.3;
      strokeSegs(sA, ft, "rgba(22,15,8,.55)", 1.3);
      for (let q = 0; q < sA.length; q += 6) {
        if (!ft(q)) continue;
        for (let e = rnd() < 0.5 ? 1 : 2; e > 0; e--) {
          const u = rnd(), px = sA[q] + (sA[q + 2] - sA[q]) * u + sA[q + 4] * (rnd() * 7 - 2), py = sA[q + 1] + (sA[q + 3] - sA[q + 1]) * u + sA[q + 5] * (rnd() * 7 - 2);
          const r0 = 1.2 + rnd() * rnd() * 3.5, tone = 0.45 + rnd() * 0.35;
          const col = `rgb(${mix(foot[0], top[0], tone) | 0},${mix(foot[1], top[1], tone) | 0},${mix(foot[2], top[2], tone) | 0})`;
          rock(px, py, r0, col, "rgba(20,14,8,.45)");
          if (r0 > 2) circle(ctx, px - r0 * 0.3, py - r0 * 0.35, r0 * 0.35, "rgba(255,240,210,.3)");
        }
      }
    }
    function rock(px, py, r, fill, stroke) {
      ctx.beginPath();
      const n = 6 + (rnd() * 3 | 0), a0 = rnd() * TAU;
      for (let a = 0; a < n; a++) {
        const ang = a0 + (a / n) * TAU, rr = r * (0.65 + rnd() * 0.45);
        a ? ctx.lineTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.85) : ctx.moveTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.85);
      }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke(); }
    }

    mark("cliffs");
    // ---- rock outcrops: a contoured mass that rises in two terraces (each with a lit edge towards the light and a dark
    // one away from it), strewn with faceted boulders, lit top-left
    if (mR) {
      const dR = tdist(fR, nw, nh, 0.5), hg = new Float32Array(nw * nh), P = paint();
      for (let q = 0; q < hg.length; q++) if (fR[q] > 0.2) hg[q] = Math.sqrt(Math.min(1, dR[q] / (TQ * 1.1))) + (fbm((q % nw) / 3, (q / nw | 0) / 3, ns + 53) - 0.5) * 0.4;
      const RK = TH.rock;
      for (let j = 1; j < nh - 1; j++) for (let i = 1; i < nw - 1; i++) {
        const q = j * nw + i; if (fR[q] < 0.2) continue;
        const C = RK[lvNode(i, j)], m = cl(0.8 + 1.9 * (hg[q + nw + 1] - hg[q - nw - 1])) * 1.12 + (hash(i, j, ns + 55) - 0.5) * 0.07 + hg[q] * 0.1;
        put(P, q, C[0] * m, C[1] * m, C[2] * m);
      }
      fillPaint(P, pR);
      ctx.save(); ctx.clip(pR);
      for (const lvT of [0.52, 0.86]) {
        const sg = [], pT = tcontour(hg, nw, nh, s, lvT, sg), lit = (q) => sg[q + 4] * LX + sg[q + 5] * LY;
        strokeSegs(sg, (q) => lit(q) < 0.1, "rgba(8,6,4,.3)", 4.5, 2.2);                 // the terrace's shadow on the one below
        ctx.fillStyle = TH.snowy ? "rgba(244,248,255,.2)" : "rgba(255,248,230,.075)"; ctx.fill(pT);
        strokeSegs(sg, (q) => lit(q) < 0.1, "rgba(14,11,8,.6)", 1.3);
        strokeSegs(sg, (q) => lit(q) >= 0.1, TH.snowy ? "rgba(255,255,255,.75)" : "rgba(255,246,222,.32)", 1.4, -0.6);
      }
      ctx.restore();
      const bl = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 1) for (let q = 0; q < 3; q++) {
        const px = (x + rnd()) * T, py = (y + rnd()) * T, d = fAt(dR, px, py) * s;
        if (d < 5 || rnd() < 0.35) continue;
        bl.push([px, py, Math.min(d * 0.85, 5 + rnd() * 8), Math.min(2, lv(x, y))]);
      }
      bl.sort((a, b) => a[1] - b[1]);
      for (const [px, py, r0, L] of bl) facetRock(px, py, r0, RK[L]);
      strokeSegs(sR, (q) => sR[q + 4] * LX + sR[q + 5] * LY < 0, "rgba(22,17,10,.6)", 1.6);
      strokeSegs(sR, (q) => sR[q + 4] * LX + sR[q + 5] * LY >= 0, "rgba(235,225,200,.35)", 1.3, -0.8);
      formations(dR, RK);
    }
    // a faceted boulder: an angular outline with a peak off-centre; each facet between the peak and an edge is shaded by
    // the way it faces (the light comes from the top-left)
    function facetRock(px, py, r0, C, snow) {
      const n = 6 + (rnd() * 3 | 0), a0 = rnd() * TAU, V = [], kx = px - r0 * 0.18, ky = py - r0 * 0.22, tone = 0.9 + rnd() * 0.25;
      for (let a = 0; a < n; a++) { const ang = a0 + (a / n) * TAU + (rnd() - 0.5) * 0.3, rr = r0 * (0.7 + rnd() * 0.4); V.push(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.82); }
      ellipse(ctx, px + r0 * 0.3, py + r0 * 0.4, r0 * 1.05, r0 * 0.8, "rgba(12,10,8,.35)");
      for (let a = 0; a < n; a++) {
        const b = (a + 1) % n, ex = V[b * 2] - V[a * 2], ey = V[b * 2 + 1] - V[a * 2 + 1], el = Math.hypot(ex, ey) || 1;
        const m = tone * (0.86 + 0.52 * ((ey * LX - ex * LY) / el));          // the edge's outward normal against the light
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(V[a * 2], V[a * 2 + 1]); ctx.lineTo(V[b * 2], V[b * 2 + 1]); ctx.closePath();
        ctx.fillStyle = `rgb(${Math.min(255, C[0] * m) | 0},${Math.min(255, C[1] * m) | 0},${Math.min(255, C[2] * m) | 0})`; ctx.fill();
      }
      ctx.beginPath(); for (let a = 0; a < n; a++) a ? ctx.lineTo(V[a * 2], V[a * 2 + 1]) : ctx.moveTo(V[0], V[1]); ctx.closePath();
      ctx.strokeStyle = "rgba(18,14,10,.6)"; ctx.lineWidth = 0.9; ctx.stroke();
      if (snow || (TH.snowy && r0 > 5)) { ctx.fillStyle = "rgba(250,252,255,.92)"; ctx.beginPath(); ctx.ellipse(kx - r0 * 0.1, ky - r0 * 0.12, r0 * 0.55, r0 * 0.36, -0.5, 0, TAU); ctx.fill(); }
    }

    mark("rocks");
    // ---- forest: dark understory inside a contoured edge, crowns packed over it (species by level), sorted so lower
    // trees overlap the ones behind them, each throwing a shadow; trunks show along the bottom edge
    if (mF) {
      const UND = TH.under, uc = document.createElement("canvas"); uc.width = w; uc.height = h;
      const P = { c: uc, x: uc.getContext("2d") }; P.img = P.x.createImageData(w, h); P.d = P.img.data;
      for (let i = 0; i < N; i++) { const U = UND[Math.min(2, lev[i])], n = 0.85 + hash(i, 7, ns) * 0.3; put(P, i, U[0] * n, U[1] * n, U[2] * n); }
      fillPaint(P, pF, "nonzero", T, 0);
      const sprites = crownSprites(), trees = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 5) for (let q = 0; q < 9; q++) {
        const px = (x + (q % 3 + 0.5) / 3) * T + (rnd() - 0.5) * 7, py = (y + ((q / 3 | 0) + 0.5) / 3) * T + (rnd() - 0.5) * 7;
        const ff = fAt(fF, px, py);
        if (ff < 0.48 || rnd() < (ff < 0.8 ? 0.45 : 0.15)) continue;                   // ragged near the edge
        // species come in stands (broad noise) with some mixing, so a wood isn't an even speckle
        const L = lv(x, y), u = cl((vnoise(px / 110, py / 110, ns + 63) - 0.5) * 1.5 + 0.5) * 0.72 + rnd() * 0.28;
        const sp = TH.trees(L, u);
        const r0 = ((CONIFER(sp) ? 8 : BRANCHY(sp) ? 9 : 9.5) + rnd() * 4) * (ff > 0.9 && rnd() < 0.14 ? 1.45 : 1);    // a few old giants inside
        trees.push([px, py, r0, sp, rnd() * 6 | 0, fAt(fF, px, py + r0 + 6) < 0.5]);
      }
      trees.sort((a, b) => a[1] - b[1]);
      if (OBQ) {
        // standing up: each on its trunk, the crown no higher than a tile above its forest tile's north edge
        cv.trees = [];
        for (const [px, py, r0, sp, v] of trees) {
          const tr = { x: px, y: py, r0, sp, v, cap: py - Math.floor(py / T) * T + T };
          tr.s = opts.tree ? opts.tree(ctx, px, py, r0, sp, v, tr.cap) : null;
          if (tr.s == null) obTree(ctx, tr, true);
          cv.trees.push(tr);
        }
      } else
      for (const [px, py, r0, sp, v, edge] of trees) {
        if (edge) { const bark = sp === 8 ? "#1c1614" : sp === 7 ? "#5a524c" : "#4a3420"; ellipse(ctx, px + 2, py + r0 + 7, 4.5, 2, "rgba(8,10,4,.4)"); line(ctx, px, py + r0 * 0.3, px + 0.5, py + r0 + 7, bark, 2.8); line(ctx, px - 0.7, py + r0 * 0.3, px - 0.5, py + r0 + 6.5, "rgba(150,110,70,.5)", 0.8); }
        const z = r0 / CR;
        ctx.drawImage(sprites[sp][v], px - CO * z, py - CO * z, CS * z, CS * z);
      }
    }
    mark("forest");
    // ---- small things on the ground (one per call, picked by q; x, y on open ground at height L; e: how near an edge)
    function tuft(x, y, n, len, dark, light) {
      ellipse(ctx, x + 0.6, y + 0.6, 3.2, 1.3, "rgba(10,16,6,.2)");
      ctx.lineWidth = 1; ctx.lineCap = "round";
      ctx.strokeStyle = dark; ctx.beginPath();
      for (let k = 0; k < n; k++) { ctx.moveTo(x + (rnd() - 0.5) * 3, y); ctx.lineTo(x + (rnd() - 0.5) * 8, y - len * (0.6 + rnd() * 0.5)); }
      ctx.stroke();
      ctx.strokeStyle = light; ctx.beginPath();
      for (let k = 1; k < n; k++) { ctx.moveTo(x + (rnd() - 0.5) * 3, y); ctx.lineTo(x + (rnd() - 0.5) * 7, y - len * (0.5 + rnd() * 0.5)); }
      ctx.stroke();
    }
    function shrub(x, y, r0, dark, mid, light) {
      ellipse(ctx, x + r0 * 0.4, y + r0 * 0.5, r0 * 1.05, r0 * 0.7, "rgba(6,10,4,.3)");
      circle(ctx, x, y, r0, dark);
      for (let k = 0; k < 4; k++) { const a = rnd() * TAU, d = r0 * 0.42; circle(ctx, x + Math.cos(a) * d - r0 * 0.12, y + Math.sin(a) * d - r0 * 0.16, r0 * (0.38 + rnd() * 0.2), k < 2 ? mid : light); }
    }
    function pebble(x, y, r0, C, m) {
      ellipse(ctx, x + r0 * 0.45, y + r0 * 0.5, r0 * 1.05, r0 * 0.65, "rgba(10,10,8,.28)");
      rock(x, y, r0, `rgb(${C[0] * m | 0},${C[1] * m | 0},${C[2] * m | 0})`, "rgba(20,16,12,.5)");
      if (r0 > 1.8) line(ctx, x - r0 * 0.5, y - r0 * 0.15, x - r0 * 0.05, y - r0 * 0.5, "rgba(255,250,230,.4)", 0.9);
    }
    function crack(x, y, col) {
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x, y);
      let a = rnd() * TAU, px = x, py = y;
      for (let k = 3 + (rnd() * 3 | 0); k > 0; k--) { a += (rnd() - 0.5) * 1.2; px += Math.cos(a) * (4 + rnd() * 5); py += Math.sin(a) * (4 + rnd() * 5); ctx.lineTo(px, py); }
      ctx.stroke();
    }
    // meadow, grassland and stony highland (and their autumn dress: fallen leaves instead of flowers)
    function grassDetail(x, y, L, q, e) {
      const TF = TH.tuft[L], RK = TH.rock[L];
      if (L === 0) {
        if (q < 0.4) tuft(x, y, 5, 8, TF[0], TF[1]);
        else if (q < 0.58) {
          if (TH.leafy) {                                   // fallen leaves
            for (let k = 3 + (rnd() * 5 | 0); k > 0; k--) { const u = rnd(); ctx.fillStyle = u < 0.4 ? "rgba(206,120,40,.8)" : u < 0.7 ? "rgba(174,62,36,.8)" : "rgba(222,178,64,.8)"; ctx.beginPath(); ctx.ellipse(x + (rnd() - 0.5) * 16, y + (rnd() - 0.5) * 12, 1.9, 1, rnd() * 3, 0, TAU); ctx.fill(); }
          } else {                                          // a drift of wildflowers, one colour per neighbourhood
            const u = hash((x / 150) | 0, (y / 150) | 0, ns + 91);
            const col = u < 0.35 ? "rgba(244,240,220,.9)" : u < 0.65 ? "rgba(240,206,84,.9)" : u < 0.85 ? "rgba(190,154,228,.9)" : "rgba(228,100,86,.9)";
            for (let k = 3 + (rnd() * 5 | 0); k > 0; k--) circle(ctx, x + (rnd() - 0.5) * 16, y + (rnd() - 0.5) * 12, 0.9 + rnd() * 0.6, col);
          }
        }
        else if (q < 0.72) { if (e > 0.1) shrub(x, y, 3.5 + rnd() * 3.5, TH.leafy ? "#4a3a16" : "#1e4420", TH.leafy ? "#8a6a2a" : "#3c7234", TH.leafy ? "#c09a40" : "#6aa04e"); else tuft(x, y, 4, 6, TF[0], TF[1]); }
        else if (q < 0.8) pebble(x, y, 1.4 + rnd() * 2.6, RK, 0.95 + rnd() * 0.3);
        else if (q < 0.85) { if (e < 0.2) { ellipse(ctx, x, y, 5 + rnd() * 6, 3 + rnd() * 3, "rgba(34,62,66,.5)"); line(ctx, x - 3, y - 1, x + 2, y - 1, "rgba(180,226,226,.3)", 1); } }      // a puddle
        else if (q < 0.94) { ctx.fillStyle = TH.leafy ? "rgba(70,60,24,.2)" : "rgba(30,70,36,.2)"; ctx.beginPath(); ctx.ellipse(x, y, 7 + rnd() * 9, 4 + rnd() * 5, rnd() * 3, 0, TAU); ctx.fill(); }   // a patch of clover or moss
        else if (e > 0.15) {                                // toadstools under the trees, ferns elsewhere along the edges
          for (let k = 2 + (rnd() * 3 | 0); k > 0; k--) { const mx = x + (rnd() - 0.5) * 9, my = y + (rnd() - 0.5) * 7; circle(ctx, mx + 0.6, my + 0.8, 1.7, "rgba(10,16,6,.3)"); circle(ctx, mx, my, 1.6, rnd() < 0.5 ? "#c8503a" : "#d8c8a0"); circle(ctx, mx - 0.4, my - 0.4, 0.5, "rgba(255,255,255,.8)"); }
        }
      } else if (L === 1) {
        if (q < 0.46) tuft(x, y, 4, 8, TF[0], TF[1]);
        else if (q < 0.6) pebble(x, y, 1.4 + rnd() * 2.8, RK, 0.95 + rnd() * 0.3);
        else if (q < 0.72) { if (e > 0.1) shrub(x, y, 3.2 + rnd() * 3, "#4a4a1e", "#7a7430", "#a8a04a"); else tuft(x, y, 3, 6, TF[0], TF[1]); }
        else if (q < 0.8) {
          if (TH.leafy) for (let k = 3 + (rnd() * 4 | 0); k > 0; k--) { const u = rnd(); ctx.fillStyle = u < 0.5 ? "rgba(196,100,36,.8)" : "rgba(150,50,30,.8)"; ctx.beginPath(); ctx.ellipse(x + (rnd() - 0.5) * 16, y + (rnd() - 0.5) * 12, 1.9, 1, rnd() * 3, 0, TAU); ctx.fill(); }
          else for (let k = 2 + (rnd() * 4 | 0); k > 0; k--) circle(ctx, x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 10, 0.9 + rnd() * 0.5, rnd() < 0.6 ? "rgba(120,150,226,.9)" : "rgba(246,240,224,.9)");   // cornflowers
        }
        else if (q < 0.9) { ctx.fillStyle = "rgba(110,84,50,.2)"; ctx.beginPath(); ctx.ellipse(x, y, 6 + rnd() * 9, 4 + rnd() * 5, rnd() * 3, 0, TAU); ctx.fill(); }      // a bare patch
        else { tuft(x, y, 3, 10, TF[0], TF[1]); circle(ctx, x - 1, y - 10, 1.1, "rgba(226,206,130,.8)"); circle(ctx, x + 2, y - 8, 1, "rgba(226,206,130,.8)"); }      // seed heads
      } else {
        if (q < 0.36) { for (let k = 2 + (rnd() * 4 | 0); k > 0; k--) pebble(x + (rnd() - 0.5) * 12, y + (rnd() - 0.5) * 9, 0.9 + rnd() * 1.5, RK, 0.8 + rnd() * 0.5); }      // gravel
        else if (q < 0.54) pebble(x, y, 2.4 + rnd() * 3.2, RK, 0.95 + rnd() * 0.3);
        else if (q < 0.68) crack(x, y, "rgba(50,42,34,.4)");
        else if (q < 0.82) tuft(x, y, 3, 6, TF[0], TF[1]);
        else if (q < 0.93) { ctx.fillStyle = "rgba(150,160,120,.2)"; ctx.beginPath(); ctx.ellipse(x, y, 5 + rnd() * 7, 3 + rnd() * 4, rnd() * 3, 0, TAU); ctx.fill(); }   // lichen
        else if (e > 0.1) shrub(x, y, 3 + rnd() * 2.5, "#2e3a22", "#4e5e34", "#74844a");
      }
    }
    // desert: ripples in the sand, stones, dry tufts, cracked clay, thorn bushes, the odd bleached bone
    function sandDetail(x, y, L, q, e) {
      const TF = TH.tuft[L], RK = TH.rock[L];
      if (q < 0.3) {
        ctx.strokeStyle = L === 0 ? "rgba(140,100,56,.2)" : "rgba(100,56,34,.2)"; ctx.lineWidth = 1; ctx.lineCap = "round";
        for (let k = 0; k < 3; k++) { const l = 8 + rnd() * 12, oy = k * 4; ctx.beginPath(); ctx.moveTo(x - l, y + oy + 2); ctx.quadraticCurveTo(x, y + oy - 2.5, x + l, y + oy + 1); ctx.stroke(); }
      } else if (q < 0.5) pebble(x, y, 1.3 + rnd() * 3, RK, 0.85 + rnd() * 0.35);
      else if (q < 0.68) tuft(x, y, 4, 7, TF[0], TF[1]);
      else if (q < 0.8) { if (L > 0) crack(x, y, "rgba(84,44,28,.4)"); else { ctx.fillStyle = "rgba(240,216,160,.25)"; ctx.beginPath(); ctx.ellipse(x, y, 8 + rnd() * 10, 3 + rnd() * 3, -0.3, 0, TAU); ctx.fill(); } }
      else if (q < 0.92) { if (e > 0.08) shrub(x, y, 3 + rnd() * 3, "#5a5a2a", "#84803e", "#aaa45c"); }
      else if (q < 0.96 && e > 0.1) {                        // a bleached bone or two
        const a = rnd() * 3; ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        line(ctx, -4, 1, 4, 1, "rgba(60,40,20,.3)", 2.2); line(ctx, -4, 0, 4, 0, "#e8dcc0", 1.8); circle(ctx, -4.4, 0, 1.4, "#e8dcc0"); circle(ctx, 4.4, 0, 1.4, "#e8dcc0");
        ctx.restore();
      } else if (e > 0.12) {                                 // a small cactus clump
        ellipse(ctx, x + 2, y + 2.5, 5, 2.6, "rgba(60,36,16,.3)");
        for (let k = 0; k < 3; k++) { const cx = x + (k - 1) * 3.2, cy = y - (k === 1 ? 2 : 0), rr = k === 1 ? 3 : 2.2; circle(ctx, cx, cy, rr, "#4a6a34", "#263a1a", 0.8); circle(ctx, cx - rr * 0.3, cy - rr * 0.3, rr * 0.4, "#7a9a54"); }
      }
    }
    // ---- themed ground detail: snow and ash
    // snow: soft drifts (white, with a blue shadow on the lee side, bottom-right), sparkles, dead grass poking through,
    // stones with snow caps, animal tracks, twigs, wind ripples
    function snowDetail(x, y, L, q, e) {
      if (q < 0.2) {
        const rx = 9 + rnd() * 20, ry = 3 + rnd() * 5, a = -0.35 + (rnd() - 0.5) * 0.3;
        ctx.fillStyle = "rgba(104,132,176,.16)"; ctx.beginPath(); ctx.ellipse(x + 2.2, y + 2.6, rx, ry, a, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.34)"; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.ellipse(x - rx * 0.15, y - ry * 0.3, rx * 0.6, ry * 0.5, a, 0, TAU); ctx.fill();
      } else if (q < 0.46) {                                 // sparkles
        ctx.fillStyle = "rgba(255,255,255,.9)";
        for (let k = 1 + (rnd() * 3 | 0); k > 0; k--) ctx.fillRect(x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 14, 1.2, 1.2);
        if (rnd() < 0.12) { line(ctx, x - 2.5, y, x + 2.5, y, "rgba(255,255,255,.8)", 0.8); line(ctx, x, y - 2.5, x, y + 2.5, "rgba(255,255,255,.8)", 0.8); }
      } else if (q < (L === 0 ? 0.64 : 0.56)) {              // dead grass poking through, with a dimple of shadow at its foot
        ellipse(ctx, x + 1, y + 0.5, 4, 1.6, "rgba(110,130,160,.25)");
        ctx.strokeStyle = `rgba(${150 + rnd() * 40 | 0},${126 + rnd() * 30 | 0},${70 + rnd() * 20 | 0},.8)`; ctx.lineWidth = 1; ctx.beginPath();
        for (let k = 0; k < 4; k++) { ctx.moveTo(x + (rnd() - 0.5) * 3, y); ctx.lineTo(x + (rnd() - 0.5) * 8, y - 4 - rnd() * 5); } ctx.stroke();
      } else if (q < (L === 2 ? 0.78 : 0.7)) {               // a stone with a cap of snow
        const r0 = 2 + rnd() * 3.5;
        ellipse(ctx, x + r0 * 0.5, y + r0 * 0.5, r0 * 1.1, r0 * 0.7, "rgba(80,100,140,.3)");
        rock(x, y, r0, `rgb(${96 + rnd() * 30 | 0},${102 + rnd() * 30 | 0},${116 + rnd() * 30 | 0})`, "rgba(40,46,60,.6)");
        ctx.fillStyle = "rgba(250,252,255,.95)"; ctx.beginPath(); ctx.ellipse(x - r0 * 0.2, y - r0 * 0.3, r0 * 0.7, r0 * 0.45, -0.4, 0, TAU); ctx.fill();
      } else if (q < 0.76) {                                 // animal tracks: a wandering line of paired prints
        let a = rnd() * TAU, px = x, py = y; ctx.fillStyle = "rgba(96,118,158,.4)";
        for (let k = 5 + (rnd() * 6 | 0); k > 0; k--) {
          const sd = k & 1 ? 1.6 : -1.6;
          ctx.beginPath(); ctx.ellipse(px - Math.sin(a) * sd, py + Math.cos(a) * sd, 1.5, 1, a, 0, TAU); ctx.fill();
          a += (rnd() - 0.5) * 0.5; px += Math.cos(a) * 6; py += Math.sin(a) * 6;
          if (at(Math.floor(px / T), Math.floor(py / T)) !== 0) break;
        }
      } else if (q < 0.82) {                                 // a fallen twig
        const a = rnd() * TAU, l = 5 + rnd() * 6, x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
        line(ctx, x + 1, y + 1, x2 + 1, y2 + 1, "rgba(100,120,160,.3)", 1.2);
        line(ctx, x, y, x2, y2, "rgba(70,56,44,.85)", 1.1);
        line(ctx, x + (x2 - x) * 0.55, y + (y2 - y) * 0.55, x + (x2 - x) * 0.55 + Math.cos(a + 0.8) * l * 0.4, y + (y2 - y) * 0.55 + Math.sin(a + 0.8) * l * 0.4, "rgba(70,56,44,.8)", 0.9);
      } else if (q < 0.92) {                                 // wind ripples: a few pale blue arcs across the wind
        ctx.strokeStyle = "rgba(120,146,188,.22)"; ctx.lineWidth = 1;
        for (let k = 0; k < 3; k++) { const l = 8 + rnd() * 10, oy = k * 3.5; ctx.beginPath(); ctx.moveTo(x - l, y + oy + 2); ctx.quadraticCurveTo(x, y + oy - 2, x + l, y + oy + 1); ctx.stroke(); }
      } else if (L === 2 || rnd() < 0.4) {                   // a patch of wind-scoured ice showing through
        ctx.fillStyle = "rgba(150,186,214,.3)"; ctx.beginPath(); ctx.ellipse(x, y, 6 + rnd() * 8, 3 + rnd() * 3, rnd() * 0.6 - 0.5, 0, TAU); ctx.fill();
        line(ctx, x - 3, y - 1, x + 2, y - 2, "rgba(255,255,255,.5)", 0.8);
      }
    }
    // ash: cinders, obsidian chips with a glint, red scoria, sulfur crusts (more on the highland), cracks (a few still
    // hot: thin orange here, wider in the glow), rare embers and fumaroles
    function ashDetail(x, y, L, q, e) {
      if (q < 0.4) {                                         // cinders
        for (let k = 2 + (rnd() * 4 | 0); k > 0; k--) {
          const v = 18 + rnd() * 30 | 0;
          circle(ctx, x + (rnd() - 0.5) * 12, y + (rnd() - 0.5) * 12, 0.6 + rnd() * 1.1, `rgba(${v},${v * 0.85 | 0},${v * 0.8 | 0},.75)`);
        }
      } else if (q < 0.52) {                                 // an obsidian chip: black glass with a glint
        const r0 = 1.6 + rnd() * 2.6;
        rock(x, y, r0, "#0e0c10", "rgba(0,0,0,.6)");
        line(ctx, x - r0 * 0.5, y - r0 * 0.1, x, y - r0 * 0.5, "rgba(214,220,240,.75)", 0.8);
      } else if (q < 0.66) {                                 // red scoria
        const r0 = 1.5 + rnd() * 3;
        ellipse(ctx, x + r0 * 0.4, y + r0 * 0.4, r0, r0 * 0.7, "rgba(0,0,0,.3)");
        rock(x, y, r0, `rgb(${110 + rnd() * 40 | 0},${46 + rnd() * 18 | 0},${32 + rnd() * 12 | 0})`, "rgba(30,10,6,.6)");
        if (r0 > 2.5) { circle(ctx, x - r0 * 0.2, y - r0 * 0.2, 0.6, "rgba(30,10,8,.7)"); circle(ctx, x + r0 * 0.3, y + r0 * 0.1, 0.5, "rgba(30,10,8,.7)"); }
      } else if (q < (L === 2 ? 0.8 : 0.72)) {               // a sulfur crust: a yellow bloom with paler crystals round it
        if (L < 2 && e < 0.12) return;
        const rx = 4 + rnd() * 7, ry = 2.5 + rnd() * 4, a = rnd() * 3;
        ctx.fillStyle = "rgba(170,150,60,.22)"; ctx.beginPath(); ctx.ellipse(x, y, rx * 1.3, ry * 1.3, a, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(196,176,70,.34)"; ctx.beginPath(); ctx.ellipse(x, y, rx * 0.8, ry * 0.8, a, 0, TAU); ctx.fill();
        for (let k = 0; k < 5; k++) { const b = rnd() * TAU; circle(ctx, x + Math.cos(b) * rx * 0.9, y + Math.sin(b) * ry * 0.9, 0.7 + rnd() * 0.6, "rgba(232,220,130,.6)"); }
      } else if (q < 0.9) {                                  // a crack in the crust; a few of them still glow
        const pth = new Path2D(); let a = rnd() * TAU, px = x, py = y; pth.moveTo(px, py);
        for (let k = 3 + (rnd() * 4 | 0); k > 0; k--) { a += (rnd() - 0.5) * 1.3; px += Math.cos(a) * (4 + rnd() * 5); py += Math.sin(a) * (4 + rnd() * 5); pth.lineTo(px, py); }
        const hot = gx && rnd() < (e > 0.12 ? 0.3 : 0.06);
        ctx.lineCap = "round"; ctx.strokeStyle = "rgba(12,8,8,.6)"; ctx.lineWidth = hot ? 2.4 : 1.1; ctx.stroke(pth);
        if (hot) {
          ctx.strokeStyle = "rgba(255,134,44,.85)"; ctx.lineWidth = 0.9; ctx.stroke(pth);
          gx.lineCap = "round"; gx.strokeStyle = "rgba(255,110,30,.5)"; gx.lineWidth = 5; gx.stroke(pth);
        }
      } else if (q < 0.96) {                                 // ash ripples
        ctx.strokeStyle = "rgba(20,14,12,.22)"; ctx.lineWidth = 1;
        for (let k = 0; k < 2; k++) { const l = 7 + rnd() * 9, oy = k * 4; ctx.beginPath(); ctx.moveTo(x - l, y + oy + 2); ctx.quadraticCurveTo(x, y + oy - 2, x + l, y + oy + 1); ctx.stroke(); }
      } else if (q < 0.985) {                                // a lone ember
        circle(ctx, x, y, 1, "rgba(255,170,70,.9)"); ember(x, y, 9, 0.5);
      } else if (e > 0.08) {                                 // a fumarole: a dark vent ringed with sulfur, faintly lit from below
        ellipse(ctx, x, y, 6.5, 4.6, "rgba(206,188,84,.35)"); ellipse(ctx, x, y, 4.4, 3, "rgba(60,44,30,.8)");
        ellipse(ctx, x + 0.4, y + 0.4, 2.6, 1.7, "#0a0606"); circle(ctx, x + 0.4, y + 0.6, 0.9, "rgba(255,120,40,.8)");
        ember(x, y, 14, 0.45);
      }
    }
    // ---- lava: a scorched band and a bank of black crust; the lava itself runs from dark red at the shore through
    // orange to a yellow core with depth, banded by its flow; plates of dark crust float on it with glowing seams, and
    // the shore line burns bright. Far from any shore (a lava sea) it has crusted over: dark plates with a web of
    // glowing cracks, so a big body frames the land instead of outshining it. The glow layer gets the pools blurred
    // twice (tight and wide) as their halo.
    function lavaPools(fW, sW, sF, pW, pBank, pWet, dW) {
      const PB = paint(), PL = paint(), PC = paint(), cr = new Float32Array(nw * nh), farF = new Float32Array(nw * nh), PG = gx && paint();
      const R0 = [74, 10, 6, 176, 36, 8, 234, 98, 16, 255, 204, 92], ST = [0, 0.3, 0.7, 1];
      let anyFar = false;
      for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
        const q = j * nw + i, f = fW[q];
        if (f < 0.05) { cr[q] = 1; continue; }
        const dT = dW[q] / TQ, far = dT < 3 ? 0 : dT > 5.5 ? 1 : (dT - 3) / 2.5;         // tiles from the shore; the open sea
        const n = vnoise(i / 9, j / 9, ns + 33) - 0.5;
        if (f < 0.6) put(PB, q, 30 + n * 22, 23 + n * 14, 21 + n * 12);
        const dd = cl(dT / 3.4), n2 = far < 1 ? fbm(i / 5.5, j / 5.5, ns + 71) : 0.5;
        const k = cl(dd * dd * (3 - 2 * dd) * 0.8 + 0.09 * Math.sin(dd * 13 + n * 9) + n * 0.25) * (1 - far * 0.5);
        let e = k < ST[1] ? 0 : k < ST[2] ? 1 : 2; const u = (k - ST[e]) / (ST[e + 1] - ST[e]); e *= 3;
        let r = mix(R0[e], R0[e + 3], u), g = mix(R0[e + 1], R0[e + 4], u), b = mix(R0[e + 2], R0[e + 5], u);
        const m = 0.7 + (far < 1 ? n2 : 0.5 + n) * 0.6;
        if (far > 0) {
          // the open sea: whole crust painted here (no plates to outline), split by winding veins that still glow
          const web = Math.abs(vnoise(i / 8.5, j / 8.5, ns + 75) * 0.8 + vnoise(i / 3.3, j / 3.3, ns + 77) * 0.2 - 0.5), v = web > 0.1 ? 0 : 1 - web / 0.1, hot = v * v * v;
          r += (34 * m + (255 - 34 * m) * hot - r) * far; g += (23 * m + (150 - 23 * m) * hot - g) * far; b += (22 * m + (44 - 22 * m) * hot * 0.8 - b) * far;
          farF[q] = far; anyFar = true;
          if (PG && hot > 0.05) { const o = q * 4; PG.d[o] = 255; PG.d[o + 1] = 140; PG.d[o + 2] = 40; PG.d[o + 3] = 150 * hot * far; }
        }
        put(PL, q, r, g, b);
        // crust plates: more of them near the shore, few over a hot core; beyond the shore the crust carries on (so the
        // plates' outline never runs along the bank), and towards the open sea they give way to the painted crust
        cr[q] = (f < 0.42 ? 1 : n2 + 0.2 * (1 - dd) - 0.12 * dd) * (1 - far);
        put(PC, q, 34 * m, 23 * m, 22 * m);
      }
      ctx.globalAlpha = 0.55; fillPaint(PB, pWet); ctx.globalAlpha = 1; fillPaint(PB, pBank);
      fillPaint(PL, pW);
      const sC = [], pC = tcontour(cr, nw, nh, s, 0.6, sC);
      ctx.save(); ctx.clip(pW);
      // flow lines: broken streaks following the shore
      strokeSegs(sF, (q) => vnoise(sF[q] / 14, sF[q + 1] / 14, ns + 73) > 0.5, "rgba(255,196,90,.35)", 1.4);
      ctx.save(); ctx.translate(1.5, 2); ctx.fillStyle = "rgba(255,150,50,.55)"; ctx.fill(pC); ctx.restore();          // the seam's hot underside
      fillPaint(PC, pC);
      strokeSegs(sC, (q) => sC[q + 4] * LX + sC[q + 5] * LY > 0.2, "rgba(120,84,70,.55)", 1, -1.2);                      // plates' lit edges
      strokeSegs(sC, null, "rgba(255,176,64,.9)", 1.3, 0.6);                                                               // glowing seams
      strokeSegs(sW, null, "rgba(255,206,96,.85)", 1.8, -0.8);                                                             // the shore burns bright
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 2 && rnd() < 0.3) {                        // bubbles and bright spatters
        const px = (x + rnd()) * T, py = (y + rnd()) * T;
        if (dW[(y * TQ + 2) * nw + x * TQ + 2] > 3 * TQ || fAt(cr, px, py) > 0.55 || fAt(dW, px, py) < 2) continue;
        const r0 = 1.2 + rnd() * 2.2;
        circle(ctx, px, py, r0 + 1, "rgba(120,30,6,.35)"); circle(ctx, px, py, r0, "rgba(255,226,130,.8)"); circle(ctx, px - r0 * 0.3, py - r0 * 0.3, r0 * 0.4, "rgba(255,255,220,.9)");
      }
      ctx.restore();
      strokeSegs(sW, null, "rgba(10,6,6,.55)", 1.2, 1.2);                                                                  // the crust's lip over the lava
      if (gx) {
        gx.save();
        gx.filter = `blur(${7 * GS}px)`; gx.fillStyle = "rgba(255,112,30,.34)"; gx.fill(pW);
        gx.filter = `blur(${34 * GS}px)`; gx.fillStyle = "rgba(255,70,12,.3)"; gx.fill(pW);
        gx.filter = "none";
        // the plates stay dark; their seams glow
        gx.save(); gx.clip(pW); gx.globalCompositeOperation = "destination-out"; gx.fillStyle = "rgba(0,0,0,.6)"; gx.fill(pC); gx.restore();
        const seam = new Path2D(); for (let q = 0; q < sC.length; q += 6) { seam.moveTo(sC[q], sC[q + 1]); seam.lineTo(sC[q + 2], sC[q + 3]); }
        gx.save(); gx.clip(pW); gx.strokeStyle = "rgba(255,150,50,.5)"; gx.lineWidth = 5; gx.lineCap = "round"; gx.stroke(seam); gx.restore();
        if (anyFar) {                                         // the crusted sea is dark; only its veins glow
          gx.save(); gx.globalCompositeOperation = "destination-out"; gx.filter = `blur(${10 * GS}px)`; gx.fillStyle = "rgba(0,0,0,.9)"; gx.fill(tcontour(farF, nw, nh, s, 0.5, null)); gx.restore();
          PG.x.putImageData(PG.img, 0, 0); gx.drawImage(PG.c, -s / 2, -s / 2, nw * s, nh * s);
        }
        gx.restore();
      }
    }
    // ---- ice: a snowy bank, ice from pale cyan at the shore to deep blue with depth, frost streaks, cracks (a dark
    // line with a light one beside it), snow lying near the edges and a bright rim
    function icePools(fW, sW, sF, pW, pBank, pWet, dW) {
      const PB = paint(), PI = paint(), BANK = TH.bank, SH = TH.shallow, DP = TH.deep;
      for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
        const q = j * nw + i, f = fW[q];
        if (f < 0.05) continue;
        const L = lvNode(i, j), n = fbm(i / 9, j / 9, ns + 33) - 0.5, B = BANK[L];
        put(PB, q, B[0] + n * 14, B[1] + n * 12, B[2] + n * 8);
        const dd = cl(dW[q] / TQ / 2), k = cl(dd * dd * (3 - 2 * dd) + n * 0.5), S = SH[L], D = DP[L];
        // cloudy white blooms where air is trapped in the ice
        const m = cl((fbm(i / 4, j / 4, ns + 37) - 0.58) * 4) * 0.45;
        put(PI, q, mix(mix(S[0], D[0], k), 236, m), mix(mix(S[1], D[1], k), 244, m), mix(mix(S[2], D[2], k), 250, m));
      }
      ctx.globalAlpha = 0.5; fillPaint(PB, pWet); ctx.globalAlpha = 1; fillPaint(PB, pBank);
      fillPaint(PI, pW);
      ctx.save(); ctx.clip(pW);
      ctx.save(); ctx.translate(2.5, 3.5); ctx.fillStyle = "rgba(40,70,110,.3)"; ctx.fill(outside(pW), "evenodd"); ctx.restore();    // the bank's shadow
      const dark = new Path2D(), light = new Path2D();
      const run = (px, py, a, n) => {                       // a crack, forking now and then
        dark.moveTo(px, py); light.moveTo(px + 1, py + 1);
        for (; n > 0; n--) {
          a += (rnd() - 0.5) * 0.9; px += Math.cos(a) * (6 + rnd() * 8); py += Math.sin(a) * (6 + rnd() * 8);
          dark.lineTo(px, py); light.lineTo(px + 1, py + 1);
          if (n > 2 && rnd() < 0.22) { run(px, py, a + (rnd() < 0.5 ? 0.9 : -0.9), n >> 1); dark.moveTo(px, py); light.moveTo(px + 1, py + 1); }
        }
      };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 2) {
        if (rnd() < 0.3) {                                  // frost streaks, all along the wind
          const px = (x + rnd()) * T, py = (y + rnd()) * T, L = 12 + rnd() * 30;
          ctx.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.14})`; ctx.beginPath(); ctx.ellipse(px, py, L, 1 + rnd() * 1.6, -0.42 + (rnd() - 0.5) * 0.2, 0, TAU); ctx.fill();
        }
        if (rnd() < 0.085) run((x + rnd()) * T, (y + rnd()) * T, rnd() * TAU, 5 + (rnd() * 8 | 0));
      }
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1; ctx.stroke(light);
      ctx.strokeStyle = "rgba(44,84,128,.55)"; ctx.lineWidth = 1; ctx.stroke(dark);
      for (let q = 0; q < sW.length; q += 6) {              // snow blown onto the ice near the edges
        if (rnd() > 0.3) continue;
        const d = 3 + rnd() * 16, px = segs2mx(sW, q) - sW[q + 4] * d, py = segs2my(sW, q) - sW[q + 5] * d, rx = 5 + rnd() * 9, ry = 2.5 + rnd() * 3.5;
        ctx.fillStyle = "rgba(70,110,160,.22)"; ctx.beginPath(); ctx.ellipse(px + 1.5, py + 1.8, rx, ry, -0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(248,251,255,.8)"; ctx.beginPath(); ctx.ellipse(px, py, rx, ry, -0.3, 0, TAU); ctx.fill();
      }
      strokeSegs(sW, null, "rgba(60,104,150,.3)", 1.2, -3);                                                      // the ice's thickness at the edge
      strokeSegs(sW, null, "rgba(255,255,255,.8)", 2.2);                                                         // bright rim
      ctx.restore();
    }
    // ---- bridges: each group of deck tiles becomes one straight deck. It spans along the axis whose ends touch land
    // (found from where the group meets land and where it meets water), runs a little onto both banks, throws a shadow
    // on the water and is built in the theme's style: wooden planks on beams and posts, stone with parapets (snow on
    // top in snowy themes), or riveted iron plates. Over lava the glow is cut out under the deck.
    function bridges() {
      const seen = new Uint8Array(N), D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i0 = 0; i0 < N; i0++) {
        if (ter[i0] !== 6 || seen[i0]) continue;
        const tiles = [i0]; seen[i0] = 1;
        for (let hd = 0; hd < tiles.length; hd++) {
          const i = tiles[hd], x = i % w, y = (i / w) | 0;
          for (const [dx, dy] of D4) { if (at(x + dx, y + dy) !== 6) continue; const j = (y + dy) * w + x + dx; if (!seen[j]) { seen[j] = 1; tiles.push(j); } }
        }
        let mx = 0, my = 0;
        for (const i of tiles) { mx += i % w + 0.5; my += ((i / w) | 0) + 0.5; }
        mx /= tiles.length; my /= tiles.length;
        // the deck's two sides are where it meets water. A slanted side is a staircase of tile edges whose outward
        // normals add up to the side's own normal: so count the water edges facing each way (how slanted), and see
        // whether the edges facing +x lie on the same side as those facing +y (which way it slants)
        const E = [0, 0, 0, 0], PX = [0, 0, 0, 0], PY = [0, 0, 0, 0], LC = [0, 0, 0];
        for (const i of tiles) {
          const x = i % w, y = (i / w) | 0;
          for (let k = 0; k < 4; k++) {
            const c = at(x + D4[k][0], y + D4[k][1]); if (c === 6 || c < 0) continue;
            const px = x + 0.5 + D4[k][0] * 0.5 - mx, py = y + 0.5 + D4[k][1] * 0.5 - my;
            if (c === 2) { E[k]++; PX[k] += px; PY[k] += py; } else { LC[0] += px * px; LC[1] += px * py; LC[2] += py * py; }
          }
        }
        const Ex = E[0] + E[1], Ey = E[2] + E[3];
        let ang;
        if (Ex + Ey === 0) ang = 0.5 * Math.atan2(2 * LC[1], LC[0] - LC[2]);     // no water beside it: along the spread of its land ends
        else {
          const sideX = E[0] ? [PX[0] / E[0], PY[0] / E[0]] : E[1] ? [-PX[1] / E[1], -PY[1] / E[1]] : [0, 0];
          const sideY = E[2] ? [PX[2] / E[2], PY[2] / E[2]] : E[3] ? [-PX[3] / E[3], -PY[3] / E[3]] : [0, 0];
          const sg = sideX[0] * sideY[0] + sideX[1] * sideY[1] >= 0 ? 1 : -1;
          ang = Math.atan2(Ex, -sg * Ey);                                         // along the sides: the normal (Ex, sg Ey) turned a quarter
        }
        const q4 = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(ang - q4) < 0.2) ang = q4;      // nearly straight: make it so
        const dx = Math.cos(ang), dy = Math.sin(ang);
        let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
        for (const i of tiles) { const px = i % w + 0.5 - mx, py = ((i / w) | 0) + 0.5 - my, u = px * dx + py * dy, v = py * dx - px * dy; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
        const Ld = (u1 - u0 + 1 + 1.6) * T, Wd = Math.max(T * 0.9, (v1 - v0 + 0.9) * T);
        const cx = (mx + dx * (u0 + u1) / 2 - dy * (v0 + v1) / 2) * T, cy = (my + dy * (u0 + u1) / 2 + dx * (v0 + v1) / 2) * T;
        const sox = (5 * dx + 7 * dy), soy = (7 * dx - 5 * dy);                 // the shadow's offset (down-right) in the deck's own frame
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
        deck(TH.bridge, Ld, Wd, sox, soy);
        ctx.restore();
        if (gx) { gx.save(); gx.translate(cx, cy); gx.rotate(ang); gx.globalCompositeOperation = "destination-out"; gx.fillStyle = "rgba(0,0,0,.92)"; gx.fillRect(-Ld / 2, -Wd / 2 - 3, Ld, Wd + 6); gx.restore(); }
      }
    }
    // one deck in its own frame: x along the span (-L/2..L/2), y across (-W/2..W/2)
    function deck(style, L, W, sox, soy) {
      const x0 = -L / 2, y0 = -W / 2;
      ctx.fillStyle = TH.water === "lava" ? "rgba(20,4,0,.4)" : "rgba(6,14,16,.36)"; ctx.fillRect(x0 + sox, y0 + soy, L, W);
      if (style === "stone") {
        // piers with pointed cutwaters showing either side, the paved roadway, and a parapet along each edge
        const np = Math.max(1, Math.round((L - 2.4 * T) / (2.2 * T)));
        for (let k = 0; k < np; k++) {
          const px = x0 + 1.2 * T + (L - 2.4 * T) * (np === 1 ? 0.5 : k / (np - 1));
          for (const sd of [-1, 1]) {
            ctx.beginPath(); ctx.moveTo(px - 7, sd * (W / 2 - 1)); ctx.lineTo(px, sd * (W / 2 + 8)); ctx.lineTo(px + 7, sd * (W / 2 - 1)); ctx.closePath();
            ctx.fillStyle = sd * soy > 0 ? "#5c5e62" : "#8c8e90"; ctx.fill(); ctx.strokeStyle = "rgba(20,22,26,.6)"; ctx.lineWidth = 1; ctx.stroke();
          }
        }
        ctx.fillStyle = "#86868a"; ctx.fillRect(x0, y0, L, W);
        for (let yy = y0 + 5, r = 0; yy < -y0 - 5; yy += 7, r++) {                   // paving courses, joints staggered
          for (let xx = x0 - (r & 1 ? 7 : 0); xx < -x0;) {
            const bw = 11 + rnd() * 6, v = 118 + rnd() * 34 | 0, xa = Math.max(x0, xx), xb = Math.min(-x0, xx + bw);
            ctx.fillStyle = `rgb(${v},${v},${v + 5})`; ctx.fillRect(xa + 0.5, yy + 0.5, xb - xa - 1, Math.min(6, -y0 - 5 - yy));
            xx += bw;
          }
        }
        const g = ctx.createLinearGradient(0, y0, 0, -y0);                           // worn lighter down the middle
        g.addColorStop(0, "rgba(0,0,0,.14)"); g.addColorStop(0.5, "rgba(255,250,235,.1)"); g.addColorStop(1, "rgba(0,0,0,.2)");
        ctx.fillStyle = g; ctx.fillRect(x0, y0, L, W);
        for (const sd of [-1, 1]) {
          const py = sd < 0 ? y0 : -y0 - 5;
          ctx.fillStyle = "rgba(10,10,14,.3)"; ctx.fillRect(x0, sd < 0 ? y0 + 5 : -y0 - 8, L, 3);           // the parapet's shadow on the road
          ctx.fillStyle = "#a9a8a2"; ctx.fillRect(x0, py, L, 5);
          ctx.fillStyle = "rgba(255,255,250,.35)"; ctx.fillRect(x0, py, L, 1.2);
          ctx.fillStyle = "rgba(30,30,36,.4)"; for (let xx = x0 + 6; xx < -x0; xx += 9) ctx.fillRect(xx, py, 1, 5);
          ctx.strokeStyle = "rgba(24,24,30,.7)"; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, py + 0.5, L - 1, 4);
        }
        if (TH.snowy) {
          for (const sd of [-1, 1]) for (let xx = x0 + 2; xx < -x0 - 4;) {          // snow lying on the parapets and drifted against them
            const l = 6 + rnd() * 16;
            if (rnd() < 0.8) { ctx.fillStyle = "rgba(250,252,255,.95)"; ctx.beginPath(); ctx.ellipse(xx + l / 2, sd * (W / 2 - 2.5), l / 2, 2.6, 0, 0, TAU); ctx.fill(); }
            if (rnd() < 0.5) { ctx.fillStyle = "rgba(244,248,255,.7)"; ctx.beginPath(); ctx.ellipse(xx + l / 2, sd * (W / 2 - 8), l / 2, 2.2 + rnd() * 2, 0, 0, TAU); ctx.fill(); }
            xx += l + rnd() * 6;
          }
          ctx.fillStyle = "rgba(240,246,255,.5)";
          for (let k = L * W / 260; k > 0; k--) { ctx.beginPath(); ctx.ellipse(x0 + rnd() * L, (rnd() - 0.5) * (W - 16), 2 + rnd() * 5, 1 + rnd() * 2, 0, 0, TAU); ctx.fill(); }
        }
      } else if (style === "iron") {
        // riveted plates between two girders, brass-trimmed, with a grating down the middle
        ctx.fillStyle = "#3e4046"; ctx.fillRect(x0, y0, L, W);
        for (let xx = x0, r = 0; xx < -x0; xx += 16, r++) {
          const v = r & 1 ? 74 : 66; ctx.fillStyle = `rgb(${v + rnd() * 8 | 0},${v + 3 + rnd() * 8 | 0},${v + 9 + rnd() * 8 | 0})`;
          ctx.fillRect(xx + 0.5, y0 + 5, Math.min(15, -x0 - xx - 0.5), W - 10);
        }
        ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1; ctx.beginPath();                      // chequer-plate tread
        for (let xx = x0 - W; xx < -x0; xx += 5) { ctx.moveTo(Math.max(x0, xx), y0 + 5 + Math.max(0, x0 - xx)); ctx.lineTo(Math.min(-x0, xx + W - 10), y0 + 5 + Math.min(W - 10, -x0 - xx)); }
        ctx.stroke();
        const gw = Math.min(9, W * 0.22);                                                                   // the grating
        ctx.fillStyle = "#17181c"; ctx.fillRect(x0 + 10, -gw / 2, L - 20, gw);
        if (TH.water === "lava") { const g = ctx.createLinearGradient(0, -gw / 2, 0, gw / 2); g.addColorStop(0, "rgba(255,90,20,.1)"); g.addColorStop(0.5, "rgba(255,120,30,.5)"); g.addColorStop(1, "rgba(255,90,20,.1)"); ctx.fillStyle = g; ctx.fillRect(x0 + 10, -gw / 2, L - 20, gw); }
        ctx.fillStyle = "rgba(96,100,110,.9)"; for (let xx = x0 + 12; xx < -x0 - 10; xx += 3) ctx.fillRect(xx, -gw / 2, 1, gw);
        ctx.strokeStyle = "#0c0c10"; ctx.lineWidth = 1; ctx.strokeRect(x0 + 10, -gw / 2, L - 20, gw);
        ctx.fillStyle = "rgba(190,196,206,.55)";                                                            // rivets at the plates' corners
        for (let xx = x0 + 2; xx < -x0; xx += 16) for (const yy of [y0 + 7.5, -gw / 2 - 3, gw / 2 + 3, -y0 - 7.5]) { ctx.fillRect(xx, yy - 0.7, 1.4, 1.4); ctx.fillRect(xx + 11, yy - 0.7, 1.4, 1.4); }
        for (const sd of [-1, 1]) {
          const py = sd < 0 ? y0 : -y0 - 5;
          ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(x0, sd < 0 ? y0 + 5 : -y0 - 8, L, 3);
          ctx.fillStyle = "#2a2b30"; ctx.fillRect(x0, py, L, 5);
          ctx.fillStyle = "#565962"; ctx.fillRect(x0, py + 1, L, 1.2);
          ctx.fillStyle = "#b08a3c"; ctx.fillRect(x0, sd < 0 ? py + 4.2 : py, L, 0.9);
          ctx.fillStyle = "#c9a85a"; for (let xx = x0 + 3; xx < -x0; xx += 7) ctx.fillRect(xx, py + 2.6, 1.3, 1.3);
          ctx.strokeStyle = "#0c0c10"; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, py + 0.5, L - 1, 4);
          for (let xx = x0 + 14; xx < -x0 - 8; xx += 2 * T) { ctx.fillStyle = "#26272c"; ctx.fillRect(xx - 3, sd < 0 ? y0 - 4 : -y0, 6, 4); ctx.strokeRect(xx - 2.5, (sd < 0 ? y0 - 4 : -y0) + 0.5, 5, 3); }   // brackets
        }
      } else {
        // wood: posts either side, two beams, planks laid across (each its own brown), worn pale down the middle
        for (let xx = x0 + 9; xx <= -x0 - 6; xx += 26) for (const sd of [-1, 1]) {
          circle(ctx, xx + 1.5, sd * (W / 2 + 1.5) + 2, 3.8, "rgba(6,12,10,.35)");
          circle(ctx, xx, sd * (W / 2 + 1.5), 3.6, "#4a3622", "#1c130a", 1); circle(ctx, xx - 0.8, sd * (W / 2 + 1.5) - 0.8, 1.6, "#77603e");
        }
        ctx.fillStyle = "#2e2114"; ctx.fillRect(x0, y0, L, W);
        for (let xx = x0; xx < -x0;) {
          const pw = Math.min(-x0 - xx, 5 + rnd() * 2.6), t = rnd(), jut = rnd() * 1.6;
          ctx.fillStyle = `rgb(${mix(122, 168, t) | 0},${mix(90, 128, t) | 0},${mix(54, 80, t) | 0})`;
          ctx.fillRect(xx + 0.4, y0 + 1 - jut, pw - 0.8, W - 2 + jut + rnd() * 1.6);
          if (rnd() < 0.3) { ctx.fillStyle = "rgba(50,34,18,.35)"; ctx.fillRect(xx + pw * 0.3, y0 + 2 + rnd() * W * 0.6, 0.8, 4 + rnd() * W * 0.3); }      // grain
          xx += pw;
        }
        const g = ctx.createLinearGradient(0, y0, 0, -y0);
        g.addColorStop(0, "rgba(20,12,4,.22)"); g.addColorStop(0.5, "rgba(250,236,200,.13)"); g.addColorStop(1, "rgba(20,12,4,.3)");
        ctx.fillStyle = g; ctx.fillRect(x0, y0, L, W);
        for (const sd of [-1, 1]) {                                                 // the kerb beams, nailed down
          const py = sd < 0 ? y0 + 1.5 : -y0 - 5;
          ctx.fillStyle = "rgba(14,8,2,.3)"; ctx.fillRect(x0, py + (sd < 0 ? 3.5 : -2), L, 2.5);
          ctx.fillStyle = "#6a4c2c"; ctx.fillRect(x0 - 2, py, L + 4, 3.5);
          ctx.fillStyle = "rgba(240,214,160,.4)"; ctx.fillRect(x0 - 2, py, L + 4, 1);
          ctx.strokeStyle = "rgba(24,14,6,.75)"; ctx.lineWidth = 0.8; ctx.strokeRect(x0 - 2, py, L + 4, 3.5);
          ctx.fillStyle = "rgba(20,14,10,.8)"; for (let xx = x0 + 4; xx < -x0; xx += 13) ctx.fillRect(xx, py + 1.2, 1.2, 1.2);
        }
      }
    }
    // ---- ambient decor: relics of older times lying about, always near an edge (never out on open ground, never on
    // a tile next to anything impassable), at most one per six-tile square, muted so nothing reads as a unit, a
    // resource or a building: ruined wall corners, half-buried cogs, pipes, bones, mushroom rings, standing stones,
    // cart wheels, fallen logs and lamp posts, picked to suit the theme
    function decor() {
      const kinds = TH.detail === "snow" ? ["ruin", "cog", "bones", "log", "stones", "lamp"] : TH.detail === "ash" ? ["ruin", "cog", "pipe", "bones", "bones", "lamp"]
        : TH.detail === "sand" ? ["ruin", "bones", "cog", "pipe", "wheel", "bones"] : ["ruin", "cog", "ring", "stones", "wheel", "log", "lamp", "ring"];
      const stone = TH.rock, CELL = 6;
      const cap = (x, y, rx, ry) => { if (TH.snowy) { ctx.fillStyle = "rgba(250,252,255,.9)"; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); } };
      for (let cy = 0; cy < h; cy += CELL) for (let cx = 0; cx < w; cx += CELL) {
        if (rnd() < 0.42) continue;
        let tx = -1, ty = -1;
        for (let k = 0; k < 16 && tx < 0; k++) {
          const x = cx + (rnd() * CELL | 0), y = cy + (rnd() * CELL | 0); let ok = x > 1 && y > 1 && x < w - 2 && y < h - 2;
          for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) !== 0) { ok = false; break; }
          if (!ok) continue;
          const e = pAny[y * w + x]; if (e > 0.05 && e < 0.4) { tx = x; ty = y; }
        }
        if (tx < 0) continue;
        const x = (tx + 0.5) * T, y = (ty + 0.5) * T, L = Math.min(2, lv(tx, ty)), C = stone[L], kind = kinds[rnd() * kinds.length | 0], a = rnd() * TAU;
        const sc = (m) => `rgb(${C[0] * m | 0},${C[1] * m | 0},${C[2] * m | 0})`;
        ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 0.88;
        if (kind === "ruin") {
          // the corner of a wall: two runs of worn blocks, some fallen, rubble at their feet
          ctx.rotate((a % 1.2) - 0.6);
          for (const [dx, dy, n] of [[1, 0, 3 + (rnd() * 3 | 0)], [0, 1, 2 + (rnd() * 3 | 0)]]) for (let k = 0; k < n; k++) {
            if (k && rnd() < 0.2) continue;
            const bx = -14 + dx * k * 10 + (rnd() - 0.5) * 1.5, by = -10 + dy * k * 10 + (rnd() - 0.5) * 1.5, bw = dx ? 9.5 : 7, bh = dx ? 7 : 9.5, m = 0.85 + rnd() * 0.4;
            ctx.fillStyle = "rgba(8,8,6,.3)"; ctx.fillRect(bx + 2.5, by + 3, bw, bh);
            ctx.fillStyle = sc(m); ctx.fillRect(bx, by, bw, bh);
            ctx.fillStyle = "rgba(255,250,235,.22)"; ctx.fillRect(bx, by, bw, 1.5); ctx.fillRect(bx, by, 1.5, bh);
            ctx.strokeStyle = "rgba(16,14,10,.55)"; ctx.lineWidth = 0.8; ctx.strokeRect(bx, by, bw, bh);
            cap(bx + bw / 2 - 1, by + bh / 2 - 1, bw * 0.4, bh * 0.3);
          }
          for (let k = 0; k < 6; k++) { const px = (rnd() - 0.3) * 30, py = (rnd() - 0.3) * 26; rock(px, py, 1 + rnd() * 2, sc(0.8 + rnd() * 0.4), "rgba(16,14,10,.5)"); }
        } else if (kind === "cog") {
          // a great cog half sunk in the ground: only an arc of it shows above a mound of earth
          const r0 = 11 + rnd() * 6; ctx.rotate(a);
          ctx.save(); ctx.beginPath(); ctx.rect(-r0 - 6, -r0 - 6, 2 * r0 + 12, r0 + 6); ctx.clip();
          ctx.translate(2, 2.5); gear(ctx, 0, 0, r0, 9, 0.2, "rgba(8,8,6,.3)", "rgba(8,8,6,.3)"); ctx.translate(-2, -2.5);
          gear(ctx, 0, 0, r0, 9, 0.2, TH.snowy ? "#6c6a62" : "#6e6044", "#3a3226");
          ctx.strokeStyle = "rgba(230,214,170,.25)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r0 * 0.72, Math.PI * 1.1, Math.PI * 1.6); ctx.stroke();
          ctx.restore();
          const D = BIO[L].dirt; ctx.fillStyle = `rgba(${D[0] * 0.8 | 0},${D[1] * 0.8 | 0},${D[2] * 0.8 | 0},.9)`; ctx.beginPath(); ctx.ellipse(0, 0.5, r0 + 5, 3.2, 0, 0, TAU); ctx.fill();
        } else if (kind === "pipe") {
          const l = 12 + rnd() * 10; ctx.rotate(a); ctx.lineCap = "butt";
          line(ctx, -l + 2, 3, l + 2, 3, "rgba(8,8,6,.3)", 6);
          line(ctx, -l, 0, l, 0, "#54463a", 6); line(ctx, -l, -1.5, l, -1.5, "rgba(214,180,140,.3)", 1.4); line(ctx, -l, 2.2, l, 2.2, "rgba(10,8,6,.35)", 1.4);
          for (const fx of [-l * 0.3, l * 0.55]) line(ctx, fx, -4.2, fx, 4.2, "#3c322a", 2.6);
          ellipse(ctx, l, 0, 2, 3, "#14100c");
          const D = BIO[L].dirt; ctx.fillStyle = `rgba(${D[0] * 0.8 | 0},${D[1] * 0.8 | 0},${D[2] * 0.8 | 0},.9)`; ctx.beginPath(); ctx.ellipse(-l, 0.5, 5, 6, 0, 0, TAU); ctx.fill();
        } else if (kind === "bones") {
          // the ribs of some great beast, and its skull a little way off
          ctx.rotate(a); const bone = TH.detail === "ash" ? "#a89c88" : "#d6ccb2";
          line(ctx, -13, 1.5, 13, 1.5, "rgba(8,8,6,.25)", 2); line(ctx, -13, 0, 13, 0, bone, 1.8);
          ctx.strokeStyle = bone; ctx.lineWidth = 1.5; ctx.lineCap = "round";
          for (let k = -2; k <= 2; k++) { const rx = k * 5, hh = 9 - Math.abs(k) * 1.5; ctx.beginPath(); ctx.moveTo(rx, 0); ctx.quadraticCurveTo(rx + 3.5, -hh * 0.7, rx + 1, -hh); ctx.stroke(); ctx.beginPath(); ctx.moveTo(rx, 0); ctx.quadraticCurveTo(rx + 3.5, hh * 0.7, rx + 1, hh); ctx.stroke(); }
          ellipse(ctx, 18.5, 1.5, 4.5, 3.4, "rgba(8,8,6,.25)"); ellipse(ctx, 18, 0, 4.2, 3.2, bone, "rgba(40,34,24,.5)", 0.7); circle(ctx, 19.2, -1.2, 0.9, "#2a241a"); circle(ctx, 19.2, 1.2, 0.9, "#2a241a");
        } else if (kind === "ring") {
          // a ring of toadstools
          const r0 = 9 + rnd() * 5, n = 8 + (rnd() * 4 | 0);
          for (let k = 0; k < n; k++) {
            if (rnd() < 0.15) continue;
            const b = k / n * TAU + rnd() * 0.3, mx = Math.cos(b) * r0, my = Math.sin(b) * r0 * 0.85, rr = 1.5 + rnd() * 1.3;
            circle(ctx, mx + 0.8, my + 1, rr, "rgba(8,12,4,.3)"); circle(ctx, mx, my, rr, TH.leafy ? "#b08a4a" : "#b8a078", "rgba(50,34,20,.6)", 0.6); circle(ctx, mx - rr * 0.3, my - rr * 0.3, rr * 0.35, "rgba(255,250,235,.6)");
          }
        } else if (kind === "stones") {
          // a small ring of standing stones, one fallen
          const r0 = 12 + rnd() * 4, n = 5 + (rnd() * 2 | 0);
          for (let k = 0; k < n; k++) {
            const b = k / n * TAU + a, mx = Math.cos(b) * r0, my = Math.sin(b) * r0 * 0.8;
            if (k === 1) { ctx.fillStyle = "rgba(8,8,6,.28)"; ctx.fillRect(mx - 4, my + 1, 10, 4); ctx.fillStyle = sc(0.95); ctx.fillRect(mx - 5, my - 1, 10, 4); ctx.strokeStyle = "rgba(16,14,10,.5)"; ctx.lineWidth = 0.7; ctx.strokeRect(mx - 5, my - 1, 10, 4); continue; }
            ellipse(ctx, mx + 2.5, my + 2, 4, 2.2, "rgba(8,8,6,.3)");
            ctx.beginPath(); ctx.moveTo(mx - 2.6, my + 1); ctx.lineTo(mx - 2, my - 6); ctx.lineTo(mx + 0.5, my - 7.5); ctx.lineTo(mx + 2.6, my - 5.5); ctx.lineTo(mx + 2.8, my + 1); ctx.closePath();
            const g = ctx.createLinearGradient(mx - 3, 0, mx + 3, 0); g.addColorStop(0, sc(1.3)); g.addColorStop(1, sc(0.6)); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(16,14,10,.55)"; ctx.lineWidth = 0.7; ctx.stroke();
            cap(mx, my - 6.5, 2.2, 1.2);
          }
        } else if (kind === "wheel") {
          // a broken cart wheel lying in the grass
          const r0 = 8 + rnd() * 3; ctx.rotate(a); ctx.scale(1, 0.82);
          ctx.strokeStyle = "rgba(8,8,6,.3)"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(1.5, 2, r0, 0.5, TAU - 0.4); ctx.stroke();
          ctx.strokeStyle = "#5e4a30"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, r0, 0.5, TAU - 0.4); ctx.stroke();
          ctx.strokeStyle = "rgba(214,184,130,.3)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(0, 0, r0 + 0.6, 3.4, 5); ctx.stroke();
          for (let k = 1; k < 7; k++) line(ctx, 0, 0, Math.cos(k * TAU / 7.4 + 0.5) * r0, Math.sin(k * TAU / 7.4 + 0.5) * r0, "#6a5436", 1.3);
          circle(ctx, 0, 0, 2.2, "#4a3a26", "#2a2016", 0.7);
        } else if (kind === "log") {
          const l = 11 + rnd() * 7; ctx.rotate(a); ctx.lineCap = "round";
          line(ctx, -l + 2, 3, l + 2, 3, "rgba(8,8,6,.3)", 6.5);
          line(ctx, -l, 0, l, 0, TH.detail === "ash" ? "#2a2220" : "#5a4630", 6.5); line(ctx, -l, -1.6, l, -1.6, "rgba(200,170,120,.25)", 1.4);
          for (let k = 0; k < 4; k++) { const px = -l + rnd() * 2 * l; line(ctx, px, -2.4, px + 2, 2.4, "rgba(20,14,8,.3)", 0.7); }
          ellipse(ctx, l + 1, 0, 2.2, 3.3, "#8a7450", "#3a2c1c", 0.7); circle(ctx, l + 1, 0, 1, "#6a563a");
          if (!TH.snowy && TH.detail === "grass") { ctx.fillStyle = "rgba(70,110,50,.55)"; ctx.beginPath(); ctx.ellipse(-l * 0.3, -1.5, 5, 1.8, 0, 0, TAU); ctx.fill(); }
          cap(-l * 0.2, -1.8, l * 0.6, 1.8);
        } else {
          // a fallen lamp post
          const l = 13 + rnd() * 6; ctx.rotate(a); ctx.lineCap = "round";
          line(ctx, -l + 2, 2.5, l + 2, 2.5, "rgba(8,8,6,.3)", 2.4); line(ctx, -l, 0, l, 0, "#2e2c2c", 2.2); line(ctx, -l, -0.7, l, -0.7, "rgba(200,200,210,.25)", 0.7);
          rrect(ctx, -l - 1, -2.5, 4, 5, 1, "#3a3836"); rrect(ctx, l - 1, -3.4, 7, 6.8, 1, "#2e2c2c", "#16140f", 0.7); rrect(ctx, l + 0.5, -2, 4, 4, 0.5, "rgba(190,180,140,.55)");
          cap(0, -1, l * 0.5, 1.2);
        }
        ctx.restore();
      }
    }
    // ---- rock formations: a few tall landmarks where the rock is deepest, kept well apart. Each throws a long shadow
    // to the bottom-right, which is what makes it read as tall: clusters of basalt columns (volcanic), icy crags with
    // snow caps (snow), weathered pinnacles banded with strata (elsewhere).
    function formations(dR, RK) {
      const cand = [], got = [];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (at(x, y) === 1) {
        const px = (x + 0.5) * T, py = (y + 0.5) * T, d = fAt(dR, px, py) * s;
        if (d > 14) cand.push([d + hash(x, y, ns + 81) * 5, px, py, Math.min(2, lv(x, y))]);
      }
      cand.sort((a, b) => b[0] - a[0]);
      const maxN = Math.max(3, Math.round(N / 1000));
      for (const c of cand) { if (got.length >= maxN) break; if (got.every((g) => Math.hypot(g[1] - c[1], g[2] - c[2]) > 4.2 * T)) got.push(c); }
      got.sort((a, b) => a[2] - b[2]);
      const rgb = (C, m, db) => `rgb(${Math.min(255, C[0] * m) | 0},${Math.min(255, C[1] * m) | 0},${Math.min(255, C[2] * m + (db || 0)) | 0})`;
      // one pinnacle: a jagged outline split by a ridge into a lit left face and a shaded right one, crossed by strata
      const spire = (bx, by, bw, hh, lean, lit, dark, line0, cap) => {
        const ax = bx + lean, ay = by - hh, fx = bx + bw * 0.22, fy = by + bw * 0.32, rmx = bx + lean * 0.55 + bw * 0.1, rmy = by - hh * 0.5;
        const Lp = [bx - bw, by, bx - bw * 0.82 + lean * 0.3, by - hh * (0.4 + rnd() * 0.12), bx - bw * 0.3 + lean * 0.9, by - hh * (0.86 + rnd() * 0.08), ax, ay];
        const Rp = [ax + bw * 0.28, ay + hh * (0.06 + rnd() * 0.08), bx + bw * 0.78 + lean * 0.4, by - hh * (0.36 + rnd() * 0.12), bx + bw, by];
        ctx.beginPath(); ctx.moveTo(Lp[0], Lp[1]); for (let k = 2; k < 8; k += 2) ctx.lineTo(Lp[k], Lp[k + 1]); ctx.lineTo(rmx, rmy); ctx.lineTo(fx, fy); ctx.closePath();
        let g = ctx.createLinearGradient(0, ay, 0, by); g.addColorStop(0, lit[0]); g.addColorStop(1, lit[1]); ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(rmx, rmy); ctx.lineTo(ax, ay); for (let k = 0; k < 6; k += 2) ctx.lineTo(Rp[k], Rp[k + 1]); ctx.closePath();
        g = ctx.createLinearGradient(0, ay, 0, by); g.addColorStop(0, dark[0]); g.addColorStop(1, dark[1]); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = line0; ctx.lineWidth = 0.8; ctx.lineJoin = "round";
        for (let k = 1 + (rnd() * 2 | 0); k <= 3; k++) {       // strata: each a line down to the ridge and up the other side
          const u = k / 4 + (rnd() - 0.5) * 0.1, lx = Lp[0] + (ax - Lp[0]) * u * 0.9, ly = by - hh * u + 2, rx = Rp[4] + (ax - Rp[4]) * u * 0.9, mx2 = fx + (ax - fx) * u, my2 = fy + (ay - fy) * u + 3;
          ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(mx2, my2); ctx.lineTo(rx, ly - 1); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(Lp[0], Lp[1]); for (let k = 2; k < 8; k += 2) ctx.lineTo(Lp[k], Lp[k + 1]); for (let k = 0; k < 6; k += 2) ctx.lineTo(Rp[k], Rp[k + 1]); ctx.lineTo(fx, fy); ctx.closePath();
        ctx.strokeStyle = line0; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(rmx, rmy); ctx.lineTo(fx, fy); ctx.lineWidth = 0.7; ctx.stroke();
        if (cap) {                                           // snow on the tip and banked at the foot
          ctx.beginPath(); ctx.moveTo(ax, ay - 0.5); ctx.lineTo(Lp[4], Lp[5]); ctx.lineTo(Lp[4] + (Lp[2] - Lp[4]) * 0.45, Lp[5] + (Lp[3] - Lp[5]) * 0.45); ctx.lineTo(ax + (rmx - ax) * 0.3 - 2, ay + (rmy - ay) * 0.3 - 1);
          ctx.lineTo(ax + (rmx - ax) * 0.55, ay + (rmy - ay) * 0.55); ctx.lineTo(Rp[0] + (Rp[2] - Rp[0]) * 0.3 - 1, Rp[1] + (Rp[3] - Rp[1]) * 0.3 - 2); ctx.lineTo(Rp[0], Rp[1]); ctx.closePath();
          ctx.fillStyle = cap; ctx.fill();
          ctx.beginPath(); ctx.ellipse(bx - 1, by + 2, bw * 1.2, 3.2, 0, 0, TAU); ctx.fill();
        }
      };
      for (const [d, x, y, L] of got) {
        const r0 = Math.max(15, Math.min(24, d * 0.95)), H = r0 * (2 + rnd() * 0.8), C = RK[L];
        ctx.fillStyle = "rgba(8,8,10,.34)"; ctx.beginPath(); ctx.ellipse(x + H * 0.4, y + H * 0.28 + 2, H * 0.62, r0 * 0.55, 0.62, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(8,8,10,.25)"; ctx.beginPath(); ctx.ellipse(x + 2, y + 3, r0 * 1.05, r0 * 0.55, 0, 0, TAU); ctx.fill();
        const parts = [];
        if (TH.water === "lava") {
          // basalt: hexagonal columns of different heights, jointed alike, tallest in the middle
          const a0 = rnd() * 1.05, n = 8 + (rnd() * 5 | 0);
          for (let k = 0; k < n; k++) { const a = rnd() * TAU, dd = Math.sqrt(rnd()) * r0 * 0.8; parts.push([x + Math.cos(a) * dd, y + Math.sin(a) * dd * 0.6, 5.5 + rnd() * 4, H * (1 - dd / r0 * 0.6) * (0.55 + rnd() * 0.45)]); }
          parts.sort((a, b) => a[1] - b[1]);
          for (const [cx, cy, cr, hh] of parts) {
            const P = []; for (let k = 0; k < 6; k++) { const a = a0 + k * TAU / 6; P.push(cx + Math.cos(a) * cr, cy + Math.sin(a) * cr * 0.72); }
            for (let k = 0; k < 6; k++) {                    // the faces turned towards us, lit from the left
              const am = a0 + (k + 0.5) * TAU / 6; if (Math.sin(am) < -0.05) continue;
              const k2 = (k + 1) % 6;
              ctx.beginPath(); ctx.moveTo(P[k * 2], P[k * 2 + 1] - hh); ctx.lineTo(P[k2 * 2], P[k2 * 2 + 1] - hh); ctx.lineTo(P[k2 * 2], P[k2 * 2 + 1]); ctx.lineTo(P[k * 2], P[k * 2 + 1]); ctx.closePath();
              const g = ctx.createLinearGradient(0, cy - hh, 0, cy), m = 0.9 - 0.5 * Math.cos(am);
              g.addColorStop(0, rgb(C, m * 1.3, 4)); g.addColorStop(1, rgb(C, m * 0.55));
              ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(6,5,8,.6)"; ctx.lineWidth = 0.8; ctx.stroke();
            }
            ctx.beginPath(); for (let k = 0; k < 6; k++) k ? ctx.lineTo(P[k * 2], P[k * 2 + 1] - hh) : ctx.moveTo(P[0], P[1] - hh); ctx.closePath();
            ctx.fillStyle = rgb(C, 1.7 + rnd() * 0.35, 8); ctx.fill(); ctx.strokeStyle = "rgba(6,5,8,.7)"; ctx.lineWidth = 0.9; ctx.stroke();
            line(ctx, P[6] + 1, P[7] - hh, P[8], P[9] - hh + 0.6, "rgba(255,240,230,.3)", 0.8);
          }
        } else {
          const n = TH.snowy ? 4 + (rnd() * 3 | 0) : 3 + (rnd() * 2 | 0);
          for (let k = 0; k < n; k++) { const a = rnd() * TAU, dd = k ? Math.sqrt(rnd()) * r0 * 0.75 : 0; parts.push([x + Math.cos(a) * dd, y + Math.sin(a) * dd * 0.5, (k ? 5 + rnd() * 4 : 8 + rnd() * 3) * (TH.snowy ? 0.9 : 1.15), H * (k ? (0.9 - dd / r0 * 0.5) * (0.5 + rnd() * 0.4) : 1), (rnd() - 0.5) * 8]); }
          parts.sort((a, b) => a[1] - b[1]);
          for (const [bx, by, bw, hh, lean] of parts) {
            if (TH.snowy) spire(bx, by, bw, hh, lean, ["#e6f1fc", rgb(C, 1.2, 18)], [rgb(C, 0.95, 24), rgb(C, 0.5, 12)], "rgba(34,46,70,.6)", "#fbfdff");
            else {
              // warm weathered stone, a shade off the rock it stands on
              const W = [C[0] * 0.6 + 80, C[1] * 0.6 + 62, C[2] * 0.6 + 40];
              spire(bx, by, bw, hh, lean, [rgb(W, 1.3), rgb(W, 0.95)], [rgb(W, 0.78), rgb(W, 0.42)], "rgba(40,28,16,.55)", null);
            }
          }
        }
      }
    }
    return cv;
  }

  // ---------- Map preview (the lobby's picture of a map)
  // A miniature painting of the whole map at any size, in the map's theme: ground by height with soft tonal patches,
  // relief shading (cliffs lit from the top-left, dark on the far side, throwing a shadow), water / ice / lava with
  // depth and a shore line, woods and rock as raised textured masses, ramps and bridges. It is worked out per pixel from
  // per-tile fields blurred a little and sampled smoothly, so shapes come out rounded rather than blocky.
  //   pv: the server's preview: { size, theme, tl (run-length map, see map_preview in sim_bundle.js) or terrain + levels
  //       (one digit per tile) or just the coarse cells, starts, seats, bases, spires, relics (tiles) }
  //   opt: { colors: seat colours, owner: Map(start index -> seat) } for the start markers
  const pvCache = new Map();
  function previewBase(pv, size, flat) {
    const key = pv.ter ? null : size + "|" + pv.theme + "|" + (pv.tl || pv.terrain + pv.levels);
    if (key && pvCache.has(key)) return pvCache.get(key);
    const S = pv.size, N = S * S, ter = pv.ter || new Uint8Array(N), lev = pv.lev || new Uint8Array(N);
    if (pv.ter) { }
    else if (pv.tl) { let i = 0; const re = /([A-U])(\d*)/g; for (let m; (m = re.exec(pv.tl)) && i < N;) { const c = m[1].charCodeAt(0) - 65; for (let n = m[2] ? +m[2] : 1; n > 0 && i < N; n--, i++) { ter[i] = (c / 3) | 0; lev[i] = c % 3; } } }
    else if (pv.terrain) for (let i = 0; i < N; i++) { ter[i] = pv.terrain.charCodeAt(i) - 48; lev[i] = Math.min(2, pv.levels.charCodeAt(i) - 48); }
    else if (pv.cells) for (let i = 0; i < N; i++) {       // (an older host: only the coarse picture, one character per 2x2 tiles)
      const c = pv.cells[Math.min(pv.n - 1, (i / S) >> 1) * pv.n + Math.min(pv.n - 1, (i % S) >> 1)];
      if (c >= "0" && c <= "2") lev[i] = +c; else ter[i] = c === "w" ? 2 : c === "b" ? 6 : c === "f" ? 5 : 1;
    }
    const TH = THEMES[pv.theme] || THEMES.temperate, BIO = TH.biome;
    const blur = (a, times) => {                           // 1-2-1 blur, edges clamped
      const b = new Float32Array(N);
      for (; times > 0; times--) {
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; b[i] = (a[x > 0 ? i - 1 : i] + 2 * a[i] + a[x < S - 1 ? i + 1 : i]) / 4; }
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; a[i] = (b[y > 0 ? i - S : i] + 2 * b[i] + b[y < S - 1 ? i + S : i]) / 4; }
      }
      return a;
    };
    const F = (fn, times) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = fn(i); return blur(a, times); };
    const H = F((i) => lev[i], 1), mW = F((i) => ter[i] === 2 || ter[i] === 6 ? 1 : 0, 1), mF = F((i) => ter[i] === 5 ? 1 : 0, 1), mR = F((i) => ter[i] === 1 ? 1 : 0, 1);
    const mP = F((i) => ter[i] === 4 ? 1 : 0, 1), mB = F((i) => ter[i] === 6 ? 1 : 0, 0), far = F((i) => ter[i] === 2 || ter[i] === 6 ? 1 : 0, 5);
    const mC = F((i) => ter[i] === 3 ? 1 : 0, 1);
    const at = (A, u, v) => {
      u = u < 0 ? 0 : u > S - 1.001 ? S - 1.001 : u; v = v < 0 ? 0 : v > S - 1.001 ? S - 1.001 : v;
      const i = u | 0, j = v | 0, fx = u - i, fy = v - j, k = j * S + i;
      return A[k] + (A[k + 1] - A[k]) * fx + (A[k + S] - A[k]) * fy + (A[k] - A[k + 1] - A[k + S] + A[k + S + 1]) * fx * fy;
    };
    const ss = (x, a, b) => { x = (x - a) / (b - a); return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x); };
    // woods: the colour of each height's commonest tree (snow-laden where it snows)
    const canopy = [0, 1, 2].map((L) => {
      const p = CROWN[TH.trees(L, 0.3)][0], p2 = CROWN[TH.trees(L, 0.85)][0], A = [rgbOf(p[0]), rgbOf(p[1]), rgbOf(p2[0]), rgbOf(p2[1])];
      const c = [0, 1, 2].map((q) => (A[0][q] * 2 + A[1][q] + A[2][q] * 2 + A[3][q]) / 6);
      return TH.snowy ? [c[0] * 0.5 + 112, c[1] * 0.5 + 116, c[2] * 0.5 + 122] : c;
    });
    const lava = TH.water === "lava", ice = TH.water === "ice";
    const BR = TH.bridge === "stone" ? [172, 172, 170] : TH.bridge === "iron" ? [92, 96, 106] : [158, 118, 70];
    const cv = document.createElement("canvas"); cv.width = cv.height = size;
    const g = cv.getContext("2d"), img = g.createImageData(size, size), d = img.data, k = S / size, ns = 17;
    for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
      const u = (px + 0.5) * k - 0.5, v = (py + 0.5) * k - 0.5, o = (py * size + px) * 4;
      const wob = (vnoise(u * 0.8, v * 0.8, ns) - 0.5) * 0.16, h = at(H, u, v);
      // ground by height, with broad tone and a second ground type in patches
      const l0 = h >= 2 ? 2 : h | 0, f = ss(h - l0, 0.3, 0.7), A = BIO[l0], B = BIO[Math.min(2, l0 + 1)];
      const tone = 1 + (vnoise(u / 9, v / 9, ns + 1) - 0.5) * 0.14, pa = ss(vnoise(u / 4.2 + 30, v / 4.2, ns + 2), 0.5, 0.7) * 0.6;
      let r = (A.base[0] + (A.alt[0] - A.base[0]) * pa) * (1 - f) + (B.base[0] + (B.alt[0] - B.base[0]) * pa) * f;
      let gg = (A.base[1] + (A.alt[1] - A.base[1]) * pa) * (1 - f) + (B.base[1] + (B.alt[1] - B.base[1]) * pa) * f;
      let b = (A.base[2] + (A.alt[2] - A.base[2]) * pa) * (1 - f) + (B.base[2] + (B.alt[2] - B.base[2]) * pa) * f;
      r *= tone; gg *= tone; b *= tone;
      const L = f > 0.5 ? Math.min(2, l0 + 1) : l0;
      const rp = at(mP, u, v);
      if (rp > 0.3) { const t = ss(rp, 0.3, 0.6) * 0.5; r += (TH.ramp[0] - r) * t; gg += (TH.ramp[1] - gg) * t; b += (TH.ramp[2] - b) * t; }
      // relief: the slope along the light's axis (lit when the ground rises away from the light), and the shadow thrown
      // by higher ground towards the bottom-right; a steep slope shows the cliff's rock
      const lit = at(H, u + 0.7, v + 0.7) - at(H, u - 0.7, v - 0.7), cb = at(mC, u, v) + wob * 0.5;
      let m = 1 + (lit > 0 ? Math.min(0.3, lit * 0.45) : Math.max(-0.4, lit * 0.6)) * (1 - ss(rp, 0.2, 0.5) * 0.6);
      if (cb > 0.4) {                                       // a cliff: its face, pale where it catches the light and dark where it doesn't
        const FC = TH.face[Math.max(1, Math.min(2, Math.round(h + 0.35)))], t = ss(cb, 0.4, 0.5), q = Math.max(0, Math.min(1, 0.45 + lit * 1.1));
        r += (FC[1][0] + (FC[0][0] - FC[1][0]) * q - r) * t; gg += (FC[1][1] + (FC[0][1] - FC[1][1]) * q - gg) * t; b += (FC[1][2] + (FC[0][2] - FC[1][2]) * q - b) * t;
        m = 1 + (m - 1) * (1 - t * 0.6);
      }
      m *= 1 - 0.32 * ss(at(H, u - 1.5, v - 1.5) - h, 0.2, 0.8);
      // rock and woods: raised, textured masses with their own lit and shaded sides, and a shadow on the ground
      const rk = at(mR, u, v) + wob, fo = at(mF, u, v) + wob;
      if (rk > 0.5) {
        const C = TH.rock[L], l2 = at(mR, u + 0.6, v + 0.6) - at(mR, u - 0.6, v - 0.6), t = ss(rk, 0.5, 0.58), tx = 0.86 + vnoise(px / 2.6, py / 2.6, ns + 3) * 0.3;
        r += (C[0] * tx - r) * t; gg += (C[1] * tx - gg) * t; b += (C[2] * tx - b) * t; m = 1 + (l2 > 0 ? l2 * 0.7 : l2 * 1.1);
      } else if (fo > 0.5) {
        const C = canopy[L], l2 = at(mF, u + 0.6, v + 0.6) - at(mF, u - 0.6, v - 0.6), t = ss(fo, 0.5, 0.58), tx = 0.74 + vnoise(px / 1.9, py / 1.9, ns + 4) * 0.52;
        r += (C[0] * tx - r) * t; gg += (C[1] * tx - gg) * t; b += (C[2] * tx - b) * t; m = 1 + (l2 > 0 ? l2 * 0.5 : l2 * 0.9);
      } else {
        m *= 1 - 0.3 * ss(Math.max(at(mR, u - 0.9, v - 0.9), at(mF, u - 0.9, v - 0.9)) - Math.max(rk, fo), 0.15, 0.6);
      }
      r *= m; gg *= m; b *= m;
      // water, ice or lava: bank, depth, a bright shore line
      const wv = at(mW, u, v) + wob * 0.6;
      if (wv > 0.34) {
        if (wv <= 0.5) { const C = TH.bank[L], t = ss(wv, 0.34, 0.5) * 0.8; r += (C[0] - r) * t; gg += (C[1] - gg) * t; b += (C[2] - b) * t; }
        else {
          const dp = ss(wv, 0.5, 1.0), sea = ss(at(far, u, v), 0.93, 0.995);
          if (lava) {
            const cr = vnoise(u * 0.9 + 9, v * 0.9, ns + 5), web = Math.abs(vnoise(u / 2.2, v / 2.2, ns + 6) - 0.5);
            r = 150 + 96 * dp; gg = 34 + 110 * dp * dp; b = 8 + 30 * dp * dp;
            if (cr > 0.62 - sea * 0.1 && sea < 0.5) { r = 52; gg = 32; b = 28; }
            if (sea > 0) { const t = sea * (web < 0.024 ? 0.3 : 0.95); r += (50 - r) * t; gg += (28 - gg) * t; b += (25 - b) * t; }
          } else {
            const C0 = TH.shallow[L], C1 = TH.deep[L], n = (vnoise(u * 0.7, v * 0.7, ns + 5) - 0.5) * (ice ? 26 : 12);
            r = C0[0] + (C1[0] - C0[0]) * dp + n; gg = C0[1] + (C1[1] - C0[1]) * dp + n; b = C0[2] + (C1[2] - C0[2]) * dp + n;
            const sh = ss(at(mW, u - 0.8, v - 0.8), 0.75, 0.35) * 0.25; r *= 1 - sh; gg *= 1 - sh; b *= 1 - sh;      // the bank's shadow
          }
          const rim = 1 - ss(Math.abs(wv - 0.53), 0, 0.05);
          if (rim > 0) { const C = lava ? [255, 214, 110] : ice ? [255, 255, 255] : [206, 232, 226], t = rim * (lava || ice ? 0.9 : 0.55); r += (C[0] - r) * t; gg += (C[1] - gg) * t; b += (C[2] - b) * t; }
        }
      } else if (lava && wv > 0.1) { const t = ss(wv, 0.1, 0.34) * 0.35; r += (255 - r) * t * 0.6; gg += (110 - gg) * t * 0.3; }     // the lava's glow on its shore
      const br = at(mB, u, v);
      if (br > 0.45) { const t = ss(br, 0.45, 0.6), e = br < 0.7 ? 0.62 : 1 + (vnoise(px / 1.4, 7, ns + 8) - 0.5) * 0.16; r += (BR[0] * e - r) * t; gg += (BR[1] * e - gg) * t; b += (BR[2] * e - b) * t; }
      const vx = (px + 0.5) / size - 0.5, vy = (py + 0.5) / size - 0.5, vg = flat ? 1 : 1 - 0.34 * (vx * vx + vy * vy) * 2;
      d[o] = r * vg; d[o + 1] = gg * vg; d[o + 2] = b * vg; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (key) { if (pvCache.size > 5) pvCache.delete(pvCache.keys().next().value); pvCache.set(key, cv); }
    return cv;
  }
  // the same painting without markers or vignette, for the in-game minimap (a square map's tiles and heights)
  function minimap(size, S, ter, lev, theme) { return previewBase({ size: S, theme, ter, lev }, size, true); }
  function mapPreview(cv, pv, opt) {
    opt = opt || {};
    const size = cv.width, g = cv.getContext("2d"), k = size / 264, px = (t) => t / pv.size * size;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, size, cv.height);
    g.drawImage(previewBase(pv, size), 0, 0);
    const shadow = (on) => { g.shadowColor = on ? "rgba(0,0,0,.6)" : "rgba(0,0,0,0)"; g.shadowBlur = on ? 3 * k : 0; g.shadowOffsetX = g.shadowOffsetY = on ? 1 * k : 0; };
    g.lineJoin = "round";
    // a co-op mission's rail lines (opt.tracks, points in tiles): a dark bed under a pale dashed line, a tunnel mouth at each end
    for (const tk of opt.tracks || []) {
      for (const [lw, col, dash] of [[4, "#000a", []], [2, "#e9d9a8", [5, 4]]]) {
        g.beginPath(); tk.pts.forEach(([x, y], i) => (i ? g.lineTo(px(x), px(y)) : g.moveTo(px(x), px(y))));
        g.lineWidth = lw * k; g.strokeStyle = col; g.setLineDash(dash.map((v) => v * k)); g.stroke();
      }
      g.setLineDash([]);
      for (const [x, y] of [tk.pts[0], tk.pts[tk.pts.length - 1]]) { g.beginPath(); g.arc(px(x), px(y), 4 * k, 0, TAU); g.fillStyle = "#1a1410"; g.fill(); g.strokeStyle = "#e9d9a8"; g.lineWidth = 1.5 * k; g.stroke(); }
    }
    // a siege mission's roads (opt.roads, points in tiles, w its half-width): the Causeway paved and pale, the supply
    // roads as dirt tracks
    (opt.roads || []).forEach((rd, i) => {
      for (const [lw, col] of i ? [[rd.w * 2 + 1, "#0008"], [rd.w * 2 - 0.4, "#9c7f58"]] : [[rd.w * 2 + 1.2, "#000a"], [rd.w * 2, "#cdbf9c"], [0.5, "#8d7f66"]]) {
        g.beginPath(); rd.pts.forEach(([x, y], j) => (j ? g.lineTo(px(x), px(y)) : g.moveTo(px(x), px(y))));
        g.lineWidth = Math.max(1.4 * k, px(lw)); g.strokeStyle = col; g.stroke();
      }
    });
    // and its places (opt.marks, [x, y, kind] in tiles): the Combine's works, the Keep, the errands' sites
    for (const [x, y, kind] of opt.marks || []) {
      const cx = px(x), cy = px(y), r = 5 * k;
      shadow(true); g.beginPath();
      if (kind === "keep") g.arc(cx, cy, r * 1.3, 0, TAU);
      else if (kind === "works") g.rect(cx - r * 1.3, cy - r, r * 2.6, r * 2);
      else if (kind === "hold") { g.moveTo(cx, cy - r); g.lineTo(cx + r, cy + r * 0.8); g.lineTo(cx - r, cy + r * 0.8); g.closePath(); }
      else { g.moveTo(cx - r * 0.6, cy + r); g.lineTo(cx - r * 0.6, cy - r); g.lineTo(cx + r, cy - r * 0.4); g.lineTo(cx - r * 0.6, cy + r * 0.2); }
      g.fillStyle = kind === "keep" ? "#1fa3a0" : kind === "works" ? "#7a3a12" : "#ef7d1a"; g.fill();
      shadow(false); g.strokeStyle = kind === "keep" ? "#e9fffc" : "#ffe2b0"; g.lineWidth = 1.2 * k; g.stroke();
    }
    // what each base holds: its coal patches as dark lumps, its vents as glowing aether (true positions, never smaller
    // than a few pixels so the small picture still reads); older hosts send only the bases: a gold lozenge for each
    if (pv.res) {
      const tp = size / pv.size;
      for (const [kind, x, y, w, h] of pv.res) {
        const cx = px(x + w / 2), cy = px(y + h / 2);
        if (kind === 1) {
          const r0 = Math.max(1.5 * tp, 3 * k);
          const gl = g.createRadialGradient(cx, cy, 0, cx, cy, r0 * 2.2); gl.addColorStop(0, "rgba(140,220,255,.75)"); gl.addColorStop(1, "rgba(80,170,255,0)");
          g.fillStyle = gl; g.beginPath(); g.arc(cx, cy, r0 * 2.2, 0, TAU); g.fill();
          shadow(true); g.beginPath(); g.arc(cx, cy, r0, 0, TAU); g.fillStyle = "#7fd4ff"; g.fill();
          shadow(false); g.strokeStyle = "#0d2a40"; g.lineWidth = 1 * k; g.stroke();
          g.beginPath(); g.arc(cx - r0 * 0.3, cy - r0 * 0.3, r0 * 0.35, 0, TAU); g.fillStyle = "rgba(240,252,255,.9)"; g.fill();
        } else {
          const ww = Math.max(w * tp, 3.6 * k), hh = Math.max(h * tp, 2.4 * k);
          shadow(true); g.fillStyle = "#24232a"; g.beginPath(); g.ellipse(cx, cy, ww / 2, hh / 2, 0, 0, TAU); g.fill();
          shadow(false); g.strokeStyle = "#a9a6b4"; g.lineWidth = 0.8 * k; g.stroke();
          g.fillStyle = "rgba(200,200,215,.55)"; g.fillRect(cx - ww * 0.25, cy - hh * 0.25, ww * 0.18, hh * 0.18);
        }
      }
    }
    // spires: a pale obelisk; relics: a violet gem
    for (const [x, y] of pv.res ? [] : pv.bases || []) {
      const cx = px(x), cy = px(y), r0 = 3.4 * k;
      shadow(true); g.beginPath(); g.moveTo(cx, cy - r0); g.lineTo(cx + r0, cy); g.lineTo(cx, cy + r0); g.lineTo(cx - r0, cy); g.closePath(); g.fillStyle = "#e8c46a"; g.fill();
      shadow(false); g.strokeStyle = "#2a1c08"; g.lineWidth = 1.1 * k; g.stroke();
      g.beginPath(); g.moveTo(cx - r0 * 0.45, cy - r0 * 0.1); g.lineTo(cx, cy - r0 * 0.55); g.strokeStyle = "rgba(255,250,220,.9)"; g.lineWidth = 0.9 * k; g.stroke();
    }
    for (const [x, y] of pv.spires || []) {
      const cx = px(x), cy = px(y), hh = 6 * k, ww = 3 * k;
      shadow(true); g.beginPath(); g.moveTo(cx, cy - hh); g.lineTo(cx + ww, cy + hh * 0.7); g.lineTo(cx - ww, cy + hh * 0.7); g.closePath(); g.fillStyle = "#e4ebff"; g.fill();
      shadow(false); g.strokeStyle = "#141c36"; g.lineWidth = 1.1 * k; g.stroke();
      g.beginPath(); g.moveTo(cx, cy - hh); g.lineTo(cx + ww, cy + hh * 0.7); g.lineTo(cx, cy + hh * 0.7); g.closePath(); g.fillStyle = "rgba(60,84,150,.45)"; g.fill();
    }
    for (const [x, y] of pv.relics || []) {
      const cx = px(x), cy = px(y), r0 = 4.4 * k;
      g.beginPath(); g.arc(cx, cy, r0 * 1.9, 0, TAU); g.fillStyle = "rgba(200,120,255,.25)"; g.fill();
      shadow(true); g.beginPath(); for (let q = 0; q < 6; q++) { const a = q / 6 * TAU - Math.PI / 2; q ? g.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0) : g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); } g.closePath(); g.fillStyle = "#c070ff"; g.fill();
      shadow(false); g.strokeStyle = "#2a0a40"; g.lineWidth = 1.1 * k; g.stroke();
      g.beginPath(); g.moveTo(cx - r0 * 0.5, cy - r0 * 0.1); g.lineTo(cx - r0 * 0.05, cy - r0 * 0.6); g.strokeStyle = "rgba(255,240,255,.9)"; g.lineWidth = 1 * k; g.stroke();
    }
    // starts: a numbered disc in the seat's colour (grey where no one sits)
    (pv.starts || []).forEach(([x, y], st) => {
      const p = opt.owner ? opt.owner.get(st) : null, cx = px(x), cy = px(y), r0 = 8.2 * k;
      shadow(true); g.beginPath(); g.arc(cx, cy, r0, 0, TAU); g.fillStyle = p != null ? (opt.colors && opt.colors[p]) || "#888" : "rgba(20,16,12,.55)"; g.fill();
      shadow(false); g.strokeStyle = p != null ? "#fff" : "rgba(255,255,255,.6)"; g.lineWidth = 1.7 * k; g.stroke();
      if (p != null) {
        g.font = `bold ${Math.round(10.5 * k)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.lineWidth = 2.4 * k; g.strokeStyle = "rgba(0,0,0,.55)"; g.strokeText(String(p + 1), cx, cy + 0.6 * k); g.fillStyle = "#fff"; g.fillText(String(p + 1), cx, cy + 0.6 * k);
      }
    });
  }

  // ---------- Bloom (living ground of the Verdant Court)
  // The Bloom is a layer laid over the ground: an iridescent wash, a mycelial net (veins and fine hyphae, each started
  // in its own cell of a grid so they cover the ground evenly), a few spore lights and tiny flowers. Court buildings
  // may only stand on it, so which tiles are Bloom must read at a glance: the wash is strong enough that covered ground
  // reads as covered, and the edge is a rim drawn on the Bloom's true edge (a rounded outline round its tiles, see
  // the outline below), bright in the owner's tint just inside and dark just outside, with a soft glow inward and a
  // few small leaves, like a vine. A few short tendrils curl on past it, as decoration only. The ground and the units
  // on it still read through it, so the net's colour and strength follow the ground under each tile (sampled once
  // from the terrain picture): pale and faintly glowing on dark grass and ash, a deep teal ink on snow and sand.
  // The net is a white mask pattern (made once), cut out by a per-tile strength map and the outline, and coloured by
  // the per-tile ground tint. The layer is kept between calls and only the chunks round changed tiles are repainted;
  // on screen (bloomDraw) it costs one drawImage, clipped to the Bloom's extent, plus a few rising spore motes.
  const BP = 512;                                            // pattern tile, in layer pixels (two world pixels each)
  let bloomPats = null, BL = null;
  function bloomPatterns() {
    let s0 = 0x5bd1;
    const rnd = () => (s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296;
    const mk = () => { const c = document.createElement("canvas"); c.width = c.height = BP; return c; };
    const net = mk(), spark = mk(), nx = net.getContext("2d"), px = spark.getContext("2d");
    // wandering threads whose bend persists a while (they meander, not zigzag), now and then forking
    const knots = [];
    const walk = (out, x, y, a, len, depth, maxD, pb, step) => {
      const pts = [x, y];
      let turn = 0;
      for (let i = 0; i < len; i++) {
        turn = turn * 0.85 + (rnd() - 0.5) * 0.11; a += turn;
        x += Math.cos(a) * step; y += Math.sin(a) * step; pts.push(x, y);
        if (depth < maxD && rnd() < pb) {
          if (out === veins) knots.push(x, y);
          walk(out, x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6), Math.max(5, len * 0.45 | 0), depth + 1, maxD, pb, step);
        }
      }
      out.push({ pts, depth });
    };
    // every thread starts in its own cell of a jittered grid, so the net covers the ground evenly instead of in clumps
    const veins = [], hyph = [], grid = (n, f) => { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f((i + 0.15 + rnd() * 0.7) * BP / n, (j + 0.15 + rnd() * 0.7) * BP / n); };
    grid(6, (x, y) => walk(veins, x, y, rnd() * TAU, 30 + rnd() * 14 | 0, 0, 1, 0.04, 2.5));
    grid(11, (x, y) => walk(hyph, x, y, rnd() * TAU, 7 + rnd() * 9 | 0, 0, 1, 0.08, 2.2));
    const OFF = [-BP, 0, BP];
    const stroke = (ctx, paths, w0, col) => {                  // every path at the 9 wrap offsets, so the tile repeats seamlessly
      ctx.strokeStyle = col; ctx.lineCap = ctx.lineJoin = "round";
      for (const { pts, depth } of paths) {
        ctx.lineWidth = w0 * (1 - depth * 0.3);
        for (const ox of OFF) for (const oy of OFF) {
          ctx.beginPath(); ctx.moveTo(pts[0] + ox, pts[1] + oy);
          for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i] + ox, pts[i + 1] + oy);
          ctx.stroke();
        }
      }
    };
    const dot = (ctx, x, y, r, col) => { for (const ox of OFF) for (const oy of OFF) circle(ctx, x + ox, y + oy, r, col); };
    // all white: the net is a mask, coloured later by the ground under it. A soft halo round the veins reads as a
    // faint glow where the net is pale (on dark ground)
    const halo = mk(), hx = halo.getContext("2d");
    stroke(hx, veins, 3.4, "rgba(255,255,255,.22)"); nx.filter = "blur(2px)"; nx.drawImage(halo, 0, 0); nx.filter = "none";
    stroke(nx, hyph, 0.75, "rgba(255,255,255,.7)");
    stroke(nx, veins, 1.05, "#fff");
    for (let k = 0; k < knots.length; k += 2) dot(nx, knots[k], knots[k + 1], 1.3, "#fff");   // a little swelling where a vein forks
    // spore lights and tiny five-petalled flowers keep their own colours (not tinted by the ground): a faint dark
    // ring lets them read on snow
    const SP = ["rgba(170,255,230,.9)", "rgba(255,190,240,.9)", "rgba(255,226,140,.9)", "rgba(200,180,255,.9)"];
    grid(8, (x, y) => {
      const c = SP[rnd() * SP.length | 0], r = 0.6 + rnd() * 0.5;
      dot(px, x, y, r + 0.8, "rgba(30,12,48,.18)"); dot(px, x, y, r, c);
    });
    const FL = [["#ffd6f2", "#ffe680"], ["#f4f0ff", "#ffcf60"], ["#c8b4ff", "#fff2b0"]];
    grid(3, (x0, y0) => {
      for (let i = 0; i < 3; i++) {                           // in little clusters of three, so they read at play distance
        const x = x0 + (rnd() - 0.5) * 12, y = y0 + (rnd() - 0.5) * 12, [pc, cc] = FL[rnd() * FL.length | 0], a0 = rnd() * TAU;
        dot(px, x, y + 0.6, 2.6, "rgba(30,12,48,.18)");
        for (let k = 0; k < 5; k++) { const a = a0 + k / 5 * TAU; dot(px, x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3, 1.05, pc); }
        dot(px, x, y, 0.7, cc);
      }
    });
    return { net, spark };
  }
  // The ground's lightness per tile (0..1), from the terrain picture shrunk to two pixels a tile, then softened over
  // the neighbours so the net's colour changes gradually where the ground does.
  let lightOf = null;
  function groundLight(ground, w, h, T) {
    if (lightOf && lightOf.ground === ground && lightOf.L.length === w * h) return lightOf.L;
    const L = new Float32Array(w * h);
    if (!ground) { L.fill(0.35); return L; }
    lightOf = { ground, L };
    const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(ground, 0, 0, ground.width, ground.height, 0, 0, w * 2, h * 2);
    const d = g.getImageData(0, 0, w * 2, h * 2).data, raw = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = 0; k < 4; k++) { const i = ((y * 2 + (k >> 1)) * w * 2 + x * 2 + (k & 1)) * 4; s += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; }
      raw[y * w + x] = s / 1020;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += raw[Y * w + X]; n++; } }
      L[y * w + x] = s / n;
    }
    return L;
  }
  function bloomLayer(mask, w, h, T, seed, ground) {
    const sc = T / 2, W2 = w * sc, H2 = h * sc, CH = 8, M = 4;   // CH: repaint chunk, in tiles; M: map pixels per tile
    if (!bloomPats) bloomPats = bloomPatterns();
    const md = mask.getContext("2d").getImageData(0, 0, w, h).data;
    const ncx = Math.ceil(w / CH), ncy = Math.ceil(h / CH), dirty = new Uint8Array(ncx * ncy);
    const mk = (cw, ch) => { const c = document.createElement("canvas"); c.width = cw; c.height = ch; return c; };
    if (!BL || BL.mask !== mask || BL.w !== w || BL.h !== h) {
      BL = { mask, w, h, CH, prev: new Uint8ClampedArray(md.length), cv: mk(W2, H2), ca: mk(CH * sc, CH * sc), cb: mk(CH * sc, CH * sc), box: null,
             tile: mk(w, h), fineM: mk(w * M, h * M), washM: mk(w * M, h * M), lineT: mk(w * M, h * M),
             hue: new Float32Array(w * h), patch: new Float32Array(w * h), dist: new Uint8Array(w * h), src: new Int32Array(w * h) };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {       // slow iridescent drift of the wash, and where it is thicker
        BL.hue[y * w + x] = fbm(x / 9, y / 9, (seed | 0) % 997 + 41); BL.patch[y * w + x] = fbm(x / 4 + 30, y / 4, (seed | 0) % 997 + 43);
      }
      // the tint map, from the ground: the net's colour and strength
      const L = BL.light = groundLight(ground, w, h, T), tx = BL.tile.getContext("2d");
      const tint = (f) => {
        const img = tx.createImageData(w, h), d = img.data;
        for (let j = 0; j < w * h; j++) f(L[j], d, j * 4);
        tx.putImageData(img, 0, 0);
      };
      const up = (cv, blur) => { const c = cv.getContext("2d"); c.clearRect(0, 0, w * M, h * M); c.imageSmoothingEnabled = true; if (blur) c.filter = `blur(${blur}px)`; c.drawImage(BL.tile, 0, 0, w * M, h * M); c.filter = "none"; };
      const PALE = [196, 255, 238], DEEP = [18, 92, 104], lum = (c) => (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255;
      tint((l, d, i) => {
        // pale threads on dark ground, deep ink on light ground; the strength gives about the same step of contrast
        const t = Math.min(1, Math.max(0, (l - 0.57) / 0.06)), s = t * t * (3 - 2 * t);
        const c = PALE.map((v, k) => v + (DEEP[k] - v) * s), step = Math.abs(lum(c) - l);
        // (deep teal ink reads stronger than pale light at the same step, by its colour, so it is held back a little)
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255 * (1 - 0.2 * s) * Math.min(0.75, Math.max(0.16, 0.17 / Math.max(0.12, step)));
      });
      up(BL.lineT, 0);
      dirty.fill(1);
    } else {
      // a changed tile alters the fade of its neighbours up to three tiles away (and the softening a little further)
      const pv = BL.prev, R0 = 4;
      for (let j = 0; j < w * h; j++) {
        const i = j * 4;
        if (pv[i + 3] === md[i + 3] && pv[i] === md[i] && pv[i + 1] === md[i + 1]) continue;
        const x = j % w, y = (j / w) | 0;
        for (let cy = Math.max(0, (y - R0) / CH | 0); cy <= Math.min(ncy - 1, (y + R0) / CH | 0); cy++)
          for (let cx = Math.max(0, (x - R0) / CH | 0); cx <= Math.min(ncx - 1, (x + R0) / CH | 0); cx++) dirty[cy * ncx + cx] = 1;
      }
    }
    BL.prev.set(md);
    if (!dirty.includes(1)) return BL.cv;
    // the Bloom's extent in tiles (with room for the edge's tendrils), so drawing can skip the empty rest of the map
    let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    for (let j = 0; j < w * h; j++) if (md[j * 4 + 3]) { const x = j % w, y = (j / w) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    BL.box = bx1 < 0 ? null : [Math.max(0, bx0 - 2), Math.max(0, by0 - 2), Math.min(w, bx1 + 3), Math.min(h, by1 + 3)];
    // how deep each tile lies inside the Bloom (1 at the edge, up to 3), by two sweeps over the map; off the map
    // counts as inside, so the Bloom doesn't fade at the map's border
    const on = (x, y) => x < 0 || y < 0 || x >= w || y >= h || md[(y * w + x) * 4 + 3] > 0;
    const dist = BL.dist;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (!md[j * 4 + 3]) { dist[j] = 0; continue; }
      let v = 3;
      if (x > 0) v = Math.min(v, dist[j - 1] + 1);
      if (y > 0) { v = Math.min(v, dist[j - w] + 1); if (x > 0) v = Math.min(v, dist[j - w - 1] + 1); if (x < w - 1) v = Math.min(v, dist[j - w + 1] + 1); }
      dist[j] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const j = y * w + x;
      if (!dist[j]) continue;
      let v = dist[j];
      if (x < w - 1) v = Math.min(v, dist[j + 1] + 1);
      if (y < h - 1) { v = Math.min(v, dist[j + w] + 1); if (x < w - 1) v = Math.min(v, dist[j + w + 1] + 1); if (x > 0) v = Math.min(v, dist[j + w - 1] + 1); }
      dist[j] = v;
    }
    // chunks with any Bloom within reach (its rim and tendrils reach about a tile past the edge); the rest are only cleared
    const live = new Uint8Array(ncx * ncy);
    for (let cy = 0; cy < ncy; cy++) for (let cx = 0; cx < ncx; cx++) {
      if (!dirty[cy * ncx + cx]) continue;
      const tx0 = cx * CH, ty0 = cy * CH;
      for (let y = Math.max(0, ty0 - 3); y < Math.min(h, ty0 + CH + 3) && !live[cy * ncx + cx]; y++)
        for (let x = Math.max(0, tx0 - 3); x < Math.min(w, tx0 + CH + 3); x++) if (dist[y * w + x]) { live[cy * ncx + cx] = 1; break; }
    }
    // where each tile's strength and colours come from: itself on the Bloom, a neighbour on it for a tile just outside
    // (so the softened maps keep their strength right up to the edge, where the outline cuts them off), else nowhere
    const src = BL.src;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x;
      src[j] = -1;
      if (dist[j]) { src[j] = j; continue; }
      for (let dy = -1; dy <= 1 && src[j] < 0; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && dist[Y * w + X]) { src[j] = Y * w + X; break; }
      }
    }
    // per-tile strength maps, softened up to four pixels a tile: the net is nearly full strength right to the edge
    // (only a little thinner, and a little unevenly, on the last tile or two); the outline cuts both maps off
    const tx = BL.tile.getContext("2d");
    const FINE = [0, 0.8, 0.94, 1];
    const paint = (cv, f) => {
      const img = tx.createImageData(w, h), d = img.data;
      for (let j = 0; j < w * h; j++) { const s = src[j]; if (s >= 0) f(s, d, j * 4, dist[s]); }
      tx.putImageData(img, 0, 0);
      // only the dirty chunks are redrawn, each from a source two tiles wider so the blur is right at its sides
      const c = cv.getContext("2d"); c.imageSmoothingEnabled = true;
      for (let cy = 0; cy < ncy; cy++) for (let cx = 0; cx < ncx; cx++) {
        if (!dirty[cy * ncx + cx]) continue;
        const x0 = cx * CH, y0 = cy * CH, x1 = Math.min(w, x0 + CH), y1 = Math.min(h, y0 + CH);
        const sx0 = Math.max(0, x0 - 2), sy0 = Math.max(0, y0 - 2), sx1 = Math.min(w, x1 + 2), sy1 = Math.min(h, y1 + 2);
        c.save(); c.beginPath(); c.rect(x0 * M, y0 * M, (x1 - x0) * M, (y1 - y0) * M); c.clip(); c.clearRect(x0 * M, y0 * M, (x1 - x0) * M, (y1 - y0) * M);
        if (live[cy * ncx + cx]) { c.filter = "blur(2px)"; c.drawImage(BL.tile, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0 * M, sy0 * M, (sx1 - sx0) * M, (sy1 - sy0) * M); }
        c.restore();
      }
    };
    const rag = (s, k) => k < 3 ? 0.86 + 0.14 * hash(s % w, (s / w) | 0, 30 + k) : 1;
    paint(BL.fineM, (s, d, i, k) => { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 255 * FINE[k] * rag(s, k); });
    // the wash: an iridescent drift between teal and violet, tinted toward the owner by the mask's colour, strong enough
    // that covered ground reads as covered. On dark ground (grass, ash) it is paler and thicker, a mist that lifts the
    // ground; on snow and sand the tint, a little thicker, shows it
    paint(BL.washM, (s, d, i, k) => {
      const v = Math.min(1, Math.max(0, (BL.hue[s] - 0.3) * 2.5)), pa = Math.min(1, Math.max(0, (BL.patch[s] - 0.35) * 3));
      const l = BL.light[s], lift = Math.min(0.35, Math.max(0, (0.5 - l) * 1.2)), mist = lift * 0.7, tint = Math.min(1, Math.max(0, (l - 0.5) / 0.3));
      const r = (40 + 100 * v) * 0.8 + md[s * 4] * 0.2, g = (190 - 125 * v) * 0.8 + md[s * 4 + 1] * 0.2, b = (175 + 40 * v) * 0.8 + md[s * 4 + 2] * 0.2;
      d[i] = r + (225 - r) * mist; d[i + 1] = g + (240 - g) * mist; d[i + 2] = b + (255 - b) * mist;
      d[i + 3] = (52 + 22 * pa + 70 * lift + 40 * tint) * (k === 1 ? 1.12 : 1);
    });
    // The outline, on the Bloom's true edge: marching squares over the tile centres, so it runs along the tiles' sides
    // and cuts their corners. Each cell's piece is a quadratic curve bent toward the tiles' true corner (the cell's
    // middle); as a piece's ends point at the neighbouring cells' middles too, the pieces join smoothly into one rounded
    // line, exact along straight sides. It is built per owner (the mask's colour), so where two Blooms meet each keeps
    // its own rim; off the map counts as the tile at its border, so no line runs along the map's edge.
    const keyAt = (x, y) => {
      const i = ((y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)) * 4;
      return md[i + 3] ? (md[i] << 16 | md[i + 1] << 8 | md[i + 2]) + 1 : 0;
    };
    const cell = (x, y, ins, fill, rim, leaves) => {
      const s0 = ins(x, y), s1 = ins(x + 1, y), s2 = ins(x + 1, y + 1), s3 = ins(x, y + 1), n = s0 + s1 + s2 + s3;
      if (!n) return 0;
      const X0 = (x + 0.5) * sc, Y0 = (y + 0.5) * sc, X1 = X0 + sc, Y1 = Y0 + sc, CX = X0 + sc / 2, CY = Y0 + sc / 2;
      if (n === 4) { if (fill) fill.rect(X0, Y0, sc, sc); return 0; }
      // round the cell (TL, TR, BR, BL): its corners inside, and where a side changes, the crossing (1 leaving the
      // inside, 2 entering it); a leaving crossing is joined to the next entering one by the curve
      const s = [s0, s1, s2, s3], P = [X0, Y0, X1, Y0, X1, Y1, X0, Y1], E = [CX, Y0, X1, CY, CX, Y1, X0, CY], pts = [];
      for (let i = 0; i < 4; i++) {
        if (s[i]) pts.push(0, P[2 * i], P[2 * i + 1]);
        if (s[i] !== s[(i + 1) & 3]) pts.push(s[i] ? 1 : 2, E[2 * i], E[2 * i + 1]);
      }
      const m = pts.length;
      if (fill) fill.moveTo(pts[1], pts[2]);
      for (let k = 3; k <= m; k += 3) {
        const q = k % m, t = pts[q], px = pts[q + 1], py = pts[q + 2];
        if (t === 2 && pts[k - 3] === 1) {
          if (fill) fill.quadraticCurveTo(CX, CY, px, py);
          if (rim) {
            const ax = pts[k - 2], ay = pts[k - 1];
            rim.moveTo(ax, ay); rim.quadraticCurveTo(CX, CY, px, py);
            // now and then a small leaf on the vine, at the piece's middle, leaning inward
            if (leaves && hash(x, y, 38) < 0.42) {
              let ix = 0, iy = 0;
              for (let i = 0; i < 4; i++) if (s[i]) { ix += P[2 * i] / n; iy += P[2 * i + 1] / n; }
              const mx = 0.25 * ax + 0.5 * CX + 0.25 * px, my = 0.25 * ay + 0.5 * CY + 0.25 * py;
              leaves.push(mx, my, Math.atan2(py - ay, px - ax), Math.atan2(iy - my, ix - mx), hash(x, y, 39));
            }
          }
        }
        else if (q && fill) fill.lineTo(px, py);
      }
      if (fill) fill.closePath();
      return 1;
    };
    // each chunk is composed with two chunk-sized scratch canvases: A holds the outline's inside as a mask, B a part
    // being cut out by it before it goes onto the layer
    const ctx = BL.cv.getContext("2d"), A = BL.ca.getContext("2d"), B = BL.cb.getContext("2d");
    const netPat = ctx.createPattern(bloomPats.net, "repeat"), sparkPat = B.createPattern(bloomPats.spark, "repeat");
    const k4 = M / sc;                                       // map pixels per layer pixel
    for (let cy = 0; cy < ncy; cy++) for (let cx = 0; cx < ncx; cx++) {
      if (!dirty[cy * ncx + cx]) continue;
      const tx0 = cx * CH, ty0 = cy * CH, tx1 = Math.min(w, tx0 + CH), ty1 = Math.min(h, ty0 + CH);
      const X = tx0 * sc, Y = ty0 * sc, RW = (tx1 - tx0) * sc, RH = (ty1 - ty0) * sc;
      const map = (c, cv, op) => { c.globalCompositeOperation = op; c.drawImage(cv, X * k4, Y * k4, RW * k4, RH * k4, X, Y, RW, RH); };
      const fill = (c, pat, op) => { c.globalCompositeOperation = op; c.fillStyle = pat; c.fillRect(X, Y, RW, RH); };
      const put = (c, op) => { ctx.globalCompositeOperation = op; ctx.drawImage(c.canvas, 0, 0, RW, RH, X, Y, RW, RH); };
      ctx.clearRect(X, Y, RW, RH);
      if (!live[cy * ncx + cx]) continue;
      // the outline's shapes for the cells round this chunk (a tile beyond it, so the rim's width is right at its sides)
      const all = new Path2D(), own = new Map();
      const any = (x, y) => keyAt(x, y) ? 1 : 0;
      let edge = 0;
      for (let y = ty0 - 2; y <= ty1; y++) for (let x = tx0 - 2; x <= tx1; x++) {
        edge |= cell(x, y, any, all, null);
        const k0 = keyAt(x, y), k1 = keyAt(x + 1, y), k2 = keyAt(x + 1, y + 1), k3 = keyAt(x, y + 1);
        if (k0 === k1 && k1 === k2 && k2 === k3) continue;      // all one owner (or none): no rim here
        for (const key of [k0, k1, k2, k3]) {
          if (!key) continue;
          let o = own.get(key);
          if (!o) { o = { key, rim: new Path2D(), leaves: [], at: -1 }; own.set(key, o); }
          if (o.at === y * (w + 4) + x) continue;                   // (each owner once a cell)
          o.at = y * (w + 4) + x;
          cell(x, y, (X, Y) => keyAt(X, Y) === key ? 1 : 0, null, o.rim, o.leaves);
        }
      }
      // wholly inside the Bloom (no outline near): nothing to cut; wholly outside: nothing to draw
      const whole = !edge && keyAt(tx0, ty0) !== 0;
      if (!edge && !whole) continue;
      for (const c of [ctx, A, B]) { c.save(); c.setTransform(1, 0, 0, 1, c === ctx ? 0 : -X, c === ctx ? 0 : -Y); c.beginPath(); c.rect(X, Y, RW, RH); c.clip(); c.imageSmoothingEnabled = true; }
      const mask = (p) => { A.globalCompositeOperation = "source-over"; A.clearRect(X, Y, RW, RH); A.fillStyle = "#fff"; A.fill(p); };
      let masked = !whole;
      if (masked) mask(all);
      const cut = (c) => { if (masked) { c.globalCompositeOperation = "destination-in"; c.drawImage(BL.ca, 0, 0, RW, RH, X, Y, RW, RH); } };
      // the net, as a white mask cut out by the strength map and the outline
      map(ctx, BL.fineM, "source-over"); fill(ctx, netPat, "source-in"); cut(ctx);
      // tendrils curling on a little past the edge, under the rim: short steps whose bend tightens, so the tip curls
      ctx.globalCompositeOperation = "source-over"; ctx.strokeStyle = "#fff"; ctx.lineCap = ctx.lineJoin = "round";
      if (!whole) for (let y = Math.max(0, ty0 - 2); y < Math.min(h, ty1 + 2); y++) for (let x = Math.max(0, tx0 - 2); x < Math.min(w, tx1 + 2); x++) {
        if (dist[y * w + x] !== 1 || hash(x, y, 34) > 0.25) continue;
        const dx = (on(x - 1, y) ? 0 : -1) + (on(x + 1, y) ? 0 : 1), dy = (on(x, y - 1) ? 0 : -1) + (on(x, y + 1) ? 0 : 1);
        if (!dx && !dy) continue;
        const side = hash(x, y, 37) < 0.5 ? -1 : 1, n = 4 + (hash(x, y, 36) * 3 | 0);
        let a = Math.atan2(dy, dx) + (hash(x, y, 35) - 0.5) * 1.2, px = (x + 0.5 + (hash(x, y, 32) - 0.5) * 0.4) * sc, py = (y + 0.5 + (hash(x, y, 33) - 0.5) * 0.4) * sc, bend = 0.08;
        const st = sc * 0.2;
        ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(px, py);
        for (let m = 0; m < n; m++) { a += side * bend; bend *= 1.6; px += Math.cos(a) * st; py += Math.sin(a) * st; ctx.lineTo(px, py); }
        ctx.stroke();
      }
      // coloured by the ground under it
      map(ctx, BL.lineT, "source-in");
      // spore lights and flowers in their own colours, then the wash under everything
      map(B, BL.fineM, "copy"); fill(B, sparkPat, "source-in"); cut(B); put(B, "source-over");
      map(B, BL.washM, "copy"); cut(B); put(B, "destination-over");
      // the rim, in the owner's tint: a dark line just outside the edge and a bright one just inside it, meeting
      // exactly on the edge, with a soft glow inward, so the side that is Bloom reads on every ground and in every light
      if (own.size) {
        ctx.globalCompositeOperation = "source-over"; ctx.lineCap = ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(6,12,10,.58)"; ctx.lineWidth = 4;
        for (const o of own.values()) ctx.stroke(o.rim);
        for (const o of own.values()) {
          const k = o.key - 1, oc = [(k >> 16) & 255, (k >> 8) & 255, k & 255].map((v, i) => Math.min(255, Math.max(0, (v - [52.5, 30, 90][i]) * 4)));
          const lit = oc.map((v, i) => Math.round(v + ([230, 255, 238][i] - v) * 0.55)).join(","), glo = oc.map((v, i) => Math.round(v + ([170, 255, 210][i] - v) * 0.5)).join(",");
          // inside this owner's Bloom only (a second owner's outline is its own mask)
          if (own.size > 1) {
            const f = new Path2D();
            for (let y = ty0 - 2; y <= ty1; y++) for (let x = tx0 - 2; x <= tx1; x++) cell(x, y, (X, Y) => keyAt(X, Y) === o.key ? 1 : 0, f, null);
            mask(f); masked = true;
          }
          B.globalCompositeOperation = "source-over"; B.clearRect(X, Y, RW, RH); B.lineCap = B.lineJoin = "round";
          B.strokeStyle = `rgba(${glo},.16)`; B.lineWidth = 12; B.stroke(o.rim);
          B.strokeStyle = `rgba(${glo},.4)`; B.lineWidth = 5.5; B.stroke(o.rim);
          B.strokeStyle = `rgb(${lit})`; B.lineWidth = 3; B.stroke(o.rim);
          cut(B); put(B, "source-over");
          // the vine's leaves, inside the line
          ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = `rgb(${lit})`;
          const L = o.leaves;
          for (let i = 0; i < L.length; i += 5) {
            const lean = L[i + 3], side = L[i + 4] < 0.5 ? -1 : 1, a = lean + side * (0.9 + L[i + 4] * 0.4);
            const bx = L[i] + Math.cos(lean) * 1.2, by = L[i + 1] + Math.sin(lean) * 1.2;
            ctx.beginPath(); ctx.ellipse(bx + Math.cos(a) * 2, by + Math.sin(a) * 2, 2.6, 1.1, a, 0, TAU); ctx.fill();
          }
        }
      }
      for (const c of [ctx, A, B]) { c.globalCompositeOperation = "source-over"; c.restore(); }
    }
    return BL.cv;
  }
  // Draws the visible part of the Bloom layer (world rectangle vx, vy, vw, vh): one drawImage clipped to the Bloom's
  // extent, then spore motes that rise a little from the net and fade, each on its own slow cycle (additive, so
  // they read as light on dark ground and stay quiet on snow).
  let moteSpr = null;
  function bloomDraw(ctx, cv, T, vx, vy, vw, vh, now) {
    if (!BL || BL.cv !== cv || !BL.box) return;
    const k = cv.width / (BL.w * T);
    const [bx0, by0, bx1, by1] = BL.box;
    const x0 = Math.max(vx, bx0 * T), y0 = Math.max(vy, by0 * T), x1 = Math.min(vx + vw, bx1 * T), y1 = Math.min(vy + vh, by1 * T);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.drawImage(cv, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, x0, y0, x1 - x0, y1 - y0);
    if (!moteSpr) {
      moteSpr = ["rgba(170,255,225,", "rgba(255,200,240,"].map((c) => {
        const m = document.createElement("canvas"); m.width = m.height = 16;
        const g = m.getContext("2d"), rg = g.createRadialGradient(8, 8, 0, 8, 8, 8);
        rg.addColorStop(0, c + "1)"); rg.addColorStop(0.25, c + ".7)"); rg.addColorStop(1, c + "0)");
        g.fillStyle = rg; g.fillRect(0, 0, 16, 16); return m;
      });
    }
    const md = BL.prev, w = BL.w;
    const tx0 = Math.floor(x0 / T), ty0 = Math.floor(y0 / T), tx1 = Math.ceil(x1 / T), ty1 = Math.ceil(y1 / T);
    ctx.globalCompositeOperation = "lighter";
    for (let y = ty0; y < ty1; y++) for (let x = tx0; x < tx1; x++) {
      if (!md[(y * w + x) * 4 + 3] || hash(x, y, 61) > 0.04) continue;
      const f = (now / 4800 + hash(x, y, 62)) % 1;
      if (f > 0.65) continue;                                 // resting between rises
      const u = f / 0.65, a = Math.sin(u * Math.PI);
      ctx.globalAlpha = a * 0.55;
      const px = (x + 0.2 + 0.6 * hash(x, y, 63)) * T + Math.sin(u * 5 + x) * 2, py = (y + 0.3 + 0.5 * hash(x, y, 64)) * T - u * 16;
      ctx.drawImage(moteSpr[hash(x, y, 65) < 0.7 ? 0 : 1], px - 4, py - 4, 8, 8);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }

  // ---------- resources
  function coal(ctx, x, y, frac, t, id) {
    // the detailed coal and vents in buildings/resources.js take over when loaded; this simpler art is the fallback
    if (typeof RES2 !== "undefined") return RES2.coal(ctx, x, y, frac, t, id);
    // footprint 64x32 centred on (x,y)
    ellipse(ctx, x, y + 3, 34, 15, "rgba(25,20,15,.45)");
    const n = 4 + Math.ceil(frac * 7);
    for (let i = 0; i < n; i++) {
      const a = hash(id, i, 1), b = hash(id, i, 2), c = hash(id, i, 3);
      const px = x - 26 + a * 52, py = y - 9 + b * 18, r = 5 + c * 6;
      ctx.fillStyle = metal(ctx, px, py, r, "#1d1c20", "#5a5966", "#08080a");
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * TAU + a, rr = r * (0.7 + hash(id, i * 9 + k, 4) * 0.4);
        k ? ctx.lineTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.8) : ctx.moveTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.8);
      }
      ctx.closePath(); ctx.fill();
      if ((Math.sin(t * 2 + i * 1.7 + id) + 1) * 0.5 > 0.93) circle(ctx, px - r * 0.3, py - r * 0.3, 1.2, "rgba(255,255,255,.9)");
    }
  }
  function vent(ctx, x, y, frac, t) {
    if (typeof RES2 !== "undefined") return RES2.vent(ctx, x, y, frac, t);
    // a natural rift: cracked stone around a glowing fissure, crystal growths and luminous wisps curling up
    if (frac <= 0) {
      // exhausted: a cold, dark scar with dead grey crystals and no light or vapour
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = "rgba(24,22,26,.8)"; ctx.beginPath();
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 24 + Math.sin(i * 2.7) * 5; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#0a090c"; ctx.beginPath(); ctx.moveTo(-17, -3); ctx.lineTo(-6, -6); ctx.lineTo(3, -3); ctx.lineTo(16, -5); ctx.lineTo(14, 2); ctx.lineTo(2, 4); ctx.lineTo(-8, 6); ctx.lineTo(-16, 3); ctx.closePath(); ctx.fill();
      for (const [cx, cy, s0, a0] of [[-20, -10, 1, -0.4], [19, 9, 0.9, 0.5], [-12, 14, 0.75, 2.6], [15, -14, 0.7, -2.2]]) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(a0);
        for (let j = 0; j < 2; j++) { const hh = (6 - j * 2) * s0, ww = (2.4 - j * 0.5) * s0, off = (j - 0.5) * 3 * s0;
          ctx.beginPath(); ctx.moveTo(off - ww, 0); ctx.lineTo(off, -hh); ctx.lineTo(off + ww, 0); ctx.closePath(); ctx.fillStyle = "#4a4850"; ctx.fill(); ctx.strokeStyle = "#222"; ctx.lineWidth = 0.6; ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore();
      return;
    }
    const k = 0.15 + 0.85 * frac, pulse = 0.75 + 0.25 * Math.sin(t * 2.2);
    const g = ctx.createRadialGradient(x, y, 3, x, y, 54);
    g.addColorStop(0, `rgba(150,255,235,${0.55 * k * pulse})`); g.addColorStop(0.4, `rgba(90,140,220,${0.28 * k})`); g.addColorStop(1, "rgba(60,40,90,0)");
    circle(ctx, x, y, 54, g);
    // scorched, crazed ground
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = "rgba(40,36,44,.75)";
    ctx.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, r = 24 + Math.sin(i * 2.7) * 5; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); }
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU + 0.3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a + 0.15) * 20, Math.sin(a + 0.15) * 16); ctx.lineTo(Math.cos(a - 0.1) * 34, Math.sin(a - 0.1) * 27);
      ctx.strokeStyle = `rgba(120,240,230,${0.35 * k})`; ctx.lineWidth = 1.3; ctx.stroke();
    }
    // the fissure itself
    const fg = ctx.createLinearGradient(-16, 0, 16, 0);
    fg.addColorStop(0, "rgba(40,30,70,0)"); fg.addColorStop(0.5, `rgba(200,255,245,${0.9 * k * pulse})`); fg.addColorStop(1, "rgba(40,30,70,0)");
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-17, -3); ctx.lineTo(-6, -6); ctx.lineTo(3, -3); ctx.lineTo(16, -5); ctx.lineTo(14, 2); ctx.lineTo(2, 4); ctx.lineTo(-8, 6); ctx.lineTo(-16, 3); ctx.closePath(); ctx.fill();
    // crystal clusters
    for (const [cx, cy, s0, a0] of [[-20, -10, 1, -0.4], [19, 9, 0.9, 0.5], [-12, 14, 0.75, 2.6], [15, -14, 0.7, -2.2]]) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a0);
      for (let j = 0; j < 3; j++) {
        const hh = (9 - j * 2) * s0, ww = (2.6 - j * 0.5) * s0, off = (j - 1) * 3 * s0;
        ctx.beginPath(); ctx.moveTo(off - ww, 0); ctx.lineTo(off, -hh); ctx.lineTo(off + ww, 0); ctx.lineTo(off, hh * 0.3); ctx.closePath();
        ctx.fillStyle = `rgba(${120 + j * 30},${220 - j * 20},255,${0.75 * k})`; ctx.fill();
        ctx.strokeStyle = "rgba(230,255,255,.5)"; ctx.lineWidth = 0.6; ctx.stroke();
      }
      ctx.restore();
    }
    // wisps of aether rising and curling
    for (let i = 0; i < 7; i++) {
      const life = ((t * 0.35 + i / 7) % 1);
      const sx = Math.sin(i * 4.1) * 10, rise = life * 34;
      const wx = sx + Math.sin(life * 6 + i) * 6, wy = -rise;
      circle(ctx, wx, wy, 2.5 + life * 5, `rgba(${150 + i * 10},${230},${255},${(1 - life) * 0.35 * k})`);
    }
    ctx.restore();
  }

  // ---------- infantry (drawn facing +x, centred at origin)
  // WW: the legs' pace (radians per second at the unit's own speed; t is its walk clock, game.js walked()), set per
  // kind in unit() to the cadence of its oblique gait (speed / stride: long running strides, about one and a half a
  // second for infantry) where that is calmer than the art's own: both views step alike
  let WW = 13;
  const wwCache = {};
  function stepW(kind, fl) {
    const chg = kind === "boar" && fl & (1 << 18), key = chg ? "boar|c" : kind;
    let w = wwCache[key];
    if (w != null) return w;
    const d = typeof OB !== "undefined" && OB.UNITS && OB.UNITS[kind], u = window.GAME_DATA.units[kind];
    if (!d || !u || !d.stride) return 13;
    const st = typeof d.stride === "function" ? d.stride({ fl: chg ? 1 << 18 : 0 }) : d.stride;
    return (wwCache[key] = TAU * u.speed * 32 / st);
  }
  function legs(ctx, t, moving, spread, col) {
    const s = moving ? Math.sin(t * WW) * 4.2 : 0;
    ellipse(ctx, s, -spread, 3, 1.8, col || "#2a241d");
    ellipse(ctx, -s, spread, 3, 1.8, col || "#2a241d");
    return s;
  }
  function gait(ctx, t, moving) {          // marching: the shoulders counter-swing against the stride and the body bobs
    if (!moving) return;
    const c = Math.cos(t * WW), b = 1 + c * c * 0.05;
    ctx.rotate(-Math.sin(t * WW) * 0.1); ctx.scale(b, b);
  }
  function infantry(ctx, kind, col, t, fl, anim) {
    const moving = fl & 1, firing = fl & 2;
    if (kind === "sprig") {
      // a small bark-skinned wood-sprite in a hood of the owner's colour, a wicker basket on its back
      // it floats: no legs, a soft shadow on the ground apart from the body, which bobs slowly over it and sways as it
      // drifts, a wisp of root and light trailing behind (the bob: anim, about 1.2 a second on the move)
      const h = hit(0.3), wd = wind(cdOf("sprig"), 0.45), bob = Math.sin(anim * (moving ? 7.5 : 2.9)), lift = 3.2 + bob * 0.8;
      // (the art turns with the unit: "down the screen" in its own frame, for the shadow and the lift)
      const m = ctx.getTransform(), dl = Math.hypot(m.c, m.a) || 1, dx = -m.c / dl, dy = m.a / dl;
      ctx.fillStyle = `rgba(0,0,0,${0.24 - bob * 0.05})`; ctx.beginPath(); ctx.arc(dx * 1.5, dy * 1.5, 3.6 - bob * 0.3, 0, TAU); ctx.fill();   // the shadow
      circle(ctx, dx * 1.5, dy * 1.5, 5.4, "rgba(160,230,130,.12)");                                    // its light on the ground
      ctx.save(); ctx.translate(-dx * lift, -dy * lift);
      const tw = moving ? Math.sin(anim * 7.5 - 0.6) * 1.4 : Math.sin(anim * 2.9 + 1) * 0.6;           // the wisp, swinging behind
      const tx = -6.5 + dx * lift * 0.8, ty = tw + dy * lift * 0.8;                                   // its tip hangs toward the ground
      ctx.strokeStyle = "#3e2c1c"; ctx.lineCap = "round"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-1.5, 0); ctx.quadraticCurveTo(-4.5, tw * 0.5, tx, ty); ctx.stroke();
      ctx.lineWidth = 0.8; ctx.strokeStyle = "#5c7a3a"; ctx.beginPath(); ctx.moveTo(-2, -0.4); ctx.quadraticCurveTo(-4.8, tw * 0.5 - 0.4, tx, ty - 0.3); ctx.stroke();
      ctx.lineCap = "butt";
      circle(ctx, tx, ty, 2.6, "rgba(160,240,120,.3)"); circle(ctx, tx, ty, 1.2, "rgba(230,255,200,.95)");
      ctx.save(); if (moving) ctx.rotate(-Math.sin(anim * 7.5) * 0.1); ctx.translate(h * 1.8 - wd * 0.6, 0);   // swaying as it drifts; darts into a jab
      circle(ctx, -4.4, 0, 3.6, org(ctx, -4.4, 0, 3.6, "#9a7a4a"), "#3a2812", 0.7);                            // basket
      ctx.strokeStyle = "rgba(50,34,14,.6)"; ctx.lineWidth = 0.5;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-4.4 + k * 1.2, -3.3); ctx.lineTo(-4.4 + k * 1.2, 3.3); ctx.stroke(); }
      if (fl & 4) { circle(ctx, -4.6, -0.6, 1.4, "#141316"); circle(ctx, -3.8, 0.9, 1.2, "#1c1a1e"); circle(ctx, -5.2, 1, 1.1, "#18161a"); }
      if (fl & 8) { circle(ctx, -4.4, 0, 2.6, "rgba(160,240,230,.9)"); circle(ctx, -4.4, 0, 4.6, "rgba(120,240,225,.2)"); }
      ellipse(ctx, 0.6, 0, 2.6, 3.4, org(ctx, 0.6, 0, 3.4, "#6a5236"), "#24180c", 0.6);
      const w = (fl & 64) ? Math.sin(anim * 14) * 0.7 : wd * 1.3 - h * 1.6;                                      // sickle raised, then hacked across
      if (h > 0) swoosh(ctx, 2, 2.8, 5, 1.3, w, h, 1.2);
      ctx.save(); ctx.translate(2, 2.8); ctx.rotate(w); line(ctx, 0, 0, 4, 0.4, "#6a5030", 1); ctx.beginPath(); ctx.arc(4.5, -1, 1.4, 0.2, 2.4); ctx.strokeStyle = "#b8b4a8"; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore();
      circle(ctx, 1.3, 0, 2.5, org(ctx, 1.3, 0, 2.5, shade(col, -0.2)), shade(col, -0.6), 0.5);                  // team hood
      ellipse(ctx, 3.1, 0, 0.8, 1.3, "#8a6a48");
      ctx.fillStyle = "#4a6232"; ctx.beginPath(); ctx.ellipse(-0.4, 0, 1, 2.4, 0, 0, TAU); ctx.fill();            // leafy crest
      ctx.restore();
      ctx.restore();
      return;
    }
    if (fl & 32) circle(ctx, 0, 0, 11, "rgba(190,90,220,.25)");
    if (kind === "engineer") {
      legs(ctx, t, moving, 3.2);
      const h = hit(0.28), wd = wind(cdOf("engineer"), 0.5);
      ctx.save(); gait(ctx, t, moving); ctx.translate(h * 1.2, 0);
      if (fl & 4) { circle(ctx, -6, 0, 3.6, "#141316", "#000"); circle(ctx, -7, -1, 0.9, "#777"); }
      if (fl & 8) { rrect(ctx, -9, -3, 5, 6, 1.5, "#2a6d68", C.brass, 1); circle(ctx, -6.5, 0, 1.6, C.aether); }
      ellipse(ctx, 0, 0, 4.5, 6.2, mix("#6b4a2b", col, 0.5), "#2b1d10", 0.8);         // coveralls in the owner's colour
      line(ctx, -3, -5.5, 2, -5.5, col, 2.2);
      // wrench: hauled back over the shoulder, then brought down on the blow; tinkering jiggle while repairing
      const w = (h > 0 || wd > 0) ? wd * 1.2 - h * 1.1 : (fl & 64) ? Math.sin(anim * 16) * 0.6 : moving ? Math.sin(t * WW) * 0.35 : 0;
      if (h > 0) swoosh(ctx, 3, 4.5, 8, 1.2, w, h, 1.6);
      ctx.save(); ctx.translate(3, 4.5); ctx.rotate(w);
      line(ctx, 0, 0, 7, 0, "#9ea0a6", 1.6); circle(ctx, 7.5, 0, 1.6, null, "#9ea0a6", 1.2);
      ctx.restore();
      circle(ctx, 0.5, 0, 3.4, C.skin);
      ellipse(ctx, 0, 0, 3.4, 3.6, "#5b3d22");
      circle(ctx, 2.2, -1.3, 1.1, C.brass, "#000", 0.5); circle(ctx, 2.2, 1.3, 1.1, C.brass, "#000", 0.5);
      ctx.restore();
      return;
    }
    if (kind === "rifleman") {
      // rifle at port arms on the march, shouldered in a fight; kicks on each shot, then the bolt is worked
      const cd = cdOf("rifleman"), fight = inCombat(cd), kick = hit(0.2) * 2.2;
      legs(ctx, t, moving, 3.4);
      ctx.save(); gait(ctx, t, moving); ctx.translate(-kick * 0.4, 0);
      ellipse(ctx, 0, 0, 4.8, 6.6, col, "rgba(0,0,0,.5)", 0.8);
      line(ctx, -3.5, -5, 3, 5, "#efe9d8", 1.1); line(ctx, -3.5, 5, 3, -5, "#efe9d8", 1.1);
      ctx.save(); ctx.translate(1, 3.6); ctx.rotate(fight ? 0 : moving ? -0.75 : -0.2); ctx.translate(-kick, 0);
      line(ctx, 0, 0, 12, 0, "#4a3320", 1.8); line(ctx, 7, 0, 13.5, 0, "#777980", 1.2);
      const bolt = shotAge > 0.3 && shotAge < 0.85 ? Math.sin((shotAge - 0.3) / 0.55 * Math.PI) : 0;
      circle(ctx, 4.6 - bolt * 2.6, -1 - bolt * 0.6, 1.1, C.skin); circle(ctx, 9, 0.4, 1.1, C.skin);   // hands: one works the bolt
      if (fight) muzzle(ctx, 14, 0, 1.6);
      ctx.restore();
      circle(ctx, 0.5, 0, 3.6, "#1f2233"); circle(ctx, 2.6, 0, 1, C.brass);
      ctx.restore();
      return;
    }
    if (kind === "flamer") {
      // made to stand out from the riflemen: a bulky pale asbestos coat (the owner's colour on the shoulder cape and
      // the tank bands), two big copper fuel tanks across his back, a thick hose to the lance, a pilot light always
      // burning orange at the nozzle, a heavy hood round a gas mask with glowing eyes
      legs(ctx, t, moving, 4.4, "#1d1a16");
      const burn = firing || shotAge < 0.35;
      ctx.save(); gait(ctx, t, moving); if (burn) ctx.translate(-0.8 + Math.sin(anim * 31) * 0.3, 0);   // braced against the jet
      ellipse(ctx, -0.5, 0, 6.6, 8.4, "#b08c60", "rgba(0,0,0,.6)", 0.9);                               // the coat
      for (const sy of [-1, 1]) {                                                                       // the tanks
        const y0 = sy < 0 ? -8.2 : 0.6;
        rrect(ctx, -13.5, y0, 9, 7.6, 3.6, metal(ctx, -9, y0 + 3.8, 6, C.copper, "#f0b07c", C.copperDark), "#3a1c0b", 0.9);
        line(ctx, -9.6, y0 + 0.6, -9.6, y0 + 7, shade(col, -0.1), 2.2);                                // the owner's colour band
        line(ctx, -12, y0 + 0.8, -12, y0 + 6.8, C.brassDark, 1);
      }
      circle(ctx, -14.2, 0, 1.8, "#b01810", "#2a0804", 0.6); line(ctx, -15.6, 0, -12.8, 0, "#2a0804", 0.5);   // the valve wheel
      // the lance on its thick hose
      ctx.save(); ctx.translate(2, 4.5); ctx.rotate(burn ? Math.sin(anim * 5) * 0.12 : moving ? -0.3 + Math.sin(t * WW) * 0.08 : 0); ctx.translate(-2, -4.5);   // the lance sweeps the jet across the target
      ctx.strokeStyle = "#2e2a26"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-6, 5.5); ctx.quadraticCurveTo(-3, 9.5, 2.5, 4.8); ctx.stroke();
      line(ctx, 2, 4.5, 14, 2.5, "#2b2b30", 2.6); rrect(ctx, 12, 1, 4, 3, 1, C.brass); mark(ctx, 16.5, 2.5);
      if (burn) {
        for (let i = 0; i < 7; i++) {
          const k = ((anim * 6 + i / 7) % 1), x = 17 + k * 20, r = 1.8 + k * 4.5;
          circle(ctx, x, 2.5 + Math.sin(anim * 17 + i * 2.3) * k * 3, r, `rgba(255,${200 - k * 140 | 0},${70 - k * 50 | 0},${0.85 - k * 0.6})`);
        }
        circle(ctx, 17, 2.5, 2.2, "rgba(255,245,200,.95)");
      } else {                                                                                            // the pilot light
        const f = 0.85 + 0.15 * Math.sin(anim * 23);
        circle(ctx, 17.2, 2.5, 3.2 * f, "rgba(255,140,40,.35)"); circle(ctx, 17, 2.5, 1.7 * f, "rgba(255,190,80,.9)"); circle(ctx, 16.6, 2.5, 0.8, "rgba(150,200,255,.95)");
      }
      ctx.restore();
      // the owner's colour on a cape across the shoulders, then the hood and the mask
      ctx.fillStyle = col; ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.ellipse(-1.2, 0, 4.2, 7.2, 0, Math.PI * 0.5, Math.PI * 1.5); ctx.ellipse(-0.4, 0, 2.2, 7.2, 0, Math.PI * 1.5, Math.PI * 0.5, true); ctx.closePath(); ctx.fill(); ctx.stroke();
      circle(ctx, -0.2, 0, 4.9, "#a07c52", "#1a0e06", 0.8);                                             // the hood
      circle(ctx, 1.2, 0, 3.4, "#2c2b28");                                                               // the mask
      for (const sy of [-1.5, 1.5]) { circle(ctx, 2.8, sy, 1.35, "#ffb050", C.brass, 0.8); circle(ctx, 2.8, sy, 2.2, "rgba(255,160,60,.25)"); }
      circle(ctx, 4.7, 0, 1.5, C.iron, "#111", 0.6);
      ctx.restore();
      return;
    }
    if (kind === "sniper") {
      // deerstalker cap, long coat, enormous scoped elephant gun: carried sloped on the march, a heavy kick on the shot, then the bolt
      const cd = cdOf("sniper"), aim = inCombat(cd) || (fl & 256), kick = hit(0.4) * 3.6;
      legs(ctx, t, moving, 3.4);
      ctx.save(); gait(ctx, t, moving); ctx.translate(-kick * 0.35, 0); ctx.rotate(-hit(0.4) * 0.08);
      ellipse(ctx, -0.5, 0, 5.2, 7, mix("#4a5a35", col, 0.45), "rgba(0,0,0,.5)", 0.8);
      line(ctx, -4, -5, 3, 5, col, 2.4);
      ctx.save(); ctx.translate(0, 3.5); ctx.rotate(aim ? 0 : moving ? -0.6 : -0.25); ctx.translate(-kick, -3.5);
      line(ctx, -2, 3.5, 25, 3.5, "#4a3320", 2.2);
      line(ctx, 10, 3.5, 27, 3.5, "#3c3d42", 1.6);
      rrect(ctx, 3, 1.4, 11, 2.2, 1, C.brass, C.brassDark, 0.5);   // telescope sight
      circle(ctx, 14.3, 2.5, 1, "#9fe8ff");
      const bolt = shotAge > 0.6 && shotAge < 1.5 ? Math.sin((shotAge - 0.6) / 0.9 * Math.PI) : 0;
      circle(ctx, 1.5 - bolt * 3, 5 + bolt * 0.8, 1.1, C.skin);
      if (fl & 256) { ctx.save(); ctx.globalAlpha = 0.5 + 0.3 * Math.sin(anim * 20); line(ctx, 27, 3.5, 120, 3.5, "rgba(255,60,40,.55)", 1); ctx.restore(); }
      if (aim) muzzle(ctx, 27.5, 3.5, 2.4);
      ctx.restore();
      ellipse(ctx, 0.5, 0, 4.4, 3.9, "#8a6a44", "#3a2a18", 0.7);      // deerstalker
      line(ctx, -3, 0, 4, 0, "#5a4430", 0.8);
      ellipse(ctx, 4.2, 0, 1.4, 2.6, "#7a5a38");
      ctx.restore();
      return;
    }
    if (kind === "rocketeer") {
      // shoulder launcher: backblast and a kick on each launch, then a fresh rocket is slid into the breech
      const kick = hit(0.3) * 2.6;
      legs(ctx, t, moving, 3.6);
      if (shotAge < 0.45) {                                                                                   // backblast
        const k = shotAge / 0.45;
        for (let i = 0; i < 3; i++) circle(ctx, -10 - k * (8 + i * 4), 4 + (i - 1) * k * 4, 2.5 + k * (4 + i), `rgba(${k < 0.2 ? "255,200,120" : "200,196,186"},${0.6 * (1 - k)})`);
      }
      ctx.save(); gait(ctx, t, moving); ctx.translate(-kick * 0.4, 0);
      ellipse(ctx, 0, 0, 5.2, 7, col, "rgba(0,0,0,.5)", 0.8);
      ctx.save(); ctx.translate(-kick, 0);
      rrect(ctx, -8, 2, 22, 4.2, 2, metal(ctx, 2, 4, 10, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 0.8);
      const glow = shotAge < 0.25 ? 1 - shotAge / 0.25 : 0;
      circle(ctx, 14, 4.1, 1.6, glow ? `rgba(255,${180 + glow * 60 | 0},80,1)` : "#2a1d0a"); mark(ctx, 14, 4.1);
      rivets(ctx, [[-4, 4.1], [2, 4.1], [8, 4.1]], C.brassDark);
      const load = shotAge > 0.7 && shotAge < 1.5 ? 1 - (shotAge - 0.7) / 0.8 : 0;                         // reloading from the rear
      if (load > 0) { rrect(ctx, -9 - load * 8, 3, 6, 2.2, 1, "#7a2a1a", "#2a0a04", 0.5); circle(ctx, -9 - load * 8, 4.1, 1.1, C.skin); }
      ctx.restore();
      if (shotAge < 0.07) circle(ctx, 16, 4.1, 3.5, "rgba(255,220,140,.9)");
      circle(ctx, 0.5, 0, 3.5, "#5a3a22");
      circle(ctx, 2.5, -1.4, 1.2, "#7fd6e0", C.brass, 0.7); circle(ctx, 2.5, 1.4, 1.2, "#7fd6e0", C.brass, 0.7);
      ctx.restore();
      return;
    }
    if (kind === "surgeon") {
      // satchel bounces on the march; while treating someone an injector arm reaches out amid circling motes
      const healing = fl & (64 | 2);
      legs(ctx, t, moving, 3.4);
      ctx.save(); gait(ctx, t, moving);
      ellipse(ctx, 0, 0, 4.8, 6.6, "#e8e2cf", "rgba(0,0,0,.4)", 0.8);
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 4.8, 6.6, 0, 0, TAU); ctx.clip(); ctx.fillStyle = col; ctx.fillRect(-1.2, -7, 3, 14); ctx.restore();   // team tabard
      const bag = moving ? Math.sin(t * WW) * 1.2 : 0;
      rrect(ctx, -2 + bag, 5, 6, 4, 1, "#3d2a18", C.brass, 0.7);
      if (healing) {
        const r = Math.sin(anim * 6) * 0.8;
        line(ctx, 1, -3.5, 8 + r, -2.5, "#e8e2cf", 1.6); rrect(ctx, 8 + r, -3.4, 4, 1.8, 0.6, C.brass); line(ctx, 12 + r, -2.5, 14 + r, -2.5, "#ccc", 0.6);
        circle(ctx, 9.5 + r, -2.5, 0.7, "rgba(150,255,170,.95)");
        for (let i = 0; i < 3; i++) { const a = anim * 4 + i * 2.1; circle(ctx, 11 + Math.cos(a) * 3.5, -1 + Math.sin(a) * 3.5, 1.1, "rgba(150,255,170,.85)"); }
      }
      circle(ctx, 0.5, 0, 4.2, "#111"); circle(ctx, 0.5, 0, 2.9, "#1d1d1d", "#333", 0.6);
      ctx.restore();
      return;
    }
  }

  // ---------- machines
  function spider(ctx, col, t, fl, anim) {
    // tripod gait (alternate legs swing together, lifted ones reach further); on a strike the front pair rear up and stab
    const moving = fl & 1, h = hit(0.22), wd = wind(cdOf("spider"), 0.25);
    ctx.save(); ctx.translate(h * 2.5 - wd + (moving ? Math.sin(t * 32) * 0.4 : 0), 0);
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1, k = i % 3, grp = (i + (side > 0 ? 1 : 0)) % 2;
      const base = (k - 1) * 0.75;
      const ph = moving ? Math.sin(t * 16 + grp * Math.PI) * 0.35 * -side : 0, lift = moving ? Math.max(0, Math.cos(t * 16 + grp * Math.PI)) : 0;
      let a = side * (Math.PI / 2) + base * side * -1 + ph, reach = 1 + lift * 0.12;
      if (k === 2) { a += side * (wd * 0.5 - h * 0.55); reach += wd * 0.1 + h * 0.25; }
      const kx = Math.cos(a) * 9 * reach, ky = Math.sin(a) * 9 * reach;
      const fx = Math.cos(a) * 15 * reach + Math.cos(a + side * 0.6) * 2, fy = Math.sin(a) * 15 * reach;
      line(ctx, 0, 0, kx, ky, C.brassDark, 2.4); line(ctx, kx, ky, fx, fy, C.iron, 1.7);
      circle(ctx, kx, ky, 1.4 + lift * 0.4, C.brass);
    }
    circle(ctx, 0, 0, 9, metal(ctx, 0, 0, 9, C.brass, C.brassLight, C.brassDark), "#3a2a0c", 1);
    circle(ctx, 0, 0, 6.3, null, col, 3.4);
    gear(ctx, -1, 0, 4, 8, t * (moving ? 6 : 1.5), C.copper);
    const eye = h > 0 || wd > 0.5 ? "#ffb08a" : "#ff4a2a";
    circle(ctx, 7, -2.2, 1.5, eye); circle(ctx, 7, 2.2, 1.5, eye);
    for (const sd of [-1, 1]) line(ctx, 8, sd * 1.2, 10.5 + h, sd * (1.6 - h * 1.2 + wd * 0.8), "#ddd", 0.9);   // mandible snips
    ctx.save(); ctx.translate(-9, 0); ctx.rotate(anim * (moving ? 9 : 3));
    line(ctx, 0, -4, 0, 4, C.brassLight, 1.6); ctx.restore();
    ctx.restore();
  }
  function walker(ctx, col, t, fl, anim, trel) {
    // trel: the hull and guns twist on the hips toward what they shoot at while the legs keep walking (fires on the move)
    const moving = fl & 1;
    const s = moving ? Math.sin(t * 7) * 7 : 0, c = moving ? Math.cos(t * 7) : 0;
    // legs: the forward-swinging foot is lifted (drawn larger); a stamp of steam as each one lands
    for (const [side, off] of [[-1, s], [1, -s]]) {
      const up = Math.max(0, side * -c), fs = 1 + up * 0.2;
      line(ctx, 0, side * 7, off * 0.6, side * 11, C.ironDark, 4.5);
      line(ctx, off * 0.6, side * 11, off, side * 12, C.iron, 3.5);
      rrect(ctx, off - 4 * fs, side * 12 - 2.5 * fs, 9 * fs, 5 * fs, 2, C.ironDark, "#000", 0.6);
      const plant = moving ? (side * c - 0.75) * 4 : 0;
      if (plant > 0) circle(ctx, off - 6, side * 13, 2 + plant, `rgba(235,235,230,${0.35 * plant})`);
    }
    ctx.save(); ctx.rotate((trel || 0) + (moving ? Math.sin(t * 7) * 0.05 : 0));                             // the hull rolls with the stride
    // twin autocannons fire one after the other: each barrel kicks back, flashes and spits a spent casing
    for (const side of [-1, 1]) {
      const sa = side < 0 ? shotAge : shotAge - 0.22, kick = sa >= 0 && sa < 0.15 ? (1 - sa / 0.15) * 3 : 0;
      rrect(ctx, 4 - kick, side * 8 - 2.2, 18, 4.4, 1.5, C.ironDark, "#111", 0.6);
      rrect(ctx, 4, side * 8 - 3, 6, 6, 1.5, C.copper, C.copperDark, 0.6);
      if (sa >= 0 && sa < 0.9) { const keep = shotAge; shotAge = sa; muzzle(ctx, 22 - kick, side * 8, 1.9); shotAge = keep; }
      if (sa >= 0 && sa < 0.4) circle(ctx, 7 - sa * 10, side * (11 + sa * 25), 0.9, C.brassLight);
    }
    circle(ctx, 0, 0, 12, metal(ctx, 0, 0, 12, C.copper, "#e6a372", C.copperDark), "#3a1c0b", 1.2);
    ctx.beginPath(); ctx.arc(0, 0, 9, -1.4, 1.4); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI - 0.6, Math.PI + 0.6); ctx.stroke();
    rivets(ctx, Array.from({ length: 10 }, (_, i) => [Math.cos(i / 10 * TAU) * 10.5, Math.sin(i / 10 * TAU) * 10.5]));
    rrect(ctx, 4, -4, 5, 8, 2, "rgba(120,230,230,.55)", C.brass, 1);
    circle(ctx, -5, 0, 4, C.ironDark, C.brass, 1.2); circle(ctx, -5, 0, 2.4, "#111");
    ctx.restore();
    const puff = (anim * (moving ? 2.2 : 0.8)) % 1;                                                            // stack exhaust
    circle(ctx, -6 - puff * 9, puff * 2, 1.5 + puff * 3.5, `rgba(70,68,66,${0.35 * (1 - puff)})`);
  }
  function ironclad(ctx, col, t, fl, anim, trel) {
    const moving = fl & 1, firing = fl & 2;
    const off = moving ? (t * 30) % 6 : 0;
    for (const side of [-1, 1]) {
      rrect(ctx, -23, side * 13 - 5, 46, 10, 4, "#232327", "#0e0e10", 1);
      ctx.save(); ctx.beginPath(); ctx.rect(-23, side * 13 - 5, 46, 10); ctx.clip();
      for (let x = -26 + off; x < 24; x += 6) line(ctx, x, side * 13 - 5, x, side * 13 + 5, "#47474d", 1.6, "butt");
      ctx.restore();
    }
    rrect(ctx, -22, -10, 44, 20, 5, metal(ctx, -4, -4, 26, mix(C.iron, col, 0.3), C.ironLight, C.ironDark), "#18181b", 1.2);
    line(ctx, -20, -7.6, 20, -7.6, col, 3.6, "butt"); line(ctx, -20, 7.6, 20, 7.6, col, 3.6, "butt");
    rivets(ctx, [-16, -10, -4, 2, 8, 14].flatMap(x => [[x, -5.5], [x, 5.5]]), "#a9abb2");
    circle(ctx, -16, -4.5, 3, "#1b1b1d", C.brass, 1.2); circle(ctx, -16, 4.5, 3, "#1b1b1d", C.brass, 1.2);
    // turret (rotates independently of the hull; trel = turret angle relative to the hull)
    ctx.save(); ctx.translate(2, 0); ctx.rotate(trel || 0); ctx.translate(-2, 0);
    const recoil = shotAge < 0.5 ? -4.5 * (1 - shotAge / 0.5) * Math.min(1, shotAge / 0.03 + 0.3) : 0;
    rrect(ctx, 4 + recoil, -2.6, 28, 5.2, 2, "#2a2b30", "#0b0b0c", 0.8);
    rrect(ctx, 26 + recoil, -3.4, 6, 6.8, 1.5, C.brassDark);
    circle(ctx, 2, 0, 10, metal(ctx, 0, -2, 10, C.brass, C.brassLight, C.brassDark), "#3b2a0b", 1.2);
    circle(ctx, 2, 0, 5.5, null, "rgba(0,0,0,.35)", 1);
    rivets(ctx, Array.from({ length: 8 }, (_, i) => [2 + Math.cos(i / 8 * TAU) * 8, Math.sin(i / 8 * TAU) * 8]), C.brassDark);
    muzzle(ctx, 33 + recoil, 0, 2.6);
    ctx.restore();
    if (moving) { const k = (anim * 2.5) % 1; for (const sd of [-1, 1]) circle(ctx, -24 - k * 8, sd * 4.5, 1.5 + k * 3, `rgba(60,58,56,${0.35 * (1 - k)})`); }   // exhaust
  }
  let shotAge = 99;               // seconds since the unit being drawn last fired (set by the client per unit)
  // attack timing from shotAge: hit(d) is 1 the instant a blow lands and fades to 0 over d seconds;
  // wind(cd, lead) rises 0..1 over the last `lead` seconds before the next blow is due, while the unit is still fighting
  function hit(d) { return shotAge < d ? 1 - shotAge / d : 0; }
  function wind(cd, lead) { if (shotAge > cd + 0.7) return 0; const w = (shotAge - cd + lead) / lead; return w < 0 ? 0 : w > 1 ? 1 : w; }
  function inCombat(cd) { return shotAge < cd + 0.7; }
  let riderAge = 99;            // seconds since a Behemoth's riders last loosed (set by the client before drawing it)
  let aimRel = 0, aimAge = 99;  // a secondary (anti-air) turret: its angle relative to the hull and seconds since it fired (Dreadnought flak)
  const cdCache = {};
  function cdOf(kind) {
    if (cdCache[kind] === undefined) { const D = window.GAME_DATA, u = D && D.units && D.units[kind]; cdCache[kind] = (u && u.cd) || 1.2; }
    return cdCache[kind];
  }
  // a pale motion-smear arc for a fast swing (k = strength 0..1)
  function swoosh(ctx, x, y, r, a0, a1, k, w) {
    if (k < 0.08) return;
    ctx.beginPath(); ctx.arc(x, y, r, Math.min(a0, a1), Math.max(a0, a1));
    ctx.strokeStyle = `rgba(255,252,235,${0.5 * k})`; ctx.lineWidth = w || 2.4; ctx.lineCap = "round"; ctx.stroke();
  }
  // Where a weapon's shot leaves, as drawn: mark(ctx, x, y) at the tip of the weapon; muzzleOf(kind, trel) draws the
  // unit once (fighting, between shots) on a 1-pixel canvas and returns its first mark in the unit's own frame (x
  // forward, y to its right, before the unit's scale), so the client starts tracers, flames and smoke there instead
  // of at a fixed distance out along the aim (which missed every barrel held off-centre or turned on a turret).
  let markRec = null;
  function mark(ctx, x, y) {
    if (!markRec || markRec.p) return;
    const m = ctx.getTransform();
    markRec.p = [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  }
  const mzCache = {};
  let mzCtx = null;
  function muzzleOf(kind, trel) {
    const q = ((Math.round((trel || 0) / TAU * 32) % 32) + 32) % 32, key = kind + q;
    if (key in mzCache) return mzCache[key];
    if (!mzCtx) { const c = document.createElement("canvas"); c.width = c.height = 1; mzCtx = c.getContext("2d"); }
    const keep = shotAge; shotAge = 0.5; markRec = { p: null };
    mzCtx.setTransform(1, 0, 0, 1, 0, 0);
    try { mzCtx.save(); unitBody(mzCtx, kind, "#888888", 0, 0, 0, q / 32 * TAU); mzCtx.restore(); } catch (err) { markRec.p = null; }
    shotAge = keep; const p = markRec.p; markRec = null;
    return (mzCache[key] = p);
  }
  // muzzle flash + drifting smoke puff at (x, y) pointing +x, from shotAge
  function muzzle(ctx, x, y, size) {
    mark(ctx, x, y);
    if (shotAge < 0.07) {
      const f = 1 - shotAge / 0.07;
      circle(ctx, x + size * 0.9, y, size * (0.7 + f * 0.6), `rgba(255,190,70,${0.55 * f})`);
      ctx.fillStyle = `rgba(255,246,190,${f})`; ctx.beginPath();                                          // a hot, spiky star
      ctx.moveTo(x, y - size * 0.45); ctx.lineTo(x + size * 3.2, y); ctx.lineTo(x, y + size * 0.45); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + size * 0.7, y); ctx.lineTo(x + size * 1.5, y - size * 1.5); ctx.lineTo(x + size * 1.3, y); ctx.lineTo(x + size * 1.5, y + size * 1.5); ctx.closePath(); ctx.fill();
    }
    if (shotAge > 0.03 && shotAge < 0.9) { const k = shotAge / 0.9; circle(ctx, x + size * (0.8 + k * 3), y - k * size * 1.6, size * (0.5 + k * 1.6), `rgba(200,196,188,${0.45 * (1 - k)})`); }
  }
  function mortar(ctx, col, t, fl, anim) {
    // a tall two-legged artillery walker: copper boiler and smokestack at the back, armour plates in the owner's colour, and one
    // enormous long-barrelled siege gun along its spine that slams back on each shot in a blast of fire and steam
    const moving = fl & 1, st = moving ? Math.sin(t * 5) : 0, sc = moving ? Math.cos(t * 5) : 0;
    const recoil = shotAge < 0.6 ? -9 * Math.max(0, 1 - shotAge / 0.6) * Math.min(1, shotAge / 0.04 + 0.3) : 0;
    const jolt = hit(0.35) * 1.8, vent = shotAge < 1 ? shotAge : 1;
    for (const sd of [-1, 1]) {                                                                // heavy piston legs
      const o = st * 7 * sd, up = Math.max(0, sd * sc), fx = o + 1, fy = sd * 15, kx = o * 0.45 - 4, ky = sd * 13;
      line(ctx, -1, sd * 7, kx, ky, C.ironDark, 6.5); line(ctx, -1, sd * 7, kx, ky, C.iron, 3);
      line(ctx, kx, ky, fx, fy, C.ironDark, 5);
      line(ctx, 1, sd * 8.5, (kx + fx) / 2 + 1, (ky + fy) / 2, C.brass, 1.6);                   // hydraulic ram
      const fs = 1 + up * 0.22;                                                                // a lifted foot reads larger
      ctx.save(); ctx.translate(fx, fy); ctx.scale(fs, fs);
      rrect(ctx, -6, -3.4, 12, 6.8, 2, C.ironDark, "#0c0c0e", 0.8);
      for (const k of [-2.2, 0, 2.2]) line(ctx, 5, k, 8.5, k * 1.3, C.iron, 1.7);
      rrect(ctx, -4, -1.6, 7, 3.2, 1, col);
      ctx.restore();
      circle(ctx, kx, ky, 3.1, C.brass, "#2a1d0a", 0.8); circle(ctx, kx, ky, 1.2, C.brassDark);
      const plant = moving ? (-sd * sc - 0.7) / 0.3 : 0;                                     // steam hisses from the knee as each foot plants
      if (plant > 0) circle(ctx, kx - 2, ky + sd * 3, 2.5 + plant * 2, `rgba(236,236,232,${0.4 * plant})`);
      if (vent < 1) circle(ctx, kx - 3 - vent * 6, ky + sd * (3 + vent * 6), 3 + vent * 6, `rgba(236,236,232,${0.45 * (1 - vent)})`);
    }
    ctx.save(); ctx.translate(-jolt, 0); if (moving) ctx.rotate(st * 0.04);
    circle(ctx, -12, 0, 8, metal(ctx, -14, -3, 8, C.copper, "#e6a372", C.copperDark), "#3a1c0b", 1);     // boiler
    ctx.strokeStyle = "rgba(60,28,10,.7)"; ctx.lineWidth = 1; for (const r of [4, 6.4]) { ctx.beginPath(); ctx.arc(-12, 0, r, 1.6, 4.7); ctx.stroke(); }
    rrect(ctx, -10, -10, 22, 20, 5, metal(ctx, 0, -4, 16, C.iron, C.ironLight, C.ironDark), "#141418", 1.2);  // hull
    for (const sd of [-1, 1]) {                                                                // the owner's armour plates on the flanks
      rrect(ctx, -8.5, sd > 0 ? 5 : -10.5, 18, 5.5, 1.5, col, "rgba(0,0,0,.55)", 0.8);
      line(ctx, -8, sd * 6, 9, sd * 6, "rgba(0,0,0,.25)", 0.8);
      rivets(ctx, [[-6.5, sd * 7.8], [-1.5, sd * 7.8], [3.5, sd * 7.8], [8, sd * 7.8]], "#c9cbd2");
    }
    for (const sd of [-1, 1]) rrect(ctx, -5, sd * 4.8 - 1.8, 10, 3.6, 1, C.ironDark, "#0b0b0c", 0.6);    // gun cradle and recoil cylinders
    // the gun: brass breech, a long banded iron barrel and a slotted muzzle brake. Kicks back hard and eases forward again.
    ctx.save(); ctx.translate(recoil, 0);
    rrect(ctx, -10, -4.6, 15, 9.2, 2.5, metal(ctx, -4, -2, 8, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 1);
    ctx.beginPath(); ctx.moveTo(4, -3.5); ctx.lineTo(31, -2.5); ctx.lineTo(31, 2.5); ctx.lineTo(4, 3.5); ctx.closePath();
    ctx.fillStyle = "#3c3d43"; ctx.fill(); ctx.strokeStyle = "#0e0e10"; ctx.lineWidth = 0.9; ctx.stroke();
    line(ctx, 5, -1.7, 30, -1.1, "rgba(255,255,255,.2)", 1);
    for (const x of [8, 15, 22]) rrect(ctx, x, -3.7 + x * 0.03, 2, 7.4 - x * 0.06, 0.6, C.brassDark);
    rrect(ctx, 30, -4, 5.5, 8, 1.2, C.ironDark, "#0b0b0c", 0.8);
    line(ctx, 31.8, -4, 31.8, 4, "#0b0b0c", 0.8); line(ctx, 33.6, -4, 33.6, 4, "#0b0b0c", 0.8);
    rivets(ctx, [[-7, -2.5], [-7, 2.5], [1, -2.5], [1, 2.5]], C.brassDark);
    ctx.restore();
    circle(ctx, -14, -5, 2.8, C.ironDark, C.brass, 1.2); circle(ctx, -14, -5, 1.5, "#0a0a0a");          // smokestack
    circle(ctx, -6, 0, 1.6, "#e8e2cf", C.brass, 0.7); line(ctx, -6, 0, -5.2, -0.9, "#a01010", 0.5);     // pressure gauge
    ctx.restore();
    for (let i = 0; i < 2; i++) { const k = (anim * 0.7 + i * 0.5) % 1; circle(ctx, -15 - k * 10, -5 - k * 3, 1.5 + k * 4, `rgba(60,58,56,${0.3 * (1 - k)})`); }   // coal smoke
    if (vent < 1) circle(ctx, -14 - vent * 8, 4 + vent * 3, 3 + vent * 9, `rgba(236,236,232,${0.5 * (1 - vent)})`);                  // the safety valve lifts
    mark(ctx, 36 + recoil, 0);
    if (shotAge < 0.18) {                                                                      // muzzle blast, venting sideways through the brake
      const f = 1 - shotAge / 0.18, mx = 36 + recoil;
      circle(ctx, mx + 3, 0, 15 * f + 4, `rgba(255,150,50,${0.45 * f})`);
      circle(ctx, mx + 1, 0, 8 * f + 3, `rgba(255,230,140,${0.95 * f})`);
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.4; line(ctx, mx, 0, mx + Math.cos(a) * (12 + 12 * f), Math.sin(a) * (12 + 12 * f), `rgba(255,210,120,${0.7 * f})`, 2); }
      for (const sd of [-1, 1]) line(ctx, mx - 3, sd * 4, mx - 1, sd * (5 + 11 * f), `rgba(255,200,110,${0.8 * f})`, 2.5);
    }
    if (shotAge < 1.2) { const k = shotAge / 1.2; circle(ctx, 38 + k * 8, -k * 4, 4 + k * 10, `rgba(190,186,178,${0.4 * (1 - k)})`); }   // gun smoke
  }

  function propeller(ctx, x, y, r, t, n) {
    circle(ctx, x, y, r, "rgba(220,220,220,.14)");
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 40);
    for (let i = 0; i < (n || 2); i++) { ctx.rotate(TAU / (n || 2)); line(ctx, 0, 0, r, 0, "rgba(60,45,30,.85)", 2); }
    ctx.restore();
    circle(ctx, x, y, 1.6, C.brass);
  }
  function gyro(ctx, col, t, fl, anim) {
    // tail boom and tail rotor
    line(ctx, -4, 0, -20, 0, C.brassDark, 3);
    line(ctx, -14, 0, -20, 0, col, 3);
    propeller(ctx, -21, 0, 5, t * 1.4, 2);
    ellipse(ctx, 0, 0, 9, 6.5, metal(ctx, 1, -2, 9, mix(C.brass, col, 0.45), C.brassLight, C.brassDark), "#3d2b0e", 1);
    ellipse(ctx, 4, 0, 3.6, 3.2, "rgba(140,220,230,.7)", C.brassDark, 0.8);
    circle(ctx, -1, 0, 2.6, "#5a3a22"); circle(ctx, 0, -1, 0.8, C.brassLight); circle(ctx, 0, 1, 0.8, C.brassLight);
    line(ctx, 7, 3, 13, 3, "#2a2a2e", 1.6);
    mark(ctx, 15, 3);
    if (shotAge < 0.3 && (shotAge * 30 | 0) % 2 === 0) circle(ctx, 14.5, 3, 2.4, "rgba(255,220,120,.9)");     // a short chattering burst
    if (shotAge < 0.2) line(ctx, 15, 3, 15 + 12 + shotAge * 60, 3, `rgba(255,230,160,${0.8 - shotAge * 4})`, 0.8);
    // main rotor
    circle(ctx, 0, 0, 19, "rgba(230,230,230,.10)");
    ctx.save(); ctx.rotate(t * 45);
    for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); line(ctx, 0, 0, 19, 0, "rgba(50,40,30,.8)", 2.2); }
    ctx.restore();
    circle(ctx, 0, 0, 2.4, C.iron, C.brass, 1);
  }
  function envelope(ctx, L, Wd, fabric, dark, col, stripes) {
    const g = ctx.createLinearGradient(0, -Wd, 0, Wd);
    g.addColorStop(0, shade(fabric, 0.25)); g.addColorStop(0.45, fabric); g.addColorStop(1, dark);
    ellipse(ctx, 0, 0, L, Wd, g, "rgba(0,0,0,.55)", 1.2);
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, L, Wd, 0, 0, TAU); ctx.clip();
    for (let x = -L; x < L; x += 9) line(ctx, x, -Wd, x, Wd, "rgba(0,0,0,.12)", 1);
    for (const sx of stripes) { ctx.fillStyle = col; ctx.fillRect(sx - 4, -Wd, 8, Wd * 2); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(sx + 2.5, -Wd, 1.5, Wd * 2); }
    ctx.restore();
  }
  function fins(ctx, x, col) {
    ctx.fillStyle = shade(col, -0.2);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x - 10, -12); ctx.lineTo(x - 14, -12); ctx.lineTo(x - 9, 0); ctx.lineTo(x - 14, 12); ctx.lineTo(x - 10, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 0.8; ctx.stroke();
  }
  function dropship(ctx, col, t, fl) {
    fins(ctx, -24, col);
    envelope(ctx, 28, 14, "#cdbb94", "#7c6a48", col, [-8, 10]);
    // rigging net
    ctx.strokeStyle = "rgba(60,45,25,.35)"; ctx.lineWidth = 0.7;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.ellipse(0, 0, 26, 13 * Math.abs(k) / 2.2, 0, 0, TAU); ctx.stroke(); }
    propeller(ctx, -27, -9, 6, t, 3); propeller(ctx, -27, 9, 6, t + 0.3, 3);
    rrect(ctx, -6, -4, 14, 8, 2, "#5a3e24", "#24170b", 0.8);    // cargo gondola roof
    const cargo = (fl >> 9) & 15;
    for (let i = 0; i < Math.min(8, cargo); i++) circle(ctx, -4 + (i % 4) * 3.4, i < 4 ? -1.6 : 1.6, 1.1, "#ffd27a");
  }
  function dreadnought(ctx, col, t, fl, anim, trel) {
    fins(ctx, -30, col);
    envelope(ctx, 36, 17, "#6c6e75", "#2c2d32", col, [-14, 0, 14]);
    // riveted armour plates
    for (let x = -28; x <= 28; x += 7) { circle(ctx, x, -11, 0.9, "#b8bac2"); circle(ctx, x, 11, 0.9, "#b8bac2"); }
    propeller(ctx, -33, -12, 7, t, 3); propeller(ctx, -33, 12, 7, t + 0.2, 3);
    propeller(ctx, 6, -18, 5, t + 0.5, 3); propeller(ctx, 6, 18, 5, t + 0.7, 3);
    // chin cannon turret slung under the nose: swings onto targets instantly
    ctx.save(); ctx.translate(22, 0); ctx.rotate(trel || 0);
    rrect(ctx, 2, -2.8, 20, 5.6, 2, "#26272c", "#0b0b0c", 0.8);
    muzzle(ctx, 22, 0, 2.6);
    circle(ctx, 0, 0, 6.5, metal(ctx, -1, -1, 6.5, C.iron, C.ironLight, C.ironDark), "#111", 1);
    circle(ctx, 0, 0, 2.2, col);
    ctx.restore();
    if (!(fl & (1 << 18))) { circle(ctx, -6, 0, 3, C.ironDark, "#111", 0.8); return; }      // a capped mounting until Flak Turret is researched
    // dorsal flak turret: swings onto whatever it is shooting (aimRel from the client), twin barrels flashing in turn
    circle(ctx, -6, 0, 6, metal(ctx, -7, -1, 6, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 1);
    ctx.save(); ctx.translate(-6, 0); ctx.rotate(aimRel);
    const rk = aimAge < 0.12 ? (1 - aimAge / 0.12) * 2 : 0;
    line(ctx, 3, -1.5, 13 - rk, -1.5, "#1f1f22", 1.4); line(ctx, 3, 1.5, 13 - rk, 1.5, "#1f1f22", 1.4);
    if (aimAge < 0.06) { const f = 1 - aimAge / 0.06; circle(ctx, 14.5, 0, 2.6 * f + 1, `rgba(255,220,120,${0.85 * f})`); }
    ctx.restore();
    circle(ctx, -6, 0, 2, col);
  }

  function balloon(ctx, col, t, fl) {
    // basket under a round, gored envelope with a great brass lens
    rrect(ctx, -5, -4, 10, 8, 2, "#6e4c2c", "#2b1b0d", 0.8);
    const g = ctx.createRadialGradient(-5, -5, 2, 0, 0, 17);
    g.addColorStop(0, "#f1e2bd"); g.addColorStop(0.6, "#c9b184"); g.addColorStop(1, "#7a6644");
    circle(ctx, 0, 0, 16, g, "rgba(0,0,0,.55)", 1.2);
    ctx.save(); ctx.rotate(t * 0.2);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; line(ctx, 0, 0, Math.cos(a) * 16, Math.sin(a) * 16, i % 2 ? col : "rgba(90,70,40,.5)", i % 2 ? 4.2 : 1); }
    ctx.restore();
    circle(ctx, 0, 0, 5, metal(ctx, -1, -1, 5, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 1);
    circle(ctx, 0, 0, 2.6, `rgba(120,230,255,${0.6 + 0.3 * Math.sin(t * 3)})`);
    propeller(ctx, -17, 0, 5, t, 3);
    const stored = (fl >> 13) & 7;     // (Mites stored: fl bits 13-15)
    for (let i = 0; i < stored; i++) { const a = -Math.PI / 2 + (i - 2) * 0.45; circle(ctx, Math.cos(a) * 12, Math.sin(a) * 12 + 22, 1.8, C.brass, "#2a1d0a", 0.6); }
  }
  function mite(ctx, col, t, fl, anim) {
    const moving = fl & 1, h = hit(0.2);
    ctx.save(); ctx.translate(h * 2 + (moving ? Math.sin(t * 44) * 0.3 : 0), 0);                             // skitters; darts in to nip
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1, k = i % 2 ? 0.5 : -0.5;
      const ph = moving ? Math.sin(t * 22 + i * 1.7) * 0.4 : 0;
      const a = side * Math.PI / 2 + k + ph;
      line(ctx, 0, 0, Math.cos(a) * 6, Math.sin(a) * 6, C.iron, 1.3);
    }
    circle(ctx, 0, 0, 3.6, metal(ctx, -1, -1, 4, C.brass, C.brassLight, C.brassDark), "#2a1d0a", 0.6);
    circle(ctx, 0, 0, 2.4, col);
    circle(ctx, 3, 0, 1, "#ff4a2a");
    const o = (fl & 2) ? 1 - h : 0.3;                                                                          // pincers snap shut on the nip
    line(ctx, 3.5, -1.5, 6, -1 - o * 1.5, "#ddd", 0.8); line(ctx, 3.5, 1.5, 6, 1 + o * 1.5, "#ddd", 0.8);
    ctx.restore();
  }


  // ---------- Verdant Court creatures (drawn facing +x)
  // Natural, muted materials (bark, hide, linen, feather) shaded like the Concord's metal; every creature
  // carries a big patch of its owner's colour: a cloak or mantle for the fey, war paint and harness cloth for beasts.
  function fey(ctx, kind, col, t, fl, anim) {
    const moving = fl & 1, firing = fl & 2;
    const cloak = shade(col, -0.18), cloakDk = shade(col, -0.55), skin = "#c9aa84";
    if (kind === "archer") {
      // ranger: team cloak streaming behind, leather jerkin, and a long yew bow held out front
      legs(ctx, t, moving, 3, "#2a2218");
      ctx.save(); gait(ctx, t, moving);
      const fw = Math.sin(anim * 6) * (moving ? 1.3 : 0.5), tail = moving ? -10 : -8.5;                  // cloak streams out behind on the march
      ctx.beginPath(); ctx.moveTo(1.5, -4.8); ctx.quadraticCurveTo(-5, -6.5, tail, -1.5 + fw); ctx.lineTo(tail + 0.3, 1.5 + fw); ctx.quadraticCurveTo(-5, 6.5, 1.5, 4.8); ctx.closePath();
      ctx.fillStyle = org(ctx, -3, 0, 7, cloak); ctx.fill(); ctx.strokeStyle = cloakDk; ctx.lineWidth = 0.7; ctx.stroke();
      for (let i = 0; i < 5; i++) {                                                                       // leaf trim along the cloak's hem
        const f = i / 4, lx = tail + 0.4 + f * 0.2, ly = (-1.5 + f * 3) + fw, la = (f - 0.5) * 1.2;
        ellipse(ctx, lx - 0.4, ly, 1.3, 0.7, i % 2 ? "#5e8a3a" : "#7aa04a", "rgba(20,40,10,.6)", 0.3);
        if (i < 4) ellipse(ctx, -3.5 - f * 3, (i < 2 ? -1 : 1) * (5.6 - f * 1.5), 1.1, 0.6, "#6a9442");
        void la;
      }
      // quiver slung across the back, over the drawing (right) shoulder: fletchings stick up by the shoulder
      ctx.save(); ctx.translate(-4.6, 3.6); ctx.rotate(0.5);
      rrect(ctx, -4.2, -1.6, 7, 3.2, 1.4, org(ctx, -1, -0.5, 4, "#6a4a2a"), "#20140a", 0.6);
      line(ctx, -2.6, -1.6, -2.6, 1.6, "#c8a050", 0.5); line(ctx, 1, -1.6, 1, 1.6, "#c8a050", 0.5);   // brass bands
      for (let i = 0; i < 4; i++) { const y = -1.1 + i * 0.75; line(ctx, 2.8, y, 4.8, y + (i - 1.5) * 0.25, i % 2 ? "#e8e0c8" : "#b84030", 0.8); }
      ctx.restore();
      ellipse(ctx, 0, 0, 3.2, 4.4, org(ctx, 0, 0, 4.4, "#5e4a32"), "#20160c", 0.6);                      // jerkin
      line(ctx, -2.2, -3.2, 1.6, 3.8, "#3a2614", 0.8);                                                     // quiver strap
      // Bow timing follows the real attack: an arrow sits nocked while walking or standing; at shotAge 0 the string snaps
      // forward and the arrow flies; the hand goes back over the shoulder to the quiver, nocks a fresh arrow and draws it
      // so it is at full draw exactly when the next shot is due. Lowered on the march.
      const cd = cdOf("archer"), fight = inCombat(cd), s = shotAge;
      const tReach = 0.06, tBack = tReach + cd * 0.25, tNock = tBack + cd * 0.2, tFull = cd * 0.95;
      let draw = 0.12, reach = 0, nocked = true;
      if (fight) {
        if (s < tReach) { nocked = false; reach = 0; draw = 0; }
        else if (s < tBack) { nocked = false; reach = (s - tReach) / (tBack - tReach); draw = 0; }
        else if (s < tNock) { nocked = false; reach = 1 - (s - tBack) / (tNock - tBack); draw = 0; }
        else { const k = Math.min(1, Math.max(0, (s - tNock) / Math.max(0.05, tFull - tNock))); draw = k * k * (3 - 2 * k); }
      }
      const kick = hit(0.12), lower = fight ? -kick * 0.12 : moving ? 0.55 : 0.18;
      const emp = !!(fl & (1 << 21));
      ctx.save(); ctx.translate(1, 0); ctx.rotate(lower); ctx.translate(-1, 0);
      const twang = s < 0.18 ? Math.sin(s * 160) * 1.3 * (1 - s / 0.18) : 0;
      const nx = (nocked ? 6.6 - draw * 4.4 : 6.6 + twang), tip = 9.5 - draw * 0.9, tx = 6.4 - draw * 1.5;
      // drawing hand: on the string when nocked, else travelling to the quiver mouth and back (arcing out over the shoulder)
      const qx = -3.2, qy = 6.2, ra = reach * reach * (3 - 2 * reach);
      const hx = nocked ? nx : (s < tReach ? 4.4 : 6 + (qx - 6) * ra), hy = nocked ? 0.5 : (s < tReach ? 1.2 : 0.8 + (qy - 0.8) * ra + Math.sin(ra * Math.PI) * 2);
      line(ctx, 1, -3.4, 6.6 + kick, -1.2, "#5e4a32", 1.4); line(ctx, 1, 3.4, hx - 0.4, hy, "#5e4a32", 1.4);   // arms
      rrect(ctx, 3.2, -2.9, 2.4, 1.3, 0.5, "#3a2614", null);                                               // leather bracer on the bow arm
      circle(ctx, hx, hy, 0.85, skin);
      ctx.beginPath(); ctx.moveTo(tx, -tip); ctx.bezierCurveTo(10.5 + kick, -5.5, 10.5 + kick, 5.5, tx, tip); ctx.strokeStyle = "#4a2e16"; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.strokeStyle = "#8a6a44"; ctx.lineWidth = 0.6; ctx.stroke();
      line(ctx, 9.7 + kick, -1, 9.7 + kick, 1, "#c8b88a", 1.4);                                            // grip wrap
      mark(ctx, 10.5 + kick, 0);
      line(ctx, tx, -tip, nx, 0, "#ddd6c0", 0.45); line(ctx, nx, 0, tx, tip, "#ddd6c0", 0.45);
      const arrow = (ax, ay, ang) => {
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
        if (emp) {                                                                                         // empowered shot ready: moonsilver glow
          const p = 0.75 + 0.25 * Math.sin(anim * 9);
          line(ctx, 0, 0, 9, 0, `rgba(170,240,255,${0.45 * p})`, 2.6);
          circle(ctx, 8.6, 0, 3.2, `rgba(190,245,255,${0.35 * p})`);
        }
        line(ctx, 0, 0, 8.5, 0, emp ? "#d8f4ff" : "#6a5034", 0.9);
        ctx.fillStyle = emp ? "#ffffff" : "#c0c6c8"; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(7.6, -0.9); ctx.lineTo(7.6, 0.9); ctx.closePath(); ctx.fill();
        line(ctx, 0, -0.8, 1.6, 0, emp ? "#9ae8ff" : "#c04030", 0.7); line(ctx, 0, 0.8, 1.6, 0, emp ? "#9ae8ff" : "#e8e0c8", 0.7);   // fletching
        ctx.restore();
      };
      if (nocked) arrow(nx, 0, 0);
      else if (s >= tBack) arrow(hx - 1, hy, Math.atan2(-hy, 6.6 - hx) * 0.8);                            // fresh arrow carried back to the string
      if (s < 0.1) { const x = 13 + s * 220; line(ctx, x, 0, x + 7, 0, `rgba(230,220,190,${1 - s * 10})`, 0.9); line(ctx, x, -0.7, x + 1.2, 0, `rgba(200,70,50,${1 - s * 10})`, 0.6); }   // the loosed arrow
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-4.4, 0); ctx.arc(0.6, 0, 3, -2.44, 2.44); ctx.closePath();                    // hood, peaked at the back
      ctx.fillStyle = org(ctx, 0.6, 0, 3.4, cloakDk); ctx.fill(); ctx.strokeStyle = "#100804"; ctx.lineWidth = 0.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(0.6, 0, 3, -0.9, 0.9); ctx.strokeStyle = "#6a9442"; ctx.lineWidth = 0.6; ctx.stroke();   // leafy hood rim
      ellipse(ctx, 2.4, 0, 1, 1.6, skin);
      ctx.restore();
      return;
    }
    if (kind === "oracle") {
      // seer in a long linen robe with the owner's stole, a hooded lantern swinging from her staff
      const pulse = 0.6 + 0.4 * Math.sin(anim * 3), cast = Math.max(hit(0.9), firing ? 0.7 : 0);
      legs(ctx, t, moving, 2.6, "#7a7262");
      ctx.save(); gait(ctx, t, moving);
      const hem = Math.sin(anim * 2) * 0.6 + (moving ? Math.sin(t * WW) * 1.2 : 0), hx = moving ? -10.5 : -9;
      ctx.beginPath(); ctx.moveTo(2, -4.5); ctx.quadraticCurveTo(-6, -7.5, hx, hem); ctx.quadraticCurveTo(-6, 7.5, 2, 4.5); ctx.closePath();
      ctx.fillStyle = org(ctx, -3, 0, 8, "#cdc3a8"); ctx.fill(); ctx.strokeStyle = "#6a624e"; ctx.lineWidth = 0.7; ctx.stroke();   // trailing robe
      ctx.fillStyle = org(ctx, 0, 0, 6, cloak); ctx.beginPath(); ctx.moveTo(2.4, -4.4); ctx.lineTo(-4, -2.2 + hem * 0.3); ctx.lineTo(-4, 2.2 + hem * 0.3); ctx.lineTo(2.4, 4.4); ctx.lineTo(0.5, 0); ctx.closePath(); ctx.fill();   // stole
      // staff thrust up and forward while casting; the lantern swings on its cord and flares
      const sx = 12 + cast * 3, sy = 5 - cast * 4.5;
      line(ctx, -1, 5, sx, sy, "#5a4028", 1.3);
      const lx = sx + Math.sin(anim * 2.1) * 0.8 + (moving ? Math.sin(t * WW + 1) * 1.6 : 0), ly = sy + 2.5 - cast * 1.5;
      line(ctx, sx, sy, lx, ly, "#3a2a1a", 0.7);
      const glow = Math.min(1, 0.7 + 0.3 * pulse + cast * 0.3);
      rrect(ctx, lx - 1.4, ly - 0.2, 2.8, 3.4, 0.8, `rgba(255,236,170,${glow})`, "#7a6030", 0.6);
      circle(ctx, lx, ly + 1.5, 5.5 + cast * 5, `rgba(255,230,160,${0.14 * pulse + cast * 0.22})`);
      if (cast > 0.05) {                                                                                  // a slowly turning ring of runes
        ctx.save(); ctx.translate(lx, ly + 1.5); ctx.rotate(anim * 1.6);
        ctx.strokeStyle = `rgba(255,240,190,${0.75 * cast})`; ctx.lineWidth = 0.7;
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, 7 + cast * 2, k * 2.09, k * 2.09 + 1.3); ctx.stroke(); }
        for (let k = 0; k < 4; k++) { const a = -anim * 3 + k * 1.57; circle(ctx, Math.cos(a) * 4.5, Math.sin(a) * 4.5, 0.7, `rgba(255,250,210,${cast})`); }
        ctx.restore();
      }
      circle(ctx, 0.6, 0, 3, org(ctx, 0.6, 0, 3, "#bfb59a"), "#5a523e", 0.6);
      ctx.beginPath(); ctx.arc(0.6, 0, 3.2, -1.1, 1.1); ctx.strokeStyle = "#c8a85a"; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.restore();
      return;
    }
    if (kind === "veilblade") {
      // crouched duellist in dark leathers; a long scarf of the owner's colour trails behind
      legs(ctx, t, moving, 3.6, "#18141a");
      const cd = cdOf("veilblade"), h = hit(0.32), wd = wind(cd, 0.5);
      ctx.save(); gait(ctx, t, moving); ctx.translate(h * 3.2 - wd * 1.4, 0);                           // coils, then lunges into the cut
      const wave = Math.sin(anim * 7) * (moving ? 2.2 : 1.2), sl = -13 - (moving ? 2 : 0) - h * 3;
      ctx.beginPath(); ctx.moveTo(-2, -1.4); ctx.quadraticCurveTo(-8, -2.5 + wave, sl, wave * 1.8); ctx.lineTo(sl + 0.5, 2 + wave * 1.8); ctx.quadraticCurveTo(-8, 1.6 + wave, -2, 1.4); ctx.closePath();
      ctx.fillStyle = cloak; ctx.fill(); ctx.strokeStyle = cloakDk; ctx.lineWidth = 0.5; ctx.stroke();
      ellipse(ctx, -0.6, 0, 4, 5.6, org(ctx, 0, 0, 5.6, "#2e2a32"), "#0c0a0e", 0.7);
      line(ctx, -3, -3.6, 1.8, 3.6, "#4a3a2a", 1);
      const sw = wd * 0.95 - h * 1.15;                                                                    // blades drawn back, then scissored across the front
      for (const sd of [-1, 1]) {
        if (h > 0) swoosh(ctx, 1.6, sd * 4.4, 10, sd * 1.4, sd * (0.45 + sw), h, 1.5);
        ctx.save(); ctx.translate(1.6, sd * 4.4); ctx.rotate(sd * (0.45 + sw));
        line(ctx, -1, 0, 1, 0, "#3a2a1a", 1.6);
        ctx.beginPath(); ctx.moveTo(1, -0.6 * sd); ctx.quadraticCurveTo(7, -1.4 * sd, 10.5, 1.8 * sd); ctx.quadraticCurveTo(6, 0.8 * sd, 1, 0.7 * sd); ctx.closePath();
        const bg = ctx.createLinearGradient(1, -2, 1, 2); bg.addColorStop(0, "#e4e8ee"); bg.addColorStop(1, "#6c7480");
        ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = "#2a2e36"; ctx.lineWidth = 0.4; ctx.stroke();
        ctx.restore();
      }
      circle(ctx, 0.5, 0, 3, org(ctx, 0.5, 0, 3, "#26222a"), "#0a080c", 0.5);
      ellipse(ctx, 2.3, 0, 0.9, 2, "#aca498");
      circle(ctx, 2.7, -0.8, 0.4, "#b48cff"); circle(ctx, 2.7, 0.8, 0.4, "#b48cff");
      ctx.restore();
      return;
    }
    if (kind === "stormcaller") {
      // storm druid: robe in the owner's colour, wolf-fur mantle, an antlered headdress and a crackling ash staff
      legs(ctx, t, moving, 3, "#1c1e24");
      const h = hit(0.45);
      ctx.save(); gait(ctx, t, moving); ctx.translate(h * 1.2, 0);
      const hem = Math.sin(anim * 2.4) * 0.6 + (moving ? Math.sin(t * WW) * 1.3 : 0) + h * Math.sin(anim * 30) * 0.8;   // robe whips in the static
      ctx.beginPath(); ctx.moveTo(2, -4.6); ctx.quadraticCurveTo(-6, -7, moving ? -10 : -8.5, hem); ctx.quadraticCurveTo(-6, 7, 2, 4.6); ctx.closePath();
      ctx.fillStyle = org(ctx, -3, 0, 8, shade(col, -0.3)); ctx.fill(); ctx.strokeStyle = cloakDk; ctx.lineWidth = 0.7; ctx.stroke();
      circle(ctx, 0, 0, 4.2, org(ctx, 0, 0, 4.2, "#6e6a62"));                                             // fur mantle
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; line(ctx, Math.cos(a) * 3, Math.sin(a) * 3, Math.cos(a) * 4.6, Math.sin(a) * 4.6, "rgba(40,36,30,.55)", 0.6); }
      // the staff is thrust at the foe as the bolt is called down: the head flares and arcs crawl round it
      const tx = 12 + h * 3.5, ty = -5.4 + h * 2.4;
      line(ctx, -2, -5.4, tx, ty, "#4a3a28", 1.5);
      line(ctx, tx, ty, tx + 2.4, ty - 2, "#4a3a28", 1); line(ctx, tx, ty, tx + 2.4, ty + 2, "#4a3a28", 1);
      if (h > 0) { circle(ctx, tx + 2, ty, 4 + h * 7, `rgba(170,200,255,${0.35 * h})`); circle(ctx, tx + 2, ty, 2.5 + h * 2, `rgba(235,242,255,${0.8 * h})`); }
      circle(ctx, tx + 2, ty, 1.5, "#aac4ff", "#4a5a8a", 0.5);
      if (firing || h > 0 || (anim * 1.7) % 1 < 0.12) for (let k = 0; k < 3 + h * 5; k++) {
        const a = Math.random() * TAU, r = 4 + h * 6 * Math.random(), mx = tx + 2 + Math.cos(a + 0.5) * r * 0.5, my = ty + Math.sin(a + 0.5) * r * 0.5;
        ctx.beginPath(); ctx.moveTo(tx + 2, ty); ctx.lineTo(mx, my); ctx.lineTo(tx + 2 + Math.cos(a) * r, ty + Math.sin(a) * r);
        ctx.strokeStyle = "rgba(200,220,255,.9)"; ctx.lineWidth = 0.7; ctx.stroke();
      }
      for (const sd of [-1, 1]) {                                                                        // antlers sweeping back
        ctx.strokeStyle = "#d8ccb0"; ctx.lineWidth = 1.1; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(0.5, sd * 1.8); ctx.quadraticCurveTo(-2, sd * 5, -6, sd * 6.5); ctx.stroke();
        line(ctx, -1.6, sd * 4.2, -1, sd * 6.6, "#d8ccb0", 0.9); line(ctx, -4, sd * 5.8, -4.6, sd * 8, "#d8ccb0", 0.9);
      }
      circle(ctx, 0.6, 0, 2.8, org(ctx, 0.6, 0, 2.8, "#3a3530"), "#0c0a08", 0.5);
      ellipse(ctx, 2.4, 0, 0.9, 1.5, skin);
      ctx.restore();
      return;
    }
  }
  function thornweaver(ctx, col, t, fl, anim) {
    // an old and sentient weaver of the deep wood: a great spider of bark and moss on eight jointed legs, a cluster of
    // pale-green eyes, the owner's fey sigils glowing on its abdomen. It trails silk from its spinnerets and holds a
    // web spread between its forelegs: the web brightens as it gathers power, flares as thorns (or a spell) are flung
    const moving = fl & 1, cd = cdOf("thornweaver"), h = hit(0.4), wd = wind(cd, 0.7), cast = Math.max(h, wd);
    const pulse = 0.6 + 0.4 * Math.sin(anim * 2) + wd * 0.5 * (0.5 + 0.5 * Math.sin(anim * 18));
    const sway = Math.sin(anim * 1.3), drift = moving ? 4 : 0;
    // silk trailing from the spinnerets, with a few cross strands: a web fragment dragged behind it
    const ends = [];
    ctx.strokeStyle = "rgba(235,240,228,.45)"; ctx.lineWidth = 0.5;
    for (let k = 0; k < 3; k++) {
      const ex = -30 - k * 2 - drift, ey = (k - 1) * 8 + sway * 3 + (moving ? Math.sin(t * 5 + k) * 2 : 0);
      const mx = -24 - drift * 0.5, my = (k - 1) * 3 + sway * 2;
      ctx.beginPath(); ctx.moveTo(-17.5, 0); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ends.push([qpt(-17.5, 0, mx, my, ex, ey, 0.55), qpt(-17.5, 0, mx, my, ex, ey, 0.85)]);
    }
    for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.moveTo(ends[0][j][0], ends[0][j][1]); ctx.lineTo(ends[1][j][0], ends[1][j][1]); ctx.lineTo(ends[2][j][0], ends[2][j][1]); ctx.stroke(); }
    // eight jointed legs, walking in alternating sets of four
    const g = moving ? t * 9 : 0;
    const LEGS = [[4, 10, 9, 15, 15], [2, 5, 11.5, 7, 18], [0, -3, 11.5, -5, 18], [-2, -9, 9.5, -15, 15]];
    for (const sd of [-1, 1]) LEGS.forEach(([ax, kx, ky, fx, fy], i) => {
      const ph = g + ((i + (sd > 0 ? 1 : 0)) % 2) * Math.PI, sw = moving ? Math.sin(ph) : 0, lift = moving ? Math.max(0, Math.cos(ph)) : 0;
      const kxx = kx + sw * 1.6, kyy = sd * (ky + lift * 1.2), fxx = fx + sw * 3.2, fyy = sd * (fy - lift * 1.5);
      line(ctx, ax, sd * 3, kxx, kyy, "#3e2e1e", 2.5); line(ctx, ax, sd * 3, kxx, kyy, "#6a5236", 1.1);   // femur, lit along its top
      line(ctx, kxx, kyy, fxx, fyy, "#4a3826", 1.6);
      line(ctx, fxx, fyy, fxx + (fx > 0 ? 1.2 : -1.2), fyy + sd * 0.8, "#1a120a", 1);                         // dark claw tip
      circle(ctx, kxx, kyy, 1.35, "#2e2216");
      if (i % 2 === 0) circle(ctx, kxx, kyy, 0.75, "#5c7a3a");                                                 // moss on the knee
      else circle(ctx, kxx, kyy, 0.6, alpha(col, 0.9));                                                      // a dyed thread wound round the joint
    });
    ctx.save(); if (moving) ctx.rotate(Math.sin(t * 9) * 0.03);
    // abdomen: bark plates, moss, and the owner's glowing fey sigils
    ellipse(ctx, -9.5, 0, 9.5, 7.6, org(ctx, -9.5, 0, 9.5, "#4e3e2a"), "#1a120a", 1);
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(-4 - k * 3.4, 0, 7.4 - k * 0.6, Math.PI * 0.62, Math.PI * 1.38); ctx.strokeStyle = "rgba(20,12,6,.45)"; ctx.lineWidth = 0.8; ctx.stroke(); }
    for (const [x, y, r] of [[-14, -4.6, 2.1], [-6.5, 5.2, 1.8], [-13, 4.8, 1.5], [-17, 0.8, 1.2]]) circle(ctx, x, y, r, org(ctx, x, y, r, "#5c6e3a"));
    const sg = 0.55 + 0.25 * pulse + cast * 0.3;
    ctx.fillStyle = alpha(col, Math.min(0.35, 0.15 * sg)); ctx.beginPath(); ctx.ellipse(-10, 0, 7, 3.6, 0, 0, TAU); ctx.fill();   // sigil glow
    ctx.fillStyle = alpha(shade(col, 0.15), Math.min(1, 0.7 + 0.2 * sg)); ctx.beginPath();                                   // hourglass sigil along the spine
    ctx.moveTo(-3.5, 0); ctx.lineTo(-7, -2.4); ctx.lineTo(-9.5, -0.6); ctx.lineTo(-12, -2.4); ctx.lineTo(-15.5, 0); ctx.lineTo(-12, 2.4); ctx.lineTo(-9.5, 0.6); ctx.lineTo(-7, 2.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,250,230,.5)"; ctx.lineWidth = 0.4; ctx.stroke();
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) circle(ctx, -6 - k * 4, sd * (5 - Math.abs(k - 1) * 0.6), 0.65, `rgba(200,250,160,${0.5 + 0.4 * sg})`);   // fey lights
    circle(ctx, -18, 0, 1.3, "#2e2216");                                                                       // spinnerets
    // cephalothorax, fangs and the eye cluster
    ellipse(ctx, 3, 0, 5.8, 4.8, org(ctx, 3, 0, 5.8, "#5a4630"), "#1a120a", 0.9);
    line(ctx, -1.5, 0, 6, 0, "rgba(20,12,6,.4)", 0.7);
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(8, sd * 1.4); ctx.quadraticCurveTo(10.6, sd * 1.8, 10.4, sd * 0.4); ctx.strokeStyle = "#1e140a"; ctx.lineWidth = 1.3; ctx.stroke(); }
    mark(ctx, 10.6, 0);                                                                                       // thorns are flung from between the fangs
    const eg = 0.7 + 0.3 * pulse;
    circle(ctx, 6.4, 0, 3.6, `rgba(190,255,150,${0.12 * eg + cast * 0.12})`);
    for (const [x, y, r] of [[7.3, -1.2, 1.05], [7.3, 1.2, 1.05], [6.1, -2.7, 0.75], [6.1, 2.7, 0.75], [5.2, -1.3, 0.6], [5.2, 1.3, 0.6], [4.4, -2.6, 0.45], [4.4, 2.6, 0.45]]) {
      circle(ctx, x, y, r, "#0e140a"); circle(ctx, x + 0.1, y, r * 0.72, `rgba(200,255,160,${Math.min(1, eg)})`); circle(ctx, x - r * 0.25, y - r * 0.25, r * 0.25, "#f4fff0");
    }
    // forelegs raised and spread with the gathering power, a glowing web strung between their tips
    const wx = 17 + cast * 2.5 - h * 1.5, wr = 4.2 + cast * 2.6;
    const tips = [];
    for (const sd of [-1, 1]) {
      const ex = 12 + cast * 1.5, ey = sd * (5 + cast * 2.5), tx = wx + 0.5, ty = sd * (wr + 0.5);
      line(ctx, 7.5, sd * 2.8, ex, ey, "#3e2e1e", 1.7); line(ctx, ex, ey, tx, ty, "#4a3826", 1.3);
      circle(ctx, ex, ey, 0.9, "#2e2216"); tips.push([tx, ty]);
    }
    const wa = Math.min(1, 0.45 + 0.2 * pulse + cast * 0.45);
    circle(ctx, wx, 0, wr * 1.5 + h * 6, `rgba(180,240,140,${Math.min(0.55, 0.08 * pulse + wd * 0.18 + h * 0.35)})`);
    ctx.strokeStyle = `rgba(230,250,215,${wa})`; ctx.lineWidth = 0.45; ctx.beginPath();
    const N = 8;
    for (let k = 0; k < N; k++) { const a = k / N * TAU + 0.2; ctx.moveTo(wx, 0); ctx.lineTo(wx + Math.cos(a) * wr * 0.75, Math.sin(a) * wr); }   // radial threads
    for (const rf of [0.35, 0.65, 0.95]) {                                                                       // the spiral, as sagging rings
      for (let k = 0; k <= N; k++) { const a = k / N * TAU + 0.2, x = wx + Math.cos(a) * wr * 0.75 * rf, y = Math.sin(a) * wr * rf; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    }
    for (const [tx, ty] of tips) { ctx.moveTo(tx, ty); ctx.lineTo(wx, ty * 0.92); }                              // anchor threads to the forelegs
    ctx.stroke();
    circle(ctx, wx, 0, 1.4 + cast * 0.8, `rgba(210,255,170,${Math.min(1, 0.6 + 0.3 * pulse + cast * 0.3)})`);
    if (h > 0) for (let k = -2; k <= 2; k++) {                                                                  // a spray of thorns loosed from the web
      const a = k * 0.16, d = wx + 6 + (1 - h) * 16;
      line(ctx, Math.cos(a) * (d - 4), Math.sin(a) * (d - 4), Math.cos(a) * d, Math.sin(a) * d, `rgba(220,210,160,${h})`, 1.1);
    }
    ctx.restore();
  }
  function sentinel(ctx, col, t, fl, anim) {
    // Thornspear (kind "sentinel"): a lithe fey pikeman in a leaf-scale jerkin and a short mantle of the owner's colour,
    // with a long ash spear tipped by a moonsilver leaf-blade. Quick thrusts follow the real attack: the spear is drawn
    // back just before the next blow is due and driven out to full reach as it lands; sloped outward on the march.
    const moving = fl & 1, cd = cdOf("sentinel"), fight = inCombat(cd);
    const h = hit(Math.min(0.22, cd * 0.45)), wd = wind(cd, Math.min(0.3, cd * 0.5));
    const cloak = shade(col, -0.18), cloakDk = shade(col, -0.55), skin = "#c9aa84";
    legs(ctx, t, moving, 3.2, "#241c14");
    ctx.save(); gait(ctx, t, moving);
    ctx.translate(h * 2.2 - wd * 1.1, 0);                                                                // leans back, then lunges into the thrust
    const fw = Math.sin(anim * 6) * (moving ? 1.2 : 0.4), tail = (moving ? -9.5 : -8) - h * 1.5;
    ctx.beginPath(); ctx.moveTo(1, -4.6); ctx.quadraticCurveTo(-4.5, -6.2, tail, -2 + fw); ctx.lineTo(tail + 0.5, 2 + fw); ctx.quadraticCurveTo(-4.5, 6.2, 1, 4.6); ctx.closePath();
    ctx.fillStyle = org(ctx, -3, 0, 7, cloak); ctx.fill(); ctx.strokeStyle = cloakDk; ctx.lineWidth = 0.7; ctx.stroke();   // mantle
    for (let i = 0; i < 4; i++) ellipse(ctx, tail + 0.4, -2 + i * 1.33 + fw, 1.2, 0.65, i % 2 ? "#5e8a3a" : "#7aa04a", "rgba(20,40,10,.6)", 0.3);   // leaf hem
    ellipse(ctx, 0, 0, 3.3, 4.6, org(ctx, 0, 0, 4.6, "#4f6036"), "#1a220e", 0.6);                        // leaf-scale jerkin
    for (const [sx, sy] of [[-1.3, -2.5], [-1.3, 0], [-1.3, 2.5], [0.9, -1.25], [0.9, 1.25]]) ellipse(ctx, sx, sy, 1.1, 0.75, "rgba(150,180,100,.4)");
    // the spear lies along the right side, angled in so the blade points down the centre line; ext slides it along its length
    const ang = moving && !fight ? 0.26 : -0.13, ext = h * 7.5 - wd * 3.2 - (moving && !fight ? 2 : 0);
    const ca = Math.cos(ang), sa = Math.sin(ang), at = (u) => [u * ca, 3.4 + u * sa];                      // a point u along the shaft, in body space
    const [rx, ry] = at(-2.5 + ext * 0.7), [fx, fy] = at(4.6 + ext * 0.3);                               // the shaft slides through the front hand
    line(ctx, 0.6, 3.6, rx, ry, "#4f6036", 1.5); line(ctx, 1, -3.4, fx, fy, "#4f6036", 1.5);           // arms: rear hand at the hip, front hand across the chest
    ctx.save(); ctx.translate(0, 3.4); ctx.rotate(ang); ctx.translate(ext, 0);
    line(ctx, -11, 0, 13, 0, "#3e2a18", 1.9); line(ctx, -11, -0.35, 13, -0.35, "#8a6a44", 0.55);          // ash shaft
    circle(ctx, -11, 0, 1.1, "#c8a050", "#5a4020", 0.4);                                                  // brass butt-cap
    const flut = Math.sin(anim * 9) * (moving || fight ? 0.9 : 0.4);
    ctx.beginPath(); ctx.moveTo(12, 0.6); ctx.lineTo(7.4, 3 + flut); ctx.lineTo(9.6, 0.6); ctx.closePath(); ctx.fillStyle = col; ctx.fill();   // a little pennant in the owner's colour
    line(ctx, 12, -1.1, 12, 1.1, "#c8a050", 1.3);                                                          // brass collar below the blade
    ctx.beginPath(); ctx.moveTo(12.6, 0); ctx.quadraticCurveTo(16.4, -2.7, 21.5, 0); ctx.quadraticCurveTo(16.4, 2.7, 12.6, 0); ctx.closePath();
    ctx.fillStyle = "#e4ecf2"; ctx.fill(); ctx.strokeStyle = "#3a4a56"; ctx.lineWidth = 0.5; ctx.stroke();   // moonsilver leaf-blade
    line(ctx, 13.2, 0, 20.6, 0, "rgba(110,130,150,.85)", 0.45);
    if (h > 0) {                                                                                           // the thrust: a streak off the point and a glint
      line(ctx, 21.5, 0, 21.5 + 7 * h, 0, `rgba(255,252,235,${0.6 * h})`, 1.4);
      if (h > 0.6) circle(ctx, 22, 0, 2.4 * h, `rgba(220,245,255,${0.7 * h})`);
    }
    ctx.restore();
    circle(ctx, rx, ry, 0.9, skin); circle(ctx, fx, fy, 0.9, skin);
    // bark helm with a crest of thorns trailing back, and glowing fey eyes
    circle(ctx, 0.5, 0, 2.9, org(ctx, 0.5, 0, 2.9, "#5a4a30"), "#1a1208", 0.5);
    for (const [cx, cy, l] of [[-0.5, 0, 4.2], [0.2, -1.2, 3], [0.2, 1.2, 3]]) line(ctx, cx, cy, cx - l, cy * 1.6, "#2e2414", 0.9);
    line(ctx, -0.8, 0, -4, 0, "#6a9442", 0.7);
    ellipse(ctx, 2.4, 0, 0.9, 1.5, skin);
    circle(ctx, 2.8, -0.7, 0.38, "#c8f0a0"); circle(ctx, 2.8, 0.7, 0.38, "#c8f0a0");
    ctx.restore();
  }
  function glimmerwing(ctx, col, t, fl, anim) {
    // a great siege moth: a heavy furred body on broad, slow-beating wings banded with the owner's colour, hauling a
    // sac of witchfire in its forelegs. Between shots the sac swells and pulses ever faster, flares as it is hurled, then regrows.
    const cd = cdOf("glimmerwing"), h = hit(0.55), charge = wind(cd, 2.4), grow = Math.min(1, shotAge / 1.3);
    const flap = Math.sin(t * 6.5) * 0.26 - h * 0.4;                                                               // wings snap forward with the throw
    ctx.save(); ctx.translate(-h * 2.5 + Math.sin(t * 6.5) * 0.6, 0);
    for (const sd of [-1, 1]) {
      for (const [len, wid, off, a0, fore] of [[29, 15, 1, 0.55, true], [20, 13, -7, 1.22, false]]) {
        ctx.save(); ctx.translate(off, 0); ctx.rotate(sd * (a0 + flap * (fore ? 1 : 0.8)));
        ctx.beginPath(); ctx.ellipse(0, sd * len / 2, wid / 2, len / 2, 0, 0, TAU);
        const g = ctx.createLinearGradient(0, 0, 0, sd * len);
        g.addColorStop(0, "#6a5a48"); g.addColorStop(0.6, "#9a8466"); g.addColorStop(1, "#5a4a3a");
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(30,22,14,.7)"; ctx.lineWidth = 0.7; ctx.stroke();
        ctx.save(); ctx.clip();
        ctx.fillStyle = alpha(col, 0.85); ctx.fillRect(-wid, sd * len * (fore ? 0.55 : 0.4) - 2, wid * 2, 4);         // team wing band
        ctx.restore();
        if (fore) { circle(ctx, 0, sd * len * 0.78, 2.8, "#3a2e22"); circle(ctx, 0, sd * len * 0.78, 1.5, `rgba(190,240,230,${0.6 + 0.3 * Math.sin(anim * 3) + charge * 0.1})`); }
        ctx.restore();
      }
    }
    ellipse(ctx, -5, 0, 13, 4.8, org(ctx, -5, 0, 13, "#6e5e48"), "#2a2016", 0.8);                                  // heavy furred abdomen
    for (let i = 0; i < 5; i++) line(ctx, -15 + i * 3.4, -3.9 + (i === 0) * 1.2, -15 + i * 3.4, 3.9 - (i === 0) * 1.2, "rgba(40,30,20,.5)", 0.9);
    line(ctx, -14, 0, -2, 0, alpha(col, 0.8), 1.6);                                                                   // owner's dye along the back
    circle(ctx, 4, 0, 4.8, org(ctx, 4, 0, 4.8, "#8a7a5e"), "#2a2016", 0.7);                                          // shaggy thorax
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; line(ctx, 4 + Math.cos(a) * 3.8, Math.sin(a) * 3.8, 4 + Math.cos(a) * 5.4, Math.sin(a) * 5.4, "rgba(150,130,100,.6)", 0.7); }
    circle(ctx, 9.5, 0, 3.2, org(ctx, 9.5, 0, 3.2, "#7a6a50"), "#2a2016", 0.6);
    circle(ctx, 11, -1.7, 1, "#1a120a"); circle(ctx, 11, 1.7, 1, "#1a120a");
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(11.5, sd); ctx.quadraticCurveTo(15, sd * 3, 15.5, sd * 7); ctx.strokeStyle = "#5a4a36"; ctx.lineWidth = 0.8; ctx.stroke(); }   // feathered antennae
    // the witchfire sac, cradled in the forelegs
    // charge: dim right after a throw, brightening through the cooldown, then a bright steady glow once recharged (no flicker)
    const kc = Math.min(1, shotAge / cd), ready = kc >= 1, ch = kc * kc;
    const sx = 16 - ch * 0.5; mark(ctx, 16, 0); const rs = (3.3 + ch * 2 + (ready ? 0 : 0.3 * Math.sin(anim * (3 + charge * 16)) * (1 - kc))) * grow;
    for (const sd of [-1, 1]) line(ctx, 8, sd * 2.6, sx - 1, sd * (rs * 0.7 + 1), "#3a2e20", 1);
    if (rs > 0.3) {
      if (ready) circle(ctx, sx, 0, rs * 3.6, "rgba(170,255,200,.16)");
      circle(ctx, sx, 0, rs * 2.6, `rgba(150,255,190,${0.06 + ch * 0.3})`);
      circle(ctx, sx, 0, rs, `rgba(${90 + ch * 60 | 0},${150 + ch * 105 | 0},${120 + ch * 60 | 0},.94)`, "#2e4a26", 0.8);
      circle(ctx, sx - rs * 0.25, -rs * 0.2, rs * 0.55, `rgba(225,255,215,${0.3 + ch * 0.65})`);
      ctx.strokeStyle = "rgba(40,70,40,.5)"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(sx - rs, 0); ctx.quadraticCurveTo(sx, rs * 0.4, sx + rs, 0); ctx.stroke();
    }
    ctx.restore();
    if (h > 0) {                                                                                                       // the sac flares as it is hurled
      const k = 1 - h;
      circle(ctx, 16 + k * 10, 0, 6 + k * 12, `rgba(160,255,190,${0.45 * h})`);
      circle(ctx, 15 + k * 14, 0, 3.5 + 2 * h, `rgba(235,255,225,${h})`);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; line(ctx, 16 + Math.cos(a) * (4 + k * 10), Math.sin(a) * (4 + k * 10), 16 + Math.cos(a) * (8 + k * 14), Math.sin(a) * (8 + k * 14), `rgba(190,255,200,${h})`, 1); }
    }
  }
  function duskowl(ctx, col, t, fl, anim) {
    // a great dusk owl ridden as a transport: broad rounded wings of mottled grey-violet plumage barred with dark bands,
    // a big round tufted head, and a harness in the owner's colour slinging two wicker baskets for its passengers.
    // Slow, silent wingbeats broken by long glides.
    const glide = 0.5 + 0.5 * Math.sin(t * 0.6), beat = Math.sin(t * 3.6) * (0.3 + 0.7 * glide);
    const plume = "#6a5e62", plumeDk = "#3a323c", bar = "rgba(34,28,36,.55)";
    // Veil (bit 16): the owl fades to a pale grey-blue ghost, half see-through, shedding wisps of mist behind it
    const veil = fl & (1 << 16);
    if (veil) {
      for (let k = 0; k < 6; k++) {
        const ph = (anim * 0.9 + k / 6) % 1, x = -10 - ph * 26, y = Math.sin(k * 2.3 + anim * 1.7) * (6 + ph * 10);
        ellipse(ctx, x, y, 5 + ph * 7, 3 + ph * 4, `rgba(205,215,235,${0.22 * (1 - ph)})`);
      }
      ctx.save(); ctx.globalAlpha *= 0.5; ctx.filter = "grayscale(1) brightness(1.45) contrast(0.7)";
    }
    ctx.save(); ctx.translate(beat * 0.8, 0);
    for (const sd of [-1, 1]) {
      const span = 33 + beat * 6, tipX = -2 - beat * 4, root = 6;
      ctx.beginPath(); ctx.moveTo(7, sd * 4);
      ctx.bezierCurveTo(11, sd * span * 0.45, 6 + tipX * 0.3, sd * span, tipX, sd * span);                         // broad rounded leading edge
      for (let k = 1; k <= 6; k++) {                                                                                // soft scalloped trailing edge
        const f = k / 6, x = tipX + (-9 - tipX) * f - 3 * Math.sin(f * Math.PI), y = sd * (span + (root - span) * f);
        ctx.quadraticCurveTo(x - 2.2, y + sd * (root - span) / 12, x, y);
      }
      ctx.closePath();
      ctx.fillStyle = plume; ctx.fill(); ctx.strokeStyle = "rgba(22,18,24,.75)"; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.save(); ctx.clip();
      ctx.fillStyle = "rgba(40,32,42,.55)"; ctx.beginPath(); ctx.ellipse(tipX - 2, sd * span * 0.9, 10, span * 0.3, 0, 0, TAU); ctx.fill();   // darker primaries out at the tip
      ctx.fillStyle = "#857880"; ctx.beginPath(); ctx.ellipse(4, sd * span * 0.28, 6, span * 0.3, 0, 0, TAU); ctx.fill();  // pale coverts along the leading edge
      for (let k = 0; k < 7; k++) { const y = sd * (6 + k * (span - 8) / 7); line(ctx, -8 - 2 * Math.sin(k / 7 * Math.PI), y, -3, y + sd * 1.5, "rgba(34,28,36,.35)", 0.8); }   // secondary feather edges
      for (let k = 0; k < 4; k++) { const y = sd * span * (0.55 + k * 0.12); line(ctx, tipX + 9 - k * 1.5, y, tipX - 7 - k * 1.2, y + sd * 2, bar, 1.6); }   // barred primaries
      for (let k = 0; k < 5; k++) circle(ctx, 3 - (k % 2) * 4, sd * span * (0.2 + k * 0.13), 0.9, "rgba(210,200,190,.55)");  // mottling
      ctx.restore();
    }
    ctx.fillStyle = plumeDk; ctx.beginPath(); ctx.moveTo(-9, -4); ctx.quadraticCurveTo(-18, -6, -19, 0); ctx.quadraticCurveTo(-18, 6, -9, 4); ctx.closePath(); ctx.fill();   // short fanned tail
    line(ctx, -16, -3, -16, 3, bar, 1.2); line(ctx, -13, -4, -13, 4, bar, 1.2);
    ellipse(ctx, -1, 0, 11, 6.8, org(ctx, -1, 0, 11, "#6a5e66"), "#221c24", 0.8);                                   // body
    // harness and saddle-baskets in the owner's colour
    line(ctx, 3, -6.4, 3, 6.4, col, 1.8); line(ctx, -7, -5.6, -7, 5.6, col, 1.8);
    line(ctx, 6.5, 0, -9, 0, shade(col, -0.35), 1.2);
    const cargo = (fl >> 9) & 15;
    for (const sd of [-1, 1]) {
      ellipse(ctx, -2, sd * 3.3, 5.6, 2.9, org(ctx, -2, sd * 3.3, 5.6, "#9a7a4a"), "#3a2812", 0.7);                 // wicker basket
      ctx.strokeStyle = "rgba(50,34,14,.55)"; ctx.lineWidth = 0.5; ctx.beginPath();
      for (let k = -2; k <= 2; k++) { ctx.moveTo(-2 + k * 2, sd * 1); ctx.lineTo(-2 + k * 2, sd * 5.6); } ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(-2, sd * 3.3, 5.6, 2.9, 0, 0, TAU); ctx.stroke();   // dyed rim
      const n = Math.min(4, Math.max(0, sd < 0 ? Math.ceil(cargo / 2) : Math.floor(cargo / 2)));
      for (let i = 0; i < n; i++) circle(ctx, -5.6 + i * 2.4, sd * 3.3, 1.1, i % 2 ? "#c9aa84" : "#3a3028", "#1a120a", 0.4);   // passengers' heads
    }
    // the great round head, slowly scanning: ear tufts, a pale facial rim and huge lamp-like amber eyes that
    // pierce any veil (it is a detector), with a soft glow and a sweep of light ahead of it
    const look = Math.sin(anim * 0.7) * 0.22, eg = 0.75 + 0.25 * Math.sin(anim * 2.2);
    ctx.save(); ctx.translate(9.5, 0); ctx.rotate(look);
    ctx.fillStyle = `rgba(255,200,90,${0.08 * eg})`; ctx.beginPath(); ctx.moveTo(5, -2); ctx.lineTo(24, -9); ctx.quadraticCurveTo(27, 0, 24, 9); ctx.lineTo(5, 2); ctx.closePath(); ctx.fill();
    circle(ctx, 0, 0, 6.2, org(ctx, 0, 0, 6.2, "#6e626a"), "#221c24", 0.8);
    ctx.beginPath(); ctx.arc(0.4, 0, 5.8, -1.15, 1.15); ctx.strokeStyle = "#b8aaa0"; ctx.lineWidth = 1; ctx.stroke();
    for (const sd of [-1, 1]) {
      ctx.fillStyle = plumeDk; ctx.beginPath(); ctx.moveTo(1, sd * 3.6); ctx.lineTo(4.6, sd * 6.4); ctx.lineTo(3.4, sd * 2.8); ctx.closePath(); ctx.fill();   // ear tufts
      circle(ctx, 4.6, sd * 2.1, 3.2, `rgba(255,190,70,${0.28 * eg})`);
      circle(ctx, 4.5, sd * 2.1, 1.5, "#f0b040", "#2a1a08", 0.5); circle(ctx, 4.9, sd * 2.1, 0.6, "#1a1006");
      circle(ctx, 4.1, sd * 1.7, 0.35, "#fff6d8");
    }
    for (let k = 0; k < 3; k++) line(ctx, -3 + k * 1.6, -1.6 + k * 0.2, -2.2 + k * 1.6, 0, "rgba(30,24,30,.45)", 0.6);   // crown streaks
    ctx.fillStyle = "#3a3236"; ctx.beginPath(); ctx.moveTo(5.8, -0.8); ctx.lineTo(7, 0); ctx.lineTo(5.8, 0.8); ctx.closePath(); ctx.fill();   // hooked beak tip
    ctx.restore();
    ctx.restore();
    if (veil) {
      ctx.restore();
      // a cold, shimmering outline where the body and wings should be (also the fallback where canvas filters are missing)
      const sh = 0.3 + 0.15 * Math.sin(anim * 6);
      ellipse(ctx, -1, 0, 12, 7.5, `rgba(200,215,240,${sh * 0.35})`, `rgba(225,235,255,${sh})`, 0.8);
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(7, sd * 4); ctx.quadraticCurveTo(11, sd * 16, -2, sd * 34); ctx.strokeStyle = `rgba(225,235,255,${sh * 0.8})`; ctx.lineWidth = 0.8; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]); }
      circle(ctx, 9.5, 0, 6.6, null, `rgba(225,235,255,${sh})`, 0.7);
    }
  }
  function quad(ctx, t, moving, len, wid, legCol, legW) {
    const s = moving ? Math.sin(t * 12) * len * 0.22 : 0;
    for (const [x, sd, ph] of [[len * 0.45, -1, s], [len * 0.45, 1, -s], [-len * 0.4, -1, -s], [-len * 0.4, 1, s]])
      line(ctx, x, sd * wid * 0.5, x + ph, sd * (wid * 0.5 + legW * 1.6), legCol, legW);
  }
  function warpaint(ctx, col, pts, w) { for (const [x1, y1, x2, y2] of pts) line(ctx, x1, y1, x2, y2, col, w || 1.6); }
  function beast(ctx, kind, col, t, fl, anim) {
    const moving = fl & 1, firing = fl & 2;
    if (kind === "wolf") {
      // grey dire wolf: deep chest, dark saddle of fur along the spine, bushy tail, a collar and flank stripes of war paint
      ctx.save(); ctx.scale(1.25, 1.25);
      const g = t * 12, sw = moving ? Math.sin(g) : 0, sb = moving ? Math.sin(g + 2.3) : 0;          // gallop: the fore pair and hind pair reach together
      const cd = cdOf("wolf"), h = hit(0.22), wd = wind(cd, 0.3);
      const open = Math.max(wd, h > 0.6 ? 1 : h * 0.5), lunge = h * 3.4 - wd * 1.3 + (moving ? Math.sin(g + 1) * 0.6 : 0);
      for (const [x, sd, ph] of [[5, -1, sw], [5, 1, sw * 0.75], [-5, -1, sb], [-5, 1, sb * 0.75]]) { line(ctx, x, sd * 2.6, x + ph * 3.2, sd * 5.2, "#4a443a", 2); ellipse(ctx, x + ph * 3.2 + 0.6, sd * 5.4, 1.3, 1, "#2a2620"); }
      const tw = moving ? Math.sin(g) * 0.8 : Math.sin(anim * 3) * 1.8, tl = moving ? -17.5 : -16;       // tail streams at a run, swishes at rest
      ctx.beginPath(); ctx.moveTo(-7, -1.4); ctx.quadraticCurveTo(-12, -2 + tw * 1.2, tl, tw * 2.2); ctx.quadraticCurveTo(-12, 2.4 + tw * 1.2, -7, 1.4); ctx.closePath();
      ctx.fillStyle = org(ctx, -11, 0, 5, "#6a6252"); ctx.fill();
      ctx.save(); if (moving) ctx.scale(1 + Math.sin(g + 1) * 0.07, 1 - Math.sin(g + 1) * 0.03);       // the spine stretches and gathers
      ctx.beginPath(); ctx.ellipse(-0.5, 0, 8.4, 3.8, 0, 0, TAU); ctx.fillStyle = org(ctx, 0, 0, 8.4, "#7a7262"); ctx.fill(); ctx.strokeStyle = "#26221c"; ctx.lineWidth = 0.6; ctx.stroke();
      ellipse(ctx, 4.2 + lunge * 0.3, 0, 3.6, 4.4, org(ctx, 4.2, 0, 4.4, "#857c6a"));                     // ruff
      ellipse(ctx, -1.5, 0, 6, 1.8, "rgba(50,44,36,.65)");                                                 // dark saddle
      warpaint(ctx, col, [[-5, -3.2, -1.5, -3.6], [-5, 3.2, -1.5, 3.6], [-4, -2.2, -0.5, -2.6], [-4, 2.2, -0.5, 2.6]], 1);
      ctx.restore();
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(6.2 + lunge * 0.5, 0, 1.2, 3.4, 0, 0, TAU); ctx.stroke();   // collar
      const tip = 0.9 + open * 1.5;                                                                        // jaws gape on the snarl, snap shut on the bite
      ctx.fillStyle = org(ctx, 9 + lunge, 0, 4, "#7a7262");
      ctx.beginPath(); ctx.moveTo(6.4 + lunge, -2.8); ctx.quadraticCurveTo(9.5 + lunge, -2.6, 13.4 + lunge, -tip); ctx.lineTo(13.4 + lunge, tip); ctx.quadraticCurveTo(9.5 + lunge, 2.6, 6.4 + lunge, 2.8); ctx.closePath(); ctx.fill();
      if (open > 0.1) {
        ctx.fillStyle = "#4a1410"; ctx.beginPath(); ctx.moveTo(10 + lunge, 0); ctx.lineTo(13.6 + lunge, -tip + 0.3); ctx.lineTo(13.6 + lunge, tip - 0.3); ctx.closePath(); ctx.fill();
        circle(ctx, 13 + lunge, -tip + 0.5, 0.35, "#eee6d0"); circle(ctx, 13 + lunge, tip - 0.5, 0.35, "#eee6d0");
      } else circle(ctx, 13.4 + lunge, 0, 0.8, "#141210");
      ctx.fillStyle = "#4a443a"; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(7 + lunge, sd * 1.8); ctx.lineTo(5.6 + lunge - wd, sd * (3.8 - wd * 0.6)); ctx.lineTo(8.6 + lunge, sd * 2.4); ctx.fill(); }   // ears flatten on the snarl
      circle(ctx, 9.8 + lunge, -1.2, 0.4, "#e0b850"); circle(ctx, 9.8 + lunge, 1.2, 0.4, "#e0b850");
      ctx.restore();
      return;
    }
    if (kind === "boar") {
      // a heavy wild boar: bristling black mane set with thorn-quills, curved tusks, a fringed saddle-cloth in the owner's colour
      const charge = fl & (1 << 18), g = t * (charge ? Math.min(17, stepW("boar", fl)) : 11), sw = moving || charge ? Math.sin(g) : 0;
      const cd = cdOf("boar"), h = hit(0.32), wd = wind(cd, 0.45), side = (Math.floor((anim - shotAge) / cd + 0.5) & 1) ? 1 : -1;
      for (const [x, sd, ph] of [[7, -1, sw], [7, 1, -sw], [-7, -1, -sw], [-7, 1, sw]]) { line(ctx, x, sd * 5.5, x + ph * (charge ? 4 : 3), sd * 8.6, "#24180e", 3); ellipse(ctx, x + ph * (charge ? 4 : 3), sd * 9, 1.6, 1.2, "#140c06"); }
      ctx.save(); if (sw) ctx.rotate(Math.sin(g * 2) * 0.03); ctx.translate(-wd * 1.2 + h * 1.5, 0);      // a rolling trot; rocks back, then drives in
      ellipse(ctx, 0, 0, 12, 7.4, org(ctx, 0, 0, 12, "#5a4434"), "#1c140c", 1);
      ctx.fillStyle = org(ctx, -2, 0, 7, shade(col, -0.12)); ctx.beginPath(); ctx.moveTo(-6, -6.6); ctx.lineTo(2, -6.6); ctx.lineTo(2, 6.6); ctx.lineTo(-6, 6.6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(col, -0.6); ctx.lineWidth = 0.7; ctx.stroke();
      for (let i = 0; i < 5; i++) { line(ctx, -5.5 + i * 1.8, 6.6, -5.5 + i * 1.8, 8, "#c8b890", 0.6); line(ctx, -5.5 + i * 1.8, -6.6, -5.5 + i * 1.8, -8, "#c8b890", 0.6); }
      for (let i = 0; i < 10; i++) { const x = -11 + i * 2.2; line(ctx, x, -1.4, x - 1.6, (i % 2 ? -3.2 : 3.2), "#1a120a", 1.4); }  // bristle mane
      for (let i = 0; i < 4; i++) { const x = -9 + i * 4; line(ctx, x, 0, x - 3, i % 2 ? -4.2 : 4.2, "#c8bc98", 1.1); }        // thorn quills
      // head: lowered and drawn back before the gore, then rammed forward with an upward toss of the tusks to one side
      const ram = charge ? 3 + Math.sin(g) * 0.6 : h * 3.5 - wd * 1.5, toss = h * side * 0.42;
      ctx.save(); ctx.translate(9 + ram, 0); ctx.rotate(toss); ctx.translate(-9, 0);
      ctx.fillStyle = org(ctx, 13, 0, 5, "#4a382a"); ctx.beginPath(); ctx.moveTo(9, -4.4); ctx.quadraticCurveTo(14, -3.6, 17, -1.8); ctx.lineTo(17, 1.8); ctx.quadraticCurveTo(14, 3.6, 9, 4.4); ctx.closePath(); ctx.fill();
      ellipse(ctx, 17.2, 0, 1.4, 2.2, "#5e443a", "#24160e", 0.6);
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(15, sd * 2.2); ctx.quadraticCurveTo(18.5, sd * 4, 17.2, sd * 6.2); ctx.strokeStyle = "#e6dcc4"; ctx.lineWidth = 1.5; ctx.stroke(); }
      ctx.fillStyle = "#3a2a1e"; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(10, sd * 3); ctx.lineTo(8.4 - wd * 1.2, sd * (5.6 - wd)); ctx.lineTo(11.6, sd * 3.6); ctx.fill(); }   // ears pinned back
      circle(ctx, 13.6, -2.3, 0.45, wd > 0.5 ? "#a02010" : "#0c0806"); circle(ctx, 13.6, 2.3, 0.45, wd > 0.5 ? "#a02010" : "#0c0806");
      ctx.restore();
      if (h > 0) swoosh(ctx, 9 + ram, 0, 10, side * 0.15, side * 0.85, h, 2);
      if (wd > 0.3 && !moving) circle(ctx, 19, side * 3, 1.5 + wd, `rgba(120,96,64,${0.3 * wd})`);       // pawing up dirt
      ctx.restore();
      if (charge) for (let i = 0; i < 4; i++) { const k = (anim * 3 + i * 0.25) % 1; circle(ctx, -14 - k * 12, (i - 1.5) * 4, 2 + k * 3, `rgba(170,150,110,${0.4 * (1 - k)})`); line(ctx, -14 - i * 3, (i - 1.5) * 4, -22 - i * 3, (i - 1.5) * 4, "rgba(200,180,140,.45)", 1.2); }
      return;
    }
    if (kind === "spitter") {
      const cd = cdOf("spitter"), h = hit(0.35), wd = wind(cd, 0.65), hop = moving ? Math.sin(t * 10) : 0;
      quad(ctx, t, moving, 12, 13, "#3a3a22", 2.6);
      ctx.save(); ctx.translate(-h * 2.6 + hop * 0.8, 0);
      ctx.scale(1 + hop * 0.06 - h * 0.08 + wd * 0.03, 1 - hop * 0.05 + h * 0.07 + wd * 0.04);                         // waddling hop; swells, then heaves
      ellipse(ctx, -1, 0, 9, 9.5, org(ctx, -1, 0, 9.5, "#5e5a38"), "#24221a", 1);                                   // mottled bog-toad hide
      for (const [x, y, r] of [[-5, -4, 1.6], [-2, 5, 1.3], [-6, 3, 1.1], [2, -5, 1.2], [1, 2, 1], [-7, -1, 1]]) circle(ctx, x, y, r, "rgba(40,36,20,.45)");
      const sac = 0.85 + 0.15 * Math.sin(anim * 3) + wd * 0.5 - h * 0.3;
      ellipse(ctx, -3, 0, 3.6 * sac, 4.2 * sac, `rgba(170,200,70,${0.45 + wd * 0.3})`, "rgba(90,110,30,.7)", 0.7);   // acid bladder
      warpaint(ctx, col, [[-8, -6, -3, -7.5], [-8, 6, -3, 7.5], [-9, -2, -9, 2]], 2.2);                             // team chevrons
      ellipse(ctx, 7, 0, 4 + wd * 0.8, 6 + wd * 0.9, org(ctx, 7, 0, 6, "#6a6440"), "#24221a", 0.8);                // throat bulging with acid
      const gape = h > 0.3 ? h : 0;
      mark(ctx, 10.6, 0);
      if (gape) ellipse(ctx, 10.4, 0, 1.4 * gape, 3.4 * gape, "#3a4410", "#24221a", 0.6); else line(ctx, 10.2, -3.4, 10.2, 3.4, "#24221a", 1.1);
      circle(ctx, 6.2, -4.2, 1.1, "#2a2410", "#a89850", 0.5); circle(ctx, 6.2, 4.2, 1.1, "#2a2410", "#a89850", 0.5);
      ctx.restore();
      if (shotAge < 0.22) {                                                                                            // the glob leaves in a spray of droplets
        const k = shotAge / 0.22, x = 12 + k * 22;
        circle(ctx, x, 0, 2.8 - k, `rgba(170,220,70,${0.9 - k * 0.5})`, "rgba(90,120,30,.8)", 0.6);
        for (let i = 0; i < 4; i++) circle(ctx, 11 + k * (8 + i * 3), (i - 1.5) * 2.2 * k, 0.8, `rgba(190,230,90,${0.8 * (1 - k)})`);
      }
      return;
    }
    if (kind === "swarm") {
      const h = hit(0.28), str = moving ? 1 : 0;
      ellipse(ctx, -str * 1.5, 0, 11 + str * 2, 11 - str * 1.5, alpha(col, 0.12), alpha(col, 0.5), 1);            // the swarm's team haze
      for (let i = 0; i < 7; i++) {
        const a = t * (2 + i * 0.3) + i * 0.9, r = 4 + (i % 3) * 3.2;
        // on the move the cloud strings out behind its leaders; on a sting half the swarm darts forward
        const x = Math.cos(a) * r * (1 + str * 0.25) + (i === 0 ? 3 : 0) - str * (i % 3) * 1.5 + (i % 2 ? h * 7 : h * 2), y = Math.sin(a * 1.3) * r * (1 - h * 0.4 * (i % 2));
        ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
        const wy = Math.sin(anim * 70 + i * 2) > 0 ? 2.6 : 1.5;                                                   // wings a flickering blur
        ellipse(ctx, 0, -2.3, 1.4, wy, "rgba(220,225,230,.4)"); ellipse(ctx, 0, 2.3, 1.4, wy, "rgba(220,225,230,.4)");
        ellipse(ctx, -1.2, 0, 1.9, 1.3, "#b8862a"); line(ctx, -2, -1, -2, 1, "#1e160a", 0.7); line(ctx, -0.6, -1.1, -0.6, 1.1, "#1e160a", 0.7);
        circle(ctx, 1.4, 0, 1, "#2a2010"); line(ctx, -3, 0, -4.2, 0, "#1e160a", 0.6);
        ctx.restore();
      }
      return;
    }
    if (kind === "roc") {
      // cruising: huge slow wingbeats. Diving (bit 18): wings swept back and folded, talons thrust forward, the body stretched
      // into the stoop with speed streaks peeling off it. On each strike the wings flare and the talons rake.
      const dive = fl & (1 << 18), h = hit(0.4), beat = Math.sin(t * 3.2);
      const rake = Math.max(h, dive ? 0.45 : 0);
      if (dive) {
        for (let i = 0; i < 6; i++) {                                                                                // speed streaks
          const y = (i - 2.5) * 6.5, k = (anim * 4 + i * 0.37) % 1, x0 = -12 - k * 20 - Math.abs(y) * 0.4;
          line(ctx, x0, y, x0 - 12 - (i % 2) * 6, y, `rgba(235,240,255,${0.45 * (1 - k)})`, 1);
        }
        ctx.save(); ctx.scale(1.16, 0.88);
      }
      for (const sd of [-1, 1]) {
        let span = 31 + beat * 6 + h * 5, sweep = -6 - beat * 4 + h * 5;
        if (dive) { span = 15 + h * 9; sweep = -21 + h * 9; }
        const wp = new Path2D(); wp.moveTo(4, sd * 3);
        wp.quadraticCurveTo(dive ? 2 : 6, sd * span * 0.6, sweep, sd * span);
        const fan = dive ? 0.5 : 1;                                                                                 // primaries closed tight in the stoop
        for (let k = 0; k < 4; k++) { wp.lineTo(sweep - 3 - k * 1.6 * fan, sd * (span - 1 - k * 2.2 * fan)); wp.lineTo(sweep - 2 - k * 1.6 * fan, sd * (span - 3 - k * 2.2 * fan)); }   // separated primaries
        wp.lineTo(-10, sd * 4); wp.closePath();
        const wg = ctx.createLinearGradient(0, 0, 0, sd * span); wg.addColorStop(0, "#6a4c30"); wg.addColorStop(1, beat > 0.3 && !dive ? "#4a3420" : "#3e2c1a");
        ctx.fillStyle = wg; ctx.fill(wp);
        ctx.save(); ctx.clip(wp);
        // the owner's colour dyed into the feathers: a broad war-band across the coverts and dyed primary tips
        ctx.fillStyle = alpha(shade(col, -0.1), 0.88); ctx.beginPath(); ctx.moveTo(7, sd * span * 0.3); ctx.lineTo(-11, sd * span * 0.34); ctx.lineTo(-11, sd * span * 0.5); ctx.lineTo(8, sd * span * 0.46); ctx.closePath(); ctx.fill();
        ctx.fillStyle = alpha(shade(col, -0.35), 0.75); ctx.beginPath(); ctx.ellipse(sweep - 4, sd * span, 6, 4.5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,240,210,.18)"; ctx.beginPath(); ctx.ellipse(4, sd * span * 0.2, 3, span * 0.22, 0, 0, TAU); ctx.fill();   // light catching the leading edge
        ctx.restore();
        ctx.strokeStyle = "#1e140a"; ctx.lineWidth = 0.7; ctx.stroke(wp);
        for (let k = 1; k < 5; k++) line(ctx, -2 - k * 1.5, sd * (span * 0.2 + k * span * 0.16), sweep - 3 - k, sd * (span - 3 - k * 2), "rgba(20,12,6,.4)", 0.8);
      }
      const tf = dive ? 3.2 : 5 + h * 2;                                                                            // tail fans to brake on a strike
      ctx.fillStyle = "#3e2c1a"; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-19, -tf); ctx.lineTo(-20.5, 0); ctx.lineTo(-19, tf); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-17, -tf * 0.78); ctx.lineTo(-19, -tf); ctx.lineTo(-20.5, 0); ctx.lineTo(-19, tf); ctx.lineTo(-17, tf * 0.78); ctx.lineTo(-18.6, 0); ctx.closePath(); ctx.fill();   // dyed tail band
      if (rake > 0) for (const sd of [-1, 1]) {                                                                     // talons thrust forward under the breast
        const fx = 9 + rake * 9, fy = sd * (3.6 + h * 1.5);
        line(ctx, 3, sd * 2.6, fx, fy, "#b8862e", 1.6);
        for (let k = -1; k <= 1; k++) line(ctx, fx, fy, fx + 2.4, fy + (k * 1.4 + sd * 0.4) * (0.6 + h), "#1e1810", 0.8);
      }
      ellipse(ctx, -2, 0, 11, 4.8, org(ctx, -2, 0, 11, "#5e4430"), "#1e140a", 0.8);
      const hx = dive ? 1.5 : 0;
      for (let k = 0; k < 3; k++) {                                                                                  // war-plumes of the owner's colour streaming back from the crown
        const yy = (k - 1) * 1.3, fl2 = Math.sin(anim * 5 + k) * 0.6;
        ctx.fillStyle = k === 1 ? col : shade(col, -0.3); ctx.beginPath(); ctx.moveTo(8.5 + hx, yy * 0.6); ctx.quadraticCurveTo(3 + hx, yy * 1.6 + fl2, (dive ? -4 : -2) + hx, yy * 2.6 + fl2); ctx.quadraticCurveTo(4 + hx, yy * 0.6 + 0.8, 8.5 + hx, yy * 0.6 + 0.9); ctx.fill();
        ctx.strokeStyle = "rgba(20,10,5,.45)"; ctx.lineWidth = 0.4; ctx.stroke();
      }
      ctx.strokeStyle = shade(col, -0.25); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(-2, 0, 4.2, -0.9, 0.9); ctx.stroke();   // dyed leather harness strap across the breast
      circle(ctx, 9 + hx, 0, 3.6, org(ctx, 9 + hx, 0, 3.6, "#e6ddc6"), "#6a6050", 0.6);
      ctx.fillStyle = "#c8902e"; ctx.beginPath(); ctx.moveTo(11.6 + hx, -1.4); ctx.quadraticCurveTo(16 + hx, -0.4, 16.2 + hx, 0.8); ctx.lineTo(11.6 + hx, 1.4); ctx.closePath(); ctx.fill();
      circle(ctx, 10 + hx, -1.5, 0.5, "#111"); circle(ctx, 10 + hx, 1.5, 0.5, "#111");
      if (h > 0.4) swoosh(ctx, 10, 0, 12, -0.6, 0.6, h, 1.4);
      if (dive) ctx.restore();
      return;
    }
    if (kind === "behemoth") {
      // a slow four-beat plod with a rolling sway; the stomp rears the forequarters up, then slams them down in a shockwave
      const g = t * 4, s = moving ? Math.sin(g) * 4 : 0, c = moving ? Math.cos(g) : 0;
      const cd = cdOf("behemoth"), h = hit(0.55), wd = wind(cd, 0.8), rear = wd * (1 - h);
      ctx.save(); if (moving) ctx.rotate(Math.sin(g) * 0.03);
      if (h > 0) ctx.translate(Math.sin(anim * 50) * h * 1.2, 0);
      for (const [x, sd, ph, up] of [[14, -1, s, -c], [14, 1, -s, c], [-14, -1, -s, c], [-14, 1, s, -c]]) {
        const lift = Math.max(0, up) * 0.18 + (x > 0 ? rear * 0.35 : 0), fx = x + ph + (x > 0 ? -rear * 3 + h * 2 : 0), r = 6 * (1 + lift);
        circle(ctx, fx, sd * 20, r, org(ctx, fx, sd * 20, r, "#5a5040"), "#1a160e", 1);                               // a raised foot reads larger
        for (let k = -1; k <= 1; k++) circle(ctx, fx + 4 * (1 + lift), sd * 20 + k * 2.8, 1.1, "#cfc6ae");
      }
      ctx.save(); ctx.translate(-rear * 2, 0); const rs = 1 + rear * 0.05; ctx.scale(rs, rs);
      const hx = h * 3 - rear * 1.5 + (moving ? Math.sin(g * 2) * 0.8 : 0), hs = 1 + rear * 0.18;              // head nods with each step, lifts on the rear
      ctx.save(); ctx.translate(25 + hx, 0); ctx.scale(hs, hs); ctx.rotate(moving ? Math.sin(g) * 0.06 : Math.sin(anim * 0.8) * 0.05); ctx.translate(-25, 0);
      ellipse(ctx, 25, 0, 8, 7, org(ctx, 25, 0, 8, "#5a5242"), "#1a160e", 1);                                        // head and sweeping horns
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(24, sd * 5); ctx.quadraticCurveTo(28, sd * 13, 35, sd * 11); ctx.strokeStyle = "#d8ceb4"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = "#8a826c"; ctx.lineWidth = 0.8; ctx.stroke(); }
      warpaint(ctx, col, [[22, -4, 28, -3], [22, 4, 28, 3]], 1.8);
      circle(ctx, 29, -2.8, 0.8, "#1a1208"); circle(ctx, 29, 2.8, 0.8, "#1a1208");
      ctx.restore();
      ellipse(ctx, 0, 0, 24, 21, org(ctx, 0, 0, 24, "#5a5844"), "#1a1a10", 1.4);                                  // great scute-plated shell
      for (const [x, y] of [[-9, -8], [9, -8], [-9, 8], [9, 8], [0, 0], [-16, 0], [16, 0]]) {
        ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; k ? ctx.lineTo(x + Math.cos(a) * 6.2, y + Math.sin(a) * 6.2) : ctx.moveTo(x + Math.cos(a) * 6.2, y + Math.sin(a) * 6.2); } ctx.closePath();
        ctx.fillStyle = org(ctx, x, y, 6.5, "#6a6650"); ctx.fill(); ctx.strokeStyle = "rgba(20,20,10,.6)"; ctx.lineWidth = 1; ctx.stroke();
      }
      for (const [x, y, r] of [[-12, -10, 5], [12, 10, 4], [-14, 9, 3.6], [6, -14, 3]]) circle(ctx, x, y, r, org(ctx, x, y, r, "#4e6236"));   // moss patches
      // team howdah cloth draped over the crown of the shell
      ctx.fillStyle = org(ctx, 0, 0, 12, shade(col, -0.1)); ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(8, -11); ctx.lineTo(10, 11); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(col, -0.6); ctx.lineWidth = 1; ctx.stroke();
      for (let i = 0; i < 6; i++) circle(ctx, -8 + i * 3.4, 11.8, 0.9, "#d8c890");
      rrect(ctx, -4, -5, 8, 10, 1.5, org(ctx, 0, 0, 6, "#5a4028"), "#20140a", 0.8);                                 // little lashed platform
      // howdah archers keep their own loosing rhythm while the beast is fighting, and sway with its stride
      const riders = (fl >> 9) & 15, sa = shotAge, fight = inCombat(cd) || (fl & 2), acd = cdOf("archer");
      for (let i = 0; i < riders; i++) {
        // the riders' own shots when the client has them (riderAge), else a rhythm while the beast fights
        shotAge = riderAge < acd + 0.7 ? (i ? (riderAge + acd * 0.5) % acd : riderAge) : fight ? (anim + i * 0.37) % acd : 99;
        ctx.save(); ctx.translate(-1 + (moving ? Math.sin(g + i) * 0.6 : 0), i ? 3.2 : -3.2); ctx.scale(0.85, 0.85); fey(ctx, "archer", col, anim, 0, anim); ctx.restore();
      }
      shotAge = sa;
      ctx.restore(); ctx.restore();
      if (h > 0) {                                                                                                  // the stomp's shockwave and flung clods
        const k = 1 - h, r = 8 + k * 26;
        ellipse(ctx, 34, 0, r, r * 0.85, null, `rgba(215,195,150,${0.75 * h})`, 3 * h + 0.6);
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3; circle(ctx, 34 + Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.75, 1.6 + (i % 3) * 0.6, `rgba(110,88,60,${h})`); }
      }
      return;
    }
  }

  // =====================================================================================
  // Boss units: the Court's Elder Dragon and the Concord's Landship, with the Dragon Roost and Landship Slipway.
  // The client hands over the entity (R.setBoss) just before drawing one, for its flight phase, gun timers, turret
  // angles and hatching / building progress; without it (icons, gallery) they are drawn at rest.
  // =====================================================================================
  let bossE = null, bossSince = 0;
  function bossSet(e, since) {
    bossE = e; bossSince = since || 0;
    if (e && e.kind === "dragon") e.alt = dragonAlt(e);
  }
  function dragonAlt(e) {
    // 0 on the ground .. 1 on the wing, eased through a landing or a take-off
    const fl = e.ab && e.ab.flight, landed = e.fl & (1 << 23);
    if (!fl) return landed ? 0 : 1;
    const k = Math.max(0, Math.min(1, (fl[0] - bossSince) / fl[1]));       // share of the transition still to go
    const a = landed ? 1 - k : k;
    return a * a * (3 - 2 * a);
  }
  // which way a dragon is turning ("R" right, "L" left, "" straight), from how fast its drawn heading turns (rad/s,
  // eased): both views bank it into the turn, the head leading round and the tail swinging wide. A margin either side
  // keeps it from flickering between the banked and the level drawing on a gentle curve.
  function dragonTurn(e) {
    const now = performance.now(), f = e.face || 0;
    if (e._tf == null) { e._tf = f; e._tt = now; e._tr = 0; e._bk = 0; }
    const dt = (now - e._tt) / 1000;
    if (dt > 0.012) {                                                  // (once a frame, however often it is asked)
      let da = f - e._tf; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      const r = Math.max(-4, Math.min(4, da / dt));
      e._tr += (r - e._tr) * Math.min(1, dt * 6); e._tf = f; e._tt = now;
      const was = e._bk;
      e._bk = e._tr > (was > 0 ? 0.3 : 0.55) ? 1 : e._tr < -(was < 0 ? 0.3 : 0.55) ? -1 : 0;
    }
    return e._bk > 0 ? "R" : e._bk < 0 ? "L" : "";
  }
  function bossAge(i) {
    // seconds since gun i last fired (0 = the main gun), from the snapshot timers
    const wf = bossE && bossE.ab && bossE.ab.wf;
    return wf && wf[i] != null ? wf[i] + bossSince : 99;
  }
  function bossTurret(i, rest) {
    // a gun's angle relative to the hull, eased toward the latest snapshot so the turrets swing smoothly
    if (!bossE) return rest;
    const wa = bossE.ab && bossE.ab.wa, want = wa && wa[i] != null ? wa[i] : rest;
    const st = bossE._wa || (bossE._wa = []);
    if (st[i] == null) st[i] = want;
    const d = ((want - st[i] + Math.PI) % TAU + TAU) % TAU - Math.PI;
    st[i] += Math.max(-0.12, Math.min(0.12, d));
    return st[i];
  }
  function flameJet(ctx, x, y, ang, len, wid, k, t) {
    // a roaring tongue of fire from (x, y) along ang: layered, flickering, white-hot at the nozzle
    if (k <= 0.02) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.globalCompositeOperation = "lighter";
    const L = len * (0.55 + 0.45 * k);
    const cols = [["255,236,190", "255,150,50", "190,50,20"], ["255,248,220", "255,196,80", "235,90,30"], ["255,255,250", "255,240,180", "255,170,70"]];
    for (let layer = 0; layer < 3; layer++) {
      const lw = wid * [1, 0.62, 0.3][layer], ll = L * [1, 0.84, 0.58][layer], cs = cols[layer];
      const g = ctx.createLinearGradient(0, 0, ll, 0);
      g.addColorStop(0, `rgba(${cs[0]},${0.9 * k})`); g.addColorStop(0.45, `rgba(${cs[1]},${0.7 * k})`); g.addColorStop(1, `rgba(${cs[2]},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -lw * 0.16);
      for (let i = 1; i <= 7; i++) { const f = i / 7; ctx.lineTo(ll * f, -lw * (0.16 + f * 0.84) * (0.78 + 0.26 * Math.sin(t * 37 + i * 2.1 + layer))); }
      for (let i = 7; i >= 1; i--) { const f = i / 7; ctx.lineTo(ll * f, lw * (0.16 + f * 0.84) * (0.78 + 0.26 * Math.sin(t * 41 + i * 1.7 + layer * 2))); }
      ctx.lineTo(0, lw * 0.16); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 5; i++) {                                                   // bright licks rolling along it
      const f = ((t * 2.3 + i * 0.21) % 1), r = wid * (0.1 + f * 0.25);
      circle(ctx, L * f * 0.9, Math.sin(t * 23 + i * 3) * wid * 0.25 * f, r, `rgba(255,220,140,${0.35 * k * (1 - f)})`);
    }
    ctx.restore();
  }

  function dragon(ctx, col, t, fl, anim) {
    // Elder Dragon, seen from above facing +x. On the wing: great membrane wings beating slowly (fast and ragged
    // while landing / taking off), legs tucked, a faint ring showing its quickening aura. Landed: wings folded along
    // the flanks, four clawed legs that walk. Fire breath from the jaws follows shotAge; a Roar throws shockwaves.
    const alt = bossE ? (bossE.alt ?? 1) : (fl & (1 << 23) ? 0 : 1);
    const ab = bossE && bossE.ab, trans = !!(ab && ab.flight), moving = fl & 1;
    const rr = ab && ab.roar, er = rr ? rr[1] - rr[0] + bossSince : 99;
    const roar = er < 1.4 ? Math.sin(Math.min(1, er / 1.4) * Math.PI) : 0;
    const landed = alt < 0.5;
    const breath = shotAge < 0.6 ? Math.min(1, shotAge / 0.05) * (1 - shotAge / 0.6) : 0;
    const windup = wind(landed ? 2.2 : 1.3, 0.5);
    const base = mix("#3d342c", col, 0.28), dark = shade(base, -0.55), horn = "#d9caa2", memb = shade(col, -0.3);
    // the quickening aura while on the wing, and the shockwaves of a Roar (world-sized rings round the dragon)
    if (bossE && alt > 0.85) {
      ctx.save(); ctx.setLineDash([5, 11]); ctx.lineDashOffset = -t * 14;
      ctx.strokeStyle = alpha(mix(col, "#ffe8a0", 0.55), 0.2 * alt); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 192, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    if (er < 1.3) {
      for (let k = 0; k < 3; k++) {
        const f = (er - k * 0.16) / 0.95;
        if (f <= 0 || f >= 1) continue;
        const R = 24 + f * 168;
        ctx.strokeStyle = `rgba(255,${130 + k * 30},80,${0.55 * (1 - f)})`; ctx.lineWidth = 1 + 5 * (1 - f);
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
        ctx.strokeStyle = `rgba(255,230,190,${0.3 * (1 - f)})`; ctx.lineWidth = 1;
        ctx.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, r2 = R - 6 + Math.sin(a * 9 + er * 20) * 3; i ? ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2) : ctx.moveTo(Math.cos(a) * r2, Math.sin(a) * r2); } ctx.stroke();
      }
    }
    // a boss: drawn a quarter bigger than its body (it reads larger than a Roc and the Dreadnought); turning, it banks
    // into the turn (the inner wing dips and shortens as seen from above), the head leads round and the tail swings wide
    const sc = (0.92 + 0.12 * alt) * 1.25;
    if (bossE) dragonTurn(bossE);
    const bank = bossE ? Math.max(-1, Math.min(1, (bossE._tr || 0) / 1.2)) * (landed ? 0.5 : 1) : 0;
    ctx.save(); ctx.scale(sc, sc);
    // ---- tail: a sinuous taper ending in a team-coloured spade, a row of horn spines down it
    const N = 12, sway = landed ? 1 : 0.55;
    const tp = [];
    for (let i = 0; i <= N; i++) tp.push([-16 - i * 4.4, Math.sin(t * 1.7 - i * 0.48) * i * 0.55 * sway - bank * i * i * 0.07]);
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const w = 10 * (1 - i / N) + 1.2; ctx.lineTo(tp[i][0], tp[i][1] - w); }
    for (let i = N; i >= 0; i--) { const w = 10 * (1 - i / N) + 1.2; ctx.lineTo(tp[i][0], tp[i][1] + w); }
    ctx.closePath();
    const tg = ctx.createLinearGradient(0, -8, 0, 8); tg.addColorStop(0, shade(base, 0.15)); tg.addColorStop(0.5, base); tg.addColorStop(1, dark);
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = "rgba(10,8,6,.8)"; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.strokeStyle = "rgba(8,6,4,.35)"; ctx.lineWidth = 0.6;                       // scale rows across it
    for (let i = 1; i < N; i++) { const w = 10 * (1 - i / N) + 1.2; ctx.beginPath(); ctx.moveTo(tp[i][0] + 1.2, tp[i][1] - w * 0.8); ctx.quadraticCurveTo(tp[i][0] - 1.4, tp[i][1], tp[i][0] + 1.2, tp[i][1] + w * 0.8); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(tp[0][0], tp[0][1]); for (let i = 1; i <= N; i++) ctx.lineTo(tp[i][0], tp[i][1]);
    ctx.strokeStyle = alpha(col, 0.85); ctx.lineWidth = 1.6; ctx.stroke();
    for (let i = 1; i < N - 1; i += 1) {                                              // spines along the ridge
      const [x, y] = tp[i], s2 = 2.2 - i * 0.12;
      ctx.beginPath(); ctx.moveTo(x + s2, y - s2 * 0.45); ctx.lineTo(x - s2 * 1.3, y); ctx.lineTo(x + s2, y + s2 * 0.45); ctx.closePath();
      ctx.fillStyle = mix(horn, col, 0.3); ctx.fill(); ctx.strokeStyle = "rgba(20,12,6,.6)"; ctx.lineWidth = 0.5; ctx.stroke();
    }
    const te = tp[N], tq = tp[N - 1], ta = Math.atan2(te[1] - tq[1], te[0] - tq[0]);
    ctx.save(); ctx.translate(te[0], te[1]); ctx.rotate(ta);
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(4, -6); ctx.lineTo(11, 0); ctx.lineTo(4, 6); ctx.closePath();
    ctx.fillStyle = org(ctx, 4, 0, 7, shade(col, -0.1)); ctx.fill(); ctx.strokeStyle = "#140c08"; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();
    // ---- wings: membranes dyed in the owner's colour stretched between finger bones; folded along the flanks on the ground
    const beat = alt > 0.05 ? Math.sin(t * (trans ? 6.8 : 2.6)) : 0;
    const open = 0.16 + 0.84 * alt;
    for (const sd of [-1, 1]) {
      const span = ((10 + 61 * open) * (1 - 0.24 * Math.max(0, -beat) * alt) + 5 * beat * alt * (trans ? 1.4 : 1)) * (1 - (sd * bank > 0 ? 0.24 : 0.04) * Math.abs(bank));
      const back = (1 - open) * 34;
      const sh = [7, sd * 8], wr = [11 - back * 0.9 + beat * 3 * alt, sd * span * 0.5];
      const tips = [[wr[0] - 9 - back * 0.8, sd * span], [wr[0] - 22 - back * 0.6, sd * span * 0.9],
        [wr[0] - 33 - back * 0.4, sd * span * 0.68], [wr[0] - 38 - back * 0.25, sd * span * 0.4]];
      const root = [-19, sd * 6];
      const wp = new Path2D();
      wp.moveTo(sh[0], sh[1]); wp.quadraticCurveTo(sh[0] + 4, (sh[1] + wr[1]) / 2 + sd * 2, wr[0], wr[1]); wp.lineTo(tips[0][0], tips[0][1]);
      let prev = tips[0];
      for (let k = 1; k < tips.length; k++) {
        const q = tips[k], mx = (prev[0] + q[0]) / 2, my = (prev[1] + q[1]) / 2;
        wp.quadraticCurveTo(mx + (wr[0] - mx) * 0.32, my + (wr[1] - my) * 0.32, q[0], q[1]); prev = q;
      }
      wp.quadraticCurveTo((prev[0] + root[0]) / 2 + 4, (prev[1] + root[1]) / 2 - sd * 4, root[0], root[1]); wp.closePath();
      const wg = ctx.createRadialGradient(wr[0], wr[1], 2, wr[0], wr[1], span * 0.95);
      wg.addColorStop(0, alpha(shade(memb, -0.35), 0.96)); wg.addColorStop(0.6, alpha(memb, 0.9)); wg.addColorStop(1, alpha(mix(memb, "#f0d8b0", 0.25), 0.8));
      ctx.fillStyle = wg; ctx.fill(wp);
      ctx.save(); ctx.clip(wp);                                                     // veins and light through the membrane
      for (const q of tips) line(ctx, (wr[0] + q[0]) / 2, (wr[1] + q[1]) / 2, (root[0] + q[0]) / 2, (root[1] + q[1]) / 2, alpha(shade(memb, -0.5), 0.5), 0.8);
      ctx.fillStyle = "rgba(255,230,190,.12)"; ctx.beginPath(); ctx.ellipse(wr[0] - 8, wr[1] * 0.85, 10, span * 0.18, 0.3 * sd, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "rgba(14,8,6,.8)"; ctx.lineWidth = 0.9; ctx.stroke(wp);
      for (const q of tips) { line(ctx, wr[0], wr[1], q[0], q[1], dark, 1.8); line(ctx, (wr[0] * 2 + q[0]) / 3, (wr[1] * 2 + q[1]) / 3, q[0], q[1], alpha(shade(base, 0.25), 0.6), 0.6); circle(ctx, (wr[0] + q[0]) / 2, (wr[1] + q[1]) / 2, 1.1, dark); }   // finger bones, a knuckle on each
      line(ctx, sh[0], sh[1], wr[0], wr[1], dark, 4.2); line(ctx, sh[0], sh[1], wr[0], wr[1], shade(base, 0.2), 2);   // arm, lit along its top
      ctx.beginPath(); ctx.moveTo(wr[0], wr[1]); ctx.quadraticCurveTo(wr[0] + 5, wr[1] + sd * 1, wr[0] + 6, wr[1] - sd * 3); ctx.strokeStyle = horn; ctx.lineWidth = 1.4; ctx.stroke();   // wrist claw
    }
    // ---- legs: walking on the ground, tucked in flight
    const walk = moving && landed ? Math.sin(anim * 6.5) : 0, tuck = alt;
    const legW = shade(base, -0.2);
    const foot = (x, y, a) => { ellipse(ctx, x, y, 3.6, 2.6, legW, "#0e0a08", 0.7); for (const da of [-0.5, 0, 0.5]) line(ctx, x + Math.cos(a + da) * 2.5, y + Math.sin(a + da) * 2.5, x + Math.cos(a + da) * 5.5, y + Math.sin(a + da) * 5.5, horn, 1); };
    for (const sd of [-1, 1]) {
      const fx = 14 + walk * sd * 5 - tuck * 2, fy = sd * (19 - 9 * tuck);
      const hx = -10 - walk * sd * 5 - tuck * 14, hy = sd * (21 - 14 * tuck);
      line(ctx, 8, sd * 7, (8 + fx) / 2 + 2, sd * (Math.abs(fy) + 2), dark, 6); line(ctx, (8 + fx) / 2 + 2, sd * (Math.abs(fy) + 2), fx, fy, dark, 4.5);
      line(ctx, -12, sd * 8, (hx - 12) / 2 - 1, sd * (Math.abs(hy) + 1), dark, 7.5); line(ctx, (hx - 12) / 2 - 1, sd * (Math.abs(hy) + 1), hx, hy, dark, 5);
      if (tuck < 0.7) { foot(fx, fy, 0.35 * sd); foot(hx, hy, 0.3 * sd); }
    }
    // ---- body: scaled torso lit from the top-left, a team-coloured saddle and a ridge of horn spines
    const bp = new Path2D(); bp.ellipse(-1, 0, 24, 12.5, 0, 0, TAU);
    ctx.fillStyle = org(ctx, -4, -3, 22, base); ctx.fill(bp);
    ctx.save(); ctx.clip(bp);
    ctx.strokeStyle = "rgba(8,6,4,.32)"; ctx.lineWidth = 0.7;
    for (let x = -22, r = 0; x < 20; x += 3.6, r++) { ctx.beginPath(); for (let y = -13 + (r % 2) * 2; y < 13; y += 4) { ctx.moveTo(x + 2, y); ctx.arc(x, y, 2, 0, Math.PI); } ctx.stroke(); }
    ctx.fillStyle = alpha(col, 0.55); ctx.beginPath(); ctx.ellipse(-3, 0, 12, 6.5, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < 3; i++) line(ctx, -11 + i * 7, -5, -8 + i * 7, 5, alpha(shade(col, 0.45), 0.6), 1);       // war-paint chevrons
    ctx.fillStyle = "rgba(255,240,215,.13)"; ctx.beginPath(); ctx.ellipse(-4, -6, 14, 3.5, -0.1, 0, TAU); ctx.fill();
    if (windup > 0 || breath > 0) halo(ctx, 8, 0, 16, "255,140,50", 0.4 * Math.max(windup, breath));   // fire kindling in the chest
    ctx.restore();
    ctx.strokeStyle = "rgba(10,7,5,.85)"; ctx.lineWidth = 1; ctx.stroke(bp);
    for (let i = 0; i < 8; i++) {
      const x = 18 - i * 5, s2 = 2.8 - i * 0.18;
      ctx.beginPath(); ctx.moveTo(x + s2 * 0.6, -s2 * 0.5); ctx.quadraticCurveTo(x - s2 * 0.2, -s2 * 0.2, x - s2 * 1.3, 0); ctx.quadraticCurveTo(x - s2 * 0.2, s2 * 0.2, x + s2 * 0.6, s2 * 0.5); ctx.closePath();
      ctx.fillStyle = mix(shade(horn, -0.25), col, 0.35); ctx.fill(); ctx.strokeStyle = "rgba(20,12,6,.7)"; ctx.lineWidth = 0.6; ctx.stroke();
    }
    // ---- neck and head (the jaws part to breathe fire or roar)
    const hsway = Math.sin(t * 1.3) * 2.2 * (1 - breath);
    const hx = 31 + breath * 4 + roar * 3 - Math.abs(bank) * 1.5, hy = hsway + bank * 6;
    ctx.beginPath(); ctx.moveTo(11, -8); ctx.quadraticCurveTo(22, -6 + hy * 0.5, hx - 4, hy - 5); ctx.lineTo(hx - 4, hy + 5); ctx.quadraticCurveTo(22, 6 + hy * 0.5, 11, 8); ctx.closePath();
    ctx.fillStyle = org(ctx, 18, -2, 12, base); ctx.fill(); ctx.strokeStyle = "rgba(10,7,5,.85)"; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.quadraticCurveTo(22, hy * 0.5, hx - 4, hy); ctx.strokeStyle = alpha(col, 0.8); ctx.lineWidth = 1.8; ctx.stroke();
    if (windup > 0 || breath > 0) halo(ctx, hx - 6, hy, 11, "255,170,60", 0.5 * Math.max(windup, breath));
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(bank * 0.3); ctx.scale(1 + roar * 0.08, 1 + roar * 0.08);
    const jaw = Math.min(1, Math.max(breath * 1.1, roar * 1.3, windup * 0.25));
    if (jaw > 0.05) {                                                                // the maw: embers and a glowing throat
      const mg = ctx.createRadialGradient(9, 0, 1, 9, 0, 12);
      mg.addColorStop(0, `rgba(255,240,180,${jaw})`); mg.addColorStop(0.5, `rgba(255,120,40,${0.9 * jaw})`); mg.addColorStop(1, "rgba(80,10,5,0)");
      ellipse(ctx, 9, 0, 12, 4 + jaw * 5, mg);
    }
    for (const sd of [-1, 1]) {
      ctx.save(); ctx.rotate(sd * jaw * 0.24);
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, sd * 6.5); ctx.lineTo(1, sd * 7.4); ctx.lineTo(4, sd * 5.2); ctx.lineTo(11, sd * 4.4);
      ctx.lineTo(17, sd * 2.6); ctx.lineTo(19, sd * 0.8); ctx.lineTo(19, 0); ctx.closePath();
      ctx.fillStyle = org(ctx, 4, sd * 2, 10, shade(base, 0.08)); ctx.fill(); ctx.strokeStyle = "rgba(10,7,5,.9)"; ctx.lineWidth = 0.8; ctx.stroke();
      if (jaw > 0.2) for (let k = 0; k < 4; k++) line(ctx, 8 + k * 2.6, sd * (3.4 - k * 0.5), 8 + k * 2.6, sd * (1.6 - k * 0.4), "#f4ecd6", 0.8);   // teeth
      circle(ctx, 17.5, sd * 1.4, 0.8, "#0c0806");                                  // nostril
      ctx.beginPath(); ctx.moveTo(-1, sd * 5.5); ctx.quadraticCurveTo(-5, sd * 9.5, -11, sd * 11);   // swept-back horns
      ctx.strokeStyle = "#2a2016"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = horn; ctx.lineWidth = 1.4; ctx.stroke();
      for (let k = 0; k < 3; k++) line(ctx, 1 - k * 2.5, sd * (7 + k * 0.4), -1 - k * 3, sd * (9.5 + k), mix(horn, col, 0.4), 1);   // cheek frills
      const eg = 0.65 + 0.35 * Math.max(breath, roar, windup);
      halo(ctx, 6, sd * 3.7, 4.5, "255,190,70", 0.45 * eg);
      ellipse(ctx, 6, sd * 3.7, 2.2, 1.3, `rgba(255,${200 + 40 * eg | 0},90,1)`); line(ctx, 6, sd * 3.0, 6, sd * 4.4, "#1a0c04", 0.6);   // slit pupil
      ctx.restore();
    }
    ctx.restore();
    if (breath > 0) flameJet(ctx, hx + 18, hy, 0, landed ? 108 : 80, landed ? 40 : 24, breath, t);   // (the same length on screen as before the art grew)
    ctx.restore();
  }

  function landship(ctx, col, t, fl, anim) {
    // Landship, seen from above facing +x: two great track belts, a riveted hull banded in the owner's colour, a bridge
    // with twin funnels, a casemate bow gun that recoils, flamethrower sponsons on each flank that swing within their
    // arc and spout fire, and two twin-barrelled anti-air turrets aft.
    const moving = fl & 1;
    const off = moving ? (anim * 24) % 7 : 0;
    const steel = mix("#5b5c61", col, 0.16), steelDk = shade(steel, -0.5);
    for (const sd of [-1, 1]) {                                                         // tracks
      const y0 = sd > 0 ? 19 : -34;
      rrect(ctx, -58, y0, 114, 15, 7, "#1d1c1f", "#09090a", 1.2);
      ctx.save(); ctx.beginPath(); ctx.rect(-58, y0, 114, 15); ctx.clip();
      for (let x = -62 + off; x < 58; x += 7) { line(ctx, x, y0 + 1, x, y0 + 14, "#4a494e", 2.4, "butt"); line(ctx, x + 1.4, y0 + 1, x + 1.4, y0 + 14, "rgba(0,0,0,.5)", 0.8, "butt"); }
      ctx.restore();
      rrect(ctx, -50, sd > 0 ? 16 : -25, 100, 9, 2, metal(ctx, -10, sd * 18, 40, steel, shade(steel, 0.3), steelDk), "#121214", 1);    // track guards
      line(ctx, -48, sd * 23.6, 48, sd * 23.6, col, 2.2, "butt");
      rivets(ctx, Array.from({ length: 12 }, (_, i) => [-44 + i * 8, sd * 18.5]), "#9fa1a8");
    }
    // hull
    const hp = new Path2D();
    hp.moveTo(-53, -19); hp.lineTo(38, -19); hp.lineTo(54, -9); hp.lineTo(57, 0); hp.lineTo(54, 9); hp.lineTo(38, 19); hp.lineTo(-53, 19); hp.closePath();
    ctx.fillStyle = metal(ctx, -14, -10, 60, steel, shade(steel, 0.32), steelDk); ctx.fill(hp);
    ctx.save(); ctx.clip(hp);
    for (const x of [-38, -22, 18, 32]) line(ctx, x, -19, x, 19, "rgba(0,0,0,.35)", 1);
    for (const x0 of [-47, 23]) { ctx.fillStyle = col; ctx.fillRect(x0, -19, 6, 38); line(ctx, x0, -19, x0, 19, shade(col, -0.5), 0.8); line(ctx, x0 + 6, -19, x0 + 6, 19, shade(col, -0.5), 0.8); }
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(-53, -19, 110, 6);
    ctx.restore();
    ctx.strokeStyle = "#0f0f11"; ctx.lineWidth = 1.3; ctx.stroke(hp);
    rivets(ctx, [-50, -42, -34, -26, -18, -10, -2, 6, 14, 22, 30].flatMap((x) => [[x, -16], [x, 16]]), "#a8aab1");
    // bridge with twin funnels and a mast with the owner's pennant
    rrect(ctx, -19, -11, 28, 22, 3, "rgba(0,0,0,.35)"); rrect(ctx, -21, -13, 28, 22, 3, metal(ctx, -12, -8, 20, shade(steel, 0.1), shade(steel, 0.4), steelDk), "#101012", 1);
    for (let i = 0; i < 4; i++) rrect(ctx, 0, -9 + i * 5, 4, 2, 0.6, "rgba(255,210,120,.8)");
    circle(ctx, -6, -2, 4.5, col, shade(col, -0.5), 0.8);                                // painted roundel
    for (const sy of [-5, 5]) { circle(ctx, -14, sy, 4.4, "#2b2420", "#0c0a08", 1); circle(ctx, -14, sy, 3, "#0b0908"); circle(ctx, -14, sy, 4.4, null, C.brass, 0.8); }
    ctx.beginPath(); ctx.moveTo(5, 0); for (let i = 0; i <= 5; i++) ctx.lineTo(5 - i * 2.4, -1 + Math.sin(t * 6 + i) * 1.1 - i * 0.2);
    for (let i = 5; i >= 0; i--) ctx.lineTo(5 - i * 2.4, 2.5 + Math.sin(t * 6 + i) * 1.1 - i * 0.2); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    circle(ctx, 5, 0, 1.4, C.brass);
    // bow gun: armoured casemate and a long barrel that kicks back when it fires
    const a0 = bossAge(0), rec = a0 < 0.6 ? -9 * (1 - a0 / 0.6) * Math.min(1, a0 / 0.03 + 0.3) : 0;
    rrect(ctx, 36 + rec, -3.8, 36, 7.6, 2.5, metal(ctx, 50, -2, 20, "#3a3b40", "#6a6c72", "#151517"), "#08080a", 0.9);
    rrect(ctx, 66 + rec, -5, 7, 10, 1.5, "#2a2b2f", "#08080a", 0.8);
    ctx.beginPath(); ctx.moveTo(30, -12); ctx.lineTo(44, -9); ctx.lineTo(48, 0); ctx.lineTo(44, 9); ctx.lineTo(30, 12); ctx.closePath();
    ctx.fillStyle = metal(ctx, 36, -5, 14, shade(steel, 0.15), shade(steel, 0.45), steelDk); ctx.fill(); ctx.strokeStyle = "#0e0e10"; ctx.lineWidth = 1; ctx.stroke();
    rivets(ctx, [[33, -8], [33, 8], [40, -6], [40, 6]], "#b0b2b8");
    const sa = shotAge; shotAge = a0; muzzle(ctx, 73 + rec, 0, 5); shotAge = sa;
    // flamethrower sponsons, one per flank, each only covering its own side
    for (const i of [1, 2]) {
      const sd = i === 1 ? -1 : 1, mx = 3, my = sd * 30;
      const ang = bossTurret(i - 1, sd * Math.PI / 2), age = bossAge(i), k = age < 0.42 ? 1 - age / 0.42 : 0;
      circle(ctx, mx, my, 7.5, metal(ctx, mx - 2, my - 2, 8, steel, shade(steel, 0.35), steelDk), "#0e0e10", 1);
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      rrect(ctx, 2, -2.2, 11, 4.4, 1.5, "#2a2a2e", "#0a0a0b", 0.8); rrect(ctx, 11, -3, 3, 6, 1, C.copper);
      circle(ctx, 15, 0, 1.3 + Math.sin(t * 17 + i) * 0.4, "rgba(120,190,255,.9)");     // pilot flame
      ctx.restore();
      if (k > 0) flameJet(ctx, mx + Math.cos(ang) * 15, my + Math.sin(ang) * 15, ang, 84, 30, k, t + i);
    }
    // anti-air turrets aft: twin barrels, turning freely
    for (const j of [2, 3]) {
      const my = j === 2 ? -14.4 : 14.4, mx = -25.6, ang = bossTurret(j, Math.PI), age = bossAge(j + 1);
      circle(ctx, mx, my, 7, metal(ctx, mx - 2, my - 2, 7, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 1);
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      const kick = age < 0.15 ? -2 * (1 - age / 0.15) : 0;
      for (const by of [-1.8, 1.8]) rrect(ctx, 3 + kick, by - 1, 13, 2, 0.8, "#1e1e21", "#000", 0.5);
      if (age < 0.08) { circle(ctx, 17, -1.8, 2.6, "rgba(255,220,120,.85)"); circle(ctx, 17, 1.8, 2.6, "rgba(255,220,120,.85)"); }
      ctx.restore();
      circle(ctx, mx, my, 2.4, col);
    }
  }

  function roost3(ctx, col, s, t) {
    // Dragon Roost: a mossy mound ringed by eight standing stones, a briar nest round a great dark egg veined in the
    // owner's colour. Each stone's rune lights up for a Sprig given (8 start the hatching); extra Sprigs circle the egg
    // as wisps. While it hatches the egg glows, wobbles harder and cracks open, light leaking through.
    const x = bossE && bossE.extra, sp = x && x.sp != null ? x.sp : 0, p = x && x.hx != null ? x.hx / 100 : 0, hatching = !!(x && x.ht >= 0);
    forestPlot(ctx, s, col);
    const cx = s / 2, cy = s * 0.6, rx = s * 0.39, ry = s * 0.19;
    ellipse(ctx, cx, cy + 4, s * 0.45, s * 0.23, org(ctx, cx - 8, cy - 4, s * 0.45, "#4f5b33"), "rgba(20,24,12,.7)", 1);
    for (let i = 0; i < 9; i++) circle(ctx, cx - s * 0.36 + hash(i, 7, 61) * s * 0.72, cy + hash(i, 8, 61) * s * 0.16 - 2, 2 + hash(i, 9, 61) * 2, "rgba(110,140,60,.6)");
    const stones = [];
    for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i + 0.5) / 8 * TAU; stones.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, i, Math.sin(a)]); }
    const lit = (i) => i < sp;
    const glowCol = mix(col, "#b8ff9a", 0.45);
    const drawStone = ([sx, sy, i]) => {
      const h = 21 + hash(i, 3, 62) * 8;
      menhir(ctx, sx, sy, 9, h, "#7c7a6c", i + 11);
      if (lit(i)) halo(ctx, sx, sy - h * 0.55, 8, rgbOf(glowCol).join(","), 0.5 + 0.2 * Math.sin(t * 3 + i));
      rune(ctx, sx, sy - h * 0.55, 2.6, lit(i) ? glowCol : "rgba(40,40,34,.7)", i, lit(i) ? 1 : 0.6);
      if (i % 3 === 1) { line(ctx, sx - 4, sy - h + 5, sx + 4, sy - h + 7, col, 2); line(ctx, sx + 3, sy - h + 7, sx + 4, sy - h + 13 + Math.sin(t * 2 + i), col, 1.6); }
    };
    for (const st of stones) if (st[3] < 0) drawStone(st);
    // briar nest: back half
    const thorns = (a0, a1) => {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); for (let i = 0; i <= 16; i++) { const a = a0 + (a1 - a0) * i / 16, r = 1 + Math.sin(a * 7 + k * 2) * 0.06; ctx.lineTo(cx + Math.cos(a) * 21 * r, cy - 6 + Math.sin(a) * 9 * r - k * 2); }
        ctx.strokeStyle = k % 2 ? "#4a3220" : "#2e1e12"; ctx.lineWidth = 3 - k * 0.6; ctx.stroke();
      }
      for (let i = 0; i < 9; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / 9, px = cx + Math.cos(a) * 21, py = cy - 7 + Math.sin(a) * 9; line(ctx, px, py, px + Math.cos(a + 1) * 3, py + Math.sin(a + 1) * 3 - 1, "#c8b88a", 0.8); }
    };
    thorns(Math.PI, TAU);
    // wisps behind the egg
    const extraW = Math.max(0, sp - 8);
    const wisp = (i, front) => {
      const a = t * 0.9 + i / Math.max(1, extraW) * TAU, wy = Math.sin(a);
      if ((wy > 0) !== front) return;
      const wx = cx + Math.cos(a) * 25, wyy = cy - 22 + wy * 8 + Math.sin(t * 3 + i) * 2;
      const c2 = i % 2 ? "170,255,140" : "220,170,255";
      halo(ctx, wx, wyy, 6, c2, 0.55); circle(ctx, wx, wyy, 1.4, "#fffbe8");
    };
    for (let i = 0; i < extraW; i++) wisp(i, false);
    // the egg
    const wob = hatching ? Math.sin(t * (3 + 10 * p)) * 0.05 * (0.25 + p) : Math.sin(t * 0.8) * 0.008;
    ctx.save(); ctx.translate(cx, cy - 4); ctx.rotate(wob); ctx.translate(0, -18);
    const ec = rgbOf(mix(col, "#ffb050", 0.45)).join(",");
    halo(ctx, 0, 4, 34, ec, (hatching ? 0.25 + 0.45 * p : 0.08 + 0.02 * sp) * (0.85 + 0.15 * Math.sin(t * 2.4)));
    const ep = new Path2D(); ep.ellipse(0, 0, 14.5, 19.5, 0, 0, TAU);
    ctx.fillStyle = org(ctx, -3, -5, 20, mix("#2c2632", col, 0.22)); ctx.fill(ep);
    ctx.save(); ctx.clip(ep);
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 0.7;
    for (let y = -20, r = 0; y < 22; y += 3.4, r++) { ctx.beginPath(); for (let xx = -16 + (r % 2) * 2; xx < 16; xx += 4) { ctx.moveTo(xx + 2, y); ctx.arc(xx, y, 2, 0, Math.PI); } ctx.stroke(); }
    const pulse = 0.6 + 0.4 * Math.sin(t * (1.5 + 4 * p));
    ctx.strokeStyle = alpha(mix(col, "#ffffff", 0.3), (0.25 + 0.6 * p) * pulse + 0.1); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-2, 19); ctx.quadraticCurveTo(-10, 4, -4, -16); ctx.moveTo(3, 19); ctx.quadraticCurveTo(10, 2, 5, -15); ctx.moveTo(0, 18); ctx.quadraticCurveTo(2, 0, -1, -19); ctx.stroke();
    const nCr = Math.floor(p * 11);
    for (let i = 0; i < nCr; i++) {                                                 // cracks with light leaking through
      let px = (hash(i, 5, 63) - 0.5) * 20, py = (hash(i, 6, 63) - 0.5) * 30;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let k = 0; k < 4; k++) { px += (hash(i, k, 64) - 0.5) * 9; py += (hash(i, k, 65) - 0.3) * 7; ctx.lineTo(px, py); }
      ctx.strokeStyle = `rgba(255,190,90,${0.5 * pulse})`; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = `rgba(255,248,210,${0.9 * pulse})`; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,245,230,.16)"; ctx.beginPath(); ctx.ellipse(-5, -8, 4, 8, 0.3, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(8,6,10,.9)"; ctx.lineWidth = 1; ctx.stroke(ep);
    if (p > 0.85) for (let k = 0; k < 4; k++) { const a = -Math.PI / 2 + (k - 1.5) * 0.45; line(ctx, Math.cos(a) * 18, Math.sin(a) * 22, Math.cos(a) * (30 + 6 * Math.sin(t * 5 + k)), Math.sin(a) * (36 + 6 * Math.sin(t * 5 + k)), `rgba(255,230,160,${(p - 0.85) * 3 * pulse})`, 2); }
    ctx.restore();
    thorns(0, Math.PI);
    for (let i = 0; i < extraW; i++) wisp(i, true);
    for (const st of stones) if (st[3] >= 0) drawStone(st);
  }

  function slipway3(ctx, col, s, t, extra, smoke) {
    // Landship Slipway: a granite launching ramp between two lattice gantries with a travelling crane. The hull lies in
    // the cradle side-on; while "Complete the Landship" runs it goes from keel and ribs to plating, then the rhomboid
    // tracks, then the bridge, funnels and bow gun, with welding sparks at the work front.
    const q = bossE && bossE.extra && bossE.extra.q, p = q && q[0] && q[0][0] === "landship" ? q[0][1] / 100 : 0;
    const working = !!q || !!(extra && extra.fl & 64);
    plot(ctx, s, col);
    TEAM = col;
    ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.8); ctx.translate(0, -s);
    const base = s - 14, L = 16, Rr = s - 16;
    shadow3(ctx, 8, base - 92, s - 16, 92, 60);
    // granite slipway with greased rails and timber chocks
    ctx.fillStyle = "#4c4a46"; ctx.fillRect(6, base - 6, s - 12, 14); ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeRect(6.5, base - 5.5, s - 13, 13);
    for (let x = 12; x < s - 8; x += 12) line(ctx, x, base - 6, x, base + 8, "rgba(0,0,0,.25)", 1);
    line(ctx, 6, base - 2, s - 6, base - 2, "#8a8a90", 1.4); line(ctx, 6, base + 4, s - 6, base + 4, "#8a8a90", 1.4);
    for (let x = 24; x < s - 20; x += 18) rrect(ctx, x, base - 9, 8, 6, 1, C.wood, "#2a1a0c", 0.6);
    // back gantry legs and the crane beam
    const gant = (gx) => { for (const dx of [0, 8]) line(ctx, gx + dx, base, gx + dx, base - 92, "#2c2c30", 2.2); for (let y = base; y > base - 92; y -= 10) { line(ctx, gx, y, gx + 8, y - 10, "#3c3c42", 1); line(ctx, gx + 8, y, gx, y - 10, "#3c3c42", 1); } };
    gant(6); gant(s - 14);
    rrect(ctx, 4, base - 96, s - 8, 6, 1, "#33343a", "#0e0e10", 1);
    for (let x = 8; x < s - 8; x += 8) line(ctx, x, base - 96, x + 4, base - 90, "#4a4b52", 0.8);
    const trol = working ? s * 0.5 + Math.sin(t * 0.6) * s * 0.28 : s * 0.3;
    rrect(ctx, trol - 6, base - 94, 12, 7, 1, C.brassDark, "#20160a", 0.8);
    const hookY = base - 62 + (working ? Math.sin(t * 0.9) * 8 : 0);
    line(ctx, trol, base - 87, trol, hookY, "#1a1a1c", 1);
    // ---- the hull at its stage of completion
    const keelY = base - 9;
    rrect(ctx, L + 4, keelY - 3, Rr - L - 8, 4, 1, "#2a2624", "#0c0a08", 0.6);
    const pl = Math.max(0, Math.min(1, (p - 0.12) / 0.45)), tr = Math.max(0, Math.min(1, (p - 0.5) / 0.25)), top = Math.max(0, Math.min(1, (p - 0.72) / 0.22));
    const ribs = Math.min(1, 0.4 + p * 3);
    const hullTop = keelY - 40;
    const outline = (pth) => { pth.moveTo(L + 8, keelY); pth.lineTo(L, keelY - 24); pth.lineTo(L + 14, hullTop); pth.lineTo(Rr - 22, hullTop); pth.lineTo(Rr + 4, keelY - 22); pth.lineTo(Rr - 14, keelY); pth.closePath(); };
    for (let x = L + 6; x < L + 6 + (Rr - L - 10) * ribs; x += 7) {                 // frames, rust-red primer
      line(ctx, x, keelY - 2, x + (x < s / 2 ? -3 : 3), hullTop + 4, "#2a1810", 3);
      line(ctx, x, keelY - 2, x + (x < s / 2 ? -3 : 3), hullTop + 4, "#9a4a2a", 1.6);
    }
    line(ctx, L + 12, hullTop + 2, L + 12 + (Rr - L - 30) * ribs, hullTop + 2, "#2a1810", 3.4);
    line(ctx, L + 12, hullTop + 2, L + 12 + (Rr - L - 30) * ribs, hullTop + 2, "#9a4a2a", 2);
    if (pl > 0) {
      const hp = new Path2D(); outline(hp);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L + (Rr + 6 - L) * pl, s); ctx.clip();
      const steel = mix("#5b5c61", col, 0.14);
      const g = ctx.createLinearGradient(0, hullTop, 0, keelY); g.addColorStop(0, shade(steel, 0.3)); g.addColorStop(1, shade(steel, -0.45));
      ctx.fillStyle = g; ctx.fill(hp); ctx.strokeStyle = "#0e0e10"; ctx.lineWidth = 1.1; ctx.stroke(hp);
      ctx.save(); ctx.clip(hp);
      for (let x = L + 14; x < Rr; x += 14) line(ctx, x, hullTop, x, keelY, "rgba(0,0,0,.3)", 0.9);
      for (let x = L + 10; x < Rr; x += 4) { circle(ctx, x, hullTop + 4, 0.6, "#a0a2a8"); circle(ctx, x, keelY - 4, 0.6, "#a0a2a8"); }
      if (p > 0.9) { ctx.fillStyle = alpha(col, Math.min(1, (p - 0.9) * 10)); ctx.fillRect(L, hullTop + 12, Rr, 5); }
      ctx.restore();
      ctx.restore();
      if (working && pl < 1) {                                                      // welding at the work front
        const wx = L + (Rr + 6 - L) * pl, wy = hullTop + 8 + ((t * 7) % 1) * 26;
        halo(ctx, wx, wy, 9, "180,220,255", 0.6 + 0.4 * Math.sin(t * 40)); circle(ctx, wx, wy, 1.6, "#ffffff");
        for (let k = 0; k < 4; k++) { const f = (t * 3 + k * 0.25) % 1; circle(ctx, wx + f * 10 * (k % 2 ? 1 : -1), wy + f * f * 18, 0.9, `rgba(255,210,120,${1 - f})`); }
      }
    }
    if (tr > 0) {                                                                   // the rhomboid track run round the hull side
      const tp = new Path2D(); outline(tp);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L - 2 + (Rr + 8 - L) * tr, s); ctx.clip();
      ctx.strokeStyle = "#1c1b1e"; ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.stroke(tp);
      ctx.setLineDash([2, 3]); ctx.lineDashOffset = working ? -t * 4 : 0; ctx.strokeStyle = "#55545a"; ctx.lineWidth = 5; ctx.stroke(tp); ctx.setLineDash([]);
      for (let x = L + 16; x < Rr - 14; x += 11) circle(ctx, x, keelY - 5, 3, "#2a2a2e", "#0a0a0c", 0.6);
      ctx.restore();
      if (tr >= 1) { circle(ctx, s / 2 - 4, keelY - 18, 7, mix("#5b5c61", col, 0.14), "#0e0e10", 1); line(ctx, s / 2 - 4, keelY - 18, s / 2 - 4, keelY - 8, "#2a2a2e", 3); }   // a flamer sponson
    }
    if (top > 0) {                                                                  // bridge, funnels and the bow gun rising into place
      const hgt = top;
      ctx.globalAlpha = Math.min(1, top * 2);
      wall3(ctx, s / 2 - 22, hullTop - 14 * hgt, 28, 14 * hgt, "#6a6b70", "#3a3b40", false);
      for (let i = 0; i < 4; i++) rrect(ctx, s / 2 - 19 + i * 6, hullTop - 11 * hgt, 3, 3 * hgt, 0.5, "rgba(255,210,120,.85)");
      for (const fx of [s / 2 - 16, s / 2 - 6]) { cyl3(ctx, fx, hullTop - 14 * hgt, 3.4, 18 * hgt, "#3a2e26", "#1a120c"); if (top >= 1) smoke.push([fx, hullTop - 32, 0.6]); }
      if (p > 0.85) { rrect(ctx, Rr - 10, keelY - 30, 26, 5, 2, "#2c2d32", "#09090a", 0.8); rrect(ctx, Rr + 12, keelY - 31, 5, 7, 1, "#222"); }
      ctx.globalAlpha = 1;
    }
    if (working) {                                                                  // an armour plate swinging on the crane
      rrect(ctx, trol - 9, hookY, 18, 11, 1, "#5d5e63", "#151517", 0.8); circle(ctx, trol, hookY, 1.4, C.brass);
    }
    // front gantry legs, team flags on top
    for (const gx of [6, s - 14]) { line(ctx, gx, base + 2, gx, base - 92, "#3e3e44", 2.6); line(ctx, gx + 8, base + 2, gx + 8, base - 92, "#3e3e44", 2.6); flag3(ctx, gx + 4, base - 96, 12, col, t + gx); }
    // a little donkey-engine shed driving the winches
    wall3(ctx, s - 34, base - 14, 18, 12, BR.brick, BR.brickDk); flat3(ctx, s - 34, base - 18, 18, 5, BR.slate);
    stack3(ctx, smoke, s - 20, base - 16, 12, 2.6);
    ctx.restore();
    TEAM = null;
    for (const pt of smoke) pt[1] = s - (s - pt[1]) * 0.8;
  }

  function bossBuilding(ctx, kind, col, s, t, extra) {
    const smoke = [];
    if (kind === "roost") {
      ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.82); ctx.translate(0, -s);
      roost3(ctx, col, s, t);
      ctx.restore();
    } else slipway3(ctx, col, s, t, extra, smoke);
    bossE = null;
    return smoke;
  }

  function bossIcon(ctx, kind, col, size) {
    ctx.scale(size / (kind === "dragon" ? 150 : 132), size / (kind === "dragon" ? 150 : 132));     // (the dragon art is drawn a quarter over its body)
    ctx.rotate(-Math.PI / 2 + 0.5);
    if (kind === "dragon") { ctx.translate(10, 0); dragon(ctx, col, 0.4, 0, 0); }
    else { ctx.translate(-6, 0); landship(ctx, col, 0.6, 0, 0); }
  }

  function bossCmdIcon(ctx, kind) {
    const c = "#ecd08a";
    const sil = (y, open) => {                                                      // a small dragon silhouette, head up
      ctx.save(); ctx.translate(0, y);
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(sd * 8 * open, -9 * open - 2, sd * 16 * open + sd * 3, -4); ctx.lineTo(sd * 10 * open + sd * 2, 0); ctx.lineTo(sd * 5, 3); ctx.closePath(); ctx.fillStyle = "#8a3a2a"; ctx.fill(); ctx.strokeStyle = "#1a0c08"; ctx.lineWidth = 1; ctx.stroke(); }
      ellipse(ctx, 0, 0, 3.4, 7, "#3d342c", "#0c0806", 1); circle(ctx, 0, -8, 2.6, "#3d342c", "#0c0806", 1); line(ctx, 0, 6, 0, 13, "#3d342c", 2);
      ctx.restore();
    };
    if (kind === "landCmd" || kind === "takeoffCmd") {
      const up = kind === "takeoffCmd";
      ellipse(ctx, 0, 13, 15, 4, "rgba(70,90,45,.9)", "#2a3a1a", 1);
      sil(up ? -3 : 2, up ? 1 : 0.55);
      ctx.beginPath(); const ax = 14; ctx.moveTo(ax, up ? 6 : -12); ctx.lineTo(ax, up ? -12 : 6); ctx.moveTo(ax - 4, up ? -8 : 2); ctx.lineTo(ax, up ? -12 : 6); ctx.lineTo(ax + 4, up ? -8 : 2);
      ctx.strokeStyle = c; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke();
      return true;
    }
    if (kind === "roarCmd") {
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(-4, 0, 8 + k * 5, -0.9, 0.9); ctx.strokeStyle = `rgba(255,${140 + k * 30},80,${0.9 - k * 0.25})`; ctx.lineWidth = 2.2; ctx.stroke(); }
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-14, sd * 7); ctx.lineTo(-4, sd * 5); ctx.lineTo(2, sd * 7.5 * 0.9); ctx.lineTo(-6, sd * 1); ctx.closePath(); ctx.fillStyle = "#4a3c30"; ctx.fill(); ctx.strokeStyle = "#0c0806"; ctx.lineWidth = 1; ctx.stroke(); }
      ellipse(ctx, -5, 0, 6, 2.6, "rgba(255,150,60,.9)"); circle(ctx, -10, -4, 1.3, "#ffcc55"); circle(ctx, -10, 4, 1.3, "#ffcc55");
      return true;
    }
    if (kind === "inferno" || kind === "infernoCmd") {
      // Inferno Sweep: the dragon swooping across, breathing down onto a line of ground it has already set burning
      ellipse(ctx, -2, 14, 17, 3.5, "rgba(60,30,15,.9)");
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(-5, 13); ctx.lineTo(9, 13); ctx.closePath(); ctx.fillStyle = "rgba(255,140,40,.75)"; ctx.fill();   // the breath
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(-1, 12); ctx.lineTo(5, 12); ctx.closePath(); ctx.fillStyle = "rgba(255,235,150,.9)"; ctx.fill();
      for (const [x, h] of [[-16, 6], [-9, 9], [9, 11], [15, 8]]) {
        const y = 14;
        ctx.beginPath(); ctx.moveTo(x - 3.4, y); ctx.quadraticCurveTo(x - 2.6, y - h * 0.6, x, y - h); ctx.quadraticCurveTo(x + 2.6, y - h * 0.6, x + 3.4, y); ctx.closePath();
        ctx.fillStyle = "#ff7a18"; ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 1.5, y); ctx.quadraticCurveTo(x, y - h * 0.7, x + 1.5, y); ctx.closePath(); ctx.fillStyle = "#ffe08a"; ctx.fill();
      }
      ctx.save(); ctx.translate(2, -9); ctx.rotate(Math.PI); ctx.scale(0.85, 0.85); sil(0, 1); ctx.restore();          // seen from above, diving head-first
      return true;
    }
    if (kind === "overdrive" || kind === "overdriveCmd") {
      // Boiler Overdrive: a brass pressure gauge with its needle hard into the red, steam bursting round it
      for (const [x, y, r] of [[-13, -9, 5], [13, -10, 5.5], [-14, 8, 4.5], [14, 9, 5]]) puffI(ctx, x, y, r, "#e6eef0", "#8a9aa0");
      circle(ctx, 0, 1, 12, metal(ctx, -2, -2, 12, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 1.4);
      circle(ctx, 0, 1, 9, "#f1e8cc", "#5a4a2a", 1);
      ctx.beginPath(); ctx.arc(0, 1, 7.5, -0.3, 0.75); ctx.strokeStyle = "#d33"; ctx.lineWidth = 3; ctx.stroke();       // the red zone
      for (let i = 0; i < 7; i++) { const a = Math.PI * 0.8 + i / 6 * Math.PI * 1.4; line(ctx, Math.cos(a) * 6, 1 + Math.sin(a) * 6, Math.cos(a) * 8, 1 + Math.sin(a) * 8, "#333", 0.9); }
      line(ctx, 0, 1, 6.5, 4.5, "#1a1a1a", 1.8); circle(ctx, 0, 1, 1.8, "#222");
      rrect(ctx, -2.5, -15, 5, 5, 1, C.brassDark, "#3d2b0e", 0.8);
      return true;
    }
    if (kind === "sacrificeCmd") {
      halo(ctx, 0, 2, 16, "255,190,90", 0.45);
      ellipse(ctx, 0, 3, 8, 11, org(ctx, -2, 0, 11, "#3a2c40"), "#0c080e", 1);
      line(ctx, -1, 12, -3, -4, "rgba(255,210,120,.9)", 1); line(ctx, 2, 11, 3, -2, "rgba(255,210,120,.7)", 1);
      for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 17, Math.sin(a) * 15); ctx.quadraticCurveTo(Math.cos(a + 0.8) * 12, Math.sin(a + 0.8) * 10, Math.cos(a + 1.2) * 8, Math.sin(a + 1.2) * 7); ctx.strokeStyle = k % 2 ? "#b8ff9a" : "#d8a8ff"; ctx.lineWidth = 2; ctx.stroke(); circle(ctx, Math.cos(a) * 17, Math.sin(a) * 15, 2, "#f0ffe0"); }
      return true;
    }
    return false;
  }

  // ---------- co-op mission kinds (the Nightrail Syndicate): the armoured train, its wagons, the courier airship and
  // the outposts' blockhouse. Units are top views pointing along +x like every other; coopArt[kind] is tried first
  // by unit() and coopBuilding[kind] by building(). The cars are drawn a little longer than their bodies so a
  // train reads as one coupled thing.
  function railGear(ctx, x0, x1, hw, t, moving, wheels) {
    // the running gear either side of a car: frame, wheel tops, and (wheels: driving wheels) a coupling rod at work
    for (const side of [-1, 1]) {
      rrect(ctx, x0, side * hw - 4, x1 - x0, 8, 2, "#1c1c20", "#070708", 1);
      for (const wx of wheels) rrect(ctx, wx - 5.5, side * hw - 3, 11, 6, 2, "#3a3b42", "#0c0c0e", 0.8);
      if (moving) for (const wx of wheels) line(ctx, wx - 4 + ((t * 40 + wx) % 8), side * hw - 3, wx - 4 + ((t * 40 + wx) % 8), side * hw + 3, "rgba(160,162,170,.5)", 1, "butt");
    }
    // buffers and coupling at both ends
    for (const ex of [x0 - 3, x1]) { rrect(ctx, ex, -2, 3, 4, 1, "#141416"); for (const sy of [-9, 9]) rrect(ctx, ex, sy - 1.8, 3, 3.6, 1, "#2e2f34", "#070708", 0.6); }
  }
  function engine(ctx, col, t, fl, anim, trel) {
    const moving = fl & 1;
    railGear(ctx, -36, 30, 13, t, moving, [-25, -11, 3]);
    for (const side of [-1, 1]) {
      const rod = moving ? Math.sin(t * 9) * 3.5 : 0;
      line(ctx, -25 + rod, side * 16.2, 3 + rod, side * 16.2, C.ironLight, 1.8);
      line(ctx, 3 + rod, side * 16.2, 16, side * 14, "#6c6e76", 1.6);
      rrect(ctx, 14, side * 13 - 3.6, 13, 7.2, 1.8, "#2a2b30", "#0c0c0e", 0.8);                   // cylinder
      const k = (t * 1.5 + (side > 0 ? 0.5 : 0)) % 1;
      if (moving && k < 0.45) circle(ctx, 29 + k * 6, side * (16 + k * 14), 2 + k * 9, `rgba(236,236,240,${0.5 * (1 - k / 0.45)})`);   // steam at each stroke
    }
    // the plough: an armoured wedge with the Syndicate's colour on its edges
    ctx.beginPath(); ctx.moveTo(29, -14); ctx.lineTo(42, -3.5); ctx.lineTo(42, 3.5); ctx.lineTo(29, 14); ctx.closePath();
    ctx.fillStyle = metal(ctx, 33, -5, 15, C.iron, C.ironLight, C.ironDark); ctx.fill(); ctx.strokeStyle = "#0b0b0c"; ctx.lineWidth = 1; ctx.stroke();
    for (const y of [-9, -4.5, 0, 4.5, 9]) line(ctx, 30.5, y, 41, y * 0.32, "rgba(0,0,0,.45)", 0.9);
    line(ctx, 29.5, -13, 41.5, -3.4, col, 1.6); line(ctx, 29.5, 13, 41.5, 3.4, col, 1.6);
    // footplate, then the boiler: a dark barrel with brass bands
    rrect(ctx, -37, -11, 68, 22, 3, "#232428", "#0b0b0c", 1);
    const bg = ctx.createLinearGradient(0, -9, 0, 9);
    bg.addColorStop(0, "#7b7d86"); bg.addColorStop(0.32, "#4d4e56"); bg.addColorStop(1, "#1b1c20");
    rrect(ctx, -13, -9, 43, 18, 8, bg, "#0b0b0c", 1);
    for (const x of [-5, 5, 15]) { line(ctx, x, -8.6, x, 8.6, C.brass, 2, "butt"); line(ctx, x + 1.3, -8.6, x + 1.3, 8.6, "rgba(0,0,0,.4)", 0.8, "butt"); }
    line(ctx, -10, -5.6, 26, -5.6, "rgba(255,255,255,.24)", 1.4);
    // aether feed pipes along the barrel, glowing faintly
    const gl = 0.55 + 0.25 * Math.sin(t * 3);
    line(ctx, -12, 6.2, 22, 6.2, `rgba(95,243,224,${gl})`, 1.3); line(ctx, -12, 6.2, 22, 6.2, "rgba(255,255,255,.25)", 0.5);
    // smokebox door and headlamp (a night train: the lamp throws a short beam)
    circle(ctx, 27.5, 0, 7.6, metal(ctx, 26, -2, 8, "#3b3c42", "#80828a", "#17181b"), "#0b0b0c", 1);
    line(ctx, 23, 0, 32, 0, "rgba(0,0,0,.5)", 1); circle(ctx, 27.5, 0, 2, C.brass, C.brassDark, 0.6);
    const beam = ctx.createLinearGradient(36, 0, 74, 0);
    beam.addColorStop(0, "rgba(255,240,190,.34)"); beam.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(36, -2); ctx.lineTo(74, -15); ctx.lineTo(74, 15); ctx.lineTo(36, 2); ctx.closePath(); ctx.fill();
    circle(ctx, 36, 0, 2.6, "#fff2c0", C.brassDark, 0.8);
    // chimney, steam dome, safety valves
    circle(ctx, 20, 0, 5, "#17171a", "#050506", 1); circle(ctx, 20, 0, 3, "#050505");
    circle(ctx, 9, 0, 4.4, metal(ctx, 8, -1.5, 4.4, C.brass, C.brassLight, C.brassDark), "#3b2a0b", 0.9);
    circle(ctx, 0, -3, 1.5, C.brassLight); circle(ctx, 0, 3, 1.5, C.brassLight);
    // the armoured cab, in the owner's colour, with its vision slits and roof hatch
    rrect(ctx, -37, -13.5, 25, 27, 3, metal(ctx, -27, -6, 24, mix(C.iron, col, 0.42), mix(C.ironLight, col, 0.3), C.ironDark), "#0b0b0c", 1.2);
    line(ctx, -35, -10.4, -14, -10.4, col, 3, "butt"); line(ctx, -35, 10.4, -14, 10.4, col, 3, "butt");
    rivets(ctx, [-34, -27, -20, -14].flatMap((x) => [[x, -7.2], [x, 7.2]]), "#a9abb2");
    for (const sy of [-5, 5]) rrect(ctx, -14.5, sy - 1.8, 2.2, 3.6, 0.6, "#060607");
    // the cab's gatling cupola (turns on its own: trel)
    ctx.save(); ctx.translate(-25, 0); ctx.rotate(trel || 0);
    const rc = shotAge < 0.12 ? -1.5 * (1 - shotAge / 0.12) : 0;
    for (const by of [-1.7, 0, 1.7]) line(ctx, 3, by, 14 + rc, by, "#1b1b1e", 1.3, "butt");
    rrect(ctx, 11 + rc, -2.8, 2, 5.6, 0.8, "#2c2d32");
    muzzle(ctx, 15 + rc, 0, 1.7);
    circle(ctx, 0, 0, 6.2, metal(ctx, -1, -2, 6.2, C.brass, C.brassLight, C.brassDark), "#3b2a0b", 1);
    circle(ctx, 0, 0, 2.2, col, "rgba(0,0,0,.5)", 0.6);
    ctx.restore();
    // smoke rolling back over the cab
    if (moving) for (let i = 0; i < 4; i++) {
      const k = (anim * 1.6 + i / 4) % 1;
      circle(ctx, 20 - k * 44, Math.sin((anim + i) * 2.3) * 3 * k, 4 + k * 9, `rgba(54,52,56,${0.5 * (1 - k)})`);
    }
  }
  function wagon(ctx, col, t, fl, anim) {
    const moving = fl & 1;
    railGear(ctx, -34, 34, 12.5, t, moving, [-24, -13, 13, 24]);
    rrect(ctx, -35, -10.5, 70, 21, 2.5, "#2a2622", "#0b0b0c", 1);                                     // the flat bed
    // the tank: a long riveted barrel strapped to the bed, sight glasses showing the aether inside
    const tg = ctx.createLinearGradient(0, -9, 0, 9);
    tg.addColorStop(0, "#8b8d96"); tg.addColorStop(0.3, mix("#55565c", col, 0.22)); tg.addColorStop(1, "#1d1e22");
    rrect(ctx, -31, -9, 62, 18, 9, tg, "#0b0b0c", 1);
    line(ctx, -26, -5.6, 26, -5.6, "rgba(255,255,255,.26)", 1.4);
    for (const x of [-20, 0, 20]) { line(ctx, x, -9, x, 9, "#1a1a1d", 3, "butt"); line(ctx, x - 0.6, -9, x - 0.6, 9, C.brassDark, 1, "butt"); }
    rrect(ctx, -31, -1.6, 62, 3.2, 1, col, "rgba(0,0,0,.45)", 0.6);                                   // the owner's band
    const gl = 0.6 + 0.4 * Math.sin(t * 2.4 + 1);
    for (const x of [-10, 10]) {
      circle(ctx, x, 0, 6.4, `rgba(95,243,224,${0.16 * gl})`);
      circle(ctx, x, 0, 3.6, "#0c2a28", C.brass, 1.2); circle(ctx, x, 0, 2.5, `rgba(95,243,224,${0.55 + 0.4 * gl})`); circle(ctx, x - 0.8, -0.8, 0.8, "rgba(255,255,255,.8)");
    }
    for (const x of [-25, 25]) { circle(ctx, x, 0, 3, metal(ctx, x - 1, -1, 3, C.brass, C.brassLight, C.brassDark), "#3b2a0b", 0.8); line(ctx, x - 2, 0, x + 2, 0, "rgba(0,0,0,.5)", 0.8); }   // filler hatches
  }
  function gunwagon(ctx, col, t, fl, anim, trel) {
    const moving = fl & 1;
    railGear(ctx, -34, 34, 13, t, moving, [-24, -13, 13, 24]);
    // an armoured box with sloped ends and a raised fighting deck
    ctx.beginPath(); ctx.moveTo(-35, -8); ctx.lineTo(-29, -13.5); ctx.lineTo(29, -13.5); ctx.lineTo(35, -8); ctx.lineTo(35, 8); ctx.lineTo(29, 13.5); ctx.lineTo(-29, 13.5); ctx.lineTo(-35, 8); ctx.closePath();
    ctx.fillStyle = metal(ctx, -6, -6, 40, mix(C.iron, col, 0.3), C.ironLight, C.ironDark); ctx.fill(); ctx.strokeStyle = "#0b0b0c"; ctx.lineWidth = 1.2; ctx.stroke();
    line(ctx, -29, -10.6, 29, -10.6, col, 3, "butt"); line(ctx, -29, 10.6, 29, 10.6, col, 3, "butt");
    for (const x of [-18, 18]) line(ctx, x, -13, x, 13, "rgba(0,0,0,.4)", 1, "butt");
    rivets(ctx, [-30, -24, -12, -6, 6, 12, 24, 30].flatMap((x) => [[x, -7.4], [x, 7.4]]), "#a9abb2");
    for (const [x, y] of [[-33, -4], [-33, 4], [33, -4], [33, 4]]) rrect(ctx, x - 1, y - 1.6, 2, 3.2, 0.5, "#060607");   // firing slits
    // the flak mount aft: twin barrels cocked skyward
    circle(ctx, -22, 0, 5, metal(ctx, -23, -1, 5, C.brass, C.brassLight, C.brassDark), "#3b2a0b", 0.9);
    line(ctx, -22, -1.4, -30, -5.4, "#1b1b1e", 1.5); line(ctx, -22, 1.4, -30, -2.6, "#1b1b1e", 1.5);
    circle(ctx, -22, 0, 1.8, col);
    // the turret and its cannon (trel: turned on its own), recoiling as it fires
    ctx.save(); ctx.translate(6, 0); ctx.rotate(trel || 0);
    const rc = shotAge < 0.5 ? -4.5 * (1 - shotAge / 0.5) * Math.min(1, shotAge / 0.03 + 0.3) : 0;
    rrect(ctx, 5 + rc, -2.5, 25, 5, 2, "#2a2b30", "#0b0b0c", 0.8);
    rrect(ctx, 26 + rc, -3.3, 5.5, 6.6, 1.5, C.brassDark);
    ctx.beginPath(); ctx.moveTo(-9, -7); ctx.lineTo(4, -9); ctx.lineTo(9, -4.5); ctx.lineTo(9, 4.5); ctx.lineTo(4, 9); ctx.lineTo(-9, 7); ctx.closePath();
    ctx.fillStyle = metal(ctx, -2, -3, 11, "#4d4e56", C.ironLight, "#1e1f23"); ctx.fill(); ctx.strokeStyle = "#0b0b0c"; ctx.lineWidth = 1; ctx.stroke();
    circle(ctx, -2, 0, 3.4, null, "rgba(0,0,0,.4)", 1); circle(ctx, -2, 0, 1.6, col);
    muzzle(ctx, 32 + rc, 0, 2.5);
    ctx.restore();
  }
  function courier(ctx, col, t, fl) {
    // a fast packet: a slim pale envelope, long tail fins, twin pusher screws, and a gondola with the strongbox aboard
    fins(ctx, -25, col);
    envelope(ctx, 31, 11.5, "#d8cfb8", "#8a8068", col, [-13, 11]);
    ctx.strokeStyle = "rgba(60,45,25,.3)"; ctx.lineWidth = 0.7;
    for (const k of [0.45, 0.8]) { ctx.beginPath(); ctx.ellipse(0, 0, 29, 11 * k, 0, 0, TAU); ctx.stroke(); }
    propeller(ctx, -29, -7.5, 5.5, t * 1.4, 3); propeller(ctx, -29, 7.5, 5.5, t * 1.4 + 0.3, 3);
    rrect(ctx, -9, -3.6, 20, 7.2, 2.5, "#4a3320", "#1d1208", 0.8);
    for (const x of [-5, 0, 5]) rrect(ctx, x - 1.2, -2.4, 2.4, 1.6, 0.4, "rgba(255,214,130,.85)");       // lit cabin lights
    const gl = 0.6 + 0.4 * Math.sin(t * 4);
    circle(ctx, 7, 0, 5, `rgba(255,214,90,${0.22 * gl})`); rrect(ctx, 5, -2, 4, 4, 0.8, "#ffd76a", "#6a4a10", 0.8); line(ctx, 5, 0, 9, 0, "#6a4a10", 0.8);   // the strongbox
    circle(ctx, 30, 0, 1.6, "#fff2c0");                                                              // bow lantern
    // a long pennant streaming from the tail
    ctx.beginPath(); ctx.moveTo(-31, 0);
    for (let i = 1; i <= 6; i++) ctx.lineTo(-31 - i * 3.2, Math.sin(t * 7 + i * 0.9) * 1.6 * (i / 6) - 1.4);
    for (let i = 6; i >= 1; i--) ctx.lineTo(-31 - i * 3.2, Math.sin(t * 7 + i * 0.9) * 1.6 * (i / 6) + 1.4);
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  }
  // (the rail cars are drawn a quarter larger than the figures above: a train should loom over a Steam Walker)
  const railBig = (f) => (ctx, col, t, fl, anim, trel) => { ctx.save(); ctx.scale(1.25, 1.25); f(ctx, col, t, fl, anim, trel); ctx.restore(); };
  const coopArt = { engine: railBig(engine), wagon: railBig(wagon), gunwagon: railBig(gunwagon), courier };
  // Syndicate Blockhouse (3x3): a low casemate of poured stone and iron plate, sandbags along the roof, a cannon
  // cupola that turns to extra.face, and a lookout lamp sweeping the ground (it spots hidden units)
  function blockhouse(ctx, col, s, t, extra) {
    const c = s / 2, f = extra.face || 0, sf = Math.sin(f);
    plot(ctx, s, col);
    ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.8); ctx.translate(0, -s);
    const x = 9, w = s - 18, top = 26, front = 58, h = 28, by = front + h;
    shadow3(ctx, x, top, w, front - top, 40);
    // battered foot and the front wall with its gun loops and iron door
    ctx.fillStyle = "#4a4743"; ctx.beginPath(); ctx.moveTo(x - 4, by + 1); ctx.lineTo(x + w + 4, by + 1); ctx.lineTo(x + w, by - 8); ctx.lineTo(x, by - 8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1; ctx.stroke();
    wall3(ctx, x, front, w, h - 8, "#7c7873", "#45423e", false);
    for (let yy = front + 6; yy < front + h - 8; yy += 7) line(ctx, x + 1, yy, x + w - 1, yy, "rgba(0,0,0,.2)", 1, "butt");       // the pour lines
    rrect(ctx, x, front + 1.5, w, 4, 0, col, "rgba(0,0,0,.45)", 0.6);
    for (const ex of [x + 10, x + 26, x + w - 34, x + w - 18]) { rrect(ctx, ex, front + 9, 8, 4, 1, "#0d0c0b"); line(ctx, ex + 1, front + 13.6, ex + 7, front + 13.6, "rgba(255,255,255,.12)", 0.8); }
    rrect(ctx, c - 6, front + 7, 12, 14, 1, "#2e2d2f", "#0c0c0d", 1); rivets(ctx, [[c - 4, front + 9], [c + 4, front + 9], [c - 4, front + 18], [c + 4, front + 18]], C.ironLight);
    // the roof slab, an iron plate at its middle, sandbags round the edge
    rrect(ctx, x - 2, top, w + 4, front - top, 2, "#66625d", "rgba(0,0,0,.65)", 1);
    rrect(ctx, x + 12, top + 5, w - 24, front - top - 10, 2, metal(ctx, c, top + 10, 34, "#4b4c52", "#74767e", "#26272b"), "rgba(0,0,0,.6)", 0.8);
    for (let bx = x; bx < x + w - 2; bx += 8) { ellipse(ctx, bx + 4, top + 2, 4.4, 2.6, "#9a8a66", "#4a3f28", 0.7); ellipse(ctx, bx + 4, front - 1.5, 4.4, 2.6, "#a8976f", "#4a3f28", 0.7); }
    for (let yy = top + 7; yy < front - 5; yy += 6) { ellipse(ctx, x + 1.5, yy, 3, 3.4, "#9a8a66", "#4a3f28", 0.7); ellipse(ctx, x + w - 1.5, yy, 3, 3.4, "#a8976f", "#4a3f28", 0.7); }
    // the lookout lamp on its mast, beam sweeping
    const lx = x + w - 13, ly = top + 9, la = t * 0.9;
    const bm = ctx.createRadialGradient(lx, ly - 16, 2, lx, ly - 16, 46);
    bm.addColorStop(0, "rgba(255,244,200,.3)"); bm.addColorStop(1, "rgba(255,244,200,0)");
    ctx.fillStyle = bm; ctx.beginPath(); ctx.moveTo(lx, ly - 16); ctx.arc(lx, ly - 16, 46, la - 0.28, la + 0.28); ctx.closePath(); ctx.fill();
    line(ctx, lx, ly, lx, ly - 15, "#2a2420", 2); circle(ctx, lx, ly - 16, 3.4, "#fff2c0", C.brassDark, 1);
    flag3(ctx, x + 6, top + 6, 18, col, t);
    // the cupola and its gun (the Cannon Tower's mount, heavier and lower)
    const cx = c - 4, cy = top + 17, dr = 13, rc = shotAge < 0.5 ? -6 * (1 - shotAge / 0.5) : 0;
    const P = turretP(cx, cy - 4, f);
    const gun = () => {
      rbox(ctx, P, f, 8, 13, -5, 5, -3.5, 3.5, "#34363c");
      rbar(ctx, P, 11 + rc, 31 + rc, 0, 0, 3, "#585a62", "#0d0d0f");
      rbox(ctx, P, f, 30 + rc, 35 + rc, -3.6, 3.6, -3.3, 3.3, "#2a2b2f");
      const m = P(35.2 + rc, 0, 0); circle(ctx, m[0], m[1], 1.9, "#050505");
    };
    if (sf < 0) gun();
    ellipse(ctx, cx, cy + 2, dr + 2, (dr + 2) * 0.42, "#232428");
    const dg = ctx.createRadialGradient(cx - 4, cy - 8, 1, cx, cy - 2, dr + 2);
    dg.addColorStop(0, mix(C.ironLight, col, 0.25)); dg.addColorStop(0.55, mix(C.iron, col, 0.3)); dg.addColorStop(1, C.ironDark);
    ctx.fillStyle = dg; ctx.beginPath(); ctx.ellipse(cx, cy, dr, dr * 0.42, 0, 0, Math.PI); ctx.ellipse(cx, cy, dr, dr * 0.8, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#0d0d0f"; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(cx, cy, dr, dr * 0.42, 0, 0.05, Math.PI - 0.05); ctx.stroke();
    rivets(ctx, Array.from({ length: 7 }, (_, i) => { const a = 0.25 + i * 0.44; return [cx + Math.cos(a) * dr * 0.9, cy - 2.4 + Math.sin(a) * dr * 0.38]; }), C.ironLight);
    if (sf >= 0) gun();
    if (shotAge < 0.18) { const k = 1 - shotAge / 0.18, m = P(40, 0, 0); circle(ctx, m[0], m[1], 11 * k + 3, `rgba(255,170,70,${0.5 * k})`); circle(ctx, m[0], m[1], 5 * k + 2, `rgba(255,240,170,${k})`); }
    if (shotAge < 1.2) { const k = shotAge / 1.2, m = P(37 + k * 6, 0, k * 10); circle(ctx, m[0], m[1], 4 + k * 8, `rgba(200,195,185,${0.45 * (1 - k)})`); }
    ctx.restore();
    return [];
  }
  const coopBuilding = { blockhouse };

  // ---------- the Siege of Bellwether's kinds (the Cinder Combine): the Colossus, its haulers, and the mission's
  // buildings (the gantry it is built in, the errands' structures, Bellwether Keep).
  // Cinder Colossus, seen from above facing +x: a hexapod walking fortress. Six jointed legs (a tripod gait: three
  // feet planted while the other three swing), an octagonal armoured citadel with ember-lit seams, a furnace prow with
  // two glowing ports, the Great Bombard (a squat mortar on a turntable, turning on its own: trel, recoiling when it
  // fires), an autocannon sponson on each flank and a quad flak mount aft (boss guns 0-2), twin stacks, and the owner's
  // banners. It is drawn at its true size: about five tiles across.
  function colossus(ctx, col, t, fl, anim, trel) {
    const moving = fl & 1, ph = moving ? anim * 1.6 : 0;
    const iron = mix("#4b4a4f", col, 0.12), ironDk = shade(iron, -0.55), ember = (k) => `rgba(255,${120 + 60 * k | 0},40,${0.55 + 0.35 * k})`;
    const glow = 0.6 + 0.4 * Math.sin(t * 2.3), a0 = bossAge(0);
    // legs: [hip x, side]; legs 0, 3, 4 swing together, then 1, 2, 5
    const LEGS = [[44, -1], [0, -1], [-44, -1], [44, 1], [0, 1], [-44, 1]];
    LEGS.forEach(([hx, sd], i) => {
      const grp = i === 0 || i === 2 || i === 4 ? 0 : 1;
      const p = moving ? Math.sin(ph * TAU + grp * Math.PI) : 0, lift = moving ? Math.max(0, Math.cos(ph * TAU + grp * Math.PI)) : 0;
      const fx = hx * 1.25 + p * 18, fy = sd * (96 - lift * 8);
      const kx = (hx + fx) / 2 + hx * 0.15, ky = sd * (70 + lift * 5);
      // shadow of the foot, then thigh and shin as armoured struts with a piston between them
      ellipse(ctx, fx + 3 + lift * 4, fy + 4 + lift * 4, 13, 9, `rgba(0,0,0,${0.3 - lift * 0.12})`);
      line(ctx, hx, sd * 34, kx, ky, "#121114", 13, "round"); line(ctx, hx, sd * 34, kx, ky, metal(ctx, kx, ky, 20, iron, shade(iron, 0.35), ironDk), 9, "round");
      line(ctx, (hx + kx) / 2, sd * 40, (kx + fx) / 2, (ky + fy) / 2, "#2b2a2e", 3);       // the piston
      line(ctx, kx, ky, fx, fy, "#121114", 11, "round"); line(ctx, kx, ky, fx, fy, shade(iron, 0.1), 7, "round");
      circle(ctx, kx, ky, 7.5, metal(ctx, kx - 2, ky - 2, 8, C.brass, C.brassLight, C.brassDark), "#2b1d08", 1);            // knee
      circle(ctx, kx, ky, 2.6, col);
      // the foot: a broad splayed pad (smaller while lifted), three toes pointing outward
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.atan2(fy - ky, fx - kx)); const fs = 1 - lift * 0.15;
      for (const ta of [-0.7, 0, 0.7]) { ctx.save(); ctx.rotate(ta); rrect(ctx, 2 * fs, -3 * fs, 12 * fs, 6 * fs, 2.5, "#2a292d", "#080809", 1); ctx.restore(); }
      ellipse(ctx, 0, 0, 10 * fs, 8.5 * fs, metal(ctx, -3, -3, 10, "#3d3c40", "#6e6d72", "#151417"), "#080809", 1.2);
      circle(ctx, 0, 0, 4 * fs, null, C.brassDark, 1.4);
      ctx.restore();
    });
    // the hull: an octagon of plate with dark seams glowing where the furnaces are close
    const hull = new Path2D();
    hull.moveTo(-70, -26); hull.lineTo(-50, -42); hull.lineTo(46, -42); hull.lineTo(70, -24); hull.lineTo(70, 24); hull.lineTo(46, 42); hull.lineTo(-50, 42); hull.lineTo(-70, 26); hull.closePath();
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.save(); ctx.translate(3, 4); ctx.fill(hull); ctx.restore();
    ctx.fillStyle = metal(ctx, -20, -16, 90, iron, shade(iron, 0.38), ironDk); ctx.fill(hull);
    ctx.save(); ctx.clip(hull);
    for (const x of [-46, -22, 22, 46]) { line(ctx, x, -44, x, 44, "rgba(0,0,0,.45)", 2); line(ctx, x + 1.5, -44, x + 1.5, 44, ember(glow * 0.5), 0.9); }
    for (const y of [-30, 30]) line(ctx, -72, y, 72, y, "rgba(0,0,0,.4)", 1.6);
    ctx.fillStyle = col; ctx.fillRect(-60, -42, 8, 84); ctx.fillRect(30, -42, 6, 84);          // the owner's bands
    ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(-72, -42, 144, 10);
    ctx.restore();
    ctx.strokeStyle = "#09090a"; ctx.lineWidth = 1.6; ctx.stroke(hull);
    rivets(ctx, [-62, -52, -40, -28, -16, -4, 8, 20, 32, 44, 56].flatMap((x) => [[x, -37], [x, 37]]), "#9d9ca2");
    // the prow: an armoured furnace face with two glowing ports and a ram
    ctx.beginPath(); ctx.moveTo(56, -30); ctx.lineTo(82, -12); ctx.lineTo(90, 0); ctx.lineTo(82, 12); ctx.lineTo(56, 30); ctx.closePath();
    ctx.fillStyle = metal(ctx, 70, -8, 22, shade(iron, 0.1), shade(iron, 0.45), ironDk); ctx.fill(); ctx.strokeStyle = "#09090a"; ctx.lineWidth = 1.3; ctx.stroke();
    for (const y of [-20, -10, 0, 10, 20]) line(ctx, 60, y, 86, y * 0.3, "rgba(0,0,0,.35)", 1);
    for (const sy of [-1, 1]) {
      circle(ctx, 76, sy * 9, 7, `rgba(255,140,40,${0.18 * glow})`);
      rrect(ctx, 71, sy * 9 - 2.6, 10, 5.2, 2, ember(glow), "#1a0a02", 1);
    }
    line(ctx, 84, 0, 98, 0, "#151416", 6, "round"); line(ctx, 84, 0, 98, 0, "#5e5d62", 3, "round");
    // the furnace vents (guns 3, 4) belch fire forward to either side of the ram when anything comes close
    for (const i of [3, 4]) {
      const sd = i === 3 ? -1 : 1, age = bossAge(i + 1), k = age < 0.42 ? 1 - age / 0.42 : 0, ang = bossTurret(i, sd * 0.45);
      rrect(ctx, 66, sd * 9.6 - 3, 9, 6, 2, "#151416");
      if (k > 0) flameJet(ctx, 74, sd * 9.6, ang, 96, 34, k, t + i);
    }
    // stacks and the furnace grate aft of the turret
    rrect(ctx, -58, -14, 18, 28, 3, "#1c1b1e", "#050505", 1);
    for (let k = 0; k < 4; k++) line(ctx, -55 + k * 4, -11, -55 + k * 4, 11, ember(0.5 + 0.5 * Math.sin(t * 5 + k)), 1.6, "butt");
    for (const sy of [-24, 24]) { circle(ctx, -34, sy, 8.5, "#232125", "#050505", 1.2); circle(ctx, -34, sy, 5.6, "#0a0909"); circle(ctx, -34, sy, 8.5, null, C.brassDark, 1); circle(ctx, -34, sy, 3.5, `rgba(255,110,30,${0.25 * glow})`); }
    // the flak mount aft (gun 2): four short barrels on a brass ring
    { const ang = bossTurret(2, Math.PI), age = bossAge(3), kick = age < 0.15 ? -2 * (1 - age / 0.15) : 0;
      circle(ctx, -48, 0, 9, metal(ctx, -50, -2, 9, C.brass, C.brassLight, C.brassDark), "#2b1d08", 1.2);
      ctx.save(); ctx.translate(-48, 0); ctx.rotate(ang);
      for (const by of [-4.5, -1.5, 1.5, 4.5]) rrect(ctx, 4 + kick, by - 1, 15, 2, 0.6, "#1c1b1e", "#000", 0.5);
      if (age < 0.08) for (const by of [-3, 3]) circle(ctx, 20, by, 3, "rgba(255,220,120,.8)");
      ctx.restore(); circle(ctx, -48, 0, 3, col); }
    // the sponsons (guns 0, 1): a drum on each flank with twin autocannon
    for (const i of [0, 1]) {
      const sd = i ? 1 : -1, mx = 11, my = sd * 37, ang = bossTurret(i, sd * Math.PI / 2), age = bossAge(i + 1), kick = age < 0.3 ? -4 * (1 - age / 0.3) : 0;
      circle(ctx, mx, my, 11, metal(ctx, mx - 3, my - 3, 11, shade(iron, 0.15), shade(iron, 0.5), ironDk), "#09090a", 1.2);
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      for (const by of [-3, 3]) { rrect(ctx, 5 + kick, by - 1.6, 20, 3.2, 1, "#232226", "#000", 0.6); rrect(ctx, 22 + kick, by - 2.2, 4, 4.4, 0.8, C.brassDark); }
      if (age < 0.1) { circle(ctx, 29, -3, 4, "rgba(255,200,90,.85)"); circle(ctx, 29, 3, 4, "rgba(255,200,90,.85)"); }
      rrect(ctx, -6, -6, 11, 12, 2, shade(iron, 0.25), "#09090a", 0.8);
      ctx.restore();
    }
    // the Great Bombard: a turntable, a short fat mortar with hoops and a bell mouth (main gun: trel), recoil on firing
    circle(ctx, 8, 0, 27, "rgba(0,0,0,.3)");
    circle(ctx, 6, 0, 26, metal(ctx, 0, -8, 26, shade(iron, 0.2), shade(iron, 0.55), ironDk), "#060607", 1.5);
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; circle(ctx, 6 + Math.cos(a) * 22.5, Math.sin(a) * 22.5, 1.3, "#a9a8ae"); }
    ctx.save(); ctx.translate(6, 0); ctx.rotate(trel || 0);
    const rc = a0 < 0.7 ? -10 * (1 - a0 / 0.7) * Math.min(1, a0 / 0.04 + 0.3) : 0;
    rrect(ctx, -16, -15, 26, 30, 5, metal(ctx, -6, -8, 18, "#3a393d", "#706f75", "#151417"), "#060607", 1.2);          // the cradle
    ctx.save(); ctx.translate(rc, 0);
    const bg = ctx.createLinearGradient(0, -13, 0, 13); bg.addColorStop(0, "#77767c"); bg.addColorStop(0.35, "#48474c"); bg.addColorStop(1, "#151417");
    rrect(ctx, -4, -12, 40, 24, 10, bg, "#060607", 1.3);
    for (const x of [6, 16, 26]) { line(ctx, x, -12, x, 12, "#1a191c", 3.4, "butt"); line(ctx, x - 0.8, -12, x - 0.8, 12, C.brassDark, 1.1, "butt"); }
    circle(ctx, 38, 0, 15, metal(ctx, 36, -5, 15, "#4a494e", "#8a898f", "#18171a"), "#060607", 1.3);                     // the bell mouth
    circle(ctx, 38, 0, 10.5, "#0b0a0a"); circle(ctx, 38, 0, 10.5, null, "rgba(255,120,40,.35)", 1.5);
    if (a0 < 0.22) { const k = 1 - a0 / 0.22; circle(ctx, 40, 0, 26 * k + 8, `rgba(255,170,60,${0.55 * k})`); circle(ctx, 40, 0, 12 * k + 4, `rgba(255,240,180,${k})`); }
    ctx.restore();
    circle(ctx, -6, 0, 5, col, "#000", 0.8);
    ctx.restore();
    if (a0 < 1.6) for (let k = 0; k < 3; k++) { const a = a0 / 1.6; circle(ctx, 6 + Math.cos(trel || 0) * (44 + a * 30) + k * 6, Math.sin(trel || 0) * (44 + a * 30) - a * 10 + (k - 1) * 7, 6 + a * 14, `rgba(90,84,80,${0.4 * (1 - a)})`); }
    // banners on poles at the hull's corners
    for (const [x, y] of [[-62, -34], [-62, 34]]) {
      line(ctx, x, y, x - 4, y, "#1a191c", 2);
      ctx.beginPath(); ctx.moveTo(x - 3, y - 4);
      for (let i = 0; i <= 6; i++) ctx.lineTo(x - 3 - i * 3.4, y - 4 + Math.sin(t * 5 + i * 0.8 + y) * 1.6);
      for (let i = 6; i >= 0; i--) ctx.lineTo(x - 3 - i * 3.4, y + 4 + Math.sin(t * 5 + i * 0.8 + y) * 1.6);
      ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 0.8; ctx.stroke();
    }
    // smoke from the stacks
    for (let i = 0; i < 5; i++) {
      const k = ((anim || t) * 0.9 + i / 5) % 1;
      for (const sy of [-24, 24]) circle(ctx, -34 - k * 46, sy + Math.sin((t + i) * 1.7) * 4 * k, 5 + k * 13, `rgba(48,44,46,${0.45 * (1 - k)})`);
    }
    bossE = null;
  }
  // Cinder Hauler: a tracked steam tractor with its cargo bed (armour plate and crates under a tarpaulin in the owner's
  // colour), seen from above facing +x
  function hauler(ctx, col, t, fl, anim) {
    const moving = fl & 1, off = moving ? (anim * 30) % 6 : 0;
    for (const sd of [-1, 1]) {
      rrect(ctx, -42, sd > 0 ? 13 : -24, 82, 11, 5, "#1b1a1c", "#060606", 1);
      ctx.save(); ctx.beginPath(); ctx.rect(-42, sd > 0 ? 13 : -24, 82, 11); ctx.clip();
      for (let x = -46 + off; x < 42; x += 6) line(ctx, x, sd > 0 ? 14 : -23, x, sd > 0 ? 23 : -14, "#47464b", 2, "butt");
      ctx.restore();
    }
    rrect(ctx, -40, -15, 78, 30, 3, "#2a2826", "#080808", 1);                                    // chassis
    // the cab and boiler in front
    rrect(ctx, 14, -14, 26, 28, 4, metal(ctx, 22, -6, 18, mix("#55545a", col, 0.2), "#8c8b91", "#1d1c20"), "#080808", 1.2);
    circle(ctx, 30, 0, 7, "#1a191c", "#050505", 1); circle(ctx, 30, 0, 4.4, "#0b0a0a");
    rrect(ctx, 16, -11, 6, 22, 1.5, "#0e0d0f"); for (const y of [-7, 0, 7]) rrect(ctx, 17, y - 1.5, 4, 3, 0.6, "rgba(255,190,90,.8)");
    line(ctx, 40, -12, 44, -12, "#111", 2); line(ctx, 40, 12, 44, 12, "#111", 2);
    // the bed: plates stacked and strapped, crates, a tarpaulin half over them
    for (let k = 0; k < 4; k++) rrect(ctx, -36 + k * 2, -12 + k * 1.2, 30, 24 - k * 2.4, 1.5, shade("#6e6d72", -0.1 * k), "#151417", 0.8);
    for (const [x, y] of [[-6, -11], [-6, 1]]) { rrect(ctx, x, y, 14, 10, 1, "#7a5a34", "#2a1c0c", 0.8); line(ctx, x, y + 5, x + 14, y + 5, "#2a1c0c", 0.8); }
    ctx.beginPath(); ctx.moveTo(-38, -13); ctx.quadraticCurveTo(-20, -15, -10, -12); ctx.lineTo(-12, 13); ctx.quadraticCurveTo(-24, 15, -38, 13); ctx.closePath();
    ctx.fillStyle = shade(col, -0.15); ctx.fill(); ctx.strokeStyle = shade(col, -0.6); ctx.lineWidth = 0.9; ctx.stroke();
    for (const x of [-30, -20]) line(ctx, x, -13, x, 13, "rgba(0,0,0,.35)", 1.4, "butt");
    // a puff of steam from the stack now and then
    const k = (t * 1.3) % 1;
    if (moving) circle(ctx, 30 - k * 26, Math.sin(t * 3) * 3 * k, 4 + k * 8, `rgba(230,230,232,${0.45 * (1 - k)})`);
  }
  coopArt.colossus = colossus; coopArt.hauler = hauler;

  // Colossus Gantry (8x8, neutral): two lattice towers either side of a launching cradle, a travelling crane between
  // them, and the Colossus in it as far as it is built (extra.pg 0..1; above 1: launched, the cradle empty): first the
  // keel and the leg struts, then the plating, then the turret and the furnaces lit; sparks at the work front.
  function gantry(ctx, col, s, t, extra) {
    const pg = extra.pg == null ? 0 : extra.pg, c = s / 2;
    col = "#ef7d1a";
    // the slipway floor: scorched flagstones, rails of the cradle, a dark pit at the front where it walks out
    rrect(ctx, 4, 4, s - 8, s - 8, 6, "#57524b", "#1e1b17", 1.5);
    ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1;
    for (let y = 14; y < s - 6; y += 12) { ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(s - 8, y); ctx.stroke(); }
    for (const x of [c - 44, c + 44]) { line(ctx, x, 14, x, s - 10, "#2a2a2e", 5); line(ctx, x, 14, x, s - 10, "#8a8a90", 1.4); }
    const gr = ctx.createLinearGradient(0, s - 40, 0, s - 4); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)");
    ctx.fillStyle = gr; ctx.fillRect(c - 50, s - 40, 100, 36);
    // the machine, top view facing south (out of the gantry), revealed from the keel up
    if (pg > 0 && pg <= 1) {
      ctx.save(); ctx.translate(c, c + 4); ctx.rotate(Math.PI / 2); ctx.scale(0.95, 0.95);
      if (pg < 0.35) {
        // keel and ribs only: a skeleton
        const k = pg / 0.35;
        line(ctx, -66, 0, -66 + 150 * k, 0, "#2e2d31", 8);
        for (let x = -60; x < -60 + 130 * k; x += 14) line(ctx, x, -40, x, 40, "#3e3d42", 3);
        for (const [hx, sd] of [[44, -1], [0, -1], [-44, -1], [44, 1], [0, 1], [-44, 1]]) if (hx < -66 + 150 * k) line(ctx, hx, sd * 30, hx + (hx > 0 ? 18 : hx < 0 ? -18 : 0), sd * 70, "#3a393e", 6, "round");
      } else {
        ctx.save();
        if (pg < 0.75) { ctx.beginPath(); ctx.rect(-100, -100, 40 + 160 * (pg - 0.35) / 0.4, 200); ctx.clip(); }
        colossus(ctx, col, pg > 0.9 ? t : 0, 0, 0, 0);
        ctx.restore();
        if (pg < 0.75) for (let x = -60; x < 80; x += 14) line(ctx, x, -40, x, 40, "rgba(62,61,66,.8)", 3);
      }
      ctx.restore();
      // sparks at the work front
      if (pg < 1) for (let k = 0; k < 5; k++) {
        const a = hash(k, Math.floor(t * 6), 3) * TAU, r = hash(k, Math.floor(t * 6), 5) * 10;
        const fx = c + Math.sin(t * 0.7 + k) * 30, fy = c - 70 + 150 * Math.min(1, pg) * 0.9 + Math.cos(t * 1.3 + k) * 8;
        line(ctx, fx, fy, fx + Math.cos(a) * r, fy + Math.sin(a) * r, "rgba(255,220,130,.9)", 1.2);
      }
    } else if (pg > 1) {
      // launched: chains hanging from the crane over an empty cradle
      for (const x of [c - 20, c, c + 20]) for (let y = 30; y < s - 30; y += 7) circle(ctx, x + Math.sin(t + y) * 0.6, y, 2, null, "#6b6a70", 1);
    }
    // the two lattice towers (west and east), seen at a slant, and the crane beam across
    for (const x0 of [8, s - 30]) {
      rrect(ctx, x0, 10, 22, s - 24, 2, "rgba(0,0,0,.25)");
      for (let y = 14; y < s - 16; y += 14) { line(ctx, x0 + 2, y, x0 + 20, y + 14, "#3b3a3f", 2); line(ctx, x0 + 20, y, x0 + 2, y + 14, "#3b3a3f", 2); }
      line(ctx, x0 + 2, 10, x0 + 2, s - 12, "#55545a", 3.5); line(ctx, x0 + 20, 10, x0 + 20, s - 12, "#55545a", 3.5);
      line(ctx, x0 + 1.4, 10, x0 + 1.4, s - 12, "rgba(255,255,255,.2)", 1);
    }
    const cy = 40 + (s - 90) * (0.5 + 0.5 * Math.sin(t * 0.25));
    rrect(ctx, 6, cy - 7, s - 12, 14, 2, metal(ctx, c, cy - 3, 60, "#5a595f", "#8b8a90", "#232226"), "#09090a", 1.2);
    for (let x = 14; x < s - 14; x += 10) line(ctx, x, cy - 6, x + 5, cy + 6, "rgba(0,0,0,.35)", 1.2);
    rrect(ctx, c - 12, cy - 10, 24, 20, 3, "#3c3b40", "#09090a", 1);
    line(ctx, c, cy + 10, c, cy + 26, "#222", 1.4); circle(ctx, c, cy + 28, 3, "#6b6a70", "#111", 0.8);
    for (const x0 of [12, s - 26]) { rrect(ctx, x0, 4, 14, 10, 2, col, "#2a1405", 1); circle(ctx, x0 + 7, 9, 2.2, `rgba(255,230,160,${0.6 + 0.4 * Math.sin(t * 3 + x0)})`); }
    return [[19, 10, 0.6], [s - 19, 10, 0.6]];
  }

  // Ranging Tower (3x3): a riveted lattice tower on a concrete pad, a spotters' cabin on top with a long optical
  // rangefinder sweeping slowly across the pass, and a heliograph winking back to the works
  function rangefinder(ctx, col, s, t, extra) {
    const c = s / 2, top = 18, base = s - 10;
    rrect(ctx, 6, 8, s - 12, s - 12, 4, "#8b8170", "#3a3226", 1);
    shadow3(ctx, c - 18, top + 4, 36, base - top - 4, 70);
    // four legs leaning in, cross-braced
    const L = [[12, base], [s - 12, base], [c - 9, top + 14], [c + 9, top + 14]];
    for (const [x0, x1] of [[12, c - 9], [s - 12, c + 9]]) line(ctx, x0, base, x1, top + 14, "#2a2a2e", 4);
    for (let k = 0; k < 4; k++) {
      const y0 = base - k * (base - top - 14) / 4, y1 = base - (k + 1) * (base - top - 14) / 4;
      const xa = (y) => 12 + (c - 9 - 12) * (base - y) / (base - top - 14), xb = (y) => s - 12 - (s - 12 - c - 9) * (base - y) / (base - top - 14);
      line(ctx, xa(y0), y0, xb(y1), y1, "#3b3b40", 1.6); line(ctx, xb(y0), y0, xa(y1), y1, "#3b3b40", 1.6);
      line(ctx, xa(y1), y1, xb(y1), y1, "#4a4a50", 1.4);
    }
    for (const [x0, x1] of [[12, c - 9], [s - 12, c + 9]]) line(ctx, x0 + 1, base, x1 + 1, top + 14, "rgba(255,255,255,.18)", 1);
    // the cabin: iron box with a slit window, the owner's band
    rrect(ctx, c - 16, top, 32, 18, 2, metal(ctx, c - 4, top + 4, 18, "#55545a", "#86858b", "#202024"), "#09090a", 1);
    rrect(ctx, c - 12, top + 8, 24, 3.5, 1, "rgba(255,210,120,.85)");
    line(ctx, c - 16, top + 16, c + 16, top + 16, col, 3, "butt");
    // the rangefinder: a long brass tube on a pivot, sweeping
    const a = Math.sin(t * 0.35) * 0.5, L2 = 30, ca = Math.cos(a), sa = Math.sin(a) * 0.45;
    line(ctx, c - ca * L2, top - 3 - sa * L2, c + ca * L2, top - 3 + sa * L2, "#2a1d08", 6.5, "round");
    line(ctx, c - ca * L2, top - 3 - sa * L2, c + ca * L2, top - 3 + sa * L2, C.brass, 4.2, "round");
    line(ctx, c - ca * L2, top - 4.2 - sa * L2, c + ca * L2, top - 4.2 + sa * L2, C.brassLight, 1.2, "round");
    for (const k of [-1, 1]) circle(ctx, c + k * ca * L2, top - 3 + k * sa * L2, 3.6, "#0e1a22", C.brassDark, 1.2);
    circle(ctx, c, top - 3, 4, metal(ctx, c - 1, top - 4, 4, C.brass, C.brassLight, C.brassDark), "#2a1d08", 1);
    // the heliograph: a mirror on a mast that flashes now and then
    line(ctx, c + 13, top, c + 13, top - 16, "#222", 1.6);
    const fl = (t * 0.8) % 2 < 0.12;
    circle(ctx, c + 13, top - 18, 3.4, fl ? "#fffbe8" : "#9fb4c0", "#222", 1);
    if (fl) halo(ctx, c + 13, top - 18, 16, "255,250,220", 0.6);
    flag3(ctx, c - 13, top, 16, col, t);
    return [];
  }

  // Aether Siphon (3x3): a drilling derrick over a hot aether spring, a walking-beam pump nodding over the bore, and two
  // cells filling with glowing aether (extra.sa is ignored: it has no gun)
  function siphon(ctx, col, s, t, extra) {
    const c = s / 2;
    rrect(ctx, 4, 6, s - 8, s - 10, 6, "#6f6656", "#2d271d", 1);
    // the spring: a pool of light round the bore
    const gl = 0.6 + 0.4 * Math.sin(t * 2.2);
    halo(ctx, c - 10, s - 30, 26, "95,243,224", 0.45 * gl);
    ellipse(ctx, c - 10, s - 30, 16, 8, `rgba(95,243,224,${0.55 + 0.3 * gl})`, "#1b4a46", 1.2);
    ellipse(ctx, c - 10, s - 30, 7, 3.5, "#e8fffb");
    // the derrick: an A-frame over the bore
    line(ctx, c - 26, s - 28, c - 10, 12, "#3a2f24", 3.5); line(ctx, c + 6, s - 28, c - 10, 12, "#3a2f24", 3.5);
    for (let k = 1; k < 4; k++) { const y = 12 + k * (s - 40) / 4, w = 16 * k / 4; line(ctx, c - 10 - w, y, c - 10 + w, y, "#4a3c2e", 1.6); }
    // the walking beam, nodding
    const nod = Math.sin(t * 2.6) * 0.28;
    ctx.save(); ctx.translate(c + 8, 30); ctx.rotate(nod);
    rrect(ctx, -26, -3, 44, 6, 2, metal(ctx, -4, -2, 20, "#56555b", "#8b8a90", "#202024"), "#09090a", 1);
    rrect(ctx, -32, -8, 10, 16, 3, "#2e2d31", "#09090a", 1);                                  // the horse's head
    ctx.restore();
    line(ctx, c - 18, 30 - Math.sin(nod) * 26 + 6, c - 10, s - 34, "#222", 1.4);             // the rod into the bore
    rrect(ctx, c + 4, 30, 8, 22, 2, "#3a393e", "#09090a", 1);                                 // the post
    // the cells: two upright tanks banded in the owner's colour, aether climbing in their sight glasses
    for (const [x, ph] of [[c + 22, 0], [c + 34, 1.7]]) {
      cyl3(ctx, x, s - 16, 8, 34, "#5c5b61", "#1e1e22", "#77767c");
      line(ctx, x - 8, s - 34, x + 8, s - 34, col, 3, "butt");
      const fill = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 0.7 + ph));
      rrect(ctx, x - 2, s - 46, 4, 26, 1.5, "#0b1a1a", C.brassDark, 0.8);
      rrect(ctx, x - 1.2, s - 21 - 24 * fill, 2.4, 24 * fill, 1, `rgba(95,243,224,${0.7 + 0.3 * gl})`);
    }
    line(ctx, c - 2, s - 30, c + 14, s - 28, "#2b2a2e", 3);                                   // the feed pipe
    flag3(ctx, 12, s - 12, 18, col, t);
    return [[c + 8, 26, -0.4]];
  }

  // Forward Camp (4x4): trampled ground inside a ring of sharpened stakes, three ridge tents striped in the owner's
  // colour, a field forge glowing in the middle, a rack of spears, and the war band's standard
  function warcamp(ctx, col, s, t, extra) {
    const c = s / 2;
    ellipse(ctx, c, c + 4, c - 4, c - 8, "#7a6a50", "#3a2f20", 1);
    for (let k = 0; k < 26; k++) {
      const a = k / 26 * TAU, x = c + Math.cos(a) * (c - 6), y = c + 4 + Math.sin(a) * (c - 10);
      if (Math.abs(a - Math.PI / 2) < 0.3) continue;                                             // the gate
      line(ctx, x, y + 2, x + Math.cos(a) * 3, y - 7, "#4a3520", 2.6); circle(ctx, x + Math.cos(a) * 3, y - 7, 1, "#c8b48a");
    }
    const tent = (x, y, w, d) => {
      ellipse(ctx, x + 3, y + d + 2, w * 0.6, 4, "rgba(0,0,0,.25)");
      ctx.beginPath(); ctx.moveTo(x - w / 2, y + d); ctx.lineTo(x - w / 2 + 4, y); ctx.lineTo(x + w / 2 - 4, y); ctx.lineTo(x + w / 2, y + d); ctx.closePath();
      const g = ctx.createLinearGradient(0, y, 0, y + d); g.addColorStop(0, "#e2d6b8"); g.addColorStop(1, "#a8987a");
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#4a3c28"; ctx.lineWidth = 1; ctx.stroke();
      line(ctx, x - w / 2 + 4, y, x + w / 2 - 4, y, "#5a4630", 1.6);
      ctx.beginPath(); ctx.moveTo(x - w / 2 + 2, y + d * 0.5); ctx.lineTo(x + w / 2 - 2, y + d * 0.5); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 4, y + d); ctx.lineTo(x, y + d * 0.35); ctx.lineTo(x + 4, y + d); ctx.closePath(); ctx.fillStyle = "#2a2016"; ctx.fill();
    };
    tent(c - 30, 24, 34, 22); tent(c + 28, 22, 32, 22); tent(c + 30, c + 18, 30, 20);
    // the forge: a stone hearth, fire, an anvil
    rrect(ctx, c - 36, c + 12, 26, 18, 3, "#5c544a", "#221d18", 1);
    const f = 0.6 + 0.4 * Math.sin(t * 9) * Math.sin(t * 5.3);
    halo(ctx, c - 23, c + 18, 20, "255,150,50", 0.4 * f);
    ellipse(ctx, c - 23, c + 18, 8, 4, `rgba(255,${150 + 60 * f | 0},50,.95)`);
    rrect(ctx, c - 6, c + 18, 12, 6, 1.5, "#2a2a2e", "#09090a", 0.8);
    // spear rack and the standard
    for (let k = 0; k < 5; k++) line(ctx, c + 2 + k * 3, c - 6, c + 4 + k * 3, c - 26, "#5a4630", 1.4);
    line(ctx, c - 2, c - 8, c + 20, c - 8, "#3a2c1c", 2);
    banner(ctx, c, c - 2, 44, col, t, 10);
    return [[c - 23, c + 14, 0.7]];
  }

  // Bellwether Keep (6x6): an old star fort. A low bastioned wall of pale stone round a yard, a round keep in the
  // middle with crenellations, and on it "Prudence", the casemate gun, turning to extra.face; the garrison's colours
  // on a tall staff
  function citadel(ctx, col, s, t, extra) {
    const c = s / 2, f = extra.face || 0, sf = Math.sin(f);
    // the star: eight points, wall height drawn as a darker band along the front
    const star = [];
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU - Math.PI / 2, r = k % 2 ? c - 28 : c - 6; star.push([c + Math.cos(a) * r, c + 8 + Math.sin(a) * r * 0.82]); }
    ctx.beginPath(); star.forEach(([x, y], i) => (i ? ctx.lineTo(x + 4, y + 6) : ctx.moveTo(x + 4, y + 6))); ctx.closePath(); ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fill();
    ctx.beginPath(); star.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 10) : ctx.moveTo(x, y + 10))); ctx.closePath(); ctx.fillStyle = "#8a7f68"; ctx.fill(); ctx.strokeStyle = "#3a3226"; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); star.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, s); g.addColorStop(0, "#d8ccb0"); g.addColorStop(1, "#a89c80"); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#3a3226"; ctx.lineWidth = 1.4; ctx.stroke();
    // the yard inside the wall
    ctx.beginPath(); star.forEach(([x, y], i) => { const dx = x - c, dy = y - c - 8, px = c + dx * 0.8, py = c + 8 + dy * 0.8; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath();
    ctx.fillStyle = "#7d7360"; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 1; ctx.stroke();
    // crenels along the wall top
    for (let k = 0; k < 16; k++) {
      const [x0, y0] = star[k], [x1, y1] = star[(k + 1) % 16];
      for (let u = 0.1; u < 0.95; u += 0.2) rrect(ctx, x0 + (x1 - x0) * u - 2, y0 + (y1 - y0) * u - 2.5, 4, 4, 0.8, "#e6dcc4", "#5a503e", 0.6);
    }
    // the garrison's sheds against the wall
    for (const [x, y] of [[c - 44, c + 12], [c + 30, c + 16]]) { rrect(ctx, x, y, 16, 12, 1.5, "#5a4632", "#20170e", 0.8); line(ctx, x, y + 3, x + 16, y + 3, shade(col, -0.2), 2.4); }
    // the keep: a round tower, crenellated
    cyl3(ctx, c, c + 22, 30, 34, "#cfc3a6", "#6f6550", "#b9ad90");
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; rrect(ctx, c + Math.cos(a) * 27 - 3, c - 12 + Math.sin(a) * 11.3 - 3, 6, 6, 1, "#e6dcc4", "#5a503e", 0.7); }
    for (const x of [-14, 0, 14]) rrect(ctx, c + x - 2.5, c + 2, 5, 9, 2, "#1c1712");
    rrect(ctx, c - 30, c + 12, 60, 4, 0, col, "rgba(0,0,0,.4)", 0.6);
    // Prudence: a heavy gun on the keep's roof, turning
    const P = turretP(c, c - 14, f), rc = (extra.sa != null && extra.sa < 0.5) ? -6 * (1 - extra.sa / 0.5) : 0;
    const gun = () => {
      rbox(ctx, P, f, -9, 10, -7, 7, 0, 7, "#3e3f45");
      rbar(ctx, P, 10 + rc, 36 + rc, 0, 4, 3.2, "#5e6068", "#0d0d0f");
      const m = P(37 + rc, 0, 4); circle(ctx, m[0], m[1], 2.2, "#050505");
      if (extra.sa != null && extra.sa < 0.18) { const k = 1 - extra.sa / 0.18; circle(ctx, m[0], m[1], 10 * k + 3, `rgba(255,170,70,${0.55 * k})`); }
    };
    if (sf < 0) gun();
    ellipse(ctx, c, c - 12, 15, 6.5, metal(ctx, c - 4, c - 14, 15, C.brass, C.brassLight, C.brassDark), "#2a1d08", 1);
    if (sf >= 0) gun();
    // the colours
    line(ctx, c + 22, c - 10, c + 22, c - 58, "#2a2420", 2);
    ctx.beginPath(); ctx.moveTo(c + 22, c - 57);
    for (let i = 0; i <= 8; i++) ctx.lineTo(c + 22 + i * 3, c - 57 + Math.sin(t * 4 + i * 0.8) * 1.8);
    for (let i = 8; i >= 0; i--) ctx.lineTo(c + 22 + i * 3, c - 45 + Math.sin(t * 4 + i * 0.8) * 1.8);
    ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 0.8; ctx.stroke();
    circle(ctx, c + 34, c - 51, 3, "#f0e6c8", "rgba(0,0,0,.4)", 0.6);                       // the bell on the garrison's flag
    return [[c - 24, c - 4, 0.25]];
  }
  Object.assign(coopBuilding, { gantry, rangefinder, siphon, warcamp, citadel });

  function unit(ctx, kind, col, t, fl, anim, trel) {
    lightFrom(ctx);
    WW = Math.min(13, stepW(kind, fl));
    unitBody(ctx, kind, col, t, fl, anim, trel);
    LX = LY = -0.35; LQ = 0;
  }
  // how much bigger than its body radius a unit is drawn: infantry figures are drawn small for their footprint and
  // read as specks beside the buildings, so they are scaled up (a soldier stands about a third of a Barracks' door
  // row tall); small machines and beasts a little. ART_R: the body radius a kind's art was drawn for, where its
  // radius has grown since (the Ironclad and the Dreadnought were made bigger): the art grows with it
  const scaleCache = {}, ART_R = { ironclad: 0.85, dreadnought: 1.0 };
  function unitScale(kind) {
    let s = scaleCache[kind];
    if (s == null) {
      const u = window.GAME_DATA.units[kind];
      s = scaleCache[kind] = !u ? 1 : ART_R[kind] ? u.radius / ART_R[kind] : u.tags.includes("infantry") ? 1.45 : u.radius < 0.5 && !u.tags.includes("air") ? 1.12 : 1;
    }
    return s;
  }

  // ---------- what is drawn round every unit: shadow, owner ring, selection ring and health bar. One rule for all:
  // the light comes from the top-left, so shadows fall to the bottom-right. A ground unit's shadow hugs its feet; an
  // aircraft casts a shadow of roughly its own shape (length along its heading x width across) down and to the right,
  // further the higher it flies, ringed faintly in its owner's colour so you can tell whose plane is over you.
  const AIR_SHADOW = { gyro: [0.85, 0.85], dropship: [1.2, 0.55], dreadnought: [1.25, 0.58], balloon: [0.8, 0.8], glimmerwing: [0.6, 1.05],
    swarm: [0.75, 0.75], roc: [0.62, 1.35], duskowl: [0.55, 1.25], dragon: [1.15, 1.7] };
  function airShadow(ctx, e, col, alt) {
    const k = AIR_SHADOW[e.kind] || [0.85, 0.85], h = alt == null ? 1 : alt, r = e.r;
    ctx.save(); ctx.translate(e.x + 16 * h + 2, e.y + 24 * h + 3); ctx.rotate(e.face);
    ellipse(ctx, 0, 0, r * k[0], r * k[1], "rgba(0,0,0,.24)", col ? alpha(col, 0.5) : null, 1.2);
    ctx.restore();
  }
  // o.sel: the selection ring's colour (null: not selected); o.hover: under the cursor; o.alt: an aircraft's height
  function unitDecor(ctx, e, col, o) {
    o = o || {};
    const r = e.r;
    if (e.air) airShadow(ctx, e, col, o.alt);
    else ellipse(ctx, e.x + 1.5, e.y + 2.5, r * 0.95, r * 0.7, "rgba(0,0,0,.3)");
    // the selection ring replaces the owner ring (two rings side by side read as a blur); a brighter, thicker one
    if (o.sel) {
      ellipse(ctx, e.x, e.y + 2, r + 3, (r + 3) * 0.75, null, "rgba(0,0,0,.55)", 3.4);
      ellipse(ctx, e.x, e.y + 2, r + 3, (r + 3) * 0.75, null, o.sel, 1.8);
    } else if (!e.air && o.ring !== false) ellipse(ctx, e.x, e.y + 2, r + 2, (r + 2) * 0.72, null, alpha(col, 0.6), 1.4);
    if (o.hover && !o.sel) ellipse(ctx, e.x, e.y + 2, r + 3, (r + 3) * 0.75, null, "rgba(255,255,255,.55)", 1.2);
  }
  // Scorch marks for blasts: four ready-made blotches (a sooty centre, ragged rays, a few cinders), drawn scaled
  const scorchCache = [];
  function scorchSprite(seed) {
    const i = Math.abs(Math.floor(seed || 0)) % 4;
    if (scorchCache[i]) return scorchCache[i];
    const S = 96, cv = document.createElement("canvas"); cv.width = cv.height = S;
    const c = cv.getContext("2d"), m = S / 2;
    const g = c.createRadialGradient(m, m, 2, m, m, m);
    g.addColorStop(0, "rgba(12,9,7,.75)"); g.addColorStop(0.45, "rgba(25,18,12,.5)"); g.addColorStop(1, "rgba(30,22,14,0)");
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * TAU + hash(k, i, 3) * 0.5, l = m * (0.55 + hash(k, i, 5) * 0.4);
      c.beginPath(); c.moveTo(m + Math.cos(a - 0.12) * 6, m + Math.sin(a - 0.12) * 6);
      c.lineTo(m + Math.cos(a) * l, m + Math.sin(a) * l); c.lineTo(m + Math.cos(a + 0.12) * 6, m + Math.sin(a + 0.12) * 6);
      c.fillStyle = "rgba(15,11,8,.35)"; c.fill();
    }
    for (let k = 0; k < 6; k++) circle(c, m + (hash(k, i, 9) - 0.5) * m * 0.9, m + (hash(k, i, 11) - 0.5) * m * 0.9, 1.2 + hash(k, i, 13) * 1.5, "rgba(60,50,40,.6)");
    scorchCache[i] = cv;
    return cv;
  }
  // A health bar: dark frame, fill green / amber / red by health, a notch every 50 hit points on big pools so a
  // Behemoth's bar reads differently from a Sprig's, and the energy bar under it. Width grows with the unit's size.
  // whole: what the colour follows when it is not the fill (a building site fills as it is built, coloured by the
  // damage it has taken: game.js bldWhole), so an untouched site's short bar is green, not red.
  function hpBar(ctx, x, top, w, f, maxhp, energy, h, whole) {
    h = h || 3;
    const cf = whole == null ? f : whole;
    const bx = Math.round(x - w / 2) + 0.5, by = Math.round(top) + 0.5;
    const fr = h <= 2 ? 1 : 1.5;                        // (a thin unit bar gets a thin frame too)
    ctx.fillStyle = "rgba(10,8,6,.8)"; ctx.fillRect(bx - fr, by - fr, w + 2 * fr, h + 2 * fr + (energy ? 3 : 0));
    ctx.fillStyle = cf > 0.6 ? "#58cf4c" : cf > 0.3 ? "#e8c040" : "#e2452f";
    ctx.fillRect(bx, by, w * Math.max(0, f), h);
    ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.fillRect(bx, by, w * Math.max(0, f), 1);
    const step = w * 50 / maxhp;
    if (step >= 4) {
      ctx.fillStyle = "rgba(0,0,0,.45)";
      for (let k = step; k < w - 1; k += step) ctx.fillRect(bx + Math.round(k), by, 1, h);
    }
    if (energy) { ctx.fillStyle = "#6f9fff"; ctx.fillRect(bx, by + h + 1, w * energy, 1.6); }
  }
  function unitBody(ctx, kind, col, t, fl, anim, trel) {
    if (coopArt[kind]) return coopArt[kind](ctx, col, t, fl, anim, trel);           // co-op mission kinds (above)
    if (kind === "dragon") { dragon(ctx, col, t, fl, anim); bossE = null; return; }
    if (kind === "landship") { landship(ctx, col, t, fl, anim); bossE = null; return; }
    if (kind === "archer" || kind === "oracle" || kind === "veilblade" || kind === "stormcaller") return fey(ctx, kind, col, t, fl, anim);
    if (kind === "sentinel") return sentinel(ctx, col, t, fl, anim);                         // the Thornspear (fey spear infantry)
    if (kind === "thornweaver") return thornweaver(ctx, col, t, fl, anim);
    if (kind === "glimmerwing") return glimmerwing(ctx, col, t, fl, anim);
    if (kind === "duskowl") return duskowl(ctx, col, t, fl, anim);
    if (kind === "wolf" || kind === "boar" || kind === "spitter" || kind === "swarm" || kind === "roc" || kind === "behemoth") return beast(ctx, kind, col, t, fl, anim);
    if (kind === "balloon") return balloon(ctx, col, t, fl);
    if (kind === "mite") return mite(ctx, col, t, fl, anim);
    if (kind === "gyro") return gyro(ctx, col, t, fl, anim);
    if (kind === "dropship") return dropship(ctx, col, t, fl, anim);
    if (kind === "dreadnought") return dreadnought(ctx, col, t, fl, anim, trel);
    if (kind === "spider") return spider(ctx, col, t, fl, anim);
    if (kind === "walker") return walker(ctx, col, t, fl, anim, trel);
    if (kind === "ironclad") return ironclad(ctx, col, t, fl, anim, trel);
    if (kind === "mortar") return mortar(ctx, col, t, fl, anim);
    return infantry(ctx, kind, col, t, fl, anim);
  }

  // ---------- buildings (drawn into footprint at origin, size s px)
  function roof(ctx, x, y, w, h, col, ridgeHoriz) {
    rrect(ctx, x, y, w, h, 2, col, "rgba(0,0,0,.6)", 1.2);
    ctx.fillStyle = "rgba(255,255,255,.08)";
    if (ridgeHoriz) { ctx.fillRect(x, y, w, h / 2); line(ctx, x + 2, y + h / 2, x + w - 2, y + h / 2, "rgba(0,0,0,.45)", 1.5); }
    else { ctx.fillRect(x, y, w / 2, h); line(ctx, x + w / 2, y + 2, x + w / 2, y + h - 2, "rgba(0,0,0,.45)", 1.5); }
    ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1;
    for (let k = 4; k < (ridgeHoriz ? h : w); k += 5) {
      ctx.beginPath();
      if (ridgeHoriz) { ctx.moveTo(x + 1, y + k); ctx.lineTo(x + w - 1, y + k); }
      else { ctx.moveTo(x + k, y + 1); ctx.lineTo(x + k, y + h - 1); }
      ctx.stroke();
    }
  }
  function chimney(ctx, x, y, r) {
    circle(ctx, x, y, r, "#3a2a22", "#1a110c", 1.2);
    circle(ctx, x, y, r * 0.6, "#0d0b0a");
  }
  function flag(ctx, x, y, col, t, size) {
    size = size || 1;
    line(ctx, x, y, x, y - 18 * size, "#2a2420", 1.6);
    ctx.beginPath(); ctx.moveTo(x, y - 18 * size);
    for (let i = 0; i <= 6; i++) {
      const fx = x + i * 2 * size, fy = y - 18 * size + Math.sin(t * 5 + i * 0.9) * 1.4;
      ctx.lineTo(fx, fy);
    }
    for (let i = 6; i >= 0; i--) {
      const fx = x + i * 2 * size, fy = y - 11 * size + Math.sin(t * 5 + i * 0.9) * 1.4;
      ctx.lineTo(fx, fy);
    }
    ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.stroke();
  }
  function foundation(ctx, s, col) {
    rrect(ctx, 1, 1, s - 2, s - 2, 4, "#6d6458", "#2f2a24", 1.5);
    ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1;
    for (let y = 6; y < s; y += 7) { ctx.beginPath(); ctx.moveTo(3, y); ctx.lineTo(s - 3, y); ctx.stroke(); }
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(3.5, 3.5, s - 7, s - 7);
  }

  function buildingFlat(ctx, kind, col, s, t, extra) {
    // returns smoke emitter points (relative), so the caller can spawn smoke
    const smoke = [];
    if (kind !== "watchtower" && kind !== "mine") foundation(ctx, s, col);
    if (kind === "mine") {
      // just a tiny buried pressure plate
      circle(ctx, s / 2, s / 2, 5, "rgba(70,55,35,.75)");
      circle(ctx, s / 2, s / 2, 3, metal(ctx, s / 2 - 1, s / 2 - 1, 3, C.brass, C.brassLight, C.brassDark), "#2a1d0a", 0.5);
      circle(ctx, s / 2, s / 2, 1, (t * 2) % 1 < 0.5 ? "#e33" : "#611");
    }
    return smoke;
  }

  // =====================================================================================
  // Three-quarter view buildings. Footprint is (0,0)-(s,s) on the ground; heights rise up the screen.
  // Each building is a set of boxes: a roof at (y - h) and a front wall from (y + d - h) down to (y + d).
  // =====================================================================================
  const BR = { brick: "#8a3f2c", brickDk: "#561f14", stone: "#c9bc9c", stoneDk: "#7a6f58", slate: "#3d4450", slateLt: "#5c6676",
    iron: "#4a4d56", ironDk: "#1f2127", timber: "#5a3b22", plaster: "#e3d6b4", marble: "#ece6d6", marbleDk: "#b9b09a" };
  function plot(ctx, s, col) {
    // paved yard with a team-coloured kerb along the front
    rrect(ctx, 1, 1, s - 2, s - 2, 4, "rgba(110,100,86,.85)", "rgba(40,34,28,.7)", 1);
    ctx.strokeStyle = "rgba(0,0,0,.12)"; ctx.lineWidth = 1;
    for (let y = 8; y < s; y += 8) { ctx.beginPath(); ctx.moveTo(3, y); ctx.lineTo(s - 3, y); ctx.stroke(); }
    for (let y = 8, r = 0; y < s; y += 8, r++) for (let x = (r % 2) * 6 + 6; x < s; x += 12) { ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y); ctx.stroke(); }
    line(ctx, 3, s - 2.5, s - 3, s - 2.5, col, 4, "butt");
    for (const x of [3, s - 7]) rrect(ctx, x, s - 7, 4, 6, 1, shade(col, -0.2), shade(col, -0.6), 0.6);
  }
  function shadow3(ctx, x, y, w, d, h) {
    ctx.fillStyle = "rgba(0,0,0,.26)";
    ctx.beginPath(); ctx.moveTo(x + w, y + d); ctx.lineTo(x + w + h * 0.5, y + d - h * 0.12); ctx.lineTo(x + w + h * 0.5, y - h * 0.12); ctx.lineTo(x + w, y); ctx.closePath(); ctx.fill();
  }
  function wall3(ctx, x, y, w, h, col, dark, courses) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, col); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    if (courses !== false) {
      ctx.strokeStyle = "rgba(0,0,0,.16)"; ctx.lineWidth = 1;
      for (let yy = y + 4; yy < y + h; yy += 4) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    }
    ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
  function win3(ctx, x, y, w, h, arched, lit) {
    ctx.beginPath();
    if (arched) { ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); }
    else ctx.rect(x, y, w, h);
    ctx.fillStyle = lit === false ? "#2c3440" : "rgba(255,206,120,.9)"; ctx.fill();
    ctx.strokeStyle = "#e9dfc6"; ctx.lineWidth = 1.2; ctx.stroke();
    line(ctx, x + w / 2, y + (arched ? w / 2 : 0), x + w / 2, y + h, "rgba(60,40,20,.6)", 0.8);
  }
  function winRow(ctx, x, y, w, n, ww, hh, arched) { for (let i = 0; i < n; i++) win3(ctx, x + (i + 0.5) * w / n - ww / 2, y, ww, hh, arched); }
  let TEAM = null;          // owner colour while a building is drawn: roofs are dyed toward it so ownership reads at a glance
  function gable3(ctx, x, top, w, depth, rise, col, lt) {
    if (TEAM) { col = mix(col, TEAM, 0.42); lt = mix(lt, TEAM, 0.32); }
    // roof seen from the south: rear slope (foreshortened, lighter) then the front slope down to the eave
    const ridge = top + depth * 0.42 - rise, eave = top + depth;
    ctx.fillStyle = lt; ctx.fillRect(x - 3, ridge, w + 6, top - ridge + 0.01 > 0 ? 0 : 0);
    ctx.fillStyle = lt; ctx.beginPath(); ctx.moveTo(x - 3, top); ctx.lineTo(x + w + 3, top); ctx.lineTo(x + w + 3, ridge); ctx.lineTo(x - 3, ridge); ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(0, ridge, 0, eave);
    g.addColorStop(0, col); g.addColorStop(1, shade(col, -0.35));
    ctx.fillStyle = g; ctx.fillRect(x - 3, ridge, w + 6, eave - ridge);
    ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.lineWidth = 1;
    for (let yy = ridge + 4; yy < eave; yy += 4) { ctx.beginPath(); ctx.moveTo(x - 3, yy); ctx.lineTo(x + w + 3, yy); ctx.stroke(); }
    line(ctx, x - 3, ridge, x + w + 3, ridge, "rgba(255,255,255,.3)", 1.6);
    ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.strokeRect(x - 3, Math.min(top, ridge), w + 6, eave - Math.min(top, ridge));
    return ridge;
  }
  function flat3(ctx, x, top, w, depth, col) {
    if (TEAM) col = mix(col, TEAM, 0.35);
    rrect(ctx, x - 2, top, w + 4, depth, 2, col, "rgba(0,0,0,.65)", 1);
    line(ctx, x - 2, top + depth - 1, x + w + 2, top + depth - 1, "rgba(255,255,255,.18)", 2);
  }
  function cyl3(ctx, cx, by, r, h, col, dark, cap) {
    const g = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
    g.addColorStop(0, shade(col, 0.2)); g.addColorStop(0.45, col); g.addColorStop(1, dark);
    ellipse(ctx, cx, by, r, r * 0.42, dark);
    ctx.fillStyle = g; ctx.fillRect(cx - r, by - h, r * 2, h);
    ellipse(ctx, cx, by - h, r, r * 0.42, cap || shade(col, 0.15), "rgba(0,0,0,.5)", 1);
  }
  function stack3(ctx, smoke, cx, by, h, r) {
    r = r || 5;
    cyl3(ctx, cx, by, r, h, "#5a4334", "#2a1d15", "#3a2a22");
    rrect(ctx, cx - r - 1, by - h - 2, r * 2 + 2, 3, 1, "#2a1d15");
    ellipse(ctx, cx, by - h, r * 0.6, r * 0.26, "#0d0b0a");
    smoke.push([cx, by - h, r / 5]);
  }
  function flag3(ctx, x, y, h, col, t) {
    line(ctx, x, y, x, y - h, "#2a2420", 1.6);
    circle(ctx, x, y - h, 1.5, C.brass);
    ctx.beginPath(); ctx.moveTo(x, y - h + 1);
    for (let i = 0; i <= 6; i++) ctx.lineTo(x + i * 2.2, y - h + 1 + Math.sin(t * 5 + i * 0.9) * 1.3);
    for (let i = 6; i >= 0; i--) ctx.lineTo(x + i * 2.2, y - h + 8 + Math.sin(t * 5 + i * 0.9) * 1.3);
    ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.4)"; ctx.lineWidth = 0.8; ctx.stroke();
  }
  function cornice(ctx, x, y, w) { rrect(ctx, x - 2, y - 2, w + 4, 4, 1, BR.stone, BR.stoneDk, 0.8); }
  function quoins(ctx, x, y, w, h) {
    for (let yy = y + 2; yy < y + h - 2; yy += 6) { ctx.fillStyle = BR.stone; ctx.fillRect(x, yy, 4, 3); ctx.fillRect(x + w - 4, yy, 4, 3); }
  }

  function banner(ctx, x, y, h, col, t, w) {
    w = w || 7;
    ellipse(ctx, x + 6, y + 1, 5, 2, "rgba(0,0,0,.25)");
    line(ctx, x, y, x, y - h, "#3e2c1c", 2.2); line(ctx, x - 0.5, y, x - 0.5, y - h, "#5e442a", 0.8);
    line(ctx, x - w * 0.7, y - h + 2, x + w * 0.7, y - h + 2, "#4a3420", 1.6);
    line(ctx, x - w * 0.7, y - h + 2, x - w, y - h - 2, "#d8ceb4", 1); line(ctx, x + w * 0.7, y - h + 2, x + w, y - h - 2, "#d8ceb4", 1);
    const L = h * 0.62, sway = Math.sin(t * 1.6 + x) * 1.2;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y - h + 3); ctx.lineTo(x + w / 2, y - h + 3);
    ctx.lineTo(x + w / 2 + sway, y - h + 3 + L); ctx.lineTo(x + sway, y - h + 3 + L - 3); ctx.lineTo(x - w / 2 + sway, y - h + 3 + L); ctx.closePath();
    const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, shade(col, 0.15)); g.addColorStop(1, shade(col, -0.35));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = shade(col, -0.65); ctx.lineWidth = 0.7; ctx.stroke();
    circle(ctx, x + sway * 0.5, y - h + 3 + L * 0.4, w * 0.22, "rgba(230,220,190,.7)");   // a pale leaf sigil
  }
  function courtBuilding(ctx, kind, col, s, t, extra, smoke) {
    // bloom bulb: a pulsing seed pod with petals and glowing veins
    const c = s / 2, pulse = 0.85 + 0.15 * Math.sin(t * 3);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; ctx.fillStyle = i % 2 ? shade(col, -0.25) : "#3e5a30"; ctx.beginPath(); ctx.ellipse(c + Math.cos(a) * 7, c + 4 + Math.sin(a) * 4, 6, 2.6, a, 0, TAU); ctx.fill(); }   // sepals, alternate ones dyed in the owner's colour
    const g = ctx.createRadialGradient(c - 2, c - 6, 1, c, c - 2, 9 * pulse);
    g.addColorStop(0, "#c8b0b8"); g.addColorStop(0.5, "#7a5868"); g.addColorStop(1, "#30202a");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(c, c - 2, 7 * pulse, 9 * pulse, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(170,255,230,${0.5 + 0.4 * Math.sin(t * 3)})`; ctx.lineWidth = 0.8;
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(c + k * 2, c + 6); ctx.quadraticCurveTo(c + k * 5, c - 2, c + k * 1.5, c - 10); ctx.stroke(); }
    circle(ctx, c, c - 11, 2.2, col, shade(col, -0.6), 0.6);
    return smoke;
  }


  function leafBlob(ctx, x, y, r, light, mid, dark) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
    g.addColorStop(0, light || "#86b860"); g.addColorStop(0.6, mid || "#3f7a35"); g.addColorStop(1, dark || "#1b381a");
    circle(ctx, x, y, r, g);
  }
  // =====================================================================================
  // Verdant Court architecture, in the same three-quarter view as the Concord: timber and wattle halls under
  // moss-and-thatch roofs, grown into living trees, with the owner's colours on banners, awnings and cloth.
  // =====================================================================================
  const WD = { bark: "#5a4430", barkDk: "#2a1c12", moss: "#5c6e3a", mossDk: "#2c3a1c", thatch: "#9a8550", thatchDk: "#55451f",
    stone: "#8c887a", stoneDk: "#4a463c", plaster: "#cfc3a4", timber: "#4a3220", leaf: "#4a6232", leafLt: "#7c9356", leafDk: "#1e2c14" };
  function forestPlot(ctx, s, col) {
    // trodden earth with leaf litter and a low wattle fence along the front, its rail wrapped in the owner's cloth
    rrect(ctx, 1, 1, s - 2, s - 2, 6, "rgba(74,64,44,.82)", "rgba(30,24,14,.6)", 1);
    for (let i = 0; i < s * 0.9; i++) {
      const x = 4 + hash(i, s, 41) * (s - 8), y = 4 + hash(i, s, 42) * (s - 8), q = hash(i, s, 43);
      circle(ctx, x, y, 0.8 + q * 1.4, q < 0.4 ? "rgba(120,98,52,.55)" : q < 0.7 ? "rgba(70,86,40,.55)" : "rgba(40,30,18,.4)");
    }
    for (let x = 4; x <= s - 4; x += 6) line(ctx, x, s - 1, x, s - 6, "#4a3420", 1.6);
    ctx.strokeStyle = "#6a4a2c"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(3, s - 3.5); for (let x = 3; x <= s - 3; x += 3) ctx.lineTo(x, s - 3.5 + Math.sin(x) * 0.8); ctx.stroke();
    line(ctx, 3, s - 5, s - 3, s - 5, col, 2.6, "butt");
  }
  function thatch3(ctx, x, top, w, depth, rise, col, lt) {
    // a gable roof of reed thatch with a living moss cap along the ridge
    const ridge = gable3(ctx, x, top, w, depth, rise, col, lt), eave = top + depth;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 3, ridge, w + 6, eave - ridge); ctx.clip();
    ctx.strokeStyle = "rgba(50,38,16,.35)"; ctx.lineWidth = 0.8;
    for (let i = 0; i < w * 1.4; i++) { const xx = x - 3 + hash(i, w, 51) * (w + 6), yy = ridge + hash(i, w, 52) * (eave - ridge); ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 0.6, yy + 3.5); ctx.stroke(); }
    ctx.restore();
    for (let xx = x - 2; xx < x + w + 2; xx += 5) circle(ctx, xx, ridge + 1 + hash(xx, w, 53) * 2, 3.2, org(ctx, xx, ridge + 1, 3.2, WD.moss));
    line(ctx, x - 3, eave, x + w + 3, eave, "rgba(30,20,8,.6)", 1.4);
    return ridge;
  }
  function timberWall(ctx, x, y, w, h) {
    // wattle-and-daub panels between dark oak posts and rails
    wall3(ctx, x, y, w, h, WD.plaster, "#a89c7e", false);
    for (let bx = x; bx <= x + w; bx += 12) line(ctx, bx, y, bx, y + h, WD.timber, 2.6, "butt");
    line(ctx, x, y + 1, x + w, y + 1, WD.timber, 2.4, "butt"); line(ctx, x, y + h * 0.5, x + w, y + h * 0.5, WD.timber, 1.8, "butt");
    for (let bx = x; bx < x + w - 6; bx += 12) line(ctx, bx, y + h * 0.5, bx + 12, y + 1, WD.timber, 1.3);
  }
  function stoneFooting(ctx, x, y, w) {
    rrect(ctx, x - 2, y - 4, w + 4, 6, 1, WD.stone, WD.stoneDk, 0.8);
    for (let bx = x; bx < x + w; bx += 7) line(ctx, bx, y - 4, bx, y + 2, "rgba(30,28,22,.45)", 0.8);
  }
  function door3(ctx, cx, bottom, w, h, glow) {
    ctx.beginPath(); ctx.moveTo(cx - w / 2, bottom); ctx.lineTo(cx - w / 2, bottom - h + w / 2); ctx.arc(cx, bottom - h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(cx + w / 2, bottom); ctx.closePath();
    const g = ctx.createLinearGradient(0, bottom - h, 0, bottom); g.addColorStop(0, glow ? "#f0c070" : "#2a1a0c"); g.addColorStop(1, glow ? "#a85a20" : "#140c06");
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = WD.timber; ctx.lineWidth = 2; ctx.stroke();
  }
  function hangingCloth(ctx, x, y, w, h, col, t) {
    // a long woven hanging in the owner's colour, with a pale leaf-and-antler device
    const sway = Math.sin(t * 1.3 + x * 0.1) * 0.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w + sway, y + h); ctx.lineTo(x + w / 2 + sway, y + h - 3); ctx.lineTo(x + sway, y + h); ctx.closePath();
    const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, shade(col, 0.12)); g.addColorStop(1, shade(col, -0.35));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = shade(col, -0.65); ctx.lineWidth = 0.7; ctx.stroke();
    line(ctx, x - 1, y, x + w + 1, y, WD.timber, 1.6);
    const cx = x + w / 2 + sway * 0.5, cy = y + h * 0.42;
    ctx.fillStyle = "rgba(235,225,195,.75)"; ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.16, w * 0.3, 0, 0, TAU); ctx.fill();
    line(ctx, cx, cy - w * 0.32, cx - w * 0.22, cy - w * 0.48, "rgba(235,225,195,.75)", 0.8); line(ctx, cx, cy - w * 0.32, cx + w * 0.22, cy - w * 0.48, "rgba(235,225,195,.75)", 0.8);
  }
  function canopy(ctx, cx, cy, r, n, seed) {
    // a broad crown of leaf masses, lit from the top-left, with darker gaps
    circle(ctx, cx + r * 0.15, cy + r * 0.2, r * 1.02, "rgba(10,16,6,.35)");
    for (let i = 0; i < n; i++) {
      const a = hash(i, seed, 61) * TAU, d = r * (0.25 + 0.6 * hash(i, seed, 62)), br = r * (0.32 + 0.22 * hash(i, seed, 63));
      const bx = cx + Math.cos(a) * d, by = cy + Math.sin(a) * d * 0.85;
      const g = ctx.createRadialGradient(bx - br * 0.4, by - br * 0.45, 1, bx, by, br);
      g.addColorStop(0, WD.leafLt); g.addColorStop(0.55, WD.leaf); g.addColorStop(1, WD.leafDk);
      circle(ctx, bx, by, br, g);
    }
    for (let i = 0; i < n * 5; i++) { const a = hash(i, seed, 64) * TAU, d = r * hash(i, seed, 65) * 0.9; circle(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, 1.2 + hash(i, seed, 66) * 1.6, hash(i, seed, 67) < 0.5 ? "rgba(150,170,100,.35)" : "rgba(10,20,6,.3)"); }
  }
  function trunk3(ctx, cx, bottom, w, h) {
    const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    g.addColorStop(0, "#7a6046"); g.addColorStop(0.45, WD.bark); g.addColorStop(1, WD.barkDk);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - w * 0.75, bottom); ctx.quadraticCurveTo(cx - w * 0.5, bottom - h * 0.3, cx - w * 0.42, bottom - h); ctx.lineTo(cx + w * 0.42, bottom - h); ctx.quadraticCurveTo(cx + w * 0.5, bottom - h * 0.3, cx + w * 0.75, bottom); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(20,12,6,.45)"; ctx.lineWidth = 1;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(cx + k * w * 0.16, bottom); ctx.bezierCurveTo(cx + k * w * 0.2 + 3, bottom - h * 0.4, cx + k * w * 0.12 - 2, bottom - h * 0.7, cx + k * w * 0.14, bottom - h); ctx.stroke(); }
    for (const sd of [-1, 1]) { ctx.fillStyle = WD.bark; ctx.beginPath(); ctx.moveTo(cx + sd * w * 0.5, bottom - 6); ctx.quadraticCurveTo(cx + sd * w * 0.9, bottom - 2, cx + sd * w * 1.15, bottom + 1); ctx.lineTo(cx + sd * w * 0.55, bottom + 1); ctx.closePath(); ctx.fill(); }
  }
  // ---- more Court helpers: tapering roots, rough boulders, ferns, soft glows, runes and standing stones
  function qpt(x0, y0, mx, my, x1, y1, u) {          // a point on a quadratic curve
    const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), d = u * u;
    return [a * x0 + b * mx + d * x1, a * y0 + b * my + d * y1];
  }
  function root3(ctx, x0, y0, x1, y1, w, bend, base, w2) {
    // a root or limb tapering from width w to w2 (default a point), bowing sideways by `bend`, lit along its upper
    // edge; returns the curve's control point so callers can place things along it
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, e = (w2 || 0) / 2;
    const mx = (x0 + x1) / 2 + nx * bend, my = (y0 + y1) / 2 + ny * bend, k = (w + (w2 || 0)) * 0.3;
    ctx.beginPath(); ctx.moveTo(x0 + nx * w / 2, y0 + ny * w / 2);
    ctx.quadraticCurveTo(mx + nx * k, my + ny * k, x1 + nx * e, y1 + ny * e);
    ctx.lineTo(x1 - nx * e, y1 - ny * e);
    ctx.quadraticCurveTo(mx - nx * k, my - ny * k, x0 - nx * w / 2, y0 - ny * w / 2); ctx.closePath();
    ctx.fillStyle = base; ctx.fill(); ctx.strokeStyle = "rgba(14,9,4,.6)"; ctx.lineWidth = 0.8; ctx.stroke();
    const sg = ny < 0 ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(x0 + sg * nx * w * 0.26, y0 + sg * ny * w * 0.26); ctx.quadraticCurveTo(mx + sg * nx * k * 0.5, my + sg * ny * k * 0.5, x1, y1);
    ctx.strokeStyle = "rgba(255,232,196,.2)"; ctx.lineWidth = Math.max(0.8, w * 0.16); ctx.lineCap = "round"; ctx.stroke();
    return [mx, my];
  }
  function coalRoot(ctx, x0, y0, x1, y1, w, bend, t, seed, w2) {
    // a root blackened by the coal it has drawn up: charcoal bark split by smouldering cracks and studded with coal
    const [mx, my] = root3(ctx, x0, y0, x1, y1, w, bend, "#221d1a", w2);
    for (let i = 0; i < 4; i++) {
      const u = 0.1 + i * 0.22 + hash(i, seed, 71) * 0.08, p = qpt(x0, y0, mx, my, x1, y1, u), r = w * (0.42 - u * 0.3) * (0.7 + hash(i, seed, 72) * 0.5) + 0.8;
      const gl = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.9 + seed);
      circle(ctx, p[0], p[1], r + 1.4, `rgba(255,105,25,${0.1 + 0.22 * gl})`);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + seed, rr = r * (0.75 + hash(k, i + seed, 73) * 0.4); ctx.lineTo(p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr * 0.8); }
      ctx.closePath(); ctx.fillStyle = "#2b2725"; ctx.fill(); ctx.strokeStyle = "#0a0807"; ctx.lineWidth = 0.6; ctx.stroke();
      line(ctx, p[0] - r * 0.5, p[1] + r * 0.1, p[0] + r * 0.4, p[1] - r * 0.2, `rgba(255,${120 + gl * 70 | 0},40,${0.55 + 0.4 * gl})`, 0.9);
      circle(ctx, p[0] - r * 0.35, p[1] - r * 0.35, r * 0.28, "rgba(190,180,170,.45)");      // glassy glint
    }
  }
  function boulder(ctx, x, y, rw, rh, base, seed, moss) {
    // a rough, flat-bottomed rock lit from the top-left, optionally capped with moss
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * TAU, j = 0.84 + hash(i, seed, 81) * 0.2, sn = Math.sin(a);
      ctx.lineTo(x + Math.cos(a) * rw * j, y + (sn > 0 ? sn * 0.45 : sn) * rh * j);
    }
    ctx.closePath();
    ctx.fillStyle = org(ctx, x, y - rh * 0.2, Math.max(rw, rh), base); ctx.fill();
    ctx.strokeStyle = "rgba(18,16,12,.75)"; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.save(); ctx.clip();
    line(ctx, x - rw * 0.2, y - rh * 0.1, x + rw * 0.3, y + rh * 0.2, "rgba(20,18,14,.35)", 0.8);   // a crack
    if (moss) {
      ctx.fillStyle = org(ctx, x - rw * 0.25, y - rh * 0.75, rw * 0.8, WD.moss);
      ctx.beginPath(); ctx.ellipse(x - rw * 0.15, y - rh * 0.8, rw * 0.85, rh * 0.5, -0.1, 0, TAU); ctx.fill();
      for (let i = 0; i < 5; i++) circle(ctx, x - rw * 0.8 + hash(i, seed, 82) * rw * 1.4, y - rh * 0.45 + hash(i, seed, 83) * rh * 0.25, 1.4 + hash(i, seed, 84) * 1.4, "rgba(70,90,40,.8)");
    }
    ctx.restore();
  }
  function fern(ctx, x, y, len, ang, col) {
    // a drooping frond: a curved rib with paired leaflets shrinking toward the tip
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len, mx = (x + ex) / 2, my = (y + ey) / 2 - len * 0.35;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, ex, ey);
    for (let i = 1; i < 8; i++) {
      const u = i / 8, p = qpt(x, y, mx, my, ex, ey, u), q = qpt(x, y, mx, my, ex, ey, u + 0.04), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
      const lw = len * 0.28 * (1 - u * 0.8);
      for (const sd of [-1, 1]) { ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + (-dy / L * sd + dx / L * 0.6) * lw, p[1] + (dx / L * sd + dy / L * 0.6) * lw); }
    }
    ctx.strokeStyle = shade(col, -0.35); ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 1.1; ctx.stroke();
  }
  function halo(ctx, x, y, r, rgb, a) {
    // a soft round light; rgb is "r,g,b"
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    circle(ctx, x, y, r, g);
  }
  function rune(ctx, x, y, sz, col, k, a) {
    // a small sigil (branch, moon, rising star or eye), drawn with a soft halo in the given colour
    ctx.save(); ctx.strokeStyle = col; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    switch (k % 4) {
      case 0: ctx.moveTo(x, y - sz); ctx.lineTo(x, y + sz); ctx.moveTo(x, y - sz * 0.2); ctx.lineTo(x + sz * 0.6, y - sz * 0.8); ctx.moveTo(x, y + sz * 0.3); ctx.lineTo(x - sz * 0.6, y - sz * 0.3); break;
      case 1: ctx.arc(x, y, sz * 0.75, -2.3, 2.3); ctx.moveTo(x + sz * 0.15, y - sz * 0.45); ctx.lineTo(x + sz * 0.15, y + sz * 0.45); break;
      case 2: ctx.moveTo(x - sz * 0.6, y + sz); ctx.lineTo(x, y - sz); ctx.lineTo(x + sz * 0.6, y + sz); ctx.moveTo(x - sz * 0.6, y - sz * 0.1); ctx.lineTo(x + sz * 0.6, y - sz * 0.1); break;
      default: ctx.moveTo(x - sz * 0.8, y); ctx.quadraticCurveTo(x, y - sz, x + sz * 0.8, y); ctx.quadraticCurveTo(x, y + sz, x - sz * 0.8, y); ctx.moveTo(x + sz * 0.22, y); ctx.arc(x, y, sz * 0.22, 0, TAU);
    }
    ctx.globalAlpha = a * 0.3; ctx.lineWidth = Math.max(2.4, sz * 0.75); ctx.stroke();
    ctx.globalAlpha = a; ctx.lineWidth = Math.max(0.8, sz * 0.24); ctx.stroke();
    ctx.restore();
  }
  function menhir(ctx, x, by, w, h, base, seed) {
    // a rough-hewn standing stone: a tapering face lit from the left and a pale weathered top
    const j = (hash(seed, 3, 91) - 0.5) * 2;
    ellipse(ctx, x + 2, by, w * 0.7, 2.2, "rgba(0,0,0,.3)");
    ctx.beginPath(); ctx.moveTo(x - w / 2, by); ctx.lineTo(x - w * 0.4 + j, by - h + 3); ctx.quadraticCurveTo(x + j * 2, by - h - 2.5, x + w * 0.4 + j, by - h + 2); ctx.lineTo(x + w / 2, by); ctx.closePath();
    const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, shade(base, 0.25)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.42));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(20,18,14,.7)"; ctx.lineWidth = 0.9; ctx.stroke();
    ellipse(ctx, x + j, by - h + 1, w * 0.36, 1.5, shade(base, 0.35));
    line(ctx, x - w * 0.15, by - h * 0.7, x - w * 0.05 + j, by - h * 0.35, "rgba(20,18,14,.25)", 0.7);
  }
  function spire(ctx, cx, base, w, h, col) {
    // a slender ogee spire of leaf-shingles, swelling at the foot and drawn to a fine point
    ctx.beginPath(); ctx.moveTo(cx - w, base);
    ctx.bezierCurveTo(cx - w * 1.1, base - h * 0.32, cx - w * 0.18, base - h * 0.5, cx, base - h);
    ctx.bezierCurveTo(cx + w * 0.18, base - h * 0.5, cx + w * 1.1, base - h * 0.32, cx + w, base);
    ctx.ellipse(cx, base, w, w * 0.4, 0, 0, Math.PI); ctx.closePath();
    const g = ctx.createLinearGradient(cx - w, 0, cx + w, 0); g.addColorStop(0, shade(col, 0.3)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -0.5));
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(20,24,18,.75)"; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.strokeStyle = "rgba(20,30,20,.3)"; ctx.lineWidth = 0.7;
    for (let k = 1; k < 4; k++) { const yy = base - h * k * 0.17, ww = w * (1 - k * 0.2); ctx.beginPath(); ctx.ellipse(cx, yy, ww, ww * 0.4, 0, 0.2, Math.PI - 0.2); ctx.stroke(); }
    circle(ctx, cx, base - h, 1.3, "#e8dcb0");
  }
  function lancet(ctx, x, y, w, h, lit) {
    // a tall pointed elven window
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + w * 0.7); ctx.quadraticCurveTo(x, y, x + w / 2, y - w * 0.35); ctx.quadraticCurveTo(x + w, y, x + w, y + w * 0.7); ctx.lineTo(x + w, y + h); ctx.closePath();
    ctx.fillStyle = lit ? "rgba(255,214,140,.92)" : "#2c3440"; ctx.fill(); ctx.strokeStyle = "#f2ecda"; ctx.lineWidth = 1.1; ctx.stroke();
    line(ctx, x + w / 2, y, x + w / 2, y + h, "rgba(90,70,40,.55)", 0.7);
  }
  function barkRoof(ctx, x, top, w, depth, rise) {
    // a gable of overlapping bark shingles, with leaves creeping along the ridge as if the crown grew down onto it
    const ridge = gable3(ctx, x, top, w, depth, rise, "#6a5038", "#8a6c4c"), eave = top + depth;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 3, ridge, w + 6, eave - ridge); ctx.clip();
    ctx.strokeStyle = "rgba(28,16,6,.5)"; ctx.lineWidth = 0.8;
    for (let yy = ridge + 3, r = 0; yy < eave + 3; yy += 3.5, r++) { ctx.beginPath(); for (let xx = x - 3 + (r % 2) * 2.5; xx < x + w + 4; xx += 5) { ctx.moveTo(xx + 2.5, yy); ctx.arc(xx, yy, 2.5, 0, Math.PI); } ctx.stroke(); }
    ctx.restore();
    for (let xx = x - 1; xx < x + w + 2; xx += 6) leafBlob(ctx, xx, ridge + hash(xx, w, 54) * 3, 3.4 + hash(xx, w, 55) * 1.6, WD.leafLt, WD.leaf, WD.leafDk);
    return ridge;
  }
  function egg(ctx, x, y, rx, ry, k, col, t, i) {
    // a brood pod: k = 1 full and glowing, 0..1 still filling (dimmer), 0 an empty husk
    if (k <= 0) { ellipse(ctx, x, y, rx, ry, "#2e261c", "#120e08", 0.8); line(ctx, x - rx * 0.6, y - ry * 0.3, x + rx * 0.5, y - ry * 0.6, "#5a4a34", 0.8); return; }
    const p = 0.75 + 0.25 * Math.sin(t * 2.6 + i * 1.3), lit = mix("#e8dca8", col, 0.25);
    halo(ctx, x, y, ry * 2.4, rgbOf(mix("#e0f0a0", col, 0.35)).join(","), 0.38 * k * p);
    ctx.globalAlpha = 0.45 + 0.55 * k;
    ellipse(ctx, x, y, rx, ry, org(ctx, x, y, ry, lit), "#4a3e24", 0.8);
    ctx.strokeStyle = alpha(mix(col, "#ffffff", 0.35), 0.75 * k * p); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x, y + ry * 0.9); ctx.quadraticCurveTo(x - rx * 0.7, y, x - rx * 0.1, y - ry * 0.8); ctx.moveTo(x, y + ry * 0.9); ctx.quadraticCurveTo(x + rx * 0.6, y - ry * 0.1, x + rx * 0.25, y - ry * 0.7); ctx.stroke();
    circle(ctx, x - rx * 0.35, y - ry * 0.4, rx * 0.25, "rgba(255,255,240,.5)");
    ctx.globalAlpha = 1;
  }
  function moonstone(ctx, x, y, sz, t, i) {
    // a cluster of pale moonstone crystals bursting from rock, glowing silver-blue
    halo(ctx, x, y - sz * 0.6, sz * 2.2, "160,200,255", 0.3 + 0.12 * Math.sin(t * 1.8 + i));
    for (let k = 0; k < 4; k++) {
      const a = -Math.PI / 2 + (k - 1.5) * 0.42 + (hash(k, i, 92) - 0.5) * 0.3, L = sz * (0.6 + hash(k, i, 93) * 0.6) * (k === 1 || k === 2 ? 1.25 : 0.85), w = sz * 0.22;
      const ca = Math.cos(a), sa = Math.sin(a), px = -sa * w, py = ca * w;
      ctx.beginPath(); ctx.moveTo(x + px, y + py); ctx.lineTo(x + ca * L * 0.8 + px, y + sa * L * 0.8 + py); ctx.lineTo(x + ca * L, y + sa * L);
      ctx.lineTo(x + ca * L * 0.8 - px, y + sa * L * 0.8 - py); ctx.lineTo(x - px, y - py); ctx.closePath();
      ctx.fillStyle = k % 2 ? "#cfe0fa" : "#a8c4ee"; ctx.fill(); ctx.strokeStyle = "#3c4e7a"; ctx.lineWidth = 0.7; ctx.stroke();
      line(ctx, x, y, x + ca * L * 0.85, y + sa * L * 0.85, "rgba(255,255,255,.65)", 0.7);
    }
  }
  function nest3(ctx, x, y, rx, ry, col, eggs) {
    // a great woven nest: a dark hollow inside a thick rim of interlaced sticks, a ribbon in the owner's colour woven in
    ellipse(ctx, x, y + ry * 0.6, rx * 1.05, ry * 1.2, "rgba(0,0,0,.25)");
    ellipse(ctx, x, y, rx, ry, "#4a3620", "#1e140a", 1);
    ellipse(ctx, x, y - ry * 0.1, rx * 0.72, ry * 0.55, "#1c130a");
    for (let i = 0; i < eggs; i++) ellipse(ctx, x - rx * 0.25 + i * rx * 0.25, y - ry * 0.15, rx * 0.12, ry * 0.32, "#e8e2cc", "#6a604a", 0.5);
    ctx.lineCap = "round";
    for (let i = 0; i < Math.round(rx * 1.6); i++) {                     // sticks round the front of the rim
      const a = 0.1 + hash(i, rx | 0, 94) * (Math.PI - 0.2), r = 0.85 + hash(i, 3, 94) * 0.25, L = rx * 0.45, tilt = (hash(i, 4, 94) - 0.5) * 1.6;
      const px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r * 0.9;
      line(ctx, px - Math.cos(tilt) * L / 2, py - Math.sin(tilt) * L / 4, px + Math.cos(tilt) * L / 2, py + Math.sin(tilt) * L / 4, hash(i, 5, 94) < 0.5 ? "#7a5a34" : "#5a4024", 1.1);
    }
    ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.ellipse(x, y + ry * 0.2, rx * 0.95, ry * 0.75, 0, 0.3, Math.PI - 0.3); ctx.stroke();
    for (let i = 0; i < 3; i++) { const a = 0.6 + i * 0.9; line(ctx, x + Math.cos(a) * rx * 0.9, y + Math.sin(a) * ry * 0.9, x + Math.cos(a) * rx * 1.05 + 1, y + Math.sin(a) * ry + 5, "#d8ceb4", 0.8); }   // stray feathers
  }
  function crescent(ctx, x, y, r, fill) {
    // a waxing crescent moon, lit side to the left
    const d = r * 0.55, R = Math.hypot(d, r), a = Math.atan2(r, -d);
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, Math.PI / 2, true); ctx.arc(x + d, y, R, a, -a, false); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }
  function courtBuilding3(ctx, kind, col, s, t, extra, smoke) {
    const c = s / 2, work = !!((extra.fl || 0) & 64);
    if (kind === "heartgrove") {
      // the Wardens' hall grown into a great living oak: doors and windows are set into the bole, the two wings are
      // walled in by its roots, and their bark-shingle roofs run up into the crown. fl bit 18: coal-fed embers;
      // bit 20: Coal Roots grown, blackened coal-studded roots spreading through the ground (seen by everyone)
      const fl = extra.fl || 0, embers = fl & (1 << 18), coalR = fl & (1 << 20), tb = s - 14;
      forestPlot(ctx, s, col);
      if (coalR) halo(ctx, c, tb, s * 0.55, "255,96,20", 0.1 + 0.04 * Math.sin(t * 1.7));   // the ground smoulders
      ellipse(ctx, c + 34, s - 30, s * 0.5, s * 0.2, "rgba(0,0,0,.28)");
      // the wings, roofed in bark shingles; a lit window and a team awning in each
      for (const x of [6, s - 46]) {
        const w = 40, front = 80, h = 24, wx = x < c ? x + 8 : x + w - 16;
        stoneFooting(ctx, x, front + h, w);
        timberWall(ctx, x, front, w, h);
        win3(ctx, wx, front + 7, 8, 10, true);
        if (embers) circle(ctx, wx + 4, front + 13, 5, `rgba(255,90,20,${0.25 + 0.15 * Math.sin(t * 7 + x)})`);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(wx - 3, front + 6); ctx.lineTo(wx + 11, front + 6); ctx.lineTo(wx + 12, front + 9); ctx.lineTo(wx - 4, front + 9); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = shade(col, -0.6); ctx.lineWidth = 0.6; ctx.stroke();
        barkRoof(ctx, x, front - 22, w, 22, 8);
      }
      cyl3(ctx, 16, 70, 3.6, 13, WD.stone, WD.stoneDk, "#6a665a");          // a fieldstone chimney on the west wing
      ellipse(ctx, 16, 57, 2.2, 0.9, "#0d0b0a");
      // the bole: a buttressed trunk flaring into the great limbs
      const tg = ctx.createLinearGradient(c - 38, 0, c + 38, 0);
      tg.addColorStop(0, "#8c6e50"); tg.addColorStop(0.42, "#5e4630"); tg.addColorStop(1, "#23160c");
      ctx.beginPath(); ctx.moveTo(c - 42, tb + 3);
      ctx.bezierCurveTo(c - 27, tb - 10, c - 25, tb - 44, c - 21, 40);
      ctx.bezierCurveTo(c - 19, 20, c - 24, 4, c - 34, -8);
      ctx.lineTo(c + 34, -8);
      ctx.bezierCurveTo(c + 24, 4, c + 19, 20, c + 21, 40);
      ctx.bezierCurveTo(c + 25, tb - 44, c + 27, tb - 10, c + 42, tb + 3);
      ctx.closePath(); ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = "rgba(14,8,4,.75)"; ctx.lineWidth = 1; ctx.stroke();
      for (let k = -5; k <= 5; k++) {                                         // ridged bark, lit edges on the left
        const bx = c + k * 4, sp = 1 + Math.abs(k) * 0.12;
        ctx.beginPath(); ctx.moveTo(c + k * 6.6, tb + 1); ctx.bezierCurveTo(bx * 1 + k * 0.4 + (hash(k, 1, 73) - 0.5) * 5, tb - 40, bx - (hash(k, 2, 73) - 0.5) * 4, 28, c + k * 4.4 * sp, -6);
        ctx.strokeStyle = "rgba(16,9,4,.42)"; ctx.lineWidth = 1.3; ctx.stroke();
        if (k < 1) { ctx.strokeStyle = "rgba(220,190,150,.13)"; ctx.lineWidth = 0.8; ctx.translate(1.4, 0); ctx.stroke(); ctx.translate(-1.4, 0); }
      }
      for (const [x1, y1, x2, y2, w, b] of [[c - 22, 6, c - 62, -30, 13, -6], [c + 22, 4, c + 64, -26, 13, 6], [c - 4, -2, c - 10, -50, 15, 4], [c + 8, -2, c + 30, -46, 10, -5]]) root3(ctx, x1, y1, x2, y2, w, b, WD.bark);
      // the crown, broad and low, spilling down at the sides toward the wing roofs
      ctx.save(); ctx.translate(c, -20); ctx.scale(1.25, 0.78); canopy(ctx, 0, 0, 45, 16, 7); ctx.restore();
      for (const [lx, ly, r] of [[c - 50, 30, 11], [c + 50, 28, 12], [c - 36, 36, 8], [c + 38, 36, 8]]) leafBlob(ctx, lx, ly, r, WD.leafLt, WD.leaf, WD.leafDk);
      for (const [vx, vy, L] of [[c - 44, 36, 20], [c + 47, 36, 20], [c - 56, 32, 24], [c + 57, 32, 22]]) {     // ivy trailing down onto the roofs
        ctx.strokeStyle = "#2c3a1c"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + 3, vy + L / 2, vx - 1, vy + L); ctx.stroke();
        for (let k = 1; k < 5; k++) { ctx.fillStyle = k % 2 ? WD.leaf : WD.leafLt; ctx.beginPath(); ctx.ellipse(vx + 1.5 + (k % 2 ? 1.4 : -1.4), vy + k * L / 5, 1.8, 1.1, k % 2 ? 0.6 : -0.6, 0, TAU); ctx.fill(); }
      }
      for (let i = 0; i < 5; i++) {                                           // lanterns hung under the boughs
        const lx = c - 46 + i * 23 + (i === 2 ? 0 : 2), ly = 22 + (i % 2) * 6 + (i === 2 ? -10 : 0);
        line(ctx, lx, ly - 9, lx, ly, "rgba(40,30,16,.75)", 0.8);
        circle(ctx, lx, ly + 2, 7, "rgba(255,200,120,.13)"); rrect(ctx, lx - 1.8, ly, 3.6, 4.4, 1, `rgba(255,214,140,${0.8 + 0.2 * Math.sin(t * 2 + i)})`, "#4a3418", 0.6);
      }
      for (const hx of [c - 33, c + 24]) hangingCloth(ctx, hx, 22, 9, 24, col, t);     // the Court's hangings from the lowest limbs
      // the hall within the bole: an oculus with a twig balcony, two windows in bark lips, the great door
      const oy = 44;
      ellipse(ctx, c, oy, 8.5, 8, "#3a2818", "rgba(14,8,4,.8)", 1);
      circle(ctx, c, oy, 6, embers ? `rgba(255,120,50,${0.8 + 0.2 * Math.sin(t * 6)})` : "rgba(255,214,140,.9)", "#e9dfc6", 1.1);
      line(ctx, c - 6, oy, c + 6, oy, "rgba(60,40,20,.6)", 0.8); line(ctx, c, oy - 6, c, oy + 6, "rgba(60,40,20,.6)", 0.8);
      circle(ctx, c, oy, 2.2, mix(col, "#ffffff", 0.3));                       // team-glass boss
      ctx.strokeStyle = WD.timber; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(c, oy + 9, 13, 3.5, 0, 0, Math.PI); ctx.stroke();
      for (let k = -3; k <= 3; k++) line(ctx, c + k * 4, oy + 9 + Math.sqrt(1 - (k / 3.3) ** 2) * 3.4, c + k * 4, oy + 4 + Math.sqrt(1 - (k / 3.3) ** 2) * 3.4, "#6a4a2c", 1);
      line(ctx, c - 13, oy + 5, c + 13, oy + 5, "#6a4a2c", 1.2);
      for (const wx of [c - 17, c + 9]) {
        ellipse(ctx, wx + 4, 70, 7.5, 9.5, "#3e2a18", "rgba(14,8,4,.7)", 1);   // the bark grown round the frame like a lip
        win3(ctx, wx, 63, 8, 13, true, true);
        if (embers) circle(ctx, wx + 4, 70, 5, `rgba(255,80,20,${0.3 + 0.2 * Math.sin(t * 8 + wx)})`);
        ctx.fillStyle = alpha(col, 0.9); ctx.beginPath(); ctx.moveTo(wx, 67); ctx.lineTo(wx, 76); ctx.lineTo(wx + 2.4, 76); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(wx + 8, 67); ctx.lineTo(wx + 8, 76); ctx.lineTo(wx + 5.6, 76); ctx.closePath(); ctx.fill();
      }
      // the door: a living-wood arch carved with glowing runes in the owner's colour, stone steps below
      rrect(ctx, c - 17, tb - 1, 34, 4, 1.5, WD.stone, WD.stoneDk, 0.8); rrect(ctx, c - 13, tb + 2.5, 26, 3.5, 1.5, "#a29e8e", WD.stoneDk, 0.8);
      ctx.strokeStyle = "#3a2616"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(c - 13, tb); ctx.lineTo(c - 13, tb - 20); ctx.arc(c, tb - 20, 13, Math.PI, 0); ctx.lineTo(c + 13, tb); ctx.stroke();
      ctx.strokeStyle = "rgba(200,160,110,.35)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(c, tb - 20, 15.5, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
      door3(ctx, c, tb, 20, 30, true);
      line(ctx, c, tb - 28, c, tb, "rgba(70,36,10,.6)", 1);
      const rg = mix(col, "#ffffff", 0.45), rp = 0.65 + 0.35 * Math.sin(t * 1.8);
      for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) / 5 * Math.PI; rune(ctx, c + Math.cos(a) * 13, tb - 20 + Math.sin(a) * 13, 2.6, rg, i, rp); }
      // roots: from the bole's foot over the wing walls and along the ground. With Coal Roots grown they are
      // charred black and studded with smouldering coal, and more of them spread out across the yard
      const R = coalR ? (a, b, x2, y2, w, bd, sd, w2) => coalRoot(ctx, a, b, x2, y2, w, bd, t, sd, w2) : (a, b, x2, y2, w, bd, sd, w2) => root3(ctx, a, b, x2, y2, w, bd, "#5e4630", w2);
      R(c - 22, 64, 8, 106, 7, 14, 1, 3.5); R(c + 22, 62, s - 8, 106, 7, -14, 2, 3.5);
      R(c - 28, 86, 22, 106, 5, 6, 3, 3); R(c + 28, 84, s - 22, 106, 5, -6, 4, 3);
      R(c - 36, tb, -2, tb + 6, 11, -5, 5, 3); R(c + 36, tb, s + 2, tb + 6, 11, 5, 6, 3);
      if (coalR) {
        R(c - 22, tb + 2, c - 46, s + 6, 9, 4, 7); R(c + 22, tb + 2, c + 48, s + 6, 9, -4, 8);
        R(c - 8, tb + 5, c - 18, s + 8, 6, 3, 9); R(c + 10, tb + 5, c + 20, s + 8, 6, -3, 10);
        for (let i = 0; i < 9; i++) { const ex = 6 + hash(i, 5, 74) * (s - 12), ey = s - 6 + hash(i, 6, 74) * 5; circle(ctx, ex, ey, 1.6, "#1a1614"); circle(ctx, ex, ey, 0.7, `rgba(255,130,40,${0.5 + 0.4 * Math.sin(t * 3 + i)})`); }
      }
      if (work) {
        // growing a Sprig: sap-light pulses up the bole's ridges and out along the roots, and a glowing seed-bud swells
        // on the threshold as the new Sprig takes shape
        const sap = mix("#e0ffa0", col, 0.2);
        ctx.save(); ctx.setLineDash([7, 46]); ctx.lineCap = "round";
        for (const k of [-3.5, 1, 4.5]) {
          ctx.lineDashOffset = -t * 26 - k * 9;
          ctx.beginPath(); ctx.moveTo(c + k * 6.6, tb + 1); ctx.bezierCurveTo(c + k * 4.4, tb - 40, c + k * 3.6, 28, c + k * 4.4, -6);
          ctx.strokeStyle = alpha(sap, 0.3); ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = alpha(sap, 0.9); ctx.lineWidth = 1.3; ctx.stroke();
        }
        for (const [x1, x2] of [[c - 36, 6], [c + 36, s - 6]]) { ctx.beginPath(); ctx.moveTo(x1, tb + 1); ctx.quadraticCurveTo((x1 + x2) / 2, tb + 7, x2, tb + 5); ctx.strokeStyle = alpha(sap, 0.8); ctx.lineWidth = 1.1; ctx.lineDashOffset = t * 22; ctx.stroke(); }
        ctx.restore();
        const p = qFrac(extra, t), br = 2.5 + 4 * p, bpy = tb - 2 - br;
        halo(ctx, c, bpy, br * 3, "200,255,150", 0.45 + 0.2 * Math.sin(t * 3));
        ctx.save(); ctx.translate(c, bpy); ctx.scale(1, 1.25);
        ellipse(ctx, 0, 0, br * 0.8, br, org(ctx, 0, 0, br, "#9ad070"), "#2a4a18", 0.7);
        for (const sd of [-1, 1]) { ctx.fillStyle = "#5a8a3a"; ctx.beginPath(); ctx.ellipse(sd * br * 0.6, br * 0.5, br * 0.55, br * 0.25, sd * 0.7, 0, TAU); ctx.fill(); }
        ctx.restore();
        circle(ctx, c - br * 0.25, bpy - br * 0.4, br * 0.25, "rgba(255,255,220,.8)");
        moteSwirl(ctx, c, bpy, 10, 4, 6, t, "220,255,170", col, 14);
      }
      for (const bx of [4, s - 4]) banner(ctx, bx, s - 4, 36, col, t, 9);
      if (embers) {
        // coal-fed: a brazier of glowing coal by the steps, embers drifting from the chimney
        const bx = c - 26, byy = tb + 4;
        halo(ctx, bx, byy - 4, 14, "255,120,40", 0.45 + 0.15 * Math.sin(t * 5));
        line(ctx, bx - 4, byy + 3, bx - 2, byy - 2, "#1a1614", 1.2); line(ctx, bx + 4, byy + 3, bx + 2, byy - 2, "#1a1614", 1.2);
        ctx.fillStyle = "#2a2422"; ctx.beginPath(); ctx.ellipse(bx, byy - 3, 5.5, 2.4, 0, 0, Math.PI); ctx.fill();
        for (let k = 0; k < 4; k++) circle(ctx, bx - 3 + k * 2, byy - 4 - (k % 2), 1.3, `rgba(255,${110 + k * 30},40,${0.8 + 0.2 * Math.sin(t * 9 + k)})`);
        smoke.push([16, 56, 0.6]);
        for (let i = 0; i < 8; i++) { const life = (t * 0.6 + i / 8) % 1; circle(ctx, 16 + Math.sin(life * 7 + i) * 4, 56 - life * 30, 1.6 * (1 - life) + 0.4, `rgba(255,${130 + i * 10},50,${(1 - life) * 0.9})`); }
      } else smoke.push([16, 56, 0.25]);
      return smoke;
    }
    if (kind === "lanternshroom") {
      // tall lantern mushrooms rising from a mossy fallen log; the owner's cloth is tied round the tallest
      ellipse(ctx, c + 10, s - 12, 26, 9, "rgba(0,0,0,.25)");
      const glow = ctx.createRadialGradient(c, c, 4, c, c, s * 0.62); glow.addColorStop(0, `rgba(160,230,200,${0.16 + 0.05 * Math.sin(t * 2)})`); glow.addColorStop(1, "rgba(160,230,200,0)");
      circle(ctx, c, c, s * 0.62, glow);
      for (const [dx, h, r] of [[-13, 26, 9], [12, 30, 10], [0, 42, 14]]) {
        const bx = c + dx, by = s - 16;
        rrect(ctx, bx - r * 0.2, by - h, r * 0.4, h, 2, org(ctx, bx, by - h / 2, h / 2, "#d4cab0"), "#6a604a", 0.6);
        ellipse(ctx, bx, by - h + 2, r, r * 0.42, `rgba(170,240,215,${0.55 + 0.2 * Math.sin(t * 2 + dx)})`);        // lit gills seen under the rim
        ctx.fillStyle = org(ctx, bx, by - h - 3, r, "#8c6a46"); ctx.beginPath(); ctx.ellipse(bx, by - h - 1, r, r * 0.55, 0, Math.PI, 0); ctx.lineTo(bx + r, by - h + 1); ctx.lineTo(bx - r, by - h + 1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#2e2014"; ctx.lineWidth = 0.8; ctx.stroke();
        circle(ctx, bx - r * 0.35, by - h - r * 0.25, r * 0.2, "rgba(230,210,170,.3)");
      }
      ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(c - 3, s - 30); ctx.lineTo(c + 3, s - 33); ctx.stroke();      // team cloth round the tall stem
      line(ctx, c + 3, s - 33, c + 6, s - 24, col, 2);
      // the fallen log in front
      const lg = ctx.createLinearGradient(0, s - 20, 0, s - 6); lg.addColorStop(0, "#6e5638"); lg.addColorStop(1, "#2e2214");
      rrect(ctx, 6, s - 20, s - 12, 13, 6, lg, "#1e140a", 1);
      ellipse(ctx, s - 7, s - 13.5, 4, 6.5, "#b89a6a", "#4a3420", 0.8); ellipse(ctx, s - 7, s - 13.5, 2, 3.5, null, "#7a5a3a", 0.6);
      for (let i = 0; i < 6; i++) circle(ctx, 12 + i * 8, s - 19 + (i % 2), 2.6, org(ctx, 12 + i * 8, s - 19, 2.6, WD.moss));
      return smoke;
    }
    if (kind === "glade") {
      // a small elven palace among old trees: a pale stone and birchwood hall under a swept leaf-shingle roof, a tall
      // pointed gable over the door, two slender spired towers and a moon-gate; the owner's colour on roofs and pennants
      forestPlot(ctx, s, col);
      for (const [tx, ty, r, sd] of [[8, 4, 17, 31], [s - 6, 0, 19, 37], [c + 2, -14, 15, 43]]) { trunk3(ctx, tx, ty + r + 18, 7, 26); canopy(ctx, tx, ty, r, 6, sd); }
      const x = 22, w = s - 44, front = 50, h = 24, by = front + h, roofC = mix("#7c9886", col, 0.35);
      ellipse(ctx, c + 22, by - 4, 44, 12, "rgba(0,0,0,.26)");
      // terrace
      rrect(ctx, 6, by - 2, s - 12, 8, 1.5, "#d6cfbd", "#7d7563", 0.8);
      for (let bx = 12; bx < s - 8; bx += 9) line(ctx, bx, by - 2, bx, by + 6, "rgba(80,70,50,.35)", 0.7);
      rrect(ctx, c - 9, by + 4, 18, 3, 1, "#e2dccb", "#7d7563", 0.6);                        // step
      // hall walls: pale limestone with birchwood pilasters between tall lancet windows
      wall3(ctx, x, front, w, h, "#ebe5d4", "#b3ab94", false);
      for (const px of [x + 1, x + 14, x + w - 16, x + w - 3]) { rrect(ctx, px, front, 2.4, h, 0.5, "#f6f2e6", "rgba(90,80,60,.5)", 0.5); }
      lancet(ctx, x + 6, front + 7, 5, 13, true); lancet(ctx, x + w - 11, front + 7, 5, 13, true);
      for (let bx = x; bx < x + w; bx += 3) circle(ctx, bx, by - 1 + hash(bx, 3, 58), 1.6 + hash(bx, 4, 58), hash(bx, 5, 58) < 0.5 ? WD.moss : WD.mossDk);   // moss along the footing
      // the swept roof: upturned eaves, leaf shingles, a ridge crest in the owner's colour
      const rt = front - 18;
      ctx.beginPath(); ctx.moveTo(x - 7, front - 5); ctx.quadraticCurveTo(x - 3, front + 1, x + 4, front);
      ctx.lineTo(x + w - 4, front); ctx.quadraticCurveTo(x + w + 3, front + 1, x + w + 7, front - 5);
      ctx.quadraticCurveTo(x + w - 2, front - 7, x + w - 6, rt); ctx.lineTo(x + 6, rt); ctx.quadraticCurveTo(x + 2, front - 7, x - 7, front - 5); ctx.closePath();
      const rg = ctx.createLinearGradient(0, rt, 0, front); rg.addColorStop(0, shade(roofC, 0.25)); rg.addColorStop(1, shade(roofC, -0.4));
      ctx.fillStyle = rg; ctx.fill(); ctx.strokeStyle = "rgba(20,26,20,.75)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); ctx.clip(); ctx.strokeStyle = "rgba(20,30,20,.3)"; ctx.lineWidth = 0.7;
      for (let yy = rt + 3, r = 0; yy < front + 2; yy += 3, r++) { ctx.beginPath(); for (let xx = x - 6 + (r % 2) * 2; xx < x + w + 8; xx += 4) { ctx.moveTo(xx + 2, yy); ctx.arc(xx, yy, 2, 0, Math.PI); } ctx.stroke(); }
      ctx.restore();
      line(ctx, x + 6, rt, x + w - 6, rt, mix(col, "#ffffff", 0.2), 2);
      for (let bx = x + 9; bx < x + w - 6; bx += 6) circle(ctx, bx, rt - 1.5, 1.1, "#e8dcb0");
      // the tall front gable with a team-glass moon window
      const gt = front - 34;
      ctx.beginPath(); ctx.moveTo(c - 12, front); ctx.quadraticCurveTo(c - 11, gt + 14, c, gt); ctx.quadraticCurveTo(c + 11, gt + 14, c + 12, front); ctx.closePath();
      ctx.fillStyle = "#efe9d9"; ctx.fill(); ctx.strokeStyle = "rgba(90,80,60,.7)"; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.strokeStyle = shade(roofC, -0.2); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c - 15, front - 2); ctx.quadraticCurveTo(c - 13, gt + 12, c, gt - 3); ctx.quadraticCurveTo(c + 13, gt + 12, c + 15, front - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c, gt - 3); ctx.quadraticCurveTo(c + 3, gt - 9, c - 1, gt - 11); ctx.strokeStyle = "#e8dcb0"; ctx.lineWidth = 1.2; ctx.stroke();   // curled finial
      circle(ctx, c, front - 13, 4.5, alpha(mix(col, "#ffffff", 0.35), 0.95), "#f6f2e6", 1.2);
      ctx.fillStyle = "#efe9d9"; ctx.beginPath(); ctx.arc(c + 1.6, front - 14, 3.6, 0, TAU); ctx.fill();   // crescent cut
      // door: tall pointed arch, glowing when the hall is busy; team hangings either side
      const lit = !!(extra.fl & 64);
      ctx.beginPath(); ctx.moveTo(c - 6, by); ctx.lineTo(c - 6, front + 9); ctx.quadraticCurveTo(c - 6, front + 2, c, front - 1); ctx.quadraticCurveTo(c + 6, front + 2, c + 6, front + 9); ctx.lineTo(c + 6, by); ctx.closePath();
      ctx.fillStyle = lit ? "#f0c070" : "#3a2a18"; ctx.fill(); ctx.strokeStyle = "#f6f2e6"; ctx.lineWidth = 1.6; ctx.stroke();
      for (const hx of [c - 13, c + 8]) hangingCloth(ctx, hx, front + 2, 5, 14, col, t);
      // the towers: slender drums of pale stone, a team band, spires and pennants
      for (const tx of [13, s - 13]) {
        const tb = by + 2, th = 46;
        cyl3(ctx, tx, tb, 7.5, th, "#e4ddcb", "#968e78", "#d6cfbd");
        ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(tx, tb - th + 6, 7.5, 3.1, 0, 0, Math.PI); ctx.stroke();
        lancet(ctx, tx - 1.8, tb - th + 14, 3.6, 8, true); lancet(ctx, tx - 1.6, tb - 18, 3.2, 7, false);
        rrect(ctx, tx - 9.5, tb - th - 1, 19, 3, 1, "#f2ecdc", "#7d7563", 0.6);           // balcony ring
        spire(ctx, tx, tb - th - 1, 8.5, 30, roofC);
        for (let k = 0; k < 9; k++) { const iy = tb - 2 - k * 3.4, ix = tx + (tx < c ? -5 : 4) + Math.sin(k * 1.3 + tx) * 2; circle(ctx, ix, iy, 1.5 + (k < 3 ? 0.6 : 0), k % 2 ? WD.leaf : WD.leafLt); }   // ivy climbing the tower
        const py = tb - th - 31, fw = Math.sin(t * 4 + tx) * 1.2;
        line(ctx, tx, py, tx, py - 7, "#d8ceb0", 0.8);
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(tx, py - 7); ctx.quadraticCurveTo(tx + 6, py - 7 + fw, tx + 12, py - 5 + fw); ctx.quadraticCurveTo(tx + 6, py - 4 + fw, tx, py - 3.5); ctx.closePath(); ctx.fill();
      }
      // the moon-gate in front, wound with flowering vines and lit by two lanterns
      const gy = s - 4, gr = 14;
      for (const sd of [-1, 1]) rrect(ctx, c + sd * gr - 2, gy - 14, 4, 14, 1, "#e6e0cf", "#7d7563", 0.7);
      ctx.strokeStyle = "#7d7563"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(c, gy - 14, gr, Math.PI, 0); ctx.stroke();
      ctx.strokeStyle = "#ebe5d4"; ctx.lineWidth = 3.4; ctx.stroke();
      for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI, vx = c + Math.cos(a) * gr, vy = gy - 14 + Math.sin(a) * gr; circle(ctx, vx, vy, 1.7, i % 2 ? WD.leaf : WD.leafLt); if (i % 3 === 1) circle(ctx, vx + 1, vy - 1, 1, "#f4eef8"); }
      circle(ctx, c, gy - 14 - gr, 2, col, shade(col, -0.6), 0.6);
      for (const sd of [-1, 1]) { const lx = c + sd * (gr + 5); line(ctx, lx, gy, lx, gy - 10, "#4a3a28", 1); circle(ctx, lx, gy - 11, 4, "rgba(255,210,140,.18)"); rrect(ctx, lx - 1.6, gy - 13, 3.2, 3.6, 1, `rgba(255,220,150,${0.85 + 0.15 * Math.sin(t * 2 + sd)})`, "#4a3418", 0.5); }
      for (const [bx, sd] of [[7, 51], [s - 7, 53]]) { leafBlob(ctx, bx, s - 8, 6, WD.leafLt, WD.leaf, WD.leafDk); for (let k = 0; k < 4; k++) circle(ctx, bx - 4 + hash(k, sd, 56) * 8, s - 12 + hash(k, sd, 57) * 7, 0.9, "#f2ecf6"); }
      if (work) {
        // calling a warrior: the moon-gate fills with pale light, leaves whirl round it and a figure of light gathers
        // inside, brightening as it nears completion. Researching: runes circle the moon window instead
        if (isResearch(extra.qk)) {
          for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * TAU / 5; rune(ctx, c + Math.cos(a) * 13, front - 13 + Math.sin(a) * 6, 2.2, mix(col, "#ffffff", 0.45), i, 0.6 + 0.35 * Math.sin(t * 2 + i)); }
          halo(ctx, c, front - 13, 12, "220,240,255", 0.35 + 0.15 * Math.sin(t * 2));
          leafSwirl(ctx, c, front - 13, 18, 8, 6, t, col);
        } else {
          ctx.save(); ctx.beginPath(); ctx.arc(c, gy - 14, gr - 1.5, Math.PI, 0); ctx.lineTo(c + gr - 1.5, gy); ctx.lineTo(c - gr + 1.5, gy); ctx.closePath();
          const mg = ctx.createRadialGradient(c, gy - 10, 1, c, gy - 10, gr + 4); mg.addColorStop(0, "rgba(235,255,225,.55)"); mg.addColorStop(1, "rgba(150,220,170,.08)");
          ctx.fillStyle = mg; ctx.fill(); ctx.clip();
          lightFigure(ctx, c, gy - 1, 20, qFrac(extra, t), "235,255,215", t);
          ctx.restore();
          leafSwirl(ctx, c, gy - 13, gr + 6, 8, 9, t, col);
          moteSwirl(ctx, c, gy - 10, gr, 6, 7, t, "230,255,200", col, 18);
        }
      }
      return smoke;
    }
    if (kind === "sanctum") {
      // Starlit Sanctum: a white marble altar on a round dais, ringed by pale standing stones whose runes glow in the
      // owner's colour; a trilithon behind, a star-crystal turning over the altar in a beam of starlight, motes drifting
      forestPlot(ctx, s, col);
      const dy = c + 14, rx = 40, ry = 24, rc = mix(col, "#ffffff", 0.3), pulse = 0.6 + 0.4 * Math.sin(t * 1.6);
      // the dais: two marble steps, an inlaid ring in the owner's colour
      ellipse(ctx, c + 6, dy + 6, rx + 4, ry + 3, "rgba(0,0,0,.25)");
      ellipse(ctx, c, dy + 3, rx, ry, "#a9a291", "#5e584a", 1);
      ellipse(ctx, c, dy, rx, ry, BR.marble, "#7d7563", 1);
      ellipse(ctx, c, dy - 2, rx - 8, ry - 5, "#f4f0e4", "#a39a84", 0.8);
      ctx.strokeStyle = "rgba(120,110,90,.3)"; ctx.lineWidth = 0.7;
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * (rx - 8), dy - 2 + Math.sin(a) * (ry - 5)); ctx.lineTo(c + Math.cos(a) * rx, dy + Math.sin(a) * ry); ctx.stroke(); }
      ctx.strokeStyle = alpha(col, 0.85); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(c, dy - 2, rx - 14, ry - 9, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = alpha(rc, 0.35 * pulse); ctx.lineWidth = 4; ctx.stroke();
      // standing stones round the rim, the back ones and the trilithon first
      const stones = [];
      for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i + 0.5) / 7 * TAU; stones.push([c + Math.cos(a) * (rx - 3), dy - 1 + Math.sin(a) * (ry - 2), i]); }
      const drawStone = ([sx, sy, i]) => { const h = 22 + (i % 3) * 4; menhir(ctx, sx, sy, 8, h, "#dcd6c6", i + 3); rune(ctx, sx - 0.5, sy - h * 0.55, 2.8, rc, i, 0.6 + 0.4 * pulse); };
      for (const sd of [-1, 1]) menhir(ctx, c + sd * 12, dy - 16, 8, 26, "#cfc8b6", sd + 20);      // the trilithon behind the altar
      rrect(ctx, c - 19, dy - 47, 38, 6, 1.5, "#d8d2c2", "#6d6553", 0.9); line(ctx, c - 18, dy - 47, c + 18, dy - 47, "rgba(255,255,255,.5)", 1);
      rune(ctx, c - 12, dy - 44, 2, rc, 3, 0.6 + 0.4 * pulse); rune(ctx, c + 12, dy - 44, 2, rc, 1, 0.6 + 0.4 * pulse);
      for (const st of stones) if (st[1] < dy - 4) drawStone(st);
      // a beam of starlight falling on the altar
      for (const [w0, w1, a] of [[13, 22, 0.1], [6, 12, 0.16]]) {
        const bg = ctx.createLinearGradient(0, -70, 0, dy);
        bg.addColorStop(0, "rgba(215,225,255,0)"); bg.addColorStop(1, `rgba(225,232,255,${a + 0.06 * pulse})`);
        ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(c - w0, -70); ctx.lineTo(c + w0, -70); ctx.lineTo(c + w1, dy - 6); ctx.lineTo(c - w1, dy - 6); ctx.closePath(); ctx.fill();
      }
      // the altar: a marble block with a carved frieze and an altar cloth in the owner's colour
      const ax = c - 15, aw = 30, at = dy - 16, ah = 11;
      ctx.fillStyle = "#f6f2e8"; ctx.beginPath(); ctx.moveTo(ax - 1, at); ctx.lineTo(ax + aw + 1, at); ctx.lineTo(ax + aw - 2, at - 7); ctx.lineTo(ax + 2, at - 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#8a8270"; ctx.lineWidth = 0.8; ctx.stroke();
      wall3(ctx, ax, at, aw, ah, "#ebe5d6", "#a8a08a", false);
      line(ctx, ax, at + 3, ax + aw, at + 3, "rgba(120,110,90,.45)", 0.8);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(c - 6, at - 6); ctx.lineTo(c + 6, at - 6); ctx.lineTo(c + 6, at + ah + 1); ctx.lineTo(c, at + ah - 2); ctx.lineTo(c - 6, at + ah + 1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(col, -0.55); ctx.lineWidth = 0.6; ctx.stroke();
      rune(ctx, c, at + 4, 2, "#f4ecd0", 2, 0.9);
      for (const cx of [ax + 4, ax + aw - 4]) { circle(ctx, cx, at - 4, 3, "rgba(255,220,150,.25)"); rrect(ctx, cx - 1, at - 6, 2, 3, 0.5, "#f4ecd8"); circle(ctx, cx, at - 7, 0.9, "#ffd890"); }   // candles
      // the star-crystal, turning and bobbing in the beam, runes orbiting it
      const fy = at - 22 + Math.sin(t * 1.4) * 2, sp = Math.cos(t * 1.1);
      const orbit = (front) => { for (let i = 0; i < 3; i++) { const a = t * 0.9 + i * TAU / 3, oy = Math.sin(a) * 5; if ((oy >= 0) === front) rune(ctx, c + Math.cos(a) * 15, fy + oy, 2.4, rc, i + 1, 0.9); } };
      orbit(false);
      halo(ctx, c, fy, 22, "170,185,255", 0.5 + 0.2 * pulse);
      ctx.beginPath(); ctx.moveTo(c, fy - 12); ctx.lineTo(c + 6.5 * sp, fy); ctx.lineTo(c, fy + 12); ctx.lineTo(c - 6.5 * Math.abs(sp) - 1, fy); ctx.closePath();
      ctx.fillStyle = "#e2e6ff"; ctx.fill(); ctx.strokeStyle = "#3e3e80"; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c, fy - 12); ctx.lineTo(c + 6.5 * sp, fy); ctx.lineTo(c, fy + 12); ctx.closePath(); ctx.fillStyle = "rgba(100,110,210,.6)"; ctx.fill();
      line(ctx, c - 10, fy, c + 10, fy, "rgba(255,255,255,.75)", 0.7); line(ctx, c, fy - 17, c, fy + 17, "rgba(255,255,255,.6)", 0.7);
      // motes spiralling up the beam, a few tinted with the owner's colour
      for (let i = 0; i < 9; i++) {
        const life = (t * 0.25 + i / 9) % 1, a = i * 2.1 + t * 0.8, mx = c + Math.cos(a) * (10 + i % 3 * 4), my = dy - 8 - life * 70;
        circle(ctx, mx, my, 1.1 + (i % 2) * 0.5, i % 3 ? `rgba(230,236,255,${Math.sin(life * Math.PI) * 0.9})` : alpha(rc, Math.sin(life * Math.PI) * 0.9));
      }
      orbit(true);
      if (work) {
        // researching: the beam blazes and a wide ring of star-glyphs wheels round the crystal, flaring as they pass in front
        halo(ctx, c, fy, 34, "190,200,255", 0.3 + 0.12 * Math.sin(t * 3));
        for (let i = 0; i < 7; i++) {
          const a = -t * 0.7 + i * TAU / 7, ox = Math.cos(a) * 32, oy = Math.sin(a) * 9, fr = oy > 0 ? 1 : 0.5;
          const sx = c + ox, sy = fy + 6 + oy, r = 2.4 * fr + 0.6;
          ctx.beginPath(); for (let k = 0; k < 8; k++) { const b = k * Math.PI / 4 + t, rr = k % 2 ? r * 0.4 : r * 1.6; k ? ctx.lineTo(sx + Math.cos(b) * rr, sy + Math.sin(b) * rr) : ctx.moveTo(sx + Math.cos(b) * rr, sy + Math.sin(b) * rr); }
          ctx.closePath(); ctx.fillStyle = i % 3 ? `rgba(235,240,255,${0.5 + 0.45 * fr})` : alpha(rc, 0.5 + 0.45 * fr); ctx.fill();
        }
      }
      for (const st of stones) if (st[1] >= dy - 4) drawStone(st);
      return smoke;
    }
    if (kind === "shrine") {
      // the hollowed bole of an ancient oak, a glowing shrine-door carved into it, lanterns and banners at its roots
      forestPlot(ctx, s, col);
      ellipse(ctx, c + 22, c + 18, s * 0.44, s * 0.26, "rgba(0,0,0,.26)");
      trunk3(ctx, c, s - 12, 46, 60);
      canopy(ctx, c - 6, 4, 34, 8, 23); canopy(ctx, c + 18, 14, 22, 6, 29);
      for (const [x1, y1, x2, y2] of [[c - 14, 22, c - 30, 0], [c + 12, 18, c + 34, -6]]) { line(ctx, x1, y1, x2, y2, WD.barkDk, 4); line(ctx, x1, y1, x2, y2, WD.bark, 2); }   // stag-headed limbs
      door3(ctx, c, s - 14, 18, 28, true);
      const pulse = 0.6 + 0.4 * Math.sin(t * 1.5);
      circle(ctx, c, s - 26, 12, `rgba(170,240,160,${0.18 * pulse})`);
      ctx.strokeStyle = `rgba(200,250,190,${0.6 * pulse})`; ctx.lineWidth = 1; ctx.beginPath(); for (let a = 0; a < 9; a += 0.4) { const r2 = 1 + a * 0.6; const px = c + Math.cos(a + t * 0.4) * r2, py = s - 26 + Math.sin(a + t * 0.4) * r2; a ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(c - 22, s - 40); ctx.quadraticCurveTo(c, s - 46, c + 22, s - 40); ctx.stroke();   // team cloth swag over the door
      for (const bx of [10, s - 10]) banner(ctx, bx, s - 6, 30, col, t, 8);
      for (const lx of [c - 16, c + 16]) { line(ctx, lx, s - 50, lx, s - 44, "#3a2a1a", 0.8); circle(ctx, lx, s - 42, 2.4, `rgba(255,214,140,${0.8 + 0.2 * Math.sin(t * 2 + lx)})`); }
      if (work) {
        // researching: runes kindle one after another up the heartwood, the shrine-door blazes, green light seeps
        // through the cracks in the bark
        halo(ctx, c, s - 26, 22, "170,250,150", 0.3 + 0.15 * Math.sin(t * 2.5));
        const rg = mix(col, "#d8ffc0", 0.55);
        for (let i = 0; i < 6; i++) {
          const u = i / 5, rx = c + (i % 2 ? -1 : 1) * (15 - u * 4), ry = s - 22 - u * 40, on = (t * 0.9 - u) % 1.4;
          rune(ctx, rx, ry, 2.6, rg, i, on > 0 && on < 1 ? 0.4 + 0.6 * Math.sin(on * Math.PI) : 0.25);
        }
        for (const [x1, y1, x2, y2] of [[c - 18, s - 20, c - 14, s - 44], [c + 17, s - 18, c + 13, s - 50]]) line(ctx, x1, y1, x2, y2, `rgba(190,255,170,${0.45 + 0.3 * Math.sin(t * 3 + x1)})`, 1);
      }
      return smoke;
    }
    if (kind === "hollow") {
      // Brood Hollow: a mossy rock mound grown over with ferns, a dark cave mouth at its foot; the brood's pods glow in
      // a twig nest at the entrance (one per charge, the one still filling dimmer) and cocoons hang inside the mouth
      forestPlot(ctx, s, col);
      ellipse(ctx, c + 14, s - 18, s * 0.5, 15, "rgba(0,0,0,.3)");
      // the mound, wholly mossed over, with bare rock breaking through
      ctx.beginPath(); ctx.moveTo(4, s - 12); ctx.bezierCurveTo(2, s - 46, 18, 16, c - 4, 12); ctx.bezierCurveTo(c + 24, 8, s - 2, 30, s - 4, s - 12); ctx.closePath();
      ctx.fillStyle = org(ctx, c - 6, 34, 56, "#56683a"); ctx.fill(); ctx.strokeStyle = "rgba(20,28,10,.7)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); ctx.clip();
      for (let i = 0; i < 70; i++) { const x = 4 + hash(i, 7, 85) * (s - 8), y = 10 + hash(i, 8, 85) * (s - 24), q = hash(i, 9, 85); circle(ctx, x, y, 1.2 + q * 2.4, q < 0.45 ? "rgba(130,160,80,.35)" : "rgba(20,32,10,.3)"); }
      ctx.restore();
      for (const [x, y, rw, rh, sd] of [[c + 22, 30, 12, 9, 1], [c - 30, 44, 11, 10, 2], [c + 36, 58, 10, 12, 3], [c - 4, 18, 9, 6, 4]]) boulder(ctx, x, y, rw, rh, "#7a7466", sd, true);
      // the cave mouth, framed by mossy lip-stones
      const mb = s - 13;
      ctx.beginPath(); ctx.moveTo(c - 21, mb); ctx.quadraticCurveTo(c - 24, mb - 38, c, mb - 40); ctx.quadraticCurveTo(c + 24, mb - 38, c + 21, mb); ctx.closePath();
      const cg = ctx.createRadialGradient(c, mb - 12, 2, c, mb - 16, 28); cg.addColorStop(0, "#030202"); cg.addColorStop(0.7, "#140f0a"); cg.addColorStop(1, "#3a2e20");
      ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = "#1a140c"; ctx.lineWidth = 1.2; ctx.stroke();
      const eye = 0.5 + 0.5 * Math.sin(t * 0.7);
      if (eye > 0.7) for (const ex of [c - 7, c - 3]) circle(ctx, ex, mb - 14, 0.9, `rgba(230,200,110,${eye})`);
      // cocoons on silk threads inside the mouth; the further along, the stronger the glow within
      const cc = extra.cc || [], cg2 = rgbOf(mix("#f0e0a0", col, 0.3)).join(",");
      for (let i = 0; i < Math.min(4, cc.length); i++) {
        const x = c - 9 + i * 6 + (i % 2), y = mb - 26 + (i % 2) * 5, pct = Math.max(0, Math.min(100, cc[i][1] || 0)) / 100;
        line(ctx, x, mb - 38, x, y - 5, "rgba(220,215,190,.6)", 0.6);
        halo(ctx, x, y, 7, cg2, 0.15 + 0.4 * pct);
        ellipse(ctx, x, y, 2.8, 5, org(ctx, x, y, 5, "#d8cfae"), "#6a5e40", 0.7);
        ctx.strokeStyle = "rgba(120,104,70,.6)"; ctx.lineWidth = 0.5; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(x - 2.6, y + k * 2 - 1); ctx.lineTo(x + 2.6, y + k * 2 + 1); ctx.stroke(); }
      }
      for (let i = 0; i < 6; i++) { const x = c - 14 + i * 5.5; line(ctx, x, mb - 38 + Math.abs(i - 2.5) * 1.5, x + Math.sin(i * 1.7) * 2, mb - 30 + (i % 3) * 3, "#3e2c1c", 1); }   // roots over the mouth
      boulder(ctx, c - 24, mb - 6, 9, 12, "#7a7466", 5, true); boulder(ctx, c + 25, mb - 8, 10, 13, "#7a7466", 6, true);
      boulder(ctx, c + 1, mb - 40, 20, 7, "#857e6e", 7, true);
      for (const [x, y, L, a] of [[c - 34, s - 34, 15, -2.5], [c + 38, s - 36, 15, -0.6], [c - 14, 22, 12, -2.2], [c + 14, 16, 12, -0.9], [12, s - 14, 13, -2.4], [s - 12, s - 14, 13, -0.7], [c + 30, 24, 11, -0.4], [c - 30, 28, 11, -2.7]]) fern(ctx, x, y, L, a, "#6a9a42");
      for (const [x, y] of [[c + 30, s - 22], [c + 34, s - 20], [c - 36, s - 24]]) { line(ctx, x, y, x, y - 3, "#d8ccb0", 1); ellipse(ctx, x, y - 3.5, 2.2, 1.2, "#b05a3a"); }   // toadstools
      // the nest of pods: up to six, filled = whole charges, the next one dimmer as it fills
      const ch = extra.ch == null ? 3 : Math.max(0, Math.min(6, extra.ch)), full = Math.floor(ch);
      ctx.strokeStyle = "#5a4024"; ctx.lineWidth = 1.2;
      ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI; ctx.moveTo(c + Math.cos(a) * 30, s - 9 + Math.sin(a) * 4); ctx.lineTo(c + Math.cos(a + 0.35) * 33, s - 11 + Math.sin(a + 0.35) * 5); } ctx.stroke();
      ellipse(ctx, c, s - 10, 30, 4.5, "rgba(60,44,24,.85)");
      for (let i = 0; i < 6; i++) { const x = c - 25 + i * 10, y = s - 13 + (i === 0 || i === 5 ? 1 : i === 1 || i === 4 ? -1 : -2); egg(ctx, x, y, 3.6, 4.8, i < full ? 1 : i === full ? ch - full : 0, col, t, i); }
      // a painted totem in the owner's colours
      const tx = 9, tb = s - 6;
      rrect(ctx, tx - 3, tb - 34, 6, 34, 2, org(ctx, tx, tb - 17, 10, "#6a5038"), "#24180c", 0.8);
      for (let k = 0; k < 3; k++) rrect(ctx, tx - 3.5, tb - 30 + k * 10, 7, 4, 1, col, shade(col, -0.6), 0.6);
      line(ctx, tx - 6, tb - 36, tx + 6, tb - 36, "#d8ceb4", 1.4); line(ctx, tx - 6, tb - 36, tx - 8, tb - 40, "#d8ceb4", 1); line(ctx, tx + 6, tb - 36, tx + 8, tb - 40, "#d8ceb4", 1);
      return smoke;
    }
    if (kind === "den") {
      // Primal Den: a rough lodge of lashed logs built against a mossy outcrop, roofed with turf and stretched hides; a
      // horned skull over the dark doorway, claw-gouged posts, gnawed bones and a hide on a drying frame
      forestPlot(ctx, s, col);
      ellipse(ctx, c + 16, s - 16, s * 0.46, 13, "rgba(0,0,0,.28)");
      for (const [x, y, rw, rh, sd] of [[c - 28, 30, 22, 22, 11], [c + 26, 26, 26, 24, 12], [c - 2, 18, 22, 18, 13]]) boulder(ctx, x, y, rw, rh, "#77715f", sd, true);
      const x = 8, w = s - 16, eave = 56, back = 32, h = 22, by = eave + h;
      // the roof: poles running back to the rock, turf along the top, hides thrown over
      ctx.beginPath(); ctx.moveTo(x - 3, eave + 1); ctx.lineTo(x + w + 3, eave + 1); ctx.lineTo(x + w - 8, back); ctx.lineTo(x + 8, back); ctx.closePath();
      ctx.fillStyle = org(ctx, c, back + 6, 44, "#5a4630"); ctx.fill(); ctx.strokeStyle = "#1e140a"; ctx.lineWidth = 1; ctx.stroke();
      for (let i = 0; i <= 9; i++) { const f = i / 9; line(ctx, x - 1 + f * (w + 2), eave + 1, x + 9 + f * (w - 18), back - 2, "#3a2816", 2.4); line(ctx, x - 1.6 + f * (w + 2), eave, x + 8.6 + f * (w - 18), back - 1, "rgba(200,160,110,.25)", 0.7); }
      for (let bx = x + 8; bx < x + w - 6; bx += 5) circle(ctx, bx, back + hash(bx, 2, 86) * 3, 3 + hash(bx, 3, 86) * 1.5, org(ctx, bx, back, 4, WD.moss));
      const hide = (hx, hy, hw, hh, base, painted) => {
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + hw * 0.5, hy - 3, hx + hw, hy + 1); ctx.lineTo(hx + hw + 2, hy + hh * 0.5); ctx.lineTo(hx + hw - 1, hy + hh);
        ctx.quadraticCurveTo(hx + hw * 0.5, hy + hh + 3, hx + 1, hy + hh); ctx.lineTo(hx - 2, hy + hh * 0.5); ctx.closePath();
        ctx.fillStyle = org(ctx, hx + hw / 2, hy + hh / 2, hw * 0.7, base); ctx.fill(); ctx.strokeStyle = "rgba(30,18,8,.7)"; ctx.lineWidth = 0.8; ctx.stroke();
        if (painted) for (let k = -1; k <= 1; k++) line(ctx, hx + hw / 2 + k * 3 - 2, hy + 3, hx + hw / 2 + k * 3 + 1, hy + hh - 3, col, 1.6);   // claw-stripes in the owner's colour
      };
      hide(x + 6, back + 6, 22, 14, "#8a6a44", false); hide(c - 9, back + 3, 20, 17, "#b09468", true); hide(x + w - 28, back + 8, 22, 13, "#6a5038", false);
      // front wall of upright logs, sharpened tops showing under the eave
      for (let lx = x, i = 0; lx < x + w; lx += 6, i++) {
        const top = eave - 3 - hash(i, 1, 87) * 4;
        const lg = ctx.createLinearGradient(lx, 0, lx + 6, 0); lg.addColorStop(0, "#8a6640"); lg.addColorStop(0.5, "#5e4428"); lg.addColorStop(1, "#2e1e10");
        ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(lx, by); ctx.lineTo(lx, top + 2); ctx.lineTo(lx + 3, top - 2); ctx.lineTo(lx + 6, top + 2); ctx.lineTo(lx + 6, by); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(20,12,4,.6)"; ctx.lineWidth = 0.7; ctx.stroke();
      }
      line(ctx, x, eave + 6, x + w, eave + 6, "#3a2a18", 1.6); line(ctx, x, by - 6, x + w, by - 6, "#3a2a18", 1.6);   // lashings
      // the doorway: a dark low arch, eyes shining in the gloom
      ctx.fillStyle = "#0c0806"; ctx.beginPath(); ctx.moveTo(c - 12, by); ctx.quadraticCurveTo(c - 13, eave + 2, c, eave); ctx.quadraticCurveTo(c + 13, eave + 2, c + 12, by); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#2a1c10"; ctx.lineWidth = 1.4; ctx.stroke();
      const eye = 0.5 + 0.5 * Math.sin(t * 0.9);
      if (work) {
        // researching: the den is full of beasts being trained, eyes burning in the dark and dust kicked out the door
        halo(ctx, c, by - 8, 13, "255,150,60", 0.18 + 0.08 * Math.sin(t * 4));
        for (const [ex, ey, k] of [[c - 3.5, by - 11, 0], [c - 7, by - 6, 1.7], [c + 5, by - 5, 3.1], [c + 1.5, by - 15, 4.6]]) {
          if ((t * 0.5 + k * 0.37) % 1 < 0.06) continue;                                  // a blink
          const g = 0.7 + 0.3 * Math.sin(t * 2 + k);
          for (const sd of [-1.5, 1.5]) { halo(ctx, ex + sd, ey, 2.6, "255,190,70", 0.5 * g); circle(ctx, ex + sd, ey, 0.9, `rgba(255,220,120,${g})`); }
        }
        for (let i = 0; i < 4; i++) { const life = (t * 0.8 + i / 4) % 1; circle(ctx, c - 8 + i * 5 + Math.sin(i * 3) * 2, by - 1 - life * 6, 1.5 + life * 4, `rgba(150,120,80,${0.45 * (1 - life)})`); }
      } else if (eye > 0.55) for (const ex of [c - 3.5, c + 3.5]) circle(ctx, ex, by - 11, 1, `rgba(240,180,70,${eye})`);
      for (const [gx, gy] of [[x + 10, eave + 10], [x + w - 20, eave + 9]]) for (let k = 0; k < 3; k++) line(ctx, gx + k * 3, gy, gx + k * 3 + 5, gy + 9, "rgba(230,205,160,.75)", 1);   // claw gouges
      // the horned skull over the door
      const sy = eave - 4;
      ctx.strokeStyle = "#e2d8bc"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(c + sd * 4, sy - 2); ctx.bezierCurveTo(c + sd * 12, sy - 6, c + sd * 15, sy - 12, c + sd * 11, sy - 17); ctx.stroke(); }
      ellipse(ctx, c, sy, 5.5, 5, "#e8dfc4", "#6a604a", 0.8); rrect(ctx, c - 3, sy + 2, 6, 5, 2, "#ddd2b4", "#6a604a", 0.7);
      for (const sd of [-1, 1]) circle(ctx, c + sd * 2.2, sy - 0.5, 1.4, "#1a120a");
      // a hide on a drying frame, painted with the owner's claw-mark
      const fx = s - 16, fb = s - 6;
      line(ctx, fx - 9, fb, fx - 7, fb - 24, "#4a3420", 1.8); line(ctx, fx + 9, fb, fx + 7, fb - 24, "#4a3420", 1.8); line(ctx, fx - 10, fb - 22, fx + 10, fb - 22, "#4a3420", 1.6);
      ctx.beginPath(); ctx.moveTo(fx - 7, fb - 21); ctx.quadraticCurveTo(fx, fb - 23, fx + 7, fb - 21); ctx.quadraticCurveTo(fx + 6, fb - 12, fx + 4, fb - 5); ctx.lineTo(fx - 4, fb - 5); ctx.quadraticCurveTo(fx - 6, fb - 12, fx - 7, fb - 21); ctx.closePath();
      ctx.fillStyle = org(ctx, fx, fb - 13, 9, "#c4a87a"); ctx.fill(); ctx.strokeStyle = "#5a4020"; ctx.lineWidth = 0.7; ctx.stroke();
      for (let k = -1; k <= 1; k++) line(ctx, fx + k * 2.6 - 1, fb - 18, fx + k * 2.6 + 1.4, fb - 8, col, 1.6);
      for (let k = 0; k < 4; k++) line(ctx, fx - 7, fb - 21 + k * 4, fx - 9, fb - 22 + k * 4, "#3a2a18", 0.6);
      for (const [bx, byy, a] of [[c - 26, s - 8, 0.4], [c + 4, s - 5, -0.6], [c + 16, s - 9, 1.2]]) { ctx.save(); ctx.translate(bx, byy); ctx.rotate(a); line(ctx, -5, 0, 5, 0, "#e0d8c0", 2); for (const [ex, ey] of [[-5, -1.1], [-5, 1.1], [5, -1.1], [5, 1.1]]) circle(ctx, ex, ey, 1.4, "#e0d8c0"); ctx.restore(); }
      banner(ctx, 7, s - 5, 32, col, t, 8);
      return smoke;
    }
    if (kind === "moonwell") {
      // Moonwell: a ring of carved stones round a pool of liquid moonlight beneath a slender shrine arch; ripples cross
      // the pool, light rises from it, and the stones' runes glow in the owner's colour
      forestPlot(ctx, s, col);
      const py = c + 16, prx = 29, pry = 16, pulse = 0.6 + 0.4 * Math.sin(t * 1.4), rc = mix(col, "#ffffff", 0.3);
      ellipse(ctx, c + 8, py + 6, prx + 12, pry + 8, "rgba(0,0,0,.25)");
      // the shrine arch behind the pool, a silver crescent and a team-coloured gem hung from its apex
      const ab = py - pry - 3, ah = 40;
      for (const sd of [-1, 1]) {
        const px = c + sd * 17;
        rrect(ctx, px - 4, ab - 3, 8, 4, 1, "#cfc8b6", "#6d6553", 0.7);
        const pg = ctx.createLinearGradient(px - 3, 0, px + 3, 0); pg.addColorStop(0, "#f2eee2"); pg.addColorStop(1, "#9a927e");
        ctx.fillStyle = pg; ctx.fillRect(px - 2.6, ab - ah, 5.2, ah - 3); ctx.strokeStyle = "rgba(60,55,40,.6)"; ctx.lineWidth = 0.7; ctx.strokeRect(px - 2.6, ab - ah, 5.2, ah - 3);
        for (let k = 0; k < 6; k++) circle(ctx, px + Math.sin(k * 1.9 + sd) * 2.6, ab - 6 - k * 5, 1.4, k % 2 ? WD.leaf : WD.leafLt);   // ivy
      }
      ctx.strokeStyle = "#6d6553"; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.moveTo(c - 20, ab - ah + 1); ctx.quadraticCurveTo(c, ab - ah - 16, c + 20, ab - ah + 1); ctx.stroke();
      ctx.strokeStyle = "#ebe6d8"; ctx.lineWidth = 3.8; ctx.stroke();
      const my = ab - ah - 2;
      line(ctx, c, my - 6, c, my, "rgba(220,220,230,.7)", 0.6);
      crescent(ctx, c, my + 4, 5, "#e8eef8");
      halo(ctx, c, my + 4, 9, "200,215,255", 0.3 + 0.2 * pulse);
      circle(ctx, c + 1, my + 9, 1.6, mix(col, "#ffffff", 0.25), shade(col, -0.5), 0.5);
      // carved stones round the rim: back ones first, then the pool, then the front ones
      const block = (a, i) => {
        const bx = c + Math.cos(a) * (prx + 6), byy = py + Math.sin(a) * (pry + 5);
        ellipse(ctx, bx + 1, byy + 1, 6, 2.4, "rgba(0,0,0,.25)");
        wall3(ctx, bx - 4.5, byy - 8, 9, 8, "#d8d2c2", "#8f8774", false);
        ctx.fillStyle = "#ece8dc"; ctx.beginPath(); ctx.moveTo(bx - 4.5, byy - 8); ctx.lineTo(bx + 4.5, byy - 8); ctx.lineTo(bx + 3.5, byy - 11); ctx.lineTo(bx - 3.5, byy - 11); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(60,55,40,.6)"; ctx.lineWidth = 0.6; ctx.stroke();
        rune(ctx, bx, byy - 4, 2.2, rc, i, 0.55 + 0.45 * Math.sin(t * 1.4 + i * 0.8));
      };
      const ang = Array.from({ length: 10 }, (_, i) => -Math.PI / 2 + (i + 0.5) / 10 * TAU);
      ang.forEach((a, i) => { if (Math.sin(a) < 0) block(a, i); });
      // the pool: a pale stone kerb, then deep water brightening to silver at the heart
      ellipse(ctx, c, py, prx + 3, pry + 2.5, "#cfc8b6", "#6d6553", 1);
      const wg = ctx.createRadialGradient(c - 4, py - 2, 1, c, py, prx);
      wg.addColorStop(0, `rgba(240,246,255,${0.9 + 0.1 * pulse})`); wg.addColorStop(0.35, "#9ab8e8"); wg.addColorStop(0.8, "#34508a"); wg.addColorStop(1, "#1a2a50");
      ellipse(ctx, c, py, prx, pry, wg);
      ctx.save(); ctx.beginPath(); ctx.ellipse(c, py, prx, pry, 0, 0, TAU); ctx.clip();
      for (let i = 0; i < 3; i++) { const r = (t * 0.35 + i / 3) % 1; ellipse(ctx, c, py, prx * r, pry * r, null, `rgba(235,242,255,${(1 - r) * 0.55})`, 0.9); }
      crescent(ctx, c + 6, py - 3, 4, "rgba(255,255,255,.85)");                                       // the moon reflected
      ctx.restore();
      // light rising from the pool, motes drifting up through it
      const lg = ctx.createLinearGradient(0, py - 70, 0, py);
      lg.addColorStop(0, "rgba(200,220,255,0)"); lg.addColorStop(1, `rgba(210,225,255,${0.16 + 0.08 * pulse})`);
      ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(c - prx * 0.8, py); ctx.lineTo(c - 8, py - 70); ctx.lineTo(c + 8, py - 70); ctx.lineTo(c + prx * 0.8, py); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 8; i++) { const life = (t * 0.22 + i / 8) % 1, mx = c + Math.sin(i * 2.3 + t * 0.6) * (prx * 0.7 * (1 - life * 0.6)), myy = py - life * 60; circle(ctx, mx, myy, 1.1 + (i % 2) * 0.5, i % 3 ? `rgba(225,235,255,${Math.sin(life * Math.PI) * 0.9})` : alpha(rc, Math.sin(life * Math.PI) * 0.9)); }
      if (work) {
        // calling a caster: the pool brims with light, a column of motes pours upward and a figure of moonlight rises
        // out of the water as it nears completion (researching: a ring of runes turns over the pool instead)
        halo(ctx, c, py, prx + 8, "220,235,255", 0.35 + 0.15 * Math.sin(t * 3));
        moteSwirl(ctx, c, py - 4, prx * 0.6, pry * 0.5, 10, t * 1.6, "230,240,255", col, 56);
        if (isResearch(extra.qk)) for (let i = 0; i < 5; i++) { const a = t * 0.9 + i * TAU / 5; rune(ctx, c + Math.cos(a) * 20, py - 26 + Math.sin(a) * 6, 2.4, rc, i, 0.7 + 0.3 * Math.sin(t * 2 + i)); }
        else { const p = qFrac(extra, t); ctx.save(); ctx.beginPath(); ctx.rect(c - 20, py - 60, 40, 60); ctx.clip(); lightFigure(ctx, c, py + 2 - p * 8, 22, p, "225,235,255", t); ctx.restore(); }
      }
      ang.forEach((a, i) => { if (Math.sin(a) >= 0) block(a, i); });
      return smoke;
    }
    if (kind === "nightbower") {
      // Nightshade Bower, where Veilblades are trained: a dome of black-barked boughs bent together and grown over with
      // dusky foliage and night-blooming moonflowers under a silver crescent; the doorway is pure shadow behind a gauzy
      // veil of the owner's colour, eyes glinting in the dark. Working: the veil draws aside, the flowers open wide and a
      // shadowy figure gathers inside among swirling violet motes (researching: runes circle the crescent instead)
      forestPlot(ctx, s, col);
      rrect(ctx, 2, 2, s - 4, s - 8, 6, "rgba(18,10,30,.4)");                                           // the plot lies in its own dusk
      const pulse = 0.6 + 0.4 * Math.sin(t * 1.3), vc = mix(col, "#c8a8ff", 0.4), dy = s - 13, dw = 70, top = dy - 74;
      // back trees: crooked black trunks under violet-shadowed crowns
      for (const [tx, ty, r, sd] of [[12, 0, 18, 71], [s - 11, -6, 19, 73]]) {
        root3(ctx, tx + (tx < c ? 6 : -6), ty + r + 46, tx, ty + 4, 8, tx < c ? 6 : -6, "#2a2230", 3);
        circle(ctx, tx + r * 0.15, ty + r * 0.2, r, "rgba(8,4,14,.35)");
        for (let i = 0; i < 7; i++) { const a = hash(i, sd, 61) * TAU, d = r * 0.6 * hash(i, sd, 62); leafBlob(ctx, tx + Math.cos(a) * d, ty + Math.sin(a) * d * 0.8, r * (0.4 + 0.2 * hash(i, sd, 63)), "#6a5a8a", "#2e2648", "#120c1e"); }
        for (let k = 0; k < 3; k++) { const fx = tx - r * 0.5 + hash(k, sd, 64) * r, fy = ty - r * 0.4 + hash(k, sd, 65) * r * 0.8; circle(ctx, fx, fy, 1.3, `rgba(235,225,255,${0.5 + 0.4 * Math.sin(t * 1.7 + k + sd)})`); }   // a few blooms open up there too
      }
      ellipse(ctx, c + 10, dy + 1, dw / 2 + 10, 10, "rgba(0,0,0,.35)");
      // the dome: a pointed teardrop of dark leaves over bent black ribs
      const domeP = () => { ctx.beginPath(); ctx.moveTo(c - dw / 2, dy); ctx.bezierCurveTo(c - dw / 2 - 4, dy - 34, c - 14, top + 6, c, top); ctx.bezierCurveTo(c + 14, top + 6, c + dw / 2 + 4, dy - 34, c + dw / 2, dy); ctx.closePath(); };
      domeP();
      const dg = ctx.createLinearGradient(c - dw / 2, top, c + dw / 2, dy); dg.addColorStop(0, "#4a5a5a"); dg.addColorStop(0.5, "#26303a"); dg.addColorStop(1, "#110c1c");
      ctx.fillStyle = dg; ctx.fill(); ctx.strokeStyle = "#08060c"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.save(); domeP(); ctx.clip();
      for (let i = 0; i < 44; i++) {                                                                    // leaf masses, lit from the top-left
        const u = hash(i, 5, 74), v = hash(i, 6, 74), lx = c - dw / 2 + u * dw, ly = top + 4 + v * (dy - top - 6);
        leafBlob(ctx, lx, ly, 3 + hash(i, 7, 74) * 3, u + v < 0.8 ? "#5e7a6a" : "#3a4a52", "#26323a", "#0e0a16");
      }
      for (let i = 0; i < 60; i++) { const lx = c - dw / 2 + hash(i, 1, 76) * dw, ly = top + 6 + hash(i, 2, 76) * (dy - top - 8); ellipse(ctx, lx, ly, 1.6, 0.8, hash(i, 3, 76) < 0.5 ? "rgba(130,160,150,.4)" : "rgba(8,6,14,.45)"); }   // single leaves
      ctx.restore();
      for (const k of [-0.62, -0.25, 0.25, 0.62]) {                                                      // the bent boughs, meeting at the crown
        ctx.beginPath(); ctx.moveTo(c + k * dw * 0.82, dy + 1); ctx.quadraticCurveTo(c + k * dw * 0.95, top + 12, c, top + 2);
        ctx.strokeStyle = "#15101a"; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = "rgba(140,120,150,.35)"; ctx.lineWidth = 0.8; ctx.stroke();
      }
      // moonflowers: pale five-petalled blooms that glow; they open wide while the bower works
      const open = work ? 1 : 0.55 + 0.15 * pulse;
      for (let i = 0; i < 9; i++) {
        const fx = c - dw * 0.38 + hash(i, 8, 75) * dw * 0.76, fy = top + 14 + hash(i, 9, 75) * (dy - top - 34), r = (2.2 + hash(i, 3, 75)) * (0.6 + 0.4 * open);
        if (Math.abs(fx - c) < 12 && fy > dy - 36) continue;                                            // not over the doorway
        halo(ctx, fx, fy, r * 2.6, "210,190,255", 0.25 * open);
        for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + i; ellipse(ctx, fx + Math.cos(a) * r * 0.6, fy + Math.sin(a) * r * 0.6, r * 0.62, r * 0.42, "#efe8ff"); }
        circle(ctx, fx, fy, r * 0.32, vc);
      }
      // the doorway: a pointed arch of shadow, eyes glinting in it
      const door = () => { ctx.beginPath(); ctx.moveTo(c - 12, dy); ctx.lineTo(c - 12, dy - 18); ctx.quadraticCurveTo(c - 12, dy - 30, c, dy - 36); ctx.quadraticCurveTo(c + 12, dy - 30, c + 12, dy - 18); ctx.lineTo(c + 12, dy); ctx.closePath(); };
      door(); ctx.fillStyle = "#07040c"; ctx.fill(); ctx.strokeStyle = "#2a2232"; ctx.lineWidth = 2.4; ctx.stroke();
      if (work) {
        ctx.save(); door(); ctx.clip();
        halo(ctx, c, dy - 12, 20, "150,110,230", 0.45 + 0.15 * Math.sin(t * 3));
        if (!isResearch(extra.qk)) lightFigure(ctx, c, dy - 1, 24, qFrac(extra, t), "150,120,220", t);
        ctx.restore();
      }
      for (let i = 0; i < 2; i++) {                                                                     // pairs of violet eyes that blink now and then
        if ((t * 0.31 + i * 0.47) % 1 < 0.07 || (work && i === 0)) continue;
        const ex = c + (i ? 4 : -4), ey = dy - (i ? 12 : 22);
        circle(ctx, ex - 1.5, ey, 0.75, "#c8a0ff"); circle(ctx, ex + 1.5, ey, 0.75, "#c8a0ff");
      }
      // the veil: gauze in the owner's colour hanging over the doorway; gathered to the sides while it works
      const sway = Math.sin(t * 1.1) * 1.2;
      if (!work) {
        ctx.save(); door(); ctx.clip();
        ctx.beginPath(); ctx.moveTo(c - 13, dy - 40); ctx.lineTo(c + 13, dy - 40); ctx.lineTo(c + 12 + sway, dy - 1);
        for (let k = 0; k <= 6; k++) ctx.lineTo(c + 12 - k * 4 + sway * (1 - k / 6), dy - 1 - (k % 2) * 3);
        ctx.closePath(); ctx.fillStyle = alpha(col, 0.36); ctx.fill();
        for (let k = -2; k <= 2; k++) line(ctx, c + k * 4.5, dy - 34, c + k * 4.5 + sway * 0.6, dy - 3, alpha(mix(col, "#ffffff", 0.3), 0.3), 0.8);
        ctx.restore();
      } else for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(c + sd * 12, dy - 22); ctx.quadraticCurveTo(c + sd * 9, dy - 10, c + sd * 12.5, dy); ctx.lineTo(c + sd * 14, dy); ctx.lineTo(c + sd * 13.5, dy - 22); ctx.closePath();
        ctx.fillStyle = alpha(col, 0.8); ctx.fill();
      }
      for (let i = 0; i < 6; i++) {                                                                     // night-blooming strands drooping over the arch
        const u = (i + 0.5) / 6, ax = c - 13 + u * 26, ay = dy - 37 + Math.abs(u - 0.5) * 22, len = 5 + hash(i, 4, 77) * 6, sw = Math.sin(t * 1.2 + i) * 0.8;
        line(ctx, ax, ay, ax + sw, ay + len, "#1e2a22", 0.7);
        for (let k = 1; k <= 3; k++) circle(ctx, ax + sw * k / 3, ay + len * k / 3, 1 - k * 0.12, k % 2 ? "#b890e8" : "#e0d0ff");
      }
      // the silver crescent finial at the crown with a gem in the owner's colour
      line(ctx, c, top + 2, c, top - 8, "#2a2232", 1.6);
      halo(ctx, c, top - 13, 10, "200,210,255", 0.25 + 0.2 * pulse);
      crescent(ctx, c, top - 13, 5.5, "#e8eef8");
      circle(ctx, c + 1.5, top - 8, 1.7, mix(col, "#ffffff", 0.2), shade(col, -0.5), 0.5);
      if (work && isResearch(extra.qk)) for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * TAU / 5; rune(ctx, c + Math.cos(a) * 14, top - 12 + Math.sin(a) * 5, 2.2, vc, i, 0.6 + 0.35 * Math.sin(t * 2 + i)); }
      // nightshade shrubs either side of the door, heavy with dark berries, and a pale stone step into the shadow
      for (const [bx, sd] of [[c - 26, 76], [c + 27, 77]]) {
        leafBlob(ctx, bx, dy - 2, 7, "#4a5a4a", "#22302a", "#0c1010");
        for (let k = 0; k < 5; k++) circle(ctx, bx - 4 + hash(k, sd, 78) * 8, dy - 5 + hash(k, sd, 79) * 6, 1.1, k % 2 ? "#4a2a6a" : "#6a3a90", "#140a1e", 0.4);
        for (let k = 0; k < 2; k++) { const fx = bx - 3 + k * 6, fy = dy - 6 + k * 3; for (let p = 0; p < 5; p++) { const a = p / 5 * TAU; ellipse(ctx, fx + Math.cos(a) * 1, fy + Math.sin(a) * 1, 1.1, 0.7, "#b890e8"); } }
      }
      rrect(ctx, c - 10, dy - 1, 20, 4, 1.5, "#8a8494", "#3a3444", 0.7);
      // fireflies of violet light drifting round the bower; a swirl of motes into the doorway while it works
      for (let i = 0; i < 7; i++) {
        const life = (t * 0.12 + i / 7) % 1, a = i * 2.4 + t * 0.4, mx = c + Math.cos(a) * (dw * 0.55) * (0.6 + 0.4 * Math.sin(i + t * 0.3)), my = dy - 10 - life * 50 + Math.sin(a * 2) * 4;
        circle(ctx, mx, my, 1 + (i % 2) * 0.4, `rgba(200,170,255,${Math.sin(life * Math.PI) * 0.85})`);
      }
      if (work) moteSwirl(ctx, c, dy - 14, 16, 7, 9, t, "200,170,255", col, 20);
      return smoke;
    }
    if (kind === "eyrie" || kind === "mooneyrie") {
      // Skyroot Eyrie: a gnarled tree growing out of a tall rock pinnacle, huge woven nests in its crown and on the
      // ledges, perches lashed out over the drop with streamers in the owner's colour, feathers drifting down.
      // The moon-blessed eyrie is the same roost grown magical: moonstone bursting from the rock, silvered leaves, a
      // shaft of moonlight, floating runes and glowing moth cocoons hung from the limbs
      const moon = kind === "mooneyrie", pulse = 0.6 + 0.4 * Math.sin(t * 1.5), mc = mix(col, "#d8e6ff", 0.55);
      forestPlot(ctx, s, col);
      if (moon) halo(ctx, c, s - 34, s * 0.62, "150,190,255", 0.2 + 0.06 * pulse);
      ellipse(ctx, c + 26, s - 18, 38, 12, "rgba(0,0,0,.3)");
      if (moon) {
        const mg = ctx.createLinearGradient(0, -90, 0, s - 10);
        mg.addColorStop(0, "rgba(200,220,255,0)"); mg.addColorStop(1, `rgba(200,220,255,${0.14 + 0.06 * pulse})`);
        ctx.fillStyle = mg; ctx.beginPath(); ctx.moveTo(c - 12, -90); ctx.lineTo(c + 12, -90); ctx.lineTo(c + 40, s - 10); ctx.lineTo(c - 40, s - 10); ctx.closePath(); ctx.fill();
      }
      // the pinnacle: columnar rock narrowing upward, ledges and moss
      const pb = s - 10, pt = 6;
      ctx.beginPath(); ctx.moveTo(c - 34, pb);
      for (let k = 1; k <= 8; k++) { const u = k / 8, e = Math.pow(u, 0.7); ctx.lineTo(c - 34 + e * 21 + (hash(k, 1, 79) - 0.5) * 6, pb - u * (pb - pt)); }
      ctx.lineTo(c + 12, pt + 2);
      for (let k = 7; k >= 0; k--) { const u = k / 8, e = Math.pow(u, 0.7); ctx.lineTo(c + 32 - e * 20 + (hash(k, 2, 79) - 0.5) * 6, pb - u * (pb - pt)); }
      ctx.closePath();
      const rg = ctx.createLinearGradient(c - 30, 0, c + 30, 0); rg.addColorStop(0, moon ? "#a8acb8" : "#a29a86"); rg.addColorStop(0.45, moon ? "#6e7484" : "#6e6656"); rg.addColorStop(1, "#2c2a26");
      ctx.fillStyle = rg; ctx.fill(); ctx.strokeStyle = "rgba(18,16,12,.8)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); ctx.clip();
      for (let k = -3; k <= 3; k++) line(ctx, c + k * 6, pb, c + k * 3.4, pt, "rgba(20,18,14,.3)", 1);
      for (const [ly, lx, lw] of [[pb - 18, c - 26, 18], [pb - 40, c + 4, 16], [pb - 58, c - 14, 12], [26, c - 4, 14]]) { line(ctx, lx, ly, lx + lw, ly - 1, "rgba(230,220,200,.35)", 1.4); line(ctx, lx, ly + 2, lx + lw, ly + 1, "rgba(20,18,14,.45)", 1); for (let k = 0; k < 3; k++) circle(ctx, lx + 3 + k * lw / 3, ly - 1.5, 1.8, WD.moss); }
      ctx.restore();
      for (const [x, y, rw, rh, sd] of [[c - 34, pb - 4, 10, 8, 21], [c + 32, pb - 3, 9, 7, 22], [c - 24, pb - 30, 7, 9, 23], [c + 20, pb - 52, 6, 8, 24], [c - 16, 22, 6, 7, 25]]) boulder(ctx, x, y, rw, rh, moon ? "#868c9a" : "#7a7466", sd, true);
      // the tree: roots gripping the rock, a crooked bole and limbs reaching out over the drop
      const lc = moon ? "#8c98a8" : WD.bark;
      for (const [x1, y1, x2, y2, b] of [[c - 6, pt + 4, c - 18, 40, -5], [c + 6, pt + 4, c + 15, 46, 5], [c, pt + 4, c - 3, 30, 3]]) root3(ctx, x1, y1, x2, y2, 5, b, lc, 1.5);
      root3(ctx, c, pt + 6, c + 4, -36, 13, -6, lc, 8);
      for (const [x1, y1, x2, y2, w, b] of [[c + 2, -26, c - 38, -40, 7, 6], [c + 4, -30, c + 40, -48, 7, -6], [c + 4, -34, c + 10, -66, 6, 4], [c - 2, -10, c - 34, -6, 5, -3]]) root3(ctx, x1, y1, x2, y2, w, b, lc, 1.5);
      const lt = moon ? "#c8d8f0" : WD.leafLt, lm = moon ? "#7a90b8" : WD.leaf, ld = moon ? "#2a3450" : WD.leafDk;
      for (const [lx, ly, r, sd] of [[c - 40, -46, 13, 1], [c + 42, -54, 14, 2], [c + 12, -72, 13, 3], [c - 16, -62, 10, 4], [c + 26, -64, 9, 5], [c - 38, -10, 8, 6]]) {   // wind-torn leaf masses
        circle(ctx, lx + 2, ly + 3, r * 0.95, "rgba(10,16,6,.3)");
        for (let k = 0; k < 6; k++) leafBlob(ctx, lx + (hash(k, sd, 97) - 0.5) * r * 1.3, ly + (hash(k, sd, 98) - 0.5) * r * 0.8, r * (0.4 + hash(k, sd, 99) * 0.25), lt, lm, ld);
      }
      // nests: a great one in the crown, smaller ones on a ledge and out on a limb
      nest3(ctx, c + 4, -38, 20, 7, col, 2);
      nest3(ctx, c + 22, pb - 42, 11, 4.5, col, 1);
      nest3(ctx, c - 32, -8, 10, 4, col, 0);
      // perches over the drop, streamers in the owner's colour
      for (const [x1, y1, x2, y2] of [[c - 16, pb - 24, c - 40, pb - 30], [c + 12, 28, c + 38, 22]]) {
        line(ctx, x1, y1, x2, y2, "#3a2816", 2.2); line(ctx, x1, y1 - 0.6, x2, y2 - 0.6, "rgba(200,160,110,.3)", 0.7);
        const sw = Math.sin(t * 3 + x2) * 2;
        ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x2, y2); ctx.quadraticCurveTo(x2 + 2 + sw, y2 + 5, x2 - 1 + sw * 1.5, y2 + 11); ctx.stroke();
      }
      // feathers drifting down
      for (let i = 0; i < 3; i++) {
        const life = (t * 0.12 + i / 3) % 1, fx = c - 30 + i * 28 + Math.sin(life * 9 + i) * 6, fy = -20 + life * (s + 10), fa = Math.sin(life * 9 + i) * 0.8;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(fa); ctx.globalAlpha = Math.min(1, (1 - life) * 3);
        ellipse(ctx, 0, 0, 1.4, 4, i === 1 ? alpha(col, 0.9) : "#ece4d0"); line(ctx, 0, -4, 0, 5, "#8a7a5a", 0.5); ctx.restore();
      }
      if (work) {
        // raising a flyer: the great nest glows with a hatching egg's warmth, down drifts thick from the crown and a
        // parent bird wheels round the tree
        const eg = 0.6 + 0.4 * Math.sin(t * 2.4);
        halo(ctx, c + 4, -40, 24, "255,220,150", 0.35 * eg);
        ellipse(ctx, c + 4, -42, 4.2, 5.2, org(ctx, c + 4, -42, 5, "#f4ead0"), "#7a6a4a", 0.6);
        halo(ctx, c + 4, -42, 7, moon ? "190,215,255" : "255,235,180", 0.6 * eg);
        line(ctx, c + 3, -45, c + 5, -42, `rgba(90,60,30,${0.4 + 0.4 * qFrac(extra, t)})`, 0.6);   // the shell starting to crack
        for (let i = 0; i < 4; i++) {
          const life = (t * 0.25 + i / 4) % 1, fx = c - 20 + i * 14 + Math.sin(life * 8 + i) * 7, fy = -30 + life * 70, fa = Math.sin(life * 8 + i) * 0.9;
          ctx.save(); ctx.translate(fx, fy); ctx.rotate(fa); ctx.globalAlpha = Math.sin(life * Math.PI);
          ellipse(ctx, 0, 0, 1, 2.6, i % 2 ? "#f6f0e2" : alpha(col, 0.85)); ctx.restore();
        }
        const ba = t * 0.9, bx = c + Math.cos(ba) * 46, byy = -56 + Math.sin(ba) * 12, wf = Math.sin(t * 9) * 3.5;
        ctx.strokeStyle = "#2a2018"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(bx - 6, byy - wf); ctx.quadraticCurveTo(bx - 3, byy - 2, bx, byy); ctx.quadraticCurveTo(bx + 3, byy - 2, bx + 6, byy - wf); ctx.stroke();
      }
      if (moon) {
        // moonstone bursting from the rock, glowing cocoons on silk from the limbs, runes adrift in the moonlight
        moonstone(ctx, c - 22, pb - 16, 9, t, 1); moonstone(ctx, c + 8, pb - 38, 8, t, 2); moonstone(ctx, c + 30, pb - 2, 7, t, 3); moonstone(ctx, c - 8, 24, 7, t, 4);
        for (const [x, y, L] of [[c - 22, -34, 14], [c + 30, -44, 12], [c - 30, -6, 10]]) {
          line(ctx, x, y, x, y + L, "rgba(220,230,255,.6)", 0.6);
          halo(ctx, x, y + L + 4, 8, "170,210,255", 0.3 + 0.2 * Math.sin(t * 2 + x));
          ellipse(ctx, x, y + L + 4, 2.8, 5, org(ctx, x, y + L + 4, 5, "#d8e4f8"), "#5a6a8a", 0.7);
        }
        for (let i = 0; i < 4; i++) { const a = t * 0.5 + i * TAU / 4; rune(ctx, c + Math.cos(a) * 36, 4 + Math.sin(a) * 10 + Math.sin(t * 1.3 + i) * 3 - i * 8, 3, mc, i, 0.6 + 0.35 * Math.sin(t * 1.7 + i)); }
      }
      return smoke;
    }
    if (kind === "thornwall") {
      // Thornwall: a living briar hedge called up out of the earth: gnarled woody canes twisting up through a lattice of
      // arching bramble stems armed with hooked thorns, serrated leaves and a few wild roses; sap glows in the owner's
      // colour along the canes and in the swelling buds. extra.wl (remaining life 1..0): it heaves up out of the ground
      // over the first moments; at the end it browns, sheds its leaves, droops and sinks back into the earth
      const wl = extra.wl, ez = (u) => u * u * (3 - 2 * u);
      const grow = ez(wl == null ? 1 : Math.min(1, (1 - wl) / 0.12)), wither = ez(wl == null ? 0 : Math.max(0, Math.min(1, 1 - wl / 0.2))), live = 1 - wither;
      const gy = s - 12, sg = mix(col, "#ffffff", 0.3), sgr = rgbOf(sg).join(",");
      const brown = ez(wl == null ? 0 : Math.max(0, Math.min(1, 1 - wl / 0.32)));         // it starts to brown a little before it sinks
      const stemC = mix("#465226", "#7a6440", brown), stemD = mix("#141a0a", "#2a1e10", brown), caneC = mix("#5a4a2c", "#5e4c34", brown), thornC = mix("#d8c890", "#9a8458", brown);
      const leafC = mix("#4e7a30", "#8a6a30", brown), leafL = mix("#7aa848", "#a88a48", brown);
      // torn earth heaped along its foot, there before the briar breaks through and after it has gone
      ellipse(ctx, c + 6, gy + 2, s * 0.52, 10, "rgba(0,0,0,.3)");
      ellipse(ctx, c, gy, s * 0.5, 10, org(ctx, c, gy - 2, 34, "#4a3a26"));
      for (let i = 0; i < 8; i++) ellipse(ctx, 5 + hash(i, 1, 88) * (s - 10), gy - 4 + hash(i, 2, 88) * 8, 2.6, 1.4, i % 2 ? "#2a2016" : "#6a5638");
      if (grow < 0.03 || wither > 0.98) return smoke;
      ctx.save();
      ctx.beginPath(); ctx.rect(-24, -70, s + 48, gy + 73); ctx.clip();                   // nothing shows below the ground line
      // it pushes up out of the earth (rising and stretching) as it is raised, and sinks back into it at the end
      ctx.translate(0, gy + (1 - grow) * 44 + wither * 52); ctx.scale(1, 0.55 + 0.45 * grow - wither * 0.15); ctx.translate(0, -gy);
      const wob = (k) => Math.sin(t * 1.2 + k * 1.7) * 1.4 * live;
      ellipse(ctx, c - 12, gy - 18, 21, 17, alpha(stemD, 0.9)); ellipse(ctx, c + 13, gy - 20, 20, 18, alpha(stemD, 0.9)); ellipse(ctx, c, gy - 34, 18, 15, alpha(stemD, 0.85));   // the dark heart
      // a hooked thorn: a curved spike swept back toward the stem's root
      const thorns = (pts, n, sz) => {
        ctx.beginPath();
        for (let j = 1; j < n; j++) {
          const u = j / n, p = pts(u), q = pts(u + 0.02), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, sd = j % 2 ? 1 : -1;
          const nx = -uy * sd, ny = ux * sd;
          ctx.moveTo(p[0] + ux * sz * 0.5, p[1] + uy * sz * 0.5);
          ctx.quadraticCurveTo(p[0] + nx * sz * 0.9, p[1] + ny * sz * 0.9, p[0] + nx * sz * 1.3 - ux * sz * 0.9, p[1] + ny * sz * 1.3 - uy * sz * 0.9);
          ctx.lineTo(p[0] - ux * sz * 0.5, p[1] - uy * sz * 0.5);
        }
        ctx.fillStyle = thornC; ctx.fill();
      };
      const leaves = (pts, k0, n) => {
        for (let j = 0; j < n; j++) {
          if (hash(k0, j, 91) < brown * 1.1) continue;                                        // shed as it withers
          const u = 0.2 + j * 0.6 / n + hash(k0, j, 92) * 0.1, p = pts(u), q = pts(u + 0.03), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + (j % 2 ? 0.9 : -0.9) + wither * 1.2;
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
          ctx.fillStyle = j % 3 ? leafC : leafL; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(2.5, -2.2, 6, 0); ctx.quadraticCurveTo(2.5, 2.2, 0, 0); ctx.fill();
          ctx.strokeStyle = "rgba(20,30,10,.5)"; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(0.5, 0); ctx.lineTo(5.5, 0); ctx.stroke();
          ctx.restore();
        }
      };
      // arching bramble stems (back layer darker), crossing one another so they knit into a lattice
      const arch = (k, front) => {
        const bx = 2 + hash(k, 1, 89) * (s - 4), toR = k % 2 ? 1 : -1, ex = Math.max(-6, Math.min(s + 6, bx + toR * (18 + hash(k, 4, 89) * 30)));
        const hgt = (front ? 34 : 44) + hash(k, 3, 89) * 14, mx = (bx + ex) / 2 + wob(k), my = gy - hgt * 1.3 + wither * hgt * 0.5, ey = gy - 2 - hash(k, 5, 89) * 10 + wither * 8;
        const pts = (u) => qpt(bx, gy, mx, my, ex, ey, u);
        ctx.beginPath(); ctx.moveTo(bx, gy); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.lineCap = "round";
        ctx.strokeStyle = stemD; ctx.lineWidth = front ? 3.4 : 3; ctx.stroke();
        ctx.strokeStyle = front ? stemC : mix(stemC, "#000000", 0.3); ctx.lineWidth = front ? 1.7 : 1.4; ctx.stroke();
        thorns(pts, 8, front ? 2.4 : 2);
        if (front) leaves(pts, k, 4);
        return pts;
      };
      for (let k = 0; k < 7; k++) arch(k, false);
      // the canes: gnarled woody stems twisting straight up, a thread of sap-light in the owner's colour inside each
      for (let i = 0; i < 4; i++) {
        const bx = 9 + i * (s - 18) / 3 + (hash(i, 7, 89) - 0.5) * 6, top = gy - 54 - hash(i, 8, 89) * 8 + wither * 18, tw = (i % 2 ? 1 : -1) * 5;
        const tx = bx + tw * 0.4 + wob(i + 9) + wither * tw * 1.4;
        const pts = (u) => [bx + Math.sin(u * 5 + i) * tw * (1 - u * 0.4) + (tx - bx) * u, gy - (gy - top) * u];
        ctx.beginPath(); for (let j = 0; j <= 10; j++) { const p = pts(j / 10); j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
        ctx.lineJoin = "round"; ctx.strokeStyle = stemD; ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = caneC; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = "rgba(230,210,160,.22)"; ctx.lineWidth = 0.8; ctx.translate(-0.9, 0); ctx.stroke(); ctx.translate(0.9, 0);
        if (live > 0.05) { ctx.strokeStyle = alpha(sg, (0.35 + 0.25 * Math.sin(t * 2 + i)) * live); ctx.lineWidth = 0.9; ctx.stroke(); }
        thorns(pts, 9, 2.8);
      }
      // front stems, leaves, buds and roses
      for (let k = 7; k < 13; k++) {
        const pts = arch(k, true);
        if (k % 2 && live > 0.05) {                                                         // a sap-bud swelling near the arch
          const p = pts(0.45 + hash(k, 6, 89) * 0.15), gl = (0.6 + 0.4 * Math.sin(t * 2.4 + k)) * live;
          halo(ctx, p[0], p[1], 6, sgr, 0.5 * gl);
          ellipse(ctx, p[0], p[1], 1.6, 2.2, sg, shade(col, -0.5), 0.5);
        }
      }
      for (const [fx, fy, k] of [[c - 17, gy - 26, 0], [c + 19, gy - 33, 1], [c + 1, gy - 44, 2], [c - 6, gy - 14, 3]]) {   // wild roses, closing and browning at the end
        const r = 2.3 * (1 - brown * 0.6);
        if (hash(k, 9, 93) < brown * 0.9) continue;
        for (let j = 0; j < 5; j++) { const a = j / 5 * TAU + k; ellipse(ctx, fx + Math.cos(a) * r, fy + Math.sin(a) * r * 0.8, r * 0.85, r * 0.65, mix("#f2dce4", "#a07a58", brown), "rgba(120,60,80,.35)", 0.4); }
        circle(ctx, fx, fy, 1.2, mix(sg, "#6a5030", brown));
      }
      ctx.restore();
      return smoke;
    }
    if (kind === "thornspitter") {
      // Stormbough (id thornspitter; this 2D art is still the older briar tower): a gnarled briar grown as a tower: a twisted woody stalk bristling with thorns, crowned by an armoured
      // seed-pod head that turns to its target and spits volleys of thorns; its sap veins glow in the owner's colour
      const by = s - 8, top = 10, f = extra.face || 0, fire = shotAge < 0.35 ? 1 - shotAge / 0.35 : (extra.fl & 2) && (t * 3) % 1 < 0.3 ? 0.6 : 0;
      ellipse(ctx, c + 12, by - 1, 26, 8, "rgba(0,0,0,.3)");
      ellipse(ctx, c, by - 2, 22, 8, org(ctx, c, by - 4, 22, "#5a4a30"), "#2a2014", 1);
      for (const [x2, b] of [[c - 22, 3], [c + 22, -3], [c - 12, 2], [c + 14, -2]]) root3(ctx, c + (x2 < c ? -5 : 5), by - 4, x2, by + 2 - Math.abs(x2 - c) * 0.1, 5, b, "#4a3a24", 1.2);
      trunk3(ctx, c, by - 3, 16, by - 3 - top);
      for (const [kx, ky] of [[-5, by - 12], [4, by - 22], [-3, by - 30]]) { ctx.fillStyle = "#2e1e10"; ctx.beginPath(); ctx.ellipse(c + kx, ky, 1.8, 2.6, 0, 0, TAU); ctx.fill(); }   // knots
      const vc = mix(col, "#ffffff", 0.35);
      ctx.strokeStyle = alpha(vc, 0.55 + 0.3 * Math.sin(t * 2)); ctx.lineWidth = 1;
      for (const k of [-2.5, 2]) { ctx.beginPath(); ctx.moveTo(c + k, by - 6); ctx.bezierCurveTo(c + k * 1.6, by - 16, c - k * 0.6, by - 24, c + k * 0.5, top + 4); ctx.stroke(); }   // glowing sap veins
      ctx.beginPath(); for (let k = 0; k <= 12; k++) { const y = by - 5 - k * (by - 5 - top) / 12, x = c + Math.sin(k * 0.8) * 7.5; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }   // a thorned vine spiralling the stalk
      ctx.strokeStyle = "#1e2a12"; ctx.lineWidth = 2.6; ctx.stroke(); ctx.strokeStyle = "#4a5a2c"; ctx.lineWidth = 1.2; ctx.stroke();
      for (let k = 1; k <= 11; k += 2) { const y = by - 5 - k * (by - 5 - top) / 12, a = k * 0.8, x = c + Math.sin(a) * 7.5, sd = Math.cos(a) > 0 ? 1 : -1; ctx.fillStyle = "#b8a878"; ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.lineTo(x + sd * 3.4, y - 2.4); ctx.lineTo(x, y + 1); ctx.fill(); }
      for (const [lx, ly, a] of [[c - 8, by - 16, -2.6], [c + 8, by - 26, -0.5]]) { ctx.fillStyle = org(ctx, lx, ly, 6, "#4e7034"); ctx.beginPath(); ctx.ellipse(lx + Math.cos(a) * 4, ly + Math.sin(a) * 2, 5.5, 2.2, a, 0, TAU); ctx.fill(); }
      // the head: sepals (alternate ones dyed), spines, the scaled pod and the mouth, ordered by which way it faces
      const P = turretP(c, top - 4, f), sq = 1 + fire * 0.12;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; ctx.fillStyle = i % 2 ? shade(col, -0.15) : "#3e5a30"; ctx.beginPath(); ctx.ellipse(c + Math.cos(a) * 9, top + 3 + Math.sin(a) * 3.4, 7, 2.8, a, 0, TAU); ctx.fill(); }
      const mouth = () => {
        const b = rbar(ctx, P, 6, 15 - fire * 2, 0, 0, 3.6, "#6a5a36", "#241a0c");
        circle(ctx, b[0], b[1], 4.2, "#3a2a14", "#120a04", 0.9); circle(ctx, b[0], b[1], 2.6, "#0e0804"); circle(ctx, b[0], b[1], 1.6, alpha(vc, 0.55 + 0.45 * fire));
        for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; line(ctx, b[0] + Math.cos(a) * 3.2, b[1] + Math.sin(a) * 3.2, b[0] + Math.cos(a) * 5, b[1] + Math.sin(a) * 5, "#d4c8a0", 0.9); }
      };
      const spines = (front) => { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if ((Math.sin(a) >= 0) === front) line(ctx, c + Math.cos(a) * 11, top - 4 + Math.sin(a) * 9, c + Math.cos(a) * 15.5, top - 4 + Math.sin(a) * 12.5, "#d4c8a0", 1.3); } };
      if (Math.sin(f) < 0) mouth();
      spines(false);
      ctx.save(); ctx.translate(c, top - 4); ctx.scale(sq, 1 / sq);              // the pod swells as it spits
      ellipse(ctx, 0, 0, 12.5, 10.5, org(ctx, 0, 0, 11, "#5f6e3a"), "#1e2a12", 1.2);
      ctx.strokeStyle = "rgba(20,30,10,.55)"; ctx.lineWidth = 0.8;
      for (let r = 0; r < 3; r++) { ctx.beginPath(); for (let k = 0; k < 5; k++) { const x = -9 + k * 4.5 + (r % 2) * 2.2, y = -6 + r * 4.5; ctx.moveTo(x + 2.4, y); ctx.arc(x, y, 2.4, 0, Math.PI); } ctx.stroke(); }   // armour scales
      ctx.restore();
      spines(true);
      if (Math.sin(f) >= 0) mouth();
      if (fire > 0) {                                                    // a spray of thorns and a puff of green spit
        const m = P(16, 0, 0);
        halo(ctx, m[0], m[1], 8, "170,240,120", 0.6 * fire);
        for (let k = 0; k < 3; k++) { const d = 18 + (1 - fire) * 26 + k * 5, a = (k - 1) * 0.12, p1 = P(d, Math.sin(a) * d, 0), p2 = P(d + 4, Math.sin(a) * (d + 4), 0); line(ctx, p1[0], p1[1], p2[0], p2[1], "#e8dcb0", 1.2); }
      }
      banner(ctx, 7, s - 4, 22, col, t, 6);
      return smoke;
    }
    if (kind === "watcher") {
      // Quillspire: a gnarled, armoured thorn-pod squatting on clawed root legs, its crown a quiver of long barbed quills
      // cocked at the sky (they lean toward the flier it is tracking). The quills it has just loosed are stubs that
      // regrow before the next volley. A slit-pupilled eye glows in the pod's face and slowly scans round (it is a
      // detector), with two smaller eyes beside it; the seams of its bark armour glow with the owner's colour
      const by = s - 8, f = extra.face || 0, py = 33, ic = mix(col, "#ffcc70", 0.4), seam = mix(col, "#ffffff", 0.3);
      const cd = (window.GAME_DATA && GAME_DATA.buildings.watcher && GAME_DATA.buildings.watcher.cd) || 0.8;
      const fire = shotAge < 0.18 ? 1 - shotAge / 0.18 : 0, regrow = Math.min(1, shotAge / (cd * 0.8));
      ellipse(ctx, c + 12, by - 1, 24, 7, "rgba(0,0,0,.3)");
      ellipse(ctx, c, by - 2, 18, 6, org(ctx, c, by - 3, 18, "#4e4030"));
      // clawed root legs gripping the earth, the back ones first
      const legs = [[-20, -2, 4], [20, -1, -4], [-12, 3, 3], [13, 3, -3], [-4, 5, 2], [5, 5, -2]];
      for (const [dx, dy, b] of legs.slice(0, 2)) root3(ctx, c + dx * 0.3, py + 8, c + dx, by + dy - 4, 5, b, "#3e3424", 1.4);
      // the pod: a squat, tapering bulb of overlapping bark plates
      const pod = () => { ctx.beginPath(); ctx.moveTo(c - 10, py + 13); ctx.bezierCurveTo(c - 19, py + 6, c - 17, py - 10, c - 8, py - 15); ctx.lineTo(c + 8, py - 15); ctx.bezierCurveTo(c + 17, py - 10, c + 19, py + 6, c + 10, py + 13); ctx.closePath(); };
      ctx.save(); ctx.translate(c, py + 13); ctx.scale(1 + fire * 0.06, 1 - fire * 0.06); ctx.translate(-c, -py - 13);   // it flinches as it looses a volley
      pod(); ctx.fillStyle = org(ctx, c, py - 2, 18, "#4c4a2e"); ctx.fill(); ctx.strokeStyle = "#141408"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.save(); pod(); ctx.clip();
      for (let r = 0; r < 5; r++) {                                                         // armour plates, row by row, glowing seams between
        const yy = py - 13 + r * 6;
        ctx.strokeStyle = alpha(seam, 0.35 + 0.25 * Math.sin(t * 1.8 + r)); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c - 20, yy + 5); ctx.quadraticCurveTo(c, yy + 8, c + 20, yy + 5); ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const x = c - 17 + k * 6.5 + (r % 2) * 3.2;
          ctx.fillStyle = org(ctx, x, yy + 2, 4.5, r % 2 ? "#5c5836" : "#4a4a2c"); ctx.beginPath(); ctx.moveTo(x - 3.4, yy); ctx.quadraticCurveTo(x, yy - 1.5, x + 3.4, yy); ctx.quadraticCurveTo(x + 3, yy + 4.5, x, yy + 5.5); ctx.quadraticCurveTo(x - 3, yy + 4.5, x - 3.4, yy); ctx.fill();
          ctx.strokeStyle = "rgba(16,16,6,.6)"; ctx.lineWidth = 0.6; ctx.stroke();
        }
      }
      ctx.fillStyle = "rgba(255,240,200,.08)"; ctx.fillRect(c - 18, py - 16, 9, 30);           // light catching the left flank
      ctx.restore();
      for (const [x, y, sd] of [[c - 16, py - 4, -1], [c - 17, py + 4, -1], [c + 16, py - 5, 1], [c + 17, py + 3, 1], [c - 12, py + 10, -1], [c + 12, py + 10, 1]]) {   // hooked barbs on the flanks
        ctx.fillStyle = "#d8cca0"; ctx.beginPath(); ctx.moveTo(x, y - 1.4); ctx.quadraticCurveTo(x + sd * 4, y - 1.5, x + sd * 5.5, y - 4); ctx.lineTo(x, y + 1.4); ctx.closePath(); ctx.fill();
      }
      // the eyes: a big slit-pupilled one in the pod's face scanning slowly round, two small ones beside it
      const eye = (ex, ey, rx, ry, k, main) => {
        const shut = (t * 0.21 + k * 0.37) % 1 < 0.035;
        ellipse(ctx, ex, ey, rx + 1.4, ry + 1.4, "#24200e");                                   // the bark lids
        if (shut) { line(ctx, ex - rx, ey, ex + rx, ey, "#6a6040", 0.9); return; }
        halo(ctx, ex, ey, rx * 2.6, rgbOf(ic).join(","), main ? 0.35 + 0.12 * Math.sin(t * 2) : 0.3);
        ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, TAU); ctx.clip();
        const lk = Math.sin(t * 0.5 + k) * 0.8 + Math.cos(f) * 0.3, lx = ex + lk * rx * 0.45, ly = ey + Math.sin(t * 0.37 + k) * ry * 0.25;
        const ig = ctx.createRadialGradient(lx, ly, 0.3, lx, ly, ry * 1.4); ig.addColorStop(0, mix(ic, "#ffffff", 0.55)); ig.addColorStop(0.55, ic); ig.addColorStop(1, shade(col, -0.55));
        ctx.fillStyle = ig; ctx.fillRect(ex - rx, ey - ry, rx * 2, ry * 2);
        ellipse(ctx, lx, ly, main ? 0.9 : 0.5, ry * 0.85, "#0a0604");                        // the slit pupil
        if (main) circle(ctx, lx - 1.6, ly - 1, 0.7, "rgba(255,255,255,.85)");
        ctx.restore();
      };
      eye(c, py + 1, 5.6, 3, 0, true); eye(c - 9.5, py + 6, 2, 1.2, 1, false); eye(c + 9.5, py + 5, 2, 1.2, 2, false);
      ctx.restore();
      for (const [dx, dy, b] of legs.slice(2)) root3(ctx, c + dx * 0.4, py + 10, c + dx, by + dy - 4, 4.5, b, "#4a3e2a", 1.2);
      for (let i = 0; i < 5; i++) circle(ctx, c - 10 + i * 5, py + 13 + (i % 2), 2.2, org(ctx, c - 10 + i * 5, py + 13, 2.2, WD.moss));   // moss round its foot
      // the quiver: a dark socket at the crown, the quills fanned skyward and leaning toward its quarry
      const lean = Math.cos(f) * 0.22, fore = Math.sin(f), qy = py - 15;
      ellipse(ctx, c, qy, 9, 3.4, "#1a160a", "#0a0804", 0.8);
      halo(ctx, c, qy, 9, rgbOf(seam).join(","), 0.3 + 0.15 * Math.sin(t * 2.2));
      const quill = (i) => {
        const u = (i - 4) / 4, a = -Math.PI / 2 + u * 0.68 + lean + Math.sin(i * 2.3) * 0.05, loosed = i >= 3 && i <= 5;
        const L = (27 + (1 - Math.abs(u)) * 9 + (i % 2) * 3 - (fore < 0 ? 0 : fore * 4)) * (loosed ? 0.12 + 0.88 * regrow : 1);
        const x0 = c + u * 6.5, y0 = qy + Math.abs(u) * 1.5, x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L;
        // a long needle, thick at the root and tapering to a hardened, barbed point
        const nx = -Math.sin(a), ny = Math.cos(a);
        ctx.beginPath(); ctx.moveTo(x0 + nx * 1.5, y0 + ny * 1.5); ctx.lineTo(x1, y1); ctx.lineTo(x0 - nx * 1.5, y0 - ny * 1.5); ctx.closePath();
        ctx.fillStyle = i % 2 ? "#e2d6ae" : "#cbbf94"; ctx.fill(); ctx.strokeStyle = "rgba(30,24,10,.8)"; ctx.lineWidth = 0.6; ctx.stroke();
        line(ctx, x0 + (x1 - x0) * 0.35 - nx * 1, y0 + (y1 - y0) * 0.35 - ny * 1, x0 + (x1 - x0) * 0.35 + nx * 1, y0 + (y1 - y0) * 0.35 + ny * 1, "#4a3e24", 0.7);   // a dark band
        line(ctx, x0 + (x1 - x0) * 0.78, y0 + (y1 - y0) * 0.78, x1, y1, "#3a1810", 1);         // the dark tip
        line(ctx, x0 + (x1 - x0) * 0.86, y0 + (y1 - y0) * 0.86, x0 + (x1 - x0) * 0.8 + nx * 1.8, y0 + (y1 - y0) * 0.8 + ny * 1.8, "#3a1810", 0.7);   // barb
        line(ctx, x0, y0, x0 + Math.cos(a) * 2, y0 + Math.sin(a) * 2, alpha(seam, 0.7), 1.8);   // the glowing socket of each quill
      };
      for (let i = 0; i < 9; i += 2) quill(i);
      for (let i = 1; i < 9; i += 2) quill(i);
      if (fire > 0) {                                                                          // a volley leaving the crown
        halo(ctx, c + lean * 20, qy - 16, 12, "230,240,180", 0.6 * fire);
        for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + lean + (k - 1) * 0.12, d = 26 + (1 - fire) * 30; line(ctx, c + Math.cos(a) * d, qy + Math.sin(a) * d, c + Math.cos(a) * (d + 7), qy + Math.sin(a) * (d + 7), "#efe4c0", 1.4); }
      }
      banner(ctx, 7, s - 4, 22, col, t, 6);
      return smoke;
    }
    return courtBuilding(ctx, kind, col, s, t, extra, smoke);      // bloom bulb
  }

  // ---- turrets in three-quarter view. turretP(cx, cy, f) maps turret space (x forward along the facing f, y to its
  // right, z up) onto the screen, so guns foreshorten as they swing toward or away from the viewer
  function turretP(cx, cy, f) {
    const cf = Math.cos(f), sf = Math.sin(f);
    return (x, y, z) => [cx + cf * x - sf * y, cy + (sf * x + cf * y) * 0.62 - z];
  }
  function rbox(ctx, P, f, x0, x1, y0, y1, z0, z1, col) {
    // a box in turret space: the side faces turned toward the viewer, then the top, shaded for light from the top-left
    const cf = Math.cos(f), sf = Math.sin(f);
    const quad = (q, fill) => { ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 0.8; ctx.stroke(); };
    for (const [a, b, nx, ny] of [[[x1, y0], [x1, y1], cf, sf], [[x0, y1], [x0, y0], -cf, -sf], [[x1, y1], [x0, y1], -sf, cf], [[x0, y0], [x1, y0], sf, -cf]]) {
      if (ny <= 0.01) continue;                                           // faces turned away from the viewer
      quad([P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1)], shade(col, nx > 0 ? -0.2 - 0.3 * nx : -0.15 + 0.15 * -nx));
    }
    quad([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(col, 0.15));
  }
  function rbar(ctx, P, x0, x1, y, z, r, col, dark) {
    // a round bar (a barrel) along turret x, with a highlight along its top; returns the screen point of its end
    const a = P(x0, y, z), b = P(x1, y, z);
    line(ctx, a[0], a[1], b[0], b[1], dark, r * 2 + 1, "butt");
    line(ctx, a[0], a[1], b[0], b[1], col, r * 1.4, "butt");
    line(ctx, a[0], a[1] - r * 0.45, b[0], b[1] - r * 0.45, "rgba(255,255,255,.3)", Math.max(0.5, r * 0.4), "butt");
    return b;
  }
  function concordTower3(ctx, kind, col, s, t, extra, smoke) {
    // the Concord's defence towers: real masonry towers with the gun mounted on top, turning to extra.face
    const c = s / 2, f = extra.face || 0, cf = Math.cos(f), sf = Math.sin(f);
    if (kind === "tower") {
      // Gatling Tower: a round fieldstone tower with a crenellated top; on a brass ring mount sits a crank-driven
      // six-barrel gatling with its ammunition drum, and a little boiler puffing behind
      const by = s - 6, r = 19, h = 30, top = by - h, firing = extra.fl & 2, spin = firing ? t * 30 : t * 0.4;
      ellipse(ctx, c + 16, by, r + 12, 9, "rgba(0,0,0,.28)");
      cyl3(ctx, c, by, r, h, "#958b7a", "#433c32", "#7a7062");
      ctx.strokeStyle = "rgba(30,26,20,.35)"; ctx.lineWidth = 0.8;
      for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.ellipse(c, by - k * 6, r, r * 0.42, 0, 0.05, Math.PI - 0.05); ctx.stroke(); }
      for (let k = 0; k < 5; k++) for (let i = 0; i < 6; i++) { const a = 0.3 + i * 0.5 + (k % 2) * 0.25; if (a > Math.PI - 0.15) continue; const px = c + Math.cos(a) * r, py = by - k * 6 + Math.sin(a) * r * 0.42; line(ctx, px, py, px, py - 6, "rgba(30,26,20,.28)", 0.7); }
      ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.ellipse(c, top + 7, r, r * 0.42, 0, 0.02, Math.PI - 0.02); ctx.stroke();   // regimental band
      ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(c, top + 5.6, r, r * 0.42, 0, 0.4, Math.PI - 0.4); ctx.stroke();
      // studded iron door and arrow slits
      ctx.beginPath(); ctx.moveTo(c - 5, by + 8); ctx.lineTo(c - 5, by - 3); ctx.arc(c, by - 3, 5, Math.PI, 0); ctx.lineTo(c + 5, by + 8); ctx.closePath();
      ctx.fillStyle = "#2c2a2a"; ctx.fill(); ctx.strokeStyle = "#111"; ctx.lineWidth = 1; ctx.stroke();
      rivets(ctx, [[c - 3, by - 2], [c + 3, by - 2], [c - 3, by + 3], [c + 3, by + 3]], C.ironLight);
      rrect(ctx, c - 11.5, top + 13, 2.2, 7, 1, "#16130f"); rrect(ctx, c + 9.5, top + 13, 2.2, 7, 1, "#16130f");
      // the fighting top: plank deck inside a ring of merlons
      ellipse(ctx, c, top, r - 3, (r - 3) * 0.42, "#5e4a32", "rgba(0,0,0,.5)", 0.8);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU + 0.13, mx = c + Math.cos(a) * (r - 1.5), my = top + Math.sin(a) * (r - 1.5) * 0.42;
        rrect(ctx, mx - 2.6, my - 5, 5.2, 6, 0.8, Math.sin(a) > 0 ? "#a39886" : "#8a806e", "#3a342b", 0.7);
      }
      flag3(ctx, c - r + 3, top - 2, 16, col, t);
      // the gun on its ring mount, parts drawn far to near so it turns convincingly
      cyl3(ctx, c, top - 1, 8, 6, C.brass, C.brassDark, C.brassLight);
      ellipse(ctx, c, top - 7, 8, 3.4, null, col, 1.6);
      const P = turretP(c, top - 12, f);
      const parts = [
        [P(-11, 0, 0)[1], () => {                                       // the boiler and its stack
          const b = P(-11, 0, -4); cyl3(ctx, b[0], b[1], 3.6, 9, C.copper, C.copperDark, "#e0a070");
          cyl3(ctx, b[0] + 1, b[1] - 9, 1.2, 5, "#3a2a22", "#1a110c"); smoke.push([b[0] + 1, b[1] - 14, firing ? 0.8 : 0.25]);
        }],
        [P(-1, -8, 0)[1], () => { const d = P(-1, -8.5, 2); circle(ctx, d[0], d[1], 4.6, metal(ctx, d[0] - 1, d[1] - 1, 4.6, C.iron, C.ironLight, C.ironDark), "#111", 0.9); circle(ctx, d[0], d[1], 1.4, C.brass); }],   // ammunition drum
        [P(-2, 8, 0)[1], () => {                                         // the hand crank
          const o = P(-2, 7.5, 2), ca = spin * 0.4, hnd = P(-2 + Math.cos(ca) * 4, 9.5, 2 + Math.sin(ca) * 4);
          circle(ctx, o[0], o[1], 1.6, C.brassDark); line(ctx, o[0], o[1], hnd[0], hnd[1], C.ironLight, 1.4); circle(ctx, hnd[0], hnd[1], 1.3, C.wood);
        }],
        [P(0, 0, 0)[1], () => { rbox(ctx, P, f, -7, 5, -5, 5, -3, 4.5, C.brass); const d = P(-1, 0, 4.6); ellipse(ctx, d[0], d[1], 2.6, 1.6, col, "rgba(0,0,0,.5)", 0.6); }],   // breech housing
        [P(14, 0, 0)[1], () => {                                         // six barrels round a spindle, spinning when firing
          const bs = [];
          for (let i = 0; i < 6; i++) { const a = spin + i / 6 * TAU; bs.push([Math.sin(a), Math.cos(a) * 2.5, 0.5 + Math.sin(a) * 2.5]); }
          bs.sort((p, q) => p[0] - q[0]);
          for (const [d, yy, zz] of bs) rbar(ctx, P, 5, 23, yy, zz, 0.85, d > 0 ? "#8a8c94" : "#5a5c62", "#16161a");
          for (const bx of [10, 20]) rbar(ctx, P, bx, bx + 1.6, 0, 0.5, 3.4, C.brass, C.brassDark);
          const m = rbar(ctx, P, 22, 24, 0, 0.5, 3.2, C.brassDark, "#2a1d0a");
          if (firing && Math.random() < 0.75) { const fp = P(27, 0, 0.5); circle(ctx, fp[0], fp[1], 7, "rgba(255,160,60,.3)"); circle(ctx, fp[0], fp[1], 3.6, "rgba(255,230,140,.95)"); }
          else circle(ctx, m[0], m[1], 1.6, "#111");
        }],
      ];
      parts.sort((p, q) => p[0] - q[0]);
      for (const p of parts) p[1]();
    } else if (kind === "cannontower") {
      // Cannon Tower: a squat square bastion of dressed stone, battered at the foot, with an armoured iron cupola
      // carrying one long rifled gun: heavy, dark and square where the gatling is round and brassy
      const x = 5, w = s - 10, front = 30, h = 26, top = 12, by = front + h;
      shadow3(ctx, x, top, w, front - top, 34);
      ctx.fillStyle = "#5e584e"; ctx.beginPath(); ctx.moveTo(x - 3, by + 1); ctx.lineTo(x + w + 3, by + 1); ctx.lineTo(x + w, by - 7); ctx.lineTo(x, by - 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1; ctx.stroke();
      wall3(ctx, x, front, w, h - 7, "#8f887a", "#544d42");
      quoins(ctx, x, front, w, h - 7);
      rrect(ctx, x, front + 2, w, 4, 0, col, "rgba(0,0,0,.45)", 0.6);          // regimental stripe
      for (const ex of [x + 12, x + w - 16]) { rrect(ctx, ex, front + 9, 4, 7, 1, "#15130f"); }   // gun loops
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(c - 5, front + 8); ctx.lineTo(c + 5, front + 8); ctx.lineTo(c + 5, front + 13); ctx.lineTo(c, front + 17); ctx.lineTo(c - 5, front + 13); ctx.closePath(); ctx.fill();   // shield
      ctx.strokeStyle = C.brass; ctx.lineWidth = 1; ctx.stroke();
      line(ctx, c - 2.5, front + 10, c + 2.5, front + 14, C.brassLight, 1); line(ctx, c + 2.5, front + 10, c - 2.5, front + 14, C.brassLight, 1);
      // the gun deck: flagstones within a parapet, corbels below the front edge
      rrect(ctx, x - 1, top, w + 2, front - top, 1, "#7a7466", "rgba(0,0,0,.65)", 1);
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 0.8; for (let yy = top + 5; yy < front; yy += 5) { ctx.beginPath(); ctx.moveTo(x + 4, yy); ctx.lineTo(x + w - 4, yy); ctx.stroke(); }
      rrect(ctx, x - 1, top - 4, w + 2, 5, 0.8, "#a29a8a", "#3e382f", 0.8);              // rear parapet
      for (const sx of [x - 1, x + w - 3]) rrect(ctx, sx, top - 2, 4, front - top, 0.8, "#9a9282", "#3e382f", 0.7);
      rrect(ctx, x - 2, front - 4, w + 4, 5, 0.8, "#aaa292", "#3e382f", 0.9);            // front parapet
      for (let bx = x + 2; bx < x + w - 2; bx += 7) rrect(ctx, bx, front + 1, 3, 2.4, 0.5, "#6a6458");   // corbels
      for (let i = 0; i < 3; i++) rrect(ctx, x + w - 12 + i * 3, top + 2, 2.4, 6, 1.2, C.brass, C.brassDark, 0.5);   // ready shells
      // the cupola and its gun; the barrel recoils into the mantlet after each shot
      const cx = c, cy = top + 11, dr = 12, rc = shotAge < 0.5 ? -6 * (1 - shotAge / 0.5) : 0;
      const P = turretP(cx, cy - 5, f);
      const gun = () => {
        rbox(ctx, P, f, 7, 12, -4.5, 4.5, -3.5, 3.5, "#3a3c42");
        rbar(ctx, P, 10 + rc, 30 + rc, 0, 0, 2.8, "#5a5c64", "#0d0d0f");
        for (const bx of [16, 23]) rbar(ctx, P, bx + rc, bx + 1.4 + rc, 0, 0, 3.3, "#3a3c42", "#0d0d0f");
        rbox(ctx, P, f, 29 + rc, 34 + rc, -3.4, 3.4, -3.2, 3.2, "#2c2d31");
        const m = P(34.2 + rc, 0, 0); circle(ctx, m[0], m[1], 1.8, "#050505");
      };
      if (sf < 0) gun();
      ellipse(ctx, cx, cy + 2, dr + 2, (dr + 2) * 0.42, "#2a2b30");
      const dg = ctx.createRadialGradient(cx - 4, cy - 8, 1, cx, cy - 2, dr + 2);
      dg.addColorStop(0, C.ironLight); dg.addColorStop(0.55, C.iron); dg.addColorStop(1, C.ironDark);
      ctx.fillStyle = dg; ctx.beginPath(); ctx.ellipse(cx, cy, dr, dr * 0.42, 0, 0, Math.PI); ctx.ellipse(cx, cy, dr, dr * 0.9, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#0d0d0f"; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(cx, cy, dr, dr * 0.42, 0, 0.05, Math.PI - 0.05); ctx.stroke();
      rivets(ctx, Array.from({ length: 7 }, (_, i) => { const a = 0.25 + i * 0.44; return [cx + Math.cos(a) * dr * 0.9, cy - 2.4 + Math.sin(a) * dr * 0.38]; }), C.ironLight);
      const hp = P(-4, 0, 9); ellipse(ctx, hp[0], hp[1], 3.6, 2, "#2a2b30", "#0d0d0f", 0.8);   // commander's hatch
      for (const sy of [-5, 5]) { const v = P(7.5, sy, 4); if (cf * sy * 0.62 + sf * 7.5 * 0.62 > -3) rrect(ctx, v[0] - 1.5, v[1] - 0.8, 3, 1.6, 0.5, "#0a0a0c"); }   // vision slits
      if (sf >= 0) gun();
      if (shotAge < 0.18) {
        const k = 1 - shotAge / 0.18, m = P(39, 0, 0);
        circle(ctx, m[0], m[1], 11 * k + 3, `rgba(255,170,70,${0.5 * k})`); circle(ctx, m[0], m[1], 5 * k + 2, `rgba(255,240,170,${k})`);
        for (const sd of [-1, 1]) { const q = P(36, sd * 7, 0); circle(ctx, q[0], q[1], 4 * k, `rgba(255,200,120,${0.6 * k})`); }
      }
      if (shotAge < 1.2) { const k = shotAge / 1.2, m = P(36 + k * 6, 0, k * 10); circle(ctx, m[0], m[1], 4 + k * 8, `rgba(200,195,185,${0.45 * (1 - k)})`); }   // the smoke of the shot
    } else {
      // Observation Tower: a tall tapering stone lookout with a railed gallery, a glazed lamp room whose beam sweeps
      // the ground, and a big brass telescope on the gallery panning across the horizon
      const by = s - 8, rb = 12, rt = 8.5, H = 64, ty = by - H, beam = t * 0.7;
      ellipse(ctx, c + 24, by - 1, 30, 8, "rgba(0,0,0,.26)");
      const drawBeam = () => {                                            // the lamp's beam sweeping the ground
        const L = 58, a0 = beam - 0.16, a1 = beam + 0.16, lx = c, ly = ty - 17;
        const p0 = [c + Math.cos(a0) * L, by + Math.sin(a0) * L * 0.62], p1 = [c + Math.cos(a1) * L, by + Math.sin(a1) * L * 0.62];
        const g = ctx.createLinearGradient(lx, ly, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2); g.addColorStop(0, "rgba(255,236,170,.4)"); g.addColorStop(1, "rgba(255,236,170,0.04)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.closePath(); ctx.fill();
        ellipse(ctx, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 9, 4, "rgba(255,236,170,.16)");
      };
      if (Math.sin(beam) < 0) drawBeam();
      cyl3(ctx, c, by + 2, 16, 6, "#7a7264", "#3a352d", "#8a8274");
      const g = ctx.createLinearGradient(c - rb, 0, c + rb, 0); g.addColorStop(0, "#bcb3a0"); g.addColorStop(0.45, "#8e8674"); g.addColorStop(1, "#3e382e");
      ctx.beginPath(); ctx.moveTo(c - rb, by - 4); ctx.lineTo(c - rt, ty); ctx.lineTo(c + rt, ty); ctx.lineTo(c + rb, by - 4); ctx.ellipse(c, by - 4, rb, rb * 0.42, 0, 0, Math.PI); ctx.closePath();
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = "rgba(30,26,20,.3)"; ctx.lineWidth = 0.7;
      for (let k = 1; k < 9; k++) { const yy = by - 4 - k * 7, rr = rb + (rt - rb) * (k * 7 / (H - 4)); ctx.beginPath(); ctx.ellipse(c, yy, rr, rr * 0.42, 0, 0.1, Math.PI - 0.1); ctx.stroke(); }
      for (const [wy, wx] of [[by - 22, -3], [by - 40, 2], [by - 54, -2]]) win3(ctx, c + wx - 1.8, wy, 3.6, 6, true);
      ctx.beginPath(); ctx.moveTo(c - 4, by + 1); ctx.lineTo(c - 4, by - 7); ctx.arc(c, by - 7, 4, Math.PI, 0); ctx.lineTo(c + 4, by + 1); ctx.closePath(); ctx.fillStyle = "#3a2614"; ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.ellipse(c, ty + 7, rt + 0.6, (rt + 0.6) * 0.42, 0, 0.05, Math.PI - 0.05); ctx.stroke();
      // gallery on corbels, the back rail first
      for (let i = 0; i < 7; i++) { const a = 0.25 + i * 0.44; line(ctx, c + Math.cos(a) * rt, ty + 3 + Math.sin(a) * 2, c + Math.cos(a) * 14, ty + Math.sin(a) * 5.5, "#5e584c", 1.6); }
      cyl3(ctx, c, ty + 1, 15, 2.5, "#9a927f", "#4e483c", "#b0a894");
      ctx.strokeStyle = "#2a2622"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(c, ty - 6, 14.5, 6, 0, Math.PI, TAU); ctx.stroke();
      // the lamp room: glazing in a brass frame, a copper cap, a pennant
      cyl3(ctx, c, ty - 1, 7.5, 12, "#f0d890", "#9a7a3a", "#f6e6b0");
      halo(ctx, c, ty - 7, 13, "255,225,150", 0.35 + 0.1 * Math.sin(t * 3));
      for (let k = -2; k <= 2; k++) line(ctx, c + k * 3, ty - 13, c + k * 3, ty - 1 + Math.cos(k * 0.5) * 2.5, C.brassDark, 0.9);
      ctx.fillStyle = "#4e7a6a"; ctx.beginPath(); ctx.moveTo(c - 10, ty - 13); ctx.quadraticCurveTo(c - 4, ty - 17, c, ty - 26); ctx.quadraticCurveTo(c + 4, ty - 17, c + 10, ty - 13); ctx.ellipse(c, ty - 13, 10, 4.2, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#7aa898"; ctx.beginPath(); ctx.moveTo(c - 10, ty - 13); ctx.quadraticCurveTo(c - 4, ty - 17, c, ty - 26); ctx.lineTo(c - 2, ty - 13); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(c, ty - 13, 10, 4.2, 0, 0, Math.PI); ctx.stroke();
      circle(ctx, c, ty - 26, 1.6, C.brass);
      flag3(ctx, c, ty - 26, 10, col, t);
      // the telescope on its tripod at the gallery rail, panning slowly
      const tp = turretP(c + 7, ty - 4, 0.6 + Math.sin(t * 0.25) * 1.1);
      const tb = tp(0, 0, -3); line(ctx, tb[0], tb[1] + 3, tb[0] - 2, tb[1] + 7, "#2a2420", 0.9); line(ctx, tb[0], tb[1] + 3, tb[0] + 2, tb[1] + 7, "#2a2420", 0.9);
      rbar(ctx, tp, -5, 11, 0, 0, 1.5, C.brass, C.brassDark); rbar(ctx, tp, -7, -5, 0, 0, 0.8, C.brassDark, "#2a1d0a"); rbar(ctx, tp, 9, 11.5, 0, 0, 2.1, C.brassLight, C.brassDark);
      // front rail
      ctx.strokeStyle = "#2a2622"; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(c, ty - 4, 14.5, 6, 0, 0, Math.PI); ctx.stroke();
      for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI, px = c + Math.cos(a) * 14.5; line(ctx, px, ty + 1 + Math.sin(a) * 6, px, ty - 4 + Math.sin(a) * 6, "#2a2622", 0.8); }
      if (Math.sin(beam) >= 0) drawBeam();
    }
  }
  function ruin3(ctx, kind, col, s, t, extra) {
    // neutral pre-faction ruins: weathered pale stone, bronze gone green, and a crystal or core that wakes in the
    // controlling player's colour (col is "#8a8a8a" while nobody holds it); extra.cp/cc2 show a capture in progress
    const c = s / 2, live = col !== "#8a8a8a", lc = live ? mix(col, "#ffffff", 0.35) : "#8a8a8a", lr = rgbOf(lc).join(","), pulse = 0.6 + 0.4 * Math.sin(t * 1.6);
    const capture = (cx, cy, rx) => {
      if (!(extra.cp > 0) || !extra.cc2) return;
      const k = Math.min(1, extra.cp / 100);
      ellipse(ctx, cx, cy, rx, rx * 0.42, null, "rgba(0,0,0,.45)", 4);
      ctx.strokeStyle = extra.cc2; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * 0.42, 0, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
      ctx.strokeStyle = alpha(extra.cc2, 0.3); ctx.lineWidth = 6; ctx.stroke();
    };
    // a cracked flagstone pad with tufts of grass between the stones
    ellipse(ctx, c, s - 20, c - 2, (c - 2) * 0.62, "#8a8476", "#4a463c", 1);
    ctx.strokeStyle = "rgba(40,36,28,.4)"; ctx.lineWidth = 0.8;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * 9, s - 20 + Math.sin(a) * 5.6); ctx.lineTo(c + Math.cos(a) * (c - 3), s - 20 + Math.sin(a) * (c - 3) * 0.62); ctx.stroke(); }
    ellipse(ctx, c, s - 20, 18, 11, null, "rgba(40,36,28,.4)", 0.8);
    for (let i = 0; i < 7; i++) { const a = hash(i, s, 95) * TAU, d = 10 + hash(i, s, 96) * (c - 14), gx = c + Math.cos(a) * d, gy = s - 20 + Math.sin(a) * d * 0.62; for (let k = -1; k <= 1; k++) line(ctx, gx, gy, gx + k * 1.4, gy - 3, "#5a7034", 0.8); }
    if (kind === "spire") {
      // Ancient Spire: a slender four-sided obelisk of pale stone banded in old bronze, holding a crystal lens aloft in
      // a bronze claw; awake, the lens burns in the holder's colour and throws a soft beacon over the land
      capture(c, s - 20, c - 6);
      const by = s - 18, H = 70, w0 = 9, w1 = 5, top = by - H;
      ellipse(ctx, c + 20, by, 22, 7, "rgba(0,0,0,.28)");
      if (live) {                                                         // the beacon's light pooled on the ground
        const bg = ctx.createRadialGradient(c, by - 4, 2, c, by - 4, c + 6); bg.addColorStop(0, `rgba(${lr},${0.2 + 0.2 * pulse})`); bg.addColorStop(1, `rgba(${lr},0)`);
        ellipse(ctx, c, by - 4, c + 6, (c + 6) * 0.55, bg);
      }
      rrect(ctx, c - 15, by - 4, 30, 7, 1.5, "#a29a88", "#4a463c", 0.9);    // stepped plinth
      rrect(ctx, c - 12, by - 9, 24, 6, 1.5, "#b4ac9a", "#4a463c", 0.9);
      // two visible faces of the obelisk, lit from the left
      ctx.beginPath(); ctx.moveTo(c - w0, by - 8); ctx.lineTo(c - w1, top); ctx.lineTo(c, top - 2); ctx.lineTo(c, by - 6); ctx.closePath(); ctx.fillStyle = "#c8c0ac"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(c, by - 6); ctx.lineTo(c, top - 2); ctx.lineTo(c + w1, top); ctx.lineTo(c + w0, by - 8); ctx.closePath(); ctx.fillStyle = "#857e6c"; ctx.fill();
      ctx.strokeStyle = "rgba(30,28,22,.75)"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(c - w0, by - 8); ctx.lineTo(c - w1, top); ctx.lineTo(c, top - 2); ctx.lineTo(c + w1, top); ctx.lineTo(c + w0, by - 8); ctx.stroke();
      line(ctx, c, by - 6, c, top - 2, "rgba(255,255,255,.25)", 0.7);
      for (let k = 1; k < 4; k++) { const yy = by - 8 - k * H / 4, ww = w0 + (w1 - w0) * k / 4; ctx.fillStyle = "#6a7a5a"; ctx.beginPath(); ctx.moveTo(c - ww - 0.6, yy + 1); ctx.lineTo(c, yy + 2.6); ctx.lineTo(c + ww + 0.6, yy + 1); ctx.lineTo(c + ww + 0.6, yy - 1.6); ctx.lineTo(c, yy); ctx.lineTo(c - ww - 0.6, yy - 1.6); ctx.closePath(); ctx.fill(); }   // verdigris bronze bands
      for (let k = 0; k < 4; k++) { const yy = by - 16 - k * 13; rune(ctx, c - 3.2, yy, 1.8, live ? lc : "#5e584a", k, live ? 0.6 + 0.4 * Math.sin(t * 2 - k) : 0.7); }   // glyphs climbing the stone, waking with it
      for (let k = 0; k < 6; k++) circle(ctx, c + 3 + Math.sin(k * 2.1) * 2, by - 10 - k * 3.4, 1.2, k % 2 ? WD.moss : WD.mossDk);   // creeping moss
      // the bronze claw and the lens
      const ly = top - 9;
      for (const sd of [-1, 1]) { ctx.strokeStyle = "#5a6a48"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(c + sd * w1, top + 1); ctx.quadraticCurveTo(c + sd * 9, ly + 2, c + sd * 4, ly - 6); ctx.stroke(); ctx.strokeStyle = "rgba(200,220,170,.35)"; ctx.lineWidth = 0.7; ctx.stroke(); }
      if (live) {                                                         // a pale beacon rising from the lens
        halo(ctx, c, ly, 20, lr, 0.45 + 0.2 * pulse);
        const vg = ctx.createLinearGradient(0, ly - 60, 0, ly); vg.addColorStop(0, `rgba(${lr},0)`); vg.addColorStop(1, `rgba(${lr},${0.25 + 0.1 * pulse})`);
        ctx.fillStyle = vg; ctx.beginPath(); ctx.moveTo(c - 3, ly - 4); ctx.lineTo(c - 9, ly - 60); ctx.lineTo(c + 9, ly - 60); ctx.lineTo(c + 3, ly - 4); ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(c, ly - 9); ctx.lineTo(c + 5, ly); ctx.lineTo(c, ly + 6); ctx.lineTo(c - 5, ly); ctx.closePath();
      const cg = ctx.createLinearGradient(c - 5, ly - 9, c + 5, ly + 6);
      if (live) { cg.addColorStop(0, "#ffffff"); cg.addColorStop(0.45, lc); cg.addColorStop(1, shade(col, -0.45)); } else { cg.addColorStop(0, "#c8ccd0"); cg.addColorStop(1, "#4e5258"); }
      ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = live ? shade(col, -0.6) : "#2a2c30"; ctx.lineWidth = 0.9; ctx.stroke();
      line(ctx, c, ly - 9, c, ly + 6, "rgba(255,255,255,.4)", 0.6);
      if (live) for (let i = 0; i < 3; i++) { const r = ((t * 0.5 + i / 3) % 1); ellipse(ctx, c, ly, 6 + r * 16, (6 + r * 16) * 0.4, null, `rgba(${lr},${(1 - r) * 0.5})`, 1); }   // pulses of sight
      return;
    }
    // Relic Engine: an overgrown ancient machine-shrine: a bronze core in a stone cradle girdled by a great ring; held, the
    // core glows in the holder's colour, the ring turns, a piston nods and motes rise as it yields its tribute
    capture(c, s - 20, c - 4);
    const by = s - 20, cy = by - 22, rot = live ? t * 0.6 : 0.35;
    ellipse(ctx, c + 18, by + 4, 24, 8, "rgba(0,0,0,.28)");
    // the stone cradle: a low drum between two weathered pylons
    cyl3(ctx, c, by + 6, 17, 9, "#a29a86", "#4e483c", "#b4ac98");
    for (const sd of [-1, 1]) { const px = c + sd * 16 - 4; rrect(ctx, px, by - 10, 8, 14, 1, "#9a927e", "#4a463c", 0.8); ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(px + 5, by - 9, 2.4, 12); rrect(ctx, px - 1, by - 13, 10, 4, 1, "#b4ac98", "#4a463c", 0.8); }
    // the piston at the back, nodding while the engine runs
    const pl = live ? 4 + Math.sin(t * 2) * 4 : 1;
    rrect(ctx, c + 9, cy - 16 - pl, 3, 18 + pl, 1, "#6a7a5a", "#2a3220", 0.7); rrect(ctx, c + 7.5, cy - 18 - pl, 6, 3, 1, "#8a9a6a", "#2a3220", 0.6);
    // the great ring: back half, core, front half
    const ring = (front) => {
      ctx.strokeStyle = "#3e4a32"; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.ellipse(c, cy, 17, 7, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); ctx.stroke();
      ctx.strokeStyle = "#7a8a5a"; ctx.lineWidth = 2.6; ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = rot + i / 8 * TAU, sn = Math.sin(a); if ((sn >= 0) !== front) continue; circle(ctx, c + Math.cos(a) * 17, cy + sn * 7, 1.6, live ? lc : "#4a5240", "#1a2010", 0.5); }   // studs on the turning ring
    };
    ring(false);
    if (live) halo(ctx, c, cy, 18, lr, 0.4 + 0.2 * pulse);
    const kg = ctx.createRadialGradient(c - 3, cy - 4, 1, c, cy, 9);
    if (live) { kg.addColorStop(0, "#ffffff"); kg.addColorStop(0.4, lc); kg.addColorStop(1, shade(col, -0.5)); } else { kg.addColorStop(0, "#9aa08a"); kg.addColorStop(1, "#2e3228"); }
    circle(ctx, c, cy, 8, kg, "#1a2010", 1);
    ctx.strokeStyle = "rgba(20,26,14,.6)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(c, cy, 8, 3, 0, 0, TAU); ctx.moveTo(c, cy - 8); ctx.lineTo(c, cy + 8); ctx.stroke();
    ring(true);
    // vines and moss reclaiming it
    for (const [x1, y1, x2, y2] of [[c - 20, by + 6, c - 12, cy - 4], [c + 18, by + 4, c + 15, cy + 2]]) { ctx.strokeStyle = "#2c3a1c"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2 + 6, (y1 + y2) / 2, x2, y2); ctx.stroke(); for (let k = 1; k < 5; k++) circle(ctx, x1 + (x2 - x1) * k / 5 + 2, y1 + (y2 - y1) * k / 5, 1.6, k % 2 ? WD.leaf : WD.leafLt); }
    for (let i = 0; i < 6; i++) circle(ctx, c - 15 + i * 6, by + 1 + (i % 2), 1.8, i % 2 ? WD.moss : WD.mossDk);
    if (live) for (let i = 0; i < 6; i++) { const life = (t * 0.3 + i / 6) % 1; circle(ctx, c + Math.sin(i * 2.2 + life * 4) * 8, cy - 8 - life * 34, 1.2, `rgba(${lr},${Math.sin(life * Math.PI) * 0.9})`); }   // tribute rising
  }

  // ---- working cues: drawn only while a building trains or researches (extra.fl bit 64; extra.qk = what it is making,
  // extra.qp = its progress 0..100). Each building has its own: lit interiors, moving machinery, gathering light
  function isResearch(k) { const D = window.GAME_DATA; return !!(k && D && D.upgrades && D.upgrades[k]); }
  function qFrac(extra, t) { return extra.qp != null && extra.qk ? Math.max(0.05, extra.qp / 100) : 0.35 + 0.3 * Math.sin(t * 0.4); }
  // the machine taking shape on a factory floor: a dark, backlit silhouette finished up to `p` (bottom up), the rest a
  // faint outline. fy is the floor line; about 22 px tall at sc 1
  function chassisSil(ctx, kind, cx, fy, sc, p, rim) {
    const shape = () => {
      ctx.beginPath();
      if (kind === "spider" || kind === "mite") {
        ctx.ellipse(0, -7, 8, 4.5, 0, 0, TAU); ctx.moveTo(6, -9); ctx.arc(9, -9, 3, 0, TAU); ctx.fill();
        ctx.beginPath(); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.moveTo((k - 1) * 3, -6); ctx.lineTo(sd * (7 + k * 2) + (k - 1) * 2, -13 + k); ctx.lineTo(sd * (10 + k * 2.5) + (k - 1) * 2, 0); }
        ctx.lineWidth = 1.6; ctx.stroke();
      } else if (kind === "walker") {
        ctx.roundRect(-7, -22, 14, 9, 2); ctx.rect(5, -20, 9, 2.6); ctx.arc(-2, -23, 3.5, Math.PI, 0); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-3, -13); ctx.lineTo(-6, -7); ctx.lineTo(-4, 0); ctx.moveTo(3, -13); ctx.lineTo(6, -7); ctx.lineTo(5, 0); ctx.lineWidth = 2.6; ctx.stroke();
      } else if (kind === "ironclad") {
        ctx.roundRect(-14, -8, 28, 8, 3); ctx.ellipse(-1, -10, 7, 3.6, 0, 0, TAU); ctx.rect(4, -12, 13, 2.4); ctx.fill();
      } else if (kind === "mortar") {
        ctx.roundRect(-11, -8, 22, 8, 3); ctx.fill(); ctx.beginPath(); ctx.moveTo(-1, -7); ctx.lineTo(6, -20); ctx.lineWidth = 6; ctx.stroke();
      } else if (kind === "gyro") {
        ctx.ellipse(0, -9, 9, 4.5, 0, 0, TAU); ctx.rect(6, -10, 9, 2); ctx.rect(-1, -18, 2, 6); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(-7, 0); ctx.moveTo(5, -4); ctx.lineTo(7, 0); ctx.lineWidth = 1.2; ctx.stroke();
      } else if (kind === "dropship" || kind === "dreadnought" || kind === "balloon") {
        ctx.ellipse(0, -15, 16, 6.5, 0, 0, TAU); ctx.roundRect(-6, -8, 12, 5, 1.5); ctx.moveTo(-16, -15); ctx.lineTo(-20, -21); ctx.lineTo(-20, -9); ctx.fill();
      } else { ctx.roundRect(-9, -12, 18, 12, 2); ctx.fill(); }
    };
    ctx.save(); ctx.translate(cx, fy); ctx.scale(sc, sc);
    ctx.fillStyle = ctx.strokeStyle = "rgba(20,12,6,.3)"; ctx.lineCap = "round"; shape();
    ctx.beginPath(); ctx.rect(-30, -26 * p, 60, 26 * p + 2); ctx.clip();
    ctx.fillStyle = ctx.strokeStyle = "#1a1008"; shape();
    if (rim) { ctx.translate(0.8, -0.6); ctx.fillStyle = ctx.strokeStyle = rim; ctx.globalAlpha = 0.35; shape(); }
    ctx.restore();
  }
  // a factory's assembly bay seen through its open doors while it works: hot light, a hook running along the crane
  // rail, the machine taking shape on the floor and the blue-white stutter of welding torches on it
  function assemblyBay(ctx, x, y, w, h, extra, t, sc) {
    const ig = ctx.createLinearGradient(0, y, 0, y + h);
    ig.addColorStop(0, "#3a2210"); ig.addColorStop(0.55, "#a85a24"); ig.addColorStop(1, "#ffc878");
    ctx.fillStyle = ig; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    for (let k = x + 5; k < x + w; k += 9) line(ctx, k, y, k, y + h, "rgba(50,24,8,.4)", 1.1, "butt");     // girders of the back wall
    line(ctx, x, y + 2.5, x + w, y + 2.5, "#24160a", 2, "butt");                                       // crane rail
    const hx = x + w / 2 + Math.sin(t * 0.8) * (w / 2 - 5), hl = h * (0.32 + 0.12 * Math.sin(t * 1.7));
    rrect(ctx, hx - 3, y + 1, 6, 3.5, 1, "#1a1008");
    line(ctx, hx, y + 4, hx, y + hl, "#1a1008", 0.8);
    ctx.beginPath(); ctx.arc(hx, y + hl + 2, 2, -Math.PI / 2, Math.PI * 0.9); ctx.strokeStyle = "#1a1008"; ctx.lineWidth = 1.2; ctx.stroke();
    const cx = x + w / 2 + Math.sin(t * 0.3) * w * 0.06;
    chassisSil(ctx, extra.qk, cx, y + h - 1.5, sc, qFrac(extra, t), "#ffd8a0");
    const ph = Math.floor(t * 6), on = (t * 6) % 1 < 0.6 && hash(ph, 3, 41) < 0.75;
    if (on) {                                                                                    // welding torch
      const wx = cx + (hash(ph, 1, 41) - 0.5) * 18 * sc, wy = y + h - 3 - hash(ph, 2, 41) * 12 * sc;
      halo(ctx, wx, wy, 8, "180,215,255", 0.85); circle(ctx, wx, wy, 1.2, "#ffffff");
      for (let k = 0; k < 3; k++) { const a = -0.5 - hash(ph, k + 5, 41) * 2.2; line(ctx, wx, wy, wx + Math.cos(a) * 4, wy - Math.sin(a) * 4 + 2, "rgba(255,230,160,.9)", 0.7); }
    }
    ctx.restore();
    line(ctx, x, y + h - 0.5, x + w, y + h - 0.5, "rgba(255,220,150,.55)", 1, "butt");                // light spilling over the sill
  }
  // a figure of gathering light (a Court unit being called), faint at first and brightening with progress p
  function lightFigure(ctx, x, by, h, p, rgb, t) {
    const a = 0.2 + 0.7 * p, bob = Math.sin(t * 2) * 0.6;
    halo(ctx, x, by - h * 0.5, h * 0.75, rgb, 0.3 * a);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = `rgba(${rgb},.85)`;
    ctx.beginPath(); ctx.arc(x, by - h * 0.86 + bob, h * 0.12, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - h * 0.13, by - h * 0.72 + bob); ctx.quadraticCurveTo(x - h * 0.2, by - h * 0.3, x - h * 0.17, by); ctx.lineTo(x + h * 0.17, by); ctx.quadraticCurveTo(x + h * 0.2, by - h * 0.3, x + h * 0.13, by - h * 0.72 + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(40,70,60,.45)"; ctx.lineWidth = 0.7; ctx.stroke();                     // a soft edge so it reads on bright light
    ctx.restore();
  }
  // motes of light spiralling round a point (Court working cue)
  function moteSwirl(ctx, x, y, rx, ry, n, t, rgb, col, rise) {
    for (let i = 0; i < n; i++) {
      const life = (t * 0.35 + i / n) % 1, a = t * 1.6 + i * TAU / n, r = 1 - life * 0.5;
      const px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r - life * (rise || 0), al = Math.sin(life * Math.PI);
      circle(ctx, px, py, 1 + (i % 3 === 0 ? 0.6 : 0), i % 4 === 0 && col ? alpha(col, al) : `rgba(${rgb},${al * 0.95})`);
    }
  }
  function leafSwirl(ctx, x, y, rx, ry, n, t, col) {
    for (let i = 0; i < n; i++) {
      const life = (t * 0.3 + i / n) % 1, a = t * 1.3 + i * TAU / n, px = x + Math.cos(a) * rx, py = y + Math.sin(a) * ry - life * 10;
      ctx.save(); ctx.translate(px, py); ctx.rotate(a * 2 + i); ctx.globalAlpha = Math.sin(life * Math.PI);
      ellipse(ctx, 0, 0, 2.2, 1, i % 3 === 0 ? mix(col, "#a8e080", 0.5) : i % 2 ? "#9ad070" : "#cfe890");
      ctx.restore();
    }
  }

  function building(ctx, kind, col, s, t, extra) {
    const smoke = [];
    extra = extra || {};
    const work = !!((extra.fl || 0) & 64);
    if (coopBuilding[kind]) return coopBuilding[kind](ctx, col, s, t, extra);       // co-op mission kinds
    // the faction buildings are drawn by the building set in buildings/ (B2: a detailed body baked once per kind,
    // colour and state, with a light animated layer over it); the older art below stays for the mission's neutral kinds
    if (typeof B2 !== "undefined" && B2.has(kind)) return B2.draw(ctx, kind, col, s, t, extra);
    if (kind === "mine") return buildingFlat(ctx, kind, col, s, t, extra);
    if (kind === "roost" || kind === "slipway") return bossBuilding(ctx, kind, col, s, t, extra);
    if (kind === "spire" || kind === "relic") {
      // neutral ruins, drawn squat like the Court's
      ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.82); ctx.translate(0, -s);
      ruin3(ctx, kind, col, s, t, extra);
      ctx.restore();
      return smoke;
    }
    if (kind === "bulb") return courtBuilding(ctx, kind, col, s, t, extra, smoke);
    if (["heartgrove", "lanternshroom", "glade", "sanctum", "shrine", "hollow", "den", "moonwell", "eyrie", "mooneyrie", "thornwall", "thornspitter", "watcher", "nightbower"].includes(kind)) {
      // drawn squat like the Concord's, so tall trees hide little behind them
      ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.82); ctx.translate(0, -s);
      courtBuilding3(ctx, kind, col, s, t, extra, smoke);
      ctx.restore();
      for (const p of smoke) p[1] = s - (s - p[1]) * 0.82;
      return smoke;
    }
    if (kind !== "watchtower") plot(ctx, s, col);
    TEAM = col;
    // everything that rises above the footprint is drawn a little squat so tall buildings hide less behind them
    const squat = kind !== "pump";
    if (squat) { ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.8); ctx.translate(0, -s); }

    if (kind === "tower" || kind === "cannontower" || kind === "watchtower") concordTower3(ctx, kind, col, s, t, extra, smoke);
    else if (kind === "hall") {
      // Victorian town hall: brick with stone dressings, portico with columns, mansard roof with dormers,
      // and a tall clock tower with a spire
      const x = 8, w = s - 16, top = 34, d = s - top - 10, h = 34, front = top + d - h;
      shadow3(ctx, x, top, w, d, 70);
      wall3(ctx, x, front, w, h, BR.brick, BR.brickDk);
      quoins(ctx, x, front, w, h);
      cornice(ctx, x, front + 15, w);                                        // string course between floors
      winRow(ctx, x + 6, front + 3, 26, 2, 6, 9, true); winRow(ctx, x + w - 32, front + 3, 26, 2, 6, 9, true);
      winRow(ctx, x + 6, front + 20, 26, 2, 6, 11, true); winRow(ctx, x + w - 32, front + 20, 26, 2, 6, 11, true);
      // hanging banners
      for (const bx of [x + 34, x + w - 40]) { rrect(ctx, bx, front + 3, 6, 18, 1, col, "rgba(0,0,0,.4)", 0.8); ctx.fillStyle = C.brass; ctx.beginPath(); ctx.moveTo(bx, front + 21); ctx.lineTo(bx + 3, front + 25); ctx.lineTo(bx + 6, front + 21); ctx.fill(); }
      // mansard roof with dormers
      const ridge = gable3(ctx, x, top - h, w, d, 10, BR.slate, BR.slateLt);
      for (const dx of [x + 12, x + w - 26]) {
        wall3(ctx, dx, front - 14, 14, 12, BR.stone, BR.stoneDk, false); win3(ctx, dx + 4, front - 12, 6, 9, true);
        ctx.fillStyle = BR.slate; ctx.beginPath(); ctx.moveTo(dx - 2, front - 14); ctx.lineTo(dx + 7, front - 22); ctx.lineTo(dx + 16, front - 14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = 0.8; ctx.stroke();
      }
      cornice(ctx, x, front, w);
      // portico: steps, columns, pediment
      const px = s / 2 - 22, pw = 44;
      rrect(ctx, px - 4, top + d - 4, pw + 8, 6, 1, BR.stone, BR.stoneDk, 0.8);
      for (let i = 0; i < 4; i++) { const cx = px + 4 + i * 12; rrect(ctx, cx, front + 4, 4, h - 8, 1, BR.marble, BR.marbleDk, 0.8); }
      rrect(ctx, px + 15, front + 12, 14, h - 16, 1, "#3a2614", "#1a1008", 0.8);       // doors
      if (work) {                                                                       // thrown open on the lit hall, a new hand stepping out
        rrect(ctx, px + 17, front + 13, 10, h - 17, 1, "#f2c878");
        const ex = px + 22 + Math.sin(t * 1.3) * 2; circle(ctx, ex, front + h - 11, 1.8, "#2a1a10"); ctx.fillStyle = "#2a1a10"; ctx.fillRect(ex - 1.8, front + h - 9.5, 3.6, 5.5);
      }
      rrect(ctx, px - 2, front - 1, pw + 4, 5, 1, BR.marble, BR.marbleDk, 0.8);
      ctx.fillStyle = BR.marble; ctx.beginPath(); ctx.moveTo(px - 3, front - 1); ctx.lineTo(px + pw / 2, front - 13); ctx.lineTo(px + pw + 3, front - 1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = BR.marbleDk; ctx.lineWidth = 1; ctx.stroke();
      circle(ctx, px + pw / 2, front - 6, 3, col);
      // clock tower rising through the roof
      const tx = s / 2 - 11, tw = 22, tb = ridge + 12, th = 40;
      stack3(ctx, smoke, x + 14, top - h + 6, 18); stack3(ctx, smoke, x + w - 14, top - h + 6, 18);
      wall3(ctx, tx, tb - th, tw, th, BR.brick, BR.brickDk);
      quoins(ctx, tx, tb - th, tw, th);
      cornice(ctx, tx, tb - th + 24, tw);
      circle(ctx, tx + tw / 2, tb - th + 13, 8, "#f1e8cc", C.brass, 2);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; line(ctx, tx + 11 + Math.cos(a) * 6, tb - th + 13 + Math.sin(a) * 6, tx + 11 + Math.cos(a) * 7, tb - th + 13 + Math.sin(a) * 7, "#333", 0.8); }
      line(ctx, tx + 11, tb - th + 13, tx + 11 + Math.cos(t / 20 - 1.57) * 4.5, tb - th + 13 + Math.sin(t / 20 - 1.57) * 4.5, "#111", 1.5);
      line(ctx, tx + 11, tb - th + 13, tx + 11 + Math.cos(t / 2 - 1.57) * 6.5, tb - th + 13 + Math.sin(t / 2 - 1.57) * 6.5, "#111", 1);
      win3(ctx, tx + 4, tb - th + 28, 5, 10, true, work); win3(ctx, tx + 13, tb - th + 28, 5, 10, true, work);   // the tower lit while it works
      if (work) halo(ctx, tx + 11, tb - th + 13, 14, "255,230,160", 0.3 + 0.1 * Math.sin(t * 2));                // the clock face glows
      // belfry + spire
      rrect(ctx, tx - 2, tb - th - 4, tw + 4, 5, 1, BR.stone, BR.stoneDk, 0.8);
      ctx.fillStyle = BR.slate; ctx.beginPath(); ctx.moveTo(tx - 2, tb - th - 4); ctx.lineTo(tx + tw / 2, tb - th - 34); ctx.lineTo(tx + tw + 2, tb - th - 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = BR.slateLt; ctx.beginPath(); ctx.moveTo(tx + tw / 2, tb - th - 34); ctx.lineTo(tx + tw + 2, tb - th - 4); ctx.lineTo(tx + tw / 2 + 3, tb - th - 4); ctx.closePath(); ctx.fill();
      flag3(ctx, tx + tw / 2, tb - th - 34, 12, col, t);
      gear(ctx, x + 4, front + 8, 6, 9, t * 0.8, C.brass);
    } else if (kind === "tenement") {
      const x = 6, w = s - 12, top = 18, d = s - top - 6, h = 26, front = top + d - h;
      shadow3(ctx, x, top, w, d, 34);
      wall3(ctx, x, front, w, h, BR.brick, BR.brickDk);
      cornice(ctx, x, front + 12, w);
      winRow(ctx, x + 2, front + 3, w - 4, 3, 6, 7, false);
      win3(ctx, x + 6, front + 16, 6, 7); win3(ctx, x + w - 12, front + 16, 6, 7);
      rrect(ctx, x + w / 2 - 4, front + 14, 8, 12, 1, "#3a2614", "#1a1008", 0.8);
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + w / 2 - 7, front + 14); ctx.lineTo(x + w / 2 + 7, front + 14); ctx.lineTo(x + w / 2 + 5, front + 11); ctx.lineTo(x + w / 2 - 5, front + 11); ctx.closePath(); ctx.fill();
      gable3(ctx, x, top - h, w, d, 8, "#7b4535", "#9a5a46");
      stack3(ctx, smoke, x + w - 10, top - h + 8, 12, 4);
    } else if (kind === "pump") {
      const c = s / 2, dry = !!extra.dry;                // dry: the vent beneath is exhausted
      if (!dry) {
        const g = ctx.createRadialGradient(c, c, 4, c, c, s / 2);
        g.addColorStop(0, "rgba(140,240,240,.45)"); g.addColorStop(1, "rgba(95,243,224,0)");
        circle(ctx, c, c, s / 2, g);
      }
      ellipse(ctx, c + 22, c + 14, 26, 9, "rgba(0,0,0,.25)");
      // pipes running out to collectors at the corners of the vent
      for (const [px, py] of [[12, 16], [s - 12, 16], [12, s - 14], [s - 12, s - 14]]) {
        line(ctx, c, c + 8, px, py, C.copperDark, 6); line(ctx, c, c + 8, px, py, C.copper, 3.5);
        cyl3(ctx, px, py + 4, 6, 8, C.copper, C.copperDark);
      }
      rrect(ctx, c - 26, c + 12, 52, 8, 2, "#5a5044", "#2a241c", 1);                 // platform front
      cyl3(ctx, c, c + 14, 20, 36, C.brass, C.brassDark, C.brassLight);             // collecting tank
      ctx.strokeStyle = "rgba(60,40,10,.5)"; ctx.lineWidth = 1;
      for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(c, c + 14 - k * 9, 20, 8.4, 0, 0, Math.PI); ctx.stroke(); }
      const pulse = dry ? 0 : 0.6 + 0.4 * Math.sin(t * 4);
      rrect(ctx, c - 3, c - 16, 6, 24, 3, dry ? "rgba(40,44,46,.85)" : `rgba(110,255,235,${0.55 + 0.4 * pulse})`, C.brassDark, 1);   // sight glass
      circle(ctx, c + 12, c - 4, 4.5, "#efe6cc", C.brassDark, 1.2);                                     // gauge (needle on zero when dry)
      const na = dry ? 2.4 : -2 + pulse;
      line(ctx, c + 12, c - 4, c + 12 + Math.cos(na) * 3.5, c - 4 + Math.sin(na) * 3.5, "#a00", 1);
      circle(ctx, c, c - 22, 8, null, col, 3);
      const pl = dry ? 3 : 8 + Math.sin(t * 4) * 5;                                                    // piston (stopped when dry)
      rrect(ctx, c - 17, c - 26 - pl, 4, pl + 18, 1, C.ironLight, C.ironDark, 0.8);
      if (dry) {
        // tarnished and shut down: dull rust streaks over the tank and a red "exhausted" placard
        ctx.fillStyle = "rgba(70,50,35,.45)"; ctx.beginPath(); ctx.ellipse(c, c - 4, 20, 26, 0, 0, TAU); ctx.fill();
        for (const dx of [-12, -5, 7, 14]) line(ctx, c + dx, c - 10, c + dx + 1, c + 10 + (dx % 3) * 2, "rgba(140,70,30,.55)", 1.6);
        rrect(ctx, c - 16, c + 2, 32, 11, 1.5, "#8a1a12", "#2a0805", 1);
        ctx.fillStyle = "#f2e2c0"; ctx.font = "bold 8px Cinzel, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("DRY", c, c + 7.8);
      } else {
        smoke.push([c, c - 22, -0.2]);
      }
    } else if (kind === "barracks") {
      // a stone garrison: crenellated walls, squat corner turrets, an iron-gated arch and a drill yard
      const x = 8, w = s - 16, top = 18, d = 48, h = 26, front = top + d - h;
      rrect(ctx, 6, top + d + 2, s - 12, s - top - d - 6, 3, "#a89470", "#6d5a34", 1);   // drill yard
      // the drill yard's kit (no little men: they looked silly beside the units): two straw butts with painted rings
      // and three practice dummies that rock on their posts while it trains
      for (const bx of [20, 30]) { circle(ctx, bx, top + d + 9, 3.4, "#c8a860", "#3a2a18", 0.6); circle(ctx, bx, top + d + 9, 2.2, "#b8302a"); circle(ctx, bx, top + d + 9, 1, "#efe6cc"); }
      for (let i = 0; i < 3; i++) {
        const px = 42 + i * 9, py = top + d + 18, ph = (t * 0.9 + i / 3) % 1, k = work ? Math.exp(-ph * 6) * Math.sin(ph * 34) * 0.3 : 0;
        ctx.save(); ctx.translate(px, py); ctx.rotate(k);
        line(ctx, -3.4, -7, 3.4, -7, "#4a3420", 1); line(ctx, 0, 0, 0, -9, "#4a3420", 1.2);
        ellipse(ctx, 0, -5, 2.4, 3, "#b8a070", "#3a2a18", 0.6); circle(ctx, 0, -9.2, 1.3, "#c0a878", "#3a2a18", 0.5); circle(ctx, 0, -5, 1.1, "#b8302a");
        ctx.restore();
      }
      shadow3(ctx, x, top, w, d, 34);
      // the walls run all the way round: rear wall with its own turrets, side wall-walks, and a slate-roofed
      // barrack hall standing inside the courtyard, so the back reads as more of the same fortress
      const wt = top - h;                                                                 // top of the rear wall
      rrect(ctx, x, wt, w, d, 1, "#7a6e5c", "rgba(0,0,0,.6)", 1);                         // courtyard flagstones (in shadow)
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 1;
      for (let yy = wt + 6; yy < front; yy += 6) { ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + w - 8, yy); ctx.stroke(); }
      wall3(ctx, x, wt, w, 9, "#8a7c66", "#5e5242");                                      // inner face of the rear wall
      for (let bx = x + 1; bx < x + w - 3; bx += 8) rrect(ctx, bx, wt - 5, 5, 6, 0.5, "#aa9c82", "#4a4034", 0.8);   // rear battlements
      for (const sx of [x, x + w - 7]) {                                                   // side wall-walks with merlons
        rrect(ctx, sx, wt, 7, d - h + 2, 0.5, "#9a8a72", "#4a4034", 0.8);
        for (let yy = wt + 4; yy < front - 2; yy += 7) rrect(ctx, sx + (sx === x ? 0 : 3), yy, 4, 4, 0.5, "#aa9c82", "#4a4034", 0.6);
      }
      // barrack hall in the courtyard: stone gable end walls and a slate roof touched with the regiment's colour
      const hx = x + 14, hw = w - 28, hb = front - 2, rt = wt + 10;
      wall3(ctx, hx, hb - 12, hw, 12, "#a89a80", "#6d604c");
      const tm = TEAM; TEAM = null;                                                       // a lighter touch of colour than gable3's own
      gable3(ctx, hx, rt, hw, hb - 12 - rt, 7, mix(BR.slate, tm, 0.22), mix(BR.slateLt, tm, 0.16));
      TEAM = tm;
      for (const cx of [x + 5, x + w - 5]) {                                               // rear corner turrets
        cyl3(ctx, cx, top + 2, 8, h + 10, "#8a7c66", "#5e5242", "#7a7062");
        for (let k = 0; k < 5; k++) { const a = Math.PI * (1 + k / 4); rrect(ctx, cx + Math.cos(a) * 6.5 - 2, top - h - 8 + Math.sin(a) * 2.8 - 4, 4, 5, 0.5, "#aa9c82", "#4a4034", 0.6); }
      }
      wall3(ctx, x, front, w, h, "#9a8a72", "#5e5242");
      for (let bx = x + 1; bx < x + w - 3; bx += 8) rrect(ctx, bx, front - 5, 5, 6, 0.5, "#aa9c82", "#4a4034", 0.8);   // battlements
      for (let i = 0; i < 6; i++) { const wx = x + 22 + i * (w - 44) / 5; rrect(ctx, wx - 1.3, front + 6, 2.6, 10, 1, work ? `rgba(255,${170 + 40 * Math.sin(t * 7 + i * 2)},80,.95)` : "#1a1410"); }   // arrow slits (lamplit while it trains)
      // gatehouse: arched opening with an iron portcullis, regimental banner over it
      const gx = s / 2;
      rrect(ctx, gx - 13, front - 9, 26, h + 9, 1, "#a89a80", "#4a4034", 1);
      for (let bx = gx - 13; bx < gx + 12; bx += 6) rrect(ctx, bx, front - 13, 4, 5, 0.5, "#b0a288", "#4a4034", 0.6);
      // the gate: portcullis down and dark while idle; while it trains the portcullis is raised on a torchlit courtyard
      ctx.beginPath(); ctx.moveTo(gx - 8, front + h); ctx.lineTo(gx - 8, front + 8); ctx.arc(gx, front + 8, 8, Math.PI, 0); ctx.lineTo(gx + 8, front + h); ctx.closePath();
      if (work) { const gg = ctx.createLinearGradient(0, front, 0, front + h); gg.addColorStop(0, "#4a2a12"); gg.addColorStop(1, `rgba(255,${180 + 30 * Math.sin(t * 9)},90,1)`); ctx.fillStyle = gg; } else ctx.fillStyle = "#14100c";
      ctx.fill();
      if (work) { const fx = gx + Math.sin(t * 0.9) * 3; circle(ctx, fx, front + h - 9, 2, "#2a1a10"); ctx.fillStyle = "#2a1a10"; ctx.fillRect(fx - 2, front + h - 7, 4, 7); }   // a recruit marching out
      const pb = work ? front + 9 : front + h;                                             // the portcullis' lower edge
      ctx.strokeStyle = "#4a4d56"; ctx.lineWidth = 1.1;
      for (let k = -6; k <= 6; k += 3) { ctx.beginPath(); ctx.moveTo(gx + k, front + 3); ctx.lineTo(gx + k, pb); ctx.stroke(); }
      for (let yy = front + 6; yy < pb; yy += 4) { ctx.beginPath(); ctx.moveTo(gx - 8, yy); ctx.lineTo(gx + 8, yy); ctx.stroke(); }
      if (work) for (let k = -6; k <= 6; k += 3) line(ctx, gx + k, pb, gx + k, pb + 2, "#4a4d56", 1.1);   // spikes
      if (work) for (const sd of [-1, 1]) { const tx2 = gx + sd * 16, ty = front + 6; line(ctx, tx2, ty + 4, tx2, ty, "#3a2a18", 1.2); halo(ctx, tx2, ty - 2, 7, "255,170,60", 0.55 + 0.2 * Math.sin(t * 11 + sd)); circle(ctx, tx2, ty - 1.5, 1.6, "#ffd070"); }   // gate torches
      rrect(ctx, gx - 4, front - 7, 8, 10, 1, col, "rgba(0,0,0,.5)", 0.8);
      line(ctx, gx - 3, front - 5, gx + 3, front + 1, "#e8e0c8", 1); line(ctx, gx + 3, front - 5, gx - 3, front + 1, "#e8e0c8", 1);   // crossed rifles
      // corner turrets
      for (const cx of [x + 5, x + w - 5]) {
        cyl3(ctx, cx, front + h, 9, h + 12, "#9a8a72", "#5e5242", "#7a7062");
        for (let k = 0; k < 5; k++) { const a = Math.PI * (1 + k / 4); rrect(ctx, cx + Math.cos(a) * 7.5 - 2, front - 12 + Math.sin(a) * 3.2 - 4, 4, 5, 0.5, "#aa9c82", "#4a4034", 0.6); }
        rrect(ctx, cx - 1.2, front + 2, 2.4, 9, 1, "#1a1410");
      }
      flag3(ctx, x + w - 5, front - 14, 22, col, t);
      // sandbagged rifle pit by the gate
      for (let i = 0; i < 5; i++) rrect(ctx, s - 40 + i * 6, s - 14 + (i % 2), 7, 4, 2, "#a8946a", "#5a4a2e", 0.7);
      for (let i = 0; i < 4; i++) line(ctx, 14 + i * 5, s - 18, 16 + i * 5, s - 8, "#3d2a18", 1.6);
      stack3(ctx, smoke, x + 26, top - h + 16, 10, 3.5);
    } else if (kind === "academy") {
      const x = 8, w = s - 16, top = 28, d = s - top - 8, h = 26, front = top + d - h;
      shadow3(ctx, x, top, w, d, 52);
      wall3(ctx, x, front, w, h, BR.marble, BR.marbleDk, false);
      if (work) {
        // researching: lamplight in the tall windows between the columns, a chalkboard glowing with aether-blue sums
        for (let i = 0; i < 5; i++) { const wx = x + 6 + (i + 0.5) * (w - 16) / 5 + 2; if (Math.abs(wx - s / 2) < 6) continue; rrect(ctx, wx - 3, front + 7, 6, h - 12, 1, i === 0 ? "#22302a" : `rgba(255,${200 + 20 * Math.sin(t * 3 + i)},120,.85)`); }
        const bx = x + 6 + 0.5 * (w - 16) / 5 + 2;
        for (let k = 0; k < 3; k++) line(ctx, bx - 2, front + 10 + k * 4, bx - 2 + 2 + hash(Math.floor(t * 0.7), k, 51) * 2.5, front + 10 + k * 4, "rgba(140,230,255,.95)", 0.8);
      }
      for (let i = 0; i < 6; i++) { const cx = x + 6 + i * (w - 16) / 5; rrect(ctx, cx, front + 5, 4, h - 7, 1, "#faf6ea", BR.marbleDk, 0.8); }
      rrect(ctx, s / 2 - 5, front + 10, 10, h - 10, 1, work ? "#f0c070" : "#3a2614");
      flat3(ctx, x, top - h, w, d, "#cfc6b0");
      ctx.fillStyle = BR.marble; ctx.beginPath(); ctx.moveTo(x + 10, front); ctx.lineTo(s / 2, front - 12); ctx.lineTo(x + w - 10, front); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = BR.marbleDk; ctx.lineWidth = 1; ctx.stroke();
      circle(ctx, s / 2, front - 5, 2.5, col);
      // observatory dome on a drum
      const dc = s / 2, db = top - h + d * 0.55;
      cyl3(ctx, dc, db, 20, 8, BR.marble, BR.marbleDk);
      const dg = ctx.createRadialGradient(dc - 7, db - 22, 3, dc, db - 10, 24);
      dg.addColorStop(0, "#f6e2a3"); dg.addColorStop(0.5, C.brass); dg.addColorStop(1, "#5c4517");
      ctx.fillStyle = dg; ctx.beginPath(); ctx.ellipse(dc, db - 8, 20, 22, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#3d2b0e"; ctx.stroke();
      for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.ellipse(dc, db - 8, 20 * Math.cos(i / 5 * Math.PI / 2 + 0.3) , 22, 0, Math.PI, 0); ctx.strokeStyle = "rgba(60,40,10,.25)"; ctx.stroke(); }
      if (work) {
        // the observing slit thrown open and glowing, the telescope sweeping the sky, stars pricking out above it
        ctx.save(); ctx.beginPath(); ctx.ellipse(dc, db - 8, 20, 22, 0, Math.PI, 0); ctx.clip();
        const sg = ctx.createLinearGradient(0, db - 30, 0, db - 8); sg.addColorStop(0, "rgba(160,220,255,.95)"); sg.addColorStop(1, "rgba(40,60,110,.9)");
        ctx.fillStyle = sg; ctx.fillRect(dc - 4, db - 32, 8, 26); ctx.restore();
        halo(ctx, dc, db - 22, 16, "150,210,255", 0.35 + 0.15 * Math.sin(t * 2));
        for (let i = 0; i < 5; i++) { const tw = Math.sin(t * 3 + i * 1.7); if (tw > 0) { const sx = dc - 20 + hash(i, 1, 52) * 52, sy = db - 46 - hash(i, 2, 52) * 18; line(ctx, sx - 2 * tw, sy, sx + 2 * tw, sy, "rgba(230,240,255,.9)", 0.7); line(ctx, sx, sy - 2 * tw, sx, sy + 2 * tw, "rgba(230,240,255,.9)", 0.7); } }
      }
      ctx.save(); ctx.translate(dc, db - 22); ctx.rotate(work ? -0.9 + Math.sin(t * 0.5) * 0.6 : -0.5);
      rrect(ctx, -2, -3, 26, 6, 2, C.brassDark, C.brassLight, 1);
      if (work) circle(ctx, 25, 0, 2.2, "rgba(190,230,255,.9)");
      ctx.restore();
      flag3(ctx, x + 4, front, 26, col, t);
    } else if (kind === "foundry" || kind === "heavyfoundry") {
      // the Heavy Foundry refit: armour-plated gunmetal walls, a big assembly bay with hazard-striped doors,
      // a taller stack and a gantry crane over the roof swinging an ironclad hull section
      const heavy = kind === "heavyfoundry";
      const x = 6, w = s - 12, top = 30, d = s - top - 8, h = 36, front = top + d - h;
      shadow3(ctx, x, top, w, d, heavy ? 92 : 76);
      // chimneys first: they stand at the back of the roof, so the front wall never hides behind them
      for (const [cx, hh] of heavy ? [[x + 22, 54], [x + 48, 78], [x + 74, 54]] : [[x + 22, 50], [x + 48, 60], [x + 74, 46]]) stack3(ctx, smoke, cx, top - h + 14, hh, heavy ? 8 : 7);
      // sawtooth north-light roof, its glazed strips tinted in the owner's colour
      rrect(ctx, x - 2, top - h, w + 4, d, 2, "#50535c", "rgba(0,0,0,.65)", 1);
      const glaze = mix(col, "#c8dce4", 0.25);
      for (let i = 0; i < 5; i++) {
        const ry = top - h + 6 + i * (d - 10) / 5;
        ctx.fillStyle = glaze; ctx.fillRect(x + 2, ry, w - 4, 5);
        ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(x + 2, ry, w - 4, 1.2);
        ctx.fillStyle = "#3d4048"; ctx.fillRect(x + 2, ry + 5, w - 4, (d - 10) / 5 - 5);
      }
      wall3(ctx, x, front, w, h, heavy ? "#4a4f57" : BR.iron, heavy ? "#22262c" : BR.ironDk);
      if (heavy) {
        // riveted armour plates and the regiment's stripe
        for (let bx = x; bx < x + w; bx += 16) { line(ctx, bx, front, bx, front + h, "rgba(0,0,0,.45)", 1.2); for (let yy = front + 4; yy < front + h; yy += 8) circle(ctx, bx + 2.5, yy, 0.9, "#9aa0a8"); }
        rrect(ctx, x, front + 2, w, 4, 0, col, "rgba(0,0,0,.4)", 0.6);
        // assembly bay: wide doors with hazard stripes, half open on a glowing interior
        // shut while idle; rolled open on the lit assembly floor while it builds
        const dx = x + 50, dw = w - 56, dy = front + 8, dh = h - 8, lw = work ? 0.16 : 0.5;
        rrect(ctx, dx - 2, dy - 2, dw + 4, dh + 2, 1, "#2a2d33", "#000", 1);
        if (work) assemblyBay(ctx, dx + dw * lw, dy, dw * (1 - 2 * lw), dh, extra, t, 1);
        for (const [px, pw] of [[dx, dw * lw], [dx + dw * (1 - lw), dw * lw]]) {
          rrect(ctx, px, dy, pw, dh, 0, "#5c616a", "#16181c", 1);
          ctx.save(); ctx.beginPath(); ctx.rect(px, dy + dh - 6, pw, 6); ctx.clip();
          for (let k = -6; k < pw + 6; k += 6) { ctx.fillStyle = (k / 6) % 2 ? "#e0b020" : "#151515"; ctx.beginPath(); ctx.moveTo(px + k, dy + dh); ctx.lineTo(px + k + 6, dy + dh - 6); ctx.lineTo(px + k + 12, dy + dh - 6); ctx.lineTo(px + k + 6, dy + dh); ctx.fill(); }
          ctx.restore();
        }
        if (!work) line(ctx, dx + dw / 2, dy, dx + dw / 2, dy + dh, "#16181c", 1.2);                   // the closed doors' seam
        if (work) for (const lx of [dx - 2, dx + dw + 2]) { halo(ctx, lx, dy - 3, 5, "255,170,60", 0.6 + 0.4 * Math.sin(t * 6 + lx)); circle(ctx, lx, dy - 3, 1.3, "#ffd070"); }   // amber warning lamps
      } else {
        for (let bx = x + 8; bx < x + w; bx += 12) line(ctx, bx, front, bx, front + h, "rgba(0,0,0,.25)", 1);   // corrugation
        // the assembly hangar: a roller shutter under a row of small clerestory windows. Down while idle; rolled
        // up on the lit floor (crane, welding, the machine taking shape) while it builds
        winRow(ctx, x + 52, front + 1, w - 56, 6, 4, 4, false);
        const dx = x + 52, dw = w - 58, dy = front + 8, dh = h - 8, up = work ? 0.84 + 0.03 * Math.sin(t * 0.7) : 0;
        rrect(ctx, dx - 2, dy - 2, dw + 4, dh + 2, 1, "#2a2a2e", "#000", 1);
        if (work) assemblyBay(ctx, dx, dy, dw, dh, extra, t, 0.85);
        const sh = dh * (1 - up);
        if (sh > 0.5) {
          const sg = ctx.createLinearGradient(0, dy, 0, dy + sh); sg.addColorStop(0, "#6a6e76"); sg.addColorStop(1, "#3a3d44");
          ctx.fillStyle = sg; ctx.fillRect(dx, dy, dw, sh);
          for (let yy = dy + sh - 2; yy > dy; yy -= 3) line(ctx, dx, yy, dx + dw, yy, "rgba(0,0,0,.35)", 0.8, "butt");
          rrect(ctx, dx, dy + sh - 2.5, dw, 2.5, 0.5, "#8a8e96", "#1a1a1e", 0.6);
        }
        rrect(ctx, dx - 3, dy - 4, dw + 6, 4, 1, C.brass, C.brassDark, 0.8);                       // shutter box
        if (work) { halo(ctx, dx + dw + 3, dy - 2, 5, "255,170,60", 0.6 + 0.4 * Math.sin(t * 6)); circle(ctx, dx + dw + 3, dy - 2, 1.3, "#ffd070"); }
      }
      // furnace doors: the molten glow flickers only while it is producing; banked down to a dull ember when idle
      rrect(ctx, x + 10, front + 10, 34, h - 10, 3, "#1a0e08", "#000", 1);
      if (work) {
        const fl = 0.75 + Math.random() * 0.25;
        const fg = ctx.createRadialGradient(x + 27, front + 24, 2, x + 27, front + 24, 24);
        fg.addColorStop(0, `rgba(255,230,140,${fl})`); fg.addColorStop(0.5, `rgba(255,120,30,${fl * 0.8})`); fg.addColorStop(1, "rgba(120,30,0,0)");
        circle(ctx, x + 27, front + 24, 24, fg);
      } else {
        rrect(ctx, x + 14, front + h - 9, 26, 5, 2, "rgba(150,45,10,.55)");
        for (let i = 0; i < 4; i++) line(ctx, x + 14 + i * 8.5, front + 13, x + 14 + i * 8.5, front + h - 3, "#2c2018", 1.6);   // grate bars
      }
      rrect(ctx, x + w - 20, front - 4, 16, 8, 2, col, "#000", 1);
      if (heavy) {
        // gantry crane straddling the roof: two A-frame legs, a team-painted girder, a trolley with a hull plate
        const gy = top - h - 30;
        for (const lx of [x + 4, x + w - 4]) {
          line(ctx, lx - 7, front + 2, lx, gy, "#2a2d33", 4); line(ctx, lx + 7, front + 2, lx, gy, "#2a2d33", 4);
          line(ctx, lx - 7, front + 2, lx, gy, "#6a707a", 2); line(ctx, lx + 7, front + 2, lx, gy, "#6a707a", 2);
        }
        rrect(ctx, x - 2, gy - 5, w + 4, 8, 1, col, "#000", 1);
        for (let k = x + 4; k < x + w; k += 8) line(ctx, k, gy - 4, k + 4, gy + 2, "rgba(0,0,0,.35)", 1);
        const tx = x + w / 2 + (work ? Math.sin(t * 0.35) * (w / 2 - 16) : 12);           // the trolley only runs while it builds
        rrect(ctx, tx - 7, gy - 2, 14, 7, 1, "#3a3d44", "#000", 0.8);
        line(ctx, tx - 3, gy + 5, tx - 3, gy + 22, "#111", 1); line(ctx, tx + 3, gy + 5, tx + 3, gy + 22, "#111", 1);
        ctx.save(); ctx.translate(tx, gy + 26); ctx.rotate(Math.sin(t * 1.1) * (work ? 0.08 : 0.015));
        rrect(ctx, -13, -4, 26, 9, 3, metal(ctx, -2, -2, 12, C.iron, C.ironLight, C.ironDark), "#0d0d0f", 1);
        rivets(ctx, [[-9, 0], [-3, 0], [3, 0], [9, 0]], C.ironLight);
        ctx.restore();
      }
    } else if (kind === "works") {
      const x = 8, w = s - 16, top = 26, d = s - top - 8, h = 28, front = top + d - h;
      shadow3(ctx, x, top, w, d, 58);
      flat3(ctx, x, top - h, w, d, "#5a5e68");
      // tesla coil on the roof
      const tc = x + w - 18, tb = top - h + 18;
      cyl3(ctx, tc, tb, 7, 22, C.copper, C.copperDark);
      for (let k = 0; k < 4; k++) ellipse(ctx, tc, tb - 4 - k * 5, 7.5, 3, null, C.copperDark, 1);
      circle(ctx, tc, tb - 26, 5, metal(ctx, tc - 1, tb - 27, 5, "#bbb", "#fff", "#666"), "#333", 0.8);
      if (work) halo(ctx, tc, tb - 26, 14, "170,210,255", 0.35 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7));   // researching: the coil crackles
      if (work ? (t * 5) % 1 < 0.45 : (t * 3 + s) % 7 < 0.2) {
        ctx.beginPath(); let px = tc, py = tb - 26; ctx.moveTo(px, py); const a = Math.random() * TAU;
        for (let k = 0; k < 6; k++) { px += Math.cos(a) * 4 + (Math.random() - 0.5) * 7; py += Math.sin(a) * 4 + (Math.random() - 0.5) * 7; ctx.lineTo(px, py); }
        ctx.strokeStyle = "rgba(180,220,255,.95)"; ctx.lineWidth = 1.4; ctx.stroke();
      }
      stack3(ctx, smoke, x + 14, top - h + 12, 16, 4);
      wall3(ctx, x, front, w, h, BR.brick, BR.brickDk);
      quoins(ctx, x, front, w, h);
      winRow(ctx, x + w / 2, front + 6, w / 2 - 4, 3, 6, 9, true);
      if (work) for (let i = 0; i < 3; i++) {                                              // forge-light flickering in the windows
        const wx = x + w / 2 + (i + 0.5) * (w / 2 - 4) / 3, fk = 0.6 + 0.4 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i);
        rrect(ctx, wx - 2.6, front + 9, 5.2, 5.6, 1, `rgba(255,${110 + 60 * fk},40,${0.55 + 0.4 * fk})`); halo(ctx, wx, front + 12, 7, "255,140,50", 0.25 * fk);
      }
      // a great gear half-set into the wall: idling slowly, driven hard while research is under way
      const gs = work ? 1 : 0.12;
      ctx.save(); ctx.beginPath(); ctx.rect(x, front - 30, w, h + 30); ctx.clip();
      gear(ctx, x + 22, front + h - 2, 22, 14, t * 0.6 * gs, C.brass);
      ctx.restore();
      gear(ctx, x + 46, front + 12, 9, 9, -t * 1.47 * gs, C.copper);      cornice(ctx, x, front, w);
      flag3(ctx, x + w - 4, front, 22, col, t);
    } else if (kind === "lodge") {
      const x = 6, w = s - 12, top = 12, d = 48, h = 22, front = top + d - h;
      rrect(ctx, 8, top + d + 2, s - 16, s - top - d - 8, 2, "#a48b5c", "#5d4a2a", 1);   // firing range
      // while it researches, marksmen practise from the windows: a shot every second or so, the struck target rocks
      const ph = (t * 0.7) % 1, shot = Math.floor(t * 0.7) % 3, hitK = work && ph < 0.3 ? 1 - ph / 0.3 : 0;
      for (let i = 0; i < 3; i++) {
        const tx = 20 + i * 28, rk = i === shot ? Math.sin(ph * 30) * hitK * 0.25 : 0;
        ctx.save(); ctx.translate(tx, s - 8); ctx.rotate(rk); ctx.translate(-tx, 8 - s);
        line(ctx, tx, s - 8, tx, s - 18, BR.timber, 2); circle(ctx, tx, s - 20, 6, "#efe6cc", "#5a3a22", 1); circle(ctx, tx, s - 20, 3.6, "#b03a2a"); circle(ctx, tx, s - 20, 1.3, "#efe6cc");
        if (work) for (let k = 0; k < 3; k++) circle(ctx, tx - 3 + hash(i, k, 53) * 6, s - 23 + hash(i, k + 3, 53) * 6, 0.7, "#1a1008");   // bullet holes
        ctx.restore();
        if (i === shot && hitK > 0) for (let k = 0; k < 4; k++) { const a = k * 1.6 + i; line(ctx, tx + Math.cos(a) * 3, s - 20 + Math.sin(a) * 3, tx + Math.cos(a) * (4 + 5 * (1 - hitK)), s - 20 + Math.sin(a) * (4 + 5 * (1 - hitK)), `rgba(230,210,170,${hitK})`, 0.8); }
      }
      shadow3(ctx, x, top, w, d, 32);
      // log walls
      const lg = ctx.createLinearGradient(0, front, 0, front + h);
      lg.addColorStop(0, "#8a5f38"); lg.addColorStop(1, "#4a301a");
      ctx.fillStyle = lg; ctx.fillRect(x, front, w, h);
      for (let yy = front + 3; yy < front + h; yy += 4) { line(ctx, x, yy, x + w, yy, "rgba(30,18,8,.55)", 1.2); circle(ctx, x + 1, yy - 1, 1.8, "#c9a070"); circle(ctx, x + w - 1, yy - 1, 1.8, "#c9a070"); }
      ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, front + 0.5, w - 1, h - 1);
      win3(ctx, x + 10, front + 6, 8, 8, false, work); win3(ctx, x + w - 18, front + 6, 8, 8, false, work);
      if (work) for (const wx of [x + 14, x + w - 14]) {                                   // rifle barrels at the windows, a flash and a puff on each shot
        line(ctx, wx, front + 11, wx + (wx < s / 2 ? 2 : -2), front + 17, "#1a1410", 1.4);
        if (ph < 0.08 && (wx < s / 2) === (shot !== 2)) { halo(ctx, wx, front + 18, 6, "255,220,140", 0.9); circle(ctx, wx, front + 18, 1.6, "#fff6d0"); }
        if (ph < 0.5 && (wx < s / 2) === (shot !== 2)) circle(ctx, wx + ph * 8, front + 16 - ph * 10, 2 + ph * 6, `rgba(220,215,200,${0.5 * (1 - ph * 2)})`);
      }
      rrect(ctx, s / 2 - 6, front + 8, 12, h - 8, 1, "#3a2614", "#1a1008", 0.8);
      line(ctx, s / 2 - 9, front + 2, s / 2, front + 6, "#e6dcc4", 1.6); line(ctx, s / 2 + 9, front + 2, s / 2, front + 6, "#e6dcc4", 1.6);   // antlers
      line(ctx, s / 2 - 6, front + 1, s / 2 - 8, front - 2, "#e6dcc4", 1.2); line(ctx, s / 2 + 6, front + 1, s / 2 + 8, front - 2, "#e6dcc4", 1.2);
      gable3(ctx, x, top - h, w, d, 14, "#3f6a35", "#5a8a4a");
      cyl3(ctx, x + 12, top - h + 14, 5, 16, "#8a8070", "#4a4337"); smoke.push([x + 12, top - h - 2, 0.35]);
      flag3(ctx, x + w - 6, front, 22, col, t);
    } else if (kind === "aerodrome") {
      const x = 6, w = 80, front = s - 40, h = 26, depth = 58, spring = front + 10, apex = front - 14;
      // landing circle and mooring mast on the right
      circle(ctx, 106, s - 26, 15, null, "rgba(240,230,200,.6)", 2);
      line(ctx, 98, s - 34, 114, s - 18, "rgba(240,230,200,.6)", 2); line(ctx, 114, s - 34, 98, s - 18, "rgba(240,230,200,.6)", 2);
      shadow3(ctx, x, front - depth, w, depth + 30, 46);
      const arch = (dy) => { ctx.moveTo(x, spring + dy); ctx.bezierCurveTo(x, apex - 10 + dy, x + w, apex - 10 + dy, x + w, spring + dy); };
      // the curved roof: the front arch swept back by `depth`, shaded across its curve
      ctx.beginPath(); arch(0); ctx.lineTo(x + w, spring - depth);
      ctx.bezierCurveTo(x + w, apex - 10 - depth, x, apex - 10 - depth, x, spring - depth); ctx.closePath();
      const rg = ctx.createLinearGradient(x, 0, x + w, 0);
      rg.addColorStop(0, "#c8b896"); rg.addColorStop(0.45, "#9a8a6c"); rg.addColorStop(1, "#4e4232");
      ctx.fillStyle = rg; ctx.fill(); ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = "rgba(40,30,20,.45)"; ctx.lineWidth = 1.4;
      for (let k = 1; k < 7; k++) { ctx.beginPath(); arch(-depth * k / 7); ctx.stroke(); }      // ribs
      ctx.strokeStyle = "rgba(255,250,230,.25)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + w * 0.3, apex - 4); ctx.lineTo(x + w * 0.3, apex - 4 - depth); ctx.stroke();   // skylight strip
      // front gable: the arch face with the great hangar door
      ctx.beginPath(); arch(0); ctx.lineTo(x + w, front + h); ctx.lineTo(x, front + h); ctx.closePath();
      ctx.fillStyle = "#7a6a52"; ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 12, front + h); ctx.lineTo(x + 12, spring + 2); ctx.bezierCurveTo(x + 12, apex - 2, x + w - 12, apex - 2, x + w - 12, spring + 2); ctx.lineTo(x + w - 12, front + h); ctx.closePath();
      // the great doors: shut while idle; while it builds they stand open on a lit hangar, an aircraft taking shape
      // under the lamps, its propeller turning over on the test stand
      if (work) {
        const hg = ctx.createLinearGradient(0, apex, 0, front + h); hg.addColorStop(0, "#3a2614"); hg.addColorStop(0.6, "#9a6030"); hg.addColorStop(1, "#ffcc80");
        ctx.fillStyle = hg; ctx.fill();
        ctx.save(); ctx.clip();
        for (const lx of [x + w * 0.35, x + w * 0.65]) { line(ctx, lx, apex - 2, lx, apex + 4, "#1a1008", 0.8); halo(ctx, lx, apex + 6, 12, "255,220,150", 0.5); }
        const ak = extra.qk && !isResearch(extra.qk) ? extra.qk : "gyro";
        chassisSil(ctx, ak, x + w / 2, front + h - 1, ak === "gyro" ? 1.1 : 0.95, qFrac(extra, t), "#ffd8a0");
        if (ak === "gyro") { const pr = Math.abs(Math.sin(t * 25)) * 11; ellipse(ctx, x + w / 2, front + h - 1 - 19 * 1.1, pr + 1, 1.2, "rgba(30,18,8,.6)"); }
        else ellipse(ctx, x + w / 2 - 22, front + h - 17, 1.4, 4 + Math.abs(Math.sin(t * 20)) * 3, "rgba(30,18,8,.55)");
        ctx.restore();
      } else { ctx.fillStyle = "#1a120a"; ctx.fill(); }
      const open = work ? 1 : -1 / 3;
      for (const sd of [-1, 1]) { const dx = x + w / 2 + sd * (4 + open * 12); rrect(ctx, sd < 0 ? x + 12 : dx, front + 2, sd < 0 ? dx - x - 12 : x + w - 12 - dx, h - 2, 1, "#5a4a36", "#2a1e12", 1); }
      rrect(ctx, x + w / 2 - 14, apex - 1, 28, 6, 1, col, "#000", 0.8);
      // lattice mooring mast
      const mx = 106, mb = 46, mh = 54;
      for (const ox of [-6, 6]) line(ctx, mx + ox, mb, mx + ox * 0.4, mb - mh, "#222", 2);
      for (let k = 0; k < 6; k++) { const yy = mb - k * mh / 6; line(ctx, mx - 6 + k * 0.6, yy, mx + 6 - k * 0.6, yy - mh / 6, "#333", 1); line(ctx, mx + 6 - k * 0.6, yy, mx - 6 + k * 0.6, yy - mh / 6, "#333", 1); }
      cyl3(ctx, mx, mb - mh, 6, 4, C.brass, C.brassDark);
      if (work && (t * 1.2) % 1 < 0.5) { halo(ctx, mx, mb - mh - 6, 9, "255,60,40", 0.8); circle(ctx, mx, mb - mh - 6, 1.8, "#ffb0a0"); }   // the mast's beacon blinks
      ctx.save(); ctx.translate(mx + 4, mb - mh - 2); ctx.rotate(Math.sin(t * 0.8) * 0.3);
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(16, -1.5); ctx.lineTo(16, 1.5); ctx.lineTo(0, 3); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.restore();
    } else if (kind === "dock") {
      // airship dock: two lattice gantries joined by an overhead truss, a hull taking shape in the cradle
      const L = 10, Rr = s - 10, gb = s - 8, gh = 58;
      shadow3(ctx, L, 26, Rr - L, s - 34, 40);
      for (const gx of [L, Rr]) {
        for (const ox of [-4, 4]) line(ctx, gx + ox, gb, gx + ox * 0.6, gb - gh, "#2a2c32", 2);
        for (let k = 0; k < 6; k++) { const yy = gb - k * gh / 6; line(ctx, gx - 4, yy, gx + 4, yy - gh / 6, "#3a3c44", 1); line(ctx, gx + 4, yy, gx - 4, yy - gh / 6, "#3a3c44", 1); }
      }
      rrect(ctx, L - 6, gb - gh - 6, Rr - L + 12, 7, 1, C.iron, "#111", 1);               // overhead truss
      for (let x = L; x < Rr; x += 8) line(ctx, x, gb - gh - 6, x + 8, gb - gh + 1, "#222", 0.8);
      const hx = (L + Rr) / 2, hy = gb - 26;
      rrect(ctx, L + 8, gb - 6, Rr - L - 16, 6, 2, "#5a4a3a", "#2a1e14", 1);              // cradle
      for (const x of [hx - 20, hx, hx + 20]) line(ctx, x, gb - 6, x, hy + 8, "#4a3a2a", 3);
      ctx.save(); ctx.beginPath(); ctx.ellipse(hx, hy, 34, 13, 0, 0, TAU); ctx.clip();
      const pw = work ? 12 + 56 * qFrac(extra, t) : 40;                                   // plating creeps along the hull while it works
      ctx.fillStyle = "#6c6e75"; ctx.fillRect(hx - 34, hy - 13, pw, 26);                 // half-plated envelope
      if (work) { const eg = ctx.createLinearGradient(hx - 34 + pw - 6, 0, hx - 34 + pw + 2, 0); eg.addColorStop(0, "rgba(255,200,120,0)"); eg.addColorStop(1, "rgba(255,200,120,.55)"); ctx.fillStyle = eg; ctx.fillRect(hx - 34 + pw - 6, hy - 13, 8, 26); }
      for (let x = hx - 30; x < hx + 34; x += 6) line(ctx, x, hy - 13, x, hy + 13, "#3a3c44", 1.4);   // ribs
      ctx.restore();
      ellipse(ctx, hx, hy, 34, 13, null, "#222", 1.2);
      line(ctx, hx - 34, hy, hx + 34, hy, "#3a3c44", 1);
      ctx.fillStyle = col; ctx.fillRect(hx - 18, hy - 13, 5, 26);
      // travelling crane hook: parked while idle; while researching it ferries plates, the gantry lamps burn and the
      // riveters' sparks fly along the plating's edge
      const cx = work ? L + 14 + ((Math.sin(t * 0.4) + 1) / 2) * (Rr - L - 28) : L + 16;
      line(ctx, cx, gb - gh, cx, gb - gh + 22, "#222", 1);
      rrect(ctx, cx - 3, gb - gh + 22, 6, 4, 1, C.brass);
      if (work) {
        rrect(ctx, cx - 7, gb - gh + 26, 14, 3, 0.5, "#7a7c84", "#222", 0.6);
        for (const gx of [L, Rr]) { halo(ctx, gx, gb - gh + 4, 10, "255,220,150", 0.5); circle(ctx, gx, gb - gh + 4, 1.8, "#ffe8b0"); }
        if (Math.random() < 0.6) { const sx = hx - 34 + pw, sy = hy + (Math.random() - 0.5) * 22; halo(ctx, sx, sy, 5, "255,210,120", 0.8); circle(ctx, sx, sy, 1.2, "#fff6d0"); }
      }
      flag3(ctx, Rr, gb - gh - 6, 12, col, t);
    }
    TEAM = null;
    if (work) for (const p of smoke) if (p[2] > 0) p[2] = Math.max(p[2], Math.min(0.85, p[2] * 1.7 + 0.15));   // the chimneys work harder while it produces
    if (squat) {
      ctx.restore();
      for (const p of smoke) p[1] = s - (s - p[1]) * 0.8;
    }
    return smoke;
  }

  // a Concord building's scaffold while it is built (ctx at its corner, p 0..1): standards, ledgers and braces rising
  // with the work, and plank decks on alternate lifts once it is under way; it stands to the end and goes all at once
  // when the building is finished (game.js consDone: dust and falling planks)
  function scaffold(ctx, s, p) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    const top = s - (s * 0.9) * Math.max(0.25, p);
    if (p > 0.25) for (let y = s - 14, i = 0; y >= top + 2; y -= 12, i++) {
      if (i % 2) continue;
      ctx.fillStyle = "rgba(40,26,12,.35)"; ctx.fillRect(4, y + 1.5, s - 8, 3.4);
      ctx.fillStyle = "#c09860"; ctx.fillRect(4, y - 1.5, s - 8, 3.4);
      ctx.fillStyle = "rgba(90,60,30,.5)"; for (let x = 10; x < s - 6; x += 9) ctx.fillRect(x, y - 1.5, 0.7, 3.4);
    }
    ctx.strokeStyle = "#9a7146"; ctx.lineWidth = 2;
    for (let x = 4; x <= s - 4; x += 16) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, s - 2); ctx.stroke(); }
    for (let y = s - 2; y >= top; y -= 12) { ctx.beginPath(); ctx.moveTo(4, y); ctx.lineTo(s - 4, y); ctx.stroke(); }
    ctx.strokeStyle = "#6e4c2c"; ctx.lineWidth = 1;
    for (let x = 4; x < s - 4; x += 16) for (let y = s - 2; y - 12 >= top; y -= 12) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 16, y - 12); ctx.stroke(); }
    ctx.restore();
  }

  // ---------- icons
  const iconCache = {};
  function icon(kind, col, size) {
    size = size || 48;
    const key = kind + col + size;
    if (iconCache[key]) return iconCache[key];
    const cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const ctx = cv.getContext("2d");
    const D = window.GAME_DATA;
    ctx.translate(size / 2, size / 2);
    if (D.units[kind] && D.units[kind].boss) {
      bossIcon(ctx, kind, col, size);
    } else if (D.units[kind]) {
      const r = D.units[kind].radius * 32;
      const sc = (size * 0.36) / Math.max(r + 6, 12);
      ctx.scale(sc * 1.6, sc * 1.6); ctx.rotate(-Math.PI / 2 + 0.5);
      unit(ctx, kind, col, 0.6, 0, 0);
    } else if (D.buildings[kind]) {
      const s = D.buildings[kind].size * 32;
      const sc = (size * 0.66) / s;
      ctx.scale(sc, sc); ctx.translate(-s / 2, -s / 2 + s * 0.26);
      building(ctx, kind, col, s, 2, { face: -0.6, fl: 0 });
    } else if (D.upgrades[kind]) {
      upgradeIcon(ctx, kind, size);
    } else {
      cmdIcon(ctx, kind, size);
    }
    iconCache[key] = cv;
    return cv;
  }
  // Research icons sit on a plate in their faction's style: a riveted, brass-rimmed iron disc for the Concord;
  // a ring of living bark round a mossy heart, with a soft fey glow, for the Court.
  let upFaction = null;
  function upgradeFaction(kind) {
    if (!upFaction) {
      upFaction = {};
      for (const b of Object.values(window.GAME_DATA.buildings)) for (const r of b.research || []) upFaction[r] = b.faction;
    }
    return upFaction[kind] || "concord";
  }
  function leafI(ctx, x, y, len, ang, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0); ctx.quadraticCurveTo(len * 0.5, len * 0.42, 0, 0);
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "rgba(20,40,10,.6)"; ctx.lineWidth = 0.6; ctx.stroke();
    line(ctx, 0, 0, len * 0.85, 0, "rgba(230,255,190,.45)", 0.6);
    ctx.restore();
  }
  function concordPlate(ctx) {
    circle(ctx, 0, 0, 21, "rgba(0,0,0,.35)");
    circle(ctx, 0, 0, 20, metal(ctx, 0, 0, 20, C.brass, C.brassLight, C.brassDark), "#2a1c08", 1);
    circle(ctx, 0, 0, 16.6, metal(ctx, 0, 0, 16.6, "#3b3226", "#6a5a43", "#1c1710"), "#1a1208", 1);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.39, x = Math.cos(a) * 18.3, y = Math.sin(a) * 18.3; circle(ctx, x, y, 1, "#5a4214"); circle(ctx, x - 0.3, y - 0.3, 0.5, "#fff2c0"); }
  }
  function courtPlate(ctx) {
    const gl = ctx.createRadialGradient(0, 0, 14, 0, 0, 24);
    gl.addColorStop(0, "rgba(170,255,150,0)"); gl.addColorStop(0.6, "rgba(160,250,150,.24)"); gl.addColorStop(1, "rgba(160,250,150,0)");
    circle(ctx, 0, 0, 24, gl);
    circle(ctx, 0, 0, 20, org(ctx, 0, 0, 20, "#5e3f22"), "#1e1208", 1.1);
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + hash(i, 3, 9) * 0.12; line(ctx, Math.cos(a) * 16.8, Math.sin(a) * 16.8, Math.cos(a + 0.06) * 19.6, Math.sin(a + 0.06) * 19.6, "rgba(18,10,4,.55)", 0.9); }
    circle(ctx, 0, 0, 16.6, metal(ctx, 0, 0, 16.6, "#2c4424", "#56763c", "#121e0c"), "#0e1808", 1);
    for (const a of [0.7, 2.2, 3.9, 5.4]) { const x = Math.cos(a) * 17.6, y = Math.sin(a) * 17.6; circle(ctx, x, y, 2.4, "#4f7a32"); circle(ctx, x - 0.6, y - 0.7, 1.2, "#8cc05a"); }
    leafI(ctx, -12, -15, 7, -0.4, "#7cb04a"); leafI(ctx, -12, -15, 6, -1.8, "#5e9a3a");
  }
  function flameI(ctx, x, y, w, h) {             // a licking flame rising from (x, y): orange outside, white-hot core
    for (const [k, col] of [[1, "#d8481a"], [0.68, "#ffa62e"], [0.36, "#fff2b0"]]) {
      ctx.beginPath(); ctx.moveTo(x - w * k, y);
      ctx.bezierCurveTo(x - w * k * 1.1, y - h * k * 0.5, x - w * k * 0.2, y - h * k * 0.6, x + w * 0.15, y - h * k);
      ctx.bezierCurveTo(x + w * k * 0.3, y - h * k * 0.55, x + w * k * 1.2, y - h * k * 0.45, x + w * k, y);
      ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    }
  }
  function puffI(ctx, x, y, r, col, dark) {      // a round cloud puff, lit from the top-left
    circle(ctx, x, y, r, metal(ctx, x, y, r, col, shade(col, 0.35), dark || shade(col, -0.45)));
  }
  function ghillieI(ctx) {
    // a marksman's hood under a ghillie cloak of ragged leafy strips, a rifle muzzle poking out
    ctx.beginPath(); ctx.moveTo(-13, 13); ctx.quadraticCurveTo(-14, -1, -7, -8); ctx.quadraticCurveTo(0, -15, 7, -8); ctx.quadraticCurveTo(14, -1, 13, 13); ctx.closePath();
    ctx.fillStyle = org(ctx, 0, -2, 15, "#4c5a30"); ctx.fill();
    const greens = ["#6a7a3a", "#3a4a22", "#8a9a50", "#5a6a2e"];
    for (let i = 0; i < 34; i++) {
      const x = -12 + hash(i, 1, 5) * 24, y = -10 + hash(i, 2, 5) * 22;
      if (Math.abs(x) > 6 + (y + 10) * 0.45) continue;
      line(ctx, x, y, x + (hash(i, 3, 5) - 0.5) * 3, y + 3 + hash(i, 4, 5) * 3, greens[i % 4], 1.4);
    }
    ellipse(ctx, 0, -2, 4.6, 3.6, "#120e08");
    circle(ctx, -1.6, -2.2, 0.7, "#e8e0c0"); circle(ctx, 1.6, -2.2, 0.7, "#e8e0c0");
    line(ctx, 3, 4, 15, -7, "#1e1e22", 2.2); line(ctx, 3, 4, 15, -7, "#5a5c64", 0.7);
  }
  const UPI = {
    infWeapons(ctx) {
      // a rifle barrel running out to its muzzle, the spiral rifling visible in the bore
      line(ctx, -10, 9, 3, -4, "#141518", 11); line(ctx, -10, 9, 3, -4, "#5a5c64", 9); line(ctx, -11.5, 7.5, 1.5, -5.5, "#a4a6ae", 2.2);
      line(ctx, -10, 1, -2, 9, C.brass, 3); line(ctx, -10, 1, -2, 9, C.brassLight, 0.8);
      circle(ctx, 4, -5, 9, metal(ctx, 4, -5, 9, "#6a6c74", "#c4c6ce", "#24252a"), "#111", 1);
      circle(ctx, 4, -5, 5.2, "#08080a");
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ctx.beginPath(); ctx.arc(4, -5, 4, a, a + 0.9); ctx.strokeStyle = "rgba(170,175,185,.75)"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(4, -5, 7.4, Math.PI * 1.05, Math.PI * 1.55); ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.2; ctx.stroke();
    },
    infArmor(ctx) {
      // a brigandine: a padded red coat with rows of brass rivets holding the plates inside
      ctx.beginPath(); ctx.moveTo(-6, -13); ctx.lineTo(-12, -9); ctx.lineTo(-12, 4); ctx.quadraticCurveTo(-11, 12, 0, 14); ctx.quadraticCurveTo(11, 12, 12, 4);
      ctx.lineTo(12, -9); ctx.lineTo(6, -13); ctx.quadraticCurveTo(0, -7, -6, -13); ctx.closePath();
      ctx.fillStyle = org(ctx, 0, 0, 15, "#8e2c22"); ctx.fill(); ctx.strokeStyle = "#1a0806"; ctx.lineWidth = 1; ctx.stroke();
      line(ctx, 0, -8, 0, 13.5, "rgba(0,0,0,.45)", 1.2);
      for (let y = -6; y <= 10; y += 4) for (let x = -9; x <= 9; x += 4.5) { if (Math.abs(x) < 1) continue; circle(ctx, x, y, 1.1, "#5a4214"); circle(ctx, x - 0.3, y - 0.3, 0.6, C.brassLight); }
      ctx.beginPath(); ctx.moveTo(-6, -13); ctx.quadraticCurveTo(0, -7, 6, -13); ctx.strokeStyle = C.brass; ctx.lineWidth = 1.6; ctx.stroke();
    },
    mechArmor(ctx) {
      // overlapping riveted boiler-iron plates, shield-shaped
      ctx.save();
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -9); ctx.lineTo(10, 6); ctx.lineTo(0, 14); ctx.lineTo(-10, 6); ctx.lineTo(-12, -9); ctx.closePath();
      ctx.fillStyle = C.ironDark; ctx.fill(); ctx.clip();
      for (let r = 0; r < 4; r++) {
        const y = -14 + r * 7;
        rrect(ctx, -13, y, 26, 9.5, 1.5, metal(ctx, -5, y + 1, 18, C.iron, C.ironLight, C.ironDark), "#111", 0.8);
        line(ctx, -12, y + 0.8, 12, y + 0.8, "rgba(255,255,255,.25)", 0.8);
        for (let x = -9; x <= 9; x += 4.5) { circle(ctx, x, y + 3, 1.1, "#1a1a1e"); circle(ctx, x - 0.3, y + 2.7, 0.6, "#d8dce4"); }
      }
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -9); ctx.lineTo(10, 6); ctx.lineTo(0, 14); ctx.lineTo(-10, 6); ctx.lineTo(-12, -9); ctx.closePath();
      ctx.strokeStyle = C.brass; ctx.lineWidth = 1.6; ctx.stroke();
    },
    longRifles(ctx) {
      // a brass telescopic sight, its lens showing the cross-hairs
      ctx.save(); ctx.rotate(-0.38);
      const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, C.brassLight); g.addColorStop(0.5, C.brass); g.addColorStop(1, C.brassDark);
      rrect(ctx, -15, -3.2, 20, 6.4, 3, g, "#3a2a0a", 0.8);
      rrect(ctx, -16, -4.4, 5, 8.8, 1.5, C.brassDark, "#2a1c08", 0.8);
      line(ctx, -6, -3, -6, 3, "#3a2a0a", 1);
      ctx.restore();
      circle(ctx, 8, -3, 8.4, metal(ctx, 8, -3, 8.4, C.brass, C.brassLight, C.brassDark), "#2a1c08", 1);
      const gl = ctx.createRadialGradient(6, -5, 0.5, 8, -3, 6.4); gl.addColorStop(0, "#9ad0f0"); gl.addColorStop(0.5, "#2a4a6a"); gl.addColorStop(1, "#0c1620");
      circle(ctx, 8, -3, 6.4, gl);
      line(ctx, 2, -3, 14, -3, "#111", 0.9); line(ctx, 8, -9, 8, 3, "#111", 0.9); circle(ctx, 8, -3, 1.3, "#e33");
      ctx.beginPath(); ctx.arc(8, -3, 5, Math.PI * 1.1, Math.PI * 1.45); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 1.2; ctx.stroke();
    },
    mechWeapons(ctx) {
      // a riveted copper boiler with its pressure gauge in the red and steam escaping
      puffI(ctx, -7, -11, 4, "#c8c8c8"); puffI(ctx, -11, -15, 3.4, "#b8b8b8");
      rrect(ctx, -12, -6, 17, 19, 6, metal(ctx, -6, 0, 16, C.copper, "#f0b080", C.copperDark), "#2a1206", 1);
      for (const y of [-1, 7]) { line(ctx, -11.5, y, 4.5, y, "rgba(40,16,4,.6)", 1.2); for (let x = -9; x <= 3; x += 3) circle(ctx, x, y - 1.3, 0.7, "#ffd0a0"); }
      line(ctx, 3, -2, 6, -5, C.brassDark, 3);
      circle(ctx, 7, -7, 7.5, metal(ctx, 7, -7, 7.5, C.brass, C.brassLight, C.brassDark), "#2a1c08", 1);
      circle(ctx, 7, -7, 5.6, "#f2ead2");
      ctx.beginPath(); ctx.arc(7, -7, 4.4, -0.6, 0.5); ctx.strokeStyle = "#d22"; ctx.lineWidth = 1.8; ctx.stroke();
      for (let i = 0; i < 7; i++) { const a = Math.PI * 0.75 + i / 6 * Math.PI * 1.5; line(ctx, 7 + Math.cos(a) * 4, -7 + Math.sin(a) * 4, 7 + Math.cos(a) * 5.3, -7 + Math.sin(a) * 5.3, "#333", 0.7); }
      line(ctx, 7, -7, 10.8, -5.6, "#a01010", 1.3); circle(ctx, 7, -7, 1, "#222");
    },
    governors(ctx) {
      // a fly-ball governor: two brass balls swung out on their arms round a spinning spindle
      ellipse(ctx, 0, 3, 14, 3.4, null, "rgba(236,208,138,.45)", 1);
      rrect(ctx, -7, 10, 14, 4, 1, metal(ctx, 0, 11, 8, C.iron, C.ironLight, C.ironDark), "#111", 0.8);
      line(ctx, 0, -14, 0, 11, "#2a2b30", 2.6); line(ctx, 0, -14, 0, 11, "#b8bac2", 1.1);
      for (const sd of [-1, 1]) {
        line(ctx, 0, -11, sd * 10, 2, C.brassDark, 2.2); line(ctx, 0, -11, sd * 10, 2, C.brassLight, 0.8);
        line(ctx, 0, 5, sd * 5, -4.5, C.brassDark, 1.6);
        circle(ctx, sd * 10, 2, 4.6, metal(ctx, sd * 10, 2, 4.6, C.brass, "#fff2c0", C.brassDark), "#2a1c08", 0.8);
      }
      rrect(ctx, -3, 4, 6, 3.4, 1, C.brass, "#2a1c08", 0.8);
      circle(ctx, 0, -13, 2.2, metal(ctx, 0, -13, 2.2, C.brass, C.brassLight, C.brassDark));
    },
    camo(ctx) { ghillieI(ctx); },
    flakTurret(ctx) {
      // a twin-barrelled flak mount firing into a sky pocked with bursts
      for (const [x, y, r] of [[-8, -10, 4.6], [7, -13, 3.8], [11, -4, 3]]) { puffI(ctx, x, y, r, "#4a4a50", "#1a1a1e"); circle(ctx, x - r * 0.15, y + r * 0.1, r * 0.4, "rgba(255,160,60,.85)"); }
      for (const dx of [-2, 2.5]) { line(ctx, dx, 8, dx + 8, -6, "#141518", 3.4); line(ctx, dx - 0.6, 7.6, dx + 7.4, -6.4, "#8d8f96", 0.9); }
      circle(ctx, 10.5, -7.5, 2.4, "rgba(255,220,120,.9)");
      ellipse(ctx, 0, 9, 9, 5, metal(ctx, -2, 7, 10, C.iron, C.ironLight, C.ironDark), "#111", 0.9);
      rrect(ctx, -12, 10, 24, 4, 1.5, metal(ctx, 0, 11, 12, C.brass, C.brassLight, C.brassDark), "#2a1c08", 0.8);
      rivets(ctx, [[-8, 12], [-3, 12], [3, 12], [8, 12]], "#fff2c0");
    },
    proxFuses(ctx) {
      // a rocket whose fuse senses its quarry: pulses ring out ahead of the nose
      const a = -0.78, nx = -2 + Math.cos(a) * 12, ny = 4 + Math.sin(a) * 12;
      for (const r of [4.5, 8, 11.5]) { ctx.beginPath(); ctx.arc(nx, ny, r, a - 1.0, a + 1.0); ctx.strokeStyle = `rgba(255,214,120,${0.95 - r * 0.05})`; ctx.lineWidth = 1.5; ctx.stroke(); }
      ctx.save(); ctx.translate(-2, 4); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-13, -2.4); ctx.lineTo(-20, 0); ctx.lineTo(-13, 2.4); ctx.closePath(); ctx.fillStyle = "#ffa62e"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12, -3); ctx.lineTo(-15, -6.5); ctx.lineTo(-9, -3); ctx.moveTo(-12, 3); ctx.lineTo(-15, 6.5); ctx.lineTo(-9, 3); ctx.fillStyle = C.ironDark; ctx.fill();
      const g = ctx.createLinearGradient(0, -3, 0, 3); g.addColorStop(0, C.brassLight); g.addColorStop(0.5, C.brass); g.addColorStop(1, C.brassDark);
      rrect(ctx, -13, -3, 19, 6, 2, g, "#2a1c08", 0.8);
      rrect(ctx, 3, -3.3, 2.4, 6.6, 0.6, "#d83a2a");
      ctx.beginPath(); ctx.moveTo(6, -3); ctx.lineTo(12, 0); ctx.lineTo(6, 3); ctx.closePath(); ctx.fillStyle = "#8d8f96"; ctx.fill(); ctx.strokeStyle = "#222"; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.restore();
    },
    breechLoaders(ctx) {
      // the breech swung open and a brass cartridge dropping into the chamber; chevrons for the faster fire
      const g = ctx.createLinearGradient(0, -3, 0, 3); g.addColorStop(0, "#a4a6ae"); g.addColorStop(0.5, "#5a5c64"); g.addColorStop(1, "#1e1f24");
      rrect(ctx, -1, -2, 16, 5.5, 1.5, g, "#111", 0.8);
      rrect(ctx, -12, -4, 12, 10, 1.5, metal(ctx, -8, -2, 10, C.iron, C.ironLight, C.ironDark), "#111", 0.9);
      rrect(ctx, -9, -3.2, 6, 4, 1, "#0a0a0c");
      rrect(ctx, -15, 2, 6, 9, 2, org(ctx, -12, 5, 7, "#7a5030"), "#2a1808", 0.8);
      line(ctx, -12, -4, -16, -11, C.ironDark, 2.6); circle(ctx, -16, -11.5, 2, metal(ctx, -16, -11.5, 2, C.brass, C.brassLight, C.brassDark));
      const cg = ctx.createLinearGradient(-8.5, 0, -3.5, 0); cg.addColorStop(0, C.brassDark); cg.addColorStop(0.45, "#f6dc90"); cg.addColorStop(1, C.brassDark);
      rrect(ctx, -8.4, -15, 4.8, 9, 0.8, cg, "#3a2a0a", 0.7);
      rrect(ctx, -9, -15.6, 6, 1.6, 0.5, C.brassDark);
      ctx.beginPath(); ctx.moveTo(-8.2, -6); ctx.lineTo(-8.2, -4.6); ctx.quadraticCurveTo(-6, -1.4, -3.8, -4.6); ctx.lineTo(-3.8, -6); ctx.closePath(); ctx.fillStyle = "#9a8a7a"; ctx.fill();
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(2 + i * 5, 6.5); ctx.lineTo(5.5 + i * 5, 9.5); ctx.lineTo(2 + i * 5, 12.5); ctx.strokeStyle = i ? C.brassLight : "rgba(236,208,138,.55)"; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.stroke(); }
    },
    greekFire(ctx) {
      // a terracotta pot of Greek fire, flames leaping from its mouth and dripping down its side
      flameI(ctx, 0, -4, 7, 13);
      ellipse(ctx, 0, 5.5, 9.5, 8, org(ctx, -2, 3, 11, "#a8522a"), "#3a1608", 1);
      rrect(ctx, -4, -5, 8, 4.5, 1, org(ctx, -1, -4, 5, "#a8522a"), "#3a1608", 0.8);
      ellipse(ctx, 0, -5, 5.6, 1.8, "#5a2410", "#3a1608", 0.8);
      ctx.beginPath(); for (let i = 0; i <= 8; i++) { const x = -8 + i * 2, y = 5 + (i % 2 ? -1.6 : 1.6); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.strokeStyle = "#1e0c04"; ctx.lineWidth = 1.2; ctx.stroke();
      line(ctx, -8.5, 1.5, 8.5, 1.5, "rgba(30,12,4,.7)", 0.8); line(ctx, -8.5, 8.5, 8.5, 8.5, "rgba(30,12,4,.7)", 0.8);
      ctx.beginPath(); ctx.moveTo(4, -3); ctx.quadraticCurveTo(7, 0, 7.5, 4); ctx.strokeStyle = "rgba(255,150,40,.9)"; ctx.lineWidth = 1.6; ctx.stroke(); circle(ctx, 7.5, 5, 1.3, "#ffd060");
      ellipse(ctx, -4, 3, 2, 3.4, "rgba(255,220,180,.25)");
    },
    veteranDrill(ctx) {
      // a campaign medal: a brass cross pattée on a striped ribbon
      ctx.beginPath(); ctx.moveTo(-7, -15); ctx.lineTo(7, -15); ctx.lineTo(3.4, -2); ctx.lineTo(-3.4, -2); ctx.closePath();
      ctx.fillStyle = "#a02a2a"; ctx.fill(); ctx.strokeStyle = "#3a0a0a"; ctx.lineWidth = 0.8; ctx.stroke();
      line(ctx, -2.2, -15, -1.1, -2, "#e8d8a0", 1.4); line(ctx, 2.2, -15, 1.1, -2, "#e8d8a0", 1.4);
      ctx.save(); ctx.translate(0, 5);
      ctx.beginPath();
      for (let k = 0; k < 4; k++) { const r = k * Math.PI / 2, P = (x, y) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
        for (const [x, y] of [[-1.8, -2], [-5, -9.5], [5, -9.5], [1.8, -2]].map(([x, y]) => P(x, y))) ctx.lineTo(x, y); }
      ctx.closePath(); ctx.fillStyle = metal(ctx, 0, 0, 10, C.brass, "#fff2c0", C.brassDark); ctx.fill(); ctx.strokeStyle = "#3a2a08"; ctx.lineWidth = 0.9; ctx.stroke();
      circle(ctx, 0, 0, 3.6, "#a02a2a", C.brassLight, 1); line(ctx, -1.8, 0, 1.8, 0, "#f6e8c0", 1.2); line(ctx, 0, -1.8, 0, 1.8, "#f6e8c0", 1.2);
      ctx.restore();
    },
    feyWeapons(ctx) {
      // a moon-silver thorn for an arrowhead, glinting at its point
      circle(ctx, 8, -11, 6, "rgba(220,235,255,.25)");
      line(ctx, -13, 13, -4, 4, "#5a3a1e", 2.6);
      leafI(ctx, -11, 11, 6, 2.2, "#7ac050"); leafI(ctx, -11, 11, 6, 3.7, "#5ea040");
      ctx.beginPath(); ctx.moveTo(-7, 7); ctx.quadraticCurveTo(-3, -4, 9, -12); ctx.quadraticCurveTo(2, -1, 1, 10); ctx.quadraticCurveTo(-3, 6, -7, 7); ctx.closePath();
      const g = ctx.createLinearGradient(-6, 8, 6, -8); g.addColorStop(0, "#6a7488"); g.addColorStop(0.5, "#e8f0ff"); g.addColorStop(1, "#9aa8c0");
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#2a3040"; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4, 5); ctx.quadraticCurveTo(0, -3, 8, -11); ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = 0.8; ctx.stroke();
      for (const [x, y, r] of [[9, -12, 3], [3, -3, 1.6]]) { line(ctx, x - r, y, x + r, y, "#fff", 0.9); line(ctx, x, y - r, x, y + r, "#fff", 0.9); }
    },
    feyArmor(ctx) {
      // a barkskin charm: a carved bark disc hung on a cord, its leaf rune glowing
      line(ctx, -8, -15, 0, -7, "#c8b080", 1.2); line(ctx, 8, -15, 0, -7, "#c8b080", 1.2);
      circle(ctx, -4.5, -11, 1.7, "#7ac0d0"); circle(ctx, 4.5, -11, 1.7, "#e6b8ff");
      circle(ctx, 0, 3, 10, org(ctx, 0, 3, 10, "#7a5232"), "#24140a", 1);
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; line(ctx, Math.cos(a) * 7.6, 3 + Math.sin(a) * 7.6, Math.cos(a + 0.08) * 9.6, 3 + Math.sin(a + 0.08) * 9.6, "rgba(30,16,6,.6)", 0.8); }
      circle(ctx, 0, 3, 6.6, "rgba(184,240,138,.18)");
      ctx.save(); ctx.translate(0, 3); ctx.rotate(-Math.PI / 2 - 0.3);
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.quadraticCurveTo(0, -4.4, 5.5, 0); ctx.quadraticCurveTo(0, 4.4, -5, 0); ctx.strokeStyle = "#c8ff98"; ctx.lineWidth = 1.4; ctx.stroke();
      line(ctx, -5, 0, 4.5, 0, "#c8ff98", 1); for (const x of [-1.5, 1.5]) { line(ctx, x, 0, x + 1.8, -2, "#c8ff98", 0.8); line(ctx, x, 0, x + 1.8, 2, "#c8ff98", 0.8); }
      ctx.restore();
      circle(ctx, 0, -7, 1.6, C.brass);
    },
    beastWeapons(ctx) {
      // three great curved talons, a fresh raking scratch behind them
      for (let k = 0; k < 3; k++) { line(ctx, -13 + k * 7, -9, -1 + k * 7, 13, "rgba(120,10,10,.6)", 2.4); line(ctx, -13 + k * 7, -9, -1 + k * 7, 13, "rgba(230,60,40,.75)", 1); }
      ellipse(ctx, -2, -12, 11, 4.5, org(ctx, -2, -13, 11, "#4a3a2e"), "#1a120c", 0.8);
      for (let k = 0; k < 3; k++) {
        const x = -9 + k * 6.5, y0 = -11 + Math.abs(k - 1) * 1.5;
        ctx.beginPath(); ctx.moveTo(x - 3, y0); ctx.quadraticCurveTo(x + 8, y0 + 6, x + 4, y0 + 20); ctx.quadraticCurveTo(x + 4.5, y0 + 7, x + 3, y0); ctx.closePath();
        const g = ctx.createLinearGradient(x, y0, x + 4, y0 + 20); g.addColorStop(0, "#d8cdb0"); g.addColorStop(0.5, "#fbf6e8"); g.addColorStop(0.92, "#d0c4a4"); g.addColorStop(1, "#5a4a38");
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#2a1e12"; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - 1, y0 + 1); ctx.quadraticCurveTo(x + 5.5, y0 + 6, x + 3.6, y0 + 15); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 0.7; ctx.stroke();
      }
    },
    beastArmor(ctx) {
      // a thick, scarred hide stretched out like a pelt
      const pts = [[0, -13], [5, -11], [11, -14], [10, -7], [8, 0], [12, 7], [8, 11], [3, 9], [0, 13], [-3, 9], [-8, 11], [-12, 7], [-8, 0], [-10, -7], [-11, -14], [-5, -11]];
      ctx.beginPath();
      for (let i = 0; i <= pts.length; i++) { const p = pts[i % pts.length], q = pts[(i + 1) % pts.length], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; i ? ctx.quadraticCurveTo(p[0], p[1], mx, my) : ctx.moveTo(mx, my); }
      ctx.closePath(); ctx.fillStyle = org(ctx, 0, -1, 14, "#8a6440"); ctx.fill(); ctx.strokeStyle = "#2a1a0c"; ctx.lineWidth = 1; ctx.stroke();
      ellipse(ctx, 0, 0, 4.5, 8.5, "rgba(235,205,155,.22)");
      ctx.setLineDash([1.6, 1.4]); line(ctx, 0, -11, 0, 11, "rgba(40,24,10,.75)", 1); ctx.setLineDash([]);
      for (let i = 0; i < 16; i++) { const x = -8 + hash(i, 7, 2) * 16, y = -9 + hash(i, 8, 2) * 18; line(ctx, x, y, x + 1, y + 2.4, "rgba(50,30,14,.55)", 0.8); }
      line(ctx, -6, -4, 4, 5, "#e8c8a0", 1.1); for (let i = 0; i < 4; i++) { const x = -4.5 + i * 2.8, y = -2.6 + i * 2.6; line(ctx, x - 1, y + 1.2, x + 1, y - 1.2, "#3a2210", 0.7); }
    },
    graspingRoots(ctx) {
      // roots reaching up out of the earth, wrapped round a winged flyer and hauling it down
      ellipse(ctx, 0, 11, 13, 3.6, "#3a2a18", "#1a1008", 0.8);
      for (const [x, y] of [[-9, -15], [9, -15]]) { line(ctx, x, y, x, y + 5, "rgba(236,208,138,.8)", 1.3); line(ctx, x - 1.6, y + 3.4, x, y + 5, "rgba(236,208,138,.8)", 1.3); line(ctx, x + 1.6, y + 3.4, x, y + 5, "rgba(236,208,138,.8)", 1.3); }
      // a bird of prey, wings flung up as it is dragged down
      for (const [x0, cx, x1, y1] of [[-8, -9, -2, -1], [8, 9, 2, -1], [0, -2, 0, 0]]) {
        ctx.beginPath(); ctx.moveTo(x0, 11); ctx.quadraticCurveTo(cx, 4, x1, y1);
        ctx.strokeStyle = "#4a2e16"; ctx.lineWidth = 3.4; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = "#9a7146"; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-1.5, -7); ctx.quadraticCurveTo(-7, -9, -13, -14); ctx.lineTo(-11, -10.5); ctx.lineTo(-13, -10); ctx.lineTo(-10, -7.5); ctx.lineTo(-11.5, -6.5); ctx.quadraticCurveTo(-5, -4, -1.5, -3.5);
      ctx.lineTo(1.5, -3.5); ctx.quadraticCurveTo(5, -4, 11.5, -6.5); ctx.lineTo(10, -7.5); ctx.lineTo(13, -10); ctx.lineTo(11, -10.5); ctx.lineTo(13, -14); ctx.quadraticCurveTo(7, -9, 1.5, -7); ctx.closePath();
      ctx.fillStyle = "#c89a5a"; ctx.fill(); ctx.strokeStyle = "#2a1c0e"; ctx.lineWidth = 0.9; ctx.stroke();
      ellipse(ctx, 0, -4.5, 2.4, 3.8, "#8a6038", "#2a1c0e", 0.7); circle(ctx, 0, -9, 1.9, "#8a6038", "#2a1c0e", 0.7);
      ctx.beginPath(); ctx.moveTo(0, -10.8); ctx.lineTo(1.2, -12.6); ctx.lineTo(-1.2, -12.6); ctx.closePath(); ctx.fillStyle = "#e8c050"; ctx.fill();
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 2, -0.5); ctx.quadraticCurveTo(sd * 4.5, -3, sd * 1.5, -4.5); ctx.strokeStyle = "#4a2e16"; ctx.lineWidth = 1.6; ctx.stroke(); }
      for (const [x, y] of [[-8, 4], [8, 4], [1.5, 2]]) leafI(ctx, x, y, 4, x < 0 ? -2.6 : x > 2 ? -0.5 : -1.2, "#6aa040");
    },
    blightbloom(ctx) {
      // a noxious flower exhaling a sickly poison cloud
      for (const [x, y, r] of [[-9, -6, 5], [8, -9, 4.4], [10, 2, 3.6], [-11, 3, 3.4]]) circle(ctx, x, y, r, "rgba(150,200,60,.32)");
      ctx.beginPath(); ctx.moveTo(0, 13); ctx.quadraticCurveTo(-2, 6, 0, 1); ctx.strokeStyle = "#3a5a20"; ctx.lineWidth = 2; ctx.stroke();
      leafI(ctx, -1, 9, 7, Math.PI + 0.5, "#4a6a2a"); leafI(ctx, 0, 7, 6, -0.5, "#567a30");
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU - Math.PI / 2;
        ctx.save(); ctx.translate(0, -2); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4.5, -3.6, 10, 0); ctx.quadraticCurveTo(4.5, 3.6, 0, 0);
        const g = ctx.createLinearGradient(0, 0, 10, 0); g.addColorStop(0, "#2a0e32"); g.addColorStop(0.6, "#6a2a7a"); g.addColorStop(1, "#b070c8");
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#1a0820"; ctx.lineWidth = 0.6; ctx.stroke();
        ctx.restore();
      }
      circle(ctx, 0, -2, 3.4, "#c8e040", "#4a5a10", 0.8);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; circle(ctx, Math.cos(a) * 1.8, -2 + Math.sin(a) * 1.8, 0.6, "#4a5a10"); }
      for (const [x, y] of [[-6, -12], [3, -14], [-2, -10]]) circle(ctx, x, y, 1.2, "rgba(200,240,80,.85)");
    },
    thornwallWard(ctx) {
      // a ward rune glowing over a hedge of briar stakes
      const gl = ctx.createRadialGradient(0, -7, 1, 0, -7, 10); gl.addColorStop(0, "rgba(200,255,180,.7)"); gl.addColorStop(1, "rgba(160,250,150,0)");
      circle(ctx, 0, -7, 10, gl);
      circle(ctx, 0, -7, 6.5, null, "#d8ffc0", 1.3);
      line(ctx, 0, -12, 0, -2, "#d8ffc0", 1.2); line(ctx, -3.6, -9.5, 3.6, -4.5, "#d8ffc0", 1); line(ctx, 3.6, -9.5, -3.6, -4.5, "#d8ffc0", 1);
      for (let i = 0; i < 5; i++) {
        const x = -12 + i * 6, h = 11 + (i % 2) * 3;
        ctx.beginPath(); ctx.moveTo(x - 2, 13); ctx.quadraticCurveTo(x + 2, 13 - h * 0.6, x + 1, 13 - h); ctx.quadraticCurveTo(x + 3.5, 13 - h * 0.5, x + 2.4, 13); ctx.closePath();
        ctx.fillStyle = org(ctx, x, 6, 8, "#5a3a1e"); ctx.fill(); ctx.strokeStyle = "#1e1008"; ctx.lineWidth = 0.7; ctx.stroke();
        for (let k = 0; k < 3; k++) { const y = 11 - k * 3.6; line(ctx, x + 1, y, x + 4, y - 2, "#d8c890", 1); }
      }
      ctx.beginPath(); ctx.moveTo(-14, 8); ctx.bezierCurveTo(-6, 3, 4, 10, 14, 5); ctx.strokeStyle = "#3f6a2a"; ctx.lineWidth = 1.8; ctx.stroke();
      leafI(ctx, -4, 6, 4.5, -0.8, "#7ab050"); leafI(ctx, 8, 7, 4.5, -2.2, "#7ab050");
    },
    heartwoodBark(ctx) {
      // the cut end of an oak limb: bark round tight growth rings and a ruddy heartwood core, a new shoot on top
      circle(ctx, 0, 2, 13, org(ctx, 0, 2, 13, "#4a3018"), "#1a0e06", 1);
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; line(ctx, Math.cos(a) * 11, 2 + Math.sin(a) * 11, Math.cos(a + 0.1) * 12.8, 2 + Math.sin(a + 0.1) * 12.8, "rgba(10,6,2,.6)", 0.9); }
      circle(ctx, 0, 2, 10.6, metal(ctx, 0, 2, 10.6, "#c8945a", "#ecc890", "#8a5a30"));
      for (const r of [8.6, 6.6, 4.8]) { ctx.beginPath(); ctx.ellipse(0.4, 2.3, r, r * 0.95, 0, 0, TAU); ctx.strokeStyle = "rgba(110,60,25,.6)"; ctx.lineWidth = 0.9; ctx.stroke(); }
      circle(ctx, 0.6, 2.5, 3.2, "#8a2e18"); circle(ctx, 0.6, 2.5, 1.4, "#d86a30");
      line(ctx, 0.6, 2.5, 8, -3, "rgba(60,30,10,.6)", 0.8);
      ctx.beginPath(); ctx.moveTo(3, -10); ctx.quadraticCurveTo(4, -13, 6, -15); ctx.strokeStyle = "#4a7a2a"; ctx.lineWidth = 1.4; ctx.stroke();
      leafI(ctx, 5, -13, 6, -0.3, "#8ac050"); leafI(ctx, 5, -13, 5.5, -2.6, "#6aa040");
    },
    moonsilverArrows(ctx) {
      // a moon-silver arrow under a crescent moon
      circle(ctx, -4, -4, 11, "rgba(220,235,255,.12)");
      crescent(ctx, -4, -4, 9.5, "#e8f0ff");
      line(ctx, -12, 12, 9, -9, "#3a2410", 2.4); line(ctx, -12, 12, 9, -9, "#a07a4a", 1);
      leafI(ctx, -11, 11, 6, -2.1, "#a8e070"); leafI(ctx, -11, 11, 6, 0.55, "#7ac050");
      ctx.beginPath(); ctx.moveTo(13, -13); ctx.lineTo(5, -10); ctx.lineTo(8, -8); ctx.lineTo(10, -5); ctx.closePath();
      ctx.fillStyle = "#f2f6ff"; ctx.fill(); ctx.strokeStyle = "#5a6a8a"; ctx.lineWidth = 0.8; ctx.stroke();
      for (const [x, y, r] of [[13, -13, 3.2], [-9, -9, 1.6]]) { line(ctx, x - r, y, x + r, y, "#fff", 0.9); line(ctx, x, y - r, x, y + r, "#fff", 0.9); }
    },
    shapedCharges(ctx) {
      // a rocket's copper-lined cone warhead punching a hot jet clean through a riveted plate
      ctx.save(); ctx.translate(2, -1); ctx.rotate(0.12);
      rrect(ctx, 1, -10, 6, 20, 1, metal(ctx, 3, -4, 12, C.iron, C.ironLight, C.ironDark), "#111", 0.9);
      for (const y of [-7, 0, 7]) { circle(ctx, 4, y, 1, "#1a1a1e"); circle(ctx, 3.7, y - 0.3, 0.5, "#d8dce4"); }
      ctx.beginPath(); ctx.moveTo(1, -3.6); ctx.lineTo(4, -2); ctx.lineTo(3, 0); ctx.lineTo(4.6, 2.4); ctx.lineTo(1, 3.6); ctx.closePath(); ctx.fillStyle = "#1a0a04"; ctx.fill();
      ellipse(ctx, 4, 0, 2.4, 3.6, "rgba(255,150,40,.85)");
      ctx.beginPath(); ctx.moveTo(7, -2.4); ctx.lineTo(15, 0); ctx.lineTo(7, 2.4); ctx.closePath(); ctx.fillStyle = "#fff0a0"; ctx.fill();
      for (const [x, y] of [[10, -5], [12, 4], [9, 6], [13, -3]]) line(ctx, 8, y * 0.3, x, y, "#ffb347", 1.1);
      ctx.restore();
      const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, C.brassLight); g.addColorStop(0.5, C.brass); g.addColorStop(1, C.brassDark);
      rrect(ctx, -15, -3.2, 12, 6.4, 1.5, g, "#2a1c08", 0.8);
      ctx.beginPath(); ctx.moveTo(-3, -3.6); ctx.lineTo(2, 0); ctx.lineTo(-3, 3.6); ctx.closePath(); ctx.fillStyle = metal(ctx, -2, -1, 5, C.copper, "#f8c090", C.copperDark); ctx.fill(); ctx.strokeStyle = "#2a1206"; ctx.lineWidth = 0.7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-13, -3); ctx.lineTo(-16, -7); ctx.lineTo(-10, -3); ctx.moveTo(-13, 3); ctx.lineTo(-16, 7); ctx.lineTo(-10, 3); ctx.fillStyle = C.ironDark; ctx.fill();
    },
    venomGlands(ctx) {
      // a dripping fang with a swollen, glowing venom gland at its root
      const gl = ctx.createRadialGradient(-3, -6, 1, -3, -6, 11); gl.addColorStop(0, "rgba(190,255,90,.55)"); gl.addColorStop(1, "rgba(150,230,60,0)"); circle(ctx, -3, -6, 11, gl);
      ellipse(ctx, -3, -7, 8, 6, metal(ctx, -3, -7, 8, "#7ab830", "#d8ff90", "#2a4a10"), "#1a2a08", 0.9);
      for (const [x, y] of [[-6, -9], [-1, -5], [-4, -4]]) circle(ctx, x, y, 0.9, "rgba(40,70,10,.6)");
      ctx.beginPath(); ctx.moveTo(1, -6); ctx.quadraticCurveTo(9, -2, 7, 10); ctx.quadraticCurveTo(4, 0, -1, -2); ctx.closePath();
      const g = ctx.createLinearGradient(0, -6, 7, 10); g.addColorStop(0, "#d8ccb0"); g.addColorStop(0.5, "#fbf6e8"); g.addColorStop(1, "#c8bc9c");
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#2a2014"; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, -3); ctx.quadraticCurveTo(6, 0, 6.4, 7); ctx.strokeStyle = "rgba(160,230,60,.9)"; ctx.lineWidth = 0.9; ctx.stroke();
      for (const [x, y, r] of [[7, 13, 1.8], [3, 14, 1.2]]) { ctx.beginPath(); ctx.moveTo(x, y - r * 2.2); ctx.quadraticCurveTo(x + r, y, x, y + r * 0.8); ctx.quadraticCurveTo(x - r, y, x, y - r * 2.2); ctx.fillStyle = "#b8f040"; ctx.fill(); }
    },
    heartwoodSap(ctx) {
      // a tap in living bark brimming with glowing amber sap that feeds a caster's well of energy
      ctx.beginPath(); ctx.moveTo(-14, -14); ctx.lineTo(-4, -14); ctx.quadraticCurveTo(-3, 0, -6, 14); ctx.lineTo(-14, 14); ctx.closePath();
      ctx.fillStyle = org(ctx, -9, -2, 12, "#5a3a1e"); ctx.fill();
      for (let i = 0; i < 4; i++) line(ctx, -12 + i * 2.2, -13, -12.5 + i * 2.4, 13, "rgba(20,10,4,.5)", 0.9);
      rrect(ctx, -5, -6, 8, 3, 1, C.woodLight, "#2a1808", 0.7);
      const gl = ctx.createRadialGradient(4, 6, 1, 4, 6, 11); gl.addColorStop(0, "rgba(140,200,255,.55)"); gl.addColorStop(1, "rgba(140,200,255,0)"); circle(ctx, 4, 6, 11, gl);
      ctx.beginPath(); ctx.moveTo(3, -3); ctx.quadraticCurveTo(4.6, 0, 3.4, 1.5); ctx.strokeStyle = "#ffb030"; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, -1); ctx.bezierCurveTo(12, 6, 10, 14, 4, 14); ctx.bezierCurveTo(-2, 14, -4, 6, 4, -1);
      const g = ctx.createRadialGradient(2, 6, 0.5, 4, 8, 8); g.addColorStop(0, "#fff0b0"); g.addColorStop(0.5, "#f0a030"); g.addColorStop(1, "#8a4a10");
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "#4a2408"; ctx.lineWidth = 0.8; ctx.stroke();
      circle(ctx, 4, 9, 2.4, "#bfe6ff"); circle(ctx, 4, 9, 1.1, "#fff");
      for (const [x, y] of [[10, -6], [13, 0], [-1, -11]]) { line(ctx, x - 1.6, y, x + 1.6, y, "#bfe6ff", 1); line(ctx, x, y - 1.6, x, y + 1.6, "#bfe6ff", 1); }
    },
    patientHunter(ctx) {
      // a bow held at full draw, its arrowhead kindled amber by the long wait; a little sand-glass counts it down
      ctx.beginPath(); ctx.moveTo(-4, -14); ctx.quadraticCurveTo(10, 0, -4, 14); ctx.strokeStyle = "#3a2410"; ctx.lineWidth = 3.4; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = "#a07a4a"; ctx.lineWidth = 1.4; ctx.stroke();
      leafI(ctx, 3, -6, 4.5, -0.9, "#7ac050"); leafI(ctx, 3, 6, 4.5, 0.9, "#7ac050");
      line(ctx, -4, -14, -10, 0, "#e8e0c8", 0.9); line(ctx, -10, 0, -4, 14, "#e8e0c8", 0.9);
      const gl = ctx.createRadialGradient(12, 0, 0.5, 12, 0, 7); gl.addColorStop(0, "rgba(255,220,120,.95)"); gl.addColorStop(1, "rgba(255,170,60,0)"); circle(ctx, 12, 0, 7, gl);
      line(ctx, -12, 0, 9, 0, "#6a4a28", 1.6);
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(8.5, -2.6); ctx.lineTo(9.5, 0); ctx.lineTo(8.5, 2.6); ctx.closePath(); ctx.fillStyle = "#ffe8a0"; ctx.fill(); ctx.strokeStyle = "#a06010"; ctx.lineWidth = 0.6; ctx.stroke();
      leafI(ctx, -12, 0, 4, -2.6, "#a8e070"); leafI(ctx, -12, 0, 4, 2.6, "#a8e070");
      ctx.save(); ctx.translate(-9, 10);
      ctx.beginPath(); ctx.moveTo(-3, -4); ctx.lineTo(3, -4); ctx.lineTo(0, 0); ctx.lineTo(3, 4); ctx.lineTo(-3, 4); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = "rgba(220,240,255,.5)"; ctx.fill(); ctx.strokeStyle = "#5a3a1e"; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-1.8, 3.4); ctx.lineTo(1.8, 3.4); ctx.lineTo(0, 1); ctx.closePath(); ctx.fillStyle = "#e8c070"; ctx.fill();
      line(ctx, -3.6, -4.4, 3.6, -4.4, "#5a3a1e", 1.2); line(ctx, -3.6, 4.4, 3.6, 4.4, "#5a3a1e", 1.2);
      ctx.restore();
    },
    bloomsong(ctx) {
      // a song-note grown from a vine, blossoming, with healing motes rising
      ctx.beginPath(); ctx.moveTo(-3, 9); ctx.quadraticCurveTo(-2, -2, -3, -12); ctx.quadraticCurveTo(4, -11, 9, -8); ctx.quadraticCurveTo(8, -1, 9, 5);
      ctx.strokeStyle = "#2e5a1e"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = "#7ac050"; ctx.lineWidth = 1; ctx.stroke();
      for (const [x, y, c] of [[-6, 9, "#f4c8e0"], [6, 5, "#fff4d0"]]) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; ellipse(ctx, x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 2.4, 2.4, c, "rgba(90,40,60,.5)", 0.5); } circle(ctx, x, y, 1.5, "#e8c040"); }
      leafI(ctx, -3, -4, 5, Math.PI - 0.4, "#5ea040"); leafI(ctx, 9, -3, 4.5, -0.3, "#5ea040");
      for (const [x, y] of [[-11, -2], [-9, -9], [12, -12]]) { line(ctx, x - 1.6, y, x + 1.6, y, "#c8ffb0", 1.1); line(ctx, x, y - 1.6, x, y + 1.6, "#c8ffb0", 1.1); }
    },
    wispLanterns(ctx) {
      // a seed-pod lantern hung from a twig, a blue wisp glowing inside it
      line(ctx, -12, -13, 10, -11, "#4a2e16", 2); leafI(ctx, 6, -11, 5, -0.6, "#6aa040");
      line(ctx, 0, -12, 0, -7, "#c8b080", 0.9);
      const gl = ctx.createRadialGradient(0, 2, 1, 0, 2, 13); gl.addColorStop(0, "rgba(160,220,255,.7)"); gl.addColorStop(1, "rgba(140,200,255,0)"); circle(ctx, 0, 2, 13, gl);
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.bezierCurveTo(9, -5, 9, 10, 0, 12); ctx.bezierCurveTo(-9, 10, -9, -5, 0, -7); ctx.fillStyle = "rgba(240,200,120,.55)"; ctx.fill(); ctx.strokeStyle = "#6a4420"; ctx.lineWidth = 1; ctx.stroke();
      for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(k * 4.5, 2.5, 0, 12); ctx.strokeStyle = "rgba(110,70,30,.7)"; ctx.lineWidth = 0.8; ctx.stroke(); }
      circle(ctx, 0, 3, 3.6, "#bfe6ff"); circle(ctx, 0, 3, 1.8, "#ffffff");
      ctx.beginPath(); ctx.moveTo(0, -0.5); ctx.quadraticCurveTo(2.5, -3, 1, -5); ctx.strokeStyle = "rgba(220,240,255,.8)"; ctx.lineWidth = 1; ctx.stroke();
      rrect(ctx, -2, 11.5, 4, 2.5, 1, "#6a4420");
    },
    boarCharge(ctx) {
      // a boar's head lowered for the charge, tusk first, dust and speed lines streaming behind
      for (let i = 0; i < 3; i++) line(ctx, -15, -6 + i * 6, -8, -6 + i * 6, "rgba(236,208,138,.7)", 1.6);
      for (const [x, y, r] of [[-9, 9, 2.8], [-13, 7, 2.2]]) circle(ctx, x, y, r, "rgba(170,140,100,.5)");
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(0, -13, 7, -6); ctx.quadraticCurveTo(10, -3, 14, 1); ctx.quadraticCurveTo(15, 4, 12, 5); ctx.quadraticCurveTo(5, 6, 1, 9);
      ctx.quadraticCurveTo(-6, 10, -9, 5); ctx.closePath(); ctx.fillStyle = org(ctx, 0, -2, 13, "#5a3e2a"); ctx.fill(); ctx.strokeStyle = "#1a0e06"; ctx.lineWidth = 0.9; ctx.stroke();
      for (let i = 0; i < 7; i++) { const x = -7 + i * 2.2; line(ctx, x, -8 - Math.sin(i / 6 * Math.PI) * 3, x - 1.4, -11 - Math.sin(i / 6 * Math.PI) * 3.4, "#2a1a0e", 1.2); }
      ellipse(ctx, 13.4, 2.6, 1.8, 2.4, "#8a5a48", "#2a1408", 0.6);
      ctx.beginPath(); ctx.moveTo(9, 4.5); ctx.quadraticCurveTo(13, 6, 13, 0.5); ctx.quadraticCurveTo(11.5, 4, 8, 3); ctx.closePath(); ctx.fillStyle = "#f4ecd6"; ctx.fill(); ctx.strokeStyle = "#3a3020"; ctx.lineWidth = 0.6; ctx.stroke();
      circle(ctx, 5, -4, 1.4, "#e83020"); circle(ctx, 5.3, -4.3, 0.5, "#ffd0a0");
      ctx.beginPath(); ctx.moveTo(-2, -9); ctx.lineTo(0, -14); ctx.lineTo(2, -9); ctx.closePath(); ctx.fillStyle = "#4a3020"; ctx.fill();
    },
    shadowdance(ctx) {
      // a curved blade whirling, trailing violet afterimages
      ctx.beginPath(); ctx.arc(0, 0, 13, Math.PI * 0.9, Math.PI * 1.7); ctx.strokeStyle = "rgba(200,160,255,.5)"; ctx.setLineDash([2, 2.5]); ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
      for (let k = 2; k >= 0; k--) {
        ctx.save(); ctx.translate(-k * 4.5, k * 1.5); ctx.rotate(-k * 0.22); ctx.globalAlpha = k ? 0.42 / k : 1;
        ctx.beginPath(); ctx.moveTo(-3, 11); ctx.quadraticCurveTo(10, 1, 5, -13); ctx.quadraticCurveTo(5, 1, -6, 9); ctx.closePath();
        const g = ctx.createLinearGradient(-4, 10, 6, -12); g.addColorStop(0, k ? "#6a3aa0" : "#8a7ab0"); g.addColorStop(0.6, k ? "#a070e0" : "#f2eeff"); g.addColorStop(1, "#c8b8ff");
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = k ? "rgba(60,20,100,.6)" : "#2a1a40"; ctx.lineWidth = 0.8; ctx.stroke();
        if (!k) { line(ctx, -7, 8, -1, 13, "#2a1a10", 2.4); line(ctx, -6.5, 12.5, -9.5, 15, "#3a2818", 2.6); circle(ctx, -4.2, 10.5, 1.4, "#b46cff"); }
        ctx.restore();
      }
    },
  };
  function upgradeIcon(ctx, kind, size) {
    const s = size / 48;
    ctx.scale(s, s);
    if (upgradeFaction(kind) === "court") courtPlate(ctx); else concordPlate(ctx);
    if (UPI[kind]) { UPI[kind](ctx); return; }
    if (kind === "tonic") { rrect(ctx, -6, -6, 12, 17, 4, "rgba(170,90,210,.9)", "#ddd", 1.5); rrect(ctx, -3, -13, 6, 7, 1, "#6e4c2c"); }
    else if (kind === "mines") { circle(ctx, 0, 2, 11, "rgba(90,70,45,.9)"); circle(ctx, 0, 2, 7, C.brass, C.brassDark, 1.5); circle(ctx, 0, 2, 2.5, "#e33"); line(ctx, -12, -10, -6, -4, "#ffb347", 2); line(ctx, 12, -10, 6, -4, "#ffb347", 2); }
    else if (kind === "steelcore") { rrect(ctx, -3, -12, 6, 20, 3, "#9aa0aa", "#333", 1); ctx.beginPath(); ctx.moveTo(-3, -9); ctx.lineTo(0, -15); ctx.lineTo(3, -9); ctx.fillStyle = "#d8dce4"; ctx.fill(); rrect(ctx, -3.5, 6, 7, 6, 1, C.brass); }
    else if (kind === "skyRockets") { for (const dx of [-6, 6]) { rrect(ctx, dx - 2.5, -8, 5, 16, 2, C.brass, "#333", 0.8); ctx.beginPath(); ctx.moveTo(dx - 2.5, -8); ctx.lineTo(dx, -14); ctx.lineTo(dx + 2.5, -8); ctx.fillStyle = "#c33"; ctx.fill(); circle(ctx, dx, 11, 2.5, "#ffb347"); } }
    else if (kind === "farsight") { ellipse(ctx, 0, 0, 13, 8, "#f4ecd8", "#6a3a5a", 1.5); circle(ctx, 0, 0, 5.5, "#5ad0a0"); circle(ctx, 0, 0, 2.6, "#111"); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; circle(ctx, Math.cos(a) * 16, Math.sin(a) * 16, 1.2, "#e8e0ff"); } }
    else if (kind === "packInstinct") { for (const [x, y] of [[-6, -4], [6, -4], [0, 7]]) { ellipse(ctx, x, y, 4.5, 3.6, "#8a8892"); circle(ctx, x - 3.5, y - 3.5, 1.4, "#8a8892"); circle(ctx, x + 3.5, y - 3.5, 1.4, "#8a8892"); circle(ctx, x - 1.3, y - 4.8, 1.2, "#8a8892"); circle(ctx, x + 1.3, y - 4.8, 1.2, "#8a8892"); } }
    else if (kind === "shrapnel") { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; line(ctx, Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a) * 14, Math.sin(a) * 14, "#ffb347", 2); } circle(ctx, 0, 0, 5, "#222"); }
  }
  function cmdIcon(ctx, kind, size) {
    const s = size / 48; ctx.scale(s, s);
    if (bossCmdIcon(ctx, kind)) return;                    // Dragon / Roost abilities
    const c = "#ecd08a";
    if (kind === "move") { ctx.beginPath(); ctx.moveTo(-12, 10); ctx.lineTo(10, -10); ctx.moveTo(10, -10); ctx.lineTo(-1, -10); ctx.moveTo(10, -10); ctx.lineTo(10, 1); ctx.strokeStyle = c; ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.stroke(); }
    else if (kind === "stop") { rrect(ctx, -10, -10, 20, 20, 3, "#a33", c, 2); }
    else if (kind === "hold") { ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(11, -7); ctx.lineTo(9, 7); ctx.lineTo(0, 13); ctx.lineTo(-9, 7); ctx.lineTo(-11, -7); ctx.closePath(); ctx.fillStyle = C.iron; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke(); }
    else if (kind === "attack") { line(ctx, -11, 11, 11, -11, "#ddd", 3); line(ctx, -11, -11, 11, 11, "#ddd", 3); line(ctx, -13, 6, -6, 13, c, 3); line(ctx, 13, 6, 6, 13, c, 3); }
    else if (kind === "gather") { line(ctx, -10, 12, 8, -6, C.woodLight, 3.5); ctx.beginPath(); ctx.arc(8, -6, 10, Math.PI * 0.75, Math.PI * 1.75); ctx.strokeStyle = "#bbb"; ctx.lineWidth = 3; ctx.stroke(); }
    else if (kind === "repair") { line(ctx, -10, 10, 6, -6, "#bbb", 4); circle(ctx, 8, -8, 6, null, "#bbb", 3.5); rrect(ctx, 6, -16, 5, 7, 1, "#2b2620"); }
    else if (kind === "build") { line(ctx, -10, 12, 6, -4, C.woodLight, 3.5); rrect(ctx, -2, -14, 18, 8, 2, "#999", "#333", 1); }
    else if (kind === "rally") { line(ctx, -6, 14, -6, -12, "#ccc", 2.5); ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(12, -6); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fillStyle = "#c33"; ctx.fill(); }
    else if (kind === "back") { ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-10, 0); ctx.moveTo(-10, 0); ctx.lineTo(-2, -8); ctx.moveTo(-10, 0); ctx.lineTo(-2, 8); ctx.strokeStyle = c; ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.stroke(); }
    else if (kind === "cancel") { line(ctx, -9, -9, 9, 9, "#d55", 4); line(ctx, -9, 9, 9, -9, "#d55", 4); }
    else if (kind === "snipe") { circle(ctx, 0, 0, 12, null, "#ff6a4a", 2.5); line(ctx, -16, 0, -6, 0, "#ff6a4a", 2); line(ctx, 6, 0, 16, 0, "#ff6a4a", 2); line(ctx, 0, -16, 0, -6, "#ff6a4a", 2); line(ctx, 0, 6, 0, 16, "#ff6a4a", 2); circle(ctx, 0, 0, 2.5, "#fff"); }
    else if (kind === "unload") { rrect(ctx, -12, 2, 24, 12, 2, "#5a3e24", c, 1.5); ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 6); ctx.moveTo(-7, -1); ctx.lineTo(0, 6); ctx.lineTo(7, -1); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); }
    else if (kind === "camoCmd") { ghillieI(ctx); ctx.setLineDash([2, 3]); circle(ctx, 0, 0, 17, null, "rgba(200,230,170,.7)", 1.4); ctx.setLineDash([]); }
    // Stormcaller's Call Lightning: a bolt forking out of a storm cloud
    else if (kind === "lightningCmd") {
      for (const [x, y, r] of [[-7, -8, 6.5], [1, -11, 7.5], [8.5, -7, 5.8], [0, -5, 7]]) puffI(ctx, x, y, r, "#4c5470", "#1c2030");
      ellipse(ctx, 1, -2.5, 14, 3, "#2a3048");
      const gl = ctx.createRadialGradient(0, 5, 1, 0, 5, 14); gl.addColorStop(0, "rgba(170,210,255,.55)"); gl.addColorStop(1, "rgba(170,210,255,0)"); circle(ctx, 0, 5, 14, gl);
      ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(-5, 5); ctx.lineTo(-0.5, 5.5); ctx.lineTo(-6, 16); ctx.lineTo(6, 2.5); ctx.lineTo(1.5, 2); ctx.lineTo(6, -4); ctx.closePath();
      ctx.fillStyle = "#fffbe0"; ctx.fill(); ctx.strokeStyle = "#7ab8ff"; ctx.lineWidth = 1.2; ctx.stroke();
      line(ctx, 4, 0, 10, 7, "#cfe6ff", 1.2); line(ctx, 10, 7, 9, 11, "#cfe6ff", 1);
    }
    // Thornweaver's Grasping Roots: gnarled roots clawing up out of a ring of torn earth
    else if (kind === "rootsCmd") {
      ellipse(ctx, 0, 9, 15, 5.5, "rgba(50,34,18,.9)", "#9a7146", 1);
      ellipse(ctx, 0, 9, 10, 3.4, "#1a1008");
      for (let i = 0; i < 5; i++) {
        const x0 = -9 + i * 4.5, tip = [x0 * 0.4 + (i - 2) * 0.6, -13 + Math.abs(i - 2) * 2.5];
        ctx.beginPath(); ctx.moveTo(x0, 9); ctx.quadraticCurveTo(x0 * 1.6, -2, tip[0], tip[1]);
        ctx.strokeStyle = "#3e2612"; ctx.lineWidth = 4 - Math.abs(i - 2) * 0.5; ctx.lineCap = "round"; ctx.stroke();
        ctx.strokeStyle = "#a07a4a"; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo(tip[0] - (i - 2) * 2.5, tip[1] - 2, tip[0] - (i - 2) * 3.5, tip[1] + 1.5); ctx.strokeStyle = "#3e2612"; ctx.lineWidth = 1.6; ctx.stroke();
      }
      for (const [x, y] of [[-10, 0], [10, -1], [-4, -6], [5, -7]]) line(ctx, x, y, x + (x < 0 ? -2.4 : 2.4), y - 1.6, "#d8c890", 1);
      leafI(ctx, -7, 2, 4.5, -2.4, "#7ab050"); leafI(ctx, 7, 1, 4.5, -0.7, "#7ab050");
    }
    // dragon: Take Off (wings flung wide over an upward arrow) / Land (wings cupped, settling onto the ground)
    else if (kind === "takeoffCmd" || kind === "landCmd") {
      const up = kind === "takeoffCmd";
      if (!up) { ellipse(ctx, 0, 13, 14, 3, "rgba(60,44,26,.9)"); for (const sd of [-1, 1]) line(ctx, sd * 8, 11, sd * 15, 9, "rgba(236,208,138,.6)", 1.3); }
      for (const sd of [-1, 1]) {
        ctx.save(); ctx.scale(sd, 1); ctx.translate(0, up ? -1 : 3); if (!up) ctx.rotate(0.55);
        ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(9, -11); ctx.lineTo(17, -7);
        ctx.quadraticCurveTo(14, -3, 16, 2); ctx.quadraticCurveTo(11, 0, 10, 5); ctx.quadraticCurveTo(6, 2, 3, 5); ctx.closePath();
        ctx.fillStyle = org(ctx, 9, -4, 10, "#7a3a2a"); ctx.fill(); ctx.strokeStyle = "#1e0c06"; ctx.lineWidth = 0.9; ctx.stroke();
        for (const [x, y] of [[17, -7], [16, 2], [10, 5]]) line(ctx, 9, -11, x, y, "rgba(30,12,6,.7)", 0.9);
        line(ctx, 2, 0, 9, -11, "#3a1a10", 2); circle(ctx, 9, -11, 1.2, "#e8d8b0");
        ctx.restore();
      }
      ellipse(ctx, 0, up ? 1 : 5, 2.6, 5, org(ctx, 0, 2, 5, "#8a4a30"), "#1e0c06", 0.8);
      const ay = up ? -4 : -14;
      ctx.beginPath(); ctx.moveTo(0, ay + (up ? 12 : 0)); ctx.lineTo(0, ay + (up ? -10 : 9)); ctx.moveTo(-4.5, ay + (up ? -5.5 : 4.5)); ctx.lineTo(0, ay + (up ? -10 : 9)); ctx.lineTo(4.5, ay + (up ? -5.5 : 4.5));
      ctx.strokeStyle = "#ecd08a"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke();
    }
    // dragon's Roar: a horned head bellowing, the roar rolling out in rings
    else if (kind === "roarCmd") {
      for (const r of [6, 10, 14]) { ctx.beginPath(); ctx.arc(4, 2, r, -0.7, 0.7); ctx.strokeStyle = `rgba(255,170,90,${1 - r * 0.05})`; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-15, -2); ctx.quadraticCurveTo(-10, -11, -1, -7); ctx.lineTo(6, -4); ctx.lineTo(1, -1); ctx.lineTo(6, 4); ctx.lineTo(-1, 6);
      ctx.quadraticCurveTo(-8, 10, -15, 6); ctx.closePath();
      ctx.fillStyle = org(ctx, -7, -2, 10, "#7a3a2a"); ctx.fill(); ctx.strokeStyle = "#1e0c06"; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(5, -3.4); ctx.lineTo(5, 3.4); ctx.lineTo(-1, 4); ctx.closePath(); ctx.fillStyle = "#3a0a06"; ctx.fill();
      for (const x of [1, 3.5]) { line(ctx, x, -3, x + 0.4, -1.4, "#f4ecd6", 1); line(ctx, x, 3.6, x + 0.4, 2, "#f4ecd6", 1); }
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.quadraticCurveTo(-13, -14, -17, -14); ctx.quadraticCurveTo(-13, -11, -12, -6.5); ctx.closePath(); ctx.fillStyle = "#e8d8b0"; ctx.fill(); ctx.strokeStyle = "#3a3020"; ctx.lineWidth = 0.6; ctx.stroke();
      circle(ctx, -6, -4, 1.6, "#ffcc40"); line(ctx, -6, -5.2, -6, -2.8, "#1a0a04", 0.7);
      for (let i = 0; i < 4; i++) line(ctx, -14 + i * 2.5, 6.5 - i * 0.2, -13 + i * 2.5, 9 - i * 0.2, "#3a1a10", 1);
    }
    // Sacrifice to the Roost: a Sprig walking into the glow of a dragon egg in its nest
    else if (kind === "sacrificeCmd") {
      const gl = ctx.createRadialGradient(5, 2, 1, 5, 2, 14); gl.addColorStop(0, "rgba(255,190,90,.6)"); gl.addColorStop(1, "rgba(255,150,60,0)"); circle(ctx, 5, 2, 14, gl);
      ellipse(ctx, 5, 10, 10, 4, "#4a3018", "#1e1008", 0.8);
      for (let i = 0; i < 7; i++) line(ctx, -4 + i * 3, 8 + (i % 2), -2 + i * 3, 12 - (i % 2), "#7a5a34", 1.1);
      ellipse(ctx, 5, 1, 6.4, 8.6, metal(ctx, 4, -2, 9, "#a83a24", "#ffb070", "#4a1008"), "#2a0a04", 0.9);
      for (const [x, y] of [[3, -3], [7, 1], [4, 4]]) ctx.beginPath(), ctx.arc(x, y, 1.6, 0, Math.PI), ctx.strokeStyle = "rgba(255,210,120,.7)", ctx.lineWidth = 0.7, ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-2, 0); ctx.moveTo(-4, -2); ctx.lineTo(-2, 0); ctx.lineTo(-4, 2); ctx.strokeStyle = "#ecd08a"; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.stroke();
      line(ctx, -12, 6, -13, 11, "#3a5a20", 1.4); line(ctx, -10, 6, -9, 11, "#3a5a20", 1.4);
      ellipse(ctx, -11, 3, 3, 4, org(ctx, -11, 2, 4, "#6aa040"), "#1e3a10", 0.7);
      circle(ctx, -11, -3, 3, org(ctx, -11, -4, 3, "#8ac060"), "#1e3a10", 0.7);
      leafI(ctx, -11, -5.5, 4.5, -2.2, "#a8e070"); circle(ctx, -10, -3, 0.7, "#1a2a08");
    }
    // Behemoth's Stomp: a huge mossy foot slamming down, the shockwave rolling out and flinging stones
    else if (kind === "stompCmd") {
      for (const [rx, a] of [[16, 0.35], [12, 0.6]]) ellipse(ctx, 0, 10, rx, rx * 0.32, null, `rgba(236,208,138,${a})`, 2);
      ellipse(ctx, 0, 10, 9, 3, "#3a2a18");
      for (const [x, y, r] of [[-13, 2, 1.8], [12, 1, 2.2], [-9, -3, 1.4], [9, -5, 1.5]]) circle(ctx, x, y, r, "#8a7a62", "#2a2016", 0.6);
      for (const sd of [-1, 1]) line(ctx, sd * 11, 6, sd * 15, 3, "rgba(236,208,138,.7)", 1.4);
      for (const x of [-13, 13]) for (let k = 0; k < 2; k++) line(ctx, x, -14 + k * 6, x, -10 + k * 6, "rgba(236,208,138,.75)", 1.6);
      ctx.beginPath(); ctx.moveTo(-5, -16); ctx.lineTo(5, -16); ctx.quadraticCurveTo(6, -4, 11, 3); ctx.quadraticCurveTo(13, 8, 9, 9); ctx.quadraticCurveTo(0, 11, -9, 9); ctx.quadraticCurveTo(-13, 8, -11, 3); ctx.quadraticCurveTo(-6, -4, -5, -16); ctx.closePath();
      ctx.fillStyle = org(ctx, -3, -5, 15, "#6e5e4a"); ctx.fill(); ctx.strokeStyle = "#1e160e"; ctx.lineWidth = 1; ctx.stroke();
      for (const y of [-6, -2, 2]) { ctx.beginPath(); ctx.moveTo(-6 - (y + 6) * 0.4, y); ctx.quadraticCurveTo(0, y + 1.6, 6 + (y + 6) * 0.4, y); ctx.strokeStyle = "rgba(30,20,12,.55)"; ctx.lineWidth = 0.8; ctx.stroke(); }
      for (const [x, y] of [[-2, -13], [3, -10], [-4, -8]]) { circle(ctx, x, y, 2.2, "#4f7a32"); circle(ctx, x - 0.5, y - 0.6, 1, "#8cc05a"); }
      for (const x of [-7, -2.4, 2.4, 7]) ellipse(ctx, x, 8, 2.2, 1.6, "#d8ccb0", "#3a3020", 0.6);
    }
    // Thornweaver's Blight: a sickly poison cloud with a skull in it, dripping
    else if (kind === "blightCmd") {
      for (const [x, y, r] of [[-8, 2, 7], [7, 3, 6.5], [0, -5, 8.5], [-1, 6, 7.5]]) puffI(ctx, x, y, r, "#7a9a34", "#2a3a10");
      for (const [x, y, r] of [[-9, -3, 2], [9, -1, 1.6], [4, -9, 1.4]]) circle(ctx, x, y, r, "rgba(150,70,170,.7)");
      circle(ctx, 0, 0, 5, "#ece4cc", "#3a3020", 0.8); rrect(ctx, -3, 3.4, 6, 3.4, 1, "#ece4cc", "#3a3020", 0.8);
      circle(ctx, -1.9, -0.4, 1.4, "#1a1208"); circle(ctx, 1.9, -0.4, 1.4, "#1a1208"); line(ctx, -1, 4.2, -1, 6.2, "#3a3020", 0.6); line(ctx, 1, 4.2, 1, 6.2, "#3a3020", 0.6);
      for (const [x, y] of [[-6, 13], [2, 15], [8, 12]]) { ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.quadraticCurveTo(x + 1.6, y, x, y + 1.4); ctx.quadraticCurveTo(x - 1.6, y, x, y - 3); ctx.fillStyle = "#b8e040"; ctx.fill(); }
    }
    else if (kind === "miteCmd") { ctx.scale(2.2, 2.2); mite(ctx, "#c0392b", 0, 0); }
    else if (kind === "dropCmd") { ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 4); ctx.moveTo(-6, -2); ctx.lineTo(0, 4); ctx.lineTo(6, -2); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); ctx.save(); ctx.translate(0, 11); ctx.scale(1.4, 1.4); mite(ctx, "#c0392b", 0, 0); ctx.restore(); }
    // auto-attack toggle: crosshair inside a turning arrow
    else if (kind === "autoCmd") { ctx.beginPath(); ctx.arc(0, 0, 13, -2.6, 2.2); ctx.strokeStyle = c; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke(); ctx.beginPath(); ctx.moveTo(Math.cos(2.2) * 13 - 4, Math.sin(2.2) * 13 - 1); ctx.lineTo(Math.cos(2.2) * 13, Math.sin(2.2) * 13); ctx.lineTo(Math.cos(2.2) * 13 + 1, Math.sin(2.2) * 13 - 5); ctx.stroke(); circle(ctx, 0, 0, 6, null, "#ff6a4a", 1.8); line(ctx, -9, 0, -3, 0, "#ff6a4a", 1.6); line(ctx, 3, 0, 9, 0, "#ff6a4a", 1.6); line(ctx, 0, -9, 0, -3, "#ff6a4a", 1.6); line(ctx, 0, 3, 0, 9, "#ff6a4a", 1.6); }
    // Sprig gives itself to the Bloom: a sprout sinking into a spreading green ring
    else if (kind === "bloomSeedCmd") { ellipse(ctx, 0, 8, 15, 6, "rgba(120,220,110,.35)", "#7ac050", 1.2); ellipse(ctx, 0, 8, 8, 3, "#3f7a35"); line(ctx, 0, 8, 0, -6, "#5a8a3a", 2.4); leafI(ctx, 0, -5, 6, -2.2, "#9ee07a"); leafI(ctx, 0, -1, 5, -0.9, "#7ac050"); for (const sd of [-1, 1]) line(ctx, sd * 11, 2, sd * 15, 0, "rgba(158,224,122,.8)", 1.4); }
    else if (kind === "sowCmd") { ctx.beginPath(); ctx.moveTo(-12, 10); ctx.quadraticCurveTo(0, -18, 12, 8); ctx.strokeStyle = "rgba(220,180,255,.8)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); circle(ctx, 12, 8, 5, "#8a4bbf", "#e6b8ff", 1.5); circle(ctx, -12, 10, 3, "#3f6a33"); }
    else if (kind === "groundCmd") { circle(ctx, 0, 4, 11, null, "#ff6a4a", 2); ellipse(ctx, 0, 4, 11, 5, "rgba(255,106,74,.25)"); ctx.beginPath(); ctx.moveTo(-12, -12); ctx.quadraticCurveTo(-2, -20, 0, 2); ctx.strokeStyle = c; ctx.setLineDash([3, 3]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); circle(ctx, 0, 2, 3, "#222", c, 1); }
    else if (kind === "rootCmd") { for (let i = 0; i < 7; i++) { const a = Math.PI * 0.15 + i / 6 * Math.PI * 0.7; ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(Math.cos(a) * 8, 2 + Math.sin(a) * 6, Math.cos(a) * 15, 2 + Math.sin(a) * 13); ctx.strokeStyle = "#8a6440"; ctx.lineWidth = 2.4; ctx.stroke(); } circle(ctx, 0, -6, 9, "#3f7a35", "#8cc060", 1.5); }
    else if (kind === "entangleCmd") { for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a + 0.6) * 9, Math.sin(a + 0.6) * 9, Math.cos(a) * 15, Math.sin(a) * 15); ctx.strokeStyle = "#7ac050"; ctx.lineWidth = 2; ctx.stroke(); } circle(ctx, 0, 0, 4, "#f4e8a0"); }
    else if (kind === "mirrorCmd") { ctx.globalAlpha = 0.4; circle(ctx, -7, 2, 7, "#b46cff"); ctx.globalAlpha = 1; circle(ctx, 7, -2, 7, "#3a2850", "#cfd6ff", 1.5); ctx.beginPath(); ctx.moveTo(-2, 2); ctx.lineTo(4, -2); ctx.strokeStyle = "#e0c8ff"; ctx.setLineDash([2, 2]); ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
    else if (kind === "burrowCmd") { ellipse(ctx, 0, 6, 15, 7, "#6a5034", "#2a1c10", 1); for (let i = 0; i < 6; i++) circle(ctx, -10 + i * 4, 2 + Math.sin(i) * 2, 2, "#8a6a44"); ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, -1); ctx.moveTo(-5, -6); ctx.lineTo(0, -1); ctx.lineTo(5, -6); ctx.strokeStyle = c; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.stroke(); }
    else if (kind === "boostCmd") { for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-12 + i * 8, -10); ctx.lineTo(-4 + i * 8, 0); ctx.lineTo(-12 + i * 8, 10); ctx.strokeStyle = i === 2 ? c : "rgba(236,208,138,.5)"; ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.stroke(); } }
    else if (kind === "sdCmd") { circle(ctx, 0, 3, 10, "#222", "#666", 1.5); line(ctx, 4, -5, 9, -12, "#a87a3a", 2); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; line(ctx, 9 + Math.cos(a) * 2, -13 + Math.sin(a) * 2, 9 + Math.cos(a) * 5, -13 + Math.sin(a) * 5, "#ffb347", 1.5); } line(ctx, -5, 0, -1, 4, "#d33", 2); line(ctx, -1, 0, -5, 4, "#d33", 2); }
    else if (kind === "tonicCmd") { rrect(ctx, -6, -6, 12, 17, 4, "rgba(170,90,210,.9)", "#ddd", 1.5); rrect(ctx, -3, -13, 6, 7, 1, "#6e4c2c"); }
    // Court casts: Healing Bloom (petals over a green glow), Wisp Mark (an eye in a wisp), Thornwall (bramble bar),
    // Veil (a fading owl wing), Coal Roots (black roots round a coal lump)
    else if (kind === "patrolCmd") { for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(0, 0, 12, sd > 0 ? -2.6 : 0.5, sd > 0 ? -0.5 : 2.6); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.stroke(); const a = sd > 0 ? -0.5 : 2.6, x = Math.cos(a) * 12, y = Math.sin(a) * 12; ctx.beginPath(); ctx.moveTo(x + Math.cos(a + 2.2) * 6, y + Math.sin(a + 2.2) * 6); ctx.lineTo(x, y); ctx.lineTo(x + Math.cos(a + 0.9) * 6, y + Math.sin(a + 0.9) * 6); ctx.stroke(); } circle(ctx, -12, 0, 2.5, "#ffd060"); circle(ctx, 12, 0, 2.5, "#ffd060"); }
    else if (kind === "bloomCmd") { circle(ctx, 0, 2, 14, "rgba(120,220,110,.3)"); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ellipse(ctx, Math.cos(a) * 6, 2 + Math.sin(a) * 6, 5, 3, "#9ee07a", "#2a5a1a", 0.8); } circle(ctx, 0, 2, 3.5, "#f4f0b0"); line(ctx, -4, -12, 4, -12, "#e8fff0", 2); line(ctx, 0, -16, 0, -8, "#e8fff0", 2); }
    else if (kind === "markCmd") { circle(ctx, 0, 0, 13, "rgba(140,200,255,.25)"); ellipse(ctx, 0, 0, 12, 7, "#e8f4ff", "#3a5a8a", 1.5); circle(ctx, 0, 0, 4.5, "#4a8ad0"); circle(ctx, 0, 0, 2, "#0a1420"); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; circle(ctx, Math.cos(a) * 16, Math.sin(a) * 16, 1.6, "#bfe2ff"); } }
    else if (kind === "wallCmd") { for (let i = 0; i < 5; i++) { const x = -14 + i * 7; ctx.beginPath(); ctx.moveTo(x, 12); ctx.quadraticCurveTo(x + 6, -2, x + 2, -14); ctx.strokeStyle = "#5a3a1e"; ctx.lineWidth = 3; ctx.stroke(); for (let k = 0; k < 3; k++) line(ctx, x + 2, 6 - k * 7, x + 6, 3 - k * 7, "#c8b070", 1.2); } line(ctx, -15, 12, 15, 12, "#3a2a14", 2); }
    else if (kind === "veilCmd") { ctx.globalAlpha = 0.35; ellipse(ctx, 6, 2, 12, 6, "#c8c0e8"); ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(-14, 4); ctx.quadraticCurveTo(-4, -14, 12, -6); ctx.quadraticCurveTo(0, -2, -14, 4); ctx.fillStyle = "#7a6a8a"; ctx.fill(); ctx.setLineDash([2, 3]); circle(ctx, 0, 0, 16, null, "#d8d0ff", 1.5); ctx.setLineDash([]); }
    // Signal Flare: a brass flare pistol's star bursting high, with its trail
    else if (kind === "flareCmd") {
      circle(ctx, 4, -8, 11, "rgba(255,210,120,.22)");
      ctx.beginPath(); ctx.moveTo(-12, 14); ctx.quadraticCurveTo(-8, 0, 3, -7); ctx.strokeStyle = "rgba(255,240,200,.55)"; ctx.lineWidth = 2; ctx.setLineDash([3, 2]); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; line(ctx, 4 + Math.cos(a) * 3, -8 + Math.sin(a) * 3, 4 + Math.cos(a) * 9, -8 + Math.sin(a) * 9, "#ffd27a", 1.6); }
      circle(ctx, 4, -8, 3.5, "#fff4d0", "#e08a20", 1);
      rrect(ctx, -15, 10, 10, 5, 1.5, C.brass, "#3a2a14", 1); rrect(ctx, -12, 14, 4, 6, 1, "#6e4c2c");
    }
    else if (kind === "addonCmd") { for (let i = 0; i < 6; i++) { const a = Math.PI * 0.1 + i / 5 * Math.PI * 0.8; ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(Math.cos(a) * 8, -2 + Math.sin(a) * 6, Math.cos(a) * 15, 4 + Math.sin(a) * 10); ctx.strokeStyle = "#1c1814"; ctx.lineWidth = 3; ctx.stroke(); } circle(ctx, 0, -6, 7, "#2a2622", "#5a5048", 1.2); circle(ctx, -2, -8, 2, "#6a6058"); }
  }

  function resIcon(kind, size) {
    const key = "res" + kind + size;
    if (iconCache[key]) return iconCache[key];
    const cv = document.createElement("canvas"); cv.width = cv.height = size;
    const ctx = cv.getContext("2d"); ctx.translate(size / 2, size / 2); const s = size / 20; ctx.scale(s, s);
    if (kind === "coal") {
      for (const [x, y, r] of [[-3, 2, 5], [3, 3, 4.5], [0, -3, 5]]) circle(ctx, x, y, r, metal(ctx, x, y, r, "#222", "#666", "#000"));
    } else if (kind === "aether") {
      rrect(ctx, -5, -8, 10, 16, 3, "rgba(95,243,224,.85)", C.brass, 1.6); rrect(ctx, -3, -10, 6, 3, 1, C.brassDark);
      circle(ctx, 0, 1, 2.5, "#e0fffb");
    } else if (kind === "supply") {
      ctx.beginPath(); ctx.moveTo(-8, -1); ctx.lineTo(0, -8); ctx.lineTo(8, -1); ctx.closePath(); ctx.fillStyle = "#7b4535"; ctx.fill();
      rrect(ctx, -6, -1, 12, 9, 1, C.brick); rrect(ctx, -2, 3, 4, 5, 0.5, "#ffd27a");
    }
    iconCache[key] = cv;
    return cv;
  }

  // Units are drawn from straight above but the world is seen at a slant (buildings rise up the screen and are drawn
  // squat; rings and shadows on the ground are ellipses), so the client flattens each unit by this much before turning
  // it to its facing: a tank facing the camera looks shorter than one crossing the screen, like its ring.
  const TILT = 0.86;
  // The wreck a boss leaves, seen from above (the ground mark of the Landship and the Elder Dragon once their death is
  // over): drawn at the boss's place, turned to its facing. bone 0..1: how far it has rotted and burnt down (the
  // dragon's flesh gives way to ribs and scales), heat 0..1: how much of the fire is left in it, t: seconds, for the
  // flicker, extras: only what lies round the body (the oblique view draws the body itself). Everything is dark and scorched; the owner's colour survives only as charred paint.
  function wreck(ctx, kind, col, face, seed, bone, heat, t, extras) {
    let sd = Math.floor(seed * 1000) % 2147483647 || 7;
    const rnd = () => { sd = (sd * 48271) % 2147483647; return sd / 2147483647; };
    const char = mix("#26211e", col, 0.12), charDk = shade(char, -0.5), steel = "#4a4a50", brass = "#6e5a3a";
    ctx.save(); ctx.rotate(face);
    const soot = (rx, ry) => { ctx.save(); ctx.translate(0, 2); ctx.scale(1, ry / rx); const g = ctx.createRadialGradient(0, 0, rx * 0.3, 0, 0, rx); g.addColorStop(0, "rgba(14,10,8,.55)"); g.addColorStop(1, "rgba(14,10,8,0)"); circle(ctx, 0, 0, rx, g); ctx.restore(); };   // soot and oil spread round it, soft at the edge
    const glow = (x, y, r, a) => { const g = ctx.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, `rgba(255,${150 + 60 * Math.sin(t * 9 + x) | 0},50,${a})`); g.addColorStop(1, "rgba(255,90,20,0)"); circle(ctx, x, y, r, g); };
    if (kind === "landship") {
      soot(92, 58);                                 // soot and oil spread round it
      // the stern half, still on its tracks, and the bow half slewed round and sunk on one side
      if (!extras) for (const [ox, oy, rot, x0, x1] of [[-8, -4, -0.07, -58, 4], [14, 7, 0.14, 4, 58]]) {
        ctx.save(); ctx.translate(ox, oy); ctx.rotate(rot);
        for (const s2 of [-1, 1]) {
          const y0 = s2 > 0 ? 19 : -34;
          rrect(ctx, x0, y0, x1 - x0, 15, 6, "#161517", "#08080a", 1.1);
          for (let x = x0 + 3; x < x1; x += 7) line(ctx, x, y0 + 1, x, y0 + 14, "#2c2b2f", 2, "butt");
        }
        rrect(ctx, x0, -20, x1 - x0, 40, 3, char, "#0a0807", 1.3);
        rrect(ctx, x0 + 3, -16, x1 - x0 - 6, 32, 2, charDk);
        for (let i = 0; i < 5; i++) line(ctx, x0 + 6 + rnd() * (x1 - x0 - 12), -14 + rnd() * 28, x0 + 6 + rnd() * (x1 - x0 - 12), -14 + rnd() * 28, i % 2 ? brass : steel, 1.6);
        line(ctx, x0 + 2, 0, x1 - 2, 0, mix("#3a2c26", col, 0.3), 3, "butt");          // the owner's band, burnt
        ctx.restore();
      }
      // the break: a jagged black rent with the last fire in it
      if (!extras) { ctx.beginPath(); ctx.moveTo(-3, -24);
      for (let i = 1; i <= 8; i++) ctx.lineTo(-3 + (i % 2 ? 7 : -3) + rnd() * 3, -24 + i * 6);
      ctx.lineTo(10, 26); ctx.lineTo(14, -24); ctx.closePath(); ctx.fillStyle = "#0a0706"; ctx.fill(); }
      if (heat > 0.02 && !extras) { glow(3, -8, 20, 0.55 * heat); glow(7, 12, 16, 0.45 * heat); }
      // the funnels, toppled over the side, and the turret lying beside the hull
      if (!extras) for (const [x, y, a, w] of [[-8, 44, 0.35, 34], [-34, -46, -0.5, 30]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        rrect(ctx, -w / 2, -5, w, 10, 3, "#2a2623", "#0a0807", 1); line(ctx, -w / 2 + 2, -1.5, w / 2 - 2, -1.5, "#4a423a", 1.6);
        ellipse(ctx, w / 2, 0, 3, 5, "#0a0807"); line(ctx, -w * 0.15, -5, -w * 0.15, 5, col, 2, "butt");
        ctx.restore();
      }
      if (!extras) { ctx.save(); ctx.translate(44, 49); ctx.rotate(0.5);
      circle(ctx, 0, 0, 14, steel, "#0a0807", 1.3); circle(ctx, 0, 0, 9, "#2a2826"); circle(ctx, 0, 0, 3.5, "#0c0b0a");
      line(ctx, 8, 0, 34, -3, "#38383d", 4, "butt"); line(ctx, 8, 0, 34, -3, "#0a0a0c", 1.2, "butt");   // the barrel
      ctx.restore(); }
      for (let i = 0; i < 12; i++) {                                                    // plates and wreckage thrown out
        const a = rnd() * 6.283, r = 52 + rnd() * 34, w = 4 + rnd() * 8, h = 3 + rnd() * 5;
        ctx.save(); ctx.translate(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.8); ctx.rotate(rnd() * 6.28);
        rrect(ctx, -w / 2, -h / 2, w, h, 1, i % 3 === 0 ? mix("#3a2c26", col, 0.3) : i % 3 === 1 ? steel : brass, "#0a0807", 0.8);
        ctx.restore();
      }
    } else {
      // the Elder Dragon, fallen: sprawled on its side, wings crumpled, neck curled, tail trailing. Flesh dims as bone grows.
      const flesh = 1 - 0.55 * bone, boneA = 0.25 + 0.75 * bone, boneC = "#d8c8a0";
      soot(78, 50);
      const base = mix("#3d342c", col, 0.28), dark = shade(base, -0.55), mem = shade(col, -0.6);
      if (extras) {                                                                     // torn membrane and a few ribs on the ground beside the carcass
        ctx.save(); ctx.globalAlpha *= flesh;
        for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate((rnd() - 0.5) * 120, (rnd() - 0.5) * 70); ctx.rotate(rnd() * 6.28); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(10 + rnd() * 8, -3); ctx.lineTo(7, 7 + rnd() * 4); ctx.closePath(); ctx.fillStyle = mem; ctx.fill(); ctx.strokeStyle = "#0a0706"; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore(); }
        ctx.restore();
        ctx.save(); ctx.globalAlpha *= boneA;
        for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(-30 + rnd() * 60, -26 + rnd() * 52); ctx.rotate(rnd() * 6.28); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -6, 12, -5); ctx.strokeStyle = boneC; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore(); }
        ctx.restore();
      }
      if (!extras) { ctx.save(); ctx.globalAlpha *= flesh;
      for (const s2 of [-1, 1]) {                                                       // wings: torn membrane over broken finger bones
        const sx = 4, sy = s2 * 12, pts = [[sx, sy], [-6, s2 * 34], [-26, s2 * 46 + rnd() * 6], [-40, s2 * 30], [-34, s2 * 18], [-46, s2 * 12 + 4], [-20, s2 * 9]];
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath();
        ctx.fillStyle = mem; ctx.fill(); ctx.strokeStyle = "#0a0706"; ctx.lineWidth = 1.1; ctx.stroke();
        for (const p of [pts[1], pts[2], pts[3]]) line(ctx, sx, sy, p[0], p[1], dark, 1.5);
      }
      for (const [x, y, a] of [[12, -15, -0.6], [12, 16, 0.9], [-12, -17, 0.5], [-12, 18, -0.8]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ellipse(ctx, 6, 0, 9, 3.4, base, "#0a0706", 0.9); for (const k of [-1, 0, 1]) line(ctx, 14, k * 2, 18, k * 3, "#1a1208", 1.2); ctx.restore(); }
      ctx.beginPath(); ctx.moveTo(-26, -3);                                             // the tail, curled round
      ctx.bezierCurveTo(-52, -4, -66, -22, -60, -34); ctx.lineTo(-56, -33); ctx.bezierCurveTo(-60, -20, -48, -7, -26, 6); ctx.closePath();
      ctx.fillStyle = base; ctx.fill(); ctx.strokeStyle = "#0a0706"; ctx.lineWidth = 1; ctx.stroke();
      ellipse(ctx, 0, 0, 33, 16, base, "#0a0706", 1.3);                                 // the body
      ellipse(ctx, 2, 5, 26, 8, mix("#8a6a4a", "#2a2018", 0.6));
      for (let i = 0; i < 7; i++) { const x = -22 + i * 6.5; ellipse(ctx, x, -9 + (i % 2) * 1.5, 2.4, 1.4, "#2a2018"); }   // scorched scales
      ctx.beginPath(); ctx.moveTo(26, -3);                                              // the neck, curled to the side, and the head
      ctx.bezierCurveTo(44, -8, 56, 4, 52, 20); ctx.lineTo(46, 18); ctx.bezierCurveTo(48, 6, 40, 4, 26, 6); ctx.closePath();
      ctx.fillStyle = base; ctx.fill(); ctx.strokeStyle = "#0a0706"; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); ctx.translate(49, 24); ctx.rotate(1.9);
      ellipse(ctx, 0, 0, 8, 5, base, "#0a0706", 1); ellipse(ctx, 8, 0, 6, 3.2, shade(base, 0.05), "#0a0706", 0.8);
      line(ctx, -3, -4, -11, -10, boneC, 2.2); line(ctx, -3, 4, -11, 8, boneC, 2.2); circle(ctx, 1.5, -2, 1.1, "#0c0806");
      ctx.restore();
      ctx.restore(); }
      // the bones: ribs under the torn side, the spine, and loose scales, clearer as the flesh goes
      ctx.save(); ctx.globalAlpha *= boneA;
      if (!extras) for (let i = 0; i < 7; i++) { const x = -16 + i * 5.2; ctx.beginPath(); ctx.moveTo(x, -4); ctx.quadraticCurveTo(x + 2, -14, x - 3, -19); ctx.strokeStyle = boneC; ctx.lineWidth = 1.6; ctx.stroke(); }
      if (!extras) for (let i = 0; i < 9; i++) circle(ctx, -22 + i * 6, 1, 1.6, boneC, "#4a4030", 0.5);
      for (let i = 0; i < 14; i++) { const a = rnd() * 6.283, r = 30 + rnd() * 34; ellipse(ctx, Math.cos(a) * r, Math.sin(a) * r * 0.7, 2.6, 1.7, i % 2 ? "#4a3c2c" : "#6a5030", "#1a1208", 0.6); }
      ctx.restore();
      if (heat > 0.02 && !extras) { glow(-4, 4, 18, 0.4 * heat); glow(30, -2, 12, 0.3 * heat); }
    }
    ctx.restore();
  }

  // which 64 map px cells hold any glow (the terrain's glow canvas, data: its RGBA pixels, gs: its scale): the game
  // keeps a second copy only of the ground tiles with glow in them (game.js drawGround)
  function glowCellsOf(data, gw, gh, gs) {
    const c = 64 * gs, w = Math.ceil(gw / c), h = Math.ceil(gh / c), bits = new Uint8Array(w * h);
    for (let y = 0; y < gh; y++) { const cy = Math.floor(y / c) * w; for (let x = 0; x < gw; x++) if (data[(y * gw + x) * 4 + 3]) bits[cy + Math.floor(x / c)] = 1; }
    return { w, h, bits };
  }
  return { TILT, glowCellsOf, setBoss: bossSet, dragonTurn, setRiderAge: (a) => { riderAge = a; }, setShotAge: (a) => { shotAge = a; }, setAim: (rel, age) => { aimRel = rel; aimAge = age; }, bloomLayer, bloomDraw, terrain, obTree, mapPreview, minimap, coal, vent, unit, unitScale, muzzleOf, unitDecor, airShadow, hpBar, scorchSprite, wreck, building, scaffold, icon, resIcon, circle, ellipse, line, rrect, gear, shade, C, TAU };
})();

// ---------- co-op missions: the rail lines, painted as their own layer onto a finished terrain canvas (game.js
// calls this once after R.terrain). tracks: [{pts: [[x, y], ...]}] in pixels, about a tile apart along a smooth
// curve; ter / w: the terrain codes, so the line gets a timber deck where it crosses a bridge. Each end runs into
// a tunnel mouth in the hill behind it.
R.rails = function (cv, tracks, T, ter, w) {
  const ctx = cv.getContext("2d");
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (const tk of tracks) {
    const pts = tk.pts, n = pts.length;
    // the line resampled every 4 px with its heading
    const sm = [];
    for (let i = 0; i + 1 < n; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], d = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.round(d / 4));
      for (let j = 0; j < k; j++) sm.push([x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k, Math.atan2(y1 - y0, x1 - x0)]);
    }
    sm.push([pts[n - 1][0], pts[n - 1][1], sm[sm.length - 1][2]]);
    // headings smoothed over a few samples, so sleepers turn evenly through the curves
    for (let i = 0; i < sm.length; i++) {
      const a = sm[Math.max(0, i - 4)], b = sm[Math.min(sm.length - 1, i + 4)];
      if (a !== b) sm[i][2] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    const path = (off) => {
      ctx.beginPath();
      sm.forEach(([x, y, a], i) => { const px = x - Math.sin(a) * off, py = y + Math.cos(a) * off; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    };
    const onBridge = (x, y) => ter && ter[Math.floor(y / T) * w + Math.floor(x / T)] === 6;
    ctx.lineJoin = "round"; ctx.lineCap = "butt";
    // the bed: a shadowed cutting, then ballast with loose stones (a plank deck on the bridge instead)
    path(0); ctx.strokeStyle = "rgba(20,16,12,.28)"; ctx.lineWidth = 34; ctx.stroke();
    path(0); ctx.strokeStyle = "#5b554d"; ctx.lineWidth = 27; ctx.stroke();
    path(0); ctx.strokeStyle = "#6c655b"; ctx.lineWidth = 21; ctx.stroke();
    for (let i = 0; i < sm.length; i++) {
      const [x, y, a] = sm[i];
      if (onBridge(x, y)) continue;
      for (let j = 0; j < 3; j++) {
        const o = (rnd() - 0.5) * 26, al = (rnd() - 0.5) * 4, px = x - Math.sin(a) * o + Math.cos(a) * al, py = y + Math.cos(a) * o + Math.sin(a) * al;
        ctx.fillStyle = rnd() < 0.5 ? "rgba(40,36,32,.5)" : "rgba(150,142,128,.55)";
        ctx.fillRect(px, py, 1.6 + rnd() * 1.6, 1.4 + rnd() * 1.2);
      }
    }
    for (let i = 0; i < sm.length; i++) {
      const [x, y, a] = sm[i];
      if (!onBridge(x, y)) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = i % 2 ? "#6a4c2c" : "#5d4226"; ctx.fillRect(-2.2, -17, 4.6, 34);
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(-2.2, -17, 4.6, 2.5); ctx.fillRect(-2.2, 14.5, 4.6, 2.5);
      ctx.restore();
    }
    // sleepers
    for (let i = 1; i < sm.length - 1; i += 3) {
      const [x, y, a] = sm[i];
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = "#33261a"; ctx.fillRect(-2.6, -12.5, 5.2, 25);
      ctx.fillStyle = "rgba(120,92,60,.55)"; ctx.fillRect(-2.6, -12.5, 1.4, 25);
      ctx.restore();
    }
    // the two rails: dark web, bright worn top
    for (const off of [-7.5, 7.5]) {
      path(off); ctx.strokeStyle = "rgba(0,0,0,.45)"; ctx.lineWidth = 5; ctx.stroke();
      path(off); ctx.strokeStyle = "#2a2b30"; ctx.lineWidth = 3.4; ctx.stroke();
      path(off - 0.5); ctx.strokeStyle = "#b9bfca"; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // a tunnel mouth at each end: stone wing walls, a keyed arch, the rails running into the dark
    for (const [i, dir] of [[0, 1], [sm.length - 1, -1]]) {
      const [x, y, a0] = sm[i], a = dir > 0 ? a0 : a0 + Math.PI;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);                 // +x: out of the tunnel, along the line
      const dark = ctx.createLinearGradient(-30, 0, 8, 0);
      dark.addColorStop(0, "rgba(6,5,5,1)"); dark.addColorStop(0.75, "rgba(6,5,5,.92)"); dark.addColorStop(1, "rgba(6,5,5,0)");
      ctx.fillStyle = dark; ctx.fillRect(-30, -15, 38, 30);
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(-32, sd * 15); ctx.lineTo(-2, sd * 15); ctx.lineTo(16, sd * 30); ctx.lineTo(10, sd * 36); ctx.lineTo(-32, sd * 26); ctx.closePath();
        ctx.fillStyle = "#7d766b"; ctx.fill(); ctx.strokeStyle = "rgba(20,16,12,.8)"; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.strokeStyle = "rgba(20,16,12,.3)"; ctx.lineWidth = 1;
        for (let k = -26; k < 12; k += 7) { ctx.beginPath(); ctx.moveTo(k, sd * 15); ctx.lineTo(k + 3, sd * (k > -6 ? 24 + (k + 6) * 0.55 : 24)); ctx.stroke(); }
      }
      // the arch ring over the mouth, seen from above as a heavy lintel with its keystone
      ctx.fillStyle = "#9a9284"; ctx.strokeStyle = "rgba(20,16,12,.85)"; ctx.lineWidth = 1.5;
      ctx.fillRect(-34, -27, 9, 54); ctx.strokeRect(-34, -27, 9, 54);
      for (let k = -21; k < 27; k += 9) { ctx.beginPath(); ctx.moveTo(-34, k); ctx.lineTo(-25, k); ctx.strokeStyle = "rgba(20,16,12,.4)"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = "#c2b9a6"; ctx.fillRect(-35.5, -4.5, 12, 9); ctx.strokeStyle = "rgba(20,16,12,.85)"; ctx.lineWidth = 1.2; ctx.strokeRect(-35.5, -4.5, 12, 9);
      // signal lamps either side of the mouth
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(-4, sd * 20, 6, 0, Math.PI * 2); ctx.fillStyle = "rgba(190,120,255,.25)"; ctx.fill(); ctx.beginPath(); ctx.arc(-4, sd * 20, 2.4, 0, Math.PI * 2); ctx.fillStyle = "#d9b0ff"; ctx.fill(); ctx.strokeStyle = "#1a1410"; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();
    }
  }
};

// ---------- the Siege of Bellwether's roads, painted onto a finished terrain canvas like the rails (game.js calls
// this once after R.terrain). roads: [{pts: [[x, y], ...] in pixels about a tile apart, w: half-width in tiles}]; the
// first is the Causeway, an old paved road (flagstones, kerbs, worn wheel ruts); the others are the Combine's dirt
// supply roads, each starting from a quarry at the map's edge.
R.roads = function (cv, roads, T) {
  const ctx = cv.getContext("2d");
  let seed = 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  roads.forEach((rd, ri) => {
    const pts = rd.pts, n = pts.length, hw = rd.w * T;
    const sm = [];
    for (let i = 0; i + 1 < n; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], d = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.round(d / 4));
      for (let j = 0; j < k; j++) sm.push([x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k, Math.atan2(y1 - y0, x1 - x0)]);
    }
    sm.push([pts[n - 1][0], pts[n - 1][1], sm[sm.length - 1][2]]);
    for (let i = 0; i < sm.length; i++) { const a = sm[Math.max(0, i - 4)], b = sm[Math.min(sm.length - 1, i + 4)]; if (a !== b) sm[i][2] = Math.atan2(b[1] - a[1], b[0] - a[0]); }
    const path = (off) => { ctx.beginPath(); sm.forEach(([x, y, a], i) => { const px = x - Math.sin(a) * off, py = y + Math.cos(a) * off; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); };
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    if (ri === 0) {
      // the Causeway: a shadowed bed, kerbstones, flagstones in courses across it, two worn ruts
      path(0); ctx.strokeStyle = "rgba(30,22,14,.3)"; ctx.lineWidth = hw * 2 + 10; ctx.stroke();
      path(0); ctx.strokeStyle = "#8d7f66"; ctx.lineWidth = hw * 2 + 4; ctx.stroke();
      path(0); ctx.strokeStyle = "#b3a585"; ctx.lineWidth = hw * 2 - 4; ctx.stroke();
      for (let i = 0; i < sm.length; i += 3) {
        const [x, y, a] = sm[i];
        ctx.save(); ctx.translate(x, y); ctx.rotate(a);
        const row = (i / 3) % 2, step = 15;
        for (let o = -hw + 3 + row * 7; o < hw - 6; o += step) {
          ctx.fillStyle = rnd() < 0.5 ? "rgba(70,58,40,.16)" : "rgba(255,245,220,.12)";
          ctx.fillRect(-5.5, o, 11, step - 2);
          ctx.strokeStyle = "rgba(60,48,32,.3)"; ctx.lineWidth = 0.8; ctx.strokeRect(-5.5, o, 11, step - 2);
        }
        ctx.restore();
      }
      for (const off of [-hw + 1.5, hw - 1.5]) { path(off); ctx.strokeStyle = "#6e6150"; ctx.lineWidth = 3.4; ctx.stroke(); path(off); ctx.strokeStyle = "rgba(230,220,195,.5)"; ctx.lineWidth = 1; ctx.stroke(); }
      for (const off of [-hw * 0.42, hw * 0.42]) { path(off); ctx.strokeStyle = "rgba(60,50,36,.28)"; ctx.lineWidth = 6; ctx.stroke(); }
      // milestones every so often along the kerb
      for (let i = 30; i < sm.length - 10; i += 90) {
        const [x, y, a] = sm[i], px = x - Math.sin(a) * (hw + 6), py = y + Math.cos(a) * (hw + 6);
        ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(px - 2, py - 1, 6, 5);
        ctx.fillStyle = "#cfc3a4"; ctx.fillRect(px - 3, py - 6, 6, 8); ctx.strokeStyle = "#4a3f2e"; ctx.lineWidth = 1; ctx.strokeRect(px - 3, py - 6, 6, 8);
      }
    } else {
      // a supply road: packed dirt with ruts and loose stones
      path(0); ctx.strokeStyle = "rgba(40,28,16,.22)"; ctx.lineWidth = hw * 2 + 8; ctx.stroke();
      path(0); ctx.strokeStyle = "#8e7656"; ctx.lineWidth = hw * 2 + 2; ctx.stroke();
      for (const off of [-hw * 0.45, hw * 0.45]) { path(off); ctx.strokeStyle = "rgba(55,40,24,.45)"; ctx.lineWidth = 4; ctx.stroke(); path(off + 1.5); ctx.strokeStyle = "rgba(220,200,160,.25)"; ctx.lineWidth = 1; ctx.stroke(); }
      for (let i = 0; i < sm.length; i += 2) {
        const [x, y, a] = sm[i], o = (rnd() - 0.5) * hw * 2;
        ctx.fillStyle = rnd() < 0.5 ? "rgba(50,36,22,.45)" : "rgba(200,180,140,.45)";
        ctx.fillRect(x - Math.sin(a) * o, y + Math.cos(a) * o, 1.8 + rnd() * 1.6, 1.4 + rnd() * 1.2);
      }
      // the quarry at its start: a pale cut in the rock, stacked blocks, a hand crane
      const [qx, qy] = pts[0], dir = Math.sign(pts[1][0] - qx) || 1;
      ctx.save(); ctx.translate(qx + dir * 22, qy);
      ctx.beginPath(); ctx.ellipse(0, 0, 40, 30, 0, 0, Math.PI * 2); ctx.fillStyle = "rgba(60,46,30,.35)"; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-dir * 4, 0, 34, 24, 0, 0, Math.PI * 2); ctx.fillStyle = "#c7b493"; ctx.fill(); ctx.strokeStyle = "rgba(70,55,35,.6)"; ctx.lineWidth = 2; ctx.stroke();
      for (let k = 0; k < 5; k++) { const bx = -20 + k * 9, by = -14 + (k % 2) * 6; ctx.fillStyle = "#e2d4b6"; ctx.fillRect(bx, by, 8, 6); ctx.strokeStyle = "#6a5a3e"; ctx.lineWidth = 0.8; ctx.strokeRect(bx, by, 8, 6); }
      ctx.strokeStyle = "#3e2e1c"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(10, 14); ctx.lineTo(16, -18); ctx.lineTo(-6, -10); ctx.stroke();
      ctx.restore();
    }
  });
};

// ---------- Castellan Odile Brack, who speaks for Bellwether Keep: a head-and-shoulders portrait drawn into a square
// of side S (the speaker panel's canvas). mood: calm | grim | alarm | glad sets her brows and mouth; talk (0..1) opens
// the mouth while a line is being spoken; t (seconds) drives the blink and the breath.
R.portrait = function (ctx, S, t, mood, talk) {
  const k = S / 100;
  ctx.save(); ctx.scale(k, k);
  const circle = (x, y, r, f, s, w) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = w || 1; ctx.stroke(); } };
  const ell = (x, y, rx, ry, a, f, s, w) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a || 0, 0, Math.PI * 2); if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; ctx.lineWidth = w || 1; ctx.stroke(); } };
  const ln = (pts, s, w) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = s; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); };
  // the backdrop: the Keep's wall at dusk, the bell tower behind her shoulder
  const bg = ctx.createLinearGradient(0, 0, 0, 100);
  bg.addColorStop(0, mood === "alarm" ? "#5a2a1e" : mood === "glad" ? "#3c4a3a" : "#3b3a40"); bg.addColorStop(1, "#16130f");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 100, 100);
  ctx.fillStyle = "rgba(0,0,0,.25)"; for (let y = 8; y < 100; y += 9) for (let x = (y / 9 % 2) * 7; x < 100; x += 14) ctx.fillRect(x, y, 13, 8);
  ctx.fillStyle = "#24211d"; ctx.fillRect(74, 14, 18, 60); ctx.beginPath(); ctx.moveTo(72, 16); ctx.lineTo(83, 4); ctx.lineTo(94, 16); ctx.fill();
  circle(83, 24, 4, "#c9a44a", "#2a1d08", 1);
  const br = Math.sin(t * 1.6) * 0.6;
  ctx.translate(0, br);
  // shoulders: a teal greatcoat with a high collar, brass buttons, an epaulette, a cord in gold
  ctx.beginPath(); ctx.moveTo(8, 102); ctx.quadraticCurveTo(12, 74, 34, 70); ctx.lineTo(66, 70); ctx.quadraticCurveTo(90, 74, 94, 102); ctx.closePath();
  const coat = ctx.createLinearGradient(0, 70, 0, 100); coat.addColorStop(0, "#23807d"); coat.addColorStop(1, "#0e3d3b");
  ctx.fillStyle = coat; ctx.fill(); ctx.strokeStyle = "#081c1b"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(37, 70); ctx.lineTo(50, 84); ctx.lineTo(63, 70); ctx.lineTo(60, 66); ctx.lineTo(50, 74); ctx.lineTo(40, 66); ctx.closePath(); ctx.fillStyle = "#16605d"; ctx.fill(); ctx.strokeStyle = "#081c1b"; ctx.stroke();
  for (const y of [84, 92, 100]) circle(50, y, 1.8, "#e2c060", "#5a4210", 0.6);
  ell(20, 76, 11, 5, -0.3, "#c9a44a", "#5a4210", 1); for (let i = 0; i < 6; i++) ln([[12 + i * 3, 79], [11 + i * 3, 84]], "#c9a44a", 1);
  ln([[66, 74], [80, 86], [86, 96]], "#d8b050", 1.4);
  // neck and face: weathered, a long jaw, a scar down the left cheek
  ctx.fillStyle = "#b98a68"; ctx.fillRect(43, 58, 14, 14);
  ctx.beginPath(); ctx.moveTo(33, 36); ctx.quadraticCurveTo(32, 58, 42, 64); ctx.quadraticCurveTo(50, 68, 58, 64); ctx.quadraticCurveTo(68, 58, 67, 36); ctx.quadraticCurveTo(66, 22, 50, 21); ctx.quadraticCurveTo(34, 22, 33, 36); ctx.closePath();
  const face = ctx.createLinearGradient(30, 30, 70, 60); face.addColorStop(0, "#e0b591"); face.addColorStop(1, "#a9785a");
  ctx.fillStyle = face; ctx.fill(); ctx.strokeStyle = "#4a2c1a"; ctx.lineWidth = 1.1; ctx.stroke();
  ln([[36, 40], [39, 52]], "rgba(140,70,60,.8)", 1.2); ln([[35.5, 43], [38, 43.5]], "rgba(140,70,60,.6)", 0.8); ln([[36.5, 47], [39, 47.5]], "rgba(140,70,60,.6)", 0.8);
  ln([[58, 52], [62, 49]], "rgba(90,50,30,.4)", 0.8); ln([[42, 52], [38, 49]], "rgba(90,50,30,.35)", 0.8);           // smile lines
  // grey hair tucked behind the ears, under a battered peaked kepi with the garrison's bell badge
  ctx.beginPath(); ctx.moveTo(33, 38); ctx.quadraticCurveTo(29, 48, 32, 56); ctx.lineTo(35, 50); ctx.quadraticCurveTo(34, 42, 36, 36); ctx.closePath(); ctx.fillStyle = "#b9b4ac"; ctx.fill();
  ctx.beginPath(); ctx.moveTo(67, 38); ctx.quadraticCurveTo(71, 48, 68, 56); ctx.lineTo(65, 50); ctx.quadraticCurveTo(66, 42, 64, 36); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(31, 31); ctx.quadraticCurveTo(32, 14, 50, 13); ctx.quadraticCurveTo(68, 14, 69, 31); ctx.closePath();
  const cap = ctx.createLinearGradient(0, 12, 0, 31); cap.addColorStop(0, "#1f6f6c"); cap.addColorStop(1, "#0f3b39");
  ctx.fillStyle = cap; ctx.fill(); ctx.strokeStyle = "#061716"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(28, 31); ctx.quadraticCurveTo(50, 27, 72, 31); ctx.quadraticCurveTo(70, 36, 50, 35); ctx.quadraticCurveTo(32, 36, 28, 31); ctx.closePath(); ctx.fillStyle = "#14100c"; ctx.fill();
  ln([[31, 29], [69, 29]], "#c9a44a", 1.6);
  ctx.beginPath(); ctx.moveTo(46, 25); ctx.quadraticCurveTo(46, 18, 50, 18); ctx.quadraticCurveTo(54, 18, 54, 25); ctx.closePath(); ctx.fillStyle = "#e2c060"; ctx.fill(); ctx.strokeStyle = "#5a4210"; ctx.lineWidth = 0.8; ctx.stroke();
  circle(50, 25.5, 1.1, "#5a4210");
  // eyes: the right one sharp and grey, the left behind a black patch on a strap
  const blink = (t % 4.3) < 0.13;
  ln([[33, 33], [44, 38], [62, 37], [67, 33]], "#1a1410", 1.2);                                 // the patch's strap
  ell(41, 41.5, 5.2, 4.2, 0, "#1a1410", "#000", 0.8);
  if (blink) ln([[55, 41.5], [63, 41.5]], "#3a2416", 1.4);
  else { ell(59, 41.5, 4, 2.6, 0, "#f2eee4", "#3a2416", 0.8); circle(59.4, 41.5, 1.8, "#58707c"); circle(59.6, 41.4, 0.9, "#0a0a0a"); circle(60.2, 40.8, 0.5, "#fff"); }
  // brows by mood
  const brow = { calm: [0, 0], grim: [3, -2], alarm: [-3, 2], glad: [-1, 1] }[mood] || [0, 0];
  ln([[54, 37 + brow[0] * 0.4], [59, 36 - brow[1]], [64, 37.5 + brow[0] * 0.2]], "#9c968c", 2.2);
  ln([[36, 37.5 + brow[0] * 0.2], [41, 36 - brow[1]], [46, 37 + brow[0] * 0.4]], "#9c968c", 2.2);
  // the nose, then the mouth: a set line, a frown, an open shout or a lopsided grin, opening as she talks
  ln([[51, 42], [53, 50], [50, 51.5]], "#7a4e34", 1.1);
  const open = Math.max(0, talk || 0) * 3.2;
  if (mood === "glad") { ctx.beginPath(); ctx.moveTo(43, 56); ctx.quadraticCurveTo(51, 61 + open, 59, 55); ctx.quadraticCurveTo(51, 58 + open * 0.3, 43, 56); ctx.fillStyle = "#5a2418"; ctx.fill(); ln([[43, 56], [51, 59.5 + open * 0.5], [59, 55]], "#4a2014", 1.2); }
  else if (mood === "alarm") ell(51, 57.5, 4, 2.4 + open * 0.8 + 1, 0, "#3a140c", "#4a2014", 1);
  else if (mood === "grim") { ln([[44, 58], [51, 56.5], [58, 58]], "#4a2014", 1.4); if (open > 0.3) ell(51, 57.4, 3, open * 0.5, 0, "#3a140c"); }
  else { ln([[44, 57], [51, 57], [58, 56]], "#4a2014", 1.3); if (open > 0.3) ell(51, 57.4, 3.4, open * 0.5, 0, "#3a140c"); }
  ctx.restore();
  // a brass frame
  ctx.strokeStyle = "#c9a44a"; ctx.lineWidth = 2 * k; ctx.strokeRect(k, k, S - 2 * k, S - 2 * k);
};

// ------------------------------------------------------------------------------------------------ Call Lightning
// The Stormcaller's storm (game.js keeps them in G.storms from the "storm" event: {x, y, r, t0, warn, dur, boltT}, ms):
// the cloud gathers over the spot through the warning, hangs there churning while the pulses strike (each "bolt" event
// sets boltT and lights it from inside) and thins away after the last one. stormGround is its mark on the ground
// (under units, both views); stormCloud the cloud itself (over units), h px above the ground point (the oblique
// view hangs it higher, as everything with height rises up the screen there) and `a` its strongest opacity.
R.stormPhase = function (s, now) {
  const age = now - s.t0, end = s.warn + s.dur, tail = 700;
  if (age < 0 || age > end + tail) return null;
  const grow = Math.min(1, age / Math.max(1, s.warn));
  const fade = age > end ? 1 - (age - end) / tail : 1;
  const since = s.boltT ? now - s.boltT : 1e9;
  return { age, grow, fade, live: age >= s.warn && age <= end + 150, flash: since < 300 ? 1 - since / 300 : 0 };
};
R.stormGround = function (ctx, s, now) {
  const ph = R.stormPhase(s, now);
  if (!ph || !(ph.age >= s.warn)) return;
  const TAU = Math.PI * 2, t = now / 1000, a = ph.fade, r = s.r;
  ctx.save();
  // the struck ground: a cold blue sheen inside, brightest just after each strike
  const g = ctx.createRadialGradient(s.x, s.y, r * 0.1, s.x, s.y, r);
  g.addColorStop(0, `rgba(160,190,255,${(0.16 + 0.3 * ph.flash) * a})`);
  g.addColorStop(0.85, `rgba(90,120,230,${(0.14 + 0.16 * ph.flash) * a})`);
  g.addColorStop(1, "rgba(90,120,220,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fill();
  // the edge: a crackling ring (where the storm bites) that jitters as the charge runs round it
  ctx.lineWidth = 2; ctx.strokeStyle = `rgba(200,222,255,${(0.7 + 0.3 * ph.flash) * a})`;
  ctx.beginPath();
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const ang = i / n * TAU, j = Math.sin(i * 7.7 + t * 23) * 1.6 + Math.sin(i * 3.1 - t * 17) * 1.1;
    const px = s.x + Math.cos(ang) * (r + j), py = s.y + Math.sin(ang) * (r + j);
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = `rgba(120,150,255,${0.16 * a})`; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.stroke();
  // sparks crawling over the ground, forked, for a moment after each strike and now and then between
  const crawl = ph.flash > 0 ? ph.flash : (Math.sin(t * 13 + s.x) > 0.85 ? 0.5 : 0);
  if (crawl > 0) {
    ctx.lineWidth = 1.1; ctx.strokeStyle = `rgba(225,235,255,${0.8 * crawl * a})`;
    for (let k = 0; k < 5; k++) {
      const a0 = k * 1.26 + Math.floor(t * 9) * 0.7, r0 = r * (0.15 + 0.15 * (k % 3));
      let px = s.x + Math.cos(a0) * r0, py = s.y + Math.sin(a0) * r0;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let q = 1; q <= 4; q++) {
        const aa = a0 + Math.sin(k * 5.3 + q * 2.1 + Math.floor(t * 9)) * 0.6, rr = r0 + q * r * 0.17;
        px = s.x + Math.cos(aa) * rr; py = s.y + Math.sin(aa) * rr; ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
};
R.stormCloud = function (ctx, s, now, h, amax) {
  const ph = R.stormPhase(s, now);
  if (!ph) return;
  const TAU = Math.PI * 2, t = now / 1000;
  const a = Math.max(0, Math.min(1, ph.grow * ph.fade)) * amax;
  const cx = s.x, cy = s.y - h, rx = s.r * (0.8 + 0.55 * ph.grow), ry = rx * (h > 40 ? 0.5 : 0.85);
  const fl = ph.flash;
  ctx.save();
  // the light of a strike inside it, under the billows
  if (fl > 0) {
    const gl = ctx.createRadialGradient(cx, cy + ry * 0.2, 2, cx, cy + ry * 0.2, rx * 1.3);
    gl.addColorStop(0, `rgba(230,240,255,${(h > 40 ? 0.5 : 0.22) * fl * a})`); gl.addColorStop(1, "rgba(160,190,255,0)");
    ctx.fillStyle = gl; ctx.beginPath(); ctx.ellipse(cx, cy + ry * 0.2, rx * 1.3, ry * 1.3, 0, 0, TAU); ctx.fill();
  }
  // billows of slate cloud turning slowly round the middle, darker underneath
  for (let i = 0; i < 16; i++) {
    const ang = i * 2.39 + t * (i % 2 ? 0.45 : -0.32), d = 0.1 + (i % 4) * 0.25;
    const px = cx + Math.cos(ang) * rx * d, py = cy + Math.sin(ang) * ry * d;
    const pr = rx * (0.4 + 0.1 * Math.sin(t * 1.4 + i * 1.7));
    const lit = fl * (1 - d * 0.6);
    const g = ctx.createRadialGradient(px, py - pr * 0.25, pr * 0.1, px, py, pr);
    g.addColorStop(0, `rgba(${92 + lit * 150 | 0},${100 + lit * 145 | 0},${128 + lit * 120 | 0},${0.75 * a})`);
    g.addColorStop(0.7, `rgba(${44 + lit * 90 | 0},${48 + lit * 90 | 0},${68 + lit * 100 | 0},${0.55 * a})`);
    g.addColorStop(1, "rgba(30,34,52,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, pr, pr * (ry / rx) * 1.15, 0, 0, TAU); ctx.fill();
  }
  // the charge in it: thin arcs flickering between billows (brighter through each strike)
  if (ph.age > s.warn * 0.4) {
    const k = Math.floor(t * 12);
    ctx.lineWidth = 1; ctx.strokeStyle = `rgba(200,220,255,${(0.35 + 0.6 * fl) * a})`;
    for (let i = 0; i < 3; i++) {
      if (((k + i * 3) % 5) > 1 && fl < 0.2) continue;
      const a0 = (k * 1.7 + i * 2.1) % TAU;
      let px = cx + Math.cos(a0) * rx * 0.5, py = cy + Math.sin(a0) * ry * 0.5;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let q = 1; q <= 3; q++) { px += Math.cos(a0 + 1.9 + q) * rx * 0.22; py += Math.sin(a0 + 1.4 + q * 1.3) * ry * 0.22; ctx.lineTo(px, py); }
      ctx.stroke();
    }
  }
  ctx.restore();
};

// ------------------------------------------------------------------------------------------------ Thornwall
// The Lumen Oracle's Thornwall, a force field of briars (game.js keeps them in G.fields from snapshot.fd: {id, x, y,
// r, born, end, dur}, ms): a ring of thorny canes round the circle no ground unit may enter, under a faint dome of
// fey light. It springs up out of the ground in a quarter of a second, stands green and lit, and withers as its time
// runs out (the canes brown and sag, the light fails) before it sinks away. ob: the oblique view (the canes and the
// dome stand up the screen, the far half drawn first so the near canes cover the dome's foot).
R.thornField = function (ctx, f, now, ob) {
  const TAU = Math.PI * 2, C = 0.643;
  const left = Math.max(0, f.end - now), life = Math.max(0, Math.min(1, left / Math.max(1, f.dur)));
  const rise = Math.max(0, Math.min(1, (now - f.born) / 260)), sink = Math.min(1, left / 450);
  const grow = Math.min(rise, sink);
  if (grow <= 0) return;
  const wither = life < 0.4 ? 1 - life / 0.4 : 0;         // 0 while green, 1 when spent
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const cane = mix([70, 96, 42], [112, 84, 48], wither), dark = mix([26, 36, 18], [52, 36, 20], wither);
  const thorn = mix([224, 238, 180], [180, 152, 112], wither), leaf = mix([110, 182, 76], [156, 124, 62], wither);
  const bloom = mix([236, 170, 236], [170, 130, 120], wither);
  const rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const t = now / 1000, r = f.r, H = (ob ? 22 * C : 9) * grow * (1 - 0.4 * wither);
  const seed = (f.id || 1) * 12.9898;
  const rnd = (i) => { const v = Math.sin(seed + i * 78.233) * 43758.5453; return v - Math.floor(v); };
  const glow = (1 - wither * 0.85) * grow;
  ctx.save();
  // the ward over the ground: a faint bubble of fey light, brightest at its rim, so the whole circle reads as closed
  const g = ctx.createRadialGradient(f.x, f.y, r * 0.15, f.x, f.y, r);
  g.addColorStop(0, `rgba(190,255,180,${0.06 * glow})`); g.addColorStop(0.75, `rgba(150,235,150,${0.13 * glow})`); g.addColorStop(1, `rgba(215,255,200,${0.3 * glow})`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill();
  // canes: two rings of arching briars rooted round the edge (the outer tall, the inner short), thorns, leaves and
  // a few pale flowers along them
  const canes = [];
  const n = Math.max(16, Math.round(r / 2.6));
  for (let ring = 0; ring < 2; ring++) {
    const m = ring ? Math.round(n * 0.5) : n;
    for (let i = 0; i < m; i++) {
      const q = i + ring * 100;
      const a0 = (i + rnd(q) * 0.6) / m * TAU, a1 = a0 + (1.6 + rnd(q + 50) * 1.6) / m * TAU;
      const base = ring ? 0.8 : 0.95;
      canes.push({ a0, a1, rr0: r * (base + 0.1 * rnd(q + 9)), rr1: r * (base + 0.1 * rnd(q + 19)), h: H * (ring ? 0.55 : 1) * (0.75 + 0.5 * rnd(q + 3)),
                   front: Math.sin((a0 + a1) / 2) > 0, ring, q });
    }
  }
  const drawCane = (c) => {
    const x0 = f.x + Math.cos(c.a0) * c.rr0, y0 = f.y + Math.sin(c.a0) * c.rr0;
    const x1 = f.x + Math.cos(c.a1) * c.rr1, y1 = f.y + Math.sin(c.a1) * c.rr1;
    const am = (c.a0 + c.a1) / 2, rm = (c.rr0 + c.rr1) / 2 * (ob ? 1.0 : 1.06);
    const lift = c.h * 2 * (1 - wither * 0.55);
    const mx = f.x + Math.cos(am) * rm, my = f.y + Math.sin(am) * rm - lift;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.strokeStyle = rgb(dark, 0.92 * grow); ctx.lineWidth = c.ring ? 3.2 : 4.4; ctx.stroke();
    ctx.strokeStyle = rgb(cane, grow); ctx.lineWidth = c.ring ? 1.7 : 2.4; ctx.stroke();
    ctx.strokeStyle = rgb(mix(cane, [230, 255, 190], 0.3), 0.35 * grow); ctx.lineWidth = 0.6; ctx.stroke();      // the light catching it
    for (let k = 1; k < 6; k++) {
      const u = k / 6, iu = 1 - u;
      const px = iu * iu * x0 + 2 * iu * u * mx + u * u * x1, py = iu * iu * y0 + 2 * iu * u * my + u * u * y1;
      const ta = am + (k % 2 ? 1 : -1) * 1.25 + (rnd(c.q + k) - 0.5) * 0.6;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(ta) * 3.6, py + Math.sin(ta) * 3.6 - (ob ? 1.6 : 0));
      ctx.strokeStyle = rgb(thorn, 0.9 * grow); ctx.lineWidth = 1; ctx.stroke();
      if ((k === 2 || k === 4) && wither < 0.95) {
        ctx.fillStyle = rgb(leaf, 0.9 * grow * (1 - wither * 0.5));
        ctx.beginPath(); ctx.ellipse(px, py, 3, 1.5, ta + 0.6, 0, TAU); ctx.fill();
      }
      if (k === 3 && !c.ring && rnd(c.q + 7) < 0.35 && wither < 0.6) {
        ctx.fillStyle = rgb(bloom, 0.9 * grow * (1 - wither)); ctx.beginPath(); ctx.arc(px, py - 1, 1.8, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,250,200,${0.9 * grow * (1 - wither)})`; ctx.beginPath(); ctx.arc(px, py - 1, 0.7, 0, TAU); ctx.fill();
      }
    }
  };
  // the far canes, then the dome of fey light, then the near canes over its foot (the oblique view); top-down, the
  // inner ring first
  canes.sort((p, q) => (ob ? (p.front - q.front) : 0) || (q.ring - p.ring));
  let domed = !ob;
  for (const c of canes) {
    if (!domed && c.front) {
      domed = true;
      const dh = r * 0.5 * C * grow, top = r * 0.55 + dh;
      const dg = ctx.createLinearGradient(f.x, f.y - top, f.x, f.y + r);
      dg.addColorStop(0, `rgba(220,255,210,${0.2 * glow})`); dg.addColorStop(0.6, `rgba(160,240,170,${0.08 * glow})`); dg.addColorStop(1, `rgba(150,240,160,${0.04 * glow})`);
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, r, r, 0, 0, Math.PI); ctx.ellipse(f.x, f.y, r, top, 0, Math.PI, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(225,255,215,${0.35 * glow})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, r, top, 0, Math.PI, TAU); ctx.stroke();
    }
    drawCane(c);
  }
  // the ward's light: a thin bright ring running round, and motes drifting up, failing as it withers
  ctx.strokeStyle = `rgba(220,255,205,${(0.4 + 0.15 * Math.sin(t * 3 + seed)) * glow})`; ctx.lineWidth = 1.3;
  ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 10;
  ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.99, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  for (let k = 0; k < 9; k++) {
    const lf = ((t / 2.2) + k / 9 + rnd(k + 30)) % 1, ang = rnd(k + 70) * TAU, rr = r * (0.3 + 0.65 * rnd(k + 90));
    ctx.fillStyle = `rgba(225,255,195,${0.8 * (1 - lf) * glow})`;
    ctx.beginPath(); ctx.arc(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr - lf * (ob ? 24 : 12), 1.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
};
