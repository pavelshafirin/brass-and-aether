// The Airship Dock (Brass Concord, view3d/roster/concord.md "Airship Dock"): gantry and gasworks for the great
// airships (size 3): required for the Dreadnought, researches the Flak Turret.
// At the back-left the gasholder: a riveted bell painted in the owner's colour rising out of a brick water tank, in a
// guide frame of six dark iron columns with girder rings; at the back-right the retort house where the hydrogen is
// made (brick, slate with a coloured band, a stack, the retorts' glow through its arches). Across the front two
// lattice gantries of dark iron carry a travelling crane (its bridge's face and its cab in the owner's colour); in the
// timber cradle between them an airship hull of steel ring frames and girders, skinned in doped canvas from the
// stern forward as the dock works, until it stands finished as the Transport Dirigible's envelope.
// The hull's stages are the variant bits k1..k4 (k1 every frame and girder up, k2 the stern third skinned, k3 two
// thirds, k4 all of it with its fins and the owner's band); the game sets them from the queue's progress (actors.js
// INSTANCE: an idle dock shows k1 and k2, a half-built hull).
// Clips: idle (the bell breathes, the crane waits), work / research (the crane runs along the gantries, the bell rises,
// rivet sparks at the hull, the retorts glow), build (by progress: tank and retort house, the frame, the bell
// hoisted, the gantries, the crane, the cradle last).
// Damage: retort windows from 1, the bell holed and flaring at 2, a gantry's truss fallen at 3; near ruin (4) the crane
// down across the hull, half the gasholder's guide frame fallen and the hull blackened (and the library's fires and
// collapse from 3).
import * as C from '../parts/concord.js';
import * as DROP from './dropship.js';

