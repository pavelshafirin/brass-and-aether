// The Verdant Court parts library: shared plumbing for every builder (COURT.md is the catalogue).
//
// A part is added to a model while its build(K, { lod }) runs (view3d/MODELS.md): K is the model builder, and every
// builder here has the shape
//     part(K, o) -> { bone, sockets: { name: [x, y, z] }, bones: { role: boneName }, ... }
// o.bone names the bone the part hangs on (default 'root'); o.pos / o.rot / o.scale (and o.m first) place it in that
// bone's frame; o.bit / o.unless tie the whole part to a variant bit (shown only with it / hidden by it: K.mesh's
// variant / unless; o.variant is each builder's own style option);
// o.name prefixes the bones it makes (default: the part's name and a counter, so two wings get 'featherWing1.hand'
// and 'featherWing2.hand'); o.lod defaults to K.lod. Sockets are given in the part's parent-bone frame (register the
// ones you need with K.socket). Moving sub-parts are bones the part makes (K.bone), returned in `bones`; a matching
// pose helper (featherWingPose, clothPose, lanternPose ...) sets them in the model's pose().
//
// Inside, a builder collects geometry in a Batch and flushes it onto a target (the part's own frame, or a bone it
// made): each piece becomes one K.mesh with the part's label, so the bake's budget report names the part. Hue,
// occlusion, moss and wear live in the geometry's vertex colours (the bake multiplies them into the material's
// colour); materials are the kit's descriptors with the Court's own detail layers (court_mat.js, court_tex.js).

