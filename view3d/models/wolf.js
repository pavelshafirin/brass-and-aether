// The Dire Wolf, from a sculpted base: Quaternius's CC0 wolf (view3d/base/wolf.bin, dev/basemesh.js; licence in
// view3d/base/SOURCES.md), its joints read off its own armature, skinned by bone heat to the shared four-legged rig
// (view3d/anim/quadruped.js, preset 'wolf') and reposed to the rig's rest. Clips are wolf_loft.js's (the code-built
// wolf before it, on the same rig), with the head and neck carried low (pose below).
// L2, a maned hunter: head and jaw 1.35 times, a heavy neck and ruff, a deep brisket (the chest's keel let down) and
// a tucked waist (the belly drawn up and in, a morph on the sculpt), limbs 1.3 times thicker, paws 1.45, a full brush.
// L4: one painted atlas (wolf_b.skin) on a mirrored loft: u along the body's midline from the nose to the tail's tip,
// v round it from the spine (0) to the belly (1), the same for both sides, so the spine and the belly are the mirror's
// fold lines and carry no seam. Its coat is wolf_loft.js's (models/wolf_art.js), carried over point by point (below).
// A second layer (wolf_b.fur) holds two alpha-cut tufts for the edge cards: the mane ridge (cards in three rows from
// the nape to mid-back), the ruff and the brush.
// L6: the owner's colour where wolf_art.js puts it: the broad blocks over the shoulders and the croup.
// A pack is not eight copies: each animal wears one of three coats by its id (COATS below).
import * as QUAD from '../anim/quadruped.js';
import * as BASE from '../base.js';
import * as WOLF from './wolf_loft.js';
import * as WA from './wolf_art.js';
import { SPRITES as GS, paintGearAlbedo, paintGearTeam } from './boar_art.js';

const SK = QUAD.skeleton(QUAD.PRESETS.wolf), BONE = {};
for (const b of SK.bones) BONE[b.name] = b;
const RAW = await BASE.load('wolf');
export const HEROIC = {
  head: { s: 1.35 }, jaw: { s: 1.35 }, earL: { s: 1.25 }, earR: { s: 1.25 },
  neck0: { c: 1.5 }, neck1: { c: 1.45 }, chest: { c: 1.3 }, spineF: { c: 1.15 },
  tail0: { c: 1.4 }, tail1: { c: 1.7 }, tail2: { c: 1.9 }, tail3: { c: 1.7 },
};
for (const S of ['L', 'R']) Object.assign(HEROIC, {
  ['scap' + S]: { c: 1.15 }, ['hum' + S]: { c: 1.3 }, ['rad' + S]: { c: 1.3 }, ['metaF' + S]: { c: 1.3 }, ['toeF' + S]: { s: 1.45 },
  ['fem' + S]: { c: 1.25 }, ['tib' + S]: { c: 1.3 }, ['metaH' + S]: { c: 1.3 }, ['toeH' + S]: { s: 1.45 },
});
const bell = (z, a, b) => (z <= a || z >= b ? 0 : Math.sin(Math.PI * (z - a) / (b - a)));
const clamp01 = (x) => Math.max(0, Math.min(1, x));
// the brisket let down between the forelegs, the waist drawn up and in behind the ribs
const morph = (q) => {
  let [x, y, z] = q;
  const kb = bell(z, -0.02, 0.24) * clamp01(1 - Math.abs(x) / 0.075) * clamp01((0.44 - y) / 0.1);
  y -= 0.055 * kb;
  const kw = bell(z, -0.24, -0.02), under = clamp01((0.47 - y) / 0.12);
  if (y > 0.3) { y += 0.045 * kw * under; x *= 1 - 0.16 * kw * clamp01((0.52 - y) / 0.2); }
  // (broad over the shoulders and the haunches, so from straight above it is an animal and not a sliver)
  if (y > 0.22) x *= 1 + 0.3 * bell(z, -0.04, 0.26) + 0.32 * bell(z, -0.44, -0.14);
  return [x, y, z];
};
const HERO = BASE.reshape(RAW, HEROIC, { morph });
const L0 = HERO.lods[0];

