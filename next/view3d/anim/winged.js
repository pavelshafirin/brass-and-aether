// Winged creatures for the 3D view: rigs and motion for the Roc, the Dusk Owl, the Glimmerwing, the Elder Dragon and
// the Stinger Swarm. Plain data and pure functions, independent of the rendering engine (no three.js here), so the
// engine's model format can adopt them by sampling pose() into its bone textures.
//
// The contract (the same in crawler.js):
//   skeleton(p)               -> { bones: [{ name, parent, head: [x,y,z], tail: [x,y,z] }] } in the rest pose, parents
//                                before children. y up, the creature faces +z, its left is +x, units are map tiles,
//                                the origin is the ground under it. Every bone's rest frame is the model's own axes
//                                (no rest rotation): its bind matrix is a plain translation by -head.
//   pose(clip, phase, p, o)   -> { [bone]: { q: [x,y,z,w], t: [x,y,z] } }, each bone's local transform relative to its
//                                rest: local matrix = T(head - parent.head + t) * R(q). Bones left out are at rest.
//                                phase 0..1 runs once through the clip (CLIPS gives its length in seconds); a pure
//                                function: no clock, no state, no Math.random (seeded hashes only).
//   o (per-instance inputs, all optional): seed (integer: varies idles and the swarm), bank (radians, + rolls to the
//                                right, into a right turn), climb (-1..1: the vertical speed as a fraction of the flight
//                                speed; + climbs, - descends), speed (1 = cruise), look (radians: where the head
//                                turns, + to the left), alt (flying height: the body centre above the ground, tiles;
//                                the preset's own by default, from the lead's table: Swarm 3.0, Roc 3.3, Owl 3.4,
//                                Glimmerwing 3.5, Dragon 3.9. The root sits at alt - p.hip; an engine that lifts the
//                                model itself gives alt = p.hip so the root stays at 0).
//   CLIPS[rig][clip]          -> { dur (s), loop, hit? (phase at which a blow lands / a shot leaves), note }
//   PRESETS[kind]             -> proportions and timing; PRESETS[kind].rig names the rig. clipDur(clip, p) gives the
//                                length of a clip for a preset (wingbeats are tuned per kind).
//   stride(clip, p)           -> tiles travelled per cycle of a ground gait (only the landed dragon walks), else 0.
//   fk(skel, pose)            -> world transforms { [bone]: { p, q, tail } } (for checks and attachment points).
//
// Baking: the per-instance inputs bank and climb are continuous; an engine that bakes clips into textures should
// bake the airborne clips at bank -0.6 / 0 / +0.6 (and climb -1 / 0 / 1 if it wants) and blend between them.
//
// How the wings move (from the flight literature; see the notes in dev/anim_winged.js): the downstroke is the
// power stroke, longer than the upstroke (p.down of the beat), driven slightly forward with the hand pronated
// (leading edge down); the upstroke is quicker, with the elbow and wrist flexed so the hand sweeps back and the
// primaries part like slats to let the air through. The hand lags the arm, so at each reversal the wing bends along
// its span and the tip whips. The body rises on the downstroke and sinks on the upstroke, a little after it; the
// head is held level and steady by the neck; the tail fans and twists to steer and brake. Big wings beat slowly
// (wingbeat frequency falls with size), so the Roc and the Dragon beat about once a second and glide between bouts.
export const TAU = Math.PI * 2;
const PI = Math.PI;

// ---------------------------------------------------------------------------------------------------------------- numbers
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const sst = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const ramp = (v, a, b) => clamp((v - a) / (b - a));
export const fr = (v) => v - Math.floor(v);
// a smooth hump: 0 outside a..b, 1 in the middle
export const bump = (v, a, b) => v <= a || v >= b ? 0 : Math.sin(PI * (v - a) / (b - a));
// a smooth window: rises over a..b, holds, falls over c..d
export const win = (v, a, b, c, d) => sst((v - a) / (b - a)) * (1 - sst((v - c) / (d - c)));
export function hash(i, j = 0) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// smooth periodic noise in -1..1: n knots round the loop (so it loops seamlessly), cubic between them
export function lnoise(seed, ph, n = 4) {
  const x = fr(ph) * n, i = Math.floor(x), t = x - i, k = (j) => hash(seed, ((j % n) + n) % n) * 2 - 1;
  const a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2);
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}
// a curve through keys [[u, v], ...] (cubic Hermite with Catmull-Rom slopes, flat at the ends)
export function keys(u, k) {
  const n = k.length;
  if (u <= k[0][0]) return k[0][1];
  if (u >= k[n - 1][0]) return k[n - 1][1];
  let i = 0; while (u > k[i + 1][0]) i++;
  const [u0, v0] = k[i], [u1, v1] = k[i + 1], h = u1 - u0, x = (u - u0) / h;
  const tg = (j) => (j <= 0 || j >= n - 1) ? 0 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]);
  const t0 = tg(i) * h, t1 = tg(i + 1) * h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * t0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * t1;
}

// ---------------------------------------------------------------------------------------------------------------- rotations
export const QI = [0, 0, 0, 1];
export function qax(x, y, z, a) { const l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; }
export function qmul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
export const qm = (...qs) => qs.reduce((a, b) => qmul(a, b), QI);
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qrot(q, v) {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
export function qslerp(a, b, t) {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
  if (c < 0) { c = -c; bb = b.map((v) => -v); }
  if (c > 0.9995) { const r = a.map((v, i) => v + (bb[i] - v) * t), l = Math.hypot(...r); return r.map((v) => v / l); }
  const th = Math.acos(c), s = Math.sin(th), ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return a.map((v, i) => v * ka + bb[i] * kb);
}
export const qangle = (q) => 2 * Math.acos(Math.min(1, Math.abs(q[3])));
// the rotation whose columns are the given orthonormal axes
function qbasis(x, y, z) {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]; }
  const l = Math.hypot(...q); return q.map((v) => v / l);
}
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};
// the rotation taking a frame (dir d0, with n0 across it) onto (d, n)
function qframe(d0, n0, d, n) {
  const f = (d, n) => { d = v3.norm(d); let m = v3.sub(n, v3.mul(d, v3.dot(n, d))); if (v3.len(m) < 1e-6) m = Math.abs(d[1]) < 0.9 ? v3.cross(d, [0, 1, 0]) : v3.cross(d, [1, 0, 0]); m = v3.norm(m); return [d, m, v3.cross(d, m)]; };
  const [a0, b0, c0] = f(d0, n0), [a1, b1, c1] = f(d, n);
  return qmul(qbasis(a1, b1, c1), qinv(qbasis(a0, b0, c0)));
}
// Named turns, so the signs are said once. A creature faces +z, y up, its left is +x; s = +1 left side, -1 right.
export const R = {
  pitchUp: (a) => qax(1, 0, 0, -a),          // nose (+z) up
  yawL: (a) => qax(0, 1, 0, a),              // nose to the creature's left
  rollR: (a) => qax(0, 0, 1, a),             // left side up, right side down (a bank to the right)
  raise: (s, a) => qax(0, 0, 1, s * a),      // a limb pointing out sideways (+x on the left) lifts its tip
  back: (s, a) => qax(0, 1, 0, s * a),       // ... sweeps its tip back (toward -z)
  noseDn: (a) => qax(1, 0, 0, a),            // ... twists its leading edge (+z) down: pronation; - is supination
  fwd: (a) => qax(1, 0, 0, -a),              // a limb pointing down swings its tip forward
  out: (s, a) => qax(0, 0, 1, s * a),        // a limb pointing down swings its tip out to its side
  tailUp: (a) => qax(1, 0, 0, a),            // a bone pointing back (-z) lifts its tip
  tailL: (a) => qax(0, 1, 0, -a),            // a bone pointing back swings its tip to the left (+x)
  twist: (a) => qax(0, 0, 1, a),             // a bone along z rolls
};

// ---------------------------------------------------------------------------------------------------------------- posing
// A pose under construction: set() local transforms parent-first; world() gives a bone's world head and rotation from
// what is set so far (for inverse kinematics and for keeping a head level).
export function poser(skel) {
  const by = skel.by || (skel.by = Object.fromEntries(skel.bones.map((b) => [b.name, b])));
  const out = {};
  let W = {};
  const P = {
    out, by,
    has: (n) => !!by[n],
    set(n, q, t) { if (!by[n]) return; out[n] = { q: q || QI, t: t || [0, 0, 0] }; W = {}; },
    // compose onto what is set: the extra turn applies inside the bone's current local turn
    add(n, q, t) { if (!by[n]) return; const c = out[n] || { q: QI, t: [0, 0, 0] }; out[n] = { q: q ? qmul(c.q, q) : c.q, t: t ? v3.add(c.t, t) : c.t }; W = {}; },
    // a turn about the parent's axes, applied outside the bone's current local turn
    pre(n, q) { if (!by[n]) return; const c = out[n] || { q: QI, t: [0, 0, 0] }; out[n] = { q: qmul(q, c.q), t: c.t }; W = {}; },
    world(n) {
      if (W[n]) return W[n];
      const b = by[n], l = out[n] || { q: QI, t: [0, 0, 0] };
      let pq = QI, pp = [0, 0, 0], ph = [0, 0, 0];
      if (b.parent) { const pw = P.world(b.parent); pq = pw.q; pp = pw.p; ph = by[b.parent].head; }
      const p = v3.add(pp, qrot(pq, v3.add(v3.sub(b.head, ph), l.t))), q = qmul(pq, l.q);
      return (W[n] = { p, q, tail: v3.add(p, qrot(q, v3.sub(b.tail, b.head))) });
    },
    // turn a bone so its rest direction points along the world direction d, with its rest "across" vector n0 turned
    // toward the world vector n (n0, n: the normal of the plane a limb bends in)
    aim(name, d, n, n0) {
      const b = by[name], pq = b.parent ? P.world(b.parent).q : QI, d0 = v3.sub(b.tail, b.head);
      P.set(name, qmul(qinv(pq), qframe(d0, n0, d, n)), out[name] && out[name].t);
    },
    // keep a bone's world rotation at q (a head held level while the body heaves)
    hold(name, q) { const b = by[name], pq = b.parent ? P.world(b.parent).q : QI; P.set(name, qmul(qinv(pq), q), out[name] && out[name].t); },
  };
  return P;
}
// Two-bone inverse kinematics: bones a (upper) and b (lower) reach from a's head to the world point T, the middle
// joint bending toward the world direction pole. n0: the rest bend-plane normal of the chain.
export function ik2(P, a, b, T, pole, n0) {
  const A = P.world(a).p, ba = P.by[a], bb = P.by[b];
  const l1 = v3.len(v3.sub(ba.tail, ba.head)), l2 = v3.len(v3.sub(bb.tail, bb.head));
  let D = v3.sub(T, A), d = v3.len(D);
  const dm = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - 1e-4, d));
  const u = v3.norm(D);
  let v = v3.sub(pole, v3.mul(u, v3.dot(pole, u))); if (v3.len(v) < 1e-6) v = [0, 1, 0]; v = v3.norm(v);
  const x = (l1 * l1 - l2 * l2 + dm * dm) / (2 * dm), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const K = v3.add(A, v3.add(v3.mul(u, x), v3.mul(v, h))), n = v3.norm(v3.cross(u, v));
  P.aim(a, v3.sub(K, A), n, n0);
  P.aim(b, v3.sub(v3.add(A, v3.mul(u, dm)), K), n, n0);
  return { reach: d / (l1 + l2), short: Math.max(0, d - dm) };
}
// world transforms of every bone for a finished pose
export function fk(skel, pose) {
  const P = poser(skel);
  for (const n in pose) P.set(n, pose[n].q, pose[n].t);
  const o = {};
  for (const b of skel.bones) o[b.name] = P.world(b.name);
  return o;
}
// a list of bones built with mirrored left / right pairs
function Bones() {
  const bones = [];
  const B = (name, parent, head, tail) => { bones.push({ name, parent, head, tail }); };
  // a bone on both sides: name and parent get L / R (the parent only when it ends in "_"), x mirrored
  B.pair = (name, parent, head, tail) => {
    for (const [S, s] of [['L', 1], ['R', -1]]) B(name + S, parent && parent.endsWith('_') ? parent.slice(0, -1) + S : parent, [head[0] * s, head[1], head[2]], [tail[0] * s, tail[1], tail[2]]);
  };
  B.bones = bones;
  return B;
}
const SIDES = [['L', 1], ['R', -1]];

// ---------------------------------------------------------------------------------------------------------------- wingbeat
// The stroke: +1 at the top of the beat, -1 at the bottom. ph 0 is the top; the downstroke takes `down` of the beat.
// [beasts6] the depth of the lazy beats between a flier's bouts of full ones (a fraction of its amp): deep enough to
// read as beating from the game camera, so no airborne loop ever holds its wings still
const LAZY = 0.5;
export function stroke(ph, down) { ph = fr(ph); return ph < down ? Math.cos(PI * ph / down) : -Math.cos(PI * (ph - down) / (1 - down)); }
// how hard the wing is loaded (0..1, the middle of the downstroke) and how flexed (0..1, early in the upstroke)
export const downLoad = (ph, down) => { ph = fr(ph); return ph < down ? Math.sin(PI * ph / down) : 0; };
export const upFlex = (ph, down) => { ph = fr(ph); return ph < down ? 0 : Math.pow(Math.sin(PI * (ph - down) / (1 - down)), 0.8); };
function mixState(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const o = {};
  for (const n in a) o[n] = typeof a[n] === 'number' && typeof b[n] === 'number' ? a[n] + (b[n] - a[n]) * k : (k < 0.5 ? a[n] : b[n]);
  for (const n in b) if (!(n in o)) o[n] = b[n];
  return o;
}

// ================================================================================================================ BIRD
// The Roc and the Dusk Owl. A body pivoting at its centre, chest, two neck bones, head and lower beak; a tail on a
// base with its two outer feathers as bones (the fan); each wing an arm (hum), forearm (fore) and hand, five
// primaries from the hand (the "fingers" of a big bird's wingtip), two secondaries and a tertial along the trailing
// edge (they deflect under load and fold over each other); legs with a hidden thigh, the feathered shin, the bare
// tarsus, the front toes and the hind talon.
function birdSkeleton(p) {
  const B = Bones(), H = p.hip, L = p.body, bw = p.bodyW, hs = p.span / 2 - bw;
  const yS = H + p.bodyR * 0.45, zS = L * 0.16, hum = hs * p.arm[0], fore = hs * p.arm[1], hand = hs * p.arm[2], prim = hs * p.arm[3];
  B('root', null, [0, 0, 0], [0, 0.12, 0]);
  B('body', 'root', [0, H, 0], [0, H, L * 0.2]);
  B('chest', 'body', [0, H + 0.01, L * 0.12], [0, H + p.bodyR * 0.4, L * 0.38]);
  // (p.neckUp: how steeply the neck rises, 1 by default; a raptor in flight carries its head low, in line with the body)
  const nu = p.neckUp === undefined ? 1 : p.neckUp, nb = p.bodyR * (0.45 - 0.2 * (1 - nu));
  B('neck1', 'chest', [0, H + nb, L * 0.36], [0, H + nb + p.neck * 0.45 * nu, L * 0.36 + p.neck * 0.7]);
  const n1 = [0, H + nb + p.neck * 0.45 * nu, L * 0.36 + p.neck * 0.7], n2 = [0, n1[1] + p.neck * 0.35 * nu, n1[2] + p.neck * 0.55];
  B('neck2', 'neck1', n1, n2);
  B('head', 'neck2', n2, [0, n2[1] + 0.01, n2[2] + p.headL]);
  B('jaw', 'head', [0, n2[1] - p.headR * 0.25, n2[2] + p.headL * 0.45], [0, n2[1] - p.headR * 0.3, n2[2] + p.headL * 1.05]);
  const tb = [0, H + 0.01, -L * 0.42];
  B('tailBase', 'body', [0, H, -L * 0.28], tb);
  B('tail', 'tailBase', tb, [0, tb[1] + 0.01, tb[2] - p.tail]);
  B.pair('tailF', 'tailBase', tb, [p.tail * p.tailW, tb[1] + 0.01, tb[2] - p.tail * 0.92]);
  // the wing, spread flat at rest (mid-stroke), the arm bones along +x on the left
  const S = [bw, yS, zS], E = [bw + hum, yS, zS - hum * 0.05], Wr = [E[0] + fore, yS, E[2] + fore * 0.04], Tp = [Wr[0] + hand, yS, Wr[2]];
  B.pair('hum', 'body', S, E);
  B.pair('fore', 'hum_', E, Wr);
  B.pair('hand', 'fore_', Wr, Tp);
  p.fan.forEach((a, k) => {
    const h0 = v3.lerp(Wr, Tp, lerp(0.15, 1, k === 0 ? 1 : 1 - k / (p.fan.length - 1) * 0.85)), l = prim * p.primL[k];
    B.pair('prim' + k, 'hand_', h0, [h0[0] + Math.cos(a) * l, yS, h0[2] + Math.sin(a) * l]);
  });
  const ch = p.chord;
  B.pair('sec0', 'fore_', v3.lerp(E, Wr, 0.72), v3.add(v3.lerp(E, Wr, 0.72), [0.01, 0, -ch * 0.95]));
  B.pair('sec1', 'fore_', v3.lerp(E, Wr, 0.2), v3.add(v3.lerp(E, Wr, 0.2), [0, 0, -ch]));
  // the alula (the bastard wing on the thumb): raised as a slat in the flare, to land and to strike
  B.pair('alula', 'hand_', Wr, [Wr[0] + hand * 0.45, yS + 0.01, Wr[2] + 0.04]);
  B.pair('tert', 'hum_', v3.lerp(S, E, 0.55), v3.add(v3.lerp(S, E, 0.55), [-0.02, 0, -ch * 0.9]));
  // legs: standing straight under the hips at rest
  const lx = p.bodyW * 0.45, lg = p.leg;
  const hip = [lx, H - p.bodyR * 0.2, -L * 0.02], knee = [lx, H - p.bodyR * 0.65, L * 0.08], ank = [lx, lg[2] + 0.02, -L * 0.03], ft = [lx, 0.025, L * 0.0];
  B.pair('thigh', 'body', hip, knee);
  B.pair('shin', 'thigh_', knee, ank);
  B.pair('tars', 'shin_', ank, ft);
  B.pair('toe', 'tars_', ft, [lx * 1.1, 0.01, ft[2] + lg[3]]);
  B.pair('hallux', 'tars_', ft, [lx * 0.95, 0.01, ft[2] - lg[3] * 0.55]);
  // the Dusk Owl's panniers, slung close under the belly on short straps (they swing late)
  if (p.panniers) B.pair('pan', 'body', [p.bodyR * 0.55, H - p.bodyR * 0.7, -L * 0.12], [p.bodyR * 0.55, H - p.bodyR * 0.7 - 0.2, -L * 0.12]);
  // (p.lid: each pannier's cover on a hinge along the basket's outer top edge, { x, y, z }; turned by st.lid)
  if (p.panniers && p.lid) B.pair('lid', 'pan_', [p.lid.x, p.lid.y, p.lid.z], [p.lid.x, p.lid.y, p.lid.z + 0.1]);
  return { bones: B.bones, rig: 'bird' };
}

// one wing's state (all angles in radians): elev (shoulder, + up), sweep (+ back), twist (shoulder, + leading edge
// down), lagE / lagW (extra lift at elbow and wrist: the span bending), tip (hand twist), flex (upstroke fold 0..1),
// fold (folded at rest 0..1), spread (primaries fanned 0..1), curl (primary tips up), slot (primaries twisted apart),
// trail (trailing edge up)
const W0 = { elev: 0, sweep: 0, twist: 0, lagE: 0, lagW: 0, tip: 0, flex: 0, fold: 0, spread: 1, curl: 0, slot: 0, trail: 0 };
function birdFlapWing(ph, p, amp = p.amp, mid = p.mid, k = {}) {
  const d = k.down || p.down, st = stroke(ph, d), stE = stroke(ph - p.lag[0], d), stW = stroke(ph - p.lag[1], d);
  // ([beasts8] a shallow beat folds the wing in its upstroke only as far as its depth asks: the lazy beats between bouts
  // (LAZY) folded the hand right back at half the stroke, so a hovering bird spent most of its time in the full fold,
  // the hand and its primaries turned back under the arm like a piece apart from the wing (owner: "owl wing flap got
  // messed up, it detaches from it some times"))
  const dl = downLoad(ph, d), ux = upFlex(ph + 0.03, d), fl = (k.flex === undefined ? p.flex : k.flex) * Math.min(1, amp / p.amp);
  return {
    elev: mid + amp * st, lagE: amp * 0.55 * (stE - st), lagW: amp * 0.8 * (stW - stE),
    sweep: -(k.fwd === undefined ? p.fwd : k.fwd) * dl + (0.12 - (p.upFwd || 0)) * fl * ux, twist: 0.06 * dl - 0.04 * ux,
    tip: p.pron * dl - p.sup * ux, flex: fl * ux, fold: 0,
    spread: 0.78 + 0.22 * ux - 0.12 * dl, curl: 0.2 * dl - 0.14 * ux, slot: ux, trail: 0.16 * dl - 0.1 * ux,
  };
}
function birdGlideWing(p, k = {}) {
  return Object.assign({}, W0, { elev: p.glideMid, sweep: k.sweep || 0.04, flex: k.flex === undefined ? 0.1 : k.flex, tip: -0.03, spread: 1, curl: 0.2, slot: 0.35, trail: 0.06 });
}
function birdFoldWing() { return Object.assign({}, W0, { fold: 1, spread: 0 }); }

function applyBirdWing(P, p, s, w) {
  const S = s > 0 ? 'L' : 'R', f = clamp(w.fold), x = w.flex, open = 1 - f;
  P.set('hum' + S, qm(R.raise(s, w.elev - 0.32 * f), R.back(s, w.sweep + 0.22 * x + 1.5 * f), R.noseDn(w.twist - 1.35 * f)));
  P.set('fore' + S, qm(R.raise(s, w.lagE * open), R.back(s, -(1.15 * x + 2.75 * f))));
  P.set('hand' + S, qm(R.raise(s, w.lagW * open + 0.05 * x), R.back(s, 1.7 * x + 2.85 * f), R.noseDn(w.tip * open)));
  const n = p.fan.length, sp = clamp(w.spread) * open;
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1), close = (p.fan[0] - p.fan[k]) * (1 - sp);
    P.set('prim' + k + S, qm(R.raise(s, w.curl * (1 - 0.6 * u) * open + 0.05 * (k % 2 ? 1 : -1) * w.slot * open), R.back(s, -close), R.noseDn(w.slot * (0.12 + 0.28 * (1 - u)) * open)));
  }
  P.set('alula' + S, qm(R.raise(s, (0.25 * Math.max(0, -w.tip) + 0.1 * w.slot) * open), R.back(s, -0.5 * Math.max(0, -w.tip) * open)));
  P.set('sec0' + S, qm(R.tailUp(w.trail * open), R.back(s, 1.45 * f + 0.35 * x)));
  P.set('sec1' + S, qm(R.tailUp(w.trail * 0.8 * open), R.back(s, 1.5 * f + 0.25 * x)));
  P.set('tert' + S, qm(R.tailUp(w.trail * 0.5 * open), R.back(s, -1.35 * f)));
}

// A whole-body state, turned into bone transforms by applyBird. alt: height of the body's centre above its standing
// height; bob, pitch (+ nose up), roll (+ right side down), yaw (+ left); tail: up, fan (0 closed .. 1 wide), twist,
// yawT; legs: tuck (0 standing .. 1 tucked in flight), reach (legs thrust forward 0..1), grip (toes clenched 0..1),
// stand (feet planted on the ground by IK, 0..1, with crouch lowering the body); head: hy / hp / hr (where the head
// looks, relative to the course: yaw, pitch, roll) and stab (how level the head is held against the body, 0..1);
// beak (open 0..1); wL, wR: the wings.
const BODY0 = { alt: 0, bob: 0, fx: 0, fz: 0, pitch: 0, roll: 0, yaw: 0, tailUp: 0, fan: 0.3, tailTwist: 0, tailYaw: 0, tuck: 1, reach: 0, grip: 1,
  stand: 0, crouch: 0, hy: 0, hp: 0, hr: 0, stab: 1, beak: 0, limp: 0 };
