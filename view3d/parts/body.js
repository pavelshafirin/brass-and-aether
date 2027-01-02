// The shared base body of every person on the humanoid rig (view3d/anim/humanoid.js): anatomy once, at three levels of
// detail, sized by the rig's presets, and the garments built as offset shells of it. Parts libraries dress it
// (concord_figures.js, court_fey.js); unit models call it for the body and add their own kit.
//
// ---------------------------------------------------------------- the API
//   import * as BODY from '../parts/body.js';
//   const F = BODY.figure(K, { kind: 'rifleman', ...options });     // in build(K, { lod }): bones, body, head, dress
//   // or step by step:
//   const F = BODY.ctx(K, 'rifleman', options);   BODY.bones(F);          // the rig's skeleton as K.bones
//   BODY.torso(F) BODY.arms(F) BODY.hands(F) BODY.legs(F) BODY.feet(F) BODY.neck(F) BODY.head(F) BODY.hair(F)
//   BODY.tunic(F, o) BODY.trousers(F, o) BODY.boots(F, o) BODY.gaiters(F, o) BODY.robe(F, o) BODY.cloak(F, o) BODY.skirt(F, o)
//
// F, the context every function takes: { K, lod, kind, p (the rig's preset), d (its dims: hipY, shY, ... in tiles),
// H (stature to the crown), J (rest joints: J.thigh_L = [x, y, z]), o (the options), mat (the materials in use),
// covered (what garments hide: torso, arms, legs, feet, so the skin under them is not built) }. Helpers on F for
// dressers: F.at(region, ...) points on the body's surface with their normals (F.torsoPoint(x, y, front, lift)),
// F.weights.torso / .arm(S) / .leg(S) / .neck: skin weight functions for things laid on those regions,
// F.ring(region, y): the body's section there ({ c, rx, rf, rb }).
//
// Options (all optional; ctx and figure):
//   kind: a humanoid UNITS id or preset name ('rifleman', 'archer', 'soldier'...); preset: an object for preset()
//   build: 'm' | 'f' (shoulders, waist, hips, chest);  fey: true (lighter, longer neck, pointed ears, eye glow)
//   skin: hex; hair: 'crop' | 'tied' | 'long' | 'none' (and hairColor); age: 0..1 (greyer, lined); moustache:
//   false | 'walrus' | 'trim'; beard: false | 'full' | 'short'; expression: 'calm' | 'stern' | 'grin'; eyes: hex
//   glow colour (fey); eyeStyle: 'socket' (shadowed hollows, and the cap peak's shadow on the brow); lean: 0..1 (a
//   spare build); limbSeg: { arm, leg } sections round a limb at LOD 0 (10, 12: fewer for a figure with heavy kit);
//   ears: 'round' | 'pointed'; curl: { L, R } 0 (open flat) .. 1 (closed on a grip), default 0.85
//   and figure's dress: { tunic: {...} | false, trousers, boots, gaiters, robe, cloak, skirt } (each the options of
//   its garment function, or true), and naked parts are built only where no garment covers them.
//
// Garment options (each also takes mat (a K.M material), offset (tiles off the body), and returns the shell's
// helpers): tunic { skirt (length below the hip, H), flare, belt (y of a cinch or false), collar (a material: a stand
// collar), cuffs (material), sleeves: 'long' | 'rolled' (to the elbow, bare forearms) | false }; trousers { to: 'ankle' | 'calf' (into boots or
// gaiters), seat (false under a tunic) }; boots { shaft (H above the ankle), heel }; gaiters { h (H), mat, buttons
// (material) }; robe { hem (H above the ground), trail, sleeves: 'bell' | 'long' }; cloak { len (H below the
// shoulder), hood: false }; skirt { len, flare }.
//
// Skinning: every soft part is weighted by its rest position along the bone chain it hangs on, with blends a few
// hundredths of the stature wide across each joint (chainW), so elbows, knees, hips and shoulders bend as one
// surface. Hands and the head are rigid on their bones (the rig has no finger bones: the curl is chosen at build).
//
// Budgets (an infantry figure, body + tunic + trousers + boots, no gear): about 2,300 / 560 / 170 triangles, leaving
// 1,700 / 440 / 130 for the kit inside the infantry class's 4,000 / 1,000 / 300.
//
// ---------------------------------------------------------------- supplied meshes (a sculpted head or body)
// One option swaps the procedural anatomy for meshes made elsewhere (a base-mesh loader, view3d/base.js), skinned to
// the same bones, with the garments, hair, hats and gear built on top exactly as for the procedural body:
//   BODY.figure(K, { kind, ..., supplied: { head: SET, body: SET } })        (either may be left out)
//   SET  = { lod0: MESH, lod1: MESH, lod2: MESH,           (a missing LOD uses the next finer one)
//            features: ['eyes', 'ears', 'mouth'],           (head: procedural features still to add; default none:
//                                                            the mesh has its own. Moustache and beard always come)
//            mat: a K.M material (default the skin) }
//   MESH = { position: [x, y, z, ...]   tiles, the rig's model space at rest (y up from the ground, +z forward, +x the
//                                       figure's left), fitted to the kind's preset: crown at F.d.crown, joints at
//                                       F.J (BODY.rest(kind) gives both without a builder)
//            index: [a, b, c, ...]      triangles, counter-clockwise seen from outside
//            normal: [...]              optional (computed if absent; kept as given otherwise)
//            uv: [u, v, ...]            optional
//            bones: ['chest', ...], joints: [i0, i1, i2, i3, ...], weights: [w0, w1, w2, w3, ...]
//                                       optional: four bone influences per vertex, joints indexing bones (the rig's
//                                       names: humanoid.js skeleton()). Absent: the head is rigid on 'head'; a body is
//                                       auto-skinned: each vertex goes to the region of its nearest bone segment
//                                       (trunk, neck, head, arm, hand, leg, foot) and takes that region's weights
//                                       here (F.weights.*), so it bends exactly like the procedural body. }
// What happens: the supplied head replaces the skull (head()); hair, moustache, beard and hats are laid on it by rays
// from the skull's centre (u 0.45) to the supplied surface, so they sit where the procedural ones sit on the procedural
// skull. Under a cap (headOpts.capped) the triangles wholly above the cap's band are dropped. The supplied body
// replaces torso, arms, hands, legs, feet and neck (and the head, if the body has triangles on 'head' and no head is
// supplied); each garment's shell is fitted to it: the trunk's sections (F.TORSO) and the limbs' sections are measured
// on its LOD 0 by rays from the rig's axes, so tunic, trousers, sleeves and robes stand off the supplied surface by
// their usual offsets. Triangles under a garment (any corner in a covered region) are dropped, as the procedural
// parts are. BODY.exportMeshes(K, options) writes the procedural head and body in this format (the
// reference for loaders, and the test: fed back as `supplied`, the figure looks the same).
import * as HR from '../anim/humanoid.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const hash = (i, j = 0) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const bumpF = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin(PI * (x - a) / (b - a)));
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};

