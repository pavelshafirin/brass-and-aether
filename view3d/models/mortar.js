// Siege Mortar (Brass Concord): a steam traction carriage that hauls its own gun, after the road locomotives of the
// late century. A riveted frame on four iron wheels: big spoked driving wheels at the rear with strakes across their
// rims, smaller steering wheels in front on a turning fore-carriage. A short vertical boiler stands between the rear
// wheels with its stack; the short, fat mortar rides amidships on its cradle and toothed elevating arc, laid in a
// travel crutch over the fore-carriage on the march. Built on the model contract (MODELS.md) with the Concord parts
// library's plate scheme. ONE crewman, the gunner (30 Dec, the owner: "remove all the figures except the mortar
// (allthough make it only one and make sure it looks good)"): a whole figure of the Concord's infantry (the same painted
// skin as the Rifleman's, skin_figure.js / skin_dress.js, his bones under the hull), in a tunic of the owner's colour
// and a low kepi. On the march he sits on a sprung seat over the left driving wheel, his boots on a footboard and both
// hands on the steering wheel in front of him; to fight he gets down onto the left platform and serves the gun.
//
// How it works, as modelled: the boiler drives the rear axle (the wheels turn by each side's ground covered, the
// trackL / trackR channels); the fore-carriage swings on its perch by the turn rate (steer). It never fires on its
// wheels. `deploy` (0.8 s): the brake blocks close on the driving wheels, two screw jacks wind down behind the front
// wheels, the recoil spade under the tail swings down and bites, and a round firing baseplate is screwed down
// under the cradle to the ground, so that the shot's recoil goes into the earth (the carriage and the plates are
// pressed in at each shot); the barrel is wound up out of its crutch. `attack` is one cooldown (data.json cd 4.5):
// the shot at `hit` (he stands turned away from it), then the barrel is wound down to 10 degrees, the gunner (on the
// left platform) swings the hinged breech aside, stoops to take a shell from the ready box before him, carries it to
// the breech, rams it, shuts the breech, and the barrel is wound back up. His body is posed by the rig's solver each
// frame (humanoid.js compose: hips, back, legs and arms by IK to the wheel, the lever, the shell), crewPose below. `undeploy` is `deploy` reversed. The clips lay the gun at 57 degrees (a mortar lobs); the
// `range` channel (-1 at the shortest range, 0 the middle, 1 the longest, from opt.channels) turns the cradle by up to
// 12.5 degrees either way by a driver, so 45 to 70.
import * as C from '../parts/concord.js';
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const ramp = (u, a, b) => smooth((u - a) / (b - a));

// ------------------------------------------------------------------ dimensions (tiles, model frame: +z forward, +x left)
const WRAP = 64, fitR = (r) => WRAP / (TAU * Math.round(WRAP / (TAU * r)));   // radii that turn whole in the wrap
const RR = fitR(0.3), XR = 0.4, ZR = -0.34, WR = 0.1;     // driving wheels: radius, x either side, z, rim width
const RF = fitR(0.18), XF = 0.29, ZF = 0.43, WF = 0.075;   // steering wheels, on the fore-carriage
const RW0 = 0.2, RW1 = 0.024;           // the frame's side rails: x either side, half thickness
const FB = 0.36, DECK = 0.44;           // the frame's underside and its deck
const FZ0 = -0.6, FZ1 = 0.6;            // the frame's tail and nose
const TRN = [0, 0.66, 0.0];             // the trunnions (carriage frame)
const BACK = 0.22, FWD = 0.6, BR = 0.125;  // the barrel behind and ahead of the trunnions, the chamber's radius
const E_MARCH = 0.06, E_LOAD = 0.175, E_FIRE = 1.0;     // elevations: in the crutch, loading (10), firing (57: a lob)
const E_RANGE = 0.218;                  // what the range channel adds at +-1 (12.5 degrees: 45 to 70)
const ARC = 0.17, PIN = 0.045, PSI = 1.45; // the elevating arc's radius, the pinion's, the pinion's angle (from down)
const BOIL = { r: 0.15, z: -0.36, y0: DECK, y1: 0.84 };    // the vertical boiler
const STK = [0, BOIL.z - 0.04];         // the stack (x, z) on the boiler's crown
const RACK = [0.275, 0.07];             // the ready box of shells (x, z), on the left of the deck ahead of the loader
const SEAT = [XR, 0.68, ZR + 0.04];     // the gunner's seat, on the left driving wheel's splasher
const WHEEL = [XR, 0.83, -0.1], WN = [0, 0.65, -0.76], WRIM = 0.068;   // his steering wheel: hub, face (toward him), rim
const C0 = [0.24, DECK, -0.1];          // where he stands to serve the gun: on the left platform, behind the ready box
const JK = [0.29, 0.17];                // the screw jacks (x either side, z): behind the front wheels
const SPH = [0, 0.24, -0.6];            // the recoil spade's hinge under the tail
const SP_UP = -PI / 2, SP_DOWN = 0.5;   // stowed forward under the frame, dug in down and back
const SIDES = [[1, 'L'], [-1, 'R']];

export const meta = {
  id: 'mortar', name: 'Siege Mortar', kind: 'unit', faction: 'concord', class: 'medium', radius: 0.6, height: 1.0,
  trackWidth: 2 * XR, trackWrap: WRAP,
  clips: {
    idle: { dur: 6, loop: true, fps: 15 },
    // by ground covered: the engine's beat (four chuffs a turn of the driving wheels)
    walk: { dur: 1, loop: true, frames: 24, dist: TAU * RR / 2 },
    deploy: { dur: 0.8, loop: false, fps: 30 },
    undeploy: { dur: 0.8, loop: false, fps: 30 },
    // one cooldown (data.json cd 4.5): the shot at `hit`, the reload cycle after it; phase 0 is the gun laid and held
    attack: { dur: 4.5, loop: true, fps: 20, hit: 0.02 },
    death: { dur: 2.0, loop: false, fps: 30 },
  },
  states: { attack: { enter: 'deploy', loop: 'attack', exit: 'undeploy' } },
  drivers: [
    // the gun's elevation by range (a channel the game is to supply: -1 shortest, 0 the middle, 1 longest): 45 to 70
    // degrees about the clips' 57; while it is missing (0) the gun lays at the middle
    { bone: 'cradle', channel: 'range', axis: [1, 0, 0], rate: -E_RANGE },
    // the fore-carriage into the turn (steer: + to the left, up to 0.6), and every wheel by its side's ground covered
    { bone: 'fore', channel: 'steer', axis: [0, 1, 0], rate: 0.9 },
    { bone: 'wheelRL', channel: 'trackL', axis: [1, 0, 0], rate: 1 / RR }, { bone: 'wheelRR', channel: 'trackR', axis: [1, 0, 0], rate: 1 / RR },
    { bone: 'wheelFL', channel: 'trackL', axis: [1, 0, 0], rate: 1 / RF }, { bone: 'wheelFR', channel: 'trackR', axis: [1, 0, 0], rate: 1 / RF },
  ],
  channels: ['range'],
};
const ADUR = meta.clips.attack.dur, HIT = meta.clips.attack.hit;
const IW = TAU / meta.clips.idle.dur;

