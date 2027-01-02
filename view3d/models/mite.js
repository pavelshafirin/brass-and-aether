// Clockwork Mite (Brass Concord): the Spider's family in miniature, a tiny riveted steel casing over a spring on four
// wire legs, one red lens, a lid painted in the owner's colour and a small key behind; dropped by the Skywatch Aerostat.
// It is small enough that only its outline and a glint read, so it is kept cheap. Built on the model contract (MODELS.md). See
// roster/concord.md, "Clockwork Mite".
//
// How it works, as modelled: the Spider's mechanism in small. A spring, two cranks for the diagonal leg pairs (a
// trot: front-left with rear-right, front-right with rear-left), a cam for the pincers. The legs are solved each frame
// like the Spider's (each foot planted for its stance, two-bone IK, knee high). `drop`: it falls curled into a ball
// (legs tucked under the casing), tumbles, lands with a bounce and unfolds.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const fract = (v) => v - Math.floor(v);

const BY = 0.085, HR = 0.07, HY = -0.01, L1 = 0.08, L2 = 0.1, FR = 0.18;
const LEGS = [[0.75, 0], [2.4, 1], [-0.75, 1], [-2.4, 0]];   // angle from ahead (+ left), trot pair
const STRIDE = 0.6, DUTY = 0.5, S = DUTY * STRIDE / 2 * 0.5, LIFT = 0.04;
const DROP_H = 2.4 - BY;              // the drop starts at the Aerostat's rack: a held Mite's centre is balloon.js RACK_H (2.4) up

export const meta = {
  id: 'mite', name: 'Clockwork Mite', kind: 'unit', faction: 'concord', class: 'infantry', radius: 0.25, height: 0.15,
  stride: STRIDE,
  clips: {
    idle: { dur: 2, loop: true, fps: 20 },
    // a diagonal trot, two steps a cycle of 0.3 each (0.6 a cycle: six a second at 3.6)
    walk: { dur: 1, loop: true, frames: 16, dist: STRIDE / 2 },
    attack: { dur: 0.7, loop: true, fps: 30, hit: 0 },
    drop: { dur: 0.6, loop: false, fps: 30 },
    death: { dur: 1.0, loop: false, fps: 30 },
  },
  // the key spins as it runs (a bright flicker of brass at the back: the thing to read it by, with the lens)
  drivers: [{ bone: 'key', channel: 'walk', axis: [0, 0, 1], rate: 9 }],
};

