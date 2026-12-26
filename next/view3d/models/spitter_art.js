// The Bog Spitter's shape and its painted skin (view3d/DESIGN.md section 9, outline S of view3d/anim/toad_outline.html:
// a great marsh toad drawn for plan view, the old hunched toad with great glands, brow horns, a gourd of acid and a
// keeper's cloth). A library module of models/spitter.js, like behemoth_art.js for the Behemoth: the painters live
// here so the page's cache of painted layers is renewed whenever any of this changes.
//
// The skin is chains of rings in rest model space (tiles, y up, facing +z) on the toad rig's rest skeleton: S(s, a)
// runs s 0..1 along a chain and a round it from the underside (a = -PI/2) through the left side (+x) and the top;
// the same function gives the loft's vertices and the painters' map from a texel back to its place on the body.
// The skin is wet and warty: big warts are relief in the mesh, the many small ones are painted with their height;
// its colours are a bog's (olive and umber blotched dark on the back, a cream belly speckled dark, ochre glands).
// The owner's colour is only on the gear (the cloth, the straps, the gourd's lashing), never on the skin.
import * as QUAD from '../anim/quadruped.js';

const P = QUAD.PRESETS.toad, SK = QUAD.skeleton(P), BONE = {};
for (const b of SK.bones) BONE[b.name] = b;
const PI = Math.PI, TAU = 2 * PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const J = (n) => BONE[n].head, TL = (n) => BONE[n].tail, mid = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export { BONE, SK };

// ------------------------------------------------------------------ the chains
// A ring's profile (o): wt the half width at the top; n / nb the squareness of the top / bottom half.
const R = (c, rx, yt, yb = yt, o = {}) => Object.assign({ c, rx, yt, yb, wt: rx, n: 2, nb: 2 }, o);
// the head is drawn heroically, 1.22 times about its joint (positions; its widths are given as drawn)
export const HK = 1.22;
const H0 = J('head'), hs = (x, y, z) => [x * HK, H0[1] + (y - H0[1]) * HK, H0[2] + (z - H0[2]) * HK];
const HU = 0.07;   // the hump, toward the back and a little off the middle
// the body: rump, a hump over the hips, the widest just behind the middle, a notch behind the glands, then the head as
// wide as the body at the jaw hinge, flat-topped, rounding to a blunt snout
const BODY = [
  R([0, 0.2, -0.274], 0.002, 0.002, 0.002), R([0, 0.2, -0.258], 0.1, 0.05, 0.06), R([0.01, 0.21, -0.21], 0.18, 0.09 + HU * 0.7, 0.11, { nb: 2.4 }),
  R([0.02, 0.235, -0.13], 0.235, 0.13 + HU, 0.15, { nb: 2.6 }), R([0.015, 0.25, -0.04], 0.24, 0.105 + HU, 0.17, { nb: 2.6 }),
  R([0, 0.26, 0.05], 0.21, 0.1 + HU * 0.4, 0.15, { nb: 2.4 }), R([0, 0.27, 0.12], 0.175, 0.085, 0.12),
];
export const HEAD_AT = BODY.length;
const HEAD = [
  R(hs(0, 0.285, 0.19), 0.24, 0.08, 0.06, { n: 2.4, nb: 2.8 }), R(hs(0, 0.28, 0.25), 0.245, 0.065, 0.035, { n: 2.6, nb: 3 }), R(hs(0, 0.268, 0.32), 0.2, 0.052, 0.028, { n: 2.6, nb: 3 }),
  R(hs(0, 0.257, 0.375), 0.13, 0.038, 0.02, { n: 2.4, nb: 2.6 }), R(hs(0, 0.252, 0.398), 0.06, 0.02, 0.015, { n: 2.4 }), R(hs(0, 0.25, 0.403), 0.002, 0.002, 0.002),
];
const MAIN = [...BODY, ...HEAD];
// the lower jaw: as wide as the head and thin, its lip hard
const JH = J('jaw'), JT = TL('jaw'), js = (k, y) => [0, (JH[1] + (JT[1] - JH[1]) * k + y - H0[1]) * HK + H0[1], H0[2] + (JH[2] + (JT[2] - JH[2]) * k - H0[2]) * HK];
// (raised to close against the head's underside at rest: the rig's jaw bone hangs below the drawn head)
const JAW = [R(js(0.05, 0.03), 0.215, 0.022, 0.03, { nb: 2.6 }), R(js(0.5, 0.058), 0.19, 0.018, 0.026, { nb: 2.6 }), R(js(0.88, 0.075), 0.1, 0.012, 0.015), R(js(0.97, 0.075), 0.03, 0.006, 0.006), R(js(0.99, 0.075), 0.002, 0.002, 0.002)];
// the throat sac (on the throat bone, which swells it): slack and wrinkled under the chin at rest
const T0 = J('throat'), SAC = 0.085;
// (its top inside the jaw, so it is one with the chin and only its belly shows, swelling out to the sides and down)
const TY = T0[1] + 0.05;
const THROAT = [R([0, TY, T0[2] - SAC * 1.0], 0.002, 0.002), R([0, TY - 0.004, T0[2] - SAC * 0.6], SAC * 1.1, SAC * 0.4, SAC * 0.3), R([0, TY - 0.008, T0[2]], SAC * 1.45, SAC * 0.45, SAC * 0.42),
  R([0, TY - 0.004, T0[2] + SAC * 0.6], SAC * 1.0, SAC * 0.4, SAC * 0.3), R([0, TY, T0[2] + SAC * 1.0], 0.002, 0.002)];
