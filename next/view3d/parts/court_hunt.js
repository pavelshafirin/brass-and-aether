// The Court hunters' kit: what the six Court infantry carry and wear over the body: the add-ons that hang or are held.
// The Court's people are five: Briar Archer, Thornspear, Lumen Oracle, Stormcaller and Veilblade (the Thornweaver is a
// great spider of bark and moss, built on the many-legged rig; briarCloak stays here for anyone's cape).
//
// Since the owner's review of 24 Dec (view3d/DESIGN.md section 9, "People are living things too"), a figure is one
// continuous skin with its clothes painted on: tunic, leggings, wraps, bracers, belts, the Thornspear's bark
// breastplate, the casters' robes and the war paint are the painter's (from the colour sheets in
// gallery/court_paint.html), not shells. This file keeps only true add-ons, rigid or on cloth bones: capes and cloaks
// with their hoods (raised or thrown back), the capelet and mantle, pouches and sash tails, the headdresses, the leaf
// camouflage and living briar laid on a cape, the bow and arrow, quiver, spear, bark shield, the three staves with the
// seed-lantern, and the knives. hunter() still dresses body.js's figure with its garments as a STAND-IN body until the
// painted skins exist.
//
// The brief (the owner's words): a lighter, forest-dwelling hunter's feel. Real hunters' gear, hand-made and worn: wool
// and hide, bark, horn and antler, cord and sinew. No gowns from a fairy play, no glowing jewellery, no brass. The only
// light is the Oracle's seed-lantern, a living seed in a withy cage.
//
// Team colour is dyed wool in big shapes (the L6 rule: about a third of what the game camera sees from above): a
// cape or capelet, a mantle's border, the linings, the sash tails and scarf ends, the shield's face, ribbons on staves
// and the spear; on the painted skins, the sheets add a dyed tunic panel or sash where the camera looks.
//
//   import * as C from '../parts/court.js';
//   const F = C.hunter(K, 'archer', { figure, hood });   // in build(K, { lod }): bones, body, stand-in dress and kit
//   ... return { data: { cloth: F.huntCloth } };         // and in pose(): C.hunterPose(P, 'archer', clip, phase, data)
//
// Each builder takes body.js's figure context F (F.K, F.lod, F.J the rest joints, F.d the rig's dims, F.H the stature)
// and an options object, records its triangles under 'court.<builder>' and returns what a model needs (bones made,
// the surface of a cape for laying things on it). Rest rotations of the rig's bones are identity, so a bone's frame is
// model space moved to the bone's head (F.J[bone]).
import * as HR from '../anim/humanoid.js';
import * as BODY from './body.js';
import { TAU, PI, clamp, lerp, smooth, rng, hash, L, CPAL, Batch, sweep, strip, paintVC } from './court_base.js';
import { mats } from './court_mat.js';
import { lay } from './court_tex.js';
import { feyBow, thornArrow, quiver } from './court_fey.js';

const LAB = (n) => 'court.' + n;
const SIDES = [['L', 1], ['R', -1]];

// ---------------------------------------------------------------- materials (wool, hide and the dyes)
// The garment shells of body.js carry no vertex colours, so these hold their colour in the descriptor.
const hcache = new WeakMap();
export function huntMats(K) {
  if (hcache.has(K)) return hcache.get(K);
  const C = (name, o) => K.M.custom(Object.assign({ name: 'court.' + name }, o));
  const memo = {}, m = (key, f) => memo[key] || (memo[key] = f());
  const H = {
    // undyed or plant-dyed wool, felted and worn
    // (one-sided: a cape is two sheets, the outside and the lining, which costs what one two-sided sheet does and lets
    // the lining be another cloth; `thin` is two-sided, for ribbons and tails)
    wool: (hex, thin) => m('w' + hex + !!thin, () => C('wool_' + hex.toString(16) + (thin ? 'd' : ''), { color: hex, layer: lay(K, 'cloth'), bump: 1.4, rough: 0.96, rep: [6, 6], sheen: 0.25, ...(thin ? { side: 'double' } : {}) })),
    // wool in the owner's colour (a strong dye, a little faded where it is worn)
    dyed: (amt = 1, thin) => m('d' + amt + !!thin, () => C('woolTeam' + (amt === 1 ? '' : amt) + (thin ? 'd' : ''), { color: 0xffffff, team: amt, layer: lay(K, 'cloth'), bump: 1.4, rough: 0.94, rep: [6, 6], sheen: 0.3, ...(thin ? { side: 'double' } : {}) })),
    // tanned hide and buckskin
    hide: (hex) => m('h' + hex, () => C('hide_' + hex.toString(16), { color: hex, layer: lay(K, 'leather'), bump: 1.3, rough: 0.74, rep: [4, 4] })),
    // the wraps round the shins: strips of coarse wool
    wraps: (hex) => m('r' + hex, () => C('wraps_' + hex.toString(16), { color: hex, layer: lay(K, 'cloth'), bump: 2.2, rough: 0.97, rep: [3, 10] })),
    // a steel knife blade, honed: dull grey, bright only at the edge
    steel: () => m('steel', () => C('knife', { color: 0xa9adb0, metal: 1, rough: 0.36, layer: 'metal', bump: 0.2, grime: 0.35, side: 'double' })),
  };
  hcache.set(K, H);
  return H;
}

// ---------------------------------------------------------------- plumbing
// a grid sheet from rows of model-space points (rows[i][k]); uv u across, v down. face: fn(p) -> [x, y, z], the way
// its front should face near p (its triangles are wound to show their front that way); face.inward turns it round
function gridGeo(K, rows, face) {
  const T = K.THREE, pos = [], uv = [], idx = [], R = rows.length, Cn = rows[0].length;
  for (let i = 0; i < R; i++) for (let k = 0; k < Cn; k++) { pos.push(...rows[i][k]); uv.push(k / (Cn - 1) * 2, i / (R - 1) * 2); }
  for (let i = 0; i < R - 1; i++) for (let k = 0; k < Cn - 1; k++) { const a = i * Cn + k, b = a + 1, c = a + Cn, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (face) {
    let vote = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], v = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], f = face([pos[a], pos[a + 1], pos[a + 2]]);
      vote += Math.sign(n[0] * f[0] + n[1] * f[1] + n[2] * f[2]);
    }
    if ((vote < 0) !== !!face.inward) for (let t = 0; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// a rigid piece on a bone: g in model space at rest, moved into the bone's frame
function onBone(F, g, mat, bone, label, o = {}) {
  const J = F.J[bone]; g.translate(-J[0], -J[1], -J[2]);
  F.K.mesh(g, mat, Object.assign({ bone, label }, o));
}
// (the same, with no step where a fifth influence gives way to a fourth: every share less the fifth's, so one that
// drops out of the four has come down to nothing first. [fig12] a welt whose rings mix two hem vertices' weights,
// eight influences between them, had its rings jump where the cut moved from one to the next)
function top4soft(w) {
  const e = Object.entries(w).filter(([, v]) => v > 1e-4).sort((a, b) => b[1] - a[1]), cut = e.length > 4 ? e[4][1] : 0;
  return top4(Object.fromEntries(e.slice(0, 4).map(([k, v]) => [k, v - cut])));
}
function onBoneBatch(F, B, bone, label) { const J = F.J[bone]; B.flush({ bone, label, m: new F.K.THREE.Matrix4().makeTranslation(-J[0], -J[1], -J[2]) }); }
// at most four influences, normalised
function top4(w) {
  const e = Object.entries(w).filter(([, v]) => v > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, [, v]) => a + v, 0) || 1;
  const o = {}; for (const [k, v] of e) o[k] = v / s; return o;
}
// make a bone if the rig's set did not (same names as the rig's cloth chains, so a set that has them keeps its own
// posing); remembered on F.huntCloth for hunterPose to swing
function ensureBone(F, name, parent, head, tail) {
  if (F.has(name)) return false;
  const ph = F.J[parent];
  F.K.bone(name, { parent, pos: [head[0] - ph[0], head[1] - ph[1], head[2] - ph[2]] });
  F.J[name] = head; F.T[name] = tail;
  (F.huntCloth = F.huntCloth || []).push(name);
  return true;
}
// the rig's cloak chains, as humanoid.js places them for the bow set
function ensureCloak(F) {
  const { H, J } = F, c = J.chest;
  for (const [S, s] of SIDES) {
    const h1 = [c[0] + s * 0.07 * H, c[1] + 0.1 * H, c[2] - 0.08 * H], t1 = [h1[0], h1[1] - 0.2 * H, h1[2]], t2 = [t1[0], t1[1] - 0.22 * H, t1[2]], t3 = [t2[0], t2[1] - 0.2 * H, t2[2]];
    ensureBone(F, 'cloak_' + S + '1', 'chest', h1, t1);
    ensureBone(F, 'cloak_' + S + '2', 'cloak_' + S + '1', t1, t2);
    ensureBone(F, 'cloak_' + S + '3', 'cloak_' + S + '2', t2, t3);
  }
}
// weights along a chain of bones (each bone's head to tail at rest), from `root` at its start: a vertex takes the
// segment it lies beside, blended half and half across each joint
function chainWeights(F, chain, root) {
  const seg = chain.map((b) => [F.J[b], F.T[b]]);
  return (i, x, y, z) => {
    let best = 0, bd = Infinity, bf = 0;
    seg.forEach(([a, b], k) => {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
      const f = clamp(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / l2, k === 0 ? -1 : 0, 1);
      const d = Math.hypot(x - a[0] - ab[0] * f, y - a[1] - ab[1] * f, z - a[2] - ab[2] * f);
      if (d < bd) { bd = d; best = k; bf = f; }
    });
    const cur = chain[best], prev = best > 0 ? chain[best - 1] : root, next = chain[best + 1];
    if (bf < 0.5) return top4({ [cur]: 0.5 + Math.max(bf, -0.5), [prev]: 0.5 - Math.max(bf, -0.5) });
    return next ? top4({ [cur]: 1.5 - bf, [next]: bf - 0.5 }) : { [cur]: 1 };
  };
}

// [court6] 30 Dec (the owner: "the capes start below and far away from the shoulders"): the cloth's top laid on the
// figure's own skin. The fitted LOD 0 skin (skin_figure.js context: F.skinMesh) as a soup of the trunk's (the neck's
// foot with it) and the arms' triangles near the shoulders; a ray from inside the upper chest out through a point of the cape finds
// the skin's outer surface there (the farthest crossing: an arm's far side, not its near one).
function capeSoup(F) {
  if (F._capeSoup !== undefined) return F._capeSoup;
  const m = F.skinMesh; if (!m || !m.isl) return (F._capeSoup = null);
  const P = m.position, yMin = F.d.shY - 0.36 * F.H, t = [];
  for (let k = 0; k < m.isl.length; k++) {
    // (skin_figure.js ISL: the arms are arm1 / arm_1; the neck is the head's island, taken below the jaw)
    const r = m.isl[k]; if (r !== 'trunk' && r !== 'arm1' && r !== 'arm_1' && r !== 'head') continue;
    const a = m.index[k * 3], b = m.index[k * 3 + 1], c = m.index[k * 3 + 2];
    if (r === 'head' && Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > F.d.shY + 0.07 * F.H) continue;
    if (Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < yMin) continue;
    t.push(a, b, c);
  }
  // (each part: a soup and the weights of its vertex a; a cape already laid joins as a part of its level of detail, so
  // that one laid over it lies on it, never under)
  const w = m.joints && m.weights && m.bones ? (a) => { const o = {}; for (let j = 0; j < 4; j++) { const wt = m.weights[a * 4 + j]; if (wt > 0) { const n = m.bones[m.joints[a * 4 + j]]; o[n] = (o[n] || 0) + wt; } } return o; } : null;
  return (F._capeSoup = [{ p: P, t, w, lod: -1 }]);
}
// (the farthest crossing within maxT: the outermost surface there, past the skin's inner sheets where the arm's tube runs
// into the trunk, but not an arm hanging forward well beyond the point, which would put the cloth on the arm's far side)
function farHit(parts, o, d, lod, maxT = Infinity) {
  let best = null;
  for (const S of parts) {
    if (S.lod >= 0 && S.lod !== lod) continue;
    let sb = null;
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
      if (t > 1e-6 && t < maxT && (sb === null || t > sb.t)) sb = { t, a: T[k], b: T[k + 1], c: T[k + 2], u, v, S };
    }
    if (sb && (best === null || sb.t > best.t)) best = sb;
  }
  return best;
}

