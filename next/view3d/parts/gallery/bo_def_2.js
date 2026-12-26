// Ground defence block-out 2: the thornbow. A root-bound standing block of stone; from behind it rises one living
// bough that splits into a great bow (1.3 across), its string a twisted vine drawn back by tendrils, a spear-length
// thorn nocked on it. The bow and its bough turn on the stone to aim; you see it draw and loose.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = Object.assign(boMeta('bo_def_2', 'Ground defence, block-out 2 (thornbow)', 2, 1.6), { aim: [{ bone: 'bow', share: 1 }] });
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 32), { put, mat, rock, slab, limb, pole, quad, patch, team, T } = k;
  K.bone('b'); K.bone('bow', { pos: [0, 0.5, 0] });
  // ---- the stone base, gripped by roots
  put(slab(0.8, 0.5, 0.7, { y0: 0, seed: 3, rough: 0.08 }), mat('rock'));
  put(slab(0.5, 0.12, 0.45, { y0: 0.48, seed: 4, rough: 0.05 }), mat('rockL'));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.2; put(limb([[Math.cos(a) * 0.15, 0.6, Math.sin(a) * 0.15], [Math.cos(a) * 0.42, 0.42, Math.sin(a) * 0.38], [Math.cos(a) * 0.5, 0.12, Math.sin(a) * 0.45], [Math.cos(a) * 0.68, 0.0, Math.sin(a) * 0.6]], 0.05, 0.02, 4, 4), mat('bark')); }
  // ---- the bough: up from the stone's back, then forward into the bow's grip
  put(limb([[0, 0.08, -0.12], [0, 0.4, -0.3], [0, 0.65, -0.12], [0, 0.6, 0.12]], 0.12, 0.09, 6, 5), mat('bark'), { bone: 'bow', pos: [0, -0.5, 0] });
  // the bow: two limbs from the grip, recurved at the tips, its belly facing forward (+z)
  for (const s of [-1, 1]) put(limb([[0, 0.12, 0.14], [s * 0.3, 0.2, 0.1], [s * 0.55, 0.3, -0.02], [s * 0.68, 0.38, 0.02]], 0.07, 0.025, 5, 6), mat('barkL'), { bone: 'bow' });
  // the vine string drawn back to the nock, and the tendrils that hold it
  for (const s of [-1, 1]) put(pole([s * 0.67, 0.38, 0.0], [0, 0.14, -0.32], 0.012, 3), mat('vine'), { bone: 'bow' });
  for (const s of [-1, 1]) put(limb([[s * 0.08, 0.05, -0.05], [s * 0.1, 0.06, -0.22], [0, 0.14, -0.32]], 0.02, 0.01, 3, 3), mat('vine'), { bone: 'bow' });
  // the thorn: a spear-length shaft of wood with a hooked black head, nocked on the string
  put(pole([0, 0.15, -0.34], [0, 0.15, 0.62], 0.018, 4), mat('wood'), { bone: 'bow' });
  put(new T.ConeGeometry(0.045, 0.2, 5).rotateX(PI / 2), mat('thorn'), { bone: 'bow', pos: [0, 0.15, 0.72] });
  // the owner's colour: a dyed cloth wound round the grip, its ends hanging
  put(new T.CylinderGeometry(0.1, 0.1, 0.12, 7), team(), { bone: 'bow', pos: [0, 0.1, 0.13] });
  put(quad([0.05, 0.06, 0.16], [0.12, 0.06, 0.16], [0.16, -0.3, 0.22], [0.08, -0.3, 0.2]), team(), { bone: 'bow' });
  put(patch(0.55), mat('earth'), { pos: [0, 0.006, 0] });
  for (const [x, z] of [[-0.6, 0.4], [0.62, -0.38]]) for (let f = 0; f < 4; f++) { const a = f / 4 * TAU + x; put(quad([0, 0, 0], [Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a) * 0.18, 0.12, Math.sin(a) * 0.18], [Math.cos(a + 0.4) * 0.11, 0.09, Math.sin(a + 0.4) * 0.11]), mat('fern', { side: 'double' }), { pos: [x, 0, z] }); }
}
