// The Heavy Foundry (Brass Concord, view3d/roster/concord.md "Heavy Foundry"): the Steam Foundry refitted (45 s, with
// an Engineering Works) to build Ironclads and Siege Mortars as well, 20 % faster. The Steam Foundry's own model
// (models/foundry.js, built with `heavy`, which leaves out its east assembly bay) with an armoured bay in the bay's
// place: walls of riveted gunmetal plate between iron stanchions, a flat leaded roof with a raised glazed clerestory,
// sliding doors (0.9 x 1.4) of two leaves striped in the owner's colour and black, the only stripes on the building (the
// plates either side are plain riveted iron), a name board over them. Over the bay
// a gantry crane: four lattice legs of dark iron at its corners to 2.55, runway girders along it, the travelling
// bridge (its faces in the owner's colour) with its crab and a hull plate on the hook. A fourth stack of riveted
// iron, guyed, banded in the owner's colour. Told from the Steam Foundry at once by the gantry's lattice over the bay.
// Clips: the Foundry's (idle, work); while it works the bridge runs the length of the bay, the plate rising and
// falling, sparks at the doors. Damage: the Foundry's, and the clerestory's glass from 1, the bridge askew at 2, a hole
// in the bay roof at 3, a gantry leg down at 4 and the bay's roof burnt off to its trusses.
// n-wing (the bay dressed): its plate walls are hung in courses of riveted plates, each a little proud of the one
// beside it; the roof is corrugated iron in two low slopes up to the clerestory, whose own low gable is iron with a
// ridge cap and fascias in the owner's colour (no longer a painted lid); two cowled ventilators and the Foundry's steam
// main run across it.
import * as C from '../parts/concord.js';
import * as RS from '../parts/concord_refit.js';   // (n-wing: the refit's sheeting)
import * as F from './foundry.js';

// (refitSwap, n-wing: drawn from a quarter of the refit on, when the Steam Foundry's sheeting is up: actors.js drawKind)
export const meta = { ...F.meta, id: 'heavyfoundry', name: 'Heavy Foundry', height: 4.2, refitSwap: 0.25 };
const PI = Math.PI, TAU = PI * 2;
const S = 0.955, BX0 = 0.35 * S, BX1 = 1.8 * S, BZ0 = -1.25 * S, BZ1 = 0.92 * S;
const BXc = (BX0 + BX1) / 2, BW = BX1 - BX0, BD = BZ1 - BZ0, BZc = (BZ0 + BZ1) / 2;
const DW = 0.9, DH = 1.4;                                            // the door opening
const WH = 1.95, GH = 2.55, GZ0 = BZ0 - 0.04, GZ1 = BZ1 + 0.38;     // the bay's walls; the gantry's height and ends