// ------------------------------------------------------------------ motion (pure functions of the clip state)
// The whole machine's state: the carriage (y, z, pitch, roll), the deployment, the gun and the reload.
function state(clip, phase, o) {
  const t = o.t || 0, s = { hy: 0, hz: 0, hp: 0, hr: 0, brake: 0, jack: 0, spade: 0, base: 0, dig: 0, elev: E_MARCH, recoil: 0, flash: 0, breech: 0, lid: 0, shell: -1, die: -1, up: 0, u: null, t, steer: 0 };
  const down = (k) => {
    s.brake = smooth(k / 0.2); s.spade = smooth((k - 0.05) / 0.45); s.jack = smooth((k - 0.1) / 0.5); s.base = smooth((k - 0.25) / 0.5);
    s.elev = E_MARCH + (E_FIRE - E_MARCH) * smooth((k - 0.45) / 0.55);
  };
  if (clip === 'idle') {
    s.hy = 0.002 * Math.sin(t * IW * 30);
  } else if (clip === 'walk') {
    // the engine's beat shakes the carriage a little (four a cycle), the gunner rides it at the wheel
    s.hy = 0.004 * Math.abs(Math.sin(phase * TAU * 2)); s.hp = 0.004 * Math.sin(phase * TAU * 4); s.steer = Math.sin(phase * TAU);
  } else if (clip === 'deploy' || clip === 'undeploy') {
    const k = clip === 'deploy' ? phase : 1 - phase;
    down(k); s.up = k;
  } else if (clip === 'attack') {
    const u = (phase - HIT) * ADUR;      // seconds since the shot (negative: the last instant of the lay)
    down(1);
    // the blast: the carriage and its plates are driven into the ground and rock back; the barrel slams back
    const kick = u < 0 ? 0 : Math.exp(-u * 6) * smooth(u / 0.03);
    s.hy = -0.025 * kick; s.hp = -0.03 * kick * Math.cos(u * 10); s.hz = -0.012 * kick; s.dig = kick;
    s.recoil = u < 0 ? 0 : u < 0.05 ? u / 0.05 : u < 0.12 ? 1 : 1 - smooth((u - 0.12) / 0.28);
    s.flash = u >= 0 && u < 0.08 ? 1 - u / 0.08 : 0;
    const dn = ramp(u, 0.8, 1.6), up = ramp(u, 2.8, 3.8);
    s.elev = E_FIRE + (E_LOAD - E_FIRE) * (dn - up);
    s.breech = ramp(u, 1.7, 1.85) - ramp(u, 2.55, 2.7);
    s.lid = ramp(u, 1.85, 1.95) - ramp(u, 2.3, 2.45);
    s.shell = u < 2.0 ? -1 : u < 2.55 ? (u - 2.0) / 0.55 : -1;
    s.up = 1; s.u = u;
  } else if (clip === 'death') {
    s.die = phase; s.up = 1; s.u = -1;
  }
  return s;
}
const rotX = (y, z, p) => [y * Math.cos(p) - z * Math.sin(p), y * Math.sin(p) + z * Math.cos(p)];

// ------------------------------------------------------------------ the shell's path
// Lifted out of the box, carried in an arc to a point a hand behind the open breech on the bore's line, rammed in.
// Returns its bone's place in the cradle's frame (c, rx) and, for the gunner's hands, its base and axis on the hull.
const STROKE = 0.1;
function shellAt(s) {
  if (s.shell < 0) return null;
  const e = s.elev, lift = clamp(s.shell / 0.6), ram = clamp((s.shell - 0.65) / 0.35), k = smooth(lift);
  const bz = TRN[2] - (BACK + STROKE) * Math.cos(e), by = TRN[1] - (BACK + STROKE) * Math.sin(e), up = Math.sin(lift * PI) * 0.12;
  const x = RACK[0] * (1 - k), y = (DECK + 0.12) * (1 - k) + by * k + up, z = RACK[1] * (1 - k) + bz * k;
  const [cy, cz] = rotX(y - TRN[1], z - TRN[2], e), rx = PI / 2 * smooth(lift / 0.8) + (1 - smooth(lift / 0.8)) * e, a = rx - e;
  const base = [x, y + ram * STROKE * Math.sin(e), z + ram * STROKE * Math.cos(e)];
  return { c: [x, cy, cz + ram * STROKE], rx, ram, lift, base, axis: [0, Math.cos(a), Math.sin(a)] };
}

