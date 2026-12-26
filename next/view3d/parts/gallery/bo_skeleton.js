// Primal Den block-out (the owner's pick): the skeleton of a huge beast (a Mossback Behemoth's kind), long dead and
// lying as it fell: the spine sagging along x, the rib cage half sunk in the earth, ribs cracked, some fallen or
// snapped; the skull nose-down a little apart at the front right with its lower jaw beside it, a shoulder blade and
// limb bones part buried; moss on the upper surfaces, a sapling growing up through the ribs. The lair is dug under the
// rib cage: a dark mouth between the front ribs with trodden earth, the alpha (a dire wolf) lying in it. Hunters'
// things, person-sized: hides laced between two ribs as a windbreak, a pole frame of antlers and skulls, a fire and a
// butchering block.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_skeleton', 'Primal Den, block-out (beast skeleton)', 3, 1.5);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 42), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash, strip } = k;
  K.bone('b');
  const bone = K.M.custom({ name: 'bo.oldbone', color: 0xa8a890, rough: 1 }), boneM = K.M.custom({ name: 'bo.mossbone', color: 0x7e8a5a, rough: 1 });
  // ---- the spine: vertebrae along a sagging curve, from the pelvis at the left to the shoulders at the right
  const sp = (t) => [-1.05 + t * 1.75, 1.0 + Math.sin(t * PI) * 0.22 - t * 0.15 - 0.25 * Math.max(0, t - 0.75), -0.12 + Math.sin(t * 2.2) * 0.05];
  for (let i = 0; i < 16; i++) { const t = i / 15, p = sp(t); put(slab(0.09, 0.08, 0.13, { rough: 0.02 }), i % 3 ? bone : boneM, { pos: p, rot: [0, 0, 0.1] }); put(new T.ConeGeometry(0.03, 0.16 + Math.sin(t * PI) * 0.12, 4), boneM, { pos: [p[0], p[1] + 0.1, p[2]], rot: [0, 0, -0.25] }); }
  // ---- the ribs: arcs down both sides to below the ground; front ones broken where the den is dug; some fallen
  const ribs = 11;
  for (let i = 0; i < ribs; i++) {
    const t = 0.22 + i / (ribs - 1) * 0.62, p = sp(t), h = p[1];
    for (const s of [-1, 1]) {
      if (s > 0 && (i === 4 || i === 5)) continue;                // the den's mouth: two front ribs gone
      const brk = s > 0 && (i === 3 || i === 8) ? 0.55 : 1;        // snapped
      const lean = 0.12 * Math.sin(i * 1.7), pts = [[p[0], h - 0.02, p[2]], [p[0] + lean * 0.3, h * 0.98, p[2] + s * 0.45], [p[0] + lean * 0.7, h * 0.6, p[2] + s * 0.78], [p[0] + lean, -0.06, p[2] + s * 0.82]];
      const n = Math.max(2, Math.round(pts.length * brk));
      put(limb(pts.slice(0, n), 0.04, 0.03, 4, 6), (i + (s > 0 ? 1 : 0)) % 2 ? bone : boneM);
    }
  }
  // two fallen ribs lying in the litter
  put(limb([[-0.3, 0.02, 0.85], [0.0, 0.06, 0.95], [0.3, 0.02, 1.0]], 0.035, 0.025, 4, 4), bone);
  put(limb([[0.55, 0.02, -0.95], [0.85, 0.05, -1.0], [1.1, 0.02, -0.9]], 0.035, 0.025, 4, 4), boneM);
  // ---- the pelvis at the left end, half sunk
  put(slab(0.4, 0.42, 0.62, { y0: 0, rough: 0.04 }), boneM, { pos: [-1.08, 0, -0.1], rot: [0, 0.2, 0.3] });
  // ---- the skull nose-down at the front right, a horn up, the lower jaw apart
  put(slab(0.42, 0.34, 0.36, { y0: 0, rough: 0.04 }), bone, { pos: [0.92, 0, 0.42], rot: [0.2, -0.5, 0.5] });
  put(slab(0.32, 0.2, 0.26, { y0: 0, rough: 0.03 }), boneM, { pos: [1.15, 0, 0.62], rot: [0, -0.5, 0.2] });
  put(new T.ConeGeometry(0.06, 0.45, 5).translate(0, 0.22, 0), bone, { pos: [0.78, 0.35, 0.35], rot: [0.2, 0, 0.6] });
  for (const s of [-1, 1]) put(new T.SphereGeometry(0.05, 5, 3), mat('cave'), { pos: [0.95 + s * 0.05, 0.25, 0.62 + s * 0.06] });
  put(limb([[1.05, 0.03, 0.95], [0.8, 0.06, 1.1], [0.55, 0.03, 1.12]], 0.05, 0.035, 4, 3), bone);                       // the jaw
  // ---- a shoulder blade and limb bones part buried
  put(slab(0.36, 0.04, 0.28, { rough: 0.03 }), boneM, { pos: [0.55, 0.06, 0.82], rot: [0.15, 0.6, 0.1] });
  put(limb([[-0.85, 0.0, 0.55], [-0.55, 0.12, 0.62], [-0.25, 0.0, 0.7]], 0.06, 0.06, 5, 2), bone);
  put(limb([[0.3, 0.0, -0.82], [0.0, 0.1, -1.02], [-0.3, 0.0, -1.1]], 0.06, 0.06, 5, 2), boneM);
  // ---- the earth: mounds along the sunk side, the den mouth dug under the front ribs, trodden earth
  put(rock(1.1, 0.25, 0.55, { sit: true }), mat('earth'), { pos: [-0.1, 0, -0.55] });
  put(rock(0.35, 0.18, 0.2, { sit: true }), mat('earth'), { pos: [-0.25, 0, 0.62] });
  put(new T.SphereGeometry(0.4, 8, 5, 0, TAU, 0, PI / 2), mat('cave'), { pos: [-0.1, 0, 0.25], scale: [1.1, 0.95, 0.9] });
  put(patch(0.5, { sx: 1.3, sz: 0.9 }), mat('mud'), { pos: [-0.1, 0.008, 0.75] });
  // the alpha lying in the mouth (a lying form in the shadow)
  put(new T.SphereGeometry(0.2, 8, 5), K.M.custom({ name: 'bo.wolf', color: 0x4a4440, rough: 1 }), { pos: [-0.1, 0.1, 0.62], scale: [1.6, 0.6, 0.8] });
  put(new T.SphereGeometry(0.1, 7, 5), K.M.custom({ name: 'bo.wolf', color: 0x4a4440, rough: 1 }), { pos: [0.2, 0.14, 0.75], scale: [1.4, 0.9, 0.9] });
  // ---- moss and ferns over it, a sapling up through the ribs
  for (const [x, y, z, s] of [[-0.9, 0.42, -0.1, 0.32], [-0.3, 0.27, -0.6, 0.4], [0.5, 0.22, -0.55, 0.35]]) put(rock(s, 0.06, s * 0.7, { detail: 0, rough: 0.3 }), mat('moss'), { pos: [x, y, z] });
  for (const [x, z, s] of [[-1.15, 0.45, 1], [0.35, 0.3, 0.8], [1.2, -0.2, 0.9], [-0.55, -1.0, 1]]) for (let f = 0; f < 4; f++) { const a = f / 4 * TAU + x; put(quad([0, 0, 0], [Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a) * 0.2 * s, 0.14 * s, Math.sin(a) * 0.2 * s], [Math.cos(a + 0.4) * 0.12 * s, 0.1 * s, Math.sin(a + 0.4) * 0.12 * s]), mat('fern', { side: 'double' }), { pos: [x, 0, z] }); }
  put(limb([[0.25, 0, -0.25], [0.28, 0.8, -0.22], [0.22, 1.6, -0.2]], 0.04, 0.015, 5, 3), mat('bark'));
  for (const [x, y, z, s] of [[0.22, 1.65, -0.2, 0.35], [0.4, 1.4, -0.1, 0.25], [0.05, 1.45, -0.35, 0.25]]) put(rock(s, s * 0.75, s, { detail: 0 }), mat('leaf'), { pos: [x, y, z] });
  // ---- the hunters' things: a windbreak of hides laced between two left ribs, the trophy frame, fire, block
  put(quad([-0.72, 0.85, 0.55], [-0.5, 0.88, 0.58], [-0.48, 0.1, 0.78], [-0.72, 0.1, 0.76]), team());
  put(quad([-0.95, 0.75, 0.5], [-0.74, 0.82, 0.55], [-0.74, 0.1, 0.76], [-0.95, 0.1, 0.72]), mat('hide', { side: 'double' }));
  for (const x of [-1.25, -0.85]) put(pole([x, 0, 1.05], [x, 0.95, 1.05], 0.025), mat('wood'));
  put(pole([-1.3, 0.92, 1.05], [-0.8, 0.92, 1.05], 0.02), mat('wood'));
  for (const s of [-1, 1]) put(limb([[-1.12, 0.92, 1.07], [-1.12 + s * 0.1, 1.08, 1.08], [-1.12 + s * 0.17, 1.22, 1.05]], 0.012, 0.007, 4, 2), bone);
  put(slab(0.09, 0.08, 0.15, { rough: 0.02 }), bone, { pos: [-0.97, 0.75, 1.1], rot: [0.5, 0, 0] });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; put(rock(0.05, 0.04, 0.05, { detail: 0 }), mat('stone'), { pos: [-0.45 + Math.cos(a) * 0.14, 0.03, 1.12 + Math.sin(a) * 0.14] }); }
  put(new T.ConeGeometry(0.07, 0.14, 5).translate(0, 0.07, 0), glow(0xff8a30, 0.8, 2.2), { pos: [-0.45, 0.01, 1.12] });
  put(new T.CylinderGeometry(0.14, 0.16, 0.26, 7).translate(0, 0.13, 0), mat('barkL'), { pos: [0.3, 0, 1.12] });
}