// ---------------------------------------------------------------- numbers
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const fract = (v) => v - Math.floor(v);
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash(i, j = 0) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// smooth 3D value noise (no period), for displacing rocks, bark and moss
export function noise3(seed = 1) {
  const h = (x, y, z) => hash(x * 73856093 ^ y * 19349663 ^ z * 83492791, seed);
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = smooth(x - xi), fy = smooth(y - yi), fz = smooth(z - zi);
    const l = (a, b, k) => a + (b - a) * k;
    return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), fx), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx), fy), fz);
  };
}
export const fbm3 = (n, x, y, z, oct = 3) => { let v = 0, a = 0.5, s = 0; for (let i = 0; i < oct; i++) { v += a * n(x, y, z); s += a; x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return v / s; };
// pick by level of detail: L(lod, full, game, far)
export const L = (lod, a, b, c = b) => (lod <= 0 ? a : lod === 1 ? b : c);

// ---------------------------------------------------------------- colour
// The Court's palette beyond the kit's: the colours every part agrees on (sRGB hex).
export const CPAL = {
  oak: 0x6b5440, oakDark: 0x3b2c20, pine: 0x8a5038, birch: 0xe2ddd2, yew: 0x8a4e34, silver: 0xb8bcc0,
  sap: 0xe8a23a, heartwood: 0x5a2f1c, sapwood: 0xd8bf8e, withy: 0x9c7a50, withyPeeled: 0xcdb48a, straw: 0xc2a465,
  moss: 0x5f7d34, mossDark: 0x3c5424, mossLight: 0x9bb04c, lichen: 0xa9b08a, earth: 0x5b4632, earthDark: 0x382a1e,
  stone: 0x8d877a, stoneDark: 0x5a564e, moonstone: 0xd4dde8, leather: 0x5e4330, leatherDark: 0x3a281c, linen: 0xe2d8c2,
  horn: 0x3a3028, bone: 0xe6dcc4, moonsilver: 0xd4dae2, gold: 0xd2ad5a, skin: 0xe8d4c6, skinCool: 0xd8cfd2, skinWarm: 0xd9b89c,
  daub: 0xb58f5c, cord: 0x7a6248, deadLeaf: 0x8a6232, deadLeaf2: 0x6e4a26,
  amber: 0xffb44a, wisp: 0xb8ffd8, violet: 0xb070ff, fey: 0x9dffb0, moon: 0xbcd4ff, ember: 0xff7a2a, rune: 0xffc070,
  furGrey: 0x7d7a74, furDark: 0x35322f, furPale: 0xd2cbbd, furTan: 0x9a8064,
};
// linear-space colour from sRGB hex (vertex colours are linear), and a mix
export const col = (K, hex) => new K.THREE.Color(hex);
export function mixc(a, b, k) { return a.clone().lerp(b, clamp(k)); }

// ---------------------------------------------------------------- the part
// begin(K, o, name): the part's frame. Returns { K, bone, m (placement in the bone's frame), lod, label, prefix }.
export function begin(K, o = {}, name = 'part') {
  const T = K.THREE, m = new T.Matrix4(), q = new T.Quaternion();
  if (o.q) q.copy(o.q); else if (o.rot) q.setFromEuler(new T.Euler(...o.rot, o.order || 'XYZ'));
  const s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
  m.compose(new T.Vector3(...(o.pos || [0, 0, 0])), q, new T.Vector3(...s));
  if (o.m) m.premultiply(o.m);                // o.m: an extra frame first (e.g. model space into the bone's: restWorld(bone).invert())
  K._court = K._court || {};
  const n = (K._court[name] = (K._court[name] || 0) + 1);
  return { K, bone: o.bone || 'root', m, lod: o.lod ?? K.lod ?? 0, label: 'court.' + name, prefix: o.name || name + n, variant: o.bit, unless: o.unless };
}
// a bone made by a part: name (prefixed), at pos (and rot) in the frame of `parent` (a part or a bone target)
export function pivot(K, parent, pos = [0, 0, 0], name = 'pivot', rot) {
  const T = K.THREE, m = new T.Matrix4().compose(new T.Vector3(...pos), rot ? new T.Quaternion().setFromEuler(new T.Euler(...rot)) : new T.Quaternion(), new T.Vector3(1, 1, 1));
  if (parent.m) m.premultiply(parent.m);
  const full = (parent.prefix || 'p') + '.' + name, p = new T.Vector3(), qq = new T.Quaternion(), sc = new T.Vector3();
  m.decompose(p, qq, sc);
  K.bone(full, { parent: parent.bone, pos: p.toArray(), q: qq });
  return { K, bone: full, m: null, lod: parent.lod, label: parent.label, prefix: parent.prefix, variant: parent.variant, unless: parent.unless };
}
// a point of the part's frame in its parent bone's frame (for sockets)
export function inParent(P, p) { const v = new P.K.THREE.Vector3(...p); if (P.m) v.applyMatrix4(P.m); return v.toArray().map((x) => +x.toFixed(4)); }
// the model-space matrix of the part's frame at rest (for skins, which take model-space geometry)
export function restOf(P) { const m = P.K.restWorld(P.bone).clone(); if (P.m) m.multiply(P.m); return m; }

// ---------------------------------------------------------------- geometry
// write vertex colours: c is a hex, a THREE.Color or fn(x, y, z, nx, ny, nz, i) -> THREE.Color
export function paintVC(K, g, c) {
  const T = K.THREE, P = g.attributes.position;
  if (!g.attributes.normal) g.computeVertexNormals();
  const N = g.attributes.normal, n = P.count;
  const out = new T.Float32BufferAttribute(new Float32Array(n * 3), 3);
  const fixed = typeof c === 'function' ? null : (c && c.isColor ? c : new T.Color(c));
  for (let i = 0; i < n; i++) { const v = fixed || c(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), i); out.setXYZ(i, v.r, v.g, v.b); }
  g.setAttribute('color', out);
  return g;
}
// multiply the vertex colours by fn(...) -> number (occlusion, grime)
export function shadeVC(g, fn) {
  const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
  for (let i = 0; i < P.count; i++) { const k = fn(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)); C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); }
  return g;
}
// a copy of geo placed by { pos, rot, q, scale } with vertex colours (color: hex | Color | fn in the placed frame)
export function placed(K, geo, o = {}) {
  const T = K.THREE, g = geo.clone(), m = new T.Matrix4(), q = new T.Quaternion();
  if (o.quat || o.q) q.copy(o.quat || o.q); else if (o.rot) q.setFromEuler(new T.Euler(...o.rot, o.order || 'XYZ'));
  const s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
  m.compose(new T.Vector3(...(o.pos || [0, 0, 0])), q, new T.Vector3(...s));
  g.applyMatrix4(m);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (o.color !== undefined || !g.attributes.color) paintVC(K, g, o.color === undefined ? 0xffffff : o.color);
  if (geo.userData.keepNormals) g.userData.keepNormals = true;
  return g;
}
// A batch gathers pieces and records them on a target (a part or a bone a part made) when flushed: each piece is one
// K.mesh, in the target's frame. Pieces are copied and coloured as they are added.
export class Batch {
  constructor(K) { this.K = K; this.items = []; }
  add(geo, mat, o = {}) { const g = placed(this.K, geo, o); this.items.push([g, mat, o.shadow]); return g; }
  // an already placed geometry (keeps its vertex colours; white if it has none)
  raw(g, mat, o = {}) { if (!g.attributes.color) paintVC(this.K, g, 0xffffff); this.items.push([g, mat, o.shadow]); return g; }
  flush(P, o = {}) {
    const K = this.K;
    for (const [g, mat, sh] of this.items) {
      const opt = { bone: P.bone, label: o.label || P.label, shadow: sh !== false && o.shadow !== false, variant: P.variant ?? P.bit, unless: P.unless };
      if (P.m) opt.m = P.m;
      K.mesh(g, mat, opt);
    }
    this.items = [];
  }
  // record the pieces as one soft part: model space at rest (through the target's rest frame) and skin weights
  // weights(i, x, y, z) -> { bone: w } evaluated in model space
  skin(P, weights, o = {}) {
    const K = this.K, m = restOf(P);
    for (const [g, mat, sh] of this.items) { const h = g.clone(); h.applyMatrix4(m); if (g.userData.keepNormals) h.userData.keepNormals = true; K.skin(h, mat, weights, { label: o.label || P.label, shadow: sh !== false && o.shadow !== false, variant: P.variant, unless: P.unless }); }
    this.items = [];
  }
}
// A light, as data, at a point of the part (FX draws it): o as K.light's
export function light(P, pos, o) { const v = new P.K.THREE.Vector3(...pos); if (P.m) v.applyMatrix4(P.m); P.K.light(Object.assign({ bone: P.bone, pos: v.toArray() }, o)); }

