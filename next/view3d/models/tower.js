// The Gatling Tower (Brass Concord, view3d/roster/concord.md "Gatling Tower"): base defence. A round brick drum 1.35
// across on a battered fieldstone plinth, an iron band at 0.7, the armoured parapet in the owner's colour to 1.17; on
// the plank deck a ring mount (its toothed base ring under the turntable, the traverse worm biting on it) with the
// gatling under its shield, the Broadwell drum on top feeding it by gravity. No gunner shows: the gun is worked by
// clockwork, and what makes it a working post rather than an ornament is its machinery: the gear case behind the
// shield with its flyball governor spinning, its shaft into the trunnion that turns the crank, the small copper boiler
// whose steam drives it (it puffs while the gun fires), a sighting head with dark glass on the shield; the locker of
// spare drums; the bullseye lamp clamped on the shield; the shot leaving the bottom barrel's muzzle with a small flash,
// and a few spent cases spilling over the right side.
// Aim: the turntable (`mt.turret`: shield, gun, drive, boiler and locker together) on the aim channel, the gun on
// `pitch` (up to 70 degrees for aircraft). Clips: idle (the governor turns over slowly), attack (0.45 s, a shot at
// phase 0: the barrels turn once, the governor races, the cases fly, the flash), build (plinth, the drum course by
// course, deck, parapet, gun),
// refit (the conversion to the Cannon Tower, phase = its progress: scaffold and sheeting go up round the tower, the
// gatling is lifted out over them on the derrick; from a third of the way the Cannon Tower's own model carries on under
// the same sheeting, cannontower.js REFIT). Damage: windows from 1, the parapet holed at 2, the boiler punctured and
// venting at 3, the shield torn at 4.
import * as C from '../parts/concord.js';
import * as RS from '../parts/concord_refit.js';   // (n-wing: the refit's sheeting)

const STAGES = { list: [] };
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// (the drum and parapet are tall for the men as the game draws them: a Rifleman, about 0.95, stands under the deck,
// and the parapet is at a man's waist, as the game draws them, CREW)
// n-wing: the refit's sheeting round the tower (the Cannon Tower's casing, 1.5 across, fits inside it): the Cannon
// Tower's model builds the same (imports these), so the two look the same where the one hands over to the other
export const REFIT = { w: 1.62, d: 1.62, h: 1.34, pos: [0, 0, 0], off: 0.08, derrick: [-0.68, -0.68], mast: 0.85, boom: 0.95, seed: 53, name: 'rf' };
export const REFIT_UP = [0, 0.06, 0.16];
const RD = 0.675, PL = 0.15, DECK = 0.92, PAR = 1.17, MR = 0.3, MH = 0.27;  // drum radius, plinth, deck, parapet top, mount
const GL = 0.55, CL = 0.2;                                                   // the gatling's barrels and breech casing
// The mount stands on a short iron pedestal (LIFT) and the parapet is a little lower than it was (1.22), so that the
// barrels clear the coping when the gun lies level and at the usual depressions (the trunnion was level with the coping
// and the barrels ran through it at every bearing); the gun cannot depress further than the coping lets it
// (meta.pitchLim, measured by sweeping the gun round against the parapet: 8 degrees, a mark about 7 tiles off), and the colours fly from a staff clamped outside the parapet,
// out of the gun's reach (its barrels swept through the staff and the flag at high elevation).
const LIFT = 0.12;
export const meta = {
  id: 'tower', name: 'Gatling Tower', kind: 'building', faction: 'concord', class: 'building-small', size: 2, radius: 0.85, height: 1.5,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    attack: { dur: 0.45, loop: true, fps: 30, hit: 0 },
    build: { dur: 1, loop: false, frames: 41 },
    refit: { dur: 1, loop: false, frames: 41 },
  },
  aim: ['mt.turret'],
  pitchLim: [-0.139, 1.22],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch'],
  variants: C.DMG.slice(),
};

