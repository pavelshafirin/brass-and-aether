// The Airship Dock (Brass Concord, view3d/roster/concord.md "Airship Dock"): the works where the great airships are
// built (size 3): required for the Dreadnought, researches the Flak Turret.
// Across the front the erecting shed (the owner found the old open gantries "an incomplete building", 26 Dec): an
// iron-framed airship shed the whole width of the plot, on a brick plinth, walls of grey plate on exposed portal frames
// whose arched ribs stand over a barrel roof of plate with a glazed crown, a band of the owner's colour down both flanks
// and a row of tall windows (lit at night), the name board on the front; its east end all doors, two great leaves in
// the owner's colour; the west gable shut with a small door and a round window. Inside, on a timber cradle, the hull
// of an airship (steel ring frames and girders, skinned in doped canvas from the stern forward as the dock works, until
// it stands finished as the Transport Dirigible's envelope). Behind the shed, at the back-left, the gasholder: a riveted
// bell painted in the owner's colour rising out of a brick water tank, in a guide frame of six dark iron columns; at
// the back-right the retort house where the hydrogen is made (brick, slate with a coloured band, a stack, the retorts'
// glow through its arches), the gas main from the holder into the shed's back wall. At the apron's corner a slim signal
// mast with red lamps and a windsock in the owner's colour; landing lamps along the apron before the doors. No hands
// on show.
// The hull's stages are the variant bits k1..k4 (k1 every frame and girder up, k2 the stern third skinned, k3 two
// thirds, k4 all of it with its fins and the owner's band); the game sets them from the queue's progress (actors.js
// INSTANCE: an idle dock shows k1 and k2, a half-built hull, hidden behind the shut doors).
// Clips: idle (the doors shut, a lit crack between them, the bell breathes, the sock swings), work / research (the
// doors swing open on the lit shed and the hull, rivet sparks at it, the bell rises, the retorts glow), build (by
// progress: tank and retort house, the frame, the bell hoisted, the shed's walls and frames, its roof, the mast, the
// cradle and hull last; the scaffold screens and the site's clutter only while it is built).
// Damage: retort windows from 1, the bell holed and flaring at 2, a hole in the shed's roof at 3; near ruin (4) the
// shed's west half burnt off to its ribs, the south door leaf down on the apron, half the gasholder's guide frame
// fallen and the hull blackened (and the library's fires and collapse from 3).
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
const SX0 = -1.36, SX1 = 0.98, SZ0 = -0.06, SZ1 = 1.2, SEH = 1.0, SRISE = 0.42;   // the erecting shed: ends (x), flanks (z), eaves, roof rise
const SXC = (SX0 + SX1) / 2, SZC = (SZ0 + SZ1) / 2;
const SR = (((SZ1 - SZ0) / 2) ** 2 + SRISE * SRISE) / (2 * SRISE), SA = Math.asin((SZ1 - SZ0) / 2 / SR), SCY = SEH + SRISE - SR;   // its roof's arc
const MX = 1.3, MZ = 1.3, MH = 1.75;                              // the signal mast: foot, head height
const HZ = SZC - 0.03, HY = 0.86, HL = 1.86, HRr = 0.44;          // the hull (the Dropship's envelope): line, axis height, length, radius
// the hull's radius at t (0 stern .. 1 bow): the Dropship's profile (models/dropship.js radAt), the widest station
// 55 % of the way from the stern
const hr = (t) => t >= 0.55 ? HRr * Math.sqrt(Math.max(0.02, 1 - ((t - 0.55) / 0.45) ** 2)) : HRr * (1 - ((0.55 - t) / 0.55) ** 2 * 0.8);
const hx = (t) => -HL / 2 + HL * t;

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const buff = C.dope(K, C.DOPE.buff), tan = C.dope(K, C.DOPE.tan), mTC = M.cloth(0xb0a898, { team: 0.9 });
  const mWin = M.lamp(0xffd8a0, 0.05, 1.6, { color: 0x1c2026 }), mCrown = M.custom({ name: 'shedCrown', color: 0x2a323a, metal: 0.5, rough: 0.25, emissive: 0xffd8a0, glow: 0, night: 1.2 });
  const mRed = M.glow(0xff3020, 1.4, { night: 3 }), mLand = M.glow(0xffd080, 0.3, { night: 2.4 });
  // the shed's plate: a warm galvanised grey on the walls, a cooler weathered grey on the roof (lighter than the
  // library's gunmetal plate, and nearly matt: a metal roof this large facing the sky read near black)
  const mWall = M.plate({ color: 0x9a968c, metal: 0.05, rough: 0.8 }), mRoof = M.plate({ color: 0x858a90, metal: 0.05, rough: 0.75 });
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.6);
  const tank = S.sink('tank', 0.08, 0.3, { dy: GT + 0.02 });
  const frame = S.sink('frame', 0.3, 0.5, { dy: GF + 0.05 });
  const bell = S.hoist('bell', 0.45, 0.6, { h: 1.6 });
  const retort = S.sink('retort', 0.1, 0.45, { dy: RE + 0.02 });
  const rroof = S.grow('rroof', 0.45, 0.6, { pos: [RX, RE, RZ] });
  const shed = S.sink('shed', 0.45, 0.72, { dy: SEH + SRISE + 0.1 });
  const sroof = S.grow('sroof', 0.66, 0.86, { pos: [SXC, SEH, SZC] });
  const mast = S.sink('mast', 0.6, 0.85, { dy: MH + 0.1 });
  const hull = S.pop('hull', 0.88, 0.95);
  const kit = S.pop('kit', 0.9, 0.95);
  K.bone('bellLift', { parent: bell, pos: [GX, GT, GZ] });
  K.bone('doorN', { parent: shed, pos: [SX1 + 0.08, 0, SZ1] });
  K.bone('doorS', { parent: shed, pos: [SX1 + 0.08, 0, SZ0] });
  K.bone('sock', { parent: mast, pos: [MX, MH - 0.02, MZ], rot: [0, 2.2, 0] });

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

  // ---- the erecting shed: an iron-framed airship shed over the slip, the hull's whole length. A brick plinth, walls
  // of grey plate on exposed portal frames of dark iron (arched ribs over the barrel roof), a band in the owner's colour
  // along both flanks and the name board on the front; a row of tall windows down each flank (lit at night, bright
  // while it works), a glazed crown along the roof; the east end all doors: two great leaves in the owner's colour,
  // shut at idle (a lit crack between them), swung open while it works on a lit shed and the hull on its cradle; the
  // west gable shut, a small door and a round window in it. Near ruin (4) the roof's west half burnt off to its ribs and
  // a door leaf down; a hole in the roof from 3.
  {
    const W = SZ1 - SZ0, ns = L2 ? 8 : L0 ? 22 : 12, LEN = SX1 - SX0;
    // the profile across the shed (z from its middle, y up): the walls to the eaves, the arc over them
    const prof = (n) => { const pts = []; for (let i = 0; i <= n; i++) { const a = -SA + 2 * SA * i / n; pts.push([SR * Math.sin(a), SCY + SR * Math.cos(a)]); } return pts; };
    // a slab of the shape in the (z, y) plane, `t` thick along x, centred on x = 0
    const slab = (pts, t) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))), { depth: t, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -t / 2); g.rotateY(PI / 2); return g; };
    // the walls: a brick plinth and plate above, both flanks
    for (const z of [SZ0, SZ1]) {
      K.mesh(K.box(LEN, 0.24, 0.08, 0), m.brick, { bone: shed, pos: [SXC, 0.12, z], label: 'plinth' });
      K.mesh(K.box(LEN - 0.02, SEH - 0.24, 0.05, 0), mWall, { bone: shed, pos: [SXC, 0.24 + (SEH - 0.24) / 2, z], label: 'walls' });
      K.mesh(K.box(LEN, 0.07, 0.06, 0), m.paint, { bone: shed, pos: [SXC, SEH - 0.12, z], label: 'band' });
      // the windows: tall, dark glass by day, lit at night and while it works
      if (L2) K.mesh(K.box(LEN - 0.5, 0.42, 0.06, 0), mWin, { bone: shed, pos: [SXC, 0.58, z], label: 'windows' });
      else for (let i = 0; i < 6; i++) K.mesh(K.box(0.16, 0.42, 0.06, 0), mWin, { bone: shed, pos: [SX0 + 0.3 + i * (LEN - 0.6) / 5, 0.58, z], label: 'windows' });
      if (!L2) for (let i = 0; i < 6; i++) K.mesh(K.box(0.2, 0.03, 0.07, 0), m.dark, { bone: shed, pos: [SX0 + 0.3 + i * (LEN - 0.6) / 5, 0.36, z], label: 'sills' });
    }
    // the dark shed inside (seen through the open doors), its floor of setts
    // (kept below the eaves: any higher and its corners poke through the roof's arc near the walls)
    // n-wing: no longer black: the shed's inside in dark plate graded from the lit doors (east) into the dim far end,
    // its floor a warmer grey, without baked occlusion (inside a closed box the bake would turn it all black); the
    // portal frames standing out darker down both walls, and a row of lamps hung from the roof, so the shed's depth
    // reads through the open doors (no real light: the light count is fixed)
    {
      const g = K.box(LEN - 0.1, SEH - 0.04, W - 0.1, 0), P = g.attributes.position, col = [], far = new THREE.Color(0x24262a), near = new THREE.Color(0x7a746a), floor = new THREE.Color(0x8a8070);
      for (let i = 0; i < P.count; i++) { const t = (P.getX(i) + (LEN - 0.1) / 2) / (LEN - 0.1), c = far.clone().lerp(near, Math.pow(t, 1.3)); if (P.getY(i) < -(SEH - 0.04) / 2 + 0.01) c.lerp(floor, 0.35 * t + 0.15); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      K.mesh(g, M.custom({ name: 'dock.inside', color: 0xffffff, rough: 0.9, metal: 0.2, ao: 0, grime: 0 }), { bone: shed, pos: [SXC, (SEH - 0.04) / 2, SZC], side: 'back', label: 'inside' });
      if (!L2) {
        for (let i = 1; i <= 4; i++) for (const sd of [-1, 1]) K.mesh(K.box(0.06, SEH - 0.06, 0.04, 0), M.custom({ name: 'dock.insideRib', color: 0x2a2c30, rough: 0.8, metal: 0.3, ao: 0, grime: 0 }), { bone: shed, pos: [SX0 + i * LEN / 5, (SEH - 0.06) / 2, SZC + sd * (W / 2 - 0.08)], label: 'inside' });
        const lampM = M.lamp(0xffe0b0, 0.6, 2.2);
        for (let i = 0; i < 4; i++) { const x = SX0 + (i + 0.6) * LEN / 4.4; K.mesh(K.cyl(0.004, 0.004, 0.12, 3), m.dark, { bone: shed, pos: [x, SEH - 0.12, SZC], label: 'inside lamps' }); K.mesh(K.cone(0.05, 0.04, L0 ? 10 : 6), m.dark, { bone: shed, pos: [x, SEH - 0.18, SZC], label: 'inside lamps' }); K.mesh(K.ball(0.025, L0 ? 8 : 5, 4), lampM, { bone: shed, pos: [x, SEH - 0.21, SZC], label: 'inside lamps' }); }
      }
    }
    // the west gable: the whole profile in plate on the brick plinth, its door and round window
    K.mesh(slab([[-W / 2, 0], [W / 2, 0], [W / 2, SEH], ...prof(L2 ? 6 : 12).slice(1, -1).reverse(), [-W / 2, SEH]], 0.06), mWall, { bone: shed, pos: [SX0, 0, SZC], label: 'gable W' });
    K.mesh(K.box(0.07, 0.24, W + 0.02, 0), m.brick, { bone: shed, pos: [SX0, 0.12, SZC], label: 'plinth' });
    if (!L2) { K.mesh(K.box(0.07, 0.34, 0.2, 0), m.woodDark, { bone: shed, pos: [SX0 - 0.01, 0.17, SZC + 0.25], label: 'side door' });
      K.mesh(K.cyl(0.12, 0.12, 0.07, L0 ? 14 : 8).rotateZ(PI / 2), mWin, { bone: shed, pos: [SX0 - 0.01, SEH + 0.12, SZC], label: 'rose window' });
      K.mesh(new THREE.TorusGeometry(0.13, 0.02, 3, L0 ? 14 : 8).rotateY(PI / 2), m.paint, { bone: shed, pos: [SX0 - 0.04, SEH + 0.12, SZC], label: 'rose window' }); }
    // the east end's frame round the doors: posts and the arch, in dark iron, a painted lintel band
    for (const z of [SZ0, SZ1]) K.mesh(K.box(0.1, SEH, 0.1, 0), m.dark, { bone: shed, pos: [SX1, SEH / 2, z], label: 'door frame' });
    K.mesh(new THREE.TorusGeometry(SR + 0.02, 0.05, 3, ns, 2 * SA).rotateZ(PI / 2 - SA).rotateY(PI / 2), m.dark, { bone: shed, pos: [SX1, SCY, SZC], label: 'door frame' });
    // the doors: each leaf half the profile, hinged at its flank, plate in the owner's colour with dark ribs
    for (const [nm, sd] of [['doorN', 1], ['doorS', -1]]) {
      const pts = [[0, 0], [W / 2, 0]]; const n = L2 ? 3 : 7;
      for (let i = 0; i <= n; i++) { const d = i / n * (W / 2); pts.push([W / 2 - d, SCY + Math.sqrt(SR * SR - d * d)]); }
      // (the leaf runs from its hinge, u = 0, to the middle; laid along -z for the north leaf and +z for the south)
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(W / 2 - u, v))), { depth: 0.04, bevelEnabled: false, curveSegments: 1 });
      g.translate(-W / 2, 0, -0.02); g.rotateY(sd > 0 ? -PI / 2 : PI / 2);
      K.mesh(g, m.platePaint, { bone: nm, label: 'doors', unless: sd > 0 ? undefined : 'dmg4' });
      if (!L2) for (const y of [0.25, 0.6, 0.95]) K.mesh(K.box(0.05, 0.035, W / 2 - 0.04, 0), m.dark, { bone: nm, pos: [0.025, y, -sd * (W / 4)], label: 'door ribs', unless: sd > 0 ? undefined : 'dmg4' });
      if (!L2) K.mesh(K.box(0.05, SEH + 0.2, 0.04, 0), m.dark, { bone: nm, pos: [0.025, (SEH + 0.2) / 2, -sd * (W / 2 - 0.03)], label: 'door ribs', unless: sd > 0 ? undefined : 'dmg4' });
    }
    // the light between the shut leaves, and the lit shed behind them when they open
    K.mesh(K.box(0.05, SEH + 0.3, 0.02, 0), mWin, { bone: 'doorN', pos: [0, (SEH + 0.3) / 2, -W / 2 + 0.005], label: 'door crack' });
    // the south leaf fallen (dmg4), lying inside the doorway
    K.mesh(K.box(SEH + 0.3, 0.04, W / 2, 0), m.platePaint, { bone: kit, pos: [SX1 - 0.62, 0.06, SZ0 + W / 4], rot: [0, 0.15, 0.06], variant: 'dmg4', label: 'door fallen' });
    // the portal frames: posts up both flanks and an arched rib over the roof, standing proud of the plate
    const nf = L2 ? 3 : 5;
    for (let i = 0; i <= nf; i++) {
      const x = SX0 + 0.06 + (LEN - 0.12) * i / nf;
      for (const z of [SZ0, SZ1]) K.mesh(K.box(0.06, SEH, 0.08, 0), m.dark, { bone: shed, pos: [x, SEH / 2, z + Math.sign(z - SZC) * 0.04], label: 'frames' });
      K.mesh(new THREE.TorusGeometry(SR + 0.035, 0.03, 3, ns, 2 * SA).rotateZ(PI / 2 - SA).rotateY(PI / 2), m.dark, { bone: sroof, pos: [x - SXC, SCY - SEH, 0], label: 'ribs' });
    }
    // the roof: plate over the arc in two lengths (the west one burnt off at 4), the glazed crown, a ridge vent
    const XB = SXC;
    const arc = (f0, f1, mat, ext, x0, x1, segs, o = {}) => {
      const g = new THREE.CylinderGeometry(SR + ext, SR + ext, x1 - x0, segs || ns, 1, true, -PI / 2 - SA + f0 * 2 * SA, (f1 - f0) * 2 * SA);
      g.rotateZ(-PI / 2); g.translate((x0 + x1) / 2 - SXC, SCY - SEH, 0);
      K.mesh(g, mat, { bone: sroof, side: 'double', label: 'roof', ...o });
    };
    const arcs = (f0, f1, mat, ext, segs) => { if (L2) return arc(f0, f1, mat, ext, SX0 - 0.04, SX1 + 0.04, segs); arc(f0, f1, mat, ext, XB, SX1 + 0.04, segs); arc(f0, f1, mat, ext, SX0 - 0.04, XB, segs, { unless: 'dmg4' }); };
    arcs(0, 0.43, mRoof, 0); arcs(0.57, 1, mRoof, 0);
    arcs(0.43, 0.57, L2 ? m.glassMatt : mCrown, 0, 3);
    if (!L2) { arcs(0.1, 0.16, m.roofTC, 0.006, 3); arcs(0.84, 0.9, m.roofTC, 0.006, 3); }
    if (!L2) K.mesh(K.cyl(0.03, 0.03, LEN + 0.06, 6).rotateZ(PI / 2), m.dark, { bone: sroof, pos: [0, SRISE + 0.03, 0], label: 'ridge' });
    // the burnt-out west half (4): black inside, charred plates hanging off the ribs
    if (!L2) { K.mesh(new THREE.PlaneGeometry(LEN / 2 - 0.05, W - 0.1).rotateX(-PI / 2), m.soot, { bone: sroof, pos: [-LEN / 4, -0.4, 0], variant: 'dmg4', label: 'gutted' });
      arc(0.05, 0.2, mRoof, 0.004, SX0 + 0.2, SX0 + 0.6, 3, { variant: 'dmg4' }); }
    C.roofHole(K, sroof, [0.5, SRISE * 0.96, 0.15], 0.24, 'dmg3', lod, 1.0, 'dmg4');
    // the name board on the front flank, over the band
    K.mesh(K.box(0.8, 0.13, 0.03, 0), m.paint, { bone: shed, pos: [SXC, SEH + 0.02, SZ1 + 0.03], label: 'name board' });
    if (!L2) K.mesh(K.box(0.66, 0.05, 0.035, 0), m.cream, { bone: shed, pos: [SXC, SEH + 0.02, SZ1 + 0.035], label: 'name board' });
  }

  // ---- the signal mast at the apron's corner: a slim iron lattice, red lamps at its head, a windsock in the owner's
  // colour that swings with the wind; landing lamps along the apron in front of the doors (lit at night)
  {
    const P = (sx, sz, y) => [MX + sx * (0.11 - 0.06 * y / MH), y, MZ + sz * (0.11 - 0.06 * y / MH)];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.bar(P(sx, sz, 0), P(sx, sz, MH), L2 ? 0.04 : 0.025, m.dark, { bone: mast, label: 'mast' });
    if (!L2) for (let j = 1; j <= 4; j++) { const y = MH * j / 4; for (const [a, c] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) b.bar(P(a[0], a[1], y), P(c[0], c[1], y - MH / 4), 0.01, m.dark, { bone: mast, label: 'mast' }); }
    K.mesh(K.cyl(0.08, 0.08, 0.03, L2 ? 6 : 10), m.paint, { bone: mast, pos: [MX, MH, MZ], label: 'mast head' });
    K.mesh(K.ball(0.035, L2 ? 4 : 8, L2 ? 3 : 6), mRed, { bone: mast, pos: [MX, MH + 0.06, MZ], label: 'mast lamp' });
    if (!L2) K.mesh(K.ball(0.025, 6, 4), mRed, { bone: mast, pos: [MX, MH * 0.55, MZ + 0.09], label: 'mast lamp' });
    K.mesh(K.cyl(0.035, 0.012, 0.24, L2 ? 4 : 8).rotateZ(PI / 2).translate(0.13, 0, 0), m.paint, { bone: 'sock', label: 'windsock' });
    if (!L2) K.mesh(K.cyl(0.004, 0.004, 0.1, 4), m.dark, { bone: mast, pos: [MX, MH - 0.05, MZ], label: 'sock pole' });
    for (const z of [SZ0 + 0.15, SZC, SZ1 - 0.15]) {
      K.mesh(K.box(0.07, 0.04, 0.07, 0), m.dark, { bone: kit, pos: [SX1 + 0.42, 0.02, z], label: 'landing lamps' });
      K.mesh(K.ball(0.026, L2 ? 4 : 6, L2 ? 3 : 4), mLand, { bone: kit, pos: [SX1 + 0.42, 0.055, z], label: 'landing lamps' });
    }
  }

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

  // ---- a lamp, clutter in the yard
  C.lampG(K, kit, { pos: [-1.3, 0, 1.35], name: 'lamp' });
  if (!L2) { C.barrel(K, kit, { pos: [0.1, 0, -0.35], name: 'barrelA' }); C.crate(K, kit, { pos: [-0.15, 0, -0.32], name: 'crateA' }); }
  // the gas main from the holder along the yard and up into the shed's back wall
  if (!L2) { b.bar([GX + 0.45, 0.08, GZ + 0.35], [GX + 0.62, 0.08, SZ0 - 0.06], 0.035, m.dark, { bone: kit, label: 'gas main' }); b.bar([GX + 0.62, 0.08, SZ0 - 0.06], [GX + 0.62, 0.62, SZ0 - 0.06], 0.035, m.dark, { bone: kit, label: 'gas main' });
    K.mesh(C.cbox(K, 0.1, 0.1, 0.06, 0), m.brass, { bone: kit, pos: [GX + 0.62, 0.4, SZ0 - 0.07], label: 'gas main' }); }

  // ---- construction
  C.site(K, site, { what: 'trench', w: RW - 0.1, d: RD - 0.1, pos: [RX, 0, RZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.2, 0, 0.5], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: RW + 0.1, h: RE, pos: [RX, 0, RZ + RD / 2 + 0.1], lift: 0.4, name: 'scafF' });
  C.scaffoldScreen(K, scaf, { w: SX1 - SX0 + 0.1, h: SEH + SRISE, pos: [SXC, 0, SZ1 + 0.14], lift: 0.4, name: 'scafS' });

  // ---- lights and emitters
  K.light({ bone: retort, pos: [RX, 0.3, RZ + RD / 2 + 0.2], color: 0xff8a40, size: 0.9, day: 0.2, night: 1.0, flicker: 0.4, built: [1, 1] });
  K.light({ bone: shed, pos: [SX0 + 0.5, SEH + 0.2, SZC], color: 0xe8f0ff, size: 1.4, day: 0.35, night: 0.7, when: 'work', built: [1, 1], label: 'arc lamps' });
  K.light({ bone: shed, pos: [SX1 + 0.3, 0.3, SZC], color: 0xffe0a0, size: 1.0, day: 0.1, night: 0.6, when: 'work', built: [1, 1], label: 'door light' });
  for (const [x, sz] of [[SX0 + 0.5, 1.4], [SX1 + 0.3, 1.0]]) K.light({ bone: shed, pos: [x, x > SX1 ? 0.3 : SEH + 0.2, SZC], color: x > SX1 ? 0xffe0a0 : 0xe8f0ff, size: sz, day: x > SX1 ? 0.1 : 0.35, night: x > SX1 ? 0.6 : 0.7, when: 'research', built: [1, 1], label: 'arc lamps' });
  for (const z of [SZ0 + 0.15, SZC, SZ1 - 0.15]) K.light({ bone: kit, pos: [SX1 + 0.42, 0.1, z], color: 0xffd890, size: 0.35, day: 0, night: 0.8, built: [1, 1], label: 'landing lamps' });
  K.light({ bone: mast, pos: [MX, MH + 0.06, MZ], color: 0xff3020, size: 0.4, day: 0, night: 0.8, built: [1, 1], label: 'mast lamp' });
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
  // the great doors: shut at idle and while it is built, swung open (55 deg) while it works, so the lit shed and the hull
  // on its cradle show; the windsock swings with the wind
  const open = busy ? 0.96 : 0;
  if (B.doorN) B.doorN.rotation.y = -0.96 * open;
  if (B.doorS) B.doorS.rotation.y = 0.96 * open;
  if (B.sock && !build) { B.sock.rotation.y += 0.25 * Math.sin(phase * TAU) + 0.08 * Math.sin(phase * TAU * 3 + 1); B.sock.rotation.z = -0.15 + 0.05 * Math.sin(phase * TAU * 2); }
}