// ------------------------------------------------------------------ the gunner
// One whole figure in the Concord's infantry dress (the Rifleman's skin and preset; a tunic of the owner's colour, a
// low kepi, a trim moustache), built at the infantry's own size so he stands to the carriage as a man to a road
// locomotive. His bones hang under the hull as `cw.<bone>` from `crew` (at C0, where he stands to serve the gun); his
// pose each frame is a spec in the hull's frame (hips, their turn, the back's bend, the ankles, the hands' grips and
// the bars they hold, where he looks), blended between the moments of his work and solved by the rig's IK.
const CREW_DR = SD.dress({ face: 'trim', coat: { col: 'team', buttons: 5 }, legs: { kind: 'gaiters' }, pouches: [0.042, -0.042], strap: 'braces' });
const CREW_FG = SD.figure('rifleman', CREW_DR);
const CREW_P = SF.preset(CREW_FG);
const FOOT_Y = 0.52;                    // the footboard in front of his seat
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  ry: (a, v) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)],
};
const yawTo = (f, t) => Math.atan2(t[0] - f[0], t[2] - f[2]);
const WT = V3.norm([0, -WN[2], WN[1]]);  // the wheel's in-plane "up" (the rim's tangent at its sides)
// seated at the wheel; ph turns the wheel hand over hand (steering), glance turns his head
function specSit(ph, glance) {
  const grip = (th) => ({ p: V3.add(WHEEL, V3.add(V3.mul([1, 0, 0], WRIM * Math.cos(th)), V3.mul(WT, WRIM * Math.sin(th)))), ax: V3.add(V3.mul([-1, 0, 0], Math.sin(th)), V3.mul(WT, Math.cos(th))) });
  const L = grip(0.35 + 0.3 * ph), R = grip(PI - 0.35 + 0.3 * ph);
  return { pel: [SEAT[0], SEAT[1] + 0.035, SEAT[2] + 0.01], yaw: 0, bend: 0.14, feet: [[SEAT[0] + 0.05, FOOT_Y + 0.025, -0.135], [SEAT[0] - 0.045, FOOT_Y + 0.025, -0.15]], fy: [0.1, -0.05],
    hL: L.p, aL: L.ax, hR: R.p, aR: R.ax, look: [SEAT[0] + glance, 0.8, 1.5] };
}
// standing on the platform at C0: turned to yaw, the hips dropped by drop (knees bent), the back bent by bend
function specStand(yaw, drop, bend, hands, look) {
  const fwd = V3.ry(yaw, [0, 0, 1]), pel = V3.add([C0[0], DECK + 0.3 - drop, C0[2]], V3.mul(fwd, -0.05 * bend));
  const feet = [V3.add([C0[0], DECK + 0.025, C0[2]], V3.ry(yaw, [0.055, 0, 0.01])), V3.add([C0[0], DECK + 0.025, C0[2]], V3.ry(yaw, [-0.05, 0, -0.03]))];
  const rest = (sd) => V3.add(pel, V3.ry(yaw, [sd * 0.105, -0.01, 0.03]));
  const h = hands || {};
  return { pel, yaw, bend, feet, fy: [yaw + 0.15, yaw - 0.2], hL: h.hL || rest(1), aL: h.aL || V3.ry(yaw, [0, 0, 1]), hR: h.hR || rest(-1), aR: h.aR || V3.ry(yaw, [0, 0, 1]), look };
}
function mix(a, b, k) {
  const L = (x, y) => (Array.isArray(x) ? (Array.isArray(x[0]) ? x.map((v, i) => V3.lerp(v, y[i], k)) : x.length === 2 ? [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k] : V3.lerp(x, y, k)) : x + (y - x) * k);
  const o = {}; for (const n in a) o[n] = L(a[n], b[n]); return o;
}
// the breech in the hull's frame at elevation e, opened by b (0 shut, 1 swung aside): the lever's grip and the ring
function breechAt(e, b) {
  const hinge = [BR * 0.95, TRN[1] - (BACK + 0.02) * Math.sin(e), TRN[2] - (BACK + 0.02) * Math.cos(e)];
  const lever = V3.add(hinge, V3.ry(-1.7 * b, [-0.08, 0.02, -0.035])), ring = [0.05, hinge[1] + 0.075, hinge[2] + 0.03];
  return { lever, ring, mouth: [0, hinge[1], hinge[2]] };
}
// the spec for this frame of a clip
function crewSpec(clip, phase, s, sh) {
  const glance = 0.4 * Math.sin((s.t || 0) * 0.7) + 0.25 * Math.sin((s.t || 0) * 1.9);
  const sit = specSit(s.steer, glance);
  const muzzle = [0, 1.2, 0.9];
  const duck = specStand(0.55, 0.03, 0.12, null, [1.2, 0.9, 1.2]);
  if (s.up <= 0) return sit;
  if (s.u === null) {
    // getting down from the seat onto the platform (deploy; undeploy plays it backward): hands off the wheel first,
    // then the hips over and down, the left foot to the platform, then the right
    const k = s.up, kh = smooth((k - 0.02) / 0.35), kp = smooth((k - 0.12) / 0.7), kL = smooth((k - 0.2) / 0.35), kR = smooth((k - 0.48) / 0.4);
    const o = mix(sit, duck, kp);
    o.pel[1] += 0.05 * Math.sin(kp * PI);
    o.hL = V3.lerp(sit.hL, duck.hL, kh); o.hR = V3.lerp(sit.hR, duck.hR, kh); o.aL = V3.lerp(sit.aL, duck.aL, kh); o.aR = V3.lerp(sit.aR, duck.aR, kh);
    o.feet = [V3.add(V3.lerp(sit.feet[0], duck.feet[0], kL), [0, 0.05 * Math.sin(kL * PI), 0]), V3.add(V3.lerp(sit.feet[1], duck.feet[1], kR), [0, 0.05 * Math.sin(kR * PI), 0])];
    o.fy = [sit.fy[0] + (duck.fy[0] - sit.fy[0]) * kL, sit.fy[1] + (duck.fy[1] - sit.fy[1]) * kR];
    return o;
  }
  const u = s.u;
  if (u < 0 || u >= 3.3) return u >= 3.3 ? mix(duck, duck, 0) : duck;
  const br = breechAt(s.elev, s.breech);
  const lever = specStand(yawTo(C0, br.mouth), 0.1, 0.55, { hL: br.ring, aL: [1, 0, 0], hR: br.lever, aR: [0, 1, 0] }, br.mouth);
  const boxP = [RACK[0], DECK + 0.17, RACK[1]];
  const onShell = (base, axis, at, yaw) => {
    const c = V3.add(base, V3.mul(axis, at)), side = V3.norm([Math.cos(yaw), 0, -Math.sin(yaw)]), sx = V3.norm(V3.sub(side, V3.mul(axis, side[0] * axis[0] + side[2] * axis[2])));
    return { hL: V3.add(c, V3.mul(sx, 0.078)), aL: axis, hR: V3.add(c, V3.mul(sx, -0.078)), aR: axis };
  };
  const yb = yawTo(C0, boxP), box = specStand(yb, 0.15, 0.8, onShell([RACK[0], DECK + 0.12, RACK[1]], [0, 1, 0], 0.16, yb), boxP);
  if (u < 1.2) return duck;
  if (u < 1.6) return mix(duck, lever, smooth((u - 1.2) / 0.4));
  if (u < 1.85) return lever;
  if (u < 2.0) return mix(lever, box, smooth((u - 1.85) / 0.15));
  if (sh && u < 2.55) {
    // carrying (hands either side of the shell, turning with it to the breech), then ramming (both hands on its base)
    const kc = smooth((u - 2.0) / 0.35), yaw = yb + (lever.yaw - yb) * kc;
    const o = mix(box, lever, kc);
    const g = u < 2.35 ? onShell(sh.base, sh.axis, 0.16 - 0.1 * smooth((u - 2.2) / 0.15), yaw) : onShell(sh.base, sh.axis, 0.0, yaw);
    if (u >= 2.35) { g.hL = V3.add(V3.lerp(g.hL, sh.base, 0.6), V3.mul(sh.axis, -0.02)); g.hR = V3.add(V3.lerp(g.hR, sh.base, 0.6), V3.mul(sh.axis, -0.02)); }
    Object.assign(o, g, { yaw, look: br.mouth });
    return o;
  }
  if (u < 2.75) return lever;
  return mix(lever, duck, smooth((u - 2.75) / 0.45));
}
// the spec solved on the rig: hips, back, head, then the legs and arms by IK
function crewPose(clip, phase, s, sh) {
  const sp = crewSpec(clip, phase, s, sh), f = (p) => V3.sub(p, C0);
  return H.compose(CREW_P, (B, T) => {
    const { Q, V } = T;
    B.set('root'); B.setW('pelvis', Q.y(sp.yaw), f(sp.pel));
    B.set('spine', Q.x(sp.bend * 0.45)); B.set('chest', Q.x(sp.bend * 0.4));
    B.set('neck', Q.x(-sp.bend * 0.25));
    const hp = B.world('neck').p, d = V.norm(V.sub(f(sp.look), hp)), cq = B.world('chest').q;
    B.setW('head', Q.slerp(cq, Q.aim([0, 0, 1], [0, 1, 0], d, [0, 1, 0]), 0.75));
    B.set('clav_L'); B.set('clav_R');
    for (const [S, sd, i] of [['L', 1, 0], ['R', -1, 1]]) {
      const kp = V3.ry(sp.fy[i], [sd * 0.25, 0, 1]);
      T.legIK(B, S, f(sp.feet[i]), Q.y(sp.fy[i]), null, kp);
      T.armIK(B, S, f(S === 'L' ? sp.hL : sp.hR), S === 'L' ? sp.aL : sp.aR, V3.ry(sp.yaw, [sd * 0.7, -1, -0.3]));
    }
  });
}

let Q = null;
export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o), k = s.die;
  // death: the boiler bursts (the dome blown off), the left front wheel's spokes give way, the carriage lists onto it
  // and the barrel drops out of its lay; the gunner is thrown off
  if (k >= 0) {
    const a = smooth(k / 0.4);
    s.hy = -0.07 * a; s.hr = 0.12 * a; s.hp = 0.08 * a; s.elev = E_MARCH - 0.04 * a; s.breech = 0.7 * smooth((k - 0.2) / 0.2);
  }
  B.hull.position.set(0, s.hy, s.hz);
  B.hull.rotation.set(s.hp, 0, s.hr);
  // deployment: brakes, jacks (their feet wound down to the ground), the spade and the baseplate, all pressed in a
  // little deeper by each blast
  for (const [sd, S] of SIDES) {
    B['brake' + S].position.z -= 0.025 * s.brake;
    B['jack' + S].position.y -= (FB - 0.03) * s.jack + 0.01 * s.dig;
  }
  B.spade.rotation.x = SP_UP + (SP_DOWN - SP_UP) * s.spade;
  B.spade.position.y -= 0.01 * s.dig;
  B.base.position.y -= (FB - 0.04) * s.base + 0.012 * s.dig;
  if (k >= 0) { B.wheelFL.rotation.z = -0.5 * smooth(k / 0.4); B.wheelFL.position.y -= 0.08 * smooth(k / 0.4); }
  // the gun: elevation on the cradle (the range driver adds to it), the pinion turning with it, the barrel's recoil
  B.cradle.rotation.x = -s.elev;
  B.pinion.rotation.x = s.elev * ARC / PIN;
  B.barrel.position.z -= 0.16 * s.recoil;
  B.breech.rotation.y = -1.7 * s.breech;
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  B.flash.rotation.z = (o.t || 0) * 37;
  B.lid.rotation.x = -1.9 * s.lid;
  // the shell (on the cradle, so it follows the lay): lifted out of the box, carried to the open breech, rammed
  const sh = shellAt(s);
  if (!sh) B.shell.scale.setScalar(1e-4);
  else {
    B.shell.position.set(sh.c[0], sh.c[1], sh.c[2]);
    B.shell.rotation.set(sh.rx, 0, 0);
    if (sh.ram > 0.98) B.shell.scale.setScalar(1e-4);
  }
  // the gunner: his whole body from the rig's solver (crewPose), on the bones of his skin under the hull
  const out = crewPose(clip, phase, s, sh);
  for (const n in out) {
    const b = B['cw.' + n]; if (!b) continue;
    const r = out[n];
    b.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    b.position.set(b.userData.p0.x + r.t[0], b.userData.p0.y + r.t[1], b.userData.p0.z + r.t[2]);
  }
  if (k >= 0) {
    const j = clamp(k / 0.4);
    B.crew.position.x += 0.5 * j; B.crew.position.y += 0.25 * Math.sin(j * PI) - 0.7 * j * j; B.crew.rotation.z = -0.8 * j;
    if (k > 0.4) B.crew.scale.setScalar(1e-4);
    const f = clamp(k / 0.45);
    B.dome.position.y += 1.1 * 4 * f * (1 - f) - 0.25 * f; B.dome.position.x -= 0.6 * f; B.dome.rotation.set(f * 9, 0, f * 4);
    if (k > 0.45) B.dome.scale.setScalar(1e-4);
  }
}

