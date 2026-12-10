// Brass & Aether, building proposal: Verdant Court, part A.
// Lanternshroom, Bloom Bulb, Glade Court, Moonwell, Starlit Sanctum, Brood Hollow, Primal Den, Skyroot Eyrie.
// Every building is grown, not built: living wood, moss, crystal and bioluminescence, authored at its native
// footprint (size x 32 px) and scaled to s, in the same view and light as the exemplars.
(() => {
  "use strict";
  const K = B2, { TAU, OUT } = K;
  const isWork = (x) => !!(((x && x.fl) || 0) & 64);
  const isResearch = (k) => { const D = window.GAME_DATA; return !!(k && D && D.upgrades && D.upgrades[k]); };
  const qFrac = (x, t) => (x && x.qp != null && x.qk ? Math.max(0.05, x.qp / 100) : 0.35 + 0.3 * Math.sin(t * 0.4));

  // ============================================ shared Court parts ============================================
  const LEAF = ["#1d3414", "#2e5020", "#45722c", "#6a9a3a", "#9cc458"];
  const GOLD = ["#2a3010", "#4a5418", "#77822a", "#aaa83a", "#e0cc62"];          // the Glade's late-summer crown
  const SILVER = ["#22332e", "#36504a", "#58786c", "#88aa9c", "#c4e0d4"];        // moonwell willows
  const DARKOUT = "rgba(16,10,6,.85)";

  // a mossy boulder sitting on by: irregular top, lit top-left, speckle, cracks and a moss cap
  function rock(g, cx, by, w, h, seed, o = {}) {
    const R = K.rnd(seed), pts = [], n = 11;
    for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI, k = i === 0 || i === n ? 1 : 0.82 + 0.26 * R(); pts.push([cx + Math.cos(a) * w / 2 * k, by + Math.sin(a) * h * k]); }
    pts.push([cx + w * 0.32, by + h * 0.1], [cx - w * 0.32, by + h * 0.1]);
    const base = o.col || "#827c6e";
    K.contact(g, cx - w / 2, by + h * 0.08, w, 3, 0.45);
    K.poly(g, pts, base);
    g.save(); K.poly(g, pts); g.clip();
    // facets: a darker plane on the shaded side
    K.poly(g, [[cx + w * 0.08, by - h], [cx + w * 0.6, by - h * 0.5], [cx + w * 0.6, by + h], [cx + w * 0.2, by + h]], "rgba(0,0,0,.16)");
    const gr = g.createLinearGradient(cx - w / 2, by - h, cx + w / 2, by + h * 0.2);
    gr.addColorStop(0, "rgba(255,244,220,.34)"); gr.addColorStop(0.45, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.5)");
    g.fillStyle = gr; g.fillRect(cx - w, by - h * 1.3, w * 2, h * 1.6);
    K.detail(g, cx - w, by - h * 1.3, w * 2, h * 1.6, "grain", { scale: 0.4, a: 0.9, ox: cx + seed * 3 });
    g.globalAlpha = 0.7; g.fillStyle = K.pat(g, "lichen", 0.4, cx + seed * 5, by); g.fillRect(cx - w, by - h * 1.3, w * 2, h * 1.6); g.globalAlpha = 1;
    for (let i = 0; i < w * h / 7; i++) K.circle(g, cx - w / 2 + R() * w, by - h + R() * h * 1.1, 0.3 + R() * 0.5, R() < 0.5 ? "rgba(255,250,235,.2)" : "rgba(0,0,0,.2)");
    for (let i = 0; i < 2 + w / 14; i++) { const x = cx - w * 0.3 + R() * w * 0.6, y = by - h * 0.85 + R() * h * 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * w * 0.2, y + h * 0.18); g.lineTo(x + (R() - 0.5) * w * 0.3, y + h * 0.4); g.strokeStyle = "rgba(20,14,10,.5)"; g.lineWidth = 0.6; g.stroke(); }
    if (o.moss !== false) {
      const mk = o.moss || 0.55;
      g.beginPath(); g.moveTo(cx - w, by - h * 1.4);
      for (let i = 0; i <= 14; i++) { const x = cx - w / 2 - 1 + i / 14 * (w + 2); g.lineTo(x, by - h * (mk + 0.22 * R()) + Math.pow(Math.abs(x - cx) / w * 2, 2) * h * 0.35); }
      g.lineTo(cx + w, by - h * 1.4); g.closePath();
      g.fillStyle = K.pat(g, "moss", 0.6, cx, by); g.fill();
      const mg = g.createLinearGradient(cx - w / 2, by - h, cx + w / 2, by - h * 0.3); mg.addColorStop(0, "rgba(220,255,160,.25)"); mg.addColorStop(1, "rgba(0,10,0,.35)");
      g.fillStyle = mg; g.fill();
      for (let i = 0; i < w / 4; i++) K.circle(g, cx - w / 2 + R() * w, by - h * (0.5 + 0.3 * R()), 0.5 + R() * 0.6, "rgba(90,130,50,.7)");
    }
    g.restore();
    K.poly(g, pts, null, OUT, 0.8);
  }
  // a fern: three arching fronds of paired leaflets
  function fern(g, x, y, L, ang, col = "#5e8e38", n = 3) {
    for (let f = 0; f < n; f++) {
      const a = ang + (f - (n - 1) / 2) * 0.5, ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * 0.75 + L * 0.15, mx = x + Math.cos(a) * L * 0.5, my = y + Math.sin(a) * L * 0.4 - L * 0.3;
      const P = (u) => [(1 - u) * (1 - u) * x + 2 * u * (1 - u) * mx + u * u * ex, (1 - u) * (1 - u) * y + 2 * u * (1 - u) * my + u * u * ey];
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.strokeStyle = K.shade(col, -0.45); g.lineWidth = 0.7; g.stroke();
      for (let i = 1; i < 9; i++) {
        const u = i / 9, [px, py] = P(u), [qx, qy] = P(u + 0.02), tx = qx - px, ty = qy - py, tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl, len = L * 0.17 * (1 - u * 0.7);
        for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + nx * sd * len * 0.6 + tx / tl * len * 0.3, py + ny * sd * len * 0.6 + ty / tl * len * 0.3, px + nx * sd * len + tx / tl * len * 0.5, py + ny * sd * len + ty / tl * len * 0.5); g.strokeStyle = sd < 0 ? K.shade(col, 0.15 + (f === 0 ? 0.1 : 0)) : K.shade(col, -0.15); g.lineWidth = 1.1; g.stroke(); }
      }
    }
  }
  // a woven twig nest seen from above-front: a bulging bowl, a dark hollow and a bristling rim
  function nest(g, cx, cy, rx, ry, seed, o = {}) {
    const R = K.rnd(seed), deep = o.deep || ry * 2.2;
    K.ellipse(g, cx + 2, cy + deep * 0.75, rx * 0.95, ry * 0.9, "rgba(0,0,0,.28)");
    g.beginPath(); g.moveTo(cx - rx, cy); g.bezierCurveTo(cx - rx * 0.95, cy + deep * 0.9, cx + rx * 0.95, cy + deep * 0.9, cx + rx, cy); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, true); g.closePath();
    g.fillStyle = "#5a4024"; g.fill();
    g.save(); g.clip();
    g.fillStyle = K.pat(g, "wicker", 0.4, cx + seed * 3, cy); g.globalAlpha = 0.85; g.fillRect(cx - rx, cy - ry, rx * 2, deep + ry); g.globalAlpha = 1;
    for (let i = 0; i < rx * 3.2; i++) {
      const y = cy - ry + R() * (deep + ry), x = cx - rx + R() * rx * 2, L = 3 + R() * rx * 0.4, d = (R() - 0.5) * 1.4;
      g.beginPath(); g.moveTo(x - L / 2, y - d); g.quadraticCurveTo(x, y + d * 1.4, x + L / 2, y + d); g.strokeStyle = ["#2e2010", "#6e5030", "#8a6a40", "#4a3420", "#a08050"][(R() * 5) | 0]; g.lineWidth = 0.6 + R() * 0.6; g.stroke();
    }
    const gr = g.createLinearGradient(cx - rx, 0, cx + rx, 0); gr.addColorStop(0, "rgba(255,230,190,.18)"); gr.addColorStop(0.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)");
    g.fillStyle = gr; g.fillRect(cx - rx, cy - ry, rx * 2, deep + ry);
    const gv = g.createLinearGradient(0, cy, 0, cy + deep); gv.addColorStop(0, "rgba(0,0,0,0)"); gv.addColorStop(1, "rgba(0,0,0,.4)"); g.fillStyle = gv; g.fillRect(cx - rx, cy, rx * 2, deep);
    g.restore();
    g.beginPath(); g.moveTo(cx - rx, cy); g.bezierCurveTo(cx - rx * 0.95, cy + deep * 0.9, cx + rx * 0.95, cy + deep * 0.9, cx + rx, cy); g.strokeStyle = DARKOUT; g.lineWidth = 0.8; g.stroke();
    // the hollow, lined with down
    K.ellipse(g, cx, cy, rx * 0.8, ry * 0.72, "#24160a");
    const hg = g.createRadialGradient(cx - rx * 0.2, cy + ry * 0.2, 0, cx, cy, rx * 0.8); hg.addColorStop(0, "rgba(230,214,180,.35)"); hg.addColorStop(1, "rgba(0,0,0,0)"); K.ellipse(g, cx, cy, rx * 0.78, ry * 0.7, hg);
    // rim twigs bristling round the hollow
    for (let i = 0; i < rx * 2.6; i++) {
      const a = R() * TAU, rr = 0.8 + R() * 0.3, x = cx + Math.cos(a) * rx * rr, y = cy + Math.sin(a) * ry * rr, ta = a + Math.PI / 2 + (R() - 0.5) * 0.8, L = 2 + R() * 3.5;
      K.line(g, x - Math.cos(ta) * L, y - Math.sin(ta) * L * 0.5, x + Math.cos(ta) * L, y + Math.sin(ta) * L * 0.5, Math.sin(a) < 0 ? ["#9a7a4a", "#b89a64", "#6a5030"][(R() * 3) | 0] : ["#6a4a2a", "#8a6a40", "#3e2a16"][(R() * 3) | 0], 0.7);
    }
  }
  // a bone: a shaft with knuckled ends
  function bone(g, x0, y0, x1, y1, w, c = "#e6dcc0") {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w * 0.55, ny = dx / L * w * 0.55;
    K.line(g, x0 + 0.6, y0 + 0.9, x1 + 0.6, y1 + 0.9, "rgba(0,0,0,.3)", w * 0.9);
    K.line(g, x0, y0, x1, y1, OUT, w * 0.75 + 1); K.line(g, x0, y0, x1, y1, c, w * 0.75);
    for (const [x, y] of [[x0, y0], [x1, y1]]) for (const sd of [-1, 1]) { K.circle(g, x + nx * sd, y + ny * sd, w * 0.55, c, OUT, 0.6); }
    for (const [x, y] of [[x0, y0], [x1, y1]]) for (const sd of [-1, 1]) K.circle(g, x + nx * sd, y + ny * sd, w * 0.4, c);
    K.line(g, x0 + nx * -0.3, y0 + ny * -0.3 - 0.3, x1 + nx * -0.3, y1 + ny * -0.3 - 0.3, "rgba(255,255,245,.6)", w * 0.22);
  }
  // a brood pod: k = 1 full and glowing, 0..1 still filling, 0 an empty husk (animated layer)
  function pod(g, x, y, rx, ry, k, col, t, i) {
    if (k <= 0) {     // a spent husk: the lower half of a split shell
      g.beginPath(); g.moveTo(x - rx, y); for (let j = 0; j <= 6; j++) g.lineTo(x - rx + j * rx / 3, y - (j % 2 ? 1.6 : 0.2)); g.lineTo(x + rx, y); g.ellipse(x, y, rx, ry * 0.75, 0, 0, Math.PI); g.closePath();
      const hg = g.createLinearGradient(x - rx, 0, x + rx, 0); hg.addColorStop(0, "#a89878"); hg.addColorStop(1, "#4a3e2a"); g.fillStyle = hg; g.fill(); g.strokeStyle = "#2a2014"; g.lineWidth = 0.6; g.stroke();
      K.ellipse(g, x, y - 0.4, rx * 0.7, ry * 0.18, "#1a120a"); return;
    }
    const p = 0.75 + 0.25 * Math.sin(t * 2.6 + i * 1.3), lit = K.mix("#e8dca8", col, 0.5);
    K.glow(g, x, y, ry * 2.8, K.mix("#d8f8a0", col, 0.35), 0.5 * k * p);
    g.globalAlpha = 0.45 + 0.55 * k;
    const gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.4, 0, x, y, ry * 1.1); gr.addColorStop(0, "#fffbe8"); gr.addColorStop(0.45, lit); gr.addColorStop(1, K.shade(lit, -0.45));
    K.ellipse(g, x, y, rx, ry, gr, "#4a3e24", 0.7);
    g.strokeStyle = K.alpha(K.mix(col, "#ffffff", 0.35), 0.8 * k * p); g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(x, y + ry * 0.9); g.quadraticCurveTo(x - rx * 0.7, y, x - rx * 0.1, y - ry * 0.8); g.moveTo(x, y + ry * 0.9); g.quadraticCurveTo(x + rx * 0.6, y - ry * 0.1, x + rx * 0.25, y - ry * 0.7); g.stroke();
    K.circle(g, x - rx * 0.35, y - ry * 0.45, rx * 0.22, "rgba(255,255,240,.7)");
    g.globalAlpha = 1;
  }
  // drifting motes of light inside a box (animated layer)
  function motes(g, t, n, x0, y0, w, h, cols, sp = 1, seed = 0) {
    for (let i = 0; i < n; i++) {
      const ph = t * 0.35 * sp + i * 1.7 + seed, life = (ph * 0.25 + K.hash(i, seed, 7)) % 1;
      const px = x0 + K.hash(i, seed, 3) * w + Math.sin(ph * 1.3) * 4, py = y0 + h - life * h + Math.cos(ph) * 2;
      const a = Math.sin(life * Math.PI) * (0.6 + 0.4 * Math.sin(t * 3 + i));
      const c = cols[i % cols.length];
      K.glow(g, px, py, 3, c, 0.55 * a); K.circle(g, px, py, 0.55, `rgba(250,255,230,${0.85 * a})`);
    }
  }
  // a figure of light taking shape (a unit being called), p 0..1
  function lightFigure(g, x, by, h, p, c, t) {
    const a = 0.2 + 0.7 * p, bob = Math.sin(t * 2) * 0.6;
    K.glow(g, x, by - h * 0.5, h * 0.8, c, 0.35 * a);
    g.save(); g.globalAlpha = a; g.fillStyle = K.alpha(K.mix(c, "#ffffff", 0.5), 0.85);
    g.beginPath(); g.arc(x, by - h * 0.86 + bob, h * 0.12, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(x - h * 0.13, by - h * 0.72 + bob); g.quadraticCurveTo(x - h * 0.2, by - h * 0.3, x - h * 0.17, by); g.lineTo(x + h * 0.17, by); g.quadraticCurveTo(x + h * 0.2, by - h * 0.3, x + h * 0.13, by - h * 0.72 + bob); g.closePath(); g.fill();
    g.restore();
  }
  // a 4-point star glint
  function star(g, x, y, r, c, a = 1) {
    g.save(); g.globalAlpha = a; g.fillStyle = c;
    g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill(); g.restore();
  }
  // a pale birch limb or trunk: bark tinted white with dark lenticels
  function birchLimb(g, x0, y0, x1, y1, w0, w1, bend, seed) {
    K.limb(g, x0, y0, x1, y1, w0, w1, bend, { tint: "rgba(236,232,222,.84)", scale: 0.5 });
    const R = K.rnd(seed), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    for (let i = 0; i < L / 3.2; i++) {
      const u = 0.05 + R() * 0.9, b = 4 * u * (1 - u) * bend, cx = x0 + dx * u + nx * b, cy = y0 + dy * u + ny * b, w = (w0 + (w1 - w0) * u) * 0.4 * (R() - 0.5) * 1.6, len = 0.8 + R() * 1.6;
      K.line(g, cx + nx * w - dx / L * len * 0.5, cy + ny * w - dy / L * len * 0.5, cx + nx * w + nx * len * 0.5, cy + ny * w + ny * len * 0.5, "rgba(30,24,22,.7)", 0.6 + R() * 0.4);
    }
  }
  // a hanging cord with a glowing seed-lantern (the glow pulses in anim)
  function seedLamp(g, x, y, cordTop, c = "#ffe8a0") {
    K.line(g, x, cordTop, x, y - 2, "rgba(40,28,14,.85)", 0.55);
    K.poly(g, [[x - 1.8, y - 1.4], [x, y - 3.2], [x + 1.8, y - 1.4]], "#4a3a1a", OUT, 0.4);
    const gr = g.createRadialGradient(x - 0.6, y - 0.4, 0, x, y + 0.4, 2.4); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.5, c); gr.addColorStop(1, K.shade(c, -0.35));
    K.ellipse(g, x, y + 0.5, 1.8, 2.3, gr, OUT, 0.45);
  }
  // a woven cloth swag in the owner's colour hanging between two points
  function swag(g, x0, y0, x1, y1, sag, col) {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my + sag, x1, y1); g.quadraticCurveTo(mx, my + sag * 1.9, x0, y0); g.closePath();
    const gr = g.createLinearGradient(0, my, 0, my + sag * 1.5); gr.addColorStop(0, K.shade(col, 0.15)); gr.addColorStop(1, K.shade(col, -0.35));
    g.fillStyle = gr; g.fill(); g.strokeStyle = K.alpha(K.shade(col, -0.7), 0.85); g.lineWidth = 0.6; g.stroke();
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my + sag * 1.5, x1, y1); g.strokeStyle = "rgba(240,220,160,.45)"; g.lineWidth = 0.4; g.stroke();
  }
  // a pointed arch path (gothic), base y, from x0 to x1, apex at ay
  function archPath(g, x0, x1, by, ay, spring) {
    const cx = (x0 + x1) / 2, sy = spring == null ? by - (by - ay) * 0.45 : spring;
    g.beginPath(); g.moveTo(x0, by); g.lineTo(x0, sy); g.quadraticCurveTo(x0, ay + (sy - ay) * 0.25, cx, ay); g.quadraticCurveTo(x1, ay + (sy - ay) * 0.25, x1, sy); g.lineTo(x1, by); g.closePath();
  }
  // a point on a cubic bezier P = [p0, c1, c2, p1]
  function bez(P, u) {
    const a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3;
    return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]];
  }
  // a tapering limb along a cubic curve: bark (or a flat fill such as bone), lit on its upper-left edge, shaded on
  // the other, outlined. Returns the outline polygon (for clipping detail into it).
  function cLimb(g, P, w0, w1, o = {}) {
    const n = o.n || 26, A = [], B = [], C = [], W = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = bez(P, u), q0 = bez(P, Math.max(0, u - 0.01)), q1 = bez(P, Math.min(1, u + 0.01));
      let tx = q1[0] - q0[0], ty = q1[1] - q0[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const w = (w0 + (w1 - w0) * Math.pow(u, o.taper || 1)) * (1 + (o.knot ? 0.12 * Math.sin(u * 17 + o.knot) : 0));
      A.push([p[0] - ty * w / 2, p[1] + tx * w / 2]); B.push([p[0] + ty * w / 2, p[1] - tx * w / 2]); C.push([p, -ty, tx]); W.push(w);
    }
    const pts = A.concat(B.slice().reverse());
    g.save(); K.poly(g, pts); g.clip();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    g.fillStyle = o.fill || K.pat(g, o.mat || "bark", o.scale || 0.55, P[0][0], P[0][1]); g.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    if (o.tint) { g.fillStyle = o.tint; g.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2); }
    if (o.grain) K.detail(g, x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2, o.grain, { scale: o.grainScale || 0.35, a: o.grainA || 0.85, ox: P[0][0], oy: P[0][1] });
    // light on the side facing up-left, shade on the other, segment by segment
    for (let i = 0; i < n; i++) {
      const [[px, py], nx, ny] = C[i], [[qx, qy]] = C[i + 1], lit = (nx * -0.6 + ny * -0.8) > 0 ? 1 : -1, w = W[i];
      g.lineCap = "butt";
      g.beginPath(); g.moveTo(px + lit * nx * w * 0.3, py + lit * ny * w * 0.3); g.lineTo(qx + lit * nx * w * 0.3, qy + lit * ny * w * 0.3); g.strokeStyle = o.lit || "rgba(255,236,200,.24)"; g.lineWidth = w * 0.32; g.stroke();
      g.beginPath(); g.moveTo(px - lit * nx * w * 0.32, py - lit * ny * w * 0.32); g.lineTo(qx - lit * nx * w * 0.32, qy - lit * ny * w * 0.32); g.strokeStyle = o.dark || "rgba(8,4,2,.42)"; g.lineWidth = w * 0.4; g.stroke();
    }
    g.restore();
    K.poly(g, pts, null, o.out || DARKOUT, o.lw || 0.9);
    return pts;
  }
  // an ogee spire roofed in leaf scales (the Glade's towers), on a ring at (cx, y), radius r, rising h
  function leafSpire(g, cx, y, r, h, pal, seed) {
    const ry = r * 0.4;
    const path = () => { g.beginPath(); g.moveTo(cx - r, y); g.bezierCurveTo(cx - r * 1.25, y - h * 0.42, cx - r * 0.1, y - h * 0.62, cx, y - h); g.bezierCurveTo(cx + r * 0.1, y - h * 0.62, cx + r * 1.25, y - h * 0.42, cx + r, y); g.ellipse(cx, y, r, ry, 0, 0, Math.PI); g.closePath(); };
    path(); g.fillStyle = pal[1]; g.fill();
    g.save(); path(); g.clip();
    const R = K.rnd(seed), rows = Math.round(h / 2.6);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, yy = y - h + v * (h + ry * 0.8), n = Math.round(r * 1.4);
      for (let i = 0; i <= n; i++) {
        const xx = cx - r * 1.25 + (2.5 * r) * (i + (j % 2) * 0.5) / n, lk = (cx - xx) / r * 0.45 + (1 - v) * 0.55 + 0.3;
        const ci = Math.max(0, Math.min(pal.length - 1, Math.round(lk * (pal.length - 1) + (R() - 0.5) * 1.2)));
        g.save(); g.translate(xx, yy); g.rotate((xx - cx) / r * 0.35);
        g.beginPath(); g.moveTo(0, -2.4); g.quadraticCurveTo(2, 0, 0, 2.6); g.quadraticCurveTo(-2, 0, 0, -2.4); g.fillStyle = pal[ci]; g.fill();
        g.strokeStyle = "rgba(14,22,8,.4)"; g.lineWidth = 0.35; g.stroke(); g.restore();
      }
    }
    const gr = g.createLinearGradient(cx - r, 0, cx + r, 0); gr.addColorStop(0, "rgba(255,250,210,.22)"); gr.addColorStop(0.4, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)");
    g.fillStyle = gr; g.fillRect(cx - r * 1.3, y - h, r * 2.6, h + ry + 1);
    const gv = g.createLinearGradient(0, y - h, 0, y + ry); gv.addColorStop(0, "rgba(255,250,200,.18)"); gv.addColorStop(0.7, "rgba(0,0,0,0)"); gv.addColorStop(1, "rgba(0,0,0,.35)");
    g.fillStyle = gv; g.fillRect(cx - r * 1.3, y - h, r * 2.6, h + ry + 1);
    g.restore(); path(); g.strokeStyle = "rgba(14,22,8,.85)"; g.lineWidth = 0.9; g.stroke();
    return y - h;
  }
  // grass tufts and tiny glowing flowers scattered in a rect (static)
  function scatterTufts(g, x0, y0, w, h, n, seed) { const R = K.rnd(seed); for (let i = 0; i < n; i++) K.tuft(g, x0 + R() * w, y0 + R() * h, 2 + R() * 2.5, R); }

  // ============================================ Lanternshroom (2x2) ============================================
  // One enormous mushroom grown into a dwelling: a pale fibrous stem with a round door and windows, a frilled
  // ring, and a vast indigo cap freckled with glowing spots whose gills shed cyan light on the plot. Seed-lanterns
  // hang from the rim; little glowing toadstools cluster round the mossy root-foot; the owner's sash is tied round
  // the stem. The light pulses slowly; spores drift up from the cap.
  const LS = { N: 64, cx: 32, rimY: 15, rx: 31, ry: 9.5, h: 27, lamps: [[7, 9], [19, 13], [45, 13], [57, 9]] };
  LS.spots = (() => {
    const R = K.rnd(77), out = [];
    for (let i = 0; i < 17; i++) {
      const u = (R() * 2 - 1) * 0.85, v = R() * 0.8, hgt = LS.h * (1 - u * u) * 0.95;
      const x = LS.cx + u * LS.rx * (0.95 - v * 0.25), y = LS.rimY + LS.ry * Math.sqrt(1 - u * u) * (0.75 - v) - hgt * (0.2 + v * 0.85);
      out.push([x, y, 1 + R() * 1.6 * (1 - Math.abs(u) * 0.5)]);
    }
    return out;
  })();
  const rimAt = (x) => LS.rimY + LS.ry * Math.sqrt(Math.max(0, 1 - ((x - LS.cx) / LS.rx) ** 2));
  function lsBody(g, col, s) {
    const N = LS.N, { cx, rimY, rx, ry, h } = LS; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // the cap's cyan light pooled on the ground, and the cap's cast shadow
    const gl = g.createRadialGradient(cx, 44, 2, cx, 44, 30); gl.addColorStop(0, "rgba(120,240,220,.28)"); gl.addColorStop(1, "rgba(120,240,220,0)");
    K.ellipse(g, cx, 44, 30, 16, gl);
    K.ellipse(g, cx + 15, 50, 25, 8, "rgba(6,10,4,.3)");
    // roots and a mossy mound at the foot
    for (const [x1, y1, b] of [[6, 58, -3], [58, 58, 3], [14, 46, -2], [52, 47, 2], [24, 62, -1], [42, 62, 1]]) K.limb(g, cx + (x1 < cx ? -5 : 5), 52, x1, y1, 4.5, 1.2, b, { scale: 0.4, tint: "rgba(230,220,200,.35)" });
    g.save(); g.beginPath(); g.ellipse(cx, 53, 16, 5.5, 0, 0, TAU); g.fillStyle = K.pat(g, "moss", 0.6); g.fill();
    const mg = g.createRadialGradient(cx - 6, 50, 0, cx, 53, 16); mg.addColorStop(0, "rgba(220,255,170,.3)"); mg.addColorStop(1, "rgba(0,10,0,.4)"); g.fillStyle = mg; g.fill(); g.strokeStyle = "rgba(14,22,8,.8)"; g.lineWidth = 0.7; g.stroke(); g.restore();
    // toadstools behind the stem
    K.mushroom(g, 14, 45, 3, 4.5, "#8a5ad0", "#b090ff"); K.mushroom(g, 51, 44, 2.6, 4, "#4ab8c8", "#80f0ff");
    // ---- the stem: pale, fibrous, flaring at the foot and under the cap ----
    const stem = () => { g.beginPath(); g.moveTo(cx - 12, 54); g.bezierCurveTo(cx - 6, 51, cx - 6.5, 38, cx - 6.5, 30); g.bezierCurveTo(cx - 6.5, 24, cx - 8, 19, cx - 9.5, 15); g.lineTo(cx + 9.5, 15); g.bezierCurveTo(cx + 8, 19, cx + 6.5, 24, cx + 6.5, 30); g.bezierCurveTo(cx + 6.5, 38, cx + 6, 51, cx + 12, 54); g.quadraticCurveTo(cx, 57, cx - 12, 54); g.closePath(); };
    stem(); const sg = g.createLinearGradient(cx - 10, 0, cx + 10, 0); sg.addColorStop(0, "#f6efdc"); sg.addColorStop(0.35, "#e2d6c0"); sg.addColorStop(0.75, "#a89890"); sg.addColorStop(1, "#5e5060"); g.fillStyle = sg; g.fill();
    g.save(); stem(); g.clip();
    K.detail(g, cx - 13, 13, 26, 44, "fibre", { scale: 0.45, a: 0.85 });
    for (let i = 0; i < 16; i++) { const x = cx - 9 + i * 1.2 + K.hash(i, 1, 9); g.beginPath(); g.moveTo(x * 1.0 + (x - cx) * 0.4, 55); g.bezierCurveTo(x, 40, x - (x - cx) * 0.12, 28, x + (x - cx) * 0.25, 14); g.strokeStyle = i % 3 ? "rgba(120,100,110,.22)" : "rgba(255,255,245,.3)"; g.lineWidth = 0.5; g.stroke(); }
    const sv = g.createLinearGradient(0, 15, 0, 24); sv.addColorStop(0, "rgba(40,120,130,.55)"); sv.addColorStop(1, "rgba(40,120,130,0)"); g.fillStyle = sv; g.fillRect(cx - 12, 15, 24, 9);   // cyan cast from the gills
    // glowing veins up the stem (pulse in anim)
    for (const [x0, ph] of [[cx - 3.5, 0], [cx + 3, 2]]) { g.beginPath(); for (let y = 52; y > 16; y -= 2) g.lineTo(x0 + Math.sin(y * 0.25 + ph) * 1.2, y); g.strokeStyle = "rgba(120,255,230,.25)"; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = "rgba(210,255,245,.6)"; g.lineWidth = 0.45; g.stroke(); }
    g.restore(); stem(); g.strokeStyle = OUT; g.lineWidth = 0.9; g.stroke();
    // the owner's sash tied round the stem, its tails hanging
    g.beginPath(); g.ellipse(cx, 41, 7.2, 2.2, 0, 0, Math.PI); g.strokeStyle = K.shade(col, -0.6); g.lineWidth = 3.4; g.stroke(); g.strokeStyle = col; g.lineWidth = 2.4; g.stroke();
    g.beginPath(); g.ellipse(cx, 40.6, 7.2, 2.2, 0, 0.2, Math.PI * 0.8); g.strokeStyle = K.alpha("#ffffff", 0.3); g.lineWidth = 0.5; g.stroke();
    K.poly(g, [[cx + 4, 42.5], [cx + 6.5, 42.6], [cx + 7.4, 49], [cx + 5.8, 48], [cx + 4.8, 49.6]], K.shade(col, -0.15), K.shade(col, -0.65), 0.5);
    K.poly(g, [[cx + 3, 42.8], [cx + 4.6, 42.8], [cx + 3.8, 47.6], [cx + 2.8, 46.8], [cx + 1.8, 47.8]], col, K.shade(col, -0.65), 0.5);
    // round door and windows
    g.beginPath(); g.moveTo(cx - 4.5, 54.5); g.lineTo(cx - 4.5, 49); g.arc(cx, 49, 4.5, Math.PI, 0); g.lineTo(cx + 4.5, 54.5); g.closePath(); g.fillStyle = "#3a2414"; g.fill();
    g.save(); g.clip(); const dg = g.createLinearGradient(0, 44, 0, 55); dg.addColorStop(0, "#fff0b8"); dg.addColorStop(1, "#d07a30"); g.fillStyle = dg; g.fillRect(cx - 4, 44.5, 8, 10); g.restore();
    g.strokeStyle = "#5a3a1e"; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = "rgba(255,220,170,.3)"; g.lineWidth = 0.4; g.stroke();
    K.ellipse(g, cx, 55.4, 6, 1.6, "#8a6a44", OUT, 0.5);
    for (const [wx, wy, wr] of [[cx - 2.8, 34, 1.9], [cx + 2.4, 25.5, 1.6]]) {
      K.circle(g, wx, wy, wr + 0.9, "#6a4a2a", OUT, 0.5);
      const wg = g.createRadialGradient(wx - 0.4, wy - 0.4, 0, wx, wy, wr); wg.addColorStop(0, "#fff4c0"); wg.addColorStop(1, "#e08a3a"); K.circle(g, wx, wy, wr, wg);
      K.line(g, wx - wr, wy, wx + wr, wy, "rgba(90,50,20,.6)", 0.35); K.line(g, wx, wy - wr, wx, wy + wr, "rgba(90,50,20,.6)", 0.35);
    }
    // the ring (annulus): a frilled skirt round the upper stem
    g.beginPath(); g.ellipse(cx, 21, 8.6, 2.8, 0, Math.PI, 0); for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI, x = cx + Math.cos(a) * 8.6, y = 21 + Math.sin(a) * 2.8 + 2.6 + (i % 2) * 1.1; g.lineTo(x, y); } g.closePath();
    const ag = g.createLinearGradient(cx - 9, 0, cx + 9, 0); ag.addColorStop(0, "#fbf6ea"); ag.addColorStop(0.5, "#d8ccbc"); ag.addColorStop(1, "#7e7080"); g.fillStyle = ag; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.6; g.stroke();
    for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; K.line(g, cx + Math.cos(a) * 8, 21 + Math.sin(a) * 2.6, cx + Math.cos(a) * 8.4, 21 + Math.sin(a) * 2.6 + 3, "rgba(90,70,80,.35)", 0.4); }
    // ---- the gills, a glowing crescent under the front rim ----
    g.beginPath(); g.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI); g.ellipse(cx, rimY + 1.5, rx * 0.9, ry + 3.4, 0, Math.PI, 0, true); g.closePath();
    const gg = g.createLinearGradient(0, rimY, 0, rimY + ry + 4); gg.addColorStop(0, "#d8fff6"); gg.addColorStop(0.5, "#5ad8d0"); gg.addColorStop(1, "#1a6a78"); g.fillStyle = gg; g.fill();
    g.save(); g.clip(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI; K.line(g, cx + Math.cos(a) * rx * 0.3, rimY + Math.sin(a) * 4, cx + Math.cos(a) * rx * 1.02, rimY + Math.sin(a) * (ry + 4), "rgba(10,60,70,.45)", 0.45); } g.restore();
    g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    // ---- the cap ----
    const cap = () => { g.beginPath(); g.moveTo(cx - rx, rimY); g.bezierCurveTo(cx - rx * 1.02, rimY - h * 0.75, cx - rx * 0.55, rimY - h * 1.12, cx, rimY - h * 1.12); g.bezierCurveTo(cx + rx * 0.55, rimY - h * 1.12, cx + rx * 1.02, rimY - h * 0.75, cx + rx, rimY); g.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI); g.closePath(); };
    cap(); const cg = g.createRadialGradient(cx - 10, rimY - h * 0.8, 1, cx + 2, rimY - h * 0.3, rx * 1.15);
    cg.addColorStop(0, "#9a7ce0"); cg.addColorStop(0.35, "#5e3ea8"); cg.addColorStop(0.75, "#34206e"); cg.addColorStop(1, "#1a1040"); g.fillStyle = cg; g.fill();
    g.save(); cap(); g.clip();
    // radial streaks from the crown to the rim
    for (let i = 0; i <= 26; i++) { const u = -1 + 2 * i / 26; g.beginPath(); g.moveTo(cx + u * 3, rimY - h * 1.05); g.quadraticCurveTo(cx + u * rx * 0.85, rimY - h * 0.7 * (1 - u * u * 0.4), cx + u * rx, rimY + ry * Math.sqrt(1 - u * u)); g.strokeStyle = i % 2 ? "rgba(20,10,50,.28)" : "rgba(190,160,255,.13)"; g.lineWidth = 0.6; g.stroke(); }
    // a teal flush toward the rim, lighter lip
    const rg = g.createLinearGradient(0, rimY - h * 0.4, 0, rimY + ry); rg.addColorStop(0, K.alpha(col, 0)); rg.addColorStop(1, K.alpha(K.mix(col, "#40d8d0", 0.25), 0.62)); g.fillStyle = rg; g.fillRect(cx - rx, rimY - h * 0.4, rx * 2, h);
    // spots: pale, glowing, with a dark ring
    for (const [x, y, r] of LS.spots) { K.ellipse(g, x + 0.3, y + 0.4, r + 0.5, r * 0.7 + 0.4, "rgba(10,6,30,.45)"); const sp = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); sp.addColorStop(0, "#ffffff"); sp.addColorStop(0.5, "#b8fff0"); sp.addColorStop(1, "#40c8c0"); K.ellipse(g, x, y, r, r * 0.7, sp); }
    // the crown's sheen
    const hl = g.createRadialGradient(cx - 11, rimY - h * 0.85, 0, cx - 11, rimY - h * 0.85, 13); hl.addColorStop(0, "rgba(255,250,255,.4)"); hl.addColorStop(1, "rgba(255,250,255,0)"); g.fillStyle = hl; g.fillRect(cx - rx, rimY - h * 1.2, rx * 2, h);
    g.restore();
    cap(); g.strokeStyle = "rgba(14,8,26,.9)"; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.ellipse(cx, rimY, rx - 0.6, ry - 0.6, 0, 0.1, Math.PI - 0.1); g.strokeStyle = K.alpha(K.shade(col, 0.35), 0.9); g.lineWidth = 1.6; g.stroke(); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 0.5; g.stroke();
    // seed-lanterns hanging from the rim
    for (const [lx, dy] of LS.lamps) seedLamp(g, lx, rimAt(lx) + dy, rimAt(lx) - 0.5, lx % 2 ? K.mix("#a8fff0", col, 0.7) : "#ffe6a0");
    // toadstools in front
    K.mushroom(g, 9, 55, 2.8, 4, col, K.alpha(col, 0.8)); K.mushroom(g, 13, 58.5, 1.9, 2.8, K.shade(col, 0.25));
    K.mushroom(g, 52, 57, 2.8, 4.2, col, K.alpha(col, 0.8)); K.mushroom(g, 56.5, 54, 1.9, 2.6, K.shade(col, 0.25)); K.mushroom(g, 47, 59.5, 1.7, 2.2, col);
    fern(g, 4, 50, 8, -2.4, "#5e8e38"); fern(g, 60, 50, 8, -0.7, "#5e8e38");
    g.restore();
  }
  function lsAnim(g, col, s, t, x, smoke) {
    const N = LS.N, k = s / N, { cx, rimY, rx, ry } = LS, w = isWork(x); g.scale(k, k);
    const p = 0.5 + 0.5 * Math.sin(t * 1.3);
    K.glow(g, cx, rimY + 18, 44 + p * 4, K.mix("#70f0e0", col, 0.7), 0.2 + 0.08 * p);
    for (let i = -2; i <= 2; i++) K.glow(g, cx + i * 11, rimY + ry * Math.sqrt(1 - (i * 11 / rx) ** 2) + 1.5, 9, K.mix("#80fff0", col, 0.75), 0.4 + 0.15 * p);
    LS.spots.forEach(([sx, sy, r], i) => { const a = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.7); K.glow(g, sx, sy, r * 3.2, "#a0fff0", 0.35 * a); });
    for (const [lx, dy] of LS.lamps) K.glow(g, lx, rimAt(lx) + dy + 0.5, 6 + Math.sin(t * 2.3 + lx) * 0.6, lx % 2 ? K.mix("#a0fff0", col, 0.7) : "#ffd880", 0.5);
    K.glow(g, cx, 50, 8 + Math.sin(t * 3) * 0.5, "#ffc070", 0.35);
    // spores drifting up off the cap (thicker while it works)
    motes(g, t, w ? 14 : 8, cx - 26, -24, 52, 34, ["#a0fff0", "#d8c0ff", "#fff0b0"], w ? 1.8 : 1, 3);
  }
  K.def("lanternshroom", { body: lsBody, anim: lsAnim });

  // ============================================ Bloom Bulb (1x1) ============================================
  // A seed-bulb sown in a rosette of broad leaves: a translucent rose-violet onion whose light beats through the skin
  // like a heart, ribbed with glowing veins, its tip a furled bud in the owner's colour. Pale root-threads spread
  // the Bloom into the moss round it.
  const BB = { N: 32 };
  const bulbPath = (g, cx, by, sc) => { g.beginPath(); g.moveTo(cx, by - 23 * sc); g.bezierCurveTo(cx + 1.4 * sc, by - 17 * sc, cx + 8 * sc, by - 15 * sc, cx + 7.8 * sc, by - 7.5 * sc); g.bezierCurveTo(cx + 7.6 * sc, by - 2 * sc, cx + 3.5 * sc, by, cx, by); g.bezierCurveTo(cx - 3.5 * sc, by, cx - 7.6 * sc, by - 2 * sc, cx - 7.8 * sc, by - 7.5 * sc); g.bezierCurveTo(cx - 8 * sc, by - 15 * sc, cx - 1.4 * sc, by - 17 * sc, cx, by - 23 * sc); g.closePath(); };
  function leafBlade(g, x, y, L, ang, wd, c0, c1) {
    g.save(); g.translate(x, y); g.scale(1, 0.62); g.rotate(ang);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, -wd, L, 0); g.quadraticCurveTo(L * 0.45, wd, 0, 0); g.closePath();
    const gr = g.createLinearGradient(0, -wd, 0, wd); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fill();
    // a waxy mottle and fine side veins running out from the midrib toward the tip
    g.save(); g.clip(); K.detail(g, 0, -wd, L, wd * 2, "mottle", { scale: 0.7, a: 0.8, ox: x + ang * 7 });
    for (let i = 1; i < 6; i++) { const u = i / 6 * L * 0.85, h = wd * 0.75 * Math.sin(Math.PI * (u + 1) / (L + 1)); for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(u, 0); g.quadraticCurveTo(u + 1.2, sd * h * 0.5, u + 2.4, sd * h); g.strokeStyle = "rgba(10,20,6,.28)"; g.lineWidth = 0.3; g.stroke(); } }
    g.restore();
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.45, -wd, L, 0); g.quadraticCurveTo(L * 0.45, wd, 0, 0); g.closePath();
    g.strokeStyle = "rgba(14,22,8,.85)"; g.lineWidth = 0.6; g.stroke();
    K.line(g, 1, 0, L * 0.9, 0, "rgba(220,255,180,.35)", 0.4);
    g.restore();
  }
  function bulbBody(g, col, s) {
    const N = BB.N, cx = 16, by = 25; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // bloom spreading: a ring of pale moss and glowing root threads
    for (const [rx, ry, a] of [[13, 7, 0.22], [10, 5.4, 0.25], [7, 3.8, 0.3]]) { g.save(); g.globalAlpha = a; K.ellipse(g, cx, by, rx, ry, K.pat(g, "moss", 0.6, cx, by)); g.restore(); }
    const bg = g.createRadialGradient(cx, by, 2, cx, by, 15); bg.addColorStop(0, "rgba(190,255,170,.35)"); bg.addColorStop(1, "rgba(190,255,170,0)"); K.ellipse(g, cx, by, 15, 8, bg);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.4, L = 10 + K.hash(i, 1, 5) * 4; g.beginPath(); g.moveTo(cx, by); g.quadraticCurveTo(cx + Math.cos(a + 0.4) * L * 0.6, by + Math.sin(a + 0.4) * L * 0.35, cx + Math.cos(a) * L, by + Math.sin(a) * L * 0.5); g.strokeStyle = "rgba(220,255,200,.45)"; g.lineWidth = 0.55; g.stroke(); K.circle(g, cx + Math.cos(a) * L, by + Math.sin(a) * L * 0.5, 0.7, "#e8ffd0"); }
    K.ellipse(g, cx + 5, by + 1.5, 8, 2.6, "rgba(6,10,4,.32)");
    // the rosette: back leaves, then the bulb, then front leaves; alternate blades flushed with the owner's colour
    const leaves = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; leaves.push([a, i % 2 ? K.mix("#5c8a32", col, 0.85) : K.mix("#5c8a32", col, 0.25), i % 2 ? K.mix("#2e4a1a", col, 0.6) : K.mix("#2e4a1a", col, 0.2)]); }
    for (const [a, c0, c1] of leaves) if (Math.sin(a) < 0.1) leafBlade(g, cx, by - 1, 11, a, 3.6, K.shade(c0, 0.15), c1);
    // the bulb
    bulbPath(g, cx, by, 1);
    const gr = g.createRadialGradient(cx - 1.5, by - 9, 0.5, cx, by - 8, 11); gr.addColorStop(0, "#ffe6f6"); gr.addColorStop(0.35, K.mix("#d890c8", col, 0.55)); gr.addColorStop(0.75, K.mix("#8a4a88", col, 0.5)); gr.addColorStop(1, "#3a1a3e"); g.fillStyle = gr; g.fill();
    g.save(); bulbPath(g, cx, by, 1); g.clip();
    // the papery skin: soft blotches and fine strings running from root to tip, under the ribs
    K.detail(g, cx - 8, by - 24, 16, 25, "mottle", { scale: 0.9, a: 1 });
    K.detail(g, cx - 8, by - 24, 16, 25, "mottle", { scale: 0.5, a: 0.3, mode: "multiply", ox: cx + 5 });
    K.detail(g, cx - 8, by - 24, 16, 25, "fibre", { scale: 0.7, a: 0.7, sy: 1.1 });
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx, by - 23); g.bezierCurveTo(cx + k * 1.2, by - 17, cx + k * 3.6, by - 13, cx + k * 3.4, by - 6); g.quadraticCurveTo(cx + k * 2.6, by - 1, cx + k * 0.6, by); g.strokeStyle = "rgba(60,20,60,.45)"; g.lineWidth = 0.6; g.stroke(); }
    const sh = g.createLinearGradient(cx - 8, 0, cx + 8, 0); sh.addColorStop(0, "rgba(255,240,250,.25)"); sh.addColorStop(0.5, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(20,0,20,.45)"); g.fillStyle = sh; g.fillRect(cx - 8, by - 24, 16, 25);
    K.line(g, cx - 4.8, by - 12, cx - 3, by - 17, "rgba(255,255,255,.55)", 0.9);
    g.restore(); bulbPath(g, cx, by, 1); g.strokeStyle = "rgba(30,10,30,.9)"; g.lineWidth = 0.8; g.stroke();
    // the furled bud at the tip, in the owner's colour
    for (const [dx, a] of [[-1.3, -0.35], [1.3, 0.35], [0, 0]]) { g.save(); g.translate(cx + dx * 0.4, by - 20.5); g.rotate(a); g.beginPath(); g.moveTo(0, 1.5); g.quadraticCurveTo(-2, -1.5, 0, -5); g.quadraticCurveTo(2, -1.5, 0, 1.5); const pg = g.createLinearGradient(-2, 0, 2, 0); pg.addColorStop(0, K.shade(col, 0.35)); pg.addColorStop(1, K.shade(col, -0.35)); g.fillStyle = pg; g.fill(); g.strokeStyle = K.shade(col, -0.7); g.lineWidth = 0.5; g.stroke(); g.restore(); }
    // front leaves
    for (const [a, c0, c1] of leaves) if (Math.sin(a) >= 0.1) leafBlade(g, cx, by - 1, 10.5, a, 3.6, K.shade(c0, 0.1), c1);
    // a dew drop
    K.circle(g, cx + 6.5, by + 3.2, 0.7, "rgba(220,250,255,.85)", OUT, 0.3);
    g.restore();
  }
  function bulbAnim(g, col, s, t) {
    const N = BB.N, k = s / N, cx = 16, by = 25; g.scale(k, k);
    const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 3), 2);
    K.glow(g, cx, by - 9, 11 + beat * 3, K.mix("#ffa0e0", col, 0.7), 0.4 + 0.3 * beat);
    K.glow(g, cx, by - 8, 4 + beat * 1.5, "#fff0ff", 0.35 + 0.3 * beat);
    // veins brighten with each beat
    g.save(); bulbPath(g, cx, by, 1); g.clip();
    for (const k2 of [-1.5, 0.5, 1.8]) { g.beginPath(); g.moveTo(cx + k2 * 0.6, by - 1); g.bezierCurveTo(cx + k2 * 3, by - 5, cx + k2 * 3.2, by - 12, cx + k2 * 0.8, by - 19); g.strokeStyle = `rgba(170,255,230,${0.35 + 0.55 * beat})`; g.lineWidth = 0.7; g.stroke(); }
    g.restore();
    // a breathing membrane
    g.save(); g.translate(cx, by); g.scale(1 + 0.05 * beat, 1 + 0.04 * beat); g.translate(-cx, -by); bulbPath(g, cx, by, 1); g.strokeStyle = `rgba(255,200,240,${0.25 + 0.35 * beat})`; g.lineWidth = 0.6; g.stroke(); g.restore();
    K.glow(g, cx, by - 22, 4, col, 0.3 + 0.2 * beat);
    motes(g, t, 3, cx - 9, by - 26, 18, 22, ["#e8ffc0", "#ffd0f0"], 1, 11);
  }
  K.def("bulb", { body: bulbBody, anim: bulbAnim });

  // ============================================ Glade Court (3x3) ============================================
  // A small forest palace: two great trunks rise and braid into a pointed gothic arch walled with living lattice, a
  // rose window of leaf tracery over a tall glowing door, and a spire of golden leaf-scales above. Two tower-trees
  // with their own spires flank it, joined by bough bridges hung with seed-lanterns. In front, the warriors' yard: a
  // straw butt with arrows, a rack of thornspears and bows, the owner's banners. While it trains, arrows fly to the
  // butt and a warrior of light takes shape in the door.
  const GL = { N: 96, lamps: [[26, 47], [70, 47], [10, 52], [86, 52]], finials: [[48, -15], [17, 2], [79, 2]], target: [83, 80] };
  function gladeBody(g, col, s) {
    const N = GL.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // a bough stroked in bark along the current path, darkened toward `c` so it keeps its old tone
    const barkStroke = (w, c, sc = 0.4) => { g.strokeStyle = K.pat(g, "bark", sc, 0, 0); g.lineWidth = w; g.stroke(); g.strokeStyle = K.alpha(c, 0.5); g.stroke(); };
    // the drill yard: trampled earth in front
    for (const [rx, ry, a] of [[32, 8, 0.18], [25, 6.4, 0.2], [17, 4.6, 0.22]]) { g.save(); g.globalAlpha = a; K.ellipse(g, 48, 86, rx, ry, K.pat(g, "earth", 0.5, 0, 0)); g.restore(); }
    const yg = g.createRadialGradient(48, 86, 2, 48, 86, 34); yg.addColorStop(0, "rgba(170,140,100,.5)"); yg.addColorStop(1, "rgba(170,140,100,0)"); K.ellipse(g, 48, 86, 36, 9, yg);
    for (let i = 0; i < 10; i++) { const x = 22 + K.hash(i, 2, 61) * 52, y = 82 + K.hash(i, 3, 61) * 8; K.line(g, x, y, x + 3, y + 0.6, "rgba(60,40,20,.25)", 0.6); }
    // shadows
    K.ellipse(g, 70, 72, 34, 12, "rgba(6,10,4,.3)");
    K.castEllipse(g, 17, 68, 10, 4, 60, 0.22); K.castEllipse(g, 79, 68, 10, 4, 60, 0.22);
    // a dark hedge of foliage behind
    for (const [x, y, rx, ry, sd] of [[30, 30, 16, 9, 1], [66, 30, 16, 9, 2], [48, 36, 18, 8, 3]]) K.foliage(g, x, y, rx, ry, { seed: sd * 31, pal: ["#16280e", "#223a14", "#33521c", "#4a6a28", "#6a8a34"], leaf: 2 });
    // ---- the central spire: golden leaf-scales on boughs, a crystal finial ----
    K.leafDome(g, 48, 26, 15, 40, { seed: 11, pal: GOLD });
    for (const k of [-0.6, 0, 0.6]) { g.beginPath(); g.moveTo(48 + k * 15, 28); g.quadraticCurveTo(48 + k * 13, 4, 48 + k * 2, -9); barkStroke(1.6, "#3a2614", 0.3); g.strokeStyle = "rgba(255,220,170,.3)"; g.lineWidth = 0.5; g.stroke(); }
    // ---- tower-trees at the back corners ----
    for (const [cx, fl] of [[17, -1], [79, 1]]) {
      K.trunk(g, cx, 70, 13, 46, { top: 9, scale: 0.6 });
      // twisted ridges
      g.save(); g.beginPath(); g.rect(cx - 12, 24, 24, 46); g.clip();
      for (const ph of [0, 2.1, 4.2]) { g.beginPath(); for (let y = 68; y > 24; y -= 2) g.lineTo(cx + Math.sin(y * 0.12 + ph) * 4.5, y); g.strokeStyle = "rgba(20,12,6,.35)"; g.lineWidth = 0.8; g.stroke(); }
      g.restore();
      // a round moon window and a twig balcony
      K.circle(g, cx - fl * 0.5, 47, 4.4, "#3a2614", OUT, 0.6);
      const mg = g.createRadialGradient(cx - 1, 46, 0, cx, 47, 3.6); mg.addColorStop(0, "#fff0b8"); mg.addColorStop(1, "#d07a30"); K.circle(g, cx - fl * 0.5, 47, 3.4, mg);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; K.line(g, cx - fl * 0.5, 47, cx - fl * 0.5 + Math.cos(a) * 3.4, 47 + Math.sin(a) * 3.4, "rgba(60,36,16,.8)", 0.5); }
      g.beginPath(); g.arc(cx - fl * 0.5, 47, 4, 0, TAU); barkStroke(1.1, "#7a5a3a", 0.3);
      g.beginPath(); g.ellipse(cx, 53, 8, 2.4, 0, 0, Math.PI); barkStroke(1.4, "#4a3220", 0.3);
      for (let i = -3; i <= 3; i++) { const x = cx + i * 2.4; const y = 53 + Math.sqrt(Math.max(0, 1 - (i / 3.4) ** 2)) * 2.4; K.line(g, x, y, x, y - 3, "#6a4a2c", 0.6); }
      K.line(g, cx - 8, 50.5, cx + 8, 50.5, "#6a4a2c", 0.8);
      // the tower's spire
      K.leafDome(g, cx, 28, 10, 28, { seed: cx * 5, pal: GOLD });
      for (const k of [-0.6, 0.6]) { g.beginPath(); g.moveTo(cx + k * 10, 30); g.quadraticCurveTo(cx + k * 8, 12, cx + k * 1.5, 4); barkStroke(1.2, "#3a2614", 0.3); }
      K.crystal(g, cx, 5, 6.5, 3, K.mix("#bff8ff", col, 0.6));
      // a team banner from the tower's bough
      K.limb(g, cx + fl * 4, 36, cx + fl * 13, 32, 3, 1.2, fl * -1, { scale: 0.4 });
      K.banner(g, cx + fl * 10 - 3.5, 33.5, 7, 21, col, "leaf");
    }
    K.crystal(g, 48, -9, 9.5, 3.8, K.mix("#d8fcff", col, 0.55));
    // ---- bough bridges from the towers to the hall, hung with seed-lanterns ----
    for (const [x0, x1, fl] of [[23, 36, -1], [73, 60, 1]]) {
      g.beginPath(); g.moveTo(x0, 41); g.quadraticCurveTo((x0 + x1) / 2, 45, x1, 41); barkStroke(2.4, "#3a2614"); g.strokeStyle = "rgba(255,220,170,.3)"; g.lineWidth = 0.6; g.stroke();
      g.beginPath(); g.moveTo(x0, 37.5); g.quadraticCurveTo((x0 + x1) / 2, 41.5, x1, 37.5); g.strokeStyle = "#6a4a2c"; g.lineWidth = 0.7; g.stroke();
      for (let i = 1; i < 5; i++) { const u = i / 5, x = x0 + (x1 - x0) * u, y = 41 + 4 * 2 * u * (1 - u) * 0.9; K.line(g, x, y, x, y - 3.6, "#6a4a2c", 0.5); }
    }
    // ---- the hall: a gothic arch of living lattice between two braided trunks ----
    archPath(g, 32, 64, 80, 22, 52);
    g.save(); g.clip();
    const ig = g.createLinearGradient(0, 22, 0, 80); ig.addColorStop(0, "#2a3a18"); ig.addColorStop(1, "#3a2a16"); g.fillStyle = ig; g.fillRect(30, 20, 36, 62);
    // woven lattice of living withies
    g.save(); g.translate(48, 50); g.rotate(Math.PI / 4); g.globalAlpha = 0.9; g.fillStyle = K.pat(g, "wicker", 0.7, 0, 0); g.fillRect(-46, -46, 92, 92); g.restore();
    for (let i = -12; i < 12; i++) { K.line(g, 48 + i * 4, 20, 48 + i * 4 + 30, 82, "rgba(120,90,50,.3)", 1.3); K.line(g, 48 + i * 4, 20, 48 + i * 4 - 30, 82, "rgba(150,116,66,.3)", 1.3); }
    for (let i = 0; i < 40; i++) { const x = 32 + K.hash(i, 1, 63) * 32, y = 24 + K.hash(i, 2, 63) * 54; g.save(); g.translate(x, y); g.rotate(K.hash(i, 3, 63) * TAU); K.ellipse(g, 0, 0, 1.8, 0.9, ["#4e7a2a", "#6a9a3a", "#86b048", "#b0a83a"][i % 4]); g.restore(); }
    const lg = g.createLinearGradient(32, 0, 64, 0); lg.addColorStop(0, "rgba(255,236,200,.12)"); lg.addColorStop(0.5, "rgba(0,0,0,0)"); lg.addColorStop(1, "rgba(0,0,0,.4)"); g.fillStyle = lg; g.fillRect(30, 20, 36, 62);
    const lv = g.createLinearGradient(0, 22, 0, 80); lv.addColorStop(0, "rgba(0,0,0,.2)"); lv.addColorStop(0.6, "rgba(0,0,0,0)"); lv.addColorStop(1, "rgba(0,0,0,.35)"); g.fillStyle = lv; g.fillRect(30, 20, 36, 62);
    g.restore();
    // rose window of leaf tracery, the owner's colour at its heart
    K.circle(g, 48, 41, 7.4, "#3a2614", OUT, 0.6);
    const rw = g.createRadialGradient(47, 40, 0, 48, 41, 6.4); rw.addColorStop(0, "#fff6c8"); rw.addColorStop(0.6, "#f0b050"); rw.addColorStop(1, "#a85a20"); K.circle(g, 48, 41, 6.4, rw);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.save(); g.translate(48 + Math.cos(a) * 3.4, 41 + Math.sin(a) * 3.4); g.rotate(a); K.ellipse(g, 0, 0, 2.6, 1.1, null, "#5a3a1e", 0.7); g.restore(); }
    K.circle(g, 48, 41, 1.9, col, K.shade(col, -0.6), 0.6); K.circle(g, 47.4, 40.4, 0.6, "rgba(255,255,255,.6)");
    g.beginPath(); g.arc(48, 41, 6.6, 0, TAU); barkStroke(1.3, "#7a5a3a", 0.3);
    // a small lancet above
    archPath(g, 45.5, 50.5, 31, 24, 28); g.fillStyle = "#ffe09a"; g.fill(); g.strokeStyle = "#5a3a1e"; g.lineWidth = 1; g.stroke();
    // the door: tall, pointed, glowing, framed in twisted wood
    archPath(g, 41.5, 54.5, 80, 51, 62);
    g.fillStyle = "#2a1a0c"; g.fill(); g.save(); g.clip(); const dg = g.createLinearGradient(0, 51, 0, 80); dg.addColorStop(0, "#fff0b8"); dg.addColorStop(1, "#d07028"); g.fillStyle = dg; g.fillRect(41, 50, 14, 31); g.restore();
    barkStroke(2.4, "#4a2e16", 0.35); g.strokeStyle = "rgba(255,220,170,.3)"; g.lineWidth = 0.6; g.stroke();
    for (let i = 0; i < 5; i++) { const a = Math.PI + 0.4 + i * 0.58; K.rune(g, 48 + Math.cos(a) * 9.5, 63 + Math.sin(a) * 11, 1.3, "rgba(255,240,170,.85)", 70 + i); }
    // ---- the braided trunks forming the arch ----
    K.limb(g, 31, 82, 47.5, 18, 11, 3.5, -9, { scale: 0.55 });
    K.limb(g, 65, 82, 48.5, 18, 11, 3.5, 9, { scale: 0.55 });
    K.limb(g, 35, 80, 49, 24, 5, 2, -4, { scale: 0.45 });
    K.limb(g, 61, 80, 47, 24, 5, 2, 4, { scale: 0.45 });
    // root flares at the trunks' feet
    for (const [x0, x1, b] of [[28, 18, -2], [34, 40, 1], [68, 78, 2], [62, 56, -1]]) K.limb(g, x0, 80, x1, 86, 6, 1.4, b, { scale: 0.45 });
    // ivy and blossom on the arch
    K.vine(g, 33, 54, 18, -2); K.vine(g, 63, 52, 20, 2);
    for (let i = 0; i < 14; i++) { const u = i / 13, a = Math.PI * (1 + u), x = 48 + Math.cos(a) * 18 * (0.9 + 0.1 * Math.sin(i)), y = 52 + Math.sin(a) * 30 - 2; K.circle(g, x, y, 1, i % 3 ? "#f8e8a0" : "#ffffff"); }
    // banners in the owner's colour on the arch trunks
    K.banner(g, 28.5, 54, 7.5, 23, col, "leaf"); K.banner(g, 60, 54, 7.5, 23, col, "leaf");
    // seed-lanterns hung under the bridges
    for (const [lx, ly] of GL.lamps.slice(0, 2)) seedLamp(g, lx, ly, ly - 5, K.mix("#ffe8a0", col, 0.7));
    // steps of living root
    K.ellipse(g, 48, 82, 10, 2.6, "#6a5030");
    g.save(); g.clip(); g.fillStyle = K.pat(g, "bark", 0.4, 38, 79, 0.2); g.globalAlpha = 0.75; g.fillRect(37, 79, 22, 6); g.restore();
    K.ellipse(g, 48, 82, 10, 2.6, null, OUT, 0.6);
    // the step's cut top: pale heartwood with growth rings and fine grain
    K.ellipse(g, 48, 81.4, 8, 1.8, "#8a6a44");
    g.save(); g.clip(); K.detail(g, 40, 79.4, 16, 4, "mottle", { scale: 0.4, a: 0.7 });
    for (const r of [0.3, 0.55, 0.8]) K.ellipse(g, 48.6, 81.5, 8 * r, 1.8 * r, null, "rgba(70,46,22,.35)", 0.3);
    g.restore();
    // ---- the drill yard: a weapon rack (thornspears, bows) and a straw butt ----
    // rack
    const rx0 = 6, ry0 = 86;
    K.line(g, rx0 + 1, ry0, rx0 + 3, ry0 - 16, "#4a3220", 1.4); K.line(g, rx0 + 17, ry0, rx0 + 15, ry0 - 16, "#4a3220", 1.4);
    K.line(g, rx0 + 1, ry0 - 13, rx0 + 17, ry0 - 13, "#6a4a2c", 1.2); K.line(g, rx0 + 1, ry0 - 5, rx0 + 17, ry0 - 5, "#6a4a2c", 1.2);
    for (let i = 0; i < 4; i++) { const x = rx0 + 4 + i * 3.2; K.line(g, x, ry0 - 1, x + 0.8, ry0 - 22, "#7a5a32", 0.8); K.poly(g, [[x + 0.2, ry0 - 22], [x + 0.8, ry0 - 26.5], [x + 1.6, ry0 - 22]], "#bfe8d8", OUT, 0.4); K.circle(g, x + 0.8, ry0 - 20.5, 0.7, i % 2 ? col : "#5c8a32"); }
    g.beginPath(); g.arc(rx0 + 9, ry0 - 9, 6, Math.PI * 0.75, Math.PI * 1.25); g.strokeStyle = "#8a6030"; g.lineWidth = 1; g.stroke();
    // butt: a straw disc on a tripod, team-coloured bull
    const [tx, ty] = GL.target;
    K.line(g, tx - 4, ty + 6, tx - 1, ty - 2, "#4a3220", 1.2); K.line(g, tx + 4, ty + 6, tx + 1, ty - 2, "#4a3220", 1.2); K.line(g, tx + 1, ty + 4, tx + 2, ty - 2, "#3a2414", 1);
    K.ellipse(g, tx + 0.8, ty - 2.2, 6.4, 6.8, "rgba(0,0,0,.35)");
    g.save(); g.beginPath(); g.ellipse(tx, ty - 3, 6, 6.6, 0, 0, TAU); g.clip(); g.fillStyle = K.pat(g, "thatch", 0.45, tx, ty); g.fillRect(tx - 7, ty - 10, 14, 14); g.restore();
    K.ellipse(g, tx, ty - 3, 6, 6.6, null, OUT, 0.8);
    K.ellipse(g, tx, ty - 3, 5, 5.5, col, K.shade(col, -0.6), 0.5); K.ellipse(g, tx, ty - 3, 3.3, 3.7, "#f0e8c8", null); K.ellipse(g, tx, ty - 3, 1.9, 2.1, col, K.shade(col, -0.6), 0.5);
    for (const [ax, ay] of [[-1.2, -4.4], [2, -1.5], [0.4, -2.6]]) { K.line(g, tx + ax, ty + ay, tx + ax - 3.5, ty + ay + 1.2, "#6a4a28", 0.6); K.line(g, tx + ax - 3.5, ty + ay + 1.2, tx + ax - 4.6, ty + ay + 0.4, "#e8e0d0", 0.9); }
    // ferns and flowers at the feet
    fern(g, 24, 80, 7, -2.3, "#6a8a34"); fern(g, 72, 80, 7, -0.8, "#6a8a34");
    K.mushroom(g, 88, 66, 2, 3, "#e0b050"); K.mushroom(g, 8, 66, 2, 3, "#e0b050");
    g.restore();
  }
  function gladeAnim(g, col, s, t, x) {
    const N = GL.N, k = s / N, w = isWork(x); g.scale(k, k);
    K.glow(g, 48, 70, 15 + Math.sin(t * 1.5) * 1.2, "#ffc870", w ? 0.45 : 0.3);
    K.glow(g, 48, 41, 9 + Math.sin(t * 1.1) * 0.8, "#ffd890", 0.35);
    for (const [lx, ly] of GL.lamps.slice(0, 2)) K.glow(g, lx, ly + 0.5, 7 + Math.sin(t * 2.3 + lx) * 0.6, K.mix("#ffd070", col, 0.6), 0.55);
    for (const [fx, fy] of GL.finials) { const a = 0.5 + 0.5 * Math.sin(t * 1.7 + fx); K.glow(g, fx, fy, 8, K.mix("#c8fcff", col, 0.65), 0.35 + 0.3 * a); star(g, fx, fy - 1, 2.2 + a, "rgba(240,255,255,.9)", 0.5 + 0.5 * a); }
    motes(g, t, 9, 12, 20, 72, 56, ["#ffe890", "#e8ff90"], 1, 5);
    if (w) {
      if (!isResearch(x.qk)) lightFigure(g, 48, 79.5, 20, qFrac(x, t), "#fff0b0", t);
      else for (let i = 0; i < 5; i++) { const a = t * 0.9 + i * TAU / 5; K.rune(g, 48 + Math.cos(a) * 14, 58 + Math.sin(a) * 4, 1.8, `rgba(255,240,170,${0.6 + 0.3 * Math.sin(t * 2 + i)})`, 80 + i); }
      // arrows loosed at the butt
      const [tx, ty] = GL.target;
      for (let i = 0; i < 2; i++) {
        const u = (t * 0.9 + i * 0.5) % 1; if (u > 0.7) continue;
        const v = u / 0.7, ax = 20 + (tx - 2 - 20) * v, ay = 78 + (ty - 3 - 78) * v - Math.sin(v * Math.PI) * 6;
        K.line(g, ax - 4, ay + 0.4 - Math.cos(v * Math.PI) * 0.8, ax, ay, "#e8d8b0", 0.7); K.glow(g, ax, ay, 3, "#fff0b0", 0.4);
      }
    }
  }
  K.def("glade", { body: gladeBody, anim: gladeAnim });

  // ============================================ Moonwell (3x3) ============================================
  // A round pool of moonlight in a ring of carved moonstone. Two silver birches bow toward each other over its far
  // side into a crescent arch, a moon-orb hanging from where they meet; silver willows weep behind. The water holds
  // the moon's reflection, lilies with glowing blooms, and moonstones carved with crescents stand round it, the
  // front pair wound with the owner's cloth. A shaft of moonlight falls into the pool; it brightens and the water
  // stirs while casters are called.
  const MW = { N: 96, cx: 48, cy: 68, rx: 33, ry: 14, orb: [48, 20], stones: [[13, 62, 18], [83, 62, 18], [22, 86, 20], [74, 86, 20]] };
  function moonstoneSlab(g, x, by, h, col, i, cloth) {
    const w = h * 0.38;
    K.ellipse(g, x + 2.5, by + 0.5, w * 0.8, 1.6, "rgba(0,0,0,.35)");
    const pts = [[x - w / 2, by], [x - w * 0.44, by - h * 0.78], [x - w * 0.12, by - h], [x + w * 0.24, by - h * 0.96], [x + w / 2, by - h * 0.74], [x + w / 2, by]];
    const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, "#eae6f4"); gr.addColorStop(0.45, "#bcb8d0"); gr.addColorStop(1, "#5e5a74");
    K.poly(g, pts, gr, OUT, 0.8);
    K.poly(g, [[x + w * 0.1, by - h * 0.98], [x + w / 2, by - h * 0.74], [x + w / 2, by], [x + w * 0.2, by]], "rgba(20,10,40,.15)");
    // lichen and moss at the foot
    g.save(); K.poly(g, pts); g.clip();
    K.detail(g, x - w, by - h, w * 2, h, "grain", { scale: 0.35, a: 0.75, ox: x + i * 11 });
    g.globalAlpha = 0.45; g.fillStyle = K.pat(g, "lichen", 0.35, x + i * 7, by); g.fillRect(x - w, by - h, w * 2, h); g.globalAlpha = 1; g.fillStyle = K.pat(g, "moss", 0.5); g.globalAlpha = 0.85; g.beginPath(); g.moveTo(x - w, by); for (let k = 0; k <= 6; k++) g.lineTo(x - w / 2 + k / 6 * w, by - 2 - K.hash(k, i, 3) * 3); g.lineTo(x + w, by); g.closePath(); g.fill(); g.globalAlpha = 1;
    for (let k = 0; k < 4; k++) K.circle(g, x - w * 0.3 + K.hash(k, i, 5) * w * 0.6, by - h * (0.3 + K.hash(k, i, 6) * 0.5), 0.8, "rgba(200,210,150,.5)");
    g.restore();
    // a crescent carved in it (glows in anim)
    const cy = by - h * 0.7; K.circle(g, x, cy, w * 0.28, "rgba(40,40,80,.55)"); K.circle(g, x + w * 0.1, cy - w * 0.06, w * 0.24, K.mix("#c8c4dc", col, 0.55));
    if (cloth) { g.beginPath(); g.moveTo(x - w / 2, by - h * 0.4); g.lineTo(x + w / 2, by - h * 0.44); g.lineTo(x + w / 2, by - h * 0.22); g.lineTo(x - w / 2, by - h * 0.18); g.closePath(); g.fillStyle = cloth; g.fill(); g.strokeStyle = K.shade(cloth, -0.6); g.lineWidth = 0.5; g.stroke(); K.poly(g, [[x + w / 2 - 0.5, by - h * 0.38], [x + w / 2 + 3.2, by - h * 0.1], [x + w / 2 + 1.4, by - h * 0.03], [x + w / 2 - 0.3, by - h * 0.2]], K.shade(cloth, -0.15), K.shade(cloth, -0.6), 0.5); }
  }
  function mwBody(g, col, s) {
    const N = MW.N, { cx, cy, rx, ry } = MW; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    K.ellipse(g, 62, 54, 34, 10, "rgba(6,10,4,.25)");
    // weeping silver willows behind
    for (const [x, y, w, h] of [[14, 50, 9, 22], [82, 50, 9, 22]]) K.trunk(g, x, y, w, h, { top: 5, scale: 0.5, tint: "rgba(200,200,190,.25)" });
    for (const [x, y, rx2, ry2, sd] of [[16, 26, 17, 12, 1], [80, 24, 17, 12, 2], [48, 22, 22, 10, 3]]) K.foliage(g, x, y, rx2, ry2, { seed: sd * 43, pal: SILVER, leaf: 2.2 });
    for (let i = 0; i < 22; i++) {      // drooping willow strands
      const x = 2 + K.hash(i, 1, 33) * 92, y = 22 + K.hash(i, 2, 33) * 10, L = 10 + K.hash(i, 3, 33) * 14;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 1.5, y + L * 0.6, x + 0.5, y + L); g.strokeStyle = "rgba(60,90,80,.8)"; g.lineWidth = 0.7; g.stroke();
      for (let j = 2; j < L; j += 2.2) { K.ellipse(g, x + 0.9 + (j % 4 < 2 ? 0.8 : -0.4), y + j, 0.7, 1.3, j % 4.4 < 2.2 ? "#a8c8bc" : "#6a8c80"); }
    }
    // ---- the crescent arch of two bowed birches ----
    birchLimb(g, 24, 62, 47, 10, 7, 2.5, -13, 5);
    birchLimb(g, 72, 62, 49, 10, 7, 2.5, 13, 6);
    K.circle(g, 48, 10.5, 2.2, "#ddd8cc", OUT, 0.6);
    for (const [x, y, rx2, ry2, sd] of [[40, 8, 8, 4.5, 4], [57, 8, 8, 4.5, 5], [48, 4, 7, 4, 6]]) K.foliage(g, x, y, rx2, ry2, { seed: sd * 17, pal: SILVER, leaf: 1.7, blossom: "rgba(240,250,255,.95)" });
    // moon-orb on a silver chain
    const [ox, oy] = MW.orb;
    K.line(g, ox, 11, ox, oy - 5, "#c8ccd8", 0.6);
    const og = g.createRadialGradient(ox - 1.8, oy - 1.8, 0, ox, oy, 5); og.addColorStop(0, "#ffffff"); og.addColorStop(0.6, "#dce8ff"); og.addColorStop(1, "#8aa0c8"); K.circle(g, ox, oy, 4.6, og, "#4a5068", 0.7);
    K.circle(g, ox + 1.6, oy - 0.8, 3.6, "rgba(120,140,190,.45)");
    // pale blossom racemes hanging from the arch
    const W = K.rnd(19);
    for (let i = 0; i < 10; i++) { const u = 0.15 + W() * 0.7, side = i % 2 ? 1 : -1, x = 48 + side * (4 + u * 20), y = 12 + u * 30, L = 4 + W() * 5; for (let j = 0; j < L; j++) K.circle(g, x + Math.sin(j) * 0.4, y + j * 1.05, 1 - j / L * 0.5, K.mix("#9aa8e0", "#ffffff", j / L)); }
    // ---- the pool ----
    // back half of the moonstone kerb
    const kerb = [];
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; kerb.push([cx + Math.cos(a) * (rx + 3), cy + Math.sin(a) * (ry + 2), a]); }
    const block = ([x, y, a], i) => { const w = 9.6 * (0.75 + 0.25 * Math.abs(Math.cos(a))), hgt = 3.2; K.rrect(g, x - w / 2, y - hgt, w, hgt + 1.6, 1, K.mix("#cfcbe0", "#8e8aa4", 0.5 + 0.5 * Math.cos(a) * 0.6)); K.rrect(g, x - w / 2 + 0.4, y - hgt, w - 0.8, 1.6, 0.8, "#eeeaf8");
      g.save(); K.rrect(g, x - w / 2, y - hgt, w, hgt + 1.6, 1); g.clip(); K.detail(g, x - w / 2, y - hgt, w, hgt + 1.6, "grain", { scale: 0.3, a: 0.7, ox: x + i * 17 }); g.restore();
      K.rrect(g, x - w / 2, y - hgt, w, hgt + 1.6, 1, null, OUT, 0.6); if (i % 3 === 0) K.rune(g, x, y - 0.4, 0.8, "rgba(150,170,255,.7)", i); };
    kerb.forEach((b, i) => { if (Math.sin(b[2]) < 0) block(b, i); });
    // water
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    const wg = g.createRadialGradient(cx - 4, cy - 3, 1, cx, cy, rx); wg.addColorStop(0, "#d8f6ff"); wg.addColorStop(0.3, "#6ab8e0"); wg.addColorStop(0.75, "#1e4a7a"); wg.addColorStop(1, "#0c1a3a"); g.fillStyle = wg; g.fill();
    g.save(); g.clip();
    // the far bank's reflection darkens the back of the pool
    const bg = g.createLinearGradient(0, cy - ry, 0, cy); bg.addColorStop(0, "rgba(10,20,40,.55)"); bg.addColorStop(1, "rgba(10,20,40,0)"); g.fillStyle = bg; g.fillRect(cx - rx, cy - ry, rx * 2, ry);
    // reflected birches and orb
    K.line(g, 36, cy - ry, 44, cy + 2, "rgba(230,230,240,.18)", 3); K.line(g, 60, cy - ry, 52, cy + 2, "rgba(230,230,240,.18)", 3);
    K.ellipse(g, cx, cy - 1, 4, 1.8, "rgba(255,255,255,.75)"); K.ellipse(g, cx + 1.2, cy - 1.3, 3, 1.3, "rgba(120,170,220,.6)");
    // ripple lines
    for (let i = 1; i <= 4; i++) K.ellipse(g, cx, cy, rx * i / 4.5, ry * i / 4.5, null, "rgba(220,245,255,.16)", 0.5);
    g.restore();
    K.ellipse(g, cx, cy, rx, ry, null, "rgba(10,20,40,.9)", 1);
    K.ellipse(g, cx, cy + 0.6, rx - 1, ry - 0.8, null, "rgba(255,255,255,.12)", 0.6);
    K.ellipse(g, cx, cy + 0.4, rx - 2.2, ry - 1.6, null, K.alpha(col, 0.75), 1.8);          // the owner's light along the pool's edge
    // lily pads and glowing lotus
    for (const [lx, ly, r, fl] of [[26, 66, 3.6, 1], [32, 72, 2.8, 0], [66, 63, 3.2, 1], [70, 71, 3.8, 0], [58, 74, 2.6, 1], [37, 62, 2.4, 0]]) {
      g.beginPath(); g.ellipse(lx, ly, r, r * 0.45, 0, 0.35, TAU - 0.05); g.lineTo(lx, ly); g.closePath(); g.fillStyle = "#3e6a34"; g.fill(); g.strokeStyle = "rgba(14,30,10,.8)"; g.lineWidth = 0.5; g.stroke();
      K.ellipse(g, lx - r * 0.3, ly - r * 0.12, r * 0.45, r * 0.16, "rgba(160,210,120,.4)");
      if (fl) { for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; g.save(); g.translate(lx + Math.cos(a) * 1, ly - 1.2 + Math.sin(a) * 0.45); g.rotate(a + Math.PI / 2); K.ellipse(g, 0, 0, 0.8, 1.8, j % 2 ? K.mix("#f4f0ff", col, 0.6) : K.mix("#d8d0ff", col, 0.8), "rgba(80,70,120,.6)", 0.3); g.restore(); } K.circle(g, lx, ly - 1.4, 0.8, "#fff4b0"); }
    }
    // front half of the kerb
    kerb.forEach((b, i) => { if (Math.sin(b[2]) >= 0) block(b, i); });
    // standing moonstones round the pool, the front pair wound with the owner's cloth
    MW.stones.forEach(([x, y, h], i) => moonstoneSlab(g, x, y, h, col, i, col));
    // stepping stones toward the pool
    for (const [x, y] of [[44, 90], [52, 93]]) K.ellipse(g, x, y, 3.4, 1.4, "#b8b4c8", OUT, 0.5);
    // ferns and pale toadstools
    fern(g, 6, 78, 7, -2.0, "#5e8e58"); fern(g, 90, 76, 7, -1.0, "#5e8e58");
    K.mushroom(g, 30, 88, 1.8, 2.8, "#c0c8ff"); K.mushroom(g, 66, 89, 2, 3, "#c0c8ff"); K.mushroom(g, 70, 90.5, 1.3, 2, "#e0e4ff");
    g.restore();
  }
  function mwAnim(g, col, s, t, x) {
    const N = MW.N, k = s / N, { cx, cy, rx, ry } = MW, w = isWork(x); g.scale(k, k);
    const p = 0.5 + 0.5 * Math.sin(t * 0.9);
    // the shaft of moonlight falling into the pool
    const beamA = (w ? 0.3 : 0.16) + 0.06 * p;
    g.save(); g.globalCompositeOperation = "lighter";
    const bg = g.createLinearGradient(0, -50, 0, cy); bg.addColorStop(0, "rgba(190,215,255,0)"); bg.addColorStop(0.6, `rgba(190,215,255,${beamA * 0.6})`); bg.addColorStop(1, `rgba(220,240,255,${beamA})`);
    g.fillStyle = bg; g.beginPath(); g.moveTo(cx - 9, -50); g.lineTo(cx + 9, -50); g.lineTo(cx + 20, cy); g.ellipse(cx, cy, 20, 8, 0, 0, Math.PI); g.closePath(); g.fill();
    g.restore();
    K.glow(g, cx, cy, 30 + p * 3, "#a8d8ff", 0.22 + (w ? 0.15 : 0)); K.glow(g, cx, cy + 2, 34, col, 0.28 + (w ? 0.1 : 0));
    // ripples spreading from the centre
    g.save(); g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.clip();
    for (let i = 0; i < 3; i++) { const u = (t * (w ? 0.5 : 0.3) + i / 3) % 1; K.ellipse(g, cx, cy, rx * u, ry * u, null, `rgba(230,250,255,${0.45 * (1 - u)})`, 0.7); }
    g.restore();
    // orb and carvings
    K.glow(g, MW.orb[0], MW.orb[1], 12 + p * 2, "#dce8ff", 0.5);
    MW.stones.forEach(([sx, sy, h], i) => K.glow(g, sx, sy - h * 0.7, 5.5, K.mix("#a8c0ff", col, 0.75), 0.45 + 0.3 * Math.sin(t * 1.6 + i)));
    for (const [lx, ly] of [[26, 66], [66, 63], [58, 74]]) K.glow(g, lx, ly - 1.4, 4, "#f0e8ff", 0.4 + 0.2 * Math.sin(t * 2 + lx));
    motes(g, t, w ? 14 : 8, cx - 26, cy - 50, 52, 50, ["#d8ecff", "#b0c8ff", "#ffffff"], w ? 1.6 : 1, 9);
    if (w && !isResearch(x.qk)) lightFigure(g, cx, cy + 1, 20, qFrac(x, t), "#c8dcff", t);
  }
  K.def("moonwell", { body: mwBody, anim: mwAnim });

  // ============================================ Starlit Sanctum (3x3) ============================================
  // A crystal shrine of the old stars: a stepped moonstone dais inlaid with a star-chart, from which a great violet
  // crystal spire breaks out among lesser prisms of ice-blue and lilac. A ring of mossy menhirs carved with star-runes
  // stands round it; the owner's cloth runs down the steps and hangs from the front stones. Constellations glint
  // round the spire's tip and shards of crystal float above it; while it works the stars wheel faster.
  const SC3 = { N: 96, cx: 48, menhirs: [] };
  for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (i + 0.5) / 8 * TAU; if (Math.abs(Math.cos(a)) < 0.25 && Math.sin(a) > 0) continue; SC3.menhirs.push([48 + Math.cos(a) * 41, 68 + Math.sin(a) * 19, 20 + 6 * Math.abs(Math.sin(a + 0.5)), a]); }
  function menhir(g, x, by, h, i, cloth) {
    const w = h * 0.36, R = K.rnd(i * 7 + 3), tilt = (R() - 0.5) * 2;
    K.ellipse(g, x + h * 0.3, by + 1, w * 0.9 + h * 0.15, 2, "rgba(6,8,4,.3)");
    const pts = [[x - w / 2, by + 0.5], [x - w * 0.48 + tilt * 0.3, by - h * 0.7], [x - w * 0.2 + tilt, by - h], [x + w * 0.25 + tilt, by - h * 0.97], [x + w * 0.5 + tilt * 0.3, by - h * 0.72], [x + w / 2, by + 0.5]];
    const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, "#b8b8c4"); gr.addColorStop(0.4, "#8e8ea0"); gr.addColorStop(1, "#3e3e50");
    K.poly(g, pts, gr);
    g.save(); K.poly(g, pts); g.clip();
    K.detail(g, x - w, by - h, w * 2, h + 1, "grain", { scale: 0.4, a: 0.95, ox: x + i * 13 });
    g.globalAlpha = 0.65; g.fillStyle = K.pat(g, "lichen", 0.4, x + i * 9, by); g.fillRect(x - w, by - h, w * 2, h); g.globalAlpha = 1;
    for (let k = 0; k < 14; k++) K.circle(g, x - w / 2 + R() * w, by - R() * h, 0.4 + R() * 0.5, R() < 0.5 ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.18)");
    g.fillStyle = K.pat(g, "moss", 0.5); g.beginPath(); g.moveTo(x - w, by + 1); for (let k = 0; k <= 6; k++) g.lineTo(x - w / 2 + k / 6 * w, by - 2 - R() * 5); g.lineTo(x + w, by + 1); g.closePath(); g.fill();
    K.ellipse(g, x - w * 0.2 + tilt, by - h * 0.9, w * 0.35, 1.5, "rgba(150,180,90,.75)");
    const tg = g.createLinearGradient(0, by - h, 0, by - h * 0.7); tg.addColorStop(0, "rgba(255,250,240,.35)"); tg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = tg; g.fillRect(x - w, by - h, w * 2, h * 0.3);
    g.restore(); K.poly(g, pts, null, OUT, 0.8);
    // star rune (glows in anim)
    const ry = by - h * 0.55; star(g, x + tilt * 0.5, ry, 2.4, "rgba(30,30,60,.6)"); star(g, x + tilt * 0.5 - 0.2, ry - 0.2, 2, "#cfe0ff");
    K.line(g, x + tilt * 0.5, ry + 3, x + tilt * 0.5, ry + 6, "rgba(200,220,255,.7)", 0.5);
    if (cloth) K.banner(g, x - w * 0.46, by - h * 0.66, w * 0.92, h * 0.58, cloth, "leaf");
  }
  function sanctumBody(g, col, s) {
    const N = SC3.N, cx = SC3.cx; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    K.castBox(g, 44, 40, 10, 62, 56, 0.22);
    K.ellipse(g, 58, 76, 42, 14, "rgba(6,10,4,.22)");
    // back menhirs
    SC3.menhirs.forEach(([x, y, h, a], i) => { if (Math.sin(a) < 0) menhir(g, x, y, h, i, null); });
    // ---- the dais, two tiers of moonstone ----
    K.cylinder(g, cx, 74, 38, 5, "ashlar", { squash: 0.42, scale: 0.45, cap: "#c8c4d4", tint: "rgba(140,140,200,.12)" });
    // star-chart inlaid in the lower tier
    const ty = 69;
    g.save(); g.beginPath(); g.ellipse(cx, ty, 37, 15.4, 0, 0, TAU); g.clip();
    const sg = g.createRadialGradient(cx - 8, ty - 4, 2, cx, ty, 38); sg.addColorStop(0, "#e4e0f0"); sg.addColorStop(1, "#8e8aa8"); g.fillStyle = sg; g.fillRect(cx - 38, ty - 16, 76, 32);
    K.ellipse(g, cx, ty, 33, 13.6, null, "rgba(60,60,120,.5)", 0.8); K.ellipse(g, cx, ty, 31, 12.6, null, "rgba(60,60,120,.3)", 0.5);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; K.rune(g, cx + Math.cos(a) * 32, ty + Math.sin(a) * 13.1, 0.9, "rgba(70,80,160,.55)", 90 + i); }
    // radiating flagstone joints
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.line(g, cx + Math.cos(a) * 26, ty + Math.sin(a) * 10.5, cx + Math.cos(a) * 37, ty + Math.sin(a) * 15.4, "rgba(60,56,80,.35)", 0.5); }
    K.detail(g, cx - 38, ty - 16, 76, 32, "grain", { scale: 0.45, a: 0.55 });
    g.restore();
    K.ellipse(g, cx, ty, 37.5, 15.6, null, OUT, 0.8);
    K.cylinder(g, cx, 66, 25, 4, "ashlar", { squash: 0.42, scale: 0.45, cap: "#d8d4e4", tint: "rgba(140,140,200,.1)" });
    // constellation inlay on the upper tier
    const cons = [[-14, 0], [-7, -4], [0, -2], [6, -6], [13, -2], [8, 3], [-4, 4]];
    for (let i = 0; i < cons.length - 1; i++) K.line(g, cx + cons[i][0], 62 + cons[i][1], cx + cons[i + 1][0], 62 + cons[i + 1][1], K.alpha(col, 0.85), 0.8);
    for (const [dx, dy] of cons) star(g, cx + dx, 62 + dy, 1.7, K.shade(col, 0.2));
    // steps cut into the front, a team runner down them
    for (const [y, w2] of [[75, 16], [70.5, 13]]) { K.rrect(g, cx - w2 / 2, y, w2, 3, 0.6, "#c4c0d4", OUT, 0.6); K.line(g, cx - w2 / 2 + 0.6, y + 0.7, cx + w2 / 2 - 0.6, y + 0.7, "rgba(255,255,255,.5)", 0.5); }
    K.rrect(g, cx - 4, 64, 8, 15, 0.5, col, K.shade(col, -0.6), 0.5);
    g.save(); g.beginPath(); g.rect(cx - 4, 64, 8, 15); g.clip(); for (const y of [70.5, 75]) K.line(g, cx - 4, y, cx + 4, y, K.shade(col, -0.45), 0.8); const cg = g.createLinearGradient(cx - 4, 0, cx + 4, 0); cg.addColorStop(0, "rgba(255,255,255,.2)"); cg.addColorStop(1, "rgba(0,0,0,.3)"); g.fillStyle = cg; g.fillRect(cx - 4, 64, 8, 15); g.restore();
    K.line(g, cx - 3, 77.6, cx + 3, 77.6, "rgba(240,214,150,.8)", 0.5); star(g, cx, 74, 1.4, "rgba(240,214,150,.9)");
    // ---- the crystal cluster ----
    K.ellipse(g, cx, 62, 14, 4.5, "rgba(30,20,60,.35)");
    const C = [[cx - 14, 63, 18, 6, "#8ad8ff", -0.45], [cx + 14, 63, 16, 5.5, "#c8a8ff", 0.45], [cx - 9, 62, 30, 8, "#a0c8ff", -0.22], [cx + 9, 62, 28, 7.5, "#b898ff", 0.2], [cx, 62, 52, 12, "#a888ff", 0.02], [cx - 5, 64, 14, 5, "#d8f0ff", -0.12], [cx + 6, 64.5, 12, 4.5, "#e0d0ff", 0.25]];
    for (const [x, y, h, w2, c, a] of C) K.crystal(g, x, y, h, w2, K.mix(c, col, h > 40 ? 0.62 : 0.5), a);
    // the great spire's inner light and facet glints
    g.save(); g.translate(cx, 62); g.rotate(0.02);
    const ig = g.createLinearGradient(0, -52, 0, 0); ig.addColorStop(0, "rgba(255,255,255,.75)"); ig.addColorStop(0.5, "rgba(220,200,255,.25)"); ig.addColorStop(1, "rgba(200,180,255,0)");
    K.poly(g, [[-1.6, -4], [0, -50], [1.6, -4]], ig);
    K.line(g, -4.5, -10, -3.4, -36, "rgba(255,255,255,.45)", 0.7);
    g.restore();
    for (const [x, y] of [[cx - 10, 58], [cx + 13, 60], [cx - 15, 61]]) K.crystal(g, x, y + 4, 5.5, 2.2, K.mix("#f0e8ff", col, 0.45), (x - cx) * 0.03);
    // front menhirs, the nearest wound with the owner's banners
    SC3.menhirs.forEach(([x, y, h, a], i) => { if (Math.sin(a) >= 0) menhir(g, x, y, h, i, col); });
    // moon-flowers and ferns at the dais foot
    fern(g, 14, 86, 7, -2.2, "#5e8e58"); fern(g, 84, 86, 7, -0.9, "#5e8e58");
    for (const [fx, fy] of [[28, 84], [68, 85], [36, 88], [60, 88]]) K.flower(g, fx, fy, "#e8e0ff", 1.1);
    g.restore();
  }
  function sanctumAnim(g, col, s, t, x) {
    const N = SC3.N, k = s / N, cx = SC3.cx, w = isWork(x); g.scale(k, k);
    const p = 0.5 + 0.5 * Math.sin(t * 1.2);
    K.glow(g, cx, 40, 34 + p * 4, K.mix("#b090ff", col, 0.7), 0.3 + 0.1 * p + (w ? 0.12 : 0)); K.glow(g, cx, 66, 40, col, 0.28);
    K.glow(g, cx, 14, 14, "#ffffff", 0.25 + 0.15 * p);
    // star-runes on the menhirs
    SC3.menhirs.forEach(([mx, my, h], i) => { const a = 0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.1); K.glow(g, mx, my - h * 0.55, 6, K.mix("#b8d0ff", col, 0.75), 0.35 + 0.35 * a); });
    // the constellation inlay glints in turn
    K.glow(g, cx + Math.sin(t * 0.7) * 12, 62, 6, "#a0b8ff", 0.3);
    // floating shards bobbing above the spire
    for (let i = 0; i < 3; i++) {
      const a = t * (w ? 0.9 : 0.4) + i * TAU / 3, sx = cx + Math.cos(a) * 11, sy = 2 + Math.sin(a) * 3.5 + Math.sin(t * 1.5 + i) * 1.2;
      K.glow(g, sx, sy - 2, 5.5, K.mix("#d0c0ff", col, 0.7), 0.45);
      K.crystal(g, sx, sy, 6, 2.4, K.mix(i === 1 ? "#a8e8ff" : "#c8b0ff", col, 0.65), Math.sin(t + i) * 0.3);
    }
    // the old stars wheeling round the tip
    for (let i = 0; i < 7; i++) {
      const a = t * (w ? 0.6 : 0.2) + i * TAU / 7, sx = cx + Math.cos(a) * 24, sy = 4 + Math.sin(a) * 7, tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 2);
      if (Math.sin(a) < 0) continue;     // only the near half passes in front
      star(g, sx, sy, 1.6 + tw * 1.4, "#ffffff", 0.5 + 0.5 * tw); K.glow(g, sx, sy, 4, "#c8d8ff", 0.4 * tw);
    }
    motes(g, t, w ? 12 : 7, cx - 24, -10, 48, 66, ["#d8c8ff", "#a8e0ff", "#ffffff"], w ? 1.7 : 1, 13);
    if (w && isResearch(x.qk)) for (let i = 0; i < 5; i++) { const a = t * 0.9 + i * TAU / 5; K.rune(g, cx + Math.cos(a) * 20, 40 + Math.sin(a) * 6, 2, `rgba(220,210,255,${0.6 + 0.3 * Math.sin(t * 2 + i)})`, 100 + i); }
  }
  function sanctumAnimBack() {}
  K.def("sanctum", { body: sanctumBody, anim: sanctumAnim });

  // ============================================ Brood Hollow (3x3) ============================================
  // A mossy hill burrowed into by a cave: cushions of moss over bare rock, great roots crawling down its flanks, ferns
  // and shelf-fungi, a dark mouth fringed with hanging roots and glowing toadstools. Silk cocoons (extra.cc) hang in
  // the mouth, glowing as they ripen; in a twig nest on the threshold lie six brood pods, one per Brood charge
  // (extra.ch: full pods glow, the one refilling is dim, spent ones are husks). A totem painted in the owner's colours.
  const BH = { N: 96, mouth: [31, 65, 86, 48] };
  const moundPath = (g) => { g.beginPath(); g.moveTo(1, 90); g.bezierCurveTo(0, 76, 3, 62, 10, 56); g.bezierCurveTo(18, 48, 26, 40, 38, 36); g.bezierCurveTo(48, 32, 56, 22, 66, 18); g.bezierCurveTo(80, 12, 92, 24, 94, 42); g.bezierCurveTo(96, 58, 96, 78, 95, 90); g.quadraticCurveTo(48, 96, 1, 90); g.closePath(); };
  const mouthPath = (g) => { const [x0, x1, by, ty] = BH.mouth; g.beginPath(); g.moveTo(x0, by); g.bezierCurveTo(x0 - 2, ty + 14, x0 + 6, ty, (x0 + x1) / 2, ty); g.bezierCurveTo(x1 - 6, ty, x1 + 2, ty + 14, x1, by); g.closePath(); };
  function hollowBody(g, col, s) {
    const N = BH.N; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    K.ellipse(g, 66, 84, 40, 12, "rgba(6,10,4,.3)");
    // ---- the mound ----
    moundPath(g); g.fillStyle = K.pat(g, "moss", 1); g.fill();
    g.save(); moundPath(g); g.clip();
    const mg = g.createRadialGradient(30, 26, 4, 50, 54, 62); mg.addColorStop(0, "rgba(230,255,170,.32)"); mg.addColorStop(0.5, "rgba(0,0,0,0)"); mg.addColorStop(1, "rgba(0,8,0,.5)"); g.fillStyle = mg; g.fillRect(0, 0, N, N);
    // moss cushions: rounded lumps lit from the top-left
    const R = K.rnd(29);
    for (let i = 0; i < 26; i++) { const x = 6 + R() * 84, y = 16 + R() * 70, r = 4 + R() * 6; const cg = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r); cg.addColorStop(0, "rgba(170,210,100,.55)"); cg.addColorStop(0.7, "rgba(70,100,40,.15)"); cg.addColorStop(1, "rgba(20,30,10,.35)"); K.ellipse(g, x, y, r, r * 0.7, cg); }
    for (let i = 0; i < 60; i++) K.circle(g, 4 + R() * 88, 14 + R() * 76, 0.6 + R() * 0.9, R() < 0.5 ? "rgba(200,230,130,.45)" : "rgba(20,32,10,.35)");
    g.restore();
    moundPath(g); g.strokeStyle = "rgba(14,22,8,.85)"; g.lineWidth = 1; g.stroke();
    // the rocky outcrop crowning the hill, and bare rock breaking through its flanks
    rock(g, 76, 30, 28, 22, 3, { moss: 0.35 }); rock(g, 60, 28, 14, 8, 9, { moss: 0.5 });
    rock(g, 12, 66, 14, 11, 4); rock(g, 88, 66, 12, 12, 5); rock(g, 28, 44, 12, 6, 6, { moss: 0.4 });
    // big ferns and toadstools on the slopes
    for (const [x, y, L, a] of [[16, 56, 11, -2.4], [36, 40, 12, -2.0], [52, 32, 11, -1.6], [90, 40, 9, -0.5], [44, 36, 8, -1.2]]) fern(g, x, y, L, a, "#6a9a42", 4);
    for (const [x, y, r, c] of [[24, 50, 2.4, "#e07a4a"], [30, 48, 1.7, "#f09a6a"], [86, 46, 2, "#e07a4a"]]) K.mushroom(g, x, y, r, r * 1.4, c);
    // great roots spilling from the outcrop over the mouth
    cLimb(g, [[70, 26], [60, 40], [40, 36], [29, 62]], 6.5, 2, { scale: 0.45, knot: 1 });
    cLimb(g, [[78, 32], [80, 48], [68, 54], [67, 86]], 7, 3, { scale: 0.45, knot: 2 });
    cLimb(g, [[62, 34], [54, 42], [46, 44], [40, 50]], 3.4, 1.2, { scale: 0.4, knot: 3 });
    cLimb(g, [[30, 58], [26, 66], [27, 76], [24, 86]], 3.6, 1.6, { scale: 0.4, knot: 4 });
    // shelf fungi on the rock and roots
    for (const [x, y, r] of [[18, 70, 3], [21, 73, 2.2], [82, 52, 2.8], [84, 55, 2], [60, 30, 2]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.45, 0, Math.PI, 0); g.quadraticCurveTo(x, y + r * 0.35, x - r, y); const fg = g.createLinearGradient(0, y - r * 0.4, 0, y); fg.addColorStop(0, "#f0d8a0"); fg.addColorStop(1, "#b07838"); g.fillStyle = fg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.5; g.stroke(); }
    // ---- the cave mouth ----
    const [x0, x1, by, ty] = BH.mouth, mx = (x0 + x1) / 2;
    mouthPath(g); g.fillStyle = "#3a2e20"; g.fill();
    g.save(); mouthPath(g); g.clip();
    const cg = g.createRadialGradient(mx, by - 8, 2, mx, by - 14, 30); cg.addColorStop(0, "#050302"); cg.addColorStop(0.65, "#120d08"); cg.addColorStop(1, "#3a2e20"); g.fillStyle = cg; g.fillRect(x0, ty, x1 - x0, by - ty);
    // inner rock lip and a faint brood-glow deep inside
    g.save(); g.translate(mx, by); g.scale(0.78, 0.82); g.translate(-mx, -by); mouthPath(g); g.restore(); g.strokeStyle = "rgba(90,70,50,.35)"; g.lineWidth = 1.2; g.stroke();
    const dg = g.createRadialGradient(mx, by - 4, 0, mx, by - 4, 16); dg.addColorStop(0, "rgba(200,230,120,.25)"); dg.addColorStop(1, "rgba(200,230,120,0)"); g.fillStyle = dg; g.fillRect(x0, ty, x1 - x0, by - ty);
    g.restore();
    mouthPath(g); g.strokeStyle = "#1a140c"; g.lineWidth = 1.2; g.stroke();
    // hanging roots over the mouth
    for (let i = 0; i < 6; i++) { const x = x0 + 6 + i * (x1 - x0 - 12) / 5 + K.hash(i, 2, 41) * 2, y = ty + 1 + Math.abs(i - 2.5) * 2, L = 4 + K.hash(i, 1, 41) * 10; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(i * 1.7) * 2.5, y + L * 0.6, x + Math.sin(i) * 1.5, y + L); g.strokeStyle = "#3e2c1c"; g.lineWidth = 1.1; g.stroke(); g.strokeStyle = "rgba(200,170,120,.25)"; g.lineWidth = 0.4; g.stroke(); }
    // the lip: mossy stones flanking the mouth and a lintel of root
    rock(g, x0 - 3, by + 1, 13, 16, 7); rock(g, x1 + 4, by + 1, 14, 18, 8);
    // the owner's cloth: a swag across the lintel and long hangings from the flanking rocks
    swag(g, x0 + 1, ty + 2, x1 - 1, ty + 2, 4.5, col);
    for (const bx of [x0 - 9, x1 + 4]) K.banner(g, bx, by - 36, 7, 23, col, "leaf");
    // glowing toadstools round the mouth
    K.mushroom(g, x0 + 5, by - 1, 2.4, 3.6, col, K.alpha(col, 0.7)); K.mushroom(g, x0 + 9, by + 0.5, 1.6, 2.4, K.shade(col, 0.3));
    K.mushroom(g, x1 - 7, by - 0.5, 2.2, 3.2, col, K.alpha(col, 0.7)); K.mushroom(g, 14, 88, 2.4, 3.8, "#d06a4a"); K.mushroom(g, 18, 90, 1.6, 2.4, "#e08a5a");
    // ---- the nest on the threshold (pods are in anim) ----
    K.ellipse(g, mx + 1.5, 89.5, 31, 4.6, "rgba(0,0,0,.35)");
    K.ellipse(g, mx, 88, 30, 4.6, "#3a2812");
    const NR = K.rnd(55);
    for (let i = 0; i < 70; i++) { const a = NR() * TAU, rr = 0.85 + NR() * 0.25, x = mx + Math.cos(a) * 30 * rr, y = 88 + Math.sin(a) * 4.6 * rr, ta = a + Math.PI / 2 + (NR() - 0.5), L = 2 + NR() * 3.5; K.line(g, x - Math.cos(ta) * L, y - Math.sin(ta) * L * 0.4, x + Math.cos(ta) * L, y + Math.sin(ta) * L * 0.4, ["#9a7a4a", "#6a4a2a", "#b89a64", "#4a3418"][(NR() * 4) | 0], 0.75); }
    // ---- a totem painted in the owner's colours, with antlers ----
    const tx = 8, tb = 92;
    K.ellipse(g, tx + 4, tb + 0.5, 5, 1.4, "rgba(0,0,0,.35)");
    g.save(); g.beginPath(); g.roundRect(tx - 3, tb - 34, 6, 34, 2); g.clip(); g.fillStyle = K.pat(g, "bark", 0.4, tx, tb); g.fillRect(tx - 3, tb - 34, 6, 34);
    for (let k2 = 0; k2 < 3; k2++) { g.fillStyle = col; g.fillRect(tx - 3, tb - 31 + k2 * 10, 6, 5.4); g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(tx - 3, tb - 30 + k2 * 10, 6, 0.8); }
    const tg = g.createLinearGradient(tx - 3, 0, tx + 3, 0); tg.addColorStop(0, "rgba(255,230,190,.25)"); tg.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = tg; g.fillRect(tx - 3, tb - 34, 6, 34); g.restore();
    K.rrect(g, tx - 3, tb - 34, 6, 34, 2, null, OUT, 0.7);
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(tx + sd * 1.5, tb - 34); g.quadraticCurveTo(tx + sd * 6, tb - 36, tx + sd * 7, tb - 42); g.moveTo(tx + sd * 4.5, tb - 35.5); g.lineTo(tx + sd * 4, tb - 40); g.strokeStyle = OUT; g.lineWidth = 1.8; g.stroke(); g.strokeStyle = "#e6dcc0"; g.lineWidth = 1; g.stroke(); }
    K.circle(g, tx - 1.2, tb - 26.5, 0.6, "#a0ffd0"); K.circle(g, tx + 1.2, tb - 26.5, 0.6, "#a0ffd0");
    // ferns at the foot
    fern(g, 88, 90, 8, -1.0, "#6a9a42"); fern(g, 24, 92, 6, -2.2, "#6a9a42");
    g.restore();
  }
  function hollowAnim(g, col, s, t, x) {
    const N = BH.N, k = s / N, w = isWork(x), [x0, x1, by, ty] = BH.mouth, mx = (x0 + x1) / 2; g.scale(k, k);
    // eyes in the dark, now and then
    const eye = 0.5 + 0.5 * Math.sin(t * 0.7);
    if (eye > 0.7) for (const ex of [mx + 6, mx + 9.5]) { K.glow(g, ex, by - 11, 3, "#ffd870", 0.4 * eye); K.circle(g, ex, by - 11, 0.8, `rgba(255,220,120,${eye})`); }
    // cocoons on silk threads in the mouth; the riper, the brighter
    const cc = (x && x.cc) || [], cgc = K.mix("#f0e0a0", col, 0.3);
    for (let i = 0; i < Math.min(4, cc.length); i++) {
      const cx2 = mx - 10 + i * 6.5 + (i % 2), cy2 = ty + 16 + (i % 2) * 5 + Math.sin(t * 1.3 + i) * 0.5, pct = Math.max(0, Math.min(100, (cc[i] && cc[i][1]) || 0)) / 100;
      K.line(g, cx2, ty + 2, cx2, cy2 - 5, "rgba(230,225,200,.6)", 0.5);
      K.glow(g, cx2, cy2, 8, cgc, 0.15 + 0.45 * pct);
      const gr = g.createRadialGradient(cx2 - 1, cy2 - 1.5, 0, cx2, cy2, 5); gr.addColorStop(0, "#fff8e0"); gr.addColorStop(1, "#a89a70"); K.ellipse(g, cx2, cy2, 2.6, 4.8, gr, "#5a4e30", 0.6);
      g.strokeStyle = "rgba(120,104,70,.6)"; g.lineWidth = 0.45; for (let j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(cx2 - 2.4, cy2 + j * 2 - 1); g.lineTo(cx2 + 2.4, cy2 + j * 2 + 1); g.stroke(); }
    }
    // the brood pods: one per charge
    const ch = x && x.ch != null ? Math.max(0, Math.min(6, x.ch)) : 3, full = Math.floor(ch);
    for (let i = 0; i < 6; i++) { const px = mx - 25 + i * 10, py = 86.5 + (i === 0 || i === 5 ? 1 : i === 1 || i === 4 ? -0.6 : -1.4); pod(g, px, py, 3.3, 4.3, i < full ? 1 : i === full ? ch - full : 0, col, t, i); }
    // glowing toadstools and drifting spores
    for (const [gx, gy, c] of [[x0 + 5, by - 4.4, col], [x1 - 7, by - 3.5, col], [14, 84, "#ff9a6a"]]) K.glow(g, gx, gy, 7, c, 0.4 + 0.15 * Math.sin(t * 2 + gx));
    motes(g, t, w ? 10 : 6, mx - 22, ty - 10, 44, 46, ["#e0ff90", "#a0fff0"], w ? 1.6 : 1, 17);
    if (w) K.glow(g, mx, by - 10, 18 + Math.sin(t * 3) * 2, K.mix("#c8f080", col, 0.3), 0.3);
  }
  K.def("hollow", { body: hollowBody, anim: hollowAnim });

  // ============================================ Primal Den (3x3) ============================================
  // The alpha's lair: the skull of some colossal horned beast lies at the foot of a mossy crag, its gaping jaws the
  // doorway, war-paint in the owner's colour on its brow. Behind it giant ribs arch over a lodge of stitched hides.
  // Bones litter the trampled ground; a drying frame holds a painted hide; a claw-scored post hangs with teeth; a
  // fire smoulders. Eyes burn in the dark of the jaws; while it works the skull's sockets flare.
  const DN = { N: 96, skull: [48, 60], fire: [76, 88] };
  function denBody(g, col, s) {
    const N = DN.N, [sx, sy] = DN.skull; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // trampled, clawed earth
    const tg = g.createRadialGradient(48, 80, 4, 48, 80, 40); tg.addColorStop(0, "rgba(90,60,40,.55)"); tg.addColorStop(1, "rgba(90,60,40,0)"); K.ellipse(g, 48, 80, 42, 14, tg);
    for (let i = 0; i < 5; i++) { const x = 18 + K.hash(i, 1, 81) * 60, y = 78 + K.hash(i, 2, 81) * 12; for (let j = 0; j < 3; j++) K.line(g, x + j * 1.4, y, x + j * 1.4 + 4, y + 1.6, "rgba(30,18,10,.45)", 0.6); }
    K.ellipse(g, 66, 66, 36, 14, "rgba(6,10,4,.3)");
    // ---- the crag behind ----
    rock(g, 50, 34, 40, 30, 13, { col: "#857a6c" }); rock(g, 20, 56, 38, 42, 11, { col: "#7a7064" }); rock(g, 78, 54, 38, 46, 12, { col: "#7a7064" });
    for (const [x0, y0, x1, y1, b] of [[40, 14, 20, 46, -5], [60, 14, 82, 44, 6]]) K.limb(g, x0, y0, x1, y1, 4, 1.2, b, { scale: 0.45 });
    K.foliage(g, 34, 22, 10, 6, { seed: 7, pal: LEAF, leaf: 1.8 }); K.foliage(g, 68, 16, 11, 6, { seed: 8, pal: LEAF, leaf: 1.8 });
    // ---- hide lodge with arching ribs ----
    const lodge = () => { g.beginPath(); g.moveTo(22, 74); g.bezierCurveTo(20, 46, 34, 30, 48, 30); g.bezierCurveTo(62, 30, 76, 46, 74, 74); g.closePath(); };
    lodge(); g.fillStyle = "#8a6440"; g.fill();
    g.save(); lodge(); g.clip();
    // panels of hide, each a slightly different tone, stitched
    for (let i = 0; i < 6; i++) { const x = 20 + i * 9.5; g.fillStyle = ["#9a7048", "#7e5a38", "#a47a50", "#86603c", "#946a44", "#7a5434"][i]; g.beginPath(); g.moveTo(x, 76); g.quadraticCurveTo(x + 1 + (i - 2.5) * 1.5, 50, 48 + (i - 2.5) * 2, 28); g.lineTo(48 + (i - 1.5) * 2, 28); g.quadraticCurveTo(x + 10 + (i - 2.5) * 1.5, 50, x + 9.5, 76); g.closePath(); g.fill(); }
    for (let i = 1; i < 6; i++) { const x = 20 + i * 9.5; g.beginPath(); g.moveTo(x, 76); g.quadraticCurveTo(x + 1 + (i - 2.5) * 1.5, 50, 48 + (i - 2.5) * 2, 28); g.setLineDash([1, 1.2]); g.strokeStyle = "rgba(240,220,180,.6)"; g.lineWidth = 0.5; g.stroke(); g.setLineDash([]); g.strokeStyle = "rgba(40,24,12,.5)"; g.lineWidth = 0.6; g.stroke(); }
    // team-painted claw marks on the hide
    for (const [cx2, cy2] of [[30, 50], [66, 48]]) for (let j = 0; j < 3; j++) K.line(g, cx2 + j * 2.6 - 2.4, cy2 - 6, cx2 + j * 2.6, cy2 + 6, K.alpha(col, 0.95), 2.0);
    const lg = g.createLinearGradient(20, 0, 76, 0); lg.addColorStop(0, "rgba(255,230,190,.22)"); lg.addColorStop(0.5, "rgba(0,0,0,0)"); lg.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = lg; g.fillRect(18, 26, 60, 52);
    g.restore(); lodge(); g.strokeStyle = OUT; g.lineWidth = 0.9; g.stroke();
    // giant ribs arching over it, back to front
    const BONE = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, "#f4ead0"); gr.addColorStop(1, "#b8a882"); return gr; };
    for (const [w2, top, foot, th] of [[24, 25, 66, 4], [30, 32, 76, 5]]) {
      for (const sd of [-1, 1]) {
        const x0 = 48 + sd * w2;
        cLimb(g, [[x0, foot], [48 + sd * w2 * 1.12, foot - 24], [48 + sd * w2 * 0.75, top], [48 + sd * 4, top - 3]], th, th * 0.45, { fill: BONE(x0, top, x0, foot), grain: "bonegrain", lit: "rgba(255,255,245,.5)", dark: "rgba(80,60,30,.35)", out: OUT, lw: 0.8 });
        K.ellipse(g, x0, foot + 0.5, th * 0.9, 1.1, "rgba(0,0,0,.4)");
      }
    }
    // a spine ridge along the top
    for (let i = 0; i < 4; i++) K.ellipse(g, 48, 22 + i * 3.4, 2.2 - i * 0.2, 1.4, "#e0d4b4", OUT, 0.5);
    // ---- the skull: horns, cranium, slanted sockets, sabre fangs; the jaws are the door ----
    for (const sd of [-1, 1]) {
      const hp = cLimb(g, [[sx + sd * 12, sy - 11], [sx + sd * 30, sy - 8], [sx + sd * 40, sy - 18], [sx + sd * 33, sy - 36]], 9, 1.2, { fill: (() => { const gr = g.createLinearGradient(sx + sd * 12, sy - 10, sx + sd * 36, sy - 34); gr.addColorStop(0, "#e8dcc0"); gr.addColorStop(0.55, "#a08a68"); gr.addColorStop(1, "#2a1e14"); return gr; })(), lit: "rgba(255,250,235,.4)", dark: "rgba(40,24,10,.45)", out: OUT, n: 30 });
      g.save(); K.poly(g, hp); g.clip();
      for (let i = 1; i < 12; i++) { const u = i / 12, [px, py] = bez([[sx + sd * 12, sy - 11], [sx + sd * 30, sy - 8], [sx + sd * 40, sy - 18], [sx + sd * 33, sy - 36]], u); g.beginPath(); g.arc(px, py, 6, 0, TAU); g.strokeStyle = "rgba(50,34,16,.32)"; g.lineWidth = 0.55; g.stroke(); }
      g.restore();
    }
    const cr = () => { g.beginPath(); g.moveTo(sx - 18, sy - 2); g.bezierCurveTo(sx - 20, sy - 10, sx - 16, sy - 19, sx, sy - 20); g.bezierCurveTo(sx + 16, sy - 19, sx + 20, sy - 10, sx + 18, sy - 2); g.bezierCurveTo(sx + 17, sy + 4, sx + 14, sy + 7, sx + 13, sy + 11); g.quadraticCurveTo(sx, sy + 15, sx - 13, sy + 11); g.bezierCurveTo(sx - 14, sy + 7, sx - 17, sy + 4, sx - 18, sy - 2); g.closePath(); };
    cr(); const sg = g.createRadialGradient(sx - 7, sy - 12, 1, sx, sy - 2, 24); sg.addColorStop(0, "#fff8e6"); sg.addColorStop(0.5, "#ddd0ae"); sg.addColorStop(1, "#86765a"); g.fillStyle = sg; g.fill();
    g.save(); cr(); g.clip();
    K.detail(g, sx - 21, sy - 21, 42, 37, "bonegrain", { scale: 0.4, a: 0.9 });
    K.detail(g, sx - 21, sy - 21, 42, 37, "mottle", { scale: 0.5, a: 0.22, mode: "multiply" });
    for (let i = 0; i < 22; i++) K.circle(g, sx - 16 + K.hash(i, 1, 91) * 32, sy - 18 + K.hash(i, 2, 91) * 30, 0.4 + K.hash(i, 3, 91) * 0.6, "rgba(90,70,40,.3)");
    // cheekbones and the long snout between the sockets
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sx + sd * 18, sy - 2); g.quadraticCurveTo(sx + sd * 12, sy + 1, sx + sd * 7, sy + 10); g.strokeStyle = "rgba(90,70,40,.45)"; g.lineWidth = 0.8; g.stroke(); }
    g.beginPath(); g.moveTo(sx - 5, sy - 6); g.quadraticCurveTo(sx - 6, sy + 4, sx - 4, sy + 12); g.moveTo(sx + 5, sy - 6); g.quadraticCurveTo(sx + 6, sy + 4, sx + 4, sy + 12); g.strokeStyle = "rgba(255,250,235,.5)"; g.lineWidth = 0.7; g.stroke();
    K.line(g, sx + 0.5, sy - 20, sx - 0.5, sy - 13, "rgba(70,50,30,.55)", 0.6); K.line(g, sx - 0.5, sy - 13, sx + 1.5, sy - 9, "rgba(70,50,30,.55)", 0.5);
    // war paint in the owner's colour: three claw-rakes across the brow
    for (let j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(sx - 9 + j * 4.5, sy - 18); g.quadraticCurveTo(sx - 6 + j * 4.5, sy - 14, sx - 7 + j * 5.5, sy - 9.5); g.strokeStyle = K.alpha(col, 0.98); g.lineWidth = 2.4; g.lineCap = "round"; g.stroke(); }
    // moss on the crown
    g.fillStyle = K.pat(g, "moss", 0.5); g.beginPath(); g.ellipse(sx + 10, sy - 16, 7, 3.4, 0.3, 0, TAU); g.fill();
    g.restore(); cr(); g.strokeStyle = OUT; g.lineWidth = 1; g.stroke();
    // heavy brow ridges over slanted sockets
    for (const sd of [-1, 1]) {
      g.save(); g.translate(sx + sd * 9, sy - 6); g.rotate(sd * -0.42);
      g.beginPath(); g.moveTo(-5.4, 0); g.quadraticCurveTo(0, -4.2, 5.4, 0); g.quadraticCurveTo(0, 2.8, -5.4, 0); g.fillStyle = "#0e0704"; g.fill(); g.strokeStyle = "rgba(90,70,40,.8)"; g.lineWidth = 0.7; g.stroke();
      g.beginPath(); g.moveTo(-6, -1); g.quadraticCurveTo(0, -5.8, 6, -1); g.strokeStyle = "#f8f0dc"; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = OUT; g.lineWidth = 0.4; g.stroke();
      g.restore();
    }
    // nasal slits at the end of the snout
    for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sx + sd * 2, sy + 7, 1, 2.2, sd * 0.3, 0, TAU); g.fillStyle = "#1a100a"; g.fill(); }
    // the jaws: upper teeth and two sabre fangs over a dark doorway, the lower jaw lying in front
    g.beginPath(); g.moveTo(sx - 13, sy + 11); g.quadraticCurveTo(sx, sy + 15, sx + 13, sy + 11); g.lineTo(sx + 14, sy + 27); g.quadraticCurveTo(sx, sy + 30, sx - 14, sy + 27); g.closePath();
    const dg = g.createLinearGradient(0, sy + 10, 0, sy + 28); dg.addColorStop(0, "#020101"); dg.addColorStop(1, "#2a1a0e"); g.fillStyle = dg; g.fill();
    for (let i = 0; i < 7; i++) { const x = sx - 8 + i * 2.7, y = sy + 12.4 + Math.sin((i + 0.5) / 7 * Math.PI) * 1.6; K.poly(g, [[x - 1.2, y - 0.5], [x, y + 3.2], [x + 1.2, y - 0.5]], "#d8ccac", OUT, 0.45); }
    for (const sd of [-1, 1]) { const fx = sx + sd * 11; g.beginPath(); g.moveTo(fx - 2.2, sy + 10.5); g.quadraticCurveTo(fx - sd * 0.5, sy + 20, fx - sd * 3, sy + 26); g.quadraticCurveTo(fx + sd * 1.6, sy + 19, fx + 2.2, sy + 10.5); g.closePath(); const fg = g.createLinearGradient(fx - 2, 0, fx + 2, 0); fg.addColorStop(0, "#fffaf0"); fg.addColorStop(1, "#b8a880"); g.fillStyle = fg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke(); }
    g.beginPath(); g.moveTo(sx - 18, sy + 25); g.quadraticCurveTo(sx, sy + 33, sx + 18, sy + 25); g.lineTo(sx + 17, sy + 29.5); g.quadraticCurveTo(sx, sy + 37.5, sx - 17, sy + 29.5); g.closePath();
    const jg = g.createLinearGradient(0, sy + 25, 0, sy + 34); jg.addColorStop(0, "#f0e6cc"); jg.addColorStop(1, "#8a7a5a"); g.fillStyle = jg; g.fill();
    g.save(); g.clip(); K.detail(g, sx - 19, sy + 24, 38, 14, "bonegrain", { scale: 0.35, a: 0.85, sy: 0.2 }); g.restore(); g.strokeStyle = OUT; g.lineWidth = 0.9; g.stroke();
    for (let i = 0; i < 8; i++) { const x = sx - 11 + i * 3.1, y = sy + 26.5 + Math.sin((i + 0.5) / 8 * Math.PI) * 3.4; K.poly(g, [[x - 1.2, y + 0.4], [x, y - (i === 0 || i === 7 ? 5 : 2.6)], [x + 1.2, y + 0.4]], "#e8dcc0", OUT, 0.45); }
    // a fence of tusks driven into the ground either side of the jaws
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
      const bx = sx + sd * (23 + i * 6.5), by = 84 - i * 3, h = 17 - i * 2.5;
      cLimb(g, [[bx, by], [bx + sd * 1, by - h * 0.5], [bx - sd * 1, by - h * 0.9], [bx - sd * 5, by - h]], 4, 0.6, { fill: BONE(bx, by - h, bx, by), grain: "bonegrain", grainScale: 0.25, lit: "rgba(255,255,245,.5)", dark: "rgba(80,60,30,.35)", out: OUT, lw: 0.6, n: 14 });
      K.ellipse(g, bx, by + 0.4, 2.4, 0.9, "rgba(30,20,10,.55)");
    }
    // cloth pennons knotted to the horn tips
    for (const sd of [-1, 1]) K.banner(g, sx + sd * 33 - 3.5, sy - 36, 7, 18, col, "leaf");
    // the owner's paint bound round the tusks of the fence
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const bx = sx + sd * (23 + i * 6.5), by2 = 84 - i * 3, h2 = 17 - i * 2.5; K.line(g, bx - sd * 0.6 - 2.4, by2 - h2 * 0.55, bx - sd * 0.6 + 2.4, by2 - h2 * 0.55, K.shade(col, -0.5), 3.2, "butt"); K.line(g, bx - sd * 0.6 - 2.4, by2 - h2 * 0.55, bx - sd * 0.6 + 2.4, by2 - h2 * 0.55, col, 2.2, "butt"); }
    // glowing fungus on the skull
    K.mushroom(g, sx + 15, sy - 9, 1.6, 2, "#80f0c0"); K.mushroom(g, sx + 17.5, sy - 7.5, 1.1, 1.4, "#a0ffd0");
    // ---- clutter: bones, drying frame with a painted hide, a clawed post with teeth, a fire pit ----
    bone(g, 14, 88, 24, 84, 2.2); bone(g, 60, 92, 70, 94, 1.8); bone(g, 84, 76, 90, 82, 1.8); bone(g, 34, 92, 40, 89, 1.5);
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(28 + i * 2.6, 96, 5, Math.PI * 1.15, Math.PI * 1.6); g.strokeStyle = "#d8ccb0"; g.lineWidth = 1; g.stroke(); }
    // small skull
    K.ellipse(g, 89, 90, 3, 2.4, "#e6dcc0", OUT, 0.6); K.circle(g, 88, 89.6, 0.7, "#1a100a"); K.circle(g, 90.2, 89.6, 0.7, "#1a100a");
    // drying frame (left)
    const fx = 4, fb = 82;
    K.line(g, fx + 1, fb, fx + 1, fb - 24, "#4a3220", 1.4); K.line(g, fx + 15, fb, fx + 15, fb - 24, "#4a3220", 1.4); K.line(g, fx, fb - 23, fx + 16, fb - 23, "#5a3e24", 1.2);
    g.beginPath(); g.moveTo(fx + 2.5, fb - 22); g.quadraticCurveTo(fx + 8, fb - 24, fx + 13.5, fb - 22); g.lineTo(fx + 14, fb - 9); g.quadraticCurveTo(fx + 12, fb - 5, fx + 8, fb - 6); g.quadraticCurveTo(fx + 4, fb - 5, fx + 2, fb - 9); g.closePath();
    const hg = g.createLinearGradient(fx, 0, fx + 16, 0); hg.addColorStop(0, "#c49a6a"); hg.addColorStop(1, "#7a5634"); g.fillStyle = hg; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.7; g.stroke();
    for (let j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(fx + 6 + j * 2.6, fb - 19); g.quadraticCurveTo(fx + 8 + j * 2.6, fb - 15, fx + 7 + j * 3, fb - 10); g.strokeStyle = col; g.lineWidth = 1.2; g.lineCap = "round"; g.stroke(); }
    for (const [ax, ay] of [[fx + 2.5, fb - 21], [fx + 13.5, fb - 21], [fx + 2.4, fb - 10], [fx + 13.8, fb - 10]]) K.line(g, ax, ay, ax + (ax < fx + 8 ? -1.5 : 1.5), ay - 1, "#3a2a18", 0.5);
    // clawed post hung with teeth and the owner's cloth (right)
    const px = 88, pb = 70;
    g.save(); g.beginPath(); g.roundRect(px - 2.5, pb - 30, 5, 30, 1.5); g.clip(); g.fillStyle = K.pat(g, "bark", 0.4, px, pb); g.fillRect(px - 3, pb - 31, 6, 32); const pg = g.createLinearGradient(px - 2.5, 0, px + 2.5, 0); pg.addColorStop(0, "rgba(255,230,190,.2)"); pg.addColorStop(1, "rgba(0,0,0,.45)"); g.fillStyle = pg; g.fillRect(px - 3, pb - 31, 6, 32); g.restore();
    K.rrect(g, px - 2.5, pb - 30, 5, 30, 1.5, null, OUT, 0.7);
    for (let j = 0; j < 3; j++) K.line(g, px - 2, pb - 18 + j * 1.6, px + 2, pb - 21 + j * 1.6, "#e8d4b0", 0.5);
    K.banner(g, px - 3.5, pb - 29, 7, 19, col, "leaf");
    for (let i = 0; i < 4; i++) { K.line(g, px - 2 + i * 1.4, pb - 17, px - 2 + i * 1.4, pb - 13, "rgba(60,40,20,.8)", 0.4); K.poly(g, [[px - 2.6 + i * 1.4, pb - 13], [px - 2 + i * 1.4, pb - 10], [px - 1.4 + i * 1.4, pb - 13]], "#f0e6cc", OUT, 0.3); }
    // fire pit
    const [fx2, fy2] = DN.fire;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; K.ellipse(g, fx2 + Math.cos(a) * 5.5, fy2 + Math.sin(a) * 2.4, 1.7, 1.1, "#8e8676", OUT, 0.4); }
    K.ellipse(g, fx2, fy2, 4.2, 1.8, "#1a1210");
    for (let i = 0; i < 4; i++) K.line(g, fx2 - 3 + i * 2, fy2 + 0.8, fx2 - 1 + i * 1.4, fy2 - 1.2, "#3a2414", 0.9);
    fern(g, 92, 60, 6, -1.0, "#5e8e38"); fern(g, 6, 58, 6, -2.2, "#5e8e38");
    g.restore();
  }
  function denAnim(g, col, s, t, x, smoke) {
    const N = DN.N, k = s / N, w = isWork(x), [sx, sy] = DN.skull; g.scale(k, k);
    // eyes in the dark of the jaws
    const blink = (t * 0.37) % 1 < 0.04;
    if (!blink) for (const ex of [sx - 3.5, sx + 3.5]) { K.glow(g, ex, sy + 20, 4, "#ffb040", 0.45); K.circle(g, ex, sy + 20, 0.9, "#ffe090"); }
    // the skull's sockets smoulder (flare while it works)
    const fl = w ? 0.7 + 0.3 * Math.sin(t * 6) : 0.25 + 0.1 * Math.sin(t * 1.5), sc = K.mix("#ff9040", col, 0.75);
    for (const sd of [-1, 1]) { K.glow(g, sx + sd * 9, sy - 6.5, 7 + fl * 3, sc, 0.5 * fl); K.circle(g, sx + sd * 9 - sd * 0.8, sy - 6.2, 0.9 + fl * 0.7, K.alpha(K.mix("#ffe0a0", col, 0.2), 0.6 + 0.4 * fl)); }
    // fungus glow
    K.glow(g, sx + 16, sy - 11, 5, "#90ffd0", 0.35 + 0.15 * Math.sin(t * 2));
    // the fire
    const [fx, fy] = DN.fire;
    K.glow(g, fx, fy - 2, 11 + Math.sin(t * 9) * 1, "#ff8030", 0.45);
    for (let i = 0; i < 3; i++) { const h = 3.5 + Math.sin(t * 8 + i * 2) * 1.2; g.beginPath(); g.moveTo(fx - 2.2 + i * 1.8, fy); g.quadraticCurveTo(fx - 2.6 + i * 1.8, fy - h * 0.6, fx - 1.4 + i * 1.8 + Math.sin(t * 6 + i), fy - h); g.quadraticCurveTo(fx - 0.4 + i * 1.8, fy - h * 0.5, fx - 0.4 + i * 1.8, fy); g.fillStyle = i === 1 ? "#ffd060" : "#ff7a20"; g.fill(); }
    smoke.push([fx * k, (fy - 4) * k, w ? 0.55 : 0.35]);
    if (w) { const u = (t * 0.5) % 1; K.glow(g, sx, sy + 22 - u * 6, 10 + u * 6, sc, 0.25 * (1 - u)); }
  }
  K.def("den", { body: denBody, anim: denAnim });

  // ============================================ Skyroot Eyrie (3x3) ============================================
  // A tall, twisting skyroot grown out of a mossy crag, its roots gripping the stones. Its limbs end in flat pads of
  // leaves, each carrying a great woven nest; the topmost, largest, crowns the tree. A rope ladder climbs the trunk,
  // a swaying rope bridge links two nests, perches fly the owner's pennants. Eggs glow in the nests; a great bird
  // wheels round the crown, two while the eyrie works.
  const EY = { N: 96, nests: [[17, 16, 11, 3.6], [81, 2, 11, 3.8], [50, -44, 16, 5.2]], poles: [[26, 13, 10], [89, -1, 10], [63, -47, 12]], lamps: [[32, 32], [66, 22], [36, -10]],
    TP: [[48, 86], [33, 52], [66, 12], [50, -40]] };
  function eyrieBody(g, col, s) {
    const N = EY.N, TP = EY.TP; g.save(); g.scale(s / N, s / N);
    K.yardCourt(g, N, col);
    // the tree's long shadow
    g.fillStyle = "rgba(6,10,4,.24)"; g.beginPath(); g.moveTo(54, 86); g.lineTo(92, 70); g.quadraticCurveTo(102, 70, 98, 78); g.lineTo(60, 92); g.closePath(); g.fill();
    K.ellipse(g, 94, 72, 14, 5, "rgba(6,10,4,.22)");
    // ---- the crag the tree grows from ----
    rock(g, 56, 74, 30, 14, 24); rock(g, 30, 76, 26, 15, 21);
    // back foliage, darker, so the crown has depth
    const DK = ["#14240e", "#1e3414", "#2c4a1c", "#3e6224", "#527a2c"];
    for (const [x, y, rx2, ry2, sd] of [[38, -26, 16, 9, 11], [64, -8, 14, 8, 12], [30, 10, 12, 6, 13]]) K.foliage(g, x, y, rx2, ry2, { seed: sd * 29, pal: DK, leaf: 2 });
    // ---- limbs out to the nests (behind the trunk where they leave it) ----
    const at = (u) => bez(TP, u);
    let p = at(0.42); cLimb(g, [p, [p[0] - 10, p[1] - 2], [26, 26], [14, 20]], 7, 2.6, { knot: 1 });
    p = at(0.58); cLimb(g, [p, [p[0] + 10, p[1] - 2], [72, 12], [84, 6]], 7, 2.6, { knot: 2 });
    p = at(0.76); cLimb(g, [p, [p[0] - 8, p[1] - 2], [36, -10], [26, -18]], 5, 2, { knot: 3 });
    p = at(0.86); cLimb(g, [p, [p[0] + 6, p[1] - 4], [66, -22], [72, -28]], 4.5, 1.8, { knot: 4 });
    // ---- the trunk: tall, twisting, buttressed ----
    const tp = cLimb(g, TP, 19, 8, { scale: 0.6, knot: 5, taper: 0.8, n: 40 });
    g.save(); K.poly(g, tp); g.clip();
    for (const ph of [0, 1.6, 3.2, 4.8]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40, [x, y] = at(u), half = 9.5 - u * 5.5; g.lineTo(x + Math.sin(u * 9 + ph) * half * 0.85, y); } g.strokeStyle = "rgba(20,12,6,.42)"; g.lineWidth = 0.9; g.stroke(); }
    for (const ph of [0.8, 3.9]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const u = i / 40, [x, y] = at(u), half = 9 - u * 5; g.lineTo(x + Math.sin(u * 7 + ph) * half * 0.7, y); } g.strokeStyle = "rgba(140,255,220,.2)"; g.lineWidth = 2; g.stroke(); g.strokeStyle = "rgba(210,255,240,.5)"; g.lineWidth = 0.5; g.stroke(); }
    // moss on the lower trunk
    g.fillStyle = K.pat(g, "moss", 0.5); g.globalAlpha = 0.7; g.beginPath(); g.ellipse(40, 70, 6, 12, 0.3, 0, TAU); g.fill(); g.globalAlpha = 1;
    g.restore();
    // a hollow in the trunk with a warm light
    K.ellipse(g, 43, 54, 3.2, 4.8, "#1a0f06", OUT, 0.6); K.ellipse(g, 43, 55, 2.1, 3.2, "#e0903a"); K.ellipse(g, 42.6, 54, 1.3, 1.9, "#ffe0a0");
    // buttress roots gripping the crag
    for (const [x1, y1, c1, c2] of [[14, 84, [36, 80], [22, 76]], [84, 88, [60, 82], [74, 80]], [30, 94, [42, 88], [34, 90]], [66, 95, [56, 88], [62, 92]]]) cLimb(g, [[48 + (x1 < 48 ? -5 : 5), 80], c1, c2, [x1, y1]], 8, 1.6, { scale: 0.45 });
    rock(g, 22, 92, 18, 9, 22); rock(g, 80, 94, 20, 9, 23, { moss: 0.5 });
    // ---- leaf pads under the nests and through the crown ----
    for (const [x, y, rx2, ry2, sd] of [[17, 24, 16, 7, 1], [81, 10, 16, 7, 2], [27, -14, 12, 6, 3], [70, -24, 12, 6, 4], [50, -36, 22, 9, 5], [34, 40, 9, 5, 6], [62, 28, 9, 5, 7]])
      K.foliage(g, x, y, rx2, ry2, { seed: sd * 53, pal: LEAF, leaf: 2.1, blossom: sd % 2 ? "rgba(255,240,200,.9)" : null });
    // the nests
    EY.nests.forEach(([x, y, rx2, ry2], i) => nest(g, x, y, rx2, ry2, 40 + i, { deep: ry2 * 2 }));
    // feathers stuck in the nests' rims
    for (const [x, y, a] of [[8, 14, -0.8], [25, 14, 0.6], [73, 0, -0.7], [90, 0, 0.7], [36, -47, -0.6], [64, -47, 0.5]]) { g.save(); g.translate(x, y); g.rotate(a); K.ellipse(g, 0, -3, 1, 3.4, "#e8e0d0", OUT, 0.4); K.line(g, 0, 0, 0, -6, "#8a7a60", 0.4); K.ellipse(g, 0, -4.5, 0.9, 1.2, "#5a4a8a"); g.restore(); }
    // a roc brooding in the crown nest, crested in the owner's colour
    const [nx, ny] = EY.nests[2];
    const bg = g.createRadialGradient(nx - 2, ny - 6, 0, nx, ny - 3, 9); bg.addColorStop(0, "#a88a66"); bg.addColorStop(1, "#4a3828");
    K.ellipse(g, nx + 1, ny - 3, 8, 4.6, bg, OUT, 0.7);
    g.beginPath(); g.ellipse(nx + 4, ny - 3.4, 6, 3.4, -0.15, 0, TAU); g.fillStyle = "#3e2e22"; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.5; g.stroke();
    for (let i = 0; i < 4; i++) K.line(g, nx + 1 + i * 2, ny - 5 + i * 0.3, nx + 3 + i * 2, ny - 1.6, "rgba(200,170,130,.35)", 0.5);
    K.ellipse(g, nx - 6, ny - 6.5, 3.4, 3, "#c8b090", OUT, 0.6); K.ellipse(g, nx - 6.6, ny - 7.4, 1.6, 1.2, "rgba(255,250,235,.45)");
    K.poly(g, [[nx - 9, ny - 7.4], [nx - 12.6, ny - 6], [nx - 11.6, ny - 4.6], [nx - 9, ny - 5.4]], "#e8b040", OUT, 0.5);
    K.circle(g, nx - 7, ny - 7.2, 0.7, "#1a1008"); K.circle(g, nx - 7.2, ny - 7.4, 0.25, "#ffffff");
    for (const [dx, a] of [[-5.5, -0.9], [-4.6, -0.5], [-3.8, -0.15]]) { g.save(); g.translate(nx + dx, ny - 9); g.rotate(a); K.ellipse(g, 0, -2, 0.8, 2.4, col, K.shade(col, -0.6), 0.4); g.restore(); }
    // perches with the owner's pennants (cloth in anim)
    for (const [x, y, h] of EY.poles) K.flagpole(g, x, y, h);
    // a rope bridge sagging from the low nest to the trunk, a knotted climbing rope to the ground
    g.beginPath(); g.moveTo(25, 15); g.quadraticCurveTo(33, 24, 40, 22); g.strokeStyle = "#8a6a40"; g.lineWidth = 0.6; g.stroke();
    g.beginPath(); g.moveTo(25, 12); g.quadraticCurveTo(33, 21, 40, 19); g.stroke();
    for (let i = 1; i < 5; i++) { const u = i / 5, x = 25 + 15 * u, y = 15 + 2 * u * (1 - u) * 9 + 7 * u * u; K.line(g, x, y - 2.6, x, y + 0.4, "#6a4a2a", 0.9); }
    g.beginPath(); g.moveTo(11, 20); g.quadraticCurveTo(9, 50, 12, 82); g.strokeStyle = "#a08050"; g.lineWidth = 0.7; g.stroke();
    for (let y = 30; y < 80; y += 8) K.circle(g, 10 + (y - 20) * 0.02, y, 0.9, "#8a6a40");
    // seed-lanterns from the limbs
    for (const [lx, ly] of EY.lamps) seedLamp(g, lx, ly, ly - 6, K.mix("#ffe8a0", col, 0.65));
    // long cloths of the owner hanging from the low nests and the crown nest
    for (const [bx, by2, bh] of [[8, 19, 22], [27, 20, 18], [74, 5, 24], [86, 6, 20], [44, -39, 20], [57, -39, 20]]) K.banner(g, bx - 3.2, by2, 6.4, bh, col, "leaf");
    // foreground: ferns, toadstools, eggshell, a fallen feather
    fern(g, 6, 90, 7, -2.2, "#5e8e38"); fern(g, 92, 84, 7, -0.9, "#5e8e38");
    K.mushroom(g, 52, 93, 2, 3, "#d0a050"); K.mushroom(g, 56, 94.5, 1.4, 2, "#e8c070");
    for (const sd of [0, 1]) { g.beginPath(); g.ellipse(70 + sd * 4, 92 + sd, 2, 1.4, sd * 0.6, Math.PI * 0.1, Math.PI * 1.1); g.fillStyle = "#e8e0c8"; g.fill(); g.strokeStyle = OUT; g.lineWidth = 0.4; g.stroke(); }
    g.save(); g.translate(38, 94); g.rotate(-1.2); K.ellipse(g, 0, 0, 1, 3.6, "#e8e0d0", OUT, 0.4); K.ellipse(g, 0, -1.6, 0.9, 1.3, "#5a4a8a"); g.restore();
    g.restore();
  }
  function eyrieAnim(g, col, s, t, x) {
    const N = EY.N, k = s / N, w = isWork(x); g.scale(k, k);
    for (const [px, py, h] of EY.poles) K.pennant(g, px + 0.5, py - h + 0.5, col, t + px, 17, 8);
    for (const [lx, ly] of EY.lamps) K.glow(g, lx, ly + 0.5, 6 + Math.sin(t * 2.3 + lx) * 0.5, "#ffd070", 0.5);
    K.glow(g, 43, 54.5, 6, "#ffb060", 0.35);
    // eggs glowing in the low nests
    EY.nests.slice(0, 2).forEach(([nx, ny], i) => { for (let j = 0; j < 2; j++) { const ex = nx - 2.5 + j * 4, ey = ny - 0.4; const a = 0.6 + 0.4 * Math.sin(t * 2 + i * 2 + j); K.glow(g, ex, ey, 4, K.mix("#e8f0a0", col, 0.3), (w ? 0.55 : 0.3) * a); const gr = g.createRadialGradient(ex - 0.6, ey - 0.8, 0, ex, ey, 2); gr.addColorStop(0, "#fffbe8"); gr.addColorStop(1, "#c8b890"); K.ellipse(g, ex, ey, 1.5, 1.9, gr, "#4a3e24", 0.4); } });
    // great birds wheeling round the crown
    for (let i = 0; i < (w ? 2 : 1); i++) {
      const a = t * 0.55 + i * Math.PI, bx = 48 + Math.cos(a) * 42, by = -38 + Math.sin(a) * 12 + i * 10, fl = Math.sin(t * 7 + i), dir = -Math.sin(a) > 0 ? 1 : -1, sc = 1 + 0.15 * Math.sin(a);
      g.save(); g.translate(bx, by); g.scale(dir * sc, sc);
      K.ellipse(g, 0, 0, 3.4, 1.4, "#3a2e28");
      g.beginPath(); g.moveTo(-1.5, 0); g.quadraticCurveTo(-4, -4 * fl - 1, -9, -3 * fl); g.quadraticCurveTo(-5, -0.5, -1.5, 1); g.moveTo(1, 0); g.quadraticCurveTo(-1, -4 * fl - 1, -5, -4 * fl); g.quadraticCurveTo(-2, -0.5, 1, 1); g.fillStyle = "#4a3c34"; g.fill();
      K.poly(g, [[3.2, -0.6], [5, 0], [3.2, 0.5]], "#e0b040"); K.poly(g, [[-3.2, 0], [-6, -1.2], [-6, 1.2]], "#3a2e28");
      g.restore();
    }
    // a drifting feather
    const u = (t * 0.12) % 1; g.save(); g.translate(30 + Math.sin(t * 1.3) * 6, -20 + u * 90); g.rotate(Math.sin(t * 2) * 0.8); g.globalAlpha = Math.sin(u * Math.PI); K.ellipse(g, 0, 0, 0.8, 2.4, "#efe6d6"); g.restore();
    motes(g, t, 5, 20, -30, 56, 60, ["#e8ff90", "#ffe8a0"], 1, 21);
  }
  K.def("eyrie", { body: eyrieBody, anim: eyrieAnim });
})();