// ---------------------------------------------------------------- the cape (and cloak, mantle, capelet)
// hunterCape(F, { len (H below the shoulder), span (degrees each side of the back's middle: 90 to the sides, 150 nearly
// closed at the front), off (H off the body), drop (H the hem stands off the back), spread (how much wider at the hem),
// rag (H: the ragged hem's tongues), armOut (H the fall stands out past the shoulder's point, 0.05), hug (H off the skin where the top lies on it, 0.03), armFollow (the share of the upper arm a short mantle's sides go with, 0), vee (a mantle: closed at the throat, parting below by vee radians each side), curve (how much the hem rises toward the front edges, 0.3), hang (how much of the
// stand-off the cloth gives back below the shoulder, against the arm, 0.5), cols (columns at LOD 0), rows ([LOD 0's t
// down the cape, LOD 1's]), folds (the folds' count a radian round the back, 6; fewer for a narrow capelet's few
// columns, which would alias more and read as facets), foldAmp (H, the folds' depth: 0.011 at LOD 0), zones: [{ u0, u1, t0, t1, mat }] (u -1..1 across, t 0..1 down: panels and
// borders of different cloth), lining (a material: a second sheet inside), weights ('v8': the weights before the smooth field, below), pin ([{ a, b, r }]: capsules in the rest pose, a quiver or pack strapped on over it, under which the cloth keeps to the back), armBack (the arm's share behind the shoulder's joint, as a part of the rest), armBackW (H, how far behind it that is reached, 0.05), weltBlur (rings: the hem's welt's weights blurred along it), seed, label }): a cape of wool or hide
// from the shoulders, open at the front, its hem cut into ragged tongues. It hangs on the rig's cloak chains
// (cloak_L1/L2, cloak_R1/R2; made here when the kind's set has none, and swung by hunterPose). Triangles, 15 x 5 cells
// outside and lining: 192 / 48 / 8. Returns { surf(u, t, lift), weights, top, len }.
// ([storm1] 31 Dec, for a great mantle all round a figure, each opt-in: open(t) (radians each side of the front
// middle where the mantle is open at t, in place of vee's straight parting: a cope's fronts), colsL ([LOD 0, 1, 2]
// columns, for a sheet all round that needs more than a cape's), sideBlend (H, how wide the sides pass from the chain's
// back to the body's front, 0.05), armFall (H below the shoulder over which armFollow dies away), fronts ([a0, a1]:
// radians from the front's middle; a mantle all round hangs its fronts on the rig's front chains, cloakF_L1.. and
// cloakF_R1.., humanoid.js frontCloak, passing to the back's chains between a0 and a1 round the sides; frontTop, H under
// the top where the fronts' chains begin to take it, 0.1), frontOut (H the front stands off farther at the hem), trunk (the body's share passing from the chest down the
// spine to the pelvis toward the hips); [storm2] yoke ({ r0, r1, down, dz }: the cloth over the shoulders and on the
// upper arms on the rig's shoulder bones for a mantle, cloakS_L / _R, humanoid.js shoulderCloak); [storm3] foldFrom (u => t:
// where the folds begin, under a yoke's curve), zones' t0f / t1f (curved panel edges), hood (below))
export function hunterCape(F, o = {}) {
  const { K, d, H, lod } = F;
  ensureCloak(F);
  const len = (o.len ?? 0.3) * H, span = (o.span ?? 110) * PI / 180, off = (o.off ?? 0.028) * H, drop = (o.drop ?? 0.04) * H, spread = o.spread ?? 0.22;
  const rag = (o.rag ?? 0.035) * H, seed = o.seed || 3, top = d.shY + 0.028 * H, armX = d.shX + (o.armOut ?? 0.05) * H * F.gl;   // ([archer8] o.armOut: how far out past the shoulder's point the fall stands, H)
  // (27 Dec: LOD 0, the close view's level, has the room for half as many columns again and nine rows, so the folds
  // round and the hem curves instead of breaking into facets; the game camera's LOD 1 is as it was)
  const nc = o.colsL ? o.colsL[Math.min(lod, 2)] : L(lod, Math.round((o.cols || 13) * 1.6), 7, 3), ts = o.rows && lod < 2 ? o.rows[lod].slice() : lod === 0 ? [0, 0.06, 0.15, 0.27, 0.4, 0.54, 0.68, 0.83, 1] : lod === 1 ? [0, 0.08, 0.5, 1] : [0, 1];
  const yLo = F.TORSO[0].y, yHi = d.shY - 0.01 * H;
  // [court6] (the outside: rows down the top's 0.09 H, three at LOD 0 (LOD 1 has no room in its budget), so the cloth rounds over the shoulder
  // instead of cutting under its curve from the collar to the shoulder's point; the lining, unseen there, keeps its rows)
  const ts0 = ts.slice();
  if (lod < 2) { const ex = (lod === 0 ? [0.03, 0.06, 0.09] : []).map((y) => y * H / len).filter((t) => t < 0.9 && !ts.some((x) => Math.abs(x - t) < 0.015)); ts.push(...ex); ts.sort((a, b) => a - b); }
  // ([court7] o.cleanFront: the tongues die away toward the front edges, so a short capelet's front flaps end in a clean
  // edge instead of ragged scraps where the hem rises to the collar)
  const edgeK = (u) => (o.cleanFront ? 1 - smooth((Math.abs(u) - 0.55) / 0.35) : 1);
  const tongue = (u) => { if (lod === 2) return 0.3 * edgeK(u); const k = Math.round((u + 1) / 2 * (nc - 1)); return edgeK(u) * (lod === 1 ? 0.3 + 0.4 * hash(k, seed) : (k % 2 ? 1 : 0.12) * (0.55 + 0.45 * hash(k, seed))); };
  // t 0 is the collar, round the neck's foot; the next row sits on the shoulders' points, so the cloth slopes over
  // them instead of standing out like a shelf
  const nr = F.ring('torso', yHi), neck = F.TORSO[F.TORSO.length - 2];
  const surf0 = (u, t, lift = 0) => {
    if (t <= 0) {
      // ([court6] 2.9, was 2.6: the collar closes to a narrow V at the throat; [archer8] a mantle (o.vee) closes it)
      const a = u * Math.min(span, o.vee != null ? PI - 0.03 : 2.9), c = Math.cos(a), s = Math.sin(a), R = neck.rx * 1.15 + off * 0.5;
      // ([court6] at the neck's foot on the skin: 0.045 H over the shoulder joints at the back and sides, down to the
      // notch of the throat in front; the torso ring it had stood at the top of the chest, so the cape began there)
      return [s * (R + lift), d.shY + 0.045 * H + (c < 0 ? c * 0.03 * H : 0), nr.c[2] - c * (neck.rb * 1.1 + off * 0.5 + lift) + (c < 0 ? -c * 0.012 * H : 0)];
    }
    // the hem curved (longest down the back, rising toward the front edges) and uneven, so that it is cloth, not a box
    // (o.hem(u): the hem's own cut on top of that, e.g. a swallow-tail's two long points and the notch between)
    const hc = (1 - (o.curve ?? 0.3) * u * u + (lod === 0 ? 0.06 * edgeK(u) * (hash(Math.round((u + 1) * 7), seed + 5) - 0.5) : 0)) * (o.hem ? o.hem(u) : 1);
    // ([archer8] o.vee: a mantle, closed round the base of the neck at the throat and parting below it in a narrow
    // inverted V, o.vee radians each side at the hem, so it lies over the tops of both shoulders and across the top of
    // the chest instead of hanging from the sides of the shoulders; the owner, 30 Dec: "the cape is still on the sides
    // of their shoulders")
    const a = u * (o.open ? Math.min(span, PI - 0.03 - o.open(t)) : o.vee != null ? Math.min(span, PI - 0.03 - o.vee * t) : span), y = top - t * len * hc - (t >= 0.999 ? rag * tongue(u) : 0), r = F.ring('torso', clamp(y, yLo, yHi)), sp = 1 + t * spread;
    // over the shoulders: narrower at the top and lower at the sides (the slope from the neck to the shoulder's point),
    // so the cape rounds over them; below the upper arm it falls straight, clear of the arms
    const dt = 0.12 * H / Math.max(len, 0.05 * H), k = smooth(t / dt), c = Math.cos(a), s = Math.sin(a);
    // (below the shoulder it hangs in against the upper arm: o.hang of the stand-off taken back by the hem; a few folds
    // deepening toward the hem)
    const hang = 1 - (o.hang ?? 0.5) * smooth((t - 0.3) / 0.7) * (1 - Math.abs(c));
    const RX = (Math.max(r.rx, armX) * lerp(0.82, 1, k) + off * hang) * sp, fold = lod < 2 ? (o.foldAmp ?? (lod === 0 ? 0.011 : 0.007)) * H * Math.sin(a * (o.folds ?? 6) + seed) * (o.foldFrom ? smooth((t - o.foldFrom(u)) / 0.3) : smooth(t * 1.5)) : 0;
    // (LOD 0: a second, finer set of folds between the big ones, deepening toward the hem as cloth hangs)
    const fold2 = lod === 0 ? 0.35 * (o.foldAmp ?? 0.011) * H * Math.sin(a * (o.folds ?? 6) * 2.3 + seed * 1.7) * smooth((t - 0.2) / 0.8) : 0;
    // ([storm1] o.frontOut, H: a mantle all round stands off the front more and more down its length, clear of the
    // thighs and the knees in a stride; cut to the ring of the hips, its fronts lay flat against the legs)
    const RB = r.rb + off + t * drop + fold + fold2, RF = r.rf + off + (fold + fold2) * 0.5 + (o.frontOut ? o.frontOut * H * smooth((t - 0.1) / 0.6) : 0);
    const x = s * RX, z = r.c[2] - c * (c > 0 ? RB : RF), yy = y - 0.07 * H * s * s * (1 - k);
    const nx = s, nz = -c, nl = Math.hypot(nx, nz) || 1;
    return [x + nx / nl * lift, yy, z + nz / nl * lift];
  };
  // [court6] the top on the body: each point of the shape above moved in along the ray from inside the upper chest
  // until it lies o.hug (H) off the skin, so the collar closes round the neck's foot and the cloth lies on the
  // trapezius and over the points of the shoulders (0.03 H off the rest skin: measured on the marker renders, 0.01 H left
  // the shoulders of the posed figure, the tunic's shoulders, showing through it); from the shoulder's point down the shape takes back its own
  // stand-off (where it was farther out than the skin), so the fall and the hem hang as designed. Never inside the skin.
  // (a second cape laid over a first, a capelet over a cloak, lies on the first: each cape's outside joins the soup;
  // below the ray's origin, the upper chest, a point is reached level from the body's axis at its own height, so that the
  // fall meets the outer side of the hanging arm, not the armpit behind it)
  const soup = capeSoup(F), hug = (o.hug ?? 0.03) * H, yA = d.shY - 0.1 * H;
  const origin = (y) => { const yo = Math.min(y, yA); return [0, yo, F.ring('torso', clamp(yo, yLo, yHi)).c[2]]; };
  // the skin's own weights where a ray from inside meets it (the hit triangle's first corner), for the cloth lying on it
  // ([archer9] a smooth average of the skin's weights round the point: every skin vertex near it, by a bell of its
  // distance (0.022 H wide), so that the cloth's weights run on from vertex to vertex as the skin's do. They were the
  // weights of the one skin triangle a ray met, its first corner's: neighbours differed by half, and the cloth between
  // them was pulled out into spikes whenever an arm moved. The forearm and hand are left out: a hanging arm beside
  // the cloth is no part of the shoulder it lies on)
  const skinVerts = (() => {
    if (!soup) return null;
    const S0 = soup.find((S) => S.lod === -1 && S.w); if (!S0) return null;
    if (S0._verts) return S0._verts;
    const seen = new Set(S0.t), vs = [];
    for (const a of seen) { const w = S0.w(a), o2 = {}; let sum = 0; for (const n in w) if (!/^(farm|hand)_/.test(n) && F.J[n]) { o2[n] = w[n]; sum += w[n]; } if (sum > 0.3) vs.push([S0.p[a * 3], S0.p[a * 3 + 1], S0.p[a * 3 + 2], o2, sum]); }
    return (S0._verts = vs);
  })();
  const skinW = (p) => {
    if (!skinVerts) return null;
    const sg = 0.022 * H, w = {}; let sum = 0, near = Infinity;
    for (const v of skinVerts) { const d2 = (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2 + (v[2] - p[2]) ** 2; if (d2 < near) near = d2; }
    // (the bell centred on the nearest skin's distance, so a cloth standing off the skin still finds it)
    const d0 = Math.sqrt(near);
    for (const v of skinVerts) { const dd = Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) - d0; if (dd > 3 * sg) continue; const k = Math.exp(-((dd / sg) ** 2)); for (const n in v[3]) w[n] = (w[n] || 0) + k * v[3][n] / v[4]; sum += k; }
    if (sum <= 0) return null;
    for (const n in w) w[n] /= sum;
    return w;
  };
  // (the top, from the collar down to tS, 0.09 H under the top: its rays swept evenly from the collar's direction to
  // the shoulder's, so that it has points all over the trapezius and the top of the shoulder; a row straight from the
  // collar to the shoulder's point cut under them and left the shoulders bare)
  const tS = Math.min(0.6, 0.09 * H / len), nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l, l]; };
  const surf = (u, t, lift = 0) => {
    if (soup && t > 0 && t < tS) {
      const A = origin(yA), q0 = surf0(u, 0, 0), qS = surf0(u, tS, 0), n0 = nrm([q0[0] - A[0], q0[1] - A[1], q0[2] - A[2]]), nS = nrm([qS[0] - A[0], qS[1] - A[1], qS[2] - A[2]]);
      const f = t / tS, dir = nrm([0, 1, 2].map((i) => n0[i] + (nS[i] - n0[i]) * f)), hit = farHit(soup, A, dir, lod, Math.max(n0[3], nS[3]) * 1.5 + 0.03 * H);
      if (hit) { const r = hit.t + hug + lift; return [A[0] + dir[0] * r, A[1] + dir[1] * r, A[2] + dir[2] * r]; }
    }
    const q = surf0(u, t, 0);
    if (!soup) return surf0(u, t, lift);
    const A = origin(q[1]);
    const v = [q[0] - A[0], q[1] - A[1], q[2] - A[2]], dist = Math.hypot(v[0], v[1], v[2]) || 1, dir = v.map((x) => x / dist);
    const hit = farHit(soup, A, dir, lod, dist * 1.5 + 0.03 * H);
    if (hit === null) return surf0(u, t, lift);
    const on = hit.t + hug, g = smooth((d.shY - 0.01 * H - q[1]) / (0.16 * H)), r = on + Math.max(0, dist - on) * g + lift;
    return [A[0] + dir[0] * r, A[1] + dir[1] * r, A[2] + dir[2] * r];
  };
  // [archer9] (30 Dec, the owner: "the cloak ... seems to split into little shreds in some animations") The weights are
  // one smooth field over the cloth. They were taken, where the top lies on the skin, from the skin triangle under each
  // vertex: neighbours a few millimetres apart got the chest, the clavicle, the upper arm or even the forearm in
  // different shares, and as soon as an arm moved the cloth between them was pulled out into spikes (edges 5 to 15 times
  // their length in the Archer's shot). Now: the chest at the collar and down the middle of the back; the clavicles
  // over the shoulders; the upper arm at the shoulder's point (o.armRide, so the deltoid does not rise through the
  // cloth) and, for a short mantle, down the flap that lies on it (o.armFollow); and from below the shoulder blades the
  // cloak's chain, link by link, the left and the right side's blended across the back. Every share changes over a
  // hand's breadth or more, never between two neighbours.
  const cy1 = F.J.cloak_L1[1] - 0.2 * H, cy2 = cy1 - 0.22 * H;
  // ([storm2] o.yoke: a great mantle's share of each upper arm goes to the rig's shoulder bone for it, cloakS_L / _R
  // (humanoid.js shoulderCloak: part of the arm's turn, as a slerp about the joint), so the cloth over a raised arm
  // rides up on it instead of being drawn in to the joint through the deltoid)
  const yoke = (w, x, y, z) => {
    if (!o.yoke || !F.J.cloakS_L) return w;
    const S = x > 0 ? 'L' : 'R', j = F.J['uarm_' + S], Y = o.yoke;
    for (const s of ['L', 'R']) if (w['uarm_' + s]) { w['cloakS_' + s] = (w['cloakS_' + s] || 0) + w['uarm_' + s]; delete w['uarm_' + s]; }
    // (all of it where the cloth lies on the upper arm, from over the joint down o.yoke.down (H), dying away over
    // o.yoke.r1 (H) beyond o.yoke.r0 from the arm's line: toward the neck, the shoulder blade, the chest and the fall
    // below, so the cloth over the shoulder moves as one piece and stretches evenly round it)
    const yb = j[1] - (Y.down ?? 0.15) * H, yc = clamp(y, yb, j[1] + 0.02 * H), dd = Math.hypot(Math.abs(x) - Math.abs(j[0]), y - yc, (z - j[2]) * (Y.dz ?? 1));
    const k = 1 - smooth((dd - (Y.r0 ?? 0.06) * H) / ((Y.r1 ?? 0.05) * H));
    if (k > 0) { for (const n in w) w[n] *= 1 - k; w['cloakS_' + S] = (w['cloakS_' + S] || 0) + k; }
    return w;
  };
  let wts = (i, x, y, z) => {
    const ax = Math.abs(x), S = x > 0 ? 'L' : 'R', side = smooth(ax / (0.08 * H)), sL = smooth(0.5 + x / (0.16 * H));
    // the chain's share: none at the collar, all of it from a quarter of the height down (the middle of the back a
    // little later than the sides, so the cloth lies on the spine's line); a mantle's front and sides (o.vee) stay the
    // body's, only what falls behind the shoulders is the chain's
    const k1 = smooth((top - 0.015 * H - y) / (0.2 * H)), k2 = smooth((top - 0.16 * H - y) / (0.14 * H));
    let a = k1 * (0.6 + 0.4 * side) + k1 * 0.4 * (1 - side) * k2;
    let af = 0;
    if (o.fronts && F.J.cloakF_L1) {
      // ([storm1] the fronts on their own chains: the back's share round the back, the fronts' round the front, passing
      // from one to the other across the sides; the yoke over the shoulders stays the body's)
      const an = Math.atan2(ax, z - nr.c[2]), fr = 1 - smooth((an - o.fronts[0]) / (o.fronts[1] - o.fronts[0]));
      af = smooth((top - (o.frontTop ?? 0.1) * H - y) / (0.18 * H)) * fr; a *= 1 - fr;
    } else if (o.vee != null) a *= smooth((nr.c[2] - 0.005 * H - z) / ((o.sideBlend ?? 0.05) * H));
    // (o.pin: [{ a, b, r }] capsules in the rest pose, a quiver or a pack strapped on over the cloak: under them the
    // cloth is held to the back and keeps to the chest; it swings free from their edges)
    for (const pn of o.pin || []) { const ab = [pn.b[0] - pn.a[0], pn.b[1] - pn.a[1], pn.b[2] - pn.a[2]], tt = clamp(((x - pn.a[0]) * ab[0] + (y - pn.a[1]) * ab[1] + (z - pn.a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2), 0, 1);
      a *= smooth((Math.hypot(x - pn.a[0] - ab[0] * tt, y - pn.a[1] - ab[1] * tt, z - pn.a[2] - ab[2] * tt) - pn.r) / (pn.r * 1.2)); }
    const l2 = smooth((cy1 + 0.05 * H - y) / (0.1 * H)), l3 = smooth((cy2 + 0.05 * H - y) / (0.1 * H));
    // the body's share between the chest and the clavicles
    const cl = F.J.clav_L ? smooth((ax - 0.03 * H) / Math.max(0.02 * H, d.shX - 0.04 * H)) * (1 - smooth((d.shY - 0.05 * H - y) / (0.12 * H))) : 0, b = 1 - a - af;
    const w = { chest: b * (1 - cl), ['clav_' + S]: b * cl,
      cloak_L1: a * sL * (1 - l2), cloak_L2: a * sL * l2 * (1 - l3), cloak_L3: a * sL * l3, cloak_R1: a * (1 - sL) * (1 - l2), cloak_R2: a * (1 - sL) * l2 * (1 - l3), cloak_R3: a * (1 - sL) * l3 };
    if (af > 0) { const f1 = F.J.cloakF_L1[1] - 0.2 * H, f2 = f1 - 0.22 * H, m2 = smooth((f1 + 0.05 * H - y) / (0.1 * H)), m3 = smooth((f2 + 0.05 * H - y) / (0.1 * H));
      Object.assign(w, { cloakF_L1: af * sL * (1 - m2), cloakF_L2: af * sL * m2 * (1 - m3), cloakF_L3: af * sL * m3, cloakF_R1: af * (1 - sL) * (1 - m2), cloakF_R2: af * (1 - sL) * m2 * (1 - m3), cloakF_R3: af * (1 - sL) * m3 }); }
    // the upper arm: riding at the shoulder's point, and a mantle's flap going with the arm it lies on
    const ride = (o.armRide ?? 0.35) * smooth((ax - 0.55 * d.shX) / (0.45 * d.shX)) * smooth((y - (d.shY - 0.1 * H)) / (0.09 * H));
    const fol = (o.armFollow ?? 0) * smooth((ax - 0.5 * d.shX) / (0.5 * d.shX)) * smooth((d.shY + 0.02 * H - y) / (0.07 * H)) * (o.armFall ? 1 - smooth((d.shY - 0.05 * H - y) / (o.armFall * H)) : 1);
    // (o.armBack: the arm's share behind the shoulder's joint, as a part of what it is in front and over the top. The
    // drawing arm pulled back turns the upper arm a long way about the shoulder, and a mantle that rode with it at the
    // back of the shoulder was torn from the part that keeps to the back: [fig12] the Archer's mantle stretched 3 to 4
    // times there at the full draw. Behind the joint it lies on the shoulder blade, which the clavicle carries)
    const bk = F.J['uarm_' + S] && o.armBack != null ? lerp(1, o.armBack, smooth((F.J['uarm_' + S][2] - z) / ((o.armBackW ?? 0.05) * H))) : 1;
    const ua = F.J['uarm_' + S] ? 1 - (1 - ride * bk) * (1 - fol * bk) : 0;
    if (ua > 0) { for (const n in w) w[n] *= 1 - ua; w['uarm_' + S] = ua; }
    // ([storm1] o.trunk: a long mantle's body share goes down the trunk with it, from the chest to the pelvis by the
    // hips, so that the hips and the belly do not come through it when the chest turns or leans on them)
    if (o.trunk && w.chest) { const k = o.trunk * smooth((F.J.chest[1] - y) / Math.max(0.02 * H, F.J.chest[1] - d.hipY)), c0 = w.chest; w.chest = c0 * (1 - k); w.spine = (w.spine || 0) + c0 * k * (1 - k); w.pelvis = (w.pelvis || 0) + c0 * k * k; }
    for (const n in w) if (!F.J[n]) delete w[n];
    // where it lies on the skin, over the trapezius and the tops of the shoulders, it takes the skin's own weights, so
    // the shoulder that moves under it carries it; they give way to the field above by a hand's breadth under the
    // shoulder line
    const gs = smooth((d.shY - 0.015 * H - y) / (0.08 * H)), sw = gs < 1 ? skinW([x, y, z]) : null;
    if (!sw) return top4(yoke(w, x, y, z));
    const m = {}; for (const n in w) m[n] = w[n] * gs; for (const n in sw) if (F.J[n]) m[n] = (m[n] || 0) + sw[n] * (1 - gs);
    return top4(yoke(m, x, y, z));
  };
  // ([archer10] o.weights 'v8': the weights as they were before the smooth field, the skin's own under the cloth
  // where it lies on it (a ray from inside to the skin triangle under the vertex) and the two upper links of the chain
  // below. Kept for the kinds whose cloth the field made worse by the measure (dev/cloth3d.mjs): their capes are cut
  // for those weights)
  const skinW8 = (p) => {
    const A = origin(p[1]), v = [p[0] - A[0], p[1] - A[1], p[2] - A[2]], l = Math.hypot(v[0], v[1], v[2]) || 1;
    const hit = soup ? farHit(soup, A, v.map((x) => x / l), lod, l * 1.5 + 0.03 * H) : null;
    return hit && hit.S.w ? hit.S.w(hit.a) : null;
  };
  const wts8 = (i, x, y, z) => {
    // ([fig16] o.frontChest (H): a mantle brought down over the collarbones keeps its front to the chest: no share of the
    // chain's swing (nor, below, of the arm's) over this breadth in front of the shoulders' joints. The flaps hung from the
    // chain as the back does, and long enough to show from the front they were torn from the chest by every swing)
    const zj = F.J['uarm_' + (x > 0 ? 'L' : 'R')], fr = o.frontChest && zj ? smooth((z - zj[2] - 0.01 * H) / (o.frontChest * H)) : 0;
    const k = smooth((top - y) / Math.max(len, 0.05 * H)), c2 = smooth((top - 0.2 * H - y) / (0.2 * H)), side = smooth(Math.abs(x) / (0.08 * H)), a = k * (0.55 + 0.45 * side) * (1 - fr), sL = smooth(0.5 + x / (0.08 * H));
    const ax = Math.abs(x), cl = F.J.clav_L ? smooth((ax - 0.035 * H) / Math.max(0.01 * H, d.shX - 0.05 * H)) * (1 - smooth((d.shY - 0.04 * H - y) / (0.1 * H))) : 0;
    const ua = cl * 0.2 * smooth((ax - 0.75 * d.shX) / (0.3 * d.shX)), S = x > 0 ? 'L' : 'R', b = 1 - a;
    const w0 = { chest: b * (1 - cl), ['clav_' + S]: b * (cl - ua), ['uarm_' + S]: b * ua, cloak_L1: a * (1 - c2) * sL, cloak_L2: a * c2 * sL, cloak_R1: a * (1 - c2) * (1 - sL), cloak_R2: a * c2 * (1 - sL) };
    // (and the front, o.frontChest, the smooth chest and clavicles' shares, not the skin's under it: the pectoral's
    // triangles differ from their neighbours by the arm's share, which shredded the long front flaps in the swing)
    const gs = Math.max(fr, smooth((d.shY - 0.03 * H - y) / (0.14 * H))), sw = gs < 1 ? skinW8([x, y, z]) : null;
    if (!sw) return top4(w0);
    const w = {}; for (const n in w0) w[n] = w0[n] * gs; for (const n in sw) if (F.J[n]) w[n] = (w[n] || 0) + sw[n] * (1 - gs);
    const ride = (o.armRide ?? 0.35) * smooth((ax - 0.6 * d.shX) / (0.4 * d.shX)) * (1 - gs) * (1 - smooth((d.shY - 0.06 * H - y) / (0.08 * H)));
    if (ride > 0 && F.J['uarm_' + S]) { for (const n in w) w[n] *= 1 - ride; w['uarm_' + S] = (w['uarm_' + S] || 0) + ride; }
    const fol = (o.armFollow ?? 0) * smooth((ax - 0.7 * d.shX) / (0.3 * d.shX)) * smooth((d.shY - 0.01 * H - y) / (0.05 * H)) * (1 - fr);
    if (fol > 0 && F.J['uarm_' + S]) { for (const n in w) w[n] *= 1 - fol; w['uarm_' + S] = (w['uarm_' + S] || 0) + fol; }
    return top4(w);
  };
  if (o.weights === 'v8') wts = wts8;
  let zones = o.zones || [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: o.mat || huntMats(K).wool(0x6a5a44) }];
  // [court6] (the measuring view: every cape in one flat marker colour, skin_dress.js outline(K, true))
  if (K._capeMark) { zones = zones.map((z) => ({ ...z, mat: K._capeMark })); if (o.lining) o = { ...o, lining: K._capeMark }; }
  const label = o.label || LAB('hunterCape');
  const out = (p) => { const r = F.ring('torso', clamp(p[1], yLo, yHi)); return [p[0], 0, p[2] - r.c[2]]; }, inn = Object.assign((p) => out(p), { inward: true });
  const sheet = (z, lift, face) => {
    const T0 = lift < 0 ? ts0 : ts, cols = Math.max(2, Math.round((z.u1 - z.u0) / 2 * (nc - 1)) + 1), tt = [z.t0, ...T0.filter((t) => t > z.t0 + 0.02 && t < z.t1 - 0.02), z.t1];
    // ([storm3] z.t0f / z.t1f, u => t: a panel whose top or bottom edge is a curve across the cloth, a yoke dipping to a
    // point down the back; the rows of the nominal z.t0..z.t1 are spread to fit each column, so the count stays)
    const tu = !z.t0f && !z.t1f ? (t) => t : (t, u) => { const t0 = z.t0f ? z.t0f(u) : z.t0, t1 = z.t1f ? z.t1f(u) : z.t1; return t0 + (t - z.t0) / (z.t1 - z.t0) * (t1 - t0); };
    return gridGeo(K, tt.map((t) => Array.from({ length: cols }, (_, k) => { const u = lerp(z.u0, z.u1, k / (cols - 1)); return surf(u, tu(t, u), lift); })), face);
  };
  // the outside, one-sided, and the lining inside it (the outside's own cloth unless o.lining)
  // (the outside joins the soup the next cape is laid on, once this one is done; its vertices' weights are this cape's)
  const laid = [];
  for (const z of zones) {
    const g = sheet(z, 0, out);
    if (soup) { const p = g.attributes.position.array.slice(), t = Array.from(g.index.array); const W = Array.from({ length: p.length / 3 }, (_, a) => wts(a, p[a * 3], p[a * 3 + 1], p[a * 3 + 2])); laid.push({ p, t, lod, w: (a) => W[a] }); }
    K.skin(g, z.mat, wts, { label });
  }
  // (o.cut: the lining cut like the outside, zone for zone, for a cape whose zones leave gaps: a slit up the back)
  for (const z of o.lining ? (o.cut ? zones.map((z) => ({ ...z, mat: o.lining })) : [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: o.lining }]) : zones) K.skin(sheet(z, -0.003 * H, inn), z.mat, wts, { label });
  // (LOD 0) the hem turned and stitched: a thin rolled welt along the bottom edge of each panel that reaches it, so
  // the close view shows a finished edge, not the cut of a single sheet
  // ([archer10] laid on the cloth's outside, its own radius off the surface: centred in the sheet, half of it lay
  // under the cloth, inside the arm or the chest wherever the cloth lies on them)
  if (lod === 0 && o.hemRoll !== false) for (const z of zones) {
    if (z.t1 < 0.999) continue;
    const n = Math.max(3, Math.round((z.u1 - z.u0) / 2 * (nc - 1)) * 2), pts = [];
    for (let k = 0; k <= n; k++) { const q = surf(lerp(z.u0, z.u1, k / n), 1, 0.0035 * H); pts.push(new K.THREE.Vector3(q[0], q[1] + 0.002 * H, q[2])); }
    // ([archer9] each ring of the welt takes the weights of its own centre on the hem: taken vertex by vertex, the
    // four corners of a ring 2 mm across could differ, and the welt frayed)
    // ([fig12] o.weltBlur, rings: and then blurred along the welt, a bell that many rings wide each side, so that they change from ring to ring
    // as smoothly as along the hem's edge: weighed afresh at every ring, 7 mm apart, each met the steps of the ragged
    // hem and the turns of the arm's share between two of the sheet's columns at full strength, and the Archer's
    // mantle's welt stretched 4 times at the back of the drawing shoulder while the cloth beside it held. Carried from
    // the hem's own vertices instead, it left the body it lies on and went in under the skin. Not for every kind: the
    // Thornspear's mantle, cut for the older weights, went deeper into the body with it)
    const curve = new K.THREE.CatmullRomCurve3(pts), nr2 = n * 2;
    const raw = Array.from({ length: nr2 + 1 }, (_, j) => { const c = curve.getPointAt(j / nr2); return wts(0, c.x, c.y - 0.002 * H, c.z); });
    const sg = o.weltBlur || 0, ringW = !sg ? raw : raw.map((_, j) => { const m = {}; let ss = 0;
      for (let i = Math.max(0, j - 3 * sg); i <= Math.min(nr2, j + 3 * sg); i++) { const k = Math.exp(-(((i - j) / sg) ** 2) / 2); ss += k; for (const b in raw[i]) m[b] = (m[b] || 0) + raw[i][b] * k; }
      for (const b in m) m[b] /= ss; return top4soft(m); });
    K.skin(new K.THREE.TubeGeometry(curve, n * 2, 0.0035 * H, 4, false), z.mat, (i) => ringW[Math.min(n * 2, Math.floor(i / 5))], { label });
  }
  // ([storm3] o.hood ({ t1, w, mat, cols: [LOD 0, 1], rows: [LOD 0, 1] }): a great mantle's hood lying down flat on the
  // back, part of the cloth: from the collar, where its opening lies rolled round the back of the neck, to a soft point
  // o.hood.t1 down the back, o.hood.w (u) each side at its widest; a doubled layer of cloth, fullest down its middle,
  // its edges lying down on the mantle. Laid on the cape's own surface and weighed as the cloth under it, so it goes
  // with the back wherever the back goes. None at LOD 2)
  if (o.hood && lod < 2) {
    const h = o.hood, hc = (h.cols || [11, 5])[lod], hr = (h.rows || [10, 4])[lod], base = [], rows = [];
    const half = (s) => h.w * (s < 0.35 ? lerp(1, 1.06, s / 0.35) : 1.06 * Math.cos((s - 0.35) / 0.65 * PI / 2) ** 0.8);
    for (let i = 0; i <= hr; i++) {
      const s = i / hr, row = [];
      for (let k = 0; k < hc; k++) {
        const v = lerp(-1, 1, k / (hc - 1)), u = v * half(s), t = s * h.t1;
        const lift = H * (0.005 + 0.011 * (1 - v ** 4) ** 0.5 * (1 - 0.5 * s) + 0.01 * (1 - smooth(s / 0.18)) * (1 - 0.5 * v * v));
        row.push(surf(u, t, lift)); base.push(surf(u, t, 0));
      }
      rows.push(row);
    }
    const W = base.map((q) => wts(0, q[0], q[1], q[2]));
    K.skin(gridGeo(K, rows, out), h.mat, (i) => W[i], { label });
  }
  if (soup) soup.push(...laid);
  return { surf, weights: wts, top, len };
}
// [fig18] hunterYoke(F, { mat, edge, clasp, w (H, each lappet's breadth at the shoulder), low (H under the shoulder line
// where they meet), gap (H between them there), lift (H off what it lies on), edgeR (H, the pale welt's radius) }): the
// front of a short mantle as a piece of its own. (31 Dec, the owner: the Thornspear "looks as if he wears none" from the
// front: the mantle's front flaps, longer, tore at 9 to 21 times their length in the swing, being the cape chain's and
// the arm's at once.) Two lappets of the mantle's hide come forward over the shoulders from the shoulder line, where they
// lie on the mantle, over the collarbones and down to meet, nearly, under the throat, with a toggle of bone between
// them; each is the chest's and the collarbone's only (no share of the cape's chain or of the upper arm), so the swing
// of the back never pulls them. Laid on the skin (or the mantle already laid) by the cape's own rays; a pale welt along
// each lappet's outer edge, so the dark hide reads over the dark tunic. Call after hunterCape. Triangles, both lappets
// with welts and toggle: 316 / 24 / 4.
export function hunterYoke(F, o = {}) {
  const { K, d, H, lod } = F, T = K.THREE, soup = capeSoup(F); if (!soup) return;
  const yA = d.shY - 0.1 * H, zA = F.ring('torso', yA).c[2], A = [0, yA, zA], nr = F.ring('torso', d.shY - 0.01 * H);
  // (the far levels have no room for the welt's tube: LOD 1 draws the lappet's outer fifth as a band of the pale
  // edge's own, LOD 2 only that band)
  const lift = (o.lift ?? 0.005) * H, nS = L(lod, 10, 3, 1), label = o.label || LAB('hunterYoke');
  const vs = lod === 0 ? [-0.5, -0.2, 0.15, 0.5] : [-0.5, -0.3, 0.5], band = lod === 0 ? 0 : 1;
  // the surface along a ray from inside the upper chest toward q: the farthest crossing (the mantle's outside where it
  // is there, else the skin), lift off it
  const onBody = (q) => { const v = [q[0] - A[0], q[1] - A[1], q[2] - A[2]], l = Math.hypot(v[0], v[1], v[2]) || 1, dir = v.map((x) => x / l), hit = farHit(soup, A, dir, lod, l * 1.5 + 0.03 * H);
    const r = hit ? hit.t + lift : l; return [A[0] + dir[0] * r, A[1] + dir[1] * r, A[2] + dir[2] * r]; };
  // rigid on the chest and the collarbone: the collarbone's share from the middle of the shoulder outward
  const wts = (i, x, y, z) => { const S = x > 0 ? 'L' : 'R', cl = F.J['clav_' + S] ? 0.85 * smooth((Math.abs(x) - 0.3 * d.shX) / (0.4 * d.shX)) : 0; return top4({ chest: 1 - cl, ['clav_' + S]: cl }); };
  const out = (p) => [p[0], p[1] - (d.shY - 0.05 * H), p[2] - zA];
  const wide = (o.w ?? 0.065) * H, low = (o.low ?? 0.08) * H, gap = (o.gap ?? 0.012) * H;
  for (const [, sd] of SIDES) {
    // the lappet's middle line: from the top of the shoulder (over the mantle, a little behind the joint) forward over
    // the point of the collarbone and down to the meeting under the throat; a quadratic through three points
    const f0 = F.ring('torso', d.shY - 0.02 * H), fl = F.ring('torso', d.shY - low);
    const P0 = [sd * 0.6 * d.shX, d.shY + 0.03 * H, nr.c[2] - 0.2 * nr.rb], P1 = [sd * 0.5 * d.shX, d.shY - 0.01 * H, f0.c[2] + f0.rf],
      P2 = [sd * (gap / 2 + wide * 0.32), d.shY - low, fl.c[2] + fl.rf];
    const mid = (s) => [0, 1, 2].map((k) => (1 - s) * (1 - s) * P0[k] + 2 * s * (1 - s) * P1[k] + s * s * P2[k]);
    const rows = [], outEdge = [];
    for (let i = 0; i <= nS; i++) {
      const s = i / nS, m = mid(s), m2 = mid(Math.min(1, s + 0.01)), m1 = mid(Math.max(0, s - 0.01));
      const tg = [m2[0] - m1[0], m2[1] - m1[1], m2[2] - m1[2]], nv = [m[0] - A[0], m[1] - A[1], m[2] - A[2]];
      let ac = [tg[1] * nv[2] - tg[2] * nv[1], tg[2] * nv[0] - tg[0] * nv[2], tg[0] * nv[1] - tg[1] * nv[0]]; const al = Math.hypot(...ac) || 1; ac = ac.map((x) => x / al);
      // (across, v: -0.5 the outer edge, toward the arm and down the chest, +0.5 the edge along the neck; narrowing to
      // the meeting, its end cut square)
      if (ac[1] < 0) ac = ac.map((x) => -x);
      const w = wide * lerp(1, 0.62, s);
      const row = vs.map((v) => onBody([m[0] + ac[0] * v * w, m[1] + ac[1] * v * w, m[2] + ac[2] * v * w]));
      rows.push(row); outEdge.push(row[0].slice());
    }
    if (lod < 2) K.skin(gridGeo(K, rows.map((r) => r.slice(band)), out), o.mat, wts, { label });
    if (band && o.edge) K.skin(gridGeo(K, rows.map((r) => r.slice(0, 2)), out), o.edge, wts, { label, color: o.edgeColor });
    // the welt: a pale cord stitched along the outer edge, standing its own radius off the surface
    if (lod === 0 && o.edge) {
      const r = (o.edgeR ?? 0.0042) * H, pts = outEdge.map((p) => { const n = [p[0] - A[0], p[1] - A[1], p[2] - A[2]], l = Math.hypot(...n); return new T.Vector3(p[0] + n[0] / l * r * 0.6, p[1] + n[1] / l * r * 0.6, p[2] + n[2] / l * r * 0.6); });
      K.skin(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 14, r, 3, false), o.edge, wts, { label, color: o.edgeColor });
    }
  }
  // the toggle: a short bar of bone across the meeting, on the chest
  if (lod === 0 && o.clasp) {
    const fl = F.ring('torso', d.shY - low), c = onBody([0, d.shY - low, fl.c[2] + fl.rf]), r = 0.006 * H;
    const g = new T.CylinderGeometry(r, r, gap + 0.035 * H, 7, 1); g.rotateZ(PI / 2); g.translate(c[0], c[1], c[2] + r * 0.5);
    K.skin(g, o.clasp, () => ({ chest: 1 }), { label, color: o.claspColor });
  }
}
// (head pieces are built in the head bone's own frame, as body.js's F.headInfo gives it: y0 and hh from the bone; z0,
// when given (skin_figure.js context), the skull's middle forward of the bone)
// a hood up over the head (rigid on 'head'): a loose cowl open at the face, its point (a short liripipe) lying back,
// its skirt spread over the shoulders; one-sided, lined (o.lining, or its own cloth) at LOD 0 and 1 where the face's
// opening shows the inside; it stands out at the sides over the pointed ears (o.ears, 0.32 of the radius). o: { mat,
// lining, size, ears, open (the opening's half-angle from the back, degrees: 150), brow (hh: how far the cowl's brow
// juts forward over the face, a deep hood that keeps the face in shadow) }. The hood thrown back is hoodDown. 552 / 144 / 16.
export function hoodUp(F, o = {}) {
  const { K, lod } = F, hi = F.headInfo, hh = hi.hh, s = o.size || 1;
  if (K._capeMark) o = { ...o, mat: K._capeMark, lining: K._capeMark, inner: K._capeMark };   // [court6] the measuring view
  const c = [0, hi.y0 + 0.5 * hh, -0.06 * hh + (hi.z0 || 0)], r0 = 0.47 * hh * s, fo = (o.open || 150) * PI / 180, brow = o.brow || 0;
  // (rows and columns enough for a round cowl at the menu's camera: with 7 by 9 it was a faceted paper bag)
  // (27 Dec: LOD 0 finer again for the close view's budget: rows every 8-10 degrees, 17 columns)
  const th = lod === 0 ? [-55, -45, -35, -25, -15, -5, 5, 15, 25, 35, 45, 55, 64, 72, 80, 88] : lod === 1 ? [-55, -15, 25, 60, 88] : [-50, 20, 88];
  const nc = L(lod, 17, 8, 5);
  const P = (phi, tdeg) => {
    // room for the pointed ears: the cowl stands out at the sides from the cheek to above the brow
    const ear = Math.pow(Math.abs(Math.sin(phi)), 2) * smooth((tdeg + 15) / 25) * smooth((70 - tdeg) / 30) * (o.ears ?? 0.32);
    const t = tdeg * PI / 180, R = r0 * (1 + 0.55 * smooth((-tdeg - 10) / 45) + ear) * (1 + (lod === 0 ? 0.03 * Math.sin(phi * 5) : 0));
    let x = Math.sin(phi) * Math.cos(t) * R, y = Math.sin(t) * R * 1.12, z = -Math.cos(phi) * Math.cos(t) * R;
    const back = Math.max(0, Math.cos(phi)), pk = smooth((tdeg - 35) / 55) * back;
    z -= pk * 0.42 * hh; y -= pk * 0.12 * hh;              // the point lies back and down
    // (o.brow: the front edge drawn forward and down over the brow, most at the top of the opening)
    if (brow) { const fr = Math.max(0, -Math.cos(phi)), up = smooth((tdeg + 10) / 60); z += brow * hh * fr * fr * up; y -= 0.3 * brow * hh * fr * fr * up * smooth((tdeg - 40) / 40); }
    if (tdeg < -20) y -= (-20 - tdeg) / 35 * 0.1 * hh;      // the skirt drops onto the shoulders
    return [c[0] + x, c[1] + y, c[2] + z];
  };
  const rows = th.map((t) => Array.from({ length: nc }, (_, k) => P(lerp(-fo, fo, k / (nc - 1)), t)));
  const out = (p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]], mat = o.mat || huntMats(K).wool(0x5a4c3a);
  K.mesh(gridGeo(K, rows, out), mat, { bone: 'head', label: o.label || LAB('hoodUp') });
  if (lod < 2) {
    const inner = th.slice(0, lod === 0 ? 8 : 3).map((t) => Array.from({ length: nc }, (_, k) => { const p = P(lerp(-fo, fo, k / (nc - 1)), t); return [c[0] + (p[0] - c[0]) * 0.97, c[1] + (p[1] - c[1]) * 0.97, c[2] + (p[2] - c[2]) * 0.97]; }));
    // ([court6] o.inner: the inside's own cloth, darker than the roll at the opening, so the face lies in shadow)
    K.mesh(gridGeo(K, inner, Object.assign((p) => out(p), { inward: true })), o.inner || o.lining || mat, { bone: 'head', label: o.label || LAB('hoodUp') });
    // the hem round the face's opening, rolled back in the lining's cloth: the cut edge of a single sheet read as an
    // unfinished line where the hood meets the hair, and the roll frames the face (in the owner's colour, when lined so)
    const T = K.THREE, up = th.filter((t) => t >= th[0]), pts = [...up.map((t) => P(-fo, t)), ...up.slice(0, -1).reverse().map((t) => P(fo, t))];
    const pull = (p) => { const d = out(p), l = Math.hypot(d[0], d[1], d[2]) || 1, r = 0.02 * hh; return new T.Vector3(p[0] - d[0] / l * r * 0.4, p[1] - d[1] / l * r * 0.4, p[2] - d[2] / l * r * 0.4); };
    const curve = new T.CatmullRomCurve3(pts.map(pull));
    K.mesh(new T.TubeGeometry(curve, lod === 0 ? 24 : 10, 0.024 * hh * s, lod === 0 ? 5 : 3, false), o.lining || mat, { bone: 'head', label: o.label || LAB('hoodUp') });
  }
  return { center: c, radius: r0, point: P };
}
// a hood down: rolled at the nape, its crown lying flat on the shoulder blades (rigid on 'chest'). 60 / 24 / 0.
export function hoodDown(F, o = {}) {
  const { K, d, H, lod } = F;
  if (lod === 2) return;
  const r = F.ring('torso', d.shY - 0.01 * H), y = d.neckY - 0.004 * H, mat = o.mat || huntMats(K).wool(0x5a4c3a), B = new Batch(K);
  const arc = []; for (let i = 0; i <= 6; i++) { const a = lerp(-1.25, 1.25, i / 6); arc.push([Math.sin(a) * 0.085 * H * F.g / 0.9, y + 0.006 * H * Math.cos(a), -0.012 * H - Math.cos(a) * 0.075 * H]); }
  B.add(sweep(K, arc, 0.02 * H, { seg: L(lod, 6, 4), steps: L(lod, 10, 5), flat: 0.45, up: [0, 1, 0], cap: false }), mat, {});
  // the crown of the hood lying back: a pointed sheet down the back
  const rows = [0, 0.5, 1].map((t) => [-1, 0, 1].map((u) => { const w = (1 - t * 0.8) * 0.07 * H, yy = y - 0.01 * H - t * 0.13 * H, rr = F.ring('torso', Math.max(yy, F.TORSO[0].y)); return [u * w, yy, rr.c[2] - rr.rb - 0.04 * H - 0.008 * H * (1 - Math.abs(u))]; }));
  B.raw(gridGeo(K, rows), mat);
  onBoneBatch(F, B, 'chest', o.label || LAB('hoodDown'));
}
// ---------------------------------------------------------------- pouches and sash tails
// (the belt and the sash's band round the waist are paint on the figure's skin; what hangs from them is here)
// beltKit(F, { y (model y of the belt), pouches (0..3), sash (a material: the sash's two tails hanging at the left
// hip, on skirt_L), toggle }): leather pouches with flaps, a horn toggle, sash tails. 100 / 40 / 0.
export function beltKit(F, o = {}) {
  const { K, d, H, lod } = F, y = o.y ?? d.hipY + 0.03 * H, label = o.label || LAB('beltKit'), off = (o.off ?? 0.012) * H;
  if (o.sash && lod < 2) for (const dx of [0, 1]) {
    const r = F.ring('torso', y), x0 = r.rx + off - 0.012 * H - dx * 0.018 * H, z0 = r.c[2] + 0.02 * H - dx * 0.03 * H;
    const pts = [[x0, y - 0.01 * H, z0], [x0 + 0.012 * H, y - 0.1 * H, z0 + 0.004 * H], [x0 + 0.016 * H, y - (0.19 + dx * 0.04) * H, z0 - 0.006 * H]];
    const g = strip(K, pts, (t) => (0.024 - t * 0.006) * H, { steps: L(lod, 4, 2), side: [0.2, 0, 1] });
    K.skin(g, o.sash, (i, x, yy, z) => { const k = smooth((y - yy) / (0.15 * H)); return top4({ pelvis: 1 - k * 0.8, skirt_L: k * 0.8 }); }, { label });
  }
  if (lod === 2) return;
  const B = new Batch(K), M = mats(K), np = o.pouches ?? 2;
  for (let i = 0; i < np; i++) {
    const s = i % 2 ? -1 : 1, ax = 0.55 + (i > 1 ? 0.35 : 0), r = F.ring('torso', y - 0.03 * H);
    const a = s * ax, x = Math.sin(a) * (r.rx + off + 0.012 * H), z = r.c[2] + Math.cos(a) * (r.rf + off + 0.012 * H);
    // (LOD 0: the pouch's corners rounded, its flap stitched down with a bone toggle through it)
    B.add(K.box(0.048 * H, 0.058 * H, 0.03 * H, lod === 0 ? 0.005 * H : 0), M.leather(), { pos: [x, y - 0.045 * H, z], rot: [0, a, 0], color: i % 2 ? CPAL.leather : 0x6e5038 });
    if (lod === 0) {
      B.add(K.box(0.052 * H, 0.024 * H, 0.034 * H, 0.003 * H), M.leather(), { pos: [x, y - 0.024 * H, z + 0.002 * H], rot: [-0.1, a, 0], color: CPAL.leatherDark });
      const fx = Math.sin(a), fz = Math.cos(a);
      B.add(K.cyl(0.0035 * H, 0.0035 * H, 0.014 * H, 5), M.horn(), { pos: [x + fx * 0.02 * H, y - 0.036 * H, z + fz * 0.02 * H], rot: [0, a, PI / 2], color: CPAL.horn });
      for (let k = 0; k < 5; k++) { const u = (k / 4 - 0.5) * 0.04 * H; B.add(K.box(0.0045 * H, 0.0012 * H, 0.0012 * H, 0), M.leather(), { pos: [x + Math.cos(a) * u + fx * 0.0175 * H, y - 0.013 * H, z - Math.sin(a) * u + fz * 0.0175 * H], rot: [0, a, 0], color: 0xb8a27c }); }
    }
  }
  if (lod === 0 && o.toggle !== false) { const r = F.ring('torso', y); B.add(K.cyl(0.006 * H, 0.006 * H, 0.04 * H, 5), M.horn(), { pos: [0.012 * H, y, r.c[2] + r.rf + off + 0.008 * H], rot: [0, 0, PI / 2], color: CPAL.horn }); }
  // (LOD 0) the belt's bone buckle beside the toggle, and studs of horn round the front of the belt
  if (lod === 0) {
    const r = F.ring('torso', y), zf = r.c[2] + r.rf + off * 0.6;
    B.add(new K.THREE.TorusGeometry(0.011 * H, 0.0028 * H, 4, 8), M.horn(), { pos: [-0.016 * H, y, zf + 0.004 * H], scale: [1, 1.3, 1], color: 0xd6c9a6 });
    for (let k = -4; k <= 4; k++) { if (Math.abs(k) < 2) continue; const a = k * 0.2, x = Math.sin(a) * (r.rx + off * 0.6), z = r.c[2] + Math.cos(a) * (r.rf + off * 0.6); B.add(new K.THREE.SphereGeometry(0.0032 * H, 4, 2), M.horn(), { pos: [x, y, z], color: 0xd6c9a6 }); }
  }
  onBoneBatch(F, B, 'pelvis', label);
}
// ---------------------------------------------------------------- headwear
// antlers(F, { span, cap (false: none, the antlers rising from the hair), feathers (7) }): a stag's antlers on a hide
// cap with a fringe of hawk feathers at the back (the Stormcaller's headdress; rigid on 'head'). 430 / 130 / 24.
export function antlers(F, o = {}) {
  const { K, H, lod } = F, M = mats(K), hi = F.headInfo, hh = hi.hh, B = new Batch(K), sc = o.span || 1;
  const c = [0, hi.y0 + 0.86 * hh, -0.04 * hh + (hi.z0 || 0)];
  if (lod < 2 && o.cap !== false) B.add(new K.THREE.SphereGeometry(0.47 * hh, L(lod, 10, 7, 5), L(lod, 4, 3, 3), 0, TAU, 0, PI * 0.42), M.leather(), { pos: [0, hi.y0 + 0.5 * hh, -0.04 * hh + (hi.z0 || 0)], scale: [1.02, 1.05, 1.1], color: 0x4e3a2a });
  // (o.lean: fewer sides and steps, for a head that carries more than the antlers)
  const ant = 0xb8a68a, seg = { seg: L(lod, o.lean ? 4 : 5, 3, 3), steps: L(lod, o.lean ? 6 : 8, o.lean ? 3 : 4, 2), rough: 0.12, nfreq: 14, cap: lod === 0 };
  for (const [, s] of SIDES) {
    const beam = [[s * 0.2 * hh, c[1], c[2]], [s * 0.45 * hh, c[1] + 0.25 * hh * sc, c[2] - 0.1 * hh], [s * 0.7 * hh * sc, c[1] + 0.6 * hh * sc, c[2] - 0.12 * hh], [s * 0.78 * hh * sc, c[1] + 1.0 * hh * sc, c[2] - 0.02 * hh], [s * 0.7 * hh * sc, c[1] + 1.3 * hh * sc, c[2] + 0.08 * hh]];
    B.add(sweep(K, beam, [0.045 * hh, 0.016 * hh], seg), M.bone(), { color: ant });
    if (lod < 2) for (const [k, dx, dy, dz] of [[1, 0.1, 0.3, 0.32], [2, 0.22, 0.28, 0.05], [3, -0.05, 0.3, -0.18]]) {
      if (lod === 1 && k !== 2) continue;
      const b = beam[k]; B.add(sweep(K, [b, [b[0] + s * dx * hh * sc, b[1] + dy * hh * sc, b[2] + dz * hh]], [0.026 * hh, 0.008 * hh], { ...seg, steps: 2 }), M.bone(), { color: ant });
    }
  }
  // feathers hanging behind, the hawk's barred ones
  const nf = L(lod, o.feathers ?? 7, Math.min(3, o.feathers ?? 7));
  if (lod < 2) for (let i = 0; i < nf; i++) {
    const u = lerp(-0.8, 0.8, i / Math.max(1, nf - 1)), x = u * 0.36 * hh, y = hi.y0 + 0.52 * hh, z = -0.44 * hh - 0.04 * hh * (1 - Math.abs(u)) + (hi.z0 || 0);
    B.add(strip(K, [[x, y, z], [x * 1.3, y - 0.32 * hh, z - 0.1 * hh]], (t) => 0.06 * hh * (0.6 + 0.4 * Math.sin(t * PI)), { steps: 2, side: [1, 0, 0], uv: [0, 0, 1, 1] }), M.feather(), {});
  }
  B.flush({ bone: 'head', label: o.label || LAB('antlers') });
}
// a circlet of twisted briar round the brow (rigid on 'head'). 120 / 40 / 0.
export function briarCirclet(F, o = {}) {
  const { K, lod } = F;
  if (lod === 2) return;
  const M = mats(K), hi = F.headInfo, hh = hi.hh, B = new Batch(K), y = hi.y0 + 0.78 * hh, pts = [];
  for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU; pts.push([Math.sin(a) * 0.4 * hh, y + 0.04 * hh * Math.sin(a * 3), -0.05 * hh + Math.cos(a) * 0.47 * hh]); }
  B.add(sweep(K, pts, 0.03 * hh, { seg: L(lod, 4, 3), steps: L(lod, 18, 9), cap: false, rough: 0.2 }), M.bark('oak', [1, 3]), { color: 0x4a4026 });
  if (lod === 0) for (let i = 0; i < 9; i++) { const a = (i + 0.4) / 9 * TAU, p = [Math.sin(a) * 0.43 * hh, y + 0.03 * hh, -0.05 * hh + Math.cos(a) * 0.5 * hh]; B.add(new K.THREE.ConeGeometry(0.018 * hh, 0.12 * hh, 3), M.horn(), { pos: p, rot: [Math.cos(a) * 0.9 - 0.4, 0, -Math.sin(a) * 0.9], color: 0x3a2e1e }); }
  B.flush({ bone: 'head', label: o.label || LAB('briarCirclet') });
}

