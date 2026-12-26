// The Thornback Boar's shape and its painted coat (view3d/DESIGN.md section 9, outline S of
// view3d/anim/boar_outline.html: a real wild boar's wedge drawn for plan view, the weight in the shoulders, neck and
// head, the hindquarters small and narrow, the head a long wedge broad at the cheeks with the tusks out beside the
// snout). A library module of models/boar.js, like spitter_art.js for the Bog Spitter: the painters live here so the
// page's cache of painted layers is renewed whenever any of this changes.
//
// The skin is chains of rings in rest model space (tiles, y up, facing +z) on the boar rig's rest skeleton: surf(s, a)
// runs s 0..1 along a chain and a round it from the underside (a = -PI/2) through the left side (+x) and the top;
// the same function gives the loft's vertices and the painters' map from a texel back to its place on the body.
// The coat is a wild boar's: dark brown, grizzled pale at the hair's tips, near black down the legs, the cheeks
// paler, the snout's disc bare. The armour (bark plates and thorns over the shoulders) and the owner's colour (the
// saddle cloth and the girth strap) are gear, on the gear page, never on the coat.
import * as QUAD from '../anim/quadruped.js';

const P = QUAD.PRESETS.boar, SK = QUAD.skeleton(P), BONE = {};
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
// the head is drawn heroically, 1.3 times about its joint (positions; its widths are given as drawn)
export const HK = 1.3;
const H0 = J('head'), hs = (x, y, z) => [x * HK, H0[1] + (y - H0[1]) * HK, H0[2] + (z - H0[2]) * HK];
// the trunk: a small, narrow rump, the back rising to deep, broad shoulders, no neck to speak of; the head a long
// wedge, broad at the cheeks, carried low, to a flat snout disc
const BODY = [
  R([0, 0.42, -0.372], 0.002, 0.002, 0.002), R([0, 0.425, -0.345], 0.06, 0.045, 0.07), R([0, 0.428, -0.3], 0.09, 0.062, 0.11, { nb: 2.2 }),
  R([0, 0.43, -0.23], 0.11, 0.07, 0.14, { nb: 2.3 }), R([0, 0.435, -0.14], 0.135, 0.09, 0.175, { nb: 2.4 }), R([0, 0.44, -0.04], 0.162, 0.112, 0.2, { nb: 2.4 }),
  R([0, 0.445, 0.06], 0.198, 0.15, 0.215, { nb: 2.4, wt: 0.15 }), R([0, 0.445, 0.15], 0.198, 0.155, 0.21, { nb: 2.3, wt: 0.14 }),
  R([0, 0.452, 0.225], 0.178, 0.128, 0.178, { wt: 0.13 }), R([0, 0.47, 0.27], 0.158, 0.1, 0.142),
];
export const HEAD_AT = BODY.length;
const HEAD = [
  R(hs(0, 0.485, 0.32), 0.148, 0.08, 0.1, { wt: 0.1 }), R(hs(0, 0.455, 0.39), 0.112, 0.062, 0.078, { wt: 0.07 }), R(hs(0, 0.42, 0.45), 0.074, 0.045, 0.056, { wt: 0.05 }),
  R(hs(0, 0.385, 0.51), 0.05, 0.034, 0.04), R(hs(0, 0.367, 0.548), 0.05, 0.036, 0.036, { n: 2.6, nb: 2.6 }), R(hs(0, 0.365, 0.554), 0.044, 0.031, 0.031, { n: 2.6, nb: 2.6 }),
  R(hs(0, 0.365, 0.556), 0.002, 0.002, 0.002),
];
const MAIN = [...BODY, ...HEAD];
// the lower jaw, under the head's front half
const JAW = [R(hs(0, 0.44, 0.33), 0.085, 0.03, 0.045), R(hs(0, 0.405, 0.4), 0.064, 0.026, 0.034), R(hs(0, 0.372, 0.47), 0.038, 0.016, 0.02), R(hs(0, 0.362, 0.5), 0.018, 0.008, 0.01), R(hs(0, 0.36, 0.508), 0.002, 0.002)];
// the tusk (the left; the right is its mirror): out of the lower jaw's corner, curving out, up and back
const T0 = hs(0.045, 0.385, 0.47);
const TUSK = [R(add(T0, [-0.012, -0.006, 0]), 0.015, 0.015), R(T0, 0.015, 0.015), R(add(T0, [0.04, 0.035, 0.015]), 0.012, 0.011), R(add(T0, [0.07, 0.075, -0.005]), 0.008, 0.007), R(add(T0, [0.076, 0.096, -0.03]), 0.002, 0.002)];
// the ear: small, pricked, a little back: a leaf, wide across and thin
const E0 = hs(...J('earL')), E1 = hs(...TL('earL'));
const EAR = [R(add(E0, [-0.01, -0.02, 0]), 0.034, 0.02), R(E0, 0.04, 0.012), R(mid(E0, E1, 0.5), 0.042, 0.009), R(mid(E0, E1, 0.85), 0.022, 0.006), R(E1, 0.002, 0.002)];
// the legs (the left): short and thick, the forearm heavy, on small cloven hooves
const FORE = [R(mid(J('scapL'), TL('scapL'), 0.3), 0.07, 0.09), R(mid(J('scapL'), TL('scapL'), 0.75), 0.074, 0.088), R(J('humL'), 0.068, 0.075), R(mid(J('humL'), J('radL'), 0.5), 0.056, 0.062),
  R(J('radL'), 0.044, 0.05), R(mid(J('radL'), TL('radL'), 0.6), 0.03, 0.034), R(TL('radL'), 0.026, 0.03), R(mid(J('metaFL'), TL('metaFL'), 0.5), 0.022, 0.026),
  R(TL('metaFL'), 0.024, 0.026), R(mid(J('toeFL'), TL('toeFL'), 0.5), 0.024, 0.024), R(add(TL('toeFL'), [0, 0.004, 0.006]), 0.008, 0.004)];
