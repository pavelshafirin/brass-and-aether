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
import * as C from '../parts/concord.js';
import * as F from './foundry.js';

export const meta = { ...F.meta, id: 'heavyfoundry', name: 'Heavy Foundry', height: 4.2 };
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
  }
  K.mesh(K.box(BW + 0.06, 0.14, BD + 0.06, 0), m.ashlar, { bone: 'bay', pos: [BXc, 0.07, BZc], label: 'plinth' });
  K.mesh(K.box(BW + 0.08, 0.06, BD + 0.08, 0), m.lead, { bone: 'bay', pos: [BXc, WH + 0.03, BZc], unless: 'dmg4', label: 'roof' });
  // near ruin the bay's roof and clerestory burn off, its trusses left black over the gutted bay
  C.charred(K, 'bay', { w: BW, d: BD, pos: [BXc, WH, BZc], pitch: 18, n: 5, seed: 9, name: 'bayWreck' });
  // the clerestory: glass sides (lit from the bay at night), broken at 1, under its own leaded top
  for (const s of [-1, 1]) K.mesh(K.box(0.02, 0.24, BD * 0.86, 0), m.glass, { bone: 'bay', pos: [BXc + s * BW * 0.26, WH + 0.18, BZc], unless: s > 0 ? 'dmg1' : 'dmg4', label: 'clerestory' });
  // the clerestory's top is the bay's lantern, painted in the owner's colour as the Foundry's roof lanterns are: from
  // above the one large coloured shape over the bay (its walls and gantry being iron)
  K.mesh(K.box(BW * 0.6, 0.04, BD * 0.9, 0), m.paint, { bone: 'bay', pos: [BXc, WH + 0.32, BZc], unless: 'dmg4', label: 'clerestory' });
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
  C.stack(K, 'bay', { type: 'I', height: 1.9, radius: 0.11, pos: [BX1 - 0.25, WH + 0.06, BZ0 + 0.25], tc: true, guys: 3, ghost: L2, name: 'stack4' });
  if (L2) { K.mesh(K.cyl(0.1, 0.12, 1.9, 6, true), m.iron, { bone: 'bay', pos: [BX1 - 0.25, WH + 0.06 + 0.95, BZ0 + 0.25], label: 'stack4' }); K.mesh(K.cyl(0.125, 0.125, 0.12, 6, true), m.paint, { bone: 'bay', pos: [BX1 - 0.25, WH + 1.5, BZ0 + 0.25], label: 'stack4' }); }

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
  // the bridge runs the length of the bay and out over the doors (out and back a loop), the plate rising and falling;
  // parked over the bay's back at idle; the doors stand open while it works
  if (B.bridge) B.bridge.position.z += busy ? (GZ0 + GZ1) / 2 + (GZ1 - GZ0) * 0.42 * Math.sin(phase * TAU) : GZ0 + 0.3;
  if (B.plate) B.plate.position.y += busy ? -0.25 + 0.25 * Math.sin(phase * TAU * 2) : 0;
  const open = busy ? DW / 2 - 0.05 : 0;
  if (B.doorL) B.doorL.position.x -= open;
  if (B.doorR) B.doorR.position.x += open;
}