// ---------------------------------------------------------------- things laid on a cape
// leaf camouflage: leaf cards stitched over a cape (its surf) and a hood, in greens and browns. o: { cape, hood, n }.
// 2 a leaf: 180 / 56 / 0.
export function leafCamo(F, o = {}) {
  const { K, H, lod } = F;
  if (lod === 2) return;
  const M = mats(K), R = rng(o.seed || 41), cols = [0x5a6a32, 0x6e7438, 0x4a5a2a, 0x7a6232, 0x5e4e2a, 0x3e4c26];
  const leaf = (B, p, n, s) => {
    const T = K.THREE, N = new T.Vector3(...n).normalize(), down = new T.Vector3(R() - 0.5, -1, R() - 0.5).projectOnPlane(N).normalize(), side = new T.Vector3().crossVectors(N, down);
    const q = [p[0] + down.x * s, p[1] + down.y * s, p[2] + down.z * s];
    B.add(strip(K, [p, q], s * 0.42, { steps: 1, side: side.toArray(), normal: n }), M.leaf('broad'), { color: cols[Math.floor(R() * cols.length)] });
  };
  if (o.cape) {
    const B = new Batch(K), n = L(lod, o.n || 70, 22);
    for (let i = 0; i < n; i++) {
      const u = R() * 2 - 1, t = Math.pow(R(), 0.8) * 0.95, p = o.cape.surf(u, t, 0.006 * H), q = o.cape.surf(u, t, 0.02 * H);
      leaf(B, p, [q[0] - p[0], q[1] - p[1] + 0.004 * H, q[2] - p[2]], (0.045 + R() * 0.03) * H);
    }
    for (const [g, mat] of B.items) K.skin(g, mat, o.cape.weights, { label: o.label || LAB('leafCamo') });
    B.items = [];
  }
  if (o.hood) {
    const B = new Batch(K), n = L(lod, 24, 8);
    for (let i = 0; i < n; i++) {
      const phi = (R() * 2 - 1) * 2.2, th = -30 + R() * 100, p = o.hood.point(phi, th), c = o.hood.center;
      const nn = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...nn);
      leaf(B, [p[0] + nn[0] / l * 0.004 * H, p[1] + nn[1] / l * 0.004 * H, p[2] + nn[2] / l * 0.004 * H], nn, (0.04 + R() * 0.025) * H);
    }
    B.flush({ bone: 'head', label: o.label || LAB('leafCamo') });
  }
}
// living briar over a cloak: thorny stems running down it in loose zigzags, leafing here and there (skinned with
// the cape). o: { cape, n (stems) }. 420 / 120 / 0.
export function briarCloak(F, o = {}) {
  const { K, H, lod } = F;
  if (lod === 2 || !o.cape) return;
  const M = mats(K), R = rng(o.seed || 23), B = new Batch(K), n = L(lod, o.n || 5, 4), stem = 0x3a4422;
  for (let i = 0; i < n; i++) {
    const u0 = lerp(-0.85, 0.85, (i + 0.5) / n), pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6 * 0.96, u = clamp(u0 + Math.sin(k * 1.7 + i) * 0.14, -0.98, 0.98); pts.push(o.cape.surf(u, t, 0.009 * H)); }
    B.add(sweep(K, pts, [0.009 * H, 0.004 * H], { seg: 3, steps: L(lod, 10, 5), cap: false, rough: 0.15 }), M.bark('oak', [1, 4]), { color: stem });
    if (lod === 0) for (let k = 0; k < 5; k++) {
      const t = (k + R()) / 5 * 0.92, u = clamp(u0 + Math.sin(t * 6 * 1.7 / 0.96 + i) * 0.14, -0.98, 0.98), p = o.cape.surf(u, t, 0.012 * H), q = o.cape.surf(u, t, 0.03 * H);
      const dir = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], rx = Math.atan2(dir[2], dir[1]);
      B.add(new K.THREE.ConeGeometry(0.004 * H, 0.022 * H, 3, 1, true), M.horn(), { pos: p, rot: [rx, 0, 0], color: 0x5a3a22 });
      if (R() < 0.5) B.add(strip(K, [p, [p[0] + (R() - 0.5) * 0.03 * H, p[1] - 0.03 * H, p[2] + dir[2] * 0.3]], 0.011 * H, { steps: 1, side: [1, 0, 0] }), M.leaf('broad'), { color: 0x4e6a2c });
    }
  }
  for (const [g, mat] of B.items) K.skin(g, mat, o.cape.weights, { label: o.label || LAB('briarCloak') });
}
// a band of cloth along a chain of the rig's cloth bones (a scarf's ends, a stole, a pennant): o: { chain, root, w
// (H half width), mat, side ([x, y, z] across), off ([x, y, z] moved off the bones), taper }. 2 x 4 a bone at LOD 0.
export function chainBand(F, o = {}) {
  const { K, H, lod } = F, ch = o.chain.filter((b) => F.has(b));
  if (!ch.length || lod === 2 && o.lod2 !== true) return;
  const off = o.off || [0, 0, 0], pts = [F.J[ch[0]], ...ch.map((b) => F.T[b])].map((p) => [p[0] + off[0], p[1] + off[1], p[2] + off[2]]);
  const g = strip(K, pts, (t) => (o.w || 0.03) * H * (1 - (o.taper ?? 0.3) * t), { steps: L(lod, ch.length * 3, ch.length, 1), side: o.side || [1, 0, 0] });
  K.skin(g, o.mat, chainWeights(F, ch, o.root || 'chest'), { label: o.label || LAB('chainBand') });
}

