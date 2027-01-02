// What a working place leaves lying about, for the Concord's stops seen close (yards.js): goods stacked by a door,
// a water butt, a handcart, a mounting block of crates. Model modules for view3d/rig.js from the Concord parts library,
// in the game's sizes (a crate 0.16 a side; the town draws them at its scale).
import * as C from '../../../view3d/parts/concord.js';
const PI = Math.PI, TAU = PI * 2;
const still = (id, name, h, build) => ({ meta: { id, name, kind: 'building', faction: 'concord', class: 'building-small', size: 1, radius: 0.4, height: h, clips: { idle: { dur: 8, loop: true, frames: 2 } } }, build, pose() {} });
const at = (x, y, z) => ({ bone: 'b', pos: [x, y, z] });

// goods by a door: crates stacked two high, a barrel and one on its side, a sack slumped against them
export const goods = still('goods', 'Goods stacked by a door', 0.3, (K) => {
  K.bone('b'); const m = C.mats(K);
  C.crate(K, at(0, 0, 0), { size: [0.18, 0.13, 0.14] });
  C.crate(K, at(0.01, 0.13, 0.005), { size: [0.16, 0.12, 0.12], rot: [0, 0.2, 0] });
  C.crate(K, at(0.2, 0, 0.03), { size: [0.15, 0.11, 0.13], rot: [0, -0.3, 0] });
  C.barrel(K, at(-0.17, 0, 0.02), { h: 0.17, r: 0.058 });
  C.barrel(K, at(-0.1, 0, 0.17), { h: 0.16, r: 0.055, lying: true, rot: [0, 1.2, 0] });
  const sack = new K.THREE.SphereGeometry(1, 10, 7); sack.scale(0.06, 0.075, 0.05);
  K.mesh(sack, m.canvas, { bone: 'b', pos: [0.13, 0.06, 0.14], rot: [0.3, 0.4, -0.25] });
  K.mesh(new K.THREE.SphereGeometry(0.03, 8, 6), m.canvas, { bone: 'b', pos: [0.15, 0.135, 0.12] });
});
// a water butt under the eaves: an oak barrel on two bricks, its lid half off, a tin dipper hung on its rim, a bucket
export const butt = still('butt', 'Water butt', 0.32, (K) => {
  K.bone('b'); const m = C.mats(K);
  for (const s of [-1, 1]) K.mesh(K.box(0.05, 0.035, 0.1, 0.004), m.brick, { bone: 'b', pos: [s * 0.05, 0.0175, 0] });
  C.barrel(K, at(0, 0.035, 0), { h: 0.25, r: 0.085 });
  K.mesh(K.cyl(0.08, 0.08, 0.012, 16), m.woodDark, { bone: 'b', pos: [0.02, 0.29, 0.01], rot: [0.12, 0, 0.06] });
  K.mesh(K.cyl(0.04, 0.034, 0.07, 12), m.steel, { bone: 'b', pos: [0.15, 0.035, 0.06] });
  K.mesh(new K.THREE.TorusGeometry(0.035, 0.003, 3, 10, PI), m.dark, { bone: 'b', pos: [0.15, 0.07, 0.06], rot: [0, 0.5, 0] });
});
// a handcart left with its shafts down: a plank bed with low sides on two spoked wheels, a sack and a crate in it
export const handcart = still('handcart', 'Handcart', 0.3, (K) => {
  K.bone('b'); const m = C.mats(K), T = K.THREE, tilt = 0.22, R = 0.13;
  // (the bed tips forward onto its shafts: everything on it is placed in the tipped frame)
  const g = (geo, mat, p, r = [0, 0, 0]) => { const M = new T.Matrix4().makeRotationX(tilt).multiply(new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(1, 1, 1)));
    const q = new T.Vector3(), qq = new T.Quaternion(), s = new T.Vector3(); M.decompose(q, qq, s); K.mesh(geo, mat, { bone: 'b', pos: [q.x, q.y + R, q.z], q: qq }); };
  g(K.box(0.34, 0.018, 0.5, 0.003), m.wood, [0, 0.03, 0]);
  for (const s of [-1, 1]) { g(K.box(0.014, 0.07, 0.5, 0.003), m.woodDark, [s * 0.165, 0.07, 0]); g(K.box(0.02, 0.02, 0.5, 0.004), m.woodDark, [s * 0.12, 0.012, 0.42]); }
  g(K.box(0.34, 0.07, 0.014, 0.003), m.woodDark, [0, 0.07, -0.25]);
  for (const s of [-1, 1]) {
    K.mesh(new T.TorusGeometry(R, 0.011, 5, K.lod < 2 ? 20 : 10), m.wood, { bone: 'b', pos: [s * 0.2, R, -0.02], rot: [0, PI / 2, 0] });
    if (K.lod < 2) K.mesh(new T.TorusGeometry(R + 0.004, 0.005, 4, 20), m.dark, { bone: 'b', pos: [s * 0.2, R, -0.02], rot: [0, PI / 2, 0] });
    K.mesh(K.cyl(0.022, 0.022, 0.04, 8), m.woodDark, { bone: 'b', pos: [s * 0.2, R, -0.02], rot: [0, 0, PI / 2] });
    if (K.lod < 2) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; K.mesh(K.box(0.008, R * 2 - 0.02, 0.008, 0), m.wood, { bone: 'b', pos: [s * 0.2, R, -0.02], rot: [a, 0, 0] }); } }
  K.mesh(K.cyl(0.008, 0.008, 0.44, 6), m.dark, { bone: 'b', pos: [0, R, -0.02], rot: [0, 0, PI / 2] });
  const sack = new T.SphereGeometry(1, 10, 7); sack.scale(0.08, 0.05, 0.1); g(sack, m.canvas, [-0.05, 0.08, 0.05], [0, 0.3, 0]);
  C.crate(K, { bone: 'b', pos: [0.07, R + 0.04, -0.12] }, { size: [0.13, 0.09, 0.11], rot: [tilt, 0.3, 0] });
});
