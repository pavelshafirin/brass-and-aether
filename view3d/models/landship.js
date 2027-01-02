// Landship (Brass Concord): the boss, a land battleship in the manner of the first heavy tanks (the Mark V's
// rhomboid, the Saint-Chamond's bow gun, the A7V's slab sides): low, long, riveted and slab-sided, built for a short
// fight at close quarters. Each side is a rhomboid "horn" of two riveted plates with the track running in the channel
// between them all the way round, up over the high nose and back along the top; the hull between the horns carries,
// from bow to stern: the casemate with the main gun, the driver's armoured cab and the commander's cupola (both shut:
// no one shows outside), the boiler in its armoured trough with the steam dome, two safety valves and two short banded
// funnels, the engine house with the two anti-air turrets on its roof, and the unditching beam across the stern on its
// rails. A sponson on each flank, amidships, holds a flamethrower firing to its own side. Built on the model contract
// (MODELS.md) with the Concord parts library. See roster/concord.md, "Landship".
//
// What it does decides the look (data.json units.landship): the main gun reaches only 4.5 tiles and is "aimed by
// turning the whole hull", so it is one short, very large-bore siege howitzer in a ball mantlet in the casemate's face,
// elevating only (the `pitch` channel); its barrel is about a seventh of the hull, thick, with a reinforced muzzle and
// its recoil cylinders in a cradle over it. The flamethrowers sit on the data's mounts ((0.10, plus and minus 0.95)
// tiles, drawn 1.15 times: 0.83 of the model out) and point straight out to the side; the anti-air turrets on theirs
// ((-0.80, plus and minus 0.45)) turn and elevate by the engine's aim2 / aim3 and pitch2 / pitch3. It drives forwards or
// in reverse: the belts' links scroll by each side's ground covered (trackL / trackR) and the hubs of the rear drive
// sprocket and the nose idler turn on the outer plates.
//
// `attack` (3.2 s): the howitzer fires at `hit`: the barrel slams back through its cradle, the mantlet kicks up, the
// whole hull rocks back on its rear track run and settles. `death`: the boiler bursts: the cupola's lid is blown off,
// the funnels topple back over the engine house, the gun droops in its mantlet, an anti-air turret is thrown askew,
// the hull drops and lists on a broken track, and burns.
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

// ------------------------------------------------------------------ dimensions (model units: drawn 1.15 x as tiles)
const XI = 0.34, XO = 0.70, PT = 0.025;                    // the horns' inner and outer plates (centre x), their thickness
const XS = (XI + XO) / 2, TW = XO - XI - PT - 0.01;        // the belt's centre and width, in the channel between them
const TK = 0.05;                                            // the belt's thickness
const WRAP = 64, fitR = (r) => WRAP / (TAU * Math.max(1, Math.round(WRAP / (TAU * r))));
const REP = Math.round(WRAP / (4 * 0.09)) / WRAP;           // link textures per tile of belt (four links each, 0.09 pitch)
// the belt's outline in side view (z forward, y up): the circles it wraps, convex. The nose idler (front, high), the
// top run, the drive sprocket (rear), the tail, the ground run (from the fifth to the sixth: the rhomboid's short footprint)
const RA = fitR(0.17), RD = fitR(0.26);
const CIRC0 = [[1.58, 0.98, RA], [1.02, 1.40, 0.12], [-1.12, 1.40, 0.12], [-1.42, 0.95, RD], [-0.98, 0.23, 0.18], [0.78, 0.23, 0.18]];
const ROOF = 1.42, BW = XI - PT / 2;                         // the hull's roof between the horns, its half-width
const GUNP = [0, 0.86, 1.40];                                // the howitzer's ball (the gun bone)
const BAR = { z0: 0.1, z1: 0.58, r0: 0.122, r1: 0.112, muz: 0.158 };  // barrel along the gun's +z: from, to, radii, muzzle swell
const CUP = [0, 0.62];                                       // the commander's cupola (x, z)
const BOIL = { z0: -0.36, z1: 0.42, y: 1.40, r: 0.26 };     // the boiler, lying along z, half sunk in its trough
const FUN = { z: -0.27, x: 0.15, y0: 1.58, h: 0.56, r: 0.095 };  // the two funnels, side by side
const EH = { z0: -1.36, z1: -0.44, top: 1.62 };             // the engine house
const AAZ = -0.8 / 1.15, AAX = 0.45 / 1.15, AAY = EH.top + 0.06;  // anti-air turrets on their mounts (tiles over the draw scale)
const SPZ = 0.1 / 1.15, SPX = 0.95 / 1.15;                   // flame sponsons: z, the flame gun's ball out at x (its mount)

// the belt's centre line: the convex hull of its circles grown by half the link, resampled every `step`
function beltLoop(circ, step) {
  const pts = [];
  for (const [cz, cy, r] of circ) for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; pts.push([cz + Math.cos(a) * (r + TK / 2), cy + Math.sin(a) * (r + TK / 2)]); }
  return resample(convex2(pts), step);
}
// slide the nose (its idler and the top run's front) until the loop holds a whole number of link textures, so the
// links never jump where v wraps round the loop
const CIRC = (() => {
  let dz = 0;
  for (let i = 0; i < 6; i++) { const c = CIRC0.map((p, j) => (j < 2 ? [p[0] + dz, p[1], p[2]] : p)), len = beltLoop(c, 0.02).len; dz += (Math.round(len * REP) / REP - len) / 2; }
  return CIRC0.map((p, j) => (j < 2 ? [p[0] + dz, p[1], p[2]] : p));
})();
const CA = CIRC[0], CD = CIRC[3];
// the horns' side outline (z, y) for the Landship Slipway's stages: the belt's outer face (grow 0) or a line `inset`
// inside its centre line (the plates: TK / 2 + 0.022)
export const SHAPE = { XI, XO, XS, TW, ROOF, BW: XI - PT / 2, outline(step, inset) { const l = beltLoop(CIRC, step); return l.p.map(([z, y], i) => [z - l.n[i][0] * inset, y - l.n[i][1] * inset]); } };