function applyBird(P, p, st, o) {
  const alt = st.alt, bank = ((o.bank || 0) + (st.bankK || 0)) * (1 - st.stand), climb = (o.climb || 0) * (1 - st.stand);
  P.set('root', QI, [st.fx || 0, alt, st.fz || 0]);
  const pitch = st.pitch + climb * 0.35, roll = st.roll + bank;
  // the body: a yaw into the turn as it banks, then pitch, then roll
  const bq = qm(R.yawL(st.yaw - bank * 0.12), R.pitchUp(pitch), R.rollR(roll));
  P.set('body', bq, [0, st.bob - st.crouch * p.hip * 0.35, 0]);
  P.set('chest', R.pitchUp(-0.04 * st.bob / (p.bob || 0.03)));
  // the tail: lifts, fans and twists to steer (into the turn) and to brake
  P.set('tailBase', qm(R.tailUp(st.tailUp * 0.5), R.tailL(st.tailYaw * 0.5)));
  P.set('tail', qm(R.tailUp(st.tailUp * 0.5 + bank * 0), R.twist(st.tailTwist - bank * 0.5)));
  for (const [S, s] of SIDES) P.set('tailF' + S, qm(R.tailL(s * (st.fan - 0.3) * 0.55), R.twist(st.tailTwist - bank * 0.5)));
  // the neck carries the head level: each neck bone takes part of the body's pitch back, and the head is then held
  // at the world attitude it wants (looking along the course, level), so the body heaves and rolls under a steady head
  const limp = st.limp || 0;
  P.set('neck1', qm(R.pitchUp(-pitch * 0.3 * st.stab + st.hp * 0.25), R.yawL(st.hy * 0.35)), [0, -st.bob * 0.55 * st.stab, 0]);
  P.set('neck2', qm(R.pitchUp(-pitch * 0.3 * st.stab + st.hp * 0.25 - limp * 0.6), R.yawL(st.hy * 0.35)));
  // (p.headDown: the head carried looking ahead and a little down, as a hunting raptor's is)
  const yawW = st.yaw - bank * 0.12 + st.hy, want = qm(R.yawL(yawW + bank * 0.35), R.pitchUp(st.hp - (p.headDown || 0) * (1 - st.stand)), R.rollR(st.hr));
  const free = qmul(P.world('neck2').q, qm(R.yawL(st.hy * 0.3), R.pitchUp(st.hp * 0.5)));
  P.hold('head', qslerp(free, want, st.stab * (1 - limp)));
  P.set('jaw', R.pitchUp(-st.beak * 0.5));
  // wings
  applyBirdWing(P, p, 1, st.wL);
  applyBirdWing(P, p, -1, st.wR);
  applyPanniers(P, st);
  // legs: tucked back under the tail coverts in flight, thrust forward to land or strike, or planted by IK
  for (const [S, s] of SIDES) {
    const tk = st.tuck * (1 - st.stand), rc = st.reach;
    const TK = p.tuckK || [0.35, 0.55, 0.6], RK = p.reachK || [0.9, 0.35, 0.4];
    P.set('thigh' + S, qm(R.fwd(-TK[0] * tk + RK[0] * rc), R.out(s, 0.08 * rc)));
    P.set('shin' + S, R.fwd(-TK[1] * tk + RK[1] * rc));
    P.set('tars' + S, R.fwd(-TK[2] * tk + RK[2] * rc - 0.25 * limp));
    if (st.stand > 0) {
      const bh = P.by['thigh' + S].head, foot = [bh[0] * 1.05 + (st.footX || 0) * s, 0.025, (st.footZ || 0) + (S === 'L' ? st.stepL || 0 : st.stepR || 0)];
      const T = v3.add(foot, [0, P.by['tars' + S].head[1] - 0.025, 0]);
      // (a bird stands on its toes: the joint we see bend backward is the ankle; the knee hides in the body)
      const sh = P.world('shin' + S).p, A = P.world('thigh' + S).p;
      void A; void sh;
      const T2 = v3.lerp(P.world('tars' + S).tail, foot, st.stand);
      ik2(P, 'shin' + S, 'tars' + S, T2, qrot(P.world('body').q, [0, 0, -1]), [1, 0, 0]);
      void T;
    }
    const g = st.grip;
    // toes: flat on the ground when standing (held level), clenched in flight, spread wide to land or strike
    if (st.stand > 0.5) { P.hold('toe' + S, R.yawL(0)); P.hold('hallux' + S, R.yawL(0)); }
    else { P.set('toe' + S, R.fwd(-1.1 * g + 0.5 * (1 - g) * rc)); P.set('hallux' + S, R.fwd(1.0 * g - 0.3 * (1 - g))); }
  }
}

// the panniers hang plumb and lag: they swing against the body's pitch and roll, and against the bob
// (st.panTip: the baskets rolled outward to pour, 0..1; st.lid: the covers turned on their hinges, + opens a closed
// cover outward and down, - closes an open one; the model draws the closed cover and the open one as the same cover
// at the two ends of that turn, so a clip that opens or closes ends where the other variant begins)
function applyPanniers(P, st) {
  if (!P.has('panL')) return;
  const bq = P.world('body').q;
  for (const [S, s] of SIDES) {
    const want = qm(R.rollR(0.25 * (st.roll || 0)), R.pitchUp(0.3 * (st.pitch || 0)), R.rollR(-s * 0.75 * (st.panTip || 0)));
    // (a basket swings a third of the way from hanging toward the body's own turn; when the body turns far over, as in
    // a tumbling death, it goes with the body entirely, so the shorter way between the two never flips sides mid-fall)
    const dq = Math.abs(want[0] * bq[0] + want[1] * bq[1] + want[2] * bq[2] + want[3] * bq[3]), ang = 2 * Math.acos(Math.min(1, dq));
    P.hold('pan' + S, qslerp(want, bq, 0.35 + 0.65 * sst(clamp((ang - 1.0) / 1.0)))); P.add('pan' + S, R.fwd(-2.5 * (st.bob || 0)));
    if (P.has('lid' + S)) P.set('lid' + S, R.rollR(-s * LID_OPEN * (st.lid || 0)));
  }
}
export const LID_OPEN = Math.PI + 1.25;   // radians from a cover lying shut to one hanging open down the basket's side
// the stoop's three parts, seconds
const SP = { entry: 0.5, fall: 1.4, out: 1.6 };
const stoopT = (p) => p.stoopT || SP, pullHit = (p) => (p.strike ? p.strike.hit : CLIPS.bird.pullOut.hit);
// The strike at the end of a stoop for presets with p.strike (the Roc): out of the dive the wings snap open spread
// wide and braking (swept forward and twisted up, but held low enough to stay spread from above, not raised edge-on),
// the tail fans and drops, the body swings up nearly upright, the head looks down at its feet (p.strike.look) and the
// legs throw forward so the yellow feet lead the head from above: the strike itself
// in under a tenth of the whole clip (from SK.at to SK.hit), the talons opened just before and clenched through the
// target. Follow-through: the legs swing on past and the body overshoots nose-up, then settles; two hard beats climb
// away and the legs tuck.
function birdStrike(st, k, p, o, ALT, flap) {
  const SK = p.strike, hit = SK.hit, a0 = SK.at;
  const brake = keys(k, [[0, 0], [0.07, 0.85], [hit, 1], [hit + 0.12, 0.9], [hit + 0.3, 0.4], [0.62, 0]]);
  const beatK = clamp((k - 0.52) / 0.48), bph = fr(beatK * 2), fl = flap(bph, p.amp * 1.05, p.mid + 0.18);
  const stoop = Object.assign({}, W0, { elev: 0.12, sweep: 0.55, flex: 0.85, fold: 0.18, spread: 0 }, p.diveWing || {});
  const fla = Object.assign({}, W0, { elev: SK.elev, sweep: -0.38, twist: -0.32, tip: -0.3, flex: 0.0, spread: 1, curl: 0.4, slot: 0.8, trail: 0.3 });
  let w = mixState(stoop, fla, sst(k / 0.07));
  // (a beat of the braking wings through the rake: a short downstroke as the feet hit)
  w = Object.assign({}, w, { elev: w.elev - 0.25 * bump(k, hit - 0.06, hit + 0.12) });
  w = mixState(w, fl, sst((k - 0.5) / 0.1));
  st.wL = w; st.wR = Object.assign({}, w);
  st.reach = keys(k, [[0, 0], [a0, 0.12], [hit - 0.015, 1.05], [hit + 0.05, 1.3], [hit + 0.16, 0.85], [hit + 0.34, 0.1], [0.75, 0]]);
  st.tuck = keys(k, [[0, 1], [a0 - 0.04, 1], [a0 + 0.04, 0], [hit + 0.25, 0], [hit + 0.45, 1], [1, 1]]);
  st.grip = keys(k, [[0, 1], [a0, 1], [a0 + 0.04, 0], [hit - 0.005, 0], [hit + 0.02, 1], [1, 1]]);
  st.pitch = keys(k, [[0, -0.6], [0.1, -0.05], [a0, 0.35], [hit, SK.pitch], [hit + 0.08, SK.pitch + 0.2], [hit + 0.22, SK.pitch - 0.1], [0.6, 0.15], [0.8, 0.05], [1, 0]])
    + ramp(k, 0.52, 0.62) * 0.035 * stroke(bph - 0.22, p.down);
  st.fan = 0.2 + 0.8 * brake; st.tailUp = -0.5 * brake; st.hp = (SK.look || -0.55) * brake; st.beak = bump(k, hit - 0.05, hit + 0.3) * 0.7;
  st.bob = -p.bob * ramp(k, 0.52, 0.62) * stroke(bph - 0.06, p.down);
  st.alt = lerp((o.low === undefined ? p.low : o.low) - p.hip, ALT, sst(ramp(k, hit + 0.05, 1)));
  return st;
}
// Idle fidgets while circling (p.fidgets), laid over the idle loop at three moments (t: seconds into the loop): a
// rousing shake (the body shivers, the tail wags, the wings flick), a stretch of the talons (the legs let down, the toes
// opened and clenched twice), and a call (the head raised, the beak opened twice). The idle clip is baked once per
// kind, so each instance shows them at its own moments only through its own phase in the loop.
function birdFidgets(st, t, p) {
  const D = clipDur('idle', p), at = (f) => f * D;
  // the rouse: a big slow shake (1.4 s, about 3 a second) that rolls the body, wags the fanned tail, flicks the wings
  // open and shut and lets the bird drop a little, so the outline visibly ruffles from the game camera
  const t0 = at(0.12), sh = bump(t, t0, t0 + 1.4), wob = Math.sin((t - t0) * TAU * 3.2) * sh;
  st.roll += 0.5 * wob; st.tailYaw += 0.9 * wob; st.fan += 0.6 * sh; st.hr += -0.4 * wob; st.alt -= 0.12 * sh; st.pitch += 0.12 * sh;
  for (const [w, sd] of [[st.wL, 1], [st.wR, -1]]) { w.elev += 0.35 * sh * (0.4 + 0.6 * sd * wob); w.flex = Math.max(w.flex, 0.45 * sh * Math.abs(wob)); w.curl += 0.4 * sh; w.slot += 0.6 * sh; }
  // the talon stretch: the legs let down, the toes opened and clenched twice
  const ta = ramp(t, at(0.45), at(0.45) + 0.3) * (1 - ramp(t, at(0.45) + 1.3, at(0.45) + 1.7)), tg = t - at(0.45);
  st.tuck = Math.min(st.tuck, 1 - ta); st.reach = Math.max(st.reach, 0.6 * ta); st.grip = ta > 0 ? 0.5 + 0.5 * Math.cos(clamp(tg / 1.2) * TAU * 2) : st.grip;
  // the call: the head thrown right back, the beak wide, held half a second, then a second shorter cry
  const c0 = at(0.78), hb = keys(t - c0, [[0, 0], [0.3, 1], [0.95, 1], [1.2, 0.6], [1.5, 0.9], [1.8, 0]]), bk = keys(t - c0, [[0, 0], [0.3, 0], [0.4, 1], [0.9, 1], [1.05, 0], [1.3, 0], [1.4, 0.9], [1.6, 0]]);
  st.hp += 0.9 * hb; st.stab = Math.min(st.stab, 1 - 0.5 * hb); st.beak = Math.max(st.beak, bk); st.pitch += 0.1 * hb;
}
// the bird's clips as body states
function birdState(clip, ph, p, o) {
  // (alt: the body centre's height above the ground; the root carries the creature, so it rises by alt - hip)
  const st = Object.assign({}, BODY0), seed = o.seed || 0, ALT = (o.alt === undefined ? p.alt : o.alt) - p.hip, sp = o.speed === undefined ? 1 : o.speed;
  st.alt = ALT;
  const flap = (bph, amp, mid, k) => { const w = birdFlapWing(bph, p, amp, mid, k); return w; };
  const TC = p.tailCounter === undefined ? 0.1 : p.tailCounter;
  const bodyBeat = (bph, B) => { st.bob = -B * stroke(bph - 0.06, p.down); st.pitch += 0.035 * stroke(bph - 0.22, p.down); st.tailUp += TC * stroke(bph - 0.3, p.down); };
  const look = (n, a) => { st.hy = (o.look || 0) + a * lnoise(seed + 11, ph, n); st.hp = 0.12 * a * lnoise(seed + 12, ph, n); };
  switch (clip) {
    case 'flap': {
      // steady flapping flight (climbing, or the owl's quiet rowing); the beat deepens and quickens a little with
      // the climb and with slow speed
      const bph = fr(ph * p.flapBeats), amp = p.amp * (1 + 0.15 * clamp(o.climb || 0, 0, 1) + 0.2 * clamp(1 - sp, 0, 1));
      st.wL = flap(bph, amp); st.wR = flap(bph, amp);
      bodyBeat(bph, p.bob); st.tuck = 1; st.fan = 0.25; look(3, 0.15);
      break;
    }
    case 'glide': case 'bank': {
      // wings held, fingers spread and upturned; small corrections, the tail working, the head scanning. bank: the
      // banked turn (o.bank, + to the right; 0.5 by default): the inner wing a little flexed, the tail twisted
      const b = clip === 'bank' ? (o.bank === undefined ? 0.5 : 0) : 0;
      if (b) o = Object.assign({}, o, { bank: p.bankMax || 0.5 });
      const bk = o.bank || 0, n = 3;
      // (the bank clip's own bank reaches applyBird through the state: o here is a local copy)
      if (b) st.bankK = bk;
      st.wL = birdGlideWing(p, { flex: 0.1 + clamp(bk, 0, 1) * 0.15 }); st.wR = birdGlideWing(p, { flex: 0.1 + clamp(-bk, 0, 1) * 0.15 });
      for (const [w, s] of [[st.wL, 1], [st.wR, -1]]) { w.elev += 0.03 * lnoise(seed + (s > 0 ? 1 : 2), ph, n * 2); w.tip += 0.03 * lnoise(seed + (s > 0 ? 3 : 4), ph, n * 2); w.curl += 0.05 * lnoise(seed + 9, ph, 4 * n); }
      st.roll = 0.05 * lnoise(seed + 5, ph, n); st.pitch = 0.02 * lnoise(seed + 6, ph, n); st.bob = 0.02 * lnoise(seed + 7, ph, n);
      if (p.breath) { const br = Math.sin(ph * TAU * 6); st.bob += p.breath * br; st.pitch += p.breath * 0.6 * br; st.tailUp += p.breath * 2 * br; }
      st.fan = 0.45 + 0.2 * Math.abs(bk) + 0.1 * lnoise(seed + 8, ph, n); st.tailTwist = 0.1 * lnoise(seed + 10, ph, n);
      look(3, 0.35); st.hy += bk * -0.35;
      break;
    }
    case 'cruise': case 'idle': {
      // the travelling clip: a bout of full beats, then lazy shallow ones (idle: slower, fewer full beats, the head
      // busier). [beasts6] The wings never stop in the air: the 'glide' between bouts was held wings, and a bird hovering
      // over one spot (the engine plays this clip whenever it is airborne, moving or not) looked to stop beating at
      // random (owner, 30 Dec); now the bout ebbs into a beat of LAZY times the depth and swells again
      const beats = clip === 'idle' ? p.idleBeats : p.cruiseBeats, n = p[clip === 'idle' ? 'idleLen' : 'cruiseLen'], x = ph * n;
      const fl = flap(fr(x), p.amp * (clip === 'idle' ? 0.85 : 1)), gl = flap(fr(x), p.amp * LAZY, p.glideMid);
      // glide in after the last downstroke, rise into the first upstroke again before the loop closes
      const g = x < beats - 0.5 ? 0 : x < beats ? sst((x - beats + 0.5) / 0.5) : x < n - 0.45 ? 1 : 1 - sst((x - n + 0.45) / 0.45);
      st.wL = mixState(fl, gl, g); st.wR = mixState(fl, gl, g);
      for (const [w, s] of [[st.wL, 1], [st.wR, -1]]) w.elev += 0.025 * g * lnoise(seed + (s > 0 ? 1 : 2), ph, 2 * n);
      st.bob = (1 - 0.6 * g) * -p.bob * stroke(x - 0.06, p.down) + g * 0.015 * lnoise(seed + 3, ph, n);
      st.pitch = (1 - 0.6 * g) * 0.035 * stroke(x - 0.22, p.down);
      st.roll = 0.05 * lnoise(seed + 4, ph, Math.max(2, Math.round(n / 2)));
      st.fan = 0.25 + 0.2 * g; st.tailTwist = 0.08 * lnoise(seed + 5, ph, n); st.tailUp = (1 - g) * TC * stroke(x - 0.3, p.down);
      look(Math.max(2, Math.round(n / 1.5)), clip === 'idle' ? p.lookAmp : p.lookAmp * 0.4);
      if (clip === 'idle') {
        // idle in the air is a slow circling glide over the spot (a big bird never hangs still): whole laps round a
        // circle of p.idleR, banked into it, the head looking in toward the centre
        const a = ph * TAU * p.idleLaps, r = p.idleR;
        st.fx = -r * Math.cos(a); st.fz = r * Math.sin(a); st.yaw = a; st.roll += -0.32; st.hy += 0.35;
        st.tailTwist += 0.12;
        if (p.fidgets) birdFidgets(st, ph * clipDur('idle', p), p);
      }
      break;
    }
    case 'load': case 'unload': {
      // taking on or setting down a load (a transport's panniers): a hover over the spot, beats slowed to the owl's
      // deep silent stroke, the head bent down to watch. unload: the covers swing open, the baskets roll out to pour,
      // and back level (the covers left open: the empty variant's); load: the open covers swing shut at the end
      const bph = fr(ph * 3), w = flap(bph, p.amp * 1.1, p.mid + 0.08, { down: 0.55, fwd: 0.5, flex: 0.9 });
      w.tip -= 0.3 * upFlex(bph, 0.55);
      st.wL = w; st.wR = Object.assign({}, w);
      st.pitch = 0.55 * p.hoverPitch; st.bob = -p.bob * 1.4 * stroke(bph - 0.08, 0.55);
      st.fan = 0.9; st.tailUp = -0.35; st.tuck = 0.5; st.reach = 0.2; st.grip = 0.6;
      st.hp = -0.55 * sst(ramp(ph, 0, 0.15)) * (1 - sst(ramp(ph, 0.85, 1))); st.hy = 0.35 * Math.sin(ph * TAU);
      if (clip === 'unload') { st.lid = sst(ramp(ph, 0.08, 0.3)); st.panTip = sst(ramp(ph, 0.35, 0.5)) * (1 - sst(ramp(ph, 0.65, 0.82))); }
      else st.lid = -sst(ramp(ph, 0.7, 0.92));
      break;
    }
    case 'hover': {
      // hovering is hard work for a big bird: the body nearly upright, a deep fast beat swung fore and aft (the
      // stroke plane close to level), the backstroke flicked through with the wing folded, the tail fanned and
      // pressed down, the legs let down and forward; the head held level by a deeply bent neck
      const bph = fr(ph * p.hoverBeats), up = p.hoverPitch;
      const w = flap(bph, p.amp * 1.25, p.mid + 0.1, { down: 0.55, fwd: 0.55, flex: 0.9 });
      w.tip -= 0.35 * upFlex(bph, 0.55); w.sweep += 0.25 * stroke(bph - 0.25, 0.55);
      st.wL = w; st.wR = Object.assign({}, w);
      st.pitch = up + 0.06 * stroke(bph - 0.2, 0.55); st.bob = -p.bob * 1.6 * stroke(bph - 0.08, 0.55);
      st.fan = 1; st.tailUp = -0.45; st.tuck = 0.35; st.reach = 0.35; st.grip = 0.4; look(3, p.lookAmp * 0.6);
      break;
    }
    case 'dive': {
      // the stoop: the wings half folded and swept back into a long narrow shape (cupped, the wrists out ahead),
      // the tail closed, the head stretched forward; small fast trims as the air tears past. The engine carries the
      // descent; the pose pitches with o.climb (give about -1 in the stoop)
      const tr = (k) => lnoise(seed + k, ph, 12) * 0.03;
      const w = Object.assign({}, W0, { elev: 0.12, sweep: 0.55, twist: 0.05, flex: 0.85, fold: 0.18, spread: 0.0, curl: 0.05, trail: -0.05 }, p.diveWing || {});
      st.wL = Object.assign({}, w, { elev: w.elev + tr(1), tip: tr(2) }); st.wR = Object.assign({}, w, { elev: w.elev + tr(3), tip: tr(4) });
      st.pitch = -0.35 + tr(5); st.roll = tr(6) * 1.5; st.fan = 0; st.tailUp = 0.05; st.tuck = 1; st.grip = 1; st.hp = -0.1;
      break;
    }
    case 'attack': {
      // a talon strike on an aircraft, looping at the cooldown: two beats of flight with the strike laid over them.
      // Anticipation (the wings flare up and forward, the body rears, the legs come forward), the rake at
      // CLIPS.bird.attack.at (talons thrown open just before, clenched through the target), recovery into the beat
      const hit = CLIPS.bird.attack.at, k = ph, bph = fr(k * 2);
      const fl = flap(bph, p.amp * 1.1);
      const flare = keys(k, [[0, 0], [hit - 0.16, 0.9], [hit, 1], [hit + 0.12, 0.4], [0.6, 0], [1, 0]]);
      const fla = Object.assign({}, W0, { elev: 0.6, sweep: -0.35, twist: -0.25, tip: -0.35, flex: 0.05, spread: 1, curl: 0.35, slot: 0.6, trail: 0.2 });
      st.wL = mixState(fl, fla, flare); st.wR = mixState(fl, fla, flare);
      st.reach = keys(k, [[0, 0], [hit - 0.12, 0.8], [hit - 0.02, 1], [hit + 0.1, 0.2], [hit + 0.28, 0], [1, 0]]);
      if (p.strike) {
        // (p.strike, L5: the wind-up over a fifth of the loop, the throw of the feet in about a twentieth, and a
        // follow-through that swings the legs past and the body over nose-up before it settles)
        const fl2 = keys(k, [[0, 0], [hit - 0.28, 0.1], [hit - 0.06, 0.95], [hit, 1], [hit + 0.1, 0.55], [0.62, 0], [1, 0]]);
        const fla2 = Object.assign({}, fla, { elev: p.strike.elev, sweep: -0.38, twist: -0.32 });
        st.wL = mixState(fl, fla2, fl2); st.wR = mixState(fl, fla2, fl2);
        st.reach = keys(k, [[0, 0], [hit - 0.07, 0.15], [hit - 0.01, 1.05], [hit + 0.04, 1.25], [hit + 0.15, 0.6], [hit + 0.3, 0], [1, 0]]);
        st.tuck = keys(k, [[0, 1], [hit - 0.1, 1], [hit - 0.06, 0], [hit + 0.25, 0], [hit + 0.42, 1], [1, 1]]);
        st.grip = keys(k, [[0, 1], [hit - 0.07, 1], [hit - 0.04, 0], [hit - 0.005, 0], [hit + 0.02, 1], [1, 1]]);
        st.pitch = keys(k, [[0, 0], [hit - 0.28, 0.1], [hit - 0.06, 0.6], [hit, p.strike.pitch * 0.75], [hit + 0.07, p.strike.pitch * 0.9], [hit + 0.2, 0.35], [0.7, 0.05], [1, 0]]) + (1 - fl2) * 0.035 * stroke(bph - 0.22, p.down);
        st.bob = (1 - fl2) * -p.bob * stroke(bph - 0.06, p.down);
        st.fan = 0.25 + 0.75 * fl2; st.tailUp = -0.45 * fl2; st.hp = (p.strike.look || -0.45) * 0.8 * fl2; st.beak = bump(k, hit - 0.05, hit + 0.3) * 0.7;
        break;
      }
      st.tuck = 1 - keys(k, [[0, 0], [hit - 0.15, 1], [hit + 0.2, 1], [hit + 0.4, 0], [1, 0]]);
      st.grip = 1 - keys(k, [[0, 0], [hit - 0.12, 1], [hit - 0.01, 1], [hit + 0.03, 0], [1, 0]]);
      st.pitch = 0.5 * flare + (1 - flare) * 0.035 * stroke(bph - 0.22, p.down);
      st.bob = (1 - flare) * -p.bob * stroke(bph - 0.06, p.down);
      st.fan = 0.25 + 0.75 * flare; st.tailUp = -0.4 * flare; st.hp = -0.45 * flare; st.beak = bump(k, hit - 0.05, hit + 0.3) * 0.6;
      break;
    }
    case 'pullOut': {
      // the end of a diving pass at a ground target. From the stoop the wings flare open, swept forward and
      // twisted up to brake, the tail fans and drops, the body swings up, the legs throw forward with the talons
      // wide and rake through the target (CLIPS.bird.pullOut.hit), then two hard beats climb away and the legs tuck
      const hit = pullHit(p), k = ph, SK = p.strike;
      if (SK) return birdStrike(st, k, p, o, ALT, flap);
      // (the flare snaps the wings out and up in about a tenth of a second and holds them high and wide, primaries
      // spread, through the rake; the climbing beats then start from the top of the stroke and are centred high, so
      // the hand never hangs below a body that is still pitched up)
      const flare = keys(k, [[0, 0], [0.08, 0.75], [hit, 1], [hit + 0.14, 0.75], [0.56, 0]]);
      const beatK = clamp((k - 0.5) / 0.5), bph = fr(beatK * 2);
      const fl = flap(bph, p.amp * 1.05, p.mid + 0.22);
      const stoop = Object.assign({}, W0, { elev: 0.12, sweep: 0.55, flex: 0.85, fold: 0.18, spread: 0 });
      const fla = Object.assign({}, W0, { elev: 0.75, sweep: -0.3, twist: -0.3, tip: -0.2, flex: 0.0, spread: 1, curl: 0.3, slot: 0.7, trail: 0.25 });
      let w = mixState(stoop, fla, sst(k / 0.09));
      w = mixState(w, fl, sst((k - 0.48) / 0.1));
      st.wL = w; st.wR = Object.assign({}, w);
      st.reach = keys(k, [[0, 0.25], [hit - 0.1, 1], [hit, 0.85], [hit + 0.08, 0.2], [hit + 0.25, 0]]);
      st.tuck = 1 - ramp(k, 0.05, hit - 0.08) + ramp(k, hit + 0.15, hit + 0.4);
      st.grip = 1 - keys(k, [[0, 0], [hit - 0.12, 1], [hit - 0.01, 1], [hit + 0.02, 0], [1, 0]]);
      st.pitch = keys(k, [[0, -0.6], [0.12, -0.05], [hit, 0.5], [0.45, 0.28], [0.7, 0.14], [1, 0]]) + ramp(k, 0.5, 0.6) * 0.035 * stroke(bph - 0.22, p.down);
      st.fan = 0.2 + 0.8 * flare; st.tailUp = -0.45 * flare; st.hp = -0.45 * flare; st.beak = bump(k, hit - 0.05, hit + 0.3) * 0.6;
      st.bob = -p.bob * ramp(k, 0.5, 0.6) * stroke(bph - 0.06, p.down);
      st.alt = lerp((o.low === undefined ? p.low : o.low) - p.hip, ALT, sst(ramp(k, hit + 0.05, 1)));
      break;
    }
    case 'stoop': {
      // a whole diving pass for an engine that plays it as one clip (the unit's height stays at its flying height:
      // the clip carries the drop): 0.5 s rolling into the stoop from a glide, 1.4 s falling (accelerating) to just
      // above the target (o.low), then the pull-out (CLIPS.bird.pullOut) with the rake and the climb back. The rake is
      // at CLIPS.bird.stoop.hit
      const T = stoopT(p), D = T.entry + T.fall + T.out, t = ph * D, low = (o.low === undefined ? p.low : o.low);
      if (t < T.entry + T.fall) {
        const d = birdState('dive', fr(t / 1), p, o), e = sst(t / T.entry), u = clamp((t - 0.25) / (T.entry + T.fall - 0.25));
        const g = birdGlideWing(p);
        if (p.strike) {
          // the wind-up (p.stoopT.entry, about a quarter of the clip): the bird checks, rears and raises its wings
          // high and forward with the head locked down on the target, the tail fanned; then snaps them in and tips
          // over into the stoop (e here runs late, so the fold is a snap)
          const wu = keys(t / T.entry, [[0, 0], [0.55, 1], [0.8, 1], [1, 0]]), ef = sst((t - T.entry * 0.72) / (T.entry * 0.28));
          const up = Object.assign({}, W0, { elev: 0.55, sweep: -0.25, twist: -0.15, tip: -0.2, flex: 0.1, spread: 1, curl: 0.3, slot: 0.6 });
          d.wL = mixState(mixState(g, up, wu), d.wL, ef); d.wR = mixState(mixState(g, up, wu), d.wR, ef);
          d.alt = lerp(ALT + 0.12 * wu, low - p.hip, Math.pow(clamp((t - T.entry * 0.8) / (T.entry * 0.2 + T.fall)), 1.7));
          d.pitch = lerp(0.3 * wu, d.pitch - 0.42, ef); d.hp = -0.6 * wu; d.fan = lerp(0.3 + 0.6 * wu, 0, ef); d.tuck = 1; d.tailUp = -0.25 * wu;
          return d;
        }
        d.wL = mixState(g, d.wL, e); d.wR = mixState(g, d.wR, e);
        d.alt = lerp(ALT, low - p.hip, Math.pow(u, 1.7));
        d.pitch = lerp(0, d.pitch - 0.42, e); d.tuck = 1; d.fan = lerp(0.3, 0, e);
        return d;
      }
      const d = birdState('pullOut', (t - T.entry - T.fall) / T.out, p, o);
      return d;
    }
    case 'takeOff': case 'land': case 'perch': {
      return birdGround(clip, ph, p, o, st, ALT);
    }
    case 'hit': {
      // a flinch in flight: the body knocked and rolled, the wings jerked up out of their stroke, the head ducked,
      // the tail flared, then back into a glide (the engine blends back to the travelling clip)
      const j = keys(ph, [[0, 0], [0.12, 1], [0.35, 0.55], [1, 0]]), sd = hash(seed, 77) < 0.5 ? 1 : -1;
      const gl = birdGlideWing(p);
      st.wL = Object.assign({}, gl, { elev: gl.elev + 0.55 * j, flex: 0.3 * j, sweep: 0.2 * j, tip: -0.2 * j });
      st.wR = Object.assign({}, gl, { elev: gl.elev + 0.45 * j, flex: 0.4 * j, sweep: 0.25 * j, tip: -0.15 * j });
      st.roll = sd * 0.35 * j; st.pitch = 0.2 * j; st.bob = -0.08 * j; st.hp = -0.4 * j; st.hy = sd * -0.3 * j; st.fan = 0.3 + 0.6 * j; st.beak = j * 0.7; st.stab = 1 - 0.6 * j;
      break;
    }
    case 'death': return birdDeath(ph, p, o, st, ALT);
    default: st.wL = birdGlideWing(p); st.wR = birdGlideWing(p);
  }
  return st;
}

