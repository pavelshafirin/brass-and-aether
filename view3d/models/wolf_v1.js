// The Dire Wolf of the Verdant Court (court.md, sheet U8): a lean grey wolf, 0.85 tiles nose to rump and 0.48 at the
// withers, galloping low in pairs. War paint in the owner's colour (three chevrons over the loin, claw marks on the
// shoulders, a blaze down the face, two bands on the tail), a braided bark collar with two team streamers and a fey
// seed bead, amber eyes that shine at night.
//
// Everything that moves comes from the shared four-legged rig (view3d/anim/quadruped.js, preset 'wolf'): its bones,
// its clips and their lengths, the gait for the game's speed, its strides. This file only hangs the wolf on those
// bones. The coat is the Court parts library's (view3d/parts/court.js): the body is one skinned surface per mass
// (trunk, neck, head, jaw, each leg) wearing the painted fur flow (C.furBody: hair running along the body, agouti grey
// with a dark saddle and pale underparts), the short coat over it is shells of strands (C.furCoat: thickest on the
// trunk and neck, short on the skull and upper legs, none below the elbow and hock), and the long hair is clumps of
// fine hairs skinned with it (C.furShell): the pale ruff, cheek tufts, hackles along the neck, the brush of the tail, feathering behind the
// forelegs, breeches on the thighs and a fringe under the belly. Skin weights come from the distance to the rig's
// bones, so the coat bends with the spine and the legs.
import * as QUAD from '../anim/quadruped.js';
import * as C from '../parts/court.js';

const P = QUAD.PRESETS.wolf, SK = QUAD.skeleton(P), BONE = {};
for (const b of SK.bones) BONE[b.name] = b;
const PI = Math.PI, TAU = 2 * PI;

// ------------------------------------------------------------------ clips, from the rig
// The game plays 'walk' by the distance walked at the speed in data.json (4.4 tiles/s for the wolf), so 'walk' is
// the rig's choice of gait for that speed, the rotary gallop (1.7 tiles a cycle). The trot (the sheet's travel gait,
// for when a crowd slows the pack below 2.2) and the rest are baked under their own names for an engine that picks
// by speed (meta.gaits) or by state. 'attack' is the rig's bite with the jaws shutting at phase 0, the moment of
// the shot, as every rig library's looping attack; 'ready' is the crouch the bite recovers into, to hold between
// bites (view3d/anim/README.md).
const SPEED = 4.4;
const CL = {
  idle: { rig: 'idle', seed: 0 }, idle_v1: { rig: 'idle', seed: 1 }, idle_v2: { rig: 'idle', seed: 2 },
  walk: { rig: QUAD.gaitFor(SPEED, P) }, trot: { rig: 'trot' }, gallop: { rig: 'gallop' }, walkslow: { rig: 'walk' },
  attack: { rig: 'attackBite' }, ready: { rig: 'attackBite', hold: QUAD.clipInfo('attackBite', P).ready },
  hit: { rig: 'hit' }, death: { rig: 'death' }, sit: { rig: 'sit' }, sitDown: { rig: 'sitDown' }, stand: { rig: 'sitDown', reverse: true },
  turn_l: { rig: 'turnInPlace' }, rest: { rig: 'rest' }, sleep: { rig: 'sleep' },
};
const clips = {};
for (const [name, c] of Object.entries(CL)) {
  const i = QUAD.clipInfo(c.rig, P), fps = /^(idle|sit|rest|sleep)/.test(name) ? 15 : 30;
  clips[name] = c.hold !== undefined ? { dur: 1, loop: true, frames: 2 } : { dur: i.dur, loop: !!i.loop, frames: Math.max(8, Math.min(240, Math.round(i.dur * fps))) };
  if (i.stride && c.hold === undefined) clips[name].dist = i.stride;
  if (i.turn) clips[name].turn = i.turn;
  if (i.hit !== undefined && c.hold === undefined) clips[name].hit = i.hit;
}

export const meta = {
  id: 'wolf', name: 'Dire Wolf', kind: 'unit', faction: 'court', class: 'medium', radius: 0.4, height: 0.5, speed: SPEED,
  stride: QUAD.stride(CL.walk.rig, P), clips,
  gaits: [{ clip: 'walkslow', speed: P.gaits.walk.speed }, { clip: 'trot', speed: P.gaits.trot.speed }, { clip: 'walk', speed: P.gaits.gallop.speed }],
  aoPose: ['idle', 0],
};

