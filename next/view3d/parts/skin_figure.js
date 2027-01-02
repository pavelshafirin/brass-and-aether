// A figure as ONE skin with its clothes painted on (DESIGN.md section 9, "People are living things too"): the sculpted
// CC0 human base (view3d/base/human_body.bin, 2,200 / 560 / 200 triangles; licence in view3d/base/SOURCES.md) with
// its head rebuilt from the full sculpt's smooth field (view3d/base/head_field.json, dev/headfield.js: no holes or
// slits, the field's own normals; below, withHead), reshaped to heroic proportions on the humanoid rig's bones, with gentle swells of the same
// skin where the outline needs them (the stand collar, the tunic's skirt, the cuffs, the boot tops), the hands closed,
// and an atlas of its own: projections per region (head, trunk, each arm, each leg) on three 512 pages, painted per
// texel from the texel's place on the base at rest, so the painter of a uniform needs to know nothing but where a
// point is on the body. No part of the body is a separate object: nothing can poke through, no seam can open.
//
//   import * as SF from '../parts/skin_figure.js';
//   const FG = SF.figure(spec);                      (once, at the model's top level: the shape and its UVs)
//     spec: { preset (humanoid preset object or name), girth: { bone: k }, scale: { bone: { s | a | c | t } },
//             swell: (p0, n0) -> tiles out along the normal (base space), fist: 0..1, build: 'm' | 'f',
//             morph: (p, footWeight, lod) -> p or null (base space, after the swells: the foot under the boots),
//             ears: the Court's pointed ears (0..1), fey: the jaw narrower by this much, hair: { key, lift: (p) -> tiles
//             the head's surface stands off the skull at p (the hair's mass) },
//             [concord6] sculpt: { key, out: (p) -> tiles out along the head's direction at p (a face's own modelling) },
//             headRes: [[columns, rings, face column density, face ring density, (column band's width, ring band's
//               middle and width, radians: 0.95, -0.2, 0.6)] per LOD] in place of HEAD_RES,
//             facePage: { th, y0, y1 }: at LOD 0 the front of the head (within th radians of the face's middle, from
//               y0 to y1 in base space) painted on a page of its own, 'face' (below, FACE PAGE) }
//   the head as worn, for headgear: SF.headPoint(FG, theta, phi) -> { p, n } (base space), SF.headMap(FG)(p) -> model
//   meta: SF.preset(FG) is the preset the rig's pose takes; FG.SK its skeleton
//   in build(): SF.bones(K, FG); SF.skin(K, FG, lod, { name, paint: (p, n, region, side) -> { c: [r,g,b] 0..255,
//               team: 0..1 }, after: (ctx, S, page, px) -> extra strokes })
//
// The paint function gets p (the point on the base at rest, tiles: the same space as the base's landmarks, the
// rifleman's 0.61 figure, y up, facing +z), its normal n, its region ('head', 'trunk', 'arm', 'leg') and side (1 left
// +x, -1 right). Painters run when the bakery paints the layers (page or worker), from this module's state.
import * as BASE from '../base.js';
import * as H from '../anim/humanoid.js';
import * as BODY from './body.js';

const HB = await BASE.load('human_body');
// the bases by build: 'm' the man, 'f' the woman (view3d/base/human_body_f.bin: the same rest, so the same landmarks
// and heights within a few thousandths, and every painter works on both)
const BODIES = { m: HB, f: await BASE.load('human_body_f') };
// the head's smooth field (dev/headfield.js): the simplified bodies' own heads are replaced by heads built from it
// (FORM: how much its large forms are drawn out, loadField)
const FORM = globalThis.SF_FORM || { k: 0.5, sigma: 2.5 };
const HF = await loadField();
export const LM = HB.landmarks;
export const BASE_BODY = HB;

// ---- regions and their projections (base space)
const REG = { face: 'head', lip: 'head', head: 'head', hair: 'head', crown: 'head', neck: 'head', torso: 'trunk', collar: 'trunk', hips: 'trunk',
  upperarm: 'arm', forearm: 'arm', hand: 'arm', thigh: 'leg', calf: 'leg', ankle: 'leg', foot: 'leg', skin: 'trunk' };
// islands on the pages: [page, x0, y0, x1, y1] (canvas fractions, y down)
const ISL = {
  trunk: ['trunk', 0, 0, 1, 1], face: ['face', 0, 0, 1, 1],
  head: ['limbs', 0, 0, 1, 0.5],
  arm1: ['limbs', 0, 0.5, 0.5, 1], arm_1: ['limbs', 0.5, 0.5, 1, 1],
  leg1: ['legs', 0, 0, 0.5, 1], leg_1: ['legs', 0.5, 0, 1, 1],
};
export const PAGES = ['trunk', 'limbs', 'legs', 'face'];
// FACE PAGE (30 Dec, the owner on the Surgeon: "the face looks a bit too round and undetailed"). On the head's island
// (half a 512 page round the whole head) a face is about 110 texels wide and an eye 10 by 4: the eyes' whites, a lash
// line, the lips' shape are each under a texel or two. A figure that asks for it (spec.facePage) has the front of its
// head at LOD 0 on a page of its own instead, the same projection stretched over the whole 512 page: about four times
// the texels each way (an eye some 45 by 16). It costs one more detail layer (a 512 slice: 2.7 MB of video memory,
// 256 on the Low tier) and one more draw at LOD 0 only; from LOD 1 on the head's island still holds the whole head,
// painted from the same triangles (raster, below), so the far levels are as before.
// u round the region's axis (0..1, the seam at u 0 / 1), v along it (0 at the bottom)
const AX = { head: [0, -0.004], trunk: [0, -0.006], arm: [0.078, -0.005], leg: [0.033, 0.0] };
// v along the axis: the height, on the trunk leaned by the distance from the axis (KR) so that the shoulders' tops are
// unrolled rather than laid over the chest (going out from the neck over a shoulder the surface goes on down the
// side, so v falls with the distance). Measured (texels two places share): this lean gives the fewest; the head and
// limbs do best upright
const KR = globalThis.SF_KR || { head: 0, trunk: -0.5, arm: 0, leg: 0 }, HEAD_FOOT_LEAN = globalThis.SF_HFL || { m: 0.5, f: -0.3 };
function raw(region, side, p, B) {
  const a = AX[region], cx = a[0] * side, cz = a[1], dx = p[0] - cx, dz = p[2] - cz, r = Math.hypot(dx, dz);
  // [fig13] (the head's island leans too at the neck's foot, where the neck spreads into the shoulders' slope: upright
  //  there, the slope's rise outward folded the projection over itself behind the neck, and two places shared texels,
  //  the paint of one torn into the other. Texels so shared on the head's island, measured: the man's 281 (the
  //  Rifleman) leaning 0.5, none; the woman's neck is slimmer and folds the other way, 2,645 (the Oracle, most of them
  //  the pointed ears', which no lean helps) leaning -0.3, 2,335; leaning the trunk's harder anywhere made more)
  const v = p[1] + KR[region] * r - (region === 'head' && B ? (HEAD_FOOT_LEAN[B.build] || 0) * r * sm((0.535 - p[1]) / 0.012) : 0);
  // the head and trunk: u 0.5 at the front, the seam down the back; a limb: u 0.5 on its outer side, the seam on the
  // side facing the body, where the arm and the other leg hide it
  if (region === 'head' || region === 'trunk') return [0.5 + Math.atan2(dx, dz) / (2 * Math.PI), v];
  return [0.5 + Math.atan2(dz, dx * side) / (2 * Math.PI), v];
}
// each region's span of v, from the finest level (the same for every level, so all of them sample one painting)
const VRS = new Map();
function vrOf(B) {
  if (VRS.has(B)) return VRS.get(B);
  const VR = {}, L = B.lods[0];
  for (let t = 0; t < L.tris; t++) {
    const region = REG[B.parts[L.part[t]]] || 'trunk';
    for (let k = 0; k < 3; k++) {
      const v = L.idx[t * 3 + k], p = [L.pos[v * 3], L.pos[v * 3 + 1], L.pos[v * 3 + 2]], y = raw(region, p[0] >= 0 ? 1 : -1, p, B)[1];
      const r = VR[region] || (VR[region] = [1e9, -1e9]); r[0] = Math.min(r[0], y); r[1] = Math.max(r[1], y);
    }
  }
  VRS.set(B, VR); return VR;
}
function proj(region, side, p, B = HB) { const q = raw(region, side, p, B), r = vrOf(B)[region]; return [q[0], (q[1] - r[0]) / (r[1] - r[0])]; }
const islOf = (region, side) => (region === 'arm' || region === 'leg' ? region + (side > 0 ? '1' : '_1') : region);
// island (u, v) to page (u, v) (v up, as mesh UVs): u from -0.03 to 1.09 across the island (room for the seam's wrap).
// [fig13] The head's and the trunk's islands span their page's whole width, and the layers repeat across it, so there
// u 0..1 is the page's width exactly and a triangle across the seam, its corners on the low side taken past 1, reads
// the paint of the page's other edge, which is that very place. Their seam triangles reach up to 0.16 past the seam
// (the coarse levels' more), where the old room ended at 0.09: the rest sampled the page's other edge, unpainted,
// and a thin pale sliver ran down the nape from the hair to the collar. (The limbs' islands share a page, half and
// half, so they keep the room, and a seam triangle there leans whichever way overflows least.)
const PERIODIC = (isl) => isl === 'head' || isl === 'trunk';
function toPage(isl, uv) {
  const [, x0, y0, x1, y1] = ISL[isl], U = PERIODIC(isl) ? uv[0] : (uv[0] + 0.03) / 1.12, V = Math.max(0, Math.min(1, uv[1])) * 0.96 + 0.02;
  return [x0 + (x1 - x0) * U, 1 - (y1 - (y1 - y0) * V)];
}

