// Dreadnought Zeppelin (Brass Concord): the capital airship. A rigid hull of riveted iron-grey plate over ring and
// longitudinal girders, three bands and the crest in the owner's colour; a row of gas valves under brass hoods along
// the spine and water-ballast tanks slung along the keel; cruciform fins (the owner's colour in their frames) with the
// rudder and elevators on `steer` / `climb`; gun galleries let into both flanks amidships, open platforms where the
// gunners stand at their Gatlings behind shields; a long keel gondola (the bridge forward behind raked windows, the
// crew deck aft) with the bow cannon fixed in a chin casemate (the sim aims it by turning the ship); four engine cars
// on braced pylons turning big four-bladed propellers slowly; and on the spine the flak turret, its gunner seated
// behind the shield, that turns on `aim` (with the Flak Turret research). Searchlights under the bridge at night.
// Built on the model contract (MODELS.md) with the Concord parts library. See roster/concord.md, "Dreadnought Zeppelin".
//
// Scale: the crew are 0.70 tall: the gondola is kept low (0.5 high, 1.15 long; its crew seated) so the hull, 2.9
// long and 1.0 across, dominates; the flank galleries hold the standing gunners. Origin: the hull's axis, flown at
// meta.fly (3.95). `attack` (2.2 s): the bow gun fires at the start, the galleries follow with a broadside; the ship
// pitches up and settles slowly. `attack_flak` 0.45 s: the twin flak barrels in turn. `self_destruct` (4 s): klaxons
// blink, fires break out. `death`: the hull breaks its back amidships and both halves fall.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const FLY = 3.95, L = 2.9, R = 0.5;
const GT = -R + 0.06, GH = 0.5, GL = 1.15, GW = 0.4, GZ = 0.42;   // gondola: roof under the hull, height, length, width, centre z
const GF = GT - GH;                                                // its floor
const NAC = [[0.8, -0.2, -0.25, 1], [-0.8, -0.2, -0.25, 1], [0.46, -0.42, -1.02, -1], [-0.46, -0.42, -1.02, -1]];   // engine cars: x, y, z, tractor 1 / pusher -1
const GAL = 0.62;                                                  // the galleries' z
const FLAK = [0, R + 0.01, 0.55];
const XM = 0.55;
const radAt = (t) => (t >= XM ? R * Math.sqrt(Math.max(0, 1 - ((t - XM) / (1 - XM)) ** 2)) : R * (1 - ((XM - t) / XM) ** 2.2 * 0.9));
const tOf = (z) => (z + L / 2) / L;


