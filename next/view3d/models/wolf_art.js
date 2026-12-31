// The Dire Wolf's shape and its painted coat (view3d/DESIGN.md section 9, outline B "the maned hunter"): one smooth
// skin lofted along the four-legged rig's rest skeleton, and the atlas painted in code on four 512 pages (the trunk
// and neck, the head with jaw and ears, the legs and tail core, and the alpha-cut tufts of the outline). It is a
// library module of models/wolf_loft.js (and its coat is carried onto models/wolf.js): the painters live here so that the page's cache of painted layers is renewed
// whenever any of this changes (MODELS.md, "Baking, caching and baked files").
//
// A chain is a list of rings { c: centre, rx: half width, yt / yb: half height above / below the centre } in rest
// model space (tiles, y up, facing +z). Its surface S(s, a) runs s 0..1 along the chain (Catmull-Rom through the ring
// centres and sizes, by ring index) and a round it from the underside (a = -PI/2: the seam lies under the belly, at
// the back of a leg and under the chin) through the left side (+x) and the top. The same function gives the loft's
// vertices and normals, and the painters' map from a texel back to its place on the body, so colour and shading are
// continuous across every join of the islands.
import * as QUAD from '../anim/quadruped.js';

const P = QUAD.PRESETS.wolf, SK = QUAD.skeleton(P), BONE = {};
for (const b of SK.bones) BONE[b.name] = b;
const PI = Math.PI, TAU = 2 * PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const J = (n) => BONE[n].head, TL = (n) => BONE[n].tail;
export { BONE, SK };

// ------------------------------------------------------------------ the shape
// A ring may carry a profile of its own (o): wt, the half width at the top (a skull broader below than above, a
// muzzle squared off); n / nb, the squareness of the top / bottom half (2 an ellipse, 3 to 4 a flat-topped box);
// cheek, a bulge at the side just below the middle (the cheek and jaw muscle); lobes, the toes across the front of a
// paw (a leg chain's 'top' is its front)
// cup, the underside raised in the middle into a groove (the palate) with the lips hanging at its sides, the jaw
// fitting into it
const R = (c, rx, yt, yb = yt, o = {}) => Object.assign({ c, rx, yt, yb, wt: rx, n: 2, nb: 2, cheek: 0, lobes: 0, cup: 0 }, o);
// along a bone: t of the way from its head to its tail, raised dy along the bone's own up
function onBone(name, t, dy, side = 0) {
  const h = J(name), e = TL(name), ax = norm(sub(e, h)), up = norm(cross(ax, [1, 0, 0]));
  const u = up[1] < 0 ? mul(up, -1) : up;
  return add(add(add(h, mul(sub(e, h), t)), mul(u, dy)), [side, 0, 0]);
}
// the head's rings: t along the head bone (0.20 long), dy above its line, half width below and at the top, half
// height above and below, squareness of the top, cheek bulge
const HEAD_T = [
  [-0.02, 0.022, 0.064, 0.055, 0.05, 0.052, 2.4, 0.012],   // the occiput, under the ears
  [0.1, 0.03, 0.07, 0.064, 0.052, 0.05, 3.2, 0.022],       // the skull at its broadest, flat on top
  [0.22, 0.032, 0.066, 0.058, 0.05, 0.046, 3.0, 0.018],    // the brow ridge
  [0.33, 0.014, 0.048, 0.036, 0.03, 0.044, 2.6, 0.006],    // the stop
  [0.47, 0.006, 0.037, 0.031, 0.028, 0.045, 3.2, 0.008, 0.55],   // the muzzle: deep, heavy jowls
  [0.66, 0.003, 0.035, 0.029, 0.027, 0.042, 3.2, 0.006, 0.55],
  [0.84, 0.002, 0.033, 0.027, 0.027, 0.037, 3.4, 0.004, 0.4],
  [0.95, 0.0, 0.03, 0.025, 0.026, 0.031, 3.0, 0.002, 0],         // the nose pad (closed in front: no groove)
  [1.0, -0.002, 0.003, 0.0025, 0.003, 0.003, 2, 0, 0],
];
// the muzzle is a fifth shorter than the head bone gives it: rings past the stop are drawn closer (the painters keep
// the rings' own t, so the face's marks stay where they belong)
const geoT = (t) => (t <= 0.33 ? t : 0.33 + (t - 0.33) * 0.8);
export { HEAD_T, onBone };
// the trunk, neck and head as one chain from the rump to the nose; HEAD_AT: the ring where the head's page begins
const MAIN = [
  R([0, 0.455, -0.337], 0.012, 0.012), R([0, 0.462, -0.312], 0.04, 0.034, 0.046), R([0, 0.466, -0.265], 0.066, 0.05, 0.072),
  R([0, 0.469, -0.2], 0.064, 0.047, 0.066), R([0, 0.472, -0.138], 0.056, 0.045, 0.04), R([0, 0.468, -0.07], 0.07, 0.058, 0.075),
  R([0, 0.463, 0.0], 0.085, 0.072, 0.15), R([0, 0.462, 0.06], 0.09, 0.092, 0.19), R([0, 0.47, 0.12], 0.086, 0.108, 0.17),
  R([0, 0.49, 0.175], 0.09, 0.108, 0.14), R([0, 0.505, 0.228], 0.084, 0.09, 0.112), R([0, 0.515, 0.27], 0.07, 0.068, 0.078),
  // the head: a broad flat skull between the ears (wider than tall, cheeks bulging below), a brow ridge over the
  // eyes, a clear stop, then a muzzle half the skull's width, slightly dished on top and squared off at the nose
  ...HEAD_T.map(([t, dy, rx, wt, yt, yb, n, cheek, cup = 0]) => R(onBone('head', geoT(t), dy), rx, yt, yb, { wt, n, nb: 2.4, cheek, cup })),
];
const HEAD_AT = 12;
// the lower jaw: a narrow piece under the muzzle, in the head's frame at rest (skinned to the jaw bone, which hinges
// it under the cheeks)
const JAW = [[0.1, -0.026, 0.044, 0.014, 0.02], [0.35, -0.029, 0.03, 0.014, 0.019], [0.6, -0.028, 0.026, 0.012, 0.016], [0.85, -0.026, 0.022, 0.011, 0.014], [0.93, -0.025, 0.015, 0.008, 0.01]]
  .map(([t, dy, rx, yt, yb]) => R(onBone('head', geoT(t), dy), rx, yt, yb, { nb: 2.6 }));
