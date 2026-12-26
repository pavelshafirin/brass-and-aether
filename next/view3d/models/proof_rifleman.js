// PROOF (n-anat): view3d/models/rifleman.js with the CC0 base mesh's head and body supplied to body.js. Not a game model.
// The Rifleman of the Brass Concord (view3d/roster/concord.md, "Rifleman", G.5 [FIG-T] and G.7's last bullet): core
// line infantry of the 1870s-90s, a breech-loading army, not a Napoleonic one. The reference figure of the shared
// base body (view3d/parts/body.js) dressed with the Concord parts library's period kit (view3d/parts/CONCORD.md).
//
// The body (body.js): the rig's skeleton, a moustached, weathered head with cropped hair under the cap, fists closed
// on the grips; the dress as shells of the body: a single-breasted tunic in the team colour, cinched at the belt
// with a short skirt, a stand collar (team, a shade deeper) and navy cuffs; dark trousers into buff canvas gaiters
// buttoned on the outside, black ankle boots with heels. Added here: the tunic's five brass buttons and shoulder
// straps. The kit (concord_figures.js periodKit): the kepi with its team band, peak and badge; the waist belt with
// its brass plate and two ammunition pouches at the front, the bayonet on the left hip, the haversack and water
// bottle on the hips, the grey blanket rolled and worn horseshoe-fashion across the body. The rifle
// (concord_arms.js rifle): a Martini-type single-shot breech-loader, 0.445 tiles at the rig's prop scale, on the
// `gun` bone, its lever driven by the rig's `action` bone. A bone of the model's own, 'case', carries the spent
// cartridge case thrown out of the breech in the reload (scaled to nothing the rest of the time).
//
// Clips (what the roster plays): idle (the rig's 16 s loop, variant 0), walk (the rig's run, the rifle at the trail,
// at the pace rule: one cycle covers stride('run') tiles), attack (one 1.3 s cooldown: the shot at phase 0, a half
// step back, lever, cartridge from the right pouch, lever, back on the aim) and death (thrown onto his back, the rig's
// death variant 2).
import * as H from '../anim/humanoid.js';
import * as BODY from '../parts/body.js';
import { periodKit, rifle } from '../parts/concord.js';
import * as BASE from '../base.js';

const KIND = 'rifleman';
const P0 = H.preset(KIND);
const PS = P0.h / 0.7;                 // the rig's prop scale: the rifle is built for a 0.70 figure
// tool options from the page's address (viewer.html?m=rifleman&carry=port&bound=0.6&cadence=1.1); the game uses the
// rig's defaults (the trail, bound 0.7). A cadence (cycles a second) also sets the walk clip's length and its ground.
const URLQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const num = (k) => (URLQ && URLQ.get(k) !== null && URLQ.get(k) !== '' ? +URLQ.get(k) : undefined);
const OPT = { carry: (URLQ && URLQ.get('carry')) || undefined, bound: num('bound'), cadence: num('cadence'), supplied: (URLQ && URLQ.get('supplied')) || undefined };
const RUN_DUR = OPT.cadence ? 1 / OPT.cadence : H.clipInfo('run', KIND).dur;
const RUN_DIST = OPT.cadence ? P0.speed / OPT.cadence : H.stride('run', KIND);

export const meta = {
  id: 'proof_rifleman', name: 'Rifleman (base-mesh head and body)', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.32, height: 0.64,
  stride: RUN_DIST, speed: P0.speed,
  clips: {
    idle: { dur: H.clipInfo('idle', KIND).dur, loop: true, fps: 10 },
    walk: { dur: RUN_DUR, loop: true, frames: 24, dist: RUN_DIST },
    attack: { dur: H.clipInfo('attack', KIND).dur, loop: true, fps: 30 },
    death: { dur: H.clipInfo('death', KIND).dur, loop: false, fps: 24 },
  },
};
// the game's clip names to the rig's
const CLIP = { idle: 'idle:0', walk: 'run', attack: 'attack', death: 'death:2' };