// Crew are drawn larger than the model's scale: the engine draws infantry at 1.5 and this kind at about 1.15, so a
// figure at the Rifleman's size would look a child beside him. Each crewman is the library's figure scaled by CREW
// about his own feet (or seat), so stations, rails and hatches are laid out round men of 0.70 x CREW.
const CREW = 1.3;
function crew(K, bone, o) {
  const T = K.THREE, { pos = [0, 0, 0], rot = [0, 0, 0], s = CREW, ...rest } = o;
  return C.figCrew(K, bone, { ...rest, m: new T.Matrix4().compose(new T.Vector3(...pos), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(s, s, s)) });
}
export const meta = {
  id: 'dreadnought', name: 'Dreadnought Zeppelin', kind: 'unit', faction: 'concord', class: 'large', radius: 1.3, height: 1.7,
  fly: FLY,
  clips: {
    idle: { dur: 6, loop: true, fps: 15 },
    fly: { dur: 6, loop: true, fps: 15 },
    attack: { dur: 2.2, loop: true, fps: 30, hit: 0 },
    attack_flak: { dur: 0.45, loop: true, fps: 30 },
    self_destruct: { dur: 4, loop: false, fps: 15 },
    death: { dur: 3, loop: false, fps: 30 },
  },
  variants: [{ name: 'flak', upgrade: 'flakTurret' }],
  aim: [{ bone: 'flak', share: 1 }],
  drivers: [{ bone: 'rudder', channel: 'steer', axis: [0, 1, 0], rate: 0.7 }, { bone: 'elevator', channel: 'climb', axis: [1, 0, 0], rate: 0.35 },
    { bone: 'body', channel: 'steer', axis: [0, 0, 1], rate: -0.12 }, { bone: 'flak_guns', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
};

function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { y: 0, pitch: 0, roll: 0, prop: t * TAU * 2.2, recoil: 0, flash: 0, ff: 0, die: -1, look: 0, gal: 0, gf: 0 };
  // heavy: a long slow bob and roll, the props turning slowly (the big blades read as turning, not as a blur)
  s.y = 0.05 * Math.sin(t * TAU / 6); s.roll = 0.012 * Math.sin(t * TAU / 8 + 1); s.pitch = 0.008 * Math.sin(t * TAU / 9);
  s.look = 0.7 * Math.sin(t * TAU / 9); s.gal = 0.4 * Math.sin(t * TAU / 7);
  if (clip === 'attack') { const u = phase * 2.2; s.recoil = u < 0.05 ? u / 0.05 : Math.exp(-(u - 0.05) * 3); s.flash = u < 0.08 ? 1 - u / 0.08 : 0; s.pitch += -0.026 * Math.exp(-u * 1.6) * Math.sin(Math.min(u * 5, PI / 2));
    // the galleries join in: a broadside of short Gatling bursts after the big gun, the guns trained outboard
    s.gal = 0; s.gf = u > 0.25 && u < 1.25 && (u * 14) % 1 < 0.45 ? 1 : 0; }
  if (clip === 'attack_flak') { const k = (phase * 2) % 1; s.ff = k < 0.3 ? (phase < 0.5 ? 1 : 2) : 0; }
  if (clip === 'self_destruct') { s.roll += 0.02 * Math.sin(t * 17); }
  if (clip === 'death') { s.die = phase; const k = smooth(phase / 0.9); s.y = -FLY * k * k * 0.95; s.pitch = 0.2 * k; }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.position.y += s.y; B.body.rotation.x += s.pitch; B.body.rotation.z += s.roll;
  for (let i = 1; i <= 4; i++) B['prop_' + i].rotation.z = s.prop * (i % 2 ? 1 : -1);
  B.barrel.position.z -= 0.16 * s.recoil;
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  B.flak_flash.scale.setScalar(s.ff ? 1 : 1e-4); B.flak_flash.position.x += s.ff === 2 ? -0.08 : 0;
  B['g1.head'].rotation.y = s.look; B['g2.head'].rotation.y = -s.look;
  B.gal_l.rotation.y = s.gal; B.gal_r.rotation.y = -s.gal;
  B.galf_l.scale.setScalar(s.gf ? 1 : 1e-4); B.galf_r.scale.setScalar(s.gf ? 1 : 1e-4);
  if (s.die >= 0) {
    // the hull breaks its back amidships: the halves fold down about the break, the gondola tears free
    const k = smooth(s.die / 0.5); B.fore.rotation.x = 0.4 * k; B.aft.rotation.x = -0.45 * k; B.car.position.y -= 0.6 * k * k; B.car.rotation.z = 0.3 * k;
    if (s.die > 0.3) for (const n of ['crew_f', 'crew_c', 'crew_k']) B[n].scale.setScalar(1e-4);
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2, M = K.M, m = C.mats(K);
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const mHull = M.plate({ color: 0x6a6c70, metal: 0.35, rough: 0.62, rep: [2.2, 2.2] }), mHullD = M.plate({ color: 0x55575c, metal: 0.35, rough: 0.66, rep: [2.2, 2.2] });
  const mLamp = M.lamp(K.PAL.lamp, 0.1, 2.4), mFlash = M.glow(0xffc060, 4, { night: 5 }), mKlax = M.glow(0xff2010, 0.6, { night: 1.2 });
  const mRed = M.glow(0xff3020, 1.5, { night: 3 }), mGreen = M.glow(0x30ff60, 1.5, { night: 3 }), mSearch = M.lamp(0xfff4d8, 0.2, 3);
  const mWater = M.iron({ color: 0x4e5258 });
  K.bone('body', { pos: [0, 0, 0] });
  K.bone('fore', { parent: 'body', pos: [0, 0, -0.1] }); K.bone('aft', { parent: 'body', pos: [0, 0, -0.1] });
  const fz = (z) => z + 0.1;                                  // a model z in the halves' frame (both pivot at the break)
  K.bone('rudder', { parent: 'aft', pos: [0, 0, fz(-L / 2 + 0.14)] }); K.bone('elevator', { parent: 'aft', pos: [0, 0, fz(-L / 2 + 0.14)] });
  K.bone('car', { parent: 'fore', pos: [0, GT, fz(GZ)] });
  // the crew stand on bones of their own on the fore half, the gondola and the flak platform, at those parents' origins:
  // in the death they are gone once the hull has broken (they stood on at their stations on the burnt-out wreck)
  K.bone('crew_f', { parent: 'fore', pos: [0, 0, 0] }); K.bone('crew_c', { parent: 'car', pos: [0, 0, 0] });
  const cy = (y) => y - GT, cz = (z) => z - GZ;
  K.bone('gun', { parent: 'car', pos: [0, cy(GF) - 0.06, GL / 2 - 0.12] });
  K.bone('barrel', { parent: 'gun' });
  K.bone('flash', { parent: 'gun', pos: [0, 0, 0.62] });
  K.bone('flak', { parent: 'fore', pos: [FLAK[0], FLAK[1], fz(FLAK[2])] });
  K.bone('crew_k', { parent: 'flak', pos: [0, 0, 0] });
  K.bone('flak_guns', { parent: 'flak', pos: [0, 0.14, 0.04] });
  K.bone('flak_flash', { parent: 'flak_guns', pos: [0.04, 0, 0.5] });
  NAC.forEach(([x, y, z, d], i) => K.bone('prop_' + (i + 1), { parent: z < -0.5 ? 'aft' : 'fore', pos: [x, y, fz(z + d * 0.24)] }));
  for (const [S, sd] of [['l', 1], ['r', -1]]) { K.bone('gal_' + S, { parent: 'fore', pos: [sd * (R + 0.12), 0.1, fz(GAL)] }); K.bone('galf_' + S, { parent: 'gal_' + S, pos: [sd * 0.49, -0.13, 0.13] }); }
  const Fo = C.part(K, 'fore', {}, 'hullF'), Af = C.part(K, 'aft', {}, 'hullA'), Car = C.part(K, 'car', {}, 'car'), on = (b) => C.part(K, b, {}, b);
  const half = (z) => (z < -0.1 ? Af : Fo);
  const rod = (P, a, b, r, mat, n = 4) => P.rod(a, b, r, mat, { seg: L2 ? 3 : n, open: true });

  // ================================================================ the hull: two halves meeting at the break (z -0.1)
  const ns = L2 ? 10 : 16, nr = [34, 18, 9][lod];
  for (const [P, t0, t1] of [[Af, 0, tOf(-0.1)], [Fo, tOf(-0.1), 1]]) {
    const prof = []; const n = Math.max(3, Math.round(nr * (t1 - t0)));
    for (let i = 0; i <= n; i++) { const u = i / n, tt = t0 === 0 ? t0 + (t1 - t0) * (1 - Math.cos(u * PI / 2)) : t0 + (t1 - t0) * Math.sin(u * PI / 2); prof.push([Math.max((tt <= 0 || tt >= 1) ? 0 : 0.002, radAt(tt)), fz(-L / 2 + L * tt)]); }
    P.add(K.lathe(prof, ns), mHull, { rot: [PI / 2, 0, 0], uv: false });
  }
  // the bands in the owner's colour, brass-edged; the darker plates of the belly; the nose cap
  for (const t of [0.3, 0.55, 0.8]) {
    const w = 0.1, z = -L / 2 + L * t, P = half(z);
    P.add(K.lathe([[radAt(t - w / L / 2) + 0.006, fz(z - w / 2)], [radAt(t + w / L / 2) + 0.006, fz(z + w / 2)]], ns), m.paint, { rot: [PI / 2, 0, 0], uv: false });
    if (L0) for (const d of [-1, 1]) P.add(new THREE.TorusGeometry(radAt(t + d * w / L / 2) + 0.008, 0.006, 3, ns), m.brass, { pos: [0, 0, fz(z + d * w / 2)], uv: false });
  }
  Fo.add(K.ball(0.09, seg(10, 5), seg(6, 3)), m.brass, { pos: [0, 0, fz(L / 2 - 0.04)], scale: [1, 1, 0.5] });
  // longitudinal girders over the upper hull (the frame showing through the plating), ring girders as ribs up close
  if (!L2) for (let j = 0; j < 16; j += L0 ? 1 : 2) {
    const th = (j + 0.5) / 16 * TAU; if (Math.sin(th) < -0.4) continue;
    for (const [P, ta, tb] of [[Af, 0.05, tOf(-0.1)], [Fo, tOf(-0.1), 0.96]]) { const pts = []; for (let i = 0; i <= 6; i++) { const t = ta + (tb - ta) * i / 6, r = radAt(t) + 0.004; pts.push([Math.cos(th) * r, Math.sin(th) * r, fz(-L / 2 + L * t)]); } P.add(K.tube(pts, 0.006, { seg: L0 ? 10 : 6, radial: 3 }), m.dark, { uv: false }); }
  }
  if (L0) for (let i = 1; i < 12; i++) { const t = i / 12; if ([0.3, 0.55, 0.8].some((b) => Math.abs(b - t) < 0.04)) continue; const z = -L / 2 + L * t; half(z).add(new THREE.TorusGeometry(radAt(t) + 0.003, 0.004, 3, ns, PI * 1.2), m.dark, { pos: [0, 0, fz(z)], rot: [0, 0, -0.1 * PI], uv: false }); }
  // the crest on each flank: a shield in the owner's colour with a brass gear (up close), a brass name board
  for (const sd of [1, -1]) {
    const z = 0.95, r = radAt(tOf(z)) + 0.01;
    Fo.add(K.extrude([[-0.09, 0.1], [0.09, 0.1], [0.09, -0.02], [0, -0.12], [-0.09, -0.02]], 0.01, 0), m.paint, { pos: [sd * r * 0.97, 0.12, fz(z)], rot: [0, sd * PI / 2, 0], uv: false });
    if (!L2) Fo.add(new THREE.TorusGeometry(0.04, 0.01, 3, 8), m.brass, { pos: [sd * (r * 0.97 + 0.01), 0.12, fz(z)], rot: [0, sd * PI / 2, 0], uv: false });
    if (L0) Fo.add(C.cbox(K, 0.006, 0.05, 0.36, 0), m.brass, { pos: [sd * (radAt(tOf(1.2)) + 0.004), 0.02, fz(1.2)], rot: [0, 0, sd * 0.1] });
  }
  // gas valves along the spine: brass hoods over the relief valves, a catwalk between them
  if (!L2) for (const z of [-1.0, -0.55, 0.0, 0.95]) { const P = half(z), r = radAt(tOf(z)); P.add(K.cyl(0.045, 0.06, 0.05, seg(10, 5)), m.brass, { pos: [0, r + 0.02, fz(z)] }); if (!L2) P.add(new THREE.SphereGeometry(0.05, seg(10, 5), 3, 0, TAU, 0, PI / 2), m.brass, { pos: [0, r + 0.045, fz(z)], scale: [1, 0.6, 1], uv: false }); }
  // the catwalk along the spine, following the hull's crown
  if (!L2) for (const [P, za, zb] of [[Af, -1.1, -0.1], [Fo, -0.1, 1.1]]) { const pts = []; for (let i = 0; i <= 6; i++) { const z = za + (zb - za) * i / 6; pts.push([0, radAt(tOf(z)) + 0.004, fz(z)]); } P.add(K.tube(pts, 0.018, { seg: 12, radial: 4 }), m.oak, { uv: false }); }
  // water ballast along the keel: two rows of iron tanks either side of the gondola, each with its release spout
  if (!L2) for (const sd of [1, -1]) for (const z of [-0.65, -0.35, 1.15]) {
    const P = half(z), r = radAt(tOf(z));
    P.add(K.cyl(0.06, 0.06, 0.24, seg(10, 5)), mWater, { pos: [sd * 0.16, -r * 0.93, fz(z)], rot: [PI / 2, 0, 0] });
    if (!L2) { P.add(K.cyl(0.012, 0.012, 0.06, 5, true), m.brass, { pos: [sd * 0.16, -r * 0.93 - 0.08, fz(z + 0.06)] }); P.add(new THREE.TorusGeometry(0.062, 0.006, 3, seg(10, 5)), m.dark, { pos: [sd * 0.16, -r * 0.93, fz(z)], uv: false }); }
  }
  // klaxon lamps along the flanks (lit only while the fuse burns)
  if (!L2) for (const sd of [1, -1]) for (const z of [-0.8, 0.1, 1.0]) half(z).add(K.ball(0.022, 5, 3), mKlax, { pos: [sd * (radAt(tOf(z)) + 0.004), 0.2, fz(z)] });

  // ================================================================ the fins: framed, the owner's colour in the frame
  const fs = R * 0.95, z0 = -L / 2 + 0.16, z1 = -L / 2 + 0.75;
  const qFin = (k) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), k * PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -PI / 2));
  for (let k = 0; k < 4; k++) {
    const pts = [[fz(z0), radAt(0.04) * 0.6], [fz(z1), radAt(tOf(z1)) * 0.92], [fz(z0 + 0.16), radAt(0.1) + fs], [fz(z0), radAt(0.06) + fs]];
    Af.add(K.extrude(pts, 0.02, 0), mHullD, { q: qFin(k), uv: false });
    if (!L2) Af.add(K.extrude([[fz(z0 + 0.04), radAt(0.06) + 0.05], [fz(z1 - 0.16), radAt(tOf(z1 - 0.16)) + 0.04], [fz(z0 + 0.15), radAt(0.1) + fs - 0.05], [fz(z0 + 0.04), radAt(0.06) + fs - 0.05]], 0.026, 0), m.paint, { q: qFin(k), uv: false });
    if (L0) Af.add(K.extrude([[fz(z1) - 0.02, radAt(tOf(z1)) * 0.92], [fz(z1), radAt(tOf(z1)) * 0.92], [fz(z0 + 0.17), radAt(0.1) + fs], [fz(z0 + 0.15), radAt(0.1) + fs]], 0.03, 0), m.brass, { q: qFin(k), uv: false });
    const sf = K.extrude([[0, radAt(0.05) * 0.8], [-0.16, radAt(0.05) * 0.8], [-0.16, radAt(0.05) + fs * 0.85], [0, radAt(0.06) + fs]], 0.014, 0);
    on(k % 2 ? 'elevator' : 'rudder').add(sf, mHullD, { q: qFin(k), uv: false, pos: [0, 0, 0] });
  }
  // running lamps at the horizontal fins' tips
  Af.add(K.ball(0.02, 5, 3), mRed, { pos: [radAt(0.1) + fs, 0, fz(z0 + 0.08)] });
  Af.add(K.ball(0.02, 5, 3), mGreen, { pos: [-(radAt(0.1) + fs), 0, fz(z0 + 0.08)] });

  // ================================================================ the gun galleries on the flanks
  for (const [S, sd] of [['l', 1], ['r', -1]]) {
    const x = sd * (R + 0.04), z = fz(GAL);
    // the platform hangs low enough that the brass rail (kept at the gun's height) stands at the waist of the crew as
    // drawn (1.3 times the model)
    Fo.add(C.cbox(K, 0.3, 0.03, 0.5, 0), m.dark, { pos: [x + sd * 0.08, -0.44, z] });                                  // the platform
    if (!L2) { Fo.add(new THREE.BoxGeometry(0.016, 0.016, 0.5), m.brass, { pos: [x + sd * 0.22, -0.04, z], uv: false }); for (const dz of [-0.24, 0, 0.24]) rod(Fo, [x + sd * 0.22, -0.43, z + dz], [x + sd * 0.22, -0.04, z + dz], 0.007, m.brass); }
    if (!L2) for (const dz of [-0.2, 0.2]) rod(Fo, [x + sd * 0.2, -0.45, z + dz], [sd * R * 0.6, -R * 0.8, z + dz], 0.012, m.dark);
    // two gunners: one at the Gatling behind its shield (it turns slowly, watching), one standing by with ammunition
    crew(K, 'crew_f', { name: S === 'l' ? 'g1' : 'g2', pos: [x + sd * 0.1, -0.43, z + 0.1], rot: [0, sd * PI / 2, 0], pose: 'hold', ghost: L2 });
    crew(K, 'crew_f', { name: S === 'l' ? 'g3' : 'g4', pos: [x + sd * 0.1, -0.43, z - 0.14], rot: [0, sd * PI / 2 + sd * 0.5, 0], pose: 'rest', ghost: !L0 });
    // the gun, its shield and pedestal 1.3 times the first size, to suit the gunners as drawn; the gun at their waist
    const G = on('gal_' + S), g = (p) => p.map((v) => v * 1.3), gs = [1.3, 1.3, 1.3];
    G.add(K.cyl(0.04, 0.05, 0.08, seg(8, 4)), m.dark, { pos: g([sd * 0.08, -0.2, 0.1]), scale: gs });
    G.add(K.cyl(0.03, 0.04, 0.28, seg(6, 4)), m.dark, { pos: [sd * 0.1, -0.4, 0.13] });
    G.add(new THREE.CylinderGeometry(0.16, 0.16, 0.18, seg(10, 4), 1, true, sd > 0 ? PI / 2 - 0.7 : -PI / 2 - 0.7, 1.4), m.paint, { pos: g([0, -0.1, 0.1]), scale: gs, uv: false, side: 'double' });
    G.add(K.cyl(0.02, 0.022, 0.3, seg(8, 4)), m.dark, { pos: g([sd * 0.2, -0.1, 0.1]), rot: [0, 0, sd * PI / 2], scale: gs });
    if (!L2) G.add(K.cyl(0.04, 0.04, 0.04, seg(8, 4)), m.brass, { pos: g([sd * 0.1, -0.04, 0.1]), scale: gs });
    on('galf_' + S).add(K.ball(0.05, 5, 3), mFlash, { scale: [1.8, 1, 1] });
    K.light({ bone: 'galf_' + S, pos: [0, 0, 0], color: 0xffb050, size: 0.8, day: 0.2, night: 0.8, when: 'shot' });
  }

  // ================================================================ the gondola
  const gf = cy(GF), h = GW / 2, b = GL / 2, a = -GL / 2;
  Car.add(C.hull(THREE, [[h, 0, b - 0.05], [-h, 0, b - 0.05], [h, 0, a], [-h, 0, a], [h, gf, b - 0.2], [-h, gf, b - 0.2], [h - 0.03, gf, a + 0.16], [-h + 0.03, gf, a + 0.16],
    [0, gf * 0.5, b + 0.12], [0, gf + 0.02, b - 0.08], [0, gf * 0.5, a - 0.06]]), mHullD);
  // the stripe between window band and lower plating (owner's colour), the window band (bridge raked forward, lit)
  Car.add(C.cbox(K, GW + 0.01, 0.035, GL - 0.2, 0), m.paint, { pos: [0, gf * 0.62, -0.04] });
  if (!L2) for (const sd of [1, -1]) {
    for (let i = 0; i < 6; i++) Car.add(C.cbox(K, 0.005, 0.12, 0.1, 0), mLamp, { pos: [sd * (h + 0.002), gf * 0.36, a + 0.22 + i * 0.16] });
    if (L0) for (let i = 0; i < 6; i++) Car.add(K.cyl(0.02, 0.02, 0.006, 8), mLamp, { pos: [sd * (h - 0.012), gf * 0.82, a + 0.22 + i * 0.16], rot: [0, 0, PI / 2], uv: false });
  }
  Car.add(C.cbox(K, GW - 0.1, 0.16, 0.005, 0), mLamp, { pos: [0, gf * 0.36, b + 0.04], rot: [-0.5, 0, 0] });
  // the bridge's officer behind the forward windows, the helmsman at the wheel (seen through the glass at night)
  // (inside the car the two are drawn 1.15 times the model and seated lower, so their caps stay under its roof)
  crew(K, 'crew_c', { name: 'off', seat: true, s: 1.15, pos: [0.08, gf + 0.04, b - 0.3], pose: 'hold', ghost: L2 });
  crew(K, 'crew_c', { name: 'hlm', seat: true, s: 1.15, pos: [-0.1, gf + 0.04, b - 0.4], pose: 'hold', ghost: !L0 });
  // the open stern gallery (a crewman at its rail), the suspension struts up into the keel, a ladder up into the hull
  Car.add(C.cbox(K, GW - 0.06, 0.02, 0.22, 0), m.dark, { pos: [0, gf + 0.01, a - 0.08] });
  if (!L2) { Car.add(new THREE.BoxGeometry(GW - 0.06, 0.014, 0.014), m.brass, { pos: [0, gf + 0.32, a - 0.19], uv: false }); for (const sd of [1, -1]) rod(Car, [sd * (h - 0.03), gf, a - 0.19], [sd * (h - 0.03), gf + 0.32, a - 0.19], 0.006, m.brass); }
  crew(K, 'crew_c', { name: 'stn', seat: true, pos: [0.08, gf + 0.14, a - 0.06], rot: [0, PI, 0], pose: 'hold', ghost: L2 });
  Car.add(C.cbox(K, 0.12, 0.12, 0.08, 0), m.oak, { pos: [0.08, gf + 0.07, a - 0.07] });
  if (!L2) for (const [x, z] of [[0.16, 0.5], [-0.16, 0.5], [0.16, -0.5], [-0.16, -0.5]]) rod(Car, [x, 0, z], [x * 0.7, 0.1, z], 0.014, m.dark);
  // ---- the chin casemate and its gun: fixed, elevation only, a toothed arc at its side
  Car.add(C.hull(THREE, [[0.15, 0, -0.1], [-0.15, 0, -0.1], [0.15, 0, 0.16], [-0.15, 0, 0.16], [0.12, -0.16, -0.06], [-0.12, -0.16, -0.06], [0.1, -0.14, 0.18], [-0.1, -0.14, 0.18]]), mHull, { pos: [0, gf, b - 0.2] });
  const Br = on('barrel');
  Br.add(K.cyl(0.032, 0.042, 0.62, seg(12, 6)), m.dark, { pos: [0, 0, 0.3], rot: [PI / 2, 0, 0] });
  if (!L2) { Br.add(K.cyl(0.05, 0.05, 0.16, seg(12, 6)), m.steel, { pos: [0, 0, 0.06], rot: [PI / 2, 0, 0] }); Br.add(K.cyl(0.048, 0.044, 0.06, seg(12, 6)), m.dark, { pos: [0, 0, 0.6], rot: [PI / 2, 0, 0] }); }
  if (L0) Car.add(new THREE.TorusGeometry(0.1, 0.008, 3, 10, 1.2), m.brass, { pos: [0.13, cy(GF) - 0.06, b - 0.1], rot: [0, PI / 2, 0], uv: false });
  on('flash').add(K.ball(0.09, 6, 4), mFlash, { scale: [1, 1, 1.8] });
  // the searchlights under the bridge (lit at night)
  if (!L2) for (const sd of [1, -1]) { Car.add(K.cyl(0.04, 0.035, 0.07, seg(10, 5)), m.brass, { pos: [sd * 0.14, gf - 0.03, b - 0.32], rot: [PI / 2 + 0.7, 0, 0] }); Car.add(K.cyl(0.036, 0.036, 0.005, seg(10, 5)), mSearch, { pos: [sd * 0.14, gf - 0.058, b - 0.296], rot: [PI / 2 + 0.7, 0, 0] }); }

  // ================================================================ the engine cars
  NAC.forEach(([x, y, z, d], i) => {
    const P = half(z), sd = Math.sign(x), Z = fz(z);
    P.add(K.lathe([[0, -0.2], [0.07, -0.18], [0.095, -0.08], [0.1, 0.06], [0.085, 0.16], [0.05, 0.2]], L2 ? 4 : seg(12, 6)), mHullD, { pos: [x, y, Z], rot: [d > 0 ? PI / 2 : -PI / 2, 0, 0], uv: false });
    P.add(K.cyl(0.102, 0.102, 0.05, seg(12, 6), true), m.paint, { pos: [x, y, Z + d * 0.1], rot: [PI / 2, 0, 0] });
    // the pylon (a braced strut) back to the hull, the radiator under the car, exhaust stubs
    const r = radAt(tOf(z));
    rod(P, [x - sd * 0.08, y + 0.04, Z], [sd * r * 0.8, y + 0.26, Z], 0.02, m.dark);
    if (!L2) { rod(P, [x - sd * 0.08, y - 0.04, Z], [sd * r * 0.6, Math.min(y - 0.1, -r * 0.6), Z + 0.25], 0.009, m.dark); rod(P, [x - sd * 0.08, y - 0.04, Z], [sd * r * 0.6, Math.min(y - 0.1, -r * 0.6), Z - 0.25], 0.009, m.dark); }
    if (!L2) P.add(C.cbox(K, 0.12, 0.04, 0.16, 0), m.brass, { pos: [x, y - 0.12, Z] });
    if (L0) for (const k of [-1, 1]) P.add(K.cyl(0.014, 0.014, 0.08, 5, true), m.dark, { pos: [x + sd * 0.08, y + k * 0.03, Z - d * 0.12], rot: [PI / 2, 0, 0] });
    // the propeller: four broad laminated blades, brass tipped
    const Pr = on('prop_' + (i + 1));
    for (let bI = 0; bI < (L2 ? 2 : 4); bI++) {
      Pr.add(C.cbox(K, 0.06, 0.24, 0.014, 0), m.walnut, { pos: [0, 0.13, 0], rot: [0.35, 0, 0], m: new THREE.Matrix4().makeRotationZ(bI * PI / (L2 ? 1 : 2) + 0.3) });
      if (!L2) Pr.add(C.cbox(K, 0.062, 0.04, 0.016, 0), m.brass, { pos: [0, 0.235, 0], rot: [0.35, 0, 0], m: new THREE.Matrix4().makeRotationZ(bI * PI / 2 + 0.3) });
    }
    if (!L2) Pr.add(K.ball(0.04, seg(8, 4), seg(6, 3)), m.brass, { scale: [1, 1, 1.4] });
  });

  // ================================================================ the flak turret (with the research), its seated gunner
  Fo.add(K.cyl(0.08, 0.11, 0.06, seg(12, 6)), m.dark, { pos: [FLAK[0], FLAK[1] - 0.01, fz(FLAK[2])], variant: 'flak' });
  const Fl = on('flak');
  Fl.add(K.cyl(0.09, 0.1, 0.12, seg(14, 6)), m.dark, { pos: [0, 0.06, 0], variant: 'flak' });
  Fl.add(new THREE.CylinderGeometry(0.17, 0.17, 0.2, seg(14, 5), 1, true, -1.0, 2.0), m.paint, { pos: [0, 0.16, 0.02], uv: false, side: 'double', variant: 'flak' });
  crew(K, 'crew_k', { name: 'fg', seat: true, pos: [0, 0.1, -0.08], pose: 'hold', variant: 'flak', ghost: L2 });
  const Fg = on('flak_guns');
  for (const sd of [1, -1]) Fg.add(K.cyl(0.014, 0.017, 0.5, seg(8, 4)), m.dark, { pos: [sd * 0.04, 0, 0.25], rot: [PI / 2, 0, 0], variant: 'flak' });
  if (!L2) for (const sd of [1, -1]) Fg.add(K.cyl(0.045, 0.045, 0.04, seg(10, 5)), m.brass, { pos: [sd * 0.1, 0, -0.02], rot: [0, 0, PI / 2], variant: 'flak' });
  on('flak_flash').add(K.ball(0.05, 5, 3), mFlash, { scale: [1, 1, 1.8], variant: 'flak' });
  // the ensign on a staff over the tail
  if (!L2) { rod(Af, [0, radAt(0.2), fz(-0.95)], [0, radAt(0.2) + 0.3, fz(-0.95)], 0.006, m.dark); Af.add(K.extrude([[0, 0], [-0.3, 0.02], [-0.28, 0.1], [0, 0.11]], 0.004, 0), m.paint, { pos: [0, radAt(0.2) + 0.19, fz(-0.95)], rot: [0, PI / 2, 0], uv: false }); }

  // ================================================================ lights, smoke, fire
  K.light({ bone: 'car', pos: [0, gf * 0.36, b], color: K.PAL.lamp, size: 0.8, day: 0.05, night: 0.8 });
  for (const sd of [1, -1]) K.light({ bone: 'car', pos: [sd * 0.14, gf - 0.3, b + 0.1], color: 0xfff4d8, size: 0.6, day: 0, night: 0.7, label: 'searchlight' });
  K.light({ bone: 'flash', pos: [0, 0, 0], color: 0xffb050, size: 1.8, day: 0.4, night: 1, when: 'shot' });
  // muzzles for the effects layer, tagged with the data's weapon so the engine can pick the one that fired (it takes
  // them in turn today: see the report): the bow gun and the galleries' broadside guns (the main weapon's shot), the
  // flak turret's twin barrels (the aa weapon)
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.04], dir: [0, 0, 1], when: 'shot', size: [0.25, 0.8], color: 0xfff0c0, weapon: 'cannon' });
  for (const S of ['l', 'r']) K.emit('muzzle', { bone: 'galf_' + S, pos: [0, 0, 0], dir: [S === 'l' ? 1 : -1, 0, 0], when: 'shot', size: [0.1, 0.3], color: 0xfff0c0, weapon: 'cannon', role: 'broadside' });
  K.emit('muzzle', { bone: 'flak_flash', pos: [0, 0, 0.02], dir: [0, 0, 1], when: 'shot', size: [0.1, 0.3], color: 0xfff0c0, weapon: 'mg' });
  for (const sd of [1, -1]) K.light({ bone: 'fore', pos: [sd * (R + 0.05), 0.2, fz(0.1)], color: 0xff2010, size: 0.8, day: 0, night: 0, curve: { self_destruct: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0], default: [0] } });
  NAC.forEach(([x, y, z]) => K.emit('smoke', { bone: z < -0.5 ? 'aft' : 'fore', pos: [x, y + 0.04, fz(z - 0.2)], dir: [0, 0.15, -1], rate: { idle: 1.5, fly: 2.5, attack: 2.5, attack_flak: 2.5, self_destruct: 8, death: 0 }, life: 1.8, speed: 0.35, spread: 0.12, size: [0.04, 0.2], color: 0x3a3634, color2: 0x8a8580, alpha: 0.3 }));
  for (const z of [-0.55, 0.0]) K.emit('fire', { bone: z < -0.1 ? 'aft' : 'fore', pos: [0.2, radAt(tOf(z)) * 0.9, fz(z)], rate: { self_destruct: 14, death: 20 }, life: 0.6, size: [0.05, 0.16], label: 'fires' });
  void L1;
}