// the foreleg (yt is the front, yb the back): shoulder, the triceps, the point of the elbow behind, the forearm's
// muscle in front, a slim wrist with its pad behind, then a big paw with four toes
const FORE = [
  R([0.045, 0.47, 0.1], 0.03, 0.06, 0.05), R([0.058, 0.375, 0.165], 0.045, 0.052, 0.056), R([0.062, 0.305, 0.13], 0.042, 0.045, 0.05),
  R([0.063, 0.258, 0.098], 0.036, 0.034, 0.055), R([0.063, 0.215, 0.098], 0.036, 0.042, 0.03), R([0.062, 0.16, 0.096], 0.027, 0.028, 0.024),
  R([0.061, 0.108, 0.093], 0.021, 0.021, 0.021), R([0.061, 0.086, 0.093], 0.024, 0.022, 0.03), R([0.061, 0.05, 0.097], 0.022, 0.02, 0.02),
  R([0.06, 0.03, 0.112], 0.038, 0.045, 0.022, { lobes: 0.12 }), R([0.06, 0.017, 0.145], 0.026, 0.014, 0.012, { lobes: 0.15 }),
];
const HIND = [
  R([0.04, 0.46, -0.235], 0.04, 0.07, 0.07), R([0.055, 0.4, -0.225], 0.056, 0.075, 0.082), R([0.058, 0.332, -0.214], 0.05, 0.055, 0.07),
  R([0.058, 0.281, -0.2], 0.036, 0.034, 0.046), R([0.057, 0.22, -0.24], 0.028, 0.026, 0.034), R([0.057, 0.16, -0.285], 0.02, 0.02, 0.028),
  R([0.056, 0.092, -0.279], 0.019, 0.019, 0.017), R([0.055, 0.046, -0.27], 0.022, 0.02, 0.018), R([0.055, 0.026, -0.252], 0.034, 0.04, 0.02, { lobes: 0.12 }),
  R([0.055, 0.015, -0.222], 0.024, 0.013, 0.011, { lobes: 0.15 }),
];
// (from the tip to the root: a chain running forward has its ring's top up, so the seam lies under the tail)
const TAIL = [R(TL('tail3'), 0.004, 0.004), R(J('tail3'), 0.015, 0.015), R(J('tail2'), 0.021, 0.021), R(J('tail1'), 0.026, 0.026), R(J('tail0'), 0.03, 0.03)];
export const CHAINS = { main: MAIN, jaw: JAW, fore: FORE, hind: HIND, tail: TAIL };
// the ear (the left; built in models/wolf.js): a tall cupped triangle on the corner of the skull, its base centre,
// its axis (up, a little out and back), height and base half width, the cup's depth and the leather's thickness
export const EAR = { base: add(onBone('head', 0.06, 0.07), [0.045, 0, 0]), dir: norm([0.28, 1, -0.12]), h: 0.092, w: 0.045, cup: 0.018, thick: 0.006 };
export { HEAD_AT };

