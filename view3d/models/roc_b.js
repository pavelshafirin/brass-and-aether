// The Roc from a sculpted base (the base-mesh route, beside the code-built roc.js): Quaternius's CC0 soaring eagle
// (view3d/base/eagle.bin, dev/basemesh.js; licence in view3d/base/SOURCES.md), its joints read off its own armature
// (the rig's fingers, secondaries and tertials, which it has not got, as the rig's own offsets), skinned by bone heat
// to the winged rig (view3d/anim/winged.js, preset 'roc' with the base's own hip and legs: header rig.over) and
// reposed to the rig's rest.
// L2: a golden eagle pushed heroic by its own bones: the head 1.55 times and carried forward on a longer, thicker
// neck, beak 1.6, heavy talons, the wing's chord broadened; the fingers and the tail are cards (L4), not the sculpt.
// L4: one painted atlas (roc_b.skin) on UVs projected from above and mirrored (u = |x|, v = z): the bird is flat and
// seen from above, the projection has no seam (the mirror line is the spine) and its outline in the atlas is the
// wing's own, so feather tracts are painted against the real leading and trailing edges. A second small layer
// (roc_b.feather) holds two alpha-cut blades: a primary (seven splayed fingers, one card on each finger bone) and a
// tail feather (a wedge fan of seven on the tail bones). L6: the owner's colour as a dyed band over the upper wing
// coverts, both wings, about a quarter of the bird seen from above.
import * as W from '../anim/winged.js';
import * as BASE from '../base.js';
import * as ROC from './roc.js';

const RAW = await BASE.load('eagle');
const P0 = Object.assign({}, W.PRESETS.roc, (RAW.header.rig && RAW.header.rig.over) || {}), SK = W.skeleton(P0), FLY = P0.alt, BONE = {};
for (const b of SK.bones) BONE[b.name] = b;
export const HEROIC = {
  head: { a: 1.5, c: 1.85, t: [0, 0.012, 0.07] }, jaw: { a: 1.6, c: 1.7, t: [0, 0.012, 0.07] },
  neck2: { c: 1.6, t: [0, 0.008, 0.045] }, neck1: { c: 1.45, t: [0, 0.003, 0.018] }, chest: { c: 1.1 },
  tail: { c: 1.15 },
};
for (const S of ['L', 'R']) {
  // (the sculpt's own wingtip is cut back under the finger cards; the shorter legs (rig.over) are thickened)
  for (let k = 0; k < 7; k++) HEROIC['prim' + k + S] = { a: 0.92 };
  Object.assign(HEROIC, { ['toe' + S]: { s: 1.5 }, ['hallux' + S]: { s: 1.5 }, ['tars' + S]: { c: 1.45 }, ['shin' + S]: { c: 1.4 }, ['thigh' + S]: { c: 1.2 }, ['sec0' + S]: { a: 1.2 }, ['sec1' + S]: { a: 1.2 }, ['tert' + S]: { a: 1.2 } });
}
const HERO = BASE.reshape(RAW, HEROIC);