// ---- the shape
// the Court's pointed ears, in the skin itself: the ear's upper rim drawn up and back into a point (k: how far, 1 the
// Court's usual), the lobe left. The ear: |x| past 0.026, about the eye's height, a little behind the face's middle
function earTip(p, k = 1) {
  const [x, y, z] = p, cl = (v) => Math.max(0, Math.min(1, v));
  // (on the base at LOD 0 the ear is a handful of vertices standing out past |x| 0.0265 between y 0.556 and 0.585,
  //  a little behind the face's middle; the temple above it is left)
  const ear = cl((Math.abs(x) - 0.0255) / 0.004) * cl((0.587 - y) / 0.004) * cl((y - 0.553) / 0.004) * cl(1 - Math.abs(z + 0.002) / 0.012);
  if (ear <= 0) return p;
  const up = cl((y - 0.56) / 0.018);                                         // the upper ear, most at its top
  return [x + Math.sign(x) * 0.007 * k * ear * up, y + 0.024 * k * ear * up * up, z - 0.013 * k * ear * up * up];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrmz = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// ---- the head, rebuilt from its field. The simplified body spends few triangles on the face and keeps the sculpt's
// openings (the eyeballs' sockets, the lips' slit, the nostrils), which at that density show as black notches and
// cuts, and its flat facets read as a mask. So above the neck the body's own triangles are dropped and a head is built
// from the field dev/headfield.js measured on the full sculpt (its distance from a centre inside the skull in every
// direction, the openings closed over): rings round that centre from the cut on the neck to the crown, as many as the
// level of detail wants (denser over the face), stitched to the cut's edge, every vertex given the field's own smooth
// normal (taken from the continuous surface, the Court's pointed ear included), so a coarse head is shaded as a
// smooth one. Its weights are the sculpt's share of the head bone at that place, the rest the neck's.
async function loadField() {
  const url = new URL('../base/head_field.json', import.meta.url);
  let J;
  if (typeof window === 'undefined' && typeof process !== 'undefined') {
    const fs = await import('fs'); const { fileURLToPath } = await import('url');
    J = JSON.parse(fs.readFileSync(fileURLToPath(url), 'utf8'));
  } else { const r = await fetch(url); if (!r.ok) throw new Error('head field: ' + r.status); J = await r.json(); }
  const dec = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const out = {};
  for (const b of ['m', 'f']) {
    const E = J[b], u8 = dec(E.r), r16 = new Uint16Array(u8.buffer, 0, J.nt * J.np), w8 = dec(E.w), N = J.nt * J.np;
    const R = new Float32Array(N), W = new Float32Array(N), low = new Float32Array(J.nt);
    for (let k = 0; k < N; k++) { R[k] = r16[k] / 65535 * J.rmax; W[k] = w8[k] / 255; }
    // the lowest direction in each column that the head's surface was met in (two cells up, clear of the filled ones
    // below for the bicubic's reach)
    for (let i = 0; i < J.nt; i++) { let j = 0; while (j < J.np - 1 && !R[j * J.nt + i]) j++; low[i] = -Math.PI / 2 + Math.PI * (j + 2) / (J.np - 1); }
    // the rays straight down the neck met nothing: each takes the nearest crossing above it in its column
    for (let i = 0; i < J.nt; i++) for (let j = J.np - 2; j >= 0; j--) if (!R[j * J.nt + i]) { R[j * J.nt + i] = R[(j + 1) * J.nt + i]; W[j * J.nt + i] = W[(j + 1) * J.nt + i]; }
    // the large forms drawn out a little (brow, the eyes' hollows, cheekbones, nose, chin: the field less its blur,
    // added again), so that they turn the light from the game's camera; not below the jaw
    const G = blurField(R, J.nt, J.np, FORM.sigma);
    for (let j = 0; j < J.np; j++) {
      const ph = -Math.PI / 2 + Math.PI * j / (J.np - 1), k = FORM.k * Math.max(0, Math.min(1, (ph + 0.95) / 0.3));
      for (let i = 0; i < J.nt; i++) { const q = j * J.nt + i; R[q] += k * (R[q] - G[q]); }
    }
    out[b] = { O: E.O, R, W, nt: J.nt, np: J.np, low };
  }
  return out;
}
// a gaussian blur over the field's cells (round the vertical it wraps, up and down it stops)
function blurField(R, nt, np, sg) {
  const n = Math.ceil(sg * 2.5), w = []; for (let d = -n; d <= n; d++) w.push(Math.exp(-0.5 * (d / sg) ** 2));
  const A = new Float32Array(R.length), B = new Float32Array(R.length);
  for (let j = 0; j < np; j++) for (let i = 0; i < nt; i++) { let s = 0, ws = 0; for (let d = -n; d <= n; d++) { s += R[j * nt + (((i + d) % nt) + nt) % nt] * w[d + n]; ws += w[d + n]; } A[j * nt + i] = s / ws; }
  for (let j = 0; j < np; j++) for (let i = 0; i < nt; i++) { let s = 0, ws = 0; for (let d = -n; d <= n; d++) { const jj = j + d; if (jj < 0 || jj >= np) continue; s += A[jj * nt + i] * w[d + n]; ws += w[d + n]; } B[j * nt + i] = s / ws; }
  return B;
}
// the field at a direction (theta round the vertical, 0 the face, +x left; phi up from the horizontal), bicubic
// (Catmull-Rom) so that its slopes, and so the normals, run on smoothly across the cells
function fieldAt(F, th, ph) {
  const u = (th + Math.PI) / (2 * Math.PI) * F.nt, v = Math.max(0, Math.min(F.np - 1.0001, (ph + Math.PI / 2) / Math.PI * (F.np - 1)));
  const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
  const cr = (t) => [((-t + 2) * t - 1) * t / 2, (((3 * t - 5) * t) * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, ((t - 1) * t * t) / 2];
  const wu = cr(fu), wv = cr(fv); let r = 0, w = 0;
  for (let b = 0; b < 4; b++) {
    const j = Math.max(0, Math.min(F.np - 1, j0 - 1 + b));
    for (let a = 0; a < 4; a++) { const i = (((i0 - 1 + a) % F.nt) + F.nt) % F.nt, k = wu[a] * wv[b]; r += F.R[j * F.nt + i] * k; w += F.W[j * F.nt + i] * k; }
  }
  return [r, Math.max(0, Math.min(1, w))];
}
// the lowest direction the field holds at theta (the higher of the two columns either side)
function fieldLow(F, th) { const u = (th + Math.PI) / (2 * Math.PI) * F.nt, i = Math.floor(u); return Math.max(F.low[((i % F.nt) + F.nt) % F.nt], F.low[(((i + 1) % F.nt) + F.nt) % F.nt]); }
// the place on the head at a direction (base space) as a kind wears it (look, figure()'s spec: { ears, fey, hair }):
// the Court's finer jaw (fey: how much narrower below the cheekbones), the hair's mass standing off the skull (hair(p):
// tiles out at the skin's place p), the Court's ear drawn out to its point
function headAt(F, th, ph, look = NOLOOK) {
  // (a designed head is the same on both sides: the sculpt's field is not quite, and a face shows it)
  if (look.face && th < 0) { const q = headAt(F, -th, ph, look); return [2 * F.O[0] - q[0], q[1], q[2]]; }
  let r = fieldAt(F, th, ph)[0];
  const c = Math.cos(ph), d = [Math.sin(th) * c, Math.sin(ph), Math.cos(th) * c];
  let p = [F.O[0] + d[0] * r, F.O[1] + d[1] * r, F.O[2] + d[2] * r];
  if (look.fey) { const k = 1 - look.fey * Math.max(0, Math.min(1, (0.558 - p[1]) / 0.018)) * Math.max(0, Math.min(1, (p[2] + 0.01) / 0.02)); p[0] = F.O[0] + (p[0] - F.O[0]) * k; }
  // [faces8] a designed face (view3d/parts/face.js): the front of the head rebuilt on the field's large forms (the
  // field blurred: fine features of the sculpt gone, the skull's masses left) with the face's own modelling
  if (look.face) {
    const FS = blurred(F.raw || F, look.face.smooth), env = FACE_ENV.get(FS) || (FACE_ENV.set(FS, { at: (t, f) => { const q = fieldAt(FS, t, f)[0], cf = Math.cos(f); return [FS.O[0] + Math.sin(t) * cf * q, FS.O[1] + Math.sin(f) * q, FS.O[2] + Math.cos(t) * cf * q]; } }), FACE_ENV.get(FS));
    p = look.face.shape(p, d, env.at(th, ph), env);
  }
  if (look.hair) { const h = look.hair(p); if (h > 0) p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h]; }
  // [concord6] a kind's own modelling of the face: tiles out (or in) along the direction at the skin's place p
  if (look.sculpt) { const h = look.sculpt(p); if (h) p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h]; }
  return look.ears ? earTip(p, look.ears) : p;
}
const NOLOOK = {}, FACE_ENV = new Map();
function headNormal(F, th, ph, look) {
  const e = 0.004, et = e / Math.max(0.08, Math.cos(ph));
  const a = sub(headAt(F, th + et, ph, look), headAt(F, th - et, ph, look)), b = sub(headAt(F, th, ph + e, look), headAt(F, th, ph - e, look));
  return nrmz([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
}
// n + 1 values from a to b, spaced as 1 / dens
function warp(a, b, n, dens) {
  const M = 400, acc = [0]; for (let k = 1; k <= M; k++) acc.push(acc[k - 1] + dens(a + (b - a) * (k - 0.5) / M));
  const out = []; for (let j = 0; j <= n; j++) { const t = acc[M] * j / n; let k = 1; while (k < M && acc[k] < t) k++; out.push(a + (b - a) * (k - 1 + (t - acc[k - 1]) / (acc[k] - acc[k - 1] || 1)) / M); }
  return out;
}
// the cut: the body's triangles whose middle lies above it are the head's. On the neck, above the stand collar's top
// (skin_dress.js Y.collarHi 0.523) and below the jaw
const CUT = 0.527;
// [faces10] Under a designed face (faceMesh) the cut is lower, at the foot of the neck: the base's neck is a handful of
// large triangles of three parts (collar, torso, neck) whose normals the reshaping rebuilds from those triangles, and
// lit it in patches with a hard kink where they met the head's rings; the neck is built there instead (neckGrid)
const NECK_CUT = 0.507;
// by level of detail: columns round the head and rings up it, and how much denser each is over the face (LOD 1, seen
// from above at the game's camera, keeps the crown and the back of the head round)
// (NB: the blur, in the field's cells, of the field the vertices' normals are taken from: a triangle as coarse as the
//  level's can only carry forms as broad as itself, and a nose's steep side sampled sharp at one corner and spread
//  over a cheek-wide triangle reads as a smudge; EAR: columns and rings drawn to the ears, for the Court's points)
const HEAD_RES = [[20, 10, 1.4, 1.0], [10, 5, 0.5, 0], [5, 3, 0.3, 0]], NB = [1.6, 3.2, 5], EAR = [[2, 2, 1], [0.8, 0.5, 0], [0, 0, 0]];
const BLURRED = new Map();
function blurred(F, sg) { if (!sg) return F; const k = F.O.join() + ':' + sg; if (!BLURRED.has(k)) BLURRED.set(k, Object.assign({}, F, { R: blurField(F.R, F.nt, F.np, sg), raw: F.raw || F })); return BLURRED.get(k); }
const HEADS = new Map();
// the figures by kind, as their dress modules made them ({ FG, DR }): for the tools that look at a head without a
// browser (dev/facelook.mjs)
export const FIGURES = new Map();
function withHead(B, build, look) {
  const key = build + ':' + (look.key || ''); if (HEADS.has(key)) return HEADS.get(key);
  const F = HF[build], hb = B.bones.indexOf('head'), nb = B.bones.indexOf('neck'), hp = B.parts.indexOf('head');
  const thOf = (p) => Math.atan2(p[0] - F.O[0], p[2] - F.O[2]), phOf = (p) => Math.atan2(p[1] - F.O[1], Math.hypot(p[0] - F.O[0], p[2] - F.O[2]));
  const lods = B.lods.map((L, li) => {
    const P = (i) => [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], faceL = !!(look.face && look.face.mesh[li]);
    // 1. the body without its head, and the edge the cut leaves (one loop round the neck)
    const keep = [], cutT = new Uint8Array(L.tris);
    for (let t = 0; t < L.tris; t++) {
      const v = [L.idx[t * 3], L.idx[t * 3 + 1], L.idx[t * 3 + 2]], c = [0, 1, 2].map((k) => (L.pos[v[0] * 3 + k] + L.pos[v[1] * 3 + k] + L.pos[v[2] * 3 + k]) / 3);
      // (under a designed face also the neck's column down to NECK_CUT, not the shoulders' slope beside it)
      if ((c[1] > CUT && Math.abs(c[0]) < 0.06) || (faceL && c[1] > NECK_CUT && Math.hypot(c[0], c[2] - NECK.zc) < NECK.cutR)) cutT[t] = 1; else keep.push(t);
    }
    const half = new Map();
    for (const t of keep) for (let k = 0; k < 3; k++) { const a = L.idx[t * 3 + k], b = L.idx[t * 3 + (k + 1) % 3]; half.set(a + ',' + b, 1); }
    const next = new Map();       // the kept side's edges with no twin: a -> b
    for (const t of keep) for (let k = 0; k < 3; k++) { const a = L.idx[t * 3 + k], b = L.idx[t * 3 + (k + 1) % 3]; if (!half.has(b + ',' + a)) next.set(a, b); }
    const loop = [], start = next.keys().next().value; let v = start;
    do { loop.push(v); v = next.get(v); } while (v !== undefined && v !== start && loop.length <= next.size);
    if (loop.length !== next.size) throw new Error('skin_figure: the cut round the neck is not one loop (' + loop.length + ' of ' + next.size + ')');
    // in order of theta, rising
    const lth = loop.map((i) => thOf(P(i)));
    let turn = 0; for (let k = 0; k < loop.length; k++) { let d = lth[(k + 1) % loop.length] - lth[k]; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; turn += d; }
    if (turn < 0) { loop.reverse(); lth.reverse(); }
    let k0 = 0; for (let k = 1; k < loop.length; k++) if (lth[k] < lth[k0]) k0 = k;
    const bl = loop.slice(k0).concat(loop.slice(0, k0)), bth = bl.map((i) => thOf(P(i))), bph = bl.map((i) => phOf(P(i)));
    if (faceL) {
      // (the body's own neck under the cut, for the neck's fit: the corners of the triangles taken off, below the jaw)
      const nv = new Set(); for (let t = 0; t < L.tris; t++) if (cutT[t]) for (let k = 0; k < 3; k++) { const i = L.idx[t * 3 + k]; if (L.pos[i * 3 + 1] < 0.534) nv.add(i); }
      return faceMesh(B, L, li, F, look, { keep, bl, bth, bph, hb, nb, hp, thOf, phOf, P, nv: [...nv], np: B.parts.indexOf('neck') });
    }
    // 2. the head's rings: columns denser over the face, rings denser from the chin to the brow; the first ring just
    //    above the cut's highest point near each column
    const [NT0, NR, CW, RW, CWW = 0.95, RC = -0.2, RWW = 0.6] = (look.res || HEAD_RES)[li], [EC, ER, EN] = look.ears ? EAR[li] : [0, 0, 0], NT = NT0 + 2 * EN, FN = blurred(F, NB[li]);
    const cols = warp(-Math.PI, Math.PI, NT, (t) => 1 + CW * Math.exp(-((t / CWW) ** 2)) + EC * Math.exp(-(((Math.abs(t) - 1.7) / 0.22) ** 2))).slice(0, NT);
    const env = cols.map((t) => {
      // the cut's height at t (between the loop's corners either side), or its highest corner within the column's reach
      let m = -2; const w = Math.PI / NT * 1.6;
      for (let k = 0; k < bl.length; k++) {
        const k1 = (k + 1) % bl.length; let d = t - bth[k], s = bth[k1] - bth[k];
        d -= Math.floor(d / (2 * Math.PI)) * 2 * Math.PI; s -= Math.floor(s / (2 * Math.PI)) * 2 * Math.PI;
        if (d <= s) m = Math.max(m, bph[k] + (bph[k1] - bph[k]) * (s > 1e-9 ? d / s : 0));
        let e = bth[k] - t; e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(e) < w) m = Math.max(m, bph[k]);
      }
      return Math.max(m + 0.025, fieldLow(F, t));
    });
    const e0 = env.reduce((a, b) => a + b) / NT, fr = warp(e0, Math.PI / 2, NR, (p) => 1 + RW * Math.exp(-(((p - RC) / RWW) ** 2)) + ER * Math.exp(-(((p - 0.3) / 0.35) ** 2))).map((p) => (p - e0) / (Math.PI / 2 - e0));
    const pos = Array.from(L.pos), nrm = Array.from(L.nrm), bi = Array.from(L.bi), bw = Array.from(L.bw), key = Array.from(L.key);
    let nk = Math.max(...L.key) + 1;
    const add = (th, ph) => {
      const p = headAt(F, th, ph, look), n = ph > 1.55 ? [0, 1, 0] : headNormal(FN, th, ph, look), w = fieldAt(F, th, ph)[1], i = pos.length / 3;
      pos.push(...p); nrm.push(...n); key.push(nk++);
      const wh = Math.round(w * 255); bi.push(hb, nb, 0, 0); bw.push(wh, 255 - wh, 0, 0);
      return i;
    };
    const first = pos.length / 3, ring = [];
    for (let j = 1; j < NR; j++) ring.push(cols.map((t, i) => add(t, env[i] + (Math.PI / 2 - env[i]) * fr[j])));
    const pole = add(0, Math.PI / 2);
    // 3. the triangles: the kept body, the cut's edge zipped to the first ring, ring to ring, the crown's fan; each
    //    turned to face out from the centre
    const idx = [], part = [];
    for (const t of keep) { idx.push(L.idx[t * 3], L.idx[t * 3 + 1], L.idx[t * 3 + 2]); part.push(L.part[t]); }
    const tri = (a, b, c) => {
      const A = pos.slice(a * 3, a * 3 + 3), Bq = pos.slice(b * 3, b * 3 + 3), C = pos.slice(c * 3, c * 3 + 3), n = (() => { const u = sub(Bq, A), w = sub(C, A); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; })();
      // (out as the corners' own normals face, where they agree with the triangle's plane: on the neck, well below the
      //  head's centre, the direction from the centre points mostly down, and a steep triangle at the nape was judged
      //  by a slight tilt, turned inside out and culled, a sliver of the sky showing down the back of the neck [fig13];
      //  the direction from the centre where they do not)
      const s3 = [0, 1, 2].map((q) => nrm[a * 3 + q] + nrm[b * 3 + q] + nrm[c * 3 + q]), dn = (n[0] * s3[0] + n[1] * s3[1] + n[2] * s3[2]) / (Math.hypot(...n) * Math.hypot(...s3) + 1e-15);
      const m = [(A[0] + Bq[0] + C[0]) / 3 - F.O[0], 0, (A[2] + Bq[2] + C[2]) / 3 - F.O[2]], o = [m[0], (A[1] + Bq[1] + C[1]) / 3 - F.O[1], m[2]];
      if (Math.abs(dn) > 0.25 ? dn < 0 : n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) idx.push(a, c, b); else idx.push(a, b, c);
      part.push(hp);
    };
    {
      const r1 = ring[0]; let a = 0, b = 0;
      const ta = (k) => bth[k % bl.length] + 2 * Math.PI * Math.floor(k / bl.length), tb = (k) => cols[k % NT] + 2 * Math.PI * Math.floor(k / NT);
      while (a < bl.length || b < NT) {
        if (a < bl.length && (b >= NT || ta(a + 1) <= tb(b + 1))) { tri(bl[a % bl.length], bl[(a + 1) % bl.length], r1[b % NT]); a++; }
        else { tri(bl[a % bl.length], r1[(b + 1) % NT], r1[b % NT]); b++; }
      }
    }
    for (let j = 0; j + 1 < ring.length; j++) for (let i = 0; i < NT; i++) { const a = ring[j][i], b = ring[j][(i + 1) % NT], c = ring[j + 1][(i + 1) % NT], d = ring[j + 1][i]; tri(a, b, c); tri(a, c, d); }
    for (let i = 0; i < NT; i++) tri(ring[ring.length - 1][i], ring[ring.length - 1][(i + 1) % NT], pole);
    // the cut's edge shaded as the head above it (it lies on the same surface), so no line of light marks the join
    for (const i of bl) { const p = P(i); nrm.splice(i * 3, 3, ...headNormal(FN, thOf(p), phOf(p), look)); }
    const verts = pos.length / 3;
    return Object.assign({}, L, { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), bi: Uint8Array.from(bi), bw: Uint8Array.from(bw), key: Int32Array.from(key),
      idx: Uint32Array.from(idx), part: Uint8Array.from(part), tris: idx.length / 3, verts, uv: null, head0: first, rim: bl });
  });
  const out = Object.assign({}, B, { lods, build }); HEADS.set(key, out); return out;
}
// [faces10] The neck under a designed face, from the cut at its foot (NECK_CUT) to a ring just under the jaw, where
// the face's grid takes over: one smooth column of skin on a grid of its own (NECK: columns round, rings up), so it is
// lit evenly from the jaw to the collar. Its form: the base's own neck and the head's surface just under the jaw,
// fitted by a smooth surface round an upright axis (its distance from the axis in a few terms of the angle round it
// and the height), and on it only what a neck has: the two soft cords from behind the ears down to the notch between
// the collarbones, and the hollow of that notch. The corners' normals are that surface's own; their weights pass from
// the body's at the foot to the head's at the top. Returns the top ring (bl, bth, bph: the corners and their angles
// round the head's centre, rising from the back) for the face's grid, the triangles, and the end of the neck's corners.
const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const NECK = { cols: 20, rings: 4, zc: -0.003, cutR: 0.026, cord: 0.0007, notch: 0.001 };
function neckGrid(L, F, look, C, A) {
  const { pos, nrm, bi, bw, key } = A, TAU = 2 * Math.PI, P = C.P, zc = NECK.zc;
  const thN = (p) => Math.atan2(p[0], p[2] - zc), rN = (p) => Math.hypot(p[0], p[2] - zc);
  // 1. the fit: r(theta, y) = sum over m 0..3, k 0..2 of c * cos(m theta) * Y^k (the same on both sides)
  const data = [];
  const add = (p, w) => data.push([thN(p), p[1], rN(p), w]);
  for (const i of C.nv) add(P(i), 1);
  for (const i of C.bl) add(P(i), 1);
  const phY = (th, y) => { let a = fieldLow(F, th) + 0.01, b = 0.4; if (headAt(F, th, a, look)[1] > y) return null; for (let k = 0; k < 22; k++) { const c = (a + b) / 2; if (headAt(F, th, c, look)[1] < y) a = c; else b = c; } return (a + b) / 2; };
  for (let k = 0; k < 48; k++) { const th = -Math.PI + TAU * (k + 0.5) / 48; for (const y of [0.531, 0.535]) { const ph = phY(th, y); if (ph !== null) add(headAt(F, th, ph, look), 3); } }
  const NM = 4, NY = 3, NP = NM * NY, Yn = (y) => (Math.min(0.54, Math.max(0.5, y)) - 0.52) / 0.015;
  const basis = (th, y) => { const out = [], Y = Yn(y); for (let m = 0; m < NM; m++) for (let k = 0; k < NY; k++) out.push(Math.cos(m * th) * Y ** k); return out; };
  const M = Array.from({ length: NP }, () => new Float64Array(NP + 1));
  for (const [th, y, r, w] of data) { const b = basis(th, y); for (let i = 0; i < NP; i++) { for (let j = 0; j < NP; j++) M[i][j] += w * b[i] * b[j]; M[i][NP] += w * b[i] * r; } }
  for (let i = 0; i < NP; i++) M[i][i] += 1e-9;
  for (let i = 0; i < NP; i++) { let p = i; for (let r = i + 1; r < NP; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < NP; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= NP; c++) M[r][c] -= f * M[i][c]; } }
  const cf = M.map((row, i) => row[NP] / row[i]);
  // the cords (from behind the ear, |theta| 1.85 at 0.538, to beside the notch, 0.3 at 0.506) and the notch's hollow
  const cordTh = (y) => 0.3 + 1.55 * sm((y - 0.506) / 0.032);
  const R = (th, y) => { const b = basis(th, y); let r = 0; for (let i = 0; i < NP; i++) r += cf[i] * b[i];
    r += NECK.cord * Math.exp(-(((Math.abs(th) - cordTh(y)) / 0.22) ** 2)) * sm((y - 0.504) / 0.005) * sm((0.541 - y) / 0.006);
    r -= NECK.notch * Math.exp(-((th / 0.3) ** 2)) * Math.exp(-(((y - 0.507) / 0.005) ** 2));
    return r; };
  const S = (th, y) => { const r = R(th, y); return [r * Math.sin(th), y, zc + r * Math.cos(th)]; };
  const nS = (th, y) => { const a = sub(S(th + 1e-3, y), S(th - 1e-3, y)), b = sub(S(th, y + 1e-4), S(th, y - 1e-4)); let n = nrmz([b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]]);
    if (n[0] * Math.sin(th) + n[2] * Math.cos(th) < 0) n = n.map((x) => -x); return n; };
  // 2. the foot: the cut's corners in rising angle round the neck; their height by angle, and their weights
  const foot = C.bl.map((i) => ({ i, th: thN(P(i)), y: P(i)[1] })).sort((a, b) => a.th - b.th);
  const footAt = (th) => { const n = foot.length; let k = foot.findIndex((f) => f.th > th); if (k < 0) k = n; const a = foot[(k - 1 + n) % n], b = foot[k % n];
    let s = b.th - a.th, d = th - a.th; s -= Math.floor(s / TAU) * TAU; d -= Math.floor(d / TAU) * TAU; const f = s > 1e-9 ? d / s : 0;
    // (the rings rise from the highest of the foot within a column's reach: a corner of the shoulder's slope standing
    //  above the first ring folded the triangle between them)
    let y = a.y + (b.y - a.y) * f; for (const q of foot) { let e = q.th - th; e -= Math.round(e / TAU) * TAU; if (Math.abs(e) < TAU / NECK.cols * 1.3) y = Math.max(y, q.y); }
    return { y, near: [[a.i, 1 - f], [b.i, f]] }; };
  // (the foot's corners that stand up the neck, at the shoulder's slope, laid on the neck's surface: off it, in or
  //  out, they zigzagged against the first ring and folded a sliver inside out, a dark crack down the neck's side)
  // (with the base's other corners at the same place: its parts meet on seams of doubled corners, and moving one
  //  of the two opened a crack along the seam)
  const twins = new Map(); for (let i = 0; i < L.verts; i++) { const kq = [0, 1, 2].map((q) => Math.round(L.pos[i * 3 + q] * 1e5)).join(); if (!twins.has(kq)) twins.set(kq, []); twins.get(kq).push(i); }
  for (const f of foot) { const k = sm((f.y - NECK_CUT - 0.003) / 0.006); if (k > 0) { const q = S(f.th, f.y), p = P(f.i), kq = [0, 1, 2].map((c) => Math.round(p[c] * 1e5)).join();
    for (const i of twins.get(kq) || [f.i]) for (let c = 0; c < 3; c++) pos[i * 3 + c] = p[c] + (q[c] - p[c]) * k; } }
  for (const f of foot) { const n = nS(f.th, f.y), i = f.i; nrm.splice(i * 3, 3, ...nrmz([nrm[i * 3] + n[0], nrm[i * 3 + 1] + n[1], nrm[i * 3 + 2] + n[2]])); }
  const top = (th) => 0.5285 + 0.006 * sm((Math.abs(th) - 0.9) / 1.0);
  // 3. the corners: rings over the foot, the last the top
  const NE = NECK.cols, NR = NECK.rings, rings = [];
  for (let j = 1; j <= NR; j++) {
    const ring = [];
    for (let k = 0; k < NE; k++) {
      const th = -Math.PI + TAU * k / NE, ft = footAt(th), t = j / NR, y = ft.y + (top(th) - ft.y) * t, p = S(th, y), i = pos.length / 3;
      pos.push(...p); nrm.push(...nS(th, y)); key.push(A.nk());
      // (the weights: the foot's below, between its two corners either side as the ring's place is, so the fitting's
      //  girth moves the first ring as it moves the foot; the head's above)
      const W = new Map(), tw = sm(t);
      for (const [fi, ff] of ft.near) for (let q = 0; q < 4; q++) { const b = L.bi[fi * 4 + q], w = L.bw[fi * 4 + q] / 255 * (1 - tw) * ff; if (w > 0) W.set(b, (W.get(b) || 0) + w); }
      const d = sub(p, F.O), wh = fieldAt(F, Math.abs(Math.atan2(d[0], d[2])), Math.atan2(d[1], Math.hypot(d[0], d[2])))[1];
      W.set(C.hb, (W.get(C.hb) || 0) + tw * wh); W.set(C.nb, (W.get(C.nb) || 0) + tw * (1 - wh));
      const top4 = [...W.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4), sw = top4.reduce((a, e) => a + e[1], 0) || 1;
      const ws = top4.map((e) => Math.round(e[1] / sw * 255)); ws[0] += 255 - ws.reduce((a, b) => a + b, 0);
      for (let q = 0; q < 4; q++) { bi.push(q < top4.length ? top4[q][0] : 0); bw.push(q < top4.length ? ws[q] : 0); }
      ring.push(i);
    }
    rings.push(ring);
  }
  // 4. the triangles: the rows' corners rise in angle and in height alike, so one winding serves them all; it is
  //    chosen by the rings' quads, which face plainly out from the axis (a test per triangle turned some of the
  //    foot's, which lean over onto the shoulder's slope or under the throat, inside out)
  const idx = [], at = (i) => pos.slice(i * 3, i * 3 + 3);
  let flip = 0;
  { let v = 0; for (let k = 0; k < NE; k++) { const A0 = at(rings[0][k]), u = sub(at(rings[0][(k + 1) % NE]), A0), w = sub(at(rings[1][(k + 1) % NE]), A0), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    v += n[0] * A0[0] + n[2] * (A0[2] - zc); } flip = v < 0; }
  const tri = (a, b, c) => { if (flip) idx.push(a, c, b); else idx.push(a, b, c); };
  { const ia = foot.map((f) => f.i), ta = foot.map((f) => f.th), ib = rings[0], tb = ib.map((_, k) => -Math.PI + TAU * k / NE), na = ia.length;
    const Aa = (k) => ta[k % na] + TAU * Math.floor(k / na), Bt = (k) => tb[k % NE] + TAU * Math.floor(k / NE);
    // (both rows from the back: the foot's first corner may lie past the grid's first column)
    let a = 0, b = 0; while (a < na || b < NE) { if (a < na && (b >= NE || Aa(a + 1) <= Bt(b + 1))) { tri(ia[a % na], ia[(a + 1) % na], ib[b % NE]); a++; } else { tri(ia[a % na], ib[(b + 1) % NE], ib[b % NE]); b++; } } }
  for (let j = 0; j + 1 < NR; j++) for (let k = 0; k < NE; k++) { const a = rings[j][k], b = rings[j][(k + 1) % NE], c = rings[j + 1][(k + 1) % NE], d = rings[j + 1][k]; tri(a, b, c); tri(a, c, d); }
  // 5. the top ring for the face's grid, in rising angle round the head's centre from the back
  const T = rings[NR - 1].map((i) => { const d = sub(at(i), F.O); return { i, th: Math.atan2(d[0], d[2]), ph: Math.atan2(d[1], Math.hypot(d[0], d[2])) }; }).sort((a, b) => a.th - b.th);
  return { bl: T.map((t) => t.i), bth: T.map((t) => t.th), bph: T.map((t) => t.ph), idx, end: pos.length / 3 };
}
// [faces8] The head of a designed face (face.js), LOD li, on the face's own grid (look.face.mesh[li].grid): columns
// from the middle of the face round to the back of the head, the same on both sides, and rings from under the jaw to
// the top of the forehead. A face's column stands at a place across the face ({ x }: the nose's side, the eye's
// corners, the mouth's corner), the others at an angle round the head ({ th }); a ring lies at a height ({ y(angle) }:
// the lips' line, the lids, the brow, the jaw's edge), and reaches only as far round as it is wanted ({ to }: the
// mouth's rings stop at the cheek, the ear's behind the ear), so the corners are spent where the features are and the
// triangles' edges run along them. Both halves are triangulated alike (a face that is the same on both sides is not
// lit crooked), and every corner's normal is the mesh's own: the surface's slope at a point is finer than this mesh
// and lit it in smudges. Above the grid a few rings close the crown.
function faceMesh(B, L, li, F, look, C) {
  const { keep, hb, nb, hp, thOf, phOf, P } = C, G = look.face.mesh[li].grid, TAU = 2 * Math.PI;
  const pos = Array.from(L.pos), nrm = Array.from(L.nrm), bi = Array.from(L.bi), bw = Array.from(L.bw), key = Array.from(L.key);
  let nk = Math.max(...L.key) + 1;
  const first = pos.length / 3, mir = new Map();
  // the neck from the cut at its foot to a ring under the jaw (neckGrid); the head's grid is zipped to that ring
  const NG = neckGrid(L, F, look, C, { pos, nrm, bi, bw, key, nk: () => nk++ }), { bl, bth, bph } = NG;
  // the cut's height round the head (as above), on a fine fan of directions
  const NE = 96, envA = [];
  for (let i = 0; i < NE; i++) {
    const t = -Math.PI + TAU * i / NE; let m = -2; const w = Math.PI / 24 * 1.6;
    for (let k = 0; k < bl.length; k++) {
      const k1 = (k + 1) % bl.length; let d = t - bth[k], s = bth[k1] - bth[k];
      d -= Math.floor(d / TAU) * TAU; s -= Math.floor(s / TAU) * TAU;
      if (d <= s) m = Math.max(m, bph[k] + (bph[k1] - bph[k]) * (s > 1e-9 ? d / s : 0));
      let e = bth[k] - t; e -= Math.round(e / TAU) * TAU; if (Math.abs(e) < w) m = Math.max(m, bph[k]);
    }
    envA.push(Math.max(m + 0.025, fieldLow(F, t)));
  }
  // (the higher of the two sides: the grid is the same on both)
  const env1 = (t) => { const u = (t + Math.PI) / TAU * NE, i = Math.floor(u), f = u - i; return envA[((i % NE) + NE) % NE] * (1 - f) + envA[(((i + 1) % NE) + NE) % NE] * f; };
  const env = (t) => Math.max(env1(t), env1(-t));
  const put = (p, th, ph) => {
    const w = fieldAt(F, Math.abs(th), ph)[1], i = pos.length / 3;
    pos.push(...p); nrm.push(0, 1, 0); key.push(nk++);
    const wh = Math.round(w * 255); bi.push(hb, nb, 0, 0); bw.push(wh, 255 - wh, 0, 0);
    return i;
  };
  // a corner at (th >= 0, ph) and its twin on the other side (itself on the middle line)
  const add = (th, ph) => {
    const p = headAt(F, th, ph, look), i = put(p, th, ph);
    if (th < 1e-6 || th > Math.PI - 1e-6) { pos[i * 3] = F.O[0]; mir.set(i, i); return i; }
    const j = put([2 * F.O[0] - p[0], p[1], p[2]], -th, ph); mir.set(i, j); mir.set(j, i); return i;
  };
  // the direction whose place on the head is at height y: at the angle th, or (a face's column) at x across the face
  const phAt = (th, y) => { let a = env(th), b = 1.45; if (headAt(F, th, a, look)[1] >= y) return a; for (let k = 0; k < 22; k++) { const c = (a + b) / 2; if (headAt(F, th, c, look)[1] < y) a = c; else b = c; } return (a + b) / 2; };
  const NC = G.cols.length, NR = G.rings.length, V = [], TH = [], PH = [];
  for (let k = 0; k < NC; k++) {
    const col = G.cols[k]; V.push([]); TH.push([]); PH.push([]);
    let last = -9;
    for (let j = 0; j < NR; j++) {
      const R = G.rings[j]; if ((R.to ?? NC - 1) < k) { V[k].push(-1); TH[k].push(0); PH[k].push(0); continue; }
      let th = col.th ?? Math.min(col.cap ?? 9, Math.atan(col.x / 0.036)), ph;
      if (R.y) {
        ph = phAt(th, R.y(th));
        if (col.x !== undefined && col.x > 0) for (let it = 0; it < 6; it++) { const p = headAt(F, th, ph, look); th = Math.min(col.cap ?? 9, Math.max(0, th + (col.x - (p[0] - F.O[0])) / Math.max(0.01, Math.hypot(p[0] - F.O[0], p[2] - F.O[2])))); ph = phAt(th, R.y(th)); }
      } else { const e = env(th), up = phAt(th, G.rings[j + 1].y(th)); ph = e + (up - e) * R.f; }
      ph = Math.max(ph, last + 0.006); last = ph;
      V[k].push(add(th, ph)); TH[k].push(th); PH[k].push(ph);
    }
  }
  const idx = [], part = [];
  for (const t of keep) { idx.push(L.idx[t * 3], L.idx[t * 3 + 1], L.idx[t * 3 + 2]); part.push(L.part[t]); }
  for (let t = 0; t < NG.idx.length; t += 3) { idx.push(NG.idx[t], NG.idx[t + 1], NG.idx[t + 2]); part.push(C.np >= 0 ? C.np : hp); }
  const nt0 = idx.length / 3;
  const at = (i) => pos.slice(i * 3, i * 3 + 3);
  const tri = (a, b, c) => {
    const A = at(a), Bq = at(b), Cq = at(c), u = sub(Bq, A), w = sub(Cq, A), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const o = [(A[0] + Bq[0] + Cq[0]) / 3 - F.O[0], (A[1] + Bq[1] + Cq[1]) / 3 - F.O[1], (A[2] + Bq[2] + Cq[2]) / 3 - F.O[2]];
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) idx.push(a, c, b); else idx.push(a, b, c);
    part.push(hp);
  };
  // (a triangle and its twin on the other side)
  const tri2 = (a, b, c) => { tri(a, b, c); tri(mir.get(a), mir.get(b), mir.get(c)); };
  // the strip between two neighbouring columns: their corners zipped by ring; where both have the next ring a quad,
  // cut along its shorter diagonal
  for (let k = 0; k + 1 < NC; k++) {
    const A = [], Bc = []; for (let j = 0; j < NR; j++) { if (V[k][j] >= 0) A.push([j, V[k][j]]); if (V[k + 1][j] >= 0) Bc.push([j, V[k + 1][j]]); }
    let a = 0, b = 0;
    while (a < A.length - 1 || b < Bc.length - 1) {
      const ja = a < A.length - 1 ? A[a + 1][0] : 1e9, jb = b < Bc.length - 1 ? Bc[b + 1][0] : 1e9;
      if (ja < jb) { tri2(A[a][1], A[a + 1][1], Bc[b][1]); a++; }
      else if (jb < ja) { tri2(A[a][1], Bc[b + 1][1], Bc[b][1]); b++; }
      else {
        const q = [A[a][1], A[a + 1][1], Bc[b + 1][1], Bc[b][1]], d0 = Math.hypot(...sub(at(q[0]), at(q[2]))), d1 = Math.hypot(...sub(at(q[1]), at(q[3])));
        if (d0 <= d1) { tri2(q[0], q[1], q[2]); tri2(q[0], q[2], q[3]); } else { tri2(q[0], q[1], q[3]); tri2(q[1], q[2], q[3]); }
        a++; b++;
      }
    }
  }
  // a ring of the grid as a closed row in rising angle from the back (-PI)
  const row = (j) => { const i = [V[NC - 1][j]], th = [-Math.PI]; for (let k = NC - 2; k >= 1; k--) { i.push(mir.get(V[k][j])); th.push(-TH[k][j]); } for (let k = 0; k <= NC - 2; k++) { i.push(V[k][j]); th.push(TH[k][j]); } return { i, th }; };
  // two closed rows of corners in rising angle, zipped: the next triangle takes the corner whose angle comes first
  const zip = (ia, ta, ib, tb) => {
    const na = ia.length, nb2 = ib.length, A = (k) => ta[k % na] + TAU * Math.floor(k / na), Bt = (k) => tb[k % nb2] + TAU * Math.floor(k / nb2);
    let a = 0, b = 0;
    while (a < na || b < nb2) {
      if (a < na && (b >= nb2 || A(a + 1) <= Bt(b + 1))) { tri(ia[a % na], ia[(a + 1) % na], ib[b % nb2]); a++; }
      else { tri(ia[a % na], ib[(b + 1) % nb2], ib[b % nb2]); b++; }
    }
  };
  // (the same for two rows that are alike on both sides: the half from the face's middle to the back, and its twin)
  const zipSym = (Ra, Rb) => {
    const half = (R) => { const i = [], th = []; for (let k = 0; k < R.i.length; k++) if (R.th[k] > -1e-6) { i.push(R.i[k]); th.push(Math.max(0, R.th[k])); } i.push(R.i[0]); th.push(Math.PI); return { i, th }; };
    const A = half(Ra), Bh = half(Rb); let a = 0, b = 0;
    while (a < A.i.length - 1 || b < Bh.i.length - 1) {
      if (a < A.i.length - 1 && (b >= Bh.i.length - 1 || A.th[a + 1] <= Bh.th[b + 1])) { tri2(A.i[a], A.i[a + 1], Bh.i[b]); a++; }
      else { tri2(A.i[a], Bh.i[b + 1], Bh.i[b]); b++; }
    }
  };
  { const R0 = row(0); zip(bl, bth, R0.i, R0.th); }
  // the crown: rings of evenly spaced corners between the grid's top ring and the pole
  let top = row(NR - 1); const phTop = (th) => { const a = Math.abs(th); let k = 0; while (k < NC - 2 && TH[k + 1][NR - 1] < a) k++; const t0 = TH[k][NR - 1], t1 = TH[k + 1][NR - 1], f = t1 > t0 ? Math.min(1, Math.max(0, (a - t0) / (t1 - t0))) : 0; return PH[k][NR - 1] + (PH[k + 1][NR - 1] - PH[k][NR - 1]) * f; };
  for (const [f, n] of G.crown) {
    const R = { i: [], th: [] }, hv = [];
    for (let k = 0; k <= n / 2; k++) { const th = Math.PI * k / (n / 2), e = phTop(th); hv.push([add(th, e + (Math.PI / 2 - e) * f), th]); }
    R.i.push(hv[n / 2][0]); R.th.push(-Math.PI);
    for (let k = n / 2 - 1; k >= 1; k--) { R.i.push(mir.get(hv[k][0])); R.th.push(-hv[k][1]); }
    for (let k = 0; k < n / 2; k++) { R.i.push(hv[k][0]); R.th.push(hv[k][1]); }
    zipSym(top, R); top = R;
  }
  { const pole = add(0, Math.PI / 2); for (let i = 0; i < top.i.length; i++) tri(top.i[i], top.i[(i + 1) % top.i.length], pole); }
  // the normals: each head corner's from the triangles round it, by their angles at it (the neck's corners keep the
  // neck's own smooth surface's)
  {
    const acc = new Float64Array(pos.length);
    for (let t = nt0; t < idx.length / 3; t++) {
      const v = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]], Q = v.map(at), u = sub(Q[1], Q[0]), w = sub(Q[2], Q[0]);
      const n = nrmz([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
      for (let c = 0; c < 3; c++) {
        const e1 = nrmz(sub(Q[(c + 1) % 3], Q[c])), e2 = nrmz(sub(Q[(c + 2) % 3], Q[c])), ang = Math.acos(Math.max(-1, Math.min(1, e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2])));
        for (let q = 0; q < 3; q++) acc[v[c] * 3 + q] += n[q] * ang;
      }
    }
    for (let i = NG.end; i < pos.length / 3; i++) { const n = nrmz([acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2]]); if (mir.get(i) === i) n[0] = 0; nrm.splice(i * 3, 3, ...nrmz(n)); }
  }
  const verts = pos.length / 3;
  return Object.assign({}, L, { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), bi: Uint8Array.from(bi), bw: Uint8Array.from(bw), key: Int32Array.from(key),
    idx: Uint32Array.from(idx), part: Uint8Array.from(part), tris: idx.length / 3, verts, uv: null, head0: first, rim: C.bl });
}
export function figure(spec = {}) {
  const P = H.preset(spec.preset || 'rifleman'), SK = H.skeleton(P), look = { ears: spec.ears || 0, fey: spec.fey || 0, hair: spec.hair && spec.hair.lift, sculpt: spec.sculpt && spec.sculpt.out, res: spec.headRes, face: spec.face || null, key: [spec.face ? spec.face.key : '', spec.ears || 0, spec.fey || 0, spec.hair ? spec.hair.key : '', spec.sculpt ? spec.sculpt.key : '', spec.headRes ? JSON.stringify(spec.headRes) : ''].join() };
  const HB = withHead(BODIES[spec.build || 'm'], spec.build || 'm', look);
  // 1. in base space: the hands closed, the cloth draped (drape(), below), the swells along the normals
  const pre = Object.assign({}, HB, { lods: HB.lods.map((L, li) => {
    const pos = Float32Array.from(L.pos), hand = new Uint8Array(L.verts);
    for (let t = 0; t < L.tris; t++) if (HB.parts[L.part[t]] === 'hand') for (let k = 0; k < 3; k++) hand[L.idx[t * 3 + k]] = 1;
    if (spec.fist) for (let i = 0; i < L.verts; i++) if (hand[i]) pos.set(fist([L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], spec.fist), i * 3);
    if (spec.cloth) drape(HB, L, pos, spec.cloth);
    // the swells last, so that their steps (a cuff, a gaiter's top) stand on the draped cloth
    if (spec.swell) for (let i = 0; i < L.verts; i++) {
      const p = [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], n = [L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]], d = spec.swell(p, n);
      for (let k = 0; k < 3; k++) pos[i * 3 + k] += n[k] * d;
    }
    // (fig22) and a reshaping of its own where a swell along the normals cannot make the form: the Concord's boots, whose
    // toe box the base's bare forefoot (a slab a hundredth of a tile thick, the toes modelled) has no height for
    if (spec.morph) {
      const fb = ['foot_L', 'toe_L', 'foot_R', 'toe_R'].map((b) => HB.bones.indexOf(b));
      for (let i = 0; i < L.verts; i++) {
        let wf = 0; for (let k = 0; k < 4; k++) if (fb.includes(L.bi[i * 4 + k])) wf += L.bw[i * 4 + k] / 255;
        const q = spec.morph([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], wf, li);
        if (q) pos.set(q, i * 3);
      }
    }
    return Object.assign({}, L, { pos });
  }) });
  // 2. onto the preset's skeleton (lengths, girth), 3. the heroic scalings on its own bones
  const fit = BASE.fitTo(pre, SK.bones, { girth: spec.girth || 1, key: JSON.stringify([spec.preset, spec.girth, spec.fist]) + Math.random() });
  const shaped = spec.scale ? BASE.reshape(fit, spec.scale) : fit;
  // (reshape rebuilds the normals from the triangles; the head keeps the field's own, which the head's even scaling
  //  leaves as they are)
  if (shaped !== fit) shaped.lods.forEach((L, k) => {
    const h0 = HB.lods[k].head0, N = fit.lods[k].nrm; L.nrm.set(N.subarray(h0 * 3), h0 * 3);
    for (const i of HB.lods[k].rim) L.nrm.set(N.subarray(i * 3, i * 3 + 3), i * 3);
  });
  const FG = { P, SK, B: shaped, base: HB, build: spec.build || 'm', lods: [], head: { F: HF[spec.build || 'm'], look }, fp: spec.facePage || null };
  for (let k = 0; k < 3; k++) FG.lods.push(unwrap(HB, HB.lods[k], shaped.lods[k], k === 0 ? spec.facePage : null));
  FG.arms = armPlanes(HB);
  return FG;
}
// ---- cloth over the body: the anatomy smoothed away where the clothes cover it, the cloth hanging. Each garment is a
// tube round an upright axis (base space: the base stands with its arms and legs straight down); the surface's
// distance from the axis is gathered on a grid (angle round the axis x height) and every vertex under the garment is
// moved straight out from the axis to the garment's envelope, never in:
//   tunic { top, belt, hem, flare }: above the belt the chest and belly with their hollows filled (the largest
//     distance near each grid cell, up to `top`, under the armpits); below it the skirt, falling from the hips (the
//     largest distance between the vertex's height and the belt) and flaring by `flare` at the hem; the backs and
//     outsides of the thighs above the hem join it, their insides (toward the other leg) are left
//   trousers { top, bottom, bag }: each leg falls from the widest of the thigh (the largest distance above, tapering
//     to 0.8 of it at `bottom`) to the gaiter's top, `bag` more just above it; never across the middle of the body
//   sleeves { top, bottom }: the arm's hollows filled (the largest distance near each cell), fading out toward `top`
//     (the shoulder, which the skin keeps)
// o.cloth: { tunic, trousers, sleeves } (heights in base tiles; any may be left out)
const NA = 40, DY = 0.004;
function drape(HB, L, pos, c) {
  const part = new Array(L.verts);
  for (let t = 0; t < L.tris; t++) for (let k = 0; k < 3; k++) part[L.idx[t * 3 + k]] = HB.parts[L.part[t]];
  const regionOf = (i) => REG[part[i]] || 'trunk';
  // one garment: who (i) -> weight 0..1 or 0, axis [x, z], env(grid, a, y) -> target distance
  function tube(who, ax, env) {
    const sel = [];
    for (let i = 0; i < L.verts; i++) { const w = who(i); if (w > 0) sel.push([i, w]); }
    if (!sel.length) return;
    let y0 = 1e9, y1 = -1e9; for (const [i] of sel) { y0 = Math.min(y0, pos[i * 3 + 1]); y1 = Math.max(y1, pos[i * 3 + 1]); }
    const NY = Math.max(1, Math.ceil((y1 - y0) / DY) + 1), G = new Float32Array(NA * NY);
    const polar = (i) => { const dx = pos[i * 3] - ax[0], dz = pos[i * 3 + 2] - ax[1]; return [Math.atan2(dx, dz), Math.hypot(dx, dz), dx, dz]; };
    const ai = (a) => ((Math.round((a + Math.PI) / (2 * Math.PI) * NA) % NA) + NA) % NA, yi = (y) => Math.max(0, Math.min(NY - 1, Math.round((y - y0) / DY)));
    for (const [i] of sel) { const [a, r] = polar(i), k = yi(pos[i * 3 + 1]) * NA + ai(a); G[k] = Math.max(G[k], r); }
    const grid = { at: (a, y) => G[yi(y) * NA + ai(a)], NY, y0, max(a, ya, yb, da = 1) { let m = 0; const A = ai(a); for (let j = yi(ya); j <= yi(yb); j++) for (let d = -da; d <= da; d++) m = Math.max(m, G[j * NA + ((A + d) % NA + NA) % NA]); return m; } };
    const out = [];
    for (const [i, w] of sel) {
      const [a, r, dx, dz] = polar(i), t = env(grid, a, pos[i * 3 + 1], i);
      if (!(t > r) || r < 1e-6) continue;
      const nr = r + (t - r) * w; out.push([i, ax[0] + dx / r * nr, ax[1] + dz / r * nr]);
    }
    for (const [i, x, z] of out) { pos[i * 3] = x; pos[i * 3 + 2] = z; }
  }
  const sm1 = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
  if (c.sleeves) for (const s of [1, -1]) {
    const S = c.sleeves;
    tube((i) => (regionOf(i) === 'arm' && part[i] !== 'hand' && Math.sign(pos[i * 3]) === s && pos[i * 3 + 1] > S.bottom && pos[i * 3 + 1] < S.top ? sm1((S.top - pos[i * 3 + 1]) / 0.03) : 0),
      [0.078 * s, -0.005], (g, a, y) => g.max(a, y - 0.016, y + 0.016) + 0.001);
  }
  if (c.trousers) for (const s of [1, -1]) {
    const T = c.trousers;
    tube((i) => (regionOf(i) === 'leg' && Math.sign(pos[i * 3]) === s && pos[i * 3 + 1] > T.bottom && pos[i * 3 + 1] < T.top ? 1 : 0), [0.033 * s, 0], (g, a, y, i) => {
      const k = (y - T.bottom) / (T.top - T.bottom), t = g.max(a, y, T.top, 1) * (0.8 + 0.2 * k) + (T.bag || 0) * sm1(1 - (y - T.bottom) / 0.02);
      // the inside of the leg: never past the middle of the body
      const dx = Math.sin(a), lim = dx * s < -0.3 ? (0.033 - 0.004) / Math.abs(dx) : 1;
      return Math.min(t, lim);
    });
  }
  if (c.tunic) {
    const U = c.tunic;
    tube((i) => {
      const y = pos[i * 3 + 1], r = regionOf(i);
      if (y < U.hem || y > U.top) return 0;
      if (r === 'leg') { const n = [L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]], s = Math.sign(pos[i * 3]); return y < U.belt && n[0] * s > -0.4 ? 1 : 0; }
      return r === 'trunk' ? sm1((U.top - y) / 0.02) : 0;
    }, [0, -0.006], (g, a, y) => {
      // above the belt: the hollows filled, and the waist no narrower than most of the chest above it (a tunic hangs
      // from the chest, it is not taken in at the waist)
      if (y >= U.belt) return Math.max(g.max(a, y - 0.014, y + 0.014), 0.94 * g.max(a, y, U.top, 0));
      return g.max(a, y, U.belt + 0.004, 1) * (1 + U.flare * (U.belt - y) / (U.belt - U.hem));
    });
  }
}

