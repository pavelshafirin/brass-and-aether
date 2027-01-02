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
// (a standing stone split from the rock, pale and cold as the moonstone is, lichened and mossed at its foot: the carved
// moonstone pillar's texture is laid a half repeat over the whole stone, made for a thing a hand high, and on a stone as
// tall as a man, seen close from the Sprig's Codex view, its grain came out as coarse square pixels)
export const menhir = still('menhir', 'Moonstone menhir', 1.0, (K) => {
  K.bone('b'); C.fieldstone(K, { bone: 'b', size: [0.16, 0.56, 0.12], sink: 0.06, color: 0xb4bcc4, moss: 0.55, lichen: 0.6, seed: 11 });
  C.fieldstone(K, { bone: 'b', size: [0.12, 0.07, 0.1], pos: [0.2, 0, -0.1], moss: 0.7, seed: 12 }); C.fern(K, { bone: 'b', pos: [0.2, 0, 0.12], length: 0.35, seed: 5 });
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
// (the Court parts library's seed lantern, C.lantern, with its bead's light for the hour: the part's bead glows by day at a
// fifth of its night strength, and a lit ball has no shading, so seen close from the Codex by day it was a flat mint disc
// filling its cage (two look-overs took it for the menu's halo). Here the bead is dark glass by day, the sky's highlights
// on it, and lights up only as the light fails, as strong as the part's at night. The rest is the part's, piece for piece)
function feyLantern(K, o) {
  const T = K.THREE, root = C.begin(K, o, 'lantern'), lod = root.lod, M = C.mats(K), R = C.rng(o.seed || 57), TAU = 2 * PI;
  const c = C.CPAL.wisp, s = o.size, cord = o.cord, L = C.L;
  const swing = C.pivot(K, root, [0, 0, 0], 'swing'), B = new C.Batch(K), by = -cord - s * 1.25;
  if (lod < 2) B.add(C.sweep(K, [[0, 0, 0], [0.002, -cord * 0.5, 0], [0, -cord, 0]], 0.0028, { seg: L(lod, 4, 3, 3), steps: L(lod, 3, 2, 1), cap: false }), M.cord(), { color: C.col(K, C.CPAL.cord) });
  if (lod < 2) B.add(new T.ConeGeometry(s * 0.45, s * 0.6, L(lod, 6, 4, 3)), M.bark('yew', [1, 2]), { pos: [0, -cord - s * 0.2, 0], rot: [PI, 0, 0], color: C.col(K, C.CPAL.withy) });
  B.add(lod === 2 ? new T.IcosahedronGeometry(s, 0) : new T.SphereGeometry(s, L(lod, 10, 6), L(lod, 7, 5)), M.glow(c, 0.03, 3.2, { color: 0x18241e, rough: 0.12 }), { pos: [0, by, 0], scale: [1, 1.1, 1] });
  const nm = L(lod, 4, 3, 0);
  for (let i = 0; i < nm; i++) {
    const a = i / nm * TAU + 0.3, pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, ang = t * PI, rr = Math.sin(ang) * s * 1.18 + 0.002; pts.push([Math.cos(a) * rr, by + Math.cos(ang) * s * 1.3, Math.sin(a) * rr]); }
    B.add(C.sweep(K, pts, 0.0025, { seg: 3, steps: L(lod, 7, 4), cap: false }), M.bark('yew', [1, 2]), { color: C.col(K, C.CPAL.withy).multiplyScalar(0.8 + R() * 0.3) });
  }
  if (lod < 1) B.add(new T.TorusGeometry(s * 1.2, 0.0028, 3, 10).rotateX(PI / 2), M.bark('yew', [1, 2]), { pos: [0, by, 0], color: C.col(K, C.CPAL.withy) });
  if (lod < 2) B.add(new T.SphereGeometry(s * 0.22, 5, 3), M.cord(), { pos: [0, by - s * 1.3, 0], color: C.col(K, C.CPAL.cord) });
  if (lod === 0) B.add(C.sweep(K, [[0, by - s * 1.35, 0], [0.002, by - s * 2.2, 0]], [0.004, 0.002], { seg: 4, steps: 2 }), M.cord(), { color: C.col(K, C.CPAL.cord) });
  B.flush(swing);
  C.light(swing, [0, by, 0], { color: c, size: s * 9, day: 0.12, night: 1.1, flicker: 0.06 });
  return C.done(root, { sockets: { hang: [0, 0, 0], light: [0, by, 0] }, moving: { swing } });
}
export const lantern = still('lantern', 'Lantern on a crook', 1.4, (K) => {
  K.bone('b');
  C.barkLimb(K, { bone: 'b', path: [[0, 0, 0], [0.02, 0.7, 0.01], [0.05, 1.2, 0], [0.25, 1.32, 0]], r: [0.03, 0.015], seed: 3 });
  feyLantern(K, { bone: 'b', size: 0.05, cord: 0.1, pos: [0.24, 1.22, 0], seed: 5 });
});
export const crystals = still('crystals', 'Moon crystals', 0.5, (K) => {
  K.bone('b'); C.crystal(K, { bone: 'b', count: 6, height: 0.42, seed: 13 }); C.fieldstone(K, { bone: 'b', size: [0.2, 0.12, 0.16], pos: [0.18, 0, 0.1], moss: 0.4 });
});