// ---- the mouth (the bite's gape). The sculpt's muzzle is one closed form, weighted to the head except under the ear,
// so the jaw bone's opening only stretched it. It is cut here along the lips: each triangle of the muzzle ahead of the
// mouth's corner (MOUTH.zc, the sculpt's own coordinates) whose centre lies under the lip line goes to the lower jaw
// (weighted wholly to the jaw bone), the rest of the muzzle to the head; the vertices the two share along the cut are
// doubled, one copy for each side. Closed, the two copies lie together and the muzzle is whole (the cut shows only as
// the dark line of a wolf's lips); open, each side's cut edge is closed by a dark lining (the palate above, the floor of
// the mouth and the tongue below) with a row of teeth and the canines along it.
const MOUTH = { zc: 0.33, ramp: 0.03, lip: (z) => 0.506 - 0.04 * (z - 0.33) };
function cutMouth(raw, hero) {
  const HB = hero.bones.indexOf('head'), JB = hero.bones.indexOf('jaw');
  const lods = hero.lods.map((L, li) => {
    const R = raw.lods[li].pos, lower = new Uint8Array(L.tris), inReg = new Uint8Array(L.tris);
    for (let t = 0; t < L.tris; t++) {
      if (hero.parts[L.part[t]] === 'eye') continue;
      let y = 0, z = 0; for (let k = 0; k < 3; k++) { const v = L.idx[t * 3 + k]; y += R[v * 3 + 1] / 3; z += R[v * 3 + 2] / 3; }
      if (z > MOUTH.zc && y < MOUTH.lip(z) + 0.02) { inReg[t] = 1; lower[t] = y < MOUTH.lip(z) ? 1 : 0; }
    }
    // vertices used by the lower jaw, by the rest, and both (the cut)
    const useL = new Uint8Array(L.verts), useU = new Uint8Array(L.verts);
    for (let t = 0; t < L.tris; t++) for (let k = 0; k < 3; k++) { const v = L.idx[t * 3 + k]; if (lower[t]) useL[v] = 1; else useU[v] = 1; }
    const pos = Array.from(L.pos), nrm = Array.from(L.nrm), bi = Array.from(L.bi), bw = Array.from(L.bw), key = Array.from(L.key), uv = L.uv ? Array.from(L.uv) : null, idx = Uint32Array.from(L.idx);
    const dup = new Map(), jawW = (z) => Math.max(0, Math.min(1, (z - MOUTH.zc) / MOUTH.ramp));
    // (a vertex's own weights moved toward one bone by w: the jaw's for the lower jaw, the head's for the upper lip)
    const toward = (v, src, bone, w) => {
      const m = new Map(); for (let k = 0; k < 4; k++) { const q = L.bw[src * 4 + k] / 255; if (q > 0) m.set(L.bi[src * 4 + k], (m.get(L.bi[src * 4 + k]) || 0) + q * (1 - w)); }
      m.set(bone, (m.get(bone) || 0) + w);
      const top = [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0) || 1;
      for (let k = 0; k < 4; k++) { const e = top[k]; bi[v * 4 + k] = e ? e[0] : 0; bw[v * 4 + k] = e ? Math.round(255 * e[1] / sum) : 0; }
    };
    let n = L.verts;
    for (let v = 0; v < L.verts; v++) {
      // (the upper lip and the muzzle above it: the head's alone ahead of the corner, though the sculpt gave them some jaw)
      if (!useL[v]) { const z = R[v * 3 + 2]; if (z > MOUTH.zc && R[v * 3 + 1] < MOUTH.lip(z) + 0.05) toward(v, v, HB, jawW(z)); continue; }
      const z = R[v * 3 + 2], w = jawW(z);
      if (useU[v] && w > 0.6) {
        // (a cut vertex: the lower jaw takes a copy weighted to the jaw; the original stays with the head)
        dup.set(v, n);
        pos.push(L.pos[v * 3], L.pos[v * 3 + 1], L.pos[v * 3 + 2]); nrm.push(L.nrm[v * 3], L.nrm[v * 3 + 1], L.nrm[v * 3 + 2]);
        if (uv) uv.push(L.uv[v * 2], L.uv[v * 2 + 1]); key.push(L.key[v]); bi.push(0, 0, 0, 0); bw.push(0, 0, 0, 0);
        toward(n, v, JB, w); n++;
        // the head's copy: the head's in front of the corner
        toward(v, v, HB, w);
      } else if (!useU[v]) toward(v, v, JB, w);
    }
    for (let t = 0; t < L.tris; t++) if (lower[t]) for (let k = 0; k < 3; k++) { const d = dup.get(idx[t * 3 + k]); if (d !== undefined) idx[t * 3 + k] = d; }
    // the cut's edges: edges of the lower jaw's triangles between two doubled vertices (each such edge once)
    const cut = [], seen = new Set();
    for (let t = 0; t < L.tris; t++) if (lower[t]) for (let k = 0; k < 3; k++) {
      const a = L.idx[t * 3 + k], b = L.idx[t * 3 + (k + 1) % 3];
      if (!dup.has(a) || !dup.has(b)) continue;
      const e = Math.min(a, b) + ':' + Math.max(a, b); if (seen.has(e)) continue; seen.add(e);
      // (only edges the head's side also has: the lip, not an edge inside the jaw between two cut vertices)
      let shared = false;
      for (let u = 0; u < L.tris && !shared; u++) if (!lower[u]) { let c = 0; for (let q = 0; q < 3; q++) { const x = L.idx[u * 3 + q]; if (x === a || x === b) c++; } shared = c === 2; }
      if (shared) cut.push([a, b]);
    }
    // the lip line straightened: the sculpt's coarse triangles make the cut zigzag up and down by two centimetres, so
    // every cut vertex (both copies) is moved to a line fitted through them (per side, hero space), the cut a clean lip
    const cv = [...new Set(cut.flat())];
    for (const sx of [1, -1]) {
      const vs = cv.filter((v) => L.pos[v * 3] * sx > -1e-4); if (vs.length < 2) continue;
      let sz = 0, sy = 0, szz = 0, szy = 0; for (const v of vs) { const z = L.pos[v * 3 + 2], y = L.pos[v * 3 + 1]; sz += z; sy += y; szz += z * z; szy += z * y; }
      const nn = vs.length, k = (nn * szy - sz * sy) / Math.max(1e-9, nn * szz - sz * sz), y0 = (sy - k * sz) / nn;
      for (const v of vs) { const y = y0 + k * L.pos[v * 3 + 2]; pos[v * 3 + 1] = y; pos[dup.get(v) * 3 + 1] = y; }
    }
    const out = Object.assign({}, L, { verts: n, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), bi: Uint8Array.from(bi), bw: Uint8Array.from(bw), key: Int32Array.from(key), uv: uv ? Float32Array.from(uv) : null, idx });
    out.cut = cut.map(([a, b]) => [[pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]]]);
    return out;
  });
  return Object.assign({}, hero, { lods });
}
const CUT = cutMouth(RAW, HERO);
// the lining, the teeth and the tongue along the cut (model space), for one side of the mouth: 'upper' on the head,
// 'lower' on the jaw
function mouthParts(K, lod, M) {
  const T = K.THREE, cut = CUT.lods[lod].cut; if (!cut.length) return;
  const tooth = M.custom({ name: 'wolf_b.teeth', color: 0xe6dcc8, rough: 0.3, ao: 0.3, grime: 0 });
  const hs = HEROIC.head.s;
  for (const [side, dy, bone] of [['upper', 0.022 * hs, 'head'], ['lower', -0.014 * hs, 'jaw']]) {
    // the lining: from each cut edge in to the midline, up into the head (the palate) or down into the jaw
    const pos = [], idx = [];
    // (inward: to the midline, up or down into the head or the jaw, and back from the front of the mouth)
    const inner = (p) => [p[0] * 0.2, p[1] + dy, p[2] - 0.02 * hs];
    for (const [a, b] of cut) {
      const i0 = pos.length / 3; pos.push(...a, ...b, ...inner(b), ...inner(a)); idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    K.skin(g, M.custom({ name: 'wolf_b.mouth2', color: 0x240b0a, rough: 0.9, ao: 0.3, grime: 0, side: 'double' }), () => ({ [bone]: 1 }), { label: 'wolf_b.mouth' });
    // the teeth: a low white strip just inside the lip, standing toward the other jaw, and the canines
    if (lod < 2) {
      const tp = [], ti = [], h = (side === 'upper' ? -1 : 1) * 0.008 * hs;
      for (const [a, b] of cut) {
        const ia = inner(a), ib = inner(b), A = a.map((c, q) => c + (ia[q] - c) * 0.3), B = b.map((c, q) => c + (ib[q] - c) * 0.3);
        // (a row of separate pointed teeth along the edge, not a band: a band reads as a white rim, not as teeth)
        const nt = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) / (0.007 * hs)));
        for (let q = 0; q < nt; q++) {
          const f0 = q / nt, f1 = (q + 1) / nt, fm = (f0 + f1) / 2, at = (f) => A.map((c, r) => c + (B[r] - c) * f);
          const p0 = at(f0 + 0.08 / nt), p1 = at(f1 - 0.08 / nt), pm = at(fm);
          const i0 = tp.length / 3; tp.push(...p0, ...p1, pm[0], pm[1] + h, pm[2]); ti.push(i0, i0 + 1, i0 + 2);
        }
      }
      const gt = new T.BufferGeometry(); gt.setAttribute('position', new T.Float32BufferAttribute(tp, 3)); gt.setIndex(ti); gt.computeVertexNormals();
      K.skin(gt, M.custom({ name: 'wolf_b.teeth2', color: 0xd8ccb0, rough: 0.35, ao: 0.3, grime: 0, side: 'double' }), () => ({ [bone]: 1 }), { label: 'wolf_b.teeth' });
      // the canines: at the front of the cut on each side, the longest teeth
      let front = null; for (const [a] of cut) if (a[0] > 0.004 && (!front || a[2] > front[2])) front = a;
      if (front) for (const sx of [1, -1]) {
        const c = inner([front[0] * sx, front[1], front[2]]), p = [front[0] * sx + (c[0] - front[0] * sx) * 0.3, front[1], front[2] - 0.016 * hs];
        const cone = new T.ConeGeometry(0.004 * hs, 0.016 * hs, lod ? 4 : 6); if (side === 'upper') cone.rotateX(Math.PI);
        cone.translate(p[0], p[1] + (side === 'upper' ? -1 : 1) * 0.007 * hs, p[2]);
        K.skin(cone, tooth, () => ({ [bone]: 1 }), { label: 'wolf_b.teeth' });
      }
    }
    // the tongue on the floor of the mouth
    if (side === 'lower' && lod < 2) {
      let zf = -9, zb = 9, yy = 0, nn = 0; for (const [a] of cut) { zf = Math.max(zf, a[2]); zb = Math.min(zb, a[2]); yy += a[1]; nn++; }
      const tg = K.ball(1, lod ? 6 : 8, lod ? 4 : 6); tg.scale(0.016 * hs, 0.006 * hs, (zf - zb) * 0.42); tg.translate(0, yy / nn - 0.008 * hs, (zf + zb) / 2 - 0.004);
      K.skin(tg, M.custom({ name: 'wolf_b.tongue', color: 0x8a3a36, rough: 0.45, ao: 0.4, grime: 0 }), () => ({ jaw: 1 }), { label: 'wolf_b.mouth' });
    }
  }
}

