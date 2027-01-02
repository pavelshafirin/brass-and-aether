// Clockwork Spider (Brass Concord): an open clockwork movement scuttling on six thin steel legs behind a small
// armoured prow with cutting mandibles. Built on the model contract (MODELS.md) with the Concord parts library's
// scheme. See roster/concord.md, "Clockwork Spider".
//
// How it works, as modelled: the movement lies between two plates like a carriage clock's laid on its back, a steel
// bottom plate and an open brass top frame on four pillars. Inside: the mainspring's barrel (wound through the
// butterfly key at the back; a band of the owner's colour round it), the train of wheels it drives, and on the top a
// four-vaned fan-fly governor that holds the speed even (a blur at a run). The last wheel turns the central crank,
// whose two throws, half a turn apart, push a link out to each leg's root crank: one throw for each tripod
// (front-left, middle-right, rear-left / front-right, middle-left, rear-right), so three feet are always down. The legs are solved each frame: each foot is
// a point on the ground (planted for the stance half of its cycle, carried forward in an arc for the other half),
// the hip turns toward it and the femur and tibia reach it with the knee high (two-bone IK in the leg's plane).
// No fire and no smoke: clockwork.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const fract = (v) => v - Math.floor(v);

// ------------------------------------------------------------------ dimensions (tiles, +z forward, +x left)
const BY = 0.22;                        // the movement's centre above the ground at rest
const HR = 0.17, HY = 0.0;              // the hips: on a ring of this radius, level with the movement's centre
const L1 = 0.29, L2 = 0.39;             // femur, tibia
const FR = 0.48;                        // the feet's ring at rest (within the 0.53 the radius allows)
// the six legs: angle round from ahead (+ toward the left), and its tripod (0 or 1)
const LEGS = [[0.7, 0], [PI / 2, 1], [2.45, 0], [-0.7, 1], [-PI / 2, 0], [-2.45, 1]];
const STRIDE = 1.4, DUTY = 0.47, S = DUTY * STRIDE / 2, LIFT = 0.1;
const CR = [0, -0.035, 0.02], THROW = 0.06;   // the crank's centre (body frame) and its throws' radius

export const meta = {
  id: 'spider', name: 'Clockwork Spider', kind: 'unit', faction: 'concord', class: 'medium', radius: 0.48, height: 0.36,
  stride: STRIDE,
  clips: {
    // idle: a machine on watch (6 s): it snaps round to a new heading, its feet re-planting after it a tripod at a
    // time, the body dipping on its springs as it stops, and once a loop it rears to test the air; idle_v1 the same
    // with other headings and timing, so a pack does not turn in step. hit: knocked back on its springs
    idle: { dur: 6, loop: true, fps: 15 }, idle_v1: { dur: 6, loop: true, fps: 15 }, hit: { dur: 0.45, loop: false, fps: 30 },
    // a tripod run: 1.4 tiles a cycle, three cycles a second at the game's 4.2
    walk: { dur: 1, loop: true, frames: 24, dist: STRIDE },
    // one cooldown (cd 0.55): the bite lands at phase 0, then it settles back and crouches for the next
    attack: { dur: 0.55, loop: true, fps: 30, hit: 0 },
    // blows on the move (MODELS.md attack_move, ready_move): the bite inside one running cycle, one cooldown long and
    // seamless (a chase of bite after bite plays it on without a fade), drawn at 1.4 / 0.55 = 2.5 tiles/s, the pace of
    // the infantry it runs down; the snap at 0.75. Between bites the run itself (the same legs, by the ground covered,
    // so it changes with the plain run without a jump) with the jaws held open and the prow low
    attack_move: { dur: 0.55, loop: true, fps: 30, hit: 0.75 },
    // (played by time, so its legs are right at one speed only: baked at three, listed in meta.moveStrikes for the
    // engine to blend the two that bracket the unit's speed)
    attack_move_slow: { dur: 0.55, loop: true, fps: 30, hit: 0.75 }, attack_move_fast: { dur: 0.55, loop: true, fps: 30, hit: 0.75 },
    ready_move: { dur: 1, loop: true, frames: 24, dist: STRIDE },
    death: { dur: 1.4, loop: false, fps: 30 },
  },
  moveStrikes: [{ clip: 'attack_move_slow', speed: 1.5 }, { clip: 'attack_move', speed: STRIDE / 0.55 }, { clip: 'attack_move_fast', speed: 4.2 }],
  // the train turns with the ground covered: the barrel (and its key) slowly as the spring runs down, each wheel
  // faster than the last, the fan-fly a blur. (The crank and the escapement are set by the clips, which know the
  // walk's phase: the crank turns once a cycle, so its links stay in step with the legs.)
  drivers: [{ bone: 'fly', channel: 'walk', axis: [0, 1, 0], rate: 40 }, { bone: 'barrel', channel: 'walk', axis: [0, 1, 0], rate: -0.4 },
    { bone: 'gear1', channel: 'walk', axis: [0, 1, 0], rate: 1.6 }, { bone: 'gear2', channel: 'walk', axis: [0, 1, 0], rate: -3.4 },
    { bone: 'key', channel: 'walk', axis: [0, 0, 1], rate: 0.4 }],
};