// ---- the projection: u = |x| / UX, v = (Z1 - z) / (Z1 - Z0) (v = 0 at the beak: the canvas's top)
const L0 = HERO.lods[0];
let UX = 0, Z0 = 1, Z1 = -1;
for (let i = 0; i < L0.verts; i++) { UX = Math.max(UX, Math.abs(L0.pos[i * 3])); Z0 = Math.min(Z0, L0.pos[i * 3 + 2]); Z1 = Math.max(Z1, L0.pos[i * 3 + 2]); }
UX *= 1.01; Z0 -= 0.01; Z1 += 0.01;
// (the layer's rows run bottom up: canvas y = (1 - uv v) * S, so the painters work in v and the mesh gets 1 - v)
const PV = (p) => [Math.abs(p[0]) / UX, (Z1 - p[2]) / (Z1 - Z0)], UVOF = (p) => { const q = PV(p); return [Math.max(0.004, q[0]), 1 - q[1]]; };   // (u off the edge, where the sampler wraps)
// the wing's outline in the atlas: for each column of u, the leading (smallest v) and trailing (largest v) edges
const NB = 128, LEAD = new Float32Array(NB).fill(1), TRAIL = new Float32Array(NB).fill(0);
// (by triangles, each spread over the columns it spans: the vertices alone leave most columns of the wing empty)
for (let t = 0; t < L0.tris; t++) {
  const q = [0, 1, 2].map((k) => { const i = L0.idx[t * 3 + k]; return PV([L0.pos[i * 3], 0, L0.pos[i * 3 + 2]]); });
  const u0 = Math.min(...q.map((a) => a[0])), u1 = Math.max(...q.map((a) => a[0])), v0 = Math.min(...q.map((a) => a[1])), v1 = Math.max(...q.map((a) => a[1]));
  for (let b = Math.floor(u0 * NB); b <= Math.min(NB - 1, Math.floor(u1 * NB)); b++) { LEAD[b] = Math.min(LEAD[b], v0); TRAIL[b] = Math.max(TRAIL[b], v1); }
}
for (let b = 1; b < NB; b++) if (LEAD[b] > TRAIL[b]) { LEAD[b] = LEAD[b - 1]; TRAIL[b] = TRAIL[b - 1]; }
// the trailing edge of the arm (rest, model space), for the ragged edge's cards: in each of 18 columns from the body
// to the wrist the rearmost vertex, with its skin weights (the cards bend with the wing as the sculpt does)
const EDGE = (() => {
  const n = 18, x0 = BONE.humL.head[0] + 0.02, x1 = BONE.handL.head[0] + 0.05, best = new Array(n).fill(null);
  for (let i = 0; i < L0.verts; i++) {
    const x = L0.pos[i * 3], z = L0.pos[i * 3 + 2]; if (x < x0 || x >= x1) continue;
    const b = Math.floor((x - x0) / (x1 - x0) * n); if (!best[b] || z < L0.pos[best[b] * 3 + 2]) best[b] = i;
  }
  return best.filter((i) => i !== null).map((i) => {
    const wt = {}; for (let k = 0; k < 4; k++) { const w = L0.bw[i * 4 + k] / 255; if (w > 0) wt[HERO.bones[L0.bi[i * 4 + k]]] = (wt[HERO.bones[L0.bi[i * 4 + k]]] || 0) + w; }
    return { p: [L0.pos[i * 3], L0.pos[i * 3 + 1], L0.pos[i * 3 + 2]], wt };
  });
})();
const WRIST = BONE.handL.head[0] / UX, ELBOW = BONE.foreL.head[0] / UX, SHOULDER = BONE.humL.head[0] / UX;
const VZ = (z) => (Z1 - z) / (Z1 - Z0), NECK = VZ(BONE.neck1.head[2] + 0.02), TAILV = VZ(BONE.tailBase.head[2]);
// the eyes: on the head's side, a third of the way down the skull, where the sculpt is widest at that height
const EYE = (() => {
  const h = BONE.head, z = h.head[2] + 0.07 + 0.3 * (h.tail[2] - h.head[2]), y = h.head[1] + 0.035; let x = 0;
  for (let i = 0; i < L0.verts; i++) if (Math.abs(L0.pos[i * 3 + 2] - z) < 0.015 && Math.abs(L0.pos[i * 3 + 1] - y) < 0.02) x = Math.max(x, L0.pos[i * 3]);
  return [x + 0.004, y, z];   // (half the eye out of the skull's side: it sits proud under the brow)
})();

