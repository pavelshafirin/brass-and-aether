// The Concord infantry's head from a sculpted base (the base-mesh route): the CC0 male head and neck of
// view3d/base/human_head.bin (dev/basemesh.js; licence in view3d/base/SOURCES.md), 640 / 100 triangles, handed to
// body.js through its `supplied` hook, so hair and caps are laid on it as on the procedural skull. At LOD 2 (a few
// pixels high) the procedural head stays. The hero level (lod -1: the menu's zoom-ins) takes the full sculpt's head.
//
//   import * as BH from '../parts/base_head.js';
//   const HD = BH.prepare(K, FIG, lod, { kind: KIND, options });   before BODY.figure(K, FIG): sets FIG.supplied
//   const F = BODY.figure(K, FIG); BH.dress(K, F, HD);              after: eyes, moustache, beard
//
// The face is painted, not modelled (DESIGN.md L4): one layer (basehead.face) on UVs projected round the head's
// vertical axis, front stretched and the back pressed (the seam runs down the back of the head, under the cap and in
// plain skin, and its triangles are given a wrapped copy of their vertices so nothing smears across it). Painted as a
// multiplier on the kind's skin colour: the shadow in the eye sockets, a dark upper lid and lash line, the brows, the
// hollow under the cheekbones, the shadow under the jaw and down the sides of the neck, the lips and the mouth's line,
// a shaven man's blue jaw. The eyes are the kit's: a white, an iris and a pupil, in the sculpt's sockets.
// Faces by kind (FACES), switched by the variant bits 'face_shaven', 'face_moustache', 'face_beard' where a model
// sets them (the moustache is a tube laid on the sculpt's own upper lip; the beard a shell of the jaw and chin).
// The Court's people (FIG.fey; FIG.build 'f' for the women: view3d/base/human_head_f.bin) take the same head with a
// reshape (feyShape: finer features, a narrower jaw, pointed ears finished by a blade of skin), placed at their own
// neck and sized to their preset, a lighter painted face (no beard shadow, finer brows) and no face variants; their
// bodies may be supplied too (courtBody, after await loadCourt()): see view3d/models/proof_court.js. The crew figure
// takes the sculpt's 48-triangle level (crewHead). TONES: the skin tones a squad should show, for the engine.
import * as BASE from '../base.js';
import * as HR from '../anim/humanoid.js';
import * as BODY from './body.js';

const HB = await BASE.load('human_head');
// the female head (the Court's women), and the whole bodies the Court's figures are supplied with (loadCourt)
const HF = await BASE.load('human_head_f');
let BM = null, BF = null;
let HERO = null;
const heroBase = async () => HERO || (HERO = await BASE.load('human_m_hero'));
const LM = HB.landmarks, BASE_H = 0.61;
// the default face by kind; a kind's variant bits switch it (the Court's people: clean faces, no bits)
export const FACES = { rifleman: 'moustache', sniper: 'moustache', surgeon: 'moustache', engineer: 'beard', flamer: 'shaven', rocketeer: 'shaven' };

// ---- the projection: u round the head (0.5 the front, the back pressed), v down from the crown (painters work in v;
// the mesh gets 1 - v, the layer's rows running bottom up)
const YT = 0.615, YB = 0.495, ZC = -0.004;
function uvOf(p) {
  const a = Math.atan2(p[0], p[2] - ZC), u = 0.5 + 0.5 * Math.sign(a) * Math.pow(Math.abs(a) / Math.PI, 0.6);
  return [u, (YT - p[1]) / (YT - YB)];
}
// features in the atlas (base space, before the kind's scale)
const EYE = { L: LM.eyeL, R: LM.eyeR }, NOSE = LM.face.noseTip, MOUTH = LM.face.mouth || [NOSE[0] - 0.009, NOSE[1] - 0.004], CHIN = LM.face.chin;
const front = (y) => { const P = LM.face.profile; let best = P[0]; for (const q of P) if (Math.abs(q[0] - y) < Math.abs(best[0] - y)) best = q; return best[1]; };