// the legs (left; the right is the mirror). Fore: from inside the shoulder out to the high elbow, down to the wrist,
// the hand turned in, four short fingers painted on it. Hind: the great thigh out to the knee, the shank back along
// the flank, the long foot forward with the toes spread (the webbing between them is the foot's flat end)
const FORE = [R(add(J('humL'), [-0.05, 0.02, 0]), 0.07, 0.07), R(J('humL'), 0.065, 0.06), R(mid(J('humL'), J('radL'), 0.55), 0.058, 0.05), R(J('radL'), 0.05, 0.045),
  R(mid(J('radL'), J('metaFL'), 0.6), 0.042, 0.04), R(J('metaFL'), 0.038, 0.03), R(mid(J('toeFL'), TL('toeFL'), 0.1), 0.05, 0.012, 0.01), R(mid(J('toeFL'), TL('toeFL'), 0.8), 0.055, 0.009, 0.007), R(TL('toeFL'), 0.002, 0.002)];
const HIND = [R(add(J('femL'), [-0.04, 0.02, 0]), 0.09, 0.09), R(mid(J('femL'), J('tibL'), 0.35), 0.088, 0.08, 0.075), R(mid(J('femL'), J('tibL'), 0.8), 0.07, 0.065), R(J('tibL'), 0.055, 0.05),
  R(mid(J('tibL'), J('metaHL'), 0.5), 0.058, 0.05), R(mid(J('tibL'), J('metaHL'), 0.92), 0.035, 0.03), R(J('metaHL'), 0.032, 0.022, 0.015), R(J('toeHL'), 0.045, 0.012, 0.009),
  R(mid(J('toeHL'), TL('toeHL'), 0.6), 0.068, 0.008, 0.006), R(mid(J('toeHL'), TL('toeHL'), 0.95), 0.08, 0.006, 0.005), R(add(TL('toeHL'), [0, 0, 0.005]), 0.002, 0.002)];
// the eyes: raised in mounds on the outline of the head, gold irises with a level pupil; EYE is the left one
const E0 = J('eyeL');
export const EYE = { p: [0.18, 0.345, hs(0, 0, E0[2])[2]], r: 0.038 };
const MOUND = [R(add(EYE.p, [-0.014, -0.05, -0.05]), 0.002, 0.002), R(add(EYE.p, [-0.008, -0.03, -0.034]), 0.05, 0.035), R(add(EYE.p, [-0.002, -0.016, 0]), 0.052, 0.034), R(add(EYE.p, [0, -0.022, 0.032]), 0.044, 0.026), R(add(EYE.p, [-0.006, -0.04, 0.05]), 0.002, 0.002)];
// the parotoid gland: a long swelling from behind the eye back over the shoulder; the brow horn: a short hooked
// spine of horn over the eye
const G0 = add(EYE.p, [0.0, -0.04, -0.05]);
const GLAND = [R(G0, 0.002, 0.002), R(add(G0, [0.008, -0.004, -0.03]), 0.036, 0.03), R(add(G0, [0.016, -0.012, -0.08]), 0.042, 0.032), R(add(G0, [0.02, -0.026, -0.13]), 0.03, 0.022), R(add(G0, [0.02, -0.034, -0.16]), 0.002, 0.002)];
const HORN = [R(add(EYE.p, [-0.014, 0.014, -0.034]), 0.024, 0.02), R(add(EYE.p, [0.002, 0.05, -0.07]), 0.013, 0.011), R(add(EYE.p, [0.014, 0.072, -0.11]), 0.002, 0.002)];
export const CHAINS = { main: MAIN, jaw: JAW, throat: THROAT, fore: FORE, hind: HIND, mound: MOUND, gland: GLAND, horn: HORN };
// the mouth: where the glob leaves (head space at rest)
export const MOUTH = hs(0, 0.245, 0.4);