// ------------------------------------------------------------------ skin weights from the rig's bones
// A bone's weight falls with the fourth power of the distance to its segment (head to tail); each surface listens
// only to the bones of its own mass, so a foreleg never follows the neck.
function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9, t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
function weigher(names, bias = {}) {
  return (x, y, z) => {
    const p = [x, y, z], w = [];
    for (const n of names) { const b = BONE[n], d = segDist(p, b.head, b.tail) + 0.012; w.push([n, (bias[n] || 1) / (d * d * d * d)]); }
    w.sort((a, b) => b[1] - a[1]);
    const o = {}; for (const [n, v] of w.slice(0, 4)) o[n] = v;
    return o;
  };
}
const trunkW = weigher(['pelvis', 'spineH', 'spineF', 'chest']);
const W = {
  // the underside of the middle of the trunk hangs on the belly bone (it breathes and swings)
  trunk: (x, y, z) => {
    const o = trunkW(x, y, z), k = 0.6 * Math.max(0, Math.min(1, (0.36 - y) / 0.06)) * Math.max(0, 1 - Math.abs(z + 0.04) / 0.14);
    if (k <= 0) return o;
    let sum = 0; for (const n in o) sum += o[n];
    const out = {}; for (const n in o) out[n] = o[n] * (1 - k); out.belly = sum * k;
    return out;
  },
  neck: weigher(['chest', 'neck0', 'neck1', 'head'], { head: 0.6 }),
  head: () => ({ head: 1 }),
  jaw: () => ({ jaw: 1 }),
  tail: weigher(['pelvis', 'tail0', 'tail1', 'tail2', 'tail3']),
};
for (const s of ['L', 'R']) {
  W['fore' + s] = weigher(['chest', 'scap' + s, 'hum' + s, 'rad' + s, 'metaF' + s, 'toeF' + s], { chest: 0.5 });
  W['hind' + s] = weigher(['pelvis', 'fem' + s, 'tib' + s, 'metaH' + s, 'toeH' + s], { pelvis: 0.5 });
}