// ---------------------------------------------------------------- geometry: a skin through rings of points
// rings: [[p0, p1, ... pN-1], ...] (each a closed loop, the same count, wound the same way); o.caps: 'both' | 'top' |
// 'bottom' | false (fans to each end ring's centre); o.open: the loops are open strips (no wrap: cloaks). Faces are
// turned outward (from the rings' centres) whatever the winding. UVs: u round, v along by length.
export function sheet(THREE, rings, o = {}) {
  const n = rings.length, N = rings[0].length, open = !!o.open, W = open ? N : N + 1;
  const pos = [], uv = [], idx = [];
  let v = 0;
  for (let i = 0; i < n; i++) {
    if (i) { let s = 0; for (let k = 0; k < N; k++) s += V.len(V.sub(rings[i][k], rings[i - 1][k])); v += s / N; }
    for (let k = 0; k < W; k++) { const p = rings[i][k % N]; pos.push(p[0], p[1], p[2]); uv.push(k / (W - 1) * (o.uRep || 1), v * (o.vRep || 1)); }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < W - 1; k++) { const a = i * W + k, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  const cen = (r) => V.mul(r.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / r.length);
  // which way the first quad faces, against the outward direction (from the ring's centre)
  if (n > 1) {
    let dot = 0;
    for (let k = 0; k < N - 1; k++) {
      const a = rings[0][k], b = rings[0][k + 1], c = rings[1][k], nn = V.cross(V.sub(c, a), V.sub(b, a)), out = V.sub(a, cen(rings[0]));
      dot += nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2];
    }
    if ((dot < 0) !== !!o.inward) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
  const caps = o.caps === undefined ? false : o.caps;
  for (const [i, end] of [[0, 'bottom'], [n - 1, 'top']]) {
    if (!(caps === 'both' || caps === end || caps === true)) continue;
    const c = o.capPoint && o.capPoint[end] ? o.capPoint[end] : cen(rings[i]), ci = pos.length / 3;
    pos.push(c[0], c[1], c[2]); uv.push(0.5, v);
    const along = V.sub(cen(rings[i]), cen(rings[i === 0 ? 1 : n - 2]));
    for (let k = 0; k < N - (open ? 1 : 0); k++) {
      const a = i * W + k, b = i * W + k + 1, A = rings[i][k], B = rings[i][(k + 1) % N], nn = V.cross(V.sub(A, c), V.sub(B, c));
      const f = nn[0] * along[0] + nn[1] * along[1] + nn[2] * along[2];
      if (f >= 0) idx.push(ci, a, b); else idx.push(ci, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (!open) {
    // the seam column is doubled for the UVs: one normal for both copies
    const Nn = g.attributes.normal;
    for (let i = 0; i < n; i++) { const a = i * W, b = a + N; const x = Nn.getX(a) + Nn.getX(b), y = Nn.getY(a) + Nn.getY(b), z = Nn.getZ(a) + Nn.getZ(b), l = Math.hypot(x, y, z) || 1; Nn.setXYZ(a, x / l, y / l, z / l); Nn.setXYZ(b, x / l, y / l, z / l); }
  }
  return g;
}
// a horizontal section: centre c, half width rx (to the sides), depth forward rf and back rb, squareness n,
// at angles A (0 = front +z, positive toward +x); disp(a) -> extra outward distance at that angle
function section(c, rx, rf, rb, n, A, disp) {
  const e = 2 / n, out = [];
  for (const a of A) {
    const s = Math.sin(a), co = Math.cos(a), sx = Math.sign(s) * Math.pow(Math.abs(s), e), sz = Math.sign(co) * Math.pow(Math.abs(co), e);
    const x = sx * rx, z = sz * (co >= 0 ? rf : rb), l = Math.hypot(x, z) || 1, dd = disp ? disp(a) : 0;
    out.push([c[0] + x + x / l * dd, c[1], c[2] + z + z / l * dd]);
  }
  return out;
}
const shade = (hex, k) => { const c = typeof hex === 'number' ? hex : 0xc98f6c; return (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k); };
const angles = (n, a0 = 0) => Array.from({ length: n }, (_, k) => a0 + k / n * TAU);
// the face's angles: dense at the front, sparse at the back
const FACE_A = [0, 12, 25, 40, 58, 80, 105, 135, 160, 180, 200, 225, 255, 280, 302, 320, 335, 348].map((x) => x * PI / 180);
const FACE_A1 = [0, 30, 65, 105, 150, 180, 210, 255, 295, 330].map((x) => x * PI / 180);
const FACE_A2 = [0, 60, 120, 180, 240, 300].map((x) => x * PI / 180);

// ---------------------------------------------------------------- skin weights along a chain of bones
// list: [[bone, yTop, blend], ...] from the top down: each bone covers from its yTop down to the next one's; across
// each boundary the weight blends over +/- blend (tiles). Returns { bone: w }.
function chainW(list, y) {
  // s_j: 0 above boundary j's band, 1 below it; bone i's weight is s_i (1 - s_i+1), which sums to one
  const sb = list.map((e, j) => (j === 0 ? 1 : e[2] > 0 ? smooth((e[1] + e[2] - y) / (2 * e[2])) : (y < e[1] ? 1 : 0)));
  const out = {};
  for (let i = 0; i < list.length; i++) { const w = sb[i] * (1 - (i + 1 < list.length ? sb[i + 1] : 0)); if (w > 1e-4) out[list[i][0]] = (out[list[i][0]] || 0) + w; }
  return out;
}
function addW(a, b, k) { const o = {}; for (const n in a) o[n] = (o[n] || 0) + a[n] * (1 - k); for (const n in b) o[n] = (o[n] || 0) + b[n] * k; return o; }
function top4(w) { const e = Object.entries(w).filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = e.reduce((t, x) => t + x[1], 0) || 1; const o = {}; for (const [n, v] of e) o[n] = v / s; return o; }

// ---------------------------------------------------------------- the context
export function ctx(K, kind = 'soldier', o = {}) {
  const p = HR.preset(o.preset || kind), d = p.dim, H = d.H, SK = HR.skeleton(p), J = {}, T = {};
  for (const b of SK.bones) { J[b.name] = b.head; T[b.name] = b.tail; }
  const fem = o.build === 'f', fey = !!o.fey;
  // horizontal scale of the trunk and the limbs: the preset's girth, a lighter build for the fey
  // o.lean (0..1): a spare, wiry build (a campaigning soldier): the trunk a little narrower, the limbs more so
  const ln = clamp(o.lean || 0), g = p.girth * (fey ? 0.9 : 1) * (1 - 0.07 * ln), gl = (0.85 + 0.15 * p.girth) * (fey ? 0.88 : 1) * (fem ? 0.9 : 1) * (1 - 0.13 * ln);
  // (the hero level, K.lod -1, is built as LOD 0: a supplied head brings its own finer mesh)
  const F = { K, lod: Math.max(0, K.lod | 0), hero: (K.lod | 0) < 0, kind, p, d, H, J, T, SK, o, fem, fey, g, gl, covered: {}, has: (n) => n in J };
  const M = K.M;
  F.mat = {
    skin: M.custom({ name: 'skin', color: o.skin !== undefined ? o.skin : (fey ? 0xe3d6c8 : 0xc98f6c), rough: 0.62, layer: 'rough', bump: 0.25 }),
    hair: M.cloth(o.hairColor !== undefined ? o.hairColor : (o.age > 0.6 ? 0x8a8580 : 0x3a2618), { rough: 1, bump: 4 }),
    eye: o.eyes ? M.glow(o.eyes, 1.2, { night: 3 }) : M.custom({ name: 'eye', color: 0x2a2018, rough: 0.25 }),
    white: M.custom({ name: 'eyeWhite', color: 0xd8d0c4, rough: 0.3 }),
    lip: M.custom({ name: 'lip', color: 0xa86656, rough: 0.5 }),
  };
  // the rig's sections of each region, rest model space
  F.TORSO = torsoRings(F);
  F.weights = {
    torso: (i, x, y, z) => torsoW(F, x, y, z),
    arm: (S) => (i, x, y, z) => armW(F, S, x, y, z),
    leg: (S) => (i, x, y, z) => legW(F, S, x, y, z),
    neck: (i, x, y, z) => top4(chainW([['head', F.J.head[1] + 0.006 * H, 0.012 * H], ['neck', d.neckY - 0.004 * H, 0.012 * H], ['chest', -1, 0]], y)),
  };
  F.ring = (region, y) => regionRing(F, region, y);
  F.torsoPoint = (x, y, front = 1, lift = 0) => surfPoint(F, x, y, front, lift);
  F.sup = prepSupplied(F, o.supplied);
  return F;
}
// the rest joints and dims of a kind, for loaders that fit a mesh before a builder exists
export function rest(kind = 'soldier', o = {}) {
  const p = HR.preset(o.preset || kind), SK = HR.skeleton(p), J = {}, T = {};
  for (const b of SK.bones) { J[b.name] = b.head; T[b.name] = b.tail; }
  return { d: p.dim, H: p.dim.H, J, T, bones: SK.bones.map((b) => ({ name: b.name, parent: b.parent, head: b.head, tail: b.tail })) };
}
// the rig's bones as the model's (rest rotations identity): call once, first, in build()
export function bones(F) {
  for (const b of F.SK.bones) {
    if (b.name === 'root') continue;
    const ph = F.J[b.parent];
    F.K.bone(b.name, { parent: b.parent, pos: V.sub(b.head, ph) });
  }
  return F;
}

// ---------------------------------------------------------------- the trunk
// [landmark, dy (H), rx, rf, rb, squareness] (H units); landmarks are the rig's dims
const TRUNK = [
  ['hipY', -0.078, 0.112, 0.074, 0.088, 2.2], ['hipY', -0.04, 0.124, 0.083, 0.098, 2.3], ['hipY', 0.0, 0.128, 0.083, 0.094, 2.4],
  ['hipY', 0.045, 0.121, 0.079, 0.083, 2.4], ['spineY', 0.012, 0.11, 0.076, 0.074, 2.3], ['spineY', 0.06, 0.12, 0.085, 0.079, 2.4],
  ['chestY', 0.015, 0.135, 0.095, 0.085, 2.5], ['chestY', 0.055, 0.145, 0.099, 0.09, 2.6], ['shY', -0.03, 0.138, 0.09, 0.092, 2.5],
  ['shY', -0.006, 0.124, 0.079, 0.083, 2.4], ['shY', 0.011, 0.094, 0.063, 0.069, 2.2], ['neckY', 0.008, 0.056, 0.047, 0.051, 2.1]];
function torsoRings(F) {
  const { d, H, g, fem, p } = F, zc = -0.009 * H;
  return TRUNK.map(([lm, dy, rx, rf, rb, n], i) => {
    let sx = g, sf = g, sb = g;
    if (i >= 7) sx *= p.shoulder;                                           // shoulders by the preset
    if (fem) { if (i <= 2) { sx *= 1.08; sb *= 1.06; } if (i === 4 || i === 5) sx *= 0.86; if (i === 6 || i === 7) sf *= 1.12; if (i >= 7 && i <= 9) sx *= 0.9; }
    return { y: d[lm] + dy * H, rx: rx * H * sx, rf: rf * H * sf, rb: rb * H * sb, n, zc };
  });
}
function lerpRing(R, y) {
  let i = 0; while (i < R.length - 2 && R[i + 1].y < y) i++;
  const a = R[i], b = R[i + 1], k = clamp((y - a.y) / (b.y - a.y));
  return { y, rx: lerp(a.rx, b.rx, k), rf: lerp(a.rf, b.rf, k), rb: lerp(a.rb, b.rb, k), n: lerp(a.n, b.n, k), zc: lerp(a.zc, b.zc, k) };
}
function regionRing(F, region, y) { if (region === 'torso') { const r = lerpRing(F.TORSO, y); return { c: [0, y, r.zc], rx: r.rx, rf: r.rf, rb: r.rb }; } return null; }
// a point on the trunk's surface at x, y (front or back), raised by lift along the normal; its normal
function surfPoint(F, x, y, front, lift) {
  const r = lerpRing(F.TORSO, y), rz = front > 0 ? r.rf : r.rb, ax = Math.min(0.995, Math.abs(x) / r.rx), n = r.n;
  const zz = rz * Math.pow(1 - Math.pow(ax, n), 1 / n);
  const nx = Math.sign(x) * Math.pow(ax, n - 1) / r.rx, nz = front * Math.pow(zz / rz, n - 1) / rz, l = Math.hypot(nx, nz) || 1;
  return { p: [x + nx / l * lift, y, r.zc + front * zz + nz / l * lift], n: [nx / l, 0, nz / l] };
}
function torsoW(F, x, y, z) {
  const { d, H, J } = F;
  let w = chainW([['chest', 9, 0], ['spine', d.chestY + 0.01 * H, 0.035 * H], ['pelvis', d.spineY, 0.035 * H]], y);
  // the shoulders go with the clavicles and a little with the upper arms
  const ax = Math.abs(x), S = x > 0 ? 'L' : 'R';
  const ks = smooth((ax - 0.35 * J['uarm_' + S][0] * Math.sign(x)) / (0.6 * Math.abs(J['uarm_' + S][0]))) * smooth((y - (d.shY - 0.09 * H)) / (0.07 * H));
  if (ks > 0) w = addW(w, { ['clav_' + S]: 0.75, ['uarm_' + S]: 0.25 }, ks * 0.7);
  // below the hips the trunk's skin goes with the thigh on its side
  const kh = smooth((d.hipY + 0.01 * H - y) / (0.07 * H)) * smooth(ax / (0.06 * H));
  if (kh > 0) w = addW(w, { ['thigh_' + S]: 1 }, kh * 0.55);
  return top4(w);
}
// a short skirt (a tunic's, a jacket's): the trunk's weights above the hips, below them mostly the pelvis, the sides a
// little with the thighs (rotating with a thigh would pull the front and back into the body: the hinge is inside it)
function shortSkirtW(F, x, y, z) {
  const { d, H } = F, k = smooth((d.hipY + 0.01 * H - y) / (0.05 * H));
  if (k <= 0) return torsoW(F, x, y, z);
  const r = lerpRing(F.TORSO, Math.max(y, F.TORSO[0].y)), side = smooth((Math.abs(x) / r.rx - 0.2) / 0.55), S = x > 0 ? 'L' : 'R';
  return top4(addW(torsoW(F, x, Math.max(y, d.hipY + 0.012 * H), z), { pelvis: 1 - 0.5 * side, ['thigh_' + S]: 0.5 * side }, k));
}
// a garment's skirt below the hips: the rig's skirt bones by direction round the body (front, back, sides)
function skirtW(F, x, y, z, base) {
  const { d, H } = F, k = smooth((d.hipY + 0.005 * H - y) / (0.08 * H));
  if (k <= 0) return base;
  const a = Math.atan2(x, z - F.TORSO[2].zc), c = Math.cos(a), s = Math.sin(a);
  const sk = { skirt_F: Math.max(0, c) ** 2, skirt_B: Math.max(0, -c) ** 2, skirt_L: Math.max(0, s) ** 2, skirt_R: Math.max(0, -s) ** 2 };
  // the robe's long panels: their second links below the first's tail
  const deep = smooth((F.T.skirt_F[1] - y) / (0.1 * H));
  if (deep > 0 && F.has('skirt_F2')) { sk.skirt_F2 = sk.skirt_F * deep; sk.skirt_F *= 1 - deep; sk.skirt_B2 = sk.skirt_B * deep; sk.skirt_B *= 1 - deep; }
  const out = {}; for (const n in base) out[n] = base[n] * (1 - 0.8 * k);
  for (const n in sk) if (sk[n] > 0.01) out[n] = (out[n] || 0) + sk[n] * 0.8 * k;
  return top4(out);
}

// ---------------------------------------------------------------- limbs
// arm sections: [landmark, dy (H), rx, rf, rb, dx (H, toward the body)]
const ARM = [
  ['shY', 0.008, 0.026, 0.03, 0.03, 0.045], ['shY', -0.008, 0.042, 0.044, 0.044, 0.014], ['shY', -0.04, 0.047, 0.047, 0.045, 0.0],
  ['shY', -0.09, 0.043, 0.046, 0.042, 0.0], ['elbowY', 0.03, 0.038, 0.039, 0.036, 0.0], ['elbowY', 0.0, 0.036, 0.034, 0.038, 0.0],
  ['elbowY', -0.03, 0.041, 0.04, 0.038, 0.0], ['elbowY', -0.08, 0.036, 0.033, 0.033, 0.0], ['wristY', 0.025, 0.029, 0.023, 0.023, 0.0], ['wristY', -0.004, 0.028, 0.02, 0.02, 0.0]];
const LEG = [
  ['hipY', 0.03, 0.068, 0.056, 0.07, 0.022], ['hipY', -0.03, 0.084, 0.078, 0.088, 0.006], ['hipY', -0.1, 0.078, 0.08, 0.078, 0.0],
  ['kneeY', 0.06, 0.062, 0.062, 0.058, 0.0], ['kneeY', 0.012, 0.055, 0.058, 0.05, 0.0], ['kneeY', -0.04, 0.056, 0.052, 0.064, 0.0],
  ['kneeY', -0.1, 0.054, 0.048, 0.064, 0.0], ['ankY', 0.1, 0.042, 0.04, 0.043, 0.0], ['ankY', 0.035, 0.033, 0.031, 0.031, 0.0], ['ankY', 0.0, 0.034, 0.034, 0.032, 0.0]];
function limbRings(F, S, which, off = 0, sel, disp) {
  const { d, H, J, gl } = F, s = S === 'L' ? 1 : -1, tab = which === 'arm' ? ARM : LEG;
  const ls = F.o.limbSeg || {}, base = which === 'arm' ? J['uarm_' + S] : J['thigh_' + S], A = which === 'arm' ? (F.lod === 0 ? angles(ls.arm || 10) : F.lod === 1 ? angles(6) : angles(3, PI / 3)) : (F.lod === 0 ? angles(ls.leg || 12) : F.lod === 1 ? angles(6) : angles(4, PI / 4));
  const idx = sel || tab.map((_, i) => i), fit = F.fitLimb && F.fitLimb[which + '_' + S];
  return idx.map((ti, k) => {
    const [lm, dy, rx, rf, rb, dx] = tab[ti], y = d[lm] + dy * H, c = [base[0] - s * dx * H, y, base[2]];
    const o = typeof off === 'function' ? off(y, k) : off;
    // a supplied body: the section measured on it (limbFit)
    const m = fit && fit[ti];
    if (m) return section([c[0] + m.cx, y, c[2]], m.rx + o, m.rf + o, m.rb + o, 2.1, A, disp ? (a) => disp(a, y) : null);
    return section(c, rx * H * gl + o, rf * H * gl + o, rb * H * gl + o, 2.1, A, disp ? (a) => disp(a, y) : null);
  });
}
function armW(F, S, x, y, z) {
  const { d, H } = F;
  return top4(chainW([['chest', 9, 0], ['clav_' + S, d.shY + 0.03 * H, 0.012 * H], ['uarm_' + S, d.shY + 0.004 * H, 0.02 * H], ['farm_' + S, d.elbowY, 0.03 * H], ['hand_' + S, d.wristY, 0.012 * H]], y));
}
function legW(F, S, x, y, z) {
  const { d, H } = F;
  return top4(chainW([['pelvis', 9, 0], ['thigh_' + S, d.hipY - 0.02 * H, 0.045 * H], ['shin_' + S, d.kneeY, 0.03 * H], ['foot_' + S, d.ankY + 0.004 * H, 0.012 * H]], y));
}
const SIDES = [['L', 1], ['R', -1]];
const pickRows = (F, all, l1, l2) => (F.lod === 0 ? all : F.lod === 1 ? l1 : l2);

// ---------------------------------------------------------------- naked parts (each built only where uncovered)
export function torso(F, o = {}) {
  if (F.sup.body) return suppliedPart(F, ['torso'], o);
  if (F.covered.torso && !o.force) return;
  const { K, lod } = F, R = F.TORSO, rows = pickRows(F, R.map((_, i) => i), [0, 2, 4, 6, 8, 10, 11], [0, 4, 8, 11]);
  const A = angles(lod === 0 ? 16 : lod === 1 ? 9 : 6);
  const rings = rows.map((i) => { const r = R[i]; return section([0, r.y, r.zc], r.rx, r.rf, r.rb, r.n, A); });
  K.skin(sheet(K.THREE, rings), o.mat || F.mat.skin, F.weights.torso, { label: 'body.torso' });
}
export function arms(F, o = {}) {
  if (F.sup.body) return suppliedPart(F, ['arm_L', 'arm_R'], o);
  if (F.covered.arms && !o.force) return;
  // under rolled sleeves only the forearms
  const fore = F.covered.upperArms && !o.force;
  for (const [S] of SIDES) {
    const sel = fore ? pickRows(F, [4, 5, 6, 7, 8, 9], [4, 7, 9], [4, 9]) : pickRows(F, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [0, 2, 5, 7, 9], [0, 5, 9]);
    F.K.skin(sheet(F.K.THREE, limbRings(F, S, 'arm', 0, sel), { caps: 'bottom' }), o.mat || F.mat.skin, F.weights.arm(S), { label: 'body.arms' });
  }
}
export function legs(F, o = {}) {
  if (F.sup.body) return suppliedPart(F, ['leg_L', 'leg_R'], o);
  if (F.covered.legs && !o.force) return;
  for (const [S] of SIDES) {
    const sel = pickRows(F, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [0, 2, 4, 6, 8], [0, 4, 8]);
    F.K.skin(sheet(F.K.THREE, limbRings(F, S, 'leg', 0, sel)), o.mat || F.mat.skin, F.weights.leg(S), { label: 'body.legs' });
  }
}
// The neck: as wide as the jaw's angles are apart, leaning forward from the shoulders, flaring into the trapezius at
// its foot, the pit of the throat between the collarbones; its top runs up under the jaw at the front and to the skull's
// base at the back (inside the head), so the head sits on it rather than on a post.
export function neck(F, o = {}) {
  // (none when a supplied head brings its own neck down into the collar (its set's neck: true, as
  // view3d/parts/base_head.js's does), or o.skip)
  if (o.skip || (F.sup.head && F.sup.head.neck)) return;
  // with a head supplied apart, the body's own triangles on the head bone below the eyes are the neck's top
  if (F.sup.body) return suppliedPart(F, F.sup.bodyHead ? ['neck'] : ['neck', 'head'], { ...o, below: F.sup.bodyHead ? undefined : F.J.head[1] + headFrame(F).y0 + 0.5 * headFrame(F).hh });
  const { K, d, H, J, lod } = F, A = angles(lod === 0 ? 12 : lod === 1 ? 6 : 4), g = F.g * (F.fey ? 0.92 : 1) * (F.fem ? 0.9 : 1);
  if (lod === 2 && o.collar) return;
  const hf = headFrame(F), hy = J.head[1];
  const rows = [
    // y, half width, front, back, centre z, the throat's pit (front dent): from inside the trunk up the slope of the
    // trapezius to the neck proper, which narrows a little under the head
    [d.shY - 0.03 * H, 0.14, 0.06, 0.075, -0.015, 0], [d.shY + 0.002 * H, 0.108, 0.048, 0.062, -0.017, 0.012], [d.shY + 0.016 * H, 0.072, 0.045, 0.054, -0.012, 0.006],
    [d.shY + 0.03 * H, 0.052, 0.043, 0.048, -0.006, 0], [hy - 0.01 * H, 0.047, 0.043, 0.046, 0, 0]];
  const rings = rows.map(([y, rx, rf, rb, zc, pit]) => section([0, y, zc * H], rx * H * g, rf * H * g, rb * H * g, 2.2, A, pit ? (a) => -pit * H * gauss(a / 0.35) * (Math.cos(a) > 0 ? 1 : 0) - (Math.cos(a) < 0 ? 0 : 0) : null));
  // the top: under the jaw at the front, the skull's base at the back
  rings.push(A.map((a) => { const c = Math.cos(a), u = lerp(0.36, 0.1, (c + 1) / 2), r = 0.04 * H * g; return [Math.sin(a) * r * 0.95, hy + hf.y0 + u * hf.hh, c * (c > 0 ? 0.2 : 0.3) * hf.hh]; }));
  const use = lod === 0 ? rings : lod === 1 ? (o.collar ? [rings[3], rings[5]] : [rings[0], rings[1], rings[3], rings[5]]) : [rings[0], rings[2], rings[5]];
  K.skin(sheet(K.THREE, use), F.mat.skin, F.weights.neck, { label: 'body.neck' });
}
// ---------------------------------------------------------------- hands: a palm, four fingers and a thumb, curled
// In the hand bone's frame (wrist at the origin, fingers down -y, thumb forward +z, the palm facing in, -s x): the
// rig's grip axis runs along z through the palm's centre [-s palmIn, -palm, 0], and a curl of 1 wraps the fingers
// round a bar of about 0.013 H there; 0 opens them flat. LOD 1: the palm and one curled band for the fingers; LOD 2:
// a block.
export function hands(F, o = {}) {
  if (F.sup.body) return suppliedPart(F, ['hand_L', 'hand_R'], o);
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || F.mat.skin, curl = Object.assign({ L: 0.85, R: 0.85 }, F.o.curl, o.curl);
  for (const [S, s] of SIDES) {
    const c = curl[S], gx = -s * d.palmIn, gy = -d.palm, hk = H * (F.fem ? 0.92 : 1) * (F.fey ? 0.95 : 1);
    if (lod === 2 && o.far === false) continue;
    if (lod === 2) { K.mesh(K.box(0.035 * hk, 0.09 * hk, 0.045 * hk, 0), mat, { bone: 'hand_' + S, pos: [s * 0.004 * hk, -0.045 * hk, 0], label: 'body.hands' }); continue; }
    // the palm: from the wrist to the knuckles, its inner face beside the grip
    const xc = gx + s * 0.024 * hk, yk = gy + 0.004 * hk;
    const PA = lod === 0 ? angles(6, PI / 6) : angles(4, PI / 4);
    const prow = [[0.006, 0.016, 0.017], [-0.02, 0.013, 0.023], [yk / hk + 0.006, 0.012, 0.025], [yk / hk - 0.002, 0.009, 0.023]];
    const palm = (lod === 0 ? prow : [prow[0], prow[3]]).map(([y, tx, wz]) => section([xc, y * hk, 0.002 * hk], wz * hk, tx * hk, tx * hk, 2.6, PA).map((p) => [xc + (p[2] - 0.002 * hk), p[1], (p[0] - xc) + 0.002 * hk]));
    K.mesh(sheet(THREE, palm, { caps: 'both' }), mat, { bone: 'hand_' + S, label: 'body.hands' });
    // a finger: a centreline from the knuckle, each joint bent toward the palm by its share of the curl
    const finger = (z0, len, r0, nRad, steps, w = 1) => {
      let p = [xc - s * 0.004 * hk, yk, z0], phi = 0;
      const pts = [p], seg = [0.42, 0.31, 0.27], bend = [1.25, 1.45, 1.1];
      for (let j = 0; j < 3; j++) { phi += c * bend[j] * (j === 0 ? 1 : 1); const dir = [-s * Math.sin(phi), -Math.cos(phi), 0]; p = V.add(p, V.mul(dir, len * seg[j])); pts.push(p); }
      const rings = [];
      for (let j = 0; j < pts.length; j++) {
        const t = V.norm(V.sub(pts[Math.min(j + 1, 3)], pts[Math.max(j - 1, 0)])), zA = [0, 0, 1], xA = V.cross(t, zA), r = r0 * (1 - 0.22 * j / 3);
        const ring = [];
        for (let k = 0; k < nRad; k++) { const a = (k + 0.5) / nRad * TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r * w; ring.push(V.add(pts[j], V.add(V.mul(xA, ca), V.mul(zA, sa)))); }
        rings.push(ring);
      }
      return sheet(THREE, steps === 3 ? rings : [rings[0], rings[1], rings[3]], { caps: 'top' });
    };
    if (lod === 0) {
      const Z = [0.019, 0.006, -0.007, -0.019], LN = [1.0, 1.08, 1.02, 0.84];
      for (let f = 0; f < 4; f++) K.mesh(finger(Z[f] * hk, 0.06 * hk * LN[f], 0.0085 * hk * (f === 3 ? 0.85 : 1), 4, 3), mat, { bone: 'hand_' + S, label: 'body.hands' });
    } else K.mesh(finger(0.0, 0.062 * hk, 0.009 * hk, 4, 2, 2.6), mat, { bone: 'hand_' + S, label: 'body.hands' });
    // the thumb: from the heel of the palm forward and down, over the grip when curled
    const t0 = [xc - s * 0.004 * hk, -0.018 * hk, 0.02 * hk], t1 = V.lerp([xc - s * 0.01 * hk, -0.035 * hk, 0.042 * hk], [gx - s * 0.008 * hk, gy + 0.012 * hk, 0.036 * hk], c), t2 = V.lerp([xc - s * 0.012 * hk, -0.05 * hk, 0.06 * hk], [gx - s * 0.016 * hk, gy - 0.004 * hk, 0.03 * hk], c);
    const tr = [t0, t1, t2].map((pt, j, arr) => {
      const t = V.norm(V.sub(arr[Math.min(j + 1, 2)], arr[Math.max(j - 1, 0)])), up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], xA = V.norm(V.cross(t, up)), yA = V.cross(xA, t), r = 0.011 * hk * (1 - 0.25 * j / 2);
      const n = lod === 0 ? 4 : 3; return Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * TAU; return V.add(pt, V.add(V.mul(xA, Math.cos(a) * r), V.mul(yA, Math.sin(a) * r))); });
    });
    K.mesh(sheet(THREE, lod === 0 ? tr : [tr[0], tr[2]], { caps: 'top' }), mat, { bone: 'hand_' + S, label: 'body.hands' });
  }
}

// ---------------------------------------------------------------- feet (bare, or the last a boot is built on)
// rows along z from the heel: [z (H), y (H), half width, half height, flat]
const FOOT = [[-0.044, 0.034, 0.026, 0.03, 0.5], [-0.024, 0.042, 0.034, 0.04, 0.6], [0.008, 0.036, 0.036, 0.034, 0.6], [0.045, 0.024, 0.036, 0.022, 0.65], [0.08, 0.018, 0.034, 0.016, 0.6], [0.106, 0.014, 0.022, 0.011, 0.5]];
function footRings(F, S, off = 0, rows) {
  const { H, J, lod } = F, x = J['foot_' + S][0], A = lod === 0 ? angles(8, PI / 8) : lod === 1 ? angles(5, PI / 5) : angles(4, PI / 4);
  return rows.map((i) => {
    const [z, y, w, h, fl] = FOOT[i], k = H * (F.fem ? 0.92 : 1);
    // a section in the xy plane (the foot runs along z): the sole cut flat
    return A.map((a) => { const sx = Math.sin(a), sy = Math.cos(a); let yy = sy * (h * k + off); yy = Math.max(yy, -(h * k + off) * (1 - fl)); return [x + sx * (w * k + off), y * k + yy + 0.002 * H * (off > 0 ? 0 : 1), z * k]; });
  });
}
function footW(F, S) { const tz = F.J['toe_' + S][2]; return (i, x, y, z) => { const k = smooth((z - tz + 0.012 * F.H) / (0.03 * F.H)); return { ['foot_' + S]: 1 - k, ['toe_' + S]: k }; }; }
export function feet(F, o = {}) {
  if (F.sup.body) return suppliedPart(F, ['foot_L', 'foot_R'], o);
  if (F.covered.feet && !o.force) return;
  for (const [S] of SIDES) F.K.skin(sheet(F.K.THREE, footRings(F, S, 0, pickRows(F, [0, 1, 2, 3, 4, 5], [0, 2, 4, 5], [0, 3, 5])), { caps: 'both' }), o.mat || F.mat.skin, footW(F, S), { label: 'body.feet' });
}

// ---------------------------------------------------------------- the head
// Built to the Loomis construction, in units of the head's height (chin to crown, hh): the eyes on the half, the
// face in three equal parts (hairline 0.9, brow 0.6, nose base 0.3, chin 0), the mouth a third of the way from the
// nose to the chin, the ears between the brow and the nose base behind the jaw's angle; the head two thirds as wide
// as it is tall and nearly as deep. Horizontal rows from under the chin to the crown, each a section that is flat
// across the face and round over the skull; below the ears the rows end at the jaw line, so their backs make the
// underside of the jaw that the neck comes out of. On the face: the nose (bridge, tip, the wings of the nostrils),
// the eye sockets under a brow ridge with the eyeballs set in them, cheekbones, lips and the mouth's line, the chin.
// x across (+ the figure's left), z forward, both in hh from the head bone's vertical axis; u up from the chin.
// rows: [u, half width W, front zF, back zB, z of the widest point zW, squareness of the face nF]
const HROW = [
  [-0.03, 0.09, 0.25, 0.14, 0.19, 2.0], [0.04, 0.165, 0.35, 0.12, 0.23, 2.4], [0.1, 0.215, 0.365, 0.04, 0.19, 2.6], [0.16, 0.25, 0.38, -0.04, 0.12, 2.7],
  [0.2, 0.268, 0.385, -0.1, 0.07, 2.7], [0.24, 0.28, 0.39, -0.16, 0.03, 2.7], [0.3, 0.297, 0.39, -0.26, 0.0, 2.7], [0.37, 0.315, 0.39, -0.37, -0.02, 2.7],
  [0.44, 0.326, 0.385, -0.44, -0.03, 2.7], [0.51, 0.333, 0.39, -0.48, -0.04, 2.6], [0.58, 0.338, 0.415, -0.5, -0.05, 2.5], [0.66, 0.342, 0.425, -0.51, -0.06, 2.4],
  [0.76, 0.336, 0.41, -0.5, -0.07, 2.3], [0.85, 0.3, 0.365, -0.45, -0.07, 2.2], [0.93, 0.22, 0.27, -0.35, -0.06, 2.1], [0.985, 0.1, 0.12, -0.17, -0.05, 2.0]];
// angles round a row (0 = the front, + toward the figure's left): close together across the face
const HA0 = [0, 6, 13, 21, 31, 44, 60, 82, 125].map((x) => x * PI / 180), HA1 = [0, 18, 45, 85, 135].map((x) => x * PI / 180), HA2 = [0, 50, 110].map((x) => x * PI / 180);
const both = (A) => [...A, ...A.slice(1).reverse().map((a) => TAU - a)].concat(A.includes(PI) ? [] : [PI]).filter((a, i, arr) => arr.indexOf(a) === i).sort((p, q) => p - q);
const HA = [both(HA0), both(HA1), both(HA2)];
const keyed = (u, ks) => { if (u <= ks[0][0]) return ks[0][1]; for (let i = 0; i < ks.length - 1; i++) if (u <= ks[i + 1][0]) { const t = smooth((u - ks[i][0]) / (ks[i + 1][0] - ks[i][0])); return lerp(ks[i][1], ks[i + 1][1], t); } return ks[ks.length - 1][1]; };
const gauss = (v) => Math.exp(-v * v);
function hrow(u) {
  let i = 0; while (i < HROW.length - 2 && HROW[i + 1][0] < u) i++;
  const a = HROW[i], b = HROW[i + 1], t = clamp((u - a[0]) / (b[0] - a[0]));
  return a.map((v, j) => lerp(v, b[j], t));
}
// the face's features: how far forward (dz) a point of the face at x, u stands off the plain section; o: options
function faceZ(F, x, u, O) {
  const ax = Math.abs(x), ex = O.expression || 'calm', age = O.age || 0, nk = F.fem ? 0.85 : 1;
  let dz = 0;
  // the nose: its height off the face and its half width, from the base (the wings of the nostrils) to the root
  const nh = keyed(u, [[0.25, 0], [0.29, 0.09], [0.33, 0.155], [0.37, 0.145], [0.44, 0.11], [0.51, 0.07], [0.57, 0.035], [0.62, 0]]) * nk;
  const nw = keyed(u, [[0.28, 0.1], [0.33, 0.085], [0.42, 0.055], [0.56, 0.05]]);
  if (ax < nw) dz += nh * Math.pow(1 - (ax / nw) ** 2, 1.4);
  dz += 0.022 * gauss((ax - 0.075) / 0.03) * gauss((u - 0.31) / 0.025) * nk;                  // the nostrils' wings
  dz -= 0.04 * gauss((ax - 0.145) / 0.075) * gauss((u - 0.5) / 0.055);                         // the eye sockets
  dz += (ex === 'stern' ? 0.03 : 0.022) * gauss((u - 0.585) / 0.035) * (1 - smooth((ax - 0.16) / 0.14)) * (F.fem ? 0.6 : 1);   // brow ridge
  dz += 0.025 * gauss((ax - 0.25) / 0.06) * gauss((u - 0.42) / 0.05);                          // cheekbones
  dz -= (0.01 + age * 0.02) * gauss((ax - 0.24) / 0.06) * gauss((u - 0.3) / 0.05);             // under them
  dz += 0.022 * gauss((u - 0.225) / 0.025) * gauss(ax / 0.11);                                  // upper lip
  dz += 0.026 * gauss((u - 0.155) / 0.028) * gauss(ax / 0.1);                                   // lower lip
  dz -= 0.02 * gauss((u - 0.19) / 0.012) * gauss(ax / (ex === 'grin' ? 0.16 : 0.12));          // the mouth's line
  dz -= 0.015 * gauss((u - 0.1) / 0.02) * gauss(ax / 0.12);                                     // under the lower lip
  dz += (F.fem ? 0.02 : 0.045) * gauss((u - 0.05) / 0.04) * gauss(ax / 0.12);                 // the chin
  return dz;
}
// a point of the head at u, angle a, raised by lift (hh) along the section's outward direction; in hh units
function headXZ(F, u, a, O, lift = 0, feat = true) {
  if (F.sup && F.sup.headTris) { const r = headRay(F, u, a, lift); if (r) return r; }
  return headXZa(F, u, a, O, lift, feat);
}
function headXZa(F, u, a, O, lift = 0, feat = true) {
  const [, W0, zF, zB, zW, nF] = hrow(u), s = Math.sin(a), c = Math.cos(a), W = W0 * (F.fem && u < 0.3 ? 0.92 : 1) * (F.fey ? 0.95 : 1);
  const x = W * Math.sign(s) * Math.pow(Math.abs(s), 2 / (c > 0 ? nF : 2.1));
  let z = c >= 0 ? zW + (zF - zW) * Math.pow(c, 2 / nF) : zW - (zW - zB) * Math.pow(-c, 2 / 2.1);
  if (feat && c > 0) z += faceZ(F, x, u, O) * smooth(c * 3);
  const nx = Math.sign(s) * Math.abs(s), nz = c, l = Math.hypot(nx, nz) || 1;
  return [x + nx / l * lift, z + nz / l * lift];
}
function headFrame(F) {
  const { H, J, d } = F, hh = 0.142 * H * (F.fem ? 0.95 : 1) * (F.fey ? 1.02 : 1), top = d.crown - J.head[1] + 0.004 * H;
  return { y0: top - hh, hh };
}
// shading painted on the skin as vertex colour (no triangles): with eyeStyle 'socket' the eye sockets in shadow, and
// under a cap (O.capped) the peak's shadow over the brow and eyes, fading out down the nose
function shadeFace(F, g, O) {
  if (O.eyeStyle !== 'socket') return g;
  const hf = headFrame(F), hh = hf.hh, P = g.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) / hh, u = (P.getY(i) - hf.y0) / hh, z = P.getZ(i) / hh, ax = Math.abs(x), front = smooth((z - 0.1) / 0.2);
    const sock = gauss((ax - 0.15) / 0.08) * gauss((u - 0.5) / 0.07) * front;
    const brim = O.capped ? smooth((u - 0.27) / 0.2) * smooth((z + 0.1) / 0.35) : 0;
    // linear colour, and the lit skin is bright: a shadow that reads needs a factor of a fifth or less
    const k = lerp(1, 0.03, sock) * lerp(1, 0.05, brim);
    col[3 * i] = k; col[3 * i + 1] = k * (1 - 0.06 * sock); col[3 * i + 2] = k * (1 - 0.04 * sock);
  }
  g.setAttribute('color', new F.K.THREE.Float32BufferAttribute(col, 3));
  return g;
}
// the skull and face as one sheet, in the head bone's frame (head() and exportMeshes())
function skullGeo(F, O, lod) {
  const hf = headFrame(F), hh = hf.hh, A = HA[lod], capped = O.capped;
  const us = (lod === 0 ? [...HROW.map((r) => r[0]), 0.33].sort((p, q) => p - q) : lod === 1 ? (capped ? [-0.03, 0.16, 0.33, 0.46, 0.76] : [-0.03, 0.1, 0.22, 0.33, 0.46, 0.6, 0.76, 0.93]) : capped ? [0.08, 0.62] : [0.04, 0.3, 0.58, 0.9]).filter((u) => !capped || u <= capped + 0.02);
  const rings = us.map((u) => A.map((a) => { const [x, z] = headXZa(F, u, a, O, 0, lod < 2); return [x * hh, hf.y0 + u * hh, z * hh]; }));
  const last = us[us.length - 1];
  return sheet(F.K.THREE, rings, { caps: 'both', capPoint: { top: [0, hf.y0 + Math.min(1, last + 0.02) * hh, -0.05 * hh] } });
}
export function head(F, o = {}) {
  const { K, H, lod } = F, THREE = K.THREE, O = Object.assign({}, F.o, o), hf = headFrame(F), hh = hf.hh, zo = 0.0;
  K.at('head');
  const capped = O.capped, sup = F.sup.head || (F.sup.bodyHead && F.sup.body), feat = sup ? new Set(sup.features || []) : null;
  const P = (u, a, lift = 0, ft = lod < 2) => { const [x, z] = headXZ(F, u, a, O, lift, ft); return [x * hh, hf.y0 + u * hh, z * hh + zo]; };
  if (F.sup.head) suppliedHead(F, capped);
  else if (sup) suppliedPart(F, ['head'], { capped });
  else K.mesh(shadeFace(F, skullGeo(F, O, lod), O), F.mat.skin, { label: 'body.head' });
  F.headInfo = { y0: hf.y0, hh, eyeY: hf.y0 + 0.5 * hh, crownY: hf.y0 + hh, point: P, k: hh / 0.142 };
  if (lod === 2) return;
  const want = (f) => !feat || feat.has(f);
  // the eyes, set in the sockets under the brow: a white and the iris (fey: glowing)
  // o.eyeStyle 'socket': no bead eyes but the sockets as shadowed hollows (shadeFace darkens them on the skin) with a
  // dark pupil glinting in each
  if (O.eyeStyle === 'socket' && want('eyes') && lod === 0) for (const s of [1, -1]) {
    const u = 0.495, a = s * Math.asin(clamp(0.145 / 0.33)), [x, z] = headXZ(F, u, a, O, 0);
    K.mesh(K.ball(hh, 5, 3), F.mat.eye, { pos: [x * hh - s * 0.004 * hh, hf.y0 + u * hh, (z + 0.004) * hh], scale: [0.026, 0.022, 0.012], label: 'body.head' });
  }
  for (const s of [1, -1]) {
    if (!want('eyes') || O.eyeStyle === 'socket') break;
    const x = s * 0.145, u = 0.5, [, z0] = headXZa(F, u, Math.asin(clamp(0.145 / 0.33)), O, 0, false);
    const zc = z0 - 0.04, r = 0.052;
    if (lod === 0) K.mesh(K.ball(r * hh, 5, 3), F.mat.white, { pos: [x * hh, hf.y0 + u * hh, zc * hh], scale: [1, 0.85, 0.9], label: 'body.head' });
    if (lod === 0 || O.eyes) K.mesh(K.cyl(0.026 * hh, 0.026 * hh, 0.01 * hh, 6), F.mat.eye, { pos: [x * hh, hf.y0 + u * hh, (zc + r * 0.86) * hh], rot: [PI / 2, 0, 0], label: 'body.head' });
    // the upper lid: a fold of skin over the eyeball
    if (lod === 0 && !capped) K.mesh(K.ball(r * 1.08 * hh, 5, 2), F.mat.skin, { pos: [x * hh, hf.y0 + (u + 0.012) * hh, (zc + 0.004) * hh], scale: [1.05, 0.6, 1], label: 'body.head' });
  }
  // the mouth's line, darker, under the moustache when there is one
  if (lod === 0 && want('mouth')) K.mesh(K.box(0.2 * hh, 0.012 * hh, 0.02 * hh, 0), F.mat.lip, { pos: [0, hf.y0 + 0.19 * hh, (headXZ(F, 0.19, 0, O)[1] - 0.004) * hh], label: 'body.head' });
  // the ears: between the brow and the nose base, behind the jaw's angle, tipped back a little; fey: long and pointed
  const ears = O.ears || (F.fey ? 'pointed' : 'round');
  for (const s of [1, -1]) {
    if (!want('ears')) break;
    const u = 0.45, [x0] = headXZa(F, u, s * PI / 2, O, 0, false), y = hf.y0 + u * hh;
    if (ears === 'pointed') K.mesh(K.cone(0.09 * hh, 0.5 * hh, lod === 0 ? 5 : 3), F.mat.skin, { pos: [x0 * hh + s * 0.05 * hh, y + 0.16 * hh, -0.16 * hh], rot: [-0.75, 0, -s * 0.85], scale: [0.4, 1, 1], label: 'body.head' });
    else {
      K.mesh(K.ball(hh, lod === 0 ? 6 : 4, lod === 0 ? 4 : 2), F.mat.skin, { pos: [x0 * hh + s * 0.018 * hh, y, -0.1 * hh], scale: [0.045, 0.15, 0.085], rot: [-0.22, s * 0.35, 0], label: 'body.head' });
      if (lod === 0 && !capped) K.mesh(K.ball(hh, 5, 3), F.mat.lip, { pos: [x0 * hh + s * 0.045 * hh, y + 0.01 * hh, -0.09 * hh], scale: [0.012, 0.075, 0.04], rot: [-0.22, s * 0.35, 0], label: 'body.head' });
    }
  }
  // the moustache and beard, laid on the face
  const mst = O.moustache === undefined ? (F.fey || F.fem ? false : 'walrus') : O.moustache, hc = O.age > 0.6 ? 0x9a948c : (O.beardColor !== undefined ? O.beardColor : 0x4a2f1c);
  const bm = K.M.cloth(hc, { rough: 1, bump: 3 });
  if (mst) {
    const droop = mst === 'walrus' ? 0.09 : 0.03, w = mst === 'walrus' ? 0.17 : 0.13;
    const pts = [[-w, 0.235 - droop], [-w * 0.55, 0.235], [0, 0.255], [w * 0.55, 0.235], [w, 0.235 - droop]].map(([x, u]) => { const a = Math.asin(clamp(x / 0.3, -1, 1)); const [px, z] = headXZ(F, u, a, O, 0.02); return [px * hh, hf.y0 + u * hh, z * hh]; });
    if (lod === 0) K.mesh(K.tube(pts, 0.035 * hh, { seg: 8, radial: 4 }), bm, { scale: [1, 0.8, 1], label: 'body.head' });
    else K.mesh(K.box(w * 1.7 * hh, 0.06 * hh, 0.05 * hh, 0), bm, { pos: [0, hf.y0 + 0.23 * hh, (headXZ(F, 0.23, 0, O)[1] + 0.01) * hh], label: 'body.head' });
  }
  if (O.beard) {
    const BA = (lod === 0 ? [-95, -75, -55, -35, -18, 0, 18, 35, 55, 75, 95] : [-90, -45, 0, 45, 90]).map((x) => x * PI / 180);
    const bu = O.beard === 'short' ? [-0.03, 0.1, 0.2, 0.3] : [-0.12, -0.03, 0.1, 0.2, 0.3];
    const rings = bu.map((u) => BA.map((a) => { const uu = Math.max(-0.03, u), lift = u < -0.03 ? 0.08 : 0.035; const [x, z] = headXZ(F, uu, a, O, lift); return [x * hh, hf.y0 + u * hh, z * hh]; }));
    K.mesh(sheet(THREE, rings, { open: true }), K.M.custom({ ...bm, side: 'double' }), { label: 'body.head' });
  }
}

