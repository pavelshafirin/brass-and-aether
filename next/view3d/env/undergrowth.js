// Undergrowth and ground cover: bushes, ferns, tall grass, reeds and rushes for shores, wild flowers, toadstools,
// fallen logs, stumps, snow drifts, ice and cactus. Each is small (a bush is half a tile), dressed by the theme (a
// bush is green in summer, russet in autumn, grey-olive in the desert, bare and snow-capped in the snow, ash-grey on
// volcanic ground) and comes at three LODs: LOD 0 up to about 700 triangles, LOD 1 up to 160, LOD 2 up to 40.
// Leafy things sway in the wind and are lit like the ground they grow from, so a clump never shows a dark back.
import { THREE, TAU, Parts, envMat, tube, card, geo, place, clamp, lerp, smooth, rng, lin, mixc, theme, snowUniform } from './common.js';
import { bark, leafAtlas, twigAtlas, groundAtlas, GCELL, CELLS, mottle, endGrain, driftTex } from './tex.js';
const V = THREE.Vector3;

const KINDS = {
  bush: { name: 'Bush', variants: 4 },
  fern: { name: 'Ferns', variants: 3, themes: ['temperate', 'autumn'] },
  grass: { name: 'Tall grass', variants: 4 },
  reeds: { name: 'Reeds and rushes (shore)', variants: 3, themes: ['temperate', 'autumn', 'desert'] },
  flowers: { name: 'Wild flowers', variants: 3, themes: ['temperate'] },
  mushrooms: { name: 'Toadstools', variants: 3, themes: ['temperate', 'autumn'] },
  log: { name: 'Fallen log', variants: 3 },
  stump: { name: 'Stump', variants: 3 },
  drift: { name: 'Snow drift (low, feathered)', variants: 3, themes: ['snow'] },
  ice: { name: 'Ice slabs', variants: 3, themes: ['snow'] },
  cactus: { name: 'Cactus', variants: 3, themes: ['desert'] },
};
export const meta = { family: 'undergrowth', kinds: KINDS };

const sn = (th) => theme(th).snow > 0;
function gcMat(th) { return envMat('gc:' + th, { map: groundAtlas(), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85 }, { wind: true, noflip: true, snow: sn(th), snowU: snowUniform(th), snowLo: 0.75 }); }
function barkMat(kind, th) { const b = bark(kind); return envMat(`ubark:${kind}:${th}`, { map: b.map, roughness: 0.95 }, { bump: b.bump, bumpK: 2, snow: sn(th), snowU: snowUniform(th), snowLo: 0.5 }); }
const plain = (key, p, th, f = {}) => envMat(key + ':' + th, Object.assign({ roughness: 0.8 }, p), Object.assign({ snow: sn(th), snowU: snowUniform(th) }, f));

// a clump of upright cards from one root: blades of grass, reeds, fern fronds. n cards turned round the clump, each
// leaning out by `lean` and bowed; colours by tint.
function clump(parts, mat, cell, R, o) {
  for (let i = 0; i < o.n; i++) {
    const a = i / o.n * TAU + R() * 0.8, out = new V(Math.cos(a), 0, Math.sin(a)), h = o.h * (0.75 + R() * 0.45), w = o.w * (0.8 + R() * 0.4);
    const lean = o.lean * (0.6 + R() * 0.8), up = new V(out.x * lean, 1, out.z * lean).normalize();
    const side = new V(-Math.sin(a), 0, Math.cos(a));
    const base = new V((R() - 0.5) * o.spread, 0, (R() - 0.5) * o.spread).addScaledVector(out, o.r0 || 0);
    const nrm = new V(out.x * 0.3, 1, out.z * 0.3).normalize();
    const g = card(base.clone().addScaledVector(up, h * 0.5), side.multiplyScalar(w * 0.5), up.clone().multiplyScalar(h * 0.5), cell, nrm, o.bend === undefined ? -0.06 : o.bend);
    const t = o.tint ? o.tint(R) : [1, 1, 1];
    parts.add(mat, g, { color: (p) => { const k = lerp(o.ao || 0.55, 1.05, clamp(p.y / (h || 1))); return [t[0] * k, t[1] * k, t[2] * k]; }, wind: (p) => [0.06 * Math.pow(clamp(p.y / 0.8), 2) * (o.sway || 1), 0.5] });
  }
}