function paint(x, S, mode, st = {}) {
  const A = mode === 'albedo', fey = !!st.fey, fem = !!st.fem, soft = fey ? 0.6 : 1;
  x.fillStyle = A ? 'rgb(248,244,240)' : '#808080'; x.fillRect(0, 0, S, S);
  if (!A) {
    // a faint grain of pores and lines (the bump), stronger on the brow and round the eyes
    let s = 9; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 2500; i++) { x.fillStyle = 'rgba(' + (R() < 0.5 ? '96,96,96' : '160,160,160') + ',0.35)'; x.fillRect(R() * S, R() * S, 1.5, 1.5); }
    return;
  }
  const P = (p) => { const q = uvOf(p); return [q[0] * S, q[1] * S]; };
  // the cropped hair, under the cap: over the sides above the ears, sideburns in front of them, the back down to the
  // nape (pixel by pixel: the angle round the head from u, the height from v), dark, with a grain of short strokes
  const ey = EYE.L.c[1];
  let sd = 3; const Rn = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  // (not on the Court's heads: their hair is laid on them, long or bound)
  if (!fey) for (let py = 0; py < S; py += 2) for (let px = 0; px < S; px += 2) {
    const u = (px + 1) / S, y = YT - ((py + 1) / S) * (YT - YB), a = Math.PI * Math.pow(Math.abs(u - 0.5) * 2, 1 / 0.6);
    const low = a < 1.12 ? Infinity : a < 1.3 ? ey - 0.006 : a < 1.95 ? ey + 0.009 : ey - 0.026 + 0.012 * Math.max(0, (2.4 - a) / 0.45);
    if (y < low || y > ey + 0.04) continue;
    const edge = Math.min(1, (y - low) / 0.004);
    x.fillStyle = 'rgba(52,36,30,' + (0.35 + 0.5 * edge) + ')'; x.fillRect(px, py, 2, 2);
  }
  if (!fey) for (let i = 0; i < 700; i++) { const px = Rn() * S, py = Rn() * S * 0.45; if (Math.abs(px / S - 0.5) < 0.22) continue; x.fillStyle = 'rgba(30,20,16,0.25)'; x.fillRect(px, py, 1, 3); }
  // a soft blot: a radial gradient of colour c (alpha a at the centre) at a 3D point, radius r (tiles), squashed by k
  const blot = (p, r, c, a, kx = 1, ky = 1) => {
    const [cx, cy] = P(p), [ex] = P([p[0] + r, p[1], p[2]]), [, ey] = P([p[0], p[1] - r, p[2]]), rx = Math.max(2, Math.abs(ex - cx)) * kx, ry = Math.max(2, Math.abs(ey - cy)) * ky;
    x.save(); x.translate(cx, cy); x.scale(rx, ry);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(' + c + ',' + a + ')'); g.addColorStop(1, 'rgba(' + c + ',0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
  };
  // (the Court's faces: lighter shading, finer and smoother)
  const blotS = (p, r, c, a, kx, ky) => blot(p, r, c, a * soft, kx, ky);
  // a stroke through 3D points (each pushed onto the face's front at its height)
  const line = (pts, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); pts.forEach((p, i) => { const [a, b] = P(p); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.stroke(); };
  const sh = '92,62,52';
  // large shading: under the jaw and down the sides of the neck, the hollow under each cheekbone, the temples
  for (const sx of [1, -1]) {
    for (let k = 0; k <= 6; k++) { const ang = (k / 6) * 1.3, r = 0.044; blotS([sx * Math.sin(ang) * r, CHIN[0] - 0.012, Math.cos(ang) * r - 0.004], 0.016, sh, 0.28, 1.4, 0.8); }
    blotS([sx * 0.03, EYE.L.c[1] - 0.02, 0.022], 0.013, sh, 0.18, 0.9, 1.2);
    blotS([sx * 0.038, EYE.L.c[1] + 0.008, 0.012], 0.012, sh, 0.12);
    blotS([sx * 0.025, MOUTH[0] - 0.004, 0.03], 0.01, sh, 0.12);
  }
  blotS([0, CHIN[0] - 0.008, 0.03], 0.02, sh, 0.28, 1.6, 0.7);
  // the shaven jaw and upper lip: a cool blue-grey shadow of beard
  if (!fey) for (const sx of [1, -1]) blotS([sx * 0.02, MOUTH[0] - 0.012, 0.03], 0.02, '120,120,135', 0.1, 1.3, 1.1);
  if (!fey) blotS([0, MOUTH[0] + 0.005, front(MOUTH[0] + 0.005)], 0.012, '120,120,135', 0.1, 1.4, 0.7);
  // the eyes: the socket's shadow, the upper lid (dark), the crease above it, the lash line, a lighter lower lid
  for (const [S, sx] of [['L', 1], ['R', -1]]) {
    const e = EYE[S], c = e.c, r = e.r * 1.05;
    blot([c[0] + sx * 0.002, c[1] + 0.002, c[2]], 0.011, sh, 0.38, 1.1, 0.9);
    const arc = (dy, n = 9) => Array.from({ length: n }, (_, i) => { const t = -1 + 2 * i / (n - 1); return [c[0] + sx * t * r * 1.35, c[1] + dy * Math.sqrt(1 - 0.55 * t * t), c[2] + r]; });
    line(arc(r * 0.7), 3.2, 'rgba(38,22,18,0.95)');
    line(arc(r * 1.25), 1.6, 'rgba(70,42,34,0.7)');
    line(arc(-r * 0.75), 1.4, 'rgba(110,70,60,0.45)');
    // the brow: short strokes along an arc over the socket, thick at the inner end, the hair colour
    for (let i = 0; i < 14; i++) {
      // (the Court's: finer, rising toward the temple)
      const t = i / 13, bx = c[0] + sx * (-0.008 + t * 0.021), by = c[1] + 0.0105 + 0.0025 * Math.sin(t * Math.PI) + (fey ? 0.003 * t : -0.002 * t);
      line([[bx, by - 0.001, c[2]], [bx + sx * 0.0018, by + 0.0012, c[2]]], (fey ? 2.2 - 1.2 * t : 3.2 - 1.6 * t), 'rgba(60,40,30,0.85)');
    }
  }
  // the nose: its underside and the nostrils; the lips and the mouth's line
  for (const sx of [1, -1]) blot([sx * 0.006, NOSE[0] - 0.004, NOSE[1] - 0.006], 0.004, '70,40,35', fey ? 0.35 : 0.6);
  blot([0, MOUTH[0] - 0.002, front(MOUTH[0])], 0.011, fem ? '190,90,95' : '200,120,110', fem ? 0.5 : 0.35, 1.3, 0.55);
  line(Array.from({ length: 9 }, (_, i) => { const t = -1 + 2 * i / 8; return [t * 0.0105, MOUTH[0] + 0.0004 - 0.0012 * t * t, front(MOUTH[0])]; }), 2, 'rgba(60,30,26,0.85)');
}

// ---- meshes for a kind: the head set (base or hero), scaled from the rifleman's 0.61 to the kind's height
const SETS = new Map();
// shape (the Court's heads): { id, fey, fem, xf (base space to the kind's) }; otherwise the base scaled by s
function headSet(B, s, heroLevel, shape) {
  const key = (heroLevel ? 'h' : 'b') + s + (shape ? shape.id : '');
  if (SETS.has(key)) return SETS.get(key);
  const parts = heroLevel ? ['face', 'lip', 'head', 'hair', 'crown', 'neck', 'collar'] : null;
  // (the neck's foot over the shoulders is left out: the tunic's collar takes over there, and its slope showed through
  //  the cloth at the shoulders' top; at the back the trapezius's slope stood out of the collar; and the mouth's inside)
  const set = BASE.meshSet(B, parts, { select: (c, n) => !(c[1] < 0.53 && (Math.abs(c[0]) > 0.024 || c[2] < -0.012)) && !inMouth(c, n) }), out = {};
  for (const [k, m] of Object.entries(set)) {
    if (heroLevel && k !== 'lod0') continue;
    if (k === 'lod2') continue;          // (the crew's head: crewHead below)
    closeMouth(m);
    fitNormals(m);
    const n = m.position.length / 3, uv = [];
    for (let i = 0; i < n; i++) { const q = uvOf([m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]]); uv.push(q[0], 1 - q[1]); }
    m.uv = uv;
    unwrapSeam(m);
    if (shape) {
      for (let i = 0; i < m.position.length; i += 3) {
        const q = shape.xf(feyShape([m.position[i], m.position[i + 1], m.position[i + 2]], shape.fem));
        m.position[i] = q[0]; m.position[i + 1] = q[1]; m.position[i + 2] = q[2];
      }
    } else for (let i = 0; i < m.position.length; i++) m.position[i] *= s;
    out[k] = m;
  }
  SETS.set(key, out);
  return out;
}
// The Court's faces from the same sculpt (base space in, base space out): the jaw narrowed toward a pointed chin and a
// little longer, the cheeks under the cheekbones drawn in, the nose finer, the neck leaner, and the top of each ear
// drawn up and back toward the point the ear-tip (dress) finishes. The UVs are taken before this, so the painted face
// still fits.
function feyShape(p, fem) {
  let [x, y, z] = p;
  const ey = EYE.L.c[1], cl = (v) => Math.max(0, Math.min(1, v));
  const t = cl((ey - 0.008 - y) / 0.036);                                      // 0 at the cheekbones, 1 at the chin
  x *= 1 - (fem ? 0.1 : 0.13) * t;
  y -= (fem ? 0.002 : 0.004) * t * cl((z + 0.005) / 0.02);
  const nose = Math.exp(-(((y - NOSE[0] - 0.004) / 0.01) ** 2)) * cl((z - 0.03) / 0.01);
  x *= 1 - 0.2 * nose;
  if (y < 0.534) { const k = cl((0.534 - y) / 0.01) * (fem ? 0.1 : 0.08); x *= 1 - k; z = (z + 0.006) * (1 - k) - 0.006; }
  const ear = cl((Math.abs(x) - 0.026) / 0.005) * cl(1 - Math.abs(y - ey - 0.002) / 0.016) * cl(1 - Math.abs(z + 0.004) / 0.014);
  y += 0.005 * ear * cl((y - ey + 0.012) / 0.026); z -= 0.003 * ear;
  return [x, y, z];
}
// The normals are the full sculpt's (carried to each coarse vertex by dev/basemesh.js, blurred over the vertex's
// reach), which shade the 640 triangles round like the sculpt. Where the coarse surface turned far from the sculpt's
// (the nostrils, the corners of the lips and eyes: a fine normal that looks into a hollow the coarse mesh no longer
// has), that normal lit a whole coarse face wrongly, a dark or bright plane; there it is turned back toward the coarse
// surface's own smooth normal: kept to 20 degrees off it, all the coarse one past 60.
function fitNormals(m) {
  const P = m.position, N = m.normal, I = m.index, n = P.length / 3;
  if (!N) return;
  const key = (i) => P[i * 3].toFixed(5) + ',' + P[i * 3 + 1].toFixed(5) + ',' + P[i * 3 + 2].toFixed(5), acc = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
    const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) { const kk = key(i); const s = acc.get(kk) || [0, 0, 0]; for (let k = 0; k < 3; k++) s[k] += f[k]; acc.set(kk, s); }
  }
  for (let i = 0; i < n; i++) {
    const g = acc.get(key(i)); if (!g) continue;
    const gl = Math.hypot(...g) || 1, f = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], fl = Math.hypot(...f) || 1;
    const ang = Math.acos(Math.max(-1, Math.min(1, (g[0] * f[0] + g[1] * f[1] + g[2] * f[2]) / gl / fl))) * 180 / Math.PI;
    const w = ang <= 20 ? 1 : ang >= 60 ? 0 : 1 - (ang - 20) / 40;
    const r = [0, 1, 2].map((k) => w * f[k] / fl + (1 - w) * g[k] / gl), rl = Math.hypot(...r) || 1;
    for (let k = 0; k < 3; k++) N[i * 3 + k] = r[k] / rl;
  }
}
// The crew figure's head (view3d/parts/concord_figures.js figCrew), seen only from far: the sculpt's 48-triangle level,
// with the painted face (no eyes as geometry), as one geometry about the neck joint `at` (model space, tiles) for a
// figure of height h, and its skin material
export function crewHead(K, at, h = BASE_H, skin = 0xc98f6c) {
  const THREE = K.THREE, L = HB.lods[2], s = h / BASE_H;
  const m = { position: Array.from(L.pos), normal: Array.from(L.nrm), index: Array.from(L.idx) };
  const uv = []; for (let i = 0; i < L.verts; i++) { const q = uvOf([L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]]); uv.push(q[0], 1 - q[1]); }
  m.uv = uv; unwrapSeam(m);
  const pos = m.position.map((v, i) => v * s - at[i % 3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.setIndex(m.index); g.userData.keepNormals = true;
  const LAY = K.layer('basehead.face', { albedo: (c, S) => paint(c, S, 'albedo'), height: (c, S) => paint(c, S, 'height') });
  return { geo: g, mat: K.M.custom({ name: 'basehead.skin', color: skin, rough: 0.6, layer: LAY, bump: 0.3 }) };
}
// triangles across the back's seam (u jumping from near 1 to near 0) get copies of their low-u vertices at u + 1
function unwrapSeam(m) {
  const I = m.index, dup = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const us = [0, 1, 2].map((k) => m.uv[I[t + k] * 2]);
    if (Math.max(...us) - Math.min(...us) < 0.5) continue;
    for (let k = 0; k < 3; k++) {
      const v = I[t + k]; if (m.uv[v * 2] >= 0.5) continue;
      let c = dup.get(v);
      if (c === undefined) {
        c = m.position.length / 3; dup.set(v, c);
        m.position.push(m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]);
        if (m.normal) m.normal.push(m.normal[v * 3], m.normal[v * 3 + 1], m.normal[v * 3 + 2]);
        m.uv.push(m.uv[v * 2] + 1, m.uv[v * 2 + 1]);
        if (m.joints) for (let q = 0; q < 4; q++) { m.joints.push(m.joints[v * 4 + q]); m.weights.push(m.weights[v * 4 + q]); }
      }
      I[t + k] = c;
    }
  }
}
// the opening left between the lips (the sculpt's mouth runs back into a cavity) closed by a fan, the mouth's line
function closeMouth(m) {
  const P = (i) => [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], cnt = new Map(), dir = new Map();
  const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
  for (let t = 0; t < m.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.index[t + k], b = m.index[t + (k + 1) % 3], e = key(a, b); cnt.set(e, (cnt.get(e) || 0) + 1); dir.set(e, [a, b]); }
  const rim = [...cnt].filter(([, c]) => c === 1).map(([e]) => dir.get(e)).filter(([a, b]) => { const p = P(a), q = P(b); return Math.abs(p[0]) < 0.03 && Math.abs(q[0]) < 0.03 && p[1] > 0.54 && p[1] < 0.562 && p[2] > 0.015; });
  if (!rim.length) return;
  const c = [0, 1, 2].map((k) => rim.reduce((s, [a]) => s + P(a)[k], 0) / rim.length), ci = m.position.length / 3, a0 = rim[0][0];
  // (the centre a little behind the lips' rim, not before it: pushed forward, the fan's long corner triangles stood out
  //  past the corners of the mouth as pale points; its normal the rim's own)
  m.position.push(c[0], c[1], c[2] - 0.0015);
  if (m.normal) { const n = [0, 1, 2].map((k) => rim.reduce((s, [a]) => s + m.normal[a * 3 + k], 0)), l = Math.hypot(...n) || 1; m.normal.push(n[0] / l, n[1] / l, n[2] / l); }
  for (let k = 0; k < 4; k++) { m.joints.push(m.joints[a0 * 4 + k]); m.weights.push(m.weights[a0 * 4 + k]); }
  for (const [a, b] of rim) m.index.push(b, a, ci);
}
// the mouth's inside: triangles behind the lips that do not face forward (lit from above, they showed as pale points
// under the lips' corners)
function inMouth(c, n) { return Math.abs(c[0]) < 0.022 && Math.abs(c[1] - MOUTH[0]) < 0.006 && c[2] > 0.02 && n[2] < 0.25 && c[2] < front(c[1]) - 0.001; }
// a scaled copy of a base (for the shells and the moustache's surface)
const SCALED = new Map();
function scaled(B, s) {
  const k = B.name + s; if (SCALED.has(k)) return SCALED.get(k);
  const out = Object.assign({}, B, { lods: B.lods.map((L) => Object.assign({}, L, { pos: L.pos.map((v) => v * s) })) });
  SCALED.set(k, out); return out;
}