// the hand closed round a grip: the fingers below the knuckles turned in toward the palm (the base's hands hang open,
// fingers down, palms in); the thumb (forward of the palm) left
function fist(p, k) {
  const side = Math.sign(p[0]), kn = 0.258;
  if (Math.abs(p[0]) < 0.05 || p[1] > kn || p[2] > 0.012) return p;     // above the knuckles, or the thumb
  // about the knuckle line (along z): a fingertip straight below it swings in toward the body (-side x)
  const a = -side * Math.min(1.7, (kn - p[1]) / 0.012) * k, c = Math.cos(a), s = Math.sin(a), ox = 0.078 * side - side * 0.006, dx = p[0] - ox, dy = p[1] - kn;
  return [ox + dx * c - dy * s, kn + dx * s + dy * c, p[2]];
}
// [fig13] Where the painters are told a point is on the arm and where on the trunk. A texel's region was its
// triangle's, so whatever a painter puts across the shoulder (the Rifleman's shoulder strap and cross strap, the
// Engineer's braces, a cape's edge, a sleeve's top) ended on the base's own seam between the two parts, a zigzag of
// its triangles' edges, torn up close. Near that seam the painters are now told by a plane fitted to it (each side's
// own: through the seam's corners at the shoulder, facing the arm), so the line lies smooth across the triangles; elsewhere, by the
// triangle as before. ({ c, n, r }: the seam's middle, the plane's normal, the seam's reach from its middle)
function armPlanes(HB) {
  const L = HB.lods[0], key = (i) => [0, 1, 2].map((q) => Math.round(L.pos[i * 3 + q] * 1e5)).join(), E = new Map(), out = {};
  for (let t = 0; t < L.tris; t++) {
    const r = REG[HB.parts[L.part[t]]] || 'trunk'; if (r !== 'arm' && r !== 'trunk') continue;
    for (let k = 0; k < 3; k++) {
      const a = L.idx[t * 3 + k], b = L.idx[t * 3 + (k + 1) % 3], ka = key(a), kb = key(b), e = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      if (!E.has(e)) E.set(e, { r: new Set(), v: [a, b] }); E.get(e).r.add(r);
    }
  }
  for (const side of [1, -1]) {
    const pts = [], arm = [0, 0, 0]; let na = 0;
    for (const { r, v } of E.values()) if (r.size === 2) for (const i of v) if (L.pos[i * 3] * side > 0.02 && L.pos[i * 3 + 1] > 0.4) pts.push([L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]]);
    for (let t = 0; t < L.tris; t++) if (REG[HB.parts[L.part[t]]] === 'arm') for (let k = 0; k < 3; k++) { const i = L.idx[t * 3 + k]; if (L.pos[i * 3] * side > 0) { for (let q = 0; q < 3; q++) arm[q] += L.pos[i * 3 + q]; na++; } }
    if (pts.length < 6 || !na) continue;
    const c = [0, 1, 2].map((q) => pts.reduce((a, p) => a + p[q], 0) / pts.length), C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - c[i]) * (p[j] - c[j]);
    // (the plane's normal: the covariance's least direction, the cross of its two greatest, found by power iteration)
    const mv = (M, v) => M.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
    const big = (M) => { let v = [0.6, 0.5, 0.4]; for (let it = 0; it < 80; it++) v = nrmz(mv(M, v)); return v; };
    const e1 = big(C), l1 = mv(C, e1).reduce((a, x, i) => a + x * e1[i], 0), C2 = C.map((row, i) => row.map((x, j) => x - l1 * e1[i] * e1[j])), e2 = big(C2);
    let n = nrmz([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    const ac = arm.map((x) => x / na); if ((ac[0] - c[0]) * n[0] + (ac[1] - c[1]) * n[1] + (ac[2] - c[2]) * n[2] < 0) n = n.map((x) => -x);
    out[side] = { c, n, r: Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))) };
  }
  return out;
}
// one LOD's mesh with its own UVs: each triangle on its region's island, the vertices of triangles across a seam
// copied at u + 1; p0 (the base's place) kept per vertex for the painters
function unwrap(HB, L0, L, fp) {
  const position = [], normal = [], uv = [], uvh = [], joints = [], weights = [], p0 = [], n0 = [], index = [], isl = [], hd = [];
  const map = new Map();
  const vert = (v, island, region, side, shift) => {
    const key = v + ':' + island + ':' + shift; let j = map.get(key); if (j !== undefined) return j;
    j = position.length / 3; map.set(key, j);
    const b = [L0.pos[v * 3], L0.pos[v * 3 + 1], L0.pos[v * 3 + 2]];
    for (let q = 0; q < 3; q++) { position.push(L.pos[v * 3 + q]); normal.push(L.nrm[v * 3 + q]); p0.push(b[q]); n0.push(L0.nrm[v * 3 + q]); }
    const u = proj(region, side, b, HB); u[0] += shift;
    // (uvh: the place on the head's island, also for the face page's vertices: the far levels' painting and the
    //  shared face shells use it)
    const pg = island === 'face' ? facePage(fp, u, b) : toPage(island, u), ph = island === 'face' ? toPage('head', u) : pg;
    uv.push(pg[0], pg[1]); uvh.push(ph[0], ph[1]);
    for (let q = 0; q < 4; q++) { joints.push(L.bi[v * 4 + q]); weights.push(L.bw[v * 4 + q] / 255); }
    return j;
  };
  for (let t = 0; t < L.tris; t++) {
    const vs = [L.idx[t * 3], L.idx[t * 3 + 1], L.idx[t * 3 + 2]], part = HB.parts[L.part[t]], region = REG[part] || 'trunk';
    const cx = (L0.pos[vs[0] * 3] + L0.pos[vs[1] * 3] + L0.pos[vs[2] * 3]) / 3, side = cx >= 0 ? 1 : -1;
    let island = islOf(region, side);
    if (fp && island === 'head') {
      const c = [1, 2].map((q) => (L0.pos[vs[0] * 3 + q] + L0.pos[vs[1] * 3 + q] + L0.pos[vs[2] * 3 + q]) / 3);
      // (every corner on the page: a triangle chosen by its middle put corners past the page's edge, and the page's
      //  last texels were drawn out across the cheek in streaks)
      if (c[0] > fp.y0 && c[0] < fp.y1 && vs.every((v) => { const y = L0.pos[v * 3 + 1]; return y > fp.y0 && y < fp.y1 && Math.abs(Math.atan2(L0.pos[v * 3] - AX.head[0], L0.pos[v * 3 + 2] - AX.head[1])) < fp.th; })) island = 'face';
    }
    const us = vs.map((v) => proj(region, side, [L0.pos[v * 3], L0.pos[v * 3 + 1], L0.pos[v * 3 + 2]], HB)[0]);
    const wrap = Math.max(...us) - Math.min(...us) > 0.5;
    // (on an island with room at its sides, the way that overflows it least: the high side's corners taken below 0,
    //  or the low side's past 1. A designed head has an edge on the seam itself, at the back of the head: a triangle
    //  on the low side of it took its seam corners down to 0, where one pushed up past 1 left a dark line down the nape;
    //  the head's island now repeats, [fig13], and either way reads the same paint)
    const low = wrap && !PERIODIC(island) && -Math.min(...us.map((u) => (u > 0.5 ? u - 1 : u))) - 0.03 < Math.max(...us.map((u) => (u < 0.5 ? u + 1 : u))) - 1.09;
    for (let k = 0; k < 3; k++) index.push(vert(vs[k], island, region, side, low ? (us[k] > 0.5 ? -1 : 0) : wrap && us[k] < 0.5 ? 1 : 0));
    isl.push(island); hd.push(vs.some((v) => v >= L0.head0) ? 1 : 0);
  }
  return { position, normal, uv, uvh, joints, weights, p0, n0, index, isl, hd, bones: HB.bones };
}
// the face page's place of a point: the head's projection (u round, the height) over the selected front, the page's
// edges kept clear by a few texels (every corner of a face-page triangle is inside the selection)
function facePage(fp, u, b) {
  const U = 0.5 + (u[0] - 0.5) * Math.PI / fp.th, V = (b[1] - fp.y0) / (fp.y1 - fp.y0), m = 0.02;
  return [m + (1 - 2 * m) * U, m + (1 - 2 * m) * V];
}

