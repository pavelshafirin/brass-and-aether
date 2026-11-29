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
  function metal(ctx, x, y, r, base, light, dark) {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, light); g.addColorStop(0.6, base); g.addColorStop(1, dark);
    return g;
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
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r * 1.05);
    g.addColorStop(0, shade(base, 0.22)); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, -0.45));
    return g;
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
  // ter codes: 0 ground, 1 rock, 2 water, 3 cliff, 4 ramp.  lev: height level 0..2 per tile
  // Each height has its own biome: 0 = marshy green lowland, 1 = golden grassland, 2 = rocky dusty highland.
  const BIOME = [
    { base: [58, 96, 52], var: [22, 26, 12], dirt: [70, 78, 44] },
    { base: [132, 120, 62], var: [30, 22, 10], dirt: [150, 124, 78] },
    { base: [138, 122, 98], var: [24, 20, 16], dirt: [112, 100, 84] },
  ];
  function terrain(w, h, T, ter, lev, seed) {
    const cv = document.createElement("canvas");
    cv.width = w * T; cv.height = h * T;
    const ctx = cv.getContext("2d");
    const rnd = (() => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : ter[y * w + x];
    const lv = (x, y) => lev[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
    // biome weights blended over ~1 tile so level changes aren't hard edges (cliffs cover the real boundary)
    const levelAt = (px, py) => {
      const tx = Math.floor(px / T), ty = Math.floor(py / T);
      const c = at(tx, ty);
      if (c === 4) { let mx = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mx = Math.max(mx, lv(tx + dx, ty + dy)); return (lv(tx, ty) + mx) / 2; }
      return lv(tx, ty);
    };
    const mix = (a, b, f) => a + (b - a) * f;
    const cell = 8;
    for (let y = 0; y < h * T; y += cell) {
      for (let x = 0; x < w * T; x += cell) {
        const L = levelAt(x + 4, y + 4), l0 = Math.floor(L), f = L - l0;
        const A = BIOME[Math.min(2, l0)], B = BIOME[Math.min(2, l0 + 1)];
        const n = fbm(x / 190, y / 190, seed % 1000), d = fbm(x / 55 + 50, y / 55, seed % 1000 + 3);
        let r = mix(A.base[0], B.base[0], f) + (n - 0.5) * mix(A.var[0], B.var[0], f) * 2;
        let g = mix(A.base[1], B.base[1], f) + (n - 0.5) * mix(A.var[1], B.var[1], f) * 2;
        let b = mix(A.base[2], B.base[2], f) + (n - 0.5) * mix(A.var[2], B.var[2], f) * 2;
        if (d > 0.6) { const k = Math.min(1, (d - 0.6) * 3); r = mix(r, mix(A.dirt[0], B.dirt[0], f), k * 0.7); g = mix(g, mix(A.dirt[1], B.dirt[1], f), k * 0.7); b = mix(b, mix(A.dirt[2], B.dirt[2], f), k * 0.7); }
        if (at(Math.floor(x / T), Math.floor(y / T)) === 4) { r = r * 0.6 + 150 * 0.4; g = g * 0.6 + 126 * 0.4; b = b * 0.6 + 86 * 0.4; }
        const j = hash(x, y, 9) * 8 - 4;
        ctx.fillStyle = `rgb(${r + j | 0},${g + j | 0},${b + j | 0})`;
        ctx.fillRect(x, y, cell, cell);
      }
    }
    // biome details
    for (let i = 0; i < w * h * 2.2; i++) {
      const x = rnd() * w * T, y = rnd() * h * T;
      const tx = Math.floor(x / T), ty = Math.floor(y / T), c = at(tx, ty);
      if (c !== 0) continue;
      const L = lv(tx, ty), q = rnd();
      if (L === 0) {
        if (q < 0.6) { ctx.strokeStyle = `rgba(${25 + rnd() * 20 | 0},${60 + rnd() * 30 | 0},25,.6)`; ctx.lineWidth = 1; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 7, y - 4 - rnd() * 5); ctx.stroke(); } }
        else if (q < 0.8) circle(ctx, x, y, 1.3, rnd() < 0.5 ? "rgba(240,240,220,.8)" : "rgba(240,210,80,.8)");      // wildflowers
        else if (q < 0.86) { ellipse(ctx, x, y, 5 + rnd() * 6, 3 + rnd() * 3, "rgba(40,70,70,.55)"); line(ctx, x - 3, y - 1, x + 2, y - 1, "rgba(170,220,220,.3)", 1); } // puddle
        else { line(ctx, x, y, x - 1, y - 9, "rgba(90,110,50,.8)", 1.2); ellipse(ctx, x - 1, y - 10, 1.2, 2.6, "#5b4a2a"); }      // reed
      } else if (L === 1) {
        if (q < 0.7) { ctx.strokeStyle = `rgba(${150 + rnd() * 40 | 0},${130 + rnd() * 30 | 0},60,.6)`; ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 6, y - 5 - rnd() * 5); ctx.stroke(); } }
        else if (q < 0.9) circle(ctx, x, y, 1 + rnd() * 1.5, "rgba(120,100,70,.55)");
        else { ctx.strokeStyle = "rgba(80,90,40,.5)"; ctx.beginPath(); ctx.arc(x, y, 3 + rnd() * 3, 0, TAU); ctx.stroke(); }  // bush ring
      } else {
        if (q < 0.55) circle(ctx, x, y, 0.8 + rnd() * 2, `rgba(${90 + rnd() * 50 | 0},${85 + rnd() * 40 | 0},${75 + rnd() * 30 | 0},.75)`);   // gravel
        else if (q < 0.75) { const r0 = 2 + rnd() * 4; ctx.fillStyle = metal(ctx, x, y, r0, "#7a6e5e", "#a89c86", "#4a4236"); ctx.beginPath(); ctx.ellipse(x, y, r0, r0 * 0.7, rnd(), 0, TAU); ctx.fill(); }
        else if (q < 0.9) { ctx.strokeStyle = "rgba(60,50,40,.4)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 3; k++) ctx.lineTo(x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 10); ctx.stroke(); } // crack
        else { ctx.strokeStyle = "rgba(120,110,60,.55)"; ctx.lineWidth = 1; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 5, y - 3 - rnd() * 3); ctx.stroke(); } }
      }
    }
    // ramps: cart ruts running down the slope
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 4) {
      let sx = 0, sy = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const dl = lv(x + dx, y + dy) - lv(x, y); sx += dx * dl; sy += dy * dl; }
      const len = Math.hypot(sx, sy) || 1; sx /= len; sy /= len;
      const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
      for (let k = -1; k <= 1; k++) { const ox = -sy * k * 9, oy = sx * k * 9; line(ctx, cx + ox - sx * 13, cy + oy - sy * 13, cx + ox + sx * 13, cy + oy + sy * 13, "rgba(90,70,40,.35)", 2); }
      for (let k = 0; k < 3; k++) circle(ctx, (x + rnd()) * T, (y + rnd()) * T, 1.5, "rgba(70,60,45,.5)");
    }
    // soft shadows cast by cliffs onto lower ground (overlapping round blobs, so no square edges)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = at(x, y);
      if (c === 3 || c === 1 || c === 2) continue;
      let dist = 9;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (at(x + dx, y + dy) === 3 && lv(x + dx, y + dy) > lv(x, y)) dist = Math.min(dist, Math.max(Math.abs(dx), Math.abs(dy)));
      if (dist <= 2) {
        const g = ctx.createRadialGradient((x + 0.5) * T, (y + 0.5) * T, 2, (x + 0.5) * T, (y + 0.5) * T, T);
        const a = dist === 1 ? 0.32 : 0.14;
        g.addColorStop(0, `rgba(10,8,5,${a})`); g.addColorStop(1, "rgba(10,8,5,0)");
        circle(ctx, (x + 0.5) * T, (y + 0.5) * T, T, g);
      }
    }
    const blob = (kind, r, fill) => {
      ctx.beginPath();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === kind) {
        const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
        ctx.moveTo(cx + T * r, cy); ctx.arc(cx, cy, T * r, 0, TAU);
      }
      ctx.fillStyle = fill; ctx.fill();
    };
    const rock = (px, py, r, fill, stroke) => {
      ctx.beginPath();
      const n = 6 + (rnd() * 3 | 0), a0 = rnd() * TAU;
      for (let a = 0; a < n; a++) {
        const ang = a0 + (a / n) * TAU, rr = r * (0.65 + rnd() * 0.45);
        a ? ctx.lineTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.85) : ctx.moveTo(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.85);
      }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke(); }
    };
    // water
    blob(2, 0.74, "rgba(60,52,30,.85)");
    blob(2, 0.64, "#23474e");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 2) {
      for (let k = 0; k < 2; k++) { const px = (x + rnd()) * T, py = (y + rnd()) * T; line(ctx, px, py, px + 5 + rnd() * 6, py, "rgba(150,210,210,.25)", 1); }
    }
    // cliffs: a heap of rock facets per tile, shaded light at the top (high side) to dark at the foot (low side),
    // drawn dark-to-light so the sunlit lip ends up on top
    blob(3, 0.72, "#2e271f");
    const facets = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 3) {
      const L = lv(x, y);
      let gx = 0, gy = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && lv(x + dx, y + dy) < L) { gx += dx; gy += dy; }
      const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      for (let k = 0; k < 9; k++) {
        const px = (x + 0.05 + rnd() * 0.9) * T, py = (y + 0.05 + rnd() * 0.9) * T;
        const tpos = ((px - (x + 0.5) * T) * gx + (py - (y + 0.5) * T) * gy) / T + 0.5;   // 0 = uphill edge, 1 = foot
        facets.push([tpos, px, py, 4 + rnd() * 6]);
      }
    }
    facets.sort((a, b) => b[0] - a[0]);
    for (const [tp, px, py, r] of facets) {
      const k = Math.max(0, Math.min(1, tp));
      const lr = mix(190, 42, k), lg = mix(170, 34, k), lb = mix(132, 26, k);
      rock(px, py, r, `rgb(${lr | 0},${lg | 0},${lb | 0})`, "rgba(15,10,6,.45)");
      if (k < 0.45) line(ctx, px - r * 0.5, py - r * 0.4, px + r * 0.3, py - r * 0.55, "rgba(255,240,200,.35)", 1);   // sunlit edge
    }
    // rocks (boulder fields)
    blob(1, 0.74, "rgba(30,25,20,.55)");
    blob(1, 0.66, "#5e5548");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) === 1) {
      const n = 2 + (rnd() * 3 | 0);
      for (let k = 0; k < n; k++) {
        const px = (x + 0.15 + rnd() * 0.7) * T, py = (y + 0.15 + rnd() * 0.7) * T, r = 5 + rnd() * 9;
        rock(px, py, r, metal(ctx, px, py, r, "#6f6556", "#a39883", "#3d362d"), "rgba(20,15,10,.35)");
      }
    }
    return cv;
  }

  // ---------- Bloom (living ground of the Verdant Court)
  // A moss texture (rendered once) is cut out by the smoothed Bloom mask, then lightly tinted by owner colour.
  let bloomTex = null;
  function bloomTexture(W2, H2, seed) {
    const cv = document.createElement("canvas"); cv.width = W2; cv.height = H2;
    const ctx = cv.getContext("2d");
    const rnd = (() => { let s0 = (seed ^ 0x5bd1) >>> 0 || 7; return () => (s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296; })();
    // smooth moss colour: noise evaluated on a coarse grid, then scaled up with smoothing (no visible blocks)
    const cw = Math.ceil(W2 / 4), ch = Math.ceil(H2 / 4);
    const small = document.createElement("canvas"); small.width = cw; small.height = ch;
    const sctx = small.getContext("2d"), img = sctx.createImageData(cw, ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const px = x * 4, py = y * 4;
      const n = fbm(px / 70, py / 70, 77), v = fbm(px / 26 + 9, py / 26, 78);
      let r = 46 + n * 30, g = 84 + n * 40, b = 52 + n * 22;
      if (v > 0.62) { const k = (v - 0.62) * 2.4; r += 50 * k; g -= 10 * k; b += 70 * k; }      // violet patches
      const i = (y * cw + x) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, cw * 4, ch * 4);
    for (let i = 0; i < W2 * H2 / 90; i++) {                     // fine grain: little moss tufts
      const x = rnd() * W2, y = rnd() * H2;
      ctx.fillStyle = rnd() < 0.5 ? "rgba(20,50,25,.35)" : "rgba(120,170,90,.25)"; ctx.fillRect(x, y, 1.5, 1.5);
    }
    for (let i = 0; i < W2 * H2 / 260; i++) {
      const x = rnd() * W2, y = rnd() * H2, q = rnd();
      if (q < 0.45) circle(ctx, x, y, 0.8 + rnd() * 1.4, `rgba(${30 + rnd() * 30 | 0},${70 + rnd() * 40 | 0},40,.7)`);
      else if (q < 0.6) { ctx.strokeStyle = "rgba(120,60,150,.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + (rnd() - .5) * 14, y + (rnd() - .5) * 14, x + (rnd() - .5) * 20, y + (rnd() - .5) * 20); ctx.stroke(); }
      else if (q < 0.7) { circle(ctx, x, y, 1.1, "rgba(170,230,200,.45)"); circle(ctx, x, y, 2.6, "rgba(160,230,200,.08)"); }   // faint glow motes
      else if (q < 0.76) circle(ctx, x, y, 1, "rgba(200,170,190,.45)");
      else if (q < 0.8) { for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + rnd(); circle(ctx, x + Math.cos(a) * 1.3, y + Math.sin(a) * 1.3, 0.8, "rgba(220,215,200,.55)"); } circle(ctx, x, y, 0.6, "#c8a840"); }
      else { ctx.strokeStyle = "rgba(30,50,25,.4)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 4, y - 3); ctx.stroke(); }   // grass blades
    }
    return cv;
  }
  function bloomLayer(mask, w, h, T, seed) {
    const sc = T / 2, W2 = w * sc, H2 = h * sc;
    if (!bloomTex || bloomTex.width !== W2) bloomTex = bloomTexture(W2, H2, seed);
    const md = mask.getContext("2d").getImageData(0, 0, w, h).data;
    const shape = document.createElement("canvas"); shape.width = W2; shape.height = H2;
    const rim = document.createElement("canvas"); rim.width = W2; rim.height = H2;
    const sx = shape.getContext("2d"), rx = rim.getContext("2d");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = md[i + 3];
      if (!a) continue;
      const f = Math.min(1, a / 200), cx = (x + 0.5) * sc, cy = (y + 0.5) * sc;
      const full = f >= 0.99 && md[i + 7] && md[i - 1] && md[i + w * 4 + 3] && md[i - w * 4 + 3];
      const colr = `rgb(${md[i]},${md[i + 1]},${md[i + 2]})`;
      sx.fillStyle = colr; rx.fillStyle = "#1c2a14";
      if (full) { sx.fillRect(cx - sc * 0.75, cy - sc * 0.75, sc * 1.5, sc * 1.5); rx.fillRect(cx - sc * 0.9, cy - sc * 0.9, sc * 1.8, sc * 1.8); continue; }
      const r = sc * (0.45 + 0.35 * f) * (0.85 + 0.3 * hash(x, y, 31));
      const jx = (hash(x, y, 32) - 0.5) * sc * 0.3, jy = (hash(x, y, 33) - 0.5) * sc * 0.3;
      sx.beginPath(); sx.arc(cx + jx, cy + jy, r, 0, TAU); sx.fill();
      rx.beginPath(); rx.arc(cx + jx, cy + jy, r + 1.6, 0, TAU); rx.fill();
    }
    const cv = document.createElement("canvas"); cv.width = W2; cv.height = H2;
    const ctx = cv.getContext("2d");
    ctx.drawImage(shape, 0, 0);
    ctx.globalCompositeOperation = "source-in"; ctx.drawImage(bloomTex, 0, 0);
    ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = 0.45; ctx.drawImage(shape, 0, 0);
    ctx.globalAlpha = 0.75; ctx.globalCompositeOperation = "destination-over"; ctx.drawImage(rim, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    return cv;
  }

  // ---------- resources
  function coal(ctx, x, y, frac, t, id) {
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
  function legs(ctx, t, moving, spread, col) {
    const s = moving ? Math.sin(t * 13) * 3.2 : 0;
    ellipse(ctx, s, -spread, 3, 1.8, col || "#2a241d");
    ellipse(ctx, -s, spread, 3, 1.8, col || "#2a241d");
    return s;
  }
  function gait(ctx, t, moving) {          // marching: the shoulders counter-swing against the stride and the body bobs
    if (!moving) return;
    const c = Math.cos(t * 13), b = 1 + c * c * 0.05;
    ctx.rotate(-Math.sin(t * 13) * 0.1); ctx.scale(b, b);
  }
  function infantry(ctx, kind, col, t, fl, anim) {
    const moving = fl & 1, firing = fl & 2;
    if (kind === "sprig") {
      // a small bark-skinned wood-sprite in a hood of the owner's colour, a wicker basket on its back
      const s0 = moving ? Math.sin(t * 15) * 2.4 : 0, h = hit(0.3), wd = wind(cdOf("sprig"), 0.45);
      line(ctx, 0, -2.2, s0, -4.6, "#3e2c1c", 1.2); line(ctx, 0, 2.2, -s0, 4.6, "#3e2c1c", 1.2);
      ctx.save(); if (moving) ctx.rotate(-Math.sin(t * 15) * 0.12); ctx.translate(h * 1.8 - wd * 0.6, 0);   // scampering waddle; hops into a jab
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
      const w = (h > 0 || wd > 0) ? wd * 1.2 - h * 1.1 : (fl & 64) ? Math.sin(anim * 16) * 0.6 : moving ? Math.sin(t * 13) * 0.35 : 0;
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
      // heavy coat, twin copper fuel tanks on the back, gas mask, flame lance
      legs(ctx, t, moving, 4.2, "#1d1a16");
      const burn = firing || shotAge < 0.35;
      ctx.save(); gait(ctx, t, moving); if (burn) ctx.translate(-0.8 + Math.sin(anim * 31) * 0.3, 0);   // braced against the jet
      rrect(ctx, -11, -6.5, 7, 5.5, 2.5, metal(ctx, -8, -5, 5, C.copper, "#e6a372", C.copperDark), "#3a1c0b", 0.8);
      rrect(ctx, -11, 1, 7, 5.5, 2.5, metal(ctx, -8, 3, 5, C.copper, "#e6a372", C.copperDark), "#3a1c0b", 0.8);
      line(ctx, -6, -1, -6, 1, C.brassDark, 2);
      ellipse(ctx, -0.5, 0, 6, 8, shade(col, -0.2), "rgba(0,0,0,.6)", 0.9);
      rrect(ctx, -2, -5, 5, 10, 2, "#4b3621", "#22170c", 0.6);     // leather apron
      // flame lance
      line(ctx, -5, 4, 3, 4.5, "#3a3a3a", 1.2);                   // hose
      ctx.save(); ctx.translate(2, 4.5); ctx.rotate(burn ? Math.sin(anim * 5) * 0.12 : moving ? -0.3 + Math.sin(t * 13) * 0.08 : 0); ctx.translate(-2, -4.5);   // the lance sweeps the jet across the target
      line(ctx, 2, 4.5, 14, 2.5, "#2b2b30", 2.6); rrect(ctx, 12, 1, 4, 3, 1, C.brass);
      if (burn) {
        for (let i = 0; i < 7; i++) {
          const k = ((anim * 6 + i / 7) % 1), x = 17 + k * 20, r = 1.8 + k * 4.5;
          circle(ctx, x, 2.5 + Math.sin(anim * 17 + i * 2.3) * k * 3, r, `rgba(255,${200 - k * 140 | 0},${70 - k * 50 | 0},${0.85 - k * 0.6})`);
        }
        circle(ctx, 17, 2.5, 2.2, "rgba(255,245,200,.95)");
      } else if ((anim * 7) % 1 < 0.7) circle(ctx, 16.5, 2.5, 1.3, "rgba(120,180,255,.9)"); // pilot light
      ctx.restore();
      // gas mask head
      circle(ctx, 0.5, 0, 4.1, "#2c2b28", "#000", 0.6);
      circle(ctx, 2.6, -1.6, 1.3, "#9fd3c0", C.brass, 0.8); circle(ctx, 2.6, 1.6, 1.3, "#9fd3c0", C.brass, 0.8);
      circle(ctx, 4.6, 0, 1.6, C.iron, "#111", 0.6);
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
      circle(ctx, 14, 4.1, 1.6, glow ? `rgba(255,${180 + glow * 60 | 0},80,1)` : "#2a1d0a");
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
      const bag = moving ? Math.sin(t * 13) * 1.2 : 0;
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
  function walker(ctx, col, t, fl, anim) {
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
    ctx.save(); if (moving) ctx.rotate(Math.sin(t * 7) * 0.05);                                              // the hull rolls with the stride
    // twin autocannons fire one after the other: each barrel kicks back, flashes and spits a spent casing
    for (const side of [-1, 1]) {
      const sa = side < 0 ? shotAge : shotAge - 0.12, kick = sa >= 0 && sa < 0.15 ? (1 - sa / 0.15) * 3 : 0;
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
  let rootPhase = -1;             // Oakheart Sentinel: 0 walking .. 1 fully rooted (set by the client per sentinel; -1 = unset, use the flag)
  // attack timing from shotAge: hit(d) is 1 the instant a blow lands and fades to 0 over d seconds;
  // wind(cd, lead) rises 0..1 over the last `lead` seconds before the next blow is due, while the unit is still fighting
  function hit(d) { return shotAge < d ? 1 - shotAge / d : 0; }
  function wind(cd, lead) { if (shotAge > cd + 0.7) return 0; const w = (shotAge - cd + lead) / lead; return w < 0 ? 0 : w > 1 ? 1 : w; }
  function inCombat(cd) { return shotAge < cd + 0.7; }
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
  // muzzle flash + drifting smoke puff at (x, y) pointing +x, from shotAge
  function muzzle(ctx, x, y, size) {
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
    // dorsal flak turret
    circle(ctx, -6, 0, 6, metal(ctx, -7, -1, 6, C.brass, C.brassLight, C.brassDark), "#3d2b0e", 1);
    ctx.save(); ctx.translate(-6, 0); ctx.rotate(Math.sin(t * 0.7) * 0.9);
    line(ctx, 3, -1.5, 13, -1.5, "#1f1f22", 1.4); line(ctx, 3, 1.5, 13, 1.5, "#1f1f22", 1.4);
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
    const stored = (fl >> 18) & 7;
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
      rrect(ctx, -8, -6.5, 3.4, 7.5, 1.4, org(ctx, -6.5, -3, 4, "#5e4228"), "#20140a", 0.6);
      for (let i = 0; i < 3; i++) line(ctx, -7.6 + i * 1.1, -6.5, -8.6 + i * 1.1, -8.6, "#c8c0a8", 0.7);
      const fw = Math.sin(anim * 6) * (moving ? 1.3 : 0.5), tail = moving ? -10 : -8.5;                  // cloak streams out behind on the march
      ctx.beginPath(); ctx.moveTo(1.5, -4.8); ctx.quadraticCurveTo(-5, -6.5, tail, -1.5 + fw); ctx.lineTo(tail + 0.3, 1.5 + fw); ctx.quadraticCurveTo(-5, 6.5, 1.5, 4.8); ctx.closePath();
      ctx.fillStyle = org(ctx, -3, 0, 7, cloak); ctx.fill(); ctx.strokeStyle = cloakDk; ctx.lineWidth = 0.7; ctx.stroke();
      ellipse(ctx, 0, 0, 3.2, 4.4, org(ctx, 0, 0, 4.4, "#5e4a32"), "#20160c", 0.6);                      // jerkin
      // the bow is loosed at shotAge 0; a fresh arrow is nocked and drawn over the next half second. Lowered on the march.
      const cd = cdOf("archer"), fight = inCombat(cd), draw = fight ? Math.min(1, Math.max(0, (shotAge - 0.12) / 0.42)) : 0.1;
      const kick = hit(0.12), lower = fight ? -kick * 0.12 : moving ? 0.55 : 0.18;
      ctx.save(); ctx.translate(1, 0); ctx.rotate(lower); ctx.translate(-1, 0);
      const nx = 6.6 - draw * 4.4 + (shotAge < 0.15 ? Math.sin(shotAge * 160) * 1.3 * (1 - shotAge / 0.15) : 0), tip = 9.5 - draw * 0.9, tx = 6.4 - draw * 1.5;
      line(ctx, 1, -3.4, 6.6 + kick, -1.2, "#5e4a32", 1.4); line(ctx, 1, 3.4, nx - 0.6, 0.6, "#5e4a32", 1.4);   // arms
      ctx.beginPath(); ctx.moveTo(tx, -tip); ctx.bezierCurveTo(10.5 + kick, -5.5, 10.5 + kick, 5.5, tx, tip); ctx.strokeStyle = "#4a2e16"; ctx.lineWidth = 1.9; ctx.stroke();
      ctx.strokeStyle = "#8a6a44"; ctx.lineWidth = 0.6; ctx.stroke();
      line(ctx, tx, -tip, nx, 0, "#ddd6c0", 0.45); line(ctx, nx, 0, tx, tip, "#ddd6c0", 0.45);
      if (fight ? shotAge > 0.1 : draw > 0.3) { line(ctx, nx, 0, nx + 8.5, 0, "#6a5034", 0.9); line(ctx, nx + 7.4, 0, nx + 9, 0, "#c0c6c8", 1.2); line(ctx, nx, -0.6, nx + 1.4, 0, "#c04030", 0.6); }
      if (shotAge < 0.1) { const x = 13 + shotAge * 220; line(ctx, x, 0, x + 7, 0, `rgba(230,220,190,${1 - shotAge * 10})`, 0.9); }   // the loosed arrow
      ctx.restore();
      circle(ctx, 0.6, 0, 3, org(ctx, 0.6, 0, 3, cloakDk), "#100804", 0.5);                               // hood
      ellipse(ctx, 2.4, 0, 1, 1.6, skin);
      ctx.restore();
      return;
    }
    if (kind === "oracle") {
      // seer in a long linen robe with the owner's stole, a hooded lantern swinging from her staff
      const pulse = 0.6 + 0.4 * Math.sin(anim * 3), cast = Math.max(hit(0.9), firing ? 0.7 : 0);
      legs(ctx, t, moving, 2.6, "#7a7262");
      ctx.save(); gait(ctx, t, moving);
      const hem = Math.sin(anim * 2) * 0.6 + (moving ? Math.sin(t * 13) * 1.2 : 0), hx = moving ? -10.5 : -9;
      ctx.beginPath(); ctx.moveTo(2, -4.5); ctx.quadraticCurveTo(-6, -7.5, hx, hem); ctx.quadraticCurveTo(-6, 7.5, 2, 4.5); ctx.closePath();
      ctx.fillStyle = org(ctx, -3, 0, 8, "#cdc3a8"); ctx.fill(); ctx.strokeStyle = "#6a624e"; ctx.lineWidth = 0.7; ctx.stroke();   // trailing robe
      ctx.fillStyle = org(ctx, 0, 0, 6, cloak); ctx.beginPath(); ctx.moveTo(2.4, -4.4); ctx.lineTo(-4, -2.2 + hem * 0.3); ctx.lineTo(-4, 2.2 + hem * 0.3); ctx.lineTo(2.4, 4.4); ctx.lineTo(0.5, 0); ctx.closePath(); ctx.fill();   // stole
      // staff thrust up and forward while casting; the lantern swings on its cord and flares
      const sx = 12 + cast * 3, sy = 5 - cast * 4.5;
      line(ctx, -1, 5, sx, sy, "#5a4028", 1.3);
      const lx = sx + Math.sin(anim * 2.1) * 0.8 + (moving ? Math.sin(t * 13 + 1) * 1.6 : 0), ly = sy + 2.5 - cast * 1.5;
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
      const hem = Math.sin(anim * 2.4) * 0.6 + (moving ? Math.sin(t * 13) * 1.3 : 0) + h * Math.sin(anim * 30) * 0.8;   // robe whips in the static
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
    // an ancient tree-shaper: a hunched figure robed in bark and moss, crowned with branching horns,
    // trailing living vines and carrying a thorn-wound staff tipped with a glowing seed
    const moving = fl & 1, cd = cdOf("thornweaver"), h = hit(0.4), wd = wind(cd, 0.7);
    const pulse = 0.6 + 0.4 * Math.sin(anim * 2) + wd * 0.5 * (0.5 + 0.5 * Math.sin(anim * 18));
    for (let i = 0; i < 4; i++) {                                                                            // living vines trailing and writhing
      const sd = i < 2 ? -1 : 1, k = i % 2, tr = moving ? 3 : 0, ey = sd * (4 + k * 3) + Math.sin(anim * 1.5 + i + (moving ? t * 4 : 0)) * 2;
      ctx.beginPath(); ctx.moveTo(-6, sd * (2 + k * 3));
      ctx.bezierCurveTo(-11, sd * (3 + k * 4) + Math.sin(anim * 2 + i) * 2, -15 - tr, sd * (1 + k * 5), -19 - k * 3 - tr, ey);
      ctx.strokeStyle = "#3e4a26"; ctx.lineWidth = 1.6; ctx.stroke();
      circle(ctx, -19 - k * 3 - tr, ey, 1.6, "#4e6232");
    }
    const s0 = moving ? Math.sin(t * 6) * 2.5 : 0;
    ellipse(ctx, s0, -5, 3, 2, "#2e2014"); ellipse(ctx, -s0, 5, 3, 2, "#2e2014");
    ctx.save(); if (moving) ctx.rotate(-Math.sin(t * 6) * 0.07);                                             // a slow, hunched shuffle
    ellipse(ctx, -2.5, 0, 9, 10.5, org(ctx, -2.5, 0, 10.5, "#4e3e2a"), "#1a120a", 1);                       // bark robe
    for (let k = 0; k < 6; k++) line(ctx, -9 + k * 2.6, -8 + (k % 2) * 2, -10 + k * 2.6, 8 - (k % 2) * 2, "rgba(20,12,6,.4)", 0.8);
    for (const [x, y, r] of [[-7, -5, 2.6], [-4, 6, 2.2], [-9, 2, 2]]) circle(ctx, x, y, r, org(ctx, x, y, r, "#5c6e3a"));
    ctx.fillStyle = org(ctx, 0, 0, 9, shade(col, -0.1)); ctx.beginPath();                                    // the owner's mantle across the shoulders
    ctx.moveTo(3, -8.5); ctx.quadraticCurveTo(-3, -9.5, -5, -4); ctx.lineTo(-5, 4); ctx.quadraticCurveTo(-3, 9.5, 3, 8.5); ctx.quadraticCurveTo(1, 0, 3, -8.5); ctx.fill();
    ctx.strokeStyle = shade(col, -0.6); ctx.lineWidth = 0.7; ctx.stroke();
    // branch-arm and staff: drawn back as the seed charges, then thrust forward as the thorns fly
    const sx = h * 4 - wd * 2.5, sy = -h * 1.5;
    ctx.save(); ctx.translate(sx, sy);
    line(ctx, 1 - sx, 6 - sy, 8, 8, "#4e3e2a", 2.4);
    line(ctx, -2, 8, 21, 8, "#3a2a18", 2);
    ctx.strokeStyle = "#5a6a34"; ctx.lineWidth = 0.9; ctx.beginPath();
    for (let x = 0; x <= 20; x += 2) { const y = 8 + Math.sin(x * 1.1) * 1.8; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    for (let x = 3; x < 20; x += 4) line(ctx, x, 8 + Math.sin(x * 1.1) * 1.8, x + 1, 6 + Math.sin(x * 1.1) * 1.8, "#cfc4a0", 0.6);
    circle(ctx, 21.5, 8, 3 + wd * 0.8, `rgba(190,240,150,${Math.min(1, 0.75 + 0.25 * pulse)})`, "#3a4a1e", 0.8);
    circle(ctx, 21.5, 8, 7 + wd * 3 + h * 5, `rgba(180,240,140,${Math.min(0.6, 0.15 * pulse + wd * 0.15 + h * 0.35)})`);
    if (h > 0) for (let k = -2; k <= 2; k++) {                                                               // a spray of thorns
      const a = k * 0.16, d = 24 + (1 - h) * 16;
      line(ctx, Math.cos(a) * (d - 4), 8 + Math.sin(a) * (d - 4), Math.cos(a) * d, 8 + Math.sin(a) * d, `rgba(220,210,160,${h})`, 1.1);
    }
    ctx.restore();
    circle(ctx, 1.5, 0, 4.2, org(ctx, 1.5, 0, 4.2, "#3e3024"), "#120c06", 0.7);                              // bark-masked head
    circle(ctx, 4, -1.4, 0.6, "#bff09a"); circle(ctx, 4, 1.4, 0.6, "#bff09a");
    for (const sd of [-1, 1]) {                                                                              // branching horns
      ctx.strokeStyle = "#5a4630"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0.5, sd * 2.5); ctx.quadraticCurveTo(-3, sd * 8, -8, sd * 10); ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(-2, sd * 6); ctx.lineTo(-1, sd * 10); ctx.moveTo(-5.5, sd * 8.6); ctx.lineTo(-6, sd * 12.5); ctx.moveTo(-4, sd * 7.6); ctx.lineTo(-7.5, sd * 6.5); ctx.stroke();
      circle(ctx, -1, sd * 10, 1.1, "#5c7a3a"); circle(ctx, -6, sd * 12.5, 1.1, "#5c7a3a");
    }
    ctx.restore();
  }
  function sentinel(ctx, col, t, fl, anim) {
    // a walking oak: two root-legs, gnarled branch arms, a mossy crown. Rooting (rootPhase 0..1) sinks roots into the soil,
    // draws the legs up into the trunk and spreads the boughs into a canopy; uprooting plays it backwards.
    const moving = fl & 1, p = rootPhase >= 0 ? rootPhase : (fl >> 18) & 1, pe = p * p * (3 - 2 * p), walk = p < 0.5;
    const cd = cdOf("sentinel"), h = hit(walk ? 0.4 : 0.3), wd = walk ? wind(cd, 0.6) : 0;
    const side = (Math.floor((anim - shotAge) / cd + 0.5) & 1) ? 1 : -1;            // swings alternate arms from blow to blow
    const step = moving ? Math.sin(t * 5) : 0, lift = moving ? Math.cos(t * 5) : 0;
    if (p > 0.02 && p < 0.98) {                                                      // soil heaving while the roots work
      const a = Math.sin(p * Math.PI);
      for (let i = 0; i < 12; i++) { const an = i * 0.52 + 0.3, r = 12 + (i % 3) * 2.5 + p * 4; circle(ctx, Math.cos(an) * r, Math.sin(an) * r, 1.1 + (i % 2) * 0.9, `rgba(70,50,30,${0.85 * a})`); }
    }
    if (p > 0.08) {                                                                  // roots reaching out into the ground, one after another
      ctx.lineCap = "round";
      for (let i = 0; i < 11; i++) {
        let g = (p - 0.08 - (i % 4) * 0.06) / 0.74; if (g <= 0) continue; if (g > 1) g = 1; g = g * g * (3 - 2 * g);
        const a = i / 11 * TAU + 0.2, r = (15 + (i % 3) * 4.5) * g, bend = i % 2 ? 0.35 : -0.3;
        const x2 = Math.cos(a) * (8 + r), y2 = Math.sin(a) * (8 + r);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); ctx.quadraticCurveTo(Math.cos(a + bend) * (8 + r * 0.55), Math.sin(a + bend) * (8 + r * 0.55), x2, y2);
        ctx.strokeStyle = "#3a2918"; ctx.lineWidth = (3.8 - (i % 2) * 1.2) * (0.5 + 0.5 * g); ctx.stroke();
        ctx.strokeStyle = "rgba(128,98,64,.5)"; ctx.lineWidth = 0.9; ctx.stroke();
        const fx = Math.cos(a + bend * 0.4) * (8 + r * 0.72), fy = Math.sin(a + bend * 0.4) * (8 + r * 0.72);
        line(ctx, fx, fy, fx + Math.cos(a - bend * 2.4) * 4.5 * g, fy + Math.sin(a - bend * 2.4) * 4.5 * g, "#3a2918", 1.3);
      }
    }
    ctx.save();
    ctx.rotate((step * 0.09 + (walk ? side * (wd * 0.14 - h * 0.22) : 0)) * (1 - pe));   // lumbering sway; twists its body into a blow
    if (moving) { const b = 1 + Math.abs(lift) * 0.035; ctx.scale(b, b); }
    if (pe < 0.97) {                                                                 // root-legs: stride while walking, draw up into the trunk as it roots
      const L = 1 - pe;
      for (const sd of [-1, 1]) {
        const up = moving ? Math.max(0, sd * lift) : 0;                            // the leg swinging forward is lifted
        const fx = (sd * step * 9 + 2) * L, fy = sd * (7 + 6 * L), ts = (1 + up * 0.35) * L;
        ctx.beginPath(); ctx.moveTo(-1, sd * 5); ctx.quadraticCurveTo(fx * 0.5 - 2, sd * (9 + 5 * L), fx, fy);
        ctx.strokeStyle = "#3e2c1c"; ctx.lineWidth = 5.5 + 3 * pe + up * 1.6; ctx.lineCap = "round"; ctx.stroke();
        ctx.strokeStyle = "rgba(130,98,64,.45)"; ctx.lineWidth = 1.4; ctx.stroke();
        for (let k = -1; k <= 1; k++) line(ctx, fx, fy, fx + 4.6 * ts, fy + (k * 2.7 + sd * 0.8) * ts, "#2e2014", 1.9);
        if (moving && up === 0 && -sd * lift > 0.85) circle(ctx, fx + 3, fy + sd * 2, 2.6, "rgba(120,100,70,.3)");   // dust as a foot plants
      }
    }
    const breeze = Math.sin(anim * 1.3) * 0.05 * (0.4 + pe), ls = 1 + 0.3 * pe;
    const over = walk && h > 0.25 ? side : 0;                                       // a club swung across the front is drawn over the trunk
    const arm = (sd) => {                                                                                         // gnarled branch arms
      let a = 0.4 + pe * 0.85 + breeze * sd + sd * step * 0.32 * (1 - pe);
      if (walk && sd === side) a += wd * 0.95 - h * 1.3;                            // wind back, then club across the front
      if (!walk) a -= h * 0.3;                                                      // rooted: boughs flick as they loose thorns
      ctx.save(); ctx.translate(0, sd * 9); ctx.rotate(sd * a); ctx.scale(ls, ls);
      line(ctx, 0, 0, 13, sd * 2, "#4a3420", 4.2); line(ctx, 0, 0, 13, sd * 2, "#5e442a", 2);
      line(ctx, 10, sd * 1.5, 15.5, sd * 6, "#4a3420", 2); line(ctx, 11, sd * 1.5, 16, sd * -2, "#4a3420", 2);
      if (pe > 0.05) {                                                               // fresh boughs sprouting as it roots
        const bx = 7 + 3 * pe, by = sd * (4 + 6 * pe);
        line(ctx, 5, sd * 1, bx, by, "#4a3420", 1.7); circle(ctx, bx, by, 3.4 * pe, "#46623a");
        line(ctx, 15, sd * 4, 18 + 2 * pe, sd * (5 + 4 * pe), "#4a3420", 1.2); circle(ctx, 18 + 2 * pe, sd * (5 + 4 * pe), 2.6 * pe, "#557a3e");
      }
      circle(ctx, 15.5, sd * 6, 2.6, org(ctx, 15.5, sd * 6, 2.6, "#4e6a38")); circle(ctx, 16, sd * -2, 1.6, "#4e6a38");
      ctx.restore();
      if (walk && sd === side && h > 0) swoosh(ctx, 0, sd * 9, 17, sd * 1.35, sd * a, h, 3);
    };
    for (const sd of [-1, 1]) if (sd !== over) arm(sd);
    const tr = 11 + 1.6 * pe;
    circle(ctx, 0, 0, tr, org(ctx, 0, 0, tr, "#5e4630"), "#1e140a", 1);                                           // trunk seen from above
    ctx.strokeStyle = "rgba(20,12,6,.45)"; ctx.lineWidth = 0.8;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(0, 0, 2.5 + i * 1.5, i * 1.3, i * 1.3 + 2); ctx.stroke(); }
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, tr - 1.8, 1.9, 4.4); ctx.stroke();  // team cloth bound round the trunk
    ctx.strokeStyle = shade(col, -0.5); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(0, 0, tr - 0.4, 1.9, 4.4); ctx.stroke();
    const crown = 1 + 0.3 * pe, shake = (walk ? h * 0.5 : h * 1.2) * Math.sin(anim * 45);
    ctx.save(); ctx.translate(breeze * 6 + shake, shake * 0.6);
    if (pe > 0.05) for (const [bx, by, br] of [[-8, -8, 4.2], [-8, 8, 4.2], [1, -8, 3.6], [1, 8, 3.6], [-11, 0, 3.6]]) circle(ctx, bx, by, br * pe, "#3f5a30");
    for (const [bx, by, br] of [[-3, -5, 6], [-3, 5, 6], [-6.5, 0, 5], [0.5, 0, 4.5]]) circle(ctx, bx, by, br * crown, org(ctx, bx, by, br * crown, "#4e6a38"));
    for (let i = 0; i < 8; i++) circle(ctx, -3 + Math.cos(i * 2.2) * 6 * crown, Math.sin(i * 2.2) * 7 * crown, 1.2, "rgba(150,180,110,.5)");
    ctx.restore();
    const eye = pe > 0.5 ? "#cfe8a0" : (h > 0 || wd > 0.5) ? "#ffcf70" : "#e8b860";
    line(ctx, 3.6, -2.6, 4.6, -1.8, eye, 1); line(ctx, 3.6, 2.6, 4.6, 1.8, eye, 1);                                  // ember-slit eyes
    if (over) arm(over);
    ctx.restore();
    if (h > 0) {
      if (walk) for (let i = 0; i < 5; i++) {                                       // splinters and leaves knocked loose by the blow
        const a = (i - 2) * 0.5 + side * 0.3, d = 15 + (1 - h) * 10;
        circle(ctx, Math.cos(a) * d + 4, Math.sin(a) * d * 0.7, 1.3, i % 2 ? `rgba(120,160,80,${h})` : `rgba(150,110,70,${h})`);
      } else {                                                                      // a volley of thorn-bolts
        circle(ctx, 14, 0, 2 + 5 * (1 - h), `rgba(190,230,140,${0.6 * h})`);
        for (let k = -1; k <= 1; k++) { const x = 15 + (1 - h) * 24, y = k * 2.5 * (1 - h) + k; line(ctx, x, y, x + 4.5, y, `rgba(220,206,150,${h})`, 1.3); }
      }
    }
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
    const sx = 16 - charge * 0.5, rs = (3.3 + charge * 2 +0.35 * Math.sin(anim * (3 + charge * 16))) * grow;
    for (const sd of [-1, 1]) line(ctx, 8, sd * 2.6, sx - 1, sd * (rs * 0.7 + 1), "#3a2e20", 1);
    if (rs > 0.3) {
      circle(ctx, sx, 0, rs * 2.6, `rgba(150,255,190,${0.1 + charge * 0.22})`);
      circle(ctx, sx, 0, rs, `rgba(120,${200 + charge * 55 | 0},160,.92)`, "#2e4a26", 0.8);
      circle(ctx, sx - rs * 0.25, -rs * 0.2, rs * 0.55, `rgba(225,255,215,${0.55 + charge * 0.4})`);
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
      const charge = fl & (1 << 18), g = t * (charge ? 17 : 11), sw = moving || charge ? Math.sin(g) : 0;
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
        ctx.beginPath(); ctx.moveTo(4, sd * 3);
        ctx.quadraticCurveTo(dive ? 2 : 6, sd * span * 0.6, sweep, sd * span);
        const fan = dive ? 0.5 : 1;                                                                                 // primaries closed tight in the stoop
        for (let k = 0; k < 4; k++) { ctx.lineTo(sweep - 3 - k * 1.6 * fan, sd * (span - 1 - k * 2.2 * fan)); ctx.lineTo(sweep - 2 - k * 1.6 * fan, sd * (span - 3 - k * 2.2 * fan)); }   // separated primaries
        ctx.lineTo(-10, sd * 4); ctx.closePath();
        const wg = ctx.createLinearGradient(0, 0, 0, sd * span); wg.addColorStop(0, "#6a4c30"); wg.addColorStop(1, beat > 0.3 && !dive ? "#4a3420" : "#3e2c1a");
        ctx.fillStyle = wg; ctx.fill(); ctx.strokeStyle = "#1e140a"; ctx.lineWidth = 0.7; ctx.stroke();
        for (let k = 1; k < 5; k++) line(ctx, -2 - k * 1.5, sd * (span * 0.2 + k * span * 0.16), sweep - 3 - k, sd * (span - 3 - k * 2), "rgba(20,12,6,.4)", 0.8);
        ctx.save(); ctx.clip(); ctx.fillStyle = alpha(col, 0.9); ctx.beginPath(); ctx.moveTo(4, sd * span * 0.32); ctx.lineTo(-10, sd * span * 0.36); ctx.lineTo(-10, sd * span * 0.46); ctx.lineTo(5, sd * span * 0.42); ctx.closePath(); ctx.fill(); ctx.restore();   // painted team band
      }
      const tf = dive ? 3.2 : 5 + h * 2;                                                                            // tail fans to brake on a strike
      ctx.fillStyle = "#3e2c1a"; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-19, -tf); ctx.lineTo(-20.5, 0); ctx.lineTo(-19, tf); ctx.closePath(); ctx.fill();
      if (rake > 0) for (const sd of [-1, 1]) {                                                                     // talons thrust forward under the breast
        const fx = 9 + rake * 9, fy = sd * (3.6 + h * 1.5);
        line(ctx, 3, sd * 2.6, fx, fy, "#b8862e", 1.6);
        for (let k = -1; k <= 1; k++) line(ctx, fx, fy, fx + 2.4, fy + (k * 1.4 + sd * 0.4) * (0.6 + h), "#1e1810", 0.8);
      }
      ellipse(ctx, -2, 0, 11, 4.8, org(ctx, -2, 0, 11, "#5e4430"), "#1e140a", 0.8);
      const hx = dive ? 1.5 : 0;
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
        shotAge = fight ? (anim + i * 0.37) % acd : 99;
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

  function unit(ctx, kind, col, t, fl, anim, trel) {
    if (kind === "archer" || kind === "oracle" || kind === "veilblade" || kind === "stormcaller") return fey(ctx, kind, col, t, fl, anim);
    if (kind === "sentinel") { sentinel(ctx, col, t, fl, anim); rootPhase = -1; return; }     // the client sets rootPhase per sentinel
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
    if (kind === "walker") return walker(ctx, col, t, fl, anim);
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
    const c = s / 2;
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
      if (eye > 0.55) for (const ex of [c - 3.5, c + 3.5]) circle(ctx, ex, by - 11, 1, `rgba(240,180,70,${eye})`);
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
      ang.forEach((a, i) => { if (Math.sin(a) >= 0) block(a, i); });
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
      // Thornwall: a briar conjured out of the earth, a dense knot of thorned brambles writhing slowly; the buds along
      // it swell with sap glowing in the owner's colour
      const sg = mix(col, "#ffffff", 0.3), sgr = rgbOf(sg).join(",");
      ellipse(ctx, c + 6, s - 12, s * 0.52, 12, "rgba(0,0,0,.32)");
      ellipse(ctx, c, s - 14, s * 0.5, 13, org(ctx, c, s - 16, 34, "#4a3a26"));          // torn earth
      for (let i = 0; i < 6; i++) { const x = 6 + hash(i, 1, 88) * (s - 12), y = s - 12 + hash(i, 2, 88) * 6; ellipse(ctx, x, y, 2.4, 1.3, "#2a2016"); }
      for (const [x, y, rx, ry] of [[c - 14, s - 28, 18, 15], [c + 14, s - 30, 18, 16], [c, s - 40, 17, 14]]) ellipse(ctx, x, y, rx, ry, "rgba(18,24,10,.92)");   // the dark heart of the tangle
      for (let L = 0; L < 3; L++) for (let i = 0; i < 7; i++) {
        const k = L * 7 + i, bx = 3 + hash(k, 1, 89) * (s - 6), byy = s - 12 - L * 2 + hash(k, 2, 89) * 4, hgt = 34 + hash(k, 3, 89) * 22 - L * 6;
        const ex = Math.max(-4, Math.min(s + 4, bx + (hash(k, 4, 89) - 0.5) * 64)), ey = byy - 2 - hash(k, 5, 89) * 12, wob = Math.sin(t * 1.3 + k) * 1.6;
        const mx = (bx + ex) / 2 + wob, my = byy - hgt * 1.25;
        ctx.beginPath(); ctx.moveTo(bx, byy); ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.strokeStyle = "#141a0c"; ctx.lineWidth = 3.6 - L * 0.4; ctx.lineCap = "round"; ctx.stroke();
        ctx.strokeStyle = L === 2 ? "#5a5a2c" : "#3e4422"; ctx.lineWidth = 1.8 - L * 0.2; ctx.stroke();
        ctx.beginPath();
        for (let j = 1; j < 7; j++) {                                     // thorns
          const u = j / 7, p = qpt(bx, byy, mx, my, ex, ey, u), q = qpt(bx, byy, mx, my, ex, ey, u + 0.03), dx = q[0] - p[0], dy = q[1] - p[1], Ln = Math.hypot(dx, dy) || 1, sd = j % 2 ? 1 : -1;
          ctx.moveTo(p[0] - dx / Ln * 0.9, p[1] - dy / Ln * 0.9); ctx.lineTo(p[0] - dy / Ln * 2.4 * sd + dx / Ln * 1.2, p[1] + dx / Ln * 2.4 * sd + dy / Ln * 1.2); ctx.lineTo(p[0] + dx / Ln * 0.9, p[1] + dy / Ln * 0.9);
        }
        ctx.fillStyle = "#b8a878"; ctx.fill();
        if (i % 3 === L % 3) {                                            // a sap-bud near the arch of the vine
          const p = qpt(bx, byy, mx, my, ex, ey, 0.45 + hash(k, 6, 89) * 0.2), gl = 0.6 + 0.4 * Math.sin(t * 2.4 + k);
          halo(ctx, p[0], p[1], 6, sgr, 0.45 * gl);
          circle(ctx, p[0], p[1], 1.9, sg, shade(col, -0.5), 0.5);
        }
      }
      for (const [fx, fy] of [[c - 18, s - 34], [c + 20, s - 38], [c + 2, s - 46]]) {   // a few pale briar-roses with team hearts
        for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + t * 0.2; ellipse(ctx, fx + Math.cos(a) * 2, fy + Math.sin(a) * 1.6, 1.8, 1.3, "#efe2e6"); }
        circle(ctx, fx, fy, 1.2, sg);
      }
      return smoke;
    }
    if (kind === "thornspitter") {
      // Thornspitter: a gnarled briar grown as a tower: a twisted woody stalk bristling with thorns, crowned by an armoured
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
      // Watcher Bloom: a tall slender stem rising from a leafy rosette, crowned by an eye-like bloom: pale petals round a
      // watchful eye whose iris glows in the owner's colour and turns toward its quarry; spore sacs hang beneath it,
      // ready to burst at fliers
      const by = s - 8, ey = 16, f = extra.face || 0, ic = mix(col, "#ffe9a0", 0.25);
      ellipse(ctx, c + 12, by - 1, 20, 7, "rgba(0,0,0,.28)");
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2; ctx.fillStyle = org(ctx, c + Math.cos(a) * 9, by - 2 + Math.sin(a) * 4, 9, i % 2 ? "#4a6a34" : "#3a5428"); ctx.beginPath(); ctx.ellipse(c + Math.cos(a) * 10, by - 2 + Math.sin(a) * 4, 10, 3.4, a, 0, TAU); ctx.fill(); }
      // the stem, swaying a little, with two leaves and the owner's ribbon
      const sw = Math.sin(t * 0.8) * 1.5;
      ctx.beginPath(); ctx.moveTo(c, by - 2); ctx.bezierCurveTo(c - 6, by - 20, c + 6 + sw, ey + 22, c + sw, ey + 6);
      ctx.strokeStyle = "#1e2c14"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.stroke(); ctx.strokeStyle = "#4e6e34"; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = "rgba(200,230,150,.35)"; ctx.lineWidth = 1; ctx.translate(-1, 0); ctx.stroke(); ctx.translate(1, 0);
      for (const [lx, ly, a] of [[c - 3, by - 18, -2.5], [c + 2, by - 30, -0.5]]) { ctx.fillStyle = org(ctx, lx, ly, 8, "#4e7034"); ctx.beginPath(); ctx.ellipse(lx + Math.cos(a) * 6, ly + Math.sin(a) * 3, 7, 2.6, a, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c - 4, by - 24); ctx.lineTo(c + 4, by - 26); ctx.stroke();
      line(ctx, c + 4, by - 26, c + 7, by - 18, col, 1.6);
      // spore sacs under the bloom, pulsing
      const ex = c + sw;
      for (let i = 0; i < 3; i++) { const sx = ex - 7 + i * 7, sy = ey + 13 + (i === 1 ? 3 : 0), p = 0.7 + 0.3 * Math.sin(t * 3 + i * 2); line(ctx, ex + (i - 1) * 3, ey + 6, sx, sy - 3, "#3e5428", 1); halo(ctx, sx, sy, 6, "220,240,140", 0.3 * p); ellipse(ctx, sx, sy, 2.6 * p + 0.6, 3.2 * p + 0.6, org(ctx, sx, sy, 3.5, "#c8d878"), "#5a6a2a", 0.6); }
      // petals round the eye, the back ones darker
      const petal = (a, L, wd, base) => { ctx.fillStyle = org(ctx, ex + Math.cos(a) * L * 0.6, ey + Math.sin(a) * L * 0.5, L, base); ctx.beginPath(); ctx.ellipse(ex + Math.cos(a) * L * 0.6, ey + Math.sin(a) * L * 0.48, L * 0.6, wd, a, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(60,30,50,.45)"; ctx.lineWidth = 0.6; ctx.stroke(); };
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.15; if (Math.sin(a) < 0.2) petal(a, 17, 4.2, i % 2 ? "#c8a8c0" : "#b494b0"); }
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.15; if (Math.sin(a) >= 0.2) petal(a, 17, 4.2, i % 2 ? "#d8b8d0" : "#c4a4bc"); }
      halo(ctx, ex, ey, 18, rgbOf(ic).join(","), 0.18 + 0.1 * Math.sin(t * 2));
      const blink = (t * 0.23 + c) % 1 < 0.03;
      const sg2 = ctx.createRadialGradient(ex - 2, ey - 2, 1, ex, ey, 8); sg2.addColorStop(0, "#fffaf0"); sg2.addColorStop(0.8, "#e8d8d0"); sg2.addColorStop(1, "#b89090");
      ellipse(ctx, ex, ey, 8, 7, sg2, "#4a2a3a", 1);
      if (!blink) {
        ctx.strokeStyle = "rgba(180,60,60,.45)"; ctx.lineWidth = 0.5; for (const a of [0.4, 2.6, 3.7, 5.6]) { ctx.beginPath(); ctx.moveTo(ex + Math.cos(a) * 7.5, ey + Math.sin(a) * 6.5); ctx.lineTo(ex + Math.cos(a + 0.2) * 5, ey + Math.sin(a + 0.2) * 4.5); ctx.stroke(); }
        const look = f + Math.sin(t * 0.7) * 0.3, ix = ex + Math.cos(look) * 2.6, iy = ey + Math.sin(look) * 1.8;   // the iris turns toward its quarry
        const ig = ctx.createRadialGradient(ix, iy, 0.5, ix, iy, 4.6); ig.addColorStop(0, mix(ic, "#ffffff", 0.5)); ig.addColorStop(0.6, ic); ig.addColorStop(1, shade(col, -0.5));
        circle(ctx, ix, iy, 4.4, ig, shade(col, -0.7), 0.7);
        ellipse(ctx, ix, iy, 1.2, 3, "#0a0608");
        circle(ctx, ix - 1.4, iy - 1.6, 1, "rgba(255,255,255,.9)");
      } else { ctx.fillStyle = "#b494b0"; ctx.beginPath(); ctx.ellipse(ex, ey, 8, 7, 0, 0, TAU); ctx.fill(); line(ctx, ex - 7, ey, ex + 7, ey, "#4a2a3a", 1); }
      for (let i = 0; i < 5; i++) { const life = (t * 0.3 + i / 5) % 1; circle(ctx, ex + Math.sin(life * 6 + i * 2) * 10, ey - 6 - life * 40, 1, `rgba(220,240,150,${Math.sin(life * Math.PI) * 0.8})`); }   // drifting spores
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

  function building(ctx, kind, col, s, t, extra) {
    const smoke = [];
    extra = extra || {};
    if (kind === "mine") return buildingFlat(ctx, kind, col, s, t, extra);
    if (kind === "spire" || kind === "relic") {
      // neutral ruins, drawn squat like the Court's
      ctx.save(); ctx.translate(0, s); ctx.scale(1, 0.82); ctx.translate(0, -s);
      ruin3(ctx, kind, col, s, t, extra);
      ctx.restore();
      return smoke;
    }
    if (kind === "bulb") return courtBuilding(ctx, kind, col, s, t, extra, smoke);
    if (["heartgrove", "lanternshroom", "glade", "sanctum", "shrine", "hollow", "den", "moonwell", "eyrie", "mooneyrie", "thornwall", "thornspitter", "watcher"].includes(kind)) {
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
      win3(ctx, tx + 4, tb - th + 28, 5, 10, true, false); win3(ctx, tx + 13, tb - th + 28, 5, 10, true, false);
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
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const px = 22 + i * 10, py = top + d + 10 + j * 8; circle(ctx, px, py, 2.2, col, "#000", 0.5); circle(ctx, px + 0.4, py - 0.6, 1.2, "#1f2233"); }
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
      for (let i = 0; i < 6; i++) { const wx = x + 22 + i * (w - 44) / 5; rrect(ctx, wx - 1.3, front + 6, 2.6, 10, 1, "#1a1410"); }   // arrow slits
      // gatehouse: arched opening with an iron portcullis, regimental banner over it
      const gx = s / 2;
      rrect(ctx, gx - 13, front - 9, 26, h + 9, 1, "#a89a80", "#4a4034", 1);
      for (let bx = gx - 13; bx < gx + 12; bx += 6) rrect(ctx, bx, front - 13, 4, 5, 0.5, "#b0a288", "#4a4034", 0.6);
      ctx.fillStyle = "#14100c"; ctx.beginPath(); ctx.moveTo(gx - 8, front + h); ctx.lineTo(gx - 8, front + 8); ctx.arc(gx, front + 8, 8, Math.PI, 0); ctx.lineTo(gx + 8, front + h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#4a4d56"; ctx.lineWidth = 1.1;
      for (let k = -6; k <= 6; k += 3) { ctx.beginPath(); ctx.moveTo(gx + k, front + 3); ctx.lineTo(gx + k, front + h); ctx.stroke(); }
      for (let yy = front + 6; yy < front + h; yy += 4) { ctx.beginPath(); ctx.moveTo(gx - 8, yy); ctx.lineTo(gx + 8, yy); ctx.stroke(); }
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
      for (let i = 0; i < 6; i++) { const cx = x + 6 + i * (w - 16) / 5; rrect(ctx, cx, front + 5, 4, h - 7, 1, "#faf6ea", BR.marbleDk, 0.8); }
      rrect(ctx, s / 2 - 5, front + 10, 10, h - 10, 1, "#3a2614");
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
      ctx.save(); ctx.translate(dc, db - 22); ctx.rotate(-0.5 + Math.sin(t * 0.15) * 0.4);
      rrect(ctx, -2, -3, 26, 6, 2, C.brassDark, C.brassLight, 1); ctx.restore();
      flag3(ctx, x + 4, front, 26, col, t);
    } else if (kind === "foundry" || kind === "heavyfoundry") {
      // the Heavy Foundry refit: armour-plated gunmetal walls, a big assembly bay with hazard-striped doors,
      // a taller stack and a gantry crane over the roof swinging an ironclad hull section
      const heavy = kind === "heavyfoundry";
      const x = 6, w = s - 12, top = 30, d = s - top - 8, h = 36, front = top + d - h;
      shadow3(ctx, x, top, w, d, heavy ? 92 : 76);
      // chimneys first: they stand at the back of the roof, so the front wall never hides behind them
      for (const [cx, hh] of heavy ? [[x + 22, 54], [x + 48, 78], [x + 74, 54]] : [[x + 22, 50], [x + 48, 60], [x + 74, 46]]) stack3(ctx, smoke, cx, top - h + 14, hh, heavy ? 8 : 7);
      // sawtooth north-light roof
      rrect(ctx, x - 2, top - h, w + 4, d, 2, "#50535c", "rgba(0,0,0,.65)", 1);
      for (let i = 0; i < 5; i++) {
        const ry = top - h + 6 + i * (d - 10) / 5;
        ctx.fillStyle = "rgba(150,200,215,.55)"; ctx.fillRect(x + 2, ry, w - 4, 5);
        ctx.fillStyle = "#3d4048"; ctx.fillRect(x + 2, ry + 5, w - 4, (d - 10) / 5 - 5);
      }
      wall3(ctx, x, front, w, h, heavy ? "#4a4f57" : BR.iron, heavy ? "#22262c" : BR.ironDk);
      if (heavy) {
        // riveted armour plates and the regiment's stripe
        for (let bx = x; bx < x + w; bx += 16) { line(ctx, bx, front, bx, front + h, "rgba(0,0,0,.45)", 1.2); for (let yy = front + 4; yy < front + h; yy += 8) circle(ctx, bx + 2.5, yy, 0.9, "#9aa0a8"); }
        rrect(ctx, x, front + 2, w, 4, 0, col, "rgba(0,0,0,.4)", 0.6);
        // assembly bay: wide doors with hazard stripes, half open on a glowing interior
        const dx = x + 50, dw = w - 56, dy = front + 8, dh = h - 8;
        rrect(ctx, dx - 2, dy - 2, dw + 4, dh + 2, 1, "#2a2d33", "#000", 1);
        const ig = ctx.createLinearGradient(0, dy, 0, dy + dh); ig.addColorStop(0, "#5a3a1a"); ig.addColorStop(1, "#f0a050");
        ctx.fillStyle = ig; ctx.fillRect(dx + dw * 0.3, dy, dw * 0.4, dh);
        for (const [px, pw] of [[dx, dw * 0.3], [dx + dw * 0.7, dw * 0.3]]) {
          rrect(ctx, px, dy, pw, dh, 0, "#5c616a", "#16181c", 1);
          ctx.save(); ctx.beginPath(); ctx.rect(px, dy + dh - 6, pw, 6); ctx.clip();
          for (let k = -6; k < pw + 6; k += 6) { ctx.fillStyle = (k / 6) % 2 ? "#e0b020" : "#151515"; ctx.beginPath(); ctx.moveTo(px + k, dy + dh); ctx.lineTo(px + k + 6, dy + dh - 6); ctx.lineTo(px + k + 12, dy + dh - 6); ctx.lineTo(px + k + 6, dy + dh); ctx.fill(); }
          ctx.restore();
        }
        // an ironclad hull taking shape inside
        rrect(ctx, dx + dw * 0.33, dy + dh - 10, dw * 0.34, 8, 3, "#3c4048", "#111", 0.8);
      } else {
        for (let bx = x + 8; bx < x + w; bx += 12) line(ctx, bx, front, bx, front + h, "rgba(0,0,0,.25)", 1);   // corrugation
        winRow(ctx, x + 50, front + 4, w - 54, 4, 7, 10, true);
      }
      // furnace doors with molten glow
      rrect(ctx, x + 10, front + 10, 34, h - 10, 3, "#1a0e08", "#000", 1);
      const fl = 0.75 + Math.random() * 0.25;
      const fg = ctx.createRadialGradient(x + 27, front + 24, 2, x + 27, front + 24, 24);
      fg.addColorStop(0, `rgba(255,230,140,${fl})`); fg.addColorStop(0.5, `rgba(255,120,30,${fl * 0.8})`); fg.addColorStop(1, "rgba(120,30,0,0)");
      circle(ctx, x + 27, front + 24, 24, fg);
      if (!heavy) rrect(ctx, x + 48, front + 18, 70, 4, 1, C.brass, C.brassDark, 0.8);   // conveyor rail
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
        const tx = x + w / 2 + Math.sin(t * 0.35) * (w / 2 - 16);
        rrect(ctx, tx - 7, gy - 2, 14, 7, 1, "#3a3d44", "#000", 0.8);
        line(ctx, tx - 3, gy + 5, tx - 3, gy + 22, "#111", 1); line(ctx, tx + 3, gy + 5, tx + 3, gy + 22, "#111", 1);
        ctx.save(); ctx.translate(tx, gy + 26); ctx.rotate(Math.sin(t * 1.1) * 0.08);
        rrect(ctx, -13, -4, 26, 9, 3, metal(ctx, -2, -2, 12, C.iron, C.ironLight, C.ironDark), "#0d0d0f", 1);
        rivets(ctx, [[-9, 0], [-3, 0], [3, 0], [9, 0]], C.ironLight);
        ctx.restore();
      } else {
        // crane on the roof edge
        ctx.save(); ctx.translate(x + w - 14, top - h + 10); ctx.rotate(2.6 + Math.sin(t * 0.3) * 0.5);
        rrect(ctx, -2, -3, 36, 6, 1, C.brass, C.brassDark, 1); line(ctx, 32, 0, 32, 10, "#222", 1); ctx.restore();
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
      if ((t * 3 + s) % 2.3 < 0.3) {
        ctx.beginPath(); let px = tc, py = tb - 26; ctx.moveTo(px, py); const a = Math.random() * TAU;
        for (let k = 0; k < 6; k++) { px += Math.cos(a) * 4 + (Math.random() - 0.5) * 7; py += Math.sin(a) * 4 + (Math.random() - 0.5) * 7; ctx.lineTo(px, py); }
        ctx.strokeStyle = "rgba(180,220,255,.95)"; ctx.lineWidth = 1.4; ctx.stroke();
      }
      stack3(ctx, smoke, x + 14, top - h + 12, 16, 4);
      wall3(ctx, x, front, w, h, BR.brick, BR.brickDk);
      quoins(ctx, x, front, w, h);
      winRow(ctx, x + w / 2, front + 6, w / 2 - 4, 3, 6, 9, true);
      // a great gear half-set into the wall
      ctx.save(); ctx.beginPath(); ctx.rect(x, front - 30, w, h + 30); ctx.clip();
      gear(ctx, x + 22, front + h - 2, 22, 14, t * 0.6, C.brass);
      ctx.restore();
      gear(ctx, x + 46, front + 12, 9, 9, -t * 1.47, C.copper);
      cornice(ctx, x, front, w);
      flag3(ctx, x + w - 4, front, 22, col, t);
    } else if (kind === "lodge") {
      const x = 6, w = s - 12, top = 12, d = 48, h = 22, front = top + d - h;
      rrect(ctx, 8, top + d + 2, s - 16, s - top - d - 8, 2, "#a48b5c", "#5d4a2a", 1);   // firing range
      for (let i = 0; i < 3; i++) { const tx = 20 + i * 28; line(ctx, tx, s - 8, tx, s - 18, BR.timber, 2); circle(ctx, tx, s - 20, 6, "#efe6cc", "#5a3a22", 1); circle(ctx, tx, s - 20, 3.6, "#b03a2a"); circle(ctx, tx, s - 20, 1.3, "#efe6cc"); }
      shadow3(ctx, x, top, w, d, 32);
      // log walls
      const lg = ctx.createLinearGradient(0, front, 0, front + h);
      lg.addColorStop(0, "#8a5f38"); lg.addColorStop(1, "#4a301a");
      ctx.fillStyle = lg; ctx.fillRect(x, front, w, h);
      for (let yy = front + 3; yy < front + h; yy += 4) { line(ctx, x, yy, x + w, yy, "rgba(30,18,8,.55)", 1.2); circle(ctx, x + 1, yy - 1, 1.8, "#c9a070"); circle(ctx, x + w - 1, yy - 1, 1.8, "#c9a070"); }
      ctx.strokeStyle = "#000"; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, front + 0.5, w - 1, h - 1);
      win3(ctx, x + 10, front + 6, 8, 8); win3(ctx, x + w - 18, front + 6, 8, 8);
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
      ctx.fillStyle = "#1a120a"; ctx.fill();
      const open = 0.5 + 0.5 * Math.sin(t * 0.25);
      for (const sd of [-1, 1]) { const dx = x + w / 2 + sd * (4 + open * 12); rrect(ctx, sd < 0 ? x + 12 : dx, front + 2, sd < 0 ? dx - x - 12 : x + w - 12 - dx, h - 2, 1, "#5a4a36", "#2a1e12", 1); }
      rrect(ctx, x + w / 2 - 14, apex - 1, 28, 6, 1, col, "#000", 0.8);
      // lattice mooring mast
      const mx = 106, mb = 46, mh = 54;
      for (const ox of [-6, 6]) line(ctx, mx + ox, mb, mx + ox * 0.4, mb - mh, "#222", 2);
      for (let k = 0; k < 6; k++) { const yy = mb - k * mh / 6; line(ctx, mx - 6 + k * 0.6, yy, mx + 6 - k * 0.6, yy - mh / 6, "#333", 1); line(ctx, mx + 6 - k * 0.6, yy, mx - 6 + k * 0.6, yy - mh / 6, "#333", 1); }
      cyl3(ctx, mx, mb - mh, 6, 4, C.brass, C.brassDark);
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
      ctx.fillStyle = "#6c6e75"; ctx.fillRect(hx - 34, hy - 13, 40, 26);                 // half-plated envelope
      for (let x = hx - 30; x < hx + 34; x += 6) line(ctx, x, hy - 13, x, hy + 13, "#3a3c44", 1.4);   // ribs
      ctx.restore();
      ellipse(ctx, hx, hy, 34, 13, null, "#222", 1.2);
      line(ctx, hx - 34, hy, hx + 34, hy, "#3a3c44", 1);
      ctx.fillStyle = col; ctx.fillRect(hx - 18, hy - 13, 5, 26);
      const cx = L + 14 + ((Math.sin(t * 0.4) + 1) / 2) * (Rr - L - 28);                  // travelling crane hook
      line(ctx, cx, gb - gh, cx, gb - gh + 22, "#222", 1);
      rrect(ctx, cx - 3, gb - gh + 22, 6, 4, 1, C.brass);
      if (Math.random() < 0.4) circle(ctx, hx + (Math.random() - 0.3) * 30, hy + (Math.random() - 0.5) * 16, 1.5, "rgba(255,230,140,.9)");   // rivet sparks
      flag3(ctx, Rr, gb - gh - 6, 12, col, t);
    }
    TEAM = null;
    if (squat) {
      ctx.restore();
      for (const p of smoke) p[1] = s - (s - p[1]) * 0.8;
    }
    return smoke;
  }

  function scaffold(ctx, s, p) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "#9a7146"; ctx.lineWidth = 2;
    const top = s - (s * 0.9) * Math.max(0.25, p);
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
    if (D.units[kind]) {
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
  function upgradeIcon(ctx, kind, size) {
    const s = size / 48;
    ctx.scale(s, s);
    circle(ctx, 0, 0, 19, metal(ctx, 0, 0, 19, "#3b3226", "#6a5a43", "#1c1710"), C.brass, 2);
    if (kind === "infWeapons") { line(ctx, -12, 8, 12, -8, "#4a3320", 4); line(ctx, 2, -1, 14, -9, "#999", 2.5); }
    else if (kind === "infArmor" || kind === "mechArmor") {
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(11, -8); ctx.lineTo(9, 6); ctx.lineTo(0, 13); ctx.lineTo(-9, 6); ctx.lineTo(-11, -8); ctx.closePath();
      ctx.fillStyle = kind === "mechArmor" ? C.iron : C.brass; ctx.fill(); ctx.strokeStyle = "#111"; ctx.stroke();
      rivets(ctx, [[-6, -5], [6, -5], [0, 6], [-5, 3], [5, 3]], "#eee");
    }
    else if (kind === "tonic") { rrect(ctx, -6, -6, 12, 17, 4, "rgba(170,90,210,.9)", "#ddd", 1.5); rrect(ctx, -3, -13, 6, 7, 1, "#6e4c2c"); }
    else if (kind === "longRifles") { circle(ctx, 0, 0, 10, null, "#ddd", 2); line(ctx, -14, 0, 14, 0, "#ddd", 1.5); line(ctx, 0, -14, 0, 14, "#ddd", 1.5); circle(ctx, 0, 0, 2, "#c33"); }
    else if (kind === "mechWeapons") { circle(ctx, 0, 2, 10, metal(ctx, 0, 2, 10, C.copper, "#f0b080", C.copperDark)); circle(ctx, 4, -10, 4, "rgba(220,220,220,.7)"); circle(ctx, -3, -13, 5, "rgba(220,220,220,.5)"); }
    else if (kind === "governors") { gear(ctx, 0, 0, 12, 10, 0.3, C.brass); line(ctx, -14, 12, 14, 12, "#ddd", 2); }
    else if (kind === "camo") { ctx.globalAlpha = 0.6; circle(ctx, 0, -4, 6, "#4a5a35"); ellipse(ctx, 0, 8, 9, 7, "#4a5a35"); ctx.globalAlpha = 1; for (let i = 0; i < 6; i++) line(ctx, -12 + i * 5, -12, -9 + i * 5, 14, "rgba(160,200,140,.6)", 1.5); }
    else if (kind === "mines") { circle(ctx, 0, 2, 11, "rgba(90,70,45,.9)"); circle(ctx, 0, 2, 7, C.brass, C.brassDark, 1.5); circle(ctx, 0, 2, 2.5, "#e33"); line(ctx, -12, -10, -6, -4, "#ffb347", 2); line(ctx, 12, -10, 6, -4, "#ffb347", 2); }
    else if (kind === "steelcore") { rrect(ctx, -3, -12, 6, 20, 3, "#9aa0aa", "#333", 1); ctx.beginPath(); ctx.moveTo(-3, -9); ctx.lineTo(0, -15); ctx.lineTo(3, -9); ctx.fillStyle = "#d8dce4"; ctx.fill(); rrect(ctx, -3.5, 6, 7, 6, 1, C.brass); }
    else if (kind === "skyRockets") { for (const dx of [-6, 6]) { rrect(ctx, dx - 2.5, -8, 5, 16, 2, C.brass, "#333", 0.8); ctx.beginPath(); ctx.moveTo(dx - 2.5, -8); ctx.lineTo(dx, -14); ctx.lineTo(dx + 2.5, -8); ctx.fillStyle = "#c33"; ctx.fill(); circle(ctx, dx, 11, 2.5, "#ffb347"); } }
    else if (kind === "feyWeapons") { line(ctx, -12, 12, 10, -10, "#cfe0f0", 2.5); ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(4, -9); ctx.lineTo(9, -4); ctx.closePath(); ctx.fillStyle = "#e8f4ff"; ctx.fill(); for (const k of [-1, 1]) line(ctx, -10, 10, -12 + k * 3, 8 - k * 3, "#7ac050", 2); }
    else if (kind === "feyArmor" || kind === "beastArmor") { ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(11, -8); ctx.lineTo(9, 6); ctx.lineTo(0, 13); ctx.lineTo(-9, 6); ctx.lineTo(-11, -8); ctx.closePath(); ctx.fillStyle = kind === "feyArmor" ? "#6a4a2a" : "#7a6a5a"; ctx.fill(); ctx.strokeStyle = "#111"; ctx.stroke(); if (kind === "feyArmor") { for (let i = 0; i < 4; i++) line(ctx, -7 + i * 4.5, -8, -6 + i * 4.5, 8, "rgba(30,18,8,.6)", 1.2); circle(ctx, 0, 0, 3, "#9ad070"); } else { for (let i = 0; i < 3; i++) line(ctx, -6, -6 + i * 6, 6, -4 + i * 6, "rgba(40,30,20,.6)", 1.5); } }
    else if (kind === "farsight") { ellipse(ctx, 0, 0, 13, 8, "#f4ecd8", "#6a3a5a", 1.5); circle(ctx, 0, 0, 5.5, "#5ad0a0"); circle(ctx, 0, 0, 2.6, "#111"); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; circle(ctx, Math.cos(a) * 16, Math.sin(a) * 16, 1.2, "#e8e0ff"); } }
    else if (kind === "beastWeapons") { for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-10 + k * 7, -12); ctx.quadraticCurveTo(-4 + k * 7, 0, -8 + k * 7, 12); ctx.strokeStyle = "#e8e0c8"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); } }
    else if (kind === "packInstinct") { for (const [x, y] of [[-6, -4], [6, -4], [0, 7]]) { ellipse(ctx, x, y, 4.5, 3.6, "#8a8892"); circle(ctx, x - 3.5, y - 3.5, 1.4, "#8a8892"); circle(ctx, x + 3.5, y - 3.5, 1.4, "#8a8892"); circle(ctx, x - 1.3, y - 4.8, 1.2, "#8a8892"); circle(ctx, x + 1.3, y - 4.8, 1.2, "#8a8892"); } }
    else if (kind === "shrapnel") { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; line(ctx, Math.cos(a) * 4, Math.sin(a) * 4, Math.cos(a) * 14, Math.sin(a) * 14, "#ffb347", 2); } circle(ctx, 0, 0, 5, "#222"); }
  }
  function cmdIcon(ctx, kind, size) {
    const s = size / 48; ctx.scale(s, s);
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
    else if (kind === "camoCmd") { ctx.globalAlpha = 0.55; circle(ctx, 0, -4, 6, "#4a5a35"); ellipse(ctx, 0, 8, 9, 7, "#4a5a35"); ctx.globalAlpha = 1; for (let i = 0; i < 6; i++) line(ctx, -12 + i * 5, -12, -9 + i * 5, 14, "rgba(160,200,140,.6)", 1.5); }
    else if (kind === "miteCmd") { ctx.scale(2.2, 2.2); mite(ctx, "#c0392b", 0, 0); }
    else if (kind === "dropCmd") { ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 4); ctx.moveTo(-6, -2); ctx.lineTo(0, 4); ctx.lineTo(6, -2); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.stroke(); ctx.save(); ctx.translate(0, 11); ctx.scale(1.4, 1.4); mite(ctx, "#c0392b", 0, 0); ctx.restore(); }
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

  return { setShotAge: (a) => { shotAge = a; }, setRootPhase: (p) => { rootPhase = p; }, bloomLayer, terrain, coal, vent, unit, building, scaffold, icon, resIcon, circle, ellipse, line, rrect, gear, shade, C, TAU };
})();