// ---------------------------------------------------------------- hair
// 'crop': a close shell over the skull from the hairline (Loomis: 0.9 at the front, receding at the temples, above
// the ears at the sides, the nape at the back) to the crown, its lower edge broken into locks and its surface into
// clumps (LOD 0); sideburns down to the ears' middle. 'tied': the crop and a short tail at the nape; 'long': the crop
// and a fall down the back to the shoulder blades (soft on neck and chest). Under a cap only what shows below its
// edge is built: o.under (u of the cap's lower edge) trims the top off; at LOD 1 and 2 it is left out under a cap.
export function hair(F, o = {}) {
  const { K, lod } = F, O = Object.assign({}, F.o, o), style = O.hair === undefined ? 'crop' : O.hair;
  if (!style || style === 'none' || !F.headInfo || (lod > 0 && o.under !== undefined)) return;
  const hi = F.headInfo, hh = hi.hh, mat = o.mat || F.mat.hair, THREE = K.THREE;
  const A = HA[lod];
  const line = (a) => { const aa = Math.abs(((a + PI) % TAU) - PI); return aa < 0.35 ? 0.88 : aa < 0.9 ? lerp(0.88, 0.76, (aa - 0.35) / 0.55) : aa < 1.25 ? lerp(0.76, 0.48, (aa - 0.9) / 0.35) : aa < 1.75 ? 0.6 : lerp(0.6, 0.3, smooth((aa - 1.75) / 1.0)); };
  const top = o.under !== undefined ? o.under + 0.05 : 1.0, nV = lod === 0 ? 6 : 3, thick = (O.hairThick || 0.04);
  const rings = [];
  for (let v = 0; v <= nV; v++) {
    rings.push(A.map((a, j) => {
      const u0 = line(a) + (lod === 0 && v === 0 ? (hash(j, 7) - 0.5) * 0.05 : 0), u = Math.min(lerp(u0, top, v / nV), 0.985);
      const clump = lod === 0 && v > 0 && v < nV ? (hash(j, v) - 0.4) * 0.025 : 0;
      // pushed out from the skull's centre (u 0.45), so the shell clears the skull at the crown as well as at the sides
      const [x, z] = headXZ(F, u, a, O, 0, false), q = [x, u - 0.45, z + 0.05], l = Math.hypot(...q), f = 1 + (thick * (v === 0 ? 0.3 : 1) + clump) / l;
      return [q[0] * f * hh, hi.y0 + (0.45 + q[1] * f) * hh, (q[2] * f - 0.05) * hh];
    }));
  }
  K.mesh(sheet(THREE, rings, { caps: top >= 0.99 ? 'top' : false, capPoint: { top: [0, hi.crownY + thick * hh, -0.05 * hh] } }), mat, { bone: 'head', label: 'body.hair' });
  if (style === 'tied' && lod < 2) K.mesh(K.cone(0.08 * hh, 0.45 * hh, 5), mat, { bone: 'head', pos: [0, hi.y0 + 0.42 * hh, -0.52 * hh], rot: [PI - 0.35, 0, 0], label: 'body.hair' });
  if (style === 'long') {
    // a fall down the back: an open sheet from the nape over the neck to the shoulder blades, soft on neck and chest
    const { d, H, J } = F, BA = (lod === 0 ? [-80, -55, -30, -10, 10, 30, 55, 80] : [-70, -25, 25, 70]).map((x) => (x + 180) * PI / 180);
    const hy = J.head[1], ys = lod === 0 ? [hy + hi.y0 + 0.55 * hh, hy + hi.y0 + 0.2 * hh, d.neckY, d.shY - 0.06 * H, d.shY - 0.14 * H] : [hy + hi.y0 + 0.55 * hh, d.neckY, d.shY - 0.14 * H];
    const rr = ys.map((y, i) => BA.map((a, j) => {
      const w = (0.3 + i * 0.05) * hh, x = Math.sin(a) * w, z = (-0.5 - i * 0.12) * hh + Math.cos(a) * 0.1 * hh;
      return [x + (lod === 0 && i === ys.length - 1 ? (hash(j, 3) - 0.5) * 0.01 : 0), y - (i === ys.length - 1 && lod === 0 ? hash(j, 9) * 0.03 * H : 0), z];
    }));
    K.skin(sheet(THREE, rr, { open: true }), K.M.custom({ ...mat, side: 'double' }), (i, x, y, z) => top4(chainW([['head', J.head[1] + 0.02 * H, 0.02 * H], ['neck', d.neckY, 0.02 * H], ['chest', -1, 0]], y)), { label: 'body.hair' });
  }
}

