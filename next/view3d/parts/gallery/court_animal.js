// Gallery: the Court parts library's coat test. Not a unit (the wolf's artist builds that): a wolf-shaped body from
// furBody, with every kind of furShell on it (ruff, hackles, top line, belly fringe, breeches, foreleg feathering,
// cheek tufts, the tail brush), skinned to a small skeleton so the coat is seen bending. View it with
// view3d/viewer.html?m=../parts/gallery/court_animal (dev/parts_court.js does).
import * as C from '../court.js';
const PI = Math.PI;
export const meta = {
  id: 'court_animal', name: 'Court parts: coat test', kind: 'unit', faction: 'court', class: 'medium', radius: 0.4, height: 0.62,
  variants: ['bare'],
  clips: { idle: { dur: 3, loop: true, fps: 20 }, walk: { dur: 0.6, loop: true, frames: 18, dist: 1.2 } },
};
const Z = 0.86;                                        // the old test's body was drawn long: squeeze it
const zr = (rings) => rings.map((r) => Object.assign({}, r, { p: [r.p[0], r.p[1], r.p[2] * Z] }));
const zp = (pts) => pts.map((p) => [p[0], p[1], p[2] * Z]);
export function build(K) {
  const sm = C.smooth;
  K.bone('pelvis', { pos: [0, 0.4, -0.25 * Z] });
  K.bone('chest', { pos: [0, 0.4, 0.15 * Z] });
  K.bone('neck', { parent: 'chest', pos: [0, 0.05, 0.13 * Z] });
  K.bone('head', { parent: 'neck', pos: [0, 0.13, 0.17 * Z] });
  K.bone('tail', { parent: 'pelvis', pos: [0, 0.005, -0.16 * Z] });
  for (const [s, sd] of [['L', 1], ['R', -1]]) {
    K.bone('fore' + s, { parent: 'chest', pos: [sd * 0.06, 0, 0.07 * Z] });
    K.bone('hind' + s, { parent: 'pelvis', pos: [sd * 0.062, 0.01, -0.04 * Z] });
  }
  // the body's weights: pelvis to chest along z, the neck and head forward of the shoulders
  const bodyW = (x, y, z) => { const k = sm((z / Z + 0.2) / 0.4); return { pelvis: 1 - k, chest: k }; };
  const neckW = (x, y, z) => { const k = sm((z / Z - 0.3) / 0.14); return { chest: 1 - k, neck: k }; };
  const headW = () => ({ head: 1 });
  const legW = (b) => (x, y, z) => { const k = sm((y - 0.3) / 0.1); return { [b]: 1 - k * 0.5, [b.startsWith('fore') ? 'chest' : 'pelvis']: k * 0.5 }; };
  const cf = C.coat(K, 'wolf', { seed: 3, legY: 0.24 });
  const torso = zr([
    { p: [0, 0.405, 0.30], rx: 0.06, ry: 0.095 }, { p: [0, 0.385, 0.21], rx: 0.074, ry: 0.115 }, { p: [0, 0.385, 0.08], rx: 0.079, ry: 0.108 },
    { p: [0, 0.405, -0.06], rx: 0.066, ry: 0.078 }, { p: [0, 0.415, -0.19], rx: 0.07, ry: 0.07 }, { p: [0, 0.405, -0.30], rx: 0.068, ry: 0.077 },
    { p: [0, 0.39, -0.37], rx: 0.05, ry: 0.06 }, { p: [0, 0.395, -0.41], rx: 0.02, ry: 0.03 },
  ]);
  const neck = zr([{ p: [0, 0.565, 0.44], rx: 0.045, ry: 0.05 }, { p: [0, 0.51, 0.37], rx: 0.055, ry: 0.07 }, { p: [0, 0.44, 0.29], rx: 0.06, ry: 0.09 }, { p: [0, 0.40, 0.24], rx: 0.065, ry: 0.1 }]);
  const head = zr([{ p: [0, 0.545, 0.645], rx: 0.012, ry: 0.012 }, { p: [0, 0.55, 0.62], rx: 0.022, ry: 0.022 }, { p: [0, 0.56, 0.57], rx: 0.03, ry: 0.032 }, { p: [0, 0.578, 0.51], rx: 0.048, ry: 0.045 }, { p: [0, 0.58, 0.46], rx: 0.055, ry: 0.052 }, { p: [0, 0.565, 0.42], rx: 0.045, ry: 0.045 }]);
  const lod = K.lod, nb = (n) => C.L(lod, n, Math.round(n * 0.6), Math.round(n * 0.4));
  const legRings = (pts, r0, r1) => pts.map((p, i) => ({ p, rx: C.lerp(r0, r1, i / (pts.length - 1)) * (i === 1 ? 1.1 : 1), ry: C.lerp(r0, r1, i / (pts.length - 1)) * 1.25 }));
  const fore = (s) => legRings(zp([[s * 0.06, 0.40, 0.22], [s * 0.066, 0.27, 0.17], [s * 0.062, 0.12, 0.19], [s * 0.06, 0.035, 0.215]]), 0.036, 0.017);
  const hind = (s) => legRings(zp([[s * 0.062, 0.41, -0.29], [s * 0.068, 0.28, -0.20], [s * 0.06, 0.16, -0.35], [s * 0.058, 0.035, -0.31]]), 0.05, 0.017);
  const M = C.mats(K);
  // the coat's depth: shells over each body part (hidden with the variant 'bare', to see the painted skin alone)
  const coatOn = (o, len) => { C.furBody(K, o); C.furCoat(K, { weights: o.weights, rings: o.rings, coat: o.coat, up: o.up, length: len, unless: 'bare', seg: len < 0.02 ? 8 : undefined, steps: len < 0.02 ? 6 : undefined, shells: len < 0.015 ? C.L(lod, 3, 0, 0) : len < 0.02 ? C.L(lod, 4, 0, 0) : C.L(lod, 5, 3, 0) }); };
  // the head's coat: a dark muzzle tip and ear backs, pale cheeks and throat
  const hc = C.coat(K, 'wolf', { seed: 4, saddle: 0.4, extra: (c, x, y, z, nx, ny) => { const dark = C.col(K, 0x3a3430), pale = C.col(K, 0xe8e2d4); c = C.mixc(c, dark, C.smooth((z / Z - 0.6) / 0.05) * 0.7); return C.mixc(c, pale, C.smooth(-ny * 2) * C.smooth((0.6 - z / Z) / 0.08) * 0.8); } });
  coatOn({ weights: bodyW, rings: torso, coat: cf, seg: C.L(lod, 16, 10, 7), steps: C.L(lod, 20, 12, 8) }, 0.026);
  coatOn({ weights: neckW, rings: neck, coat: cf, seg: C.L(lod, 14, 9, 6), steps: C.L(lod, 10, 6, 4) }, 0.03);
  coatOn({ weights: headW, rings: head, coat: hc, seg: C.L(lod, 14, 9, 6), steps: C.L(lod, 12, 7, 5) }, 0.012);
  for (const [sn, s] of [['L', 1], ['R', -1]]) {
    const legSeg = { seg: C.L(lod, 8, 6, 4), steps: C.L(lod, 8, 5, 3), up: [0, 0, 1], rep: [2, 6] };
    coatOn(Object.assign({ weights: legW('fore' + sn), rings: fore(s), coat: cf }, legSeg), 0.014);
    coatOn(Object.assign({ weights: legW('hind' + sn), rings: hind(s), coat: cf }, legSeg), 0.016);
    const B = new C.Batch(K), paw = new K.THREE.SphereGeometry(0.026, C.L(lod, 8, 6, 5), C.L(lod, 6, 4, 3));
    B.add(paw, M.fur(), { pos: [s * 0.06, 0.018, 0.225 * Z], scale: [1, 0.6, 1.4], color: 0xc0b8a8 }); B.flush({ bone: 'fore' + sn, m: K.restWorld('fore' + sn).invert(), label: 'gallery.paws' });
    B.add(paw, M.fur(), { pos: [s * 0.06, 0.018, -0.30 * Z], scale: [1, 0.6, 1.4], color: 0xc0b8a8 }); B.flush({ bone: 'hind' + sn, m: K.restWorld('hind' + sn).invert(), label: 'gallery.paws' });
    const H = { bone: 'head', m: K.restWorld('head').invert(), label: 'gallery.head' };
    B.add(K.extrude([[-0.022, 0], [0.022, 0], [0.002, 0.06]], 0.008, 0.003), M.fur(), { pos: [s * 0.03, 0.615, 0.45 * Z], rot: [-0.25, s * 0.35, -s * 0.2], color: 0x4a4440 });
    B.add(new K.THREE.SphereGeometry(0.008, C.L(lod, 8, 5, 4), C.L(lod, 6, 3, 2)), M.glow(0xffb040, 0.4, 2.5), { pos: [s * 0.03, 0.588, 0.565 * Z] });
    B.flush(H);
    C.furShell(K, { unless: 'bare', weights: legW('fore' + sn), rings: fore(s), up: [0, 0, 1], s: [0.15, 0.6], around: [-PI / 2 - 0.9, -PI / 2 + 0.9], length: 0.04, lift: 0.3, droop: 0.6, rows: 5, cols: 3, layers: 2, color: cf, seed: 60 + s });
    C.furShell(K, { unless: 'bare', weights: legW('hind' + sn), rings: hind(s), up: [0, 0, 1], s: [0.0, 0.45], around: [-PI / 2 - 1.0, -PI / 2 + 1.0], length: 0.055, lift: 0.35, droop: 0.5, rows: 6, cols: 4, layers: 2, color: cf, seed: 70 + s });
  }
  const B = new C.Batch(K);
  B.add(new K.THREE.SphereGeometry(0.014, C.L(lod, 8, 5, 4), C.L(lod, 6, 3, 2)), M.horn(), { pos: [0, 0.552, 0.648 * Z], color: 0x151314 });
  B.flush({ bone: 'head', m: K.restWorld('head').invert(), label: 'gallery.head' });
  // the ruff: three layers round the throat and down the chest, pale
  C.furShell(K, { unless: 'bare', weights: neckW, rings: neck, around: [-PI - 0.35, 0.35], layers: 3, length: 0.075, lift: 0.6, droop: 0.15, rows: 9, cols: 9, color: C.coat(K, 'wolf', { seed: 3, saddle: 0.2, belly: 1 }), seed: 12 });
  // hackles along the crest of the neck and over the withers, dark
  C.furShell(K, { unless: 'bare', weights: neckW, rings: neck, s: [0.1, 1], around: [PI / 2 - 0.45, PI / 2 + 0.45], layers: 2, length: 0.05, lift: 0.5, droop: 0.15, rows: 7, cols: 3, color: cf, seed: 13 });
  C.furShell(K, { unless: 'bare', weights: bodyW, rings: torso, s: [0, 0.3], around: [PI / 2 - 0.5, PI / 2 + 0.5], layers: 2, length: 0.045, lift: 0.3, droop: 0.1, rows: 5, cols: 4, color: cf, seed: 14 });
  // cheek tufts
  C.furShell(K, { unless: 'bare', weights: headW, rings: head, s: [0.6, 1], around: [-PI - 0.6, 0.6], layers: 2, length: 0.04, lift: 0.55, droop: 0.2, rows: 3, cols: 8, color: C.coat(K, 'wolf', { seed: 4, saddle: 0.1 }), seed: 15 });
  // a short lying coat along the top line breaks the back's silhouette
  C.furShell(K, { unless: 'bare', weights: bodyW, rings: torso, s: [0.25, 0.98], around: [PI / 2 - 0.7, PI / 2 + 0.7], layers: 1, length: 0.035, lift: 0.12, droop: 0.05, rows: 12, cols: 4, color: cf, seed: 18 });
  // belly fringe
  C.furShell(K, { unless: 'bare', weights: bodyW, rings: torso, s: [0.1, 0.55], around: [-PI / 2 - 0.7, -PI / 2 + 0.7], layers: 2, length: 0.05, lift: 0.25, droop: 0.8, rows: 7, cols: 4, color: cf, seed: 16 });
  // the tail: a tapering core and a brush of locks all round it, dark tipped (on the tail bone)
  const T0 = K.restWorld('tail').invert(), tail = zp([[0, 0.405, -0.41], [0, 0.36, -0.49], [0, 0.27, -0.545], [0, 0.17, -0.56]]);
  const tb = new C.Batch(K); tb.add(C.sweep(K, tail, [0.026, 0.012], { seg: C.L(lod, 8, 6, 4), steps: C.L(lod, 8, 5, 3) }), M.fur(), { color: cf(0, 0.6, 0, 0, 1, 0) }); tb.flush({ bone: 'tail', m: T0, label: 'gallery.tail' });
  C.furShell(K, { unless: 'bare', bone: 'tail', m: T0, path: tail, radius: (t) => 0.02 * (1 - t * 0.4), layers: 3, length: (s) => 0.06 + s * 0.04, lift: 0.4, droop: 0.2, rows: 8, cols: 6, color: (x, y, z) => C.col(K, y < 0.22 ? 0x2a2624 : 0x7a7268), seed: 17 });
}
export function pose(P, clip, ph) {
  const s = Math.sin(ph * PI * 2);
  if (clip === 'idle') { C.turn(P, 'tail', 0, s * 0.25, 0); C.turn(P, 'head', 0, s * 0.15, 0); C.turn(P, 'chest', 0.01 * s, 0, 0); }
  if (clip === 'walk') {
    C.turn(P, 'foreL', s * 0.5, 0, 0); C.turn(P, 'foreR', -s * 0.5, 0, 0); C.turn(P, 'hindL', -s * 0.5, 0, 0); C.turn(P, 'hindR', s * 0.5, 0, 0);
    C.turn(P, 'tail', 0.3 + s * 0.1, 0, 0); C.turn(P, 'neck', s * 0.06, 0, 0);
  }
}
