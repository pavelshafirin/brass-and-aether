// The Heartwood Shrine (Verdant Court high tech, size 3: Deep Roots, Blightbloom, Heartwood Sap), after the old game's
// art: the hollowed bole of an ancient oak, squat and broad, split in front by a tall pointed opening whose lips are
// rolled woundwood. Inside, the heartwood glows amber in its growth rings round a root plinth and a stone bowl, and
// over the bowl the heart-seed hovers, an amber acorn bound with a thread of the owner's colour, turning slowly. The
// light spills on the bowl, the lips and the ground before it: at night it is the brightest thing in a Court base.
// Runes are cut round the opening (they kindle one after another while research runs). The crown is low, thick and
// broad, old-gold leaf over strong limbs, overhanging the bole with hanging vines and a few flowers, and bare silvered
// stag-headed limbs rise through it. The building's signature: two tall banners in the owner's colour either side of
// the opening, and two long swags of worn pennant bunting sagging from the bole to posts at the plot's edge. Moss-cairn
// lanterns at the path, roots over the plot, ferns, toadstools, fallen gold leaves.
// Damage: 20% a banner torn; 35% one swag down, a lantern cracked, litter; 60% a main limb broken off and the crown
// thinned, a split bleeding sap; 85% the heart dims, the crown half gone, embers, smoke. Growth as the other Court
// buildings (the cocoon, then the bole rises and the crown spreads).
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'shrine', name: 'Heartwood Shrine', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.4, height: 2.45,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    work: { dur: 4, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth } = C;
const BZ = -0.22;                                   // the bole's centre z
const OT = 1.24;                                    // the opening's height
// the bole's radius at a height (flaring to the roots, drawn in under the crown), and its buttresses
const boleR = (y) => { const t = Math.min(1, Math.max(0, y / 1.55)); return (0.64 + 0.3 * Math.pow(1 - t, 3) - 0.06 * t) * (1 - smooth((y - 1.4) / 0.26) * 0.5); };
const BUT = [-0.62, 0.62, 1.9, -1.95, PI];          // buttress headings (0 = the front), two flanking the opening
const butK = (th, y) => { let k = 0; for (const b of BUT) { let d = Math.abs(th - b); d = Math.min(d, TAU - d); k += Math.exp(-((d / 0.3) ** 2)); } return k * 0.22 * Math.pow(Math.max(0, 1 - y / 1.1), 2.2); };
// the opening: a pointed oval, wide at the foot, its half-width at height y
const halfW = (y) => { const u = (y - 0.0) / OT; return u < 0 || u > 1 ? 0 : 0.27 * Math.pow(1 - Math.pow(u, 1.7), 0.85) * Math.min(1, 0.6 + u * 4); };
// a point on the bark at (x, y) on the front
const surfZ = (x, y) => BZ + Math.sqrt(Math.max(0.01, boleR(y) ** 2 - x * x));
// how deep the hollow is behind the opening (0 at its edge)
const depth = (x, y) => { const w = halfW(y); if (w <= 0) return 0; const s = Math.min(1, Math.abs(x) / w); return 0.04 + 0.4 * Math.sqrt(1 - s * s) * Math.pow(Math.sin(PI * Math.min(1, y / OT)), 0.35); };
const SEED = [0, 0.52];                             // the seed over the bowl (x, y); z on the hollow's floor line
const BUNT = [1, -1].map((s) => ({ s, a: [s * 0.5, 1.2, BZ + 0.42], b: [s * 1.3, 0.98, 0.5] }));   // the swags: bole to post

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(301), n3 = C.noise3(303);
  // ---- bones
  K.bone('ground');
  K.bone('bole');
  K.bone('heart', { parent: 'bole' });
  K.bone('seed', { parent: 'heart', pos: [SEED[0], SEED[1], surfZ(0, 0.3) - 0.2] });
  K.bone('crown', { parent: 'bole' });
  K.bone('stag', { parent: 'crown' });
  K.bone('props');
  for (const { s } of BUNT) K.bone(s > 0 ? 'buntR' : 'buntL', { parent: 'props', pos: BUNT[s > 0 ? 0 : 1].a });
  for (let i = 0; i < 8; i++) K.bone('rune' + i, { parent: 'bole' });
  const growth = C.growthCocoon(K, { w: 2.2, d: 2.0, h: 1.1, roots: L(10, 6, 0), seed: 305, lod: Math.min(2, lod + 1) }).growth;

  // ---- the bole: one surface flaring to its buttresses, drawn in under the crown, the opening cut from its front
  {
    const NA = L(56, 32, 16), NY = L(22, 12, 6), Y0 = -0.02, Y1 = 1.66, pos = [], uv = [], idx = [];
    const at = (i, j) => { const th = i / NA * TAU - PI, y = Y0 + (Y1 - Y0) * j / NY, r = boleR(y) * (1 + butK(th, y)) * (1 + 0.05 * C.fbm3(n3, Math.cos(th) * 2, y * 2.5, Math.sin(th) * 2, 2)); return [Math.sin(th) * r, y, BZ + Math.cos(th) * r]; };
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NA; i++) { pos.push(...at(i, j)); uv.push(i / NA * 3, j / NY * 1.6); }
    const top = pos.length / 3; pos.push(0.02, Y1 + 0.06, BZ - 0.02); uv.push(1.5, 1.7);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) {
      const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1;
      const cx = (pos[a * 3] + pos[d * 3]) / 2, cy = (pos[a * 3 + 1] + pos[d * 3 + 1]) / 2, cz = (pos[a * 3 + 2] + pos[d * 3 + 2]) / 2;
      if (cz > BZ && Math.abs(cx) < halfW(cy) - 0.01) continue;       // the opening
      idx.push(a, c, b, b, c, d);
    }
    for (let i = 0; i < NA; i++) { const a = NY * (NA + 1) + i; idx.push(a, a + 1, top); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const bc = C.barkColor(K, { species: 'oak', moss: 0.5, lichen: 0.25, seed: 307 });
    C.paintVC(K, g, bc);
    K.mesh(g, M.bark('oak', [2, 1]), { bone: 'bole', label: 'bole' });
    // burrs on the old bole
    const BB = new C.Batch(K);
    [[-0.9, 0.55, 0.11], [2.2, 0.85, 0.09], [-2.5, 0.4, 0.12], [1.2, 1.2, 0.08]].slice(0, L(4, 2, 0)).forEach(([th, y, r], i) => { const rr = boleR(y) * (1 + butK(th, y)); const g2 = new T.IcosahedronGeometry(r, 1).scale(1, 0.8, 0.6); BB.add(g2, M.bark('oak'), { pos: [Math.sin(th) * rr, y, BZ + Math.cos(th) * rr], rot: [0, th, 0], color: bc }); });
    BB.flush({ bone: 'bole', label: 'burrs' });
  }

  // ---- the heart: the hollow's glowing heartwood, its rings, the rolled lips
  {
    const heart = K.M.custom({ name: 'shrine.heart', color: 0xa86428, layer: C.lay(K, 'grain'), bump: 1, rough: 0.8, emissive: 0xf0a040, glow: 0.45, night: 1.7, flicker: 0.15, grime: 0, ao: 0.3 });
    const heartDim = K.M.custom({ name: 'shrine.heartDim', color: 0x5a3018, layer: C.lay(K, 'grain'), bump: 1, rough: 0.9, emissive: 0xa04a18, glow: 0.05, night: 0.35, flicker: 0.3, grime: 0.5 });
    const NU = L(18, 10, 5), NS = L(12, 7, 4), pos = [], uv = [], idx = [];
    for (let j = 0; j <= NU; j++) for (let i = 0; i <= NS; i++) { const y = 0.01 + (OT - 0.01) * j / NU, w = halfW(y) + 0.02, x = (i / NS * 2 - 1) * w; pos.push(x, y, surfZ(x, y) - depth(x, y)); uv.push(i / NS, y); }
    for (let j = 0; j < NU; j++) for (let i = 0; i < NS; i++) { const a = j * (NS + 1) + i, b = a + 1, c = a + NS + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    K.mesh(g, heart, { bone: 'heart', label: 'heartwood', unless: 'd85' });
    K.mesh(g, heartDim, { bone: 'heart', label: 'heartwood', variant: 'd85' });
    // the growth rings: bright and dark bands round the heart's centre, on the hollow's face
    if (lod < 1) {
      const ringB = K.M.custom({ name: 'shrine.ring', color: 0x3a1a08, emissive: 0xffd890, glow: 0.7, night: 2.4, rough: 0.6, grime: 0, ao: 0 });
      const RB = new C.Batch(K), cx = 0, cy = 0.56;
      for (let k = 1; k <= L(7, 4); k++) {
        const r = k * 0.06, seg = []; const flush = () => { if (seg.length > 2) RB.add(C.sweep(K, seg.slice(), (k % 2 ? 0.0045 : 0.003), { seg: 3, steps: seg.length }), k % 2 ? ringB : M.wood(), { color: C.col(K, 0x4a240c) }); seg.length = 0; };
        for (let q = 0; q <= 28; q++) { const a = q / 28 * TAU, x = cx + Math.cos(a) * r * 0.85, y = cy + Math.sin(a) * r * 1.25; if (y > 0.03 && Math.abs(x) < halfW(y) - 0.02) seg.push([x, y, surfZ(x, y) - depth(x, y) + 0.006]); else flush(); }
        flush();
      }
      RB.flush({ bone: 'heart', label: 'rings', unless: 'd85' });
    }
    // the lips: woundwood rolled thick round the split, a second lesser roll inside it
    const edge = (off) => { const p = []; const n = L(26, 14, 8); for (let q = 0; q <= n; q++) { const y = OT * Math.sin(q / n * PI / 2) ** 1.0; p.push([-(halfW(y) + off), y, 0]); } const rr = p.slice().reverse().map(([x, y]) => [-x, y, 0]); return p.concat(rr.slice(1)).map(([x, y]) => [x, Math.max(0.08, y), surfZ(x, y) + 0.015]); };
    const bc = C.barkColor(K, { species: 'oak', moss: 0.3, lichen: 0.1, seed: 309 });
    { const lg = C.sweep(K, edge(0.03), (t) => 0.06 + 0.03 * Math.pow(Math.abs(t - 0.5) * 2, 3), { seg: L(8, 6, 4), steps: L(44, 24, 12), rough: L(0.05, 0.03, 0), noise: 311 }); C.paintVC(K, lg, bc); K.mesh(lg, M.bark('oak', [1, 4]), { bone: 'bole', label: 'lips' }); }
    if (lod < 2) { const lg = C.sweep(K, edge(-0.02).map(([x, y, z]) => [x, y, z - 0.03]), 0.022, { seg: L(5, 4), steps: L(40, 20), cap: false }); C.paintVC(K, lg, bc); K.mesh(lg, M.bark('oak'), { bone: 'bole', label: 'lip' }); }
    // the altar: a plinth of living roots cradling a stone bowl; the seed hovering over it
    const az = surfZ(0, 0.1) - 0.22, AB = new C.Batch(K);
    const pl = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pl.push(new T.Vector2(0.13 - 0.03 * t + 0.03 * Math.sin(t * 6), t * 0.16)); }
    AB.add(new T.LatheGeometry(pl, L(10, 7, 5)), M.bark('oak'), { pos: [0, 0, az], color: bc });
    if (lod < 2) for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.3; AB.add(C.sweep(K, [[Math.cos(a) * 0.12, 0.15, az + Math.sin(a) * 0.1], [Math.cos(a) * 0.17, 0.08, az + Math.sin(a) * 0.13], [Math.cos(a) * 0.2, 0.0, az + Math.sin(a) * 0.15]], [0.025, 0.012], { seg: 4, steps: 4 }), M.bark('oak'), { color: bc }); }
    const bw = []; for (let i = 0; i <= 6; i++) { const t = i / 6; bw.push(new T.Vector2(0.03 + 0.1 * Math.sin(t * PI * 0.5), 0.16 + t * 0.06)); }
    AB.add(new T.LatheGeometry(bw, L(12, 8, 5)), M.rock(), { pos: [0, 0, az], color: C.col(K, C.CPAL.stone) });
    AB.add(new T.CircleGeometry(0.09, L(10, 7, 5)).rotateX(-PI / 2), M.glow(0xffd070, 0.3, 1.2, { color: 0x6a4010 }), { pos: [0, 0.215, az] });
    AB.flush({ bone: 'heart', label: 'altar' });
    const SB = new C.Batch(K);
    const acorn = new T.SphereGeometry(0.045, L(10, 7, 5), L(8, 5, 4)).scale(1, 1.3, 1);
    SB.add(acorn, M.glow(0xffb848, 0.9, 2.6, { color: 0xb86a18, rough: 0.25 }), {});
    SB.add(new T.SphereGeometry(0.05, L(10, 7, 5), L(5, 3, 2), 0, TAU, 0, PI / 2).scale(1, 0.55, 1), M.wood(), { pos: [0, 0.035, 0], color: C.col(K, 0x5a3a1c) });
    if (lod < 2) SB.add(new T.CylinderGeometry(0.006, 0.006, 0.03, 4), M.wood(), { pos: [0, 0.075, 0], color: C.col(K, 0x5a3a1c) });
    SB.add(new T.TorusGeometry(0.048, 0.004, 3, L(14, 8, 6)), K.M.custom({ name: 'shrine.thread', color: 0xffffff, team: 1, rough: 0.6, emissive: 0xffffff, teamGlow: true, glow: 0.25, night: 0.8 }), { rot: [PI / 2 - 0.25, 0, 0.2] });
    SB.flush({ bone: 'seed', label: 'heart-seed', unless: 'd85' });
    // the heart's light: on the bowl, the lips and the ground in front; brighter while research runs
    K.light({ bone: 'heart', pos: [0, 0.45, surfZ(0, 0.45) + 0.08], color: 0xffb050, size: 1.0, day: 0.35, night: 1.3, flicker: 0.12, unless: 'd85' });
    K.light({ bone: 'heart', pos: [0, 0.42, surfZ(0, 0.42) + 0.1], color: 0xffd890, size: 0.7, day: 0.4, night: 0.8, when: 'work', unless: 'd85' });
    // (research lights the opening and the ground before it, not the bole)
    K.light({ bone: 'heart', pos: [0, 0.06, surfZ(0, 0.1) + 0.35], color: 0xffd890, size: 0.6, day: 0.25, night: 0.6, when: 'work', unless: 'd85' });
    K.light({ bone: 'heart', pos: [0, 0.4, surfZ(0, 0.4)], color: 0xc05020, size: 0.9, day: 0.05, night: 0.4, flicker: 0.4, variant: 'd85' });
  }

  // ---- runes cut round the opening: dark cuts by day; each its own bone so they kindle one after another
  {
    const cut = K.M.custom({ name: 'shrine.runeCut', color: 0x1e140c, layer: C.lay(K, 'rune'), alpha: 'cutout', rough: 0.95, grime: 0, ao: 0.6 });
    const lit = K.M.custom({ name: 'shrine.runeLit', color: 0x000000, layer: C.lay(K, 'rune'), alpha: 'cutout', emissive: 0xd8ff9c, glow: 0.8, night: 2.6, grime: 0, ao: 0 });
    for (let i = 0; i < 8; i++) {
      const u = i / 7, y = 0.12 + u * (OT - 0.25), sd = i % 2 ? -1 : 1, x = sd * (halfW(y) + 0.13), z = surfZ(x, y) + 0.004, ry = Math.atan2(x, z - BZ);
      const g = new T.PlaneGeometry(0.08, 0.08), uvs = g.attributes.uv; for (let q = 0; q < uvs.count; q++) uvs.setXY(q, (uvs.getX(q) + (i % 4)) / 4, (uvs.getY(q) + (i >> 2)) / 4);
      K.mesh(g.clone(), cut, { bone: 'bole', pos: [x, y, z], rot: [0, ry, 0], label: 'runes' });
      K.mesh(g, lit, { bone: 'rune' + i, pos: [x * 1.002, y, z + 0.002], rot: [0, ry, 0], label: 'runes', unless: 'd85' });
    }
  }

  // ---- the limbs: heavy limbs heaving out of the bole's top, forking into the crown; two low boughs; bare silver
  // stag-headed limbs rising through the leaves
  const LIMBS = [[-2.4, 1.15, 1.8], [2.3, 1.2, 1.78], [-0.75, 1.05, 1.86], [0.8, 1.1, 1.84], [PI, 1.0, 1.9], [-1.5, 0.95, 1.95]];
  const tips = [];
  LIMBS.forEach(([th, reach, ty], i) => {
    const s = [Math.sin(th), Math.cos(th)], p0 = [0, 1.35, BZ], p1 = [s[0] * 0.35, 1.62, BZ + s[1] * 0.3], p2 = [s[0] * reach * 0.65, ty - 0.05, BZ + s[1] * reach * 0.6], p3 = [s[0] * reach, ty + 0.04, BZ + s[1] * reach * 0.85];
    tips.push(p3);
    C.barkLimb(K, { bone: 'crown', path: [p0, p1, p2, p3], r: [0.15, 0.04], species: 'oak', knots: 1, burls: 0, moss: 0.4, lichen: 0.2, seed: 320 + i, lod, unless: i === 0 ? 'd60' : i === 3 ? 'd85' : undefined });
    if (lod < 1) { const f = [p2[0] + s[1] * 0.25, ty + 0.12, p2[2] - s[0] * 0.2]; C.barkLimb(K, { bone: 'crown', path: [p2, [(p2[0] + f[0]) / 2, ty + 0.06, (p2[2] + f[2]) / 2], f], r: [0.04, 0.015], species: 'oak', knots: 0, burls: 0, moss: 0.2, seed: 330 + i, lod, unless: i === 0 ? 'd60' : undefined }); }
  });
  for (const sd of [-1, 1]) C.barkLimb(K, { bone: 'crown', path: [[sd * 0.4, 1.2, BZ + 0.1], [sd * 0.75, 1.24, BZ + 0.2], [sd * 1.05, 1.2, BZ + 0.28]], r: [0.08, 0.03], species: 'oak', knots: 1, burls: 0, moss: 0.5, stub: true, seed: 340 + (sd > 0), lod });
  // the stag-headed limbs: dead, silvered, forking like antlers above the leaves
  [[-0.32, -0.25, -0.35, 2.42], [0.38, -0.3, 0.3, 2.36], [0.05, -0.05, 0.05, 2.45]].forEach(([x, z, lean, top], i) => {
    const a = [x * 0.5, 1.5, BZ + z * 0.5], b = [x, 1.95, BZ + z], c = [x + lean * 0.4, top, BZ + z - 0.05];
    C.barkLimb(K, { bone: 'stag', path: [a, b, c], r: [0.06, 0.015], species: 'dead', knots: 0, burls: 0, moss: 0, lichen: 0, stub: true, seed: 350 + i, lod, unless: i === 2 ? 'd85' : undefined });
    if (lod < 2) for (const sd of [-1, 1]) { const m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2 + 0.05, (b[2] + c[2]) / 2]; C.barkLimb(K, { bone: 'stag', path: [m, [m[0] + sd * 0.1, m[1] + 0.1, m[2] - 0.02], [m[0] + sd * 0.15, m[1] + 0.2, m[2] - 0.05]], r: [0.02, 0.007], species: 'dead', knots: 0, burls: 0, moss: 0, lichen: 0, stub: true, seed: 360 + i * 2 + (sd > 0), lod }); }
  });

  // ---- the crown: a thick low canopy of old-gold leaf overhanging the bole (but never in front of the opening as
  // the game camera sees it), vines hanging from its edge, a few flowers
  {
    // (in masses, as an old oak's crown is: heavy clumps of leaf on each limb's end, gaps of shade between)
    const items = [], RC = C.rng(371), GOLD = [0xe8a838, 0xd08a2a, 0xf0c050, 0xc87a24];
    const MASS = [[0, 1.98, BZ - 0.1, 0.5], [-0.7, 1.86, BZ - 0.2, 0.42], [0.72, 1.84, BZ - 0.25, 0.42], [-0.45, 1.9, BZ + 0.35, 0.38], [0.48, 1.88, BZ + 0.32, 0.38],
      [0, 1.86, BZ - 0.6, 0.4], [-0.98, 1.7, BZ + 0.15, 0.3], [0.98, 1.7, BZ + 0.1, 0.3], [-0.82, 1.75, BZ - 0.52, 0.28], [0.82, 1.74, BZ - 0.5, 0.28]];
    MASS.forEach(([mx, my, mz, mr], m) => { for (let i = 0; i < Math.round(mr * 80); i++) {
      const u = RC() * 2 - 1, a = RC() * TAU, s = Math.sqrt(1 - u * u), k = Math.pow(RC(), 0.35);
      const x = mx + Math.cos(a) * s * mr * k, y = my + u * mr * 0.6 * k, z = mz + Math.sin(a) * s * mr * k;
      if (z > 0.45 && Math.abs(x) < 0.5 && y < 1.95) continue;     // keep the opening in view
      items.push({ p: [x, y, z], s: 0.3 * (0.75 + RC() * 0.5), c: GOLD[(i + m) % 4] });
    } });
    C.leafCards(K, { bone: 'crown', items, species: 'gold', center: [0, 1.86, BZ], radius: 1.3, seed: 373, lod, unless: 'd60' });
    C.leafCards(K, { bone: 'crown', items: items.filter((_, i) => i % 2), species: 'gold', center: [0, 1.86, BZ], radius: 1.3, seed: 374, lod, damage: 0.5, bit: 'd60', unless: 'd85' });
    C.leafCards(K, { bone: 'crown', items: items.filter((_, i) => i % 4 === 0), species: 'gold', center: [0, 1.86, BZ], radius: 1.3, seed: 375, lod, damage: 0.9, bit: 'd85' });
    C.blossom(K, { bone: 'crown', crown: { center: [0, 1.9, BZ - 0.1], radius: [1.2, 0.25, 0.95], count: 26 }, team: 0.3, size: 0.14, seed: 377, lod, unless: 'd60' });
    // vines hanging from the crown's edge
    if (lod < 2) {
      const VB = new C.Batch(K), vineC = C.col(K, 0x5a6a2c), RV = C.rng(379), lv = [];
      for (let i = 0; i < L(18, 9); i++) {
        const a = RV() * TAU, x = Math.cos(a) * 1.15, z = BZ + Math.sin(a) * 0.9; if (z > 0.4 && Math.abs(x) < 0.6) continue;
        const l = 0.2 + RV() * 0.35, y0 = 1.66 - 0.1 * x * x, pts = [[x, y0, z], [x + 0.02, y0 - l * 0.5, z + 0.01], [x, y0 - l, z]];
        VB.add(C.sweep(K, pts, [0.006, 0.003], { seg: 3, steps: 4 }), M.cord(), { color: vineC });
        for (let q = 1; q <= 3; q++) lv.push({ p: [x, y0 - l * q / 3.2, z], s: 0.09, c: [0x6a8a3a, 0x58783a, 0x7a9446][q % 3] });
      }
      VB.flush({ bone: 'crown', label: 'vines', unless: 'd85' });
      C.leafCards(K, { bone: 'crown', items: lv, species: 'broad', center: [0, 1.4, BZ], radius: 1.2, seed: 381, lod, unless: 'd85' });
    }
  }

  // ---- the banners either side of the opening, hung from pegs in the bark, leaning back with it
  const banners = [];
  for (const sd of [-1, 1]) {
    const x = sd * 0.37, y = 1.3, z = surfZ(x, y) + 0.04, ry = Math.atan2(x, z - BZ) * 0.8;
    banners.push(C.banner(K, { bone: 'bole', pos: [x, y, z], rot: [-0.22, ry, 0], w: 0.26, h: 0.82, seed: 390 + (sd > 0), lod: Math.min(2, lod + 1), unless: sd > 0 ? 'd20' : 'd85' }).cloth);
  }
  // two long banners hung on cords from the outer limbs at the front, where the crown leaves them in view from above,
  // and a runner of the owner's cloth laid from the opening out over the trodden ground
  for (const a of [-0.78, 0.82]) {
    const x = Math.sin(a) * 1.02, z = BZ + Math.cos(a) * 1.02, PB = new C.Batch(K);
    if (lod < 2) { PB.add(C.sweep(K, [[x, 1.78, z], [x, 1.6, z]], 0.005, { seg: 3, steps: 1 }), M.cord(), { color: C.col(K, C.CPAL.cord) }); PB.flush({ bone: 'props', label: 'banner cords' }); }
    banners.push(C.banner(K, { bone: 'props', pos: [x, 1.6, z], rot: [0, a * 0.5, 0], w: 0.32, h: 1.05, tail: 0.1, sigil: true, border: true, cords: false, seed: 394 + (a > 0), lod: Math.min(2, lod + 1), unless: a > 0 ? 'd35' : 'd85' }).cloth);
  }
  { const z0 = surfZ(0, 0.05) - 0.05, rp = [[0, 0.03, z0], [0.02, 0.018, z0 + 0.25], [-0.02, 0.012, z0 + 0.45], [0.01, 0.01, z0 + 0.62]];
    const RB = new C.Batch(K); RB.add(C.strip(K, rp, (t) => 0.2 - 0.03 * t, { side: [1, 0, 0], normal: [0, 1, 0], steps: L(10, 5, 3), cols: L(3, 2, 1) }), M.dye('cloth', [2, 3], 0.9), { color: C.col(K, 0xd8d0c0) }); RB.flush({ bone: 'ground', label: 'runner', unless: 'd60' }); }
  const torn = [C.tornCloth(K, { bone: 'bole', pos: [0.37, 1.24, surfZ(0.37, 1.24) + 0.05], rot: [-0.22, 0.4, 0], w: 0.2, h: 0.45, strips: 4, seed: 392, lod, bit: 'd20' }).cloth];

  // ---- the bunting: two swags of worn pennants on a cord, sagging from the bole to posts at the plot's edge
  {
    const cordM = M.cord(), dye = M.dye('cloth', [1, 2], 0.9), pale = M.linen(2);
    for (const { s, a, b } of BUNT) {
      const bn = s > 0 ? 'buntR' : 'buntL', rel = (p) => [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
      const sag = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.2 * Math.sin(PI * t), lerp(a[2], b[2], t)];
      const pts = []; for (let q = 0; q <= 8; q++) pts.push(rel(sag(q / 8)));
      const PB = new C.Batch(K), RP = C.rng(400 + (s > 0)), n = L(12, 9);
      PB.add(C.sweep(K, pts, 0.005, { seg: 3, steps: L(16, 8, 4) }), cordM, { color: C.col(K, C.CPAL.cord) });
      for (let k = 0; k < (lod === 2 ? 4 : n); k++) {
        const t = (k + 0.5) / (lod === 2 ? 4 : n), p = rel(sag(t)), l = 0.15 + RP() * 0.1, w = 0.1, isPale = k === 3 || k === 8, rows = L(3, 2, 1);
        const pos = [], idx = [];
        for (let j = 0; j <= rows; j++) { const v = j / rows, hw = w / 2 * (1 - v * 0.92), cz = 0.012 * Math.sin(v * PI) * (RP() - 0.3); pos.push(-hw, -v * l, cz, hw, -v * l * (1 - (j === rows ? 0.15 * RP() : 0)), cz); }
        for (let j = 0; j < rows; j++) { const q = j * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(pos.map((v, i) => i % 3 === 0 ? v / w + 0.5 : i % 3 === 1 ? -v / l : 0).filter((_, i) => i % 3 !== 2), 2)); g.setIndex(idx); g.computeVertexNormals();
        const dx = b[0] - a[0], dz = b[2] - a[2];
        PB.add(g, isPale ? pale : dye, { pos: p, rot: [RP() * 0.2 - 0.1, Math.atan2(-dz, dx), 0], color: C.col(K, isPale ? 0xd8ccb0 : 0xffffff).multiplyScalar(isPale ? 0.85 : 0.6 + RP() * 0.25) });
      }
      PB.flush({ bone: bn, label: 'bunting', unless: s < 0 ? 'd35' : 'd85' });
      // the post: a peeled pole with a forked top, the cord tied round it
      const PP = new C.Batch(K), [px, py, pz] = b;
      PP.add(C.sweep(K, [[px, -0.02, pz], [px + 0.01, py * 0.5, pz], [px, py + 0.06, pz]], [0.035, 0.025], { seg: L(6, 5, 4), steps: 3 }), M.wood(), { color: C.col(K, C.CPAL.withy) });
      if (lod < 2) for (const f of [-1, 1]) PP.add(C.sweep(K, [[px, py + 0.04, pz], [px + f * 0.05, py + 0.14, pz]], [0.015, 0.008], { seg: 4, steps: 2 }), M.wood(), { color: C.col(K, C.CPAL.withy) });
      PP.flush({ bone: 'props', label: 'posts' });
    }
    // (at 35% the left swag lies in the grass)
    {
      const { a, b } = BUNT[1], FB = new C.Batch(K);
      const pts = []; for (let q = 0; q <= 6; q++) { const t = q / 6; pts.push([lerp(a[0], b[0], t), t < 0.2 ? lerp(a[1], 0.02, t / 0.2) : 0.02, lerp(a[2], b[2], t) + 0.15 * Math.sin(PI * t)]); }
      FB.add(C.sweep(K, pts, 0.005, { seg: 3, steps: 10 }), cordM, { color: C.col(K, C.CPAL.cord) });
      for (let k = 2; k < 12; k += 2) { const p = pts[Math.min(6, Math.round(k / 2))]; FB.add(new T.PlaneGeometry(0.07, 0.13).rotateX(-PI / 2), dye, { pos: [p[0] + 0.03, 0.015, p[2] + 0.05], rot: [0, k, 0], color: C.col(K, 0xffffff).multiplyScalar(0.5) }); }
      FB.flush({ bone: 'props', label: 'fallen bunting', bit: 'd35', unless: 'd85' });
    }
  }

  // ---- the moss-cairn lanterns at the path: three stones stacked, an amber bead in the gap
  const lamps = [];
  for (const sd of [-1, 1]) {
    const x = sd * 0.95, z = 1.1;
    C.fieldstone(K, { bone: 'props', pos: [x, 0.0, z], size: [0.24, 0.16, 0.2], moss: 0.6, seed: 410 + (sd > 0), lod: Math.min(2, lod + 1), sink: 0.03 });
    C.fieldstone(K, { bone: 'props', pos: [x + 0.03 * sd, 0.24, z - 0.02], rot: [0, sd, 0.1], size: [0.2, 0.09, 0.17], moss: 0.8, seed: 412 + (sd > 0), lod: Math.min(2, lod + 1) });
    lamps.push(C.lantern(K, { bone: 'props', pos: [x, 0.25, z + 0.01], kind: 'amber', size: 0.032, cord: 0.01, cracked: false, seed: 414 + (sd > 0), lod: L(1, 2, 2), unless: sd < 0 ? 'd35' : undefined }).bones.swing);
    if (sd < 0) C.lantern(K, { bone: 'props', pos: [x, 0.25, z + 0.01], kind: 'amber', size: 0.032, cord: 0.01, cracked: true, seed: 416, lod: L(1, 2, 2), bit: 'd35' });
    if (lod < 2) for (const [dx, dz] of [[-0.1, -0.04], [0.11, 0.02], [0.02, -0.1]]) C.fieldstone(K, { bone: 'props', pos: [x + dx, 0.12, z + dz], size: [0.05, 0.08, 0.05], seed: 418 + dx * 100, lod: 2 });
  }

  // ---- roots over the plot, the path, the ground
  {
    [[0.55, 0.5], [-0.55, 0.48], [1.4, 0.45], [-1.45, 0.47], [2.3, 0.38], [-2.25, 0.4], [PI, 0.36]].slice(0, L(7, 4, 2)).forEach(([th, l], i) => {
      const r0 = boleR(0.15) * (1 + butK(th, 0.15)) - 0.05, s = [Math.sin(th), Math.cos(th)];
      C.barkLimb(K, { bone: 'bole', path: [[s[0] * r0 * 0.8, 0.28, BZ + s[1] * r0 * 0.8], [s[0] * (r0 + l * 0.35), 0.08, BZ + s[1] * (r0 + l * 0.35)], [s[0] * (r0 + l * 0.7) + s[1] * 0.05, 0.02, BZ + s[1] * (r0 + l * 0.7)], [s[0] * (r0 + l), 0.01, BZ + s[1] * (r0 + l) * 0.95]], r: [0.1, 0.02], species: 'oak', knots: 0, burls: 0, moss: 0.6, seed: 420 + i, lod });
    });
    C.groundPatch(K, { bone: 'ground', r: [1.38, 1.3], color: 0x5e4c36, seed: 431, lod });
    C.groundTrail(K, { bone: 'ground', path: [[0, surfZ(0, 0) - 0.05], [0.03, 1.0], [-0.02, 1.36]], w: (t) => 0.34 - 0.08 * t, color: 0x6e5a40, seed: 433, lod });
    // (beyond the runner; the camera's levels leave them to it)
    if (lod === 0) [[0, 0.95, 0.15], [-0.12, 1.15, 0.12], [0.12, 1.2, 0.12], [0.0, 1.36, 0.13]].forEach(([x, z, s], i) => C.fieldstone(K, { bone: 'ground', pos: [x, 0, z], rot: [0, i * 1.3, 0], size: [s, 0.035, s * 0.75], moss: 0.3, sink: 0.02, seed: 435 + i, lod: Math.min(2, lod + 1) }));
    if (lod < 2) {
      for (const [x, z, l] of [[-0.6, 1.0, 0.22], [0.62, 0.95, 0.2], [-1.2, 0.3, 0.26], [1.2, -0.2, 0.24], [-0.9, -0.9, 0.22]].slice(0, L(5, 3))) C.fern(K, { bone: 'ground', pos: [x, 0, z], rot: [0, x * 3, 0], fronds: L(7, 4), length: l, seed: 440 + (x * 10 | 0), lod });
      C.toadstool(K, { bone: 'ground', pos: [-0.5, 0, 0.88], count: L(3, 2), cap: 0x9a6a42, height: 0.07, seed: 446, lod });
      if (lod < 1) C.toadstool(K, { bone: 'ground', pos: [0.75, 0, 0.6], count: 2, cap: 0x8a5a3a, height: 0.06, seed: 447, lod });
      for (const [x, z, r] of [[-0.75, 0.35, 0.14], [0.8, 0.2, 0.12], [0.2, -1.1, 0.14]].slice(0, L(3, 1))) C.mossCushion(K, { bone: 'ground', pos: [x, 0.02, z], r, seed: 448 + (x * 10 | 0), lod });
      // fallen gold leaves
      const GB = new C.Batch(K), RG = C.rng(451);
      for (let i = 0; i < L(40, 18); i++) { const a = RG() * TAU, d = 0.9 + RG() * 0.5; GB.add(new T.PlaneGeometry(0.05, 0.035).rotateX(-PI / 2), M.wood(), { pos: [Math.cos(a) * d, 0.008, BZ + Math.sin(a) * d * 0.9], rot: [0, RG() * TAU, 0], color: C.col(K, [0xd8a040, 0xc08030, 0xe0b850][i % 3]).multiplyScalar(0.8 + RG() * 0.3) }); }
      GB.flush({ bone: 'ground', label: 'gold leaves', shadow: false });
    }
  }

  // ---- damage
  C.brokenBough(K, { bone: 'ground', pos: [-1.0, 0, -0.6], rot: [0, 0.9, 0], length: 1.0, r: 0.09, species: 'oak', seed: 460, lod, bit: 'd60' });
  C.sapSplit(K, { bone: 'bole', pos: [-0.55, 0.75, surfZ(-0.55, 0.75) + 0.01], rot: [0, -0.75, 0], length: 0.4, width: 0.05, seed: 462, lod: Math.min(2, lod + 1), bit: 'd60' });
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.2], r: 1.2, count: L(12, 6, 3), seed: 464, lod, bit: 'd35' });
  if (lod < 2) C.embers(K, { bone: 'ground', pos: [0.3, 0, 0.7], count: L(7, 4, 0), seed: 466, bit: 'd85' });
  K.emit('smoke', { bone: 'bole', pos: [0, 1.3, BZ], area: [0.4, 0.2, 0.3], rate: 1.0, life: 2.5, size: [0.08, 0.35], speed: 0.05, color: 0xb8b0a0, alpha: 0.3, damage: [0.35, 1] });
  K.emit('fire', { bone: 'bole', pos: [-0.4, 1.5, BZ], area: [0.1, 0.1, 0.1], rate: 6, life: 0.6, size: [0.1, 0.03], speed: 0.3, damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'bole', pos: [0, 1.6, BZ], rate: 1.6, life: 3.5, size: [0.2, 0.8], damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'ground', pos: [0.3, 0.2, 0.7], rate: 2, life: 4, size: [0.2, 0.9], damage: [0.85, 1] });
  // gold leaves drifting down; motes rising from the seed while research runs; fireflies at night
  K.emit('motes', { bone: 'crown', pos: [0, 1.6, BZ], area: [2.2, 0.3, 1.8], rate: { idle: 0.4, work: 0.6 }, life: 5, speed: 0.04, spread: 0.6, rise: -0.15, size: [0.04, 0.03], color: 0xe0b040, color2: 0xc07a28, alpha: 0.9, damage: [0, 0.85] });
  K.emit('motes', { bone: 'seed', pos: [0, 0, 0], area: [0.15, 0.1, 0.1], rate: { idle: 0.3, work: 4 }, life: 2.2, speed: 0.12, spread: 0.4, rise: 0.25, size: [0.02, 0.01], color: 0xfff0a0, color2: 0xc8ffb0, alpha: 1, glow: true, damage: [0, 0.85] });
  K.emit('fireflies', { bone: 'ground', pos: [0, 1.2, 0.1], area: [2.4, 1.2, 2.2], count: 9, rate: { idle: 1 }, size: [0.1, 0.14], color: 0xfff0b0, color2: 0xffd070, night: true, built: [1, 1], damage: [0, 0.35] });
  return { data: { growth, banners, torn, lamps } };
}