// ---------------------------------------------------------------- garments: offset shells of the body
// The tunic (or any coat to the hip): the trunk's sections pushed out by the cloth's thickness, eased at the chest,
// gathered under a belt (a cinch and a little blousing over it), a skirt below the belt to o.skirt under the hips that
// flares and follows the thighs (the rig's skirt bones), and sleeves over the arms to the wrist (a crease inside the
// elbow, a fold over its point). o.collar / o.cuffs: materials for a stand collar and cuffs.
export function tunic(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || K.M.cloth({ team: 1 }), off = (o.offset || 0.012) * H / 0.61 * 0.61;
  const R = F.TORSO, by = o.belt === false ? null : (o.belt || d.hipY + 0.03 * H), skirt = (o.skirt === undefined ? 0.1 : o.skirt) * H, flare = (o.flare === undefined ? 0.025 : o.flare) * H;
  // the rows: the hem, the skirt, under and over the belt, then the trunk's own rows above it
  const rows = [];
  const hemY = d.hipY - skirt, belt = by;
  const base = (y) => lerpRing(R, Math.max(y, R[0].y));
  if (skirt > 0) {
    for (const [t, f] of (lod === 0 ? [[0, 1], [0.45, 0.55], [0.8, 0.15]] : lod === 1 ? [[0, 1]] : [[0, 1]])) {
      const y = lerp(hemY, belt !== null ? belt - 0.03 * H : d.hipY, t), r = base(Math.max(y, R[2].y)); rows.push({ y, rx: r.rx + off + 0.006 * H + flare * f, rf: r.rf + off + 0.02 * H + flare * f, rb: r.rb + off + 0.012 * H + flare * f, n: 2.2, zc: r.zc });
    }
  }
  if (belt !== null) {
    const r0 = base(belt);
    if (lod === 0) rows.push({ y: belt - 0.012 * H, rx: r0.rx + off * 0.7, rf: r0.rf + off * 0.7, rb: r0.rb + off * 0.7, n: r0.n, zc: r0.zc });
    rows.push({ y: belt, rx: r0.rx + off * 0.35, rf: r0.rf + off * 0.35, rb: r0.rb + off * 0.35, n: r0.n, zc: r0.zc, cinch: true });
    if (lod === 0) { const r1 = base(belt + 0.02 * H); rows.push({ y: belt + 0.02 * H, rx: r1.rx + off * 1.35, rf: r1.rf + off * 1.4, rb: r1.rb + off * 1.3, n: r1.n, zc: r1.zc }); }
  }
  const above = R.filter((r, i) => r.y > (belt !== null ? belt + 0.035 * H : hemY + 0.01) && (lod === 0 || (lod === 1 ? [5, 7, 9, 10, 11].includes(i) : i === 7 || i === R.length - 1)));
  for (const r of above) rows.push({ y: r.y, rx: r.rx + off * (r === R[R.length - 1] ? 0.6 : 1), rf: r.rf + off, rb: r.rb + off, n: r.n, zc: r.zc });
  const A = angles(lod === 0 ? 12 : lod === 1 ? 8 : 5);
  // small folds: a crease or two over the belt, across the small of the back
  const rings = rows.map((r) => section([0, r.y, r.zc], r.rx, r.rf, r.rb, r.n, A, lod === 0 && r.cinch ? (a) => -0.003 * H * Math.abs(Math.sin(a * 4)) : null));
  // a short skirt goes with the thighs (torsoW blends them in below the hips); a long one with the rig's skirt bones
  const tw = skirt > 0.16 * H ? (i, x, y, z) => skirtW(F, x, y, z, torsoW(F, x, y, z)) : (i, x, y, z) => shortSkirtW(F, x, y, z);
  K.skin(sheet(THREE, rings), mat, tw, { label: 'body.tunic' });
  F.covered.torso = true;
  // the collar: a band round the neck's foot
  if (o.collar && lod < 2) {
    const r = R[R.length - 1], y = r.y, cr = 0.06 * H * F.g;
    K.mesh(K.cyl(cr * 0.92, cr, 0.034 * H, lod === 0 ? 14 : 8, true), o.collar, { bone: 'chest', pos: [0, y + 0.008 * H - F.J.chest[1], -0.007 * H - F.J.chest[2]], label: 'body.tunic' });
  }
  // rolled sleeves: to just above the elbow, a thick roll of cloth at the edge; the forearms bare (arms() builds them)
  if (o.sleeves === 'rolled') {
    for (const [S] of SIDES) {
      const offA = (y) => off * (o.sleeveFit || 0.5) + 0.002 * H;
      K.skin(sheet(THREE, limbRings(F, S, 'arm', offA, pickRows(F, [0, 1, 2, 3, 4], [0, 2, 4], [0, 4]))), mat, F.weights.arm(S), { label: 'body.tunic' });
      if (lod === 0) { const y = d.elbowY + 0.03 * H, r = 0.042 * H * F.gl + off * (o.sleeveFit || 0.5); K.mesh(K.torus(r, 0.008 * H, lod === 0 ? 5 : 3, lod === 0 ? 10 : 6), mat, { bone: 'uarm_' + S, pos: [0, y - F.J['uarm_' + S][1], 0], rot: [PI / 2, 0, 0], label: 'body.tunic' }); }
    }
    F.covered.upperArms = true;
  } else if (o.sleeves !== false) {
    for (const [S] of SIDES) {
      const sel = pickRows(F, [0, 1, 2, 3, 4, 5, 7, 8], [0, 5, 8], [0, 8]);
      // the elbow: a crease inside (front) and the cloth pulled over its point (back)
      const disp = lod === 0 ? (a, y) => { const ke = bumpF(y, d.elbowY - 0.03 * H, d.elbowY + 0.03 * H); return ke * (Math.cos(a) > 0 ? -0.006 * H * Math.cos(a) ** 2 : 0.004 * H); } : null;
      const offA = (y) => off * (o.sleeveFit || 0.5) + (y < d.elbowY ? 0.003 * H : 0) + (y < d.wristY + 0.04 * H ? 0.002 * H : 0);
      K.skin(sheet(THREE, limbRings(F, S, 'arm', offA, sel, disp), { caps: 'top' }), mat, F.weights.arm(S), { label: 'body.tunic' });
      if (o.cuffs && lod === 0) { const w = F.J['hand_' + S]; K.mesh(K.cyl(0.033 * H * F.gl, 0.035 * H * F.gl, 0.05 * H, lod === 0 ? 10 : 6, true), o.cuffs, { bone: 'farm_' + S, pos: [0, w[1] + 0.022 * H - F.J['farm_' + S][1], 0], label: 'body.tunic' }); }
    }
    F.covered.arms = true;
  }
  return { belt, hemY };
}
// trousers from the waist to the ankle (or to o.to 'calf', into boots or gaiters): the seat (unless a coat covers it),
// the legs eased over the knee with a fold behind it, gathered at the bottom
export function trousers(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || K.M.cloth(0x262931), off = (o.offset || 0.007) * H;
  if (o.seat !== false && !F.covered.torso) {
    const A = angles(lod === 0 ? 16 : lod === 1 ? 9 : 6), rows = [0, 1, 2, 3, 4].filter((i) => lod === 0 || i % 2 === 0);
    K.skin(sheet(THREE, rows.map((i) => { const r = F.TORSO[i]; return section([0, r.y, r.zc], r.rx + off, r.rf + off, r.rb + off, r.n, A); })), mat, F.weights.torso, { label: 'body.trousers' });
  }
  const to = o.to || 'ankle', stop = to === 'calf' ? 7 : 9;
  for (const [S] of SIDES) {
    // under a tunic's skirt the row below the crotch is not seen; to the calf (into gaiters) the shin needs one row less
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((i) => i <= stop && !(i === 1 && F.covered.torso) && !(i === 6 && to === 'calf'));
    const sel = pickRows(F, all, [0, 4, stop], [0, stop]);
    const disp = lod === 0 ? (a, y) => bumpF(y, d.kneeY - 0.04 * H, d.kneeY + 0.03 * H) * (Math.cos(a) < 0 ? -0.004 * H * Math.cos(a) ** 2 : 0.002 * H) : null;
    const offL = (y) => off + (y < d.kneeY - 0.05 * H ? 0.002 * H : 0) + (to === 'ankle' && y < d.ankY + 0.05 * H ? 0.004 * H : 0);
    K.skin(sheet(THREE, limbRings(F, S, 'leg', offL, sel, disp)), mat, F.weights.leg(S), { label: 'body.trousers' });
  }
  F.covered.legs = true;
}
// boots: the foot's last pushed out by the leather, a sole cut flat, a stacked heel, the shaft up to o.shaft above
// the ankle
export function boots(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || K.M.custom({ name: 'boot', color: 0x141416, rough: 0.38, layer: 'rough', bump: 0.6 });
  const off = 0.008 * H, shaft = (o.shaft === undefined ? 0.07 : o.shaft) * H;
  for (const [S] of SIDES) {
    if (lod === 2) { K.mesh(K.box(0.07 * H, 0.06 * H, 0.15 * H, 0), mat, { bone: 'foot_' + S, pos: [0, 0.03 * H - F.J['foot_' + S][1], 0.022 * H], label: 'body.boots' }); continue; }
    K.skin(sheet(THREE, footRings(F, S, off, pickRows(F, [0, 1, 2, 3, 4, 5], [0, 2, 5])), { caps: 'both' }), mat, footW(F, S), { label: 'body.boots' });
    // the shaft round the ankle
    const x = F.J['foot_' + S][0], A = angles(lod === 0 ? 10 : 6);
    const rows = [[d.ankY - 0.02 * H, 0.04], [d.ankY + shaft, 0.038]];
    if (lod === 0 || !o.under) K.skin(sheet(THREE, rows.map(([y, r]) => section([x, y, -0.004 * H], r * H * F.gl, r * H * F.gl, r * H * F.gl, 2, A)), { caps: false }), mat, F.weights.leg(S), { label: 'body.boots' });
    if (o.heel !== false && lod === 0) K.mesh(K.box(0.05 * H, 0.02 * H, 0.04 * H, 0), o.heelMat || K.M.custom({ name: 'sole', color: 0x2a221c, rough: 0.8 }), { bone: 'foot_' + S, pos: [0, 0.01 * H - F.J['foot_' + S][1], -0.03 * H], label: 'body.boots' });
  }
  F.covered.feet = true;
}
// canvas gaiters (spats to mid-shin) over the boots: flared at the foot, buttoned up the outside, a strap under the instep
export function gaiters(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || K.M.cloth(0xb9a77c, { rough: 0.95, bump: 1.2 }), h = (o.h === undefined ? 0.15 : o.h) * H;
  if (lod === 2) return;
  for (const [S, s] of SIDES) {
    const x = F.J['foot_' + S][0], A = angles(lod === 0 ? 10 : 6);
    const rows = (lod === 0 ? [[d.ankY - 0.012 * H, 0.05, 0.02], [d.ankY + 0.03 * H, 0.044, 0], [d.ankY + h * 0.6, 0.047, 0], [d.ankY + h, 0.05, 0]] : [[d.ankY - 0.012 * H, 0.05, 0.02], [d.ankY + h, 0.05, 0]]);
    K.skin(sheet(THREE, rows.map(([y, r, fz]) => section([x, y, -0.004 * H + fz * H * 0.3], r * H * F.gl, (r + fz) * H * F.gl, r * H * F.gl, 2, A))), mat, F.weights.leg(S), { label: 'body.gaiters' });
    if (lod === 0 && o.buttons) for (let i = 0; i < 4; i++) K.mesh(K.box(0.007 * H, 0.007 * H, 0.007 * H, 0), o.buttons, { bone: 'shin_' + S, pos: [s * 0.05 * H * F.gl, d.ankY + 0.02 * H + i * h / 4.5 - F.J['shin_' + S][1], 0.008 * H], label: 'body.gaiters' });
    if (lod === 0 && o.strap) K.mesh(K.box(0.075 * H, 0.008 * H, 0.012 * H, 0), o.strap, { bone: 'foot_' + S, pos: [0, -0.016 * H, 0.004 * H], label: 'body.gaiters' });
  }
}
// a robe to the ground: the trunk's shell continued as a long flared skirt on the skirt bones (and their second
// links), longer at the back by o.trail so it trails; hides the legs. Bell sleeves (o.sleeves 'bell') widen to the
// wrist.
export function robe(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || K.M.cloth({ team: 1 }), off = 0.012 * H, hem = (o.hem === undefined ? 0.03 : o.hem) * H, trail = (o.trail || 0.0) * H;
  const R = F.TORSO, A = angles(lod === 0 ? 18 : lod === 1 ? 10 : 6), rows = [];
  const ys = lod === 0 ? [0, 0.2, 0.45, 0.7, 0.88, 1] : lod === 1 ? [0, 0.4, 0.8, 1] : [0, 0.6, 1];
  for (const t of ys) { const y = lerp(hem, d.hipY + 0.02 * H, t), r = lerpRing(R, Math.max(y, R[0].y)), f = (1 - t) * (o.flare === undefined ? 0.09 : o.flare) * H; rows.push({ y, rx: r.rx + off + f, rf: r.rf + off + f * 0.8, rb: r.rb + off + f * 1.1, n: 2.2, zc: r.zc - f * 0.15, t }); }
  for (const r of R.filter((r, i) => r.y > d.hipY + 0.03 * H && (lod === 0 || i % 2 === 0 || i === R.length - 1))) rows.push({ y: r.y, rx: r.rx + off, rf: r.rf + off, rb: r.rb + off, n: r.n, zc: r.zc, t: 2 });
  const rings = rows.map((r) => section([0, r.y, r.zc], r.rx, r.rf, r.rb, r.n, A, r.t === 0 && trail ? (a) => 0 : (lod === 0 && r.t < 1 ? (a) => 0.006 * H * Math.sin(a * 7) * (1 - r.t) : null)).map((p) => (r.t === 0 && trail ? [p[0], p[1] - trail * smooth(-(p[2] - r.zc) / r.rb), p[2] - trail * 0.6 * smooth(-(p[2] - r.zc) / r.rb)] : p)));
  K.skin(sheet(THREE, rings), mat, (i, x, y, z) => skirtW(F, x, y, z, torsoW(F, x, y, z)), { label: 'body.robe' });
  F.covered.torso = true; F.covered.legs = true;
  if (o.sleeves !== false) {
    for (const [S] of SIDES) {
      const sel = pickRows(F, [0, 1, 2, 3, 4, 5, 6, 7, 8], [0, 2, 5, 8], [0, 5, 8]);
      const offA = (y) => off * 0.7 + (o.sleeves === 'bell' ? smooth((d.elbowY - y) / (d.elbowY - d.wristY)) * 0.035 * H : 0);
      K.skin(sheet(THREE, limbRings(F, S, 'arm', offA, sel), { caps: 'top' }), mat, F.weights.arm(S), { label: 'body.robe' });
    }
    F.covered.arms = true;
  }
}
// a cloak from the shoulders: the back half of a shell over the trunk and down to o.len below the shoulders, open at
// the front, on the rig's cloak chains where the kind has them (cloak_L1/L2, cloak_R1/R2), otherwise the chest and the
// skirt bones; a hood folded at the nape (o.hood)
export function cloak(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = K.M.custom({ ...(o.mat || K.M.cloth({ team: 1 })), side: 'double' }), len = (o.len === undefined ? 0.45 : o.len) * H, off = 0.03 * H;
  const BA = (lod === 0 ? [-100, -80, -60, -40, -20, 0, 20, 40, 60, 80, 100] : lod === 1 ? [-100, -55, -20, 20, 55, 100] : [-100, 0, 100]).map((x) => (x + 180) * PI / 180);
  const ys = (lod === 0 ? [0, 0.08, 0.3, 0.55, 0.8, 1] : lod === 1 ? [0, 0.2, 0.6, 1] : [0, 1]).map((t) => d.shY + 0.012 * H - t * (len + 0.012 * H));
  const rings = ys.map((y, i) => { const r = lerpRing(F.TORSO, Math.max(F.TORSO[0].y, Math.min(y, d.shY - 0.01 * H))), sp = 1 + (i / (ys.length - 1)) * 0.25; return section([0, y, r.zc - (i ? 0.012 * H * i : 0)], (r.rx + off) * sp, r.rf + off, (r.rb + off) * (i === 0 ? 0.85 : 1), 2.2, BA, lod === 0 && i > 1 ? (a) => 0.008 * H * Math.sin(a * 9 + i) : null); });
  const has = F.has('cloak_L1');
  const w = (i, x, y, z) => {
    if (has) { const S = x >= 0 ? 'L' : 'R', k = smooth((d.shY - y) / len), c2 = smooth((d.shY - 0.2 * H - y) / (0.2 * H)), side = smooth(Math.abs(x) / (0.08 * H)); return top4(addW({ chest: 1 }, { ['cloak_' + S + '1']: 1 - c2, ['cloak_' + S + '2']: c2 }, k * (0.5 + 0.5 * side))); }
    return skirtW(F, x, y, z, { chest: 1 });
  };
  K.skin(sheet(THREE, rings, { open: true }), mat, w, { label: 'body.cloak' });
}
// a skirt from the waist: flared to o.len below the hip, on the skirt bones
export function skirt(F, o = {}) {
  const { K, d, H, lod } = F, THREE = K.THREE, mat = o.mat || K.M.cloth({ team: 1 }), off = 0.014 * H, len = (o.len === undefined ? 0.22 : o.len) * H, fl = (o.flare === undefined ? 0.06 : o.flare) * H;
  const A = angles(lod === 0 ? 16 : lod === 1 ? 9 : 6), ts = lod === 0 ? [0, 0.3, 0.65, 1] : [0, 1];
  const rows = ts.map((t) => { const y = lerp(d.hipY + 0.04 * H, d.hipY - len, t), r = lerpRing(F.TORSO, Math.max(y, F.TORSO[0].y)); return section([0, y, r.zc], r.rx + off + fl * t, r.rf + off + fl * t * 0.8, r.rb + off + fl * t, 2.2, A, lod === 0 && t > 0.5 ? (a) => 0.005 * H * Math.sin(a * 8) : null); });
  K.skin(sheet(THREE, rows), mat, (i, x, y, z) => skirtW(F, x, y, z, torsoW(F, x, y, z)), { label: 'body.skirt' });
}

