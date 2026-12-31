// The Mossback Behemoth's shape and its painted skin (view3d/DESIGN.md section 9, outline D: the crag back with ox
// horns and a club tail, the saddle between two humps). A library module of models/behemoth.js, like wolf_art.js for
// the wolf: the painters live here so the page's cache of painted layers is renewed whenever any of this changes.
//
// Two kinds of surface. The hide is chains of rings in rest model space (tiles, y up, facing +z), as for the wolf:
// S(s, a) runs s 0..1 along a chain and a round it from the underside (a = -PI/2) through the left side (+x) and the
// top; the same function gives the loft's vertices and the painters' map from a texel back to its place on the body.
// The shell is a dome on the body bone: an outline (rim radius by angle, with plates, notches over the legs and a
// split), a field of humps (the two crags and the saddle between them) and the plates' seams sunk into it, mapped
// onto its page from above.
import * as QUAD from '../anim/quadruped.js';

const P = QUAD.PRESETS.behemoth, SK = QUAD.skeleton(P), BONE = {};
for (const b of SK.bones) BONE[b.name] = b;
const PI = Math.PI, TAU = 2 * PI, D2R = PI / 180;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const J = (n) => BONE[n].head, TL = (n) => BONE[n].tail;
export { BONE, SK };

// ------------------------------------------------------------------ the hide's chains
// A ring's profile (o): wt the half width at the top; n / nb the squareness of the top / bottom half; cheek a bulge
// at the side below the middle (the jowl); brow a ledge at the side above the middle (the brow ridge over the eye);
// crest a rise along the top (the occipital crest, the nasal boss).
const R = (c, rx, yt, yb = yt, o = {}) => Object.assign({ c, rx, yt, yb, wt: rx, n: 2, nb: 2, cheek: 0, brow: 0, crest: 0 }, o);
// along a bone: t of the way from its head to its tail, raised dy along the bone's own up, x to the side
export function onBone(name, t, dy, x = 0) {
  const h = J(name), e = TL(name), ax = norm(sub(e, h)), up0 = norm(cross(ax, [1, 0, 0])), up = up0[1] < 0 ? mul(up0, -1) : up0;
  return add(add(add(h, mul(sub(e, h), t)), mul(up, dy)), [x, 0, 0]);
}
// The head, a rhinoceros's skull under an old tortoise's skin: high at the back (the occipital crest, the ox horns'
// bases at its corners), a temple, the eye under a heavy brow ridge low on the side, a dished forehead, the nasal
// boss with its short horn, a long muzzle and a broad horny upper lip. [t along the head bone (0.56 long), dy above
// its line, half width, half width at the top, half height above, below, squareness of the top, jowl, brow, crest]
// (the muzzle is drawn a tenth longer than the head bone gives it, past the dished forehead: mz maps a ring's t to
// where its ring stands; the painters keep the rings' own t)
export const mz = (t) => (t <= 0.44 ? t : 0.44 + (t - 0.44) * 1.12);
export const HEAD_T = [
  [-0.05, 0.03, 0.205, 0.15, 0.17, 0.22, 2.6, 0.0, 0, 0],
  [0.06, 0.05, 0.215, 0.165, 0.18, 0.225, 3.0, 0.02, 0, 0.03],     // the crest, the horns' bases
  [0.19, 0.035, 0.2, 0.14, 0.15, 0.225, 2.8, 0.035, 0.015, 0.0],   // the temple
  [0.31, 0.015, 0.185, 0.115, 0.13, 0.215, 2.6, 0.035, 0.08, 0],    // the eye under its brow
  [0.44, -0.005, 0.16, 0.1, 0.105, 0.195, 2.6, 0.02, 0.01, 0],      // the dished forehead
  [0.58, 0.0, 0.145, 0.11, 0.115, 0.17, 3.2, 0.01, 0, 0.025],      // the nasal boss
  // the muzzle long and square (flat on top, square-cornered, deep at the lip), not a round hippo's
  [0.72, -0.01, 0.14, 0.125, 0.1, 0.155, 3.6, 0, 0, 0],
  [0.85, -0.02, 0.138, 0.125, 0.088, 0.138, 3.6, 0, 0, 0],           // the upper lip, broad
  [0.95, -0.04, 0.11, 0.085, 0.06, 0.105, 2.4, 0, 0, 0],
  // the upper lip's horny edge hooks down over the lower, a tortoise's beak
  [1.0, -0.06, 0.075, 0.05, 0.04, 0.08, 2.2, 0, 0, 0],
  [1.02, -0.085, 0.008, 0.006, 0.006, 0.01, 2, 0, 0, 0],
];
// the trunk, neck and head as one chain from the rump to the lip (the trunk's top is under the shell); HEAD_AT: the
// ring where the head's page begins
const BODY = [
  R([0, 0.93, -1.0], 0.1, 0.09, 0.1), R([0, 0.92, -0.93], 0.3, 0.24, 0.3), R([0, 0.9, -0.76], 0.44, 0.32, 0.42),
  R([0, 0.88, -0.48], 0.49, 0.3, 0.44), R([0, 0.88, -0.12], 0.51, 0.3, 0.46), R([0, 0.88, 0.22], 0.5, 0.3, 0.45),
  R([0, 0.88, 0.45], 0.45, 0.3, 0.42),
  // the neck: thick and folded, deep below (a dewlap), carried up out of the shell's front
  R(onBone('neck0', 0.45, 0), 0.31, 0.29, 0.34), R(onBone('neck1', 0.45, 0), 0.265, 0.26, 0.29), R(onBone('neck2', 0.5, 0), 0.235, 0.235, 0.255),
];
export const HEAD_AT = BODY.length;
const MAIN = [...BODY, ...HEAD_T.map(([t, dy, rx, wt, yt, yb, n, cheek, brow, crest]) => R(onBone('head', mz(t), dy), rx, yt, yb, { wt, n, nb: t > 0.5 ? 3 : 2.3, cheek, brow, crest }))];
// the lower jaw: the beak-edged lower lip under the muzzle, in the head's frame at rest (skinned to the jaw bone)
// (narrower than the head and ending under the beak's hook, so from the front it is tucked in, not a shelf)
// (its line level with the ground, the corner dropping back into the cheek, and a heavy lower lip that hangs)
const JAW = [[0.4, -0.19, 0.11, 0.035, 0.05], [0.56, -0.183, 0.114, 0.04, 0.06], [0.72, -0.168, 0.108, 0.04, 0.066], [0.86, -0.15, 0.094, 0.035, 0.062], [0.93, -0.136, 0.066, 0.028, 0.042], [0.96, -0.13, 0.01, 0.006, 0.006]]
  .map(([t, dy, rx, yt, yb]) => R(onBone('head', mz(t), dy), rx, yt, yb, { nb: 2.8 }));
