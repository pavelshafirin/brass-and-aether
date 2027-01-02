// Bellwether Keep (the allied garrison's fort in co-op mission 2, the thing the players defend): an old star fort of
// pale limestone at the head of Bellwether Pass, brought up to date. An eight-pointed bastioned trace: a battered
// plinth, the high scarp wall with a cordon course under its parapet, the earth rampart behind it with the walk, a
// sentry box with a lamp at every point; the gatehouse in the south curtain with its arch, iron-studded doors and
// lanterns; the garrison's sheds, a well and a pile of shot in the yard. In the middle the tall round keep, battered at
// the foot, slit windows lit at night, a corbelled gun platform at the top with a crenellated parapet, and on it
// "Prudence", the garrison's modern breech-loader: a heavy turntable, a high shield in the garrison's colour, the long
// barrel with its jacket, recoil cylinders and breech (the `aim` channel turns it, `pitch` lifts the gun). The
// garrison's colours (the crest cloth) fly from a tall flagstaff on the north bastion behind the keep, over the keep's
// crown from the game camera and out of the gun's reach. The garrison's seat colour is the owner's paint (teal in the mission).
// `attack` (1.6 s): shot, recoil, smoke. Damage by stages (variants dmg1..dmg4 from 0.2, 0.4, 0.6, 0.8): soot licking
// up the keep from its windows; a bastion's parapet breached with its rubble below and a shed afire; the keep's
// windows dark, merlons shot away and fires in the yard (parts/concord_town.js ruin); the gate's doors blown in, the
// colours' staff broken and black heaps where roofs fell. `death`: Prudence slews and drops through the platform, the
// colours go down (the effects layer sinks the whole).
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const RO = 2.8, RI = 2.0, WH = 1.35, KR = 0.95, KH = 3.3, RISE = 0.12;    // the star's points and re-entrants, wall height; the keep
// the colours' flagstaff: on the rampart of the north bastion (the point at 25/16 pi), 2.05 from the keep's axis, its
// foot on the rampart's turf, its top over the gun's highest reach; FN segments of cloth
const FA = 25 / 16 * PI, FR = 2.05, FN = 4;
const FLAG = { x: Math.cos(FA) * FR, z: Math.sin(FA) * FR, foot: WH - 0.05, pole: 5.0 - (WH - 0.05) };