// ---- the rig's bones as the model's
export function bones(K, FG) {
  const J = {}; for (const b of FG.SK.bones) J[b.name] = b.head;
  for (const b of FG.SK.bones) { if (b.name === 'root') continue; K.bone(b.name, { parent: b.parent, pos: sub(b.head, J[b.parent]) }); }
  return J;
}

// ---- the skin: one geometry a page, its painted layer
const PAINTERS = new Map();
export function skin(K, FG, lod, o) {
  const THREE = K.THREE, m = FG.lods[Math.min(2, Math.max(0, lod))], M = K.M;
  PAINTERS.set(o.name, { FG, o });
  for (const page of PAGES) {
    const idx = [];
    // (FG.hidden(p0): a corner under something a dress puts on over the skin (the boots); a triangle whose corners all
    //  are is not drawn at LOD 0, where the boots are: it cannot be seen, and it could only come through)
    const hid = FG.hidden ? (v) => FG.hidden([m.p0[v * 3], m.p0[v * 3 + 1], m.p0[v * 3 + 2]]) : null;
    for (let t = 0; t < m.isl.length; t++) if (ISL[m.isl[t]][0] === page && !(hid && lod === 0 && hid(m.index[t * 3]) && hid(m.index[t * 3 + 1]) && hid(m.index[t * 3 + 2]))) idx.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]);
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
    g.setIndex(idx); g.userData.keepNormals = true;
    const name = o.name + '.' + page, nm = o.name;
    const LAY = o.outline ? null : K.layer(name, { albedo: (c, S) => paintPage(nm, page, c, S, 'albedo'), team: (c, S) => paintPage(nm, page, c, S, 'team'), height: (c, S) => paintPage(nm, page, c, S, 'height') });
    const mat = o.outline ? M.custom({ name: 'outline', color: 0x050505, rough: 1 }) : M.custom({ name, color: 0xffffff, layer: LAY, team: 1, rough: o.rough ?? 0.85, bump: o.bump ?? 0.6, grime: 0, ao: o.ao ?? 0.5 });
    K.skin(g, mat, { names: m.bones, index: Uint8Array.from(m.joints), weight: Float32Array.from(m.weights) }, { label: o.name + '.skin' });
  }
  // (what a dress puts on with the skin: the Concord's boots, skin_dress.js)
  if (FG.addOns) for (const f of FG.addOns) f(K, FG, lod, o);
}