const HIND = [R(add(J('femL'), [-0.03, 0.02, 0.01]), 0.05, 0.08), R(mid(J('femL'), TL('femL'), 0.25), 0.062, 0.09), R(mid(J('femL'), TL('femL'), 0.75), 0.05, 0.065), R(J('tibL'), 0.04, 0.048),
  R(mid(J('tibL'), TL('tibL'), 0.55), 0.03, 0.036), R(TL('tibL'), 0.024, 0.03), R(mid(J('metaHL'), TL('metaHL'), 0.5), 0.021, 0.024),
  R(TL('metaHL'), 0.022, 0.024), R(mid(J('toeHL'), TL('toeHL'), 0.5), 0.021, 0.022), R(add(TL('toeHL'), [0, 0.004, 0.006]), 0.007, 0.004)];
// the tail: short, carried down, a tuft at its end
const TAIL = [R(add(J('tail0'), [0, 0.01, 0.02]), 0.016, 0.016), R(J('tail0'), 0.013, 0.013), R(J('tail1'), 0.01, 0.01), R(mid(J('tail1'), TL('tail1'), 0.6), 0.016, 0.016), R(TL('tail1'), 0.002, 0.002)];
// the bristle crest: a blade of stiff hair from behind the ears down the spine to the middle of the back, rooted in the
// skin (its foot is under the surface), raised by the rig's quill bones in the charge and the gore
const CREST = [R([0, 0.55, 0.31], 0.006, 0.01, 0.03), R([0, 0.6, 0.22], 0.016, 0.045, 0.05, { n: 1.6 }), R([0, 0.615, 0.12], 0.022, 0.06, 0.06, { n: 1.6 }), R([0, 0.61, 0.02], 0.022, 0.058, 0.07, { n: 1.6 }),
  R([0, 0.585, -0.08], 0.017, 0.05, 0.07, { n: 1.6 }), R([0, 0.53, -0.18], 0.006, 0.01, 0.04)];