// ---- the painted atlas. mode: 'albedo' | 'team' | 'height'
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hex = (c, k = 1) => { const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k; return 'rgb(' + [r, g, b].map((x) => Math.max(0, Math.min(255, x | 0))).join(',') + ')'; };
function paintSkin(x, S, mode) {
  const R = rng(7), lead = (u) => LEAD[Math.min(NB - 1, Math.max(0, Math.floor(u * NB)))], trail = (u) => TRAIL[Math.min(NB - 1, Math.max(0, Math.floor(u * NB)))];
  const A = mode === 'albedo', T = mode === 'team', Hh = mode === 'height';
  x.fillStyle = A ? hex(0x3b2a1c) : T ? '#000' : '#808080'; x.fillRect(0, 0, S, S);
  // a feather: a rounded stroke from its root (u, v) pointing along ang (radians, 0 = +u), dark at the root, light tip
  const feather = (u, v, ang, len, wid, base, k0 = 0.55, k1 = 1.25) => {
    const px = u * S, py = v * S, L = len * S, Wd = wid * S;
    x.save(); x.translate(px, py); x.rotate(ang);
    if (A) { const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, hex(base, k0)); g.addColorStop(0.65, hex(base, 1)); g.addColorStop(1, hex(base, k1)); x.fillStyle = g; }
    else if (Hh) { const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, '#606060'); g.addColorStop(1, '#a8a8a8'); x.fillStyle = g; }
    x.beginPath(); x.ellipse(L * 0.5, 0, L * 0.5, Wd * 0.5, 0, 0, Math.PI * 2); x.fill();
    if (A || Hh) { x.strokeStyle = A ? hex(base, 0.45) : '#585858'; x.lineWidth = Math.max(1, Wd * 0.08); x.beginPath(); x.moveTo(L * 0.05, 0); x.lineTo(L * 0.85, 0); x.stroke(); }
    x.restore();
  };
  if (T) {
    // the owner's dyed band: the lesser and median coverts from the shoulder to the wrist, both wings (one in the atlas)
    x.fillStyle = '#fff'; x.beginPath();
    const u0 = SHOULDER * 0.9, u1 = WRIST * 1.04, pts = [];
    for (let i = 0; i <= 24; i++) { const u = u0 + (u1 - u0) * i / 24, l = lead(u), t = trail(u); pts.push([u, l + (t - l) * 0.06]); }
    for (let i = 24; i >= 0; i--) { const u = u0 + (u1 - u0) * i / 24, l = lead(u), t = trail(u); pts.push([u, l + (t - l) * (0.46 - 0.1 * Math.sin(i / 24 * Math.PI))]); }
    pts.forEach(([u, v], i) => (i ? x.lineTo(u * S, v * S) : x.moveTo(u * S, v * S))); x.closePath(); x.fill();
    return;
  }
  // 1. region colours and 2. the large form shading, column by column against the wing's own edges
  for (let px = 0; px < S; px++) {
    const u = (px + 0.5) / S, l = lead(u), t = trail(u);
    for (let py = 0; py < S; py += 2) {
      const v = (py + 0.5) / S, c = t > l ? Math.max(0, Math.min(1, (v - l) / (t - l))) : 0;
      let col;
      if (u < SHOULDER * 1.05) col = v < NECK ? (v < NECK * 0.7 ? 0xa87a3e : 0xd2a85a) : v > TAILV ? 0x4a3a2c : 0x3a281a;     // head, golden nape, body, tail
      else if (u > WRIST) col = c < 0.25 ? 0x3b2a1c : 0x221811;                                                             // hand: coverts, primaries
      else col = c < 0.42 ? 0x86663f : c < 0.6 ? 0x4e3722 : 0x2a1e15;                                                        // arm: coverts, greater coverts, secondaries
      const shade = Hh ? 1 : 0.82 + 0.3 * (1 - c) - 0.18 * Math.max(0, c - 0.85) / 0.15;                                 // light at the leading edge, dark trailing
      x.fillStyle = Hh ? '#808080' : hex(col, shade); x.fillRect(px, py, 1, 2);
    }
  }
  // 3. feather groups, each stroke with a dark root and a light tip, large enough to read at 64 px. The arm: covert
  //    rows (small, overlapping, pointing back), the greater coverts, then the long secondaries to the trailing edge
  for (let u = SHOULDER; u < WRIST; u += 0.008) {
    const l = lead(u), t = trail(u), ch = t - l;
    for (let c = 0.06; c < 0.4; c += 0.06) feather(u + (R() - 0.5) * 0.006, l + ch * c, Math.PI / 2 - 0.15, ch * 0.13, 0.016, 0x957247, 0.65, 1.3);
  }
  for (let u = SHOULDER; u < WRIST; u += 0.016) { const l = lead(u), t = trail(u), ch = t - l; feather(u, l + ch * 0.4, Math.PI / 2 - 0.08, ch * 0.24, 0.03, 0x55391f, 0.55, 1.3); }
  for (let u = SHOULDER * 0.9; u < WRIST + 0.02; u += 0.022) { const l = lead(u), t = trail(u), ch = t - l; feather(u, l + ch * 0.56, Math.PI / 2 - 0.05, ch * 0.47, 0.042, 0x33251a, 0.6, 1.6); }
  // the hand: primary coverts, then the inner primaries' bases (the cards carry the fingers on past the sculpt)
  for (let u = WRIST; u < 0.99; u += 0.012) { const l = lead(u), t = trail(u), ch = t - l; if (ch <= 0.005) continue; feather(u, l + ch * 0.1, Math.PI / 2 - 0.5, ch * 0.3, 0.02, 0x4a3524, 0.6, 1.3); feather(u, l + ch * 0.35, Math.PI / 2 - 0.75, ch * 0.8, 0.03, 0x261b13, 0.6, 1.5); }
  // the body: mantle and back in small dark strokes, the golden hackles of the nape pointing back, the crown streaked
  for (let v = NECK * 0.55; v < TAILV; v += 0.012) for (let u = 0; u < SHOULDER * 1.1; u += 0.02) feather(u + (R() - 0.5) * 0.01, v, Math.PI / 2 + (R() - 0.5) * 0.3, 0.035, 0.022, v < NECK ? 0xd8ae62 : 0x3f2c1c, 0.6, v < NECK ? 1.15 : 1.35);
  for (let v = 0.02; v < NECK * 0.55; v += 0.008) for (let u = 0; u < SHOULDER; u += 0.014) feather(u, v, Math.PI / 2, 0.02, 0.012, 0xb68a4c, 0.7, 1.2);
  // the tail under the fan: grey-brown with dark bars
  for (let v = TAILV; v < 1; v += 0.03) { x.fillStyle = A ? 'rgba(20,14,10,0.35)' : 'rgba(80,80,80,0.5)'; x.fillRect(0, v * S, SHOULDER * S, 0.012 * S); }
  // 4. accents: the dark brow shelf over the eye, a pale edge to the trailing edge's tips
  if (A) {
    const [eu, ev] = PV(EYE); x.fillStyle = 'rgba(20,12,6,0.85)'; x.beginPath(); x.ellipse(eu * S, ev * S, 0.02 * S, 0.012 * S, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(200,170,120,0.55)'; x.lineWidth = 1.5;
    for (let u = SHOULDER; u < WRIST; u += 0.022) { const t = trail(u); x.beginPath(); x.arc(u * S, t * S - 4, 5, 0.2, Math.PI - 0.2); x.stroke(); }
  }
}
// the cards' blades: the left half a primary (dark, narrow, notched where the vane narrows), the right half a tail
// feather (broad, grey-brown with dark bars and a dark tip). v runs from the root (0) to the tip (1)
function paintBlades(x, S, mode) {
  x.clearRect(0, 0, S, S);
  const A = mode === 'albedo', blade = (cx, hw, notch, col, bars) => {
    x.save(); x.beginPath();
    const pts = [];
    for (let i = 0; i <= 40; i++) { const v = i / 40, w = hw * (v < 0.08 ? 0.55 + v * 5 : v < notch ? 1 : v < notch + 0.06 ? 1 - (v - notch) / 0.06 * 0.35 : 0.65) * (v > 0.92 ? Math.sqrt(Math.max(0, (1 - v) / 0.08)) : 1); pts.push([w, v]); }
    pts.forEach(([w, v], i) => (i ? x.lineTo(cx + w * S, v * S) : x.moveTo(cx + w * S, v * S)));
    for (let i = pts.length - 1; i >= 0; i--) x.lineTo(cx - pts[i][0] * S, pts[i][1] * S);
    x.closePath();
    if (A) { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, hex(col, 1.5)); g.addColorStop(0.35, hex(col, 1)); g.addColorStop(1, hex(col, 0.7)); x.fillStyle = g; }
    else x.fillStyle = mode === 'height' ? '#909090' : '#000';
    x.fill(); x.clip();
    if (A) {
      for (const b of bars) { x.fillStyle = 'rgba(15,10,6,0.5)'; x.fillRect(cx - hw * S, b * S, 2 * hw * S, 0.035 * S); }
      x.strokeStyle = 'rgba(15,10,6,0.35)'; x.lineWidth = 1;
      for (let i = 0; i < 30; i++) { const v = 0.1 + i * 0.028; x.beginPath(); x.moveTo(cx, v * S); x.lineTo(cx - hw * S, (v + 0.06) * S); x.moveTo(cx, v * S); x.lineTo(cx + hw * S, (v + 0.06) * S); x.stroke(); }
      x.strokeStyle = hex(col, 0.45); x.lineWidth = 2; x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, S * 0.95); x.stroke();
    }
    x.restore();
  };
  blade(S * 0.25, 0.2, 0.55, 0x2a1e15, []);
  blade(S * 0.75, 0.22, 0.99, 0x5a4a3c, [0.3, 0.48, 0.66, 0.8]);
  if (A) { x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(20,14,10,0.9)'; x.fillRect(S * 0.5, S * 0.85, S * 0.5, S * 0.15); x.restore(); }
}