// a shell over part of the skin (a face variant): the triangles of LOD lod whose corners all pass o.select(p0, n0)
// (the head island's only), a hair above the skin along its normals, painted by o.paint on a layer of its own named
// o.name (the same name, the same painting: kinds share a shell's layer), shown by o.variant / hidden by o.unless
export function shell(K, FG, lod, o) {
  const THREE = K.THREE, m = FG.lods[Math.min(2, Math.max(0, lod))], M = K.M;
  if (!PAINTERS.has(o.name)) PAINTERS.set(o.name, { FG, o: { paint: o.paint } });
  const ok = (i) => o.select([m.p0[i * 3], m.p0[i * 3 + 1], m.p0[i * 3 + 2]], [m.n0[i * 3], m.n0[i * 3 + 1], m.n0[i * 3 + 2]]);
  const idx = [];
  for (let t = 0; t < m.isl.length; t++) {
    if (m.isl[t] !== 'head' && m.isl[t] !== 'face') continue;
    const v = [m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]];
    if (v.every(ok)) idx.push(...v);
  }
  if (!idx.length) return;
  const pos = m.position.slice(), off = o.offset ?? 0.0005;
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) pos[i + k] += m.normal[i + k] * off;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uvh, 2));          // (the head's island: shells are shared)
  g.setIndex(idx); g.userData.keepNormals = true;
  const nm = o.name, LAY = K.layer(nm, { albedo: (c, S) => paintPage(nm, 'limbs', c, S, 'albedo'), height: (c, S) => paintPage(nm, 'limbs', c, S, 'height') });
  const mat = M.custom({ name: nm, color: 0xffffff, layer: LAY, rough: 0.85, bump: 0.6, grime: 0, ao: 0.5 });
  K.skin(g, mat, { names: m.bones, index: Uint8Array.from(m.joints), weight: Float32Array.from(m.weights) }, { label: 'face', variant: o.variant, unless: o.unless });
}