// ---- a bush: short twigs from the ground carrying leaf cards in a domed mass (or bare twigs with snow on them)
function bush(parts, th, lod, R, v) {
  const T = theme(th), leaf = th === 'autumn' ? (v % 2 ? 'autumn' : 'oak') : th === 'desert' || th === 'volcanic' ? 'scrub_dry' : th === 'snow' ? null : (v % 2 ? 'broadleaf' : 'birch');
  const rad = 0.38 + R() * 0.2, H = 0.42 + R() * 0.25, bm = barkMat('thorn', th), c = new V(0, H * 0.55, 0);
  const stems = lod ? 0 : 5 + (R() * 3 | 0);
  for (let i = 0; i < stems; i++) {
    const a = R() * TAU, e = 0.3 + R() * 0.6, L = H * (0.45 + R() * 0.25);
    const pts = [[0, 0, 0], [Math.cos(a) * Math.sin(e) * L * 0.5, L * 0.5, Math.sin(a) * Math.sin(e) * L * 0.5], [Math.cos(a) * Math.sin(e) * L, L * Math.cos(e) + 0.1, Math.sin(a) * Math.sin(e) * L]];
    parts.add(bm, tube(pts, [0.025, 0.016, 0.006], { seg: 4 }), { color: [0.7, 0.7, 0.7], wind: (p) => [0.03 * p.y, 0] });
  }
  const m = leaf ? envMat(`bleaf:${leaf}:${th}`, { map: leafAtlas(leaf), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.8 }, { wind: true, noflip: true, snow: sn(th), snowU: snowUniform(th), snowLo: 0.35 })
    : envMat(`btwig:${th}`, { map: twigAtlas('bare'), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9 }, { wind: true, noflip: true, snow: sn(th), snowU: snowUniform(th), snowLo: 0.2 });
  const n = lod === 0 ? (leaf ? 70 : 26) : lod === 1 ? 14 : 4, size = lod === 0 ? 0.36 : lod === 1 ? 0.55 : 0.8;
  const tint = th === 'volcanic' ? [0.72, 0.7, 0.66] : th === 'desert' ? [1.0, 0.96, 0.86] : [1, 1, 1];
  for (let i = 0; i < n; i++) {
    // cards on a dome: denser and lighter on top, a few drooping at the skirt
    const a = R() * TAU, e = Math.acos(1 - R() * 1.1), r = rad * (0.55 + R() * 0.45);
    const p = new V(Math.cos(a) * Math.sin(e) * r, H * 0.25 + Math.cos(e) * H * 0.75 * (0.6 + R() * 0.4), Math.sin(a) * Math.sin(e) * r);
    const nrm = new V(p.x / rad, (p.y - c.y) / H + 0.5, p.z / rad).normalize();
    const up = nrm.clone().lerp(new V(0, 1, 0), 0.4).normalize(), ax = new V().crossVectors(up, new V(R() - 0.5, R() - 0.5, R() - 0.5)).normalize().multiplyScalar(size * 0.5);
    const cell = CELLS[lod ? 2 + (R() * 2 | 0) : (R() * 4 | 0)];
    const k = lerp(0.5, 1.05, clamp(p.y / H)) * (0.88 + R() * 0.22);
    parts.add(m, card(p.clone().addScaledVector(up, -size * 0.15), ax, up.clone().multiplyScalar(size * 0.5), cell, nrm, 0.05), { color: [tint[0] * k, tint[1] * k, tint[2] * k], wind: (q) => [0.035 * clamp(q.y / H), 1] });
  }
}

