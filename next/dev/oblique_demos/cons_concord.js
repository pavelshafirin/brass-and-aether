// Brass & Aether, oblique view demos: Brass Concord construction. Four ways to show a building going up, each
// generic (no per-building art): the order and the look come from the finished art's own pieces (kit.js RecPen),
// so the chimneys, clock, dome, gun and flag arrive last because they stand highest. Shared helpers (CONS) are used
// by the Court growth demos too.
"use strict";
const CONS = (() => {
  const { T, S, C, TAU, clamp, smooth, lerp, ease } = DM;
  const RED = "#c0392b", BLUE = "#2e6fd8";
  // build order: pieces by the height they stand on (then the order the art draws them), as 0..1 ranks; glows
  // (lamps, windows' light) are left out: they switch on when the building is finished
  // name: a cache key; kf(piece): a sort key (default: by the height it stands on, then the order drawn)
  // byValue: ranks spaced by the key's value rather than by count (so a crowd of small ground pieces does not
  // take up most of the time)
  function ranks(r, name, kf, byValue) {
    name = "rk_" + (name || "z");
    if (r[name]) return r[name];
    const ps = r.pieces.filter((p) => !p.glow);
    kf = kf || ((p) => Math.round(p.z0 / 3) * 1e4 + p.i);
    const key = new Map(ps.map((p) => [p, kf(p)]));
    ps.sort((a, b) => key.get(a) - key.get(b));
    const rk = new Float32Array(r.pieces.length).fill(2), k0 = key.get(ps[0]), k1 = key.get(ps[ps.length - 1]);
    ps.forEach((p, j) => { rk[p.i] = byValue ? 0.5 * (key.get(p) - k0) / Math.max(1e-6, k1 - k0) + 0.5 * j / Math.max(1, ps.length - 1) : j / Math.max(1, ps.length - 1); });
    return (r[name] = rk);
  }
  // the top of the main mass (most pieces stand below it) and the very top
  function mass(r) {
    if (r.massZ) return r.massZ;
    const zs = r.pieces.filter((p) => p.grp === "body" && !p.glow).map((p) => p.z1).sort((a, b) => a - b);
    return (r.massZ = zs[Math.floor(zs.length * 0.72)] || 40);
  }
  // the screen y (canvas px of the recording) where a cut at height hz crosses a piece's front
  const cutY = (pc, hz) => pc.z1 - pc.z0 < 0.5 ? (hz >= pc.z0 ? -1e4 : 1e4) : pc.fy0 + (pc.fy1 - pc.fy0) * clamp((hz - pc.z0) / (pc.z1 - pc.z0), 0, 1);
  // a building's state at progress p: when it was finished (card time), the "switch-on" fade after it
  function doneK(c, b, p) {
    const m = c.mem.done || (c.mem.done = {});
    if (p < 1) { m[b.key] = null; return 0; }
    if (m[b.key] == null) { m[b.key] = c.t; if (c.dt > 0) burst(c, b); }
    return clamp((c.t - m[b.key]) / 0.7, 0, 1);
  }
  // the completion moment: a ring of dust and a few puffs round the footprint
  function burst(c, b) {
    const r = c.rec(b), n = r.n, x = b.ox * T, y = b.oy * T;
    c.parts.add({ type: "ring", x: x + n / 2, y: y + n * 0.92, r: n * 0.75, max: 0.9, vx: 0, vy: 0 });
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU, ex = x + n / 2 + Math.cos(a) * n * 0.55, ey = y + n * 0.55 + Math.sin(a) * n * 0.45;
      c.parts.add({ type: "dust", x: ex, y: ey, vx: Math.cos(a) * 14, vy: Math.sin(a) * 6 - 4, r: 4 + (i % 3), max: 1.1 + (i % 4) * 0.2, a: 0.45, drag: 2 });
    }
  }
  // the finished building with its live overlay fading in (lamps, flag, smoke start when it is done)
  function finished(c, b, k) {
    const r = c.rec(b);
    DM.put(c.g, b, r, DM.full(r));
    const em = DM.live(c.g, b, r, c.t, { a: k });
    smoke(c, em, k);
    if (k < 1 && c.tod > 0.2) for (const p of r.pieces) if (p.glow) c.lights.push({ x: b.ox * T + (p.sx - r.ox) / r.k, y: b.oy * T + (p.sy - r.oy) / r.k, r: 30, col: p.glow.col, i: k });
  }
  // chimney smoke from a live overlay's emitters
  function smoke(c, em, k) {
    if (c.dt <= 0) return;
    for (const [x, y, kind, n] of em) if (Math.random() < (n || 0.5) * k * c.dt * 4) c.parts.add({ type: kind === "steam" ? "steam" : "smoke", x, y, vx: 5, vy: -14, r: 2.5, max: 2.2, a: 0.35, drag: 0.4 });
  }
  // a building being built, drawn from its recording with vis(piece) through the card's slot for it
  function pieces(c, b, vis, o) {
    const r = c.rec(b), slot = c.slot(b);
    const cv = DM.render(r, slot, Object.assign({ vis, live: true }, o || {}));
    DM.put(c.g, b, r, cv);
    return r;
  }
  // a few workers (top-down art for now) hammering at the building
  function workers(c, b, kind, col) {
    const r = c.rec(b), n = r.n, x = b.ox * T, y = b.oy * T;
    const spots = [[n * 0.15, n + 7, -0.7], [n * 0.85, n + 9, -2.4]].slice(0, n > 80 ? 2 : 1);
    for (const [dx, dy, f] of spots) DM.unit(c.g, { kind, x: x + dx, y: y + dy, face: f, col, id: dx }, c.t, { shadow: true });
  }
  // stakes at the corners, string lines and a dug plot: the first moments of any Concord building
  function plot(c, b, k) {
    if (k <= 0) return;
    const g = c.g, r = c.rec(b), n = r.n, x = b.ox * T, y = b.oy * T;
    g.save(); g.globalAlpha = Math.min(1, k * 3);
    g.fillStyle = "rgba(70,52,34,.35)"; g.fillRect(x + 3, y + 3, n - 6, (n - 6) * Math.min(1, k * 1.6));
    g.strokeStyle = "rgba(240,236,220,.8)"; g.lineWidth = 0.5; g.setLineDash([3, 2]); g.strokeRect(x + 2, y + 2, n - 4, n - 4); g.setLineDash([]);
    for (const [sx, sy] of [[2, 2], [n - 2, 2], [2, n - 2], [n - 2, n - 2]]) { g.fillStyle = "#c8a878"; g.fillRect(x + sx - 0.7, y + sy - 6, 1.4, 6); g.fillStyle = "#d84030"; g.fillRect(x + sx - 0.9, y + sy - 6.5, 1.8, 1.5); }
    // stacks of bricks and timber beside the plot
    if (n > 70) { g.fillStyle = "#9a4a34"; for (let i = 0; i < 3; i++) g.fillRect(x + n + 2, y + n - 10 - i * 3, 8, 3); g.fillStyle = "#b08a56"; g.fillRect(x - 12, y + n - 6, 10, 2); g.fillRect(x - 11, y + n - 8, 10, 2); }
    g.restore();
  }
  // scaffold round the footprint up to height h (real px), drawn with the pen in front of / behind the body
  function scaffold(c, b, h, front) {
    if (h < 2) return;
    const r = c.rec(b), n = r.n, D = r.D, p = new OB.Pen(c.g, 1, b.ox * T, b.oy * T, "lit");
    const x0 = 2, x1 = n - 2, y0 = 6, y1 = D - 2, wood = "#8a6a3e";
    p.sort = false;
    const xs = []; for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / Math.max(2, Math.round((x1 - x0) / 22))) xs.push(x);
    const yy = front ? y1 : y0;
    for (const x of xs) p.cap(x, yy, 0, x, yy, h + 5, 0.75, wood, { ol: "rgba(30,20,10,.6)" });
    if (front) for (const y of [y0 + (y1 - y0) * 0.5]) { p.cap(x0, y, 0, x0, y, h + 5, 0.7, wood); p.cap(x1, y, 0, x1, y, h + 5, 0.7, wood); }
    for (let z = 9; z <= h + 1; z += 11) {
      p.cap(x0, yy, z, x1, yy, z, 0.55, wood);
      if (front) p.box((x0 + x1) / 2, y1 + 2.2, z + 0.4, (x1 - x0) / 2, 2.2, 0.45, "#b08a56", { ol: "rgba(40,28,14,.6)" });
    }
    if (front) for (let i = 0; i < xs.length - 1; i++) { const z = Math.min(h, 22); p.cap(xs[i], y1, 1, xs[i + 1], y1, z, 0.4, wood); }
    if (front) { const lx = x0 + 6; p.cap(lx, y1 + 3, 0, lx, y1 + 3, Math.min(h, 30), 0.35, "#5a4028"); p.cap(lx + 3, y1 + 3, 0, lx + 3, y1 + 3, Math.min(h, 30), 0.35, "#5a4028"); for (let z = 3; z < Math.min(h, 30); z += 3) p.cap(lx, y1 + 3, z, lx + 3, y1 + 3, z, 0.25, "#5a4028", { ol: false }); }
  }
  // a steam crane at the back corner: its mast, the jib slowly swinging, a hook lowering a pallet of bricks to (hz)
  function crane(c, b, mastH, hz, k) {
    if (k <= 0) return;
    const r = c.rec(b), n = r.n, D = r.D, t = c.t, p = new OB.Pen(c.g, 1, b.ox * T, b.oy * T, "lit");
    const mx = n + 4, my = D * 0.25, top = mastH, iron = "#3a3a40";
    p.sort = false; c.g.globalAlpha = k;
    p.box(mx, my, 3, 6, 6, 3, "#5a5048", { mat: "iron" });
    p.vcyl(mx + 2, my + 2, 6, 14, 3, "#6a5a3a", { top: "#3a3028", mat: "copper" });                            // the boiler
    for (const [dx, dy] of [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]]) p.cap(mx + dx, my + dy, 6, mx + dx * 0.4, my + dy * 0.4, top, 0.6, iron);
    for (let z = 12; z < top; z += 9) p.cap(mx - 2.4, my + 2.4, z, mx + 2.4, my + 2.4, z + 9, 0.3, iron, { ol: false });
    const a = Math.PI + 0.35 * Math.sin(t * 0.4), jl = n * 0.62, jx = mx + Math.cos(a) * jl, jy = my + Math.sin(a) * jl * 0.6 + D * 0.3;
    p.cap(mx, my, top, jx, jy, top + 3, 0.8, "#c8a040", { ol: "rgba(60,40,10,.7)" });
    p.cap(mx, my, top, mx - Math.cos(a) * 12, my - Math.sin(a) * 7, top + 1, 0.8, "#c8a040");
    p.box(mx - Math.cos(a) * 12, my - Math.sin(a) * 7, top - 1.5, 2.6, 2.6, 2.6, "#4a4a50");                      // counterweight
    const hookZ = lerp(top - 4, Math.max(hz + 6, 10), 0.5 + 0.5 * Math.sin(t * 0.7));
    p.seg(jx, jy, top + 2, jx, jy, hookZ + 4, "#1a1410", 0.35);
    p.box(jx, jy, hookZ, 4, 3, 1.8, "#9a4a34", { mat: "brick" });
    p.emit("steam", mx + 2, my + 2, 15, 0.6);
    c.g.globalAlpha = 1;
    if (c.dt > 0 && Math.random() < c.dt * 2) { const q = DM.bpt(b, mx + 2, my + 2, 16); c.parts.add({ type: "steam", x: q[0], y: q[1], vx: 4, vy: -16, r: 2, max: 1.4, a: 0.4 }); }
  }
  // the default (current) construction, drawn by oblique/view.js itself
  function current(c, b, p) {
    const e = { kind: b.kind, ox: b.ox, oy: b.oy, w: c.rec(b).size, id: 1, face: 0.6, fl: 0, hp: 1, maxhp: 1 };
    if (p >= 1) { finished(c, b, 1); return; }
    OV.drawBuilding(c.g, e, b.col, c.t * 1000, { cons: Math.max(0.01, p) });
  }
  // sparks where something is being fitted (map point)
  function sparks(c, x, y, n) {
    if (c.dt <= 0) return;
    for (let i = 0; i < n; i++) if (Math.random() < c.dt * 6) c.parts.add({ type: "spark", x, y, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 40, ay: 160, max: 0.35 + Math.random() * 0.2, floor: y + 8 });
  }
  return { RED, BLUE, ranks, mass, cutY, doneK, burst, finished, smoke, pieces, workers, plot, scaffold, crane, current, sparks };
})();