const STAGES = { list: [] };
export const meta = {
  id: 'dock', name: 'Airship Dock', kind: 'building', faction: 'concord', class: 'building-large', size: 3, radius: 1.4, height: 2.3,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    work: { dur: 6, loop: true, fps: 20 },
    research: { dur: 6, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: [...C.DMG, 'k1', 'k2', 'k3', 'k4'],
};

const PI = Math.PI, TAU = PI * 2;
const GX = -0.7, GZ = -0.7, GR = 0.44, GT = 0.36, GF = 1.95;     // gasholder: centre, bell radius, tank height, frame top
const RX = 0.66, RZ = -0.88, RW = 0.98, RD = 0.6, RE = 0.72;     // retort house
const Z1 = -0.04, Z2 = 1.12, GH = 1.9, GXe = 1.2;                // the gantries' lines, height, legs' x
const HZ = (Z1 + Z2) / 2, HY = 0.86, HL = 1.86, HRr = 0.44;      // the hull (the Dropship's envelope): line, axis height, length, radius
// the hull's radius at t (0 stern .. 1 bow): the Dropship's profile (models/dropship.js radAt), the widest station
// 55 % of the way from the stern
const hr = (t) => t >= 0.55 ? HRr * Math.sqrt(Math.max(0.02, 1 - ((t - 0.55) / 0.45) ** 2)) : HRr * (1 - ((0.55 - t) / 0.55) ** 2 * 0.8);
const hx = (t) => -HL / 2 + HL * t;

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const buff = C.dope(K, C.DOPE.buff), tan = C.dope(K, C.DOPE.tan), mTC = M.cloth(0xb0a898, { team: 0.9 });
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.6);
  const tank = S.sink('tank', 0.08, 0.3, { dy: GT + 0.02 });
  const frame = S.sink('frame', 0.3, 0.5, { dy: GF + 0.05 });
  const bell = S.hoist('bell', 0.45, 0.6, { h: 1.6 });
  const retort = S.sink('retort', 0.1, 0.45, { dy: RE + 0.02 });
  const rroof = S.grow('rroof', 0.45, 0.6, { pos: [RX, RE, RZ] });
  const gant = S.sink('gantries', 0.5, 0.75, { dy: GH + 0.1 });
  const crane = S.hoist('crane', 0.75, 0.85, { h: 0.8, pos: [0, GH, 0] });
  const hull = S.pop('hull', 0.88, 0.95);
  const kit = S.pop('kit', 0.9, 0.95);
  K.bone('bellLift', { parent: bell, pos: [GX, GT, GZ] });
  K.bone('hook', { parent: crane, pos: [0, 0, HZ] });

  // ---- the gasholder: the brick water tank, the bell (holed and flaring at 2), the guide frame
  K.mesh(K.cyl(GR + 0.07, GR + 0.08, GT, L2 ? 8 : 20), m.brick, { bone: tank, pos: [GX, GT / 2, GZ], label: 'tank' });
  if (!L2) K.mesh(new THREE.RingGeometry(GR + 0.02, GR + 0.08, L0 ? 20 : 10).rotateX(-PI / 2), m.ashlar, { bone: tank, pos: [GX, GT + 0.002, GZ], label: 'tank coping' });
  K.mesh(new THREE.CircleGeometry(GR + 0.02, L2 ? 8 : 16).rotateX(-PI / 2), M.custom({ name: 'tankWater', color: 0x2a3a40, rough: 0.2, metal: 0.1 }), { bone: tank, pos: [GX, GT - 0.03, GZ], label: 'water' });
  // the bell: a riveted drum with a shallow domed crown, its rivet lines and a crown rail
  K.mesh(K.cyl(GR, GR, 0.8, L2 ? 8 : 20, true), m.platePaint, { bone: 'bellLift', pos: [0, 0.4, 0], side: 'double', label: 'bell' });
  K.mesh(new THREE.SphereGeometry(GR / Math.sin(0.5), L2 ? 8 : 20, L2 ? 1 : 3, 0, TAU, 0, 0.5).translate(0, -GR / Math.tan(0.5), 0), m.platePaint, { bone: 'bellLift', pos: [0, 0.8, 0], label: 'bell crown' });
  if (!L2) for (const y of [0.25, 0.55]) K.mesh(K.cyl(GR + 0.006, GR + 0.006, 0.02, L0 ? 20 : 10, true), m.dark, { bone: 'bellLift', pos: [0, y, 0], label: 'bell lap' });
  if (!L2) K.mesh(new THREE.TorusGeometry(GR * 0.55, 0.008, 3, 12).rotateX(PI / 2), m.dark, { bone: 'bellLift', pos: [0, 0.86, 0], label: 'crown rail' });
  K.mesh(new THREE.CircleGeometry(0.12, 6), m.black, { bone: 'bellLift', pos: [GR * 0.7, 0.55, GR * 0.72], rot: [0, PI / 4, 0], variant: 'dmg2', label: 'bell hole' });
  // the guide frame: six columns, rings at mid height and the top, a rail-and-roller at each column
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * TAU, x = GX + Math.cos(a) * (GR + 0.13), z = GZ + Math.sin(a) * (GR + 0.13);
    // (near ruin the three columns on the yard side are down, broken off at a third of their height)
    const down = i >= 1 && i <= 3 ? 'dmg4' : undefined;
    b.bar([x, 0, z], [x, GF, z], L2 ? 0.05 : 0.04, m.dark, { bone: frame, unless: down, label: 'guide frame' });
    if (down) { b.bar([x, 0, z], [x, GF * 0.3, z], L2 ? 0.05 : 0.04, m.dark, { bone: frame, variant: 'dmg4', label: 'frame stumps' }); if (!L2) b.bar([x, GF * 0.3, z], [x - Math.cos(a) * 0.3, 0.05, z + 0.6], 0.04, m.dark, { bone: frame, variant: 'dmg4', label: 'frame fallen' }); }
    if (L0) b.bar([x, GF * 0.5, z], [GX + Math.cos(a + TAU / 6) * (GR + 0.13), GF, GZ + Math.sin(a + TAU / 6) * (GR + 0.13)], 0.012, m.dark, { bone: frame, unless: 'dmg4', label: 'guide frame' });
  }
  for (const y of L2 ? [GF] : [GF * 0.5, GF]) K.mesh(new THREE.TorusGeometry(GR + 0.13, 0.022, 3, 6).rotateX(PI / 2).rotateY(PI / 6), m.dark, { bone: frame, pos: [GX, y, GZ], unless: 'dmg4', label: 'guide frame' });
  if (!L2) for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; K.mesh(K.box(0.05, 0.04, 0.05, 0), m.paint, { bone: frame, pos: [GX + Math.cos(a) * (GR + 0.13), GF + 0.04, GZ + Math.sin(a) * (GR + 0.13)], unless: i >= 1 && i <= 3 ? 'dmg4' : undefined, label: 'frame caps' }); }

  // ---- the retort house: brick, arched openings to the yard glowing from the retorts, slate with a band, a stack
  const arch = (x, o = {}) => ({ kind: 'window', x, y: 0.1, w: 0.2, h: 0.46, head: 'arch', ...o });
  C.block(K, retort, { w: RW, d: RD, h: RE, pos: [RX, 0, RZ], strings: [], cornice: 'eaves', name: 'ret', flat: ['back', 'left', 'right'],
    front: [{ kind: 'door', x: -0.3, y: 0, w: 0.26, h: 0.5, fill: false }, { kind: 'door', x: 0.05, y: 0.1, w: 0.18, h: 0.4, fill: false }, arch(0.33, { fill: { unless: 'dmg1' } })],
    back: [], left: [arch(0)], right: [] });
  for (const x of [-0.3, 0.05]) K.mesh(new THREE.PlaneGeometry(0.2, 0.38), M.glow(0xff7a28, 1.2, { night: 2.4 }), { bone: retort, pos: [RX + x, 0.25, RZ + RD / 2 - 0.08], label: 'retort glow' });
  // a canvas awning over the retorts' doors in the owner's colour, and the works' name board on the gable
  C.awning(K, retort, { w: 0.86, d: 0.26, drop: 0.1, pos: [RX - 0.05, 0.62, RZ + RD / 2], name: 'awning' });
  K.mesh(K.box(0.5, 0.1, 0.02, 0), m.paint, { bone: retort, pos: [RX, 0.9, RZ + RD / 2 + 0.01], label: 'name board' });
  C.roof(K, rroof, { type: 'gable', pattern: 'band', w: RW + 0.06, d: RD + 0.06, pitch: 34, gutters: lod < 2, name: 'retRoof' });
  C.stack(K, retort, { type: 'R', height: 1.55, radius: 0.08, pos: [RX + 0.34, RE, RZ - 0.12], tc: true, name: 'retStack' });
  C.brokenPane(K, retort, [RX + 0.33, 0.1, RZ + RD / 2], 0.2, 0.46, 'dmg1', lod);

  // ---- the gantries: two lattice frames of dark iron across the front, a walkway on each, the travelling crane
  for (const z of [Z1, Z2]) {
    for (const x of [-GXe, GXe]) {
      b.bar([x - 0.06, 0, z], [x - 0.03, GH, z], 0.035, m.dark, { bone: gant, label: 'gantry legs' });
      b.bar([x + 0.06, 0, z], [x + 0.03, GH, z], 0.035, m.dark, { bone: gant, label: 'gantry legs' });
      if (!L2) for (let j = 0; j < 4; j++) b.bar([x - 0.055, j * GH / 4, z], [x + 0.05, (j + 1) * GH / 4, z], 0.012, m.dark, { bone: gant, label: 'gantry legs' });
    }
    C.lattice(K, gant, { a: [-GXe, GH, z], b: [GXe, GH, z], depth: 0.16, bar: 0.014, mat: m.dark, ghost: false, name: 'truss' + (z < 0 ? 'B' : 'F') });
    if (!L2) K.mesh(K.box(2 * GXe, 0.015, 0.14, 0), m.wood, { bone: gant, pos: [0, GH + 0.17, z], label: 'walkway' });
    // its handrail at the waist of the rigger, who is drawn as the game's men are (CREW)
    if (!L2) { const y = GH + 0.18, zr = z + 0.065; b.bar([-GXe, y + 0.38, zr], [GXe, y + 0.38, zr], 0.008, m.dark, { bone: gant, label: 'walkway rail' });
      for (let i = 0; i <= 6; i++) { const x = -GXe + i * GXe / 3; b.bar([x, y, zr], [x, y + 0.38, zr], 0.007, m.dark, { bone: gant, label: 'walkway rail' }); } }
  }
  // the fallen truss (dmg3): the front gantry's girder down across the cradle
  if (!L2) b.bar([-GXe, GH, Z2], [GXe - 0.3, 0.2, Z2 - 0.1], 0.14, m.dark, { bone: gant, variant: 'dmg3', label: 'fallen truss' });
  // the crane: a bridge of two box girders between the gantries' heads, their faces in the owner's colour, the cab
  // hanging under one end, the crab and its hook on a rope to the hull
  for (const dx of [-0.07, 0.07]) {
    K.mesh(K.box(0.05, 0.12, Z2 - Z1 + 0.2, 0), m.dark, { bone: crane, pos: [dx, 0.26, HZ], unless: 'dmg4', label: 'bridge' });
    K.mesh(K.box(0.006, 0.1, Z2 - Z1 + 0.16, 0), m.paint, { bone: crane, pos: [dx + Math.sign(dx) * 0.03, 0.26, HZ], unless: 'dmg4', label: 'bridge face' });
  }
  K.mesh(K.box(0.2, 0.18, 0.2, 0), m.platePaint, { bone: crane, pos: [0, 0.1, Z2 - 0.05], unless: 'dmg4', label: 'cab' });
  if (!L2) K.mesh(K.box(0.205, 0.06, 0.12, 0), m.glass, { bone: crane, pos: [0, 0.12, Z2 - 0.05], unless: 'dmg4', label: 'cab' });
  K.mesh(K.box(0.18, 0.08, 0.16, 0), m.dark, { bone: crane, pos: [0, 0.34, HZ], unless: 'dmg4', label: 'crab' });
  if (!L2) K.mesh(K.box(0.008, 0.62, 0.008, 0), m.dark, { bone: 'hook', pos: [0, 0.0, 0], unless: 'dmg4', label: 'rope' });
  K.mesh(K.box(0.06, 0.08, 0.04, 0), m.dark, { bone: 'hook', pos: [0, -0.32, 0], unless: 'dmg4', label: 'hook' });

  // near ruin the crane has come down: its bridge fallen from the back gantry across the hull's bow, the cab on the ground
  K.mesh(K.box(0.18, 0.12, Z2 - Z1 + 0.2, 0), m.dark, { bone: gant, pos: [0.5, GH * 0.45, HZ], rot: [0.75, 0.25, 0.1], variant: 'dmg4', label: 'crane fallen' });
  K.mesh(K.box(0.2, 0.18, 0.2, 0), m.platePaint, { bone: kit, pos: [0.55, 0.09, Z2 + 0.15], rot: [0.2, 0.6, 1.3], variant: 'dmg4', label: 'cab fallen' });
  // ---- the cradle: three timber trestles under the hull, keel blocks
  for (const x of [-0.75, 0, 0.75]) {
    K.mesh(K.box(0.1, 0.1, 0.7, 0), m.woodDark, { bone: kit, pos: [x, 0.05, HZ], label: 'cradle' });
    for (const s of [-1, 1]) b.bar([x, 0.1, HZ + s * 0.33], [x, HY - 0.05, HZ + s * 0.24], 0.06, m.wood, { bone: kit, label: 'cradle' });
    K.mesh(K.box(0.08, HY - hr(0.5 + x / HL) - 0.05, 0.08, 0), m.woodDark, { bone: kit, pos: [x, (HY - hr(0.5 + x / HL)) / 2 + 0.05, HZ], label: 'keel blocks' });
  }

  // ---- the hull: steel ring frames and girders; the canvas skin by stages from the stern; at k4 the Dropship's envelope
  {
    const st = L2 ? [0, 0.25, 0.5, 0.75, 1] : L0 ? [0, 0.08, 0.17, 0.28, 0.4, 0.52, 0.64, 0.75, 0.85, 0.93, 1] : [0, 0.17, 0.4, 0.64, 0.85, 1];
    const ring = (t, o) => { const r = hr(t); if (r < 0.03) return; K.mesh(new THREE.TorusGeometry(r, L2 ? 0.014 : 0.01, 3, L2 ? 8 : 14).rotateY(PI / 2), m.steel, { bone: hull, pos: [hx(t), HY, HZ], label: 'ring frames', ...o }); };
    // always: the keel and the stern rings (the hull laid down); k1: every ring and the longitudinal girders
    K.mesh(K.box(HL * 0.94, 0.04, 0.04, 0), m.steel, { bone: hull, pos: [0, HY - HRr + 0.02, HZ], label: 'keel' });
    for (const t of st) (t <= 0.28 ? ring(t, {}) : ring(t, { variant: 'k1' }));
    const nl = L2 ? 4 : 6;
    for (let i = 0; i < nl; i++) {
      const a = (i + 0.5) / nl * TAU;
      for (let j = 0; j < st.length - 1; j++) {
        const t0 = st[j], t1 = st[j + 1];
        b.bar([hx(t0), HY + Math.cos(a) * hr(t0), HZ + Math.sin(a) * hr(t0)], [hx(t1), HY + Math.cos(a) * hr(t1), HZ + Math.sin(a) * hr(t1)], 0.012, m.steel, { bone: hull, variant: 'k1', unless: 'dmg4', label: 'girders' });
      }
    }
    // the skin: doped canvas laid from the stern, buff and grey-tan sections as the Dropship's gores (k2, k3), each
    // hidden when the whole ship stands finished (k4: the Dropship's own envelope, fins, bands and net, models/
    // dropship.js); burnt off at 4
    const skin = (t0, t1, v, mat, grow = 0) => {
      const n = L2 ? 3 : L0 ? 8 : 4, pts = [];
      for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; pts.push(new THREE.Vector2(Math.max(0.005, hr(t) + 0.006 + grow), hx(t))); }
      const g = new THREE.LatheGeometry(pts, L2 ? 8 : L0 ? 16 : 10); g.rotateZ(-PI / 2); g.rotateX(PI / 2);
      K.mesh(g, mat, { bone: hull, pos: [0, HY, HZ], variant: v, unless: 'k4', side: 'double', label: 'skin' });
    };
    skin(0, 0.4, 'k2', buff); skin(0.4, 0.75, 'k3', tan);
    // the owner's band where the Dropship carries its first (k3)
    skin(0.68, 0.72, 'k3', mTC, 0.004);
    K.bone('ship', { parent: hull, pos: [0, HY, HZ], rot: [0, PI / 2, 0] });
    C.embed(K, DROP, { bone: 'ship', prefix: 'ship.', lod: Math.min(2, lod + 1), keep: ['body', 'env', 'rudder', 'elevator'], variant: 'k4' });
    // burnt (dmg4): a black scar along the hull's belly (its skins stay: each already takes its stage and k4, the two
    // conditions a part may carry)
    K.mesh(K.box(HL * 0.6, 0.3, 0.5, 0), m.soot, { bone: hull, pos: [0, HY - 0.25, HZ], variant: 'dmg4', label: 'burnt' });
  }

  // ---- hands: a rigger on the front walkway, a fitter at the cradle; lamps
  C.figCrew(K, gant, { grow: C.CREW, ghost: L2, name: 'rigger', pos: [-0.5, GH + 0.18, Z2], rot: [0, PI, 0], pose: 'hold' });
  C.figCrew(K, kit, { grow: C.CREW, ghost: L2, name: 'fitter', pos: [0.95, 0, HZ + 0.42], rot: [0, -PI / 2, 0], pose: 'hold' });
  C.lampG(K, kit, { pos: [-1.2, 0, 1.3], name: 'lamp' });
  if (!L2) { C.barrel(K, kit, { pos: [0.1, 0, -0.35], name: 'barrelA' }); C.crate(K, kit, { pos: [-0.15, 0, -0.32], name: 'crateA' }); }
  // the gas main from the tank to the hull's stern
  if (!L2) { b.bar([GX + 0.5, 0.08, GZ + 0.2], [-1.0, 0.08, HZ - 0.3], 0.035, m.dark, { bone: kit, label: 'gas main' }); b.bar([-1.0, 0.08, HZ - 0.3], [-1.0, HY - 0.2, HZ - 0.2], 0.03, m.dark, { bone: kit, label: 'gas main' }); }

  // ---- construction
  C.site(K, site, { what: 'trench', w: RW - 0.1, d: RD - 0.1, pos: [RX, 0, RZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.2, 0, 0.5], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: RW + 0.1, h: RE, pos: [RX, 0, RZ + RD / 2 + 0.1], lift: 0.4, name: 'scafF' });

  // ---- lights and emitters
  K.light({ bone: retort, pos: [RX, 0.3, RZ + RD / 2 + 0.2], color: 0xff8a40, size: 0.9, day: 0.2, night: 1.0, flicker: 0.4, built: [1, 1] });
  K.light({ bone: gant, pos: [0, GH - 0.1, HZ], color: 0xe8f0ff, size: 1.6, day: 0, night: 1.1, when: 'work', built: [1, 1], label: 'arc lamps' });
  K.light({ bone: kit, pos: [0.4, HY, HZ], color: 0xfff0d0, size: 0.4, day: 0.3, night: 1, when: 'work', curve: { work: [1, 0, 0, 1, 0, 1, 0, 0], research: [1, 0, 0, 1, 0, 1, 0, 0] }, label: 'rivet forge' });
  K.emit('sparks', { bone: kit, pos: [0.45, HY + 0.2, HZ + 0.25], rate: { work: 8, research: 8, idle: 0 }, built: [1, 1], life: 0.4, size: [0.01, 0.02], color: 0xffc060, label: 'riveting' });
  K.emit('smoke', { bone: retort, pos: [RX + 0.34, RE + 1.6, RZ - 0.12], rate: { idle: 0.8, work: 2, research: 2 }, built: [1, 1], life: 3.5, size: [0.06, 0.4], speed: 0.15, rise: 0.15 });
  K.emit('fire', { bone: 'bellLift', pos: [GR * 0.7, 0.6, GR * 0.72], rate: 6, damage: [0.4, 1], life: 0.6, size: [0.05, 0.2], label: 'gas flare' });
  K.emit('hurtsmoke', { bone: retort, pos: [RX, RE + 0.3, RZ], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  C.plot(K, 'root', { stager: S, size: 3, ground: 'setts', edge: 'wall', gate: 0.8, gateX: 0.0, edgeBone: kit, name: 'plot' });
  C.ruin(K, 'root', { size: 3, fires: [[RX, RE + 0.2, RZ], [GX, 0.9, GZ], [0, HY, HZ]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, busy = clip === 'work' || clip === 'research', build = clip === 'build';
  C.waveFlags(P, ['plotFlag'], build ? 0 : phase, 2);
  // the bell breathes with the gas: a little at idle, filling higher while the dock works
  if (B.bellLift) B.bellLift.position.y += build ? 0 : busy ? 0.18 + 0.06 * Math.sin(phase * TAU) : 0.1 + 0.03 * Math.sin(phase * TAU);
  // the crane runs along the gantries while the dock works (out and back a loop), the hook rising and falling
  if (B.crane && !build) B.crane.position.x += busy ? 0.75 * Math.sin(phase * TAU) : -0.3;
  if (B.hook) B.hook.position.y += busy ? -0.1 + 0.08 * Math.sin(phase * TAU * 2) : 0;
}