// on the ground: perched, taking off, landing (feet planted by IK, wings folded at rest)
function birdGround(clip, ph, p, o, st, ALT) {
  const seed = o.seed || 0;
  st.stand = 1; st.tuck = 0; st.grip = 0;
  const perchPitch = p.perchPitch;
  if (clip === 'perch') {
    // 16-20 s of life at rest: breathing, looking about (the owl's head swivels far round), a rouse (the feathers
    // shaken out), a wing stretch down and back, a tail flick, a weight shift; which and when vary by seed
    st.wL = birdFoldWing(); st.wR = birdFoldWing();
    st.pitch = perchPitch; st.alt = 0;
    const n = p.perchLen, t = ph * n;                           // t in seconds
    const breathe = Math.sin(ph * TAU * Math.round(n / 3.2));
    st.bob = 0.004 * breathe; st.crouch = 0.08 + 0.02 * breathe;
    // looking: held glances (dart, hold, dart) rather than a smooth sweep
    const nl = Math.round(n / 2.2), seg = ph * nl, i = Math.floor(seg), u = seg - i;
    const g = (j) => (hash(seed + 21, ((j % nl) + nl) % nl) * 2 - 1) * p.lookAmp;
    st.hy = lerp(g(i - 1), g(i), sst(u / 0.18)) + (o.look || 0); st.hp = 0.15 * lnoise(seed + 22, ph, nl);
    st.hr = 0.18 * bump(u, 0.25, 0.9) * (hash(seed + 23, i) < 0.3 ? 1 : 0) * (hash(seed + 24, i) < 0.5 ? 1 : -1);   // a head tilt now and then
    // events at seeded times
    const ev = (k, len) => { const at = (hash(seed + 31, k) * 0.7 + 0.05) * n; return clamp((t - at) / len); };
    const rouse = ev(1, 1.1), stretch = ev(2, 2.6), flick = ev(3, 0.5), shift = ev(4, 0.8);
    const rz = bump(rouse, 0, 1);
    st.roll += 0.12 * rz * Math.sin(rouse * TAU * 4); st.yaw += 0.06 * rz * Math.sin(rouse * TAU * 4 + 1);
    for (const w of [st.wL, st.wR]) { w.fold = 1 - 0.12 * rz; w.elev += 0.12 * rz; }
    st.fan += 0.5 * rz;
    const sk = win(stretch, 0, 0.25, 0.7, 1), side = hash(seed + 32, 0) < 0.5 ? st.wL : st.wR;
    Object.assign(side, mixState(side, Object.assign({}, W0, { elev: -0.55, sweep: 0.75, twist: -0.3, flex: 0.15, fold: 0, spread: 1, curl: 0.1, slot: 0.3 }), sk));
    st.fan += 0.6 * sk;
    st.tailYaw += 0.25 * bump(flick, 0, 1) * Math.sin(flick * TAU * 2);
    st.footX = 0; st.stepL = 0.06 * bump(shift, 0, 0.5); st.stepR = 0.06 * bump(shift, 0.5, 1); st.roll += 0.04 * Math.sin(shift * TAU);
    st.fan = Math.min(1, st.fan);
    return st;
  }
  if (clip === 'takeOff') {
    // a crouch and a look up, the wings lifting (anticipation), the spring from the legs as the first great
    // downstroke comes, then deep labouring beats with the body pitched up and the legs trailing, tucking as it climbs
    const k = ph, nb = p.takeBeats, start = 0.22;
    const bk = clamp((k - start) / (1 - start)), x = bk * nb, bph = fr(x);
    const crouch = keys(k, [[0, 0.08], [0.15, 0.5], [start, 0.45], [start + 0.06, -0.1], [start + 0.12, 0]]);
    const lift = sst(ramp(k, start, 1));
    const raiseW = Object.assign({}, W0, { elev: lerp(0, p.amp + p.mid, sst(ramp(k, 0.05, start))), fold: 1 - sst(ramp(k, 0.02, start)), flex: 0.4, sweep: 0.2, spread: 0.6 });
    const fl = birdFlapWing(bph, p, p.amp * 1.3, p.mid + 0.05, { fwd: 0.45, flex: 0.9 });
    const w = mixState(raiseW, fl, sst(ramp(k, start - 0.01, start + 0.02)));
    st.wL = w; st.wR = Object.assign({}, w);
    st.alt = ALT * Math.pow(lift, 1.3); st.crouch = crouch * (1 - lift);
    st.stand = 1 - sst(ramp(k, start + 0.04, start + 0.2)); st.tuck = sst(ramp(k, start + 0.2, 0.85)); st.reach = -0.2 * bump(k, start, 0.7);
    st.pitch = lerp(perchPitch, 0, sst(ramp(k, start, 1))) + 0.25 * bump(k, start, 0.8) + 0.04 * stroke(bph - 0.2, p.down) * lift;
    st.bob = -p.bob * 1.5 * stroke(bph - 0.06, p.down) * ramp(k, start, start + 0.1);
    st.fan = 0.8 - 0.5 * ramp(k, 0.6, 1); st.tailUp = -0.3 * bump(k, start, 1); st.hp = -0.25 * bump(k, 0.05, start + 0.1);
    st.grip = ramp(k, start + 0.3, 0.8);
    return st;
  }
  // land: a long glide in, a flare (pitched up, wings swept forward and cupped, tail fanned down, legs reaching),
  // two braking backstrokes, touchdown (CLIPS.bird.land.hit), the legs taking the weight, the wings folded away
  const k = ph, td = CLIPS.bird.land.hit;
  const descent = sst(ramp(k, 0, td));
  st.alt = ALT * (1 - Math.pow(descent, 0.85)) * (k < td ? 1 : 0);
  const gl = birdGlideWing(p), flare = Object.assign({}, W0, { elev: 0.45, sweep: -0.4, twist: -0.25, tip: -0.4, flex: 0.1, spread: 1, curl: 0.35, slot: 0.7, trail: 0.25 });
  const bk = ramp(k, 0.48, td), bph = fr(bk * 2), brake = birdFlapWing(bph, p, p.amp * 1.15, p.mid + 0.15, { fwd: 0.65, flex: 0.8 });
  brake.tip -= 0.3; brake.sweep -= 0.2;
  let w = mixState(gl, flare, sst(ramp(k, 0.3, 0.48)));
  w = mixState(w, brake, win(k, 0.46, 0.5, td - 0.05, td));
  w = mixState(w, birdFoldWing(), sst(ramp(k, td + 0.04, 1)));
  st.wL = w; st.wR = Object.assign({}, w);
  st.pitch = keys(k, [[0, -0.05], [0.3, 0], [0.5, 0.55], [td, 0.45], [td + 0.08, perchPitch - 0.1], [1, perchPitch]]);
  st.fan = keys(k, [[0, 0.4], [0.4, 1], [td + 0.1, 1], [1, 0.3]]); st.tailUp = -0.5 * win(k, 0.35, 0.5, td, td + 0.1);
  st.stand = k < td ? 0 : 1; st.tuck = 1 - sst(ramp(k, 0.25, 0.5)); st.reach = win(k, 0.35, 0.55, td - 0.06, td) * 0.9;
  st.grip = 1 - sst(ramp(k, 0.4, 0.6));
  st.crouch = k < td ? 0 : keys(k, [[td, 0.25], [td + 0.05, 0.6], [td + 0.15, 0.15], [1, 0.08]]);
  st.hp = -0.35 * win(k, 0.3, 0.45, td, td + 0.1);
  return st;
}

// shot out of the sky: the jolt, the wings collapsing (one folding, the other flung up and fluttering stiffly), the
// body tumbling as it falls, the head lolling; it hits the ground with weight (a bounce and a settle) and flops over
// onto its breast, both wings dropping flat on the ground (each wing's raise is set against the body's roll, so no
// wing is left standing in the air), the head down
function birdDeath(ph, p, o, st, ALT) {
  const seed = o.seed || 0, sd = hash(seed, 5) < 0.5 ? 1 : -1, k = ph, imp = CLIPS.bird.death.hit;
  const fall = clamp((k - 0.08) / (imp - 0.08));
  const lie = p.bodyR * 0.95 - p.hip;                         // body centre on the ground, lying on its breast
  st.alt = k < imp ? lerp(ALT, 0, fall * fall) + (lie) * fall * fall : 0;
  const after = clamp((k - imp) / (1 - imp));
  if (k >= imp) st.alt = lie + 0.08 * bump(after, 0, 0.18) + 0.02 * bump(after, 0.18, 0.3);
  const jolt = keys(k, [[0, 0], [0.04, 1], [0.12, 0.4], [0.2, 0]]);
  const tumble = sst(fall) * (1.6 + hash(seed, 6) * 0.6);
  st.roll = sd * (tumble * PI * 0.9 + 0.4 * jolt);
  // (after the impact the roll goes on from where the tumble left it to the nearest turn that lies nearly flat)
  const r0 = st.roll, rest = sd * 0.25, rEnd = rest + TAU * Math.round((r0 - rest) / TAU);
  if (k >= imp) st.roll = lerp(r0, rEnd, sst(after / 0.4));
  const rw = Math.atan2(Math.sin(st.roll), Math.cos(st.roll));
  st.pitch = k < imp ? -0.6 * sst(fall) + 0.5 * jolt : lerp(-0.6, -0.12, sst(after / 0.3));
  st.tuck = 0.3; st.grip = 0.5 - 0.4 * fall; st.limp = sst(ramp(k, 0.05, 0.3)) * (1 - 0.5 * bump(after, 0.05, 0.25));
  st.stab = 1 - sst(ramp(k, 0.02, 0.15)); st.hp = -0.5 * jolt; st.beak = 0.8 * win(k, 0, 0.05, 0.4, 0.6);
  // wings: flung up on the hit, then one folds and the other flutters loose, slapping flat when it lands
  const flutter = Math.sin(k * TAU * 9) * (1 - sst(ramp(k, 0.3, imp))) * 0.25;
  const inW = Object.assign({}, W0, { elev: 0.6 * jolt + 0.15, flex: 0.6, fold: 0.55 * sst(ramp(k, 0.1, 0.5)), sweep: 0.4, spread: 0.3 });
  const loose = Object.assign({}, W0, { elev: 0.7 * jolt + 0.3 + flutter, sweep: 0.15, tip: 0.3, flex: 0.2, spread: 0.8, slot: 0.6, curl: -0.2 });
  // on the ground each wing is raised against the roll (the left wing by -roll, the right by +roll), so both lie flat
  const flat = (s) => -s * rw * 0.95 - 0.06;
  const sL = sd > 0 ? 1 : -1;
  if (k >= imp) {
    const slap = sst(after / 0.12), lay = sst(after / 0.45);
    loose.elev = lerp(loose.elev, flat(sL), slap) + 0.1 * bump(after, 0.1, 0.25); loose.flex = 0.2; loose.tip = lerp(0.3, -0.1, lay);
    inW.fold = lerp(0.55, 0.3, lay); inW.flex = lerp(0.6, 0.35, lay); inW.elev = lerp(0.2, flat(-sL), lay); inW.spread = lerp(0.3, 0.6, lay);
  }
  if (sd > 0) { st.wL = loose; st.wR = inW; } else { st.wL = inW; st.wR = loose; }
  st.fan = 0.6 * jolt + 0.2; st.tailUp = 0.2 * jolt;
  st.hr = 0;
  return st;
}

// ================================================================================================================ (more rigs follow)
const RIGS = {};
RIGS.bird = { skeleton: birdSkeleton, wingTest: () => ({ clip: 'flap', tipL: 'prim0L', tipR: 'prim0R', shL: 'humL', body: 'body', head: 'head', down: 1, fold: 0.85, stab: 1 }), pose(clip, ph, p, o) { const P = poser(p._skel || (p._skel = birdSkeleton(p))), st = birdState(clip, ph, p, o); applyBird(P, p, st, o); applyPanniers(P, st); return P.out; } };

export const CLIPS = {
  bird: {
    idle: { dur: 0, loop: true, note: 'airborne at rest: lazy beats and long glides, the head busy (length: p.idleLen beats)' },
    cruise: { dur: 0, loop: true, note: 'travelling: a bout of beats then a glide (p.cruiseLen beats)' },
    flap: { dur: 0, loop: true, note: 'continuous flapping (climbing, accelerating)' },
    glide: { dur: 6, loop: true, note: 'wings held, small corrections' },
    bank: { dur: 6, loop: true, note: 'a banked gliding turn (o.bank, default 0.5 rad)' },
    hover: { dur: 0, loop: true, note: 'holding still in the air: hard work' },
    load: { dur: 3, loop: false, note: 'a transport takes on its load hovering: the open pannier covers swing shut at the end' },
    unload: { dur: 3, loop: false, note: 'a transport sets its load down hovering: the covers open, the baskets roll out to pour' },
    dive: { dur: 1, loop: true, note: 'the stoop (hold), pitch from o.climb' },
    pullOut: { dur: 1.6, loop: false, hit: 0.3, note: 'the end of a diving pass: flare, rake (hit), climb away' },
    stoop: { dur: 3.5, loop: false, hit: (0.5 + 1.4 + 0.3 * 1.6) / 3.5, note: 'a whole pass as one clip: roll in, fall to o.low, rake (hit), climb back' },
    attack: { dur: 2.0, loop: true, at: 0.3, hit: 0, note: 'talon strike on an aircraft, one cooldown: phase 0 the rake' },
    takeOff: { dur: 2.2, loop: false, note: 'from standing to the cruise altitude' },
    land: { dur: 2.6, loop: false, hit: 0.78, note: 'glide in, flare, touchdown at hit, fold' },
    perch: { dur: 0, loop: true, note: 'perched idle (p.perchLen s)' },
    hit: { dur: 0.5, loop: false, note: 'flinch in flight' },
    death: { dur: 1.6, loop: false, hit: 0.55, note: 'shot down: tumbles, impact at hit, lies still' },
  },
};

export const PRESETS = {
  // the Roc: a giant eagle (radius 0.7, 4.2 tiles/s, talon cooldown 2 s). A wingspan of 2.9 tiles; deep slotted
  // wingtips; beats about once a second (a real golden eagle beats near 3 Hz; the Roc is many times its size)
  // the Roc (sheet U14): a giant eagle, radius 0.7, 4.2 tiles/s, talon cooldown 2 s. Span 3.0, beak to tail 1.3,
  // seven separated primaries (the fingers), flies at 3.3 (body centre; every flyer clears the buildings) and stoops
  // to just above its target (p.low). Powerful slow beats, 1.4 a second
  // (a real golden eagle beats near 3; the Roc is many times its size), alternating with long glides
  roc: {
    rig: 'bird', kind: 'roc', span: 1.6, body: 0.62, bodyR: 0.15, bodyW: 0.13, hip: 0.46, neck: 0.01, neckUp: 0.3, headDown: 0.2, headL: 0.26, headR: 0.13, tail: 0.42, tailW: 0.45,
    arm: [0.22, 0.28, 0.1, 0.4], fan: [0.16, 0.0, -0.14, -0.28, -0.42, -0.56, -0.7], primL: [0.8, 0.96, 1, 0.96, 0.88, 0.76, 0.64], chord: 0.55, leg: [0.12, 0.2, 0.2, 0.13],
    alt: 3.3, low: 0.72, beat: 1.4, down: 0.6, amp: 0.95, mid: 0.12, glideMid: 0.1, fwd: 0.22, flex: 1, pron: 0.16, sup: 0.22, lag: [0.08, 0.15],
    // (L5, view3d/DESIGN.md section 9: the beat's numbers, the strike's timing; measured by the checks' L5 lines. tuckK:
    // the legs folded under the tail coverts in flight, hidden from above; diveWing: the stoop's wings swept back
    // close along the body, a teardrop from above rather than a half-folded box)
    l5: true, bob: 0.085, upFwd: 0.3, tailCounter: 0.3, breath: 0.012, bankMax: 0.55, fidgets: true, tuckK: [0.6, 0.7, 0.5], reachK: [0, 0.2, 0.6],
    stoopT: { entry: 0.8, fall: 1.0, out: 1.7 }, diveWing: { elev: 0.04, sweep: 0.85, flex: 0.55, fold: 0.3 }, strike: { at: 0.12, hit: 0.2, elev: 0.32, pitch: 1.15, look: -1.1 },
    flapBeats: 2, idleBeats: 3, idleLen: 22, idleLaps: 2, idleR: 1.1, cruiseBeats: 4, cruiseLen: 10, hoverBeats: 3, hoverPitch: 0.95, takeBeats: 3,
    perchPitch: 0.55, perchLen: 18, lookAmp: 0.7, speed: 4.2, radius: 0.7, cd: 2.0,
  },
  // the Dusk Owl (sheet U15), a barn owl (models/duskowl.js, the scanned head): the Roc's skeleton numbers for the
  // body, neck and head (the scan's head is fitted to the head bone), long broad rounded wings (span 1.86 tiles drawn),
  // a short tail, long legs drawn up in flight; two panniers slung low at the flanks. Slow, deep, silent beats (1.0 a
  // second) broken by long glides, the head held level and turning on its own. Flies at 3.4
  duskowl: {
    rig: 'bird', kind: 'duskowl', span: 1.62, body: 0.62, bodyR: 0.13, bodyW: 0.12, hip: 0.46, neck: 0.01, neckUp: 0.3, headDown: 0.2, headL: 0.26, headR: 0.13, tail: 0.3, tailW: 0.4, panniers: true,
    lid: { x: 0.2, y: 0.4435, z: -0.01 },
    // ([beasts8] flex 0.6, upFwd 0.12: an owl's upstroke half-folds the wing, the wrist a little back; the Roc's full fold
    // (the hand turned right back, the wrists thrown forward) on the larger owl read as the hand coming away from the wing)
    arm: [0.26, 0.33, 0.17, 0.3], fan: [0.12, -0.02, -0.15, -0.28, -0.41, -0.54], primL: [0.8, 0.93, 1, 0.97, 0.9, 0.8], chord: 0.62, leg: [0.12, 0.2, 0.2, 0.12],
    alt: 3.4, low: 1.6, beat: 1.0, down: 0.62, amp: 1.0, mid: 0.1, glideMid: 0.06, fwd: 0.2, flex: 0.6, pron: 0.14, sup: 0.18, lag: [0.07, 0.13],
    l5: true, bob: 0.08, upFwd: 0.12, tailCounter: 0.25, breath: 0.012, bankMax: 0.5, fidgets: true, tuckK: [0.6, 0.7, 0.5],
    flapBeats: 2, idleBeats: 2, idleLen: 18, idleLaps: 2, idleR: 0.9, cruiseBeats: 3, cruiseLen: 6, hoverBeats: 3, hoverPitch: 0.85, takeBeats: 3,
    perchPitch: 0.6, perchLen: 18, lookAmp: 1.9, speed: 3.4, radius: 0.7,
  },
};
// clip lengths that depend on the preset (wingbeats per loop over the beat frequency)
export function clipDur(clip, p) {
  const c = CLIPS[p.rig][clip];
  if (!c) return 1;
  if (p.rig === 'bird' && clip === 'stoop' && p.stoopT) return p.stoopT.entry + p.stoopT.fall + p.stoopT.out;
  if (p.rig === 'bird' && clip === 'pullOut' && p.stoopT) return p.stoopT.out;
  if (c.dur) return c.dur;
  if (p.rig === 'bird') {
    const b = p.beat;
    return { idle: p.idleLen / b, cruise: p.cruiseLen / b, flap: p.flapBeats / b, hover: p.hoverBeats / (b * 1.45), perch: p.perchLen }[clip] || 1;
  }
  return RIGS[p.rig].dur ? RIGS[p.rig].dur(clip, p) : 1;
}

