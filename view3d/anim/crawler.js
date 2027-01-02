// Many-legged walkers for the 3D view: the Clockwork Spider, the Clockwork Mite, the Cinder Colossus (Concord) and
// the Thornweaver (Court), plus the Sprig, which has no legs at all and floats. Plain data and pure functions with
// the same contract as winged.js (read its header): skeleton(p), CLIPS, stride(clip, p), pose(clip, phase, p, o),
// PRESETS, clipDur, fk. o: { seed, speed (1 = the preset's), look (yaw of the head / snout), aim (the Colossus's
// Bombard, radians) }.
//
// How the legs work. Each foot has a home on a ring round the body. Walking, a foot is planted at a point on the
// ground and stays there while the body passes over it (it moves back through the body's frame at exactly the
// travelling speed: no skating), then lifts, swings forward past its home and is set down again. Legs are solved by
// inverse kinematics to those points: a two-bone solve for the upper leg to an ankle point held at a fixed angle
// above the foot, the lower segments aimed down to the foot. Which feet move together is the gait:
//   tripod (insects, the six-legged automata): L1 R2 L3 against R1 L2 R3, three feet always down;
//   tetrapod (spiders): L1 R2 L3 R4 against R1 L2 R3 R4, each four a little out of step (a wave front to back);
//   trot (the four-legged Mite): diagonal pairs.
// The clockwork gaits are crisp: each foot lifts at once, travels on an eased curve and is put down hard, the body
// riding level with a small settle as each set of feet lands. The Thornweaver's is soft and deliberate: the lift and
// the swing rounded, each leg a little after the one in front, the body swaying slowly over its feet.
// Attack clips follow the oblique view's convention: phase 0 is the instant the blow lands (CLIPS[..].hit = 0); the
// wind-up is the end of the loop.
import { clamp, lerp, sst, ramp, fr, bump, win, hash, lnoise, keys, QI, qax, qmul, qm, qinv, qrot, qslerp, qangle, v3, R, poser, ik2, fk, TAU } from './winged.js';
export { fk, qangle, qslerp };
const PI = Math.PI;

// ---------------------------------------------------------------------------------------------------------------- legs
// a preset's legs: [{ name, side (+1 left), hip [x,y,z], joints [[x,y,z], ...] (knee .. foot), home foot }]. Bone
// names: <leg>_<a|b|c|d> from the hip outward (the sheets' names: leg_1_a ...). Numbering: 1 front left, 2 front
// right, 3 the next pair's left ... (odd left, even right)
function legRig(p) {
  const legs = [], n = p.legs.length;
  p.legs.forEach((L, i) => {
    for (const [S, s] of [['L', 1], ['R', -1]]) {
      const id = 'leg_' + (i * 2 + (s > 0 ? 1 : 2)), m = (q) => [q[0] * s, q[1], q[2]];
      legs.push({ id, s, pair: i, hip: m(L.hip), joints: L.joints.map(m), home: m(L.joints[L.joints.length - 1]) });
    }
  });
  void n;
  return legs;
}
const SEG = ['a', 'b', 'c', 'd'];
// diagnostics for the checks (how far a leg fell short of its foothold); not part of any pose
export const DIAG = { short: 0 };
function crawlerSkeleton(p) {
  const bones = [], B = (name, parent, head, tail) => bones.push({ name, parent, head, tail });
  const H = p.bodyH;
  B('root', null, [0, 0, 0], [0, 0.1, 0]);
  B('body', 'root', [0, H, 0], [0, H, p.bodyL * 0.4]);
  if (p.abdomen) {
    B('abdomen', 'body', [0, H + p.abdomen.dy, -p.abdomen.at], [0, H + p.abdomen.dy + 0.03, -p.abdomen.at - p.abdomen.len]);
    B('spin1', 'abdomen', [0, H + p.abdomen.dy - 0.02, -p.abdomen.at - p.abdomen.len], [0, H + p.abdomen.dy - 0.06, -p.abdomen.at - p.abdomen.len - 0.08]);
    B('spin2', 'spin1', [0, H + p.abdomen.dy - 0.06, -p.abdomen.at - p.abdomen.len - 0.08], [0, H + p.abdomen.dy - 0.12, -p.abdomen.at - p.abdomen.len - 0.16]);
    B('spin3', 'spin2', [0, H + p.abdomen.dy - 0.12, -p.abdomen.at - p.abdomen.len - 0.16], [0, H + p.abdomen.dy - 0.2, -p.abdomen.at - p.abdomen.len - 0.22]);
  }
  for (const [n, par, h, t] of p.extra || []) B(n, par, h, t);
  for (const L of legRig(p)) {
    let prev = L.hip, parent = 'body';
    L.joints.forEach((j, k) => { const name = L.id + '_' + SEG[k]; B(name, parent, prev, j); parent = name; prev = j; });
  }
  if (p.web) for (const [i, c] of [[1, 'leg_1'], [2, 'leg_2']]) {
    const tip = bones.find((b) => b.name === c + '_' + SEG[p.legs[0].joints.length - 1]).tail;
    B('web' + i, c + '_' + SEG[p.legs[0].joints.length - 1], tip, [tip[0] * 0.3, tip[1] - 0.06, tip[2] - 0.02]);
  }
  return { bones, rig: 'crawler' };
}
// the rest bend of each leg's upper two bones (for the IK's plane) and the pole its knee points to
function legInfo(p) {
  if (p._legs) return p._legs;
  return (p._legs = legRig(p).map((L) => {
    const kn = L.joints[0], an = L.joints[1], u0 = v3.sub(an, L.hip), v0 = v3.sub(kn, v3.add(L.hip, v3.mul(v3.norm(u0), v3.dot(v3.sub(kn, L.hip), v3.norm(u0)))));
    const lower = L.joints.slice(1);           // ankle onward: offsets from the foot, in the body frame at rest
    const foot = L.joints[L.joints.length - 1];
    return Object.assign(L, { n0: v3.norm(v3.cross(u0, v3.norm(v0))), pole: v3.norm(v0), lowOff: lower.map((q) => v3.sub(q, foot)) });
  }));
}
// put the legs on their footholds: feet = { id: [x, y, z] in the root's frame (y up from the ground), lift? }
function solveLegs(P, p, feet, o = {}) {
  const info = legInfo(p), bq = P.world('body').q, rootP = P.world('root').p;
  const yaw = (() => { const f = qrot(bq, [0, 0, 1]); return R.yawL(Math.atan2(f[0], f[2])); })();
  for (const L of info) {
    const F = feet[L.id]; if (!F) continue;
    const T = v3.add(rootP, [F[0], F[1], F[2]]), nb = L.joints.length;
    const curl = F[3] || 0, raise = F[4] || 0; // the lower leg tucks (0 at rest) while lifted or folded in death; raise
    // tilts it forward (a leg held up: the Thornweaver's forelegs with the web)
    // the lower joints at their rest offsets from the foot, turned with the body's heading and tucked by curl
    const tuck = (q) => qrot(qmul(yaw, qmul(qax(1, 0, 0, raise), qax(0, 0, 1, -L.s * curl))), q);
    const pts = L.lowOff.map((q) => v3.add(T, tuck(q)));
    const pole = qrot(bq, L.pole), n0 = L.n0;
    const r = ik2(P, L.id + '_a', L.id + '_b', pts[0], pole, n0);
    if (r.short > DIAG.short) { DIAG.short = r.short; DIAG.leg = L.id; }
    for (let k = 2; k < nb; k++) P.aim(L.id + '_' + SEG[k], v3.sub(pts[k - 1], pts[k - 2]), qrot(bq, n0), n0);
  }
  void o;
}
// The gait: where each foot is at phase ph of the cycle. offs: each leg's phase offset; duty: the share of the
// cycle a foot is planted; style 'crisp' | 'soft'. Returns { feet, down: [...] how many feet are down }
function gait(p, ph, S, duty, style, offs, lift, skip) {
  const info = legInfo(p), feet = {}, sweep = S * duty;
  for (const L of info) {
    if (skip && skip(L)) continue;
    // (each foot sweeps round a point drawn in from its home toward its hip's line, so the front feet do not reach
    // past their legs' length at the front of the stroke, nor the hind feet at the back)
    const q = fr(ph - offs(L)), F = L.home.slice(); F[1] = Math.max(0, F[1]); F[2] -= (p.pull || 0) * (L.home[2] - L.hip[2]);
    if (q < duty) { F[2] += sweep * (0.5 - q / duty); F.push(0); }
    else {
      const u = (q - duty) / (1 - duty);
      // (as it lifts, the foot first carries on back with the ground for a moment, so it leaves the ground cleanly
      // instead of being dragged forward while still touching)
      const ext = -0.5 - (q - duty) / duty, peel = sst(u / 0.14);
      if (style === 'crisp') {
        // clockwork: up at once, across on an eased curve, down hard
        const z = sst(clamp((u - 0.06) / 0.82)), y = Math.min(1, Math.sin(PI * u) * 1.6);
        F[2] += sweep * lerp(ext, -0.5 + z, peel); F[1] += lift * y; F.push(0.25 * y);
      } else {
        const z = 0.5 - 0.5 * Math.cos(PI * u), y = Math.pow(Math.sin(PI * u), 0.9);
        F[2] += sweep * lerp(ext, -0.5 + z, peel); F[1] += lift * y; F.push(0.35 * y);
      }
    }
    feet[L.id] = F;
  }
  return feet;
}
const tripod = (L) => ((L.pair + (L.s > 0 ? 0 : 1)) % 2) * 0.5;
const tetrapod = (L) => ((L.pair + (L.s > 0 ? 0 : 1)) % 2) * 0.5 + 0.05 * L.pair;
const trot = (L) => ((L.pair + (L.s > 0 ? 0 : 1)) % 2) * 0.5;
const homeFeet = (p) => Object.fromEntries(legInfo(p).map((L) => [L.id, [L.home[0], Math.max(0, L.home[1]), L.home[2], 0]]));