// The legs: columns as thick at the ankle as at the elbow, a broad round foot spreading under the weight, its nails
// at the front (painted). For a chain running down, a ring's top (yt) is its front.
function pillar(s, top, knee, ankle, r, back) {
  const g = s === 'L' ? 1 : -1, X = (p, dx = 0) => [p[0] * g + dx * g, p[1], p[2]];
  const fx = ankle[0], fz = ankle[2] + 0.03;
  return [
    // ([beasts8] the first ring a little lower and further in than it was (-0.04, 0.12, at 1.05 to 1.1 r): the hind
    // legs' rims stood out of the narrowing rump, open, as the thigh swung)
    R(X(add(top, [-0.08, 0.08, 0])), r * 0.98, r * 1.02, r * 1.02), R(X(add(top, [0, -0.02, 0])), r * 1.22, r * 1.2, r * 1.25),
    // the elbow (fore) a knob of bone jutting behind, the knee (hind) jutting in front, a roll of slack skin sagging
    // under each; the wrist (the forefoot's knee) and the hock a knob, the leg pinched a little above them
    R(X(mix3(top, knee, 0.55)), r * 1.12, r * 1.08, r * 1.12), R(X(add(knee, [0, 0.03, 0])), r * 1.0, r * (back ? 1.3 : 0.98), r * (back ? 0.98 : 1.32)),
    R(X(add(knee, [0, -0.04, 0])), r * 1.04, r * (back ? 1.08 : 1.05), r * (back ? 1.04 : 1.12)), R(X(add(knee, [0, -0.1, 0])), r * 1.08, r * 1.12, r * 1.1),
    R(X(mix3(knee, ankle, 0.5)), r * 0.93, r * 0.92, r * 0.94), R(X(add(ankle, [0, 0.1, 0])), r * 0.9, r * 0.9, r * 0.9), R(X(add(ankle, [0, 0.045, 0])), r * 1.0, r * (back ? 0.95 : 1.06), r * (back ? 1.08 : 0.96)),
    R(X([fx, 0.1, fz]), r * 1.06, r * 1.08, r * 1.04), R(X([fx, 0.05, fz + 0.01]), r * 1.17, r * 1.2, r * 1.12), R(X([fx, 0.012, fz + 0.012]), r * 1.16, r * 1.18, r * 1.1),
    R(X([fx, 0.0, fz + 0.01]), r * 0.5, r * 0.5, r * 0.5),
  ];
}
const FORE = pillar('L', J('humL'), J('radL'), J('metaFL'), 0.19, false);
const HIND = pillar('L', J('femL'), J('tibL'), J('metaHL'), 0.2, true);
// the tail, from its tip to its root (so the seam lies underneath): a bony club, then thick and heavy to the rump
const tE = TL('tail1'), tD = norm(sub(TL('tail1'), J('tail1'))), tAt = (k) => add(tE, mul(tD, k));
const TAIL = [
  R(tAt(0.2), 0.02, 0.02), R(tAt(0.15), 0.12, 0.09, 0.1), R(tAt(0.06), 0.21, 0.15, 0.16), R(tAt(-0.04), 0.2, 0.14, 0.15), R(tAt(-0.1), 0.1, 0.09, 0.1),
  R(mix3(J('tail1'), TL('tail1'), 0.55), 0.105, 0.1, 0.11), R(J('tail1'), 0.14, 0.13, 0.14), R(mix3(J('tail0'), TL('tail0'), 0.45), 0.18, 0.17, 0.18),
  R(add(J('tail0'), [0, -0.06, -0.02]), 0.22, 0.2, 0.22), R([0, 0.96, -0.78], 0.24, 0.22, 0.24),
];
// the horns: tubes along a polyline in the head's frame [t, x, dy], radius at the base. The ox horns sweep out from
// the crest's corners, then up and forward; the nose horn rises from the nasal boss, short and blunt.
const HORN_PTS = { ox: [[0.07, 0.13, 0.16, 0.085], [0.04, 0.3, 0.2, 0.072], [0.06, 0.46, 0.26, 0.058], [0.13, 0.6, 0.4, 0.042], [0.25, 0.66, 0.55, 0.026], [0.36, 0.64, 0.64, 0.004]],
  nose: [[0.6, 0, 0.09, 0.07], [0.64, 0, 0.18, 0.055], [0.67, 0, 0.26, 0.035], [0.66, 0, 0.32, 0.012], [0.645, 0, 0.345, 0.002]] };
const hornChain = (pts) => pts.map(([t, x, dy, r]) => R(onBone('head', mz(t), dy, x), r, r, r));
export const CHAINS = { main: MAIN, jaw: JAW, fore: FORE, hind: HIND, tail: TAIL, horn: hornChain(HORN_PTS.ox), nhorn: hornChain(HORN_PTS.nose) };

// ------------------------------------------------------------------ the surface of a chain
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function ringAt(rings, s) {
  const n = rings.length, x = clamp(s) * (n - 1), i = Math.min(Math.floor(x), n - 2), t = x - i;
  const A = rings[Math.max(i - 1, 0)], B = rings[i], C = rings[i + 1], D = rings[Math.min(i + 2, n - 1)];
  const c = [0, 1, 2].map((k) => cr(A.c[k], B.c[k], C.c[k], D.c[k], t));
  const f = (k) => Math.max(0.001, cr(A[k], B[k], C[k], D[k], t)), g = (k) => cr(A[k], B[k], C[k], D[k], t);
  return { c, rx: f('rx'), yt: f('yt'), yb: f('yb'), wt: f('wt'), n: Math.max(1.5, g('n')), nb: Math.max(1.5, g('nb')), cheek: g('cheek'), brow: g('brow'), crest: g('crest') };
}
export function surf(rings, s, a) {
  const pt = (s2, a2) => {
    const r = ringAt(rings, s2), e = 0.002, r0 = ringAt(rings, s2 - e), r1 = ringAt(rings, s2 + e);
    const t = norm(sub(r1.c, r0.c)), side = [1, 0, 0], up = norm(cross(t, side)), sn = Math.sin(a2), cs = Math.cos(a2);
    const top = sn > 0, ex = top ? r.n : r.nb, w = top ? lerp(r.rx, r.wt, sn) : r.rx;
    const pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / ex), as = Math.atan2(sn, Math.abs(cs));
    let x = pw(cs) * w + Math.sign(cs) * (r.cheek * Math.exp(-(((as + 0.35) / 0.45) ** 2)) + r.brow * Math.exp(-(((as - 0.62) / 0.2) ** 2)));
    let y = pw(sn) * (top ? r.yt : r.yb) + r.crest * Math.exp(-(((as - PI / 2) / 0.35) ** 2)) + r.brow * 0.5 * Math.exp(-(((as - 0.62) / 0.2) ** 2));
    return { p: add(add(r.c, mul(side, x)), mul(up, y)), c: r.c, t, up };
  };
  const q = pt(s, a), e = 0.004, ds = sub(pt(s + e, a).p, pt(s - e, a).p), da = sub(pt(s, a + e).p, pt(s, a - e).p);
  let n = norm(cross(da, ds)); if (dot(n, sub(q.p, q.c)) < 0) n = mul(n, -1);
  if (!isFinite(n[0])) n = norm(sub(q.p, q.c));
  return { p: q.p, n, t: q.t, up: q.up };
}
export const angleOf = (u) => -PI / 2 + TAU * u;
// the head's place along the main chain for a t along the head bone, and back
export const headS = (t) => { let k = 0; while (k < HEAD_T.length - 2 && HEAD_T[k + 1][0] < t) k++; const f = clamp((t - HEAD_T[k][0]) / (HEAD_T[k + 1][0] - HEAD_T[k][0])); return (HEAD_AT + k + f) / (MAIN.length - 1); };
const headT = (s) => { const k = clamp(s * (MAIN.length - 1) - HEAD_AT, 0, HEAD_T.length - 1), i = Math.min(Math.floor(k), HEAD_T.length - 2); return lerp(HEAD_T[i][0], HEAD_T[i + 1][0], k - i); };
// the eye: small, set in under the brow ridge, low on the side of the head where a rhinoceros carries it; it looks
// out and a little forward. p on the surface, n its normal there, d the way it looks
// (half the size it was: a soft toy has big glossy eyes; this one is small, deep and mostly under the brow's fold)
export const EYE = (() => { const q = surf(MAIN, headS(0.33), 0.17), fw = norm(sub(TL('head'), J('head'))); return { p: q.p, n: q.n, d: norm(add(q.n, mul(fw, 0.35))), r: 0.012 }; })();

