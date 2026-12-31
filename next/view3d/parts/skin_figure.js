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
const KR = globalThis.SF_KR || { head: 0, trunk: -0.5, arm: 0, leg: 0 };
function raw(region, side, p) {
  const a = AX[region], cx = a[0] * side, cz = a[1], dx = p[0] - cx, dz = p[2] - cz, r = Math.hypot(dx, dz), v = p[1] + KR[region] * r;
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
      const v = L.idx[t * 3 + k], p = [L.pos[v * 3], L.pos[v * 3 + 1], L.pos[v * 3 + 2]], y = raw(region, p[0] >= 0 ? 1 : -1, p)[1];
      const r = VR[region] || (VR[region] = [1e9, -1e9]); r[0] = Math.min(r[0], y); r[1] = Math.max(r[1], y);
    }
  }
  VRS.set(B, VR); return VR;
}
function proj(region, side, p, B = HB) { const q = raw(region, side, p), r = vrOf(B)[region]; return [q[0], (q[1] - r[0]) / (r[1] - r[0])]; }
const islOf = (region, side) => (region === 'arm' || region === 'leg' ? region + (side > 0 ? '1' : '_1') : region);
// island (u, v) to page (u, v) (v up, as mesh UVs): u from -0.03 to 1.09 across the island (room for the seam's wrap)
function toPage(isl, uv) {
  const [, x0, y0, x1, y1] = ISL[isl], U = (uv[0] + 0.03) / 1.12, V = Math.max(0, Math.min(1, uv[1])) * 0.96 + 0.02;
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
  let r = fieldAt(F, th, ph)[0];
  const c = Math.cos(ph), d = [Math.sin(th) * c, Math.sin(ph), Math.cos(th) * c];
  let p = [F.O[0] + d[0] * r, F.O[1] + d[1] * r, F.O[2] + d[2] * r];
  if (look.fey) { const k = 1 - look.fey * Math.max(0, Math.min(1, (0.558 - p[1]) / 0.018)) * Math.max(0, Math.min(1, (p[2] + 0.01) / 0.02)); p[0] = F.O[0] + (p[0] - F.O[0]) * k; }
  if (look.hair) { const h = look.hair(p); if (h > 0) p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h]; }
  // [concord6] a kind's own modelling of the face: tiles out (or in) along the direction at the skin's place p
  if (look.sculpt) { const h = look.sculpt(p); if (h) p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h]; }
  return look.ears ? earTip(p, look.ears) : p;
}
const NOLOOK = {};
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
// by level of detail: columns round the head and rings up it, and how much denser each is over the face (LOD 1, seen
// from above at the game's camera, keeps the crown and the back of the head round)
// (NB: the blur, in the field's cells, of the field the vertices' normals are taken from: a triangle as coarse as the
//  level's can only carry forms as broad as itself, and a nose's steep side sampled sharp at one corner and spread
//  over a cheek-wide triangle reads as a smudge; EAR: columns and rings drawn to the ears, for the Court's points)
const HEAD_RES = [[20, 10, 1.4, 1.0], [10, 5, 0.5, 0], [5, 3, 0.3, 0]], NB = [1.6, 3.2, 5], EAR = [[2, 2, 1], [0.8, 0.5, 0], [0, 0, 0]];
const BLURRED = new Map();
function blurred(F, sg) { const k = F.O.join() + ':' + sg; if (!BLURRED.has(k)) BLURRED.set(k, Object.assign({}, F, { R: blurField(F.R, F.nt, F.np, sg) })); return BLURRED.get(k); }
const HEADS = new Map();
function withHead(B, build, look) {
  const key = build + ':' + (look.key || ''); if (HEADS.has(key)) return HEADS.get(key);
  const F = HF[build], hb = B.bones.indexOf('head'), nb = B.bones.indexOf('neck'), hp = B.parts.indexOf('head');
  const thOf = (p) => Math.atan2(p[0] - F.O[0], p[2] - F.O[2]), phOf = (p) => Math.atan2(p[1] - F.O[1], Math.hypot(p[0] - F.O[0], p[2] - F.O[2]));
  const lods = B.lods.map((L, li) => {
    const P = (i) => [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]];
    // 1. the body without its head, and the edge the cut leaves (one loop round the neck)
    const keep = [], cutT = new Uint8Array(L.tris);
    for (let t = 0; t < L.tris; t++) {
      const v = [L.idx[t * 3], L.idx[t * 3 + 1], L.idx[t * 3 + 2]], c = [0, 1, 2].map((k) => (L.pos[v[0] * 3 + k] + L.pos[v[1] * 3 + k] + L.pos[v[2] * 3 + k]) / 3);
      if (c[1] > CUT && Math.abs(c[0]) < 0.06) cutT[t] = 1; else keep.push(t);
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
      const m = [(A[0] + Bq[0] + C[0]) / 3 - F.O[0], 0, (A[2] + Bq[2] + C[2]) / 3 - F.O[2]], o = [m[0], (A[1] + Bq[1] + C[1]) / 3 - F.O[1], m[2]];
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) idx.push(a, c, b); else idx.push(a, b, c);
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
  const out = Object.assign({}, B, { lods }); HEADS.set(key, out); return out;
}
export function figure(spec = {}) {
  const P = H.preset(spec.preset || 'rifleman'), SK = H.skeleton(P), look = { ears: spec.ears || 0, fey: spec.fey || 0, hair: spec.hair && spec.hair.lift, sculpt: spec.sculpt && spec.sculpt.out, res: spec.headRes, key: [spec.ears || 0, spec.fey || 0, spec.hair ? spec.hair.key : '', spec.sculpt ? spec.sculpt.key : '', spec.headRes ? JSON.stringify(spec.headRes) : ''].join() };
  const HB = withHead(BODIES[spec.build || 'm'], spec.build || 'm', look);
  // 1. in base space: the hands closed, the cloth draped (drape(), below), the swells along the normals
  const pre = Object.assign({}, HB, { lods: HB.lods.map((L) => {
    const pos = Float32Array.from(L.pos), hand = new Uint8Array(L.verts);
    for (let t = 0; t < L.tris; t++) if (HB.parts[L.part[t]] === 'hand') for (let k = 0; k < 3; k++) hand[L.idx[t * 3 + k]] = 1;
    if (spec.fist) for (let i = 0; i < L.verts; i++) if (hand[i]) pos.set(fist([L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], spec.fist), i * 3);
    if (spec.cloth) drape(HB, L, pos, spec.cloth);
    // the swells last, so that their steps (a cuff, a gaiter's top) stand on the draped cloth
    if (spec.swell) for (let i = 0; i < L.verts; i++) {
      const p = [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]], n = [L.nrm[i * 3], L.nrm[i * 3 + 1], L.nrm[i * 3 + 2]], d = spec.swell(p, n);
      for (let k = 0; k < 3; k++) pos[i * 3 + k] += n[k] * d;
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
      if (c[0] > fp.y0 && c[0] < fp.y1 && Math.abs(Math.atan2(cx - AX.head[0], c[1] - AX.head[1])) < fp.th) island = 'face';
    }
    const us = vs.map((v) => proj(region, side, [L0.pos[v * 3], L0.pos[v * 3 + 1], L0.pos[v * 3 + 2]], HB)[0]);
    const wrap = Math.max(...us) - Math.min(...us) > 0.5;
    for (let k = 0; k < 3; k++) index.push(vert(vs[k], island, region, side, wrap && us[k] < 0.5 ? 1 : 0));
    isl.push(island); hd.push(vs.some((v) => v >= L0.head0) ? 1 : 0);
  }
  return { position, normal, uv, uvh, joints, weights, p0, n0, index, isl, hd, bones: HB.bones };
}
// the face page's place of a point: the head's projection (u round, the height) over the selected front, the page's
// edges kept for the corners of the triangles at the selection's edge (selected by their middles)
function facePage(fp, u, b) {
  const U = 0.5 + (u[0] - 0.5) * Math.PI / fp.th, V = (b[1] - fp.y0) / (fp.y1 - fp.y0), m = 0.07;
  return [m + (1 - 2 * m) * U, m + (1 - 2 * m) * Math.max(-0.05, Math.min(1.05, V))];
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
    for (let t = 0; t < m.isl.length; t++) if (ISL[m.isl[t]][0] === page) idx.push(m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]);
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
  const RN = ['head', 'trunk', 'arm', 'leg'];
  for (let t = 0; t < m.isl.length; t++) {
    const isl = m.isl[t], fh = isl === 'face' && page === 'limbs';     // (the face page's triangles on the head's island too)
    if (ISL[isl][0] !== page && !fh) continue;
    const region = isl === 'head' || isl === 'face' ? 'head' : isl === 'trunk' ? 'trunk' : isl.startsWith('arm') ? 'arm' : 'leg', side = isl.endsWith('_1') ? -1 : 1;
    const v = [m.index[t * 3], m.index[t * 3 + 1], m.index[t * 3 + 2]];
    const UV = fh ? m.uvh : m.uv, X = v.map((i) => UV[i * 2] * S), Y = v.map((i) => (1 - UV[i * 2 + 1]) * S);
    const x0 = Math.max(0, Math.floor(Math.min(...X))), x1 = Math.min(S - 1, Math.ceil(Math.max(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(S - 1, Math.ceil(Math.max(...Y)));
    const den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(den) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const a = ((Y[1] - Y[2]) * (px - X[2]) + (X[2] - X[1]) * (py - Y[2])) / den, b = ((Y[2] - Y[0]) * (px - X[2]) + (X[0] - X[2]) * (py - Y[2])) / den, c = 1 - a - b;
      if (a < -0.02 || b < -0.02 || c < -0.02) continue;
      const k = y * S + x;
      for (let q = 0; q < 3; q++) {
        P[k * 3 + q] = a * m.p0[v[0] * 3 + q] + b * m.p0[v[1] * 3 + q] + c * m.p0[v[2] * 3 + q];
        N[k * 3 + q] = a * m.n0[v[0] * 3 + q] + b * m.n0[v[1] * 3 + q] + c * m.n0[v[2] * 3 + q];
      }
      // on the rebuilt head the painter is given the field's own surface and normal at the texel's direction, not the
      // flat triangle's (the ear's point, drawn out of the field, keeps the triangle's)
      if (m.hd[t]) {
        const F = FG.head.F, d = [P[k * 3] - F.O[0], P[k * 3 + 1] - F.O[1], P[k * 3 + 2] - F.O[2]], th = Math.atan2(d[0], d[2]), ph = Math.atan2(d[1], Math.hypot(d[0], d[2]));
        const lk = Object.assign({}, FG.head.look, { ears: 0 }), q = headAt(F, th, ph, lk), E = FG.head.look.ears;
        // (a face-page figure only where the field's point is the texel's own: on the neck below the ear the direction
        //  from the head's centre meets the ear, whose paint the neck then wore)
        const near = !FG.fp || Math.hypot(...sub(q, [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]])) < 0.0015;
        if (near && ph > fieldLow(F, th) && (!E || Math.hypot(...sub(earTip(q, E), q)) < 1e-4)) { P.set(q, k * 3); N.set(headNormal(F, th, ph, lk), k * 3); }
      }
      R[k] = RN.indexOf(region); SD[k] = side;
    }
  }
  const out = { P, N, R, SD, RN }; RAST.set(key, out); return out;
}
function paintPage(nm, page, ctx, S, mode) {
  const { o } = PAINTERS.get(nm), F = raster(nm, page, S), img = ctx.createImageData(S, S), D = img.data, has = new Uint8Array(S * S);
  for (let k = 0; k < S * S; k++) {
    if (F.R[k] < 0) continue;
    const p = [F.P[k * 3], F.P[k * 3 + 1], F.P[k * 3 + 2]], n = nrmz([F.N[k * 3], F.N[k * 3 + 1], F.N[k * 3 + 2]]);
    const r = o.paint(p, n, F.RN[F.R[k]], F.SD[k]);
    if (mode === 'albedo') { D[k * 4] = r.c[0]; D[k * 4 + 1] = r.c[1]; D[k * 4 + 2] = r.c[2]; }
    else if (mode === 'team') { const t = Math.round((r.team || 0) * 255); D[k * 4] = D[k * 4 + 1] = D[k * 4 + 2] = t; }
    else { const h = Math.round(128 + (r.h || 0) * 100); D[k * 4] = D[k * 4 + 1] = D[k * 4 + 2] = Math.max(0, Math.min(255, h)); }
    D[k * 4 + 3] = 255; has[k] = 1;
  }
  // spread past the islands' edges, four texels
  for (let it = 0; it < 4; it++) {
    const nx = has.slice();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = y * S + x; if (has[k]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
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