// ---- the mirrored loft: the midline, the arc length along it (u), the angle round it from the spine (v)
const AXIS = [[0, 0.5, 0.56], [0, 0.545, 0.38], [0, 0.55, 0.28], [0, 0.49, 0.18], [0, 0.44, 0.08], [0, 0.46, -0.08], [0, 0.46, -0.24], [0, 0.44, -0.3], [0, 0.39, -0.41], [0, 0.32, -0.51], [0, 0.26, -0.64]];
const SEGL = AXIS.slice(1).map((p, i) => Math.hypot(p[1] - AXIS[i][1], p[2] - AXIS[i][2])), ALEN = SEGL.reduce((a, b) => a + b, 0);
function loft(p) {
  let best = null;
  for (let i = 0, s0 = 0; i < SEGL.length; s0 += SEGL[i], i++) {
    const a = AXIS[i], b = AXIS[i + 1], dy = b[1] - a[1], dz = b[2] - a[2], L = SEGL[i];
    const t = clamp01(((p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (L * L)), cy = a[1] + dy * t, cz = a[2] + dz * t;
    const d = Math.hypot(p[0], p[1] - cy, p[2] - cz);
    if (!best || d < best.d) {
      // up across the segment: world up with its part along the segment taken out
      const ty = dy / L, tz = dz / L, uy = 1 - ty * ty, uz = -ty * tz, un = Math.hypot(uy, uz), ry = p[1] - cy, rz = p[2] - cz;
      best = { d, s: s0 + L * t, v: Math.atan2(Math.abs(p[0]), (ry * uy + rz * uz) / un) / Math.PI };
    }
  }
  return [best.s / ALEN, best.v];
}
// (the layer's rows run bottom up; kept off the atlas's edges, where the sampler would wrap round to the far side)
// The loft fills the atlas's middle only (MU, MV of margin each side), painted out to the edges: the sampler's coarse mip
// levels blend across the wrap, and a full-height loft would mix the belly's cream into the spine at a distance.
const MU = 0.03, MV = 0.07;
const UVOF = (p) => { const q = loft(p); return [MU + (1 - 2 * MU) * q[0], 1 - (MV + (1 - 2 * MV) * q[1])]; };
const UZ = (z) => loft([0, 0.6, z])[0];
const U = { neck: UZ(0.22), shoulder: UZ(0.1), mid: UZ(-0.08), hip: UZ(-0.22), tail: UZ(-0.31), eye: 0 };
// the eyes: the sculpt's (dropped) eyeballs' places, moved with the head
const hs = HEROIC.head.s, hh = BONE.head.head, EYE = (() => { const c = RAW.landmarks.eyeL.c; return [0, 1, 2].map((k) => hh[k] + (c[k] - hh[k]) * hs); })();
U.eye = UVOF(EYE)[0];
const EYEV = 1 - UVOF(EYE)[1];

// the vertex nearest a point, and its skin weights by bone name (for cards that follow the sculpt's own bending)
function wtAt(p) {
  let bi = 0, bd = 1e9;
  for (let i = 0; i < L0.verts; i++) { const d = (L0.pos[i * 3] - p[0]) ** 2 + (L0.pos[i * 3 + 1] - p[1]) ** 2 + (L0.pos[i * 3 + 2] - p[2]) ** 2; if (d < bd) { bd = d; bi = i; } }
  const wt = {}; for (let k = 0; k < 4; k++) { const w = L0.bw[bi * 4 + k] / 255; if (w > 0) { const n = HERO.bones[L0.bi[bi * 4 + k]]; wt[n] = (wt[n] || 0) + w; } }
  return { wt, p: [L0.pos[bi * 3], L0.pos[bi * 3 + 1], L0.pos[bi * 3 + 2]], n: [L0.nrm[bi * 3], L0.nrm[bi * 3 + 1], L0.nrm[bi * 3 + 2]] };
}
// the top line (rest): the highest point of the midline at z
function topAt(z) { let y = 0; for (let i = 0; i < L0.verts; i++) if (Math.abs(L0.pos[i * 3 + 2] - z) < 0.015 && Math.abs(L0.pos[i * 3]) < 0.03) y = Math.max(y, L0.pos[i * 3 + 1]); return y; }

// ---- the painted atlas (u along, v round: canvas x = u, canvas y = v)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hex = (c, k = 1) => { const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k; return 'rgb(' + [r, g, b].map((x) => Math.max(0, Math.min(255, x | 0))).join(',') + ')'; };
const mix = (a, b, t) => { const ch = (c, s) => (c >> s) & 255; return [16, 8, 0].reduce((o, s) => o | (Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s), 0); };
// the coat by place: dark saddle and mane on the spine, grizzled grey-tawny flanks, cream under, a tawny muzzle with a
// cream lower jaw and cheeks, dark ears, a black tip to the brush
function coat(u, v) {
  const saddle = 0x2f2924, flank = 0x7a6a56, under = 0xd2c3a2;
  let c = v < 0.3 ? mix(saddle, flank, clamp01((v - 0.12) / 0.18)) : v < 0.62 ? mix(flank, under, clamp01((v - 0.45) / 0.17)) : under;
  if (u < U.neck) {                                                   // the head: tawny muzzle, cream jaw and cheeks
    const top = u < U.eye ? 0x76644f : 0x453a31;
    c = v < 0.35 ? mix(top, flank, clamp01((v - 0.2) / 0.15)) : v < 0.55 ? mix(flank, under, clamp01((v - 0.4) / 0.15)) : under;
  } else if (u < U.shoulder) c = v < 0.2 ? saddle : v < 0.5 ? mix(0x8a7a64, under, clamp01((v - 0.25) / 0.25)) : under;   // the ruff: paler
  if (u > U.tail) c = v < 0.5 ? mix(saddle, 0x5a4c3e, v / 0.5) : 0xb5a688;
  if (u > 0.93) c = 0x16130f;
  return c;
}
// ---- the coat carried over from wolf_loft.js (models/wolf_art.js paints it as colour in the body's own space): every texel
// of this atlas is found on the sculpt (its triangles drawn into the atlas through their UVs), taken to the nearest
// place on wolf_loft.js's lofted body (the head first scaled to its head, by the eyes), and painted there by
// wolf_art's coat(): the grey-agouti coat, the dark cape and saddle, the pale ruff edge, throat and underside, the
// face's mask, the legs, and the owner's colour in its two blocks over the shoulders and the croup. Fur clumps are
// then laid over it along the hair's flow, and the accents and the paint laid again on top, crisp.
const EYEA = WA.EYE.p, KH = Math.hypot(EYEA[0] - hh[0], EYEA[1] - hh[1], EYEA[2] - hh[2]) / Math.hypot(EYE[0] - hh[0], EYE[1] - hh[1], EYE[2] - hh[2]);
const HEADB = new Set(['head', 'jaw', 'earL', 'earR']);
let CLOUD = null;
function cloud() {
  if (CLOUD) return CLOUD;
  const pts = [], G = 56, cell = 0.025, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  for (const [name, isl] of Object.entries(WA.ISLANDS)) {
    if (isl.flat) continue;
    const part = isl.chain === 'main' ? (isl.page === 'head' ? 'head' : 'main') : isl.chain, ch = WA.CHAINS[isl.chain];
    for (let j = 0; j <= G; j++) for (let i = 0; i < G; i++) {
      const sv = isl.s[0] + (isl.s[1] - isl.s[0]) * j / G, a = WA.angleOf(i / G), q = WA.surf(ch, sv, a);
      const P = { p: q.p, n: q.n, part, s: sv, a, name };
      pts.push(P);
      const k = key(Math.floor(Math.abs(q.p[0]) / cell), Math.floor(q.p[1] / cell), Math.floor(q.p[2] / cell));
      if (!grid.has(k)) grid.set(k, []); grid.get(k).push(P);
    }
  }
  const near = (p, n) => {
    const x = Math.abs(p[0]), q = [x, p[1], p[2]], nn = [Math.abs(n[0]) * Math.sign(p[0] || 1) * Math.sign(p[0] || 1), n[1], n[2]];
    const cx = Math.floor(x / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell);
    let best = null, bd = 1e9;
    for (let r = 1; r <= 4 && !best; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      const L = grid.get(key(cx + i, cy + j, cz + k)); if (!L) continue;
      for (const P of L) {
        const d = Math.hypot(P.p[0] - q[0], P.p[1] - q[1], P.p[2] - q[2]) + 0.015 * (1 - (P.n[0] * Math.sign(p[0] || 1) * n[0] + P.n[1] * n[1] + P.n[2] * n[2]));
        if (d < bd) { bd = d; best = P; }
      }
    }
    void nn; return best;
  };
  return (CLOUD = { near });
}
const TCACHE = {};
function transfer(S) {
  if (TCACHE[S]) return TCACHE[S];
  const C = cloud(), col = new Float32Array(S * S * 3), team = new Float32Array(S * S), has = new Uint8Array(S * S), part = new Uint8Array(S * S);
  const PARTS = ['main', 'head', 'jaw', 'fore', 'hind', 'tail'];
  const L = L0, uv = new Float32Array(L.verts * 2), hd = new Float32Array(L.verts);
  for (let i = 0; i < L.verts; i++) {
    const q = UVOF([L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]]); uv[i * 2] = q[0] * S; uv[i * 2 + 1] = (1 - q[1]) * S;
    let h = 0; for (let k = 0; k < 4; k++) if (HEADB.has(HERO.bones[L.bi[i * 4 + k]])) h += L.bw[i * 4 + k] / 255; hd[i] = h;
  }
  const skinParts = new Set(['skin', 'pale']);
  for (let t = 0; t < L.tris; t++) {
    if (!skinParts.has(HERO.parts[L.part[t]])) continue;
    const ia = L.idx[t * 3], ib = L.idx[t * 3 + 1], ic = L.idx[t * 3 + 2];
    const ax = uv[ia * 2], ay = uv[ia * 2 + 1], bx = uv[ib * 2], by = uv[ib * 2 + 1], cx = uv[ic * 2], cy = uv[ic * 2 + 1];
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den, w2 = 1 - w0 - w1;
      if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
      const k = y * S + x; if (has[k] && Math.min(w0, w1, w2) < 0) continue;
      const I = (arr, j) => arr[ia * 3 + j] * w0 + arr[ib * 3 + j] * w1 + arr[ic * 3 + j] * w2;
      let p = [I(L.pos, 0), I(L.pos, 1), I(L.pos, 2)], n = [I(L.nrm, 0), I(L.nrm, 1), I(L.nrm, 2)];
      const nl = Math.hypot(...n) || 1; n = n.map((v) => v / nl);
      const h = hd[ia] * w0 + hd[ib] * w1 + hd[ic] * w2, kk = 1 + (KH - 1) * Math.max(0, Math.min(1, h));
      p = [hh[0] + (p[0] - hh[0]) * kk, hh[1] + (p[1] - hh[1]) * kk, hh[2] + (p[2] - hh[2]) * kk];
      const P = C.near(p, n); if (!P) continue;
      // (painted at the texel's own place, with the nearest body place's part and its place along its chain)
      const r = WA.coat(P.part, [Math.abs(p[0]), p[1], p[2]], [Math.abs(n[0]), n[1], n[2]], P.s, P.a);
      col[k * 3] = r.c[0]; col[k * 3 + 1] = r.c[1]; col[k * 3 + 2] = r.c[2]; team[k] = r.team; has[k] = 1; part[k] = PARTS.indexOf(P.part) + 1;
    }
  }
  // the margins and any gaps: grown out from the painted texels
  for (let pass = 0; pass < 24; pass++) {
    const add = [];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = y * S + x; if (has[k]) continue;
      let n = 0, c = [0, 0, 0], tm = 0, pt = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const j = Y * S + X; if (!has[j]) continue; n++; c[0] += col[j * 3]; c[1] += col[j * 3 + 1]; c[2] += col[j * 3 + 2]; tm += team[j]; pt = part[j]; }
      if (n) add.push([k, c.map((v) => v / n), tm / n, pt]);
    }
    if (!add.length) break;
    for (const [k, c, tm, pt] of add) { col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2]; team[k] = tm; has[k] = 1; part[k] = pt; }
  }
  for (let k = 0; k < S * S; k++) if (!has[k]) { col[k * 3] = 0.45; col[k * 3 + 1] = 0.42; col[k * 3 + 2] = 0.38; }
  return (TCACHE[S] = { col, team, part });
}
function paintSkin(x, S, mode) {
  const T = transfer(S);
  if (mode === 'team') {
    const img = x.createImageData(S, S); for (let i = 0; i < S * S; i++) { const v = T.team[i] * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0); return;
  }
  if (mode === 'height') { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); }
  else { const img = x.createImageData(S, S); for (let i = 0; i < S * S; i++) { img.data[i * 4] = T.col[i * 3] * 255; img.data[i * 4 + 1] = T.col[i * 3 + 1] * 255; img.data[i * 4 + 2] = T.col[i * 3 + 2] * 255; img.data[i * 4 + 3] = 255; } x.putImageData(img, 0, 0); }
  const A = mode === 'albedo', R = rng(11), at = (u, v) => { const X = Math.max(0, Math.min(S - 1, Math.floor(u * S))), Y = Math.max(0, Math.min(S - 1, Math.floor(v * S))), k = Y * S + X; return [T.col[k * 3], T.col[k * 3 + 1], T.col[k * 3 + 2], T.part[k]]; };
  // fur in clumps: rounded strokes laid back along the body and down the flank (the atlas's u runs from the nose to
  // the tail, v from the spine round to the belly), each dark at the root and light at the tip, in the coat's own
  // colour where it grows; larger on the mane and ruff, smaller on the face, none on the face's accents
  const stroke = (u, v, ang, len, wid, c) => {
    x.save(); x.translate(u * S, v * S); x.rotate(ang);
    const cs = (k) => 'rgb(' + c.slice(0, 3).map((q) => Math.max(0, Math.min(255, Math.round(q * 255 * k)))).join(',') + ')';
    const g = x.createLinearGradient(0, 0, len, 0);
    if (A) { g.addColorStop(0, cs(0.74)); g.addColorStop(0.6, cs(1)); g.addColorStop(1, cs(1.2)); } else { g.addColorStop(0, '#5a5a5a'); g.addColorStop(1, '#b0b0b0'); }
    x.fillStyle = g; x.globalAlpha = 0.8;
    x.beginPath(); x.moveTo(0, -wid / 2); x.quadraticCurveTo(len * 0.6, -wid * 0.6, len, 0); x.quadraticCurveTo(len * 0.6, wid * 0.6, 0, wid / 2); x.closePath(); x.fill();
    x.restore(); x.globalAlpha = 1;
  };
  for (let i = 0; i < 5200; i++) {
    const u = MU + R() * (1 - 2 * MU), v = MV + R() * (1 - 2 * MV), c = at(u, v), lu = (u - MU) / (1 - 2 * MU);
    const lum = (c[0] + c[1] + c[2]) / 3, sat = Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
    if ((c[3] === 2 || c[3] === 3) && (lum < 0.15 || sat > 0.25)) continue;
    const big = lu > U.neck - 0.03 && lu < U.mid ? 1.4 : lu < U.neck ? 0.55 : 1;
    const ang = 0.15 + ((v - MV) / (1 - 2 * MV)) * 0.9 + (R() - 0.5) * 0.35;
    stroke(u, v, ang, (11 + R() * 10) * big * (S / 1024) * 2, (4 + R() * 3) * big * (S / 1024) * 2, c);
  }
  if (!A) return;
  // the face's accents again on top, crisp (the hide carries no team colour: that is on the harness)
  const top = x.getImageData(0, 0, S, S), D = top.data;
  for (let i = 0; i < S * S; i++) {
    const k = i * 4, tm = T.team[i];
    void tm;
    if (T.part[i] === 2 || T.part[i] === 3) {
      const r0 = T.col[i * 3], g0 = T.col[i * 3 + 1], b0 = T.col[i * 3 + 2], lum = (r0 + g0 + b0) / 3, sat = Math.max(r0, g0, b0) - Math.min(r0, g0, b0);
      if (lum < 0.16 || sat > 0.27 || lum > 0.9) { D[k] = r0 * 255; D[k + 1] = g0 * 255; D[k + 2] = b0 * 255; }
    }
  }
  x.putImageData(top, 0, 0);
}
// the cards' tufts: left half a pale tuft (ruff, the brush's underside), right half a dark one (mane, the brush's top)
// whose tips take the owner's dye. v runs from the root (0) to the tip (1)
function paintTufts(x, S, mode) {
  x.clearRect(0, 0, S, S);
  const R = rng(5);
  for (const [cx, col] of [[0.25, 0xa89a82], [0.75, 0x564c42]]) {
    for (let i = 0; i < 70; i++) {
      // one lock: a curved, tapering stroke from the root to a point near the tip
      // (locks start at different heights, so the card's root edge is ragged too and never shows as a straight cut)
      const x0 = (cx + (R() - 0.5) * 0.26) * S, x1 = (cx + (R() - 0.5) * 0.4) * S, y0 = R() * 0.3 * S, y1 = (0.55 + R() * 0.43) * S, w = (0.025 + R() * 0.03) * S;
      x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) / 2 - w * 0.6, (y0 + y1) * 0.45, x1, y1); x.quadraticCurveTo((x0 + x1) / 2 + w * 0.6, (y0 + y1) * 0.45, x0, y0); x.closePath();
      if (mode === 'albedo') { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, hex(col, 0.5)); g.addColorStop(0.55, hex(col, 1)); g.addColorStop(1, hex(col, cx > 0.5 ? 1.5 : 1.35)); x.fillStyle = g; }
      else if (mode === 'team') { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#000'); g.addColorStop(0.55, '#000'); g.addColorStop(0.8, '#000'); x.fillStyle = g; }
      else x.fillStyle = hex(0x808080, 0.8 + R() * 0.5);
      x.fill();
    }
  }
}