// the natural cycle of a clip in seconds (one wingbeat for the flapping loops), for strips and checks
export function cycleOf(clip, p) {
  if (typeof p === 'string') p = PRESETS[p];
  if (RIGS[p.rig].cycle) { const c = RIGS[p.rig].cycle(clip, p); if (c) return c; }
  if (p.rig === 'bird' && (clip === 'flap' || clip === 'hover')) return clipDur(clip, p) / (clip === 'flap' ? p.flapBeats : p.hoverBeats);
  return clipDur(clip, p);
}
// Numbers for dev/anim_winged.js: the wingbeat measured from the posed skeleton over one cycle of the flapping clip
export function checks(p) {
  if (typeof p === 'string') p = PRESETS[p];
  const rig = RIGS[p.rig], wt = rig.wingTest && rig.wingTest(p), lines = [];
  if (rig.extraChecks) lines.push(...rig.extraChecks(p));
  if (!wt) return lines;
  const sk = skeleton(p), cyc = cycleOf(wt.clip, p), D = clipDur(wt.clip, p), n = 240, S = [];
  for (let i = 0; i < n; i++) {
    const ph = (i / n) * cyc / D, f = fk(sk, pose(wt.clip, ph, p, { seed: 1, calm: true }));
    S.push({ tL: f[wt.tipL].tail, tR: f[wt.tipR].tail, sL: f[wt.shL].p, b: f[wt.body].p, bq: f[wt.body].q, h: f[wt.head].p, hq: f[wt.head].q });
  }
  const rng = (a) => Math.max(...a) - Math.min(...a), fwdOf = (q) => qrot(q, [0, 0, 1]), pitchOf = (q) => { const v = fwdOf(q); return Math.atan2(v[1], Math.hypot(v[0], v[2])); };
  const tipY = S.map((s) => s.tL[1] - s.b[1]), exc = rng(tipY);
  let sym = 0; for (const s of S) sym = Math.max(sym, Math.hypot(s.tL[0] + s.tR[0], s.tL[1] - s.tR[1], s.tL[2] - s.tR[2]));
  let downN = 0; for (let i = 0; i < n; i++) if (tipY[(i + 1) % n] < tipY[i]) downN++;
  const reach = S.map((s) => v3.len(v3.sub(s.tL, s.sL))), rmin = Math.min(...reach), rmax = Math.max(...reach), at = reach.indexOf(rmin) / n;
  const bob = rng(S.map((s) => s.b[1]));
  // does the body rise while the tip goes down? (mean vertical speed of the body over the downstroke)
  let up = 0, upN = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (tipY[j] < tipY[i]) { up += S[j].b[1] - S[i].b[1]; upN++; } }
  const headY = rng(S.map((s) => s.h[1])), bodyP = rng(S.map((s) => pitchOf(s.bq))), headP = rng(S.map((s) => pitchOf(s.hq)));
  const tz = S.map((s) => s.tL[2] - s.b[2]); let zd = 0, zu = 0, nd = 0, nu = 0; for (let i = 0; i < n; i++) { if (tipY[(i + 1) % n] < tipY[i]) { zd += tz[i]; nd++; } else { zu += tz[i]; nu++; } }
  const deg = (r) => (r * 180 / PI).toFixed(1) + '\u00b0';
  lines.push({ text: 'wingbeat ' + (1 / cyc).toFixed(2) + ' Hz (' + wt.clip + '), tip excursion ' + exc.toFixed(2) + ' tiles, downstroke ' + (downN / n * 100).toFixed(0) + '% of the beat', fail: wt.down && downN / n < 0.5 });
  lines.push({ text: 'left/right tip asymmetry ' + sym.toExponential(1) + ' tiles (unbanked: should be ~0)', fail: sym > 1e-3 });
  lines.push({ text: 'tip reach from the shoulder ' + rmin.toFixed(2) + '..' + rmax.toFixed(2) + ' (fold to ' + (rmin / rmax * 100).toFixed(0) + '% at phase ' + at.toFixed(2) + (at > (p.down || 0.5) - 0.05 ? ', in the upstroke' : ', NOT in the upstroke') + ')', fail: wt.fold && (rmin / rmax > wt.fold || at < (p.down || 0.5) - 0.05) });
  lines.push({ text: 'tip fore-aft: ' + (zd / nd - zu / nu >= 0 ? 'ahead' : 'behind') + ' by ' + Math.abs(zd / nd - zu / nu).toFixed(2) + ' tiles on the downstroke (a forward power stroke)' });
  lines.push({ text: 'body bob ' + bob.toFixed(3) + ' tiles = ' + (bob / exc * 100).toFixed(1) + '% of the tip excursion; body ' + (up > 0 ? 'rises' : 'SINKS') + ' on the downstroke', fail: up <= 0 });
  lines.push({ text: 'head: rises ' + headY.toFixed(3) + ' against the body ' + bob.toFixed(3) + '; pitch range ' + deg(headP) + ' against the body ' + deg(bodyP), fail: wt.stab && (headY > bob * 0.8 || headP > bodyP * 0.6 + 0.01) });
  if (p.l5) {
    // L5 (view3d/DESIGN.md section 9): the tip's sweep seen from the shoulder, the wrist's fold, the body's travel
    // against its length, the tail against the body, the bank, the strike
    const F2 = []; for (let i = 0; i < n; i++) F2.push(fk(sk, pose(wt.clip, (i / n) * cyc / D, p, { seed: 1, calm: true })));
    const elevA = F2.map((f) => { const d = v3.sub(f[wt.tipL].tail, f[wt.shL].p), bq = f[wt.body].q, up = qrot(bq, [0, 1, 0]), sd = qrot(bq, [1, 0, 0]); return Math.atan2(v3.dot(d, up), v3.dot(d, sd)); });
    const ang = (a, b) => Math.acos(clamp(v3.dot(v3.norm(a), v3.norm(b)), -1, 1));
    const wrist = F2.map((f) => ang(v3.sub(f.foreL.tail, f.foreL.p), v3.sub(f.handL.tail, f.handL.p)));
    const pitchW = (f, b) => pitchOf(f[b].q), tailRel = F2.map((f) => pitchW(f, 'tail') - pitchW(f, 'body')), bodyPt = F2.map((f) => pitchW(f, 'body'));
    let cov = 0; const mT = tailRel.reduce((a, b) => a + b) / n, mB = bodyPt.reduce((a, b) => a + b) / n; for (let i = 0; i < n; i++) cov += (tailRel[i] - mT) * (bodyPt[i] - mB);
    const Lb = sk.bones.find((b) => b.name === 'jaw').tail[2] - sk.bones.find((b) => b.name === 'tail').tail[2];
    const sweep = rng(elevA), fold = rng(wrist), trav = bob / Lb;
    lines.push({ text: 'L5 tip sweep ' + deg(sweep) + ' (at least 100\u00b0); wrist fold ' + deg(fold) + ' (at least 35\u00b0); body travel ' + (trav * 100).toFixed(1) + '% of its length ' + Lb.toFixed(2) + ' (at least 12%)', fail: sweep < 100 * PI / 180 || fold < 35 * PI / 180 || trav < 0.12 });
    lines.push({ text: 'L5 tail counter-pitch: tail against body ' + deg(rng(tailRel)) + ', ' + (cov < 0 ? 'against the body' : 'WITH the body') });
    let roll = 0; for (let i = 0; i < 60; i++) { const f = fk(sk, pose('bank', i / 60, p, { seed: 1 })); const sd = qrot(f[wt.body].q, [1, 0, 0]); roll = Math.max(roll, Math.abs(Math.asin(clamp(sd[1], -1, 1)))); }
    lines.push({ text: 'L5 bank ' + deg(roll) + ' (up to 35\u00b0)', fail: roll > 36 * PI / 180 || roll < 25 * PI / 180 });
    if (p.strike) {
      const T = p.stoopT, Dd = T.entry + T.fall + T.out, h = clipInfo('stoop', p).hit, sa = (T.entry + T.fall + p.strike.at * T.out) / Dd;
      const f = fk(sk, pose('stoop', h, p, { seed: 1 })), fwd = qrot(f[wt.body].q, [0, 0, 1]), hd = v3.norm([fwd[0], 0, fwd[2]]);
      const lead = v3.dot(v3.sub(f.toeL.tail, f.jaw.tail), hd);
      lines.push({ text: 'L5 stoop ' + Dd.toFixed(2) + ' s: wind-up ' + (T.entry / Dd * 100).toFixed(0) + '% (20-25%), strike ' + ((h - sa) * 100).toFixed(1) + '% (under 10%), rake at ' + h.toFixed(3) + '; feet ' + (lead > 0 ? 'lead the beak by ' : 'BEHIND the beak by ') + Math.abs(lead).toFixed(2) + ' (top view)', fail: lead <= 0 || T.entry / Dd < 0.2 || T.entry / Dd > 0.25 || h - sa > 0.1 });
    }
  }
  return lines.map((l) => (typeof l === 'string' ? { text: l } : l));
}
export function skeleton(p) { if (typeof p === 'string') p = PRESETS[p]; return RIGS[p.rig].skeleton(p); }
// (a looping attack's phase 0 is the blow, as in every rig library; its internal timing keeps the blow at c.at, so
// the phase is turned round by that much)
export function pose(clip, phase, p, o = {}) {
  if (typeof p === 'string') p = PRESETS[p];
  const c = CLIPS[p.rig][clip];
  return RIGS[p.rig].pose(clip, c && c.loop && c.at !== undefined ? fr(phase + c.at) : phase, p, o);
}
export function stride(clip, p) { if (typeof p === 'string') p = PRESETS[p]; return RIGS[p.rig].stride ? RIGS[p.rig].stride(clip, p) : 0; }
export function clips(p) { if (typeof p === 'string') p = PRESETS[p]; return Object.keys(CLIPS[p.rig]); }
// one clip's facts, the same in every rig library (humanoid.js, quadruped.js, crawler.js): dur (s), loop, hit (the
// phase at which the blow lands or the shot leaves; ev is the same number under the humanoid rig's name), hits (all of
// them, for clips with more than one), stride (tiles per cycle of a ground gait)
export function clipInfo(clip, p) {
  if (typeof p === 'string') p = PRESETS[p];
  const c = CLIPS[p.rig][clip]; if (!c) return null;
  const o = { dur: clipDur(clip, p), loop: !!c.loop, stride: stride(clip, p) };
  if (c.hit !== undefined) { o.hit = o.ev = c.hit; o.hits = c.hits || [c.hit]; }
  // (a bird preset with its own stoop: the rake falls where its timings put it)
  if (p.rig === 'bird' && p.strike && (clip === 'stoop' || clip === 'pullOut')) {
    const T = stoopT(p), h = clip === 'stoop' ? (T.entry + T.fall + p.strike.hit * T.out) / (T.entry + T.fall + T.out) : p.strike.hit;
    o.hit = o.ev = h; o.hits = [h];
  }
  return o;
}
export { RIGS };

// ================================================================================================================ MOTH
// The Glimmerwing (sheet U12): a giant silk moth. Thorax (body), head, feathered antennae (2 x 2), abdomen (2), the
// witchfire sac held under the head by the two front pairs of legs, three pairs of legs (femur, tibia), and per side
// a forewing (root, mid) and a hindwing (root, mid) with the luna moth's long tail (2, a lagging chain).
// How a big moth flies: few, deep, slow beats (silk moths are the slowest-beating moths, about 8 a second at a
// hand's span; the Glimmerwing is two tiles across: 1.2 a second), fore- and hindwing together (the hindwing's base
// tucked under the forewing, lagging a little at its tip and tail), the wings flipping at each reversal (leading edge
// down on the downstroke, up on the upstroke), and the body thrown up on every downstroke and dropping on the
// upstroke: the bobbing, wandering flight of a moth, unlike a bird's steady line. Hovering is rest for a moth.
function mothSkeleton(p) {
  const B = Bones(), H = p.hip, fw = p.fw, y = H + 0.05;
  B('root', null, [0, 0, 0], [0, 0.1, 0]);
  B('body', 'root', [0, H, 0], [0, H, 0.12]);
  B('head', 'body', [0, H + 0.005, 0.1], [0, H + 0.005, 0.16]);
  B.pair('ant1', 'head', [0.02, H + 0.04, 0.15], [0.06, H + 0.1, 0.24]);
  B.pair('ant2', 'ant1_', [0.06, H + 0.1, 0.24], [0.12, H + 0.15, 0.31]);
  B('abd1', 'body', [0, H - 0.01, -0.06], [0, H - 0.02, -0.22]);
  B('abd2', 'abd1', [0, H - 0.02, -0.22], [0, H - 0.04, -0.4]);
  B('sac', 'body', [0, H - 0.12, 0.13], [0, H - 0.12, 0.2]);
  // the wings, spread flat at rest; the forewing's apex swept a little back, the hindwing reaching back to its tail
  B.pair('fw', 'body', [0.06, y, 0.04], [0.06 + fw * 0.48, y, 0.02]);
  B.pair('fwT', 'fw_', [0.06 + fw * 0.48, y, 0.02], [0.06 + fw * 0.97, y, -0.06]);
  B.pair('hw', 'body', [0.05, y - 0.012, -0.04], [0.05 + fw * 0.34, y - 0.012, -0.2]);
  B.pair('hwT', 'hw_', [0.05 + fw * 0.34, y - 0.012, -0.2], [0.05 + fw * 0.56, y - 0.012, -0.36]);
  // (p.tailX, p.tailZ: the tail chain's three joints, across in forewing lengths and back in tiles; by default the
  // luna moth's tails, running in toward each other)
  const tx = p.tailX || [0.3, 0.26, 0.2], tz = p.tailZ || [-0.36, -0.58, -0.8];
  B.pair('tail1', 'hwT_', [0.05 + fw * tx[0], y - 0.012, tz[0]], [0.05 + fw * tx[1], y - 0.012, tz[1]]);
  B.pair('tail2', 'tail1_', [0.05 + fw * tx[1], y - 0.012, tz[1]], [0.05 + fw * tx[2], y - 0.012, tz[2]]);
  // legs: femur out and up, tibia down to the ground at rest
  [0.05, 0.0, -0.05].forEach((z, k) => {
    B.pair('fem' + k, 'body', [0.03, H - 0.05, z], [0.12, H - 0.02, z + [0.06, 0, -0.05][k]]);
    B.pair('tib' + k, 'fem' + k + '_', [0.12, H - 0.02, z + [0.06, 0, -0.05][k]], [0.2, 0.0, z + [0.14, 0, -0.12][k]]);
  });
  return { bones: B.bones, rig: 'moth' };
}
// a moth wing state: elev (forewing, + up), sweep (+ back), twist (+ leading edge down), bend (tip lag), hlag (the
// hindwing's lag), spread (1 open .. 0 hindwing slid under the forewing at rest), tail (the tails' trailing swing)
const MW0 = { elev: 0, sweep: 0, twist: 0, bend: 0, hlag: 0, tail: 0, spread: 1 };
function mothBeatWing(ph, p, amp = p.amp, mid = p.mid) {
  const d = p.down, st = stroke(ph, d), dl = downLoad(ph, d), ul = upFlex(ph, d);
  return { elev: mid + amp * st, sweep: -0.12 * dl + 0.1 * ul, twist: p.pron * dl - p.sup * ul,
    bend: amp * 0.4 * (stroke(ph - 0.07, d) - st), hlag: amp * 0.35 * (stroke(ph - 0.05, d) - st), tail: stroke(ph - 0.18, d), spread: 1 };
}
function applyMoth(P, p, st, o) {
  const bank = (o.bank || 0) * (1 - (st.stand || 0)), climb = (o.climb || 0) * (1 - (st.stand || 0));
  P.set('root', QI, [st.fx || 0, st.alt, st.fz || 0]);
  const pitch = st.pitch + climb * 0.25, roll = st.roll + bank;
  P.set('body', qm(R.yawL(st.yaw), R.pitchUp(pitch), R.rollR(roll)), [0, st.bob, 0]);
  P.set('head', qm(R.pitchUp(-pitch * 0.4 + (st.hp || 0)), R.yawL(st.hy || 0)));
  P.set('abd1', qm(R.tailUp(st.abd * 0.6), R.tailL(st.abdS || 0)));
  P.set('abd2', qm(R.tailUp(st.abd * 0.5), R.tailL((st.abdS || 0) * 0.6)));
  for (const [S, s] of SIDES) {
    const w = s > 0 ? st.wL : st.wR;
    P.set('ant1' + S, qm(R.raise(s, 0.25 * (st.ant || 0) * 0), R.pitchUp(st.ant || 0), R.yawL(s * (st.antS || 0))));
    P.set('ant2' + S, R.pitchUp((st.ant2 || 0)));
    // the forewing over the hindwing: the hindwing follows the forewing's stroke (a hair lower and later), so the
    // two never cross at their overlapping roots; the visible lag is in the hindwing's outer half and tails
    P.set('fw' + S, qm(R.raise(s, w.elev), R.back(s, w.sweep + 0.55 * (1 - w.spread)), R.noseDn(w.twist)));
    P.set('fwT' + S, qm(R.raise(s, w.bend), R.noseDn(w.twist * 0.5)));
    P.set('hw' + S, qm(R.raise(s, w.elev - 0.04 + w.hlag * 0.15), R.back(s, w.sweep * 0.6 - 0.25 * (1 - w.spread)), R.noseDn(w.twist * 0.7)));
    P.set('hwT' + S, qm(R.raise(s, w.bend * 0.8 + w.hlag), R.noseDn(w.twist * 0.4)));
    P.set('tail1' + S, qm(R.tailUp(0.35 * w.tail * (st.tailAmp === undefined ? 1 : st.tailAmp)), R.tailL(s * 0.08 * w.tail)));
    // (p.tailTwist: the long tails twist about their length as they trail, the paddles turning to the light)
    P.set('tail2' + S, qm(R.tailUp(0.45 * (w.tail2 === undefined ? w.tail : w.tail2) * (st.tailAmp === undefined ? 1 : st.tailAmp)), R.rollR(s * (p.tailTwist || 0) * (w.tail2 === undefined ? w.tail : w.tail2))));
    // legs: in the air the two front pairs clasp the sac under the head and the hind pair trails; on the ground all
    // six stand (two-bone IK to fixed footholds)
    for (let k = 0; k < 3; k++) {
      const fem = 'fem' + k + S, tib = 'tib' + k + S;
      if (st.stand > 0.5) {
        const fb = P.by[tib].tail, foot = [fb[0] * 1.1, 0, fb[2]];
        const bw = P.world('body');
        ik2(P, fem, tib, v3.add(foot, [0, 0.005, 0]), qrot(bw.q, [s * 0.3, 1, 0]), [0, 0, 1]);
      } else {
        const hold = k < 2 ? 1 : 0, thrust = st.sacT || 0;
        // (p.tuck: no sac to hold; all six folded back close under the thorax, as a moth flies)
        if (p.tuck) { P.set(fem, qm(R.back(s, 1.35 + 0.1 * k), R.raise(s, -0.35))); P.set(tib, qm(R.back(s, 0.5), R.raise(s, 0.5))); continue; }
        P.set(fem, qm(R.raise(s, hold ? -0.35 - 0.2 * thrust : 0.15), R.back(s, hold ? -0.7 - 0.25 * k - 0.4 * thrust : 1.0)));
        P.set(tib, qm(R.raise(s, hold ? -0.6 + 0.3 * thrust : -0.2), R.back(s, hold ? -0.9 + 0.3 * k : 0.7)));
      }
    }
  }
  P.set('sac', R.pitchUp(0), [0, 0.02 * (st.sacT || 0), 0.06 * (st.sacT || 0)]);
}
function mothState(clip, ph, p, o) {
  const st = { alt: (o.alt === undefined ? p.alt : o.alt) - p.hip, bob: 0, pitch: 0, roll: 0, yaw: 0, abd: 0, abdS: 0, ant: 0, ant2: 0, antS: 0, stand: 0, sacT: 0, hp: 0, hy: o.look || 0 };
  const seed = o.seed || 0, ALT = st.alt;
  // the bobbing, wandering flight: the body thrown up by each downstroke, plus a slow seeded wander in height, yaw
  // and roll (whole numbers of cycles per loop, so the loop closes)
  const fly = (bph, amp, B, loopN, wander = 1) => {
    if (o.calm) wander = 0;
    const w = mothBeatWing(bph, p, amp);
    // (the two sides never beat quite alike: a slow seeded difference in their strokes, so the moth flutters and
    // wobbles instead of flapping like a toy; the owner: the moth drifts, never straight)
    st.wL = Object.assign({}, w, { elev: w.elev + wander * 0.05 * lnoise(seed + 7, ph, loopN) });
    st.wR = Object.assign({}, w, { elev: w.elev + wander * 0.05 * lnoise(seed + 8, ph, loopN) });
    st.bob = -B * stroke(bph - 0.1, p.down) + wander * 0.09 * lnoise(seed + 1, ph, loopN);
    st.pitch = 0.1 * stroke(bph - 0.25, p.down) + wander * 0.06 * lnoise(seed + 2, ph, loopN);
    st.roll = wander * 0.12 * lnoise(seed + 3, ph, loopN) + 0.04 * (st.wL.elev - st.wR.elev) * 3; st.yaw = wander * 0.16 * lnoise(seed + 4, ph, loopN);
    // the drift: the body slides from side to side off its line (whole cycles per loop, so the loop closes)
    st.fx = wander * 0.1 * lnoise(seed + 10, ph, loopN);
    st.abd = -0.12 * stroke(bph - 0.3, p.down); st.abdS = 0.05 * lnoise(seed + 5, ph, loopN);
    st.ant = 0.08 * stroke(bph - 0.35, p.down); st.ant2 = 0.1 * stroke(bph - 0.45, p.down); st.antS = 0.05 * lnoise(seed + 6, ph, loopN);
    for (const w of [st.wL, st.wR]) w.tail2 = stroke(bph - 0.32, p.down);
  };
  switch (clip) {
    case 'hover': if (p.deepHover) {
      // (p.deepHover) the moth's own hover: few slow deep strokes, the body thrown up against each downstroke and
      // sinking on the upstroke, the tails swaying a full half-beat behind the wings, a slow drift
      const nb = p.hoverBeats, bph = fr(ph * nb);
      fly(bph, p.amp * 1.12, p.bob * 1.5, Math.max(2, Math.round(nb / 2)), 0.6);
      for (const w of [st.wL, st.wR]) { w.tail = 1.3 * stroke(bph - 0.5, p.down); w.tail2 = 1.3 * stroke(bph - 0.68, p.down); }
      st.pitch += 0.06 * stroke(bph - 0.15, p.down); st.abd -= 0.08 * stroke(bph - 0.4, p.down);
      break;
    } // (without it: the shallow hover below)
    // falls through
    case 'flap': case 'idle': {
      // flap: the travelling flight, beats and then a short glide with the wings held level (sheet: an occasional
      // glide of half a second). hover / idle: the same beat slower and shallower (rest for a moth); idle is long
      // and seeded: the antennae sweep, the sac is shifted, a beat now and then is skipped into a glide
      const nb = clip === 'flap' ? p.flapBeats : clip === 'hover' ? p.hoverBeats : p.idleBeats, gl = clip === 'flap' ? p.flapGlide : clip === 'idle' ? p.idleGlide : 0;
      const x = ph * (nb + gl), amp = p.amp * (clip === 'flap' ? 1 : 0.82) * (1 + (o.calm ? 0 : 0.12) * lnoise(seed + 9, ph, nb));
      const inBeat = x < nb;
      // (through the glide the beat's clock runs on from the end of an upstroke, so the loop closes at the top)
      fly(inBeat ? fr(x) : fr(x - gl), amp, p.bob * (clip === 'flap' ? 1 : 0.8), Math.max(2, Math.round(nb / 2)));
      if (gl > 0) {
        const g = inBeat ? sst((x - (nb - 0.45)) / 0.45) * (x > nb - 0.45 ? 1 : 0) : 1 - sst((x - (nb + gl - 0.35)) / 0.35);
        const held = Object.assign({}, MW0, { elev: p.mid + 0.05, twist: -0.03, tail: 0.2, tail2: 0.3 });
        st.wL = mixState(st.wL, held, g); st.wR = mixState(st.wR, held, g);
        st.bob *= 1 - 0.7 * g; st.pitch -= 0.05 * g;
      }
      if (clip === 'idle') { st.antS += 0.25 * lnoise(seed + 13, ph, 5); st.ant += 0.15 * lnoise(seed + 14, ph, 4); st.sacT = 0.3 * Math.max(0, lnoise(seed + 15, ph, 3)); }
      break;
    }
    case 'glide': {
      const w = Object.assign({}, MW0, { elev: p.mid + 0.08 + 0.03 * lnoise(seed + 1, ph, 4), twist: -0.04, tail: 0.15 + 0.15 * lnoise(seed + 2, ph, 4) });
      st.wL = w; st.wR = Object.assign({}, w, { elev: w.elev + 0.02 * lnoise(seed + 3, ph, 4) });
      st.bob = 0.04 * lnoise(seed + 4, ph, 3); st.pitch = -0.05; st.roll = 0.05 * lnoise(seed + 5, ph, 3); st.abd = 0.05;
      break;
    }
    case 'bank': {
      // a turn: the body rolled into it, the outer wing beating fuller than the inner (o.bank, default 0.45)
      const bk = o.bank === undefined ? 0.45 : o.bank;
      o = Object.assign({}, o, { bank: bk });
      const bph = fr(ph * p.flapBeats);
      fly(bph, p.amp, p.bob, 2, 0.5);
      const outer = bk > 0 ? st.wL : st.wR, inner = bk > 0 ? st.wR : st.wL;
      Object.assign(outer, mothBeatWing(bph, p, p.amp * 1.15)); Object.assign(inner, mothBeatWing(bph, p, p.amp * 0.85));
      st.yaw += -bk * 0.2; st.abdS = bk * 0.12;
      applyMothBankHack(o);
      break;
    }
    case 'attack': {
      // witchfire, cooldown 3.2: it rears (pitched up 25 degrees) over a big downstroke, the forelegs thrust the sac
      // forward and it flares at CLIPS.moth.attack.at as the shot leaves; the beat calms over 0.6 s, the sac drawn
      // back to refill. Four beats a cycle, the first the big one
      const hit = CLIPS.moth.attack.at, x = ph * 4;
      const big = keys(ph, [[0, 1], [0.06, 1.3], [0.2, 1.3], [0.32, 0.85], [0.6, 0.9], [1, 1]]);
      fly(fr(x), p.amp * big, p.bob * big, 2, 0.4);
      const rear = keys(ph, [[0, 0], [hit, 1], [hit + 0.19, 0.4], [0.5, 0], [1, 0]]);
      st.pitch += 0.44 * rear; st.abd += 0.2 * rear; st.hp = -0.2 * rear;
      st.sacT = keys(ph, [[0, -0.3], [hit - 0.04, 0.4], [hit, 1], [hit + 0.12, 0.2], [0.45, -0.3], [1, -0.3]]);
      if (p.cast) {
        // (p.cast: no sac; the dust is cast by the wings) the wings swept up high and held a moment, then one hard
        // stroke down and forward at the hit that flings the dust ahead, the body rearing; the beat calms after
        const c = keys(ph, [[0, 0], [hit - 0.07, 1], [hit - 0.02, 1.05], [hit + 0.03, -1], [hit + 0.1, -0.7], [0.34, 0]]);
        const cast = Object.assign({}, MW0, { elev: p.mid + p.amp * 1.25 * c, sweep: c < 0 ? 0.3 * c : -0.05 * c, twist: c > 0 ? -p.sup * 0.7 * c : -p.pron * 1.3 * c,
          bend: c > 0.9 ? -0.25 : 0.3 * Math.max(0, -c), hlag: 0.2 * Math.max(0, -c), tail: c, tail2: c });
        const g = keys(ph, [[0, 0], [0.04, 1], [0.3, 1], [0.42, 0], [1, 0]]);
        st.wL = mixState(st.wL, cast, g); st.wR = mixState(st.wR, Object.assign({}, cast), g);
        st.sacT = 0;
      }
      break;
    }
    case 'hit': {
      // a stalled flutter: the beat broken into quick shallow strokes, the body dropping 0.1 and recovering
      const j = keys(ph, [[0, 0], [0.15, 1], [0.6, 0.5], [1, 0]]);
      fly(fr(ph * 3), p.amp * (1 - 0.5 * j), p.bob, 2, 0.3);
      st.bob -= 0.1 * j; st.roll += 0.3 * j * (hash(seed, 3) < 0.5 ? 1 : -1); st.pitch -= 0.15 * j;
      break;
    }
    case 'perch': case 'land': case 'takeOff': return mothGround(clip, ph, p, o, st, ALT);
    case 'death': {
      // spirals down (1.4 s, 1.7 tiles), the beats faltering and going out of step, the body turning round its
      // fall; lands on its side, a last twitch of a wing. (The dissolve into motes is the effect's)
      const k = ph, land = CLIPS.moth.death.hit, f = clamp(k / land);
      const falter = 1 - f;
      fly(fr(k * 3.3), p.amp * (0.4 + 0.6 * falter), p.bob * falter, 2, 0.3);
      st.wR = mothBeatWing(fr(k * 2.1 + 0.3), p, p.amp * 0.6 * falter + 0.1);
      const a = f * TAU * 1.25;
      st.fx = 0.5 * (1 - Math.cos(a)) * f; st.fz = 0.5 * Math.sin(a) * f;
      st.yaw = f * TAU * 1.25; st.roll = 0.6 * f; st.pitch = -0.3 * f;
      st.alt = lerp(ALT, 0.06, f * f);
      if (k >= land) {
        const u = clamp((k - land) / (1 - land));
        st.alt = 0.06; st.roll = lerp(0.6, 1.25, sst(u / 0.3)); st.bob = 0;
        const flat = Object.assign({}, MW0, { elev: -0.05, twist: 0, spread: 0.9 });
        // (the wings and tails settle from their last beat into how they lie over the first quarter, not in a frame)
        const g = sst(u / 0.25);
        st.wL = mixState(st.wL, Object.assign({}, flat, { elev: -0.05 + 0.5 * bump(u, 0.35, 0.6) }), g); st.wR = mixState(st.wR, Object.assign({}, flat, { elev: 0.25 }), g);
        st.abd = 0.25 * g;
      }
      break;
    }
    default: fly(0, p.amp, 0, 2);
  }
  return st;
}
function applyMothBankHack() { /* (the bank is carried by o.bank into applyMoth) */ }
// perched: body low on six legs, the wings spread flat and slowly lifting and settling (moths at rest fan their
// wings now and then), antennae sweeping; land and take off flutter down onto / up from that pose
function mothGround(clip, ph, p, o, st, ALT) {
  const seed = o.seed || 0;
  const rest = (k) => Object.assign({}, MW0, { elev: -0.04 + 0.6 * k, sweep: 0.15, twist: 0, spread: 0.85, tail: -0.1 });
  if (clip === 'perch') {
    const n = p.perchLen, fan = Math.max(0, lnoise(seed + 21, ph, Math.round(n / 3))) * 0.9;
    st.wL = rest(fan); st.wR = rest(fan);
    st.alt = 0; st.stand = 1; st.bob = 0.004 * Math.sin(ph * TAU * Math.round(n / 2.5));
    st.antS = 0.3 * lnoise(seed + 22, ph, Math.round(n / 1.5)); st.ant = 0.2 * lnoise(seed + 23, ph, Math.round(n / 2));
    st.abd = 0.04 * Math.sin(ph * TAU * Math.round(n / 2.5)); st.hy = 0.15 * lnoise(seed + 24, ph, 6);
    return st;
  }
  const take = clip === 'takeOff', k = take ? ph : 1 - ph, td = 0.25;
  // (one function for both: landing is the take-off run backwards, with the legs reaching instead of pushing)
  const air = clamp((k - td) / (1 - td)), x = k * 5;
  const w = mothBeatWing(fr(x), p, p.amp * (0.7 + 0.5 * bump(k, 0.1, 0.8)));
  const g = sst(ramp(k, 0.02, td + 0.05));
  st.wL = mixState(rest(0.3), w, g); st.wR = mixState(rest(0.3), w, g);
  st.alt = ALT * sst(air);
  st.stand = k < td ? 1 : 0;
  st.bob = -p.bob * stroke(fr(x) - 0.1, p.down) * ramp(k, td, td + 0.1);
  st.pitch = 0.25 * bump(k, 0.05, 0.6);
  for (const w2 of [st.wL, st.wR]) w2.tail2 = stroke(fr(x) - 0.32, p.down) * g;
  return st;
}
RIGS.moth = {
  skeleton: mothSkeleton,
  pose(clip, ph, p, o) { const P = poser(p._skel || (p._skel = mothSkeleton(p))), st = mothState(clip, ph, p, o); applyMoth(P, p, st, clip === 'bank' ? Object.assign({}, o, { bank: o.bank === undefined ? 0.45 : o.bank }) : o); return P.out; },
  dur(clip, p) { const b = p.beat; return { flap: (p.flapBeats + p.flapGlide) / b, idle: (p.idleBeats + p.idleGlide) / (b * 0.85), hover: p.hoverBeats / (b * 0.85), bank: p.flapBeats / b, perch: p.perchLen }[clip] || 1; },
  cycle(clip, p) { return clip === 'flap' ? 1 / p.beat : clip === 'hover' ? 1 / (p.beat * 0.85) : 0; },
  wingTest: () => ({ clip: 'flap', tipL: 'fwTL', tipR: 'fwTR', shL: 'fwL', body: 'body', head: 'head', fold: 0 }),
};
CLIPS.moth = {
  idle: { dur: 0, loop: true, note: 'hovering at rest, long and seeded (antennae, sac, a glide now and then)' },
  flap: { dur: 0, loop: true, note: 'travelling: deep beats and a half-second glide' },
  hover: { dur: 0, loop: true, note: 'hovering: the beat slower and shallower' },
  glide: { dur: 3, loop: true, note: 'wings held level' },
  bank: { dur: 0, loop: true, note: 'a turn (o.bank, default 0.45)' },
  attack: { dur: 3.2, loop: true, at: 0.16, hit: 0, note: 'rear and fling witchfire: phase 0 the shot leaves the sac' },
  hit: { dur: 0.6, loop: false, note: 'a stalled flutter' },
  takeOff: { dur: 1.6, loop: false, note: 'from perched to flying height' },
  land: { dur: 1.6, loop: false, note: 'down onto six legs' },
  perch: { dur: 0, loop: true, note: 'perched, wings fanning now and then' },
  death: { dur: 1.4, loop: false, hit: 0.78, note: 'spirals down, lands on its side at hit' },
};
// the Glimmerwing: span 2.1 (forewing 0.95), body 0.55, tails trailing 0.40, flies at 3.5, 1.2 beats a second with
// the tips travelling about 100 degrees
PRESETS.glimmerwing = {
  rig: 'moth', kind: 'glimmerwing', span: 2.1, fw: 0.95, hip: 0.12, alt: 3.5, beat: 1.2, down: 0.52, amp: 0.85, mid: 0.2, pron: 0.3, sup: 0.45,
  bob: 0.07, flapBeats: 5, flapGlide: 0, idleBeats: 12, idleGlide: 1.2, hoverBeats: 2, perchLen: 16, speed: 2.0, radius: 0.85, cd: 3.2,
};

