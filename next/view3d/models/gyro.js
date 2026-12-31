// Gyrocopter (Brass Concord): an 1890s flying machine, fragile and daring. An open frame of ash and steel tube braced
// with wire, a closed copper cockpit with a glazed nose (no figures: 30 Dec), a small flash boiler behind it with its stack, a shaft up to
// a rotor of four fabric blades with their ribs showing, a pusher propeller at the tail behind a fabric rudder in the
// owner's colour, two bicycle wheels and a tail skid; the rocket racks and the chin gun bolted on. Built on the model
// contract (MODELS.md) with the Concord parts library. See roster/concord.md, "Gyrocopter".
//
// How it works, as modelled: the boiler's little engine drives the rotor mast through a bevel box at its foot (a
// steel shaft from the engine), and a long shaft along the frame to the pusher at the tail, which also cancels the
// rotor's torque against the rudder. The disc tilts forward in flight, so it flies nose-down. The chin gun swings on
// its bracket (aim); two rockets on a rail either side (Sky Rockets). The model's origin is the frame's centre,
// flown at meta.fly above the ground (its wheels at about 2.8, under the tallest building bulk).
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const FLY = 3.0;
const ROT = 0.55;                       // rotor blade length (disc 1.1 across)
const NB = 4;                           // blades
const MAST = 0.26;                      // the hub above the body's centre
// the rotor turns 0.45 of a half-turn a frame at 30 frames a second (four blades repeat every quarter turn, so a 2 s
// loop of 60 frames holds a whole number of them: 54)
const SPIN = 27 * PI;

export const meta = {
  id: 'gyro', name: 'Gyrocopter', kind: 'unit', faction: 'concord', class: 'medium', radius: 0.45, height: 0.56,
  fly: FLY,
  clips: {
    idle: { dur: 2, loop: true, fps: 30 },          // the hover
    // (4 s: the airframe's wander under the rotor, slow and uneven, would repeat too plainly in 2)
    fly: { dur: 4, loop: true, fps: 30 },
    // one cooldown (cd 0.7): the burst at phase 0
    attack: { dur: 0.7, loop: true, fps: 30, hit: 0 },
    // Sky Rockets (cd 1.5): the machine steadies level, a pair of rockets leaves the rails at phase 0, the next pair is
    // slid on from the wing-root rack by 1.0 s. The engine is to play it for an attack on an aircraft once Sky Rockets
    // is researched (snapshot fl bit 18), and 'attack' otherwise
    rockets: { dur: 1.5, loop: true, fps: 30, hit: 0 },
    death: { dur: 1.6, loop: false, fps: 30 },
  },
  // banking into turns, pitching into climbs; the chin gun follows a third of the aim (within its 20 degrees as
  // the pilot points the nose)
  drivers: [{ bone: 'body', channel: 'steer', axis: [0, 0, 1], rate: 0.6 }, { bone: 'body', channel: 'climb', axis: [1, 0, 0], rate: -0.08 },
    { bone: 'gun', channel: 'aim', axis: [0, 1, 0], rate: 0.3 }],
};

