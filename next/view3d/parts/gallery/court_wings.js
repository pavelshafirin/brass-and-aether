// Gallery: feathered wings and tails. Four birds' worth: an eagle and an owl spread (left) and folded (right), each
// on a plain egg of a body with body plumage and a tail fan. Clip idle holds them; clip attack flaps the spread pair
// and opens and closes the folded pair (featherWingPose), to check the fold binds. The eagles are closed wings
// (lining, scapulars, wrist fillers), their primaries fanned at rest (pRest) and their primary coverts dyed in the
// owner's colour; the owls are grey feathers tinted (grey + tint), the folded owl's tail dyed.
import * as C from '../court.js';
export const meta = {
  id: 'court_wings', name: 'Court parts: wings', kind: 'unit', faction: 'court', class: 'boss', radius: 1.5, height: 0.8,
  clips: { idle: { dur: 2, loop: true, fps: 10 }, attack: { dur: 2, loop: true, fps: 30 } },
};
const BIRDS = [['eagle', -0.9, 1, 1], ['eagle', -0.9, -1.2, 0], ['owl', 0.9, 1, 1], ['owl', 0.9, -1.2, 0]];
export function build(K) {
  const data = { birds: [] }, M = C.mats(K);
  BIRDS.forEach(([variant, x, z, spread], i) => {
    const b = K.bone('bird' + i, { pos: [x, 0.45, z] });
    const owl = variant === 'owl', tint = owl ? 0xb89a74 : 0xffffff;
    const rings = [{ p: [0, -0.02, -0.26], rx: 0.03, ry: 0.03 }, { p: [0, 0, -0.16], rx: 0.09, ry: 0.08 }, { p: [0, 0.01, 0.0], rx: 0.12, ry: 0.11 }, { p: [0, 0.03, 0.14], rx: 0.09, ry: 0.09 }, { p: [0, 0.07, 0.22], rx: 0.06, ry: 0.06 }];
    const Bd = new C.Batch(K);
    Bd.add(C.skinGeo(K, rings, { seg: C.L(K.lod, 14, 8, 6), steps: C.L(K.lod, 14, 6, 4) }), M.leather(), { color: owl ? 0x8a6a48 : 0x3a2a1e });
    Bd.add(new K.THREE.SphereGeometry(0.075, C.L(K.lod, 12, 8, 6), C.L(K.lod, 8, 6, 4)), M.leather(), { pos: [0, 0.1, 0.27], color: owl ? 0x9a7a58 : 0xe8e2d4 });
    Bd.flush({ bone: b, label: 'gallery.body' });
    C.plumage(K, { bone: b, rings, s: [0.05, 0.95], around: [-Math.PI * 0.95, Math.PI * 0.95], variant, rows: 10, cols: 12, size: 0.07, tint: owl ? 0xb89a74 : 0x8a7058, grey: owl });
    const wings = [1, -1].map((sd) => C.featherWing(K, { bone: b, pos: [sd * 0.09, 0.05, 0.06], side: sd, variant, tint, grey: owl, closed: !owl, pRest: owl ? undefined : [0, 0.05, 0.12, 0.2, 0.3].map((a) => -a * sd), dye: owl ? undefined : { groups: ['pcoverts'] } }).wing);
    const tail = C.featherTail(K, { bone: b, pos: [0, 0, -0.24], variant, length: owl ? 0.2 : 0.3, grey: owl, tint: owl ? tint : undefined, dye: owl && !spread ? { groups: ['tail'] } : undefined }).tail;
    data.birds.push({ wings, tail, spread });
  });
  return { data };
}
export function pose(P, clip, ph) {
  for (const b of P.data.birds) {
    let k = b.spread, flap = 0;
    if (clip === 'attack') { if (b.spread) flap = Math.sin(ph * Math.PI * 2); else k = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2); }
    for (const w of b.wings) C.featherWingPose(P, w, k, flap);
    C.featherTailPose(P, b.tail, b.spread ? 0.9 : 0.1);
  }
}
