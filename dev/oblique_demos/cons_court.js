// Brass & Aether, oblique view demos: Verdant Court buildings growing. Four ways, all generic: the finished art's
// pieces (kit.js RecPen) sprout, solidify or show through in an order that runs from the trunk out and up, so the
// crown, the flowers, the banners, the maw and the glows (switched on at the end) arrive last.
"use strict";
(() => {
  const { T, S, C, TAU, clamp, smooth, lerp, ease } = DM;
  const { BLUE } = CONS;
  const scene = () => ({
    id: "ct", w: 10, h: 8, x0: 0, y0: 8, vw: 312, vh: 236, seed: 11,
    blds: [{ kind: "heartgrove", ox: 0.7, oy: 2.6, col: BLUE, key: "heartgrove" }, { kind: "thornspitter", ox: 6.4, oy: 4.4, col: BLUE, key: "thornspitter", dir: 7 }],
  });
  const work = (p) => clamp((p - 0.08) / 0.86, 0, 1);
  // growth order: from the middle of the footprint outward and upward (trunk and roots, boughs, then the crown)
  const growRanks = (r) => CONS.ranks(r, "grow", (p) => p.z0 + 0.55 * Math.hypot(p.x - r.n / 2, (p.y - r.D * 0.55) * S) + (p.leafy ? 6 : 0) + p.i * 0.01, true);
  const overshoot = (u) => u >= 1 ? 1 : 1 - Math.pow(1 - u, 3) * Math.cos(u * 5.5);
  function each(c, f) {
    const p = clamp(c.v, 0, 1);
    DEMO.world(c, (b) => f(b, p));
    for (const b of c.sc.blds) if (p < 1) CONS.workers(c, b, "sprig", BLUE);
    c.parts.draw(c.g, null, c.lights);
  }
  // the footprint's middle on the card (map px)
  const mid = (b, r) => DM.bpt(b, r.n / 2, r.D * 0.55, 0);
  // the Sprig's seed: a mound of turned earth, a glowing seed and a sprout, the first moments of every option
  function seed(c, b, r, k, glowK) {
    if (k <= 0) return;
    const g = c.g, [x, y] = mid(b, r), s = Math.min(1, k * 2);
    g.save(); g.globalAlpha = Math.min(1, k * 3);
    g.fillStyle = "rgba(60,44,28,.7)"; g.beginPath(); g.ellipse(x, y, 7 * s + 2, 4 * s + 1, 0, 0, TAU); g.fill();
    g.fillStyle = "#5a4030"; g.beginPath(); g.ellipse(x, y - 0.5, 4 * s + 1, 2.2 * s + 0.5, 0, 0, TAU); g.fill();
    const sp = smooth(0.3, 1, k) * 7;
    if (sp > 0.5) {
      g.strokeStyle = "#5a8a32"; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y - 1); g.quadraticCurveTo(x + 1, y - sp * 0.6, x, y - sp); g.stroke();
      g.fillStyle = "#7ab84a"; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * 2, y - sp, 2.2, 1, sd * 0.5, 0, TAU); g.fill(); }
    }
    const gk = glowK == null ? 1 : glowK;
    g.globalCompositeOperation = "lighter"; g.globalAlpha = gk * (0.55 + 0.25 * Math.sin(c.t * 4));
    g.drawImage(DM.lightSprite("#a8ff80"), x - 12, y - 10, 24, 16);
    g.restore();
    if (gk > 0) c.lights.push({ x, y, r: 26, col: "#a8ff80", i: 0.6 * gk });
  }
  function motes(c, b, r, rate, o) {
    if (c.dt <= 0) return;
    o = o || {};
    const [x, y] = mid(b, r), n = r.n;
    if (Math.random() < rate * c.dt) {
      if (o.inward) { const a = Math.random() * TAU, d = n * 0.9; c.parts.add({ type: "mote", x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.6, vx: -Math.cos(a) * d / 1.2, vy: -Math.sin(a) * d * 0.6 / 1.2, max: 1.2, r: 1.1, lit: true }); }
      else c.parts.add({ type: "mote", x: x + (Math.random() - 0.5) * n * 0.8, y: y + (Math.random() - 0.5) * n * 0.4, vx: (Math.random() - 0.5) * 6, vy: -10 - Math.random() * 14, max: 1.6 + Math.random(), r: 1, lit: true });
    }
  }

  // A: seed and sapling. The Sprig plants a glowing seed; a sprout; then the art's pieces sprout one after another
  // from the middle out and up, each swelling from its own base with a little spring: roots and trunk, boughs, the
  // crown blob by blob, then wisteria, banners, the maw. At the end the lights wake.
  function drawA(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p);
      if (p >= 1) { CONS.finished(c, b, k); return; }
      const rk = growRanks(r), w = work(p);
      seed(c, b, r, 1, 1 - smooth(0.1, 0.4, p));
      CONS.pieces(c, b, (pc) => {
        if (pc.glow) return false;
        const len = pc.leafy ? 0.08 : 0.05, s = rk[pc.i] * (1 - len), u = (w - s) / len;
        if (u <= 0) return false;
        if (u >= 1) return true;
        return { sc: Math.max(0.02, overshoot(u)), a: Math.min(1, u * 4) };
      }, { shadowVis: (pc) => rk[pc.i] < w - 0.05 });
      motes(c, b, r, 10 * (1 - w * 0.5));
    });
  }

  // B: root weave. Roots crawl out from the seed over the plot; a lattice of woven vines climbs in the exact shape of
  // the finished building; then the building fills in through the weave from the ground up (each piece greening
  // from a pale sap colour) and the weave dissolves into it.
  function drawB(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p);
      if (p >= 1) { CONS.finished(c, b, k); return; }
      seed(c, b, r, 1, 1 - smooth(0.05, 0.25, p));
      roots(c, b, r, smooth(0.02, 0.3, p));
      const top = r.zMax, latH = top * smooth(0.12, 0.62, p), fillH = top * smooth(0.45, 0.97, p);
      CONS.pieces(c, b, (pc) => {
        if (pc.glow || pc.z0 >= fillH) return false;
        const u = clamp((fillH - pc.z0) / 18, 0, 1), tint = [150, 210, 100, 0.45 * (1 - u)];
        return pc.z1 <= fillH ? (u >= 1 ? true : { tint }) : { cut: fillH, tint };
      }, { shadowVis: (pc) => pc.z1 <= fillH });
      lattice(c, b, r, latH, 1 - smooth(0.8, 0.98, p), fillH);
      if (latH > 2 && latH < top) motes(c, b, r, 6);
    });
  }
  // roots: curling strokes from the middle out over the plot, longer as k grows, their tips glowing
  function roots(c, b, r, k) {
    if (k <= 0) return;
    const g = c.g, [x, y] = mid(b, r), n = r.n, R = OB.rng(r.kind.length * 13), N = Math.round(5 + n / 14);
    g.save(); g.lineCap = "round";
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU + R() * 0.5, len = n * (0.35 + R() * 0.25) * ease(clamp(k * 1.3 - R() * 0.3, 0, 1)), bend = (R() - 0.5) * 1.2;
      if (len < 1) continue;
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len * 0.62, mx = x + Math.cos(a + bend) * len * 0.55, my = y + Math.sin(a + bend) * len * 0.34;
      g.strokeStyle = "#4a3424"; g.lineWidth = 2.2 * (1 - k * 0.2); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      g.strokeStyle = "#7a5a3c"; g.lineWidth = 0.8; g.stroke();
      g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.7 * (1 - smooth(0.7, 1, k) * 0.6);
      g.drawImage(DM.lightSprite("#b0ff80"), ex - 5, ey - 4, 10, 8);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    }
    g.restore();
  }
  // the weave: a lattice of vines (a pattern) masked by the finished building's silhouette, shown up to height h
  function lattice(c, b, r, h, a, fillH) {
    if (h <= 0 || a <= 0) return;
    if (!r.weave) {
      const sol = DM.solid(r), cv = DM.canvas(sol.width, sol.height), g = cv.getContext("2d"), k = r.k;
      g.lineCap = "round";
      for (let pass = 0; pass < 2; pass++) for (let d = -cv.height; d < cv.width + cv.height; d += 7 * k) {
        g.strokeStyle = pass ? "#8ab050" : "#3e3020"; g.lineWidth = (pass ? 1.2 : 2.4) * k;
        g.beginPath(); for (let y = 0; y <= cv.height; y += 4 * k) g.lineTo(d + y * 0.6 + Math.sin(y * 0.15 + d) * 1.5 * k, y); g.stroke();
        g.beginPath(); for (let y = 0; y <= cv.height; y += 4 * k) g.lineTo(d - y * 0.6 + Math.sin(y * 0.13 + d * 0.7) * 1.5 * k + cv.height * 0.6, y); g.stroke();
      }
      for (let i = 0; i < 260; i++) { const x = (i * 97.3) % cv.width, y = (i * 61.7) % cv.height; g.fillStyle = i % 3 ? "#6aa040" : "#e8f0a0"; g.beginPath(); g.ellipse(x, y, 1.6 * k, 0.8 * k, i, 0, TAU); g.fill(); }
      g.globalCompositeOperation = "destination-over"; g.fillStyle = "rgba(60,90,40,.35)"; g.fillRect(0, 0, cv.width, cv.height);
      g.globalCompositeOperation = "destination-in"; g.drawImage(sol, 0, 0);
      r.weave = cv;
    }
    // shown below the screen line of height h at the footprint's front, faded where the building has filled in
    const slot = c.slot(b), cv = r.weave;
    if (!slot.wv || slot.wv.width !== cv.width) slot.wv = DM.canvas(cv.width, cv.height);
    const g = slot.wv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    const line = r.oy + (r.D * S - h * C) * r.k, fill = r.oy + (r.D * S - fillH * C) * r.k;
    g.drawImage(cv, 0, 0);
    g.globalCompositeOperation = "destination-out";
    g.fillRect(0, 0, cv.width, Math.max(0, line));
    const gr = g.createLinearGradient(0, fill - 30 * r.k, 0, fill + 6 * r.k); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.85)");
    g.fillStyle = gr; g.fillRect(0, fill - 30 * r.k, cv.width, cv.height);
    g.globalCompositeOperation = "source-over";
    DM.put(c.g, b, r, slot.wv, a);
  }

  // C: glowing bud. A closed bud of petals in the owner's colour swells on the plot, lit from within, the building
  // taking shape inside it (seen through the petals); its light quickens near the end; at 100% the petals unfurl
  // outward and fall away.
  function drawC(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p), m = c.mem.open || (c.mem.open = {});
      if (p < 1) m[b.key] = null; else if (m[b.key] == null) { m[b.key] = c.t; petals(c, b, r); }
      const open = m[b.key] == null ? 0 : clamp((c.t - m[b.key]) / 0.9, 0, 1);
      seed(c, b, r, 1 - smooth(0.05, 0.2, p), 1 - smooth(0.05, 0.2, p));
      const grow = smooth(0.03, 0.85, p);
      if (p >= 1) CONS.finished(c, b, k);
      else { const rk = growRanks(r), w = work(p); CONS.pieces(c, b, (pc) => !pc.glow && rk[pc.i] < w, { shadowA: 0 }); }
      bud(c, b, r, grow, open, p);
    });
  }
  function bud(c, b, r, grow, open, p) {
    if (open >= 1 || grow <= 0) return;
    const g = c.g, [x, y] = mid(b, r), n = r.n, H = Math.min(r.zMax, CONS.mass(r) * 1.35) * C * (0.25 + 0.75 * grow), W = n * 0.52 * (0.3 + 0.7 * grow), N = 9;
    const col = OB.mix(b.col, "#7ab84a", 0.45), beat = 0.5 + 0.5 * Math.sin(c.t * (2 + p * 9));
    g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = (0.35 + 0.35 * beat) * (1 - open);
    g.drawImage(DM.lightSprite("#c8ff9a"), x - W * 1.3, y - H * 1.05, W * 2.6, H * 1.5); g.restore();
    c.lights.push({ x, y: y - H * 0.4, r: n * 0.9, col: "#b0ff90", i: (0.5 + 0.4 * beat) * (1 - open) });
    // petals: back ones first, then the front ones (more see-through, so the building shows inside)
    const order = Array.from({ length: N }, (_, i) => i).sort((i, j) => Math.sin(i / N * TAU) - Math.sin(j / N * TAU));
    for (const i of order) {
      const a = i / N * TAU, front = Math.sin(a), bx = x + Math.cos(a) * W * 0.55, by = y + front * W * 0.3;
      const fall = ease(open), lean = Math.cos(a) * (0.12 + fall * 1.3);
      const tipX = bx + Math.sin(lean) * H * (1 - fall * 0.5) + Math.cos(a) * fall * W * 0.6, tipY = by - Math.cos(lean) * H * (1 - fall * 0.85) + front * fall * W * 0.4;
      const pw = W * 0.42;
      g.save(); g.globalAlpha = (front > 0 ? 0.62 : 0.92) * (1 - smooth(0.6, 1, open));
      const grd = g.createLinearGradient(bx, by, tipX, tipY); grd.addColorStop(0, OB.css(OB.mix(col, "#203010", 0.45))); grd.addColorStop(0.6, OB.css(col)); grd.addColorStop(1, OB.css(OB.mix(col, "#f0ffd0", 0.4)));
      g.fillStyle = grd; g.beginPath(); g.moveTo(bx - pw * 0.3, by);
      g.bezierCurveTo(bx - pw, by - H * 0.4, tipX - pw * 0.6, tipY + H * 0.2, tipX, tipY);
      g.bezierCurveTo(tipX + pw * 0.6, tipY + H * 0.2, bx + pw, by - H * 0.4, bx + pw * 0.3, by); g.closePath(); g.fill();
      g.strokeStyle = "rgba(20,40,10,.55)"; g.lineWidth = 0.6; g.stroke();
      g.strokeStyle = "rgba(230,255,200,.35)"; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo((bx + tipX) / 2 + 1, (by + tipY) / 2, tipX, tipY); g.stroke();
      g.restore();
    }
  }
  function petals(c, b, r) {
    if (c.dt <= 0) return;
    const [x, y] = mid(b, r), col = OB.css(OB.mix(b.col, "#7ab84a", 0.45));
    for (let i = 0; i < 22; i++) { const a = Math.random() * TAU; c.parts.add({ type: "petal", x: x + Math.cos(a) * r.n * 0.3, y: y - Math.random() * r.n * 0.5, vx: Math.cos(a) * 30, vy: -10 - Math.random() * 20, ay: 30, drag: 1.5, max: 1.8 + Math.random(), r: 1.8, col: i % 2 ? col : "#d8f0b0", rot: a, floor: y + 6 }); }
    for (let i = 0; i < 16; i++) { const a = Math.random() * TAU; c.parts.add({ type: "mote", x, y: y - r.n * 0.3, vx: Math.cos(a) * 40, vy: Math.sin(a) * 25 - 10, drag: 2, max: 1.4, r: 1.3, lit: true }); }
  }

  // D: Bloom rising. Motes of Bloom stream in over the plot and pool into light; the building rises out of the pool
  // as a luminous silhouette of itself, then solidifies piece by piece (trunk and roots first, crown and glows
  // last) while the light sinks back into the ground.
  function drawD(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p);
      const [x, y] = mid(b, r), n = r.n, pool = smooth(0.02, 0.25, p) * (1 - smooth(0.9, 1.0, p) * 0.7) * (p >= 1 ? 1 - k : 1);
      if (pool > 0) {
        const g = c.g; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.5 * pool;
        g.drawImage(DM.lightSprite("#a8f070"), x - n * 0.7, y - n * 0.42, n * 1.4, n * 0.84); g.restore();
        c.lights.push({ x, y, r: n * 0.8, col: "#a8f070", i: 0.8 * pool });
      }
      if (p >= 1) { CONS.finished(c, b, k); return; }
      motes(c, b, r, 40 * (1 - smooth(0.3, 0.5, p)), { inward: true });
      motes(c, b, r, 14 * smooth(0.25, 0.4, p));
      const rise = smooth(0.18, 0.6, p), top = r.zMax * rise, rk = growRanks(r), w = clamp((p - 0.45) / 0.5, 0, 1);
      CONS.pieces(c, b, (pc) => {
        if (pc.glow) return false;
        const u = (w - rk[pc.i] * 0.92) / 0.08;
        return u <= 0 ? false : u >= 1 ? true : { tint: [210, 255, 170, 1 - u], a: Math.min(1, u * 2) };
      }, { shadowVis: (pc) => rk[pc.i] * 0.92 < w - 0.08 });
      if (rise > 0 && w < 1) ghost(c, b, r, top, 0.5 * (1 - smooth(0.8, 1, w)));
    });
  }
  // the building as light: its silhouette (cached, tinted) up to height h at the front, added over the scene
  function ghost(c, b, r, h, a) {
    if (!r.lightSil) {
      const sol = DM.solid(r), cv = DM.canvas(sol.width, sol.height), g = cv.getContext("2d");
      g.drawImage(sol, 0, 0); g.globalCompositeOperation = "source-in";
      const gr = g.createLinearGradient(0, cv.height, 0, 0); gr.addColorStop(0, "rgba(120,230,90,.85)"); gr.addColorStop(1, "rgba(200,250,150,.5)");
      g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
      r.lightSil = cv;
    }
    const slot = c.slot(b);
    if (!slot.gh || slot.gh.width !== r.lightSil.width) slot.gh = DM.canvas(r.lightSil.width, r.lightSil.height);
    const g = slot.gh.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, slot.gh.width, slot.gh.height);
    g.drawImage(r.lightSil, 0, 0);
    const line = r.oy + (r.D * S - h * C) * r.k;
    g.globalCompositeOperation = "destination-out";
    const gr = g.createLinearGradient(0, line - 12 * r.k, 0, line + 8 * r.k); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, slot.gh.width, line + 8 * r.k);
    g.fillStyle = "rgba(0,0,0,.35)";                                     // shimmer bands climbing the silhouette
    for (let i = 0; i < 6; i++) { const yy = (c.t * 30 * r.k + i * slot.gh.height / 6) % slot.gh.height; g.fillRect(0, slot.gh.height - yy, slot.gh.width, 3 * r.k); }
    g.globalCompositeOperation = "source-over";
    c.g.save(); c.g.globalCompositeOperation = "lighter"; DM.put(c.g, b, r, slot.gh, a); c.g.restore();
  }

  DEMO.topic({
    id: "cons_court", tab: "Court growth", kind: "cons", title: "Verdant Court: buildings growing",
    intro: "The Heart Grove (4x4) and a Thornspitter (2x2) grown from 0 to 100%. A Sprig plants a glowing seed; then the building grows <b>from the trunk out and up</b>, using the finished art's own pieces (roots, trunk, boughs, each foliage blob, wisteria, banners, the maw), so no per-building drawing is needed and the crown, flowers and maw come last. At 100% the glows, fairy lights and rune-stones wake. Sprigs are still top-down art.",
    label: (v) => "Grown " + Math.round(clamp(v, 0, 1) * 100) + "%",
    loop: { from: 0, to: 1.02, dur: 9, hold: 2.5 }, scene, warm: 2,
    sheet: [0.0, 0.25, 0.5, 0.75].map((v) => ({ v: v + 0.02, ramp: 0.08, label: Math.round(v * 100) + "%" })).concat([{ v: 1.06, ramp: 0.12, label: "100%" }]),
    options: [
      { id: "now", tag: "NOW", current: true, name: "Current: vines over a faint ghost", idea: "For comparison: the body revealed from the ground up over a faint ghost, a row of vines with lights.", cost: "Generic. Already in the game.", draw: (c) => each(c, (b, p) => CONS.current(c, b, p)) },
      { id: "a", name: "Seed and sapling", idea: "The Sprig plants a glowing seed and a sprout appears; then every piece of the art sprouts from its own base with a little spring, from the middle out and up: roots and trunk, boughs, the crown blob by blob, then wisteria, banners and the maw.", cost: "<b>Generic</b> (the art's pieces, ordered by height and distance from the middle). ~12 baked stage sprites per kind and colour, or replayed live. Within the height budget.", draw: drawA },
      { id: "b", name: "Root weave", idea: "Roots crawl out over the plot; a lattice of woven vines climbs in the exact shape of the finished building; then the building fills in through the weave from the ground up, greening from pale sap, and the weave melts into it.", cost: "<b>Generic</b>: the weave is a vine pattern cut to the finished sprite's silhouette (one extra baked sprite per kind); roots are procedural. Within the height budget.", draw: drawB },
      { id: "c", name: "Glowing bud", idea: "A closed bud of petals in the owner's colour swells on the plot, lit from within, the building taking shape inside it; the light quickens near the end; at 100% the petals unfurl outward and fall, scattering petals and motes.", cost: "<b>Generic</b>: the bud is sized from the footprint and the art's height; inside, the pieces as in A. Hides detail until the end (like the Concord tarpaulin). Within the height budget.", draw: drawC },
      { id: "d", name: "Bloom rising", idea: "Motes of Bloom stream in and pool into light; the building rises out of the pool as a luminous silhouette of itself, then solidifies piece by piece (trunk first, crown and glows last) while the light sinks back into the ground.", cost: "<b>Generic</b>: one tinted silhouette sprite per kind plus the pieces as in A; additive glow (a few draws). Within the height budget.", draw: drawD },
    ],
  });
})();
