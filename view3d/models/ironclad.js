// Ironclad (Brass Concord): the main battle tank. A long riveted hull on two track units, a locomotive boiler under
// a copper hump on the engine deck feeding the engine below it, twin exhausts at the rear corners, and a domed brass
// turret with a quick-firing cannon in a sleeve. Built on the model contract (MODELS.md) from the Concord parts
// library (the cannon, stacks, bullseye lamps, safety valve and whistle come from it). No crew shows outside: the
// cupola is shut and the commander looks out through its periscope.
//
// How it works, as modelled: the boiler is fired from the back (the stoker's firebox door glows between the tail
// lamps), its smoke leaves by the two exhausts in their perforated heat shields; the engine drives the toothed
// sprockets at the rear, the belts run forward under six road wheels on sprung bogies, over two return rollers and
// round the idlers in front on their tensioning screws. The turret turns on a brass ring; the gun rides in a mantlet
// on trunnions, slides back in its sleeve when it fires and runs out again, and the breech throws the spent case out
// of a port in the turret's back.
//
// The track belts are one strip of geometry each whose v is the distance along the belt in tiles; their links scroll
// with each side's ground covered (channels trackL / trackR, M.tread), so they stand still on the ground as the tank
// drives and run apart when it turns on the spot. Every wheel turns by a driver on the same channel at 1 / its
// radius; the radii are chosen so a whole number of turns fits the channel's 64-tile wrap and nothing jumps there.
// (The library's track unit, [TRACK], costs 2,624 triangles at LOD 1, so two of them would be more than this kind's
// whole budget, and its belt material does not scroll: the unit here is built to its pattern at a third of the cost.)
//
// Aim: the turret takes the aim channel. The hull rocks on its springs along the line of the gun when it fires: the
// rock is a pitch of `hullRock` between two bones that turn by +aim and -aim about the same upright through the turret
// ring, so the hull itself never turns with the aim but tips about the axis across the gun's line.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const fract = (v) => v - Math.floor(v);

// ------------------------------------------------------------------ dimensions (tiles, model frame: +z forward)
const TX = 0.51, TW = 0.30, TK = 0.05;           // track centre (each side), belt width, link height (a fifth of a road wheel)
const FEN = 0.565;                               // underside of the fenders and of the superstructure
const DECK = 0.80;                               // the deck
const HP = 0.35, TZ = 0.12;                      // the hull's rocking pivot: height, and z (under the turret ring)
const TR = 0.39;                                 // turret wall radius
const TRUN = [0, 0.17, 0.30];                    // the gun's trunnions, turret frame (origin: ring centre on the deck)
const GUN = { length: 1.13, bore: 0.034, travel: 0.2 };
const CUP = [0.16, -0.12];                       // commander's cupola (x, z), turret frame
const STK = [0.36, -0.90];                       // exhausts (x either side, z)
// the track units: the library's [TRACK-U] (C.unitTrack), its numbers worked out here once (C.trackRig) so the
// bogies, fenders and drivers can be placed round them; the unit is shifted along z by ZOFF to put the sprocket at -0.84
const TRK = { length: 1.72, width: TW, sprocket: 0.2, idler: 0.16, wheels: 6, wheel: 0.11, rollers: 2, thick: TK, pitch: 0.07 };
const RIG = C.trackRig(TRK), WRAP = 64, ZOFF = -0.84 - RIG.zs;
const RS = RIG.rs, YS = RIG.ys, ZS = RIG.zs + ZOFF, RI = RIG.ri, YI = RIG.yi, ZI = RIG.zi + ZOFF, RW = RIG.rw, YW = RIG.yw, NW = RIG.n, NR = RIG.rl.length;
const REP = RIG.rep;
const CIRC = [[ZS, YS, RS], [ZI, YI, RI], ...RIG.ws.map((z) => [z + ZOFF, YW, RW]), ...RIG.rl.map((z) => [z + ZOFF, RIG.ytop - RIG.rr, RIG.rr])];

// ------------------------------------------------------------------ meta
export const meta = {
  id: 'ironclad', name: 'Ironclad', kind: 'unit', faction: 'concord', class: 'large', radius: 1.1, height: 1.2,
  stride: 1.6,
  clips: {
    idle: { dur: 6, loop: true, fps: 15 },
    // the body's motion over ground covered (the tracks and wheels run from the channels, not from this clip)
    walk: { dur: 1, loop: true, frames: 32, dist: 1.6 },
    // one cooldown (data.json cd 2.0): the shot at `hit`, the wind-up before it, the recoil, run-out and the case after
    attack: { dur: 2.0, loop: true, fps: 30, hit: 0.1 },
    death: { dur: 2.4, loop: false, fps: 30 },
  },
  aim: [{ bone: 'hullYaw', share: 1 }, { bone: 'hull', share: -1 }, { bone: 'turret', share: 1 }],
  // (the gun's drawn lay held to 8 degrees down: further down, onto a mark near its own hull as the view reckons the
  // angle, the barrel ran into the hull's deck and engine house, 3 cm at 10 degrees and 30 at 40; meta.pitchLim)
  pitchLim: [-0.14, 0.3],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch', 'trackL', 'trackR'],
  trackWidth: 2 * TX, treadRate: REP, trackWrap: WRAP,
};
// the wheels' drivers: every wheel of each unit on its side's channel at 1 / radius (named as the unit names its bones)
for (const S of ['L', 'R']) {
  const ch = S === 'L' ? 'trackL' : 'trackR', pre = 'trk' + S + '.';
  meta.drivers.push({ bone: pre + 'sprocket', channel: ch, axis: [1, 0, 0], rate: 1 / RS }, { bone: pre + 'idler', channel: ch, axis: [1, 0, 0], rate: 1 / RI });
  for (let i = 0; i < NW; i++) meta.drivers.push({ bone: pre + 'wheel' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RW });
  for (let i = 0; i < NR; i++) meta.drivers.push({ bone: pre + 'roller' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rr });
}