(() => {
  const { T, S, C, TAU, clamp, smooth, lerp, ease } = DM;
  const { RED } = CONS;
  const scene = () => ({
    id: "cc", w: 10, h: 8, x0: 0, y0: 8, vw: 312, vh: 236, seed: 5,
    blds: [{ kind: "hall", ox: 0.7, oy: 2.6, col: RED, key: "hall", dir: 3 }, { kind: "tower", ox: 6.3, oy: 4.4, col: RED, key: "tower", dir: 2 }],
  });
  // progress: 0..0.06 the plot is laid out, 0.06..0.94 the work, 0.94..1 finishing; b: 0..1 through the work
  const work = (p) => clamp((p - 0.06) / 0.88, 0, 1);
  function each(c, f) {
    const p = clamp(c.v, 0, 1);
    DEMO.world(c, (b) => f(b, p));
    for (const b of c.sc.blds) if (p < 1) CONS.workers(c, b, "engineer", RED);
    c.parts.draw(c.g, null, c.lights);
  }

  // A: courses and scaffold. The finished art cut by height: every piece shows up to the height built so far (its
  // own front edge, so walls rise course by course and a roof only appears once its walls are up); scaffold planks
  // climb with the work, a steam crane lifts bricks; at the end the scaffold comes down and the lamps light.
  function drawA(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p);
      if (p >= 1) { CONS.finished(c, b, k); return; }
      const top = r.zMax, w = work(p), hz = top * w, dis = smooth(0.9, 1, p);
      CONS.plot(c, b, 1 - smooth(0.85, 1, p));
      CONS.scaffold(c, b, Math.min(hz + 4, CONS.mass(r) + 6) * (1 - dis), false);
      CONS.pieces(c, b, (pc) => pc.glow ? false : pc.z0 >= hz ? false : pc.z1 <= hz ? true : { cut: hz }, { shadowVis: (pc) => pc.z1 <= hz + 2 });
      // fresh mortar: a light line along the course being laid
      const hl = Math.min(hz, CONS.mass(r));
      if (w < 0.98) { const g = c.g, y = b.oy * T + r.D * S - 2 * S - hl * C; g.fillStyle = "rgba(255,240,200,.35)"; g.fillRect(b.ox * T + 4, y - 0.6, r.n - 8, 1.2); }
      CONS.scaffold(c, b, Math.min(hz + 4, CONS.mass(r) + 6) * (1 - dis), true);
      if (r.n > 80) CONS.crane(c, b, Math.max(56, Math.min(r.zMax, hz + 34)), hz, 1 - dis);
      else if (hz > 4) CONS.sparks(c, ...DM.bpt(b, r.n / 2, r.D * 0.7, hz), 1);
    });
  }

  // B: piece by piece. The art's own pieces in the order they stand: the plinth, walls rising, the portico, the roof,
  // then the chimneys, the clock tower, the dome and the flag (the turret on a tower) are lowered in one by one by a
  // hook, settle with a puff of dust and a few sparks.
  function drawB(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p);
      if (p >= 1) { CONS.finished(c, b, k); return; }
      const rk = CONS.ranks(r), w = work(p), mem = c.mem.landed || (c.mem.landed = {});
      CONS.plot(c, b, 1 - smooth(0.6, 0.9, p));
      let hook = null;
      CONS.pieces(c, b, (pc) => {
        if (pc.glow) return false;
        const tall = pc.z1 - pc.z0 > 14, len = tall ? 0.05 + 0.12 * (pc.z1 - pc.z0) / r.zMax : 0.035, s = rk[pc.i] * (1 - len), u = (w - s) / len;
        if (u <= 0) return false;
        const key = b.key + pc.i;
        if (u >= 1) { if (!mem[key] && c.dt > 0) { mem[key] = 1; land(c, b, r, pc); } return true; }
        mem[key] = 0;
        if (tall) return { cut: pc.z0 + (pc.z1 - pc.z0) * ease(u) };
        const e = ease(u);
        if (!hook || pc.z1 > hook.z1) hook = { pc, e };
        return { dy: -(1 - e) * 16 * r.k, a: Math.min(1, u * 3) };
      }, { shadowVis: (pc) => rk[pc.i] * 0.96 < w - 0.03 });
      if (hook) {                                                  // the crane's line to the piece being lowered
        const g = c.g, [x, y] = DM.cpt(b, r, hook.pc.tx, hook.pc.ty - (1 - hook.e) * 16 * r.k);
        g.strokeStyle = "rgba(30,24,18,.85)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x, y - 2); g.lineTo(x, b.oy * T - r.zMax * C - 18); g.stroke();
        g.fillStyle = "#c8a040"; g.fillRect(x - 1.2, y - 3.2, 2.4, 1.6);
      }
    });
  }
  function land(c, b, r, pc) {
    const [x, y] = DM.cpt(b, r, pc.sx, pc.sy);
    if (pc.z0 < 4) c.parts.add({ type: "dust", x, y, vx: (Math.random() - 0.5) * 10, vy: -3, r: 3 + Math.random() * 2, max: 1, a: 0.35, drag: 2 });
    else for (let i = 0; i < 4; i++) c.parts.add({ type: "spark", x, y, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 30, ay: 160, max: 0.3 + Math.random() * 0.2 });
  }

  // C: blueprint. From the first moment the whole building stands on its plot as a chalk-blue drawing (what is
  // coming is readable at a glance, also to the enemy); each piece turns to brass and brick in build order with a
  // white-hot flash, so the drawing fills in from the ground up and the features arrive last.
  function drawC(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p);
      if (p >= 1) { CONS.finished(c, b, k); return; }
      const rk = CONS.ranks(r), w = work(p), draft = smooth(0, 0.06, p);
      // the plan drawn on the ground: a grid of chalk lines
      const g = c.g, n = r.n, x0 = b.ox * T, y0 = b.oy * T;
      g.save(); g.globalAlpha = 0.5 * draft; g.fillStyle = "rgba(40,90,170,.35)"; g.fillRect(x0 + 1, y0 + 1, n - 2, n - 2);
      g.strokeStyle = "rgba(170,215,255,.6)"; g.lineWidth = 0.4; g.beginPath();
      for (let x = 8; x < n; x += 8) { g.moveTo(x0 + x, y0 + 1); g.lineTo(x0 + x, y0 + n - 1); }
      for (let y = 8; y < n; y += 8) { g.moveTo(x0 + 1, y0 + y); g.lineTo(x0 + n - 1, y0 + y); }
      g.stroke(); g.lineWidth = 0.9; g.strokeRect(x0 + 1, y0 + 1, n - 2, n - 2); g.restore();
      const blue = { fill: "rgba(70,140,230,.10)", line: `rgba(170,220,255,${0.85 * draft})`, w: 0.7 };
      CONS.pieces(c, b, (pc) => {
        if (pc.glow) return false;
        const s = rk[pc.i] * 0.97, u = (w - s) / 0.03;
        if (u <= 0) return draft > 0 ? { blue, a: draft } : false;
        if (u >= 1) return true;
        return { tint: [255, 250, 220, 1 - u] };
      }, { shadowVis: (pc) => rk[pc.i] * 0.97 < w - 0.03 });
      // the work front: sparks where the latest pieces turn solid
      for (const pc of r.pieces) { const s = rk[pc.i] * 0.97, u = (w - s) / 0.03; if (u > 0 && u < 1 && Math.random() < 0.5) { const [x, y] = DM.cpt(b, r, pc.tx, pc.ty); CONS.sparks(c, x, y, 1); } }
    });
  }

  // D: tarpaulin and unveiling. A canvas sheet in the owner's colour, stencilled with the Concord gear, is raised on
  // poles over the plot and grows with the work (reads as "theirs" from across the map); the tall features (clock
  // tower and dome, chimneys, the gun) are hoisted up through it near the end; at 100% the sheet drops.
  function drawD(c) {
    each(c, (b, p) => {
      const r = c.rec(b), k = CONS.doneK(c, b, p), m = CONS.mass(r) + 3;
      const drop = c.mem.dropT || (c.mem.dropT = {});
      if (p < 1) drop[b.key] = null; else if (drop[b.key] == null) drop[b.key] = c.t;
      const since = drop[b.key] == null ? -1 : c.t - drop[b.key];
      const th = m * smooth(0.04, 0.6, p);
      CONS.plot(c, b, 1 - smooth(0.2, 0.4, p));
      if (p >= 1) CONS.finished(c, b, k);
      if (since < 0 || since < 0.9) tarp(c, b, r, th, since < 0 ? 0 : since / 0.9);
      if (p < 1) {
        // the features that stand out of the sheet, hoisted up through it one by one between 66% and 96%
        const feat = r.pieces.filter((pc) => !pc.glow && pc.z1 > m + 8 && pc.z0 >= m * 0.55).sort((a, b2) => a.z0 - b2.z0 || a.i - b2.i), fr = {};
        feat.forEach((pc, j) => { fr[pc.i] = j / Math.max(1, feat.length); });
        const fw = clamp((p - 0.66) / 0.3, 0, 1);
        CONS.pieces(c, b, (pc) => {
          if (fr[pc.i] == null) return false;
          const u = (fw - fr[pc.i] * 0.9) / 0.1;
          return u <= 0 ? false : { dy: u >= 1 ? 0 : (1 - ease(u)) * 14 * r.k, above: th };
        }, { shadowA: 0, live: true });
        if (fw > 0 && fw < 1) CONS.sparks(c, ...DM.bpt(b, r.n / 2, r.D / 2, th + 4), 1);
      }
      if (since >= 0 && since < 0.05 && c.dt > 0) CONS.burst(c, b);
    });
  }
  // the sheet: a tent over the footprint (eaves at 70% of its height, a ridge along the middle), posts at the
  // corners and the ridge, ropes to stakes, folds; f: how far it has dropped (0..1 at the unveiling)
  function tarp(c, b, r, h, f) {
    const g = c.g, n = r.n, D = r.D, x0 = b.ox * T + 1, x1 = b.ox * T + n - 1, yb = b.oy * T + 4 * S, yf = b.oy * T + (D - 2) * S, ym = (yb + yf) / 2;
    const k = 1 - ease(f), he = h * 0.72 * k * C, hr = h * k * C, a = 1 - smooth(0.55, 1, f);
    if (a <= 0 || h < 2) return;
    const c0 = OB.mix(b.col, "#c8b48a", 0.28), shade = (q) => OB.css(c0.map((v) => Math.min(255, v * q))), sag = (x) => Math.sin((x - x0) / (x1 - x0) * Math.PI) * 2.5;
    const wob = (x) => Math.sin(x * 0.45 + c.t * 1.7) * 0.7;
    g.save(); g.globalAlpha = a; g.lineJoin = "round";
    // the back slope (lit by the sun from the north-west), the ridge, the front slope, the front hanging wall
    const line = (y, hgt, s2) => { const pts = []; for (let x = x0; x <= x1 + 0.1; x += (x1 - x0) / 8) pts.push([x, y - hgt + (s2 ? sag(x) : 0)]); return pts; };
    const back = line(yb, he, true), ridge = line(ym, hr, false), front = line(yf, he, true), hem = line(yf + 1, 0, false).map(([x, y]) => [x, y + wob(x)]);
    const fill = (A, B, col) => { g.fillStyle = col; g.beginPath(); A.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = B.length - 1; i >= 0; i--) g.lineTo(B[i][0], B[i][1]); g.closePath(); g.fill(); g.strokeStyle = "rgba(20,10,6,.45)"; g.lineWidth = 0.5; g.stroke(); };
    fill(back, ridge, shade(1.12));
    fill(ridge, front, shade(0.9));
    // seams of the canvas strips, running down the slopes
    g.strokeStyle = shade(0.72); g.lineWidth = 0.35;
    for (let i = 1; i < 12; i++) { const x = x0 + (x1 - x0) * i / 12; g.beginPath(); g.moveTo(x, yb - he + sag(x)); g.lineTo(x, ym - hr); g.lineTo(x, yf - he + sag(x)); g.stroke(); }
    fill(front, hem, shade(0.68));
    // the east end (in shade)
    g.fillStyle = shade(0.5); g.beginPath(); g.moveTo(x1, yb - he); g.lineTo(x1, ym - hr); g.lineTo(x1, yf - he); g.lineTo(x1, yf + 1); g.lineTo(x1 + 1.2, yb); g.closePath(); g.fill();
    // folds: darker creases from the ridge posts down the slopes and the hanging wall
    g.strokeStyle = shade(0.6); g.lineWidth = 0.7;
    for (let i = 1; i < 4; i++) { const x = x0 + (x1 - x0) * i / 4; g.beginPath(); g.moveTo(x, ym - hr); g.lineTo(x - 2, yf - he + sag(x)); g.lineTo(x + 1, yf + 1); g.stroke(); }
    g.strokeStyle = "rgba(255,240,220,.25)"; g.beginPath(); ridge.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    // the Concord gear stencilled on the hanging wall
    if (he > 10) { const gr = Math.min(n * 0.1, he * 0.32), gy = yf - he / 2 + 2; R.gear(g, (x0 + x1) / 2, gy, gr, 8, 0, "rgba(240,224,180,.7)"); g.fillStyle = shade(0.68); g.beginPath(); g.arc((x0 + x1) / 2, gy, gr * 0.36, 0, TAU); g.fill(); }
    // poles and ropes
    g.strokeStyle = "#4a3420"; g.lineWidth = 1.1;
    for (const [x, y, hh] of [[x0, yf, he], [x1, yf, he], [(x0 + x1) / 2, ym, hr]]) { g.beginPath(); g.moveTo(x, y + (hh === hr ? hr - he : 0)); g.lineTo(x, y - hh - 2.5); g.stroke(); }
    g.strokeStyle = "rgba(225,205,165,.75)"; g.lineWidth = 0.4;
    for (const [x, dx] of [[x0, -8], [x1, 8]]) { g.beginPath(); g.moveTo(x, yf - he); g.lineTo(x + dx, yf + 5); g.moveTo(x, yb - he); g.lineTo(x + dx, yb + 2); g.stroke(); }
    g.restore();
  }

  DEMO.topic({
    id: "cons_concord", tab: "Concord build", kind: "cons", title: "Brass Concord: buildings under construction",
    intro: "The Town Hall (4x4) and a Gatling Tower (2x2) built from 0 to 100%. <b>Every option is generic</b>: it uses the finished oblique art's own pieces (each wall, roof slope, chimney, dome, gun), in the order they stand, so building-specific features (chimneys, clock, dome, gun, flag) arrive last without any per-building drawing. At 100% the lamps light, the flag and the clock start and the chimneys smoke. Engineers are still top-down art.",
    label: (v) => "Built " + Math.round(clamp(v, 0, 1) * 100) + "%",
    loop: { from: 0, to: 1.02, dur: 9, hold: 2.5 }, scene, warm: 2,
    sheet: [0.0, 0.25, 0.5, 0.75].map((v) => ({ v: v + 0.02, ramp: 0.08, label: Math.round(v * 100) + "%" })).concat([{ v: 1.12, ramp: 0.2, label: "100%" }]),
    options: [
      { id: "now", tag: "NOW", current: true, name: "Current: scaffold over a faint ghost", idea: "For comparison: the finished body revealed from the ground up over a faint ghost of the whole, a generic scaffold and hoist.", cost: "Generic. Already in the game.", draw: (c) => each(c, (b, p) => CONS.current(c, b, p)) },
      { id: "a", name: "Courses and scaffold", idea: "The art cut by height: walls rise course by course behind scaffold planks that climb with the work, a steam crane lifts bricks, roofs only appear once their walls are up, then the clock tower and dome. At the end the scaffold comes down and the lamps light.", cost: "<b>Generic</b>, no per-building art. At run time: the pieces replayed (or ~8 baked height steps per kind and colour). Shared scaffold and crane drawn live. <b>Over the height budget:</b> the crane on big buildings reaches about 0.6 tile above it while working.", draw: drawA },
      { id: "b", name: "Piece by piece", idea: "The art's own pieces in the order they stand: plinth and walls rise, then portico and roof; chimneys, clock tower, dome, flag (or the gun) are lowered in on a hook one by one, settling with dust and sparks.", cost: "<b>Generic</b> (uses the art's pieces; needs the pen to record them). ~12 baked stage sprites per kind and colour while one is being built, or replayed live. <b>Over the height budget:</b> a piece being lowered hangs up to 16 px above its place for a moment.", draw: drawB },
      { id: "c", name: "Blueprint", idea: "The whole building stands on its plot from the first moment as a chalk-blue drawing; piece by piece it turns to brass and brick with a white-hot flash, so the drawing fills in from the ground up and the features arrive last.", cost: "<b>Generic</b>, same recording as B plus one baked blueprint sprite per kind. Tells the enemy what is being built (a design choice).", draw: drawC },
      { id: "d", name: "Tarpaulin and unveiling", idea: "A canvas tent in the owner's colour, stencilled with the Concord gear, rises on poles over the plot with the work; what stands out of it (chimneys, clock tower and dome, the gun and flag) is hoisted up through it near the end; at 100% the sheet drops and the building is unveiled.", cost: "<b>Generic and cheapest</b>: one sheet drawn from the footprint and the art's height, the features from the recording. Hides the building's detail until the end (strong owner colour, little information).", draw: drawD },
    ],
  });
})();