export const meta = Object.assign({}, ROC.meta, { id: 'roc_b', name: 'Roc (base mesh)', variants: undefined, drivers: ROC.meta.drivers.map((d) => Object.assign({}, d, { bone: ({ 'wingL.forearm': 'foreL', 'wingR.forearm': 'foreR', 'wingL.humerus': 'humL', 'wingR.humerus': 'humR' })[d.bone] || d.bone })) });
const CLIP = { idle: 'idle', fly: 'cruise', attack: 'attack', stoop: 'stoop', glide: 'glide', flap: 'flap', hit: 'hit', death: 'death' };

export function build(K, { lod, options = {} }) {
  K.bone('lift');
  for (const b of SK.bones) {
    if (b.name === 'root') continue;
    const parent = b.parent === 'root' ? 'lift' : b.parent, ph = b.parent === 'root' ? [0, 0, 0] : BONE[b.parent].head;
    K.bone(b.name, { parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  const M = K.M, base = options.raw ? RAW : HERO;
  if (options.outline) { BASE.skin(K, base, { lod, mat: M.custom({ name: 'outline', color: 0x050505, rough: 1 }), label: 'roc_b.skin' }); return; }
  const LAY = K.layer('roc_b.skin', { albedo: (c, S) => paintSkin(c, S, 'albedo'), team: (c, S) => paintSkin(c, S, 'team'), height: (c, S) => paintSkin(c, S, 'height') });
  const FEA = K.layer('roc_b.feather', { albedo: (c, S) => paintBlades(c, S, 'albedo'), height: (c, S) => paintBlades(c, S, 'height'), alpha: true });
  const skinM = M.custom({ name: 'roc_b.skin', color: 0xffffff, layer: LAY, team: options.noteam ? 0 : 1, rough: 0.92, bump: 0.8 });
  const featherM = M.custom({ name: 'roc_b.feather', color: 0xffffff, layer: FEA, alpha: 'cutout', side: 'double', rough: 0.95, bump: 0.4, grime: 0 });
  BASE.skin(K, base, { lod, parts: ['skin', 'white'], mat: skinM, uv: UVOF, label: 'roc_b.skin' });
  // beak and feet: a yellow cere and feet, the hooked beak dark horn toward its tip (colours, linear, on white)
  const beakTip = BONE.head.tail[2] + 0.07;
  BASE.skin(K, base, { lod, parts: ['yellow'], mat: M.custom({ name: 'roc_b.yellow', color: 0xffffff, rough: 0.6 }), label: 'roc_b.yellow',
    color: (p) => { const k = p[1] > 0.2 ? Math.max(0, Math.min(1, (p[2] - (beakTip - 0.1)) / 0.06)) : 0; return [0.75 * (1 - k) + 0.06 * k, 0.42 * (1 - k) + 0.055 * k, 0.04 * (1 - k) + 0.05 * k]; } });
  BASE.skin(K, base, { lod, parts: ['talon'], mat: M.custom({ name: 'roc_b.talon', color: 0x1a1714, rough: 0.35 }), label: 'roc_b.talon' });
  // eyes: L2's 1.5 times, amber, under the painted brow
  if (lod < 2) for (const sx of [1, -1]) {
    const c = [EYE[0] * sx, EYE[1], EYE[2]];
    K.mesh(K.ball(0.019, lod ? 5 : 8, lod ? 4 : 6), M.custom({ name: 'roc_b.eye', color: 0xc8861a, rough: 0.15 }), { bone: 'head', space: 'model', pos: c, label: 'roc_b.eye' });
    if (!lod) K.mesh(K.ball(0.009, 5, 4), M.custom({ name: 'roc_b.pupil', color: 0x050505, rough: 0.1 }), { bone: 'head', space: 'model', pos: [c[0] + 0.012 * sx, c[1] + 0.003, c[2] + 0.006], label: 'roc_b.eye' });
  }
  // the fingers: one blade on each primary bone, from under the sculpt's cut-back tip to well past it
  const list = [], up = [0, 1, 0];
  for (const S of ['L', 'R']) for (let k = 0; k < 7; k++) {
    const b = BONE['prim' + k + S], d0 = [b.tail[0] - b.head[0], b.tail[1] - b.head[1], b.tail[2] - b.head[2]], bl = Math.hypot(...d0), d = d0.map((q) => q / bl);
    const w = [d[2], 0, -d[0]].map((q) => q / Math.hypot(d[2], d[0])), at = 0.35 + 0.03 * k;
    list.push({ p: [0, 1, 2].map((i) => b.head[i] + d[i] * bl * at + up[i] * 0.004), d, w, len: bl * (1.12 - at) + 0.1 - 0.012 * k, wid: 0.075 + 0.004 * k, uv: [0, 1, 0.5, 0], taper: 0.2, bend: [0, 0.03, 0], wt: { ['prim' + k + S]: 1 } });
  }
  // the ragged trailing edge: a short blade at each edge vertex, lying back from under the edge (both wings)
  if (lod < 2) for (const e of EDGE) for (const sx of [1, -1]) {
    const wt = {}; for (const k in e.wt) wt[sx > 0 ? k : k.replace(/L$/, 'R')] = e.wt[k];
    list.push({ p: [e.p[0] * sx, e.p[1] - 0.003, e.p[2] + 0.05], d: [0.12 * sx, 0, -1].map((q) => q / Math.hypot(0.12, 1)), w: [1, 0, 0.12 * sx].map((q) => q / Math.hypot(0.12, 1)), len: 0.1, wid: 0.055, uv: [0, 1, 0.5, 0], taper: 0.1, wt });
  }
  // the tail: a wedge of seven, the middle longest, on the tail bones (the outer ones on the fan bones as the rig spreads)
  const tb = BONE.tailBase.tail;
  for (let k = -3; k <= 3; k++) {
    const a = k * 0.12, d = [Math.sin(a), 0, -Math.cos(a)], w = [Math.cos(a), 0, Math.sin(a)], f = Math.abs(k) / 3;
    const wt = k === 0 ? { tail: 1 } : { tail: 1 - f * 0.9, [k > 0 ? 'tailFL' : 'tailFR']: f * 0.9 };
    list.push({ p: [tb[0] + d[0] * 0.02, tb[1] + 0.012 - Math.abs(k) * 0.001, tb[2] + 0.04], d, w, len: 0.5 - 0.035 * Math.abs(k), wid: 0.11, uv: [0.5, 1, 1, 0], taper: 0.1, wt });
  }
  BASE.cards(K, lod === 2 ? list.filter((c, i) => i % 2 === 0 || i >= 14) : list, featherM, { seg: lod === 2 ? 1 : 3, label: 'roc_b.cards' });
}
// the rig's pose on every bone ('root' onto 'lift', which the engine carries at the flying height)
export function pose(P, clip, phase) {
  const out = W.pose(CLIP[clip] || 'idle', phase, P0, { seed: 0, alt: FLY });
  for (const n in out) {
    const B = P.B[n === 'root' ? 'lift' : n]; if (!B) continue;
    const t = out[n].t, p0 = B.userData.p0;
    B.quaternion.set(...out[n].q);
    B.position.set(p0.x + t[0], p0.y + t[1] - (n === 'root' ? FLY : 0), p0.z + t[2]);
  }
}
// (the painters, for dev tools that show the atlas as a picture)
export const PAINT = { skin: paintSkin, blades: paintBlades, uv: UVOF };