// Before BODY.figure: the supplied head for this LOD (none at LOD 2, or with options.oldhead: the procedural head).
// Returns what dress() needs (null: nothing to do).
export function prepare(K, FIG, lod, o = {}) {
  const opt = o.options || {};
  if (opt.oldhead) return null;
  const kind = o.kind || FIG.kind, P = HR.preset(kind), fey = !!(FIG.fey || P.fey), fem = FIG.build === 'f';
  const s = P.h / BASE_H, hero = lod < 0 && !fey && HERO;
  if (lod >= 2) return null;
  // the Court's: the head about the neck joint, moved to the kind's neck and sized by its height and head (the
  // soldier's 0.61 x 1.06 is the base's own)
  let xf = (p) => p.map((v) => v * s), shape = null;
  if (fey) {
    const R0 = BODY.rest('soldier').J, R1 = BODY.rest(kind).J, sc = (P.h * P.head) / (BASE_H * 1.06);
    xf = (p) => [R1.neck[0] + (p[0] - R0.neck[0]) * sc, R1.neck[1] + (p[1] - R0.neck[1]) * sc, R1.neck[2] + (p[2] - R0.neck[2]) * sc];
    shape = { id: kind + (fem ? 'f' : 'm'), fey, fem, xf };
  }
  const set = hero ? headSet(HERO, s, true) : headSet(fem ? HF : HB, s, false, shape);
  // (the Court's ear tips start from the ear's own top: its outermost vertex at the eyes' height, behind the cheek)
  let ears = null;
  if (fey) {
    const m = set['lod' + lod] || set.lod0, ey = xf(feyShape([0, EYE.L.c[1], 0], fem))[1], zc = xf([0, 0, -0.004])[2];
    ears = [1, -1].map((sx) => { let best = null; for (let i = 0; i < m.position.length; i += 3) { const x = m.position[i] * sx, y = m.position[i + 1], z = m.position[i + 2]; if (y < ey - 0.004 || y > ey + 0.014 || z > zc + 0.008 || z < zc - 0.02) continue; if (!best || x + 0.3 * (y - ey) > best[3]) best = [m.position[i], y, z, x + 0.3 * (y - ey)]; } return best; });
  }
  const st = { fey, fem }, lname = 'basehead.face' + (fey ? (fem ? '.feyf' : '.feym') : '');
  const LAY = K.layer(lname, { albedo: (c, S) => paint(c, S, 'albedo', st), height: (c, S) => paint(c, S, 'height', st) });
  const skin = FIG.skin !== undefined ? FIG.skin : 0xc98f6c;
  // (the baked occlusion is a value a vertex, and over 640 triangles it laid dark and light planes on the face, the
  //  facets the eye read; it is kept faint, and the painted shading carries the form instead; no grime)
  const mat = K.M.custom({ name: 'basehead.skin', color: skin, rough: 0.6, layer: LAY, bump: 0.3, ao: 0.3, grime: 0 });
  FIG.supplied = Object.assign({}, FIG.supplied, { head: Object.assign({ features: [], neck: true, mat }, hero ? { lod0: set.lod0 } : set) });
  const face = o.face || FACES[kind] || 'moustache';
  // (the cropped hair under the cap is painted on the head: the laid hair cost 216 triangles; the Court's hair is the
  //  model's own, laid on the head by body.js)
  FIG.moustache = false; FIG.beard = false; if (!fey) FIG.hair = 'none';
  return { kind, s, lod, face, fey, fem, xf, mat, ears, hair: FIG.age > 0.6 ? 0x8a847c : FIG.beardColor !== undefined ? FIG.beardColor : 0x4a2f1c, B: scaled(hero ? HERO : HB, s), hero };
}
// After BODY.figure: the eyes, and the moustache and beard as the kind's face and its variant bits say
export function dress(K, F, D) {
  if (!D) return;
  const { s, lod, face } = D, M = K.M;
  const white = M.custom({ name: 'eyeWhite', color: 0xd8d0c4, rough: 0.3 }), iris = M.custom({ name: 'iris', color: 0x4a3626, rough: 0.35 });
  const sc = Math.hypot(...D.xf([1, 0, 0]).map((v, k) => v - D.xf([0, 0, 0])[k]));
  for (const e of [LM.eyeL, LM.eyeR]) {
    const r = e.r * 0.92 * sc, c = D.xf(D.fey ? feyShape([e.c[0], e.c[1], e.c[2] - e.r * 0.12], D.fem) : [e.c[0], e.c[1], e.c[2] - e.r * 0.12]);
    if (lod <= 0) K.mesh(K.ball(r, 5, 4), white, { bone: 'head', space: 'model', pos: c, label: 'basehead.eyes' });
    // (at LOD 1, some twenty pixels for the face, the painted socket and lid are the eye)
    if (lod <= 0) K.mesh(K.cyl(r * 0.45, r * 0.45, r * 0.08, 6), iris, { bone: 'head', space: 'model', pos: [c[0], c[1], c[2] + r * 0.93], rot: [Math.PI / 2, 0, 0], label: 'basehead.eyes' });
  }
  if (D.fey) { earTips(K, D, sc); return; }
  const hairM = M.cloth(D.hair, { rough: 1, bump: 3 });
  // the beard: a shell of the jaw cut to its shape by a painted layer of its own (alpha: the ragged edge and the
  // grain are in the paint; the shell's triangles only have to cover the painted shape)
  const BL = K.layer('basehead.beard', { albedo: (c, S) => paintBeard(c, S, 'albedo'), height: (c, S) => paintBeard(c, S, 'height'), alpha: true });
  const beardM = M.custom({ name: 'basehead.beard', color: D.hair, layer: BL, alpha: 'cutout', rough: 1, bump: 1.5, grime: 0 });
  // which bit shows or hides each piece: the kind's own face shows unless a bit takes it away
  const show = (piece) => {
    if (piece === 'moustache') return face === 'shaven' ? { variant: 'face_moustache' } : { unless: 'face_shaven' };
    return face === 'beard' ? { unless: 'face_shaven' } : { variant: 'face_beard' };
  };
  moustache(K, D, hairM, show('moustache'));
  beard(K, D, beardM, show('beard'));
}
// the Court's pointed ears: a thin blade of skin from the top of each ear, up, back and a little out (the ear's own top
// is drawn toward it by feyShape)
function earTips(K, D, sc) {
  const THREE = K.THREE, ey = EYE.L.c[1];
  for (const [i, sx] of [[0, 1], [1, -1]]) {
    const root = D.ears && D.ears[i] ? D.ears[i] : D.xf(feyShape([sx * 0.0315, ey + 0.006, -0.006], D.fem)), dir = new THREE.Vector3(sx * 0.35, 0.8, -0.5).normalize();
    const len = (D.fem ? 0.014 : 0.016) * sc, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), e = new THREE.Euler().setFromQuaternion(q);
    K.mesh(K.cone(0.0055 * sc, len, D.lod <= 0 ? 6 : 4), D.mat, { bone: 'head', space: 'model', pos: [root[0] + dir.x * len * 0.3 - sx * 0.002 * sc, root[1] + dir.y * len * 0.3, root[2] + dir.z * len * 0.3], rot: [e.x, e.y, e.z], scale: [0.4, 1, 1], label: 'basehead.ears' });
  }
}
// the walrus moustache: a thick tube through points on the sculpt's own upper lip, from the middle out and down past
// the corners of the mouth
function moustache(K, D, mat, vo) {
  // (the lip's surface is read off LOD 0 at every LOD: LOD 1 has too few vertices near the mouth to find it)
  const L = D.B.lods[0], s = D.s, nose = NOSE[0], mouth = MOUTH[0];
  const yc = (mouth + (nose - mouth) * 0.42) * s, w = 0.021 * s, droop = 0.011 * s;
  const surf = (x, y) => { let z = -1; for (let i = 0; i < L.verts; i++) { const px = L.pos[i * 3], py = L.pos[i * 3 + 1], pz = L.pos[i * 3 + 2]; if (Math.abs(px - x) < 0.0035 * s && Math.abs(py - y) < 0.0035 * s && pz > z) z = pz; } return z; };
  const n = D.lod <= 0 ? 7 : 4, pts = [];
  for (let i = 0; i < n; i++) {
    const u = -1 + 2 * i / (n - 1), x = u * w, y = yc - droop * Math.pow(Math.abs(u), 1.6) - 0.0012 * s * (1 - Math.abs(u)), z = surf(x, y);
    pts.push([x, y, (z > 0 ? z : front(y / s) * s) + (0.0016 - 0.002 * Math.abs(u)) * s]);
  }
  // (shaped, not a pipe of one width: full under the nose, tapering to points at the drooping ends, and flatter than
  //  it is deep; each ring of the tube is scaled about its own centre, so its normals stay the tube's smooth ones)
  const seg = D.lod <= 0 ? 8 : 3, radial = D.lod <= 0 ? 5 : 3, g = K.tube(pts, (D.lod <= 0 ? 0.0031 : 0.0033) * s, { seg, radial });
  const P = g.attributes.position, R = radial + 1;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, w = 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t), 0.7);
    let c = [0, 0, 0]; for (let j = 0; j < radial; j++) for (let k = 0; k < 3; k++) c[k] += P.getComponent(i * R + j, k) / radial;
    for (let j = 0; j < R; j++) { const v = i * R + j; P.setXYZ(v, c[0] + (P.getX(v) - c[0]) * w, c[1] + (P.getY(v) - c[1]) * w * 0.8, c[2] + (P.getZ(v) - c[2]) * w * 0.9); }
  }
  K.mesh(g, mat, Object.assign({ bone: 'head', space: 'model', label: 'basehead.moustache' }, vo));
}
// where the beard lies (base space): the jaw, the chin and the cheeks below the cheekbones, forward of the ears, round
// under the chin; not the lips
function inBeard(c) {
  const ax = Math.abs(c[0]), ey = EYE.L.c[1];
  if (c[1] > ey - 0.018 + 0.012 * Math.min(1, ax / 0.04)) return false;
  if (c[1] < CHIN[0] - 0.02 || c[2] < 0.004 + 0.01 * Math.max(0, (CHIN[0] + 0.006 - c[1]) / 0.02)) return false;
  // (under the jaw only in front: round the sides of the neck it showed from behind as scraps)
  if (ax > 0.016 && c[1] < CHIN[0] - 0.002 - 0.006 * Math.max(0, 1 - (ax - 0.016) / 0.01)) return false;
  if (ax < 0.013 && c[1] > MOUTH[0] - 0.004 && c[1] < MOUTH[0] + 0.003) return false;
  return true;
}
function beard(K, D, mat, vo) {
  const s = D.s;
  BASE.shell(K, D.B, Object.assign({
    lod: Math.max(0, D.lod), mat, offset: 0.0026 * s, label: 'basehead.beard',
    // (a margin round the painted shape, so that a large triangle half in it is kept)
    // (none at LOD 1, which has to keep within its budget, and whose beard is a few pixels)
    select: (c) => D.lod >= 1 ? inBeard(c.map((v) => v / s)) : inBeard([c[0] / s, c[1] / s + 0.003, c[2] / s + 0.003]) || inBeard([c[0] / s, c[1] / s - 0.003, c[2] / s]),
    uv: (p) => { const q = uvOf(p.map((x) => x / s)); return [q[0], 1 - q[1]]; },
  }, vo));
}
// the beard's layer, pixel by pixel: the point on the head each texel stands for (round the head at the jaw's radius,
// from the projection's angle and height), inside the beard with a ragged noisy edge; then short strokes down and out
function paintBeard(x, S, mode) {
  x.clearRect(0, 0, S, S);
  let sd = 29; const R = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  const img = x.createImageData(S, S), d = img.data;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = (px + 0.5) / S, a = Math.sign(u - 0.5) * Math.PI * Math.pow(Math.abs(u - 0.5) * 2, 1 / 0.6), y = YT - ((py + 0.5) / S) * (YT - YB);
    const j = (Math.sin(px * 0.9) * Math.sin(py * 1.3) + Math.sin(px * 0.37 + py * 0.21)) * 0.0012;
    const c = [Math.sin(a) * 0.045, y + j, Math.cos(a) * 0.045 + ZC];
    if (!inBeard(c)) continue;
    const k = 150 + 80 * R(), o = (py * S + px) * 4;
    if (mode === 'albedo') { d[o] = k; d[o + 1] = k * 0.95; d[o + 2] = k * 0.9; } else { d[o] = d[o + 1] = d[o + 2] = 90 + 80 * R(); }
    d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  const P = (p) => { const q = uvOf(p); return [q[0] * S, q[1] * S]; };
  for (let i = 0; i < 2200; i++) {
    const ang = (R() - 0.5) * 3.2, r = 0.045, y = CHIN[0] - 0.024 + R() * 0.05, c = [Math.sin(ang) * r, y, Math.cos(ang) * r + ZC];
    const [a0, b0] = P(c), [a1, b1] = P([c[0] + Math.sign(c[0]) * 0.0015, y - 0.005, c[2]]), k = mode === 'albedo' ? (R() < 0.5 ? 255 : 110) : (R() < 0.5 ? 220 : 60);
    x.strokeStyle = 'rgb(' + k + ',' + Math.round(k * (mode === 'albedo' ? 0.95 : 1)) + ',' + Math.round(k * (mode === 'albedo' ? 0.9 : 1)) + ')';
    x.lineWidth = 1 + R(); x.beginPath(); x.moveTo(a0, b0); x.lineTo(a1, b1); x.stroke();
  }
  x.globalCompositeOperation = 'source-over';
}
// The skin tones a squad should show, three or four close ones round the kind's own: kept here for the engine's
// per-soldier rule (the variant bits from the entity's id) to apply to the skin materials ('basehead.skin', 'skin');
// a variant bit cannot change a material's colour today, and a second head per tone would cost 640 triangles each.
export const TONES = [0xc98f6c, 0xb07856, 0xd8a586, 0x96644a];
// a model with a hero level (meta.hero) awaits this at its top level, so build() finds the full sculpt loaded
export const loadHero = heroBase;