// The hide's great folds as real relief (the painter darkens the same creases): the neck's two rings, behind the
// shoulder and before the haunch; each a crease with the slack skin rolled over it. FOLDZ: [z, depth, way the skin
// rolls (+1 forward)]. On the legs: the rolls under the elbow / knee and above the wrist / hock.
export const FOLDZ = [[0.62, 0.022, 1], [0.76, 0.02, 1], [0.36, 0.032, -1], [-0.62, 0.03, 1]];
export function relief(part, p, n) {
  const nb = fbm(p, 5);
  if (part === 'main') {
    if (p[2] > 0.95) return 0;
    let d = 0;
    for (const [z0, A, w] of FOLDZ) {
      const zc = z0 + 0.05 * (nb - 0.5), wf = z0 > 0.5 ? smooth((0.85 - n[1]) / 0.4) : smooth((0.55 - n[1]) / 0.5);
      d += wf * A * (-Math.exp(-(((p[2] - zc) / 0.03) ** 2)) + 0.85 * Math.exp(-(((p[2] - zc - w * 0.055) / 0.045) ** 2)));
    }
    return d;
  }
  if (part === 'fore' || part === 'hind') {
    const y = p[1], rolls = part === 'fore' ? [[0.36, 0.014], [0.24, 0.01], [0.155, 0.012]] : [[0.35, 0.014], [0.25, 0.01], [0.16, 0.012]];
    let d = 0; for (const [y0, A] of rolls) d += A * (-Math.exp(-(((y - y0 - 0.02 * (nb - 0.5)) / 0.018) ** 2)) + 0.9 * Math.exp(-(((y - y0 + 0.03) / 0.025) ** 2)));
    return d;
  }
  return 0;
}

// ------------------------------------------------------------------ the shell
// Its outline and humps in rest model space; angles from straight ahead (+z) toward the left (+x).
export const SHELL = {
  cz: -0.1, ax: 0.6, zf: 0.7, zr: 0.8, y: 0.95, yf: 0.04, yr: 0.12, sc: [7, 0.1],
  notch: [{ a: 58, w: 22, d: 0.16 }, { a: -62, w: 22, d: 0.18 }, { a: 125, w: 18, d: 0.12 }, { a: -112, w: 16, d: 0.22 }],
  // dome: the shell's own vault over the barrel (which must stay under it everywhere), the humps raised on it
  dome: 0.36, humps: [{ x: 0.14, z: 0.3, h: 0.46, sx: 0.28, sz: 0.22 }, { x: -0.12, z: -0.42, h: 0.42, sx: 0.3, sz: 0.24 }],
  split: { a: -100, w: 16, d: 0.26, t: 0.3 },
};
const angD = (a, b) => { let d = a - b; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
const bumpA = (a, n) => Math.exp(-Math.pow(angD(a, n.a) / n.w, 2));
const H = SHELL;
export function rimOf(a) { let r = 1 - H.sc[1] * (0.5 + 0.5 * Math.cos(a * D2R * H.sc[0])); for (const n of H.notch) r -= n.d * bumpA(a, n); r -= H.split.d * 0.6 * bumpA(a, H.split); return r; }
const field = (x, z) => { let h = 0; for (const u of H.humps) h += u.h * Math.exp(-Math.pow((x - u.x) / u.sx, 2) - Math.pow((z - u.z) / u.sz, 2)); return h; };
// the plates: a jittered grid of cells over the shell seen from above (x, z); d1, d2 the distances to the nearest two
// cell centres (d2 - d1 small on a seam), id the nearest cell's number
function hash2(i, j) { let h = Math.imul(i * 374761393 + j * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 2246822519) ^ (h >>> 16)) >>> 0) / 4294967296; }
export function plates(x, z, cell = 0.38) {
  const gx = x / cell, gz = z / cell, ix = Math.floor(gx), iz = Math.floor(gz);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = ix + i + 0.15 + 0.7 * hash2(ix + i, iz + j), cz = iz + j + 0.15 + 0.7 * hash2(iz + j + 71, ix + i - 13), d = Math.hypot(gx - cx, gz - cz) * cell;
    if (d < d1) { d2 = d1; d1 = d; id = hash2(ix + i + 5, iz + j + 9); } else if (d < d2) d2 = d;
  }
  return { d1, d2, edge: d2 - d1, id };
}
// a point of the shell at angle a (degrees) and t from the crown (0) to the rim (1): the humps raised over the rim,
// the split's groove, the plates' seams sunk a little (each plate a low dome of its own)
export function shellAt(a, t) {
  const ca = Math.cos(a * D2R), sa = Math.sin(a * D2R), r = rimOf(a) * t, x = sa * H.ax * r, z = H.cz + ca * (ca > 0 ? H.zf : H.zr) * r;
  const ry = H.y + H.yf * Math.max(0, ca) + H.yr * Math.max(0, -ca) + 0.04 * Math.cos(a * D2R * H.sc[0]);
  let y = ry + (H.dome + field(x, z)) * Math.pow(1 - t * t, 0.6);
  if (t > H.split.t) y -= H.split.d * bumpA(a, H.split) * Math.min(1, (t - H.split.t) * 3);
  const pl = plates(x, z);
  y -= 0.03 * (1 - smooth(pl.edge / 0.06)) * smooth((1 - t) / 0.08) + 0.012 * smooth(pl.d1 / 0.12);
  return [x, y, z];
}
export function shellNormal(a, t) {
  const e = 0.6, f = 0.006, tt = Math.min(t, 0.999);
  const pa = sub(shellAt(a + e, tt), shellAt(a - e, tt)), pt = sub(shellAt(a, Math.min(1, tt + f)), shellAt(a, Math.max(0, tt - f)));
  let n = norm(cross(pt, pa)); if (n[1] < 0) n = mul(n, -1);
  return t < 0.02 ? [0, 1, 0] : n;
}
// the shell's height over a place seen from above (x, z), or null off its outline
export function shellY(x, z) { const { a, t } = shellFromUV(...shellUV(x, z)); return t > 1 ? null : shellAt(a, t)[1]; }
// the shell's page coordinates (seen from above, front and back scaled to the same square) and back
export function shellUV(x, z) { const X = x / H.ax, Z = (z - H.cz) / (z > H.cz ? H.zf : H.zr); return [(X + 1.05) / 2.1, (Z + 1.05) / 2.1]; }
function shellFromUV(u, v) {
  const X = u * 2.1 - 1.05, Z = v * 2.1 - 1.05, a = Math.atan2(X, Z) / D2R, t = Math.hypot(X, Z) / rimOf(a);
  return { a, t };
}

// ------------------------------------------------------------------ the atlas: four 512 pages
// hide: the trunk and neck, the legs and the tail; head: the head, jaw and horns; shell: the shell from above;
// plants: the alpha-cut ferns, saplings and mushrooms that grow on it
export const ISLANDS = {
  trunk: { page: 'hide', rect: [0, 0, 1, 0.6], chain: 'main', s: [0, HEAD_AT / (MAIN.length - 1)] },
  fore: { page: 'hide', rect: [0, 0.6, 0.38, 1], chain: 'fore', s: [0, 1] },
  hind: { page: 'hide', rect: [0.38, 0.6, 0.76, 1], chain: 'hind', s: [0, 1] },
  tail: { page: 'hide', rect: [0.76, 0.6, 1, 1], chain: 'tail', s: [0, 1] },
  head: { page: 'head', rect: [0, 0, 0.72, 0.72], chain: 'main', s: [HEAD_AT / (MAIN.length - 1), 1] },
  jaw: { page: 'head', rect: [0, 0.72, 0.5, 1], chain: 'jaw', s: [0, 1] },
  horn: { page: 'head', rect: [0.72, 0, 1, 0.72], chain: 'horn', s: [0, 1] },
  nhorn: { page: 'head', rect: [0.5, 0.72, 0.75, 1], chain: 'nhorn', s: [0, 1] },
  shell: { page: 'shell', rect: [0, 0, 1, 1], flat: 'shell' },
};
export function uvOf(isl, s, u) {
  const [x0, y0, x1, y1] = isl.rect, k = (s - isl.s[0]) / (isl.s[1] - isl.s[0]);
  return [lerp(x0, x1, u), 1 - lerp(y1, y0, k)];
}
export const layerName = (page) => 'behemoth.' + page;
export const PAGES = ['hide', 'head', 'shell'];
// (the atlas sheet draws the alpha page of what grows on the shell beside them)
export { paintPlants as paintTufts };

