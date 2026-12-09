// Units for the oblique view sample: each is a small rig of shaded 3D primitives (SV.Pen), posed per frame, so every
// facing comes from the same model. Local frame: x forward, y to the unit's right, z up, game pixels; the origin is
// the point on the ground under the unit. s = { col: owner colour, ph: walk phase 0..1, mv: moving, t: seconds }.
"use strict";
const SVU = (() => {
  const { TAU, ik, shade, mix, css } = SV;
  const C = {
    brass: "#c39a45", brassDark: "#7d5f24", brassLight: "#ecd08a", copper: "#b86a3c", copperDark: "#6e3a1d",
    iron: "#55565c", ironDark: "#2e2f34", ironLight: "#8d8f96", wood: "#6e4c2c", skin: "#e2b58b", fey: "#d4b08a",
  };
  const hex = (v) => "#" + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
  const sh = (c, k) => hex(k < 0 ? mix(c, [0, 0, 0], -k) : mix(c, [255, 255, 255], k));

  // a two-segment leg or arm, drawn as capsules; returns the joint
  function limb(p, a, b, l1, l2, pole, r1, r2, col, col2, o) {
    const j = ik(a, b, l1, l2, pole);
    p.cap(...a, ...j, r1, col, o); p.cap(...j, ...b, r2, col2 || col, o);
    return j;
  }
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // ------------------------------------------------------------------ Concord
  function rifleman(p, s) {
    const mv = s.mv, th = s.ph * TAU, col = s.col;
    const bob = mv ? 0.5 - Math.abs(Math.cos(th)) * 1.0 : Math.sin(s.t * 2.2) * 0.12;
    const hipZ = 12 + bob, trous = "#2c2e3e", boot = "#1d1712";
    for (const sd of [-1, 1]) {                                                    // legs: the swinging foot lifts
      const a = th + (sd > 0 ? Math.PI : 0), fx = mv ? Math.sin(a) * 4.4 : sd * -0.2, fz = mv ? Math.max(0, Math.cos(a)) * 2.4 : 0;
      const hip = [0, sd * 2.0, hipZ], foot = [fx, sd * 2.3, fz + 1.4];
      limb(p, hip, foot, 6.4, 6.3, [1, 0, 0.1], 1.75, 1.45, trous);
      p.ell(foot[0] + 1.0, foot[1], foot[2] - 0.55, 2.3, 1.25, 1.05, boot);
    }
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.13 : 0.02);
    p.ell(-0.3, 0, 0.8, 3.4, 3.8, 3.1, sh(col, -0.18));                            // coat skirts
    p.ell(0, 0, 5.4, 3.1, 4.0, 5.3, col);                                          // red coat
    p.band(0, 0, 5.4, 3.2, 4.1, 5.4, 2, -4.1, -2.9, "#2a1d12");       // belt
    p.ell(3.05, 0, 1.9, 0.45, 0.8, 0.6, "#c39a45", { dp: [6, 0, 2], ol: false });  // buckle
    for (const sd of [-1, 1]) {                                                     // white crossbelts, front and back
      p.cap(2.55, -sd * 3.0, 9.0, 3.05, sd * 3.0, 2.6, 0.55, "#efe9d8", { flat: true, dp: [6, 0, 6], lw: 0.5 });
      p.cap(-2.55, -sd * 3.0, 9.0, -3.0, sd * 3.0, 2.6, 0.55, "#efe9d8", { flat: true, dp: [-6, 0, 6], lw: 0.5 });
    }
    for (const z of [4.4, 6.4]) p.ell(3.2, 0, z, 0.35, 0.4, 0.4, "#ecd08a", { dp: [6, 0, 5], ol: false, flat: true });
    p.box(-3.8, 0, 6.0, 1.25, 2.6, 2.7, "#5a4128", { dp: [-7, 0, 6] });            // knapsack and bedroll
    p.cap(-3.8, -2.9, 9.3, -3.8, 2.9, 9.3, 1.15, "#8d8470", { dp: [-7, 0, 9] });
    // the rifle: at port arms on the march, grounded at the right side when standing
    const butt = mv ? [2.0, 3.0, 0.6] : [1.3, 4.9, -11.0], muz = mv ? [5.2, -3.3, 15.4] : [1.9, 4.6, 5.0];
    const rH = lerp3(butt, muz, mv ? 0.3 : 0.62), lH = mv ? lerp3(butt, muz, 0.66) : [0.7, -4.2, -1.2];
    const stock = lerp3(butt, muz, 0.36), bay = lerp3(butt, muz, 1.22);
    const sa = [0.2, -3.9, 9.6], sb = [0.2, 3.9, 9.6];
    limb(p, sb, rH, 4.7, 4.5, [-1, 0.8, -0.4], 1.35, 1.2, col, col);
    p.ball(...rH, 0.95, C.skin, { ol: false });
    p.cap(...butt, ...stock, 0.95, "#4a3320"); p.cap(...stock, ...muz, 0.55, "#76787f"); p.cap(...muz, ...bay, 0.32, "#c8ccd4", { r1: 0.08 });
    limb(p, sa, lH, 4.7, 4.5, [-1, -0.8, -0.4], 1.35, 1.2, col, col);
    p.ball(...lH, 0.95, C.skin, { ol: false });
    for (const q of [sa, sb]) p.ell(q[0], q[1], q[2] + 0.4, 1.3, 1.6, 0.8, "#ecd08a", { flat: true, lw: 0.4 });   // epaulettes
    // head and shako
    p.cap(0.1, 0, 10.0, 0.25, 0, 11.6, 1.15, C.skin, { ol: false });
    p.ball(0.45, 0, 12.6, 2.55, C.skin);
    for (const sd of [-1, 1]) p.ell(2.55, sd * 0.85, 13.1, 0.3, 0.32, 0.4, "#201510", { flat: "#201510", ol: false, dp: [6, 0, 13] });
    p.cap(2.65, -0.95, 12.15, 2.65, 0.95, 12.15, 0.38, "#4a2c18", { flat: true, ol: false, dp: [6, 0, 12] });
    p.vcyl(0.15, 0, 13.3, 18.2, 2.5, "#1f2233", { r1: 2.8, top: "#2b2f46" });
    p.ell(2.65, 0, 15.6, 0.4, 1.05, 1.35, "#d9b35a", { dp: [7, 0, 16], spec: true });
    p.poly([[2.3, -1.9, 13.6], [3.7, -1.4, 13.25], [3.7, 1.4, 13.25], [2.3, 1.9, 13.6]], "#121320", { dp: [6, 0, 13] });
    p.ball(1.4, 0, 18.9, 0.95, col);
    p.pop();
  }

  function walker(p, s) {
    // a round copper boiler-hull on two piston legs, armour plates in the owner's colour round its waist, twin
    // autocannons at the sides, a glass viewport at the front and a smokestack behind
    const mv = s.mv, th = s.ph * TAU, col = s.col;
    const bob = mv ? -Math.abs(Math.sin(th)) * 1.4 : Math.sin(s.t * 2) * 0.25, hz = 25 + bob, roll = mv ? Math.sin(th) * 0.05 : 0;
    for (const sd of [-1, 1]) {
      const a = th + (sd > 0 ? Math.PI : 0), fx = mv ? Math.sin(a) * 6.5 : 0, fz = mv ? Math.max(0, Math.cos(a)) * 3.4 : 0;
      const hip = [0, sd * 8.5, hz - 7], foot = [fx + 1, sd * 10.5, fz + 1.6];
      const knee = ik(hip, foot, 10.5, 11.5, [1, sd * 0.25, 0]);
      p.cap(...hip, ...knee, 2.6, C.ironDark); p.cap(...knee, ...foot, 2.0, C.iron);
      p.cap(hip[0] - 1, hip[1] + sd * 1.6, hip[2] - 1, (knee[0] + foot[0]) / 2 - 1, foot[1] + sd * 1.5, (knee[2] + foot[2]) / 2, 0.75, C.brass);   // hydraulic ram
      p.ball(...knee, 2.4, C.brass);
      p.box(foot[0] + 1.2, foot[1], foot[2] - 0.6, 4.6, 2.7, 1.1, C.ironDark);
      p.box(foot[0] + 5.2, foot[1], foot[2] - 0.9, 1.2, 2.2, 0.8, C.iron);
      if (mv && fz < 0.2 && Math.cos(a) > -0.3) p.glow(foot[0] - 3, foot[1], 2, 5, "#ffffff", 0.18);   // steam as the foot lands
    }
    p.box(0, 0, hz - 8.5, 4.5, 8.2, 2.6, C.iron);                                   // pelvis
    p.push(); p.tr(0, 0, hz); p.rx(roll);
    p.ball(0, 0, 0, 11.5, C.copper);
    for (let i = 0; i < 12; i++) {                                                  // the owner's armour plates
      const a = i / 12 * TAU, ca = Math.cos(a), sa = Math.sin(a);
      if (ca > 0.86) continue;                                                      // the viewport goes there
      p.push(); p.rz(a); p.tr(11.1, 0, -1.2); p.box(0, 0, 0, 0.9, 2.65, 3.1, col, { dp: [14, 0, 0], decor: { e: plateRivets } }); p.pop();
    }
    p.band(0, 0, 0, 11.6, 11.6, 11.6, 2, 3.4, 4.2, C.copperDark, { ol: false });   // seams
    p.band(0, 0, 0, 11.6, 11.6, 11.6, 2, 8.4, 9.0, C.copperDark, { ol: false });
    p.ell(9.4, 0, 2.0, 2.5, 4.2, 3.4, "#8fe6e6", { a: 0.85, spec: true, dp: [16, 0, 2] });   // glass viewport
    for (const sd of [-1, 1]) {                                                    // twin autocannons
      const kick = s.fire ? Math.max(0, 1 - ((s.t * 2 + (sd > 0 ? 0.5 : 0)) % 1) * 6) * 2 : 0;
      p.box(1.5, sd * 12.4, -1.5, 4.2, 2.3, 2.6, C.copper, { dp: [1.5, sd * 15, -1.5] });
      p.cap(4 - kick, sd * 12.4, -1.5, 18 - kick, sd * 12.4, -1.5, 1.45, C.ironDark, { dp: [11, sd * 14, -1.5] });
      p.cap(16.5 - kick, sd * 12.4, -1.5, 19 - kick, sd * 12.4, -1.5, 1.85, C.iron, { dp: [18, sd * 14, -1.5] });
    }
    p.vcyl(-7.5, 0, 6, 15, 2.3, C.ironDark, { top: "#111" });                      // smokestack and pressure gauge
    p.vcyl(-7.5, 0, 12.5, 13.5, 2.7, C.brass, { top: false });
    p.ell(-2, 4.5, 10.3, 1.8, 1.8, 0.5, "#e8e2cf", { db: 3 });
    p.pop();
    for (let i = 0; i < 3; i++) {                                                   // coal smoke
      const k = (s.t * (mv ? 0.9 : 0.5) + i / 3) % 1, w = p.w(-7.5, 0, hz + 16);
      p.at(-7.5 - k * 6, 0, hz + 16 + k * 14, (ctx) => { ctx.fillStyle = `rgba(70,66,62,${0.4 * (1 - k)})`; ctx.beginPath(); ctx.arc(0, 0, 1.6 + k * 4, 0, TAU); ctx.fill(); }, { db: 50 });
      void w;
    }
  }
  function plateRivets(ctx, w, h) {
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(0, 0, w, 0.8);
    ctx.fillStyle = "#e8d6a8"; for (const [x, y] of [[0.9, 0.9], [w - 0.9, 0.9], [0.9, h - 0.9], [w - 0.9, h - 0.9]]) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill(); }
  }

  function ironclad(p, s) {
    // a riveted land-ironclad: two heavy tracks under iron fenders striped in the owner's colour, a sloped glacis,
    // exhausts behind, a pennant on the aerial, and a brass turret with a long gun
    const mv = s.mv, col = s.col, off = mv ? (s.dist || 0) % 5 : 0;
    const hullC = hex(mix(C.iron, col, 0.07));
    for (const sd of [-1, 1]) {
      p.box(0, sd * 11, 4.2, 20, 3.8, 4.2, "#2a2a2e", {
        decor: {
          f: sd > 0 ? (ctx, w, h) => trackSide(ctx, w, h, off, true) : null,
          b: sd < 0 ? (ctx, w, h) => trackSide(ctx, w, h, off, false) : null,
          e: (ctx, w, h) => { ctx.fillStyle = "#1c1c20"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#4a4a52"; ctx.beginPath(); ctx.arc(w / 2, h / 2, 2.4, 0, TAU); ctx.fill(); },
          t: (ctx, w, h) => { ctx.fillStyle = "#3e3e46"; for (let x = -5 + off; x < w; x += 4) ctx.fillRect(x, 0, 2, h); },
        },
      });
      p.box(0, sd * 11, 9.0, 19.6, 4.3, 0.55, hullC, {
        decor: { t: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, sd > 0 ? h - 2.2 : 0, w, 2.2); ctx.fillStyle = "rgba(0,0,0,.25)"; for (let x = 5; x < w; x += 8) ctx.fillRect(x, 0, 0.6, h); },
          f: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); }, b: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); } },
      });
    }
    p.box(-1.5, 0, 11.6, 17, 7.2, 3.4, hullC, { decor: { t: hullTop, f: rivetRow, b: rivetRow, w: rivetRow } });
    p.poly([[15.5, -7.2, 15], [15.5, 7.2, 15], [21, 6.6, 9.2], [21, -6.6, 9.2]], hullC, { decor: (ctx) => { ctx.fillStyle = "rgba(0,0,0,.3)"; for (let x = 2; x < 14; x += 3) { ctx.beginPath(); ctx.arc(x, 1.3, 0.45, 0, TAU); ctx.fill(); } ctx.fillStyle = "#1b1b1d"; ctx.fillRect(4.5, 3.2, 5.4, 1.3); }, frame: [[15.5, -7.2, 15], [0, 1, 0], [1, 0, -1.05]] });
    for (const sd of [-1, 1]) {
      p.poly([[15.5, sd * 7.2, 15], [21, sd * 6.6, 9.2], [15.5, sd * 7.2, 8.2]], hullC);
      p.cap(-18, sd * 4, 13.5, -20.5, sd * 4, 19, 1.3, C.ironDark);
      p.vcyl(-20.5, sd * 4, 18.4, 19.4, 1.5, C.brassDark, { top: "#111" });
    }
    p.cap(-14, -5.5, 15, -16, -5.5, 30, 0.3, "#222", { flat: true, ol: false });  // aerial and pennant
    const wv = Math.sin(s.t * 5) * 1.2;
    p.poly([[-16, -5.5, 30], [-21.5, -5.5 + wv * 0.4, 29 + wv * 0.3], [-16, -5.5, 26.5]], col, { back: sh(col, -0.25) });
    for (let i = 0; i < 2; i++) {
      const k = (s.t * (mv ? 1.6 : 0.6) + i / 2) % 1;
      p.at(-20.5 - k * 5, 0, 20 + k * 10, (ctx) => { ctx.fillStyle = `rgba(60,58,56,${0.38 * (1 - k)})`; ctx.beginPath(); ctx.arc(0, 0, 1.5 + k * 3.5, 0, TAU); ctx.fill(); }, { db: 50 });
    }
    // turret (turns on its own; s.aim is its angle to the hull)
    p.push(); p.tr(2, 0, 15); p.rz(s.aim || 0);
    p.vcyl(0, 0, 0, 1.8, 8.6, C.brassDark, { top: false });
    const rc = s.fire ? Math.max(0, 1 - (s.t % 1.6) * 2.5) * -4 : 0;
    p.dome(0, 0, 1.7, 8.2, 7.2, C.brass, { spec: true });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; p.ell(Math.cos(a) * 8.0, Math.sin(a) * 8.0, 2.6, 0.45, 0.45, 0.45, C.brassLight, { flat: true, ol: false, dp: [Math.cos(a) * 12, Math.sin(a) * 12, 2] }); }
    p.box(8.5, 0, 4.2, 2.2, 3.0, 2.6, C.brassDark, { dp: [11, 0, 4.2] });
    p.cap(9.5 + rc, 0, 4.4, 29 + rc, 0, 4.4, 1.45, "#2c2d32", { dp: [19, 0, 4.4] });
    p.box(28.5 + rc, 0, 4.4, 2.2, 2.0, 2.0, C.ironDark, { dp: [29, 0, 4.4], decor: { t: (ctx, w, h) => { ctx.fillStyle = "#000"; ctx.fillRect(1.2, 0, 0.7, h); ctx.fillRect(2.6, 0, 0.7, h); } } });
    p.vcyl(-2.5, -2.5, 7.6, 9.2, 2.6, C.brassDark, { top: C.brass, db: 3 });
    p.pop();
  }
  function trackSide(ctx, w, h, off, fwd) {
    ctx.fillStyle = "#1c1c20"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#3e3e46"; for (let x = (fwd ? off : -off) - 5; x < w + 5; x += 5) { ctx.fillRect(x, 0, 2.2, 1.6); ctx.fillRect(x, h - 1.6, 2.2, 1.6); }
    for (let i = 0; i < 5; i++) {
      const x = 5 + i * (w - 10) / 4;
      ctx.fillStyle = "#4a4a52"; ctx.beginPath(); ctx.arc(x, h * 0.55, 3.2, 0, TAU); ctx.fill();
      ctx.fillStyle = "#7d5f24"; ctx.beginPath(); ctx.arc(x, h * 0.55, 1.3, 0, TAU); ctx.fill();
    }
  }
  function hullTop(ctx, w, h) {
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(0, 0, w, 1.2);
    ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 0.5; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = "#c0c2c8"; for (let x = 4; x < w - 2; x += 4) for (const y of [1.6, h - 1.6]) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill(); }
    ctx.fillStyle = "#1b1b1d"; for (const y of [h * 0.28, h * 0.72]) { ctx.beginPath(); ctx.arc(5, y, 2.2, 0, TAU); ctx.fill(); }
  }
  function rivetRow(ctx, w, h) { ctx.fillStyle = "#b8bac0"; for (let x = 3; x < w - 1; x += 4) { ctx.beginPath(); ctx.arc(x, 1.4, 0.45, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x, h - 1.4, 0.45, 0, TAU); ctx.fill(); } }

  function gyro(p, s) {
    // a brass gyrocopter: egg-shaped cab tinted with the owner's colour, a glass bubble with the goggled pilot,
    // a long tail boom with a tail rotor, skids and a chattering gun under the nose. Flies nose-down when moving.
    const col = s.col, body = hex(mix(C.brass, col, 0.45));
    p.push(); p.ry(s.mv ? 0.16 : 0.03); p.rx(s.bank || 0);
    p.cap(-5, 0, 0.6, -22, 0, 2.4, 1.6, C.brassDark, { r1: 0.95 });
    p.cap(-14, 0, 1.55, -19, 0, 2.1, 1.75, col, { r1: 1.25 });
    p.poly([[-19, 0, 2.2], [-23.5, 0, 2.6], [-24.5, 0, 8.5], [-21.5, 0, 7.5]], col, { back: sh(col, -0.2) });
    p.poly([[-20, -4, 2.6], [-23, -4, 2.8], [-23, 4, 2.8], [-20, 4, 2.6]], C.brassDark);
    // tail rotor: a disc of blur and one blade, on the right side of the fin
    p.ell(-22.5, 1.6, 5, 4.2, 0.25, 4.2, "rgba(220,220,215,1)", { a: 0.16, flat: "rgba(220,220,215,.16)", ol: false, noShadow: true, db: 2 });
    { const a = s.t * 50; p.cap(-22.5 - Math.cos(a) * 4, 1.7, 5 - Math.sin(a) * 4, -22.5 + Math.cos(a) * 4, 1.7, 5 + Math.sin(a) * 4, 0.45, "#3c2e20", { flat: true, ol: false, db: 2 }); }
    p.ball(-22.5, 1.9, 5, 0.8, C.brass, { db: 2 });
    for (const sd of [-1, 1]) {                                                      // skids
      p.cap(7, sd * 5, -7.2, -7, sd * 5, -7.2, 0.7, C.ironDark);
      p.cap(7, sd * 5, -7.2, 9, sd * 5, -5.8, 0.7, C.ironDark);
      p.seg(3, sd * 5, -7, 2.5, sd * 3, -3, C.ironDark, 0.9); p.seg(-4, sd * 5, -7, -3.5, sd * 3, -3, C.ironDark, 0.9);
    }
    p.ell(0, 0, 0, 9, 6.4, 6.6, body);                                               // the cab
    p.band(0, 0, 0, 9.05, 6.45, 6.65, 0, -4.2, -1.8, col, { ol: false });            // owner's band
    p.ball(1.5, 0, 3.4, 2.1, C.skin, { dp: [3, 0, 3] });                             // pilot in a leather cap and brass goggles
    p.ell(1.3, 0, 4.4, 2.2, 2.2, 1.4, "#5a3a22", { dp: [3, 0, 3.5] });
    p.ell(3.1, 0, 3.6, 0.6, 1.7, 0.7, C.brass, { dp: [3.5, 0, 3.6], flat: true });
    p.ell(4.6, 0, 1.6, 4.4, 4.4, 4.2, "#a6e8f0", { a: 0.5, spec: true, dp: [7, 0, 2] });   // glass bubble
    p.cap(9.5, 2.8, -3.5, 15.5, 2.8, -3.5, 0.85, C.ironDark, { dp: [12, 3, -3] });
    if (s.fire && (s.t * 15 | 0) % 2 === 0) p.glow(16.5, 2.8, -3.5, 4, "#ffd070", 0.9);
    p.vcyl(-1.5, 0, 5.5, 8.5, 2.4, C.iron, { top: C.ironDark });                   // engine and mast
    p.cap(0, 0, 5.5, 0, 0, 10.5, 0.9, C.brass);
    // main rotor: a faint disc of motion blur, three blades, the hub
    p.push(); p.tr(0, 0, 10.6);
    p.ell(0, 0, 0, 21, 21, 0.2, "#e8e4dc", { flat: "rgba(232,228,220,.13)", ol: "rgba(40,30,20,.12)", sa: 0.1, db: 30 });
    const ra = s.t * 26;
    for (let i = 0; i < 3; i++) {
      const a = ra + i / 3 * TAU;
      p.cap(0, 0, 0, Math.cos(a) * 20.5, Math.sin(a) * 20.5, 0, 0.75, "#3c2e20", { flat: "rgba(48,36,24,.78)", ol: false, db: 31, r1: 0.55 });
    }
    p.ball(0, 0, 0.3, 1.5, C.brass, { db: 32 });
    p.pop();
    p.pop();
  }

  // ------------------------------------------------------------------ Court
  function archer(p, s) {
    // a fey ranger: leather jerkin, a hooded cloak in the owner's colour trimmed with leaves, a quiver on the back
    // and a tall yew bow: nocked and held up when standing, carried low on the march
    const mv = s.mv, th = s.ph * TAU, col = s.col, cloak = sh(col, -0.12);
    const bob = mv ? 0.5 - Math.abs(Math.cos(th)) * 1.0 : Math.sin(s.t * 2.0) * 0.12;
    const hipZ = 12.3 + bob, leg = "#2c241a";
    for (const sd of [-1, 1]) {
      const a = th + (sd > 0 ? Math.PI : 0), fx = mv ? Math.sin(a) * 4.6 : sd * 0.6, fz = mv ? Math.max(0, Math.cos(a)) * 2.6 : 0;
      const hip = [0, sd * 1.8, hipZ], foot = [fx, sd * (mv ? 2.0 : 2.6), fz + 1.2];
      limb(p, hip, foot, 6.6, 6.4, [1, 0, 0.1], 1.45, 1.2, leg);
      p.ell(foot[0] + 0.9, foot[1], foot[2] - 0.45, 2.1, 1.05, 0.95, "#4a3420");
    }
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.15 : 0.03);
    // the cloak hangs from the shoulders down the back, streaming out behind on the march
    const fl = Math.sin(s.t * 6) * (mv ? 1.2 : 0.4), tail = mv ? -7.5 : -4.6, low = mv ? -2.2 : -4.2;
    const cl = [[-1.6, -3.6, 9.8], [-2.0, 3.6, 9.8], [tail, 4.8 + fl * 0.3, low + fl], [tail - 0.6, 0, low - 0.6 + fl * 0.6], [tail, -4.8 - fl * 0.3, low + fl]];
    p.poly(cl, cloak, { back: sh(col, -0.45), dp: [-6, 0, 5] });
    for (let i = 0; i < 5; i++) { const q = lerp3(cl[4], cl[2], i / 4); p.ell(q[0] - 0.4, q[1], q[2] - 0.2, 1.0, 1.2, 0.8, i % 2 ? "#5e8a3a" : "#7aa04a", { dp: [-8, 0, 2], lw: 0.4 }); }
    p.ell(0, 0, 0.9, 2.8, 3.3, 2.6, "#4a3826");                                     // tunic skirt
    p.ell(0, 0, 5.4, 2.6, 3.4, 5.0, "#5e4a32");                                     // jerkin
    p.band(0, 0, 5.4, 2.65, 3.45, 5.05, 2, -3.8, -2.9, "#3a2614");                  // belt
    p.band(0, 0, 5.4, 2.7, 3.5, 5.1, 2, 2.4, 4.6, cloak);                            // the cloak's mantle over the shoulders
    p.cap(2.2, -2.8, 8.6, 2.6, 2.8, 2.4, 0.5, "#3a2614", { flat: true, dp: [6, 0, 5] });   // quiver strap
    p.box(-3.3, 1.2, 6.6, 1.2, 1.3, 3.8, "#6a4a2a", { dp: [-7, 0, 6] });            // quiver and fletchings
    for (let i = 0; i < 4; i++) p.cap(-3.3, 0.6 + i * 0.4, 10.4, -3.6, 0.4 + i * 0.5, 12.6, 0.38, i % 2 ? "#e8e0c8" : "#b84030", { flat: true, ol: false, dp: [-7, 0, 11] });
    // arms and bow
    const sa = [0.2, -3.5, 9.4], sb = [0.2, 3.5, 9.4];
    let bowC, lH, rH, bowUp;
    if (mv) { bowC = [3.0, -4.3, 2.5]; bowUp = [0.75, -0.15, 0.65]; lH = bowC; rH = [0.6, 4.0, 3.2]; }
    else { bowC = [6.2, -0.8, 8.5]; bowUp = [0.1, -0.12, 1]; lH = bowC; rH = [2.6, 0.6, 9.0]; }
    const bu = SV.norm(bowUp), bowF = SV.norm(SV.cross(bu, [0, 0, 1]).map((v, i) => v || [1, 0, 0][i]));
    const bpts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 4 - 1, bend = (1 - u * u) * 2.2 - Math.abs(u) ** 3 * -0.6;
      bpts.push([bowC[0] + bu[0] * u * 11 + bend * (mv ? 0.8 : 1), bowC[1] + bu[1] * u * 11 + (mv ? 0.4 : 0) * bend, bowC[2] + bu[2] * u * 11]);
    }
    void bowF;
    limb(p, sa, lH, 4.5, 4.4, [-0.6, -1, -0.5], 1.1, 0.95, "#5e4a32");
    p.ball(...lH, 0.85, C.fey, { ol: false });
    p.chain(bpts, 0.75, 0.75, "#5a3a1c", { db: 1 });
    p.seg(...bpts[0], ...(mv ? bpts[8] : rH), "#e8e2cc", 0.22, { db: 2 }); if (!mv) p.seg(...rH, ...bpts[8], "#e8e2cc", 0.22, { db: 2 });
    if (!mv) { p.cap(rH[0], rH[1], rH[2], bowC[0] + 2.2, bowC[1], bowC[2], 0.3, "#7a5a34", { flat: true, ol: false, db: 3 }); p.cap(bowC[0] + 2.2, bowC[1], bowC[2], bowC[0] + 3.4, bowC[1], bowC[2], 0.4, "#c0c6c8", { r1: 0.05, flat: true, ol: false, db: 3 }); }
    limb(p, sb, rH, 4.5, 4.4, [-1, 1, -0.5], 1.1, 0.95, "#5e4a32");
    p.ball(...rH, 0.85, C.fey, { ol: false });
    // head under the hood, pointed ears
    p.cap(0.1, 0, 10, 0.2, 0, 11.4, 1.0, C.fey, { ol: false });
    p.ball(0.4, 0, 12.6, 2.3, C.fey);
    for (const sd of [-1, 1]) p.ell(2.35, sd * 0.8, 12.9, 0.28, 0.32, 0.38, "#183018", { flat: "#2a4a20", ol: false, dp: [6, 0, 13] });
    for (const sd of [-1, 1]) p.cap(0.1, sd * 2.0, 12.8, -0.5, sd * 3.2, 13.7, 0.45, C.fey, { r1: 0.1 });
    p.ell(-0.75, 0, 13.25, 2.7, 2.85, 2.75, cloak);                                   // the hood
    p.cap(-1.6, 0, 14.8, -3.4, 0, 12.6, 1.2, cloak, { r1: 0.5, dp: [-4, 0, 13] });
    p.pop();
  }

  function wolf(p, s) {
    // a grey dire wolf: deep chest and shaggy ruff, a dark saddle along the spine, war paint and a collar in the
    // owner's colour, a bushy tail. Gallops with the fore and hind pairs reaching together.
    const mv = s.mv, th = s.ph * TAU, col = s.col, fur = "#7d7564", furL = "#958c78", furD = "#4c463c";
    const rise = mv ? Math.sin(th) * 1.0 : Math.sin(s.t * 3) * 0.15, pitch = mv ? Math.sin(th) * 0.08 : 0;
    const legs = [[6, -2.6, 0], [6, 2.6, 0.12], [-7, -2.4, 0.5], [-7, 2.4, 0.62]];
    for (const [x, y, ph] of legs) {
      const a = th - ph * TAU, fx = mv ? Math.sin(a) * 5.2 : 0, fz = mv ? Math.max(0, Math.cos(a)) * 2.8 : 0;
      const top = [x, y, 11 + rise], foot = [x + fx, y * 1.05, fz + 0.9];
      limb(p, top, foot, 6.2, 5.8, x > 0 ? [-1, 0, 0] : [1, 0, 0], 1.6, 1.05, fur, furD);
      p.ell(foot[0] + 0.6, foot[1], foot[2] - 0.3, 1.4, 1.0, 0.7, "#2a2620");
    }
    p.push(); p.tr(0, 0, 12 + rise); p.ry(pitch);
    const sw = mv ? Math.sin(th) * 0.5 : Math.sin(s.t * 3.4) * 1.2;
    p.chain([[-9, 0, 1.6], [-13, sw * 0.6, 1.2], [-17, sw, -0.6], [-20.5, sw * 1.6, -3]], 2.0, 1.1, furD);   // tail
    p.ell(-6.5, 0, 0, 4.6, 3.9, 4.3, fur);                                          // haunches
    p.ell(-1, 0, 0.3, 8.8, 4.1, 4.3, fur);                                          // body
    p.ell(-1.5, 0, 3.4, 6.5, 2.4, 1.3, furD, { db: 2, ol: false });                 // dark saddle
    for (const sd of [-1, 1]) for (const [x0, x1] of [[-5.5, -2.5], [-2, 1]]) p.cap(x0, sd * 3.9, 2.6, x1, sd * 4.15, -1.4, 0.55, col, { flat: true, ol: false, dp: [x0, sd * 7, 0] });   // war paint
    p.ell(5.2, 0, 1.0, 4.6, 4.5, 5.2, furL);                                        // chest and ruff
    p.ell(7.0, 0, 3.4, 1.7, 3.5, 3.1, col, { dp: [8.5, 0, 3], lw: 0.5 });          // collar
    p.push(); p.tr(9.5, 0, 5.5); p.ry(mv ? 0.2 : -0.05);
    p.ell(0, 0, 0, 3.6, 3.0, 2.9, fur);                                             // head
    p.cap(2.2, 0, -0.6, 6.6, 0, -1.4, 1.75, furL, { r1: 1.05 });                    // muzzle
    p.ell(6.8, 0, -1.2, 0.9, 0.9, 0.75, "#141210", { dp: [9, 0, -1] });
    for (const sd of [-1, 1]) {
      p.poly([[0.4, sd * 1.4, 2.0], [-1.4, sd * 2.0, 2.0], [-0.7, sd * 2.3, 5.2]], furD, { back: "#c08a7a" });   // ears
      p.ell(2.4, sd * 1.35, 0.7, 0.4, 0.35, 0.35, "#e0b850", { flat: "#f0c850", ol: false, dp: [5, 0, 1] });
    }
    p.pop();
    p.pop();
  }

  function boar(p, s) {
    // a heavy wild boar: a bristling black mane set with pale thorn-quills, curved tusks, and a fringed saddle-cloth
    // in the owner's colour. Trots with diagonal pairs.
    const mv = s.mv, th = s.ph * TAU, col = s.col, hide = "#5c4636", hideD = "#3a2a1e";
    const bob = mv ? -Math.abs(Math.sin(th)) * 0.8 : Math.sin(s.t * 1.8) * 0.2;
    for (const [x, y, ph] of [[7.5, -4, 0], [7.5, 4, 0.5], [-7.5, -4, 0.5], [-7.5, 4, 0]]) {
      const a = th - ph * TAU, fx = mv ? Math.sin(a) * 4.2 : 0, fz = mv ? Math.max(0, Math.cos(a)) * 2.2 : 0;
      const top = [x, y, 9 + bob], foot = [x + fx, y, fz + 0.9];
      limb(p, top, foot, 4.8, 4.6, x > 0 ? [-1, 0, 0] : [1, 0, 0], 2.2, 1.4, hideD, "#24180e");
      p.ell(foot[0] + 0.4, foot[1], foot[2] - 0.3, 1.5, 1.2, 0.7, "#140c06");
    }
    p.push(); p.tr(0, 0, 12.5 + bob); p.ry(mv ? Math.sin(th * 2) * 0.03 : 0);
    p.chain([[-12, 0, 1.5], [-14.5, 0, -0.5], [-15.5, 0, -3]], 0.6, 0.35, hideD);   // tail and tuft
    p.ball(-15.6, 0, -3.4, 0.9, "#140c06");
    p.ell(0, 0, 0, 12.5, 7.0, 7.0, hide);
    p.band(0, 0, 0, 12.6, 7.1, 7.1, 0, -5.5, 2.5, col);                             // saddle cloth
    p.band(0, 0, 0, 12.65, 7.15, 7.15, 0, -5.8, -5.3, "#e8d8a8", { ol: false });  // trim
    p.band(0, 0, 0, 12.65, 7.15, 7.15, 0, 2.3, 2.8, "#e8d8a8", { ol: false });
    for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -5 + i * 1.5; p.cap(x, sd * 6.6, -2.0, x, sd * 6.4, -4.2, 0.35, "#e8d8a8", { flat: true, ol: false, dp: [x, sd * 9, -3] }); }
    for (let i = 0; i < 11; i++) {                                                   // the mane along the spine
      const x = -9 + i * 1.9, z = 6.4 + Math.sin(i / 10 * Math.PI) * 1.4;
      p.cap(x, 0, z - 0.8, x - 2.4, (i % 2 ? 1 : -1) * 0.8, z + 2.6, 1.0, "#1a120a", { r1: 0.15, ol: false });
    }
    for (const [x, sd] of [[-6, 1], [-2.5, -1], [1, 1], [4.5, -1]]) p.cap(x, sd * 1.2, 6.6, x - 4, sd * 3.0, 11.0, 0.55, "#d6c8a2", { r1: 0.08 });   // thorn quills
    p.push(); p.tr(11, 0, -1.5); p.ry(mv ? 0.12 : 0.05);
    p.ell(0, 0, 0, 5.2, 4.5, 4.6, "#4c3a2c");                                        // head
    p.cap(3, 0, -0.8, 7.5, 0, -1.8, 2.7, "#56402e", { r1: 2.0 });
    p.ell(7.9, 0, -1.8, 0.7, 1.8, 1.5, "#6e4e44", { dp: [10, 0, -2] });
    for (const sd of [-1, 1]) {
      p.chain([[5.8, sd * 2.2, -2.8], [7.6, sd * 3.3, -1.6], [7.6, sd * 3.6, 0.6]], 0.75, 0.3, "#ece2c8", { dp: [9, sd * 4, -1] });   // tusks
      p.poly([[0.4, sd * 2.6, 3.0], [-2.2, sd * 3.6, 3.4], [-1.0, sd * 4.4, 5.6]], hideD, { back: "#7a5040" });   // ears
      p.ell(3.4, sd * 2.3, 1.0, 0.4, 0.35, 0.4, "#0c0806", { flat: "#0c0806", ol: false, dp: [6, 0, 1] });
    }
    p.pop();
    p.pop();
  }

  function glimmerwing(p, s) {
    // a great siege moth on broad slow-beating wings banded with the owner's colour and set with glowing eye-spots,
    // a furred body, feathered antennae, and a sac of witchfire glowing green in its forelegs
    const col = s.col, flap = Math.sin(s.t * 6.5);
    p.push(); p.ry(s.mv ? 0.08 : 0); p.rx(s.bank || 0);
    for (const sd of [-1, 1]) {
      for (const [len, wid, x0, sweep, fore] of [[30, 16, 1.5, 0.35, true], [20, 13, -4, -0.25, false]]) {
        p.push(); p.tr(x0, sd * 2.4, 1.2); p.rz(sd * sweep); p.rx(sd * (0.15 + flap * (fore ? 0.55 : 0.45)));
        const pts = [];
        for (let i = 0; i <= 12; i++) {
          const a = i / 12 * Math.PI, y = Math.sin(a) * len, x = Math.cos(a) * wid * 0.55 + (fore ? 2 : -1) * Math.sin(a) * Math.sin(a) - Math.sin(a * 2) * 1.5;
          pts.push([x, sd * y, 0]);
        }
        p.poly(pts, "#9a8466", {
          back: "#6a5a48", dp: [0, sd * len * 0.4, 0], frame: [[0, 0, 0], [1, 0, 0], [0, sd, 0]],
          decor: (ctx, pass, facing) => {
            if (pass === 0) {
              const g = ctx.createLinearGradient(0, 0, 0, len); g.addColorStop(0, "#6a5a48"); g.addColorStop(0.55, "#a68e6e"); g.addColorStop(1, "#5a4a3a");
              ctx.fillStyle = g; ctx.fillRect(-wid, 0, wid * 2, len);
              ctx.strokeStyle = "rgba(40,30,20,.45)"; ctx.lineWidth = 0.4;
              for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, 1); ctx.quadraticCurveTo(i * wid * 0.15, len * 0.5, i * wid * 0.22, len); ctx.stroke(); }
              ctx.fillStyle = css(SV.rgb(col), 0.9); ctx.fillRect(-wid, len * (fore ? 0.55 : 0.42) - 2, wid * 2, 3.6);
              ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(-wid, len * (fore ? 0.55 : 0.42) - 2, wid * 2, 0.7);
            }
            if (fore && facing) {
              const p0 = pass === 0;
              ctx.fillStyle = p0 ? "#3a2e22" : `rgba(190,255,230,${0.7 + 0.25 * Math.sin(s.t * 3)})`;
              ctx.beginPath(); ctx.arc(0, len * 0.78, p0 ? 3 : 1.6, 0, TAU); ctx.fill();
            }
          },
        });
        p.pop();
      }
    }
    p.ell(-7, 0, 0.3, 10, 4.2, 4.0, "#6e5e48");                                      // abdomen with rings and dye
    for (const x of [-13, -10, -7, -4]) p.band(-7, 0, 0.3, 10.05, 4.25, 4.05, 0, x + 7 - 0.4, x + 7 + 0.4, "#4a3e30", { ol: false });
    p.cap(-15, 0, 3.6, -2, 0, 4.4, 0.8, col, { flat: true, ol: false, dp: [-7, 0, 8] });
    p.ball(3.5, 0, 1.2, 4.8, "#8a7a5e");                                              // shaggy thorax
    p.ell(8.2, 0, 1.6, 2.8, 3.0, 2.7, "#7a6a50");
    for (const sd of [-1, 1]) {
      p.ell(9.6, sd * 1.8, 2.4, 1.1, 1.1, 1.1, "#141008", { spec: true });
      p.chain([[9.6, sd * 1, 3.8], [12, sd * 3.5, 7], [14, sd * 7, 8.2]], 0.45, 0.2, "#5a4a36");
    }
    // the witchfire sac in the forelegs, glowing
    const pulse = 0.85 + 0.15 * Math.sin(s.t * 4);
    for (const sd of [-1, 1]) p.seg(8, sd * 2.4, -1, 12.4, sd * 2.2, -4.5, "#3a2e20", 0.7);
    p.ball(13, 0, -5.2, 3.6 * pulse, "#9cf0b4", { spec: true, ol: "rgba(40,80,40,.7)" });
    p.glow(13, 0, -5.2, 12 * pulse, "#a0ffc0", 0.5, { db: 5 });
    p.pop();
  }

  // kind -> drawing, size (selection radius, map px), the health bar's height (real px), flying altitude, walk speed
  // (px/s) and stride (px per walk cycle)
  const KINDS = {
    rifleman: { f: rifleman, sc: 1.3, r: 10, top: 34, speed: 34, stride: 17, fac: "concord", name: "Rifleman" },
    walker: { f: walker, sc: 1.08, r: 17, top: 46, speed: 40, stride: 28, fac: "concord", name: "Steam Walker" },
    ironclad: { f: ironclad, sc: 1.0, r: 23, top: 34, speed: 32, stride: 1, fac: "concord", name: "Ironclad", tracked: true },
    gyro: { f: gyro, sc: 1.1, r: 14, top: 20, alt: 46, speed: 70, stride: 1, fac: "concord", name: "Gyrocopter", air: true },
    archer: { f: archer, sc: 1.3, r: 10, top: 32, speed: 36, stride: 18, fac: "court", name: "Briar Archer" },
    wolf: { f: wolf, sc: 1.2, r: 13, top: 25, speed: 80, stride: 30, fac: "court", name: "Dire Wolf" },
    boar: { f: boar, sc: 1.12, r: 16, top: 27, speed: 46, stride: 22, fac: "court", name: "Thornback Boar" },
    glimmerwing: { f: glimmerwing, sc: 1.05, r: 22, top: 18, alt: 54, speed: 42, stride: 1, fac: "court", name: "Glimmerwing", air: true },
  };
  return { KINDS, C, sh, hex };
})();
