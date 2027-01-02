// The old trees of the Court's wood that stand forward at the water, as the Concord sees them across the river: giants
// many times a house's width, leaning, split, buttressed, hung with moss and creepers, and a few dead and white. Built
// from the Court parts library (bark limbs, root flares, buttresses, leaf cards) as model modules for view3d/rig.js,
// in model units (the menu draws them at about three times: a trunk two to three tiles across, twenty tall).
import * as C from '../../../view3d/parts/court.js';
const big = (id, name, h, build) => ({ meta: { id, name, kind: 'building', faction: 'court', class: 'building-huge', size: 4, radius: 1.2, height: h, clips: { idle: { dur: 6, loop: true, frames: 2 } } }, build, pose() {} });
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

// a crooked limb from p0 out along a direction, rising then drooping, with a few kinks
function limb(R, p0, ang, len, rise, droop) {
  const pts = [p0]; let [x, y, z] = p0;
  for (let i = 1; i <= 4; i++) { const k = i / 4; x += Math.cos(ang + (R() - 0.5) * 0.5) * len / 4; z += Math.sin(ang + (R() - 0.5) * 0.5) * len / 4; y += rise / 4 * (1 - k * 1.6) - droop * k * k * 0.3; pts.push([x, y, z]); }
  return pts;
}
// moss and creepers hanging from a limb: long thin strap cards in grey-green, straight down
// (the strap cards read as straw bales from across the river: moss stays on the bark until there is a better part)
function hang() {}
// a ragged crown of dark old leaves: cards scattered over an ellipsoid shell, each its own deep green
const DARK = [0x24382a, 0x1d3024, 0x2e4230, 0x283a22];
function crown(K, sp, center, radius, count, size, seed, cols = DARK) {
  const R = rng(seed * 7 + 1), [rx, ry, rz] = radius, items = [];
  for (let i = 0; i < count; i++) { const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u), k = Math.pow(R(), 0.3);
    items.push({ p: [center[0] + Math.cos(a) * s * rx * k, center[1] + u * ry * k, center[2] + Math.sin(a) * s * rz * k], s: size * (0.7 + R() * 0.6), c: cols[i % cols.length] }); }
  C.leafCards(K, { bone: 'b', species: sp, items, center, radius: Math.max(rx, ry, rz), seed });
}

// the giant: a buttressed bole leaning a little toward the water, five heavy limbs, a ragged dark crown, moss hanging
export const ancient = big('ancient', 'Ancient oak', 8, (K) => {
  K.bone('b'); const R = rng(11), lean = 0.35;
  C.rootFoot(K, { bone: 'b', r: 0.62, roots: 8, reach: 2.4, height: 0.9, moss: 0.8, seed: 4 });
  C.buttress(K, { bone: 'b', r: 0.55, n: 5, height: 1.6, reach: 1.3, thick: 0.08, seed: 6 });
  const trunk = C.barkLimb(K, { bone: 'b', path: [[0, 0, 0], [lean * 0.2, 1.4, 0.05], [lean * 0.55, 2.8, -0.05], [lean, 3.9, 0.1]], r: [0.62, 0.42], knots: 4, burls: 3, moss: 0.9, lichen: 0.6, seed: 13 });
  const top = trunk.sockets ? trunk.sockets.tip : [lean, 3.9, 0.1];
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + R() * 0.6, L = 2.2 + R() * 1.4, pts = limb(R, [lean * (0.6 + i * 0.08), 3.0 + i * 0.22, 0], a, L, 1.4 + R() * 0.8, 0.8);
    const b = C.barkLimb(K, { bone: 'b', path: pts, r: [0.24, 0.07], knots: 2, moss: 0.8, seed: 20 + i });
    tips.push(pts[pts.length - 1]);
    if (b.sockets && b.sockets.along) hang(K, b.sockets.along, R, 3, 1.4 + R(), 0x8a9a7a);
  }
  // the crown: dark clumps at the ends of the limbs and over the top, thin enough to see the sky through in places
  tips.concat([[top[0], top[1] + 1.2, top[2]]]).forEach((p, i) => crown(K, 'broad', [p[0], p[1] + 0.3, p[2]], [1.2, 0.7, 1.2], 42, 0.7, 40 + i));
});

