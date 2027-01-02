// Transport Dirigible (Brass Concord): a non-rigid cargo airship built to be quick. A fat, blunt envelope of doped
// canvas, buff and grey-tan gores weathered and patched, laced along its belly, in a rope net whose load lines carry a
// slim open troop car (a boat-shaped keel, a planked deck, rails and cargo netting round it, two benches back to back,
// a glazed wheelhouse at the bow, no crew to be seen), a little copper flash boiler aft driving the two pushers on
// light outriggers by belts. Under the car hangs the cradle a machine rides in, on four cables from the winch. The owner's colour is on the envelope's bands and the fins' panels only.
// Built on the model contract (MODELS.md) with the Concord parts library. See roster/concord.md, "Transport Dirigible".
//
// Scale: the car is 0.62 long and 0.24 wide (the owner wanted it small and agile under the envelope, 1.9 long and
// 0.8 across, inside the 0.8 footprint radius). The origin is the envelope's axis, flown at meta.fly
// (3.65). `load` / `unload` (1 s): the stern gate lets down as a ramp, the rope ladder unrolls through the deck to the
// ground and the cradle winches down to it, then all of it comes back up. `boost` (Afterburner, 30 Dec, the owner:
// "add visible effects to the transport boost"): props a blur, a long blue flame out of each engine's jet, the
// elevators trimmed and the nose pitched down; actors.js adds the jets' glow, their breath and a vapour streak
// behind each engine, and thicker smoke from the stack, while the snapshot's boost bit (fl 28) is set.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const FLY = 3.65, L = 1.9, R = 0.4;
const GY = -R - 0.2, GF = GY - 0.24;               // the car: where its slings meet, its deck
const GL = 0.62, GW = 0.24, GZ = 0.08;              // length, width, centre along the hull
const OX = 0.36, OY = GF + 0.12, OZ = GZ - 0.26;     // the outriggers' propeller hubs (x either side, height, z)
const DOWN = FLY + GF - 0.06;                        // how far the ladder and the cradle are let down

// ------------------------------------------------------------------ the hull and fins (own lathe; see dreadnought.js)
const XM = 0.55;
const radAt = (t) => (t >= XM ? R * Math.sqrt(Math.max(0, 1 - ((t - XM) / (1 - XM)) ** 2)) : R * (1 - ((XM - t) / XM) ** 2 * 0.8));

export const meta = {
  id: 'dropship', name: 'Transport Dirigible', kind: 'unit', faction: 'concord', class: 'medium', radius: 0.8, height: 1.4,
  fly: FLY,
  clips: {
    idle: { dur: 4, loop: true, fps: 15 },
    fly: { dur: 4, loop: true, fps: 15 },
    boost: { dur: 1, loop: true, fps: 30 },
    load: { dur: 1, loop: false, fps: 30 },
    unload: { dur: 1, loop: false, fps: 30 },
    death: { dur: 2, loop: false, fps: 30 },
  },
  drivers: [{ bone: 'rudder', channel: 'steer', axis: [0, 1, 0], rate: 0.6 }, { bone: 'elevator', channel: 'climb', axis: [1, 0, 0], rate: 0.4 },
    { bone: 'car', channel: 'steer', axis: [0, 0, 1], rate: -0.08 }],
};