// The one-line hooks the infantry models use: BODY.figure with the base head (options.oldhead: the procedural one),
// and BODY.ctx for a model that lays its body step by step (then BH.dress(K, F) once its bones are made)
// The Court's bodies (the same `supplied` hook): the CC0 male or female body (human_m.bin, human_f.bin) fitted to
// the kind's skeleton (BASE.fitTo: every bone's length and the girth across it), without its head and neck (the head
// above brings its own) and without its weights (body.js weights it as its own). Await loadCourt() at the model's top
// level first. girth: 0.9 the lean hunter (default), a number or { bone: factor }.
export async function loadCourt() { BM = BM || await BASE.load('human_m'); BF = BF || await BASE.load('human_f'); }
// (and the collar zone: the slope from the neck to the shoulders stood out of a tunic's neckline in points of skin)
const HEADP = ['face', 'lip', 'head', 'hair', 'crown', 'neck', 'eye', 'collar'];
export function courtBody(kind, fem, girth = 0.9, sink = 0.007) {
  if (!BM) throw new Error('base_head.courtBody: await BH.loadCourt() first');
  const B = shrink(BASE.fitTo(fem ? BF : BM, HR.skeleton(HR.preset(kind)).bones, { girth }), sink), set = BASE.meshSet(B, (n) => !HEADP.includes(n));
  for (const m of Object.values(set)) { delete m.bones; delete m.joints; delete m.weights; }
  return set;
}
// the body under the clothes drawn in along its normals by `sink` (tiles): the garments' shells are lofts through a
// few measured sections, and between them the sculpt's own surface (the shoulders, the chest) came through the cloth
// in points of skin; hands and feet, bare, stay as they are
const BARE = ['hand', 'foot', 'ankle'];
function shrink(B, sink) {
  const out = Object.assign({}, B, { lods: B.lods.map((L) => {
    const pos = Float32Array.from(L.pos), cov = new Uint8Array(L.verts);
    for (let t = 0; t < L.tris; t++) if (!BARE.includes(B.parts[L.part[t]])) for (let k = 0; k < 3; k++) cov[L.idx[t * 3 + k]] = 1;
    for (let i = 0; i < L.verts; i++) if (cov[i]) for (let k = 0; k < 3; k++) pos[i * 3 + k] -= L.nrm[i * 3 + k] * sink;
    return Object.assign({}, L, { pos });
  }) });
  return out;
}
export function figure(K, lod, options, FIG) {
  const D = prepare(K, FIG, lod, { options }), F = BODY.figure(K, FIG);
  dress(K, F, D);
  return F;
}
export function ctx(K, lod, options, kind, O) {
  const D = prepare(K, O, lod, { options, kind }), F = BODY.ctx(K, kind, O);
  F.baseHead = D;
  return F;
}