// ------------------------------------------------------------------ the surface
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function ringAt(rings, s) {
  const n = rings.length, x = clamp(s) * (n - 1), i = Math.min(Math.floor(x), n - 2), t = x - i;
  const A = rings[Math.max(i - 1, 0)], B = rings[i], C = rings[i + 1], D = rings[Math.min(i + 2, n - 1)];
  const c = [0, 1, 2].map((k) => cr(A.c[k], B.c[k], C.c[k], D.c[k], t));
  const f = (k) => Math.max(0.001, cr(A[k], B[k], C[k], D[k], t)), g = (k) => cr(A[k], B[k], C[k], D[k], t);
  return { c, rx: f('rx'), yt: f('yt'), yb: f('yb'), wt: f('wt'), n: Math.max(1.5, g('n')), nb: Math.max(1.5, g('nb')), cheek: g('cheek'), lobes: g('lobes'), cup: Math.max(0, g('cup')) };
}
// a point of a chain's surface, its outward normal and its frame: s along, a round (from the underside)
export function surf(rings, s, a) {
  const pt = (s2, a2) => {
    const r = ringAt(rings, s2), e = 0.002, r0 = ringAt(rings, s2 - e), r1 = ringAt(rings, s2 + e);
    const t = norm(sub(r1.c, r0.c)), side = [1, 0, 0], up = norm(cross(t, side)), sn = Math.sin(a2), cs = Math.cos(a2);
    // the profile: a superellipse per half (squarer for a larger n), the top half narrowing towards wt, the cheek's
    // bulge at the side below the middle, the toes as lobes across the front
    const top = sn > 0, ex = top ? r.n : r.nb, w = top ? lerp(r.rx, r.wt, sn) : r.rx;
    const pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / ex);
    const as = Math.atan2(sn, Math.abs(cs));
    let x = pw(cs) * w + Math.sign(cs) * r.cheek * Math.exp(-(((as + 0.35) / 0.45) ** 2)), y = pw(sn) * (top ? r.yt : r.yb);
    if (r.cup > 0 && !top) y += r.cup * r.yb * Math.exp(-((cs / 0.5) ** 2));
    if (r.lobes > 0 && top) { let b = 0; for (const c0 of [-1.05, -0.35, 0.35, 1.05]) b += Math.exp(-(((a2 - PI / 2 - c0) / 0.2) ** 2)); x *= 1 + r.lobes * b * 0.5; y *= 1 + r.lobes * b; }
    return { p: add(add(r.c, mul(side, x)), mul(up, y)), c: r.c, t, up };
  };
  const q = pt(s, a), e = 0.004, ds = sub(pt(s + e, a).p, pt(s - e, a).p), da = sub(pt(s, a + e).p, pt(s, a - e).p);
  let n = norm(cross(da, ds)); if (dot(n, sub(q.p, q.c)) < 0) n = mul(n, -1);
  if (!isFinite(n[0])) n = norm(sub(q.p, q.c));
  return { p: q.p, n, t: q.t, up: q.up };
}
export const angleOf = (u) => -PI / 2 + TAU * u;

// ------------------------------------------------------------------ the atlas: four 512 pages and their islands
// island: [x0, y0, x1, y1] in 0..1 of its page (y from the top of the canvas, which is v = 1), the chain, and the
// stretch of the chain it holds
export const ISLANDS = {
  trunk: { page: 'trunk', rect: [0, 0, 1, 1], chain: 'main', s: [0, HEAD_AT / (MAIN.length - 1)] },
  head: { page: 'head', rect: [0, 0, 0.75, 0.75], chain: 'main', s: [HEAD_AT / (MAIN.length - 1), 1] },
  jaw: { page: 'head', rect: [0, 0.75, 0.5, 1], chain: 'jaw', s: [0, 1] },
  // the ear is painted from its own UVs (front face u 0..0.5, back 0.5..1; v from the base to the tip)
  ear: { page: 'head', rect: [0.75, 0, 1, 0.5], flat: 'ear' },
  fore: { page: 'legs', rect: [0, 0, 0.42, 1], chain: 'fore', s: [0, 1] },
  hind: { page: 'legs', rect: [0.42, 0, 0.84, 1], chain: 'hind', s: [0, 1] },
  tail: { page: 'legs', rect: [0.84, 0, 1, 1], chain: 'tail', s: [0, 1] },
};
// a loft vertex's (u, v) on its page: u round the island's width, along its height (s0 at the bottom, v = y1)
export function uvOf(isl, s, u) {
  const [x0, y0, x1, y1] = isl.rect, k = (s - isl.s[0]) / (isl.s[1] - isl.s[0]);
  return [lerp(x0, x1, u), 1 - lerp(y1, y0, k)];
}
// the tuft sprites on the alpha page: cells [x0, y0, x1, y1] (canvas, y down; the tuft's root at the bottom)
export const TUFTS = {
  pale: [0, 0, 0.25, 0.5], pale2: [0.25, 0, 0.5, 0.5], dark: [0.5, 0, 0.75, 0.5], dark2: [0.75, 0, 1, 0.5],
  grey: [0, 0.5, 0.25, 1], grey2: [0.25, 0.5, 0.5, 1], tail: [0.5, 0.5, 0.75, 1], tip: [0.75, 0.5, 1, 1],
};