// ---- a fern: fronds arching out of a crown, the youngest still curled up in the middle
function fern(parts, th, lod, R) {
  const m = gcMat(th), n = lod === 0 ? 11 : lod === 1 ? 6 : 3;
  const tint = th === 'autumn' ? (r) => [1.15 + r() * 0.2, 0.85, 0.5] : (r) => [0.95 + r() * 0.1, 1, 0.9];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R() * 0.5, L = 0.42 + R() * 0.2, e = 0.5 + R() * 0.5;
    const out = new V(Math.cos(a), 0, Math.sin(a)), up = new V(out.x * Math.sin(e), Math.cos(e), out.z * Math.sin(e));
    const side = new V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(L * 0.42);
    const t = tint(R);
    const g = card(up.clone().multiplyScalar(L * 0.5), side, up.clone().multiplyScalar(L * 0.5), GCELL.fern, new V(out.x * 0.3, 1, out.z * 0.3).normalize(), -0.18);
    parts.add(m, g, { color: (p) => { const k = lerp(0.55, 1.05, clamp(p.y / 0.35)); return [t[0] * k, t[1] * k, t[2] * k]; }, wind: (p) => [0.04 * clamp(p.y / 0.4), 0.7] });
  }
}

// ---- grasses, reeds and flowers: clumps of blade cards (dry in the desert, the snow and on ash)
function grass(parts, th, lod, R, kind, v) {
  const m = gcMat(th), dry = theme(th).dry >= 0.4, L = lod === 0 ? 1 : lod === 1 ? 0.5 : 0.25;
  const tint = th === 'volcanic' ? () => [0.75, 0.72, 0.65] : th === 'snow' ? () => [1.0, 0.95, 0.85] : th === 'autumn' ? (r) => [1.05 + r() * 0.1, 0.98, 0.8] : (r) => [0.95 + r() * 0.12, 1, 0.95];
  if (kind === 'reeds') {
    const cl = lod ? 2 : 4;
    for (let c = 0; c < cl; c++) { const ox = (R() - 0.5) * 0.7, oz = (R() - 0.5) * 0.7; const sub = new Parts(); clump(sub, m, GCELL.reed, R, { n: Math.max(2, Math.round(5 * L)), h: 0.95 + R() * 0.3, w: 0.42, lean: 0.12, spread: 0.1, tint, sway: 1.4 }); for (const [mm, gs] of sub.by) for (const g of gs) parts.add(mm, g.translate(ox, 0, oz)); }
    return;
  }
  if (kind === 'flowers') {
    clump(parts, m, GCELL.grass, R, { n: Math.max(2, Math.round(8 * L)), h: 0.32, w: 0.45, lean: 0.35, spread: 0.35, tint });
    clump(parts, m, v % 2 ? GCELL.flowerB : GCELL.flowerA, R, { n: Math.max(2, Math.round(9 * L)), h: 0.34, w: 0.42, lean: 0.25, spread: 0.55, tint: () => [1, 1, 1] });
    return;
  }
  const cell = dry ? (v % 2 ? GCELL.dry : GCELL.stems) : v === 3 ? GCELL.weed : GCELL.grass;
  clump(parts, m, cell, R, { n: Math.max(3, Math.round(10 * L)), h: dry ? 0.45 : 0.5, w: 0.5, lean: 0.4, spread: 0.3, tint });
  if (!dry && lod === 0) clump(parts, m, GCELL.dry, R, { n: 3, h: 0.55, w: 0.4, lean: 0.3, spread: 0.2, tint });           // last year's dead stems
}

