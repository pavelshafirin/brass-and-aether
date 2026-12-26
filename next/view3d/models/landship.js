// Landship (Brass Concord): the boss, a land battleship and the Ironclad's big brother. Four of the library's unit
// tracks (the Ironclad's, grown), the fore pair on king-pins that steer, under skirts with the owner's colour on their
// top edges; a flared warship hull of the Ironclad's warm gunmetal plate with a sheer strake in the owner's colour,
// brass beading, portholes and a ram plough; on deck from bow to stern: the main battery, a big cast gunmetal turret
// (the Ironclad's grown, its band in the owner's colour, the commander in his cupola) with a heavy gun that trains;
// the bridge with its officer on the open wing, the mast and the lookout in the crow's nest; the boiler casing, its
// furnace grates glowing, with two banded funnels; the ship's boats on davits; the aft deckhouse with the two
// anti-air domes; flame sponsons on the flanks; ventilators, ready-use lockers, railings and crew at their stations.
// Built on the model contract (MODELS.md) with the Concord parts library. See roster/concord.md, "Landship".
//
// `attack` (3.2 s): the main gun fires at `hit`: the barrel slams back, the turret jolts, the hull rocks back on its
// aft tracks and settles. The turret takes the `aim` channel (the angle to the target while the hull swings onto it),
// the gun the `pitch` channel. `death`: the boilers burst; the turret is blown up and off and comes down askew on the
// port fender, the funnels topple, the hull sags broken-backed and burns.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const TX = 0.6, TW = 0.32, TK = 0.06;                      // track units: centre x either side, belt width, link
const TZ = [0.8, -0.8];                                    // the fore and aft units' centres
const TRK = { length: 1.3, width: TW, sprocket: 0.24, idler: 0.2, wheels: 5, wheel: 0.13, rollers: 2, thick: TK, pitch: 0.085 };
const RIG = C.trackRig(TRK), WRAP = 64;
const HB = 0.5, DECK = 1.02, HL = 3.2, HW = 0.8;           // hull bottom, deck, length, half-width at the fenders
const BH = 0.75, BU = BH - 0.4;                             // the bridge house's height, and how far that lifts the bridge
const TR = 0.5, GT = [0, DECK, 0.78];                       // the main turret: wall radius, ring centre
const GUN = { length: 1.3, bore: 0.062 };
const BR = 0.06;                                            // the bridge's z
const FUN = [-0.44, -0.8];                                 // the funnels' z
const AA = [[0.4, -0.8], [-0.4, -0.8]];                  // anti-air domes (x, z)
const SPON = [0.8, 0.1];                                   // flame sponsons (x either side, z)


// Crew are drawn larger than the model's scale: the engine draws infantry at 1.5 and this kind at about 1.15, so a
// figure at the Rifleman's size would look a child beside him. Each crewman is the library's figure scaled by CREW
// about his own feet (or seat), so stations, rails and hatches are laid out round men of 0.70 x CREW.
const CREW = 1.3;
function crew(K, bone, o) {
  const T = K.THREE, { pos = [0, 0, 0], rot = [0, 0, 0], ...rest } = o;
  return C.figCrew(K, bone, { ...rest, m: new T.Matrix4().compose(new T.Vector3(...pos), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(CREW, CREW, CREW)) });
}
export const meta = {
  id: 'landship', name: 'Landship', kind: 'unit', faction: 'concord', class: 'boss', radius: 1.45, height: 2.7,
  stride: 1.6,
  clips: {
    idle: { dur: 6, loop: true, fps: 15 },
    walk: { dur: 1, loop: true, frames: 32, dist: 1.6 },
    attack: { dur: 3.2, loop: true, fps: 30, hit: 0.05 },
    death: { dur: 3.0, loop: false, fps: 30 },
  },
  aim: [{ bone: 'turret', share: 1 }],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 },
    { bone: 'bogie_fl', channel: 'steer', axis: [0, 1, 0], rate: 0.15 }, { bone: 'bogie_fr', channel: 'steer', axis: [0, 1, 0], rate: 0.15 },
    { bone: 'bogie_al', channel: 'steer', axis: [0, 1, 0], rate: -0.05 }, { bone: 'bogie_ar', channel: 'steer', axis: [0, 1, 0], rate: -0.05 },
    // the anti-air domes follow their own turrets (data.json weapons 2 and 3: the port and starboard Aft Anti-Air
    // Turrets), which the engine passes as aim2 / aim3 and pitch2 / pitch3
    { bone: 'aa_p', channel: 'aim2', axis: [0, 1, 0], rate: 1 }, { bone: 'aa_s', channel: 'aim3', axis: [0, 1, 0], rate: 1 },
    { bone: 'aa_p_guns', channel: 'pitch2', axis: [1, 0, 0], rate: -1 }, { bone: 'aa_s_guns', channel: 'pitch3', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch', 'trackL', 'trackR', 'steer', 'aim2', 'aim3', 'pitch2', 'pitch3'],
  trackWidth: 2 * TX, treadRate: RIG.rep, trackWrap: WRAP,
};
for (const [S, ch] of [['l', 'trackL'], ['r', 'trackR']]) for (const F of ['f', 'a']) {
  const pre = 't' + F + S + '.';
  meta.drivers.push({ bone: pre + 'sprocket', channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rs }, { bone: pre + 'idler', channel: ch, axis: [1, 0, 0], rate: 1 / RIG.ri });
  for (let i = 0; i < RIG.n; i++) meta.drivers.push({ bone: pre + 'wheel' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rw });
  for (let i = 0; i < RIG.rl.length; i++) meta.drivers.push({ bone: pre + 'roller' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rr });
}