function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { y: 0, pitch: 0, roll: 0, prop: t * TAU * 6, hatch: 0, lad: 0, winch: 0, die: -1, blur: 0, crank: 0, flame: 0, trim: 0 };
  s.y = 0.035 * Math.sin(t * TAU / 4); s.roll = 0.02 * Math.sin(t * TAU / 4 + 0.7); s.pitch = 0.01 * Math.sin(t * TAU / 6);
  if (clip === 'boost') { s.prop = t * TAU * 14; s.blur = 1; s.pitch = 0.06; s.y = 0.01 * Math.sin(t * TAU * 3); s.flame = 1 + 0.18 * Math.sin(t * 61) + 0.1 * Math.sin(t * 37); s.trim = 1; }
  else if (clip === 'load' || clip === 'unload') {
    // open (0..0.3), down (to 0.5), back up and shut (to 1)
    const k = phase < 0.5 ? smooth(phase / 0.3) : smooth((1 - phase) / 0.45);
    s.hatch = smooth(k * 1.8); s.lad = smooth(k * 1.4 - 0.25); s.winch = s.lad; s.crank = phase * TAU * 4;
  } else if (clip === 'death') { s.die = phase; const k = smooth(phase / 0.8); s.y = -FLY * k * k * 0.9; s.pitch = -0.5 * k; s.roll = 0.6 * k; }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.position.y += s.y; B.body.rotation.set(s.pitch, 0, s.roll);
  for (const S of ['l', 'r']) { B['prop_' + S].rotation.z = s.prop * (S === 'l' ? 1 : -1); B['blur_' + S].scale.setScalar(s.blur ? 1 : 1e-4); B['blades_' + S].scale.setScalar(s.blur ? 1e-4 : 1); }
  B.hatch.rotation.x = -1.85 * s.hatch;
  // the boost: the jets lit and flickering, the elevators trimmed down to hold the nose into the dash
  for (const S of ['l', 'r']) B['flame_' + S].scale.set(Math.max(1e-4, s.flame ? 1 : 0), Math.max(1e-4, s.flame ? 1 : 0), Math.max(1e-4, s.flame));
  B.elevator.rotation.x += 0.22 * s.trim;
  B.ladder.scale.y = Math.max(1e-4, s.lad);
  B.winch.position.y -= DOWN * s.winch * 0.97;
  B.cables.scale.y = Math.max(1e-4, 0.06 + s.winch * 0.97 * DOWN) / 1;
  B.drum.rotation.x = s.crank;
  if (s.die >= 0) { const k = smooth(s.die / 0.5); B.env.scale.set(1 - 0.25 * k, 1 - 0.6 * k, 1 - 0.1 * k); B.env.rotation.x = 0.5 * k; B.env.position.y -= 0.1 * k; }
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2, M = K.M, m = C.mats(K);
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // doped canvas: the library's airship canvas (C.dope, palette C.DOPE), shared with the moored ships at the Aerodrome
  // and the Dock so every Concord envelope is one colour
  const mBuff = C.dope(K, C.DOPE.buff), mTan = C.dope(K, C.DOPE.tan), mPatch = C.dope(K, C.DOPE.patch), mStain = C.dope(K, C.DOPE.stain);
  const mAsh = M.wood({ color: 0xa88454, rough: 0.7 }), mTube = M.iron({ color: 0x2e333a, metal: 0.85, rough: 0.38 });
  const mHouse = M.plate({ color: 0x5c5852, metal: 0.35, rough: 0.7, rep: [1.7, 1.7] }), mTC = M.cloth(0xb0a898, { team: 0.9 }), mFrame = M.wood({ color: 0x7a6a50 });
  const mWin = M.lamp(K.PAL.lamp, 0.15, 2.2), mRed = M.glow(0xff3020, 1.5, { night: 3 }), mGreen = M.glow(0x30ff60, 1.5, { night: 3 }), mBlue = M.glow(0x7ab8ff, 2.5, { night: 3.5 });
  const qUp = (d) => C.qUp(THREE, d);
  K.bone('body', { pos: [0, 0, 0] });
  K.bone('env', { parent: 'body' });
  K.bone('rudder', { parent: 'env', pos: [0, 0, -L / 2 + 0.12] }); K.bone('elevator', { parent: 'env', pos: [0, 0, -L / 2 + 0.12] });
  K.bone('car', { parent: 'body', pos: [0, GY, GZ] });
  const cy = (y) => y - GY, cz = (z) => z - GZ;            // a model-frame height or z, in the car's frame
  for (const [S, sd] of [['l', 1], ['r', -1]]) { K.bone('prop_' + S, { parent: 'car', pos: [sd * OX, cy(OY), cz(OZ - 0.14)] }); K.bone('blades_' + S, { parent: 'prop_' + S }); K.bone('blur_' + S, { parent: 'prop_' + S }); K.bone('flame_' + S, { parent: 'car', pos: [sd * (OX + 0.04), cy(OY) + 0.035, cz(OZ) - 0.08] }); }
  K.bone('hatch', { parent: 'car', pos: [0, cy(GF), -GL / 2 + 0.005] });
  K.bone('ladder', { parent: 'car', pos: [0, cy(GF), -0.04] });
  K.bone('drum', { parent: 'car', pos: [0, cy(GF + 0.1), 0.0] });
  K.bone('cables', { parent: 'car', pos: [0, cy(GF), 0.05] });
  K.bone('winch', { parent: 'car', pos: [0, cy(GF) - 0.06, 0.05] });
  K.bone('sling', { parent: 'winch', pos: [0, -0.06, 0] });
  K.socket('sling', { bone: 'sling', pos: [0, 0, 0] });
  const En = C.part(K, 'env', {}, 'envelope'), Car = C.part(K, 'car', {}, 'car'), on = (b) => C.part(K, b, {}, b);
  const rod = (P, a, b, r, mat, n = 4) => P.rod(a, b, r, mat, { seg: L2 ? 3 : n, open: true });

  // ================================================================ the envelope
  // gores along z, buff and grey-tan by turns (re-doped panels), bulging a little between the seams
  const ng = [16, 8, 8][lod], per = [3, 2, 1][lod], nr = [26, 13, 7][lod];
  const tAt = (i) => 0.5 - 0.5 * Math.cos(i / nr * PI);
  for (let gI = 0; gI < ng; gI++) {
    const pos = [], idx = [];
    for (let i = 0; i <= nr; i++) {
      const t = tAt(i), r = Math.max(radAt(t), 0.001), z = -L / 2 + L * t;
      for (let j = 0; j <= per; j++) { const v = j / per, th = (gI + v) / ng * TAU, f = 1 + (L2 ? 0 : 0.025 * Math.sin(v * PI)); pos.push(Math.cos(th) * r * f, Math.sin(th) * r * f, z); }
    }
    // (wound so the outside faces out: wound the other way, the near half of the envelope was culled and its inside
    // showed through, the owner's note 94: 'the front side on the transport and the spotter')
    for (let i = 0; i < nr; i++) for (let j = 0; j < per; j++) { const a = i * (per + 1) + j, b = a + per + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    En.add(g, L2 ? mBuff : (gI % 3 === 1 ? mTan : mBuff), { uv: false });
  }
  // two bands in the owner's colour round the fore body
  for (const t of [0.7, 0.8]) { const w = 0.07, z = -L / 2 + L * t; En.add(K.lathe([[radAt(t - w / L / 2) + 0.006, z - w / 2], [radAt(t + w / L / 2) + 0.006, z + w / 2]], seg(28, 8)), mTC, { rot: [PI / 2, 0, 0], uv: false }); }
  // the nose: a cap and battens fanning back (the stiffeners that keep the nose from denting in the wind)
  if (!L2) En.add(K.ball(0.07, seg(10, 5), seg(6, 3)), m.brass, { pos: [0, 0, L / 2 - 0.03], scale: [1, 1, 0.5] });
  if (L0) for (let j = 0; j < 10; j++) { const th = (j + 0.5) / 10 * TAU, pts = []; for (const t of [0.995, 0.97, 0.93, 0.89]) { const r = radAt(t) + 0.004; pts.push([Math.cos(th) * r, Math.sin(th) * r, -L / 2 + L * t]); } En.add(K.tube(pts, 0.005, { seg: 6, radial: 3 }), m.dark, { uv: false }); }
  // seams up close; the lacing along the belly (a zigzag cord over the belly seam); patches; oil stains under the props
  if (L0) for (let gI = 0; gI < ng; gI += 2) { const th = gI / ng * TAU, pts = []; for (let i = 1; i < 14; i++) { const t = i / 14, r = radAt(t) + 0.003; pts.push([Math.cos(th) * r, Math.sin(th) * r, -L / 2 + L * t]); } En.add(K.tube(pts, 0.003, { seg: 16, radial: 3 }), m.rope, { uv: false }); }
  if (L0) { const pts = []; for (let i = 0; i <= 40; i++) { const t = 0.12 + i / 40 * 0.76, r = radAt(t) + 0.004, th = -PI / 2 + (i % 2 ? 0.04 : -0.04); pts.push([Math.cos(th) * r, Math.sin(th) * r, -L / 2 + L * t]); } En.add(K.tube(pts, 0.003, { seg: pts.length * 2, radial: 3, tension: 0 }), m.rope, { uv: false }); }
  const onSkin = (t, th, w, h, mat, lift = 0.008) => { const r = radAt(t) + lift, n = new THREE.Vector3(Math.cos(th), Math.sin(th), 0); En.add(new THREE.PlaneGeometry(w, h), mat, { pos: [Math.cos(th) * r, Math.sin(th) * r, -L / 2 + L * t], q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n), uv: false }); };
  if (!L2) {
    for (const [t, th, w, h] of [[0.4, 1.2, 0.1, 0.14], [0.62, 2.1, 0.08, 0.1], [0.3, 0.3, 0.12, 0.09], [0.52, 2.8, 0.09, 0.12], [0.76, 1.9, 0.07, 0.08]]) onSkin(t, th, w, h, mPatch);
    for (const sd of [1, -1]) onSkin(0.33, -PI / 2 + sd * 0.7, 0.16, 0.3, mStain, 0.006);
  }
  // the net over the upper body: a diamond of cords (LOD 0), the catenary curtain line along each flank (where the
  // load is gathered), and the load lines from it down to the car's rail
  if (L0) for (const dir of [1, -1]) for (let k = 0; k < 7; k++) { const pts = []; for (let i = 0; i <= 10; i++) { const t = 0.2 + i / 10 * 0.62, th = PI / 2 + (k - 3) * 0.42 + dir * (t - 0.5) * 4; if (Math.abs(th - PI / 2) > 1.6) continue; const r = radAt(t) + 0.007; pts.push([Math.cos(th) * r, Math.sin(th) * r, -L / 2 + L * t]); } if (pts.length > 2) En.add(K.tube(pts, 0.0025, { seg: pts.length + 2, radial: 3 }), m.rope, { uv: false }); }
  const th0 = -0.45, nl = L2 ? 0 : L0 ? 6 : 4;
  for (const sd of [1, -1]) {
    const thS = sd > 0 ? th0 : PI - th0, line = [];
    for (let i = 0; i <= 10; i++) { const t = 0.28 + i / 10 * 0.42, r = radAt(t) + 0.006; line.push([Math.cos(thS) * r, Math.sin(thS) * r, -L / 2 + L * t]); }
    if (!L2) En.add(K.tube(line, 0.006, { seg: L0 ? 20 : 10, radial: 3 }), m.leather, { uv: false });
    for (let k = 0; k < nl; k++) { const t = 0.3 + k / (nl - 1) * 0.38, r = radAt(t), z = -L / 2 + L * t; rod(En, [Math.cos(thS) * r, Math.sin(thS) * r, z], [sd * (GW / 2 - 0.01), GF + 0.15, GZ + (z - GZ) * 0.5], 0.0035, m.rope, 3); }
  }
  // ---- the fins: a timber frame over canvas, the owner's colour as the panel inside the frame
  const z0 = -L / 2 + 0.06, z1 = -L / 2 + 0.5, fs = R * 0.85;
  const finPts = (k) => [[z0 + 0.06, radAt(0.03) * 0.8 * k], [z1, radAt(0.27) * 0.95], [z0 + 0.16, radAt(0.08) + fs], [z0 + 0.06, radAt(0.05) + fs]];
  const qFin = (k) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), k * PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -PI / 2));
  for (let k = 0; k < 4; k++) {
    En.add(K.extrude(finPts(1), 0.01, 0), mBuff, { q: qFin(k), uv: false });
    if (!L2) { const c = [[z0 + 0.1, radAt(0.06) + 0.04], [z1 - 0.12, radAt(0.24) + 0.03], [z0 + 0.16, radAt(0.08) + fs - 0.05], [z0 + 0.1, radAt(0.06) + fs - 0.05]]; En.add(K.extrude(c, 0.014, 0), mTC, { q: qFin(k), uv: false }); }
    // the hinged surface behind the fin: rudder (top, bottom) or elevator (sides)
    const sf = K.extrude([[0, radAt(0.05)], [-0.12, radAt(0.05)], [-0.12, radAt(0.05) + fs * 0.85], [0, radAt(0.05) + fs * 0.9]], 0.008, 0);
    on(k % 2 ? 'elevator' : 'rudder').add(sf, mTC, { q: qFin(k), uv: false, m: new THREE.Matrix4().makeTranslation(0, 0, 0) });
  }

  // ================================================================ the car: an open troop car (30 Dec, the owner:
  // "the thing under the transport looks like a bomb not a loading area", and the car "too large, make it smaller so it
  // looks more agile"). A slim boat-shaped car slung under the envelope, open above and at the sides: a shallow riveted
  // keel, a planked deck, a low coaming with stanchions and two hand-rails round it and cargo netting laced between,
  // two benches back to back down the middle for the troops, the little glazed wheelhouse at the bow (no one to be
  // seen), the copper engine aft, the stern gate that lets down as a ramp and the rope ladder through the deck.
  const fz = GL / 2, az = -GL / 2, h = GW / 2, fl = cy(GF);              // in the car's frame: bow, stern, half-width, deck
  const wAt = (z) => h * (z > fz - 0.16 ? Math.sqrt(Math.max(0, 1 - ((z - (fz - 0.16)) / 0.16) ** 2)) * 0.85 + 0.15 * (1 - (z - (fz - 0.16)) / 0.16) : z < az + 0.05 ? 0.85 + 0.15 * (z - az) / 0.05 : 1);
  // the keel: half a squashed lathe under the deck, bow to stern
  const kp = [[0, az + 0.01], [0.7, az + 0.03], [0.95, az + 0.09], [1, az + 0.2], [1, fz - 0.2], [0.85, fz - 0.08], [0.45, fz - 0.015], [0, fz]];
  Car.add(new THREE.LatheGeometry((L2 ? [kp[0], kp[2], kp[4], kp[5], kp[7]] : kp).map(([r, y]) => new THREE.Vector2(r, y)), seg(16, 6), -PI / 2, PI), mHouse, { pos: [0, fl, 0], rot: [PI / 2, 0, 0], scale: [h, 1, 0.07] });
  Car.add(C.cbox(K, 2 * h - 0.01, 0.012, GL - 0.06, 0), mAsh, { pos: [0, fl + 0.006, -0.01] });
  if (L0) for (let i = 1; i < 6; i++) Car.add(C.cbox(K, 0.003, 0.002, GL - 0.12, 0), m.dark, { pos: [-h + i * (2 * h) / 6, fl + 0.013, -0.02] });
  // the coaming, the stanchions and the two rails, following the car's plan (narrowing to the bow)
  const ns = L0 ? 9 : L1 ? 5 : 3, zs = Array.from({ length: ns }, (_, i) => az + 0.03 + i * (GL - 0.2) / (ns - 1));
  for (const sd of [1, -1]) {
    const edge = (y) => zs.map((z) => [sd * wAt(z), fl + y, z]).concat([[sd * 0.03, fl + y, fz - 0.025]]);
    Car.add(K.tube(edge(0.025), 0.022, { seg: L0 ? 20 : L1 ? 8 : 4, radial: L2 ? 3 : 4 }), mHouse, { uv: false });
    if (!L2) { Car.add(K.tube(edge(0.09), 0.005, { seg: L0 ? 20 : 8, radial: 4 }), m.brass, { uv: false }); }
    Car.add(K.tube(edge(0.15), 0.007, { seg: L0 ? 20 : L1 ? 8 : 4, radial: L2 ? 3 : 4 }), L2 ? mAsh : m.brass, { uv: false });
    if (!L2) for (const z of zs) rod(Car, [sd * wAt(z), fl + 0.02, z], [sd * wAt(z), fl + 0.155, z], 0.005, m.dark, 4);
    // the netting: cords crossing between the coaming and the upper rail, up close
    if (L0) for (let i = 0; i < zs.length - 1; i++) for (const [a, b] of [[0.045, 0.15], [0.15, 0.045]]) rod(Car, [sd * wAt(zs[i]), fl + a, zs[i]], [sd * wAt(zs[i + 1]), fl + b, zs[i + 1]], 0.0018, m.rope, 3);
  }
  // the benches: two back to back down the middle, a back plank between them, the owner's colour on the cushions
  const bz0 = az + 0.15, bz1 = fz - 0.2, bl = bz1 - bz0;
  for (const sd of [1, -1]) {
    Car.add(C.cbox(K, 0.045, 0.012, bl, 0), mAsh, { pos: [sd * 0.04, fl + 0.05, (bz0 + bz1) / 2] });
    if (!L2) Car.add(C.cbox(K, 0.04, 0.008, bl - 0.02, 0), mTC, { pos: [sd * 0.04, fl + 0.06, (bz0 + bz1) / 2] });
    if (!L2) for (const z of [bz0 + 0.02, bz1 - 0.02]) Car.add(C.cbox(K, 0.035, 0.045, 0.01, 0), m.dark, { pos: [sd * 0.04, fl + 0.025, z] });
  }
  if (!L2) Car.add(C.cbox(K, 0.012, 0.07, bl, 0), mAsh, { pos: [0, fl + 0.085, (bz0 + bz1) / 2] });
  // the wheelhouse at the bow: a small plated box, glazed all round above the waist, a curved roof (the pilot inside)
  const wz = fz - 0.12, ww = 0.15, wh = 0.13, wd = 0.11;
  Car.add(C.cbox(K, ww, 0.06, wd, L0 ? 0.008 : 0), mHouse, { pos: [0, fl + 0.03, wz] });
  Car.add(C.cbox(K, ww - 0.01, wh - 0.06, wd - 0.01, 0), mWin, { pos: [0, fl + 0.06 + (wh - 0.06) / 2, wz] });
  if (!L2) for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) Car.add(C.cbox(K, 0.012, wh - 0.06, 0.012, 0), mHouse, { pos: [x * (ww / 2 - 0.004), fl + 0.06 + (wh - 0.06) / 2, wz + z * (wd / 2 - 0.004)] });
  Car.add(new THREE.CylinderGeometry(ww / 2 + 0.01, ww / 2 + 0.01, wd + 0.02, seg(12, 6), 1, false, PI / 2, PI), mHouse, { pos: [0, fl + wh, wz], rot: [PI / 2, 0, 0], scale: [1, 1, 0.4] });
  // the engine aft: a copper drum with its stack raked back, on the cross-shaft to the outriggers
  Car.add(K.cyl(0.05, 0.055, 0.1, seg(10, 5)), m.copper, { pos: [0, fl + 0.06, az + 0.08] });
  Car.add(K.cyl(0.016, 0.02, 0.2, seg(8, 3), true), m.dark, { pos: [0, fl + 0.2, az + 0.06], rot: [-0.25, 0, 0] });
  // the stern gate (its own bone, `hatch`): shut it stands as the car's stern; at loading it lets down as a ramp
  const Hg = on('hatch');
  Hg.add(L2 ? new THREE.BoxGeometry(2 * h * 0.82, 0.13, 0.014) : C.cbox(K, 2 * h * 0.82, 0.13, 0.014, 0), mAsh, { pos: [0, 0.075, 0] });
  if (!L2) for (const y of [0.035, 0.075, 0.115]) Hg.add(C.cbox(K, 2 * h * 0.84, 0.008, 0.018, 0), m.dark, { pos: [0, y, 0] });
  // the winch's drum under the deck before the ladder's opening (its crank turning as the cradle goes down)
  const Dr = on('drum');
  if (!L2) Dr.add(K.cyl(0.03, 0.03, 0.14, seg(10, 5)), m.dark, { rot: [0, 0, PI / 2], pos: [0, -0.1 - 0.02, 0] });
  // the cross-shaft to the outriggers, under the deck
  if (!L2) rod(Car, [-h - 0.01, fl - 0.02, cz(OZ)], [h + 0.01, fl - 0.02, cz(OZ)], 0.008, mTube);
  // ---- the outriggers: light braced booms of ash and tube, the bearing, the belt up to the propeller's pulley
  for (const sd of [1, -1]) {
    const S = sd > 0 ? 'l' : 'r', hub = [sd * OX, cy(OY), cz(OZ)];
    rod(Car, [sd * h, fl + 0.06, cz(OZ) + 0.06], hub, 0.01, mAsh);
    if (!L2) rod(Car, [sd * (h - 0.02), fl + 0.2, cz(OZ)], hub, 0.006, mTube);
    if (!L2) rod(Car, [sd * h, fl + 0.06, cz(OZ) - 0.08], hub, 0.003, m.steel, 3);
    Car.add(C.cbox(K, 0.05, 0.05, 0.1, 0), m.dark, { pos: [hub[0], hub[1], hub[2] - 0.03] });
    if (!L2) rod(Car, [sd * (h + 0.01), fl + 0.08, cz(OZ)], [sd * (OX - 0.02), hub[1] + 0.02, hub[2] - 0.02], 0.004, m.leather, 3);
    const Bl = on('blades_' + S);
    for (let b = 0; b < (L2 ? 2 : 4); b++) Bl.add(C.cbox(K, 0.03, 0.34, 0.01, 0), m.walnut, { rot: [0.25, 0, b * PI / (L2 ? 1 : 2) + 0.4] });
    if (!L2) Bl.add(K.ball(0.025, 6, 4), m.brass, {});
    on('blur_' + S).add(new THREE.CircleGeometry(0.17, seg(20, 8)), m.disc, { rot: [0, PI, 0], uv: false });
  }
  // running lamps on the bow's shoulders, a small searchlight under the bow
  if (!L2) Car.add(K.ball(0.014, 5, 3), mRed, { pos: [ww / 2 + 0.006, fl + wh - 0.01, wz + wd / 2 - 0.01] });
  if (!L2) Car.add(K.ball(0.014, 5, 3), mGreen, { pos: [-ww / 2 - 0.006, fl + wh - 0.01, wz + wd / 2 - 0.01] });
  if (!L2) Car.add(K.cyl(0.03, 0.025, 0.04, 8), m.brass, { pos: [0, fl - 0.05, fz - 0.1], rot: [PI / 2 + 0.6, 0, 0] });
  // ---- the Afterburner (boost): each engine's exhaust stub on the outrigger, and in it a jet of blue flame (its own
  // bone, shown only while the boost lasts: the engines flaring, the flame drawn long and flickering)
  const mJet = M.glow(0xa8d4ff, 3, { night: 4.5 }), mJetCore = M.glow(0xffffff, 4, { night: 5 });
  for (const sd of [1, -1]) {
    const S = sd > 0 ? 'l' : 'r', ex = [sd * (OX + 0.04), cy(OY) + 0.035, cz(OZ) - 0.05];
    if (!L2) Car.add(K.cyl(0.014, 0.016, 0.06, seg(8, 4), true), m.dark, { pos: [ex[0], ex[1], ex[2] + 0.02], rot: [PI / 2, 0, 0] });
    const Fj = on('flame_' + S);
    Fj.add(K.cone(0.024, 0.3, seg(10, 5), true), mJet, { pos: [0, 0, -0.15], rot: [-PI / 2, 0, 0], uv: false, shadow: false });
    if (!L2) Fj.add(K.cone(0.011, 0.1, seg(8, 4), true), mJetCore, { pos: [0, 0, -0.05], rot: [-PI / 2, 0, 0], uv: false, shadow: false });
  }
  // ---- the ladder (unrolled by its scale), the cradle's cables (paid out by theirs) and the cradle: a timber frame with
  // iron corner shoes and hooks, the four cables to a ring under the winch
  const Ld = on('ladder');
  for (const sd of [1, -1]) Ld.add(K.cyl(0.005, 0.005, DOWN, 3, true), m.rope, { pos: [sd * 0.05, -DOWN / 2, 0] });
  if (!L2) for (let i = 0; i < (L0 ? 18 : 9); i++) Ld.add(C.cbox(K, 0.1, 0.01, 0.014, 0), m.oak, { pos: [0, -0.1 - i * (DOWN - 0.15) / (L0 ? 18 : 9), 0] });
  on('cables').add(K.cyl(0.004, 0.004, 1, 3, true), m.steel, { pos: [0, -0.5, 0] });
  const Wn = on('winch');
  for (const [x, z, w, d] of [[0.15, 0, 0.03, 0.44], [-0.15, 0, 0.03, 0.44], [0, 0.2, 0.33, 0.03], [0, -0.2, 0.33, 0.03]]) Wn.add(C.cbox(K, w, 0.03, d, 0), mFrame, { pos: [x, -0.1, z] });
  if (!L2) for (const [x, z] of [[0.15, 0.2], [-0.15, 0.2], [0.15, -0.2], [-0.15, -0.2]]) { Wn.add(C.cbox(K, 0.045, 0.045, 0.045, 0), m.dark, { pos: [x, -0.1, z] }); rod(Wn, [x, -0.08, z], [0, 0, 0], 0.003, m.steel, 3); }
  if (!L2) Wn.add(new THREE.TorusGeometry(0.03, 0.008, 4, 8), m.dark, { rot: [PI / 2, 0, 0], uv: false });
  // ---- lights and smoke
  K.light({ bone: 'car', pos: [0, fl + 0.09, wz], color: K.PAL.lamp, size: 0.5, day: 0.03, night: 0.7, label: 'wheelhouse lamps' });
  K.light({ bone: 'car', pos: [0, fl - 0.12, fz - 0.15], color: 0xfff0c0, size: 1.0, day: 0, night: 0.5 });
  // the Afterburner (actors.js plays these while the snapshot's boost bit is set: when 'boost', rate.boost): a blue-white
  // glow at each jet, by day too; the jets' hot breath; a long white streak of vapour left behind each engine; the
  // stack's smoke thickening
  for (const sd of [1, -1]) {
    const jet = [sd * (OX + 0.04), cy(OY) + 0.035, cz(OZ) - 0.2];
    K.light({ bone: 'car', pos: jet, color: 0x8fc4ff, size: 0.9, day: 0.9, night: 2.2, flicker: 0.6, when: 'boost', label: 'afterburner' });
    K.emit('exhaust', { bone: 'car', pos: jet, dir: [0, 0.1, -1], rate: 30, when: 'boost', life: 0.35, speed: 0.9, spread: 0.08, size: [0.05, 0.14], color: 0x9fc8ff, label: 'afterburner' });
    K.emit('steam', { bone: 'car', pos: [jet[0], jet[1], jet[2] - 0.05], dir: [0, 0.05, -1], rate: 22, when: 'boost', life: 1.3, speed: 0.15, spread: 0.03, size: [0.05, 0.28], alpha: 0.55, label: 'afterburner trail' });
  }
  K.emit('smoke', { bone: 'car', pos: [0, fl + 0.31, az + 0.03], dir: [0, 0.3, -1], rate: { idle: 2, fly: 3, walk: 3, boost: 12, death: 0 }, life: 1.4, speed: 0.4, spread: 0.1, size: [0.03, 0.16], color: 0x3a3634, color2: 0x9a9590, alpha: 0.35 });
  void L1; void mBlue; void qUp;
}