// ------------------------------------------------------------------ colour in the body's own space
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (p, f) => 0.5 * vnoise(p[0] * f, p[1] * f, p[2] * f) + 0.3 * vnoise(p[0] * f * 2.1 + 7, p[1] * f * 2.1, p[2] * f * 2.1) + 0.2 * vnoise(p[0] * f * 4.3, p[1] * f * 4.3 + 3, p[2] * f * 4.3);
const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const C = {
  hide: hex(0x8a826d), hideDk: hex(0x5a5447), fold: hex(0xb9ae92), crease: hex(0x2a2620), belly: hex(0x8d846e),
  face: hex(0x7a7363), socket: hex(0x1d1a16), lip: hex(0xa59a7e), beak: hex(0x3a332a), nostril: hex(0x15120f),
  horn: hex(0xcfc2a0), hornDk: hex(0x5d5140), hornTip: hex(0x2e2820), nail: hex(0xd8ccae), earth: hex(0x5a4630), earthDk: hex(0x3a2d1f),
  moss: hex(0x4f6a2a), mossLt: hex(0x86a443), mossDk: hex(0x2f4219), plate: hex(0x8b7f64), plateLt: hex(0xb9ab86), plateDk: hex(0x4e4536),
  lichen: hex(0xb8c29a), lichenY: hex(0xcaa548), clay: hex(0x6e5a3e),
};
// p, n: the texel's place and normal at rest (a painter folds the right side onto the left); s, a: along and round
// its chain. Returns the sRGB colour and a height for the bump (0.5 flat).
export function skin(part, p, n, s = 0, a = 0) {
  // q folds the right side onto the left for the anatomy (eyes, nostrils, folds' places); the noise, moss, crackle and
  // scars run on the signed place p, so nothing but the anatomy is a mirror image (no ink-blot from above)
  const q = [Math.abs(p[0]), p[1], p[2]], up = n[1], nz = fbm(p, 14), nb = fbm(p, 5);
  let c = mix3(C.hide, C.hideDk, 0.25 + 0.3 * (nb - 0.5)), h = 0.5;
  // large forms: dark below, a little lighter on top, the belly's skin paler and smoother
  c = mix3(c, C.belly, 0.35 * smooth((-up - 0.55) / 0.3));
  // the hide's folds: deep creases across the neck and round the legs, the skin pale inside each fold (where the
  // sun and the mud do not reach), cracked into plates between them like an old tortoise's
  let fold = 0;
  if (part === 'main' || part === 'head') {
    const z = p[2];
    if (part === 'main' && z > 0.3) fold = Math.sin((s * 64 + nb * 3.2)) * smooth((z - 0.4) / 0.12);
    // the great fold behind the shoulder and the one before the thigh
    if (part === 'main') for (const [z0, , w] of FOLDZ) {
      const zc = z0 + 0.05 * (nb - 0.5), wf = z0 > 0.5 ? smooth((0.85 - up) / 0.4) : smooth((0.55 - up) / 0.5);
      fold = Math.max(fold, 1.05 * Math.exp(-(((z - zc) / 0.022) ** 2)) * wf);
      // the slack roll over each crease a little paler, with small wrinkles running into it
      const roll = Math.exp(-(((z - zc - w * 0.055) / 0.04) ** 2)) * wf;
      if (roll > 0.2) { c = mix3(c, C.fold, 0.12 * roll); if (Math.sin((p[1] * 90 + nb * 8)) > 0.75) { c = mix3(c, C.crease, 0.3 * roll); h -= 0.15 * roll; } }
    }
  }
  if (part === 'fore' || part === 'hind') fold = Math.sin(p[1] * 55 + nb * 9 + fbm(p, 9) * 6) * smooth((p[1] - 0.12) / 0.06) * (0.55 + 0.45 * smooth((0.5 - p[1]) / 0.2)) * (0.7 + 0.5 * nz);
  if (part === 'fore' || part === 'hind') {
    // the leg's hide cracked into coarse plates like dry mud (an elephant's), the cracks deep
    // (irregular and faint, warped by noise, strongest low on the leg: a regular net read as cobbles)
    const wp = fbm(p, 7), lp = plates(p[1] * 1.6 + wp * 0.25, Math.atan2(p[0] - Math.sign(p[0]) * 0.6, p[2] - (p[2] > 0 ? 0.5 : -0.58)) * 0.2 + p[1] * 0.4 + wp * 0.2, 0.11);
    const low = 0.4 + 0.6 * smooth((0.4 - p[1]) / 0.15);
    if (lp.edge < 0.008) { const k = (1 - lp.edge / 0.008) * low * smooth((fbm(p, 13) - 0.3) / 0.15); c = mix3(c, C.crease, 0.4 * k); h -= 0.25 * k; }
  }
  if (part === 'tail') fold = Math.sin(s * 50 + nb * 3) * 0.8;
  if (fold > 0.55) { const k = smooth((fold - 0.55) / 0.3); c = mix3(c, C.fold, 0.55 * k); h -= 0.25 * k; }
  if (fold > 0.9) { c = mix3(c, C.crease, 0.75 * smooth((fold - 0.9) / 0.08)); h -= 0.2; }
  // the crackle: a net of fine pale cracks between small scales
  const pl = plates(p[2] * 1.0 + p[1] * 0.6, p[0] * 1.1 + p[1] * 0.4, 0.055);
  if (pl.edge < 0.008) { c = mix3(c, mix3(C.crease, C.fold, 0.45), 0.5 * (1 - pl.edge / 0.008)); h -= 0.1; }
  c = mul(c, 0.92 + 0.16 * nz);
  // painted shade: under the shell's rim (the hide close under it), the armpits and groin, under the jaw
  if (part === 'main') {
    const rimShade = smooth((p[1] - 0.82) / 0.12) * smooth((0.75 - p[2]) / 0.2);
    c = mul(c, 1 - 0.35 * rimShade);
  }
  if (part === 'fore' || part === 'hind') {
    c = mul(c, lerp(0.72, 1, smooth((0.75 - p[1]) / 0.25)));
    // the feet: crusted with earth and wet mud up to the ankles, ragged; the nails pale at the front
    // (caked to the wrist and the hock, splashed and dried in flakes up toward the knee)
    const mud = smooth((0.26 + 0.1 * (nb - 0.5) - p[1]) / 0.05), splash = smooth((0.42 - p[1]) / 0.15) * smooth((fbm(p, 26) - 0.55) / 0.08);
    c = mix3(c, mix3(C.earth, C.earthDk, nz), 0.85 * Math.max(mud, 0.7 * splash)); h += 0.15 * Math.max(mud * (nz - 0.5), splash * 0.4);
    const front = Math.atan2(n[2], Math.abs(n[0])), nailBand = smooth((0.12 - p[1]) / 0.02) * smooth((p[1] - 0.008) / 0.012);
    let nail = 0; for (const c0 of [-0.75, 0, 0.75]) nail = Math.max(nail, Math.exp(-(((front - (part === 'fore' ? 0.9 : 1.0) - c0 * 0.55) / 0.22) ** 2)));
    const nk = nailBand * smooth((nail - 0.45) / 0.2) * smooth((n[2] + 0.1) / 0.3);
    c = mix3(c, mix3(C.nail, C.clay, 0.35 * nz), nk); h += 0.2 * nk;
  }
  if (part === 'tail') {
    // the club: bare bone-coloured horn knobs
    const club = smooth((0.42 - s) / 0.1) * smooth((s - 0.03) / 0.05), kn = fbm(p, 24);
    c = mix3(c, mix3(C.plate, C.plateLt, smooth((kn - 0.45) / 0.2)), 0.85 * club); h += 0.3 * club * (kn - 0.5);
  }
  if (part === 'head') {
    const t = headT(s), as = Math.atan2(Math.sin(a), Math.abs(Math.cos(a)));
    c = mix3(c, C.face, 0.5);
    // moss on the brow and the crown between the horns, as on the shell; lichen spots
    const mossy = smooth((as - 0.95 + 0.25 * (nb - 0.5)) / 0.2) * smooth((0.5 - t) / 0.12) * smooth((t + 0.02) / 0.06);
    if (mossy > 0) { const m = fbm(p, 30); c = mix3(c, mix3(C.mossDk, C.moss, smooth((m - 0.4) / 0.35)), mossy * smooth((m - 0.42 + 0.2 * (nb - 0.5)) / 0.1) * 0.9); h += 0.2 * mossy * m; }
    // the eye's socket: a dark hollow ringed by wrinkles under the brow
    const de = Math.hypot(...sub(q, [EYE.p[0], EYE.p[1], EYE.p[2]]));
    c = mix3(c, C.socket, 0.8 * (1 - smooth((de - 0.014) / 0.008)));
    // the lids: a heavy fold arching over the eye and a looser one under it, pale in the crease
    const ey = q[1] - EYE.p[1];
    if (de > 0.014 && de < 0.05) { const lid = (Math.exp(-(((de - 0.02) / 0.004) ** 2)) + 0.8 * Math.exp(-(((de - 0.03) / 0.004) ** 2))) * (ey > -0.004 ? 1 : 0.6); c = mix3(c, C.crease, 0.6 * Math.min(1, lid)); c = mix3(c, C.fold, 0.3 * Math.exp(-(((de - 0.025) / 0.003) ** 2))); h -= 0.25 * Math.min(1, lid); }
    c = mul(c, 1 - 0.3 * Math.exp(-(((as - 0.45) / 0.12) ** 2)) * smooth((0.42 - t) / 0.08) * smooth((t - 0.2) / 0.05));   // under the brow
    // the nostrils: two dark commas high on the front of the muzzle, a pale rim
    // (slits on the sides of the muzzle, set back from the lip and slanting up and back, as a rhinoceros's)
    const fw = norm(sub(TL('head'), J('head'))), nos = onBone('head', mz(0.9), 0.0, 0.11), d0 = sub(q, nos), al = dot(d0, norm([0, 0.5, -0.87])), dn = Math.hypot(...sub(d0, mul(norm([0, 0.5, -0.87]), al * 0.7)));
    c = mix3(c, C.crease, 0.35 * (1 - smooth((dn - 0.014) / 0.008))); c = mix3(c, C.nostril, 0.9 * (1 - smooth((dn - 0.007) / 0.005))); if (dn < 0.012) h -= 0.3;
    // the mouth: a dark line along the bottom of the upper lip, the lip's horny edge (a beak's) at the front
    // (it runs straight back from the beak to a corner below and well before the eye, no further: a mouth carried
    // up toward the eye reads as a grin)
    // (short, from the beak back to below the nasal boss only, and dropping at its corner: never a smile)
    const corner = smooth((0.76 - t) / 0.1), lipLine = smooth((-0.6 - 0.45 * corner - as) / 0.09) * smooth((t - 0.64) / 0.04);
    c = mix3(c, C.beak, 0.85 * lipLine); h -= 0.2 * lipLine;
    const beak = smooth((t - 0.82) / 0.06) * smooth((-0.15 - as) / 0.4);
    c = mix3(c, mix3(C.beak, C.lip, 0.35 + 0.3 * nz), beak * 0.85);
    // age: deep folds behind the jaw, crow's-feet round the eye, the muzzle wrinkled across, the nasal boss rough
    // where the horn grows, the beak's horny edge cracked, old scars (one on each side, not mirrored)
    const behind = Math.sin(t * 55 + fbm(p, 20) * 7) * smooth((0.2 - t) / 0.06) * smooth((t + 0.06) / 0.04) * smooth((0.3 - as) / 0.3) * smooth((as + 1.3) / 0.2);
    if (behind > 0.5) { const k = smooth((behind - 0.5) / 0.4) * (0.5 + 0.5 * smooth((fbm(p, 11) - 0.35) / 0.2)); c = mix3(c, C.crease, 0.4 * k); h -= 0.35 * k; } else if (behind < -0.4) { c = mix3(c, C.fold, 0.15); h += 0.12; }
    // (wrinkles in patches and of uneven length, warped by noise, behind and below the eye only: a regular fan round
    // the eye or even bands across the muzzle read as a drawing, not as skin)
    const patch = smooth((fbm(p, 9) - 0.42) / 0.12), wn = fbm(p, 22);
    const ea = Math.atan2(q[1] - EYE.p[1], q[2] - EYE.p[2]), feet = Math.sin(ea * 5 + wn * 5) * smooth((de - 0.032) / 0.01) * (1 - smooth((de - 0.06) / 0.02)) * smooth((-ea - 0.3) / 0.6);
    if (feet > 0.7) { c = mix3(c, C.crease, 0.25 * smooth((feet - 0.7) / 0.25)); h -= 0.15; }
    const wr = Math.sin(t * 95 + wn * 9 + Math.abs(p[0]) * 25) * smooth((t - 0.64) / 0.06) * smooth((0.93 - t) / 0.05) * smooth((as + 0.1) / 0.4) * patch;
    if (wr > 0.72) { c = mix3(c, C.crease, 0.22 * smooth((wr - 0.72) / 0.2)); h -= 0.18; } else if (wr < -0.6) h += 0.08;
    const boss = Math.exp(-(((t - 0.6) / 0.08) ** 2)) * smooth((as - 0.9) / 0.3), rough = fbm(p, 60);
    if (boss > 0.05) { c = mix3(c, mix3(C.hornDk, C.plate, rough), 0.7 * boss); h += boss * (rough - 0.5) * 0.9; }
    if (t > 0.86) { const ck = plates(p[0] * 2 + 7, p[2] * 2 + p[1], 0.05); if (ck.edge < 0.01 && as < 0.2) { c = mix3(c, C.crease, 0.6 * (1 - ck.edge / 0.01)); h -= 0.2; } }
    for (const [a0, b0] of [[[0.16, 0.86, 1.3], [0.19, 0.78, 1.46]], [[-0.15, 1.02, 1.2], [-0.19, 0.93, 1.33]], [[-0.12, 0.8, 1.52], [-0.14, 0.76, 1.6]]]) {
      const ab = sub(b0, a0), tt = clamp(dot(sub(p, a0), ab) / dot(ab, ab)), ds = Math.hypot(...sub(p, add(a0, mul(ab, tt))));
      if (ds < 0.012) { c = mix3(c, ds < 0.005 ? mix3(C.fold, hex(0xb08f80), 0.4) : C.crease, 0.7); h += ds < 0.005 ? 0.15 : -0.2; }
    }
    // the cheek's folds: creases running back and down from under the eye into the jowl (rising toward the eye they
    // read as a smile), broken into patches
    const cf = Math.sin((t * 38 + as * 5) + fbm(p, 17) * 5) * smooth((0.5 - t) / 0.12) * smooth((t - 0.12) / 0.06) * smooth((0.1 - as) / 0.3) * smooth((as + 1.2) / 0.3) * smooth((fbm(p, 8) - 0.4) / 0.15);
    if (cf > 0.75) { c = mix3(c, C.crease, 0.3 * smooth((cf - 0.75) / 0.2)); h -= 0.2; } else if (cf > 0.35) c = mix3(c, C.fold, 0.12);
    // old skin: blotches paler round the eye and down the cheek
    c = mix3(c, C.fold, 0.18 * smooth((nb - 0.55) / 0.2));
  }
  if (part === 'jaw') {
    // (lighter than the face: it hangs in its own shadow, and dark it read as a strap; its horny rim pale, wrinkled)
    c = mix3(mix3(C.face, C.fold, 0.3), C.beak, smooth((s - 0.7) / 0.2) * 0.6);
    const jw = Math.sin(s * 45 + fbm(p, 19) * 9) * smooth((fbm(p, 10) - 0.45) / 0.12);
    if (jw > 0.75 && s < 0.75) c = mix3(c, C.crease, 0.25);
    c = mul(c, 0.9 + 0.2 * nz);
  }
  let team = 0;
  if (part === 'horn') {
    // the owner's cloth wound round each ox horn near its base, its edges frayed (L6)
    const band = smooth((s - 0.13 + 0.015 * Math.sin(a * 3 + nb * 6)) / 0.012) * (1 - smooth((s - 0.27 - 0.02 * Math.sin(a * 2 + nz * 5)) / 0.012));
    if (band > 0) { const wv = 0.82 + 0.18 * Math.sin(s * 300 + a * 4) * Math.sin(a * 9); team = band; c = mix3(c, [wv, wv * 0.98, wv * 0.95], band); h += 0.15 * band; }
  }
  if ((part === 'horn' || part === 'nhorn') && team < 1) {
    // weathered horn: growth rings across it, dark at the base, bone-pale along its length, a dark tip
    // (the growth rings fine and uneven, and only toward the base: bold regular bands read as a candy stick)
    const ring = Math.sin(s * (part === 'horn' ? 160 : 90) + nz * 5 + nb * 4);
    c = mix3(C.hornDk, C.horn, smooth((s - 0.05) / 0.3));
    c = mix3(c, mix3(C.horn, C.plate, 0.5), 0.4 * smooth((nb - 0.45) / 0.2));
    c = mix3(c, C.hornTip, smooth((s - 0.8) / 0.18));
    if (ring > 0.75) { const k = (1 - smooth((s - 0.15) / 0.5)) * 0.18; c = mul(c, 1 - k); h -= k; }
    c = mul(c, 0.88 + 0.24 * fbm(p, 40) * (0.6 + 0.4 * Math.max(0, up)));
    h += 0.1 * (nz - 0.5);
  }
  return { c: c.map((v) => clamp(v)), h: clamp(h), t: team };
}
// the shell seen from above at a page texel: bare weathered horn on the ridges and the plates' crowns, moss thick in
// the hollows, the seams and the saddle, lichen in rosettes on the bare horn, the rim's edge dark underneath
export function shellPaint(u, v) {
  const { a, t } = shellFromUV(u, v), tt = Math.min(t, 1), p = shellAt(a, tt), n = shellNormal(a, tt);
  const pl = plates(p[0], p[2]), q = [p[0], p[1], p[2]], nz = fbm(q, 16), nb = fbm(q, 5), m = fbm(q, 34);
  // how far this texel stands above its neighbourhood (a ridge, a crag, a plate's crown) or below (a hollow)
  const avg = (() => { let s = 0, k = 0; for (const [da, dt] of [[9, 0], [-9, 0], [0, 0.12], [0, -0.12]]) { const ta = clamp(tt + dt, 0, 1); s += shellAt(a + da, ta)[1]; k++; } return s / k; })();
  const rise = (p[1] - avg) * 14 + (0.5 - smooth(pl.edge / 0.05)) * -0.6 + (nb - 0.5) * 0.8;
  let c = mix3(C.plate, C.plateLt, smooth((nz - 0.4) / 0.35));
  c = mix3(c, C.plateDk, 0.35 * (1 - smooth(pl.edge / 0.03)));
  // moss: thick where the shell is low or level and in the seams, thin on the crowns and steep sides
  // (a Mossback: the moss is the shell's colour, the horn shows only on the crags' tops, the ridges and a few plates)
  const crag = smooth((p[1] - 1.5) / 0.15) * 0.6, flat = smooth((n[1] - 0.35) / 0.3);
  const mossK0 = clamp(smooth((0.95 - rise - crag + 0.6 * (pl.id - 0.5)) / 0.5) * (0.65 + 0.35 * flat) + 0.5 * (1 - smooth(pl.edge / 0.05)) * flat);
  const mossK = mossK0;
  const mc = mix3(mix3(C.mossDk, C.moss, smooth((m - 0.3) / 0.25)), C.mossLt, smooth((m - 0.62) / 0.2) * (0.5 + 0.5 * n[1]));
  c = mix3(c, mc, smooth((mossK - 0.35 + 0.3 * (m - 0.5)) / 0.2));
  // the owner's rings: a few of the big plates scraped bare and painted with a ring (and a dot) in the owner's colour
  const marked = 0, rd = pl.d1;
  const ring = marked * Math.max(smooth((0.03 - Math.abs(rd - 0.1)) / 0.012), smooth((0.03 - rd) / 0.01));
  if (marked) c = mix3(c, mix3(C.plate, C.plateLt, smooth((nz - 0.4) / 0.35)), smooth((0.2 - rd) / 0.05) * 0.9);
  // lichen rosettes on the bare horn
  const li = fbm([p[0] * 1.7, p[1], p[2] * 1.7 + 3], 22);
  if (mossK < 0.4 && li > 0.66) c = mix3(c, nb > 0.5 ? C.lichen : C.lichenY, smooth((li - 0.66) / 0.05) * 0.8);
  // painted shade: the seams' depth, and the rim's underside dark
  c = mul(c, 0.82 + 0.3 * Math.max(0, n[1]) - 0.15 * (1 - smooth(pl.edge / 0.02)));
  if (t > 0.985) c = mix3(c, C.plateDk, 0.7);
  // [beasts6] the owner's chevrons (L6, 30 Dec: the saddle-cloth gone, the colour read from above on the back itself):
  // a broad V daubed over each crag, its point forward, the arms running back and out down the flanks; the paint laid
  // over horn and moss alike, its edges ragged and flaking. Two big shapes the game camera reads as the owner's.
  let chev = 0;
  for (const u of H.humps) {
    const dx = Math.abs(p[0] - u.x * 0.4), dz = p[2] - u.z, e = dz - (0.1 - 0.62 * dx), w = 0.08 + 0.015 * (nb - 0.5);
    const arm = 1 - smooth((dx - 0.42) / 0.06);
    chev = Math.max(chev, smooth((w - Math.abs(e)) / 0.012) * arm);
  }
  // (the paint worn: flaking where the noise is low)
  const tk = Math.max(ring, chev) * smooth((fbm(q, 70) - 0.3) / 0.1);
  if (tk > 0) c = mix3(c, [0.86, 0.84, 0.8], tk);
  return { c: c.map((v) => clamp(v)), h: clamp(0.5 + rise * 0.3 + 0.2 * (mossK > 0.5 ? m - 0.5 : 0)), t: tk };
}