// ---- the war harness (L6: the owner's colour on the gear, never on the hide). Laid on the sculpt by casting rays in
// at it from outside, so the cloth sits on the real surface: a saddle blanket over the shoulders and withers (cloth with
// thickness and a leather border, hanging straight where the flank turns under), a girth strap behind the elbows, a
// leather collar with a bronze tag and a dyed tassel under the throat, a dyed wrap at the root of the tail. It shares
// the Boar's gear page (boar_art.js), so the Court's beasts wear one family of worn cloth and leather.
function rayHit(o, d) {
  // the nearest hit from o along d against the sculpt (rest, LOD 0): { t, n } (n the face's outward normal)
  let best = null;
  for (let t = 0; t < L0.tris; t++) {
    const ia = L0.idx[t * 3] * 3, ib = L0.idx[t * 3 + 1] * 3, ic = L0.idx[t * 3 + 2] * 3, P = L0.pos;
    const e1 = [P[ib] - P[ia], P[ib + 1] - P[ia + 1], P[ib + 2] - P[ia + 2]], e2 = [P[ic] - P[ia], P[ic + 1] - P[ia + 1], P[ic + 2] - P[ia + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(a) < 1e-9) continue;
    const f = 1 / a, sv = [o[0] - P[ia], o[1] - P[ia + 1], o[2] - P[ia + 2]], u = f * (sv[0] * h[0] + sv[1] * h[1] + sv[2] * h[2]); if (u < 0 || u > 1) continue;
    const q = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]], v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) continue;
    const tt = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]); if (tt <= 1e-4 || (best && tt >= best.t)) continue;
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((c) => c / l);
    if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0) n = n.map((c) => -c);
    best = { t: tt, n };
  }
  return best;
}
// the surface outward from the point c along the unit direction r (cast from outside in): { p, n }
function onSurf(c, r, far = 0.5) {
  const o = [c[0] + r[0] * far, c[1] + r[1] * far, c[2] + r[2] * far], h = rayHit(o, r.map((x) => -x));
  if (!h) return { p: c.slice(), n: r.slice() };
  return { p: [o[0] - r[0] * h.t, o[1] - r[1] * h.t, o[2] - r[2] * h.t], n: h.n };
}
// the midline's point at z (rest), from the loft's axis
function axisAt(z) {
  for (let i = 0; i < AXIS.length - 1; i++) { const a = AXIS[i], b = AXIS[i + 1]; if (z <= a[2] && z >= b[2]) { const t = (a[2] - z) / (a[2] - b[2]); return [0, a[1] + (b[1] - a[1]) * t, z]; } }
  return AXIS[z > 0 ? 0 : AXIS.length - 1].slice();
}
// a sheet from a grid of surface points (rows[j][i] = { p, n }, already lifted off the body): its top face, and with
// thick a back face and the edges round it; uv from the gear page's cell (u across i, v along j)
function sheet(K, rows, mat, cell, thick, label) {
  const T = K.THREE, [x0, y0, x1, y1] = GS[cell], nv = rows.length - 1, nu = rows[0].length - 1;
  const pos = [], nor = [], uv = [], idx = [], ws = [];
  const put = (p, n, u, v) => { pos.push(...p); nor.push(...n); uv.push(x0 + (x1 - x0) * u, 1 - (y0 + (y1 - y0) * v)); ws.push(wtAt(p).wt); return pos.length / 3 - 1; };
  const face = (sg) => {
    const b = pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const g = rows[j][i]; put(sg > 0 ? g.p : g.p.map((c, k) => c - g.n[k] * thick), sg > 0 ? g.n : g.n.map((c) => -c), i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; if (sg > 0) idx.push(a, a + 1, c, a + 1, c + 1, c); else idx.push(a, c, a + 1, a + 1, c, c + 1); }
  };
  face(1);
  if (thick) {
    face(-1);
    const ring = [];
    for (let i = 0; i <= nu; i++) ring.push([0, i]); for (let j = 1; j <= nv; j++) ring.push([j, nu]);
    for (let i = nu - 1; i >= 0; i--) ring.push([nv, i]); for (let j = nv - 1; j >= 0; j--) ring.push([j, 0]);
    for (let k = 0; k < ring.length - 1; k++) {
      const g0 = rows[ring[k][0]][ring[k][1]], g1 = rows[ring[k + 1][0]][ring[k + 1][1]];
      const e = g1.p.map((c, q) => c - g0.p[q]), m = [e[1] * g0.n[2] - e[2] * g0.n[1], e[2] * g0.n[0] - e[0] * g0.n[2], e[0] * g0.n[1] - e[1] * g0.n[0]], l = Math.hypot(...m) || 1, nn = m.map((c) => c / l);
      const a = put(g0.p, nn, 0.01, 0.5), b = put(g1.p, nn, 0.01, 0.5), c = put(g0.p.map((x, q) => x - g0.n[q] * thick), nn, 0.02, 0.5), d = put(g1.p.map((x, q) => x - g1.n[q] * thick), nn, 0.02, 0.5);
      idx.push(a, c, b, b, c, d, a, b, c, b, d, c);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return K.skin(g, mat, (i) => ws[i], { label });
}
// a band round the body: centre c, the body's axis there t (unit), width w, lifted off by off(angle); u across, v round
function band(K, c, t, w, off, N, mat, thick, label) {
  const e1 = [1, 0, 0], e2 = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]], rows = [];
  for (let k = 0; k <= N; k++) {
    const a = k / N * Math.PI * 2, r = [Math.sin(a), e2[1] * Math.cos(a), e2[2] * Math.cos(a)], row = [];
    for (const s of [-0.5, 0.5]) { const q = onSurf(c.map((x, i) => x + t[i] * w * s), r), d = off(a); row.push({ p: q.p.map((x, i) => x + r[i] * d), n: r }); }
    rows.push(row);
  }
  return sheet(K, rows, mat, 'strap', thick, label);
}
// the blanket's edge round the body (radians from the spine) at v (0 its front, 1 its back hem): longest over the
// shoulder blade, the corners taken in
const BLANKET = { z0: 0.19, z1: -0.23, th: (v) => 0.95 - 0.12 * Math.pow(Math.abs(2 * v - 1), 3) + 0.1 * Math.sin(Math.PI * v) };
function harness(K, lod, M) {
  const LAY = K.layer('boar.gear', { albedo: paintGearAlbedo, team: paintGearTeam });
  const cloth = M.custom({ name: 'wolf.cloth', color: 0xffffff, layer: LAY, team: 1, rough: 0.95, bump: 0.6, sheen: 0.2 });
  const leather = M.custom({ name: 'wolf.leather', color: 0xffffff, layer: LAY, team: 1, rough: 0.7, bump: 0.5 });
  const nu = [16, 10, 6][lod], nv = [7, 4, 2][lod], th = lod < 2 ? 0.009 : 0;
  // the blanket: rays out from the midline, round from one hem over the withers to the other; where the flank turns
  // in under the cloth, it hangs straight down instead of following it
  const rows = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, z = BLANKET.z0 + (BLANKET.z1 - BLANKET.z0) * v, c = axisAt(z), te = BLANKET.th(v), row = [];
    let maxX = 0;
    const half = [];
    for (let i = 0; i <= nu / 2; i++) {
      const a = te * (i / (nu / 2)), r = [Math.sin(a), Math.cos(a), 0], q = onSurf(c, r);
      const lift = 0.013 + 0.006 * Math.max(0, Math.cos(a)), p = q.p.map((x, k) => x + q.n[k] * lift);
      if (Math.abs(p[0]) < maxX * 0.98 && a > 1.0) p[0] = maxX * 0.98; maxX = Math.max(maxX, Math.abs(p[0]));
      half.push({ p, n: q.n[1] < 0 && a > 1.2 ? [1, 0, 0] : q.n });
    }
    for (let i = half.length - 1; i > 0; i--) row.push({ p: [-half[i].p[0], half[i].p[1], half[i].p[2]], n: [-half[i].n[0], half[i].n[1], half[i].n[2]] });
    row.push(...half);
    rows.push(row);
  }
  sheet(K, rows, cloth, 'cloth', th, 'wolf.harness');
  // the girth strap behind the elbows, over the blanket where it lies on it
  const gz = -0.03, gte = BLANKET.th((BLANKET.z0 - gz) / (BLANKET.z0 - BLANKET.z1));
  band(K, axisAt(gz), [0, 0, 1], 0.03, (a) => { const d = Math.min(a, Math.PI * 2 - a); return d < gte ? 0.013 + th + 0.006 * Math.max(0, Math.cos(d)) + 0.004 : 0.006; }, [20, 12, 8][lod], leather, lod < 2 ? 0.004 : 0, 'wolf.harness');
  // the collar round the neck, ahead of the ruff (the neck's axis there runs up and forward)
  const nA = AXIS[3], nB = AXIS[2], nt = [0, nB[1] - nA[1], nB[2] - nA[2]], nl = Math.hypot(...nt), tn = nt.map((x) => x / nl), cc = [0, nA[1] + (nB[1] - nA[1]) * 0.75, nA[2] + (nB[2] - nA[2]) * 0.75];
  band(K, cc, tn, 0.032, () => 0.01, [18, 12, 8][lod], leather, lod < 2 ? 0.006 : 0, 'wolf.harness');
  // under the throat: a bronze tag and below it a dyed tassel, on the collar's lowest point
  const e2 = [0, tn[2], -tn[1]], down = e2[1] < 0 ? e2 : e2.map((x) => -x), low = onSurf(cc, down), lp = low.p.map((x, k) => x + down[k] * 0.012), wt = wtAt(low.p).wt;
  if (lod < 2) {
    const tag = new K.THREE.CylinderGeometry(0.016, 0.016, 0.004, lod ? 6 : 10); tag.rotateX(Math.PI / 2); tag.translate(lp[0], lp[1] - 0.018, lp[2] + 0.006);
    K.skin(tag, M.custom({ name: 'wolf.tag', color: 0xb08a48, metal: 0.8, rough: 0.35 }), () => wt, { label: 'wolf.harness' });
  }
  const tas = new K.THREE.ConeGeometry(0.018, 0.075, lod ? 5 : 7, 1); tas.translate(lp[0], lp[1] - 0.04, lp[2] - 0.01);
  K.skin(tas, M.custom({ name: 'wolf.tassel', color: 0xd8d0c8, team: 1, rough: 1 }), () => wt, { label: 'wolf.harness' });
  // the dyed wrap at the root of the tail
  const tA = AXIS[7], tB = AXIS[8], tt = [0, tB[1] - tA[1], tB[2] - tA[2]], tl = Math.hypot(...tt);
  band(K, [0, tA[1] + (tB[1] - tA[1]) * 0.45, tA[2] + (tB[2] - tA[2]) * 0.45], tt.map((x) => x / tl), 0.04, () => 0.008, [12, 8, 6][lod], leather, 0, 'wolf.harness');
}