// the moon moth (models/glimmerwing.js): no sac (the legs tucked, the dust cast by the wings), the tails set wide apart
// and twisting, a deep hover of its own
Object.assign(PRESETS.glimmerwing, { tuck: true, cast: true, deepHover: true, hoverBeats: 3, tailX: [0.56, 0.61, 0.65], tailZ: [-0.45, -0.72, -1.0], tailTwist: 0.6 });

// ================================================================================================================ DRAGON
// The Elder Dragon (sheet U16): six limbs on one skeleton that both flies and walks. Spine of five (body at the
// middle of the back, two toward the hips, two toward the chest), neck five, head, jaw and a mouth marker (the
// muzzle), tail eight; wings on a deep keel of chest muscle just behind the withers: humerus, forearm, wrist, thumb
// claw and four fingers of two bones each, the membrane between them and back to the flank in front of the hind
// legs; forelegs (upper, lower, hand, toes) and digitigrade hind legs (thigh, shin, foot, toes).
// Flight: big bat-like wings beat slowly (0.6 a second; by the scaling of wingbeat with size a 5-tile wing could
// beat no faster) with momentum: the body heaves up on each downstroke, the neck absorbs it and the head stays on
// its line, the tail carries the heave back along itself as a wave. On the upstroke the wrist bends and the fingers
// sweep back, the membrane half furled; on the downstroke the fingers fan wide and the membrane fills.
function dragonSkeleton(p) {
  // (the second build: a lean beast, low on sprawled legs, with a long S of a neck, a whip of a tail and great wings.
  // Rig units, scaled by p.scale; the torso shoulder to hip is 1.3 of them)
  const B = Bones(), Hc = p.hip, k = p.scale || 1, P3 = (x, y, z) => [x * k, y * k, z * k];
  B('root', null, [0, 0, 0], [0, 0.2, 0]);
  B('body', 'root', P3(0, Hc, 0), P3(0, Hc, 0.2));
  B('spH1', 'body', P3(0, Hc, 0), P3(0, Hc, -0.33));
  B('spH2', 'spH1', P3(0, Hc, -0.33), P3(0, Hc - 0.01, -0.65));
  // ([dragon6] the back rises from the hips to the withers, so it stands forward-leaning over its deep chest)
  const WR = p.withers || 0;
  B('spC1', 'body', P3(0, Hc, 0), P3(0, Hc + 0.01 + WR * 0.45, 0.33));
  B('spC2', 'spC1', P3(0, Hc + 0.01 + WR * 0.45, 0.33), P3(0, Hc + 0.03 + WR, 0.65));
  // the neck: rising from the withers in an S, level through the middle, the head carried a little down and forward
  const NK = p.neckK || 1, nk = [[0, 0.05, 0.62], [0, 0.2, 0.9], [0, 0.36, 1.15], [0, 0.46, 1.42], [0, 0.5, 1.68], [0, 0.46, 1.93]].map((q) => [0, Hc + 0.05 + WR + (q[1] - 0.05) * NK, 0.62 + (q[2] - 0.62) * NK]);
  for (let i = 0; i < 5; i++) B('neck' + (i + 1), i ? 'neck' + i : 'spC2', P3(...nk[i]), P3(...nk[i + 1]));
  const hd = nk[5];
  B('head', 'neck5', P3(...hd), P3(hd[0], hd[1] - 0.08, hd[2] + p.headL));
  B('jaw', 'head', P3(hd[0], hd[1] - 0.09, hd[2] + 0.08), P3(hd[0], hd[1] - 0.17, hd[2] + p.headL * 0.92));
  B('mouth', 'head', P3(hd[0], hd[1] - 0.12, hd[2] + p.headL * 0.97), P3(hd[0], hd[1] - 0.12, hd[2] + p.headL * 1.12));
  // the tail: eight links, the first ones sloping down from the hips
  let tp = [0, Hc - 0.01, -0.65];
  for (let i = 0; i < 8; i++) { const nx = [0, tp[1] - (i < 4 ? (p.tailDroop ?? 0.04) : 0.005), tp[2] - p.tail / 8]; B('tail' + (i + 1), i ? 'tail' + i : 'spH2', P3(...tp), P3(...nx)); tp = nx; }
  // wings: the shoulder high on the narrow withers, the arm out along +x, the fingers fanned from the wrist (the
  // shoulder scales with the body; the arm and fingers are the preset's own lengths)
  const S = P3(p.shX || 0.3, Hc + WR * 0.8 + (p.shY || 0.34), 0.5), y = S[1], z0 = S[2];
  const E = [S[0] + p.hum, y, z0 - 0.04], Wr = [E[0] + p.fore, y, z0 + 0.02], W2 = [Wr[0] + 0.1, y, z0 + 0.02];
  B.pair('hum', 'spC1', S, E);
  B.pair('fore', 'hum_', E, Wr);
  B.pair('wrist', 'fore_', Wr, W2);
  B.pair('thumb', 'wrist_', Wr, [Wr[0] + 0.03, y + 0.02, Wr[2] + 0.2]);
  p.fingers.forEach(([a, L], i) => {
    const d = [Math.cos(a), 0, Math.sin(a)], m = v3.add(W2, v3.mul(d, L * 0.5)), t = v3.add(W2, v3.mul(d, L));
    B.pair('f' + (i + 1) + 'a', 'wrist_', W2, m);
    B.pair('f' + (i + 1) + 'b', 'f' + (i + 1) + 'a_', m, t);
  });
  // legs: p.legs 'under' ([dragon6]) sets them under the shoulders and hips, a crouched powerful stance: the upper
  // arm back and down to an elbow tucked by the ribs, the forearm forward to a wrist under the chin's line; the thigh
  // forward and down to a knee by the belly, the shin back to a high hock. Otherwise the older sprawl, a monitor
  // lizard's stance, elbows and knees out wide
  const LW = p.legW || 1, LP = (x, y2, z) => P3(x * LW, y2, z);
  if (p.legs === 'under') {
    const ys = Hc + WR * 0.9;
    B.pair('armU', 'spC2', LP(0.17, ys - 0.04, 0.5), LP(0.27, ys - 0.3, 0.36));
    B.pair('armL', 'armU_', LP(0.27, ys - 0.3, 0.36), LP(0.27, 0.1, 0.58));
    B.pair('hand', 'armL_', LP(0.27, 0.1, 0.58), LP(0.28, 0.02, 0.65));
    B.pair('ftoes', 'hand_', LP(0.28, 0.02, 0.65), LP(0.3, 0.0, 0.87));
    B.pair('thigh', 'spH2', LP(0.18, Hc - 0.05, -0.55), LP(0.28, 0.27, -0.36));
    B.pair('shin', 'thigh_', LP(0.28, 0.27, -0.36), LP(0.28, 0.15, -0.72));
    B.pair('foot', 'shin_', LP(0.28, 0.15, -0.72), LP(0.29, 0.03, -0.66));
    B.pair('htoes', 'foot_', LP(0.29, 0.03, -0.66), LP(0.31, 0.0, -0.42));
    return { bones: B.bones, rig: 'dragon' };
  }
  // legs (rest: standing low and sprawled, a monitor lizard's stance): the upper limbs out to the sides near level,
  // elbows and knees out wide, the lower limbs down to feet planted wide of the body
  B.pair('armU', 'spC2', LP(0.13, Hc - 0.06, 0.55), LP(0.48, Hc - 0.06, 0.42));
  B.pair('armL', 'armU_', LP(0.48, Hc - 0.06, 0.42), LP(0.47, 0.1, 0.6));
  B.pair('hand', 'armL_', LP(0.47, 0.1, 0.6), LP(0.48, 0.02, 0.68));
  B.pair('ftoes', 'hand_', LP(0.48, 0.02, 0.68), LP(0.5, 0.0, 0.92));
  B.pair('thigh', 'spH2', LP(0.14, Hc - 0.06, -0.6), LP(0.45, Hc - 0.1, -0.4));
  B.pair('shin', 'thigh_', LP(0.45, Hc - 0.1, -0.4), LP(0.44, 0.17, -0.66));
  B.pair('foot', 'shin_', LP(0.44, 0.17, -0.66), LP(0.45, 0.03, -0.56));
  B.pair('htoes', 'foot_', LP(0.45, 0.03, -0.56), LP(0.47, 0.0, -0.3));
  return { bones: B.bones, rig: 'dragon' };
}
const DW0 = { elev: 0, sweep: 0, twist: 0, lagE: 0, lagW: 0, tip: 0, flex: 0, fold: 0, spread: 1, billow: 0 };
// (a bat's stroke on a great animal: in the downstroke the hand sweeps forward and the tips down past the head's
// level, the membranes cupped (billow); in the upstroke the arm flexes at elbow and wrist and the fingers close, the
// wing half shut. p.fwd, p.tipDn and p.upClose set how far, by the preset)
function dragonBeatWing(ph, p, amp = p.amp, mid = p.mid, k = {}) {
  const d = p.down, st = stroke(ph, d), dl = downLoad(ph, d), ux = upFlex(ph + 0.03, d), fl = k.flex === undefined ? p.flex : k.flex;
  const fwd = k.fwd === undefined ? (p.fwd || 0.3) : k.fwd;
  return { elev: mid + amp * st, lagE: amp * 0.4 * (stroke(ph - 0.07, d) - st), lagW: amp * 0.6 * (stroke(ph - 0.13, d) - stroke(ph - 0.07, d)),
    sweep: -fwd * dl + 0.1 * ux, twist: 0.05 * dl - 0.05 * ux, tip: (p.tipDn || 0.18) * dl - 0.25 * ux,
    flex: fl * ux, fold: 0, spread: 1 - (p.upClose || 0.55) * ux, billow: (p.cup || 0.25) * dl - 0.2 * ux };
}
// (p.glideSweep, p.glideFlex: how far forward and how straight a kind holds its wings in the glide)
const dragonGlide = (p, k = {}) => Object.assign({}, DW0, { elev: p.mid * 0.8, sweep: k.sweep || (p.glideSweep ?? 0.05), flex: k.flex || (p.glideFlex ?? 0.08), tip: -0.02, spread: 1, billow: 0.12 });
const dragonFold = () => Object.assign({}, DW0, { fold: 1, spread: 0 });
function applyDragonWing(P, p, s, w) {
  const S = s > 0 ? 'L' : 'R', f = clamp(w.fold), x = w.flex, open = 1 - f;
  // (p.foldA: a kind's own furl, added to the plain one by the fold: [humRaise, humBack, humNose, foreRaise, foreBack,
  // wristRaise, wristBack, wristNose, fingerBend]; the bull furls its great wings into bundles standing along its back)
  const A = p.foldA || [0, 0, 0, 0, 0, 0, 0, 0, 0], fa = (i) => A[i] * f;
  P.set('hum' + S, qm(R.raise(s, w.elev - 0.15 * f + fa(0)), R.back(s, w.sweep + 0.25 * x + 1.35 * f + fa(1)), R.noseDn(w.twist - 1.3 * f + fa(2))));
  P.set('fore' + S, qm(R.raise(s, w.lagE * open + fa(3)), R.back(s, -(1.35 * x + 2.55 * f) + fa(4))));
  P.set('wrist' + S, qm(R.raise(s, w.lagW * open + fa(5)), R.back(s, 1.05 * x + 2.6 * f + fa(6)), R.noseDn(w.tip * open + fa(7))));
  P.set('thumb' + S, R.raise(s, 0.2 * f));
  // fingers: they close together toward the leading finger as the fan furls, and bend at the middle joint with the
  // load (the trailing fingers more: the membrane's billow)
  p.fingers.forEach(([a], i) => {
    const close = (p.fingers[0][0] - a) * (1 - clamp(w.spread)) * (1 - 0.15 * f), b = w.billow * (0.4 + 0.25 * i) * open;
    P.set('f' + (i + 1) + 'a' + S, qm(R.back(s, -close), R.raise(s, b * 0.5 + 0.03 * i * x)));
    P.set('f' + (i + 1) + 'b' + S, R.raise(s, b + 0.08 * i * x - 0.05 * f + fa(8)));
  });
}
// the whole body: alt, fx, fz, bob, pitch, roll, yaw; spine flex (chest / hips pitch and yaw); neck (lift, S, yaw)
// with the head held (hp, hy, stab) and the jaw; tail (lift, a vertical and a lateral wave); legs: stand (IK to the
// footholds feet{LF,RF,LH,RH} in the root's frame) or tuck (in flight: hind legs trailing, forelegs folded)
const DB0 = { alt: 0, fx: 0, fz: 0, bob: 0, pitch: 0, roll: 0, yaw: 0, chestP: 0, hipP: 0, chestY: 0, hipY: 0, chestT: 0,
  neckLift: 0, neckS: 0, neckY: 0, hp: 0, hy: 0, hr: 0, stab: 0.95, jaw: 0, tailLift: 0, tailV: null, tailY: null, stand: 0, tuck: 1, reach: 0, feet: null, crouch: 0 };