// A tapered tube along a smooth path with an irregular cross-section: the one tool for limbs, roots, withies, cords,
// shafts and horns. pts: [[x,y,z], ...]; r: number, [r0, r1] or fn(t) -> radius; o: { seg (round), steps (along),
// rough (0..1 radius noise), noise (seed), nfreq, flat (0..1 squash across the frame's up), up, cap (true), uRep,
// vRep, twist, tension }
export function sweep(K, pts, r, o = {}) {
  const T = K.THREE, V = T.Vector3;
  const curve = new T.CatmullRomCurve3(pts.map((p) => new V(...p)), false, 'catmullrom', o.tension ?? 0.5);
  const steps = o.steps || Math.max(2, pts.length * 4), seg = o.seg || 8, rough = o.rough || 0, n3 = rough ? noise3(o.noise || 7) : null;
  const rf = typeof r === 'function' ? r : Array.isArray(r) ? (t) => lerp(r[0], r[1], t) : () => r;
  const frames = curve.computeFrenetFrames(steps, false), len = curve.getLength();
  const up0 = new V(...(o.up || [0, 1, 0]));
  const pos = [], nor = [], uv = [], idx = [];
  const P = new V(), Tn = new V(), N = new V(), B = new V(), fy = 1 - (o.flat || 0);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; curve.getPointAt(t, P); curve.getTangentAt(t, Tn);
    B.crossVectors(Tn, up0); if (B.lengthSq() < 1e-6) B.copy(frames.binormals[i]); B.normalize(); N.crossVectors(B, Tn).normalize();
    const rr = rf(t), tw = (o.twist || 0) * t;
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * TAU + tw, c = Math.cos(a), s = Math.sin(a);
      let rad = rr;
      if (n3) rad *= 1 + (fbm3(n3, c * 1.3 + 9, s * 1.3, t * len * (o.nfreq || 8)) - 0.5) * 2 * rough;
      pos.push(P.x + (B.x * c + N.x * s * fy) * rad, P.y + (B.y * c + N.y * s * fy) * rad, P.z + (B.z * c + N.z * s * fy) * rad);
      const nx = B.x * c + N.x * s / fy, ny = B.y * c + N.y * s / fy, nz = B.z * c + N.z * s / fy, nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
      uv.push(k / seg * (o.uRep || 1), t * len * (o.vRep || 1));
    }
  }
  const W = seg + 1;
  for (let i = 0; i < steps; i++) for (let k = 0; k < seg; k++) { const a = i * W + k, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (o.cap !== false) for (const [i, end] of [[0, 0], [steps, 1]]) {
    if (rf(end) < 1e-4) continue;
    const st = pos.length / 3; curve.getPointAt(end, P); curve.getTangentAt(end, Tn); if (!end) Tn.negate();
    for (let k = 0; k <= seg; k++) { const j = (i * W + k) * 3; pos.push(pos[j], pos[j + 1], pos[j + 2]); nor.push(Tn.x, Tn.y, Tn.z); uv.push(0.5, 0.5); }
    pos.push(P.x, P.y, P.z); nor.push(Tn.x, Tn.y, Tn.z); uv.push(0.5, 0.5);
    const c = st + W;
    for (let k = 0; k < seg; k++) end ? idx.push(c, st + k, st + k + 1) : idx.push(c, st + k + 1, st + k);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (rough) g.computeVertexNormals();
  g.userData.curve = curve;
  return g;
}
// a strip of quads along a path (cards, cloth, blades, leaves): pts centre line, w half width (number or fn(t)), o:
// { side (fixed [x,y,z] or fn(t)), steps, cols, cup (cross curvature), normal (fixed or fn(t): kept, for cards lit
// like the surface they grow from), uv: [u0, v0, u1, v1] (atlas cell; u across, v along) }
export function strip(K, pts, w, o = {}) {
  const T = K.THREE, V = T.Vector3;
  const curve = pts.length > 2 ? new T.CatmullRomCurve3(pts.map((p) => new V(...p))) : new T.LineCurve3(new V(...pts[0]), new V(...pts[1]));
  const n = o.steps || 4, cols = o.cols || 1, pos = [], nor = [], uv = [], idx = [];
  const wf = typeof w === 'function' ? w : () => w, sf = typeof o.side === 'function' ? o.side : () => o.side || [1, 0, 0];
  const P = new V(), Tg = new V(), S = new V(), Nn = new V(), [u0, v0, u1, v1] = o.uv || [0, 0, 1, 1];
  for (let i = 0; i <= n; i++) {
    const t = i / n; curve.getPoint(t, P); curve.getTangent(t, Tg);
    S.set(...sf(t)); S.addScaledVector(Tg, -S.dot(Tg)).normalize();
    Nn.crossVectors(S, Tg).normalize();
    const ww = wf(t), fixedN = o.normal ? new V(...(typeof o.normal === 'function' ? o.normal(t) : o.normal)).normalize() : Nn;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols, x = (u - 0.5) * 2 * ww, bend = o.cup ? o.cup * ((u - 0.5) * (u - 0.5) * 4 - 0.5) * ww : 0;
      pos.push(P.x + S.x * x + Nn.x * bend, P.y + S.y * x + Nn.y * bend, P.z + S.z * x + Nn.z * bend);
      nor.push(fixedN.x, fixedN.y, fixedN.z); uv.push(lerp(u0, u1, u), lerp(v0, v1, t));
    }
  }
  const W = cols + 1;
  for (let i = 0; i < n; i++) for (let c = 0; c < cols; c++) { const a = i * W + c, b = a + 1, d = a + W, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (o.normal) faceOut({ pos, nor, idx });
  g.setIndex(idx);
  if (o.normal) g.userData.keepNormals = true;
  return g;
}
// displace every vertex along its normal by fn(x, y, z, nx, ny, nz) and recompute the normals
export function displace(g, fn) {
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = fn(x, y, z, N.getX(i), N.getY(i), N.getZ(i)); P.setXYZ(i, x + N.getX(i) * d, y + N.getY(i) * d, z + N.getZ(i) * d); }
  g.computeVertexNormals();
  return g;
}
// geometry from arrays (pos, nor?, uv, col?, idx)
export function geom(K, A) {
  const T = K.THREE, g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(A.pos, 3));
  if (A.nor && A.nor.length) g.setAttribute('normal', new T.Float32BufferAttribute(A.nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(A.uv, 2));
  if (A.cl && A.cl.length) g.setAttribute('color', new T.Float32BufferAttribute(A.cl, 3));
  if (A.nor && A.nor.length) faceOut(A);
  g.setIndex(A.idx);
  if (!A.nor || !A.nor.length) g.computeVertexNormals(); else g.userData.keepNormals = true;
  return g;
}
// wind every triangle so its front faces the normal it was given: the rig draws cards two-sided and flips the normal
// on the back face, so a card must show its front to the side its normal names
function faceOut(A) {
  const P = A.pos, N = A.nor, I = A.idx;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const d = nx * (N[a] + N[b] + N[c]) + ny * (N[a + 1] + N[b + 1] + N[c + 1]) + nz * (N[a + 2] + N[b + 2] + N[c + 2]);
    if (d < 0) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; }
  }
}