// ------------------------------------------------------------------ the surface of a chain
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function ringAt(rings, s) {
  const n = rings.length, x = clamp(s) * (n - 1), i = Math.min(Math.floor(x), n - 2), t = x - i;
  const A = rings[Math.max(i - 1, 0)], B = rings[i], C = rings[i + 1], D = rings[Math.min(i + 2, n - 1)];
  const c = [0, 1, 2].map((k) => cr(A.c[k], B.c[k], C.c[k], D.c[k], t));
  const f = (k) => Math.max(0.001, cr(A[k], B[k], C[k], D[k], t)), g = (k) => cr(A[k], B[k], C[k], D[k], t);
  return { c, rx: f('rx'), yt: f('yt'), yb: f('yb'), wt: f('wt'), n: Math.max(1.5, g('n')), nb: Math.max(1.5, g('nb')) };
}
export function surf(rings, s, a) {
  const pt = (s2, a2) => {
    const r = ringAt(rings, s2), e = 0.002, r0 = ringAt(rings, s2 - e), r1 = ringAt(rings, s2 + e);
    let t = norm(sub(r1.c, r0.c)); if (!isFinite(t[0])) t = [0, 0, 1];
    // (the ring's side is the model's +x, unless the chain runs sideways: then it is the way the chain turns from +z)
    let side = Math.abs(t[0]) > 0.7 ? [0, 0, -Math.sign(t[0])] : [1, 0, 0];
    side = norm(sub(side, mul(t, dot(side, t))));
    let up = norm(cross(t, side)); if (up[1] < 0) { up = mul(up, -1); side = mul(side, -1); }
    const sn = Math.sin(a2), cs = Math.cos(a2), top = sn > 0, ex = top ? r.n : r.nb, w = top ? lerp(r.rx, r.wt, sn) : r.rx;
    const pw = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / ex);
    return { p: add(add(r.c, mul(side, pw(cs) * w)), mul(up, pw(sn) * (top ? r.yt : r.yb))), c: r.c };
  };
  const q = pt(s, a), e = 0.004, ds = sub(pt(s + e, a).p, pt(s - e, a).p), da = sub(pt(s, a + e).p, pt(s, a - e).p);
  let n = norm(cross(da, ds)); if (dot(n, sub(q.p, q.c)) < 0) n = mul(n, -1);
  if (!isFinite(n[0])) n = norm(sub(q.p, q.c));
  return { p: q.p, n };
}
export const angleOf = (u) => -PI / 2 + TAU * u;

// ------------------------------------------------------------------ warts
// Warts in cells: each cell of size W holds one wart at a hashed place, its size hashed too. wart(p) gives the
// nearest wart's height (0..1, a rounded cap) and which wart it is. BIG: the few large ones on the back and the hump,
// which are relief in the mesh; the small ones are only painted with their height.
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function wart(p, W, sz, seed) {
  const gx = Math.floor(p[0] / W), gy = Math.floor(p[1] / W), gz = Math.floor(p[2] / W);
  let best = 0, id = 0, d1 = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const cx = gx + i, cy = gy + j, cz = gz + k, h = hash3(cx + seed, cy, cz), r = W * sz * (0.45 + 0.55 * hash3(cx, cy + seed, cz + 3));
    const c = [(cx + hash3(cx, cy, cz + seed)) * W, (cy + hash3(cx + 5, cy + seed, cz)) * W, (cz + h) * W], d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    if (d < d1) d1 = d;
    const v = d < r ? Math.sqrt(1 - (d / r) ** 2) : 0;
    if (v > best) { best = v; id = hash3(cx, cy, cz + 9); }
  }
  return { h: best, id, d1 };
}
// the big warts: on the back above the flanks only (n[1] > 0.2), thickest on the hump
export function bigWart(p, n) {
  if (n[1] < 0.15) return 0;
  const w = wart(p, 0.06, 0.55, 11), on = smooth((n[1] - 0.15) / 0.3) * (p[2] < 0.16 ? 1 : 0.4);
  return w.h * on;
}
export const RELIEF = { main: 0.016, fore: 0, hind: 0.008 };