// ------------------------------------------------------------------ the painters
function islandField(isl, W, Hh, G = 96) {
  const [x0, y0, x1, y1] = isl.rect, px0 = Math.round(x0 * W), py0 = Math.round(y0 * Hh), px1 = Math.round(x1 * W), py1 = Math.round(y1 * Hh);
  if (isl.flat) return { flat: true, px0, py0, px1, py1 };
  const ch = CHAINS[isl.chain], part = isl.chain === 'main' ? (isl.page === 'head' ? 'head' : 'main') : isl.chain, grid = [];
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) grid.push(surf(ch, lerp(isl.s[0], isl.s[1], j / G), angleOf(i / G)));
  const at = (px, py) => {
    const fu = clamp((px + 0.5 - px0) / (px1 - px0)) * G, fv = clamp((py1 - py - 0.5) / (py1 - py0)) * G;
    const i = Math.min(G - 1, Math.floor(fu)), j = Math.min(G - 1, Math.floor(fv)), a = fu - i, b = fv - j;
    const g00 = grid[j * (G + 1) + i], g10 = grid[j * (G + 1) + i + 1], g01 = grid[(j + 1) * (G + 1) + i], g11 = grid[(j + 1) * (G + 1) + i + 1];
    const L = (k) => mix3(mix3(g00[k], g10[k], a), mix3(g01[k], g11[k], a), b);
    return { p: L('p'), n: norm(L('n')), s: lerp(isl.s[0], isl.s[1], fv / G), a: angleOf(fu / G) };
  };
  return { part, px0, py0, px1, py1, at };
}
const CACHE = {};
function paintPage(S, page) {
  const key = page + S; if (CACHE[key]) return CACHE[key];
  const col = new Uint8ClampedArray(S * S * 4), hgt = new Uint8ClampedArray(S * S * 4), team = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) { col[i * 4 + 3] = 255; hgt[i * 4] = hgt[i * 4 + 1] = hgt[i * 4 + 2] = 128; hgt[i * 4 + 3] = 255; }
  for (const isl of Object.values(ISLANDS).filter((i) => i.page === page)) {
    const F = islandField(isl, S, S);
    for (let y = F.py0; y < F.py1; y++) for (let x = F.px0; x < F.px1; x++) {
      const k = (y * S + x) * 4;
      const r = F.flat ? shellPaint((x + 0.5 - F.px0) / (F.px1 - F.px0), (F.py1 - y - 0.5) / (F.py1 - F.py0)) : (() => { const q = F.at(x, y); return skin(F.part, q.p, q.n, q.s, q.a); })();
      col[k] = r.c[0] * 255; col[k + 1] = r.c[1] * 255; col[k + 2] = r.c[2] * 255; team[y * S + x] = r.t || 0;
      hgt[k] = hgt[k + 1] = hgt[k + 2] = r.h * 255;
    }
  }
  return (CACHE[key] = { col, hgt, team });
}
const put = (ctx, S, data) => { const img = ctx.createImageData(S, S); img.data.set(data); ctx.putImageData(img, 0, 0); };
export function paintAlbedo(page) { return (ctx, S) => put(ctx, S, paintPage(S, page).col); }
export function paintHeight(page) { return (ctx, S) => put(ctx, S, paintPage(S, page).hgt); }
export function paintTeam(page) {
  return (ctx, S) => { const t = paintPage(S, page).team, d = new Uint8ClampedArray(S * S * 4); for (let i = 0; i < S * S; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = t[i] * 255; d[i * 4 + 3] = 255; } put(ctx, S, d); };
}