// coats: a pack is not eight copies. The grey of the painted atlas is the body with no variant set (a viewer, the
// menu's townsman's dog); by its id (RIG.variantGroups) two in five wear the dark coat instead (the cape spreading
// down the flanks). (A third, tawny coat needs a part shown with one bit and hidden by another, which the budget
// tally does not yet count as exclusive: left out until it does.)
const COATS = [[undefined, [1, 1, 1], 'coat_dark'], ['coat_dark', [0.5, 0.48, 0.46], undefined]];
const VARIANTS = [{ name: 'coat_dark', group: 'coat', weight: 2, none: 3 }];
// (the rig's clips by name, for dev/anim_quadruped.js bake)
export const RIGCLIPS = WOLF.RIGCLIPS;
// (MODELS.md idleLong: left alone, it sits down after about 20 s and curls up to sleep after about a minute)
export const meta = Object.assign({}, WOLF.meta, { id: 'wolf', name: 'Dire Wolf', variants: VARIANTS,
  idleLong: [{ after: 20, enter: 'sitDown', loop: 'sit', exit: 'stand' }, { after: 60, loop: 'sleep', exit: 'stand', blend: 1.5, wake: 0.35 }] });

export function build(K, { lod, options = {} }) {
  for (const b of SK.bones) {
    if (b.parent === null) continue;
    const ph = BONE[b.parent].head;
    K.bone(b.name, { parent: b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  const M = K.M, base = options.raw ? RAW : CUT;
  if (options.outline) { BASE.skin(K, base, { lod, mat: M.custom({ name: 'outline', color: 0x050505, rough: 1 }), label: 'wolf_b.skin' }); return; }
  const LAY = K.layer('wolf_b.skin', { albedo: (c, S) => paintSkin(c, S, 'albedo'), team: (c, S) => paintSkin(c, S, 'team'), height: (c, S) => paintSkin(c, S, 'height') });
  const FUR = K.layer('wolf_b.fur', { albedo: (c, S) => paintTufts(c, S, 'albedo'), team: (c, S) => paintTufts(c, S, 'team'), height: (c, S) => paintTufts(c, S, 'height'), alpha: true });
  const skinM = M.custom({ name: 'wolf_b.skin', color: 0xffffff, layer: LAY, team: 0, rough: 0.95, bump: 0.8 });
  const furM = M.custom({ name: 'wolf_b.fur', color: 0xffffff, layer: FUR, alpha: 'cutout', side: 'double', team: 0, rough: 1, bump: 0.4, grime: 0 });
  harness(K, lod, M);
  if (!options.raw) mouthParts(K, lod, M);
  for (const [variant, tint, unless] of COATS) BASE.skin(K, base, { lod, parts: ['skin', 'pale'], mat: skinM, uv: UVOF, label: 'wolf_b.skin', variant, unless, color: () => tint });
  BASE.skin(K, base, { lod, parts: ['nose'], mat: M.custom({ name: 'wolf_b.nose', color: 0x141110, rough: 0.3 }), label: 'wolf_b.nose' });
  // eyes: amber, 1.5 times the sculpt's, in the painted socket
  if (lod < 2) for (const sx of [1, -1]) {
    const c = [EYE[0] * sx * 0.97, EYE[1], EYE[2]];
    K.mesh(K.ball(0.02, lod ? 5 : 8, lod ? 4 : 6), M.custom({ name: 'wolf_b.eye', color: 0xc9861c, rough: 0.15 }), { bone: 'head', space: 'model', pos: c, label: 'wolf_b.eye' });
    if (!lod) K.mesh(K.ball(0.01, 5, 4), M.custom({ name: 'wolf_b.pupil', color: 0x050505, rough: 0.1 }), { bone: 'head', space: 'model', pos: [c[0] + 0.011 * sx, c[1], c[2] + 0.01], label: 'wolf_b.eye' });
  }
  if (options.nocards) return;
  const list = [], nz = (a) => { const l = Math.hypot(...a); return a.map((q) => q / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const step = lod === 2 ? 2 : 1;
  // the mane: from the nape over the withers to mid-back, tallest at the withers, a crest and two flaring rows
  for (let i = 0, z = 0.24; z > BLANKET.z0 - 0.01; z -= 0.022 * step, i++) {
    // (mixed lengths, so the crest's edge is ragged, never a row of even teeth)
    const rr = ((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1, y = topAt(z), h = (0.06 + 0.05 * bell(z, -0.12, 0.3)) * (0.7 + 0.55 * rr), at = wtAt([0, y, z]);
    list.push({ p: [0, y - 0.012, z], d: nz([0, 0.75, -1]), w: [1, 0, 0], len: h, wid: 0.075, uv: [0.5, 1, 1, 0], taper: 0.2, bend: [0, -0.012, -0.01], wt: at.wt });
    if (lod < 2) for (const sx of [1, -1]) list.push({ p: [0.018 * sx, y - 0.016, z + 0.012], d: nz([0.75 * sx, 0.45, -0.85]), w: nz([0, 0.85, -0.45].map((q, k) => q + [0.6 * sx, 0, 0][k] * 0.2)).map((q, k) => k === 0 ? q : q), len: h * 0.9, wid: 0.07, uv: [0.5, 1, 1, 0], taper: 0.2, bend: [0, -0.02, 0], wt: at.wt });
  }
  // the ruff: round the neck from the cheeks to the throat, standing out and back
  for (let k = 0; k < (lod === 2 ? 6 : 14); k++) {
    const a = (k / ((lod === 2 ? 6 : 14) - 1) - 0.5) * Math.PI * 1.5, z = 0.2 + 0.03 * Math.cos(a);
    const y0 = topAt(z), cy = y0 - 0.09, r = 0.1, p = [Math.sin(a + Math.PI / 2) > -2 ? Math.sin(a) * r * 1.05 : 0, cy - Math.cos(a) * r * 0.0 + (Math.cos(a) < 0 ? 0 : 0), z];
    // (a from -135 to 135 degrees round the neck, 0 under the throat)
    const dir = [Math.sin(a), -Math.cos(a), 0], pp = [dir[0] * r, cy + dir[1] * r * 0.95, z], at = wtAt(pp);
    const d = nz([dir[0] * 0.45, dir[1] * 0.45 - 0.15, -0.85]);
    list.push({ p: [at.p[0] - dir[0] * 0.01, at.p[1] - dir[1] * 0.01, at.p[2]], d, w: nz(cr(d, at.n)), len: 0.1, wid: 0.085, uv: [0, 1, 0.5, 0], taper: 0.25, bend: [0, -0.015, -0.01], wt: at.wt });
    void p;
  }
  // the brush: rings of tufts along the tail, dark above and pale under, raked back along it
  for (let s = 0.36; s < 0.98; s += 0.11 * step) {
    const i = Math.min(AXIS.length - 2, 7 + Math.floor((s - 0.36) / 0.62 * 3)), a = AXIS[i], b = AXIS[i + 1], f = ((s - 0.36) / 0.62 * 3) % 1;
    const c = [0, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], ax = nz([0, b[1] - a[1], b[2] - a[2]]);
    for (let k = 0; k < (lod === 2 ? 3 : 6); k++) {
      const ang = (k / (lod === 2 ? 3 : 6)) * Math.PI * 2, rad = nz([Math.sin(ang), Math.cos(ang) * -ax[2], Math.cos(ang) * ax[1]]), at = wtAt([c[0] + rad[0] * 0.04, c[1] + rad[1] * 0.04, c[2] + rad[2] * 0.04]);
      const d = nz([rad[0] * 0.55 + ax[0], rad[1] * 0.55 + ax[1], rad[2] * 0.55 + ax[2]]);
      list.push({ p: at.p, d, w: nz(cr(d, rad)), len: 0.1, wid: 0.075, uv: Math.cos(ang) > 0 ? [0.5, 1, 1, 0] : [0, 1, 0.5, 0], taper: 0.2, wt: at.wt });
    }
  }
  BASE.cards(K, list, furM, { seg: lod === 2 ? 1 : 2, label: 'wolf_b.cards' });
}
// wolf_loft.js's clips, with the head and neck carried low: the neck dropped 23 degrees at its root, the head turned back
// up 9 so the muzzle points ahead and a little down
let QX = null;
export function pose(Pz, clip, phase) {
  WOLF.pose(Pz, clip, phase);
  const THREE = Pz.K.THREE;
  if (!QX) QX = { n: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.4), h: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.16) };
  if (Pz.B.neck0) Pz.B.neck0.quaternion.multiply(QX.n);
  if (Pz.B.head) Pz.B.head.quaternion.multiply(QX.h);
  // the head carried low and a little to one side, the tail held out to the other, so the outline from overhead is
  // an animal's and not a straight bar: most at a stand, less on the move, none in the bite or the crouch before it (both go straight at the mark)
  const k = /^(idle|sit|rest|sleep|turn)/.test(clip) ? 1 : /^(walk|trot|gallop|walkslow)/.test(clip) ? 0.55 : 0;
  if (k) {
    const yq = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
    if (Pz.B.neck0) Pz.B.neck0.quaternion.premultiply(yq(0.3 * k));
    if (Pz.B.neck1) Pz.B.neck1.quaternion.premultiply(yq(0.12 * k));
    if (Pz.B.tail0) Pz.B.tail0.quaternion.premultiply(yq(-0.5 * k));
    if (Pz.B.tail1) Pz.B.tail1.quaternion.premultiply(yq(-0.2 * k));
  }
}
export const PAINT = { skin: paintSkin, tufts: paintTufts, uv: UVOF };