// ------------------------------------------------------------------ motion (pure functions of the clip state)
const HIT = meta.clips.attack.hit, ADUR = meta.clips.attack.dur;
const IW = TAU / meta.clips.idle.dur;
// the hull's rock after a shot at time u (s since the shot): kicked back, one rebound, settled
const rockAt = (u) => (u < 0 ? 0 : -0.034 * Math.exp(-u * 3.2) * Math.cos(u * 9.5) * smooth(u / 0.03));
function state(clip, phase, o) {
  const t = o.t || 0, s = { clip, t, ph: phase, hy: 0, hp: 0, hr: 0, rock: 0, tkick: 0, turretYaw: 0, gunP: 0, recoil: 0, look: 0, port: 0, caseK: -1, pen: 0, flash: 0, die: 0 };
  if (clip === 'idle') {
    // the engine ticking over: a fine shudder (30 beats in the loop), the commander's periscope looking round, the turret drifting
    s.hy = 0.0025 * Math.sin(t * IW * 30) + 0.002 * Math.sin(t * IW * 2);
    s.hp = 0.003 * Math.sin(t * IW * 30 + 1);
    s.turretYaw = 0.05 * Math.sin(t * IW) + 0.025 * Math.sin(t * IW * 3 + 1);
    s.gunP = 0.02 * Math.sin(t * IW * 2 + 0.5);
    s.look = 0.9 * Math.sin(t * IW + 0.6) + 0.3 * Math.sin(t * IW * 3);
    s.pen = t * IW;
  } else if (clip === 'walk') {
    // driving: the hull pitches gently as the bogies ride over the ground, a fast rattle from the links
    const p = phase * TAU;
    s.hy = 0.006 * Math.sin(p * 2) + 0.002 * Math.sin(p * 23);
    s.hp = 0.012 * Math.sin(p) + 0.004 * Math.sin(p * 3 + 1);
    s.hr = 0.006 * Math.sin(p * 2 + 0.7);
    s.look = 0.35 * Math.sin(p);
    s.pen = p * 3; s.penK = 1;
  } else if (clip === 'attack') {
    const u = (phase - HIT) * ADUR;                      // seconds since the shot (negative: the wind-up)
    s.look = 0;                                          // in a fight the periscope looks along the gun
    s.gunP = u < 0 ? 0.012 * smooth(-u / 0.2) : 0;
    s.rock = rockAt(u);
    s.hy = u < 0 ? 0 : -0.014 * Math.exp(-u * 4) * smooth(u / 0.03);
    s.tkick = u < 0 ? 0 : -0.02 * Math.exp(-u * 6) * smooth(u / 0.025);
    // the barrel slams back in 0.04 s, the spring runs it out over 0.15-0.6 s
    s.recoil = u < 0 ? 0 : u < 0.04 ? u / 0.04 : u < 0.15 ? 1 : 1 - smooth((u - 0.15) / 0.45);
    s.gunP += u < 0 ? 0 : 0.05 * Math.exp(-u * 5) * smooth(u / 0.03);
    s.flash = u >= 0 && u < 0.06 ? 1 - u / 0.06 : 0;
    // the breech opens as the barrel runs out and throws the case: the port flap swings open, the case tumbles out
    s.port = u < 0.5 ? 0 : u < 0.62 ? smooth((u - 0.5) / 0.12) : u < 1.1 ? 1 : 1 - smooth((u - 1.1) / 0.3);
    s.caseK = u > 0.58 && u < 1.08 ? (u - 0.58) / 0.5 : -1;
    s.pen = phase * TAU * 3; s.penK = u > 0 ? 1.5 * Math.exp(-u * 2) : 0;
  } else if (clip === 'death') {
    s.die = phase;
  }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  // the hull on its springs
  B.hullYaw.position.y += s.hy;
  B.hullYaw.rotation.set(s.hp, 0, s.hr);
  B.hullRock.rotation.x = s.rock;
  B.tbody.rotation.x = s.tkick;
  B.turret.rotation.y = s.turretYaw;
  B.gun.rotation.x = -s.gunP;
  B['cannon.barrel'].translateZ(-GUN.travel * s.recoil);
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  B.flash.rotation.z = (o.t || 0) * 37;
  // the cupola is shut (no one shows outside): the commander looks round through the periscope in its lid
  B.scope.rotation.y = s.look;
  // the case port and the spent case
  B.port.rotation.x = 1.2 * s.port;
  if (s.caseK >= 0) {
    const k = s.caseK;
    B.case.position.set(0.015 * k, 0.11 - 0.05 * k - 0.3 * k * k, -0.42 - 0.32 * k + TR);
    B.case.rotation.set(k * 7, k * 2, 0.3);
  } else B.case.scale.setScalar(1e-4);
  // the pennant streams back and flutters
  const pk = s.penK === undefined ? 0.3 : 0.3 + s.penK;
  for (let i = 0; i < 3; i++) B['pen' + i].rotation.y = (0.18 + 0.1 * i) * pk * Math.sin(s.pen * 2 + i * 1.1) + (s.penK ? 0.15 : 0.0);
  if (clip === 'death') deathPose(B, s.die);
}
// The ammunition goes up: the turret is thrown up off its ring, tumbles and comes down askew on the engine deck; the
// hull drops on broken springs and lists, the gun droops, the cupola lid is blown away.
function deathPose(B, k) {
  const tf = 1.05 / 2.4;                               // the turret's flight, as a share of the clip
  const f = clamp(k / tf), up = 1.35 * 4 * f * (1 - f);
  const land = [0.6, -0.13, -0.3], tumble = [0.18, 0.9, -0.42];
  const bounce = k > tf ? 0.05 * Math.sin(clamp((k - tf) / 0.1) * PI) * (1 - clamp((k - tf) / 0.2)) : 0;
  B.turret.position.x += land[0] * f; B.turret.position.y += land[1] * f + up + bounce; B.turret.position.z += land[2] * f;
  B.turret.rotation.set(tumble[0] * smooth(f) + 0.25 * Math.sin(f * PI), tumble[1] * f, tumble[2] * smooth(f));
  B.gun.rotation.x = 0.16 * smooth(k / 0.6);
  B.lid.position.y += 2.4 * 4 * clamp(k / 0.5) * (1 - clamp(k / 0.5));
  B.lid.position.x += 0.9 * clamp(k / 0.5); B.lid.rotation.set(k * 14, k * 5, 0);
  if (k > 0.5) B.lid.scale.setScalar(1e-4);
  const sag = smooth(k / 0.25);
  B.hullYaw.position.y -= 0.045 * sag + 0.02 * Math.sin(clamp(k / 0.12) * PI);
  B.hullYaw.rotation.set(0.035 * sag - 0.05 * Math.exp(-k * 12) * (k > 0 ? 1 : 0), 0, -0.04 * smooth((k - 0.1) / 0.5));
  B.hullRock.rotation.x = 0;
}

