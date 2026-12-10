// Brass & Aether, oblique view: Brass Concord units. One OB.unit(kind, def) per kind; see oblique/README.md for the
// fields, the poses each kind needs and the checklist. Local frame: x forward, y to the unit's right, z up, real
// game px; the origin is the ground point under the unit. draw(p, s) is called once per baked frame (16 facings x
// every pose frame), so it may be as detailed as it likes. Worked examples: rifleman, walker, ironclad, gyro.
"use strict";
(() => {
  const { TAU, ik, limb, lerp3, PAL, sh, mix, hex, pose, fall } = OB;

  // ------------------------------------------------------------------ Rifleman: core ranged infantry (rifle)
  // idle: rifle grounded at the right side; walk: at port arms; attack: shouldered and aimed (f 0 = the shot: a
  // flash, a kick of the stock, a puff of powder smoke), held aimed between shots; death: falls on its side.
  function rifleman(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, aim = q.aim;
    if (q.dead >= 0) fall(p, q.dead, 1, 12);
    const bob = mv ? 0.5 - Math.abs(Math.cos(th)) * 1.0 : Math.sin(q.t * 2.2) * 0.12;
    const hipZ = 12 + bob, trous = PAL.cloth, boot = "#1d1712";
    for (const sd of [-1, 1]) {                                                    // legs: the swinging foot lifts
      const a = th + (sd > 0 ? Math.PI : 0), fx = mv ? Math.sin(a) * 4.4 : aim ? sd * 1.8 : sd * -0.2, fz = mv ? Math.max(0, Math.cos(a)) * 2.4 : 0;
      const hip = [0, sd * 2.0, hipZ], foot = [fx, sd * (aim ? 2.9 : 2.3), fz + 1.4];
      limb(p, hip, foot, 6.4, 6.3, [1, 0, 0.1], 1.75, 1.45, trous);
      p.ell(foot[0] + 1.0, foot[1], foot[2] - 0.55, 2.3, 1.25, 1.05, boot);
    }
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.13 : aim ? 0.08 : 0.02);
    if (aim) p.rz(-0.18);                                                          // turned a little into the shoulder
    p.ell(-0.3, 0, 0.8, 3.4, 3.8, 3.1, sh(col, -0.18), { mat: { name: "grain", a: 0.25 } });   // coat skirts
    p.ell(0, 0, 5.4, 3.1, 4.0, 5.3, col);                                          // red coat
    p.band(0, 0, 5.4, 3.2, 4.1, 5.4, 2, -4.1, -2.9, "#2a1d12");                    // belt
    p.ell(3.05, 0, 1.9, 0.45, 0.8, 0.6, PAL.brass, { dp: [6, 0, 2], ol: false, spec: true });   // buckle
    for (const sd of [-1, 1]) {                                                    // white crossbelts, front and back
      p.cap(2.55, -sd * 3.0, 9.0, 3.05, sd * 3.0, 2.6, 0.55, "#efe9d8", { flat: true, dp: [6, 0, 6], lw: 0.5 });
      p.cap(-2.55, -sd * 3.0, 9.0, -3.0, sd * 3.0, 2.6, 0.55, "#efe9d8", { flat: true, dp: [-6, 0, 6], lw: 0.5 });
    }
    for (const z of [4.4, 6.4]) p.ell(3.2, 0, z, 0.35, 0.4, 0.4, PAL.brassLt, { dp: [6, 0, 5], ol: false, flat: true });
    p.box(-3.8, 0, 6.0, 1.25, 2.6, 2.7, "#5a4128", { dp: [-7, 0, 6], mat: { name: "planks", a: 0.3 } });   // knapsack, bedroll, canteen
    p.cap(-3.8, -2.9, 9.3, -3.8, 2.9, 9.3, 1.15, "#8d8470", { dp: [-7, 0, 9] });
    p.ell(-2.2, -3.7, 3.4, 1.0, 0.7, 1.3, "#7a8a8a", { spec: true, dp: [-4, -5, 3] });
    // the rifle: grounded (idle), at port arms (walk) or shouldered (attack, kicking back at the shot)
    const kick = aim && q.fire >= 0 ? Math.max(0, 1 - q.fire * 3) : 0;
    let butt, muz;
    if (aim) { butt = [0.8 - kick * 1.4, 3.0, 9.6 + kick * 0.4]; muz = [15.8 - kick * 1.4, 1.0, 10.9 + kick * 1.6]; }
    else if (mv) { butt = [2.0, 3.0, 0.6]; muz = [5.2, -3.3, 15.4]; }
    else { butt = [1.3, 4.9, -11.0]; muz = [1.9, 4.6, 5.0]; }
    const rH = aim ? lerp3(butt, muz, 0.2) : lerp3(butt, muz, mv ? 0.3 : 0.62), lH = aim ? lerp3(butt, muz, 0.56) : mv ? lerp3(butt, muz, 0.66) : [0.7, -4.2, -1.2];
    const stock = lerp3(butt, muz, 0.36), bay = lerp3(butt, muz, 1.2);
    const sa = [0.2, -3.9, 9.6], sb = [0.2, 3.9, 9.6];
    limb(p, sb, rH, 4.7, 4.5, [-1, 0.8, -0.4], 1.35, 1.2, col, col);
    p.ball(...rH, 0.95, PAL.skin, { ol: false });
    p.cap(...butt, ...stock, 0.95, "#4a3320", { mat: { name: "grain", a: 0.5 } }); p.cap(...stock, ...muz, 0.55, "#76787f", { spec: true });
    p.cap(...muz, ...bay, 0.32, "#c8ccd4", { r1: 0.08 });
    p.ball(...lerp3(butt, muz, 0.42), 0.6, PAL.brass, { ol: false, spec: true });      // the lock
    limb(p, sa, lH, 4.7, 4.5, [-1, -0.8, -0.4], 1.35, 1.2, col, col);
    p.ball(...lH, 0.95, PAL.skin, { ol: false });
    if (aim) {
      p.mark("muzzle", ...muz);
      const d = [muz[0] - butt[0], muz[1] - butt[1], muz[2] - butt[2]], l = Math.hypot(...d);
      if (q.fire >= 0 && q.fire < 0.34) p.flash(...muz, d[0] / l, d[1] / l, d[2] / l, 2.4, 1 - q.fire * 3);
      if (q.fire >= 0) for (let i = 0; i < 3; i++) {                               // the powder smoke hanging after it
        const k = q.fire, r = 1.4 + k * 3 + i * 0.6;
        p.at(muz[0] + 1 + i * 1.6 + k * 4, muz[1] - 0.5 + i * 0.4, muz[2] + k * 3 + i * 0.5, (ctx) => { ctx.fillStyle = `rgba(232,228,218,${0.55 * (1 - k)})`; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }, { db: 60 });
      }
    }
    for (const q2 of [sa, sb]) p.ell(q2[0], q2[1], q2[2] + 0.4, 1.3, 1.6, 0.8, PAL.brassLt, { flat: true, lw: 0.4 });   // epaulettes
    // head and shako (bent to the sights when aiming)
    p.push(); if (aim) { p.tr(0.6, 0.8, -0.3); p.ry(0.12); }
    p.cap(0.1, 0, 10.0, 0.25, 0, 11.6, 1.15, PAL.skin, { ol: false });
    p.ball(0.45, 0, 12.6, 2.55, PAL.skin);
    for (const sd of [-1, 1]) p.ell(2.55, sd * 0.85, 13.1, 0.3, 0.32, 0.4, "#201510", { flat: "#201510", ol: false, dp: [6, 0, 13] });
    p.cap(2.65, -0.95, 12.15, 2.65, 0.95, 12.15, 0.38, "#4a2c18", { flat: true, ol: false, dp: [6, 0, 12] });   // moustache
    p.vcyl(0.15, 0, 13.3, 18.2, 2.5, "#1f2233", { r1: 2.8, top: "#2b2f46" });
    p.ell(2.65, 0, 15.6, 0.4, 1.05, 1.35, "#d9b35a", { dp: [7, 0, 16], spec: true });   // brass plate
    p.poly([[2.3, -1.9, 13.6], [3.7, -1.4, 13.25], [3.7, 1.4, 13.25], [2.3, 1.9, 13.6]], "#121320", { dp: [6, 0, 13] });   // peak
    p.ball(1.4, 0, 18.9, 0.95, col);                                               // pompom
    p.pop();
    p.pop();
  }
  OB.unit("rifleman", { draw: rifleman, sc: 1.3, top: 20, hit: 9, stride: 17, poses: { idle: { n: 4, dur: 2.8, loop: true }, walk: { n: 8, loop: true }, attack: { n: 4, dur: 0.45 }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Steam Walker: armoured skirmisher (autocannon)
  // a round copper boiler-hull on two piston legs, armour plates in the owner's colour round its waist, twin
  // autocannons at the sides that fire in turn (f 0: the right gun, f 0.5: the left), a glass viewport at the front
  // and a smokestack behind; death: the boiler bursts and it slumps forward.
  function plateRivets(ctx, w, h) { OB.DECO.plate(ctx, w, h); }
  function walker(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col;
    if (q.dead >= 0) { p.tr(0, 0, -6 * Math.min(1, q.dead * 2)); p.ry(Math.min(1, q.dead * 1.5) * 0.5); }
    const bob = mv ? -Math.abs(Math.sin(th)) * 1.4 : Math.sin(q.t * 2) * 0.25, hz = 25 + bob, roll = mv ? Math.sin(th) * 0.05 : 0;
    for (const sd of [-1, 1]) {
      const a = th + (sd > 0 ? Math.PI : 0), fx = mv ? Math.sin(a) * 6.5 : 0, fz = mv ? Math.max(0, Math.cos(a)) * 3.4 : 0;
      const hip = [0, sd * 8.5, hz - 7], foot = [fx + 1, sd * 10.5, fz + 1.6];
      const knee = ik(hip, foot, 10.5, 11.5, [1, sd * 0.25, 0]);
      p.cap(...hip, ...knee, 2.6, PAL.ironDk, { spec: true }); p.cap(...knee, ...foot, 2.0, PAL.iron, { spec: true });
      p.cap(hip[0] - 1, hip[1] + sd * 1.6, hip[2] - 1, (knee[0] + foot[0]) / 2 - 1, foot[1] + sd * 1.5, (knee[2] + foot[2]) / 2, 0.75, PAL.brass, { spec: true });   // hydraulic ram
      p.ball(...knee, 2.4, PAL.brass, { spec: true });
      p.box(foot[0] + 1.2, foot[1], foot[2] - 0.6, 4.6, 2.7, 1.1, PAL.ironDk, { mat: "iron" });
      p.box(foot[0] + 5.2, foot[1], foot[2] - 0.9, 1.2, 2.2, 0.8, PAL.iron);
      if (mv && fz < 0.2 && Math.cos(a) > -0.3) p.glow(foot[0] - 3, foot[1], 2, 5, "#ffffff", 0.18);   // steam as the foot lands
    }
    p.box(0, 0, hz - 8.5, 4.5, 8.2, 2.6, PAL.iron, { mat: "iron" });               // pelvis
    p.push(); p.tr(0, 0, hz); p.rx(roll);
    p.ball(0, 0, 0, 11.5, PAL.copper, { mat: { name: "copper", a: 0.45 }, spec: true });
    for (let i = 0; i < 12; i++) {                                                  // the owner's armour plates
      const a = i / 12 * TAU;
      if (Math.cos(a) > 0.86) continue;                                             // the viewport goes there
      p.push(); p.rz(a); p.tr(11.1, 0, -1.2); p.box(0, 0, 0, 0.9, 2.65, 3.1, col, { dp: [14, 0, 0], decor: { e: plateRivets }, bevel: true }); p.pop();
    }
    p.band(0, 0, 0, 11.6, 11.6, 11.6, 2, 3.4, 4.2, PAL.copperDk, { ol: false });   // seams
    p.band(0, 0, 0, 11.6, 11.6, 11.6, 2, 8.4, 9.0, PAL.copperDk, { ol: false });
    p.ell(9.4, 0, 2.0, 2.5, 4.2, 3.4, "#8fe6e6", { a: 0.85, spec: true, dp: [16, 0, 2] });   // glass viewport
    p.glow(10.5, 0, 2, 4, "#c8fff8", 0.25, { db: 2 });
    for (const sd of [-1, 1]) {                                                    // twin autocannons, firing in turn
      const ph = q.fire < 0 ? 9 : sd > 0 ? q.fire : (q.fire + 0.5) % 1;
      const kick = ph < 0.3 ? (1 - ph / 0.3) * 2.2 : 0;
      p.box(1.5, sd * 12.4, -1.5, 4.2, 2.3, 2.6, PAL.copper, { dp: [1.5, sd * 15, -1.5], mat: { name: "copper", a: 0.4 }, bevel: true });
      p.cap(4 - kick, sd * 12.4, -1.5, 18 - kick, sd * 12.4, -1.5, 1.45, PAL.ironDk, { dp: [11, sd * 14, -1.5], spec: true });
      p.cap(16.5 - kick, sd * 12.4, -1.5, 19 - kick, sd * 12.4, -1.5, 1.85, PAL.iron, { dp: [18, sd * 14, -1.5] });
      if (q.aim) p.mark(sd > 0 ? "muzzle" : "muzzle2", 19.5, sd * 12.4, -1.5);
      if (ph < 0.25) p.flash(19.5 - kick, sd * 12.4, -1.5, 1, 0, 0, 2.6, 1 - ph / 0.25);
    }
    p.vcyl(-7.5, 0, 6, 15, 2.3, PAL.ironDk, { top: "#111", spec: true });          // smokestack and pressure gauge
    p.vcyl(-7.5, 0, 12.5, 13.5, 2.7, PAL.brass, { top: false, spec: true });
    p.ell(-2, 4.5, 10.3, 1.8, 1.8, 0.5, "#e8e2cf", { db: 3 });
    if (q.dead >= 0) for (let i = 0; i < 4; i++) p.glow(Math.sin(i * 2) * 6, Math.cos(i * 3) * 6, 4 + i, 8 + q.dead * 6, i % 2 ? "#ffb347" : "#ffffff", 0.5 * (1 - q.dead), { db: 40 });
    p.pop();
    p.puffs(-7.5, 0, hz + 16, q.t, 3, { dark: true, rise: 14, size: 1.6, drift: 6, rate: mv ? 0.9 : 0.5 });   // coal smoke
  }
  OB.unit("walker", { draw: walker, sc: 1.08, top: 40, hit: 24, stride: 28, weapons: { autocannon: "muzzle" },
    poses: { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 8, loop: true }, attack: { n: 4, dur: 0.4 }, death: { n: 5, dur: 0.9 } } });

  // ------------------------------------------------------------------ Ironclad: main battle tank (cannon, turret)
  // a riveted land-ironclad: two heavy tracks under iron fenders striped in the owner's colour, a sloped glacis,
  // exhausts behind, a pennant on the aerial and a brass turret with a long gun. The turret turns on its own: its
  // angle to the hull comes in s.v (variant: 16 steps), so it is baked per turret direction too.
  function trackSide(ctx, w, h, off, fwd) {
    ctx.fillStyle = "#1c1c20"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#3e3e46"; for (let x = (fwd ? off : -off) - 5; x < w + 5; x += 5) { ctx.fillRect(x, 0, 2.2, 1.6); ctx.fillRect(x, h - 1.6, 2.2, 1.6); }
    for (let i = 0; i < 5; i++) {
      const x = 5 + i * (w - 10) / 4;
      ctx.fillStyle = "#4a4a52"; ctx.beginPath(); ctx.arc(x, h * 0.55, 3.2, 0, TAU); ctx.fill();
      ctx.fillStyle = PAL.brassDk; ctx.beginPath(); ctx.arc(x, h * 0.55, 1.3, 0, TAU); ctx.fill();
    }
  }
  function hullTop(ctx, w, h) {
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(0, 0, w, 1.2);
    ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 0.5; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = "#c0c2c8"; for (let x = 4; x < w - 2; x += 4) for (const y of [1.6, h - 1.6]) { ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill(); }
    ctx.fillStyle = "#1b1b1d"; for (const y of [h * 0.28, h * 0.72]) { ctx.beginPath(); ctx.arc(5, y, 2.2, 0, TAU); ctx.fill(); }
  }
  function rivetRow(ctx, w, h) { ctx.fillStyle = "#b8bac0"; for (let x = 3; x < w - 1; x += 4) { ctx.beginPath(); ctx.arc(x, 1.4, 0.45, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x, h - 1.4, 0.45, 0, TAU); ctx.fill(); } }
  function ironclad(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, off = mv ? q.ph * 5 : 0, aim = (+s.v || 0) / 16 * TAU;
    const hullC = hex(mix(PAL.iron, col, 0.07));
    if (q.dead >= 0) p.tr(0, 0, -2 * q.dead);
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
    p.box(-1.5, 0, 11.6, 17, 7.2, 3.4, hullC, { mat: { name: "iron", a: 0.5 }, decor: { t: hullTop, f: rivetRow, b: rivetRow, w: rivetRow }, bevel: true });
    p.poly([[15.5, -7.2, 15], [15.5, 7.2, 15], [21, 6.6, 9.2], [21, -6.6, 9.2]], hullC, { mat: { name: "iron", a: 0.5 }, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = "rgba(0,0,0,.3)"; for (let x = 2; x < 14; x += 3) { ctx.beginPath(); ctx.arc(x, 1.3, 0.45, 0, TAU); ctx.fill(); } ctx.fillStyle = "#1b1b1d"; ctx.fillRect(4.5, 3.2, 5.4, 1.3); }, frame: [[15.5, -7.2, 15], [0, 1, 0], [1, 0, -1.05]], w: 15, h: 8 });
    for (const sd of [-1, 1]) {
      p.poly([[15.5, sd * 7.2, 15], [21, sd * 6.6, 9.2], [15.5, sd * 7.2, 8.2]], hullC);
      p.cap(-18, sd * 4, 13.5, -20.5, sd * 4, 19, 1.3, PAL.ironDk);
      p.vcyl(-20.5, sd * 4, 18.4, 19.4, 1.5, PAL.brassDk, { top: "#111" });
    }
    p.cap(-14, -5.5, 15, -16, -5.5, 30, 0.3, "#222", { flat: true, ol: false });  // aerial and pennant
    const wv = Math.sin(q.t * 5) * 1.2;
    p.poly([[-16, -5.5, 30], [-21.5, -5.5 + wv * 0.4, 29 + wv * 0.3], [-16, -5.5, 26.5]], col, { back: sh(col, -0.25) });
    p.puffs(-20.5, 0, 20, q.t, 2, { dark: true, rise: 10, size: 1.5, drift: 5, rate: mv ? 1.6 : 0.6 });
    // turret
    p.push(); p.tr(2, 0, 15); p.rz(aim);
    p.vcyl(0, 0, 0, 1.8, 8.6, PAL.brassDk, { top: false });
    const rc = q.fire >= 0 ? -4 * Math.max(0, 1 - q.fire * 2.5) : 0;
    p.dome(0, 0, 1.7, 8.2, 7.2, PAL.brass, { spec: true, mat: { name: "brass", a: 0.35 } });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; p.ell(Math.cos(a) * 8.0, Math.sin(a) * 8.0, 2.6, 0.45, 0.45, 0.45, PAL.brassLt, { flat: true, ol: false, dp: [Math.cos(a) * 12, Math.sin(a) * 12, 2] }); }
    p.box(8.5, 0, 4.2, 2.2, 3.0, 2.6, PAL.brassDk, { dp: [11, 0, 4.2] });
    p.cap(9.5 + rc, 0, 4.4, 29 + rc, 0, 4.4, 1.45, "#2c2d32", { dp: [19, 0, 4.4], spec: true });
    p.box(28.5 + rc, 0, 4.4, 2.2, 2.0, 2.0, PAL.ironDk, { dp: [29, 0, 4.4], decor: { t: (ctx, w, h) => { ctx.fillStyle = "#000"; ctx.fillRect(1.2, 0, 0.7, h); ctx.fillRect(2.6, 0, 0.7, h); } } });
    p.mark("muzzle", 31, 0, 4.4);
    if (q.fire >= 0 && q.fire < 0.3) { p.flash(31 + rc, 0, 4.4, 1, 0, 0, 4.2, 1 - q.fire / 0.3); p.glow(31, 0, 4.4, 10, "#ffb347", 0.6 * (1 - q.fire / 0.3), { db: 80 }); }
    if (q.fire >= 0) p.puffs(30, 0, 4.4, q.fire * 2, 3, { rise: 6, size: 2.6 * (1 - q.fire), drift: 4, rate: 0.5 });
    p.vcyl(-2.5, -2.5, 7.6, 9.2, 2.6, PAL.brassDk, { top: PAL.brass, db: 3 });  // commander's hatch
    p.pop();
    if (q.dead >= 0) for (let i = 0; i < 3; i++) p.glow(-6 + i * 6, 0, 16, 10 + 8 * q.dead, "#ff8c30", 0.6 * (1 - q.dead), { db: 90 });
  }
  OB.unit("ironclad", { draw: ironclad, sc: 1.0, top: 30, hit: 12, stride: 1, w: 26,
    // the turret's angle to the hull, quantised to 16 steps (each one a baked variant)
    variant: (e) => e.turret == null ? 0 : ((Math.round((e.turret - e.face) / TAU * 16) % 16) + 16) % 16,
    poses: { idle: { n: 2, dur: 2, loop: true }, walk: { n: 4, loop: true }, attack: { n: 4, dur: 0.6 }, death: { n: 4, dur: 0.8 } } });

  // ------------------------------------------------------------------ Gyrocopter: air raider (machine gun)
  // a brass gyrocopter: egg-shaped cab tinted with the owner's colour, a glass bubble with the goggled pilot, a long
  // tail boom with a tail rotor, skids and a chattering gun under the nose. Flies nose-down when moving; its rotor is
  // a loop of frames (pose fly). Its flying height is `alt` (real px): the view lifts it and throws its shadow.
  function gyro(p, s) {
    const q = pose(s), col = s.col, body = hex(mix(PAL.brass, col, 0.45)), spin = q.fly ? s.f * TAU / 3 : q.t * 26;
    if (q.dead >= 0) { p.tr(0, 0, -30 * q.dead * q.dead); p.rx(q.dead * 2); }
    p.push(); p.ry(0.12);
    p.cap(-5, 0, 0.6, -22, 0, 2.4, 1.6, PAL.brassDk, { r1: 0.95 });
    p.cap(-14, 0, 1.55, -19, 0, 2.1, 1.75, col, { r1: 1.25 });
    p.poly([[-19, 0, 2.2], [-23.5, 0, 2.6], [-24.5, 0, 8.5], [-21.5, 0, 7.5]], col, { back: sh(col, -0.2) });
    p.poly([[-20, -4, 2.6], [-23, -4, 2.8], [-23, 4, 2.8], [-20, 4, 2.6]], PAL.brassDk);
    p.ell(-22.5, 1.6, 5, 4.2, 0.25, 4.2, "#dcdcd7", { a: 0.16, flat: "rgba(220,220,215,.16)", ol: false, noShadow: true, db: 2 });
    { const a = spin * 2; p.cap(-22.5 - Math.cos(a) * 4, 1.7, 5 - Math.sin(a) * 4, -22.5 + Math.cos(a) * 4, 1.7, 5 + Math.sin(a) * 4, 0.45, "#3c2e20", { flat: true, ol: false, db: 2 }); }
    p.ball(-22.5, 1.9, 5, 0.8, PAL.brass, { db: 2 });
    for (const sd of [-1, 1]) {                                                      // skids
      p.cap(7, sd * 5, -7.2, -7, sd * 5, -7.2, 0.7, PAL.ironDk);
      p.cap(7, sd * 5, -7.2, 9, sd * 5, -5.8, 0.7, PAL.ironDk);
      p.seg(3, sd * 5, -7, 2.5, sd * 3, -3, PAL.ironDk, 0.9); p.seg(-4, sd * 5, -7, -3.5, sd * 3, -3, PAL.ironDk, 0.9);
    }
    p.ell(0, 0, 0, 9, 6.4, 6.6, body, { mat: { name: "brass", a: 0.4 } });          // the cab
    p.band(0, 0, 0, 9.05, 6.45, 6.65, 0, -4.2, -1.8, col, { ol: false });            // owner's band
    p.ball(1.5, 0, 3.4, 2.1, PAL.skin, { dp: [3, 0, 3] });                           // pilot in a leather cap and brass goggles
    p.ell(1.3, 0, 4.4, 2.2, 2.2, 1.4, "#5a3a22", { dp: [3, 0, 3.5] });
    p.ell(3.1, 0, 3.6, 0.6, 1.7, 0.7, PAL.brass, { dp: [3.5, 0, 3.6], flat: true });
    p.ell(4.6, 0, 1.6, 4.4, 4.4, 4.2, "#a6e8f0", { a: 0.5, spec: true, dp: [7, 0, 2] });   // glass bubble
    p.cap(9.5, 2.8, -3.5, 15.5, 2.8, -3.5, 0.85, PAL.ironDk, { dp: [12, 3, -3] });
    p.mark("muzzle", 16.5, 2.8, -3.5);
    if (q.fire >= 0 && (q.fire * 6 | 0) % 2 === 0) p.flash(16.5, 2.8, -3.5, 1, 0, -0.1, 1.8, 1 - q.fire);
    p.vcyl(-1.5, 0, 5.5, 8.5, 2.4, PAL.iron, { top: PAL.ironDk });                 // engine and mast
    p.cap(0, 0, 5.5, 0, 0, 10.5, 0.9, PAL.brass);
    p.push(); p.tr(0, 0, 10.6);                                                      // main rotor
    p.ell(0, 0, 0, 21, 21, 0.2, "#e8e4dc", { flat: "rgba(232,228,220,.13)", ol: "rgba(40,30,20,.12)", sa: 0.1, db: 30 });
    for (let i = 0; i < 3; i++) {
      const a = spin + i / 3 * TAU;
      p.cap(0, 0, 0, Math.cos(a) * 20.5, Math.sin(a) * 20.5, 0, 0.75, "#3c2e20", { flat: "rgba(48,36,24,.78)", ol: false, db: 31, r1: 0.55 });
    }
    p.ball(0, 0, 0.3, 1.5, PAL.brass, { db: 32 });
    p.pop();
    p.pop();
    if (q.dead >= 0) p.puffs(0, 0, 6, q.dead * 3, 4, { dark: true, rise: 20, size: 3 });
  }
  OB.unit("gyro", { draw: gyro, sc: 1.1, top: 12, hit: 0, alt: 46, w: 30,
    poses: { fly: { n: 3, dur: 0.12, loop: true }, idle: { n: 3, dur: 0.12, loop: true }, attack: { n: 4, dur: 0.35 }, death: { n: 6, dur: 1.0 } } });
})();