// split: a bole torn in two long ago, the halves grown on apart; one alive, one bare
export const splitoak = big('splitoak', 'Split oak', 8, (K) => {
  K.bone('b'); const R = rng(23);
  C.rootFoot(K, { bone: 'b', r: 0.55, roots: 7, reach: 2.0, height: 0.8, moss: 0.9, seed: 7 });
  const a = C.barkLimb(K, { bone: 'b', path: [[0, 0, 0], [0.15, 1.2, 0], [0.7, 2.6, 0.1], [1.6, 3.8, 0.2], [2.4, 4.4, 0.1]], r: [0.4, 0.14], knots: 3, burls: 2, moss: 0.9, seed: 31 });
  const b = C.barkLimb(K, { bone: 'b', path: [[0, 0, 0], [-0.15, 1.2, 0.05], [-0.8, 2.9, -0.1], [-1.4, 4.6, -0.2], [-1.5, 5.6, 0]], r: [0.4, 0.1], knots: 3, moss: 0.5, lichen: 0.8, stub: true, seed: 32 });
  if (a.sockets && a.sockets.along) hang(K, a.sockets.along, R, 5, 1.8, 0x7a8a6a);
  if (b.sockets && b.sockets.along) hang(K, b.sockets.along, R, 3, 1.2, 0x6a7a5a);
  crown(K, 'broad', [2.5, 4.9, 0.1], [1.4, 0.8, 1.2], 55, 0.7, 9);
  crown(K, 'violet', [1.2, 4.0, 0.6], [0.7, 0.45, 0.7], 18, 0.45, 10, [0x3a2440, 0x2e1c36]);
});

// the dead white tree: long dead and weathered silver-grey, the bark split in deep cracks (the oak's furrowed bark,
// gone grey), limbs broken off short to splintered stubs, the last bark hanging off in curled strips, brackets of
// fungus up the trunk
export const deadwhite = big('deadwhite', 'Dead white tree', 7, (K) => {
  K.bone('b'); const R = rng(37), M = C.mats(K), ob = M.bark, T = K.THREE;
  // ('silver' is a bark colour, not a bark texture: the furrowed oak texture under it)
  M.bark = (sp, rep) => ob(sp === 'silver' || sp === 'birch' ? 'oak' : sp, rep);
  try {
    C.rootFoot(K, { bone: 'b', r: 0.4, roots: 6, reach: 1.6, height: 0.6, species: 'silver', moss: 0.15, seed: 8 });
    const trunk = C.barkLimb(K, { bone: 'b', path: [[0, 0, 0], [0.2, 1.5, 0], [-0.1, 3.0, 0.1], [0.15, 4.2, 0]], r: [0.4, 0.2], knots: 5, burls: 2, species: 'silver', moss: 0.05, lichen: 0.5, stub: true, seed: 41 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + R(), short = i % 3 === 1, pts = limb(R, [0.05, 2.0 + i * 0.35, 0], a, short ? 0.5 + R() * 0.3 : 1.2 + R() * 1.0, short ? 0.3 : 1.2, 0.2);
      C.barkLimb(K, { bone: 'b', path: pts, r: [short ? 0.12 : 0.13, short ? 0.08 : 0.03], knots: 2, species: 'silver', moss: 0, lichen: 0.4, stub: true, seed: 50 + i });
    }
    // bark hanging off in strips: dark curls peeled from the grey wood
    const at = trunk.sockets && trunk.sockets.along;
    if (at && K.lod < 2) for (let i = 0; i < 7; i++) { const t = 0.25 + R() * 0.55, { p, r } = at(t), a = R() * Math.PI * 2;
      K.mesh(K.box(0.09 + R() * 0.06, 0.5 + R() * 0.5, 0.012, 0), M.bark('oak'), { bone: 'b', pos: [p[0] + Math.cos(a) * r * 1.02, p[1] - 0.25, p[2] + Math.sin(a) * r * 1.02], rot: [0.12 + R() * 0.2, -a + Math.PI / 2, (R() - 0.5) * 0.3], color: 0x4a3a2c }); }
    // brackets of fungus up the trunk, pale-rimmed
    if (at) for (let i = 0; i < 3; i++) { const t = 0.12 + i * 0.16 + R() * 0.05, { p, r } = at(t), a = R() * Math.PI * 2;
      C.bracketFungus(K, { bone: 'b', pos: [p[0] + Math.cos(a) * r * 0.95, p[1], p[2] + Math.sin(a) * r * 0.95], rot: [0, -a + Math.PI / 2, 0], size: 0.16 + R() * 0.06, count: 3, seed: 90 + i, tint: 0x9a7a52 }); }
  } finally { M.bark = ob; }
});
