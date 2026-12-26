// Rock: boulders, layered outcrops, scree, standing stones and stone rings, weathered pinnacles, basalt columns (the
// volcanic maps' formations), icy crags (the snow maps'), and the cliff kit WORLD dresses its cliffs with: ledges,
// rim caps that overhang, faces with vertical jointing and rubble skirts for the foot.
//
// Every rock is cut, not blobbed: an ellipsoid is sliced by a handful of planes (the fracture faces, kept flat and
// crisp by creased normals), weathered by a little noise, and sedimentary kinds are stepped into beds. The material is
// world-space triplanar (no UVs needed, the same grain at any scale or stretch) with bedding bands across world height
// in the shader, so a cliff and the boulders fallen from it show the same strata. Colour comes from the theme's rock
// palette in vertex colours, with occlusion low down and in hollows, lichen or varnish on top.
import { THREE, BGU, TAU, Parts, envMat, place, geo, clamp, lerp, smooth, rng, lin, mixc, theme, snowUniform, K } from './common.js';
import { rockTex, mottle } from './tex.js';
const V = THREE.Vector3;

const KINDS = {
  boulder: { name: 'Boulder', variants: 4 },
  outcrop: { name: 'Layered outcrop', variants: 3 },
  scree: { name: 'Scree', variants: 3 },
  standing: { name: 'Standing stone', variants: 3, themes: ['temperate', 'autumn', 'snow', 'desert'] },
  ring: { name: 'Ring of standing stones', variants: 2, themes: ['temperate', 'autumn', 'snow'] },
  pinnacle: { name: 'Weathered pinnacle', variants: 3, themes: ['temperate', 'autumn', 'desert'] },
  basalt: { name: 'Basalt columns', variants: 3, themes: ['volcanic'] },
  crag: { name: 'Icy crag', variants: 3, themes: ['snow'] },
  ledge: { name: 'Cliff kit: ledge', variants: 3 },
  cap: { name: 'Cliff kit: rim cap', variants: 3 },
  face: { name: 'Cliff kit: jointed face', variants: 3 },
  skirt: { name: 'Cliff kit: rubble skirt', variants: 3 },
};
export const meta = { family: 'rocks', kinds: KINDS };

export function rockMat(th, o = {}) {
  const t = rockTex(), T = theme(th);
  return envMat(`rock:${th}:${o.strata ? 1 : 0}:${o.ice ? 1 : 0}`, { map: t.map, roughness: o.ice ? 0.25 : 0.88, metalness: 0, color: o.ice ? 0xcfe6f4 : 0xffffff },
    { tri: true, bump: t.bump, bumpK: 1.6, triScale: 0.55, strata: o.strata ? [3.2, 0.13, 0.35, 0] : null, snow: T.snow > 0, snowU: snowUniform(th), snowLo: 0.42 });
}