// ---------------------------------------------------------------------------------------------------------------- clips
function crawlerPose(clip, ph, p, o) {
  const P = poser(p._skel || (p._skel = crawlerSkeleton(p))), seed = o.seed || 0, D = clipDur(clip, p);
  const st = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, feet: homeFeet(p), mand: 0, key: 0, wheel: 0, fly: 0, look: o.look || 0, abd: 0, abdY: 0, palp: 0, web: 0, extra: {} };
  const crisp = p.style === 'crisp', k = p.scale || 1;
  const walking = clip === 'walk' || clip === 'run';
  if (walking) {
    const S = stride(clip, p), duty = clip === 'run' ? p.runDuty : p.duty;
    const offs = p.gait === 'tetrapod' ? tetrapod : p.gait === 'trot' ? trot : tripod;
    // the Thornweaver walks on six with its forelegs up holding the web (sheet U7): pairs 2-4 as a tripod
    const skip = p.web ? (L) => L.pair === 0 : null;
    const offs2 = p.web ? (L) => ((L.pair + (L.s > 0 ? 1 : 0)) % 2) * 0.5 + 0.06 * L.pair : offs;
    Object.assign(st.feet, gait(p, ph, S, duty, p.style, offs2, p.lift * k, skip));
    // the body: crisp machines skim level with a small settle as each set of feet lands and a roll toward the
    // feet that are down; the spider sways slowly over its feet
    const sets = 2, u = fr(ph * sets), land = u;                       // time since the last set landed, in half-cycles
    if (crisp) {
      // the settle: a quick dip as the feet take the weight and a small rebound, done within half a step
      st.y = -p.settle * k * (bump(land, 0, 0.3) - 0.3 * bump(land, 0.3, 0.6)) + 0.004 * k * Math.sin(TAU * sets * ph);
      st.roll = p.rollAmp * Math.sin(TAU * ph); st.pitch = 0.015 * Math.sin(TAU * sets * ph + 1);
    } else {
      st.y = -0.008 * k * Math.cos(TAU * sets * ph); st.roll = p.rollAmp * Math.sin(TAU * ph - 0.6); st.yaw = 0.03 * Math.sin(TAU * ph);
      st.abd = 0.04 * Math.sin(TAU * sets * ph - 1); st.abdY = 0.06 * Math.sin(TAU * ph - 1.4);
    }
    st.wheel = ph * TAU * p.wheelPerCycle; st.fly = ph * TAU * 6; st.key = ph * TAU * 0.5;
    st.mand = 0.15 * bump(fr(ph * 2), 0.2, 0.6);
    if (p.web) { st.extra.foreUp = 1; st.web = 0.2; }
  } else if (clip === 'idle') {
    // a long idle (p.idleLen s): legs shifted one at a time (lifted and set down a hand's breadth away), the snout
    // sweeping in held glances, the mandibles twitching; a machine's idle is busy and small, the spider's slow
    const n = p.idleLen, t = ph * n, info = legInfo(p);
    const nl = Math.round(n / 1.6), seg = ph * nl, i = Math.floor(seg), u = seg - i;
    const g = (j) => (hash(seed + 21, ((j % nl) + nl) % nl) * 2 - 1);
    st.yaw = (crisp ? 0.25 : 0.12) * lerp(g(i - 1), g(i), sst(u / (crisp ? 0.12 : 0.4)));
    st.pitch = 0.05 * lnoise(seed + 3, ph, Math.round(n / 3)); st.y = 0.004 * k * Math.sin(ph * TAU * Math.round(n / (crisp ? 1.2 : 3)));
    // one leg at a time steps: which leg, when, and where it lands are seeded; it lands back home by the loop's end
    const steps = Math.round(n / (crisp ? 1.1 : 2.2));
    for (let s = 0; s < steps; s++) {
      const L = info[Math.floor(hash(seed + 30, s) * info.length)], t0 = (s + 0.2 * hash(seed + 31, s)) / steps * n, len = crisp ? 0.25 : 0.7;
      if (p.web && L.pair === 0) continue;
      const u2 = clamp((t - t0) / len);
      if (u2 > 0 && u2 < 1) { const F = st.feet[L.id]; F[1] += p.lift * k * 0.6 * Math.sin(PI * u2); F[3] = 0.2 * Math.sin(PI * u2); F[2] += 0.02 * k * Math.sin(PI * u2); }
    }
    st.mand = crisp ? 0.4 * Math.max(0, lnoise(seed + 5, ph, Math.round(n * 1.5))) : 0.15 * lnoise(seed + 5, ph, Math.round(n / 2));
    st.fly = ph * TAU * Math.round(n / 2); st.wheel = 0; st.key = Math.floor(t * 2) * 0.02;
    st.abd = 0.03 * Math.sin(ph * TAU * Math.round(n / 3)); st.palp = lnoise(seed + 7, ph, Math.round(n / 1.5));
    if (p.web) {
      // the Thornweaver at rest is an old thing breathing: a slow heave of the abdomen and the body over its six feet,
      // its weight shifting from side to side, the raised forelegs swaying with the web; twice a loop it tests the
      // web (the forelegs spread and rise, the body lifting a little, then lets it slacken), and the head follows
      // its held glances further than a machine's would (seeded, so a second idle differs)
      st.extra.foreUp = 1;
      const nb = Math.round(n / 4), heave = Math.sin(ph * TAU * nb);
      st.abd = 0.07 * heave + 0.03 * lnoise(seed + 9, ph, 5); st.y = 0.006 * k * heave;
      st.roll = 0.035 * lnoise(seed + 10, ph, Math.round(n / 4)); st.yaw *= 1.7; st.pitch += 0.02 * heave;
      let test = 0; for (const c of [0.18 + 0.1 * hash(seed + 11, 0), 0.62 + 0.1 * hash(seed + 11, 1)]) test = Math.max(test, keys(ph, [[c - 0.06, 0], [c, 1], [c + 0.08, 0.85], [c + 0.16, 0]]));
      st.web = 0.15 + 0.08 * lnoise(seed + 8, ph, 4) + 0.5 * test; st.rear = 0.45 * test; st.y += 0.012 * k * test; st.pitch += 0.05 * test;
      st.webSway = 0.8 * lnoise(seed + 12, ph, Math.round(n / 3)); st.palp = Math.max(st.palp, 0.8 * test);
    }
  } else if (clip === 'attack' || clip === 'cast' || clip === 'roots' || clip === 'blight') {
    attackState(clip, ph, p, o, st);
  } else if (clip === 'ward') {
    // the Colossus under the Siphon's ward (a 2 s loop): braced low on its legs, feet set wider, a slow heave with
    // the furnace pulse (the seams' glow is the model's, from events().ward)
    const b = 0.5 - 0.5 * Math.cos(ph * TAU);
    st.y = -(0.1 + 0.02 * b) * k; st.pitch = 0.008 * Math.sin(ph * TAU * 2); st.roll = 0.004 * Math.sin(ph * TAU);
    for (const id in st.feet) { const F = st.feet[id]; F[0] *= 1.06; }
  } else if (clip === 'hit') {
    const j = keys(ph, [[0, 0], [0.12, 1], [0.5, 0.4], [1, 0]]);
    st.y = -0.03 * k * j; st.pitch = 0.12 * j * (hash(seed, 1) < 0.5 ? 1 : -1); st.roll = 0.1 * j;
    for (const id in st.feet) st.feet[id][3] = 0.25 * j;
    st.mand = 0.6 * j;
  } else if (clip === 'windDown' || clip === 'death' || clip === 'drop') {
    endState(clip, ph, p, o, st);
  }
  // body
  // (the root stays on the ground at the unit's position; lunges move the body over planted feet)
  P.set('root', QI, [st.x, 0, 0]);
  P.set('body', qm(R.yawL(st.yaw + (st.bodyYaw || 0)), R.pitchUp(st.pitch), R.rollR(st.roll), st.bodyQ || QI), [0, st.y, st.z]);
  if (p.abdomen) { P.set('abdomen', qm(R.tailUp(st.abd), R.tailL(st.abdY))); for (let i = 1; i <= 3; i++) P.set('spin' + i, qm(R.tailUp(0.15 * Math.sin(ph * TAU * 2 - i) + (st.threadUp || (clip === 'death' ? 1.2 : 0)) / i), R.tailL(0.2 * Math.sin(ph * TAU - i * 0.8)))); }
  // the forelegs held up with the web (the Thornweaver): not on the ground, posed by turns
  if (st.extra.foreUp) foreLegsUp(p, st);
  solveLegs(P, p, st.feet);
  details(P, p, st, ph, clip, o);
  return P.out;
}
// the Thornweaver's forelegs raised and spread, a web strung between their tips (spread: 0 held .. 1 flung wide;
// rear: the body reared back). The tips are put by the same leg solver, at about 0.70 high in front of the head
function foreLegsUp(p, st) {
  const spread = st.web || 0, rear = st.rear || 0, k = p.scale || 1, sway = st.webSway || 0;
  // drive (Grasping Roots): the tips struck down into the ground ahead of the face, a little apart, the lower legs
  // pointing down into it
  const d = st.drive || 0;
  for (const s of [1, -1]) {
    const up = [s * (0.13 + 0.17 * spread) * k + sway * 0.03, (0.62 + 0.12 * rear) * k + st.y, (0.42 - 0.08 * rear) * k + st.z, 0.1 + 0.15 * spread, -1.0 - 0.3 * rear];
    const dn = [s * 0.13 * k, 0.08 * k, 0.36 * k + st.z, 0, 0.55];
    st.feet['leg_' + (s > 0 ? 1 : 2)] = up.map((v, i) => lerp(v, dn[i], d));
  }
}
function attackState(clip, ph, p, o, st) {
  const k = p.scale || 1, cast = clip !== 'attack';
  if (p.kind === 'colossus') {
    // the Great Bombard (cooldown 4.2; phase 0 the shell leaves): the citadel dips on its legs, the barrel recoils;
    // it lowers to the loading angle, the lift brings up a shell, the barrel rises to the firing angle and holds
    const s = ph * 4.2;
    st.y = -0.08 * keys(s, [[0, 0.2], [0.08, 1], [0.6, -0.15], [1.2, 0], [4.2, 0]]); st.pitch = 0.012 * keys(s, [[0, 0], [0.1, 1], [0.7, -0.3], [1.4, 0], [4.2, 0]]);
    st.extra.recoil = keys(s, [[0, 0], [0.06, 1], [0.8, 0.15], [1.2, 0], [4.2, 0]]);
    st.extra.elev = keys(s, [[0, 1], [0.8, 1], [1.8, 0], [2.8, 0], [4.2, 1]]);
    st.extra.lift = keys(s, [[0, 0], [1.8, 0], [2.4, 1], [2.8, 1], [3.2, 0], [4.2, 0]]);
    return;
  }
  if (p.web) {
    // Thornweaver: thorn (cooldown 1.5; phase 0 the web flares and the thorns fly), the web gathering before;
    // roots: rears up with the forelegs raised high (the web blazing), then strikes them down and drives them into
    // the ground ahead (the roots answer at CLIPS hit 0.5), holds them there and pulls them out (0.8 s); blight: crouches, abdomen up,
    // spores from the spinnerets (0.8 s)
    st.extra.foreUp = 1;
    if (clip === 'attack') {
      // thorn: big enough to read from the game camera. The gather is the anticipation: the body rears back and up
      // on its legs, the web drawn in to the chest and the abdomen curled under; at the release (phase 0) it throws
      // itself forward over its planted feet, the forelegs flung forward and wide and the abdomen kicking up behind,
      // overshoots, rocks back and settles by 0.45
      const rel = keys(ph, [[0, 1], [0.07, 0.9], [0.2, -0.18], [0.32, 0.06], [0.45, 0], [0.955, 0], [1, 1]]);
      const gat = keys(ph, [[0, 0], [0.5, 0], [0.86, 0.9], [0.95, 1], [1, 0]]), fl = Math.max(0, rel);
      st.web = 0.2 + 0.8 * fl - 0.15 * gat; st.extra.glow = Math.max(gat, fl); st.rear = 0.9 * gat - 0.6 * rel;
      st.pitch = 0.16 * gat - 0.1 * rel; st.z = (-0.05 * gat + 0.06 * rel) * k; st.y = (0.03 * gat - 0.02 * fl) * k;
      st.abd = -0.22 * gat + 0.28 * rel; st.threadUp = 0.6 * gat;
    } else if (clip === 'roots') {
      // (a planting, not a lunge: the tips go in just ahead of the fangs and the body sinks onto them; then a wrench
      // back and up tears them out)
      const r = keys(ph, [[0, 0], [0.36, 1], [0.44, 0.7], [0.5, 0], [1, 0]]), d = keys(ph, [[0, 0], [0.4, 0], [0.5, 1], [0.84, 1], [0.93, 0], [1, 0]]);
      const sink = keys(ph, [[0.46, 0], [0.54, 1], [0.62, 0.8], [0.84, 0.75], [0.92, 0], [1, 0]]), wrench = keys(ph, [[0.82, 0], [0.89, 1], [1, 0]]);
      st.rear = r + 0.35 * wrench; st.drive = d; st.web = 0.2 + 0.6 * r; st.pitch = 0.32 * r - 0.12 * sink + 0.15 * wrench;
      st.y = (0.06 * r - 0.09 * sink + 0.04 * wrench) * k; st.z = -0.04 * k * wrench; st.threadUp = 0.9 * sink + 1.1 * r + 0.6 * wrench;
      st.extra.glow = Math.max(r, d);
    } else {
      // Blight (0.8 s, the release at CLIPS hit 0.45): it gathers, drawing the web in to its chest, sinking low and
      // curling the abdomen under; then the abdomen snaps up and over, the spinnerets spraying the blight forward
      // (events().spores), the body thrown up on its legs and the forelegs flung wide; it settles back
      const gather = keys(ph, [[0, 0], [0.35, 1], [0.45, 0.9], [0.55, 0], [1, 0]]), rel = keys(ph, [[0, 0], [0.4, 0], [0.47, 1], [0.62, 0.7], [1, 0]]);
      st.y = (-0.07 * gather + 0.05 * rel) * k; st.abd = -0.35 * gather + 0.75 * rel; st.threadUp = 1.2 * gather; st.pitch = -0.1 * gather - 0.08 * rel;
      st.web = 0.05 + 0.85 * rel; st.rear = 0.25 * rel - 0.2 * gather; st.extra.spores = rel; st.extra.glow = 0.4 * gather + rel;
    }
    st.palp = 0.5 * Math.sin(ph * TAU * 2);
    return;
  }
  // the clockwork biters (phase 0 the bite lands). The read is the fore legs, not the body: from about 0.6 the body
  // sinks back on its hind legs and the fore pair rises high and cocks back (the anticipation), at 0.94 they strike
  // down together onto the ground ahead of the snout and the body springs a short way after them (p.lunge), the
  // mandibles snapping shut as the points land (phase 0); they stay driven in to 0.15, then pull out and the body
  // settles back, jaws opening, through 0.45
  const spring = keys(ph, [[0, 1], [0.15, 0.85], [0.45, 0], [0.62, -0.2], [0.9, -0.9], [0.95, -0.4], [1, 1]]);
  st.z = p.lunge * k * Math.max(0, spring) - 0.05 * k * Math.max(0, -spring);
  st.y = 0.012 * k * Math.max(0, spring) - 0.03 * k * Math.max(0, -spring);
  st.pitch = 0.1 * Math.max(0, spring) + 0.16 * Math.max(0, -spring);           // the head rises as it rears back
  st.mand = keys(ph, [[0, 0], [0.12, 0.05], [0.35, 0.8], [0.8, 1], [0.95, 1], [1, 0]]);
  const rise = keys(ph, [[0, 0], [0.15, 0], [0.32, 0.3], [0.5, 0.08], [0.62, 0.15], [0.85, 1], [0.93, 1.05], [1, 0]]);
  const reach = keys(ph, [[0, 1], [0.15, 1], [0.4, 0.15], [0.62, 0], [0.85, -0.3], [0.93, -0.2], [1, 1]]);
  for (const L of legInfo(p)) {
    const F = st.feet[L.id];
    if (L.pair !== 0) continue;
    F[1] += p.lift * k * 3.6 * rise; F[2] += 0.16 * k * reach + p.lunge * k * Math.max(0, spring) * 0.5;
    F[0] *= 1 - 0.18 * Math.max(0, reach); F[3] = 0.5 * rise;
  }
}
// winding down (the Mite's last seconds), dying, and the Mite's drop from the Aerostat
function endState(clip, ph, p, o, st) {
  const k = p.scale || 1, seed = o.seed || 0;
  if (clip === 'drop') {
    // dropped curled from the Aerostat's rack (o.dropH, the height it falls from): it tumbles, lands, bounces and
    // unfolds onto its legs
    const H = o.dropH === undefined ? 3.8 : o.dropH, land = 0.55, f = clamp(ph / land), u = clamp((ph - land) / (1 - land));
    st.y = ph < land ? H * (1 - f * f) : 0.05 * k * bump(u, 0, 0.3);
    st.bodyQ = ph < land ? qm(R.pitchUp(f * TAU * 1.5), R.rollR(f * 2)) : QI;
    const open = sst(ramp(u, 0.25, 0.9));
    // (curled: the feet drawn in under the shell and carried round with it as it tumbles, in the body's own frame;
    // they open out onto the ground after the landing)
    st.y += -p.bodyH * 0.5 * (1 - open);
    const centre = [0, p.bodyH + st.y, st.z];
    for (const L of legInfo(p)) {
      const F = st.feet[L.id], tucked = v3.add(centre, qrot(st.bodyQ, [L.home[0] * 0.45, -p.bodyH * 0.3, L.home[2] * 0.45]));
      for (let j = 0; j < 3; j++) F[j] = lerp(tucked[j], F[j], open);
      F[3] = 1.4 * (1 - open);
    }
    return;
  }
  if (clip === 'windDown') {
    // the spring runs out: the key slows and stops, the steps falter (shorter, slower, a stutter), the body sinks
    // onto its belly and the legs settle splayed. A 5 s clip played at the end of the Mite's 40 s
    const run = 1 - sst(ph / 0.8), steps = Math.floor(ph * 12 * run + ph * 3);
    st.key = (1 - Math.pow(1 - ph, 2)) * 3;
    const u = fr(ph * 9 * (1 - ph));
    for (const L of legInfo(p)) { const F = st.feet[L.id]; if (((L.pair + (L.s > 0 ? 0 : 1)) % 2) === steps % 2) { F[1] += p.lift * k * Math.sin(PI * u) * run * 0.7; F[3] = 0.2 * Math.sin(PI * u) * run; } }
    // (seen from the game camera the read is the stagger and the collapse: the body lurches side to side as the
    // steps fail, drops onto its belly with the legs splayed flat, lists over, and the eye goes out: events().eye)
    const sag = sst(ramp(ph, 0.5, 0.82)), lurch = Math.sin(ph * TAU * 3.5) * (1 - sag) * sst(ramp(ph, 0.1, 0.4));
    st.y = -(p.bodyH - p.belly * 0.4) * k * sag; st.pitch = -0.14 * sag + 0.05 * lurch; st.roll = 0.16 * lurch + 0.28 * sag; st.yaw = 0.25 * lurch;
    st.mand = 0.7 * sag;
    for (const id in st.feet) { const F = st.feet[id]; F[0] *= 1 + 0.45 * sag; F[2] *= 1 + 0.3 * sag; F[3] = -0.3 * sag; }
    return;
  }
  // death: crawlers' legs curl under (the Thornweaver's real death-curl, the clockwork legs folding as the spring
  // bursts), the body drops; the clockwork spider's wheel springs off. The Mite ends on its back
  const c = sst(ramp(ph, 0.05, 0.6)), drop = sst(ramp(ph, 0.15, 0.55));
  st.y = -(p.bodyH - p.belly) * k * drop + (p.kind === 'mite' ? 0.08 * bump(ph, 0.3, 0.6) : 0);
  for (const L of legInfo(p)) {
    const F = st.feet[L.id], sp = p.kind === 'mite' ? 1.25 : 0.55;
    F[0] *= lerp(1, sp, c); F[2] *= lerp(1, sp, c); F[1] = Math.max(0, F[1]) + (p.kind === 'mite' ? 0.05 * k * c : 0.03 * k * c); F[3] = (p.kind === 'mite' ? -0.4 : 1.1) * c;
  }
  st.roll = (hash(seed, 3) < 0.5 ? 1 : -1) * (p.kind === 'mite' ? PI * sst(ramp(ph, 0.3, 0.65)) : 0.12 * c);
  if (p.kind === 'mite') st.y += 0.1 * k * sst(ramp(ph, 0.3, 0.65));
  st.pitch = -0.1 * c; st.mand = 0.8 * c; st.abd = -0.2 * c;
  st.extra.wheelOff = sst(ramp(ph, 0.08, 0.6)); st.key = ph * 8;
  if (p.kind === 'colossus') {
    // (4 s) the furnaces burst through the prow (events().burst at 0.05), the fore legs buckle first and the citadel
    // pitches onto its prow, the middle pair goes, then the hind pair, and the whole comes down on its belly with a
    // list to one side and a last settling bounce. Each buckled leg's foot skids out and its knee folds up
    const bt = (L) => [0.12, 0.34, 0.55][L.pair] + (L.s > 0 ? 0 : 0.05), down = (L) => sst(ramp(ph, bt(L), bt(L) + 0.14));
    let fore = 0, mid = 0, hind = 0;
    for (const L of legInfo(p)) {
      const b = down(L), F = st.feet[L.id];
      F[0] = L.home[0] * (1 + 0.2 * b); F[2] = L.home[2] * (1 + 0.08 * b); F[1] = 0; F[3] = 0.5 * b;
      if (L.pair === 0) fore += b / 2; else if (L.pair === 1) mid += b / 2; else hind += b / 2;
    }
    const fall = (p.belly - 0.05) * k, land = sst(ramp(ph, 0.7, 0.76));
    st.y = -fall * (0.35 * fore + 0.3 * mid + 0.35 * hind) + 0.06 * k * bump(ph, 0.74, 0.84);
    st.pitch = -0.16 * fore * (1 - hind) + 0.03 * bump(ph, 0.74, 0.86);
    st.roll = 0.09 * mid * (hash(seed, 3) < 0.5 ? 1 : -1) * (1 - 0.3 * land);
    st.yaw = 0; st.mand = 0; st.abd = 0; st.extra.wheelOff = 0;
    st.extra.recoil = 0; st.extra.elev = lerp(1, 0.2, sst(ramp(ph, 0.1, 0.6)));
  }
}
// the small working parts: mandibles / pincers / chelicerae, the key, the spring wheel, the fan-fly, palps, the
// Colossus's guns, the web corners
function details(P, p, st, ph, clip, o) {
  const has = (n) => P.has(n);
  // the web's corner bones run from each foreleg's tip toward the other's, level, as the strands are strung
  if (has('web1') && has('web2')) {
    const a = P.world('web1').p, b = P.world('web2').p, d = v3.sub(b, a); d[1] = 0;
    if (v3.len(d) > 1e-4) { P.aim('web1', d, [0, 1, 0], [0, 1, 0]); P.aim('web2', v3.mul(d, -1), [0, 1, 0], [0, 1, 0]); }
  }
  for (const [n, s] of [['mand_l', 1], ['mand_r', -1], ['pin_l', 1], ['pin_r', -1], ['chel_l', 1], ['chel_r', -1]]) if (has(n)) P.set(n, qm(R.back(s, -0.5 * (1 - st.mand) + 0.1), R.fwd(0.1 * st.mand)));
  if (has('key')) {
    // an escapement: the key turns in little steps, each a quick tick then a hold
    const steps = st.key / 0.35, ti = Math.floor(steps), f = steps - ti;
    P.set('key', R.twist((ti + sst(clamp(f / 0.25))) * 0.35));
  }
  if (has('wheel')) {
    const off = st.extra.wheelOff || 0;
    P.set('wheel', qm(R.yawL(st.wheel + off * 9), R.rollR(off * 1.2)), [off * 0.25, off * 0.35 * Math.sin(PI * Math.min(1, off * 1.2)) - off * 0.25, -off * 0.3]);
  }
  if (has('fly')) P.set('fly', R.yawL(st.fly));
  for (const [n, s] of [['palp_l1', 1], ['palp_r1', -1]]) if (has(n)) { P.set(n, qm(R.fwd(0.2 * st.palp), R.back(s, -0.1 * st.palp))); P.set(n.replace('1', '2'), R.fwd(0.3 * st.palp)); }
  if (p.kind === 'colossus') {
    const aim = o.aim || 0, e = st.extra;
    P.set('bombard', R.yawL(aim));
    P.set('bombard_barrel', R.pitchUp(lerp(0.1, 0.75, e.elev === undefined ? 1 : e.elev)), [0, 0, -0.3 * (e.recoil || 0)]);
    P.set('lift', QI, [0, 0.9 * (e.lift || 0), 0]);
    P.set('banners', qm(R.yawL(0.1 * Math.sin(ph * TAU * 3)), R.tailUp(0.05 * Math.sin(ph * TAU * 5))));
  }
}

