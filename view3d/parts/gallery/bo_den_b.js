// Primal Den block-out B: the rock cleft. Two great slabs of rock have fallen together against a low scarp, leaving a
// tall dark cleft between them (a person walks in upright); the lair is in there. Bones spill out of it into a
// midden down the slope; a pole frame of antlers and boar skulls stands to one side, hides stretched on racks to the
// other, a dead tree by the mouth scored and stripped by claws, and the hunters' fire with the butchering block.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_den_b', 'Primal Den, block-out B (rock cleft)', 3, 1.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 22), { put, mat, rock, slab, limb, pole, quad, patch, strip, team, glow, T } = k;
  K.bone('b');
  // ---- the scarp behind: a low ridge of ledges
  for (const [x, y, z, w, h, d, m, r] of [[-0.6, 0, -0.85, 1.2, 0.6, 0.6, 'rockD', 0.1], [0.55, 0, -0.9, 1.1, 0.5, 0.55, 'rockD', -0.08], [0, 0.55, -0.95, 1.2, 0.3, 0.4, 'rock', 0.04]])
    put(slab(w, h, d, { y0: y }), mat(m), { pos: [x, 0, z], rot: [0, r, 0] });
  // ---- the two leaning slabs: tall, thick, meeting at the top; the cleft between them dark
  put(slab(0.32, 1.65, 1.1, { seed: 3, rough: 0.06 }), mat('rock'), { pos: [-0.32, 0.72, -0.35], rot: [0, 0.15, -0.3] });
  put(slab(0.32, 1.55, 1.0, { seed: 5, rough: 0.06 }), mat('rockL'), { pos: [0.34, 0.68, -0.4], rot: [0, -0.12, 0.32] });
  put(new T.ConeGeometry(0.42, 1.25, 3).rotateY(PI).translate(0, 0.62, 0), mat('cave'), { pos: [0.0, 0, -0.45], scale: [1, 1, 1.4] });
  put(patch(0.32, { sx: 1, sz: 1.3 }), mat('cave'), { pos: [0, 0.012, -0.05] });
  // boulders at the slabs' feet
  for (const [x, z, s] of [[-0.75, 0.15, 0.2], [0.78, 0.05, 0.24], [-0.6, -0.1, 0.14], [1.05, -0.4, 0.18]]) put(slab(s * 1.4, s, s * 1.2, { y0: 0 }), mat('rockD'), { pos: [x, 0, z], rot: [0, x * 3, 0] });
  // ---- the worn ground out of the cleft and the midden spilling down from it
  put(patch(0.5, { sx: 1.1, sz: 1.0 }), mat('mud'), { pos: [0.05, 0.008, 0.35] });
  put(strip([[0, 0.6], [-0.15, 0.95], [-0.3, 1.3]], 0.45), mat('path'), { pos: [0, 0.006, 0] });
  put(rock(0.36, 0.1, 0.24, { detail: 1, rough: 0.8 }), mat('boneD'), { pos: [0.35, 0, 0.45] });
  for (let i = 0; i < 16; i++) { const a = k.hash(i, 5) * TAU, d = 0.05 + k.hash(i, 6) * 0.45, l = 0.1 + k.hash(i, 7) * 0.14;
    put(pole([0, 0, 0], [Math.cos(a + 1) * l, 0.02, Math.sin(a + 1) * l], 0.014, 4), mat('bone'), { pos: [0.35 + Math.cos(a) * d, d < 0.25 ? 0.08 - d * 0.25 : 0.015, 0.45 + Math.sin(a) * d * 0.8] }); }
  for (const [x, z] of [[0.3, 0.38], [0.55, 0.6]]) put(slab(0.12, 0.08, 0.16, { y0: 0.05, rough: 0.03 }), mat('bone'), { pos: [x, 0, z], rot: [0, x * 5, 0] });
  // ---- the dead tree by the mouth, stripped and clawed
  put(limb([[-0.85, 0, 0.55], [-0.88, 0.7, 0.52], [-0.8, 1.3, 0.5]], 0.11, 0.06, 6, 3), mat('dead'));
  put(limb([[-0.84, 1.0, 0.52], [-1.05, 1.3, 0.6]], 0.04, 0.02, 4, 1), mat('dead'));
  for (let i = 0; i < 3; i++) put(quad([-0.79 + i * 0.03, 0.75, 0.62], [-0.77 + i * 0.03, 0.75, 0.62], [-0.75 + i * 0.03, 0.45, 0.63], [-0.77 + i * 0.03, 0.45, 0.63]), mat('cave', { side: 'double' }));
  // ---- the trophy frame on the right: antlers and boar skulls
  for (const x of [0.75, 1.2]) put(pole([x, 0, 0.75], [x, 0.95, 0.75], 0.03), mat('wood'));
  put(pole([0.7, 0.92, 0.75], [1.25, 0.92, 0.75], 0.025), mat('wood'));
  for (const [x, kind] of [[0.84, 'skull'], [0.98, 'antler'], [1.12, 'skull']]) {
    if (kind === 'skull') { put(pole([x, 0.92, 0.77], [x, 0.78, 0.77], 0.006, 3), mat('wood')); put(slab(0.1, 0.09, 0.15, { rough: 0.02 }), mat('bone'), { pos: [x, 0.72, 0.8], rot: [0.5, 0, 0] }); }
    else for (const s of [-1, 1]) put(limb([[x, 0.92, 0.77], [x + s * 0.12, 1.08, 0.78], [x + s * 0.2, 1.22, 0.76]], 0.015, 0.008, 4, 2), mat('bone'));
  }
  // ---- hide racks on the left
  for (const [x, z, m] of [[-1.05, 0.0, 'team'], [-1.1, -0.45, 'hide']]) {
    for (const s of [-1, 1]) put(pole([x, 0, z + s * 0.24], [x, 0.7, z + s * 0.22], 0.02), mat('wood'));
    put(quad([x + 0.02, 0.64, z - 0.2], [x + 0.02, 0.64, z + 0.2], [x + 0.04, 0.12, z + 0.18], [x + 0.04, 0.12, z - 0.18]), m === 'team' ? team() : mat('hide', { side: 'double' }));
  }
  // ---- the hunters' fire and the butchering block
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put(rock(0.06, 0.05, 0.06, { detail: 0 }), mat('stone'), { pos: [-0.45 + Math.cos(a) * 0.16, 0.03, 0.95 + Math.sin(a) * 0.16] }); }
  put(patch(0.12), mat('ash'), { pos: [-0.45, 0.012, 0.95] });
  put(new T.ConeGeometry(0.08, 0.16, 5).translate(0, 0.08, 0), glow(0xff8a30, 0.8, 2.2), { pos: [-0.45, 0.01, 0.95] });
  put(new T.CylinderGeometry(0.15, 0.17, 0.3, 7).translate(0, 0.15, 0), mat('barkL'), { pos: [0.35, 0, 1.0] });
  put(slab(0.16, 0.1, 0.03, { rough: 0.01 }), K.M.custom({ name: 'bo.iron', color: 0x5a5c60, rough: 0.5, metal: 0.6 }), { pos: [0.35, 0.34, 1.0], rot: [0, 0.4, 0.2] });
}