export const meta = {
  id: 'landship', name: 'Landship', kind: 'unit', faction: 'concord', class: 'boss', radius: 1.45, height: 2.1,
  stride: 1.6,
  clips: {
    idle: { dur: 6, loop: true, fps: 15 },
    walk: { dur: 1, loop: true, frames: 32, dist: 1.6 },
    attack: { dur: 3.2, loop: true, fps: 30, hit: 0.05 },
    death: { dur: 3.0, loop: false, fps: 30 },
  },
  // the main gun elevates only (the hull turns to aim it); the anti-air turrets follow their own turrets (data.json
  // weapons 2 and 3: the port and starboard Aft Anti-Air Turrets), which the engine passes as aim2 / aim3 and
  // pitch2 / pitch3; the hubs of each side's sprocket and idler turn with its ground covered
  // (the bow gun's drawn lay held to 4 degrees down: it sits low in the bow, and further down it ran into the hull's
  // nose, 3 cm at 10 degrees and 14 at 40; meta.pitchLim, which clamps the 'pitch' channel only)
  pitchLim: [-0.075, 0.3],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 },
    { bone: 'aa_p', channel: 'aim2', axis: [0, 1, 0], rate: 1 }, { bone: 'aa_s', channel: 'aim3', axis: [0, 1, 0], rate: 1 },
    { bone: 'aa_p_guns', channel: 'pitch2', axis: [1, 0, 0], rate: -1 }, { bone: 'aa_s_guns', channel: 'pitch3', axis: [1, 0, 0], rate: -1 },
    { bone: 'trL.spr', channel: 'trackL', axis: [1, 0, 0], rate: 1 / RD }, { bone: 'trL.idl', channel: 'trackL', axis: [1, 0, 0], rate: 1 / RA },
    { bone: 'trR.spr', channel: 'trackR', axis: [1, 0, 0], rate: 1 / RD }, { bone: 'trR.idl', channel: 'trackR', axis: [1, 0, 0], rate: 1 / RA }],
  channels: ['pitch', 'trackL', 'trackR', 'aim2', 'aim3', 'pitch2', 'pitch3'],
  trackWidth: 2 * XS, treadRate: REP, trackWrap: WRAP,
};

