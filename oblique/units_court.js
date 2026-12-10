// Brass & Aether, oblique view: Verdant Court units (and the bosses and co-op kinds, which also go here: see README.md
// for the list). One OB.unit(kind, def) per kind; local frame x forward, y right, z up, real game px from the ground
// point. Worked examples: archer, wolf, boar, glimmerwing.
"use strict";
(() => {
  const { TAU, limb, lerp3, PAL, sh, css, rgb, pose, fall } = OB;

  // ------------------------------------------------------------------ Briar Archer: core ranged (thorn)
  // a fey ranger: leather jerkin, a hooded cloak in the owner's colour trimmed with leaves, a quiver on the back and a
  // tall yew bow carried low on the march, nocked and held up when standing; attack: the string drawn to the cheek and
  // loosed at f 0 (the bow snaps forward, the string hums), redrawn by the end; cast (Empower): the bow raised high
  // with a green glow running along it; death: crumples.
  function archer(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, cloak = sh(col, -0.12);
    if (q.dead >= 0) fall(p, q.dead, -1, 12);
    const bob = mv ? 0.5 - Math.abs(Math.cos(th)) * 1.0 : Math.sin(q.t * 2.0) * 0.12;
    const hipZ = 12.3 + bob, leg = "#2c241a";
    for (const sd of [-1, 1]) {
      const a = th + (sd > 0 ? Math.PI : 0), fx = mv ? Math.sin(a) * 4.6 : sd * 0.6, fz = mv ? Math.max(0, Math.cos(a)) * 2.6 : 0;
      const hip = [0, sd * 1.8, hipZ], foot = [fx, sd * (mv ? 2.0 : 2.6), fz + 1.2];
      limb(p, hip, foot, 6.6, 6.4, [1, 0, 0.1], 1.45, 1.2, leg);
      p.ell(foot[0] + 0.9, foot[1], foot[2] - 0.45, 2.1, 1.05, 0.95, "#4a3420");
    }
    p.push(); p.tr(0, 0, hipZ); p.ry(mv ? 0.15 : 0.03);
    const fl = Math.sin(q.t * 6) * (mv ? 1.2 : 0.4), tail = mv ? -7.5 : -4.6, low = mv ? -2.2 : -4.2;
    const cl = [[-1.6, -3.6, 9.8], [-2.0, 3.6, 9.8], [tail, 4.8 + fl * 0.3, low + fl], [tail - 0.6, 0, low - 0.6 + fl * 0.6], [tail, -4.8 - fl * 0.3, low + fl]];
    p.poly(cl, cloak, { back: sh(col, -0.45), dp: [-6, 0, 5] });
    for (let i = 0; i < 5; i++) { const c = lerp3(cl[4], cl[2], i / 4); p.ell(c[0] - 0.4, c[1], c[2] - 0.2, 1.0, 1.2, 0.8, i % 2 ? "#5e8a3a" : "#7aa04a", { dp: [-8, 0, 2], lw: 0.4 }); }
    p.ell(0, 0, 0.9, 2.8, 3.3, 2.6, "#4a3826");                                     // tunic skirt
    p.ell(0, 0, 5.4, 2.6, 3.4, 5.0, "#5e4a32", { mat: { name: "grain", a: 0.25 } }); // jerkin
    p.band(0, 0, 5.4, 2.65, 3.45, 5.05, 2, -3.8, -2.9, "#3a2614");                  // belt
    p.band(0, 0, 5.4, 2.7, 3.5, 5.1, 2, 2.4, 4.6, cloak);                            // the cloak's mantle over the shoulders
    p.cap(2.2, -2.8, 8.6, 2.6, 2.8, 2.4, 0.5, "#3a2614", { flat: true, dp: [6, 0, 5] });   // quiver strap
    p.box(-3.3, 1.2, 6.6, 1.2, 1.3, 3.8, "#6a4a2a", { dp: [-7, 0, 6], mat: { name: "bark", a: 0.4 } });   // quiver and fletchings
    for (let i = 0; i < 4; i++) p.cap(-3.3, 0.6 + i * 0.4, 10.4, -3.6, 0.4 + i * 0.5, 12.6, 0.38, i % 2 ? "#e8e0c8" : "#b84030", { flat: true, ol: false, dp: [-7, 0, 11] });
    // arms and bow: bowC the grip, bu the bow's up direction, rH the drawing hand
    const sa = [0.2, -3.5, 9.4], sb = [0.2, 3.5, 9.4];
    let bowC, rH, bu, draw = 0;
    const cast = q.cast >= 0;
    if (mv) { bowC = [3.0, -4.3, 2.5]; bu = OB.norm([0.75, -0.15, 0.65]); rH = [0.6, 4.0, 3.2]; }
    else if (cast) { bowC = [3.0, -1.2, 18 - 2 * Math.abs(q.cast - 0.5)]; bu = OB.norm([0.1, -1, 0.15]); rH = [2.4, 2.8, 14]; }
    else if (q.aim) {
      // loosed at f 0, redrawn from f 0.35, full draw by f 0.85
      draw = q.fire < 0.35 ? 0 : Math.min(1, (q.fire - 0.35) / 0.5);
      bowC = [7.2, -0.4, 9.6]; bu = OB.norm([0.05, -0.1, 1]); rH = [6.6 - draw * 5.6, 0.4, 10.2];
    } else { bowC = [6.2, -0.8, 8.5]; bu = OB.norm([0.1, -0.12, 1]); rH = [4.6, 0.2, 8.8]; draw = 0.3; }
    const bpts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 4 - 1, bend = (1 - u * u) * (2.2 + draw * 1.4);
      bpts.push([bowC[0] + bu[0] * u * 11 + bend * (mv ? 0.8 : 1), bowC[1] + bu[1] * u * 11 + (mv ? 0.4 : 0) * bend, bowC[2] + bu[2] * u * 11]);
    }
    const lH = bowC;
    limb(p, sa, lH, 4.5, 4.4, [-0.6, -1, -0.5], 1.1, 0.95, "#5e4a32");
    p.ball(...lH, 0.85, PAL.fey, { ol: false });
    p.chain(bpts, 0.75, 0.75, "#5a3a1c", { db: 1 });
    const nock = mv || cast ? null : [rH[0], rH[1], rH[2]];
    if (nock) { p.seg(...bpts[0], ...nock, "#e8e2cc", 0.22, { db: 2 }); p.seg(...nock, ...bpts[8], "#e8e2cc", 0.22, { db: 2 }); }
    else p.seg(...bpts[0], ...bpts[8], "#e8e2cc", 0.22, { db: 2 });
    if (nock && (draw > 0.05 || !q.aim)) {                                          // the thorn-arrow on the string
      p.cap(nock[0], nock[1], nock[2], bowC[0] + 2.2, bowC[1], bowC[2], 0.3, "#7a5a34", { flat: true, ol: false, db: 3 });
      p.cap(bowC[0] + 2.2, bowC[1], bowC[2], bowC[0] + 3.6, bowC[1], bowC[2], 0.45, "#9ad060", { r1: 0.05, flat: true, ol: false, db: 3 });
    }
    if (q.aim) {
      p.mark("muzzle", bowC[0] + 3.6, bowC[1], bowC[2]);
      if (q.fire >= 0 && q.fire < 0.25) p.glow(bowC[0] + 2, bowC[1], bowC[2], 5, "#c8ff90", 0.6 * (1 - q.fire / 0.25), { db: 40 });
    }
    if (cast) for (let i = 0; i <= 8; i += 2) p.glow(...bpts[i], 3 + 2 * Math.sin(q.cast * 9 + i), "#a8ff80", 0.7, { db: 40 });
    limb(p, sb, rH, 4.5, 4.4, [-1, 1, -0.5], 1.1, 0.95, "#5e4a32");
    p.ball(...rH, 0.85, PAL.fey, { ol: false });
    // head under the hood, pointed ears
    p.cap(0.1, 0, 10, 0.2, 0, 11.4, 1.0, PAL.fey, { ol: false });
    p.ball(0.4, 0, 12.6, 2.3, PAL.fey);
    for (const sd of [-1, 1]) p.ell(2.35, sd * 0.8, 12.9, 0.28, 0.32, 0.38, "#183018", { flat: "#2a4a20", ol: false, dp: [6, 0, 13] });
    for (const sd of [-1, 1]) p.cap(0.1, sd * 2.0, 12.8, -0.5, sd * 3.2, 13.7, 0.45, PAL.fey, { r1: 0.1 });
    p.ell(-0.75, 0, 13.25, 2.7, 2.85, 2.75, cloak);                                   // the hood
    p.cap(-1.6, 0, 14.8, -3.4, 0, 12.6, 1.2, cloak, { r1: 0.5, dp: [-4, 0, 13] });
    p.pop();
  }
  OB.unit("archer", { draw: archer, sc: 1.3, top: 19, hit: 9, stride: 18, weapons: { thorn: "muzzle" },
    poses: { idle: { n: 4, dur: 2.6, loop: true }, walk: { n: 8, loop: true }, attack: { n: 6, dur: 0.9 }, empower: { n: 4, dur: 0.6 }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Dire Wolf: fast swarm raider (bite)
  // a grey dire wolf: deep chest and shaggy ruff, a dark saddle along the spine, war paint and a collar in the owner's
  // colour, a bushy tail. Gallops with the fore and hind pairs reaching together; attack: lunges and snaps (f 0 the
  // jaws close); death: rolls over.
  function wolf(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, fur = "#7d7564", furL = "#958c78", furD = "#4c463c";
    if (q.dead >= 0) fall(p, q.dead, 1, 10);
    const lunge = q.fire >= 0 ? Math.sin(Math.min(1, q.fire * 2) * Math.PI) * 3 : 0;
    const rise = mv ? Math.sin(th) * 1.0 : Math.sin(q.t * 3) * 0.15, pitch = mv ? Math.sin(th) * 0.08 : q.fire >= 0 ? 0.12 * (1 - q.fire) : 0;
    const legs = [[6, -2.6, 0], [6, 2.6, 0.12], [-7, -2.4, 0.5], [-7, 2.4, 0.62]];
    for (const [x, y, ph] of legs) {
      const a = th - ph * TAU, fx = mv ? Math.sin(a) * 5.2 : x > 0 ? lunge * 0.5 : -lunge * 0.3, fz = mv ? Math.max(0, Math.cos(a)) * 2.8 : 0;
      const top = [x + lunge, y, 11 + rise], foot = [x + fx, y * 1.05, fz + 0.9];
      limb(p, top, foot, 6.2, 5.8, x > 0 ? [-1, 0, 0] : [1, 0, 0], 1.6, 1.05, fur, furD);
      p.ell(foot[0] + 0.6, foot[1], foot[2] - 0.3, 1.4, 1.0, 0.7, "#2a2620");
    }
    p.push(); p.tr(lunge, 0, 12 + rise); p.ry(pitch);
    const sw = mv ? Math.sin(th) * 0.5 : Math.sin(q.t * 3.4) * 1.2;
    p.chain([[-9, 0, 1.6], [-13, sw * 0.6, 1.2], [-17, sw, -0.6], [-20.5, sw * 1.6, -3]], 2.0, 1.1, furD);   // tail
    p.ell(-6.5, 0, 0, 4.6, 3.9, 4.3, fur, { mat: { name: "fibre", a: 0.35 } });     // haunches
    p.ell(-1, 0, 0.3, 8.8, 4.1, 4.3, fur, { mat: { name: "fibre", a: 0.35 } });     // body
    p.ell(-1.5, 0, 3.4, 6.5, 2.4, 1.3, furD, { db: 2, ol: false });                 // dark saddle
    for (const sd of [-1, 1]) for (const [x0, x1] of [[-5.5, -2.5], [-2, 1]]) p.cap(x0, sd * 3.9, 2.6, x1, sd * 4.15, -1.4, 0.55, col, { flat: true, ol: false, dp: [x0, sd * 7, 0] });   // war paint
    p.ell(5.2, 0, 1.0, 4.6, 4.5, 5.2, furL, { mat: { name: "fibre", a: 0.35 } });   // chest and ruff
    p.ell(7.0, 0, 3.4, 1.7, 3.5, 3.1, col, { dp: [8.5, 0, 3], lw: 0.5 });          // collar
    p.push(); p.tr(9.5, 0, 5.5); p.ry(mv ? 0.2 : q.fire >= 0 ? 0.25 : -0.05);
    p.ell(0, 0, 0, 3.6, 3.0, 2.9, fur);                                             // head
    const jaw = q.fire >= 0 ? (q.fire < 0.15 ? 0 : Math.min(1, (q.fire - 0.15) * 3) * 0.5) : 0;
    p.cap(2.2, 0, -0.6, 6.6, 0, -1.2, 1.55, furL, { r1: 1.0 });                     // muzzle (upper jaw)
    p.cap(2.0, 0, -1.6, 6.0, 0, -2.4 - jaw * 3, 0.95, "#6a6050", { r1: 0.7 });      // lower jaw
    if (jaw > 0.1) for (const sd of [-1, 1]) p.cap(5.4, sd * 0.6, -1.6, 5.4, sd * 0.6, -2.3 - jaw * 2, 0.22, "#f4f0e0", { flat: true, ol: false, db: 2 });
    p.ell(6.8, 0, -0.9, 0.9, 0.9, 0.75, "#141210", { dp: [9, 0, -1] });
    p.mark("muzzle", 7, 0, -1.6);
    for (const sd of [-1, 1]) {
      p.poly([[0.4, sd * 1.4, 2.0], [-1.4, sd * 2.0, 2.0], [-0.7, sd * 2.3, 5.2]], furD, { back: "#c08a7a" });   // ears
      p.ell(2.4, sd * 1.35, 0.7, 0.4, 0.35, 0.35, "#e0b850", { flat: "#f0c850", ol: false, dp: [5, 0, 1] });
    }
    p.pop();
    p.pop();
  }
  OB.unit("wolf", { draw: wolf, sc: 1.2, top: 22, hit: 12, stride: 30, poses: { idle: { n: 4, dur: 1.8, loop: true }, walk: { n: 8, loop: true }, attack: { n: 4, dur: 0.4 }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Thornback Boar: armoured charger (gore)
  // a heavy wild boar: a bristling black mane set with pale thorn-quills, curved tusks and a fringed saddle-cloth in
  // the owner's colour. Trots with diagonal pairs; attack: a toss of the head (tusks up at f 0.15); charge (fl bit 18,
  // the variant "c"): head low, quills raised, a long reach; death: falls on its side.
  function boar(p, s) {
    const q = pose(s), mv = q.mv, th = q.ph * TAU, col = s.col, hide = "#5c4636", hideD = "#3a2a1e", chg = s.v === "c";
    if (q.dead >= 0) fall(p, q.dead, -1, 12);
    const bob = mv ? -Math.abs(Math.sin(th)) * (chg ? 1.4 : 0.8) : Math.sin(q.t * 1.8) * 0.2;
    const reach = chg ? 1.45 : 1;
    for (const [x, y, ph] of [[7.5, -4, 0], [7.5, 4, 0.5], [-7.5, -4, 0.5], [-7.5, 4, 0]]) {
      const a = th - ph * TAU, fx = mv ? Math.sin(a) * 4.2 * reach : 0, fz = mv ? Math.max(0, Math.cos(a)) * 2.2 : 0;
      const top = [x, y, 9 + bob], foot = [x + fx, y, fz + 0.9];
      limb(p, top, foot, 4.8, 4.6, x > 0 ? [-1, 0, 0] : [1, 0, 0], 2.2, 1.4, hideD, "#24180e");
      p.ell(foot[0] + 0.4, foot[1], foot[2] - 0.3, 1.5, 1.2, 0.7, "#140c06");
    }
    p.push(); p.tr(0, 0, 12.5 + bob); p.ry(mv ? Math.sin(th * 2) * 0.03 + (chg ? 0.1 : 0) : 0);
    p.chain([[-12, 0, 1.5], [-14.5, 0, -0.5], [-15.5, 0, -3]], 0.6, 0.35, hideD);   // tail and tuft
    p.ball(-15.6, 0, -3.4, 0.9, "#140c06");
    p.ell(0, 0, 0, 12.5, 7.0, 7.0, hide, { mat: { name: "fibre", a: 0.3 } });
    p.band(0, 0, 0, 12.6, 7.1, 7.1, 0, -5.5, 2.5, col);                             // saddle cloth
    p.band(0, 0, 0, 12.65, 7.15, 7.15, 0, -5.8, -5.3, "#e8d8a8", { ol: false });  // trim
    p.band(0, 0, 0, 12.65, 7.15, 7.15, 0, 2.3, 2.8, "#e8d8a8", { ol: false });
    for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const x = -5 + i * 1.5; p.cap(x, sd * 6.6, -2.0, x, sd * 6.4, -4.2, 0.35, "#e8d8a8", { flat: true, ol: false, dp: [x, sd * 9, -3] }); }
    for (let i = 0; i < 11; i++) {                                                   // the mane along the spine
      const x = -9 + i * 1.9, z = 6.4 + Math.sin(i / 10 * Math.PI) * 1.4;
      p.cap(x, 0, z - 0.8, x - 2.4, (i % 2 ? 1 : -1) * 0.8, z + 2.6 + (chg ? 1 : 0), 1.0, "#1a120a", { r1: 0.15, ol: false });
    }
    for (const [x, sd] of [[-6, 1], [-2.5, -1], [1, 1], [4.5, -1]]) p.cap(x, sd * 1.2, 6.6, x - (chg ? 2 : 4), sd * 3.0, chg ? 12.5 : 11.0, 0.55, "#d6c8a2", { r1: 0.08 });   // thorn quills
    const toss = q.fire >= 0 ? Math.sin(Math.min(1, q.fire * 2.5) * Math.PI) : 0;
    p.push(); p.tr(11 + toss * 1.5, 0, -1.5); p.ry(chg ? 0.35 : mv ? 0.12 : 0.05 - toss * 0.6);
    p.ell(0, 0, 0, 5.2, 4.5, 4.6, "#4c3a2c");                                        // head
    p.cap(3, 0, -0.8, 7.5, 0, -1.8, 2.7, "#56402e", { r1: 2.0 });
    p.ell(7.9, 0, -1.8, 0.7, 1.8, 1.5, "#6e4e44", { dp: [10, 0, -2] });
    p.mark("muzzle", 8, 0, -1);
    for (const sd of [-1, 1]) {
      p.chain([[5.8, sd * 2.2, -2.8], [7.6, sd * 3.3, -1.6], [7.6, sd * 3.6, 0.6]], 0.75, 0.3, "#ece2c8", { dp: [9, sd * 4, -1] });   // tusks
      p.poly([[0.4, sd * 2.6, 3.0], [-2.2, sd * 3.6, 3.4], [-1.0, sd * 4.4, 5.6]], hideD, { back: "#7a5040" });   // ears
      p.ell(3.4, sd * 2.3, 1.0, 0.4, 0.35, 0.4, "#0c0806", { flat: "#0c0806", ol: false, dp: [6, 0, 1] });
    }
    p.pop();
    p.pop();
    if (chg && mv) p.puffs(-10, 0, 1, q.ph * 2, 2, { rise: 4, size: 2.2, drift: -8, rate: 0.5 });   // dust thrown up behind
  }
  OB.unit("boar", { draw: boar, sc: 1.12, top: 22, hit: 12, stride: 22, variant: (e) => e.fl & (1 << 18) ? "c" : "",
    poses: { idle: { n: 4, dur: 2.2, loop: true }, walk: { n: 8, loop: true }, attack: { n: 4, dur: 0.5 }, death: { n: 5, dur: 0.9 } } });

  // ------------------------------------------------------------------ Glimmerwing: air siege (glimmer)
  // a great siege moth on broad slow-beating wings banded with the owner's colour and set with glowing eye-spots, a
  // furred body, feathered antennae and a sac of witchfire glowing green in its forelegs (the shot leaves from it:
  // at f 0 the sac flares and empties, then refills).
  function glimmerwing(p, s) {
    const q = pose(s), col = s.col, flap = q.fly || q.mv ? Math.sin(s.f * TAU) : Math.sin(q.t * 6.5);
    if (q.dead >= 0) { p.tr(0, 0, -40 * q.dead * q.dead); p.rx(q.dead * 1.4); }
    p.push(); p.ry(0.05);
    for (const sd of [-1, 1]) {
      for (const [len, wid, x0, sweep, fore] of [[30, 16, 1.5, 0.35, true], [20, 13, -4, -0.25, false]]) {
        p.push(); p.tr(x0, sd * 2.4, 1.2); p.rz(sd * sweep); p.rx(sd * (0.15 + flap * (fore ? 0.55 : 0.45)));
        const pts = [];
        for (let i = 0; i <= 12; i++) {
          const a = i / 12 * Math.PI, y = Math.sin(a) * len, x = Math.cos(a) * wid * 0.55 + (fore ? 2 : -1) * Math.sin(a) * Math.sin(a) - Math.sin(a * 2) * 1.5;
          pts.push([x, sd * y, 0]);
        }
        p.poly(pts, "#9a8466", {
          back: "#6a5a48", dp: [0, sd * len * 0.4, 0], frame: [[0, 0, 0], [1, 0, 0], [0, sd, 0]], w: wid * 2, h: len,
          decor: (ctx, pass, facing) => {
            if (pass === 0) {
              const g = ctx.createLinearGradient(0, 0, 0, len); g.addColorStop(0, "#6a5a48"); g.addColorStop(0.55, "#a68e6e"); g.addColorStop(1, "#5a4a3a");
              ctx.fillStyle = g; ctx.fillRect(-wid, 0, wid * 2, len);
              ctx.strokeStyle = "rgba(40,30,20,.45)"; ctx.lineWidth = 0.4;
              for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, 1); ctx.quadraticCurveTo(i * wid * 0.15, len * 0.5, i * wid * 0.22, len); ctx.stroke(); }
              ctx.fillStyle = css(rgb(col), 0.9); ctx.fillRect(-wid, len * (fore ? 0.55 : 0.42) - 2, wid * 2, 3.6);
              ctx.fillStyle = "rgba(255,255,255,.15)"; ctx.fillRect(-wid, len * (fore ? 0.55 : 0.42) - 2, wid * 2, 0.7);
            }
            if (fore && facing) {
              const p0 = pass === 0;
              ctx.fillStyle = p0 ? "#3a2e22" : `rgba(190,255,230,${0.7 + 0.25 * Math.sin(q.t * 3)})`;
              ctx.beginPath(); ctx.arc(0, len * 0.78, p0 ? 3 : 1.6, 0, TAU); ctx.fill();
            }
          },
        });
        p.pop();
      }
    }
    p.ell(-7, 0, 0.3, 10, 4.2, 4.0, "#6e5e48", { mat: { name: "fibre", a: 0.3 } });  // abdomen with rings and dye
    for (const x of [-13, -10, -7, -4]) p.band(-7, 0, 0.3, 10.05, 4.25, 4.05, 0, x + 7 - 0.4, x + 7 + 0.4, "#4a3e30", { ol: false });
    p.cap(-15, 0, 3.6, -2, 0, 4.4, 0.8, col, { flat: true, ol: false, dp: [-7, 0, 8] });
    p.ball(3.5, 0, 1.2, 4.8, "#8a7a5e", { mat: { name: "fibre", a: 0.4 } });        // shaggy thorax
    p.ell(8.2, 0, 1.6, 2.8, 3.0, 2.7, "#7a6a50");
    for (const sd of [-1, 1]) {
      p.ell(9.6, sd * 1.8, 2.4, 1.1, 1.1, 1.1, "#141008", { spec: true });
      p.chain([[9.6, sd * 1, 3.8], [12, sd * 3.5, 7], [14, sd * 7, 8.2]], 0.45, 0.2, "#5a4a36");
    }
    const full = q.fire >= 0 ? Math.min(1, Math.max(0.25, q.fire * 1.3)) : 1, pulse = (0.85 + 0.15 * Math.sin(q.t * 4)) * full;
    for (const sd of [-1, 1]) p.seg(8, sd * 2.4, -1, 12.4, sd * 2.2, -4.5, "#3a2e20", 0.7);
    p.ball(13, 0, -5.2, 3.6 * pulse, "#9cf0b4", { spec: true, ol: "rgba(40,80,40,.7)" });
    p.glow(13, 0, -5.2, 12 * pulse, "#a0ffc0", 0.5, { db: 5 });
    p.mark("muzzle", 13, 0, -5.2);
    if (q.fire >= 0 && q.fire < 0.3) p.glow(13, 0, -5.2, 22, "#e0ffd0", 0.8 * (1 - q.fire / 0.3), { db: 90 });
    p.pop();
  }
  OB.unit("glimmerwing", { draw: glimmerwing, sc: 1.05, top: 10, hit: 0, alt: 54, w: 50,
    poses: { fly: { n: 6, dur: 0.97, loop: true }, idle: { n: 6, dur: 0.97, loop: true }, attack: { n: 4, dur: 0.8 }, death: { n: 6, dur: 1.1 } } });
})();
