// Brass & Aether, oblique view: Brass Concord units. One OB.unit(kind, def) per kind; see oblique/README.md for the
// fields, the poses each kind needs and the checklist. Local frame: x forward, y to the unit's right, z up, real
// game px; the origin is the ground point under the unit. draw(p, s) is called once per baked frame (16 facings x
// every pose frame x variant), so it may be as detailed as it likes; keep frame and variant counts modest (bake time).
//
// What the sim tells the art (and where each kind reads it): the attack pose starts at the shot (f 0 = the shot
// leaves); state flags arrive as variants (view.js bakes one sprite set per variant string): Tonic (fl & 32), an
// engineer's load and work (fl & 4 / 8 / 64), a surgeon at work (fl & 64), the marksman's Snipe being aimed
// (fl & 256) and Camouflage (cloaked, fl & 1 << 16), the walker's guns turned toward their mark (e.turret) and
// which gun fires, the gyro's Sky Rockets (the weapon of its last shot), a dirigible's cargo and Boost, the
// dreadnought's flak turret and its Self-Destruct fuse, an aerostat's mites. Variants that follow a change over time
// (a vial drunk, a hatch opened, mites let go) keep a timestamp on the client's entity object, which persists
// between snapshots.
"use strict";
(() => {
  const { TAU, ik, lerp3, PAL, sh, mix, hex, pose, norm } = OB;
  const sst = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const GUN = "#3a3c42", GUNLT = "#70747c", WOOD = "#5c3c22", BOOT = "#1c1611", SOLE = "#0c0a08", NAVY = "#1f2233", LEATHER = "#5a3a22", WHITE = "#ece6d4";
  // a point pushed out from a body's centre c through the surface point q (for depth-sorting things worn on it)
  const out = (c, q, k) => [c[0] + (q[0] - c[0]) * (k || 1.35), c[1] + (q[1] - c[1]) * (k || 1.35), c[2] + (q[2] - c[2]) * (k || 1.35)];
  // the point of an ellipsoid's surface (centre c, semi-axes r) seen from its front (+x) at side offset y and height z
  function onFront(c, r, y, z, k) {
    const u = (y - c[1]) / r[1], v = (z - c[2]) / r[2], w = Math.sqrt(Math.max(0, 1 - u * u - v * v));
    return [c[0] + r[0] * w * (k || 1), y, z];
  }
  function onBack(c, r, y, z, k) { const q = onFront(c, r, y, z, k); q[0] = 2 * c[0] - q[0]; return q; }
  // the upper half of an ellipsoid standing on the local plane z (caps, helmets, hats): unlike p.dome it stays right
  // when the wearer is tipped over (a death), being clipped to the hull of the half-ellipsoid as projected
  function dome(p, x, y, z, r, h, col, o) {
    const pts = [], c = p.sp(x, y, z + h * 0.4);
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; for (const k of [0, 0.45, 0.8, 0.97]) { const rr = r * Math.sqrt(1 - k * k); pts.push(p.sp(x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + h * k)); } }
    const H = OB.hull(pts).map((q) => [c[0] + (q[0] - c[0]) * 1.04, c[1] + (q[1] - c[1]) * 1.04]);
    p.ell(x, y, z, r, r, h, col, Object.assign({}, o, { clipPath: p.shadow ? null : (ctx) => { ctx.beginPath(); H.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); ctx.clip(); } }));
  }
  // an upright cylinder (p.vcyl) while the model stands, a capsule with a lid once it is tipped over (p.vcyl draws
  // only upright walls)
  function cyl(p, up, x, y, z0, z1, r, col, o) {
    o = o || {};
    if (up) { p.vcyl(x, y, z0, z1, r, col, o); return; }
    p.cap(x, y, z0, x, y, z1, r, col, { r1: o.r1 == null ? r : o.r1, butt: true, spec: o.spec });
    if (o.top !== false) p.ell(x, y, z1, o.r1 == null ? r : o.r1, o.r1 == null ? r : o.r1, 0.05, o.top || col, { dp: [x, y, z1 + 0.1] });
  }

  // ---------------------------------------------------------------- infantry kit
  // The infantry's gait: a jog at double time (OB.runFoot). They cover two and a half to three of their own heights
  // a second, far too fast for a walk whose feet stay planted, so they run with long strides and a moment of flight:
  // A, the foot's reach either side of the hip (about half the leg), and duty, the share of the cycle a foot is down,
  // set so the legs go round about 1.3 to 1.5 times a second at the unit's speed (stride = 2 A / duty x sc).
  const RUN = { rifleman: { A: 6.4, duty: 0.28 }, engineer: { A: 6.0, duty: 0.26 }, flamer: { A: 6.2, duty: 0.29 }, rocketeer: { A: 6.3, duty: 0.31 },
    surgeon: { A: 6.3, duty: 0.28 }, sniper: { A: 6.4, duty: 0.31 } };
  const runStride = (k, sc) => OB.runStride(RUN[k].A, RUN[k].duty, sc);

  // A walk cycle's foot (u 0..1 through the cycle): during the stance (u < 0.5) it moves back over the ground at a
  // steady rate, so a unit's `stride` = 4 x amplitude x scale keeps it from sliding; in the swing it lifts and
  // reaches forward again.
  function stepFoot(u, A, lift) {
    u = ((u % 1) + 1) % 1;
    if (u < 0.5) return [A * (1 - 4 * u), 0];
    const k = (u - 0.5) * 2;
    return [-A + 2 * A * sst(k), Math.sin(k * Math.PI) * lift];
  }
  // both legs: trousers, gaiters and boots; returns the hip height. o: { A (stride amplitude), w (half the hip
  // width), hip, l1, l2 (thigh, shin), trous, gaiter, boot, lift, stance ("aim": feet staggered, "brace": wide and low,
  // "kneel": the right knee down), run: { duty } (a jog at double time: long strides with a moment of flight, the
  // hips a little lower and bobbing, OB.runFoot; the unit's stride is then OB.runStride(A, duty, sc)) }
  function legs(p, q, o) {
    const mv = q.mv, ph = q.ph, st = mv ? null : o.stance, run = mv && o.run;
    const hip = o.hip + (run ? -0.6 + 0.6 * OB.runBob(ph, run.duty) : mv ? -0.6 * Math.cos(ph * 2 * TAU) - 0.25 : Math.sin(q.t * 2.2) * 0.08) - (st === "brace" ? 1.0 : st === "kneel" ? 5.2 : 0);
    for (const sd of [-1, 1]) {
      let fx = sd * 0.15, fz = 0, fy = sd * (o.w + 0.25), pole = [1, sd * 0.12, 0.15];
      if (run) { [fx, fz] = OB.runFoot(ph + (sd > 0 ? 0.5 : 0), o.A, o.lift || 4.6, run.duty); fx -= o.A * 0.15; }   // (a runner lands nearer under himself than he pushes off)
      else if (mv) [fx, fz] = stepFoot(ph + (sd > 0 ? 0.5 : 0), o.A, o.lift || 2.2);
      else if (st === "aim") { fx = sd < 0 ? 2.6 : -1.9; fy = sd * (o.w + 0.9); }
      else if (st === "brace") { fx = sd < 0 ? 3.2 : -2.6; fy = sd * (o.w + 1.4); }
      else if (st === "kneel") { if (sd > 0) { fx = -5.4; fz = 0; pole = [0, 0, -1]; } else { fx = 3.6; fy = -o.w - 0.6; } }
      const H = [0, sd * o.w, hip];
      let F = [fx, fy, fz + 1.3], K;
      if (st === "kneel" && sd > 0) { K = [0.8, fy, 1.4]; F = [K[0] - 6.0, fy, 1.0]; }
      else K = ik(H, F, o.l1, o.l2, pole);
      p.cap(...H, ...K, 1.8, o.trous, { mat: o.mat });
      p.cap(...K, ...F, 1.5, o.trous, { r1: 1.3 });
      if (o.gaiter) p.cap(...lerp3(K, F, 0.4), ...lerp3(K, F, 0.92), 1.55, o.gaiter, { r1: 1.4 });
      if (st === "kneel" && sd > 0) {                                              // the kneeling leg: boot sole up behind
        p.ell(F[0] - 0.4, F[1], F[2] + 0.2, 1.1, 1.15, 1.9, o.boot || BOOT, { spec: true });
        continue;
      }
      // the boot, toe down while the foot swings, with its sole and a glint of polish
      p.push(); p.tr(F[0], F[1], F[2] - 0.6); if (mv && fz > 0.2) p.ry(0.25);
      p.ell(0.9, 0, 0, 2.35, 1.25, 1.05, o.boot || BOOT, { spec: true });
      p.ell(0.7, 0, -0.8, 2.55, 1.32, 0.32, SOLE, { ol: false });
      p.pop();
    }
    return hip;
  }
  // an arm from the shoulder S to the hand Hd: the sleeve bending at the elbow toward `pole`, a cuff, the hand
  function arm(p, S, Hd, pole, col, o) {
    o = o || {};
    const E = ik(S, Hd, o.l1 || 4.7, o.l2 || 4.5, pole);
    p.cap(...S, ...E, o.r || 1.38, col);
    p.cap(...E, ...Hd, (o.r || 1.38) * 0.88, o.fore || col, { r1: (o.r || 1.38) * 0.78 });
    if (o.cuff) p.cap(...lerp3(E, Hd, 0.68), ...lerp3(E, Hd, 0.88), (o.r || 1.38) * 0.92, o.cuff, { ol: false });
    p.ball(...Hd, o.hand || 0.95, o.glove || PAL.skin, { ol: o.glove ? undefined : false });
    return E;
  }
  // a head (centre c): neck, ears, eyes, nose, a moustache; o.mask leaves the face to the caller
  function head(p, c, o) {
    o = o || {};
    const [x, y, z] = c, r = o.r || 2.45, skin = o.skin || PAL.skin;
    p.cap(x - 0.3, y, z - 2.7, x - 0.15, y, z - 1.2, 1.1, skin, { ol: false });
    p.ball(x, y, z, r, skin);
    for (const sd of [-1, 1]) { const q = [x - 0.25, y + sd * r * 0.96, z]; p.ell(...q, 0.5, 0.32, 0.72, sh(skin, -0.12), { ol: false, dp: out(c, q) }); }
    if (o.mask) return;
    for (const sd of [-1, 1]) {
      const q = [x + r * 0.84, y + sd * 0.82, z + 0.3], ec = o.eye || "#1e140e";
      p.ell(...q, 0.26, 0.34, 0.4, ec, { flat: ec, ol: false, emit: !!o.eyeGlow, dp: out(c, q, 1.5) });
      p.cap(q[0] + 0.1, q[1] - 0.45, q[2] + 0.62, q[0] + 0.1, q[1] + 0.45, q[2] + 0.62, 0.17, o.brow || "#3a2412", { flat: true, ol: false, dp: out(c, q, 1.55) });
    }
    const nq = [x + r * 0.98, y, z - 0.3];
    p.ell(...nq, 0.5, 0.42, 0.6, sh(skin, -0.05), { ol: false, dp: out(c, nq, 1.4) });
    if (o.tache) p.cap(x + r * 0.9, y - 1.05, z - 0.85, x + r * 0.9, y + 1.05, z - 0.85, 0.42, o.tache, { flat: true, ol: false, dp: out(c, [x + r, y, z - 0.8], 1.5) });
    if (o.burns) for (const sd of [-1, 1]) { const q = [x + 0.6, y + sd * r * 0.9, z - 0.5]; p.ell(...q, 0.9, 0.3, 1.1, o.burns, { flat: true, ol: false, dp: out(c, q, 1.4) }); }
  }
  // a falling body (death, f 0..1): a stagger, then down on its back (dir -1) or its front (+1), or onto a side (sd)
  function fallOver(p, f, how) {
    const k = sst((f - 0.12) / 0.6), st = Math.sin(Math.min(1, f / 0.15) * Math.PI) * 0.12;
    if (how === "back") { p.tr(-1.2 * k, 0, 2.8 * k); p.ry(-k * 1.47 - st); }
    else if (how === "front") { p.tr(1.5 * k, 0, 2.5 * k); p.ry(k * 1.45 + st); }
    else { p.tr(0, 0, 2.6 * k); p.rx(how * (k * 1.42 + st)); }
  }
  // Tonic (Concord research, fl & 32 while it lasts): "s" while the trooper is stimmed, and for the 0.8 s after it
  // starts "q0".."q3": the vial uncorked, raised, drunk and tossed away
  function tonicVar(e) {
    if (!e || !(e.fl & 32)) { if (e) e._tonT = 0; return ""; }
    const t = clock();
    if (!e._tonT) e._tonT = t;
    const k = (t - e._tonT) / 800;
    return k < 1 ? "q" + Math.min(3, Math.floor(k * 4)) : "s";
  }
  function tonicOf(v) { v = String(v || ""); const i = v.indexOf("q"); return { on: v.includes("s") || i >= 0, quaff: i >= 0 ? +v[i + 1] : -1 }; }
  const TONIC = "#c46bff";
  // the stimmed look: the vial on the belt alight, a violet haze round the feet and motes rising off the shoulders.
  // Returns the drinking hand's target (or null) for the quaff frames; head is the head's centre (the vial goes there)
  function tonic(p, tn, belt, hd, sd) {
    if (!tn.on) return null;
    p.glow(0, 0, 1.5, 11, "#a040ff", 0.2, { db: -80 });
    for (let i = 0; i < 3; i++) p.glow(-0.5 + i * 0.6, (i - 1) * 3.2, 11 + i * 2.4, 1.6, "#e2a8ff", 0.55, { db: 60 });
    if (tn.quaff < 0 || tn.quaff === 3) {                                          // the (next) vial at the belt
      p.ell(...belt, 0.6, 0.6, 1.0, TONIC, { emit: true, ol: "#3a1050" }); p.glow(...belt, 3, TONIC, 0.6, { db: 30 });
    }
    if (tn.quaff < 0) return null;
    const at = [[belt[0] + 0.8, belt[1], belt[2] + 1.2], [hd[0] + 3.2, hd[1] + sd * 1.4, hd[2] - 3.4], [hd[0] + 2.4, hd[1] + sd * 0.4, hd[2] + 0.4], [hd[0] + 4.5, hd[1] + sd * 4.5, hd[2] + 1.5]][tn.quaff];
    if (tn.quaff < 3) {
      p.push(); p.tr(...at); if (tn.quaff === 2) p.ry(-1.1);
      p.ell(0, 0, 0.9, 0.62, 0.62, 1.15, TONIC, { emit: true, ol: "#3a1050" }); p.vcyl(0, 0, 1.9, 2.5, 0.42, PAL.brass, { top: PAL.brassLt });
      p.pop(); p.glow(...at, 3.5, TONIC, 0.65, { db: 40 });
    } else for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; p.glow(hd[0] + 1 + Math.cos(a) * 3, hd[1] + Math.sin(a) * 3, hd[2] + Math.sin(a * 2), 2, "#e0a0ff", 0.7, { db: 60 }); }
    return at;
  }

  // ------------------------------------------------------------------ Rifleman: core ranged infantry (rifle)
  // A redcoat in the owner's colour: navy facings and cuffs, white crossbelts, brass buttons and epaulettes, a
  // knapsack with a blanket roll, a bell-topped shako with a brass plate and a pompom. idle: ordered arms, the rifle
  // grounded; walk: at port arms; attack (f 0 the shot): shouldered, a kick and a flash, the powder smoke hanging,
  // the lock primed again (f 0.5) and back to the aim, held between shots; Tonic: the vial drunk, then the violet
  // glow; death: shot down onto his back.
  function rifleman(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, aim = q.aim, tn = tonicOf(s.v), dead = q.dead;
    if (dead >= 0) fallOver(p, dead, "back");
    const hip = legs(p, q, { A: RUN.rifleman.A, run: RUN.rifleman, w: 1.95, hip: 12, l1: 6.4, l2: 6.4, trous: PAL.cloth, gaiter: "#16130f", stance: aim ? "aim" : null });
    p.push(); p.tr(0, 0, hip); p.ry(mv ? 0.22 : aim ? 0.08 : 0.02);
    if (aim) p.rz(-0.2);
    const TC = [0, 0, 5.4], TR = [3.15, 3.95, 5.3];
    // coat: skirts and tails, the body, navy plastron with two rows of buttons, collar, belt and crossbelts
    for (const sd of [-1, 1]) p.ell(-1.7, sd * 1.5, 0.2, 2.0, 1.9, 2.6, sh(col, -0.22), { dp: [-4, sd * 2, 0] });
    p.ell(-0.2, 0, 1.0, 3.35, 3.85, 3.0, sh(col, -0.12));
    p.ell(...TC, ...TR, col, { mat: { name: "grain", a: 0.22 } });
    const pl = [[-1.35, 9.1], [1.35, 9.1], [1.15, 3.6], [-1.15, 3.6]].map(([y, z]) => onFront(TC, TR, y, z, 1.02));
    p.poly(pl, NAVY, { dp: out(TC, onFront(TC, TR, 0, 6.5), 1.3) });
    for (const sd of [-1, 1]) for (const z of [4.4, 5.9, 7.4, 8.7]) { const b = onFront(TC, TR, sd * 0.75, z, 1.06); p.ell(...b, 0.28, 0.3, 0.3, PAL.brassLt, { flat: PAL.brassLt, ol: false, dp: out(TC, b, 1.45) }); }
    p.band(...TC, TR[0] + 0.05, TR[1] + 0.05, TR[2] + 0.05, 2, 4.85, 5.3, NAVY, { ol: false });     // collar
    p.band(...TC, TR[0] + 0.08, TR[1] + 0.08, TR[2] + 0.08, 2, -4.15, -3.0, "#efe9d8");            // white waist belt
    { const b = onFront(TC, TR, 0, 1.75, 1.07); p.box(...b, 0.3, 0.8, 0.6, PAL.brass, { spec: true, ol: false, dp: out(TC, b, 1.5) }); }
    for (const sd of [-1, 1]) {
      p.cap(2.55, -sd * 3.0, 9.0, 3.1, sd * 3.0, 2.6, 0.55, "#efe9d8", { flat: true, dp: [6, 0, 6], lw: 0.5 });
      p.cap(-2.55, -sd * 3.0, 9.0, -3.05, sd * 3.0, 2.6, 0.55, "#efe9d8", { flat: true, dp: [-6, 0, 6], lw: 0.5 });
    }
    { const b = onFront(TC, TR, 0, 5.9, 1.12); p.ell(...b, 0.25, 0.7, 0.7, PAL.brassLt, { flat: true, ol: false, dp: out(TC, b, 1.7) }); }   // crossbelt plate
    // back: cartridge box, knapsack with the blanket roll in grey, canteen
    p.box(-3.1, 2.1, 1.8, 0.9, 1.7, 1.15, "#18140f", { dp: [-6, 3, 2], bevel: true, decor: { w: (ctx, w, h) => { ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(w / 2, h / 2, 0.55, 0, TAU); ctx.fill(); } } });
    p.box(-4.1, 0, 6.2, 1.3, 2.7, 2.8, "#3a2a1a", { dp: [-8, 0, 6], mat: { name: "planks", a: 0.25 }, bevel: true, decor: { w: (ctx, w, h) => { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(w * 0.28, 0, 0.5, h); ctx.fillRect(w * 0.68, 0, 0.5, h); ctx.fillStyle = PAL.brass; ctx.fillRect(w * 0.27, h * 0.55, 0.7, 0.7); ctx.fillRect(w * 0.67, h * 0.55, 0.7, 0.7); } } });
    p.cap(-4.0, -3.0, 9.5, -4.0, 3.0, 9.5, 1.2, "#8a8676", { dp: [-8, 0, 9.5] });
    for (const y of [-1.9, 1.9]) p.cap(-4.0, y, 9.5, -4.0, y + 0.3, 9.5, 1.3, "#4a3424", { ol: false, dp: [-8.2, y, 9.6] });
    p.ell(-2.2, -3.8, 3.2, 1.0, 0.7, 1.3, "#7a8a8a", { spec: true, dp: [-4, -5, 3] });
    // the rifle: grounded (idle), at port arms (walk) or shouldered (attack: kicks at the shot, then lowered a little
    // while the lock is primed). butt / muz: the ends of the stock and the barrel
    const kick = aim && q.fire >= 0 ? Math.max(0, 1 - q.fire * 4) : 0, prime = aim ? Math.sin(sst((q.fire - 0.25) / 0.5) * Math.PI) : 0;
    let butt, muz;
    if (aim) { butt = [0.9 - kick * 1.4 + prime * 1.2, 3.0 + prime * 0.6, 9.6 + kick * 0.4 - prime * 2.2]; muz = [16 - kick * 1.4 - prime * 1.0, 1.0 + prime * 0.4, 10.9 + kick * 1.8 - prime * 2.6]; }
    else if (mv) { butt = [2.1, 3.0, 0.6]; muz = [5.4, -3.4, 15.4]; }
    else { butt = [1.4, 4.9, -11.0]; muz = [1.9, 4.6, 5.0]; }
    const dirv = norm([muz[0] - butt[0], muz[1] - butt[1], muz[2] - butt[2]]), at = (k) => lerp3(butt, muz, k);
    let rH = aim ? (prime > 0.3 ? at(0.38) : at(0.2)) : at(mv ? 0.3 : 0.64), lH = aim ? at(0.58) : mv ? at(0.68) : [0.8, -4.3, -1.3];
    const sa = [0.2, -3.95, 9.5], sb = [0.2, 3.95, 9.5], hd = aim ? [1.1, 0.9, 12.3] : [0.45, 0, 12.6];
    const drink = tonic(p, tn, onFront(TC, TR, -2.4, 1.5, 1.1), [hd[0], hd[1], hd[2] + hip], -1);
    if (drink) lH = [drink[0], drink[1], drink[2] - hip];
    arm(p, sb, rH, [-1, 0.8, -0.4], col, { cuff: NAVY });
    p.cap(...butt, ...at(0.38), 1.0, WOOD, { mat: { name: "grain", a: 0.5 } });     // stock
    p.cap(...at(0.3), ...at(0.98), 0.5, GUN, { spec: true });                         // barrel with brass bands
    for (const k of [0.55, 0.75, 0.93]) p.cap(...at(k - 0.012), ...at(k + 0.012), 0.62, PAL.brass, { ol: false });
    p.cap(...at(0.36), ...at(0.86), 0.62, WOOD, { mat: { name: "grain", a: 0.4 }, r1: 0.55 });   // fore-stock
    p.cap(...muz, ...lerp3(butt, muz, 1.22), 0.3, "#d0d4dc", { r1: 0.06 });          // bayonet
    p.ball(...at(0.4), 0.62, PAL.brass, { ol: false, spec: true });                    // the lock
    arm(p, sa, lH, [-1, -0.8, -0.4], col, { cuff: NAVY });
    if (aim) {
      p.mark("muzzle", ...muz);
      if (q.fire >= 0 && q.fire < 0.3) { p.flash(...muz, ...dirv, 2.6, 1 - q.fire / 0.3); p.flash(...at(0.4), 0, 0, 1, 1.0, 1 - q.fire / 0.3); }   // the shot, and the pan's flash at the lock
      if (q.fire >= 0) for (let i = 0; i < 4; i++) {                              // powder smoke drifting off the muzzle
        const k = q.fire, r = 1.3 + k * 3.4 + i * 0.5, c = lerp3(muz, lerp3(butt, muz, 1.5 + i * 0.12), 0.5 + k * 0.5);
        p.at(c[0], c[1] - i * 0.4, c[2] + k * 3 + i * 0.6, (ctx) => { ctx.fillStyle = `rgba(232,228,218,${0.5 * (1 - k) * (1 - i * 0.15)})`; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }, { db: 60 });
      }
    }
    for (const q2 of [sa, sb]) {                                                     // brass epaulettes with fringe
      p.ell(q2[0], q2[1], q2[2] + 0.45, 1.4, 1.6, 0.8, PAL.brassLt, { spec: true, lw: 0.4 });
      p.band(q2[0], q2[1], q2[2] + 0.2, 1.5, 1.7, 0.9, 2, -0.9, -0.2, PAL.brass, { ol: false });
    }
    // head (bent to the sights when aiming) and the shako: a band in the owner's colour, brass plate, white cords
    p.push(); if (aim) { p.tr(0.65, 0.9, -0.3); p.ry(0.12); }
    if (drink && tn.quaff === 2) { p.tr(-0.3, 0, 0.1); p.ry(-0.35); }
    const H = [0.45, 0, 12.6];
    head(p, H, { tache: "#4a2c18", burns: "#4a2c18", eye: tn.on ? TONIC : null, eyeGlow: tn.on });
    const up = dead < 0;
    cyl(p, up, 0.15, 0, 13.4, 18.1, 2.45, "#1c1e2c", { r1: 2.85, top: "#2b2f46", spec: true });
    cyl(p, up, 0.15, 0, 17.1, 18.1, 2.77, col, { r1: 2.86, top: false, ol: false });
    { const b = [2.75, 0, 15.5]; p.ell(...b, 0.35, 1.15, 1.35, "#d9b35a", { dp: out([0.15, 0, 15.5], b, 1.5), spec: true }); }
    p.poly([[2.25, -1.95, 13.65], [3.75, -1.45, 13.25], [3.75, 1.45, 13.25], [2.25, 1.95, 13.65]], "#101118", { dp: [6, 0, 13] });
    p.seg(2.6, -2.0, 14.6, 1.0, 2.6, 15.9, "#efe9d8", 0.3, { dp: [5, 0, 15] });
    p.cap(2.0, -2.45, 13.3, 2.3, -1.5, 11.3, 0.18, PAL.brass, { flat: true, ol: false });
    p.ball(1.4, 0, 18.95, 0.95, col, { spec: true });
    p.pop();
    p.pop();
  }
  OB.unit("rifleman", { draw: rifleman, box: { up: 23, w: 11 }, sc: 1.3, top: 20, hit: 9, stride: runStride("rifleman", 1.3), variant: tonicVar,
    poses: { idle: { n: 4, dur: 2.8, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.9 }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Engineer: worker (wrench; mines, builds, repairs)
  // Coveralls in the owner's colour over a brown shirt with rolled sleeves, a leather tool belt with pouches and a
  // hammer, a leather cap with brass goggles, a big brass-jawed wrench. Variants: "c" a sack of coal on his back (fl & 4),
  // "a" a glowing aether canister (fl & 8), "w" at work (fl & 64: mining, building or repairing): bent over, the
  // wrench hammered down on the work in front of him with sparks (the idle loop's frames). attack: a blow with the
  // wrench (f 0 the blow lands, sparks), wound back over the shoulder for the next; death: crumples onto his side.
  // c: carrying coal, a: aether (both overlays over the plain body: `over`), w: at work (only shown standing: walking,
  // the plain sprite is the same picture, so it is not baked again)
  function engVar(e) { const fl = e && e.fl || 0; return fl & 4 ? "c" : fl & 8 ? "a" : fl & 64 && !(fl & 1) ? "w" : ""; }
  function engineer(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, v = s.v || "", dead = q.dead, work = v === "w" && !mv && !q.aim && dead < 0;
    if (dead >= 0) fallOver(p, dead, 1);
    const cov = hex(mix(col, "#6b4a2b", 0.25)), covDk = sh(cov, -0.25);
    // the work loop: raise (u 0..0.6), strike (0.6..0.75), rebound; two blows per idle loop
    const wu = work ? (q.t / 1.8 * 2) % 1 : 0, raise = work ? (wu < 0.6 ? sst(wu / 0.6) : 1 - sst((wu - 0.6) / 0.15)) : 0, struck = work && wu >= 0.66 && wu < 0.9;
    const hip = legs(p, q, { A: RUN.engineer.A, run: RUN.engineer, w: 1.9, hip: 11.4, l1: 6.0, l2: 6.0, trous: cov, boot: "#2a1c10", stance: work || q.aim ? "brace" : null, lift: 2.4 });
    p.push(); p.tr(0, 0, hip); p.ry(work ? 0.42 : mv ? 0.24 : q.aim ? 0.2 : 0.04);
    const TC = [0, 0, 5.0], TR = [3.0, 3.7, 4.9];
    p.ell(0, 0, 0.6, 3.2, 3.7, 2.6, cov);
    p.ell(...TC, ...TR, "#7a5636", { mat: { name: "grain", a: 0.2 } });             // shirt
    // the bib of the coveralls and its straps, in the owner's colour
    const bib = [[-1.9, 7.6], [1.9, 7.6], [2.3, 1.6], [-2.3, 1.6]].map(([y, z]) => onFront(TC, TR, y, z, 1.03));
    p.poly(bib, cov, { dp: out(TC, onFront(TC, TR, 0, 5), 1.3), mat: { name: "grain", a: 0.3 } });
    { const b = onFront(TC, TR, 0, 5.5, 1.08); p.box(...b, 0.2, 0.9, 0.8, covDk, { ol: false, dp: out(TC, b, 1.5) }); }   // bib pocket
    for (const sd of [-1, 1]) {
      p.cap(...onFront(TC, TR, sd * 1.7, 7.5, 1.05), -1.6, sd * 2.2, 9.4, 0.5, col, { flat: true, dp: [4, sd * 2, 8] });
      const b = onFront(TC, TR, sd * 1.75, 7.4, 1.1); p.ball(...b, 0.35, PAL.brassLt, { ol: false, dp: out(TC, b, 1.5) });
    }
    // tool belt: pouches, a hammer, a coil of wire
    p.band(...TC, TR[0] + 0.15, TR[1] + 0.15, TR[2] + 0.1, 2, -4.4, -3.2, LEATHER);
    for (const sd of [-1, 1]) { const b = [0.8, sd * 3.6, 1.4]; p.box(...b, 1.0, 0.55, 1.0, "#6a4628", { dp: out([0, 0, 1.4], b, 1.4), bevel: true }); }
    p.cap(-1.6, 3.4, 0.6, -1.0, 3.9, 3.4, 0.35, WOOD, { dp: [-1, 6, 2] }); p.box(-1.0, 3.9, 3.7, 0.9, 0.45, 0.4, GUN, { dp: [-1, 6, 3.7], spec: true });
    p.ell(-2.6, -2.6, 1.6, 0.9, 0.5, 0.9, "#b87333", { spec: true, dp: [-3, -5, 1.6] });
    // the load on his back: a sack of coal over the shoulders (lumps showing at its mouth, above his head)
    // (a load is an overlay part, baked apart and laid over the plain body: see `over` below)
    if (v === "c") {
      p.part = "back";
      p.ell(-4.2, 0.4, 8.6, 2.5, 3.4, 3.9, "#6a5a40", { mat: { name: "fibre", a: 0.7 }, dp: [-8, 0, 8] });
      p.band(-4.2, 0.4, 8.6, 2.55, 3.45, 3.95, 2, 2.4, 2.9, "#3a2a18", { ol: false });
      for (let i = 0; i < 6; i++) p.ell(-4.3 + (i % 2) * 0.7, -1.6 + i * 0.7, 12.0 + (i % 3) * 0.5, 0.95, 0.9, 0.75, i % 2 ? "#141316" : "#24222a", { spec: true, dp: [-7, 0, 13] });
      p.part = "front";
      for (const sd of [-1, 1]) p.cap(-1.5, sd * 2.4, 9.0, 1.6, sd * 2.6, 2.8, 0.4, "#4a3420", { flat: true, dp: [4, sd * 3, 6] });
      p.part = null;
    } else if (v === "a") {
      p.part = "back";
      p.box(-4.0, 0, 5.8, 0.6, 2.5, 3.6, PAL.brassDk, { dp: [-8, 0, 5], bevel: true });
      cyl(p, dead < 0, -5.0, 0, 3.0, 9.4, 1.8, "#8fe8e0", { emit: true, top: "#c8fff8", a: 0.9 });
      for (const z of [3.0, 9.4]) cyl(p, dead < 0, -5.0, 0, z - 0.5, z + 0.6, 2.05, PAL.brass, { spec: true, top: PAL.brassLt });
      p.glow(-5.0, 0, 6.2, 7, "#8ff0e8", 0.5, { db: 20 });
      p.part = null;
    }
    if (v !== "c" && v !== "a") {                                             // a small toolbox
      p.box(-3.7, 0, 5.6, 1.1, 2.4, 2.0, "#7a2a1a", { dp: [-7, 0, 5], bevel: true, decor: { w: (ctx, w, h) => { ctx.fillStyle = PAL.brass; ctx.fillRect(0, h * 0.35, w, 0.5); ctx.fillRect(w / 2 - 0.6, h * 0.25, 1.2, 1.2); } } });
    }
    // the wrench: idle at the side, swung in a fight (f 0 the blow lands; wound up behind the shoulder by f 1),
    // hammered on the work in front of him, or carried
    let hand, ang;
    if (q.aim) {
      // f 0 the blow has landed (the head down in front of him), then wound up over the shoulder for the next
      const k = sst((q.fire - 0.12) / 0.7); ang = 0.75 - k * 3.0;
      hand = [4.8 - k * 4.6, 2.6, 6.2 + k * 5.4];
    }
    else if (work) { ang = 2.0 - raise * 2.8; hand = [3.8 - raise * 1.8, 2.4, 5.6 + raise * 4.4]; }
    else if (mv) { ang = -2.05 + Math.sin(q.ph * TAU * 2) * 0.06; hand = [1.9, 3.3, 8.3]; }   // carried on the shoulder
    else { ang = -2.2; hand = [1.6, 3.4, 7.8]; }
    // the wrench lies along the direction (cos(ang), 0, -sin(ang)) from the hand: ang 0 forward, pi/2 straight down
    const wd = [Math.cos(ang), 0, -Math.sin(ang)], wTip = [hand[0] + wd[0] * 8.6, hand[1], hand[2] + wd[2] * 8.6];
    const sa = [0.2, -3.7, 8.9], sb = [0.2, 3.7, 8.9];
    arm(p, sb, hand, [-1, 1, -0.3], "#7a5636", { fore: PAL.skin, r: 1.3 });
    p.cap(hand[0] - wd[0] * 1.4, hand[1], hand[2] - wd[2] * 1.4, ...wTip, 0.72, "#9ea2aa", { spec: true });
    p.cap(hand[0] - wd[0] * 1.4, hand[1], hand[2] - wd[2] * 1.4, hand[0] + wd[0] * 1.6, hand[1], hand[2] + wd[2] * 1.6, 0.85, LEATHER, { ol: false });   // the leather-wrapped grip
    p.push(); p.tr(...wTip); p.ry(-ang);
    p.box(0.7, 0, 0, 1.1, 0.75, 2.0, PAL.brass, { spec: true, bevel: true, mat: { name: "brass", a: 0.4 } });
    p.box(2.0, 0, 1.25, 1.1, 0.65, 0.55, PAL.brassDk, { spec: true }); p.box(2.0, 0, -1.25, 1.1, 0.65, 0.55, PAL.brassDk, { spec: true });
    p.cap(0.7, -0.8, 0, 0.7, 0.8, 0, 0.45, PAL.brassLt, { ol: false });              // the adjusting screw
    p.pop();
    if (q.aim && q.fire >= 0 && q.fire < 0.3) { const k = 1 - q.fire / 0.3; for (let i = 0; i < 6; i++) { const a = i * 1.05; p.glow(wTip[0] + 1.5 + Math.cos(a) * 2 * (1 - k + 0.4), wTip[1] + Math.sin(a) * 2, wTip[2] + 1 + Math.abs(Math.sin(a)) * 2, 0.9, "#ffd890", k, { db: 80 }); } p.glow(wTip[0] + 1.5, wTip[1], wTip[2], 4, "#ffcf70", 0.6 * k, { db: 80 }); }
    if (struck) {                                                                  // sparks off the work
      const k = 1 - (wu - 0.66) / 0.24, c = [wTip[0] + 1.6, wTip[1], wTip[2]];
      p.glow(...c, 4.5, "#ffd070", 0.75 * k, { db: 80 });
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 1.5 + (1 - k) * 4; p.glow(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + 1 + Math.abs(Math.sin(a * 1.7)) * r, 0.8, "#fff0b0", k, { db: 82 }); }
    }
    if (q.aim) p.mark("muzzle", ...wTip);
    // the other hand: steadies the work, braces, swings
    const lH = work ? [4.4, -1.4, 4.8 - raise * 0.6] : q.aim ? [2.6, -3.0, 5.4] : mv ? [1.2 - Math.sin(q.ph * TAU) * 1.4, -3.9, 3.2] : [0.4, -4.2, 2.8];
    arm(p, sa, lH, [-1, -1, -0.3], "#7a5636", { fore: PAL.skin, r: 1.3 });
    // head: leather cap with ear flaps and brass goggles pushed up on it, a soot-smudged face
    const H = [0.5, 0, 12.0];
    p.push(); if (work) { p.tr(0.6, 0, -0.4); p.ry(0.35); }
    head(p, H, { tache: "#5a3a1e", brow: "#4a3018" });
    dome(p, 0.3, 0, 12.6, 2.75, 2.5, "#5b3d22", { mat: { name: "grain", a: 0.3 } });
    p.band(0.3, 0, 12.6, 2.8, 2.8, 2.55, 2, 0.0, 0.7, "#3e2814", { ol: false });
    p.poly([[2.2, -1.7, 12.9], [3.6, -1.3, 12.55], [3.6, 1.3, 12.55], [2.2, 1.7, 12.9]], "#3e2814", { dp: [6, 0, 12.6] });
    for (const sd of [-1, 1]) {
      const g = [1.9, sd * 1.05, 14.2];
      p.ell(...g, 0.65, 0.78, 0.78, PAL.brass, { spec: true, dp: out([0.3, 0, 13], g, 1.6) });
      p.ell(g[0] + 0.45, g[1], g[2], 0.3, 0.52, 0.52, "#9fd3d0", { spec: true, ol: false, dp: out([0.3, 0, 13], g, 1.8) });
    }
    p.band(0.3, 0, 12.6, 2.82, 2.82, 2.6, 2, 1.25, 1.75, "#2a1c10", { ol: false });   // goggle strap
    p.pop();
    p.pop();
  }
  OB.unit("engineer", { draw: engineer, box: { up: 7, w: 4 }, sc: 1.25, top: 19, hit: 8.5, stride: runStride("engineer", 1.25), variant: engVar, over: { c: "back front", a: "back" }, weapons: { wrench: "muzzle" },
    poses: { idle: { n: 6, dur: 1.8, loop: true }, walk: { n: 12, loop: true }, attack: { n: 5, dur: 0.75 }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Flame Trooper: anti-infantry splash (flame)
  // Made to read apart from the riflemen at a glance: a bulky, pale figure in a sooted asbestos-cloth
  // greatcoat (the owner's colour on his shoulder cape and the tank bands, not the whole coat), two tall copper fuel
  // tanks on his back standing up past his head, a thick hose looped to a long flame lance whose pilot light always
  // burns orange at the nozzle, and a heavy hood round a gas mask whose round glass eyes glow with the fire. attack (cd 0.28 s: the frames run back to back while he sprays): braced, the lance at the
  // hip, a roaring jet out of the nozzle, sweeping a little; the last frame (held between bursts) has only the pilot
  // light. The game's fire particles carry the stream on from the marked nozzle. death: the tanks rupture in a
  // burst of flame and he falls forward.
  function flamer(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, aim = q.aim, tn = tonicOf(s.v), dead = q.dead;
    const coat = "#b8956a", coatDk = "#7a5a38";                                // pale asbestos cloth, sooted at the hem
    const burn = aim && q.fire < 0.7;
    if (dead >= 0) fallOver(p, dead, "front");
    const hip = legs(p, q, { A: RUN.flamer.A, run: RUN.flamer, w: 2.2, hip: 11.6, l1: 6.2, l2: 6.2, trous: "#2a2620", gaiter: "#16130f", stance: aim ? "brace" : null });
    p.push(); p.tr(0, 0, hip); p.ry(mv ? 0.23 : aim ? -0.05 : 0.04);
    if (burn) p.tr(-0.4 + Math.sin(s.f * 41) * 0.15, 0, 0);                         // braced against the jet
    const TC = [0, 0, 5.4], TR = [3.5, 4.3, 5.5];
    // greatcoat: long skirts to the knee, split at the back
    p.ell(-0.3, 0, -0.6, 3.8, 4.4, 4.2, coatDk, { mat: { name: "grain", a: 0.25 } });
    p.ell(...TC, ...TR, coat, { mat: { name: "grain", a: 0.25 } });
    p.band(...TC, TR[0] + 0.06, TR[1] + 0.06, TR[2] + 0.06, 2, -4.6, -3.4, "#2a1c10");
    const ap = [[-1.9, 8.6], [1.9, 8.6], [2.4, -2.2], [-2.4, -2.2]].map(([y, z]) => onFront(TC, TR, y, Math.max(z, 0.3), 1.04));
    ap[2][0] = 3.6; ap[3][0] = 3.6;
    p.poly(ap, "#4b3621", { dp: out(TC, onFront(TC, TR, 0, 4), 1.35), mat: { name: "grain", a: 0.4 } });   // leather apron
    for (const z of [7.6, 4.2]) for (const sd of [-1, 1]) { const b = onFront(TC, TR, sd * 1.6, z, 1.08); p.ball(...b, 0.28, PAL.brass, { ol: false, dp: out(TC, b, 1.5) }); }
    // the twin fuel tanks, banded, with valve wheels and the hose
    // tall enough to stand up past his head: the silhouette that marks him out
    for (const sd of [-1, 1]) {
      p.cap(-5.4, sd * 2.25, 1.4, -5.4, sd * 2.25, 14.6, 2.35, "#d0783e", { spec: true, mat: { name: "copper", a: 0.5 }, dp: [-9, sd * 2.4, 7] });
      for (const z of [3.0, 9.0, 13.4]) p.cap(-5.4, sd * 2.25, z - 0.28, -5.4, sd * 2.25, z + 0.28, 2.5, PAL.brassDk, { ol: false, dp: [-8.9, sd * 2.4, z] });
      p.cap(-5.4, sd * 2.25, 5.6, -5.4, sd * 2.25, 6.8, 2.48, col, { ol: false, dp: [-8.9, sd * 2.4, 6.2] });   // the owner's colour
      p.vcyl(-5.4, sd * 2.25, 15.6, 16.4, 0.55, PAL.brass, { top: PAL.brassLt });
    }
    p.cap(-5.4, -2.25, 15.9, -5.4, 2.25, 15.9, 0.45, PAL.brassDk, { ol: false });   // the manifold
    p.ell(-5.4, 0, 16.6, 1.25, 1.25, 0.3, "#b01810", { dp: [-9, 0, 17], lw: 0.4 });  // the valve wheel
    p.vcyl(-3.0, -2.6, 11.6, 12.4, 0.95, "#e8e2cf", { top: "#e8e2cf", dp: [-6, -3, 12] }); // pressure gauge
    // the lance: at the hip (attack: braced forward and sweeping), low on the march, held across at rest
    const sweep = burn ? Math.sin(s.f * TAU * 1.3) * 0.12 : 0;
    let rear, tip;
    if (aim) { rear = [0.8, 2.6, 4.6]; tip = [15.5, 1.4 + sweep * 14, 6.2]; }
    else if (mv) { rear = [1.0, 3.2, 3.2]; tip = [12.8, 1.0, 1.8]; }
    else { rear = [0.6, 3.4, 3.4]; tip = [12.0, 2.2, 1.0]; }
    const ld = norm([tip[0] - rear[0], tip[1] - rear[1], tip[2] - rear[2]]), L = (k) => lerp3(rear, tip, k);
    p.chain([[-5.4, 2.25, 1.8], [-3.6, 5.0, 0.2], [-0.6, 4.6, 1.2], L(0.04)], 0.62, 0.62, "#2e2a26");   // the armoured hose
    p.cap(...L(0.02), ...L(0.08), 0.85, PAL.brass, { ol: false });
    p.cap(...rear, ...L(0.86), 0.78, "#2b2b30", { spec: true });
    p.cap(...L(0.3), ...L(0.45), 1.0, PAL.brassDk, { ol: false });                  // the grip and trigger guard
    p.cap(...L(0.86), ...tip, 1.0, PAL.brass, { r1: 0.75, spec: true });
    p.cap(...L(0.6), ...L(0.95), 0.32, "#8a1a10", { ol: false, dp: L(0.9) });       // the igniter line
    const rH = L(0.38), lH = L(0.66);
    const sa = [0.2, -4.2, 9.6], sb = [0.2, 4.2, 9.6];
    const drink = tonic(p, tn, onFront(TC, TR, -2.6, 1.6, 1.12), [0.6, 0, 12.4 + hip], -1);
    arm(p, sb, rH, [-1, 0.9, -0.4], coat, { cuff: "#2a1c10", glove: "#2a1c10", r: 1.5 });
    arm(p, sa, drink ? [drink[0], drink[1], drink[2] - hip] : lH, [-1, -0.9, -0.4], coat, { cuff: "#2a1c10", glove: "#2a1c10", r: 1.5 });
    if (aim) {
      p.mark("muzzle", ...tip);
      if (burn) {
        // the jet: a hot white core at the nozzle swelling into tongues of orange flame and dark smoke at its end
        const fk = q.fire, len = fk < 0.4 ? 12 : 12 - (fk - 0.4) * 22, wob = (i) => Math.sin(s.f * 37 + i * 2.3);
        for (let i = 7; i >= 0; i--) {
          const k = i / 7, d = 1 + k * len, c = [tip[0] + ld[0] * d, tip[1] + ld[1] * d + wob(i) * k * 1.6, tip[2] + ld[2] * d + k * k * 3 + wob(i + 3) * k];
          const r = 1.3 + k * 3.6, a = 0.95 - k * 0.45;
          p.at(...c, (ctx) => {
            ctx.globalCompositeOperation = "lighter";
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
            g.addColorStop(0, `rgba(255,${240 - k * 120 | 0},${170 - k * 140 | 0},${a})`); g.addColorStop(0.55, `rgba(255,${150 - k * 90 | 0},40,${a * 0.6})`); g.addColorStop(1, "rgba(200,40,10,0)");
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
          }, { db: 90 + i });
        }
        for (let i = 0; i < 2; i++) { const c = [tip[0] + ld[0] * (len + 3 + i * 2), tip[1], tip[2] + 4 + i * 2.5]; p.at(...c, (ctx) => { ctx.fillStyle = `rgba(40,34,30,${0.35 - i * 0.1})`; ctx.beginPath(); ctx.arc(0, 0, 3 + i * 1.5, 0, TAU); ctx.fill(); }, { db: 85 }); }
        p.glow(tip[0] + ld[0] * 2, tip[1], tip[2], 6, "#fff2c0", 0.9, { db: 99 });
        p.glow(tip[0] + ld[0] * 8, tip[1], tip[2] + 1, 13, "#ff9a30", 0.35, { db: 98 });
      }
    }
    if (!burn) {                                                                    // the pilot light, always burning
      const fl = 0.85 + 0.15 * Math.sin(s.f * TAU * 3);
      p.glow(tip[0] + ld[0] * 1.2, tip[1], tip[2] + 0.4, 3.2 * fl, "#ff9a30", 0.75, { db: 40 });
      p.glow(tip[0] + ld[0] * 0.9, tip[1], tip[2] + 0.2, 1.4, "#fff0b0", 0.95, { db: 41 });
      p.glow(tip[0] + ld[0] * 0.5, tip[1], tip[2], 0.8, "#7ab8ff", 0.9, { db: 42 });
    }
    // head: a cape of the owner's colour on the shoulders, a heavy asbestos hood round a gas mask whose round glass
    // eyes glow orange with the fire, a filter canister at the chin
    const H = [0.6, 0, 12.4];
    p.ell(-0.6, 0, 10.0, 4.0, 5.3, 2.4, col, { mat: { name: "grain", a: 0.3 } });    // the cape
    p.ell(-0.6, 0, 8.4, 3.8, 5.0, 1.4, sh(col, -0.3), { ol: false });
    head(p, H, { mask: true, skin: "#2c2b28" });
    for (const sd of [-1, 1]) { const g = [2.45, sd * 0.95, 12.9]; p.ell(...g, 0.45, 0.85, 0.85, PAL.brass, { spec: true, dp: out(H, g, 1.5) }); p.ell(g[0] + 0.3, g[1], g[2], 0.2, 0.64, 0.64, tn.on ? TONIC : "#ffb050", { emit: true, ol: false, dp: out(H, g, 1.7) }); }
    { const c = [3.2, 0, 11.4]; p.cap(2.3, 0, 11.8, ...c, 0.9, "#45464c", { dp: out(H, c, 1.5) }); p.ell(c[0] + 0.5, 0, c[2] - 0.2, 0.4, 0.95, 0.95, GUN, { spec: true, dp: out(H, c, 1.7) }); }
    p.ell(-0.5, 0, 12.9, 2.9, 3.35, 3.2, "#a8865c", { mat: { name: "grain", a: 0.35 } });   // the hood
    p.band(-0.5, 0, 12.9, 2.95, 3.4, 3.25, 2, -0.2, 0.5, "#5a4028", { ol: false });
    p.pop();
    if (dead >= 0 && dead < 0.85) {                                                // the tanks rupture
      const k = dead / 0.85;
      p.glow(-5, 0, 10 + k * 6, 6 + k * 10, "#ff9a30", 0.8 * (1 - k), { db: 120 });
      p.glow(-5, 0, 10 + k * 8, 3 + k * 5, "#fff0b0", 0.9 * (1 - k), { db: 121 });
      p.puffs(-4, 0, 12, k * 2.5, 3, { dark: true, rise: 16, size: 2.2 });
    }
  }
  OB.unit("flamer", { draw: flamer, sc: 1.3, top: 20, hit: 9, stride: runStride("flamer", 1.3), w: 44, box: { up: 25 }, variant: tonicVar,
    poses: { idle: { n: 4, dur: 2.8, loop: true }, walk: { n: 12, loop: true }, attack: { n: 4, dur: 0.36 }, death: { n: 6, dur: 0.9 } } });

  // ------------------------------------------------------------------ Rocketeer: anti-armour, anti-building (rocket)
  // A trooper in the owner's colour under a brass shoulder launcher: a riveted tube with a flared venturi behind and a
  // sight on its side, a rack of three red-nosed rockets on his back, an aviator's leather helmet and goggles. attack
  // (f 0 the launch; the rocket leaves the marked mouth of the tube): a kick, a flash at the mouth and the backblast
  // roaring out of the venturi; then he reaches over his shoulder for a rocket (f 0.4), slides it into the breech
  // (f 0.7) and shoulders the tube again (held between shots). The game draws the rocket and its trail. death: falls
  // to his side, the launcher tumbling.
  function rocketeer(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, aim = q.aim, tn = tonicOf(s.v), dead = q.dead;
    if (dead >= 0) fallOver(p, dead, -1);
    const hip = legs(p, q, { A: RUN.rocketeer.A, run: RUN.rocketeer, w: 2.0, hip: 11.8, l1: 6.3, l2: 6.3, trous: "#3a3024", gaiter: "#1a1510", stance: aim ? "aim" : null });
    p.push(); p.tr(0, 0, hip); p.ry(mv ? 0.23 : 0.04);
    const fk = aim ? q.fire : -1, kick = fk >= 0 ? Math.max(0, 1 - fk * 5) : 0;
    const reload = fk >= 0 ? sst((fk - 0.25) / 0.2) * (1 - sst((fk - 0.75) / 0.2)) : 0, grab = fk >= 0 && fk > 0.3 && fk < 0.6;
    const TC = [0, 0, 5.4], TR = [3.3, 4.1, 5.3];
    p.ell(-0.2, 0, 1.0, 3.4, 4.0, 3.0, sh(col, -0.2));
    p.ell(...TC, ...TR, col, { mat: { name: "grain", a: 0.2 } });
    p.band(...TC, TR[0] + 0.06, TR[1] + 0.06, TR[2] + 0.06, 2, -4.1, -3.0, "#2a1c10");
    for (const sd of [-1, 1]) p.cap(2.4, sd * 2.8, 9.2, 3.25, -sd * 1.0, 2.2, 0.5, "#3a2818", { flat: true, dp: [6, 0, 6] });   // harness straps
    for (const z of [3.2, 6.6]) { const b = onFront(TC, TR, -1.2, z, 1.06); p.box(...b, 0.4, 0.75, 0.85, "#4a3420", { dp: out(TC, b, 1.5), bevel: true }); }   // ammunition pouches
    // the rack of rockets on his back
    p.box(-3.9, 0, 6.6, 0.5, 2.6, 3.6, PAL.ironDk, { dp: [-8, 0, 6], bevel: true });
    for (let i = 0; i < 3; i++) {
      if (grab && i === 2) continue;
      const y = (i - 1) * 1.6; p.cap(-4.6, y, 2.6, -4.6, y, 10.6, 0.62, "#6a6c70", { dp: [-8, y, 6] });
      p.cap(-4.6, y, 10.6, -4.6, y, 12.3, 0.62, "#b8321e", { r1: 0.1, dp: [-8, y, 11] });
    }
    // the launcher on the right shoulder: rear (venturi), mouth
    const lift = reload * 0.55, sz = 10.6;
    const rear = [-6.5 + kick * -1.5 + lift * 1.5, 3.6, sz + 0.4 - lift * 2.5], mouth = [10.5 - kick * 1.5 - lift * 1.0, 3.4, sz + 1.1 + lift * 3.5];
    if (!aim) { rear[2] -= mv ? 0.5 : 0.8; mouth[2] += mv ? 2.8 : 0.6; }
    const td = norm([mouth[0] - rear[0], mouth[1] - rear[1], mouth[2] - rear[2]]), Lr = (k) => lerp3(rear, mouth, k);
    const sa = [0.2, -4.0, 9.4], sb = [0.2, 4.0, 9.4];
    const drink = tonic(p, tn, onFront(TC, TR, -2.6, 1.4, 1.1), [0.5, 0, 12.5 + hip], -1);
    // hands: the right on the grip (trigger), the left steadying the tube, or fetching and loading a rocket
    const rH = Lr(0.5), rk = grab ? [-4.0 + (fk - 0.3) * 8, -0.5, 13 - (fk - 0.3) * 6] : null;
    const lH = drink ? [drink[0], drink[1], drink[2] - hip] : grab ? rk : reload > 0.5 ? lerp3(rear, Lr(0.1), 0.5) : Lr(0.7);
    lH[2] -= lH === rk ? 0 : 0.9; lH[1] -= lH === rk ? 0 : 0.9;
    arm(p, sb, [rH[0], rH[1], rH[2] - 1.3], [-1, 1, -0.6], col, { cuff: "#2a1c10", glove: "#3a2818" });
    p.cap(...Lr(0.45), rH[0], rH[1], rH[2] - 1.8, 0.45, GUN, { flat: true });      // the pistol grip
    p.cap(...Lr(0.1), ...Lr(0.92), 1.65, PAL.brass, { spec: true, mat: { name: "brass", a: 0.4 } });
    for (const k of [0.12, 0.5, 0.88]) p.cap(...Lr(k - 0.015), ...Lr(k + 0.015), 1.82, PAL.brassDk, { ol: false });
    p.cap(...rear, ...Lr(0.1), 2.25, PAL.brassDk, { r1: 1.65, butt: true });       // flared venturi
    p.cap(...Lr(0.92), ...mouth, 1.9, PAL.brassDk, { butt: true });
    p.box(...Lr(0.55).map((v, i) => v + [0, -1.9, 0.8][i]), 1.5, 0.25, 0.6, GUN, { dp: Lr(0.55) });   // the sight
    p.ell(...mouth, 0.2, 1.5, 1.5, "#120c06", { flat: "#120c06", ol: false, dp: lerp3(rear, mouth, 1.05) });   // the bore
    if (!aim || fk > 0.72) p.cap(...Lr(0.98), ...lerp3(rear, mouth, 1.08), 0.9, "#b8321e", { r1: 0.15 });   // a rocket's nose in the mouth
    if (rk) { p.cap(...rk, rk[0] + 4, rk[1], rk[2] + 1.5, 0.62, "#6a6c70"); p.cap(rk[0] + 4, rk[1], rk[2] + 1.5, rk[0] + 5.4, rk[1], rk[2] + 2.0, 0.62, "#b8321e", { r1: 0.1 }); }
    arm(p, sa, lH, [-1, -1, -0.5], col, { cuff: "#2a1c10", glove: "#3a2818" });
    if (aim) {
      p.mark("muzzle", ...mouth);
      if (fk < 0.35) {
        const k = 1 - fk / 0.35;
        p.flash(...mouth, ...td, 3.0, k);
        // the backblast: fire, then a cone of smoke and dust out of the venturi
        for (let i = 0; i < 5; i++) {
          const d = 2 + i * 3.2 * (1.3 - k * 0.5), c = [rear[0] - td[0] * d, rear[1] - td[1] * d + (i - 2) * 0.6 * (1 - k), rear[2] - td[2] * d - i * 0.6];
          const r = 1.8 + i * 1.1 + (1 - k) * 2.5, hot = k > 0.55 && i < 3;
          p.at(...c, (ctx) => { if (hot) ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = hot ? `rgba(255,${180 + i * 20},90,${0.8 * k})` : `rgba(206,200,188,${0.55 * k})`; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }, { db: 70 + i });
        }
        if (k > 0.6) p.glow(...rear, 8, "#ffb050", 0.8 * k, { db: 80 });
      }
    }
    // head: an aviator's leather helmet with goggles, a chin strap
    const H = [0.5, 0, 12.5];
    p.push(); if (aim) { p.tr(0.5, 0.6, -0.2); p.ry(0.1); }
    head(p, H, { tache: "#6a4424", eye: tn.on ? TONIC : null, eyeGlow: tn.on });
    dome(p, 0.25, 0, 12.75, 2.72, 2.4, "#6a4428", { mat: { name: "grain", a: 0.35 } });
    for (const sd of [-1, 1]) { const c = [0.1, sd * 2.3, 11.8]; p.ell(...c, 1.2, 0.5, 1.5, "#5a3a20", { dp: out(H, c, 1.3) }); }
    p.band(0.25, 0, 12.75, 2.78, 2.78, 2.45, 2, 0.6, 1.2, col, { ol: false });
    for (const sd of [-1, 1]) { const g = [2.35, sd * 0.9, 13.6]; p.ell(...g, 0.6, 0.75, 0.75, PAL.brass, { spec: true, dp: out(H, g, 1.6) }); p.ell(g[0] + 0.4, g[1], g[2], 0.25, 0.5, 0.5, "#7fd6e0", { spec: true, ol: false, dp: out(H, g, 1.8) }); }
    p.pop();
    p.pop();
  }
  OB.unit("rocketeer", { draw: rocketeer, sc: 1.32, top: 20, hit: 9, stride: runStride("rocketeer", 1.32), w: 36, box: { up: 16 }, variant: tonicVar,
    poses: { idle: { n: 4, dur: 2.8, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 1.6 }, death: { n: 5, dur: 0.85 } } });

  // ------------------------------------------------------------------ Field Surgeon: heals infantry (8 a second)
  // A long white coat with a tabard and an armband in the owner's colour (a white cross on it), a brass-buckled
  // medical satchel, a dark leather mask with round green-glass goggles under a black bowler, an aether injector:
  // a brass pistol with a glowing green vial. Variant "h" (fl & 64, treating someone; the idle loop's frames): the
  // injector held out toward the patient, its vial pumping, green motes circling the nozzle. death: crumples.
  function surgeon(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, dead = q.dead, heal = s.v === "h" && dead < 0;
    if (dead >= 0) fallOver(p, dead, 1);
    const hip = legs(p, q, { A: RUN.surgeon.A, run: RUN.surgeon, w: 1.9, hip: 11.8, l1: 6.3, l2: 6.3, trous: "#3a3a40", boot: "#20160e", stance: heal ? "aim" : null });
    p.push(); p.tr(0, 0, hip); p.ry(mv ? 0.22 : 0.04);
    const coat = "#e8e2cf", TC = [0, 0, 5.4], TR = [3.15, 3.9, 5.3];
    p.ell(-0.3, 0, -0.4, 3.5, 4.1, 4.0, sh(coat, -0.1), { mat: { name: "grain", a: 0.15 } });   // long coat skirts
    p.ell(...TC, ...TR, coat, { mat: { name: "grain", a: 0.15 } });
    // the tabard in the owner's colour, front and back, with a white cross
    for (const fr of [1, -1]) {
      const f = fr > 0 ? onFront : onBack, pts = [[-1.3, 9.9], [1.3, 9.9], [1.5, -2.0], [-1.5, -2.0]].map(([y, z]) => f(TC, TR, y, Math.max(z, -0.4), 1.03));
      if (fr > 0) { pts[2][0] = 3.4; pts[3][0] = 3.4; } else { pts[2][0] = -3.6; pts[3][0] = -3.6; }
      p.poly(pts, col, { dp: out(TC, f(TC, TR, 0, 5), 1.35), decor: fr < 0 ? null : undefined });
      const c = f(TC, TR, 0, 6.2, 1.08);
      p.cap(c[0], c[1], c[2] - 1.1, c[0], c[1], c[2] + 1.1, 0.38, WHITE, { flat: true, ol: false, dp: out(TC, c, 1.5) });
      p.cap(c[0], c[1] - 1.1, c[2] + 0.2, c[0], c[1] + 1.1, c[2] + 0.2, 0.38, WHITE, { flat: true, ol: false, dp: out(TC, c, 1.5) });
    }
    p.band(...TC, TR[0] + 0.1, TR[1] + 0.1, TR[2] + 0.06, 2, -3.9, -3.0, LEATHER);
    // satchel on a strap, bouncing on the march
    const bag = mv ? Math.sin(q.ph * TAU * 2) * 0.5 : 0;
    p.cap(2.3, -2.9, 9.2, 1.2, 3.6, 1.6, 0.45, LEATHER, { flat: true, dp: [5, 0, 5] });
    p.box(-0.4, 4.4, 1.0 + bag, 2.2, 0.9, 1.6, "#3d2a18", { dp: [0, 6, 1], bevel: true, mat: { name: "grain", a: 0.3 }, decor: { f: (ctx, w, h) => { ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(0, h * 0.35, w, 0.4); ctx.fillStyle = PAL.brass; ctx.fillRect(w / 2 - 0.6, h * 0.3, 1.2, 1.2); ctx.fillStyle = "#e8e2cf"; ctx.fillRect(w / 2 - 0.25, h * 0.55, 0.5, 1.6); ctx.fillRect(w / 2 - 0.8, h * 0.55 + 0.55, 1.6, 0.5); } } });
    // the injector: holstered at rest, held out while healing (the vial pumps, motes circle)
    const sa = [0.2, -3.9, 9.5], sb = [0.2, 3.9, 9.5];
    const pump = heal ? 0.5 + 0.5 * Math.sin(q.t / 1.8 * TAU * 3) : 0;
    const gH = heal ? [8.2, 1.2, 9.0] : mv ? [1.4 + Math.sin(q.ph * TAU) * 1.3, 4.0, 3.4] : [1.2, 4.1, 3.0];
    arm(p, sb, gH, [-1, 1, -0.4], coat, { cuff: col, glove: "#2a2420" });
    p.push(); p.tr(...gH); if (!heal) p.ry(1.2);
    p.box(1.4, 0, 0.6, 2.0, 0.55, 0.65, PAL.brass, { spec: true, bevel: true });
    p.cap(3.2, 0, 0.6, 5.4, 0, 0.5, 0.3, "#c8ccd4", { r1: 0.12 });
    p.vcyl(1.2, 0, 1.2, 3.1, 0.62, "#66ff99", { emit: true, top: "#b0ffc8", a: 0.85 });
    p.cap(0.2, 0, 0.4, -0.2, 0, -1.2, 0.42, "#3d2a18");
    p.pop();
    if (heal) {
      const tip = [gH[0] + 5.4, gH[1], gH[2] + 0.5];
      p.glow(gH[0] + 1.2, gH[1], gH[2] + 2, 3 + pump * 2, "#80ffa0", 0.5 + pump * 0.3, { db: 60 });
      p.glow(...tip, 2.4, "#c8ffd8", 0.9, { db: 61 });
      for (let i = 0; i < 4; i++) { const a = q.t * 5 + i * TAU / 4; p.glow(tip[0] + 1 + Math.cos(a) * 2.6, tip[1] + Math.sin(a) * 2.6, tip[2] + Math.sin(a * 1.5) * 1.5, 1.1, "#9cffb4", 0.85, { db: 62 }); }
      p.mark("heal", ...tip);
    }
    const lH = heal ? [3.4, -2.2, 6.8] : mv ? [1.2 - Math.sin(q.ph * TAU) * 1.3, -4.0, 3.4] : [0.6, -4.2, 3.0];
    arm(p, sa, lH, [-1, -1, -0.4], coat, { cuff: col, glove: "#2a2420" });
    // the owner's armband on the left sleeve
    p.cap(0.2, -4.1, 8.0, 0.2, -4.2, 7.0, 1.45, col, { ol: false, dp: [0.2, -6, 7.5] });
    // head: dark leather mask with green goggles, a short beak with the filter, a black bowler with an owner's band
    const H = [0.55, 0, 12.5];
    head(p, H, { mask: true, skin: "#2a2420" });
    for (const sd of [-1, 1]) { const g = [2.45, sd * 0.95, 13.0]; p.ell(...g, 0.45, 0.78, 0.78, PAL.brass, { spec: true, dp: out(H, g, 1.5) }); p.ell(g[0] + 0.3, g[1], g[2], 0.2, 0.58, 0.58, "#7cf0a0", { emit: heal, spec: true, ol: false, dp: out(H, g, 1.7) }); }
    p.cap(2.6, 0, 11.9, 4.4, 0, 11.0, 0.85, "#3a2e26", { r1: 0.35, dp: out(H, [3.4, 0, 11.5], 1.4) });
    const up = dead < 0;
    cyl(p, up, 0.45, 0, 14.1, 14.4, 3.4, "#141414", { top: "#1e1e1e" });
    cyl(p, up, 0.45, 0, 14.3, 15.0, 2.45, col, { top: false, ol: false });
    cyl(p, up, 0.45, 0, 14.3, 16.3, 2.4, "#161616", { r1: 2.3, top: "#1e1e1e", spec: true });
    dome(p, 0.45, 0, 16.3, 2.3, 1.0, "#161616", { spec: true });
    p.pop();
  }
  OB.unit("surgeon", { draw: surgeon, box: { up: 7, w: 4 }, sc: 1.28, top: 20, hit: 9, stride: runStride("surgeon", 1.28), variant: (e) => (e && e.fl & 64 ? "h" : ""),
    lights: (s) => s.v === "h" && s.pose !== "death" ? [{ x: 6, y: -1, z: 9, r: 30, col: "#a0ffb0", a: 0.45 + 0.1 * Math.sin((s.now || 0) * 6) }] : null,
    poses: { idle: { n: 6, dur: 1.8, loop: true }, walk: { n: 12, loop: true }, death: { n: 5, dur: 0.8 } } });

  // ------------------------------------------------------------------ Marksman: range 11 caster killer (sniper)
  // A long field coat of drab green mixed with the owner's colour, a scarf and a sash in the owner's colour, a
  // deerstalker cap, and an enormous scoped elephant gun with a brass telescope and a folding bipod. walk: the gun
  // sloped on the shoulder; attack (cd 2.5 s): kneeling, eye to the scope; f 0 the shot: a heavy kick and a great
  // flash, then the bolt worked back and home, back to the long aim (held between shots). Variant "c" (fl & 256,
  // Snipe being aimed for 1.5 s): kneeling motionless on the long aim, the scope's lens glinting red; its live overlay
  // draws the laser-red sight line toward the mark. The Snipe itself is a single shot through the attack pose.
  // Variant "k" (Camouflage, cloaked): a ghillie cape of leaves and grass over hat and shoulders. death: falls back.
  function sniperVar(e) { const fl = e && e.fl || 0; return (fl & 256 ? "c" : "") + (fl & (1 << 16) ? "k" : ""); }
  function sniper(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, v = s.v || "", dead = q.dead, chan = v.includes("c") && dead < 0, camo = v.includes("k");
    const kneel = (q.aim || chan) && !mv && dead < 0;
    if (dead >= 0) fallOver(p, dead, "back");
    const coat = hex(mix("#4a5a35", col, 0.4)), coatDk = sh(coat, -0.25);
    const hip = legs(p, q, { A: RUN.sniper.A, run: RUN.sniper, w: 1.95, hip: 12, l1: 6.4, l2: 6.4, trous: "#3a3426", gaiter: "#6a5a40", stance: kneel ? "kneel" : null });
    p.push(); p.tr(0, 0, hip); p.ry(mv ? 0.22 : kneel ? 0.18 : 0.03);
    const fk = q.aim ? q.fire : -1, kick = fk >= 0 ? Math.max(0, 1 - fk * 5) : 0, bolt = fk >= 0 ? Math.sin(sst((fk - 0.3) / 0.45) * Math.PI) : 0;
    if (kick) { p.ry(-0.12 * kick); p.tr(-0.8 * kick, 0, 0); }
    const TC = [0, 0, 5.4], TR = [3.2, 3.9, 5.4];
    p.ell(-0.4, 0, -0.6, 3.5, 4.1, 3.9, coatDk, { mat: { name: "grain", a: 0.3 } });
    p.ell(...TC, ...TR, coat, { mat: { name: "grain", a: 0.25 } });
    p.cap(...onFront(TC, TR, -2.4, 9.4, 1.06), ...onFront(TC, TR, 2.2, 1.6, 1.08), 0.75, col, { flat: true, dp: out(TC, onFront(TC, TR, 0, 5), 1.3) });   // sash
    p.cap(-2.6, -2.4, 9.4, -3.0, 2.2, 1.6, 0.75, col, { flat: true, dp: [-6, 0, 5] });
    p.band(...TC, TR[0] + 0.06, TR[1] + 0.06, TR[2] + 0.06, 2, -4.2, -3.2, LEATHER);
    for (const sd of [-1, 1]) { const b = onFront(TC, TR, sd * 2.0, 2.4, 1.05); p.box(...b, 0.45, 0.75, 0.8, "#4a3a24", { dp: out(TC, b, 1.5), bevel: true }); }
    p.cap(-3.5, -1.5, 9.0, -3.8, 2.0, 2.0, 1.0, "#6a5a40", { dp: [-7, 0, 5] });     // a rolled groundsheet
    // the gun: the long aim (kneeling, or channelling the Snipe), sloped on the shoulder on the march, or grounded
    let butt, muz;
    if (kneel) { butt = [0.6 - kick * 1.6, 3.1, 9.4 + kick * 0.5]; muz = [23.5 - kick * 1.8, 0.9, 9.8 + kick * 2.6]; }
    else if (mv) { butt = [3.5, 3.4, 3.0]; muz = [-9.0, 3.6, 18.5]; }
    else { butt = [1.6, 4.8, -11.2]; muz = [2.2, 4.4, 10.6]; }
    const gd = norm([muz[0] - butt[0], muz[1] - butt[1], muz[2] - butt[2]]), G = (k) => lerp3(butt, muz, k);
    const sa = [0.2, -3.9, 9.4], sb = [0.2, 3.9, 9.4];
    const rH = kneel ? (bolt > 0.25 ? lerp3(G(0.3), [G(0.3)[0] - bolt * 2.4, G(0.3)[1] + 1.4, G(0.3)[2] + 0.6], 1) : G(0.16)) : mv ? G(0.12) : G(0.6);
    const lH = kneel ? G(0.5) : mv ? [2.2, -1.4, 5.8] : [0.8, -4.3, -1.3];
    arm(p, sb, rH, [-1, 0.8, -0.4], coat, { cuff: coatDk, glove: "#4a3424" });
    p.cap(...butt, ...G(0.34), 1.15, WOOD, { mat: { name: "grain", a: 0.5 } });
    p.cap(...G(0.3), ...G(0.97), 0.62, GUN, { spec: true });
    p.cap(...G(0.32), ...G(0.62), 0.8, WOOD, { mat: { name: "grain", a: 0.4 }, r1: 0.65 });
    p.cap(...G(0.94), ...muz, 0.85, PAL.ironDk, { butt: true });                     // the muzzle brake
    // the brass telescope on its mounts, a red glint in the lens while channelling the Snipe
    const up = [0, 0, 1.2], sc0 = G(0.22).map((v, i) => v + up[i]), sc1 = G(0.5).map((v, i) => v + up[i]);
    p.cap(...sc0, ...sc1, 0.5, PAL.brass, { spec: true });
    p.cap(...lerp3(sc0, sc1, 0.85), ...sc1, 0.62, PAL.brassDk); p.cap(...sc0, ...lerp3(sc0, sc1, 0.12), 0.62, PAL.brassDk);
    p.ell(...sc1, 0.12, 0.45, 0.45, chan ? "#ff3020" : "#9fe8ff", { emit: chan, spec: true, ol: false, dp: lerp3(sc0, sc1, 1.15) });
    if (chan) p.glow(...sc1, 2.6, "#ff4030", 0.7, { db: 60 });
    // the bolt handle (worked after the shot), the bipod (down when kneeling)
    p.cap(...G(0.3), G(0.3)[0] - bolt * 2.2, G(0.3)[1] + 1.2, G(0.3)[2] + 0.4, 0.25, "#c8ccd4", { ol: false });
    const bp = G(0.72);
    for (const sd of [-1, 1]) p.cap(...bp, bp[0] + (kneel ? 0.8 : -2.5 * gd[0]), bp[1] + sd * (kneel ? 1.3 : 0.3), kneel ? bp[2] - 3.2 : bp[2] - 2.5 * gd[2], 0.22, GUN, { flat: true, ol: false });
    arm(p, sa, lH, [-1, -0.8, -0.5], coat, { cuff: coatDk, glove: "#4a3424" });
    if (q.aim) {
      p.mark("muzzle", ...muz);
      if (fk < 0.3) { const k = 1 - fk / 0.3; p.flash(...muz, ...gd, 3.4, k); p.glow(...muz, 9, "#ffd890", 0.5 * k, { db: 80 }); }
      // the muzzle brake's side jets and a long drifting cloud
      if (fk < 0.7) for (let i = 0; i < 4; i++) {
        const k = fk / 0.7, side = i % 2 ? 1 : -1, c = [muz[0] + gd[0] * (2 + i), muz[1] + side * (1.5 + k * 3), muz[2] + k * 2 + i * 0.4];
        p.at(...c, (ctx) => { ctx.fillStyle = `rgba(226,222,212,${0.55 * (1 - k)})`; ctx.beginPath(); ctx.arc(0, 0, 1.4 + k * 3 + i * 0.4, 0, TAU); ctx.fill(); }, { db: 70 });
      }
    }
    if (chan && kneel) p.mark("muzzle", ...muz);
    // head: deerstalker with ear flaps tied up, a scarf in the owner's colour
    const H = [0.5, 0, 12.6];
    p.push(); if (kneel) { p.tr(0.5, 0.9, -0.35); p.ry(0.14); }
    head(p, H, { tache: "#7a5a38", burns: "#7a5a38" });
    p.band(0.3, 0, 10.6, 2.0, 2.0, 1.4, 2, -0.8, 0.8, col, { ol: false });
    dome(p, 0.35, 0, 13.2, 2.75, 2.45, "#8a6a44", { mat: { name: "fibre", a: 0.5 } });
    for (const sd of [-1, 1]) { const c = [0.35 + sd * 2.6, 0, 13.4]; p.poly([[c[0], -1.6, 13.4], [c[0], 1.6, 13.4], [c[0] + sd * 1.4, 1.2, 13.0], [c[0] + sd * 1.4, -1.2, 13.0]], "#7a5a38", { dp: out([0.35, 0, 13], c, 1.3) }); }
    p.ball(0.35, 0, 15.65, 0.45, "#5a4430", { ol: false });
    p.pop();
    if (camo) {                                                                      // the ghillie cape
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * TAU, r = 3.6 + (i % 3) * 0.5, z = 9.5 + Math.sin(i * 2.3) * 1.5 + (Math.cos(a) < 0 ? 1.2 : 0);
        p.ell(Math.cos(a) * r * 0.9 - 0.6, Math.sin(a) * r, z, 1.5, 1.4, 1.0, i % 3 ? "#4a5e2c" : "#6a7a3a", { dp: [Math.cos(a) * r * 1.4 - 0.6, Math.sin(a) * r * 1.3, z], lw: 0.4 });
      }
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; p.ell(0.3 + Math.cos(a) * 1.6, Math.sin(a) * 1.6, 15.2, 1.1, 1.1, 0.7, i % 2 ? "#5a6e30" : "#788a40", { lw: 0.4 }); }
    }
    p.pop();
  }
  OB.unit("sniper", { draw: sniper, sc: 1.3, top: 20, hit: 9, stride: runStride("sniper", 1.3), w: 34, box: { up: 15, w: 3 }, variant: sniperVar, weapons: { sniper: "muzzle", snipe: "muzzle" },
    // the Snipe being aimed: a pulsing laser-red sight line from the barrel toward the mark (only while channelling)
    live(p, s) {
      if (!s.e || !(s.e.fl & 256)) return;
      const a = 0.35 + 0.25 * Math.sin(s.now * 18);
      p.seg(25, 0.9, 12.2, 150, 0.9, 9, `rgba(255,50,30,${a})`, 0.35);
    },
    poses: { idle: { n: 4, dur: 3, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 1.4 }, death: { n: 5, dur: 0.85 } } });

  // ---------------------------------------------------------------- machine kit
  // a burst of fire and smoke where a machine dies (f 0..1): a hot flash, flames licking and dark smoke climbing
  function wreckFire(p, f, x, y, z, size) {
    const k = Math.min(1, f * 1.4);
    if (f < 0.35) p.glow(x, y, z, size * (1.2 + f * 3), "#fff0c0", 0.9 * (1 - f / 0.35), { db: 150 });
    p.glow(x, y, z, size * (1 + k), "#ff8c30", 0.65 * (1 - f * 0.6), { db: 140 });
    for (let i = 0; i < 4; i++) p.glow(x + Math.sin(i * 2.3) * size * 0.6, y + Math.cos(i * 1.7) * size * 0.5, z + 1 + i * 1.5 * k, size * 0.45, i % 2 ? "#ffb347" : "#ff6a20", 0.7 * (1 - f * 0.5), { db: 141 + i });
    p.puffs(x, y, z + 2, f * 2.2, 4, { dark: true, rise: size * 3, size: size * 0.32, drift: size * 0.8, rate: 0.6 });
  }
  // flying debris for a machine breaking apart: plates and gears thrown out and falling (f 0..1)
  function debris(p, f, n, r, z, cols) {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + i * 0.7, d = r * (0.3 + f * (0.8 + (i % 3) * 0.3)), h = z + Math.sin(Math.min(1, f * 1.3) * Math.PI) * (6 + (i % 4) * 3) - f * z * 0.8;
      p.push(); p.tr(Math.cos(a) * d, Math.sin(a) * d, Math.max(0.6, h)); p.rz(a + f * 6); p.ry(f * 5 + i);
      p.box(0, 0, 0, 1.4 + (i % 2), 1.0, 0.3, cols[i % cols.length], { spec: true });
      p.pop();
    }
  }
  // a turn relative to the hull given in map angles (a turret's e.turret - e.face), as the model's yaw relative to
  // the hull for the facing being baked (map angles are squeezed by the view: yawOf)
  const relYaw = (s, rel) => { const f = s.dir * TAU / 16; return OB.yawOf(f + rel) - OB.yawOf(f); };
  const glass = (p, x, y, z, rx, ry, rz, o) => p.ell(x, y, z, rx, ry, rz, "#8fd8e0", Object.assign({ a: 0.82, spec: true }, o));

  // ------------------------------------------------------------------ Clockwork Spider: fast raider (melee)
  // A brass dome on six jointed iron legs, a band of armour in the owner's colour round its waist, a copper gear
  // turning on its back, a wind-up key at the rear, two red eyes and snipping steel mandibles. walk: a tripod gait
  // (alternate legs together, the lifted ones reaching), the key and gear spinning; attack (f 0 the bite lands): it
  // springs forward off its hind legs with the front pair reared up and the jaws snapping shut, then settles back,
  // jaws open, crouched for the next; death: the legs fold under, the gear springs off, sparks and smoke.
  // its run: the two tripods in turn with a spring between them (OB.runFoot; stride = 2 A / duty x sc), about three
  // steps of each tripod a second at its speed rather than a blur of legs
  const SPIDER_RUN = { A: 8.5, duty: 0.38 }, MITE_RUN = { A: 3.5, duty: 0.3 };
  function spiderLeg(p, sd, k, q, attack, dead) {
    const base = [0.95, 0.15, -0.75][k], a = Math.PI / 2 - base, hip = [Math.sin(base) * 6.5, sd * Math.cos(base) * 5.2, 7.2];
    let rx = Math.sin(base) * 14.5 + [2.5, 0, -2.5][k], ry = sd * (Math.cos(base) * 12 + 2.5), lift = 0;
    void a;
    if (q.mv) { const grp = (k + (sd > 0 ? 1 : 0)) % 2, [dx, dz] = OB.runFoot(q.ph + grp * 0.5, SPIDER_RUN.A, 4.2, SPIDER_RUN.duty); rx += dx; lift = dz; }
    if (attack >= 0) {
      const sp = attack < 0.25 ? 1 : 1 - sst((attack - 0.25) / 0.6);           // 1: sprung (the bite), 0: crouched
      if (k === 0) { rx += 3 * sp - 1; lift = 6 * sp + 1.0 * (1 - sp); ry -= sd * 2.5 * sp; }
      else if (k === 2) rx -= 3.5 * sp;
    }
    if (dead >= 0) { const c = sst(dead * 1.6); rx = rx * (1 - c * 0.55); ry = ry * (1 - c * 0.45); lift = lift * (1 - c) + c * 1.5; }
    const foot = [rx, ry, lift + 0.6], knee = ik(hip, foot, 8.6, 11.2, [0, sd * 0.35, 1]);
    p.cap(...hip, ...knee, 1.25, PAL.brassDk, { spec: true });
    p.cap(...knee, ...foot, 0.95, PAL.ironDk, { r1: 0.45, spec: true });
    p.cap(...lerp3(hip, knee, 0.3), ...lerp3(knee, foot, 0.25), 0.35, PAL.brass, { ol: false });   // the tendon
    p.ball(...knee, 1.2, PAL.brass, { spec: true });
  }
  function spider(p, s) {
    const q = pose(s), col = s.col, dead = q.dead, at = q.aim ? q.fire : -1;
    const sp = at >= 0 ? (at < 0.25 ? 1 : 1 - sst((at - 0.25) / 0.6)) : 0;     // the spring of the bite
    const spin = q.mv ? q.ph * TAU * 2 : q.t * 1.2;
    p.push();
    if (dead >= 0) p.tr(0, 0, -sst(dead * 1.6) * 2.5);
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) spiderLeg(p, sd, k, q, at, dead);
    const bob = q.mv ? Math.abs(Math.sin(q.ph * TAU * 2)) * 0.6 : Math.sin(q.t * 3) * 0.15;
    p.tr(sp * 4.5 - (at >= 0 ? (1 - sp) * 1.0 : 0), 0, bob + sp * 3.2 - (at >= 0 ? (1 - sp) * 1.2 : 0));
    p.ry(-sp * 0.28 + (at >= 0 ? (1 - sp) * 0.1 : 0));
    if (dead >= 0) p.rx(dead * 0.3);
    const BC = [0, 0, 8.6], BR = [8.6, 7.8, 4.8];
    p.ell(-1.0, 0, 6.2, 8.0, 7.2, 2.4, PAL.ironDk, { spec: true });                // the belly plate
    p.ell(...BC, ...BR, PAL.brass, { spec: true, mat: { name: "brass", a: 0.45 } });
    p.band(...BC, BR[0] + 0.1, BR[1] + 0.1, BR[2] + 0.1, 2, 1.7, 3.9, col);       // the owner's armour ring round the dome
    p.band(...BC, BR[0] + 0.15, BR[1] + 0.15, BR[2] + 0.12, 2, 1.3, 1.7, PAL.brassDk, { ol: false });
    p.band(...BC, BR[0] + 0.1, BR[1] + 0.1, BR[2] + 0.1, 2, -1.2, 0.2, sh(col, -0.3), { ol: false });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = [Math.cos(a) * 8.75, Math.sin(a) * 7.95, 8.9]; p.ball(...b, 0.35, PAL.brassLt, { ol: false, dp: out(BC, b, 1.3) }); }
    // the copper gear on its back, turning, and the wind-up key behind
    p.push(); p.tr(-0.8, 0, 13.0); p.rz(spin);
    p.ell(0, 0, 0, 3.8, 3.8, 0.7, PAL.copper, { spec: true });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; p.box(Math.cos(a) * 4.1, Math.sin(a) * 4.1, 0, 0.6, 0.55, 0.6, PAL.copperDk, { dp: [Math.cos(a) * 5, Math.sin(a) * 5, 0.5] }); }
    p.ball(0, 0, 0.6, 1.1, PAL.brassLt, { spec: true });
    p.pop();
    p.push(); p.tr(-8.6, 0, 9.6); p.rx(spin * 1.5);
    p.cap(0, 0, 0, -2.6, 0, 0, 0.45, PAL.brassDk);
    p.ell(-3.4, 0, 0, 0.5, 2.4, 1.2, PAL.brass, { spec: true });
    p.pop();
    // the head: a riveted iron snout, red eyes (brighter on the bite) and the mandibles
    const HC = [7.6, 0, 7.8];
    p.ell(...HC, 3.0, 3.6, 2.6, PAL.iron, { spec: true, mat: { name: "iron", a: 0.4 } });
    const eye = sp > 0.3 || (at >= 0 && at > 0.7) ? "#ffd0a0" : "#ff4a2a";
    for (const sd of [-1, 1]) { const e = [9.9, sd * 1.5, 8.7]; p.ell(...e, 0.6, 0.75, 0.75, eye, { emit: true, dp: out(HC, e, 1.5) }); p.glow(...e, 2.2, "#ff5030", 0.5, { db: 30 }); }
    const open = at >= 0 ? (sp > 0.5 ? 0.05 : 0.6) : 0.3 + (q.mv ? Math.sin(q.ph * TAU * 4) * 0.1 : 0);
    for (const sd of [-1, 1]) {
      const r0 = [10.0, sd * 1.4, 6.6], m = [12.6, sd * (1.0 + open * 2.4), 6.2], tip = [14.0, sd * (0.2 + open * 1.4), 6.0];
      p.cap(...r0, ...m, 0.55, "#d4d8de", { spec: true }); p.cap(...m, ...tip, 0.45, "#e8ecf0", { r1: 0.1, spec: true });
    }
    if (q.aim) p.mark("muzzle", 14.2, 0, 6.0);
    if (at >= 0 && at < 0.3) { const k = 1 - at / 0.3; for (let i = 0; i < 5; i++) p.glow(14.5 + Math.cos(i * 1.3) * 2 * (1.3 - k), Math.sin(i * 1.3) * 2.2, 6.5 + Math.sin(i * 2.1) * 1.5, 0.8, "#fff0b0", k, { db: 80 }); }
    p.pop();
    if (dead >= 0) {
      wreckFire(p, dead, 0, 0, 9, 4);
      const g = sst(dead * 1.3);                                                      // the gear springs off
      p.push(); p.tr(-0.8 - g * 9, g * 5, 13 + Math.sin(g * Math.PI) * 9 - g * 12 + 1.0); p.rx(g * 4);
      p.ell(0, 0, 0, 3.8, 3.8, 0.7, PAL.copper, { spec: true }); p.pop();
      debris(p, dead, 5, 10, 8, [PAL.brass, col, PAL.ironDk]);
    }
  }
  OB.unit("spider", { draw: spider, sc: 0.98, top: 16, hit: 8, stride: OB.runStride(SPIDER_RUN.A, SPIDER_RUN.duty, 0.98), w: 28, weapons: { melee: "muzzle" },
    poses: { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 12, loop: true }, attack: { n: 4, dur: 0.45 }, death: { n: 6, dur: 0.9 } } });

  // ------------------------------------------------------------------ Clockwork Mite: the aerostat's little biter
  // A brass bug the size of a cat: a shell in the owner's colour, four skittering legs, a red eye, snipping pincers.
  // attack (f 0 the nip): darts forward, pincers shut; death: pops in a puff of sparks.
  function mite(p, s) {
    const q = pose(s), col = s.col, dead = q.dead, at = q.aim ? q.fire : -1, sp = at >= 0 ? Math.max(0, 1 - at * 3) : 0;
    p.push();
    if (dead >= 0) { p.tr(0, 0, -dead * 1.5); p.rx(sst(dead * 2) * 2.6); }
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
      const hip = [k ? -1.2 : 1.2, sd * 2.2, 3.6];
      let fx = (k ? -4 : 4), fz = 0;
      if (q.mv) { const [dx, dz] = OB.runFoot(q.ph + ((k + (sd > 0 ? 1 : 0)) % 2) * 0.5, MITE_RUN.A, 2.0, MITE_RUN.duty); fx += dx; fz = dz; }
      const foot = [fx, sd * 6.2, fz + 0.4], kn = ik(hip, foot, 3.8, 4.6, [0, sd * 0.3, 1]);
      p.cap(...hip, ...kn, 0.6, PAL.ironDk, { spec: true }); p.cap(...kn, ...foot, 0.45, PAL.iron, { r1: 0.2 });
    }
    p.tr(sp * 2.5, 0, (q.mv ? Math.abs(Math.sin(q.ph * TAU * 2)) * 0.4 : 0) + sp * 0.8);
    p.ell(0, 0, 4.2, 4.4, 3.8, 2.4, PAL.brass, { spec: true });
    p.ell(-0.5, 0, 5.0, 3.6, 3.2, 1.9, col, { spec: true });
    p.band(-0.5, 0, 5.0, 3.65, 3.25, 1.95, 1, -0.25, 0.25, sh(col, -0.4), { ol: false });
    p.ball(3.8, 0, 4.6, 0.75, "#ff4a2a", { emit: true }); p.glow(3.9, 0, 4.6, 1.8, "#ff5030", 0.5, { db: 20 });
    const open = at >= 0 ? (sp > 0.4 ? 0.05 : 0.7) : 0.35;
    for (const sd of [-1, 1]) p.cap(3.8, sd * 1.2, 3.6, 6.6, sd * (0.3 + open * 1.4), 3.4, 0.38, "#d8dce2", { r1: 0.1, spec: true });
    p.cap(-3.6, 0, 5.0, -5.4, 0, 6.0, 0.3, PAL.brassDk); p.ell(-5.8, 0, 6.2, 0.3, 1.3, 0.7, PAL.brass, { spec: true });   // its wind-up key
    if (q.aim) p.mark("muzzle", 6.8, 0, 3.4);
    p.pop();
    if (dead >= 0 && dead < 0.7) { const k = dead / 0.7; p.glow(0, 0, 4, 4 + k * 5, "#ffd890", 0.8 * (1 - k), { db: 80 }); debris(p, dead, 4, 5, 4, [PAL.brass, col]); }
  }
  OB.unit("mite", { draw: mite, sc: 1.0, top: 8, hit: 4, stride: OB.runStride(MITE_RUN.A, MITE_RUN.duty, 1.0), w: 16, weapons: { melee: "muzzle" },
    poses: { idle: { n: 2, dur: 1.2, loop: true }, walk: { n: 8, loop: true }, attack: { n: 3, dur: 0.3 }, death: { n: 4, dur: 0.6 } } });

  // ------------------------------------------------------------------ Steam Walker: armoured skirmisher (autocannon)
  // A round copper boiler-hull riding two piston legs: armour plates in the owner's colour round its waist, a glass
  // viewport with the goggled driver behind it, a smokestack and a pressure gauge, twin autocannons on side mounts
  // with brass ammunition drums and perforated cooling jackets. It fires on the move: the hull turns on its hips
  // toward the mark (e.turret) while the legs keep walking, and the guns fire in turn, one per shot (the variant says
  // which gun fires, the hull's turn and, on the move, the stride: "R"/"L" + "a<0..7>" + "m<0..3>"); each kicks back,
  // flashes and spits a spent case. death: the boiler bursts and the walker slumps forward onto its knees.
  // the Walker's long, slow tread: each foot reaches WALKER_A either side of the hip (stride 4 x A x sc)
  const WALKER_A = 9.5, WALKER_STRIDE = 4 * WALKER_A * 1.08;
  function walkerVar(e) {
    if (!e || !e.fireT) return "";
    const t = clock();
    if (e.fireT !== e._wfT) { e._wfT = e.fireT; e._wg = e._wg ? 0 : 1; }
    if (t - e.fireT > 900) return "";
    let v = e._wg ? "L" : "R";
    if (e.turret != null) { const a = ((Math.round((e.turret - e.face) / TAU * 8) % 8) + 8) % 8; if (a) v += "a" + a; }
    // (the stride from the ground it has been drawn covering, e.walk: the view's walk phase, in four steps)
    if (e.fl & 1) v += "m" + (Math.floor(((((e.walk || 0) / WALKER_STRIDE + (e.id || 0) * 0.13) % 1 + 1) % 1) * 4) % 4);
    return v;
  }
  function walkerLeg(p, sd, hz, ph, mv) {
    let fx = 0, fz = 0;
    if (mv) [fx, fz] = stepFoot(ph + (sd > 0 ? 0.5 : 0), WALKER_A, 4.6);
    const hip = [0, sd * 8.8, hz - 7], foot = [fx + 1, sd * 10.8, fz + 2.0];
    const knee = ik(hip, foot, 10.5, 11.5, [1, sd * 0.2, 0]);
    p.cap(...hip, ...knee, 2.7, PAL.ironDk, { spec: true });
    p.box(...lerp3(hip, knee, 0.45).map((v, i) => v + [0, sd * 1.6, 0][i]), 2.4, 0.5, 3.6, PAL.iron, { mat: { name: "iron", a: 0.5 }, bevel: true, dp: lerp3(hip, knee, 0.45).map((v, i) => v + [0, sd * 4, 0][i]) });   // thigh plate
    p.cap(...knee, ...foot, 2.0, PAL.iron, { spec: true });
    p.cap(hip[0] - 1.2, hip[1] + sd * 1.9, hip[2] - 1.2, (knee[0] + foot[0]) / 2 - 1.3, foot[1] + sd * 1.7, (knee[2] + foot[2]) / 2, 0.8, PAL.brass, { spec: true });   // hydraulic ram
    p.ball(...knee, 2.5, PAL.brass, { spec: true, mat: { name: "brass", a: 0.4 } });
    p.ball(...hip, 2.2, PAL.ironDk, { spec: true });
    // the foot: a heel and three splayed toes
    p.push(); p.tr(...foot); if (mv && fz > 0.4) p.ry(-0.3);
    p.box(-0.6, 0, -1.0, 3.0, 2.6, 1.0, PAL.ironDk, { mat: "iron", bevel: true });
    for (const t of [-1, 0, 1]) p.cap(1.6, t * 1.6, -1.2, 5.6, t * 2.8, -1.4, 0.75, PAL.iron, { r1: 0.5, spec: true });
    p.pop();
    if (mv && fz < 0.15 && stepFoot(ph + (sd > 0 ? 0.5 : 0), 1, 1)[0] > 0.6) p.glow(foot[0] - 2, foot[1], 2, 6, "#ffffff", 0.25, { db: -10 });   // steam as the foot lands
  }
  function walker(p, s) {
    const q = pose(s), col = s.col, v = s.v || "", dead = q.dead;
    const gun = v[0] === "L" ? -1 : 1, am = v.match(/a(\d)/), mm = v.match(/m(\d)/);
    const twist = am ? relYaw(s, +am[1] / 8 * TAU) : 0, mvA = q.aim && mm;                        // firing on the move
    const ph = mvA ? (+mm[1] / 4 + q.fire * 0.7) % 1 : q.ph, mv = q.mv || !!mvA;
    if (dead >= 0) { const k = sst(dead * 1.4); p.tr(2 * k, 0, -7 * k); p.ry(k * 0.42); }
    const bob = mv ? -Math.abs(Math.sin(ph * TAU)) * 1.4 : Math.sin(q.t * 2) * 0.25, hz = 25 + bob, roll = mv ? Math.sin(ph * TAU) * 0.05 : 0;
    for (const sd of [-1, 1]) walkerLeg(p, sd, hz, ph, mv);
    p.box(0, 0, hz - 8.5, 4.6, 8.4, 2.6, PAL.iron, { mat: { name: "iron", a: 0.5 }, bevel: true });   // pelvis
    p.vcyl(0, 0, hz - 6.2, hz - 4.8, 4.6, PAL.brassDk, { top: PAL.brass });          // the slewing ring
    p.push(); p.tr(0, 0, hz); p.rz(twist); p.rx(roll);
    const HC = [0, 0, 0], HR = 11.5;
    p.ball(...HC, HR, PAL.copper, { mat: { name: "copper", a: 0.5 }, spec: true });
    for (let i = 0; i < 12; i++) {                                                  // the owner's armour plates
      const a = i / 12 * TAU;
      if (Math.cos(a) > 0.86) continue;                                             // the viewport goes there
      p.push(); p.rz(a); p.tr(11.15, 0, -1.4); p.ry(0.12);
      p.box(0, 0, 0, 0.9, 2.7, 3.3, col, { dp: [14, 0, 0], decor: { e: (ctx, w, h) => OB.DECO.plate(ctx, w, h) }, bevel: true });
      p.pop();
    }
    p.band(...HC, HR + 0.1, HR + 0.1, HR + 0.1, 2, 3.5, 4.3, PAL.copperDk, { ol: false });
    p.band(...HC, HR + 0.1, HR + 0.1, HR + 0.1, 2, 8.4, 9.1, PAL.copperDk, { ol: false });
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, b = [Math.cos(a) * HR * 0.93, Math.sin(a) * HR * 0.93, 3.9]; p.ball(...b, 0.4, PAL.brassLt, { ol: false, dp: out(HC, b, 1.25) }); }
    // the boiler's firebox door at the back, glowing (and lighting round it at dusk and night)
    p.ell(-10.9, 0, -3.6, 0.5, 2.2, 1.4, "#ff8a3a", { emit: true, ol: "#2a1208", dp: [-13, 0, -3.6] });
    for (const y of [-1.1, 0, 1.1]) p.cap(-11.2, y, -4.8, -11.2, y, -2.4, 0.22, "#1a0c06", { ol: false, dp: [-13.2, y, -3.6] });
    if (dead < 0) p.light(-12.6, 0, -3.6, 28, "#ff8a3a", 0.55); else p.light(0, 0, 0, 44, "#ff8a3a", 0.8 * (1 - dead * 0.5));
    // the viewport: a brass bezel, the goggled driver behind the glass
    p.ell(8.6, 0, 2.4, 2.4, 4.6, 3.8, PAL.brassDk, { spec: true, dp: [12, 0, 2.4] });
    p.ball(8.4, 0, 2.0, 1.7, PAL.skin, { dp: [12.5, 0, 2.2] });
    p.ell(9.6, 0, 2.6, 0.5, 1.6, 0.6, PAL.brass, { dp: [12.6, 0, 2.4], flat: true });
    glass(p, 9.6, 0, 2.3, 2.3, 4.1, 3.3, { a: 0.55, dp: [13, 0, 2.4] });
    p.glow(10.8, -1.2, 3.4, 2.4, "#ffffff", 0.35, { db: 2 });
    // twin autocannons, one fires per shot (f 0 the flash; the other gun stays still)
    for (const sd of [-1, 1]) {
      const firing = q.aim && sd === gun, ph2 = firing ? q.fire : 9, kick = ph2 < 0.35 ? (1 - ph2 / 0.35) * 2.4 : 0;
      const y = sd * 12.6, z = -1.4;
      p.box(1.5, y, z, 4.4, 2.4, 2.8, PAL.copper, { dp: [1.5, sd * 15, z], mat: { name: "copper", a: 0.4 }, bevel: true, decor: { t: (ctx, w, h) => OB.DECO.rivets(ctx, 1, 1, w - 1, 2.2), f: (ctx, w, h) => OB.DECO.plate(ctx, w, h) } });
      p.cap(-1.0, y, z + 3.6, -1.0, y + sd * 1.2, z + 3.6, 2.2, PAL.brass, { spec: true, dp: [-1, sd * 15, z + 3] });   // the ammunition drum
      p.cap(4 - kick, y, z, 13 - kick, y, z, 1.7, "#4a4c52", { dp: [9, sd * 14.5, z], spec: true });   // cooling jacket
      for (let i = 0; i < 4; i++) p.cap(5.5 + i * 2 - kick, y, z, 5.9 + i * 2 - kick, y, z, 1.75, "#1a1b1e", { ol: false, dp: [9, sd * 14.6, z] });
      p.cap(13 - kick, y, z, 18 - kick, y, z, 1.05, PAL.ironDk, { dp: [15, sd * 14, z], spec: true });
      p.cap(17.5 - kick, y, z, 19.6 - kick, y, z, 1.6, PAL.iron, { dp: [18.5, sd * 14, z], butt: true });
      if (firing) p.mark("muzzle", 19.8, y, z);
      if (firing && ph2 < 0.3) { p.flash(19.8 - kick, y, z, 1, 0, 0, 2.8, 1 - ph2 / 0.3); p.flash(19.2 - kick, y, z, 0, sd, 0.3, 1.2, 1 - ph2 / 0.3); }
      if (firing && ph2 < 0.5) { const k = ph2 / 0.5; p.cap(2 - k * 2, y + sd * (2.6 + k * 6), z + 2 + Math.sin(k * Math.PI) * 5, 2.6 - k * 2, y + sd * (2.6 + k * 6), z + 2.2 + Math.sin(k * Math.PI) * 5, 0.45, PAL.brassLt, { spec: true }); }   // a spent case
    }
    // smokestack with a brass collar, the pressure gauge and a whistle
    p.vcyl(-7.6, 0, 6, 15, 2.3, PAL.ironDk, { top: "#111", spec: true });
    p.vcyl(-7.6, 0, 12.5, 13.6, 2.75, PAL.brass, { top: PAL.brassLt, spec: true });
    p.vcyl(-7.6, 0, 14.6, 15.4, 2.6, PAL.ironDk, { top: "#0a0a0a" });
    { const g = [-2.4, 5.0, 10.0]; p.ell(...g, 1.9, 0.4, 1.9, PAL.brass, { spec: true, dp: out(HC, g, 1.3) }); p.ell(g[0] + 0.1, g[1] + 0.35, g[2], 1.5, 0.12, 1.5, "#e8e2cf", { flat: true, ol: false, dp: out(HC, g, 1.4) }); }
    p.cap(-4, -4.5, 9.4, -4, -4.5, 12.2, 0.5, PAL.brassLt, { spec: true });
    if (dead >= 0) { wreckFire(p, dead, 0, 0, 4, 7); debris(p, dead, 6, 12, 2, [col, PAL.copper, PAL.brass]); }
    p.pop();
    p.puffs(-7.6, 0, hz + 16, q.t + (q.aim ? q.fire : 0), 3, { dark: true, rise: 14, size: 1.6, drift: 6, rate: mv ? 0.9 : 0.5 });   // coal smoke
  }
  OB.unit("walker", { draw: walker, sc: 1.08, top: 40, hit: 24, stride: WALKER_STRIDE, w: 36, box: { up: 9 }, variant: walkerVar, weapons: { autocannon: "muzzle" },
    poses: { idle: { n: 4, dur: 2.4, loop: true }, walk: { n: 12, loop: true }, attack: { n: 4, dur: 0.4 }, death: { n: 6, dur: 0.9 } } });

  // ------------------------------------------------------------------ Ironclad: main battle tank (cannon, turret)
  // A riveted land-ironclad, drawn at 1.3 times its modelled size (IC_SC) with detail to match: two heavy tracks of
  // linked plates running over six road wheels with bolted hubs, return rollers, a toothed drive sprocket behind and
  // an idler in front, under iron fenders striped in the owner's colour with mudguards at both ends; a sloped glacis
  // with two caged headlamps, the driver's visor under its hood, vision blocks and tow hooks; a riveted deck with plate
  // seams, an engine hatch and grilles, a toolbox, spare track links, a pick and a shovel strapped to the fenders and a
  // tow cable; twin exhausts behind in perforated heat shields with spark arresters, and the firebox glowing through
  // its grate between red tail lamps; a pennant on the aerial. The domed brass turret has two rows of rivets, the
  // owner's band, a rounded bolted mantlet with a coaxial gun, a periscope, a steam whistle, a stowage bin behind and
  // a commander in a cupola ringed with vision blocks; a long gun with a recoil sleeve and a muzzle brake.
  // The turret turns on its own (its angle to the hull in s.v, 16 steps, each a baked variant); attack: the gun
  // slams back on the shot with a flash and a smoke ring and runs out again; death: the ammunition goes up, the
  // turret is blown into the air and the hull burns.
  const IC_SC = 1.3;
  // a wheel painted on a track's side: dark tyre, steel rim, a dished disc with n bolts turned by a, a brass hub
  function wheelArt(ctx, x, y, r, a, n) {
    ctx.fillStyle = "#121214"; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = "#5a5a62"; ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, TAU); ctx.fill();
    ctx.fillStyle = "#3a3a42"; ctx.beginPath(); ctx.arc(x + r * 0.08, y + r * 0.08, r * 0.62, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.beginPath(); ctx.arc(x, y, r * 0.8, Math.PI * 1.05, Math.PI * 1.6); ctx.arc(x, y, r * 0.62, Math.PI * 1.6, Math.PI * 1.05, true); ctx.fill();
    ctx.fillStyle = "#a8aab2"; for (let i = 0; i < n; i++) { const b = a + i / n * TAU; ctx.beginPath(); ctx.arc(x + Math.cos(b) * r * 0.45, y + Math.sin(b) * r * 0.45, Math.max(0.22, r * 0.09), 0, TAU); ctx.fill(); }
    ctx.fillStyle = PAL.brassDk; ctx.beginPath(); ctx.arc(x, y, r * 0.26, 0, TAU); ctx.fill();
    ctx.fillStyle = PAL.brassLt; ctx.beginPath(); ctx.arc(x - r * 0.07, y - r * 0.07, r * 0.11, 0, TAU); ctx.fill();
  }
  // a track's outer side (fwd: x runs from the rear to the front): the upper and lower runs of linked plates with
  // their pins, the drive sprocket's teeth behind and the idler in front, six road wheels on bogie arms, two return
  // rollers under the upper run; the links and wheels turn with off
  function trackSide(ctx, w, h, off, fwd, pass) {
    if (pass) return;
    const sh = fwd ? off : -off, rot = (fwd ? 1 : -1) * off * 0.45;
    ctx.fillStyle = "#1c1c20"; ctx.fillRect(0, 0, w, h);
    for (const y0 of [0, h - 1.7]) {                                   // the runs of track plates, pins between them
      ctx.fillStyle = "#3a3a42"; for (let x = sh % 2.6 - 2.6; x < w + 2.6; x += 2.6) ctx.fillRect(x, y0, 2.1, 1.7);
      ctx.fillStyle = "#5a5a64"; for (let x = sh % 2.6 - 2.6; x < w + 2.6; x += 2.6) ctx.fillRect(x + 0.2, y0 + (y0 ? 1.2 : 0.1), 1.7, 0.4);
      ctx.fillStyle = "#0e0e10"; for (let x = sh % 2.6 - 2.6; x < w + 2.6; x += 2.6) ctx.fillRect(x + 2.1, y0, 0.5, 1.7);
    }
    const rear = fwd ? 3.4 : w - 3.4, front = fwd ? w - 3.2 : 3.2, wy = h * 0.58;
    // the drive sprocket: a toothed ring
    ctx.fillStyle = "#2c2c32"; for (let i = 0; i < 10; i++) { const b = rot * 1.4 + i / 10 * TAU; ctx.save(); ctx.translate(rear + Math.cos(b) * 3.15, wy - 0.3 + Math.sin(b) * 3.15); ctx.rotate(b); ctx.fillRect(-0.5, -0.45, 1.0, 0.9); ctx.restore(); }
    wheelArt(ctx, rear, wy - 0.3, 2.9, rot * 1.4, 6);
    wheelArt(ctx, front, wy - 0.4, 2.7, rot * 1.5, 5);
    // bogie arms, the six road wheels, the return rollers
    ctx.strokeStyle = "#2e2e34"; ctx.lineWidth = 0.9;
    const xs = Array.from({ length: 6 }, (_, i) => 7.6 + i * (w - 15.2) / 5);
    for (let i = 0; i < 6; i += 2) { ctx.beginPath(); ctx.moveTo(xs[i], wy); ctx.lineTo((xs[i] + xs[i + 1]) / 2, h * 0.3); ctx.lineTo(xs[i + 1], wy); ctx.stroke(); ctx.fillStyle = "#46464e"; ctx.beginPath(); ctx.arc((xs[i] + xs[i + 1]) / 2, h * 0.3, 0.8, 0, TAU); ctx.fill(); }
    for (const x of xs) wheelArt(ctx, x, wy + 0.3, 2.55, rot * 1.6, 5);
    for (const x of [xs[1] + (xs[2] - xs[1]) / 2, xs[3] + (xs[4] - xs[3]) / 2]) { ctx.fillStyle = "#4a4a52"; ctx.beginPath(); ctx.arc(x, 2.6, 0.95, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.brassDk; ctx.beginPath(); ctx.arc(x, 2.6, 0.35, 0, TAU); ctx.fill(); }
  }
  // the deck: plate seams, rivet rows round the edges and along the seams, the engine grilles and the hatch over the
  // engine with its hinges and grab handle, a brass filler cap, lifting eyes at the corners
  function hullTop(ctx, w, h, pass) {
    if (pass) return;
    ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(0, 0, w, 1.2);
    ctx.strokeStyle = "rgba(0,0,0,.32)"; ctx.lineWidth = 0.4;
    for (const x of [w * 0.36, w * 0.68]) { ctx.beginPath(); ctx.moveTo(x, 0.8); ctx.lineTo(x, h - 0.8); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0.8, h / 2); ctx.lineTo(w * 0.36, h / 2); ctx.stroke();
    ctx.fillStyle = "#c0c2c8";
    for (let x = 2.6; x < w - 1.5; x += 2.6) for (const y of [1.3, h - 1.3]) { ctx.beginPath(); ctx.arc(x, y, 0.36, 0, TAU); ctx.fill(); }
    for (const x of [w * 0.36, w * 0.68]) for (let y = 3.2; y < h - 2.5; y += 2.4) { ctx.beginPath(); ctx.arc(x - 0.7, y, 0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x + 0.7, y, 0.3, 0, TAU); ctx.fill(); }
    // the engine grilles (rear) and their bars
    for (const y of [h * 0.27, h * 0.73]) {
      ctx.fillStyle = "#151517"; ctx.fillRect(2.2, y - 2.2, 6.4, 4.4);
      ctx.fillStyle = "rgba(190,190,200,.45)"; for (let i = 0; i < 6; i++) ctx.fillRect(2.6 + i * 1.05, y - 2.0, 0.45, 4.0);
      ctx.strokeStyle = "#5a5a62"; ctx.lineWidth = 0.4; ctx.strokeRect(2.2, y - 2.2, 6.4, 4.4);
    }
    // the engine hatch, hinged on its rear edge, a grab handle
    ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(10.4, h / 2 - 3.6, 6.8, 7.2);
    ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 0.45; ctx.strokeRect(10.4, h / 2 - 3.6, 6.8, 7.2);
    ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.beginPath(); ctx.moveTo(10.6, h / 2 - 3.4); ctx.lineTo(17, h / 2 - 3.4); ctx.stroke();
    ctx.fillStyle = "#2a2a2e"; for (const y of [h / 2 - 2.4, h / 2 + 1.6]) ctx.fillRect(9.8, y, 1.2, 0.8);
    ctx.strokeStyle = PAL.brassDk; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(16.3, h / 2 - 1.2); ctx.lineTo(16.9, h / 2 - 1.2); ctx.lineTo(16.9, h / 2 + 1.2); ctx.lineTo(16.3, h / 2 + 1.2); ctx.stroke();
    ctx.fillStyle = PAL.brass; ctx.beginPath(); ctx.arc(w * 0.52, h * 0.82, 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = PAL.brassDk; ctx.beginPath(); ctx.arc(w * 0.52, h * 0.82, 0.45, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#7a7c84"; ctx.lineWidth = 0.4; for (const [x, y] of [[1.6, 2.6], [w - 1.6, 2.6], [1.6, h - 2.6], [w - 1.6, h - 2.6]]) { ctx.beginPath(); ctx.arc(x, y, 0.6, 0, TAU); ctx.stroke(); }
  }
  // a hull side: two rows of rivets, a plate seam, a pistol port near the front (fwd: x runs rear to front)
  function hullSide(fwd) {
    return (ctx, w, h, pass) => {
      if (pass) return;
      ctx.fillStyle = "#b8bac0"; for (let x = 2.4; x < w - 1; x += 2.6) for (const y of [1.1, h - 1.1]) { ctx.beginPath(); ctx.arc(x, y, 0.36, 0, TAU); ctx.fill(); }
      const sx = fwd ? w * 0.55 : w * 0.45; ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(sx, 0.5, 0.4, h - 1);
      const px = fwd ? w * 0.82 : w * 0.18; ctx.fillStyle = "#2a2a2e"; ctx.beginPath(); ctx.arc(px, h / 2, 1.1, 0, TAU); ctx.fill(); ctx.fillStyle = "#0c0c0e"; ctx.fillRect(px - 0.6, h / 2 - 0.25, 1.2, 0.5);
    };
  }
  function hullRear(ctx, w, h, pass) {
    if (pass) return;
    ctx.fillStyle = "#b8bac0"; for (let x = 1.6; x < w - 1; x += 2.6) for (const y of [1.0, h - 1.0]) { ctx.beginPath(); ctx.arc(x, y, 0.36, 0, TAU); ctx.fill(); }
  }
  // the recoil through the attack pose (f 0 the shot, then the frames after it): the barrel slams back and runs out,
  // the turret kicks back on its ring and noses up, the hull rocks back on its tracks away from the aim, dips forward
  // and settles
  const IC_BARREL = [-7, -4.6, -2.0, -0.5, 0, 0], IC_TURRET = [-1.8, -0.7, -0.2, 0, 0, 0], IC_LIFT = [0.13, 0.05, 0.012, 0, 0, 0];
  const IC_ROCK = [0.075, -0.032, 0.012, -0.004, 0, 0], IC_SLIDE = [-1.2, -0.7, -0.25, -0.05, 0, 0];
  const tab = (T, f) => { const x = Math.max(0, Math.min(1, f)) * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)); return T[i] + (T[i + 1] - T[i]) * (x - i); };
  function ironclad(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, off = mv ? q.ph * 2.6 : 0, aim = relYaw(s, (+s.v || 0) / 16 * TAU), dead = q.dead;
    const hullC = hex(mix(PAL.iron, col, 0.07)), RIV = "#c0c2c8";
    if (dead >= 0) p.tr(0, 0, -1.5 * sst(dead));
    const fk = q.fire >= 0 && dead < 0 ? q.fire : -1;
    if (fk >= 0) {                                                                // the hull rocks about its rear track ends, along the aim
      const rock = tab(IC_ROCK, fk), sl = tab(IC_SLIDE, fk), back = rock > 0 ? -16 : 16;
      p.rz(aim); p.tr(sl, 0, 0); p.tr(back, 0, 0); p.ry(-rock); p.tr(-back, 0, 0); p.rz(-aim);
    }
    for (const sd of [-1, 1]) {
      p.box(0, sd * 11, 4.2, 20, 3.8, 4.2, "#2a2a2e", {
        decor: {
          f: sd > 0 ? (ctx, w, h, pass) => trackSide(ctx, w, h, off, true, pass) : null,
          b: sd < 0 ? (ctx, w, h, pass) => trackSide(ctx, w, h, off, false, pass) : null,
          e: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#1c1c20"; ctx.fillRect(0, 0, w, h); wheelArt(ctx, w / 2, h * 0.55, 2.7, off, 5); },
          w: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#1c1c20"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = "#2c2c32"; for (let i = 0; i < 10; i++) { const b = off + i / 10 * TAU; ctx.fillRect(w / 2 + Math.cos(b) * 3 - 0.4, h * 0.55 + Math.sin(b) * 3 - 0.4, 0.8, 0.8); } wheelArt(ctx, w / 2, h * 0.55, 2.8, off, 6); },
          t: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#3e3e46"; for (let x = -2.6 + (off % 2.6); x < w; x += 2.6) ctx.fillRect(x, 0, 2.0, h); ctx.fillStyle = "#56565e"; for (let x = -2.6 + (off % 2.6); x < w; x += 2.6) ctx.fillRect(x + 0.6, h / 2 - 0.5, 0.8, 1.0); },
        },
      });
      // the fender: iron with the owner's stripe along its outer edge between brass beads, rivets along it
      p.box(0, sd * 11, 9.0, 20.4, 4.4, 0.6, hullC, { bevel: true,
        decor: { t: (ctx, w, h, pass) => {
          if (pass) return;
          const y0 = sd > 0 ? h - 2.6 : 0;
          ctx.fillStyle = col; ctx.fillRect(0, y0, w, 2.6);
          ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fillRect(0, y0 + (sd > 0 ? 0 : 2.1), w, 0.5);
          ctx.fillStyle = PAL.brass; ctx.fillRect(0, sd > 0 ? y0 - 0.35 : y0 + 2.6, w, 0.35);
          ctx.fillStyle = "rgba(0,0,0,.25)"; for (let x = 6.8; x < w; x += 6.8) ctx.fillRect(x, 0, 0.5, h);
          OB.DECO.rivets(ctx, 1.4, sd > 0 ? 0.9 : h - 0.9, w - 1.4, 2.3, RIV);
        },
        f: (ctx, w, h, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); } }, b: (ctx, w, h, pass) => { if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); } } },
      });
      // the mudguards: the fender bent down over the idler in front and the sprocket behind
      for (const e of [-1, 1]) {
        const x0 = e * 20.4, x1 = e * 22.6;
        p.poly([[x0, sd * 6.6, 9.6], [x0, sd * 15.4, 9.6], [x1, sd * 15.4, 6.6], [x1, sd * 6.6, 6.6]], hullC, { bevel: true, decor: (ctx, pass) => { if (pass) return; ctx.fillStyle = col; ctx.fillRect(6.2, 0, 2.6, 4); }, frame: [[x0, sd * 6.6, 9.6], [0, sd, 0], [x1 - x0, 0, -3]], w: 8.8, h: 3.7 });
      }
    }
    // tools strapped to the fenders: a pick on the left, a shovel on the right, each held by two straps
    p.cap(-14, -12.2, 9.9, -2, -12.2, 9.9, 0.42, "#7a5530", { ol: "#3a2614" });
    p.cap(-13.4, -13.8, 9.9, -12.6, -10.6, 10.0, 0.55, PAL.ironDk, { spec: true, r1: 0.3 });
    p.cap(3, 12.0, 9.9, 13, 12.0, 9.9, 0.42, "#7a5530", { ol: "#3a2614" });
    p.box(14.6, 12.0, 9.9, 1.7, 1.25, 0.18, "#5a5c64", { spec: true, bevel: true });
    for (const [x, y] of [[-11, -12.2], [-5, -12.2], [5.5, 12.0], [10.5, 12.0]]) p.box(x, y, 9.95, 0.35, 0.9, 0.55, "#3a2a18", { ol: false });
    // the hull: plate seams, rivets, grilles and the engine hatch on the deck
    p.box(-1.5, 0, 11.6, 17, 7.2, 3.4, hullC, { mat: { name: "iron", a: 0.5 }, decor: { t: hullTop, f: hullSide(true), b: hullSide(false), w: hullRear }, bevel: true });
    // the glacis: riveted, the driver's visor (lit after dark) under its armoured hood, two vision blocks
    const glacis = { mat: { name: "iron", a: 0.5 }, decor: (ctx, pass) => {
      if (pass) { ctx.fillStyle = "rgba(255,220,150,.8)"; ctx.fillRect(4.8, 3.4, 5.0, 0.6); return; }
      ctx.fillStyle = "rgba(0,0,0,.32)"; for (let x = 1.5; x < 14.5; x += 2.2) { ctx.beginPath(); ctx.arc(x, 0.9, 0.36, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x, 7.3, 0.36, 0, TAU); ctx.fill(); }
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0.5, 5.4, 14, 0.35);
      ctx.fillStyle = "#1b1b1d"; ctx.fillRect(4.5, 3.0, 5.6, 1.4);
      for (const x of [2.0, 12.0]) { ctx.fillStyle = "#2a2a2e"; ctx.fillRect(x - 0.9, 2.6, 1.8, 1.4); ctx.fillStyle = "#6a8aa0"; ctx.fillRect(x - 0.6, 2.9, 1.2, 0.5); }
    }, frame: [[15.5, -7.2, 15], [0, 1, 0], [1, 0, -1.05]], w: 15, h: 8 };
    p.poly([[15.5, -7.2, 15], [15.5, 7.2, 15], [21, 6.6, 9.2], [21, -6.6, 9.2]], hullC, glacis);
    p.box(16.4, 0, 14.6, 0.9, 3.4, 0.5, hullC, { bevel: true, spec: true, dp: [18, 0, 14.6] });       // the visor's hood
    for (const sd of [-1, 1]) {
      p.poly([[15.5, sd * 7.2, 15], [21, sd * 6.6, 9.2], [15.5, sd * 7.2, 8.2]], hullC);
      // two small headlamps on the glacis in wire cages
      p.cap(19.6, sd * 5.2, 11.2, 20.4, sd * 5.2, 11.0, 0.8, PAL.brass, { spec: true, dp: [22, sd * 5.2, 11] });
      p.ell(20.5, sd * 5.2, 11.0, 0.22, 0.62, 0.62, "#fff2c8", { emit: true, ol: false, dp: [22.5, sd * 5.2, 11] });
      for (const dz of [-0.55, 0.55]) p.seg(19.8, sd * 5.2, 11.1 + dz, 21.0, sd * 5.2, 11.0 + dz * 0.8, "#2a2a2e", 0.18, { dp: [22.6, sd * 5.2, 11] });
      // tow hooks at the bow and the stern
      p.cap(21.4, sd * 4, 8.6, 22.4, sd * 4, 8.4, 0.5, PAL.ironDk, { spec: true });
      p.ell(22.6, sd * 4, 8.4, 0.25, 0.75, 0.75, PAL.brassDk, { dp: [23.4, sd * 4, 8.4] });
      p.cap(-18.6, sd * 5.4, 9.0, -19.8, sd * 5.4, 9.0, 0.5, PAL.ironDk, { spec: true });
      // twin exhausts behind: a perforated heat shield round each pipe, brass collars, the spark arrester on top
      p.cap(-18, sd * 4, 13.5, -20.5, sd * 4, 19, 1.3, PAL.ironDk, { spec: true });
      p.cap(-18.4, sd * 4, 14.4, -19.8, sd * 4, 17.4, 1.7, "#4a4a50", { spec: true, decor: null });
      for (let i = 0; i < 4; i++) { const k = i / 3, x = -18.5 - k * 1.2, z = 14.6 + k * 2.6; p.ball(x - 0.55, sd * (4 + 1.25), z, 0.28, "#16161a", { ol: false, flat: true }); }
      for (const z of [14.2, 17.6]) p.vcyl(-18.3 - (z - 14.2) * 0.42, sd * 4, z, z + 0.5, 1.55, PAL.brassDk, { top: false, spec: true });
      p.vcyl(-20.5, sd * 4, 18.4, 19.4, 1.5, PAL.brassDk, { top: "#111" });
      p.vcyl(-20.5, sd * 4, 19.4, 20.0, 1.9, PAL.ironDk, { top: "#2a2a2e", topDecor: (c, r) => { c.fillStyle = "#0a0a0a"; c.beginPath(); c.arc(0, 0, r * 0.55, 0, TAU); c.fill(); } });
    }
    // a toolbox with brass hasps and spare track links on the deck, a tow cable along the left
    p.box(-12, 5.6, 15.6, 3.0, 1.2, 0.9, "#4a3420", { mat: { name: "planks", a: 0.4 }, bevel: true, decor: { t: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = PAL.brass; ctx.fillRect(1.2, 0.2, 0.7, h - 0.4); ctx.fillRect(w - 1.9, 0.2, 0.7, h - 0.4); }, f: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = PAL.brassLt; ctx.fillRect(w / 2 - 0.4, 0.2, 0.8, 0.9); } } });
    for (let i = 0; i < 3; i++) p.box(8 + i * 2.4, -5.9, 15.4, 1.0, 1.0, 0.5, "#2a2a2e", { decor: { t: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#4a4a52"; ctx.fillRect(0.3, 0.3, w - 0.6, 0.6); ctx.fillStyle = "#6a6a72"; ctx.fillRect(w / 2 - 0.25, 0.3, 0.5, h - 0.6); } } });
    p.chain([[-17, -6.2, 15.1], [-12, -6.8, 15.3], [-7, -6.6, 15.2], [-2, -6.8, 15.3]], 0.4, 0.4, "#6a5a40", { ol: false });
    p.ell(-17.4, -6.2, 15.1, 0.9, 0.9, 0.35, "#5a4a30", { ol: "#2a2014" });                                  // the cable's eye
    p.cap(-14, -5.5, 15, -16, -5.5, 30, 0.3, "#222", { flat: true, ol: false });  // aerial and pennant
    p.cap(-14, -5.5, 15, -14.3, -5.5, 17, 0.7, PAL.brassDk, { spec: true });
    const wv = Math.sin(q.t * 5) * 1.2;
    p.poly([[-16, -5.5, 30], [-21.5, -5.5 + wv * 0.4, 29 + wv * 0.3], [-16, -5.5, 26.5]], col, { back: sh(col, -0.25) });
    p.puffs(-20.5, 0, 20, q.t, 2, { dark: true, rise: 10, size: 1.5, drift: 5, rate: mv ? 1.6 : 0.6 });
    // the firebox glowing through its grate in the rear plate between two red tail lamps, the headlamps' beams ahead
    // (dusk and night)
    p.box(-18.6, 0, 10.6, 0.15, 3.0, 1.3, "#ff8a3a", { emit: true, ol: "#2a1208", decor: { w: (ctx, w, h) => { ctx.fillStyle = "#1a0c06"; for (let x = 0.8; x < w; x += 1.4) ctx.fillRect(x, 0, 0.5, h); } } });
    for (const sd of [-1, 1]) p.box(-18.65, sd * 5.8, 12.6, 0.12, 0.55, 0.45, "#ff4030", { emit: true, ol: "#2a0a06" });
    if (dead < 0) {
      p.light(-20, 0, 10.6, 30, "#ff8a3a", 0.6);
      // two small headlamps, each its own narrow beam; the tail lamps a faint red
      for (const sd of [-1, 1]) p.light(21, sd * 5.2, 11, 11, "#fff0c8", 0.55, { night: true, cone: { yaw: 0, spread: 0.16, len: 52 } });
      for (const sd of [-1, 1]) p.light(-19, sd * 5.8, 12.6, 6, "#ff4030", 0.35, { night: true });
    } else p.light(0, 0, 16, 56, "#ff8a3a", 0.9 * (1 - dead * 0.4));
    // the turret (blown off in the death)
    p.push(); p.tr(2, 0, 15);
    if (dead >= 0) { const k = sst(dead * 1.2); p.tr(-k * 8, k * 4, Math.sin(k * Math.PI) * 22 + k * -2); p.rx(k * 1.4); p.ry(-k * 0.6); }
    p.rz(aim);
    if (fk >= 0) { p.tr(tab(IC_TURRET, fk), 0, 0); p.ry(-tab(IC_LIFT, fk)); }       // the turret's kick on its ring
    p.vcyl(0, 0, 0, 1.8, 8.6, PAL.brassDk, { top: false, decor: (ctx, at, pass) => { if (pass) return; for (let a = -1.5; a <= 1.5; a += 0.3) at(a, 1.2, (c) => { c.fillStyle = "#e8d6a8"; c.beginPath(); c.arc(0, 0, 0.28, 0, TAU); c.fill(); }); } });
    const rc = fk >= 0 ? tab(IC_BARREL, fk) : 0;
    // the stowage bin on the turret's back
    p.box(-8.8, 0, 4.0, 1.5, 4.2, 1.7, hullC, { bevel: true, mat: { name: "iron", a: 0.4 }, decor: { t: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, h * 0.3, w, 0.4); ctx.fillRect(0, h * 0.7, w, 0.4); }, w: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.0); } }, dp: [-11, 0, 4] });
    dome(p, 0, 0, 1.7, 8.2, 7.2, PAL.brass, { spec: true, mat: { name: "brass", a: 0.4 } });
    p.band(0, 0, 1.7, 8.25, 8.25, 7.25, 2, 0.6, 1.8, col, { ol: false });          // the owner's band
    p.band(0, 0, 1.7, 8.26, 8.26, 7.26, 2, 1.85, 2.15, PAL.brassLt, { ol: false });
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; p.ell(Math.cos(a) * 7.95, Math.sin(a) * 7.95, 3.4, 0.4, 0.4, 0.4, PAL.brassLt, { flat: true, ol: false, dp: [Math.cos(a) * 12, Math.sin(a) * 12, 3.4] }); }
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.3; p.ell(Math.cos(a) * 6.7, Math.sin(a) * 6.7, 5.9, 0.36, 0.36, 0.36, PAL.brassDk, { flat: true, ol: false, dp: [Math.cos(a) * 11, Math.sin(a) * 11, 6.4] }); }
    for (const sd of [-1, 1]) p.ell(1.5, sd * 6.0, 5.2, 1.8, 0.5, 0.7, "#1b1b1d", { flat: true, ol: false, dp: [1.5, sd * 9, 5.2] });   // vision slits
    for (const sd of [-1, 1]) p.cap(-3.5, sd * 6.5, 4.6, -1.5, sd * 6.5, 4.6, 0.35, PAL.brassDk, { ol: false, dp: [-2.5, sd * 10, 4.6] });   // grab rails
    // the mantlet: a rounded iron shield bolted across the gun, the coaxial gun beside the main one
    p.box(7.6, 0, 4.4, 1.8, 3.2, 2.7, PAL.brassDk, { dp: [10, 0, 4.4], bevel: true, spec: true });
    p.cap(9.2, -3.3, 4.5, 9.2, 3.3, 4.5, 2.6, PAL.ironDk, { spec: true, butt: true, dp: [11.5, 0, 4.5] });
    for (const [y, z] of [[-2.6, 6.2], [2.6, 6.2], [-2.6, 2.8], [2.6, 2.8], [0, 6.9]]) p.ball(11.4, y, z, 0.32, "#a8aab2", { ol: false, dp: [12.6, y, z] });
    p.cap(11, 2.0, 5.6, 14 + rc * 0.2, 2.0, 5.6, 0.38, "#1f1f22", { spec: true, dp: [13, 2.0, 5.6] });
    p.cap(9.5 + rc, 0, 4.6, 29 + rc, 0, 4.6, 1.45, "#2c2d32", { dp: [19, 0, 4.6], spec: true });
    p.cap(12 + rc, 0, 4.6, 16 + rc, 0, 4.6, 1.75, "#3a3b42", { dp: [14, 0, 4.6] });   // the recoil sleeve
    for (const x of [16.5, 22.5]) p.cap(x + rc, 0, 4.6, x + 0.7 + rc, 0, 4.6, 1.6, PAL.brassDk, { ol: false, dp: [x + 1, 0, 4.6] });   // barrel bands
    p.box(28.5 + rc, 0, 4.6, 2.2, 2.0, 2.0, PAL.ironDk, { dp: [29, 0, 4.6], decor: { t: (ctx, w, h) => { ctx.fillStyle = "#000"; ctx.fillRect(1.2, 0, 0.7, h); ctx.fillRect(2.6, 0, 0.7, h); }, f: (ctx, w, h) => { ctx.fillStyle = "#000"; ctx.fillRect(1.2, 0, 0.7, h); ctx.fillRect(2.6, 0, 0.7, h); }, b: (ctx, w, h) => { ctx.fillStyle = "#000"; ctx.fillRect(1.2, 0, 0.7, h); ctx.fillRect(2.6, 0, 0.7, h); } } });
    if (dead < 0) p.mark("muzzle", 31, 0, 4.6);
    if (q.fire >= 0 && q.fire < 0.3) {
      const k = 1 - q.fire / 0.3;
      p.flash(31 + rc, 0, 4.6, 1, 0, 0, 4.4, k); p.glow(31, 0, 4.6, 11, "#ffb347", 0.6 * k, { db: 80 });
      for (const sd of [-1, 1]) p.flash(29 + rc, sd * 1.5, 4.6, 0, sd, 0, 2.2, k);  // the muzzle brake's side jets
    }
    if (q.fire >= 0) for (let i = 0; i < 6; i++) {                                    // a ring of smoke rolling out
      const a = i / 6 * TAU, r = 2 + q.fire * 6, c = [32 + q.fire * 6, Math.cos(a) * r, 4.6 + Math.sin(a) * r * 0.8 + q.fire * 3];
      p.at(...c, (ctx) => { ctx.fillStyle = `rgba(210,206,198,${0.45 * (1 - q.fire)})`; ctx.beginPath(); ctx.arc(0, 0, 1.8 + q.fire * 2.5, 0, TAU); ctx.fill(); }, { db: 70 });
    }
    // the periscope on the roof, glass toward the gun; a steam whistle behind
    p.box(3.6, 3.0, 8.1, 1.0, 0.8, 0.9, PAL.ironDk, { bevel: true, spec: true, db: 3, decor: { e: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#8ab8d0"; ctx.fillRect(0.2, 0.2, w - 0.4, h * 0.45); ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.fillRect(0.3, 0.25, w * 0.3, 0.3); } } });
    p.vcyl(3.6, 3.0, 7.0, 7.3, 1.2, PAL.brassDk, { top: PAL.brass, db: 2.5 });
    p.cap(-4.6, 3.6, 6.4, -4.6, 3.6, 8.6, 0.42, PAL.brass, { spec: true, db: 3 });
    p.ell(-4.6, 3.6, 8.9, 0.6, 0.6, 0.45, PAL.brassLt, { spec: true, db: 3.2 });
    // the commander in his cupola (ringed with vision blocks), cap and goggles (down in a fight), the hatch lid
    p.vcyl(-2.5, -2.5, 7.6, 9.2, 2.6, PAL.brassDk, { top: PAL.ironDk, db: 3, decor: (ctx, at, pass) => { if (pass) return; for (const a of [-1.1, -0.35, 0.4, 1.15]) at(a, 9.0, (c) => { c.fillStyle = "#1b1b1d"; c.fillRect(-0.55, 0.2, 1.1, 0.7); c.fillStyle = "rgba(140,180,200,.7)"; c.fillRect(-0.4, 0.3, 0.8, 0.25); }); } });
    if (!q.aim && dead < 0) { p.ball(-2.5, -2.5, 10.4, 1.6, PAL.skin, { db: 4 }); dome(p, -2.5, -2.5, 10.8, 1.75, 1.3, "#5a3a22", { db: 5 }); p.ell(-1.2, -2.5, 10.9, 0.5, 1.2, 0.5, PAL.brass, { flat: true, db: 6 }); p.ell(-2.6, -2.5, 9.5, 2.0, 2.1, 0.9, "#3a2c1e", { db: 3.5 }); }
    p.poly([[-5.0, -2.5, 9.2], [-5.0, -5.0, 9.6], [-6.2, -4.2, 12.0], [-6.2, -0.8, 11.6]], PAL.brassDk, { db: 2 });
    p.pop();
    if (dead >= 0) { wreckFire(p, dead, 0, 0, 16, 9); debris(p, dead, 7, 16, 12, [col, PAL.brass, PAL.ironDk]); }
  }
  OB.unit("ironclad", { draw: ironclad, sc: IC_SC, top: 30, hit: 12, stride: 16 * IC_SC, w: 46, box: { up: 27 },
    // the turret's angle to the hull, quantised to 16 steps (each one a baked variant)
    variant: (e) => e.turret == null ? 0 : ((Math.round((e.turret - e.face) / TAU * 16) % 16) + 16) % 16,
    poses: { idle: { n: 2, dur: 2, loop: true }, walk: { n: 4, loop: true }, attack: { n: 6, dur: 0.75 }, death: { n: 6, dur: 1.0 } } });

  // ------------------------------------------------------------------ Siege Mortar: siege, range 11 (mortar, lobbed)
  // A squat artillery walker on two heavy piston legs: a riveted iron hull with armour plates in the owner's colour
  // on its flanks, a copper boiler and smokestack behind, and a great banded siege gun on trunnions along its spine,
  // a brass breech and a slotted muzzle brake. On the march the gun lies low; in a fight (and for Attack Ground) it
  // is cranked up steeply for the high arc. attack (f 0 the shell leaves the marked muzzle; the game lobs it): the
  // walker squats on the blast, the barrel slams back along its axis, fire and smoke burst from the brake and steam
  // vents from the knees and the safety valve; it eases back and holds the elevation until the next shot.
  // death: the legs buckle and the boiler bursts.
  const MORTAR_A = 8;                                     // (its step's reach: stride 4 x A)
  function mortar(p, s) {
    const q = pose(s), mv = q.mv, col = s.col, dead = q.dead, fk = q.aim ? q.fire : -1;
    const blast = fk >= 0 ? Math.max(0, 1 - fk * 3.2) : 0, squat = fk >= 0 ? Math.sin(Math.min(1, fk * 2.5) * Math.PI) * 2.2 + blast * 0.6 : 0;
    if (dead >= 0) { const k = sst(dead * 1.3); p.tr(0, 0, -9 * k); p.ry(k * 0.3); p.rx(k * 0.12); }
    const bob = mv ? -Math.abs(Math.sin(q.ph * TAU)) * 1.6 : Math.sin(q.t * 1.6) * 0.2, hz = 19 + bob - squat;
    for (const sd of [-1, 1]) {                                                   // heavy legs, knees forward
      let fx = 0, fz = 0;
      if (mv) [fx, fz] = stepFoot(q.ph + (sd > 0 ? 0.5 : 0), MORTAR_A, 3.8);
      const hip = [-1, sd * 9.5, hz - 4], foot = [fx + 1.5, sd * 13.5, fz + 2.2], knee = ik(hip, foot, 9.0, 11.0, [1, sd * 0.3, 0.2]);
      p.cap(...hip, ...knee, 3.3, PAL.ironDk, { spec: true });
      p.cap(...knee, ...foot, 2.6, PAL.iron, { spec: true, mat: { name: "iron", a: 0.4 } });
      p.cap(hip[0] + 1.5, hip[1] + sd * 2.2, hip[2] - 1, (knee[0] + foot[0]) / 2 + 1.0, foot[1] + sd * 2.0, (knee[2] + foot[2]) / 2, 0.9, PAL.brass, { spec: true });
      p.ball(...knee, 3.0, PAL.brass, { spec: true, mat: { name: "brass", a: 0.4 } });
      p.push(); p.tr(...foot); if (mv && fz > 0.4) p.ry(-0.25);
      p.box(0.5, 0, -1.2, 5.8, 3.4, 1.2, PAL.ironDk, { mat: "iron", bevel: true, decor: { t: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(w * 0.25, h * 0.3, w * 0.5, h * 0.4); } } });
      for (const t of [-1, 0, 1]) p.cap(5.5, t * 2.0, -1.4, 7.8, t * 2.6, -1.8, 0.8, PAL.iron, { r1: 0.5 });
      p.pop();
      // steam hisses from the knee as each foot plants, and on every shot
      const plant = mv ? Math.max(0, stepFoot(q.ph + (sd > 0 ? 0.5 : 0), 1, 1)[0] - 0.6) * 2.5 : 0;
      if (plant > 0 || blast > 0) { const a = Math.max(plant, blast); p.glow(knee[0] - 1, knee[1] + sd * 3, knee[2], 3 + a * 4, "#ffffff", 0.4 * a, { db: 60 }); }
    }
    p.push(); p.tr(0, 0, hz); if (mv) p.rx(Math.sin(q.ph * TAU) * 0.04);
    // the hull, the owner's flank plates, the boiler and stack behind
    p.box(0, 0, 0, 10, 9, 4.0, PAL.iron, { mat: { name: "iron", a: 0.5 }, bevel: true, ao: 0.3, decor: { t: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, 2.6); ctx.fillRect(0, h - 2.6, w, 2.6); ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(0, 2.6, w, 0.4); ctx.fillRect(0, h - 3.0, w, 0.4); OB.DECO.rivets(ctx, 1.5, 1.2, w - 1.5, 3, "#e8d6a8"); OB.DECO.rivets(ctx, 1.5, h - 1.2, w - 1.5, 3, "#e8d6a8"); }, e: (ctx, w, h) => OB.DECO.plate(ctx, w, h) } });
    for (const sd of [-1, 1]) p.box(-0.5, sd * 9.4, 0.2, 8.8, 0.7, 3.4, col, { bevel: true, mat: { name: "iron", a: 0.25 }, decor: { f: (ctx, w, h) => { OB.DECO.plate(ctx, w, h); OB.DECO.rivets(ctx, 2, h - 1.2, w - 2, 3, "#e8d6a8"); }, b: (ctx, w, h) => { OB.DECO.plate(ctx, w, h); OB.DECO.rivets(ctx, 2, h - 1.2, w - 2, 3, "#e8d6a8"); } } });
    p.cap(-12.5, -6.5, 3.6, -12.5, 6.5, 3.6, 5.0, PAL.copper, { spec: true, mat: { name: "copper", a: 0.5 } });
    for (const y of [-4, 0, 4]) p.cap(-12.5, y - 0.3, 3.6, -12.5, y + 0.3, 3.6, 5.25, PAL.copperDk, { ol: false });
    p.vcyl(-13.5, -4.5, 7.5, 15.5, 1.9, PAL.ironDk, { top: "#0a0a0a", spec: true });
    p.vcyl(-13.5, -4.5, 13.5, 14.4, 2.3, PAL.brass, { top: PAL.brassLt });
    p.vcyl(-9.0, 4.5, 7.5, 9.0, 1.2, PAL.brass, { top: "#e8e2cf" });               // pressure gauge
    if (blast > 0 || (fk >= 0 && fk < 0.6)) { const a = fk < 0 ? 0 : Math.max(0, 1 - fk / 0.6); p.glow(-9.5, -5, 12 + (1 - a) * 6, 4 + (1 - a) * 5, "#ffffff", 0.45 * a, { db: 70 }); }   // the safety valve lifts
    // the gun: trunnions on two brackets, elevation e (low on the march, steep in a fight), recoiling along its bore
    const elev = q.aim ? 0.95 : mv ? 0.12 : 0.22, rec = fk >= 0 ? -6.5 * blast - (fk < 0.5 ? 1.5 * (1 - fk * 2) : 0) : 0;
    for (const sd of [-1, 1]) p.box(1.0, sd * 4.0, 5.6, 2.4, 0.8, 2.4, PAL.ironDk, { bevel: true, spec: true });
    p.push(); p.tr(1.0, 0, 6.6); p.ry(-elev);
    p.cap(0, -4.6, 0, 0, 4.6, 0, 1.2, PAL.brassDk, { spec: true });                 // trunnion axle
    p.tr(rec, 0, 0);
    p.box(-4.5, 0, 0, 5.5, 3.6, 3.2, PAL.brass, { spec: true, bevel: true, mat: { name: "brass", a: 0.45 }, decor: { t: (ctx, w, h) => OB.DECO.rivets(ctx, 1.5, 1.2, w - 1.5, 2.5, PAL.brassDk), f: (ctx, w, h) => OB.DECO.plate(ctx, w, h, PAL.brassDk), b: (ctx, w, h) => OB.DECO.plate(ctx, w, h, PAL.brassDk) } });
    p.cap(-10.4, 0, 0, -9.6, 0, 0, 2.4, PAL.brassDk, { butt: true });               // the breech block
    p.cap(0.5, 0, 0, 24, 0, 0, 2.8, "#3c3d43", { r1: 2.3, spec: true });
    for (const x of [4, 10, 16, 21]) p.cap(x, 0, 0, x + 1.2, 0, 0, 3.0 - x * 0.025, PAL.brassDk, { ol: false });
    p.cap(23.5, 0, 0, 28, 0, 0, 3.0, PAL.ironDk, { butt: true, spec: true });
    for (const x of [24.8, 26.6]) p.cap(x, 0, 0, x + 0.6, 0, 0, 3.06, "#0b0b0c", { ol: false });   // the brake's slots
    p.ell(28.05, 0, 0, 0.1, 2.0, 2.0, "#0a0806", { flat: "#0a0806", ol: false, dp: [30, 0, 0] });
    if (q.aim && dead < 0) p.mark("muzzle", 28.4, 0, 0);
    if (fk >= 0 && fk < 0.3) {                                                    // the blast: up the bore and out of the brake's slots
      const k = 1 - fk / 0.3;
      p.flash(28.4, 0, 0, 1, 0, 0, 5.0, k);
      p.glow(30, 0, 0, 14 * k + 4, "#ffb050", 0.55 * k, { db: 120 });
      for (const sd of [-1, 1]) for (const x of [25, 27]) p.flash(x, sd * 3, 0, 0, sd, 0.2, 2.6, k);
    }
    if (fk >= 0) for (let i = 0; i < 5; i++) {                                     // the cloud of gun smoke
      const k = fk, c = [29 + i * 2.2 + k * 8, Math.sin(i * 2.1) * (2 + k * 5), Math.cos(i * 1.7) * 1.5 + k * 6];
      p.at(...c, (ctx) => { ctx.fillStyle = `rgba(200,196,188,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(0, 0, 2.5 + k * 6 + i * 0.5, 0, TAU); ctx.fill(); }, { db: 110 });
    }
    p.pop();
    if (dead >= 0) { wreckFire(p, dead, -10, 0, 4, 8); debris(p, dead, 7, 14, 4, [col, PAL.copper, PAL.ironDk]); }
    p.pop();
    p.puffs(-13.5, -4.5, hz + 16, q.t + (fk > 0 ? fk : 0), 2, { dark: true, rise: 14, size: 1.8, drift: 6, rate: 0.6 });
  }
  OB.unit("mortar", { draw: mortar, sc: 1.0, top: 38, hit: 18, stride: 4 * MORTAR_A, w: 40, box: { up: 28 },
    poses: { idle: { n: 4, dur: 2.6, loop: true }, walk: { n: 12, loop: true }, attack: { n: 6, dur: 1.2 }, death: { n: 6, dur: 1.0 } } });

  // ---------------------------------------------------------------- aircraft kit
  // a propeller turning about the local x axis at (x, y, z): a pale disc of blur and n blades at angle a
  function prop(p, x, y, z, r, a, n, o) {
    o = o || {};
    p.push(); p.tr(x, y, z);
    p.ell(0, 0, 0, 0.2, r, r, "#e8e4dc", { flat: `rgba(232,228,220,${o.fast ? 0.26 : 0.14})`, ol: "rgba(40,30,20,.12)", sa: 0.1, db: o.db == null ? 1 : o.db });
    for (let i = 0; i < n; i++) { const b = a + i / n * TAU; p.cap(0, 0, 0, 0, Math.cos(b) * r, Math.sin(b) * r, 0.55, "#3c2e20", { flat: `rgba(48,36,24,${o.fast ? 0.45 : 0.8})`, ol: false, r1: 0.4, db: (o.db || 1) + 0.1 }); }
    p.ball(0.3, 0, 0, Math.max(0.8, r * 0.16), PAL.brass, { spec: true, db: (o.db || 1) + 0.2 });
    p.pop();
  }
  // an aircraft going down (death f 0..1): it drops to the ground from its flying height `alt`, tipping and spinning
  function fallFrom(p, f, alt, spin, tip) { const k = f * f; p.tr(0, 0, -alt * k); p.rz(spin * f); p.rx(tip * sst(f * 1.4)); }
  // the rigging of an envelope: dark seams round it at intervals along x
  function ribs(p, c, r, xs, col) { for (const x of xs) p.band(...c, ...r, 0, x - 0.25, x + 0.25, col || "rgba(70,52,30,1)", { ol: false }); }

  // ------------------------------------------------------------------ Gyrocopter: air raider (mg; Sky Rockets)
  // A brass gyrocopter: an egg-shaped cab tinted with the owner's colour, a glass bubble with the goggled pilot and his
  // scarf in the owner's colour, stub wings with rocket racks (Sky Rockets), a machine gun under the nose, an engine
  // with exhaust stubs behind the cab, a long tail boom banded in the owner's colour with a fin and a tail rotor,
  // skids. Flies nose-down; the rotor is a loop of frames (pose fly). attack: the gun chatters (flashes, spent cases),
  // or, when the shot was a Sky Rocket (variant "r": the weapon of its latest shot), a rocket leaves the rack with a
  // puff of backblast. death: it spins down trailing smoke and crashes.
  function gyroVar(e) { return e && e.obW === "rocket" && e.fireT && clock() - e.fireT < 900 ? "r" : ""; }
  function gyro(p, s) {
    const q = pose(s), col = s.col, body = hex(mix(PAL.brass, col, 0.45)), spin = q.fly ? s.f * TAU / 3 : q.t * 26, dead = q.dead, rk = s.v === "r";
    if (dead >= 0) fallFrom(p, dead, 44, 7, 0.5);
    p.push(); p.ry(0.12);
    // tail boom, its owner's bands, the fin and the tail rotor
    p.cap(-5, 0, 0.6, -22, 0, 2.4, 1.6, PAL.brassDk, { r1: 0.95, spec: true });
    for (const x of [-11, -16]) p.cap(x, 0, 1.2 + (-x - 5) * 0.1, x - 2.4, 0, 1.4 + (-x - 5) * 0.1, 1.5, col, { r1: 1.3 });
    p.poly([[-19, 0, 2.2], [-23.5, 0, 2.6], [-24.5, 0, 8.5], [-21.5, 0, 7.5]], col, { back: sh(col, -0.2) });
    p.poly([[-20, -4, 2.6], [-23, -4, 2.8], [-23, 4, 2.8], [-20, 4, 2.6]], PAL.brassDk);
    prop(p, -22.5, 1.9, 5, 4.2, spin * 2, 2, { db: 2 });
    for (const sd of [-1, 1]) {                                                      // skids
      p.cap(7, sd * 5, -7.2, -7, sd * 5, -7.2, 0.7, PAL.ironDk);
      p.cap(7, sd * 5, -7.2, 9, sd * 5, -5.8, 0.7, PAL.ironDk);
      p.seg(3, sd * 5, -7, 2.5, sd * 3, -3, PAL.ironDk, 0.9); p.seg(-4, sd * 5, -7, -3.5, sd * 3, -3, PAL.ironDk, 0.9);
    }
    // stub wings and the rocket racks (Sky Rockets)
    for (const sd of [-1, 1]) {
      p.poly([[2, sd * 5.5, -0.5], [-3, sd * 5.5, -0.5], [-2.5, sd * 10.5, -1.0], [1, sd * 10.5, -1.0]], col, { back: sh(col, -0.3) });
      p.box(0.5, sd * 9.4, -2.4, 3.6, 1.5, 1.1, PAL.ironDk, { bevel: true, spec: true });
      for (const dy of [-0.7, 0.7]) {
        const fired = rk && sd > 0 && dy > 0 && q.aim && q.fire < 0.6;
        p.cap(-2.6, sd * 9.4 + dy, -2.4, 4.2, sd * 9.4 + dy, -2.4, 0.6, "#6a6c70");
        if (!fired) p.cap(4.2, sd * 9.4 + dy, -2.4, 5.6, sd * 9.4 + dy, -2.4, 0.6, "#b8321e", { r1: 0.1 });
      }
    }
    p.ell(0, 0, 0, 9, 6.4, 6.6, body, { mat: { name: "brass", a: 0.4 }, spec: true });   // the cab
    p.band(0, 0, 0, 9.05, 6.45, 6.65, 0, -4.2, -1.8, col, { ol: false });            // owner's band
    p.band(0, 0, 0, 9.08, 6.48, 6.68, 2, -2.2, -1.6, PAL.brassDk, { ol: false });
    for (let i = 0; i < 8; i++) { const a = (i / 8 - 0.5) * Math.PI, b = [Math.cos(a) * 8.9 - 0.4, Math.sin(a) * 6.3, -1.9]; if (Math.cos(a) > 0.2) p.ball(...b, 0.35, PAL.brassLt, { ol: false, dp: out([0, 0, 0], b, 1.3) }); }
    // the pilot: leather cap, brass goggles, a scarf in the owner's colour streaming back
    p.ball(1.5, 0, 3.4, 2.1, PAL.skin, { dp: [3, 0, 3] });
    p.ell(1.3, 0, 4.4, 2.2, 2.2, 1.4, "#5a3a22", { dp: [3, 0, 3.5] });
    p.ell(3.1, 0, 3.6, 0.6, 1.7, 0.7, PAL.brass, { dp: [3.5, 0, 3.6], flat: true });
    p.chain([[0.6, 1.4, 2.0], [-2.5, 2.6, 2.6], [-5.5, 2.2 + Math.sin(q.t * 9) * 0.8, 3.0]], 0.7, 0.35, col, { db: 1 });
    glass(p, 4.6, 0, 1.6, 4.4, 4.4, 4.2, { a: 0.45, dp: [7, 0, 2] });
    // the gun under the nose, its ammunition box; the engine and exhausts behind the cab
    p.box(6.2, 2.8, -3.0, 1.6, 1.1, 1.0, PAL.brassDk, { bevel: true });
    p.cap(8.0, 2.8, -3.4, 15.5, 2.8, -3.4, 0.85, PAL.ironDk, { dp: [12, 3, -3], spec: true });
    p.cap(13.8, 2.8, -3.4, 15.8, 2.8, -3.4, 1.05, "#2a2b30", { butt: true, dp: [14, 3, -3] });
    p.box(-5.5, 0, 3.2, 2.6, 3.4, 2.2, PAL.iron, { mat: { name: "iron", a: 0.4 }, bevel: true, decor: { t: (ctx, w, h) => { ctx.fillStyle = "rgba(0,0,0,.4)"; for (let i = 1; i < 6; i++) ctx.fillRect(1, i * h / 6, w - 2, 0.35); } } });
    for (const sd of [-1, 1]) p.cap(-7.5, sd * 3.0, 3.0, -9.5, sd * 3.6, 3.6, 0.55, PAL.brassDk, { spec: true });
    p.vcyl(-1.5, 0, 5.5, 8.5, 2.4, PAL.iron, { top: PAL.ironDk, spec: true });      // the rotor mast
    p.cap(0, 0, 5.5, 0, 0, 10.5, 0.9, PAL.brass, { spec: true });
    if (q.aim) { p.mark("muzzle", 16.2, 2.8, -3.4); p.mark("rocket", 5.8, 10.1, -2.4); }
    if (q.aim && !rk) {                                                               // the gun's burst
      const fr = Math.floor(q.fire * 3.99);
      if (fr % 2 === 0 && q.fire < 0.8) p.flash(16.2, 2.8, -3.4, 1, 0, -0.1, 2.0, 1 - q.fire * 0.8);
      if (q.fire < 0.8) for (let i = 0; i < 2; i++) { const k = (q.fire * 2 + i * 0.5) % 1; p.cap(7 - k * 3, 3.9 + k * 4, -3.8 - k * 6, 7.6 - k * 3, 3.9 + k * 4, -3.9 - k * 6, 0.35, PAL.brassLt, { ol: false }); }
    }
    if (q.aim && rk && q.fire < 0.5) {                                                // a Sky Rocket leaves the rack
      const k = 1 - q.fire / 0.5;
      p.flash(5.8, 10.1, -2.4, 1, 0, 0, 2.2, k);
      for (let i = 0; i < 4; i++) p.at(-3 - i * 2.6 - (1 - k) * 4, 10.1, -2.4 + i * 0.3, (ctx) => { ctx.fillStyle = `rgba(214,208,196,${0.55 * k})`; ctx.beginPath(); ctx.arc(0, 0, 1.4 + i * 0.8 + (1 - k) * 2, 0, TAU); ctx.fill(); }, { db: 50 });
    }
    // the main rotor
    p.push(); p.tr(0, 0, 10.6);
    p.ell(0, 0, 0, 21, 21, 0.2, "#e8e4dc", { flat: "rgba(232,228,220,.13)", ol: "rgba(40,30,20,.12)", sa: 0.1, db: 30 });
    for (let i = 0; i < 3; i++) {
      const a = spin + i / 3 * TAU;
      p.cap(0, 0, 0, Math.cos(a) * 20.5, Math.sin(a) * 20.5, 0, 0.75, "#3c2e20", { flat: "rgba(48,36,24,.78)", ol: false, db: 31, r1: 0.55 });
      p.cap(Math.cos(a) * 17, Math.sin(a) * 17, 0, Math.cos(a) * 20.5, Math.sin(a) * 20.5, 0, 0.8, col, { flat: true, ol: false, db: 31.5, r1: 0.6 });   // the blade tips in the owner's colour
    }
    p.ball(0, 0, 0.3, 1.5, PAL.brass, { db: 32, spec: true });
    p.pop();
    p.pop();
    if (dead >= 0) { p.glow(-4, 0, 4, 6 + dead * 4, "#ff8c30", 0.6 * (1 - dead * 0.5), { db: 90 }); p.puffs(-3, 0, 6, dead * 3, 4, { dark: true, rise: 20, size: 3 }); if (dead > 0.85) wreckFire(p, (dead - 0.85) / 0.15, 0, 0, 2, 7); }
  }
  OB.unit("gyro", { draw: gyro, sc: 1.1, top: 16, hit: 0, alt: 46, w: 30, variant: gyroVar, weapons: { mg: "muzzle", rocket: "rocket" },
    poses: { fly: { n: 3, dur: 0.12, loop: true }, idle: { n: 3, dur: 0.12, loop: true }, attack: { n: 4, dur: 0.35 }, death: { n: 6, dur: 1.0 } } });

  // ------------------------------------------------------------------ Transport Dirigible: carries 8 (Boost)
  // A long canvas envelope in a rigging net, two stripes in the owner's colour, cruciform tail fins in the owner's
  // colour, two pusher propellers on outriggers, and a timber-and-brass gondola with lit windows. Variants: the faces
  // of its passengers at the windows (cargo: "c0".."c4"), the belly hatch open with a rope ladder down while troops
  // board or climb out ("h": for a moment after the cargo changes), Boost ("b", fl & 1 << 28): the propellers a blur,
  // flames from the exhausts and a trail of steam. No weapon. death: the envelope tears and it falls burning.
  function dropVar(e) {
    if (!e) return "";
    const c = (e.fl >> 9) & 15, t = clock();
    if (e._cg == null) e._cg = c;
    else if (c !== e._cg) { e._cg = c; e._cgT = t; }
    return "c" + Math.min(4, Math.ceil(c / 2)) + (e._cgT && t - e._cgT < 1400 ? "h" : "") + (e.fl & (1 << 28) ? "b" : "");
  }
  function dropship(p, s) {
    const q = pose(s), col = s.col, v = s.v || "", dead = q.dead, boost = v.includes("b"), hatch = v.includes("h");
    const heads = +((v.match(/c(\d)/) || [0, 0])[1]), spin = s.f * TAU / 3;
    if (dead >= 0) fallFrom(p, dead, 46, 0.8, 0.35);
    p.push(); p.tr(0, 0, 14);
    const EC = [0, 0, 0], ER = [28, 12.5, 11.5], sag = dead >= 0 ? sst(dead * 1.5) : 0;
    if (sag) { p.sc(1, 1, 1 - sag * 0.45); p.rx(sag * 0.15); }
    // the tail fins (cruciform, the owner's colour with a dark trim)
    for (const [y, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const fin = [[-19, y * 4, z * 4], [-31, y * 13, z * 13], [-35, y * 13, z * 13], [-31, y * 3, z * 3]];
      p.poly(fin, col, { back: sh(col, -0.3), decor: null });
      p.cap(-31, y * 13, z * 13, -35, y * 13, z * 13, 0.45, sh(col, -0.5), { ol: false });
    }
    p.ell(...EC, ...ER, "#d8c8a0", { mat: { name: "fibre", a: 0.35 } });
    ribs(p, EC, ER.map((r) => r + 0.1), [-20, -12, -4, 4, 12, 20]);
    for (const x of [-8, 10]) p.band(...EC, ER[0] + 0.15, ER[1] + 0.15, ER[2] + 0.15, 0, x - 3, x + 3, col);   // the owner's stripes
    for (let i = -1; i <= 1; i++) p.band(...EC, ER[0] + 0.12, ER[1] + 0.12, ER[2] + 0.12, 1, i * 6.5 - 0.2, i * 6.5 + 0.2, "#6a5232", { ol: false });   // the net's long cords
    p.ell(26.5, 0, 0, 2.2, 3.4, 3.4, PAL.brass, { spec: true, dp: [30, 0, 0] });      // the nose cap
    // rigging down to the gondola
    for (const x of [-10, -2, 6, 12]) for (const sd of [-1, 1]) p.seg(x, sd * 8, -7, x * 0.6 + 2, sd * 4.4, -17.5, "#4a3a28", 0.35);
    // outriggers and pusher propellers (a blur under Boost, with exhaust flames)
    for (const sd of [-1, 1]) {
      p.cap(-14, sd * 9, -6, -21, sd * 15, -7, 0.6, PAL.brassDk);
      p.cap(-18, sd * 15, -7, -23, sd * 15, -7, 1.6, PAL.iron, { spec: true });
      prop(p, -23.6, sd * 15, -7, 6, spin * (boost ? 2 : 1) + sd, 3, { fast: boost, db: 3 });
      if (boost) { p.flash(-18, sd * 16.6, -6.4, -1, 0, 0.1, 1.6, 0.8); p.puffs(-26, sd * 15, -7, q.t * 3, 3, { rise: 4, size: 1.6, drift: -10, rate: 2 }); }
    }
    // the gondola: timber hull with brass trim, lit windows, passengers' faces, the hatch
    p.push(); p.tr(2, 0, -20.5);
    p.box(0, 0, 0, 9, 4.6, 2.8, "#6a4628", { mat: { name: "planks", a: 0.5 }, bevel: true, ao: 0.2,
      decor: { f: (ctx, w, h, pass) => { for (let i = 0; i < 4; i++) OB.DECO.win(ctx, 1.6 + i * 4.1, 0.9, 2.4, 2.4, pass, { square: true, frame: PAL.brass }); if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, h - 0.9, w, 0.9); } },
        b: (ctx, w, h, pass) => { for (let i = 0; i < 4; i++) OB.DECO.win(ctx, 1.6 + i * 4.1, 0.9, 2.4, 2.4, pass, { square: true, frame: PAL.brass }); if (!pass) { ctx.fillStyle = col; ctx.fillRect(0, h - 0.9, w, 0.9); } },
        t: (ctx, w, h) => { ctx.fillStyle = PAL.brassDk; ctx.fillRect(0, 0, w, 0.7); ctx.fillRect(0, h - 0.7, w, 0.7); } } });
    p.poly([[9, -4.6, 2.8], [9, 4.6, 2.8], [12.5, 2.8, 0.6], [12.5, -2.8, 0.6]], "#5a3a20", { mat: { name: "planks", a: 0.5 } });
    p.cap(11.4, 0, -0.6, 12.6, 0, -1.2, 0.95, PAL.brass, { spec: true, dp: [14, 0, -1] });                 // the searchlight
    p.ell(12.75, 0, -1.3, 0.2, 0.75, 0.75, "#fff4d8", { emit: true, ol: false, dp: [14.5, 0, -1.3] });
    if (dead < 0) p.light(0, 0, 0, 30, "#ffd890", 0.5, { night: true, glow: false });                   // the windows' glow
    p.poly([[9, -4.6, -2.8], [9, 4.6, -2.8], [12.5, 2.8, 0.6], [12.5, -2.8, 0.6]], "#4a3018");
    for (let i = 0; i < heads; i++) for (const sd of [-1, 1]) p.ball(-5.0 + i * 4.1, sd * 4.4, 0.6, 1.0, PAL.skin, { dp: [-5 + i * 4.1, sd * 6, 0.6], db: 0.5 });
    if (hatch) {
      p.poly([[-3, -1.8, -2.85], [-3, 1.8, -2.85], [-6, 1.8, -5.6], [-6, -1.8, -5.6]], "#3a2412", { back: "#2a1a0c" });
      p.box(0.5, 0, -2.9, 2.6, 1.8, 0.1, "#0c0805", { ol: false });
      for (const sd of [-1, 1]) p.seg(1, sd * 1.2, -2.9, 0.6 + Math.sin(q.t * 4) * 0.6, sd * 1.2, -24, "#c8a870", 0.6);
      for (let i = 1; i < 8; i++) p.seg(0.9, -1.2, -2.9 - i * 2.8, 0.9, 1.2, -2.9 - i * 2.8, "#c8a870", 0.5);
    }
    p.pop();
    p.pop();
    if (dead >= 0) { wreckFire(p, dead, -4, 0, 16, 12); if (dead > 0.85) wreckFire(p, (dead - 0.85) / 0.15, 0, 0, 2, 10); }
  }
  // a searchlight sweeping the ground ahead (dusk and night), from the lamp under the gondola's nose
  const sweep = (s, rate, amp) => Math.sin((s.now || 0) * rate + ((s.e && s.e.id) || 0) * 1.7) * amp;
  const alive = (s) => s.pose !== "death";
  OB.unit("dropship", { draw: dropship, sc: 1.0, top: 42, hit: 14, alt: 46, w: 42, variant: dropVar,
    lights: (s) => alive(s) ? [{ x: 15, y: 0, z: -7.5, r: 30, col: "#fff4d8", a: 0.85, night: true, cone: { yaw: sweep(s, 0.7, 0.7), spread: 0.26, len: 120 } }] : null,
    poses: { fly: { n: 3, dur: 0.15, loop: true }, idle: { n: 3, dur: 0.15, loop: true }, death: { n: 6, dur: 1.2 } } });

  // ------------------------------------------------------------------ Dreadnought Zeppelin: capital airship
  // An armoured iron-grey envelope, drawn at 1.3 times its modelled size (DN_SC) with detail to match: riveted plates
  // between longitudinal seams and ribs, three bands in the owner's colour, the owner's crest (a shield and gear in
  // brass) on both flanks and a brass name board by the nose, rigging from the envelope down to the gondola and the
  // engines; cruciform fins in the owner's colour with brass leading edges, ribs and rudder hinges, red and green
  // running lamps; four engine nacelles (two pushers astern, two on the flanks) on braced brass pylons, each with
  // cowling rings, a radiator, exhaust stubs and a four-bladed propeller; a two-deck command gondola: lit bridge
  // windows above, a gun deck with ports and barrels below, a railed roof and an open stern gallery, the owner's
  // stripe, a searchlight under the bridge; a chin cannon in a turret under the nose (attack: recoil, flash and smoke;
  // the shell leaves the marked muzzle), and, once the Flak Turret is researched (variant "f"), a dorsal turret with
  // twin barrels behind a shield in the owner's colour that swings onto aircraft on its own ("t<0..7>": its angle,
  // from the client's e.aaA, while it is shooting; "x": its flash). Self-Destruct ("s0"/"s1", while the fuse burns):
  // red klaxon lamps flashing along the hull and fires breaking out. death: the envelope breaks its back and the
  // wreck falls in flames.
  const DN_SC = 1.3, DN_ALT = 50;
  function dreadVar(e) {
    if (!e) return "";
    const t = clock(); let v = "";
    if (e.fl & (1 << 18)) {
      v += "f";
      if (e.aaT && t - e.aaT < 4000) { const a = ((Math.round(((e.aaA || 0) - e.face) / TAU * 8) % 8) + 8) % 8; if (a) v += "t" + a; if (t - e.aaT < 110) v += "x"; }
    }
    if (e.ab && e.ab.fuse) v += "s" + (Math.floor(t / 200) % 2);
    return v;
  }
  // a point of the envelope's surface (centre c, semi-axes r) at x and angle ph round the x axis (0: +y, PI/2: top)
  const envAt = (c, r, x, ph, k) => { const w = Math.sqrt(Math.max(0, 1 - ((x - c[0]) / r[0]) ** 2)) * (k || 1); return [x, c[1] + r[1] * w * Math.cos(ph), c[2] + r[2] * w * Math.sin(ph)]; };
  // a flat plate laid on the envelope at (x, ph), hw x hh (real px), painted by decor(ctx, w, h, pass); its "down" runs
  // toward the envelope's equator on that flank
  function envPlate(p, c, r, x, ph, hw, hh, col, decor) {
    const Q = envAt(c, r, x, ph), A = envAt(c, r, x - 1, ph), B = envAt(c, r, x + 1, ph);
    const dn = Math.cos(ph) >= 0 ? -1 : 1, D0 = envAt(c, r, x, ph + dn * 0.05), D1 = envAt(c, r, x, ph - dn * 0.05);
    const u = norm(OB.sub(B, A)), v = norm(OB.sub(D0, D1)), n = norm([(Q[0] - c[0]) / r[0] ** 2, (Q[1] - c[1]) / r[1] ** 2, (Q[2] - c[2]) / r[2] ** 2]);
    const o = Q.map((q, i) => q + n[i] * 0.3), P = (a, b) => o.map((q, i) => q + u[i] * a + v[i] * b);
    const pts = [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)];
    p.poly(pts, col, { frame: [pts[0], u, v], w: hw * 2, h: hh * 2, decor, ol: false, dp: out(c, Q, 1.25), bevel: true });
  }
  // the owner's crest: a shield in the owner's colour edged in brass, a brass gear on it
  const crest = (col) => (ctx, w, h, pass) => {
    if (pass) return;
    const cx = w / 2, sh0 = (k) => { ctx.beginPath(); ctx.moveTo(cx - w * 0.42 * k, h * 0.08); ctx.lineTo(cx + w * 0.42 * k, h * 0.08); ctx.lineTo(cx + w * 0.42 * k, h * 0.5); ctx.quadraticCurveTo(cx + w * 0.3 * k, h * 0.85, cx, h * (0.5 + 0.45 * k)); ctx.quadraticCurveTo(cx - w * 0.3 * k, h * 0.85, cx - w * 0.42 * k, h * 0.5); ctx.closePath(); };
    sh0(1); ctx.fillStyle = PAL.brass; ctx.fill(); sh0(0.82); ctx.fillStyle = col; ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(cx - w * 0.34, h * 0.14, w * 0.68, h * 0.08);
    ctx.save(); ctx.translate(cx, h * 0.45); OB.DECO.gear(ctx, Math.min(w, h) * 0.24, 8, 0.75); ctx.fillStyle = PAL.brassLt; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, Math.min(w, h) * 0.08, 0, TAU); ctx.fillStyle = sh(col, -0.4); ctx.fill(); ctx.restore();
  };
  // a brass name board with the ship's name in dark letters (too small to read: strokes)
  const nameBoard = (ctx, w, h, pass) => {
    if (pass) return;
    ctx.fillStyle = "#3a2a14"; ctx.fillRect(0, 0, w, h); ctx.fillStyle = PAL.brass; ctx.fillRect(0.3, 0.3, w - 0.6, h - 0.6);
    ctx.fillStyle = "#3a2a14"; for (let x = 1.1; x < w - 1; x += 1.05) ctx.fillRect(x, h * 0.3, 0.6, h * 0.4);
  };
  // an engine nacelle along x from x0 (front) back to x1, centred at (y, z) and hung from the envelope at (px, py, pz):
  // a cigar of iron with brass cowling rings, a radiator under it, exhaust stubs, two struts up to the hull
  function nacelle(p, x0, x1, y, z, r, top) {
    const xm = (x0 + x1) / 2, L = (x0 - x1) / 2;
    p.cap(xm + L * 0.2, y, z + r * 0.4, top[0], top[1], top[2], 0.55, PAL.brassDk, { spec: true });
    p.cap(xm - L * 0.6, y, z + r * 0.4, top[0] - 4, top[1], top[2] + 0.5, 0.4, PAL.brassDk);
    p.ell(xm, y, z, L, r, r, PAL.iron, { spec: true, mat: { name: "iron", a: 0.45 } });
    for (const k of [-0.55, 0.15, 0.6]) p.band(xm, y, z, L + 0.05, r + 0.05, r + 0.05, 0, xm + k * L - 0.35, xm + k * L + 0.35, PAL.brass, { ol: false });
    p.box(xm, y, z - r * 0.85, L * 0.4, r * 0.55, 0.45, "#2a2a2e", { decor: { t: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#5a5a62"; for (let i = 0.4; i < w; i += 0.9) ctx.fillRect(i, 0, 0.35, h); } } });
    for (const sd of [-1, 1]) p.cap(xm - L * 0.2, y + sd * r * 0.8, z + r * 0.2, xm - L * 0.55, y + sd * r * 1.25, z + r * 0.35, 0.32, "#1f1f22", { spec: true });
  }
  function dreadnought(p, s) {
    const q = pose(s), col = s.col, v = s.v || "", dead = q.dead, spin = s.f * TAU / 3;
    const flak = v.includes("f"), tm = v.match(/t(\d)/), fa = tm ? relYaw(s, +tm[1] / 8 * TAU) : 0, ffl = v.includes("x"), sd0 = v.match(/s(\d)/);
    if (dead >= 0) fallFrom(p, dead, DN_ALT / DN_SC, 0.5, 0.25);
    const brk = dead >= 0 ? sst(dead * 1.4) * 0.35 : 0;
    p.push(); p.tr(0, 0, 16);
    const EC = [0, 0, 0], ER = [36, 15, 13];
    const hullC = "#6c6e75", SEAM = "#3c3e44";
    // the tail fins: the owner's colour, ribbed, a brass leading edge and tip, the rudder's hinge
    for (const [y, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const f0 = [-25, y * 5, z * 5], f1 = [-40, y * 16, z * 16], f2 = [-45, y * 16, z * 16], f3 = [-41, y * 4, z * 4];
      p.poly([f0, f1, f2, f3], col, { back: sh(col, -0.3) });
      p.cap(...f0, ...f1, 0.45, PAL.brass, { ol: false, spec: true });
      p.cap(-40, y * 16, z * 16, -45, y * 16, z * 16, 0.55, PAL.ironDk, { ol: false });
      for (const k of [0.35, 0.65]) p.seg(-25 - 15 * k, y * (5 + 11 * k), z * (5 + 11 * k), -41 - 4 * k, y * (4 + 12 * k), z * (4 + 12 * k), sh(col, -0.35), 0.3);
      p.seg(-39.5, y * 4.3, z * 4.3, -41.5, y * 15.6, z * 15.6, "#2a2a2e", 0.35);
    }
    // running lamps on the horizontal fins' tips: red to port (left), green to starboard
    for (const sd of [-1, 1]) {
      p.ball(-43, sd * 16.6, 0, 0.7, sd > 0 ? "#40ff70" : "#ff3a2a", { emit: true, ol: "#202020" });
      if (dead < 0) p.light(-43, sd * 16.6, 0, 9, sd > 0 ? "#60ff80" : "#ff4030", 0.45, { night: true });
    }
    p.push(); if (brk) { p.tr(-6, 0, 0); p.ry(-brk); p.tr(6, 0, 0); }
    p.ell(...EC, ...ER, hullC, { mat: { name: "iron", a: 0.55, scale: 0.8 }, spec: true });
    ribs(p, EC, ER.map((r) => r + 0.1), [-27, -18, -9, 0, 9, 18, 27], "#2c2d32");
    // longitudinal seams between the plates, along the upper flanks and the spine
    for (const ph of [0.35, 0.85, Math.PI / 2, Math.PI - 0.85, Math.PI - 0.35]) for (let x = -31; x < 31; x += 4) {
      const a = envAt(EC, ER, x, ph, 1.004), b = envAt(EC, ER, x + 4, ph, 1.004), m = envAt(EC, ER, x + 2, ph);
      p.seg(...a, ...b, SEAM, 0.28, { dp: out(EC, m, 1.15) });
    }
    for (const x of [-14, 0, 14]) p.band(...EC, ER[0] + 0.15, ER[1] + 0.15, ER[2] + 0.15, 0, x - 2.8, x + 2.8, col);
    for (const x of [-14, 0, 14]) for (const e of [-1, 1]) p.band(...EC, ER[0] + 0.2, ER[1] + 0.2, ER[2] + 0.2, 0, x + e * 2.8 - 0.25, x + e * 2.8 + 0.25, PAL.brassDk, { ol: false });
    for (let i = 0; i < 18; i++) { const x = -30 + i * 3.6, w = Math.sqrt(Math.max(0, 1 - (x / ER[0]) ** 2)); for (const sd of [-1, 1]) { const b = [x, sd * ER[1] * w * 0.72, ER[2] * w * 0.69]; p.ball(...b, 0.4, "#b8bac2", { ol: false, dp: out(EC, b, 1.2) }); } }
    for (let i = 0; i < 16; i++) { const x = -27 + i * 3.6; for (const ph of [0.2, Math.PI - 0.2]) { const b = envAt(EC, ER, x, ph); p.ball(...b, 0.32, "#a8aab2", { ol: false, dp: out(EC, b, 1.2) }); } }
    // the owner's crest on both flanks, the name board by the nose
    for (const ph of [0.62, Math.PI - 0.62]) { envPlate(p, EC, ER, 7, ph, 4.0, 4.3, hullC, crest(col)); envPlate(p, EC, ER, 22.5, ph + (ph < 1 ? -0.12 : 0.12), 3.6, 0.9, PAL.brass, nameBoard); }
    p.ell(34, 0, 0, 3, 5.5, 5, PAL.brass, { spec: true, dp: [38, 0, 0], mat: { name: "brass", a: 0.4 } });   // the brass nose cone
    p.band(34, 0, 0, 3.05, 5.55, 5.05, 0, 32.2, 32.8, PAL.brassDk, { ol: false });
    p.cap(36.6, 0, 0, 37.8, 0, 0, 0.6, PAL.ironDk, { spec: true, dp: [39, 0, 0] });                    // the mooring eye
    p.ell(38.2, 0, 0, 0.25, 0.9, 0.9, PAL.brassDk, { dp: [39.5, 0, 0] });
    // the dorsal flak turret (Flak Turret research), swinging onto aircraft
    if (flak) {
      p.push(); p.tr(-6, 0, 12.2); p.rz(fa); p.sc(1.45);
      p.vcyl(0, 0, 0, 1.6, 4.6, PAL.brassDk, { top: false, decor: (ctx, at, pass) => { if (pass) return; for (let a = -1.4; a <= 1.4; a += 0.35) at(a, 1.0, (c) => { c.fillStyle = "#e8d6a8"; c.beginPath(); c.arc(0, 0, 0.2, 0, TAU); c.fill(); }); } });
      dome(p, 0, 0, 1.4, 4.2, 3.6, PAL.brass, { spec: true, mat: { name: "brass", a: 0.4 } });
      p.band(0, 0, 1.4, 4.25, 4.25, 3.65, 2, 0.4, 1.2, col, { ol: false });
      // the gun shield in the owner's colour, curved round the breech, and the ready-ammunition drums
      const arc = [-0.9, -0.3, 0.3, 0.9].map((a) => [3.2 - (1 - Math.cos(a)) * 2.4, Math.sin(a) * 3.6]);
      for (let k = 0; k < 3; k++) { const [xa, ya] = arc[k], [xb, yb] = arc[k + 1]; p.poly([[xa, ya, 1.6], [xb, yb, 1.6], [xb, yb, 5.4], [xa, ya, 5.4]], col, { back: sh(col, -0.4), bevel: true, ol: sh(col, -0.5) }); }
      for (const sd of [-1, 1]) p.cap(-1.6, sd * 2.4, 3.2, -1.6, sd * 3.3, 3.2, 1.0, PAL.ironDk, { butt: true, spec: true });
      const rk = ffl ? 1.2 : 0;
      for (const sd of [-1, 1]) { p.cap(2.5 - rk, sd * 1.3, 3.2, 11 - rk, sd * 1.3, 4.0, 0.6, "#1f1f22", { spec: true }); p.cap(9.6 - rk, sd * 1.3, 3.9, 11 - rk, sd * 1.3, 4.0, 0.85, PAL.ironDk, { butt: true }); p.cap(5.5 - rk, sd * 1.3, 3.5, 6.2 - rk, sd * 1.3, 3.55, 0.75, PAL.brassDk, { ol: false }); }
      p.mark("flak", 11.4, 0, 4.0);
      if (ffl) for (const sd of [-1, 1]) p.flash(11.2, sd * 1.3, 4.0, 1, 0, 0.05, 1.8, 0.9);
      p.pop();
    } else { p.vcyl(-6, 0, 12.4, 13.4, 3.0, PAL.ironDk, { top: PAL.iron, topDecor: (c, r) => { c.fillStyle = "#c0c2c8"; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.beginPath(); c.arc(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, 0.3, 0, TAU); c.fill(); } } }); }   // the capped mounting
    // a ventilator cowl and the spine's walkway hatch
    p.cap(12, 0, 12.3, 12, 0, 14.4, 0.7, PAL.brassDk, { spec: true });
    p.ell(12.6, 0, 14.6, 1.1, 0.9, 0.9, PAL.brass, { spec: true });
    p.ell(12.9, 0, 14.6, 0.3, 0.6, 0.6, "#1a1a1c", { flat: true, ol: false, dp: [14, 0, 14.6] });
    // klaxon lamps (Self-Destruct)
    if (sd0) for (const x of [-20, -6, 8, 22]) {
      const w = Math.sqrt(1 - (x / ER[0]) ** 2), on = (+sd0[1] + (x > 0 ? 1 : 0)) % 2;
      p.ball(x, 0, ER[2] * w + 0.8, 1.1, on ? "#ff3a1a" : "#5a1008", { emit: !!on });
      if (on) { p.glow(x, 0, ER[2] * w + 1, 7, "#ff3018", 0.6, { db: 80 }); p.light(x, 0, ER[2] * w + 1, 40, "#ff3018", 0.7); }
    }
    if (sd0) for (let i = 0; i < 3; i++) { const x = -18 + i * 15; p.glow(x, (i - 1) * 6, 8, 5 + (+sd0[1]) * 1.5, "#ff9030", 0.55, { db: 70 }); p.glow(x, (i - 1) * 6, 10, 2.5, "#fff0b0", 0.6, { db: 71 }); }
    p.pop();
    // the engines: two pushers astern, two on the flanks, each in a nacelle on braced pylons
    for (const sd of [-1, 1]) {
      nacelle(p, -29.5, -35.5, sd * 13, -6, 1.9, [-27, sd * 7, -4.5]);
      prop(p, -36.4, sd * 13, -6, 7, spin + sd, 4, { db: 3 });
      nacelle(p, 10, 4.5, sd * 18, -4, 1.7, [7, sd * 12, -3]);
      prop(p, 10.6, sd * 18, -4, 5, -spin + sd * 0.5, 4, { db: 3 });
    }
    // the command gondola: iron with a brass trim; the bridge deck's lit windows above, the gun deck's ports below,
    // the owner's stripe between; a railed roof and an open stern gallery
    p.push(); p.tr(4, 0, -18.5);
    const deck = (ctx, w, h, pass) => {
      for (let i = 0; i < 7; i++) OB.DECO.win(ctx, 1.5 + i * 4.0, 0.5, 2.2, 2.2, pass, { square: true, frame: PAL.brass });
      if (pass) return;
      ctx.fillStyle = col; ctx.fillRect(0, h - 2.4, w, 1.0); ctx.fillStyle = PAL.brass; ctx.fillRect(0, h - 1.4, w, 0.3);
      ctx.fillStyle = "#1a1a1c"; for (let i = 0; i < 5; i++) ctx.fillRect(3.2 + i * 5.6, h - 1.05, 1.6, 0.9);
      ctx.fillStyle = "#c0c2c8"; for (let x = 0.8; x < w; x += 2.4) { ctx.beginPath(); ctx.arc(x, h - 0.15, 0.22, 0, TAU); ctx.fill(); }
    };
    p.box(0, 0, -0.4, 15, 4.6, 3.4, "#4a4c52", { mat: { name: "iron", a: 0.5 }, bevel: true, ao: 0.2,
      decor: { f: deck, b: deck,
        w: (ctx, w, h, pass) => { if (pass) return; ctx.fillStyle = "#1a1a1c"; ctx.fillRect(w / 2 - 1.1, 1.2, 2.2, 3.2); ctx.fillStyle = PAL.brass; ctx.fillRect(w / 2 + 0.6, 2.6, 0.4, 0.4); ctx.fillStyle = col; ctx.fillRect(0, h - 2.4, w, 1.0); },
        t: (ctx, w, h, pass) => { if (pass) return; OB.DECO.rivets(ctx, 1, 0.8, w - 1, 2.5, "#c0c2c8"); OB.DECO.rivets(ctx, 1, h - 0.8, w - 1, 2.5, "#c0c2c8"); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(w * 0.3, h / 2 - 1.2, 3.0, 2.4); ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.fillRect(4, h / 2 - 0.15, w - 8, 0.3); } } });
    // the gun deck's barrels poking from their ports
    for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) { const x = -15 + 3.2 + 0.8 + i * 5.6; p.cap(x, sd * 4.6, -2.8, x, sd * 6.0, -2.9, 0.35, "#1f1f22", { spec: true, dp: [x, sd * 7, -2.8] }); }
    // the bridge's raked windows in front, the searchlight under them
    const bridgeWin = (ctx, w, h, pass) => { for (let i = 0; i < 4; i++) OB.DECO.win(ctx, 0.6 + i * 2.2, 0.4, 1.6, h - 0.9, pass, { square: true, frame: PAL.brass }); };
    p.poly([[15, -4.6, 3.0], [15, 4.6, 3.0], [18.5, 2.8, -0.4], [18.5, -2.8, -0.4]], "#5a5c62", { mat: { name: "iron", a: 0.5 }, decor: bridgeWin, frame: [[15, -4.6, 3.0], [0, 1, 0], [3.5, 0, -3.4]], w: 9.2, h: 4.9 });
    p.cap(17.0, 0, -1.6, 18.4, 0, -2.4, 1.15, PAL.brass, { spec: true, dp: [20, 0, -2] });                 // the searchlight
    p.ell(18.55, 0, -2.5, 0.22, 0.9, 0.9, "#fff4d8", { emit: true, ol: false, dp: [20.5, 0, -2.5] });
    if (dead < 0) p.light(0, 0, 0, 40, "#ffd890", 0.55, { night: true, glow: false });                  // the bridge windows' glow
    p.poly([[15, -4.6, -3.8], [15, 4.6, -3.8], [18.5, 2.8, -0.4], [18.5, -2.8, -0.4]], "#3a3c42");
    // the railing round the roof and the open stern gallery
    for (const sd of [-1, 1]) {
      p.cap(-14.5, sd * 4.3, 4.4, 14.5, sd * 4.3, 4.4, 0.2, PAL.brass, { ol: false, spec: true });
      for (let x = -14; x <= 14; x += 3.5) p.cap(x, sd * 4.3, 3.0, x, sd * 4.3, 4.4, 0.16, PAL.brassDk, { ol: false });
    }
    p.box(-17, 0, -3.3, 2.2, 4.0, 0.35, "#5a4630", { mat: { name: "planks", a: 0.5 }, ol: "#2a2014" });
    for (const sd of [-1, 1]) p.cap(-19, sd * 3.9, -1.6, -15, sd * 3.9, -1.6, 0.2, PAL.brass, { ol: false, spec: true });
    p.cap(-19, -3.9, -1.6, -19, 3.9, -1.6, 0.2, PAL.brass, { ol: false, spec: true });
    for (const [x, y] of [[-19, -3.9], [-19, 0], [-19, 3.9], [-17, -3.9], [-17, 3.9]]) p.cap(x, y, -3.0, x, y, -1.6, 0.16, PAL.brassDk, { ol: false });
    p.ball(-19.4, 0, -1.2, 0.5, "#fff4d8", { emit: true, ol: "#3a2a14" });                                // the stern lamp
    if (dead < 0) p.light(-19.4, 0, -1.2, 8, "#fff0c8", 0.4, { night: true });
    // the rigging: cables up to the envelope, crossed between them
    for (const x of [-12, -4, 4, 12]) for (const sd of [-1, 1]) p.seg(x, sd * 3.8, 3.4, x * 1.1, sd * 8.5, 10.2, "#2c2d32", 0.35);
    for (const [xa, xb] of [[-12, -4], [4, 12]]) for (const sd of [-1, 1]) p.seg(xa, sd * 3.8, 3.4, xb * 1.1, sd * 8.5, 10.2, "#3a3a40", 0.25);
    p.pop();
    // the chin cannon turret under the nose
    const rc = q.aim ? -3.4 * Math.max(0, 1 - q.fire * 2.6) : 0;
    p.push(); p.tr(24, 0, -9);
    dome(p, 0, 0, 0, 4.6, 3.4, PAL.ironDk, { spec: true });
    p.ell(0, 0, -0.2, 4.4, 4.4, 2.6, PAL.iron, { spec: true, mat: { name: "iron", a: 0.4 } });
    p.band(0, 0, -0.2, 4.45, 4.45, 2.65, 2, -0.6, 0.4, col, { ol: false });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, b = [Math.cos(a) * 4.35, Math.sin(a) * 4.35, 0.7]; p.ball(...b, 0.26, "#c0c2c8", { ol: false, dp: [b[0] * 1.4, b[1] * 1.4, 0.7] }); }
    p.box(3.4, 0, -1.4, 1.0, 1.6, 1.3, PAL.ironDk, { bevel: true, spec: true, dp: [5, 0, -1.4] });   // the mantlet
    p.cap(3 + rc, 0, -1.4, 16 + rc, 0, -1.4, 1.1, "#26272c", { spec: true });
    p.cap(8 + rc, 0, -1.4, 8.6 + rc, 0, -1.4, 1.25, PAL.brassDk, { ol: false, dp: [9, 0, -1.4] });
    p.cap(14.5 + rc, 0, -1.4, 17 + rc, 0, -1.4, 1.5, PAL.ironDk, { butt: true });
    if (q.aim) p.mark("muzzle", 17.4, 0, -1.4);
    if (q.aim && q.fire < 0.3) { const k = 1 - q.fire / 0.3; p.flash(17.4 + rc, 0, -1.4, 1, 0, -0.05, 3.6, k); p.glow(18, 0, -1.4, 9, "#ffb347", 0.55 * k, { db: 80 }); }
    if (q.aim) for (let i = 0; i < 4; i++) { const k = q.fire, c = [19 + i * 2 + k * 6, Math.sin(i * 2) * (1 + k * 3), -1.4 + k * 3]; p.at(...c, (ctx) => { ctx.fillStyle = `rgba(206,202,194,${0.45 * (1 - k)})`; ctx.beginPath(); ctx.arc(0, 0, 1.6 + k * 4, 0, TAU); ctx.fill(); }, { db: 70 }); }
    p.pop();
    p.pop();
    if (dead >= 0) { wreckFire(p, dead, -6, 0, 20, 14); debris(p, dead, 8, 26, 14, [col, PAL.iron, PAL.brass]); if (dead > 0.85) wreckFire(p, (dead - 0.85) / 0.15, 0, 0, 2, 14); }
  }
  // (the searchlight's light at the lamp itself, under the bridge: (4 + 18.5, 0, 16 - 18.5 - 2.5) in the model's
  // frame; the view scales it by sc and lifts it by alt)
  OB.unit("dreadnought", { draw: dreadnought, sc: DN_SC, top: 36, hit: 16, alt: DN_ALT, w: 66, box: { up: 27 }, variant: dreadVar, weapons: { cannon: "muzzle", mg: "flak" },
    lights: (s) => alive(s) ? [{ x: 22.6, y: 0, z: -5, r: 36, col: "#fff4d8", a: 0.9, night: true, cone: { yaw: sweep(s, 0.45, 0.9), spread: 0.24, len: 150 } }] : null,
    poses: { fly: { n: 3, dur: 0.2, loop: true }, idle: { n: 3, dur: 0.2, loop: true }, attack: { n: 4, dur: 0.8 }, death: { n: 6, dur: 1.3 } } });

  // ------------------------------------------------------------------ Skywatch Aerostat: detector; drops Clockwork Mites
  // A round gored envelope (gores in the owner's colour) with a brass crown and a great glowing aether lens on top
  // (it sees the hidden), a wicker basket with an observer at a brass telescope, a pusher propeller, and a rack under
  // the basket where its Clockwork Mites hang ready ("m0".."m5": how many). When it lets them go ("d", for a moment
  // after the count drops) the rack's claws open and the mites fall. death: the envelope bursts and it drops.
  function balloonVar(e) {
    if (!e) return "";
    const m = (e.fl >> 13) & 7, t = clock();      // (Mites stored: fl bits 13-15)
    if (e._mt != null && m < e._mt) e._mdT = t;
    e._mt = m;
    return "m" + m + (e._mdT && t - e._mdT < 900 ? "d" : "");
  }
  function balloon(p, s) {
    const q = pose(s), col = s.col, v = s.v || "", dead = q.dead, stored = +((v.match(/m(\d)/) || [0, 0])[1]), drop = v.includes("d");
    const spin = s.f * TAU / 3;
    if (dead >= 0) fallFrom(p, dead, 44, 0.6, 0.3);
    // the basket, the observer and his telescope
    p.box(0, 0, 0, 4.6, 4.2, 2.8, "#8a6a3e", { mat: { name: "wicker", a: 0.7 }, bevel: true, decor: { f: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.0); }, b: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.0); }, e: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.0); }, w: (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, 1.0); } } });
    const look = Math.sin(q.t * 1.3 + s.f) * 0.5;
    p.ell(0.5, 0, 3.6, 1.6, 1.8, 1.8, "#4a3a2a", { dp: [0.5, 0, 4] });
    p.ball(0.6, 0, 5.9, 1.3, PAL.skin);
    dome(p, 0.6, 0, 6.5, 1.4, 1.0, "#5a3a22");
    p.cap(1.2, 0.6, 6.0, 1.2 + Math.cos(look) * 4.5, 0.6 + Math.sin(look) * 4.5, 6.8, 0.45, PAL.brass, { r1: 0.65, spec: true });
    p.cap(-4.6, 0, 1.2, -7.5, 0, 1.2, 0.5, PAL.brassDk);
    prop(p, -8.2, 0, 1.2, 4.6, spin, 3, { db: 2 });
    p.cap(4.4, 0, 0.6, 5.6, 0, 0.0, 0.8, PAL.brass, { spec: true, dp: [7, 0, 0.3] });                    // the lamp on the basket's rail
    p.ell(5.7, 0, -0.05, 0.18, 0.6, 0.6, "#fff4d8", { emit: true, ol: false, dp: [7.5, 0, 0] });
    // ropes up to the envelope's load ring
    for (const [x, y] of [[-4, -3.8], [4, -3.8], [4, 3.8], [-4, 3.8]]) p.seg(x, y, 2.8, x * 1.3, y * 1.4, 19.5, "#5a4630", 0.4);
    // the envelope: gores in the owner's colour, a brass load ring, the crown and the aether lens
    const EC = [0, 0, 32], ER = 14 * (dead >= 0 ? 1 - sst(dead * 1.6) * 0.5 : 1);
    p.ell(...EC, ER * 0.98, ER * 0.98, ER * 1.08, "#e8d8b0", { mat: { name: "fibre", a: 0.25 } });
    for (let i = 0; i < 4; i++) { p.push(); p.tr(...EC); p.rz(i / 4 * Math.PI + 0.2); p.band(0, 0, 0, ER * 0.99, ER * 0.99, ER * 1.09, 1, -2.0, 2.0, col); p.pop(); }
    p.band(...EC, ER + 0.05, ER + 0.05, ER * 1.08 + 0.05, 2, -ER * 0.62, -ER * 0.55, PAL.brassDk, { ol: false });
    p.vcyl(0, 0, EC[2] - ER * 1.05, EC[2] - ER * 0.9, 4.4, PAL.brass, { top: false, spec: true });
    if (dead < 0) {
      p.vcyl(0, 0, EC[2] + ER * 0.98, EC[2] + ER * 1.12, 4.0, PAL.brass, { top: PAL.brassDk, spec: true, mat: { name: "brass", a: 0.4 } });
      const pulse = 0.65 + 0.3 * Math.sin(q.t * 3 + s.f * TAU);
      dome(p, 0, 0, EC[2] + ER * 1.12, 2.8, 1.8, "#8fe8ff", { emit: true, spec: true });
      p.light(0, 0, EC[2] + ER * 1.2, 30, "#9ff0ff", 0.5);
      p.glow(0, 0, EC[2] + ER * 1.18, 7, "#9ff0ff", 0.45 * pulse, { db: 60 });
    }
    // the mite racks along the basket's sides and the mites hanging from them (or falling away)
    for (const sd of [-1, 1]) { p.cap(-4.2, sd * 5.8, 1.0, 4.2, sd * 5.8, 1.0, 0.35, PAL.ironDk, { spec: true }); for (const x of [-4, 4]) p.seg(x, sd * 4.2, 1.6, x, sd * 5.8, 1.0, PAL.ironDk, 0.4); }
    for (let i = 0; i < 5; i++) {
      const x = (i % 3 - 1) * 3.0, y = i < 3 ? 5.8 : -5.8, have = i < stored;
      p.cap(x, y, 1.0, x, y, -0.6, 0.22, PAL.iron, { ol: false });
      const falling = drop && i === stored;                                          // the one just let go falls away
      if (!have && !falling) continue;
      const fall = falling ? 9 : 0;
      p.push(); p.tr(x, y, -1.9 - fall); p.rz(i * 0.7 + Math.PI / 2); p.ry(-1.2); p.sc(1.35);
      p.ell(0, 0, 0, 1.4, 1.2, 0.8, PAL.brass, { spec: true }); p.ell(-0.2, 0, 0.3, 1.1, 1.0, 0.6, col);
      for (const s2 of [-1, 1]) p.seg(0.4, s2 * 0.8, -0.3, 0.9, s2 * 1.8, -0.9, PAL.ironDk, 0.3);
      p.ball(1.2, 0, 0, 0.35, "#ff4a2a", { emit: true });
      p.pop();
    }
    if (dead >= 0) { p.glow(0, 0, 32, 10 + dead * 10, "#ff9030", 0.6 * (1 - dead), { db: 80 }); if (dead > 0.85) wreckFire(p, (dead - 0.85) / 0.15, 0, 0, 2, 8); }
  }
  OB.unit("balloon", { draw: balloon, sc: 1.0, top: 52, hit: 26, alt: 36, w: 26, variant: balloonVar, box: { up: 6 },
    lights: (s) => alive(s) ? [{ x: 6, y: 0, z: 0, r: 26, col: "#fff4d8", a: 0.8, night: true, cone: { yaw: sweep(s, 0.9, 1.5), spread: 0.3, len: 96 } }] : null,
    poses: { fly: { n: 3, dur: 0.16, loop: true }, idle: { n: 3, dur: 0.16, loop: true }, death: { n: 6, dur: 1.2 } } });
})();
