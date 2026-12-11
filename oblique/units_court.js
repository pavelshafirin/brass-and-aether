// Brass & Aether, oblique view: Verdant Court units, the two bosses (Elder Dragon, Landship) and the co-op
// Syndicate kinds (engine, wagon, gunwagon, courier). One OB.unit(kind, def) per kind; see oblique/README.md for the
// fields. Local frame: x forward, y to the unit's right, z up, real game px from the ground point under the unit.
// draw(p, s) runs once per baked frame, so detail costs bake time only.
//
// The look follows the top-down art (render.js): the Court is bark, leaf, linen and hide shaded like the Concord's
// metal, every creature carrying a big patch of its owner's colour (cloaks, mantles, war paint, harness cloth). Fey
// folk die by fading into rising petals and motes of light; beasts fall; machines burst.
"use strict";
(() => {
  const { TAU, limb, lerp3, PAL, sh, mix, hex, css, rgb, pose, fall, norm, rng } = OB;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const ramp = (f, a, b) => sm((f - a) / (b - a));
  const bump = (f, a, b) => f <= a || f >= b ? 0 : Math.sin((f - a) / (b - a) * Math.PI);
  const add3 = (a, b, k) => [a[0] + b[0] * (k == null ? 1 : k), a[1] + b[1] * (k == null ? 1 : k), a[2] + b[2] * (k == null ? 1 : k)];
  const SKIN = "#d6b38a", LEATHER = "#5e4a32", LEATHER_DK = "#3a2614", MOON = "#e4ecf2", BRASS = PAL.brass;
  const LEAVES = ["#5e8a3a", "#7aa04a", "#4a7030"];

  // ------------------------------------------------------------------ shared pieces
  // a bright tapering streak through 3D points (a thrust, a slash, an arrow leaving): c is "r,g,b"
  function streak(p, pts, c, w, a, o) {
    if (p.shadow || a <= 0.01) return;
    const S = pts.map((q) => p.sp(q[0], q[1], q[2])), k = p.k, m = pts[pts.length >> 1];
    p.add(p.dOf(o, m[0], m[1], m[2]), () => {
      const ctx = p.ctx; ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (let i = 1; i < S.length; i++) {
        const f = i / (S.length - 1);
        ctx.strokeStyle = `rgba(${c},${a * f})`; ctx.lineWidth = Math.max(0.4, w * k * (0.25 + 0.75 * f));
        ctx.beginPath(); ctx.moveTo(S[i - 1][0], S[i - 1][1]); ctx.lineTo(S[i][0], S[i][1]); ctx.stroke();
      }
      ctx.restore();
    });
  }
  // a hanging cloth (cloak, robe, mantle) between a top edge and a hem (lists of points): strips lit by their own
  // normals so the folds read, its inside in o.back, a dark line along the hem and the free edges
  function drape(p, top, hem, col, o) {
    o = o || {};
    const n = top.length - 1, edge = o.edge || sh(col, -0.55), back = o.back || sh(col, -0.38);
    for (let i = 0; i < n; i++) {
      const q = [top[i], top[i + 1], hem[i + 1], hem[i]];
      const c = [0, 1, 2].map((j) => (q[0][j] + q[1][j] + q[2][j] + q[3][j]) / 4 + (o.dp ? o.dp[j] : 0));
      p.poly(q, col, { ol: false, back, dp: c, db: o.db, mat: o.mat, frame: o.mat ? [q[0], [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], null] : null });
      p.seg(...hem[i], ...hem[i + 1], edge, 0.4, { dp: c, db: (o.db || 0) + 0.02 });
    }
    if (!o.closed) for (const i of [0, n]) p.seg(...top[i], ...hem[i], edge, 0.35, { dp: lerp3(top[i], hem[i], 0.5), db: (o.db || 0) + 0.02 });
  }
  // a ring of points round (x, y, z) with radii rx, ry from angle a0 to a1 (radians, 0 = forward, +pi/2 = right)
  function ring(x, y, z, rx, ry, a0, a1, n, fz) {
    const out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry, z + (fz ? fz(a, i) : 0)]); }
    return out;
  }
  // a fey head at (x, 0, z): neck, face, eyes (o.eyes: a glowing colour), long ears swept back
  function feyHead(p, x, z, o) {
    o = o || {};
    const r = o.r || 2.3, skin = o.skin || SKIN;
    p.cap(x - 0.4, 0, z - 2.8, x - 0.25, 0, z - 1.3, 0.85, skin, { ol: false });
    p.ell(x, 0, z, r * 0.95, r * 0.88, r, skin);
    p.ell(x + r * 0.55, 0, z - r * 0.55, r * 0.42, r * 0.5, r * 0.32, skin, { ol: false, db: 0.01 });     // the chin
    for (const sd of [-1, 1]) {
      if (o.eyes) { p.ell(x + r * 0.84, sd * r * 0.36, z + 0.2, 0.28, 0.36, 0.3, o.eyes, { emit: true, dp: [x + 4, sd, z] }); p.glow(x + r * 0.9, sd * r * 0.36, z + 0.2, 1.4, o.eyes, 0.45, { dp: [x + 4, 0, z] }); }
      else p.ell(x + r * 0.84, sd * r * 0.36, z + 0.2, 0.26, 0.32, 0.3, "#20361a", { flat: "#1c2a14", ol: false, dp: [x + 4, sd, z] });
      if (o.ears !== false) p.cap(x - 0.3, sd * r * 0.8, z + 0.1, x - 1.6, sd * (r + 1.45), z + 1.5, 0.5, skin, { r1: 0.07 });
    }
  }
  // fade what has been drawn so far to alpha a (the sprite canvas is the unit's own): an eraser laid over everything
  // queued before it (lit: sorted at depth 5e6, after the body; shadow: at once, the body being already drawn)
  function erase(p, a) {
    if (a >= 0.999) return;
    p.add(5e6, () => { const c = p.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "destination-out"; c.fillStyle = `rgba(0,0,0,${1 - Math.max(0, a)})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); });
  }
  // a fey's death: the body sags (call inside the body's push) and fades, then petals and motes of light rise
  function fade(p, f, h) {
    const e = ramp(f, 0.1, 0.95);
    p.tr(0, 0, -h * 0.28 * e); p.ry(0.3 * sm(f * 1.6));
  }
  function motes(p, f, col, h, n, seed, petal) {
    erase(p, 1 - ramp(f, 0.1, 0.95));
    if (p.shadow) return;
    const R = rng(seed || 7), pc = petal || "#f0c8dc";
    for (let i = 0; i < n; i++) {
      const r0 = R(), a0 = R() * TAU, d = 1.5 + R() * h * 0.25, z0 = h * (0.2 + R() * 0.7);
      const k = clamp((f - r0 * 0.35) / 0.65, 0, 1);
      if (k <= 0.02 || k >= 0.99) continue;
      const ang = a0 + k * 2.6, rr = d * (1 + k * 0.8), z = z0 + k * h * 0.7, al = Math.sin(k * Math.PI);
      const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
      if (i % 3 === 0) { p.glow(x, y, z, 2.6, "#e8ffc8", 0.7 * al, { db: 6e6 }); continue; }
      const c = i % 3 === 1 ? col : pc, rot = a0 + k * 7;
      p.at(x, y, z, (ctx) => { ctx.globalAlpha = al; ctx.fillStyle = c; ctx.rotate(rot); ctx.beginPath(); ctx.ellipse(0, 0, 1.3, 0.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(255,255,240,.35)"; ctx.beginPath(); ctx.ellipse(-0.3, -0.15, 0.6, 0.25, 0, 0, TAU); ctx.fill(); }, { db: 6e6 });
    }
  }
  // a walking pair of legs (two-bone, from the hips at hipZ): soft boots, the swinging foot lifts; o.st: the feet's x
  // when standing ([left, right]); o.run: the duty of a run (OB.runFoot: long strides with a moment of flight, o.stride
  // the reach either side; the unit's stride is OB.runStride(reach, duty, sc)); returns the knees
  function legs(p, q, hipZ, o) {
    const th = q.ph * TAU, knees = [];
    for (const sd of [-1, 1]) {
      const a = th + (sd > 0 ? Math.PI : 0), i = sd > 0 ? 1 : 0;
      let fx = q.mv ? Math.sin(a) * (o.stride || 4.4) : o.st ? o.st[i] : sd * 0.4, fz = q.mv ? Math.max(0, Math.cos(a)) * (o.lift || 2.5) : 0;
      if (q.mv && o.run) { [fx, fz] = OB.runFoot(q.ph + (sd > 0 ? 0.5 : 0), o.stride, o.lift || 4.4, o.run); fx -= o.stride * 0.15; }   // (landing nearer under the body than the push-off)
      const hip = [0, sd * (o.w || 1.7), hipZ], foot = [fx, sd * ((o.w || 1.7) + 0.5), fz + 1.1];
      const k = limb(p, hip, foot, o.l1 || 6.3, o.l2 || 6.2, [1, 0, 0.1], o.r1 || 1.35, o.r2 || 1.1, o.col || "#3a3022", o.boot || "#4a3622");
      if (o.wrap) for (const t of [0.35, 0.62]) { const w = lerp3(k, foot, t); p.ell(w[0], w[1], w[2], 1.2, 1.2, 0.34, o.wrap, { ol: false, db: 0.02 }); }
      p.ell(foot[0] + 0.85, foot[1], foot[2] - 0.45, o.toe || 2.0, 0.95, 0.85, o.shoe || "#3e2a18");
      knees.push(k);
    }
    return knees;
  }
  // an arm from the shoulder to the hand bending toward pole, with a hand (and o.bracer)
  function arm(p, sa, hand, pole, col, o) {
    o = o || {};
    const el = limb(p, sa, hand, o.l1 || 4.5, o.l2 || 4.4, pole, o.r1 || 1.05, o.r2 || 0.9, col, o.col2 || col);
    if (o.bracer) p.cap(...lerp3(el, hand, 0.3), ...lerp3(el, hand, 0.78), (o.r2 || 0.9) + 0.12, o.bracer, { db: 0.02 });
    p.ball(...hand, o.hr || 0.82, o.skin || SKIN, { ol: false });
    return el;
  }
  // a leafy trim: small leaves along a list of points
  function leafTrim(p, pts, every, o) {
    for (let i = 0; i < pts.length; i += every || 1) { const c = pts[i]; p.ell(c[0], c[1], c[2] - 0.2, 0.9, 0.9, 0.65, LEAVES[i % 3], { lw: 0.35, dp: o && o.dp ? add3(c, o.dp) : c, db: 0.05 }); }
  }

  // The Court's runners (OB.runFoot): reach either side of the hip (about half the leg) and duty (the share of the
  // cycle a foot is down), set so the legs go round about 1.4 to 1.6 times a second at the unit's speed; bob: the
  // hips' rise and fall on the run, lowest as each foot is under the body
  const RUN = { archer: { A: 6.2, duty: 0.25 }, sentinel: { A: 6.2, duty: 0.27 }, veilblade: { A: 5.8, duty: 0.23 }, stormcaller: { A: 6.0, duty: 0.3 },
    oracle: { A: 5.0, duty: 0.26 } };
  // the Sprig floats (no feet): its walk cycle is one slow bob and sway, a cycle every SPRIG_FLOAT px (real) of way,
  // about 1.2 a second at its speed
  const SPRIG_FLOAT = 78;
  const runStride = (k, sc) => OB.runStride(RUN[k].A, RUN[k].duty, sc);
  const runHip = (q, k, b) => -(b || 0.6) + (b || 0.6) * OB.runBob(q.ph, RUN[k].duty);

  // ------------------------------------------------------------------ Sprig: worker (melee; gathers; Bloomseed)
  // a small bark-skinned wood-spirit in a hood of the owner's colour with a leafy crest, twiggy arms, a wicker
  // basket on its back (coal lumps or a glow of aether in it when carrying: variant "c" / "a") and a little sickle.
  // It has no legs: it floats a hand's breadth over the ground on a tapering wisp of root that ends in a bead of
  // light, bobbing slowly, leaning into its way and swaying as it drifts, the wisp trailing behind (its shadow,
  // thrown from the body, lies apart on the ground under it, with the soft light of the bead). Works at a seam or
  // vent hacking and gathering (pose work, while fl 64); attack: hacks across at f 0; morph (it gives itself to a
  // building or the Bloom): roots grow from the wisp and it sinks into the ground in a swirl of green light; death:
  // crumbles into leaves and light.
  function sprig(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, hood = sh(col, -0.12), bark = "#6a5236", barkD = "#3e2c1c";
    const dead = q.dead >= 0, morph = s.pose === "morph", work = s.pose === "work", wf = work ? s.f : 0;
    p.push();
    if (dead) fade(p, q.dead, 14);
    if (morph) {                                                                  // sinking into the ground it gives itself to
      const f = s.f, sink = ramp(f, 0.2, 1);
      for (let i = 0; i < 7; i++) {                                               // roots spreading from the tip of its wisp
        const a = i / 7 * TAU + 0.4, L = 2 + ramp(f, 0, 0.5) * 7;
        p.chain([[0, 0, 0.3], [Math.cos(a) * L * 0.5, Math.sin(a) * L * 0.5, 0.6], [Math.cos(a + 0.3) * L, Math.sin(a + 0.3) * L, 0.2]], 0.7, 0.2, barkD, { dp: [Math.cos(a) * 3, Math.sin(a) * 3, 0] });
      }
      p.tr(0, 0, -11 * sink); p.sc(1, 1, 1 - 0.3 * sink);
    }
    // the bob: one slow rise and fall a cycle (idle 2.2 s, on the move one per SPRIG_FLOAT px), lower over its work
    const bobT = mv ? th : work ? wf * TAU : s.f * TAU, bob = Math.sin(bobT) * (mv ? 0.8 : 0.55);
    const hipZ = 7.0 + bob - (work ? 1.1 * bump(wf, 0, 1) : 0), sway = mv ? Math.sin(th) * 0.14 : Math.sin(bobT + 1) * 0.05;
    // the wisp: a twist of root tapering to a bead of light, trailing behind and swinging the other way to the body
    const trail = mv ? -2.6 : 0, wy = mv ? -Math.sin(th - 0.6) * 1.1 : Math.sin(bobT + 1) * 0.4, tipZ = 2.2 + bob * 0.4;
    const wisp = [[0.1, 0, hipZ + 0.4], [-0.3 + trail * 0.3, wy * 0.35, hipZ - 1.8], [-0.7 + trail * 0.7, wy * 0.75, (hipZ + tipZ) / 2 - 0.8], [-0.9 + trail, wy, tipZ]];
    p.chain(wisp, 1.45, 0.22, barkD);
    p.chain([wisp[1], wisp[2], wisp[3]].map(([x, y, z]) => [x + 0.35, y + 0.2, z + 0.2]), 0.5, 0.12, "#5c7a3a", { ol: false });   // a green shoot along it
    p.glow(-0.9 + trail, wy, tipZ - 0.2, 1.9, "#d8ffb0", 0.9, { db: 20 });
    p.glow(-0.9 + trail, wy, tipZ - 0.2, 3.6, "#9fe080", 0.35, { db: 19 });
    p.glow(trail * 0.5, wy * 0.5, 0.2, 4.6, "#9fe080", 0.12 + 0.05 * Math.sin(bobT), { db: -5 });   // its light on the ground
    p.push(); p.tr(0, 0, hipZ); p.rx(sway); p.ry(mv ? 0.3 : work ? 0.35 * bump(wf, 0, 1) + 0.15 : 0.04);
    // the basket on its back, woven, with what it carries
    p.push(); p.tr(-2.9, 0, 4.0); p.ry(-0.2);
    p.vcyl(0, 0, -2.6, 2.4, 2.1, "#9a7a4a", { r1: 2.5, mat: { name: "wicker", a: 0.9 }, top: "#3a2812", ao: 0.5, dp: [-1, 0, 0] });
    // (the load is an overlay part, baked apart and laid over the plain body: `over` below)
    p.part = "back";
    if (s.v === "c") for (const [x, y, z] of [[0.3, -0.6, 2.7], [-0.5, 0.7, 2.8], [0.6, 0.8, 2.5]]) p.ell(x, y, z, 0.9, 0.9, 0.75, "#1c1a1e", { spec: true, dp: [0, 0, 6] });
    if (s.v === "a") { p.ell(0, 0, 2.5, 1.7, 1.7, 0.6, "#a0fff0", { emit: true, dp: [0, 0, 6] }); p.glow(0, 0, 3.2, 5.5, "#80f0e0", 0.55, { dp: [0, 0, 7] }); p.light(0, 0, 3.2, 18, "#80f0e0", 0.4); }
    p.part = null;
    p.pop();
    p.cap(-1.0, -1.6, 4.8, -2.6, -1.9, 6.4, 0.3, "#3a2812", { flat: true, ol: false });   // basket strap
    p.ell(0.1, 0, 2.6, 2.2, 2.5, 3.1, bark, { mat: { name: "bark", a: 0.6 } });   // bark body
    p.ell(1.6, 0, 2.2, 0.8, 1.7, 1.9, "#8a6a48", { ol: false, db: 0.01 });          // a paler belly of fresh wood
    for (const [x, y, z] of [[-0.6, -1.9, 4.5], [0.9, 1.8, 1.4]]) p.ell(x, y, z, 0.8, 0.6, 0.6, "#5c7a3a", { ol: false, dp: [x + 2, y, z] });   // moss tufts
    // arms: the sickle hand (right) raised, swung across at f 0; the left steadies or gathers
    const f = q.fire;
    let swing;                                                                    // 0 raised behind the shoulder .. 1 across the front
    if (q.aim) swing = f < 0.15 ? 1 : 1 - ramp(f, 0.15, 0.85);
    else if (work) swing = wf < 0.5 ? 1 - ramp(wf, 0, 0.45) : ramp(wf, 0.55, 0.75);
    else swing = mv ? 0.35 + Math.sin(th) * 0.2 : 0.4;
    const sa = [0.3, 2.0, 4.6], hA = [-1.2 + swing * 4.2, 2.4 - swing * 2.6, 6.8 - swing * 4.8 - (work ? swing * 1.5 : 0)];
    arm(p, sa, hA, [-1, 1, 0], bark, { l1: 2.6, l2: 2.6, r1: 0.55, r2: 0.45, skin: "#7a5c3c", hr: 0.6 });
    const blade = norm([0.4 + swing * 0.6, 0.6 - swing * 1.3, 0.9 - swing * 1.6]);
    const hEnd = add3(hA, blade, 3.2);
    p.cap(...hA, ...hEnd, 0.32, "#6a5030");
    const bt = [hEnd, add3(hEnd, [blade[2] * 0.4 + 0.6, 0.2, -blade[0] * 0.6 + 0.4], 1.3), add3(hEnd, [1.6, 0.5 - swing, 0.2 - swing * 0.6], 1.2)];
    p.chain(bt, 0.32, 0.1, "#c8c4b8", { spec: true });
    if (q.aim && f < 0.3) streak(p, [[3, -2.6, 0.6], [4.6, -0.6, 1.4], [4.4, 1.6, 3.2], [2.6, 3, 5.2]], "235,240,220", 1.6, 0.8 * (1 - f / 0.3), { db: 30 });
    if (q.aim) p.mark("muzzle", bt[2][0], bt[2][1], bt[2][2]);
    if (work && wf < 0.25) for (let i = 0; i < 4; i++) p.glow(4.6 + i * 0.6, -0.5 + i * 0.5, -hipZ + 1.5 + i * 0.6, 1.4, i % 2 ? "#ffd890" : "#a8fff0", 0.8 * (1 - wf * 4), { db: 30 });
    const la = [0.3, -2.0, 4.6], hB = work ? [3.2, -1.4, 1.0 + swing] : mv ? [Math.sin(th) * -1.6, -2.6, 2.6] : [1.6, -2.4, 2.2];
    arm(p, la, hB, [-1, -1, 0], bark, { l1: 2.6, l2: 2.6, r1: 0.55, r2: 0.45, skin: "#7a5c3c", hr: 0.6 });
    // the hood in the owner's colour, a wooden face with two bright eyes, a crest of leaves
    p.ell(0.6, 0, 7.4, 2.5, 2.4, 2.3, hood);
    p.cap(-0.8, 0, 8.4, -2.8, 0, 9.4, 1.1, hood, { r1: 0.35, dp: [-2, 0, 8] });
    p.ell(1.95, 0, 7.1, 1.1, 1.55, 1.45, "#8a6a48", { dp: [4, 0, 7] });           // the face in the hood's mouth
    for (const sd of [-1, 1]) p.ell(2.8, sd * 0.55, 7.4, 0.25, 0.3, 0.32, "#f0f8c0", { emit: true, dp: [5, sd, 7] });
    for (let i = 0; i < 4; i++) p.ell(0.6 - i * 0.9, (i % 2 ? 0.5 : -0.5), 9.6 - i * 0.35, 1.2, 0.5, 0.5, LEAVES[i % 3], { lw: 0.35, dp: [0.6 - i, 0, 10] });
    p.pop();
    p.pop();
    if (morph) {
      const f = s.f;
      erase(p, 1 - ramp(f, 0.55, 1));
      for (let i = 0; i < 10; i++) { const a = i * 0.63 + f * 5, r = 3 + f * 6 + (i % 3), z = 2 + ((f * 18 + i * 3.1) % 14); p.glow(Math.cos(a) * r, Math.sin(a) * r, z, 2.2, i % 2 ? "#a8ff90" : "#e0b0ff", 0.75 * bump(f, 0, 1), { db: 6e6 }); }
      p.glow(0, 0, 1, 12 * bump(f, 0, 1.1), "#b8ff90", 0.5, { db: 6e6 });
    }
    if (dead) motes(p, q.dead, col, 12, 12, 3, "#7aa04a");
  }
  OB.unit("sprig", { draw: sprig, sc: 1.25, top: 12, hit: 6.5, stride: SPRIG_FLOAT, variant: (e) => e.fl & 4 ? "c" : e.fl & 8 ? "a" : "", over: { c: "back", a: "back" },
    state: (e, now) => (e.fl & 64) && !(e.fl & 1) && !(e.fireT && now - e.fireT < 1500) ? { pose: "work", f: (now / 1000 / 0.8 + e.id * 0.31) % 1 } : null,
    poses: { idle: { n: 4, dur: 2.2, loop: true }, walk: { n: 12, loop: true }, attack: { n: 4, dur: 0.6 }, work: { n: 4, dur: 0.8, loop: true }, death: { n: 5, dur: 1.0 }, morph: { n: 6, dur: 1.4 } } });

  // ------------------------------------------------------------------ Briar Archer: core ranged (thorn)
  // a fey ranger: a fitted leather jerkin with a leaf pauldron, a hooded cloak in the owner's colour trimmed with
  // leaves, a quiver of red- and white-fletched thorn arrows on the back and a tall recurve yew bow. The bow follows
  // the real attack: at f 0 the string snaps forward and the arrow leaves (a streak off the bow); the hand goes back
  // over the shoulder to the quiver, brings a fresh arrow to the string and draws it to the cheek, so it is at full
  // draw when the next shot is due (the held last frame). Lowered on the march. Patient Hunter: an empowered arrow
  // nocked (fl bit 21, variant "e") shines moonsilver; loosing it (variant "E") throws a burst of moonlight.
  // Death: fades into petals and light.
  function archer(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, cloak = sh(col, -0.1), aim = q.aim, f = q.fire;
    const emp = s.v === "e", burst = s.v === "E", dead = q.dead >= 0;
    p.push();
    if (dead) fade(p, q.dead, 24);
    const bob = mv ? runHip(q, "archer") : Math.sin(q.t * 2.0) * 0.12;
    const hipZ = 12.0 + bob - (aim ? 0.4 : 0);
    legs(p, q, hipZ, { st: aim ? [2.4, -2.0] : [0.6, -0.4], col: "#3a3426", boot: "#4a3622", wrap: "#2a1e12", stride: RUN.archer.A, run: RUN.archer.duty });
    const tw = aim ? -0.55 : mv ? 0 : -0.2, cw = Math.cos(tw), sw = Math.sin(tw);
    const rot = (v) => [v[0] * cw - v[1] * sw, v[0] * sw + v[1] * cw, v[2]];
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.2 : 0.03);
    // ---- the body, turned side-on to the mark when shooting
    p.push(); p.rz(tw);
    const fl = Math.sin(q.t * 6 + 1) * (mv ? 1.0 : 0.35), trail = mv ? 2.6 : 0.4;
    const top = ring(-0.3, 0, 9.6, 2.5, 3.5, Math.PI / 2 + 0.25, Math.PI * 1.5 - 0.25, 6);
    const hem = ring(-1.2 - trail, 0, -5.2 + trail * 0.9, 4.0, 4.7, Math.PI / 2 + 0.1, Math.PI * 1.5 - 0.1, 6, (a, i) => (i % 2 ? 0.6 : -0.4) + fl * Math.sin(i * 1.3));
    hem.forEach((h, i) => { h[0] += (i % 2 ? -0.7 : 0.4); });
    drape(p, top, hem, cloak, { back: sh(col, -0.42), mat: { name: "fibre", a: 0.25 } });
    leafTrim(p, hem, 1);
    p.ell(0, 0, 0.6, 2.7, 3.2, 2.5, "#4a3826");                                    // tunic skirt
    p.ell(0, 0, 5.3, 2.5, 3.3, 4.9, LEATHER, { mat: { name: "grain", a: 0.35 } }); // jerkin
    for (const z of [3.6, 5.2, 6.8]) p.seg(2.4, -0.5, z, 2.45, 0.5, z + 0.7, "#c8b088", 0.22, { dp: [5, 0, z] });   // lacing
    p.band(0, 0, 5.3, 2.55, 3.35, 4.95, 2, -3.7, -2.9, LEATHER_DK);                // belt and a bronze leaf buckle
    p.ell(2.5, 0, 1.95, 0.35, 0.7, 0.5, "#b89040", { spec: true, ol: false, dp: [6, 0, 2] });
    p.band(0, 0, 5.3, 2.6, 3.4, 5.0, 2, 2.6, 4.7, cloak);                          // the cloak's mantle over the shoulders
    for (let i = 0; i < 3; i++) p.ell(0.6 - i * 0.9, -3.2, 8.6 - i * 0.25, 1.4, 1.1, 0.6, LEAVES[i], { lw: 0.35, dp: [0, -6, 9] });   // leaf pauldron (bow side)
    p.cap(2.0, -2.6, 8.4, 2.5, 2.8, 2.4, 0.42, LEATHER_DK, { flat: true, dp: [6, 0, 5] });   // quiver strap
    p.push(); p.tr(-3.2, 1.1, 6.6); p.rx(0.28); p.ry(-0.15);
    p.vcyl(0, 0, -3.8, 3.6, 1.15, "#6a4a2a", { r1: 1.3, mat: { name: "bark", a: 0.5 }, top: "#2a1a0c", dp: [-1, 0, 0] });
    p.band(0, 0, 0, 1.25, 1.25, 3.8, 2, 1.6, 2.2, "#b89040", { dp: [-1, 0, 2] });
    const inQuiver = aim && f >= 0.3 && f < 0.45 ? 3 : 4;
    for (let i = 0; i < inQuiver; i++) { const y = -0.5 + i * 0.35; p.cap(0, y, 3.6, -0.3, y, 5.4, 0.22, "#7a5a34", { flat: true, ol: false, dp: [0, 0, 4] }); p.ell(-0.4, y, 5.6, 0.25, 0.5, 0.75, i % 2 ? "#e8e0c8" : "#b84030", { ol: false, dp: [0, 0, 5] }); }
    p.pop();
    p.pop();
    // ---- the bow and the arrow
    let bowC, bu, hand, draw = 0, nocked = true, carried = false;
    const quiverP = [-2.0, 2.7, 12.6], release = [4.2, 0.4, 10.2];
    if (mv) { bowC = [1.8 + Math.sin(th) * 0.6, -3.9, 3.6]; bu = norm([0.85, -0.12, 0.45]); hand = [-Math.sin(th) * 2.2, 3.7, 3.8]; nocked = false; }
    else if (aim) {
      bowC = [7.8 + (f >= 0 && f < 0.12 ? 0.5 : 0), -1.0, 9.8]; bu = norm([0.07, -0.16, 1]);
      const rest = [6.4, -0.9, 9.8], cheek = [0.9, -0.1, 11.3];
      if (f < 0.12) { hand = release; nocked = false; }
      else if (f < 0.4) { const k = ramp(f, 0.12, 0.4); hand = lerp3(release, quiverP, k); hand[2] += Math.sin(k * Math.PI) * 2.2; nocked = false; carried = f > 0.34; }
      else if (f < 0.6) { const k = ramp(f, 0.4, 0.6); hand = lerp3(quiverP, rest, k); nocked = false; carried = true; }
      else { draw = ramp(f, 0.6, 1); hand = lerp3(rest, cheek, draw); }
    } else { bowC = [4.6, -2.7, 6.0]; bu = norm([0.5, -0.22, 0.84]); draw = 0.08; hand = add3(bowC, [-1.5, 1.0, 0.6]); }
    const F = norm([bu[2], 0, -bu[0]]);                                            // the way the arrow points
    const twang = aim && f < 0.12 ? 0.9 : 0, bend = 1.5 + draw * 2.0, L = 10.8;
    const bp = [];
    for (let i = 0; i <= 8; i++) { const u = i / 4 - 1; bp.push(add3(add3(bowC, bu, u * L), F, -bend * u * u + 1.0 * Math.pow(Math.abs(u), 6) + (i === 4 ? 0 : twang * Math.sin(u * 9) * 0.3))); }
    // bow arm (left), then the bow, string and arrow, then the drawing arm (right)
    const sa = rot([0.3, -3.4, 9.3]), sb = rot([0.3, 3.4, 9.3]);
    arm(p, sa, bowC, [-0.4, -1, -0.6], LEATHER, { bracer: LEATHER_DK });
    p.chain(bp.slice(0, 5), 0.42, 0.85, "#5a3a1c", { db: 1 }); p.chain(bp.slice(4), 0.85, 0.42, "#5a3a1c", { db: 1 });
    p.cap(...add3(bowC, bu, -1.0), ...add3(bowC, bu, 1.0), 0.95, "#d8c896", { db: 1.1 });   // grip wrap
    const mid = lerp3(bp[0], bp[8], 0.5).map((v, j) => v + F[j] * twang * 0.6);
    const nock = nocked ? hand : null;
    p.seg(...bp[0], ...(nock || mid), "#ece6d2", 0.2, { db: 2 }); p.seg(...(nock || mid), ...bp[8], "#ece6d2", 0.2, { db: 2 });
    const arrow = (a, dir, shine) => {
      const b = add3(a, dir, 11), hd = add3(a, dir, 12.6);
      p.cap(...a, ...b, 0.24, shine ? "#e8f4ff" : "#7a5a34", { flat: true, ol: false, db: 3 });
      p.cap(...b, ...hd, 0.5, shine ? "#ffffff" : "#c4c8cc", { r1: 0.05, spec: true, ol: false, db: 3.1 });
      for (const sd of [-1, 1]) p.cap(...add3(a, dir, 0.3), ...add3(add3(a, dir, 2.0), [0, sd * 0.45, 0.35]), 0.22, shine ? "#9ae8ff" : sd < 0 ? "#b84030" : "#e8e0c8", { flat: true, ol: false, db: 3 });
      if (shine) { p.glow(...add3(a, dir, 11.5), 4.5, "#c8f0ff", 0.8, { db: 40 }); p.glow(...add3(a, dir, 6), 6, "#a8e8ff", 0.35, { db: 40 }); p.light(...add3(a, dir, 9), 28, "#b8e8ff", 0.65); }
    };
    if (nock) arrow(nock, norm([bowC[0] + F[0] * 0.8 - nock[0], bowC[1] - nock[1], bowC[2] + F[2] * 0.8 - nock[2]]), emp);
    else if (carried) arrow(add3(hand, [-1.5, 0.2, -2.2]), norm([0.45, -0.25, 0.85]), emp);
    if (aim) {
      const mz = add3(bowC, F, 2.6);
      p.mark("muzzle", ...mz);
      if (f < 0.12) {                                                              // the loosed arrow streaking away
        streak(p, [add3(mz, F, 1), add3(mz, F, 6), add3(mz, F, 12), add3(mz, F, 18)], burst ? "200,240,255" : "240,232,205", burst ? 2.2 : 1.1, burst ? 1 : 0.85, { db: 50 });
        p.glow(...mz, burst ? 9 : 3.5, burst ? "#d8f6ff" : "#fff2d0", burst ? 0.95 : 0.45, { db: 50 });
      }
    }
    arm(p, sb, hand, [-1, 1, -0.4], LEATHER);
    // ---- the head, hooded, turned to the mark
    p.push(); if (aim) { p.tr(0.3, -0.3, 0); p.rz(-0.1); }
    feyHead(p, 0.4, 12.6, {});
    p.ell(-0.6, 0, 13.0, 2.75, 2.9, 2.8, cloak, { clip: [0, -4, 1.4] });          // the hood, open at the face
    p.cap(-1.6, 0, 14.6, -3.6, 0, 12.0, 1.25, cloak, { r1: 0.45, dp: [-4, 0, 13] });
    p.band(-0.6, 0, 13.0, 2.8, 2.95, 2.85, 0, 1.0, 1.4, "#6a9442", { dp: [1, 0, 13] });    // its leafy rim
    p.pop();
    p.pop();
    p.pop();
    if (dead) motes(p, q.dead, col, 22, 16, 5);
  }
  OB.unit("archer", { draw: archer, box: { up: 8, w: 5 }, sc: 1.28, top: 26, hit: 13, stride: runStride("archer", 1.28), weapons: { thorn: "muzzle" },
    variant: (e) => {
      const now = performance.now();
      if (e.fl & (1 << 21)) { e._empT = now; return "e"; }
      return e.fireT && e._empT && e.fireT - e._empT < 300 && now - e.fireT < 260 ? "E" : "";
    },
    poses: { idle: { n: 4, dur: 2.6, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 0.9 }, death: { n: 6, dur: 1.1 } } });

  // ------------------------------------------------------------------ Thornspear (sentinel): melee spear (melee)
  // a lithe fey pikeman in a leaf-scale jerkin and a short mantle of the owner's colour, a bark helm with a crest of
  // thorns and glowing eyes, a long ash spear with a brass collar, a pennant in the owner's colour and a moonsilver
  // leaf-blade. Quick thrusts: f 0 the spear driven out to full reach (a streak and a glint off the point), back to
  // guard, then drawn back ready for the next (the held frame). Sloped forward on the march, grounded at rest.
  function sentinel(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0;
    p.push();
    if (dead) fade(p, q.dead, 24);
    const ext = aim ? (f < 0.12 ? 1 : f < 0.45 ? 1 - ramp(f, 0.12, 0.45) : -0.85 * ramp(f, 0.5, 1)) : 0;
    const bob = mv ? runHip(q, "sentinel") : Math.sin(q.t * 2.0) * 0.12;
    const hipZ = 12.0 + bob - (aim ? 0.9 : 0);
    legs(p, q, hipZ, { st: aim ? [2.8 + ext * 0.8, -2.4] : [0.4, -0.3], col: "#3a4026", boot: "#4a3622", wrap: "#2a3018", stride: RUN.sentinel.A, run: RUN.sentinel.duty });
    p.push(); p.tr(ext * 1.6, 0, hipZ); p.ry(mv ? 0.2 : aim ? 0.1 + ext * 0.12 : 0.02); if (aim) p.rz(-0.25);
    const fl = Math.sin(q.t * 6) * (mv ? 0.9 : 0.3);
    const top = ring(-0.3, 0, 9.6, 2.5, 3.5, Math.PI / 2 + 0.3, Math.PI * 1.5 - 0.3, 5);
    const hem = ring(-1.2 - (mv ? 1.6 : 0), 0, 1.6 + (mv ? 1 : 0), 3.6, 4.3, Math.PI / 2 + 0.15, Math.PI * 1.5 - 0.15, 5, (a, i) => (i % 2 ? 0.5 : -0.3) + fl * Math.sin(i * 1.7));
    drape(p, top, hem, sh(col, -0.1), { back: sh(col, -0.42) });
    leafTrim(p, hem, 1);
    p.ell(0, 0, 0.6, 2.7, 3.2, 2.5, "#3a4428");                                   // kilt of leaves
    for (let i = 0; i < 7; i++) { const a = (i / 7 - 0.5) * 2.2; p.ell(Math.cos(a) * 2.5, Math.sin(a) * 3.0, -0.8, 0.8, 0.9, 1.4, LEAVES[i % 3], { lw: 0.3, dp: [Math.cos(a) * 4, Math.sin(a) * 4, -1] }); }
    p.ell(0, 0, 5.3, 2.6, 3.4, 4.9, "#4f6036", { mat: { name: "scales", a: 0.85 } });   // leaf-scale jerkin
    p.band(0, 0, 5.3, 2.65, 3.45, 4.95, 2, -3.6, -2.8, LEATHER_DK);
    p.band(0, 0, 5.3, 2.7, 3.5, 5.0, 2, 3.0, 4.8, sh(col, -0.1));                // mantle at the shoulders
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) p.ell(0.4 - i * 0.8, sd * 3.3, 8.7 - i * 0.3, 1.3, 1.0, 0.55, i ? "#5a4a30" : "#6e5a3a", { lw: 0.35, mat: { name: "bark", a: 0.5 }, dp: [0, sd * 6, 9] });   // bark pauldrons
    p.pop();
    // the spear: a line through the guard point, slid along by ext; the rear (right) hand drives it, the shaft runs
    // through the front (left) hand
    let D, butt;
    const C0 = [2.4 + ext * 1.6, 1.3, hipZ + 8.3];
    if (aim) { D = norm([1, -0.06, 0.03]); butt = add3(C0, D, -8 + ext * 5.4); }
    else if (mv) { D = norm([0.78, 0.12, 0.62]); butt = [-3.4, 2.6, hipZ + 1.6]; }
    else { D = norm([0.1, 0.03, 1]); butt = [1.4, 3.6, 0.3]; }
    const LEN = 25, tipB = add3(butt, D, LEN - 4.6), tip = add3(butt, D, LEN);
    const rH = aim ? add3(butt, D, 3) : mv ? add3(butt, D, 5.5) : add3(butt, D, 11.5);
    const lH = aim ? add3(C0, D, 3.2) : mv ? [3.4, -1.4, hipZ + 3.6] : [2.2, -3.4, hipZ + 4.6];
    const sa = [0.4 + ext * 1.6, -3.3, hipZ + 9.2], sb = [0.4 + ext * 1.6, 3.3, hipZ + 9.2];
    arm(p, sb, rH, [-1, 1, -0.5], "#4f6036", { bracer: LEATHER_DK });
    p.cap(...butt, ...tipB, 0.55, "#5a3e22", { mat: { name: "grain", a: 0.5 } });
    p.ball(...butt, 0.75, BRASS, { spec: true });
    p.cap(...add3(tipB, D, -0.6), ...add3(tipB, D, 0.3), 0.8, BRASS, { spec: true, db: 0.1 });
    const pen = add3(tipB, D, -2.2), wv = Math.sin(q.t * 9 + (mv ? th : 0)) * (mv || aim ? 0.9 : 0.4), sideV = norm([-D[1], D[0], 0.0001]);
    p.poly([add3(pen, D, 1.4), add3(add3(pen, D, -2.6), [0, 0, -2.2 - wv * 0.3]), add3(add3(pen, sideV, 0.6), [0, 0, -1.6 + wv])], col, { back: sh(col, -0.35), db: 0.2 });   // pennant
    // the moonsilver leaf-blade: two facets
    const bw = norm([-D[1] * 0.4, D[0] * 0.4, 1 - Math.abs(D[2])]).map((v) => v * 1.35), bm = add3(tipB, D, 2.0);
    p.poly([add3(tipB, D, 0.2), add3(bm, bw), tip, bm], MOON, { db: 0.3, ol: "#3a4a56" });
    p.poly([add3(tipB, D, 0.2), add3(bm, bw, -1), tip, bm], "#aab8c4", { db: 0.3, ol: "#3a4a56" });
    if (aim) {
      p.mark("muzzle", ...tip);
      if (f < 0.25) { const k = 1 - f / 0.25; streak(p, [add3(tip, D, -9), add3(tip, D, -4), tip, add3(tip, D, 3)], "255,252,235", 1.8, 0.85 * k, { db: 40 }); p.glow(...add3(tip, D, 0.5), 3 + 3 * k, "#e0f4ff", 0.8 * k, { db: 40 }); }
    }
    arm(p, sa, lH, [-0.5, -1, -0.5], "#4f6036", { bracer: LEATHER_DK });
    // the head in its bark helm with a crest of thorns
    p.push(); p.tr(ext * 1.6, 0, hipZ);
    feyHead(p, 0.5, 12.6, { eyes: "#c8f0a0", ears: false });
    p.ell(0.0, 0, 13.4, 2.6, 2.65, 2.3, "#5a4a30", { clip: [2, -0.4, 4], mat: { name: "bark", a: 0.7 } });
    p.ell(1.6, 0, 12.9, 1.1, 2.3, 0.45, "#4a3a22", { dp: [4, 0, 13] });           // the helm's brow
    for (const [y, l, z] of [[0, 5.0, 15.2], [-1.1, 3.6, 14.6], [1.1, 3.6, 14.6]]) p.cap(0.3, y, z, 0.3 - l, y * 1.6, z + 0.6, 0.5, "#2e2414", { r1: 0.08 });
    p.cap(-0.8, 0, 15.0, -4.2, 0, 14.0, 0.3, "#6a9442", { r1: 0.1, ol: false });
    p.pop();
    p.pop();
    if (dead) motes(p, q.dead, col, 22, 16, 9);
  }
  OB.unit("sentinel", { draw: sentinel, box: { up: 10, w: 5 }, sc: 1.28, top: 27, hit: 13, stride: runStride("sentinel", 1.28),
    poses: { idle: { n: 4, dur: 2.6, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.72 }, death: { n: 6, dur: 1.1 } } });

  // ------------------------------------------------------------------ Lumen Oracle: support caster (no weapon)
  // a seer in a long linen robe with the owner's stole, a pale cowl with a gold circlet and a tall staff from which a
  // hooded lantern swings on its cord. Casts (the sim names each): Thornwall ("wall") the staff driven into the
  // ground and briars bursting up round its foot; Healing Bloom ("bloom") arms and lantern raised high, blossoms
  // opening in a ring round her feet; Wisp Mark ("wisp") the lantern thrust forward and a wisp of light let fly.
  // Death: fades into petals and light.
  function oracle(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, dead = q.dead >= 0, linen = "#d8cdb0", linenD = "#a89c80";
    const cast = s.pose === "wall" || s.pose === "bloom" || s.pose === "wisp" ? s.pose : null, f = cast ? s.f : 0;
    p.push();
    if (dead) fade(p, q.dead, 24);
    const bob = mv ? runHip(q, "oracle", 0.45) : Math.sin(q.t * 1.8) * 0.15;
    const hipZ = 11.6 + bob + (cast === "bloom" ? bump(f, 0, 1) * 0.8 : 0);
    for (const sd of [-1, 1]) {                                                   // feet under the hem (running: OB.runFoot)
      const [fx, fz] = mv ? OB.runFoot(q.ph + (sd > 0 ? 0.5 : 0), RUN.oracle.A, 2.6, RUN.oracle.duty) : [sd * 0.4, 0];
      p.ell(fx + 1.4 - (mv ? RUN.oracle.A * 0.15 : 0), sd * 1.6, 0.7 + fz, 1.8, 0.9, 0.7, "#6a5a40");
    }
    // the robe: a skirt of linen from the waist to the ground, swaying
    const sway = mv ? Math.sin(th) * 0.9 : Math.sin(q.t * 2) * 0.3;
    const top = ring(0, 0, hipZ + 1, 2.6, 3.1, 0, TAU, 12), hem = ring(-0.4 - (mv ? 0.8 : 0), sway * 0.3, 0.4, 4.4, 4.6, 0, TAU, 12, (a, i) => (i % 2 ? 0.5 : 0) + Math.cos(a) * sway * 0.4);
    hem.forEach((h, i) => { const k = i % 2 ? 1.07 : 0.95; h[0] *= k; h[1] *= k; });
    drape(p, top, hem, linen, { closed: true, back: linenD, mat: { name: "fibre", a: 0.3 } });
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.1 : cast === "wall" ? 0.25 * bump(f, 0.15, 1) : cast === "bloom" ? -0.12 * bump(f, 0, 1) : 0);
    p.ell(0, 0, 4.6, 2.6, 3.2, 5.2, linen, { mat: { name: "fibre", a: 0.3 } });   // bodice
    p.band(0, 0, 4.6, 2.65, 3.25, 5.25, 2, -0.2, 0.5, "#b89040");                 // a gold-thread girdle
    for (const sd of [-1, 1]) {                                                   // the stole: two bands of the owner's colour down the front
      const pts = [[1.2, sd * 1.9, 9.2], [2.6, sd * 1.4, 4.0], [2.9, sd * 1.2, -1.5 + sway * 0.2], [2.8, sd * 1.25, -6.5]];
      const w = [0, 1.1 * -sd, 0];
      for (let i = 0; i < 3; i++) p.poly([pts[i], pts[i + 1], add3(pts[i + 1], w), add3(pts[i], w)], col, { ol: false, back: sh(col, -0.4), dp: [3, sd * 2, pts[i][2]], db: 0.1 });
      p.ell(2.9, sd * 0.7, -6.6, 0.4, 0.4, 0.4, "#ecd08a", { ol: false, dp: [4, sd, -6] });
    }
    p.ell(-0.4, 0, 8.6, 2.6, 3.6, 1.6, linen, { db: 0.05 });                      // the cowl round the shoulders
    p.pop();
    // the staff (right hand) with its lantern on a cord; the left hand open for the casting
    let sTop, sBot, lH;
    const lamp = 0.75 + 0.25 * Math.sin(q.t * 3) + (cast ? 0.6 * bump(f, 0, 1) : 0);
    if (cast === "wall") { const k = ramp(f, 0, 0.35), d = ramp(f, 0.35, 0.5); sBot = [6 - d * 0.5, 2.4, hipZ - 6 + k * 6 - d * 12]; sTop = add3(sBot, norm([-0.25, -0.05, 1]), 24); lH = [4.2, -2.2, hipZ + 7 - d * 1.5]; }
    else if (cast === "bloom") { const k = bump(f, 0, 1.1); sBot = [1.6, 3.6, hipZ - 2 + k * 4]; sTop = add3(sBot, norm([0.15, 0.1, 1]), 24); lH = [1.6, -4.6, hipZ + 10 + k * 3]; }
    else if (cast === "wisp") { const k = bump(f, 0, 1.2); sBot = [3.2 + k * 2, 3.2, hipZ - 7 + k * 2]; sTop = add3(sBot, norm([0.55 + k * 0.5, -0.05, 0.9]), 24); lH = [5.4 + k * 2, -1.8, hipZ + 7]; }
    else { const sw2 = mv ? Math.sin(th) * 0.12 : 0; sBot = [2.6 - (mv ? 1 : 0), 3.4, mv ? 1.6 : 0.3]; sTop = add3(sBot, norm([0.12 + sw2, 0.02, 1]), 24); lH = mv ? [-Math.sin(th) * 1.6, -3.6, hipZ + 3] : [2.4, -3.2, hipZ + 3.4]; }
    const rH = lerp3(sBot, sTop, cast === "wall" ? 0.62 : 0.55);
    const sa = [0.3, -3.2, hipZ + 8.8], sb = [0.3, 3.2, hipZ + 8.8];
    arm(p, sb, rH, [-1, 1, -0.4], linen, { r1: 1.15, r2: 1.0 });
    p.cap(...sBot, ...sTop, 0.55, "#5a4028", { mat: { name: "grain", a: 0.5 } });
    const crook = [add3(sTop, [1.6, 0, 1.0]), add3(sTop, [3.0, 0, 0.2]), add3(sTop, [3.2, 0, -1.2])];
    p.chain([sTop].concat(crook), 0.55, 0.4, "#5a4028");
    const swing = Math.sin(q.t * 2.1) * (mv ? 1.4 : 0.6), cordEnd = add3(crook[2], [swing * 0.5, swing * 0.3, -2.6]);
    p.seg(...crook[2], ...cordEnd, "#3a2a1a", 0.22);
    const lantern = add3(cordEnd, [0, 0, -1.6]);
    p.vcyl(lantern[0], lantern[1], lantern[2] - 1.5, lantern[2] + 1.4, 1.15, "#fff0b8", { emit: true, top: "#7a6030", dp: [lantern[0], lantern[1], lantern[2] + 2] });
    p.cone(lantern[0], lantern[1], lantern[2] + 1.4, lantern[2] + 2.6, 1.45, "#7a6030", { dp: [lantern[0], lantern[1], lantern[2] + 2.2] });
    p.glow(...lantern, 6 + lamp * 3, "#ffe8a0", 0.35 + 0.2 * lamp, { db: 40 });
    if (!dead) p.light(...lantern, 34 + lamp * 14, "#ffe8a0", 0.55 + 0.25 * lamp);                           // the lumen lights round her
    if (cast === "wisp") {                                                        // the wisp let fly from the lantern
      const k = ramp(f, 0.25, 1), wp = add3(lantern, [k * 22, 0, 4 * Math.sin(k * Math.PI) + k * 2]);
      if (f > 0.2) { streak(p, [lantern, lerp3(lantern, wp, 0.4), lerp3(lantern, wp, 0.75), wp], "220,255,210", 1.6, 0.7, { db: 45 }); p.glow(...wp, 6, "#e0ffd8", 0.9, { db: 46 }); p.ball(...wp, 0.9, "#ffffff", { emit: true, db: 47 }); }
    }
    if (cast) {                                                                   // a slowly turning ring of runes round the lantern
      const k = bump(f, 0, 1);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + f * 4; p.glow(lantern[0] + Math.cos(a) * 4.5, lantern[1] + Math.sin(a) * 4.5, lantern[2] + Math.sin(a * 2) * 0.8, 1.5, "#fff6d0", 0.8 * k, { db: 41 }); }
    }
    arm(p, sa, lH, [-0.6, -1, -0.5], linen, { r1: 1.15, r2: 1.0 });
    if (cast) p.glow(...lH, 3 + 2 * bump(f, 0, 1), cast === "wall" ? "#b0ff90" : "#fff0c0", 0.6 * bump(f, 0, 1), { db: 41 });
    if (cast === "wall") {                                                        // briars bursting from the ground round the staff's foot
      const g = ramp(f, 0.38, 0.75), foot = [sBot[0], sBot[1], 0];
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU + 0.3, h = (5 + (i % 3) * 2.5) * g;
        if (h < 0.5) continue;
        const pts = [[foot[0] + Math.cos(a) * 1.2, foot[1] + Math.sin(a) * 1.2, 0], [foot[0] + Math.cos(a) * 2.6, foot[1] + Math.sin(a) * 2.6, h * 0.5], [foot[0] + Math.cos(a + 0.8) * 2.0, foot[1] + Math.sin(a + 0.8) * 2.0, h]];
        p.chain(pts, 0.7, 0.2, "#3a4a22", { dp: [foot[0] + Math.cos(a) * 3, foot[1] + Math.sin(a) * 3, 2] });
        p.cap(...pts[1], ...add3(pts[1], [Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.6]), 0.2, "#c8b88a", { r1: 0.03, ol: false });
      }
      p.glow(foot[0], foot[1], 1, 8 * bump(f, 0.3, 1), "#a8ff80", 0.55, { db: 40 });
    }
    if (cast === "bloom") {                                                       // blossoms opening in a ring round her feet
      const g = ramp(f, 0.1, 0.8);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, r = 3 + g * 5, x = Math.cos(a) * r, y = Math.sin(a) * r, open = g * (0.8 + 0.2 * Math.sin(i * 1.7));
        p.ell(x, y, 0.3, 0.9 * open + 0.1, 0.9 * open + 0.1, 0.25, i % 2 ? "#f0c8dc" : "#fff2c8", { ol: false, dp: [x, y, 0] });
        p.ell(x, y, 0.45, 0.3 * open, 0.3 * open, 0.15, "#ffe070", { ol: false, dp: [x, y, 0.2] });
      }
      p.glow(0, 0, 4, 12 * g, "#c8ffb0", 0.4 * bump(f, 0, 1.05), { db: 40 });
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + f * 6, z = 3 + ((f * 20 + i * 2.7) % 12); p.glow(Math.cos(a) * 3.5, Math.sin(a) * 3.5, z, 1.6, "#f0ffe0", 0.7 * bump(f, 0.1, 1), { db: 42 }); }
    }
    // the head: a pale cowl, a gold circlet on the brow
    p.push(); p.tr(0, 0, hipZ); if (cast === "bloom") p.ry(-0.25 * bump(f, 0, 1));
    feyHead(p, 0.5, 12.4, { ears: false, eyes: cast ? "#fff0b0" : null });
    p.ell(-0.5, 0, 12.9, 2.6, 2.75, 2.7, linen, { clip: [0, -4, 1.5], mat: { name: "fibre", a: 0.3 } });
    p.cap(-1.4, 0, 14.4, -3.2, 0, 11.4, 1.1, linen, { r1: 0.6, dp: [-3, 0, 12] });
    p.band(0.5, 0, 12.4, 2.45, 2.25, 2.4, 2, 1.0, 1.5, "#d8b050", { dp: [2, 0, 13] });
    p.ell(2.6, 0, 13.9, 0.3, 0.45, 0.45, "#bff0ff", { emit: true, dp: [5, 0, 14] });
    p.pop();
    p.pop();
    if (dead) motes(p, q.dead, col, 22, 16, 11);
  }
  OB.unit("oracle", { draw: oracle, box: { up: 29, w: 31, dn: 5 }, sc: 1.25, top: 27, hit: 12, stride: runStride("oracle", 1.25), casts: { thornwall: "wall", bloomheal: "bloom", wispmark: "wisp" },
    poses: { idle: { n: 4, dur: 2.6, loop: true }, walk: { n: 12, loop: true }, attack: { n: 1, dur: 0.3 }, wall: { n: 5, dur: 0.75 }, bloom: { n: 5, dur: 0.85 }, wisp: { n: 4, dur: 0.55 }, death: { n: 6, dur: 1.1 } } });

  // ------------------------------------------------------------------ Veilblade: cloaked assassin (melee; Mirror Step)
  // a crouched duellist in dark leathers, masked and hooded, with a long scarf of the owner's colour trailing and two
  // curved moonsilver blades. Always cloaked: the game draws it see-through; the art adds the veil's shimmer (cold
  // light running along its edges and a violet haze). Attack: blades drawn back, then scissored across the front
  // at f 0 in two bright arcs; Mirror Step ("blink"): it re-forms out of a swirl of violet motes where it lands.
  function veilblade(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0;
    const blink = s.pose === "blink", bf = blink ? s.f : 1, lth = "#2e2a32", lthD = "#18141a";
    p.push();
    if (dead) fade(p, q.dead, 20);
    const cut = aim ? (f < 0.15 ? 1 : 1 - ramp(f, 0.15, 0.6)) : 0, coil = aim ? ramp(f, 0.55, 1) : 0;
    const bob = mv ? runHip(q, "veilblade", 0.5) + 0.4 : Math.sin(q.t * 2.4) * 0.15;
    const hipZ = 10.4 + bob - (aim ? 1.4 : 0.6);
    legs(p, q, hipZ, { st: aim ? [3.2, -2.8] : [1.2, -1.4], col: lthD, boot: "#24202a", shoe: "#141018", stride: RUN.veilblade.A, run: RUN.veilblade.duty, l1: 5.8, l2: 5.7 });
    const bx = cut * 2.6 - coil * 1.2;
    p.push(); p.tr(bx, 0, hipZ); p.ry(mv ? 0.32 : aim ? 0.3 + cut * 0.15 : 0.22);
    // the scarf streaming back from the throat
    const wv = Math.sin(q.t * 7) * (mv ? 1.6 : 0.8), L = mv ? 15 : 11 + cut * 3, scf = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; scf.push([1.2 - u * L, Math.sin(u * 4 + q.t * 7) * u * 2.2 - 0.8, 9.4 - u * (mv ? 1.5 : 4.5) + wv * u * 0.6]); }
    drape(p, scf, scf.map((v, i) => [v[0], v[1] + 1.6, v[2] - 0.5 - i * 0.05]), col, { back: sh(col, -0.4) });
    p.ell(0, 0, 4.8, 2.4, 3.0, 4.6, lth, { mat: { name: "grain", a: 0.35 } });     // leathers
    p.band(0, 0, 4.8, 2.45, 3.05, 4.65, 2, -3.2, -2.4, lthD);
    p.cap(2.0, -2.4, 8.2, 2.3, 2.6, 1.6, 0.36, "#4a3a2a", { flat: true, dp: [5, 0, 5] });
    for (const sd of [-1, 1]) p.ell(-1.8, sd * 2.2, 1.6, 0.7, 0.7, 1.4, "#3a2e36", { dp: [-3, sd * 3, 2] });   // sheaths
    p.pop();
    // the blades: drawn back (coil), swept across the front at the cut
    const sa = [bx + 0.3, -3.0, hipZ + 8.4], sb = [bx + 0.3, 3.0, hipZ + 8.4];
    for (const sd of [-1, 1]) {
      const back = aim ? coil : 0.35, ac = cut;
      const hand = aim ? [bx + 3.5 + ac * 2.5 - back * 3.5, sd * (3.6 - ac * 4.6 + back * 1.2), hipZ + 7 - back * 0.5] : mv ? [-1.2 - Math.sin(th) * sd, sd * 3.6, hipZ + 4.6] : [2.2, sd * 3.8, hipZ + 5.8];
      const dir = aim ? norm([0.6 - back * 0.9 + ac * 0.3, sd * (0.4 + back * 0.6 - ac * 1.4), -0.2 + back * 0.4]) : mv ? norm([-0.8, sd * 0.3, -0.4]) : norm([0.9, sd * 0.3, -0.25]);
      arm(p, sd < 0 ? sa : sb, hand, [-0.8, sd, -0.4], lth, { bracer: lthD });
      const bl = [hand, add3(add3(hand, dir, 4), [0, 0, 0.5]), add3(add3(hand, dir, 7.5), [0, 0, 0.2]), add3(add3(hand, dir, 9.6), [0, 0, -0.9])];
      p.cap(...add3(hand, dir, -1.2), ...hand, 0.42, "#3a2a1a");
      p.chain(bl, 0.55, 0.12, "#c8d0da", { spec: true, ol: "#2a2e36" });
      if (aim && f < 0.22) streak(p, [add3(hand, [2, sd * 4, 1]), add3(hand, [5, sd * 1.5, 0.3]), add3(hand, [6, -sd * 2, -0.3]), add3(hand, [4.4, -sd * 5, -0.8])], "230,215,255", 2.0, 0.9 * (1 - f / 0.22), { db: 40 });
      if (sd > 0 && aim) p.mark("muzzle", ...bl[3]);
    }
    // the head: hood and a pale mask, violet eyes
    p.push(); p.tr(bx, 0, hipZ); p.ry(0.12);
    feyHead(p, 0.5, 11.6, { eyes: "#c8a0ff", skin: "#aca498" });
    p.ell(-0.4, 0, 12.0, 2.6, 2.75, 2.65, "#26222a", { clip: [0, -4, 1.3] });
    p.cap(-1.4, 0, 13.4, -3.2, 0, 10.6, 1.1, "#26222a", { r1: 0.5, dp: [-3, 0, 11] });
    p.pop();
    // the veil's shimmer: cold light running over its edges and a violet haze
    if (!p.shadow) {
      const ph = (s.i || 0) * 1.7 + (mv ? q.ph * 9 : q.t * 3);
      for (let i = 0; i < 5; i++) { const z = 3 + ((ph * 3 + i * 4.3) % 20), sdv = i % 2 ? 1 : -1; p.glow(-0.5 + Math.sin(ph + i) * 1.4, sdv * (3 + Math.sin(i * 2.1 + ph) * 0.8), z, 2.0, "#d8ccff", 0.45, { db: 60 }); }
      p.glow(0, 0, 10, 10, "#9a80ff", 0.12, { db: 60 });
      p.light(0, 0, 10, 16, "#9a80ff", 0.14, { glow: false });                                        // (a faint shimmer, no more)
    }
    if (blink) erase(p, 0.25 + 0.75 * ramp(bf, 0.2, 0.9));
    if (blink) for (let i = 0; i < 12; i++) { const a = i * 0.52 + bf * 6, r = (1 - bf) * 9 + 2, z = 2 + (i * 1.7) % 18; p.glow(Math.cos(a) * r, Math.sin(a) * r, z, 1.8, i % 2 ? "#c8a0ff" : "#f0e8ff", 0.85 * (1 - bf * 0.8), { db: 6e6 }); }
    p.pop();
    if (dead) motes(p, q.dead, col, 20, 16, 13, "#b48cff");
  }
  OB.unit("veilblade", { draw: veilblade, sc: 1.28, top: 24, hit: 11, stride: runStride("veilblade", 1.28), casts: { mirror: "blink" },
    poses: { idle: { n: 4, dur: 2.0, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.7 }, blink: { n: 4, dur: 0.5 }, death: { n: 6, dur: 1.1 } } });

  // ------------------------------------------------------------------ Stormcaller: caster (Call Lightning, no attack)
  // a storm druid: a robe in the owner's colour, a wolf-fur mantle, an antlered headdress and a forked ash staff
  // crackling at its head. Call Lightning ("call", the whole 1.4 s warning): the staff swept up overhead, the storm
  // gathering round its head in arcs while the robe whips and the eyes kindle; at 1.4 s (the strike) the staff is
  // flung down at the mark in a blaze; then it settles. Death: fades into petals and light.
  function stormcaller(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, dead = q.dead >= 0, robe = sh(col, -0.28);
    const call = s.pose === "call", f = call ? s.f : 0, T0 = 1.4 / 1.63;          // (f of the strike)
    const up = call ? ramp(f, 0, 0.14) * (1 - ramp(f, T0 - 0.04, T0)) : 0, strike = call ? ramp(f, T0 - 0.06, T0) * (1 - ramp(f, T0 + 0.05, 1) * 0.7) : 0;
    const charge = call ? ramp(f, 0.1, T0) : 0, flare = call ? bump(f, T0 - 0.1, T0 + 0.12) : 0;
    p.push();
    if (dead) fade(p, q.dead, 25);
    const bob = mv ? runHip(q, "stormcaller", 0.5) : Math.sin(q.t * 2.2) * 0.15;
    const hipZ = 11.6 + bob + up * 0.5;
    legs(p, q, hipZ, { st: call ? [2.2, -2.0] : [0.4, -0.4], col: "#1c1e24", boot: "#2a2420", stride: RUN.stormcaller.A, run: RUN.stormcaller.duty });
    const whip = call ? Math.sin(f * 60) * charge * 1.2 : 0, sway = mv ? Math.sin(th) * 0.8 : Math.sin(q.t * 2.4) * 0.3;
    const top = ring(0, 0, hipZ + 1, 2.5, 3.0, 0, TAU, 12), hem = ring(-0.6 - (mv ? 1 : 0), 0, 2.4 + (mv ? 0.6 : 0), 4.0, 4.4, 0, TAU, 12, (a, i) => (i % 2 ? 0.6 : 0) + Math.cos(a + whip) * (sway + whip) * 0.5 + charge * Math.sin(i * 2.3 + f * 40) * 0.8);
    hem.forEach((h, i) => { const k = (i % 2 ? 1.08 : 0.95) * (1 + charge * 0.1); h[0] *= k; h[1] *= k; });
    drape(p, top, hem, robe, { closed: true, back: sh(col, -0.55) });
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.1 : call ? -0.15 * up + 0.3 * strike : 0);
    p.ell(0, 0, 4.6, 2.5, 3.1, 5.1, robe, { mat: { name: "fibre", a: 0.3 } });
    p.band(0, 0, 4.6, 2.55, 3.15, 5.15, 2, -0.3, 0.4, "#2a2018");
    for (let i = 0; i < 5; i++) p.ell(2.4, 0, 3.4 - i * 1.3, 0.25, 0.3, 0.3, "#d8ccb0", { ol: false, dp: [4, 0, 3 - i] });   // bone toggles
    p.ell(-0.2, 0, 8.6, 3.0, 3.9, 2.3, "#6e6a62", { mat: { name: "fibre", a: 0.6 } });   // the wolf-fur mantle
    p.ell(-1.6, 0, 8.0, 2.0, 3.0, 1.8, "#5a564e", { mat: { name: "fibre", a: 0.6 }, db: -0.05 });
    p.pop();
    // the staff: both hands overhead while calling, flung forward at the strike
    let sBot, D, lH;
    if (call) {
      const a = up * 1.2 + strike * -1.9;
      D = norm([0.25 + Math.sin(a) * 0.1 + strike * 1.4, 0.1, Math.cos(a * 0.4) - strike * 0.55]);
      sBot = [1.6 + strike * 4, 2.6 - strike * 1.6, hipZ + 3 + up * 7 - strike * 4];
      lH = add3(sBot, D, 5);
    } else { D = norm([0.15 + (mv ? Math.sin(th) * 0.1 : 0), 0.02, 1]); sBot = [2.4, 3.5, mv ? 1.6 : 0.3]; lH = mv ? [-Math.sin(th) * 1.4, -3.6, hipZ + 3.2] : [1.8, -3.4, hipZ + 3.4]; }
    const sTop = add3(sBot, D, 23), rH = add3(sBot, D, call ? 9 : 12);
    const sa = [0.3, -3.2, hipZ + 8.8], sb = [0.3, 3.2, hipZ + 8.8];
    arm(p, sb, rH, [-1, 1, -0.4], robe, { r1: 1.15, r2: 1.0 });
    p.cap(...sBot, ...sTop, 0.6, "#4a3a28", { mat: { name: "grain", a: 0.5 } });
    const side = norm([-D[1], D[0] + 0.0001, 0]).map((v) => v * 1.8);
    const prongs = [add3(add3(sTop, D, 2.6), side), add3(add3(sTop, D, 2.6), side, -1)];
    for (const pr of prongs) p.chain([sTop, lerp3(sTop, pr, 0.5).map((v, j) => v + D[j] * 0.6), pr], 0.45, 0.25, "#4a3a28");
    const head = add3(sTop, D, 1.6);
    p.ball(...head, 1.1, "#aac4ff", { spec: true, ol: "#4a5a8a" });
    const hot = 0.3 + charge * 0.7 + flare;
    p.glow(...head, 3 + charge * 6 + flare * 12, "#c0d8ff", 0.35 + 0.5 * Math.min(1, hot), { db: 40 });
    p.light(...head, 18 + charge * 34 + flare * 50, "#c0d8ff", Math.min(1, 0.25 + 0.55 * hot));             // the staff's charge
    // arcs crawling round the staff head (and down the arms while the storm gathers)
    if (!p.shadow) {
      const R = rng(17 + (s.i || 0) * 7 + (call ? 100 : 0)), n = call ? 2 + Math.round(charge * 6) : (s.i || 0) % 2 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const pts = [head], a = R() * TAU, r = 2 + R() * (3 + charge * 5);
        for (let j = 1; j <= 4; j++) pts.push(add3(head, [Math.cos(a + (R() - 0.5) * 0.9) * r * j / 4, Math.sin(a + (R() - 0.5) * 0.9) * r * j / 4, (R() - 0.3) * r * j / 4]));
        streak(p, pts, "215,230,255", 0.7 + charge * 0.5, 0.9, { db: 42 });
      }
      if (charge > 0.3) for (let k = 0; k < 3; k++) { const a = rH, b = add3(head, [(R() - 0.5) * 2, (R() - 0.5) * 2, -2]); streak(p, [a, lerp3(a, b, 0.33).map((v) => v + (R() - 0.5) * 1.5), lerp3(a, b, 0.66).map((v) => v + (R() - 0.5) * 1.5), b], "200,220,255", 0.5, 0.6 * charge, { db: 42 }); }
    }
    if (call && f >= T0 - 0.02 && f < T0 + 0.2) { p.flash(...head, D[0], D[1], D[2], 4, 1 - (f - T0) * 4); streak(p, [head, add3(head, [8, 0, 6]), add3(head, [14, 2, 14]), add3(head, [17, -1, 26])], "235,242,255", 2.4, 0.9, { db: 50 }); }
    if (call) p.mark("muzzle", ...head);
    arm(p, sa, lH, [-0.6, -1, -0.4], robe, { r1: 1.15, r2: 1.0 });
    // the head: a dark hood, glowing eyes when calling, antlers sweeping back
    p.push(); p.tr(0, 0, hipZ); p.ry(call ? -0.25 * up + 0.2 * strike : 0);
    feyHead(p, 0.5, 12.5, { ears: false, eyes: call && charge > 0.2 ? "#d8e8ff" : null, skin: "#c9aa84" });
    p.ell(-0.4, 0, 12.9, 2.6, 2.75, 2.7, "#3a3530", { clip: [0, -4, 1.4], mat: { name: "fibre", a: 0.4 } });
    for (const sd of [-1, 1]) {
      const b = [0.2, sd * 1.8, 14.6];
      const tine = [[b[0] - 1, sd * 3.2, 16.6], [b[0] - 3, sd * 4.6, 18.6], [b[0] - 5.4, sd * 5.0, 19.6]];
      p.chain([b].concat(tine), 0.55, 0.25, "#d8ccb0");
      p.cap(...tine[0], tine[0][0] + 0.6, sd * 3.6, 19.0, 0.3, "#d8ccb0", { r1: 0.12 });
      p.cap(...tine[1], tine[1][0] - 0.2, sd * 6.2, 20.4, 0.28, "#d8ccb0", { r1: 0.1 });
    }
    p.pop();
    p.pop();
    if (dead) motes(p, q.dead, col, 24, 16, 15, "#c0d8ff");
  }
  OB.unit("stormcaller", { draw: stormcaller, box: { up: 41, w: 25, dn: 8 }, sc: 1.25, top: 32, hit: 12, stride: runStride("stormcaller", 1.25), casts: { lightning: "call" },
    poses: { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 12, loop: true }, attack: { n: 1, dur: 0.3 }, call: { n: 8, dur: 1.63 }, death: { n: 6, dur: 1.1 } } });
  // ------------------------------------------------------------------ beasts: shared pieces
  // a beast's run (OB.runFoot) for the leg at phase offset ph: each foot down for `duty` of the cycle, reaching A either
  // side (stride 2 A / duty x sc); [fx, fz]
  function lope(q, ph, A, lift, duty) { return q.mv ? OB.runFoot(q.ph - ph, A, lift, duty) : [0, 0]; }
  // the beasts' gaits, set so their legs go round at a calm rate for their speed (the stride table in the defs):
  // the wolf gallops (hind pair, then fore pair, then a long flight), the boar canters and flat-out gallops in its
  // charge, the behemoth ambles with long pillar steps, the thornweaver's two sets of four step in turn
  const WOLF_RUN = { A: 5.4, duty: 0.22 }, BOAR_RUN = { A: 4.6, duty: 0.24 }, BOAR_CHG = { A: 5.6, duty: 0.17 }, BEH_RUN = { A: 8.0, duty: 0.45 },
    TW_RUN = { A: 7.0, duty: 0.5 }, SPIT_HOP = { A: 4.2, duty: 0.3 }, DRAGON_RUN = { A: 9, duty: 0.32 };
  // a beast's death: falls on its side (sd), and the last of it settles
  function beastDie(p, f, sd, h) { fall(p, f, sd, h); }
  // fur tufts: little shaggy points along a list of points, pointing along dir
  function tufts(p, pts, dir, col, r, o) {
    for (let i = 0; i < pts.length; i++) { const c = pts[i], d = Array.isArray(dir[0]) ? dir[i] : dir; p.cap(...c, c[0] + d[0], c[1] + d[1], c[2] + d[2], r, col, { r1: 0.1, ol: false, dp: o && o.dp ? add3(c, o.dp) : c, db: o && o.db }); }
  }

  // ------------------------------------------------------------------ Dire Wolf: fast swarm raider (bite)
  // a big grey dire wolf: deep chest under a shaggy pale ruff, a dark saddle down the spine, stripes of war paint and a
  // studded collar in the owner's colour, amber eyes, a brush of a tail. Gallops with the forelegs and the hind legs
  // reaching in pairs, the back flexing; attack (bite, every 0.6 s): f 0 the jaws snap shut at the end of a lunge
  // (teeth flash), then it draws back and crouches to spring again (the held frame); death: tumbles onto its side.
  function wolf(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, fur = "#7d7564", furL = "#a39a86", furD = "#4c463c", f = q.fire, aim = q.aim;
    if (q.dead >= 0) beastDie(p, q.dead, 1, 10);
    const lunge = aim ? (f < 0.12 ? 3.4 : 3.4 * (1 - ramp(f, 0.12, 0.5)) - 1.4 * ramp(f, 0.55, 1)) : 0, crouch = aim ? ramp(f, 0.5, 1) * 1.6 : 0;
    const flex = mv ? Math.sin(th) : 0, rise = mv ? Math.cos(th) * 1.2 : Math.sin(q.t * 3) * 0.15;
    const LEG = [[6.2, -2.6, 0.42], [6.2, 2.6, 0.52], [-7.2, -2.4, 0], [-7.2, 2.4, 0.1]];
    for (const [x, y, ph] of LEG) {
      const [gx, gz] = lope(q, ph, WOLF_RUN.A, 3.6, WOLF_RUN.duty), fr = x > 0;
      const top = [x + lunge * (fr ? 1 : 0.6) + (fr ? flex * 0.8 : -flex * 0.8), y, 11.2 + rise - crouch], foot = [x + gx + (fr ? lunge * 0.7 : -crouch), y * 1.05, gz + 0.9];
      const k = limb(p, top, foot, 6.0, 6.0, fr ? [-1, 0, 0] : [1, 0, 0.2], 1.7, 1.0, fur, furD);
      if (!fr) p.ell(...lerp3(top, k, 0.4), 2.2, 1.6, 2.6, fur, { mat: { name: "fibre", a: 0.4 }, ol: false });   // the thigh
      p.ell(foot[0] + 0.7, foot[1], foot[2] - 0.3, 1.5, 1.05, 0.75, "#2a2620");
      for (const t of [-0.5, 0, 0.5]) p.ball(foot[0] + 1.9, foot[1] + t, foot[2] - 0.45, 0.22, "#d8d0c0", { ol: false, db: 0.05 });   // claws
    }
    p.push(); p.tr(lunge, 0, 12 + rise - crouch); p.ry(mv ? Math.sin(th) * 0.09 : aim ? (f < 0.2 ? 0.1 : 0) + crouch * 0.05 : 0);
    const sw = mv ? Math.sin(th) * 0.6 : Math.sin(q.t * 3.4) * 1.2, tz = mv ? 1 : -1;
    const tail = [[-9, 0, 1.6], [-13, sw * 0.6, 1.6 + tz * 0.4], [-16.5, sw, tz * 0.6 - 0.4], [-20, sw * 1.6, tz * 1.2 - 2.2]];
    p.chain(tail, 2.1, 1.3, furD, { mat: { name: "fibre", a: 0.5 } });
    p.ball(...tail[3], 1.2, furL, { ol: false, db: 0.1 });
    p.ell(-6.5, 0, 0, 4.7, 4.0, 4.3, fur, { mat: { name: "fibre", a: 0.45 } });     // haunches
    p.ell(-1 + flex * 0.4, 0, 0.3, 8.8, 4.1, 4.2, fur, { mat: { name: "fibre", a: 0.45 } });   // body
    p.ell(-1.6, 0, 1.6, 7.0, 3.0, 3.0, furD, { clip: [0, 0, 1.2], ol: false, db: 0.5 });   // the dark saddle
    tufts(p, [[-8, 0, 3.6], [-5, 0, 4.2], [-2, 0, 4.4], [1, 0, 4.4]], [-2.2, 0, 0.9], furD, 0.9);
    for (const sd of [-1, 1]) for (const [x0, x1] of [[-6, -3.2], [-2.6, 0.2]]) p.cap(x0, sd * 3.9, 2.6, x1, sd * 4.15, -1.6, 0.6, col, { flat: true, ol: false, dp: [x0, sd * 8, 0] });   // war paint
    p.ell(-1, 0, -2.6, 6.5, 2.6, 1.5, "#9a9080", { ol: false, db: -0.3 });           // pale belly
    p.ell(5.0, 0, 1.0, 4.7, 4.6, 5.3, furL, { mat: { name: "fibre", a: 0.5 } });   // chest and ruff
    tufts(p, [[6.8, -3.6, 3.4], [7.4, 3.6, 3.4], [7.8, -2.4, -1.8], [7.8, 2.4, -1.8], [5.0, -4.4, 0.4], [5.0, 4.4, 0.4]], [[-1.4, -1, 0.8], [-1.4, 1, 0.8], [0.6, -0.7, -1.5], [0.6, 0.7, -1.5], [-0.8, -1.2, -0.6], [-0.8, 1.2, -0.6]], furL, 1.0);
    p.band(7.0, 0, 3.0, 1.9, 3.7, 3.4, 0, -0.2, 0.9, col, { dp: [9, 0, 3] });      // collar
    for (const a of [-1.2, -0.4, 0.4, 1.2]) p.ball(7.0 + Math.cos(a) * 1.9, Math.sin(a) * 3.7, 3.4, 0.38, BRASS, { spec: true, ol: false, dp: [10, 0, 3] });
    // the head, thrust out on the bite
    p.push(); p.tr(9.6, 0, 5.4); p.ry(mv ? 0.22 : aim ? (f < 0.12 ? 0.3 : 0.1 + crouch * 0.12) : -0.05);
    p.ell(0, 0, 0, 3.6, 3.1, 3.0, fur, { mat: { name: "fibre", a: 0.3 } });
    const jaw = aim ? (f < 0.1 ? 0 : f < 0.5 ? 0.15 : ramp(f, 0.5, 1) * 0.9) : mv ? 0.3 : 0;
    p.cap(2.2, 0, -0.5, 6.8, 0, -1.1, 1.6, furL, { r1: 1.0 });                      // muzzle (upper jaw)
    p.cap(2.0, 0, -1.6, 6.2, 0, -2.2 - jaw * 2.6, 0.95, "#6a6050", { r1: 0.7 });    // lower jaw
    if (jaw > 0.25) { p.ell(5.4, 0, -1.8 - jaw * 0.9, 0.8, 0.8, 0.4 + jaw, "#6a1e1a", { ol: false, db: -0.1 }); for (const sd of [-1, 1]) p.cap(5.9, sd * 0.6, -1.5, 5.9, sd * 0.6, -2.0 - jaw * 0.9, 0.24, "#f4f0e0", { flat: true, ol: false, db: 2 }); }
    p.ell(7.0, 0, -0.8, 0.9, 0.9, 0.75, "#141210", { spec: true, dp: [9, 0, -1] });
    p.mark("muzzle", 7.2, 0, -1.8);
    for (const sd of [-1, 1]) {
      p.poly([[0.2, sd * 1.4, 2.0], [-1.6, sd * 2.0, 1.8], [-0.9, sd * 2.4, 5.4]], furD, { back: "#c08a7a" });   // ears
      p.ell(2.5, sd * 1.4, 0.8, 0.45, 0.36, 0.36, "#f0b830", { emit: true, ol: false, dp: [5, sd, 1] });   // amber eyes
      p.cap(1.4, sd * 2.6, -0.6, -0.6, sd * 3.4, -1.6, 0.8, furL, { r1: 0.1, ol: false });   // cheek ruff
    }
    p.pop();
    if (aim && f < 0.2) { const k = 1 - f / 0.2; streak(p, [[12, -3, 4], [16, -1, 3.6], [17, 1, 3.4], [15, 3, 3.6]], "255,248,230", 1.6, 0.8 * k, { db: 30 }); }
    p.pop();
  }
  OB.unit("wolf", { draw: wolf, sc: 1.2, top: 22, hit: 12, stride: OB.runStride(WOLF_RUN.A, WOLF_RUN.duty, 1.2),
    poses: { idle: { n: 4, dur: 1.8, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.5 }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Thornback Boar: armoured charger (gore)
  // a heavy wild boar with a back of bark-hard plates bristling with pale thorn-quills, a black crest, curved tusks
  // and a saddle-cloth in the owner's colour with a cream fringe. Trots; attack (gore, 1.2 s): head down, then at f 0
  // the tusks rip upward in a toss (a streak), and it lowers its head again; Thundering Charge (fl bit 18, variant
  // "c"): head low, quills raised, a flat-out gallop throwing up dirt and streaks; death: falls on its side.
  function boar(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, hide = "#5c4636", hideD = "#3a2a1e", chg = s.v === "c", f = q.fire, aim = q.aim;
    if (q.dead >= 0) beastDie(p, q.dead, -1, 12);
    const bob = mv ? -Math.abs(Math.sin(th)) * (chg ? 1.8 : 0.9) : Math.sin(q.t * 1.8) * 0.2;
    const G = chg ? BOAR_CHG : BOAR_RUN;                           // (stride: OB.runStride(A, duty, sc), see the def)
    for (const [x, y, ph] of [[7.5, -4, 0.45], [7.5, 4, chg ? 0.53 : 0.57], [-7.5, -4, 0], [-7.5, 4, chg ? 0.08 : 0.12]]) {
      const [gx, gz] = lope(q, ph, G.A, chg ? 3.4 : 2.8, G.duty);
      const top = [x, y, 9 + bob], foot = [x + gx, y, gz + 0.9];
      const k = limb(p, top, foot, 4.8, 4.6, x > 0 ? [-1, 0, 0] : [1, 0, 0], 2.3, 1.4, hideD, "#24180e");
      if (x < 0) p.ell(...lerp3(top, k, 0.3), 3.0, 2.0, 3.0, hide, { ol: false, mat: { name: "fibre", a: 0.3 } });
      p.ell(foot[0] + 0.4, foot[1], foot[2] - 0.3, 1.5, 1.25, 0.75, "#140c06");
    }
    p.push(); p.tr(0, 0, 12.5 + bob); p.ry(mv ? Math.sin(th * 2) * 0.03 + (chg ? 0.12 : 0) : aim ? 0.06 : 0);
    p.chain([[-12, 0, 1.5], [-14.5, 0, -0.5], [-15.5, 0, -3]], 0.6, 0.35, hideD);   // tail and tuft
    p.ball(-15.6, 0, -3.4, 0.9, "#140c06");
    p.ell(0, 0, 0, 12.5, 7.0, 7.0, hide, { mat: { name: "fibre", a: 0.35 } });
    p.ell(-1, 0, -3.2, 10, 5, 3, "#6a5444", { ol: false, db: -0.3 });                // a paler belly
    p.band(0, 0, 0, 12.6, 7.1, 7.1, 0, -5.5, 2.5, col, { mat: { name: "fibre", a: 0.3 } });   // saddle-cloth
    p.band(0, 0, 0, 12.65, 7.15, 7.15, 0, -5.8, -5.3, "#e8d8a8", { ol: false });
    p.band(0, 0, 0, 12.65, 7.15, 7.15, 0, 2.3, 2.8, "#e8d8a8", { ol: false });
    for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -5 + i * 1.5, sw2 = mv ? Math.sin(th * 2 + i) * 0.5 : 0; p.cap(x, sd * 6.6, -2.0, x - sw2, sd * 6.5, -4.4, 0.35, "#e8d8a8", { flat: true, ol: false, dp: [x, sd * 9, -3] }); }
    for (const [x, y] of [[-7, -2.6], [-3, 2.8], [1.4, -2.4], [5, 1.6]]) p.ell(x, y, 5.8, 3.0, 2.2, 1.0, "#4a3a28", { mat: { name: "bark", a: 0.8 }, dp: [x, y, 8] });   // bark plates
    for (let i = 0; i < 11; i++) {                                                   // the black crest down the spine
      const x = -9 + i * 1.9, z = 6.4 + Math.sin(i / 10 * Math.PI) * 1.4;
      p.cap(x, 0, z - 0.8, x - 2.4, (i % 2 ? 1 : -1) * 0.8, z + 2.6 + (chg ? 1.2 : 0), 1.0, "#1a120a", { r1: 0.15, ol: false });
    }
    for (const [x, sd] of [[-7, 1], [-4.5, -1], [-2, 1], [0.5, -1], [3, 1], [5.5, -1]]) p.cap(x, sd * 1.4, 6.4, x - (chg ? 1.6 : 3.6), sd * 3.2, chg ? 13 : 11.0, 0.5, "#d6c8a2", { r1: 0.06 });   // thorn quills
    // the gore: head low and cocked (held), the tusks ripping up at f 0
    const toss = aim ? (f < 0.15 ? 1 : 1 - ramp(f, 0.15, 0.55)) : 0, low = aim ? ramp(f, 0.55, 1) : 0;
    p.push(); p.tr(11 + toss * 1.8 + low * 0.6, 0, -1.5 - low * 1.2 + toss * 1.2); p.ry(chg ? 0.4 : mv ? 0.12 : 0.05 - toss * 0.65 + low * 0.35);
    p.ell(0, 0, 0, 5.2, 4.5, 4.6, "#4c3a2c", { mat: { name: "fibre", a: 0.3 } });   // head
    p.cap(3, 0, -0.8, 7.5, 0, -1.8, 2.7, "#56402e", { r1: 2.0 });
    p.ell(7.9, 0, -1.8, 0.7, 1.8, 1.5, "#6e4e44", { dp: [10, 0, -2] });
    for (const sd of [-1, 1]) p.ell(8.4, sd * 0.7, -1.8, 0.2, 0.4, 0.5, "#2a1a14", { ol: false, dp: [11, 0, -2] });
    p.mark("muzzle", 8.5, 0, 0);
    for (const sd of [-1, 1]) {
      p.chain([[5.8, sd * 2.2, -2.8], [7.6, sd * 3.3, -1.6], [7.8, sd * 3.6, 0.8]], 0.8, 0.3, "#ece2c8", { dp: [9, sd * 4, -1] });   // tusks
      p.poly([[0.4, sd * 2.6, 3.0], [-2.2, sd * 3.6, 3.4], [-1.0, sd * 4.4, 5.6]], hideD, { back: "#7a5040" });   // ears
      p.ell(3.4, sd * 2.3, 1.0, 0.45, 0.4, 0.45, "#e86a20", { emit: true, ol: false, dp: [6, sd, 1] });   // small red eyes
      p.cap(1.6, sd * 3.6, -1.6, 3.6, sd * 3.0, 1.2, 0.5, col, { flat: true, ol: false, dp: [4, sd * 5, 0] });   // paint on the cheek
    }
    p.pop();
    if (aim && f < 0.25) { const k = 1 - f / 0.25; for (const sd of [-1, 1]) streak(p, [[18, sd * 3.5, -4], [20, sd * 3.8, -1], [20, sd * 3.6, 2.5], [18, sd * 3.2, 5]], "255,245,220", 1.4, 0.85 * k, { db: 30 }); }
    p.pop();
    if (chg && mv) {
      p.puffs(-10, 0, 1, q.ph * 2, 3, { rise: 5, size: 2.6, drift: -10, rate: 0.5 });   // dirt thrown up behind
      for (let i = 0; i < 3; i++) { const y = (i - 1) * 6; streak(p, [[-6, y, 6 + i], [-14, y, 6 + i], [-24, y, 6 + i]].reverse(), "240,235,220", 0.9, 0.45, { db: 30 }); }
    }
  }
  OB.unit("boar", { draw: boar, sc: 1.12, top: 22, hit: 12, stride: (e) => OB.runStride(...(e && e.fl & (1 << 18) ? [BOAR_CHG.A, BOAR_CHG.duty] : [BOAR_RUN.A, BOAR_RUN.duty]), 1.12), variant: (e) => e.fl & (1 << 18) ? "c" : "",
    poses: { idle: { n: 4, dur: 2.2, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.75 }, death: { n: 5, dur: 0.9 } } });

  // ------------------------------------------------------------------ Bog Spitter: ranged anti-air, anti-armour (acid)
  // a squat bog toad of mottled olive hide, warty and wide-mouthed, an acid bladder glowing green on its back, the
  // owner's colour painted on in chevrons. Waddles in hops. Attack (acid, 1.15 s): f 0 the mouth gapes and a glob
  // of acid leaves it in a spray of drops (the shot leaves from the mouth); the throat then swells and the bladder
  // glows as the next one is worked up (the held frame). Death: rolls belly-up, the bladder bursting.
  function spitter(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, hide = "#5e5a38", hideD = "#3a3a22", aim = q.aim, f = q.fire, dead = q.dead >= 0;
    if (dead) beastDie(p, q.dead, 1, 8);
    // a hop a cycle (SPIT_HOP): its feet down for the first `duty` of it while the body goes forward over them, then
    // a leap with the hind legs kicked out behind and tucked again for the landing (stride 2 A / duty x sc)
    let off = 0, air = 0, kick = 0, crouch = 0, k = 0;
    if (mv) {
      const u = q.ph, d = SPIT_HOP.duty, A = SPIT_HOP.A;
      if (u < d) { off = A * (1 - 2 * u / d); crouch = Math.sin(Math.PI * u / d) * 0.9; }
      else { k = (u - d) / (1 - d); off = -A + 2 * A * (k * k * (3 - 2 * k)); air = Math.sin(Math.PI * k); kick = Math.sin(Math.PI * Math.min(1, k * 1.7)); }
    }
    const hop = air * 4.2 - crouch, gape = aim ? (f < 0.2 ? 1 - f / 0.2 * 0.4 : 0.6 * (1 - ramp(f, 0.2, 0.4))) : 0, swell = aim ? ramp(f, 0.45, 1) : 0;
    const heave = aim ? (f < 0.15 ? 1 : 1 - ramp(f, 0.15, 0.4)) : 0;
    // legs: big folded hind legs, short forelegs
    for (const sd of [-1, 1]) {
      const hx = off - kick * 3.2, hz = Math.max(0, hop) * 0.75;                  // the hind foot
      p.ell(-5 - kick * 1.6, sd * 6.0, 3.0 + hop * 0.9 + kick * 0.6, 4.6, 2.4, 3.0, hide, { mat: { name: "mottle", a: 0.5 } });   // the folded haunch
      p.ell(-2.4 + hx, sd * 7.2, 0.6 + hz, 3.6, 1.8, 0.8, hideD);                  // the long webbed foot
      for (const t of [-0.8, 0, 0.8]) p.cap(-0.2 + hx, sd * 7.2 + t, 0.5 + hz, 1.6 + hx, sd * (7.4 + t * 1.6), 0.3 + hz, 0.35, hideD, { r1: 0.2, ol: false });
      const fa = [5.4, sd * 4.2, 5 + hop], ff = [7.6 + off + air * 1.2, sd * 5.6, 0.6 + Math.max(0, hop) * 0.7];
      limb(p, fa, ff, 3.0, 2.8, [-1, sd, 0], 1.3, 0.9, hide, hideD);
      p.ell(ff[0] + 0.6, ff[1], ff[2] - 0.2, 1.4, 1.1, 0.5, hideD);
    }
    p.push(); p.tr(-heave * 1.5, 0, 6.8 + hop); p.ry(mv ? (air ? -Math.cos(Math.PI * k) * 0.16 : 0.05) : -0.08 + heave * 0.1);
    const sq = 1 + (mv ? (air * 0.05 - crouch * 0.06) : 0);
    p.ell(-1, 0, 0, 9 * sq, 8.6, 6.0 / sq, hide, { mat: { name: "mottle", a: 0.7 } });   // mottled bog-toad hide
    p.ell(1, 0, -2.6, 8, 7, 3.6, "#8a8458", { ol: false, db: -0.3 });                // the pale belly
    for (const [x, y, z, r] of [[-5, -4, 4.4, 1.2], [-2, 5, 4.6, 1.0], [-7, 3, 3.4, 0.9], [2, -5, 4.0, 1.0], [1, 3, 5.4, 0.8], [-8, -1, 3.6, 0.8], [-3.5, 0.5, 5.8, 0.7]]) p.ball(x, y, z, r, "#4a4628", { dp: [x, y, z + 2] });   // warts
    for (const [x0, x1] of [[-8.6, -7.2], [0.6, 2.0]]) p.band(-1, 0, 0, 9 * sq + 0.1, 8.7, 6.0 / sq + 0.1, 0, x0, x1, col, { dp: [(x0 + x1) / 2, 0, 6] });   // bands of war paint
    for (const sd of [-1, 1]) p.poly([[-6, sd * 6.4, 3.4], [-2, sd * 8.2, 0.6], [2, sd * 8.0, 1.0], [-2, sd * 6.6, 3.0]], col, { ol: false, back: sh(col, -0.4), dp: [-2, sd * 10, 2] });   // a chevron on each flank
    // the acid bladder
    const sac = 0.85 + 0.15 * Math.sin(q.t * 3) + swell * 0.35 - heave * 0.3;
    p.ell(-3.4, 0, 5.4, 3.6 * sac, 4.0 * sac, 2.6 * sac, "#a8c848", { spec: true, ol: "#5a6e1e", dp: [-3, 0, 9] });
    p.ell(-3.4, 0, 6.4, 2.2 * sac, 2.6 * sac, 1.4 * sac, "#d8f080", { emit: true, ol: false, dp: [-3, 0, 10] });
    p.glow(-3.4, 0, 6.6, 6 + swell * 4, "#b0f060", 0.3 + swell * 0.35, { db: 20 });
    p.light(-3.4, 0, 6.6, 16 + swell * 10, "#b0f060", 0.25 + swell * 0.3);
    // the head: wide flat skull, the throat swelling below, eyes on top
    p.push(); p.tr(6.6, 0, 1.4); p.ry(-0.25 * heave + 0.1 * swell);
    p.ell(0, 0, -1.6 + -swell * 0.6, 4.2 + swell * 0.9, 5.6 + swell * 1.0, 3.2 + swell * 1.2, "#7a7448", { mat: { name: "mottle", a: 0.4 }, db: -0.1 });   // the throat
    p.ell(0.4, 0, 1.0, 4.6, 6.4, 3.0, hide, { mat: { name: "mottle", a: 0.5 } });
    if (gape > 0.05) {
      p.ell(4.0, 0, -0.4, 1.4, 4.4 * (0.6 + gape * 0.4), 0.3 + gape * 2.4, "#2a3410", { db: 0.5 });   // the open maw
      p.ell(4.2, 0, -0.6, 1.0, 3.0, 0.2 + gape * 1.4, "#9ad040", { emit: 0.6, ol: false, db: 0.6 });
    } else p.seg(4.4, -4.6, 0.2, 4.6, 4.6, 0.2, "#24221a", 0.35, { db: 0.5 });
    for (const sd of [-1, 1]) { p.ball(0.4, sd * 3.6, 3.6, 1.35, "#6a6440"); p.ell(1.2, sd * 3.8, 4.0, 0.7, 0.75, 0.75, "#d8c040", { spec: true, ol: "#1a1608", dp: [3, sd * 4, 5] }); p.ell(1.6, sd * 3.8, 4.1, 0.2, 0.5, 0.5, "#1a1608", { ol: false, dp: [4, sd * 4, 5] }); }
    p.mark("muzzle", 5.4, 0, -0.2);
    p.pop();
    p.pop();
    if (aim && f < 0.22) {                                                          // the glob leaves in a spray of drops
      const k = f / 0.22, m = [12.2 + k * 10, 0, 8.6 + k * 2.4];
      p.ball(...m, 1.8 - k * 0.6, "#b8e050", { emit: 0.6, ol: "#4a6a10" });
      p.glow(...m, 5, "#c0f060", 0.6 * (1 - k), { db: 30 });
      for (let i = 0; i < 5; i++) p.ball(12 + k * (5 + i * 2.6), (i - 2) * 1.8 * k, 8.2 - i * 0.5 * k, 0.45, "#c8f070", { ol: false, emit: 0.5, db: 30 });
    }
    if (swell > 0.4) p.ball(10.6, 0.6, 6.4 - swell * 3, 0.35, "#c8f070", { ol: false, emit: 0.5 });   // a drip from the lip
    if (dead && !p.shadow) { const k = q.dead; for (let i = 0; i < 8; i++) { const a = i * 0.8; p.glow(-3 + Math.cos(a) * k * 9, Math.sin(a) * k * 9, 4 + Math.sin(k * Math.PI) * 6, 2.2, "#b8f060", 0.7 * (1 - k), { db: 6e6 }); } }
  }
  OB.unit("spitter", { draw: spitter, sc: 1.15, top: 16, hit: 9, stride: OB.runStride(SPIT_HOP.A, SPIT_HOP.duty, 1.15), weapons: { acid: "muzzle" },
    poses: { idle: { n: 4, dur: 2.0, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 0.95 }, death: { n: 5, dur: 0.9 } } });

  // ------------------------------------------------------------------ Mossback Behemoth: capital beast (stomp)
  // a huge tortoise-like beast under a domed shell of hexagonal scutes grown over with moss, a horned head daubed with
  // the owner's war paint, pillar legs and a lashed wooden howdah draped in the owner's cloth on its crown, carrying
  // its Briar Archers (as many as ride: variant 0..2, nocked and loosing in turn). Plods with a rolling sway.
  // Attack (stomp, 1.8 s, splash): the forequarters rise (the held frame) and slam down at f 0 in a ring of dust
  // and flung clods; the Stomp ability ("stomp") is the same blow, higher and harder. Death: sinks onto its belly and
  // rolls a little, the moss going grey.
  function behemoth(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0;
    const big = s.pose === "stomp", fs = big ? s.f : f;
    const rear = aim || big ? (fs < 0.1 ? 0 : big ? 1 - ramp(fs, 0.1, 0.25) + 0 : ramp(fs, 0.35, 1)) * (big ? 1.3 : 1) : 0;
    const slam = aim || big ? (fs < 0.18 ? 1 - fs / 0.18 : 0) : 0;
    const riders = +(s.v || "0").charAt(0) || 0, rshot = (s.v || "").includes("s");
    const sway = mv ? Math.sin(th) * 0.04 : 0, skin = "#5a5242", skinD = "#3a3428";
    p.push();
    if (dead) { const k = ramp(q.dead, 0, 0.7); p.tr(0, 0, -6 * k); p.rx(0.25 * k); }
    p.tr(0, 0, 0); p.rx(sway);
    // pillar legs, a slow four-beat plod; the forelegs lift with the rear
    for (const [x, y, ph] of [[13, -15, 0], [13, 15, 0.5], [-13, -15, 0.75], [-13, 15, 0.25]]) {
      const fr = x > 0, [gx, gz] = lope(q, ph, BEH_RUN.A, 3.4, BEH_RUN.duty), lift = fr ? rear * 9 : 0;     // (stride: the def)
      const top = [x - (fr ? rear * 2 : 0), y, 15 + (fr ? rear * 8 : rear * 1)], foot = [x + gx + (fr ? rear * 2 : 0), y * 1.04, gz + 1.6 + lift - (dead ? 3 * ramp(q.dead, 0, 0.6) : 0)];
      limb(p, top, foot, 8.4, 7.2, fr ? [1, 0, 0] : [-1, 0, 0], 5.2, 4.2, skin, skinD, { mat: { name: "mottle", a: 0.4 } });
      p.vcyl(foot[0], foot[1], foot[2] - 1.6, foot[2] + 0.6, 4.6, skinD, { top: skin, dp: [foot[0], foot[1], foot[2]] });
      for (const t of [-1, 0, 1]) p.ell(foot[0] + 4.2, foot[1] + t * 2.6, foot[2] - 0.8, 1.2, 1.0, 0.9, "#cfc6ae", { ol: false, dp: [foot[0] + 6, foot[1], foot[2]] });   // toenails
    }
    p.push(); p.tr(-rear * 1.5, 0, 22 + rear * 5.5 - (mv ? Math.abs(Math.sin(th * 2)) * 0.6 : 0)); p.ry(-rear * 0.26 + (dead ? 0.1 : 0));
    // the tail
    p.cap(-20, 0, -3, -26, 0, -8, 2.4, skin, { r1: 1.0 });
    // the underside and the domed shell with its scutes and moss
    p.ell(0, 0, -4, 21, 17, 6, skinD, { ol: false, db: -1 });
    p.ell(0, 0, 0, 24, 21, 12.5, "#5a5844", { mat: { name: "fieldstone", a: 0.35 } });
    p.band(0, 0, 0, 24.2, 21.2, 12.6, 2, -2.4, -0.8, "#4a4834");                 // the shell's rim
    const scutes = [[0, 0], [-10, -8], [10, -8], [-10, 8], [10, 8], [-17, 0], [17, 0], [0, -14], [0, 14], [-17, -12], [17, -12], [-17, 12], [17, 12]];
    for (const [x, y] of scutes) {
      const rr = Math.hypot(x / 24, y / 21), z = 12.5 * Math.sqrt(Math.max(0, 1 - rr * rr)), n = [x / 24 / 24, y / 21 / 21, z / 12.5 / 12.5];
      if (z < 2) continue;
      const nn = norm(n), u = norm([-nn[2], 0, nn[0]]), v = [nn[1] * u[2] - nn[2] * u[1], nn[2] * u[0] - nn[0] * u[2], nn[0] * u[1] - nn[1] * u[0]];
      const c = add3([x, y, z], nn, 0.25), pts = [];
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; pts.push(add3(add3(c, u, Math.cos(a) * 5.2), v, Math.sin(a) * 5.2)); }
      p.poly(pts, "#6a6650", { ol: "#2a2818", mat: { name: "fieldstone", a: 0.4 }, dp: add3(c, nn, 2) });
    }
    const moss = dead ? "#6a6a58" : "#4e6236";
    for (const [x, y, r] of [[-12, -10, 5], [12, 10, 4], [-14, 9, 3.6], [6, -14, 3], [-19, -3, 3]]) { const rr = Math.hypot(x / 24, y / 21), z = 12.5 * Math.sqrt(Math.max(0, 1 - rr * rr)); p.ell(x, y, z + 0.6, r, r, 1.4, moss, { mat: { name: "moss", a: 0.8 }, ol: false, dp: [x, y, z + 3] }); }
    for (const [x, y] of [[-21, -6], [-16, 15], [20, -8]]) p.cap(x, y, 2, x - 1, y, -3.5, 0.8, "#6a8a3a", { r1: 0.3, ol: false });   // moss hanging off the rim
    // the howdah: the owner's cloth over the crown, a lashed platform, its riders
    drape(p, [[-9, -9, 12.6], [9, -9, 12.6]], [[-11, -15.5, 6], [10, -15.5, 6]], col, { back: sh(col, -0.4), db: 0.5 });
    drape(p, [[9, 9, 12.6], [-9, 9, 12.6]], [[10, 15.5, 6], [-11, 15.5, 6]], col, { back: sh(col, -0.4), db: 0.5 });
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) p.ball(-9 + i * 3.8, sd * 15.6, 5.6, 0.7, "#d8c890", { ol: false, dp: [-9 + i * 3.8, sd * 18, 6] });   // tassels
    p.box(0, 0, 13.3, 6, 6.5, 0.9, "#6a4a2a", { mat: { name: "planks", a: 0.8 } });
    for (const [x, y] of [[-5.4, -5.8], [5.4, -5.8], [-5.4, 5.8], [5.4, 5.8]]) p.vcyl(x, y, 14.2, 18.6, 0.5, "#5a3e22");   // corner posts and rails
    for (const sd of [-1, 1]) p.cap(-5.4, sd * 5.8, 17.6, 5.4, sd * 5.8, 17.6, 0.4, "#5a3e22");
    p.cap(5.4, -5.8, 17.6, 5.4, 5.8, 17.6, 0.4, "#5a3e22");
    p.vcyl(-5.4, 0, 14.2, 26, 0.4, "#5a3e22");                                       // a pennant pole
    p.poly([[-5.4, 0, 25.6], [-11, 0.4 + (mv ? Math.sin(th * 2) : 0), 24.2], [-5.4, 0, 22.4]], col, { back: sh(col, -0.35) });
    for (let i = 0; i < riders; i++) {
      const y = i ? 2.8 : -2.8, sw2 = mv ? Math.sin(th + i) * 0.4 : 0, loosed = rshot && i === 0;
      p.push(); p.tr(1 + sw2, y, 14.2); p.sc(0.8);
      p.ell(0, 0, 4, 2.4, 2.8, 4.2, LEATHER, { mat: { name: "grain", a: 0.3 } });
      p.band(0, 0, 4, 2.5, 2.9, 4.3, 2, 2.2, 4.0, sh(col, -0.1));
      feyHead(p, 0.3, 10.2, {});
      p.ell(-0.6, 0, 10.6, 2.7, 2.8, 2.7, sh(col, -0.1), { clip: [0, -4, 1.4] });
      const bc = [6.2, -1, 7.5], bu = norm([0.08, -0.16, 1]), F2 = [1, 0, -0.08];
      const bp2 = []; for (let k = 0; k <= 4; k++) { const u = k / 2 - 1; bp2.push(add3(add3(bc, bu, u * 8.2), F2, -(loosed ? 1.2 : 2.6) * u * u)); }
      p.chain(bp2, 0.55, 0.55, "#5a3a1c");
      const nk = loosed ? [4, 0, 7.6] : [0.8, 0.2, 8.6];
      p.seg(...bp2[0], ...nk, "#ece6d2", 0.25); p.seg(...nk, ...bp2[4], "#ece6d2", 0.25);
      if (!loosed) p.cap(...nk, ...add3(nk, F2, 8.4), 0.25, "#7a5a34", { flat: true, ol: false });
      else { streak(p, [[8, -1, 7.4], [14, -1, 7], [20, -1, 6.6]], "240,232,205", 1.0, 0.8, { db: 30 }); }
      limb(p, [0.3, -2.6, 7.4], bc, 3.6, 3.6, [-0.4, -1, -0.5], 0.9, 0.8, LEATHER);
      limb(p, [0.3, 2.6, 7.4], nk, 3.6, 3.6, [-1, 1, -0.4], 0.9, 0.8, LEATHER);
      p.pop();
    }
    p.pop();
    // the head on its thick neck: horns sweeping forward, war paint, little dark eyes; it lifts with the rear
    p.push(); p.tr(22 - rear * 1, 0, 18 + rear * 7 - slam * 1.5 + (mv ? Math.sin(th * 2) * 0.8 : 0)); p.ry(-rear * 0.35 + slam * 0.2 + (dead ? 0.5 * ramp(q.dead, 0.2, 0.9) : 0));
    p.cap(-6, 0, 1.6, 2, 0, 0, 6.2, skin, { r1: 5.4, mat: { name: "mottle", a: 0.4 } });   // the neck, folds of hide
    for (const x of [-4, -1.5]) p.band(x, 0, 1, 1, 6.4, 6.4, 0, -0.4, 0.4, skinD, { ol: false });
    p.ell(4, 0, 0, 8, 7, 6.2, skin, { mat: { name: "mottle", a: 0.4 } });
    p.ell(9.6, 0, -1.6, 3.6, 5.2, 3.8, "#6a6250", { db: 0.1 });                       // the beaked snout
    p.ell(12.8, 0, -2.4, 1.0, 2.0, 1.4, "#2a2418", { db: 0.2 });
    for (const sd of [-1, 1]) {
      p.chain([[3, sd * 5, 2.5], [5, sd * 11, 4], [10, sd * 13, 5.5], [14, sd * 11.5, 7.6]], 1.6, 0.35, "#d8ceb4", { mat: { name: "bonegrain", a: 0.6 } });   // sweeping horns
      p.cap(6.4, sd * 4.6, 1.8, 10.8, sd * 3.6, 0.6, 0.75, col, { flat: true, ol: false, dp: [9, sd * 7, 2] });   // war paint
      p.cap(6.0, sd * 5.4, -1.2, 9.6, sd * 4.6, -2.2, 0.6, col, { flat: true, ol: false, dp: [9, sd * 7, -1] });
      p.ell(8.4, sd * 4.4, 1.4, 0.6, 0.55, 0.6, "#1a1208", { spec: true, ol: false, dp: [11, sd * 6, 2] });
    }
    p.mark("muzzle", 13, 0, -2);
    p.pop();
    p.pop();
    if (slam > 0) {                                                                  // the shockwave and flung clods where the forefeet came down
      const k = 1 - slam, R0 = (big ? 10 : 6) + k * (big ? 30 : 20), cx = 16;
      if (!p.shadow) p.at(cx, 0, 0.5, (ctx) => { ctx.strokeStyle = `rgba(225,205,160,${0.8 * slam})`; ctx.lineWidth = 3 * slam + 0.8; ctx.beginPath(); ctx.ellipse(0, 0, R0, R0 * OB.S, 0, 0, TAU); ctx.stroke(); }, { db: -5 });
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; p.ball(cx + Math.cos(a) * R0 * 0.8, Math.sin(a) * R0 * 0.8, 2 + Math.sin(k * Math.PI) * 6 * (1 + (i % 3) * 0.4), 0.9 + (i % 3) * 0.4, "#6e583c", { ol: false }); }
      p.puffs(cx, 0, 1, k, 4, { rise: 5, size: 2.2, drift: 0, rate: 1 });
    }
  }
  OB.unit("behemoth", { draw: behemoth, sc: 1.0, top: 44, hit: 24, stride: OB.runStride(BEH_RUN.A, BEH_RUN.duty, 1.0), w: 92, box: { up: 5 }, casts: { stomp: "stomp" }, castPose: "idle",
    variant: (e) => { const n = Math.min(2, (e.fl >> 9) & 15), now = performance.now(); return n + (n && e.riderT && now - e.riderT < 220 ? "s" : ""); },
    poses: { idle: { n: 4, dur: 3.2, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 1.4 }, stomp: { n: 6, dur: 0.9 }, death: { n: 6, dur: 1.4 } } });

  // ------------------------------------------------------------------ Thornweaver: crowd control (thorn; Roots, Blight)
  // an old weaver of the deep wood: a great spider of bark and moss on eight jointed legs (moss on some knees, a
  // thread of the owner's colour round others), a cluster of pale-green eyes, the owner's hourglass sigil glowing on
  // its abdomen among fey lights, silk trailing from its spinnerets and a web spread between its raised forelegs.
  // Attack (thorn, 1.5 s, range 6): the web brightens as it gathers and flares at f 0 as thorns are flung from it;
  // Roots: it rears and the web blazes green; Blight: a sickly violet-brown glow and drifting spores. Death: its
  // legs curl in and it fades into light.
  function thornweaver(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0;
    const cast = s.pose === "roots" || s.pose === "blight" ? s.pose : null, cf = cast ? s.f : 0;
    const gather = aim ? (f < 0.12 ? 1 : ramp(f, 0.3, 1)) : cast ? bump(cf, 0, 1.05) : 0, flare = aim ? (f < 0.15 ? 1 - f / 0.15 : 0) : 0;
    const rearUp = cast ? bump(cf, 0, 1.1) : aim ? gather * 0.4 : 0, curl = dead ? ramp(q.dead, 0, 0.6) : 0;
    const glowC = cast === "blight" ? "#c890ff" : "#c8ff96";
    p.push();
    if (dead) p.tr(0, 0, -4 * curl);
    // eight jointed legs, alternating sets of four
    const LEGS = [[4, 12, 15, 1.4], [1.5, 7, 19, 0.2], [-1, -4, 19, -0.6], [-3, -14, 15, -1.6]];
    for (const sd of [-1, 1]) LEGS.forEach(([ax, fx, fy, kz], i) => {
      const ph = (i + (sd > 0 ? 1 : 0)) % 2 * 0.5, [gx, gz] = lope(q, ph, TW_RUN.A, 3.4, TW_RUN.duty);     // (stride: the def)
      const hip = [ax, sd * 3, 8 + rearUp * 2], foot = [fx * (1 - curl * 0.6) + gx, sd * fy * (1 - curl * 0.65), gz + curl * 3];
      if (i === 0 && !dead) { foot[0] += rearUp * 4 + gather * 1.5; foot[1] = sd * (7 + gather * 3 + rearUp * 2); foot[2] = 10 + rearUp * 8 + gather * 3; }
      const knee = lerp3(hip, foot, 0.45); knee[2] = Math.max(hip[2], foot[2]) + 6 + kz;
      p.chain([hip, knee], 1.3, 1.0, "#4a3826", { mat: { name: "bark", a: 0.5 } });
      p.chain([knee, foot], 1.0, 0.45, "#3e2e1e");
      p.ball(...knee, 1.25, "#2e2216");
      if (i % 2 === 0) p.ell(knee[0], knee[1], knee[2] + 0.6, 1.0, 1.0, 0.6, "#5c7a3a", { ol: false, mat: { name: "moss", a: 0.6 } });
      else p.band(...lerp3(knee, foot, 0.12), 1.05, 1.05, 1.05, 2, -0.35, 0.35, col, { ol: false });
      if (i > 0 || dead) p.cap(...foot, foot[0] + (fx > 0 ? 1.2 : -1.2), foot[1] + sd * 0.6, foot[2] - 0.6, 0.35, "#1a120a", { r1: 0.1, ol: false });
    });
    p.push(); p.tr(0, 0, 9 + rearUp * 2 + (mv ? Math.abs(Math.sin(th * 2)) * 0.5 : 0)); p.ry(-rearUp * 0.22);
    // silk trailing from the spinnerets
    if (!p.shadow) for (let k = 0; k < 3; k++) { const ey = (k - 1) * 7 + Math.sin(q.t + k) * 2; streak(p, [[-17.5, 0, 0], [-22, ey * 0.4, -3], [-27, ey * 0.8, -7], [-30, ey, -9]].reverse(), "235,240,228", 0.5, 0.5, { db: -2 }); }
    // the abdomen: bark plates, moss, the owner's sigil and fey lights
    p.ell(-9.5, 0, 1.5, 9.5, 7.6, 6.6, "#4e3e2a", { mat: { name: "bark", a: 0.7 } });
    for (let k = 0; k < 4; k++) p.band(-4 - k * 3.4, 0, 1.5, 1.2, 7.4 - k * 0.6, 6.4 - k * 0.5, 0, -0.3, 0.3, "#2e2216", { ol: false });
    for (const [x, y, r] of [[-14, -4.6, 2.1], [-6.5, 5.2, 1.8], [-13, 4.8, 1.5], [-17, 0.8, 1.2]]) { const z = 1.5 + 6.6 * Math.sqrt(Math.max(0.05, 1 - ((x + 9.5) / 9.5) ** 2 - (y / 7.6) ** 2)); p.ell(x, y, z, r, r, 0.9, "#5c6e3a", { mat: { name: "moss", a: 0.7 }, ol: false, dp: [x, y, z + 2] }); }
    const sg = 0.6 + gather * 0.4;
    const hg = [[-3.5, 0], [-7, -2.4], [-9.5, -0.6], [-12, -2.4], [-15.5, 0], [-12, 2.4], [-9.5, 0.6], [-7, 2.4]].map(([x, y]) => [x, y * 1.2, 1.5 + 6.6 * Math.sqrt(Math.max(0.05, 1 - ((x + 9.5) / 9.5) ** 2 - (y * 1.2 / 7.6) ** 2)) + 0.3]);
    p.poly(hg, sh(col, 0.15), { ol: "#fff8e0", emit: 0.5 * sg, dp: [-9.5, 0, 10] });   // the hourglass sigil
    p.glow(-9.5, 0, 8.5, 7, col, 0.25 * sg, { db: 5 });
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) p.glow(-6 - k * 4, sd * (5 - Math.abs(k - 1) * 0.6), 6.4, 1.3, "#c8fa98", 0.5 + 0.4 * sg, { db: 5 });
    p.ball(-18.5, 0, 0, 1.3, "#2e2216");
    // the cephalothorax, fangs, the eye cluster
    p.ell(3, 0, 1.8, 5.8, 4.8, 4.0, "#5a4630", { mat: { name: "bark", a: 0.5 } });
    for (const sd of [-1, 1]) p.chain([[7.6, sd * 1.4, 0.6], [9.6, sd * 1.8, -1.0], [9.8, sd * 0.6, -2.4]], 0.6, 0.2, "#1e140a");
    for (const [x, y, z, r] of [[7.3, -1.2, 3.2, 0.9], [7.3, 1.2, 3.2, 0.9], [6.1, -2.7, 3.8, 0.65], [6.1, 2.7, 3.8, 0.65], [5.2, -1.3, 4.6, 0.55], [5.2, 1.3, 4.6, 0.55], [4.4, -2.6, 4.6, 0.4], [4.4, 2.6, 4.6, 0.4]]) p.ball(x, y, z, r, glowC, { emit: true, ol: "#0e140a", dp: [x + 2, y, z + 2] });
    p.glow(6.6, 0, 3.8, 4 + gather * 2, glowC, 0.25 + gather * 0.3, { db: 5 });
    p.light(6.6, 0, 3.8, 16 + gather * 24, glowC, 0.2 + gather * 0.45);
    p.pop();
    // the web between the forelegs' tips: its strands brighten as power gathers, flare as the thorns fly
    if (!dead) {
      const tips = [-1, 1].map((sd) => [4 + 12 + rearUp * 4 + gather * 1.5, sd * (7 + gather * 3 + rearUp * 2), 10 + rearUp * 8 + gather * 3 + 9 + rearUp * 2 - 9]);
      const c0 = lerp3(tips[0], tips[1], 0.5); c0[0] += 1; c0[2] -= 1.5;
      const wa = Math.min(1, 0.35 + gather * 0.5 + flare * 0.5), wc = cast === "blight" ? "215,180,255" : "225,255,205";
      if (!p.shadow) {
        const rr = Math.hypot(tips[0][1], 0) * 0.95;
        for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; streak(p, [c0, add3(c0, [0, Math.cos(a) * rr, Math.sin(a) * rr * 0.8])], wc, 0.45, wa, { db: 8 }); }
        for (const r of [0.35, 0.7]) { const pts = []; for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU; pts.push(add3(c0, [0, Math.cos(a) * rr * r, Math.sin(a) * rr * r * 0.8])); } streak(p, pts, wc, 0.4, wa, { db: 8 }); }
      }
      p.glow(...c0, 4 + gather * 6 + flare * 8, glowC, 0.2 + gather * 0.4 + flare * 0.4, { db: 9 });
      p.mark("muzzle", ...c0);
      if (aim && f < 0.15) for (let i = 0; i < 4; i++) { const d = [1, (i - 1.5) * 0.18, 0.1 - i * 0.05], k = f / 0.15; const a = add3(c0, d, 2 + k * 8 + i), b = add3(a, d, 3); p.cap(...a, ...b, 0.4, "#c8b88a", { r1: 0.05, ol: false, db: 9 }); streak(p, [add3(a, d, -4), a], "235,255,215", 0.8, 0.7, { db: 9 }); }
      if (cast && !p.shadow) for (let i = 0; i < 8; i++) { const a = i * 0.8 + cf * 5, z = 2 + ((cf * 16 + i * 2.1) % 16); p.glow(Math.cos(a) * (8 + i), Math.sin(a) * (8 + i), z, 1.8, cast === "blight" ? (i % 2 ? "#a070c0" : "#8a7a40") : "#a8ff80", 0.75 * bump(cf, 0, 1), { db: 10 }); }
    }
    p.pop();
    if (dead) motes(p, q.dead, col, 18, 14, 21, "#c8ff96");
  }
  OB.unit("thornweaver", { draw: thornweaver, box: { up: 11 }, sc: 1.1, top: 26, hit: 10, stride: OB.runStride(TW_RUN.A, TW_RUN.duty, 1.1), casts: { roots: "roots", blight: "blight" },
    poses: { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 1.2 }, roots: { n: 5, dur: 0.8 }, blight: { n: 5, dur: 0.8 }, death: { n: 6, dur: 1.2 } } });

  // ------------------------------------------------------------------ aircraft: shared pieces
  // a wing on side sd (+1 right, -1 left) from root: n strips between a leading edge swept out along the span
  // (raised by flap radians, swept back by o.sweep per unit of span) and a trailing edge o.chord(u) behind it; each
  // strip lit by its own normal. o.band [u0, u1, col]: a band of colour across the wing; o.bars: dark feather bars
  // along the chord at those u; returns { L, Tr } (leading and trailing edge points) for extras
  function wing(p, o) {
    const n = o.n || 6, sd = o.sd, L = [], Tr = [], ca = Math.cos(o.flap), sa = Math.sin(o.flap);
    for (let i = 0; i <= n; i++) {
      const u = i / n, r = o.span * u, lift = (o.droop || 0) * u * u;
      const le = [o.root[0] + (o.lead ? o.lead(u) : 0) - (o.sweep || 0) * u * o.span, o.root[1] + sd * r * ca, o.root[2] + r * sa - lift];
      L.push(le); Tr.push([le[0] - o.chord(u), le[1] + sd * (o.twist || 0) * u, le[2] - (o.cz || 0) * u]);
    }
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, inBand = o.band && u >= o.band[0] && u <= o.band[1];
      const q = [L[i], L[i + 1], Tr[i + 1], Tr[i]], c = lerp3(lerp3(q[0], q[1], 0.5), lerp3(q[2], q[3], 0.5), 0.5);
      p.poly(q, inBand ? o.band[2] : o.col, { ol: false, back: o.back || sh(o.col, -0.3), dp: add3(c, o.dp || [0, 0, 0]), mat: o.mat, frame: o.mat ? [q[0], [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], null] : null, db: o.db });
      if (o.under && inBand) { const m = 0.5; void m; }
    }
    const edge = o.edge || sh(o.col, -0.55);
    for (let i = 0; i < n; i++) { p.seg(...L[i], ...L[i + 1], o.lc || edge, o.lw || 0.5, { dp: add3(L[i], o.dp || [0, 0, 0]), db: (o.db || 0) + 0.05 }); p.seg(...Tr[i], ...Tr[i + 1], edge, 0.35, { dp: add3(Tr[i], o.dp || [0, 0, 0]), db: (o.db || 0) + 0.05 }); }
    if (o.bars) for (const u of o.bars) { const i = Math.min(n - 1, Math.floor(u * n)), k = u * n - i, a = lerp3(L[i], L[i + 1], k), b = lerp3(Tr[i], Tr[i + 1], k); p.seg(...lerp3(a, b, 0.2), ...b, o.barc || "rgba(30,24,20,.5)", 0.45, { dp: add3(lerp3(a, b, 0.5), o.dp || [0, 0, 0]), db: (o.db || 0) + 0.04 }); }
    return { L, Tr };
  }
  // an aircraft's death: it drops away from where it flew, tumbling (h: how far it falls, real px)
  function drop(p, f, h, roll) { p.tr(0, 0, -h * f * f); p.rx((roll || 1) * f * 1.6); p.ry(f * 0.6); }

  // ------------------------------------------------------------------ Glimmerwing: air siege (glimmer)
  // a great siege moth on broad slow-beating wings: dusky violet with bands of the owner's colour, glowing eye-spots
  // and pale fringes, a furred body ringed in cream, feathered antennae and a sac of witchfire glowing green held in
  // its forelegs. Attack (glimmer, 3.2 s, lobbed): it rears and the sac flares at f 0 as the shot leaves it, then
  // slowly refills (brightening to the held frame). Death: spirals down, dissolving into motes of light.
  function glimmerwing(p, s) {
    const q = pose(s), col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0;
    const beat = Math.sin(s.f * TAU * (q.fly || s.pose === "idle" ? 1 : 0) + (aim ? f * TAU : 0) + (dead ? q.dead * 10 : 0));
    const fill = aim ? (f < 0.1 ? 0.1 : ramp(f, 0.2, 1)) : 1, burst = aim ? (f < 0.18 ? 1 - f / 0.18 : 0) : 0;
    p.push();
    if (dead) { drop(p, q.dead, 50, 1.2); p.rz(q.dead * 3); }
    p.tr(0, 0, beat * 1.2); p.ry(aim ? -0.15 * (1 - fill) - 0.05 : -0.05);
    const W = "#5a4a6a", Wl = "#8a7a9a";
    for (const sd of [-1, 1]) {
      const flap = 0.15 + beat * 0.42;
      // forewing and hindwing
      const fw = wing(p, { root: [2, sd * 2, 1], sd, span: 24, flap, sweep: 0.12, chord: (u) => 10 + Math.sin(u * Math.PI) * 6 - u * 7, col: W, back: "#3a2e48", band: [0.42, 0.7, col], n: 7, bars: [0.2, 0.35, 0.8, 0.92], mat: { name: "fibre", a: 0.3 }, droop: 2 });
      const hw = wing(p, { root: [-4, sd * 2, 0.5], sd, span: 17, flap: flap * 0.8 - 0.05, sweep: 0.45, chord: (u) => 9 + Math.sin(u * Math.PI) * 4 - u * 4, col: Wl, back: "#4a3e58", band: [0.55, 0.8, sh(col, -0.15)], n: 5, db: -0.5 });
      // the eye-spots: glowing rings on the forewing and a smaller one on the hindwing
      for (const [w, u, k, r] of [[fw, 0.6, 0.45, 2.8], [hw, 0.62, 0.5, 2.0]]) {
        const n = w.L.length - 1, i = Math.min(n - 1, Math.floor(u * n)), t = u * n - i, c = lerp3(lerp3(w.L[i], w.L[i + 1], t), lerp3(w.Tr[i], w.Tr[i + 1], t), k);
        p.ball(...c, r * 0.75, "#f0e6c0", { flat: true, ol: false, dp: add3(c, [0, 0, 2]), db: 0.2 });
        p.ball(...c, r * 0.42, "#6af0c8", { emit: true, ol: false, dp: add3(c, [0, 0, 2.5]), db: 0.3 });
        p.glow(...c, r * 1.8, "#8affd8", 0.35, { db: 2 });
        if (r > 2.5 && !dead) p.light(...c, 18, "#8affd8", 0.35);                                    // the orbs light the night
      }
      for (let i = 1; i < fw.Tr.length; i += 2) p.ball(...fw.Tr[i], 0.55, "#e8e0c8", { ol: false, dp: fw.Tr[i], db: 0.1 });   // pale fringe
    }
    // the furred body: thorax and ringed abdomen
    p.ell(1.8, 0, 0.4, 4.6, 3.4, 3.4, "#6a5a70", { mat: { name: "fibre", a: 0.6 } });
    p.ell(-6, 0, -0.6, 7.2, 2.8, 2.8, "#5a4a5e", { mat: { name: "fibre", a: 0.5 } });
    for (const x of [-3.5, -6.5, -9.5]) p.band(-6, 0, -0.6, 7.25, 2.85, 2.85, 0, x - 0.5, x + 0.5, "#d8ccb0", { ol: false });
    p.ell(1, 0, 3.2, 3.2, 3.0, 1.2, "#e8dcc0", { mat: { name: "fibre", a: 0.6 }, ol: false });   // a cream ruff
    // head, eyes, feathered antennae
    p.ell(5.8, 0, 0.8, 2.4, 2.6, 2.2, "#4a3e52");
    for (const sd of [-1, 1]) {
      p.ell(6.8, sd * 1.7, 1.0, 1.1, 1.0, 1.1, "#1a2a3a", { spec: true, dp: [9, sd * 2, 1] });
      const a0 = [6.6, sd * 1.0, 2.6], a1 = [10.5, sd * 4.0, 7.0], a2 = [13.5, sd * 6.5, 7.6];
      p.chain([a0, a1, a2], 0.3, 0.2, "#c8b890");
      for (let k = 1; k <= 5; k++) { const c = lerp3(a0, a2, k / 6); p.seg(...c, c[0] - 0.8, c[1] + sd * 1.0, c[2] + 0.8, "#c8b890", 0.25); p.seg(...c, c[0] - 0.8, c[1] - sd * 0.6, c[2] + 1.0, "#c8b890", 0.25); }
    }
    // the witchfire sac held in the forelegs below the head
    const sc = [7.4, 0, -4.2], sr = 1.2 + 1.7 * fill;
    for (const sd of [-1, 1]) p.chain([[4.6, sd * 1.6, -1], [6.4, sd * 3.0, -3.2], [sc[0], sd * (sr * 0.7), sc[2] + 0.6]], 0.45, 0.3, "#3a2e40");
    p.ball(...sc, sr, "#9aff6a", { emit: true, ol: "#3a6a1a" });
    p.ball(sc[0] - sr * 0.3, -sr * 0.3, sc[2] + sr * 0.35, sr * 0.35, "#f0ffd8", { emit: true, ol: false, db: 0.1 });
    p.glow(...sc, 5 + fill * 4 + burst * 12, "#a8ff70", 0.35 + 0.25 * fill + 0.4 * burst, { db: 5 });
    if (!dead) p.light(...sc, 26 + fill * 12 + burst * 30, "#a8ff70", 0.4 + 0.25 * fill + 0.35 * burst);
    p.mark("muzzle", sc[0] + 1, 0, sc[2]);
    if (burst > 0) p.flash(sc[0] + 1, 0, sc[2], 0.8, 0, -0.4, 3.5, burst);
    p.pop();
    if (dead) motes(p, q.dead, col, 26, 18, 31, "#c8b8ff");
  }
  OB.unit("glimmerwing", { draw: glimmerwing, sc: 1.05, top: 10, hit: 0, alt: 54, w: 54, box: { up: 12 }, weapons: { glimmer: "muzzle" },
    poses: { fly: { n: 6, dur: 0.97, loop: true }, idle: { n: 6, dur: 1.3, loop: true }, attack: { n: 6, dur: 1.2 }, death: { n: 6, dur: 1.2 } } });

  // ------------------------------------------------------------------ Stinger Swarm: air melee (sting)
  // a cloud of seven amber-and-black war hornets in a haze of the owner's colour, each ringed with a dyed band, wings
  // a flickering blur. They circle; on the move the cloud strings out behind its leaders; on a sting (0.5 s) half of
  // them dart forward and strike at f 0 (stingers flash) and swirl back. Death: the hornets scatter and drop.
  function swarm(p, s) {
    const q = pose(s), col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0, mv = q.fly;
    const t = s.f * TAU, dart = aim ? (f < 0.2 ? 1 : 1 - ramp(f, 0.2, 0.7)) : 0;
    if (!p.shadow) p.glow(0, 0, 0, 17 + (mv ? 3 : 0), col, dead ? 0.4 * (1 - q.dead) : 0.42, { db: -50 });   // the owner's haze
    for (let i = 0; i < 7; i++) {
      const a = t + i * 0.9, r = 4 + (i % 3) * 3.4, lead = i % 2 === 1;
      let x = Math.cos(a) * r * (mv ? 1.25 : 1) - (mv ? (i % 3) * 3 : 0) + (lead ? dart * 9 : dart * 2), y = Math.sin(a * 1.3 + i) * r * (1 - (lead ? dart * 0.5 : 0)), z = Math.sin(a * 2 + i * 1.7) * 2.6 + (i % 3) * 1.6;
      let yaw = mv || aim ? Math.atan2(Math.sin(a * 1.3 + i) * 0.4, 1) : a + Math.PI / 2;
      if (lead && dart > 0.5) yaw = 0;
      if (dead) { const R = rng(i * 7 + 3), k = q.dead; x += (R() - 0.5) * 18 * k; y += (R() - 0.5) * 18 * k; z -= 40 * k * k; yaw += k * 9 * (R() - 0.5); }
      p.push(); p.tr(x, y, z); p.rz(yaw); p.sc(1.3); if (lead && dart > 0) p.ry(0.4 * dart);
      if (dead) p.rx(q.dead * 3 * (i % 2 ? 1 : -1));
      p.ell(0.8, 0, 0, 1.3, 1.1, 1.0, "#4a3410", { ol: "#1e160a" });                 // thorax
      p.ell(2.4, 0, 0.1, 0.9, 1.0, 0.9, "#2a2010", { ol: "#1e160a" });               // head
      for (const sd of [-1, 1]) p.ball(2.9, sd * 0.55, 0.4, 0.32, "#d02810", { spec: true, ol: false });   // red eyes
      p.ell(-1.6, 0, -0.2, 2.2, 1.3, 1.2, "#d8982a", { spec: true, ol: "#1e160a" });   // abdomen, banded
      p.band(-1.6, 0, -0.2, 2.25, 1.35, 1.25, 0, -1.2, -0.6, "#1e160a", { ol: false });
      p.band(-1.6, 0, -0.2, 2.25, 1.35, 1.25, 0, -0.1, 0.5, col, { ol: false });
      p.band(-1.6, 0, -0.2, 2.25, 1.35, 1.25, 0, -2.6, -2.1, "#1e160a", { ol: false });
      p.cap(-3.6, 0, -0.4, -4.8, 0, -0.7, 0.25, "#1e160a", { r1: 0.04, ol: false });   // stinger
      if (lead && aim && f < 0.2) p.glow(-4.8, 0, -0.7, 1.5, "#fff0a0", 0.9, { db: 10 });
      if (!p.shadow) { const wy = Math.sin(s.f * 70 + i * 2) > 0 ? 2.6 : 1.6; p.at(0.4, 0, 1.3, (ctx) => { ctx.fillStyle = "rgba(225,230,240,.45)"; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(0, sd * wy * 0.75, 1.5, wy * 0.6, 0, 0, TAU); ctx.fill(); } }, { db: 0.5 }); }
      p.pop();
      if (lead && aim && f < 0.2) streak(p, [[x - 10, y, z], [x - 5, y, z], [x, y, z]], "255,235,170", 0.9, 0.7 * (1 - f / 0.2), { db: 10 });
    }
    p.mark("muzzle", 10, 0, 1);
  }
  OB.unit("swarm", { draw: swarm, sc: 1.1, top: 10, hit: 0, alt: 34, w: 40, box: { up: 3 },
    poses: { fly: { n: 8, dur: 1.2, loop: true }, idle: { n: 8, dur: 1.6, loop: true }, attack: { n: 4, dur: 0.45 }, death: { n: 5, dur: 0.9 } } });

  // ------------------------------------------------------------------ Roc: air superiority, diving raider (talon)
  // a giant eagle: broad brown wings with a war-band of the owner's colour and barred primaries, a tail with a dyed
  // band, a white head with a hooked golden beak and war-plumes, great yellow talons. Cruises on huge slow beats.
  // Diving (fl bit 18, variant "d"): wings swept back and half-folded, talons thrust forward, the body stretched into
  // the stoop with streaks peeling off it. Attack (talon, 2.0 s): wings flare and the talons rake forward at f 0.
  // Death: tumbles out of the sky.
  function roc(p, s) {
    const q = pose(s), col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0, dive = s.v === "d";
    const beat = dive ? 0 : Math.sin(s.f * TAU + (aim ? 0.6 : 0));
    const rake = aim ? (f < 0.15 ? 1 : 1 - ramp(f, 0.15, 0.6)) : dive ? 0.5 : 0, flare = aim ? bump(f, 0, 0.6) + (f < 0.1 ? 1 : 0) : 0;
    p.push();
    if (dead) drop(p, q.dead, 46, -1);
    p.tr(0, 0, beat * 2); p.ry(dive ? 0.35 : aim ? -0.25 * rake : 0.03);
    const B = "#6a4a2c", Bd = "#3e2a18";
    for (const sd of [-1, 1]) {
      const flap = dive ? -0.25 : flare ? 0.65 * Math.min(1, flare) : 0.05 + beat * 0.5;
      wing(p, { root: [2, sd * 3, 2], sd, span: dive ? 18 : 31, flap, sweep: dive ? 0.9 : 0.18, chord: (u) => 11 - u * 4 + Math.sin(u * Math.PI) * 2, col: B, back: Bd, band: [0.32, 0.5, col], n: 7, bars: [0.6, 0.7, 0.8, 0.9], barc: "rgba(24,14,6,.6)", mat: { name: "fibre", a: 0.4 }, droop: dive ? 0 : 3 + beat * 2, lead: (u) => Math.sin(u * Math.PI) * 2 });
      if (!dive) for (let k = 0; k < 4; k++) { const u = 0.8 + k * 0.06, r = (dive ? 18 : 31) * u, fl2 = 0.05 + beat * 0.5, x = 2 - 0.18 * u * 31 - 9 - k * 0.5; p.cap(x + 6, sd * r * Math.cos(fl2), 2 + r * Math.sin(fl2) - (3 + beat * 2) * u * u, x - 1, sd * (r + 2.4) * Math.cos(fl2), 2 + (r + 2) * Math.sin(fl2) - (3 + beat * 2) * u * u - 0.6, 0.9, Bd, { r1: 0.3, ol: false }); }   // fingered primaries
    }
    // tail fan with its dyed band
    const tf = [[-9, 0, 0.5], [-17, -5, -0.3], [-18.5, 0, -0.6], [-17, 5, -0.3]];
    p.poly(tf, B, { back: Bd, mat: { name: "fibre", a: 0.4 } });
    p.poly([lerp3(tf[0], tf[1], 0.55), lerp3(tf[0], tf[1], 0.75), lerp3(tf[0], tf[3], 0.75), lerp3(tf[0], tf[3], 0.55)], col, { ol: false, db: 0.1 });
    // body
    p.ell(-1, 0, 0.5, 9.5, 4.6, 4.2, B, { mat: { name: "fibre", a: 0.5 } });
    p.ell(1, 0, -1.6, 7, 3.6, 2.6, "#8a6a44", { ol: false, db: -0.2, mat: { name: "fibre", a: 0.4 } });
    // the talons: tucked when cruising, thrust forward on a dive or a rake
    for (const sd of [-1, 1]) {
      const hip = [0, sd * 2.4, -2.4], foot = rake > 0 ? [5 + rake * 8, sd * 3.2, -5 - rake * 2] : [-6, sd * 2.2, -3.5];
      limb(p, hip, foot, 4.2, 4.4, [rake > 0 ? -1 : 1, 0, -0.4], 1.6, 0.8, "#e8d8b0", "#d8b040");
      for (const a of [-0.7, 0, 0.7]) p.chain([foot, add3(foot, [Math.cos(a) * 2 * (rake > 0 ? 1 : -1), Math.sin(a) * 1.6, -0.8]), add3(foot, [Math.cos(a) * 2.8 * (rake > 0 ? 1 : -1), Math.sin(a) * 2.2, -2.0 + rake])], 0.45, 0.15, "#2a2010");
      if (aim && f < 0.2 && sd > 0) streak(p, [add3(foot, [-6, 0, 4]), add3(foot, [0, 0, 0]), add3(foot, [4, 0, -4])], "255,245,220", 1.6, 0.8, { db: 20 });
    }
    // white head, hooked golden beak, war-plumes in the owner's colour
    p.push(); p.tr(8.6, 0, 2.6); p.ry(dive ? 0.25 : aim ? 0.2 : 0);
    p.cap(-2.6, 0, -0.6, 0, 0, 0, 2.6, "#ece6d8", { r1: 2.2 });
    p.ell(0.6, 0, 0.4, 3.0, 2.6, 2.6, "#f4f0e6", { mat: { name: "fibre", a: 0.3 } });
    p.chain([[2.6, 0, 0.6], [4.6, 0, 0.0], [5.0, 0, -1.4]], 1.0, 0.25, "#e8b830", { spec: true });
    for (const sd of [-1, 1]) { p.ell(2.0, sd * 1.3, 1.1, 0.45, 0.35, 0.4, "#e8a020", { spec: true, ol: "#1a1208", dp: [4, sd * 2, 1] }); p.cap(-0.8, sd * 0.8, 2.4, -5.4, sd * 1.6, 4.6, 0.7, sd < 0 ? col : sh(col, -0.2), { r1: 0.2, ol: false }); }
    p.mark("muzzle", 6, 0, -2);
    p.pop();
    p.pop();
    if (dive && !p.shadow) for (let i = 0; i < 6; i++) { const y = (i - 2.5) * 6.5, k = ((s.f || 0) * 2 + i * 0.37) % 1, x0 = -12 - k * 14 - Math.abs(y) * 0.4; streak(p, [[x0 - 14, y, 2], [x0, y, 2]], "235,240,255", 0.7, 0.55 * (1 - k), { db: 30 }); }
  }
  OB.unit("roc", { draw: roc, sc: 1.1, top: 14, hit: 0, w: 74, box: { up: 12, dn: 4 }, variant: (e) => e.fl & (1 << 18) ? "d" : "", weapons: { talon: "muzzle" },
    poses: { fly: { n: 8, dur: 1.96, loop: true }, idle: { n: 8, dur: 1.96, loop: true }, attack: { n: 5, dur: 0.8 }, death: { n: 6, dur: 1.2 } } });

  // ------------------------------------------------------------------ Dusk Owl: transport and detector (no weapon; Veil)
  // a great dusk owl: broad rounded wings of mottled grey-violet barred with dark bands, a round tufted head with huge
  // amber lamp eyes (a detector), a harness in the owner's colour slinging two wicker baskets, the heads of its
  // passengers showing (variant: how many, up to 4). Slow silent beats broken by glides. Veil (fl bit 16, variant
  // "v"): a pale grey-blue ghost shedding wisps of mist (the game draws it see-through). Death: falls.
  function duskowl(p, s) {
    const q = pose(s), col = s.col, dead = q.dead >= 0, veil = (s.v || "").includes("v"), cargo = +(s.v || "0").charAt(0) || 0;
    const glide = 0.5 + 0.5 * Math.sin(s.f * TAU), beat = Math.sin(s.f * TAU * 2) * (0.3 + 0.7 * glide);
    const pl = veil ? "#a8b0c4" : "#6a5e62", pd = veil ? "#7a8098" : "#3a323c", pv = veil ? "#c0c8dc" : "#857880";
    p.push();
    if (dead) drop(p, q.dead, 46, 1);
    p.tr(0, 0, beat * 1.5);
    for (const sd of [-1, 1]) {
      const w = wing(p, { root: [3, sd * 4, 2.5], sd, span: 29 + beat * 3, flap: 0.05 + beat * 0.38, sweep: 0.12, chord: (u) => 13 - u * 4 + Math.sin(u * Math.PI) * 2, col: pl, back: pd, n: 7, bars: [0.55, 0.67, 0.79, 0.9], barc: "rgba(34,28,36,.6)", mat: { name: "fibre", a: 0.45 }, droop: 2, lead: (u) => Math.sin(u * Math.PI) * 3 });
      for (let i = 1; i < 5; i++) { const c = lerp3(w.L[i], w.Tr[i], 0.3); p.ball(...c, 0.9, pv, { ol: false, flat: true, dp: c, db: 0.1 }); }   // mottling
    }
    p.poly([[-9, -4, 0.6], [-18, -6, 0], [-19.5, 0, -0.2], [-18, 6, 0], [-9, 4, 0.6]], pd, { mat: { name: "fibre", a: 0.4 } });   // a short fanned tail
    p.ell(-1, 0, 0.5, 11, 6.8, 6, pl, { mat: { name: "fibre", a: 0.55 } });         // body
    p.ell(1, 0, -2.6, 8, 5, 3, pv, { ol: false, db: -0.2 });
    // the harness and baskets
    for (const x of [3, -7]) p.band(-1, 0, 0.5, 11.05, 6.85, 6.05, 0, x - 0.8, x + 0.8, col, { ol: false });
    p.cap(6.5, 0, 6.2, -9, 0, 5.4, 0.5, sh(col, -0.35), { flat: true, ol: false, dp: [0, 0, 8] });
    for (const sd of [-1, 1]) {
      p.vcyl(-2, sd * 6.6, -5.6, -0.6, 3.4, "#9a7a4a", { r1: 3.8, mat: { name: "wicker", a: 0.9 }, top: "#3a2812", dp: [-2, sd * 8, 0] });
      p.band(-2, sd * 6.6, -0.8, 3.85, 3.85, 0.3, 2, -0.3, 0.3, col, { ol: false, dp: [-2, sd * 9, 0] });
      const n = Math.min(2, Math.max(0, sd < 0 ? Math.ceil(cargo / 2) : Math.floor(cargo / 2)));
      for (let i = 0; i < n; i++) p.ball(-3.2 + i * 2.4, sd * 6.6, 0.6, 1.2, i % 2 ? "#c9aa84" : "#3a3028", { dp: [-2, sd * 9, 2] });
    }
    // the great round head: ear tufts, a pale facial disc, amber lamp eyes, a hooked beak
    p.push(); p.tr(9, 0, 3.5); p.rz(Math.sin(s.f * TAU) * 0.15);
    p.ell(0, 0, 0, 5, 5.6, 4.8, pl, { mat: { name: "fibre", a: 0.5 } });
    p.ell(3.0, 0, -0.2, 2.4, 4.8, 3.8, veil ? "#d8dce8" : "#c8b8b0", { db: 0.1 });
    for (const sd of [-1, 1]) {
      p.ell(4.6, sd * 2.0, 0.4, 0.9, 1.5, 1.5, veil ? "#e0f0ff" : "#f0a020", { emit: true, ol: "#1a1208", dp: [7, sd * 2, 0] });
      p.ell(5.2, sd * 2.0, 0.4, 0.3, 0.6, 0.6, "#140c06", { ol: false, dp: [8, sd * 2, 0] });
      p.glow(5, sd * 2, 0.4, 3, veil ? "#e0f0ff" : "#ffc060", 0.4, { db: 2 });
      if (sd > 0) p.light(5.5, 0, 0.4, 16, veil ? "#e0f0ff" : "#ffc060", 0.3);
      p.cap(-1, sd * 3, 3.2, -2.4, sd * 4.4, 6.6, 0.9, pd, { r1: 0.2 });          // ear tufts
    }
    p.cap(4.6, 0, -0.6, 5.6, 0, -2.0, 0.6, "#3a3028", { r1: 0.15 });
    p.pop();
    p.pop();
    if (veil && !p.shadow) for (let k = 0; k < 5; k++) { const ph = ((s.f || 0) + k / 5) % 1; p.glow(-12 - ph * 22, Math.sin(k * 2.3) * (5 + ph * 8), -2, 5 + ph * 6, "#cdd7eb", 0.35 * (1 - ph), { db: -5 }); }
  }
  OB.unit("duskowl", { draw: duskowl, sc: 1.1, top: 14, hit: 0, alt: 50, w: 66, box: { up: 14 },
    variant: (e) => Math.min(4, (e.fl >> 9) & 15) + (e.fl & 16 ? "v" : ""),
    poses: { fly: { n: 8, dur: 2.6, loop: true }, idle: { n: 8, dur: 2.6, loop: true }, death: { n: 6, dur: 1.2 } } });

  // ------------------------------------------------------------------ Elder Dragon: the Court's boss (dragonfire; breath landed)
  // The Court's boss and the biggest thing in the air (a wingspan of about five and a half tiles, wider than a Roc's
  // twice over and longer than the Dreadnought). Scales smoke-dark warmed with the owner's colour over a paler plated
  // belly; a sail of the owner's colour running between the horn spines from the crown down the back and half the tail
  // to a two-lobed spade; a long head with two pairs of swept horns, a nose horn, brow ridges over ember eyes, cheek
  // frills and a hinged jaw full of teeth; bat wings on an arm, a forearm and four long fingers, the membrane (the
  // owner's colour on dark) stretched between them in panels with a scalloped trailing edge, a claw at each wrist;
  // clawed hind legs trailing in flight, forelegs tucked under the chest.
  // In the air: the beat (fly / idle hover, 12 frames) raises the wings half folded (wrist bent, fingers swept back)
  // and drives them down spread, the body lifting on each downstroke. Turning (variant "L" / "R", from the rate its
  // heading turns: dragonTurn), it banks into the turn, the head leading round and the tail swinging wide. The fire
  // (dragonfire, 1.2 s) pours from the jaws (the muzzle mark, in every facing) with the head thrust down at f 0, the maw
  // glowing as it opens. Landed (fl bit 23, variant "l", "lL", "lR"): on four legs with the wings folded back along
  // its flanks; its breath (2.2 s) is a longer heave. The art picks a few states itself (state): Roar (rears, jaws
  // wide, wings flung up), Inferno Sweep (a long pass of fire), the take-off and the landing (fast beats, legs
  // reaching). Death: crashes down and lies still.
  const DRAGON_SC = 1.35;
  // one wing (sd -1 left, +1 right) from the shoulder S, built in the wing's own plane (x forward, l outward, h up from
  // it) and then turned: swept back by o.sweep about the vertical, raised by o.flap about the body's axis. o.fold 0
  // spread .. 1 folded: the elbow and wrist come in and the fingers sweep back along the forearm. Returns the joints.
  function dwing(p, S, sd, o, c) {
    const k = o.fold, cs = Math.cos(o.sweep || 0), sn = Math.sin(o.sweep || 0), cf = Math.cos(o.flap), sf = Math.sin(o.flap), dr = o.droop || 0;
    const P = (x, l, h) => {
      const x1 = x * cs - l * sn, l1 = x * sn + l * cs, dz = (h || 0) - dr * (l1 / 60) * (l1 / 60);
      return [S[0] + x1, S[1] + sd * (l1 * cf - dz * sf), S[2] + l1 * sf + dz * cf];
    };
    const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const E2 = [-3 - 5 * k, 14 - 3 * k], W2 = [7 - 6 * k, 31 - 13 * k];
    // (folding, the fingers close up together and lie back along the forearm, as a bat's do)
    const FL = [35, 40, 37, 31], FA = [0.14, 0.6, 1.08, 1.58].map((a, i) => a + (1.5 + 0.1 * i - a) * k);
    const T2 = FL.map((L, i) => [W2[0] - L * (1 - 0.25 * k) * Math.sin(FA[i]), W2[1] + L * (1 - 0.25 * k) * Math.cos(FA[i])]);
    const H2 = [-24 + 5 * k, 2];                                             // where the membrane meets the flank
    const edge = [...T2, H2], M2 = [];                                       // the scallops between the tips
    for (let i = 0; i < 4; i++) M2.push(lerp2(lerp2(edge[i], edge[i + 1], 0.5), W2, i === 3 ? 0.16 : 0.24));
    const W = P(...W2), E = P(...E2), H = P(...H2), T = T2.map((q) => P(...q)), M = M2.map((q) => P(...q));
    const half = (a, b) => lerp3(a, b, 0.5);
    const memIn = c.mem, memOut = c.memL, back = c.memB, op = { ol: false, back, mat: { name: "fibre", a: 0.22 } };
    // membrane panels, each split into the half by the wrist (darker) and the half out to the edge (light through it)
    for (let i = 0; i < 3; i++) {
      const a = T[i], b = T[i + 1], m = M[i], ha = half(W, a), hb = half(W, b), hm = half(W, m);
      p.poly([W, ha, hm, hb], memIn, Object.assign({ dp: lerp3(W, hm, 0.5) }, op));
      p.poly([ha, a, m, b, hb, hm], i ? memOut : sh(memOut, 0.06), Object.assign({ dp: lerp3(hm, m, 0.5) }, op));
      p.seg(...W, ...lerp3(W, m, 0.85), c.vein, 0.35, { dp: lerp3(W, m, 0.5), db: 0.04 });                // a vein down each panel
    }
    // the inner panel, wrist to flank (in two pieces, so it sorts with the body round it)
    const h3 = half(W, T[3]), hm3 = half(W, M[3]);
    p.poly([W, h3, hm3, E], memIn, Object.assign({ dp: lerp3(W, hm3, 0.5) }, op));
    p.poly([h3, T[3], M[3], H, E, hm3], memOut, Object.assign({ dp: lerp3(hm3, M[3], 0.5) }, op));
    p.poly([S, P(-1, 8, 1.4), E], memIn, Object.assign({ dp: E }, op));                                  // and the flap at the armpit
    p.poly([S, P(4, 15, 0.6), W, E], memIn, Object.assign({ dp: lerp3(S, W, 0.5) }, op));                // the leading flap, shoulder to wrist
    // the scalloped trailing edge, a dark hem
    const hem = [T[0], M[0], T[1], M[1], T[2], M[2], T[3], M[3], H];
    for (let i = 0; i < hem.length - 1; i++) p.seg(...hem[i], ...hem[i + 1], c.hem, 0.5, { dp: hem[i], db: 0.05 });
    // the bones: arm and forearm (scaled, thick), the wrist knuckle, four fingers, the claw
    p.cap(...S, ...E, 2.7, c.base, { r1: 2.1, mat: { name: "scales", a: 0.5 } });
    p.cap(...E, ...W, 2.1, c.base, { r1: 1.4, mat: { name: "scales", a: 0.5 } });
    p.ball(...W, 1.7, sh(c.base, 0.06));
    T.forEach((t, i) => {
      const mid = lerp3(W, t, 0.48), bend = P(...lerp2(W2, T2[i], 0.48).map((v, j) => v + (j ? 0 : -1.2)));
      p.chain([W, bend, t], 1.05 - i * 0.08, 0.32, c.bone, { dp: add3(mid, [0, 0, 0.6]), db: 0.08 });
    });
    const cl = P(W2[0] + 3.4, W2[1] - 0.6, 1.4), ct = P(W2[0] + 5.2, W2[1] - 1.6, -0.2);
    p.chain([W, cl, ct], 0.7, 0.12, c.spine, { ol: false, mat: { name: "bonegrain", a: 0.5 } });            // the wrist claw
    return { W, E, T, H };
  }
  // three curved talons from a foot (dir: the way they point, forward = 1, back = -1)
  function talons(p, f, sd, dir, c, down) {
    for (const a of [-0.6, 0, 0.6]) {
      const m = add3(f, [dir * 2.2, a * 1.6 + sd * 0.3, -0.5 - (down || 0)]), t = add3(f, [dir * 3.4, a * 2.0 + sd * 0.4, -1.8 - (down || 0) * 1.6]);
      p.chain([f, m, t], 0.62, 0.12, c.spine, { ol: false, mat: { name: "bonegrain", a: 0.4 } });
    }
  }
  function dragon(p, s) {
    const q = pose(s), col = s.col, dead = q.dead >= 0, v = s.v || "", landed = v[0] === "l";
    const turn = v.indexOf("R") >= 0 ? 1 : v.indexOf("L") >= 0 ? -1 : 0;        // turning right (+1) or left (-1)
    const P = s.pose, roar = P === "roar", inf = P === "inferno", tk = P === "rise", aim = q.aim || inf;
    const f = q.aim ? q.fire : inf ? s.f : 0, fl = s.f;
    const base = mix("#3a332c", col, 0.2), belly = mix("#a8885a", col, 0.08);
    const c = { base, spine: "#ddd0aa", bone: sh(base, -0.28), mem: mix(sh(col, -0.26), "#2a201a", 0.28), memL: mix(sh(col, -0.12), "#5a4034", 0.2),
      memB: mix(sh(col, -0.55), "#1e1612", 0.35), sail: sh(col, -0.05), hem: mix(sh(col, -0.6), "#140c08", 0.5), vein: "rgba(20,12,8,.45)" };
    const ground = landed && !tk;
    const th = (q.fly || P === "idle" || tk ? fl * (tk ? 2 : 1) : f * 0.5 + 0.2) * TAU, beat = ground ? 0 : Math.sin(th);
    const breath = aim ? (inf ? bump(fl, 0, 1.02) : f < 0.35 ? 1 - f / 0.35 : 0) : 0;
    const open = roar ? bump(fl, 0.05, 1) : aim ? (inf ? bump(fl, 0, 1.02) : f < 0.3 ? 1 : ramp(f, 0.75, 1) * 0.3) : landed && q.mv ? 0 : 0.1;
    const rearUp = roar ? bump(fl, 0, 1) : 0, legsDown = landed || tk ? (tk ? 1 - bump(fl, 0.4, 1.4) * 0.6 : 1) : 0;
    const bank = ground ? 0 : turn * 0.32;
    p.push();
    if (dead) { const k = ramp(q.dead, 0, 0.6); p.tr(0, 0, ground ? 0 : -46 * k * k); p.rx(0.5 * k); }
    const hz = ground ? 24 + (q.mv ? Math.abs(Math.sin(q.ph * TAU * 2)) * 1.2 : 0) - (dead ? 11 * ramp(q.dead, 0.3, 1) : 0) : 5 - beat * 2.2;
    p.tr(0, 0, hz); p.rx(bank); p.ry(-rearUp * 0.38 + (aim && !ground ? 0.12 : 0));
    // ---- legs: trailing under it in flight (reaching down to land or rising), standing (a bounding trot) on the ground
    for (const [x, y, ph] of [[11, -6, 0], [11, 6, 0.5], [-16, -7, 0.5], [-16, 7, 0]]) {
      const fr = x > 0, sd = Math.sign(y);
      if (!fr) p.ell(x + 1, y * 0.72, -1.8, 6.4, 3.2, 5.0, base, { ol: false, mat: { name: "scales", a: 0.6 } });   // the haunch
      if (ground) {
        const [gx, gz] = lope(q, ph, DRAGON_RUN.A, 4.5, DRAGON_RUN.duty);
        const top = [x, y, fr ? -3 : -4], foot = [x + gx + (fr ? rearUp * 6 : 0) + 1, y * 1.3, -hz + gz + 1.2 + (fr ? rearUp * 10 : 0)];
        limb(p, top, foot, 13, 13, fr ? [-1, 0, 0] : [1, 0, 0], fr ? 3.0 : 3.8, 2.2, base, sh(base, -0.2), { mat: { name: "scales", a: 0.6 } });
        p.ell(foot[0] + 0.8, foot[1], foot[2] - 0.2, 2.8, 2.2, 1.2, sh(base, -0.25));
        talons(p, add3(foot, [1.6, 0, 0]), sd, 1, c, 0);
      } else {
        const reach = legsDown;
        const top = [x, y * 0.72, fr ? -4 : -4.5], foot = fr ? [x + 4 + reach * 2, y * 0.95, -9 - reach * 8] : [x - 9 + reach * 9, y * 1.1, -8 - reach * 9];
        limb(p, top, foot, fr ? 6 : 7.5, fr ? 6 + reach * 3 : 7.5 + reach * 4, fr ? [-1, 0, 0] : [1, 0, 0.5], fr ? 2.3 : 2.9, 1.7, base, sh(base, -0.2), { mat: { name: "scales", a: 0.5 } });
        talons(p, foot, sd, fr || reach > 0.5 ? 1 : -1, c, reach);
      }
    }
    // ---- the wings: beating in the air (half folded on the upstroke), flung up in a roar, folded back on the ground
    for (const sd of [-1, 1]) {
      const S = [9, sd * 5.5, 5.5];
      let o;
      if (ground && !roar) o = { flap: 0.62, fold: 1, sweep: 1.0, droop: 0 };
      else if (roar) o = { flap: 0.75 + 0.15 * Math.sin(fl * TAU * 3), fold: 0.1, sweep: 0.05, droop: 3 };
      else {
        const amp = tk ? 0.72 : aim ? 0.4 : 0.62;
        o = { flap: 0.14 + amp * beat - sd * bank * 0.25, fold: 0.42 * (0.5 + 0.5 * Math.cos(th)) * (tk ? 1.2 : 1), sweep: 0.06, droop: 4 + 3 * Math.cos(th) };
      }
      dwing(p, S, sd, o, c);
    }
    // ---- the tail: a long taper swinging behind it (wide of a turn), spines and the sail down half of it, a spade
    const sw = Math.sin(fl * TAU + 1) * (ground ? 3 : 2.2), tail = [], N = 11;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      tail.push([-23 - u * 38, Math.sin(u * 3 + fl * TAU) * sw * u * 1.6 - turn * 9 * u * u, ground ? -2 - u * 18 + u * u * 15 : -0.5 - u * 5 + Math.sin(u * 4 - th) * 1.2 * u]);
    }
    p.chain(tail, 6.2, 0.9, base, { ol: false, mat: { name: "scales", a: 0.55 } });
    const sail = (pts, h0, h1, n) => {                                             // spines along a line and the sail between them
      const tips = pts.map((b, i) => add3(b, [-2.6, 0, h0 + (h1 - h0) * i / (pts.length - 1)]));
      for (let i = 0; i < pts.length; i++) p.cap(...pts[i], ...tips[i], 0.85 * (1 - 0.5 * i / pts.length), c.spine, { r1: 0.12, ol: false, mat: { name: "bonegrain", a: 0.5 } });
      for (let i = 0; i < Math.min(n, pts.length - 1); i++) p.poly([pts[i], tips[i], tips[i + 1], pts[i + 1]], c.sail, { back: c.memB, ol: false, dp: add3(lerp3(pts[i], pts[i + 1], 0.5), [0, 0, 0.4]), db: -0.02 });
    };
    sail(tail.slice(1, 8).map((t, i) => add3(t, [0, 0, 5.0 - i * 0.55])), 4.2, 1.2, 5);
    const te = tail[N], tv = norm([te[0] - tail[N - 1][0], te[1] - tail[N - 1][1], te[2] - tail[N - 1][2]]), tw = norm([-tv[1], tv[0], 0]);
    p.poly([add3(te, tw, -4.6), add3(te, tv, 2.0), add3(add3(te, tv, 7.5), [0, 0, 0.4]), add3(te, tv, 2.0), add3(te, tw, 4.6), add3(te, tv, -1.6)].filter((_, i) => i !== 3), c.memL, { back: c.memB, ol: c.hem });   // the spade
    // ---- the body: chest, flank and haunches in scales over a paler plated belly, the sail along the spine
    p.ell(6, 0, 0, 14, 9.6, 9, base, { mat: { name: "scales", a: 0.7 } });
    p.ell(-9, 0, -0.4, 13, 8.4, 7.8, base, { mat: { name: "scales", a: 0.7 } });
    p.ell(-19, 0, 0.4, 7.6, 7, 6.4, base, { mat: { name: "scales", a: 0.6 } });
    p.ell(1, 0, -4.4, 19, 6.8, 4.6, belly, { ol: false, db: -0.2, mat: { name: "planks", a: 0.25, rot: Math.PI / 2 } });
    sail([14, 9, 4, -1, -6, -11, -16, -21].map((x) => [x, 0, (x > 0 ? 8.6 : 7.4 + x * 0.02) - Math.abs(x - 2) * 0.03]), 6.6, 3.6, 7);
    // ---- the neck: an S from the chest, thrust down at the breath, raised in a roar, leading round a turn
    const nk = aim ? (ground ? 0.3 : 0.42) * (breath > 0 ? 1 : 0.6) : roar ? -0.65 * rearUp : ground ? -0.3 : 0.02;
    const ty = turn * 4.5;
    const n0 = [17, 0, 4], n1 = add3(n0, [6, ty * 0.25, 2.6 - nk * 4]), n2 = add3(n1, [6, ty * 0.35, 1.2 - nk * 5]), n3 = add3(n2, [5, ty * 0.4, -0.4 - nk * 4]);
    const head = add3(n3, [3.6, ty * 0.12, -nk * 1.5]);
    p.chain([n0, n1, n2, n3], 6.4, 3.8, base, { ol: false, mat: { name: "scales", a: 0.6 } });
    p.chain([add3(n0, [0, 0, -2.6]), add3(n1, [0, 0, -2.4]), add3(n2, [0, 0, -2.0])], 4.2, 2.6, belly, { ol: false, db: -0.15 });   // the throat plates
    sail([n0, n1, n2, n3].map((n, i) => add3(n, [0, 0, 5.2 - i * 0.6])), 3.2, 2.0, 3);
    // ---- the head
    p.push(); p.tr(...head); p.rz(turn * 0.28); p.ry(nk * 0.7 + (roar ? -0.35 * rearUp : 0));
    p.ell(0, 0, 0, 5.2, 4.2, 3.8, base, { mat: { name: "scales", a: 0.6 } });
    p.cap(2.6, 0, 0.6, 11.2, 0, -0.3, 3.0, base, { r1: 1.75, mat: { name: "scales", a: 0.4 } });                   // the snout
    p.cap(8.8, 0, 1.6, 10.2, 0, 3.4, 0.75, c.spine, { r1: 0.12, ol: false });                                     // the nose horn
    p.push(); p.tr(0.8, 0, -1.6); p.ry(open * 0.55);                                                              // the jaw, hinged
    p.cap(0, 0, 0, 9.8, 0, -0.5, 2.1, sh(base, -0.12), { r1: 1.25 });
    if (open > 0.15) for (const x of [4, 5.8, 7.6]) for (const sd of [-1, 1]) p.cap(x, sd * 1.3, 0.8, x, sd * 1.25, 1.9, 0.28, "#f4f0e0", { ol: false, db: 0.3 });
    p.pop();
    for (const x of [4.2, 6, 7.8, 9.4]) for (const sd of [-1, 1]) p.cap(x, sd * 1.55, -0.9, x, sd * 1.45, -2.1, 0.3, "#f4f0e0", { ol: false, db: 0.25 });   // the upper teeth
    if (open > 0.1) { p.ell(6.2, 0, -1.7 - open * 1.7, 3.6, 1.5, 0.6 + open * 1.6, "#ff8a30", { emit: true, ol: false, db: -0.1 }); p.ell(4.6, 0, -1.6 - open * 1.4, 1.8, 0.9, 0.4 + open * 1.0, "#ffe0a0", { emit: true, ol: false, db: -0.05 }); }
    for (const sd of [-1, 1]) {
      p.chain([[-0.4, sd * 2.4, 2.6], [-5, sd * 4.2, 5.4], [-10, sd * 4.6, 6.4], [-14, sd * 3.8, 5.0]], 1.55, 0.25, c.spine, { mat: { name: "bonegrain", a: 0.6 } });   // the great horns
      p.chain([[-1, sd * 3.4, 0.4], [-5.4, sd * 6.2, -0.2], [-8.2, sd * 6.8, -1.6]], 0.95, 0.15, c.spine, { mat: { name: "bonegrain", a: 0.5 } });             // and the lesser
      p.poly([[0, sd * 3.6, 0.4], [-4.5, sd * 7.4, 1.4], [-3.8, sd * 6.4, -2.0], [0.4, sd * 3.8, -1.4]], c.memL, { back: c.memB });                           // cheek frills
      p.ell(2.4, sd * 2.4, 2.0, 2.3, 1.1, 0.9, sh(base, -0.15), { ol: false, db: 0.1 });                                                                        // brow ridge
      p.ell(3.3, sd * 2.5, 1.2, 0.85, 0.55, 0.5, "#ffb040", { emit: true, ol: false, dp: [6, sd * 3, 2] });
      p.glow(3.3, sd * 2.5, 1.2, 2.4, "#ffa030", 0.5, { db: 2 });
      p.ell(10.4, sd * 0.9, 0.6, 0.35, 0.3, 0.3, "#1a1008", { ol: false, dp: [12, sd, 1] });                                                                    // nostrils
    }
    if (ground && !aim && !p.shadow) p.puffs(10.5, 0, 0.8, fl * 2, 2, { rise: 14, size: 1.8, drift: 3, rate: 0.5, dark: true });   // smoke curling from the nostrils
    p.glow(8, 0, -1.6 - open * 2, 3 + open * 6, "#ff7a20", 0.25 + open * 0.55, { db: 3 });
    p.light(8, 0, -1.6 - open * 2, 18 + open * 48, "#ff7a20", 0.25 + open * 0.65);                       // the fire in its maw, brighter as it opens
    p.mark("muzzle", 12, 0, -1.8 - open * 2.2);
    if (breath > 0) {                                                                 // fire pouring from the jaws
      const d = norm([1, 0, -0.35]);
      p.flash(12, 0, -2.2, d[0], d[1], d[2], 6 + breath * 5, breath);
      streak(p, [[11.5, 0, -2], add3([11.5, 0, -2], d, 9), add3([11.5, 0, -2], d, 18), add3([11.5, 0, -2], d, 25)], "255,190,90", 5 * breath, 0.85 * breath, { db: 40 });
    }
    if (roar && !p.shadow) for (let i = 0; i < 3; i++) { const k = (fl * 2 + i / 3) % 1, r = 4 + k * 18; p.at(11, 0, 0, (ctx) => { ctx.strokeStyle = `rgba(255,225,170,${0.55 * (1 - k) * rearUp})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r, -0.9, 0.9); ctx.stroke(); }, { db: 30 }); }
    p.pop();
    p.pop();
  }
  OB.unit("dragon", { draw: dragon, sc: DRAGON_SC, top: 26, hit: 6, w: 100, box: { up: 78, dn: 30 }, stride: OB.runStride(DRAGON_RUN.A, DRAGON_RUN.duty, DRAGON_SC), castPose: "idle", weapons: { dragonfire: "muzzle", breath: "muzzle" },
    variant: (e) => (e.fl & (1 << 23) ? "l" : "") + (typeof R !== "undefined" && R.dragonTurn ? R.dragonTurn(e) : ""),
    state: (e, now) => {
      const ab = e.ab || {};
      if (ab.flight) return { pose: "rise", f: (now / 1000 / 1.1) % 1 };
      if (e.roarT && now - e.roarT < 1400) return { pose: "roar", f: (now - e.roarT) / 1400, t0: e.roarT };
      const inf = ab.inferno && ab.inferno[0];
      if (inf != null) { if (e._infC != null && inf > e._infC + 1) e._infT = now; e._infC = inf; }
      if (e._infT && now - e._infT < 1600) return { pose: "inferno", f: (now - e._infT) / 1600 };
      return null;
    },
    poses: { idle: { n: 8, dur: 1.8, loop: true }, fly: { n: 12, dur: 1.5, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.9 }, roar: { n: 6, dur: 1.4 }, inferno: { n: 6, dur: 1.6 }, rise: { n: 6, dur: 1.1, loop: true }, death: { n: 6, dur: 1.4 } } });
  // ------------------------------------------------------------------ machines: shared pieces
  const IRON = PAL.iron, IRON_DK = PAL.ironDk, IRON_LT = PAL.ironLt;
  // an upright prism over a footprint (list of [x, y]) from z0 to z1: its sides and top, lit face by face
  function prism(p, pts, z0, z1, col, o) {
    o = o || {};
    const n = pts.length, cx = pts.reduce((a, q) => a + q[0], 0) / n, cy = pts.reduce((a, q) => a + q[1], 0) / n;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], q = [[a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0], [a[0], a[1], z0]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      p.poly(q, o.side || col, { mat: o.mat, ao: 0.35, frame: [q[0], [(b[0] - a[0]) / len, (b[1] - a[1]) / len, 0], [0, 0, -1]], w: len, h: z1 - z0, decor: o.sideDecor ? (ctx, pass) => o.sideDecor(ctx, pass, len, z1 - z0, i) : null, dp: [(a[0] + b[0]) / 2 + ((a[0] + b[0]) / 2 - cx) * 0.05, (a[1] + b[1]) / 2 + ((a[1] + b[1]) / 2 - cy) * 0.05, (z0 + z1) / 2] });
    }
    p.poly(pts.map(([x, y]) => [x, y, z1]), o.top || col, { mat: o.mat, dp: [cx, cy, z1 + 0.01], db: o.db });
  }
  const rivets = (ctx, w, h, c) => { ctx.fillStyle = c || "#b8bac0"; for (let x = 3; x < w - 1; x += 4) for (const y of [1.4, h - 1.4]) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill(); } };

  // a machine's death: a flash and fire, black smoke, flung debris, the wreck sooted dark and settling
  function wreck(p, f, r, h) {
    const k = ramp(f, 0, 0.5);
    if (!p.shadow) p.add(5e6, () => { const c = p.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-atop"; c.fillStyle = `rgba(24,18,14,${0.62 * k})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); });
    if (p.shadow) return;
    if (f < 0.35) { p.glow(0, 0, h * 0.6, r * (0.8 + f * 2), "#ffd080", 0.9 * (1 - f / 0.35), { db: 6e6 }); p.glow(0, 0, h * 0.5, r * 1.6, "#ff7a30", 0.6 * (1 - f / 0.35), { db: 6e6 }); }
    const R = rng(91);
    for (let i = 0; i < 9; i++) { const a = R() * TAU, d = r * (0.3 + R() * 0.9) * ramp(f, 0, 0.6), z = h * 0.4 + Math.sin(Math.min(1, f * 1.4) * Math.PI) * h * (0.5 + R()); p.ball(Math.cos(a) * d, Math.sin(a) * d, z, 0.8 + R() * 1.4, "#2a2622", { db: 6e6 }); }
    for (let i = 0; i < 4; i++) { const a = i * 1.7; p.glow(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.3, h * 0.5, r * 0.35, "#ff8a30", 0.55 * bump(f, 0.05, 1) * (0.7 + 0.3 * Math.sin(i * 3 + f * 20)), { db: 6e6 }); }
    p.puffs(0, 0, h * 0.6, f * 3, 5, { dark: true, rise: h * 1.6, size: r * 0.12 + 2, drift: 6, rate: 0.6 });
  }
  // a hoop round a horizontal barrel (along x) at x: a band of brass or a strap
  // (only its half facing the viewer: yaw, the art's facing, says where that is)
  function hoop(p, x, z, r, w, col, yaw) {
    const vy = Math.cos(yaw) * OB.C, vz = OB.S, pts = [];
    for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU; pts.push([x, Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a) * vy + Math.sin(a) * vz]); }
    for (let i = 0; i < 24; i++) if (pts[i][3] > -0.05 && pts[i + 1][3] > -0.05) p.cap(...pts[i].slice(0, 3), ...pts[i + 1].slice(0, 3), w, col, { spec: true, ol: false, db: 1 });
  }
  const hullDir = (e) => { const d = ((Math.round((e.face || 0) / (TAU / 16)) % 16) + 16) % 16; return OB.yawOf(d * TAU / 16); };
  // a local point (real px, the art's frame before its sc) on e to map coordinates: [x, y, z]
  function toMap(e, l, sc) { const y = hullDir(e), c = Math.cos(y), s = Math.sin(y); return [e.x + (c * l[0] - s * l[1]) * sc, e.y + (s * l[0] + c * l[1]) * sc * OB.S, l[2] * sc]; }
  // a map direction (angle) in the art's local frame of e
  const localAng = (e, a) => OB.yawOf(a) - hullDir(e);
  // a turn relative to the hull in map angles (a mount's rest angle) as the model's yaw for the facing being baked
  const relYaw = (s, rel) => { const f = s.dir * TAU / 16; return OB.yawOf(f + rel) - OB.yawOf(f); };

  // ------------------------------------------------------------------ Landship: the Concord's boss (cannon + four mounts)
  // The Concord's land battleship, a warship's hull on tracks. Four great track units (two a side, each with a drive
  // sprocket, an idler and spoked road wheels, the links running and the wheels turning as it moves) under riveted
  // fenders and skirt armour in the owner's colour, a ram plough striped in the owner's colour at the bow. A flared,
  // plated hull with the owner's sheer strake round it, portholes, hawse anchors, a planked deck with iron margins and
  // railings. On the foredeck the gunhouse (the owner's roundel on its roof, rangefinder ears, a commander's cupola,
  // a brass mantlet) carries the bow cannon, aimed by turning the hull. Amidships the bridge (lit windows, port and
  // starboard running lights, a searchlight that sweeps the ground at night, an officer on the wing), the mast with a
  // crow's nest, a wireless aerial and the owner's pennant; the boiler casing with its furnace ports glowing through
  // their grates, brass cowl vents and safety valves, two funnels banded in the owner's colour. Aft: the two anti-air
  // turrets, a lifeboat either side, the ensign. The four mounts (flamethrower sponsons on the flanks, anti-air turrets
  // aft) are baked at rest; while any of them is in use (variant "m") they are drawn live instead, each at the sim's
  // angle (ab.wa) and firing (ab.wf ages). attack (the bow cannon; f 0 the shell leaves the marked muzzle): the barrel
  // slams back, the gunhouse kicks on its ring, the hull rocks back on its tracks and settles; a flash, a smoke ring
  // and a blast of dust off the ground ahead. Boiler Overdrive: the safety valves blow, the furnace ports and grates
  // go white-hot, steam bursts from the funnels' tops and the flanks. death: the boilers burst, the gunhouse is blown
  // off and crashes down askew on a fender, the funnels topple and the hull breaks its back, burning.
  const LS = {
    flame: [[3.2, -30.4, 24.2], [3.2, 30.4, 24.2]],       // the flamethrower heads' pivots (the sim's mounts), port, starboard
    aa: [[-25.6, -14.4, 29.8], [-25.6, 14.4, 29.8]],      // the anti-air turrets' pivots on the aft deck
    rest: [-Math.PI / 2, Math.PI / 2, Math.PI, Math.PI],  // each mount's rest angle to the hull (map radians, like ab.wa)
    flameL: 14.6, flameZ: 1.4, aaL: 15.8, aaZ: 4.9,       // the muzzles in each mount's frame: reach and height
  };
  const DECK = 27, BRK = -8, GUN = 38, CZ = DECK + 6.5;   // the deck's height, where the hull breaks, the gunhouse's pivot,
                                                          // the boiler casing's top (the funnels' foot)
  const LINK = 9, LS_STRIDE = 18;                          // a track link's pitch; ground per walk cycle (a third of a link a frame)
  const md = (a, b) => ((a % b) + b) % b;
  const tabL = (T, f) => { const x = clamp(f, 0, 1) * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)); return T[i] + (T[i + 1] - T[i]) * (x - i); };
  // the recoil of the bow cannon through the attack pose (f 0 the shot): the barrel, the gunhouse's kick on its ring,
  // the hull rocking back on its rear track ends (nose up), then forward, and sliding back a little
  const LS_BARREL = [-3, -10, -6.5, -3, -1, 0], LS_KICK = [-0.6, -1.8, -0.9, -0.3, 0, 0];
  const LS_ROCK = [0.012, 0.03, -0.012, 0.005, -0.002, 0], LS_SLIDE = [-0.5, -1.6, -1.3, -0.7, -0.2, 0];
  // the hull's plan at three heights (starboard half, bow to stern; mirrored to port): [z, [[x, y], ...]]; point 6 is
  // the break (x = BRK, under the boiler room). Its sides lean in above the fenders (tumblehome, as on the old
  // ironclads), so the plating and the owner's strake face the camera from most sides.
  const LS_HULL = [
    [8, [[55, 0], [51, 4], [43, 9.5], [33, 15], [20, 19.5], [8, 21], [BRK, 21], [-46, 21], [-51, 19], [-55, 14], [-57, 6.5], [-57.5, 0]]],
    [17, [[64, 0], [59, 5.5], [49, 12.5], [37, 19.5], [23, 25.5], [11, 27.5], [BRK, 27.5], [-47, 27.5], [-54, 25], [-59, 18], [-61.5, 9], [-62, 0]]],
    [DECK, [[62, 0], [57, 5], [47.5, 11.5], [36, 18], [23, 23.5], [11, 25.2], [BRK, 25.2], [-46, 25.2], [-52.5, 22.8], [-57, 16.5], [-59.5, 8], [-60, 0]]],
  ];
  // one half of the hull's outline, clockwise from above: fore (port break, bow, starboard break) or aft (starboard
  // break, stern, port break)
  function hullChain(ring, fore) {
    const pt = (i) => [ring[i][0], -ring[i][1]], out = [], b = 6, n = ring.length;
    if (fore) { for (let i = b; i >= 1; i--) out.push(pt(i)); out.push(ring[0]); for (let i = 1; i <= b; i++) out.push(ring[i]); }
    else { for (let i = b; i < n - 1; i++) out.push(ring[i]); out.push(ring[n - 1]); for (let i = n - 2; i >= b; i--) out.push(pt(i)); }
    return out;
  }
  // the walls between outlines at several heights (rings [z, [[x, y], ...]], clockwise from above, the same count),
  // each face lit on its own: o.decor(ctx, pass, w, h, level, j) in face coordinates (u along, v down the face)
  function loft(p, rings, closed, col, o) {
    o = o || {};
    const n = rings[0][1].length, m = closed ? n : n - 1;
    for (let L = 0; L < rings.length - 1; L++) {
      const [z0, lo] = rings[L], [z1, hi] = rings[L + 1];
      for (let j = 0; j < m; j++) {
        const k = (j + 1) % n, a0 = [lo[j][0], lo[j][1], z0], b0 = [lo[k][0], lo[k][1], z0], a1 = [hi[j][0], hi[j][1], z1], b1 = [hi[k][0], hi[k][1], z1];
        const w = Math.hypot(a1[0] - b1[0], a1[1] - b1[1]), h = Math.hypot(b0[0] - b1[0], b0[1] - b1[1], z1 - z0);
        p.poly([b1, a1, a0, b0], col, { cull: true, mat: o.mat, ao: o.ao, bevel: o.bevel, spec: o.spec, w, h, db: o.db,
          frame: [b1, [a1[0] - b1[0], a1[1] - b1[1], 0], [b0[0] - b1[0], b0[1] - b1[1], z0 - z1]],
          decor: o.decor ? (ctx, pass) => o.decor(ctx, pass, w, h, L, j) : null });
      }
    }
  }
  // painted details, in face coordinates (real px)
  function rivRow(ctx, x0, x1, y, step, c) { ctx.fillStyle = c || "#b4b6bc"; ctx.beginPath(); for (let x = x0; x <= x1; x += step) { ctx.moveTo(x + 0.42, y); ctx.arc(x, y, 0.42, 0, TAU); } ctx.fill(); }
  // a porthole: pass 0 its brass ring and dark glass, pass 1 the lamplight behind it (lit)
  function porthole(ctx, x, y, r, pass, lit) {
    if (!pass) { ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = "#1a1c22"; ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(200,225,255,.35)"; ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.25, 0, TAU); ctx.fill(); return; }
    if (lit) { ctx.fillStyle = "rgba(255,206,130,.9)"; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, TAU); ctx.fill(); }
  }
  // the hull's side plating: the owner's sheer strake under the deck edge, a brass beading, plate seams, rivets,
  // portholes (some lit) along the long faces
  function hullSide(ctx, pass, w, h, L, j, col, seed) {
    if (L === 0) { if (!pass) rivRow(ctx, 2, w - 1, 1.4, 3.5, "#8e9096"); return; }
    const ports = w > 14 ? Math.floor((w - 6) / 7.5) : 0;
    if (pass) { for (let i = 0; i < ports; i++) porthole(ctx, 5 + i * 7.5, 7.2, 1.25, 1, OB.hash(j, i, seed) > 0.4); return; }
    ctx.fillStyle = col; ctx.fillRect(0, 0, w, 2.8);
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, 2.2, w, 0.6);
    ctx.fillStyle = PAL.brass; ctx.fillRect(0, 2.8, w, 0.55);
    ctx.fillStyle = "rgba(0,0,0,.3)"; for (let x = 9.5; x < w - 1; x += 9.5) ctx.fillRect(x, 3.35, 0.55, h - 3.35);
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(0, 3.35, w, 0.7);
    rivRow(ctx, 1.5, w - 1, 4.3, 3.2); rivRow(ctx, 1.5, w - 1, h - 1.1, 3.2);
    for (let i = 0; i < ports; i++) porthole(ctx, 5 + i * 7.5, 7.2, 1.25, 0);
  }
  // a track unit's side outline (clockwise seen from starboard, x forward, z up): the idler and the front slope, the
  // ground run, the drive sprocket at the back, the top run
  function trackProf(xa, xb) {
    const pts = [], arc = (cx, cz, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
    arc(xb - 7, 8.5, 6.5, Math.PI / 2, -0.8, 3);
    pts.push([xb - 15, 0], [xa + 13, 0]);
    arc(xa + 7.5, 8, 7.8, -Math.PI * 0.6, -Math.PI * 1.5, 4);
    return pts;
  }
  // the outer face of a track unit: the belt of links round its rim (running by off), the drive sprocket with its
  // teeth, the idler, five spoked road wheels and two return rollers, turning with it
  function trackFace(ctx, pass, prof, xa, xb, Z, off) {
    if (pass) return;
    const P = (x, z) => [x - xa, Z - z];
    ctx.beginPath(); prof.forEach(([x, z], i) => { const q = P(x, z); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath();
    ctx.fillStyle = "#121215"; ctx.fill();
    ctx.lineJoin = "round"; ctx.lineWidth = 3.4; ctx.strokeStyle = "#2a2a30"; ctx.stroke();
    ctx.setLineDash([LINK * 0.56, LINK * 0.44]); ctx.lineDashOffset = -off; ctx.lineWidth = 3.4; ctx.strokeStyle = "#4e4e57"; ctx.stroke();
    ctx.setLineDash([0.9, LINK - 0.9]); ctx.lineDashOffset = -off + LINK * 0.2; ctx.lineWidth = 3.6; ctx.strokeStyle = "#76767e"; ctx.stroke();
    ctx.setLineDash([]);
    const wheel = (x, z, r, n, hub) => {
      const [cx, cy] = P(x, z), a0 = off / r;
      ctx.fillStyle = "#1c1c20"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      ctx.fillStyle = "#5e6068"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.beginPath(); ctx.arc(cx - r * 0.12, cy - r * 0.12, r * 0.58, 0, TAU); ctx.fill();
      ctx.fillStyle = "#24252a"; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52, r * 0.16, 0, TAU); ctx.fill(); }
      ctx.fillStyle = hub; ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = "#3a2a10"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, TAU); ctx.fill();
    };
    // the drive sprocket: a toothed wheel
    { const [cx, cy] = P(xa + 7.5, 8); ctx.save(); ctx.translate(cx, cy); ctx.rotate(off / 6.4); OB.DECO.gear(ctx, 6.6, 11, 0.84); ctx.fillStyle = "#3e3f46"; ctx.fill(); ctx.restore(); }
    wheel(xa + 7.5, 8, 5.2, 6, PAL.brass);
    wheel(xb - 7, 8.5, 4.8, 5, PAL.brassDk);
    const n = 5, x0 = xa + 16, x1 = xb - 17;
    for (let i = 0; i < n; i++) wheel(x0 + (x1 - x0) * i / (n - 1), 6.1, 4.5, 5, i % 2 ? PAL.brassDk : PAL.brass);
    for (const x of [xa + 18, xb - 20]) wheel(x, 13.4, 1.5, 3, "#888");
  }
  function trackUnit(p, xa, xb, sd, off) {
    const prof = trackProf(xa, xb), n = prof.length, yi = sd * 21.5, yo = sd * 33.5, lo = Math.min(yi, yo), hi = Math.max(yi, yo), Z = 16.2;
    const P3 = (q, y) => [q[0], y, q[1]];
    const outer = prof.map((q) => P3(q, yo)), inner = prof.map((q) => P3(q, yi));
    if (sd < 0) outer.reverse(); else inner.reverse();
    p.poly(outer, "#1b1b1f", { cull: true, frame: [[xa, yo, Z], [1, 0, 0], [0, 0, -1]], w: xb - xa, h: Z, decor: (ctx, pass) => trackFace(ctx, pass, prof, xa, xb, Z, off), dp: [(xa + xb) / 2, yo, 7] });
    p.poly(inner, "#141417", { cull: true });
    let s0 = 0;
    for (let i = 0; i < n; i++) {
      const a = prof[i], b = prof[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]), s = s0;
      p.poly([P3(a, lo), P3(b, lo), P3(b, hi), P3(a, hi)], "#202024", { cull: true, frame: [P3(a, lo), [b[0] - a[0], 0, b[1] - a[1]], [0, 1, 0]], w: len, h: hi - lo,
        decor: (ctx, pass) => {
          if (pass) return;
          for (let X = md(off - s, LINK) - LINK; X < len + LINK; X += LINK) {
            ctx.fillStyle = "#43434b"; ctx.fillRect(X, 0.5, LINK * 0.5, hi - lo - 1);
            ctx.fillStyle = "#6a6a72"; ctx.fillRect(X + LINK * 0.18, (hi - lo) * 0.42, 0.9, (hi - lo) * 0.16);
          }
        } });
      s0 += len;
    }
  }
  // the fender over a side's tracks from x0 to x1, its tread plate with the owner's stripe along the outer edge, and a
  // mudguard at the bow (fwd) or stern end
  function fender(p, x0, x1, sd, col, steel, end) {
    p.box((x0 + x1) / 2, sd * 28.6, 17.2, (x1 - x0) / 2, 6.1, 0.65, steel, { bevel: true,
      decor: {
        t: (ctx, w, h, pass) => {
          if (pass) return;
          ctx.fillStyle = "rgba(255,255,255,.13)"; ctx.beginPath(); for (let x = 1; x < w; x += 2.4) for (let y = 3 + (x % 4.8 < 2.4 ? 0 : 1.2); y < h - 3; y += 2.4) ctx.rect(x, y, 0.9, 0.35); ctx.fill();   // tread plate
          ctx.fillStyle = col; ctx.fillRect(0, sd > 0 ? h - 2.4 : 0, w, 2.4);
          rivRow(ctx, 1.5, w - 1, sd > 0 ? h - 3.2 : 3.2, 3.6, "#c0c2c8"); rivRow(ctx, 1.5, w - 1, sd > 0 ? 1.2 : h - 1.2, 3.6, "#9a9ca2");
        },
        f: sd > 0 ? (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); } : null,
        b: sd < 0 ? (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); } : null,
      } });
    if (!end) return;
    const xe = end > 0 ? x1 : x0, xd = xe + end * 5.5, q = [[xe, sd * 22.5, 17.85], [xe, sd * 34.7, 17.85], [xd, sd * 34.7, 12.2], [xd, sd * 22.5, 12.2]];
    p.poly(q, steel, { frame: [q[0], [0, sd, 0], [end, 0, -1]], w: 12.2, h: 7.8, decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(9.8, 0, 2.4, 8); rivRow(ctx, 1.5, 11, 1.2, 3.4, "#c0c2c8"); } } });
  }
  // skirt armour hanging off the fenders, in the owner's colour: bolted plates with a steel lip (the far side's seen only
  // by its top edge, so it goes plain)
  const LS_SKIRT = [[-59, -41], [-40, -22], [-21, -7], [12, 28], [29, 44], [45, 57]];
  function skirt(p, a, b, sd, skc, near) {
    const dec = (ctx, w, h, pass) => {
      if (pass) return;
      ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.fillRect(0, 0, w, 1.0);
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(0, h - 0.9, w, 0.9);
      ctx.fillStyle = "rgba(20,14,10,.25)"; for (let i = 0; i < 4; i++) ctx.fillRect(OB.hash(i, a | 0, 7) * w, h - 2.2, 1.6 + OB.hash(i, 3, a | 0) * 3, 1.3);    // scuffs
      rivRow(ctx, 1.6, w - 1, 1.7, 3.3, "#e0d2b0"); rivRow(ctx, 1.6, w - 1, h - 1.7, 3.3, "#d0c2a0");
    };
    p.box((a + b) / 2, sd * 34.8, 14.4, (b - a) / 2, 0.55, 2.9, skc, { bevel: true, decor: near ? { f: sd > 0 ? dec : null, b: sd < 0 ? dec : null } : null });
  }
  // a funnel rising from the boiler casing's top (z0) at x, h tall: dark riveted steel with a ladder up its side, the
  // owner's band, a soot-black top under a brass rim; tilt: { rx, ry } toppling (the death) about its foot
  function funnel(p, x, z0, h, col, tilt) {
    p.push(); p.tr(x, 0, z0);
    if (tilt) {
      p.rx(tilt.rx || 0); p.ry(tilt.ry || 0);
      p.cap(0, 0, 0, 0, 0, h - 10, 5.3, "#57534c", { butt: true,  });
      p.cap(0, 0, h - 10, 0, 0, h - 5.5, 5.2, col, { butt: true });
      p.cap(0, 0, h - 5.5, 0, 0, h, 5.1, "#1a1816", { butt: true });
      p.ell(0, 0, h + 0.1, 4.6, 4.6, 0.3, "#060505", { dp: [0, 0, h + 1] });
      p.pop(); return;
    }
    p.vcyl(0, 0, -0.3, h - 10, 5.4, "#57534c", { r1: 5.25, top: false, ao: 0.5, mat: { name: "iron", a: 0.45 },
      decor: (ctx, at, pass) => {
        if (pass) return;
        for (let z = 2; z < h - 11; z += 4) for (let a = -1.4; a <= 1.4; a += 0.35) at(a, z, (c) => { c.fillStyle = "rgba(190,190,196,.55)"; c.beginPath(); c.arc(0, 0, 0.36, 0, TAU); c.fill(); });
        for (let z = 3; z < h - 11; z += 2.2) at(0.75, z, (c) => { c.fillStyle = "#1e1e22"; c.fillRect(-1.1, -0.2, 2.2, 0.45); });   // ladder rungs
        for (const da of [-0.16, 0.16]) at(0.75 + da, (h - 9.5) / 2, (c) => { c.fillStyle = "#1e1e22"; c.fillRect(-0.2, -(h - 12.5) / 2, 0.4, h - 12.5); });
      } });
    p.vcyl(0, 0, h - 10, h - 5.5, 5.25, col, { r1: 5.2, top: false });
    p.vcyl(0, 0, h - 10.3, h - 9.7, 5.5, BRASS, { top: false, spec: true });
    p.vcyl(0, 0, h - 5.5, h - 0.6, 5.2, "#1d1a18", { r1: 5.1, top: false });
    p.vcyl(0, 0, h - 0.6, h + 0.3, 5.6, BRASS, { top: "#070606", spec: true });
    p.ell(0, 0, h + 0.32, 3.6, 3.6, 0.05, "#6a2408", { emit: true, ol: false, dp: [0, 0, h + 0.5] });     // the furnace's glow down its throat
    // a steam pipe up its back to a brass whistle
    p.cap(-5.9, 0, 0, -5.9, 0, h - 6, 0.6, PAL.copper, { spec: true });
    p.vcyl(-5.9, 0, h - 6, h - 3.6, 0.85, BRASS, { top: PAL.brassDk, spec: true });
    p.pop();
  }
  // a brass cowl ventilator: a pipe from the deck turned into a bell mouth facing fore (dir 1) or aft (-1)
  function cowl(p, x, y, dir, hh) {
    p.vcyl(x, y, DECK - 0.2, DECK + hh, 1.05, PAL.brassDk, { top: false, spec: true });
    p.ell(x + dir * 0.6, y, DECK + hh + 1.4, 1.75, 1.85, 1.9, BRASS, { spec: true,  });
    p.ell(x + dir * 2.15, y, DECK + hh + 1.6, 0.25, 1.3, 1.35, "#1c1208", { ol: false, dp: [x + dir * 4, y, DECK + hh + 1.6] });
  }
  // a short run of railing between deck-edge points (stanchions and two rails)
  function railing(p, pts, z, step) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / step));
      for (let k = 0; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t; p.seg(x, y, z, x, y, z + 3.4, "#2c2c31", 0.32, { noShadow: true }); }
      for (const dz of [1.8, 3.4]) p.seg(ax, ay, z + dz, bx, by, z + dz, dz > 3 ? "#5a5c62" : "#3c3d42", 0.3, { noShadow: true });
    }
    const [lx, ly] = pts[pts.length - 1]; p.seg(lx, ly, z, lx, ly, z + 3.4, "#2c2c31", 0.32, { noShadow: true });
  }
  // a figure in a navy coat and peaked cap (an officer, a lookout): tiny, but they say the ship is crewed
  function sailor(p, x, y, z, hat) {
    p.cap(x, y, z, x, y, z + 2.6, 0.7, "#1f2233", { ol: false });
    p.ball(x + 0.15, y, z + 3.3, 0.62, PAL.skin, { ol: false });
    p.ell(x + 0.15, y, z + 3.85, 0.72, 0.72, 0.26, hat || "#1f2233", { ol: false });
  }
  // the flamethrower head on its sponson, pointing a (local yaw): a domed mount, the fuel-fed gun, a copper nozzle
  // with its blue pilot flame; age: seconds since it fired (a roar of fire for a moment after)
  function flameHead(p, m, a, age, t, steel) {
    p.push(); p.tr(m[0], m[1], m[2]); p.rz(a);
    p.dome(0, 0, 0, 4.4, 3.2, steel);
    p.box(5.2, 0, 1.4, 5.2, 1.9, 1.8, "#2a2a2e", { bevel: true });
    p.cap(9.8, 0, 1.4, 13.8, 0, 1.4, 1.55, PAL.copper, { spec: true, r1: 1.15 });
    p.cap(5, 0, 3.4, 12.8, 0, 2.5, 0.45, PAL.brass, { spec: true });
    p.cap(-1.5, -2.6, 1.2, 4, -2.4, 1.6, 0.9, PAL.copperDk, { spec: true });           // the fuel hose
    p.glow(14.4, 0, 1.4, 1.9 + Math.sin(t * 17) * 0.4, "#78beff", 0.9, { db: 5 });
    if (age < 0.42) { const k = 1 - age / 0.42; p.flash(14.4, 0, 1.4, 1, 0, 0, 5, k); streak(p, [[14.4, 0, 1.4], [26, 0, 2.4], [38, 0, 3.4]], "255,170,70", 6 * k, 0.8 * k, { db: 10 }); }
    p.pop();
  }
  // an anti-air turret aft: a brass dome on its ring with the owner's band, twin barrels on a cradle; kick: their
  // recoil (real px), fire: the flash (0..1)
  function aaTurret(p, m, a, kick, fire, col) {
    p.push(); p.tr(m[0], m[1], m[2]); p.rz(a);
    p.vcyl(0, 0, -0.2, 1.3, 6.0, PAL.brassDk, { top: false, spec: true });
    p.dome(0, 0, 1.2, 5.4, 4.2, BRASS, { spec: true });
    p.band(0, 0, 1.2, 5.45, 5.45, 4.25, 2, 0.9, 2.1, col, { ol: false });
    p.box(3.2, 0, 3.4, 2.0, 3.0, 1.5, PAL.ironDk, { bevel: true });
    for (const by of [-1.7, 1.7]) {
      p.cap(3.5 + kick, by, 3.4, 14.4 + kick, by, 4.8, 0.72, "#1e1e21", { spec: true });
      p.cap(13 + kick, by, 4.62, 15.6 + kick, by, 4.88, 1.0, PAL.ironDk, { butt: true });
    }
    p.ell(-1.6, -2.4, 4.6, 1.0, 1.0, 0.45, PAL.ironDk, { ol: false });                 // the gunner's hatch
    if (fire > 0) for (const by of [-1.7, 1.7]) p.flash(15.8, by, 4.9, 1, 0, 0.1, 2.2, fire);
    p.pop();
  }
  // flung plates and gears for the death (f 0..1)
  function lsDebris(p, f, n, cx, r, z, cols, seed) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = r * (0.3 + f * (0.7 + R() * 0.8)), h = z + Math.sin(Math.min(1, f * 1.25) * Math.PI) * (14 + R() * 26) - f * z * 0.85;
      p.push(); p.tr(cx + Math.cos(a) * d, Math.sin(a) * d, Math.max(0.6, h)); p.rz(a + f * 7); p.ry(f * 6 + i);
      p.box(0, 0, 0, 1.6 + R() * 1.6, 1.1 + R(), 0.32, cols[i % cols.length], { spec: true });
      p.pop();
    }
  }
  // the mounts' state: "m" while any of them is in use (fired lately, or swung off its rest), so they are drawn live
  function lsVar(e) {
    const ab = e && e.ab;
    if (!ab) return "";
    const wf = ab.wf || [], wa = ab.wa || [];
    for (let i = 0; i < 4; i++) {
      if (wf[i + 1] != null && wf[i + 1] < 2.5) return "m";
      if (wa[i] != null && Math.abs(md(wa[i] - LS.rest[i] + Math.PI, TAU) - Math.PI) > 0.12) return "m";
    }
    return "";
  }
  // the gunhouse in its own frame (origin on the barbette, x along the gun): rc the barrel's recoil, fk the attack
  // (f, or -1)
  const GH_LO = [[12, -6.5], [12, 6.5], [9, 10.5], [-6, 11], [-10, 9.2], [-12, 4.2], [-12, -4.2], [-10, -9.2], [-6, -11], [9, -10.5]];
  const GH_HI = [[9.2, -5.2], [9.2, 5.2], [7, 9], [-6, 9.6], [-9, 8], [-10.6, 3.6], [-10.6, -3.6], [-9, -8], [-6, -9.6], [7, -9]];
  const GH_H = 8.4, GZ = 3.8;                             // the gunhouse's height; the gun's axis above its floor
  function gunhouse(p, col, rc, fk, dead) {
    const gh = "#686a71";
    if (dead) p.poly(GH_LO.map(([x, y]) => [x, y, 0]).reverse(), "#2a2420", { cull: true });   // its floor, torn from the ring
    loft(p, [[0, GH_LO], [GH_H, GH_HI]], true, gh, { mat: { name: "iron", a: 0.5 }, ao: 0.25, decor: (ctx, pass, w, h, L, j) => {
      if (pass) return;
      ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(0, 0, w, 0.7);
      ctx.fillStyle = col; ctx.fillRect(0, h * 0.5, w, 1.7);
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, h * 0.5 + 1.7, w, 0.4);
      rivRow(ctx, 1.2, w - 0.8, 1.3, 2.6); rivRow(ctx, 1.2, w - 0.8, h - 1.0, 2.6);
      if (j === 0) { ctx.fillStyle = "#121216"; ctx.fillRect(w / 2 - 3.6, h * 0.18, 7.2, h * 0.62); }
    } });
    p.poly(GH_HI.map(([x, y]) => [x, y, GH_H]), gh, { mat: { name: "iron", a: 0.5 }, bevel: true, frame: [[-11, -11, GH_H], [1, 0, 0], [0, 1, 0]], w: 22, h: 22,
      decor: (ctx, pass) => {
        if (pass) return;
        ctx.save(); ctx.translate(13, 11);                                            // the owner's roundel, a brass ring and cog
        ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, TAU); ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 3.9, 0, TAU); ctx.fill();
        OB.DECO.gear(ctx, 2.1, 8, 0.75); ctx.fillStyle = PAL.brassLt; ctx.fill();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 0.8, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 0.4; ctx.strokeRect(2.5, 15.5, 4.5, 3.6);              // a hatch
        rivRow(ctx, 3, 19, 2.2, 2.4, "#c0c2c8"); rivRow(ctx, 3, 19, 19.8, 2.4, "#c0c2c8");
      } });
    // the commander's cupola with its vision slits, a periscope, a vent; rangefinder ears either side
    p.vcyl(-5, -4.6, GH_H - 0.2, GH_H + 1.6, 2.3, "#5c5e65", { top: false, decor: (ctx, at, pass) => { if (!pass) for (let a = -1.2; a <= 1.2; a += 0.6) at(a, GH_H + 1.0, (c) => { c.fillStyle = "#0c0c0e"; c.fillRect(-0.6, -0.2, 1.2, 0.4); }); } });
    p.dome(-5, -4.6, GH_H + 1.6, 2.3, 1.2, "#5c5e65", { spec: true });
    if (!dead) sailor(p, -5, -4.6, GH_H + 1.9, "#1f2233");
    p.cap(-1.5, -5.5, GH_H, -1.5, -5.5, GH_H + 2.4, 0.4, "#2a2a2e");
    p.vcyl(-7.5, 4.5, GH_H - 0.1, GH_H + 1.0, 0.6, PAL.brassDk, { top: false });
    p.dome(-7.5, 4.5, GH_H + 1.0, 1.4, 0.8, BRASS, { spec: true });
    p.cap(-5, -13.6, 6.0, -5, 13.6, 6.0, 1.05, PAL.ironDk, { spec: true, dp: [-5, 0, 6.5] });
    for (const sd of [-1, 1]) p.box(-5, sd * 13.4, 6.0, 1.3, 0.35, 1.3, PAL.brassDk, { spec: true, dp: [-5, sd * 14, 6] });
    // the brass mantlet and the gun: recoil sleeve, a long tube banded in brass, a slotted muzzle brake
    p.ell(11.4, 0, GZ, 3.2, 5.6, 4.0, BRASS, { clip: [0, 0, 3.2], spec: true, dp: [13, 0, GZ] });
    p.cap(13 + rc, 0, GZ, 22 + rc, 0, GZ, 3.1, "#3c3d43", { spec: true, butt: true, dp: [17, 0, GZ] });
    p.cap(14 + rc, 0, GZ, 44.5 + rc, 0, GZ, 2.5, "#2e2f35", { spec: true, r1: 2.1, dp: [29, 0, GZ] });
    for (const x of [22.5, 30, 37.5]) p.cap(x + rc, 0, GZ, x + 1.2 + rc, 0, GZ, 2.7 - (x - 22) * 0.02, PAL.brassDk, { ol: false, butt: true, dp: [x, 0, GZ + 0.1] });
    p.box(45.6 + rc, 0, GZ, 2.3, 2.9, 2.7, PAL.ironDk, { spec: true, bevel: true, dp: [46, 0, GZ],
      decor: { t: (ctx, w, h) => { ctx.fillStyle = "#050505"; ctx.fillRect(1.3, 0, 0.8, h); ctx.fillRect(2.9, 0, 0.8, h); }, f: (ctx, w, h) => { ctx.fillStyle = "#050505"; ctx.fillRect(1.3, 0, 0.8, h); ctx.fillRect(2.9, 0, 0.8, h); }, b: (ctx, w, h) => { ctx.fillStyle = "#050505"; ctx.fillRect(1.3, 0, 0.8, h); ctx.fillRect(2.9, 0, 0.8, h); },
        e: (ctx, w, h) => { ctx.fillStyle = "#050505"; ctx.beginPath(); ctx.arc(w / 2, h / 2, 1.7, 0, TAU); ctx.fill(); } } });
    if (!dead) p.mark("muzzle", 48.2 + rc, 0, GZ);
    if (fk >= 0 && fk < 0.3) {
      const k = 1 - fk / 0.3;
      p.flash(48.2 + rc, 0, GZ, 1, 0, 0, 7.5, k); p.glow(50, 0, GZ, 26, "#ffb347", 0.65 * k, { db: 80 });
      for (const sd of [-1, 1]) p.flash(46 + rc, sd * 2.6, GZ, 0.15, sd, 0, 3.4, k);   // the brake's side jets
      p.light(52, 0, GZ, 110, "#ffc070", 0.9 * k);
    }
    if (fk >= 0) for (let i = 0; i < 8; i++) {                                         // a ring of smoke rolling out
      const a = i / 8 * TAU, r = 2.5 + fk * 9, c = [50 + fk * 14, Math.cos(a) * r, GZ + Math.sin(a) * r * 0.8 + fk * 5];
      p.at(...c, (ctx) => { ctx.fillStyle = `rgba(214,208,198,${0.5 * (1 - fk)})`; ctx.beginPath(); ctx.arc(0, 0, 2.4 + fk * 3.6, 0, TAU); ctx.fill(); }, { db: 70 });
    }
  }
  // stowage on a fender (x the middle of the piece): a tool chest, oil drums, spare track links, a cable reel
  function stowage(p, x, sd, kind) {
    const y = sd * 29.6, z = 17.85;
    if (kind === 0) {
      p.box(x, y, z + 1.4, 3.6, 2.2, 1.4, "#4a3a26", { bevel: true, decor: { t: (ctx, w, h, pass) => { if (!pass) { ctx.fillStyle = PAL.ironDk; ctx.fillRect(1.6, 0, 0.6, h); ctx.fillRect(w - 2.2, 0, 0.6, h); } } } });
    } else if (kind === 1) {
      for (const dx of [-1.7, 1.7]) p.vcyl(x + dx, y, z, z + 3.6, 1.55, "#3d4a3a", { top: "#2c3529", spec: true });
    } else if (kind === 2) {
      p.box(x, y, z + 0.4, 4.6, 2.6, 0.4, "#3a2c1c");            // a rack of brass shells for the bow gun
      for (let i = 0; i < 3; i++) { const yy = y + (i - 1) * 1.6; p.cap(x - 3.6, yy, z + 1.5, x + 3.6, yy, z + 1.5, 0.75, BRASS, { r1: 0.3, spec: true }); }
    } else {
      p.cap(x, y - 2.4, z + 2.1, x, y + 2.4, z + 2.1, 2.1, "#6a4a2c", { butt: true });
      p.cap(x, y - 1.9, z + 2.1, x, y + 1.9, z + 2.1, 2.3, "#5a5246", { butt: true, ol: false });
    }
  }
  function landship(p, s) {
    const q = pose(s), col = s.col, dk = q.dead, dead = dk >= 0, liveM = s.v === "m" && !dead;
    const steel = hex(mix("#5f6168", col, 0.08)), steelLt = hex(mix("#73767d", col, 0.05)), skc = hex(mix(col, "#34353a", 0.3));
    const off = q.mv ? q.ph * LS_STRIDE : 0, fk = q.fire >= 0 && !dead ? q.fire : -1;
    const od = s.pose === "overdrive", odk = od ? Math.max(0.3, Math.sin(Math.PI * (0.15 + 0.85 * s.f))) : 0, ph = s.f * TAU;
    const brk = dead ? ramp(dk, 0.1, 0.6) : 0, burst = dead ? 1 - ramp(dk, 0, 0.35) : 0;
    const bob = q.mv ? Math.sin(q.ph * TAU * 2) * 0.35 : 0, pitch = q.mv ? Math.sin(q.ph * TAU) * 0.006 : 0;
    // which way a local direction faces the viewer for this facing (pieces on the far flank, the far end of the
    // hull, are drawn before the hull so it hides them; on the near flank, after it)
    const sy = Math.sin(s.yaw || 0), cy = Math.cos(s.yaw || 0), vis = (nx, ny, nz) => (nx * sy + ny * cy) * OB.C + nz * OB.S > 0;
    const nearY = (sd) => vis(0, sd, 0.25), bowVis = vis(1, 0, 0.35);
    // The model is drawn in layers, each sorted on its own and flushed before the next, from the back out: the far
    // skirts, the tracks, the fenders, the near skirts and the far flank's fittings, the hull and its deck, then all
    // that stands on the deck and the near flank's fittings. (Its long faces sorted together by their centres would
    // cross: the deck over the bridge, a track's top run over its fender.)
    p.push();
    if (fk >= 0) {                                                               // the hull rocks back on the shot, then forward
      const rock = tabL(LS_ROCK, fk), piv = rock > 0 ? -60 : 60;
      p.tr(tabL(LS_SLIDE, fk), 0, 0); p.tr(piv, 0, 0); p.ry(-rock); p.tr(-piv, 0, 0);
    }
    if (dead) p.tr(0, 0, -1.5 * brk);
    // each half of the ship in its frame: in the death they break apart at BRK, the middle sinking, the ends rising;
    // upper: the hull's own sway on its suspension (all but the running gear)
    const half = (fore, upper, fn) => {
      p.push();
      if (brk) { p.tr(BRK, 0, -4.5 * brk); p.ry((fore ? -0.1 : 0.09) * brk); p.rx((fore ? 0.05 : 0.08) * brk); p.tr(-BRK, 0, 0); }
      if (upper) { p.tr(0, 0, bob); p.ry(pitch); }
      fn();
      p.pop();
    };
    const both = (upper, fn) => { half(false, upper, () => fn(false)); half(true, upper, () => fn(true)); };
    const skirts = (near) => both(false, (fore) => { for (const sd of [-1, 1]) if (nearY(sd) === near) for (const [a, b] of LS_SKIRT) if ((a >= BRK) === fore) skirt(p, a, b, sd, skc, near); });
    // the far skirts; the tracks; the fenders
    skirts(false); p.flush();
    both(false, (fore) => { for (const sd of [-1, 1]) if (fore) trackUnit(p, 9, 60, sd, off); else trackUnit(p, -60, -7, sd, off); });
    p.flush();
    both(false, (fore) => { for (const sd of [-1, 1]) if (fore) fender(p, BRK, 58, sd, col, steel, 1); else fender(p, -60, BRK, sd, col, steel, -1); });
    p.flush();
    // the near skirts and the far flank's fittings; then the hull; then the near flank's and the deck's
    skirts(true);
    both(true, (fore) => flank(fore, false));
    p.flush();
    both(true, (fore) => {
      const R = LS_HULL.map(([z, ring]) => [z, hullChain(ring, fore)]), deck = R[2][1];
      loft(p, R, false, steel, { mat: { name: "iron", a: 0.5 }, decor: (ctx, pass, w, h, L, j) => hullSide(ctx, pass, w, h, L, j, col, fore ? 11 : 12) });
      p.poly(deck.map(([x, y]) => [x, y, DECK]), "#7a5c3e", { mat: { name: "planks", scale: 0.55, a: 0.85 }, frame: [[-62, -29, DECK], [1, 0, 0], [0, 1, 0]], w: 130, h: 58, dp: [0, 0, DECK - 20],
        decor: (ctx, pass) => {
          if (pass) return;
          ctx.beginPath(); deck.forEach(([x, y], i) => i ? ctx.lineTo(x + 62, y + 29) : ctx.moveTo(x + 62, y + 29)); ctx.closePath();
          ctx.lineJoin = "round"; ctx.lineWidth = 5.7; ctx.strokeStyle = "rgba(20,16,12,.6)"; ctx.stroke();
          ctx.lineWidth = 5; ctx.strokeStyle = "#5a5c62"; ctx.stroke();
        } });
      if (brk) {                                                                 // the torn bulkhead where it broke
        const sec = LS_HULL.map(([z, r]) => [BRK + (fore ? 0.4 : -0.4), r[6][1], z]);
        p.poly(sec.concat(sec.slice().reverse().map(([x, y, z]) => [x, -y, z])), "#2a221c", { dp: [BRK, 0, 16] });
      }
    });
    p.flush();
    both(true, (fore) => {
      flank(fore, true);
      if (fore) foreWorks(); else aftWorks();
      railing(p, hullChain(LS_HULL[2][1], fore).map(([x, y]) => [x - Math.sign(x) * 0.6, y - Math.sign(y) * 0.8]), DECK, 7);
      if (brk) p.glow(BRK, 0, 22, 18, "#ff7a2a", 0.7 * brk, { db: 6e6 });
    });
    function flank(fore, near) {
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        if (nearY(sd) !== near) continue;
        // stowage on the fenders between the skirts' bolts
        const st = fore ? [[22, 0], [36, 1], [50, 2]] : [[-20, 3], [-34, 0], [-50, 1]];
        for (const [x, k] of st) stowage(p, x + (sd > 0 ? 0 : 3), sd, (k + (sd > 0 ? 0 : 2)) % 4);
        if (!fore) continue;
        // the flamethrower sponsons on the flanks (the heads are live while the mounts are in use)
        const m = LS.flame[i];
        p.vcyl(m[0], m[1], 17.8, 23.2, 6.6, steel, { top: IRON_DK, ao: 0.3 });
        p.vcyl(m[0], m[1], 19.4, 21.0, 6.68, col, { top: false });
        p.vcyl(m[0], m[1], 23.0, 23.8, 5.4, BRASS, { top: PAL.brassDk, spec: true });
        if (!liveM) flameHead(p, m, relYaw(s, LS.rest[i]), 9, q.t, steel);
        // a hawse anchor on the bow
        const x = 50, y = sd * 12.3, z = 21.5;
        p.cap(x, y, z + 3.6, x, y, z - 3.4, 0.55, IRON_DK, { dp: [x, y * 1.3, z] });
        p.cap(x - 2.3, y, z + 3.1, x + 2.3, y, z + 3.1, 0.45, IRON_DK, { dp: [x, y * 1.3, z + 3] });
        p.chain([[x - 3.1, y, z - 1.3], [x - 2, y, z - 3.5], [x, y, z - 4.1], [x + 2, y, z - 3.5], [x + 3.1, y, z - 1.3]], 0.5, 0.5, IRON_DK, { dp: [x, y * 1.3, z - 3] });
        p.ell(x, y, z + 4.6, 0.8, 0.3, 0.8, IRON_DK, { dp: [x, y * 1.3, z + 4.6] });
      }
      if (fore && bowVis === near) {
        // the ram plough between the front tracks: hazard stripes in the owner's colour, teeth along its edge
        for (const sd of [-1, 1]) {
          const qq = [[57, sd * 21, 13.5], [64.5, 0, 13.5], [70, 0, 0.8], [57, sd * 21, 0.8]];
          p.poly(qq, IRON, { mat: { name: "iron", a: 0.5 }, bevel: true, dp: [66, sd * 9, 7], frame: [qq[0], [7.5, -sd * 21, 0], [0, 0, -1]], w: 22.3, h: 12.7,
            decor: (ctx, pass) => { if (pass) return; ctx.save(); ctx.beginPath(); ctx.rect(0, 1.5, 23, 7.5); ctx.clip(); ctx.fillStyle = col; for (let x = -12; x < 26; x += 5) { ctx.beginPath(); ctx.moveTo(x, 9); ctx.lineTo(x + 2.5, 9); ctx.lineTo(x + 9, 1.5); ctx.lineTo(x + 6.5, 1.5); ctx.closePath(); ctx.fill(); } ctx.restore(); rivRow(ctx, 1, 22, 0.9, 2.6, "#c0c2c8"); rivRow(ctx, 1, 22, 10.6, 2.6, "#c0c2c8"); } });
          for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, x = 70 - 13 * t, y = sd * 21 * t; p.cap(x, y, 1.0, x + 2.6, y + sd * 0.8, 0.6, 0.7, PAL.ironLt, { spec: true, r1: 0.2, dp: [x + 4, y, 1] }); }
        }
        p.poly([[57, -21, 13.5], [64.5, 0, 13.5], [57, 21, 13.5]], IRON, { dp: [60, 0, 13.6],  });
        p.seg(64.5, 0, 13.5, 70, 0, 0.8, BRASS, 0.9, { dp: [72, 0, 7] });
      }
    }
    // the bow's fittings, the gunhouse's barbette, the bridge and mast, the fore funnel
    function foreWorks() {
      for (const sd of [-1, 1]) {
        p.vcyl(57.5, sd * 2.6, DECK - 0.1, DECK + 0.4, 1.1, "#1a1a1d", { top: "#050505" });   // hawse pipes, chains to the capstan, bollards
        p.chain([[55.4, sd * 0.9, DECK + 1.6], [56.6, sd * 1.8, DECK + 0.6], [57.5, sd * 2.6, DECK + 0.4]], 0.35, 0.35, "#3a3b40", { ol: false });
        for (const dx of [0, 2.4]) p.vcyl(51 + dx, sd * 7, DECK - 0.1, DECK + 1.9, 0.8, IRON_DK, { top: IRON });
      }
      p.vcyl(55, 0, DECK - 0.1, DECK + 2.2, 2.0, PAL.ironDk, { top: PAL.brassDk, spec: true,  });
      // the gunhouse's barbette (the gunhouse itself is drawn with the hull's motion, or flung in the death)
      p.vcyl(GUN, 0, DECK - 0.3, DECK + 2.6, 12.2, IRON, { top: dead ? "#120c08" : IRON_DK, mat: { name: "iron", a: 0.4 }, ao: 0.3 });
      p.vcyl(GUN, 0, DECK + 2.3, DECK + 2.8, 12.5, BRASS, { top: false, spec: true });
      if (dead) { p.ell(GUN, 0, DECK + 2.7, 9.5, 9.5, 0.4, "#1a0e06", { flat: "#1a0e06", ol: false, dp: [GUN, 0, DECK + 2.9] }); p.glow(GUN, 0, DECK + 4, 14, "#ff8a30", 0.7 * (0.6 + 0.4 * Math.sin(dk * 30)), { db: 6e6 }); p.light(GUN, 0, DECK + 6, 70, "#ff8a3a", 0.7); }
      // the forward deckhouse and the bridge over it, its wings to either side
      const wins = (n, x0, gap, ww, hh, y) => (ctx, w, h, pass) => {
        for (let i = 0; i < n; i++) OB.DECO.win(ctx, x0 + i * gap, y, ww, hh, dead ? 0 : pass, { square: true, frame: PAL.brass, dark: dead });
        if (!pass) { ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fillRect(0, 0, w, 0.7); rivRow(ctx, 1.2, w - 1, h - 1.0, 2.8); }
      };
      const dhSide = (ctx, w, h, pass) => {
        for (let i = 0; i < 4; i++) porthole(ctx, 2.8 + i * 4.2, h * 0.45, 1.05, pass, !dead && i !== 2);
        if (pass) return;
        ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.3);
        rivRow(ctx, 1.2, w - 1, 2.1, 2.8); rivRow(ctx, 1.2, w - 1, h - 1.0, 2.8);
        ctx.fillStyle = "#26272c"; ctx.fillRect(w - 4.2, h * 0.2, 2.6, h * 0.8);       // a door
        ctx.fillStyle = PAL.brass; ctx.fillRect(w - 2.3, h * 0.6, 0.5, 0.5);
      };
      p.box(12, 0, DECK + 4, 9.5, 11, 4, steelLt, { mat: { name: "iron", a: 0.45 }, bevel: true, ao: 0.3, decor: { f: dhSide, b: dhSide, e: wins(3, 3.5, 6, 2.4, 3, 2.2), w: wins(2, 6, 7, 2.4, 3, 2.2) } });
      p.box(14.5, 0, DECK + 11.6, 5.6, 13.6, 3.6, steelLt, { mat: { name: "iron", a: 0.45 }, bevel: true, ao: 0.2,
        decor: { e: wins(7, 1.3, 3.75, 2.5, 3.2, 1.3), f: wins(3, 1.2, 3.6, 2.2, 3.2, 1.3), b: wins(3, 1.2, 3.6, 2.2, 3.2, 1.3), w: wins(4, 6, 4.6, 2.2, 3, 1.3),
          t: (ctx, w, h, pass) => { if (!pass) { ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 0.4; ctx.strokeRect(1, 1, w - 2, h - 2); rivRow(ctx, 1.5, w - 1, 0.6, 2.5, "#c0c2c8"); } } } });
      const bt = DECK + 15.2;
      railing(p, [[9.4, -13], [19.6, -13], [19.6, 13], [9.4, 13]], bt, 3.4);
      // running lights on the bridge wings (port red, starboard green), the searchlight, a rangefinder, the officer
      for (const sd of [-1, 1]) {
        const c = sd < 0 ? "#ff3a2a" : "#3aff7a";
        p.box(16, sd * 13.9, DECK + 12.6, 1.0, 0.5, 0.8, "#1a1a1c", { dp: [16, sd * 14.5, DECK + 12.6] });
        p.ell(16.9, sd * 14.0, DECK + 12.6, 0.45, 0.55, 0.6, dead ? "#333" : c, { emit: !dead, ol: false, dp: [17.5, sd * 14.6, DECK + 12.6] });
        if (!dead) p.light(17, sd * 14.2, DECK + 12.6, 16, c, 0.75, { night: true });
      }
      p.vcyl(17.4, 0, bt - 0.1, bt + 1.6, 1.0, PAL.ironDk, { top: false });
      p.cap(15.8, 0, bt + 2.8, 19.2, 0, bt + 2.8, 2.0, BRASS, { spec: true, butt: true,  });
      p.ell(19.3, 0, bt + 2.8, 0.25, 1.75, 1.75, dead ? "#444" : "#fff4d8", { emit: !dead, ol: false, dp: [20.5, 0, bt + 2.8] });
      p.vcyl(11.5, 0, bt - 0.1, bt + 1.2, 0.5, PAL.ironDk, { top: false });
      p.cap(11.5, -5.5, bt + 1.6, 11.5, 5.5, bt + 1.6, 0.75, PAL.ironDk, { spec: true });
      if (!dead) sailor(p, 17.5, 10.8, bt, "#ece6d4");
      // the mast: a crow's nest with a lookout, a yard with halyards, a wireless aerial aft, the owner's long pennant
      const mx = 6.5, mTop = DECK + 44;
      p.cap(mx, 0, DECK + 8, mx, 0, mTop, 0.85, "#2c2c31", { r1: 0.45, spec: true });
      p.vcyl(mx, 0, DECK + 30, DECK + 32.2, 2.5, steelLt, { top: IRON_DK,  });
      p.vcyl(mx, 0, DECK + 32, DECK + 32.5, 2.7, BRASS, { top: false });
      if (!dead) sailor(p, mx, 0.6, DECK + 31.6);
      p.cap(mx, -7.5, DECK + 37, mx, 7.5, DECK + 37, 0.35, "#2c2c31");
      for (const sd of [-1, 1]) p.seg(mx, sd * 7.5, DECK + 37, 12, sd * 11, DECK + 8, "#3a3a3e", 0.22, { noShadow: true });
      p.seg(mx, 0, mTop - 1, -55, 0, DECK + 20, "#2c2c31", 0.22, { noShadow: true });
      if (!dead) {
        const wv = (i) => Math.sin(ph + i * 0.9) * (0.5 + i * 0.35), N = 6, top = [], bot = [];
        for (let i = 0; i <= N; i++) { const x = mx - i * 3.0; top.push([x, wv(i), mTop - 0.3 - i * 0.05]); bot.push([x, wv(i), mTop - 2.8 + i * 0.36]); }
        for (let i = 0; i < N; i++) p.poly([top[i], top[i + 1], bot[i + 1], bot[i]], col, { back: sh(col, -0.3), dp: [top[i][0], 0, mTop - 1] });
      }
      // the fore half of the boiler casing, the fore funnel, cowl vents
      casing(BRK, 1.5);
      if (!dead) funnel(p, -4, CZ, 24, col, null); else funnel(p, -4, CZ, 24, col, { rx: -1.35 * ramp(dk, 0.08, 0.45), ry: 0.15 * ramp(dk, 0.08, 0.45) });
      for (const sd of [-1, 1]) cowl(p, 0, sd * 13.4, 1, 5.5);
    }
    // the boiler casing from x0 to x1: furnace ports glowing through grates, a grated skylight on top
    function casing(x0, x1) {
      const hot = dead ? Math.max(0, 1 - dk * 1.5) : 0.6 + odk * 0.4;
      const side = (ctx, w, h, pass) => {
        const n = Math.max(1, Math.round(w / 6.5));
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5) * w / n, y = h * 0.52;
          if (!pass) { ctx.fillStyle = "#1c1c20"; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill(); ctx.strokeStyle = PAL.brassDk; ctx.lineWidth = 0.5; ctx.stroke(); continue; }
          if (hot > 0) { ctx.fillStyle = `rgba(255,${150 + 80 * odk | 0},${60 + 120 * odk | 0},${0.9 * hot})`; ctx.beginPath(); ctx.arc(x, y, 1.15, 0, TAU); ctx.fill(); ctx.fillStyle = "rgba(30,14,6,.85)"; for (let k = -1; k <= 1; k++) ctx.fillRect(x - 1.2, y + k * 0.6 - 0.12, 2.4, 0.24); }
        }
        if (!pass) { ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(0, 0, w, 0.6); rivRow(ctx, 1, w - 1, 1.2, 2.6); rivRow(ctx, 1, w - 1, h - 0.9, 2.6); }
      };
      const top = (ctx, w, h, pass) => {
        const gx = w * 0.15, gw = w * 0.7;
        if (!pass) { ctx.fillStyle = "#1a1612"; ctx.fillRect(gx, h * 0.3, gw, h * 0.4); ctx.fillStyle = "#4a4c52"; for (let x = gx; x < gx + gw; x += 1.2) ctx.fillRect(x, h * 0.3, 0.45, h * 0.4); rivRow(ctx, 1, w - 1, 0.8, 2.6, "#c0c2c8"); rivRow(ctx, 1, w - 1, h - 0.8, 2.6, "#c0c2c8"); return; }
        if (hot > 0) { ctx.fillStyle = `rgba(255,${120 + 90 * odk | 0},40,${0.45 * hot})`; for (let x = gx + 0.5; x < gx + gw; x += 1.2) ctx.fillRect(x, h * 0.32, 0.7, h * 0.36); }
      };
      p.box((x0 + x1) / 2, 0, DECK + 3.25, (x1 - x0) / 2, 7, 3.25, steel, { mat: { name: "iron", a: 0.45 }, bevel: true, ao: 0.35, decor: { f: side, b: side, t: top } });
      if (hot > 0) for (const sd of [-1, 1]) p.light((x0 + x1) / 2, sd * 8, DECK + 3, 50, "#ff9040", (0.55 + odk * 0.45) * hot);
      if (odk > 0) for (const sd of [-1, 1]) p.glow((x0 + x1) / 2, sd * 7.3, DECK + 3.4, 6 + odk * 6, "#ff8a30", 0.6 * odk, { db: 20 });
    }
    // aft: the rest of the casing and the aft funnel, safety valves, the anti-air turrets' barbettes, the aft
    // deckhouse with its engine-room skylight, lifeboats, the ensign and the stern lamp
    function aftWorks() {
      casing(-27, BRK);
      if (!dead) funnel(p, -18, CZ, 25, col, null); else funnel(p, -18, CZ, 25, col, { rx: 0.6 * ramp(dk, 0.12, 0.5), ry: -1.0 * ramp(dk, 0.12, 0.5) });
      for (const sd of [-1, 1]) {
        p.vcyl(-11, sd * 3.2, DECK + 6.4, DECK + 10, 0.75, BRASS, { top: PAL.brassDk, spec: true });             // safety valves
        p.ball(-11, sd * 3.2, DECK + 10.3, 0.75, BRASS, { spec: true });
        if (odk > 0) p.puffs(-11, sd * 3.2, DECK + 10.5, s.f * 1.2 + (sd > 0 ? 0.5 : 0), 5, { rise: 34, size: 2.6, drift: -8, rate: 1.6 });
        cowl(p, -12, sd * 10.6, 1, 5);
        cowl(p, -39, sd * 9.5, -1, 3.5);
        const m = LS.aa[sd > 0 ? 1 : 0];
        p.vcyl(m[0], m[1], DECK - 0.3, m[2], 7, IRON, { top: IRON_DK, ao: 0.3 });
        p.vcyl(m[0], m[1], m[2] - 0.4, m[2] + 0.1, 7.2, BRASS, { top: false, spec: true });
        if (!liveM) aaTurret(p, m, relYaw(s, LS.rest[sd > 0 ? 3 : 2]), 0, 0, col);
        // a lifeboat under its canvas cover in chocks, on davits
        const ly = sd * 19.5;
        p.ell(-49, ly, DECK + 1.9, 5.8, 1.9, 1.5, "#6e4a2a");
        p.ell(-49, ly, DECK + 2.7, 4.6, 1.5, 0.55, "#8c8468", { db: 0.5, ol: false });
        p.box(-49, ly, DECK + 3.0, 4.2, 0.15, 0.15, "#5a5444", { db: 0.6, ol: false });
        for (const dx of [-4, 4]) p.chain([[-49 + dx, sd * 23, DECK], [-49 + dx, sd * 23, DECK + 5], [-49 + dx, sd * 20.8, DECK + 6]], 0.35, 0.3, "#2c2c31");
      }
      const dhs = (ctx, w, h, pass) => { for (let i = 0; i < 2; i++) porthole(ctx, 3 + i * 4.5, h * 0.45, 1.0, pass, !dead); if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.2); rivRow(ctx, 1, w - 1, h - 0.9, 2.6); } };
      p.box(-40.5, 0, DECK + 3, 5.5, 7, 3, steelLt, { bevel: true, ao: 0.3,
        decor: { f: dhs, b: dhs, w: (ctx, w, h, pass) => { if (!pass) { ctx.fillStyle = "#26272c"; ctx.fillRect(w / 2 - 1.4, h * 0.2, 2.8, h * 0.8); ctx.fillStyle = PAL.brass; ctx.fillRect(w / 2 + 0.8, h * 0.6, 0.5, 0.5); } },
          t: (ctx, w, h, pass) => { const gx = 2.5, gy = 3, gw = w - 5, gh = h - 6; if (!pass) { ctx.fillStyle = PAL.brassDk; ctx.fillRect(gx - 0.6, gy - 0.6, gw + 1.2, gh + 1.2); ctx.fillStyle = "#1a2028"; ctx.fillRect(gx, gy, gw, gh); ctx.fillStyle = "rgba(200,225,255,.3)"; ctx.fillRect(gx, gy, gw, 0.6); return; } if (!dead) { ctx.fillStyle = "rgba(255,206,130,.55)"; ctx.fillRect(gx + 0.3, gy + 0.8, gw - 0.6, gh - 1.1); } ctx.fillStyle = PAL.brassDk; for (let x = gx; x < gx + gw; x += 2) ctx.fillRect(x, gy, 0.35, gh); } } });
      // the ensign on its staff at the stern, in the owner's colour with a brass cog
      const ex = -58.5, ez = DECK + 19;
      p.cap(-57.5, 0, DECK, ex, 0, ez + 0.5, 0.42, "#2c2c31");
      p.ball(ex, 0, ez + 0.9, 0.55, BRASS, { spec: true });
      if (!dead) {
        const a1 = Math.sin(ph) * 0.35, a2 = a1 + Math.sin(ph + 1.2) * 0.45, L1 = 4.6, L2 = 4.4;
        const p1 = [ex - Math.cos(a1) * L1, Math.sin(a1) * L1], p2 = [p1[0] - Math.cos(a2) * L2, p1[1] + Math.sin(a2) * L2];
        const f1 = [[ex, 0, ez], [p1[0], p1[1], ez - 0.2], [p1[0], p1[1], ez - 5.8], [ex, 0, ez - 6]];
        p.poly(f1, col, { back: sh(col, -0.3), frame: [f1[0], [p1[0] - ex, p1[1], 0], [0, 0, -1]], w: L1, h: 6, decor: (ctx, pass) => { if (!pass) { ctx.fillStyle = PAL.brassLt; ctx.save(); ctx.translate(L1 - 0.6, 3); OB.DECO.gear(ctx, 1.7, 7, 0.72); ctx.fill(); ctx.restore(); } } });
        p.poly([[p1[0], p1[1], ez - 0.2], [p2[0], p2[1], ez - 0.5], [p2[0], p2[1], ez - 5.5], [p1[0], p1[1], ez - 5.8]], col, { back: sh(col, -0.3) });
      }
      p.ball(-61.3, 0, DECK + 1.4, 0.6, dead ? "#444" : "#fff0c0", { emit: !dead, ol: false, dp: [-62, 0, DECK + 1.4] });
      if (!dead) p.light(-62, 0, DECK + 1.5, 22, "#fff0c0", 0.6, { night: true });
      for (const sd of [-1, 1]) for (const dx of [0, 2.4]) p.vcyl(-54 + dx, sd * 9.5, DECK - 0.1, DECK + 1.9, 0.8, IRON_DK, { top: IRON });
    }
    // the gunhouse: with the hull, kicking on its ring as the gun fires; in the death blown off, crashing down
    // askew on the fender nearer the viewer (kept inside the sprite's box)
    p.push();
    if (dead) {
      const t = clamp((dk - 0.03) / 0.72, 0, 1), sm2 = sm(t), side = cy >= 0 ? 1 : -1;
      p.tr(GUN + 4 * t, side * 33 * t, DECK + 2.6 + 140 * t - 152 * t * t + 2 * sm2); p.rx(-side * 1.05 * sm2); p.rz(0.5 * t); p.ry(-0.35 * t);
    } else {
      p.tr(0, 0, bob); p.ry(pitch);
      p.tr(GUN, 0, DECK + 2.6);
      if (fk >= 0) p.tr(tabL(LS_KICK, fk), 0, 0);
    }
    gunhouse(p, col, fk >= 0 ? tabL(LS_BARREL, fk) : 0, fk, dead);
    if (dead) p.glow(0, 0, 4, 9, "#ff8a30", 0.6 * ramp(dk, 0.7, 1), { db: 6e6 });
    p.pop();
    // the blast of the bow cannon: dust thrown off the ground ahead
    if (fk >= 0 && fk < 0.9) for (let i = 0; i < 16; i++) {
      const a = (OB.hash(i, 1, 77) - 0.5) * 2.4, d = 6 + OB.hash(i, 2, 77) * 22, r = d * (0.6 + fk * 1.1), k = 1 - fk / 0.9;
      p.at(80 + Math.cos(a) * r * 0.7 + fk * 10, Math.sin(a) * r, 1 + fk * (3 + OB.hash(i, 3, 77) * 6), (ctx) => { ctx.fillStyle = `rgba(${186 + i % 3 * 10},${168 + i % 3 * 8},132,${0.42 * k})`; ctx.beginPath(); ctx.arc(0, 0, 2.2 + fk * 6 + OB.hash(i, 4, 77) * 2, 0, TAU); ctx.fill(); }, { db: 60 });
    }
    // the light of the furnaces up the funnels and of the ports along the hull (dusk and night)
    if (!dead) {
      p.light(-11, 0, DECK + 30, 38, "#ff9040", 0.3 + odk * 0.4, { glow: false });
      p.light(16, 0, DECK + 10, 50, "#ffd890", 0.6, { night: true });
      p.light(0, 0, 22, 85, "#ffc878", 0.3, { night: true, glow: false });
    }
    p.pop();
    // overdrive: steam bursting from the flanks
    if (odk > 0) {
      for (const sd of [-1, 1]) for (const x of [-30, -2, 30]) for (let i = 0; i < 4; i++) {
        const k = (s.f * 1.4 + i / 4 + x * 0.013) % 1;
        p.at(x - k * 6, sd * (35 + k * 12), 14 + k * 10, (ctx) => { ctx.fillStyle = `rgba(238,238,234,${0.55 * (1 - k) * odk})`; ctx.beginPath(); ctx.arc(0, 0, 2.2 + k * 5, 0, TAU); ctx.fill(); }, { db: 200 });
      }
      for (const [x, h] of [[-4, 24], [-18, 25]]) { p.glow(x, 0, CZ + h + 1, 6 + odk * 5, "#ff9a40", 0.7 * odk, { db: 300 }); p.light(x, 0, CZ + h, 40, "#ff9040", 0.6 * odk, { glow: false }); }
    }
    if (dead) {
      // the burst: a white flash from the boilers, then fire at the break and smoke climbing; debris flung out; soot
      const k = ramp(dk, 0.05, 0.6);
      if (!p.shadow) p.add(5e6, () => { const c = p.ctx; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-atop"; c.fillStyle = `rgba(24,18,14,${0.55 * k})`; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); });
      if (burst > 0) { p.glow(-12, 0, 34, 40 + (1 - burst) * 60, "#fff0c0", 0.95 * burst, { db: 6e6 }); p.glow(-12, 0, 30, 70, "#ff8a30", 0.7 * burst, { db: 6e6 }); }
      for (const [x, y, z, r] of [[BRK, 0, 24, 18], [-18, 6, 30, 12], [20, -8, 28, 10], [-40, -10, 26, 9]]) {
        const a = ramp(dk, 0.1, 0.35) * (1 - dk * 0.35);
        for (let i = 0; i < 3; i++) p.glow(x + Math.sin(i * 2.3) * r * 0.4, y + Math.cos(i * 1.7) * r * 0.3, z + i * 2, r * (0.7 + 0.15 * i), i % 2 ? "#ffb347" : "#ff6a20", 0.75 * a, { db: 6e6 + i });
        p.puffs(x, y, z + 4, dk * 2.4 + x * 0.01, 4, { dark: true, rise: 70, size: r * 0.32, drift: 16, rate: 0.6 });
      }
      p.light(BRK, 0, 26, 140, "#ff8a3a", 0.95 * (1 - dk * 0.3));
      lsDebris(p, dk, 14, -10, 40, 30, [col, steel, PAL.brass, IRON_DK, "#7a5c3e"], 41);
    }
  }
  // live: the mounts while they are in use (variant "m": the flamethrower heads on the near side, both anti-air
  // turrets, each at the sim's angle and firing), funnel smoke (thicker on the move, after a shot and under overdrive)
  function landshipLive(p, s) {
    const e = s.e, ab = (e && e.ab) || {}, wa = ab.wa || [], wf = ab.wf || [], col = s.col, t = s.now;
    if (s.pose === "death") return;
    if (s.v === "m") {
      const steel = hex(mix("#5f6168", col, 0.08));
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        if (sd * Math.cos(s.yaw) < -0.15) continue;
        const a = e ? localAng(e, (e.face || 0) + (wa[i] != null ? wa[i] : LS.rest[i])) : LS.rest[i];
        flameHead(p, LS.flame[i], a, wf[i + 1] != null ? wf[i + 1] : 9, t + i, steel);
      }
      for (let j = 0; j < 2; j++) {
        const a = e ? localAng(e, (e.face || 0) + (wa[j + 2] != null ? wa[j + 2] : Math.PI)) : Math.PI, age = wf[j + 3] != null ? wf[j + 3] : 9;
        aaTurret(p, LS.aa[j], a, age < 0.15 ? -2 * (1 - age / 0.15) : 0, age < 0.08 ? 1 - age / 0.08 : 0, col);
      }
    }
    const odOn = ab.overdrive && ab.overdrive[0] > 0, mv = e && (e.fl & 1), shot = wf[0] != null && wf[0] < 1.6;
    for (const [x, h] of [[-4, 24], [-18, 25]]) p.puffs(x + 0.6, 0, CZ + h + 1, t + x * 0.1, odOn || shot ? 5 : 4, { dark: true, rise: odOn ? 46 : 34, size: odOn || shot ? 4.4 : 3.2, drift: 14, rate: odOn ? 1.2 : shot ? 1.0 : mv ? 0.7 : 0.35 });
    if (odOn) { p.glow(-11, 0, DECK + 28, 14, "#ff8a40", 0.25 + 0.1 * Math.sin(t * 9), { db: 5 }); p.light(-11, 0, DECK + 14, 90, "#ff8a40", 0.55 + 0.15 * Math.sin(t * 9)); }
  }
  OB.unit("landship", { draw: landship, live: landshipLive, sc: 1.0, top: 58, hit: 20, w: 94, box: { up: 66, w: 18, dn: 7 }, stride: LS_STRIDE, weapons: { cannon: "muzzle" },
    variant: lsVar,
    // the searchlight on the bridge roof sweeping the ground ahead (dusk and night)
    lights: (s) => s.pose === "death" ? null : [{ x: 19.6, y: 0, z: DECK + 18, r: 26, col: "#fff4d8", a: 0.85, night: true, cone: { yaw: Math.sin((s.now || 0) * 0.35 + ((s.e && s.e.id) || 0) * 1.7) * 0.7, spread: 0.2, len: 190 } }],
    state: (e, now) => {
      const ab = e.ab || {}, wf = ab.wf;
      if (wf && wf[0] != null) { if (e._wf0 != null && wf[0] + 0.05 < e._wf0) e._mainT = now - wf[0] * 1000; e._wf0 = wf[0]; }
      if (e._mainT && now - e._mainT < 1200) return { pose: "attack", f: (now - e._mainT) / 1200, t0: e._mainT };
      if (e.odT && now - e.odT < 1200) return { pose: "overdrive", f: (now - e.odT) / 1200, t0: e.odT };
      if (e.fl & 1) return { pose: "walk", f: ((e.walk || 0) / LS_STRIDE + e.id * 0.13) % 1 };     // (the ground covered: game.js walked())
      return { pose: "idle", f: ((now / 1000 + e.id * 0.61) / 2.4) % 1 };
    },
    muzzleAt: (e, w, x1, y1, x2, y2) => {
      if (w !== "flame" && w !== "autocannon") return null;
      const c = Math.cos(e.face || 0), sn = Math.sin(e.face || 0), side = -sn * (x1 - e.x) + c * (y1 - e.y) > 0 ? 1 : 0, fl = w === "flame";
      const m = (fl ? LS.flame : LS.aa)[side], a = localAng(e, Math.atan2(y2 - y1, x2 - x1)), L = fl ? LS.flameL : LS.aaL;
      return toMap(e, [m[0] + Math.cos(a) * L, m[1] + Math.sin(a) * L, m[2] + (fl ? LS.flameZ : LS.aaZ)], 1.0);
    },
    poses: { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 6, loop: true }, attack: { n: 6, dur: 1.2 }, overdrive: { n: 4, dur: 1.2 }, death: { n: 8, dur: 1.6 } } });

  // ------------------------------------------------------------------ co-op: the Nightrail Syndicate's train
  // (drawn a quarter larger than the top-down figures' px, like them: a train should loom over a Steam Walker)
  const turretVar = (e) => e.turret == null ? 0 : ((Math.round((e.turret - e.face) / TAU * 16) % 16) + 16) % 16;
  // the running gear either side of a car: a frame, spoked wheels, a coupling rod at work (rod: driving wheels),
  // buffers and couplings at both ends
  function railGear(p, x0, x1, hw, wheels, ph, rod) {
    for (const sd of [-1, 1]) {
      p.box((x0 + x1) / 2, sd * hw, 6.5, (x1 - x0) / 2, 2.4, 2.4, "#1c1c20", { decor: { f: sd > 0 ? (ctx, w, h) => rivets(ctx, w, h, "#55565c") : null, b: sd < 0 ? (ctx, w, h) => rivets(ctx, w, h, "#55565c") : null } });
      for (const wx of wheels) {
        p.ell(wx, sd * (hw + 2.6), 5.2, 5.0, 0.9, 5.0, "#3a3b42", { dp: [wx, sd * (hw + 4), 5] });
        for (let k = 0; k < 3; k++) { const a = ph * TAU + k * Math.PI / 3; p.seg(wx - Math.cos(a) * 4, sd * (hw + 3.6), 5.2 - Math.sin(a) * 4, wx + Math.cos(a) * 4, sd * (hw + 3.6), 5.2 + Math.sin(a) * 4, "#6a6c74", 0.45, { dp: [wx, sd * (hw + 5), 5] }); }
        p.ell(wx, sd * (hw + 3.6), 5.2, 1.2, 0.4, 1.2, PAL.brassDk, { ol: false, dp: [wx, sd * (hw + 6), 5] });
      }
      if (rod) { const a = ph * TAU, dx = Math.cos(a) * 3, dz = Math.sin(a) * 3; p.cap(wheels[0] + dx, sd * (hw + 4.2), 5.2 + dz, wheels[wheels.length - 1] + dx, sd * (hw + 4.2), 5.2 + dz, 0.7, IRON_LT, { spec: true, dp: [0, sd * (hw + 7), 5] }); }
    }
    for (const ex of [x0 - 1.5, x1 + 1.5]) { p.box(ex, 0, 8, 1.5, 2, 1.2, "#141416"); for (const sy of [-9, 9]) p.vcyl(ex + Math.sign(ex) * 1.5, sy, 6.5, 9.5, 1.6, "#2e2f34", { dp: [ex, sy, 8] }); }
  }

  // Armoured engine (gatling cupola): an armoured plough with the owner's colour on its edges, a dark boiler banded in
  // brass with aether feed pipes glowing along it, smokebox and headlamp throwing a beam, chimney and steam dome,
  // driving wheels and their rods, and the armoured cab in the owner's colour carrying a brass gatling cupola that
  // turns on its own (variant: its angle to the hull) and spins and flashes as it fires (f 0).
  function engine(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0, ta = (+s.v || 0) / 16 * TAU;
    const ph = mv ? q.ph : 0, cab = hex(mix(IRON, col, 0.42));
    p.push();
    if (dead) p.tr(0, 0, -1.5 * ramp(q.dead, 0, 0.8));
    railGear(p, -36, 30, 13, [-25, -11, 3], ph, true);
    for (const sd of [-1, 1]) {
      p.cap(14, sd * 13, 10, 27, sd * 13, 10, 3.4, "#2a2b30", { dp: [20, sd * 15, 10] });   // cylinders
      if (mv && (ph * 2 + (sd > 0 ? 0.5 : 0)) % 1 < 0.45) { const k = ((ph * 2 + (sd > 0 ? 0.5 : 0)) % 1) / 0.45; p.glow(30 + k * 6, sd * (16 + k * 10), 6, 3 + k * 8, "#ecebf0", 0.5 * (1 - k), { db: 20 }); }
    }
    // the plough
    p.poly([[29, -14, 13], [40, -3.5, 11], [42, -3.5, 1], [29, -14, 1]], IRON, { mat: { name: "iron", a: 0.5 } });
    p.poly([[40, -3.5, 11], [40, 3.5, 11], [42, 3.5, 1], [42, -3.5, 1]], IRON, { mat: { name: "iron", a: 0.5 } });
    p.poly([[29, 14, 13], [40, 3.5, 11], [42, 3.5, 1], [29, 14, 1]], IRON, { mat: { name: "iron", a: 0.5 } });
    p.poly([[29, -14, 13], [40, -3.5, 11], [40, 3.5, 11], [29, 14, 13]], IRON_LT);
    for (const sd of [-1, 1]) { p.seg(29, sd * 14, 13, 40, sd * 3.5, 11, col, 1.2); p.seg(40, sd * 3.5, 11, 42, sd * 3.5, 1, col, 1.2); }
    // footplate and boiler
    p.box(-3, 0, 12, 34, 11, 1.4, "#232428", { decor: { f: (ctx, w, h) => rivets(ctx, w, h, "#55565c"), b: (ctx, w, h) => rivets(ctx, w, h, "#55565c") } });
    p.cap(-13, 0, 21.5, 24, 0, 21.5, 8.6, "#4d4e56", { spec: true, mat: { name: "iron", a: 0.4 }, dp: [6, 0, 22] });
    for (const x of [-5, 5, 15]) hoop(p, x, 21.5, 8.85, 0.75, BRASS, s.yaw);
    const gl = 0.6 + 0.3 * Math.sin(q.t * 3);
    for (const sd of [-1, 1]) { p.cap(-12, sd * 7.4, 16, 22, sd * 7.4, 16, 0.6, "#5ff3e0", { emit: true, ol: false, dp: [5, sd * 10, 16] }); p.glow(5, sd * 8, 16, 6, "#5ff3e0", 0.18 * gl, { db: 5 }); }
    p.vcyl(24, 0, 12.5, 30.5, 9.2, "#3b3c42", { top: false, mat: { name: "iron", a: 0.4 } });   // smokebox
    p.ell(33.2, 0, 21.5, 0.6, 8, 8, "#3b3c42", { dp: [34, 0, 21] }); p.ball(33.8, 0, 21.5, 2, BRASS, { spec: true });
    p.ball(36, 0, 27, 2.6, "#fff2c0", { emit: true, ol: PAL.brassDk });                 // headlamp and its beam
    p.glow(48, 0, 14, 14, "#fff0be", 0.28, { db: -2 });
    p.glow(36, 0, 27, 5, "#fff2c0", 0.7, { db: 5 });
    p.light(37, 0, 27, 36, "#fff2c0", 0.85, { night: true, cone: { yaw: 0, spread: 0.28, len: 120 } }); p.light(5, 0, 16, 30, "#5ff3e0", 0.35, { glow: false });
    p.vcyl(20, 0, 28, 37, 3.2, "#17171a", { top: "#050505" }); p.vcyl(20, 0, 37, 39, 3.4, "#2a2a2e", { r1: 4.4, top: "#050505" });
    p.dome(9, 0, 29, 4.4, 3.6, BRASS, { spec: true });
    for (const sd of [-1, 1]) p.vcyl(0, sd * 3, 29, 31.5, 1.2, PAL.brassLt, { spec: true });
    if (mv || q.t) p.puffs(20, 0, 39, q.t + ph * 4, 4, { dark: true, rise: 34, size: 3.6, drift: -30, rate: mv ? 1.0 : 0.3 });
    // the armoured cab in the owner's colour, its gatling cupola
    p.box(-24.5, 0, 22.5, 12.5, 13.5, 9, cab, { mat: { name: "iron", a: 0.5 }, bevel: true, decor: {
      f: (ctx, w, h) => { rivets(ctx, w, h); ctx.fillStyle = col; ctx.fillRect(0, h * 0.18, w, 2.6); ctx.fillStyle = "#060607"; ctx.fillRect(w - 6, h * 0.35, 3, 1.6); },
      b: (ctx, w, h) => { rivets(ctx, w, h); ctx.fillStyle = col; ctx.fillRect(0, h * 0.18, w, 2.6); ctx.fillStyle = "#060607"; ctx.fillRect(3, h * 0.35, 3, 1.6); },
      e: (ctx, w, h) => { ctx.fillStyle = "#060607"; ctx.fillRect(w * 0.2, h * 0.3, 2.4, 1.6); ctx.fillRect(w * 0.7, h * 0.3, 2.4, 1.6); },
      t: (ctx, w, h) => { ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 0.6; ctx.strokeRect(2, 2, w - 4, h - 4); } } });
    p.push(); p.tr(-25, 0, 31.5); p.rz(ta);
    p.vcyl(0, 0, 0, 2.6, 6.4, BRASS, { top: false, spec: true, mat: { name: "brass", a: 0.35 } });
    p.dome(0, 0, 2.5, 6.0, 4.0, BRASS, { spec: true, mat: { name: "brass", a: 0.35 } });
    p.ell(0, 0, 6.6, 2.2, 2.2, 0.8, col, { ol: false });
    const spin = aim ? f * 6 : 0, rc = aim && f < 0.3 ? -1.5 * (1 - f / 0.3) : 0;
    p.box(4.5, 0, 3.4, 1.6, 2.4, 2.0, "#2c2d32");
    for (let k = 0; k < 3; k++) { const a = spin + k * TAU / 3; p.cap(5 + rc, Math.cos(a) * 1.4, 3.4 + Math.sin(a) * 1.4, 15 + rc, Math.cos(a) * 1.4, 3.4 + Math.sin(a) * 1.4, 0.6, "#1b1b1e", { spec: true }); }
    p.vcyl(13 + rc, 0, 1.6, 5.2, 2.4, "#2c2d32", { dp: [13, 0, 3] });
    p.mark("muzzle", 16, 0, 3.4);
    if (aim && f < 0.35) { const k = 1 - f / 0.35; p.flash(15.5 + rc, 0, 3.4, 1, 0, 0, 3, k); }
    p.pop();
    p.pop();
    if (dead) wreck(p, q.dead, 40, 26);
  }
  OB.unit("engine", { draw: engine, sc: 1.25, top: 40, hit: 16, w: 74, box: { up: 40 }, stride: 40, variant: turretVar, weapons: { gatling: "muzzle" },
    poses: { idle: { n: 2, dur: 2, loop: true }, walk: { n: 8, loop: true }, attack: { n: 3, dur: 0.3 }, death: { n: 6, dur: 1.6 } } });

  // Tank wagon (unarmed): a long riveted barrel strapped to a flat bed, banded in the owner's colour, sight glasses
  // showing the aether glowing inside, brass filler hatches on top.
  function wagon(p, s) {
    const q = pose(s), col = s.col, dead = q.dead >= 0, ph = q.mv ? q.ph : 0;
    p.push();
    railGear(p, -34, 34, 12.5, [-24, -13, 13, 24], ph, false);
    p.box(0, 0, 11.5, 35, 10.5, 1.4, "#2a2622", { mat: { name: "planks", a: 0.6 } });
    const tank = hex(mix("#55565c", col, 0.22));
    p.cap(-31, 0, 21.5, 31, 0, 21.5, 9, tank, { spec: true, mat: { name: "iron", a: 0.4 }, dp: [0, 0, 22] });
    for (const x of [-20, 0, 20]) hoop(p, x, 21.5, 9.2, 0.85, "#1a1a1d", s.yaw);   // straps
    for (const sd of [-1, 1]) p.cap(-30, sd * 8.9, 21.5, 30, sd * 8.9, 21.5, 1.7, col, { ol: false, dp: [0, sd * 12, 21.5] });   // the owner's band down each side
    p.cap(-28, 0, 30.4, 28, 0, 30.4, 1.4, col, { ol: false, dp: [0, 0, 32] });
    const gl = 0.6 + 0.4 * Math.sin(q.t * 2.4 + 1);
    for (const x of [-10, 10]) for (const sd of [-1, 1]) {
      p.ell(x, sd * 8.9, 21.5, 2.6, 0.5, 2.6, PAL.brassDk, { dp: [x, sd * 12, 22] });
      p.ell(x, sd * 9.2, 21.5, 1.8, 0.4, 1.8, "#5ff3e0", { emit: true, ol: false, dp: [x, sd * 13, 22] });
      p.glow(x, sd * 9.5, 21.5, 4, "#5ff3e0", 0.35 * gl, { db: 5 });
      if (sd > 0 && x < 0 && !dead) p.light(0, 0, 21.5, 40, "#5ff3e0", 0.35 * gl, { glow: false });
    }
    for (const x of [-25, 25]) { p.vcyl(x, 0, 29, 31.6, 2.6, BRASS, { spec: true }); p.ell(x, 0, 31.8, 2.6, 2.6, 0.6, PAL.brassLt, { ol: false }); }
    p.pop();
    if (dead) wreck(p, q.dead, 36, 24);
    if (dead && !p.shadow) p.glow(0, 0, 20, 30 * bump(q.dead, 0, 0.6), "#5ff3e0", 0.6, { db: 6e6 });   // the aether going up
  }
  OB.unit("wagon", { draw: wagon, sc: 1.25, top: 34, hit: 16, w: 66, box: { up: 40 }, stride: 40,
    poses: { idle: { n: 2, dur: 2, loop: true }, walk: { n: 8, loop: true }, death: { n: 6, dur: 1.6 } } });

  // Gun wagon (cannon turret; flak mount): an armoured box with sloped ends in iron warmed with the owner's colour,
  // owner stripes, firing slits, a turret with a long cannon that turns on its own (variant) and recoils (f 0), and a
  // twin flak mount aft drawn live: it swings onto its mark (aaT / aaA, from the game) and flashes.
  const GW_AA = [-22, 0, 23.5];
  function gunwagon(p, s) {
    const q = pose(s), col = s.col, aim = q.aim, f = q.fire, dead = q.dead >= 0, ta = (+s.v || 0) / 16 * TAU, ph = q.mv ? q.ph : 0;
    const body = hex(mix(IRON, col, 0.3));
    p.push();
    railGear(p, -34, 34, 13, [-24, -13, 13, 24], ph, false);
    const fp = [[-35, -8], [-29, -13.5], [29, -13.5], [35, -8], [35, 8], [29, 13.5], [-29, 13.5], [-35, 8]];
    prism(p, fp, 9, 22, body, { mat: { name: "iron", a: 0.5 }, sideDecor: (ctx, pass, w, h, i) => { if (pass) return; rivets(ctx, w, h); if (i === 1 || i === 5) { ctx.fillStyle = col; ctx.fillRect(0, h * 0.18, w, 3); ctx.fillStyle = "#060607"; for (const x of [w * 0.2, w * 0.5, w * 0.8]) ctx.fillRect(x, h * 0.5, 3, 1.4); } else { ctx.fillStyle = "#060607"; ctx.fillRect(w * 0.3, h * 0.4, 1.6, 2.6); ctx.fillRect(w * 0.6, h * 0.4, 1.6, 2.6); } } });
    p.vcyl(GW_AA[0], 0, 22, 23.5, 5, BRASS, { top: PAL.brassDk, spec: true });
    p.push(); p.tr(6, 0, 22); p.rz(ta);
    const rc = aim ? -4.5 * (f < 0.03 ? 1 : 1 - ramp(f, 0.03, 0.5)) : 0;
    prism(p, [[-9, -7], [4, -9], [9, -4.5], [9, 4.5], [4, 9], [-9, 7]], 0, 7, "#4d4e56", { mat: { name: "iron", a: 0.5 }, sideDecor: (ctx, pass, w, h) => { if (!pass) rivets(ctx, w, h); } });
    p.ell(-2, 0, 7.1, 3.4, 3.4, 0.5, col, { ol: false });
    p.cap(8 + rc, 0, 3.6, 29 + rc, 0, 3.6, 1.8, "#2a2b30", { spec: true, dp: [18, 0, 4] });
    p.box(28.5 + rc, 0, 3.6, 2.6, 2.6, 2.6, PAL.brassDk, { dp: [29, 0, 4] });
    p.mark("muzzle", 31.5, 0, 3.6);
    if (aim && f < 0.3) { const k = 1 - f / 0.3; p.flash(31 + rc, 0, 3.6, 1, 0, 0, 5, k); p.glow(32, 0, 4, 12, "#ffb347", 0.5 * k, { db: 60 }); }
    if (aim) p.puffs(31, 0, 4, f * 2, 3, { rise: 8, size: 3 * (1 - f), drift: 4, rate: 0.5 });
    p.pop();
    p.pop();
    if (dead) wreck(p, q.dead, 36, 24);
  }
  function gwAim(e, now) { return e && e.aaT && now - e.aaT < 4000 ? localAng(e, e.aaA) : Math.PI; }
  function gunwagonLive(p, s) {
    if (s.pose === "death") return;
    const e = s.e, now = s.now * 1000, a = gwAim(e, now), age = e && e.aaT ? (now - e.aaT) / 1000 : 9;
    p.push(); p.tr(GW_AA[0], 0, GW_AA[2]); p.rz(a);
    p.dome(0, 0, 0, 4.2, 3.0, BRASS, { spec: true });
    for (const by of [-1.4, 1.4]) p.cap(2, by, 2.0, 11, by, 6.5, 0.8, "#1b1b1e", { spec: true });
    p.ell(0, 0, 3.0, 1.6, 1.6, 0.6, s.col, { ol: false });
    if (age < 0.1) for (const by of [-1.4, 1.4]) p.glow(11.5, by, 6.8, 2.6, "#ffdc78", 0.9, { db: 5 });
    p.pop();
  }
  OB.unit("gunwagon", { draw: gunwagon, live: gunwagonLive, sc: 1.25, top: 34, hit: 16, w: 70, box: { up: 40 }, stride: 40, variant: turretVar, weapons: { cannon: "muzzle" },
    muzzleAt: (e, w) => { if (w !== "mg") return null; const a = gwAim(e, performance.now()); return toMap(e, [GW_AA[0] + Math.cos(a) * 11.5, Math.sin(a) * 11.5, GW_AA[2] + 6.8], 1.25); },
    poses: { idle: { n: 2, dur: 2, loop: true }, walk: { n: 8, loop: true }, attack: { n: 5, dur: 0.9 }, death: { n: 6, dur: 1.6 } } });

  // Courier airship (unarmed, the bonus target): a slim pale envelope with seams and bands of the owner's colour,
  // long tail fins edged in it, twin pusher screws, a gondola with lit cabin windows and the strongbox glowing gold
  // aboard, a bow lantern and a long pennant streaming from the tail. Death: falls burning.
  function courier(p, s) {
    const q = pose(s), col = s.col, dead = q.dead >= 0, t = q.t + s.f * 6;
    p.push();
    if (dead) { p.tr(0, 0, -50 * q.dead * q.dead); p.ry(0.4 * q.dead); }
    const env = "#d8cfb8";
    p.ell(0, 0, 0, 31, 11.5, 11.5, env, { mat: { name: "fibre", a: 0.35 } });
    for (const x of [-13, 11]) p.band(0, 0, 0, 31.1, 11.6, 11.6, 0, x - 1.6, x + 1.6, col, { ol: false });
    for (const k of [-0.5, 0.5]) p.band(0, 0, 0, 31.1, 11.6, 11.6, 1, k * 11.5 - 0.25, k * 11.5 + 0.25, "#8a8068", { ol: false });
    // tail fins (top, bottom and both sides), edged in the owner's colour
    for (const [dy, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const pts = [[-20, dy * 8, dz * 8], [-31, dy * 17, dz * 17], [-36, dy * 17, dz * 17], [-30, dy * 4, dz * 4]];
      p.poly(pts, "#8a8068", { back: "#5a5040" });
      p.seg(...pts[1], ...pts[2], col, 1.0);
    }
    for (const sd of [-1, 1]) {                                                      // the pusher screws
      p.cap(-22, sd * 7.5, -4, -28, sd * 7.5, -4, 1.0, IRON_DK);
      if (!p.shadow) p.at(-29, sd * 7.5, -4, (ctx) => { ctx.fillStyle = "rgba(200,200,205,.35)"; ctx.beginPath(); ctx.ellipse(0, 0, 1.2, 5.5, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = "rgba(40,40,44,.7)"; ctx.lineWidth = 0.8; const a = t * 9; ctx.beginPath(); for (let k = 0; k < 3; k++) { const b = a + k * TAU / 3; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(b) * 1.0, Math.sin(b) * 5.2); } ctx.stroke(); }, { db: 1 });
      else p.ell(-29, sd * 7.5, -4, 0.6, 5.5, 5.5, "#000");
    }
    // the gondola, its windows, the strongbox
    for (const x of [-6, 8]) for (const sd of [-1, 1]) p.seg(x, sd * 3, -11, x, sd * 6, -8, "#3a2a1a", 0.35);
    p.box(1, 0, -13.5, 10, 3.6, 2.4, "#4a3320", { mat: { name: "planks", a: 0.6 }, decor: { f: (ctx, w, h) => { ctx.fillStyle = "rgba(255,214,130,.9)"; for (const x of [4, 9, 14]) ctx.fillRect(x, h * 0.3, 2.4, h * 0.4); }, b: (ctx, w, h) => { ctx.fillStyle = "rgba(255,214,130,.9)"; for (const x of [4, 9, 14]) ctx.fillRect(x, h * 0.3, 2.4, h * 0.4); } } });
    p.box(7.5, 0, -17, 2, 2, 1.6, "#ffd76a", { emit: true });
    p.glow(7.5, 0, -17, 6, "#ffd65a", 0.35 + 0.15 * Math.sin(t * 4), { db: 5 });
    p.ball(30.5, 0, -2, 1.6, "#fff2c0", { emit: true }); p.glow(31, 0, -2, 5, "#fff2c0", 0.5, { db: 5 });
    p.light(31, 0, -2, 28, "#fff2c0", 0.7, { night: true, cone: { yaw: 0, spread: 0.3, len: 90 } }); p.light(7.5, 0, -17, 26, "#ffd65a", 0.5);
    const pen = []; for (let i = 0; i <= 6; i++) pen.push([-36 - i * 3.2, Math.sin(t * 2 + i * 0.9) * 1.6 * (i / 6), 0]);
    drape(p, pen, pen.map((v, i) => [v[0], v[1], v[2] - 2.6 + i * 0.25]), col, { back: sh(col, -0.35) });
    p.pop();
    if (dead) { wreck(p, q.dead, 34, 0); if (!p.shadow) for (let i = 0; i < 4; i++) p.glow(-10 + i * 8, 0, 6 - 50 * q.dead * q.dead, 8, "#ff7a30", 0.7 * bump(q.dead, 0, 1), { db: 6e6 }); }
  }
  OB.unit("courier", { draw: courier, sc: 1.0, top: 14, hit: 0, alt: 64, w: 56, box: { up: 26 },
    poses: { fly: { n: 8, dur: 1.6, loop: true }, idle: { n: 8, dur: 1.6, loop: true }, death: { n: 6, dur: 1.6 } } });
})();