// a fractured rock: ellipsoid (sx, sy, sz) at icosphere detail d, cut by n planes (o.top: a flat top too), weathered
export function chunk(R, d, sx, sy, sz, o = {}) {
  let g = new THREE.IcosahedronGeometry(1, d);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = BGU.mergeVertices(g);
  const P = g.attributes.position, nz = K.noise2(Math.floor(R() * 1000), 8), p = new V();
  // overall lumpiness first (big, gentle), then the cuts
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    // o.box: a rounded block rather than an egg (superellipsoid), for slabs, stones and cliff pieces
    if (o.box) { const e = o.box; p.multiplyScalar(1 / Math.pow(Math.pow(Math.abs(p.x), e) + Math.pow(Math.abs(p.y), e) + Math.pow(Math.abs(p.z), e), 1 / e)); }
    const k = 1 + (K.fbm(nz, p.x * 1.2 + 4, p.z * 1.2 + p.y * 1.4 + 4, 3) - 0.5) * (o.lump === undefined ? 0.45 : o.lump);
    P.setXYZ(i, p.x * sx * k, p.y * sy * k, p.z * sz * k);
  }
  const planes = [];
  const n = (o.cuts === undefined ? 6 : o.cuts) + 3;
  for (let c = 0; c < n; c++) {
    const a = R() * TAU, e = (R() - 0.5) * (o.flatSides ? 0.4 : 1.6);
    const nn = new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
    const ext = Math.abs(nn.x) * sx + Math.abs(nn.y) * sy + Math.abs(nn.z) * sz;
    planes.push([nn, ext * (o.deep ? 0.42 + R() * 0.3 : 0.5 + R() * 0.3)]);
  }
  if (o.top) planes.push([new V((R() - 0.5) * 0.25, 1, (R() - 0.5) * 0.25).normalize(), sy * o.top]);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    for (const [nn, d0] of planes) { const s = p.dot(nn); if (s > d0) p.addScaledVector(nn, d0 - s); }
    // beds: the outline steps in and out layer by layer, so a cut face shows its ledges
    if (o.beds) { const L = Math.floor((p.y + 9.37) / o.beds), f = 1 - 0.09 * K.hash(L, 17) - 0.05 * smooth(1 - Math.abs(((p.y + 9.37) / o.beds - L) - 0.5) * 2) ; p.x *= f; p.z *= f; }
    P.setXYZ(i, p.x, p.y, p.z);
  }
  // fine weathering last (does not soften the fracture faces much)
  for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); const w = (K.hash(i, 5) - 0.5) * (o.grit || 0.015); P.setXYZ(i, p.x + w, p.y + w * 0.5, p.z - w); }
  g = BGU.toCreasedNormals(g, o.crease || 0.55);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
const DET = (lod, big) => lod === 0 ? (big ? 4 : 3) : lod === 1 ? (big ? 2 : 2) : 1;
// rock colour per vertex: the theme's rock tone, darker low down and underneath, lichen (or desert varnish) on top
// the cliffs' own stone (the ground's painted face colour, terrain_field.js P[theme].face, a shade darker as the ground
// shader draws it), so a ledge or the talus reads as part of the face and not as a grey stone laid on it
const FACE = { temperate: 0x7e705c, autumn: 0x7a6a58, snow: 0x6a7080, desert: 0x9a6a4c, volcanic: 0x3e3836 };
export function rockColor(th, v, H, o = {}) {
  const T = theme(th), base = o.face ? mixc(lin(T.rock[v % T.rock.length]), lin(FACE[th] || FACE.temperate), 0.75) : lin(T.rock[v % T.rock.length]), lich = th === 'desert' ? lin(0x5a3a28) : th === 'volcanic' ? lin(0x6a5a3a) : lin(0x8a9058);
  return (p, n) => {
    const y = clamp((p.y + 0.05) / Math.max(0.1, H)), ao = lerp(0.55, 1.05, smooth(y * 1.4)) * lerp(0.72, 1, clamp(n.y * 0.5 + 0.6));
    const sp = K.hash(Math.floor(p.x * 9 + 50), Math.floor(p.z * 9 + 50) + Math.floor(p.y * 9) * 101);
    const l = (o.lichen === undefined ? 0.5 : o.lichen) * smooth((n.y - 0.35) * 3) * (sp > 0.55 ? 1 : 0.2);
    const c = mixc(base, lich, l * 0.6);
    return [c[0] * ao, c[1] * ao, c[2] * ao];
  };
}

