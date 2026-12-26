// Primal Den block-out A: the hollow trunk. A giant's trunk, long fallen and hollowed by rot, lies from the back
// right to the front left; its broken end is the lair's mouth (1.0 across, a person stoops to enter), the earth in
// front worn bare, the bark round it scored by claws. Before it a midden of real-sized bones; a pole frame hung with
// antlers and boar skulls; hides stretched on racks; the hunters' fire with the butchering block beside it, where the
// research happens.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_den_a', 'Primal Den, block-out A (hollow trunk)', 3, 1.4);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 21), { put, mat, rock, slab, limb, pole, quad, patch, strip, team, glow, T } = k;
  K.bone('b');
  const E = [-0.5, 0.5, 0.35], B = [0.95, 0.46, -0.85], R0 = 0.56, dir = [B[0] - E[0], 0, B[2] - E[2]], len = Math.hypot(dir[0], dir[2]), yaw = Math.atan2(-dir[2], dir[0]);
  // ---- the trunk: an open tube, bark outside, rotten dark inside; the far end broken and closed by its stump
  const tube = (r, m, open) => put(new T.CylinderGeometry(r, r * 1.05, len, 10, 2, open).rotateZ(PI / 2).rotateY(yaw), m, { pos: [(E[0] + B[0]) / 2, (E[1] + B[1]) / 2, (E[2] + B[2]) / 2] });
  tube(R0, mat('bark', { side: 'double' }), true);
  tube(R0 * 0.8, mat('cave', { side: 'double' }), true);
  put(new T.CircleGeometry(R0 * 0.85, 8).rotateY(yaw - PI / 2), mat('cave'), { pos: [B[0] - dir[0] / len * 0.05, B[1], B[2] - dir[2] / len * 0.05] });
  put(new T.CircleGeometry(R0, 8).rotateY(yaw + PI / 2), mat('dead'), { pos: [B[0] + dir[0] / len * 0.01, B[1], B[2] + dir[2] / len * 0.01] });
  // the mouth's ragged rim: splinters of the shell standing out round the broken end
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, u = [Math.cos(a), Math.sin(a)], s = [-dir[2] / len, dir[0] / len];
    const p = [E[0] + s[0] * u[0] * R0 * 0.92, E[1] + u[1] * R0 * 0.92, E[2] + s[1] * u[0] * R0 * 0.92];
    if (p[1] > 0.05) put(new T.ConeGeometry(0.06, 0.18 + k.hash(i, 2) * 0.12, 3).rotateZ(PI / 2).rotateY(yaw + PI), mat('dead'), { pos: [p[0] - dir[0] / len * 0.06, p[1], p[2] - dir[2] / len * 0.06] }); }
  // claw scores on the bark by the mouth
  for (let i = 0; i < 4; i++) { const x = E[0] + 0.25 + i * 0.05, z = E[2] - 0.05 + i * 0.03; put(quad([x, 0.85, z + 0.33], [x + 0.02, 0.86, z + 0.33], [x + 0.06, 0.55, z + 0.47], [x + 0.04, 0.55, z + 0.47]), mat('cave', { side: 'double' })); }
  // branch stubs and a broken limb on the trunk's top
  put(limb([[0.2, 0.95, -0.3], [0.35, 1.3, -0.2], [0.42, 1.45, -0.05]], 0.09, 0.04, 5, 2), mat('dead'));
  put(limb([[0.6, 0.9, -0.6], [0.75, 1.1, -0.85]], 0.07, 0.05, 5, 1), mat('dead'));
  put(rock(0.5, 0.05, 0.22, { detail: 0, rough: 0.3 }), mat('moss'), { pos: [0.4, 1.0, -0.42], rot: [0, yaw, 0.1] });
  // ---- the worn earth before the mouth and the path out
  put(patch(0.55, { sx: 1.2, sz: 0.9 }), mat('mud'), { pos: [-0.62, 0.008, 0.65] });
  put(strip([[-0.65, 0.8], [-0.55, 1.05], [-0.4, 1.3]], 0.5), mat('path'), { pos: [0, 0.006, 0] });
  // ---- the bone midden: a low heap of bones, a skull or two on it, more scattered round
  put(rock(0.34, 0.12, 0.26, { detail: 1, rough: 0.8 }), mat('boneD'), { pos: [0.22, 0.0, 0.62] });
  for (let i = 0; i < 16; i++) { const a = k.hash(i, 5) * TAU, d = 0.05 + k.hash(i, 6) * 0.42, l = 0.1 + k.hash(i, 7) * 0.14;
    put(pole([0, 0, 0], [Math.cos(a + 1) * l, 0.02, Math.sin(a + 1) * l], 0.014, 4), mat('bone'), { pos: [0.22 + Math.cos(a) * d, d < 0.25 ? 0.1 - d * 0.3 : 0.015, 0.62 + Math.sin(a) * d * 0.8] }); }
  for (const [x, z] of [[0.15, 0.55], [0.4, 0.75]]) put(slab(0.12, 0.08, 0.16, { y0: 0.06, rough: 0.03 }), mat('bone'), { pos: [x, 0, z], rot: [0, x * 5, 0] });
  // ---- the trophy frame: two poles and a bar, antlers and boar skulls hung on it
  for (const x of [0.75, 1.2]) put(pole([x, 0, 0.35], [x, 0.95, 0.35], 0.03), mat('wood'));
  put(pole([0.7, 0.92, 0.35], [1.25, 0.92, 0.35], 0.025), mat('wood'));
  for (const [x, kind] of [[0.84, 'skull'], [0.98, 'antler'], [1.12, 'skull']]) {
    if (kind === 'skull') { put(pole([x, 0.92, 0.37], [x, 0.78, 0.37], 0.006, 3), mat('wood')); put(slab(0.1, 0.09, 0.15, { rough: 0.02 }), mat('bone'), { pos: [x, 0.72, 0.4], rot: [0.5, 0, 0] }); }
    else for (const s of [-1, 1]) put(limb([[x, 0.92, 0.37], [x + s * 0.12, 1.08, 0.38], [x + s * 0.2, 1.22, 0.36]], 0.015, 0.008, 4, 2), mat('bone'));
  }
  // ---- hide racks: an A-frame with a stretched hide (team paint) and a second plain one
  for (const [x, z, m] of [[-1.05, -0.25, 'team'], [-0.9, -0.75, 'hide']]) {
    for (const s of [-1, 1]) put(pole([x + s * 0.26, 0, z], [x + s * 0.24, 0.7, z], 0.02), mat('wood'));
    put(quad([x - 0.22, 0.64, z + 0.02], [x + 0.22, 0.64, z + 0.02], [x + 0.2, 0.12, z + 0.04], [x - 0.2, 0.12, z + 0.04]), m === 'team' ? team() : mat('hide', { side: 'double' }));
  }
  // ---- the hunters' fire: a ring of stones, embers, the butchering block (a stump with a cleaver in it) beside it
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put(rock(0.06, 0.05, 0.06, { detail: 0 }), mat('stone'), { pos: [0.6 + Math.cos(a) * 0.16, 0.03, 1.05 + Math.sin(a) * 0.16] }); }
  put(patch(0.12), mat('ash'), { pos: [0.6, 0.012, 1.05] });
  put(new T.ConeGeometry(0.08, 0.16, 5).translate(0, 0.08, 0), glow(0xff8a30, 0.8, 2.2), { pos: [0.6, 0.01, 1.05] });
  put(new T.CylinderGeometry(0.15, 0.17, 0.3, 7).translate(0, 0.15, 0), mat('barkL'), { pos: [0.98, 0, 0.92] });
  put(slab(0.16, 0.1, 0.03, { rough: 0.01 }), K.M.custom({ name: 'bo.iron', color: 0x5a5c60, rough: 0.5, metal: 0.6 }), { pos: [0.98, 0.34, 0.92], rot: [0, 0.4, 0.2] });
  put(slab(0.26, 0.08, 0.14, { y0: 0.3 }), mat('hideD'), { pos: [0.95, 0, 0.85], rot: [0, 0.8, 0] });
}
