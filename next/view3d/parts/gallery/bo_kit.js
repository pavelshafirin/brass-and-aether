// Block-out kit for the Court buildings' redesign (DESIGN.md section 9, "Court buildings"): flat-shaded low shapes in
// rough material colours, to judge form, scale and reading from the game camera before any detail. Not game models.
import * as C from '../court.js';

export const PI = Math.PI, TAU = PI * 2;
// rough material colours (sRGB)
export const COL = {
  rock: 0x857f72, rockD: 0x5f5a50, rockL: 0x9c968a, moss: 0x5a6b32, mossD: 0x46552a, fern: 0x4f6e2e, leaf: 0x4a6430,
  earth: 0x6a573e, path: 0x8a7656, mud: 0x4e3f2c, cave: 0x16120e, bark: 0x54432f, barkL: 0x6e5c45, dead: 0x8c7f6c,
  wood: 0x8a6c48, hide: 0xb29672, hideD: 0x8e7556, straw: 0xb8a06a, bone: 0xd6cbb0, boneD: 0xb3a688, ash: 0x4a4440,
  stone: 0x9a958a, thorn: 0x3e3a22, cane: 0x4a4a26, vine: 0x5c6a2a, figure: 0x6a5a48, rune: 0x9ff0d8,
};
export function kit(K, seed = 1) {
  const T = K.THREE, mats = {}, n3 = C.noise3(seed), R = C.rng(seed);
  const mat = (name, o = {}) => mats[name] || (mats[name] = K.M.custom(Object.assign({ name: 'bo.' + name, color: COL[name] ?? 0xffffff, rough: 0.95, ao: 1, grime: 0 }, o)));
  const team = () => mats.team || (mats.team = K.M.custom({ name: 'bo.team', color: 0xffffff, team: 1, rough: 0.9, side: 'double' }));
  const glow = (c, day = 0.6, night = 2) => K.M.glow ? K.M.glow(c, day, { night }) : K.M.custom({ name: 'bo.glow' + c, color: c, emissive: c });
  // flat shading: every triangle its own normal
  const flat = (g) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute && h.attributes.normal && h.deleteAttribute('normal'); h.computeVertexNormals(); return h; };
  const put = (g, m, o = {}) => K.mesh(flat(g), m, Object.assign({ bone: 'b' }, o));
  // a lumpy rock: an icosahedron pushed about by noise, then scaled; base flattened at y = 0 when o.sit
  const rock = (sx, sy, sz, o = {}) => {
    const g = new T.IcosahedronGeometry(1, o.detail ?? 1), P = g.attributes.position, s = o.seed ?? R() * 100;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + (C.fbm3(n3, x * 1.3 + s, y * 1.3, z * 1.3, 2) - 0.5) * (o.rough ?? 0.6);
      P.setXYZ(i, x * k * sx, Math.max(o.sit ? -0.15 : -9, y * k) * sy, z * k * sz); }
    return g;
  };
  // a weathered block (limestone ledges, slabs): a box with its corners and edges pushed about by noise; o.y0 puts
  // its bottom at that height
  const slab = (w, h, d, o = {}) => {
    const g = new T.BoxGeometry(w, h, d, o.sx ?? 2, 1, o.sz ?? 2), P = g.attributes.position, s = o.seed ?? R() * 100, a = o.rough ?? 0.07;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = (q) => (C.fbm3(n3, x * 2.1 + s + q, y * 2.1, z * 2.1, 2) - 0.5) * 2 * a;
      P.setXYZ(i, x + n(1) * (1 + Math.abs(y) * 2), y + n(2) * 0.6, z + n(3) * (1 + Math.abs(y) * 2)); }
    if (o.y0 !== undefined) g.translate(0, o.y0 + h / 2, 0);
    return g;
  };
  // a tapered limb along a path (trunks, roots, poles, canes)
  const limb = (pts, r0, r1 = r0, seg = 5, steps) => C.sweep(K, pts, (t) => C.lerp(r0, r1, t), { seg, steps: steps ?? Math.max(2, pts.length * 2) });
  // a pole between two points
  const pole = (a, b, r = 0.025, seg = 5) => limb([a, b], r, r * 0.85, seg, 1);
  // a flat quad from four corners (cloth, hides, roofs, slabs)
  const quad = (p0, p1, p2, p3) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...p0, ...p1, ...p2, ...p0, ...p2, ...p3], 3)); return g; };
  // a ground patch: an irregular flat disc a hair above the ground
  const patch = (r, o = {}) => { const n = o.n ?? 10, pos = [], s = R() * 50; for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, k0 = 1 + (C.fbm3(n3, Math.cos(a0) + s, Math.sin(a0), 0, 2) - 0.5) * 0.8, k1 = 1 + (C.fbm3(n3, Math.cos(a1) + s, Math.sin(a1), 0, 2) - 0.5) * 0.8;
    pos.push(0, 0, 0, Math.cos(a1) * r * k1 * (o.sx ?? 1), 0, -Math.sin(a1) * r * k1 * (o.sz ?? 1), Math.cos(a0) * r * k0 * (o.sx ?? 1), 0, -Math.sin(a0) * r * k0 * (o.sz ?? 1)); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g; };
  // a strip of ground between points (paths)
  const strip = (pts, w) => { const pos = []; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bz - az, dz = -(bx - ax), l = Math.hypot(dx, dz) || 1, wa = w * (1 - 0.3 * i / pts.length), ux = dx / l * wa / 2, uz = dz / l * wa / 2;
    pos.push(ax - ux, 0, az - uz, bx - ux, 0, bz - uz, bx + ux, 0, bz + uz, ax - ux, 0, az - uz, bx + ux, 0, bz + uz, ax + ux, 0, az + uz); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g; };
  // a person-sized figure (0.7 tiles): body, head, hood; o.bow adds a bow
  const figure = (o = {}) => { const B = []; B.push(new T.CylinderGeometry(0.07, 0.1, 0.42, 6).translate(0, 0.33, 0), new T.CylinderGeometry(0.04, 0.05, 0.14, 5).translate(-0.04, 0.07, 0), new T.CylinderGeometry(0.04, 0.05, 0.14, 5).translate(0.04, 0.07, 0), new T.SphereGeometry(0.065, 6, 4).translate(0, 0.62, 0), new T.ConeGeometry(0.08, 0.14, 6).translate(0, 0.7, -0.01));
    return B; };
  return { T, R, n3, mat, team, glow, flat, put, rock, slab, limb, pole, quad, patch, strip, figure, lerp: C.lerp, hash: C.hash };
}
// meta for a block-out (one LOD for now, so all are checked against the large budget)
export const boMeta = (id, name, size, height) => ({ id, name, kind: 'building', faction: 'court', class: 'building-large', size, radius: size * 0.45, height, clips: { idle: { dur: 2, loop: true, fps: 4 } } });
export const pose = () => {};