// the context the procedural body's builders (view3d/parts/body.js) hand to the kit laid on a figure (capes, yokes,
// overalls, straps): its joints, dims, skin weights by region, and the trunk's sections measured on this skin (the
// draped cloth included), so that what lies on the body lies on this one
export function context(K, FG, kind) {
  const F = BODY.ctx(K, kind, { preset: FG.P, fey: !!FG.P.fey, build: FG.build }), m = FG.lods[0], ring0 = F.ring, cache = new Map();
  // [court6] the fitted LOD 0 skin itself, for cloth that lies on it (court_hunt.js hunterCape conforms its top to it)
  F.skinMesh = m;
  F.ring = (region, y) => {
    if (region !== 'torso') return ring0(region, y);
    const key = Math.round(y * 2000); if (cache.has(key)) return cache.get(key);
    let x1 = 0, z0 = 1, z1 = -1, n = 0;
    for (let t = 0; t < m.isl.length; t++) {
      if (m.isl[t] !== 'trunk') continue;
      for (let k = 0; k < 3; k++) {
        const i = m.index[t * 3 + k], Y = m.position[i * 3 + 1]; if (Math.abs(Y - y) > 0.006) continue;
        x1 = Math.max(x1, Math.abs(m.position[i * 3])); z0 = Math.min(z0, m.position[i * 3 + 2]); z1 = Math.max(z1, m.position[i * 3 + 2]); n++;
      }
    }
    const r0 = ring0(region, y), cz = n ? (z0 + z1) / 2 : r0.c[2];
    const r = n ? { c: [0, y, cz], rx: Math.max(x1, r0.rx), rf: Math.max(z1 - cz, r0.rf), rb: Math.max(cz - z0, r0.rb) } : r0;
    cache.set(key, r); return r;
  };
  // the trunk's sections the body's own builders read (a skirt, a cloak: body.js lerpRing), widened to this skin
  F.TORSO = F.TORSO.map((R) => { const r = F.ring('torso', R.y); return Object.assign({}, R, { rx: Math.max(R.rx, r.rx), rf: Math.max(R.rf, r.c[2] + r.rf - R.zc), rb: Math.max(R.rb, R.zc - (r.c[2] - r.rb)) }); });
  // the head as body.js's F.headInfo gives it (court_hunt.js's hoods, antlers and circlet are built on it), measured on
  // this skin: in the head bone's frame, y0 the chin's height and hh the chin to the crown, z0 the skull's middle
  // (the procedural head is centred on its bone; this one sits a little forward of it)
  { const CH = LM.face.chin[0], J = F.J.head; let top = -1, chin = 9, z0 = 1, z1 = -1;
    for (let i = 0; i < m.p0.length / 3; i++) if (m.p0[i * 3 + 1] > 0.53) top = Math.max(top, m.position[i * 3 + 1]);
    for (const c of slice(FG, CH, (q) => q[2] > 0.02)) chin = Math.min(chin, c.p[1]);
    for (const c of slice(FG, LM.eyeL.c[1] + 0.021)) { z0 = Math.min(z0, c.p[2]); z1 = Math.max(z1, c.p[2]); }
    const hh = top + 0.002 - chin, y0 = chin - J[1];
    F.headInfo = { y0, hh, eyeY: y0 + 0.5 * hh, crownY: y0 + hh, k: hh / 0.142, z0: (z0 + z1) / 2 - J[2] + 0.06 * hh };
  }
  return F;
}