function applyDragon(P, p, st, o) {
  const k = p.scale || 1, stand = st.stand, bank = (o.bank || 0) * (1 - stand), climb = (o.climb || 0) * (1 - stand);
  P.set('root', QI, [st.fx, st.alt, st.fz]);
  const pitch = st.pitch + climb * 0.3, roll = st.roll + bank;
  P.set('body', qm(R.yawL(st.yaw - bank * 0.1), R.pitchUp(pitch), R.rollR(roll)), [0, st.bob - st.crouch * p.hip * k * 0.25, 0]);
  P.set('spC1', qm(R.pitchUp(st.chestP * 0.5), R.yawL(st.chestY * 0.5)), [0, st.chestT * 0.5, 0]);
  P.set('spC2', qm(R.pitchUp(st.chestP * 0.5), R.yawL(st.chestY * 0.5)), [0, st.chestT * 0.5, 0]);
  P.set('spH1', qm(R.tailUp(st.hipP * 0.5), R.tailL(st.hipY * 0.5)));
  P.set('spH2', qm(R.tailUp(st.hipP * 0.5), R.tailL(st.hipY * 0.5)));
  // neck: an S of five, lifting and turning; then the head held toward where it wants to look (stab: how much it
  // keeps its own line against the body's heave and turn: the momentum of a heavy head)
  const sw = [1, 0.8, 0.4, -0.2, -0.6], lw = [0.3, 0.25, 0.2, 0.15, 0.1], yw = [0.12, 0.18, 0.22, 0.24, 0.24];
  for (let i = 0; i < 5; i++) P.set('neck' + (i + 1), qm(R.yawL(st.neckY * yw[i] + bank * 0.08), R.pitchUp(st.neckLift * lw[i] + st.neckS * sw[i] * 0.12 - pitch * 0.12 * st.stab)));
  const want = qm(R.yawL(st.yaw - bank * 0.1 + st.hy + st.neckY * 0.5 + bank * 0.5), R.pitchUp(st.hp), R.rollR(st.hr));
  const free = qmul(P.world('neck5').q, R.pitchUp(st.hp * 0.3));
  P.hold('head', qslerp(free, want, st.stab));
  P.set('jaw', R.pitchUp(-st.jaw * 0.75));
  // tail: lifted at the root, a wave travelling back along it (vertical: the heave; lateral: steering, walking)
  for (let i = 0; i < 8; i++) {
    const v = st.tailV ? st.tailV[i] : 0, y = st.tailY ? st.tailY[i] : 0;
    P.set('tail' + (i + 1), qm(R.tailUp((i < 2 ? st.tailLift * 0.5 : 0) + v), R.tailL(y - (i > 2 ? bank * 0.08 : 0))));
  }
  applyDragonWing(P, p, 1, st.wL); applyDragonWing(P, p, -1, st.wR);
  // legs: the flight pose by turns, then (standing) inverse kinematics to the footholds, blended by stand
  const tk = st.tuck * (1 - stand), rc = st.reach;
  // (in flight nothing hangs: the forelegs fold up under the chest and the hind legs lie back along the tail's root,
  // claws curled. Aimed in the body's frame, then each link's turn eased from rest by the tuck; reach: the legs
  // swing down and forward from the tuck for the ground)
  const fly = {}, bq = P.world('body').q, bx = (s, v) => qrot(bq, [v[0] * s, v[1], v[2]]);
  for (const [S, s] of SIDES) {
    // ([beasts6] the forefeet folded back and a little out, the claws curled back along the forearm: aimed up and in,
    // as they were, the toes rose into the wing's root and, halfway through a take-off or a landing, the right foot
    // passed through the left arm. Legs under the body ([dragon6]) tuck in closer still, under the wing's downstroke)
    const UN = p.legs === 'under', aims = [['armU', UN ? [-0.05, -0.75, -0.6] : [0.3, -0.55, -0.8]], ['armL', UN ? [-0.15, -0.35, 1] : [0.22, -0.3, 1]], ['hand', UN ? [0, -0.2, -1] : [0.12, -0.05, -1]], ['ftoes', UN ? [0, 0.2, -1] : [0.08, 0.35, -0.93]],
      ['thigh', UN ? [0.02, -0.5, -0.85] : [0.3, -0.3, -0.9]], ['shin', UN ? [-0.15, 0, -1] : [0.06, 0.05, -1]], ['foot', UN ? [-0.05, 0.1, -1] : [0, 0.25, -1]], ['htoes', UN ? [0, 0.5, -0.85] : [0, 0.8, -0.6]]];
    for (const [n, d] of aims) { P.aim(n + S, bx(s, d), bx(s, [1, 0, 0]), [1, 0, 0]); fly[n + S] = P.out[n + S].q; }
    for (const [n] of aims) { const q = qslerp(QI, fly[n + S], tk * (1 - 0.8 * rc)); fly[n + S] = q; P.set(n + S, q); }
  }
  for (const b in fly) P.set(b, fly[b]);
  if (stand > 0 && st.feet) {
    const keep = {}, hq = P.world('body').q, fwd = qrot(hq, [0, 0, 1]), yawQ = R.yawL(Math.atan2(fwd[0], fwd[2]));
    const rootP = P.world('root').p;
    // (the poles: elbows and knees out wide for the sprawl; for legs under the body ([dragon6]) the elbow points back and
    // the knee forward, only a little out)
    const PL = p.legs === 'under' ? [0.3, 1] : [1, 0.35];
    for (const [S, s] of SIDES) {
      for (const leg of ['F', 'H']) {
        const ft = st.feet[S + leg]; if (!ft) continue;
        const T = v3.add(rootP, [ft[0], ft[1], ft[2]]);
        if (leg === 'H') {
          // the hock above and behind the toes, the foot bone steep, the knee forward
          const mh = v3.len(v3.sub(P.by['foot' + S].tail, P.by['foot' + S].head)), lift = ft[1] > 0.02 ? ft[3] || 0 : 0;
          const hock = v3.add(T, qrot(yawQ, [0, mh * Math.cos(0.35 + lift), -mh * Math.sin(0.35 + lift)]));
          // (st.poleY: a clip may turn the knee down, the deaths, where the body lies low over folded legs)
          ik2(P, 'thigh' + S, 'shin' + S, hock, v3.add(qrot(yawQ, [s * PL[0], st.poleY ?? 0.3, 0]), v3.mul(fwd, PL[1])), [-1, 0, 0]);
          P.aim('foot' + S, v3.sub(T, hock), qrot(yawQ, [1, 0, 0]), [1, 0, 0]);
          P.hold('htoes' + S, qm(yawQ, R.fwd(-(ft[4] || 0))));
        } else {
          const mh = v3.len(v3.sub(P.by['hand' + S].tail, P.by['hand' + S].head)), lift = ft[3] || 0;
          const wr = v3.add(T, qrot(yawQ, [0, mh * Math.cos(0.4 + lift), -mh * Math.sin(0.4 + lift)]));
          ik2(P, 'armU' + S, 'armL' + S, wr, v3.add(qrot(yawQ, [s * PL[0], 0.3, 0]), v3.mul(fwd, -PL[1])), [1, 0, 0]);
          P.aim('hand' + S, v3.sub(T, wr), qrot(yawQ, [1, 0, 0]), [1, 0, 0]);
          P.hold('ftoes' + S, qm(yawQ, R.fwd(-(ft[4] || 0))));
        }
      }
      for (const b of ['armU', 'armL', 'hand', 'ftoes', 'thigh', 'shin', 'foot', 'htoes']) keep[b + S] = P.out[b + S].q;
    }
    if (stand < 1) for (const b in keep) P.set(b, qslerp(fly[b], keep[b], stand));
  }
}
// the footholds at rest (root frame) and the stride of the landed walk
function dragonFeet(p) {
  const sk = p._skel || (p._skel = dragonSkeleton(p)), by = Object.fromEntries(sk.bones.map((b) => [b.name, b])), o = {};
  for (const S of ['L', 'R']) { const f = by['ftoes' + S].head, h = by['htoes' + S].head; o[S + 'F'] = [f[0], 0.03 * (p.scale || 1), f[2]]; o[S + 'H'] = [h[0], 0.04 * (p.scale || 1), h[2]]; }
  return o;
}
function dragonState(clip, ph, p, o) {
  const st = Object.assign({}, DB0), seed = o.seed || 0, ALT = (o.alt === undefined ? p.alt : o.alt) - p.hip * (p.scale || 1);
  st.alt = ALT;
  const tailWave = (bph, amp, lagStep = 0.05) => Array.from({ length: 8 }, (_, i) => amp * (0.5 + i * 0.12) * (stroke(bph - 0.15 - lagStep * i, p.down) - stroke(bph - 0.15 - lagStep * (i - 1), p.down)) * 3);
  const sway = (n, a) => Array.from({ length: 8 }, (_, i) => a * (0.3 + 0.1 * i) * lnoise(seed + 40, ph - i * 0.015, n));
  const beatBody = (bph, B, k = 1) => {
    st.bob = -B * stroke(bph - 0.07, p.down) * k; st.pitch += 0.04 * stroke(bph - 0.22, p.down) * k;
    // (the neck dips as the body heaves up, a little late, so the heavy head rides nearly level)
    st.neckLift += 0.16 * stroke(bph - 0.1, p.down) * k; st.chestT = 0.02 * downLoad(bph, p.down) * k;
    st.tailV = tailWave(bph, 0.12 * k);
  };
  switch (clip) {
    case 'flap': case 'cruise': case 'idle': case 'bank': {
      // flap: steady beating; cruise: beats then a long glide; idle: slow circling beats and glides over the spot;
      // bank: a gliding turn (o.bank, default 0.45): rolled into it, head leading round, tail swinging wide
      const nb = clip === 'flap' ? p.flapBeats : clip === 'idle' ? p.idleBeats : clip === 'bank' ? 0 : p.cruiseBeats;
      const n = clip === 'flap' ? p.flapBeats : clip === 'idle' ? p.idleLen : clip === 'bank' ? 3 : p.cruiseLen, x = ph * n;
      // ([beasts6] in the air the 'glide' is lazy shallow beats, not held wings: see the bird's cruise; the banked turn
      // alone still holds them, it is short and moving)
      const fl = dragonBeatWing(fr(x), p), gl = clip === 'bank' ? dragonGlide(p) : dragonBeatWing(fr(x), p, p.amp * LAZY);
      const g = nb >= n ? 0 : nb === 0 ? 1 : x < nb - 0.5 ? 0 : x < nb ? sst((x - nb + 0.5) / 0.5) : x < n - 0.45 ? 1 : 1 - sst((x - n + 0.45) / 0.45);
      st.wL = mixState(fl, gl, g); st.wR = mixState(fl, gl, g);
      beatBody(fr(x), p.bob, clip === 'bank' ? 1 - g : 1 - 0.6 * g);
      for (const [w, s] of [[st.wL, 1], [st.wR, -1]]) { w.elev += 0.03 * g * lnoise(seed + (s > 0 ? 1 : 2), ph, Math.max(2, Math.round(n))); w.billow += 0.05 * g * lnoise(seed + 7, ph, Math.round(2 * n) || 2); }
      const calm = o.calm ? 0 : 1, sl = sway(Math.max(2, Math.round(n / 2)), 0.06 * calm);
      st.tailY = sl; if (!st.tailV) st.tailV = Array(8).fill(0);
      st.roll += calm * 0.04 * lnoise(seed + 3, ph, Math.max(2, Math.round(n / 2)));
      st.hy = (o.look || 0) + calm * 0.25 * lnoise(seed + 4, ph, Math.max(2, Math.round(n / 2))); st.hp = calm * 0.08 * lnoise(seed + 5, ph, 3);
      st.tuck = 1;
      // (the long slow snake of a gliding dragon: the neck swings one way while the tail swings the other, a wave
      // running back down the tail; the head holds its line; the body rises and falls slowly with it. Under beats it is
      // smaller, the beats' own heave taking over)
      if (p.snake) {
        const sn = calm * p.snake * (0.4 + 0.6 * g), a = TAU * Math.max(1, Math.round(n / 3)) * ph;
        st.neckY += 0.22 * sn * Math.sin(a); st.hy -= 0.12 * sn * Math.sin(a);
        st.tailY = st.tailY.map((v, i) => v - sn * 0.06 * (0.5 + 0.5 * i / 7) * Math.sin(a - 0.5 * i));
        st.neckLift += 0.08 * sn * Math.sin(a + 1.6); st.tailV = st.tailV.map((v, i) => v - 0.03 * sn * Math.sin(a + 1.6 - 0.5 * i));
        st.bob += 0.07 * g * sn * Math.sin(a + 1.6); st.pitch -= 0.025 * g * sn * Math.cos(a + 1.6);
      }
      if (clip === 'bank') {
        const bk = o.bank === undefined ? 0.45 : o.bank;
        st.neckY = -bk * 0.7; st.hy += -bk * 0.3; st.tailY = st.tailY.map((v, i) => v + bk * 0.07 * (i / 7));
        st.wL.flex += clamp(bk, 0, 1) * 0.2; st.wR.flex += clamp(-bk, 0, 1) * 0.2;
      }
      if (clip === 'idle') {
        const a = ph * TAU * p.idleLaps, r = p.idleR;
        st.fx = -r * Math.cos(a); st.fz = r * Math.sin(a); st.yaw = a; st.roll += -0.3; st.neckY += 0.3; st.hy += 0.3;
        st.tailY = st.tailY.map((v, i) => v - 0.03 * (i / 7));
      }
      break;
    }
    case 'hover': {
      // hanging in the air (take-off and landing pass through it): body pitched up, a deep stroke swung fore and aft,
      // the tail hanging and curling for balance, hind legs let down, forelegs reaching
      const bph = fr(ph * p.hoverBeats);
      const w = dragonBeatWing(bph, p, p.amp * 1.15, p.mid + 0.1, { fwd: 0.5, flex: 0.9 });
      w.sweep += 0.3 * stroke(bph - 0.25, p.down); w.tip -= 0.25 * upFlex(bph, p.down);
      st.wL = w; st.wR = Object.assign({}, w);
      st.pitch = 0.75; beatBody(bph, p.bob * 1.4);
      st.tailLift = -0.6; st.tailV = st.tailV.map((v, i) => v - 0.06 - 0.02 * i);
      st.neckLift -= 0.6; st.hp = 0; st.tuck = 0.2; st.reach = 0.4;
      st.tailY = sway(2, 0.08);
      break;
    }
    case 'dive': case 'sweep': {
      // dive: wings half folded and swept back (a stoop), neck stretched, tail straight. sweep (Inferno Sweep): a long
      // low pass beating hard, the neck down and forward, the jaws pouring fire for 1.6 s (hit marks the fire's start)
      if (clip === 'dive') {
        const tr = (k) => lnoise(seed + k, ph, 8) * 0.03;
        const w = Object.assign({}, DW0, { elev: 0.15, sweep: 0.5, flex: 0.8, fold: 0.2, spread: 0.2, billow: 0.05 });
        st.wL = Object.assign({}, w, { elev: w.elev + tr(1) }); st.wR = Object.assign({}, w, { elev: w.elev + tr(2) });
        st.pitch = -0.3; st.neckLift = 0.25; st.hp = -0.15; st.tailV = Array(8).fill(0.015); st.tailY = sway(4, 0.03);
      } else {
        const hit = CLIPS.dragon.sweep.hit, x = ph * p.sweepBeats, bph = fr(x);
        const w = dragonBeatWing(bph, p, p.amp * 1.15, p.mid, { fwd: 0.3 });
        st.wL = w; st.wR = Object.assign({}, w); beatBody(bph, p.bob * 1.2);
        const fire = win(ph, hit - 0.04, hit + 0.02, 0.86, 0.92);
        st.neckLift += 0.5 * fire - 0.3 * bump(ph, 0, hit); st.hp = -0.55 * fire; st.jaw = fire * (0.85 + 0.1 * Math.sin(ph * TAU * 7));
        st.chestT += 0.05 * bump(ph, 0, hit); st.hy = 0.15 * Math.sin(ph * TAU * 2) * fire;
        st.tailY = sway(3, 0.06);
      }
      break;
    }
    case 'pullOut': {
      // the end of a dive: the wings flare open forward, the body swings up, two great beats climb away
      const k = ph, flare = keys(k, [[0, 0], [0.18, 1], [0.35, 0.6], [0.5, 0]]), bph = fr(clamp((k - 0.35) / 0.65) * 2);
      const stoop = Object.assign({}, DW0, { elev: 0.15, sweep: 0.5, flex: 0.8, fold: 0.2, spread: 0.2 });
      const fla = Object.assign({}, DW0, { elev: 0.55, sweep: -0.35, twist: -0.25, tip: -0.3, spread: 1, billow: 0.35 });
      let w = mixState(stoop, fla, sst(k / 0.18)); w = mixState(w, dragonBeatWing(bph, p, p.amp * 1.2), sst((k - 0.33) / 0.12));
      st.wL = w; st.wR = Object.assign({}, w);
      st.pitch = keys(k, [[0, -0.3], [0.2, 0.4], [0.5, 0.25], [1, 0]]); beatBody(bph, p.bob, ramp(k, 0.35, 0.45));
      st.tailLift = -0.3 * flare; st.reach = 0.5 * flare; st.tuck = 1 - 0.5 * flare;
      st.alt = lerp((o.low === undefined ? p.low : o.low) - p.hip * (p.scale || 1), ALT, sst(ramp(k, 0.15, 1)));
      break;
    }
    case 'attack': {
      // fire in the air (cooldown 1.2): the chest swells and the neck draws back and up, then the head is thrust
      // down and the jaws open wide as the fire pours (CLIPS.dragon.attack.at), sweeping a little, and close; one
      // easy wingbeat carries it through the cycle
      const hit = CLIPS.dragon.attack.hit, bph = ph;
      const w = dragonBeatWing(bph, p, p.amp * 0.75);
      st.wL = w; st.wR = Object.assign({}, w); beatBody(bph, p.bob * 0.7);
      // ([dragon6] on the simulation's cycle: the wind-up over 0 to hit (0.35 s), the neck drawn up and back in an S with
      // the nose raised and the chest filling (the ember seams swell: dragon.js), the release at hit, the S straightened
      // and the head thrust forward and down with the jaws wide, held while the fire pours, and the recovery to the
      // carried neck by 0.75; the same draw as the landed breath's)
      const draw = keys(ph, [[0, 0], [0.08, 0.35], [hit - 0.02, 1], [hit + 0.04, 0], [1, 0]]), fire = win(ph, hit - 0.02, hit + 0.03, 0.58, 0.72);
      // (p.breathK: how far the neck draws back and the head is thrown, the chest swells, the jaws gape)
      const bk = p.breathK || 1;
      // (the thrust: as the fire leaves, the drawn-back S straightens and the head is thrown forward at the target; the
      // page turns the neck and head toward it through the 'aim' channel)
      const dart = keys(ph, [[0, 0], [hit - 0.02, 0], [hit + 0.03, 1], [hit + 0.12, 0.85], [0.6, 0.6], [0.75, 0], [1, 0]]);
      st.neckLift += 0.8 * draw - 0.25 * dart; st.neckS = 1.0 * draw - 0.5 * dart; st.hp = 0.4 * draw - 0.55 * dart;
      st.chestT += 0.04 * draw * bk * bk; st.jaw = Math.min(1.3, (0.95 * fire + 0.12 * draw) * Math.sqrt(bk)); st.hy = 0.1 * Math.sin((ph - hit) * TAU * 1.5) * fire;
      st.tailY = sway(2, 0.05);
      break;
    }
    case 'walk': case 'perch': case 'breath': case 'roar': case 'land': case 'takeOff': case 'deathLanded':
      return dragonGround(clip, ph, p, o, st, ALT);
    case 'hit': {
      const j = keys(ph, [[0, 0], [0.12, 1], [0.4, 0.5], [1, 0]]), sd = hash(seed, 7) < 0.5 ? 1 : -1;
      const gl = dragonGlide(p);
      st.wL = Object.assign({}, gl, { elev: gl.elev + 0.4 * j, flex: 0.3 * j, spread: 1 - 0.3 * j });
      st.wR = Object.assign({}, gl, { elev: gl.elev + 0.3 * j, flex: 0.4 * j, spread: 1 - 0.4 * j });
      st.roll = sd * 0.25 * j; st.pitch = 0.15 * j; st.bob = -0.12 * j; st.neckY = sd * -0.5 * j; st.neckLift = 0.4 * j; st.hp = 0.3 * j; st.jaw = 0.6 * j; st.stab = 0.85 - 0.5 * j;
      st.tailV = Array.from({ length: 8 }, (_, i) => 0.08 * j * Math.sin(i * 0.8 - ph * 8)); st.tailY = Array.from({ length: 8 }, (_, i) => sd * 0.06 * j * (i / 7));
      break;
    }
    case 'death': return dragonDeath(ph, p, o, st, ALT);
    default: st.wL = dragonGlide(p); st.wR = dragonGlide(p);
  }
  return st;
}
// The landed dragon: walk (a heavy lateral-sequence walk: left hind, left fore, right hind, right fore, each foot
// planted for 65% of the cycle, so three are down at a time), the landed idle, breath, roar, landing and take-off
function dragonGround(clip, ph, p, o, st, ALT) {
  const seed = o.seed || 0, home = dragonFeet(p), k = p.scale || 1;
  st.stand = 1; st.tuck = 0; st.alt = 0; st.stab = 0.6;
  st.wL = dragonFold(); st.wR = dragonFold();
  st.feet = {}; for (const f in home) st.feet[f] = home[f].slice();
  st.tailLift = 0.1; st.neckLift = 0;
  const restTail = Array.from({ length: 8 }, (_, i) => (i < 3 ? 0 : -0.04));
  st.tailV = restTail.slice(); st.tailY = Array(8).fill(0);
  if (clip === 'walk') {
    const S = stride('walk', p), duty = p.duty, sweep = S * duty, offs = { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 };
    let bob = 0, rollT = 0;
    for (const f in offs) {
      const q = fr(ph - offs[f]), F = st.feet[f] = home[f].slice();
      if (q < duty) { F[2] += sweep * (0.5 - q / duty); }
      else {
        const u = (q - duty) / (1 - duty), e = sst(u);
        F[2] += sweep * (-0.5 + e); F[1] += 0.22 * k * Math.pow(Math.sin(PI * u), 0.8) * (f[1] === 'F' ? 1 : 0.55);   // ([dragon6] the hind foot lower: its knee stays under the hip) F[3] = 0.5 * Math.sin(PI * u); F[4] = -0.6 * Math.sin(PI * Math.min(1, u * 1.3));
        rollT += (f[0] === 'L' ? -1 : 1) * Math.sin(PI * u);          // the body rolls off the lifted foot
      }
      bob += Math.cos(TAU * (q / duty) * 0.5) * (q < duty ? 1 : 0);
    }
    // two dips a cycle as the weight passes over each stance, the shoulders and hips swinging alternately
    st.bob = -0.035 * k * Math.cos(TAU * 2 * ph) - 0.01 * k;
    st.roll = 0.035 * rollT; st.chestY = 0.08 * Math.sin(TAU * (ph - 0.25)); st.hipY = 0.08 * Math.sin(TAU * ph);
    st.pitch = 0.015 * Math.sin(TAU * 2 * ph + 1);
    // the head nods a little with the forefeet but holds its line; the tail sweeps in an S, a wave travelling back
    st.neckLift = 0.15 + 0.06 * Math.sin(TAU * 2 * ph - 0.6); st.neckY = -0.1 * Math.sin(TAU * (ph - 0.25)); st.hy = (o.look || 0) + 0.1 * lnoise(seed + 5, ph, 2);
    st.tailY = Array.from({ length: 8 }, (_, i) => 0.07 * (0.5 + i * 0.12) * Math.sin(TAU * (ph - 0.1 - i * 0.07)));
    st.tailLift = 0.15; st.tailV = Array.from({ length: 8 }, (_, i) => (i < 3 ? 0.01 : -0.03) + 0.015 * Math.sin(TAU * 2 * (ph - i * 0.05)));
    for (const w of [st.wL, st.wR]) { w.fold = 0.97; w.elev = 0.14 + 0.03 * Math.sin(TAU * 2 * (ph - 0.15)); }   // ([dragon6] carried a little high, clear of the thighs' swing)
    return st;
  }
  if (clip === 'perch') {
    // landed idle (p.perchLen s): breathing deep in the chest, the head swaying and looking, the tail tip twitching, a wing
    // shrugged half open and folded again, a yawn, a shift of weight; seeded
    const n = p.perchLen, t = ph * n;
    const breathe = Math.sin(ph * TAU * Math.round(n / 3.6));
    st.chestT = 0.012 * k * breathe; st.bob = 0.006 * k * breathe; st.crouch = 0.05;
    const nl = Math.round(n / 3), seg = ph * nl, i = Math.floor(seg), u = seg - i, g = (j) => (hash(seed + 21, ((j % nl) + nl) % nl) * 2 - 1);
    st.neckY = 0.5 * lerp(g(i - 1), g(i), sst(u / 0.35)); st.hy = 0.3 * lerp(g(i - 1), g(i), sst(u / 0.25)) + (o.look || 0);
    st.neckLift = 0.1 * lnoise(seed + 22, ph, 5); st.hp = 0.12 * lnoise(seed + 23, ph, 6);
    // (each moment starts late enough and ends early enough to lie wholly inside the loop, whatever its length)
    const ev = (kk, len) => { const at = 0.05 * n + hash(seed + 31, kk) * Math.max(0, 0.9 * n - len); return clamp((t - at) / len); };
    const yawn = ev(1, 2.4), shrug = ev(2, 3.0), shift = ev(3, 1.6), flick = ev(4, 0.8);
    st.jaw = 0.9 * win(yawn, 0.15, 0.4, 0.7, 0.9); st.neckLift += 0.35 * bump(yawn, 0, 1); st.hp += 0.4 * bump(yawn, 0.1, 0.9);
    const sk = win(shrug, 0, 0.35, 0.6, 1), side = hash(seed + 32, 0) < 0.5 ? st.wL : st.wR;
    Object.assign(side, mixState(side, Object.assign({}, DW0, { elev: 0.35, sweep: 0.5, flex: 0.6, fold: 0.35, spread: 0.6 }), sk));
    st.roll += 0.04 * Math.sin(shift * PI) * (hash(seed + 33, 0) < 0.5 ? 1 : -1); st.fx = 0;
    st.tailY = Array.from({ length: 8 }, (_, j) => 0.05 * lnoise(seed + 40, ph - j * 0.01, 4) * (0.4 + 0.1 * j) + (j > 5 ? 0.25 * bump(flick, 0, 1) * Math.sin(flick * TAU * 2) : 0));
    return st;
  }
  if (clip === 'breath' || clip === 'roar') {
    const roar = clip === 'roar', hit = CLIPS.dragon[clip].hit;
    // breath (the attack's cycle, 1.2 s): the chest swells over the 0.35 s wind-up (the seams glow), the neck rears
    // back, then at hit the head is thrown forward and the jaws pour fire, closing by 0.75; roar: it rears on its hind
    // legs, wings flung up and spread, jaws wide (its beat is in its middle)
    const draw = roar ? keys(ph, [[0, 0], [hit - 0.05, 1], [hit + 0.05, 0.2], [0.8, 0], [1, 0]]) : keys(ph, [[0, 0], [0.05, 0.15], [hit - 0.02, 1], [hit + 0.07, 0.15], [0.6, 0], [1, 0]]);
    const out = roar ? win(ph, hit - 0.04, hit + 0.03, 0.78, 0.9) : win(ph, hit - 0.02, hit + 0.05, 0.6, 0.75);
    // (the breath: the neck rears back in an S as the chest fills, then is thrown forward nearly level, the head a
    // little down, the jaws wide: the fire goes out ahead of it, not into the ground at its feet)
    st.chestT = 0.05 * k * draw; st.neckLift = (roar ? 0.5 : 0.9) * draw + (roar ? 0.6 : 0.05) * out; st.neckS = (roar ? 0.7 : 1.0) * draw;
    st.hp = (roar ? 0.25 : 0.4) * draw + (roar ? 0.4 : -0.18) * out; st.jaw = (roar ? 1 : 0.95) * out;
    if (!roar) st.pitch += 0.12 * draw - 0.04 * out;
    if (roar) {
      const rear = keys(ph, [[0, 0], [hit - 0.1, 0.7], [hit + 0.1, 1], [0.75, 0.9], [1, 0]]);
      st.pitch = 0.42 * rear; st.bob = 0.12 * k * rear;
      for (const f of ['LF', 'RF']) { st.feet[f][1] += 0.45 * k * rear; st.feet[f][2] -= 0.15 * k * rear; st.feet[f][3] = 0.8 * rear; }
      const up = Object.assign({}, DW0, { elev: 0.75, sweep: -0.2, flex: 0.2, spread: 0.9, billow: 0.2 });
      st.wL = mixState(dragonFold(), up, win(ph, 0.05, hit + 0.05, 0.75, 0.98)); st.wR = Object.assign({}, st.wL);
      // (the tail lifts against the rearing, so its tip clears the ground behind)
      st.tailLift = 0.6 * rear; st.tailV = Array.from({ length: 8 }, (_, i) => 0.03 * rear * (i > 3 ? 1 : 0));
    } else {
      st.crouch = 0.1 + 0.15 * out; st.pitch = 0.08 * draw - 0.06 * out;
      for (const w of [st.wL, st.wR]) { w.fold = 1 - 0.12 * draw; w.elev = 0.1 * draw; }
    }
    return st;
  }
  if (clip === 'deathLanded') {
    // collapses: the legs give on one side, it rolls onto its flank, the neck falls in an arc and the head strikes
    // last; a final breath goes out
    const sd = hash(seed, 9) < 0.5 ? 1 : -1, c = sst(ramp(ph, 0.1, 0.55)), hd = sst(ramp(ph, 0.4, 0.75));
    // (fig23: it rolls less, 0.15 rather than 0.35: rolled further, the hip on the low side sank to the ground and its
    // knee, turned down below it, went 0.05 under the ground; now it rests on the ground)
    st.crouch = 0.9 * c; st.roll = sd * 0.15 * c; st.bob = -(p.hip * k - 0.34) * c;
    // (the legs splay out under the falling weight rather than folding through the ground)
    st.stand = 1; st.tuck = 0; st.feet = {};
    // ([dragon6] the forefoot on the side the spread wing falls to reaches forward, not out under the wing's arm)
    const dnS = sd * (p.deathWingSide ?? 1) > 0 ? 'R' : 'L';
    for (const f in home) { const hind = f[1] === 'H', under = f === dnS + 'F'; st.feet[f] = [home[f][0] * (1 + (under ? 0.15 : hind ? 0.35 : 0.55) * c), home[f][1], home[f][2] * (1 + 0.1 * c) + (under ? 0.3 * k * c : hind ? 0.08 * k * c : 0)]; }
    // (the hind feet only a little out and a little forward, the knees turned down as the body sinks (poleY, the knee
    // pole's height): splayed wide with the knees up, the thigh and shin rose through the wing's root over the haunch,
    // 59 leg edges through the membrane a frame (dev: dmem), now 18, about as many as in the perched rest (15). Tucking the legs
    // instead sent the feet a tile into the ground)
    // (fig23: turned down to -0.35 rather than -0.6, the knees on the ground and not under it, with the roll above; leg
    // edges through the membrane 12.6 a frame, under the 14.8 of the perched rest)
    st.poleY = lerp(0.3, -0.35, c);
    st.neckLift = -0.15 * hd + 0.3 * bump(ph, 0, 0.3); st.neckY = sd * 0.4 * hd; st.hp = -0.1 * hd; st.stab = 0.6 * (1 - hd); st.jaw = 0.3 * hd;
    st.chestT = -0.03 * k * ramp(ph, 0.8, 1);
    st.tailY = Array.from({ length: 8 }, (_, i) => sd * 0.1 * c * (i / 7));
    // (it collapses onto one wing: the wing on the side it rolls to falls half open and lies spread on the ground; the
    // other stays furled over the back)
    const dn = Object.assign({}, DW0, { elev: p.deathWingElev ?? 0.3, sweep: 0.35, flex: 0.5, spread: 0.75, billow: -0.1 });
    if (sd * (p.deathWingSide ?? 1) > 0) st.wR = mixState(dragonFold(), dn, c); else st.wL = mixState(dragonFold(), dn, c);
    return st;
  }
  // land / take off (1.6 s each): fast heavy beats near the ground, the body pitched up, the legs reaching down
  // (hind first) or pushing off, the tail hanging for balance. Landing is the take-off with time running backwards
  // except that the legs reach rather than push
  const take = clip === 'takeOff', kk = take ? ph : 1 - ph, td = 0.22;
  const air = clamp((kk - td) / (1 - td)), x = kk * 3.2;
  // (near the ground the beats are shallower and held higher, so the long wings' tips clear it)
  const low = 1 - sst(ramp(kk, td, 0.85));
  const w = dragonBeatWing(fr(x), p, p.amp * (1.2 - 0.75 * low), p.mid + 0.1 + 0.55 * low, { fwd: 0.45, flex: 0.9 });
  const open = sst(ramp(kk, 0.02, td));
  st.wL = mixState(dragonFold(), w, open); st.wR = Object.assign({}, st.wL);
  st.alt = ALT * Math.pow(sst(air), 0.9);
  // (the feet stay planted until the body has risen clear, and the beats only bob it once the legs are drawn up,
  // so no foot swings through the ground)
  st.stand = 1 - sst(ramp(kk, td + 0.06, td + 0.3)); st.tuck = sst(ramp(kk, 0.4, 0.9)); st.reach = (take ? 0 : 0.5) * bump(kk, td + 0.1, 0.7);
  st.crouch = take ? keys(kk, [[0, 0], [0.15, 0.4], [td, 0.5], [td + 0.05, 0]]) : keys(kk, [[0, 0.1], [0.1, 0.35], [td, 0]]);
  st.pitch = (0.45 - 0.25 * low) * bump(kk, 0.05, 1) + 0.03 * stroke(fr(x) - 0.2, p.down) * open;
  st.bob = -p.bob * stroke(fr(x) - 0.07, p.down) * ramp(kk, td + 0.25, td + 0.45);
  // (the tail hangs for balance in the air but is carried up near the ground, where a long one would drag)
  st.tailLift = (-0.3 + (p.tailCarry ?? 1.2) * (1 - sst(clamp(st.alt / (2.2 * (p.scale || 1)))))) * bump(kk, 0.05, 1); st.neckLift = 0.2 * bump(kk, 0, 0.6);
  return st;
}
// The death in the air is an event (4.5 s): struck, a roar, the wings falter and one collapses; it spirals down,
// slams into the ground (CLIPS.dragon.death.hit), skids, the neck whips over and the head strikes after the body,
// the tail settles, the wings crumple over it, a last breath, and the head drops still
function dragonDeath(ph, p, o, st, ALT) {
  const seed = o.seed || 0, sd = hash(seed, 9) < 0.5 ? 1 : -1, k = p.scale || 1, imp = CLIPS.dragon.death.hit;
  const f = clamp((ph - 0.06) / (imp - 0.06)), after = clamp((ph - imp) / (1 - imp));
  const jolt = keys(ph, [[0, 0], [0.03, 1], [0.1, 0.5], [0.2, 0]]);
  // the fall: a sinking spiral, a quarter turn and a bit, faster at the end
  st.alt = ph < imp ? lerp(ALT, 0, f * f) : 0;
  const a = f * 1.6 * sd; st.yaw = a; st.fx = sd * 0.8 * (1 - Math.cos(f * 1.6)); st.fz = 1.4 * Math.sin(f * 1.6);
  st.roll = sd * (0.25 * jolt + 0.45 * sst(f)); st.pitch = 0.3 * jolt - 0.15 * sst(f);
  // falling: one wing beats raggedly, the other folds half and flaps loose
  const rag = dragonBeatWing(fr(ph * 9), p, p.amp * (1 - f) * 0.9 + 0.1, p.mid + 0.2);
  const loose = Object.assign({}, DW0, { elev: 0.5 + 0.25 * Math.sin(ph * 40) * (1 - f), sweep: 0.3, flex: 0.6, fold: 0.35 * f, spread: 0.5, billow: -0.2 });
  st.wL = sd > 0 ? rag : loose; st.wR = sd > 0 ? loose : rag;
  st.neckLift = 0.6 * jolt - 0.2 * f; st.jaw = 0.9 * win(ph, 0, 0.04, 0.2, 0.3); st.hp = 0.4 * jolt; st.stab = 0.85 * (1 - f);
  st.tuck = 1; st.reach = 0;
  st.tailV = Array.from({ length: 8 }, (_, i) => 0.1 * Math.sin(ph * 25 - i * 0.7) * (1 - f) * 0.5);
  st.tailY = Array.from({ length: 8 }, (_, i) => sd * -0.05 * f * (i / 7));
  // (the legs reach for the ground in the last moments of the fall, splayed, the feet turned with the body; legs set
  // under the body ([dragon6]) splay as wide as the old sprawl's did. The footholds are in the root's frame, which
  // already carries fx and fz: adding them again sent the feet a body length off in the skid, legs through each other)
  const legsOut = (yaw, fx, fz) => { const H0 = dragonFeet(p), yq = R.yawL(yaw), o2 = {};
    // (the hind feet less splayed than the fore and set a little forward, and after the impact the knees turned down
    // (poleY): splayed as wide as the forefeet with the knees up, the shins cut through the wing's root at the tail and
    // the thighs through it over the haunch, 52 leg edges a frame through the membrane, now 15)
    for (const f in H0) { const hind = f[1] === 'H', q = qrot(yq, [H0[f][0] * (p.legs === 'under' ? (hind ? 1.6 : 2.5) : 1.5), 0, H0[f][2] * 1.1 + (hind ? 0.12 * k : 0)]); o2[f] = [q[0], H0[f][1], q[2]]; } return o2; };
  // (in the air they only swing down from the tuck; the feet are set on the ground at the impact itself, where the
  // slam hides the change: blending the tucked limbs into the planted ones in the air turns them through each other)
  if (ph < imp) { st.reach = 0.5 * sst(1 - st.alt / (1.4 * k)); const sp = sst(1 - st.alt / (0.8 * k)); if (sp > 0) { st.stand = sp; st.tuck = 1 - sp; st.feet = legsOut(st.yaw, st.fx, st.fz); } }
  if (ph >= imp) {
    // impact and the skid: the body comes to rest on its belly and side, the neck whips forward over and the head
    // slams after it, the tail lashes once
    const slam = keys(after, [[0, 1], [0.06, 0], [0.12, 0.35], [0.2, 0], [1, 0]]);
    st.alt = 0; st.fz = 1.4 * Math.sin(1.6) + 1.2 * k * sst(after / 0.25); st.fx = sd * 0.8 * (1 - Math.cos(1.6));
    st.yaw = 1.6 * sd + 0.25 * sd * sst(after / 0.25);
    // (lying on its belly and side: the trunk's centre about its own half depth above the ground)
    // (fig23: the trunk a little higher, 0.42 rather than 0.34, so that the knees, turned down under it, rest on the
    // ground: lower, the knee on the side it lies on went 0.035 under it; the hind legs cross the membrane a little
    // less for it, 13.1 edges a frame)
    st.bob = -(p.hip * k - 0.42) + 0.12 * k * slam; st.roll = sd * lerp(0.45, 0.4, sst(after / 0.2)); st.pitch = lerp(-0.15, 0.02, sst(after / 0.12));
    const whip = keys(after, [[0, 0], [0.08, 1], [0.18, -0.3], [0.3, 0], [1, 0]]);
    st.neckLift = 0.25 - 0.45 * sst(after / 0.2) + 0.4 * whip - 0.1 * keys(after, [[0.5, 0], [0.62, 1], [0.7, 0.85], [0.9, 1], [1, 1]]);
    st.neckY = sd * (0.6 * sst(after / 0.3)); st.hp = -0.3 * sst(after / 0.2); st.stab = 0; st.jaw = 0.35 * sst(after / 0.3) + 0.25 * bump(after, 0.55, 0.75);
    st.chestT = 0.05 * k * bump(after, 0.5, 0.75);                     // the last breath, out
    const lash = keys(after, [[0, 0], [0.1, 1], [0.3, -0.4], [0.5, 0], [1, 0]]);
    // (the tail goes from how it trailed in the fall to how it lies over the first instants, not in a frame)
    const tk = sst(after / 0.12);
    st.tailLift = 0.25 * tk; st.tailV = Array.from({ length: 8 }, (_, i) => 0.02 * tk + 0.06 * lash * Math.sin(i * 0.6));
    st.tailY = Array.from({ length: 8 }, (_, i) => sd * lerp(-0.05 * (i / 7), 0.12 * (i / 7) + 0.08 * lash * Math.sin(i * 0.5 + 0.5), tk));
    const crumple = sst(after / 0.35);
    st.wL = mixState(st.wL, Object.assign({}, DW0, { elev: sd > 0 ? -0.2 : 0.8, sweep: 0.4, flex: 0.7, fold: 0.45, spread: 0.4, billow: -0.3 }), crumple);
    st.wR = mixState(st.wR, Object.assign({}, DW0, { elev: sd > 0 ? 0.8 : -0.2, sweep: 0.5, flex: 0.8, fold: 0.5, spread: 0.3, billow: -0.3 }), crumple);
    // (the legs come down splayed under the fallen body, the feet on the ground round it, turned with it)
    st.stand = 1; st.tuck = 0; st.reach = 0; st.poleY = lerp(0.3, -0.6, sst(after / 0.3)); st.feet = legsOut(st.yaw, st.fx, st.fz);
  }
  return st;
}
RIGS.dragon = {
  skeleton: dragonSkeleton,
  pose(clip, ph, p, o) { const P = poser(p._skel || (p._skel = dragonSkeleton(p))), st = dragonState(clip, ph, p, o); applyDragon(P, p, st, clip === 'bank' ? Object.assign({}, o, { bank: o.bank === undefined ? 0.45 : o.bank }) : o); return P.out; },
  stride(clip, p) { return clip === 'walk' ? p.stride : 0; },
  dur(clip, p) { const b = p.beat; return { flap: p.flapBeats / b, cruise: p.cruiseLen / b, idle: p.idleLen / b, bank: 3 / b, hover: p.hoverBeats / (b * 1.3), walk: p.stride / p.walkSpeed, perch: p.perchLen, sweep: p.sweepBeats / (b * 1.25) }[clip] || 1; },
  cycle(clip, p) { return clip === 'flap' ? 1 / p.beat : clip === 'hover' ? 1 / (p.beat * 1.3) : 0; },
  wingTest: () => ({ clip: 'flap', tipL: 'f1bL', tipR: 'f1bR', shL: 'humL', body: 'body', head: 'head', down: 1, fold: 0.85, stab: 1 }),
  extraChecks(p) { return footSlide(p, 'walk', ['ftoesL', 'ftoesR', 'htoesL', 'htoesR'], p.walkSpeed); },
};
CLIPS.dragon = {
  idle: { dur: 0, loop: true, note: 'in the air: slow circling beats and glides over the spot' },
  cruise: { dur: 0, loop: true, note: 'travelling: beats then a long glide, with momentum' },
  flap: { dur: 0, loop: true, note: 'steady beating' },
  bank: { dur: 0, loop: true, note: 'a gliding turn, head leading, tail wide (o.bank)' },
  hover: { dur: 0, loop: true, note: 'hanging in the air' },
  dive: { dur: 1, loop: true, note: 'the stoop (hold)' },
  pullOut: { dur: 1.8, loop: false, note: 'out of a dive and climbing' },
  sweep: { dur: 0, loop: false, hit: 0.18, note: 'Inferno Sweep: a hard-beating low pass, fire from hit for 1.6 s' },
  // ([dragon6] the simulation's attack cycle: a wind-up of 0.35 s before the shot and 0.55 s after it in the 1.2 s
  // cooldown, so the flame leaves the jaws at 0.35 / 1.2 of the clip, its declared hit, and the recovery ends by 0.75;
  // no `at`: pose() would shift the loop's phase by it, which the old clips used to put their flame at phase 0)
  attack: { dur: 1.2, loop: true, hit: 0.29, note: 'fire in the air: wind-up to hit, the flame leaves the jaws at hit, recovery to 0.75' },
  hit: { dur: 0.6, loop: false, note: 'flinch in the air' },
  death: { dur: 4.5, loop: false, hit: 0.5, note: 'shot down: falls, impact at hit, skids, lies still' },
  walk: { dur: 0, loop: true, note: 'landed: a lateral-sequence walk, stride p.stride' },
  perch: { dur: 0, loop: true, note: 'landed idle' },
  breath: { dur: 1.2, loop: true, hit: 0.29, note: 'landed fire breath: the chest swells and the neck rears to hit, the flame at hit, recovery to 0.75' },
  roar: { dur: 1.2, loop: false, hit: 0.35, note: 'rears on its hind legs, wings flung up' },
  land: { dur: 1.6, loop: false, note: 'from flying height to standing' },
  takeOff: { dur: 1.6, loop: false, note: 'from standing to flying height' },
  deathLanded: { dur: 2.5, loop: false, note: 'collapses where it stands' },
};
// the Elder Dragon: span 5.2, nose to tail 4.6 (head 0.6, neck 1.0, torso 1.5, tail 1.5), shoulder 1.0 landed,
// flies at 3.9; 0.6 beats a second
// (the bull: the body at 1.25 the first cut's, a barrel of a trunk under a long S of neck and a tail of one and a
// quarter body lengths; wings of span about 7.2 on four long fingers; a slow heavy beat that heaves the whole trunk)
// ([dragon6] hip 0.6 with the withers 0.08 higher, the legs set under the body ('under'), the tail drooping to a heavy
// counterweight, a longer head, and the wings' furl (foldA, searched for: the wrist beside the neck's root, the fingers
// laid back along the flank to the hip, clear of the thighs' swing) instead of the bundles standing over the back)
PRESETS.dragon = {
  rig: 'dragon', kind: 'dragon', snake: 1, span: 7.5, scale: 1.25, hip: 0.6, withers: 0.08, legs: 'under', tailDroop: 0.06, foldA: [0.628, -0.324, 0.762, 0.276, 0.045, 0.202, 0.472, -1.178, 0.021], glideSweep: -0.12, glideFlex: 0.0, headL: 0.82, tail: 2.6, neckK: 1.0, shX: 0.14, shY: 0.16, legW: 1,
  hum: 0.62, fore: 0.95, fingers: [[0.3, 1.6], [-0.3, 2.0], [-0.95, 1.95], [-1.6, 1.7]],
  fwd: 0.55, tipDn: 0.32, upClose: 0.65, cup: 0.4, breathK: 1.6,
  // (alt: the model's meta.fly; the page flies a model that lands at fly x its draw scale (1.15), so 3.0 puts the body
  // about 3.45 tiles up, just above the Roc's 3.3 and below the Dreadnought's 3.95: at 3.9 its ring lay a wing's
  // length below it on the screen)
  alt: 3.0, low: 1.2, beat: 0.65, down: 0.6, amp: 0.95, mid: 0.12, flex: 1.35, bob: 0.32,
  flapBeats: 2, cruiseBeats: 2, cruiseLen: 6, idleBeats: 2, idleLen: 9, idleLaps: 1, idleR: 1.8, hoverBeats: 2, sweepBeats: 2,
  // ([beasts6] the stride shortened from 2.2, longer than the trunk itself: each hind foot landed in its forefoot's
  // arm; three feet down 70% of the time, a slow heavy walk)
  stride: 1.6, duty: 0.7, walkSpeed: 1.7, perchLen: 9, speed: 3.1, radius: 1.1, cd: 1.2,
};