// The kepi of periodKit is head() of concord_figures.js, drawn for its own head: these place it on body.js's head
// (its band round the forehead, its peak over the brow) and trim the hair at its edge.
const D = P0.dim, Hh = D.H;
const HAT = { at: [0, D.headY - 0.0067, -0.012], scale: 0.87, hairUnder: 0.8 };
let LEVER = null;
// ---- the base mesh: its head zones (cut on the full sculpt by dev/basemesh.js) and its eyes' places
const HM = await BASE.load('human_m');
// the close-up level (proof_rifleman_hero.js): the head at the sculpt's full density, LOD 0 only
let HMH = null;
export function useHero(base) { HMH = base; }
const HEAD_PARTS = ['face', 'lip', 'head', 'hair', 'crown'];
// The sculpt's mouth and nostrils run back into cavities. body.js lays the moustache (and hair, beard) by the nearest
// hit of rays from the skull's centre, which would find a cavity's wall, so the supplied head keeps only the triangles
// nothing lies beyond as seen from that centre; the rest (the cavities) are skinned apart, seen but not hit.
const SKULL_C = [0, 0.5258 + 0.45 * 0.0866, -0.05 * 0.0866];
function rayT(P, o, d, a, b, c) {
  const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
  const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(det) < 1e-14) return -1;
  const f = 1 / det, s = [o[0] - P[a * 3], o[1] - P[a * 3 + 1], o[2] - P[a * 3 + 2]], u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]); if (u < 0 || u > 1) return -1;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) return -1;
  return f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
}
// per LOD, the set of triangle numbers (of the head zones, in base order) that are hidden behind another from SKULL_C
const innerOf = (B) => B._inner || (B._inner = B.lods.map((L) => {
  const tris = []; for (let t = 0; t < L.tris; t++) if (HEAD_PARTS.includes(B.parts[L.part[t]])) tris.push(t);
  const P = L.pos, I = L.idx, inner = new Set();
  for (const t of tris) {
    const cen = [0, 1, 2].map((k) => (P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k]) / 3);
    if (Math.abs(cen[0]) > 0.03 || cen[1] < 0.53 || cen[1] > 0.568 || cen[2] < 0) continue;     // only the face's middle has cavities
    const d0 = cen.map((x, k) => x - SKULL_C[k]), l = Math.hypot(...d0), d = d0.map((x) => x / l);
    for (const u of tris) if (u !== t && rayT(P, SKULL_C, d, I[u * 3], I[u * 3 + 1], I[u * 3 + 2]) > l + 0.0008) { inner.add(t); break; }
  }
  return inner;
}));
// ...and the opening left between the lips is closed by a fan (the rays meet it; it reads as the mouth's line)
// the body without the base's own weights: body.js then skins it by its regions (the nearest bone's capsule), the
// same rule its garments are fitted by, so sleeves and tunic meet the shoulder as they do on the procedural body
function noWeights(set, options = {}) {
  if (options.ownw) return set;
  for (const m of Object.values(set)) { delete m.bones; delete m.joints; delete m.weights; }
  return set;
}
function closeMouth(set) {
  for (const m of Object.values(set)) {
    const P = (i) => [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], cnt = new Map(), dir = new Map();
    const key = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
    // vertices sharing a place (UV seams) are one
    const at = new Map(), one = (i) => { const k = P(i).map((x) => Math.round(x * 1e5)).join(','); if (!at.has(k)) at.set(k, i); return at.get(k); };
    for (let t = 0; t < m.index.length; t += 3) for (let k = 0; k < 3; k++) { const a = one(m.index[t + k]), b = one(m.index[t + (k + 1) % 3]), e = key(a, b); cnt.set(e, (cnt.get(e) || 0) + 1); dir.set(e, [a, b]); }
    const rim = [...cnt].filter(([e, c]) => c === 1).map(([e]) => dir.get(e)).filter(([a, b]) => { const p = P(a), q = P(b); return Math.abs(p[0]) < 0.03 && Math.abs(q[0]) < 0.03 && p[1] > 0.54 && p[1] < 0.562 && p[2] > 0.015; });
    if (!rim.length) continue;
    const c = [0, 1, 2].map((k) => rim.reduce((s, [a]) => s + P(a)[k], 0) / rim.length), ci = m.position.length / 3, a0 = rim[0][0];
    m.position.push(c[0], c[1], c[2] + 0.002); m.normal.push(0, 0, 1); if (m.uv) m.uv.push(m.uv[a0 * 2], m.uv[a0 * 2 + 1]);
    for (let k = 0; k < 4; k++) { m.joints.push(m.joints[a0 * 4 + k]); m.weights.push(m.weights[a0 * 4 + k]); }
    for (const [a, b] of rim) m.index.push(b, a, ci);   // the border runs the other way round the hole
  }
  return set;
}
// the walrus moustache laid on the sculpt's own upper lip (the landmarks: the nose's tip, the mouth): a thick tube
// through points on the lip's surface, from the middle of the lip out and down past the mouth's corners
function moustache(K, B, lod) {
  const L = B.lods[0], F = HM.landmarks.face, nose = F.noseTip[0], mouth = F.dips[F.dips.length - 1][0];
  const yc = mouth + (nose - mouth) * 0.42, w = 0.021, droop = 0.011, mat = K.M.cloth(0x4a2f1c, { rough: 1, bump: 3 });
  const surf = (x, y) => { let z = -1; for (let i = 0; i < L.verts; i++) { const px = L.pos[i * 3], py = L.pos[i * 3 + 1], pz = L.pos[i * 3 + 2]; if (Math.abs(px - x) < 0.003 && Math.abs(py - y) < 0.003 && pz > z) z = pz; } return z; };
  const n = lod === 0 ? 9 : 5, pts = [];
  for (let i = 0; i < n; i++) {
    const u = -1 + 2 * i / (n - 1), x = u * w, y = yc - droop * Math.pow(Math.abs(u), 1.6) - 0.0012 * (1 - Math.abs(u)), z = surf(x, y);
    pts.push([x, y, z + 0.0016 - 0.002 * Math.abs(u)]);
  }
  const r = lod === 0 ? 0.0027 : 0.003;
  K.mesh(K.tube(pts, r, { seg: lod === 0 ? 14 : 6, radial: lod === 0 ? 6 : 4 }), mat, { bone: 'head', space: 'model', label: 'moustache' });
}
function eyes(K, lod, F) {
  if (lod === 2) return;
  const M = K.M, white = F.mat.white, iris = M.custom({ name: 'iris', color: 0x4a3626, rough: 0.35 }), pup = M.custom({ name: 'pupil', color: 0x080808, rough: 0.1 });
  for (const e of [HM.landmarks.eyeL, HM.landmarks.eyeR]) {
    // a little smaller and deeper than the source's eyeball: the coarse lids sit nearer the eye's centre than the sculpt's
    const r = e.r * 0.92, c = [e.c[0], e.c[1], e.c[2] - e.r * 0.12];
    // LOD 1: the iris alone, a dark disc in the socket (as the procedural head does far out)
    if (lod === 0) K.mesh(K.ball(r, 6, 4), white, { bone: 'head', space: 'model', pos: c, label: 'eyes' });
    K.mesh(K.cyl(r * 0.42, r * 0.42, r * 0.1, lod ? 4 : 7), iris, { bone: 'head', space: 'model', pos: [c[0], c[1], c[2] + r * 0.93], rot: [Math.PI / 2, 0, 0], label: 'eyes' });
  }
}                      // the rifle's lever bone (set in build, read in pose)