// ------------------------------------------------------------------ build
// The gunner's figure: skin_figure.js / skin_dress.js build him as they build a rifleman, through a view of K that
// names his bones `cw.<bone>` under `crew`, and lays his skin and model-space parts where crew stands on the hull
// (C0): the figure is built about its own feet at the origin.
function crewK(K) {
  const pre = (n) => (!n || n === 'root' ? 'crew' : 'cw.' + n), M0 = new K.THREE.Matrix4().makeTranslation(C0[0], C0[1], C0[2]);
  const ren = (w) => { const o = {}; for (const n in w) o[pre(n)] = w[n]; return o; };
  const X = Object.create(K);
  X.bone = (n, o = {}) => K.bone(pre(n), { ...o, parent: pre(o.parent) });
  X.mesh = (g, mat, o = {}) => K.mesh(g, mat, { ...o, bone: pre(o.bone), ...(o.space === 'model' ? { m: o.m ? M0.clone().multiply(o.m) : M0 } : {}) });
  X.skin = (g, mat, w, o = {}) => K.skin(g, mat, typeof w === 'function' ? (i, x, y, z) => ren(w(i, x, y, z)) : { ...w, names: w.names.map(pre) }, { ...o, m: o.m ? M0.clone().multiply(o.m) : M0 });
  return X;
}
// (his skin a level coarser than the carriage from LOD 1 on: at the distances those are drawn a man is a few pixels
// and the carriage's budget is the carriage's)
function crewBuild(K, lod) {
  const X = crewK(K), fl = lod === 0 ? 0 : 2;
  SF.bones(X, CREW_FG);
  SF.skin(X, CREW_FG, fl, { name: 'mortar.gunner', paint: CREW_DR.paint });
  if (lod < 2) SD.kepi(X, CREW_FG, fl, { low: true });
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2, M = K.M;
  const m = Object.assign({}, C.mats(K), { plate: M.plate({ color: 0x77726a, metal: 0.35, rough: 0.7, rep: [1.7, 1.7] }) });
  const mFire = M.glow(K.PAL.fire, 1.6, { night: 4.2, flicker: 0.7, color: 0x1a0a04, rough: 0.5 });
  const mFlash = M.glow(0xff9640, 3.2, { ao: 0 });
  // dull wrought iron: the barrel and the wheels
  const mBarrel = M.iron({ color: 0x48443e, metal: 0.5, rough: 0.82, bump: 1.4 });
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.3][lod]));
  const RIV = new THREE.ConeGeometry(1, 0.55, 3, 1, true).translate(0, 0.2, 0);
  const rv = (P, pts, o = {}) => { if (L0) for (const p of pts) P.add(RIV, o.mat || m.brass, { pos: p, q: C.qUp(THREE, p.n || o.n || [0, 1, 0]), scale: o.r || 0.006, uv: false }); };
  const AX = [0, 0, PI / 2];             // a cylinder's axis turned onto x

  // ---------------------------------------------------------------- bones
  K.bone('hull', { pos: [0, 0, 0] });
  for (const [sd, S] of SIDES) {
    K.bone('wheelR' + S, { parent: 'hull', pos: [sd * XR, RR, ZR] });
    K.bone('brake' + S, { parent: 'hull', pos: [sd * XR, RR + 0.05, ZR + RR + 0.045] });
    K.bone('jack' + S, { parent: 'hull', pos: [sd * JK[0], FB - 0.02, JK[1]] });
  }
  K.bone('fore', { parent: 'hull', pos: [0, RF, ZF] });
  for (const [sd, S] of SIDES) K.bone('wheelF' + S, { parent: 'fore', pos: [sd * XF, 0, 0] });
  K.bone('spade', { parent: 'hull', pos: SPH });
  K.bone('base', { parent: 'hull', pos: [0, FB - 0.02, TRN[2]] });
  K.bone('cradle', { parent: 'hull', pos: TRN });
  K.bone('barrel', { parent: 'cradle' });
  K.bone('breech', { parent: 'barrel', pos: [BR * 0.95, 0, -BACK - 0.02] });
  K.bone('flash', { parent: 'barrel', pos: [0, 0, FWD + 0.04] });
  K.bone('pinion', { parent: 'hull', pos: [-0.2, TRN[1] - ARC * Math.cos(PSI) - PIN * Math.cos(PSI), TRN[2] + (ARC + PIN) * Math.sin(PSI)] });
  K.bone('lid', { parent: 'hull', pos: [RACK[0], DECK + 0.12, RACK[1] - 0.09] });
  K.bone('shell', { parent: 'cradle' });
  K.bone('crew', { parent: 'hull', pos: C0 });
  K.bone('dome', { parent: 'hull', pos: [0, BOIL.y1, BOIL.z + 0.07] });

  const H = C.part(K, 'hull', {}, 'hull');
  const on = (bone, name, pos = [0, 0, 0]) => C.part(K, bone, { pos }, name);

  // ================================================================ the wheels: iron rims, spokes, cast hubs, strakes
  // A wheel in its bone's frame (axis x): the tyre band and its inner flange, the spokes (solid near, an alpha-cut
  // painted disc far), a cast hub with its bolts and a small brass cap; on the driving wheels chevron strakes across
  // the tyre (two bars a pitch, a V that grips and prints a herringbone) and dried mud on the tyre's edges.
  const spokeLayer = (n) => {
    const name = 'mortar.spokes' + n;
    K.layer(name, { alpha: true, albedo: (c, S) => {
      const h = S / 2; c.clearRect(0, 0, S, S); c.fillStyle = '#3a3836'; c.strokeStyle = '#3a3836';
      c.beginPath(); c.arc(h, h, h * 0.97, 0, TAU); c.arc(h, h, h * 0.86, 0, TAU, true); c.fill();
      c.lineCap = 'round';
      for (let i = 0; i < n; i++) { const a = i / n * TAU; c.lineWidth = S * 0.05; c.beginPath(); c.moveTo(h + Math.cos(a) * h * 0.18, h + Math.sin(a) * h * 0.18); c.lineTo(h + Math.cos(a) * h * 0.9, h + Math.sin(a) * h * 0.9); c.stroke(); }
      c.fillStyle = '#4a4642'; c.beginPath(); c.arc(h, h, h * 0.24, 0, TAU); c.fill();
      c.fillStyle = '#9a7a3a'; c.beginPath(); c.arc(h, h, h * 0.08, 0, TAU); c.fill();
    } });
    return M.custom({ name, color: 0xffffff, layer: name, alpha: 'cutout', side: 'double', metal: 0.4, rough: 0.8 });
  };
  const mSpk = { 12: spokeLayer(12), 8: spokeLayer(8) };
  const mMud = M.custom({ name: 'mortar.mud', color: 0x4d3d2c, rough: 1, bump: 1.2 });
  const wheel = (P, r, w, n, strakes) => {
    P.add(K.cyl(r, r, w, L2 ? (n > 8 ? 8 : 6) : seg(24, 8), true), mBarrel, { rot: AX, uv: false, side: L2 ? 'front' : 'double' });
    if (L0) P.add(K.cyl(r - 0.03, r - 0.03, w * 0.9, seg(24, 8), true), m.dark, { rot: AX, uv: false, side: 'double' });
    if (L0) {
      // spokes: flat tapered bars from the hub to the rim, staggered in and out (a dished wheel)
      for (let i = 0; i < n; i++) { const a = i / n * TAU, x = (i % 2 ? 1 : -1) * w * 0.12; P.add(K.tube([[x * 2, Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2], [x, Math.cos(a) * (r - 0.03), Math.sin(a) * (r - 0.03)]], 0.011, { seg: 1, radial: 4 }), m.dark, { uv: false }); }
      // the cast hub: a boss with its flange, six bolt heads and a brass cap
      P.add(K.lathe([[r * 0.22, -w * 0.4], [r * 0.24, -w * 0.25], [r * 0.15, -w * 0.15], [r * 0.14, w * 0.55], [r * 0.1, w * 0.7], [0, w * 0.72]], 10), m.dark, { rot: [0, 0, -PI / 2], uv: false });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; P.add(K.cyl(0.008, 0.008, 0.012, 4), m.steel, { pos: [w * 0.3, Math.cos(a) * r * 0.19, Math.sin(a) * r * 0.19], rot: AX, uv: false }); }
      P.add(K.cyl(r * 0.06, r * 0.08, 0.03, 8), m.brass, { pos: [w * 0.72, 0, 0], rot: AX, uv: false });
    } else {
      // far: the spokes painted on one alpha-cut disc each side of the wheel's middle, and a plain hub
      P.add(new THREE.CircleGeometry(r - 0.01, L1 ? 16 : n > 8 ? 8 : 6), mSpk[n], { rot: [0, PI / 2, 0], uv: false });
      if (L1) P.add(K.cyl(r * 0.16, r * 0.18, w * 1.3, 6), m.dark, { rot: AX, uv: false });
    }
    if (strakes && L0) {
      // chevrons: two bars a pitch, each across half the tyre, meeting at the middle
      const nn = L0 ? strakes : strakes / 3;
      for (let i = 0; i < nn; i++) {
        const a = i / nn * TAU, y = Math.cos(a) * (r + 0.006), z = Math.sin(a) * (r + 0.006);
        if (L0) for (const sx of [-1, 1]) P.add(new THREE.BoxGeometry(w * 0.55, 0.012, 0.022), m.dark, { pos: [sx * w * 0.24, y, z], rot: [-a, sx * 0.45, 0] });
        else P.add(new THREE.BoxGeometry(w * 1.02, 0.012, 0.024), m.dark, { pos: [0, y, z], rot: [-a, 0, 0] });
      }
    }
    // dried mud caked on the tyre's edges and between the strakes, in patches
    if (false && strakes) for (const [a0, al, sx] of [[0.3, 1.2, 1], [2.2, 0.9, -1], [3.6, 1.6, 1], [5.0, 0.8, -1], [4.4, 0.7, -1]]) P.add(new THREE.CylinderGeometry(r + 0.008, r + 0.008, w * 0.3, 8, 1, true, a0, al).rotateZ(PI / 2), mMud, { pos: [sx * w * 0.36, 0, 0], uv: false });
  };
  for (const [sd, S] of SIDES) {
    // (14 pitches of strakes, the rivets at 0.12 and no mud: the triangles went to the gunner)
    wheel(on('wheelR' + S, 'wheelR' + S), RR, WR, 12, 14);
    wheel(on('wheelF' + S, 'wheelF' + S), RF, WF, 8, 0);
    // the splasher over each driving wheel (team colour), and the brake block on its hanger
    H.add(new THREE.CylinderGeometry(RR + 0.04, RR + 0.04, WR + 0.04, L2 ? 4 : L1 ? 6 : 16, 1, true, -PI / 2, PI).rotateZ(PI / 2), m.platePaint, { pos: [sd * XR, RR, ZR], side: 'double' });
    if (!L2) on('brake' + S, 'brake' + S).add(C.cbox(K, 0.06, 0.12, 0.04, 0), m.dark);
    // the rear axle and its horn blocks on the frame
    if (!L2) H.add(C.cbox(K, 0.06, 0.12, 0.1, 0), m.dark, { pos: [sd * (RW0 + 0.05), RR + 0.02, ZR] });
  }
  if (!L2) H.add(K.cyl(0.035, 0.035, 2 * XR, seg(10, 6)), m.steel, { pos: [0, RR, ZR], rot: AX, uv: false });

  // ================================================================ the fore-carriage: axle beam, perch, turntable
  {
    const F = on('fore', 'fore');
    F.add(C.cbox(K, 2 * XF - 0.06, 0.07, 0.08, 0), m.dark);
    if (!L2) F.add(K.cyl(0.05, 0.05, FB - RF, seg(10, 6)), m.dark, { pos: [0, (FB - RF) / 2, 0] });
    if (!L2) F.add(K.cyl(0.13, 0.13, 0.03, seg(16, 8)), m.brass, { pos: [0, FB - RF - 0.015, 0], uv: false });
    // the drag link to the steering (a rod back under the frame)
    if (!L2) F.add(C.cbox(K, 0.02, 0.02, 0.3, 0), m.steel, { pos: [-0.12, 0.05, -0.15] });
  }

  // ================================================================ the frame: two riveted side rails, deck, footplate
  for (const sx of [-1, 1]) {
    H.add(C.cbox(K, 2 * RW1, DECK - FB, FZ1 - FZ0, L0 ? 0.008 : 0), m.plate, { pos: [sx * RW0, (DECK + FB) / 2, (FZ0 + FZ1) / 2] });
    if (!L2) rv(H, C.rivetLine([sx * (RW0 + RW1 + 0.001), DECK - 0.02, FZ0 + 0.04], [sx * (RW0 + RW1 + 0.001), DECK - 0.02, FZ1 - 0.04], [sx, 0, 0], { pitch: 0.12 }), { r: 0.006, mat: m.dark });
    // the side platforms beside the gun (the loader's on the left, the box on it), team-colour valances
    H.add(C.cbox(K, 0.16, 0.025, 0.36, 0), m.plate, { pos: [sx * (RW0 + 0.09), DECK - 0.0125, 0.06] });
    if (!L2) H.add(C.cbox(K, 0.012, 0.07, 0.36, 0), m.platePaint, { pos: [sx * (RW0 + 0.17), DECK - 0.04, 0.06] });
  }
  // the bolsters under the gun's brackets, across the rails (the well between them open for the breech)
  if (!L2) for (const z of [-0.16, 0.15]) H.add(C.cbox(K, 2 * RW0 + 0.05, 0.025, 0.07, 0), m.plate, { pos: [0, DECK - 0.0125, z] });
  // the nose: a cross beam, the deck over the fore-carriage, the travel crutch; the tail: the footplate and the drawbar
  H.add(C.cbox(K, 2 * RW0 + 0.1, 0.1, 0.06, 0), m.platePaint, { pos: [0, (DECK + FB) / 2, FZ1] });
  H.add(C.cbox(K, 2 * RW0, 0.02, 0.32, 0), m.plate, { pos: [0, DECK - 0.01, 0.43] });
  {
    const cz = 0.5, cy = TRN[1] + cz * Math.sin(E_MARCH) - BR * 0.82;
    H.add(C.cbox(K, 0.04, cy - DECK, 0.04, 0), m.dark, { pos: [0, (cy + DECK) / 2, cz] });
    if (!L2) H.add(new THREE.TorusGeometry(0.11, 0.015, 4, seg(10, 6), PI).rotateZ(PI), m.dark, { pos: [0, cy + 0.1, cz], uv: false });
  }
  H.add(C.cbox(K, 2 * RW0 + 0.06, 0.025, 0.2, 0), m.dark, { pos: [0, 0.3, FZ0 - 0.04] });
  H.add(C.cbox(K, 2 * RW0 + 0.06, 0.1, 0.04, 0), m.plate, { pos: [0, 0.35, FZ0 - 0.14] });

  // ================================================================ the boiler, its stack, dome, firedoor; the wheel
  {
    // the boiler lagged in painted cladding in the owner's livery (the largest surface the game camera sees, the
    // carriage being a frame of rails), held by two brass bands: brass on the fittings only
    const mLag = m.platePaint;
    if (L0) H.add(K.cyl(BOIL.r + 0.01, BOIL.r + 0.01, 0.025, 18, true), m.brass, { pos: [0, BOIL.y0 + 0.12, BOIL.z], uv: false });
    H.add(K.cyl(BOIL.r, BOIL.r, BOIL.y1 - BOIL.y0, L2 ? 5 : seg(18, 7)), mLag, { pos: [0, (BOIL.y0 + BOIL.y1) / 2, BOIL.z] });
    if (!L2) H.add(K.cyl(BOIL.r + 0.012, BOIL.r + 0.012, 0.03, seg(18, 8), true), m.brass, { pos: [0, BOIL.y1 - 0.03, BOIL.z], uv: false });
    if (!L2) H.add(K.cyl(BOIL.r * 0.75, BOIL.r + 0.005, 0.05, seg(18, 8)), m.dark, { pos: [0, BOIL.y1 + 0.025, BOIL.z] });
    H.add(K.cyl(0.042, 0.038, 0.2, L2 ? 4 : seg(10, 6), true), m.dark, { pos: [STK[0], BOIL.y1 + 0.13, STK[1]] });
    H.add(K.cyl(0.058, 0.044, 0.04, L2 ? 4 : seg(10, 6), true), m.brass, { pos: [STK[0], BOIL.y1 + 0.24, STK[1]], uv: false });
    if (!L2) on('dome', 'dome').add(K.cyl(0.045, 0.05, 0.08, seg(10, 6)), m.brass, { pos: [0, 0.06, 0] });
    // the firedoor on the boiler's back, over the footplate
    if (!L2) H.add(C.cbox(K, 0.1, 0.08, 0.02, 0), mFire, { pos: [0, BOIL.y0 + 0.09, BOIL.z - BOIL.r - 0.002] });
    // the coal bunker on the footplate left of the driver, heaped with coal
    const mCoal = M.custom({ name: 'mortar.coal', color: 0x161616, rough: 0.55, metal: 0.1, flat: true });
    H.add(C.cbox(K, 0.14, 0.16, 0.14, L0 ? 0.006 : 0), m.dark, { pos: [0.16, DECK + 0.08, -0.56] });
    if (!L2) H.add(new THREE.DodecahedronGeometry(0.06, 0), mCoal, { pos: [0.16, DECK + 0.17, -0.56], scale: [1, 0.55, 1], uv: false });
    if (L0) for (const [x, z] of [[0.11, -0.52], [0.2, -0.6], [0.2, -0.51]]) H.add(new THREE.TetrahedronGeometry(0.025, 0), mCoal, { pos: [x, DECK + 0.17, z], rot: [x * 20, z * 30, 0], uv: false });
    if (L0) H.add(C.cbox(K, 0.012, 0.012, 0.15, 0), m.brass, { pos: [0.16 + 0.07, DECK + 0.155, -0.56] });
    // the water barrel lashed on the right driving wheel's splasher (oak staves, iron hoops), its hose to the injector
    const mOak = m.oak || m.wood;
    H.add(K.cyl(0.085, 0.085, 0.26, L2 ? 5 : seg(12, 6)), mOak, { pos: [-XR, RR + 0.04 + 0.09, ZR + 0.02], rot: [PI / 2, 0, 0] });
    if (L0) for (const z of [-0.09, 0.09]) H.add(K.cyl(0.088, 0.088, 0.016, 12, true), m.dark, { pos: [-XR, RR + 0.04 + 0.09, ZR + 0.02 + z], rot: [PI / 2, 0, 0], uv: false });
    if (L0) for (const z of [-0.06, 0.06]) H.add(C.cbox(K, 0.19, 0.012, 0.02, 0), m.leather || m.dark, { pos: [-XR, RR + 0.04 + 0.175, ZR + 0.02 + z] });
    if (L0) H.add(K.tube([[-XR + 0.06, RR + 0.1, ZR - 0.1], [-0.26, DECK + 0.1, -0.42], [-0.13, DECK + 0.08, -0.4]], 0.012, { seg: 6, radial: 5 }), m.rubber || m.dark, { uv: false });
    // the tools lashed along the right valance: a shovel and a pick, under two leather straps
    if (L0) {
      const tx = -(RW0 + 0.185);
      H.add(K.cyl(0.008, 0.008, 0.34, 5), mOak, { pos: [tx, DECK - 0.02, 0.06], rot: [PI / 2, 0, 0], uv: false });
      H.add(C.cbox(K, 0.008, 0.06, 0.08, 0), m.steel, { pos: [tx, DECK - 0.02, 0.27] });
      H.add(K.cyl(0.008, 0.008, 0.3, 5), mOak, { pos: [tx - 0.004, DECK - 0.06, 0.04], rot: [PI / 2, 0, 0], uv: false });
      H.add(C.cbox(K, 0.01, 0.12, 0.014, 0), m.steel, { pos: [tx - 0.004, DECK - 0.06, -0.11] });
      for (const z of [-0.04, 0.16]) H.add(C.cbox(K, 0.016, 0.09, 0.016, 0), m.leather || m.dark, { pos: [tx + 0.002, DECK - 0.04, z] });
    }
  }

  // ================================================================ deployment: jacks, spade, baseplate
  for (const [sd, S] of SIDES) {
    if (!L2) H.add(C.cbox(K, 0.07, 0.14, 0.07, 0), m.dark, { pos: [sd * JK[0], FB + 0.05, JK[1]] });
    const J = on('jack' + S, 'jack' + S);
    if (!L2) J.add(K.cyl(0.014, 0.014, 0.36, seg(8, 4)), m.steel, { pos: [0, 0.18, 0], uv: false });
    J.add(C.cbox(K, 0.11, 0.03, 0.11, 0), m.dark, { pos: [0, -0.015, 0] });
  }
  {
    const Sp = on('spade', 'spade');
    for (const sx of L2 ? [0] : [-1, 1]) Sp.add(C.cbox(K, L2 ? 0.2 : 0.03, 0.3, 0.04, 0), m.dark, { pos: [sx * 0.12, -0.15, 0] });
    Sp.add(C.cbox(K, 0.46, 0.13, 0.025, 0), mBarrel, { pos: [0, -0.28, -0.01] });
    const Bs = on('base', 'base');
    Bs.add(K.cyl(0.19, 0.2, 0.03, seg(18, 6)), mBarrel, { pos: [0, -0.015, 0] });
    if (!L2) Bs.add(K.cyl(0.02, 0.02, 0.14, seg(8, 4)), m.steel, { pos: [0, 0.07, 0], uv: false });
    if (!L2) H.add(K.cyl(0.04, 0.04, 0.08, seg(8, 4)), m.dark, { pos: [0, FB + 0.0, TRN[2]], uv: false });
  }

  // ================================================================ the cradle, trunnion brackets, arc and pinion motor
  {
    // the brackets (on the hull): two side plates from the deck to the trunnions, a brass cap over each pin
    for (const sx of [-1, 1]) {
      const g = K.extrude([[-0.15, 0], [0.13, 0], [0.05, TRN[1] - DECK], [-0.05, TRN[1] - DECK]], 0.025, 0).rotateY(PI / 2);
      H.add(g, m.plate, { pos: [sx * 0.16, DECK, TRN[2]] });
      if (!L2) H.add(K.cyl(0.035, 0.035, 0.05, seg(12, 6)), m.brass, { pos: [sx * 0.165, TRN[1], TRN[2]], rot: [0, 0, PI / 2], uv: false });
      if (!L2) rv(H, [[sx * 0.18, DECK + 0.05, TRN[2] - 0.08], [sx * 0.18, DECK + 0.05, TRN[2] + 0.07]].map((p) => Object.assign(p, { n: [sx, 0, 0] })), { r: 0.007, mat: m.dark });
    }
    // the cradle (rides with the gun): a trough under the barrel and the trunnion pins
    const Cr = on('cradle', 'cradle');
    Cr.add(C.cbox(K, 0.24, 0.05, 0.42, L0 ? 0.008 : 0), m.dark, { pos: [0, -BR - 0.01, 0.02] });
    if (!L2) for (const sx of [-1, 1]) Cr.add(C.cbox(K, 0.02, 0.1, 0.42, 0), m.dark, { pos: [sx * 0.12, -BR + 0.03, 0.02] });
    if (!L2) Cr.add(K.cyl(0.025, 0.025, 0.36, seg(10, 5)), m.steel, { rot: [0, 0, PI / 2], uv: false });
    // the toothed elevating arc on the cradle's right, round the trunnion axis (meshes with the pinion at angle PSI)
    if (!L2) {
      const a0 = PSI - E_FIRE - E_RANGE - 0.08, a1 = PSI - E_MARCH + 0.12;
      const arc = new THREE.TorusGeometry(ARC, 0.012, 4, seg(14, 6), a1 - a0).rotateZ(a0 - PI / 2).rotateY(-PI / 2);
      // the torus is in the xy plane from angle a0: turned so its angles run from -y toward +z (down, then forward)
      Cr.add(arc, m.brass, { pos: [-0.2, 0, 0], rot: [0, 0, 0], uv: false });
      Cr.add(C.cbox(K, 0.016, 0.02, ARC, 0), m.dark, { pos: [-0.2, -ARC * 0.5 * Math.cos(PSI - 0.6), ARC * 0.5 * Math.sin(PSI - 0.6)], rot: [PI / 2 - (PSI - 0.6), 0, 0] });
      if (L0) for (let i = 0; i < 14; i++) {
        const a = a0 + (a1 - a0) * (i + 0.5) / 14;
        Cr.add(C.cbox(K, 0.02, 0.016, 0.012, 0), m.brass, { pos: [-0.2, -(ARC + 0.012) * Math.cos(a), (ARC + 0.012) * Math.sin(a)], rot: [-a, 0, 0] });
      }
    }
    // the pinion and its little steam motor on the right bracket
    const Pn = on('pinion', 'pinion');
    if (!L2) Pn.add(K.cyl(PIN, PIN, 0.03, L0 ? 10 : 6), m.brass, { rot: [0, 0, PI / 2], uv: false });
    if (L0) for (let i = 0; i < 4; i++) Pn.add(C.cbox(K, 0.034, PIN * 2.1, 0.008, 0), m.dark, { rot: [i * PI / 4, 0, 0] });
    if (!L2) {
      const py = TRN[1] - (ARC + PIN) * Math.cos(PSI), pz = TRN[2] + (ARC + PIN) * Math.sin(PSI);
      if (!L2) H.add(K.cyl(0.03, 0.03, 0.07, seg(10, 6)), m.brass, { pos: [-0.27, py - 0.04, pz], rot: [0, 0, PI / 2], uv: false });
      H.add(C.cbox(K, 0.06, py - DECK - 0.02, 0.05, 0), m.dark, { pos: [-0.27, (py + DECK) / 2 - 0.03, pz] });
    }
  }

  // ================================================================ the barrel: short and fat, wrought iron, brass bands
  // A siege mortar: a thick chamber at the breech, the trunnion band, a chase tapering to a reinforced muzzle swell
  // with a lip, the bore open and dark inside it.
  {
    const G = on('barrel', 'barrel'), sg = L2 ? 6 : L1 ? 8 : 18, BI = 0.072;
    const prof = L2 ? [[0, -BACK], [BR, -BACK], [BR * 1.02, 0.02], [BR * 0.78, FWD - 0.12], [BR * 0.98, FWD], [BI, FWD]]
      : L1 ? [[0, -BACK], [BR * 0.9, -BACK], [BR, -BACK + 0.04], [BR * 1.02, -0.02], [BR * 0.86, 0.1], [BR * 0.76, FWD - 0.15], [BR * 0.96, FWD - 0.06], [BR * 0.93, FWD], [BI, FWD]]
      : [[0, -BACK], [BR * 0.82, -BACK], [BR * 0.97, -BACK + 0.02], [BR, -BACK + 0.05], [BR * 1.02, -0.02], [BR * 0.98, 0.03], [BR * 0.86, 0.1],
        [BR * 0.76, FWD - 0.16], [BR * 0.8, FWD - 0.12], [BR * 0.94, FWD - 0.08], [BR * 0.98, FWD - 0.02], [BR * 0.93, FWD], [BI, FWD]];
    G.add(K.lathe(prof, sg), mBarrel, { rot: [PI / 2, 0, 0], uv: false });
    // the bore: a dark tube going in from the mouth (seen into when the gun is laid toward the camera)
    if (!L2) G.add(K.cyl(BI, BI, 0.2, sg, true), m.soot, { pos: [0, 0, FWD - 0.1], rot: [PI / 2, 0, 0], uv: false, side: 'double' });
    G.add(new THREE.CircleGeometry(BI, sg), m.soot, { pos: [0, 0, FWD - 0.2], uv: false });
    // the bands: one on the chamber, the trunnion band, one behind the swell (dull brass)
    if (!L2) for (const [z, r] of [[-0.12, BR * 1.04], [0.0, BR * 1.06], [FWD - 0.15, BR * 0.82]]) G.add(K.cyl(r, r, 0.035, sg, true), m.brass, { pos: [0, 0, z], rot: [PI / 2, 0, 0], uv: false });
    if (L2) G.add(K.cyl(BR * 1.06, BR * 1.06, 0.05, sg, true), m.brass, { pos: [0, 0, 0], rot: [PI / 2, 0, 0], uv: false });
    rv(G, C.rivetRing([0, 0, -0.07], BR * 1.0, 'z', { count: 10 }), { r: 0.007, mat: m.dark });
    // the breech block, hinged on the right: a brass disc with its lever
    const Bb = on('breech', 'breech');
    if (!L2) Bb.add(K.cyl(BR * 0.82, BR * 0.82, 0.04, seg(14, 6)), m.brass, { pos: [-BR * 0.95, 0, 0], rot: [PI / 2, 0, 0], uv: false });
    if (!L2) Bb.add(C.cbox(K, 0.03, 0.03, 0.05, 0), m.brass, { pos: [-0.01, 0, 0.0] });
    if (!L2) Bb.add(C.cbox(K, 0.11, 0.014, 0.014, 0), m.steel, { pos: [-BR * 0.95 - 0.04, 0, -0.03] });
    // the muzzle flash (scaled to nothing between shots): a cone out of the mouth and a ring of fire round the lip
    const F = on('flash', 'flash');
    if (!L2) {
      F.add(K.cone(0.16, 0.5, seg(10, 6)), mFlash, { pos: [0, 0, 0.24], rot: [PI / 2, 0, 0], uv: false });
      F.add(new THREE.TorusGeometry(0.15, 0.05, 4, seg(10, 6)), mFlash, { pos: [0, 0, 0.0], uv: false });
    }
  }
  // ================================================================ the ready box, the shell, the crew
  {
    const [rx, rz] = RACK;
    H.add(C.cbox(K, 0.11, 0.12, 0.18, L0 ? 0.006 : 0), m.plate, { pos: [rx, DECK + 0.06, rz] });
    on('lid', 'lid').add(C.cbox(K, 0.12, 0.014, 0.19, 0), m.platePaint, { pos: [0, 0.007, 0.095] });
    // the shell being loaded (its own bone): brass case, iron body, nose along +y, filling the bore
    const Sh = on('shell', 'shell');
    if (!L2) Sh.add(K.lathe([[0, 0], [0.064, 0], [0.064, 0.1]], seg(10, 5)), m.brass, { uv: false });
    if (!L2) Sh.add(K.lathe([[0.064, 0.1], [0.068, 0.12], [0.06, 0.22], [0.03, 0.3], [0, 0.31]], seg(10, 5)), m.dark, { uv: false });
    // the gunner's place: a sprung iron seat on its post over the left driving wheel (a dished pan, a low back, the
    // leaf spring under it), the footboard on brackets before it, and the steering wheel on its raked column, its foot
    // on the platform's outer edge (moved here from the footplate: the one man drives and serves the gun)
    const [sx0, sy0, sz0] = SEAT;
    if (L2) H.add(C.cbox(K, 0.14, 0.025, 0.13, 0), m.dark, { pos: [sx0, sy0 - 0.005, sz0] });
    else H.add(K.cyl(0.075, 0.06, 0.025, seg(12, 6)), m.dark, { pos: [sx0, sy0 - 0.005, sz0], scale: [1, 1, 0.9] });
    if (!L2) H.add(C.cbox(K, 0.12, 0.08, 0.018, L0 ? 0.004 : 0), m.dark, { pos: [sx0, sy0 + 0.04, sz0 - 0.07], rot: [-0.25, 0, 0] });
    if (L0) { H.add(C.cbox(K, 0.11, 0.012, 0.02, 0), m.steel, { pos: [sx0, sy0 - 0.03, sz0] }); H.add(K.cyl(0.014, 0.014, 0.08, 6), m.dark, { pos: [sx0, sy0 - 0.07, sz0] }); }
    if (!L2) H.add(C.cbox(K, 0.14, 0.016, 0.08, 0), m.plate, { pos: [sx0, FOOT_Y - 0.008, -0.14] });
    if (L0) for (const sd of [-1, 1]) H.add(C.cbox(K, 0.012, 0.07, 0.012, 0), m.dark, { pos: [sx0 + sd * 0.06, FOOT_Y - 0.045, -0.14] });
    if (!L2) {
      // the column: a short shaft from the hub down through the wheel's boss, its gearbox, and a post down to the platform
      const n = new THREE.Vector3(...WN).normalize(), hub = new THREE.Vector3(...WHEEL), box = hub.clone().addScaledVector(n, -0.12);
      H.add(K.cyl(0.011, 0.011, 0.12, 6), m.dark, { pos: hub.clone().addScaledVector(n, -0.06).toArray(), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n) });
      H.add(C.cbox(K, 0.04, 0.04, 0.04, 0), m.dark, { pos: box.toArray() });
      H.add(K.cyl(0.012, 0.014, box.y - DECK, 6), m.dark, { pos: [box.x - 0.02, (box.y + DECK) / 2, box.z], rot: [0, 0, 0.06] });
      const qw = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      H.add(new THREE.TorusGeometry(WRIM, 0.008, 4, seg(16, 8)), m.dark, { pos: WHEEL, q: qw, uv: false });
      if (L0) for (let i = 0; i < 3; i++) H.add(C.cbox(K, WRIM * 2, 0.006, 0.006, 0), m.dark, { pos: WHEEL, q: qw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), i * PI / 3)) });
      if (L0) H.add(K.cyl(0.016, 0.016, 0.02, 8), m.brass, { pos: WHEEL, q: qw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2)) });
    }
    // the gunner himself: the infantry's painted skin on bones of his own under the hull (crewK)
    crewBuild(K, lod);
  }

  // ================================================================ smoke, steam, fire and light, as data for the FX layer
  const sy = BOIL.y1 + 0.26;
  K.emit('smoke', { bone: 'hull', pos: [STK[0], sy, STK[1]], dir: [0, 1, -0.2], rate: { idle: 1.2, walk: 2.6, attack: 2.2, deploy: 3, undeploy: 3, death: 0 }, life: 2.2, speed: 0.45, spread: 0.1, rise: 0.15, size: [0.1, 0.6], color: 0x2a2624, color2: 0x8a8580, alpha: 0.7 });
  K.emit('steam', { bone: 'dome', pos: [0, 0.12, 0], dir: [0.2, 1, 0], rate: { idle: 0.6, attack: 0.5, death: 8 }, burst: { every: 6, for: 1 }, life: 1.2, speed: 0.5, spread: 0.08, rise: 0.2, size: [0.06, 0.4], color: 0xf4f4f4, color2: 0xd8dde2, alpha: 0.35 });
  // the wreck burns out slowly from the firebox
  K.emit('smoke', { bone: 'hull', pos: [0, BOIL.y0 + 0.2, BOIL.z], dir: [0, 1, 0], rate: { death: 1.2 }, life: 5, speed: 0.25, spread: 0.2, rise: 0.12, size: [0.15, 0.7], color: 0x1e1c1a, color2: 0x6a6660, alpha: 0.6 });
  // dust as the jacks, spade and baseplate go into the ground, and at each shot
  K.emit('dust', { bone: 'root', pos: [0, 0.03, -0.1], dir: [0, 0.3, -1], rate: { deploy: 14, attack: 2 }, life: 1.2, speed: 0.4, spread: 0.6, size: [0.2, 0.7] });
  // the elevating motor's puffs
  K.emit('steam', { bone: 'hull', pos: [-0.31, TRN[1] - (ARC + PIN) * Math.cos(PSI) - 0.04, TRN[2] + (ARC + PIN) * Math.sin(PSI)], dir: [-1, 0.6, 0], rate: { deploy: 6, undeploy: 6, attack: 1.2 }, life: 0.7, speed: 0.6, spread: 0.2, rise: 0.15, size: [0.04, 0.25], color: 0xf4f4f4, color2: 0xd8dde2, alpha: 0.35 });
  // the engine's exhaust beat on the march (from the stack, in puffs)
  K.emit('steam', { bone: 'hull', pos: [0.1, BOIL.y0 + 0.05, BOIL.z + 0.1], dir: [1, 0.2, 0], rate: { walk: 2 }, life: 0.6, speed: 0.4, spread: 0.3, rise: 0.1, size: [0.04, 0.22], color: 0xf4f4f4, color2: 0xd8dde2, alpha: 0.3 });
  K.light({ bone: 'flash', pos: [0, 0, 0.12], color: 0xffb060, size: 1.4, day: 0.9, night: 0.9, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.04], dir: [0, 0, 1], when: 'shot', size: [0.25, 0.9], color: 0xfff0c0 });
  K.light({ bone: 'hull', pos: [0, BOIL.y0 + 0.09, BOIL.z - BOIL.r - 0.08], color: K.PAL.fire, size: 0.5, day: 0.12, night: 0.85, flicker: 0.5 });
  // a lamp on the nose and a tail lamp on the footplate's corner
  if (!L2) H.add(K.cyl(0.03, 0.035, 0.05, seg(10, 6)), m.dark, { pos: [0.24, 0.43, FZ0 - 0.16], rot: [PI / 2, 0, 0], uv: false });
  K.light({ bone: 'hull', pos: [0.24, 0.43, FZ0 - 0.2], color: 0xff6a3a, size: 0.2, day: 0.02, night: 0.5 });
  if (!L2) H.add(K.cyl(0.035, 0.04, 0.06, seg(10, 6)), m.brass, { pos: [0.14, DECK + 0.05, FZ1 - 0.02], rot: [PI / 2, 0, 0], uv: false });
  K.light({ bone: 'hull', pos: [0.14, DECK + 0.05, FZ1 + 0.03], color: K.PAL.lamp, size: 0.3, day: 0.03, night: 0.7 });
}