// ------------------------------------------------------------------ islands on the pages (rect: x0, y0, x1, y1)
const sHead = HEAD_AT / (MAIN.length - 1) - 0.02;
export const ISLANDS = {
  trunk: { page: 'body', rect: [0, 0, 1, 0.56], chain: 'main', s: [0, sHead] },
  fore: { page: 'body', rect: [0, 0.56, 0.4, 1], chain: 'fore', s: [0, 1] },
  hind: { page: 'body', rect: [0.4, 0.56, 1, 1], chain: 'hind', s: [0, 1] },
  head: { page: 'head', rect: [0, 0, 1, 0.5], chain: 'main', s: [sHead, 1] },
  jaw: { page: 'head', rect: [0, 0.5, 0.5, 0.7], chain: 'jaw', s: [0, 1] },
  throat: { page: 'head', rect: [0.5, 0.5, 1, 0.75], chain: 'throat', s: [0, 1] },
  mound: { page: 'head', rect: [0, 0.7, 0.25, 1], chain: 'mound', s: [0, 1] },
  gland: { page: 'head', rect: [0.25, 0.7, 0.65, 1], chain: 'gland', s: [0, 1] },
  horn: { page: 'head', rect: [0.65, 0.75, 1, 1], chain: 'horn', s: [0, 1] },
};
export function uvOf(isl, s, u) {
  const [x0, y0, x1, y1] = isl.rect, k = (s - isl.s[0]) / (isl.s[1] - isl.s[0]);
  return [lerp(x0, x1, u), 1 - lerp(y1, y0, k)];
}
export const layerName = (page) => 'spitter.' + page;
export const PAGES = ['body', 'head'];