// ---- toadstools: a little cluster or a fairy ring, red with white flecks or buff brown
function mushrooms(parts, th, lod, R, v) {
  const cap = plain('mcap', { color: 0xffffff, roughness: 0.55 }, th), stem = plain('mstem', { color: 0xe8e0cc, roughness: 0.85 }, th);
  const red = v !== 1, n = lod === 2 ? 2 : v === 2 ? (lod ? 6 : 10) : (lod ? 3 : 6), seg = lod ? 5 : 8;
  for (let i = 0; i < n; i++) {
    const a = v === 2 ? i / n * TAU : R() * TAU, d = v === 2 ? 0.45 + R() * 0.08 : R() * 0.18, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.06 + R() * 0.08, r = 0.03 + R() * 0.035;
    parts.add(stem, place(new THREE.CylinderGeometry(r * 0.35, r * 0.45, h, seg / 2 | 0, 1, true), { p: [x, h / 2, z] }), { color: [0.95, 0.92, 0.85] });
        const lg = new THREE.LatheGeometry([[0.001, 0.62], [r * 0.5, 0.55], [r * 0.85, 0.38], [r, 0.12], [r * 0.92, 0], [r * 0.3, 0.05]].map(([px, py]) => new THREE.Vector2(px, py * r * (red ? 1.1 : 0.9))), seg);
    const col = red ? lin(0xb8301e) : lin(0xa07850);
    parts.add(cap, place(lg, { p: [x, h, z], r: [(R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3] }), { color: (p, nn) => nn.y < -0.2 ? [0.9, 0.85, 0.75] : col });
    if (red && lod === 0 && v !== 2) for (let k = 0; k < 3; k++) { const b = R() * TAU, q = R() * 0.7; parts.add(stem, place(new THREE.SphereGeometry(r * 0.12, 5, 3), { p: [x + Math.cos(b) * q * r, h + r * 0.62 * (1.1 - q * q * 0.55), z + Math.sin(b) * q * r], s: [1, 0.4, 1] }), { color: [1, 1, 1] }); }
  }
}

// ---- a fallen log: bark, a broken end and a sawn one showing the rings, moss on top in damp themes, a stub of bough
function log(parts, th, lod, R, v) {
  const kind = th === 'volcanic' ? 'char' : th === 'desert' ? 'thorn' : v === 1 ? 'birch' : 'oak', bm = barkMat(kind, th), L = 1.1 + R() * 0.5, r = 0.12 + R() * 0.05;
  const mossy = th === 'temperate' || th === 'autumn', seg = lod === 0 ? 12 : lod === 1 ? 6 : 4, n = lod ? 2 : 6;
  const pts = [], rad = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([(t - 0.5) * L, r * 0.85 + Math.sin(t * 3) * 0.02, Math.sin(t * 2.2 + v) * 0.06]); rad.push(r * (1.05 - t * 0.2) * (1 + (i === 0 ? 0.15 : 0))); }
  parts.add(bm, tube(pts, rad, { seg, uRep: 2 }), { color: (p, nn) => { const m = mossy ? smooth((nn.y - 0.3) * 3) * 0.8 : 0; return mixc([0.85, 0.85, 0.85], [0.32, 0.42, 0.16], m); } });
  // the ends: one sawn (rings), one broken off (a ragged cone)
  const eg = plain('endgrain', { map: endGrain(), roughness: 0.9 }, th);
  const e0 = new THREE.CircleGeometry(rad[0] * 0.98, seg); e0.rotateY(-Math.PI / 2); parts.add(eg, place(e0, { p: [pts[0][0] - 0.002, pts[0][1], pts[0][2]] }), { color: th === 'volcanic' ? [0.25, 0.22, 0.2] : [1, 1, 1] });
  const br = new THREE.ConeGeometry(rad[n] * 0.98, 0.12, seg, 1, true); br.rotateZ(-Math.PI / 2);
  const bp = br.attributes.position; for (let i = 0; i < bp.count; i++) if (bp.getX(i) > 0.01) bp.setX(i, bp.getX(i) * (0.4 + Math.abs(Math.sin(i * 7.3)) * 0.9)); br.computeVertexNormals();
  parts.add(bm, place(br, { p: [pts[n][0] + 0.06, pts[n][1], pts[n][2]] }), { color: [0.6, 0.55, 0.5] });
  if (lod === 0) {
    const a = R() * 0.6 + 0.4, p0 = pts[2];
    parts.add(bm, tube([p0, [p0[0] + 0.12, p0[1] + Math.sin(a) * 0.3, p0[2] + Math.cos(a) * 0.15]], [r * 0.4, r * 0.25], { seg: 6, cap: true }), { color: [0.85, 0.85, 0.85] });
    if (mossy) for (let i = 0; i < 3; i++) mushrooms(parts, th, 2, R, 1);
  }
}