function boulder(parts, th, lod, R, v) {
  const s = 0.38 + R() * 0.32, g = chunk(R, DET(lod), s * (1 + R() * 0.4), s * (0.6 + R() * 0.3), s, { cuts: 5 + (R() * 4 | 0), deep: true, box: v % 2 ? 3 : 2 });
  g.translate(0, s * 0.35, 0);
  parts.add(rockMat(th), g, { color: rockColor(th, v, s * 1.2) });
  if (lod === 0 && R() < 0.7) { const g2 = chunk(R, 2, s * 0.35, s * 0.25, s * 0.3, { cuts: 4 }); g2.translate(s * 0.9, s * 0.1, s * 0.4); parts.add(rockMat(th), g2, { color: rockColor(th, v, s) }); }
}
function outcrop(parts, th, lod, R, v) {
  const H = 0.7 + R() * 0.5, m = rockMat(th, { strata: true });
  const n = lod === 2 ? 2 : 3 + (R() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const w = 0.5 + R() * 0.5, h = H * (i ? 0.5 + R() * 0.4 : 1), g = chunk(R, DET(lod, i === 0), w * 1.3, h, w, { cuts: 5, top: 0.75, beds: 0.16, lump: 0.25, flatSides: true, box: 4, deep: true });
    g.translate((R() - 0.5) * 1.2 * (i ? 1 : 0), h * 0.6, (R() - 0.5) * 0.9 * (i ? 1 : 0));
    parts.add(m, g, { color: rockColor(th, v, H * 1.4) });
  }
}
function scree(parts, th, lod, R, v) {
  const m = rockMat(th), n = lod === 0 ? 18 : lod === 1 ? 8 : 3;
  for (let i = 0; i < n; i++) {
    const s = 0.05 + R() * R() * 0.16, a = R() * TAU, d = Math.sqrt(R()) * 0.75;
    const g = chunk(R, lod === 0 ? 1 : 0, s * 1.3, s * 0.6, s, { cuts: 4, lump: 0.3, crease: 0.4, deep: true });
    place(g, { p: [Math.cos(a) * d, s * 0.3, Math.sin(a) * d * 0.7], r: [(R() - 0.5) * 0.6, R() * TAU, (R() - 0.5) * 0.6] });
    parts.add(m, g, { color: rockColor(th, v + i, 0.3, { lichen: 0.2 }) });
  }
}
function standing(parts, th, lod, R, v, at, lean) {
  const h = 1.0 + R() * 0.5, w = 0.32 + R() * 0.1, g = chunk(R, DET(lod), w, h * 0.5, w * 0.55, { cuts: 6, top: 0.8, flatSides: true, lump: 0.25, box: 3.5, deep: true });
  g.translate(0, h * 0.42, 0);
  place(g, { p: at || [0, 0, 0], r: [lean !== undefined ? lean : (R() - 0.5) * 0.15, R() * TAU, (R() - 0.5) * 0.12] });
  parts.add(rockMat(th), g, { color: rockColor(th, v, h, { lichen: 0.9 }) });
}
function ring(parts, th, lod, R, v) {
  const n = 6 + v, r = 1.6;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R() * 0.2;
    if (i === 1) { const g = chunk(R, DET(lod), 0.3, 0.55, 0.18, { cuts: 6, top: 0.9, flatSides: true, box: 3.5 }); place(g, { p: [Math.cos(a) * r, 0.15, Math.sin(a) * r], r: [Math.PI / 2 - 0.1, a, 0] }); parts.add(rockMat(th), g, { color: rockColor(th, v, 0.6, { lichen: 1 }) }); continue; }   // one has fallen
    standing(parts, th, lod, R, v, [Math.cos(a) * r, 0, Math.sin(a) * r], (R() - 0.5) * 0.2);
  }
}
function pinnacle(parts, th, lod, R, v) {
  const H = 2.2 + R() * 0.8, m = rockMat(th, { strata: true }), n = lod === 2 ? 1 : 2 + (R() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const h = H * (i ? 0.45 + R() * 0.3 : 1), w = (i ? 0.35 : 0.55) * (0.85 + R() * 0.3);
    const g = chunk(R, DET(lod, !i), w, h * 0.5, w * 0.85, { cuts: 7, beds: 0.22, lump: 0.3, flatSides: true, box: 3, deep: true });
    // a spire: narrower toward the top, leaning a little
    const P = g.attributes.position, lean = (R() - 0.5) * 0.3;
    for (let j = 0; j < P.count; j++) { const y = P.getY(j) / (h * 0.5), k = lerp(1.1, 0.45, (y + 1) / 2); P.setXYZ(j, P.getX(j) * k + lean * (y + 1), P.getY(j), P.getZ(j) * k); }
    g.computeVertexNormals();
    g.translate(i ? (R() - 0.5) * 1.1 : 0, h * 0.48, i ? (R() - 0.5) * 0.9 : 0);
    parts.add(m, g, { color: rockColor(th, v, H, { lichen: 0.25 }) });
  }
}
// basalt: tight clusters of hexagonal columns, tallest in the middle, tops tilted, joints across them
function basalt(parts, th, lod, R, v) {
  const m = rockMat(th), n = lod === 0 ? 14 : lod === 1 ? 9 : 4, r0 = 0.17, H = 1.6 + R() * 0.8;
  const cells = [];
  for (let q = -3; q <= 3; q++) for (let s = -3; s <= 3; s++) { const x = (q + s * 0.5) * r0 * 1.78, z = s * r0 * 1.54, d = Math.hypot(x, z); if (d < 0.75) cells.push([x, z, d]); }
  cells.sort((a, b) => a[2] - b[2]);
  for (const [x, z, d] of cells.slice(0, n)) {
    const h = H * (1 - d * 0.9) * (0.6 + R() * 0.4), segs = lod === 0 ? Math.max(1, Math.round(h / 0.35)) : 1;
    const g = new THREE.CylinderGeometry(r0 * 0.97, r0, h, 6, segs, false);
    // the joints: each drum a hair narrower at its top, so a seam shows
    const P = g.attributes.position;
    if (segs > 1) for (let i = 0; i < P.count; i++) { const y = (P.getY(i) / h + 0.5) * segs, f = y - Math.floor(y); if (f < 0.02 && y > 0.5 && y < segs - 0.5) { P.setX(i, P.getX(i) * 0.9); P.setZ(i, P.getZ(i) * 0.9); } }
    const tilt = (R() - 0.5) * 0.25;
    for (let i = 0; i < P.count; i++) if (P.getY(i) > h / 2 - 1e-3) P.setY(i, P.getY(i) + P.getX(i) * tilt);
    g.deleteAttribute('normal'); const g2 = BGU.toCreasedNormals(BGU.mergeVertices(g), 0.5); g2.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g2.attributes.position.count * 2), 2));
    place(g2, { p: [x, h / 2 - 0.05, z], r: [0, Math.PI / 6, 0] });
    parts.add(m, g2, { color: rockColor(th, v, H, { lichen: 0.1 }) });
  }
  if (lod < 2) for (let i = 0; i < (lod ? 2 : 5); i++) { const g = new THREE.CylinderGeometry(r0, r0, 0.3 + R() * 0.3, 6); g.rotateZ(Math.PI / 2); place(g, { p: [(R() - 0.5) * 1.8, r0 * 0.85, 0.7 + R() * 0.3], r: [0, R() * TAU, 0] }); parts.add(m, g, { color: rockColor(th, v, 1) }); }   // fallen drums
}
function crag(parts, th, lod, R, v) {
  pinnacle(parts, th, lod, R, v);
  const m = rockMat(th, { ice: true }), n = lod === 2 ? 1 : 3 + (R() * 3 | 0);
  for (let i = 0; i < n; i++) { const h = 0.4 + R() * 0.6, g = chunk(R, lod ? 1 : 2, 0.1 + R() * 0.08, h * 0.5, 0.08, { cuts: 5, lump: 0.1, crease: 0.4, deep: true, box: 1.2 }); { const P = g.attributes.position; for (let j = 0; j < P.count; j++) { const t = clamp(P.getY(j) / h + 0.5); P.setX(j, P.getX(j) * (1.2 - t)); P.setZ(j, P.getZ(j) * (1.2 - t)); } g.computeVertexNormals(); } place(g, { p: [(R() - 0.5) * 1.2, h * 0.4, 0.3 + R() * 0.4], r: [(R() - 0.5) * 0.5, R() * TAU, (R() - 0.5) * 0.5] }); parts.add(m, g, { color: [0.85, 0.95, 1.05] }); }
}
// the cliff kit: unit pieces, two tiles long (x) along the cliff, made to be scaled and repeated by WORLD
function ledge(parts, th, lod, R, v) {
  // a shelf of the face's beds standing proud of it: two or three courses, each a little set back from the one below,
  // their fronts broken; the back is sunk in the face, so only the stepped front and the tops show
  const m = rockMat(th, { strata: true }), n = lod === 2 ? 1 : 1 + (R() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const hh = 0.09 + R() * 0.05, g = chunk(R, DET(lod, i === 0), 1.0 - i * 0.12 - R() * 0.1, hh, 0.36, { cuts: 7, top: 0.8, beds: 0.07, flatSides: true, lump: 0.22, box: 5, deep: true });
    g.translate((R() - 0.5) * 0.2, hh * 0.9 + i * hh * 1.55, 0.12 - i * 0.07); parts.add(m, g, { color: rockColor(th, v, 0.5, { face: true, lichen: 0.35 }) });
  }
}
function cap(parts, th, lod, R, v) {
  // a rim block: flat on top (the ground meets it), its front broken and leaning out over the face
  const m = rockMat(th, { strata: true });
  const g = chunk(R, DET(lod, true), 1.05, 0.3, 0.5, { cuts: 6, top: 0.9, beds: 0.14, lump: 0.25, box: 4 });
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getZ(i) > 0) P.setZ(i, P.getZ(i) + Math.max(0, P.getY(i) + 0.1) * 0.35);
  g.computeVertexNormals(); g.translate(0, 0.2, 0);
  parts.add(m, g, { color: rockColor(th, v, 0.6, { lichen: 0.7 }) });
}
function face(parts, th, lod, R, v) {
  // a slab of face with vertical joints: three or four columns of rock side by side, a little in and out
  const m = rockMat(th, { strata: true }), n = lod === 2 ? 2 : 3 + (R() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const w = 2.1 / n, g = chunk(R, DET(lod), w * 0.7, 0.8, 0.28, { cuts: 6, flatSides: true, beds: 0.18, lump: 0.2, box: 5, deep: true });
    g.translate(-1.05 + (i + 0.5) * w, 0.75, (R() - 0.5) * 0.12); parts.add(m, g, { color: rockColor(th, v, 1.6, { lichen: 0.3 }) });
  }
}
function skirt(parts, th, lod, R, v) {
  // a talus of fallen rock along the foot: a long low mound of small stones with a few big blocks
  const m = rockMat(th), n = lod === 0 ? 26 : lod === 1 ? 10 : 4;
  for (let i = 0; i < n; i++) {
    const s = (i < 3 ? 0.22 + R() * 0.15 : 0.06 + R() * 0.1), x = (R() - 0.5) * 2, z = -0.1 + R() * R() * 0.8;
    // (the small stones are a few pixels across from the game camera: the plainest chunk at the middle level, 20
    // triangles against 80; the three big blocks keep theirs)
    const g = chunk(R, i < 3 && lod === 0 ? 2 : lod === 2 || (lod === 1 && i >= 3) ? 0 : 1, s * 1.2, s * 0.7, s, { cuts: 5, lump: 0.3, crease: 0.45, deep: true, box: 2.5 });
    place(g, { p: [x, s * 0.4 + (0.6 - z) * 0.15, z], r: [(R() - 0.5) * 0.5, R() * TAU, (R() - 0.5) * 0.5] });
    parts.add(m, g, { color: rockColor(th, v + i, 0.5, { lichen: 0.15, face: true }) });
  }
}

const built = new Map();
export function reset() { built.clear(); }
export function build(Kk, o = {}) {
  const kind = o.kind || 'boulder', lod = o.lod === undefined ? 1 : Math.min(2, o.lod), v = (o.variant || 0) % KINDS[kind].variants, th = o.theme || 'temperate', seed = o.seed === undefined ? 1 : o.seed;
  const key = [kind, lod, v, th, seed].join('|');
  if (built.has(key)) return built.get(key);
  const R = rng(seed * 6007 + v * 977 + kind.length * 13 + kind.charCodeAt(1)), parts = new Parts();
  ({ boulder, outcrop, scree, standing, ring, pinnacle, basalt, crag, ledge, cap, face, skirt })[kind](parts, th, lod, R, v);
  const out = parts.finish();
  built.set(key, out);
  return out;
}