// the head's section at a height of the base at rest (y0, base tiles): where LOD 0's head edges cross it, each as
// { p: the fitted figure's place, q: the base's }, those whose q passes keep. (The head's rings are spaced as its level
// of detail wants, so a section is found on the edges, not by vertices that happen to lie near a height.)
export function slice(FG, y0, keep = () => true) {
  const m = FG.lods[0], out = [], seen = new Set();
  for (let t = 0; t < m.isl.length; t++) {
    if (m.isl[t] !== 'head') continue;
    for (let k = 0; k < 3; k++) {
      const a = m.index[t * 3 + k], b = m.index[t * 3 + (k + 1) % 3], ya = m.p0[a * 3 + 1], yb = m.p0[b * 3 + 1];
      if ((ya - y0) * (yb - y0) > 0 || ya === yb) continue;
      const key = Math.min(a, b) + ',' + Math.max(a, b); if (seen.has(key)) continue; seen.add(key);
      const s = (y0 - ya) / (yb - ya), L = (A, i) => A[a * 3 + i] + (A[b * 3 + i] - A[a * 3 + i]) * s;
      const q = [L(m.p0, 0), L(m.p0, 1), L(m.p0, 2)];
      if (keep(q)) out.push({ p: [L(m.position, 0), L(m.position, 1), L(m.position, 2)], q });
    }
  }
  return out;
}

// the fitted figure's head as a map from the base at rest (base tiles) to the model, for headgear made on the head's
// own surface: a point is carried by the LOD 0 head triangle nearest it (its foot on the triangle by the fitted
// triangle's corners, so that what is laid on the skin follows the skin as drawn; the rest of the way out scaled as
// the head is). (The head's skin weights are soft, part of it on the neck, so no one affine map would do.)
export function headMap(FG) {
  if (FG._hm) return FG._hm;
  const m = FG.lods[0], tris = [], P0 = (i) => [m.p0[i * 3], m.p0[i * 3 + 1], m.p0[i * 3 + 2]], PF = (i) => [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (let t = 0; t < m.isl.length; t++) if (m.isl[t] === 'head') tris.push([m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]]);
  // the head's scale: the fitted triangles' size against the base's
  let a0 = 0, a1 = 0;
  for (const v of tris) { const c0 = (A) => Math.hypot(...((u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]])(sub(A(v[1]), A(v[0])), sub(A(v[2]), A(v[0])))); if (P0(v[0])[1] > 0.56) { a0 += c0(P0); a1 += c0(PF); } }
  const sc = Math.sqrt(a1 / a0);
  FG._hm = (q) => {
    let best = null, bd = 1e9;
    for (const v of tris) {
      const A = P0(v[0]), e1 = sub(P0(v[1]), A), e2 = sub(P0(v[2]), A), w = sub(q, A);
      const d11 = dot(e1, e1), d12 = dot(e1, e2), d22 = dot(e2, e2), den = d11 * d22 - d12 * d12; if (den < 1e-14) continue;
      let b = (d22 * dot(w, e1) - d12 * dot(w, e2)) / den, c = (d11 * dot(w, e2) - d12 * dot(w, e1)) / den;
      b = Math.max(0, b); c = Math.max(0, c); if (b + c > 1) { const k = b + c; b /= k; c /= k; }
      const f = [A[0] + e1[0] * b + e2[0] * c, A[1] + e1[1] * b + e2[1] * c, A[2] + e1[2] * b + e2[2] * c], d = Math.hypot(...sub(q, f));
      if (d < bd) { bd = d; best = [v, 1 - b - c, b, c, f]; }
    }
    const [v, a, b, c, f] = best, F0 = PF(v[0]), F1 = PF(v[1]), F2 = PF(v[2]);
    return [0, 1, 2].map((k) => a * F0[k] + b * F1[k] + c * F2[k] + (q[k] - f[k]) * sc);
  };
  return FG._hm;
}
// the surface of the head at rest (base tiles, as the kind wears it) at a direction from its centre (theta round the
// vertical, 0 the face, +x left; phi up), or straight out through a point q; and its normal there
export function headPoint(FG, th, ph, o = {}) { const F = FG.head.F, look = Object.assign({}, FG.head.look, o); return { p: headAt(F, th, ph, look), n: headNormal(F, th, ph, look) }; }
export function headSurface(FG, q) { const d = sub(q, FG.head.F.O); return headPoint(FG, Math.atan2(d[0], d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))).p; }