function footAt(u) {
  if (u < DUTY) return [S - 2 * S * u / DUTY, 0];
  const s = (u - DUTY) / (1 - DUTY), e = 0.5 - 0.5 * Math.cos(PI * s);
  return [-S + 2 * S * e, LIFT * Math.sin(PI * s)];
}
function state(clip, phase, o) {
  const t = o.t || 0, s = { by: BY, bz: 0, bp: 0, br: 0, yaw: 0, feet: [], pin: 0.3, curl: 0, key: t * 4 };
  for (const [a] of LEGS) s.feet.push([Math.sin(a) * FR, 0, Math.cos(a) * FR]);
  if (clip === 'idle') {
    // jittery: a quick look about, a tap of a forefoot
    s.yaw = 0.25 * Math.sin(Math.floor(t * 3) * 2.1); const u = fract(t * 1.5);
    s.feet[0][1] = 0.03 * Math.max(0, Math.sin(u * TAU)); s.pin = 0.3 + 0.2 * Math.max(0, Math.sin(t * 11));
  } else if (clip === 'walk') {
    LEGS.forEach(([, g], i) => { const [dz, ly] = footAt(fract(phase + g * 0.5)); s.feet[i][2] += dz; s.feet[i][1] = ly; });
    s.by = BY + 0.006 * Math.cos(phase * TAU * 2); s.br = 0.06 * Math.sin(phase * TAU); s.key = phase * TAU;
  } else if (clip === 'attack') {
    const k = phase < 0.12 ? 1 : 1 - smooth((phase - 0.12) / 0.3);
    s.bz = 0.06 * k; s.bp = -0.2 * k; s.feet[0][1] = s.feet[2][1] = 0.05 * k; s.pin = phase < 0.08 ? 0 : 0.4 * smooth((phase - 0.1) / 0.3);
  } else if (clip === 'drop') {
    // curled and tumbling down from the rack, a bounce on landing, then the legs come out
    const fall = clamp(phase / 0.55), land = clamp((phase - 0.55) / 0.45);
    s.curl = 1 - smooth((phase - 0.6) / 0.4);
    s.by = BY + (phase < 0.55 ? DROP_H * (1 - fall * fall) : 0.06 * Math.sin(land * PI));
    s.bp = phase < 0.55 ? fall * 9 : 0;
  } else if (clip === 'death') {
    // the key stops, the legs splay, it flips onto its back
    const k = smooth(phase / 0.4);
    s.br = PI * k; s.by = BY + 0.08 * Math.sin(k * PI); s.curl = -0.6 * k; s.key = 0;
  }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.position.set(0, s.by, s.bz);
  B.body.rotation.set(s.bp, s.yaw, s.br);
  const air = s.curl !== 0 || clip === 'death';
  LEGS.forEach(([a], i) => {
    const A = B['leg_' + (i + 1) + '_a'], Bb = B['leg_' + (i + 1) + '_b'];
    if (air) {
      // curled or dead: the legs ride with the body, tucked under (curl 1) or splayed stiff (curl < 0)
      A.scale.setScalar(1e-4);
      const T = B['tuck_' + (i + 1)]; T.rotation.set(0, a, 0); T.scale.setScalar(1);
      B['tuckb_' + (i + 1)].rotation.set(s.curl > 0 ? 1.6 * s.curl - 0.3 * (1 - s.curl) : -0.3 + s.curl, 0, 0);
      return;
    }
    B['tuck_' + (i + 1)].scale.setScalar(1e-4);
    const hx = Math.sin(a + s.yaw) * HR, hz = Math.cos(a + s.yaw) * HR + s.bz;
    const hy = s.by + HY - (hz - s.bz) * Math.sin(s.bp) + hx * Math.sin(s.br);
    const [fx, fy, fz] = s.feet[i];
    const dx = fx - hx, dz = fz - hz, h = Math.hypot(dx, dz), dy = fy - hy;
    const yaw = Math.atan2(dx, dz), D = clamp(Math.hypot(h, dy), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.002);
    const a0 = Math.atan2(dy, h), al = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const fa = a0 + al, kx = L1 * Math.cos(fa), ky = L1 * Math.sin(fa), ta = Math.atan2(dy - ky, h - kx);
    A.position.set(hx, hy, hz); A.rotation.set(-fa, yaw, 0, 'YXZ');
    Bb.rotation.set(-(ta - fa), 0, 0);
  });
  B.pin_l.rotation.y = s.pin; B.pin_r.rotation.y = -s.pin;
  B.key.rotation.z = s.key;
}