// ------------------------------------------------------------------ the coat as colour in the body's own space
// (sRGB 0..1). Everything a painter needs to know about a texel is where it is on the body at rest (p), which way it
// faces (n) and which part it is (part): so the saddle, the mask and the shading run on across every island's edge.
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
  grey: hex(0x80776c), agouti: hex(0xa99d8a), saddle: hex(0x2e2a27), cape: hex(0x45403b), pale: hex(0xe3d9c5), cream: hex(0xd2c3a6),
  tawny: hex(0xb49a76), black: hex(0x131110), amber: hex(0xe8a53a), mouth: hex(0x2a1315), tongue: hex(0x7e3d45), tooth: hex(0xf3eee2),
  earIn: hex(0xc8a596), gland: hex(0x1d1a19),
};
// soft distance to a segment, for painted marks and shadows
function segD(p, a, b) { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1e-9)); return Math.hypot(...sub(p, add(a, mul(ab, t)))); }
// the head's place along the main chain for a t along the head bone (through the rings' t), and back
const headS = (t) => { let k = 0; while (k < HEAD_T.length - 2 && HEAD_T[k + 1][0] < t) k++; const f = clamp((t - HEAD_T[k][0]) / (HEAD_T[k + 1][0] - HEAD_T[k][0])); return (HEAD_AT + k + f) / (MAIN.length - 1); };
const headT = (s) => { const k = clamp(s * (MAIN.length - 1) - HEAD_AT, 0, HEAD_T.length - 1), i = Math.min(Math.floor(k), HEAD_T.length - 2); return lerp(HEAD_T[i][0], HEAD_T[i + 1][0], k - i); };
// the eye: under the brow where the skull narrows to the stop, so it faces forward and out (it looks ahead); p on
// the surface, n the surface's normal there, d the way it looks (the normal turned halfway to the head's front)
const EYE = (() => { const q = surf(MAIN, headS(0.285), 0.5), fw = norm(sub(TL('head'), J('head'))); return { p: q.p, n: q.n, d: norm(add(q.n, mul(fw, 0.9))) }; })();
export { EYE, headS };
// p, n: the texel's place and normal at rest (left side: x >= 0; a painter folds the right side onto the left)
// s, a: the texel's place along its chain and round it (the face is painted by them)
export function coat(part, p, n, s = 0, a = 0) {
  const x = Math.abs(p[0]), q = [x, p[1], p[2]], up = n[1], sideK = Math.abs(n[0]);
  const nz = fbm(q, 18), nb = fbm(q, 7);
  let c = mix3(C.grey, C.agouti, 0.4 + 0.22 * nz + 0.15 * (nb - 0.5)), team = 0;
  const below = smooth((-up - 0.15) / 0.5);
  if (part === 'main' || part === 'ear') {
    // the cape and saddle: dark over the back from the withers to the tail, dipping in a V over each shoulder,
    // darkest along the spine (the mane ridge); ragged at its edge
    const z = p[2], edge = (nb - 0.5) * 0.25;
    const back = smooth((up - 0.25 + edge) / 0.35) * smooth((z + 0.33) / 0.06) * (1 - smooth((z - 0.2) / 0.08));
    const shoulderV = smooth((up + 0.15 + edge - 0.9 * Math.max(0, 0.12 - Math.abs(z - 0.08)) * 4) / 0.4) * smooth((0.17 - Math.abs(z - 0.07)) / 0.06);
    const sad = Math.max(back, 0.85 * shoulderV * (1 - smooth((p[1] - 0.5) / -0.1)));
    c = mix3(c, mix3(C.cape, C.saddle, smooth((up - 0.7) / 0.25)), clamp(sad));
    // the pale underside and throat, the pale ruff edge running up the neck behind the cheeks
    const throat = smooth((z - 0.1) / 0.06) * smooth((0.35 - up + edge) / 0.45);
    // (the ruff's edge wraps over the nape too, fainter on top: from above, a pale band between the head and the cape)
    const ruffEdge = smooth((z - 0.165) / 0.025) * (1 - smooth((z - 0.235) / 0.025)) * lerp(0.85, 0.55, smooth((up - 0.4) / 0.4));
    c = mix3(c, C.pale, clamp(Math.max(below * 0.95, throat, ruffEdge) * (0.85 + 0.15 * nz)));
    // the flank: a warm tawny wash along the lower ribs and thigh
    c = mix3(c, C.tawny, 0.35 * smooth((0.2 - Math.abs(up)) / 0.3) * smooth((0.05 - z) / 0.1));
  }
  if (part === 'head') {
    // the mask, in the head's own terms: t along the head, as round it (-PI/2 under the chin, 0 the side, PI/2 on top)
    const t = headT(s), as = Math.atan2(Math.sin(a), Math.abs(Math.cos(a)));
    c = mix3(mix3(C.grey, C.tawny, 0.45), C.agouti, nz * 0.4);
    // a dark bridge and forehead running back into the cape
    c = mix3(c, mix3(C.cape, C.saddle, smooth((0.25 - t) / 0.3)), smooth((as - (t < 0.3 ? 0.95 : 1.12)) / 0.25) * (1 - smooth((t - 0.88) / 0.06)) * 0.8);
    // pale muzzle sides and cheeks, pale brows over the eyes
    const muzzle = smooth((t - 0.36) / 0.06) * smooth((0.5 - as) / 0.2) * smooth((as + 1.0) / 0.15);
    const cheek = (1 - smooth((t - 0.36) / 0.06)) * smooth((0.2 - as) / 0.25) * smooth((as + 1.35) / 0.2);
    const brow = smooth((1 - Math.hypot((t - 0.2) / 0.06, (as - 0.8) / 0.2)) / 0.5);
    c = mix3(c, C.pale, clamp(Math.max(muzzle, cheek * 0.95, brow * 0.85) * (0.85 + 0.15 * nz)));
    // the eye's dark socket (the eye itself is a mesh), and a dark tear line from its front corner down the muzzle
    // (an almond: long along the head, short across it)
    const e = sub(q, EYE.p), fw = norm(sub(TL('head'), J('head'))), el = dot(e, fw), eD = Math.hypot(el * 0.75, Math.hypot(...sub(e, mul(fw, el))) * 1.25);
    c = mix3(c, C.saddle, smooth((0.02 - eD) / 0.006) * 0.92);
    const tear = as < 0.42 && as > -0.25 ? Math.abs(t - lerp(0.31, 0.43, clamp((0.38 - as) / 0.6))) / 0.014 : 9;
    c = mix3(c, C.saddle, smooth((1 - tear) / 0.5) * 0.7);
    // the lips: a dark line along the bottom of the muzzle, its corner pulling back and up under the eye
    const lipAs = t > 0.38 ? -1.08 : -1.08 + (0.38 - t) * 2.8, lip = Math.abs(as - lipAs);
    if (t > 0.24) c = mix3(c, C.black, smooth((0.1 - lip) / 0.035));
    // inside the lip (under the muzzle: hidden while the mouth is shut): the upper teeth (a canine near the front),
    // then the dark palate
    if (as < lipAs - 0.1 && t > 0.24) {
      c = mix3(C.mouth, C.black, 0.3);
      const fang = smooth((0.03 - Math.abs(t - 0.8)) / 0.01) * 0.12;
      if (t > 0.4 && as < lipAs - 0.38 && as > lipAs - 0.5 - fang) c = mix3(c, C.tooth, smooth((as - (lipAs - 0.46 - fang)) / 0.03));
    }
    // the nose pad: black, the whole blunt front
    c = mix3(c, C.black, smooth((t - 0.92) / 0.025) * smooth((as + 0.6) / 0.15));
  }
  if (part === 'jaw') {
    // the lower jaw: pale beneath, a black lip at the rim, the lower teeth inside it, then tongue and mouth
    const as = Math.atan2(Math.sin(a), Math.abs(Math.cos(a)));
    c = mix3(C.pale, C.cream, nz * 0.6);
    c = mix3(c, C.black, smooth((as - 0.05) / 0.1));
    if (as > 0.62 && s > 0.2) c = mix3(c, C.tooth, smooth((as - 0.64) / 0.05) * (1 - smooth((as - 0.92) / 0.05)));
    if (as >= 0.92) c = mix3(C.mouth, C.tongue, smooth((as - 1.1) / 0.15) * smooth((s - 0.2) / 0.2) * (1 - smooth((s - 0.7) / 0.1)));
    // (the tip of the lower jaw black all round, its end included: it shows under the nose while the mouth is shut)
    c = mix3(c, C.black, smooth((s - 0.72) / 0.08) * (as > 0.15 ? 1 : smooth((s - 0.84) / 0.06)));
  }
  if (part === 'fore' || part === 'hind') {
    // tawny legs fading from the body's grey above; a dark stripe down the front of the foreleg; pale insides;
    // pale paws with the dark gaps between the toes and dark claws
    const top = smooth((p[1] - 0.3) / 0.12), inner = smooth((-n[0] * Math.sign(p[0] || 1) - 0.1) / 0.4);
    c = mix3(mix3(C.tawny, C.agouti, 0.4 * nz), mix3(C.grey, C.cape, part === 'hind' ? 0.6 * smooth((up + 0.2) / 0.6) : 0.3), top);
    c = mix3(c, C.pale, clamp(inner * 0.8 + smooth((0.07 - p[1]) / 0.04) * 0.9));
    if (part === 'fore') c = mix3(c, C.cape, smooth((n[2] - 0.6) / 0.3) * smooth((p[1] - 0.12) / 0.04) * (1 - smooth((p[1] - 0.3) / 0.05)) * 0.8);
    if (part === 'hind') c = mix3(c, C.cape, smooth((-n[2] - 0.5) / 0.3) * smooth((p[1] - 0.06) / 0.03) * (1 - smooth((p[1] - 0.2) / 0.04)) * 0.7);
    if (p[1] < 0.045) {
      const toes = 0.5 + 0.5 * Math.cos((x - (part === 'fore' ? 0.06 : 0.055)) * TAU / 0.017);
      c = mix3(c, C.saddle, smooth((toes - 0.85) / 0.1) * smooth((0.04 - p[1]) / 0.01) * smooth((up + 0.2) / 0.4) * 0.8);
      c = mix3(c, C.black, smooth((n[2] - 0.6) / 0.2) * smooth((0.022 - p[1]) / 0.006));
    }
  }
  if (part === 'tail') {
    const tz = -p[2], tipK = smooth((tz - 0.43) / 0.04);
    c = mix3(mix3(C.grey, C.cape, smooth(up / 0.6)), C.pale, below * 0.8);
    c = mix3(c, C.gland, smooth((0.02 - segD(q, [0, 0.47, -0.27], [0, 0.45, -0.3])) / 0.01) * smooth(up / 0.4));
    c = mix3(c, C.saddle, tipK);
  }
  // painted form shading: dark below and light above, shadow in the armpits and groin, under the jaw and between
  // the shoulder's muscles and the ribs (the groove behind the shoulder blade), the crease in front of the thigh
  let sh = lerp(0.72, 1.07, smooth((up + 1) / 2));
  if (part === 'main') {
    sh *= 1 - 0.32 * smooth((0.05 - segD(q, [0.06, 0.29, 0.07], [0.05, 0.36, 0.02])) / 0.035);
    sh *= 1 - 0.3 * smooth((0.05 - segD(q, [0.06, 0.33, -0.16], [0.05, 0.42, -0.19])) / 0.03);
    sh *= 1 - 0.18 * smooth((0.025 - segD(q, [0.085, 0.5, 0.06], [0.085, 0.33, 0.035])) / 0.02);
    sh *= 1 - 0.25 * smooth((0.04 - segD(q, [0.03, 0.44, 0.27], [0.04, 0.47, 0.31])) / 0.03) * smooth(-up / 0.5);
  }
  if (part === 'fore') sh *= 1 - 0.25 * smooth((0.03 - segD(q, [0.07, 0.36, 0.13], [0.065, 0.3, 0.1])) / 0.02) * smooth(-n[2] / 0.5);
  if (part === 'head') sh *= 1 - 0.22 * smooth(-up / 0.6) * (1 - smooth((Math.abs(n[0]) - 0.8) / 0.2));
  c = mul(c, sh);
  // the mane's ridge: silver along the crest of the neck and withers (the tufts stand in it)
  if (part === 'main') c = mix3(c, mix3(C.agouti, C.pale, 0.35), smooth((up - 0.88) / 0.07) * smooth((p[2] + 0.04) / 0.04) * (1 - smooth((p[2] - 0.26) / 0.03)) * 0.75);
  // war paint in the owner's colour, in two broad daubed blocks: a saddle-cloth of paint over the shoulders and the
  // withers down to the upper arm, and a block on the croup (both seen from above and behind)
  if (part === 'main' || part === 'fore') {
    const z = p[2], y = p[1], rg = (fbm(q, 34) - 0.5) * 0.7 + (fbm(q, 9) - 0.5) * 0.3;
    const sh = Math.hypot((z - 0.08) / 0.058, Math.max(0, 0.42 - y) / 0.09);
    const cr = part === 'main' ? Math.hypot((z + 0.225) / 0.045, (1 - up) / 0.45) : 9;
    team = Math.max(smooth((1 + rg - sh) / 0.08) * smooth((y - 0.3) / 0.03), smooth((1 + rg - cr) / 0.08));
    // [beasts6] (30 Dec: still little of the owner's colour without the ring under it.) A broad painted stripe down the
    // spine from the withers over the croup to the root of the tail, out from under the saddle blanket, joins the blocks into one long mark, the first thing the game camera
    // sees of a running wolf; its edges daubed and broken like the blocks'
    if (part === 'main') team = Math.max(team, smooth((0.36 + 0.25 * rg - (1 - up)) / 0.06) * smooth((z + 0.44) / 0.04) * (1 - smooth((z - 0.1) / 0.03)));
  }
  return { c: c.map((v) => clamp(v)), team: clamp(team), sideK };
}
// fur flow on the body at rest: the way the hair lies (from the nose back over the head and neck, back and down the
// trunk's sides, down the legs, out along the tail)
export function flow(part, p, n, t) {
  const down = norm(sub([0, -1, 0], mul(n, -n[1])));
  if (part === 'fore' || part === 'hind') return norm(add(t, mul(down, 0.2)));
  if (part === 'tail' || part === 'ear') return t;
  return norm(add(mul(t, -1), mul(down, part === 'main' ? 0.55 * smooth((Math.abs(n[0]) - 0.2) / 0.5) : 0.25)));
}