// ------------------------------------------------------------------ colour in the body's own space
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm = (p, f) => 0.5 * vnoise(p[0] * f, p[1] * f, p[2] * f) + 0.3 * vnoise(p[0] * f * 2.1 + 7, p[1] * f * 2.1, p[2] * f * 2.1) + 0.2 * vnoise(p[0] * f * 4.3, p[1] * f * 4.3 + 3, p[2] * f * 4.3);
const hex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const C = {
  back: hex(0x5d6237), backLt: hex(0x7e7a45), umber: hex(0x4a3a24), blotch: hex(0x2a2a17), flank: hex(0x7a6c44),
  belly: hex(0xcdbf94), bellyDk: hex(0x9c8e63), speck: hex(0x3a3324), gland: hex(0x9a7a3c), glandLt: hex(0xc29a4a), pore: hex(0x2c2214),
  wartTip: hex(0xb79c5a), wartRim: hex(0x2f2c18), lip: hex(0x3c3520), lipLt: hex(0xa08c5c), horn: hex(0x3a2e1e), hornLt: hex(0x8a7650),
  mouth: hex(0x6e3a2a), sac: hex(0xd4c49a), sacDk: hex(0x8a7a52), fey: hex(0x9fd16a),
};
// part: main (the trunk), head, jaw, throat, fore, hind, mound, gland, horn. Returns the sRGB colour and a height for
// the bump (0.5 flat).
export function skin(part, p, n, s = 0, a = 0) {
  const up = n[1], nz = fbm(p, 16), nb = fbm(p, 5), q = [Math.abs(p[0]), p[1], p[2]];
  // the back's ground: olive over umber in patches, blotched dark in rounded patches ringed lighter (a toad's
  // pattern), fading to the flank's ochre and the belly's cream below the lateral line
  let c = mix3(C.back, C.umber, smooth((fbm(p, 4) - 0.45) / 0.25) * 0.6);
  c = mix3(c, C.backLt, 0.35 * smooth((nb - 0.55) / 0.2));
  const bl = fbm([p[0] * 1.3 + 4, p[1], p[2] * 1.1], 7);
  if (bl > 0.6) c = mix3(c, C.blotch, 0.75 * smooth((bl - 0.6) / 0.06)); else if (bl > 0.55) c = mix3(c, C.backLt, 0.35 * smooth((bl - 0.55) / 0.05));
  // the lateral line: a pale stripe low on the flank where the back meets the belly (broken)
  const lat = Math.exp(-(((up + 0.05) / 0.1) ** 2)) * smooth((fbm(p, 12) - 0.35) / 0.1);
  c = mix3(c, C.flank, 0.55 * lat);
  const belly = smooth((-up - 0.1) / 0.3);
  c = mix3(c, mix3(C.belly, C.bellyDk, 0.4 * nz), belly);
  // the belly's dark speckles
  if (belly > 0.3 && fbm(p, 60) > 0.66) c = mix3(c, C.speck, 0.6 * belly);
  let h = 0.5 + 0.06 * (nz - 0.5) * (1 - belly);
  // warts: the many small ones painted (a pale tip, a dark rim), with their height; fewer and smaller on the belly
  if (part !== 'horn' && part !== 'throat') {
    const wsz = part === 'fore' || part === 'hind' ? 0.6 : 0.75, w = wart(p, part === 'head' || part === 'jaw' ? 0.02 : 0.026, wsz * (1 - 0.6 * belly), 3);
    // (most warts the skin's own colour, a little lighter on top and shadowed at the foot; one in five pale-tipped)
    if (w.h > 0) { const pale = w.id > 0.8 ? 0.55 : 0.12; c = mix3(c, mix3(C.wartTip, C.backLt, w.id), pale * w.h * w.h); if (w.h < 0.35) c = mix3(c, C.wartRim, 0.25 * (1 - belly)); h += 0.4 * w.h * (1 - 0.6 * belly); }
    // the big warts (relief in the mesh): a light cap and a dark ring at the foot
    const bw = part === 'main' ? bigWart(p, n) : 0;
    if (bw > 0) { c = mix3(c, bw > 0.45 ? mix3(C.wartTip, C.backLt, 0.4) : C.wartRim, bw > 0.45 ? 0.6 : 0.4); h += 0.25 * bw; }
    // a few fey warts on the back glow faintly green at the tip (the Court's beasts are not wholly animal)
    if (part === 'main' && up > 0.4 && w.h > 0.6 && w.id > 0.93) c = mix3(c, C.fey, 0.7);
  }
  if (part === 'head') {
    // the head: the snout's tip and the lip line dark, the upper lip pale along its edge; a dark mask from the
    // nostril through the eye to the gland
    const z = p[2], lipY = 0.27 + (z - 0.28) * -0.1;
    const lipK = Math.exp(-(((p[1] - (MOUTH[1] + 0.012 + 0.02 * smooth((0.38 - z) / 0.2))) / 0.006) ** 2)) * smooth((-up + 0.35) / 0.4);
    c = mix3(c, C.lip, 0.85 * lipK); h -= 0.25 * lipK;
    c = mix3(c, C.lipLt, 0.35 * Math.exp(-(((p[1] - (MOUTH[1] + 0.025 + 0.02 * smooth((0.38 - z) / 0.2))) / 0.008) ** 2)) * (1 - lipK));
    const mask = Math.exp(-(((q[0] - 0.12 + (z - 0.3) * 0.4) / 0.04) ** 2)) * smooth((0.5 - up) / 0.4) * smooth((z - 0.15) / 0.05);
    c = mix3(c, C.blotch, 0.45 * mask);
    // the nostrils: two small slits near the snout's top
    const ns = Math.hypot(q[0] - 0.045, (p[1] - (MOUTH[1] + 0.055)) * 1.6, z - (MOUTH[2] - 0.035));
    if (ns < 0.01) { c = mix3(c, C.pore, 0.9); h -= 0.35; }
    void lipY;
  }
  if (part === 'jaw') { c = mix3(c, mix3(C.belly, C.bellyDk, nz), smooth((-up + 0.2) / 0.4)); const rim = smooth((s - 0.1) / 0.1) * smooth((up - 0.5) / 0.3); c = mix3(c, C.lip, 0.8 * rim); }
  if (part === 'throat') {
    // the sac: cream skin, loose and wrinkled across (the wrinkles smooth out as it swells: painted at rest)
    c = mix3(C.sac, C.sacDk, 0.3 * nz + 0.3 * smooth((up - 0.3) / 0.4));
    const wr = Math.sin(p[2] * 260 + fbm(p, 20) * 6);
    if (wr > 0.6) { c = mix3(c, C.sacDk, 0.35); h -= 0.12; }
  }
  if (part === 'gland') {
    // the parotoid gland: ochre and swollen, pitted with pores, its top pale and wet
    c = mix3(mix3(C.gland, C.umber, 0.5), mix3(C.gland, C.back, 0.3), smooth((up - 0.3) / 0.5) * 0.6 + 0.15 * nz);
    if (fbm(p, 90) > 0.68) { c = mix3(c, C.pore, 0.7); h -= 0.3; }
    h += 0.1;
  }
  if (part === 'mound') { c = mix3(c, C.blotch, 0.3); if (Math.sin(Math.atan2(p[1] - EYE.p[1], q[2] - EYE.p[2]) * 9 + nb * 4) > 0.75) { c = mix3(c, C.wartRim, 0.4); h -= 0.15; } }
  if (part === 'horn') { c = mix3(C.horn, C.hornLt, smooth((s - 0.2) / 0.7) * 0.7 + 0.15 * nz); if (Math.sin(s * 40 + nb * 3) > 0.7) c = mul(c, 0.8); }
  if (part === 'fore' || part === 'hind') {
    // the legs barred dark across (a toad's leg bands); the hands and feet paler below with dark tips to the fingers
    const bar = Math.sin((part === 'hind' ? s * 22 : s * 16) + nb * 3);
    if (bar > 0.55 && up > -0.2) c = mix3(c, C.blotch, 0.5);
    const tip = part === 'hind' ? smooth((s - 0.72) / 0.1) : smooth((s - 0.7) / 0.1);
    c = mix3(c, mix3(C.flank, C.belly, 0.4), 0.5 * tip * smooth((-up + 0.3) / 0.5));
    // the toes / fingers: dark lines along the foot, the webbing between them paler and thin
    if (tip > 0.2) { const toes = Math.cos(a * (part === 'hind' ? 5 : 4) * 2 + 0.4); if (toes > 0.7) c = mix3(c, C.wartRim, 0.35 * tip); }
  }
  c = mul(c, 0.92 + 0.14 * fbm(p, 40));
  // wet: the skin shines in patches (lower roughness where the slime lies, on the back, the glands and in the creases),
  // the wart tips and the horn dry and dull
  let r = 0.55 + 0.25 * smooth((fbm(p, 11) - 0.5) / 0.2) + 0.2 * belly;
  if (part === 'gland') r = 0.4; if (part === 'horn') r = 1; if (h > 0.75) r = Math.max(r, 0.9);
  return { c: c.map((v) => clamp(v)), h: clamp(h), r: clamp(r) };
}