// foot slide over a walking clip: each foot's world position while it is planted (in the ground's frame, the body
// carried forward at speed), the drift reported in tiles per stance
export function footSlide(p, clip, feet, speed) {
  const sk = skeleton(p), D = clipDur(clip, p), n = 300, tr = {};
  for (const f of feet) tr[f] = [];
  for (let i = 0; i <= n; i++) {
    const W = fk(sk, pose(clip, i / n, p, { seed: 1 })), dz = speed * D * i / n;
    for (const f of feet) tr[f].push([W[f].p[0], W[f].p[1], W[f].p[2] + dz]);
  }
  let worst = 0, low = 1e9;
  for (const f of feet) {
    const ys = tr[f].map((q) => q[1]), y0 = Math.min(...ys); low = Math.min(low, y0);
    let run = null;
    for (const q of tr[f]) {
      if (q[1] < y0 + 0.006) { if (!run) run = q; else worst = Math.max(worst, Math.hypot(q[0] - run[0], q[2] - run[2])); }
      else run = null;
    }
  }
  return [{ text: clip + ': foot slide while planted at most ' + worst.toFixed(4) + ' tiles (stride ' + stride(clip, p).toFixed(2) + ', ' + (stride(clip, p) / D).toFixed(2) + ' tiles/s); lowest foot ' + low.toFixed(3), fail: worst > 0.01 }];
}