// ---------------------------------------------------------------- weapons and tools
// thornSpear(K, { bone ('gun'), scale (the rig's prop scale), ribbon (a material) }): a long ash spear, its head a
// great blackthorn spike bound on with sinew, two lesser thorns below it; a dyed ribbon round the binding (the rig's
// pennant bones carry its ends when the set has them). Along +z: the point at 0.8, the butt at -0.42 (x scale).
// 150 / 60 / 20.
export function thornSpear(K, o = {}) {
  const lod = K.lod | 0, M = mats(K), s = o.scale || 1, B = new Batch(K), bone = o.bone || 'gun';
  B.add(sweep(K, [[0, 0, -0.42 * s], [0.003 * s, 0, 0.15 * s], [0, 0, 0.68 * s]], [0.0085 * s, 0.007 * s], { seg: L(lod, 6, 5, 3), steps: L(lod, 4, 2, 1), rough: 0.06, nfreq: 12 }), M.wood([1, 8]), { color: CPAL.sapwood });
  B.add(sweep(K, [[0, 0, 0.64 * s], [0, 0.002 * s, 0.73 * s], [0, 0.006 * s, 0.82 * s]], [0.011 * s, 0.0008 * s], { seg: L(lod, 6, 4, 3), steps: L(lod, 5, 3, 1) }), M.horn(), { color: 0x2e2420 });
  if (lod < 2) {
    B.add(K.cyl(0.0105 * s, 0.0105 * s, 0.05 * s, L(lod, 7, 5)), M.cord(), { pos: [0, 0, 0.655 * s], rot: [PI / 2, 0, 0], color: 0xb8a078 });
    for (const sd of [1, -1]) B.add(new K.THREE.ConeGeometry(0.0045 * s, 0.045 * s, 4), M.horn(), { pos: [sd * 0.012 * s, 0, 0.66 * s], rot: [PI / 2 - 0.0, 0, -sd * 0.5], color: 0x3a2e26 });
    B.add(K.cyl(0.0095 * s, 0.0095 * s, 0.03 * s, 6), M.horn(), { pos: [0, 0, -0.41 * s], rot: [PI / 2, 0, 0], color: 0x3a3028 });
  }
  if (o.ribbon && lod < 2) {
    B.add(K.cyl(0.0115 * s, 0.0115 * s, 0.018 * s, L(lod, 7, 5)), o.ribbon, { pos: [0, 0, 0.615 * s], rot: [PI / 2, 0, 0] });
    for (const [dx, l] of [[0.006, 0.09], [-0.008, 0.12]]) B.add(strip(K, [[dx * s, -0.004 * s, 0.61 * s], [dx * 2 * s, -l * 0.5 * s, 0.6 * s], [dx * 3 * s, -l * s, 0.585 * s]], 0.008 * s, { steps: L(lod, 3, 1), side: [0, 0, 1] }), o.ribbon, {});
  }
  B.flush({ bone, label: LAB('thornSpear') });
  return { sockets: { point: [0, 0, 0.82 * s], butt: [0, 0, -0.42 * s] } };
}
// barkShield(K, { bone ('farm_L'), pos, rot, r (radius), face (a material: dyed hide) }): a round shield of bark slabs
// on a withy frame, its face covered in dyed hide sewn on round a withy rim, a wooden boss; the face toward the
// part's +x. 260 / 120 / 24.
export function barkShield(K, o = {}) {
  const lod = K.lod | 0, M = mats(K), r = o.r || 0.11, B = new Batch(K), T = K.THREE;
  const q = new T.Quaternion().setFromEuler(new T.Euler(...(o.rot || [0, 0, 0]))), at = o.pos || [0, 0, 0];
  const put = (g, mat, p) => { g.rotateZ(-PI / 2); g.applyQuaternion(q); g.translate(...at); B.raw(paintVC(K, g, p.color ?? 0xffffff), mat); };
  const face = K.lathe(lod === 2 ? [[0.0001, 0.016], [r, 0]] : [[0.0001, 0.018], [r * 0.45, 0.013], [r * 0.85, 0.004], [r, 0]], L(lod, 14, 10, 6));
  put(face, o.face || M.dye('hide'), {});
  const back = K.lathe(lod === 2 ? [[r, -0.002], [0.0001, -0.008]] : [[r, -0.002], [r * 0.8, -0.006], [0.0001, -0.008]], L(lod, 10, 8, 6));
  put(back, M.bark('oak', [2, 2]), { color: 0x7a6650 });
  if (lod === 0) put(K.torus(r, 0.006, 3, 14).rotateX(PI / 2), M.wood([1, 6]), { color: CPAL.withy });
  if (lod < 2) put(K.lathe([[0.0001, 0.038], [0.02, 0.03], [0.03, 0.016]], L(lod, 8, 6)), M.wood(), { color: 0x5a4632 });
  if (lod === 0) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; put(new T.ConeGeometry(0.004, 0.03, 3, 1, true).translate(Math.cos(a) * r * 0.6, 0.02, Math.sin(a) * r * 0.6), M.horn(), { color: 0x3a2e26 }); }
  B.flush({ bone: o.bone || 'farm_L', label: LAB('barkShield') });
}
// casterStaff(K, { kind: 'lantern' | 'scarred' | 'thorn', bone ('prop_R'), scale, ribbon (material) }): the casters'
// staves along +z from the grip (the foot at -0.5, the head at 0.45, x scale):
//   lantern: a living branch, a few leaves still sprouting at its crook; a seed-lantern of woven withy hangs from it on
//     the rig's lantern bones (lantern_1 the cord, lantern_2 the cage) with a glowing seed in it (the only light);
//   scarred: a lightning-struck bough, charred black and split, a pale scar spiralling up it, forked at the head,
//     with a bundle of hawk feathers tied below the fork;
//   thorn: two blackthorn stems twisted round each other, the thorns left on, curling over at the head.
// Each has two dyed ribbons tied under the head. lantern 180 / 80 / 18, scarred 380 / 130 / 40, thorn 330 / 120 / 40.
export function casterStaff(K, o = {}) {
  // (o.thick: the shaft's girth over the default, its length kept; 26 Dec, the owner: the casters' staves thick
  // enough to read from the game camera beside the Thornspear's glaive)
  const lod = K.lod | 0, M = mats(K), s = o.scale || 1, B = new Batch(K), bone = o.bone || 'prop_R', kind = o.kind || 'lantern', tk = o.thick || 1;
  const sg = { seg: L(lod, 6, 4, 3), steps: L(lod, 10, 4, 2), rough: 0.1, nfreq: 10 };
  let headZ = 0.45 * s;
  if (kind === 'lantern') {
    B.add(sweep(K, [[0, 0, -0.5 * s], [0.006 * s, 0, -0.1 * s], [-0.004 * s, 0, 0.25 * s], [0, 0.01 * s, 0.42 * s], [0, 0.04 * s, 0.48 * s], [0, 0.075 * s, 0.47 * s], [0, 0.085 * s, 0.44 * s]], (t) => (0.011 - t * 0.005) * s * tk, sg), M.bark('birch', [1, 6]), { color: 0xd8d0c0 });
    if (lod < 2) for (let i = 0; i < L(lod, 5, 2); i++) { const z = (0.3 + i * 0.035) * s, a = i * 2.3; B.add(strip(K, [[0, 0, z], [Math.cos(a) * 0.035 * s, Math.sin(a) * 0.035 * s, z + 0.02 * s]], 0.009 * s, { steps: 1, side: [-Math.sin(a), Math.cos(a), 0] }), M.leaf('broad'), { color: 0x7a9a44 }); }
  } else if (kind === 'scarred') {
    const path = [[0, 0, -0.5 * s], [-0.006 * s, 0, -0.1 * s], [0.005 * s, 0.003 * s, 0.25 * s], [0, 0, 0.4 * s]];
    B.add(sweep(K, path, (t) => (0.014 - t * 0.003) * s * tk, { ...sg, rough: 0.18 }), M.bark('oak', [1, 6]), { color: 0x2c2622 });
    for (const sd of [1, -1]) B.add(sweep(K, [[0, 0, 0.38 * s], [sd * 0.016 * s, 0, 0.43 * s], [sd * 0.035 * s, 0.01 * s, 0.47 * s], [sd * 0.038 * s, 0.015 * s, 0.5 * s]], [0.01 * s * tk, 0.003 * s * tk], { ...sg, seg: L(lod, 5, 3, 3), steps: L(lod, 6, 3, 2), cap: lod === 0 }), M.bark('oak', [1, 3]), { color: 0x2c2622 });
    if (lod < 2) { const sp = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = t * TAU * 1.4; sp.push([Math.cos(a) * 0.0135 * s * tk, Math.sin(a) * 0.0135 * s * tk, lerp(-0.2, 0.42, t) * s]); } B.add(strip(K, sp, 0.004 * s, { steps: L(lod, 16, 6), side: (t) => [0, 0, 1] }), M.wood(), { color: 0xe8dcc0 }); }
    if (lod < 2) for (let i = 0; i < L(lod, 4, 2); i++) { const a = i / 4 * TAU; B.add(strip(K, [[Math.cos(a) * 0.012 * s * tk, Math.sin(a) * 0.012 * s * tk, 0.37 * s], [Math.cos(a) * 0.03 * s, Math.sin(a) * 0.03 * s - 0.08 * s, 0.33 * s]], 0.012 * s, { steps: 1, side: [Math.cos(a + 1.5), Math.sin(a + 1.5), 0] }), M.feather(), {}); }
    headZ = 0.36 * s;
  } else {
    for (const ph of [0, PI]) { const p = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = ph + t * TAU * 2.5, z = lerp(-0.5, 0.42, t) * s; p.push([Math.cos(a) * 0.007 * s, Math.sin(a) * 0.007 * s, z]); } p.push([0.02 * s, 0.03 * s, 0.48 * s], [0.0, 0.055 * s, 0.5 * s], [-0.02 * s, 0.05 * s, 0.47 * s]); B.add(sweep(K, ph ? p.slice(0, 13) : p, (t) => (0.008 - t * 0.004) * s, { ...sg, seg: L(lod, 4, 3, 3), steps: L(lod, 16, 7, 3) }), M.bark('oak', [1, 6]), { color: 0x3a2c22 }); }
    if (lod === 0) for (let i = 0; i < 12; i++) { const t = i / 12, a = i * 2.4, z = lerp(-0.3, 0.44, t) * s; B.add(new K.THREE.ConeGeometry(0.0028 * s, 0.018 * s, 3, 1, true), M.horn(), { pos: [Math.cos(a) * 0.011 * s, Math.sin(a) * 0.011 * s, z], rot: [0, 0, a - PI / 2], color: 0x4a3426 }); }
    headZ = 0.4 * s;
  }
  if (o.ribbon && lod < 2) for (const [dx, l] of [[0.01, 0.13], [-0.012, 0.17]]) B.add(strip(K, [[dx * s, -0.006 * s, headZ - 0.02 * s], [dx * 1.6 * s, -l * 0.5 * s, headZ - 0.035 * s], [dx * 2 * s, -l * s, headZ - 0.06 * s]], 0.011 * s, { steps: L(lod, 3, 1), side: [0, 0, 1] }), o.ribbon, {});
  if (o.ribbon && lod < 2) B.add(K.cyl(0.0125 * s * tk, 0.0125 * s * tk, 0.02 * s, L(lod, 7, 5)), o.ribbon, { pos: [0, 0, headZ - 0.01 * s], rot: [PI / 2, 0, 0] });
  B.flush({ bone, label: LAB('casterStaff') });
}
// the seed-lantern on the rig's lantern bones (cord on lantern_1, cage on lantern_2): a cage of six withy ribs round a
// seed that glows a cool green-white, its light a K.light. o.size: the cage and seed over the default (the cord kept),
// o.day: its light by day (0.25). 200 / 100 / 30.
export function seedLantern(K, F, o = {}) {
  const lod = K.lod | 0, M = mats(K), H = F.H, k = o.size || 1;
  if (!F.has('lantern_2')) return;
  const a = F.J.lantern_1, b = F.J.lantern_2, e = F.T.lantern_2, h = b[1] - e[1];
  { const B = new Batch(K); B.add(sweep(K, [[0, 0, 0], [0, b[1] - a[1], b[2] - a[2]]], 0.0018 * H, { seg: 3, steps: 1, cap: false }), M.cord(), { color: CPAL.cord }); B.flush({ bone: 'lantern_1', label: LAB('seedLantern') }); }
  const B = new Batch(K), n = L(lod, 5, 4, 0), rr = 0.032 * H * k, cy = -h * 0.6 * k;
  for (let i = 0; i < n; i++) { const t = i / n * TAU; B.add(sweep(K, [[0, 0, 0], [Math.cos(t) * rr, cy * 0.5, Math.sin(t) * rr], [Math.cos(t) * rr * 0.9, cy * 1.2, Math.sin(t) * rr * 0.9], [0, cy * 1.75, 0]], 0.0025 * H * Math.sqrt(k), { seg: 3, steps: L(lod, 4, 3), cap: false }), M.wood(), { color: CPAL.withy }); }
  B.add(new K.THREE.IcosahedronGeometry(0.019 * H * k, lod < 1 ? 1 : 0), M.bead(0xd8ffc0), { pos: [0, cy, 0], scale: [0.8, 1.15, 0.8] });
  B.flush({ bone: 'lantern_2', label: LAB('seedLantern') });
  K.light({ bone: 'lantern_2', pos: [0, cy, 0], color: 0xd0ffb8, size: 0.45 * k, day: o.day ?? 0.25, night: 1.3, flicker: 0.12 });
}
// curvedKnife(K, { bone ('prop_R'), scale }): a hunting knife held reversed: a curved steel blade leaving the little
// finger's side and lying back along the forearm, an antler grip wrapped in cord. The blade toward the rig's blade
// tip ([0, 0.1, -0.21] x scale). 100 / 56 / 20.
export function curvedKnife(K, o = {}) {
  const lod = K.lod | 0, M = mats(K), s = o.scale || 1, B = new Batch(K), HM = huntMats(K);
  B.add(sweep(K, [[0, 0, -0.045 * s], [0.002 * s, 0, 0.0], [0, 0, 0.048 * s]], (t) => (0.0085 + 0.0025 * Math.sin(t * PI)) * s, { seg: L(lod, 5, 4, 3), steps: L(lod, 3, 2, 1), rough: 0.12, cap: lod === 0 }), M.bone(), { color: 0xa8957a });
  if (lod < 2) B.add(K.cyl(0.01 * s, 0.01 * s, 0.03 * s, L(lod, 6, 4)), M.cord(), { pos: [0, 0, -0.01 * s], rot: [PI / 2, 0, 0], color: CPAL.cord });
  const tip = [0, 0.1 * s, -0.21 * s], pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6, bow = Math.sin(t * PI) * 0.025 * s; pts.push([0, lerp(0.0, tip[1], t) + bow * 0.9, lerp(-0.05 * s, tip[2], t) - bow * 0.45]); }
  B.add(strip(K, pts, (t) => (0.012 * (1 - t * t) + 0.0012) * s, { steps: L(lod, 8, 4, 2), side: [0, 0.86, 0.5] }), HM.steel(), {});
  B.flush({ bone: o.bone || 'prop_R', label: LAB('curvedKnife') });
}