function state(clip, phase, o) {
  const s = { y: 0, p: 0.04, r: 0, yaw: 0, spin: phase * SPIN, recoil: 0, flash: 0, die: -1, rk: 1 };
  const t = o.t || 0;
  if (clip === 'idle') { s.y = 0.03 * Math.sin(phase * TAU); s.r = 0.02 * Math.sin(phase * TAU * 2); }
  else if (clip === 'fly') {
    // under way the fuselage hangs from the rotor's hub like a pendulum: it wanders in a slow uneven figure of eight
    // (roll with a little yaw, the nose nodding against it) and rides the gusts up and down, never still as a model on
    // a string. (The rotor at the hover's rate: twice the phase over the twice-as-long clip)
    const w = phase * TAU;
    s.p = 0.22 + 0.03 * Math.sin(2 * w) + 0.015 * Math.sin(3 * w + 1); s.r = 0.055 * Math.sin(w) + 0.02 * Math.sin(3 * w + 0.4);
    s.yaw = 0.035 * Math.sin(w + 0.7); s.y = 0.03 * Math.sin(2 * w + 0.5) + 0.012 * Math.sin(5 * w); s.spin = phase * SPIN * 2;
  }
  else if (clip === 'attack') {
    // [beasts6] (earlier reviews: the attack was too weak to read.) A strafing burst, one cooldown: through the last
    // quarter the pilot dips the nose onto the mark (the wind-up); at phase 0 the chin gun hammers out three rounds in a
    // fifth of a second, each a flash and a hard recoil, and the light airframe is kicked nose-up, rocked and shaken
    // by them; it settles over the next half and dips again for the next burst. The rotor is driven hard throughout.
    const pulse = (c, w) => Math.max(0, 1 - Math.abs(phase - c) / w), burst = Math.max(pulse(0, 0.06), pulse(0.09, 0.05), pulse(0.18, 0.05));
    const dip = phase > 0.68 ? smooth((phase - 0.68) / 0.27) : 1 - smooth(phase / 0.45), kk = phase < 0.03 ? smooth(phase / 0.03) : Math.exp(-(phase - 0.03) * 6.5);
    s.spin = phase * 12 * PI; s.flash = burst; s.recoil = burst;
    s.p = 0.08 + 0.2 * dip - 0.2 * kk; s.y = 0.05 * kk + 0.015 * kk * Math.sin(phase * TAU * 8);
    s.r = 0.07 * kk * Math.sin(phase * TAU * 4.5); s.yaw = 0.035 * kk * Math.sin(phase * TAU * 7 + 0.5);
  }
  else if (clip === 'rockets') { s.p = 0.0; s.spin = phase * 22 * PI; s.rk = phase < 0.03 ? 1 - phase / 0.03 : smooth((phase - 0.45) / 0.22); s.y = -0.02 * Math.exp(-phase * 8); }
  else if (clip === 'death') {
    // hit, it spins round its mast, noses over and falls to the ground (fly below), the rotor slowing; a blade
    // tears away early and flies off
    const k = clamp(phase / 0.85);
    s.y = -FLY * k * k + 0.12; s.yaw = 7 * k * k; s.p = 0.5 * k; s.r = 0.4 * k; s.die = phase; s.spin = SPIN * 0.5 * (1 - (1 - phase) * (1 - phase));
  }
  void t;
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.position.y = s.y;
  B.body.rotation.set(s.p, s.yaw, s.r);
  B.rotor.rotation.y = s.spin;
  B.tail_rotor.rotation.z = s.spin * 2.3;
  B.gun.position.z -= 0.045 * s.recoil;
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  B.scarf.rotation.x = -0.3 + 0.25 * Math.sin(phase * TAU * 6);
  // the rockets: the fired pair (1 and 3) gone off the rails and slid back on from the rack
  for (const i of [1, 3]) { B['rocket_' + i].scale.setScalar(Math.max(1e-4, s.rk)); B['rocket_' + i].position.z -= 0.15 * (1 - s.rk); }
  if (s.die >= 0) {
    const k = clamp((s.die - 0.12) / 0.6);
    if (k > 0) { B.blade.position.x += 1.4 * k; B.blade.position.y += 0.6 * Math.sin(k * PI) - 0.8 * k * k; B.blade.rotation.set(k * 11, k * 5, k * 7); }
    if (s.die > 0.75) B.blade.scale.setScalar(1e-4);
  }
  if (s.die > 0.86) B.body.position.y = -FLY + 0.12 - 0.05 * smooth((s.die - 0.86) / 0.14);
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L2 = lod === 2, M = K.M, m = C.mats(K);
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.3][lod]));
  const mFlash = M.glow(0xffb050, 3, { ao: 0 });
  const mAsh = M.wood({ color: 0xa88454, rough: 0.7 }), mTube = M.iron({ color: 0x2e333a, metal: 0.85, rough: 0.38 }), mFab = M.cloth(0xa08c66), mTC = M.cloth(0xb0a898, { team: 0.9 });   // (the blades' linen doped a tan: undoped, the four pale blades were a white cross over the owner's ring from the game camera)
  const mCopper = M.copper({ rough: 0.5 });
  K.layer('gyro.disc', { alpha: true, albedo: (c, S) => {
    const h = S / 2, g = c.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, 'rgba(210,200,170,0)'); g.addColorStop(0.15, 'rgba(210,200,170,0.07)'); g.addColorStop(0.62, 'rgba(210,200,170,0.1)');
    g.addColorStop(0.7, 'rgba(225,220,205,0.34)'); g.addColorStop(0.99, 'rgba(225,220,205,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.clearRect(0, 0, S, S); c.fillStyle = g; c.fillRect(0, 0, S, S);
  },
  // the blades' painted tips blur into a broad ring in the owner's colour round the disc: the one large thing of
  // his a gyrocopter shows the game camera, which looks down through the rotor (a fixed red ring here before)
  team: (c, S) => {
    const h = S / 2, g = c.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, '#000'); g.addColorStop(0.66, '#000'); g.addColorStop(0.72, '#fff'); g.addColorStop(1, '#fff');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
  } });
  const mDisc = M.custom({ name: 'gyro.disc', color: 0xffffff, layer: 'gyro.disc', alpha: 'blend', side: 'double', rough: 0.8, grime: 0, ao: 0, team: 1 });
  K.bone('body', { pos: [0, 0, 0] });
  K.bone('rotor', { parent: 'body', pos: [0, MAST + 0.08, -0.02] });
  K.bone('tail_rotor', { parent: 'body', pos: [0, 0.02, -0.8] });
  K.bone('gun', { parent: 'body', pos: [0, -0.15, 0.3] });
  K.bone('flash', { parent: 'gun', pos: [0, 0, 0.2] });
  const RK = [[0.17, 0.08], [0.21, 0.08], [-0.17, 0.08], [-0.21, 0.08]];
  RK.forEach(([x, z], i) => K.bone('rocket_' + (i + 1), { parent: 'body', pos: [x, -0.1, z] }));
  K.bone('blade', { parent: 'rotor' });
  K.bone('scarf', { parent: 'body', pos: [0, 0.38, 0.12] });
  const Bd = C.part(K, 'body', {}, 'body'), on = (b) => C.part(K, b, {}, b);
  const rod = (a, b, r, mat, n = 5) => { if (L2) n = 3; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); Bd.add(K.cyl(r, r, L, n, true), mat, { pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: C.qUp(THREE, d), uv: false }); };

  // the frame: two ash longerons from the nose to the tail, a steel top spar from the mast to the tail, cross struts,
  // wire bracing between them
  const lo = (sx, z) => [sx * (0.12 - 0.11 * Math.max(0, -z - 0.1) / 0.7), -0.1 + 0.1 * Math.max(0, -z - 0.1) / 0.7, z];
  for (const sx of [-1, 1]) { rod(lo(sx, 0.32), lo(sx, -0.1), 0.014, mAsh); rod(lo(sx, -0.1), lo(sx, -0.8), 0.011, mAsh); }
  rod([0, 0.16, -0.06], [0, 0.03, -0.8], 0.01, mTube);
  for (const z of [0.3, 0.05, -0.3, -0.55]) { const a = lo(1, z), b = lo(-1, z); rod(a, b, 0.008, mTube, 4); if (z < 0) { const tz = 0.16 + (0.03 - 0.16) * (-0.06 - z) / (0.74); rod(a, [0, tz, z], 0.006, mTube, 4); rod(b, [0, tz, z], 0.006, mTube, 4); } }
  // the wire bracing: alpha-cut cards (a dark line down a narrow quad, crossed), up close only
  if (L0) {
    K.layer('gyro.wire', { alpha: true, albedo: (c, S) => { c.clearRect(0, 0, S, S); c.fillStyle = '#2a2a2c'; c.fillRect(S * 0.42, 0, S * 0.16, S); } });
    const mWire = M.custom({ name: 'gyro.wire', color: 0xffffff, layer: 'gyro.wire', alpha: 'cutout', side: 'double', metal: 0.6, rough: 0.4, grime: 0 });
    const wire = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), q = C.qUp(THREE, d); for (const sp of [0, PI / 2]) Bd.add(new THREE.PlaneGeometry(0.012, L), mWire, { pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q: q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sp)), uv: false }); };
    for (const [a, b] of [[lo(1, 0.05), lo(-1, -0.3)], [lo(-1, 0.05), lo(1, -0.3)], [lo(1, -0.3), lo(-1, -0.55)], [lo(-1, -0.3), lo(1, -0.55)],
      [[0, MAST + 0.04, -0.02], lo(1, 0.3)], [[0, MAST + 0.04, -0.02], lo(-1, 0.3)], [[0, MAST + 0.04, -0.02], [0, 0.03, -0.8]], [lo(1, -0.1), [0, 0.12, -0.3]], [lo(-1, -0.1), [0, 0.12, -0.3]]]) wire(a, b);
  }
  // the mast: a steel post on a tripod of struts, the bevel box at its foot
  rod([0, -0.08, -0.02], [0, MAST + 0.06, -0.02], 0.02, mTube, 6);
  for (const [x, z] of [[0.12, -0.1], [-0.12, -0.1], [0, 0.12]]) rod([x, -0.1, z], [0, MAST - 0.05, -0.02], 0.007, mTube, 4);
  Bd.add(C.cbox(K, 0.07, 0.06, 0.07, 0), m.dark, { pos: [0, 0.0, -0.02] });
  // the cockpit: a closed nacelle of riveted copper (30 Dec, the owner: no figures on the machines; the open wicker seat
  // with its pilot became a shut cockpit), its nose glazed with a framed windscreen and a round port each side, a band
  // of the owner's colour round its waist, a brass rim where it meets the boiler; the stick and seat are inside
  const glass = M.glass({ color: 0x5a6e78, emissive: 0xffc070, glow: 0.02, night: 0.6 });
  const np = (L2 ? [[0, 0], [0.09, 0.06], [0.1, 0.2], [0.05, 0.33], [0, 0.36]] : [[0, 0], [0.06, 0.012], [0.092, 0.06], [0.104, 0.15], [0.098, 0.23], [0.075, 0.3], [0.04, 0.343], [0, 0.36]]);
  Bd.add(K.lathe(np, seg(14, 6)), mCopper, { pos: [0, -0.035, -0.02], rot: [PI / 2, 0, 0], scale: [1, 1, 1.12] });
  Bd.add(K.cyl(0.108, 0.108, 0.04, seg(14, 6), true), mTC, { pos: [0, -0.035, 0.12], rot: [PI / 2, 0, 0], scale: [1, 1, 1.12] });
  if (!L2) {
    // the windscreen: a raked pane over the nose's top in a brass frame, and the round ports in the flanks
    Bd.add(C.cbox(K, 0.13, 0.085, 0.01, 0), glass, { pos: [0, 0.05, 0.235], rot: [-0.85, 0, 0] });
    Bd.add(C.cbox(K, 0.13, 0.008, 0.012, 0), m.brass, { pos: [0, 0.07, 0.212], rot: [-0.85, 0, 0] });
    for (const sx of [-1, 1]) {
      Bd.add(K.cyl(0.03, 0.03, 0.01, seg(10, 6)), glass, { pos: [sx * 0.098, -0.02, 0.16], rot: [0, 0, PI / 2] });
      if (L0) Bd.add(new THREE.TorusGeometry(0.031, 0.005, 4, 10), m.brass, { pos: [sx * 0.103, -0.02, 0.16], rot: [0, PI / 2, 0], uv: false });
    }
    if (L0) Bd.add(new THREE.TorusGeometry(0.075, 0.006, 4, 14), m.brass, { pos: [0, -0.035, 0.01], scale: [1, 1.12, 1], uv: false });
  }
  // the flash boiler behind the cockpit: a small copper drum with its stack (raked back), the engine and the shafts
  Bd.add(K.cyl(0.065, 0.07, 0.2, seg(12, 6)), mCopper, { pos: [0, 0.0, -0.17] });
  Bd.add(K.cyl(0.02, 0.02, 0.22, seg(8, 4), true), m.dark, { pos: [0, 0.17, -0.21], rot: [-0.35, 0, 0] });
  Bd.add(C.cbox(K, 0.08, 0.06, 0.08, 0), m.dark, { pos: [0.0, -0.08, -0.26] });
  rod([0, -0.04, -0.22], [0, -0.02, -0.06], 0.008, mTube, 4);
  rod([0, -0.07, -0.3], [0, 0.02, -0.78], 0.006, mTube, 4);
  // the undercarriage: two bicycle wheels on forks, a tail skid
  for (const sx of [-1, 1]) {
    Bd.add(new THREE.TorusGeometry(0.075, 0.008, 4, seg(16, 6)), m.dark, { pos: [sx * 0.15, -0.2, 0.18], rot: [0, PI / 2, 0], uv: false });
    if (!L2) Bd.add(K.cyl(0.015, 0.015, 0.02, 6), mTube, { pos: [sx * 0.15, -0.2, 0.18], rot: [0, 0, PI / 2], uv: false });
    rod([sx * 0.15, -0.2, 0.18], lo(sx, 0.2), 0.008, mTube, 4);
  }
  rod([0, -0.02, -0.72], [0, -0.1, -0.78], 0.006, mAsh, 4);
  // the rudder: a fabric fin in the owner's colour on the tail post
  Bd.add(K.extrude([[0, 0], [0.16, 0], [0.12, 0.2], [0.0, 0.17]], 0.006, 0), mTC, { pos: [0, 0.03, -0.62], rot: [0, -PI / 2, 0] });
  // (the fin's outline is drawn forward from its post at z -0.62; each rib runs from the boom to the fin's top edge)
  if (L0) for (const k of [0.04, 0.08, 0.12]) { const top = 0.17 + 0.25 * k; Bd.add(C.cbox(K, 0.01, top, 0.006, 0), mAsh, { pos: [0, 0.03 + top / 2, -0.62 + k] }); }
  if (!L2) Bd.add(C.cbox(K, 0.01, 0.2, 0.01, 0), mAsh, { pos: [0, 0.13, -0.62] });
  // the chin gun on its bracket, the ammunition box beside it; the rocket racks bolted to the longerons
  const G = on('gun');
  G.add(K.cyl(0.014, 0.014, 0.22, seg(8, 4)), m.dark, { pos: [0, 0, 0.08], rot: [PI / 2, 0, 0] });
  G.add(C.cbox(K, 0.045, 0.05, 0.08, 0), m.dark, { pos: [0, 0, -0.03] });
  if (!L2) G.add(C.cbox(K, 0.04, 0.045, 0.06, 0), m.oak || mAsh, { pos: [0.05, 0, -0.03] });
  rod([0, -0.1, 0.3], [0, -0.14, 0.3], 0.01, m.dark, 4);
  on('flash').add(K.cone(0.04, 0.12, 6), mFlash, { pos: [0, 0, 0.06], rot: [PI / 2, 0, 0] });
  for (const sx of [-1, 1]) Bd.add(C.cbox(K, 0.07, 0.012, 0.3, 0), m.dark, { pos: [sx * 0.19, -0.085, 0.06] });
  RK.forEach((_, i) => {
    const R = on('rocket_' + (i + 1));
    R.add(K.cyl(0.016, 0.016, 0.2, seg(8, 4)), m.dark, { rot: [PI / 2, 0, 0] });
    if (!L2) R.add(K.cone(0.016, 0.04, seg(8, 4)), m.brass, { pos: [0, 0, 0.12], rot: [PI / 2, 0, 0] });
  });
  // the rotor: four fabric blades on a brass hub, ribs showing up close, tips in the owner's colour; a faint disc
  const Rt = on('rotor');
  Rt.add(K.cyl(0.035, 0.035, 0.035, seg(10, 5)), m.brass);
  // (blade 0 on a bone of its own: it tears away in the death)
  const Bl = on('blade');
  for (let b = 0; b < NB; b++) {
    const a = b / NB * TAU, cs = Math.cos(a), sn = Math.sin(a), P = b === 0 ? Bl : Rt;
    const put = (geo, mat, r0) => P.add(geo, mat, { pos: [cs * r0, 0.01, -sn * r0], rot: [0, a, 0.05] });
    // (the painted tip a fifth of the blade: a short tip was a few pixels at the game camera)
    put(C.cbox(K, ROT - 0.17, 0.006, 0.075, 0), mFab, (ROT - 0.17) / 2 + 0.045);
    put(C.cbox(K, 0.14, 0.007, 0.075, 0), mTC, ROT - 0.075);
    if (!L2) put(C.cbox(K, ROT - 0.04, 0.012, 0.01, 0), mAsh, ROT / 2 + 0.03);
    // the ribs, standing proud of the fabric on both faces so they show through it
    if (L0) for (let k = 1; k < 7; k++) put(C.cbox(K, 0.006, 0.009, 0.078, 0), mAsh, 0.06 + k * (ROT - 0.12) / 7);
  }
  Rt.add(new THREE.CircleGeometry(ROT, seg(32, 12)), mDisc, { rot: [-PI / 2, 0, 0], pos: [0, 0.01, 0], uv: false });
  // the pusher: two wooden blades
  const Tr = on('tail_rotor');
  Tr.add(C.cbox(K, 0.03, 0.26, 0.012, 0), mAsh, { rot: [0, 0.3, 0] });
  Tr.add(K.cyl(0.015, 0.015, 0.03, 6), m.brass, { rot: [PI / 2, 0, 0], uv: false });
  // a pennant of the owner's colour streaming back from the mast's head (on the bone the pilot's scarf had)
  if (!L2) { const Sc = on('scarf'); Sc.add(C.cbox(K, 0.035, 0.005, 0.18, 0), mTC, { pos: [0.012, 0, -0.09], rot: [0, 0.12, 0] }); if (L0) Sc.add(C.cbox(K, 0.03, 0.005, 0.13, 0), mTC, { pos: [-0.015, -0.01, -0.065], rot: [0.15, -0.15, 0] }); }
  K.light({ bone: 'flash', pos: [0, 0, 0.05], color: 0xffb060, size: 0.6, day: 0.6, night: 0.8, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.02], dir: [0, 0, 1], when: 'shot', size: [0.08, 0.3], color: 0xfff0c0 });
  // a thin trail of smoke from the stack (and a thick one as it falls)
  K.emit('smoke', { bone: 'body', pos: [0, 0.275, -0.25], dir: [0, 0.3, -1], rate: { idle: 4, fly: 6, attack: 5, rockets: 4 }, life: 1.4, speed: 0.5, spread: 0.06, rise: 0.04, size: [0.025, 0.16], color: 0x3a3634, color2: 0x9a9590, alpha: 0.38 });
  K.emit('smoke', { bone: 'body', pos: [0, 0.1, -0.17], dir: [0, 1, 0], rate: { death: 14 }, life: 1.6, speed: 0.4, spread: 0.3, rise: 0.2, size: [0.1, 0.5], color: 0x222020, color2: 0x777370, alpha: 0.7 });
  K.light({ bone: 'body', pos: [0, 0.0, -0.24], color: K.PAL.fire, size: 0.3, day: 0.05, night: 0.6, flicker: 0.5 });
}