// ------------------------------------------------------------------ the shapes, in model space at rest (tiles)
// rings: { p: centre, rx: half width, ry: half height }. The trunk is narrow and deep, a keel of a chest with the
// brisket at the elbow (0.26), the waist tucked up behind the ribs, the withers just over the croup.
const TORSO = [
  { p: [0, 0.395, 0.215], rx: 0.045, ry: 0.07 }, { p: [0, 0.38, 0.17], rx: 0.062, ry: 0.105 }, { p: [0, 0.375, 0.10], rx: 0.07, ry: 0.115 },
  { p: [0, 0.385, 0.02], rx: 0.073, ry: 0.108 }, { p: [0, 0.405, -0.06], rx: 0.064, ry: 0.085 }, { p: [0, 0.42, -0.13], rx: 0.056, ry: 0.066 },
  { p: [0, 0.418, -0.20], rx: 0.064, ry: 0.07 }, { p: [0, 0.42, -0.26], rx: 0.058, ry: 0.06 }, { p: [0, 0.43, -0.305], rx: 0.036, ry: 0.038 },
  { p: [0, 0.44, -0.325], rx: 0.012, ry: 0.012 },
];
const NECK = [
  { p: [0, 0.40, 0.15], rx: 0.058, ry: 0.085 }, { p: [0, 0.445, 0.205], rx: 0.052, ry: 0.07 }, { p: [0, 0.50, 0.245], rx: 0.046, ry: 0.056 },
  { p: [0, 0.545, 0.278], rx: 0.042, ry: 0.046 },
];
// the head: a broad skull, a strong stop, a long muzzle that stays deep and blunt to the nose (0.21 long in all)
const HEAD = [
  { p: [0, 0.556, 0.262], rx: 0.03, ry: 0.03 }, { p: [0, 0.565, 0.29], rx: 0.048, ry: 0.044 }, { p: [0, 0.566, 0.325], rx: 0.052, ry: 0.042 },
  { p: [0, 0.552, 0.36], rx: 0.042, ry: 0.036 }, { p: [0, 0.538, 0.392], rx: 0.031, ry: 0.029 }, { p: [0, 0.53, 0.425], rx: 0.027, ry: 0.025 },
  { p: [0, 0.525, 0.452], rx: 0.023, ry: 0.021 }, { p: [0, 0.522, 0.468], rx: 0.014, ry: 0.014 },
];
const JAW = [{ p: [0, 0.522, 0.31], rx: 0.03, ry: 0.016 }, { p: [0, 0.515, 0.36], rx: 0.022, ry: 0.012 }, { p: [0, 0.505, 0.41], rx: 0.016, ry: 0.009 }, { p: [0, 0.498, 0.448], rx: 0.011, ry: 0.007 }];
// a leg through its joints, from the top of the shoulder or hip to the paw; the top rings sit inside the trunk so
// the leg grows out of it rather than standing beside it
const J = (n) => BONE[n].head, Tl = (n) => BONE[n].tail;
const mid = (a, b, k = 0.5) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function foreRings(s) {
  const sc = J('scap' + s), sh = J('hum' + s), el = J('rad' + s), wr = J('metaF' + s), fe = J('toeF' + s), sg = s === 'L' ? 1 : -1;
  const at = (q, dx = 0, dy = 0, dz = 0) => [q[0] + sg * dx, q[1] + dy, q[2] + dz];
  return [
    { p: at(sc, -0.03), rx: 0.024, ry: 0.05 }, { p: at(sh, -0.012, 0, -0.01), rx: 0.032, ry: 0.05 }, { p: at(el, 0, 0.03, 0.005), rx: 0.03, ry: 0.034 },
    { p: at(mid(el, wr), 0, 0.02), rx: 0.021, ry: 0.024 }, { p: at(wr), rx: 0.017, ry: 0.018 },
    { p: at([fe[0], fe[1] + 0.02, (wr[2] + fe[2]) / 2]), rx: 0.016, ry: 0.016 }, { p: at([fe[0], fe[1] + 0.008, fe[2] + 0.004]), rx: 0.017, ry: 0.012 },
  ];
}
function hindRings(s) {
  const hp = J('fem' + s), st = J('tib' + s), hk = J('metaH' + s), fe = J('toeH' + s), sg = s === 'L' ? 1 : -1;
  const at = (q, dx = 0, dy = 0, dz = 0) => [q[0] + sg * dx, q[1] + dy, q[2] + dz];
  return [
    { p: at(hp, -0.025, 0.02, -0.01), rx: 0.036, ry: 0.065 }, { p: at(mid(hp, st), -0.01, 0, -0.02), rx: 0.04, ry: 0.068 },
    { p: at(st, 0, 0.01, -0.012), rx: 0.03, ry: 0.042 }, { p: at(mid(st, hk), 0, 0, -0.004), rx: 0.022, ry: 0.03 },
    { p: at(hk, 0, 0.005, -0.006), rx: 0.016, ry: 0.022 }, { p: at(mid(hk, fe)), rx: 0.015, ry: 0.016 },
    { p: at([fe[0], fe[1] + 0.012, fe[2] - 0.016]), rx: 0.016, ry: 0.014 },
  ];
}
const TAILPTS = [J('tail0'), J('tail1'), J('tail2'), J('tail3'), Tl('tail3')].map((p) => p.slice());

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), Lq = (a, b, c) => C.L(lod, a, b, c), HM = (bone) => K.restWorld(bone).invert();
  // the rig's bones as the kit's (the rig's root is the kit's own root), parents first
  for (const b of SK.bones) {
    if (b.parent === null) continue;
    const ph = BONE[b.parent].head;
    K.bone(b.name, { parent: b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  // the coat: agouti grey, a dark saddle, pale underparts, legs pale below the elbow and hock; the ruff paler still
  const coat = C.coat(K, 'wolf', { seed: 3, legY: 0.2, saddle: 0.8 });
  const pale = C.coat(K, 'wolf', { seed: 5, saddle: 0.15, belly: 1, tone: 1.08 });
  const headCoat = C.coat(K, 'wolf', { seed: 4, saddle: 0.5, extra: (c, x, y, z) => C.mixc(c, C.col(K, 0xe2dccc), 0.8 * C.smooth((0.53 - y) / 0.02) * C.smooth((z - 0.33) / 0.04)) });
  // The fur goes through these two functions only: skinCoat is a body mass's skin with the painted coat and, over
  // it, the shells of its short coat (o.fur: length and shells per LOD; none on the muzzle and paws), locks a patch
  // of long hair skinned with it.
  const skinCoat = (o) => {
    C.furBody(K, o);
    const f = o.fur; if (!f) return;
    C.furCoat(K, { weights: o.weights, rings: o.rings, coat: o.coat, up: o.up, s: f.s, length: f.length, shells: Lq(...f.shells), seg: f.seg, steps: f.steps, lean: f.lean, droop: f.droop });
  };
  const locks = (o) => C.furShell(K, o);
  const body = (rings, weights, o = {}) => skinCoat(Object.assign({ weights, rings, coat, rep: [3, 7] }, o));
  body(TORSO, W.trunk, { seg: Lq(16, 10, 8), steps: Lq(24, 14, 8), fur: { length: 0.024, shells: [4, 2, 0], seg: Lq(12, 8, 6), steps: Lq(16, 9, 9) } });
  body(NECK, W.neck, { seg: Lq(18, 10, 6), steps: Lq(14, 6, 3), coat: pale, fur: { length: 0.026, shells: [4, 2, 0], seg: Lq(10, 8, 6), steps: Lq(6, 4, 4) } });
  body(HEAD, W.head, { seg: Lq(16, 10, 6), steps: Lq(16, 10, 5), coat: headCoat, rep: [2, 6], fur: { s: [0, 0.25], length: 0.012, shells: [2, 0, 0], seg: 10, steps: 4 } });
  if (lod < 2) body(JAW, W.jaw, { seg: Lq(10, 6, 4), steps: Lq(8, 4, 2), coat: C.coat(K, 'wolf', { seed: 6, saddle: 0, belly: 1 }) });
  for (const s of ['L', 'R']) {
    // short hair down to the paws, shells at LOD 0 only
    const legO = { seg: Lq(8, 5, 4), steps: Lq(14, 8, 5), up: [0, 0, 1], rep: [2, 8], fur: { length: 0.012, shells: [2, 0, 0], seg: 7, steps: 7 } };
    body(foreRings(s), W['fore' + s], legO);
    body(hindRings(s), W['hind' + s], legO);
  }
  // the tail: a tapering core along its bones (the brush makes its shape)
  const tb = new C.Batch(K);
  tb.add(C.sweep(K, TAILPTS, (t) => 0.024 * (1 - t * 0.55), { seg: Lq(8, 6, 4), steps: Lq(12, 6, 3) }), M.fur([2, 6]), { color: (x, y, z) => coat(x, y, z, 0, 0.6, 0) });
  tb.skin({ K, bone: 'root', m: null }, (i, x, y, z) => W.tail(x, y, z), { label: 'wolf.tail' });

  // ---- paws, claws, ears, eyes, nose, teeth
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    for (const bone of ['toeF' + s, 'toeH' + s]) {
      const B = new C.Batch(K), h = BONE[bone].head;
      B.add(new T.SphereGeometry(0.019, Lq(8, 6, 5), Lq(6, 4, 3)), M.fur([1, 1]), { pos: [h[0], 0.014, h[2] + 0.014], scale: [0.85, 0.55, 1.25], color: 0x8e877c });
      if (lod < 2) for (const k of [-1, 1]) B.add(new T.ConeGeometry(0.0035, 0.014, 4), M.horn(), { pos: [h[0] + k * 0.007, 0.01, h[2] + 0.04], rot: [PI / 2 + 0.5, 0, 0], color: 0x2a2420 });
      B.flush({ K, bone, m: HM(bone), label: 'wolf.paws' });
    }
    // ears: erect triangles, dark rims and backs, pale hair inside
    const e = BONE['ear' + s], eb = new C.Batch(K), rot = [-0.25, sg * 0.3, -sg * 0.22];
    eb.add(K.extrude([[-0.024, 0], [0.024, 0], [0.004, 0.068]], 0.008, lod < 2 ? 0.003 : 0), M.fur([1, 1]), { pos: [e.head[0], e.head[1] - 0.008, e.head[2]], rot, color: 0x3e3834 });
    if (lod < 2) eb.add(K.extrude([[-0.016, 0.004], [0.016, 0.004], [0.003, 0.05]], 0.003, 0), M.fur([1, 1]), { pos: [e.head[0], e.head[1] - 0.006, e.head[2] + 0.006], rot, color: 0xd8cfbe });
    eb.flush({ K, bone: 'ear' + s, m: HM('ear' + s), label: 'wolf.ears' });
    // eyes: amber with a fey green rim, a faint glow by day and the tapetum's shine at night
    const hb = new C.Batch(K), ep = [sg * 0.045, 0.58, 0.342];
    // (the eye looks out to the side and a little forward; the pupil and the rim sit on its outer face)
    hb.add(new T.SphereGeometry(0.0075, Lq(8, 5, 4), Lq(6, 4, 3)), M.glow(0xd89a2a, 0.12, 2.2), { pos: ep, scale: [0.7, 0.75, 1] });
    if (lod === 0) {
      const out = [ep[0] + sg * 0.0045, ep[1], ep[2] + 0.0025];
      hb.add(new T.SphereGeometry(0.0032, 6, 4), M.horn(), { pos: out, scale: [0.5, 1, 1], color: 0x0c0a08 });
      hb.add(new T.TorusGeometry(0.0072, 0.0007, 3, 10), M.glow(0x6fd890, 0.08, 1.2), { pos: [ep[0] + sg * 0.003, ep[1], ep[2] + 0.001], rot: [0, sg * 1.05, 0], scale: [1, 0.85, 1] });
    }
    hb.flush({ K, bone: 'head', m: HM('head'), label: 'wolf.eyes' });
    K.light({ bone: 'head', pos: new T.Vector3(...ep).applyMatrix4(HM('head')).toArray(), color: 0xffb040, size: 0.05, day: 0.05, night: 0.6 });
  }
  const nb0 = new C.Batch(K);
  nb0.add(new T.SphereGeometry(0.012, Lq(10, 7, 5), Lq(8, 5, 3)), M.horn(), { pos: [0, 0.528, 0.466], scale: [1.25, 0.85, 0.8], color: 0x121012 });
  nb0.flush({ K, bone: 'head', m: HM('head'), label: 'wolf.nose' });
  if (lod === 0) {
    // teeth and tongue, seen when it bites or yawns
    const jb = new C.Batch(K), ub = new C.Batch(K);
    for (const s of [1, -1]) jb.add(new T.ConeGeometry(0.0035, 0.014, 4), M.bone(), { pos: [s * 0.014, 0.512, 0.425], color: 0xeee6d4 });
    jb.add(new T.BoxGeometry(0.02, 0.004, 0.07), M.skin(), { pos: [0, 0.512, 0.39], color: 0xa84a52 });
    jb.flush({ K, bone: 'jaw', m: HM('jaw'), label: 'wolf.mouth' });
    for (const s of [1, -1]) ub.add(new T.ConeGeometry(0.0035, 0.014, 4), M.bone(), { pos: [s * 0.014, 0.518, 0.445], rot: [PI, 0, 0], color: 0xeee6d4 });
    ub.flush({ K, bone: 'head', m: HM('head'), label: 'wolf.mouth' });
  }

  // ---- the coat's long hair (lock cards skinned with the body)
  // the ruff: layers round the throat and the lower sides of the neck and down the chest, standing out and down
  locks({ weights: W.neck, rings: NECK, around: [-PI - 0.15, 0.15], layers: Lq(2, 2, 1), length: (s) => 0.06 + 0.03 * (1 - s), lift: 0.5, droop: 0.4, rows: Lq(7, 5, 3), cols: Lq(8, 6, 4), color: pale, seed: 12 });
  locks({ weights: W.trunk, rings: TORSO, s: [0, 0.16], around: [-PI / 2 - 0.9, -PI / 2 + 0.9], layers: Lq(2, 2, 1), length: 0.055, lift: 0.35, droop: 0.6, rows: Lq(4, 3, 2), cols: Lq(5, 4, 2), color: pale, seed: 19 });
  // hackles: a row along the crest of the neck and over the withers
  locks({ weights: W.neck, rings: NECK, around: [PI / 2 - 0.35, PI / 2 + 0.35], layers: Lq(2, 1, 1), length: 0.045, lift: 0.45, droop: 0.1, rows: Lq(6, 4, 2), cols: Lq(3, 2, 1), color: coat, seed: 13 });
  if (lod < 2) {
    // cheek tufts behind the jaw
    locks({ weights: W.head, rings: HEAD, s: [0.08, 0.32], around: [-PI - 0.4, 0.4], layers: Lq(2, 1, 1), length: 0.032, lift: 0.55, droop: 0.25, rows: Lq(3, 2, 1), cols: Lq(8, 5, 3), color: pale, seed: 15 });
  }
  // the belly fringe
  locks({ weights: W.trunk, rings: TORSO, s: [0.12, 0.55], around: [-PI / 2 - 0.6, -PI / 2 + 0.6], layers: Lq(2, 1, 1), length: 0.045, lift: 0.2, droop: 0.8, rows: Lq(7, 4, 2), cols: Lq(4, 3, 2), color: pale, seed: 16 });
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1;
    // feathering behind the forearm, breeches on the back of the thigh
    locks({ weights: W['fore' + s], rings: foreRings(s), up: [0, 0, 1], s: [0.3, 0.6], around: [-PI / 2 - 0.8, -PI / 2 + 0.8], layers: Lq(2, 1, 1), length: 0.03, lift: 0.3, droop: 0.6, rows: Lq(4, 3, 2), cols: Lq(3, 2, 1), color: pale, seed: 60 + sg });
    locks({ weights: W['hind' + s], rings: hindRings(s), up: [0, 0, 1], s: [0.0, 0.42], around: [-PI / 2 - 1.0, -PI / 2 + 1.0], layers: Lq(2, 2, 1), length: 0.05, lift: 0.35, droop: 0.5, rows: Lq(6, 3, 2), cols: Lq(4, 3, 2), color: coat, seed: 70 + sg });
  }
  // the tail brush: locks all round its bones, longest in the middle, the tip dark
  locks({ weights: W.tail, path: TAILPTS, radius: (t) => 0.02 * (1 - t * 0.4), layers: Lq(3, 2, 1), length: (s) => 0.05 + 0.04 * Math.sin(PI * Math.min(1, s * 1.2)), lift: 0.4, droop: 0.2, rows: Lq(7, 5, 3), cols: Lq(6, 4, 2),
    color: (x, y, z) => C.col(K, z < -0.355 ? 0x24201e : y > 0.42 ? 0x4a4440 : 0x8a8276), seed: 17 });

  // ---- war paint in the owner's colour (matte earth pigment, following the body)
  const paint = M.dye('hide', [3, 3], 0.92), tor = C.ringPath(K, TORSO), headP = C.ringPath(K, HEAD);
  // a band painted on a surface through points (s, a) of its path, w half wide, lifted off the skin (into the coat's
  // shells where they grow, so the dye shows on the hair rather than under it)
  function band(path, pts, w, weights, label, lift = 0.003) {
    const pos = [], nor = [], uv = [], idx = [];
    pts.forEach(([s, a], i) => {
      const q = path.surf(s, a), nx = pts[Math.min(i + 1, pts.length - 1)], pv = pts[Math.max(i - 1, 0)];
      const d = path.surf(nx[0], nx[1]).p.sub(path.surf(pv[0], pv[1]).p).normalize(), side = new T.Vector3().crossVectors(q.n, d).normalize();
      for (const k of [-1, 1]) { const p = q.p.clone().addScaledVector(q.n, lift).addScaledVector(side, k * w); pos.push(p.x, p.y, p.z); nor.push(q.n.x, q.n.y, q.n.z); uv.push(k < 0 ? 0 : 1, i / pts.length); }
    });
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.userData.keepNormals = true;
    K.skin(g, paint, (i, x, y, z) => weights(x, y, z), { label: 'wolf.' + label, shadow: false });
  }
  const nA = Lq(14, 8, 5);
  // three chevrons over the loin, pointing forward, right across the back (0.04 wide: they read as bands from above)
  for (let c = 0; c < 3; c++) {
    const s0 = 0.5 + c * 0.075, pts = [];
    for (let i = 0; i <= nA; i++) { const a = PI / 2 + (i / nA * 2 - 1) * 1.25; pts.push([s0 + Math.abs(a - PI / 2) * 0.05, a]); }
    band(tor, pts, 0.016, W.trunk, 'paint', lod < 2 ? 0.016 : 0.003);
  }
  if (lod < 2) {
    // claw marks on each shoulder (three short strokes slanting down and back), a blaze down the face
    for (const sg of [1, -1]) for (let k = 0; k < 3; k++) {
      const pts = []; for (let i = 0; i <= 4; i++) { const u = i / 4; pts.push([0.17 + k * 0.035 + u * 0.06, (sg > 0 ? 0 : PI) + sg * (0.75 - u * 0.75)]); }
      band(tor, pts, 0.006, W.trunk, 'paint', 0.014);
    }
    const bl = []; for (let i = 0; i <= 6; i++) bl.push([0.18 + i / 6 * 0.6, PI / 2]);
    band(headP, bl, 0.007, W.head, 'paint');
  }
  // two bands of paint round the tail (too small to see at the farthest LOD)
  if (lod < 2) for (const t of [0.35, 0.55]) {
    const i0 = Math.floor(t * 4), k = t * 4 - i0, a = TAILPTS[i0], b = TAILPTS[i0 + 1], c = a.map((v, j) => v + (b[j] - v) * k);
    const g = new T.TorusGeometry(0.03 * (1 - t * 0.4), 0.007, 4, Lq(12, 8, 6)), dir = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir)); g.translate(...c);
    K.skin(g, paint, (i, x, y, z) => W.tail(x, y, z), { label: 'wolf.paint' });
  }

  // ---- the collar: braided bark round the base of the neck, a fey seed bead under the throat
  const cb = new C.Batch(K), cc = [0, 0.43, 0.165], braid = [], nb = Lq(18, 10, 8);
  for (let i = 0; i <= nb; i++) { const a = i / nb * TAU; braid.push([cc[0] + Math.cos(a) * 0.058, cc[1] + Math.sin(a) * 0.082, cc[2] + Math.sin(a) * 0.035]); }
  cb.add(C.sweep(K, braid, 0.008, { seg: Lq(5, 3, 3), steps: nb, rough: lod < 2 ? 0.35 : 0, cap: false }), M.bark('oak', [1, 4]), { color: 0x7a5a3c });
  if (lod < 2) cb.add(new T.SphereGeometry(0.011, Lq(10, 6, 4), Lq(8, 5, 3)), M.bead(0x9dffb0), { pos: [0, 0.355, 0.2] });
  cb.flush({ K, bone: 'neck0', m: HM('neck0'), label: 'wolf.collar' });
  K.light({ bone: 'neck0', pos: new T.Vector3(0, 0.355, 0.2).applyMatrix4(HM('neck0')).toArray(), color: 0x9dffb0, size: 0.06, day: 0.05, night: 0.7 });
  // two strips of team cloth on the rig's streamer bones (they trail and flutter with the run)
  const cloth = M.dye('cloth', [1, 3], 1);
  for (const s of ['L', 'R']) {
    const a = BONE['streamer' + s + '0'], b = BONE['streamer' + s + '1'];
    const g = C.strip(K, [a.head, a.tail, b.tail].map((p) => p.slice()), (t) => 0.014 * (1 - t * 0.35), { side: [s === 'L' ? 1 : -1, 0, 0], steps: Lq(6, 3, 2) });
    K.skin(g, cloth, (i, x, y, z) => { const p = [x, y, z], w0 = 1 / (segDist(p, a.head, a.tail) + 0.005) ** 2, w1 = 1 / (segDist(p, b.head, b.tail) + 0.005) ** 2; return { ['streamer' + s + '0']: w0, ['streamer' + s + '1']: w1 }; }, { label: 'wolf.streamers' });
  }
}

// ------------------------------------------------------------------ pose: the rig's, onto the bones
export function pose(Pz, clip, phase) {
  const c = CL[clip] || CL.idle;
  let ph = c.hold !== undefined ? c.hold : c.reverse ? 1 - phase : phase;
  const res = QUAD.pose(c.rig, ph, P, { seed: c.seed || 0 });
  for (const name in res) {
    const b = Pz.B[name], v = res[name]; if (!b) continue;
    if (v.t) { b.position.x += v.t[0]; b.position.y += v.t[1]; b.position.z += v.t[2]; }
    if (v.q) b.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
    if (v.s) { if (typeof v.s === 'number') b.scale.multiplyScalar(v.s); else b.scale.set(b.scale.x * v.s[0], b.scale.y * v.s[1], b.scale.z * v.s[2]); }
    // the turn in place's yaw belongs to the instance's facing (the engine turns it by clip.turn): keep the swing
    if (clip === 'turn_l' && name === 'root' && v.q) { const q = b.quaternion, n = Math.hypot(q.y, q.w) || 1; q.multiply(new Pz.K.THREE.Quaternion(0, -q.y / n, 0, q.w / n)); }
  }
}