// ================================================================================================================ SPRIG
// The Sprig (sheet U1): a wood spirit floating a hand's breadth over the ground on a root-wisp. No legs: pelvis,
// spine 2, neck, head, two arms (upper, fore, hand), the wisp a 4-bone chain hanging from the pelvis to a bead of light,
// the basket on spine2, the sickle on the right hand. It drifts: one slow bob and sway per 2.4 tiles of way, leaning
// 12 degrees into it, the wisp trailing and swinging opposite the body (a pendulum hung from the pelvis)
function sprigSkeleton(p) {
  const bones = [], B = (n, par, h, t) => bones.push({ name: n, parent: par, head: h, tail: t });
  B('root', null, [0, 0, 0], [0, 0.05, 0]);
  B('pelvis', 'root', [0, 0.14, 0], [0, 0.2, 0]);
  B('spine1', 'pelvis', [0, 0.17, 0], [0, 0.23, 0]);
  B('spine2', 'spine1', [0, 0.23, 0], [0, 0.29, 0.005]);
  B('neck', 'spine2', [0, 0.29, 0.005], [0, 0.31, 0.01]);
  B('head', 'neck', [0, 0.31, 0.01], [0, 0.4, 0.02]);
  B('crest', 'head', [0, 0.4, 0.0], [0, 0.46, -0.03]);
  B('basket', 'spine2', [0, 0.25, -0.07], [0, 0.36, -0.08]);
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    B('armU' + S, 'spine2', [0.07 * s, 0.275, 0.0], [0.1 * s, 0.215, 0.01]);
    B('armF' + S, 'armU' + S, [0.1 * s, 0.215, 0.01], [0.11 * s, 0.16, 0.035]);
    B('hand' + S, 'armF' + S, [0.11 * s, 0.16, 0.035], [0.11 * s, 0.135, 0.045]);
  }
  B('sickle', 'handR', [-0.11, 0.135, 0.045], [-0.11, 0.135, 0.13]);
  let y = 0.14;
  for (let i = 1; i <= 4; i++) { const ny = y - 0.025; B('wisp' + i, i === 1 ? 'pelvis' : 'wisp' + (i - 1), [0, y, -0.005 * i], [0, ny, -0.005 * (i + 1)]); y = ny; }
  B('bead', 'wisp4', [0, y, -0.025], [0, y - 0.02, -0.025]);
  return { bones, rig: 'sprig' };
}
function sprigPose(clip, ph, p, o) {
  const P = poser(p._skel || (p._skel = sprigSkeleton(p))), seed = o.seed || 0, D = clipDur(clip, p);
  let bob = 0, lean = 0, sway = 0, yaw = 0, head = [0, 0], armL = [0, 0, 0], armR = [0, 0, 0], wispSw = 0, wispLag = 0, sink = 0, tip = 0, crestK = 0;
  const T = (n) => ph * TAU * n;
  if (clip === 'walk') {
    // the drift: one bob and sway a cycle, leaning into the way; the wisp trails and swings against the body
    bob = 0.012 * Math.sin(T(1)); sway = 0.07 * Math.sin(T(1) + 0.6); lean = 0.21 + 0.03 * Math.sin(T(2));
    wispLag = 0.35 + 0.08 * Math.sin(T(1) - 1.2); wispSw = -0.25 * Math.sin(T(1) - 0.9);
    armL = [-0.35 + 0.08 * Math.sin(T(1) - 1), 0.25, 0.1]; armR = [-0.35 + 0.08 * Math.sin(T(1) + 2.1), 0.25, 0.1];
    head = [0.05 * Math.sin(T(1) + 1.5), -0.12]; crestK = 0.15 * Math.sin(T(1) - 1.5);
  } else if (clip === 'idle') {
    // the bob (2.2 s), looking about, a hitch of the basket strap, now and then turning full round
    const n = Math.round(D / 2.2);
    bob = 0.02 * Math.sin(T(n)); sway = 0.03 * Math.sin(T(n) * 0.5 + 1);
    wispSw = -0.12 * Math.sin(T(n) - 1); wispLag = 0.05 * Math.sin(T(n) - 1.5);
    const nl = 4, seg = ph * nl, i = Math.floor(seg), u = seg - i, g = (j) => hash(seed + 5, ((j % nl) + nl) % nl) * 2 - 1;
    head = [0.6 * lerp(g(i - 1), g(i), sst(u / 0.2)), 0.1 * lnoise(seed + 6, ph, 5)];
    const strap = win(ph, 0.4, 0.46, 0.56, 0.62), turn = sst(ramp(ph, 0.72, 0.9));
    armL = [-0.15 + 1.4 * strap, 0.2 - 0.2 * strap, 0.3 * strap]; armR = [-0.15, 0.2, 0];
    yaw = hash(seed, 9) < 0.5 ? TAU * turn : 0; crestK = 0.1 * Math.sin(T(n) - 1);
  } else if (clip === 'work' || clip === 'attack') {
    // work (1.4 s): two hacks of the sickle and a gather over the shoulder into the basket. attack (cooldown 1.3,
    // phase 0 the blow lands): the sickle swung across from behind the shoulder, recovered by 0.5 s
    const w = clip === 'work';
    const hackA = (x, at) => keys(x, [[at - 0.18, 0], [at - 0.05, 1], [at, -1], [at + 0.12, -0.6], [at + 0.25, 0]]);
    const h = w ? hackA(ph, 0.2) + hackA(ph, 0.5) : keys(fr(ph + 0.0001), [[0, -1], [0.15, -0.6], [0.4, 0], [0.75, 0.2], [0.92, 1], [1, -1]]);
    armR = [-0.3 + 1.3 * Math.max(0, h) - 0.2 * Math.max(0, -h), 0.6 * Math.max(0, h), -0.9 * Math.max(0, -h)];
    yaw = 0.35 * h; lean = 0.15 + 0.1 * Math.max(0, -h);
    if (w) { const g = win(ph, 0.68, 0.78, 0.9, 0.98); armL = [-0.2 + 2.0 * g, 0.2 + 0.4 * g, 0.4 * g]; head = [0.4 * g, -0.1]; }
    bob = 0.01 * Math.sin(T(1)); wispSw = -0.2 * h * 0.5; crestK = 0.2 * h;
  } else if (clip === 'ward') {
    // the Colossus under the Siphon's ward (a 2 s loop): braced low on its legs, feet set wider, a slow heave with
    // the furnace pulse (the seams' glow is the model's, from events().ward)
    const b = 0.5 - 0.5 * Math.cos(ph * TAU);
    st.y = -(0.1 + 0.02 * b) * k; st.pitch = 0.008 * Math.sin(ph * TAU * 2); st.roll = 0.004 * Math.sin(ph * TAU);
    for (const id in st.feet) { const F = st.feet[id]; F[0] *= 1.06; }
  } else if (clip === 'hit') {
    const j = keys(ph, [[0, 0], [0.15, 1], [1, 0]]); lean = -0.4 * j; bob = 0.02 * j; crestK = Math.sin(ph * 40) * 0.4 * (1 - ph); wispLag = -0.3 * j;
  } else if (clip === 'morph') {
    // gives itself to a building or the Bloom (1.0 s): roots from the wisp's tip into the ground, the body sinks
    sink = sst(ramp(ph, 0.25, 1)); tip = sst(ramp(ph, 0, 0.3)); lean = 0.25 * bump(ph, 0, 0.5); armL = armR = [0.6 * bump(ph, 0, 0.6), 0.6, 0];
  } else if (clip === 'death') {
    // crumbles (0.9 s): it slumps and topples and sinks as the leaves and motes fly (the crumble is the effect's)
    sink = 0.6 * sst(ramp(ph, 0.2, 1)); lean = -0.9 * sst(ramp(ph, 0, 0.7)); head = [0, 0.5 * sst(ph)]; armL = armR = [-0.8 * ph, 0.5, 0];
  }
  P.set('root', R.yawL(yaw), [0, bob - sink * 0.2, 0]);
  P.set('pelvis', qm(R.pitchUp(-lean * 0.5), R.rollR(sway)));
  P.set('spine1', R.pitchUp(-lean * 0.3)); P.set('spine2', qm(R.pitchUp(-lean * 0.2), R.rollR(-sway * 0.5)));
  P.set('neck', R.yawL(head[0] * 0.4)); P.set('head', qm(R.yawL(head[0] * 0.6), R.pitchUp(head[1] + lean * 0.6)));
  P.set('crest', R.tailUp(crestK)); P.set('basket', R.tailUp(0.05 * Math.sin(ph * TAU * Math.max(1, Math.round(D))) + lean * 0.2));
  for (const [S, s, a] of [['L', 1, armL], ['R', -1, armR]]) {
    P.set('armU' + S, qm(R.fwd(a[0]), R.out(s, a[1])));
    P.set('armF' + S, R.fwd(0.4 + a[2]));
    P.set('hand' + S, R.fwd(0.2));
  }
  // the wisp: a pendulum chain trailing behind (lagging the lean) and swinging against the body's sway
  for (let i = 1; i <= 4; i++) P.set('wisp' + i, qm(R.fwd(-(wispLag + lean * 0.6) * (0.25 + 0.12 * i) + tip * 0.3), R.out(1, wispSw * (0.2 + 0.1 * i) - sway * 0.5)));
  return P.out;
}