// ---- the painter: rasterise LOD 0's triangles of the page into the base's place and normal per texel, colour each
// texel by the model's paint, spread the colour a few texels past the islands' edges (no dark seams in mip levels)
const RAST = new Map();
function raster(nm, page, S) {
  const key = nm + page + S; if (RAST.has(key)) return RAST.get(key);
  const { FG } = PAINTERS.get(nm), m = FG.lods[0];
  const P = new Float32Array(S * S * 3), N = new Float32Array(S * S * 3), R = new Int8Array(S * S).fill(-1), SD = new Int8Array(S * S);
  // (each texel's triangle and its column as that triangle's corners place it, past the page's edge on a repeating
  //  island: the painter samples inside a texel through them, below)
  const T = new Int32Array(S * S).fill(-1), UX = new Int16Array(S * S);
  const RN = ['head', 'trunk', 'arm', 'leg'], TR = new Map();
  const tri = (t) => {
    let q = TR.get(t); if (q) return q;
    const isl = m.isl[t], fh = isl === 'face' && page === 'limbs';     // (the face page's triangles on the head's island too)
    const region = isl === 'head' || isl === 'face' ? 'head' : isl === 'trunk' ? 'trunk' : isl.startsWith('arm') ? 'arm' : 'leg', side = isl.endsWith('_1') ? -1 : 1;
    const v = [m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]];
    const UV = fh ? m.uvh : m.uv, X = v.map((i) => UV[i * 2] * S), Y = v.map((i) => (1 - UV[i * 2 + 1]) * S);
    const den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]);
    // (on a repeating island a seam triangle's texels past the page's edge are painted at its other edge, where the
    //  repeat reads them)
    q = { region, side, v, X, Y, den, per: PERIODIC(fh ? 'head' : isl) }; TR.set(t, q); return q;
  };
  // the base's place and normal at (px, py) on the page in triangle t, or null outside it (out: [p, n] written to P, N
  // at k when given, else returned)
  const at = (t, px, py, k, o) => {
    const { v, X, Y, den } = tri(t);
    const a = ((Y[1] - Y[2]) * (px - X[2]) + (X[2] - X[1]) * (py - Y[2])) / den, b = ((Y[2] - Y[0]) * (px - X[2]) + (X[0] - X[2]) * (py - Y[2])) / den, c = 1 - a - b;
    if (a < -0.02 || b < -0.02 || c < -0.02) return false;
    const PP = o ? o.p : P, NN = o ? o.n : N, kk = o ? 0 : k;
    for (let q = 0; q < 3; q++) {
      PP[kk * 3 + q] = a * m.p0[v[0] * 3 + q] + b * m.p0[v[1] * 3 + q] + c * m.p0[v[2] * 3 + q];
      NN[kk * 3 + q] = a * m.n0[v[0] * 3 + q] + b * m.n0[v[1] * 3 + q] + c * m.n0[v[2] * 3 + q];
    }
    // on the rebuilt head the painter is given the field's own surface and normal at the texel's direction, not the
    // flat triangle's (the ear's point, drawn out of the field, keeps the triangle's)
    if (m.hd[t]) {
      const F = FG.head.F, d = [PP[kk * 3] - F.O[0], PP[kk * 3 + 1] - F.O[1], PP[kk * 3 + 2] - F.O[2]], th = Math.atan2(d[0], d[2]), ph = Math.atan2(d[1], Math.hypot(d[0], d[2]));
      const lk = Object.assign({}, FG.head.look, { ears: 0 }), q = headAt(F, th, ph, lk), E = FG.head.look.ears;
      // (only where the field's point is the texel's own: on the neck below the ear the direction from the head's
      //  centre meets the ear, whose paint the neck then wore. [fig12] every figure, not only those with a face page:
      //  the kinds on the older head wore dark marks down the side of the neck under the ear)
      const near = Math.hypot(...sub(q, [PP[kk * 3], PP[kk * 3 + 1], PP[kk * 3 + 2]])) < 0.0015;
      if (near && ph > fieldLow(F, th) && (!E || Math.hypot(...sub(earTip(q, E), q)) < 1e-4)) { PP.set(q, kk * 3); NN.set(headNormal(F, th, ph, lk), kk * 3); }
    }
    return true;
  };
  // the region the painter is told (above, armPlanes): near the shoulder's seam by the side of its plane the point is
  // on; on the trunk and the head the side by the point's own x, not the triangle's middle
  const regAt = (region, side, x, y, z) => {
    if (region !== 'arm' && region !== 'trunk') return [region, region === 'head' ? (x >= 0 ? 1 : -1) : side];
    const sd = x >= 0 ? 1 : -1, A = FG.arms && FG.arms[sd];
    if (A && Math.hypot(x - A.c[0], y - A.c[1], z - A.c[2]) < A.r * 1.4) return [(x - A.c[0]) * A.n[0] + (y - A.c[1]) * A.n[1] + (z - A.c[2]) * A.n[2] > 0 ? 'arm' : 'trunk', sd];
    return [region, region === 'trunk' ? sd : side];
  };
  for (let t = 0; t < m.isl.length; t++) {
    const isl = m.isl[t], fh = isl === 'face' && page === 'limbs';
    if (ISL[isl][0] !== page && !fh) continue;
    const { region, side, X, Y, den, per } = tri(t); if (Math.abs(den) < 1e-9) continue;
    const x0 = per ? Math.floor(Math.min(...X)) : Math.max(0, Math.floor(Math.min(...X))), x1 = per ? Math.ceil(Math.max(...X)) : Math.min(S - 1, Math.ceil(Math.max(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(S - 1, Math.ceil(Math.max(...Y)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * S + (per ? ((x % S) + S) % S : x);
      if (!at(t, x + 0.5, y + 0.5, k)) continue;
      const rs = regAt(region, side, P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
      R[k] = RN.indexOf(rs[0]); SD[k] = rs[1]; T[k] = t; UX[k] = x;
    }
  }
  const out = { P, N, R, SD, RN, T, UX, at, tri, regAt }; RAST.set(key, out); return out;
}
// [fig13] Edges anti-aliased: a texel whose colour differs from a neighbour's (a region's edge: a beard's, a strap's,
// a collar's) is painted again as the mean of AA x AA points inside it, each on its own triangle (the texel's, or a
// neighbour's where the point lies past the texel's own), so the edge is drawn where it lies on the body and not cut
// to whole texels, the stair steps it had up close. About one texel in eight is an edge's: the painting takes about
// three times as long (done once, when the layers are shipped), the layers a few per cent more bytes.
const AA = 4, AA_D = 10, NB3 = [0, 1, -1];
function paintPage(nm, page, ctx, S, mode) {
  const { o } = PAINTERS.get(nm), F = raster(nm, page, S), img = ctx.createImageData(S, S), D = img.data, has = new Uint8Array(S * S);
  const val = (r) => (mode === 'albedo' ? r.c : mode === 'team' ? [Math.round((r.team || 0) * 255)] : [Math.max(0, Math.min(255, Math.round(128 + (r.h || 0) * 100)))]);
  const put = (k, c) => { if (c.length === 3) { D[k * 4] = c[0]; D[k * 4 + 1] = c[1]; D[k * 4 + 2] = c[2]; } else D[k * 4] = D[k * 4 + 1] = D[k * 4 + 2] = c[0]; D[k * 4 + 3] = 255; };
  for (let k = 0; k < S * S; k++) {
    if (F.R[k] < 0) continue;
    const p = [F.P[k * 3], F.P[k * 3 + 1], F.P[k * 3 + 2]], n = nrmz([F.N[k * 3], F.N[k * 3 + 1], F.N[k * 3 + 2]]);
    put(k, val(o.paint(p, n, F.RN[F.R[k]], F.SD[k]))); has[k] = 1;
  }
  // the edges' texels, found on the first painting, then painted again from points inside them
  const edge = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = y * S + x; if (!has[k]) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
      const j = Y * S + X; if (!has[j]) continue;
      if (Math.abs(D[k * 4] - D[j * 4]) + Math.abs(D[k * 4 + 1] - D[j * 4 + 1]) + Math.abs(D[k * 4 + 2] - D[j * 4 + 2]) > AA_D) { edge.push(k); break; }
    }
  }
  const sp = { p: new Float64Array(3), n: new Float64Array(3) }, res = [];
  for (const k of edge) {
    const x = k % S, y = (k - x) / S, acc = [0, 0, 0]; let w = 0;
    for (let i = 0; i < AA; i++) for (let j = 0; j < AA; j++) {
      const fx = (i + 0.5) / AA, fy = (j + 0.5) / AA;
      // (the texel's own triangle, else a neighbour's, in the column that triangle's corners give it)
      let ok = false, side = F.SD[k], reg = F.R[k];
      for (const dy of NB3) { for (const dx of NB3) {
        const Y = y + dy, X = x + dx; if (Y < 0 || Y >= S) continue;
        const j2 = Y * S + ((X % S) + S) % S; if (F.T[j2] < 0) continue;
        if (F.at(F.T[j2], F.UX[j2] - dx + fx, y + fy, 0, sp)) { const q = F.tri(F.T[j2]), rs = F.regAt(q.region, q.side, sp.p[0], sp.p[1], sp.p[2]); ok = true; side = rs[1]; reg = F.RN.indexOf(rs[0]); break; }
      } if (ok) break; }
      if (!ok) continue;
      const c = val(o.paint([sp.p[0], sp.p[1], sp.p[2]], nrmz([sp.n[0], sp.n[1], sp.n[2]]), F.RN[reg], side));
      for (let q = 0; q < c.length; q++) acc[q] += c[q]; w++;
    }
    if (w) res.push([k, acc.slice(0, mode === 'albedo' ? 3 : 1).map((a) => Math.round(a / w))]);
  }
  for (const [k, c] of res) put(k, c);
  // spread past the islands' edges, four texels (round the side on a repeating island's rows)
  const WR = new Uint8Array(S), wr = (y) => WR[y];
  for (const i in ISL) if (ISL[i][0] === page && PERIODIC(i)) for (let y = Math.floor(ISL[i][2] * S); y < ISL[i][4] * S; y++) WR[y] = 1;
  for (let it = 0; it < 4; it++) {
    const nx = has.slice();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = y * S + x; if (has[k]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let X = x + dx; const Y = y + dy; if (wr(y)) X = (X + S) % S; if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
        const j = Y * S + X; if (!has[j]) continue;
        D[k * 4] = D[j * 4]; D[k * 4 + 1] = D[j * 4 + 1]; D[k * 4 + 2] = D[j * 4 + 2]; D[k * 4 + 3] = 255; nx[k] = 1; break;
      }
    }
    has.set(nx);
  }
  ctx.putImageData(img, 0, 0);
}
export const preset = (FG) => FG.P;
export const presetOf = (kind) => H.preset(kind);
// (for the tools that dump the painted pages to look at)
export const _paint = (nm, page, ctx, S, mode) => paintPage(nm, page, ctx, S, mode);