// ------------------------------------------------------------------ the painters
// Each page: a grid of the body's place and normal over every island (G x G samples per island, then bilinear),
// the coat per pixel, then fur clumps on top as overlapping strokes along the flow (a dark root and a light tip,
// big enough to read at 64 px, and finer strands over them), drawn from downstream to upstream so each clump's tip
// lies over the root of the one behind it, as hair does. All self-contained: painters run on the page or in a worker.
function islandField(isl, W, H, G = 96) {
  if (isl.flat) {
    const [x0, y0, x1, y1] = isl.rect;
    return { flat: isl.flat, part: isl.flat, px0: Math.round(x0 * W), py0: Math.round(y0 * H), px1: Math.round(x1 * W), py1: Math.round(y1 * H) };
  }
  const ch = CHAINS[isl.chain], part = isl.chain === 'main' ? (isl.page === 'head' ? 'head' : 'main') : isl.chain;
  const grid = [];
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
    const s = lerp(isl.s[0], isl.s[1], j / G), u = i / G, q = surf(ch, s, angleOf(u));
    grid.push(q);
  }
  const [x0, y0, x1, y1] = isl.rect, px0 = Math.round(x0 * W), py0 = Math.round(y0 * H), px1 = Math.round(x1 * W), py1 = Math.round(y1 * H);
  // at(px, py): the body's place for a pixel of this island (rows: the island's bottom is s0)
  const at = (px, py) => {
    const fu = clamp((px + 0.5 - px0) / (px1 - px0)) * G, fv = clamp((py1 - py - 0.5) / (py1 - py0)) * G;
    const i = Math.min(G - 1, Math.floor(fu)), j = Math.min(G - 1, Math.floor(fv)), a = fu - i, b = fv - j;
    const g00 = grid[j * (G + 1) + i], g10 = grid[j * (G + 1) + i + 1], g01 = grid[(j + 1) * (G + 1) + i], g11 = grid[(j + 1) * (G + 1) + i + 1];
    const L = (k) => mix3(mix3(g00[k], g10[k], a), mix3(g01[k], g11[k], a), b);
    return { p: L('p'), n: norm(L('n')), t: norm(L('t')), s: lerp(isl.s[0], isl.s[1], fv / G), a: angleOf(fu / G) };
  };
  return { part, px0, py0, px1, py1, at, s0: isl.s[0], s1: isl.s[1] };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; }; }