export function build(K, { lod }) {
  const r = F.build(K, { lod, heavy: true });
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const gun = K.M.plate({ color: 0x6e706c, metal: 0.45, rough: 0.55 });
  K.bone('bay', { pos: [0, 0, 0] });
  K.bone('bridge', { parent: 'bay', pos: [BXc, GH, 0] });
  K.bone('plate', { parent: 'bridge', pos: [0, 0, 0] });
  K.bone('doorL', { parent: 'bay', pos: [BXc - DW / 4, 0, BZ1 + 0.02] });
  K.bone('doorR', { parent: 'bay', pos: [BXc + DW / 4, 0, BZ1 + 0.02] });
  // (the fourth stack on a bone of its own, so the refit can raise it course by course above the sheeting)
  K.bone('stk4', { parent: 'bay', pos: [BX1 - 0.25, WH + 0.06, BZ0 + 0.25] });

  // ---- the armoured bay: plate walls, iron stanchions, a plinth of stone, the leaded roof and the clerestory
  const wall = (w, h, d, pos) => K.mesh(K.box(w, h, d, 0), gun, { bone: 'bay', pos, label: 'bay walls' });
  wall(BW, WH, 0.06, [BXc, WH / 2, BZ0 + 0.03]);
  wall(0.06, WH, BD, [BX1 - 0.03, WH / 2, BZc]);
  for (const s of [-1, 1]) wall((BW - DW) / 2, WH, 0.06, [BXc + s * (BW / 2 - (BW - DW) / 4), WH / 2, BZ1 - 0.03]);
  wall(DW, WH - DH, 0.06, [BXc, DH + (WH - DH) / 2, BZ1 - 0.03]);
  // the front's plate seams and rivet rows either side of the doors
  if (!L2) for (const sx of [-1, 1]) for (const y of [0.65, 1.3]) K.mesh(K.box((BW - DW) / 2 - 0.04, 0.012, 0.012, 0), m.dark, { bone: 'bay', pos: [BXc + sx * (BW / 2 - (BW - DW) / 4), y, BZ1 + 0.003], label: 'plate seams' });
  K.mesh(K.box(BW - 0.1, WH - 0.05, BD - 0.1, 0), m.black, { bone: 'bay', pos: [BXc, WH / 2, BZc], side: 'back', label: 'inside' });
  if (!L2) {
    const st = L0 ? 6 : 3;
    for (let i = 0; i <= st; i++) { const z = BZ0 + BD * i / st; K.mesh(K.box(0.05, WH, 0.06, 0), m.dark, { bone: 'bay', pos: [BX1 + 0.01, WH / 2, z], label: 'stanchions' }); }
    for (const x of [BX0 + 0.05, BX1 - 0.05]) K.mesh(K.box(0.06, WH, 0.05, 0), m.dark, { bone: 'bay', pos: [x, WH / 2, BZ1 + 0.01], label: 'stanchions' });
    for (const y of [0.65, 1.3]) K.mesh(K.box(0.012, 0.012, BD, 0), m.dark, { bone: 'bay', pos: [BX1 + 0.003, y, BZc], label: 'plate seams' });
    // the plates hung in courses between the stanchions, alternate ones proud (their rivets in the plate's own texture)
    const tone = [0x6e706c, 0x62645f, 0x767873];
    for (let i = 0; i < st; i++) for (let j = 0; j < 3; j++) {
      const z = BZ0 + BD * (i + 0.5) / st, y = 0.15 + (WH - 0.15) * (j + 0.5) / 3, pw = BD / st - 0.07, ph = (WH - 0.15) / 3 - 0.03, out = (i + j) % 2 ? 0.012 : 0.006;
      K.mesh(K.box(0.01, ph, pw, 0), K.M.plate({ color: tone[(i + j * 2) % 3], metal: 0.45, rough: 0.55 }), { bone: 'bay', pos: [BX1 + out, y, z], label: 'bay plates' });
    }
  }
  K.mesh(K.box(BW + 0.06, 0.14, BD + 0.06, 0), m.ashlar, { bone: 'bay', pos: [BXc, 0.07, BZc], label: 'plinth' });
  K.mesh(K.box(BW + 0.08, 0.04, BD + 0.08, 0), m.lead, { bone: 'bay', pos: [BXc, WH + 0.02, BZc], unless: 'dmg4', label: 'roof' });
  // n-wing: the corrugated iron slopes from the eaves up to the clerestory, ribbed down the fall
  const CLW = BW * 0.26, corr = K.M.plate({ color: 0x6a6a66, metal: 0.4, rough: 0.6 });
  for (const sd of [-1, 1]) {
    const xe = BXc + sd * (BW / 2 + 0.04), xc = BXc + sd * (CLW + 0.01), y0 = WH + 0.04, y1 = WH + 0.13, run = Math.abs(xe - xc), len = Math.hypot(run, y1 - y0), tilt = Math.atan2(y1 - y0, run);
    K.mesh(K.box(len, 0.02, BD + 0.1, 0), corr, { bone: 'bay', pos: [(xe + xc) / 2, (y0 + y1) / 2, BZc], rot: [0, 0, sd * tilt], unless: 'dmg4', label: 'roof' });
    if (!L2) { const n = L0 ? 16 : 8; for (let k = 0; k <= n; k++) K.mesh(K.box(len, 0.014, 0.018, 0), corr, { bone: 'bay', pos: [(xe + xc) / 2, (y0 + y1) / 2 + 0.014, BZ0 - 0.04 + (BD + 0.08) * k / n], rot: [0, 0, sd * tilt], unless: 'dmg4', label: 'roof ribs' }); }
  }
  // near ruin the bay's roof and clerestory burn off, its trusses left black over the gutted bay
  C.charred(K, 'bay', { w: BW, d: BD, pos: [BXc, WH, BZc], pitch: 18, n: 5, seed: 9, name: 'bayWreck' });
  // the clerestory: glass sides (lit from the bay at night), broken at 1, under its own leaded top
  for (const s of [-1, 1]) K.mesh(K.box(0.02, 0.24, BD * 0.86, 0), m.glass, { bone: 'bay', pos: [BXc + s * BW * 0.26, WH + 0.18, BZc], unless: s > 0 ? 'dmg1' : 'dmg4', label: 'clerestory' });
  // the clerestory's top: a low gable of iron, its ridge cap and fascias in the owner's colour (the bay's coloured line
  // from above, along its length; n-wing: no longer a painted lid)
  for (const sd of [-1, 1]) {
    K.mesh(K.box(BW * 0.32, 0.025, BD * 0.92, 0), corr, { bone: 'bay', pos: [BXc + sd * BW * 0.15, WH + 0.34, BZc], rot: [0, 0, -sd * 0.28], unless: 'dmg4', label: 'clerestory' });
    K.mesh(K.box(0.03, 0.06, BD * 0.92, 0), m.paint, { bone: 'bay', pos: [BXc + sd * BW * 0.3, WH + 0.29, BZc], unless: 'dmg4', label: 'clerestory' });
  }
  K.mesh(K.box(0.09, 0.05, BD * 0.94, 0), m.paint, { bone: 'bay', pos: [BXc, WH + 0.4, BZc], unless: 'dmg4', label: 'clerestory' });
  // two cowled ventilators on the slopes and the steam main from the Foundry across the bay's roof to its hammer
  if (!L2) for (const [x, z] of [[BXc + BW * 0.38, BZc - 0.45], [BXc - BW * 0.38, BZc + 0.5]]) {
    K.mesh(K.cyl(0.05, 0.05, 0.22, L2 ? 6 : K.seg(10, 6)), m.iron, { bone: 'bay', pos: [x, WH + 0.2, z], unless: 'dmg4', label: 'vents' });
    K.mesh(new THREE.SphereGeometry(0.075, L2 ? 6 : K.seg(10, 6), L2 ? 3 : 4, 0, TAU, 0, PI / 2).rotateX(-PI / 2 + 0.3), m.iron, { bone: 'bay', pos: [x, WH + 0.32, z], unless: 'dmg4', label: 'vents' });
  }
  if (!L2) {
    K.mesh(K.cyl(0.035, 0.035, BW + 0.1, K.seg(10, 6)).rotateZ(PI / 2), m.copper || m.brass, { bone: 'bay', pos: [BXc, WH + 0.2, BZ0 + 0.35], unless: 'dmg4', label: 'steam main' });
    for (const x of [BX0 + 0.1, BXc, BX1 - 0.1]) K.mesh(K.box(0.03, 0.1, 0.05, 0), m.dark, { bone: 'bay', pos: [x, WH + 0.12, BZ0 + 0.35], unless: 'dmg4', label: 'steam main' });
  }
  C.roofHole(K, 'bay', [BXc - 0.35, WH + 0.07, BZc - 0.5], 0.24, 'dmg3', lod, 0.9, 'dmg4');
  // the doors: two leaves, black with the owner's hazard stripes, a name board over them; they open while it works
  const hz = C.hazard(K, DW / 2 - 0.03, DH - 0.05, L2 ? 0.3 : 0.15);
  for (const [nm, s] of [['doorL', -1], ['doorR', 1]]) {
    K.mesh(K.box(DW / 2, DH, 0.04, 0), m.black, { bone: nm, pos: [0, DH / 2, 0], label: 'doors' });
    // (the left leaf's stripes mirrored, its faces turned back outward)
    const g = hz.clone(); if (s < 0) { g.scale(-1, 1, 1); const ix = g.index ? g.index.array : null; if (ix) for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } else { const pa = g.attributes.position; for (let k = 0; k < pa.count; k += 3) for (let c = 0; c < 3; c++) { const t = pa.getComponent(k + 1, c); pa.setComponent(k + 1, c, pa.getComponent(k + 2, c)); pa.setComponent(k + 2, c, t); } } g.computeVertexNormals(); }
    K.mesh(g, m.paint, { bone: nm, pos: [0, DH / 2, 0.022], label: 'doors' });
  }
  K.mesh(K.box(1.2, 0.14, 0.03, 0), m.paint, { bone: 'bay', pos: [BXc, WH - 0.04, BZ1 + 0.02], label: 'name board' });
  if (!L2) K.mesh(K.box(1.0, 0.05, 0.034, 0), m.cream, { bone: 'bay', pos: [BXc, WH - 0.04, BZ1 + 0.022], label: 'name board' });

  // ---- the gantry: four lattice legs, the runway girders, the bridge with its crab and the plate on the hook
  for (const x of [BX0 - 0.06, BX1 + 0.06]) for (const z of [GZ0, GZ1]) {
    const fallen = x > BXc && z === GZ1;
    C.lattice(K, 'bay', { a: [x, 0, z], b: [x, GH, z], depth: 0.16, up: [0, 0, 1], bar: 0.013, mat: m.dark, unless: fallen ? 'dmg4' : undefined, name: 'leg' + (x > BXc ? 'E' : 'W') + (z > 0 ? 'F' : 'B') });
  }
  b.bar([BX1 + 0.06, 0.06, GZ1], [BX1 - 0.9, 0.3, GZ1 + 0.3], 0.12, m.dark, { bone: 'bay', variant: 'dmg4', label: 'fallen leg' });
  for (const x of [BX0 - 0.06, BX1 + 0.06]) K.mesh(K.box(0.1, 0.16, GZ1 - GZ0 + 0.1, 0), m.dark, { bone: 'bay', pos: [x, GH + 0.04, (GZ0 + GZ1) / 2], label: 'runways' });
  const brg = (o) => { for (const dz of [-0.07, 0.07]) {
    K.mesh(K.box(BW + 0.24, 0.13, 0.05, 0), m.dark, { bone: 'bridge', pos: [0, 0.18, dz], label: 'bridge', ...o });
    K.mesh(K.box(BW + 0.16, 0.1, 0.006, 0), m.paint, { bone: 'bridge', pos: [0, 0.18, dz + Math.sign(dz) * 0.028], label: 'bridge face', ...o });
  } };
  brg({ unless: 'dmg2' }); brg({ variant: 'dmg2', rot: [0, 0, 0.3] });
  K.mesh(K.box(0.2, 0.08, 0.22, 0), m.dark, { bone: 'plate', pos: [0, 0.29, 0], unless: 'dmg2', label: 'crab' });
  if (!L2) K.mesh(K.box(0.008, 0.62, 0.008, 0), m.dark, { bone: 'plate', pos: [0, -0.06, 0], unless: 'dmg2', label: 'rope' });
  K.mesh(K.box(0.7, 0.04, 0.46, 0), gun, { bone: 'plate', pos: [0, -0.4, 0], rot: [0, 0, 0.12], unless: 'dmg2', label: 'hull plate' });
  if (!L2) K.mesh(K.box(0.72, 0.008, 0.02, 0), m.dark, { bone: 'plate', pos: [0, -0.378, 0], rot: [0, 0, 0.12], unless: 'dmg2', label: 'hull plate' });

  // ---- the fourth stack: riveted iron, guyed, a band in the owner's colour
  // (LOD 2: a plain tapering iron tube with its band, the library stack's rings and guys are past seeing)
  C.stack(K, 'stk4', { type: 'I', height: 1.9, radius: 0.11, pos: [0, 0, 0], tc: true, guys: 3, ghost: L2, name: 'stack4' });
  if (L2) { K.mesh(K.cyl(0.1, 0.12, 1.9, 6, true), m.iron, { bone: 'stk4', pos: [0, 0.95, 0], label: 'stack4' }); K.mesh(K.cyl(0.125, 0.125, 0.12, 6, true), m.paint, { bone: 'stk4', pos: [0, 1.44, 0], label: 'stack4' }); }

  // ---- lights and emitters
  K.light({ bone: 'bay', pos: [BXc, WH + 0.2, BZc], color: K.PAL.lamp, size: 1.0, day: 0, night: 0.7, label: 'clerestory' });
  K.light({ bone: 'bay', pos: [BXc, 1.0, BZ1 + 0.3], color: 0xff9a40, size: 1.1, day: 0.2, night: 1.1, when: 'work', flicker: 0.5, label: 'the doors open on the forge' });
  K.light({ bone: 'bridge', pos: [0, -0.1, 0], color: 0xe8f0ff, size: 0.9, day: 0, night: 0.8, when: 'work', label: 'arc lamp' });
  K.emit('sparks', { bone: 'bay', pos: [BXc, 0.6, BZ1 + 0.15], rate: { work: 8, idle: 0 }, life: 0.4, size: [0.01, 0.02], color: 0xffc060, label: 'riveting' });
  K.emit('smoke', { bone: 'bay', pos: [BX1 - 0.25, WH + 2.0, BZ0 + 0.25], rate: { idle: 1, work: 2.5 }, life: 4, size: [0.08, 0.5], speed: 0.15, rise: 0.15 });
  K.emit('hurtsmoke', { bone: 'bay', pos: [BXc - 0.35, WH + 0.1, BZc - 0.5], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  return r;
}

export function pose(P, clip, phase, o) {
  F.pose(P, clip, phase, o);
  const B = P.B, busy = clip === 'work';
  // n-wing: the refit, from where the Steam Foundry hands over (meta.refitSwap) under the sheeting: the new stack
  // goes up over the sheets course by course (0.3-0.6), the gantry's bridge is swung in by the derrick and lowered
  // onto its runways (0.55-0.75), then the sheets are rolled up on the finished bay (0.8-0.9) and the scaffold struck
  // (0.9-1); at 1 it is the Heavy Foundry at rest
  if (clip === 'refit') {
    RS.refitSheetPose(P, 'rf', phase, F.REFIT_UP, [0.8, 0.9, 0.9, 1], [0.17, 0.53]);
    const k = Math.min(1, Math.max(0, (phase - 0.3) / 0.3));
    if (B.stk4) { if (k <= 0.01) B.stk4.scale.setScalar(1e-4); else B.stk4.scale.set(1, Math.ceil(k * 6) / 6, 1); }
    const b = Math.min(1, Math.max(0, (phase - 0.55) / 0.2));
    if (B.bridge) { if (phase < 0.55) B.bridge.scale.setScalar(1e-4); else { B.bridge.position.y += (1 - b) * 0.9; B.bridge.position.z += GZ0 + 0.3; } }
    for (const d of ['doorL', 'doorR']) if (B[d] && phase < 0.85) B[d].scale.setScalar(1e-4);
    return;
  }
  // the bridge runs the length of the bay and out over the doors (out and back a loop), the plate rising and falling;
  // parked over the bay's back at idle; the doors stand open while it works
  if (B.bridge) B.bridge.position.z += busy ? (GZ0 + GZ1) / 2 + (GZ1 - GZ0) * 0.42 * Math.sin(phase * TAU) : GZ0 + 0.3;
  if (B.plate) B.plate.position.y += busy ? -0.25 + 0.25 * Math.sin(phase * TAU * 2) : 0;
  const open = busy ? DW / 2 - 0.05 : 0;
  if (B.doorL) B.doorL.position.x -= open;
  if (B.doorR) B.doorR.position.x += open;
}