// texture coordinates in tiles for the solids built here without the parts library (which scales its own): on a
// round wall U runs round it (arc length) and V up; on anything else a box projection by the face's normal
function cylUV(g, r, rep) {
  const p = g.attributes.position, uv = g.attributes.uv; if (!uv) return g;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)); uv.setXY(i, (a + Math.PI) * r * rep, p.getY(i) * rep); }
  return g;
}
function boxUV(g, rep) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; if (!uv) return g;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay > ax && ay > az) uv.setXY(i, x * rep, z * rep); else if (ax > az) uv.setXY(i, z * rep, y * rep); else uv.setXY(i, x * rep, y * rep);
  }
  return g;
}

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2;
  const S = C.stager(K);
  const plinth = S.sink('plinth', 0, 0.1, { dy: PL + 0.01 });
  const drum = S.grow('drum', 0.1, 0.6, { pos: [0, PL, 0] });
  const deck = S.pop('deck', 0.6, 0.7);
  const par = S.grow('parapet', 0.7, 0.85, { pos: [0, DECK, 0] });
  const gunset = S.hoist('gunset', 0.85, 1, { h: 0.6 });
  const yard = S.pop('yard', 0.9, 1);
  const scaf = S.strike('scaffold', 0.05, 0.88);
  const sg = L2 ? 12 : K.seg(28, 16);

  // ---- the plinth and the drum: a battered fieldstone foot, brick to the deck, the iron band, loopholes and the door
  K.mesh(cylUV(K.cyl(RD + 0.02, RD + 0.06, PL, sg, false).translate(0, PL / 2, 0), RD, C.SPEC.uv.stone).translate(0, -PL / 2, 0), m.fieldstone, { bone: plinth, pos: [0, PL / 2, 0], label: 'plinth' });
  K.mesh(cylUV(K.cyl(RD, RD, DECK - PL, sg, true).translate(0, (DECK - PL) / 2, 0), RD, C.SPEC.uv.brick).translate(0, -(DECK - PL) / 2, 0), m.brick, { bone: drum, pos: [0, (DECK - PL) / 2, 0], label: 'drum' });
  K.mesh(K.cyl(RD + 0.012, RD + 0.012, 0.05, sg, true), m.iron, { bone: drum, pos: [0, 0.7 - PL, 0], label: 'band' });
  if (L0) for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; K.mesh(K.ball(0.008, 4, 3), m.dark, { bone: drum, pos: [Math.sin(a) * (RD + 0.018), 0.7 - PL, Math.cos(a) * (RD + 0.018)], label: 'band' }); }
  for (const a of [PI * 0.6, -PI * 0.6]) {
    K.mesh(K.box(0.04, 0.14, 0.03, 0), M(K).slit, { bone: drum, pos: [Math.sin(a) * (RD - 0.005), 0.5 - PL, Math.cos(a) * (RD - 0.005)], rot: [0, a, 0], label: 'loopholes' });
  }
  // the door at the foot, on a flat stone surround (oak, ledged and studded)
  K.mesh(boxUV(K.box(0.56, 1.0, 0.08, 0), C.SPEC.uv.stone), m.fieldstone, { bone: drum, pos: [0, 0.5 - PL, RD - 0.06], label: 'door' });
  C.door(K, drum, { type: 'ledged', w: 0.45, h: 0.9, pos: [0, -PL + 0.02, RD + 0.022], step: false, name: 'doorF' });
  if (!L2) C.lampB(K, drum, { size: 0.07, pos: [0.33, 0.88 - PL, RD + 0.03], name: 'doorLamp' });

  // ---- the parapet in the owner's colour (ten panels: the front one holed at 2), its iron rim and inner face; deck
  const NP = 10, ph = PAR - DECK, ri = RD - 0.07;
  // (LOD 2: one ring for all ten panels)
  if (L2) { K.mesh(K.cyl(RD + 0.01, RD + 0.01, ph, 10, true), m.paint, { bone: par, pos: [0, ph / 2, 0], label: 'parapet' }); K.mesh(new THREE.RingGeometry(ri, RD + 0.02, 10).rotateX(-PI / 2), m.paint, { bone: par, pos: [0, ph, 0], label: 'parapet' }); }
  else for (let i = 0; i < NP; i++) {
    // (near ruin three panels at the back right are blown away, breaking the ring)
    const t0 = (i - 0.5) / NP * TAU, dt = TAU / NP, o = { bone: par, label: 'parapet', unless: i >= 3 && i <= 5 ? 'dmg4' : undefined };
    const panel = (h) => {
      K.mesh(new THREE.CylinderGeometry(RD + 0.01, RD + 0.01, h, L2 ? 2 : 4, 1, true, t0, dt), m.paint, { ...o, pos: [0, h / 2, 0] });
      if (!L2) K.mesh(new THREE.CylinderGeometry(ri, ri, h, 3, 1, true, t0, dt), m.plateGrey, { ...o, pos: [0, h / 2, 0], side: 'back' });
      // the coping painted too: from the game camera the parapet's top is most of what shows of it
      K.mesh(new THREE.RingGeometry(ri, RD + 0.02, L2 ? 2 : 4, 1, t0 - PI / 2, dt).rotateX(-PI / 2).rotateY(PI / 2 + 0), m.paint, { ...o, pos: [0, h, 0] });
      // a pale stone edge under the painted coping, so that a red coping parts from red brick below it
      K.mesh(new THREE.CylinderGeometry(RD + 0.035, RD + 0.035, 0.04, 4, 1, true, t0, dt), m.ashlar, { ...o, pos: [0, h - 0.035, 0] });
      K.mesh(new THREE.RingGeometry(RD + 0.02, RD + 0.035, 4, 1, t0 - PI / 2, dt).rotateX(-PI / 2).rotateY(PI / 2), m.ashlar, { ...o, pos: [0, h - 0.015, 0] });
    };
    panel(ph);
  }
  // near ruin: the blown-out panels' ragged stumps, two of them fallen to the ground below; the drum breached in front
  if (!L2) {
    for (let i = 3; i <= 5; i++) { const t0 = (i - 0.5) / NP * TAU, dt = TAU / NP, h = ph * (0.15 + 0.12 * (i % 2)); K.mesh(new THREE.CylinderGeometry(RD + 0.01, RD + 0.01, h, 3, 1, true, t0, dt), m.soot, { bone: par, pos: [0, h / 2, 0], side: 'double', variant: 'dmg4', label: 'parapet stumps' }); }
    for (const [x, z, a] of [[0.7, -0.1, 1.4], [0.3, -0.7, 0.2]]) K.mesh(K.box(0.36, 0.015, 0.18, 0), m.paint, { bone: drum, pos: [x, -PL + 0.02, z], rot: [0.15, a, 0.1], variant: 'dmg4', label: 'panels fallen' });
  }
  C.breach(K, drum, { w: 0.46, h: DECK - PL - 0.05, y0: 0.12, pos: [-0.12, 0, RD + 0.045], seed: 4, rubble: false, name: 'breach' });
  C.rubbleHeap(K, drum, { pos: [-0.12, -PL, RD + 0.04], r: 0.16, h: 0.1, seed: 4, name: 'breachHeap' });
  // the hole: the second panel's top torn off (a lower panel and a scorched edge, from damage 2)
  K.mesh(new THREE.CylinderGeometry(RD + 0.025, RD + 0.025, ph * 0.55, 3, 1, true, 0.5 / NP * TAU, 0.6 / NP * TAU), m.soot, { bone: par, pos: [0, ph * 0.75, 0], variant: 'dmg2', label: 'hole' });
  K.mesh(new THREE.CircleGeometry(ri, sg), m.oak, { bone: deck, pos: [0, DECK - 0.001, 0], rot: [-PI / 2, 0, 0], label: 'deck' });
  if (L0) for (let i = -5; i <= 5; i++) K.mesh(K.box(0.004, 0.002, Math.sqrt(Math.max(0.01, ri * ri - (i * 0.11) ** 2)) * 2, 0), m.dark, { bone: deck, pos: [i * 0.11, DECK, 0], label: 'deck' });
  K.mesh(K.box(0.2, 0.012, 0.2, 0), m.woodDark, { bone: deck, pos: [-0.36, DECK + 0.006, -0.2], label: 'hatch' });

  // ---- the gun: ring mount, gatling, clockwork drive, boiler, locker, lamp
  // the pedestal: a riveted iron drum under the base ring, bolted to the deck
  K.mesh(K.cyl(MR + 0.02, MR + 0.05, LIFT, L2 ? 10 : K.seg(28, 14)), m.dark, { bone: gunset, pos: [0, DECK + LIFT / 2, 0.04], label: 'pedestal' });
  if (L0) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; K.mesh(K.ball(0.007, 4, 3), m.steel, { bone: gunset, pos: [Math.sin(a) * (MR + 0.048), DECK + 0.012, 0.04 + Math.cos(a) * (MR + 0.048)], label: 'pedestal' }); }
  const mt = C.gunMount(K, gunset, { radius: MR, height: MH, shield: true, seat: false, shieldH: MH * 1.8, pos: [0, DECK + LIFT, 0.04], name: 'mt' });
  K.bone('gun', { parent: mt.sockets.trunnion.bone, pos: mt.sockets.trunnion.pos });
  C.gatling(K, 'gun', { length: GL, crankSide: 1, pos: [0, 0, CL * 0.45], name: 'gat' });
  K.bone('flash', { parent: 'gun', pos: [0, -0.034, CL * 0.45 + GL + 0.03] });
  // the flash: a hot core and two crossed blades out along the barrels, large enough to read from the game camera (a
  // ball of 0.03 was a pixel there)
  { const glow = K.M.glow(0xffe0a0, 2, { night: 2 });
    K.mesh(K.ball(0.045, 6, 4), glow, { bone: 'flash', label: 'flash' });
    for (const r of [0, Math.PI / 2]) K.mesh(new THREE.PlaneGeometry(0.12, 0.22).rotateX(-Math.PI / 2).translate(0, 0, 0.1).rotateZ(r), glow, { bone: 'flash', side: 'double', label: 'flash' }); }
  // no gunner: the gun is worked by clockwork. Behind the shield, where a seat would be, the drive: a riveted gear case
  // whose shaft runs into the right trunnion boss (on the pitch axis, so it turns the crank at any elevation), a
  // flyball governor spinning on top (bone `gov`: idling slowly, racing while the gun fires), steam to it from the
  // boiler, and a sighting head with dark glass on the shield's top for the clockwork layer
  { const tu = { bone: 'mt.turret', label: 'drive' }, DZ = -0.15;
    K.mesh(K.box(0.17, 0.17, 0.14, L0 ? 0.01 : 0), m.plateGrey, { ...tu, pos: [0, 0.115, DZ] });
    if (!L2) K.mesh(K.box(0.18, 0.02, 0.15, 0), m.brass, { ...tu, pos: [0, 0.205, DZ] });
    K.mesh(K.cyl(0.05, 0.05, 0.03, L2 ? 6 : K.seg(14, 8)), m.dark, { ...tu, pos: [0.095, 0.13, DZ], rot: [0, 0, PI / 2] });
    if (L0) K.mesh(K.gear(0.048, 0.04, 10, 0.012), m.brass, { ...tu, pos: [0.115, 0.13, DZ], rot: [0, PI / 2, 0] });
    else if (!L2) K.mesh(K.cyl(0.046, 0.046, 0.012, 10), m.brass, { ...tu, pos: [0.115, 0.13, DZ], rot: [0, 0, PI / 2] });
    const sx = MR * 0.42 + 0.03;
    K.mesh(K.cyl(0.012, 0.012, 0.1, 6), m.steel, { ...tu, pos: [sx, 0.2, DZ / 2 + 0.01], rot: [0.95, 0, 0] });
    if (!L2) K.mesh(K.box(0.05, 0.05, 0.05, 0), m.dark, { ...tu, pos: [sx, MH - 0.035, 0.0] });
    if (!L2) { K.mesh(K.cyl(0.012, 0.012, 0.11, 6), m.copper, { ...tu, pos: [0.13, 0.09, -0.21], rot: [0, -0.9, PI / 2] }); }
    if (L0) for (const [x, z] of [[-0.075, DZ - 0.06], [0.075, DZ - 0.06], [-0.075, DZ + 0.06], [0.075, DZ + 0.06]]) K.mesh(K.ball(0.008, 4, 3), m.brass, { ...tu, pos: [x, 0.2, z] });
    if (!L2) { K.mesh(K.ball(0.018, 6, 4), mGauge(K), { ...tu, pos: [-0.04, 0.15, DZ - 0.071] }); }
    K.bone('gov', { parent: 'mt.turret', pos: [0, 0.215, DZ] });
    const gv = { bone: 'gov', label: 'governor' };
    K.mesh(K.cyl(0.006, 0.006, 0.12, 5), m.dark, { ...gv, pos: [0, 0.06, 0] });
    if (!L2) for (const sd of [-1, 1]) { K.mesh(K.cyl(0.004, 0.004, 0.07, 4), m.dark, { ...gv, pos: [sd * 0.025, 0.09, 0], rot: [0, 0, sd * 0.75] }); K.mesh(K.ball(0.016, 6, 4), m.brass, { ...gv, pos: [sd * 0.05, 0.065, 0] }); }
    else K.mesh(K.box(0.12, 0.025, 0.025, 0), m.brass, { ...gv, pos: [0, 0.065, 0] });
    if (!L2) K.mesh(K.cyl(0.015, 0.015, 0.015, 6), m.brass, { ...gv, pos: [0, 0.125, 0] });
    // the sighting head on the shield's crown: an armoured box with dark glass, looking along the gun
    // (it straddles the shield's top edge, which stands at about 0.93 of shieldH there and at z rr x 0.7 + 0.04)
    const sy = MH * 1.8 * 0.93, sz = MR * 1.05 * 0.7 + 0.04;
    K.mesh(K.box(0.09, 0.05, 0.075, L0 ? 0.006 : 0), m.plateGrey, { ...tu, pos: [-0.09, sy + 0.01, sz - 0.02] });
    if (!L2) K.mesh(new THREE.PlaneGeometry(0.07, 0.02), m.glassDark, { ...tu, pos: [-0.09, sy + 0.018, sz + 0.0185] }); }
  // the boiler behind the drive's right: copper, domed, its uptake; punctured from damage 3 (a dark gash)
  const bo = { bone: 'mt.turret', label: 'boiler' }, BX = 0.17, BZ = -0.27;
  K.mesh(K.cyl(0.065, 0.065, 0.2, L2 ? 6 : K.seg(14, 8)), m.copper, { ...bo, pos: [BX, 0.13, BZ] });
  K.mesh(new THREE.SphereGeometry(0.065, L2 ? 6 : K.seg(14, 8), L2 ? 2 : K.seg(5, 3), 0, TAU, 0, PI / 2), m.copper, { ...bo, pos: [BX, 0.23, BZ] });
  K.mesh(K.cyl(0.015, 0.018, 0.2, 6), m.dark, { ...bo, pos: [BX + 0.03, 0.36, BZ - 0.02] });
  if (!L2) for (const y of [0.07, 0.19]) K.mesh(K.cyl(0.068, 0.068, 0.012, K.seg(14, 8), true), m.brass, { ...bo, pos: [BX, y, BZ] });
  if (!L2) K.mesh(K.box(0.03, 0.05, 0.004, 0), m.soot, { ...bo, pos: [BX + 0.045, 0.15, BZ + 0.047], rot: [0, 0.75, 0.4], variant: 'dmg3' });
  if (!L2) K.mesh(K.box(0.012, 0.09, 0.012, 0), m.copper, { ...bo, pos: [BX - 0.05, 0.25, BZ + 0.02], rot: [0, 0, 0.9] });
  // the locker of spare drums behind the drive's left: an iron box with its lid open, two drums on it
  K.mesh(K.box(0.16, 0.1, 0.12, L0 ? 0.008 : 0), m.plateGrey, { bone: 'mt.turret', pos: [-0.17, 0.08, -0.25], label: 'locker' });
  for (const x of [-0.21, -0.13]) K.mesh(K.cyl(0.035, 0.035, 0.06, K.seg(12, 6)), m.brass, { bone: 'mt.turret', pos: [x, 0.16, -0.25], label: 'locker' });
  // the bullseye lamp clamped on the shield's left, pointing along the gun
  K.bone('lamp', { parent: 'gun', pos: [-0.16, 0.06, 0.02] });
  if (!L2) C.lampB(K, 'lamp', { size: 0.07, yoke: false, name: 'gunLamp' }); else K.mesh(K.cyl(0.035, 0.035, 0.06, 6), m.brass, { bone: 'lamp', rot: [PI / 2, 0, 0], label: 'gunLamp' });
  // the shield torn at 4: a ragged black rent across its face and a bent-back flap
  if (!L2) {
    K.mesh(new THREE.CircleGeometry(0.08, 5), m.soot, { bone: 'mt.turret', pos: [0.12, 0.25, MR * 0.75 + 0.05], rot: [0, 0.35, 0.3], variant: 'dmg4', label: 'torn' });
    K.mesh(K.box(0.1, 0.12, 0.008, 0), m.plateGrey, { bone: 'mt.turret', pos: [0.18, 0.3, MR * 0.75 + 0.1], rot: [-0.9, 0.4, 0.2], variant: 'dmg4', label: 'torn' });
  }
  // spent cases: three brass cases thrown out to the right on each shot (moved by pose; hidden at rest)
  K.bone('cases', { parent: 'gun', pos: [0.08, -0.02, -CL * 0.3] });
  if (!L2) for (let i = 0; i < 3; i++) { K.bone('case' + i, { parent: 'cases' }); K.mesh(K.cyl(0.006, 0.006, 0.025, 5), m.brass, { bone: 'case' + i, rot: [0, 0, PI / 2], label: 'cases' }); }
  else for (let i = 0; i < 3; i++) K.bone('case' + i, { parent: 'cases' });

  // ---- the yard: sandbags round the foot either side of the door
  for (const s of [-1, 1]) {
    if (L0) C.sandbags(K, yard, { length: 0.42, rows: 3, pos: [s * 0.58, 0, 0.52], rot: [0, s * 0.8, 0], name: 'bags' + (s < 0 ? 'W' : 'E') });
    else if (!L2) K.mesh(K.box(0.42, 0.135, 0.07, 0.02), m.canvas, { bone: yard, pos: [s * 0.58, 0.0675, 0.52], rot: [0, s * 0.8, 0], label: 'bags' });
  }
  C.rubble(K, yard, { pos: [0.4, 0, 0.6], r: 0.16, variant: 'dmg4', name: 'rubble' });

  // ---- construction scaffold (round the drum), and the refit's: poles and rings, the casing, the cupola
  const poles = (bone, r, h, n) => {
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; K.mesh(K.cyl(0.012, 0.012, h, 4), m.wood, { bone, pos: [Math.sin(a) * r, h / 2, Math.cos(a) * r], label: 'scaffold' }); }
    if (!L2) for (const y of [0.45, h - 0.05]) K.mesh(new THREE.TorusGeometry(r, 0.008, L0 ? 3 : 2, L0 ? 16 : 8).rotateX(PI / 2), m.wood, { bone, pos: [0, y, 0], label: 'scaffold' });
  };
  poles(scaf, RD + 0.1, PAR + 0.05, L2 ? 3 : 8);
  // the refit's scaffold and sheeting (shared with the Cannon Tower's model, which takes over under it)
  RS.refitSheet(K, 'root', REFIT);

  // ---- lights and emitters
  K.light({ bone: drum, pos: [0.33, 0.9 - PL, RD + 0.1], color: K.PAL.lamp, size: 0.4, day: 0.05, night: 0.9, built: [1, 1] });
  // the gun's lamp: dim and short at idle, bright and long while it fires
  K.light({ bone: 'lamp', pos: [0, 0, 0.3], color: 0xfff0d0, size: 0.6, day: 0, night: 1.1, built: [1, 1], curve: { idle: [0.35], attack: [1] } });
  for (const a of [PI * 0.6, -PI * 0.6]) K.light({ bone: drum, pos: [Math.sin(a) * (RD + 0.05), 0.5 - PL, Math.cos(a) * (RD + 0.05)], color: K.PAL.lamp, size: 0.2, day: 0, night: 0.35, built: [1, 1] });
  K.light({ bone: 'flash', pos: [0, 0, 0.05], color: 0xffc070, size: 0.6, day: 0.7, night: 0.8, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.02], dir: [0, 0, 1], when: 'shot', size: [0.08, 0.22], color: 0xfff0c0 });
  K.emit('steam', { bone: 'mt.turret', pos: [BX + 0.03, 0.47, BZ - 0.02], rate: { idle: 0.3, attack: 3 }, built: [1, 1], life: 1.2, size: [0.03, 0.18], speed: 0.2, rise: 0.2 });
  K.emit('steamjet', { bone: 'mt.turret', pos: [BX + 0.05, 0.15, BZ + 0.05], dir: [0.6, 0, 0.8], rate: 10, damage: [0.6, 1], life: 0.6, size: [0.02, 0.12], label: 'boiler venting' });
  K.emit('hurtsmoke', { bone: par, pos: [0.2, 0.1, 0.55], rate: 1.2, life: 3, size: [0.08, 0.4], damage: [0.6, 1] });
  // the colours on a staff clamped to the parapet's outer face at the back left, flying outward (off the tower, out of
  // the gun's sweep); two iron clamps hold it to the parapet
  { const a = -PI * 0.75, r = RD + 0.06, fx = Math.sin(a) * r, fz = Math.cos(a) * r;
    C.banner(K, par, { kind: 'flag', pole: 0.7 + ph * 0.6, w: 0.56, h: 0.35, segments: 4, pos: [fx, ph * 0.4, fz], rot: [0, a - PI / 2, 0], unless: 'dmg4', name: 'flag' });
    for (const y of [ph * 0.5, ph * 0.9]) K.mesh(K.box(0.02, 0.018, 0.07, 0), m.dark, { bone: par, pos: [Math.sin(a) * (RD + 0.04), y, Math.cos(a) * (RD + 0.04)], rot: [0, a, 0], unless: 'dmg4', label: 'flag clamps' }); }
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, flag: false, size: 2, ground: 'earth', edge: 'kerb', gate: 0, edgeBone: yard, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 2, fires: [[0, DECK + 0.07, 0], [0.3, DECK + 0.07, -0.3]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

// the drive's pressure gauge: a pale dial, lit faintly at night
function mGauge(K) { return K.M.lamp(0xf0e6c8, 0.15, 0.6); }
// the loophole's dark slit, lit faintly from inside at night
function M(K) { return { slit: K.M.lamp(K.PAL.lamp, 0.05, 0.6, { color: 0x15110c }) }; }

export function pose(P, clip, phase, o) {
  const refit = clip === 'refit';
  C.stagePose(P, refit ? 'idle' : clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, hide = (b) => b && b.scale.setScalar(1e-4), ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
  // the refit: the scaffold and sheeting up (REFIT_UP), the gatling and its mount lifted off over the sheets on the
  // derrick (0.16-0.3) and gone; the Cannon Tower's model takes over at its meta.refitSwap, under the sheeting
  if (refit) {
    RS.refitSheetPose(P, 'rf', phase, REFIT_UP, null, [0.29, 1.01]);
    const gs = B.gunset;
    if (gs) { if (phase >= 0.3) hide(gs); else gs.position.y += ease((phase - 0.16) / 0.14) * 0.9; }
  } else RS.refitSheetHide(P, 'rf');
  // the gatling: the barrels once round each shot (six rounds), the crank with them; the cases fly to the right
  const firing = clip === 'attack';
  if (B['gat.barrels']) B['gat.barrels'].rotation.z = firing ? phase * TAU : 0;
  if (B['gat.crank']) B['gat.crank'].rotation.x = firing ? -phase * TAU : 0;
  for (let i = 0; i < 3; i++) {
    const b = B['case' + i]; if (!b) continue;
    const t = firing ? (phase + i / 3) % 1 : -1;
    if (t < 0 || t > 0.8) { hide(b); continue; }
    const k = t / 0.8; b.position.set(0.05 + k * 0.35, 0.08 * Math.sin(k * PI) - k * k * 0.25, -k * 0.08); b.rotation.set(k * 9 + i, k * 5, 0);
  }
  // the flash shows only at the shot
  if (B.flash) { if (!firing || phase > 0.12) hide(B.flash); else B.flash.scale.setScalar(1 - phase / 0.12); }
  // the drive's governor idles over slowly and races while the gun fires (whole turns per loop: no jump at the wrap)
  C.waveFlags(P, ['flag'], clip === 'idle' ? phase : 0, 2);
  if (B.gov) B.gov.rotation.y = clip === 'idle' ? phase * TAU * 6 : firing ? phase * TAU * 2 : 0;
}
