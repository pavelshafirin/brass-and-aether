// The shared humanoid rig: skeleton, proportions, clips and pose functions for every person-shaped unit (the Concord's
// infantry and engineers, the Court's elves and casters). Plain data and pure functions with no engine in them, so the
// renderer can bake the clips into bone textures (view3d/DESIGN.md, section 3) and any tool can check them in Node.
//
// THE PACE RULE (every person-shaped unit of both factions; stride(clip, p) and cadence(p) decide, artists do not).
// Game units move about four times faster for their size than people, so they run: about two steps a second, the
// cycle (two steps) rising gently with speed, and the stride taking the rest, long and a little exaggerated:
//   cadence (cycles/s) = clamp(1.04 + 0.1 x (speed - 2.6), 0.95, 1.2) x cadK      (cadK ~1 per preset: laden 1.08)
//   stride  (tiles/cycle) = speed / cadence                                         (2.0 to 2.9 at the game's speeds)
// speed is data.json's speed in tiles/s. Each step is a bound with a short flight under 1 tile = 2.5 m gravity.
// The details and the reasons are at cadence() below.
//
// Conventions. Units are map tiles, y up, the figure faces +z and stands on y = 0; its left is +x. Every bone's rest
// orientation is the identity (the rest pose is a person standing with the arms hanging), so a bone's rest frame is
// the model frame moved to its head. pose() returns, per bone, a local rotation q (x, y, z, w) and a translation t
// added to the bone's rest offset from its parent: local = T(rest offset + t) x R(q); world = parent world x local.
//
// How a pose is made. A clip does not set joint angles; it says where the body goes (pelvis, chest and head
// orientation, where each foot is planted and how it rolls over the ground, where each hand grips a weapon) and the
// solver turns that into bone rotations with two-bone IK. So a planted foot stays exactly where it was put, and an
// off hand stays on the fore-stock whatever the recoil does. Gaits are tied to distance: phase = distance / stride().
//
// Sources for the gait numbers (normal walking, adults): Perry & Burnfield, "Gait Analysis: Normal and Pathological
// Function" (stance 60 % / swing 40 %, double support 10 % twice, heel rise at 30-40 %, knee flexion 15-20 % in loading
// response and about 60 % in swing, ankle 10 deg plantarflexion after heel strike and 20 deg at toe-off); Saunders,
// Inman & Eberhart 1953, "The major determinants in normal and pathological gait" (pelvic rotation about 4 deg each way,
// pelvic list 5 deg on the swing side, knee flexion in stance, lateral shift of the pelvis 4-5 cm, vertical excursion
// of the centre of mass about 5 cm, highest at midstance); Novacheck 1998, "The biomechanics of running" (stance under
// 40 % when running and about 20-25 % sprinting, two float phases, centre of mass lowest at midstance, knee flexion
// 40-45 deg in stance and up to 100-130 deg in swing, forward trunk lean); Murray, Drought & Kory 1964 (arm swing out of
// phase with the legs, shoulder +/- 15-20 deg at a walk, elbow 15-30 deg); body segment lengths as fractions of the
// stature after Drillis & Contini 1966 (hip 0.53 H, knee 0.285 H, ankle 0.039 H, shoulder 0.818 H, elbow 0.63 H,
// wrist 0.485 H, foot 0.152 H). The game's unit speeds (2.2 to 3.2 tiles a second for a figure 0.7 tiles tall, so 5.5
// to 8 m/s for a man of 1.75 m) are running and sprinting speeds, so the move clip is `run`, its stance share falling
// as the speed rises (the contact length a leg can cover is fixed by its length); `walk` is for slow moves.

// ---------------------------------------------------------------- numbers and rotations
const PI = Math.PI, TAU = 2 * PI, D = PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const smoother = (k) => { k = clamp(k); return k * k * k * (k * (k * 6 - 15) + 10); };
const fract = (v) => v - Math.floor(v);
// a bump that rises over [a, b] and falls over [c, d] (smooth steps), for windows of a clip
const win = (x, a, b, c, d) => smooth((x - a) / (b - a)) * (1 - smooth((x - c) / (d - c)));
// seeded hashes (no Math.random): the same numbers on every call
function hash(i, j = 0) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// a smooth curve through keys [[u, v], ...]: cubic Hermite with Catmull-Rom slopes inside and flat ends, so a loop whose
// first and last values match joins without a kink
function keys(u, k) {
  const n = k.length;
  if (u <= k[0][0]) return k[0][1];
  if (u >= k[n - 1][0]) return k[n - 1][1];
  let i = 0; while (u > k[i + 1][0]) i++;
  const [u0, v0] = k[i], [u1, v1] = k[i + 1], h = u1 - u0, x = (u - u0) / h;
  const tg = (j) => (j <= 0 || j >= n - 1) ? 0 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]);
  const t0 = tg(i) * h, t1 = tg(i + 1) * h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * t0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * t1;
}
// keys for a looping curve: slopes wrap round the ends, so the loop has no flat spot at its seam
function loopKeys(u, k) {
  const n = k.length - 1; u = fract(u);           // k[n] repeats k[0] at u = 1
  let i = 0; while (i < n - 1 && u > k[i + 1][0]) i++;
  const at = (j) => { const w = Math.floor(j / n); const m = ((j % n) + n) % n; return [k[m][0] + w, k[m][1]]; };
  const [u0, v0] = at(i), [u1, v1] = at(i + 1), h = u1 - u0, x = (u - u0) / h;
  const tg = (j) => { const a = at(j - 1), b = at(j + 1); return (b[1] - a[1]) / (b[0] - a[0]); };
  const t0 = tg(i) * h, t1 = tg(i + 1) * h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * t0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * t1;
}
// keys with given end slopes (value per unit of u) and Catmull-Rom slopes inside
function keysM(u, k, m0, m1) {
  const n = k.length;
  if (u <= k[0][0]) return k[0][1];
  if (u >= k[n - 1][0]) return k[n - 1][1];
  let i = 0; while (u > k[i + 1][0]) i++;
  const [u0, v0] = k[i], [u1, v1] = k[i + 1], h = u1 - u0, x = (u - u0) / h;
  const tg = (j) => j <= 0 ? m0 : j >= n - 1 ? m1 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]);
  return herm(x, v0, v1, tg(i) * h, tg(i + 1) * h);
}
// Hermite between two values with given end slopes
function herm(x, v0, v1, m0, m1) { const x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * m0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * m1; }
// a damped kick: 0 at t = 0, peaks quickly, rings down (t in seconds): for recoil and impacts
const kick = (t, rise = 0.03, decay = 0.12) => {
  if (t <= 0) return 0;
  const tp = rise * Math.log((rise + decay) / rise), peak = (1 - Math.exp(-tp / rise)) * Math.exp(-tp / decay);
  return (1 - Math.exp(-t / rise)) * Math.exp(-t / decay) / peak;
};
const G_TILES = 3.92;   // gravity in tiles/s^2 (a 0.70 figure is a man of 1.75 m, so a tile is 2.5 m)
const softmin = (a, b, k) => -k * Math.log(Math.exp(-a / k) + Math.exp(-b / k));

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};
const Q = {
  id: () => [0, 0, 0, 1],
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  conj: (q) => [-q[0], -q[1], -q[2], q[3]],
  norm: (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rot: (q, v) => { // q v q*
    const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
  },
  axis: (a, ang) => { const s = Math.sin(ang / 2), l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l * s, a[1] / l * s, a[2] / l * s, Math.cos(ang / 2)]; },
  x: (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)],
  y: (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
  z: (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)],
  // yaw (about y), then pitch (about the turned x; positive tips the top forward to +z), then roll (about the turned z)
  ypr: (yaw, pitch, roll = 0) => Q.mul(Q.y(yaw), Q.mul(Q.x(pitch), Q.z(roll))),
  slerp: (a, b, t) => {
    let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], bb = b;
    if (c < 0) { c = -c; bb = [-b[0], -b[1], -b[2], -b[3]]; }
    if (c > 0.9995) return Q.norm([a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t, a[3] + (bb[3] - a[3]) * t]);
    const th = Math.acos(c), s = Math.sin(th), ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
    return [a[0] * ka + bb[0] * kb, a[1] * ka + bb[1] * kb, a[2] * ka + bb[2] * kb, a[3] * ka + bb[3] * kb];
  },
  // from an orthonormal basis given as the images of x, y and z
  basis: (X, Y, Z) => {
    const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], tr = m00 + m11 + m22;
    let q;
    if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
    else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
    else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
    else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]; }
    return Q.norm(q);
  },
  // the rotation taking rest axis d0 (with a reference direction f0 square to it) onto d (with f, made square to d)
  aim: (d0, f0, d, f) => {
    d = V.norm(d); let fp = V.sub(f, V.mul(d, V.dot(f, d)));
    if (V.len(fp) < 1e-6) fp = Math.abs(d[1]) < 0.9 ? V.sub([0, 1, 0], V.mul(d, d[1])) : V.sub([0, 0, 1], V.mul(d, d[2]));
    fp = V.norm(fp);
    const s0 = V.cross(d0, f0), s = V.cross(d, fp);
    const R = Q.basis(d, fp, s), R0 = Q.basis(d0, f0, s0);
    return Q.mul(R, Q.conj(R0));
  },
  angle: (q) => 2 * Math.acos(Math.min(1, Math.abs(q[3]))),
  // swing-twist: the part of q that turns about the unit axis a
  twist: (q, a) => { const p = V.dot([q[0], q[1], q[2]], a); return Q.norm([a[0] * p, a[1] * p, a[2] * p, q[3]]); },
};

// ---------------------------------------------------------------- presets: proportions and carriage per role
// h: stature to the crown (tiles); leg, girth, shoulder, head: proportion factors (1 = Drillis & Contini adult);
// speed: the unit's game speed (tiles/s), the run's stride is set from it; walkSpeed: a calm walk; cadWalk: walk
// cycles per second (one cycle = two steps); contact: how much ground a foot covers in stance when running (of H);
// lean: forward trunk lean when running (deg); crouch: extra knee bend everywhere (of H, how far the hips are lowered);
// bounce: vertical excursion scale; swing: arm-swing scale; spring: 1 light on the toes .. 0 flat-footed; load: 0..1,
// a burden on the back (slower arms, a stoop, a lagging pack); robe: the legs are under a hem (small steps).
// set: the default action set (which weapon and which attack clips); cd: seconds between attacks.
// stance (optional, 1 if absent): the hips and feet set that much wider apart (the built-up one-skin figures).
export const PRESETS = {
  soldier: { h: 0.61, leg: 1.0, girth: 1.0, shoulder: 1.0, head: 1.06, speed: 2.75, walkSpeed: 0.62, cadWalk: 0.95, contact: 0.42,
    lean: 10, crouch: 0.0, bounce: 1.0, swing: 1.0, spring: 0.6, load: 0.15, robe: 0, set: 'rifle', cd: 1.3 },
  heavy: { h: 0.64, leg: 0.97, girth: 1.28, shoulder: 1.1, head: 1.06, speed: 2.5, walkSpeed: 0.5, cadWalk: 0.9, contact: 0.62, cadK: 1.2,
    lean: 15, crouch: 0.03, bounce: 0.55, swing: 0.5, spring: 0.15, load: 1.0, robe: 0, set: 'flame', cd: 0.28 },
  engineer: { h: 0.61, leg: 0.97, girth: 1.12, shoulder: 1.04, head: 1.08, speed: 2.8, walkSpeed: 0.58, cadWalk: 1.0, contact: 0.56,
    lean: 11, crouch: 0.012, bounce: 0.9, swing: 1.0, spring: 0.45, load: 0.3, robe: 0, set: 'engineer', cd: 1.5 },
  marksman: { h: 0.63, leg: 1.02, girth: 0.95, shoulder: 0.98, head: 1.04, speed: 2.4, walkSpeed: 0.6, cadWalk: 0.92, contact: 0.54,
    lean: 9, crouch: 0.0, bounce: 0.9, swing: 0.9, spring: 0.5, load: 0.25, robe: 0, set: 'sniper', cd: 2.5 },
  archer: { fey: 1, bound: 0.35, h: 0.69, leg: 1.06, girth: 0.84, shoulder: 0.94, head: 1.0, speed: 3.0, walkSpeed: 0.7, cadWalk: 1.0, contact: 0.5,
    lean: 8, crouch: 0.0, bounce: 1.25, swing: 1.1, spring: 1.0, load: 0, robe: 0, set: 'bow', cd: 0.95 },
  spearman: { fey: 1, bound: 0.35, h: 0.71, leg: 1.03, girth: 0.95, shoulder: 1.08, head: 1.0, speed: 2.65, walkSpeed: 0.65, cadWalk: 0.95, contact: 0.54,
    lean: 9, crouch: 0.005, bounce: 1.1, swing: 0.9, spring: 0.8, load: 0.1, robe: 0, set: 'spear', cd: 0.8 },
  // the Thornspear with the glaive (26 Dec): lower and wider, coiled, a long loping stride
  glaiveman: { fey: 1, bound: 0.3, h: 0.71, leg: 1.03, girth: 0.95, shoulder: 1.08, head: 1.0, speed: 2.65, walkSpeed: 0.65, cadWalk: 0.95, contact: 0.56,
    lean: 14, crouch: 0.02, bounce: 1.0, swing: 0.85, spring: 0.75, load: 0.1, robe: 0, set: 'glaive', cd: 0.8 },
  caster: { fey: 1, h: 0.68, leg: 1.0, girth: 0.95, shoulder: 0.95, head: 1.04, speed: 2.4, walkSpeed: 0.5, cadWalk: 1.05, contact: 0.5, cadK: 1.75, bound: 0.25,
    lean: 3, crouch: 0.01, bounce: 0.35, swing: 0.55, spring: 0.3, load: 0, robe: 1, set: 'oracle', cd: 1.0 },
  assassin: { fey: 1, bound: 0.35, h: 0.68, leg: 1.02, girth: 0.88, shoulder: 0.96, head: 1.0, speed: 3.2, walkSpeed: 0.7, cadWalk: 1.05, contact: 0.62, cadK: 1.1, jogK: 1.05,
    lean: 20, crouch: 0.05, bounce: 0.8, swing: 0.8, spring: 1.0, load: 0, robe: 0, set: 'blades', cd: 1.5 },
};
// the game's kinds on these presets: which preset, which action set, and their numbers from data.json. Statures are to
// the crown of the head; the design sheets' heights include hats and hoods (a Rifleman 0.70 to the top of his shako is
// 0.61 to the crown, view3d/roster/concord.md G.5; the fey are taller, view3d/roster/court.md F4)
export const UNITS = {
  rifleman: { preset: 'soldier', set: 'rifle', speed: 2.75, cd: 1.3 },
  rocketeer: { preset: 'soldier', set: 'rocket', speed: 2.4, cd: 2.4, load: 0.45, h: 0.62 },
  surgeon: { preset: 'soldier', set: 'medic', speed: 2.6, cd: 1.0, load: 0.1, h: 0.63 },
  flamer: { preset: 'heavy', set: 'flame', speed: 2.5, cd: 0.28 },
  engineer: { preset: 'engineer', set: 'engineer', speed: 2.8, cd: 1.5 },
  sniper: { preset: 'marksman', set: 'sniper', speed: 2.4, cd: 2.5 },
  archer: { preset: 'archer', set: 'bow', speed: 3.0, cd: 0.95 },
  sentinel: { preset: 'glaiveman', set: 'glaive', speed: 2.65, cd: 0.8 },
  oracle: { preset: 'caster', set: 'oracle', speed: 2.6, cd: 1.0 },
  stormcaller: { preset: 'caster', set: 'storm', speed: 2.2, cd: 2.2, h: 0.70, girth: 1.08, shoulder: 1.05 },
  // (the Thornweaver is the giant spider of the approved art, on the crawler rig: not here)
  veilblade: { preset: 'assassin', set: 'blades', speed: 3.2, cd: 1.5 },
};
// a preset by name, a unit kind, or an object (merged over its `preset`)
export function preset(p) {
  if (!p) return PRESETS.soldier;
  if (p.__resolved) return p;
  if (typeof p === 'string') p = UNITS[p] ? { ...UNITS[p] } : { preset: p };
  const base = PRESETS[p.preset] || (UNITS[p.preset] && PRESETS[UNITS[p.preset].preset]) || PRESETS.soldier;
  const r = { ...base, ...(UNITS[p.preset] || {}), ...p };
  r.name = p.preset || 'soldier';
  Object.defineProperty(r, '__resolved', { value: true });
  Object.defineProperty(r, 'dim', { value: dims(r) });
  return r;
}

// ---------------------------------------------------------------- skeleton
// Joint positions as fractions of the stature after Drillis & Contini, with the legs, shoulders and head scaled by the
// preset (a long-legged elf keeps the shoulders where they are; the torso gives the difference).
function dims(p) {
  const H = p.h, lk = p.leg, sk = p.shoulder, hk = p.head;
  const hipY = 0.52 * H * lk, shY = 0.815 * H - (hk - 1) * 0.06 * H, kneeY = 0.285 * H * lk, ankY = 0.039 * H;
  const hipX = 0.054 * H * (0.85 + 0.15 * p.girth) * (p.stance || 1), shX = 0.128 * H * sk, footX = hipX;
  const ub = (shY - hipY);                       // hip to shoulder
  const d = {
    H, hipY, shY, kneeY, ankY, hipX, shX,
    spineY: hipY + ub * 0.27, chestY: hipY + ub * 0.58, neckY: shY + 0.018 * H, headY: shY + 0.07 * H * hk,
    crown: H, elbowY: shY - 0.185 * H, wristY: shY - 0.33 * H, handL: 0.105 * H,
    // foot: ankle height, heel behind the ankle, the ball (toe joint) ahead of it and its height, the toe tip
    ah: ankY, hb: 0.042 * H, bb: 0.074 * H, ballY: 0.013 * H, tt: 0.112 * H,
    // the palm's centre (what grips) from the wrist, in the hand's rest frame (fingers down, thumb forward)
    palm: 0.052 * H, palmIn: 0.011 * H,
  };
  d.l1 = d.hipY - d.kneeY; d.l2 = d.kneeY - d.ankY; d.legL = d.l1 + d.l2;
  d.a1 = d.shY - d.elbowY; d.a2 = d.elbowY - d.wristY;
  return d;
}
const SIDES = [['L', 1], ['R', -1]];
// The bones, parents first. Besides the body: gun (a two-handed weapon or tool, child of the chest so aim turns it),
// action (its moving breech, bolt or valve), prop_L / prop_R (something held in one hand: bow, wrench, injector,
// blade), string (the bow's nock point, child of prop_L), pack (whatever is strapped to the back: tanks, knapsack,
// quiver, rockets; it lags and bounces), skirt_F / _B / _L / _R (coat skirts, a robe's hem: they follow the thighs late).
export function skeleton(p) {
  p = preset(p); const d = p.dim, H = d.H;
  const bones = [];
  const b = (name, parent, head, tail) => bones.push({ name, parent, head, tail });
  b('root', null, [0, 0, 0], [0, 0, 0.1 * H]);
  b('pelvis', 'root', [0, d.hipY, 0], [0, d.spineY, -0.01 * H]);
  b('spine', 'pelvis', [0, d.spineY, -0.01 * H], [0, d.chestY, -0.012 * H]);
  b('chest', 'spine', [0, d.chestY, -0.012 * H], [0, d.neckY, -0.01 * H]);
  b('neck', 'chest', [0, d.neckY, -0.01 * H], [0, d.headY, 0.0]);
  b('head', 'neck', [0, d.headY, 0.0], [0, d.crown, 0.01 * H]);
  for (const [S, s] of SIDES) {
    b('clav_' + S, 'chest', [s * 0.02 * H, d.shY + 0.005 * H, 0.005 * H], [s * d.shX, d.shY, -0.008 * H]);
    b('uarm_' + S, 'clav_' + S, [s * d.shX, d.shY, -0.008 * H], [s * d.shX, d.elbowY, -0.008 * H]);
    b('farm_' + S, 'uarm_' + S, [s * d.shX, d.elbowY, -0.008 * H], [s * d.shX, d.wristY, -0.008 * H]);
    b('hand_' + S, 'farm_' + S, [s * d.shX, d.wristY, -0.008 * H], [s * d.shX, d.wristY - d.handL, -0.008 * H]);
    b('thigh_' + S, 'pelvis', [s * d.hipX, d.hipY, 0], [s * d.hipX, d.kneeY, 0]);
    b('shin_' + S, 'thigh_' + S, [s * d.hipX, d.kneeY, 0], [s * d.hipX, d.ankY, 0]);
    b('foot_' + S, 'shin_' + S, [s * d.hipX, d.ankY, 0], [s * d.hipX, d.ballY, d.bb]);
    b('toe_' + S, 'foot_' + S, [s * d.hipX, d.ballY, d.bb], [s * d.hipX, 0.006 * H, d.tt]);
  }
  b('gun', 'chest', [0, d.chestY, 0.1 * H], [0, d.chestY, 0.3 * H]);
  b('action', 'gun', [0, d.chestY, 0.1 * H], [0, d.chestY + 0.03 * H, 0.1 * H]);
  // a held prop's frame is the hand's grip frame: origin at the palm's centre, +z along the gripped bar toward the
  // thumb, +y back toward the wrist (so a bow's back, where the fingers point, faces -y)
  for (const [S, s] of SIDES) {
    const w = [s * (d.shX - d.palmIn), d.wristY - d.palm, -0.008 * H];
    b('prop_' + S, 'hand_' + S, w, V.add(w, [0, 0, 0.15 * H]));
  }
  const nk = V.add([d.shX - d.palmIn, d.wristY - d.palm, -0.008 * H], pp(p, BOW_NOCK));
  b('string', 'prop_L', nk, V.add(nk, [0, 0.05 * H, 0]));
  b('pack', 'chest', [0, d.chestY + 0.02 * H, -0.09 * H * p.girth], [0, d.shY + 0.05 * H, -0.09 * H * p.girth]);
  const sk = [['F', [0, 0, 1]], ['B', [0, 0, -1]], ['L', [1, 0, 0]], ['R', [-1, 0, 0]]];
  for (const [n, v] of sk) {
    const r = (n === 'F' || n === 'B' ? 0.075 : 0.085) * H * p.girth;
    // hinged at the hip's surface, not inside it: a panel swung from the body's centre would pull its hem in
    b('skirt_' + n, 'pelvis', [v[0] * r, d.hipY + 0.01 * H, v[2] * r], [v[0] * r * 1.08, d.hipY - 0.23 * H, v[2] * r * 1.08]);
  }
  // the set's own extra bones: cloth chains and pendulums (see CLOTH)
  for (const n of (SET_EXTRAS[p.set] || [])) {
    const c = CLOTH[n], par = bones.find((x) => x.name === c.parent);
    const head = c.from === 'tail' ? par.tail.slice() : V.add(c.at ? V.mul(c.at, H) : [0, 0, 0], c.rel ? par.head : [0, 0, 0]);
    b(n, c.parent, head, V.add(head, V.mul(c.dir, c.len * H)));
  }
  const index = {}; bones.forEach((x, i) => { index[x.name] = i; });
  return { bones, index, preset: p };
}
// The bones an aim turns, and the share of the turn each takes (the engine applies the instance's aim yaw about the
// model's up axis at each bone's head, in this order, so a bone's children inherit its share; pitch likewise about the
// aimed sideways axis). Pelvis and legs take none: the feet stay planted, past +/- 70 deg the unit should turn instead.
export const AIM = {
  yaw: { spine: 0.35, chest: 0.45, neck: 0.1, head: 0.1 },
  pitch: { spine: 0.3, chest: 0.7 },
  limit: { yaw: 70 * D, pitch: 40 * D },
};

// Extra bones by action set: cloth that hangs and streams (cloak panels, a hood's tip, scarf ends, a pennant, stole
// ends, a mantle), the lantern on its cord, the arrow in the drawing hand. Each: parent, where its head is (at: in H
// units from the model origin, or rel: from the parent's head; from: 'tail' starts at the parent's tail), its rest
// direction and length (H). Chains are posed by clothChain(): they hang, lag the body and stream back in a run.
const CLOTH = {
  arrow: { parent: 'hand_R', rel: true, at: [0.011, -0.074, 0], dir: [0, 0, 1], len: 0.95 },
  // the war bow's limbs, hinged where the riser ends: they bend toward the archer as the string is drawn (setBowString)
  limb_T: { parent: 'prop_L', rel: true, at: [0, 0, 0.064], dir: [0, 0, 1], len: 0.3 },
  limb_B: { parent: 'prop_L', rel: true, at: [0, 0, -0.064], dir: [0, 0, -1], len: 0.3 },
  hood: { parent: 'head', rel: true, at: [0, 0.07, -0.06], dir: [0, -0.4, -1], len: 0.1 },
  cloak_L1: { parent: 'chest', rel: true, at: [0.07, 0.1, -0.08], dir: [0, -1, 0], len: 0.2 },
  cloak_L2: { parent: 'cloak_L1', from: 'tail', dir: [0, -1, 0], len: 0.22 },
  cloak_L3: { parent: 'cloak_L2', from: 'tail', dir: [0, -1, 0], len: 0.2 },
  cloak_R1: { parent: 'chest', rel: true, at: [-0.07, 0.1, -0.08], dir: [0, -1, 0], len: 0.2 },
  cloak_R2: { parent: 'cloak_R1', from: 'tail', dir: [0, -1, 0], len: 0.22 },
  cloak_R3: { parent: 'cloak_R2', from: 'tail', dir: [0, -1, 0], len: 0.2 },
  // ([storm1] a great mantle's two fronts, a chain down each side of the chest's front, just off the body: posed by
  // frontCloak() below, which lays them over the thighs and the forearms)
  cloakF_L1: { parent: 'chest', rel: true, at: [0.075, 0.08, 0.1], dir: [0, -1, 0], len: 0.2 },
  cloakF_L2: { parent: 'cloakF_L1', from: 'tail', dir: [0, -1, 0], len: 0.22 },
  cloakF_L3: { parent: 'cloakF_L2', from: 'tail', dir: [0, -1, 0], len: 0.2 },
  cloakF_R1: { parent: 'chest', rel: true, at: [-0.075, 0.08, 0.1], dir: [0, -1, 0], len: 0.2 },
  cloakF_R2: { parent: 'cloakF_R1', from: 'tail', dir: [0, -1, 0], len: 0.22 },
  cloakF_R3: { parent: 'cloakF_R2', from: 'tail', dir: [0, -1, 0], len: 0.2 },
  // ([storm2] the great mantle's shoulders: a bone at each shoulder's joint that takes part of the upper arm's turn,
  // shoulderCloak() below, so the yoke over the shoulder rides up with a raised arm as a cope does)
  cloakS_L: { parent: 'clav_L', from: 'tail', dir: [1, 0, 0], len: 0.05 },
  cloakS_R: { parent: 'clav_R', from: 'tail', dir: [-1, 0, 0], len: 0.05 },
  mantle_1: { parent: 'chest', rel: true, at: [0, 0.12, -0.07], dir: [0, -1, -0.2], len: 0.12 },
  mantle_2: { parent: 'mantle_1', from: 'tail', dir: [0, -1, 0], len: 0.12 },
  pennant_1: { parent: 'gun', rel: true, at: [0, 0.03, 1.0], dir: [0, -1, 0], len: 0.05 },
  pennant_2: { parent: 'pennant_1', from: 'tail', dir: [0, -1, 0], len: 0.05 },
  stole_F1: { parent: 'chest', rel: true, at: [0, 0.1, 0.07], dir: [0, -1, 0], len: 0.2 },
  stole_F2: { parent: 'stole_F1', from: 'tail', dir: [0, -1, 0], len: 0.2 },
  stole_B1: { parent: 'chest', rel: true, at: [0, 0.1, -0.08], dir: [0, -1, 0], len: 0.2 },
  stole_B2: { parent: 'stole_B1', from: 'tail', dir: [0, -1, 0], len: 0.2 },
  skirt_F2: { parent: 'skirt_F', from: 'tail', dir: [0, -1, 0.15], len: 0.22 },
  skirt_B2: { parent: 'skirt_B', from: 'tail', dir: [0, -1, -0.15], len: 0.22 },
  lantern_1: { parent: 'prop_R', rel: true, at: [0, 0, 0.66], dir: [0, -1, 0], len: 0.11 },
  lantern_2: { parent: 'lantern_1', from: 'tail', dir: [0, -1, 0], len: 0.06 },
  scarf_A1: { parent: 'neck', rel: true, at: [0.03, 0.0, -0.03], dir: [0, -0.3, -1], len: 0.21 },
  scarf_A2: { parent: 'scarf_A1', from: 'tail', dir: [0, -0.3, -1], len: 0.21 },
  scarf_A3: { parent: 'scarf_A2', from: 'tail', dir: [0, -0.3, -1], len: 0.21 },
  scarf_A4: { parent: 'scarf_A3', from: 'tail', dir: [0, -0.3, -1], len: 0.21 },
  scarf_B1: { parent: 'neck', rel: true, at: [-0.03, -0.01, -0.03], dir: [0, -0.4, -1], len: 0.18 },
  scarf_B2: { parent: 'scarf_B1', from: 'tail', dir: [0, -0.4, -1], len: 0.18 },
  scarf_B3: { parent: 'scarf_B2', from: 'tail', dir: [0, -0.4, -1], len: 0.18 },
  scarf_B4: { parent: 'scarf_B3', from: 'tail', dir: [0, -0.4, -1], len: 0.18 },
};
const CLOAK_BONES = ['cloak_L1', 'cloak_L2', 'cloak_L3', 'cloak_R1', 'cloak_R2', 'cloak_R3'];
const SET_EXTRAS = {
  // ([archer9] the Archer's cloak hangs on the rig's cloak chains, three links a side, posed by cloth() below: gravity,
  // the body in the way, the ground. The other caped kinds' chains are still court_hunt.js's own, swung with the
  // chest (skin_court.js swingCloth): their capes wrap round the arms, which the chain's colliders do not know yet)
  bow: ['arrow', 'limb_T', 'limb_B', 'hood', ...CLOAK_BONES],
  spear: ['pennant_1', 'pennant_2', 'mantle_1', 'mantle_2'],
  glaive: ['mantle_1', 'mantle_2'],
  oracle: ['skirt_F2', 'skirt_B2', 'stole_F1', 'stole_F2', 'stole_B1', 'stole_B2', 'lantern_1', 'lantern_2'],
  // ([storm1] 31 Dec: the Stormcaller's one great mantle hangs at the back on the rig's cloak chains, posed by cloth()
  // below against his body and the ground; its front and sides below the hips ride the skirt bones over his thighs)
  storm: ['skirt_F2', 'skirt_B2', 'mantle_1', ...CLOAK_BONES, 'cloakF_L1', 'cloakF_L2', 'cloakF_L3', 'cloakF_R1', 'cloakF_R2', 'cloakF_R3', 'cloakS_L', 'cloakS_R'],
  weaver: ['skirt_F2', 'skirt_B2'],
  blades: ['hood', 'scarf_A1', 'scarf_A2', 'scarf_A3', 'scarf_A4', 'scarf_B1', 'scarf_B2', 'scarf_B3', 'scarf_B4'],
  flame: ['mantle_1'],
};

// ---------------------------------------------------------------- props: what is held, and where it is gripped
// Each prop is modelled in its own frame: origin at its main grip, +z along the barrel, shaft or blade toward the
// business end, +y up (the top of a gun), in tiles at the sizes of the design sheets (view3d/roster/*.md).
// bone: the bone it is bound to rigidly (the vertex in model space = bone world matrix x the vertex in this frame).
// grips: where each hand holds it (palm centre) and which way the hand's thumb points (+1 along +z, -1 back);
// slide: a hand that slides along the shaft (the spear's front hand); other points name parts the clips use.
export const PROPS = {
  rifle: { bone: 'gun', grips: { R: { p: [0, -0.008, 0], thumb: 1 }, L: { p: [0, -0.014, 0.12], thumb: 1, slide: [0.12, 0.21] } },
    butt: [0, -0.02, -0.15], muzzle: [0, 0.012, 0.36], breech: [0, 0.012, 0.035], action: 'lever under the wrist: action bone turns about x (open = -40 deg)' },
  launcher: { bone: 'gun', grips: { R: { p: [0, -0.035, 0], thumb: 1 }, L: { p: [0, -0.03, 0.12], thumb: 1 } },
    rest: [0, -0.035, -0.1], mouth: [0, 0.0, 0.28], venturi: [0, 0.0, -0.27], breech: [0, 0.02, -0.25] },
  lance: { bone: 'gun', grips: { R: { p: [0, 0, 0], thumb: 1 }, L: { p: [0, 0.0, 0.14], thumb: 1 } }, nozzle: [0, 0, 0.34], hose: [0, -0.01, -0.06] },
  // (R's slide [concord5, 27 Dec]: a right hand that slides along the stock's wrist: the grip checks accept it anywhere
  // along that line)
  longgun: { bone: 'gun', grips: { R: { p: [0, -0.01, 0], thumb: 1, slide: [0, 0.15] }, L: { p: [0, -0.016, 0.14], thumb: 1 } },
    butt: [0, -0.024, -0.17], muzzle: [0, 0.012, 0.53], bolt: [0, 0.018, 0.05], bipod: [0, -0.02, 0.4], scope: [0, 0.04, 0.08] },
  pick: { bone: 'gun', grips: { R: { p: [0, 0, 0], thumb: 1 }, L: { p: [0, 0, -0.12], thumb: 1 } }, head: [0, 0, 0.1], len: 0.26 },
  sack: { bone: 'gun', grips: { R: { p: [0.0, 0.0, 0.0], thumb: 1 } } },
  spear: { bone: 'gun', grips: { R: { p: [0, 0, 0], thumb: 1 }, L: { p: [0, 0, 0.2], thumb: 1, slide: [0.1, 0.4] } }, butt: [0, 0, -0.4], point: [0, 0, 0.8] },
  // the Thornspear's glaive (court_war.js glaive): the right hand near the butt, the left anywhere along the haft
  glaive: { bone: 'gun', grips: { R: { p: [0, 0, 0], thumb: 1 }, L: { p: [0, 0, 0.32], thumb: 1, slide: [0.16, 0.52] } }, butt: [0, 0, -0.27], point: [0, 0, 1.02], blade: [0, 0, 0.84] },
  staff: { bone: 'prop_R', grips: { R: { p: [0, 0, 0], thumb: 1 }, L: { p: [0, 0, 0.12], thumb: 1, slide: [-0.2, 0.3] } }, foot: [0, 0, -0.5], top: [0, 0, 0.45], hook: [0, 0, 0.46] },
  bow: { bone: 'prop_L', grips: { L: { p: [0, 0, 0], thumb: 1 } }, tipTop: [0, 0.03, 0.31], tipBottom: [0, 0.03, -0.29], nock: [0, 0.075, 0.01],
    string: 'the string runs from each tip to the string bone (its rest is the braced nock point); the arrow lies from the string bone through the grip' },
  wrench: { bone: 'prop_R', grips: { R: { p: [0, 0, 0], thumb: 1 } }, head: [0, 0, 0.24], len: 0.34 },
  hammer: { bone: 'prop_R', grips: { R: { p: [0, 0, 0], thumb: 1 } }, head: [0, 0, 0.11] },
  torch: { bone: 'prop_R', grips: { R: { p: [0, 0, 0], thumb: 1 } }, nozzle: [0, 0, 0.12] },
  injector: { bone: 'prop_R', grips: { R: { p: [0, 0, 0], thumb: 1 } }, nozzle: [0, 0, 0.09] },
  lantern: { bone: 'lantern_2', note: 'hangs from the staff hook on lantern_1 (the cord) and lantern_2 (the lantern)' },
  // the Veilblade's sabre (court_war.js sabre): an ordinary grip, the blade along +z, its edge toward -y
  sabre: { bone: 'prop_R', grips: { R: { p: [0, 0, 0], thumb: 1 } }, tip: [0, 0.075, 0.47], pommel: [0, 0, -0.1] },
  tank: { bone: 'pack', box: [0.17, 0.3, 0.1], at: [0, 0.03, -0.02] },
  knapsack: { bone: 'pack', box: [0.15, 0.13, 0.06], at: [0, -0.02, 0] },
  quiver: { bone: 'pack', box: [0.05, 0.24, 0.05], at: [-0.03, 0.02, 0], tilt: 25 },
  rockets: { bone: 'pack', box: [0.12, 0.22, 0.06], at: [0, 0.02, 0] },
  satchel: { bone: 'pack', box: [0.1, 0.08, 0.05], at: [-0.08, -0.12, 0.04] },
  // which props each action set carries
  sets: {
    rifle: ['rifle', 'knapsack'], rocket: ['launcher', 'rockets'], medic: ['injector', 'satchel'], flame: ['lance', 'tank'],
    engineer: ['wrench', 'pick', 'hammer', 'torch', 'sack'], sniper: ['longgun', 'knapsack'], bow: ['bow', 'quiver'],
    spear: ['spear'], glaive: ['glaive'], oracle: ['staff', 'lantern'], storm: ['staff'], weaver: ['staff'], blades: ['sabre'],
    // the engineer's tools change with the clip (events().show names the ones to draw)
  },
};
// grips and handling points scale with the body (a 0.61 trooper holds a rifle where his arms reach). The design sheets
// draw the long arms longer than a body this size could hold at the fore-grip (a 0.50 rifle on a 0.61 trooper): the
// meshes may run past the muzzle point, but the grips stay where they are here.
const propScale = (p) => p.h / 0.7;
const BOW_NOCK = [0, 0.075, 0.01];
const pp = (p, v) => V.mul(v, propScale(p));

// ---------------------------------------------------------------- the solver
// Builds a pose bone by bone, parents first, keeping every bone's world (model-space) position and rotation, so a clip
// can ask where a shoulder is before it places a rifle butt in it.
function Builder(S) {
  const rest = {}, W = {}, L = {};
  for (const b of S.bones) rest[b.name] = { parent: b.parent, off: b.parent ? V.sub(b.head, S.bones[S.index[b.parent]].head) : b.head.slice(), b };
  const B = {
    S, rest, W, L,
    // set a bone's local rotation (relative to rest) and extra translation
    set(n, q = Q.id(), t = [0, 0, 0]) {
      const r = rest[n], P = r.parent ? W[r.parent] : { p: [0, 0, 0], q: Q.id() };
      L[n] = { q: Q.norm(q), t };
      W[n] = { p: V.add(P.p, Q.rot(P.q, V.add(r.off, t))), q: Q.mul(P.q, L[n].q) };
      return W[n];
    },
    // set a bone's world rotation (and optionally its world position, through t)
    setW(n, qw, pw) {
      const r = rest[n], P = r.parent ? W[r.parent] : { p: [0, 0, 0], q: Q.id() };
      let t = [0, 0, 0];
      if (pw) t = V.sub(Q.rot(Q.conj(P.q), V.sub(pw, P.p)), r.off);
      return B.set(n, Q.mul(Q.conj(P.q), qw), t);
    },
    // where a bone's head would be if set now with no translation (for hips and shoulders before solving)
    headAt(n) { const r = rest[n], P = W[r.parent]; return V.add(P.p, Q.rot(P.q, r.off)); },
    world: (n) => W[n],
    local: (n) => L[n],
  };
  return B;
}
// two-bone IK: from A toward target T with lengths l1, l2, the middle joint bent toward `pole`. Returns the joint and
// the end actually reached (short of T when out of reach).
function ik2(A, T, l1, l2, pole, maxK = 0.9995) {
  const d = V.sub(T, A), dist = V.len(d) || 1e-6, u = V.mul(d, 1 / dist);
  // a joint folds no tighter than 30 deg between its segments (a knee or elbow flexed past 150 deg is in the flesh)
  const r = clamp(dist, Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(30 * D)), (l1 + l2) * maxK);
  const a = (l1 * l1 - l2 * l2 + r * r) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let w = V.sub(pole, V.mul(u, V.dot(pole, u)));
  if (V.len(w) < 1e-6) w = Math.abs(u[1]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  w = V.norm(w);
  return { J: V.add(V.add(A, V.mul(u, a)), V.mul(w, h)), E: V.add(A, V.mul(u, r)), w, short: dist - r };
}
const DOWN = [0, -1, 0], FWD = [0, 0, 1], BACK = [0, 0, -1];
// a leg: thigh from the hip to the ankle target, the knee toward `pole`, the foot and toe given as world rotations
function legIK(B, S, ankle, footQ, toeQ, pole) {
  const d = B.S.preset.dim, hip = B.headAt('thigh_' + S);
  const k = ik2(hip, ankle, d.l1, d.l2, pole);
  B.setW('thigh_' + S, Q.aim(DOWN, FWD, V.sub(k.J, hip), k.w));
  B.setW('shin_' + S, Q.aim(DOWN, FWD, V.sub(k.E, k.J), k.w));
  B.setW('foot_' + S, footQ);
  B.setW('toe_' + S, toeQ || footQ);
  return k;
}
// an arm by IK to a grip: the palm's centre goes to `grip`; the hand wraps a bar along `axis` (thumb toward it) with
// its fingers as nearly in line with the forearm as the bar allows (a straight wrist), the elbow toward `pole`.
// Two passes, since the wrist depends on the hand's turn and the turn on the forearm. `roll` turns the hand about the
// bar (positive: knuckles over the top). Returns how far the palm ended from the grip.
function armIK(B, S, grip, axis, pole, o = {}) {
  const d = B.S.preset.dim, s = S === 'L' ? 1 : -1, sh = B.headAt('uarm_' + S);
  const palmL = [-s * d.palmIn, -d.palm, 0];   // the palm faces the body's midline at rest
  axis = V.norm(axis);
  let fdir = V.norm(V.sub(grip, sh)), handQ = null, k = null;
  for (let it = 0; it < 3; it++) {
    // fingers: across the bar, as close to the forearm's line as possible; thumb along the bar
    let fing = V.sub(fdir, V.mul(axis, V.dot(fdir, axis)));
    if (V.len(fing) < 1e-4) fing = [0, -1, 0];
    fing = V.norm(fing);
    if (o.roll) fing = Q.rot(Q.axis(axis, o.roll * s), fing);
    // hand rest frame: fingers -y, thumb +z, so y = -fing, z = axis, x = y x z
    const y = V.mul(fing, -1), z = axis, x = V.cross(y, z);
    handQ = Q.basis(x, y, z);
    const wrist = V.sub(grip, Q.rot(handQ, palmL));
    // the elbow may swing a little round the shoulder-wrist line from where the clip asked, toward where the forearm
    // meets the bar square (a straight wrist): a forearm along the bar would bend the wrist past what it can do
    if (o.free === false) k = ik2(sh, wrist, d.a1, d.a2, pole, 0.995);
    else {
      // (chosen smoothly: a soft minimum over the swings, so the elbow glides between them as the target moves instead
      // of jumping from one to the next; and a pole nearly along the shoulder-wrist line, which leaves the elbow's side
      // undecided, gives way to one down and out from the shoulder)
      const ax = V.norm(V.sub(wrist, sh)), side = V.add(Q.rot(B.world('chest').q, [-s * 0.8, -0.6, -0.2]), [0, 0, 0]);
      const perp = (v) => V.sub(v, V.mul(ax, V.dot(v, ax))), pp0 = perp(V.norm(pole)), ps = perp(V.norm(side));
      const kq = smooth((V.len(pp0) - 0.15) / 0.3), p0 = V.norm(V.add(V.mul(pp0, kq), V.mul(V.norm(ps), (1 - kq) * Math.max(V.len(pp0), 1e-3) + (1 - kq) * 0.3)));
      const cs = [];
      for (let j = -8; j <= 8; j++) {
        const a = j * 6 * D, kk = ik2(sh, wrist, d.a1, d.a2, Q.rot(Q.axis(ax, a), p0), 0.995);
        const fd = V.norm(V.sub(kk.E, kk.J)); cs.push([a, Math.abs(V.dot(fd, axis)) + 0.35 * (1 - Math.cos(a))]);
      }
      const cmin = Math.min(...cs.map((c) => c[1]));
      let sw = 0, sa = 0; for (const [a, c] of cs) { const w = Math.exp(-(c - cmin) / 0.05); sw += w; sa += w * a; }
      k = ik2(sh, wrist, d.a1, d.a2, Q.rot(Q.axis(ax, sa / sw), p0), 0.995);
    }
    fdir = V.norm(V.sub(k.E, k.J));
  }
  B.setW('uarm_' + S, Q.aim(DOWN, BACK, V.sub(k.J, sh), k.w));
  // ([archer9] the forearm's untwisted frame is the upper arm's turned about the elbow's hinge by the bend. It was aimed
  // with the same pole as the upper arm, which is the hinge's frame only for a small bend: past a right angle that
  // frame comes out turned half round, and the half of the hand's twist given to the forearm was then half of the wrong
  // turn: an arm folded at the draw or reaching over the shoulder had its forearm wrung 120 deg one way and its wrist
  // 60 back)
  const uq = B.world('uarm_' + S).q, fq = Q.mul(Q.fromTo(Q.rot(uq, DOWN), V.sub(k.E, k.J)), uq);
  // the forearm takes half the hand's twist about its own axis (pronation turns the radius, not the wrist)
  const rel = Q.mul(Q.conj(fq), handQ); let tw = Q.twist(rel, DOWN); if (tw[3] < 0) tw = tw.map((x) => -x);
  B.setW('farm_' + S, Q.mul(fq, Q.slerp(Q.id(), tw, 0.5)));
  // a hand that is not holding anything keeps its wrist within 45 deg of the forearm's line (the palm gives way, not
  // the wrist); a hand on a weapon (o.grip) stays on its grip
  if (!o.grip) {
    const fdW = V.norm(V.sub(k.E, k.J)), fing = Q.rot(handQ, [0, -1, 0]), th = Math.acos(clamp(V.dot(fing, fdW), -1, 1));
    if (th > 45 * D) { const ax2 = V.cross(fing, fdW); if (V.len(ax2) > 1e-6) handQ = Q.mul(Q.axis(V.norm(ax2), th - 45 * D), handQ); }
  }
  B.setW('hand_' + S, handQ);
  const palmW = V.add(B.world('hand_' + S).p, Q.rot(handQ, palmL));
  return V.dist(palmW, grip);
}
// an arm by angles, in the chest's frame: flex (forward raise), abd (out to the side), twist (about the arm), elbow
// flexion, and the hand's bend; `curl` turns the hand's palm toward the thigh
function armFK(B, S, flex, abd, twist, elbow, wrist = 0, curl = 0) {
  const s = S === 'L' ? 1 : -1, C = B.world('chest').q;
  const qs = Q.mul(Q.z(s * abd), Q.mul(Q.x(-flex), Q.y(s * twist)));
  B.setW('uarm_' + S, Q.mul(C, qs));
  B.set('farm_' + S, Q.mul(Q.y(s * twist * 0.3), Q.x(-elbow)));
  B.set('hand_' + S, Q.mul(Q.x(-wrist), Q.y(s * curl)));
}
function clav(B, S, up = 0, fwd = 0) { const s = S === 'L' ? 1 : -1; B.set('clav_' + S, Q.mul(Q.z(s * up), Q.y(-s * fwd))); }

// ---------------------------------------------------------------- feet on the ground
// A planted foot rolls heel, flat, ball: about the heel's contact point while it lowers after heel strike, flat on the
// ground, then about the ball (the toe staying flat) as the heel rises. The contact point is fixed in the ground, so in
// the body's frame it moves back at the body's speed. pitch: + toes up; yaw: toe-out (+ outward, per side sign).
function footAt(p, G, pitch, yaw) {
  const d = p.dim, Ry = Q.y(yaw), R = Q.mul(Ry, Q.x(-pitch));
  if (pitch >= 0) return { ankle: V.add(G, Q.rot(R, [0, d.ah, d.hb])), q: R, toe: R };
  const M = V.add(G, Q.rot(Ry, [0, d.ballY, d.hb + d.bb]));
  return { ankle: V.add(M, Q.rot(R, [0, d.ah - d.ballY, -d.bb])), q: R, toe: Ry };
}
// the stance pitch through the roll: heel strike at +hs, flat from `flat` to `rise`, then down to -off at toe-off
function rollPitch(s, duty, hs, flat, rise, off) {
  if (s < flat) return hs * (1 - smooth(s / flat));
  if (s < rise) return 0;
  const k = (s - rise) / (duty - rise);
  return -off * (k * k * (1.6 - 0.6 * k));   // gathers speed toward toe-off
}

// ---------------------------------------------------------------- gaits (walk, run): the lower body
// Each cycle starts at the left heel strike; the right foot is half a cycle behind. Returns signals for the upper body.
function gaitParams(kind, p, o) {
  const d = p.dim, H = d.H;
  if (kind === 'walk') {
    const S = stride('walk', p);
    // the fey walk like hunters: rolling in on the ball of the foot with the heel barely down, knees soft, the body
    // gliding level with little sway, the feet set nearly straight ahead (at the soldiers' toe-out the toe tip, the
    // last point down, drifted 5 mm sideways as it turned off the ground); the Concord walk like soldiers, heel first with a march's weight
    const fey = p.fey && !p.robe ? 1 : 0;
    return { kind, S, duty: 0.61, hs: (16 - 13 * fey) * D, flat: 0.10 + 0.06 * fey, rise: 0.36 - 0.08 * fey, off: 26 * D, lift: 0.045 * H * (1 + 0.3 * fey), kneeLift: 0.0, width: d.hipX * (0.85 - 0.25 * fey),
      reachSt: 0.992 - 0.02 * fey, load: 0.982 - 0.02 * fey, bob: 1 - 0.55 * fey, pelYaw: 5 * D, pelRoll: (4.5 - 2 * fey) * D, sway: 0.022 * H * (1 - 0.5 * fey), surge: 0.005 * H, lean: 2 * D + p.load * 6 * D + fey * 3 * D,
      armFlex: 16 * D, armBack: 12 * D, elbow: 14 * D, elbowAmp: 12 * D, chestYaw: 7 * D, toeOut: (6 - 3 * (p.fey ? 1 : 0)) * D };
  }
  if (o && o.jog) {
    // the infantry's run (the clip is still called jog): a soldier's run in kit, shorter flight than the long bounding
    // 'run', landing under the body
    const S = stride('jog', p), duty = clamp(0.5 * H / S, 0.2, 0.4), fey = p.fey && !p.robe ? 1 : 0;
    if (o.loaded) {
      // under a load (the engineer's sack): bent forward from the hips, knees kept bent, quicker shorter steps with the
      // feet barely leaving the ground, a little flight, little bounce; the free arm swings short
      const S = stride('carry', p), duty = clamp(0.5 * H / S, 0.25, 0.45);
      return { kind, jog: 1, loaded: 1, S, duty, cad: cadJog(p) * CARRY_K, fold: 0.5, hs: 4 * D, flat: duty * 0.25, rise: duty * 0.4, off: 22 * D,
        lift: 0.045 * H, kneeLift: 0.03 * H, width: d.hipX * 0.65, reachSt: 0.975, load: 0.95, bob: 0.12 * p.bounce, pelYaw: 5 * D, pelRoll: 5 * D,
        sway: 0.02 * H, surge: 0.004 * H, lean: 18 * D, armFlex: 16 * D, armBack: 14 * D, elbow: 50 * D, elbowAmp: 10 * D, chestYaw: 6 * D, toeOut: 8 * D };
    }
    // (26 Dec, the owner: "moves the legs a bit too fast, and looks more like a walk than a run": the double-time was
    // upright with the feet skimming the ground. Now a soldier's run as in the RTS he named: the torso leaning
    // 10-15 deg into it, the swing knee driven up and forward, the rear leg pushing off long behind, a clear flight
    // with both feet off the ground, the arms pumping; a load (tanks, rockets) shortens the flight and deepens the
    // bounce. The cadence is slower (cadJog) and the stride longer to match the ground speed.)
    const runDuty = clamp((0.4 + 0.14 * p.load) * H / S, 0.2, 0.36);
    return { kind, jog: 1, S, duty: runDuty, cad: cadJog(p), fold: (p.robe ? 0.6 : 0.72) * (1 - 0.25 * p.load), hs: (fey ? -1 : 5) * D, flat: runDuty * 0.2, rise: runDuty * 0.4, off: (42 - 8 * p.load - 8 * fey) * D,
      lift: (0.14 - 0.035 * fey) * H * (1 - 0.35 * p.load) * (p.robe ? 0.7 : 1), kneeLift: (0.12 - 0.03 * fey) * H * (1 - 0.35 * p.load) * (p.robe ? 0.6 : 1), width: d.hipX * (0.5 - 0.1 * fey),
      reachSt: 0.99, load: 0.97, bob: (0.42 + 0.2 * p.load) * p.bounce * (p.robe ? 0.5 : 1), pelYaw: 8 * D, pelRoll: 4 * D, sway: 0.01 * H, surge: 0.007 * H, lean: (13 + 3 * p.load - 2 * fey) * D + (p.jogLean || 0) * D,
      armFlex: 50 * D * p.swing, armBack: 40 * D * p.swing, elbow: 86 * D, elbowAmp: 20 * D, chestYaw: 13 * D * (0.6 + 0.4 * p.swing), toeOut: (4 - 4 * fey) * D };
  }
  const S = stride('run', p), duty = clamp(p.contact * H / S, 0.1, 0.42);
  // the fey run on the balls of the feet (no heel strike), long and low; soldiers land on the heel
  return { kind, S, duty, hs: (p.fey && p.crouch < 0.03 ? -2 : 9 * (1 - p.spring * 0.6)) * D, flat: duty * 0.18 * (1 - p.spring * 0.6) + 0.01, rise: duty * (0.35 - p.spring * 0.25), off: (34 + p.spring * 10) * D,
    lift: 0.13 * H * (1 - 0.4 * p.load) * (p.robe ? 0.45 : 1), kneeLift: 0.10 * H * (1 - 0.5 * p.load) * (p.robe ? 0.4 : 1), width: d.hipX * 0.45,
    reachSt: 0.985, load: 0.965, bob: p.bounce * (p.bound ?? 0.7), pelYaw: 8 * D, pelRoll: 5 * D, sway: 0.01 * H, surge: 0.008 * H, lean: p.lean * (p.leanK ?? (0.4 + 0.6 * (p.bound ?? 0.7))) * D,
    armFlex: 42 * D * p.swing, armBack: 38 * D * p.swing, elbow: 88 * D, elbowAmp: 20 * D, chestYaw: 12 * D * (0.6 + 0.4 * p.swing), toeOut: 3 * D, cad: cadence(p), fold: 1 };
}
// The pace rule (the lead's decision, one rule for every person-shaped unit of both factions). Game units cover
// three to four of their own heights a second, about four times what people do for their size, so no real gait fits.
// They run at about two steps a second (one cycle, two steps, of 0.95 to 1.2 a second), the cadence rising a little
// with speed, and the stride takes the rest: stride = speed / cadence, about 2.2 to 2.9 tiles a cycle at the game's
// speeds (a step of 1.5 to 2 statures: long, bounding, a little exaggerated). The feet stay planted only for as long
// as a leg can reach (`contact`, about half the stature of ground), so the stance is short and most of each step is
// flight; the body's rise and fall in the flight is timed by real gravity (1 tile = 2.5 m, g = 3.9 tiles/s^2), which
// is what makes the bound read as weight rather than as a film run fast. cadK (per preset) nudges the cadence: a
// laden Flame Trooper's steps are quicker and shorter, a Veilblade's longer.
//   cadence (cycles/s) = clamp(1.04 + 0.1 x (speed - 2.6), 0.95, 1.2) x cadK;  stride (tiles/cycle) = speed / cadence
export function cadence(p) { p = preset(p); return clamp(1.04 + 0.1 * (p.speed - 2.6), 0.95, 1.2) * (p.cadK || 1); }
// The jog (the lead's decision for the infantry's ordinary move; since 26 Dec a real run, leaning, with flight), at
// 2.6 to 2.8 steps a second. The figures are drawn larger than they are built (`ds`, the draw scale: 1.5 for infantry),
// so the ground a cycle covers on the model is the game's speed over the cadence, divided by the draw scale; the
// engine multiplies a gait's `dist` by the draw scale when it ties phase to distance.
// (26 Dec: 2.9 to 3 steps a second read as legs cycling too fast; now about 2.6 to 2.8, the stride longer to match)
//   cadJog (cycles/s) = clamp(1.32 + 0.07 x (speed - 2.6), 1.26, 1.4) x jogK;  stride('jog') = speed / cadJog / ds
export function cadJog(p) { p = preset(p); return clamp(1.32 + 0.07 * (p.speed - 2.6), 1.26, 1.4) * (p.jogK || 1); }
// a loaded walk's steps are quicker (and so shorter) than the jog's at the same ground speed
const CARRY_K = 1.15;
export function drawScale(p) { p = preset(p); return p.ds || 1.5; }
// stride: tiles covered in one cycle (two steps), so the engine ties phase to distance travelled: phase = dist / stride
export function stride(clip, p) {
  p = preset(p); const H = p.h;
  if (clip === 'walk') return (p.robe ? 0.62 : 0.8) * H * p.leg;
  if (clip === 'run') return p.speed / cadence(p);
  if (clip === 'jog') return p.speed / cadJog(p) / drawScale(p);
  if (clip === 'carry' || clip === 'run_carry') return p.speed / (cadJog(p) * CARRY_K) / drawScale(p);
  if (clip === 'turn_l' || clip === 'turn_r') return PI / 2;     // radians turned per cycle
  return 0;
}
// where a foot is at phase u (0 = its own heel strike) in the body's frame, rolling or swinging
function footGait(g, p, u, side) {
  const d = p.dim, s = side === 'L' ? 1 : -1, yaw = s * g.toeOut;
  // the heel's ground point when the foot lands is ahead of the hip so that the foot is under the hip at midstance
  const zMid = g.kind === 'walk' ? 0.5 : g.jog ? 0.5 : 0.45, z0 = -d.hb - d.bb * 0.35 + g.S * g.duty * zMid;
  const x = s * g.width;
  const stance = (uu) => {
    const G = [x, 0, z0 - g.S * uu];
    return footAt(p, G, rollPitch(uu, g.duty, g.hs, g.flat, g.rise, g.off), yaw);
  };
  if (u < g.duty) { const f = stance(u); f.contact = 1; f.u = u; return f; }
  // the swing: from toe-off to the next heel strike, its speed matched to the ground at both ends
  const sw = (u - g.duty) / (1 - g.duty), e = 1e-4;
  const a = stance(g.duty - e), a2 = stance(g.duty - 2 * e), b = stance(e), b0 = stance(0);
  const va = V.mul(V.sub(a.ankle, a2.ankle), (1 - g.duty) / e), vb = V.mul(V.sub(b.ankle, b0.ankle), (1 - g.duty) / e);
  const A = a.ankle, Bn = b0.ankle;
  let y, zz;
  if (g.kind === 'run') {
    // the sprint's swing, relative to the hip: the foot leaves going back and up, the heel folds high behind toward the
    // seat, the knee drives through with the foot tucked under it, the leg reaches out and the foot sweeps back to land
    // (swing-leg retraction: it meets the ground moving back, so it does not stub)
    const kH = d.H * (1 - 0.45 * p.load) * (p.robe ? 0.4 : 1) * (0.85 + 0.15 * p.spring) * (g.jog ? g.fold : 1), ex = p.robe ? 0.5 : 1;
    const zk = [[0, A[2]], [0.16, A[2] - 0.05 * kH], [0.4, -0.16 * kH], [0.64, 0.07 * kH], [0.86, Bn[2] + 0.05 * d.H * ex], [1, Bn[2]]];
    const yk = [[0, A[1]], [0.16, A[1] + 0.1 * kH], [0.4, d.ah + 0.29 * kH], [0.64, d.ah + 0.22 * kH], [0.86, Bn[1] + 0.07 * kH], [1, Bn[1]]];
    zz = keysM(sw, zk, va[2] * 0.45, vb[2] * 0.5);
    y = keysM(sw, yk, Math.max(va[1], 0.6 * d.H), Math.min(vb[1], -0.3 * d.H));
  } else {
    zz = herm(sw, A[2], Bn[2], va[2], vb[2]);
    y = herm(sw, A[1], Bn[1], va[1] * 0.5, vb[1]);
    // lift: the heel rises early in the swing (the knee folds), the foot clears the ground low in mid-swing, then is set down
    y += g.lift * Math.pow(Math.sin(PI * Math.pow(sw, 0.75)), 1.4);
  }
  const pitch = g.kind === 'run' ? keys(sw, [[0, -g.off], [0.2, -g.off * 0.9], [0.45, -g.off * 0.6], [0.7, -5 * D], [0.9, g.hs * 0.8], [1, g.hs]])
    : keys(sw, [[0, -g.off], [0.25, -g.off * 0.55], [0.6, 4 * D], [1, g.hs]]);
  const R = Q.mul(Q.y(yaw), Q.x(-pitch));
  // the toes bend back while the heel lifts and relax in the swing
  const toeBend = g.off * (1 - smooth(sw / 0.35));
  return { ankle: [x * (1 + 0.15 * Math.sin(PI * sw)), y, zz], q: R, toe: Q.mul(R, Q.x(-toeBend)), contact: 0, u, sw };
}
function legPole(p, q) { return Q.rot(q, [0, 0.15, 1]); }
// the pelvis height the legs allow: each leg may reach k x its length from hip to ankle; a soft minimum over both
function hipRoom(B, p, feet, pelQ, base, k) {
  const d = p.dim, out = {};
  for (const [S, s] of SIDES) {
    const hipOff = Q.rot(pelQ, [s * d.hipX, 0, 0]), f = feet[S], dx = base[0] + hipOff[0] - f.ankle[0], dz = base[2] + hipOff[2] - f.ankle[2];
    const R = d.legL * k[S], h2 = R * R - dx * dx - dz * dz;
    out[S] = f.ankle[1] - hipOff[1] + (h2 > 0 ? Math.sqrt(h2) : -Math.sqrt(-h2));
  }
  return out;
}
function gaitLower(B, p, kind, ph, o) {
  const g = gaitParams(kind, p, o), d = p.dim, H = d.H;
  const uL = fract(ph), uR = fract(ph + 0.5);
  const feet = { L: footGait(g, p, uL, 'L'), R: footGait(g, p, uR, 'R') };
  const c = Math.cos(TAU * ph), sn = Math.sin(TAU * ph);
  // pelvis: rotates forward on the side of the leg that swings forward (the left at the left heel strike), lists down on
  // the swing side in single support, shifts over the stance foot, and surges (slower at midstance)
  const yawP = -g.pelYaw * c;
  const roll = g.pelRoll * Math.sin(TAU * (ph - (kind === 'walk' ? 0.03 : 0.0)));
  const pitchP = g.lean * 0.35 + (kind === 'walk' ? 1.2 * D * Math.cos(2 * TAU * (ph - 0.1)) : 2 * D * Math.cos(2 * TAU * (ph - g.duty * 0.5)));
  const pelQ = Q.mul(Q.y(yawP), Q.mul(Q.x(pitchP), Q.z(roll)));
  const sway = g.sway * Math.sin(TAU * (ph - (kind === 'walk' ? 0.05 : 0.0)));
  const surge = -g.surge * Math.sin(2 * TAU * (ph - (kind === 'walk' ? 0.05 : g.duty * 0.5)));
  const base = [sway, 0, surge];
  // each leg's allowed reach through its stance: bent a little at loading, straighter at midstance, slack in the swing
  const reachK = (f) => {
    if (!f.contact) return 1.1;
    const s = f.u / g.duty;
    return kind === 'walk' ? lerp(g.reachSt, g.load, Math.sin(PI * clamp(s / 0.4)) * (s < 0.4 ? 1 : 0)) - p.crouch * 0.4
      : g.reachSt - (1 - g.load) * Math.sin(PI * s) * 0 - p.crouch * 0.4;
  };
  const room = hipRoom(B, p, feet, pelQ, base, { L: reachK(feet.L), R: reachK(feet.R) });
  let y = softmin(room.L, room.R, 0.004 * H);
  if (kind === 'run') {
    // a bound: each step a short stance that compresses like a spring, then a flight timed by gravity. The vertical speed
    // at landing (g x flight / 2) carries into the stance dip, so the curve is smooth where the foot meets the ground.
    // (the jog's draw scale: gravity acts on the drawn figure, so in the model's units it is g over the scale)
    const T = 1 / g.cad, tf = (0.5 - g.duty) * T, ts = g.duty * T, gr = g.jog ? G_TILES / drawScale(p) : G_TILES, vl = gr * tf / 2;
    const w = fract(ph * 2) / 2, A = vl * ts / PI * (0.75 + 0.25 * p.spring) * (p.robe ? 0.4 : 1);
    // take-off height: where the legs can still reach the ground at touch-down and toe-off
    const top = d.hipY * (g.loaded ? 0.945 : g.jog ? 0.985 : 0.975) - p.crouch * (g.jog ? 0.3 : 1) - 0.02 * H * p.load;
    let dy;
    if (w < g.duty) dy = -A * Math.sin(PI * w / g.duty);
    else { const tau = (w - g.duty) * T; dy = (vl * tau - gr * tau * tau / 2) * g.bob * (p.robe ? 0.35 : 1); }
    y = softmin(y - 0.002 * H, softmin(y + 0.01 * H, top + dy, 0.004 * H), 0.002 * H);
  } else y -= p.crouch + p.load * 0.01 * H;
  base[1] = y;
  B.set('root');
  B.setW('pelvis', pelQ, base);
  for (const [S] of SIDES) legIK(B, S, feet[S].ankle, feet[S].q, feet[S].toe, legPole(p, Q.y((S === 'L' ? 1 : -1) * g.toeOut * 1.5 + yawP * 0.5)));
  return { g, ph, c, sn, yawP, roll, pitchP, pelQ, feet, y, kind };
}

// ---------------------------------------------------------------- standing: feet planted, weight shifting
// cfg: L / R: [x, z, yaw] of each foot (heel-flat, yaw outward positive), shift: -1 all on the right .. +1 all on the
// left, crouch (of H), pelYaw, pelPitch, pelRoll extra, heel: { L, R } heel raised (0..1), base: extra pelvis offset
function stand(B, p, cfg) {
  const d = p.dim, H = d.H, feet = {};
  for (const [S, s] of SIDES) {
    const [x, z, yaw] = cfg[S], hr = (cfg.heel && cfg.heel[S]) || 0;
    const G = [x - 0, 0, z - d.hb - d.bb * 0.4];
    const f = footAt(p, G, -hr * 25 * D, s * yaw);
    // a foot being stepped: lifted clear while it moves (cfg.lift: 0..1)
    const lf = (cfg.lift && cfg.lift[S]) || 0;
    if (lf) { f.ankle = V.add(f.ankle, [0, lf * 0.035 * H, 0]); f.q = Q.mul(f.q, Q.x(lf * 6 * D)); f.toe = f.q; }
    feet[S] = f;
  }
  const sh = cfg.shift || 0, pelYaw = cfg.pelYaw || 0;
  const xMid = lerp(feet.R.ankle[0], feet.L.ankle[0], 0.5 + 0.5 * sh * 0.9), zMid = (feet.L.ankle[2] + feet.R.ankle[2]) / 2 + d.bb * 0.15;
  // the unweighted hip drops a little and its knee bends; the weighted leg is nearly straight
  const roll = -sh * 4.5 * D + (cfg.pelRoll || 0);
  const pelQ = Q.mul(Q.y(pelYaw), Q.mul(Q.x(cfg.pelPitch || 0), Q.z(roll)));
  const base = V.add([xMid, 0, zMid], cfg.base || [0, 0, 0]);
  const kL = 0.994 - 0.02 * clamp(-sh) - (cfg.crouch || 0) / d.legL, kR = 0.994 - 0.02 * clamp(sh) - (cfg.crouch || 0) / d.legL;
  const room = hipRoom(B, p, feet, pelQ, base, { L: kL, R: kR });
  base[1] = Math.min(room.L, room.R) - 0.002 * H;
  if (cfg.y !== undefined) base[1] = Math.min(base[1], cfg.y);
  B.set('root');
  B.setW('pelvis', pelQ, base);
  for (const [S, s] of SIDES) legIK(B, S, feet[S].ankle, feet[S].q, feet[S].toe, legPole(p, Q.y(s * (cfg[S][2] + 0.1) * 1.2 + pelYaw * 0.4)));
  return { feet, pelQ, base };
}
// the torso: spine and chest bend and turn; the head keeps its own world aim (eyes level unless told)
function torso(B, spineQ, chestQ) { B.set('spine', spineQ); B.set('chest', chestQ); }
function headLook(B, yaw, pitch, roll = 0, share = 0.4) {
  const want = Q.ypr(yaw, pitch, roll), C = B.world('chest').q;
  const neckW = Q.slerp(C, want, share);
  B.setW('neck', neckW); B.setW('head', want);
}
// breathing (4 s a breath): chest lift, shoulders rise
const breath = (t, rate = 0.25) => 0.5 - 0.5 * Math.cos(TAU * t * rate);

// ---------------------------------------------------------------- weapon frames and holds
// a frame { p, q } placed so that local point `pt` of the prop lands on world point `at`
function placeAt(q, pt, at) { return { p: V.sub(at, Q.rot(q, pt)), q }; }
// put the two-handed prop's bone at frame F (model space) and both hands on its grips; returns the hands' errors
// A two-handed weapon is placed from both hands: where the clip put it first (the butt in the shoulder, the lance at
// the hip), then moved, keeping its direction, until both grips are within the arms' reach. Each pass solves the arms
// on trial and shifts the weapon by what each hand fell short (both hands pulling at once settle on a compromise, the
// butt giving a little at the shoulder). The arms' own solve then lands both palms on their grips.
function fitGun(B, p, F, prop, o = {}) {
  const P = PROPS[prop], C = B.world('chest');
  if (!P.grips.L || !P.grips.R) return F;
  const hands = o.hands || ['R', 'L'];
  if (hands.length < 2) return F;
  F = { p: F.p.slice(), q: F.q };
  for (let it = 0; it < 6; it++) {
    let shift = [0, 0, 0], worst = 0;
    for (const S of hands) {
      let gp = P.grips[S].p;
      if (o.slide && o.slide[S] !== undefined) gp = [gp[0], gp[1], o.slide[S]];
      const at = V.add(F.p, Q.rot(F.q, pp(p, gp))), ax = Q.rot(F.q, [0, 0, 1]);
      const pole = (o.pole && o.pole[S]) || (S === 'R' ? Q.rot(C.q, [-0.8, -0.5, -0.4]) : Q.rot(C.q, [0.6, -0.8, -0.2]));
      armIK(B, S, at, ax, pole, { roll: (o.roll && o.roll[S]) || 0, grip: true, free: o.free && o.free[S] === false ? false : undefined });
      const h = B.world('hand_' + S), palm = V.add(h.p, Q.rot(h.q, [-(S === 'L' ? 1 : -1) * p.dim.palmIn, -p.dim.palm, 0]));
      const e = V.sub(palm, at), n = V.len(e);
      worst = Math.max(worst, n);
      // aim a touch inside the reach so the elbow is not locked straight
      if (n > 1e-5) shift = V.add(shift, V.mul(e, (n + 0.004 * p.h) / n));
    }
    if (worst < 0.0015) break;
    F.p = V.add(F.p, V.mul(shift, 0.8));
  }
  return F;
}
function holdGun(B, p, F, prop, o = {}) {
  const P = PROPS[prop], C = B.world('chest');
  if (!o.nofit) F = fitGun(B, p, F, prop, o);
  B.setW('gun', F.q, F.p);
  const err = {};
  for (const S of o.hands || ['R', 'L']) {
    const g = P.grips[S] || P.grips.R; let gp = g.p;
    if (o.slide && o.slide[S] !== undefined) gp = [gp[0], gp[1], o.slide[S]];
    const at = V.add(F.p, Q.rot(F.q, pp(p, gp))), ax = Q.rot(F.q, [0, 0, (o.thumb && o.thumb[S]) || g.thumb]);
    const pole = (o.pole && o.pole[S]) || (S === 'R' ? Q.rot(C.q, [-0.8, -0.5, -0.4]) : Q.rot(C.q, [0.6, -0.8, -0.2]));
    err[S] = armIK(B, S, at, ax, pole, { roll: (o.roll && o.roll[S]) || 0, grip: true, free: o.free && o.free[S] === false ? false : undefined });
  }
  return err;
}
// the shoulder pocket where a rifle butt sits, from the right shoulder and the chest
function pocket(B, p) {
  const d = p.dim, C = B.world('chest'), sh = B.headAt('uarm_R');
  return V.add(sh, Q.rot(C.q, [0.035 * d.H, -0.012 * d.H, 0.03 * d.H]));
}
// the gun bone's local frame, for engines that only want the result of an aim (the gun follows the chest)
function idleSeed(o) { return ((o && o.seed) | 0) >>> 0; }

// ---------------------------------------------------------------- common upper bodies
// arms swinging free with the gait (opposite the legs, lagging a little)
function freeArms(B, p, G, k = 1, opt = {}) {
  const g = G.g, lag = 0.04, sL = Math.cos(TAU * (G.ph - lag)), sR = -sL, load = p.load;
  for (const [S, s] of SIDES) {
    if (opt.skip && opt.skip[S]) continue;
    const sw = S === 'L' ? sL : sR;     // +1: arm forward
    const flex = (sw > 0 ? g.armFlex : g.armBack) * sw * k * (1 - 0.4 * load);
    const elbow = g.elbow + g.elbowAmp * (0.5 + 0.5 * sw) * k;
    const abd = (g.kind === 'run' ? 10 : 8) * D + p.girth * 3 * D + (opt.abd || 0);
    armFK(B, S, flex, abd, (g.kind === 'run' ? -12 : -6) * D * s * 0 + 10 * D, elbow, g.kind === 'run' ? 10 * D : 4 * D, -10 * D);
  }
}
// the torso over a gait: counter-rotating against the pelvis, leaning, the head held steady
function gaitTorso(B, p, G, opt = {}) {
  const g = G.g, chestYaw = g.chestYaw * G.c * (opt.yawK === undefined ? 1 : opt.yawK);
  const lean = g.lean + (opt.lean || 0);
  // the spine takes the counter-rotation against the pelvis and leans; the chest levels its roll
  const sp = Q.mul(Q.y(-G.yawP * 0.6 + chestYaw * 0.5), Q.mul(Q.x((lean - G.pitchP) * 0.55), Q.z(-G.roll * 0.7)));
  B.set('spine', sp);
  const chW = Q.ypr(chestYaw + (opt.yaw || 0), lean + (opt.chestPitch || 0), opt.roll || 0);
  B.setW('chest', Q.slerp(Q.mul(B.world('spine').q, Q.x(lean * 0.45)), chW, 0.7));
  clav(B, 'L', 0, 0); clav(B, 'R', 0, 0);
  headLook(B, (opt.lookYaw || 0) - chestYaw * 0.1, (opt.lookPitch || 0) + (G.kind === 'run' ? 6 : 3) * D, 0, 0.45);
}
// a vertical bounce signal for loose things (packs, held weapons): the pelvis's height change, lagged
function bounce(G, p, lag = 0.07) {
  const g = G.g;
  if (G.kind === 'walk') return Math.cos(2 * TAU * (G.ph - 0.3 - lag));
  return -Math.cos(2 * TAU * (G.ph - g.duty * 0.5 - lag));
}
function packLag(B, p, G, k = 1) {
  const b = G ? bounce(G, p, 0.1) : 0;
  const amt = (0.6 + p.load) * k;
  B.set('pack', Q.x(-b * 3 * D * amt), [0, b * 0.004 * p.h * amt, 0]);
}
// coat skirts or a robe's hem: each panel follows the thigh it hangs in front of, late, and swings out in a run
function skirts(B, p, G, o = {}) {
  const PW = B.world('pelvis').q;
  const th = (S) => { const q = Q.mul(Q.conj(PW), B.world('thigh_' + S).q), v = Q.rot(q, DOWN); return v; };
  const vL = th('L'), vR = th('R'), avg = V.norm(V.add(vL, vR));
  const fwd = Math.max(vL[2], vR[2]), back = Math.min(vL[2], vR[2]);
  const run = G && G.kind === 'run' ? 1 : 0, drag = (o.drag || 0) + run * 0.25;
  const setTo = (n, v) => B.set(n, Q.aim(DOWN, FWD, V.norm(v), FWD));
  setTo('skirt_F', [avg[0] * 0.3, -1, Math.max(fwd, 0) * 1.05 + 0.05 - drag * 0.3]);
  setTo('skirt_B', [avg[0] * 0.3, -1, Math.min(back, 0) * 0.9 - 0.08 - drag]);
  setTo('skirt_L', [Math.max(vL[0], 0.02) + 0.12, -1, vL[2] * 0.6 - drag * 0.5]);
  setTo('skirt_R', [Math.min(vR[0], -0.02) - 0.12, -1, vR[2] * 0.6 - drag * 0.5]);
}

// ---------------------------------------------------------------- small helpers for the sets
// a point in a bone's frame, in model space
const at = (B, n, v) => V.add(B.world(n).p, Q.rot(B.world(n).q, v));
const dirIn = (B, n, v) => Q.rot(B.world(n).q, v);
// a frame between two frames
const mixF = (a, b, k) => ({ p: V.lerp(a.p, b.p, k), q: Q.slerp(a.q, b.q, k) });
// a frame given in the chest's frame
const inChest = (B, p, pos, q) => ({ p: at(B, 'chest', V.mul(pos, p.h)), q: Q.mul(B.world('chest').q, q) });
// an arm hanging loose: a little out from the side, the elbow soft; sway in radians
function hang(B, p, S, sway = 0, opt = {}) {
  armFK(B, S, (opt.flex || 4 * D) + sway, (opt.abd || 7 * D) + p.girth * 2 * D, opt.twist || 8 * D, (opt.elbow || 12 * D) + Math.max(0, sway) * 0.5, opt.wrist || 5 * D, -8 * D);
}
// a target moving through a list of [u, point, axis] keys, eased from one to the next
function path(u, list) {
  if (u <= list[0][0]) return { p: list[0][1], a: list[0][2] };
  for (let i = 0; i < list.length - 1; i++) {
    const [u0, p0, a0] = list[i], [u1, p1, a1] = list[i + 1];
    if (u <= u1) { const k = smooth((u - u0) / (u1 - u0)); return { p: V.lerp(p0, p1, k), a: V.norm(V.lerp(a0, a1, k)), k, i }; }
  }
  const l = list[list.length - 1]; return { p: l[1], a: l[2] };
}
// the ready stance of each set, as a stand() config in H units: L / R [x, z, toe-out], shift, crouch, pelvis turn
function stanceCfg(p, c, extra = {}) {
  const H = p.h;
  const w = H * (p.stance || 1);           // (a figure built wider stands wider)
  return { L: [c.L[0] * w, c.L[1] * H, c.L[2]], R: [c.R[0] * w, c.R[1] * H, c.R[2]], shift: c.shift || 0, crouch: (c.crouch || 0) * H,
    pelYaw: c.yaw || 0, pelPitch: c.pitch || 0, ...extra };
}
// an idle's drift: a few slow sines that repeat exactly over the loop (k cycles per loop), for sway that never stops
const drift = (u, seed, k = [1, 2, 3]) => k.reduce((a, n, i) => a + Math.sin(TAU * (n * u + hash(seed, i))) / (i + 1), 0) / 1.8;
// the idle's schedule: weight shifts, glances and one gesture per loop, different for each variant
function idlePlan(v, fey) {
  const P = [
    { shift: [[0, 0.35], [0.22, 0.35], [0.3, -0.45], [0.56, -0.45], [0.64, 0.1], [0.82, 0.1], [0.9, 0.35], [1, 0.35]],
      look: [[0, 0], [0.08, 0], [0.11, 0.55], [0.2, 0.5], [0.23, 0.05], [0.4, 0.05], [0.43, -0.4], [0.5, -0.42], [0.53, 0], [1, 0]],
      lookP: [[0, 0], [0.43, 0], [0.46, 0.1], [0.5, 0.1], [0.53, 0], [1, 0]], gesture: [0.62, 0.8] },
    // the two short takes (IDLE_DUR: 8 s against the first's 12): one weight shift over and back, one glance, one gesture
    { shift: [[0, -0.3], [0.42, -0.3], [0.52, 0.4], [0.84, 0.4], [0.94, -0.3], [1, -0.3]],
      look: [[0, 0], [0.58, 0], [0.62, -0.55], [0.72, -0.5], [0.76, 0], [1, 0]],
      lookP: [[0, 0], [0.58, 0], [0.62, -0.05], [0.72, -0.06], [0.76, 0], [1, 0]], gesture: [0.08, 0.38] },
    { shift: [[0, 0.1], [0.06, 0.1], [0.16, 0.45], [0.5, 0.45], [0.6, -0.35], [0.88, -0.35], [0.98, 0.1], [1, 0.1]],
      look: [[0, 0], [0.04, 0], [0.08, -0.3], [0.16, -0.32], [0.2, 0], [0.64, 0], [0.68, 0.6], [0.8, 0.62], [0.84, 0], [1, 0]],
      lookP: [[0, 0], [0.64, 0], [0.68, -0.12], [0.8, -0.12], [0.84, 0], [1, 0]], gesture: [0.22, 0.5] },
  ];
  // the gestures' inner timings (shares of the loop after plan.gesture[0], before plan.gesture[1]) were drawn for a 16 s
  // loop: r scales them so they last as long in seconds in the shorter takes
  const plan = { ...P[v % P.length], r: 16 / IDLE_DUR[v % IDLE_DUR.length] };
  // a soldier at ease stands on one leg and then the other: the weight goes well over (the pelvis over the foot, the
  // other hip dropped and its knee soft), not a sway about the middle
  if (!fey) return { ...plan, shift: plan.shift.map(([u, val]) => [u, clamp(val * 1.9, -0.85, 0.85)]) };
  // a hunter's idle: long stillness, then each change made all at once (a fifth of a second), the head turning to
  // listen and stopping dead; the weight shifts the same way
  const snap = (k) => { const o = []; for (let i = 0; i < k.length; i++) { if (i > 0 && k[i][1] !== k[i - 1][1]) o.push([Math.max(o[o.length - 1][0] + 1e-3, k[i][0] - 0.012), k[i - 1][1]]); o.push(k[i]); } return o; };
  const look = plan.look.map(([u, val]) => [u, val * 1.3]);
  return { ...plan, shift: snap(plan.shift).map(([u, val]) => [u, val * 0.6]), look: snap(look), lookP: snap(plan.lookP) };
}

// ---------------------------------------------------------------- Rifleman: breech-loading rifle
// Ready: shouldered, cheek to the stock, a bladed stance (left foot forward, right back and turned out). attack (cd,
// the shot at phase 0): the kick goes through the shoulder (the chest rocks back, the shoulder is driven back, the
// muzzle climbs) and the weight rocks onto the back foot; the rifle comes down to the hip, the right hand drops the
// lever (the breech opens and the case flies), fetches a cartridge from the belt pouch, thumbs it home, closes the lever
// and the rifle goes back to the shoulder, settling on the aim before the next shot. The left hand never leaves the
// fore-stock. Idle: at ease with the rifle grounded at the right foot; shifts weight, looks about, checks the lock.
// Moving: at the port, across the chest.
// a rifleman's stance: narrow, the left foot forward and the right back and turned out, the weight a little forward
const RIFLE_STANCE = { L: [0.03, 0.13, 0.3], R: [-0.055, -0.12, 0.95], shift: 0.15, yaw: -32 * D, crouch: 0.004 };
function rifleAimBody(B, p, o = {}) {
  const k = o.kick || 0, rock = o.rock || 0, low = o.low || 0, br = o.breath || 0, step = o.step || 0;
  const c = { ...RIFLE_STANCE, L: [RIFLE_STANCE.L[0], RIFLE_STANCE.L[1] - step * 0.07, RIFLE_STANCE.L[2]] };
  stand(B, p, stanceCfg(p, c, { base: [0, 0, -rock * 0.022 * p.h - step * 0.03 * p.h], shift: RIFLE_STANCE.shift - rock * 0.5 - step * 0.2, lift: { L: o.lift || 0 } }));
  // the torso: bladed less than the hips, leaning into the gun; the kick (about 0.12 s) rocks the whole upper body back,
  // drives the right shoulder back and lifts the muzzle, big enough to read from the game camera
  const sp = Q.mul(Q.y(10 * D - k * 3 * D + low * 6 * D), Q.x(6 * D - k * 7 * D + low * 1 * D));
  B.set('spine', sp);
  B.set('chest', Q.mul(Q.y(5 * D + k * 9 * D + low * 4 * D), Q.mul(Q.x(4 * D - k * 6 * D + br * -0.8 * D + low * 2 * D), Q.z(-2 * D))));
  clav(B, 'L', 2 * D, 8 * D - low * 6 * D);
  clav(B, 'R', 9 * D * (1 - low) - k * 4 * D, -k * 12 * D - 3 * D);
}
function rifleAimFrame(B, p, k = 0, wob = [0, 0]) {
  const q = Q.mul(Q.y(wob[0]), Q.x(-k * 15 * D + wob[1]));
  return placeAt(q, pp(p, PROPS.rifle.butt), pocket(B, p));
}
// the cheek down on the stock, the eye along the sights
function rifleHead(B, p, k = 0, look = 0) {
  const want = Q.mul(Q.y(-4 * D + look), Q.mul(Q.x(16 * D * (1 - look * 0.5) - k * 9 * D), Q.z(-13 * D * (1 - Math.abs(look)))));
  B.setW('neck', Q.slerp(B.world('chest').q, want, 0.5)); B.setW('head', want);
}
// the rifle low for loading: butt by the right hip, muzzle up and forward, turned so the breech faces up and right
function rifleLoadFrame(B, p) {
  const H = p.h, pel = B.world('pelvis');
  const q = Q.mul(B.world('pelvis').q, Q.mul(Q.y(10 * D), Q.mul(Q.x(-38 * D), Q.z(-35 * D))));
  return placeAt(q, pp(p, PROPS.rifle.butt), at(B, 'pelvis', [-0.12 * H, 0.03 * H, 0.05 * H]));
}
const RIFLE = {
  // (on the move both hands are on it at the port, the Rifleman's carry; at the trail only the right)
  onGun: (n, u, p) => n === 'idle' ? { L: true, R: true } : n === 'attack' ? { L: true, R: u < 0.15 || u > 0.8 } : /run|walk|jog|turn/.test(n) ? (p && p.carry === 'port') || /turn/.test(n) ? { L: true, R: true } : { R: true } : { L: true, R: true },
  ready(B, p, u, t) {
    const br = breath(t);
    rifleAimBody(B, p, { breath: br });
    const F = rifleAimFrame(B, p, 0, [0.4 * D * Math.sin(TAU * u * 3), 0.3 * D * Math.sin(TAU * u * 2 + 1) - br * 0.4 * D]);
    rifleHead(B, p);
    return holdGun(B, p, F, 'rifle', { roll: { L: 0.3 } });
  },
  attack(B, p, u, t, dur) {
    // shot at u = 0; the timeline in shares of the cooldown
    const tk = t, k = kick(tk, 0.02, 0.1) + 0.2 * kick(tk - 0.06, 0.05, 0.18);
    // the sheet's 1.3 s: a half step back at 0.15 s, lever down at 0.3, hand to the pouch at 0.55, the cartridge in at
    // 0.8, lever up at 0.95, back on the aim from 1.05 and held; the front foot comes forward again as he settles
    const low = win(u, 0.06, 0.2, 0.74, 0.84), rock = kick(tk, 0.06, 0.35) * 0.8;
    const step = keys(u, [[0, 0], [0.065, 0], [0.135, 1], [0.855, 1], [0.925, 0], [1, 0]]), lift = Math.max(win(u, 0.04, 0.065, 0.135, 0.16), win(u, 0.83, 0.855, 0.925, 0.95));
    rifleAimBody(B, p, { kick: k * (1 - low), rock, low, step, lift });
    const Fa = rifleAimFrame(B, p, k), Fl = rifleLoadFrame(B, p);
    let F = mixF(Fa, Fl, low);
    F = fitGun(B, p, F, 'rifle', { roll: { L: 0.3 } });
    // the right hand: grip -> lever (open) -> pouch -> breech -> lever (close) -> grip
    const g = (pt) => V.add(F.p, Q.rot(F.q, pp(p, pt))), ax = Q.rot(F.q, [0, 0, 1]), down = Q.rot(F.q, [0, -1, 0]);
    const pouch = at(B, 'pelvis', [-0.09 * p.h, 0.045 * p.h, 0.07 * p.h]);
    const grip = g(PROPS.rifle.grips.R.p), lever = g([0, -0.045, 0.01]), breech = g([0, 0.02, 0.04]);
    const right = path(u, [[0.0, grip, ax], [0.16, grip, ax], [0.21, lever, ax], [0.26, lever, ax], [0.38, pouch, [0, -1, 0.3]], [0.45, pouch, [0, -1, 0.3]],
      [0.58, breech, down], [0.63, breech, down], [0.68, lever, ax], [0.73, lever, ax], [0.79, grip, ax], [1, grip, ax]]);
    B.setW('gun', F.q, F.p);
    const C = B.world('chest');
    const errL = armIK(B, 'L', g(PROPS.rifle.grips.L.p), ax, Q.rot(C.q, [0.6, -0.8, -0.2]), { roll: 0.3 , grip: true });
    const errR = armIK(B, 'R', right.p, right.a, Q.rot(C.q, [-0.8, -0.5 - low * 0.4, -0.4]), { grip: true });
    // the lever: down while the breech is open
    B.set('action', Q.x(-40 * D * win(u, 0.21, 0.24, 0.7, 0.73)));
    // the head: along the sights, down at the breech while loading
    rifleHead(B, p, k, 0);
    if (low > 0) { const hq = Q.slerp(B.world('head').q, Q.mul(B.world('chest').q, Q.x(30 * D)), low * 0.8); B.setW('neck', Q.slerp(B.world('chest').q, hq, 0.5)); B.setW('head', hq); }
  },
  // idle: order arms, the rifle grounded at the right foot; one gesture per loop: up to the port to check the lock
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t), dr = drift(u, v + 3);
    stand(B, p, { L: [0.07 * H, 0.01 * H, 0.22], R: [-0.07 * H, 0, 0.25], shift: sh, crouch: 0 });
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.035 * plan.r, plan.gesture[1] - 0.035 * plan.r, plan.gesture[1]);
    B.set('spine', Q.mul(Q.z(sh * 2.5 * D), Q.x(1 * D + dr * 0.6 * D + gw * 6 * D)));
    B.set('chest', Q.mul(Q.x(-1.5 * D - br * 1.5 * D + gw * 4 * D), Q.z(-sh * 1.5 * D)));
    clav(B, 'L', br * 1.5 * D, 0); clav(B, 'R', br * 1.5 * D + 2 * D, 0);
    // at the ready across the body: the right hand at the wrist of the stock before the right hip, the left on the
    // fore-stock, the muzzle to the front left, a little up: the port carry, lower and flatter. ([fig16] It stood grounded upright by the right foot, order arms:
    // from the game camera, high and above, an upright rifle is seen end-on and against the figure, a few pixels that
    // read as nothing (the owner's note 42). Laid across, it is the figure's longest line, across the light ground.)
    const P = B.world('pelvis'), dirO = Q.rot(P.q, V.norm([0.8, 0.1, 0.58]));
    const Fo = placeAt(Q.aim([0, 0, 1], [0, 1, 0], dirO, Q.rot(P.q, [-0.25, 1, 0.1])), pp(p, PROPS.rifle.grips.R.p), at(B, 'pelvis', [-0.1 * H, 0.075 * H, 0.13 * H]));
    // ...and the gesture, checking the lock: the same carry brought up a hand's breadth before the belt, the muzzle a
    // little higher and the gun rolled so the lock turns up to the eye. ([fig17] It went up to the port before the
    // chest, the breech to the eye, a half turn from the low carry: the right wrist bent square on the way, 114 deg,
    // and the forearm jumped.)
    const dirP = Q.rot(P.q, V.norm([0.72, 0.32, 0.6]));
    const Fp = placeAt(Q.aim([0, 0, 1], [0, 1, 0], dirP, Q.rot(P.q, [-0.6, 1, 0.1])), pp(p, PROPS.rifle.grips.R.p), at(B, 'pelvis', [-0.085 * H, 0.15 * H, 0.15 * H]));
    const F = mixF(Fo, Fp, smooth(gw));
    // (both hands on it throughout: at the ready and at the port alike, the right at the wrist, the left on the fore-stock)
    const C = B.world('chest');
    const errR = holdGun(B, p, F, 'rifle', { slide: { L: 0.19 }, pole: { R: Q.rot(C.q, [-0.4, -1, -0.15]), L: Q.rot(C.q, [0.3, -1, -0.2]) }, thumb: { L: 1, R: 1 } }).R;
    B.set('action', Q.x(-30 * D * win(u, plan.gesture[0] + 0.07 * plan.r, plan.gesture[0] + 0.09 * plan.r, plan.gesture[0] + 0.12 * plan.r, plan.gesture[0] + 0.14 * plan.r)));
    const look = loopKeys(u, plan.look), lp = loopKeys(u, plan.lookP);
    headLook(B, look * (1 - gw) + gw * -0.35, lp + gw * 0.45 + 0.02, sh * -2 * D, 0.45);
    return { L: gw > 0.99 ? 0 : 0, R: errR };
  },
  // the rifle on the move (p.carry): 'port' across the chest, the muzzle up by the left shoulder, both hands on it and
  // the elbows in; 'trail' in the right hand low at the side, the muzzle forward and a little down, the left arm
  // swinging; 'slope' the older carry, sloped up and back
  carry(B, p, G) {
    const H = p.h, b = bounce(G, p), C0 = () => B.world('chest').q, mode = p.carry || 'trail';
    if (mode === 'trail') {
      gaitTorso(B, p, G, { yawK: 0.9 });
      const sw = -Math.cos(TAU * (G.ph - 0.04)), P = B.world('pelvis');
      const hp = at(B, 'clav_R', [-0.045 * H, -0.33 * H, 0.04 * H + sw * 0.045 * H]);
      const dir = Q.rot(Q.mul(Q.y(Q.twist ? 0 : 0), P.q), V.norm([0.05, -0.18 + sw * 0.08, 1]));
      const F = { p: hp, q: Q.aim([0, 0, 1], [0, 1, 0], dir, [-0.3, 1, 0]) };
      holdGun(B, p, F, 'rifle', { hands: ['R'], pole: { R: Q.rot(C0(), [-0.3, -0.2, -1]) } });
      freeArms(B, p, G, 1, { skip: { R: 1 } });
      return;
    }
    if (mode === 'slope') {
      gaitTorso(B, p, G, { yawK: 0.6 });
      const F = inChest(B, p, [-0.075, -0.16 + b * 0.004, 0.13], Q.mul(Q.y(-12 * D), Q.mul(Q.x(-58 * D + b * 1.5 * D), Q.z(-62 * D))));
      return holdGun(B, p, F, 'rifle', { pole: { R: Q.rot(C0(), [-0.7, -0.7, -0.2]), L: Q.rot(C0(), [0.7, -0.7, -0.1]) } });
    }
    // port arms: the right hand at the wrist of the stock by the right hip, the left on the fore-stock (slid up to the
    // barrel band) in front of the left breast, so the rifle lies steeply across the chest with the muzzle up past
    // the left shoulder; it rides with the chest (the bounce only), the shoulders' counter-turn doing the running
    gaitTorso(B, p, G, { yawK: 0.45 });
    const C = B.world('chest');
    // (26 Dec, the lead: a true diagonal across the chest, the butt low by the right hip and the muzzle up past the
    // left shoulder, not upright before the face)
    const dir = Q.rot(C.q, V.norm([0.72, 0.64 + b * 0.02, 0.22]));
    const F = { p: at(B, 'chest', [-0.1 * H, -0.22 * H + b * 0.004 * H, 0.12 * H]), q: Q.aim([0, 0, 1], [0, 1, 0], dir, Q.rot(C.q, [0, 0.2, 1])) };
    return holdGun(B, p, F, 'rifle', { slide: { L: 0.21 }, pole: { R: Q.rot(C.q, [-0.4, -1, -0.15]), L: Q.rot(C.q, [0.3, -1, -0.2]) }, thumb: { L: 1, R: 1 } });
  },
  drop: 'rifle',
};

// ---------------------------------------------------------------- the action sets
const SETS = { rifle: RIFLE };
function setOf(p) { return SETS[p.set] || RIFLE; }

// ---------------------------------------------------------------- kneeling, and cloth
// Kneeling on the right knee (k: 0 standing .. 1 down; both: both knees, sitting back toward the heels). The right
// foot steps back and folds its toes under as the knee goes down; the left foot steps forward and plants flat.
function kneelLower(B, p, k, o = {}) {
  const d = p.dim, H = d.H, kr = 0.034 * H, ks = smoother(k);
  const both = o.both || 0;
  const standL = [0.065 * H, 0.03 * H], standR = [-0.065 * H, -0.02 * H];
  const kneeR = [-0.07 * H, kr, -0.02 * H], kneeL = [0.07 * H, kr, 0.0 * H];
  // the ankle over the tucked toes: high enough that the ball, not the toe tip, takes the ground
  const ay = d.ah * 1.25 + 0.04 * H;
  const shinFlat = (kn) => { const dy = ay - kn[1]; return [kn[0], ay, kn[2] - Math.sqrt(Math.max(0, d.l2 * d.l2 * 0.995 - dy * dy))]; };
  // left foot: flat ahead (a step: it lifts on the way); with both knees down it folds back like the right
  const lStep = smoother(clamp(k * 1.6)), lLift = Math.pow(Math.max(0, Math.sin(PI * lStep)), 0.35) * 0.03 * H;
  const fL0 = footAt(p, [standL[0], 0, standL[1] - d.hb - d.bb * 0.4], 0, 0.25);
  const fL1 = footAt(p, [0.075 * H, 0, 0.19 * H - d.hb], 0, 0.15);
  let ankL = V.add(V.lerp(fL0.ankle, fL1.ankle, lStep), [0, lLift, 0]), qL = Q.slerp(fL0.q, fL1.q, lStep), tL = qL;
  const fR0 = footAt(p, [standR[0], 0, standR[1] - d.hb - d.bb * 0.4], 0, -0.3);
  const aR1 = shinFlat(kneeR), qR1 = Q.mul(Q.y(-0.1), Q.x(62 * D)), tR1 = Q.y(-0.1);
  const rLift = Math.pow(Math.max(0, Math.sin(PI * ks)), 0.35) * 0.04 * H;
  let ankR = V.add(V.lerp(fR0.ankle, aR1, ks), [0, rLift, 0]), qR = Q.slerp(fR0.q, qR1, ks), tR = Q.slerp(fR0.toe, tR1, ks);
  if (both) {
    const aL1 = shinFlat(kneeL), qL1 = Q.mul(Q.y(0.1), Q.x(62 * D));
    const kb = smoother(both);
    ankL = V.lerp(ankL, aL1, kb); qL = Q.slerp(qL, qL1, kb); tL = Q.slerp(tL, Q.y(0.1), kb);
  }
  // the pelvis: from standing height down over the right knee (the thigh upright, a little forward)
  const pelQ = Q.mul(Q.y((o.yaw || 0) - 0.1 * ks), Q.mul(Q.x((o.pitch || 0) + 4 * D * ks), Q.z(o.roll || 0)));
  const standY = d.hipY * 0.985 - (o.crouch0 || 0);
  const kneelY = kr + d.l1 * Math.cos(12 * D) - both * 0.04 * H;
  const base = [lerp(0, -0.01 * H, ks), lerp(standY, kneelY, ks), lerp(0.005 * H, kneeR[2] + d.l1 * Math.sin(12 * D) * (1 - both) - both * 0.04 * H, ks)];
  if (o.base) for (let i = 0; i < 3; i++) base[i] += o.base[i];
  const feet = { L: { ankle: ankL }, R: { ankle: ankR } };
  const room = hipRoom(B, p, feet, pelQ, base, { L: 0.995, R: 0.995 });
  base[1] = Math.min(base[1], room.L, room.R);
  // solve, then lift whatever went into the ground: a kneecap below its own radius raises the pelvis, a toe below
  // the ground raises its foot (two passes settle both)
  for (let pass = 0; pass < 3; pass++) {
    B.set('root'); B.setW('pelvis', pelQ, base);
    legIK(B, 'L', ankL, qL, tL, legPole(p, Q.y(0.2)));
    legIK(B, 'R', ankR, qR, tR, Q.rot(Q.y(-0.15), [0, -0.3 * ks, 1]));
    let lift = 0, liftL = 0, liftR = 0;
    for (const S of ['L', 'R']) {
      lift = Math.max(lift, kr * 0.95 - B.world('shin_' + S).p[1]);
      const f = B.world('foot_' + S), t = B.world('toe_' + S);
      const low = Math.min(V.add(f.p, Q.rot(f.q, [0, -d.ah, -d.hb]))[1], V.add(f.p, Q.rot(f.q, [0, -d.ah + d.ballY, d.bb]))[1], V.add(t.p, Q.rot(t.q, [0, -d.ballY, d.tt - d.bb]))[1]);
      if (S === 'L') liftL = Math.max(0, -low); else liftR = Math.max(0, -low);
    }
    if (lift <= 1e-4 && liftL <= 1e-4 && liftR <= 1e-4) break;
    base[1] += Math.max(0, lift); ankL = V.add(ankL, [0, liftL, 0]); ankR = V.add(ankR, [0, liftR, 0]);
  }
  return { base, pelQ };
}
Q.fromTo = (a, b) => { a = V.norm(a); b = V.norm(b); const c = V.dot(a, b); if (c < -0.9999) return Q.axis(Math.abs(a[0]) < 0.9 ? V.cross(a, [1, 0, 0]) : V.cross(a, [0, 1, 0]), PI); const x = V.cross(a, b); return Q.norm([x[0], x[1], x[2], 1 + c]); };
// cloth chains and pendulums: each link hangs under gravity, part-way along its parent (so a cloak lies on the back),
// with the stream of a run (a world vector) and a sway taken more by the later links
const CHAINS = [['cloak_L1', 'cloak_L2', 'cloak_L3'], ['cloak_R1', 'cloak_R2', 'cloak_R3'], ['mantle_1', 'mantle_2'], ['pennant_1', 'pennant_2'], ['stole_F1', 'stole_F2'], ['stole_B1', 'stole_B2'],
  ['scarf_A1', 'scarf_A2', 'scarf_A3', 'scarf_A4'], ['scarf_B1', 'scarf_B2', 'scarf_B3', 'scarf_B4'], ['lantern_1', 'lantern_2'], ['hood'],
  ['cloakF_L1', 'cloakF_L2', 'cloakF_L3'], ['cloakF_R1', 'cloakF_R2', 'cloakF_R3'], ['cloakS_L'], ['cloakS_R']];
const CLOTH_BODY = { cloak: 0.75, mantle: 0.85, stole: 0.8, scarf: 0.2, pennant: 0, lantern: 0, hood: 0.9 };
// [archer9] (30 Dec, the owner on the Archer: "the cloak clips through the body and seems to split into little shreds
// in some animations") The cloak's chains, three links down each side of the back. Each link hangs by gravity (a little
// with its parent, so the cloth keeps some of the back's line), streams and sways as the clip says, and then gives way
// to what is in its way: the trunk, the hips, the thighs and the calves as capsules (their radii set so that the rest
// pose, where court_hunt.js lays the cloth just off the skin, touches none of them), pushed out the way cloth goes, up
// and back and never sideways through a leg, and the ground, along which a link that reaches it lies, back from her
// heels. A link keeps its parent's turn about its own line: the chest's heading goes down the whole sheet, so both
// sides stay one cloth when she stands side-on to shoot (they were set in the world's frame, and the two halves
// crossed through each other at every turn of the chest).
const CLOAK_RUN = { a0: 14, a1: 20, flap: 6 };
// ([fig14] each capsule a little fuller, and a margin of 1% of her height, was trunk 0.074, hips 0.072, thigh 0.064, shin
// 0.046, margin 0.006: the cloak's sides lie round her hips and thighs wider than the chain's two lines, and in the
// crouch of her idles and at the ready the thighs came back into them; cloth inside the body, cloak and mantle, at LOD
// 0 10,434 vertex-frames -> 4,676 (dev/cloth3d.mjs), the sheet still hanging within a finger of where it did)
const CLOAK_R = { trunk: 0.08, hips: 0.085, thigh: 0.08, shin: 0.05, margin: 0.01 };
function cloakColliders(B, p) {
  const H = p.h, C = B.world('chest'), Pv = B.world('pelvis'), caps = [];
  caps.push([B.headAt('spine'), V.add(C.p, Q.rot(C.q, [0, 0.11 * H, 0])), CLOAK_R.trunk * H]);
  caps.push([V.add(Pv.p, Q.rot(Pv.q, [-0.035 * H, -0.01 * H, -0.012 * H])), V.add(Pv.p, Q.rot(Pv.q, [0.035 * H, -0.01 * H, -0.012 * H])), CLOAK_R.hips * H]);
  for (const [S] of SIDES) {
    const hip = B.world('thigh_' + S).p, knee = B.world('shin_' + S).p, ank = B.world('foot_' + S).p;
    caps.push([hip, knee, CLOAK_R.thigh * H], [knee, ank, CLOAK_R.shin * H]);
  }
  // the way out for cloth: back from the chest (level), and the chest's own side-to-side line, along which it is never pushed
  let nb = Q.rot(C.q, [0, 0, -1]); nb = [nb[0], 0, nb[2]];
  if (V.len(nb) < 0.25) { nb = Q.rot(C.q, [0, -1, 0]); nb = [nb[0], 0, nb[2]]; }   // (fallen: back is along the body, toward the feet)
  nb = V.len(nb) > 1e-4 ? V.norm(nb) : [0, 0, -1];
  let sx = Q.rot(C.q, [1, 0, 0]); sx = V.norm(V.sub(sx, V.mul(nb, V.dot(sx, nb))));
  return { caps, nb, sx, H };
}
function cloakPush(K, pt, margin) {
  let moved = pt;
  for (const [a, b, r] of K.caps) {
    const ab = V.sub(b, a), t = clamp(V.dot(V.sub(moved, a), ab) / (V.dot(ab, ab) || 1), 0, 1), q = V.add(a, V.mul(ab, t)), dv = V.sub(moved, q), dist = V.len(dv), depth = r + margin - dist;
    if (depth <= 0) continue;
    // (out along the capsule's own normal with the sideways part taken off and a lean to the back and up: a cloak
    // slides down a back and over a calf, it does not part round a thigh)
    let n = dist > 1e-5 ? V.mul(dv, 1 / dist) : K.nb;
    n = V.sub(n, V.mul(K.sx, V.dot(n, K.sx) * 0.85)); n = V.add(n, V.add(V.mul(K.nb, 0.35), [0, 0.1, 0]));
    n = V.norm(n);
    // (softly at first touch, so a link grazing a limb does not twitch)
    moved = V.add(moved, V.mul(n, depth * smooth(depth / (0.02 * K.H)) * 1.15));
  }
  return moved;
}
function cloak(B, p, c, ch) {
  const K = cloakColliders(B, p), H = p.h, side = ch[0].includes('_R') ? -1 : 1, floor = 0.012 * H;
  for (let i = 0; i < ch.length; i++) {
    if (!B.rest[ch[i]]) break;
    const n = ch[i], r = B.rest[n], restDir = V.norm(V.sub(r.b.tail, r.b.head)), f = (i + 1) / ch.length;
    const par = B.world(r.parent), along = Q.rot(par.q, restDir), hp = B.headAt(n), L = V.len(V.sub(r.b.tail, r.b.head));
    const sway = Math.sin(TAU * (c.t * 0.37 + i * 0.13 + side * 0.06)) * 0.05 * c.idle * f;
    let dir = V.add(V.lerp([0, -1, 0], along, i === 0 ? 0.3 : 0.45), V.mul(c.stream, 0.6 + 0.6 * f));
    dir = V.add(dir, V.add(V.mul(K.sx, sway), V.mul(K.nb, sway * 0.4)));
    if (c.lag) dir = V.add(dir, V.mul(c.lag, 0.5 + 0.5 * f));
    dir = V.norm(dir);
    // [fig12] (31 Dec: in the run the cloak "lifts and swings to the bow side as a lifted flap"; from the game's camera it
    // stood up beside her head) In a run or a walk the link goes back from straight down by no more than CLOAK_RUN's
    // angle for its place down the chain, at the run's full stream: each link took its parent's line and the stream on
    // top of it, so the stream added up link by link and the hem stood out level behind her shoulders. The angle comes
    // and goes with the stride a beat late (c.flap), so the sheet rides the run's rhythm instead of standing still in the
    // air. (Below about 35 deg a hem behind her never shows above her shoulders from the game's camera.)
    const sh = Math.hypot(c.stream[0], c.stream[2]);
    if (sh > 0.05) {
      const lim = (CLOAK_RUN.a0 + CLOAK_RUN.a1 * f + CLOAK_RUN.flap * f * (c.flap || 0)) * D, ang = Math.acos(clamp(-dir[1], -1, 1));
      if (ang > lim) {
        let hz = [dir[0], 0, dir[2]]; hz = V.len(hz) > 1e-4 ? V.norm(hz) : V.norm([c.stream[0], 0, c.stream[2]]);
        dir = V.add(V.mul(hz, Math.sin(lim)), [0, -Math.cos(lim), 0]);
      }
    }
    // the body in the way: the link's middle and its end, twice over
    for (let it = 0; it < 2; it++) for (const k of [0.5, 1]) {
      const pt = V.add(hp, V.mul(dir, L * k)), q = cloakPush(K, pt, CLOAK_R.margin * H);
      if (q !== pt) dir = V.norm(V.sub(q, hp));
    }
    // the ground: a link that would end under it lies on it instead, pointing where it was going, or back from her
    if (hp[1] + dir[1] * L < floor) {
      const y = clamp((floor - hp[1]) / L, -1, 1); let flat = [dir[0], 0, dir[2]];
      flat = V.add(flat, V.mul(K.nb, 0.3 + (V.len(flat) < 0.2 ? 1 : 0)));
      flat = V.len(flat) > 1e-6 ? V.norm(flat) : K.nb;
      dir = V.add(V.mul(flat, Math.sqrt(1 - y * y)), [0, y, 0]);
    }
    B.setW(n, Q.mul(Q.fromTo(along, dir), par.q));
  }
}
// [storm1] (31 Dec, the owner: "lets make it more a large mantle all around him") A great mantle's two fronts, the
// Stormcaller's: a chain down each side of his chest's front, posed as cloak() poses the back's (gravity, a little of
// the chest's line, the body in the way, the ground) but with the way out for cloth forward instead of back, and his arms
// in the way too. An arm, or a thigh stepping forward, lifts the front over it (pushed forward and up, never back into
// him), so the fronts drape over the forearms at rest and fall back as the arms go up for the storm; a run's or the
// cast's stream carries them a quarter as far as the back, which flies while the fronts keep to him.
// (floor, H: the fronts stand off the chain's line, in front of it, by up to a tenth of his height; fallen on his face
// the line must stay that far up or the cloth beyond it goes into the ground)
const CLOAKF = { arm: 0.058, farm: 0.05, stream: 0.25, lean: 0.35, floor: 0.1 };
function frontCloak(B, p, c, ch) {
  const K = cloakColliders(B, p), H = p.h, floor = CLOAKF.floor * H;
  K.nb = V.mul(K.nb, -1);
  // (the arms: pushed out of them forward and up, whatever side of the arm the link is on: cloth lies over a forearm)
  const arms = [];
  for (const [S] of SIDES) {
    const sh = B.world('uarm_' + S).p, el = B.world('farm_' + S).p, wr = B.world('hand_' + S).p;
    arms.push([sh, el, CLOAKF.arm * H], [el, wr, CLOAKF.farm * H]);
  }
  const over = (pt) => {
    let q = pt;
    for (const [a, b, r] of arms) {
      const ab = V.sub(b, a), t = clamp(V.dot(V.sub(q, a), ab) / (V.dot(ab, ab) || 1), 0, 1), cpt = V.add(a, V.mul(ab, t)), dv = V.sub(q, cpt), dist = V.len(dv), depth = r + CLOAK_R.margin * H - dist;
      if (depth <= 0) continue;
      // out the arm's near side that faces forward and up: the normal turned toward the chest's front
      let n = dist > 1e-5 ? V.mul(dv, 1 / dist) : K.nb;
      n = V.norm(V.add(n, V.add(V.mul(K.nb, 1.2 * Math.max(0, -V.dot(n, K.nb)) + CLOAKF.lean), [0, 0.2, 0])));
      // (how far along n until the point leaves the capsule: the capsule's own radius, not the depth along the normal)
      const along = V.dot(n, dv), need = -along + Math.sqrt(Math.max(0, along * along - (dist * dist - (r + CLOAK_R.margin * H) ** 2)));
      q = V.add(q, V.mul(n, need * smooth(need / (0.02 * H)) * 1.05));
    }
    return q;
  };
  for (let i = 0; i < ch.length; i++) {
    if (!B.rest[ch[i]]) break;
    const n = ch[i], r = B.rest[n], restDir = V.norm(V.sub(r.b.tail, r.b.head)), f = (i + 1) / ch.length;
    const par = B.world(r.parent), along = Q.rot(par.q, restDir), hp = B.headAt(n), L = V.len(V.sub(r.b.tail, r.b.head));
    const sway = Math.sin(TAU * (c.t * 0.37 + i * 0.13 + 0.3)) * 0.04 * c.idle * f;
    let dir = V.add(V.lerp([0, -1, 0], along, i === 0 ? 0.3 : 0.45), V.mul(c.stream, (0.6 + 0.6 * f) * CLOAKF.stream));
    dir = V.add(dir, V.add(V.mul(K.sx, sway), V.mul(K.nb, sway * 0.4)));
    if (c.lag) dir = V.add(dir, V.mul(c.lag, (0.5 + 0.5 * f) * CLOAKF.stream));
    dir = V.norm(dir);
    for (let it = 0; it < 2; it++) for (const k of [0.35, 0.7, 1]) {
      const pt = V.add(hp, V.mul(dir, L * k)), q = over(cloakPush(K, pt, CLOAK_R.margin * H));
      if (q !== pt) dir = V.norm(V.sub(q, hp));
    }
    if (hp[1] + dir[1] * L < floor) {
      const y = clamp((floor - hp[1]) / L, -1, 1); let flat = [dir[0], 0, dir[2]];
      flat = V.add(flat, V.mul(K.nb, 0.3 + (V.len(flat) < 0.2 ? 1 : 0)));
      flat = V.len(flat) > 1e-6 ? V.norm(flat) : K.nb;
      dir = V.add(V.mul(flat, Math.sqrt(1 - y * y)), [0, y, 0]);
    }
    B.setW(n, Q.mul(Q.fromTo(along, dir), par.q));
  }
}
// [storm2] (31 Dec: the Stormcaller's upper arms came through his mantle at the shoulders as he raised the staff)
// A great mantle's shoulder, one bone at each shoulder's joint, carrying the yoke over it and the cloth that lies on
// the upper arm (court_hunt.js hunterCape's yoke): it turns with the clavicle and as much of the upper arm's turn beyond
// it as keeps the places where that cloth lies out of the arm's capsule (a slerp about the joint: blended as weights
// between the arm and the chest, the same cloth was drawn in toward the joint and into the deltoid). An arm raised for
// the storm lifts the yoke with it, as a cope's shoulders ride up on the arms; an arm that moves away under the cloth
// leaves it where it hangs. (dev/cloth3d.mjs, LOD 0, cloth inside the body a frame: idle 20 -> 13, turns 17-18 -> 9-10,
// jog 10 -> 5, the call 23 -> 19; the largest stretch in the call 3.1x -> 4.2x, at the back of the shoulder as the
// arms go up, where the yoke rising with them pulls on the cloth the back's chains hold)
const CLOAKS = { k: 0.04, arm: 0.058, margin: 0.012 };
function shoulderCloak(B, p, n) {
  const S = n.slice(-1), s = S === 'L' ? 1 : -1, H = p.h, cl = B.world('clav_' + S), cq = cl.q, ua = B.world('uarm_' + S), uq = ua.q, J = ua.p;
  // (the upper arm's capsule as posed, and the cloth's places round it at rest: over the joint, and round its outer
  // half, front, side and back, a little down its length, as far off its line as the capsule and the margin; in the
  // clavicle's frame, which carries them when the mantle takes none of the arm)
  const el = B.world('farm_' + S).p, ra = CLOAKS.arm * H, rc = ra + CLOAKS.margin * H, pts = [[0, rc, 0]];
  for (const dy of [0.02, 0.07, 0.12]) for (const a of [-70, -35, 0, 35, 70]) pts.push([s * rc * Math.cos(a * D), -dy * H, rc * Math.sin(a * D)]);
  const inArm = (f) => {
    const q = Q.slerp(cq, uq, f), ab = V.sub(el, J);
    let worst = 0;
    for (const pt of pts) {
      const w = V.add(J, Q.rot(q, pt)), t = clamp(V.dot(V.sub(w, J), ab) / (V.dot(ab, ab) || 1), 0, 1), dist = V.len(V.sub(w, V.add(J, V.mul(ab, t))));
      worst = Math.max(worst, ra - dist);
    }
    return worst;
  };
  // (as little of the arm's turn as keeps those places out of it, and never less than CLOAKS.k: the cloth goes with the
  // arm that pushes into it and lags the arm that moves away under it)
  let f = CLOAKS.k;
  if (inArm(f) > 0) { let lo = f, hi = 1; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (inArm(m) > 0) lo = m; else hi = m; } f = hi; }
  B.setW(n, Q.slerp(cq, uq, f));
}
function cloth(B, p, c) {
  for (const ch of CHAINS) {
    if (!B.rest[ch[0]]) continue;
    const kind = ch[0].replace(/_.*/, ''), body = CLOTH_BODY[kind] || 0;
    if (kind === 'cloak') { cloak(B, p, c, ch); continue; }
    if (kind === 'cloakF') { frontCloak(B, p, c, ch); continue; }
    if (kind === 'cloakS') { shoulderCloak(B, p, ch[0]); continue; }
    for (let i = 0; i < ch.length; i++) {
      if (!B.rest[ch[i]]) break;
      const n = ch[i], r = B.rest[n], restDir = V.norm(V.sub(r.b.tail, r.b.head)), f = (i + 1) / ch.length;
      const par = B.world(r.parent), along = Q.rot(par.q, restDir);
      const side = ch[0].includes('_B') || ch[0].includes('_R') ? -1 : 1;
      const sway = Math.sin(TAU * (c.t * 0.37 + i * 0.13 + side * 0.2)) * 0.08 * c.idle;
      let dir = V.add(V.lerp([0, -1, 0], along, body * (1 - 0.3 * f)), V.mul(c.stream, (kind === 'lantern' ? 0.5 : 0.6 + 0.6 * f) * (kind === 'hood' ? 0.3 : 1)));
      dir = V.add(dir, [sway, 0, sway * 0.5]);
      if (kind === 'lantern' && c.swing) dir = V.add(dir, Q.rot(par.q, [0, 0, 0])) , dir = V.add(dir, c.swing);
      if (kind === 'scarf') dir = V.add(dir, V.mul(along, 0.25));
      // the ground stops it: a link whose end would hang below the ground lies along it instead (a fallen figure's
      // scarf ends hung straight down through the ground, 0.1 to 0.2 tiles deep)
      const hp = B.headAt(n), L = V.len(V.sub(r.b.tail, r.b.head)), dn = V.norm(dir), floor = 0.01 * p.h;
      if (hp[1] + dn[1] * L < floor) {
        const y = clamp((floor - hp[1]) / L, -1, 1), flat = Math.hypot(dn[0], dn[2]) > 1e-3 ? [dn[0], 0, dn[2]] : [along[0], 0, along[2]];
        const fl = V.len(flat) > 1e-6 ? V.norm(flat) : [0, 0, -1];
        dir = V.add(V.mul(fl, Math.sqrt(1 - y * y)), [0, y, 0]);
      }
      B.setW(n, Q.fromTo(restDir, dir));
    }
  }
}
// what the cloth sees of the clip: the stream of air in a run, the swing of a pendulum, idle sway. ([archer8] the run's
// stream about 45 deg back, was nearly level: seen from the game's high camera a cloak streaming out level stood up
// beside the head like wings and widened the shoulders; the owner, 30 Dec: "the cape makes the archer's shoulders
// look very large")
function clothCtx(B, G, t, kind) {
  const C = B.world('chest');
  // (flap: the stride's lift of the cloth, a beat after the body's own: up as she comes down onto a foot)
  if (G && G.kind === 'run') { const b = bounce(G, null, 0.15); return { t, idle: 0.3, stream: [0, 0.1 + 0.05 * b, -0.75], flap: bounce(G, null, 0.3), swing: [0, 0, -0.25 + 0.2 * Math.cos(TAU * G.ph * 2)] }; }
  if (G) return { t, idle: 0.6, stream: [0, 0, -0.25], flap: bounce(G, null, 0.3), swing: [0, 0, 0.12 * Math.cos(TAU * (G.ph * 2 - 0.25))] };
  return { t, idle: kind === 'whip' ? 3 : 1, stream: kind === 'whip' ? [0.2 * Math.sin(t * 9), 0.3, -0.6] : [0, 0, -0.02], swing: [0.03 * Math.sin(t * 1.3), 0, 0.03 * Math.cos(t * 0.9)] };
}

// ---------------------------------------------------------------- Rocketeer: shoulder launcher
// Ready: braced and low, the left foot forward, the tube on the right shoulder with the cheek by its sight. attack
// (cd 2.4, the launch at phase 0): the tube jolts back and up through the shoulder and the backblast roars out
// behind (events: blast), he lowers the tube off the shoulder to cradle it at the hip, the left hand reaches over the
// right shoulder to the rack on his back for a rocket (events: rocket in the left hand), slides it into the breech at
// the tube's rear, and the tube goes back up to the shoulder and settles on the aim.
const ROCKET_STANCE = { L: [0.07, 0.13, 0.3], R: [-0.08, -0.12, 0.9], shift: 0.2, yaw: -25 * D, crouch: 0.03 };
function rocketBody(B, p, k = 0, low = 0, br = 0) {
  stand(B, p, stanceCfg(p, ROCKET_STANCE, { base: [0, 0, -k * 0.012 * p.h] }));
  B.set('spine', Q.mul(Q.y(12 * D + low * 8 * D), Q.x(9 * D - k * 4 * D + low * 3 * D)));
  B.set('chest', Q.mul(Q.y(8 * D + k * 4 * D), Q.x(4 * D - k * 3 * D - br * D)));
  clav(B, 'L', 0, 6 * D); clav(B, 'R', 6 * D * (1 - low) - k * 2 * D, -k * 5 * D);
}
// where the tube rests: on top of the right shoulder (over the upper arm's head), not at the collarbone's inner end
// beside the neck, where it would pass through a helmet
const tubeRest = (B, p, z = 0) => at(B, 'clav_R', [-(p.dim.shX - 0.02 * p.h) * 0.8, 0.045 * p.h, z * p.h]);
function rocketFrame(B, p, k = 0) {
  const sh = tubeRest(B, p, 0.01);
  return placeAt(Q.x(-k * 6 * D - 2 * D), pp(p, [0, -0.035, -0.1]), V.add(sh, [0, 0, -k * 0.02 * p.h]));
}
function rocketLowFrame(B, p) {
  const q = Q.mul(B.world('pelvis').q, Q.mul(Q.y(15 * D), Q.mul(Q.x(-40 * D), Q.z(-10 * D))));
  return placeAt(q, pp(p, [0, 0, -0.1]), at(B, 'pelvis', [-0.1 * p.h, 0.11 * p.h, 0.08 * p.h]));
}
const ROCKET = {
  strike: [0, 0.8],
  onGun: (n, u) => n === 'idle' || n === 'run' || n === 'jog' || n === 'walk' || n.startsWith('turn') ? { R: true } : n === 'attack' ? { R: true, L: u < 0.08 || u > 0.78 } : { L: true, R: true },
  ready(B, p, u, t) {
    rocketBody(B, p, 0, 0, breath(t));
    const F = rocketFrame(B, p);
    rifleHead(B, p, 0, 0.05);
    // (the right elbow on the attack's pole: the aim held between shots is the aim the reload ends on)
    return holdGun(B, p, F, 'launcher', { pole: { L: Q.rot(B.world('chest').q, [0.3, -1, 0]), R: Q.rot(B.world('chest').q, [-0.6, -0.8, -0.2]) } });
  },
  attack(B, p, u, t) {
    const k = kick(t, 0.03, 0.16), low = win(u, 0.04, 0.125, 0.68, 0.8);
    rocketBody(B, p, k * (1 - low), low);
    let F = mixF(rocketFrame(B, p, k), rocketLowFrame(B, p), low);
    F = fitGun(B, p, F, 'launcher');
    B.setW('gun', F.q, F.p);
    const C = B.world('chest'), g = (pt) => V.add(F.p, Q.rot(F.q, pp(p, pt))), ax = Q.rot(F.q, [0, 0, 1]);
    armIK(B, 'R', g(PROPS.launcher.grips.R.p), ax, Q.rot(C.q, [-0.6, -0.8, -0.2]), { grip: true });
    // the left hand: fore-grip -> over the right shoulder to the rack -> the breech -> fore-grip
    const rack = at(B, 'chest', [0.05 * p.h, 0.2 * p.h, -0.1 * p.h]), breechP = g([0, 0.03, -0.32]);
    // the sheet's 2.4 s: lowered by 0.3 s, over the left shoulder to the rack by 0.5, venturi swung open at 0.9, the
    // rocket slid in 1.1-1.5, the venturi closed at 1.6, shouldered and aimed 1.8-2.4
    const L = path(u, [[0, g(PROPS.launcher.grips.L.p), ax], [0.1, g(PROPS.launcher.grips.L.p), ax], [0.21, rack, [0, 1, 0]], [0.25, rack, [0, 1, 0]],
      [0.37, breechP, ax], [0.46, breechP, ax], [0.62, g([0, 0.03, -0.18]), ax], [0.67, g([0.03, 0.0, -0.3]), ax], [0.75, g(PROPS.launcher.grips.L.p), ax], [1, g(PROPS.launcher.grips.L.p), ax]]);
    B.set('action', Q.y(70 * D * win(u, 0.34, 0.375, 0.64, 0.67)));
    // (the elbow swings up and out as the hand goes over the shoulder to the rack, on a pole given, not searched: left
    // to find its own way the elbow flipped from below the arm to above it in one frame)
    armIK(B, 'L', L.p, L.a, Q.rot(C.q, V.norm(V.lerp([0.5, -0.8, -0.1], [0.8, 0.3, -0.2], win(u, 0.1, 0.18, 0.3, 0.4)))), { grip: true, free: false });
    rifleHead(B, p, k * 0.6, 0.05);
    if (low > 0) { const hq = Q.slerp(B.world('head').q, Q.mul(C.q, Q.mul(Q.y(-25 * D), Q.x(25 * D))), low * 0.8); B.setW('head', hq); }
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t), dr = drift(u, v + 7);
    stand(B, p, { L: [0.075 * H, 0.02 * H, 0.25], R: [-0.07 * H, 0, 0.3], shift: sh });
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.04 * plan.r, plan.gesture[1] - 0.04 * plan.r, plan.gesture[1]);
    B.set('spine', Q.mul(Q.z(sh * 2.5 * D), Q.x(2 * D + dr * 0.6 * D)));
    B.set('chest', Q.mul(Q.x(-1 * D - br * 1.5 * D), Q.mul(Q.z(-sh * 1.5 * D + gw * 4 * D), Q.y(gw * -6 * D))));
    clav(B, 'L', br * 1.5 * D, 0); clav(B, 'R', br * 1.5 * D + 6 * D + gw * 6 * D, 0);
    // the tube sloped back on the right shoulder; the gesture: shrugs it higher and settles it
    const q = Q.mul(B.world('chest').q, Q.mul(Q.x(-(28 + 10 * gw) * D + PI), Q.y(PI)));
    const F = placeAt(Q.mul(B.world('chest').q, Q.x(-62 * D - gw * 8 * D)), pp(p, [0, -0.035, -0.06]), tubeRest(B, p));
    holdGun(B, p, F, 'launcher', { hands: ['R'], pole: { R: Q.rot(B.world('chest').q, [-0.5, -1, 0.2]) } });
    hang(B, p, 'L', dr * 3 * D);
    headLook(B, loopKeys(u, plan.look), loopKeys(u, plan.lookP) + 0.03, 0, 0.45);
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.7 });
    const F = placeAt(Q.mul(B.world('chest').q, Q.x(-25 * D + bounce(G, p) * 2 * D)), pp(p, [0, -0.035, -0.06]), tubeRest(B, p));
    holdGun(B, p, F, 'launcher', { hands: ['R'], pole: { R: Q.rot(B.world('chest').q, [-0.5, -1, 0.2]) } });
    freeArms(B, p, G, 1, { skip: { R: 1 } });
  },
  events(clip, u, p) {
    if (clip.split(':')[0] !== 'attack') return {};
    return { blast: u < 0.12 ? 1 - u / 0.12 : 0, rocketInHand: u > 0.22 && u < 0.6 ? 1 : 0, rocketLoaded: u < 0.005 || u > 0.6 ? 1 : 0, rocketBone: 'prop_L', venturi: win(u, 0.34, 0.375, 0.64, 0.67) };
  },
  drop: 'launcher',
};

// ---------------------------------------------------------------- Field Surgeon: the injector
// attack (heals, cd 1): standing, the injector held out at arm's length toward the patient, the thumb pumping the vial
// once a second; tend (extra): kneeling over a patient, the injector at work, the left hand on him. Idle: checks the
// satchel, looks about. Runs with the arms free, the satchel bouncing.
function injector(B, p, S, aimP, pump = 0) {
  const C = B.world('chest'), sh = B.headAt('uarm_' + S);
  const dir = V.norm(V.sub(aimP, sh)), grip = V.add(sh, V.mul(dir, (p.dim.a1 + p.dim.a2) * 0.82));
  armIK(B, S, V.add(grip, V.mul(dir, -pump * 0.012 * p.h)), V.norm(V.add(dir, [0, 0.4, 0])), Q.rot(C.q, [-0.6, -1, -0.3]));
}
const MEDIC = {
  ready(B, p, u, t) {
    stand(B, p, stanceCfg(p, { L: [0.065, 0.06, 0.3], R: [-0.07, -0.06, 0.5], shift: 0.1, yaw: -15 * D }));
    torso(B, Q.mul(Q.y(8 * D), Q.x(3 * D)), Q.mul(Q.y(4 * D), Q.x(1 * D - breath(t) * D)));
    clav(B, 'L'); clav(B, 'R');
    injector(B, p, 'R', [-0.05 * p.h, 0.65 * p.h, 1.5]);
    hang(B, p, 'L', 0, { flex: 10 * D, elbow: 25 * D });
    headLook(B, -4 * D, 8 * D);
  },
  attack(B, p, u, t) {
    stand(B, p, stanceCfg(p, { L: [0.065, 0.08, 0.3], R: [-0.07, -0.06, 0.5], shift: 0.25, yaw: -15 * D }));
    torso(B, Q.mul(Q.y(10 * D), Q.x(5 * D)), Q.mul(Q.y(6 * D), Q.x(3 * D)));
    clav(B, 'L'); clav(B, 'R', 3 * D, 4 * D);
    const pump = kick(t, 0.05, 0.1) + kick(t - 0.45, 0.05, 0.1);
    injector(B, p, 'R', [-0.05 * p.h, 0.55 * p.h, 1.5], pump);
    // the left hand steadies the injector's barrel
    const W = B.world('hand_R'), tip = V.add(W.p, Q.rot(W.q, [0.01 * p.h, -0.06 * p.h, 0.06 * p.h]));
    armIK(B, 'L', tip, Q.rot(W.q, [0, 0, 1]), Q.rot(B.world('chest').q, [0.5, -1, -0.3]));
    headLook(B, -4 * D, 14 * D);
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t), dr = drift(u, v + 11);
    stand(B, p, { L: [0.07 * H, 0.015 * H, 0.25], R: [-0.07 * H, 0, 0.3], shift: sh });
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.04 * plan.r, plan.gesture[1] - 0.04 * plan.r, plan.gesture[1]);
    torso(B, Q.mul(Q.z(sh * 2.5 * D), Q.x(1 * D + dr * D + gw * 8 * D)), Q.mul(Q.x(-1 * D - br * 1.5 * D + gw * 8 * D), Q.mul(Q.z(-sh * 1.5 * D), Q.y(-gw * 18 * D))));
    clav(B, 'L', br * 1.5 * D); clav(B, 'R', br * 1.5 * D);
    // hands clasped behind the back; the gesture: changes a vial from the satchel at the right hip
    const sat = at(B, 'pelvis', [-0.12 * H, 0.03 * H, 0.04 * H]), behind = at(B, 'pelvis', [-0.01 * H, 0.02 * H, -0.12 * H]);
    const hR = V.lerp(V.add(behind, [-0.02 * H, 0, 0]), sat, smooth(gw));
    // (the elbow's pole out to the side: pointing back, the elbow flipped over as the hand came round the hip)
    armIK(B, 'R', hR, V.norm(V.lerp([1, 0, 0], [0, 0, 1], smooth(gw))), Q.rot(B.world('chest').q, [-1, -0.3, 0]));
    const hL = V.lerp(V.add(behind, [0.02 * H, 0.01 * H, -0.005 * H]), V.add(sat, [0.04 * H, 0.04 * H, 0.04 * H]), smooth(gw) * 0.9);
    armIK(B, 'L', hL, V.norm(V.lerp([1, 0, 0], [0, 0, 1], smooth(gw))), Q.rot(B.world('chest').q, [0.8, -0.4, -0.6]));
    headLook(B, loopKeys(u, plan.look) * (1 - gw) - gw * 0.5, loopKeys(u, plan.lookP) + gw * 0.5, 0, 0.45);
  },
  clips: {
    tend(B, p, u, t) {
      // [fig16] on both knees, upright over the patient: kneeling on one, the raised left thigh came through the top of
      // her skirt at the hip crease (22 cloth vertices a frame inside it); the hem is kept off the ground by surgeon.js
      kneelLower(B, p, 1, { both: 1, base: [0, 0.05 * p.h, 0.02 * p.h] });
      torso(B, Q.mul(Q.y(6 * D), Q.x(14 * D)), Q.mul(Q.x(12 * D + breath(t) * D), Q.y(4 * D)));
      clav(B, 'L'); clav(B, 'R');
      const pump = kick(fract(t) , 0.05, 0.12), pat = [0.0, 0.08 * p.h, 0.4 * p.h];
      injector(B, p, 'R', V.add(pat, [-0.05 * p.h, 0, 0]), pump);
      armIK(B, 'L', V.add(pat, [0.08 * p.h, 0.02 * p.h, -0.04 * p.h]), [1, 0, 0.3], Q.rot(B.world('chest').q, [0.6, -0.8, -0.4]));
      headLook(B, 0, 35 * D);
    },
  },
  // [fig16] on the move the arms swing a little wider than a soldier's: at his width her hands passed through the bell of
  // the skirt at the sides at every swing (6 cloth vertices a frame inside, dev/cloth3d.mjs)
  carry(B, p, G) { gaitTorso(B, p, G); freeArms(B, p, G, 1, { abd: 13 * D }); },
  clipInfo: { tend: { dur: 2, loop: true } },
  alias: { heal: 'attack' },
  events(clip, u) { return clip === 'attack' || clip === 'heal' || clip === 'tend' ? { bulb: Math.max(win(u, 0, 0.03, 0.08, 0.2), win(u, 0.45, 0.48, 0.53, 0.65)), vial: 1 } : { vial: 0.3 }; },
  drop: null,
};

// ---------------------------------------------------------------- Flame Trooper: the lance and the tanks
// Ready: braced wide and low, leaning into the hose, the lance at the hip. attack (cd 0.28, a burst; the clip is four
// bursts long, 1.12 s, and loops while he sprays): the lance sweeps a little side to side, the body throbs back against
// the jet's push and leans in again. Idle: the lance held low across, the tanks' weight on him: he hitches the straps
// up and rolls the shoulders. Runs laden: shorter, quicker steps, a stoop, the tanks lagging on his back.
const FLAME_STANCE = { L: [0.085, 0.12, 0.35], R: [-0.09, -0.1, 0.8], shift: 0.25, yaw: -15 * D, crouch: 0.045 };
function flameBody(B, p, push = 0) {
  stand(B, p, stanceCfg(p, FLAME_STANCE, { base: [0, 0, -push * 0.008 * p.h] }));
  B.set('spine', Q.mul(Q.y(8 * D), Q.x(14 * D - push * 3 * D)));
  B.set('chest', Q.mul(Q.y(4 * D), Q.x(7 * D - push * 2 * D)));
  clav(B, 'L', -2 * D, 6 * D); clav(B, 'R', -2 * D, 0);
}
function flameFrame(B, p, sweep = 0, push = 0) {
  const q = Q.mul(Q.y(sweep), Q.x(6 * D - push * 2 * D));
  return placeAt(Q.mul(B.world('pelvis').q, Q.mul(Q.conj(B.world('pelvis').q), q)), [0, 0, 0], at(B, 'pelvis', [-0.08 * p.h, 0.1 * p.h, 0.13 * p.h]));
}
const FLAME = {
  strike: [0, 0.2],
  onGun: () => ({ L: true, R: true }),
  attackDur: (p) => p.cd * 4,
  ready(B, p, u, t) {
    // (leaning into the jet's push as the spray does, so the bursts throb out of this pose and back to it)
    flameBody(B, p, 0.5);
    const F = flameFrame(B, p, 0.6 * D * Math.sin(TAU * u), 0.5);
    headLook(B, 0, 12 * D);
    return holdGun(B, p, F, 'lance');
  },
  attack(B, p, u, t) {
    const push = 0.6 + 0.4 * Math.sin(TAU * u * 4 - 1) * 0.5, sweep = 8 * D * Math.sin(TAU * u);
    flameBody(B, p, push);
    const F = flameFrame(B, p, sweep, push);
    headLook(B, sweep * 0.6, 10 * D);
    return holdGun(B, p, F, 'lance');
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t, 0.3), dr = drift(u, v + 13);
    stand(B, p, { L: [0.08 * H, 0.02 * H, 0.3], R: [-0.08 * H, 0, 0.35], shift: sh, crouch: 0.012 * H });
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.03 * plan.r, plan.gesture[1] - 0.03 * plan.r, plan.gesture[1]);
    // the hitch: twice in the gesture the shoulders heave up and the tanks bounce
    const hitch = gw * Math.max(0, Math.sin(TAU * (u - plan.gesture[0]) / (plan.gesture[1] - plan.gesture[0]) * 2));
    torso(B, Q.mul(Q.z(sh * 2.5 * D), Q.x(7 * D + dr * D)), Q.mul(Q.x(3 * D - br * 2 * D - hitch * 4 * D), Q.z(-sh * 1.5 * D)));
    clav(B, 'L', br * 2 * D + hitch * 10 * D); clav(B, 'R', br * 2 * D + hitch * 10 * D);
    // (the lance held a hand's breadth out from the belly, so the wrists stay straight on a stout figure)
    const F = { p: at(B, 'pelvis', [0.0, 0.06 * H, 0.14 * H]), q: Q.mul(B.world('pelvis').q, Q.mul(Q.y(70 * D), Q.x(25 * D))) };
    holdGun(B, p, F, 'lance', { pole: { R: Q.rot(B.world('chest').q, [-0.5, -1, -0.3]), L: Q.rot(B.world('chest').q, [0.5, -1, -0.3]) } });
    headLook(B, loopKeys(u, plan.look), loopKeys(u, plan.lookP) + 0.06, 0, 0.4);
    B.set('pack', Q.x(-hitch * 3 * D), [0, hitch * 0.012 * H, 0]);
    return { pack: true };
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.5, lean: 6 * D });
    const b = bounce(G, p);
    const F = inChest(B, p, [-0.02, -0.25 + b * 0.005, 0.15], Q.mul(Q.y(55 * D), Q.x(-15 * D)));
    return holdGun(B, p, F, 'lance', { pole: { R: Q.rot(B.world('chest').q, [-0.6, -0.8, -0.2]), L: Q.rot(B.world('chest').q, [0.6, -0.8, -0.2]) } });
  },
  events(clip, u) { return clip === 'attack' ? { jet: 1 } : { pilot: 1 }; },
  drop: 'lance',
};

// ---------------------------------------------------------------- Engineer: wrench, pick, hammer, torch, a sack
// attack (cd 1.5, the blow at ev 0.36): the wrench wound back over the right shoulder, brought down hard on the target
// in front, the body following through, and drawn back up. mine (1.6 s): the pick swung from over the right shoulder
// down at the seam in front of his feet (ev 0.5), worked free and raised again. build (0.8 s): hammering at the
// building in front of him at chest height, the left hand steadying the work. weld (3 s): crouched, the torch drawn
// slowly along a seam, the left arm shielding the eyes. carry: the run with a sack of coal over the right shoulder.
const ENG_STANCE = { L: [0.07, 0.08, 0.3], R: [-0.075, -0.06, 0.6], shift: 0.15, yaw: -15 * D, crouch: 0.02 };
const ENGINEER = {
  ev: 0,
  shows: { work_coal: ['pick'], work_aether: ['wrench', 'canister'], work_build: ['wrench'], work_repair: ['wrench'], run_carry: ['wrench', 'sack'], default: ['wrench'] },
  ready(B, p, u, t) {
    stand(B, p, stanceCfg(p, ENG_STANCE));
    torso(B, Q.mul(Q.y(10 * D), Q.x(6 * D)), Q.mul(Q.y(5 * D), Q.x(3 * D - breath(t) * D)));
    clav(B, 'L'); clav(B, 'R', 4 * D);
    armIK(B, 'R', at(B, 'chest', [-0.1 * p.h, -0.14 * p.h, 0.12 * p.h]), Q.rot(B.world('chest').q, [0.1, 0.6, 1]), Q.rot(B.world('chest').q, [-0.6, -1, -0.3]));
    armIK(B, 'L', at(B, 'chest', [0.08 * p.h, -0.2 * p.h, 0.12 * p.h]), [0, 0, 1], Q.rot(B.world('chest').q, [0.6, -1, -0.3]));
    headLook(B, -5 * D, 6 * D);
  },
  attack(B, p, u, t) {
    const H = p.h;
    // the sheet: the blow lands at phase 0, the wrench is drawn back and wound up over the right shoulder and held
    // there; the swing down is the last 0.18 s of the loop (wind 1 up .. -0.35 struck through)
    const wind = keys(u, [[0, -0.3], [0.08, -0.38], [0.2, -0.1], [0.5, 1], [0.88, 1.03], [1, -0.3]]);
    stand(B, p, stanceCfg(p, ENG_STANCE, { base: [0, -Math.max(0, -wind) * 0.02 * H, Math.max(0, -wind) * 0.03 * H - Math.max(0, wind) * 0.01 * H], shift: 0.15 - wind * 0.3 }));
    torso(B, Q.mul(Q.y(10 * D + wind * 25 * D), Q.x(6 * D - wind * 8 * D)), Q.mul(Q.y(5 * D + wind * 15 * D), Q.x(3 * D - wind * 10 * D)));
    clav(B, 'L'); clav(B, 'R', 4 * D + Math.max(0, wind) * 15 * D, -wind * 10 * D);
    const C = B.world('chest');
    const up = at(B, 'chest', [-0.16 * H, 0.26 * H, -0.08 * H]), hitP = at(B, 'pelvis', [-0.02 * H, 0.12 * H, 0.3 * H]), rest = at(B, 'chest', [-0.1 * H, -0.14 * H, 0.12 * H]);
    const hp = wind >= 0 ? V.lerp(rest, up, smooth(wind)) : V.lerp(rest, hitP, smooth(-wind / 0.35));
    // (the wrench's line turns from forward to back by way of upright: lerped straight it passed through nothing and
    // flipped over in one frame; the hand is wound up clear of the shoulder, not folded into it)
    const half = (a, m, c, w) => w < 0.5 ? V.lerp(a, m, w * 2) : V.lerp(m, c, w * 2 - 1);
    const ax = wind >= 0 ? V.norm(half(Q.rot(C.q, [0.1, 0.6, 1]), Q.rot(C.q, [0.05, 1, 0.1]), Q.rot(C.q, [0, 0.3, -1]), smooth(wind))) : V.norm(V.lerp(Q.rot(C.q, [0.1, 0.6, 1]), [0, -0.5, 1], smooth(-wind / 0.35)));
    // (free: false, the elbow where the pole says: searched for, it flipped over as the hand passed by the shoulder)
    armIK(B, 'R', hp, ax, Q.rot(C.q, [-0.7, -0.7 + wind * 0.5, -0.3]), { free: false });
    armIK(B, 'L', at(B, 'chest', [0.1 * H, -0.18 * H, 0.1 * H + Math.max(0, -wind) * 0.06 * H]), [0, 0, 1], Q.rot(C.q, [0.6, -1, -0.3]));
    headLook(B, -5 * D, 12 * D + Math.max(0, -wind) * 15 * D);
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t), dr = drift(u, v + 17);
    stand(B, p, { L: [0.075 * H, 0.015 * H, 0.3], R: [-0.07 * H, 0, 0.35], shift: sh, crouch: 0.008 * H });
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.03 * plan.r, plan.gesture[1] - 0.03 * plan.r, plan.gesture[1]);
    torso(B, Q.mul(Q.z(sh * 2.5 * D), Q.x(3 * D + dr * D)), Q.mul(Q.x(-br * 1.5 * D + gw * 3 * D), Q.z(-sh * 1.5 * D)));
    clav(B, 'L', br * 1.5 * D); clav(B, 'R', br * 1.5 * D);
    headLook(B, loopKeys(u, plan.look) * (1 - gw), loopKeys(u, plan.lookP) + gw * 0.3, 0, 0.45);
    // the gesture: wipes the brow with the back of the left wrist while the wrench taps against the right palm... a toss
    const toss = gw * Math.max(0, Math.sin(TAU * 3 * (u - plan.gesture[0]) / (plan.gesture[1] - plan.gesture[0])));
    armIK(B, 'R', V.add(at(B, 'clav_R', [-0.11 * H, -0.36 * H + gw * 0.12 * H + toss * 0.03 * H, 0.04 * H + gw * 0.12 * H]), [0, 0, 0]), V.norm(V.lerp([0, 0, 1], [0.3, 0.8, 0.5], gw)), Q.rot(B.world('chest').q, [-0.6, -1, -0.4]));
    const brow = at(B, 'head', [0.0, 0.08 * H, 0.08 * H]);
    armIK(B, 'L', V.lerp(at(B, 'clav_L', [0.11 * H, -0.36 * H, 0.03 * H]), brow, win(u, plan.gesture[0], plan.gesture[0] + 0.03 * plan.r, plan.gesture[0] + 0.07 * plan.r, plan.gesture[0] + 0.1 * plan.r)), [-1, 0, 0], Q.rot(B.world('chest').q, [0.8, -0.6, -0.2]));
  },
  carry(B, p, G) { gaitTorso(B, p, G); freeArms(B, p, G, 1); B.set('prop_R'); },
  clips: {
    // the pick: two-handed, right hand sliding up to the head on the backswing and down to the left at the blow
    work_coal(B, p, u, t) {
      // (the blow takes 0.15 s from the top to the seam: faster, the pick spun round the hands between two frames)
      const H = p.h, sw = keys(u, [[0, 0.1], [0.32, 1], [0.375, 0.95], [0.5, -0.05], [0.56, -0.12], [0.7, -0.05], [1, 0.1]]);
      const bend = Math.max(0, -sw + 0.1) * 4;
      stand(B, p, stanceCfg(p, { L: [0.075, 0.1, 0.3], R: [-0.08, -0.07, 0.5], shift: 0.2 - sw * 0.2, yaw: -10 * D, crouch: 0.03 + bend * 0.02 }));
      torso(B, Q.mul(Q.y(12 * D + sw * 12 * D), Q.x(14 * D - sw * 22 * D + bend * 8 * D)), Q.mul(Q.y(5 * D + sw * 10 * D), Q.x(8 * D - sw * 14 * D + bend * 6 * D)));
      clav(B, 'L', sw * 8 * D); clav(B, 'R', sw * 14 * D);
      // the pick's head travels an arc over the right shoulder to the seam at the feet
      const C = B.world('chest'), seam = [-0.02 * H, 0.0, 0.42 * H];
      const ang = lerp(-35 * D, 200 * D, smooth(clamp(sw))) - (sw < 0 ? sw * 40 * D : 0);
      const pivot = at(B, 'chest', [-0.05 * H, -0.05 * H, 0.05 * H]);
      // the handle from the hands to the head, swung in a plane tilted a little right
      const dir = V.norm(Q.rot(Q.mul(C.q, Q.z(-8 * D)), [0, -Math.cos(ang) * 0 + Math.sin(ang) * 1, Math.cos(ang)]));
      const hands = V.add(pivot, V.mul(dir, 0.16 * H)), q = Q.aim([0, 0, 1], [0, 1, 0], dir, Q.rot(C.q, [0, 1, 0.2]));
      const F = { p: hands, q };
      if (sw < 0.05) { /* at the blow: the head is in the seam */ }
      B.setW('gun', F.q, F.p);
      const slideR = lerp(-0.08, 0.0, smooth(clamp(sw)));
      // (the right elbow where the pole says: searched for, it flipped from behind to in front at the top of the swing)
      holdGun(B, p, F, 'pick', { slide: { R: slideR, L: -0.17 }, free: { R: false } });
      headLook(B, -4 * D, 30 * D - sw * 15 * D);
      void seam;
    },
    work_build(B, p, u, t) {
      const H = p.h, sw = keys(u, [[0, 0], [0.5, 1], [0.62, 0.9], [0.7, -0.08], [0.78, 0], [1, 0]]);
      stand(B, p, stanceCfg(p, { L: [0.07, 0.1, 0.3], R: [-0.08, -0.05, 0.5], shift: 0.25, yaw: -12 * D, crouch: 0.02 }));
      torso(B, Q.mul(Q.y(12 * D + sw * 6 * D), Q.x(10 * D - sw * 4 * D)), Q.mul(Q.y(6 * D + sw * 5 * D), Q.x(6 * D)));
      clav(B, 'L', 4 * D, 8 * D); clav(B, 'R', 6 * D + sw * 10 * D, -sw * 6 * D);
      const C = B.world('chest'), wall = 0.33 * H;
      const nail = [-0.03 * H, 0.58 * H, wall], wind = at(B, 'clav_R', [-0.06 * H, 0.0 * H, 0.06 * H]);
      const hp = V.lerp(V.add(nail, [-0.02 * H, -0.02 * H, -0.12 * H]), wind, smooth(clamp(sw)));
      const ax = V.norm(V.lerp([0, 0.3, 1], [0, 1, -0.5], smooth(clamp(sw))));
      armIK(B, 'R', hp, ax, Q.rot(C.q, [-0.8, -0.5, -0.2]));
      armIK(B, 'L', V.add(nail, [0.07 * H, 0.02 * H, -0.03 * H]), [0, 1, 0], Q.rot(C.q, [0.7, -0.7, -0.2]));
      headLook(B, -6 * D, 4 * D);
    },
    // repair: the wrench on a nut at waist height on the machine in front, three short hard pulls and a pause; the
    // left hand braced flat on the machine
    work_repair(B, p, u, t) {
      const H = p.h, pull = Math.max(win(u, 0.04, 0.1, 0.12, 0.2), win(u, 0.24, 0.3, 0.32, 0.4), win(u, 0.44, 0.5, 0.52, 0.6));
      stand(B, p, stanceCfg(p, { L: [0.07, 0.1, 0.3], R: [-0.08, -0.07, 0.6], shift: 0.2 - pull * 0.3, yaw: -15 * D, crouch: 0.05 }, { base: [0, 0, -pull * 0.012 * H] }));
      torso(B, Q.mul(Q.y(14 * D + pull * 10 * D), Q.x(22 * D - pull * 4 * D)), Q.mul(Q.y(6 * D + pull * 8 * D), Q.x(10 * D)));
      clav(B, 'L', 0, 6 * D); clav(B, 'R', pull * 6 * D, -pull * 10 * D);
      const nut = [-0.04 * H, 0.42 * H, 0.33 * H], ang = -30 * D + pull * 70 * D;
      // the hand on the end of the wrench's handle, swinging round the nut
      const hp = V.add(nut, [-Math.cos(ang) * 0.2 * H / 0.66 * 0.66, Math.sin(ang) * 0.2 * H, -0.03 * H]);
      armIK(B, 'R', hp, V.norm([-Math.cos(ang), Math.sin(ang), 0]), Q.rot(B.world('chest').q, [-0.8, -0.6, -0.2]));
      armIK(B, 'L', V.add(nut, [0.13 * H, 0.06 * H, -0.01 * H]), [0, 1, 0], Q.rot(B.world('chest').q, [0.8, -0.6, -0.2]));
      headLook(B, -8 * D, 25 * D);
    },
    // aether: the wrench turns the draw-off cock at the pump, then the left hand holds the canister under it as it fills
    work_aether(B, p, u, t) {
      const H = p.h, turn = win(u, 0.05, 0.15, 0.3, 0.4), hold = win(u, 0.3, 0.42, 0.85, 0.97);
      stand(B, p, stanceCfg(p, { L: [0.07, 0.08, 0.3], R: [-0.08, -0.06, 0.6], shift: 0.15, yaw: -12 * D, crouch: 0.04 }));
      torso(B, Q.mul(Q.y(10 * D), Q.x(16 * D)), Q.mul(Q.y(5 * D), Q.x(8 * D + breath(t) * D)));
      clav(B, 'L'); clav(B, 'R');
      const cock = [-0.02 * H, 0.5 * H, 0.32 * H];
      armIK(B, 'R', V.add(cock, [-0.08 * H + turn * 0.03 * H, 0.06 * H - turn * 0.08 * H, -0.04 * H]), [0.2, 0.3, 1], Q.rot(B.world('chest').q, [-0.8, -0.6, -0.2]));
      const below = V.add(cock, [0.02 * H, -0.12 * H, -0.02 * H]), side = at(B, 'clav_L', [0.11 * H, -0.36 * H, 0.04 * H]);
      armIK(B, 'L', V.lerp(side, below, hold), V.norm(V.lerp([0, 0, 1], [0, 1, 0], hold)), Q.rot(B.world('chest').q, [0.7, -0.7, -0.2]));
      B.set('prop_L');
      headLook(B, -3 * D, 22 * D);
    },
    weld(B, p, u, t) {
      const H = p.h, along = Math.sin(TAU * u) * 0.06 * H, dr = drift(u, 5);
      kneelLower(B, p, 1, { yaw: -8 * D });
      torso(B, Q.mul(Q.y(8 * D), Q.x(18 * D)), Q.mul(Q.y(4 * D), Q.x(10 * D + breath(t) * D)));
      clav(B, 'L', 6 * D, 6 * D); clav(B, 'R');
      headLook(B, along * 3, 22 * D);
      const seam = [along - 0.02 * H, 0.32 * H + dr * 0.005 * H, 0.34 * H];
      armIK(B, 'R', V.add(seam, [0, -0.02 * H, -0.1 * H]), [0, 0.2, 1], Q.rot(B.world('chest').q, [-0.7, -0.8, -0.2]));
      // the left forearm up before the eyes, shielding them from the glare
      armIK(B, 'L', at(B, 'head', [-0.01 * H, 0.02 * H, 0.14 * H]), [-1, 0, 0], Q.rot(B.world('chest').q, [0.8, -0.5, 0]));
    },
  },
  locomotion: {
    // a loaded walk with a sack of coal over the right shoulder, held there by the right hand, bent under it (the
    // gait: gaitParams' `loaded`); the left arm swings short
    run_carry: Object.assign((B, p, G) => {
      gaitTorso(B, p, G, { lean: 4 * D, roll: 5 * D });
      const C = B.world('chest'), F = { p: at(B, 'clav_R', [-0.02 * p.h, 0.07 * p.h, -0.02 * p.h]), q: C.q };
      B.setW('gun', Q.mul(F.q, Q.x(bounce(G, p) * 3 * D)), F.p);
      armIK(B, 'R', at(B, 'clav_R', [-0.03 * p.h, 0.07 * p.h, 0.07 * p.h]), [1, 0, 0], Q.rot(C.q, [-0.5, -1, 0.4]));
      freeArms(B, p, G, 1, { skip: { R: 1 } });
    }, { gait: { jog: 1, loaded: 1 } }),
  },
  clipInfo: { work_coal: { dur: 1.2, loop: true, ev: 0.5 }, work_build: { dur: 0.6, loop: true, ev: 0.7 }, work_repair: { dur: 1.6, loop: true }, work_aether: { dur: 2, loop: true }, weld: { dur: 3, loop: true }, run_carry: { dur: 'stride', loop: true } },
  events(clip, u) {
    const n = clip.split(':')[0], show = n === 'weld' ? ['torch'] : ENGINEER.shows[n] || ENGINEER.shows.default;
    const rep = n === 'work_repair' ? Math.max(win(u, 0.1, 0.12, 0.16, 0.2), win(u, 0.3, 0.32, 0.36, 0.4), win(u, 0.5, 0.52, 0.56, 0.6)) : 0;
    return { show, sparks: n === 'work_coal' ? win(u, 0.49, 0.5, 0.53, 0.58) : n === 'work_build' ? win(u, 0.69, 0.7, 0.72, 0.76) : n === 'weld' ? 1 : n === 'attack' ? win(u, -1, 0, 0.02, 0.06) : rep,
      steam: rep, fill: n === 'work_aether' ? smooth((u - 0.4) / 0.5) : 0 };
  },
  drop: null,
};

// ---------------------------------------------------------------- Marksman: the elephant gun
// ready: kneeling on the right knee, the left elbow on the left knee, cheek to the stock, eye to the scope. attack (cd
// 2.5, the shot at phase 0): the kick is heavy (the shoulder driven back, the muzzle up, the body rocked back on its
// knee), then the right hand works the bolt (up, back, forward, down) with the eye still at the scope, the hand returns
// to the grip and he settles: the breath let half out and held before the next shot. snipe (the 1.5 s aimed Snipe): the
// same aim, motionless but for a slow held breath. prone_down (1.2 s): from the kneeling aim onto the belly. prone_ready / prone_attack: lying behind the gun on its bipod.
// Moving: the gun sloped back on the right shoulder. Idle: standing, the gun on the shoulder; scans the distance
// through the scope.
function sniperKneel(B, p, k = 0, br = 0, kn = 1) {
  kneelLower(B, p, kn, { yaw: -30 * D * kn, base: [0, 0, -k * 0.012 * p.h] });
  B.set('spine', Q.mul(Q.y(14 * D * kn), Q.x(10 * D - k * 5 * D)));
  B.set('chest', Q.mul(Q.y(8 * D * kn + k * 4 * D), Q.mul(Q.x(6 * D - k * 4 * D - br * 0.6 * D), Q.z(-3 * D))));
  clav(B, 'L', 0, 6 * D); clav(B, 'R', 8 * D - k * 3 * D, -k * 8 * D);
}
function sniperFrame(B, p, k = 0, wob = 0) { return placeAt(Q.mul(Q.x(-k * 14 * D + wob), Q.y(0)), pp(p, PROPS.longgun.butt), pocket(B, p)); }
function sloped(B, p, extra = 0) {
  // sloped on the right shoulder, muzzle up and back, the right hand on the wrist of the stock in front
  const C = B.world('chest');
  const q = Q.mul(C.q, Q.mul(Q.y(PI - 12 * D), Q.x(-50 * D - extra)));
  return placeAt(q, pp(p, [0, -0.01, 0.12]), at(B, 'clav_R', [-0.0 * p.h, 0.04 * p.h, -0.0 * p.h]));
}
const SNIPER = {
  // [windup] the whole cooldown (was [0, 0.56]): after the bolt he lifts his eye from the sight and lets the muzzle
  // drop (u 0.6 - 0.72), and in the wind-up (data pre 0.3) settles back into the aim (0.86 - 0.97) before the shot
  strike: [0, 1],
  onGun: (n, u) => n === 'idle' ? { L: true, R: true } : n === 'attack' ? { L: true, R: u < 0.15 || u > 0.56 } : /run|walk|jog|turn/.test(n) ? {} : { L: true, R: true },
  ready(B, p, u, t) {
    const br = breath(t, 0.2);
    sniperKneel(B, p, 0, br);
    const F = sniperFrame(B, p, 0, br * 0.3 * D);
    rifleHead(B, p, 0, 0);
    return holdGun(B, p, F, 'longgun', { roll: { L: 0.3 }, pole: { L: [0.3, -1, 0.1] } });
  },
  attack(B, p, u, t) {
    const k = kick(t, 0.03, 0.15) + 0.3 * kick(t - 0.1, 0.08, 0.25), br = keys(u, [[0, 0.4], [0.6, 0.8], [0.85, 0.4], [1, 0.4]]);
    const low = win(u, 0.6, 0.72, 0.86, 0.97);     // [windup] off the aim between shots, back on it in the wind-up
    sniperKneel(B, p, k, br);
    let F = sniperFrame(B, p, k, low * 18 * D);
    F = fitGun(B, p, F, 'longgun', { roll: { L: 0.3 }, pole: { L: [0.3, -1, 0.1] } });
    B.setW('gun', F.q, F.p);
    const C = B.world('chest'), g = (pt) => V.add(F.p, Q.rot(F.q, pp(p, pt))), ax = Q.rot(F.q, [0, 0, 1]), side = Q.rot(F.q, [-1, 0, 0]);
    armIK(B, 'L', g(PROPS.longgun.grips.L.p), ax, [0.3, -1, 0.1], { roll: 0.3 , grip: true });
    const grip = g(PROPS.longgun.grips.R.p), bolt = g([-0.02, 0.02, 0.05]), boltUp = g([-0.02, 0.04, 0.05]), boltBack = g([-0.02, 0.04, -0.03]);
    const R = path(u, [[0, grip, ax], [0.16, grip, ax], [0.22, bolt, side], [0.27, boltUp, side], [0.34, boltBack, side], [0.42, boltUp, side], [0.47, bolt, side], [0.54, grip, ax], [1, grip, ax]]);
    armIK(B, 'R', R.p, R.a, Q.rot(C.q, [-0.8, -0.5, -0.4]), { grip: true });
    B.set('action', Q.z(-60 * D * win(u, 0.22, 0.27, 0.42, 0.47)), [0, 0, -0.035 * p.h * win(u, 0.27, 0.34, 0.36, 0.42)]);
    rifleHead(B, p, k * 0.8 + low * 1.6, 0);
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t), dr = drift(u, v + 19);
    stand(B, p, { L: [0.07 * H, 0.015 * H, 0.25], R: [-0.07 * H, 0, 0.3], shift: sh });
    // (the gun comes up to the eye and down again over 1.1 s each way: quicker, the left hand flew to the fore-stock)
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.07 * plan.r, plan.gesture[1] - 0.07 * plan.r, plan.gesture[1]);
    torso(B, Q.mul(Q.z(sh * 2.5 * D), Q.mul(Q.x(1 * D + dr * D), Q.y(-gw * 25 * D))), Q.mul(Q.x(-1.5 * D - br * 1.5 * D), Q.mul(Q.z(-sh * 1.5 * D), Q.y(-gw * 15 * D))));
    clav(B, 'L', br * 1.5 * D); clav(B, 'R', br * 1.5 * D + 4 * D);
    // the gesture: the gun brought up to the eye to scan the distance (a standing aim, panning slowly)
    // [fig16] At rest now cradled across the body (note 42: grounded upright, the long rifle was seen end-on from the
    // game camera and read as nothing): the stock's wrist in the right hand before the right hip, the fore-end lying
    // along the left forearm, the long barrel out past the left elbow, nearly level and a little forward, a hunter's
    // carry. It is the figure's longest line, near twice the Rifleman's low diagonal, so the two do not mix up.
    const Pq = B.world('pelvis').q, dirS = Q.rot(Pq, V.norm([0.93, 0.1, 0.36]));
    const Fs = placeAt(Q.aim([0, 0, 1], [0, 1, 0], dirS, Q.rot(Pq, [-0.1, 1, 0.15])), pp(p, PROPS.longgun.grips.R.p), at(B, 'pelvis', [-0.085 * H, 0.1 * H, 0.14 * H]));
    const Fa = placeAt(Q.y(-gw * 40 * D + Math.sin(TAU * u * 6) * 3 * D * gw), pp(p, PROPS.longgun.butt), pocket(B, p));
    const F = mixF(Fs, Fa, smooth(gw));
    F.p = V.add(F.p, Q.rot(B.world('chest').q, [0, 0.02 * H * Math.sin(PI * smooth(gw)), 0.05 * H * Math.sin(PI * smooth(gw))]));
    // (both hands stay on it, cradled and raised: holdGun fits the gun to the hands' reach as the aim does)
    holdGun(B, p, F, 'longgun', { pole: { R: Q.rot(B.world('chest').q, [-0.6, -1, -0.4]), L: Q.rot(B.world('chest').q, [0.4, -1, -0.5]) }, thumb: { L: 1, R: 1 } });
    if (gw > 0.01) rifleHead(B, p, 0, 0); else headLook(B, loopKeys(u, plan.look), loopKeys(u, plan.lookP) + 0.02, 0, 0.45);
    if (gw > 0 && gw < 1) { const hq = Q.slerp(Q.ypr(loopKeys(u, plan.look), loopKeys(u, plan.lookP) + 0.02, 0), B.world('head').q, smooth(gw)); B.setW('head', hq); }
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.7 });
    const F = sloped(B, p, bounce(G, p) * 2 * D);
    B.setW('gun', F.q, F.p);
    armIK(B, 'R', V.add(F.p, Q.rot(F.q, pp(p, [0, -0.01, -0.06]))), Q.rot(F.q, [0, 0, 1]), Q.rot(B.world('chest').q, [-0.6, -1, -0.2]));
    freeArms(B, p, G, 1, { skip: { R: 1 } });
  },
  clips: {
    snipe(B, p, u, t) { return SNIPER.ready(B, p, u, t * 0.4); },
    prone_ready(B, p, u, t) { return proneAim(B, p, 0, breath(t, 0.2)); },
    prone_attack(B, p, u, t) {
      const k = kick(t, 0.03, 0.15);
      proneAim(B, p, k, 0, u);
    },
    prone_down(B, p, u) {
      // from the kneeling aim down onto the belly behind the gun (1.2 s): he leans forward over the gun first, the knees
      // slide back, and the body lowers along the line of fire; lifted wherever a part would go under the ground
      const B1 = Builder(B.S); SNIPER.ready(B1, p, 0, 0);
      const B2 = Builder(B.S); proneAim(B2, p, 0, 0);
      const a = snapshot(B1), b = snapshot(B2), Wa = fk(B.S, a), Wb = fk(B.S, b);
      // the body goes first, the legs (in the world: the knees stay down) follow and stretch out behind
      const kb = smoother(clamp(u / 0.75)), kl = smoother(clamp((u - 0.3) / 0.6));
      const out = blendPose(a, b, kb);
      const lead = Math.sin(PI * clamp(u / 0.75)) * 14 * D;
      out.spine.q = Q.mul(Q.x(lead), out.spine.q);
      const leg = /^(thigh|shin|foot|toe)_/;
      for (const bn of B.S.bones) {
        const n = bn.name, o = out[n]; if (!o) continue;
        if (n === 'pelvis') B.setW(n, Q.slerp(Wa[n].q, Wb[n].q, kb), V.lerp(Wa[n].p, Wb[n].p, kb));
        else if (leg.test(n)) B.setW(n, Q.slerp(Wa[n].q, Wb[n].q, kl));
        else B.set(n, o.q, o.t);
      }
      const W = fk(B.S, snapshot(B));
      let low = 0;
      for (const [n, v, rr] of SOLID) { const w = W[n]; if (!w) continue; low = Math.min(low, w.p[1] + Q.rot(w.q, V.mul(v, p.h))[1] - rr * p.h); }
      if (low < 0) { const o = snapshot(B); o.root = { q: Q.id(), t: [0, -low, 0] }; for (const bn of B.S.bones) { const x = o[bn.name]; if (x) B.set(bn.name, x.q, x.t); } }
    },
    kneel(B, p, u, t) {
      // standing ready (gun sloped) down to the kneeling aim, 0.6 s
      const kn = smooth(u / 0.7), up = smooth((u - 0.35) / 0.65);
      sniperKneel(B, p, 0, 0, kn);
      // (the gun swings out in front on its way from the slope to the cheek: lerped straight, its fore-grip passed so
      // close to the left shoulder that the arm folded over from behind the body to in front)
      const F = mixF(sloped(B, p), sniperFrame(B, p), up);
      F.p = V.add(F.p, Q.rot(B.world('chest').q, [0, 0, 0.12 * p.h * Math.sin(PI * up)]));
      const hd = Q.ypr(0, 5 * D, 0);
      // (the left elbow kept under the gun, not searched for: it flipped from behind the body to in front mid-way)
      holdGun(B, p, F, 'longgun', { roll: { L: 0.3 }, pole: { L: [0.3, -1, 0.1] }, free: { L: false } });
      rifleHead(B, p, 0, 0); const hq = Q.slerp(hd, B.world('head').q, up); B.setW('head', hq);
    },
  },
  clipInfo: { snipe: { dur: 1.5, loop: true }, prone_down: { dur: 1.2, loop: false }, prone_ready: { dur: 5, loop: true }, prone_attack: { dur: 'cd', loop: true, ev: 0 }, kneel: { dur: 0.5, loop: false } },
  events(clip, u) { return clip === 'snipe' ? { laser: 1 } : {}; },
  drop: 'longgun',
};
// prone: the body along the line of fire behind the gun on its bipod, propped on the elbows, legs spread a little
function proneAim(B, p, k = 0, br = 0, u = 0) {
  const H = p.h, d = p.dim;
  B.set('root');
  const pel = [0.02 * H, 0.06 * H, -0.42 * H - k * 0.01 * H];
  B.setW('pelvis', Q.mul(Q.y(-8 * D), Q.x(88 * D)), pel);
  B.set('spine', Q.mul(Q.x(-12 * D), Q.y(4 * D)));
  B.set('chest', Q.mul(Q.x(-16 * D - k * 5 * D + br * D), Q.y(4 * D)));
  clav(B, 'L', 0, 10 * D); clav(B, 'R', 8 * D, 0);
  for (const [S, s] of SIDES) {
    B.set('thigh_' + S, Q.mul(Q.z(s * (12 + (S === 'L' ? 10 : 4)) * D), Q.x(-4 * D)));
    B.set('shin_' + S, Q.x(S === 'L' ? 25 * D : 5 * D));
    B.set('foot_' + S, Q.mul(Q.x(60 * D), Q.y(-s * 30 * D)));
    B.set('toe_' + S);
  }
  const F = placeAt(Q.x(-k * 9 * D), pp(p, PROPS.longgun.butt), pocket(B, p));
  holdGun(B, p, F, 'longgun', { pole: { L: [0.4, -1, 0], R: [-0.6, -1, 0] } });
  const want = Q.mul(Q.y(-4 * D), Q.mul(Q.x(-20 * D - k * 5 * D), Q.z(-12 * D)));
  B.setW('neck', Q.slerp(B.world('chest').q, want, 0.5)); B.setW('head', want);
}

// [court6] ---------------------------------------------------------------- the Court's hunters crouch and scan
// (30 Dec, the owner: the Veilblade (and then the Archer: hers is BOW's own since 30 Dec), standing still, now and then crouch and look round to the sides;
// smooth, weighted, the feet planted.) Per action set and idle take: u0..u1 the share of the loop it fills; kneel 1:
// down on the right knee (the right foot taken back as she sinks, lifted, never slid), 0: a low half-crouch on both
// feet, the right heel up, depth (of H) how far the hips go down; side the first look's side
const CROUCH_PLAN = {
  blades: [{ u0: 0.06, u1: 0.56, kneel: 1, side: 1 }, { u0: 0.42, u1: 0.98, kneel: 0, depth: 0.25, side: -1 }, { u0: 0.52, u1: 0.98, kneel: 1, side: -1 }],
};
// where in a crouch the loop's u is: k (0 standing .. 1 down), look (-1..1, + to her left) and lookP (radians: a little
// down on the far look). Down over a fifth or a quarter, eased in and out; the scan a slow turn to one side, a hold,
// through the middle to the other, a hold, back; up over a fifth or a quarter.
function crouchScan(u, c) {
  const x = clamp((u - c.u0) / (c.u1 - c.u0), -0.01, 1.01), kn = c.kneel || 0;
  if (x <= 0 || x >= 1) return { k: 0, look: 0, lookP: 0, kneel: kn, depth: c.depth };
  const k = kn ? win(x, 0.02, 0.26, 0.74, 0.98) : win(x, 0.0, 0.22, 0.76, 0.98), s = c.side || 1;
  const look = keys(x, [[0, 0], [0.24, 0], [0.36, s], [0.47, s * 0.95], [0.6, -s * 0.85], [0.7, -s * 0.9], [0.8, 0], [1, 0]]);
  const lookP = keys(x, [[0, 0], [0.3, 0], [0.4, -4 * D], [0.5, -2 * D], [0.64, -5 * D], [0.74, -3 * D], [0.82, 0], [1, 0]]);
  return { k, look, lookP, kneel: kn, depth: c.depth };
}
// the lower body of it, from a standing stance st ({ L, R }: [x, z, toe-out] as stand() takes them, and the stance's
// own crouch, pelYaw and pelPitch, so that it starts from the very pose the clip stands in) and its weight shift: the feet stay where they stand (the kneeling one stepped back, lifted on the way), the hips go down and back,
// the weight over the left foot, the right heel up (on the ball, toes bent, for the kneel nearly upright)
function hunterCrouch(B, p, st, sh, k, c) {
  const H = p.h, d = p.dim, kn = c.kneel || 0, ks = smooth(k);
  const c0 = st.crouch || 0, y0 = st.pelYaw || 0, p0 = st.pelPitch || 0;
  if (!kn) return stand(B, p, { L: st.L, R: st.R, shift: lerp(sh, 0.2, ks), crouch: c0 + ks * (c.depth || 0.2) * H, heel: { L: 0, R: ks * 0.9 },
    pelYaw: y0 * (1 - 0.5 * ks), pelPitch: p0 + ks * 12 * D, base: [0, 0, -ks * 0.04 * H] });
  // the kneel: from the standing solution, the right foot goes back as the body sinks (one movement, the foot lifted
  // through it as kneelLower's), lands on its ball with the toes bent, and the knee comes down beside the left heel;
  // the left foot stays where it stood, its knee folding forward over it; the hips settle over the right knee
  const s0 = stand(B, p, { L: st.L, R: st.R, shift: sh, crouch: c0, pelYaw: y0, pelPitch: p0 }), kr = 0.034 * H, ay = d.ah * 1.25 + 0.04 * H;
  const kneeR = [st.R[0] + 0.01 * H, kr, st.L[1] - 0.075 * H];
  const aR1 = [kneeR[0], ay, kneeR[2] - Math.sqrt(Math.max(0, d.l2 * d.l2 * 0.995 - (ay - kneeR[1]) ** 2))];
  // (the foot's travel done by two thirds of the way down, lifted through it; then it stays put on its ball while the
  // knee goes on down)
  const fs = smoother(ks * 1.5), lift = Math.pow(Math.max(0, Math.sin(PI * fs)), 0.5) * 0.035 * H;
  let ankR = V.add(V.lerp(s0.feet.R.ankle, aR1, fs), [0, lift, 0]);
  const qR = Q.slerp(s0.feet.R.q, Q.mul(Q.y(-0.15), Q.x(62 * D)), fs), tR = Q.slerp(s0.feet.R.toe, Q.y(-0.15), fs);
  const pelQ = Q.slerp(s0.pelQ, Q.mul(Q.y(-0.12), Q.x(5 * D)), ks);
  const base = V.lerp(s0.base, [kneeR[0] * 0.4, kr + d.l1 * Math.cos(12 * D) - 0.004 * H, kneeR[2] + d.l1 * Math.sin(12 * D)], ks * (c.depth ? 1 : 1));
  const ankL = s0.feet.L.ankle;
  for (let pass = 0; pass < 3; pass++) {
    B.set('root'); B.setW('pelvis', pelQ, base);
    // (the knees' poles from where stand() had them, turned to the kneel's as she sinks: no swing at the start)
    legIK(B, 'L', ankL, s0.feet.L.q, s0.feet.L.toe, V.lerp(legPole(p, Q.y((st.L[2] + 0.1) * 1.2 + y0 * 0.4)), legPole(p, Q.y(0.3)), ks));
    legIK(B, 'R', ankR, qR, tR, V.lerp(legPole(p, Q.y(-(st.R[2] + 0.1) * 1.2 + y0 * 0.4)), Q.rot(Q.y(-0.15), [0, -0.3, 1]), ks));
    // (a knee or a toe below the ground lifts the hips or the foot: two passes settle both)
    const up = Math.max(0, kr * 0.95 - B.world('shin_R').p[1], kr * 0.95 - B.world('shin_L').p[1]), t = B.world('toe_R'), toeY = V.add(t.p, Q.rot(t.q, [0, -d.ballY, d.tt - d.bb]))[1];
    if (up < 1e-4 && toeY > -1e-4) break;
    base[1] += up; if (toeY < 0) ankR = V.add(ankR, [0, -toeY, 0]);
  }
  return { base, pelQ };
}
// ---------------------------------------------------------------- Briar Archer: the bow
// [archer8] (30 Dec, the owner's notes 113 and 146: "a more hunter crouching down to look around look so lower crouch,
// keeping tho bow horisontally. another idle animation could be something like a test draw into the ground without
// firing"; "archer's stance when firing does not look good, the way she's standing is strange")
// The shot is archery form as it is taught: side-on to the mark, the feet a shoulder's width apart on the line to it,
// the front foot's toes turned a little toward it, knees soft, the spine upright; the bow arm straight out with its
// shoulder low; the string drawn to an anchor at the corner of the jaw, the drawing elbow high and in line behind the
// arrow, the head turned over the bow shoulder to the mark. On the loose the fingers let go, the hand runs back along
// the jaw and the bow, held loose, tips forward; she holds the follow-through a beat before she reaches for the next
// arrow. Standing still she is a hunter stalking: down in a low crouch on the balls of her feet, the left foot ahead,
// the bow flat across her knees with an arrow on the string, scanning slowly to each side; now and then (two takes in
// three) she angles the bow at the ground before her, draws partway, holds, and lets the string back without loosing.
// She runs light, the bow carried forward in the left hand, the right arm swinging free.
//
// The shot's timeline, in the attack's phase (the strike window is the whole loop, so the baked clip's phase is this
// one): the loose at LOOSE (the clip's hit: actors.js lays it on the simulation's shot), the follow-through held to
// FOLLOW, the hand back over the shoulder at the quiver by QUIVER, the arrow out by OUT and on the string by NOCK; at
// SET the string hooked and the bow coming up (the wind-up starts here: archer.js meta.windSeg, and it is held between
// shots); drawn to the anchor by ANCHOR and held there into the loose. The wind-up, SET round to LOOSE, is 0.30 s of the
// 0.95 s loop, the simulation's pre is 0.2 s: played at 1.5x, inside actors.js WIND_RATE.
export const BOW_T = { loose: 0.06, follow: 0.17, quiver: 0.34, out: 0.45, nock: 0.64, set: 0.74, anchor: 0.96 };
// [archer9] the quiver on her back, in the pack bone's frame (archer.js builds it from this), and the arrow: lengths
// times the prop scale. The arrow stands in it point down, its fletched end `out` above the mouth among the others
// ([archer10] a short quiver, its mouth a hand lower at the nape, the arrows standing half out of it, their fletching
// over her shoulder: with her arm's reach (the mouth above the shoulder) the hand cannot carry the fletching much more
// than 0.2 from the mouth; in the long quiver, out 0.09, the whole 0.4 of the arrow had to come up through it, and the
// pull threw the arm overhead)
// ([fig14] it stands a little farther off her back, z -0.048, was -0.034: the mantle over the drawing shoulder rises with
// it at the draw and went into the quiver's mouth, 14 of its vertices a frame at the ready; now none)
export const BOW_QUIVER = { pos: [-0.026, -0.069, -0.048], rot: [0.3, 0, 0.45], len: 0.2, arrow: 0.4, out: 0.2 };
// the shooting stance (the mark straight ahead at +z; feet [x, z] in H and the toes' turn as stand() takes it, the
// knees' direction, the pelvis's turn): side-on, the shoulders' line on the mark
const BOW_FEET = { L: [0.05, 0.1, -64 * D], R: [-0.03, -0.105, 98 * D], kneeL: -78 * D, kneeR: -102 * D, crouch: 0.02, shift: 0.08, yaw: -74 * D };
// the stalking crouch (facing ahead): the left foot forward, the right back on its ball, the hips down by DEPTH (of H)
// and tipped forward over the thighs
const CROUCH = { L: [0.05, 0.1, 0.18], R: [-0.07, -0.095, 0.42], kneeL: 0.1, kneeR: -0.22, depth: 0.235, pitch: 15 * D, yaw: -14 * D, heelR: 0.75 };
function feetStand(B, p, f, extra = {}) {
  const H = p.h;
  const r = stand(B, p, { L: [f.L[0] * H, f.L[1] * H, f.L[2]], R: [f.R[0] * H, f.R[1] * H, f.R[2]], shift: f.shift || 0, crouch: (f.crouch || 0) * H, pelYaw: f.yaw || 0, pelPitch: f.pitch || 0, ...extra });
  // (the knees over the toes: stand()'s own poles assume toes turned out a little, not side-on)
  for (const [S] of SIDES) legIK(B, S, r.feet[S].ankle, r.feet[S].q, r.feet[S].toe, legPole(p, Q.y(S === 'L' ? f.kneeL : f.kneeR)));
  return r;
}
// [archer9] (30 Dec, the owner: "the firing animation would benefit from some more body movement. it's basically
// entirely rigid now") The body at the shot, as one action through the whole of her. m: dr the draw (0..1: the hips and
// shoulders turning the last of the way side-on, the chest opening, the drawing shoulder blade squeezed back, the knees
// straightening as the weight settles on both feet), br the breath (held full at the anchor), k the loose's kick (the
// torso easing toward the mark as the string goes, the bow shoulder pushing), ease the slack after it (the knees soften,
// the hips come a little open, the weight back on the rear foot while she reaches for the next arrow), sway a slow drift
function bowBody(B, p, m) {
  const { dr = 1, br = 0, k = 0, ease = 0, sway = 0, reach = 0 } = m;
  // ([archer10] the legs take part: the knees give a little with the loose and soften while she reaches, straightening
  // under the draw; the weight goes onto the front foot with the shot and back onto the rear one for the next arrow.
  // At a third of this the legs stood like posts)
  feetStand(B, p, { ...BOW_FEET, yaw: BOW_FEET.yaw + (9 * ease - 2 * dr + 2.5 * k) * D, crouch: BOW_FEET.crouch + 0.034 * ease - 0.014 * dr + 0.022 * k, shift: BOW_FEET.shift - 0.2 * ease + 0.07 * dr + 0.16 * k + 0.05 * sway });
  // (the shoulders turned onto the line, the spine upright and a little back from the bow at the full draw, forward
  // with the loose)
  B.set('spine', Q.mul(Q.y((-7 + 3 * ease - 2 * dr) * D), Q.mul(Q.x((1 + 2.5 * ease - 1.5 * dr) * D), Q.z((-1.5 + 2.2 * dr - 3 * k + 1.2 * ease + sway) * D))));
  B.set('chest', Q.mul(Q.y((-8 + 5 * ease - 5 * dr + 2.5 * k) * D), Q.mul(Q.x((-2 - 2.2 * br + 3 * ease - 1.5 * dr + 1.5 * k) * D), Q.z((-1 + 1.8 * dr - 2.5 * k) * D))));
  // the bow shoulder held down and pushed at the mark; the drawing shoulder down and its blade pulled back toward the
  // spine as the draw comes, let go with the string
  clav(B, 'L', (-4 + 2 * ease - 1.5 * br) * D, (2 + 5 * k) * D); clav(B, 'R', (3 * dr + 3 * ease + 9 * reach) * D, (4 * ease - 13 * dr - 6 * reach) * D);
}
// the bow hand's grip toward the mark (raise 0: the arm half down before her .. 1: straight out on the line of fire)
function bowGrip(B, p, raise = 1, roll = 0) {
  const sh = B.headAt('uarm_L'), d = p.dim, reach = (d.a1 + d.a2) * 0.985 + d.palm * 0.75;
  const aimDir = V.norm([0.0, 0.03, 1]), lowDir = V.norm([-0.05, -0.75, 0.75]);
  const dir = V.norm(V.lerp(lowDir, aimDir, smooth(raise))), r = reach * lerp(0.84, 1, smooth(raise));
  // (canted a few degrees, the upper limb to the right, as a hunter holds a long bow)
  return { p: V.add(sh, V.mul(dir, r)), axis: V.norm(V.add(Q.rot(Q.z(-roll + 6 * D), [0, 1, 0]), V.mul(dir, -0.12))) };
}
// the bow arm to its grip: the elbow turned out and back (its point away from the string's path, so the string
// clears the forearm), the hand behind the handle, the handle in the web of the thumb (BOW_HAND turns the fist
// about the handle from a hammer's hold, knuckles to the side, to an archer's, the knuckles at a slant)
// ([archer9] the bow carried flat lies with its upper limb to her right, the bow hand over it palm down, as a
// right-handed archer cants a bow; it lay the other way, the hand under it palm up and turned 120 deg from rest)
const FLAT_AX = [-1, 0.05, 0.12];
const BOW_HAND = -0.55, FLAT_ROLL = 0.5;   // (FLAT_ROLL: the hand's turn about the handle of the bow carried flat)
function bowArm(B, p, G, k = 1, roll0 = 0, pole0 = null) {
  const pole = Q.rot(B.world('chest').q, pole0 ? V.lerp(pole0, [0.1, -0.45, -1], k) : [0.1, -0.45, -1]);
  armIK(B, 'L', G.p, G.axis, pole, { free: false, grip: true, roll: lerp(roll0, BOW_HAND, k) });
  B.set('prop_L');
  // [fig11] (31 Dec, the owner: "the bowstring still goes in front of the bow on the tips") the bow turned in the hand
  // about its own length so that its plane holds the anchor: an archer draws the string straight back in the plane of
  // the bow. With the hand's slant alone the anchor lay 34 deg out of that plane, so the drawn string ran from each
  // tip out sideways across the front of the limb and the arrow crossed the bow at a slant. Turned by the anchor (not
  // the string itself) so the bow keeps its turn through the loose and the reach for the next arrow
  const Wp = B.world('prop_L'), a = Q.rot(Q.conj(Wp.q), V.sub(bowAnchor(B, p), Wp.p));
  if (k > 0 && a[1] > 0.05 * p.h) B.set('prop_L', Q.z(k * Math.atan2(-a[0], a[1])));
}
// the anchor: the string hand's hook under the corner of the jaw, below the ear, the arrow under the eye (a long bow
// is drawn to the ear: with the string that far back the drawing elbow can come round behind the arrow's line
// instead of standing straight up over the shoulder)
// (the anchor in the head's frame, of H; the drawing elbow's pole in the world: with this figure's short forearm the
// elbow cannot lie level behind the arrow, the hand being nearer the shoulder than the forearm is long; of the places
// it can be, this one keeps the upper arm about 37 deg above level and the forearm within 11 deg of the arrow's line.
// Straight back, as it was asked for, the solver stood the upper arm on end, 64 to 80 deg up)
export const BOW_FORM = { anchor: [-0.05, -0.008, -0.012], pole: [-0.3, 0.35, -1] };
function bowAnchor(B, p) { return at(B, 'head', V.mul(BOW_FORM.anchor, p.h)); }
// The string's nock, and the limbs with it: a bow's limbs store the draw by bending, so the further the string is
// pulled from its brace the further each limb's tip comes round toward the archer (about 14 deg at the full draw), and
// on the loose they spring back with the string
function setBowString(B, p, pos) {
  if (!B.rest.string) return;
  B.setW('string', B.world('prop_L').q, pos);
  if (!B.rest.limb_T) return;
  // ([fig11] a string let go overshoots its brace toward the mark and the limbs with it: the way it went, by the side of
  // the bow's plane it is on)
  const d = V.sub(pos, nockRest(B, p)), fwd = Q.rot(Q.conj(B.world('prop_L').q), d)[1] < 0;
  const f = clamp(V.len(d) / (0.36 * p.h), 0, 1.15) * (fwd ? -1 : 1), a = 14 * D * f;
  B.set('limb_T', Q.x(-a)); B.set('limb_B', Q.x(a));
}
// an arrow the clip does not show (the rig's arrow bone is never hidden, only placed: left at rest it stuck out of
// the empty right hand) is held in the bow hand along the bow, beside the handle, as archers carry a ready arrow
function stowArrow(B, p) {
  const W = B.world('prop_L');
  B.setW('arrow', W.q, V.add(W.p, Q.rot(W.q, pp(p, [0.014, 0.012, -0.13]))));
}
function nockRest(B, p) { const W = B.world('prop_L'); return V.add(W.p, Q.rot(W.q, pp(p, BOW_NOCK))); }
// the nocked arrow: from the string's nock over the bow hand's side of the riser, on the shelf above the hand
function arrowLine(B, p) {
  const s = B.world('string'), W = B.world('prop_L'), g = V.add(W.p, Q.rot(W.q, pp(p, [0.011, 0, 0.02])));
  return { p: s.p, d: V.norm(V.sub(g, s.p)) };
}
function arrowAt(B, p, show) {
  if (!B.rest.arrow || !show) return;
  const A = arrowLine(B, p);
  B.setW('arrow', Q.fromTo([0, 0, 1], A.d), A.p);
}
// [archer9] (30 Dec, the owner: "hands do very unreal contortions to fire the bow") The string hand. A hand hooks a
// string with its fingers across it, its thumb along it: the thumb toward the bow's upper limb (up at the shot, to
// her left over the flat-held bow of the crouch), the back of the hand flat and in line with the forearm, which lies
// behind the arrow. It was set thumb down whatever the bow's lie, the forearm and wrist turned 170 deg between them
// to get there. The string sits in the fingers' hook, HOOK from the palm's centre (the hand's frame, for the right
// hand), not in the fist. `axis` overrides the thumb's line (the reach to the quiver).
const HOOK = [0.012, -0.02, 0], HAND_TWIST = 62 * D;
function stringHand(B, p, hook, pole, o = {}) {
  const want = o.axis || Q.rot(B.world('prop_L').q, [0, 0, 1]);
  let g = hook, axis = want;
  for (let it = 0; it < 3; it++) {
    armIK(B, 'R', g, axis, pole, { grip: true, free: false });
    // The forearm turns the hand only so far (about 85 deg each way from where the thumb lies with the arm simply
    // bent). The thumb's line is the string's as far as that allows and no further: asked for more (the string hand
    // over a bow held flat, the reach back to the quiver) the wrist would be wrung round, which is what a contortion is
    const e = B.world('farm_R').p, w = B.world('hand_R').p, f = V.norm(V.sub(w, e)), r = restAxis(B);
    const a = V.sub(want, V.mul(f, V.dot(want, f)));
    if (V.len(a) > 0.05) {
      let th = Math.atan2(V.dot(V.cross(r, V.norm(a)), f), V.dot(r, V.norm(a)));
      // (a sine of the asked turn: all of a small one, at most HAND_TWIST, and none of one that asks for the hand
      // turned right over, so it never jumps from one side to the other as the bow comes round)
      const tc = HAND_TWIST * Math.sin(th);
      axis = Q.rot(Q.axis(f, tc), r);
    } else axis = r;
    g = V.sub(hook, Q.rot(B.world('hand_R').q, V.mul(HOOK, p.h)));
  }
  armIK(B, 'R', g, axis, pole, { grip: true, free: false });
  B.set('prop_R');
  return V.add(B.world('prop_R').p, Q.rot(B.world('hand_R').q, V.mul(HOOK, p.h)));
}
// the thumb's line that leaves the forearm untwisted: square to the forearm, in the plane of the bent arm, on the
// shoulder's side (where the thumb lies when a hanging arm bends at the elbow)
function restAxis(B) {
  const sh = B.world('uarm_R').p, e = B.world('farm_R').p, w = B.world('hand_R').p, f = V.norm(V.sub(w, e)), v = V.sub(sh, e), t = V.sub(v, V.mul(f, V.dot(v, f)));
  return V.len(t) > 1e-4 ? V.norm(t) : Q.rot(B.world('chest').q, [0, 0, 1]);
}
// the drawing arm to a point on the string (the idle's hold and test draw, the first draw)
function drawArm(B, p, pt, pole) { return stringHand(B, p, pt, pole); }
// the elbow's pole at the draw: behind her along the arrow and up, so the elbow sits high and behind the arrow's line
const DRAW_POLE = BOW_FORM.pole;
// a point through keys [[u, v] ...] without a stop at each (Catmull-Rom): the hand's way to the quiver and round to
// the string is one sweep, not five moves
function sweepKeys(u, list) {
  let i = 0; while (i < list.length - 2 && u > list[i + 1][0]) i++;
  const a = list[Math.max(0, i - 1)][1], b = list[i][1], c = list[i + 1][1], d = list[Math.min(list.length - 1, i + 2)][1], t = clamp((u - list[i][0]) / (list[i + 1][0] - list[i][0]));
  return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t));
}
// one moment of the shot: u the attack's phase (BOW_T), t seconds for the small motion of a held aim
function bowShot(B, p, u, t, hold = 0) {
  const H = p.h, T = BOW_T, PS = propScale(p), since = u >= T.loose ? (u - T.loose) * p.cd : 9, k = hold ? 0 : kick(since, 0.02, 0.16);
  // how far the string is drawn, how high the bow is held
  const draw = hold || u < T.loose ? 1 : u < T.set ? 0 : smoother((u - T.set) / (T.anchor - T.set));
  const raise = hold ? 1 : keys(u, [[0, 1], [T.follow, 1], [T.quiver, 0.7], [T.nock, 0.62], [T.set, 0.74], [T.anchor, 1], [1, 1]]);
  // the slack between the follow-through and the next draw, the breath (let go with the string, drawn with it)
  const ease = hold ? 0 : win(u, T.follow - 0.05, T.quiver, T.nock, T.anchor - 0.06);
  const br = hold ? 0.75 + 0.25 * breath(t) : u < T.loose ? 1 : u < T.set ? 1 - smooth((u - T.loose) / 0.1) : smooth((u - T.set) / (T.anchor - T.set));
  const sway = hold ? Math.sin(t * 0.9) + 0.4 * Math.sin(t * 2.1 + 1) : 0;
  // (reach: the right shoulder lifted and drawn back toward the quiver while the hand is at it, for the pull)
  const reach = hold ? 0 : win(u, T.follow, T.quiver - 0.02, T.out, T.out + 0.08);
  bowBody(B, p, { dr: Math.max(draw, hold || u < T.follow ? 1 - smooth((u - T.loose) / (T.follow - T.loose)) * 0.55 : 0), br, k, ease, sway: sway * 0.5, reach });
  // the head on the mark over the bow shoulder, settled to the string at the anchor; down at the bow and the arrow
  // while it is nocked; in a long hold a glance along the shaft now and then
  const nk = hold ? 0.12 * win(t % 4, 1.6, 1.9, 2.5, 2.9) : win(u, T.out + 0.03, T.nock - 0.04, T.nock + 0.03, T.set + 0.06);
  headLook(B, 20 * D * nk + sway * 0.4 * D, (2 + 17 * nk - 2 * draw) * D, (-5 * (1 - nk) - 3 * draw + 2 * k) * D, 0.45);
  // the bow arm: on the line through the loose, pushed at the mark as the string goes; the bow, held loose in the
  // fingers, rocks forward on the shot and is caught as the arm lowers a little for the next arrow
  const tip = hold ? 0 : win(u, T.loose, T.loose + 0.035, T.follow - 0.02, T.follow + 0.1);
  const G = bowGrip(B, p, raise);
  G.axis = V.norm(V.add(G.axis, [0, 0, 0.4 * tip]));
  G.p = V.add(G.p, [0, 0.004 * H * k, 0.012 * H * k]);
  if (hold) G.p = V.add(G.p, [0.002 * H * Math.sin(t * 2.3), 0.002 * H * Math.sin(t * 1.9) - 0.002 * H * breath(t), 0]);
  bowArm(B, p, G, 1);
  const C = B.world('chest'), anc = bowAnchor(B, p), nock = nockRest(B, p), aim = V.norm(V.sub(G.p, anc));
  // the quiver's mouth and line (the pack rides the chest), and the next arrow's place in it
  const qq = Q.mul(C.q, Q.mul(Q.x(BOW_QUIVER.rot[0]), Q.mul(Q.y(BOW_QUIVER.rot[1]), Q.z(BOW_QUIVER.rot[2])))), qa = Q.rot(qq, [0, 1, 0]);
  const qbase = V.add(B.headAt('pack'), V.add(Q.rot(C.q, BOW_QUIVER.pos), Q.rot(qq, [0.008 * PS, 0, 0.012 * PS])));
  const slot = V.add(qbase, V.mul(qa, BOW_QUIVER.arrow * PS));   // (the nock of the arrow standing in the quiver)
  const sh = B.headAt('uarm_R'), reachR = (p.dim.a1 + p.dim.a2) * 0.97;
  const within = (q) => { const v = V.sub(q, sh), l = V.len(v); return l > reachR ? V.add(sh, V.mul(v, reachR / l)) : q; };
  // the string hand's way: the loose (the fingers let go and the hand runs back along the jaw under the ear), up and
  // back over the shoulder to the next arrow's fletched end, up along the quiver's line with it, round in front of
  // the chest and down onto the string
  const fly = V.add(V.add(anc, V.mul(aim, -0.085 * H)), Q.rot(C.q, [-0.012 * H, 0.004 * H, 0.012 * H]));
  // ([archer10] a compact draw from the quiver: the hand over the shoulder to the fletching, the arrow drawn out of the
  // mouth up and forward along its own line (the hand ends beside the top of her head, the shortest pull that frees the
  // point), then the hand comes straight down past the cheek to the string while the arrow turns point up and over onto
  // the line of the shot. The pull went straight up the quiver's line with the arm thrown overhead and the arrow swung
  // round point down across her chest)
  const mouth = V.sub(slot, V.mul(qa, BOW_QUIVER.out * PS)), fwd = Q.rot(C.q, [0.25, 0, 1]);
  // (the hand takes the shaft just under the fletching, grip from the nock, a little to the outside of the quiver: so
  // the pull that frees the point is the arrow's length less the grip, which her arm can give. Taken just above the
  // mouth, by the shoulder, the elbow folded shut and the wrist bent back past what it can do, dev/joints3d.mjs)
  const grip = (BOW_QUIVER.out - 0.12) * PS;
  const grab = within(V.add(V.add(mouth, V.mul(qa, 0.12 * PS)), Q.rot(C.q, [-0.04 * PS, 0, 0.02 * PS]))), lift = V.norm(V.add(V.mul(qa, 0.6), V.mul(fwd, 0.6)));
  const pull = within(V.add(mouth, V.mul(lift, BOW_QUIVER.arrow * PS - grip + 0.01 * PS)));
  const round = V.add(V.lerp(pull, nock, 0.5), Q.rot(C.q, [-0.01 * H, 0.02 * H, 0.05 * H]));
  let rp, pole, armK = 0;
  if (hold || u >= T.set || u < T.loose) { rp = V.lerp(nock, anc, draw); pole = DRAW_POLE; }
  else {
    rp = sweepKeys(u, [[T.loose, anc], [T.loose + 0.04, fly], [T.follow, V.add(fly, V.mul(aim, -0.01 * H))], [T.quiver, grab], [T.out, pull], [(T.out + T.nock) / 2, round], [T.nock, nock], [T.set, nock]]);
    // (the elbow from behind the arrow up and forward over the shoulder for the reach, and back)
    armK = win(u, T.follow - 0.04, T.quiver - 0.05, T.out + 0.04, T.nock);
    pole = V.norm(V.lerp(DRAW_POLE, Q.rot(C.q, [-0.75, 0.35, -0.2]), armK));
  }
  // (reaching back, the thumb lies up the quiver's line and out, as a hand takes an arrow from behind its shoulder;
  // asked to keep the string's line there, the forearm was wrung round 176 deg)
  const hook = stringHand(B, p, rp, pole, armK > 0 ? { axis: V.norm(V.lerp(Q.rot(B.world('prop_L').q, [0, 0, 1]), Q.rot(C.q, [0.3, 0.8, -0.5]), armK)) } : {});
  // (the string taken up by the fingers over a moment as the arrow is nocked, not jumped to them)
  // ([fig11] the loose: the string springs past its brace toward the mark and back, twice, the limbs with it, a 15 Hz
  // twang dying in a quarter of a second; drawn, the limbs bend with it, setBowString)
  const twang = !hold && since < 0.3 ? 0.022 * H * Math.exp(-since / 0.05) * Math.cos(TAU * since / 0.066) : 0;
  const rest = twang ? V.add(nockRest(B, p), Q.rot(B.world('prop_L').q, [0, -twang, 0])) : nockRest(B, p);
  setBowString(B, p, hold || u < T.loose ? hook : u >= T.nock ? V.lerp(nockRest(B, p), hook, smooth((u - T.nock) / 0.05)) : rest);
  // The arrow, accounted for at every moment: on the string from the nock to the loose (the loosed arrow flies from
  // there: the effects take over at the hit); then it is the next one, standing in the quiver among the others until
  // the hand closes on its shaft above the mouth; drawn out forward and up over her shoulder; turned point toward the
  // mark as the hand comes down past her cheek, laid on the bow, and the fingers slide back along it to the nock
  if (hold || u >= T.nock || u < T.loose) arrowAt(B, p, true);
  else if (u <= T.quiver) B.setW('arrow', Q.fromTo([0, 0, 1], V.mul(qa, -1)), slot);
  else {
    // (while its point is in the quiver it lies on the line from the hand through the mouth; out, it turns point up
    // a little and toward the mark, and down onto the line of the shot, each step under a right angle so the turn goes
    // that way round; it never stands on end before her, nor crosses her body point down)
    const A = arrowLine(B, p), kn = smoother((u - T.out) / (T.nock - T.out)), up = Q.rot(C.q, [0, 1, 0]);
    const inQ = V.norm(V.sub(mouth, hook)), outD = V.mul(lift, -1);
    const back = V.norm(V.add(V.add(V.mul(outD, 0.25), V.mul(up, 0.5)), V.mul(A.d, 0.8))), over = V.norm(V.add(V.mul(up, 0.18), A.d));
    const q = (d) => Q.fromTo([0, 0, 1], d);
    const qd = u <= T.out ? q(inQ) : kn < 0.25 ? Q.slerp(q(outD), q(back), smooth(kn / 0.25)) : kn < 0.5 ? Q.slerp(q(back), q(over), smooth((kn - 0.25) / 0.25)) : Q.slerp(q(over), q(A.d), smooth((kn - 0.5) / 0.3));
    // (held by the shaft, grip ahead of the nock; where the arm's reach falls short of the pull the shaft slides up
    // through the fingers the rest of the way, so that the point is at the mouth as the pull ends; as it turns, the
    // fingers run back along it to the fletching, and it is laid on the string from there)
    const ko = smooth((u - T.quiver) / (T.out - T.quiver)), miss = Math.max(0, BOW_QUIVER.arrow * PS - grip - V.len(V.sub(pull, mouth)));
    const dir = Q.rot(qd, [0, 0, 1]), at0 = V.add(hook, V.mul(dir, -((grip + miss * ko) * (1 - smooth(kn / 0.45)) + 0.03 * PS * smooth(kn / 0.45))));
    B.setW('arrow', qd, kn > 0.75 ? V.lerp(at0, A.p, smooth((kn - 0.75) / 0.25)) : at0);
  }
}
// The idle takes (12 s each, three whole breaths, so they loop): the scan's schedule of looks (-1 .. 1, + to her left) with uneven holds,
// and the test draw's window (null: none in that take). Each soldier's loop starts at its own point, so a squad never
// moves together.
const STALK = [
  { look: [[0, 0.1], [0.06, 0.15], [0.12, 0.85], [0.24, 0.8], [0.3, 0.35], [0.36, 0.3], [0.44, -0.75], [0.5, -0.8], [0.56, -0.2], [0.8, -0.15], [0.86, 0.55], [0.94, 0.5], [1, 0.1]], draw: [0.58, 0.8] },
  { look: [[0, -0.2], [0.07, -0.85], [0.18, -0.9], [0.24, -0.3], [0.33, 0.2], [0.4, 0.95], [0.47, 0.9], [0.52, 0.6], [0.6, 0.65], [0.66, 0], [0.74, -0.55], [0.86, -0.5], [0.93, -0.1], [1, -0.2]], draw: null },
  { look: [[0, 0.3], [0.03, 0.3], [0.1, 0.0], [0.32, -0.05], [0.4, -0.7], [0.5, -0.75], [0.56, 0.1], [0.62, 0.9], [0.72, 0.85], [0.78, 0.2], [0.9, 0.25], [1, 0.3]], draw: [0.1, 0.32] },
];
// the test draw's course in its window x (0..1): w the bow turned down and toward the ground (and the body turned
// with it), d how far the string comes back (about half a draw), held, eased forward again
function testDraw(x) {
  if (x <= 0 || x >= 1) return { w: 0, d: 0 };
  return { w: win(x, 0, 0.2, 0.82, 1), d: keys(x, [[0, 0], [0.24, 0], [0.42, 0.55], [0.56, 0.58], [0.7, 0.06], [1, 0]]) };
}
// [archer8] The first shot from the crouch (the rig's clip 'drawIn', the archer's meta.windSeg.first: actors.js plays it
// for a wind-up begun while she stood at rest): one movement up out of the crouch into the stance, the bow coming up
// from across her knees onto the line as she turns side-on, the string drawn as it arrives, anchored at HIT, where
// the shot's own loop takes over. Its length is set so that the whole of it, quickened to the most actors.js allows
// (WIND_RATE 1.6), fits the simulation's 0.2 s wind-up: a hunter springing up to shoot.
export const BOW_IN = { dur: 0.36, hit: 0.9, rise: 0.62, raise: [0.08, 0.7], draw: 0.42 };
function bowDrawIn(B, p, u) {
  const H = p.h, I = BOW_IN, kb = smoother(u / I.rise), kr = smoother((u - I.raise[0]) / (I.raise[1] - I.raise[0])), kd = smoother((u - I.draw) / (I.hit - I.draw));
  const mf = (a, b) => [lerp(a[0], b[0], kb), lerp(a[1], b[1], kb), lerp(a[2], b[2], kb)];
  // the feet: the left pivots on its ball toward the side-on stance, the right lifted a little as it comes round
  feetStand(B, p, { L: mf(CROUCH.L, BOW_FEET.L), R: mf(CROUCH.R, BOW_FEET.R), kneeL: lerp(CROUCH.kneeL, BOW_FEET.kneeL, kb), kneeR: lerp(CROUCH.kneeR, BOW_FEET.kneeR, kb),
    crouch: lerp(CROUCH.depth, BOW_FEET.crouch - 0.012, kb), shift: (BOW_FEET.shift + 0.05) * kb, yaw: lerp(CROUCH.yaw, BOW_FEET.yaw - 2 * D, kb), pitch: CROUCH.pitch * (1 - kb) },
  { heel: { L: 0, R: CROUCH.heelR * (1 - kb) }, lift: { L: 0, R: 0.9 * Math.sin(PI * kb) } });
  // (ending in the shot's own body at the full draw, bowBody({ dr: 1, br: 1 }); on the way up the chest leads the hips
  // a little and the breath is drawn)
  B.set('spine', Q.slerp(Q.x(12 * D), Q.mul(Q.y(-9 * D), Q.mul(Q.x(-0.5 * D), Q.z(0.7 * D))), kb));
  B.set('chest', Q.slerp(Q.x(-6 * D), Q.mul(Q.y(-13 * D), Q.mul(Q.x(-5.7 * D), Q.z(0.8 * D))), smooth(u / (I.rise * 0.85))));
  clav(B, 'L', -5.5 * D * kb, lerp(4, 2, kb) * D); clav(B, 'R', 3 * D * kd, lerp(6, -13, kd) * D);
  headLook(B, 0, lerp(6, 0, kb) * D, -8 * D * kb, 0.45);
  // the bow: from across her knees (the idle's hold, where the knee is now) up onto the line of fire
  const Py = Q.y(lerp(CROUCH.yaw, BOW_FEET.yaw, kb)), kneeL = B.world('shin_L').p;
  const flat = V.add(kneeL, Q.rot(Q.y(CROUCH.yaw), [-0.03 * H, 0.075 * H, 0.07 * H])), flatAx = Q.rot(Q.y(CROUCH.yaw), V.norm(FLAT_AX));
  const A = bowGrip(B, p, 1);
  bowArm(B, p, { p: V.lerp(flat, A.p, kr), axis: V.norm(V.lerp(flatAx, A.axis, kr)) }, kr, FLAT_ROLL, [0.6, -0.7, -0.4]);
  const nk = nockRest(B, p), anc = bowAnchor(B, p);
  const hook = stringHand(B, p, V.lerp(nk, anc, kd), V.norm(V.lerp(Q.rot(B.world('pelvis').q, [-0.8, -0.5, -0.2]), DRAW_POLE, kr)));
  setBowString(B, p, V.lerp(nk, hook, smooth(kd / 0.06)));
  arrowAt(B, p, true);
}
const BOW = {
  strike: [0, 1],
  clips: { drawIn(B, p, u) { bowDrawIn(B, p, u); } },
  ev: BOW_T.loose,
  clipInfo: { idle: { dur: 12, loop: true, variants: 3 }, drawIn: { dur: BOW_IN.dur, loop: false, ev: BOW_IN.hit } },
  ready(B, p, u, t) { bowShot(B, p, 0, t, 1); },
  // the cloak answers the shot a beat late: it swings on after the loose's jolt toward the mark and settles; on the
  // rise out of the crouch it hangs back below her
  clothLag(n, u, p) {
    if (n === 'attack') { const ts = (u - BOW_T.loose) * p.cd - 0.07; return ts > 0 ? [0, 0, 0.16 * Math.exp(-ts / 0.22) * Math.sin(TAU * ts / 0.46)] : null; }
    if (n === 'drawIn') return [0, 0, -0.14 * Math.sin(PI * clamp(u / BOW_IN.hit))];
    return null;
  },
  attack(B, p, u) { bowShot(B, p, u, 0, 0); },
  idle(B, p, u, t, v) {
    const H = p.h, S = STALK[v % 3], br = breath(t), dr = drift(u, v + 23);
    const td = S.draw ? testDraw((u - S.draw[0]) / (S.draw[1] - S.draw[0])) : { w: 0, d: 0 }, w = td.w;
    // the scan: the head leads, the chest and spine follow less; the weight drifts toward the side she looks to
    const lk = loopKeys(u, S.look) * (1 - w), sh = 0.25 * lk + 0.08 * dr;
    // (down a little deeper and up again with the breath and the drift, never still)
    feetStand(B, p, { ...CROUCH, depth: undefined, crouch: CROUCH.depth - 0.006 * br - 0.008 * dr - 0.05 * w, shift: sh, yaw: CROUCH.yaw - 24 * D * w, pitch: CROUCH.pitch - 4 * D * w }, { heel: { L: 0, R: CROUCH.heelR } });
    torso(B, Q.mul(Q.y(lk * 9 * D - 10 * D * w), Q.mul(Q.z(-sh * 3 * D), Q.x(12 * D + dr * 1.2 * D))), Q.mul(Q.y(lk * 14 * D - 16 * D * w), Q.mul(Q.x(-6 * D - br * 1.5 * D - 4 * D * w), Q.z(sh * 1.5 * D))));
    clav(B, 'L', br * 1.2 * D, 4 * D); clav(B, 'R', br * 1.2 * D, 6 * D - 8 * D * td.d);
    // the head: the look (a little down on the far sides, the eyes on the ground ahead between), or on the arrow's
    // point at the ground in the test draw
    headLook(B, lk * 58 * D + -14 * D * w, (6 + 4 * Math.abs(lk)) * D + 14 * D * w + dr * 1.5 * D, -lk * 4 * D, 0.45);
    // The bow flat across the front of her knees in the left hand, the upper limb to her left and a little forward,
    // the string toward her with the arrow on it, its point ahead; in the test draw turned down at the ground ahead and
    // canted upright, as if to shoot there
    const P = B.world('pelvis'), Py = Q.y(CROUCH.yaw - 24 * D * w), kneeL = B.world('shin_L').p;
    const flat = V.add(kneeL, Q.rot(Py, [-0.03 * H, 0.075 * H + 0.004 * H * dr, 0.07 * H]));
    const flatAx = Q.rot(Py, V.norm(FLAT_AX));
    const sL = B.headAt('uarm_L'), gnd = V.add([0, 0, 0], Q.rot(Py, [0.05 * H, 0, 0.75 * H]));
    const dDir = V.norm(V.sub(gnd, sL)), reach = (p.dim.a1 + p.dim.a2) * 0.9;
    // (canted well over, as a crouching archer holds a long bow: upright, its lower tip went into the ground by her
    // foot; to her left, the side the upper limb lies to in the flat carry, so the bow turns the short way)
    const upP = V.norm(V.sub([0, 1, 0], V.mul(dDir, V.dot([0, 1, 0], dDir)))), rgt = V.norm(V.cross(dDir, [0, 1, 0]));
    const downP = V.add(sL, V.mul(dDir, reach)), downAx = V.norm(V.add(upP, V.mul(rgt, 0.75)));
    const G = { p: V.lerp(flat, downP, smooth(w)), axis: V.norm(V.lerp(flatAx, downAx, smooth(w))) };
    // (neither tip below the ground: the hand rises as much as it must)
    const tipL = V.len(pp(p, [0, 0.013, 0.352])), low = Math.min(G.p[1] + G.axis[1] * tipL, G.p[1] - G.axis[1] * tipL) - 0.006 * H;
    if (low < 0) G.p = V.add(G.p, [0, -low, 0]);
    bowArm(B, p, G, w, FLAT_ROLL, [0.6, -0.7, -0.4]);
    // the right hand on the string at the nock, ready to draw; in the test draw it draws partway toward the jaw
    const nk = nockRest(B, p), anc = bowAnchor(B, p);
    const hook = drawArm(B, p, V.lerp(nk, anc, td.d), V.norm(V.lerp(Q.rot(P.q, [-0.8, -0.5, -0.2]), DRAW_POLE, w)));
    setBowString(B, p, V.lerp(nk, hook, smooth(td.d / 0.06)));
    arrowAt(B, p, true);
  },
  carry(B, p, G) {
    // a light run with the bow in one hand: the bow arm carried forward and bent, steadied against the gait (it moves
    // only a little), the bow along her left side, upper limb forward and up, the arrow held to the grip; the right
    // arm swings free; the torso leans into the run and turns against the hips
    const run = G.kind === 'run' ? 1 : 0, sw = Math.cos(TAU * (G.ph - 0.04)), b = bounce(G, p), H = p.h;
    gaitTorso(B, p, G, { lean: run * 11 * D, yawK: 0.9 });
    const C = B.world('chest');
    const gp = at(B, 'clav_L', [0.09 * H + 0.006 * H * sw, -0.27 * H + run * 0.02 * H + b * 0.004 * H, 0.14 * H + sw * 0.02 * H]);
    armIK(B, 'L', gp, Q.rot(C.q, V.norm([0.16, 0.9, 1])), Q.rot(C.q, [0.6, -0.7, -0.4]));
    B.set('prop_L');
    freeArms(B, p, G, 1.1, { skip: { L: true } });
    B.set('prop_R');
    setBowString(B, p, nockRest(B, p));
    stowArrow(B, p);
  },
  events(clip, u) {
    const n = clip.split(':')[0];
    if (n === 'attack') return { arrow: u >= BOW_T.quiver || u < BOW_T.loose ? 1 : 0, draw: u < BOW_T.loose ? 1 : u < BOW_T.set ? 0 : smoother((u - BOW_T.set) / (BOW_T.anchor - BOW_T.set)) };
    if (n === 'ready') return { arrow: 1, draw: 1 };
    return { arrow: 1, draw: 0 };
  },
  fey: true,
};

// ---------------------------------------------------------------- Thornspear: the spear and the great shield
// The great round shield (court_hunt.js barkShield, sentinel.js) is strapped to the left forearm: its dyed face looks
// along SHIELD_N0 of the forearm's rest frame (the part's -x turned by the model's rot [0, PI - 0.85, 0], as drawn),
// its centre shieldOff() from the elbow. The spear in the right hand alone, at its balance (the gun bone, +z to the point).
// Ready (guard): side-on behind the shield, the shield forward and low (its rim under the chin), the spear overhand
// above the right shoulder, its point over the rim at the mark. attack (cd 0.8, the point at full reach at ev 0.12):
// the spear driven out over the shield with a step of the front foot and the right shoulder turning in, the shield
// braced forward; back behind the shield by 0.4 and drawn back ready. hit: the blow taken on the shield, which is
// knocked back into him; he gives with it and sets it again. Idle: resting on the grounded spear, the shield hung at
// his side face out; he leans his weight onto the haft, rolls his shoulders, looks down the line. Moving: the spear at
// the trail in the right hand, point forward and up, the shield carried on the arm face out.
const SHIELD_N0 = [-Math.cos(PI - 0.85), 0, Math.sin(PI - 0.85)];
function shieldOff(B, p) { const hy = B.rest.farm_L.b.head[1]; return [0.07 * p.h, p.dim.elbowY - 0.11 * p.h - hy, 0]; }
// the shield arm by directions (world): the upper arm along `up`, the forearm along `fore`, the shield's face toward
// `face` (made square to the forearm, which the strap fixes); returns the shield's centre
function shieldArm(B, p, up, fore, face) {
  const d = V.norm(fore), u = V.norm(up), n = V.norm(V.sub(face, V.mul(d, V.dot(face, d))));
  B.setW('uarm_L', Q.aim(DOWN, BACK, u, V.sub(V.mul(u, V.dot(d, u)), d)));
  B.setW('farm_L', Q.aim(DOWN, SHIELD_N0, d, n));
  B.setW('hand_L', Q.mul(B.world('farm_L').q, Q.x(-12 * D)));
  B.set('prop_L');
  const F = B.world('farm_L');
  return V.add(F.p, Q.rot(F.q, shieldOff(B, p)));
}
// the spear in the right hand at grip point g (world), pointing along dir; over: overhand (thumb toward the butt, the
// elbow up and out), else underhand (thumb toward the point, the elbow down)
function spearHand(B, p, g, dir, over, pole) {
  dir = V.norm(dir);
  B.setW('gun', Q.fromTo([0, 0, 1], dir), V.sub(g, Q.rot(Q.fromTo([0, 0, 1], dir), pp(p, PROPS.spear.grips.R.p))));
  armIK(B, 'R', g, over ? V.mul(dir, -1) : dir, pole, { grip: true, free: false });
  B.set('prop_R');
}
// the guard and the thrust: e -1 drawn back .. 0 guard .. 1 full reach; lunge 0..1 the step in; knock 0..1 a blow on
// the shield; lift: the stepping foot off the ground
function spearFight(B, p, e, o = {}) {
  const H = p.h, lunge = o.lunge || 0, knock = o.knock || 0, br = o.br || 0, back = Math.max(0, -e);
  const st = stanceCfg(p, { L: [0.06, 0.13 + (o.fz || 0), 0.3], R: [-0.08, -0.12, 0.85], shift: 0.1 + lunge * 0.55 - back * 0.25 - knock * 0.35, yaw: -24 * D + lunge * 6 * D, crouch: 0.035 + lunge * 0.03 + knock * 0.02 },
    { base: [0, 0, lunge * 0.05 * H - back * 0.015 * H - knock * 0.025 * H], heel: { L: 0, R: lunge * 0.55 } });
  stand(B, p, st);
  if (o.lift > 0) { const f = B.world('foot_L'); legIK(B, 'L', V.add(f.p, [0, o.lift * 0.04 * H, 0]), f.q, B.world('toe_L').q, legPole(p, Q.y(0.3))); }
  // the chest squares up behind the shield and turns the right shoulder in with the thrust
  torso(B, Q.mul(Q.y(10 * D + lunge * 8 * D - back * 4 * D), Q.x(6 * D + lunge * 6 * D - knock * 5 * D)),
    Q.mul(Q.y(6 * D + lunge * 10 * D - back * 5 * D - knock * 6 * D), Q.x(4 * D + lunge * 4 * D - br * D - knock * 7 * D)));
  clav(B, 'L', -knock * 4 * D, 6 * D - knock * 8 * D); clav(B, 'R', 4 * D * (1 - lunge), -4 * D + lunge * 14 * D);
  // the shield: forward and low, face to the front and a little to the left; braced forward with the thrust, knocked
  // back and up by a blow
  const push = lunge * 0.15 - knock * 0.55;
  shieldArm(B, p, [0.2, -0.78 + knock * 0.2, 0.55 + push], [-0.85, -0.12 + knock * 0.15, 0.48], [0.3, -0.12 + knock * 0.25, 1]);
  // the spear hand above the right shoulder, the point over the rim at the mark (forward, a little in and down)
  const sh = B.headAt('uarm_R');
  const guard = [-0.02 * H, 0.1 * H, -0.06 * H], drawn = [-0.04 * H, 0.11 * H, -0.15 * H], reach = [0.05 * H, 0.03 * H, 0.27 * H];
  const off = e >= 0 ? V.lerp(guard, reach, e) : V.lerp(guard, drawn, back);
  const g = V.add(sh, V.add(off, [0, -knock * 0.03 * H, -knock * 0.04 * H]));
  spearHand(B, p, g, [0.07 - lunge * 0.03, -0.13, 1], true, Q.rot(B.world('chest').q, [-1, -0.15, -0.35]));
  headLook(B, 0, 9 * D + lunge * 3 * D - knock * 6 * D, 0, 0.5);
}
const SPEAR = {
  strike: [0, 0.5],
  onGun: (n) => n === 'idle' ? {} : { R: true },
  ev: 0.12,
  ready(B, p, u, t) { spearFight(B, p, -0.15, { br: breath(t) }); },
  attack(B, p, u, t) {
    // the drive: -1 drawn back .. +1 full reach; the front foot lifts and steps in with it, and back again. From the
    // guard (-0.15, the ready pose): a short draw back, the drive, back behind the shield on guard by 0.5 and held
    // there to the loop's end (the clip the engine plays, 'strike', is that first half)
    const br = breath(t);
    const e = keys(u, [[0, -0.15], [0.03, -0.5], [0.12, 1], [0.2, 0.8], [0.38, 0], [0.5, -0.15], [1, -0.15]]);
    const lunge = keys(u, [[0, 0], [0.04, 0.3], [0.12, 1], [0.24, 0.9], [0.42, 0.1], [0.5, 0], [1, 0]]);
    const fz = keys(u, [[0, 0], [0.09, 0.11], [0.32, 0.11], [0.5, 0], [1, 0]]), lift = Math.max(win(u, 0, 0.03, 0.05, 0.09), win(u, 0.32, 0.38, 0.44, 0.5));
    spearFight(B, p, e, { lunge, fz, lift, br });
  },
  hit(B, p, u, t) {
    const k = kick(t, 0.03, 0.14), k2 = kick(t - 0.06, 0.06, 0.16);
    spearFight(B, p, -0.15 - k * 0.3, { knock: Math.min(1, k + k2 * 0.4) });
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), br = breath(t), dr = drift(u, v + 29);
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.03 * plan.r, plan.gesture[1] - 0.03 * plan.r, plan.gesture[1]);
    // resting on the spear: the weight over to the right, onto the haft, more so as the gesture leans him on it
    const lean = 0.6 + 0.3 * gw + 0.08 * dr, sh = loopKeys(u, plan.shift) * 0.4 - lean;
    stand(B, p, { L: [0.08 * H, 0.03 * H, 0.25], R: [-0.07 * H, -0.01 * H, 0.35], shift: sh });
    const roll = gw * Math.sin(TAU * 2 * (u - plan.gesture[0]) / (plan.gesture[1] - plan.gesture[0]));
    torso(B, Q.mul(Q.z(-lean * 3 * D), Q.x(dr * D)), Q.mul(Q.x(-2 * D - br * 1.5 * D + gw * 4 * D), Q.mul(Q.z(-lean * 3 * D), Q.y(roll * 6 * D))));
    clav(B, 'L', br * 1.5 * D + Math.max(0, roll) * 10 * D, roll * 6 * D); clav(B, 'R', br * 1.5 * D + 4 * D, -roll * 5 * D);
    // the spear grounded upright by the right foot, leaning in to him; the hand high on the haft
    const foot = [-0.16 * H, 0.0, 0.09 * H], up = V.norm([0.12 + 0.04 * gw, 1, -0.04]);
    const F = { q: Q.fromTo([0, 0, 1], up) }; F.p = V.sub(foot, Q.rot(F.q, pp(p, PROPS.spear.butt)));
    B.setW('gun', F.q, F.p);
    armIK(B, 'R', V.add(F.p, V.mul(up, 0.06 * H - gw * 0.03 * H)), up, Q.rot(B.world('chest').q, [-0.8, -0.5, -0.4]));
    B.set('prop_R');
    // the shield hung at his left side, face out, its rim clear of the leg
    shieldArm(B, p, Q.rot(B.world('chest').q, [0.36, -1, 0.02 + dr * 0.02]), Q.rot(B.world('chest').q, [0.12, -1, 0.3]), Q.rot(B.world('chest').q, [1, 0.05, 0.25]));
    headLook(B, loopKeys(u, plan.look) - 0.1, loopKeys(u, plan.lookP) + 0.03 - gw * 0.06, -lean * 2 * D, 0.45);
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.6 });
    const H = p.h, b = bounce(G, p), C = B.world('chest'), sw = Math.cos(TAU * (G.ph - 0.04)), run = G.kind === 'run' ? 1 : 0;
    // the spear at the trail in the right hand, point forward and up; the shield on the arm, face out and forward
    const g = V.add(B.headAt('uarm_R'), Q.rot(C.q, [-0.03 * H, -0.29 * H + run * 0.04 * H + b * 0.003, 0.05 * H + sw * 0.035 * H]));
    spearHand(B, p, g, Q.rot(C.q, [0.06, 0.3 + run * 0.12 - b * 0.02, 1]), false, Q.rot(C.q, [-0.5, -0.4, -1]));
    shieldArm(B, p, Q.rot(C.q, [0.3, -1, 0.25 - sw * 0.08]), Q.rot(C.q, [0.05, -0.35, 1]), Q.rot(C.q, [1, 0, 0.45]));
  },
  fey: true, feyProp: 'spear',
};

// ---------------------------------------------------------------- Thornspear: the glaive (26 Dec)
// The moon-bladed glaive (court_war.js glaive) in both hands, the right near the butt, the left forward on the haft
// (the wing-case shield strapped along that forearm). Ready (guard): low and coiled, side-on, the left foot forward,
// the blade held forward and low at the mark, its edge down. attack (cd 0.8; the blade lands at phase 0): from the
// guard the blade is drawn up and back over the right shoulder, the weight going back onto the rear foot (0.72-0.92),
// then brought over and down onto the mark with a step in and the shoulders turning through (0.92-1.0), carried on
// past (follow-through), and hooked back toward him as he pulls it free (0.08-0.25), then back on guard by 0.5. Idle:
// the glaive shouldered, blade up behind, the right hand on the haft before the shoulder, the shield arm loose; now
// and then he brings it down before him and looks along the blade. Moving: a low lope, the glaive trailing in the right
// hand, point down behind, the shield arm pumping.
const GLAIVE_STANCE = { L: [0.075, 0.15, 0.35], R: [-0.09, -0.13, 0.95], shift: 0.12, yaw: -26 * D, crouch: 0.07 };
// the glaive's frame from the right hand's grip g (world), the haft's direction dir and the side its edge faces
function glaiveFrame(dir, edge) { return Q.aim(FWD, [0, 1, 0], V.norm(dir), edge); }
// put the glaive in both hands: the right on its grip at g, the left where the haft passes nearest its shoulder (a
// little forward of it), within the haft's slide; poles: elbows down and out
function glaiveHold(B, p, g, dir, edge, o = {}) {
  const q = glaiveFrame(dir, edge), ps = propScale(p), D0 = V.norm(dir), C = B.world('chest').q;
  const poleR = o.poleR || Q.rot(C, [-0.9, -0.6, -0.3]), poleL = o.poleL || Q.rot(C, [0.8, -0.7, 0.1]);
  if (o.one) {
    B.setW('gun', q, g);
    armIK(B, 'R', g, D0, poleR, { grip: true, free: false });
    B.set('prop_R');
    return;
  }
  // both hands: the left where the haft passes nearest its shoulder (a little forward of it) within the slide, then
  // the glaive moved, keeping its line, until both hands reach it (holdGun's fit)
  const shL = B.headAt('uarm_L'), sl = PROPS.glaive.grips.L.slide;
  const l = clamp(V.dot(V.sub(shL, g), D0) + (o.fwd ?? 0.1) * p.h, sl[0] * ps, sl[1] * ps) / ps;
  holdGun(B, p, { p: g, q }, 'glaive', { slide: { L: l }, pole: { R: poleR, L: poleL }, free: { R: false, L: false } });
  B.set('prop_R'); B.set('prop_L');
}
// a pose of the fight: off (H, from the right shoulder: where the right hand is), dir (the haft), lat (the swing's
// axis: the edge faces lat x dir), torso turn and pitch, lunge (the front foot steps in), back (the weight onto the
// rear foot)
const GK = {
  guard: { off: [0.03, -0.27, 0.06], dir: [0.1, -0.34, 1], yaw: 6, pitch: 9, lunge: 0, back: 0 },
  // (26 Dec: a sweeping arc, not a thrust: from high out over the right side, the blade flat out across the front at
  // full reach on a deep lunge, and on round to the left, low, well outside his own outline from above)
  wind: { off: [-0.12, -0.08, 0.1], dir: [-0.6, 0.75, 0.3], yaw: -34, pitch: -6, lunge: 0, back: 0.9 },
  hit: { off: [0.08, -0.12, 0.26], dir: [-0.15, -0.12, 1], yaw: 22, pitch: 18, lunge: 1, back: 0 },
  follow: { off: [0.17, -0.2, 0.15], dir: [0.7, -0.4, 0.6], yaw: 40, pitch: 22, lunge: 0.95, back: 0 },
  drag: { off: [0.0, -0.29, -0.03], dir: [0.3, -0.42, 1], yaw: 12, pitch: 13, lunge: 0.35, back: 0.2 },
};
const LAT = V.norm([1, 0.25, 0]), SWING = V.norm([0.12, 1, 0]);
function gMix(a, b, k) {
  const o = {};
  for (const n of ['yaw', 'pitch', 'lunge', 'back']) o[n] = lerp(a[n], b[n], k);
  o.off = V.lerp(a.off, b.off, k); o.dir = V.norm(V.lerp(V.norm(a.dir), V.norm(b.dir), k));
  return o;
}
function glaiveFight(B, p, g, o = {}) {
  const H = p.h, br = o.br || 0, knock = o.knock || 0;
  const st = stanceCfg(p, { L: [0.085, 0.15 + g.lunge * 0.12, 0.35], R: [-0.09, -0.13, 0.95], shift: 0.12 + g.lunge * 0.5 - g.back * 0.45 - knock * 0.3, yaw: -26 * D + g.yaw * 0.3 * D, crouch: 0.07 + g.lunge * 0.06 + knock * 0.02 },
    { base: [0, 0, g.lunge * 0.085 * H - g.back * 0.03 * H - knock * 0.025 * H], heel: { L: g.back * 0.4, R: g.lunge * 0.6 } });
  stand(B, p, st);
  if (o.lift > 0) { const f = B.world('foot_L'); legIK(B, 'L', V.add(f.p, [0, o.lift * 0.045 * H, 0]), f.q, B.world('toe_L').q, legPole(p, Q.y(0.3))); }
  torso(B, Q.mul(Q.y(g.yaw * 0.45 * D), Q.x(g.pitch * 0.5 * D - knock * 4 * D)), Q.mul(Q.y(g.yaw * 0.55 * D - knock * 5 * D), Q.x(g.pitch * 0.5 * D - br * D - knock * 6 * D)));
  clav(B, 'L', -knock * 4 * D, 4 * D); clav(B, 'R', 3 * D + Math.max(0, -g.yaw) * 0.1 * D, -2 * D + Math.max(0, g.yaw) * 0.25 * D);
  const sh = B.headAt('uarm_R'), gp = V.add(sh, V.mul(V.add(g.off, [0, -knock * 0.03, -knock * 0.05]), H));
  // (the swing's axis upright: the blade lies flat and leads with its edge in a level sweep, so from above the crescent
  // shows its full breadth through the blow instead of its edge)
  const dir = V.norm(g.dir), edge = V.cross(SWING, dir);
  glaiveHold(B, p, gp, dir, edge);
  headLook(B, 0, 12 * D + g.lunge * 4 * D - knock * 6 * D, 0, 0.5);
}
function glaiveKeys(u) {
  // u from the loop's phase (0 the blow) onto 0.6 .. 1.6: guard, wind-up, the blow at 1.0, follow, drag, guard
  const x = u < 0.6 ? u + 1 : u;
  const K = [[0.6, GK.guard], [0.74, GK.guard], [0.92, GK.wind], [1.0, GK.hit], [1.08, GK.follow], [1.24, GK.drag], [1.5, GK.guard], [1.6, GK.guard]];
  let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++;
  const [x0, a] = K[i], [x1, b] = K[i + 1], k = (x - x0) / (x1 - x0);
  // the blow itself fast and straight through (eased only at its end), the rest eased both ways
  return gMix(a, b, x0 === 0.92 ? k * k * (2 - k) * 0.5 + k * 0.5 : smoother(k));
}
const GLAIVE = {
  strike: [-0.28, 0.5],
  ev: 0,
  ready(B, p, u, t) { glaiveFight(B, p, GK.guard, { br: breath(t) }); },
  attack(B, p, u, t) {
    const x = u < 0.6 ? u + 1 : u;
    // the front foot lifts while the lunge carries it out and again while it comes back (never slid over the ground)
    const lift = Math.max(win(x, 0.9, 0.93, 0.97, 1.0), win(x, 1.1, 1.17, 1.4, 1.48));
    glaiveFight(B, p, glaiveKeys(u), { lift, br: breath(t) });
  },
  hit(B, p, u, t) {
    const k = kick(t, 0.03, 0.14), k2 = kick(t - 0.06, 0.06, 0.16);
    glaiveFight(B, p, GK.guard, { knock: Math.min(1, k + k2 * 0.4) });
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), br = breath(t), dr = drift(u, v + 31);
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.04 * plan.r, plan.gesture[1] - 0.04 * plan.r, plan.gesture[1]);
    // weight on one leg (the hip dropped on the other), coiled even at rest: a little crouch, the front foot turned in
    const sh = loopKeys(u, plan.shift);
    stand(B, p, { L: [0.075 * H, 0.06 * H, 0.3], R: [-0.08 * H, -0.04 * H, 0.55], shift: sh, crouch: 0.03 * H, pelYaw: -10 * D });
    torso(B, Q.mul(Q.y(4 * D), Q.mul(Q.z(sh * 2.5 * D), Q.x(3 * D + dr * D))), Q.mul(Q.y(4 * D - gw * 10 * D), Q.mul(Q.x(2 * D - br * 1.5 * D + gw * 6 * D), Q.z(-sh * 1.5 * D))));
    clav(B, 'L', br * 1.5 * D, 0); clav(B, 'R', br * 1.5 * D + 3 * D, -2 * D);
    // shouldered: the haft over the right shoulder, the blade up behind; the gesture brings it down before him, blade
    // forward and up, and he looks along it
    const C = B.world('chest').q, shR = B.headAt('uarm_R');
    // ([court6] 30 Dec, the owner: "the spear clips though their sholder at rest". The haft went up and back from a
    // fist just before the shoulder, through the deltoid. Now the fist is lower and further forward, before the chest,
    // and the haft rises from it to lie ON the top of the shoulder, the blade high behind it, clear of head and arm)
    // (the haft sloped 50 degrees, tangent to the shoulder's front-top a fist's breadth out from the joint: so it lies on
    // the shoulder, not in it, and the fist is where that line comes down before the chest)
    const sl = 50 * D, d0 = Q.rot(C, V.norm([-0.03, Math.sin(sl), -Math.cos(sl)])), rest = V.add(shR, Q.rot(C, [0, Math.cos(sl) * 0.072 * H, Math.sin(sl) * 0.072 * H]));
    const g0 = V.sub(rest, V.mul(d0, 0.2 * H));
    const g1 = V.add(shR, Q.rot(C, [0.05 * H, -0.24 * H, 0.1 * H])), d1 = Q.rot(C, V.norm([0.25, 0.55, 0.8]));
    // (the blade's flat turned to face forward and up while shouldered, so the crescent shows broad from the game
    // camera instead of edge-on)
    const gp = V.lerp(g0, g1, gw), dir = V.norm(V.lerp(d0, d1, gw)), edge = V.cross(Q.rot(C, V.norm(V.lerp([0.15, 0.2, 1], LAT, gw))), dir);
    glaiveHold(B, p, gp, dir, edge, { one: true, poleR: Q.rot(C, [-0.9, -0.8, -0.1]) });
    // the shield arm loose at his side, or on the haft while he looks the blade over
    // (always by the same reach, so the arm never jumps between two ways of placing it)
    {
      const q = glaiveFrame(dir, edge), l = 0.34 * propScale(p);
      const hold = V.add(gp, V.mul(dir, l)), loose = at(B, 'clav_L', [0.05 * H + dr * 0.01 * H, -0.36 * H, 0.03 * H]);
      // (the hand comes to the haft more slowly than the glaive moves: the arm has far to go)
      const g0 = plan.gesture[0], g1 = plan.gesture[1], gl = win(u, g0, g0 + 0.3 * (g1 - g0), g1 - 0.3 * (g1 - g0), g1);
      armIK(B, 'L', V.lerp(loose, hold, smooth(gl)), V.norm(V.lerp(Q.rot(C, [0.05, 0.1, 1]), Q.rot(q, [0, 0, 1]), smooth(gl))), Q.rot(C, [0.8, -0.7, 0.1]), { free: false, grip: true });
      B.set('prop_L');
    }
    headLook(B, loopKeys(u, plan.look) * (1 - gw) + gw * 0.25, loopKeys(u, plan.lookP) + 0.04 - gw * 0.12, 0, 0.45);
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.7, lean: 4 * D });
    const H = p.h, b = bounce(G, p), C = B.world('chest'), sw = Math.cos(TAU * (G.ph - 0.04)), run = G.kind === 'run' ? 1 : 0;
    // the glaive trailing in the right hand, point down behind him; the shield arm swinging with the gait
    const g = V.add(B.headAt('uarm_R'), Q.rot(C.q, [-0.04 * H, -0.27 * H + run * 0.03 * H + b * 0.003, 0.03 * H - sw * 0.03 * H]));
    const dir = Q.rot(C.q, V.norm([-0.12, -0.36 - run * 0.04, -1])), edge = V.cross(Q.rot(C.q, LAT), dir);
    glaiveHold(B, p, g, dir, edge, { one: true, poleR: Q.rot(C.q, [-0.6, -0.4, -1]) });
    freeArms(B, p, G, 1, { skip: { R: 1 } });
    B.set('prop_L');
  },
  onGun: (n) => n === 'idle' || n === 'walk' || n === 'run' || n === 'jog' || n.startsWith('turn') ? { R: true } : { R: true, L: true },
  fey: true, feyProp: 'glaive',
};

// ---------------------------------------------------------------- casters (Oracle, Stormcaller): the staff
// The staff in the right hand (prop_R: its +z up the staff), the lantern hanging from the Oracle's hook. Oracle casts,
// 0.7 s each (the sheet): wall (the staff lifted and driven down into the ground at 0.35), bloom (both arms and the
// lantern raised high), wisp (the lantern thrust forward). Stormcaller: call (3 s: 0-0.4 s the staff swept up overhead
// in both hands, held aloft to 1.4 s while the storm gathers and the robe whips, flung down toward the mark at 1.4 s,
// held out through the strikes, settling). Idles: the Oracle looks into the lantern and raises it to see; the
// Stormcaller leans on the planted staff and lifts its face to the wind.
function casterStand(B, p, o = {}) {
  stand(B, p, stanceCfg(p, { L: [0.06, 0.04, 0.25], R: [-0.065, -0.02, 0.35], shift: o.shift || 0, crouch: o.crouch || 0, yaw: o.yaw || 0 }, { base: o.base, heel: o.heel }));
}
function staffAt(B, p, grip, up, o = {}) {
  armIK(B, 'R', grip, V.norm(up), o.pole || Q.rot(B.world('chest').q, [-0.6, -1, -0.3]), { free: o.free });
  B.set('prop_R');
}
function staffTop(B, p) { return at(B, 'prop_R', pp(p, PROPS.staff.top)); }
// the staff planted: its foot on the ground at `foot`, leaning along `dir` (world), the right hand on its grip
// (free: false: walking, the elbow chose a new side as the staff swung forward)
function plantStaff(B, p, foot, dir, o = {}) {
  dir = V.norm(dir);
  staffAt(B, p, V.add(foot, V.mul(dir, -pp(p, PROPS.staff.foot)[2])), dir, { free: false, ...o });
}
// where the lantern hangs below the staff's hook (its cord and cage hang straight down from it)
function lanternAt(B, p) { return V.add(at(B, 'prop_R', pp(p, PROPS.staff.hook)), [0, -0.14 * p.h, 0]); }
const ORACLE = {
  ready(B, p, u, t) {
    const H = p.h, br = breath(t);
    casterStand(B, p);
    torso(B, Q.x(2 * D), Q.x(-br * 1.5 * D));
    clav(B, 'L', br * D); clav(B, 'R', br * D);
    plantStaff(B, p, [-0.2 * H, 0, 0.13 * H], [0.08, 1, -0.06]);
    armIK(B, 'L', at(B, 'clav_L', [0.08 * H, -0.28 * H, 0.14 * H]), [0.3, 0.3, 1], Q.rot(B.world('chest').q, [0.7, -0.7, -0.2]));
    headLook(B, 0, 4 * D);
  },
  attack(B, p, u, t, dur) { return ORACLE.clips.cast_wisp(B, p, u, t, dur); },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift) * 0.6, br = breath(t, 0.2), dr = drift(u, v + 31);
    casterStand(B, p, { shift: sh });
    const g0 = plan.gesture[0], g1 = plan.gesture[1], gw = win(u, g0, g0 + 0.05 * plan.r, g1 - 0.05 * plan.r, g1);
    // the gesture: she sets the staff's foot back by her heel and tips it in, so the lantern hangs just above and before
    // her face; she reaches up to steady it, turning it in her fingers, and looks up into it; then stands it again
    const sp = g1 - g0, cup = win(u, g0 + 0.08 * sp, g0 + 0.4 * sp, g1 - 0.36 * sp, g1 - 0.04 * sp), turn = cup * Math.sin(TAU * 1.5 * (u - g0) / (g1 - g0));
    torso(B, Q.mul(Q.z(sh * 2 * D), Q.x(dr * 1.5 * D)), Q.mul(Q.x(-br * 2 * D - gw * 6 * D), Q.mul(Q.z(-sh * D), Q.y(-gw * 8 * D))));
    clav(B, 'L', br * D + cup * 14 * D, cup * 6 * D); clav(B, 'R', br * D + gw * 4 * D);
    const mv = smooth(gw), foot = V.lerp([-0.2 * H, 0, 0.13 * H], [-0.24 * H, 0, -0.2 * H], mv);
    foot[1] = Math.sin(PI * mv) * 0.04 * H;
    const Lt = pp(p, PROPS.staff.hook)[2] - pp(p, PROPS.staff.foot)[2], hd = [0.1 * H - foot[0], 0.36 * H - foot[2]], hl = Math.hypot(hd[0], hd[1]);
    const tipped = [hd[0], Math.sqrt(Math.max(0, Lt * Lt - hl * hl)), hd[1]];
    plantStaff(B, p, foot, V.lerp([0.08, 1, -0.06], V.norm(tipped), mv));
    const ln = lanternAt(B, p), rest = at(B, 'clav_L', [0.08 * H, -0.28 * H + dr * 0.01 * H, 0.14 * H]);
    // the hand under the lantern, palm up, turning it a little
    const hp = V.add(ln, [0.03 * H + turn * 0.012 * H, -0.07 * H, -0.02 * H]);
    armIK(B, 'L', V.lerp(rest, hp, cup), V.lerp([0.3, 0.3, 1], [-1, 0.1, 0.25 * turn], cup), Q.rot(B.world('chest').q, [0.9, -0.5, -0.3]), { free: false });
    const look = loopKeys(u, plan.look) * (1 - gw) * 0.7, lp = loopKeys(u, plan.lookP) * (1 - gw);
    const toL = V.sub(ln, V.add(B.headAt('neck'), [0, 0.1 * H, 0])), ly = Math.atan2(toL[0], toL[2]), lpi = Math.atan2(-toL[1], Math.hypot(toL[0], toL[2]));
    headLook(B, lerp(look, ly, gw), lerp(lp + 0.04, lpi, gw), 0, 0.45);
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.6 });
    const H = p.h, C = B.world('chest');
    if (G.kind === 'walk') {
      // walking, the staff is a walking staff: set down ahead as the left foot lands, it stays where it was planted
      // while she passes it, then swings forward again (turning on the spot, it stays planted beside her)
      const Lc = G.y === undefined ? 0 : stride('walk', p), ph = fract(G.ph), zF = Lc * 0.25 + 0.03 * H;
      let z, lift = 0;
      if (ph < 0.5) z = zF - Lc * ph;
      else { const k = (ph - 0.5) / 0.5; z = lerp(zF - Lc * 0.5, zF, smoother(k)); lift = Math.sin(PI * k) * 0.035 * H; }
      const foot = [-0.21 * H, lift, z], Ls = -pp(p, PROPS.staff.foot)[2], dx = 0.08 * H, dz = 0.05 * H - z;
      const hand = [foot[0] + dx, foot[1] + Math.sqrt(Math.max(0.01 * H * H, Ls * Ls - dx * dx - dz * dz)), 0.05 * H];
      plantStaff(B, p, foot, V.sub(hand, foot));
      freeArms(B, p, G, 0.7, { skip: { R: 1 } });
      return;
    }
    const sw = Math.cos(TAU * (G.ph - 0.04));
    staffAt(B, p, at(B, 'clav_R', [-0.1 * p.h, -0.29 * p.h, 0.12 * p.h + sw * 0.02 * p.h]), Q.rot(C.q, [0.05, 1, 0.3]));
    freeArms(B, p, G, 0.8, { skip: { R: 1 } });
  },
  clips: {
    // the Thornwall: the staff lifted (0 .. 0.25) and driven down into the ground at 0.35, her weight going down
    // with it, the free hand sweeping out low, palm down, along where the wall will stand; then she rises with it
    // (0.45 .. 0.7), up onto her toes, and settles
    cast_wall(B, p, u, t) {
      const H = p.h, lift = keys(u, [[0, 0], [0.25, 1], [0.31, 0.85], [0.35, 0], [1, 0]]);
      const sink = keys(u, [[0, 0], [0.22, -0.25], [0.35, 1], [0.45, 0.9], [0.62, -0.35], [0.75, -0.3], [1, 0]]), rise = Math.max(0, -sink), dn = Math.max(0, sink);
      casterStand(B, p, { crouch: dn * 0.05, base: [0, rise * 0.012 * H, 0.01 * H + dn * 0.02 * H], heel: { L: rise * 0.9, R: rise * 0.9 } });
      torso(B, Q.x(2 * D + dn * 14 * D - rise * 4 * D), Q.x(dn * 8 * D - rise * 6 * D));
      clav(B, 'L', lift * 6 * D + rise * 8 * D); clav(B, 'R', lift * 14 * D);
      plantStaff(B, p, [-0.19 * H, lift * 0.16 * H, 0.16 * H], [0.03, 1, -0.02]);
      const sweep = smoother((u - 0.28) / 0.22), shp = win(u, 0.12, 0.3, 0.7, 0.95);
      const hp = V.lerp(at(B, 'clav_L', [0.06 * H, -0.28 * H, 0.14 * H]), V.lerp(at(B, 'chest', [0.0, -0.2 * H, 0.26 * H]), at(B, 'chest', [0.3 * H, -0.24 * H, 0.18 * H]), sweep), shp);
      armIK(B, 'L', hp, V.lerp([0.3, 0.3, 1], [0, 0, 1], shp), Q.rot(B.world('chest').q, [0.7, -0.7, -0.2]));
      headLook(B, sweep * 0.25 * shp, 10 * D + dn * 18 * D - rise * 6 * D);
    },
    // Bloom: the staff stays planted; the free hand gathers low before her, palm up (0 .. 0.3), her weight sinking,
    // then rises, opening, up and out above her head as she rises onto her toes at the release (0.45), and settles
    cast_bloom(B, p, u, t) {
      const H = p.h, gather = win(u, 0, 0.18, 0.3, 0.42), up = win(u, 0.28, 0.48, 0.7, 1.0), rise = win(u, 0.36, 0.5, 0.62, 0.85);
      casterStand(B, p, { crouch: gather * 0.03, base: [0, rise * 0.014 * H, 0], heel: { L: rise, R: rise } });
      torso(B, Q.x(2 * D + gather * 10 * D - up * 6 * D), Q.x(gather * 6 * D - up * 12 * D));
      clav(B, 'L', up * 24 * D); clav(B, 'R', up * 8 * D);
      plantStaff(B, p, [-0.2 * H, 0, 0.13 * H], [0.08 - up * 0.06, 1, -0.06]);
      const low = at(B, 'chest', [0.03 * H, -0.24 * H, 0.22 * H]), high = at(B, 'clav_L', [0.16 * H, 0.22 * H, 0.08 * H]);
      const hp = V.lerp(V.lerp(at(B, 'clav_L', [0.08 * H, -0.28 * H, 0.14 * H]), low, gather), high, up);
      armIK(B, 'L', hp, V.lerp([0.3, 0.3, 1], [0.2, 0.3, 1], up), Q.rot(B.world('chest').q, [0.8, -0.4, -0.3]), { free: false });
      headLook(B, up * 0.15, 4 * D + gather * 14 * D - up * 32 * D);
    },
    // the Wisp (and her attack): the staff planted and leaned toward the mark so the lantern swings out ahead; the
    // free hand draws in to her breast (0 .. 0.28) and pushes out, palm forward, launching it at 0.4 with her weight
    // going in; she rises back over her feet after
    cast_wisp(B, p, u, t) {
      const H = p.h, th = keys(u, [[0, 0], [0.25, -0.35], [0.4, 1], [0.6, 0.8], [1, 0]]), fw = Math.max(0, th), bk = Math.max(0, -th);
      const rise = win(u, 0.45, 0.58, 0.7, 0.9);
      casterStand(B, p, { shift: 0.25 * th, base: [0, rise * 0.01 * H, fw * 0.03 * H - bk * 0.01 * H], heel: { L: rise * 0.6, R: fw * 0.5 } });
      torso(B, Q.mul(Q.y(fw * 8 * D), Q.x(2 * D + fw * 9 * D - bk * 4 * D)), Q.mul(Q.y(fw * 6 * D - bk * 6 * D), Q.x(fw * 4 * D - bk * 3 * D)));
      clav(B, 'L', bk * 6 * D, fw * 14 * D); clav(B, 'R', fw * 6 * D);
      plantStaff(B, p, [-0.2 * H, 0, 0.15 * H], [0.08, 1, -0.06 + fw * 0.45 - bk * 0.1]);
      const chest = at(B, 'chest', [0.02 * H, 0.04 * H, 0.14 * H]), out = at(B, 'clav_L', [-0.02 * H, -0.02 * H, 0.34 * H]);
      const rest = at(B, 'clav_L', [0.06 * H, -0.24 * H, 0.18 * H]);
      const hp = V.lerp(V.lerp(rest, chest, smooth(u / 0.25) * (1 - smooth((u - 0.28) / 0.14))), out, fw);
      armIK(B, 'L', hp, V.lerp([0.4, 0.3, 1], [-1, 0.2, 0.1], Math.max(bk / 0.35, fw)), Q.rot(B.world('chest').q, [0.8, -0.6, -0.4]), { free: false });
      headLook(B, 0, 6 * D + fw * 4 * D);
    },
  },
  clipInfo: { cast_wall: { dur: 0.7, loop: false, ev: 0.35 }, cast_bloom: { dur: 0.7, loop: false, ev: 0.45 }, cast_wisp: { dur: 0.7, loop: false, ev: 0.4 } },
  events(clip, u) { return { lanternGlow: clip.startsWith('cast') ? 1 + win(u, 0.2, 0.35, 0.5, 0.9) : 1 }; },
  fey: true, feyProp: 'staff',
};
const STORM = {
  attackDur: () => 3.0,
  ev: 1.4 / 3,
  ready(B, p, u, t) { return ORACLE.ready(B, p, u, t); },
  attack(B, p, u, t) {
    const H = p.h;
    // 0-0.4 s up, held to 1.4 s, flung down at 1.4 s, held out, settled by 3 s
    const up = keys(t, [[0, 0], [0.4, 1], [1.35, 1.05], [1.4, 0.6], [1.5, -0.5], [2.4, -0.45], [3.0, 0]]);
    const aloft = clamp(up), fling = Math.max(0, -up);
    casterStand(B, p, { shift: fling * 0.3, base: [0, 0, fling * 0.025 * H], crouch: fling * 0.02 });
    torso(B, Q.mul(Q.y(-aloft * 4 * D), Q.x(2 * D - aloft * 10 * D + fling * 16 * D)), Q.x(-aloft * 8 * D + fling * 8 * D + aloft * Math.sin(t * 7) * 1.5 * D));
    clav(B, 'L', aloft * 20 * D); clav(B, 'R', aloft * 20 * D, fling * 10 * D);
    const C = B.world('chest');
    const hi = at(B, 'chest', [-0.04 * H, 0.42 * H, 0.04 * H]), out = at(B, 'clav_R', [0.0, -0.06 * H, 0.33 * H]), rest = at(B, 'clav_R', [-0.1 * H, -0.3 * H, 0.1 * H]);
    let g = up >= 0 ? V.lerp(rest, hi, smooth(up)) : V.lerp(rest, out, smooth(fling * 2));
    const axis = up >= 0 ? V.lerp([0.05, 1, 0.12], [0.2, 0.25, 1], smooth(aloft)) : V.lerp([0.05, 1, 0.12], [0, -0.3, 1], smooth(fling * 2));
    staffAt(B, p, g, axis, { pole: Q.rot(C.q, [-0.8, -0.5 + aloft, -0.2]) });
    // the left hand joins the staff overhead
    const sp = at(B, 'prop_R', pp(p, [0, 0, 0.13]));
    const lh = V.lerp(at(B, 'clav_L', [0.08 * H, -0.28 * H, 0.14 * H]), sp, smooth(aloft));
    armIK(B, 'L', lh, Q.rot(B.world('prop_R').q, [0, 0, 1]), Q.rot(C.q, [0.8, -0.3 + aloft, -0.2]));
    headLook(B, 0, 4 * D - aloft * 25 * D + fling * 20 * D);
  },
  idle(B, p, u, t, v) {
    const H = p.h, plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift) * 0.6 + 0.3, br = breath(t, 0.2), dr = drift(u, v + 37);
    casterStand(B, p, { shift: sh, crouch: 0.008 });
    const gw = win(u, plan.gesture[0], plan.gesture[0] + 0.06 * plan.r, plan.gesture[1] - 0.06 * plan.r, plan.gesture[1]);
    torso(B, Q.mul(Q.z(sh * 2 * D - 2 * D), Q.x(4 * D + dr * D - gw * 6 * D)), Q.mul(Q.x(2 * D - br * 2 * D - gw * 6 * D), Q.z(-3 * D)));
    clav(B, 'L', br * D); clav(B, 'R', br * D + 4 * D);
    // leaning on the staff planted by the right foot
    const foot = [-0.17 * H, 0.0, 0.12 * H], up = V.norm([0.12, 1, -0.05]);
    const grip = V.add(foot, V.mul(up, 0.71 * H));
    staffAt(B, p, grip, up);
    hang(B, p, 'L', dr * 3 * D);
    headLook(B, loopKeys(u, plan.look) * 0.7, loopKeys(u, plan.lookP) - gw * 0.4, 0, 0.45);
  },
  carry: ORACLE.carry,
  clips: { cast_call(B, p, u, t) { return STORM.attack(B, p, u, t); } },
  clipInfo: { cast_call: { dur: 3, loop: false, ev: 1.4 / 3 } },
  events(clip, u, p) { const n = clip.split(':')[0]; if (n === 'attack' || n === 'cast_call') { const t = u * 3; return { gather: t < 1.4 ? smooth(t / 0.6) : 0, strike: t >= 1.4 && t < 3.0 ? 1 : 0, whip: t > 0.3 && t < 1.5 ? 1 : 0 }; } return {}; },
  fey: true, feyProp: 'staff', whip: (clip, u) => (clip === 'attack' || clip === 'cast_call') && u * 3 > 0.3 && u * 3 < 1.5,
};

// ---------------------------------------------------------------- Veilblade: one long sabre (n-design, 27 Dec)
// (27 Dec, the owner: "give them one larger curved sword": the two reversed blades are gone.) One long curved sabre in
// the right hand (court_war.js sabre: blade along the grip's +z, about her leg's length). At rest and on the run it is
// carried low and back, its point trailing behind her right heel; the left hand is free. The stance is lighter than the
// old crouch, the weight on one leg. attack (cd 1.5; the strike is its first 0.68, 1.0 s, the cut landing at 0.2 of
// the cooldown, 0.3 s in): a drawn cut. The wind-up raises the blade over the right shoulder while the chest coils
// right and the free hand reaches toward the mark; the cut falls diagonally from high right to low left with the body
// turning through it (the chest from 45 deg right to 55 deg left over the hips) and a half step in; the follow-
// through ends low at her left, and she recovers to the low guard. Idle: weight on one leg, the blade low; once a
// loop she rises, lifts the blade before her face and looks along its edge, and lowers it. blink (Mirror Step, 0.4 s):
// gathers low and springs (the view dissolves it into motes).
const SABRE_STANCE = { L: [0.06, 0.08, 0.25], R: [-0.07, -0.07, 0.5], shift: 0.0, yaw: -14 * D, crouch: 0.025 };
// (the right hand's carry, in the chest's frame (H): beside and a little behind the hip, the blade back and down)
const SABRE_LOW = { p: [-0.19, -0.24, 0.03], a: [-0.6, -0.7, -0.38] };
function bladeBody(B, p, o = {}) {
  const r = o.rise || 0;
  stand(B, p, stanceCfg(p, SABRE_STANCE, { crouch: (SABRE_STANCE.crouch + (o.crouch || 0) - r * 0.04) * p.h, shift: o.shift || 0, base: o.base, pelPitch: 6 * D * (1 - r) }));
  B.set('spine', Q.mul(Q.y(6 * D + (o.twist || 0) * 0.4), Q.x(8 * D * (1 - r) + (o.lean || 0) * 0.5)));
  B.set('chest', Q.mul(Q.y(4 * D + (o.twist || 0) * 0.6), Q.x(4 * D * (1 - r) - (o.br || 0) * D + (o.lean || 0) * 0.5)));
  clav(B, 'L', 0, 4 * D); clav(B, 'R', 0, 4 * D);
}
// the sabre hand to a point (chest frame, H) with the blade along a direction (chest frame); the left hand to its own
function sabreHand(B, p, pos, axis, pole) {
  const H = p.h, C = B.world('chest');
  // (not o.grip: the wrist keeps within 45 deg of the forearm and the blade gives way, as a real wrist would; the
  // keys below are set so it rarely has to)
  armIK(B, 'R', at(B, 'chest', V.mul(pos, H)), Q.rot(C.q, V.norm(axis)), Q.rot(C.q, pole || [-0.8, -0.5, -0.4]), { free: false });
}
function freeHand(B, p, pos, pole) {
  const H = p.h, C = B.world('chest');
  armIK(B, 'L', at(B, 'chest', V.mul(pos, H)), Q.rot(C.q, [0.1, 0.3, 1]), Q.rot(C.q, pole || [0.8, -0.6, -0.2]));
}
const GUARD_L = [0.1, -0.17, 0.15];
function guardHands(B, p) {
  sabreHand(B, p, SABRE_LOW.p, SABRE_LOW.a);
  freeHand(B, p, GUARD_L);
  B.set('prop_L'); B.set('prop_R');
}
const BLADES = {
  strike: [0, 0.68],
  ev: 0.2,
  ready(B, p, u, t) { bladeBody(B, p, { br: breath(t, 0.35) }); guardHands(B, p); headLook(B, 0, 4 * D); },
  attack(B, p, u0, t) {
    // (the keys below are written for a cut at 0.14; played through this map the first moments stay near the guard,
    // where the engine eases the strike in from the ready pose, and the cut lands at 0.2: 0.3 s)
    const H = p.h, MAP = [[0, 0], [0.08, 0.03], [0.14, 0.08], [0.2, 0.14], [0.68, 0.6], [1, 1]];
    let u = u0; for (let i = 0; i < MAP.length - 1; i++) if (u0 <= MAP[i + 1][0]) { u = lerp(MAP[i][1], MAP[i + 1][1], (u0 - MAP[i][0]) / (MAP[i + 1][0] - MAP[i][0])); break; }
    const twist = keys(u, [[0, 0], [0.08, -45 * D], [0.115, -5 * D], [0.14, 30 * D], [0.2, 55 * D], [0.34, 40 * D], [0.5, 8 * D], [0.6, 0], [1, 0]]);
    const step = keys(u, [[0, 0], [0.08, -0.2], [0.14, 1], [0.24, 1], [0.5, 0.2], [0.6, 0], [1, 0]]);
    bladeBody(B, p, { twist, shift: -0.4 * Math.max(0, -step) + 0.6 * Math.max(0, step), crouch: 0.04 * Math.max(0, step), lean: 10 * D * Math.max(0, step), base: [0, 0, Math.max(0, step) * 0.06 * H] });
    // the sabre's hand and blade through the cut (chest frame): wind-up over the right shoulder, the diagonal fall
    // across the front, the follow-through low at the left, back to the low carry
    const R = path(u, [
      [0, SABRE_LOW.p, SABRE_LOW.a],
      [0.04, [-0.24, 0.04, -0.03], [-0.45, -0.3, -0.84]],
      [0.08, [-0.25, 0.33, -0.03], [-0.3, 0.1, -0.95]],
      [0.115, [-0.16, 0.2, 0.22], [-0.4, 0.45, 0.8]],
      [0.14, [0.0, -0.06, 0.32], [0.5, -0.15, 0.85]],
      [0.2, [0.17, -0.22, 0.16], [0.6, -0.55, -0.2]],
      [0.3, [0.12, -0.24, 0.14], [0.45, -0.6, -0.3]],
      // (the recovery brings the blade back round the front, its point down, to the right side: not through her)
      [0.36, [0.08, -0.14, 0.24], [0.85, 0.0, 0.5]],
      [0.42, [-0.05, -0.08, 0.26], [-0.25, 0.1, 0.96]],
      [0.52, [-0.16, -0.16, 0.14], [-0.7, -0.2, 0.2]],
      [0.6, SABRE_LOW.p, SABRE_LOW.a],
      [1, SABRE_LOW.p, SABRE_LOW.a]]);
    // (the elbow out to the side at the top of the wind-up, under the arm through the cut: a pole that stays well off
    // the shoulder-to-hand line, so the elbow never flips between frames)
    const pole = path(u, [[0, [0, 0, 0], [-0.8, -0.5, -0.4]], [0.04, [0, 0, 0], [-1, -0.3, 0.1]], [0.08, [0, 0, 0], [-1, -0.15, 0.05]], [0.14, [0, 0, 0], [-0.5, -0.8, 0.1]], [0.3, [0, 0, 0], [-0.5, -0.8, 0.1]], [0.6, [0, 0, 0], [-0.8, -0.5, -0.4]], [1, [0, 0, 0], [-0.8, -0.5, -0.4]]]).a;
    sabreHand(B, p, R.p, R.a, pole);
    const Lh = path(u, [[0, GUARD_L, [0, 0, 1]], [0.08, [0.08, -0.02, 0.3], [0, 0, 1]], [0.14, [0.17, -0.2, -0.02], [0, 0, 1]], [0.3, [0.16, -0.22, 0.0], [0, 0, 1]], [0.6, GUARD_L, [0, 0, 1]], [1, GUARD_L, [0, 0, 1]]]);
    freeHand(B, p, Lh.p);
    B.set('prop_L'); B.set('prop_R');
    headLook(B, -twist * 0.5, 6 * D);
  },
  idle(B, p, u, t, v) {
    const plan = idlePlan(v, p.fey), sh = loopKeys(u, plan.shift), br = breath(t, 0.3);
    // once a loop: she rises, lifts the blade before her face, looks along its edge and lowers it
    const g0 = plan.gesture[0], g1 = plan.gesture[1], rise = win(u, g0, g0 + 0.04 * plan.r, g1 - 0.05 * plan.r, g1);
    // [court6] (30 Dec, the owner: "make a simillar standing behavior for the veilblades") once a loop she drops lower
    // and coils: down on one knee with the sabre laid across the raised knee, or a deep crouch with the sabre low behind
    // her and the free hand's fingers on the ground; she scans slowly side to side, the weight easing over and back,
    // and rises. The gesture (the blade lifted before her face) has its own part of the loop
    const cs = crouchScan(u, CROUCH_PLAN.blades[v % 3]), k = cs.k, kh = smooth(k * 1.15), lk = cs.look;
    bladeBody(B, p, { shift: 0.55 + sh * 0.45, rise, br });
    if (k > 0) {
      const cfg = stanceCfg(p, SABRE_STANCE);
      // (a slow sway of the weight inside the crouch: over and back once)
      const sway = cs.kneel ? 0 : 0.35 * Math.sin(PI * smooth((u - CROUCH_PLAN.blades[v % 3].u0) / (CROUCH_PLAN.blades[v % 3].u1 - CROUCH_PLAN.blades[v % 3].u0)) * 2) * k;
      hunterCrouch(B, p, { L: cfg.L, R: cfg.R, crouch: (SABRE_STANCE.crouch - rise * 0.04) * p.h, pelYaw: cfg.pelYaw, pelPitch: 6 * D * (1 - rise) }, 0.55 + sh * 0.45 + sway, k, cs);
      B.set('spine', Q.mul(Q.y(6 * D + lk * 12 * D), Q.x(8 * D + k * (cs.kneel ? 10 : 20) * D)));
      B.set('chest', Q.mul(Q.y(4 * D + lk * 16 * D), Q.x(4 * D - br * D + k * 8 * D)));
    }
    const gw = g1 - g0, lift = win(u, g0, g0 + 0.4 * gw, g1 - 0.4 * gw, g1);   // (slow enough for the idle's 6 frames a second)
    sabreHand(B, p, V.lerp(SABRE_LOW.p, [-0.07, -0.02, 0.22], lift), V.lerp(SABRE_LOW.a, [0.05, 0.95, 0.25], lift), [-0.8, -0.6, 0]);
    freeHand(B, p, V.lerp([0.13, -0.26, 0.04], GUARD_L, 0.3 + 0.2 * sh));
    B.set('prop_L'); B.set('prop_R');
    if (kh > 0) {
      const C = B.world('chest').q, P0 = B.world('pelvis').q, kneeL = B.world('shin_L').p, H = p.h;
      // kneeling: the sabre across the raised knee, its point out to her left, the free hand on the knee beside it;
      // crouching: the sabre held low behind her, flat, the free hand's fingers to the ground before her
      const lowP = cs.kneel ? V.add(kneeL, Q.rot(P0, [-0.06 * H, 0.05 * H, 0.03 * H])) : at(B, 'chest', V.mul([-0.2, -0.22, -0.06], H));
      // (in the hips' frame: the chest pitches far forward in the crouch, and its 'back and down' points up)
      const lowA = cs.kneel ? Q.rot(P0, V.norm([1, 0.05, 0.25])) : Q.rot(P0, V.norm([-0.45, -0.3, -0.85]));
      const R0 = B.world('prop_R'), aR = Q.rot(R0.q, [0, 0, 1]);
      armIK(B, 'R', V.lerp(R0.p, lowP, kh), V.norm(V.lerp(aR, lowA, kh)), Q.rot(C, [-0.8, -0.5, -0.4]), { free: false });
      const L0 = B.world('prop_L').p, lowL = cs.kneel ? V.add(kneeL, Q.rot(P0, [0.03 * H, 0.06 * H, 0.0])) : V.add([0, 0.055 * H, 0], Q.rot(P0, [0.06 * H, 0, 0.2 * H]));
      armIK(B, 'L', V.lerp(L0, lowL, kh), Q.rot(C, [0.1, 0.3, 1]), Q.rot(C, [0.8, -0.6, -0.2]));
    }
    B.set('prop_L'); B.set('prop_R');
    // the head in sharp stops, like a cat; on the blade while it is raised; in the crouch the slow scan
    const steps = [[0, 0], [0.1, 0], [0.11, 0.5], [0.24, 0.5], [0.25, -0.2], [0.42, -0.2], [0.43, -0.6], [0.55, -0.6], [0.56, 0.2], [0.7, 0.2], [0.71, 0.65], [0.84, 0.65], [0.85, 0], [1, 0]];
    const calm = 1 - smooth(k * 3);
    headLook(B, keys(u, steps) * (1 - lift) * calm - 0.15 * lift + lk * 64 * D, 4 * D - rise * 4 * D - lift * 6 * D + cs.lookP, 0, 0.6);
  },
  carry(B, p, G) {
    gaitTorso(B, p, G, { yawK: 0.5, lean: 10 * D });
    freeArms(B, p, G, 1.1, { skip: { R: 1 } });
    // the sabre trails low behind her right hip, the hand swinging a little with the stride
    const sw = Math.cos(TAU * (G.ph - 0.04));
    sabreHand(B, p, [SABRE_LOW.p[0], SABRE_LOW.p[1] + 0.02, SABRE_LOW.p[2] - 0.04 - 0.035 * sw], [-0.55, -0.55, -0.62]);
    B.set('prop_L'); B.set('prop_R');
  },
  clips: {
    blink(B, p, u, t) {
      const H = p.h, g = keys(u, [[0, 0], [0.4, 1], [0.6, 1.1], [0.75, -0.3], [1, 0]]);
      bladeBody(B, p, { base: [0, -Math.max(0, g) * 0.03 * H, 0], crouch: Math.max(0, g) * 0.06, rise: Math.max(0, -g) * 0.8 });
      guardHands(B, p);
      headLook(B, 0, 10 * D * Math.max(0, g));
    },
  },
  clipInfo: { blink: { dur: 0.4, loop: false } },
  events(clip, u) { const n = clip.split(':')[0]; return n === 'blink' ? { dissolve: smooth(u / 0.4), form: smooth((u - 0.5) / 0.5) } : {}; },
  fey: true, feyProp: 'sabre',
};
// fey deaths: sag to the knees (and onto the grounded spear or staff), then fade into petals (events: fade). Take 2
// is the cloak death: struck, the body turns away from the blow and the free arm draws the cape round, down onto both
// knees and folded forward into a huddle under the cape, which is all that is left to fade
function feyDeath(B, p, t, v, set) {
  if (v === 2) return cloakDeath(B, p, t, set);
  const H = p.h, sag = smooth(t / 0.55), k = smoother(t / 0.5);
  kneelLower(B, p, k, { both: smooth((t - 0.2) / 0.4) * (v === 1 ? 1 : 0.8), pitch: sag * 8 * D });
  const slump = smooth((t - 0.3) / 0.5);
  B.set('spine', Q.mul(Q.x(sag * 14 * D + slump * 10 * D), Q.z(v === 2 ? slump * 8 * D : 0)));
  B.set('chest', Q.x(sag * 10 * D + slump * (v === 1 ? -20 : 12) * D));
  clav(B, 'L', -slump * 6 * D); clav(B, 'R', -slump * 6 * D);
  if (set.feyProp === 'spear' || set.feyProp === 'staff') {
    // a hand on the grounded haft, upright beside the knee
    const base = [-0.14 * H, 0, 0.16 * H], up = V.norm([0.05, 1, -0.1]);
    if (set.feyProp === 'spear') {
      const F = { p: V.add(base, V.mul(up, 0.4 * H / 0.7 * 0.7)), q: Q.fromTo([0, 0, 1], up) };
      B.setW('gun', F.q, F.p);
      armIK(B, 'R', V.add(base, V.mul(up, 0.42 * H)), up, Q.rot(B.world('chest').q, [-0.7, -1, -0.2]));
    } else staffAt(B, p, V.add(base, V.mul(up, 0.45 * H)), up);
    hang(B, p, 'L', -slump * 10 * D, { elbow: 20 * D });
  } else {
    hang(B, p, 'L', -sag * 5 * D, { elbow: 18 * D }); hang(B, p, 'R', -sag * 5 * D, { elbow: 18 * D });
  }
  if (set.feyProp === 'glaive') glaiveDrop(B, p, t);
  if (set.feyProp === 'sabre') {
    // (n-design) the sabre's hilt loosens in the hanging hand and its point comes to rest on the ground before her
    // (held as it was, it pointed down through the ground once she knelt)
    const W0 = B.world('prop_R') || B.set('prop_R'), len = 0.47 * propScale(p), sa = clamp((W0.p[1] - 0.02 * p.h) / len, 0, 0.95);
    const hz = V.norm([-0.35, 0, 1]), dir = [hz[0] * Math.sqrt(1 - sa * sa), -sa, hz[2] * Math.sqrt(1 - sa * sa)];
    const y = V.norm(V.sub([0, 1, 0], V.mul(dir, V.dot([0, 1, 0], dir)))), qt = Q.basis(V.cross(y, dir), y, dir);
    B.setW('prop_R', Q.slerp(W0.q, qt, smooth((t - 0.1) / 0.35)), W0.p);
  }
  headLook(B, v === 2 ? slump * 0.3 : 0, v === 1 ? -slump * 30 * D : sag * 30 * D, 0, 0.5);
}
// the glaive let go: from the guard's low hold it drops, the blade first, and lies on the ground before him (and the
// grip and the blade's point both on the ground, never under it)
function glaiveDrop(B, p, t) {
  const H = p.h, f = Math.pow(smooth((t - 0.06) / 0.5), 1.6), ps = propScale(p);
  const d0 = V.norm([0.1, -0.34, 1]), d1 = V.norm([0.3, 0, 1]), dir = V.norm(V.lerp(d0, d1, f));
  const g = [lerp(-0.1 * H, -0.16 * H, f), lerp(0.36 * H, 0.016 * H + 0.27 * ps * Math.max(0, -dir[1]) , f), lerp(0.06 * H, -0.02 * H, f)];
  B.setW('gun', glaiveFrame(dir, V.cross(LAT, dir)), g);
}
function cloakDeath(B, p, t, set) {
  const H = p.h, flinch = smooth(t / 0.18), k = smoother((t - 0.12) / 0.45), fold = smooth((t - 0.4) / 0.4);
  kneelLower(B, p, k, { both: smooth((t - 0.15) / 0.4), yaw: -25 * D * flinch, pitch: fold * 12 * D });
  // turned away from the blow (it comes from the front: the left side leads away), curled forward over the knees
  B.set('spine', Q.mul(Q.y(-22 * D * flinch), Q.x(-6 * D * flinch * (1 - k) + k * 14 * D + fold * 22 * D)));
  B.set('chest', Q.mul(Q.y(-18 * D * flinch), Q.mul(Q.x(k * 10 * D + fold * 18 * D), Q.z(-6 * D * flinch))));
  clav(B, 'L', 4 * D * flinch, 10 * D * fold); clav(B, 'R', 4 * D * flinch, 14 * D * flinch);
  const C = () => B.world('chest').q;
  // the free arm(s) across the chest, the hand at the far shoulder: drawing the cape round
  const wrap = (S, w) => {
    const s = S === 'L' ? 1 : -1, hang0 = at(B, 'clav_' + S, [s * 0.04 * H, -0.36 * H, 0.03 * H]), far = at(B, 'chest', [-s * 0.09 * H, 0.08 * H, 0.08 * H]);
    armIK(B, S, V.lerp(hang0, far, w), Q.rot(C(), [0, 1, 0.3]), Q.rot(C(), [s * 0.4, -1, -0.3]), { free: false });
  };
  if (set.feyProp === 'staff') {
    const base = [-0.14 * H, 0, 0.16 * H], up = V.norm([0.05, 1, -0.1]);
    staffAt(B, p, V.add(base, V.mul(up, 0.45 * H)), up);
    wrap('L', smooth((t - 0.05) / 0.3));
  } else if (set.feyProp === 'sabre') {
    // (n-design: the sabre stays in the right hand, which drops to her side; the left draws the cape round)
    wrap('L', smooth((t - 0.04) / 0.3));
    hang(B, p, 'R', -fold * 10 * D, { elbow: 20 * D + fold * 40 * D });
  } else {
    wrap('R', smooth((t - 0.04) / 0.3));
    hang(B, p, 'L', -fold * 10 * D, { elbow: 20 * D + fold * 40 * D });
    if (set.feyProp === 'spear') {
      // the spear let go: it stands a moment where it was grounded and topples away
      const fall = Math.pow(smooth((t - 0.1) / 0.6), 2) * 82 * D, up = Q.rot(Q.z(-fall), V.norm([0.05, 1, 0.1]));
      const F = { q: Q.fromTo([0, 0, 1], up) }; F.p = V.sub([-0.2 * H, 0, 0.12 * H], Q.rot(F.q, pp(p, PROPS.spear.butt)));
      B.setW('gun', F.q, F.p);
    }
    if (set.feyProp === 'glaive') glaiveDrop(B, p, t);
  }
  if (B.rest.prop_L) B.set('prop_L'); if (B.rest.prop_R && set.feyProp !== 'staff') B.set('prop_R');
  headLook(B, -0.5 * flinch, 10 * D * flinch + fold * 40 * D, 0, 0.5);
}
SETS.rocket = ROCKET; SETS.medic = MEDIC; SETS.flame = FLAME; SETS.engineer = ENGINEER; SETS.sniper = SNIPER;
SETS.bow = BOW; SETS.spear = SPEAR; SETS.glaive = GLAIVE; SETS.oracle = ORACLE; SETS.storm = STORM; SETS.weaver = ORACLE; SETS.blades = BLADES;


// ---------------------------------------------------------------- clips
// dur: seconds (for walk and run: one cycle at the preset's speed; for attack: the unit's cooldown); loop: whether it
// repeats seamlessly; ev: the phase at which the shot leaves or the blow lands (the engine aligns it to the sim's
// shot events: phase = ev + (now - shotTime) / dur); variants: separate takes picked by seed (bake each one apart:
// clip names `idle`, `idle:1`, `idle:2`; `death` picks `death:0..2`); sets: the action sets that have it (none: all).
export const CLIPS = {
  idle: { dur: 12, loop: true, variants: 3 },
  walk: { dur: 'stride', loop: true },
  run: { dur: 'stride', loop: true },
  jog: { dur: 'stride', loop: true },
  turn_l: { dur: 0.9, loop: true },
  turn_r: { dur: 0.9, loop: true },
  ready: { dur: 4, loop: true },
  attack: { dur: 'cd', loop: true, ev: 0 },
  hit: { dur: 0.5, loop: false },
  death: { dur: 2.2, loop: false, variants: 3 },
};
const IDLE_DUR = [12, 8, 8];
export function clipInfo(clip, p) {
  p = preset(p);
  const set = SETS[p.set] || {}, name0 = clip.split(':')[0], name = (set.alias && set.alias[name0]) || name0;
  if (name === 'strike') {
    const a = clipInfo('attack', p), W = set.strike || [0, 1], span = W[1] - W[0];
    return { dur: a.dur * span, loop: false, name, ev: clamp(((a.ev || 0) - W[0]) / span), window: W };
  }
  let c = (set.clipInfo && set.clipInfo[name]) || CLIPS[name] || { dur: 1, loop: false };
  if (name === 'death' && set.fey && set.kneelDeath) c = { dur: 1.2, loop: false, variants: 3 };
  let dur = c.dur;
  // the idle's takes: one long (12 s) and two short fidgets (8 s), whole numbers of breaths (breath(): 4 s) so they loop
  if (name === 'idle' && c === CLIPS.idle) dur = IDLE_DUR[(+clip.split(':')[1] || 0) % IDLE_DUR.length];
  if (dur === 'stride') dur = name === 'walk' ? stride('walk', p) / (p.walkSpeed * (p.robe ? 0.8 : 1)) : name === 'jog' ? 1 / cadJog(p) : name === 'run_carry' ? 1 / (cadJog(p) * CARRY_K) : 1 / cadence(p);
  if (dur === 'cd') dur = set.attackDur ? set.attackDur(p) : p.cd;
  const ev = name === 'attack' && set.ev !== undefined ? set.ev : c.ev;
  return { ...c, dur, name, ev };
}

// ---------------------------------------------------------------- turning on the spot
// The body turns at a steady rate (the engine turns the root); each foot in turn lifts and is set down turned
// further, so a planted foot keeps its place on the ground. phase = angle turned / stride('turn_l').
// the bones a turn in place takes from its own stepping (turnLower); the rest stay as at rest
const LOWER = /^(root|pelvis|thigh_|shin_|foot_|toe_)/;
function turnLower(B, p, ph, dir, rest) {
  const d = p.dim, H = d.H, Th = PI / 2, duty = 0.62, w = d.hipX * 1.05, feet = {};
  for (const [S, s] of SIDES) {
    // the leading foot (on the side turned toward) steps first
    const u = fract(ph + (s * dir > 0 ? 0 : 0.5));
    const a0 = Th * duty / 2;
    let a, lift = 0;
    if (u < duty) a = a0 - Th * u;
    else { const k = (u - duty) / (1 - duty); a = lerp(a0 - Th * duty, a0, smoother(k)); lift = Math.sin(PI * k); }
    const ang = dir * a, R = Q.y(ang);
    const G = V.add(Q.rot(R, [s * w, 0, -d.hb - d.bb * 0.4]), [0, 0, 0.01 * H]);
    const f = footAt(p, G, lift * 10 * D, ang + s * 8 * D);
    f.ankle[1] += lift * 0.035 * H;
    feet[S] = f; f.lift = lift;
  }
  const yaw = 0, shift = Math.sin(TAU * ph) * 0.5 * dir;
  // (rest: the hips as the rest pose holds them, { q, p }: a turn from rest keeps their set and height, only swaying
  // over the stepping feet, so the body above them is the rest pose's)
  const pelQ = Q.mul(rest ? rest.q : Q.y(yaw), Q.z(-shift * 3 * D));
  const base = rest ? [rest.p[0] + shift * 0.02 * H, 0, rest.p[2]] : [shift * 0.02 * H, 0, 0.004 * H];
  const room = hipRoom(B, p, feet, pelQ, base, { L: 0.985, R: 0.985 });
  base[1] = Math.min(room.L, room.R) - p.crouch - 0.004 * H;
  if (rest) base[1] = Math.min(base[1] + p.crouch, rest.p[1]);
  B.set('root'); B.setW('pelvis', pelQ, base);
  for (const [S, s] of SIDES) legIK(B, S, feet[S].ankle, feet[S].q, feet[S].toe, legPole(p, feet[S].q));
  return { g: gaitParams('walk', p), ph, c: Math.cos(TAU * ph), sn: Math.sin(TAU * ph), yawP: 0, roll: 0, pitchP: 0, kind: 'walk', feet };
}

// ---------------------------------------------------------------- hit and death
function hitClip(B, p, u, t, set) {
  // the ready pose, struck: the chest knocked back, the head snapping, the knees giving and catching it. The feet stay
  // where the ready pose planted them: the pelvis moves and the legs are solved again under it.
  set.ready(B, p, 0, 0);
  const k = kick(t, 0.035, 0.13), k2 = kick(t - 0.08, 0.06, 0.16);
  const out = snapshot(B), feet = {};
  for (const S of ['L', 'R']) feet[S] = { a: B.world('foot_' + S).p, q: B.world('foot_' + S).q, tq: B.world('toe_' + S).q, pole: Q.rot(B.world('shin_' + S).q, [0, 0, 1]) };
  const B2 = Builder(B.S), P = B.world('pelvis');
  B2.set('root', out.root.q, out.root.t);
  B2.setW('pelvis', Q.mul(Q.x(-5 * D * k), P.q), V.add(P.p, [0, -0.03 * p.h * k2, -0.022 * p.h * k]));
  for (const S of ['L', 'R']) legIK(B2, S, feet[S].a, feet[S].q, feet[S].tq, feet[S].pole);
  const legs = snapshot(B2);
  for (const n of ['pelvis', 'thigh_L', 'shin_L', 'foot_L', 'toe_L', 'thigh_R', 'shin_R', 'foot_R', 'toe_R']) out[n] = legs[n];
  // the blow (from the front, where the enemy is) snaps the body away from it: the chest back and twisted, the
  // struck (left, leading) shoulder thrown back, the head whipped back and aside, then the body gathers itself
  out.spine.q = Q.mul(Q.x(-10 * D * k), out.spine.q);
  out.chest.q = Q.mul(Q.mul(Q.x(-15 * D * k), Q.mul(Q.y(-16 * D * k), Q.z(7 * D * k))), out.chest.q);
  if (out.clav_L) out.clav_L.q = Q.mul(Q.y(14 * D * k), out.clav_L.q);
  out.head.q = Q.mul(Q.mul(Q.x(-26 * D * k + 8 * D * k2), Q.y(-14 * D * k)), out.head.q);
  out.neck.q = Q.mul(Q.x(-10 * D * k), out.neck.q);
  return out;
}

// Deaths, built from key poses on a body that falls under gravity (1 tile = 2.5 m, so g = 3.9 tiles/s^2):
//  0 crumple: the knees go, he drops onto them, then folds forward onto his front and side;
//  1 spun: hit high on the right, spun round to the right, a stagger, down onto his front ([court6] 30 Dec: the right
//    hip straight and the left arm flung past the head at the end: flexed, they pointed into the ground under the prone
//    body and the ground clamp held the whole figure up at a third of its height);
//  2 stagger: hit in the body, he doubles over and staggers back, the right knee goes to the ground, he kneels a moment
//    with a hand to the wound while the rifle slips from the other, then topples forward onto his front.
// Channels: pelvis position (x, y, z in H), pelvis yaw / pitch / roll, spine and chest pitch / yaw / roll, head
// pitch / yaw / roll, each leg's hip flex / abduct / twist, knee, ankle; each arm's flex / abduct / twist, elbow;
// degrees except positions. The figure is lifted wherever any part would go under the ground.
const DEATHS = [
  { dur: 2.2, plant: 0.32, drop: [0.5, 0.75, [0.02, 0.015, 0.28], [90, 0, 80]], keys: {
    py: [[0, 0.5], [0.12, 0.49], [0.3, 0.38], [0.5, 0.27], [0.62, 0.26], [0.9, 0.2], [1.1, 0.1], [1.25, 0.075], [1.35, 0.08], [1.5, 0.075]],
    pz: [[0, 0], [0.3, 0.01], [0.5, 0.04], [0.9, 0.14], [1.15, 0.33], [1.35, 0.36]],
    px: [[0, 0], [0.5, 0.0], [1.15, 0.06], [1.4, 0.07]],
    pyaw: [[0, -10], [0.5, -5], [1.2, 20], [1.6, 22]],
    ppitch: [[0, 0], [0.12, 8], [0.5, 15], [0.9, 40], [1.15, 82], [1.3, 90], [1.45, 88]],
    proll: [[0, 0], [0.5, -4], [1.15, -38], [1.35, -45]],
    spitch: [[0, 0], [0.1, 18], [0.5, 22], [0.9, 18], [1.15, 4], [1.35, 0]], syaw: [[0, 0], [1.2, 10]], sroll: [[0, 0], [1.2, -10]],
    cpitch: [[0, 0], [0.1, 14], [0.5, 20], [1.0, 10], [1.25, -5], [1.4, 0]], cyaw: [[0, 0], [1.2, 8]], croll: [[0, 0], [1.2, -8]],
    hpitch: [[0, 0], [0.12, 25], [0.5, 30], [1.15, 10], [1.25, -25], [1.4, -15]], hyaw: [[0, 0], [1.1, 0], [1.3, -55], [1.5, -60]], hroll: [[0, 0], [1.3, -20]],
    lLflex: [[0, 5], [0.3, 40], [0.5, 75], [0.9, 50], [1.2, 12], [1.45, 6]], lLabd: [[0, 4], [1.2, 6]], lLtw: [[0, 0], [1.2, 10]], lLknee: [[0, 8], [0.3, 70], [0.5, 125], [0.9, 110], [1.2, 25], [1.45, 10]], lLank: [[0, 0], [0.5, 30], [1.2, 40]],
    lRflex: [[0, 5], [0.3, 35], [0.5, 70], [0.9, 40], [1.2, 8], [1.45, 4]], lRabd: [[0, 4], [1.2, 3]], lRtw: [[0, 0], [1.2, -5]], lRknee: [[0, 8], [0.3, 70], [0.5, 125], [0.9, 100], [1.2, 15], [1.45, 5]], lRank: [[0, 0], [0.5, 30], [1.2, 45]],
    aLflex: [[0, 20], [0.4, 5], [0.9, 30], [1.1, 70], [1.35, 140], [1.5, 150]], aLabd: [[0, 10], [0.9, 25], [1.35, 35]], aLtw: [[0, 0], [1.2, 20]], aLel: [[0, 40], [0.4, 25], [1.1, 60], [1.35, 35], [1.5, 30]],
    aRflex: [[0, 20], [0.4, -5], [0.9, 20], [1.1, 15], [1.35, -5], [1.5, -10]], aRabd: [[0, 10], [1.2, 15], [1.45, 20]], aRtw: [[0, 0], [1.2, -10]], aRel: [[0, 40], [0.4, 20], [1.2, 30], [1.4, 20]],
  } },
  { dur: 2.2, plant: 0.45, drop: [0.25, 0.55, [-0.12, 0.015, 0.18], [90, 40, -90]], keys: {
    py: [[0, 0.5], [0.15, 0.49], [0.45, 0.45], [0.7, 0.36], [0.95, 0.2], [1.12, 0.09], [1.22, 0.075], [1.32, 0.085], [1.45, 0.075]],
    pz: [[0, 0], [0.45, 0.02], [0.9, 0.18], [1.12, 0.36], [1.3, 0.4]],
    px: [[0, 0], [0.45, -0.03], [1.12, -0.12], [1.3, -0.13]],
    pyaw: [[0, -10], [0.2, -50], [0.45, -95], [0.8, -130], [1.12, -150], [1.3, -152]],
    ppitch: [[0, 0], [0.3, 5], [0.7, 25], [0.95, 55], [1.12, 85], [1.25, 92], [1.4, 89]],
    proll: [[0, 0], [0.5, 8], [1.12, 15], [1.3, 12]],
    spitch: [[0, 0], [0.3, 10], [0.7, 20], [1.1, 5], [1.3, 0]], syaw: [[0, 0], [0.1, -25], [0.35, -20], [0.7, 0], [1.2, 5]], sroll: [[0, 0], [0.3, 10], [1.2, 5]],
    cpitch: [[0, 0], [0.1, -8], [0.4, 10], [1.0, 10], [1.2, -4], [1.4, 0]], cyaw: [[0, 0], [0.1, -25], [0.4, -15], [1.0, 0]], croll: [[0, 0], [0.1, 15], [0.5, 8], [1.2, 0]],
    hpitch: [[0, 0], [0.1, -20], [0.4, 15], [1.0, 20], [1.15, -30], [1.35, -20]], hyaw: [[0, 0], [0.1, -20], [0.5, 0], [1.15, 50], [1.4, 60]], hroll: [[0, 0], [0.4, 10], [1.2, 15]],
    lLflex: [[0, 5], [0.3, 25], [0.55, 10], [0.9, 30], [1.15, 0], [1.4, -5]], lLabd: [[0, 4], [0.5, 10], [1.2, 12]], lLtw: [[0, 0], [1.2, 5]], lLknee: [[0, 8], [0.3, 40], [0.55, 20], [0.9, 50], [1.2, 10], [1.4, 15]], lLank: [[0, 0], [1.2, 35]],
    lRflex: [[0, 5], [0.3, 0], [0.6, 40], [0.9, 50], [1.15, 18], [1.4, 0]], lRabd: [[0, 4], [1.2, 15]], lRtw: [[0, 0], [1.2, 20]], lRknee: [[0, 8], [0.3, 20], [0.6, 70], [0.9, 80], [1.2, 55], [1.4, 45]], lRank: [[0, 0], [1.2, 40]],
    aLflex: [[0, 20], [0.15, 60], [0.5, 40], [0.9, 80], [1.12, 125], [1.4, 150]], aLabd: [[0, 10], [0.2, 40], [0.9, 30], [1.3, 25]], aLtw: [[0, 0], [1.2, 30]], aLel: [[0, 40], [0.2, 20], [0.9, 60], [1.15, 30], [1.4, 40]],
    aRflex: [[0, 20], [0.1, -30], [0.4, -10], [0.9, 20], [1.15, 10], [1.4, 0]], aRabd: [[0, 10], [0.1, 50], [0.5, 30], [1.2, 15]], aRtw: [[0, 0], [1.2, -20]], aRel: [[0, 40], [0.1, 10], [0.6, 40], [1.2, 20]],
  } },
  { dur: 2.4, plant: 0.3, drop: [0.62, 0.95, [0.1, 0.015, 0.3], [90, 25, 80]], keys: {
    py: [[0, 0.5], [0.12, 0.5], [0.3, 0.46], [0.55, 0.33], [0.68, 0.28], [0.85, 0.29], [1.05, 0.28], [1.3, 0.2], [1.5, 0.1], [1.62, 0.075], [1.72, 0.085], [1.85, 0.075]],
    pz: [[0, 0], [0.12, -0.04], [0.3, -0.06], [0.55, -0.04], [0.85, -0.03], [1.05, 0.0], [1.3, 0.12], [1.5, 0.3], [1.65, 0.38]],
    px: [[0, 0], [0.3, 0.01], [0.85, 0.02], [1.4, 0.06], [1.65, 0.07]],
    pyaw: [[0, -10], [0.12, -18], [0.4, -12], [0.85, -8], [1.4, 5], [1.7, 8]],
    ppitch: [[0, 0], [0.1, -6], [0.3, 6], [0.55, 14], [0.85, 12], [1.05, 18], [1.3, 45], [1.5, 78], [1.62, 90], [1.75, 87]],
    proll: [[0, 0], [0.3, 4], [0.85, 6], [1.3, 12], [1.6, 18]],
    spitch: [[0, 0], [0.08, -8], [0.25, 22], [0.55, 26], [0.85, 22], [1.1, 25], [1.45, 8], [1.65, 0]], syaw: [[0, 0], [0.1, 12], [0.5, 5], [1.2, 0]], sroll: [[0, 0], [0.6, 6], [1.3, 4]],
    cpitch: [[0, 0], [0.08, -12], [0.25, 18], [0.55, 22], [0.85, 20], [1.1, 22], [1.45, 4], [1.65, 0]], cyaw: [[0, 0], [0.1, 14], [0.5, 6], [1.2, 0]], croll: [[0, 0], [0.6, 5], [1.3, 0]],
    hpitch: [[0, 0], [0.08, -20], [0.25, 25], [0.6, 35], [0.9, 30], [1.1, 38], [1.45, 10], [1.6, -20], [1.75, -12]], hyaw: [[0, 0], [1.3, 0], [1.6, -50], [1.8, -55]], hroll: [[0, 0], [1.6, -15]],
    lLflex: [[0, 5], [0.15, 12], [0.35, 30], [0.6, 70], [0.85, 75], [1.1, 70], [1.35, 40], [1.6, 8], [1.8, 4]], lLabd: [[0, 4], [0.6, 8], [1.5, 10]], lLtw: [[0, 0], [1.4, 10]], lLknee: [[0, 8], [0.35, 40], [0.6, 85], [0.85, 90], [1.1, 92], [1.35, 70], [1.6, 20], [1.8, 15]], lLank: [[0, 0], [0.6, 15], [1.3, 25], [1.7, 40]],
    lRflex: [[0, 5], [0.15, -5], [0.35, 10], [0.6, 10], [0.85, 5], [1.1, 5], [1.4, 5], [1.7, 0]], lRabd: [[0, 4], [0.6, 4], [1.4, 6]], lRtw: [[0, 0], [1.4, -5]], lRknee: [[0, 8], [0.15, 25], [0.35, 60], [0.6, 105], [0.85, 110], [1.1, 110], [1.35, 70], [1.6, 15], [1.8, 10]], lRank: [[0, 0], [0.6, 30], [1.3, 40], [1.7, 45]],
    aLflex: [[0, 20], [0.1, 35], [0.3, 40], [0.6, 45], [0.9, 40], [1.2, 55], [1.45, 90], [1.65, 140], [1.85, 150]], aLabd: [[0, 10], [0.3, 15], [0.9, 12], [1.45, 25], [1.8, 30]], aLtw: [[0, 0], [0.3, 25], [1.2, 15], [1.6, 20]], aLel: [[0, 40], [0.1, 70], [0.3, 105], [0.9, 105], [1.2, 70], [1.5, 40], [1.8, 30]],
    aRflex: [[0, 20], [0.1, 5], [0.5, 0], [0.9, 5], [1.2, 30], [1.45, 25], [1.65, 5], [1.85, -5]], aRabd: [[0, 10], [0.3, 12], [1.2, 18], [1.6, 22]], aRtw: [[0, 0], [1.2, -10]], aRel: [[0, 40], [0.1, 25], [0.6, 20], [1.2, 40], [1.5, 30], [1.8, 20]],
  } },
];
// points that must stay above the ground in a death, with the body's thickness there (of H)
const SOLID = [['pelvis', [0, 0, 0], 0.07], ['spine', [0, 0, 0], 0.075], ['chest', [0, 0.06, 0], 0.08], ['neck', [0, 0.03, 0], 0.045], ['head', [0, 0.06, 0.01], 0.075],
  ['head', [0, 0.11, 0], 0.05], ['uarm_L', [0, 0, 0], 0.035], ['uarm_R', [0, 0, 0], 0.035], ['farm_L', [0, 0, 0], 0.03], ['farm_R', [0, 0, 0], 0.03],
  ['hand_L', [0, 0, 0], 0.022], ['hand_R', [0, 0, 0], 0.022], ['hand_L', [0, -0.08, 0], 0.015], ['hand_R', [0, -0.08, 0], 0.015],
  ['shin_L', [0, 0, 0], 0.035], ['shin_R', [0, 0, 0], 0.035], ['thigh_L', [0, -0.1, 0], 0.05], ['thigh_R', [0, -0.1, 0], 0.05],
  ['foot_L', [0, -0.03, -0.04], 0.012], ['foot_R', [0, -0.03, -0.04], 0.012], ['toe_L', [0, -0.006, 0.04], 0.008], ['toe_R', [0, -0.006, 0.04], 0.008]];
function deathClip(B, p, t, v, set, o) {
  const Dk = DEATHS[v % DEATHS.length], K = Dk.keys, H = p.h, k = (n) => keys(t, K[n]);
  const r = (n) => k(n) * D;
  // the body from its key poses
  const body = () => {
    B.set('root');
    B.setW('pelvis', Q.ypr(r('pyaw'), r('ppitch'), r('proll')), [k('px') * H, k('py') * H * (p.dim.hipY / (0.52 * H)), k('pz') * H]);
    B.set('spine', Q.ypr(r('syaw'), r('spitch'), r('sroll')));
    B.set('chest', Q.ypr(r('cyaw'), r('cpitch'), r('croll')));
    clav(B, 'L'); clav(B, 'R');
    B.set('neck', Q.ypr(r('hyaw') * 0.4, r('hpitch') * 0.4, r('hroll') * 0.4));
    B.set('head', Q.ypr(r('hyaw') * 0.6, r('hpitch') * 0.6, r('hroll') * 0.6));
    for (const [S, s] of SIDES) {
      armFK(B, S, r('a' + S + 'flex'), r('a' + S + 'abd'), r('a' + S + 'tw'), r('a' + S + 'el'), 10 * D, -10 * D);
    }
  };
  const legsFK = () => {
    for (const [S, s] of SIDES) {
      B.set('thigh_' + S, Q.mul(Q.z(s * r('l' + S + 'abd')), Q.mul(Q.x(-r('l' + S + 'flex')), Q.y(s * r('l' + S + 'tw')))));
      B.set('shin_' + S, Q.x(r('l' + S + 'knee')));
      B.set('foot_' + S, Q.x(r('l' + S + 'ank')));
      B.set('toe_' + S);
    }
  };
  body(); legsFK();
  let out = snapshot(B);
  // early on the feet are still planted where he stood: the legs by IK to them, handing over to the key poses
  const wPlant = 1 - smooth((t - Dk.plant) / 0.25);
  if (wPlant > 0) {
    const B2 = Builder(B.S);
    const s0 = set.ready(B2, p, 0, 0);
    const feet = {}; for (const [S] of SIDES) feet[S] = { p: B2.world('foot_' + S).p, q: B2.world('foot_' + S).q, toe: B2.world('toe_' + S).q };
    const ready = snapshot(B2);
    const B3 = Builder(B.S); B3.L = B3.L;
    // the key-posed body with its legs reaching for the planted feet
    Object.assign(B, B3); body();
    for (const [S, s] of SIDES) legIK(B, S, feet[S].p, feet[S].q, feet[S].toe, legPole(p, Q.y(s * 0.4)));
    const planted = snapshot(B);
    out = blendPose(planted, out, 1 - wPlant);
    // and the first instant is the ready pose itself (the arms let go of the weapon)
    out = blendPose(ready, out, smooth(t / 0.22));
  }
  // the dropped weapon falls and lands
  out = applyPose(B.S, out);
  if (set.drop) dropProp(B, p, t, Dk.drop, set, out);
  // ([court6] the fey's weapon from the hand that held it: the glaive or spear on its own bone, the bow in the left
  // hand, the sabre and the staff in the right)
  else if (set.fey) dropProp(B, p, t, Dk.drop, set, out, { glaive: 'gun', spear: 'gun', sabre: 'prop_R', staff: 'prop_R' }[set.feyProp] || 'prop_L');
  // keep every part above the ground
  const W = fk(B.S, out);
  let low = 0;
  for (const [n, v, rr] of SOLID) { const w = W[n]; if (!w) continue; const y = w.p[1] + Q.rot(w.q, V.mul(v, H))[1] - rr * H; low = Math.min(low, y); }
  out.root = { q: Q.id(), t: [0, -low, 0] };
  // ([storm1] a great mantle (a set with the fronts' chains, frontCloak) falls with him: its chains hang, give way to
  // his body and lie on the ground, back and fronts, instead of keeping to his chest as he goes down on them)
  if (B.rest.cloakF_L1) {
    for (const b of B.S.bones) { const l = out[b.name]; if (l) B.set(b.name, l.q, l.t); }
    cloth(B, p, clothCtx(B, null, t, null));
    deadMantle(B, p);
    for (const ch of CHAINS) for (const n of ch) if (B.rest[n] && B.L[n]) out[n] = { q: B.L[n].q.slice(), t: B.L[n].t.slice() };
  }
  return out;
}
// [storm3] (the Stormcaller's deaths: his mantle's cloth went under the ground, the fronts' last links most, a front
// stood up beside him at the end, and the two halves of the back, each laid on the ground its own way, splayed apart
// and tore the hem between them, 4.2 times its length) A great mantle comes to rest as one spread of cloth: a link of
// the back or of the fronts that reaches the ground is laid along it, the back's two halves on one heading (the mean of
// theirs, link by link, so the hem between them keeps its width), the fronts falling open to either side of him. How
// high the line of a link lies depends on which way the cloth faces: each part of the mantle stands off its chain's
// line toward its outside (the back behind the chain, the fronts before theirs, DEAD_MANTLE.off, H), so the line lies
// that much above the ground where the cloth is under it and on it where the cloth is above it.
const DEAD_MANTLE = { floor: 0.012, band: 0.06, open: 1.2, off: { cloak: 0.12, cloakF: 0.14 } };
function deadMantle(B, p) {
  const H = p.h, C = B.world('chest'), fwd = Q.rot(C.q, [0, 0, 1]);
  let sx = Q.rot(C.q, [1, 0, 0]); sx = [sx[0], 0, sx[2]]; sx = V.len(sx) > 1e-3 ? V.norm(sx) : [1, 0, 0];
  const flatOf = (v, alt) => { const f = [v[0], 0, v[2]]; return V.len(f) > 1e-3 ? V.norm(f) : alt; };
  const curDir = (n) => Q.rot(B.world(n).q, V.norm(V.sub(B.rest[n].b.tail, B.rest[n].b.head)));
  for (let i = 0; i < 3; i++) for (const kind of ['cloak', 'cloakF']) {
    const pair = ['L', 'R'].map((S) => kind + '_' + S + (i + 1)).filter((n) => B.rest[n]);
    if (pair.length < 2) continue;
    // (the outside's way: behind the back for the back's cloth, before the chest for the fronts'; where it points down,
    // the cloth hangs under the line by the stand-off)
    const outY = (kind === 'cloak' ? -fwd[1] : fwd[1]), floor = (DEAD_MANTLE.floor + DEAD_MANTLE.off[kind] * Math.max(0, -outY)) * H;
    const dirs = pair.map(curDir), base = kind === 'cloak' ? ['cloak_L1', 'cloak_R1'].map(curDir) : dirs, mean = flatOf(V.add(flatOf(base[0], [0, 0, -1]), flatOf(base[1], [0, 0, -1])), [0, 0, -1]);
    pair.forEach((n, j) => {
      const r = B.rest[n], hp = B.headAt(n), L = V.len(V.sub(r.b.tail, r.b.head)), d0 = dirs[j], side = n.includes('_L') ? 1 : -1;
      // (the back's first links, on his back or his face, share one heading and keep their own slope: apart, the middle
      // of the back and the hood on it, weighed half to each, were torn between them)
      if (kind === 'cloak' && i === 0) {
        const gl = smooth((0.8 - Q.rot(C.q, [0, 1, 0])[1]) / 0.5), dir = V.norm(V.add(V.mul(mean, Math.hypot(d0[0], d0[2])), [0, d0[1], 0]));
        if (gl > 0) B.setW(n, Q.mul(Q.fromTo(d0, V.norm(V.lerp(d0, dir, gl))), B.world(n).q));
        return;
      }
      const g = 1 - smooth((hp[1] + d0[1] * L - floor) / (DEAD_MANTLE.band * H));
      if (g <= 0) return;
      const hd = kind === 'cloak' ? mean : flatOf(V.add(flatOf(d0, mean), V.mul(sx, side * DEAD_MANTLE.open)), mean);
      const y = clamp((floor - hp[1]) / L, -1, 1), lay = V.add(V.mul(hd, Math.sqrt(1 - y * y)), [0, y, 0]);
      let dir = V.norm(V.lerp(d0, lay, g));
      if (hp[1] + dir[1] * L < floor) dir = lay;
      B.setW(n, Q.mul(Q.fromTo(d0, dir), B.world(n).q));
    });
  }
}
function dropProp(B, p, t, drop, set, out, bone = 'gun') {
  const [t0, t1, land, rot] = drop, H = p.h;
  if (!out[bone]) return;
  // where the gun was in the ready pose at t0, falling to the ground beside the body by t1
  const W = fk(B.S, out), g0 = W[bone];
  const k = clamp((t - t0) / (t1 - t0)), fall = k * k;
  const pw = t < t0 ? g0.p : V.lerp(g0.p, [land[0], land[1] + 0.0, land[2]], fall);
  const bounceY = t > t1 ? 0.01 * Math.exp(-(t - t1) * 12) * Math.abs(Math.sin((t - t1) * 30)) : 0;
  pw[1] += bounceY;
  const qEnd = Q.ypr(rot[1] * D, (rot[0] - 90) * D, rot[2] * D), qw = t < t0 ? g0.q : Q.slerp(g0.q, qEnd, smooth(k));
  // express in the parent's frame (the chest for the gun bone; [court6] the hand for a held prop)
  const C = W[B.S.bones[B.S.index[bone]].parent], off = B.rest[bone].off;
  out[bone] = { q: Q.mul(Q.conj(C.q), qw), t: V.sub(Q.rot(Q.conj(C.q), V.sub(pw, C.p)), off) };
}
// a pose's locals as plain data
function snapshot(B) { const o = {}; for (const n of Object.keys(B.L)) o[n] = { q: B.L[n].q.slice(), t: B.L[n].t.slice() }; return o; }
function blendPose(a, b, k) {
  const o = {};
  for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[n] || { q: Q.id(), t: [0, 0, 0] }, y = b[n] || { q: Q.id(), t: [0, 0, 0] };
    o[n] = { q: Q.slerp(x.q, y.q, k), t: V.lerp(x.t, y.t, k) };
  }
  return o;
}
// every bone present (identity for those a clip left alone)
function applyPose(S, out) { for (const b of S.bones) if (!out[b.name]) out[b.name] = { q: Q.id(), t: [0, 0, 0] }; return out; }

// ---------------------------------------------------------------- forward kinematics (for tools and engines on the CPU)
// world (model-space) position and rotation of every bone's head
export function fk(S, out) {
  const W = {};
  for (const b of S.bones) {
    const l = out[b.name] || { q: Q.id(), t: [0, 0, 0] }, par = b.parent ? W[b.parent] : { p: [0, 0, 0], q: Q.id() };
    const off = b.parent ? V.sub(b.head, S.bones[S.index[b.parent]].head) : b.head;
    W[b.name] = { p: V.add(par.p, Q.rot(par.q, V.add(off, l.t))), q: Q.mul(par.q, l.q) };
  }
  return W;
}
// the aim: turn the flagged bones by their shares of the yaw (about the model's up axis) and pitch (positive aims up),
// each at its own head, so children follow. Engines that bake clips do the same per instance in the vertex shader.
function applyAim(S, out, yaw, pitch) {
  if (!yaw && !pitch) return out;
  yaw = clamp(yaw, -AIM.limit.yaw, AIM.limit.yaw); pitch = clamp(pitch, -AIM.limit.pitch, AIM.limit.pitch);
  const order = ['spine', 'chest', 'neck', 'head'];
  for (const n of order) {
    const sy = AIM.yaw[n] || 0, sp = AIM.pitch[n] || 0;
    if (!sy && !sp) continue;
    const W = fk(S, out), par = W[S.bones[S.index[n]].parent];
    // the turn in model space: yaw about up, then pitch about the aimed sideways axis
    const R = Q.mul(Q.y(yaw * sy), Q.x(-pitch * sp));
    const loc = Q.mul(Q.mul(Q.conj(par.q), Q.mul(R, par.q)), out[n].q);
    out[n] = { q: loc, t: out[n].t };
  }
  return out;
}

// ---------------------------------------------------------------- the entry point
const skelCache = new Map();
function skelFor(p) { const key = JSON.stringify(p); let s = skelCache.get(key); if (!s) { s = skeleton(p); skelCache.set(key, s); } return s; }
// pose(clip, phase, p, o) -> { bone: { q, t } }: clip a name from CLIPS (or a set's own clip; `name:variant` for a
// variant), phase 0..1 through it, p a preset (name, unit kind or object), o: { seed (picks idle and death variants
// when the clip names none), aimYaw, aimPitch (radians) }.
export function pose(clip, phase, p, o = {}) {
  p = preset(p);
  if (clip.startsWith('via:')) return viaPose(clip.slice(4), p, o);
  if (clip.split(':')[0] === 'strike') return strikePose(phase, p, o);
  // per-call style options (how a rifle is carried on the run, how much the run bounds) override the preset's
  if (o.carry !== undefined || o.bound !== undefined || o.cadence !== undefined) {
    const x = { ...p, preset: p.name };
    if (o.carry !== undefined) x.carry = o.carry;
    if (o.bound !== undefined) x.bound = o.bound;
    if (o.cadence) x.cadK = (p.cadK || 1) * o.cadence / cadence(p);
    p = preset(x);
  }
  const S = skelFor(p), B = Builder(S), set = setOf(p);
  let [name, vs] = clip.split(':');
  if (set.alias && set.alias[name]) name = set.alias[name];
  const seed = idleSeed(o), v = vs !== undefined ? +vs : seed % 3;
  const info = clipInfo(name + ':' + v, p);           // (the idle's takes differ in length)
  const u = info.loop ? fract(phase) : clamp(phase), t = u * info.dur;
  let out = null, G = null, ck = null;
  const loco = set.locomotion && set.locomotion[name];
  if (name === 'walk' || name === 'run' || name === 'jog' || loco) {
    G = gaitLower(B, p, name === 'walk' ? 'walk' : 'run', u, name === 'jog' ? { ...o, jog: 1 } : loco && loco.gait ? { ...o, ...loco.gait } : o);
    if (loco) loco(B, p, G); else if (set.carry) set.carry(B, p, G); else { gaitTorso(B, p, G); freeArms(B, p, G); }
    packLag(B, p, G); skirts(B, p, G);
  } else if (name === 'turn_l' || name === 'turn_r') {
    const dir = name === 'turn_l' ? 1 : -1;
    // [fig14] A turn in place is played from rest (actors.js: a unit standing that turns to face), so the arms, the
    // weapon and the props stay as the rest pose holds them, and only the hips and the feet step round: the Rifleman
    // brought his rifle up to the port for every turn and grounded it again (the muzzle 0.43 off its place at rest),
    // the Archer's bow, the Thornspear's spear and the Marksman's rifle swung as far. The upper body is the first take
    // of the idle at its start, before any gesture; the turn's hips carry it, so hands and weapon move as one.
    // (set.turnCarry: a carry for the turn instead, as the rifle had: 'port')
    if (set.idle && !set.turnCarry) {
      set.idle(B, p, 0, 0, 0);
      const up = {}; for (const n in B.L) if (!LOWER.test(n)) up[n] = B.L[n];
      const pw = B.world('pelvis');
      G = turnLower(B, p, u, dir, { q: pw.q, p: pw.p });
      for (const b of S.bones) if (!LOWER.test(b.name) && (up[b.name] || B.L[b.name])) { const l = up[b.name] || B.L[b.name]; B.set(b.name, l.q, l.t); }
    } else {
      G = turnLower(B, p, u, dir);
      const pc = set.turnCarry ? preset({ ...p, preset: p.name, carry: set.turnCarry }) : p;
      if (set.carry) set.carry(B, pc, G); else { gaitTorso(B, p, G); freeArms(B, p, G, 0.3); }
    }
    // the turn is led by the eyes: the head is 25 deg into the turn, the chest 10, the hips follow with the feet
    B.set('spine', Q.mul(Q.y(dir * 4 * D), B.L.spine.q), B.L.spine.t);
    B.set('chest', Q.mul(Q.y(dir * 6 * D), B.L.chest.q), B.L.chest.t);
    for (const n of Object.keys(B.L)) if (n !== 'root' && n !== 'pelvis' && n !== 'spine' && n !== 'chest') B.set(n, B.L[n].q, B.L[n].t);
    const PW = B.world('pelvis').q, want = Q.mul(Q.y(dir * 25 * D), Q.x(4 * D));
    const hq = Q.mul(Q.y(Math.atan2(Q.rot(PW, [0, 0, 1])[0], Q.rot(PW, [0, 0, 1])[2])), want);
    B.setW('neck', Q.slerp(B.world('chest').q, hq, 0.5)); B.setW('head', hq);
    packLag(B, p, null); skirts(B, p, null);
  } else if (name === 'idle') {
    set.idle(B, p, u, t, v); packLag(B, p, null); skirts(B, p, null);
  } else if (name === 'ready') {
    set.ready(B, p, u, t); packLag(B, p, null); skirts(B, p, null);
  } else if (name === 'attack') {
    set.attack(B, p, u, t, info.dur); packLag(B, p, null); skirts(B, p, null, { drag: set.whip && set.whip('attack', u) ? 0.3 : 0 });
    if (set.whip && set.whip('attack', u)) ck = 'whip';
  } else if (name === 'hit') {
    if (set.hit) { set.hit(B, p, u, t); packLag(B, p, null); skirts(B, p, null); } else out = hitClip(B, p, u, t, set);
  } else if (name === 'death') {
    // ([court6] 30 Dec, the owner: "make sure court infantry actually falls to the ground in their death animations".
    // The fey sank to their knees and faded there. Now they fall as the Concord's do, struck, staggering, down and
    // settling on the ground, the weapon let go to lie beside them, and only then fade (events: fade). feyDeath, the
    // kneeling death, is kept for a set that asks for it with kneelDeath)
    if (set.fey && set.kneelDeath) { feyDeath(B, p, t, v, set); packLag(B, p, null); skirts(B, p, null); }
    else out = deathClip(B, p, t, v, set, o);
  } else if (set.clips && set.clips[name]) {
    set.clips[name](B, p, u, t, info.dur); packLag(B, p, null); skirts(B, p, null);
    if (set.whip && set.whip(name, u)) ck = 'whip';
  } else {
    set.ready(B, p, u, t); packLag(B, p, null); skirts(B, p, null);
  }
  if (!out) {
    // every bone the clip left alone gets its rest, parents first, so the cloth can see where its parents are
    for (const b of S.bones) if (!B.L[b.name] && b.name !== 'arrow') B.set(b.name);
    if (B.rest.arrow && !B.L.arrow) stowArrow(B, p);
    { const cx = clothCtx(B, G, t, ck); if (set.clothLag) cx.lag = set.clothLag(name, u, p); cloth(B, p, cx); }
    out = snapshot(B);
  }
  applyPose(S, out);
  return applyAim(S, out, o.aimYaw || 0, o.aimPitch || 0);
}
// [court7] 'via:<clip>@<phase>': the pose a change of clip passes through (actors.js blends the old clip into it over
// the first half of the change and it into the new clip over the second). The engine blends two clips by mixing their
// bones' model-space matrices, so a weapon moves on a straight line from where one clip holds it to where the other
// does, and that line can cut through a leg (the Archer's bow going from her side at rest to the run, the Thornspear's
// glaive from the ready into the run): through this pose the weapon goes round instead. The upper body is the named
// clip's at that phase (a pose that holds the weapon clear: the bow raised to the ready, the glaive lifted), the legs
// and hips the first idle's stance, so the figure stands square for the instant it passes through it.
const VIA_LEGS = /^(root|pelvis|thigh_|shin_|foot_|toe_|skirt)/;
function viaPose(spec, p, o) {
  const [c, ph] = spec.split('@'), A = pose(c, +ph || 0, p, { ...o, seed: 0 }), L = pose('idle:0', 0, p, { ...o, seed: 0 });
  for (const n in L) if (VIA_LEGS.test(n)) A[n] = L[n];
  return A;
}
// 'strike': one blow or shot from the ready pose back to it, for the engine's attack (MODELS.md: `attack.hit` lands
// on the shot and 'ready' is held for the rest of the cooldown). It is the set's attack loop over the window
// set.strike = [from, to] (phases of 'attack'; from may be below 0 to start before a blow at the loop's seam), whose
// ends the set's ready pose matches; the last 15% (and, where the blow comes later than phase 0, the first part of
// the wind-up) is eased onto the ready pose itself, so the clip leaves 'ready' and rejoins it without a jump.
export function strikePhase(phase, p) {
  const W = setOf(preset(p)).strike || [0, 1];
  return fract(W[0] + clamp(phase) * (W[1] - W[0]));
}
function strikePose(phase, p, o) {
  const f = clamp(phase), A = pose('attack', strikePhase(f, p), p, o), h = clipInfo('strike', p).ev;
  const kin = h > 0 ? smooth(f / Math.min(0.12, h * 0.6)) : 1, kout = smooth((1 - f) / 0.15), w = Math.min(kin, kout);
  if (w >= 1) return A;
  return blendPose(pose('ready', 0, p, o), A, w);
}
// the clips a preset has: the common ones and its set's own
// The locomotion, turning, hit and death clips every infantry model on this rig bakes, and how its own clip names map
// to the rig's: walk (the slow gait: formations, arriving) and jog (the double-time at the game's speed) blended by
// speed through meta.gaits; turn_l / turn_r led by the head; hit; three idles and three deaths (picked by seed).
// `dist` is in the model's own tiles; the engine multiplies it by the draw scale. o.fps: idle frames a second.
// [concord6] A pose a model authors itself with the solver's tools (the Siege Mortar's crewman, who sits, stands and
// loads where no clip set goes): fn(B, T) sets bones parents first (T: { Q, V, armIK, legIK }); every bone it leaves
// alone gets its rest. Returns what pose() returns.
export function compose(p, fn) {
  p = preset(p); const S = skelFor(p), B = Builder(S);
  fn(B, { Q, V, armIK, legIK });
  for (const b of S.bones) if (!B.L[b.name]) B.set(b.name);
  return applyPose(S, snapshot(B));
}
// the presets models built their clips from (by the preset's name, or o.id), so tools can measure what is drawn: a
// one-skin figure's own proportions rather than the named preset's (dev/anim_humanoid.js --model)
export const MODEL_PRESETS = {}, MODEL_MAPS = {};
export function infantryClips(p, o = {}) {
  p = preset(p); MODEL_PRESETS[o.id || p.name] = p;
  const info = (c) => clipInfo(c, p), ds = drawScale(p), idleFps = o.idleFps || 6, deathFps = o.deathFps || 12, set = setOf(p);
  const clips = {
    // frame rates as low as the linear blend between baked frames allows (dev/anim_humanoid.js: bake error)
    idle: { dur: info('idle:0').dur, loop: true, fps: idleFps }, idle_v1: { dur: info('idle:1').dur, loop: true, fps: idleFps }, idle_v2: { dur: info('idle:2').dur, loop: true, fps: idleFps },
    walk: { dur: info('walk').dur, loop: true, frames: 16, dist: stride('walk', p) },
    jog: { dur: info('jog').dur, loop: true, frames: 14, dist: stride('jog', p) },
    turn_l: { dur: info('turn_l').dur, loop: true, fps: 15, turn: stride('turn_l', p) },
    turn_r: { dur: info('turn_r').dur, loop: true, fps: 15, turn: -stride('turn_r', p) },
    hit: { dur: info('hit').dur, loop: false, fps: 24 },
    death: { dur: info('death:0').dur, loop: false, fps: deathFps }, death_v1: { dur: info('death:1').dur, loop: false, fps: deathFps }, death_v2: { dur: info('death:2').dur, loop: false, fps: deathFps },
  };
  const d0 = o.death === undefined ? 2 : o.death;
  // the spun-round death (death:1) throws the arm off the weapon in its first 0.2 s: 20 frames a second for it, or the
  // blend between baked frames cuts the arm's arc short by a sixth of the height
  for (const [n, i] of [['death', d0], ['death_v1', (d0 + 1) % 3], ['death_v2', (d0 + 2) % 3]]) if (i === 1 && !set.fey) clips[n].fps = Math.max(clips[n].fps, 20);
  const map = { idle: 'idle:0', idle_v1: 'idle:1', idle_v2: 'idle:2', walk: 'walk', jog: 'jog', turn_l: 'turn_l', turn_r: 'turn_r', hit: 'hit',
    death: 'death:' + d0, death_v1: 'death:' + ((d0 + 1) % 3), death_v2: 'death:' + ((d0 + 2) % 3) };
  // the gaits by the game's speed (tiles/s on the ground, so the walk's own speed times the draw scale)
  const gaits = [{ clip: 'walk', speed: p.walkSpeed * ds }, { clip: 'jog', speed: p.speed }];
  // fewer deaths (o.deaths: 2 or 1) for a kind whose own clips already make a large bake
  for (let n = 3; n > (o.deaths || 3); n--) { delete clips['death_v' + (n - 1)]; delete map['death_v' + (n - 1)]; }
  // o.strike: the attack as the engine plays it with a held aim, 'attack' baked from 'strike' with its blow at `hit`, and
  // 'ready' (o.strike: { fps, readyFps })
  if (o.strike) {
    const si = info('strike');
    clips.attack = { dur: si.dur, loop: false, fps: o.strike.fps || 30, hit: si.ev };
    clips.ready = { dur: info('ready').dur, loop: true, fps: o.strike.readyFps || 6 };
    map.attack = 'strike'; map.ready = 'ready';
  }
  // [court7] o.via: '<rig clip>@<phase>', the pose a change of clip passes through (viaPose; actors.js uses a model's
  // 'via' clip when it has one)
  if (o.via) { clips.via = { dur: 1, loop: false, frames: 2 }; map.via = 'via:' + o.via; }
  MODEL_MAPS[o.id || p.name] = map;
  return { clips, map, gaits, ds };
}
export function clipsFor(p) {
  p = preset(p); const set = setOf(p);
  return ['idle', 'walk', 'jog', 'run', 'turn_l', 'turn_r', 'ready', 'attack', ...(set.strike ? ['strike'] : []), 'hit', 'death', ...Object.keys(set.locomotion || {}), ...Object.keys(set.clips || {})];
}
// what a clip shows besides bones, for effects and props: flags the engine reads per instance (not baked). Fey deaths
// give `fade` (0..1: the body dissolving into petals and motes, no corpse).
export function events(clip, phase, p) {
  p = preset(p); const set = setOf(p);
  if (clip.split(':')[0] === 'strike') { phase = strikePhase(phase, p); clip = 'attack'; }
  const name = clip.split(':')[0];
  const e = set.events ? set.events(clip, phase, p) : {};
  // ([court6] fallen first: the fade from 1.45 s, when the body has settled on the ground, to 2.15 s)
  if (name === 'death' && set.fey) e.fade = set.kneelDeath ? smooth((phase * 1.2 - 0.55) / 0.6) : smooth((phase * 2.2 - 1.45) / 0.7);
  return e;
}
// the largest distance of each hand from its grip, for the checks: L the off hand on a two-handed weapon's fore-grip
// (or anywhere on a slide range), R the main hand; measured from a posed skeleton's world transforms
export function gripError(clip, phase, p, out, W) {
  p = preset(p); const set = setOf(p);
  if (clip.split(':')[0] === 'strike') { phase = strikePhase(phase, p); clip = 'attack'; }
  const name = clip.split(':')[0];
  const two = { rifle: 'rifle', rocket: 'launcher', flame: 'lance', sniper: 'longgun', spear: 'spear', glaive: 'glaive' }[p.set];
  if (!two || name === 'death' || name === 'hit') return null;
  const S = skelFor(p);
  W = W || fk(S, out);
  const G = W.gun, P = PROPS[two], d = p.dim, res = {};
  // which hands are meant to be on it: the sets that let go of it say so
  // (a turn in place holds it as at rest: pose(), [fig14])
  const on = set.onGun ? set.onGun(/^turn/.test(name) && set.idle && !set.turnCarry ? 'idle' : name, phase, p) : { L: true, R: true };
  for (const [Sd, s] of SIDES) {
    if (!on[Sd] || !P.grips[Sd]) continue;
    const palm = W['prop_' + Sd].p;
    const gp = P.grips[Sd];
    let best = 1e9;
    const zs = gp.slide ? [gp.slide[0], gp.slide[1]] : [gp.p[2], gp.p[2]];
    for (let i = 0; i <= 20; i++) { const z = lerp(zs[0], zs[1], i / 20) * propScale(p), g = V.add(G.p, Q.rot(G.q, [gp.p[0] * propScale(p), gp.p[1] * propScale(p), z])); best = Math.min(best, V.dist(palm, g)); }
    res[Sd] = best;
  }
  return res;
}
// for tools: the solver's own checks of the last weapon hold (palm-to-grip distances), and a few internals
export const _internal = { Builder, Q, V, keys, holdGun, PROPS, SETS, setOf, gaitParams, fk, preset, skelFor };
