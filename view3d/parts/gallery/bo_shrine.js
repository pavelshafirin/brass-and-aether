// Heartwood Shrine block-out, after the old game's art (render.js / buildings/court_b.js `shrine`, the oblique view's
// shrineBody): the hollowed bole of an ancient oak, squat and broad (1.3 across), split in front by a tall pointed
// opening (a vesica 0.5 x 1.2) with thick rolled bark lips; inside, the heartwood glows amber in rings round a root
// plinth and stone bowl, a heart-seed (an amber acorn bound in the owner's colour) floating over it; runes cut round
// the opening. Great roots spread over the plot; a low broad crown of old-gold leaf (2.6 across, top 1.95) with bare
// silver stag-headed limbs rising through it to 2.4; two low boughs to the footprint's edge hung thick with ribbons in
// the owner's colour; two banners on the bole either side of the opening; a flagstone path between two moss-cairn
// lanterns; ferns and toadstools.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_shrine', 'Heartwood Shrine, block-out (after the old art)', 3, 2.4);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 71), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const bark = K.M.custom({ name: 'bo.shbark', color: 0x8a6a48, rough: 1 }), lip = K.M.custom({ name: 'bo.shlip', color: 0x5a3c22, rough: 1 });
  const gold = [0xd8a03a, 0xc08a2a, 0xe8bc54].map((c, i) => K.M.custom({ name: 'bo.gold' + i, color: c, rough: 0.9 }));
  const silver = K.M.custom({ name: 'bo.silver', color: 0xb8b4aa, rough: 0.9 });
  const BZ = -0.15;
  // the bole: squat, flaring to the roots, the top a gnarled cap the limbs heave out of
  const pr = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push(new T.Vector2(0.65 + 0.28 * Math.pow(1 - t, 3) - 0.08 * t, t * 1.55)); }
  put(new T.LatheGeometry(pr, 14), bark, { pos: [0, 0, BZ] });
  put(new T.SphereGeometry(0.58, 10, 6, 0, TAU, 0, PI / 2).scale(1, 0.4, 1), bark, { pos: [0, 1.55, BZ] });
  // the vesica: amber heartwood inside, rolled lips round it
  // (the bole flares to the roots, so the opening follows its surface: each point sits on the bark at its height)
  const boleR = (y) => { const t = Math.min(1, Math.max(0, y / 1.55)); return 0.65 + 0.28 * Math.pow(1 - t, 3) - 0.08 * t; };
  const ves = (s, dz) => { const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16 * TAU, x = Math.sin(u) * 0.25 * s, y = 0.62 + Math.cos(u) * 0.6 * Math.min(1, s), xx = x * (1 - 0.35 * Math.max(0, Math.cos(u))); pts.push([xx, Math.max(0.02, y), BZ + Math.sqrt(Math.max(0, boleR(y) ** 2 - xx * xx)) + dz]); } return pts; };
  { const sh = new T.Shape(); ves(1, 0).forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); const g = new T.ShapeGeometry(sh), Q = g.attributes.position;
    for (let q = 0; q < Q.count; q++) { const x = Q.getX(q), y = Q.getY(q); Q.setZ(q, BZ + Math.sqrt(Math.max(0, boleR(y) ** 2 - x * x)) + 0.012); }
    put(g, glow(0xf2b04a, 0.9, 2.2)); }
  for (let r = 1; r <= 4; r++) put(new T.TorusGeometry(0.05 * r, 0.006, 3, 16).scale(1, 1.25, 1), glow(0xfff0b0, 0.5, 1.6), { pos: [0, 0.58, BZ + boleR(0.58) + 0.02] });
  put(limb(ves(1.15, 0.02), 0.06, 0.06, 6, 32), lip);
  const vz = BZ + boleR(0.1) + 0.12;
  // altar: root plinth, stone bowl, the seed floating above in a band of the owner's colour
  put(slab(0.26, 0.14, 0.14, { y0: 0 }), bark, { pos: [0, 0, vz - 0.12] });
  put(new T.CylinderGeometry(0.13, 0.08, 0.05, 10), mat('stone'), { pos: [0, 0.17, vz - 0.12] });
  put(new T.SphereGeometry(0.05, 8, 6).scale(1, 1.35, 1), glow(0xffc850, 1, 2.5), { pos: [0, 0.32, vz - 0.12] });
  put(new T.TorusGeometry(0.055, 0.008, 3, 12), team(), { pos: [0, 0.32, vz - 0.12], rot: [PI / 2, 0, 0.2] });
  // runes round the opening
  for (let i = 0; i < 8; i++) { const u = i / 7, y = 0.12 + u * 0.95, sd = i % 2 ? -1 : 1, x = sd * (0.25 * Math.sin(PI * (0.15 + u * 0.75)) + 0.12); put(new T.PlaneGeometry(0.06, 0.06), glow(0xc8ffb0, 0.15, 0.8), { pos: [x, y, BZ + Math.sqrt(Math.max(0, 0.69 * 0.69 - x * x)) + 0.01] }); }
  // banners on the bole either side of the opening
  for (const s of [-1, 1]) put(quad([s * 0.42 - 0.1, 1.2, BZ + 0.6], [s * 0.42 + 0.1, 1.2, BZ + 0.6], [s * 0.42 + 0.1, 0.5, BZ + 0.62], [s * 0.42 - 0.1, 0.5, BZ + 0.62]), team());
  // great roots spreading over the plot
  for (const [a, l] of [[0.5, 1.0], [2.6, 1.0], [1.0, 0.8], [2.1, 0.8], [3.9, 0.85], [5.5, 0.85], [4.7, 0.7]]) put(limb([[Math.cos(a) * 0.6, 0.18, BZ + Math.sin(a) * 0.6], [Math.cos(a) * (0.6 + l * 0.5), 0.06, BZ + Math.sin(a) * (0.6 + l * 0.5)], [Math.cos(a) * (0.6 + l), 0.0, BZ + Math.sin(a) * (0.6 + l) * 0.9]], 0.13, 0.03, 5, 4), bark);
  // main limbs heaving out of the cap, and the low boughs with ribbons
  for (const [x, z] of [[-0.85, -0.3], [0.85, -0.35], [-0.2, -0.7], [0.3, 0.3], [-0.45, 0.25]]) put(limb([[x * 0.3, 1.45, BZ + z * 0.3], [x * 0.7, 1.62, BZ + z * 0.7], [x, 1.72, BZ + z]], 0.12, 0.05, 5, 3), bark);
  for (const s of [-1, 1]) {
    const b = [[s * 0.55, 1.15, BZ + 0.1], [s * 0.95, 1.18, BZ + 0.25], [s * 1.22, 1.05, BZ + 0.35]];
    put(limb(b, 0.09, 0.03, 5, 4), bark);
    for (let i = 0; i < 6; i++) { const u = 0.25 + i * 0.13, x = s * (0.55 + 0.8 * u), y = 1.17 - 0.1 * u * u, z = BZ + 0.1 + 0.25 * u, L = 0.25 + hash(i, s + 3) * 0.2; put(quad([x - 0.025, y, z], [x + 0.025, y, z], [x + 0.03, y - L, z + 0.01], [x - 0.02, y - L, z + 0.01]), i % 4 ? team() : mat('bone')); }
  }
  // the crown: low and broad, old gold, in masses
  for (const [x, y, z, r] of [[0, 1.75, BZ - 0.1, 0.55], [-0.75, 1.62, BZ - 0.05, 0.45], [0.75, 1.6, BZ - 0.1, 0.45], [-0.35, 1.7, BZ + 0.35, 0.42], [0.4, 1.68, BZ + 0.3, 0.42], [0, 1.7, BZ - 0.65, 0.45], [-0.98, 1.42, BZ + 0.1, 0.3], [0.98, 1.42, BZ + 0.05, 0.3]]) put(new T.IcosahedronGeometry(r, 1).scale(1, 0.55, 1), gold[(x * 10 | 0) & 1 ? 0 : (y > 1.7 ? 2 : 1)], { pos: [x, y, z] });
  // stag-headed dead limbs, silvered, rising through the crown to 2.4
  for (const [x, z, a] of [[-0.35, BZ - 0.2, -0.4], [0.4, BZ - 0.25, 0.4], [0.05, BZ - 0.1, 0.05]]) { const top = [x + Math.sin(a) * 0.3, 2.4 - Math.abs(a) * 0.3, z - 0.1]; put(limb([[x * 0.6, 1.6, z], [x, 2.0, z], top], 0.05, 0.015, 4, 3), silver); for (const s of [-1, 1]) put(limb([[(x + top[0]) / 2, 2.1, z], [(x + top[0]) / 2 + s * 0.14, 2.28, z - 0.05]], 0.02, 0.008, 4, 1), silver); }
  // the path of flagstones and the two cairn lanterns, ferns, toadstools
  for (const [x, z, r] of [[0, 1.38, 0.14], [-0.15, 1.15, 0.1], [0.15, 1.12, 0.1], [0, 0.98, 0.11]]) put(new T.CylinderGeometry(r, r, 0.03, 8).scale(1.3, 1, 0.8), mat('stone'), { pos: [x, 0.015, z] });
  for (const s of [-1, 1]) { const x = s * 0.95, z = 1.15; put(rock(0.12, 0.08, 0.1, { sit: true }), mat('stone'), { pos: [x, 0, z] }); put(rock(0.09, 0.06, 0.08), mat('stone'), { pos: [x, 0.16, z] }); put(new T.SphereGeometry(0.06, 6, 5), glow(0xffe6a0, 0.5, 2), { pos: [x, 0.25, z] }); put(rock(0.1, 0.04, 0.09), mat('stone'), { pos: [x, 0.33, z] }); }
  for (const [x, z] of [[-0.55, 1.25], [0.55, 1.25], [-1.1, 0.7]]) put(new T.ConeGeometry(0.16, 0.18, 6), mat('fern'), { pos: [x, 0.09, z] });
  for (const [x, z] of [[-0.45, 1.05], [-0.35, 1.15], [0.45, 1.1]]) { put(pole([x, 0, z], [x, 0.07, z], 0.012), mat('bone')); put(new T.SphereGeometry(0.04, 6, 4, 0, TAU, 0, PI / 2), team(), { pos: [x, 0.065, z] }); }

}
