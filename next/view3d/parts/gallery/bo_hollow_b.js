// Brood Hollow block-out B: the hollow under a fallen giant's root plate. An old tree has come down towards the back
// left; its root plate stands up on end at the front right, a wall of earth and torn roots taller than two people,
// leaning a little over the pit its roots tore out of the ground. The pit, roofed by the plate's overhang and roots, is
// the den, opening towards the camera, with bedding and bones in it; the beaten path leads out of it; six scrapes lie
// in the lee of the trunk; hides dry on a frame; the keeper's lean-to uses the trunk as its back wall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_hollow_b', 'Brood Hollow, block-out B (root-plate hollow)', 3, 1.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 12), { put, mat, rock, slab, limb, pole, quad, patch, strip, team, T } = k;
  K.bone('b');
  const P = [0.32, 0.78, -0.02], dt = [-0.86, 0, -0.5], at = (s, y) => [P[0] + dt[0] * s, y, P[2] + dt[2] * s];
  // ---- the trunk: from the plate down to the ground, broken off at the back left
  put(limb([at(0.12, 0.62), at(0.8, 0.42), at(1.5, 0.34), at(1.78, 0.32)], 0.34, 0.3, 7, 4), mat('bark'));
  put(new T.CylinderGeometry(0.3, 0.3, 0.04, 7).rotateZ(PI / 2).rotateY(Math.atan2(0.5, -0.86)), mat('dead'), { pos: at(1.8, 0.32) });
  put(limb([at(1.0, 0.6), [at(1.0, 0)[0] - 0.1, 1.05, at(1.0, 0)[2] - 0.25]], 0.07, 0.03, 5, 1), mat('dead'));
  put(limb([at(1.4, 0.55), [at(1.4, 0)[0] + 0.15, 0.95, at(1.4, 0)[2] + 0.25]], 0.06, 0.02, 5, 1), mat('dead'));
  // ---- the root plate: a disc of earth and roots on end, facing the pit
  const plate = new T.CylinderGeometry(0.8, 0.86, 0.3, 9, 1).rotateZ(PI / 2).rotateY(Math.atan2(0.5, -0.86));
  { const Q = plate.attributes.position; for (let i = 0; i < Q.count; i++) { const n = k.hash(i, 3) - 0.5; Q.setXYZ(i, Q.getX(i) * (1 + n * 0.18), Q.getY(i) * (1 + n * 0.12), Q.getZ(i) * (1 + n * 0.18)); } }
  put(plate, mat('earth'), { pos: [P[0] + 0.02, P[1], P[2] + 0.01], rot: [0, 0, 0] });
  // torn roots on the pit face, spread across the plate and drooping, some trailing to the ground
  const out = [-dt[0], 0, -dt[2]], side = [-dt[2], 0, dt[0]];
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, r = 0.55 + k.hash(i, 4) * 0.2, sx = Math.cos(a) * r, sy = Math.sin(a) * r * 0.95;
    const p0 = [P[0] + side[0] * sx * 0.5 + out[0] * 0.16, P[1] + sy * 0.5, P[2] + side[2] * sx * 0.5 + out[2] * 0.16];
    const p1 = [P[0] + side[0] * sx * 1.05 + out[0] * 0.3, Math.max(0.05, P[1] + sy * 1.05 - 0.1), P[2] + side[2] * sx * 1.05 + out[2] * 0.3];
    put(limb([p0, p1, [p1[0] + out[0] * 0.15, Math.max(0.02, p1[1] - 0.25), p1[2] + out[2] * 0.15]], 0.045, 0.015, 4, 3), mat('barkL')); }
  // stones held in the plate
  for (const [u, v] of [[0.3, 0.2], [-0.35, -0.25], [0.1, -0.5], [-0.2, 0.45]]) put(rock(0.09, 0.07, 0.08, { detail: 0 }), mat('rock'), { pos: [P[0] + side[0] * u + out[0] * 0.17, P[1] + v, P[2] + side[2] * u + out[2] * 0.17] });
  // ---- the pit under the overhang: dark under the plate, raw earth round it, an earth bank thrown up at its rim
  const pc = [P[0] + out[0] * 0.5, 0, P[2] + out[2] * 0.5];
  put(patch(0.52, { sx: 1.1, sz: 0.9 }), mat('mud'), { pos: [pc[0], 0.01, pc[2]] });
  put(patch(0.32, { sx: 1.2, sz: 0.8 }), mat('cave'), { pos: [P[0] + out[0] * 0.3, 0.014, P[2] + out[2] * 0.3] });
  put(slab(0.6, 0.44, 0.34, { y0: 0, seed: 3, rough: 0.12 }), mat('cave'), { pos: [P[0] + out[0] * 0.24, 0, P[2] + out[2] * 0.24], rot: [0, Math.atan2(0.5, -0.86), 0] });
  for (let i = 0; i < 7; i++) { const a = -1.1 + i / 6 * 2.6, r = 0.6; put(rock(0.16, 0.08, 0.12, { detail: 0, rough: 0.4 }), mat('earth'), { pos: [pc[0] + Math.cos(a) * r * 0.9, 0.03, pc[2] + Math.sin(a) * r * 0.9] }); }
  put(patch(0.18, { sx: 1.3, sz: 0.8 }), mat('straw'), { pos: [P[0] + out[0] * 0.38, 0.02, P[2] + out[2] * 0.38] });
  for (let i = 0; i < 5; i++) { const a = i * 1.9; put(pole([0, 0, 0], [Math.cos(a) * 0.12, 0.01, Math.sin(a) * 0.12], 0.012, 4), mat('bone'), { pos: [pc[0] - 0.05 + i * 0.05, 0.02, pc[2] + 0.12] }); }
  // ---- the path out to the camera's edge
  put(strip([[pc[0], pc[2] + 0.3], [0.62, 0.75], [0.5, 1.05], [0.42, 1.3]], 0.4), mat('path'), { pos: [0, 0.008, 0] });
  // ---- six scrapes in the trunk's lee (the charges)
  for (let i = 0; i < 6; i++) { const x = -0.62 + (i % 3) * 0.22 + Math.floor(i / 3) * 0.1, z = 0.18 + Math.floor(i / 3) * 0.24 - (i % 3) * 0.1;
    put(new T.TorusGeometry(0.075, 0.025, 3, 7).rotateX(PI / 2), mat('straw'), { pos: [x, 0.02, z] });
    put(new T.SphereGeometry(0.055, 6, 3), mat('hideD'), { pos: [x, 0.035, z], scale: [1, 0.6, 1.2] }); }
  // ---- ferns and moss along the trunk, moss on the plate's top
  for (const [x, z, s] of [[-0.15, -0.05, 1], [-1.0, -0.35, 0.8], [0.95, -0.4, 0.9], [1.05, 0.55, 0.8]]) for (let f = 0; f < 4; f++) { const a = f / 4 * TAU + x; put(quad([0, 0, 0], [Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a) * 0.2 * s, 0.14 * s, Math.sin(a) * 0.2 * s], [Math.cos(a + 0.4) * 0.12 * s, 0.1 * s, Math.sin(a + 0.4) * 0.12 * s]), mat('fern', { side: 'double' }), { pos: [x, 0, z] }); }
  put(rock(0.5, 0.06, 0.2, { detail: 0, rough: 0.3 }), mat('moss'), { pos: [P[0], P[1] + 0.82, P[2]], rot: [0, Math.atan2(0.5, -0.86) + PI / 2, 0] });
  put(rock(0.4, 0.05, 0.16, { detail: 0, rough: 0.3 }), mat('moss'), { pos: at(1.0, 0.86), rot: [0, Math.atan2(0.5, -0.86), 0] });
  // ---- hides on a frame
  for (const x of [-1.2, -0.72]) put(pole([x, 0, 0.92], [x, 0.62, 0.92], 0.022), mat('wood'));
  put(pole([-1.25, 0.6, 0.92], [-0.67, 0.6, 0.92], 0.018), mat('wood'));
  put(quad([-1.15, 0.58, 0.94], [-0.97, 0.58, 0.94], [-0.99, 0.2, 0.96], [-1.13, 0.22, 0.96]), mat('hide', { side: 'double' }));
  put(quad([-0.95, 0.58, 0.94], [-0.77, 0.58, 0.94], [-0.79, 0.24, 0.96], [-0.93, 0.2, 0.96]), team());
  // ---- the keeper's lean-to against the trunk: poles from the trunk's top down to the ground in front, a hide roof
  const t0 = at(1.25, 0.6), t1 = at(1.7, 0.56);
  for (const t of [t0, t1]) put(pole(t, [t[0] + 0.18, 0, t[2] + 0.62], 0.02), mat('wood'));
  put(quad([t0[0], t0[1] + 0.02, t0[2]], [t1[0], t1[1] + 0.02, t1[2]], [t1[0] + 0.2, 0.02, t1[2] + 0.66], [t0[0] + 0.2, 0.02, t0[2] + 0.66]), mat('hideD', { side: 'double' }));
  put(patch(0.13), mat('ash'), { pos: [-0.55, 0.012, 0.75] });
}