// ---------------------------------------------------------------- lofted skins
// Rings as the kit's loft takes them ({ p, r | rx, ry, n, flat }), resampled smoothly so a coat, plumage or armour can
// be laid on the same surface a body skin uses. at(s) / pt(s) for s 0..1 along the rings; surf(s, a) the point and
// normal at angle a round (0 = the side vector, PI/2 = up).
export function ringPath(K, rings, up = [0, 1, 0]) {
  const T = K.THREE, V = T.Vector3, n = rings.length;
  const fld = (r, f) => f === 'rx' ? (r.rx ?? r.r) : f === 'ry' ? (r.ry ?? r.r) : (r[f] ?? (f === 'n' ? 2 : 0));
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const U = new V(...up);
  const R = {
    pt(s) {
      const x = clamp(s) * (n - 1), i = Math.min(Math.floor(x), n - 2), t = x - i;
      const a = rings[Math.max(i - 1, 0)].p, b = rings[i].p, c = rings[i + 1].p, d = rings[Math.min(i + 2, n - 1)].p;
      return new V(cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t), cr(a[2], b[2], c[2], d[2], t));
    },
    at(s) {
      const x = clamp(s) * (n - 1), i = Math.min(Math.floor(x), n - 2), t = x - i;
      const a = rings[Math.max(i - 1, 0)], b = rings[i], c = rings[i + 1], d = rings[Math.min(i + 2, n - 1)], o = {};
      for (const f of ['rx', 'ry', 'n', 'flat']) o[f] = Math.max(f === 'n' ? 1 : 0, cr(fld(a, f), fld(b, f), fld(c, f), fld(d, f), t));
      o.p = R.pt(s);
      const e = 0.5 / (n - 1), p0 = R.pt(s - e), p1 = R.pt(s + e);
      o.t = p1.sub(p0).normalize(); o.side = new V().crossVectors(U, o.t); if (o.side.lengthSq() < 1e-6) o.side.set(1, 0, 0); o.side.normalize();
      o.up = new V().crossVectors(o.t, o.side).normalize();
      return o;
    },
    surf(s, a) {
      const r = R.at(s), c = Math.cos(a), sn = Math.sin(a), e = 2 / r.n;
      const x = Math.sign(c) * Math.pow(Math.abs(c), e) * r.rx; let y = Math.sign(sn) * Math.pow(Math.abs(sn), e) * r.ry;
      if (r.flat) y = Math.max(y, -r.ry * (1 - r.flat));
      const p = r.p.clone().addScaledVector(r.side, x).addScaledVector(r.up, y);
      const nx = Math.sign(c) * Math.pow(Math.abs(c), Math.max(0.01, 2 - e)) / r.rx, ny = Math.sign(sn) * Math.pow(Math.abs(sn), Math.max(0.01, 2 - e)) / r.ry;
      return { p, n: r.side.clone().multiplyScalar(nx).addScaledVector(r.up, ny).normalize(), t: r.t, r };
    },
  };
  return R;
}
// a smooth skin over rings with as many sections as asked (the kit's loft joins its rings straight); uv: u round
// (0..uRep), v along the path in tiles x vRep. o: { seg, steps, uRep, vRep, up, s: [s0, s1] }
export function skinGeo(K, rings, o = {}) {
  const T = K.THREE, path = ringPath(K, rings, o.up), seg = o.seg || 14, steps = o.steps || rings.length * 3, [s0, s1] = o.s || [0, 1];
  const pos = [], uv = [], idx = [];
  let len = 0, prev = null;
  for (let i = 0; i <= steps; i++) {
    const s = lerp(s0, s1, i / steps), c = path.pt(s); if (prev) len += c.distanceTo(prev); prev = c;
    for (let k = 0; k <= seg; k++) { const q = path.surf(s, k / seg * TAU - PI / 2); pos.push(q.p.x, q.p.y, q.p.z); uv.push(k / seg * (o.uRep || 1), len * (o.vRep || 1)); }
  }
  const W = seg + 1;
  for (let i = 0; i < steps; i++) for (let k = 0; k < seg; k++) { const a = i * W + k, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let i = 0; i <= steps; i++) { const a = i * W, b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  g.userData.path = path;
  return g;
}
// a builder's result in its parent bone's frame: sockets given in the part's own frame are moved there (a point, or a
// list of points), and bones given as pivots become their names
export function done(P, res) {
  const pt = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number');
  const out = Object.assign({}, res, { sockets: {}, bones: {} });
  for (const [k, v] of Object.entries(res.sockets || {})) out.sockets[k] = pt(v) ? inParent(P, v) : Array.isArray(v) && v.every(pt) ? v.map((p) => inParent(P, p)) : v;
  const nm = (b) => (b && b.bone ? b.bone : b);
  for (const [k, v] of Object.entries(res.bones || res.moving || {})) out.bones[k] = Array.isArray(v) ? v.map(nm) : nm(v);
  delete out.moving; delete out.root;
  return out;
}
// options for a part built inside another: on the same bone, in the outer part's frame (o.pos / o.rot local to it)
export function within(P, o = {}) { return Object.assign({}, o, { bone: P.bone, m: P.m || undefined, bit: P.variant, unless: P.unless }); }