const CACHE = {};
function paintPage(ctx, S, page, out) {
  const key = page + S, hit = CACHE[key];
  if (hit) { ctx.putImageData(hit.img, 0, 0); if (out) out.team = hit.team; return; }
  const isls = Object.values(ISLANDS).filter((i) => i.page === page).map((i) => islandField(i, S, S));
  const img = ctx.createImageData(S, S), D = img.data, team = new Float32Array(S * S);
  for (const F of isls) for (let y = F.py0; y < F.py1; y++) for (let x = F.px0; x < F.px1; x++) {
    const k = (y * S + x) * 4;
    if (F.flat) { const c = earPaint((x + 0.5 - F.px0) / (F.px1 - F.px0), (F.py1 - y - 0.5) / (F.py1 - F.py0)); D[k] = c[0] * 255; D[k + 1] = c[1] * 255; D[k + 2] = c[2] * 255; D[k + 3] = 255; continue; }
    const q = F.at(x, y), r = coat(F.part, q.p, q.n, q.s, q.a);
    D[k] = r.c[0] * 255; D[k + 1] = r.c[1] * 255; D[k + 2] = r.c[2] * 255; D[k + 3] = 255; team[y * S + x] = r.team;
  }
  ctx.putImageData(img, 0, 0);
  // fur clumps: in pixels, scaled so that a clump is the same size in tiles everywhere on the body
  for (const F of isls) {
    if (F.flat) continue;
    const R = rng(page.length * 977 + F.px0 * 13 + F.py0), list = [], w = F.px1 - F.px0, h = F.py1 - F.py0;
    const ppt = (q, dir) => {   // pixels per tile along a body direction at q: from the neighbouring texels
      const e = 2, qa = F.at(Math.min(F.px1 - 1, q.x + e), q.y), qb = F.at(q.x, Math.max(F.py0, q.y - e));
      return { u: e / Math.max(1e-4, Math.hypot(...sub(qa.p, q.p))), v: e / Math.max(1e-4, Math.hypot(...sub(qb.p, q.p))), du: norm(sub(qa.p, q.p)), dv: norm(sub(qb.p, q.p)) };
    };
    const area = w * h, big = Math.round(area / 700), small = Math.round(area / 110);
    for (let i = 0; i < big + small; i++) {
      const x = F.px0 + R() * w, y = F.py0 + R() * h, q = F.at(x, y); q.x = Math.floor(x); q.y = Math.floor(y);
      const fl = flow(F.part, q.p, q.n, q.t), sc = ppt(q), fx = dot(fl, sc.du) * sc.u, fy = -dot(fl, sc.dv) * sc.v;
      const isBig = i < big, lenT = isBig ? 0.045 + R() * 0.035 : 0.018 + R() * 0.018, L = Math.hypot(fx, fy) || 1;
      const k = (Math.floor(y) * S + Math.floor(x)) * 4, sat = Math.max(D[k], D[k + 1], D[k + 2]) - Math.min(D[k], D[k + 1], D[k + 2]);
      // no hair grows from an accent (the eye, the nose, the lips, the mouth): it would drag its colour downstream
      if ((F.part === 'head' || F.part === 'jaw') && (sat > 60 || D[k] + D[k + 1] + D[k + 2] < 120)) continue;
      list.push({ x, y, dx: fx / L, dy: fy / L, len: lenT * L, wid: lenT * (isBig ? 0.3 : 0.2) * Math.min(sc.u, sc.v), big: isBig, col: [D[k], D[k + 1], D[k + 2]], up: q.n[1], ord: dot(q.p, mul(fl, -1)) + (isBig ? -5 : 0) });
    }
    // big clumps first, each set from downstream to upstream
    list.sort((a, b) => a.ord - b.ord);
    ctx.save(); ctx.beginPath(); ctx.rect(F.px0, F.py0, w, h); ctx.clip();
    // each clump a brush of fine strands sharing one gradient (dark root, light tip), slightly converging to the tip
    for (const s of list) {
      const ex = s.x + s.dx * s.len, ey = s.y + s.dy * s.len, nx = -s.dy, ny = s.dx;
      const g = ctx.createLinearGradient(s.x, s.y, ex, ey), kr = s.big ? 0.7 : 0.8, kt = s.big ? 1.2 : 1.12 + 0.06 * s.up;
      const cs = (k) => 'rgb(' + s.col.map((v) => Math.round(clamp(v * k, 0, 255))).join(',') + ')';
      g.addColorStop(0, cs(kr)); g.addColorStop(0.5, cs(1.0)); g.addColorStop(1, cs(kt));
      ctx.strokeStyle = g; ctx.lineCap = 'round'; ctx.globalAlpha = s.big ? 0.75 : 0.6;
      const nS = s.big ? 7 : 3, bend = (R() - 0.5) * 0.25 * s.len;
      for (let k = 0; k < nS; k++) {
        const o = (k / Math.max(1, nS - 1) - 0.5) * s.wid * 2, lk = 0.75 + 0.25 * R();
        const x0 = s.x + nx * o, y0 = s.y + ny * o, x1 = s.x + s.dx * s.len * lk + nx * o * 0.35, y1 = s.y + s.dy * s.len * lk + ny * o * 0.35;
        ctx.lineWidth = Math.max(0.8, s.wid * (s.big ? 0.32 : 0.5));
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + nx * bend, (y0 + y1) / 2 + ny * bend, x1, y1); ctx.stroke();
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // the accents and the war paint are laid again over the strokes, crisp: eye, nose, lips, teeth, mouth (where the
  // coat is far from its fur colour) and the paint (light, so the owner's colour shows at full strength)
  const top = ctx.getImageData(0, 0, S, S), T = top.data;
  for (const F of isls) for (let y = F.py0; y < F.py1; y++) for (let x = F.px0; x < F.px1; x++) {
    const i = y * S + x, k = i * 4;
    if (team[i] > 0.01) { const l = 0.78 + 0.22 * (T[k] + T[k + 1] + T[k + 2]) / 765; for (let c = 0; c < 3; c++) T[k + c] = lerp(T[k + c], 255 * l, team[i]); }
    if (F.part === 'head' || F.part === 'jaw') {
      const r0 = D[k], g0 = D[k + 1], b0 = D[k + 2], sat = Math.max(r0, g0, b0) - Math.min(r0, g0, b0), lum = (r0 + g0 + b0) / 3;
      if (lum < 40 || sat > 70 || lum > 228) for (let c = 0; c < 3; c++) T[k + c] = D[k + c];
    }
  }
  ctx.putImageData(top, 0, 0);
  CACHE[key] = { img: top, team };
  if (out) out.team = team;
}
// the ear from its own UVs: u 0..0.5 the front (inside: pale pink skin under pale hair, the rim dark), 0.5..1 the
// back (grey going dark to the rim and tip); v from the base to the tip
function earPaint(u, v) {
  const front = u < 0.5, w = front ? u * 2 : (u - 0.5) * 2, edge = Math.abs(w * 2 - 1), hair = vnoise(w * 26, v * 5, front ? 1 : 2);
  let c = front ? mix3(C.earIn, C.pale, clamp(0.35 + 0.6 * hair * (1 - v * 0.6))) : mix3(mix3(C.grey, C.agouti, hair * 0.6), C.cape, 0.3 + 0.5 * v);
  c = mix3(c, C.saddle, clamp(smooth((edge - (front ? 0.72 : 0.6)) / 0.2) + smooth((v - 0.8) / 0.15)) * (front ? 0.85 : 1));
  if (front) c = mul(c, lerp(0.75, 1, smooth(v / 0.5)));
  return c.map((x) => clamp(x));
}
export function paintAlbedo(page) { return (ctx, S) => paintPage(ctx, S, page); }
export function paintTeam(page) {
  return (ctx, S) => {
    const tmp = { team: null };
    // the mask comes with the coat (painted once a page and kept: the albedo's painter usually ran first)
    const scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : Object.assign(document.createElement('canvas'), { width: S, height: S });
    paintPage(scratch.getContext('2d'), S, page, tmp);
    const img = ctx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { const v = tmp.team[i] * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  };
}
// the tufts: broad clumps of many fine strands fanning from a wide root (the bottom of the cell) to a ragged rounded
// tip, in neutral light tones (each card is tinted with the coat's colour where it grows), dark at the root so the
// clump sits in the coat; 'tip' ends dark (the tail's tip)
export function paintTufts(ctx, S) {
  ctx.clearRect(0, 0, S, S);
  const R = rng(4242), grey = (v) => 'rgb(' + [v, v * 0.97, v * 0.92].map((x) => Math.round(clamp(x) * 255)).join(',') + ')';
  for (const [name, [x0, y0, x1, y1]] of Object.entries(TUFTS)) {
    const X0 = x0 * S, Y0 = y0 * S, W = (x1 - x0) * S, H = (y1 - y0) * S, dark = name === 'tip', slim = /2$/.test(name);
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 110; i++) {
      // root spread over the bottom, fanning out; the clump's outline an ogive (longest in the middle)
      const r = R() * 2 - 1, spread = slim ? 0.32 : 0.42, bx = X0 + W * (0.5 + r * spread * 0.8), by = Y0 + H * (0.97 - R() * 0.12);
      const lenK = Math.sqrt(1 - r * r * 0.8) * (0.62 + 0.36 * R()) * (layer ? 0.9 : 1), tx = X0 + W * (0.5 + r * spread + (R() - 0.5) * 0.06), ty = by - H * 0.95 * lenK;
      const g = ctx.createLinearGradient(bx, by, tx, ty), lv = layer ? 0.92 : 0.7;
      g.addColorStop(0, grey(lv * 0.7)); g.addColorStop(0.45, grey(lv * 0.9)); g.addColorStop(1, dark ? grey(0.12) : grey(lv * 1.08));
      ctx.strokeStyle = g; ctx.lineWidth = W * (0.02 + 0.03 * R()); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(lerp(bx, tx, 0.5) + r * W * 0.05, lerp(by, ty, 0.55), tx, ty); ctx.stroke();
    }
  }
}
// the layers' names (unique across all models)
export const layerName = (page) => 'wolf.' + page;
