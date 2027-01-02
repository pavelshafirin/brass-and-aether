// The Cannon Tower (Brass Concord, view3d/roster/concord.md "Cannon Tower"): the Gatling Tower converted. A square
// casing of dark dressed stone with cut corners (1.50 across, top 1.05) built round the old brick drum to carry the
// cannon's weight and recoil, belted in riveted iron with a stripe in the owner's colour, gun loops in its faces, the
// old door kept; on the flagged deck the iron cupola (0.75 across, to 1.45) turning on its brass race, a band of the
// owner's colour all over its painted plates (what the game camera sees), an iron crown round the hatch, the long rifled gun out of its
// mantlet with the two recoil cylinders over the barrel and a slotted brake. What makes it a working gun: the shell
// hoist up the south-east corner (a cage on two rails, the winch at the top) that brings each round up from the
// magazine in the drum, and the ready store, a pyramid of shot in the yard; the gun recoils into its cylinders and the
// cupola rocks on each shot. The crew are inside (a lit vision slit, a roof hatch).
// Aim: `turret` (the cupola) on the aim channel, `gun` on pitch (ground only, a little). Clips: idle, attack (1.8 s;
// phase 0 the shot: the barrel back 0.15, the cupola rocks, the flash; it runs out over 0.2-0.6; the cage goes down
// and comes back with a shell over 0.25-0.75), build (by progress). Damage: the casing cracked at 1 and chipped at 2,
// the hoist broken off at 3, the cupola's roof holed at 4; near ruin (4) the east face breached and the front-left
// corner of the parapet blown off.
// n-wing (dressed): the casing's foot is a battered talus of big rusticated blocks; above the belt its faces are armoured
// in riveted iron plates between corner angles; the loops are real embrasures (a splayed recess under a dressed
// lintel, iron shutters swung open); the cupola is an armoured gunhouse, eight-sided plates sloping in to a flat roof
// with a commander's hood, the gun's mantlet held between trunnion cheeks; a low wall of sandbags by the shot store.
import * as C from '../parts/concord.js';
import * as RS from '../parts/concord_refit.js';   // (n-wing: the refit's sheeting)
import { REFIT, REFIT_UP } from './tower.js';

const STAGES = { list: [] };
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
// (TOP and the door are tall for the men as the game draws them: a Rifleman, about 0.95, stands under the deck)
const A = 0.75, CUT = 0.2, PL = 0.12, TOP = 1.05, CR = 0.375, GL = 0.56, TRAVEL = 0.15, RISE = 0.07, LIP = 0.04;
export const meta = {
  id: 'cannontower', name: 'Cannon Tower', kind: 'building', faction: 'concord', class: 'building-small', size: 2, radius: 0.85, height: 1.47,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    attack: { dur: 1.8, loop: true, fps: 24, hit: 0 },
    build: { dur: 1, loop: false, frames: 41 },
    // n-wing: the Gatling Tower's conversion, from its meta.refitSwap on (actors.js drawKind; phase = its progress)
    refit: { dur: 1, loop: false, frames: 41 },
  },
  refitSwap: 0.35,
  aim: ['turret'],
  // (the lay swept clean of the parapet and the hoist all round: see build's RISE)
  pitchLim: [-0.14, 0.35],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch'],
  variants: C.DMG.slice(),
};