// ---------------------------------------------------------------- supplied meshes (the format: top of the file)
const DEFORM = ['pelvis', 'spine', 'chest', 'neck', 'head', ...['L', 'R'].flatMap((S) => ['clav_', 'uarm_', 'farm_', 'hand_', 'thigh_', 'shin_', 'foot_', 'toe_'].map((b) => b + S))];
function regionOfBone(n) {
  if (n === 'neck' || n === 'head') return n;
  const S = n.slice(-1);
  if (/^(uarm|farm)_/.test(n)) return 'arm_' + S;
  if (/^hand_/.test(n) || /^prop_/.test(n)) return 'hand_' + (S === 'L' || S === 'R' ? S : 'R');
  if (/^(thigh|shin)_/.test(n)) return 'leg_' + S;
  if (/^(foot|toe)_/.test(n)) return 'foot_' + S;
  return 'torso';
}
const lodMesh = (set, lod) => set && (set['lod' + lod] || (lod > 1 && set.lod1) || set.lod0);
function segDist(p, a, b) {
  const ab = V.sub(b, a), t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1));
  return V.len(V.sub(p, V.add(a, V.mul(ab, t))));
}
// a point's region, auto-skinning: the bone whose surface (a capsule round its segment, as thick as the procedural
// body there; the trunk an elliptic section) the point lies nearest
function regionAt(F, p) {
  const { H, J, T } = F;
  let best = 'torso', bs = Infinity;
  const R0 = F.TORSO[0], R1 = F.TORSO[F.TORSO.length - 1];
  if (p[1] >= R0.y - 0.03 * H && p[1] <= R1.y + 0.01 * H) {
    const r = lerpRing(F.TORSO, clamp(p[1], R0.y, R1.y)), dz = p[2] - r.zc, q = Math.hypot(p[0] / r.rx, dz / (dz > 0 ? r.rf : r.rb));
    bs = Math.abs(q - 1) * Math.min(r.rx, r.rf);
  }
  const RAD = { neck: 0.05, head: 0.075, uarm: 0.044, farm: 0.037, hand: 0.025, thigh: 0.075, shin: 0.055, foot: 0.03, toe: 0.02 };
  for (const n of DEFORM) {
    const k = n.split('_')[0]; if (!(k in RAD)) continue;
    const s = Math.abs(segDist(p, J[n], T[n]) - RAD[k] * H * (k === 'head' ? 0 : 1)) + (k === 'head' ? Math.max(0, segDist(p, J[n], T[n]) - 0.1 * H) : 0);
    if (s < bs) { bs = s; best = regionOfBone(n); }
  }
  return best;
}
// per vertex: its region, and its weights (given, or the region's rule)
function prepMesh(F, m) {
  const key = F.kind + (F.fem ? ':f' : '') + (F.fey ? ':fey' : '');
  if (m._prep && m._prep[key]) return m._prep[key];
  const n = m.position.length / 3, reg = new Array(n), P = (i) => [m.position[3 * i], m.position[3 * i + 1], m.position[3 * i + 2]];
  if (m.joints && m.weights && m.bones) {
    for (let i = 0; i < n; i++) { let bj = 0; for (let k = 1; k < 4; k++) if (m.weights[4 * i + k] > m.weights[4 * i + bj]) bj = k; reg[i] = regionOfBone(m.bones[m.joints[4 * i + bj]]); }
  } else for (let i = 0; i < n; i++) reg[i] = regionAt(F, P(i));
  const weights = m.joints && m.weights && m.bones ? { names: m.bones, index: Uint8Array.from(m.joints), weight: Float32Array.from(m.weights) } : (i, x, y, z) => {
    const r = reg[i], S = r.slice(-1);
    if (r === 'torso') return torsoW(F, x, y, z);
    if (r === 'neck') return F.weights.neck(i, x, y, z);
    if (r === 'head') return { head: 1 };
    if (r.startsWith('arm') || r.startsWith('hand')) return armW(F, S, x, y, z);
    if (r.startsWith('leg') || y > F.d.ankY + 0.015 * F.H) return legW(F, S, x, y, z);
    return footW(F, S)(i, x, y, z);
  };
  m._prep = m._prep || {};
  return (m._prep[key] = { n, reg, weights, P });
}
// a geometry of the mesh's triangles that keep(a, b, c) accepts (null if none), moved by off
function meshGeo(F, m, keep, off = [0, 0, 0]) {
  const THREE = F.K.THREE, idx = [], I = m.index || Array.from({ length: m.position.length / 3 }, (_, i) => i);
  for (let t = 0; t < I.length; t += 3) if (keep(I[t], I[t + 1], I[t + 2])) idx.push(I[t], I[t + 1], I[t + 2]);
  if (!idx.length) return null;
  // only the vertices in use, in their first-use order; old: the source vertex of each (for the weights)
  const map = new Map(), old = [];
  for (let k = 0; k < idx.length; k++) { let j = map.get(idx[k]); if (j === undefined) { j = old.length; map.set(idx[k], j); old.push(idx[k]); } idx[k] = j; }
  const n = old.length, pos = new Float32Array(n * 3), nor = m.normal ? new Float32Array(n * 3) : null, uv = new Float32Array(n * 2);
  old.forEach((s, j) => {
    for (let c = 0; c < 3; c++) { pos[3 * j + c] = m.position[3 * s + c] + off[c]; if (nor) nor[3 * j + c] = m.normal[3 * s + c]; }
    if (m.uv) { uv[2 * j] = m.uv[2 * s]; uv[2 * j + 1] = m.uv[2 * s + 1]; }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (nor) { g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.userData.keepNormals = true; } else g.computeVertexNormals();
  g.userData.src = old;
  return g;
}
// a mesh's weights for a geometry of meshGeo (its vertices renumbered)
function subWeights(pm, g) {
  const old = g.userData.src, W = pm.weights;
  if (typeof W === 'function') return (i, x, y, z) => W(old[i], x, y, z);
  const index = new Uint8Array(old.length * 4), weight = new Float32Array(old.length * 4);
  old.forEach((s, j) => { for (let k = 0; k < 4; k++) { index[4 * j + k] = W.index[4 * s + k]; weight[4 * j + k] = W.weight[4 * s + k]; } });
  return { names: W.names, index, weight };
}
const coveredBy = (F, r) => (r === 'torso' ? F.covered.torso : r.startsWith('arm') ? F.covered.arms : r.startsWith('leg') ? F.covered.legs : r.startsWith('foot') ? F.covered.feet : false);
// the supplied body's triangles of these regions (a triangle belongs to the region most of its corners are in),
// without those with a corner under a garment (o.force keeps them: the shells reach to the joints, so the band
// across a cuff or a trouser's foot is hidden too), but the neck's are kept to its foot (a collar's edge is close) or, on the head, wholly above a cap's band (o.capped)
function suppliedPart(F, regions, o = {}) {
  const set = F.sup.body, m = lodMesh(set, F.lod); if (!m) return;
  const pm = prepMesh(F, m), R = pm.reg, want = new Set(regions), hf = headFrame(F), capY = o.capped ? F.J.head[1] + hf.y0 + (o.capped + 0.02) * hf.hh : Infinity;
  const g = meshGeo(F, m, (a, b, c) => {
    const r = R[a] === R[b] || R[a] === R[c] ? R[a] : R[b] === R[c] ? R[b] : R[a];
    if (!want.has(r)) return false;
    if (!o.force && (coveredBy(F, R[a]) || coveredBy(F, R[b]) || coveredBy(F, R[c])) && !(R[a] === 'neck' || R[b] === 'neck' || R[c] === 'neck')) return false;
    if (r === 'head' && [a, b, c].every((i) => m.position[3 * i + 1] > capY)) return false;
    if (o.below !== undefined && r === 'head' && [a, b, c].some((i) => m.position[3 * i + 1] > o.below)) return false;
    return true;
  });
  if (g) F.K.skin(g, o.mat || set.mat || F.mat.skin, subWeights(pm, g), { label: 'body.supplied' });
}
// the supplied head: rigid on the head bone unless it brings weights; under a cap the rows above its band dropped
function suppliedHead(F, capped) {
  const set = F.sup.head, m = lodMesh(set, F.lod); if (!m) return;
  const hf = headFrame(F), J = F.J.head, capY = capped ? J[1] + hf.y0 + (capped + 0.02) * hf.hh : Infinity, Y = (i) => m.position[3 * i + 1];
  const keep = (a, b, c) => !(Y(a) > capY && Y(b) > capY && Y(c) > capY), mat = set.mat || F.mat.skin;
  if (m.joints && m.weights && m.bones) { const g = meshGeo(F, m, keep); if (g) F.K.skin(g, mat, subWeights(prepMesh(F, m), g), { label: 'body.head' }); return; }
  const g = meshGeo(F, m, keep, V.mul(J, -1));
  if (g) F.K.mesh(g, mat, { bone: 'head', label: 'body.head' });
}
// rays against a triangle soup { p: Float32Array (x, y, z), t: [a, b, c, ...] }: the nearest (or farthest) t > 0
function rayHit(S, o, d, far = false) {
  let best = null;
  const p = S.p, T = S.t;
  for (let k = 0; k < T.length; k += 3) {
    const a = 3 * T[k], b = 3 * T[k + 1], c = 3 * T[k + 2];
    const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2], e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
    const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-12) continue;
    const f = 1 / det, sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (d[0] * qx + d[1] * qy + d[2] * qz);
    if (v < 0 || u + v > 1) continue;
    const t = f * (e2x * qx + e2y * qy + e2z * qz);
    if (t > 1e-6 && (best === null || (far ? t > best : t < best))) best = t;
  }
  return best;
}
function soup(m, keepTri, map) {
  const n = m.position.length / 3, p = new Float32Array(n * 3), t = [], I = m.index;
  for (let i = 0; i < n; i++) { const q = map([m.position[3 * i], m.position[3 * i + 1], m.position[3 * i + 2]]); p[3 * i] = q[0]; p[3 * i + 1] = q[1]; p[3 * i + 2] = q[2]; }
  for (let k = 0; k < I.length; k += 3) if (keepTri(I[k], I[k + 1], I[k + 2])) t.push(I[k], I[k + 1], I[k + 2]);
  return { p, t };
}
// a point on the supplied head for hair, moustache and beard: the ray from the skull's centre toward where the
// procedural surface has it (hh units, head frame); lifted along the procedural section's outward direction
function headRay(F, u, a, lift) {
  const [x, z] = headXZa(F, u, a, F.o, 0, false), o = [0, 0.45, -0.05], d = V.norm([x, u - 0.45, z + 0.05]);
  const t = rayHit(F.sup.headTris, o, d); if (t === null) return null;
  const s = Math.sin(a), c = Math.cos(a), l = Math.hypot(s, c) || 1;
  return [o[0] + d[0] * t + s / l * lift, o[2] + d[2] * t + c / l * lift];
}
function prepSupplied(F, sup) {
  const out = { head: sup && sup.head && sup.head.lod0 ? sup.head : null, body: sup && sup.body && sup.body.lod0 ? sup.body : null };
  if (!out.head && !out.body) return out;
  const hf = headFrame(F), J = F.J.head, toHead = (q) => [(q[0] - J[0]) / hf.hh, (q[1] - J[1] - hf.y0) / hf.hh, (q[2] - J[2]) / hf.hh];
  let B = null;
  if (out.body) {
    const m = out.body.lod0, pm = prepMesh(F, m);
    B = (regs) => soup(m, (a, b, c) => regs.has(pm.reg[a]) || regs.has(pm.reg[b]) || regs.has(pm.reg[c]), (q) => q);
    // a body with a head of its own (more than a neck's top reaching into the skull: something above the brow)
    const hs = soup(m, (a, b, c) => pm.reg[a] === 'head' && pm.reg[b] === 'head' && pm.reg[c] === 'head', toHead);
    if (!out.head && hs.t.some((i) => hs.p[3 * i + 1] > 0.6)) { out.bodyHead = true; out.headTris = hs; }
    fitToBody(F, B);
  }
  if (out.head) out.headTris = soup(out.head.lod0, () => true, toHead);
  return out;
}
// the garments' sections measured on the supplied body's LOD 0: the trunk's rows (F.TORSO) and the limbs' rows, by
// rays from the rig's axes (the farthest hit on the region's own triangles, so a leg's ray outward reads the hip)
function fitToBody(F, soupOf) {
  const { H, d, J } = F;
  const T0 = soupOf(new Set(['torso'])), Tn = soupOf(new Set(['torso', 'neck'])), Tl = soupOf(new Set(['torso', 'leg_L', 'leg_R']));
  F.TORSO = F.TORSO.map((r, i) => {
    const S = i >= 10 ? Tn : i <= 2 ? Tl : T0, o = [0, r.y, r.zc];
    const f = rayHit(S, o, [0, 0, 1], true), b = rayHit(S, o, [0, 0, -1], true), xl = rayHit(S, o, [1, 0, 0], true), xr = rayHit(S, o, [-1, 0, 0], true);
    return { ...r, rf: f || r.rf, rb: b || r.rb, rx: xl && xr ? (xl + xr) / 2 : xl || xr || r.rx };
  });
  F.fitLimb = {};
  for (const [S, s] of SIDES) for (const which of ['arm', 'leg']) {
    const tab = which === 'arm' ? ARM : LEG, base = which === 'arm' ? J['uarm_' + S] : J['thigh_' + S], fit = {};
    const own = soupOf(new Set([which + '_' + S])), withEnd = soupOf(new Set([which + '_' + S, (which === 'arm' ? 'hand_' : 'foot_') + S]));
    tab.forEach(([lm, dy, rx, rf, rb, dx], ti) => {
      const y = d[lm] + dy * H, c = [base[0] - s * dx * H, y, base[2]], Sx = lm === 'wristY' || lm === 'ankY' ? withEnd : own;
      const out = rayHit(Sx, c, [s, 0, 0], true), inn = rayHit(Sx, c, [-s, 0, 0], true), fw = rayHit(Sx, c, [0, 0, 1], true), bw = rayHit(Sx, c, [0, 0, -1], true);
      if (!out && !inn && !fw && !bw) return;
      const a = rx * H * F.gl;
      fit[ti] = { rx: out && inn ? (out + inn) / 2 : a, cx: out && inn ? s * (out - inn) / 2 : 0, rf: fw || rf * H * F.gl, rb: bw || rb * H * F.gl };
    });
    F.fitLimb[which + '_' + S] = fit;
  }
}
// a stand-in builder that records parts (for exportMeshes): bones as rest offsets, parts with their transforms
function capture(K, lod) {
  const C = Object.create(K), W = { root: [0, 0, 0] };
  let cur = 'root';
  const xf = (o) => { const m = K.xform(o); if (o.m) m.premultiply(o.m); return m; };
  return Object.assign(C, {
    lod, parts: [],
    seg: (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod])),
    bone(n, o = {}) { W[n] = V.add(W[o.parent || 'root'], o.pos || [0, 0, 0]); return n; },
    at(n) { cur = n; return C; },
    mesh(geo, mat, o = {}) { C.parts.push({ type: 'mesh', geo, bone: o.bone || cur, space: o.space, xf: xf(o) }); },
    skin(geo, mat, w, o = {}) { C.parts.push({ type: 'skin', geo, weights: w, xf: xf(o) }); },
    restWorld: (n) => new K.THREE.Matrix4().makeTranslation(...W[n]),
  });
}
// The procedural head and body written in the supplied format, at three LODs: { head: SET, body: SET }. o: the
// options of figure() (kind, build, fey, headOpts, neckOpts, handOpts, curl...). Each LOD is built in a builder of its
// own (K.builder), so the model calling this is untouched. The head is the skull sheet alone (rigid: no weights); the
// body is torso, arms, hands, legs, feet and neck with their weights.
export function exportMeshes(K, o = {}) {
  const THREE = K.THREE, out = { head: {}, body: {} }, opts = Object.assign({}, o, { supplied: undefined });
  for (let lod = 0; lod < 3; lod++) {
    const B = capture(K, lod), F = ctx(B, o.kind || 'soldier', opts); bones(F);
    const hg = skullGeo(F, Object.assign({}, F.o, o.headOpts || {}), lod).translate(...F.J.head);
    out.head['lod' + lod] = { position: Array.from(hg.attributes.position.array), normal: Array.from(hg.attributes.normal.array), uv: Array.from(hg.attributes.uv.array), index: Array.from(hg.index.array) };
    const n0 = B.parts.length;
    torso(F, { force: true }); arms(F, { force: true }); legs(F, { force: true }); feet(F, { force: true }); neck(F, o.neckOpts || {}); hands(F, o.handOpts || {});
    const pos = [], nor = [], uv = [], index = [], joints = [], weights = [], names = [], ni = (n) => { let k = names.indexOf(n); if (k < 0) { k = names.length; names.push(n); } return k; };
    for (const p of B.parts.slice(n0)) {
      const g0 = p.geo, M = p.type === 'skin' || p.space === 'model' ? p.xf.clone() : B.restWorld(p.bone).multiply(p.xf);
      const g = g0.clone().applyMatrix4(M); if (!g.attributes.normal) g.computeVertexNormals();
      const base = pos.length / 3, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        pos.push(x, y, z); nor.push(Nn.getX(i), Nn.getY(i), Nn.getZ(i)); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
        const w = p.type === 'skin' ? top4(p.weights(i, g0.attributes.position.getX(i), g0.attributes.position.getY(i), g0.attributes.position.getZ(i))) : { [p.bone]: 1 };
        const e = Object.entries(w); for (let k = 0; k < 4; k++) { joints.push(e[k] ? ni(e[k][0]) : 0); weights.push(e[k] ? e[k][1] : 0); }
      }
      const I = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      for (const i of I) index.push(base + i);
    }
    out.body['lod' + lod] = { position: pos, normal: nor, uv, index, bones: names, joints, weights };
  }
  return out;
}

// ---------------------------------------------------------------- the whole figure
// figure(K, o): the bones (unless o.bones === false), the dress (o.tunic, o.trousers, o.boots, o.gaiters, o.robe,
// o.cloak, o.skirt: each true or that garment's options), then whatever of the body they leave bare, the head and
// hair. Returns F (see the top of the file).
export function figure(K, o = {}) {
  const F = ctx(K, o.kind || 'soldier', o);
  if (o.bones !== false) bones(F);
  const opt = (v) => (v === true ? {} : v);
  if (o.robe) robe(F, opt(o.robe));
  if (o.tunic) F.tunic = tunic(F, opt(o.tunic));
  if (o.trousers) trousers(F, { seat: !o.tunic, ...opt(o.trousers) });
  if (o.skirt) skirt(F, opt(o.skirt));
  if (o.boots) boots(F, opt(o.boots));
  if (o.gaiters) gaiters(F, opt(o.gaiters));
  if (o.cloak) cloak(F, opt(o.cloak));
  torso(F); arms(F); legs(F); feet(F);
  neck(F, o.neckOpts || {}); hands(F, o.handOpts || {}); head(F, o.headOpts || {}); hair(F, o.hairOpts || {});
  return F;
}