// ================================================================================================================ SWARM
// The Stinger Swarm (sheet U13): nine hornets, each one bone (h0..h8: thorax, placed and turned per frame) with a
// gaster bone (h0g: the abdomen, curled forward to sting) and two blur bones (h0wL / h0wR: the plane of each wing's
// stroke). A hornet beats its wings about a hundred times a second: no frame rate can show that, so the wings are
// not animated as wings. The artist draws, on each blur bone, a translucent disc (a fan of about 120 degrees, the
// stroke's sweep, tinted toward team colour, densest at its two edges where a real wing dwells at each reversal,
// thinnest in the middle), plus at LOD 0 a faint membrane card at a random point of the stroke. The blur bones
// shimmer by a few degrees at a rate no loop can show as a beat. The whole look is the cloud's choreography.
const SW = { n: 9 };
const swN = (p) => p.n || SW.n;   // (p.n: how many hornets; nine by default)
function swarmRest(i, n = SW.n) {
  // a loose ball: a golden-angle spiral on a sphere of radius 0.42, squashed in height (the cloud fills the unit's
  // footprint: radius 0.4 at the 1.15 draw scale)
  const k = (i + 0.5) / n, y = 1 - 2 * k, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r * 0.42, y * 0.2, Math.sin(a) * r * 0.42];
}
function swarmSkeleton(p) {
  const B = Bones();
  B('root', null, [0, 0, 0], [0, 0.1, 0]);
  for (let i = 0; i < swN(p); i++) {
    const c = swarmRest(i, swN(p)), L = p.len;
    B('h' + i, 'root', c, v3.add(c, [0, 0, L * 0.35]));
    // (p.mini: small insects, one bone each: a body, its wing blur rigid on it; nothing on them is big enough to see bend)
    if (p.mini) continue;
    B('h' + i + 'g', 'h' + i, v3.add(c, [0, 0, -L * 0.12]), v3.add(c, [0, -L * 0.08, -L * 0.62]));
    B('h' + i + 'wL', 'h' + i, v3.add(c, [0.012, L * 0.12, L * 0.05]), v3.add(c, [p.span * 0.5, L * 0.14, -L * 0.15]));
    B('h' + i + 'wR', 'h' + i, v3.add(c, [-0.012, L * 0.12, L * 0.05]), v3.add(c, [-p.span * 0.5, L * 0.14, -L * 0.15]));
    // (p.mand: the mandibles on bones of their own, opening for the sting)
    if (p.mand) for (const [S, s] of SIDES) B('h' + i + 'm' + S, 'h' + i, v3.add(c, [0.0625 * s * L, -0.094 * L, 0.385 * L]), v3.add(c, [0.04 * s * L, -0.17 * L, 0.46 * L]));
  }
  return { bones: B.bones, rig: 'swarm' };
}
// where hornet i is in the idle cloud at loop phase u (0..1 of p.idleLen seconds): orbiting the centre on its own
// tilted circle, progressing in darts (a quick straight-ish burst, then hanging nearly still), with a fine tremble.
// Each has its own number of laps and of darts per loop, so no two move together and nothing repeats inside a loop
function swarmIdlePos(i, u, p, seed, short) {
  // (short: the slower one-lap version that loops inside a one-second clip, for the hornets not striking)
  const h = (k) => hash(seed * 31 + i, k), laps = short ? 1 : 2 + (h(1) < 0.5 ? 0 : 1);
  const DM = [5, 9, 7, 12, 6, 11, 8, 13, 10, 14, 4, 15], m = short ? 2 + (i % 2) : i < 9 ? DM[(i + Math.floor(h(2) * 9)) % 9] : DM[9 + (i % 3)];
  const off = h(9), dart = (x) => { const f = fr(x), j = Math.floor(x); return j + sst(clamp(f / (0.22 + 0.2 * h(3)))); };
  const P = (dart(u * m + off) - dart(off)) / m, th = h(4) * TAU + (h(5) < 0.5 ? 1 : -1) * TAU * laps * P;
  const r = 0.34 + 0.16 * h(6) + 0.07 * lnoise(seed * 31 + i + 100, u, m), tilt = (h(7) - 0.5) * 1.3, az = h(8) * TAU;
  let q = [Math.cos(th) * r, 0.03 * lnoise(seed * 31 + i + 200, u, m), Math.sin(th) * r];
  q = qrot(qm(R.yawL(az), qax(1, 0, 0, tilt)), q);
  const tr = (k) => 0.012 * lnoise(seed * 31 + i + 300 + k, u, 60);
  return [q[0] + tr(0), q[1] * 0.8 + tr(1) + 0.02 * Math.sin(u * TAU * 3 + i), q[2] + tr(2)];
}
// moving: strung out behind three leaders. Each hornet holds its own station in the stream (seeded: how far back,
// how far out) and wanders off it in layered, uneven motion like the idle's: a slow drift (two noise octaves, its own
// rates), now and then a dart forward to catch up or a check that lets it fall back, and a fine tremble. Nothing is a
// plain sine, and no two hornets share a rhythm, so the stream never reads as a wave passing down a rope
function swarmMovePos(i, u, p, seed) {
  const lead = i < 3, h = (k) => hash(seed * 31 + i + 500, k), S = seed * 31 + i + 600;
  const r = lead ? 0 : (i - 3 + h(1) * 0.9) / (swN(p) - 3);                   // 0 at the front .. 1 at the tail
  const z0 = lead ? 0.36 - 0.09 * i : 0.16 - r * p.stream, x0 = lead ? (i - 1) * 0.17 : (h(2) - 0.5) * 0.2, y0 = lead ? 0.03 * (i - 1) : (h(3) - 0.5) * 0.1;
  const wide = 0.05 + 0.12 * r;                                             // the tail wanders more than the head
  const n1 = [3, 4, 5, 3, 4, 5, 6, 3, 5][i % 9], n2 = [7, 9, 11, 8, 10, 13, 9, 12, 7][(i + Math.floor(h(4) * 9)) % 9];
  const x = x0 + wide * (0.8 * lnoise(S, u, n1) + 0.35 * lnoise(S + 1, u, n2));
  const y = y0 + (0.6 * wide) * (0.8 * lnoise(S + 2, u, n1 + 1) + 0.35 * lnoise(S + 3, u, n2 + 2));
  // surges: a dart ahead and a drop back, each at its own seeded moment in the loop
  const t1 = h(5), t2 = fr(h(5) + 0.35 + 0.3 * h(6)), surge = 0.09 * bumpW(u, t1, 0.18) - 0.07 * bumpW(u, t2, 0.25);
  const z = z0 + surge + 0.04 * lnoise(S + 4, u, n2);
  const tr = (k) => 0.008 * lnoise(S + 10 + k, u, 40);
  return [x + tr(0), y + tr(1), z + tr(2)];
}
// a bump of width w centred on c, wrapping round the loop
const bumpW = (u, c, w) => { const d = Math.abs(fr(u - c + 0.5) - 0.5) / (w * 0.5); return d < 1 ? 0.5 + 0.5 * Math.cos(PI * d) : 0; };
function swarmPose(clip, ph, p, o) {
  const P = poser(p._skel || (p._skel = swarmSkeleton(p))), seed = o.seed || 0, ALT = o.alt === undefined ? p.alt : o.alt;
  P.set('root', QI, [0, ALT, 0]);
  const D = clipDur(clip, p), idleD = clipDur('idle', p);
  // the absolute time inside the idle loop that a clip at phase ph corresponds to (other clips keep the cloud alive
  // by borrowing its motion)
  const short = clip === 'attack';
  const posAt = (i, u, kind) => kind === 'move' ? swarmMovePos(i, fr(u), p, seed) : swarmIdlePos(i, fr(u), p, seed, short);
  if (p.cloud) return swarmCloudPose(P, clip, ph, p, o, ALT);
  for (let i = 0; i < SW.n; i++) {
    const rest = swarmRest(i), name = 'h' + i;
    let kind = clip === 'flap' ? 'move' : 'idle', u = clip === 'flap' || clip === 'idle' || short ? ph : ph * D / idleD;
    let pos = posAt(i, u, kind), du = kind === 'move' ? 0.02 : 0.03 * 6 / p.idleLen;
    let vel = v3.sub(posAt(i, u + du, kind), posAt(i, u - du, kind));
    let pitch = kind === 'move' ? -0.35 : 0.12, roll = 0, curl = kind === 'move' ? 0.05 : 0.25, spin = 0;
    if (kind === 'move') vel = v3.add(vel, [0, 0, p.speed * D * 2 * du]);
    if (clip === 'attack') {
      // two stings a cycle (cooldown 0.5): the even hornets dart at the first, the odd at the second; each darts
      // forward and down at the target, stings with the gaster curled under (CLIPS.swarm.attack.at and +0.5),
      // and swirls back into the cloud by 0.4 s
      const half = i % 2 === 0 ? 0 : 0.5, k = fr(ph - half) * 2;              // 0..2 over the cycle, this hornet's dart in 0..1
      if (k < 1) {
        const T = [0.05 * (i % 3 - 1), -(ALT - 0.35), 0.75 + 0.05 * (i % 2)], hk = CLIPS.swarm.attack.at * 2;
        const go = k < hk ? sst(k / hk) : 1 - sst((k - hk) / 0.55);
        const back = posAt(i, u, 'idle');
        pos = v3.lerp(back, T, go);
        if (k > hk) pos = v3.add(pos, v3.mul([0.12 * Math.sin((k - hk) * 6 + i), 0.05 * Math.sin((k - hk) * 9), 0], bump(k, hk, 1)));
        // (heading and pitch turn to the dart only while it is under way, so the cloud's own motion resumes smoothly)
        const m = Math.min(1, go * 3);
        // (after the sting it backs off still facing the target, as a hornet does, rather than turning tail)
        vel = v3.lerp(vel, v3.mul(v3.sub(T, back), 0.3), m);
        pitch = lerp(pitch, k < hk ? -0.6 : -0.6 + 0.9 * sst((k - hk) / 0.3), m); curl = lerp(curl, -1.1 * bump(k, hk - 0.12, hk + 0.18) + 0.25, m);
      }
    }
    if (clip === 'hit' && i === Math.floor(hash(seed, 3) * SW.n)) {
      // one hornet knocked tumbling, dropping and climbing back into the cloud
      const j = bump(ph, 0, 1); pos = v3.add(pos, [0.08 * j, -0.22 * j, -0.05 * j]); roll = ph * TAU * 1.5 * (1 - sst(ph)); spin = 1.2 * j;
    }
    if (clip === 'death') {
      // the cloud bursts outward and every hornet drops, spinning, to the ground at its own moment
      const h = (k) => hash(seed * 31 + i, k), t0 = 0.05 + 0.25 * h(11), k = clamp((ph - t0) / (1 - t0));
      const out = v3.norm(v3.add(rest, [0, 0.05, 0])), burst = sst(ph / 0.3);
      pos = v3.add(pos, v3.mul(out, 0.35 * burst));
      pos[1] = lerp(pos[1], -ALT + 0.03, k * k);
      roll = k * (3 + 4 * h(12)); spin = k * (2 + 3 * h(13)); curl = 0.6 * k;
      if (k >= 1) { roll = PI * 0.5 * (h(14) < 0.5 ? 1 : -1); spin = h(15) * TAU; }
    }
    const yaw = Math.atan2(vel[0], vel[2]) + spin, flat = Math.hypot(vel[0], vel[2]);
    // (hanging still, a hornet keeps its last heading: velocity over a wide window gives that; it pitches with its
    // climb, nose down to fly fast)
    pitch += clamp(Math.atan2(vel[1], flat + 1e-6) * 0.5, -0.5, 0.5);
    P.set(name, qm(R.yawL(yaw), R.pitchUp(pitch), R.rollR(roll)), v3.sub(pos, rest));
    P.set(name + 'g', R.tailUp(-curl));
    // the stroke plane shimmers (the blur discs): a fast tremble that no loop shows as a beat
    const dead = clip === 'death' ? sst(clamp((ph - 0.1) / 0.5)) : 0, sh = 0.07 * Math.sin(ph * TAU * Math.max(1, Math.round(D * 13.3)) + i * 1.7) * (1 - dead);
    for (const [S, s] of SIDES) P.set(name + 'w' + S, qm(R.raise(s, 0.1 + sh - 0.5 * dead), R.back(s, 0.25 * dead)));
  }
  return P.out;
}
// The tight cloud (p.cloud, the second approach): the hornets share the cloud's motion and each keeps a little of its
// own. The whole cloud drifts on a slow seeded wander and its outline breathes (every hornet's distance from the
// centre scaled together); a gust runs through it, each hornet taking it a moment after the one before, so a ripple
// crosses the cloud; each hornet still darts on its own small orbit. Moving, the cloud stretches along its course and
// leans into it. Attacking, the whole cloud dives at the target at each sting (two a cycle), the hornets nearest the
// front first, squeezing into a spear toward the target and opening out again as it pulls back up
// a hornet's place in the ball: three layers by height (the lower ones show under the upper from the game camera),
// spread round each layer by the golden angle, the layers swaying against each other; each hornet wanders round its own place
// in darts (a quick burst, then hanging), with a fine tremble. D: the clip's seconds (whole cycles per loop)
function swarmBallPos(i, u, p, seed, n, D) {
  const h = (k) => hash(seed * 31 + i, k), layer = i % 3, ny = [-1, 0, 1][layer];
  const a0 = i * 2.39996 + h(1) * 0.4, turn = [1, -1, 1][layer] * 0.35 * Math.sin(TAU * u);   // (the layers sway against each other)
  // (p.core: a dense core thinning to stragglers, so a cloud of small insects has a shape at the game camera: the
  // distance out drawn toward the middle, one in eleven flung wide; the height falls off with it, a lens of insects)
  const rc = p.core ? 0.1 + 0.95 * Math.pow(h(3), 1.8) + (i % 11 === 5 ? 0.3 : 0) : 1;
  const r = p.ballR * [0.85, 1, 0.8][layer] * (p.core ? rc : 0.75 + 0.3 * h(3));
  const home = [Math.cos(a0 + turn) * r, ny * p.ballH * (p.core ? 0.35 + 0.65 * Math.min(1, rc) : 1) + 0.03 * (h(4) - 0.5), Math.sin(a0 + turn) * r];
  const m = Math.max(1, Math.round([5, 7, 9, 11, 6, 8, 10, 13, 4, 12, 3, 14][i % 12] * D / 6)),   // (each its own number of darts a loop)
    dart = (x) => { const f = fr(x), j = Math.floor(x); return j + sst(clamp(f / (0.35 + 0.2 * h(6)))); };
  // (each dart carries the hornet about a third of the way round its wander circle to a new place, K whole turns a
  // loop so the loop closes; a whole turn a dart would bring it back where it was, a loop too quick for the eye and
  // for the baked frames)
  const K = Math.max(1, Math.round(m * 0.3));
  // (when the darts fall: a seeded offset; among many small insects, those sharing a number of darts are set apart by the
  // the loop shared out evenly, so no two dart in step by chance)
  const o8 = p.mini ? fr(Math.floor(i / 12) / Math.ceil(n / 12) + 0.02 * h(8)) : h(8);
  const ang = h(7) * TAU + TAU * K / m * (dart(u * m + o8) - dart(o8)) * (h(9) < 0.5 ? 1 : -1);
  const w = p.wander * (0.7 + 0.6 * h(10));
  // (p.weave: small insects weave as well as tremble, a quicker wobble of a few of their own lengths)
  const tr = (k) => (p.tremble || 0.01) * lnoise(seed * 31 + i + 300 + k, u, Math.max(4, Math.round(D * 10))) + (p.weave || 0) * lnoise((seed * 31 + i) * 3 + 600 + k, u, Math.max(4, Math.round(D * (p.weaveHz || 3))));
  return [home[0] + Math.cos(ang) * w + tr(0), home[1] + 0.4 * w * Math.sin(ang * 2) + tr(1), home[2] + Math.sin(ang) * w + tr(2)];
}
function swarmCloudPose(P, clip, ph, p, o, ALT) {
  const seed = o.seed || 0, NH = swN(p), D = clipDur(clip, p), idleD = clipDur('idle', p), move = clip === 'flap', atk = clip === 'attack';
  const u0 = clip === 'flap' || clip === 'idle' || atk ? ph : ph * D / idleD, cyc = (x) => Math.max(1, Math.round(D * x));
  const shared = (u, lag) => {
    const v = u - lag;
    return { c: [0.07 * lnoise(seed + 1, v, cyc(0.5)), 0.05 * lnoise(seed + 2, v, cyc(0.67)), 0.07 * lnoise(seed + 3, v, cyc(0.5))], s: 1 + p.breathe * lnoise(seed + 4, v, cyc(0.7)) };
  };
  const posAt = (i, u) => {
    const own = swarmBallPos(i, fr(u), p, seed, NH, atk ? 1 : move ? p.moveLen : p.idleLen), h = hash(seed * 31 + i, 21), sh = shared(fr(u), 0.012 * i + 0.02 * h);
    // (attacking, the cloud draws in tight over its prey: p.tight of its size)
    let q = v3.mul(own, sh.s * (atk ? p.tight || 1 : 1));
    // (in flight a teardrop along the course: round at the front, drawn to a point behind; p.stretch, 1.7 by default,
    // how long it draws out)
    if (move) { const z = q[2] * (p.stretch || 1.7), k = clamp(1 + Math.min(0, z) / (0.95 * (p.stretch || 1.7) / 1.7), 0.25, 1); q = [q[0] * k, q[1] * k, z + 0.05]; }
    return v3.add(q, sh.c);
  };
  for (let i = 0; i < NH; i++) {
    const rest = swarmRest(i, NH), name = 'h' + i;
    // (the heading follows the velocity over a third of a second either side in the cloud, so the body turns with
    // the dart's course rather than with each of its wiggles)
    let pos = posAt(i, u0), du = move ? 0.02 : atk ? 0.03 : 0.055 * 6 / p.idleLen;
    let vel = v3.sub(posAt(i, u0 + du), posAt(i, u0 - du));
    let pitch = move ? -0.35 : 0.12, roll = 0, curl = move ? 0.05 : 0.25, spin = 0, gape = 0;
    if (move) vel = v3.add(vel, [0, 0, p.speed * D * 2 * du]);
    if (atk) {
      const T = [0, -(ALT - 0.35), 0.7], hk = CLIPS.swarm.attack.at * 2;
      // (the order in the dive: those already ahead and low go first)
      // (the stings staggered in time: each hornet's dive delayed by its rank and a seeded jitter, so they never all
      // arrive at once and pile up on the target)
      const back = posAt(i, u0), rank = clamp(0.5 - back[2] * 1.2 + back[1] * 0.6, 0, 1), k = fr(ph * 2 - 0.2 * rank - 0.08 * hash(seed * 31 + i, 23));
      const go = k < hk ? sst(k / hk) : 1 - sst(clamp((k - hk) / 0.6));
      // (a spear: each hornet heads for the target with its offset from the centre squeezed to a third, the front ones
      // reaching it, the rear stopping short; at the end the front ones thrust in with the sting)
      const tgt = v3.add(T, v3.mul(back, 0.45)), thrust = (1 - rank) * 0.06 * bump(k, hk - 0.06, hk + 0.08);
      pos = v3.add(v3.lerp(back, tgt, go * (0.9 - 0.35 * rank)), [0, -thrust, thrust]);
      const m = Math.min(1, go * 3);
      vel = v3.lerp(vel, v3.mul(v3.sub(T, back), 0.3), m);
      pitch = lerp(pitch, k < hk ? -0.7 : -0.7 + 0.9 * sst((k - hk) / 0.3), m); curl = lerp(curl, -1.1 * bump(k, hk - 0.1, hk + 0.15) + 0.25, m);
      gape = 0.55 * bump(k, hk - 0.25, hk + 0.06);
    }
    if (clip === 'hit') {
      // the cloud flinches: every hornet thrown out from the centre and down a little, one knocked tumbling
      const j = bump(ph, 0, 0.75) * (0.8 + 0.4 * hash(seed * 31 + i, 22)), out = v3.norm(v3.add(pos, [0, 0.05, 0]));
      pos = v3.add(pos, v3.add(v3.mul(out, 0.3 * j), [0, -0.06 * j, 0]));
      if (i === Math.floor(hash(seed, 3) * NH)) { const jj = bump(ph, 0, 1); pos = v3.add(pos, [0.08 * jj, -0.22 * jj, -0.05 * jj]); roll = ph * TAU * 1.5 * (1 - sst(ph)); spin = 1.2 * jj; }
    }
    if (clip === 'death') {
      // (they fall one after another: each its own moment in turn, a short fall of its own, spinning)
      const h = (k) => hash(seed * 31 + i, k), order = (i * 5 + Math.floor(h(16) * 3)) % NH, t0 = 0.03 + 0.62 * order / NH, k = clamp((ph - t0) / 0.3);
      const out = v3.norm(v3.add(pos, [0, 0.05, 0])), burst = 0.6 * sst(clamp(ph / 0.25)) * (1 - k);
      pos = v3.add(pos, v3.mul(out, 0.15 * burst));
      pos[1] = lerp(pos[1], -ALT + 0.03, k * k);
      // (spinning as it falls, and settling into how it lies over the last of the fall rather than snapping to it)
      const lie = sst(clamp((k - 0.6) / 0.4));
      roll = lerp(k * (3 + 4 * h(12)), PI * 0.5 * (h(14) < 0.5 ? 1 : -1), lie); spin = lerp(k * (2 + 3 * h(13)), h(15) * TAU, lie); curl = 0.6 * k;
    }
    // (the heading: toward the velocity, but never turned past side-on: a hornet drifting or darting back backs off
    // still facing on, as hornets do, instead of whipping round through a half turn in a frame or two as its slow
    // velocity swings; the floor under the forward part keeps the turn continuous, which the bone texture can carry)
    const yaw = Math.atan2(vel[0], move ? vel[2] : Math.max(vel[2], 0) + 0.05 + 0.6 * Math.hypot(vel[0], vel[2])) + spin, flat = Math.hypot(vel[0], vel[2]);
    // (the pitch with the climb, eased where it is slow: a hornet hanging still would otherwise tip nose up and down
    // in a frame as its tiny climb changes sign)
    pitch += clamp(Math.atan2(vel[1], flat + 0.06) * 0.5, -0.5, 0.5);
    P.set(name, qm(R.yawL(yaw), R.pitchUp(pitch), R.rollR(roll)), v3.sub(pos, rest));
    if (p.mini) continue;
    P.set(name + 'g', R.tailUp(-curl));
    const dead = clip === 'death' ? sst(clamp((ph - 0.1) / 0.5)) : 0, sh = 0.07 * Math.sin(ph * TAU * Math.max(1, Math.round(D * 13.3)) + i * 1.7) * (1 - dead);
    for (const [S, s] of SIDES) P.set(name + 'w' + S, qm(R.raise(s, 0.1 + sh - 0.5 * dead), R.back(s, 0.25 * dead)));
    if (p.mand) for (const [S, s] of SIDES) P.set(name + 'm' + S, R.yawL(s * (0.08 + gape)));
  }
  return P.out;
}
RIGS.swarm = {
  skeleton: swarmSkeleton, pose: swarmPose,
  dur(clip, p) { return { idle: p.idleLen, flap: p.moveLen }[clip] || 1; },
  extraChecks(p) {
    // how much the idle cloud moves and how alike two hornets' paths are (the loop must not read as a merry-go-round)
    const n = 360, NH = swN(p), tr = Array.from({ length: NH }, () => []);
    for (let k = 0; k < n; k++) { const W = fk(skeleton(p), pose('idle', k / n, p, { seed: 1 })); for (let i = 0; i < NH; i++) tr[i].push(W['h' + i].p); }
    let fast = 0, still = 0, maxCorr = 0;
    const sp = tr.map((t) => t.map((q, k) => v3.len(v3.sub(t[(k + 1) % n], q)) * n / p.idleLen));
    for (const s of sp) for (const v of s) { if (v > 0.6) fast++; if (v < 0.12) still++; }
    for (let a = 0; a < NH; a++) for (let b = a + 1; b < NH; b++) {
      let c = 0, na = 0, nb = 0; const ma = sp[a].reduce((x, y) => x + y) / n, mb = sp[b].reduce((x, y) => x + y) / n;
      for (let k = 0; k < n; k++) { c += (sp[a][k] - ma) * (sp[b][k] - mb); na += (sp[a][k] - ma) ** 2; nb += (sp[b][k] - mb) ** 2; }
      maxCorr = Math.max(maxCorr, c / Math.sqrt(na * nb));
    }
    let ext = [0, 0, 0]; for (const t of tr) for (const q of t) for (let j = 0; j < 3; j++) ext[j] = Math.max(ext[j], Math.abs(q[j] - (j === 1 ? p.alt : 0)));
    return [{ text: 'idle cloud (' + NH + ') ' + (2 * ext[0]).toFixed(2) + ' x ' + (2 * ext[1]).toFixed(2) + ' x ' + (2 * ext[2]).toFixed(2) + ' tiles (sheet: 0.80 x 0.45); darting ' + (fast / (n * NH) * 100).toFixed(0) + '% of the time, hanging ' + (still / (n * NH) * 100).toFixed(0) + '%; most alike pair of hornets: speed correlation ' + maxCorr.toFixed(2), fail: maxCorr > 0.6 }];
  },
};
CLIPS.swarm = {
  idle: { dur: 0, loop: true, note: 'the hovering cloud: darts on tilted orbits, never in step (p.idleLen s)' },
  flap: { dur: 0, loop: true, note: 'moving: strung out behind three leaders' },
  attack: { dur: 1.0, loop: true, at: 0.15, hit: 0, hits: [0, 0.5], note: 'two stings a cycle (cooldown 0.5), alternate halves of the cloud' },
  hit: { dur: 0.6, loop: false, note: 'one hornet knocked tumbling, rejoining' },
  death: { dur: 1.0, loop: false, note: 'the cloud bursts and drops' },
};
// a tight ball of nine big hornets sharing its motion (p.cloud), mandibles on bones (p.mand)
// (hornets 0.44 long, 0.52 across the wings: at 0.36 the ball read as a few brown specks at the game camera)
// [beasts8] The owner, 30 Dec: "stinger swarm wasps are way to big, we dont need to dispaly the whole swarm, it cam be
// small silluets or even dots". Small insects (p.mini: one bone each), 0.07 long as authored (0.1
// drawn, a soldier's hand; at the game camera a dark dot of two or three pixels in a pale fleck of wing), in the same
// ball: the cloud reads by its many specks, its weaving and its shape, drawn out to a comet in flight (stretch) and
// drawn in tight over its prey (tight). (At 0.055 long and forty of them the cloud all but vanished at the game zoom.)
// Second pass, the lead: still "a scatter of thin grey specks" at the game camera. Now sixty-four, 0.08 long (about 0.13
// drawn with the sting), solid dark with an amber band, a dense core thinning to stragglers (core), a quicker weave and
// tremble so the cloud shimmers (weaveHz, tremble).
PRESETS.swarm = { rig: 'swarm', kind: 'swarm', len: 0.08, span: 0.1, alt: 3.0, idleLen: 6, moveLen: 4, stream: 1.0, speed: 4.4, radius: 0.4, cd: 0.5, cloud: true, mini: true, breathe: 0.14, n: 64, ballR: 0.38, ballH: 0.16, wander: 0.08, weave: 0.03, weaveHz: 4, tremble: 0.016, core: true, tight: 0.62, stretch: 2.2 };
