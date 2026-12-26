// Colossus Gantry (neutral: the Cinderworks, co-op mission 2): The great gantry where the Combine rivets
// its Colossus together, the mission's clock in the world: a cradle of scorched flagstones with cradle rails and a
// dark ramp at the front where the machine walks out; two lattice towers either side (to 4.2, see-through), a
// travelling crane on girders between their heads with its trolley and hook, chains hanging; scaffold decks on
// trestles, plate stacks along the sides, forges glowing at the towers' feet, the winding-engine house at the back.
// The Combine's slag-grey iron with fixed orange paint on the crane's girder face (the building is neutral). The
// Colossus in the cradle is meant to be drawn by the engine through a socket (`cradle`) with the Colossus's own
// stage, as for a building's cradle. `work`: the trolley runs to and fro, the hook rises and falls.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2, R = 3.8, TX = 3.2, TH = 4.2;

export const meta = {
  id: 'gantry', name: 'Colossus Gantry', kind: 'building', faction: 'neutral', class: 'building-huge', size: 8, radius: 3.85, height: 4.4,
  clips: { idle: { dur: 8, loop: true, fps: 10 }, work: { dur: 8, loop: true, fps: 15 } },
};

export function pose(P, clip, phase, o) {
  const B = P.B, a = phase * TAU;
  if (clip === 'work') { B.trolley.position.x += 1.8 * Math.sin(a); B.hook.position.y += 0.8 * Math.sin(a * 2); B.bridge.position.z += 0.8 * Math.sin(a * 0.5); }
  B.hook.rotation.z = 0.03 * Math.sin(a * 3);
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const iron = M.plate({ color: 0x4e4c49, metal: 0.4, rough: 0.75 }), orange = M.paint(0xb05a24, { team: 0 }), ember = M.glow(0xff6a20, 2, { night: 4, flicker: 0.6 });
  const flag = M.stone({ color: 0x8a8478, rough: 0.95 });
  K.bone('base');
  K.bone('bridge', { parent: 'base', pos: [0, TH, 0] });
  K.bone('trolley', { parent: 'bridge', pos: [0, -0.1, 0] });
  K.bone('hook', { parent: 'trolley', pos: [0, -1.5, 0] });
  K.socket('cradle', { bone: 'base', pos: [0, 0.06, 0] });
  const Bs = C.part(K, 'base', {}, 'base'), Br = C.part(K, 'bridge', {}, 'br'), Tr = C.part(K, 'trolley', {}, 'tr'), Hk = C.part(K, 'hook', {}, 'hk');
  const add = (P, g, mat, t) => P.add(g, mat, { uv: false, ...t }), P_STONE = (P, g, mat, t) => P.add(g, mat, { uv: 1.2, ...t });
  // the cradle floor, its rails, the ramp out at the front
  // a yard of worn flagstones; over the cradle a deck of timber planking on sleepers (the colours of the boards
  // vary, a few gaps between), the two crane rails on it, and the yard's clutter: crates, barrels, a coil of chain,
  // plates waiting to be riveted on, a brazier
  P_STONE(Bs, C.cbox(K, 2 * R - 0.2, 0.06, 2 * R - 0.2, 0), flag, { pos: [0, 0.03, 0] });
  const planks = [m.wood, m.woodDark, M.wood ? M.wood({ color: 0x8a6a48 }) : m.wood];
  const np = L2 ? 4 : 11;
  for (let i = 0; i < np; i++) { const w = 3.2 / np; add(Bs, C.cbox(K, w - (L2 ? 0 : 0.025), 0.05, 5.2, 0), planks[i % 3], { pos: [-1.6 + (i + 0.5) * w, 0.085, -0.2] }); }
  if (!L2) for (let k = 0; k < 9; k++) add(Bs, C.cbox(K, 3.5, 0.04, 0.16, 0), m.woodDark, { pos: [0, 0.05, -2.6 + k * 0.6] });
  for (const sd of [1, -1]) { add(Bs, C.cbox(K, 0.1, 0.07, 5.2, 0), m.steel, { pos: [sd * 1.2, 0.145, -0.2] }); if (!L2) add(Bs, C.cbox(K, 0.16, 0.02, 5.2, 0), m.dark, { pos: [sd * 1.2, 0.115, -0.2] }); }
  if (!L2) {
    for (const [x, z, sz, a] of [[2.0, 2.9, 0.4, 0.2], [2.45, 2.75, 0.3, -0.3], [2.2, 3.25, 0.32, 0.6], [-2.6, 0.2, 0.36, 0.1], [-2.3, 0.7, 0.28, -0.4]]) add(Bs, C.cbox(K, sz, sz, sz, 0), m.wood, { pos: [x, 0.06 + sz / 2, z], rot: [0, a, 0] });
    for (const [x, z] of [[-2.3, 2.7], [-2.6, 2.95], [-2.15, 3.1], [2.6, -0.4]]) add(Bs, K.cyl(0.13, 0.12, 0.36, seg(10, 5)), M.wood ? M.wood({ color: 0x6a4a30 }) : m.woodDark, { pos: [x, 0.24, z] });
    add(Bs, new THREE.TorusGeometry(0.22, 0.05, 4, seg(14, 6)), m.dark, { rot: [PI / 2, 0, 0], pos: [-1.0, 0.13, 2.95] });
    add(Bs, new THREE.TorusGeometry(0.13, 0.05, 4, seg(10, 5)), m.dark, { rot: [PI / 2, 0, 0], pos: [-1.0, 0.22, 2.95] });
    for (let i = 0; i < 5; i++) add(Bs, C.cbox(K, 0.9, 0.04, 0.6, 0), i % 2 ? iron : M.plate({ color: 0x6a3a22, metal: 0.25, rough: 0.85 }), { pos: [-2.4, 0.08 + i * 0.045, -2.2], rot: [0, 0.1 * i, 0] });
    add(Bs, K.cyl(0.16, 0.1, 0.3, seg(10, 5)), iron, { pos: [1.9, 0.21, 0.4] }); add(Bs, K.cyl(0.14, 0.14, 0.02, seg(10, 5)), ember, { pos: [1.9, 0.37, 0.4] });
  }
  add(Bs, C.hull(THREE, [[1.6, 0.06, 2.6], [-1.6, 0.06, 2.6], [1.6, 0.0, 3.75], [-1.6, 0.0, 3.75], [1.6, 0.0, 2.6], [-1.6, 0.0, 2.6]]), m.dark, {});
  // two lattice towers (four legs each, girts and diagonals), the girders between their heads (runway for the bridge)
  for (const sx of [1, -1]) {
    const cx = sx * TX;
    for (const [dx, dz] of [[0.35, 1.6], [-0.35, 1.6], [0.35, -1.6], [-0.35, -1.6]]) Bs.rod([cx + dx, 0.06, dz], [cx + dx, TH, dz], 0.05, iron, { seg: 4 });
    const ys = L2 ? [0.06, 2.1, TH] : [0.06, 0.9, 1.75, 2.6, 3.45, TH];
    for (const y of ys) for (const dz of [1.6, -1.6]) Bs.rod([cx - 0.35, y, dz], [cx + 0.35, y, dz], 0.025, iron, { seg: 3 });
    if (!L2) for (let i = 0; i < ys.length - 1; i++) for (const dz of [1.6, -1.6]) Bs.rod([cx - 0.35, ys[i], dz], [cx + 0.35, ys[i + 1], dz], 0.015, iron, { seg: 3 });
    for (const dx of [0.35, -0.35]) Bs.rod([cx + dx, TH, 1.6], [cx + dx, TH, -1.6], 0.06, iron, { seg: 4 });
    add(Bs, C.cbox(K, 0.6, 0.3, 0.6, 0), m.fieldstone, { pos: [cx, 0.15, 2.2] });
    add(Bs, C.cbox(K, 0.3, 0.02, 0.3, 0), ember, { pos: [cx, 0.31, 2.2] });
    // plate stacks along the side
    for (let i = 0; i < 4; i++) add(Bs, C.cbox(K, 0.8, 0.05, 0.6, 0), iron, { pos: [sx * 2.3, 0.08 + i * 0.05, -1.4] });
  }
  // the crane bridge (painted face), trolley, falls and hook
  add(Br, C.cbox(K, 2 * TX + 0.8, 0.35, 0.3, 0), iron, {});
  add(Br, C.cbox(K, 2 * TX + 0.8, 0.12, 0.01, 0), orange, { pos: [0, 0.05, 0.155] });
  add(Tr, C.cbox(K, 0.5, 0.3, 0.6, 0), iron, {});
  for (const sd of [1, -1]) Tr.rod([sd * 0.08, -0.15, 0], [sd * 0.08, -1.45, 0], 0.012, m.dark, { seg: 3 });
  add(Hk, C.cbox(K, 0.25, 0.2, 0.12, 0), m.dark, {});
  add(Hk, K.cyl(0.07, 0.07, 0.03, seg(10, 5), true), m.dark, { rot: [PI / 2, 0, 0], pos: [0, -0.18, 0] });
  // chains hanging from the girders; the winding-engine house at the back
  if (!L2) for (const x of [-1.2, 1.2]) Bs.rod([x, TH - 0.2, -1.2], [x, 1.6, -1.2], 0.02, m.dark, { seg: 3 });
  add(Bs, C.cbox(K, 2.0, 1.1, 0.9, 0), M.brick ? M.brick({ color: 0x5a4038 }) : m.brick, { pos: [0, 0.55, -3.2] });
  add(Bs, K.cyl(0.12, 0.14, 1.4, seg(10, 5)), m.dark, { pos: [0.6, 1.8, -3.3] });
  K.light({ bone: 'base', pos: [TX, 0.5, 2.2], color: 0xff6a20, size: 1, day: 0.1, night: 1, flicker: 0.6 });
  K.light({ bone: 'base', pos: [-TX, 0.5, 2.2], color: 0xff6a20, size: 1, day: 0.1, night: 1, flicker: 0.6 });
  K.emit('smoke', { bone: 'base', pos: [0.6, 2.6, -3.3], rate: 2, life: 3, size: [0.2, 0.8], color: 0x1e1a18 });
  K.emit('sparks', { bone: 'base', pos: [0, 1.5, 0], rate: { work: 5 }, life: 0.6, size: [0.02, 0.02] });
}
