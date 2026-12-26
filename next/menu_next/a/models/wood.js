// What waits in the Court's wood, as model modules for view3d/rig.js from the Court parts library (view3d/parts/
// COURT.md): rune-stones gone green with moss, rings of toadstools whose gills glow, bracket fungi and moss on a
// fallen trunk, a lantern hung from a crook, a cluster of moon crystals. Small things, scattered in their hundreds
// along the edge of the forest and round the Grove, each kind one draw call.
import * as C from '../../../view3d/parts/court.js';
const PI = Math.PI;
const still = (id, name, h, build) => ({ meta: { id, name, kind: 'building', faction: 'court', class: 'building-small', size: 2, radius: 0.6, height: h, clips: { idle: { dur: 4, loop: true, frames: 2 } } }, build, pose() {} });

export const runestone = still('runestone', 'Rune-stone', 0.8, (K) => {
  K.bone('b'); C.runeStone(K, { bone: 'b', h: 0.62, w: 0.26, seed: 7 }); C.mossCushion(K, { bone: 'b', r: 0.2, pos: [0.22, 0, 0.1], seed: 3 });
  C.fieldstone(K, { bone: 'b', size: [0.14, 0.1, 0.12], pos: [-0.25, 0, 0.15], moss: 0.7 });
});
export const menhir = still('menhir', 'Moonstone menhir', 1.0, (K) => {
  K.bone('b'); C.moonstone(K, { bone: 'b', shape: 'menhir', size: [0.26, 0.9, 0.2], runes: true, seed: 11 }); C.fern(K, { bone: 'b', pos: [0.2, 0, 0.12], length: 0.35, seed: 5 });
});
export const toadstools = still('toadstools', 'Toadstool ring', 0.3, (K) => {
  K.bone('b');
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; C.toadstool(K, { bone: 'b', count: 2, height: 0.12 + (i % 3) * 0.05, pos: [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], seed: 40 + i }); }
});
export const fungus = still('fungus', 'Fallen trunk with fungi', 0.5, (K) => {
  K.bone('b');
  C.barkLimb(K, { bone: 'b', path: [[-0.9, 0.12, 0], [-0.2, 0.16, 0.05], [0.6, 0.13, -0.04], [1.0, 0.1, 0]], r: [0.16, 0.1], moss: 0.8, lichen: 0.4, stub: true, seed: 9 });
  C.bracketFungus(K, { bone: 'b', count: 6, size: 0.1, pos: [0.1, 0.22, 0.12], seed: 4 });
  C.toadstool(K, { bone: 'b', count: 4, height: 0.14, pos: [-0.4, 0, 0.25], seed: 8 });
  C.mossCushion(K, { bone: 'b', r: 0.25, pos: [0.5, 0.08, -0.2], seed: 5 });
});
export const lantern = still('lantern', 'Lantern on a crook', 1.4, (K) => {
  K.bone('b');
  C.barkLimb(K, { bone: 'b', path: [[0, 0, 0], [0.02, 0.7, 0.01], [0.05, 1.2, 0], [0.25, 1.32, 0]], r: [0.03, 0.015], seed: 3 });
  C.lantern(K, { bone: 'b', kind: 'wisp', size: 0.05, cord: 0.1, pos: [0.24, 1.22, 0], seed: 5 });
});
export const crystals = still('crystals', 'Moon crystals', 0.5, (K) => {
  K.bone('b'); C.crystal(K, { bone: 'b', count: 6, height: 0.42, seed: 13 }); C.fieldstone(K, { bone: 'b', size: [0.2, 0.12, 0.16], pos: [0.18, 0, 0.1], moss: 0.4 });
});