// ================================================================================================================ tables
const RIGS = {
  crawler: { skeleton: crawlerSkeleton, pose: crawlerPose },
  sprig: { skeleton: sprigSkeleton, pose: sprigPose },
};
export const CLIPS = {
  crawler: {
    idle: { dur: 0, loop: true, note: 'p.idleLen s: legs shifted one at a time, snout sweeping, mandibles twitching' },
    walk: { dur: 0, loop: true, note: 'the gait at the preset speed (stride p.stride)' },
    run: { dur: 0, loop: true, note: 'a faster gait (stride p.runStride), if the kind has one' },
    attack: { dur: 0, loop: true, hit: 0, note: 'phase 0 the blow lands (or the shot leaves); the wind-up is the end of the loop' },
    hit: { dur: 0.45, loop: false, note: 'flinch' },
    windDown: { dur: 5, loop: false, note: 'the Mite runs down' },
    drop: { dur: 0.6, loop: false, hit: 0.55, note: 'the Mite dropped from altitude (o.dropH), tumbling, landing at hit, unfolding' },
    death: { dur: 0, loop: false, note: 'legs curl or fold under, body down (p.deathDur)' },
    ward: { dur: 2, loop: true, note: 'Colossus: braced under the ward, heaving with the furnaces' },
    roots: { dur: 0.8, loop: false, hit: 0.5, note: 'Thornweaver: Grasping Roots (the roots strike at hit)' },
    blight: { dur: 0.8, loop: false, hit: 0.45, note: 'Thornweaver: Blight (the spray leaves at hit)' },
  },
  sprig: {
    idle: { dur: 13.2, loop: true, note: 'six bobs of 2.2 s, looking about, a strap hitched, now and then a full turn' },
    walk: { dur: 0, loop: true, note: 'the float: one bob and sway per p.stride tiles' },
    work: { dur: 1.4, loop: true, note: 'two hacks and a gather' },
    attack: { dur: 1.3, loop: true, hit: 0, note: 'phase 0 the sickle lands' },
    hit: { dur: 0.4, loop: false, note: 'jolts back' },
    morph: { dur: 1.0, loop: false, note: 'sinks into its roots' },
    death: { dur: 0.9, loop: false, note: 'crumbles' },
  },
};
// leg geometry helpers for the presets: a leg from a hip through joints, given as [x, y, z] (left side)
const legAt = (hip, ...joints) => ({ hip, joints });
export const PRESETS = {
  // the Clockwork Spider (sheet: Concord): body 0.50 x 0.42, dome top 0.42, belly 0.16, feet on a ring of 0.46; a
  // tripod run at 4.2 tiles/s, 1.40 a cycle (three steps of each tripod a second); attack 0.55
  spider: {
    rig: 'crawler', pull: 0.55, kind: 'spider', style: 'crisp', gait: 'tripod', bodyH: 0.24, belly: 0.16, bodyL: 0.5,
    legs: [legAt([0.12, 0.22, 0.12], [0.3, 0.4, 0.27], [0.43, 0.1, 0.37], [0.4, 0.0, 0.4]),
      legAt([0.15, 0.22, 0.0], [0.34, 0.4, 0.03], [0.46, 0.1, 0.03], [0.46, 0.0, 0.03]),
      legAt([0.12, 0.22, -0.12], [0.3, 0.4, -0.25], [0.43, 0.1, -0.35], [0.4, 0.0, -0.38])],
    extra: [['mand_l', 'body', [0.04, 0.2, 0.24], [0.03, 0.18, 0.32]], ['mand_r', 'body', [-0.04, 0.2, 0.24], [-0.03, 0.18, 0.32]],
      ['wheel', 'body', [0, 0.42, -0.1], [0, 0.48, -0.1]], ['fly', 'body', [0.08, 0.42, -0.16], [0.08, 0.5, -0.16]], ['key', 'body', [0, 0.3, -0.24], [0, 0.3, -0.34]]],
    speed: 4.2, stride: 1.4, duty: 0.55, runStride: 1.4, runDuty: 0.55, lift: 0.11, settle: 0.012, rollAmp: 0.035, wheelPerCycle: 0.06, lunge: 0.06, cd: 0.55, idleLen: 12, radius: 0.48,
  },
  // the Clockwork Mite: 0.34 x 0.22 x 0.15, four legs in a diagonal trot, stride 0.60 at 3.6 (six cycles a second);
  // attack 0.7; runs down over its last 5 s; dropped from the Aerostat
  mite: {
    rig: 'crawler', pull: 0.5, kind: 'mite', style: 'crisp', gait: 'trot', bodyH: 0.09, belly: 0.05, bodyL: 0.34,
    legs: [legAt([0.06, 0.08, 0.06], [0.15, 0.13, 0.12], [0.19, 0.0, 0.16]), legAt([0.06, 0.08, -0.06], [0.15, 0.13, -0.11], [0.19, 0.0, -0.15])],
    extra: [['pin_l', 'body', [0.03, 0.08, 0.15], [0.02, 0.07, 0.2]], ['pin_r', 'body', [-0.03, 0.08, 0.15], [-0.02, 0.07, 0.2]], ['key', 'body', [0, 0.12, -0.15], [0, 0.12, -0.2]]],
    speed: 3.6, stride: 0.6, duty: 0.5, runStride: 0.6, runDuty: 0.5, lift: 0.05, settle: 0.006, rollAmp: 0.05, wheelPerCycle: 0, lunge: 0.06, cd: 0.7, idleLen: 10, radius: 0.25,
  },
  // the Cinder Colossus: a fortress on six short pillar legs (it must not read as a spider): citadel belly 1.25,
  // deck 2.35, feet within 2.6 of the centre; a slow tripod, stride 2.0 at 0.55 (a cycle every 3.6 s), each
  // footfall a shudder; the Great Bombard 4.2 s
  colossus: {
    rig: 'crawler', pull: 0.3, kind: 'colossus', style: 'crisp', gait: 'tripod', bodyH: 1.6, belly: 1.25, bodyL: 3.6,
    legs: [legAt([1.2, 1.35, 1.2], [1.75, 1.55, 1.5], [1.95, 0.45, 1.75], [1.95, 0.0, 1.8]),
      legAt([1.3, 1.35, 0.0], [1.95, 1.55, 0.0], [2.2, 0.45, 0.0], [2.2, 0.0, 0.0]),
      legAt([1.2, 1.35, -1.2], [1.75, 1.55, -1.5], [1.95, 0.45, -1.75], [1.95, 0.0, -1.8])],
    extra: [['bombard', 'body', [0, 2.4, -0.2], [0, 2.6, -0.2]], ['bombard_barrel', 'bombard', [0, 2.7, -0.2], [0, 2.7, 0.6]], ['lift', 'body', [0.6, 1.5, -0.6], [0.6, 2.0, -0.6]],
      ['sponson_p', 'body', [-1.25, 1.9, 0.35], [-1.6, 1.9, 0.35]], ['sponson_s', 'body', [1.25, 1.9, 0.35], [1.6, 1.9, 0.35]], ['flak', 'body', [0, 2.5, -1.5], [0, 2.8, -1.5]],
      ['vent_p', 'body', [-0.3, 1.7, 2.3], [-0.3, 1.7, 2.6]], ['vent_s', 'body', [0.3, 1.7, 2.3], [0.3, 1.7, 2.6]], ['banners', 'body', [1.3, 2.4, -1.6], [1.3, 3.1, -1.6]]],
    speed: 0.55, stride: 2.0, duty: 0.58, runStride: 2.0, runDuty: 0.58, lift: 0.35, settle: 0.05, rollAmp: 0.012, wheelPerCycle: 0, lunge: 0, cd: 4.2, idleLen: 16, radius: 2.4, deathDur: 4,
  },
  // the Thornweaver (sheet U7): an ancient orb-weaver, leg span 1.10, body 0.80 (prosoma 0.30 at 0.30 high, abdomen
  // 0.46 on the pedicel, top 0.48), knees at 0.50, feet on a ring of 0.50; eight legs of four bones; walks on six
  // with the forelegs up holding the web; slow and deliberate. Attack (thorn) 1.5
  thornweaver: {
    rig: 'crawler', pull: 0.5, kind: 'thornweaver', style: 'soft', gait: 'tetrapod', bodyH: 0.24, belly: 0.12, bodyL: 0.3, web: true,
    abdomen: { at: 0.14, len: 0.46, dy: 0.06 },
    legs: [legAt([0.08, 0.24, 0.1], [0.22, 0.5, 0.26], [0.33, 0.38, 0.42], [0.4, 0.12, 0.5], [0.42, 0.0, 0.52]),
      legAt([0.1, 0.24, 0.04], [0.28, 0.5, 0.12], [0.42, 0.34, 0.24], [0.48, 0.1, 0.28], [0.5, 0.0, 0.3]),
      legAt([0.1, 0.24, -0.03], [0.28, 0.48, -0.08], [0.43, 0.32, -0.16], [0.49, 0.1, -0.2], [0.5, 0.0, -0.22]),
      legAt([0.08, 0.24, -0.08], [0.24, 0.46, -0.24], [0.34, 0.32, -0.4], [0.38, 0.1, -0.48], [0.39, 0.0, -0.5])],
    extra: [['chel_l', 'body', [0.03, 0.2, 0.15], [0.03, 0.12, 0.2]], ['chel_r', 'body', [-0.03, 0.2, 0.15], [-0.03, 0.12, 0.2]],
      ['palp_l1', 'body', [0.05, 0.22, 0.15], [0.08, 0.2, 0.24]], ['palp_l2', 'palp_l1', [0.08, 0.2, 0.24], [0.09, 0.14, 0.3]],
      ['palp_r1', 'body', [-0.05, 0.22, 0.15], [-0.08, 0.2, 0.24]], ['palp_r2', 'palp_r1', [-0.08, 0.2, 0.24], [-0.09, 0.14, 0.3]]],
    // (stride 1.0 tiles a cycle, not the sheet's 0.7: at 2.1 tiles/s that is about two steps a second instead of three,
    // and slow and deliberate matters more than the number; the lead agreed)
    speed: 2.1, stride: 1.0, duty: 0.62, runStride: 1.0, runDuty: 0.62, lift: 0.1, settle: 0, rollAmp: 0.025, wheelPerCycle: 0, lunge: 0, cd: 1.5, idleLen: 16, radius: 0.5,
  },
  // the Sprig: 0.46 tall, floating; a bob and sway per 2.4 tiles at 2.9 tiles/s
  sprig: { rig: 'sprig', kind: 'sprig', speed: 2.9, stride: 2.4, cd: 1.3, radius: 0.3 },
};
export function clipDur(clip, p) {
  if (typeof p === 'string') p = PRESETS[p];
  const c = CLIPS[p.rig][clip]; if (!c) return 1;
  if (c.dur) return c.dur;
  if (clip === 'walk') return p.stride / p.speed;
  if (clip === 'run') return p.runStride / p.speed;
  if (clip === 'idle') return p.idleLen;
  if (clip === 'attack') return p.cd;
  if (clip === 'death') return p.deathDur || 1.2;
  return 1;
}
export const cycleOf = (clip, p) => clipDur(clip, p);
export function skeleton(p) { if (typeof p === 'string') p = PRESETS[p]; return RIGS[p.rig].skeleton(p); }
export function pose(clip, phase, p, o = {}) { if (typeof p === 'string') p = PRESETS[p]; return RIGS[p.rig].pose(clip, phase, p, o); }
// one clip's facts, the same in every rig library: dur (s), loop, hit (the phase of the blow, the shot, the cast's
// release or the landing; ev: the same under the humanoid rig's name), stride (tiles per cycle of a gait)
export function clipInfo(clip, p) {
  if (typeof p === 'string') p = PRESETS[p];
  const c = CLIPS[p.rig][clip]; if (!c || !clipFor(clip, p)) return null;
  const o = { dur: clipDur(clip, p), loop: !!c.loop, stride: stride(clip, p) };
  if (c.hit !== undefined) o.hit = o.ev = c.hit;
  return o;
}
// what a clip shows besides bones, for the model's emissive parts and for effects (0..1 unless said):
//   eye (the clockwork eyes' light; fades in the wind-down), glow (the Thornweaver's web), spores (Blight's spray),
//   ward (the Colossus's seams under the ward), burst (the Colossus's furnaces bursting in its death), recoil and
//   lift (the Bombard's barrel recoil and shell lift, also on bones), sparks (the clockwork death)
export function events(clip, phase, p, o = {}) {
  if (typeof p === 'string') p = PRESETS[p];
  const e = { eye: 1 };
  if (p.rig !== 'crawler') return e;
  if (clip === 'windDown') e.eye = 1 - sst(ramp(phase, 0.6, 0.95));
  if (clip === 'death') { e.eye = 1 - sst(ramp(phase, 0.1, 0.5)); e.sparks = bump(phase, 0.02, 0.4); if (p.kind === 'colossus') e.burst = bump(phase, 0.03, 0.5); }
  if (clip === 'attack' && p.kind !== 'colossus' && !p.web) e.eye = 1 + bump(phase < 0.5 ? phase + 1 : phase, 0.95, 1.12);
  if (clip === 'ward') e.ward = 0.7 + 0.3 * Math.sin(phase * TAU);
  if (p.web) {
    const st = { feet: homeFeet(p), extra: {}, web: 0 };
    if (clip === 'attack' || clip === 'roots' || clip === 'blight') attackState(clip, phase, p, o, st);
    e.glow = st.extra.glow || 0.3; e.spores = st.extra.spores || 0;
  }
  if (p.kind === 'colossus' && clip === 'attack') { const st = { feet: homeFeet(p), extra: {} }; attackState(clip, phase, p, o, st); e.recoil = st.extra.recoil; e.lift = st.extra.lift; }
  return e;
}
export function stride(clip, p) { if (typeof p === 'string') p = PRESETS[p]; return clip === 'walk' ? p.stride : clip === 'run' ? p.runStride : 0; }
export function clips(p) { if (typeof p === 'string') p = PRESETS[p]; return Object.keys(CLIPS[p.rig]).filter((c) => clipFor(c, p)); }
// which clips a kind has
function clipFor(c, p) {
  if (p.rig !== 'crawler') return true;
  if (c === 'windDown' || c === 'drop') return p.kind === 'mite';
  if (c === 'ward') return p.kind === 'colossus';
  if (c === 'roots' || c === 'blight') return !!p.web;
  if (c === 'run') return false;
  return true;
}
// numbers for dev/anim_winged.js: foot slide on the walk (feet planted on the moving ground must not move), the
// body's bob and roll, and how far each leg's IK falls short of its foothold
export function checks(p) {
  if (typeof p === 'string') p = PRESETS[p];
  if (p.rig !== 'crawler') return [];
  const out = [], sk = skeleton(p), info = legInfo(p), D = clipDur('walk', p), n = 300, feetEnd = info.map((L) => L.id + '_' + SEG[L.joints.length - 1]);
  let worst = 0, short = 0, bodyY = [], down = 1e9;
  const tr = Object.fromEntries(feetEnd.map((f) => [f, []]));
  for (let i = 0; i <= n; i++) {
    DIAG.short = 0;
    const ps = pose('walk', i / n, p, {}), W = fk(sk, ps), dz = p.speed * D * i / n;
    short = Math.max(short, DIAG.short);
    for (const f of feetEnd) tr[f].push([W[f].tail[0], W[f].tail[1], W[f].tail[2] + dz]);
    bodyY.push(W.body.p[1]);
    // IK reach: the solved foot against the gait's foothold
    const feet = gait(p, i / n, stride('walk', p), p.duty, p.style, p.gait === 'tetrapod' ? tetrapod : p.gait === 'trot' ? trot : tripod, p.lift * (p.scale || 1), p.web ? (L) => L.pair === 0 : null);
    void feet;
  }
  let planted = 0;
  for (const f of feetEnd) {
    if (p.web && /leg_[12]_/.test(f)) continue;
    const ys = tr[f].map((q) => q[1]), y0 = Math.min(...ys); down = Math.min(down, y0);
    let run = null;
    for (const q of tr[f]) { if (q[1] < y0 + 0.0015) { planted++; if (!run) run = q; else worst = Math.max(worst, Math.hypot(q[0] - run[0], q[2] - run[2])); } else run = null; }
    void short;
  }
  out.push({ text: 'walk ' + (1 / D).toFixed(2) + ' cycles/s, stride ' + p.stride.toFixed(2) + ' at ' + p.speed + ' tiles/s: foot slide while planted at most ' + worst.toFixed(4) + ' tiles; feet down ' + (planted / (n + 1)).toFixed(1) + ' on average; lowest foot ' + down.toFixed(3), fail: worst > 0.01 * (p.scale || 1) * (p.kind === 'colossus' ? 3 : 1) });
  out.push({ text: 'legs fall short of their footholds by at most ' + short.toFixed(4) + ' tiles', fail: short > 0.005 });
  out.push({ text: 'body height range ' + (Math.max(...bodyY) - Math.min(...bodyY)).toFixed(3) + ' tiles over the walk' });
  return out;
}