// ---- a stump: flared roots, a sawn or broken top with its rings
function stump(parts, th, lod, R, v) {
  const kind = th === 'volcanic' ? 'char' : th === 'desert' ? 'thorn' : th === 'snow' && v === 2 ? 'spruce' : 'oak', bm = barkMat(kind, th), r = 0.16 + R() * 0.06, h = 0.22 + R() * 0.15, seg = lod === 0 ? 14 : lod === 1 ? 7 : 5;
  const g = tube([[0, -0.05, 0], [0, 0.04, 0], [0, h * 0.5, 0], [0, h, 0]], [r * 1.5, r * 1.2, r * 1.02, r], { seg, uRep: 2 });
  if (v === 1) { const P = g.attributes.position, W = seg + 1; for (let k = 0; k <= seg; k++) { const j = 3 * W + k; P.setY(j, P.getY(j) + Math.abs(Math.sin(k * 1.7)) * 0.12); } g.computeVertexNormals(); }    // broken, not sawn
  parts.add(bm, g, { color: (p) => [lerp(0.7, 1, clamp(p.y / h)), lerp(0.7, 1, clamp(p.y / h)), lerp(0.7, 1, clamp(p.y / h))] });
  const top = new THREE.CircleGeometry(r * 0.97, seg); top.rotateX(-Math.PI / 2);
  parts.add(plain('endgrain', { map: endGrain(), roughness: 0.9 }, th), place(top, { p: [0, h + (v === 1 ? 0.02 : 0), 0], r: [0.08, 0, 0.05] }), { color: th === 'volcanic' ? [0.25, 0.22, 0.2] : v === 1 ? [0.75, 0.7, 0.65] : [1, 1, 1] });
  if (lod < 2) for (let i = 0; i < (lod ? 3 : 5); i++) { const a = i / 5 * TAU + R(), c = Math.cos(a), s = Math.sin(a); parts.add(bm, tube([[c * r * 0.8, h * 0.3, s * r * 0.8], [c * r * 1.6, 0.03, s * r * 1.6], [c * r * 2.6, -0.04, s * r * 2.6]], [r * 0.35, r * 0.22, r * 0.06], { seg: lod ? 4 : 6 }), { color: [0.75, 0.75, 0.75] }); }
}

// ---- a snow drift: a wind-shaped mound, steep on the lee side, with a sharp crest (lit by the snow material)
function drift(parts, th, lod, R) {
  // low (6 to 10 hundredths of a tile), long and soft: a wind-laid tongue of snow, its crest toward the lee side, its
  // edge feathered into the ground by an alpha that fades with the height (no hard rim, nothing that reads as a slab)
  const m = plain('snowdrift', { color: 0xf2f5fa, roughness: 0.92, alphaMap: driftTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }, th, { snow: false, castShadow: false });
  const L = 1.6 + R() * 1.0, W = 0.7 + R() * 0.4, H = 0.06 + R() * 0.04, nx = lod === 0 ? 20 : lod === 1 ? 10 : 5, nz = lod === 0 ? 10 : lod === 1 ? 6 : 3;
  const pos = [], uv = [], idx = [], bend = (R() - 0.5) * 0.5;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx * 2 - 1, w = j / nz * 2 - 1;
    // windward (+z) long and gentle, lee short and steeper; the tongue thins toward its downwind tip (+x)
    const ww = w + 0.3, prof = ww < 0 ? Math.max(0, 1 - Math.pow(-ww / 0.7, 2)) : Math.max(0, 1 - Math.pow(ww / 1.3, 1.4));
    const along = Math.max(0, 1 - Math.pow(Math.abs(u + 0.15), 2.2));
    pos.push(u * L * 0.5, H * prof * along * (0.9 + Math.sin(u * 7 + j * 1.3) * 0.08) + 0.004, w * W * 0.5 * (1 - 0.35 * Math.max(0, u)) + Math.sin(u * 2.2) * bend * 0.5);
    uv.push((u + 1) / 2, (w + 1) / 2);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  parts.add(m, geo(pos, null, uv, idx), { color: (p, n) => { const k = lerp(0.9, 1.02, clamp(n.y)); return [k * 0.98, k * 0.99, k]; } });
}