// four links down the canvas (v along the belt): a plate with a raised grouser across it, worn bright where it meets
// the ground, two pin bosses at the edges, dark gaps between the links, flecks of rust and mud
function inset(poly, d) {
  if (!d) return poly;
  let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1, n = poly.length, lines = [];
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty), nx = -ty / l * sg, ny = tx / l * sg; lines.push([a[0] + nx * d, a[1] + ny * d, tx, ty]); }
  return lines.map((L, i) => { const P = lines[(i + n - 1) % n], den = P[2] * L[3] - P[3] * L[2], t = ((L[0] - P[0]) * L[3] - (L[1] - P[1]) * L[2]) / den; return [P[0] + P[2] * t, P[1] + P[3] * t]; });
}

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const THREE = K.THREE, V3 = THREE.Vector3, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2;
  const M = K.M;
  // the library's paint scheme, with the hull's plate a warm gunmetal grey: the kit's iron plate under a clear sky
  // reads blue, and a blue hull is a blue team's colour
  const m = Object.assign({}, C.mats(K), { plate: M.plate({ color: 0x5c5852, metal: 0.35, rough: 0.7, rep: [1.7, 1.7] }) });
  const mFire = M.glow(K.PAL.fire, 1.6, { night: 4.2, flicker: 0.7, color: 0x1a0a04, rough: 0.5 });
  const mTail = M.lamp(0xff3020, 0.25, 2.2);
  const mVisor = M.lamp(K.PAL.lamp, 0.05, 1.4);
  const mFlash = M.glow(0xff9640, 3.2, { ao: 0 });
  const mBlued = M.iron({ color: 0x4a4e56 });
  // the turret's casting: dull gunmetal, rough, a little warmer than the plate
  const mCast = M.iron({ color: 0x5e5a54, metal: 0.55, rough: 0.74, bump: 1.6 });
  const flat = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))));
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // rivet heads: a low three-sided boss (a rivet is a pixel or two even up close), only at LOD 0; further out the
  // plate texture's rivet rows carry them
  const RIV = new THREE.ConeGeometry(1, 0.55, 3, 1, true).translate(0, 0.2, 0);
  const rv = (P, pts, o = {}) => { if (L0) for (const p of pts) P.add(RIV, o.mat || m.brass, { pos: p, q: C.qUp(THREE, p.n || o.n || [0, 1, 0]), scale: o.r || 0.006, uv: false }); };

  // ---------------------------------------------------------------- bones
  K.bone('hullYaw', { pos: [0, HP, TZ] });
  K.bone('hullRock', { parent: 'hullYaw' });
  K.bone('hull', { parent: 'hullRock' });
  K.bone('turret', { parent: 'hull', pos: [0, DECK - HP, 0] });
  K.bone('tbody', { parent: 'turret', pos: [0, 0, -TR] });                 // rocks back on the ring's rear edge at the shot
  K.bone('gun', { parent: 'tbody', pos: [TRUN[0], TRUN[1], TRUN[2] + TR] });
  K.bone('lid', { parent: 'tbody', pos: [CUP[0], 0.505, CUP[1] - 0.1 + TR] });
  K.bone('scope', { parent: 'lid', pos: [0, 0.03, 0.14] });
  K.bone('port', { parent: 'tbody', pos: [0, 0.155, -TR + 0.005 + TR] });
  K.bone('case', { parent: 'tbody', pos: [0, 0.11, -0.42 + TR] });
  K.bone('pen0', { parent: 'tbody', pos: [0.27, 0.86, -0.24 + TR] });
  K.bone('pen1', { parent: 'pen0', pos: [0, 0, -0.075] });
  K.bone('pen2', { parent: 'pen1', pos: [0, 0, -0.075] });


  // parts in model space on the hull; in turret space (origin the ring centre on the deck) on the turret body
  const H = C.part(K, 'hull', { pos: [0, -HP, -TZ] }, 'hull');
  const T = C.part(K, 'tbody', { pos: [0, 0, TR] }, 'turret');
  const on = (bone, name, pos = [0, 0, 0]) => C.part(K, bone, { pos }, name);
  const R = C.part(K, 'root', {}, 'tracks');

  // ================================================================ the track units
  for (const S of ['L', 'R']) {
    const sd = S === 'L' ? 1 : -1;
    // the library's unit track: belt, toothed sprocket, idler, road wheels, return rollers (bones trkL.sprocket ...)
    C.unitTrack(K, 'root', { ...TRK, side: sd, name: 'trk' + S, pos: [sd * TX, 0, ZOFF] });
    // ---- bogies: each pair of wheels on a rocking arm under a leaf spring, hung from a bracket on the hull side
    if (!L2) for (let i = 0; i + 1 < NW; i += 2) {
      const za = CIRC[2 + i][0], zb = CIRC[2 + i + 1][0], zc = (za + zb) / 2, xin = sd * (TX - TW / 2 - 0.012);
      R.add(C.cbox(K, 0.022, 0.05, zb - za + 0.07, 0), m.dark, { pos: [xin, YW + 0.005, zc] });
      R.add(C.cbox(K, 0.05, 0.16, 0.07, 0), m.dark, { pos: [xin - sd * 0.012, YW + 0.1, zc] });
      if (L0) for (let k = 0; k < 4; k++) { const len = (zb - za) * (0.95 - k * 0.17); R.add(new THREE.BoxGeometry(0.03, 0.007, len), m.steel, { pos: [xin, YW + 0.085 + k * 0.009, zc], uv: false }); }
      else R.add(C.cbox(K, 0.03, 0.025, (zb - za) * 0.9, 0), m.steel, { pos: [xin, YW + 0.09, zc] });
    }
    // ---- the idler's yoke and tensioning screw, back to a bracket on the hull
    if (!L2) {
      const xin = sd * (TX - TW / 2 - 0.012);
      R.add(C.cbox(K, 0.02, 0.05, 0.3, L0 ? 0.006 : 0), m.dark, { pos: [xin, YI, ZI - 0.15] });
      R.rod([xin, YI, ZI - 0.2], [xin, YI, ZI - 0.42], 0.011, m.steel, { seg: seg(8, 4) });
      if (L0) { for (let k = 0; k < 2; k++) R.add(K.cyl(0.02, 0.02, 0.018, 6), m.brass, { pos: [xin, YI, ZI - 0.3 - k * 0.06], rot: [PI / 2, 0, 0] }); }
      // the final drive housing at the sprocket's hub, on the hull side
      R.add(K.cyl(0.075, 0.085, 0.05, seg(14, 6)), m.dark, { pos: [sd * (TX - TW / 2 - 0.02), YS, ZS], rot: [0, 0, PI / 2] });
    }
    // ---- the fender over the top run, mudguards over the sprocket and idler, the TC-stripe along its outer edge
    {
      const fy = FEN + 0.008, fz0 = ZS - RS * 0.75, fz1 = ZI + RI * 0.5, cx = sd * (TX + 0.012), w = TW + 0.08;
      H.add(C.cbox(K, w, 0.016, fz1 - fz0, L0 ? 0.005 : 0), m.plate, { pos: [cx, fy, (fz0 + fz1) / 2] });
      for (const [z, dz] of [[fz0, -1], [fz1, 1]]) H.add(C.cbox(K, w, 0.016, 0.16, 0), m.plate, { pos: [cx, fy - 0.055, z + dz * 0.075], rot: [dz * 0.72, 0, 0] });
      if (L0) C.stripe(H, [sd * (TX + TW / 2 + 0.053), fy, fz0], [sd * (TX + TW / 2 + 0.053), fy, fz1], [sd, 0, 0], { w: 0.016 });
      else H.add(new THREE.PlaneGeometry(fz1 - fz0, 0.016), m.paint, { pos: [sd * (TX + TW / 2 + 0.054), fy, (fz0 + fz1) / 2], rot: [0, sd * PI / 2, 0], uv: false });
      if (L0) rv(H, C.rivetLine([sd * (TX + TW / 2 + 0.03), fy + 0.008, fz0 + 0.02], [sd * (TX + TW / 2 + 0.03), fy + 0.008, fz1 - 0.02], [0, 1, 0], { pitch: 0.16 }), { r: 0.006, mat: m.dark });
    }
    // ---- stowage on the fenders: a toolbox on the left, pick and shovel on the right; spare links on both
    if (!L2) {
      const fy = FEN + 0.016;
      if (sd > 0) {
        H.add(C.cbox(K, 0.12, 0.08, 0.3, L0 ? 0.008 : 0), m.paint, { pos: [sd * 0.6, fy + 0.04, -0.45] });
        if (L0) { H.add(C.cbox(K, 0.125, 0.012, 0.305, 0.004), m.dark, { pos: [sd * 0.6, fy + 0.083, -0.45] }); for (const z of [-0.56, -0.34]) H.add(C.cbox(K, 0.13, 0.018, 0.014, 0), m.brass, { pos: [sd * 0.6, fy + 0.05, z] }); }
      } else {
        if (L0) {
          H.rod([sd * 0.58, fy + 0.012, -0.75], [sd * 0.58, fy + 0.012, -0.32], 0.008, m.wood, { seg: 5 });
          H.add(C.cbox(K, 0.06, 0.012, 0.03, 0.003), m.dark, { pos: [sd * 0.58, fy + 0.012, -0.32] });
          H.add(C.cbox(K, 0.012, 0.012, 0.11, 0.003), m.dark, { pos: [sd * 0.58, fy + 0.014, -0.29], rot: [0, 0, 0] });
          H.rod([sd * 0.63, fy + 0.012, -0.3], [sd * 0.63, fy + 0.012, 0.05], 0.008, m.wood, { seg: 5 });
          H.add(C.cbox(K, 0.07, 0.008, 0.1, 0.002), m.steel, { pos: [sd * 0.63, fy + 0.008, 0.1] });
          for (const z of [-0.6, -0.2]) H.add(C.cbox(K, 0.13, 0.012, 0.012, 0), m.leather, { pos: [sd * 0.6, fy + 0.02, z] });
        } else H.add(C.cbox(K, 0.06, 0.016, 0.42, 0), m.wood, { pos: [sd * 0.6, fy + 0.01, -0.3] });
      }
      // spare track links strapped to the front of the fender
      for (let k = 0; k < (L0 ? 3 : 1); k++) H.add(C.cbox(K, 0.24, 0.014, L0 ? 0.062 : 0.2, 0), m.dark, { pos: [sd * TX, FEN + 0.024, 0.62 + (L0 ? k * 0.068 : 0.07)] });
    }
  }

  // ================================================================ the hull
  // the lower hull between the tracks (its sides carry the bogie brackets), the bow plate and the rear plate
  H.add(C.cbox(K, 2 * (TX - TW / 2 - 0.01), FEN - 0.14, 2.0, 0), m.plate, { pos: [0, (FEN + 0.14) / 2, -0.03] });
  {
    // the bow: a sloped nose plate from the glacis foot down to the belly
    const w = 2 * (TX - TW / 2 - 0.01);
    const g = flat([[-w / 2, -0.215], [w / 2, -0.215], [w / 2, 0.215], [-w / 2, 0.215]]);
    H.add(L2 ? g : C.cbox(K, w, 0.43, 0.03, 0.006), m.plate, { pos: [0, 0.37, 1.0], rot: [-0.17, 0, 0] });
    if (!L2) for (const sx of [-1, 1]) {          // tow hooks
      H.add(new THREE.TorusGeometry(0.028, 0.009, L0 ? 6 : 3, L0 ? 10 : 6, PI * 1.3), m.dark, { pos: [sx * 0.2, 0.25, 1.06], rot: [0, PI / 2, -0.6] });
      H.add(C.cbox(K, 0.04, 0.05, 0.04, 0), m.dark, { pos: [sx * 0.2, 0.28, 1.04] });
    }
  }
  // the superstructure: deck, glacis and rear plate as one riveted plate body over the tracks
  const PROF = [[-1.03, FEN], [-0.995, DECK], [0.6, DECK], [1.04, FEN + 0.01]];
  {
    const bev = L2 ? 0 : 0.02, sh = inset(PROF, bev);
    const g = K.extrude(sh, 1.0 - 2 * bev, bev, 1).rotateY(-PI / 2);
    H.add(g, m.plate, {});
  }
  // the glacis: a painted plate over the slope, the driver's visor under its hood on the left
  {
    const a = PROF[2], b = PROF[3], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(a[1] - b[1], b[0] - a[0]);
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const pz = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const nrm = [Math.sin(ang), Math.cos(ang)];          // the glacis' outward normal (z, y)
    H.add(C.cbox(K, 0.94, 0.014, len - 0.05, L2 ? 0 : 0.005), m.platePaint, { pos: [0, mid[1] + nrm[1] * 0.008, mid[0] + nrm[0] * 0.008], rot: [ang, 0, 0] });
    if (L0) for (const x of [-0.44, 0.44]) rv(H, C.rivetLine([x, pz(0.06)[1] + nrm[1] * 0.024, pz(0.06)[0] + nrm[0] * 0.024], [x, pz(0.94)[1] + nrm[1] * 0.024, pz(0.94)[0] + nrm[0] * 0.024], [0, nrm[1], nrm[0]], { pitch: 0.08 }), { r: 0.006, mat: m.dark });
    // the visor hood: an armoured box with a slit, the driver's lamp behind it faint at night
    const vp = pz(0.28);
    if (!L2) {
      H.add(C.cbox(K, 0.24, 0.085, 0.13, L0 ? 0.012 : 0), m.plate, { pos: [0.22, vp[1] + 0.05, vp[0]], rot: [ang * 0.3, 0, 0] });
      H.add(new THREE.PlaneGeometry(0.16, 0.016), mVisor, { pos: [0.22, vp[1] + 0.06, vp[0] + 0.068], uv: false });
      if (L0) { H.add(C.cbox(K, 0.2, 0.01, 0.03, 0.002), m.dark, { pos: [0.22, vp[1] + 0.088, vp[0] + 0.07] }); }
    } else H.add(new THREE.BoxGeometry(0.24, 0.08, 0.12), m.plate, { pos: [0.22, vp[1] + 0.05, vp[0]] });
    // two caged headlamps at the glacis' foot
    for (const sx of [-1, 1]) {
      const p = pz(0.82);
      if (!L2) {
        // [LAMP-B]: a brass drum on a yoke, the lens in front under a hood, a wire cage over it (ground vehicles)
        const lx = sx * 0.38, ly = p[1] + 0.07, lz = p[0] - 0.01, r = 0.036, sg = seg(12, 6);
        H.add(K.cyl(r, r, 0.06, sg, true), m.brass, { pos: [lx, ly, lz], rot: [PI / 2, 0, 0], uv: false });
        H.add(K.lathe([[r, 0], [r * 0.7, 0.018], [0, 0.024]], sg), m.brass, { pos: [lx, ly, lz - 0.03], rot: [-PI / 2, 0, 0], uv: false });
        H.add(new THREE.CircleGeometry(r * 0.9, sg), m.lamp, { pos: [lx, ly, lz + 0.031], uv: false });
        H.add(new THREE.BoxGeometry(0.012, 0.05, 0.03), m.dark, { pos: [lx, ly - 0.035, lz] });
        if (L0) {
          H.add(new THREE.CylinderGeometry(r * 1.1, r * 1.1, 0.03, 8, 1, true, -PI / 2, PI), m.dark, { pos: [lx, ly, lz + 0.04], rot: [PI / 2, 0, 0], uv: false, side: 'double' });
          for (const a of [-0.5, 0.5]) H.add(new THREE.TorusGeometry(r * 0.95, 0.0025, 3, 6, PI), m.dark, { pos: [lx, ly, lz + 0.035], rot: [0, PI / 2, a * 0.6 + PI / 2], uv: false });
        }
        K.light({ bone: 'hull', pos: [lx, ly - HP, lz + 0.05 - TZ], color: K.PAL.lamp, size: 0.4, day: 0.05, night: 1 });
      } else H.add(K.cyl(0.04, 0.04, 0.06, 6), m.brass, { pos: [sx * 0.38, p[1] + 0.07, p[0]], rot: [PI / 2, 0, 0] });
    }
  }
  // the hull's top edges and sides: rivet rows (up close), lifting eyes
  if (L0) {
    for (const sx of [-0.5, 0.5]) rv(H, C.rivetLine([sx * 1.002, DECK - 0.02, -0.98], [sx * 1.002, DECK - 0.02, 0.58], [Math.sign(sx), 0, 0], { pitch: 0.12 }), { r: 0.006, mat: m.dark });
    for (const sx of [-0.5, 0.5]) rv(H, C.rivetLine([sx * 1.002, FEN + 0.03, -0.98], [sx * 1.002, FEN + 0.03, 0.9], [Math.sign(sx), 0, 0], { pitch: 0.12 }), { r: 0.006, mat: m.dark });
    for (const [x, z] of [[0.44, 0.52], [-0.44, 0.52], [0.44, -0.97], [-0.44, -0.97]]) H.add(new THREE.TorusGeometry(0.02, 0.006, 3, 6), m.dark, { pos: [x, DECK + 0.018, z], rot: [0, PI / 2, 0] });
  }
  // a broad band of the owner's paint along each side of the superstructure, between the rivet rows (the side the
  // game camera sees of a tank going east or west)
  for (const sx of [-1, 1]) H.add(new THREE.PlaneGeometry(1.5, 0.13), m.platePaint, { pos: [sx * 0.503, (FEN + DECK) / 2 + 0.008, -0.2], rot: [0, sx * PI / 2, 0], uv: false });
  // the turret ring on the deck: a brass race with bolt heads
  H.add(K.lathe(L2 ? [[TR + 0.03, 0], [TR + 0.02, 0.025]] : [[TR + 0.04, 0], [TR + 0.04, 0.012], [TR + 0.02, 0.028], [TR - 0.02, 0.028]], seg(40, 8)), m.brass, { pos: [0, DECK, TZ], uv: false });
  if (L0) rv(H, C.rivetRing([0, DECK + 0.012, TZ], TR + 0.03, 'y', { count: 24, face: 1 }), { r: 0.006, mat: m.steel });

  // ---- the engine deck: louvred plates either side of the boiler hump
  for (const sx of [-1, 1]) {
    const z0 = -0.8, z1 = -0.36, x0 = 0.19, x1 = 0.47, cx = sx * (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    // (the plates painted in the owner's colour, the louvres dark in them: the engine deck reads as his from above)
    H.add(C.cbox(K, w, 0.016, d, L2 ? 0 : 0.004), m.platePaint, { pos: [cx, DECK + 0.008, cz] });
    if (L0) {
      for (let k = 0; k < 6; k++) H.add(C.cbox(K, w * 0.6, 0.008, 0.026, 0), m.dark, { pos: [cx, DECK + 0.02, z0 + 0.08 + k * 0.055], rot: [0.5, 0, 0] });
      H.add(C.cbox(K, w * 0.64, 0.006, 6 * 0.055 + 0.02, 0), m.soot, { pos: [cx, DECK + 0.0165, z0 + 0.08 + 2.5 * 0.055] });
      for (const z of [z0 + 0.03, z1 - 0.03]) H.add(C.cbox(K, 0.05, 0.01, 0.018, 0), m.brass, { pos: [sx * (x1 - 0.04), DECK + 0.02, z] });
    } else if (L1) H.add(new THREE.PlaneGeometry(w * 0.6, 0.33), m.soot, { pos: [cx, DECK + 0.0175, z0 + 0.22], rot: [-PI / 2, 0, 0], uv: false });
  }
  // ---- the boiler: a copper hump along the engine deck (the boiler's upper third), bands, a steam dome with the
  // Ramsbottom safety valve behind it and the whistle; the smokebox end against the turret, the firebox at the back
  const BZ0 = -0.97, BZ1 = -0.38, BR = 0.15;
  {
    const sg = seg(24, 6);
    H.add(new THREE.CylinderGeometry(BR, BR, BZ1 - BZ0, sg, 1, true, PI / 2, PI), m.copper, { pos: [0, DECK, (BZ0 + BZ1) / 2], rot: [PI / 2, 0, 0], uv: false });
    // (an open half drum: its ends closed by flat plates)
    for (const z of [BZ0, BZ1]) H.add(new THREE.CircleGeometry(BR, sg, 0, PI), z > -0.5 ? m.dark : m.copper, { pos: [0, DECK, z], rot: [0, z > -0.5 ? 0 : PI, 0], uv: false });
    if (!L2) for (const z of [BZ0 + 0.04, -0.67, BZ1 - 0.04]) H.add(new THREE.CylinderGeometry(BR + 0.008, BR + 0.008, 0.026, sg, 1, true, PI / 2, PI), m.brass, { pos: [0, DECK, z], rot: [PI / 2, 0, 0], uv: false });
    else H.add(new THREE.CylinderGeometry(BR + 0.006, BR + 0.006, 0.03, 6, 1, true, PI / 2, PI), m.brass, { pos: [0, DECK, -0.67], rot: [PI / 2, 0, 0], uv: false });
    const dome = K.lathe(L0 ? [[0.07, 0], [0.068, 0.04], [0.062, 0.07], [0.05, 0.09], [0.03, 0.1], [0, 0.104]] : [[0.07, 0], [0.065, 0.06], [0.04, 0.095], [0, 0.104]], seg(16, 6));
    H.add(dome, m.brass, { pos: [0, DECK + BR - 0.02, -0.56], uv: false });
    if (!L2) {
      const y = DECK + BR - 0.01, z = -0.82;
      H.add(K.cyl(0.05, 0.055, 0.025, seg(12, 6)), m.brass, { pos: [0, y + 0.012, z], scale: [1.5, 1, 1], uv: false });
      for (const x of [-0.032, 0.032]) H.add(K.lathe([[0.015, 0], [0.015, 0.06], [0.02, 0.065], [0.02, 0.08], [0, 0.085]], seg(10, 5)), m.brass, { pos: [x, y + 0.024, z], uv: false });
      H.add(C.cbox(K, 0.11, 0.01, 0.014, 0), m.dark, { pos: [0, y + 0.112, z] });
      if (L0) H.add(K.cyl(0.008, 0.008, 0.05, 6), m.steel, { pos: [0, y + 0.075, z] });
    }
    if (!L2) C.whistle(K, 'hull', { pos: [0.06, DECK + BR - 0.02 - HP, -0.47 - TZ], scale: 0.85 });
    if (L0) for (const z of [-0.9, -0.73, -0.6, -0.44]) rv(H, C.rivetRing([0, DECK, z], BR + 0.002, 'z', { count: 16 }).filter((p) => p[1] > DECK + 0.01), { r: 0.005, mat: m.dark });
  }
  // the machine flue ([STACK-F], the library's profile at this kind's segment counts): an iron flue with two brass
  // collars, a flared crown, a spark arrester of crossed hoops over a soot-black mouth, on a base flange
  function stackF(P, at) {
    const [x, y, z] = at, r = 0.05, Hs = 0.31, sg = seg(14, 6);
    P.add(K.lathe(L0 ? [[0.064, 0.0], [0.064, 0.03], [r, 0.05], [r * 0.97, Hs - 0.06], [r + 0.017, Hs - 0.022], [r + 0.024, Hs], [r + 0.015, Hs + 0.004], [r * 1.02, Hs - 0.015]] : [[0.064, 0.0], [r, 0.05], [r * 0.97, Hs - 0.06], [r + 0.024, Hs], [r * 1.02, Hs - 0.015]], sg), m.dark, { pos: [x, y, z], uv: false });
    if (L0) P.add(K.lathe([[0.06, 0.02], [0.1, 0.004], [0.1, -0.01], [0.06, -0.01]], sg), m.dark, { pos: [x, y, z], uv: false });
    for (const h of (L0 ? [0.07, Hs - 0.08] : [Hs - 0.08])) P.add(new THREE.TorusGeometry(r + 0.002, 0.01, L0 ? 4 : 3, L0 ? 12 : 7), m.brass, { pos: [x, y + h, z], rot: [PI / 2, 0, 0], uv: false });
    P.add(new THREE.CircleGeometry(r * 1.02, sg), m.soot, { pos: [x, y + Hs - 0.014, z], rot: [-PI / 2, 0, 0], uv: false });
    if (L0) for (const a of [0, PI / 2]) P.add(new THREE.TorusGeometry(r * 1.1, 0.004, 3, 8, PI), m.dark, { pos: [x, y + Hs - 0.004, z], rot: [0, a, 0], uv: false });
  }
  // ---- the exhausts at the rear corners: machine flues in perforated heat shields
  for (const sx of [-1, 1]) {
    const x = sx * STK[0], z = STK[1];
    if (!L2) {
      stackF(H, [x, DECK, z]);
      const sh = K.cyl(0.072, 0.072, 0.19, seg(12, 6), true);
      H.add(sh, m.dark, { pos: [x, DECK + 0.14, z], uv: false, side: 'double' });
      if (L0) for (let i = 0; i < 3; i++) for (let j = 0; j < 7; j++) { const a = (j + (i % 2) * 0.5) / 7 * TAU, y = DECK + 0.08 + i * 0.05; H.add(new THREE.CircleGeometry(0.012, 4), m.soot, { pos: [x + Math.cos(a) * 0.0725, y, z + Math.sin(a) * 0.0725], q: new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(Math.cos(a), 0, Math.sin(a))), uv: false }); }
      if (!L2) for (const y of [0.05, 0.235]) H.add(new THREE.TorusGeometry(0.073, 0.006, 3, seg(12, 6)), m.brass, { pos: [x, DECK + y, z], rot: [PI / 2, 0, 0], uv: false });
    } else {
      H.add(K.lathe([[0.072, 0], [0.072, 0.24], [0.055, 0.26], [0.065, 0.32], [0.0, 0.31]], 6), m.dark, { pos: [x, DECK, z], uv: false });
      H.add(K.cyl(0.075, 0.075, 0.03, 6, true), m.brass, { pos: [x, DECK + 0.235, z] });
    }
  }
  // ---- the rear plate: the firebox door glowing through its grate between two red tail lamps
  {
    const zr = -1.03 + 0.004, yd = 0.68;
    if (!L2) {
      H.add(K.cyl(0.085, 0.085, 0.02, seg(20, 8)), m.dark, { pos: [0, yd, zr - 0.008], rot: [PI / 2, 0, 0] });
      for (const y of [-0.04, 0, 0.04]) H.add(C.cbox(K, 0.11, 0.018, 0.01, 0), mFire, { pos: [0, yd + y, zr - 0.02] });
      if (L0) { for (const y of [-0.06, -0.02, 0.02, 0.06]) H.add(C.cbox(K, 0.13, 0.012, 0.012, 0), m.dark, { pos: [0, yd + y, zr - 0.026] }); H.add(new THREE.TorusGeometry(0.085, 0.008, 4, 20), m.brass, { pos: [0, yd, zr - 0.02] }); }
      for (const sx of [-1, 1]) {
        H.add(K.cyl(0.026, 0.03, 0.03, seg(12, 6)), m.brass, { pos: [sx * 0.38, yd + 0.04, zr - 0.012], rot: [PI / 2, 0, 0] });
        H.add(new THREE.CircleGeometry(0.022, seg(12, 6)), mTail, { pos: [sx * 0.38, yd + 0.04, zr - 0.028], rot: [0, PI, 0], uv: false });
      }
      // the coal bunker's hatch and the stoker's step
      H.add(C.cbox(K, 0.22, 0.12, 0.02, L0 ? 0.004 : 0), m.plate, { pos: [-0.2, 0.36, -1.0] });
      if (L0) H.add(C.cbox(K, 0.3, 0.015, 0.08, 0.004), m.dark, { pos: [0, 0.22, -1.04] });
    } else {
      H.add(flat([[-0.06, -0.05], [0.06, -0.05], [0.06, 0.05], [-0.06, 0.05]]), mFire, { pos: [0, yd, zr - 0.01], rot: [0, PI, 0], uv: false });
    }
  }

  // ================================================================ the turret (turret frame: origin the ring centre on the deck)
  {
    const sg = seg(24, 8);
    // the wall: riveted plate, a skirt over the ring
    T.add(K.lathe(L2 ? [[TR + 0.01, 0.0], [TR, 0.2]] : [[TR + 0.012, 0.0], [TR + 0.012, 0.02], [TR, 0.03], [TR - 0.004, 0.15], [TR, 0.152]], sg), m.plate, {});
    // the TC band between dark iron beads (dark edging, not brass, beside the paint: a yellow owner's paint and the
    // brass are near in hue and must part by value), and over it a cast gunmetal dome, flattened (no mirror on a war machine)
    T.add(K.cyl(TR + 0.003, TR + 0.002, 0.05, sg, true), m.paint, { pos: [0, 0.175, 0], uv: false });
    if (!L2) for (const y of [0.15, 0.2]) T.add(new THREE.TorusGeometry(TR + 0.004, 0.006, 3, sg), m.dark, { pos: [0, y, 0], rot: [PI / 2, 0, 0], uv: false });
    // The dome's shoulder is painted in the owner's colour down to the band, the crown left bare cast: from the game
    // camera, which looks down on it, the turret is a ring of his colour round a dark boss, the mark that tells whose
    // tank this is in a mixed line (the band alone was a hairline from above)
    const DP = [[TR, 0.2], [TR - 0.006, 0.24], [TR - 0.03, 0.28], [TR - 0.08, 0.315], [TR - 0.16, 0.338], [TR - 0.26, 0.35], [0, 0.352]];
    const dprof = L2 ? [[TR, 0.2], [TR - 0.04, 0.29], [TR - 0.17, 0.34], [0, 0.352]] : DP, ds = L2 ? 2 : 4;
    T.add(K.lathe(dprof.slice(0, ds + 1), sg), m.platePaint, { uv: false });
    T.add(K.lathe(dprof.slice(ds), sg), mCast, { uv: false });
    if (L0) {
      rv(T, C.rivetRing([0, 0.135, 0], TR - 0.002, 'y', { pitch: 0.065 }), { r: 0.006, mat: m.dark });
      rv(T, C.rivetRing([0, 0.215, 0], TR - 0.005, "y", { pitch: 0.1 }), { r: 0.006, mat: m.dark });
      // the casting's parting line and a weld bead round the crown
      T.add(new THREE.TorusGeometry(TR - 0.2, 0.005, 3, 20), mCast, { pos: [0, 0.344, 0], rot: [PI / 2, 0, 0], uv: false });
      // lifting eyes on the dome
      for (const a of [0.6, 2.7, 4.6]) T.add(new THREE.TorusGeometry(0.018, 0.005, 4, 8), m.dark, { pos: [Math.cos(a) * (TR - 0.06), 0.3, Math.sin(a) * (TR - 0.06)], rot: [0, -a, 0], uv: false });
    }
    // the gun's opening in the front of the dome: a dark slot behind the mantlet
    if (!L2) T.add(C.cbox(K, 0.3, 0.16, 0.08, 0), m.soot, { pos: [0, 0.18, TR - 0.03] });
    // the cupola on the left rear: a ring of vision blocks under a brass rim, its lid hinged at the back
    const [cx, cz] = CUP;
    T.add(K.cyl(0.1, 0.11, 0.2, seg(16, 6), L2), mCast, { pos: [cx, 0.4, cz] });
    if (!L2) {
      T.add(new THREE.TorusGeometry(0.1, 0.012, 4, seg(16, 6)), m.brass, { pos: [cx, 0.5, cz], rot: [PI / 2, 0, 0], uv: false });
      for (let i = 0; i < (L0 ? 6 : 4); i++) { const a = i / (L0 ? 6 : 4) * TAU + 0.5; T.add(C.cbox(K, 0.045, 0.025, 0.02, 0), m.glassDark, { pos: [cx + Math.cos(a) * 0.104, 0.45, cz + Math.sin(a) * 0.104], rot: [0, -a + PI / 2, 0] }); }
    }
    // the loader's hatch on the right, shut; the periscope in front of it; the whistle behind
    if (!L2) {
      T.add(K.cyl(0.075, 0.08, 0.02, seg(16, 6)), mCast, { pos: [-0.15, 0.352, 0.0], rot: [0.03, 0, -0.06] });
      if (!L2) T.add(new THREE.TorusGeometry(0.078, 0.006, 3, seg(14, 6)), m.brass, { pos: [-0.15, 0.362, 0.0], rot: [PI / 2, 0, 0], uv: false });
      if (L0) { T.add(C.cbox(K, 0.06, 0.016, 0.02, 0.003), m.brass, { pos: [-0.16, 0.368, 0.03] }); T.add(K.cyl(0.012, 0.012, 0.09, 6), m.dark, { pos: [-0.15, 0.36, -0.075], rot: [0, 0, PI / 2] }); }
      T.add(C.cbox(K, 0.05, 0.06, 0.05, L0 ? 0.006 : 0), m.brass, { pos: [-0.12, 0.36, 0.2] });
      T.add(new THREE.PlaneGeometry(0.036, 0.02), m.glassDark, { pos: [-0.12, 0.37, 0.2255], uv: false });
      if (L0) C.whistle(K, 'tbody', { pos: [-0.24, 0.335, -0.14 + TR], scale: 0.8 });
    }
    // the case port at the back (a hinged flap) and a stowage rail round the rear of the dome
    on('port', 'port').add(C.cbox(K, 0.09, 0.07, 0.018, L0 ? 0.004 : 0), m.plate, { pos: [0, -0.035, -0.006] });
    if (!L2) T.add(C.cbox(K, 0.075, 0.06, 0.01, 0), m.soot, { pos: [0, 0.12, -TR + 0.002] });
    if (L0) T.add(K.tube([[0.3, 0.25, -0.24], [0.2, 0.265, -0.33], [0, 0.27, -0.37], [-0.2, 0.265, -0.33], [-0.3, 0.25, -0.24]], 0.007, { seg: 16, radial: 4 }), m.steel, { uv: false });
    // the aerial, and its pennant in three pieces that stream in the wind
    if (!L2) {
      T.rod([0.27, 0.29, -0.24], [0.27, 0.9, -0.24], 0.005, m.dark, { seg: 4 });
      if (L0) T.add(K.ball(0.01, 6, 4), m.brass, { pos: [0.27, 0.905, -0.24] });
      for (let i = 0; i < 3; i++) {
        const h0 = 0.07 - i * 0.02, h1 = 0.07 - (i + 1) * 0.02, y0 = -(0.07 - h0) / 2, y1 = -(0.07 - h1) / 2;
        on('pen' + i, 'pennant').add(flat([[0, y0], [0.078, y1], [0.078, y1 - h1], [0, y0 - h0]]).rotateY(PI / 2), m.cloth, { pos: [0, -0.005, 0], uv: false, side: 'double' });
      }
    }
    // the cupola's lid, shut (the crew fight from inside; no one stands in the hatches): a domed armour disc on two
    // hinge knuckles at its rear edge, a grab handle on top, and the commander's periscope through it, which turns as
    // he looks round (bone `scope`); the lid is blown off when the tank brews up
    { const Ld = on('lid', 'lid');
      Ld.add(K.cyl(0.104, 0.108, 0.02, seg(16, 6)), m.plate, { pos: [0, 0.006, 0.1] });
      if (!L2) Ld.add(new THREE.SphereGeometry(0.2, seg(16, 6), 2, 0, TAU, 0, 0.52), mCast, { pos: [0, -0.158, 0.1], uv: false });
      if (!L2) for (const sx of [-1, 1]) Ld.add(K.cyl(0.014, 0.014, 0.034, 6), m.dark, { pos: [sx * 0.045, 0.012, -0.004], rot: [0, 0, PI / 2] });
      if (L0) { for (const sx of [-1, 1]) Ld.rod([sx * 0.035, 0.022, 0.045], [sx * 0.035, 0.044, 0.05], 0.005, m.brass, { seg: 4 }); Ld.rod([-0.035, 0.044, 0.05], [0.035, 0.044, 0.05], 0.005, m.brass, { seg: 4 }); }
      const Sc = on('scope', 'scope');
      Sc.add(K.cyl(0.018, 0.02, 0.05, seg(8, 5)), m.dark, { pos: [0, 0.02, 0] });
      Sc.add(C.cbox(K, 0.05, 0.04, 0.05, L0 ? 0.005 : 0), mCast, { pos: [0, 0.06, 0] });
      if (!L2) Sc.add(new THREE.PlaneGeometry(0.036, 0.018), m.glassDark, { pos: [0, 0.064, 0.0255], uv: false });
      if (L0) Sc.add(C.cbox(K, 0.056, 0.008, 0.03, 0), m.brass, { pos: [0, 0.082, 0.012] }); }
    // the spent case: brass, tumbling out of the port after the run-out
    if (!L2) on('case', 'case').add(K.cyl(0.03, 0.034, 0.16, seg(10, 5)), m.brass, { rot: [PI / 2, 0, 0] });
  }

  // ================================================================ the gun (gun frame: origin the trunnions, bore along +z)
  {
    const G = on('gun', 'mantlet');
    // the mantlet: a thick curved shield turning with the gun on the trunnions, bolted to the cradle
    G.add(new THREE.CylinderGeometry(0.15, 0.15, 0.34, seg(16, 6), 1, false, -0.95, 1.9), m.plate, { rot: [0, 0, PI / 2], pos: [0, 0, 0.0] });
    if (L0) rv(G, C.rivetLine([0.14, 0.0, 0.155], [-0.14, 0.0, 0.155], [0, 0, 1], { pitch: 0.06 }).concat(C.rivetLine([0.14, 0.09, 0.122], [-0.14, 0.09, 0.122], [0, 0.6, 0.8], { pitch: 0.06 }), C.rivetLine([0.14, -0.09, 0.122], [-0.14, -0.09, 0.122], [0, -0.6, 0.8], { pitch: 0.06 })), { r: 0.006, mat: m.dark });
    // the coaxial machine gun beside the cannon, through the mantlet
    if (!L2) {
      G.add(K.cyl(0.014, 0.016, 0.16, seg(8, 5)), m.dark, { pos: [-0.1, -0.03, 0.2], rot: [PI / 2, 0, 0] });
      G.add(K.cyl(0.024, 0.024, 0.04, seg(8, 5)), m.dark, { pos: [-0.1, -0.03, 0.15], rot: [PI / 2, 0, 0] });
    }
    // the cannon itself: the library's quick-firer, its barrel sliding back in the sleeve
    C.cannon(K, 'gun', { name: 'cannon', length: GUN.length, bore: GUN.bore, recoil: 'sleeve', brake: 'slotted', travel: GUN.travel });
  }
  // the muzzle flash (scaled to nothing between shots) and its light and emitter, at the brake
  K.bone('flash', { parent: 'cannon.barrel', pos: [0, 0, GUN.length + GUN.bore * 3] });
  if (!L2) {
    const F = on('flash', 'flash');
    F.add(K.cone(0.1, 0.36, seg(10, 6)), mFlash, { pos: [0, 0, 0.17], rot: [PI / 2, 0, 0], uv: false });
    for (const sx of [-1, 1]) F.add(K.cone(0.05, 0.22, 6), mFlash, { pos: [sx * 0.1, 0, -0.03], rot: [0, 0, -sx * PI / 2], uv: false });
  }
  K.light({ bone: 'flash', pos: [0, 0, 0.1], color: 0xffb060, size: 1.1, day: 0.9, night: 0.9, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.04], dir: [0, 0, 1], when: 'shot', size: [0.2, 0.7], color: 0xfff0c0 });

  // ================================================================ smoke, steam, dust and light, as data for the FX layer
  for (const sx of [-1, 1]) K.emit('smoke', { bone: 'hull', pos: [sx * STK[0], DECK + 0.33 - HP, STK[1] - TZ], dir: [0, 1, -0.2], rate: { idle: 1.6, walk: 3.4, attack: 3.0, death: 0 }, life: 2.4, speed: 0.5, spread: 0.1, rise: 0.15, size: [0.14, 0.8], color: 0x2a2624, color2: 0x8a8580, alpha: 0.75 });
  K.emit('steam', { bone: 'hull', pos: [0, DECK + BR + 0.1 - HP, -0.82 - TZ], dir: [0.2, 1, 0], rate: { idle: 0.8, walk: 0.4 }, burst: { every: 7, for: 1.2 }, life: 1.4, speed: 0.6, spread: 0.08, rise: 0.2, size: [0.08, 0.5], color: 0xf4f4f4, color2: 0xd8dde2, alpha: 0.35 });
  for (const sx of [-1, 1]) K.emit('dust', { bone: 'root', pos: [sx * TX, 0.05, ZS - 0.15], dir: [0, 0.4, -1], rate: { walk: 5 }, life: 1.2, speed: 0.3, spread: 0.3, size: [0.15, 0.6] });
  // the wreck burns out: one slow column of smoke from the engine deck (the stacks are dead with the engine)
  K.emit('smoke', { bone: 'hull', pos: [0.1, DECK + 0.1 - HP, -0.55 - TZ], dir: [0, 1, 0], rate: { death: 1.2 }, life: 5, speed: 0.25, spread: 0.25, rise: 0.12, size: [0.3, 1.4], color: 0x1c1a18, color2: 0x5a5652, alpha: 0.6 });
  K.light({ bone: 'hull', pos: [0, 0.68 - HP, -1.06 - TZ], color: K.PAL.fire, size: 0.6, day: 0.12, night: 0.85, flicker: 0.5 });
  for (const sx of [-1, 1]) K.light({ bone: 'hull', pos: [sx * 0.38, 0.72 - HP, -1.07 - TZ], color: 0xff3020, size: 0.25, day: 0.02, night: 0.5 });
}