// ------------------------------------------------------------------ what grows on the shell
// The sprites on the alpha page: cells [x0, y0, x1, y1] (canvas, y down). A fern's frond and a sapling's crown root
// at the bottom of their cell; a beard of hanging moss at the top.
export const SPRITES = {
  fern: [0, 0, 0.25, 0.5], fern2: [0.25, 0, 0.5, 0.5], crown: [0.5, 0, 0.75, 0.5], crown2: [0.75, 0, 1, 0.5],
  hang: [0, 0.5, 0.16, 1], hang2: [0.16, 0.5, 0.32, 1], grass: [0.32, 0.5, 0.48, 0.75], bark: [0.32, 0.75, 0.4, 1], wicker: [0.4, 0.75, 0.48, 1],
  // the howdah's gear (L6): the woven girth straps (u across, v along), the side panels and the drops hanging from
  // the straps (a fringe at the bottom), the banner (a swallow-tail); the owner's colour where the team mask is white
  strap: [0.48, 0.5, 0.6, 1], panel: [0.6, 0.5, 0.8, 1], banner: [0.8, 0.5, 1, 0.75], drop: [0.8, 0.75, 1, 1],
  // the archers' dress: tunic, skin, hood (owner's colour), bow
  dress: [0.4, 0.5, 0.48, 0.75],
};
// where things grow, by angle and place from crown to rim on the shell: the saplings on their bones (P.extras
// plant0..2: the saddle, the front crag's right flank, the rear crag's left), ferns and grass in the hollows and the
// saddle, bracket fungi low on the flanks, moss hanging from the rim (most over the flanks, where it breaks the
// outline seen from the side and coming on)
export const GROWTH = {
  saplings: [{ bone: 'plant0', sprite: 'crown', h: 0.45, w: 0.34 }, { bone: 'plant1', sprite: 'crown2', h: 0.4, w: 0.3 }, { bone: 'plant2', sprite: 'crown', h: 0.36, w: 0.28 }],
  ferns: [[45, 0.3, 0.2], [-10, 0.18, 0.17], [-80, 0.4, 0.19], [175, 0.35, 0.18], [100, 0.62, 0.16], [-120, 0.55, 0.17], [20, 0.62, 0.15], [-165, 0.15, 0.15], [75, 0.15, 0.14]],
  grass: [[0, 0.05, 0.12], [120, 0.25, 0.12], [-60, 0.2, 0.11], [-140, 0.42, 0.12], [150, 0.7, 0.1]],
  fungi: [[95, 0.86, 0.06], [105, 0.9, 0.045], [-75, 0.84, 0.055], [-140, 0.88, 0.05], [160, 0.82, 0.05], [30, 0.88, 0.045]],
  hang: [[40, 0.24], [70, 0.3], [85, 0.22], [110, 0.28], [140, 0.2], [-35, 0.22], [-80, 0.3], [-95, 0.24], [-125, 0.28], [-150, 0.2], [180, 0.18], [5, 0.16]],
};
function rngP(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; }; }
const css = (c, a = 1) => 'rgba(' + c.map((v) => Math.round(clamp(v) * 255)).join(',') + ',' + a + ')';
export function paintPlants(ctx, S) {
  ctx.clearRect(0, 0, S, S);
  const R = rngP(9091), G = { fern: hex(0x4f7a2a), fernLt: hex(0x8db248), fernDk: hex(0x2c4a17), leaf: hex(0x557d2c), leafLt: hex(0x9cbf52), leafDk: hex(0x24401a), beard: hex(0x9fae86), beardDk: hex(0x5d6b4c), grass: hex(0x7f9a44), bark: hex(0x5b4a37) };
  const cell = (k) => { const [x0, y0, x1, y1] = SPRITES[k]; return { X: x0 * S, Y: y0 * S, W: (x1 - x0) * S, H: (y1 - y0) * S }; };
  // a fern frond: a curving stem from the root (bottom middle) to the tip, paired leaflets shortening toward the tip
  for (const k of ['fern', 'fern2']) {
    const { X, Y, W, H } = cell(k), bend = k === 'fern' ? 0.18 : -0.14;
    const at = (t) => [X + W * (0.5 + bend * t * t), Y + H * (0.97 - 0.92 * t)];
    for (let i = 4; i < 46; i++) {
      const t = i / 46, [x, y] = at(t), L = W * 0.36 * Math.sin(PI * Math.min(1, t * 1.15)) * (1 - 0.25 * t);
      for (const sd of [-1, 1]) {
        const ex = x + sd * L, ey = y - L * 0.35, g = ctx.createLinearGradient(x, y, ex, ey);
        g.addColorStop(0, css(G.fernDk)); g.addColorStop(0.6, css(G.fern)); g.addColorStop(1, css(G.fernLt));
        ctx.strokeStyle = g; ctx.lineWidth = W * 0.035 * (1 - 0.5 * t); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + ex) / 2, (y + ey) / 2 + L * 0.12, ex, ey); ctx.stroke();
      }
    }
    ctx.strokeStyle = css(G.fernDk); ctx.lineWidth = W * 0.025; ctx.beginPath(); ctx.moveTo(...at(0)); for (let i = 1; i <= 20; i++) ctx.lineTo(...at(i / 20)); ctx.stroke();
  }
  // a sapling's crown: a ragged mass of small leaves, dark inside, lit at the top edge
  for (const k of ['crown', 'crown2']) {
    const { X, Y, W, H } = cell(k);
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 260; i++) {
      const a = R() * TAU, r = Math.sqrt(R()) * 0.42, x = X + W * (0.5 + Math.cos(a) * r), y = Y + H * (0.42 + Math.sin(a) * r * 0.82);
      const lit = clamp(0.5 - Math.sin(a) * r * 1.2 + layer * 0.25 + (R() - 0.5) * 0.3);
      ctx.fillStyle = css(mix3(mix3(G.leafDk, G.leaf, clamp(lit * 1.6)), G.leafLt, clamp(lit * 1.4 - 0.6)));
      ctx.beginPath(); ctx.ellipse(x, y, W * 0.026, W * 0.014, R() * PI, 0, TAU); ctx.fill();
    }
    // a few twigs showing under the crown, down to the root
    ctx.strokeStyle = css(G.bark); ctx.lineWidth = W * 0.02;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(X + W * 0.5, Y + H * 0.99); ctx.quadraticCurveTo(X + W * (0.5 + (R() - 0.5) * 0.1), Y + H * 0.7, X + W * (0.5 + (R() - 0.5) * 0.5), Y + H * (0.45 + R() * 0.15)); ctx.stroke(); }
  }
  // hanging moss: a beard of fine grey-green strands from the top of the cell, ragged at the bottom
  for (const k of ['hang', 'hang2']) {
    const { X, Y, W, H } = cell(k);
    for (let i = 0; i < 140; i++) {
      const x0 = X + W * (0.12 + 0.76 * R()), L = H * (0.35 + 0.6 * R()) * Math.sin(PI * (x0 - X) / W), sw = (R() - 0.5) * W * 0.08;
      const g = ctx.createLinearGradient(x0, Y, x0, Y + L); g.addColorStop(0, css(G.beardDk)); g.addColorStop(1, css(mix3(G.beard, G.beardDk, R() * 0.4)));
      ctx.strokeStyle = g; ctx.lineWidth = W * (0.008 + 0.01 * R());
      ctx.beginPath(); ctx.moveTo(x0, Y); ctx.bezierCurveTo(x0 + sw, Y + L * 0.3, x0 - sw, Y + L * 0.7, x0 + sw * 0.5, Y + L); ctx.stroke();
    }
  }
  // grass: a tuft of blades
  { const { X, Y, W, H } = cell('grass');
    for (let i = 0; i < 70; i++) { const bx = X + W * (0.35 + 0.3 * R()), tx = X + W * (0.1 + 0.8 * R()), ty = Y + H * (0.1 + 0.5 * R()), g = ctx.createLinearGradient(bx, Y + H, tx, ty);
      g.addColorStop(0, css(G.fernDk)); g.addColorStop(1, css(mix3(G.grass, G.leafLt, R()))); ctx.strokeStyle = g; ctx.lineWidth = W * 0.02; ctx.beginPath(); ctx.moveTo(bx, Y + H); ctx.quadraticCurveTo((bx + tx) / 2, (Y + H + ty) / 2, tx, ty); ctx.stroke(); } }
  // bark (opaque): the saplings' trunks
  { const { X, Y, W, H } = cell('bark'); ctx.fillStyle = css(G.bark); ctx.fillRect(X, Y, W, H);
    for (let i = 0; i < 60; i++) { ctx.strokeStyle = css(mix3(G.bark, hex(0x2c241a), R() * 0.7)); ctx.lineWidth = 1 + R() * 2; const x = X + R() * W; ctx.beginPath(); ctx.moveTo(x, Y); ctx.lineTo(x + (R() - 0.5) * 6, Y + H); ctx.stroke(); } }
  paintGear(ctx, S, false);
}