// ---- ice: tilted slabs of lake ice pushed up at a shore, bluish and glassy, snow lying on their tops
function ice(parts, th, lod, R) {
  const m = envMat('ice:' + th, { color: 0xb8dcf0, roughness: 0.12, metalness: 0.05, map: mottle() }, { snow: true, snowU: snowUniform(th), snowLo: 0.75 });
  const n = lod === 2 ? 2 : 4 + (R() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const w = 0.3 + R() * 0.35, d = 0.2 + R() * 0.3, t = 0.05 + R() * 0.04;
    const shape = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + R() * 0.4; shape.push([Math.cos(a) * w * (0.7 + R() * 0.4), Math.sin(a) * d * (0.7 + R() * 0.4)]); }
    const s = new THREE.Shape(shape.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: lod === 0, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    place(g, { p: [(R() - 0.5) * 0.9, 0.02 + R() * 0.05, (R() - 0.5) * 0.9], r: [(R() - 0.5) * 0.9, R() * TAU, (R() - 0.5) * 0.7], order: 'XYZ' });
    parts.add(m, g, { color: (p, nn) => [0.85 + nn.y * 0.1, 0.92 + nn.y * 0.05, 1] });
  }
}

// ---- cactus: ribbed columns with arms turning up (a saguaro-like clump), or a low barrel
function cactus(parts, th, lod, R, v) {
  const m = plain('cactus', { color: 0xffffff, roughness: 0.6 }, th), seg = lod === 0 ? 16 : lod === 1 ? 8 : 6, green = lin(0x4e6e3a);
  const ribbed = (pts, r) => {
    const g = tube(pts, pts.map((_, i) => r * (i === pts.length - 1 ? 0.75 : 1)), { seg, cap: true });
    if (lod < 2) { const P = g.attributes.position, N = g.attributes.normal, W = seg + 1; for (let i = 0; i < P.count; i++) { const k = i % W, f = (k % 2 ? 0.86 : 1.0); const c = new V(pts[Math.min(pts.length - 1, Math.floor(i / W))][0], P.getY(i), pts[Math.min(pts.length - 1, Math.floor(i / W))][2]); if (i < pts.length * W) { P.setX(i, c.x + (P.getX(i) - c.x) * f); P.setZ(i, c.z + (P.getZ(i) - c.z) * f); } } g.computeVertexNormals(); void N; }
    parts.add(m, g, { color: (p, n) => mixc(green, lin(0x7a8a50), clamp(n.y * 0.5)) });
  };
  if (v === 2) { ribbed([[0, 0, 0], [0, 0.15, 0], [0, 0.26, 0]], 0.16); return; }               // barrel
  const H = 0.9 + R() * 0.5; ribbed([[0, -0.02, 0], [0, H * 0.5, 0], [0, H, 0]], 0.09);
  for (let i = 0; i < (v === 0 ? 2 : 1); i++) { const a = R() * TAU, y = H * (0.35 + R() * 0.2), c = Math.cos(a), s = Math.sin(a); ribbed([[c * 0.05, y, s * 0.05], [c * 0.22, y + 0.03, s * 0.22], [c * 0.26, y + 0.2, s * 0.26], [c * 0.26, y + 0.38, s * 0.26]], 0.06); }
}

const built = new Map();
export function reset() { built.clear(); }
const LOWPLANTS = new Set(['grass', 'flowers', 'fern', 'mushrooms', 'reeds', 'drift']);
export function build(K, o = {}) {
  const kind = o.kind || 'bush', lod = o.lod === undefined ? 1 : Math.min(2, o.lod), v = (o.variant || 0) % (KINDS[kind] ? KINDS[kind].variants : 3), th = o.theme || 'temperate', seed = o.seed === undefined ? 1 : o.seed;
  const key = [kind, lod, v, th, seed].join('|');
  if (built.has(key)) return built.get(key);
  const R = rng(seed * 4099 + v * 131 + kind.length * 17 + kind.charCodeAt(0)), parts = new Parts();
  ({ bush, fern, grass, reeds: grass, flowers: grass, mushrooms, log, stump, drift, ice, cactus })[kind](parts, th, lod, R, kind === 'reeds' || kind === 'flowers' || kind === 'grass' ? kind : v, v);
  const out = parts.finish();
  // low plants cast no shadow beyond close range: from the game camera theirs is a few pixels under them, and each
  // casting part is another draw call in the shadow pass
  if (lod >= 1 && LOWPLANTS.has(kind)) for (const p of out) p.castShadow = false;
  built.set(key, out);
  return out;
}