// ------------------------------------------------------------------ motion
// one foot over the walk cycle: [dz along the body, lift]
function footAt(u, k = 1) {
  const Sk = S * k;
  if (u < DUTY) return [Sk - 2 * Sk * u / DUTY, 0];
  const s = (u - DUTY) / (1 - DUTY), e = 0.5 - 0.5 * Math.cos(PI * s);
  return [-Sk + 2 * Sk * e, LIFT * Math.sin(PI * s)];
}
// the stride of each speed's strike on the move, against the run's (the clip is one cycle a cooldown)
const MOVE_K = { attack_move: 1, attack_move_slow: 1.5 * 0.55 / STRIDE, attack_move_fast: 4.2 * 0.55 / STRIDE };
function state(clip, phase, o) {
  const t = o.t || 0, s = { by: BY, bz: 0, bp: 0, br: 0, yaw: 0, feet: [], mand: 0.4, die: -1, fly: 0, crank: 0, tick: 0, idle: 0 };
  for (const [a] of LEGS) s.feet.push([Math.sin(a) * FR, 0, Math.cos(a) * FR]);
  if (clip === 'idle' || clip === 'idle_v1') {
    // crouched on watch. Snaps: [start s, heading]: the body swings round in 0.15 s with a little overshoot, each tripod's
    // feet lift and re-plant round the new heading after it, and the body dips on its springs as it stops. The rear:
    // [start, end] s, the prow up and the front pair raised and pawing, the jaws clacking. Back to heading 0 by the end
    const v = clip === 'idle_v1';
    const SN = v ? [[0.7, -0.3], [2.0, 0.14], [4.2, 0.36], [5.3, 0]] : [[0.9, 0.32], [1.9, -0.16], [4.0, -0.38], [5.25, 0]];
    const RE = v ? [2.6, 3.7] : [2.45, 3.5];
    s.by = BY - 0.02 + 0.004 * Math.sin(t * TAU * 2); s.br = 0.02 * Math.sin(t * TAU / 3);
    let prev = 0, dip = 0;
    SN.forEach(([t0, h]) => {
      const u = clamp((t - t0) / 0.15), over = Math.sin(PI * clamp((t - t0 - 0.12) / 0.3)) * (1 - clamp((t - t0 - 0.12) / 0.3));
      if (t >= t0) s.yaw = prev + (h - prev) * smooth(u) + 0.15 * (h - prev) * over;
      dip = Math.max(dip, Math.sin(PI * clamp((t - t0 - 0.08) / 0.32)));
      LEGS.forEach(([a, g], i) => {
        const w = clamp((t - t0 - 0.04 - 0.14 * g) / 0.16); if (w <= 0) return;
        const fy = prev + (h - prev) * smooth(w), ang = a + fy;
        s.feet[i][0] = Math.sin(ang) * FR; s.feet[i][2] = Math.cos(ang) * FR; s.feet[i][1] = Math.max(s.feet[i][1], 0.06 * Math.sin(PI * w));
      });
      if (t >= t0) prev = h;
    });
    s.by -= 0.022 * dip; s.bp += 0.04 * dip;
    const r = smooth((t - RE[0]) / 0.25) * (1 - smooth((t - RE[1] + 0.3) / 0.3));
    s.bp -= 0.2 * r; s.by += 0.035 * r; s.bz -= 0.02 * r;
    for (const i of [0, 3]) { s.feet[i][1] += r * (0.13 + 0.03 * Math.max(0, Math.sin((t - RE[0]) * TAU * 2.5 + i))); s.feet[i][2] += 0.05 * r; }
    s.mand = 0.4 + 0.12 * Math.max(0, Math.sin(t * 9)) + r * 0.4 * Math.abs(Math.sin(t * 16)); s.fly = t * 3;
    // at rest the movement ticks over slowly: two beats a second, the train creeping on
    s.tick = t * 2; s.idle = t; s.crank = t * 0.25;
  } else if (clip === 'hit') {
    // struck: the body thrown back and up on its springs, nose up and listing, the jaws wide; it settles in 0.45 s
    const j = clamp(t / 0.06) * (1 - smooth((t - 0.06) / 0.38)), w = Math.sin(t * 30) * (1 - smooth(t / 0.4));
    s.bz = -0.05 * j; s.by = BY + 0.02 * j - 0.01 * w; s.bp = -0.14 * j; s.br = 0.1 * j + 0.03 * w; s.mand = 0.4 + 0.5 * j;
  } else if (clip === 'walk' || clip === 'ready_move' || MOVE_K[clip]) {
    // (attack_move: the run's phase so that the snap, at 0.75 of the clip, falls as the front-left tripod lands)
    const ph = MOVE_K[clip] ? fract(phase - 0.75) : phase, sk = MOVE_K[clip] || 1;
    LEGS.forEach(([a, g], i) => { const [dz, ly] = footAt(fract(ph + g * 0.5 + (i % 3) * 0.02), sk); s.feet[i][2] += dz; s.feet[i][1] = ly; });
    s.by = BY + 0.012 * Math.cos(ph * TAU * 2); s.br = 0.05 * Math.sin(ph * TAU); s.bp = 0.05;
    // the crank once a cycle (tripod 0's throw forward as its feet plant), twelve beats of the escapement a cycle
    s.crank = ph * TAU; s.tick = ph * 12;
    // closing on its mark: the prow low and the mandibles spread
    if (clip !== 'walk') { s.by -= 0.02; s.bp += 0.06; s.mand = 0.6; }
    if (MOVE_K[clip]) {
      // the snap: the prow ducks and drives forward over the planted feet, the mandibles open wide and shut on the
      // blow, then spring open again as it runs on (t: seconds from the blow, the clip being 0.55 s)
      const t = (fract(phase - 0.75 + 0.5) - 0.5) * 0.55;
      const lunge = t < 0 ? smooth((t + 0.12) / 0.11) : 1 - smooth(t / 0.2);
      s.bz += 0.07 * lunge; s.bp += 0.12 * lunge - 0.06 * smooth((t + 0.25) / 0.1) * (1 - smooth((t + 0.1) / 0.05)); s.by -= 0.015 * lunge;
      s.mand = t < -0.02 ? 0.6 + 0.35 * smooth((t + 0.16) / 0.12) : t < 0 ? 0.95 * (1 - smooth((t + 0.02) / 0.02)) : 0.6 * smooth((t - 0.04) / 0.16);
    }
  } else if (clip === 'attack') {
    // the bite at 0: sprung forward off the hind pair, the front pair reared, the jaws shut; then back, jaws open
    const k = phase < 0.15 ? 1 - phase / 0.15 * 0.3 : 0.7 * (1 - smooth((phase - 0.15) / 0.3));
    s.bz = 0.12 * k; s.bp = -0.25 * k; s.by = BY + 0.03 * k;
    s.feet[0][1] = s.feet[3][1] = 0.16 * k; s.feet[0][2] += 0.12 * k; s.feet[3][2] += 0.12 * k;
    s.mand = phase < 0.08 ? 0 : 0.5 * smooth((phase - 0.1) / 0.3);
  } else if (clip === 'death') {
    // the legs fold under, the body drops and lists, the key flies off as the spring lets go
    const k = smooth(phase / 0.5);
    s.by = BY - 0.17 * k; s.br = 0.25 * k; s.bp = -0.1 * k; s.die = phase; s.mand = 0.8;
    s.feet.forEach((f, i) => { f[0] *= 1 - 0.45 * k; f[2] *= 1 - 0.45 * k; f[1] = 0.05 * k * (i % 2); });
  }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.position.set(0, s.by, s.bz);
  B.body.rotation.set(s.bp, s.yaw, s.br, 'YXZ');
  // each leg: the hip's place in the model's frame (the body's pitch and roll raise or lower
  // each hip), the foot's, then two-bone IK, knee up
  LEGS.forEach(([a], i) => {
    // (an idle turn swings the hips round with the body: s.yaw)
    const hx = Math.sin(a + s.yaw) * HR, hz = Math.cos(a + s.yaw) * HR + s.bz;
    const hy = s.by + HY + - Math.cos(a) * HR * Math.sin(s.bp) + Math.sin(a) * HR * Math.sin(s.br);
    const f = s.feet[i], dx = f[0] - hx, dz = f[2] - hz, h = Math.hypot(dx, dz), dy = f[1] - hy;
    const yaw = Math.atan2(dx, dz), D = clamp(Math.hypot(h, dy), Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.003);
    const a0 = Math.atan2(dy, h), al = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const fa = a0 + al, kx = L1 * Math.cos(fa), ky = L1 * Math.sin(fa), ta = Math.atan2(dy - ky, h - kx);
    // the hip bone is a child of the root (not the body), so the legs stay on the ground as the body rocks
    const A = B['leg_' + (i + 1) + '_a'], Bb = B['leg_' + (i + 1) + '_b'], Cc = B['leg_' + (i + 1) + '_c'];
    A.position.set(hx, hy, hz); A.rotation.set(0, yaw, 0);
    Bb.rotation.set(-fa, 0, 0);
    Cc.rotation.set(-(ta - fa), 0, 0);
  });
  // the crank, and each leg's link from its throw out to the leg's root (re-aimed, and stretched to fit, each frame)
  B.crank.rotation.y = s.crank;
  LEGS.forEach(([a, g], i) => {
    const th = s.crank + g * PI, px = CR[0] + Math.cos(th) * THROW, pz = CR[2] - Math.sin(th) * THROW;
    const L = B['link_' + (i + 1)], lx = Math.sin(a) * (HR - 0.03), lz = Math.cos(a) * (HR - 0.03), dx = px - lx, dz = pz - lz;
    L.rotation.set(0, Math.atan2(dx, dz), 0); L.scale.set(1, 1, Math.hypot(dx, dz));
  });
  // the escapement: the anchor rocks once a beat, the escape wheel steps a tooth a beat
  const beat = Math.floor(s.tick), bu = s.tick - beat;
  B.anchor.rotation.y = (beat % 2 ? 1 : -1) * 0.22 * (1 - Math.exp(-bu * 12));
  B.escw.rotation.y = -(beat + smooth(bu * 4)) * TAU / 15;
  B.gear1.rotation.y += s.idle * 0.3; B.gear2.rotation.y -= s.idle * 0.65; B.barrel.rotation.y -= s.idle * 0.05; B.key.rotation.z += s.idle * 0.05;
  B.mand_l.rotation.y = s.mand; B.mand_r.rotation.y = -s.mand;
  B.fly.rotation.y += s.fly;
  if (s.die >= 0) {
    const k = clamp(s.die / 0.5);
    B.key.position.y += 0.6 * 4 * k * (1 - k) - 0.15 * k; B.key.position.x += 0.35 * k; B.key.rotation.set(k * 14, 0, k * 3);
    if (s.die > 0.5) B.key.scale.setScalar(1e-4);
    B.fly.scale.setScalar(Math.max(1e-4, 1 - k));
  }
}

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L2b = lod === 2, M = K.M, m = C.mats(K);
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.3][lod]));
  const mEye = M.glow(0xff2a1a, 2.2, { night: 3.5, color: 0x400806, rough: 0.2 });
  const mBrass = M.brass({ rough: 0.42 }), mSteel = M.steel({ rough: 0.4 }), mBlue = M.iron({ color: 0x2c3442, metal: 0.8, rough: 0.35 });
  K.bone('body', { pos: [0, BY, 0] });
  LEGS.forEach(([a], i) => {
    const n = 'leg_' + (i + 1);
    K.bone(n + '_a', { pos: [Math.sin(a) * HR, BY + HY, Math.cos(a) * HR] });
    K.bone(n + '_b', { parent: n + '_a' });
    K.bone(n + '_c', { parent: n + '_b', pos: [0, 0, L1] });
    K.bone('link_' + (i + 1), { parent: 'body', pos: [Math.sin(a) * (HR - 0.03), CR[1], Math.cos(a) * (HR - 0.03)] });
  });
  K.bone('mand_l', { parent: 'body', pos: [0.05, -0.03, 0.3] });
  K.bone('mand_r', { parent: 'body', pos: [-0.05, -0.03, 0.3] });
  K.bone('barrel', { parent: 'body', pos: [0, 0.0, -0.06] });
  K.bone('gear1', { parent: 'body', pos: [0.1, 0.03, 0.06] });
  K.bone('gear2', { parent: 'body', pos: [-0.06, 0.03, 0.1] });
  K.bone('crank', { parent: 'body', pos: CR });
  K.bone('escw', { parent: 'body', pos: [0.1, 0.095, -0.1] });
  K.bone('anchor', { parent: 'body', pos: [0.1, 0.105, -0.03] });
  K.bone('fly', { parent: 'body', pos: [-0.1, 0.12, -0.08] });
  K.bone('key', { parent: 'body', pos: [0, 0.02, -0.24] });
  const Bd = C.part(K, 'body', {}, 'body'), on = (b) => C.part(K, b, {}, b);
  const PY0 = -0.06, PY1 = 0.08;       // the bottom plate's and the top frame's heights in the body
  // a toothed wheel (LOD 0: cut teeth; further: a plain disc) with four crossings and its arbor
  const wheel = (P, r, n, th = 0.012, mat = mBrass) => {
    if (L0) {
      const sh = new THREE.Shape(), st = TAU / n;
      for (let i = 0; i < n; i++) for (const [k, rr] of [[0, r * 0.9], [0.25, r], [0.6, r], [0.85, r * 0.9]]) { const a = (i + k) * st; i || k ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      const h = new THREE.Path(); h.absarc(0, 0, r * 0.75, 0, TAU, true); sh.holes.push(h);
      const eg = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false, curveSegments: 1 }); eg.translate(0, 0, -th / 2); eg.rotateX(PI / 2);
      P.add(eg, mat, { uv: false });
      for (let i = 0; i < 4; i++) P.add(C.cbox(K, r * 1.55, th * 0.8, r * 0.14, 0), mat, { rot: [0, i * PI / 4, 0] });
    } else P.add(K.cyl(r, r, th, seg(n, 6)), mat);
    if (!L2b) P.add(K.cyl(0.01, 0.01, 0.05, 5), mSteel, { uv: false });
  };

  // ---- the movement: a steel bottom plate, an open brass ring frame with a cross bar on four turned pillars
  // (the bottom plate enamelled in the owner's colour: the game camera looks down through the open movement onto it)
  Bd.add(K.cyl(0.19, 0.19, 0.018, seg(22, 8)), m.platePaint, { pos: [0, PY0, 0], scale: [1, 1, 1.3] });
  Bd.add(new THREE.TorusGeometry(0.17, 0.014, 4, seg(26, 8)), mBrass, { pos: [0, PY1, 0], rot: [PI / 2, 0, 0], scale: [1, 1.3, 1] });
  // the owner's colour: the ring enamelled all round, over the brass (where the game's camera finds it)
  Bd.add(new THREE.TorusGeometry(0.17, 0.022, 4, seg(26, 8)), m.platePaint, { pos: [0, PY1 + 0.004, 0], rot: [PI / 2, 0, 0], scale: [1, 1.3, 1], uv: false });
  Bd.add(C.cbox(K, 0.3, 0.012, 0.025, 0), mBrass, { pos: [0, PY1, 0.02] });
  if (!L2b) for (const [x, z] of [[0.12, 0.15], [-0.12, 0.15], [0.12, -0.15], [-0.12, -0.15]]) {
    if (L0) Bd.add(K.lathe([[0.012, 0], [0.016, 0.01], [0.01, 0.03], [0.012, 0.07], [0.016, PY1 - PY0 - 0.01], [0.012, PY1 - PY0]], 6), mBrass, { pos: [x, PY0, z], uv: false });
    else Bd.add(K.cyl(0.012, 0.012, PY1 - PY0, 5), mBrass, { pos: [x, (PY0 + PY1) / 2, z] });
    if (L0) Bd.add(K.cyl(0.008, 0.008, 0.006, 6), mBlue, { pos: [x, PY1 + 0.017, z], uv: false });
  }
  if (L0) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; Bd.add(K.cyl(0.007, 0.007, 0.006, 6), mBlue, { pos: [Math.cos(a) * 0.175, PY0 + 0.012, Math.sin(a) * 0.175 * 1.3], uv: false }); }
  // ---- the mainspring's barrel: a steel drum with the owner's colour round it, a blued ratchet and click on top
  const Br = on('barrel');
  Br.add(K.cyl(0.1, 0.1, 0.1, seg(22, 8)), mSteel);
  Br.add(K.cyl(0.103, 0.103, 0.045, seg(22, 8), true), m.platePaint, { uv: false });
  if (!L2b) wheel(Br, 0.06, 16, 0.01, mBlue);
  if (!L2b) Br.add(C.cbox(K, 0.16, 0.012, 0.02, 0), mBlue, { pos: [0, 0.056, 0] });
  // ---- the train: two brass wheels and their pinions; the escape wheel and its rocking anchor on top
  wheel(on('gear1'), 0.07, 30); wheel(on('gear2'), 0.05, 22);
  if (!L2b) { wheel(on('escw'), 0.035, 15, 0.008); const An = on('anchor'); An.add(C.cbox(K, 0.012, 0.008, 0.07, 0), mBlue, { pos: [0, 0, -0.035] }); An.add(C.cbox(K, 0.06, 0.008, 0.01, 0), mBlue, { pos: [0, 0, -0.06] }); }
  else { on('escw'); on('anchor'); }
  // ---- the crank under the middle (two throws half a turn apart), and a link from it to each leg's root
  const Cr = on('crank');
  Cr.add(C.cbox(K, 2 * THROW + 0.03, 0.014, 0.03, 0), mSteel);
  if (!L2b) for (const sx of [-1, 1]) Cr.add(K.cyl(0.012, 0.012, 0.04, 6), mBrass, { pos: [sx * THROW, 0, 0], uv: false });
  LEGS.forEach((_, i) => { const Lk = on('link_' + (i + 1)); if (!L2b) Lk.add(C.cbox(K, 0.01, 0.008, 1, 0), mBlue, { pos: [0, 0, 0.5] }); });
  // ---- the fan-fly on its post, four vanes; the butterfly key at the back
  if (!L2b) Bd.add(K.cyl(0.005, 0.005, 0.05, 4), mBrass, { pos: [-0.1, 0.1, -0.08] });
  const Fl = on('fly');
  Fl.add(C.cbox(K, 0.1, 0.03, 0.004, 0), mBrass); Fl.add(C.cbox(K, 0.004, 0.03, 0.1, 0), mBrass);
  const Ky = on('key');
  Ky.add(K.cyl(0.01, 0.01, 0.08, 5), mSteel, { rot: [PI / 2, 0, 0], pos: [0, 0, 0.03], uv: false });
  Ky.add(L0 ? K.extrude([[-0.06, -0.025], [-0.015, -0.01], [0.015, -0.01], [0.06, -0.025], [0.06, 0.025], [0.015, 0.01], [-0.015, 0.01], [-0.06, 0.025]], 0.01, 0) : C.cbox(K, 0.12, 0.05, 0.01, 0), mBrass, { pos: [0, 0, L0 ? -0.02 : -0.015] });
  // ---- the prow: an armoured wedge enamelled in the owner's colour, riveted, two red lenses, the mandibles
  Bd.add(K.extrude([[-0.11, 0], [0.11, 0], [0.07, 0.1], [-0.07, 0.1]], 0.12, L0 ? 0.01 : 0), m.platePaint, { pos: [0, PY0 - 0.01, 0.22], rot: [-PI / 2 + 0.35, 0, 0] });
  if (!L2b) Bd.add(C.cbox(K, 0.2, 0.08, 0.02, 0), m.dark, { pos: [0, 0.0, 0.17] });
  if (L0) for (const sx of [-1, 1]) for (const z of [0.2, 0.28]) Bd.add(K.ball(0.006, 4, 2), mBrass, { pos: [sx * 0.07 * (1.15 - (z - 0.2) * 3), PY0 + 0.075 - (z - 0.2) * 0.35, z] });
  for (const sx of [-1, 1]) Bd.add(K.ball(0.022, seg(8, 4), seg(6, 3)), mEye, { pos: [sx * 0.045, 0.03, 0.3] });
  if (!L2b) for (const sx of [-1, 1]) Bd.add(new THREE.TorusGeometry(0.023, 0.005, 3, 8), mBrass, { pos: [sx * 0.045, 0.03, 0.305], uv: false });
  for (const [b, sx] of [['mand_l', 1], ['mand_r', -1]]) {
    const Md = on(b);
    if (L0) Md.add(K.extrude([[0, -0.01], [0.13, -0.004], [0.15, 0.012], [0.1, 0.008], [0, 0.01]], 0.014, 0).rotateY(-PI / 2), mSteel, { pos: [sx * 0.008, -0.007, 0], rot: [0, -sx * 0.35, 0] });
    else Md.add(C.cbox(K, 0.016, 0.02, 0.13, 0), mSteel, { pos: [sx * 0.01, 0, 0.055], rot: [0, -sx * 0.35, 0] });
  }
  // ---- the legs: a root crank drum at the hip, thin blued-steel femur and tibia (tubes) with a strut along the
  // femur, a brass knuckle and pin at the knee, a steel point
  LEGS.forEach((_, i) => {
    const n = 'leg_' + (i + 1), A = on(n + '_a'), Fm = on(n + '_b'), Tb = on(n + '_c');
    A.add(K.cyl(0.028, 0.028, 0.04, seg(10, 5)), mBrass, { rot: [0, 0, PI / 2] });
    if (L0) A.add(C.cbox(K, 0.012, 0.05, 0.016, 0), mBlue, { pos: [0, 0.03, -0.01] });
    Fm.add(K.cyl(0.014, 0.012, L1, seg(6, 4)), mBlue, { pos: [0, 0, L1 / 2], rot: [PI / 2, 0, 0] });
    if (!L2b) Fm.add(K.cyl(0.006, 0.006, L1 * 0.8, 4), mSteel, { pos: [0, 0.022, L1 * 0.45], rot: [PI / 2 + 0.06, 0, 0], uv: false });
    Tb.add(K.cone(0.014, L2, seg(6, 4)), mBlue, { pos: [0, 0, L2 / 2], rot: [PI / 2, 0, 0] });
    if (!L2b) Tb.add(K.ball(0.02, seg(8, 4), seg(6, 3)), mBrass);
    if (L0) Tb.add(K.cyl(0.006, 0.006, 0.05, 5), mSteel, { rot: [0, 0, PI / 2], uv: false });
    if (L0) Tb.add(K.cone(0.007, 0.05, 5), mSteel, { pos: [0, 0, L2 - 0.02], rot: [PI / 2, 0, 0], uv: false });
  });
  K.light({ bone: 'body', pos: [0, 0.03, 0.34], color: 0xff3020, size: 0.25, day: 0.1, night: 0.6 });
  // sparks off the bite, and a burst of them when the spring lets go
  K.emit('sparks', { bone: 'body', pos: [0, -0.02, 0.38], dir: [0, 0.5, 1], rate: { attack: 6, death: 30 }, life: 0.35, speed: 1.2, spread: 0.6, size: [0.02, 0.02], color: 0xffd080 });
}