// The gear's cells, in colour (team: false) or as the team mask (team: true: white where the owner's colour shows).
const pmodf = (a, b) => ((a % b) + b) % b;
const WHITE = [0.93, 0.91, 0.87], LEATHER = hex(0x5a3f27), LEATHER_DK = hex(0x2e2016), CREAM = hex(0xd9cba6), WICKER = hex(0xa88a5a), WICKER_DK = hex(0x5e4a2e);
function paintGear(ctx, S, team) {
  const cell = (k) => { const [x0, y0, x1, y1] = SPRITES[k]; return { X: Math.round(x0 * S), Y: Math.round(y0 * S), W: Math.round((x1 - x0) * S), H: Math.round((y1 - y0) * S) }; };
  const img = ctx.getImageData(0, 0, S, S), D = img.data;
  const px = (x, y, c, a = 1) => { const k = (y * S + x) * 4; D[k] = c[0] * 255; D[k + 1] = c[1] * 255; D[k + 2] = c[2] * 255; D[k + 3] = a * 255; };
  const T1 = [1, 1, 1], T0 = [0, 0, 0];
  // the Court's sign: one broad leaf on its stalk, its midrib and veins left in the field's colour (u, v in -1..1,
  // v down); no ring and no teeth, which are the Concord's gear
  const sigil = (u, v) => {
    const y = v + 0.08, w = 0.62 * Math.sqrt(Math.max(0, 1 - ((y + 0.05) / 0.85) ** 2)) * (1 - 0.25 * y);
    const stalk = Math.abs(u) < 0.05 && v > 0.7 && v < 1.0;
    if (Math.abs(u) > w || y < -0.9) return stalk;
    const rib = Math.abs(u) < 0.035 && y > -0.75, vein = Math.abs(u) > 0.06 && Math.abs(u) < w - 0.06 && Math.abs(pmodf(y + Math.abs(u) * 0.75, 0.3) - 0.15) < 0.025;
    return !(rib || vein);
  };
  for (const k of ['strap', 'panel', 'banner', 'drop', 'wicker', 'dress']) {
    const { X, Y, W, H } = cell(k);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / H, n = vnoise(x * 0.35, y * 0.35, k.length);
      let c = WHITE, tm = 0, a = 1;
      if (k === 'strap') {
        // woven: a twill of the owner's colour between leather edges
        const edge = u < 0.16 || u > 0.84, tw = (Math.floor(x / 3) + Math.floor(y / 3)) % 4 < 2;
        if (edge) c = mix3(LEATHER, LEATHER_DK, (u < 0.04 || u > 0.96 ? 0.6 : 0) + 0.3 * n); else { tm = 1; c = mul(WHITE, tw ? 1 : 0.8); }
        if (edge && (y % 22 < 2)) c = mul(c, 0.6);
      } else if (k === 'panel' || k === 'drop' || k === 'banner') {
        // a field of the owner's colour, a dark border, the sigil in cream; a fringe (or the swallow-tail) cut out
        const fringe = k === 'banner' ? (u > 0.75 && Math.abs(v - 0.5) < (u - 0.75) * 1.6) : v > 0.9 && (x % 4 < 2 || v > 0.97);
        if (fringe) { a = 0; }
        const bord = Math.min(u, 1 - u, v, k === 'banner' ? 1 - v : 0.9 - v + 0.06) < 0.07;
        if (bord) c = mix3(LEATHER_DK, LEATHER, n * 0.5);
        else { tm = 1; c = mul(WHITE, 0.88 + 0.12 * n); }
        const sx = k === 'banner' ? (u - 0.38) / 0.24 : (u - 0.5) / 0.3, sy = k === 'banner' ? (v - 0.5) / 0.4 : (v - 0.45) / (k === 'drop' ? 0.3 * W / H : 0.36);
        if (!bord && sigil(sx, sy)) { c = mix3(CREAM, WHITE, 0.4 * n); tm = 0; }
        if (v > 0.9 && k !== 'banner' && !fringe) { c = mix3(LEATHER, LEATHER_DK, n); tm = 0; }
      } else if (k === 'wicker') {
        const wv = (Math.floor(x / 4) + Math.floor(y / 4)) % 2, st = wv ? Math.sin(y * 1.6) : Math.sin(x * 1.6);
        c = mix3(WICKER_DK, WICKER, 0.55 + 0.45 * st * (0.6 + 0.4 * n));
      } else if (k === 'dress') {
        // the archers: a hide tunic (top half), the hood and cloak (owner's colour, the third quarter), skin, bow wood
        if (v < 0.5 && u < 0.5) c = mix3(hex(0x5f4b30), hex(0x7a6440), n); else if (v < 0.5) c = mix3(hex(0x45482c), hex(0x5c5a36), n); else if (v < 0.75) { tm = 1; c = mul(WHITE, 0.85 + 0.15 * n); } else if (u < 0.5) c = hex(0xb58866); else c = hex(0x4a3420);
      }
      px(X + x, Y + y, team ? (tm ? T1 : T0) : c, team ? 1 : a);
    }
  }
  ctx.putImageData(img, 0, 0);
}
export function paintPlantsTeam(ctx, S) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); paintGear(ctx, S, true); }