export const CHAINS = { main: MAIN, jaw: JAW, tusk: TUSK, ear: EAR, fore: FORE, hind: HIND, tail: TAIL, crest: CREST };
export const MOUTH = hs(0, 0.372, 0.53);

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

// the eye: small and set high on the side of the head, behind the snout's taper, a little sunk into the face
const sEye = (HEAD_AT + 1.2) / (MAIN.length - 1), EQ = surf(MAIN, sEye, 0.62);
export const EYE = { p: sub(EQ.p, mul(EQ.n, 0.006)), n: EQ.n, r: 0.017 };
export const SNOUT = hs(0, 0.365, 0.556);
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }

// ------------------------------------------------------------------ islands on the pages (rect: x0, y0, x1, y1)
const sHead = HEAD_AT / (MAIN.length - 1) - 0.03;
export const ISLANDS = {
  trunk: { page: 'body', rect: [0, 0, 1, 0.55], chain: 'main', s: [0, sHead] },
  fore: { page: 'body', rect: [0, 0.55, 0.34, 1], chain: 'fore', s: [0, 1] },
  hind: { page: 'body', rect: [0.34, 0.55, 0.68, 1], chain: 'hind', s: [0, 1] },
  tail: { page: 'body', rect: [0.68, 0.55, 0.8, 1], chain: 'tail', s: [0, 1] },
  crest: { page: 'body', rect: [0.8, 0.55, 1, 1], chain: 'crest', s: [0, 1] },
  head: { page: 'head', rect: [0, 0, 1, 0.55], chain: 'main', s: [sHead, 1] },
  jaw: { page: 'head', rect: [0, 0.55, 0.5, 0.8], chain: 'jaw', s: [0, 1] },
  ear: { page: 'head', rect: [0.5, 0.55, 0.75, 0.8], chain: 'ear', s: [0, 1] },
  tusk: { page: 'head', rect: [0.75, 0.55, 1, 0.8], chain: 'tusk', s: [0, 1] },
};
export function uvOf(isl, s, u) {
  const [x0, y0, x1, y1] = isl.rect, k = (s - isl.s[0]) / (isl.s[1] - isl.s[0]);
  return [lerp(x0, x1, u), 1 - lerp(y1, y0, k)];
}
export const layerName = (page) => 'boar.' + page;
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
  coat: hex(0x3e3329), coatDk: hex(0x221b16), grizzle: hex(0x8c7a5e), rufous: hex(0x6a4a30), belly: hex(0x54463a),
  cheek: hex(0x9a8a6c), leg: hex(0x1f1915), hoof: hex(0x15110e), snout: hex(0x6e5652), snoutDk: hex(0x3a2a28), nostril: hex(0x120c0a),
  ivory: hex(0xe6dcc2), ivoryDk: hex(0xa88c5a), crest: hex(0x15110e), crestTip: hex(0x5e4e3e), lip: hex(0x2a201c), ear: hex(0x2c231d), fey: hex(0x8fc062),
};
// The coat's hair: strands lie along the way the hair runs (back along the trunk and head, down the legs and tail),
// so the noise is stretched along it: thin dark partings and pale grizzled tips
function hair(p, along, f = 90) {
  const a = norm(along), q = [p[0] * f, p[1] * f, p[2] * f], k = dot(q, a) * 0.06, r = sub(q, mul(a, dot(q, a)));
  return vnoise(r[0] + a[0] * k, r[1] + a[1] * k, r[2] + a[2] * k);
}
// part: main (the trunk), head, jaw, tusk, ear, fore, hind, tail, crest. Returns the sRGB colour, a height for the bump
// (0.5 flat) and a roughness.
export function skin(part, p, n, s = 0, a = 0) {
  const up = n[1], nz = fbm(p, 14), q = [Math.abs(p[0]), p[1], p[2]];
  const leg = part === 'fore' || part === 'hind' || part === 'tail';
  const along = leg ? [0, -1, 0] : part === 'crest' ? [0, 1, 0] : [0, -0.15 * up, -1];
  const hr = hair(p, along, part === 'head' || part === 'jaw' ? 170 : 120), hr2 = hair(add(p, [3, 1, 2]), along, 45);
  // the ground: dark brown, warmer in patches, darker along the spine and down the legs; grizzled pale at the hair's
  // tips over the shoulders and the flanks (a wild boar's coat), a little lighter on the belly
  let c = mix3(C.coat, C.rufous, 0.25 * smooth((fbm(p, 2.5) - 0.45) / 0.25));
  const spine = smooth((up - 0.75) / 0.2), belly = smooth((-up - 0.2) / 0.4);
  c = mix3(c, C.coatDk, 0.5 * spine);
  c = mix3(c, C.belly, 0.6 * belly);
  const griz = smooth((hr - 0.55) / 0.2) * (0.35 + 0.4 * smooth((p[2] + 0.05) / 0.2)) * (1 - 0.6 * belly);
  c = mix3(c, C.grizzle, 0.35 * griz);
  if (hr < 0.3) c = mix3(c, C.coatDk, 0.5);
  let h = 0.5 + 0.3 * (hr - 0.5) + 0.12 * (hr2 - 0.5), r = 0.82 + 0.1 * hr;
  if (leg) {
    // the legs darken to near black below the elbow and the hock; the hooves glossy black, cloven (a pale line)
    c = mix3(c, C.leg, smooth((s - 0.25) / 0.25) * (part === 'tail' ? 0.5 : 0.85));
    if (part !== 'tail' && s > 0.82) {
      c = mix3(C.hoof, hex(0x4a3c30), 0.25 * nz); h = 0.5; r = 0.45;
      if (Math.abs(Math.cos(a)) < 0.12 && Math.sin(a) < 0) { c = hex(0x050403); h = 0.3; }
    }
    if (part === 'tail' && s > 0.6) { c = mix3(C.coatDk, C.grizzle, 0.3 * hr); h += 0.2 * (hr - 0.5); }
  }
  if (part === 'head' || part === 'jaw') {
    // the head: the grizzle paler on the cheeks and the jaw (the boar's whiskered cheek), the face darker down the
    // snout's top, the eye ringed dark; the snout's disc bare, pinkish grey, with two nostrils
    const z = p[2], cheek = smooth((-up + 0.2) / 0.5) * smooth((0.55 - z) / 0.12) * (part === 'jaw' ? 1 : smooth((q[0] - 0.04) / 0.05));
    c = mix3(c, mix3(C.cheek, C.grizzle, hr), 0.55 * cheek);
    c = mix3(c, C.coatDk, 0.45 * smooth((up - 0.5) / 0.3) * smooth((z - 0.45) / 0.1));
    const disc = part === 'head' ? smooth((s - 0.925) / 0.012) : 0;
    if (disc > 0) {
      c = mix3(c, mix3(C.snout, C.snoutDk, 0.5 * nz), disc); h = lerp(h, 0.5 + 0.08 * (nz - 0.5), disc); r = lerp(r, 0.4, disc);
      const ns = Math.hypot(q[0] - 0.019, p[1] - (SNOUT[1] + 0.004));
      if (s > 0.96 && ns < 0.0095) { c = C.nostril; h = 0.2; }
    }
    // the lip line along the jaw, the mouth's corner dark
    if (part === 'jaw') { const rim = smooth((up - 0.55) / 0.2); c = mix3(c, C.lip, 0.8 * rim); r = lerp(r, 0.55, rim); }
    const ey = Math.hypot(q[0] - EYE.p[0], p[1] - EYE.p[1], z - EYE.p[2]);
    if (ey < EYE.r * 2.2) c = mix3(c, C.coatDk, 0.6 * (1 - ey / (EYE.r * 2.2)));
  }
  if (part === 'ear') { c = mix3(C.ear, C.coatDk, 0.4 * hr); if (s > 0.8) c = mix3(c, C.grizzle, 0.3); }
  if (part === 'tusk') {
    // ivory, yellowed and worn at its root, clean and pale toward its point; fine rings
    c = mix3(C.ivoryDk, C.ivory, smooth((s - 0.15) / 0.5)); if (Math.sin(s * 70 + nz * 2) > 0.85) c = mul(c, 0.9);
    h = 0.5; r = 0.35;
  }
  if (part === 'crest') {
    // the bristles: near-black at the root, pale-tipped, in tufts (striped across the blade)
    const tuft = 0.5 + 0.5 * Math.sin(p[2] * 260 + nz * 5);
    c = mix3(C.crest, C.crestTip, smooth((Math.sin(a) - 0.5) / 0.5) * (0.3 + 0.5 * tuft));
    // (a fey glint at a few tips: the Court's beasts are not wholly animal)
    if (Math.sin(a) > 0.8 && tuft > 0.985) c = mix3(c, C.fey, 0.5);
    h = 0.5 + 0.35 * (tuft - 0.5); r = 0.9;
  }
  c = mul(c, 0.93 + 0.12 * fbm(p, 35));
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
// Cells [x0, y0, x1, y1] (canvas, y down): the saddle cloth (u across from the left hem over the back to the right
// hem, v from its front edge back), the strap (u across, v along), the bark of the barding (u across a plate, v from
// its top edge down), the thorns (u round, v from the root to the point), the eye. The owner's colour where the team
// mask is white: the cloth's field and the strap's weave. The cloth is old: a darker dye, faded on top, mud-stained
// up from its hems, its edges frayed and torn.
export const SPRITES = { cloth: [0, 0, 0.5, 0.5], strap: [0.5, 0, 0.62, 0.5], eye: [0.62, 0, 0.81, 0.25], hoofcap: [0.81, 0, 1, 0.25], bark: [0, 0.5, 0.5, 1], thorn: [0.5, 0.5, 0.62, 1] };
const WHITE = [0.93, 0.91, 0.87], LEATHER = hex(0x4a3422), LEATHER_DK = hex(0x261a12), CREAM = hex(0xcfc09c), MUD = hex(0x5a4630);
function paintGear(ctx, S, team) {
  const img = ctx.createImageData(S, S), D = img.data;
  for (let i = 0; i < S * S; i++) D[i * 4 + 3] = 255;
  const px = (x, y, c) => { const k = (y * S + x) * 4; D[k] = c[0] * 255; D[k + 1] = c[1] * 255; D[k + 2] = c[2] * 255; D[k + 3] = 255; };
  // the Court's sign: a single broad leaf (as on the Behemoth's banners and the Spitter's cloth)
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
        // the hems (left u 0, right u 1, the back v 1) ragged: a frayed band whose width wanders, darker threads
        const hem = Math.min(u, 1 - u, 1 - v) - 0.035 * vnoise(u * 40 + v * 40, 3, 1), bord = Math.min(u, 1 - u, v, 1 - v) < 0.045;
        tm = 1; c = mul(WHITE, 0.84 + 0.08 * n + 0.06 * n2);   // (a strong dye: the owner's colour must carry from the game camera)
        // faded over the back (the top, u near 0.5), mud wicking up from the hems, a few dark stains
        c = mix3(c, mul(WHITE, 0.92), 0.3 * smooth(1 - Math.abs(u - 0.5) / 0.2));
        const mud = smooth((0.12 - Math.min(u, 1 - u) + 0.05 * (vnoise(v * 12, u * 3, 4) - 0.5)) / 0.08);
        c = mix3(c, mix3(MUD, mul(WHITE, 0.4), 0.3), 0.6 * mud);
        if (vnoise(u * 7, v * 7, 9) > 0.72) c = mul(c, 0.8);
        if (bord) { c = mix3(LEATHER, LEATHER_DK, 0.4 + 0.4 * n); tm = 0; }
        if (hem < 0.012) { c = mix3(mul(c, 0.7), LEATHER_DK, 0.5); if ((x + Math.floor(y / 2)) % 3 === 0) c = mul(c, 0.6); }
        // the leaf on each flank panel, in pale thread, worn
        for (const cu of [0.2, 0.8]) if (!bord && leaf((v - 0.5) / 0.22, (cu - u) / 0.15 * (cu < 0.5 ? 1 : -1)) && n > 0.15) { c = mix3(CREAM, mul(WHITE, 0.6), 0.35 * n + 0.3 * mud); tm = 0; }
      } else if (k === 'strap') {
        const edge = u < 0.18 || u > 0.82, tw = (Math.floor(x / 3) + Math.floor(y / 3)) % 4 < 2;
        if (edge) c = mix3(LEATHER, LEATHER_DK, (u < 0.05 || u > 0.95 ? 0.6 : 0) + 0.3 * n); else { tm = 1; c = mul(WHITE, (tw ? 0.85 : 0.65) * (0.85 + 0.15 * n2)); }
        // a bone toggle and a ring of bronze every so often
        if (Math.abs(((v * 6) % 1) - 0.5) < 0.04) { c = mix3(hex(0x8a6a3a), hex(0xc8a060), n); tm = 0; }
      } else if (k === 'bark') {
        // bark (the cell's u runs along the body, v from the plate's lower edge up to its top): ridges running down a plate, deep dark furrows between them, the ridges' faces grey-brown and worn
        // smooth; lichen in pale green-grey rosettes, moss in the top furrows; thorn scars (dark knots)
        const fx = u * 4.5 + 0.7 * vnoise(u * 3, v * 5, 2) + 0.25 * vnoise(u * 14, v * 3, 5), fr = Math.abs((fx % 1) - 0.5) * 2;
        const ridge = smooth((fr - 0.25) / 0.35);
        c = mix3(hex(0x30251c), mix3(hex(0x4e4236), hex(0x6a5e4e), n2 * 0.7 + 0.25 * vnoise(u * 30, v * 8, 4)), 0.35 + 0.65 * ridge);
        if (Math.abs((((v * 5 + vnoise(u * 9, v, 3)) % 1) + 1) % 1 - 0.5) < 0.03) c = mul(c, 0.6);
        const li = vnoise(u * 10, v * 10, 12); if (li > 0.74 && ridge > 0.4) c = mix3(c, hex(0x7f8a70), 0.5 * smooth((li - 0.74) / 0.08));
        const mo = smooth((v - 0.6) / 0.25) * smooth((vnoise(u * 6, v * 8, 15) - 0.45) / 0.15); if (ridge < 0.5) c = mix3(c, hex(0x56702e), 0.8 * mo);
        const kn = Math.hypot(((u * 3) % 1) - 0.5, ((v * 4 + Math.floor(u * 3) * 0.37) % 1) - 0.5); if (kn < 0.08) c = mix3(hex(0x1a120c), c, kn / 0.08);
      } else if (k === 'thorn') {
        // a thorn: dark red-brown at the root, drying to a pale horn colour at the point, streaked along
        // (a cone's v runs from its point, at the cell's top, down to its root)
        c = mix3(hex(0x4a2618), hex(0xc8b48a), smooth((0.7 - v) / 0.6)); c = mul(c, 0.85 + 0.15 * Math.sin(u * 40 + n * 3));
      } else if (k === 'eye') {
        // a small dark eye, its iris a dark amber ring round a black pupil, wet
        const r = v / 0.5;
        c = mix3(hex(0x0c0806), hex(0x5a3410), smooth((r - 0.25) / 0.2) * (1 - smooth((r - 0.7) / 0.15)));
      } else if (k === 'hoofcap') c = mix3(hex(0x15110e), hex(0x3a2e24), n);
      px(X + x, Y + y, team ? (tm ? [1, 1, 1] : [0, 0, 0]) : c);
    }
  }
  ctx.putImageData(img, 0, 0);
}
export const paintGearAlbedo = (ctx, S) => paintGear(ctx, S, false);
export const paintGearTeam = (ctx, S) => paintGear(ctx, S, true);
// (the atlas sheet draws the gear page beside the skin's)
export const paintTufts = paintGearAlbedo;