export function build(K, { lod, options = {} }) {
  const M = K.M, L0 = lod === 0;
  // ---- the body and its dress (body.js makes the rig's bones first)
  const FIG = {
    kind: KIND, moustache: 'walrus', expression: 'stern', age: 0.25, hair: 'crop', hairOpts: { under: HAT.hairUnder }, curl: { L: 0.9, R: 0.9 },
    // under the cap and the collar, and at the far zoom, what no one sees is left out
    headOpts: { capped: HAT.hairUnder }, neckOpts: { collar: true }, handOpts: { far: false },
    tunic: { belt: D.hipY + 0.035 * Hh, skirt: 0.08, flare: 0.035, collar: M.cloth(0x30333c, { team: 0.85, rough: 0.9 }), cuffs: M.cloth(0x1d2438, { rough: 0.9 }) },
    trousers: { to: 'calf', mat: M.cloth(0x262931, { rough: 0.95, bump: 1.2 }) },
    boots: { shaft: 0.06, under: true },
    gaiters: { h: 0.16, buttons: M.hide({ color: 0x1a1714, rough: 0.4 }), strap: M.hide({ color: 0x1a1714, rough: 0.4 }) },
  };
  // the proof: the head and body of the CC0 base mesh (view3d/base/human_m.bin, dev/basemesh.js; sources in
  // view3d/base/SOURCES.md), skinned by its own baked weights, in place of the procedural anatomy. ?supplied=head keeps
  // the procedural body, ?supplied=body the procedural head.
  // (bake options: viewer.html?m=proof_rifleman&opts={"supplied":"head"}; the bakery passes them to build)
  const which = options.supplied || 'both', hero = !!options.hero && lod === 0;
  const B = hero && HMH ? HMH : HM, IN = innerOf(B);
  if (which !== 'body' && lod < 2) FIG.moustache = false;      // laid on the sculpt's own lip below
  FIG.supplied = {
    head: which !== 'body' && lod < 2 ? { ...closeMouth(BASE.meshSet(B, HEAD_PARTS, { select: (c, n, p, t, k) => !IN[k].has(t) })), features: [] } : undefined,
    body: which !== 'head' && lod < 2 ? noWeights(BASE.meshSet(B, (n) => !HEAD_PARTS.includes(n)), options) : undefined,
  };
  const F = BODY.figure(K, FIG);
  // (at LOD 2, a few pixels high, the procedural figure: within the 300 triangles the base's body costs more than it
  // shows; the cavities only close up)
  if (which !== 'body' && lod < 2) { eyes(K, lod, F); moustache(K, B, lod); }
  if (which !== 'body' && lod === 0) BASE.skin(K, B, { lod: 0, mat: F.mat.skin, parts: HEAD_PARTS, select: (c, n, p, t) => IN[0].has(t), label: 'cavities' });
  K.bone('case', { parent: 'gun', pos: [0, 0.012 * PS, 0.035 * PS] });
  // ---- the tunic's buttons down the front and its shoulder straps (riding on the clavicles)
  const brass = M.brass({ rough: 0.42 }), tunic = M.cloth({ team: 1 });
  if (L0) for (let i = 0; i < 5; i++) {
    const y = D.shY - 0.03 * Hh - i * 0.048 * Hh, bn = y > D.chestY ? 'chest' : 'spine', o = F.torsoPoint(0, y, 1, 0.014 * Hh);
    K.mesh(K.ball(0.0045, 5, 3), brass, { bone: bn, pos: [0, y - F.J[bn][1], o.p[2] - F.J[bn][2]], scale: [1, 1, 0.6], label: 'buttons' });
  }
  if (lod < 2) for (const [S, s] of [['L', 1], ['R', -1]]) {
    const c = F.J['clav_' + S];
    K.mesh(K.box(0.046, 0.004, 0.019, 0), tunic, { bone: 'clav_' + S, pos: [s * 0.058 - c[0], D.shY + 0.016 * Hh - c[1], -0.006 - c[2]], rot: [0, 0, s * -0.32], label: 'straps' });
    if (L0) K.mesh(K.ball(0.003, 4, 2), brass, { bone: 'clav_' + S, pos: [s * 0.04 - c[0], D.shY + 0.025 * Hh - c[1], -0.006 - c[2]], label: 'straps' });
  }
  // ---- the period kit: kepi, belt, pouches, bayonet, haversack, water bottle, the horseshoe roll
  periodKit(K, { kind: KIND, fit: 1.25, hatAt: HAT.at, hatScale: HAT.scale });
  // ---- the rifle on the gun bone, its lever on the rig's action
  const R = rifle(K, 'gun', { m: new K.THREE.Matrix4().makeScale(PS, PS, PS), sling: lod === 0 ? undefined : false });
  LEVER = R.bones.lever;
  // the spent case (shown in the reload)
  if (L0) K.mesh(K.cyl(0.004, 0.004, 0.018, 6), brass, { bone: 'case', rot: [Math.PI / 2, 0, 0], label: 'case' });
  // the shot: a muzzle flash and a puff of white powder smoke that hangs (concord.md: fx draws them), at the muzzle
  const mz = R.sockets.muzzle, mp = mz.pos;
  K.emit('muzzle', { bone: mz.bone, pos: mp, dir: [0, 0, 1], when: 'shot', size: [0.08, 0.18], life: 0.08 });
  K.emit('smoke', { bone: mz.bone, pos: [mp[0], mp[1], mp[2] + 0.03], dir: [0, 0.3, 1], when: 'shot', size: [0.06, 0.35], life: 2.2, speed: 0.15, rise: 0.05, color: 0xf2f0ea });
  K.light({ bone: mz.bone, pos: [mp[0], mp[1], mp[2] + 0.02], color: K.PAL.fire, size: 0.5, day: 0.6, night: 1.5, when: 'shot' });
  K.socket('muzzle', { bone: mz.bone, pos: mp });
  // the run's options (OPT, above) reach pose() as o.data
  return { data: Object.assign({ lever: LEVER }, OPT) };
}

// the spent case: flicked up and back out of the breech as the lever opens, then gone
function casePose(P, phase) {
  const C = P.B.case, u = phase;
  if (u < 0.22 || u > 0.4) { C.scale.setScalar(0.0001); return; }
  const k = (u - 0.22) / 0.18;
  C.position.x += -0.04 * k; C.position.y += 0.06 * k - 0.12 * k * k; C.position.z += -0.03 * k;
  C.rotation.set(k * 9, k * 4, 0);
}

export function pose(P, clip, phase, o) {
  const Dt = (o && o.data) || {}, out = H.pose(CLIP[clip] || 'idle:0', phase, KIND, { seed: 0, carry: Dt.carry, bound: Dt.bound, cadence: Dt.cadence });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  // the rifle's lever follows the rig's action bone (the breech open while it is turned)
  const lv = P.B[Dt.lever || LEVER];
  if (lv && out.action) lv.quaternion.set(out.action.q[0], out.action.q[1], out.action.q[2], out.action.q[3]);
  if (clip === 'attack') casePose(P, phase); else P.B.case.scale.setScalar(0.0001);
}