export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the bole rises out of the ground; the crown spreads; the dead limbs show last; the yard is dressed
    const up = smooth((k - 0.45) / 0.3);
    B.bole.position.y = -1.2 * (1 - up); B.bole.scale.set(0.7 + 0.3 * up, Math.max(tiny, up), 0.7 + 0.3 * up);
    B.ground.scale.set(s(0.5, 0.65), 1, s(0.5, 0.65));
    B.crown.scale.setScalar(s(0.7, 0.9)); B.stag.scale.setScalar(s(0.88, 0.97)); B.heart.scale.setScalar(s(0.8, 0.95));
    B.props.scale.setScalar(s(0.9, 1));
    for (let i = 0; i < 8; i++) B['rune' + i].scale.setScalar(tiny);
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const work = clip === 'work';
  // the seed: a slow bob and a slow turn (faster while research runs)
  B.seed.position.y += 0.025 * Math.sin(w * (work ? 2 : 1));
  B.seed.rotation.y = w * (work ? 1 : 1);
  B.seed.rotation.z = 0.12 * Math.sin(w);
  // runes: idle, a slow breath through the set; at work they kindle one after another up the opening
  for (let i = 0; i < 8; i++) {
    const u = i / 7, k = work ? Math.max(0, Math.sin(PI * ((phase * 1.4 - u * 0.5) % 1 + 1) % 1)) : 0;
    B['rune' + i].scale.setScalar(work ? Math.max(tiny, k) : tiny);
  }
  // the bunting stirs on its cords
  B.buntL.rotation.x = 0.06 * Math.sin(w * 2 + 0.6); B.buntR.rotation.x = 0.06 * Math.sin(w * 2);
  for (const c of d.banners) C.clothPose(P, c, phase, 0.5);
  for (const c of d.torn) C.clothPose(P, c, phase, 0.5);
  d.lamps.forEach((b, i) => { if (B[b]) B[b].rotation.z = 0.04 * Math.sin(w * 2 + i); });
}