// ---------------------------------------------------------------- the six, dressed
// Per unit: the rig's kind, the body's options and dress (body.js garments), then the kit. Colours: undyed and
// plant-dyed wools (moss, bark, walnut, slate), buckskin and dark hide.
const DRESS = {
  archer: { kind: 'archer', body: { hair: 'tied', hairColor: 0x6a4a2a, build: 'f', skin: 0xd9b096 } },
  sentinel: { kind: 'sentinel', body: { hair: 'tied', hairColor: 0x2e2418 } },
  oracle: { kind: 'oracle', body: { hair: 'long', hairColor: 0xd8cfc0, build: 'f', skin: 0xe0c4ae } },
  stormcaller: { kind: 'stormcaller', body: { hair: 'long', hairColor: 0x3a3836 } },
  veilblade: { kind: 'veilblade', body: { hair: 'crop', hairColor: 0x2a2018, build: 'f', skin: 0xc9a083 } },
};
export const HUNTERS = Object.keys(DRESS);
// how each wears its hood unless o.hood says ('up' | 'down')
const HOOD = { archer: 'down', sentinel: 'down', oracle: 'down', stormcaller: 'none', veilblade: 'up' };
// the rig's preset of a unit (what H.pose takes)
export function hunterPreset(unit) { const D = DRESS[unit]; return D.preset || D.kind; }
// hunter(K, unit, { figure, ...body options }): the whole figure: bones, body, garments and kit. o.figure(FIG) -> F
// builds the body from body.js's figure options (default BODY.figure); a model passes the sculpted Court heads' builder
// there, (FIG) => BH.figure(K, lod, options, FIG) of base_head.js (kept out of this library, which buildings import
// too, so it does not wait on the head files). Three of the five are women (build 'f': Archer, Oracle, Veilblade).
// Returns body.js's F with F.huntCloth (the cloth bones this made and hunterPose swings).
export function hunter(K, unit, o = {}) {
  const D = DRESS[unit], HM = huntMats(K), M = mats(K), pre = hunterPreset(unit), P = HR.preset(pre), PS = P.h / 0.7;
  const H = P.dim.H, d = P.dim, lod = Math.max(0, K.lod | 0);
  const buck = HM.hide(0x8a6a48), dark = HM.hide(0x4a3424), boots = { shaft: 0.06, heel: false, mat: HM.hide(0x3e2e22) };
  const legs = (c) => ({ trousers: { to: 'calf', mat: HM.wool(c) }, boots });
  const fig = {
    archer: { tunic: { mat: buck, skirt: 0.12, flare: 0.04, sleeves: 'rolled', belt: d.hipY + 0.03 * H }, ...legs(0x4e4a3a) },
    sentinel: { tunic: { mat: HM.wool(0x46503a), skirt: 0.15, flare: 0.05, belt: d.hipY + 0.03 * H }, ...legs(0x3e3a30) },
    oracle: { robe: { mat: HM.wool(0xb6b8a4), hem: 0.05, flare: 0.07, sleeves: 'long' }, boots },
    stormcaller: { robe: { mat: HM.wool(0x34383e), hem: 0.05, flare: 0.08, sleeves: 'long' }, boots },
    veilblade: { tunic: { mat: HM.wool(0x3c4230), skirt: 0.1, flare: 0.03, belt: d.hipY + 0.03 * H }, ...legs(0x34362a) },
  }[unit];
  const { figure, hood: _hood, ...rest } = o, FIG = { kind: D.kind, preset: D.preset, fey: true, ears: 'pointed', lean: 0.5, limbSeg: { arm: 7, leg: 8 }, skin: 0xc9a083, expression: 'calm', ...D.body, ...fig, ...rest };
  const F = figure ? figure(FIG) : BODY.figure(K, FIG);
  F.huntCloth = F.huntCloth || [];
  const team = HM.dyed(1), belt = d.hipY + 0.03 * H, hood = o.hood || HOOD[unit];
  // the cape's hood: 'up' raised over the head (room for the ears) or 'down' thrown back on the shoulders
  const hoodOn = (mat, lining) => (hood === 'up' ? hoodUp(F, { mat, lining }) : hood === 'down' ? (hoodDown(F, { mat }), null) : null);
  if (unit === 'archer') {
    // a hooded capelet in the owner's colour, closed at the throat; the quiver, pouches, the bow and a nocked arrow
    hunterCape(F, { len: 0.22, span: 172, rag: 0.03, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x5a4c3a), seed: 5 });
    hoodOn(team, HM.wool(0x5a4c3a));
    beltKit(F, { y: belt, pouches: 2 });
    feyBow(K, { bone: 'prop_L', string: 'string', length: 0.56 * PS });
    if (F.has('arrow') && lod < 2) thornArrow(K, { bone: 'arrow', length: 0.4 * PS });
    quiver(K, { bone: 'pack', pos: [-0.03, -0.08, -0.05], rot: [0.3, 0, -0.4], length: 0.24 * PS, arrows: 7 });
  } else if (unit === 'sentinel') {
    // a shoulder cape in the owner's colour; the spear with its ribbon and the round shield with a dyed face
    hunterCape(F, { len: 0.3, span: 150, rag: 0.03, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], seed: 9 });
    hoodOn(HM.wool(0x5a4c3a), team);
    beltKit(F, { y: belt, pouches: 1 });
    thornSpear(K, { bone: 'gun', scale: PS, ribbon: team });
    barkShield(K, { bone: 'farm_L', pos: [0.07 * H, d.elbowY - 0.11 * H - F.J.farm_L[1], 0.0], rot: [0, PI - 0.85, 0], r: 0.115 * PS, face: M.dye('hide') });
  } else if (unit === 'oracle') {
    // a pale mantle bordered in the owner's colour; the living staff with its seed-lantern
    const tb = 0.66;
    hunterCape(F, { len: 0.36, span: 160, off: 0.034, rag: 0.025, spread: 0.3, zones: [{ u0: -1, u1: 1, t0: 0, t1: tb, mat: HM.wool(0xe2dcc8) }, { u0: -1, u1: 1, t0: tb, t1: 1, mat: team }], lining: team, seed: 13 });
    hoodOn(HM.wool(0xe2dcc8), team);
    beltKit(F, { y: belt + 0.01 * H, pouches: 1, sash: team });
    casterStaff(K, { kind: 'lantern', scale: PS, ribbon: team });
    seedLantern(K, F);
  } else if (unit === 'stormcaller') {
    // the dark storm-cloak lined in the owner's colour under a dyed capelet with a ragged hem; antlers and hawk
    // feathers; the lightning-scarred bough
    hunterCape(F, { len: 0.58, span: 130, rag: 0.05, spread: 0.3, drop: 0.06, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: HM.wool(0x23262c) }], lining: team, seed: 17 });
    hunterCape(F, { len: 0.2, span: 172, off: 0.05, rag: 0.035, spread: 0.12, cols: 13, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], seed: 19, label: LAB('capelet') });
    antlers(F, { span: 1.35 });
    beltKit(F, { y: belt + 0.01 * H, pouches: 2 });
    casterStaff(K, { kind: 'scarred', scale: PS, ribbon: team });
  } else if (unit === 'veilblade') {
    // a hooded cape stitched over with leaves, lined in the owner's colour, the long dyed scarf's ends; paired knives
    const cape = hunterCape(F, { len: 0.34, span: 130, rag: 0.05, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: HM.wool(0x4a5034) }], lining: team, seed: 29 });
    const hd = hoodOn(HM.wool(0x4a5034), team);
    leafCamo(F, { cape, hood: hd });
    for (const [c, w] of [['A', 0.05], ['B', 0.042]]) chainBand(F, { chain: [1, 2].map((i) => 'scarf_' + c + i), root: 'neck', w, mat: team, side: [1, 0, 0], taper: 0.35, lod2: true });
    beltKit(F, { y: belt, pouches: 2, sash: team });
    curvedKnife(K, { bone: 'prop_L', scale: PS }); curvedKnife(K, { bone: 'prop_R', scale: PS });
  }
  return F;
}
// the clips a hunter's model plays: the rig's, by the game's names
const CLIP = { idle: 'idle:0', walk: 'run', attack: 'attack', death: 'death:0' };
export function hunterClips(unit) {
  const p = hunterPreset(unit), ci = (c) => HR.clipInfo(c, p);
  return { idle: { dur: ci('idle').dur, loop: true, fps: 10 }, walk: { dur: ci('run').dur, loop: true, frames: 24, dist: HR.stride('run', p) }, attack: { dur: ci('attack').dur, loop: true, fps: 30 } };
}
// hunterPose(P, unit, clip, phase, data): the rig's pose, then the cloth bones the rig does not drive (data.cloth,
// hunter()'s F.huntCloth) swung from rest: hanging and stirring at a stand, streaming back in a run, a lag behind the
// strike.
export function hunterPose(P, unit, clip, phase, data = {}) {
  const out = HR.pose(CLIP[clip] || 'idle:0', phase, hunterPreset(unit), { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n]; B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  const w = phase * TAU;
  for (const n of data.cloth || []) {
    const B = P.B[n]; if (!B || out[n]) continue;
    const two = /2$/.test(n), sd = /_L/.test(n) ? 1 : -1;
    let rx = 0.03 * Math.sin(w + (two ? 0.8 : 0)), rz = 0;
    if (clip === 'walk') { rx = (two ? 0.22 : 0.42) + 0.08 * Math.sin(2 * w + (two ? 1 : 0)); rz = sd * 0.06 * Math.sin(w * 2 + 0.5); }
    else if (clip === 'attack') rx = 0.08 + 0.06 * Math.sin(w + 1.2 + (two ? 0.7 : 0));
    B.rotation.set(rx, 0, rz);
  }
}
