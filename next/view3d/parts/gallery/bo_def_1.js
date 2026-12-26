// Ground defence block-out 1: the hunters' hide. A tall dead tree, its top broken off, with a woven wattle platform
// braced round it at 1.0 (above a man's head), a hide awning over it, a pole ladder; two Court archers on the
// platform loosing heavy thorn-headed arrows. The platform (and the archers on it) turn to aim.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = Object.assign(boMeta('bo_def_1', 'Ground defence, block-out 1 (hunters\' hide)', 2, 2.0), { aim: [{ bone: 'deck', share: 1 }] });
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 31), { put, mat, rock, slab, limb, pole, quad, patch, team, figure, T } = k;
  K.bone('b'); K.bone('deck', { pos: [0, 1.0, 0] });
  // ---- the dead tree: roots splayed on the ground, the trunk, the broken top, two dead limbs
  put(limb([[0, 0, 0], [0.03, 0.8, 0.02], [-0.02, 1.5, 0], [0.02, 1.75, -0.02]], 0.2, 0.12, 7, 4), mat('dead'));
  put(new T.ConeGeometry(0.12, 0.22, 5).translate(0, 0.11, 0), mat('dead'), { pos: [0.02, 1.75, -0.02], rot: [0.3, 0, 0.2] });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; put(limb([[Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12], [Math.cos(a) * 0.35, 0.06, Math.sin(a) * 0.35], [Math.cos(a) * 0.55, 0.01, Math.sin(a) * 0.55]], 0.06, 0.02, 4, 3), mat('dead')); }
  put(limb([[0, 1.35, 0], [-0.35, 1.6, -0.1], [-0.5, 1.75, -0.15]], 0.05, 0.02, 4, 2), mat('dead'));
  put(limb([[0, 1.55, 0], [0.3, 1.8, 0.1]], 0.04, 0.015, 4, 1), mat('dead'));
  // ---- the platform: woven floor, a low wattle parapet, braces down to the trunk; it turns to aim
  put(new T.CylinderGeometry(0.48, 0.46, 0.06, 9), mat('wood'), { bone: 'deck' });
  put(new T.CylinderGeometry(0.47, 0.47, 0.2, 9, 1, true).translate(0, 0.13, 0), mat('straw', { side: 'double' }), { bone: 'deck' });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.3; put(pole([Math.cos(a) * 0.42, -0.02, Math.sin(a) * 0.42], [Math.cos(a) * 0.15, -0.4, Math.sin(a) * 0.15], 0.02, 4), mat('wood'), { bone: 'deck' }); }
  // the awning: two poles at the back and a hide sloping forward over the archers (the owner's colour)
  for (const x of [-0.35, 0.35]) put(pole([x, 0.03, -0.3], [x, 0.95, -0.32], 0.02, 4), mat('wood'), { bone: 'deck' });
  put(quad([-0.48, 0.95, -0.4], [0.48, 0.95, -0.4], [0.5, 0.72, 0.35], [-0.5, 0.72, 0.35]), team(), { bone: 'deck' });
  // two archers: one drawing, one nocking; cloaks in hide, a heavy bow each, a thorn-headed arrow
  for (const [x, z, draw] of [[-0.18, 0.12, 1], [0.2, 0.05, 0]]) {
    for (const g of figure()) put(g, mat('figure'), { bone: 'deck', pos: [x, 0.03, z] });
    put(limb([[x + 0.12, 0.25, z + 0.18], [x + 0.16, 0.5, z + 0.26], [x + 0.12, 0.75, z + 0.18]], 0.012, 0.012, 3, 3), mat('wood'), { bone: 'deck' });
    if (draw) { put(pole([x + 0.05, 0.5, z - 0.08], [x + 0.17, 0.5, z + 0.5], 0.008, 3), mat('wood'), { bone: 'deck' }); put(new T.ConeGeometry(0.025, 0.08, 4).rotateX(PI / 2), mat('thorn'), { bone: 'deck', pos: [x + 0.17, 0.5, z + 0.54] }); }
  }
  // ---- a pole ladder up the trunk, a quiver of spare arrows and a few rocks at the foot
  for (const s of [-1, 1]) put(pole([0.32 + s * 0.08, 0, 0.3], [0.2 + s * 0.08, 1.0, 0.18], 0.015, 4), mat('wood'));
  for (let i = 1; i < 5; i++) { const t = i / 5; put(pole([0.24 + 0.12 * (1 - t), t, 0.3 - 0.12 * t], [0.4 - 0.12 * t, t, 0.3 - 0.12 * t], 0.01, 3), mat('wood')); }
  for (const [x, z, s] of [[-0.55, 0.35, 0.12], [0.5, -0.45, 0.15], [-0.4, -0.55, 0.1]]) put(slab(s * 1.4, s, s * 1.1, { y0: 0 }), mat('rock'), { pos: [x, 0, z] });
  put(patch(0.5), mat('earth'), { pos: [0, 0.006, 0] });
}