export function build(K, { lod }) {
  const THREE = K.THREE, L2b = lod === 2, M = K.M, m = C.mats(K);
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.3][lod]));
  const mEye = M.glow(0xff3a20, 3.6, { night: 4.5, color: 0x600a06, rough: 0.1, metal: 0.4 });
  K.bone('body', { pos: [0, BY, 0] });
  LEGS.forEach(([a], i) => {
    const n = 'leg_' + (i + 1);
    K.bone(n + '_a', { pos: [Math.sin(a) * HR, BY + HY, Math.cos(a) * HR] });
    K.bone(n + '_b', { parent: n + '_a', pos: [0, 0, L1] });
    // the same leg as the body carries it, tucked or splayed (shown only while curled, in the air or dead)
    K.bone('tuck_' + (i + 1), { parent: 'body', pos: [Math.sin(a) * HR, HY, Math.cos(a) * HR] });
    K.bone('tuckb_' + (i + 1), { parent: 'tuck_' + (i + 1) });
  });
  K.bone('pin_l', { parent: 'body', pos: [0.025, -0.01, 0.13] });
  K.bone('pin_r', { parent: 'body', pos: [-0.025, -0.01, 0.13] });
  K.bone('key', { parent: 'body', pos: [0, 0.02, -0.15] });
  const Bd = C.part(K, 'body', {}, 'body'), on = (b) => C.part(K, b, {}, b);
  const mCase = M.plate({ color: 0x5e6266, rough: 0.5, rep: [1, 1] }), mWire = M.steel({ rough: 0.4 });
  // the casing: a riveted steel box with a rounded lid over the spring, the lid painted in the owner's colour with a
  // bare steel spine down its middle (26 Dec: with the ring under units gone, the stripe alone was a few pixels and
  // the Mite read as a grey speck with a red light; the painted lid is most of what the game camera sees of it)
  Bd.add(C.cbox(K, 0.15, 0.06, 0.22, L2b ? 0 : 0.012), mCase, { pos: [0, -0.005, 0] });
  Bd.add(K.cyl(0.075, 0.075, 0.2, seg(10, 5), false), m.platePaint, { pos: [0, 0.025, 0], rot: [PI / 2, 0, 0], scale: [1, 0.6, 1] });
  Bd.add(C.cbox(K, 0.026, 0.012, 0.21, 0), mCase, { pos: [0, 0.07, 0] });
  if (!L2b) for (const sx of [-1, 1]) for (const z of [-0.08, 0, 0.08]) Bd.add(K.ball(0.006, 4, 2), m.brass, { pos: [sx * 0.076, 0.0, z] });
  // the lens in a brass bezel at the front
  Bd.add(K.ball(0.026, seg(8, 4), seg(6, 3)), mEye, { pos: [0, 0.012, 0.115] });
  if (!L2b) Bd.add(new THREE.TorusGeometry(0.02, 0.005, 3, 8), m.brass, { pos: [0, 0.01, 0.118] });
  for (const [b, sx] of [['pin_l', 1], ['pin_r', -1]]) if (!L2b) on(b).add(C.cbox(K, 0.008, 0.01, 0.045, 0), mWire, { pos: [sx * 0.008, 0, 0.0], rot: [0, -sx * 0.4, 0] });
  const Ky = on('key');
  // the key: a bright brass butterfly, larger than life so it catches the light at the game's size
  const mKey = M.brass({ rough: 0.25 });
  Ky.add(K.cyl(0.005, 0.005, 0.03, 4), mKey, { rot: [PI / 2, 0, 0], pos: [0, 0, 0.0], uv: false });
  Ky.add(L2b ? C.cbox(K, 0.075, 0.035, 0.006, 0) : K.extrude([[-0.04, -0.018], [-0.01, -0.006], [0.01, -0.006], [0.04, -0.018], [0.04, 0.018], [0.01, 0.006], [-0.01, 0.006], [-0.04, 0.018]], 0.006, 0), mKey, { pos: [0, 0, -0.018] });
  // the legs: walking (solved) and tucked (riding with the body) are the same two segments
  LEGS.forEach((_, i) => {
    const n = 'leg_' + (i + 1);
    // legs: steel rods, a 3-sided section is plenty at this size; stout for a wire (at 0.006 they vanished at the game
    // camera and the Mite was a dot with a red light, no outline of a creature)
    on(n + '_a').add(K.cyl(0.011, 0.011, L1, 3), mWire, { pos: [0, 0, L1 / 2], rot: [PI / 2, 0, 0], uv: false });
    on(n + '_b').add(K.cyl(0.011, 0.005, L2, 3), mWire, { pos: [0, 0, L2 / 2], rot: [PI / 2, 0, 0], uv: false });
    on('tuck_' + (i + 1)).add(K.cyl(0.011, 0.011, L1, 3), mWire, { pos: [0, 0, L1 / 2], rot: [PI / 2, 0, 0], uv: false });
    on('tuckb_' + (i + 1)).add(K.cyl(0.011, 0.005, L2, 3), mWire, { pos: [0, 0, L1 + L2 / 2], rot: [PI / 2, 0, 0], uv: false });
  });
  K.light({ bone: 'body', pos: [0, 0.015, 0.16], color: 0xff3020, size: 0.2, day: 0.2, night: 0.6 });
}