// the casing's outline (a square with cut corners) grown by d
const outline = (THREE, a, c) => new THREE.Shape([[-a + c, -a], [a - c, -a], [a, -a + c], [a, a - c], [a - c, a], [-a + c, a], [-a, a - c], [-a, -a + c]].map((p) => new THREE.Vector2(p[0], p[1])));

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
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2, M = K.M;
  const S = C.stager(K);
  const plinth = S.sink('plinth', 0, 0.1, { dy: PL + 0.01 });
  const casing = S.grow('casing', 0.1, 0.65, { pos: [0, PL, 0] });
  const deck = S.pop('deck', 0.62, 0.7);
  const cup = S.hoist('cupset', 0.7, 0.9, { h: 0.6 });
  const hoist = S.pop('hoist', 0.88, 1);
  const yard = S.pop('yard', 0.9, 1);
  const scaf = S.strike('scaffold', 0.05, 0.88);
  // the conversion's sheeting (tower.js REFIT), struck once the cupola is on
  RS.refitSheet(K, 'root', REFIT);
  // (the cupola turns on a low iron drum, RISE above the deck: on the deck itself its gun's trunnions were barely over the
  // coping, and the barrel ran 5 cm into the parapet and the hoist's winch at a level lay, 30 cm into the casing at a
  // depression onto a mark at the foot; meta.pitchLim)
  K.bone('turret', { parent: cup, pos: [0, TOP + RISE, 0] });
  K.bone('rock', { parent: 'turret' });
  K.bone('gun', { parent: 'rock', pos: [0, 0.15, CR - 0.14] });
  K.bone('cage', { parent: hoist, pos: [A - CUT / 2 + 0.04, 0, A - CUT / 2 + 0.04] });
  const ext = (sh, h) => boxUV(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2), C.SPEC.uv.stone);
  const ring = (a, c, t) => { const s = outline(THREE, a, c), h = new THREE.Path(outline(THREE, a - t, c * (a - t) / a).getPoints().reverse()); s.holes.push(h); return s; };

  // the casing's eight faces: [centre x, centre z, heading of the outward normal, length]
  const FACES = [];
  { const P8 = [[-A + CUT, -A], [A - CUT, -A], [A, -A + CUT], [A, A - CUT], [A - CUT, A], [-A + CUT, A], [-A, A - CUT], [-A, -A + CUT]];
    for (let i = 0; i < 8; i++) { const a = P8[i], b = P8[(i + 1) % 8], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); FACES.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(dz, -dx) - PI / 2, n: [dz / l, -dx / l], t: [dx / l, dz / l], l, long: l > 0.5 }); } }
  // (the outline above runs clockwise seen from above in x, z: the normal is (dz, -dx)/l, pointing out)
  // ---- the plinth, the casing with its belt and stripe, gun loops, the low parapet, the door; cracks and chips
  K.mesh(ext(outline(THREE, A + 0.04, CUT + 0.02), PL), m.fieldstone, { bone: plinth, label: 'plinth' });
  K.mesh(ext(outline(THREE, A, CUT), TOP - PL), m.stoneDark, { bone: casing, label: 'casing' });
  K.mesh(ext(ring(A + 0.012, CUT + 0.005, 0.02), 0.06), m.iron, { bone: casing, pos: [0, 0.5 - PL, 0], label: 'belt' });
  K.mesh(ext(ring(A + 0.01, CUT + 0.004, 0.02), 0.09), m.paint, { bone: casing, pos: [0, 0.56 - PL, 0], label: 'belt' });
  if (L0) for (let i = 0; i < 4; i++) for (let j = -3; j <= 3; j++) { const a = i * PI / 2, x = j * 0.1; K.mesh(K.ball(0.008, 4, 3), m.dark, { bone: casing, pos: [Math.cos(a) * x + Math.sin(a) * (A + 0.014), 0.53 - PL, -Math.sin(a) * x + Math.cos(a) * (A + 0.014)], label: 'belt' }); }
  K.mesh(ext(ring(A + 0.01, CUT, 0.08), 0.08), m.stoneDark, { bone: casing, pos: [0, TOP - PL - LIP, 0], label: 'parapet' });
  // the coping painted in the owner's colour: a square ring round the top, the tower's outline from the game camera
  K.mesh(ext(ring(A + 0.02, CUT + 0.005, 0.11), 0.025), m.paint, { bone: casing, pos: [0, TOP - PL - LIP + 0.08, 0], label: 'parapet' });
  const slit = M.lamp(K.PAL.lamp, 0.05, 0.6, { color: 0x15110c });
  K.mesh(boxUV(K.box(0.58, 1.0, 0.04, 0), C.SPEC.uv.stone), m.fieldstone, { bone: casing, pos: [0, 0.5 - PL, A + 0.01], label: 'door' });
  C.door(K, casing, { type: 'ledged', w: 0.45, h: 0.9, pos: [0, -PL + 0.02, A + 0.032], step: false, name: 'doorF' });
  // n-wing: the talus: a course of big rusticated blocks battered against the casing's foot (not across the door)
  // (LOD 1 in half as many blocks; LOD 2 without it or the armour: past seeing, and over the small budget)
  if (!L2) {
    const R = K.rng(41), tone = [0x8f897a, 0x7f7a6e, 0x9a9384];
    for (const f of FACES) {
      const n = Math.max(1, Math.round(f.l / (L0 ? 0.2 : 0.4))), w = f.l / n;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n - 0.5, x = f.x + f.t[0] * u * f.l, z = f.z + f.t[1] * u * f.l;
        if (f.n[1] > 0.9 && Math.abs(x) < 0.3) continue;
        const h = 0.2 + R() * 0.06, d = 0.1;
        K.mesh(boxUV(K.box(w - 0.012, h, d, L0 ? 0.018 : 0), C.SPEC.uv.stone), m.fieldstone, { bone: casing, pos: [x + f.n[0] * (d / 2 - 0.012), h / 2 - 0.01, z + f.n[1] * (d / 2 - 0.012)], rot: [0, Math.atan2(f.t[0], f.t[1]) - PI / 2, 0], color: tone[(k + (f.long ? 0 : 1)) % 3], label: 'talus' });
      }
      // a sloping cap course of dressed stone over the blocks, battered back to the wall
      K.mesh(boxUV(K.box(f.l + 0.02, 0.035, 0.09, 0), C.SPEC.uv.stone), m.stoneDark, { bone: casing, pos: [f.x + f.n[0] * 0.03, 0.255, f.z + f.n[1] * 0.03], rot: [0, Math.atan2(f.t[0], f.t[1]) - PI / 2, 0], label: 'talus' });
    }
  }
  // n-wing: the armour: riveted iron plates over the casing above the belt, two or three to a long face, one on each
  // cut corner, an iron angle up each corner between them
  if (!L2) {
    const y0 = 0.68 - PL, y1 = TOP - PL - 0.01, h = y1 - y0;
    for (const f of FACES) {
      const n = f.long ? 3 : 1, w = f.l / n, rot = [0, Math.atan2(f.t[0], f.t[1]) - PI / 2, 0];
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n - 0.5, x = f.x + f.t[0] * u * f.l + f.n[0] * 0.012, z = f.z + f.t[1] * u * f.l + f.n[1] * 0.012;
        K.mesh(K.box(w - 0.016, h, 0.018, L0 ? 0.004 : 0), m.plateGrey, { bone: casing, pos: [x, y0 + h / 2, z], rot, label: 'armour' });
        if (L0) for (const yy of [y0 + 0.03, y1 - 0.03]) for (let j = 0; j < 5; j++) { const v = (j / 4 - 0.5) * (w - 0.06); K.mesh(K.ball(0.006, 4, 3), m.dark, { bone: casing, pos: [x + f.t[0] * v + f.n[0] * 0.01, yy, z + f.t[1] * v + f.n[1] * 0.01], label: 'armour' }); }
      }
    }
    for (let i = 0; i < 8; i++) { const f = FACES[i], g = FACES[(i + 1) % 8], cx = f.x + f.t[0] * f.l / 2, cz = f.z + f.t[1] * f.l / 2; K.mesh(K.box(0.035, h + 0.02, 0.035, 0), m.iron, { bone: casing, pos: [cx + (f.n[0] + g.n[0]) * 0.012, y0 + h / 2, cz + (f.n[1] + g.n[1]) * 0.012], rot: [0, Math.atan2(f.n[0] + g.n[0], f.n[1] + g.n[1]), 0], label: 'armour' }); }
  }
  // n-wing: the embrasures on the three blind faces: a splayed recess under a dressed lintel, the iron shutters open
  for (const a of [PI / 2, -PI / 2, PI]) {
    const sx = Math.sin(a), sz = Math.cos(a), at = (u, y, d) => [sx * (A + d) + Math.cos(a) * u, y, sz * (A + d) - Math.sin(a) * u];
    if (L2) { K.mesh(K.box(0.07, 0.15, 0.02, 0), M.lamp(K.PAL.lamp, 0.05, 0.6, { color: 0x0c0a08 }), { bone: casing, pos: at(0, 0.33, 0.012), rot: [0, a, 0], label: 'embrasure' }); continue; }
    K.mesh(K.box(0.2, 0.2, 0.03, 0), m.stoneDark, { bone: casing, pos: at(0, 0.33, 0.004), rot: [0, a, 0], color: 0x4a463e, label: 'embrasure' });
    K.mesh(K.box(0.07, 0.15, 0.02, 0), M.lamp(K.PAL.lamp, 0.05, 0.6, { color: 0x0c0a08 }), { bone: casing, pos: at(0, 0.33, 0.012), rot: [0, a, 0], label: 'embrasure' });
    K.mesh(boxUV(K.box(0.3, 0.06, 0.06, L0 ? 0.01 : 0), C.SPEC.uv.stone), m.fieldstone, { bone: casing, pos: at(0, 0.46, 0.02), rot: [0, a, 0], label: 'embrasure' });
    if (L0) for (const s of [-1, 1]) K.mesh(K.box(0.08, 0.16, 0.012, 0), m.plateGrey, { bone: casing, pos: at(s * 0.16, 0.33, 0.04), rot: [0, a + s * 0.9, 0], label: 'shutter' });
  }
  // cracks (from 1) and chips with rubble at the foot (from 2)
  if (!L2) {
    K.mesh(K.box(0.008, 0.3, 0.004, 0), m.soot, { bone: casing, pos: [-0.4, 0.45, A + 0.003], rot: [0, 0, 0.35], variant: 'dmg1', label: 'cracks' });
    K.mesh(K.box(0.008, 0.26, 0.004, 0), m.soot, { bone: casing, pos: [A + 0.003, 0.3, -0.3], rot: [0, PI / 2, -0.5], variant: 'dmg1', label: 'cracks' });
    K.mesh(K.box(0.14, 0.1, 0.05, 0), m.soot, { bone: casing, pos: [0.45, TOP - PL + 0.02, A - 0.01], variant: 'dmg2', label: 'chips' });
    K.mesh(K.box(0.05, 0.12, 0.14, 0), m.soot, { bone: casing, pos: [-A + 0.01, TOP - PL - 0.05, 0.2], variant: 'dmg2', label: 'chips' });
  }
  C.rubble(K, yard, { pos: [0.42, 0, 0.62], r: 0.1, variant: 'dmg2', name: 'chipsR' });
  // near ruin: the east face breached through the casing to the drum, the front-left corner of the parapet blown off
  // (its coping with it: a black notch in the coloured ring), the stone of both fallen in the yard
  C.breach(K, casing, { w: 0.55, h: TOP - PL + 0.1, y0: 0.08, pos: [A + 0.012, 0, -0.12], rot: [0, PI / 2, 0], seed: 6, rubble: false, name: 'breach' });
  K.mesh(K.box(0.36, 0.22, 0.36, 0), m.soot, { bone: casing, pos: [-A + 0.12, TOP - PL + 0.0, A - 0.12], rot: [0, PI / 4, 0], variant: 'dmg4', label: 'corner blown' });
  C.rubbleHeap(K, yard, { pos: [-0.62, 0, 0.66], r: 0.18, h: 0.12, seed: 2, name: 'cornerHeap' });
  C.rubbleHeap(K, yard, { pos: [0.8, 0, -0.1], r: 0.16, h: 0.1, seed: 3, name: 'breachHeap' });
  // the flagged deck and the cupola's brass race
  K.mesh(new THREE.ShapeGeometry(outline(THREE, A - 0.08, CUT * 0.9)).rotateX(-PI / 2), m.setts, { bone: deck, pos: [0, TOP + 0.002, 0], label: 'deck' });
  K.mesh(K.cyl(CR + 0.01, CR + 0.04, RISE, L2 ? 6 : K.seg(32, 16), L2), m.iron, { bone: cup, pos: [0, TOP + RISE / 2, 0], label: 'drum' });
  K.mesh(new THREE.TorusGeometry(CR + 0.02, 0.014, L2 ? 3 : 4, L2 ? 8 : K.seg(32, 16)).rotateX(PI / 2), m.brass, { bone: deck, pos: [0, TOP + 0.01, 0], label: 'race' });

  // ---- the cupola: iron dome with rivet rows, the owner's band round its skirt and roundel on its roof, the slit, hatch
  const cs = L2 ? 10 : K.seg(24, 14), ky = 0.4 / CR;
  K.mesh(K.cyl(CR, CR + 0.01, 0.1, cs, true), m.paint, { bone: 'rock', pos: [0, 0.05, 0], label: 'cupola' });
  // n-wing: the gunhouse: eight armour plates sloping in from the painted skirt to a flat iron roof (the plates' edges
  // ribbed with angle iron), a commander's hood on the roof with its vision slit, the hatch; the owner's colour on the
  // skirt and a broad band round the plates' foot
  { const g = new THREE.CylinderGeometry(CR * 0.72, CR, 0.26, 8, 1, false).rotateY(PI / 8).translate(0, 0.13, 0).toNonIndexed(); g.computeVertexNormals(); K.mesh(g, m.plateGrey, { bone: 'rock', pos: [0, 0.1, 0], label: 'cupola' }); }   // (flat plates: faceted normals)
  K.mesh(new THREE.CylinderGeometry(CR * 0.93, CR * 1.005, 0.07, 8, 1, true).rotateY(PI / 8), m.platePaint, { bone: 'rock', pos: [0, 0.135, 0], label: 'cupola band' });
  K.mesh(new THREE.CylinderGeometry(CR * 0.74, CR * 0.74, 0.02, 8).rotateY(PI / 8), m.iron, { bone: 'rock', pos: [0, 0.37, 0], label: 'cupola top' });
  void ky;
  if (!L2) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, r0 = CR * 1.0, r1 = CR * 0.72; K.mesh(K.box(0.022, 0.27, 0.022, 0), m.iron, { bone: 'rock', pos: [Math.sin(a) * (r0 + r1) / 2, 0.23, Math.cos(a) * (r0 + r1) / 2], q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(r0 - r1, 0.26), a, 0, 'YXZ')), label: 'cupola ribs' }); }
  if (L0) for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; K.mesh(K.ball(0.007, 4, 3), m.dark, { bone: 'rock', pos: [Math.sin(a) * (CR * 0.99), 0.12, Math.cos(a) * (CR * 0.99)], label: 'cupola' }); }
  // the commander's hood: a low drum with a slit, toward the back left
  K.mesh(K.cyl(0.075, 0.085, 0.07, L2 ? 6 : K.seg(12, 8)), m.plateGrey, { bone: 'rock', pos: [-0.1, 0.415, -0.1], label: 'hood' });
  K.mesh(K.box(0.09, 0.016, 0.02, 0), slit, { bone: 'rock', pos: [-0.1, 0.42, -0.02], rot: [0, 0, 0], label: 'slit' });
  if (!L2) K.mesh(K.cyl(0.065, 0.065, 0.018, K.seg(12, 6)), m.dark, { bone: 'rock', pos: [0.1, 0.39, -0.12], label: 'hatch' });
  // the trunnion cheeks either side of the mantlet: the gun's mount, bolted through the front plates
  for (const s2 of [-1, 1]) K.mesh(K.box(0.04, 0.18, 0.16, L0 ? 0.008 : 0), m.iron, { bone: 'rock', pos: [s2 * 0.13, 0.17, CR - 0.12], label: 'cheeks' });
  C.roofHole(K, 'rock', [0.1, 0.38, -0.12], 0.09, 'dmg4', lod, 0.6);
  // the gun: its mantlet, the long rifled barrel with twin recoil cylinders and a slotted brake; the flash
  K.mesh(K.box(0.22, 0.17, 0.12, L0 ? 0.012 : 0), m.iron, { bone: 'gun', pos: [0, 0, 0.05], label: 'mantlet' });
  if (!L2) K.mesh(K.cyl(0.055, 0.065, 0.06, K.seg(12, 8)).rotateX(PI / 2), m.iron, { bone: 'gun', pos: [0, 0, 0.13], label: 'mantlet' });
  C.cannon(K, 'gun', { name: 'cannon', length: GL, bore: 0.035, recoil: 'twin', brake: 'slotted', travel: TRAVEL });
  K.bone('flash', { parent: 'cannon.barrel', pos: [0, 0, GL + 0.1] });
  // the flash: a core and crossed blades thrown forward of the brake, readable from the game camera
  { const glow = M.glow(0xffe0a0, 2, { night: 2 });
    K.mesh(K.ball(0.07, 6, 4), glow, { bone: 'flash', label: 'flash' });
    for (const r of [0, PI / 2]) K.mesh(new THREE.PlaneGeometry(0.2, 0.34).rotateX(-PI / 2).translate(0, 0, 0.14).rotateZ(r), glow, { bone: 'flash', side: 'double', label: 'flash' }); }

  // ---- the shell hoist up the south-east corner: two rails, the winch at the top, the cage (broken off at 3)
  {
    const cx = A - CUT / 2 + 0.03, n = [Math.SQRT1_2, 0, Math.SQRT1_2], t = [Math.SQRT1_2, 0, -Math.SQRT1_2], H = TOP + 0.03;   // (the winch just over the deck, under the gun's lay: it stood in the barrel's way at the south-east)
    for (const s of [-1, 1]) K.mesh(K.box(0.02, H, 0.02, 0), m.dark, { bone: hoist, pos: [cx + t[0] * s * 0.08, H / 2, cx + t[2] * s * 0.08], unless: 'dmg3', label: 'hoist' });
    for (const s of [-1, 1]) K.mesh(K.box(0.02, 0.3, 0.02, 0), m.dark, { bone: hoist, pos: [cx + t[0] * s * 0.08, 0.15, cx + t[2] * s * 0.08], variant: 'dmg3', label: 'hoist' });
    K.mesh(K.cyl(0.035, 0.035, 0.18, L2 ? 6 : K.seg(10, 6)), m.iron, { bone: hoist, pos: [cx - 0.06, H + 0.02, cx - 0.06], rot: [0, -PI / 4, PI / 2], unless: 'dmg3', label: 'winch' });
    if (!L2) K.mesh(new THREE.TorusGeometry(0.05, 0.006, 3, 10), m.red, { bone: hoist, pos: [cx - 0.12, H + 0.02, cx - 0.0], rot: [0, PI / 4, 0], unless: 'dmg3', label: 'winch' });
    // the cage rides at the top (y = H - 0.15) when at rest; pose lowers it
    const cage = { bone: 'cage', label: 'cage', unless: 'dmg3' };
    K.mesh(K.box(0.14, 0.14, 0.12, 0), m.plateGrey, { ...cage, pos: [0, H - 0.15, 0], rot: [0, PI / 4, 0] });
    if (!L2) K.mesh(K.cyl(0.03, 0.03, 0.12, 6), m.brass, { ...cage, pos: [0, H - 0.12, 0] });
    K.mesh(K.box(0.14, 0.12, 0.14, 0), m.plateGrey, { bone: yard, pos: [cx - 0.02, 0.06, cx + 0.04], rot: [0.3, 0.6, 1.2], variant: 'dmg3', label: 'cage' });
    void n;
  }
  // ---- the yard: the shot pyramid (the ready store) at the south-west corner; the lantern by the door
  {
    const R = 0.035, base = 3, o = [-A + 0.04, 0, A - 0.04];
    if (L2) K.mesh(K.cone(0.11, 0.12, 4).rotateY(PI / 4), m.iron, { bone: yard, pos: [o[0], 0.06, o[2]], label: 'shot' });
    else for (let l = 0; l < base; l++) for (let i = 0; i < base - l; i++) for (let j = 0; j < base - l; j++) {
      const off = (base - l - 1) * R; K.mesh(K.ball(R, L0 ? 8 : 5, L0 ? 6 : 4), m.iron, { bone: yard, pos: [o[0] - off + i * 2 * R, R + l * R * 1.45, o[2] - off + j * 2 * R], label: 'shot' });
    }
  }
  if (!L2) { C.sandbags(K, yard, { pos: [-A + 0.2, PL, A + 0.13], length: 0.34, rows: L0 ? 2 : 1, seed: 7, name: 'bagsF' }); C.sandbags(K, yard, { pos: [-A - 0.12, PL, A - 0.25], rot: [0, PI / 2, 0], length: 0.38, rows: L0 ? 2 : 1, seed: 8, name: 'bagsW' }); }
  if (!L2) C.lampB(K, casing, { size: 0.07, pos: [0.34, 0.9 - PL, A + 0.04], name: 'doorLamp' });
  for (let i = 0; i < (L2 ? 4 : 8); i++) { const a = (i + 0.5) / (L2 ? 4 : 8) * TAU; K.mesh(K.cyl(0.012, 0.012, TOP + 0.1, 4), m.wood, { bone: scaf, pos: [Math.sin(a) * 0.95, (TOP + 0.1) / 2, Math.cos(a) * 0.95].map((v, k) => k === 1 ? v : v * 0.86), label: 'scaffold' }); }

  // ---- lights and emitters
  K.light({ bone: casing, pos: [0.34, 0.9 - PL, A + 0.12], color: K.PAL.lamp, size: 0.4, day: 0.05, night: 0.9, built: [1, 1] });
  K.light({ bone: 'rock', pos: [0.14, 0.26, CR + 0.05], color: K.PAL.lamp, size: 0.25, day: 0, night: 0.4, built: [1, 1] });
  K.light({ bone: 'flash', pos: [0, 0, 0.1], color: 0xffb060, size: 1.2, day: 0.9, night: 0.9, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.04], dir: [0, 0, 1], when: 'shot', size: [0.2, 0.6], color: 0xfff0c0 });
  K.emit('smoke', { bone: 'flash', pos: [0, 0, 0.05], when: 'shot', rate: 30, life: 1.5, size: [0.06, 0.35], speed: 0.3, rise: 0.05, color: 0xd8d2c8, label: 'smoke ring' });
  K.emit('hurtsmoke', { bone: 'rock', pos: [0.12, 0.36, -0.12], rate: 1.2, life: 3, size: [0.08, 0.4], damage: [0.8, 1] });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, size: 2, ground: 'flags', edge: 'kerb', gate: 0, edgeBone: yard, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 2, fires: [[0, TOP + 0.3, 0], [0.4, TOP + 0.05, -0.4]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.waveFlags(P, ['plotFlag'], clip === 'build' ? 0 : phase, 2);
  C.stagePose(P, clip === 'refit' ? 'idle' : clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, firing = clip === 'attack';
  // n-wing: the conversion under the sheeting (from where the Gatling Tower hands over): the casing is done inside;
  // the cupola and gun are swung in on the derrick and lowered onto the race (0.5-0.72), then the sheets come down on
  // the finished tower (0.8-0.9) and the scaffold is struck (0.9-1)
  if (clip === 'refit') {
    RS.refitSheetPose(P, 'rf', phase, REFIT_UP, [0.8, 0.9, 0.9, 1], [0.29, 0.49]);
    if (B.cupset) { if (phase < 0.5) B.cupset.scale.setScalar(1e-4); else B.cupset.position.y += (1 - ease((phase - 0.5) / 0.22)) * 0.9; }
    if (B.hoist && phase < 0.78) B.hoist.scale.setScalar(1e-4);
    return;
  } else RS.refitSheetHide(P, 'rf');
  // the shot: the barrel back at once, held a moment, run out over 0.2-0.6; the cupola rocks back with it
  const k = !firing ? 0 : phase < 0.03 ? phase / 0.03 : phase < 0.2 ? 1 : 1 - ease((phase - 0.2) / 0.4);
  if (B['cannon.barrel']) B['cannon.barrel'].position.z -= TRAVEL * k;
  if (B.rock) B.rock.rotation.x = firing ? -0.05 * Math.exp(-phase * 12) * Math.cos(phase * 40) : 0;
  if (B.flash) { if (!firing || phase > 0.08) B.flash.scale.setScalar(1e-4); else B.flash.scale.setScalar(1 - phase / 0.1); }
  // the cage down to the magazine and back up with the next round
  if (B.cage) { const d = firing ? (phase < 0.5 ? ease((phase - 0.25) / 0.25) : 1 - ease((phase - 0.5) / 0.25)) : 0; B.cage.position.y -= d * (TOP - 0.1); }
}