// ------------------------------------------------------------------ the painters
function islandField(isl, W, Hh, G = 96) {
  const [x0, y0, x1, y1] = isl.rect, px0 = Math.round(x0 * W), py0 = Math.round(y0 * Hh), px1 = Math.round(x1 * W), py1 = Math.round(y1 * Hh);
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
  const col = new Uint8ClampedArray(S * S * 4), hgt = new Uint8ClampedArray(S * S * 4), rgh = new Uint8ClampedArray(S * S * 4);
  for (let i = 0; i < S * S; i++) { col[i * 4 + 3] = 255; hgt[i * 4] = hgt[i * 4 + 1] = hgt[i * 4 + 2] = 128; hgt[i * 4 + 3] = 255; rgh[i * 4] = rgh[i * 4 + 1] = rgh[i * 4 + 2] = rgh[i * 4 + 3] = 255; }
  for (const isl of Object.values(ISLANDS).filter((i) => i.page === page)) {
    const F = islandField(isl, S, S);
    for (let y = F.py0; y < F.py1; y++) for (let x = F.px0; x < F.px1; x++) {
      const k = (y * S + x) * 4, q = F.at(x, y), r = skin(F.part, q.p, q.n, q.s, q.a);
      col[k] = r.c[0] * 255; col[k + 1] = r.c[1] * 255; col[k + 2] = r.c[2] * 255;
      hgt[k] = hgt[k + 1] = hgt[k + 2] = r.h * 255; rgh[k] = rgh[k + 1] = rgh[k + 2] = r.r * 255;
    }
  }
  return (CACHE[key] = { col, hgt, rgh });
}
const put = (ctx, S, data) => { const img = ctx.createImageData(S, S); img.data.set(data); ctx.putImageData(img, 0, 0); };
export function paintAlbedo(page) { return (ctx, S) => put(ctx, S, paintPage(S, page).col); }
export function paintHeight(page) { return (ctx, S) => put(ctx, S, paintPage(S, page).hgt); }
export function paintRough(page) { return (ctx, S) => put(ctx, S, paintPage(S, page).rgh); }