const HIT = meta.clips.attack.hit, ADUR = meta.clips.attack.dur, IW = TAU / meta.clips.idle.dur;
function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { hy: 0, hp: 0, hr: 0, recoil: 0, flash: 0, turret: 0, tkick: 0, gunP: 0, look: 0, cmdr: 1, die: -1, sweep: 0 };
  s.look = 1.2 * Math.sin(t * IW + 0.5); s.sweep = 0.8 * Math.sin(t * IW * 0.5);
  if (clip === 'idle') { s.hy = 0.003 * Math.sin(t * IW * 30); s.turret = 0.05 * Math.sin(t * IW); s.gunP = 0.02 * Math.sin(t * IW * 2 + 0.5); }
  else if (clip === 'walk') { const p = phase * TAU; s.hp = 0.008 * Math.sin(p); s.hr = 0.005 * Math.sin(p * 2 + 0.7); s.hy = 0.004 * Math.sin(p * 2) + 0.0015 * Math.sin(p * 19); }
  else if (clip === 'attack') {
    const u = (phase - HIT) * ADUR;
    s.cmdr = 0;
    s.recoil = u < 0 ? 0 : u < 0.05 ? u / 0.05 : u < 0.2 ? 1 : 1 - smooth((u - 0.2) / 0.8);
    s.flash = u >= 0 && u < 0.08 ? 1 - u / 0.08 : 0;
    s.hp = u < 0 ? 0 : -0.035 * Math.exp(-u * 2.6) * Math.cos(u * 6) * smooth(u / 0.04);
    s.tkick = u < 0 ? 0 : -0.025 * Math.exp(-u * 6) * smooth(u / 0.03);
    s.gunP = u < 0 ? 0 : 0.06 * Math.exp(-u * 4) * smooth(u / 0.03);
  } else if (clip === 'death') { s.die = phase; s.cmdr = 0; }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.hull.position.y += s.hy; B.hull.rotation.set(s.hp, 0, s.hr);
  B.turret.rotation.y += s.turret;
  B.tbody.rotation.x = s.tkick;
  B.gun.rotation.x -= s.gunP;
  B['cannon.barrel'].translateZ(-0.28 * s.recoil);
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  B.cmdr.position.y -= 0.3 * (1 - s.cmdr); if (s.cmdr < 0.05) B.cmdr.scale.setScalar(1e-4);
  B['look.head'].rotation.y = s.look;
  B.searchlight.rotation.y = s.sweep;
  if (s.die >= 0) {
    // the boilers burst: the turret thrown up, turning over, and down askew on the port fender; the funnels toppling
    // outboard; the hull's back broken at the boiler room
    const k = s.die, up = smooth(k / 0.25), fall = smooth((k - 0.2) / 0.45), sag = smooth((k - 0.1) / 0.5);
    B.turret.position.y += 1.4 * up - 1.4 * up * fall - 0.62 * fall; B.turret.position.x += 0.75 * fall; B.turret.position.z -= 0.2 * fall;
    B.turret.rotation.z = -0.9 * fall; B.turret.rotation.x = 0.5 * up - 0.2 * fall;
    B.funnels.rotation.z = -1.2 * smooth((k - 0.15) / 0.45); B.funnels.position.x -= 0.2 * smooth((k - 0.15) / 0.45);
    B.hull.position.y -= 0.12 * sag; B.hull.rotation.x += 0.05 * sag; B.mast.rotation.x = -0.9 * smooth((k - 0.25) / 0.4);
    B.cmdr.scale.setScalar(1e-4);
    // the crew gone in the burst's flash (they stood on at their stations on the burnt-out wreck)
    if (k > 0.04) { B.crew.scale.setScalar(1e-4); B.lookout.scale.setScalar(1e-4); }
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2, M = K.M;
  const m = Object.assign({}, C.mats(K), { plate: M.plate({ color: 0x5c5852, metal: 0.35, rough: 0.7, rep: [1.7, 1.7] }) });
  const mCast = M.iron({ color: 0x5e5a54, metal: 0.55, rough: 0.74, bump: 1.6 }), mDeck = M.wood({ color: 0xb8a582 });
  const mFire = M.glow(K.PAL.fire, 1.6, { night: 4.2, flicker: 0.7, color: 0x1a0a04, rough: 0.5 }), mLamp = M.lamp(K.PAL.lamp, 0.05, 1.6), mFlash = M.glow(0xff9640, 3.2, { ao: 0 });
  const mRed = M.glow(0xff3020, 1.5, { night: 3 }), mGreen = M.glow(0x30ff60, 1.5, { night: 3 }), mPilot = M.glow(0x6aa8ff, 2, { night: 3 });
  const mBoat = M.wood({ color: 0x8a6440 }), mCanvas = M.cloth(0xb8ad90), mHaz = M.paint({ color: 0x6a6660, team: 0.86 }), mBlack = M.iron({ color: 0x24221f, rough: 0.8 });
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const ghostAt = (n) => lod >= n;                         // a figure built only as bones from this LOD on
  K.bone('hull', { pos: [0, 0, 0] });
  K.bone('turret', { parent: 'hull', pos: GT });
  K.bone('tbody', { parent: 'turret', pos: [0, 0, -TR] });
  K.bone('gun', { parent: 'tbody', pos: [0, 0.24, TR + 0.36] });
  K.bone('flash', { parent: 'gun', pos: [0, 0, GUN.length + 0.16] });
  K.bone('cmdr', { parent: 'tbody', pos: [0.22, 0.44, TR - 0.18] });
  K.bone('crew', { parent: 'hull', pos: [0, 0, 0] });         // (the deck's crew: gone in the burst, see pose)
  K.bone('funnels', { parent: 'hull', pos: [0, DECK + 0.3, -0.62] });
  K.bone('mast', { parent: 'hull', pos: [0, DECK + BU + 0.43, BR - 0.14] });
  K.bone('lookout', { parent: 'mast', pos: [0, 1.02, 0] });
  K.bone('searchlight', { parent: 'hull', pos: [0, DECK + BU + 0.78, BR + 0.12] });
  for (const [S, x] of [['p', 1], ['s', -1]]) { K.bone('aa_' + S, { parent: 'hull', pos: [AA[x > 0 ? 0 : 1][0], DECK + 0.26, AA[0][1]] }); K.bone('aa_' + S + '_guns', { parent: 'aa_' + S, pos: [0, -0.1, 0.04] }); }
  for (const [F, z] of [['f', TZ[0]], ['a', TZ[1]]]) for (const [S, sd] of [['l', 1], ['r', -1]]) K.bone('bogie_' + F + S, { pos: [sd * TX, 0, z] });
  const H = C.part(K, 'hull', {}, 'hull'), Tb = C.part(K, 'tbody', { pos: [0, 0, TR] }, 'turret'), Fn = C.part(K, 'funnels', {}, 'funnels'), Ms = C.part(K, 'mast', {}, 'mastP');
  const rod = (P, a, b, r, mat, n = 6) => P.rod(a, b, r, mat, { seg: L2 ? 3 : n, open: true });
  const rail = (P, a, b, n, h = 0.3) => { if (!L0) return; P.add(K.tube([[a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]]], 0.006, { seg: 1, radial: 3 }), m.brass, { uv: false }); for (let i = 0; i <= n; i++) { const k = i / n; rod(P, [a[0] + (b[0] - a[0]) * k, a[1], a[2] + (b[2] - a[2]) * k], [a[0] + (b[0] - a[0]) * k, a[1] + h, a[2] + (b[2] - a[2]) * k], 0.006, m.dark, 3); } };

  // ================================================================ four track units: the fore pair steer on king-pins
  for (const F of ['f', 'a']) for (const [S, sd] of [['l', 1], ['r', -1]]) {
    C.unitTrack(K, 'bogie_' + F + S, { ...TRK, side: sd, name: 't' + F + S, pos: [0, 0, -(RIG.zs + RIG.zi) / 2] });
    const B = C.part(K, 'bogie_' + F + S, {}, 'bg' + F + S);
    // the king-pin's bearing on top of the unit, the frame along its inner side with the bogie springs
    B.add(K.cyl(0.12, 0.14, 0.12, seg(14, 6)), m.dark, { pos: [-sd * 0.05, RIG.ytop + 0.07, 0] });
    if (!L2) { B.add(C.cbox(K, 0.04, 0.16, RIG.L * 0.8, 0), m.dark, { pos: [-sd * (TW / 2 + 0.02), RIG.yw + 0.08, 0] }); B.add(K.cyl(0.13, 0.13, 0.02, seg(14, 6), true), m.brass, { pos: [-sd * 0.05, RIG.ytop + 0.12, 0] }); }
    if (L0) for (let i = 0; i < 4; i++) B.add(C.cbox(K, 0.05, 0.03, 0.14, 0), m.steel, { pos: [-sd * (TW / 2 + 0.03), RIG.yw + 0.2, -0.45 + i * 0.3] });
  }
  // ================================================================ the hull
  // a flared warship hull: narrow at the keel between the tracks, out over the fenders, tumblehome up to the deck
  const bow = HL / 2, st = -HL / 2, yF = RIG.ytop + 0.12;
  H.add(C.hull(THREE, [
    [0.42, HB, bow - 0.4], [-0.42, HB, bow - 0.4], [0.42, HB, st + 0.2], [-0.42, HB, st + 0.2],
    [HW, yF + 0.04, bow - 0.5], [-HW, yF + 0.04, bow - 0.5], [HW, yF + 0.04, st + 0.12], [-HW, yF + 0.04, st + 0.12],
    [HW - 0.1, DECK, bow - 0.56], [-HW + 0.1, DECK, bow - 0.56], [HW - 0.1, DECK, st + 0.06], [-HW + 0.1, DECK, st + 0.06],
    [0.24, DECK + 0.05, bow], [-0.24, DECK + 0.05, bow], [0, 0.72, bow + 0.06], [0.44, DECK - 0.04, st], [-0.44, DECK - 0.04, st]]), m.plate);
  // deck planking with iron margins (a pale scrubbed deck), the sheer strake in the owner's colour, brass beading
  H.add(new THREE.BoxGeometry(2 * HW - 0.26, 0.012, HL - 0.7), mDeck, { pos: [0, DECK + 0.006, -0.24], uv: false });
  if (L0) for (let i = -6; i <= 6; i++) H.add(new THREE.BoxGeometry(0.004, 0.003, HL - 0.72), m.woodDark, { pos: [i * 0.12, DECK + 0.013, -0.24], uv: false });
  for (const sd of [1, -1]) {
    H.add(C.cbox(K, 0.02, 0.09, HL - 0.66, 0), m.platePaint, { pos: [sd * (HW - 0.065), DECK - 0.08, -0.22], rot: [0, 0, sd * 0.32] });
    if (!L2) H.add(new THREE.BoxGeometry(0.016, 0.016, HL - 0.6), m.brass, { pos: [sd * (HW - 0.03), yF + 0.06, -0.2], uv: false });
    // portholes along the side (lit)
    if (!L2) for (let i = 0; i < (L0 ? 8 : 4); i++) H.add(K.cyl(0.03, 0.03, 0.008, L0 ? 8 : 5), mLamp, { pos: [sd * (HW - 0.045), (yF + DECK) / 2 + 0.03, 0.9 - i * (L0 ? 0.3 : 0.6)], rot: [0, 0, PI / 2 + sd * 0.32], uv: false });
    // the skirts: armour plates over the tracks, their top edge in the owner's colour
    H.add(C.cbox(K, 0.03, 0.24, HL - 0.4, 0), m.plate, { pos: [sd * (HW + 0.02), yF - 0.08, -0.04] });
    H.add(C.cbox(K, 0.034, 0.05, HL - 0.4, 0), m.platePaint, { pos: [sd * (HW + 0.022), yF + 0.02, -0.04] });
    if (L0) for (let i = 0; i < 7; i++) H.add(new THREE.BoxGeometry(0.036, 0.22, 0.008), m.dark, { pos: [sd * (HW + 0.02), yF - 0.08, 1.32 - i * 0.44], uv: false });
  }
  // fenders (tread plate) over the units, the ram plough at the bow with hazard stripes and teeth
  for (const sd of [1, -1]) H.add(C.cbox(K, TW + 0.1, 0.03, HL - 0.24, 0), m.plate, { pos: [sd * TX, yF, -0.02] });
  H.add(C.hull(THREE, [[0.36, 0.2, bow - 0.3], [-0.36, 0.2, bow - 0.3], [0.4, 0.5, bow - 0.28], [-0.4, 0.5, bow - 0.28], [0, 0.16, bow + 0.16], [0, 0.46, bow + 0.08], [0.2, 0.17, bow + 0.04], [-0.2, 0.17, bow + 0.04]]), m.dark);
  if (!L2) for (const sd of [1, -1]) for (let i = 0; i < 3; i++) H.add(C.cbox(K, 0.05, 0.025, 0.2, 0), mHaz, { pos: [sd * (0.1 + i * 0.09), 0.3 + i * 0.05, bow - 0.02 - i * 0.07], rot: [0.5, sd * 0.6, 0] });
  if (L0) for (let i = -2; i <= 2; i++) H.add(new THREE.ConeGeometry(0.03, 0.1, 4), m.steel, { pos: [i * 0.07, 0.18, bow + 0.12 - Math.abs(i) * 0.05], rot: [PI / 2, 0, 0], uv: false });
  // hawse anchors on the bow, the jack staff and its pennant
  if (!L2) for (const sd of [1, -1]) { H.add(C.cbox(K, 0.02, 0.2, 0.05, 0), mBlack, { pos: [sd * 0.5, 0.86, bow - 0.42], rot: [0, 0, sd * 0.3] }); H.add(C.cbox(K, 0.02, 0.04, 0.16, 0), mBlack, { pos: [sd * 0.52, 0.76, bow - 0.42], rot: [0, 0, sd * 0.3] }); }
  if (!L2) { rod(H, [0, DECK + 0.05, bow - 0.08], [0, DECK + 0.45, bow - 0.08], 0.008, m.dark); H.add(K.extrude([[0, 0], [-0.22, 0.03], [0, 0.08]], 0.004, 0), m.paint, { pos: [0, DECK + 0.36, bow - 0.08], rot: [0, PI / 2, 0], uv: false }); }
  // deck railings along both sides (stanchions and a brass rail), the bow's and the stern's
  for (const sd of [1, -1]) rail(H, [sd * (HW - 0.12), DECK, 0.95], [sd * (HW - 0.12), DECK, -1.5], 10);
  // ---- the flame sponsons: domed mounts on the flanks, the gun on its own bone, a blue pilot flame
  for (const [S, sd] of [['p', 1], ['s', -1]]) {
    H.add(new THREE.SphereGeometry(0.16, seg(14, 6), seg(8, 4), 0, TAU, 0, PI / 2), mCast, { pos: [sd * SPON[0], 0.74, SPON[1]], scale: [1, 0.85, 1], uv: false });
    H.add(K.cyl(0.18, 0.16, 0.12, seg(14, 6)), m.plate, { pos: [sd * SPON[0], 0.68, SPON[1]] });
    rod(H, [sd * (SPON[0] + 0.04), 0.8, SPON[1] + 0.06], [sd * (SPON[0] + 0.14), 0.8, SPON[1] + 0.34], 0.026, m.copper);
    if (!L2) H.add(K.cyl(0.035, 0.03, 0.05, 8, true), m.brass, { pos: [sd * (SPON[0] + 0.145), 0.8, SPON[1] + 0.36], rot: [PI / 2, 0, 0] });
    if (!L2) H.add(K.ball(0.02, 5, 3), mPilot, { pos: [sd * (SPON[0] + 0.15), 0.8, SPON[1] + 0.4] });
    if (!L2) H.add(K.cyl(0.07, 0.07, 0.2, seg(10, 5)), m.copper, { pos: [sd * (SPON[0] - 0.04), 0.56, SPON[1] - 0.2], rot: [PI / 2, 0, 0] });
  }

  // ================================================================ the main turret: the Ironclad's, grown
  // (its frame: the ring centre on the deck; tbody rocks back on the ring's rear edge at the shot)
  Tb.add(K.cyl(TR * 0.96, TR + 0.04, 0.1, seg(28, 8)), m.platePaint, { pos: [0, 0.05, 0] });
  if (!L2) for (const d of [0, 0.1]) Tb.add(new THREE.TorusGeometry(TR + 0.03 - d * 0.3, 0.01, 3, seg(28, 8)), m.brass, { pos: [0, 0.005 + d, 0], rot: [PI / 2, 0, 0], uv: false });
  // the cast dome, its shoulder painted in the owner's colour round a bare crown (as the Ironclad's): from the game
  // camera the turret is a ring of his colour, where a lone roundel was all of him it showed before
  Tb.add(new THREE.SphereGeometry(TR, seg(28, 8), seg(7, 2), 0, TAU, 0, 0.75), mCast, { pos: [0, 0.1, -0.02], scale: [1, 0.7, 1.12], uv: false });
  Tb.add(new THREE.SphereGeometry(TR, seg(28, 8), seg(5, 2), 0, TAU, 0.75, PI / 2 - 0.75), m.platePaint, { pos: [0, 0.1, -0.02], scale: [1, 0.7, 1.12], uv: false });
  // the mantlet (brass) and the gun on its trunnions: long, heavy, a twin recoil system over it and a slotted brake
  Tb.add(C.hull(THREE, [[0.22, 0.12, 0.42], [-0.22, 0.12, 0.42], [0.22, 0.38, 0.38], [-0.22, 0.38, 0.38], [0.18, 0.14, 0.56], [-0.18, 0.14, 0.56], [0.18, 0.34, 0.54], [-0.18, 0.34, 0.54]]), m.brass);
  C.cannon(K, 'gun', { name: 'cannon', length: GUN.length, bore: GUN.bore, recoil: 'twin', brake: 'slotted', travel: 0.28 });
  C.part(K, 'flash', {}, 'flashP').add(K.ball(0.18, 6, 4), mFlash, { scale: [1, 1, 2] });
  // the commander's cupola, the rangefinder ears, a hatch, the roundel in the owner's colour on the roof
  Tb.add(K.cyl(0.11, 0.12, 0.12, seg(12, 5)), mCast, { pos: [0.22, 0.42, -0.18] });
  if (!L2) Tb.add(K.cyl(0.115, 0.115, 0.02, seg(12, 5), true), m.brass, { pos: [0.22, 0.485, -0.18] });
  crew(K, 'cmdr', { name: 'cmdrF', pos: [0, -0.62, 0], pose: 'rest', ghost: ghostAt(2) });
  Tb.add(C.cbox(K, 1.12, 0.06, 0.08, L0 ? 0.01 : 0), mCast, { pos: [0, 0.3, -0.12] });
  if (!L2) for (const sd of [1, -1]) Tb.add(K.cyl(0.05, 0.05, 0.05, seg(10, 5)), m.brass, { pos: [sd * 0.58, 0.3, -0.12], rot: [0, 0, PI / 2] });
  Tb.add(K.cyl(0.14, 0.14, 0.01, seg(16, 6)), m.paint, { pos: [-0.14, 0.452, 0.06] });
  if (!L2) Tb.add(C.cbox(K, 0.16, 0.02, 0.16, 0), mCast, { pos: [-0.2, 0.43, -0.3] });
  if (L0) Tb.add(new THREE.TorusGeometry(TR * 0.98, 0.012, 3, 28, PI), m.platePaint, { pos: [0, 0.18, -0.02], rot: [PI / 2, 0, PI], scale: [1, 1.12, 1], uv: false });

  // ================================================================ the bridge, its officer, the mast
  // the lower house (lit windows), the open bridge on top with its screen and wings, the officer on the port wing
  const bz = BR;
  // the lower house is tall enough for the crew as drawn (1.3 times the model) to walk in by its after door
  H.add(C.cbox(K, 0.74, BH, 0.46, L0 ? 0.02 : 0), m.plate, { pos: [0, DECK + BH / 2, bz] });
  H.add(C.cbox(K, 0.22, 0.6, 0.02, 0), m.dark, { pos: [0, DECK + 0.3, bz - 0.235] });
  if (!L2) H.add(C.cbox(K, 0.03, 0.03, 0.02, 0), m.brass, { pos: [0.07, DECK + 0.3, bz - 0.25] });
  if (!L2) for (const sd of [1, -1]) for (let i = 0; i < 2; i++) H.add(C.cbox(K, 0.004, 0.08, 0.1, 0), mLamp, { pos: [sd * 0.372, DECK + 0.55, bz - 0.1 + i * 0.2] });
  if (!L2) for (let i = 0; i < 4; i++) H.add(C.cbox(K, 0.1, 0.08, 0.004, 0), mLamp, { pos: [-0.24 + i * 0.16, DECK + 0.55, bz + 0.232] });
  H.add(C.cbox(K, 1.16, 0.03, 0.5, 0), m.plate, { pos: [0, DECK + BU + 0.41, bz] });
  // the bridge screen chest high on the crew (who are drawn 1.3 times the model)
  H.add(C.cbox(K, 0.9, 0.3, 0.03, 0), m.plate, { pos: [0, DECK + BU + 0.57, bz + 0.24] });
  H.add(C.cbox(K, 0.9, 0.04, 0.034, 0), m.platePaint, { pos: [0, DECK + BU + 0.7, bz + 0.24] });
  if (!L2) for (const sd of [1, -1]) rail(H, [sd * 0.58, DECK + BU + 0.42, bz + 0.24], [sd * 0.58, DECK + BU + 0.42, bz - 0.24], 2, 0.28);
  // canvas dodgers laced to the bridge's side rails, in the owner's colour (in their place a pale canvas sheet hung
  // in the air over the bridge with nothing holding it, at the crew's heads, and read as an odd white banner)
  if (!L2) for (const sd of [1, -1]) H.add(new THREE.PlaneGeometry(0.46, 0.17), m.cloth, { pos: [sd * 0.585, DECK + BU + 0.57, bz], rot: [0, sd * PI / 2, 0], uv: false, side: 'double' });
  crew(K, 'crew', { name: 'officer', pos: [0.42, DECK + BU + 0.425, bz + 0.1], rot: [0, 0.3, 0], pose: 'rest', ghost: ghostAt(2) });
  crew(K, 'crew', { name: 'helm', pos: [-0.12, DECK + BU + 0.425, bz + 0.1], pose: 'hold', ghost: ghostAt(1) });
  if (!L2) { H.add(K.ball(0.02, 5, 3), mRed, { pos: [0.59, DECK + BU + 0.72, bz] }); H.add(K.ball(0.02, 5, 3), mGreen, { pos: [-0.59, DECK + BU + 0.72, bz] }); }
  // the searchlight on its pedestal on the bridge, sweeping
  const Sl = C.part(K, 'searchlight', {}, 'searchP');
  Sl.add(K.cyl(0.07, 0.06, 0.12, seg(12, 5)), m.brass, { pos: [0, 0.06, 0], rot: [PI / 2, 0, 0] });
  if (!L2) Sl.add(K.cyl(0.062, 0.062, 0.005, seg(12, 5)), M.lamp(0xfff4d8, 0.2, 3), { pos: [0, 0.06, 0.062], rot: [PI / 2, 0, 0] });
  // the mast: a pole mast with a yard, the crow's nest and the lookout in it, the wireless aerial to the funnels
  rod(Ms, [0, 0, 0], [0, 1.42, 0], 0.03, m.dark);
  if (!L2) rod(Ms, [-0.4, 0.55, 0], [0.4, 0.55, 0], 0.012, m.dark);
  // the nest is sized for the lookout as drawn (1.3 times the model): its rim at his waist
  Ms.add(K.cyl(0.17, 0.14, 0.46, seg(12, 5), true), m.oak, { pos: [0, 0.97, 0] });
  if (!L2) Ms.add(K.cyl(0.13, 0.13, 0.02, seg(12, 5)), m.oak, { pos: [0, 0.74, 0] });
  crew(K, 'lookout', { name: 'look', pos: [0, -0.28, 0], pose: 'rest', ghost: ghostAt(1) });
  if (!L2) Ms.add(K.extrude([[0, 0], [-0.32, 0.035], [0, 0.09]], 0.004, 0), m.paint, { pos: [0, 1.32, 0], rot: [0, PI / 2, 0], uv: false });
  if (L0) rod(H, [0, DECK + BU + 1.8, BR - 0.14], [0, DECK + 1.3, FUN[1] - 0.1], 0.003, m.dark, 3);

  // ================================================================ the boiler casing and the funnels
  const cz = -0.62;
  H.add(C.cbox(K, 0.72, 0.3, 0.82, 0), m.plate, { pos: [0, DECK + 0.15, cz] });
  if (!L2) for (const sd of [1, -1]) for (let i = 0; i < 4; i++) { H.add(C.cbox(K, 0.004, 0.07, 0.11, 0), mFire, { pos: [sd * 0.362, DECK + 0.12, cz - 0.3 + i * 0.2] }); if (L0) for (let k = 0; k < 3; k++) H.add(new THREE.BoxGeometry(0.006, 0.072, 0.01), m.dark, { pos: [sd * 0.364, DECK + 0.12, cz - 0.33 + i * 0.2 + k * 0.03], uv: false }); }
  if (!L2) H.add(C.hull(THREE, [[0.18, 0, 0.12], [-0.18, 0, 0.12], [0.18, 0, -0.12], [-0.18, 0, -0.12], [0.12, 0.1, 0.08], [-0.12, 0.1, 0.08], [0.12, 0.1, -0.08], [-0.12, 0.1, -0.08]]), m.plate, { pos: [0, DECK + 0.3, cz + 0.02] });
  if (!L2) H.add(C.cbox(K, 0.2, 0.004, 0.12, 0), mFire, { pos: [0, DECK + 0.402, cz + 0.02] });
  for (const z of FUN) {
    const fz = z - cz;
    Fn.add(K.cyl(0.16, 0.17, 1.03, seg(18, 6), true), m.dark, { pos: [0, 0.515 - 0.3 + 0.3, fz] });
    Fn.add(K.cyl(0.172, 0.172, 0.14, seg(18, 6), true), m.platePaint, { pos: [0, 0.75, fz] });
    Fn.add(K.cyl(0.162, 0.162, 0.16, seg(18, 6), true), mBlack, { pos: [0, 0.95, fz] });
    Fn.add(K.cyl(0.175, 0.162, 0.04, seg(18, 6), true), m.brass, { pos: [0, 1.05, fz] });
    if (!L2) rod(Fn, [0.17, 0, fz + 0.03], [0.17, 0.9, fz + 0.03], 0.012, m.copper);
    if (L0) for (let i = 0; i < 7; i++) Fn.add(new THREE.BoxGeometry(0.06, 0.006, 0.006), m.dark, { pos: [-0.17, 0.1 + i * 0.12, fz], uv: false });
  }
  if (!L2) { rod(Fn, [0.12, 0.9, (FUN[0] - cz) + 0.12], [0.12, 1.1, (FUN[0] - cz) + 0.12], 0.014, m.brass); }
  // cowl ventilators round the casing (bent pipes with flared mouths, brass-lipped)
  if (!L2) for (const [x, z, r] of [[0.48, cz + 0.4, 0], [-0.48, cz + 0.4, PI], [0.48, cz - 0.45, 0], [-0.48, cz - 0.45, PI]]) {
    H.add(K.cyl(0.04, 0.04, 0.3, seg(8, 4), true), m.dark, { pos: [x, DECK + 0.15, z] });
    H.add(K.cyl(0.07, 0.045, 0.1, seg(10, 5), true), m.brass, { pos: [x, DECK + 0.34, z + 0.03], rot: [-1.1, r, 0] });
  }
  // ---- the ship's boats on davits either side of the funnels, under canvas
  for (const sd of [1, -1]) {
    const x = sd * 0.56, z = cz;
    H.add(K.lathe([[0, -0.36], [0.07, -0.28], [0.1, -0.1], [0.1, 0.1], [0.07, 0.28], [0, 0.36]], seg(8, 4)), mBoat, { pos: [x, DECK + 0.36, z], scale: [1, 0.55, 1], rot: [PI / 2, 0, 0], uv: false });
    if (!L2) H.add(C.cbox(K, 0.16, 0.02, 0.6, 0), mCanvas, { pos: [x, DECK + 0.41, z] });
    if (!L2) for (const dz of [-0.26, 0.26]) { rod(H, [sd * (HW - 0.14), DECK, z + dz], [sd * (HW - 0.14), DECK + 0.52, z + dz], 0.012, m.dark); rod(H, [sd * (HW - 0.14), DECK + 0.52, z + dz], [x, DECK + 0.52, z + dz], 0.01, m.dark); rod(H, [x, DECK + 0.52, z + dz], [x, DECK + 0.42, z + dz], 0.004, m.rope, 3); }
  }

  // ================================================================ the aft deckhouse and the anti-air domes
  H.add(C.cbox(K, 0.82, 0.26, 0.5, 0), m.plate, { pos: [0, DECK + 0.13, -1.18] });
  if (!L2) H.add(C.cbox(K, 0.3, 0.06, 0.2, 0), mLamp, { pos: [0, DECK + 0.29, -1.18] });
  for (const S of ['p', 's']) {
    const A = C.part(K, 'aa_' + S, {}, 'aaP' + S);
    A.add(K.cyl(0.15, 0.17, 0.06, seg(14, 6)), m.platePaint, { pos: [0, -0.2, 0] });
    A.add(new THREE.SphereGeometry(0.15, seg(14, 6), seg(6, 3), 0, TAU, 0, PI / 2), m.brass, { pos: [0, -0.17, 0], uv: false });
    // the twin barrels on their trunnions (aa_X_guns, raised by pitch2 / pitch3 from a rest elevation of 0.35)
    const Gs = C.part(K, 'aa_' + S + '_guns', {}, 'aaG' + S);
    for (const d of [1, -1]) Gs.add(K.cyl(0.014, 0.016, 0.36, seg(8, 4)), m.dark, { pos: [d * 0.04, 0.06, 0.17], rot: [PI / 2 - 0.35, 0, 0] });
  }
  // ---- deck stowage and crew at their stations: ready-use lockers by the turret, a gunner at the port dome, a hand
  // at the lockers; the ensign on its staff at the stern, a cable reel and oil drums
  for (const sd of [1, -1]) { H.add(C.cbox(K, 0.16, 0.14, 0.26, 0), m.plate, { pos: [sd * 0.62, DECK + 0.07, 0.62] }); if (!L2) H.add(C.cbox(K, 0.17, 0.02, 0.27, 0), m.platePaint, { pos: [sd * 0.62, DECK + 0.15, 0.62] }); }
  if (!L2) { for (const [x, z] of [[0.6, -1.46], [0.5, -1.5]]) H.add(K.cyl(0.05, 0.05, 0.13, seg(10, 5)), mBlack, { pos: [x, DECK + 0.065, z] }); H.add(K.cyl(0.08, 0.08, 0.12, seg(12, 5)), m.oak, { pos: [-0.55, DECK + 0.08, -1.46], rot: [0, 0, PI / 2] }); }
  crew(K, 'crew', { name: 'aaG', pos: [0.45, DECK, -0.52 - 0.0], rot: [0, PI, 0], pose: 'hold', ghost: ghostAt(2) });
  crew(K, 'crew', { name: 'hand', pos: [-0.46, DECK, 0.36], rot: [0, -0.6, 0], pose: 'load', ghost: ghostAt(1) });
  crew(K, 'crew', { name: 'stoker', pos: [-0.25, DECK, cz - 0.55], rot: [0, -PI / 2, 0], pose: 'rest', ghost: ghostAt(1) });
  if (!L2) { rod(H, [0, DECK + 0.26, -1.45], [0, DECK + 0.8, -1.5], 0.008, m.dark); H.add(K.extrude([[0, 0], [-0.3, 0.0], [-0.3, 0.18], [0, 0.18]], 0.004, 0), m.paint, { pos: [0, DECK + 0.6, -1.5], rot: [0, PI / 2, 0], uv: false }); }
  if (!L2) H.add(K.ball(0.025, 5, 3), mLamp, { pos: [0, DECK + 0.1, st + 0.03] });

  // ================================================================ lights, smoke, fire
  K.light({ bone: 'hull', pos: [0, DECK + 0.26, bz + 0.3], color: K.PAL.lamp, size: 0.9, day: 0.05, night: 0.8 });
  K.light({ bone: 'hull', pos: [0, DECK + 0.15, cz], color: K.PAL.fire, size: 1.3, day: 0.15, night: 0.9, flicker: 0.6 });
  K.light({ bone: 'searchlight', pos: [0, 0.06, 0.6], color: 0xfff4d8, size: 0.7, day: 0, night: 0.75, label: 'searchlight' });
  K.light({ bone: 'flash', pos: [0, 0, 0], color: 0xffb050, size: 2.6, day: 0.5, night: 1, when: 'shot' });
  // muzzles for the effects layer, each tagged with the data's weapon so the engine can pick the one that fired (the
  // engine takes them in turn today: see the report): the main gun, the flame sponsons' nozzles, the AA domes' barrels
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.04], dir: [0, 0, 1], when: 'shot', size: [0.3, 0.9], color: 0xfff0c0, weapon: 'cannon' });
  for (const sd of [1, -1]) K.emit('muzzle', { bone: 'hull', pos: [sd * 1.1, 0.78, 0.33], dir: [sd * 0.5, 0, 0.87], when: 'shot', size: [0.1, 0.3], color: 0xffa040, weapon: 'flame' });
  for (const S of ['p', 's']) K.emit('muzzle', { bone: 'aa_' + S + '_guns', pos: [0, 0.12, 0.35], dir: [0, 0.34, 0.94], when: 'shot', size: [0.08, 0.25], color: 0xfff0c0, weapon: 'autocannon' });
  for (const sd of [1, -1]) K.light({ bone: 'hull', pos: [sd * (SPON[0] + 0.15), 0.8, SPON[1] + 0.42], color: 0x6aa8ff, size: 0.35, day: 0.1, night: 0.6, flicker: 0.5 });
  for (const z of FUN) K.emit('smoke', { bone: 'funnels', pos: [0, 1.08, z - cz], dir: [0, 1, -0.2], rate: { idle: 3, walk: 6, attack: 5, death: 0 }, life: 2.6, speed: 0.6, spread: 0.15, rise: 0.3, size: [0.12, 0.55], color: 0x2a2624, color2: 0x7a7570, alpha: 0.5 });
  K.emit('steam', { bone: 'funnels', pos: [0.12, 1.12, FUN[0] - cz + 0.12], rate: { idle: 1, walk: 2 }, life: 0.8, size: [0.03, 0.12], label: 'safety valve' });
  for (const [x, z] of [[0, cz], [0.3, 0.1], [-0.4, -1.0]]) K.emit('fire', { bone: 'hull', pos: [x, DECK + 0.2, z], rate: { death: 18 }, life: 0.8, size: [0.08, 0.3], label: 'burning' });
  K.emit('smoke', { bone: 'hull', pos: [0, DECK + 0.3, cz], rate: { death: 8 }, life: 3, speed: 0.6, rise: 0.4, size: [0.2, 0.8], color: 0x1e1c1a, color2: 0x55504a, alpha: 0.6, label: 'wreck smoke' });
  void L1;
}