export const meta = {
  id: 'citadel', name: 'Bellwether Keep', kind: 'building', faction: 'neutral', class: 'building-huge', size: 6, radius: 2.85, height: 5.0,
  clips: { idle: { dur: 6, loop: true, fps: 10 }, attack: { dur: 1.6, loop: true, fps: 24, hit: 0 }, death: { dur: 2.2, loop: false, fps: 24 } },
  variants: C.DMG.slice(),
  aim: ['prudence'],
  // (the lay swept clean of the merlons all round down to 11 degrees, see build's RISE; a mark closer in is shot from
  // the muzzle at that lay)
  pitchLim: [-0.19, 0.35],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch'],
};

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0;
  // the colours wave in every clip, on the clock (as before), each segment a little behind the one nearer the staff
  for (let k = 0; k < FN; k++) { const b = B['flag.flag' + k]; if (b) b.rotation.y = 0.22 * Math.sin(t * 2.5 - k * 0.9) * (k ? 1 : 0.5); }
  if (clip === 'attack') { const u = phase * 1.6, r = u < 0.04 ? u / 0.04 : u < 0.14 ? 1 : 1 - smooth((u - 0.14) / 0.6); B.barrel.position.z -= 0.25 * r; B.flash.scale.setScalar(u < 0.08 ? 1 - u / 0.08 : 1e-4); }
  else B.flash.scale.setScalar(1e-4);
  if (clip === 'death') { const f = smooth(phase / 0.7); B.prudence.rotation.z = 0.45 * f; B.prudence.position.y -= 0.7 * f; B.gun.rotation.x = 0.35 * f; if (B['flag.flag0']) B['flag.flag0'].position.y -= FLAG.pole * 0.75 * smooth((phase - 0.2) / 0.6); }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const lime = M.stone({ color: 0xcfc6b0, rough: 0.9 }), limeD = M.stone({ color: 0xb4ab96, rough: 0.92 }), turf = M.custom({ name: 'turf', color: 0x5e7040, rough: 1, metal: 0 });
  const paint = m.platePaint, flash = M.glow(0xffc070, 3, { ao: 0 }), win = M.lamp(K.PAL.lamp, 0.05, 1.8);
  const gm = M.iron({ color: 0x4a4c50, metal: 0.7, rough: 0.45 });
  K.bone('base');
  // (the gun platform turns on a drum RISE over the keep's top, and the merlons stand 0.06 lower: level with them, the
  // barrel ran 6 cm into the merlons at any depression and swept through the old flagstaff on the keep; meta.pitchLim)
  K.bone('prudence', { parent: 'base', pos: [0, KH + 0.12 + RISE, 0] });
  K.bone('gun', { parent: 'prudence', pos: [0, 0.42, 0.05] });
  K.bone('barrel', { parent: 'gun' });
  K.bone('flash', { parent: 'barrel', pos: [0, 0, 1.75] });
  const Bs = C.part(K, 'base', {}, 'base');
  const add = (P, g, mat, t) => P.add(g, mat, { uv: false, ...t });
  const stone = (P, g, mat, t) => P.add(g, mat, { uv: 1.5, ...t });
  // ================================================================ the star trace
  const star = (ro, ri) => { const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + PI / 16, r = i % 2 ? ri : ro; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return pts; };
  const shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const ringG = (ro, ri, w, h) => { const s = shape(star(ro, ri)); s.holes.push(new THREE.Path(star(ro - w, ri - w).reverse().map(([x, y]) => new THREE.Vector2(x, y)))); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-PI / 2); };
  // the battered plinth, the scarp wall, the cordon, the parapet (its walk behind at the rampart's top)
  stone(Bs, ringG(RO + 0.14, RI + 0.1, 0.5, 0.45), limeD, {});
  stone(Bs, ringG(RO, RI, 0.3, WH), lime, {});
  add(Bs, ringG(RO + 0.05, RI + 0.04, 0.1, 0.08), limeD, { pos: [0, WH - 0.12, 0] });
  stone(Bs, ringG(RO, RI, 0.14, 0.3), lime, { pos: [0, WH, 0] });
  add(Bs, new THREE.ExtrudeGeometry(shape(star(RO - 0.28, RI - 0.28)), { depth: WH - 0.05, bevelEnabled: false }).rotateX(-PI / 2), turf, {});
  // embrasures cut in the parapet at each point (dark slots) and a sentry box with a lamp
  for (let i = 0; i < 16; i += 2) {
    const a = i / 16 * TAU + PI / 16, ca = Math.cos(a), sa = Math.sin(a);
    if (!L2) add(Bs, C.cbox(K, 0.16, 0.16, 0.2, 0), m.dark, { pos: [ca * (RO - 0.05), WH + 0.2, sa * (RO - 0.05)], rot: [0, -a, 0] });
    if (!L2) { stone(Bs, K.cyl(0.16, 0.18, 0.5, seg(10, 5)), lime, { pos: [ca * (RO - 0.4), WH + 0.25, sa * (RO - 0.4)] }); add(Bs, K.cyl(0.001, 0.2, 0.18, seg(10, 5)), m.slate, { pos: [ca * (RO - 0.4), WH + 0.59, sa * (RO - 0.4)] }); add(Bs, C.cbox(K, 0.04, 0.1, 0.02, 0), win, { pos: [ca * (RO - 0.23), WH + 0.32, sa * (RO - 0.23)], rot: [0, -a + PI / 2, 0] }); }
  }
  // the gatehouse in the south curtain: a block over the wall with an arch, the doors, lanterns, the garrison's badge
  const gz = RI * Math.cos(PI / 16);
  stone(Bs, C.cbox(K, 1.2, WH + 0.6, 0.6, 0), lime, { pos: [0, (WH + 0.6) / 2, gz] });
  add(Bs, C.cbox(K, 1.26, 0.1, 0.66, 0), limeD, { pos: [0, WH + 0.6, gz] });
  if (!L2) for (let k = 0; k < 4; k++) add(Bs, C.cbox(K, 0.18, 0.16, 0.6, 0), lime, { pos: [-0.45 + k * 0.3, WH + 0.73, gz] });
  add(Bs, K.cyl(0.32, 0.32, 0.62, seg(14, 6), false, 0, PI), m.dark, { rot: [PI / 2, 0, PI / 2], pos: [0, 0.75, gz + 0.02] });
  add(Bs, C.cbox(K, 0.64, 0.75, 0.62, 0), m.dark, { pos: [0, 0.375, gz + 0.02] });
  add(Bs, C.cbox(K, 0.6, 0.95, 0.04, 0), m.woodDark, { pos: [0, 0.48, gz + 0.3], unless: 'dmg4' });
  add(Bs, C.cbox(K, 0.3, 0.9, 0.04, 0), m.soot, { pos: [-0.2, 0.3, gz + 0.1], rot: [-1.1, 0.3, 0], variant: 'dmg4' });
  if (L0) for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) add(Bs, K.ball(0.015, 4, 3), m.iron, { pos: [-0.22 + i * 0.15, 0.12 + j * 0.18, gz + 0.325] });
  if (!L2) { add(Bs, C.cbox(K, 0.32, 0.32, 0.03, 0), paint, { pos: [0, WH + 0.25, gz + 0.31] }); for (const sd of [1, -1]) add(Bs, C.cbox(K, 0.08, 0.12, 0.08, 0), win, { pos: [sd * 0.42, 1.0, gz + 0.34] }); }
  // the yard: sheds with slate roofs, a well, a pile of shot, a powder store
  for (const [x, z, a] of [[1.25, 0.5, 0.5], [-1.25, 0.55, -0.4], [0.2, -1.45, 0]]) {
    add(Bs, C.cbox(K, 0.7, 0.42, 0.4, 0), m.woodDark, { pos: [x, WH - 0.05 + 0.21, z], rot: [0, a, 0] });
    add(Bs, C.hull(THREE, [[-0.4, 0, -0.25], [0.4, 0, -0.25], [-0.4, 0, 0.25], [0.4, 0, 0.25], [-0.4, 0.18, 0], [0.4, 0.18, 0]]), m.slate, { pos: [x, WH + 0.37, z], rot: [0, a, 0] });
  }
  if (!L2) { stone(Bs, K.cyl(0.18, 0.2, 0.22, seg(12, 6)), lime, { pos: [-0.9, WH + 0.06, -1.1] }); add(Bs, new THREE.CircleGeometry(0.15, seg(12, 6)), M.custom({ name: 'water', color: 0x1a2a30, rough: 0.1, metal: 0.3 }), { rot: [-PI / 2, 0, 0], pos: [-0.9, WH + 0.17, -1.1] }); }
  if (L0) for (let i = 0; i < 10; i++) { const r = [0, 1, 2, 3, 0, 1, 2, 0, 1, 0][i], h = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3][i]; add(Bs, K.ball(0.07, 6, 4), m.iron, { pos: [1.0 + r * 0.14 + h * 0.07, WH + 0.02 + 0.07 + h * 0.11, -0.95] }); }
  // ================================================================ the keep
  stone(Bs, K.cyl(KR + 0.06, KR + 0.25, 0.9, seg(28, 10)), limeD, { pos: [0, 0.45, 0] });
  stone(Bs, K.cyl(KR, KR + 0.06, KH - 0.9, seg(28, 10)), lime, { pos: [0, 0.9 + (KH - 0.9) / 2, 0] });
  add(Bs, K.cyl(KR + 0.08, KR + 0.08, 0.06, seg(28, 10), true), limeD, { pos: [0, 2.0, 0] });
  // the corbelled gun platform and its crenellated parapet, the owner's colour as a band under the merlons
  stone(Bs, K.cyl(KR + 0.2, KR, 0.3, seg(28, 10)), limeD, { pos: [0, KH - 0.15, 0] });
  stone(Bs, K.cyl(KR + 0.2, KR + 0.2, 0.22, seg(28, 10), true), lime, { pos: [0, KH + 0.11, 0] });
  add(Bs, K.cyl(KR + 0.205, KR + 0.205, 0.07, seg(28, 10), true), paint, { pos: [0, KH + 0.02, 0] });
  add(Bs, K.cyl(KR + 0.18, KR + 0.18, 0.04, seg(28, 10)), limeD, { pos: [0, KH, 0] });
  const nm = L2 ? 0 : 16;
  for (let i = 0; i < nm; i++) {
    const a = i / nm * TAU, gone = i % 4 === 1 ? 'dmg3' : i % 4 === 3 ? 'dmg4' : undefined;
    stone(Bs, C.cbox(K, 0.22, 0.22, 0.14, 0), lime, { pos: [Math.cos(a) * (KR + 0.13), KH + 0.27, Math.sin(a) * (KR + 0.13)], rot: [0, -a + PI / 2, 0], unless: gone });
    if (gone) stone(Bs, C.cbox(K, 0.2, 0.07, 0.14, 0), limeD, { pos: [Math.cos(a) * (KR + 0.13), KH + 0.25, Math.sin(a) * (KR + 0.13)], rot: [0, -a + PI / 2 + 0.2, 0.15], variant: gone });
  }
  if (L0) for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * TAU; add(Bs, C.cbox(K, 0.08, 0.14, 0.1, 0), limeD, { pos: [Math.cos(a) * (KR + 0.06), KH - 0.32, Math.sin(a) * (KR + 0.06)], rot: [0, -a + PI / 2, 0] }); }
  for (const y of [1.3, 2.5]) for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU + 0.3 + y, pos = [Math.cos(a) * (KR + 0.035), y, Math.sin(a) * (KR + 0.035)], rot = [0, -a + PI / 2, 0];
    add(Bs, C.cbox(K, 0.06, 0.26, 0.02, 0), win, { pos, rot, unless: i % 2 ? 'dmg3' : 'dmg4' });
    add(Bs, C.cbox(K, 0.06, 0.26, 0.02, 0), m.soot, { pos, rot, variant: i % 2 ? 'dmg3' : 'dmg4' });
    // soot licking up the wall over the window (a see-through stain), from the first stage on
    if (!L2 && i % 2 === 0) add(Bs, new THREE.PlaneGeometry(0.26, 0.5), m.sootStain, { pos: [Math.cos(a) * (KR + 0.05), y + 0.32, Math.sin(a) * (KR + 0.05)], rot, variant: y > 2 ? 'dmg1' : 'dmg2' });
  }
  // the keep's door at the yard, its stair
  add(Bs, C.cbox(K, 0.3, 0.5, 0.04, 0), m.woodDark, { pos: [0, WH + 0.2, KR + 0.03] });
  // ================================================================ Prudence
  const Pr = C.part(K, 'prudence', {}, 'pru'), Gb = C.part(K, 'gun', {}, 'gunB'), Gn = C.part(K, 'barrel', {}, 'gun');
  add(Pr, K.cyl(0.62, 0.66, 0.14, seg(24, 8)), gm, { pos: [0, 0.07, 0] });
  if (!L2) add(Pr, K.cyl(0.67, 0.67, 0.03, seg(24, 8), true), m.brass, { pos: [0, 0.12, 0] });
  // the shield: a high curved plate in the owner's colour, its sides swept back, a sighting slot
  add(Pr, new THREE.CylinderGeometry(0.6, 0.6, 0.62, seg(18, 6), 1, true, -0.9, 1.8), paint, { pos: [0, 0.45, -0.05], side: 'double' });
  add(Pr, new THREE.CylinderGeometry(0.61, 0.61, 0.05, seg(18, 6), 1, true, -0.9, 1.8), gm, { pos: [0, 0.77, -0.05], side: 'double' });
  for (const sd of [1, -1]) add(Pr, C.hull(THREE, [[sd * 0.1, 0.14, -0.25], [sd * 0.2, 0.14, -0.25], [sd * 0.1, 0.14, 0.2], [sd * 0.2, 0.14, 0.2], [sd * 0.1, 0.55, 0.05], [sd * 0.2, 0.55, 0.05]]), gm, {});
  // the cradle with its recoil cylinders; the barrel: jacket, chase, muzzle ring; the breech with its handwheel
  add(Gb, C.cbox(K, 0.26, 0.22, 0.6, 0), gm, { pos: [0, 0, 0.05] });
  for (const sd of [1, -1]) add(Gb, K.cyl(0.05, 0.05, 0.7, seg(10, 5)), m.steel, { rot: [PI / 2, 0, 0], pos: [sd * 0.1, -0.1, 0.25] });
  add(Gn, K.lathe([[0, -0.4], [0.13, -0.4], [0.13, 0.35], [0.11, 0.45], [0.09, 0.5], [0.085, 1.55], [0.11, 1.6], [0.11, 1.7], [0.07, 1.7]], seg(16, 6)), gm, { rot: [PI / 2, 0, 0] });
  if (!L2) { add(Gn, K.cyl(0.135, 0.135, 0.06, seg(16, 6), true), m.brass, { rot: [PI / 2, 0, 0], pos: [0, 0, -0.2] }); add(Gn, new THREE.TorusGeometry(0.1, 0.012, 4, seg(12, 6)), m.brass, { rot: [0, PI / 2, 0], pos: [0.16, 0, -0.32] }); }
  add(C.part(K, 'flash', {}, 'fl'), K.ball(0.16, 6, 4), flash, { scale: [1, 1, 1.8] });
  add(Bs, K.cyl(0.6, 0.64, RISE + 0.04, seg(24, 8)), gm, { pos: [0, KH + 0.12 + RISE / 2 - 0.02, 0] });
  // the colours: the crest cloth on a tall flagstaff on the rampart of the north bastion, behind the keep. A staff
  // anywhere on the keep's top stood in the gun's sweep (the barrel reaches 1.86 from the keep's axis at every bearing,
  // from 11 degrees down to 20 up, so nothing fixed can rise through the keep's battlements), and one on the turning
  // platform swung round with the gun; here it is 2.0 out, clear of the muzzle all round, and tall enough (its top
  // at FLAG.top, over the gun's highest reach) to fly over the keep's crown from the game camera. The flag streams
  // outward, away from the keep. Shot down at the fourth stage: a stump, the colours fallen on the rampart.
  { const { x, z, pole, foot } = FLAG, out = Math.atan2(-z, x);   // (the flag's +x turned to point away from the keep)
    C.banner(K, 'base', { kind: 'flag', pole, w: 0.8, h: 0.52, segments: FN, pos: [x, foot, z], rot: [0, out, 0], unless: 'dmg4', name: 'flag' });
    Bs.rod([x, foot - 0.02, z], [x, foot + pole, z], 0.024, m.wood, { seg: seg(8, 5), r2: 0.038, unless: 'dmg4' });
    if (!L2) add(Bs, K.ball(0.045, 6, 4), m.brass, { pos: [x, foot + pole + 0.02, z], unless: 'dmg4' });
    // its foot: a stone block on the rampart, and two iron stays out to either side along the rampart
    stone(Bs, C.cbox(K, 0.2, 0.14, 0.2, 0), limeD, { pos: [x, foot + 0.05, z], rot: [0, out, 0] });
    if (!L2) for (const sd of [1, -1]) Bs.rod([x, foot + 0.9, z], [x + sd * z / FR * 0.42, foot + 0.01, z - sd * x / FR * 0.42], 0.008, m.dark, { seg: 3, unless: 'dmg4' });
    Bs.rod([x, foot - 0.02, z], [x + 0.03, foot + 0.55, z + 0.02], 0.038, m.wood, { seg: 5, variant: 'dmg4' });
    if (!L2) { const g = new THREE.PlaneGeometry(0.62, 0.4); g.rotateX(-PI / 2); add(Bs, g, C.bannerCloth(K, 'flag', 0.8 / 0.52), { pos: [x * 0.9 + 0.15, foot + 0.02, z * 0.9], rot: [0.05, out + 0.5, 0], side: 'double', variant: 'dmg4' }); } }
  K.light({ bone: 'flash', color: 0xffc070, size: 1.6, when: 'shot' });
  K.light({ bone: 'base', pos: [0, 1.0, gz + 0.45], color: K.PAL.lamp, size: 0.7, day: 0, night: 0.9, label: 'gate lanterns' });
  K.light({ bone: 'base', pos: [0, 2.0, 0], color: K.PAL.lamp, size: 1.4, day: 0, night: 0.5, label: 'keep windows', unless: 'dmg3' });
  // the second stage: a bastion's parapet breached (a dark gap, the stones spilled down the scarp), a shed afire
  { const a = 2 / 16 * TAU + PI / 16, ca = Math.cos(a), sa = Math.sin(a), br = 'dmg2';
    add(Bs, C.cbox(K, 0.5, 0.34, 0.36, 0), m.soot, { pos: [ca * (RO - 0.12), WH + 0.14, sa * (RO - 0.12)], rot: [0, -a, 0], variant: br });
    add(Bs, new THREE.IcosahedronGeometry(0.4, 0).scale(1.1, 0.5, 0.9), limeD, { pos: [ca * (RO + 0.05), 0.22, sa * (RO + 0.05)], rot: [0, a, 0], variant: br });
    if (!L2) for (let k = 0; k < 4; k++) add(Bs, C.cbox(K, 0.14, 0.1, 0.12, 0), lime, { pos: [ca * (RO + 0.3 + k * 0.05) + sa * (k - 1.5) * 0.2, 0.06, sa * (RO + 0.3 + k * 0.05) - ca * (k - 1.5) * 0.2], rot: [0, k, 0], variant: br }); }
  K.emit('fire', { bone: 'base', pos: [1.25, WH + 0.5, 0.5], damage: [0.4, 1], rate: 8, life: 1, size: [0.15, 0.45] });
  K.emit('smoke', { bone: 'base', pos: [1.25, WH + 0.8, 0.5], damage: [0.4, 1], rate: 3, life: 4, size: [0.2, 0.9], color: 0x2a2624 });
  C.ruin(K, 'base', { size: 6, fires: [[-1.25, WH + 0.45, 0.55], [0.4, KH + 0.2, 0.3], [0.2, WH + 0.45, -1.45], [-0.5, KH + 0.2, -0.3]], name: 'ruin' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.05], dir: [0, 0, 1], when: 'shot', size: [0.3, 0.9], color: 0xffd090, weapon: 'cannon' });
  K.emit('smoke', { bone: 'flash', pos: [0, 0, 0.1], rate: { attack: 6 }, life: 1.8, size: [0.2, 0.8] });
}