// ------------------------------------------------------------------ the gear's page
// Cells [x0, y0, x1, y1] (canvas, y down): the keeper's cloth (u across from its left hem, v from the front edge
// back), the woven strap (u across, v along), the gourd (u round, v from its stopper down), the eye (a sphere's u
// round and v from the pupil's pole), the gourd's acid seen through its cracks. The owner's colour where the team
// mask is white: the cloth's field, the strap's weave, the lashing.
export const SPRITES = { cloth: [0, 0, 0.5, 1], strap: [0.5, 0, 0.62, 1], gourd: [0.62, 0, 1, 0.5], eye: [0.62, 0.5, 0.81, 0.75], acid: [0.81, 0.5, 1, 0.75], cord: [0.62, 0.75, 0.81, 1], wood: [0.81, 0.75, 1, 1] };
const WHITE = [0.93, 0.91, 0.87], LEATHER = hex(0x5a3f27), LEATHER_DK = hex(0x2e2016), CREAM = hex(0xd9cba6), MUD = hex(0x4c4a2c);
function paintGear(ctx, S, team) {
  const img = ctx.createImageData(S, S), D = img.data;
  for (let i = 0; i < S * S; i++) D[i * 4 + 3] = 255;
  const px = (x, y, c) => { const k = (y * S + x) * 4; D[k] = c[0] * 255; D[k + 1] = c[1] * 255; D[k + 2] = c[2] * 255; D[k + 3] = 255; };
  // the Court's sign: a single broad leaf (as on the Behemoth's banners)
  const leaf = (u, v) => {
    const y = v + 0.08, w = 0.62 * Math.sqrt(Math.max(0, 1 - ((y + 0.05) / 0.85) ** 2)) * (1 - 0.25 * y);
    if (Math.abs(u) > w || y < -0.9) return Math.abs(u) < 0.05 && v > 0.7 && v < 1.0;
    const rib = Math.abs(u) < 0.035 && y > -0.75, vein = Math.abs(u) > 0.06 && Math.abs(u) < w - 0.06 && Math.abs((((y + Math.abs(u) * 0.75) % 0.3) + 0.3) % 0.3 - 0.15) < 0.025;
    return !(rib || vein);
  };
  for (const [k, [x0, y0, x1, y1]] of Object.entries(SPRITES)) {
    const X = Math.round(x0 * S), Y = Math.round(y0 * S), W = Math.round((x1 - x0) * S), H = Math.round((y1 - y0) * S);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / H, n = vnoise(x * 0.3, y * 0.3, k.length), n2 = vnoise(x * 0.05, y * 0.05, 7);
      let c = WHITE, tm = 0;
      if (k === 'cloth') {
        // a felted cloth in the owner's colour, dyed dark and long in the bog: a border of leather-brown, the leaf in
        // pale thread on the flank panel; faded over the top, green-brown bog mud wicking up from the hems, dark stains,
        // and the hems (the left u 0, the trailing end v 1) frayed: a ragged band of darker loose threads
        const hem = Math.min(u, 1 - u, 1 - v) - 0.04 * vnoise(u * 30 + v * 50, 3, 1), bord = Math.min(u, 1 - u, v, 1 - v) < 0.04 && hem > 0.02;
        if (bord) c = mix3(LEATHER, LEATHER_DK, n * 0.6);
        else {
          // (a strong dye, the mud kept to the hems: the owner's colour must carry from the game camera)
          tm = 1; c = mul(WHITE, 0.82 + 0.08 * n + 0.06 * n2);
          c = mix3(c, mul(WHITE, 0.9), 0.3 * smooth((u - 0.55) / 0.3));
          const mud = smooth((0.14 - Math.min(u, 1 - u, 1 - v) + 0.06 * (vnoise(u * 10, v * 10, 4) - 0.5)) / 0.08);
          c = mix3(c, mix3(MUD, mul(WHITE, 0.35), 0.25), 0.6 * mud);
          if (vnoise(u * 6, v * 6, 9) > 0.7) c = mul(c, 0.85);
        }
        if (!bord && leaf((v - 0.42) / 0.16, (u - 0.3) / 0.16) && n > 0.12) { c = mix3(CREAM, mul(WHITE, 0.55), 0.3 * n + 0.2); tm = 0; }
        if (!bord && Math.abs(u - 0.6) < 0.008) { c = mix3(CREAM, LEATHER, 0.4); tm = 0; }
        if (hem < 0.02) { c = mix3(mul(c, 0.65), LEATHER_DK, 0.45); if ((x + Math.floor(y / 2)) % 3 === 0) c = mul(c, 0.6); }
      } else if (k === 'strap') {
        const edge = u < 0.18 || u > 0.82, tw = (Math.floor(x / 3) + Math.floor(y / 3)) % 4 < 2;
        if (edge) c = mix3(LEATHER, LEATHER_DK, (u < 0.05 || u > 0.95 ? 0.6 : 0) + 0.3 * n); else { tm = 1; c = mul(WHITE, tw ? 1 : 0.8); }
      } else if (k === 'gourd') {
        // a dried gourd: tan with darker ribs and blotches, a wax-stopped neck, cracked where the acid seeps green
        const rib = 0.5 + 0.5 * Math.cos(u * TAU * 8);
        c = mix3(hex(0xa3824a), hex(0x6a4b28), 0.3 * rib + 0.4 * smooth((n2 - 0.5) / 0.3));
        if (v < 0.12) c = mix3(hex(0x3a2a1c), hex(0x6d5232), n);
        const ck = Math.abs(Math.sin(u * 37 + v * 9 + n * 2)) < 0.05 && v > 0.35 && vnoise(u * 9, v * 6, 2) > 0.55;
        if (ck) c = hex(0x9fd16a);
        // the lashing: two bands of cord in the owner's colour round its belly
        if (Math.abs(v - 0.45) < 0.03 || Math.abs(v - 0.72) < 0.03) { tm = 1; c = mul(WHITE, 0.85 + 0.15 * Math.sin(u * 300)); }
      } else if (k === 'eye') {
        // a toad's eye from its pole: a gold iris veined dark, the pupil a level dark bar, a dark rim
        const r = v / 0.5, ang = u * TAU, ex = r * Math.cos(ang), ey = r * Math.sin(ang);
        c = mix3(hex(0xc89a3a), hex(0x7a5418), smooth((r - 0.2) / 0.5) * 0.6 + 0.3 * vnoise(ang * 6, r * 10, 1));
        if (Math.abs(ey) < 0.13 * (1 - (ex / 0.5) ** 2) && Math.abs(ex) < 0.5) c = hex(0x0a0805);
        if (r > 0.85) c = hex(0x1a1208);
      } else if (k === 'acid') c = mix3(hex(0x6fae3a), hex(0xc8f07a), n);
      else if (k === 'cord') { tm = 1; c = mul(WHITE, 0.8 + 0.2 * Math.sin((x + y) * 1.3)); }
      else if (k === 'wood') c = mix3(hex(0x4a3420), hex(0x6a5034), n);
      px(X + x, Y + y, team ? (tm ? [1, 1, 1] : [0, 0, 0]) : c);
    }
  }
  ctx.putImageData(img, 0, 0);
}
export const paintGearAlbedo = (ctx, S) => paintGear(ctx, S, false);
export const paintGearTeam = (ctx, S) => paintGear(ctx, S, true);
// (the atlas sheet draws the gear page beside the skin's)
export const paintTufts = paintGearAlbedo;
