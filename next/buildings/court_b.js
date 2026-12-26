// Brass & Aether, building proposal: Verdant Court, part B (fey and living).
// Moonlit Eyrie, Thornspitter, Quillspire, Heartwood Shrine, Nightshade Bower, Thornwall, Dragon Roost.
// Each building is authored at its native footprint (size x 32 px) and scaled to s.
(() => {
  "use strict";
  const K = B2, { TAU, OUT } = K;
  const ez = (u) => u * u * (3 - 2 * u), cl01 = (u) => Math.max(0, Math.min(1, u));

  // ============================================ shared parts ============================================
  // a small sprite cache of our own, for parts the animated layer moves as a whole (the Roost's egg, the Thornwall's
  // briar, the Thornspitter's head): painted once at 2x, then one drawImage per frame. `box` is in native units.
  const SPR = new Map();
  function sprite(key, s, N, box, paint) {
    let c = SPR.get(key);
    if (!c) {
      if (SPR.size > 160) SPR.clear();
      const k = (s / N) * K.SC, cv = K.canvas((box[2] - box[0]) * k, (box[3] - box[1]) * k), g = cv.getContext("2d");
      g.scale(k, k); g.translate(-box[0], -box[1]); g.lineJoin = "round"; paint(g);
      c = { cv, box }; SPR.set(key, c);
    }
    return c;
  }
  function blit(g, c) { const [x0, y0, x1, y1] = c.box; g.drawImage(c.cv, x0, y0, x1 - x0, y1 - y0); }
  // turret space (x forward along facing f, y to its right, z up) onto the screen, as render.js does
  function turretP(cx, cy, f) { const cf = Math.cos(f), sf = Math.sin(f); return (x, y, z) => [cx + cf * x - sf * y, cy + (sf * x + cf * y) * 0.62 - z]; }
  // seconds since this building last fired: the client passes it as extra.shot (render.js reads it from setShotAge)
  function shotAge(x, t, cd) {
    if (x.shot != null) return x.shot;
    if (x.sa != null) return x.sa;
    return (x.fl || 0) & 2 ? (t % cd) : 99;                // fired recently, no exact time: fire on a steady beat
  }
  function addGlow(g, x, y, r, c, a) { if (a > 0.003) K.glow(g, x, y, r, c, a); }

  // a surface clothed in overlapping scales (leaves hanging tip-down, or bark plates), lit from the top-left; `path`
  // draws the outline, the box bounds it
  function scales(g, path, x0, y0, x1, y1, pal, o = {}) {
    const R = K.rnd(o.seed || 7), sz = o.size || 2.6, W = x1 - x0, H = y1 - y0, n = pal.length;
    g.save(); path(); g.fillStyle = pal[1]; g.fill(); path(); g.clip();
    const rows = [];
    for (let y = y0 - sz, j = 0; y < y1 + sz; y += sz * (o.rowK || 0.78), j++) rows.push([y, j]);
    for (let r = rows.length - 1; r >= 0; r--) {                           // bottom rows first: each row overlaps the one below
      const [y, j] = rows[r];
      for (let x = x0 - sz + (j % 2) * sz * 0.55; x < x1 + sz; x += sz * (o.colK || 1.1)) {
        const u = (x - x0) / W, v = (y - y0) / H;
        let lk = (o.base == null ? 0.98 : o.base) - u * 0.62 - v * 0.42 + (R() - 0.5) * (o.jit || 0.42);
        if (o.light) lk = o.light(x, y, lk);
        const ci = Math.max(0, Math.min(n - 1, Math.round(lk * (n - 1))));
        g.save(); g.translate(x + (R() - 0.5) * sz * 0.3, y + (R() - 0.5) * sz * 0.2); g.rotate((R() - 0.5) * (o.rot == null ? 0.5 : o.rot) + (o.tilt ? o.tilt(x, y) : 0));
        g.beginPath();
        if (o.shape === "plate") {
          g.moveTo(-sz * 0.72, -sz * 0.6); g.lineTo(-sz * 0.72, sz * 0.15); g.quadraticCurveTo(-sz * 0.62, sz * 0.95, 0, sz * 1.15); g.quadraticCurveTo(sz * 0.62, sz * 0.95, sz * 0.72, sz * 0.15); g.lineTo(sz * 0.72, -sz * 0.6);
          g.fillStyle = pal[ci]; g.fill(); g.strokeStyle = o.edge || "rgba(10,6,2,.55)"; g.lineWidth = 0.45; g.stroke();
          g.beginPath(); g.moveTo(-sz * 0.55, sz * 0.25); g.quadraticCurveTo(-sz * 0.45, sz * 0.85, 0, sz * 0.98); g.strokeStyle = "rgba(255,240,200,.22)"; g.lineWidth = 0.4; g.stroke();
          if (o.tip) K.circle(g, 0, sz * 0.95, sz * 0.14, o.tip);
        } else {
          g.moveTo(0, -sz * 0.8); g.quadraticCurveTo(sz * 0.78, sz * 0.1, 0, sz * 1.08); g.quadraticCurveTo(-sz * 0.78, sz * 0.1, 0, -sz * 0.8);
          g.fillStyle = pal[ci]; g.fill(); g.strokeStyle = o.edge || "rgba(6,4,10,.4)"; g.lineWidth = 0.35; g.stroke();
          K.line(g, 0, -sz * 0.5, 0, sz * 0.85, ci > n / 2 ? "rgba(255,255,240,.18)" : "rgba(0,0,0,.25)", 0.3);
        }
        g.restore();
      }
    }
    if (o.detail) for (const d of [].concat(o.detail)) K.detail(g, x0 - 2, y0 - 2, W + 4, H + 4, d.mat, { scale: d.scale, a: d.a, mode: d.mode, ox: x0 + (o.seed || 7) * 3, oy: y0, sy: d.sy });
    if (o.shadeOver !== false) {
      const gr = g.createRadialGradient(x0 + W * 0.3, y0 + H * 0.25, 0, x0 + W * 0.5, y0 + H * 0.5, Math.max(W, H) * 0.75);
      gr.addColorStop(0, "rgba(255,250,220,.12)"); gr.addColorStop(0.55, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)");
      g.fillStyle = gr; g.fillRect(x0 - 2, y0 - 2, W + 4, H + 4);
    }
    g.restore();
    path(); g.strokeStyle = o.outline || "rgba(10,8,4,.85)"; g.lineWidth = 1; g.stroke();
  }
  // a weathered boulder, foot at y, lit top-left, mossed on top
  function rock(g, x, y, rx, ry, col, seed, o = {}) {
    const R = K.rnd(seed), pts = [];
    for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI, k = 0.82 + 0.3 * R(); pts.push([x + Math.cos(a) * rx * k, y - ry + Math.sin(a) * ry * k * 0.95]); }
    const path = () => { g.beginPath(); g.moveTo(x - rx, y); pts.forEach(([px, py]) => g.lineTo(px, Math.min(py, y))); g.lineTo(x + rx, y); g.quadraticCurveTo(x, y + ry * 0.35, x - rx, y); g.closePath(); };
    K.ellipse(g, x + rx * 0.35, y + 0.6, rx * 1.05, ry * 0.32, "rgba(0,0,0,.32)");
    path(); g.save(); g.clip();
    g.fillStyle = K.pat(g, "fieldstone", 0.55, x - rx, y - ry * 2); g.fillRect(x - rx - 1, y - ry * 2.2, rx * 2 + 2, ry * 2.8);
    g.fillStyle = col; g.globalAlpha = 0.55; g.fillRect(x - rx - 1, y - ry * 2.2, rx * 2 + 2, ry * 2.8); g.globalAlpha = 1;
    const gr = g.createLinearGradient(x - rx, y - ry * 2, x + rx, y); gr.addColorStop(0, "rgba(255,246,226,.35)"); gr.addColorStop(0.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.5)");
    g.fillStyle = gr; g.fillRect(x - rx - 1, y - ry * 2.2, rx * 2 + 2, ry * 2.8);
    K.detail(g, x - rx - 1, y - ry * 2.2, rx * 2 + 2, ry * 2.8, "grain", { scale: 0.3, a: 0.75, ox: x + seed * 3, oy: y });
    if (o.lichen !== false) { g.globalAlpha = 0.5; g.fillStyle = K.pat(g, "lichen", 0.3, x + seed * 5, y + seed); g.fillRect(x - rx - 1, y - ry * 2.2, rx * 2 + 2, ry * 2.8); g.globalAlpha = 1; }
    if (o.moss !== false) { g.fillStyle = K.pat(g, "moss", 0.6); g.globalAlpha = 0.85; K.ellipse(g, x - rx * 0.25, y - ry * 1.85, rx * 0.75, ry * 0.45, g.fillStyle); g.globalAlpha = 1; }
    g.restore();
    path(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
  }
  // a standing stone: tapering, leaning a little, lichen and moss, roots creeping up its foot
  function menhir(g, x, y, w, h, seed, o = {}) {
    const R = K.rnd(seed), lean = (R() - 0.5) * 3.2;
    const path = () => {
      g.beginPath(); g.moveTo(x - w / 2, y);
      g.bezierCurveTo(x - w / 2 - 0.8, y - h * 0.45, x - w * 0.44 + lean, y - h * 0.88, x - w * 0.18 + lean, y - h);
      g.quadraticCurveTo(x + lean + w * 0.08, y - h - 1.6, x + w * 0.32 + lean, y - h + 1.2);
      g.bezierCurveTo(x + w * 0.5 + lean, y - h * 0.8, x + w / 2 + 0.8, y - h * 0.4, x + w / 2, y);
      g.quadraticCurveTo(x, y + w * 0.22, x - w / 2, y); g.closePath();
    };
    K.ellipse(g, x + w * 0.5, y + 0.8, w * 0.75, w * 0.22, "rgba(0,0,0,.35)");
    path(); g.save(); g.clip();
    g.fillStyle = K.pat(g, "fieldstone", 0.5, x - w, y - h); g.fillRect(x - w, y - h - 3, w * 2, h + 6);
    g.fillStyle = o.col || "#7c7a6c"; g.globalAlpha = 0.5; g.fillRect(x - w, y - h - 3, w * 2, h + 6); g.globalAlpha = 1;
    const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, "rgba(255,246,226,.3)"); gr.addColorStop(0.35, "rgba(255,246,226,.05)"); gr.addColorStop(0.7, "rgba(0,0,0,.25)"); gr.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = gr; g.fillRect(x - w, y - h - 3, w * 2, h + 6);
    const gv = g.createLinearGradient(0, y - h, 0, y); gv.addColorStop(0, "rgba(255,240,210,.18)"); gv.addColorStop(0.6, "rgba(0,0,0,0)"); gv.addColorStop(1, "rgba(0,0,0,.35)");
    g.fillStyle = gv; g.fillRect(x - w, y - h - 3, w * 2, h + 6);
    K.detail(g, x - w, y - h - 3, w * 2, h + 6, "grain", { scale: 0.38, a: 0.9, ox: x + seed * 3, oy: y });
    g.globalAlpha = 0.7; g.fillStyle = K.pat(g, "lichen", 0.45, x + seed * 7, y + seed * 2); g.fillRect(x - w, y - h - 3, w * 2, h + 6); g.globalAlpha = 1;
    // lichen speckles and a mossy cap and foot
    for (let i = 0; i < 6; i++) K.circle(g, x - w * 0.35 + R() * w * 0.7, y - h * 0.2 - R() * h * 0.7, 0.5 + R() * 0.8, R() < 0.5 ? "rgba(200,196,140,.55)" : "rgba(150,170,110,.5)");
    g.fillStyle = K.pat(g, "moss", 0.55); g.beginPath(); g.ellipse(x - w * 0.1 + lean, y - h + 1, w * 0.55, 2.6, -0.1, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x, y + 1, w * 0.7, 3.4, 0, 0, TAU); g.fill();
    g.restore();
    path(); g.strokeStyle = OUT; g.lineWidth = 0.9; g.stroke();
    return lean;
  }
  // a woven nest seen from above-front: dark bowl, twig rim, lining; inner(g) draws what lies in it (eggs)
  function nest(g, cx, cy, rx, ry, o = {}) {
    const R = K.rnd(o.seed || 3), tw = o.tw || ["#2a1a0c", "#4a321c", "#6e5034", "#96764c", "#b89a6a"], d = ry * (o.depth || 1.3);
    const body = () => { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, Math.PI, 0); g.bezierCurveTo(cx + rx, cy + d * 0.8, cx + rx * 0.4, cy + ry + d, cx, cy + ry + d); g.bezierCurveTo(cx - rx * 0.4, cy + ry + d, cx - rx, cy + d * 0.8, cx - rx, cy); g.closePath(); };
    K.ellipse(g, cx + rx * 0.3, cy + ry + d * 0.8, rx * 0.9, ry * 0.5, "rgba(0,0,0,.3)");
    body(); const bg = g.createLinearGradient(cx - rx, cy, cx + rx, cy + d); bg.addColorStop(0, tw[2]); bg.addColorStop(1, tw[0]); g.fillStyle = bg; g.fill();
    g.save(); g.clip();
    g.globalAlpha = 0.95; g.fillStyle = K.pat(g, "wicker", rx > 10 ? 0.5 : 0.36, cx + (o.seed || 3) * 3, cy); g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2 + d);
    g.globalCompositeOperation = "color"; g.globalAlpha = 0.65; g.fillStyle = bg; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2 + d);
    g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.35; g.fillStyle = bg; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2 + d);
    g.restore();
    // the hollow, lined with down
    K.ellipse(g, cx, cy + 0.3, rx * 0.8, ry * 0.68, o.lining || "#24160a");
    const lg = g.createRadialGradient(cx - rx * 0.2, cy + ry * 0.3, 0, cx, cy, rx * 0.8); lg.addColorStop(0, o.down || "rgba(240,232,214,.55)"); lg.addColorStop(1, "rgba(240,232,214,0)");
    K.ellipse(g, cx, cy + 0.3, rx * 0.78, ry * 0.64, lg);
    if (o.inner) o.inner(g);
    // twigs: round the rim, then across the belly
    g.save(); body(); g.clip();
    for (let i = 0; i < rx * 3.2; i++) {
      const a = R() * TAU, len = 0.5 + R() * 0.9, rr = 0.86 + R() * 0.24, front = Math.sin(a + len / 2) > -0.1;
      if (!front && R() < 0.4) continue;
      g.beginPath(); g.ellipse(cx, cy + (R() - 0.5) * 1.2, rx * rr, ry * rr, 0, a, a + len); g.strokeStyle = tw[1 + Math.floor(R() * (tw.length - 1))]; g.lineWidth = 0.6 + R() * 0.7; g.stroke();
    }
    for (let i = 0; i < rx * 2.2; i++) {
      const u = R(), x0 = cx - rx + u * rx * 2, y0 = cy + Math.sqrt(Math.max(0, 1 - ((x0 - cx) / rx) ** 2)) * ry * 0.7 + R() * d * 0.9;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + (R() - 0.5) * 6, y0 + 1 + R() * 2, x0 + (R() - 0.5) * 10, y0 + R() * 3);
      g.strokeStyle = tw[Math.floor(R() * tw.length)]; g.lineWidth = 0.5 + R() * 0.6; g.stroke();
    }
    const sg = g.createLinearGradient(cx - rx, 0, cx + rx, 0); sg.addColorStop(0, "rgba(255,240,210,.12)"); sg.addColorStop(0.5, "rgba(0,0,0,0)"); sg.addColorStop(1, "rgba(0,0,0,.4)");
    g.fillStyle = sg; g.fillRect(cx - rx, cy - ry, rx * 2, ry + d + ry);
    g.restore();
    body(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
    g.beginPath(); g.ellipse(cx, cy, rx * 0.95, ry * 0.92, 0, Math.PI * 1.1, Math.PI * 1.7); g.strokeStyle = "rgba(255,240,210,.35)"; g.lineWidth = 0.6; g.stroke();
  }
  // a hooked thorn whose base sits at (x, y), pointing along a
  function thorn(g, x, y, a, sz, c = "#d8c890") {
    const ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
    g.beginPath(); g.moveTo(x - px * sz * 0.38, y - py * sz * 0.38);
    g.quadraticCurveTo(x + ux * sz * 0.7 - px * sz * 0.1, y + uy * sz * 0.7 - py * sz * 0.1, x + ux * sz + px * sz * 0.4, y + uy * sz + py * sz * 0.4);
    g.lineTo(x + px * sz * 0.38, y + py * sz * 0.38); g.closePath(); g.fillStyle = c; g.fill();
    g.strokeStyle = "rgba(30,20,8,.6)"; g.lineWidth = 0.35; g.stroke();
  }
  // a quill: a long tapering needle with a dark band, a hardened dark tip and a barb
  function quill(g, x0, y0, x1, y1, w, c = "#e0d4aa") {
    const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L, at = (k) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    K.poly(g, [[x0 + nx * w, y0 + ny * w], [x1, y1], [x0 - nx * w, y0 - ny * w]], c, "rgba(30,22,8,.85)", 0.45);
    K.line(g, x0 + nx * w * 0.45, y0 + ny * w * 0.45, x1, y1, "rgba(255,252,236,.55)", 0.35);
    const b = at(0.36); K.line(g, b[0] - nx * w * 0.7, b[1] - ny * w * 0.7, b[0] + nx * w * 0.7, b[1] + ny * w * 0.7, "#5a4424", 0.6, "butt");
    const t0 = at(0.76); K.line(g, t0[0], t0[1], x1, y1, "#3a1810", Math.max(0.5, w * 0.6));
    const b1 = at(0.86), b2 = at(0.78); K.line(g, b1[0], b1[1], b2[0] + nx * 1.4, b2[1] + ny * 1.4, "#3a1810", 0.5);
  }
  // a fern frond from (x, y) arching along a
  function fern(g, x, y, len, a, c = "#4e7a30", c2 = "#7aa848") {
    const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, mx = x + Math.cos(a) * len * 0.5, my = y + Math.sin(a) * len * 0.5 - len * 0.3;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.strokeStyle = "#2a3a14"; g.lineWidth = 0.7; g.stroke();
    for (let i = 1; i < 9; i++) {
      const u = i / 9, px = (1 - u) * (1 - u) * x + 2 * u * (1 - u) * mx + u * u * ex, py = (1 - u) * (1 - u) * y + 2 * u * (1 - u) * my + u * u * ey, L = len * 0.2 * (1 - u * 0.7);
      for (const sd of [-1, 1]) { g.save(); g.translate(px, py); g.rotate(a + sd * 1.1); g.beginPath(); g.ellipse(L * 0.5, 0, L * 0.55, L * 0.22, 0, 0, TAU); g.fillStyle = sd < 0 ? c2 : c; g.fill(); g.restore(); }
    }
  }
  function crescent(g, x, y, r, c, rim) {
    g.beginPath(); g.arc(x, y, r, 0.6, TAU - 0.6 + 0.0001 + Math.PI * 0, false);
    g.beginPath(); g.arc(x, y, r, -Math.PI * 0.62, Math.PI * 0.62, true); g.arc(x - r * 0.42, y - r * 0.12, r * 0.86, Math.PI * 0.5, -Math.PI * 0.6, false); g.closePath();
    const gr = g.createLinearGradient(x - r, y - r, x + r, y + r); gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, c); g.fillStyle = gr; g.fill();
    g.strokeStyle = rim || "rgba(40,44,70,.85)"; g.lineWidth = 0.6; g.stroke();
  }
  // a five-petalled star flower (nightshade: violet with a yellow beak; moonflower: white)
  function starFlower(g, x, y, r, c, eye) {
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.5, -r * 0.35, r, 0); g.quadraticCurveTo(r * 0.5, r * 0.35, 0, 0); g.fillStyle = c; g.fill(); g.restore(); }
    K.circle(g, x, y, r * 0.3, eye || "#f0d040");
  }
  function mote(g, x, y, r, c, a) { addGlow(g, x, y, r * 3, c, 0.55 * a); K.circle(g, x, y, r * 0.35, `rgba(255,255,240,${0.85 * a})`); }
  // a pale moth fluttering
  function moth(g, x, y, t, c = "#e8eeff") {
    const f = Math.abs(Math.sin(t * 14)) * 0.8 + 0.2;
    K.glow(g, x, y, 4.5, "#b8d0ff", 0.4);
    for (const sd of [-1, 1]) K.poly(g, [[x, y], [x + sd * 2 * f, y - 1.2], [x + sd * 1.6 * f, y + 0.8]], K.alpha(c, 0.85));
    K.circle(g, x, y, 0.45, "#ffffff");
  }
  function dropFeather(g, x, y, a, c, al) {
    g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = al;
    K.ellipse(g, 0, 0, 1.3, 3.6, c); K.line(g, 0, -3.6, 0, 4.4, "rgba(90,80,60,.8)", 0.4); g.restore();
  }

  // ============================================ Moonlit Eyrie (3x3) ============================================
  // The Skyroot Eyrie with fey magic soaked through it: a great nesting tree grown silver, rooted in a knoll of pale
  // rock where moonstone bursts out, its crown of blue-silver leaves cradling a captured moon. Huge woven nests sit in
  // its forks with pearl eggs, moth cocoons glow on silk from the limbs, owl-holes peer from the bole, a pool holds
  // the moon's reflection, and a shaft of moonlight falls through it all. Working: the great nest's egg warms and
  // cracks and a parent bird wheels round the crown.
  const EY = { N: 96, moon: [60, -44, 13],
    crystals: [[20, 85, 12, "#cfe0ff", 1], [71, 82, 11, "#dccfff", 2], [31, 67, 8, "#dceaff", 3], [62, 67, 8, "#dccfff", 4], [25, 76, 6, "#cfe0ff", 5], [44, 92, 6, "#dccfff", 6]],
    cocoons: [[13, 30, 8], [83, 24, 10], [30, -14, 7], [68, -12, 9]], owls: [[44, 44, 4.2], [54, 26, 2.8]], bigNest: [48, -30] };
  const MOONPAL = ["#161e32", "#2a3a58", "#465c84", "#6e86b0", "#a2b6d8", "#dce6f8"];
  // a cluster of crystal prisms bursting from the ground
  function cluster(g, x, y, h, c, seed) {
    const R = K.rnd(seed); K.ellipse(g, x + 1.5, y + 0.6, h * 0.5, h * 0.12, "rgba(0,0,0,.35)");
    for (const [dx, k, a] of [[-h * 0.22, 0.62, -0.5], [h * 0.24, 0.7, 0.45], [0, 1, (R() - 0.5) * 0.2], [h * 0.1, 0.45, 0.15]]) K.crystal(g, x + dx, y + Math.abs(dx) * 0.15, h * k, h * 0.34 * (0.7 + k * 0.3), c, a);
  }
  function eyrieBody(g, col, s) {
    const N = EY.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    let gr = g.createRadialGradient(46, 72, 4, 46, 72, 52); gr.addColorStop(0, "rgba(180,205,255,.32)"); gr.addColorStop(1, "rgba(180,205,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, N, N);
    // the crown's and the bole's shadows
    K.ellipse(g, 80, 78, 22, 8, "rgba(6,10,24,.3)"); K.castBox(g, 40, 60, 16, 74, 40, 0.18);
    // a moon pool at the front right, stones round it
    K.ellipse(g, 82, 89, 10, 3.8, "#1a2a44", OUT, 0.7);
    gr = g.createRadialGradient(79, 88, 0, 82, 89, 10); gr.addColorStop(0, "rgba(235,244,255,.95)"); gr.addColorStop(0.5, "rgba(130,170,230,.6)"); gr.addColorStop(1, "rgba(40,70,120,.2)"); K.ellipse(g, 82, 89, 9, 3.2, gr);
    K.ellipse(g, 80, 88.6, 2.6, 1.1, "rgba(255,255,255,.8)");
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3; K.ellipse(g, 82 + Math.cos(a) * 11, 89 + Math.sin(a) * 4.6, 1.8, 1.1, "#9aa0ae", OUT, 0.4); }
    // ---- the knoll of pale rock ----
    const kn = [[16, 93], [13, 85], [17, 77], [23, 70], [31, 65], [40, 62], [48, 61], [56, 62], [64, 65], [70, 70], [74, 78], [76, 86], [72, 93]];
    const knoll = () => { g.beginPath(); kn.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.quadraticCurveTo(44, 97, 16, 93); g.closePath(); };
    K.ellipse(g, 54, 93, 30, 4.4, "rgba(0,0,0,.32)");
    knoll(); g.save(); g.clip();
    g.fillStyle = K.pat(g, "fieldstone", 0.75, 0, 50); g.fillRect(0, 50, N, 50);
    g.fillStyle = "rgba(150,170,214,.4)"; g.fillRect(0, 50, N, 50);
    gr = g.createLinearGradient(16, 62, 76, 94); gr.addColorStop(0, "rgba(235,242,255,.4)"); gr.addColorStop(0.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(4,6,20,.6)"); g.fillStyle = gr; g.fillRect(0, 50, N, 50);
    K.detail(g, 0, 50, N, 50, "grain", { scale: 0.45, a: 0.85, ox: 7, oy: 50 });
    g.globalAlpha = 0.35; g.fillStyle = K.pat(g, "lichen", 0.5, 11, 53); g.fillRect(0, 50, N, 50); g.globalAlpha = 1;
    for (const [lx, ly, lw] of [[17, 82, 16], [56, 76, 18], [24, 72, 12]]) { K.line(g, lx, ly, lx + lw, ly - 1, "rgba(235,240,255,.5)", 1.2); K.line(g, lx, ly + 1.6, lx + lw, ly + 0.6, "rgba(10,12,30,.55)", 1); }
    g.fillStyle = K.pat(g, "moss", 0.6); g.globalAlpha = 0.55;
    for (const [mx, my, mr] of [[20, 76, 5], [68, 72, 5], [38, 64, 7], [58, 64, 6]]) { g.beginPath(); g.ellipse(mx, my, mr, mr * 0.45, 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1; g.restore();
    knoll(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    // ---- roots gripping the knoll ----
    const silver = "rgba(196,212,244,.45)";
    for (const [x0, y0, x1, y1, w, b] of [[41, 70, 17, 89, 8, -6], [55, 70, 77, 90, 8, 6], [44, 73, 32, 94, 6, -3], [52, 73, 60, 95, 6, 3]]) K.limb(g, x0, y0, x1, y1, w, 1.6, b, { tint: silver, scale: 0.55 });
    // moonstone bursting from the rock
    for (const [x, y, h, c, sd] of EY.crystals) cluster(g, x, y, h, K.mix(c, col, 0.55), sd);
    // ---- the bole: silver bark twisted like a rope, glowing veins, owl holes, a sash in the owner's colour ----
    K.trunk(g, 48, 75, 20, 71, { top: 12, scale: 0.6, tint: silver });
    const tw = (y) => 6.2 + (y - 4) / 71 * 4.6;
    g.save(); g.beginPath(); g.moveTo(32, 75); g.bezierCurveTo(38, 73, 38, 58, 42, 4); g.lineTo(54, 4); g.bezierCurveTo(58, 58, 58, 73, 64, 75); g.closePath(); g.clip();
    for (let k = 0; k < 5; k++) {
      const pts = []; for (let y = 76; y > 2; y -= 1.5) pts.push([48 + tw(y) * Math.sin(y * 0.075 + k * 1.26) * 1.1, y]);
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.strokeStyle = "rgba(14,16,30,.45)"; g.lineWidth = 1.4; g.stroke();
      g.save(); g.translate(-1.2, 0); g.strokeStyle = "rgba(240,246,255,.28)"; g.lineWidth = 0.7; g.stroke(); g.restore();
    }
    for (const [x0, ph] of [[42, 0], [52, 2]]) { g.beginPath(); for (let y = 72; y > 8; y -= 2) g.lineTo(x0 + Math.sin(y * 0.13 + ph) * 3 + (48 - x0) * (72 - y) / 90, y); g.strokeStyle = "rgba(150,200,255,.25)"; g.lineWidth = 2; g.stroke(); g.strokeStyle = "rgba(225,240,255,.65)"; g.lineWidth = 0.6; g.stroke(); }
    for (let i = 0; i < 14; i++) K.circle(g, 40 + K.hash(i, 1, 9) * 14, 12 + K.hash(i, 2, 9) * 58, 0.6 + K.hash(i, 3, 9) * 0.7, "rgba(190,240,230,.6)");   // glowing lichen
    g.restore();
    for (const [x, y, r] of EY.owls) { K.ellipse(g, x, y, r + 0.8, r * 1.2 + 0.8, "#4a5066"); K.ellipse(g, x + 0.3, y + 0.4, r * 0.8, r * 1.0, "#06070e"); g.beginPath(); g.ellipse(x, y, r + 0.6, r * 1.2 + 0.6, 0, Math.PI * 0.95, Math.PI * 2.05); g.strokeStyle = "rgba(220,230,250,.5)"; g.lineWidth = 0.8; g.stroke(); }
    g.beginPath(); g.ellipse(48, 56, 9.4, 3, 0, 0.1, Math.PI - 0.1); g.strokeStyle = K.shade(col, -0.5); g.lineWidth = 5; g.stroke(); g.strokeStyle = col; g.lineWidth = 3.6; g.stroke();
    g.beginPath(); g.ellipse(48, 55.4, 9.4, 3, 0, 0.5, Math.PI - 0.6); g.strokeStyle = "rgba(255,255,255,.3)"; g.lineWidth = 0.5; g.stroke();
    K.poly(g, [[40, 58], [44.5, 58.6], [43.5, 74], [41, 71], [38.5, 75]], col, K.shade(col, -0.6), 0.5);
    K.circle(g, 42, 58.4, 1.3, "#e8f0ff", OUT, 0.4);
    // ---- limbs, with twigs ----
    const limbs = [[44, 14, 8, -12, 8, 2.6, -8], [52, 12, 88, -18, 8, 2.6, 8], [46, 8, 30, -38, 7, 2.2, -5], [50, 8, 66, -40, 7, 2.2, 5], [42, 40, 11, 30, 5, 1.6, -4], [54, 36, 85, 24, 5, 1.6, 4]];
    for (const [x0, y0, x1, y1, w0, w1, b] of limbs) {
      const [mx, my] = K.limb(g, x0, y0, x1, y1, w0, w1, b, { tint: silver, scale: 0.5 });
      K.limb(g, mx, my, mx + (x1 - x0) * 0.25 + (x1 < 48 ? -2 : 2), my - 8, 2, 0.8, x1 < 48 ? -2 : 2, { tint: silver, scale: 0.4 });
    }
    // ---- the crown: the captured moon behind, then masses of silver-blue leaves ----
    const [mx, my, mr] = EY.moon;
    K.circle(g, mx, my, mr + 3, "rgba(200,220,255,.16)"); K.circle(g, mx, my, mr + 1.4, "rgba(220,232,255,.25)");
    gr = g.createRadialGradient(mx - 3, my - 3, 1, mx, my, mr); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.7, "#e2eafa"); gr.addColorStop(1, "#aebddc");
    K.circle(g, mx, my, mr, gr, "rgba(60,70,110,.7)", 0.8);
    g.save(); g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.clip(); K.detail(g, mx - mr, my - mr, mr * 2, mr * 2, "mottle", { scale: 0.4, a: 0.55, mode: "multiply" }); K.detail(g, mx - mr, my - mr, mr * 2, mr * 2, "grain", { scale: 0.3, a: 0.4 }); g.restore();
    for (const [cx, cy, r] of [[-3, -2, 2.8], [3.6, 2.4, 2], [-1, 5, 1.5], [5, -4, 1.3], [-6, 3, 1.1]]) K.circle(g, mx + cx, my + cy, r, "rgba(120,140,190,.25)");
    for (const [x, y, rx, ry, sd] of [[28, -40, 17, 10, 1], [70, -36, 17, 10, 2], [46, -50, 13, 8, 3], [10, -22, 12, 8, 4], [86, -26, 12, 8, 5], [29, -22, 15, 9, 6], [67, -20, 15, 9, 7], [5, -6, 8, 6, 8], [91, -10, 8, 6, 9], [48, -26, 18, 10, 10], [48, -8, 14, 6, 11]]) {
      K.foliage(g, x, y, rx, ry, { seed: sd * 131, pal: MOONPAL, leaf: 2.3, blossom: "rgba(244,248,255,.95)" });
    }
    // silver catkins drooping from the crown's lower edge
    const W = K.rnd(77);
    for (let i = 0; i < 12; i++) { const x = 6 + W() * 84, y = -12 + W() * 8 + Math.abs(x - 48) * 0.08, L = 3 + W() * 4; for (let j = 0; j < L; j++) K.circle(g, x + Math.sin(j * 0.7) * 0.5, y + j * 1.2, 1.2 - j / L * 0.5, K.mix("#9a8ad0", "#f4f0ff", j / L)); }
    // ---- nests: the great one in the crown, two out on the limbs ----
    const twM = ["#241e1a", "#43382e", "#655848", "#8c8070", "#b8b2a6", "#d8d8dc"];
    nest(g, 9, -24, 8, 3, { seed: 11, tw: twM, inner: (g) => { for (const dx of [-2, 2]) K.ellipse(g, 9 + dx, -24.4, 1.6, 2, "#eef2ff", OUT, 0.4); } });
    nest(g, 87, -28, 8, 3, { seed: 12, tw: twM, inner: (g) => K.ellipse(g, 87, -28.4, 1.7, 2.1, "#e6ecff", OUT, 0.4) });
    nest(g, 48, -30, 15, 5.4, { seed: 13, tw: twM, depth: 1.5, inner: (g) => { for (const [dx, dy] of [[-4.5, 0], [4.5, 0.4], [0, -1]]) { const eg = g.createRadialGradient(48 + dx - 0.8, -32 + dy, 0, 48 + dx, -31 + dy, 3); eg.addColorStop(0, "#ffffff"); eg.addColorStop(1, "#b8c8e8"); K.ellipse(g, 48 + dx, -31 + dy, 2.4, 3, eg, OUT, 0.5); } } });
    // streamers in the owner's colour from the side nests, cloths on the great nest
    for (const [x, y] of [[2, -23], [94, -27]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2, y + 6, x - 1, y + 13); g.strokeStyle = K.shade(col, -0.5); g.lineWidth = 3.8; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.6; g.stroke(); }
    K.banner(g, 34, -23, 7, 22, col, "leaf"); K.banner(g, 55, -23, 7, 22, col, "leaf");
    for (const [x, y] of [[8, -20], [88, -24]]) K.banner(g, x - 3, y, 6, 17, col, "leaf");
    // cocoons on silk
    for (const [x, y, L] of EY.cocoons) { K.line(g, x, y, x, y + L, "rgba(230,236,255,.6)", 0.4); const cg = g.createLinearGradient(x - 2, 0, x + 2, 0); cg.addColorStop(0, "#f4f8ff"); cg.addColorStop(1, "#8a9cc8"); K.ellipse(g, x, y + L + 3.6, 2.2, 4, cg, "rgba(50,60,100,.8)", 0.5); for (let k = -2; k <= 2; k++) K.line(g, x - 2, y + L + 3.6 + k * 1.3, x + 2, y + L + 3.6 + k * 1.3 + 0.6, "rgba(90,100,150,.35)", 0.3); }
    // front: silver toadstools, ferns, feathers on the ground
    fern(g, 10, 92, 9, -2.6, "#4a6a6a", "#7aa0a0"); fern(g, 90, 78, 8, -0.4, "#4a6a6a", "#7aa0a0"); fern(g, 6, 70, 7, -1.9, "#4a6a6a", "#7aa0a0");
    K.mushroom(g, 28, 94, 2.2, 3, "#c8d4f0"); K.mushroom(g, 32, 95, 1.4, 2, "#e0e8ff"); K.mushroom(g, 90, 84, 1.8, 2.6, "#c8d4f0");
    dropFeather(g, 60, 95, 1.2, "#eef0f8", 1); dropFeather(g, 10, 60, -0.8, col, 1);
    g.restore();
  }
  function eyrieAnim(g, col, s, t, x, smoke) {
    const N = EY.N; g.scale(s / N, s / N);
    const work = (x.fl || 0) & 64, pulse = 0.6 + 0.4 * Math.sin(t * 1.5);
    // a shaft of moonlight falling through the crown
    const op = g.globalCompositeOperation; g.globalCompositeOperation = "lighter";
    const mg = g.createLinearGradient(0, -50, 0, 92); mg.addColorStop(0, "rgba(190,210,255,0)"); mg.addColorStop(0.5, `rgba(190,210,255,${0.06 + 0.03 * pulse})`); mg.addColorStop(1, `rgba(190,210,255,${0.12 + 0.05 * pulse})`);
    g.fillStyle = mg; g.beginPath(); g.moveTo(56, -48); g.lineTo(70, -48); g.lineTo(84, 92); g.lineTo(30, 92); g.closePath(); g.fill();
    g.globalCompositeOperation = op;
    const [mx, my, mr] = EY.moon; addGlow(g, mx, my, mr * 2.6 + pulse * 2, "#c8dcff", 0.38);
    for (const [cx, cy, h] of EY.crystals) addGlow(g, cx, cy - h * 0.5, h * 1.5, K.mix("#b8d0ff", col, 0.65), 0.4 + 0.2 * Math.sin(t * 2 + cx));
    for (const [cx, cy, L] of EY.cocoons) addGlow(g, cx, cy + L + 3.6, 7, "#a8c8ff", 0.35 + 0.25 * Math.sin(t * 1.7 + cx));
    addGlow(g, 82, 89, 10, "#c8dcff", 0.25 + 0.1 * pulse);
    // owl eyes in the holes, blinking
    EY.owls.forEach(([ox, oy, r], i) => { if ((t * 0.27 + i * 0.5) % 1 < 0.08) return; for (const dx of [-r * 0.4, r * 0.4]) { K.circle(g, ox + dx, oy, r * 0.24, "#ffe8a0"); K.circle(g, ox + dx, oy, r * 0.1, "#1a1206"); } addGlow(g, ox, oy, r * 1.6, "#ffd890", 0.25); });
    // runes drifting round the bole in the moonlight
    for (let i = 0; i < 4; i++) {
      const a = t * 0.5 + i * TAU / 4, rx = 48 + Math.cos(a) * 22, ry = 44 + Math.sin(a) * 6 - i * 7 + Math.sin(t * 1.3 + i) * 2, front = Math.sin(a) > 0, al = (front ? 0.85 : 0.35) * (0.6 + 0.4 * Math.sin(t * 1.7 + i));
      addGlow(g, rx, ry, 7, K.mix("#b8d0ff", col, 0.75), 0.55 * al); K.rune(g, rx, ry, 2.4, K.alpha(K.mix("#e1ecff", col, 0.45), al), i + 3);
    }
    // moths and drifting feathers
    for (let i = 0; i < 4; i++) { const a = t * (0.6 + i * 0.1) + i * 1.7; moth(g, 48 + Math.cos(a) * (28 + i * 4), 10 - i * 12 + Math.sin(a * 1.3) * 8, t + i); }
    for (let i = 0; i < 3; i++) {
      const life = (t * 0.1 + i / 3) % 1, fx = 18 + i * 28 + Math.sin(life * 9 + i) * 6, fy = -18 + life * 100;
      dropFeather(g, fx, fy, Math.sin(life * 9 + i) * 0.8, i === 1 ? col : "#eef0fa", Math.min(1, (1 - life) * 3, life * 6));
    }
    // pennants on the side nests
    
    const [bx, by] = EY.bigNest;
    if (work) {
      // the great nest's egg warms and cracks; down drifts from the crown and a parent bird wheels round
      const eg = 0.6 + 0.4 * Math.sin(t * 2.4);
      addGlow(g, bx, by - 2, 22, "#d8e6ff", 0.4 * eg);
      const eggG = g.createRadialGradient(bx - 1, by - 3, 0, bx, by - 2, 4); eggG.addColorStop(0, "#ffffff"); eggG.addColorStop(1, "#c8d8f4");
      K.ellipse(g, bx, by - 1.6, 2.8, 3.6, eggG, OUT, 0.6);
      const qp = x.qp != null && x.qk ? x.qp / 100 : 0.5 + 0.3 * Math.sin(t * 0.4);
      g.beginPath(); g.moveTo(bx - 2.2, by - 2); g.lineTo(bx - 1, by - 1.2); g.lineTo(bx, by - 2.8); g.lineTo(bx + 1.4, by - 1.8); g.strokeStyle = `rgba(60,70,110,${0.3 + 0.6 * qp})`; g.lineWidth = 0.6; g.stroke();
      addGlow(g, bx, by - 4, 6, "#ffffff", 0.5 * eg);
      for (let i = 0; i < 4; i++) { const life = (t * 0.25 + i / 4) % 1; dropFeather(g, bx - 22 + i * 14 + Math.sin(life * 8 + i) * 6, by - 4 + life * 60, Math.sin(life * 8) * 0.9, i % 2 ? "#f6f8ff" : col, Math.sin(life * Math.PI) * 0.9); }
      const ba = t * 0.9, wx = 48 + Math.cos(ba) * 40, wy = -52 + Math.sin(ba) * 10, wf = Math.sin(t * 9) * 3;
      K.glow(g, wx, wy, 7, "#c8dcff", 0.3);
      g.beginPath(); g.moveTo(wx - 7, wy - wf); g.quadraticCurveTo(wx - 3, wy - 2.4, wx, wy); g.quadraticCurveTo(wx + 3, wy - 2.4, wx + 7, wy - wf); g.strokeStyle = "#e8eeff"; g.lineWidth = 1.6; g.lineCap = "round"; g.stroke();
      K.circle(g, wx, wy + 0.4, 1.1, "#e8eeff");
    } else addGlow(g, bx, by - 3, 9, "#d8e6ff", 0.15 + 0.08 * pulse);
  }
  K.def("mooneyrie", { body: eyrieBody, anim: eyrieAnim });

  // ============================================ Thornspitter (2x2) ============================================
  // A rooted thorn-cannon: a rosette of great serrated, thorn-edged leaves round a twisted briar stalk, crowned by an
  // armoured seed-pod head on leafy sepals; a flared, thorn-toothed gullet turns to its target and spits volleys of
  // thorns, the pod swelling as it fires. Sap veins glow in the owner's colour; spent thorns litter the ground.
  const TS = { N: 64, head: [32, 11], nodes: [[30.5, 44], [33.6, 35], [31, 27]] };
  function blade(g, x, y, ex, ey, cx, cy, w, c0, c1, seed) {
    // a long serrated leaf from (x,y) curving through (cx,cy) to (ex,ey), thorns along its edges
    const R = K.rnd(seed), n = 9, side = [], other = [];
    const at = (u) => [(1 - u) * (1 - u) * x + 2 * u * (1 - u) * cx + u * u * ex, (1 - u) * (1 - u) * y + 2 * u * (1 - u) * cy + u * u * ey];
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = at(u), q = at(Math.min(1, u + 0.02)), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const ww = w * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.08)) * (i % 2 ? 1.12 : 0.88);
      side.push([p[0] + nx * ww, p[1] + ny * ww]); other.push([p[0] - nx * ww, p[1] - ny * ww]);
    }
    const pts = side.concat(other.reverse());
    const gr = g.createLinearGradient(x, y, ex, ey); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
    K.poly(g, pts, gr);
    g.save(); K.poly(g, pts); g.clip(); K.detail(g, Math.min(x, ex, cx) - w, Math.min(y, ey, cy) - w, Math.abs(ex - x) + w * 2 + 8, Math.abs(ey - y) + w * 2 + 12, "mottle", { scale: 0.28, a: 0.9, ox: x + seed * 9, oy: y }); g.restore();
    K.poly(g, pts, null, "rgba(10,18,6,.9)", 0.6);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, ex, ey); g.strokeStyle = "rgba(220,240,170,.45)"; g.lineWidth = 0.5; g.stroke();
    for (let i = 2; i < n; i += 3) { const p = side[i], q = side[i + 1] || side[i]; thorn(g, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]) - 0.9, 1.5 + R() * 0.5, "#c8b880"); }
    for (let i = 3; i < n; i += 3) { const p = other[n - i], q = other[n - i - 1] || p; if (p) thorn(g, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]) + 0.9, 1.4, "#c8b880"); }
  }
  function spitterBody(g, col, s) {
    const N = TS.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    K.ellipse(g, 42, 54, 20, 6, "rgba(6,10,4,.32)"); K.castBox(g, 28, 48, 8, 54, 40, 0.16);
    // torn earth mound and roots
    const eg = g.createRadialGradient(28, 50, 0, 32, 53, 20); eg.addColorStop(0, "#7a6040"); eg.addColorStop(1, "#3a2a18");
    K.ellipse(g, 32, 53, 19, 6.5, eg);
    g.save(); g.clip(); g.globalAlpha = 0.5; g.fillStyle = K.pat(g, "earth", 0.5, 13, 46); g.fillRect(12, 46, 40, 14); g.globalAlpha = 1; g.restore();
    K.ellipse(g, 32, 53, 19, 6.5, null, OUT, 0.7);
    for (const [x1, y1, b] of [[8, 58, 3], [56, 59, -3], [16, 62, 2], [48, 62, -2]]) K.limb(g, 32 + (x1 < 32 ? -4 : 4), 50, x1, y1, 5, 1.2, b, { scale: 0.45 });
    // back leaves of the rosette
    blade(g, 30, 49, 8, 38, 14, 36, 3.6, "#22401a", "#4e7a2c", 3);
    blade(g, 34, 49, 58, 36, 50, 34, 3.6, "#1e3816", "#3a6024", 4);
    blade(g, 31, 48, 22, 30, 22, 36, 2.8, "#2a4a1c", "#5a8a34", 5);
    blade(g, 33, 48, 44, 30, 44, 36, 2.8, "#1e3816", "#44702a", 6);
    // the stalk: a twisted briar trunk, knots, glowing sap veins, a thorned vine spiralling it
    K.trunk(g, 32, 52, 14, 32, { top: 10, scale: 0.5, tint: "rgba(60,40,20,.2)" });
    for (const [kx, ky] of [[-3, 42], [3, 33], [-2, 26]]) { K.ellipse(g, 32 + kx, ky, 1.5, 2.2, "#24160a"); K.ellipse(g, 32 + kx - 0.4, ky - 0.5, 0.8, 1.1, "rgba(255,220,170,.18)"); }
    const vc = K.mix(col, "#ffffff", 0.35);
    for (const k of [-2.2, 1.8]) { g.beginPath(); g.moveTo(32 + k, 50); g.bezierCurveTo(32 + k * 1.6, 40, 32 - k * 0.6, 30, 32 + k * 0.5, 20); g.strokeStyle = K.alpha(vc, 0.85); g.lineWidth = 1.3; g.stroke(); }
    g.beginPath(); for (let k = 0; k <= 14; k++) { const y = 50 - k * 30 / 14, x = 32 + Math.sin(k * 0.85) * 6.5; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.strokeStyle = "#16200c"; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = "#4e6a2c"; g.lineWidth = 1; g.stroke();
    for (let k = 1; k <= 13; k += 2) { const y = 50 - k * 30 / 14, a = k * 0.85, x = 32 + Math.sin(a) * 6.5; thorn(g, x, y, Math.cos(a) > 0 ? -0.5 : Math.PI + 0.5, 2.8, "#d4c48e"); }
    // a short bough with the owner's cloth hanging from it
    K.limb(g, 28, 34, 13, 29, 3, 1.4, -1.5, { scale: 0.4 });
    K.banner(g, 8, 29, 7, 19, col, "leaf"); K.banner(g, 41, 38, 5.6, 14, col, "leaf");
    // front leaves of the rosette
    blade(g, 30, 51, 6, 56, 16, 58, 3.4, "#2e5420", "#6a9a3c", 7);
    blade(g, 34, 51, 58, 55, 48, 59, 3.4, "#284a1c", "#5a8a34", 8);
    blade(g, 32, 52, 28, 62, 26, 58, 2.6, "#3a6426", "#7aa848", 9);
    // spent thorns on the ground, a seedling spitter, toadstools
    const R = K.rnd(19);
    for (let i = 0; i < 5; i++) { const x = 8 + R() * 48, y = 57 + R() * 5; K.line(g, x, y, x + (R() - 0.5) * 6, y + (R() - 0.5) * 1.6, "#d8cc9a", 0.9); }
    // sap nodes swelling on the stalk (they glow in anim), and a budding pod on a side shoot
    for (const [nx, ny] of TS.nodes) { K.glow(g, nx, ny, 5, col, 0.6); K.ellipse(g, nx, ny, 2.1, 2.8, K.mix(col, "#ffffff", 0.25), K.shade(col, -0.6), 0.5); K.circle(g, nx - 0.5, ny - 0.8, 0.5, "rgba(255,255,255,.7)"); }
    K.limb(g, 35, 36, 47, 27, 2.6, 1.4, -2, { scale: 0.4 });
    scales(g, () => { g.beginPath(); g.ellipse(48, 25, 4, 4.4, 0.3, 0, TAU); }, 43, 20, 53, 30, ["#121a08", "#263614", "#3e5424", "#5e7c34", "#8aa650"], { shape: "plate", size: 1.8, seed: 29, rot: 0.2, detail: { mat: "mottle", scale: 0.25, a: 0.55 } });
    for (let i = 0; i < 4; i++) thorn(g, 46 + i * 1.6, 21.4 + Math.abs(i - 1.5) * 0.6, -Math.PI / 2 + (i - 1.5) * 0.4, 1.8, "#e6dcae");
    K.line(g, 52, 50, 52, 44, "#3a5a24", 0.9); K.circle(g, 52, 43, 2, "#5a7a34", OUT, 0.5); K.circle(g, 51.4, 42.4, 0.8, "rgba(255,255,220,.35)");
    K.mushroom(g, 10, 52, 2.2, 2.8, col, K.alpha(col, 0.7)); K.mushroom(g, 14, 55, 1.5, 2, K.shade(col, 0.3));
    g.restore();
  }
  function spitterHead(g, col) {
    const [cx, cy] = TS.head, vc = K.mix(col, "#ffffff", 0.3);
    // back sepals (alternate ones dyed in the owner's colour), the pod, front sepals
    const sepal = (i) => { const a = i / 8 * TAU + 0.2, x = cx + Math.cos(a) * 10, y = cy + 7 + Math.sin(a) * 3.6; g.save(); g.translate(x, y); g.rotate(a); const gg = g.createLinearGradient(-6, 0, 6, 0); gg.addColorStop(0, i % 2 ? K.shade(col, 0.1) : "#5a8a34"); gg.addColorStop(1, i % 2 ? K.shade(col, -0.45) : "#24401a"); g.beginPath(); g.moveTo(-3, 0); g.quadraticCurveTo(2, -3.2, 7, 0); g.quadraticCurveTo(2, 3.2, -3, 0); g.fillStyle = gg; g.fill(); g.strokeStyle = "rgba(10,14,4,.8)"; g.lineWidth = 0.5; g.stroke(); g.restore(); };
    for (let i = 0; i < 8; i++) if (Math.sin(i / 8 * TAU + 0.2) < 0) sepal(i);
    const pod = () => { g.beginPath(); g.moveTo(cx - 12.5, cy + 2); g.bezierCurveTo(cx - 14, cy - 9, cx - 6, cy - 13, cx, cy - 13); g.bezierCurveTo(cx + 6, cy - 13, cx + 14, cy - 9, cx + 12.5, cy + 2); g.bezierCurveTo(cx + 10, cy + 9, cx - 10, cy + 9, cx - 12.5, cy + 2); g.closePath(); };
    scales(g, pod, cx - 14, cy - 14, cx + 14, cy + 9, ["#121a08", "#263614", "#3e5424", "#5e7c34", "#8aa650", "#b4c878"], { shape: "plate", size: 3, seed: 23, tip: K.alpha(vc, 0.9), rot: 0.2, detail: [{ mat: "mottle", scale: 0.3, a: 0.9 }, { mat: "grain", scale: 0.25, a: 0.45 }] });
    // glowing seams of the owner's colour between the plates
    g.save(); pod(); g.clip();
    for (const k of [-5, 5]) { g.beginPath(); g.moveTo(cx + k * 1.5, cy + 8); g.quadraticCurveTo(cx + k * 1.35, cy - 3, cx + k * 0.5, cy - 13); g.strokeStyle = K.alpha(col, 0.3); g.lineWidth = 1.2; g.stroke(); g.strokeStyle = K.alpha(vc, 0.55); g.lineWidth = 0.4; g.stroke(); }
    g.restore();
    // a crown of thorns on top
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, x = cx + u * 9, y = cy - 12 + Math.abs(u) * u * 0 + u * u * 3.4; thorn(g, x, y, -Math.PI / 2 + u * 0.8, 4 - Math.abs(u) * 1.4, "#e6dcae"); }
    for (let i = 0; i < 8; i++) if (Math.sin(i / 8 * TAU + 0.2) >= 0) sepal(i);
    // stubby spines round its belly
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.1 + i * 0.1), x = cx + Math.cos(a) * 12, y = cy + 2 + Math.sin(a) * 5; thorn(g, x, y, a, 2.4, "#d8cc98"); }
  }
  function spitterAnim(g, col, s, t, x) {
    const N = TS.N; g.scale(s / N, s / N);
    const [cx, cy] = TS.head, f = x.face || 0, sa = shotAge(x, t, 0.8), fire = sa < 0.35 ? 1 - sa / 0.35 : 0, vc = K.mix(col, "#ffffff", 0.35);
    // sap veins pulse up the stalk
    TS.nodes.forEach(([nx, ny], i) => addGlow(g, nx, ny, 5, vc, 0.3 + 0.25 * Math.sin(t * 2.2 - i * 1.1)));
    const P = turretP(cx, cy - 1, f), sf = Math.sin(f), L1 = 21 + fire * 1.5;
    const rad = (L) => L < 15 ? 3.9 - (L - 8) * 0.1 : 3.2 + ((L - 15) / 6) ** 2 * (2.6 + fire * 0.8);
    const ring = (L, r) => { const pts = []; for (let i = 0; i < 16; i++) { const q = i / 16 * TAU; pts.push(P(L, Math.cos(q) * r, Math.sin(q) * r)); } return pts; };
    const muzzle = () => {
      // a gourd-necked gullet flaring into a thorn-toothed mouth: the neck as a shaded tube, the mouth a ring in
      // turret space so it foreshortens as it swings
      const Ls = []; for (let L = 8; L <= L1 - 1 + 0.01; L += 0.8) Ls.push(Math.min(L, L1 - 1));
      const a0 = P(0, 0, 0), a1 = P(1, 0, 0); let nx = -(a1[1] - a0[1]), ny = a1[0] - a0[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; if (ny > 0) { nx = -nx; ny = -ny; }
      const pass = (wk, c, ok) => { for (let i = 0; i < Ls.length - 1; i++) { const r = rad(Ls[i]), p0 = P(Ls[i], 0, 0), p1 = P(Ls[i + 1], 0, 0); K.line(g, p0[0] + nx * r * ok, p0[1] + ny * r * ok, p1[0] + nx * r * ok, p1[1] + ny * r * ok, c, Math.max(0.5, r * 2 * wk + (wk > 1 ? 0 : 0))); } };
      const rimL = L1, r1 = rad(rimL), mouth = (back) => {
        K.poly(g, ring(rimL, r1 + 0.6), OUT);
        const c0 = P(rimL, 0, 0), gr = g.createLinearGradient(c0[0] - r1, c0[1] - r1, c0[0] + r1, c0[1] + r1); gr.addColorStop(0, "#8ab050"); gr.addColorStop(1, "#24360e");
        K.poly(g, ring(rimL, r1), gr);
        if (!back) { K.poly(g, ring(rimL, r1 * 0.72), "#1a0c06"); K.poly(g, ring(rimL - 1.5, r1 * 0.42), "#060302"); const c = P(rimL - 2, 0, 0); K.circle(g, c[0], c[1], 1.2 + fire, K.alpha(vc, 0.55 + 0.45 * fire)); }
        for (let i = 0; i < 9; i++) { const q = i / 9 * TAU, p0 = P(rimL, Math.cos(q) * r1, Math.sin(q) * r1), p1 = P(rimL + 1.2, Math.cos(q) * (r1 + 1.3), Math.sin(q) * (r1 + 1.3)), p2 = P(rimL + 0.6, Math.cos(q + 0.25) * (r1 + 1.9), Math.sin(q + 0.25) * (r1 + 1.9)); K.poly(g, [p0, p1, p2], "#e4d6a4", "rgba(30,20,8,.8)", 0.4); }
      };
      const facing = sf > -0.25;
      if (!facing) mouth(true);
      pass(1, OUT, 0); K.line(g, 0, 0, 0, 0, OUT, 0);
      for (let i = 0; i < Ls.length - 1; i++) { const r = rad(Ls[i]) + 0.7, p0 = P(Ls[i], 0, 0), p1 = P(Ls[i + 1], 0, 0); K.line(g, p0[0], p0[1], p1[0], p1[1], OUT, r * 2); }
      pass(1, "#4e6c2a", 0); pass(0.45, "#2a3c12", -0.45); pass(0.35, "#8ab052", 0.42); pass(0.12, "rgba(230,250,190,.6)", 0.55);
      for (const L of [12, 15.5]) { const r = rad(L), p0 = P(L - 0.4, 0, 0), p1 = P(L + 0.4, 0, 0); K.line(g, p0[0], p0[1], p1[0], p1[1], "#3a2a12", r * 2.1, "butt"); K.poly(g, ring(L + 0.4, r * 1.05), null, "rgba(20,14,4,.6)", 0.4); }
      if (facing) mouth(false);
    };
    if (sf < 0) muzzle();
    const head = sprite("tsh|" + col + "|" + s, s, N, [12, -10, 52, 26], (h) => spitterHead(h, col));
    const sw = 1 + fire * 0.1 + Math.sin(t * 1.6) * 0.012;
    g.save(); g.translate(cx, cy + 6); g.scale(sw, 2 - sw); g.translate(-cx, -cy - 6); blit(g, head); g.restore();
    if (sf >= 0) muzzle();
    if (fire > 0) {                                                      // a spray of thorns and a puff of green spit
      const m = P(L1 + 1, 0, 0), L1b = L1;
      addGlow(g, m[0], m[1], 9, "#b8f080", 0.7 * fire);
      for (let k = 0; k < 4; k++) { const d = L1 + 4 + (1 - fire) * 26 + k * 4, a = (k - 1.5) * 0.12, p1 = P(d, Math.sin(a) * d, 0), p2 = P(d + 4, Math.sin(a) * (d + 4), 0); K.line(g, p1[0], p1[1], p2[0], p2[1], "#efe4b8", 1.3); }
      for (let k = 0; k < 3; k++) { const p = P(L1 + 3 + k * 2, (k - 1) * 2, 1), r = (1 - fire) * 3 + 1.4; K.circle(g, p[0], p[1], r, `rgba(170,220,110,${0.5 * fire})`); }
    }
  }
  K.def("thornspitter", { body: spitterBody, anim: spitterAnim });

  // ============================================ Quillspire (watcher, 2x2) ============================================
  // A barbed living spire: a tall bulb-footed cone of overlapping bark scales, each tipped with a spine, spiral seams
  // glowing in the owner's colour, clawed roots gripping the earth. Amber slit eyes open between the scales and scan
  // for the hidden (it is a detector); its crown is a quiver of long barbed quills cocked at the sky, leaning toward
  // its quarry. Those it has just loosed regrow from stubs before the next volley.
  const QS = { N: 64, crown: [32, -2], eyes: [[32, 31, 3.4, 1.6], [25.5, 42, 2, 1], [38.5, 40, 2.2, 1.1], [29, 20, 1.5, 0.8], [36, 50, 1.6, 0.8]] };
  const HWT = [[60, 12], [52, 15.4], [44, 16.2], [36, 14.4], [28, 11], [18, 7], [8, 3.8], [-3, 1.2]];
  const spireHW = (y) => { for (let i = 1; i < HWT.length; i++) if (y >= HWT[i][0]) { const [y0, w0] = HWT[i - 1], [y1, w1] = HWT[i]; return w1 + (w0 - w1) * (y - y1) / (y0 - y1); } return 1.2; };
  function spirePath(g) {
    g.beginPath(); g.moveTo(20, 56);
    g.bezierCurveTo(12, 50, 13, 38, 21, 28); g.bezierCurveTo(25, 19, 29, 7, 30.9, -3);
    g.lineTo(33.1, -3); g.bezierCurveTo(35, 7, 39, 19, 43, 28); g.bezierCurveTo(51, 38, 52, 50, 44, 56);
    g.ellipse(32, 56, 12, 3.6, 0, 0, Math.PI); g.closePath();
  }
  function spireBody(g, col, s) {
    const N = QS.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // the spire's long shadow
    g.fillStyle = "rgba(6,10,4,.3)"; g.beginPath(); g.moveTo(22, 58); g.lineTo(58, 50); g.lineTo(64, 46); g.lineTo(60, 54); g.lineTo(44, 60); g.closePath(); g.fill();
    K.ellipse(g, 34, 57, 16, 4.6, "rgba(0,0,0,.3)");
    // back roots
    for (const [x1, y1, b] of [[8, 52, 3], [56, 51, -3]]) K.limb(g, 32 + (x1 < 32 ? -9 : 9), 50, x1, y1, 5, 1.4, b, { scale: 0.45 });
    // the body of bark scales
    scales(g, () => spirePath(g), 12, -4, 52, 60, ["#16120a", "#2e2614", "#4a3e22", "#6e5e34", "#988254", "#c0aa76"], { shape: "plate", size: 4, seed: 31, rot: 0.12, tip: K.mix(col, "#fff0c0", 0.12), rowK: 0.66, edge: "rgba(14,8,2,.8)", base: 1.1, shadeOver: false,
      detail: [{ mat: "fibre", scale: 0.35, a: 1 }, { mat: "fibre", scale: 0.5, a: 0.7 }, { mat: "grain", scale: 0.3, a: 0.5 }],
      light: (x, y, lk) => lk + (32 - x) / spireHW(y) * 0.22 + 0.1 });
    // light across the cone: lit left, shadowed right, darker at the foot
    g.save(); spirePath(g); g.clip();
    const sh = g.createLinearGradient(14, 0, 50, 0); sh.addColorStop(0, "rgba(255,236,200,.16)"); sh.addColorStop(0.4, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.38)"); g.fillStyle = sh; g.fillRect(12, -6, 40, 68);
    const sv = g.createLinearGradient(0, 40, 0, 60); sv.addColorStop(0, "rgba(0,0,0,0)"); sv.addColorStop(1, "rgba(0,0,0,.35)"); g.fillStyle = sv; g.fillRect(12, 40, 40, 22);
    g.restore();
    // eye sockets: almond slits in the bark
    for (const [ex, ey, rx, ry] of QS.eyes) { K.ellipse(g, ex, ey, rx + 1, ry + 0.9, "#1a1008"); g.beginPath(); g.ellipse(ex, ey, rx + 1.2, ry + 1.1, 0, Math.PI * 1.1, Math.PI * 1.9); g.strokeStyle = "rgba(255,236,190,.35)"; g.lineWidth = 0.5; g.stroke(); }
    // short spines poking toward the viewer from the face
    const R = K.rnd(41);
    for (let i = 0; i < 12; i++) { const y = 12 + R() * 42, hw = spireHW(y) * 0.7, x = 32 + (R() - 0.5) * 2 * hw; if (QS.eyes.some(([ex, ey, rx]) => Math.hypot(ex - x, ey - y) < rx + 2.5)) continue; quill(g, x, y, x + (x - 32) * 0.25, y + 3.2, 0.7, "#e6dcb6"); }
    // the crown socket
    K.ellipse(g, 32, -2, 5, 1.9, "#140e06", OUT, 0.8);
    // quills bristling from both flanks, cocked outward and up
    for (let i = 0; i < 8; i++) {
      const y = 50 - i * 6.6, hw = spireHW(y), L = 8 + Math.sin(i * 0.7) * 2 + (i < 3 ? 2 : 0);
      for (const sd of [-1, 1]) { const a = -Math.PI / 2 + sd * (1.2 - i * 0.08) + (i % 2) * 0.1 * sd; quill(g, 32 + sd * (hw - 1.5), y, 32 + sd * (hw - 1.5) + Math.cos(a) * L, y + Math.sin(a) * L, 1); }
    }
    // front roots, moss and the owner's banner on a stake
    for (const [x1, y1, b] of [[12, 60, 2], [52, 61, -2], [26, 63, 1], [40, 63, -1]]) K.limb(g, 32 + (x1 < 32 ? -6 : 6), 54, x1, y1, 4.4, 1.2, b, { scale: 0.45 });
    g.fillStyle = K.pat(g, "moss", 0.5); for (const [mx, my] of [[24, 57], [33, 59], [41, 57]]) { g.beginPath(); g.ellipse(mx, my, 4, 1.6, 0, 0, TAU); g.fill(); }
    K.line(g, 7, 62, 7, 34, "#3a2614", 1.4); K.banner(g, 3.6, 35, 7.6, 22, col, "leaf");
    K.line(g, 57, 62, 57, 36, "#3a2614", 1.4); K.banner(g, 53.4, 37, 7.2, 20, col, "leaf");
    K.mushroom(g, 46, 58, 2, 2.6, col, K.alpha(col, 0.7)); K.mushroom(g, 49, 59.5, 1.4, 1.8, K.shade(col, 0.3));
    for (let i = 0; i < 5; i++) { const x = 46 + R() * 14, y = 58 + R() * 4; K.line(g, x, y, x + 4, y - 0.6, "#d8cca0", 0.7); }
    g.restore();
  }
  function spireAnim(g, col, s, t, x) {
    const N = QS.N; g.scale(s / N, s / N);
    const f = x.face || 0, cd = 0.8, sa = shotAge(x, t, cd), fire = sa < 0.18 ? 1 - sa / 0.18 : 0, regrow = Math.min(1, sa / (cd * 0.8));
    const ic = K.mix(col, "#ffb840", 0.4), seam = K.mix(col, "#ffffff", 0.2);
    // the seams breathe light
    for (let k = 0; k < 4; k++) { const y = 54 - ((t * 7 + k * 13) % 52), xx = 32 + Math.sin(y * 0.3 + k * 2.1) * spireHW(y) * 0.7; addGlow(g, xx, y, 6, seam, 0.55 * Math.sin(((t * 7 + k * 13) % 52) / 52 * Math.PI)); }
    // eyes: irises glowing, slit pupils scanning, blinking out of step
    QS.eyes.forEach(([ex, ey, rx, ry], i) => {
      if ((t * 0.23 + i * 0.37) % 1 < 0.05) { K.line(g, ex - rx, ey, ex + rx, ey, "#3a2210", 0.8); return; }
      const gg = g.createRadialGradient(ex, ey, 0, ex, ey, rx); gg.addColorStop(0, "#fff4c0"); gg.addColorStop(0.5, ic); gg.addColorStop(1, K.shade(ic, -0.4));
      K.ellipse(g, ex, ey, rx, ry, gg);
      const px = ex + Math.sin(t * 0.8 + i * 1.3) * rx * 0.5;
      K.ellipse(g, px, ey, Math.max(0.35, rx * 0.16), ry * 0.85, "#0a0604");
      if (i === 0) { K.circle(g, ex - rx * 0.4, ey - ry * 0.35, 0.5, "rgba(255,255,255,.85)"); addGlow(g, ex, ey, rx * 2.5, ic, 0.3); }
    });
    // the quiver: quills fanned skyward, leaning toward the quarry; the loosed ones regrowing
    const lean = Math.cos(f) * 0.24, fore = Math.sin(f), [qx, qy] = QS.crown;
    addGlow(g, qx, qy, 8, seam, 0.3 + 0.15 * Math.sin(t * 2.2));
    const q = (i) => {
      const u = (i - 4) / 4, a = -Math.PI / 2 + u * 0.62 + lean + Math.sin(i * 2.3) * 0.05, loosed = i >= 3 && i <= 5;
      const L = (13 + (1 - Math.abs(u)) * 6 + (i % 2) * 2 - Math.max(0, fore) * 3) * (loosed ? 0.12 + 0.88 * regrow : 1);
      const x0 = qx + u * 4, y0 = qy + Math.abs(u) * 1;
      quill(g, x0, y0, x0 + Math.cos(a) * L, y0 + Math.sin(a) * L, 1.2, i % 2 ? "#e6dab2" : "#cfc296");
      K.circle(g, x0, y0, 1, K.alpha(seam, 0.8));
    };
    for (let i = 0; i < 9; i += 2) q(i);
    for (let i = 1; i < 9; i += 2) q(i);
    if (fire > 0) {
      addGlow(g, qx + lean * 16, qy - 14, 11, "#eef0c0", 0.6 * fire);
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + lean + (k - 1) * 0.12, d = 22 + (1 - fire) * 26; K.line(g, qx + Math.cos(a) * d, qy + Math.sin(a) * d, qx + Math.cos(a) * (d + 7), qy + Math.sin(a) * (d + 7), "#f4ead0", 1.3); }
    }
  }
  K.def("watcher", { body: spireBody, anim: spireAnim });

  // ============================================ Heartwood Shrine (3x3) ============================================
  // An ancient oak split open at the heart: the bole parts in a tall vesica whose lips have rolled into thick bark, and
  // inside the heartwood glows amber, its rings alive with light round an altar where a heart-seed floats. The crown
  // is old gold, stag-headed with bare silver limbs; prayer ribbons in the owner's colour hang from the low boughs,
  // moss-cairn lanterns stand at the path, and runes are cut round the opening. Researching: the runes kindle one
  // after another up the heartwood, light leaks through the bark and motes rise from the seed.
  const SH = { N: 96, seed: [48, 61], lanterns: [[13, 86], [83, 86]] };
  const GOLD = ["#3e2a0e", "#7a4c14", "#b8801e", "#e0aa38", "#f6d470", "#fff0b0"];
  function hollowPath(g) { g.beginPath(); g.moveTo(37, 84); g.bezierCurveTo(33, 66, 40, 48, 48, 37); g.bezierCurveTo(56, 48, 63, 66, 59, 84); g.quadraticCurveTo(48, 86.5, 37, 84); g.closePath(); }
  const SHRUNES = (() => { const r = []; for (let i = 0; i < 8; i++) { const u = i / 7, y = 80 - u * 38, sd = i % 2 ? -1 : 1, hw = 11.5 * Math.sin(Math.PI * (0.18 + u * 0.72)) + 1; r.push([48 + sd * (hw + 4.5), y]); } return r; })();
  function cairnLantern(g, x, y) {
    rock(g, x, y, 5, 2.6, "#8a8a78", 71); rock(g, x + 0.3, y - 4.4, 3.8, 2.2, "#8e8c7a", 72, { moss: false });
    K.rrect(g, x - 2.6, y - 11, 5.2, 4.4, 1, "#1e1408", OUT, 0.6);
    K.crystal(g, x, y - 6.8, 3.6, 2.2, "#ffe6a0");
    rock(g, x - 0.2, y - 10.6, 4.4, 1.8, "#9a9886", 73);
  }
  function shrineBody(g, col, s) {
    const N = SH.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // shadows: crown and bole
    K.ellipse(g, 70, 82, 28, 9, "rgba(6,10,4,.3)"); K.castBox(g, 30, 60, 36, 84, 30, 0.2);
    // a path of mossy flagstones up to the opening
    for (const [x, y, rx, ry] of [[48, 93, 6, 2.2], [41, 90.4, 4, 1.6], [55, 90.6, 4.4, 1.6], [48, 88.6, 5, 1.6]]) { K.ellipse(g, x + 0.5, y + 0.6, rx, ry, "rgba(0,0,0,.3)"); K.ellipse(g, x, y, rx, ry, "#a49c88"); K.ellipse(g, x - rx * 0.25, y - ry * 0.3, rx * 0.6, ry * 0.4, "rgba(255,246,220,.25)");
      g.save(); K.ellipse(g, x, y, rx, ry); g.clip(); K.detail(g, x - rx, y - ry, rx * 2, ry * 2, "grain", { scale: 0.35, a: 0.9, ox: x * 3 }); g.globalAlpha = 0.5; g.fillStyle = K.pat(g, "lichen", 0.35, x * 5, y); g.fillRect(x - rx, y - ry, rx * 2, ry * 2); g.globalAlpha = 1; g.restore();
      K.ellipse(g, x, y, rx, ry, null, OUT, 0.5); }
    // great roots spreading over the plot
    for (const [x0, y0, x1, y1, w, b] of [[34, 82, 6, 92, 11, -6], [62, 82, 90, 92, 11, 6], [30, 76, 4, 70, 8, -4], [66, 76, 92, 68, 8, 4], [40, 85, 26, 95, 6, -2], [56, 85, 70, 95, 6, 2]]) K.limb(g, x0, y0, x1, y1, w, 1.5, b, { scale: 0.55 });
    for (let i = 0; i < 14; i++) { const x = 8 + K.hash(i, 3, 6) * 80, y = 70 + K.hash(i, 4, 6) * 22; K.ellipse(g, x, y, 2.2, 0.9, "rgba(110,150,60,.55)"); }
    // ---- the bole ----
    K.trunk(g, 48, 86, 38, 70, { top: 26, scale: 0.75 });
    for (const [x, y, r] of [[30, 56, 2.6], [66, 46, 2.2], [64, 70, 2.6], [34, 30, 2]]) { K.ellipse(g, x, y, r, r * 1.3, "rgba(30,20,10,.45)"); K.ellipse(g, x - 0.5, y - 0.6, r * 0.6, r * 0.8, "rgba(255,220,170,.12)"); }
    // moss creeping up the lit side
    g.save(); g.beginPath(); g.moveTo(18, 86); g.bezierCurveTo(30, 84, 29, 60, 35, 16); g.lineTo(40, 16); g.lineTo(36, 86); g.closePath(); g.clip(); g.fillStyle = K.pat(g, "moss", 0.6); g.globalAlpha = 0.28; g.fillRect(16, 16, 24, 70); g.globalAlpha = 1; g.restore();
    // ---- the heart: the opening and the glowing heartwood within ----
    hollowPath(g); g.save(); g.clip();
    let gr = g.createRadialGradient(48, 66, 1, 48, 64, 28); gr.addColorStop(0, "#fff0b0"); gr.addColorStop(0.35, "#f2b04a"); gr.addColorStop(0.75, "#a85a1c"); gr.addColorStop(1, "#4a2008"); g.fillStyle = gr; g.fillRect(30, 34, 36, 54);
    for (let r = 3; r < 30; r += 2.4) { g.beginPath(); g.ellipse(48, 68, r, r * 1.25, 0, 0, TAU); g.strokeStyle = `rgba(110,50,14,${0.18 + (r % 4.8 < 2.4 ? 0.12 : 0)})`; g.lineWidth = 0.7; g.stroke(); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI - Math.PI; K.line(g, 48, 68, 48 + Math.cos(a) * 30, 68 + Math.sin(a) * 36, "rgba(110,50,14,.12)", 0.6); }
    K.detail(g, 30, 34, 36, 54, "fibre", { scale: 0.5, a: 0.9 });
    gr = g.createLinearGradient(0, 37, 0, 58); gr.addColorStop(0, "rgba(30,12,2,.75)"); gr.addColorStop(1, "rgba(30,12,2,0)"); g.fillStyle = gr; g.fillRect(30, 34, 36, 26);
    gr = g.createLinearGradient(34, 0, 62, 0); gr.addColorStop(0, "rgba(30,12,2,.45)"); gr.addColorStop(0.2, "rgba(0,0,0,0)"); gr.addColorStop(0.8, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(30,12,2,.6)"); g.fillStyle = gr; g.fillRect(30, 34, 36, 54);
    // the altar: a living-root plinth cradling a stone bowl
    K.rrect(g, 41, 76, 14, 7, 2, "#6a4a2a"); g.save(); g.clip(); g.globalAlpha = 0.55; g.fillStyle = K.pat(g, "bark", 0.4, 41, 76); g.fillRect(41, 76, 14, 7); g.globalAlpha = 1; g.restore();
    K.rrect(g, 41, 76, 14, 7, 2, null, OUT, 0.6); K.line(g, 42, 77, 54, 77, "rgba(255,220,160,.35)", 0.6);
    K.ellipse(g, 48, 75.6, 7.5, 2.2, "#8a8676"); g.save(); g.clip(); K.detail(g, 40, 73, 16, 5, "grain", { scale: 0.3, a: 0.85 }); g.restore(); K.ellipse(g, 48, 75.6, 7.5, 2.2, null, OUT, 0.6); K.ellipse(g, 48, 75.2, 5.6, 1.4, "#3a2a14");
    for (const dx of [-3, 0, 3]) K.circle(g, 48 + dx, 75 - (dx === 0 ? 0.6 : 0), 0.9, "#a07030");
    g.restore();
    // the rolled bark lips of the opening
    hollowPath(g); g.strokeStyle = "#2a1a0c"; g.lineWidth = 4.4; g.stroke(); g.strokeStyle = "#6a4a2c"; g.lineWidth = 2.6; g.stroke();
    g.globalAlpha = 0.6; g.strokeStyle = K.pat(g, "bark", 0.35, 37, 40); g.stroke(); g.globalAlpha = 1;
    g.beginPath(); g.moveTo(37.6, 82); g.bezierCurveTo(34, 66, 40.4, 49, 47.6, 38.6); g.strokeStyle = "rgba(255,226,180,.45)"; g.lineWidth = 0.8; g.stroke();
    // runes cut round the opening (dim; they kindle in anim)
    SHRUNES.forEach(([x, y], i) => K.rune(g, x, y, 1.8, "rgba(40,24,10,.75)", 60 + i));
    // ---- low boughs with prayer ribbons ----
    for (const [x0, y0, x1, y1, b] of [[32, 42, 4, 36, -3], [64, 40, 92, 32, 3]]) K.limb(g, x0, y0, x1, y1, 6, 2, b, { scale: 0.5 });
    const R = K.rnd(81);
    for (const [x0, y0, x1, y1] of [[8, 37, 28, 41], [68, 39, 88, 33]]) for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + 1, L = 10 + R() * 7, c = i % 4 ? col : K.mix(col, "#ffffff", 0.45);
      g.beginPath(); g.moveTo(x - 1.4, y); g.lineTo(x + 1.4, y); g.lineTo(x + 1.6 + (R() - 0.5), y + L); g.lineTo(x - 0.4, y + L - 2); g.closePath(); g.fillStyle = c; g.fill(); g.strokeStyle = "rgba(20,10,4,.6)"; g.lineWidth = 0.4; g.stroke();
    }
    // ---- the crown: old gold, with bare stag-headed limbs ----
    for (const [x0, y0, x1, y1, w0, b] of [[40, 18, 14, -4, 7, -4], [56, 18, 82, -6, 7, 4], [46, 16, 40, -20, 6, -2]]) K.limb(g, x0, y0, x1, y1, w0, 2.2, b, { scale: 0.55 });
    for (const [x, y, rx, ry, sd] of [[30, -14, 14, 9, 1], [66, -18, 15, 9, 2], [48, -24, 13, 8, 3], [14, -2, 13, 9, 4], [82, -6, 14, 9, 5], [36, 0, 15, 9, 6], [62, -2, 15, 9, 7], [6, 14, 9, 7, 8], [90, 10, 9, 7, 9], [24, 14, 13, 7, 10], [72, 13, 13, 7, 11], [48, 8, 16, 8, 12]]) {
      K.foliage(g, x, y, rx, ry, { seed: sd * 71, pal: GOLD, leaf: 1.9, blossom: sd % 3 ? null : K.alpha(K.mix(col, "#fff4d2", 0.2), 0.97) });
    }
    // stag-headed limbs: bare, silvered by age, forking above the crown
    const stag = (x0, y0, a, L, w, d) => { if (d > 3 || L < 2.5) return; const x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L; K.line(g, x0, y0, x1, y1, "#2a2420", w + 0.9); K.line(g, x0, y0, x1, y1, "#8e8678", w); K.line(g, x0 - 0.3, y0, x1 - 0.3, y1, "rgba(255,250,235,.4)", w * 0.35); stag(x1, y1, a - 0.45, L * 0.66, w * 0.66, d + 1); stag(x1, y1, a + 0.4, L * 0.6, w * 0.66, d + 1); };
    stag(30, -18, -2.0, 9, 1.7, 0); stag(68, -22, -1.1, 9, 1.7, 0); stag(50, -28, -1.65, 8, 1.5, 0);
    // mistletoe-gold berries and hanging moss
    for (let i = 0; i < 12; i++) { const x = 8 + R() * 80, y = 10 + R() * 10 + Math.abs(x - 48) * 0.05; K.vine(g, x, y, 5 + R() * 6, (R() - 0.5) * 3, "#6a7a3a"); }
    // ---- front: cairn lanterns, ferns, toadstools ----
    for (const [x, y] of SH.lanterns) cairnLantern(g, x, y);
    fern(g, 24, 92, 8, -2.4); fern(g, 72, 92, 8, -0.7); fern(g, 6, 78, 7, -1.9);
    K.mushroom(g, 30, 88, 2.2, 2.8, col, K.alpha(col, 0.7)); K.mushroom(g, 34, 90, 1.5, 2, K.shade(col, 0.3)); K.mushroom(g, 66, 89, 2.2, 2.8, col, K.alpha(col, 0.7));
    for (const bx of [28.5, 61]) K.banner(g, bx, 50, 7.5, 24, col, "leaf");
    g.restore();
  }
  function shrineAnim(g, col, s, t, x) {
    const N = SH.N; g.scale(s / N, s / N);
    const work = (x.fl || 0) & 64, pulse = 0.6 + 0.4 * Math.sin(t * 1.5), [sx, sy] = SH.seed, bob = Math.sin(t * 1.2) * 1.2;
    addGlow(g, 48, 66, 20 + pulse * 2, "#ffc860", work ? 0.5 : 0.32); addGlow(g, 48, 80, 34, col, 0.22);
    // the heart-seed floating over the altar: a faceted amber acorn wrapped in a thread of the owner's colour
    addGlow(g, sx, sy + bob, 8, "#fff0a0", 0.5 + 0.2 * pulse);
    const sg = g.createRadialGradient(sx - 1, sy + bob - 1.5, 0, sx, sy + bob, 4.5); sg.addColorStop(0, "#fffbe0"); sg.addColorStop(0.5, "#ffc850"); sg.addColorStop(1, "#b86a18");
    g.beginPath(); g.moveTo(sx, sy + bob + 4.6); g.bezierCurveTo(sx - 4, sy + bob + 2, sx - 3.6, sy + bob - 2.6, sx, sy + bob - 2.8); g.bezierCurveTo(sx + 3.6, sy + bob - 2.6, sx + 4, sy + bob + 2, sx, sy + bob + 4.6); g.fillStyle = sg; g.fill(); g.strokeStyle = "rgba(90,40,8,.8)"; g.lineWidth = 0.5; g.stroke();
    K.ellipse(g, sx, sy + bob - 2.8, 3.4, 1.5, "#6a4220", OUT, 0.4);
    g.beginPath(); g.ellipse(sx, sy + bob + 0.6, 3.9, 1.3, 0.2, 0, TAU); g.strokeStyle = K.alpha(col, 0.9); g.lineWidth = 0.7; g.stroke();
    // lanterns
    for (const [lx, ly] of SH.lanterns) addGlow(g, lx, ly - 8.6, 7 + Math.sin(t * 2.3 + lx) * 0.8, "#ffd070", 0.5);
    // gold leaves drifting down from the crown
    for (let i = 0; i < 5; i++) {
      const life = (t * 0.09 + i / 5) % 1, lx = 10 + ((i * 41) % 76) + Math.sin(life * 7 + i) * 5, ly = 6 + life * 86, a = Math.sin(life * 9 + i) * 1.2;
      g.save(); g.translate(lx, ly); g.rotate(a); g.globalAlpha = Math.min(1, (1 - life) * 4, life * 8); K.ellipse(g, 0, 0, 1.8, 0.9, i % 2 ? "#e8b040" : "#c8782a"); g.restore();
    }
    // runes: a slow glow idling; kindling one after another up the heartwood while researching
    SHRUNES.forEach(([rx, ry], i) => {
      const u = i / 7, on = work ? (t * 0.9 - u) % 1.4 : -1, k = on > 0 && on < 1 ? 0.45 + 0.55 * Math.sin(on * Math.PI) : (work ? 0.3 : 0.22 + 0.12 * Math.sin(t + i));
      addGlow(g, rx, ry, 6, K.mix("#c8ffb0", col, 0.7), 0.6 * k); K.rune(g, rx, ry, 1.9, K.alpha(K.mix("#d2ffbe", col, 0.55), k), 60 + i);
    });
    if (work) {
      // green-gold light leaking through cracks in the bark, motes rising from the seed
      for (const [x0, y0, x1, y1] of [[30, 70, 33, 50], [66, 72, 62, 48], [38, 34, 42, 22], [58, 32, 55, 22]]) K.line(g, x0, y0, x1, y1, `rgba(210,255,170,${0.4 + 0.3 * Math.sin(t * 3 + x0)})`, 1);
      for (let i = 0; i < 8; i++) { const life = (t * 0.4 + i / 8) % 1, a = i * 2.4 + t, mx = sx + Math.cos(a) * (4 + life * 10), my = sy - life * 34; mote(g, mx, my, 1.4, i % 2 ? "#fff0a0" : "#c8ffb0", Math.sin(life * Math.PI)); }
    }
  }
  K.def("shrine", { body: shrineBody, anim: shrineAnim });

  // ============================================ Nightshade Bower (3x3) ============================================
  // A hollow of nightshade grown into a tall pointed dome of violet-black leaves over bent black-thorn ribs, all of it
  // lying in its own dusk: violet mist pools on the ground, belladonna bells and nightshade stars climb the ribs,
  // pale moonflowers glow, a silver crescent crowns it, and the doorway is moonless shadow behind a veil in the
  // owner's colour with eyes glinting inside. Witch-light lanterns of violet fire hang from thorn posts. Working: the
  // veil is drawn aside and a shadow-figure gathers in the doorway among swirling motes (researching: runes circle
  // the crescent).
  const NB = { N: 96, flowers: [[30, 46, 2.6], [64, 40, 2.4], [24, 66, 2.2], [72, 62, 2.6], [40, 24, 2], [57, 22, 2.1], [34, 76, 1.8], [62, 78, 2]], lamps: [[10, 70], [86, 70]], door: [48, 86, 11, 34] };
  const DUSK = ["#08040e", "#160c26", "#26163c", "#3a2656", "#56407a", "#7c64a0"];
  function bowerPath(g) { g.beginPath(); g.moveTo(15, 86); g.bezierCurveTo(9, 54, 30, 26, 48, 8); g.bezierCurveTo(66, 26, 87, 54, 81, 86); g.ellipse(48, 86, 33, 5.5, 0, 0, Math.PI); g.closePath(); }
  function doorPath(g) { const [cx, y, hw, h] = NB.door; g.beginPath(); g.moveTo(cx - hw, y); g.lineTo(cx - hw, y - h * 0.5); g.quadraticCurveTo(cx - hw, y - h * 0.86, cx, y - h); g.quadraticCurveTo(cx + hw, y - h * 0.86, cx + hw, y - h * 0.5); g.lineTo(cx + hw, y); g.closePath(); }
  function bowerBody(g, col, s, v) {
    const N = NB.N, work = v === "w"; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // the plot lies in its own dusk
    let gr = g.createRadialGradient(48, 64, 8, 48, 60, 60); gr.addColorStop(0, "rgba(24,8,44,.55)"); gr.addColorStop(1, "rgba(24,8,44,.15)"); g.fillStyle = gr; g.fillRect(0, 0, N, N);
    // back trees: crooked black trunks with dusky crowns
    for (const [tx, ty, r, sd] of [[13, 6, 15, 1], [84, 2, 16, 2]]) {
      K.limb(g, tx + (tx < 48 ? 4 : -4), 60, tx, ty + 6, 7, 3, tx < 48 ? 5 : -5, { tint: "rgba(20,10,30,.6)", scale: 0.5 });
      K.foliage(g, tx, ty, r, r * 0.7, { seed: sd * 53, pal: ["#0a0614", "#1a1030", "#2e2050", "#4a3a74", "#6e5c98"], leaf: 2.2, blossom: "rgba(230,220,255,.85)" });
    }
    // shadow of the dome
    K.ellipse(g, 60, 88, 38, 8, "rgba(0,0,0,.4)");
    // ---- the dome of dusky leaves ----
    scales(g, () => bowerPath(g), 12, 6, 84, 92, DUSK, { size: 3, seed: 61, rot: 0.6, tilt: (x) => (x - 48) * 0.012, edge: "rgba(0,0,0,.45)", detail: [{ mat: "mottle", scale: 0.35, a: 1 }, { mat: "grain", scale: 0.3, a: 0.45 }],
      light: (x, y, lk) => lk + 0.08 });
    // bent black-thorn ribs meeting at the crown, armed with thorns
    for (const k of [-0.78, -0.42, 0.42, 0.78]) {
      g.beginPath(); g.moveTo(48 + k * 36, 88); g.quadraticCurveTo(48 + k * 40, 20, 48, 9);
      g.strokeStyle = "#06040a"; g.lineWidth = 3.6; g.stroke(); g.strokeStyle = "#2a2232"; g.lineWidth = 2; g.stroke(); g.strokeStyle = "rgba(170,150,200,.35)"; g.lineWidth = 0.6; g.stroke();
      for (let i = 1; i < 8; i++) { const u = i / 8, x0 = 48 + k * 36, y0 = 88, cx = 48 + k * 40, cy = 20, px = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * cx + u * u * 48, py = (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * cy + u * u * 9; thorn(g, px, py, (i % 2 ? -1 : 1) * 0.9 + (k < 0 ? Math.PI : 0) + (k < 0 ? 0.9 : -0.9), 2.2, "#8a7a9a"); }
    }
    // nightshade climbing the ribs: violet stars with yellow beaks, black berries
    const R = K.rnd(67);
    for (let i = 0; i < 18; i++) { const k = [-0.78, -0.42, 0.42, 0.78][i % 4], u = 0.15 + R() * 0.7, x0 = 48 + k * 36, cx = 48 + k * 40, px = (1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * cx + u * u * 48, py = (1 - u) * (1 - u) * 88 + 2 * u * (1 - u) * 20 + u * u * 9; if (Math.abs(px - 48) < 13 && py > 50) continue; if (i % 3) starFlower(g, px + (R() - 0.5) * 3, py, 1.8, i % 2 ? "#9a6ad0" : "#7a4ab8"); else for (let b = 0; b < 3; b++) K.circle(g, px + b * 1.4 - 1.4, py + 1 + (b % 2), 1, "#120a1a", "rgba(200,180,255,.4)", 0.3); }
    // moonflowers (open wide while it works; they glow in anim)
    for (const [fx, fy, r] of NB.flowers) starFlower(g, fx, fy, r * (work ? 1.25 : 1), K.mix("#efe8ff", col, 0.35), K.mix(col, "#e0c8ff", 0.2));
    // ---- the doorway: moonless shadow ----
    const [dx, dy, dw, dh] = NB.door;
    doorPath(g); g.fillStyle = "#040208"; g.fill();
    g.save(); doorPath(g); g.clip(); gr = g.createRadialGradient(dx, dy - 12, 0, dx, dy - 12, 22); gr.addColorStop(0, work ? "rgba(90,50,150,.6)" : "rgba(40,20,70,.4)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(dx - dw, dy - dh, dw * 2, dh); g.restore();
    doorPath(g); g.strokeStyle = "#06040a"; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = "#3a2e46"; g.lineWidth = 1.6; g.stroke();
    // the veil of the owner's colour: hanging across the door, or drawn aside while it works
    if (!work) {
      g.save(); doorPath(g); g.clip();
      g.beginPath(); g.moveTo(dx - dw - 1, dy - dh - 2); g.lineTo(dx + dw + 1, dy - dh - 2); g.lineTo(dx + dw, dy - 1);
      for (let k = 0; k <= 6; k++) g.lineTo(dx + dw - k * dw / 3, dy - 1 - (k % 2) * 3);
      g.closePath(); g.fillStyle = K.alpha(col, 0.9); g.fill();
      for (let k = -2; k <= 2; k++) K.line(g, dx + k * 4.4, dy - dh + 4, dx + k * 4.4 + 0.6, dy - 3, K.alpha(K.mix(col, "#ffffff", 0.35), 0.5), 0.9);
      K.line(g, dx - dw, dy - dh + 2, dx + dw, dy - dh + 2, K.shade(col, 0.35), 1.4);
      g.restore();
    } else for (const sd of [-1, 1]) {
      g.beginPath(); g.moveTo(dx + sd * (dw - 1), dy - dh * 0.72); g.quadraticCurveTo(dx + sd * (dw - 4), dy - 12, dx + sd * (dw - 0.5), dy); g.lineTo(dx + sd * (dw + 1.6), dy); g.lineTo(dx + sd * (dw + 1), dy - dh * 0.72); g.closePath();
      g.fillStyle = K.alpha(col, 0.85); g.fill(); g.strokeStyle = K.shade(col, -0.6); g.lineWidth = 0.5; g.stroke();
    }
    // belladonna bells drooping over the arch
    for (let i = 0; i < 7; i++) {
      const u = (i + 0.5) / 7, ax = dx - dw - 1 + u * (dw * 2 + 2), ay = dy - dh + 1 + Math.abs(u - 0.5) * 16, L = 4 + K.hash(i, 4, 77) * 5;
      K.line(g, ax, ay, ax + 0.4, ay + L, "#1a2418", 0.6);
      g.beginPath(); g.moveTo(ax - 1.3, ay + L + 2.4); g.quadraticCurveTo(ax - 1.2, ay + L - 0.2, ax + 0.4, ay + L - 0.2); g.quadraticCurveTo(ax + 1.8, ay + L - 0.2, ax + 1.9, ay + L + 2.4); g.closePath(); g.fillStyle = i % 2 ? K.mix("#6a3a96", col, 0.6) : K.mix("#8a58b8", col, 0.75); g.fill(); g.strokeStyle = "rgba(10,4,16,.7)"; g.lineWidth = 0.4; g.stroke();
    }
    // the silver crescent finial and a gem in the owner's colour
    K.line(g, 48, 9, 48, -2, "#1a1422", 1.6); K.line(g, 47.6, 9, 47.6, -2, "rgba(200,190,230,.4)", 0.4);
    crescent(g, 48, -8, 5.6, "#c0c8e0");
    K.glow(g, 48, -1.8, 7, col, 0.8); K.circle(g, 48, -1.8, 2.4, K.mix(col, "#ffffff", 0.15), K.shade(col, -0.6), 0.5);
    // nightshade shrubs either side of the door, a pale step, violet toadstools
    for (const [bx, sd] of [[24, 76], [72, 77]]) {
      K.foliage(g, bx, 84, 8, 5, { seed: sd * 7, pal: ["#0c100e", "#1a2620", "#2a3a30", "#3e5444", "#5a7058"], leaf: 1.8 });
      for (let k = 0; k < 6; k++) K.circle(g, bx - 5 + K.hash(k, sd, 78) * 10, 82 + K.hash(k, sd, 79) * 5, 1.1, k % 2 ? "#2a1640" : "#4a2a6a", "#0a0410", 0.4);
      starFlower(g, bx - 2, 81, 1.6, "#9a6ad0"); starFlower(g, bx + 3, 83, 1.4, "#7a4ab8");
    }
    K.rrect(g, dx - 10, dy - 0.5, 20, 3.6, 1.4, "#7a7488"); g.save(); g.clip(); K.detail(g, dx - 10, dy - 0.5, 20, 3.6, "grain", { scale: 0.3, a: 0.95 }); g.globalAlpha = 0.4; g.fillStyle = K.pat(g, "lichen", 0.3, dx, dy); g.fillRect(dx - 10, dy - 0.5, 20, 3.6); g.globalAlpha = 1; g.restore();
    K.rrect(g, dx - 10, dy - 0.5, 20, 3.6, 1.4, null, OUT, 0.6); K.line(g, dx - 9, dy + 0.4, dx + 9, dy + 0.4, "rgba(230,220,255,.3)", 0.6);
    K.mushroom(g, 16, 90, 2.2, 2.8, col); K.mushroom(g, 20, 92, 1.5, 2, K.shade(col, 0.3)); K.mushroom(g, 80, 91, 2, 2.6, col);
    // witch-light lanterns on black thorn posts
    for (const [lx, ly] of NB.lamps) {
      K.line(g, lx, ly + 18, lx, ly - 4, "#0c0810", 2); g.globalAlpha = 0.4; K.line(g, lx, ly + 18, lx, ly - 4, K.pat(g, "bark", 0.3, lx, ly), 1.6); g.globalAlpha = 1; K.line(g, lx - 0.4, ly + 18, lx - 0.4, ly - 4, "rgba(170,150,200,.3)", 0.5);
      K.line(g, lx, ly - 3, lx + (lx < 48 ? 4 : -4), ly - 5, "#0c0810", 1.2);
      const hx = lx + (lx < 48 ? 4 : -4); K.line(g, hx, ly - 5, hx, ly - 2, "#2a2232", 0.5);
      K.poly(g, [[hx - 1.8, ly - 1.6], [hx, ly - 3], [hx + 1.8, ly - 1.6]], "#1a1422", OUT, 0.4); K.ellipse(g, hx, ly + 0.6, 1.9, 2.4, K.mix("#d8b8ff", col, 0.7), OUT, 0.5);
      K.banner(g, lx - 3.4, ly + 3, 6.8, 20, col, "leaf");
      thorn(g, lx, ly + 6, lx < 48 ? Math.PI : 0, 2, "#5a4a6a"); thorn(g, lx, ly + 11, lx < 48 ? 0 : Math.PI, 2, "#5a4a6a");
    }
    g.restore();
  }
  function bowerAnim(g, col, s, t, x) {
    const N = NB.N; g.scale(s / N, s / N);
    const work = (x.fl || 0) & 64, pulse = 0.6 + 0.4 * Math.sin(t * 1.3), [dx, dy, dw, dh] = NB.door, vc = K.mix(col, "#c8a8ff", 0.45);
    // violet mist drifting over the ground
    for (let i = 0; i < 4; i++) { const ph = t * 0.15 + i * 1.6, mx = 48 + Math.sin(ph) * 30, my = 86 + Math.cos(ph * 1.3) * 4; const gg = g.createRadialGradient(mx, my, 0, mx, my, 16); gg.addColorStop(0, "rgba(150,110,210,.16)"); gg.addColorStop(1, "rgba(150,110,210,0)"); g.fillStyle = gg; g.beginPath(); g.ellipse(mx, my, 16, 5, 0, 0, TAU); g.fill(); }
    for (const [fx, fy, r] of NB.flowers) addGlow(g, fx, fy, r * 3.4, "#d8c8ff", (work ? 0.5 : 0.3) * (0.7 + 0.3 * Math.sin(t * 1.7 + fx)));
    addGlow(g, 48, -8, 12, "#c8d0ff", 0.3 + 0.2 * pulse);
    for (const [lx, ly] of NB.lamps) { const hx = lx + (lx < 48 ? 4 : -4); addGlow(g, hx, ly + 0.6, 9 + Math.sin(t * 3 + lx) * 0.8, K.mix("#b080ff", col, 0.7), 0.7); }
    addGlow(g, 48, 84, 36, col, 0.22);
    if (work) {
      g.save(); doorPath(g); g.clip();
      addGlow(g, dx, dy - 12, 20, "#9a70e6", 0.45 + 0.15 * Math.sin(t * 3));
      const qp = x.qp != null && x.qk ? x.qp / 100 : 0.35 + 0.3 * Math.sin(t * 0.4), research = !!(x.qk && window.GAME_DATA && GAME_DATA.upgrades && GAME_DATA.upgrades[x.qk]);
      if (!research) {
        // a veiled blade-dancer gathering out of the dark, bottom up
        g.save(); g.beginPath(); g.rect(dx - dw, dy - 26 * (0.2 + 0.8 * qp) - 2, dw * 2, 40); g.clip();
        g.beginPath(); g.moveTo(dx - 4.5, dy); g.lineTo(dx - 3, dy - 14); g.quadraticCurveTo(dx - 4.5, dy - 20, dx - 2.4, dy - 22); g.arc(dx, dy - 23.5, 2.6, Math.PI * 0.85, Math.PI * 0.15); g.lineTo(dx + 2.4, dy - 22); g.quadraticCurveTo(dx + 4.5, dy - 20, dx + 3, dy - 14); g.lineTo(dx + 4.5, dy); g.closePath();
        g.fillStyle = "rgba(10,4,20,.95)"; g.fill(); g.strokeStyle = `rgba(190,150,255,${0.5 + 0.3 * Math.sin(t * 4)})`; g.lineWidth = 0.6; g.stroke();
        K.line(g, dx - 3, dy - 15, dx - 8, dy - 21, "rgba(220,210,255,.8)", 0.7); K.line(g, dx + 3, dy - 15, dx + 8, dy - 21, "rgba(220,210,255,.8)", 0.7);
        g.restore();
      }
      g.restore();
      for (let i = 0; i < 9; i++) { const a = t * 1.6 + i * TAU / 9, r = 9 + Math.sin(t + i) * 3, mx = dx + Math.cos(a) * r, my = dy - 16 + Math.sin(a) * 6 - ((t * 0.5 + i / 9) % 1) * 10; mote(g, mx, my, 1, i % 2 ? "#c8a8ff" : vc, 0.8); }
      if (research) for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * TAU / 5, rx = 48 + Math.cos(a) * 12, ry = -8 + Math.sin(a) * 4; addGlow(g, rx, ry, 4, vc, 0.4); K.rune(g, rx, ry, 2, K.alpha(K.mix(vc, "#ffffff", 0.4), 0.9), i); }
    } else {
      // eyes glinting in the shadow, blinking now and then
      for (let i = 0; i < 2; i++) { if ((t * 0.31 + i * 0.47) % 1 < 0.07) continue; const ex = dx + (i ? 3.5 : -3), ey = dy - (i ? 11 : 20); K.circle(g, ex - 1.3, ey, 0.7, "#d0a8ff"); K.circle(g, ex + 1.3, ey, 0.7, "#d0a8ff"); addGlow(g, ex, ey, 3.5, "#b080ff", 0.4); }
    }
    // violet fireflies
    for (let i = 0; i < 8; i++) { const life = (t * 0.12 + i / 8) % 1, a = i * 2.4 + t * 0.4, mx = 48 + Math.cos(a) * 40 * (0.6 + 0.4 * Math.sin(i + t * 0.3)), my = 80 - life * 70 + Math.sin(a * 2) * 4; mote(g, mx, my, 1.1, "#c8a8ff", Math.sin(life * Math.PI)); }
  }
  K.def("nightbower", { body: bowerBody, anim: bowerAnim, variant: (x) => ((x.fl || 0) & 64 ? "w" : "") });

  // ============================================ Thornwall (2x2) ============================================
  // A living briar wall called up out of the earth: gnarled canes twisting up through a lattice of arching bramble
  // stems armed with hooked thorns, serrated leaves and wild roses, sap glowing in the owner's colour. extra.wl is
  // its remaining life (1..0): it heaves up out of the torn earth in the first moments, and at the end browns, sheds
  // its leaves, droops and sinks back in. The torn-earth mound is the static layer; the briar is a cached sprite per
  // stage of browning, raised and sunk by the animated layer.
  const TW = { N: 64, gy: 52 };
  function twState(wl) {
    const grow = ez(wl == null ? 1 : cl01((1 - wl) / 0.12)), wither = ez(wl == null ? 0 : cl01(1 - wl / 0.2)), brown = ez(wl == null ? 0 : cl01(1 - wl / 0.32));
    return { grow, wither, brown, bq: Math.round(brown * 8) / 8, wq: Math.round(wither * 6) / 6 };
  }
  function wallBody(g, col, s) {
    const N = TW.N, gy = TW.gy; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    K.ellipse(g, 38, gy + 3, 32, 8, "rgba(0,0,0,.3)");
    const eg = g.createRadialGradient(28, gy - 2, 2, 32, gy, 32); eg.addColorStop(0, "#6a5236"); eg.addColorStop(1, "#2e2214");
    g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, r = 1 + 0.08 * Math.sin(a * 5); g.lineTo(32 + Math.cos(a) * 30 * r, gy + Math.sin(a) * 9 * r); } g.closePath(); g.fillStyle = eg; g.fill();
    g.save(); g.clip(); g.globalAlpha = 0.5; g.fillStyle = K.pat(g, "earth", 0.5, 2, gy - 9); g.fillRect(0, gy - 12, N, 24); g.globalAlpha = 1; g.restore(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    const R = K.rnd(88);
    for (let i = 0; i < 14; i++) { const x = 6 + R() * 52, y = gy - 5 + R() * 11; K.ellipse(g, x, y, 1.6 + R() * 1.6, 1 + R() * 0.6, i % 2 ? "#241a10" : "#7a6242", OUT, 0.3); }
    for (let i = 0; i < 4; i++) rock(g, 8 + i * 16 + R() * 4, gy + 6 + R() * 2, 2.2, 1.2, "#8a8676", 90 + i);
    g.restore();
  }
  function briar(g, col, N, brown, wither) {
    const gy = TW.gy, live = 1 - wither, sg = K.mix(col, "#ffffff", 0.3);
    const stemC = K.mix("#465226", "#7a6440", brown), stemD = K.mix("#141a0a", "#2a1e10", brown), caneC = K.mix("#5a4a2c", "#5e4c34", brown), thornC = K.mix("#e0d098", "#9a8458", brown);
    const leafC = K.mix("#3e6a26", "#8a6a30", brown), leafL = K.mix("#76a646", "#a88a48", brown);
    const qpt = (x0, y0, x1, y1, x2, y2, u) => [(1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * x1 + u * u * x2, (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * y1 + u * u * y2];
    // the dark heart of the hedge
    for (const [x, y, rx, ry] of [[18, gy - 14, 16, 13], [46, gy - 15, 16, 14], [32, gy - 26, 16, 13]]) K.ellipse(g, x, y, rx, ry * (1 - wither * 0.3), K.alpha(stemD, 0.92));
    const thorns = (pts, n, sz) => { for (let j = 1; j < n; j++) { const u = j / n, p = pts(u), q = pts(u + 0.02), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + (j % 2 ? 1.9 : -1.9); thorn(g, p[0], p[1], a, sz, thornC); } };
    const leaves = (pts, k0, n) => {
      for (let j = 0; j < n; j++) {
        if (K.hash(k0, j, 91) < brown * 1.1) continue;
        const u = 0.2 + j * 0.6 / n + K.hash(k0, j, 92) * 0.1, p = pts(u), q = pts(u + 0.03), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + (j % 2 ? 0.9 : -0.9) + wither * 1.2;
        g.save(); g.translate(p[0], p[1]); g.rotate(a);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(2.6, -2.4, 6.4, 0); g.quadraticCurveTo(2.6, 2.4, 0, 0); g.fillStyle = j % 3 ? leafC : leafL; g.fill(); g.strokeStyle = "rgba(14,22,6,.7)"; g.lineWidth = 0.4; g.stroke();
        K.line(g, 0.5, 0, 5.6, 0, "rgba(220,240,180,.35)", 0.35);
        for (let e = 1; e < 4; e++) { K.line(g, e * 1.5, -1.5 + e * 0.1, e * 1.5 + 0.6, -2 + e * 0.15, leafC, 0.4); }
        g.restore();
      }
    };
    const arch = (k, front) => {
      const bx = 2 + K.hash(k, 1, 89) * (N - 4), toR = k % 2 ? 1 : -1, ex = Math.max(-4, Math.min(N + 4, bx + toR * (16 + K.hash(k, 4, 89) * 26)));
      const hgt = (front ? 26 : 34) + K.hash(k, 3, 89) * 10, mx = (bx + ex) / 2, my = gy - hgt * 1.3 + wither * hgt * 0.5, ey = gy - 2 - K.hash(k, 5, 89) * 8 + wither * 6;
      const pts = (u) => qpt(bx, gy, mx, my, ex, ey, u);
      g.beginPath(); g.moveTo(bx, gy); g.quadraticCurveTo(mx, my, ex, ey); g.lineCap = "round";
      g.strokeStyle = stemD; g.lineWidth = front ? 3.2 : 2.8; g.stroke();
      g.strokeStyle = front ? stemC : K.mix(stemC, "#000000", 0.35); g.lineWidth = front ? 1.6 : 1.3; g.stroke();
      if (front) { g.strokeStyle = "rgba(230,240,190,.25)"; g.lineWidth = 0.5; g.save(); g.translate(-0.5, -0.5); g.stroke(); g.restore(); }
      thorns(pts, 8, front ? 2.2 : 1.8);
      if (front) leaves(pts, k, 4);
      return pts;
    };
    for (let k = 0; k < 7; k++) arch(k, false);
    // canes: gnarled woody stems twisting up, sap-light in the owner's colour inside, thorn crowns at their tips
    for (let i = 0; i < 4; i++) {
      const bx = 8 + i * (N - 16) / 3 + (K.hash(i, 7, 89) - 0.5) * 6, top = gy - 44 - K.hash(i, 8, 89) * 8 + wither * 16, tw = (i % 2 ? 1 : -1) * 4;
      const tx = bx + tw * 0.4 + wither * tw * 1.6;
      const pts = (u) => [bx + Math.sin(u * 5 + i) * tw * (1 - u * 0.4) + (tx - bx) * u, gy - (gy - top) * u];
      g.beginPath(); for (let j = 0; j <= 12; j++) { const p = pts(j / 12); j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
      g.lineJoin = "round"; g.lineCap = "round"; g.strokeStyle = stemD; g.lineWidth = 4.6; g.stroke();
      g.strokeStyle = caneC; g.lineWidth = 2.8; g.stroke();
      g.save(); g.globalCompositeOperation = "overlay"; g.strokeStyle = K.pat(g, "bark", 0.3, bx, gy); g.stroke(); g.restore();
      g.strokeStyle = "rgba(240,220,170,.3)"; g.lineWidth = 0.8; g.save(); g.translate(-0.9, 0); g.stroke(); g.restore();
      if (live > 0.05) { g.strokeStyle = K.alpha(sg, 0.55 * live); g.lineWidth = 0.7; g.stroke(); }
      thorns(pts, 10, 2.6);
      const tp = pts(1); for (let j = 0; j < 4; j++) thorn(g, tp[0], tp[1] + 1, -Math.PI / 2 + (j - 1.5) * 0.6, 3, thornC);
    }
    for (let k = 7; k < 13; k++) {
      const pts = arch(k, true);
      if (k % 2 && live > 0.05) { const p = pts(0.45 + K.hash(k, 6, 89) * 0.15); K.ellipse(g, p[0], p[1], 2, 2.8, sg, K.shade(col, -0.5), 0.5); }
    }
    for (const [fx, fy, k] of [[16, gy - 22, 0], [47, gy - 27, 1], [31, gy - 36, 2], [26, gy - 11, 3], [54, gy - 12, 4]]) {
      if (K.hash(k, 9, 93) < brown * 0.9) continue;
      const r = 2.8 * (1 - brown * 0.6);
      for (let j = 0; j < 5; j++) { const a = j / 5 * TAU + k; K.ellipse(g, fx + Math.cos(a) * r, fy + Math.sin(a) * r * 0.8, r * 0.95, r * 0.72, K.mix(K.mix("#f4dce6", col, 0.8), "#a07a58", brown), K.alpha(K.shade(col, -0.5), 0.7), 0.4); }
      K.circle(g, fx, fy, 1.1, K.mix("#f0d060", "#6a5030", brown));
    }
  }
  function wallAnim(g, col, s, t, x) {
    const N = TW.N, gy = TW.gy; g.scale(s / N, s / N);
    const st = twState(x.wl);
    if (st.grow < 0.03 || st.wither > 0.98) return;
    const spr = sprite("twb|" + col + "|" + s + "|" + st.bq + "|" + st.wq, s, N, [-8, -14, N + 8, gy + 4], (h) => briar(h, col, N, st.bq, st.wq));
    g.save();
    g.beginPath(); g.rect(-10, -30, N + 20, gy + 31); g.clip();                           // nothing shows below the ground line
    g.translate(0, gy + (1 - st.grow) * 36 + st.wither * 40); g.scale(1, 0.55 + 0.45 * st.grow - st.wither * 0.15); g.translate(0, -gy);
    blit(g, spr);
    // sap buds pulsing in the owner's colour while it lives
    const live = 1 - st.wither, sg = K.mix(col, "#ffffff", 0.3);
    if (live > 0.05) for (let i = 0; i < 4; i++) { const bx = 8 + i * (N - 16) / 3, by = gy - 18 - (i % 2) * 12; addGlow(g, bx, by, 7, sg, (0.45 + 0.25 * Math.sin(t * 2.4 + i * 1.7)) * live); }
    g.restore();
    if (st.grow < 1) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + t, r = 26 * st.grow; K.circle(g, 32 + Math.cos(a) * r, gy + Math.sin(a) * 6, 1.4, `rgba(110,80,50,${0.7 * (1 - st.grow)})`); }   // earth thrown up as it breaks through
  }
  K.def("thornwall", { body: wallBody, anim: wallAnim });

  // ============================================ Dragon Roost (3x3) ============================================
  // A great nest of living stone and thorn around a slumbering egg: a mossy mound ringed by eight standing stones
  // that roots have grown over and briars bind together, a bowl of woven thorn-branches and stone shards in the
  // middle, and the egg: dark, scaled, veined in the owner's colour, breathing a slow warmth. State (from the boss's
  // extra, passed as extra.sp / extra.hx / extra.ht or inside extra.boss): each stone's rune lights for a Sprig given
  // (8 start the hatching); extra Sprigs circle the egg as wisps; while it hatches (ht >= 0) the egg glows, wobbles
  // harder and cracks open (hx/100), light leaking through.
  const RO = { N: 96, cx: 48, cy: 60, rx: 39, ry: 19, egg: [48, 64] };
  RO.stones = (() => { const r = []; for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i + 0.5) / 8 * TAU; r.push({ x: RO.cx + Math.cos(a) * RO.rx, y: RO.cy + Math.sin(a) * RO.ry, i, front: Math.sin(a) >= 0, h: 20 + K.hash(i, 3, 62) * 8, w: 9 + K.hash(i, 5, 62) * 2 }); } return r; })();
  function roostState(x) { const b = x.boss || x; return { sp: b.sp || 0, p: b.hx != null ? b.hx / 100 : 0, hatching: b.ht != null && b.ht >= 0 }; }
  function roostStone(g, st, col) {
    const lean = menhir(g, st.x, st.y, st.w, st.h, 400 + st.i, { col: "#76746a" });
    // roots grown over the stone, thorns on them
    g.beginPath(); g.moveTo(st.x - st.w * 0.45, st.y); g.bezierCurveTo(st.x - st.w * 0.2, st.y - st.h * 0.3, st.x + st.w * 0.4, st.y - st.h * 0.35, st.x + st.w * 0.2 + lean, st.y - st.h * 0.75);
    g.strokeStyle = "#2a1a0c"; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = "#5a4028"; g.lineWidth = 1.2; g.stroke();
    thorn(g, st.x + st.w * 0.1, st.y - st.h * 0.35, -0.4, 1.8); thorn(g, st.x - st.w * 0.25, st.y - st.h * 0.16, Math.PI + 0.4, 1.6);
    // the rune's carved socket
    K.ellipse(g, st.x + lean * 0.5, st.y - st.h * 0.58, 2.6, 3.4, "rgba(20,16,10,.35)");
    if (true) {                                                                          // a cloth in the owner's colour tied round every stone
      const yy = st.y - st.h + 6; K.line(g, st.x - st.w * 0.45 + lean, yy, st.x + st.w * 0.45 + lean, yy + 1.6, K.shade(col, -0.5), 2.4); K.line(g, st.x - st.w * 0.45 + lean, yy, st.x + st.w * 0.45 + lean, yy + 1.6, col, 1.6);
      K.poly(g, [[st.x + st.w * 0.3 + lean, yy + 1], [st.x + st.w * 0.45 + lean, yy + 1.4], [st.x + st.w * 0.55 + lean, yy + 9], [st.x + st.w * 0.38 + lean, yy + 7.6]], col, K.shade(col, -0.6), 0.4);
    }
  }
  function briarRing(g, a0, a1) {
    for (let k = 0; k < 2; k++) {
      g.beginPath(); for (let i = 0; i <= 40; i++) { const a = a0 + (a1 - a0) * i / 40, r = 1 + Math.sin(a * 9 + k * 2) * 0.04; g.lineTo(RO.cx + Math.cos(a) * RO.rx * r, RO.cy + Math.sin(a) * RO.ry * r - 4 - k * 2 - Math.abs(Math.sin(a * 4)) * 3); }
      g.strokeStyle = "#1a1008"; g.lineWidth = 2.6 - k * 0.6; g.stroke(); g.strokeStyle = k ? "#4a5a28" : "#4a3220"; g.lineWidth = 1.3 - k * 0.3; g.stroke();
    }
    for (let i = 0; i < 18; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / 18, px = RO.cx + Math.cos(a) * RO.rx, py = RO.cy + Math.sin(a) * RO.ry - 5 - Math.abs(Math.sin(a * 4)) * 3; thorn(g, px, py, a + (i % 2 ? 1.2 : -1.8), 1.8); }
  }
  // the great nest: woven thorn-branches with stone shards; back half / front half
  function roostNest(g, front, col) {
    const [cx, cy] = RO.egg, rx = 24, ry = 9, R = K.rnd(front ? 202 : 201);
    if (!front) {
      K.ellipse(g, cx + 4, cy + 9, 28, 8, "rgba(0,0,0,.35)");
      const bg = g.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry); bg.addColorStop(0, "#5a4028"); bg.addColorStop(1, "#1e140a");
      K.ellipse(g, cx, cy, rx, ry, bg);
      g.save(); g.clip(); g.globalAlpha = 0.75; g.fillStyle = K.pat(g, "wicker", 0.45, cx, cy); g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
      g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.5; g.fillStyle = bg; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2); g.restore();
      K.ellipse(g, cx, cy, rx, ry, null, OUT, 0.8);
      K.ellipse(g, cx, cy + 0.6, rx * 0.74, ry * 0.62, "#140c06");
      g.save(); g.clip(); g.globalAlpha = 0.6; g.globalCompositeOperation = "overlay"; g.fillStyle = K.pat(g, "wicker", 0.4, cx + 2, cy); g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2); g.restore();
      const lg = g.createRadialGradient(cx, cy, 0, cx, cy, rx * 0.74); lg.addColorStop(0, K.alpha(K.mix(col, "#ffb050", 0.5), 0.35)); lg.addColorStop(1, "rgba(0,0,0,0)"); K.ellipse(g, cx, cy + 0.6, rx * 0.74, ry * 0.62, lg);
      for (let i = 0; i < 7; i++) { const a = Math.PI + 0.25 + i * 0.42; rock(g, cx + Math.cos(a) * rx * 0.88, cy + Math.sin(a) * ry * 0.88 + 1, 3 + R() * 1.4, 2 + R(), "#6e6a60", 210 + i, { moss: R() < 0.5 }); }
      for (let i = 0; i < 40; i++) { const a = Math.PI + R() * Math.PI, len = 0.4 + R() * 0.7, rr = 0.8 + R() * 0.25; g.beginPath(); g.ellipse(cx, cy, rx * rr, ry * rr, 0, a, a + len); g.strokeStyle = ["#2a1a0c", "#4a321c", "#6e5034", "#3a4a20"][Math.floor(R() * 4)]; g.lineWidth = 0.7 + R() * 0.8; g.stroke(); }
      return;
    }
    // the front: a deep woven belly with jutting thorn-branches and stone shards
    const body = () => { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); g.lineTo(cx - rx, cy); g.ellipse(cx, cy, rx * 0.76, ry * 0.64, 0, Math.PI, 0, true); g.lineTo(cx + rx, cy); g.closePath(); };
    g.beginPath(); g.moveTo(cx - rx, cy); g.ellipse(cx, cy + 0.6, rx * 0.76, ry * 0.64, 0, Math.PI, 0, true); g.lineTo(cx + rx, cy); g.bezierCurveTo(cx + rx, cy + 12, cx + rx * 0.5, cy + ry + 8, cx, cy + ry + 8); g.bezierCurveTo(cx - rx * 0.5, cy + ry + 8, cx - rx, cy + 12, cx - rx, cy); g.closePath();
    const fg = g.createLinearGradient(cx - rx, cy, cx + rx, cy + ry + 8); fg.addColorStop(0, "#6a4c30"); fg.addColorStop(1, "#1a1008"); g.fillStyle = fg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.8; g.stroke();
    g.save(); g.clip();
    g.globalAlpha = 0.75; g.fillStyle = K.pat(g, "wicker", 0.45, cx + 5, cy); g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2 + 12);
    g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.5; g.fillStyle = fg; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2 + 12); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    for (let i = 0; i < 60; i++) { const u = R(), x0 = cx - rx + u * rx * 2, y0 = cy + Math.sqrt(Math.max(0, 1 - ((x0 - cx) / rx) ** 2)) * ry * 0.5 + R() * 14; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + (R() - 0.5) * 8, y0 + 1 + R() * 2, x0 + (R() - 0.5) * 14, y0 + R() * 3); g.strokeStyle = ["#2a1a0c", "#4a321c", "#6e5034", "#8a6a44", "#3a4a20"][Math.floor(R() * 5)]; g.lineWidth = 0.6 + R() * 0.9; g.stroke(); }
    const sg = g.createLinearGradient(cx - rx, 0, cx + rx, 0); sg.addColorStop(0, "rgba(255,230,190,.15)"); sg.addColorStop(0.5, "rgba(0,0,0,0)"); sg.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = sg; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 3 + 8);
    g.restore();
    // front rim shards and thorn-branches jutting out
    for (let i = 0; i < 6; i++) { const a = 0.35 + i * 0.48; rock(g, cx + Math.cos(a) * rx * 0.92, cy + Math.sin(a) * ry * 0.9 + 2.4, 3 + R() * 1.4, 2 + R() * 0.8, "#726e64", 220 + i, { moss: R() < 0.6 }); }
    for (let i = 0; i < 7; i++) {
      const a = 0.2 + i * 0.45, x0 = cx + Math.cos(a) * rx * 0.85, y0 = cy + Math.sin(a) * ry * 0.85 + 3, x1 = x0 + Math.cos(a) * 9, y1 = y0 + Math.sin(a) * 4 - 3;
      K.line(g, x0, y0, x1, y1, "#1a1008", 2.2); K.line(g, x0, y0, x1, y1, "#5a4028", 1.1);
      thorn(g, (x0 + x1) / 2, (y0 + y1) / 2, a - 1.4, 1.8); thorn(g, x1, y1, a - 0.4, 2);
    }
  }
  function roostEggSprite(g, col) {
    const [cx, cy] = RO.egg, ey = cy - 18;
    const ep = new Path2D(); ep.ellipse(cx, ey, 13.5, 18.5, 0, 0, TAU);
    const gr = g.createRadialGradient(cx - 4, ey - 7, 1, cx, ey, 20); gr.addColorStop(0, K.mix(K.mix("#5a5060", col, 0.65), "#ffffff", 0.15)); gr.addColorStop(0.5, K.mix("#2c2632", col, 0.5)); gr.addColorStop(1, "#0c0a10");
    g.fillStyle = gr; g.fill(ep);
    g.save(); g.clip(ep);
    // scales, row by row, each lit at its top edge
    for (let y = ey - 20, r = 0; y < ey + 21; y += 3.2, r++) for (let xx = cx - 16 + (r % 2) * 2; xx < cx + 16; xx += 4) {
      g.beginPath(); g.arc(xx, y, 2.1, 0.15, Math.PI - 0.15); g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 0.7; g.stroke();
      g.beginPath(); g.arc(xx, y - 0.6, 1.8, Math.PI + 0.5, TAU - 0.5); g.strokeStyle = `rgba(255,240,230,${0.12 * (1 - (xx - cx + 14) / 30)})`; g.lineWidth = 0.5; g.stroke();
    }
    K.detail(g, cx - 14, ey - 19, 28, 38, "mottle", { scale: 0.45, a: 1 });
    K.detail(g, cx - 14, ey - 19, 28, 38, "grain", { scale: 0.25, a: 0.35 });
    K.ellipse(g, cx - 5, ey - 8, 3.4, 7, "rgba(255,245,235,.16)");
    g.restore();
    g.strokeStyle = "rgba(8,6,10,.9)"; g.lineWidth = 1; g.stroke(ep);
  }
  function roostBody(g, col, s) {
    const N = RO.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // the mossy mound
    K.ellipse(g, 54, 70, 46, 22, "rgba(0,0,0,.28)");
    g.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU, r = 1 + 0.05 * Math.sin(a * 6 + 1); g.lineTo(48 + Math.cos(a) * 45 * r, 64 + Math.sin(a) * 25 * r); } g.closePath();
    g.save(); g.clip(); g.fillStyle = K.pat(g, "moss", 0.9); g.fillRect(0, 30, N, 66);
    let gr = g.createRadialGradient(38, 52, 4, 48, 64, 46); gr.addColorStop(0, "rgba(255,250,210,.18)"); gr.addColorStop(0.6, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = gr; g.fillRect(0, 30, N, 66);
    g.restore();
    for (let i = 0; i < 10; i++) rock(g, 8 + K.hash(i, 1, 61) * 80, 50 + K.hash(i, 2, 61) * 36, 1.6 + K.hash(i, 3, 61) * 1.6, 1, "#8a867a", 300 + i, { moss: false });
    // bones of old offerings half-sunk in the moss
    K.line(g, 14, 80, 22, 77, "#e8dcc0", 1.4); K.circle(g, 14, 80, 1, "#e8dcc0"); K.circle(g, 22, 77, 1, "#e8dcc0");
    K.line(g, 78, 82, 84, 84, "#e0d4b8", 1.2);
    // back stones, the back of the briar ring, the back of the nest
    for (const st of RO.stones) if (!st.front) roostStone(g, st, col);
    briarRing(g, Math.PI, TAU);
    roostNest(g, false, col);
    g.restore();
  }
  function roostAnim(g, col, s, t, x, smoke) {
    const N = RO.N, k = s / N; g.scale(k, k);
    const { sp, p, hatching } = roostState(x), [cx, cy] = RO.egg, glowCol = K.mix(col, "#b8ff9a", 0.2);
    // wisps (Sprigs past the eighth) circling the egg: the back ones first
    const extraW = Math.max(0, sp - 8);
    const wisp = (i, front) => { const a = t * 0.9 + i / Math.max(1, extraW) * TAU, wy = Math.sin(a); if ((wy > 0) !== front) return; const wx = cx + Math.cos(a) * 26, wyy = cy - 22 + wy * 8 + Math.sin(t * 3 + i) * 2; mote(g, wx, wyy, 1.8, i % 2 ? "#aaff8c" : "#dcaaff", 1); };
    for (let i = 0; i < extraW; i++) wisp(i, false);
    // the egg's warmth
    const pulse = 0.6 + 0.4 * Math.sin(t * (1.5 + 4 * p)), ec = K.mix(col, "#ffb050", 0.2);
    addGlow(g, cx, cy - 16, 34, ec, (hatching ? 0.3 + 0.45 * p : 0.12 + 0.015 * Math.min(8, sp)) * (0.85 + 0.15 * Math.sin(t * 2.4)));
    const wob = hatching ? Math.sin(t * (3 + 10 * p)) * 0.05 * (0.25 + p) : Math.sin(t * 0.8) * 0.01;
    g.save(); g.translate(cx, cy); g.rotate(wob); g.translate(-cx, -cy);
    blit(g, sprite("roe|" + col + "|" + s, s, N, [30, 22, 66, 66], (h) => roostEggSprite(h, col)));
    // veins of the owner's colour, brighter as it nears hatching; cracks leaking light
    const ey = cy - 18, vcol = K.mix(col, "#ffffff", 0.3);
    g.save(); g.beginPath(); g.ellipse(cx, ey, 13.5, 18.5, 0, 0, TAU); g.clip();
    g.beginPath(); g.moveTo(cx - 2, ey + 18); g.quadraticCurveTo(cx - 10, ey + 4, cx - 4, ey - 16); g.moveTo(cx + 3, ey + 18); g.quadraticCurveTo(cx + 10, ey + 2, cx + 5, ey - 15); g.moveTo(cx, ey + 17); g.quadraticCurveTo(cx + 2, ey, cx - 1, ey - 18);
    g.strokeStyle = K.alpha(vcol, ((hatching ? 0.3 + 0.6 * p : 0.25) * pulse + 0.1) * 0.5); g.lineWidth = 2.2; g.stroke(); g.strokeStyle = K.alpha(vcol, (hatching ? 0.3 + 0.6 * p : 0.25) * pulse + 0.15); g.lineWidth = 0.8; g.stroke();
    const nCr = hatching ? Math.floor(p * 11) : 0;
    for (let i = 0; i < nCr; i++) {
      let px = cx + (K.hash(i, 5, 63) - 0.5) * 20, py = ey + (K.hash(i, 6, 63) - 0.5) * 30;
      g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 4; j++) { px += (K.hash(i, j, 64) - 0.5) * 9; py += (K.hash(i, j, 65) - 0.3) * 7; g.lineTo(px, py); }
      g.strokeStyle = `rgba(255,190,90,${0.5 * pulse})`; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = `rgba(255,248,210,${0.9 * pulse})`; g.lineWidth = 0.9; g.stroke();
    }
    g.restore();
    if (hatching && p > 0.85) for (let j = 0; j < 4; j++) { const a = -Math.PI / 2 + (j - 1.5) * 0.45; K.line(g, cx + Math.cos(a) * 16, ey + Math.sin(a) * 20, cx + Math.cos(a) * (28 + 6 * Math.sin(t * 5 + j)), ey + Math.sin(a) * (34 + 6 * Math.sin(t * 5 + j)), `rgba(255,230,160,${(p - 0.85) * 3 * pulse})`, 2); }
    g.restore();
    // the front of the nest, the front of the ring and the front stones
    blit(g, sprite("rof|" + col + "|" + s, s, N, [0, 40, N, N], (h) => { roostNest(h, true, col); briarRing(h, 0, Math.PI); for (const st of RO.stones) if (st.front) roostStone(h, st, col); }));
    for (let i = 0; i < extraW; i++) wisp(i, true);
    // runes: lit one per Sprig given
    for (const st of RO.stones) {
      const lit = st.i < sp, rx = st.x, ry = st.y - st.h * 0.58;
      if (lit) addGlow(g, rx, ry, 8, glowCol, 0.45 + 0.2 * Math.sin(t * 3 + st.i));
      K.rune(g, rx, ry, 2.4, lit ? glowCol : "rgba(30,28,22,.7)", st.i);
    }
    // a slow warm breath from the nest
    smoke.push([cx * k, (cy - 2) * k, hatching ? -0.4 : -0.12]);
  }
  K.def("roost", { body: roostBody, anim: roostAnim });
})();