const HIT = meta.clips.attack.hit, ADUR = meta.clips.attack.dur, IW = TAU / meta.clips.idle.dur;
function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { hy: 0, hp: 0, hr: 0, rock: 0, recoil: 0, flash: 0, gunP: 0, look: 0, die: -1 };
  s.look = 1.1 * Math.sin(t * IW + 0.5) + 0.3 * Math.sin(t * IW * 3);
  if (clip === 'idle') { s.hy = 0.003 * Math.sin(t * IW * 30); s.hp = 0.002 * Math.sin(t * IW * 30 + 1); s.gunP = 0.02 * Math.sin(t * IW * 2 + 0.5); }
  else if (clip === 'walk') { const p = phase * TAU; s.hp = 0.007 * Math.sin(p); s.hr = 0.005 * Math.sin(p * 2 + 0.7); s.hy = 0.004 * Math.sin(p * 2) + 0.0015 * Math.sin(p * 19); s.look = 0.3 * Math.sin(p); }
  else if (clip === 'attack') {
    const u = (phase - HIT) * ADUR;
    s.look = 0;                                              // the commander looks along the gun
    s.recoil = u < 0 ? 0 : u < 0.05 ? u / 0.05 : u < 0.22 ? 1 : 1 - smooth((u - 0.22) / 0.9);
    s.flash = u >= 0 && u < 0.09 ? 1 - u / 0.09 : 0;
    s.rock = u < 0 ? 0 : -0.032 * Math.exp(-u * 2.6) * Math.max(0, Math.cos(u * 6)) * smooth(u / 0.04);
    s.gunP = u < 0 ? 0 : 0.07 * Math.exp(-u * 4) * smooth(u / 0.03);
  } else if (clip === 'death') s.die = phase;
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  // the rock tips the whole machine about its rear ground contact (bow up), the sway about its middle
  B.rock.rotation.x = s.rock;
  B.hull.position.y += s.hy; B.hull.rotation.set(s.hp, 0, s.hr);
  B.gun.rotation.x -= s.gunP;
  B.barrel.translateZ(-0.18 * s.recoil);
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  B.flash.rotation.z = ((o && o.t) || 0) * 31;
  B.scope.rotation.y = s.look;
  if (s.die >= 0) {
    // the boiler bursts: the cupola's lid blown up and away, the funnels toppling back and outboard, the gun drooping, the port
    // anti-air turret thrown askew on its ring, the hull dropping and listing onto a broken track
    const k = s.die, up = clamp(k / 0.45), sag = smooth((k - 0.06) / 0.4), fall = smooth((k - 0.1) / 0.45);
    B.lid.position.y += 2.2 * 4 * up * (1 - up); B.lid.position.x -= 0.7 * up; B.lid.position.z -= 0.5 * up; B.lid.rotation.set(-k * 11, k * 4, 0);
    if (k > 0.45) B.lid.scale.setScalar(1e-4);
    B.funnels.rotation.set(-1.05 * fall, 0, -0.45 * fall); B.funnels.position.y -= 0.05 * fall;
    B.gun.rotation.x = 0.2 * smooth((k - 0.1) / 0.5);
    B.aa_p.rotation.z += 0.45 * smooth((k - 0.04) / 0.3); B.aa_p.position.y += 0.12 * Math.sin(clamp((k - 0.04) / 0.3) * PI) - 0.04 * smooth((k - 0.04) / 0.3);
    B.aa_s_guns.rotation.x = 0.5 * smooth((k - 0.2) / 0.4);
    B.hull.position.y -= 0.07 * sag; B.hull.rotation.z += 0.05 * sag; B.hull.rotation.x += 0.025 * sag;
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L2 = lod === 2, M = K.M;
  // the Ironclad's warm gunmetal plate (the kit's iron plate under a clear sky reads blue, and blue is a team colour)
  const m = Object.assign({}, C.mats(K), { plate: M.plate({ color: 0x5c5852, metal: 0.35, rough: 0.7, rep: [1.7, 1.7] }) });
  const mCast = M.iron({ color: 0x5e5a54, metal: 0.55, rough: 0.74, bump: 1.6 }), mBlack = M.iron({ color: 0x24221f, rough: 0.8 });
  const mFire = M.glow(K.PAL.fire, 1.6, { night: 4.2, flicker: 0.7, color: 0x1a0a04, rough: 0.5 }), mFlash = M.glow(0xff9640, 3.2, { ao: 0 });
  // vision slits and ports: dark glass by day, lit from inside at night
  const mSlit = M.lamp(K.PAL.lamp, 0.03, 1.5), mPilot = M.glow(0x6aa8ff, 2, { night: 3 }), mTail = M.lamp(0xff3020, 0.2, 2), mHead = M.lamp(K.PAL.lamp, 0.15, 2.6);
  const mStripe = M.paint(0xe2ddd0, { metal: 0, rough: 0.6 });
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const flat = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))));
  const qn = (n) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize());

  // ---------------------------------------------------------------- bones
  K.bone('rock', { pos: [0, 0, CIRC[4][0]] });                           // the rear ground contact (the recoil's pivot)
  K.bone('hull', { parent: 'rock', pos: [0, 0.004, -CIRC[4][0]] });
  K.bone('gun', { parent: 'hull', pos: GUNP });
  K.bone('barrel', { parent: 'gun' });
  K.bone('flash', { parent: 'barrel', pos: [0, 0, BAR.z1 + 0.04] });
  K.bone('lid', { parent: 'hull', pos: [CUP[0], ROOF + 0.15, CUP[1] - 0.13] });
  K.bone('scope', { parent: 'lid', pos: [0, 0.03, 0.17] });
  K.bone('funnels', { parent: 'hull', pos: [0, FUN.y0, FUN.z] });
  for (const [S, sd] of [['p', 1], ['s', -1]]) { K.bone('aa_' + S, { parent: 'hull', pos: [sd * AAX, AAY, AAZ] }); K.bone('aa_' + S + '_guns', { parent: 'aa_' + S, pos: [0, 0.075, 0.04] }); }
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    K.bone('tr' + S + '.spr', { parent: 'hull', pos: [sd * (XO + PT / 2), CD[1], CD[0]] });
    K.bone('tr' + S + '.idl', { parent: 'hull', pos: [sd * (XO + PT / 2), CA[1], CA[0]] });
  }
  const H = C.part(K, 'hull', {}, 'hull');
  const rod = (P, a, b, r, mat, n = 6) => P.rod(a, b, r, mat, { seg: L2 ? 3 : n, open: true });

  // ================================================================ the horns: plates and belts
  const loop = beltLoop(CIRC, [0.05, 0.1, 0.22][lod]);
  // the plates' outline: the belt's inner face, inset a little so the belt shows as a dark rim all round
  // (at LOD 2, which has no inner face, the plates reach the belt so nothing shows through between them)
  const pl = beltLoop(CIRC, [0.06, 0.12, 0.24][lod]), inset = TK / 2 + (L2 ? 0 : 0.022);
  const outline = pl.p.map(([z, y], i) => [z - pl.n[i][0] * inset, y - pl.n[i][1] * inset]);
  const yAt = (z) => {                                      // the plate's lowest and highest y at z
    let lo = 9, hi = -9;
    for (let i = 0; i < outline.length; i++) { const a = outline[i], b = outline[(i + 1) % outline.length]; if ((a[0] - z) * (b[0] - z) > 0) continue; const t = Math.abs(b[0] - a[0]) < 1e-6 ? 0 : (z - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * t; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return [lo, hi];
  };
  const plateGeo = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y))), { depth: PT, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -PT / 2).rotateY(-PI / 2);
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    // the outer plate, and the inner (the hull's own wall)
    H.add(plateGeo, m.plate, { pos: [sd * XO, 0, 0] });
    if (!L2) H.add(plateGeo, m.plate, { pos: [sd * XI, 0, 0] });
    // ---- the belt: outer face, outer edge, inner edge, inner face (LOD 1: no inner face; LOD 2: outer face and edge)
    {
      const tread = M.tread(sd > 0 ? 'L' : 'R', { rep: [1, REP], color: 0x5a5650, metal: 0.7, rough: 0.65, bump: 3 });
      const N = loop.p.length, pos = [], uv = [], idx = [], cs = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
      // (the inner face too at LOD 1: the plates stand a little in from it, and without it the sky showed through)
      const strips = L2 ? [[0, 1], sd > 0 ? [1, 2] : [3, 0]] : [[0, 1], [1, 2], [2, 3], [3, 0]];
      for (const [a, b] of strips) {
        const v0 = pos.length / 3;
        for (const c of [a, b]) for (let i = 0; i <= N; i++) { const j = i % N, [z, y] = loop.p[j], [nz, ny] = loop.n[j], d = cs[c][0] * TK / 2; pos.push(sd * XS + cs[c][1] * TW / 2, y + ny * d, z + nz * d); uv.push(cs[c][1] > 0 ? 1 : 0, i === N ? loop.len : loop.s[j]); }
        for (let i = 0; i < N; i++) { const p = v0 + i, q = v0 + N + 1 + i; idx.push(p, p + 1, q, q, p + 1, q + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      g.computeVertexNormals();
      const nrm = g.attributes.normal, [nz0, ny0] = loop.n[0];
      if (nrm.getY(0) * ny0 + nrm.getZ(0) * nz0 < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
      H.add(g, tread, { uv: false });
    }
    // ---- on the outer plate: the hubs of the rear drive sprocket and the nose idler (turning), the plate's seams,
    // mud chutes along its foot, rivets round its edge; the recognition stripes on the nose (white, the owner's
    // colour, white: the old heavies' own) and the owner's colour along the top edge
    const xo = sd * (XO + PT / 2);
    for (const [b, r] of [['spr', 0.17], ['idl', 0.12]]) {
      const Hb = C.part(K, 'tr' + S + '.' + b, {}, 'hub' + S + b);
      Hb.add(K.cyl(r, r, 0.03, seg(16, 6)), m.dark, { pos: [sd * 0.015, 0, 0], rot: [0, 0, PI / 2] });
      Hb.add(K.cyl(r * 0.38, r * 0.45, 0.05, seg(12, 5)), m.brass, { pos: [sd * 0.035, 0, 0], rot: [0, 0, PI / 2] });
      if (!L2) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; Hb.add(new THREE.BoxGeometry(0.022, r * 0.42, 0.03), m.dark, { pos: [sd * 0.034, Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66], rot: [a, 0, 0], uv: false }); }
      if (L0) for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; Hb.add(K.cyl(0.011, 0.011, 0.02, 6), m.steel, { pos: [sd * 0.04, Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86], rot: [0, 0, PI / 2] }); }
    }
    if (!L2) for (const z of [-0.55, 0.42]) { const [lo, hi] = yAt(z); H.add(new THREE.BoxGeometry(0.008, hi - lo - 0.04, 0.03), m.dark, { pos: [xo + sd * 0.004, (lo + hi) / 2, z], uv: false }); }
    if (!L2) for (let i = 0; i < (L0 ? 6 : 3); i++) { const z = -0.7 + i * (L0 ? 0.26 : 0.52); H.add(new THREE.PlaneGeometry(0.14, 0.05), mBlack, { pos: [xo + sd * 0.002, 0.24, z], rot: [0, sd * PI / 2, 0], uv: false }); }
    if (L0) {
      const pts = [];
      for (let i = 0; i < outline.length; i += 2) { const [z, y] = outline[i], [nz, ny] = pl.n[i], p = [xo + sd * 0.002, y - ny * 0.035, z - nz * 0.035]; p.n = [sd, 0, 0]; pts.push(p); }
      for (const z of [-0.55, 0.42]) { const [lo, hi] = yAt(z); for (const dz of [-0.03, 0.03]) pts.push(...C.rivetLine([xo, lo + 0.05, z + dz], [xo, hi - 0.05, z + dz], [sd, 0, 0], { pitch: 0.09 })); }
      H.rivets(pts, { r: 0.009, mat: m.dark });
    }
    // the crew's door in the plate behind the sponson: a riveted armour door on two strap hinges with a grab handle, shut
    H.add(C.cbox(K, 0.016, 0.42, 0.24, 0), m.plate, { pos: [xo + sd * 0.008, 0.8, -0.62] });
    if (!L2) for (const y of [0.66, 0.94]) H.add(new THREE.BoxGeometry(0.014, 0.035, 0.14), m.dark, { pos: [xo + sd * 0.018, y, -0.69], uv: false });
    if (L0) H.add(new THREE.TorusGeometry(0.025, 0.006, 3, 8, PI), m.brass, { pos: [xo + sd * 0.018, 0.8, -0.53], rot: [0, sd * PI / 2, PI / 2], uv: false });
    // (a shape in (u, y) turned to face this side: +x faces take u = -z, -x faces u = z)
    for (const [i, z] of [[0, 1.3], [1, 1.42], [2, 1.54]]) {
      const z1 = z + 0.1, [lo, hi] = yAt(z), [lo1, hi1] = yAt(z1);
      const g = flat([[z, lo + 0.04], [z1, lo1 + 0.04], [z1, hi1 - 0.04], [z, hi - 0.04]].map(([u, y]) => [sd > 0 ? -u : u, y])).rotateY(sd > 0 ? PI / 2 : -PI / 2);
      H.add(g, i === 1 ? m.paint : mStripe, { pos: [xo + sd * 0.003, 0, 0], uv: false });
    }
    { const [, h0] = yAt(1.0), [, h1] = yAt(-1.1); H.add(new THREE.BoxGeometry(0.012, 0.06, 2.1), m.platePaint, { pos: [xo + sd * 0.004, Math.min(h0, h1) - 0.05, -0.05], uv: false }); }
  }

  // ================================================================ the hull between the horns
  // one riveted body from the tail to the casemate's face: the roof, the glacis down to the cab, the casemate's
  // near-upright face (the Saint-Chamond's) where the howitzer sits, the belly and the sloped tail
  const bodyPts = [[-1.45, 0.42], [-1.52, 1.18], [-1.32, ROOF], [0.9, ROOF], [1.36, 1.3], [1.53, 0.56], [1.22, 0.34], [-1.1, 0.32]];
  H.add(C.hull(THREE, bodyPts.flatMap(([z, y]) => [[BW, y, z], [-BW, y, z]])), m.plate);
  // the forward roof round the cupola in the owner's colour (from the game camera, the bow is his)
  H.add(C.cbox(K, 2 * BW - 0.04, 0.012, 0.44, 0), m.platePaint, { pos: [0, ROOF + 0.006, 0.66] });
  if (L0) {
    const pts = [];
    for (const sd of [1, -1]) pts.push(...C.rivetLine([sd * (BW - 0.03), ROOF + 0.004, -1.28], [sd * (BW - 0.03), ROOF + 0.004, 0.42], [0, 1, 0], { pitch: 0.1 }));
    pts.push(...C.rivetLine([-BW + 0.04, 1.31, 1.4], [BW - 0.04, 1.31, 1.4], [0, 0.6, 0.8], { pitch: 0.08 }), ...C.rivetLine([-BW + 0.04, 0.62, 1.525], [BW - 0.04, 0.62, 1.525], [0, 0.2, 1], { pitch: 0.08 }));
    H.rivets(pts, { r: 0.009, mat: m.dark });
  }
  // ---- the casemate's face: the ball mantlet's collar, two caged headlamps, the towing eyes at its foot
  H.add(new THREE.TorusGeometry(0.235, 0.035, seg(8, 4), seg(24, 8)), mCast, { pos: [0, GUNP[1], 1.462], rot: [-0.22, 0, 0], uv: false });
  for (const sd of [1, -1]) {
    H.add(K.cyl(0.045, 0.05, 0.06, seg(12, 5)), m.brass, { pos: [sd * 0.25, 1.2, 1.4], rot: [PI / 2 - 0.22, 0, 0] });
    H.add(K.cyl(0.038, 0.038, 0.005, seg(12, 5)), mHead, { pos: [sd * 0.25, 1.207, 1.431], rot: [PI / 2 - 0.22, 0, 0] });
    if (L0) for (const dy of [-0.02, 0.02]) H.add(new THREE.BoxGeometry(0.09, 0.006, 0.006), m.dark, { pos: [sd * 0.25, 1.2 + dy, 1.44], uv: false });
    if (!L2) H.add(new THREE.TorusGeometry(0.035, 0.012, 4, 8), m.dark, { pos: [sd * 0.2, 0.42, 1.4], rot: [0, PI / 2, 0], uv: false });
  }
  // ---- the driver's cab on the glacis: an armoured box with a sloped visor plate and lit vision slits, shut
  H.add(C.hull(THREE, [[0.21, 1.33, 0.98], [-0.21, 1.33, 0.98], [0.21, 1.3, 1.36], [-0.21, 1.3, 1.36], [0.19, 1.53, 1.0], [-0.19, 1.53, 1.0], [0.19, 1.53, 1.2], [-0.19, 1.53, 1.2], [0.21, 1.42, 1.37], [-0.21, 1.42, 1.37]]), m.plate);
  H.add(C.cbox(K, 0.38, 0.012, 0.2, 0), m.platePaint, { pos: [0, 1.536, 1.1] });
  { const vn = [0, 0.17, 0.11];                             // (the visor plate's outward normal: up and forward)
    for (const x of [-0.1, 0.1]) H.add(new THREE.PlaneGeometry(0.12, 0.022), mSlit, { pos: [x, 1.475, 1.287], q: qn(vn), uv: false });
    if (L0) for (const x of [-0.1, 0.1]) H.add(new THREE.BoxGeometry(0.14, 0.012, 0.03), m.dark, { pos: [x, 1.497, 1.274], q: qn(vn), uv: false }); }
  if (!L2) for (const sd of [1, -1]) H.add(new THREE.PlaneGeometry(0.1, 0.02), mSlit, { pos: [sd * 0.2015, 1.45, 1.12], rot: [0, sd * PI / 2, 0], uv: false });
  // ---- the commander's cupola: a cast drum with vision blocks all round, its lid shut (bone `lid`, blown off in the
  // death) and a periscope through it that looks round (bone `scope`)
  {
    const [cx, cz] = CUP;
    H.add(K.cyl(0.13, 0.145, 0.15, seg(18, 7)), mCast, { pos: [cx, ROOF + 0.075, cz] });
    if (!L2) H.add(new THREE.TorusGeometry(0.133, 0.011, 4, seg(18, 7)), m.brass, { pos: [cx, ROOF + 0.15, cz], rot: [PI / 2, 0, 0], uv: false });
    const nb = L0 ? 8 : L2 ? 0 : 6;
    for (let i = 0; i < nb; i++) { const a = (i + 0.5) / nb * TAU; H.add(new THREE.PlaneGeometry(0.05, 0.022), mSlit, { pos: [cx + Math.sin(a) * 0.1375, ROOF + 0.1, cz + Math.cos(a) * 0.1375], rot: [0, a, 0], uv: false }); }
    const Ld = C.part(K, 'lid', {}, 'lidP');
    Ld.add(K.cyl(0.128, 0.132, 0.02, seg(18, 7)), m.plate, { pos: [0, 0.008, 0.13] });
    Ld.add(new THREE.SphereGeometry(0.26, seg(18, 7), 2, 0, TAU, 0, 0.5), mCast, { pos: [0, 0.018 + 0.0316 - 0.26, 0.13], uv: false });
    if (!L2) for (const sx of [-1, 1]) Ld.add(K.cyl(0.016, 0.016, 0.04, 6), m.dark, { pos: [sx * 0.055, 0.014, 0.0], rot: [0, 0, PI / 2] });
    if (L0) { for (const sx of [-1, 1]) rod(Ld, [sx * 0.04, 0.03, 0.06], [sx * 0.04, 0.055, 0.065], 0.006, m.brass, 4); rod(Ld, [-0.04, 0.055, 0.065], [0.04, 0.055, 0.065], 0.006, m.brass, 4); }
    const Sc = C.part(K, 'scope', {}, 'scopeP');
    Sc.add(K.cyl(0.02, 0.024, 0.06, seg(8, 4)), m.dark, { pos: [0, 0.03, 0] });
    Sc.add(C.cbox(K, 0.065, 0.05, 0.06, L0 ? 0.006 : 0), mCast, { pos: [0, 0.08, 0] });
    if (!L2) Sc.add(new THREE.PlaneGeometry(0.048, 0.022), m.glassDark, { pos: [0, 0.083, 0.0305], uv: false });
  }

  // ================================================================ the howitzer: a short, very large-bore siege gun
  // (gun frame: origin the ball's centre, bore along +z) the cast ball mantlet, the cradle with two recoil cylinders
  // over the barrel and a clamp ring it slides through, the barrel thick and short with a reinforced muzzle swell
  {
    const G = C.part(K, 'gun', {}, 'gunP'), Br = C.part(K, 'barrel', {}, 'barrelP');
    G.add(new THREE.SphereGeometry(0.205, seg(20, 8), seg(12, 5)), mCast, { uv: false });
    G.add(K.cyl(0.165, 0.175, 0.12, seg(20, 8)), mCast, { pos: [0, 0, 0.19], rot: [PI / 2, 0, 0] });
    G.add(K.cyl(0.16, 0.16, 0.05, seg(20, 8), true), m.brass, { pos: [0, 0, 0.27], rot: [PI / 2, 0, 0] });
    for (const sx of [-1, 1]) {
      G.add(K.cyl(0.036, 0.036, 0.3, seg(10, 5)), m.steel, { pos: [sx * 0.07, 0.15, 0.3], rot: [PI / 2, 0, 0] });
      if (!L2) G.add(K.cyl(0.042, 0.042, 0.03, seg(10, 5)), m.brass, { pos: [sx * 0.07, 0.15, 0.455], rot: [PI / 2, 0, 0] });
      if (!L2) G.add(new THREE.BoxGeometry(0.03, 0.08, 0.04), m.dark, { pos: [sx * 0.07, 0.1, 0.43], uv: false });
    }
    // the barrel (slides back on the shot): a thick tube tapering a little, a band, the muzzle's swell and lip, the bore
    Br.add(K.cyl(BAR.r1, BAR.r0, BAR.z1 - BAR.z0 - 0.1, seg(20, 8), true), m.dark, { pos: [0, 0, (BAR.z0 + BAR.z1 - 0.1) / 2], rot: [PI / 2, 0, 0] });
    Br.add(K.lathe([[BAR.r1 - 0.004, 0], [BAR.muz, 0.03], [BAR.muz, 0.085], [BAR.muz - 0.012, 0.1], [0.09, 0.1], [0.085, 0.08]], seg(20, 8)), m.dark, { pos: [0, 0, BAR.z1 - 0.1], rot: [PI / 2, 0, 0], uv: false });
    Br.add(new THREE.CircleGeometry(0.086, seg(16, 6)), mBlack, { pos: [0, 0, BAR.z1 - 0.018], uv: false });
    if (!L2) Br.add(new THREE.TorusGeometry(BAR.r0 + 0.004, 0.01, 4, seg(20, 8)), m.brass, { pos: [0, 0, BAR.z0 + 0.22], uv: false });
    if (L0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; Br.add(K.cyl(0.011, 0.011, 0.02, 6), m.steel, { pos: [Math.cos(a) * (BAR.muz + 0.004), Math.sin(a) * (BAR.muz + 0.004), BAR.z1 - 0.045], rot: [0, 0, a + PI / 2] }); }
    C.part(K, 'flash', {}, 'flashP').add(K.ball(0.2, 7, 5), mFlash, { scale: [1.1, 1.1, 1.7], pos: [0, 0, 0.1] });
  }

  // ================================================================ the boiler, its trough, the funnels
  {
    const { z0, z1, y, r } = BOIL, L = z1 - z0, zc = (z0 + z1) / 2;
    // the boiler: a dark lagged drum with copper bands, a domed front end, the steam dome (brass), two safety valves
    H.add(K.cyl(r, r, L, seg(24, 8), true), m.dark, { pos: [0, y, zc], rot: [PI / 2, 0, 0] });
    H.add(new THREE.SphereGeometry(r, seg(24, 8), seg(6, 3), 0, TAU, 0, PI / 2), m.dark, { pos: [0, y, z1], rot: [PI / 2, 0, 0], scale: [1, 0.35, 1], uv: false });
    if (!L2) for (const z of [z0 + 0.1, zc, z1 - 0.1]) H.add(K.cyl(r + 0.008, r + 0.008, 0.035, seg(24, 8), true), m.copper, { pos: [0, y, z], rot: [PI / 2, 0, 0] });
    H.add(K.lathe([[0.085, 0], [0.085, 0.06], [0.07, 0.11], [0.035, 0.135], [0, 0.14]], seg(14, 6)), m.brass, { pos: [0, y + r - 0.02, 0.14], uv: false });
    for (const x of [-0.06, 0.06]) { if (!L2) C.safetyValve(K, 'hull', { type: 'pop', pos: [x, y + r - 0.012, -0.1], name: 'sv' + (x > 0 ? 'P' : 'S') }); else H.add(K.cyl(0.03, 0.035, 0.12, 5), m.brass, { pos: [x, y + r + 0.05, -0.1] }); }
    // the armoured trough: sloped side plates, the furnace's glow through slots in them
    const sn = [0.17, 0.08, 0];
    for (const sd of [1, -1]) {
      H.add(C.hull(THREE, [[sd * 0.32, ROOF, z0 - 0.02], [sd * 0.32, ROOF, z1 + 0.02], [sd * 0.24, ROOF + 0.17, z0 - 0.02], [sd * 0.24, ROOF + 0.17, z1 + 0.02], [sd * 0.2, ROOF, z0 - 0.02], [sd * 0.2, ROOF, z1 + 0.02]]), m.plate);
      const n = [sd * sn[0], sn[1], 0], ln = Math.hypot(n[0], n[1]);
      if (!L2) for (let i = 0; i < 4; i++) H.add(new THREE.PlaneGeometry(0.11, 0.035), mFire, { pos: [sd * 0.28 + n[0] / ln * 0.004, ROOF + 0.085 + n[1] / ln * 0.004, z0 + 0.14 + i * 0.17], q: qn(n), uv: false });
      if (L0) for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) H.add(new THREE.BoxGeometry(0.008, 0.008, 0.11), m.dark, { pos: [sd * (0.284 - k * 0.007), ROOF + 0.07 + k * 0.015, z0 + 0.14 + i * 0.17], uv: false });
    }
    // the funnels: two short stout stacks side by side (a locomotive's, not a ship's), banded in the owner's colour,
    // brass-rimmed, soot-black mouths; a whistle and the steam pipe between them
    const Fn = C.part(K, 'funnels', {}, 'funnelsP');
    for (const sd of [1, -1]) {
      const x = sd * FUN.x;
      Fn.add(K.lathe([[FUN.r + 0.03, 0], [FUN.r, 0.05], [FUN.r, FUN.h - 0.06], [FUN.r + 0.014, FUN.h - 0.02], [FUN.r + 0.014, FUN.h], [FUN.r - 0.01, FUN.h], [FUN.r - 0.01, FUN.h - 0.06]], seg(18, 7)), mBlack, { pos: [x, 0, 0], uv: false });
      Fn.add(K.cyl(FUN.r + 0.006, FUN.r + 0.006, 0.1, seg(18, 7), true), m.platePaint, { pos: [x, FUN.h * 0.55, 0] });
      Fn.add(K.cyl(FUN.r + 0.018, FUN.r + 0.018, 0.022, seg(18, 7), true), m.brass, { pos: [x, FUN.h - 0.011, 0] });
      Fn.add(new THREE.CircleGeometry(FUN.r - 0.01, seg(14, 6)), m.soot, { pos: [x, FUN.h - 0.055, 0], rot: [-PI / 2, 0, 0], uv: false });
      if (L0) Fn.add(K.cyl(FUN.r + 0.004, FUN.r + 0.004, 0.012, 18, true), m.brass, { pos: [x, FUN.h * 0.3, 0] });
    }
    if (!L2) { rod(Fn, [0, 0.02, 0.06], [0, 0.32, 0.06], 0.014, m.copper); Fn.add(K.cyl(0.02, 0.016, 0.08, 8), m.brass, { pos: [0, 0.36, 0.06] }); }
  }

  // ================================================================ the engine house and the anti-air turrets
  H.add(C.cbox(K, 2 * BW - 0.02, EH.top - ROOF, EH.z1 - EH.z0, L0 ? 0.015 : 0), m.plate, { pos: [0, (ROOF + EH.top) / 2, (EH.z0 + EH.z1) / 2] });
  H.add(C.cbox(K, 2 * BW, 0.014, EH.z1 - EH.z0 + 0.02, 0), m.platePaint, { pos: [0, EH.top + 0.007, (EH.z0 + EH.z1) / 2] });
  // the engine-room skylight, its glass lit at night, and louvres along the house's sides
  H.add(C.cbox(K, 0.26, 0.05, 0.2, 0), m.plate, { pos: [0, EH.top + 0.03, -1.12] });
  if (!L2) for (const sd of [1, -1]) H.add(new THREE.PlaneGeometry(0.2, 0.04), mSlit, { pos: [sd * 0.1305, EH.top + 0.03, -1.12], rot: [0, sd * PI / 2, 0], uv: false });
  if (!L2) for (const sd of [1, -1]) for (let i = 0; i < (L0 ? 5 : 3); i++) H.add(new THREE.BoxGeometry(0.012, 0.012, 0.5), m.dark, { pos: [sd * (BW - 0.003), ROOF + 0.04 + i * (L0 ? 0.03 : 0.05), (EH.z0 + EH.z1) / 2], uv: false });
  for (const [S, sd] of [['p', 1], ['s', -1]]) {
    // the barbette on the roof's edge, standing clear over the belt's top run; the cast turret, its brass ring and
    // domed roof, the twin autocannon in a mantlet slot (aa_X_guns: raised by pitch2 / pitch3 from a rest of 0.35)
    H.add(K.cyl(0.13, 0.14, 0.07, seg(18, 7)), m.plate, { pos: [sd * AAX, EH.top + 0.025, AAZ] });
    const A = C.part(K, 'aa_' + S, {}, 'aaP' + S);
    A.add(K.cyl(0.13, 0.135, 0.1, seg(18, 7)), mCast, { pos: [0, 0.05, 0] });
    A.add(new THREE.SphereGeometry(0.13, seg(18, 7), seg(5, 2), 0, TAU, 0, PI / 2), mCast, { pos: [0, 0.1, 0], scale: [1, 0.4, 1], uv: false });
    A.add(K.cyl(0.137, 0.137, 0.035, seg(18, 7), true), m.platePaint, { pos: [0, 0.07, 0] });
    if (!L2) A.add(new THREE.TorusGeometry(0.135, 0.01, 4, seg(18, 7)), m.brass, { pos: [0, 0.004, 0], rot: [PI / 2, 0, 0], uv: false });
    A.add(C.cbox(K, 0.12, 0.07, 0.05, 0), mCast, { pos: [0, 0.075, 0.12] });
    if (!L2) A.add(new THREE.PlaneGeometry(0.03, 0.016), m.glassDark, { pos: [0.08, 0.1, 0.12], rot: [0, 0.6, 0], uv: false });
    const Gs = C.part(K, 'aa_' + S + '_guns', {}, 'aaG' + S);
    for (const d of [1, -1]) {
      Gs.add(K.cyl(0.015, 0.018, 0.34, seg(8, 4)), m.dark, { pos: [d * 0.035, 0.06, 0.2], rot: [PI / 2 - 0.35, 0, 0] });
      if (!L2) Gs.add(K.cyl(0.024, 0.024, 0.05, seg(8, 4)), m.dark, { pos: [d * 0.035, 0.115, 0.355], rot: [PI / 2 - 0.35, 0, 0] });
    }
  }
  // ---- the unditching beam across the stern: a baulk of oak on two rails, iron-shod, chained down
  {
    const by = EH.top + 0.1, bz = -1.3;
    for (const x of [-0.26, 0.26]) H.add(C.cbox(K, 0.04, 0.05, 0.3, 0), m.dark, { pos: [x, EH.top + 0.025, bz + 0.05] });
    H.add(C.cbox(K, 1.5, 0.11, 0.11, L0 ? 0.01 : 0), m.oak, { pos: [0, by, bz] });
    if (!L2) for (const x of [-0.6, -0.26, 0.26, 0.6]) H.add(C.cbox(K, 0.03, 0.116, 0.116, 0), m.dark, { pos: [x, by, bz] });
    if (L0) for (const x of [-0.26, 0.26]) H.add(new THREE.TorusGeometry(0.075, 0.006, 3, 12), m.steel, { pos: [x + 0.06, by - 0.02, bz], rot: [0, PI / 2, 0], scale: [1, 1.2, 1], uv: false });
  }
  // ---- the stern: the tail door, the red tail lamps, spare links hung on the plate
  H.add(C.cbox(K, 0.3, 0.42, 0.02, 0), m.plate, { pos: [0, 0.82, -1.495], rot: [0.27, 0, 0] });
  if (!L2) for (const y of [0.66, 0.98]) H.add(C.cbox(K, 0.05, 0.03, 0.03, 0), m.dark, { pos: [0.13, y, -1.5 - (y - 0.82) * 0.27] });
  for (const sd of [1, -1]) H.add(K.cyl(0.03, 0.03, 0.02, seg(10, 5)), mTail, { pos: [sd * 0.24, 1.15, -1.5], rot: [PI / 2 - 0.27, 0, 0] });
  if (L0) for (let i = 0; i < 4; i++) H.add(new THREE.BoxGeometry(0.2, 0.012, 0.05), m.dark, { pos: [-0.2, 0.52 + i * 0.055, -1.455 - i * 0.015], rot: [0.27, 0, 0], uv: false });

  // ================================================================ the flame sponsons
  for (const sd of [1, -1]) {
    const xp = XO + PT / 2, xf = SPX + 0.03;
    // a bay of riveted plate on the horn's flank, tapered in plan and in elevation (the Mark V's), its roof painted
    H.add(C.hull(THREE, [[sd * xp, 0.44, SPZ - 0.38], [sd * xp, 0.44, SPZ + 0.42], [sd * xp, 1.12, SPZ - 0.32], [sd * xp, 1.12, SPZ + 0.36],
      [sd * xf, 0.52, SPZ - 0.2], [sd * xf, 0.52, SPZ + 0.25], [sd * xf, 1.04, SPZ - 0.17], [sd * xf, 1.04, SPZ + 0.22]]), m.plate);
    H.add(C.hull(THREE, [[sd * xp, 1.125, SPZ - 0.32], [sd * xp, 1.125, SPZ + 0.36], [sd * (xf + 0.004), 1.046, SPZ - 0.17], [sd * (xf + 0.004), 1.046, SPZ + 0.22], [sd * xp, 1.115, SPZ - 0.32], [sd * (xf + 0.004), 1.036, SPZ - 0.17]]), m.platePaint);
    // the flame gun in a ball mount on the bay's face (at the data's mount), its copper nozzle straight out to the
    // side, a brass tip with the blue pilot flame; the naphtha line along under the bay
    H.add(new THREE.SphereGeometry(0.085, seg(14, 6), seg(10, 4)), mCast, { pos: [sd * SPX, 0.8, SPZ], uv: false });
    rod(H, [sd * (SPX + 0.04), 0.79, SPZ], [sd * (SPX + 0.17), 0.78, SPZ], 0.028, m.copper, 8);
    H.add(K.cyl(0.036, 0.03, 0.045, seg(10, 5), true), m.brass, { pos: [sd * (SPX + 0.18), 0.78, SPZ], rot: [0, 0, PI / 2] });
    if (!L2) H.add(K.ball(0.02, 5, 3), mPilot, { pos: [sd * (SPX + 0.215), 0.78, SPZ] });
    if (!L2) rod(H, [sd * (xp + 0.02), 0.46, SPZ - 0.42], [sd * (xp + 0.02), 0.46, SPZ + 0.46], 0.018, m.copper, 6);
    if (L0) H.rivets([...C.rivetLine([sd * (xf + 0.002), 0.56, SPZ - 0.17], [sd * (xf + 0.002), 0.56, SPZ + 0.22], [sd, 0, 0], { pitch: 0.07 }), ...C.rivetLine([sd * (xf + 0.002), 1.0, SPZ - 0.15], [sd * (xf + 0.002), 1.0, SPZ + 0.2], [sd, 0, 0], { pitch: 0.07 })], { r: 0.008, mat: m.dark });
    // a vision slit either side of the gun
    if (!L2) for (const dz of [-0.12, 0.17]) H.add(new THREE.PlaneGeometry(0.06, 0.018), mSlit, { pos: [sd * (xf + 0.002), 0.95, SPZ + dz], rot: [0, sd * PI / 2, 0], uv: false });
  }

  // ================================================================ lights, smoke, fire
  K.light({ bone: 'hull', pos: [0, 1.47, 1.32], color: K.PAL.lamp, size: 0.5, day: 0.02, night: 0.5, label: 'cab' });
  for (const sd of [1, -1]) K.light({ bone: 'hull', pos: [sd * 0.25, 1.21, 1.5], color: K.PAL.lamp, size: 0.6, day: 0.05, night: 0.9, label: 'headlamp' });
  for (const sd of [1, -1]) K.light({ bone: 'hull', pos: [sd * 0.3, ROOF + 0.09, (BOIL.z0 + BOIL.z1) / 2], color: K.PAL.fire, size: 0.9, day: 0.12, night: 0.8, flicker: 0.6, label: 'furnace' });
  for (const sd of [1, -1]) K.light({ bone: 'hull', pos: [sd * 0.24, 1.15, -1.54], color: 0xff3020, size: 0.25, day: 0.02, night: 0.5 });
  K.light({ bone: 'flash', pos: [0, 0, 0.1], color: 0xffb050, size: 2.6, day: 0.5, night: 1, when: 'shot' });
  for (const sd of [1, -1]) K.light({ bone: 'hull', pos: [sd * (SPX + 0.22), 0.78, SPZ], color: 0x6aa8ff, size: 0.35, day: 0.1, night: 0.6, flicker: 0.5 });
  // muzzles for the effects layer, each tagged with the data's weapon so the engine can pick the one that fired: the
  // howitzer's muzzle, the flame guns' nozzles (straight out to their own sides), the anti-air turrets' barrels
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.02], dir: [0, 0, 1], when: 'shot', size: [0.35, 1.0], color: 0xfff0c0, weapon: 'cannon' });
  for (const sd of [1, -1]) K.emit('muzzle', { bone: 'hull', pos: [sd * (SPX + 0.22), 0.78, SPZ], dir: [sd, -0.05, 0], when: 'shot', size: [0.1, 0.3], color: 0xffa040, weapon: 'flame' });
  for (const S of ['p', 's']) K.emit('muzzle', { bone: 'aa_' + S + '_guns', pos: [0, 0.13, 0.38], dir: [0, 0.34, 0.94], when: 'shot', size: [0.08, 0.25], color: 0xfff0c0, weapon: 'autocannon' });
  for (const sd of [1, -1]) K.emit('smoke', { bone: 'funnels', pos: [sd * FUN.x, FUN.h + 0.02, 0], dir: [0, 1, -0.2], rate: { idle: 3, walk: 6, attack: 5, death: 0 }, life: 2.6, speed: 0.6, spread: 0.15, rise: 0.3, size: [0.12, 0.55], color: 0x2a2624, color2: 0x7a7570, alpha: 0.5 });
  // the safety valves feather all the time and blow harder while it drives; Boiler Overdrive's burst rises off the
  // hull over them (fx.js overdrive)
  for (const x of [-0.06, 0.06]) K.emit('steam', { bone: 'hull', pos: [x, BOIL.y + BOIL.r + 0.12, -0.1], rate: { idle: 1, walk: 2, attack: 1.5 }, life: 0.9, size: [0.03, 0.14], label: 'safety valve' });
  for (const sd of [1, -1]) K.emit('dust', { bone: 'root', pos: [sd * XS, 0.05, CIRC[4][0] - 0.2], dir: [0, 0.4, -1], rate: { walk: 6 }, life: 1.3, speed: 0.3, spread: 0.3, size: [0.18, 0.7] });
  for (const [x, z] of [[0, BOIL.z0], [0.3, 0.1], [-0.2, -0.9], [0, 1.1]]) K.emit('fire', { bone: 'hull', pos: [x, ROOF + 0.2, z], rate: { death: 18 }, life: 0.8, size: [0.08, 0.3], label: 'burning' });
  K.emit('smoke', { bone: 'hull', pos: [0, ROOF + 0.3, -0.1], rate: { death: 8 }, life: 3, speed: 0.6, rise: 0.4, size: [0.2, 0.8], color: 0x1e1c1a, color2: 0x55504a, alpha: 0.6, label: 'wreck smoke' });
}

// the 2D convex hull (z, y) of points (monotone chain): counter-clockwise, its lower part running forward (+z)
function convex2(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// a closed polyline resampled every `step`, with the outward normal at each sample and the distance along it
function resample(poly, step) {
  const N = poly.length, cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + Math.hypot(poly[i % N][0] - poly[i - 1][0], poly[i % N][1] - poly[i - 1][1]));
  const len = cum[N], k = Math.max(8, Math.round(len / step)), p = [], s = [], nn = [];
  let area = 0; for (let i = 0; i < N; i++) { const a = poly[i], b = poly[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0;
  for (let i = 0; i < k; i++) {
    const d = i / k * len; let lo = 0, hi = N; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const a = poly[lo], b = poly[(lo + 1) % N], t = (d - cum[lo]) / (cum[lo + 1] - cum[lo] || 1), tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1;
    p.push([a[0] + tz * t, a[1] + ty * t]); nn.push(ccw ? [ty / l, -tz / l] : [-ty / l, tz / l]); s.push(d);
  }
  return { p, n: nn, s, len, ccw };
}
