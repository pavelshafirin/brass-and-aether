// Brass Concord parts: steam plant. Boilers in three sizes ([BOIL-S], [BOIL-M], [BOIL-L]), the five stack types
// ([STACK-F], [STACK-R], [STACK-S], [STACK-I], [FUNNEL]), boiler fittings (dome, safety valve, whistle, gauge, valve
// wheel, sight glass), pipes with flanges and brackets. Every builder: (K, bone, o) -> { sockets, bones, pose?, info };
// see concord_core.js for the conventions.
import { SPEC, V, part, qUp, cbox, rivetLine, rivetRing, flange, move } from './concord_core.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ================================================================ gauges, valves, glasses: G.1's fittings
// [GAUGE] A pressure gauge: a brass case and bezel, a cream face with a red sector and ticks, a black needle on a hub.
// Faces +z; the origin is the back of the case. o: { size: 'veh' | 'bld' | diameter, stem: length of a stem pipe down
// from the case's foot with a siphon loop (0: none) }. moving.needle turns about z; pose(v) sets it, v 0..1 (1 in the red).
export function gauge(K, bone, o = {}) {
  const P = part(K, bone, o, 'gauge'), { THREE, m, lod } = P;
  const d = typeof o.size === 'number' ? o.size : SPEC.gauge[o.size || 'veh'], R = d / 2, dep = d * 0.32, sg = P.seg(18, 6);
  P.add(K.cyl(R * 0.94, R, dep, sg), m.brass, { pos: [0, 0, dep / 2], rot: [PI / 2, 0, 0] });
  if (lod < 2) {
    P.add(new THREE.TorusGeometry(R * 0.93, R * 0.09, lod === 0 ? 5 : 3, sg), m.brass, { pos: [0, 0, dep] });
    P.add(new THREE.CircleGeometry(R * 0.86, sg), m.face, { pos: [0, 0, dep - 0.001] });
    // the red sector: the last fifth of the scale, at the right
    P.add(new THREE.RingGeometry(R * 0.66, R * 0.8, lod === 0 ? 6 : 3, 1, -PI / 4 - 0.55, 0.55), m.red, { pos: [0, 0, dep] });
  } else P.add(new THREE.CircleGeometry(R * 0.86, sg), m.face, { pos: [0, 0, dep + 0.001] });
  if (lod === 0) for (let i = 0; i <= 8; i++) { const a = 1.25 * PI - i / 8 * 1.5 * PI; P.add(new THREE.PlaneGeometry(R * 0.05, R * 0.16), m.dark, { pos: [Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72, dep + 0.0006], rot: [0, 0, a - PI / 2] }); }
  const needle = P.pivot('needle', [0, 0, dep + 0.0015]);
  if (lod < 2) {
    P.add(new THREE.CircleGeometry(R * 0.1, 6), m.brass, { at: needle, pos: [0, 0, 0.0005] });
  }
  if (o.stem) {
    const s = o.stem, r = d * 0.07;
    P.rod([0, -R * 0.9, dep / 2], [0, -R - s, dep / 2], r, m.brass);
    if (lod === 0) P.add(new THREE.TorusGeometry(R * 0.32, r, 4, 10), m.brass, { pos: [0, -R - s * 0.5, dep / 2], rot: [0, PI / 2, 0] });
    P.sock('stemEnd', [0, -R - s, dep / 2], [0, -1, 0]);
  }
  P.sock('back', [0, 0, 0], [0, 0, -1]); P.sock('face', [0, 0, dep], [0, 0, 1]);
  // the needle rests at o.value (0.62); pose(B, v) swings it to v
  const v0 = o.value === undefined ? 0.62 : o.value, ang = (v) => 0.75 * PI - K.clamp(v) * 1.5 * PI;
  P.add(new THREE.PlaneGeometry(R * 0.08, R * 0.72).translate(0, R * 0.3, 0).rotateZ(ang(v0) - PI / 2), m.dark, { at: needle });
  return P.done({ pose: (B, v) => move.turn(B, needle.bone, 'z', ang(v) - ang(v0)) });
}

// [VALVE] A valve handwheel, red with five spokes, on its spindle; with o.body 'globe' the valve itself: a cast body
// on the pipe (along x through the origin) with flanged ends, a bonnet and gland, the wheel on top. Axis +y.
// o: { size: 'veh' | 'bld' | diameter, body: 'globe' | 'none', pipe: pipe radius }. moving.wheel turns about y.
export function valveWheel(K, bone, o = {}) {
  const P = part(K, bone, o, 'valve'), { THREE, m, lod } = P;
  const d = typeof o.size === 'number' ? o.size : SPEC.valve[o.size || 'veh'], R = d / 2, body = o.body || 'none';
  let top = R * 0.5;
  if (body === 'globe') {
    const pr = o.pipe || R * 0.28, bR = pr * 1.9;
    P.add(K.ball(bR, P.seg(12, 6), P.seg(8, 4)), m.brass, { scale: [1.15, 1, 1] });
    for (const s of [-1, 1]) { P.rod([s * bR * 0.8, 0, 0], [s * bR * 1.9, 0, 0], pr * 1.05, m.brass); flange(P, [s * bR * 1.9, 0, 0], [1, 0, 0], pr); }
    P.add(K.cyl(bR * 0.62, bR * 0.75, bR * 0.9, P.seg(10, 6)), m.brass, { pos: [0, bR * 1.1, 0] });
    if (lod < 2) P.add(K.cyl(bR * 0.4, bR * 0.4, bR * 0.5, 6), m.brass, { pos: [0, bR * 1.75, 0] });
    top = bR * 2.6;
    P.sock('pipeA', [-bR * 1.9, 0, 0], [-1, 0, 0]); P.sock('pipeB', [bR * 1.9, 0, 0], [1, 0, 0]);
  }
  const spin = top + R * 0.35;
  P.rod([0, 0, 0], [0, spin + R * 0.08, 0], R * 0.07, m.steel, { seg: 6 });
  const wheel = P.pivot('wheel', [0, spin, 0]);
  const sg = P.seg(20, 8);
  P.add(new THREE.TorusGeometry(R * 0.9, R * 0.1, lod === 0 ? 6 : 4, sg), m.red, { at: wheel, rot: [PI / 2, 0, 0] });
  if (lod === 0) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; P.add(new THREE.BoxGeometry(R * 0.9, R * 0.09, R * 0.11).translate(R * 0.45, 0, 0), m.red, { at: wheel, rot: [0, a, 0] }); }
  else if (lod === 1) for (const a of [0, PI / 2]) P.add(new THREE.BoxGeometry(R * 1.8, R * 0.09, R * 0.11), m.red, { at: wheel, rot: [0, a, 0] });
  P.add(K.cyl(R * 0.18, R * 0.18, R * 0.2, P.seg(8, 5)), m.red, { at: wheel });
  if (lod === 0) P.add(K.cyl(R * 0.08, R * 0.1, R * 0.12, 6), m.brass, { at: wheel, pos: [0, R * 0.14, 0] });
  P.sock('wheel', [0, spin, 0]);
  return P.done({ pose: (B, a) => move.turn(B, wheel.bone, 'y', a) });
}

// A sight glass (water gauge): a glass tube between two brass cocks standing off a wall (the wall is z = 0, the glass
// toward +z), guard rods round the glass, a drain cock below. The water stands at o.level (0..1). o: { length }.
export function sightGlass(K, bone, o = {}) {
  const P = part(K, bone, o, 'sightGlass'), { THREE, m, lod } = P;
  const L = o.length || 0.15, off = o.off || L * 0.22, r = L * 0.055, lv = o.level === undefined ? 0.55 : o.level;
  for (const s of [-1, 1]) {
    const y = s * L / 2;
    P.add(P.lod < 2 ? cbox(K, r * 3.2, r * 2.6, r * 2.8, r * 0.5) : new THREE.BoxGeometry(r * 3, r * 2.4, r * 2.6), m.brass, { pos: [0, y + s * r * 0.6, off] });
    P.rod([0, y + s * r * 0.6, 0], [0, y + s * r * 0.6, off], r * 0.7, m.brass, { seg: P.seg(8, 4) });
    if (lod === 0) { P.rod([r * 1.4, y + s * r * 0.6, off], [r * 3.4, y + s * r * 0.6 + s * r, off], r * 0.35, m.dark, { seg: 4 }); P.add(K.ball(r * 0.6, 6, 4), m.dark, { pos: [r * 3.5, y + s * r * 0.6 + s * r * 1.05, off] }); }
  }
  const gl = L - r * 1.4;
  P.add(K.cyl(r, r, gl, P.seg(10, 5), true), m.gaugeGlass, { pos: [0, 0, off] });
  P.add(K.cyl(r * 0.8, r * 0.8, gl * lv, P.seg(8, 4)), m.glassDark, { pos: [0, -gl / 2 + gl * lv / 2, off] });
  if (lod === 0) {
    for (const a of [0.6, 2.2, 4.0]) P.rod([Math.cos(a) * r * 1.9, -L / 2 + r, off + Math.sin(a) * r * 1.9], [Math.cos(a) * r * 1.9, L / 2 - r, off + Math.sin(a) * r * 1.9], r * 0.22, m.brass, { seg: 4 });
    P.rod([0, -L / 2 - r * 1.8, off], [0, -L / 2 - r * 4.5, off], r * 0.5, m.brass, { seg: 6 });
    P.add(K.cyl(r * 0.8, r * 0.8, r * 1.2, 6), m.brass, { pos: [0, -L / 2 - r * 3.2, off] });
  }
  P.sock('wall', [0, 0, 0], [0, 0, -1]);
  return P.done();
}

// A safety valve, standing on +y from the origin (set it on a boiler's top). o.type: 'lever' (the weighted lever of
// small boilers, the walker demo's), 'ramsbottom' (two columns under a lever held by a spring: locomotives and large
// boilers), 'pop' (a brass bonnet: machines). sockets.steam is where the blow-off steam leaves.
export function safetyValve(K, bone, o = {}) {
  const P = part(K, bone, o, 'safety'), { m, lod } = P, s = o.scale || 1, type = o.type || 'lever';
  const sg = P.seg(12, 5);
  if (type === 'ramsbottom') {
    P.add(K.lathe([[0.05 * s, 0], [0.05 * s, 0.012 * s], [0.035 * s, 0.02 * s], [0.03 * s, 0.03 * s], [0, 0.03 * s]], sg), m.brass, { scale: [1.6, 1, 1] });
    for (const x of [-0.035, 0.035]) {
      P.add(K.lathe([[0.016 * s, 0], [0.016 * s, 0.07 * s], [0.022 * s, 0.075 * s], [0.022 * s, 0.09 * s], [0.012 * s, 0.1 * s], [0, 0.1 * s]], P.seg(10, 5)), m.brass, { pos: [x * s, 0.02 * s, 0] });
    }
    P.add(cbox(K, 0.11 * s, 0.012 * s, 0.014 * s, lod === 0 ? 0.003 * s : 0), m.dark, { pos: [0, 0.125 * s, 0] });
    if (lod === 0) { P.add(K.cyl(0.011 * s, 0.011 * s, 0.07 * s, 6), m.steel, { pos: [0, 0.08 * s, 0] }); for (let i = 0; i < 4; i++) P.add(new K.THREE.TorusGeometry(0.013 * s, 0.0025 * s, 3, 8), m.steel, { pos: [0, (0.055 + i * 0.015) * s, 0], rot: [PI / 2, 0, 0] }); }
    P.sock('steam', [0, 0.12 * s, 0]);
  } else if (type === 'pop') {
    P.add(K.lathe([[0.03 * s, 0], [0.03 * s, 0.01 * s], [0.02 * s, 0.018 * s], [0.02 * s, 0.05 * s], [0.028 * s, 0.056 * s], [0.028 * s, 0.075 * s], [0.012 * s, 0.085 * s], [0, 0.088 * s]], sg), m.brass);
    P.sock('steam', [0, 0.07 * s, 0]);
  } else {
    P.add(K.lathe([[0, 0], [0.03 * s, 0], [0.03 * s, 0.03 * s], [0.022 * s, 0.04 * s], [0.022 * s, 0.07 * s], [0.012 * s, 0.075 * s], [0, 0.075 * s]], sg), m.brass);
    P.add(cbox(K, 0.012 * s, 0.012 * s, 0.16 * s, 0), m.dark, { pos: [0, 0.082 * s, -0.06 * s], rot: [0.12, 0, 0] });
    P.rod([0, 0.02 * s, 0.025 * s], [0, 0.085 * s, 0.025 * s], 0.006 * s, m.dark, { seg: 5 });
    P.add(K.ball(0.022 * s, P.seg(10, 5), P.seg(8, 4)), m.dark, { pos: [0, 0.095 * s, -0.135 * s] });
    P.sock('steam', [0, 0.07 * s, 0]);
  }
  return P.done();
}

// A steam whistle: a valve on a stem, a pull lever, the brass bell and its cap. Stands on +y from the origin.
export function whistle(K, bone, o = {}) {
  const P = part(K, bone, o, 'whistle'), { m, lod } = P, s = o.scale || 1;
  P.rod([0, 0, 0], [0, 0.05 * s, 0], 0.01 * s, m.brass, { seg: P.seg(8, 4) });
  P.add(K.cyl(0.018 * s, 0.018 * s, 0.024 * s, P.seg(10, 5)), m.brass, { pos: [0, 0.055 * s, 0] });
  if (lod < 2) P.add(cbox(K, 0.075 * s, 0.006 * s, 0.008 * s, 0), m.dark, { pos: [0.03 * s, 0.06 * s, 0], rot: [0, 0, -0.25] });
  P.add(K.lathe([[0.012 * s, 0], [0.02 * s, 0.008 * s], [0.021 * s, 0.07 * s], [0.026 * s, 0.075 * s], [0.016 * s, 0.09 * s], [0.006 * s, 0.096 * s], [0, 0.1 * s]], P.seg(12, 5)), m.brass, { pos: [0, 0.066 * s, 0] });
  if (lod === 0) P.add(K.cyl(0.0215 * s, 0.0215 * s, 0.006 * s, 12, true), m.soot, { pos: [0, 0.082 * s, 0] });
  P.sock('steam', [0, 0.08 * s, 0]);
  return P.done();
}

// ================================================================ [BOIL-S], [BOIL-M], [BOIL-L]
// A boiler. size 's' (0.25 across, upright by default: a vertical boiler on a cast firebox base, stack from the
// crown), 'm' (0.45 across, lying along z on two saddles: the firing end with its door, gauge and glass at -z, a short
// smokebox at +z under the stack), 'l' (0.72 across, locomotive type: smokebox and door at +z, ring-seamed barrel,
// dome, Belpaire firebox at -z with the Ramsbottom valves on it).
// o: { size, orient 'v' | 'h', radius, length, skin: 'copper' | 'paint' (TC) | 'grey' | 'iron', bands (count),
//      dome, safety, whistle, gauge, glass, manhole, stays, saddles (false to leave them to the hull) }
// sockets: stack (smoke uptake: where a stack's base sits), dome, safety, whistle, gauge, glass, firebox (door centre),
//          steam (takeoff on the dome), smokebox (l: door centre), feet (array). The fittings are built by default;
//          pass false to leave a socket empty.
export function boiler(K, bone, o = {}) {
  const size = o.size || 'm', P = part(K, bone, o, 'boiler_' + size), { THREE, m, lod } = P;
  const orient = o.orient || (size === 's' ? 'v' : 'h');
  const R = o.radius || { s: 0.125, m: 0.225, l: 0.36 }[size];
  const skin = o.skin || (size === 'l' ? 'grey' : 'copper');
  const mSkin = { copper: m.copper, paint: m.paint, grey: m.grey, iron: m.plate, brass: m.brass }[skin] || m.copper;
  const sg = P.seg(size === 'l' ? 36 : size === 'm' ? 30 : 24, 8), on = (k, def = true) => o[k] === undefined ? def : o[k];
  const rivR = size === 'l' ? SPEC.rivet.veh * 1.2 : SPEC.rivet.veh;
  const gaugeD = size === 's' ? SPEC.gauge.veh : size === 'm' ? SPEC.gauge.veh * 1.2 : SPEC.gauge.veh * 1.5;
  const feet = [];
  const fittings = [];   // [builder, socket name, options, axis]

  if (orient === 'v') {
    // ---------------------------------------------------------------- the vertical boiler
    const H = o.length || 0.36, fb = H * 0.3;                 // overall barrel height, firebox base height
    const yb = fb, yt = fb + H * 0.62;                       // barrel from firebox top to crown
    // the firebox base: a cast-iron drum a little wider than the barrel, a moulded foot ring, three feet
    P.add(K.lathe([[R * 1.12, 0], [R * 1.12, 0.012], [R * 1.06, 0.02], [R * 1.06, fb - 0.012], [R * 1.1, fb - 0.006], [R * 1.1, fb], [R * 0.6, fb]], sg), m.dark);
    if (lod < 2) for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3 * TAU + PI / 2; P.add(cbox(K, R * 0.3, 0.03, R * 0.42, lod === 0 ? 0.006 : 0), m.dark, { pos: [Math.cos(a) * R * 1.12, 0.015, Math.sin(a) * R * 1.12], rot: [0, -a, 0] }); feet.push([Math.cos(a) * R * 1.12, 0, Math.sin(a) * R * 1.12]); }
    // the firebox door at the front, glowing round its edges, and the ash-pan door below
    const dz = R * 1.06;
    P.add(new THREE.BoxGeometry(R * 0.62, fb * 0.5, 0.01), m.fire, { pos: [0, fb * 0.56, dz - 0.002] });
    P.add(P.lod < 2 ? cbox(K, R * 0.58, fb * 0.44, 0.022, 0.005) : new THREE.BoxGeometry(R * 0.58, fb * 0.44, 0.02), m.dark, { pos: [0.006, fb * 0.56, dz + 0.012], rot: [0, -0.12, 0] });
    if (lod === 0) {
      for (const y of [-0.12, 0.12]) P.add(cbox(K, R * 0.2, 0.012, 0.012, 0), m.brass, { pos: [-R * 0.3, fb * (0.56 + y), dz + 0.02] });
      P.add(cbox(K, 0.012, 0.035, 0.016, 0.003), m.brass, { pos: [R * 0.27, fb * 0.56, dz + 0.03] });
      P.add(cbox(K, R * 0.5, fb * 0.12, 0.012, 0.003), m.dark, { pos: [0, fb * 0.16, dz + 0.004] });
    }
    P.sock('firebox', [0, fb * 0.56, dz + 0.02], [0, 0, 1]);
    // the barrel, its bands and the riveted ring seam at its foot
    P.add(K.cyl(R, R, yt - yb, sg, true), mSkin, { pos: [0, (yb + yt) / 2, 0] });
    const nb = o.bands === undefined ? 2 : o.bands;
    for (let i = 0; i < nb; i++) { const y = yb + (yt - yb) * (i + 1) / (nb + 1); P.add(K.cyl(R + 0.005, R + 0.005, 0.018, sg, lod > 0), m.brass, { pos: [0, y, 0] }); }
    P.rivets(rivetRing([0, yb + 0.018, 0], R + 0.001, 'y', { pitch: SPEC.rivet.pitch }), { r: rivR, mat: m.brass });
    // the crown: a dished top, riveted round its seam
    P.add(K.lathe([[R + 0.004, 0], [R + 0.004, 0.012], [R * 0.95, R * 0.22], [R * 0.75, R * 0.4], [R * 0.4, R * 0.52], [0, R * 0.55]], sg), m.brass, { pos: [0, yt, 0] });
    P.rivets(rivetRing([0, yt + 0.008, 0], R + 0.003, 'y'), { r: rivR, mat: m.dark });
    P.sock('stack', [0, yt + R * 0.53, 0]);
    P.sock('safety', [R * 0.55, yt + R * 0.36, -R * 0.2]);
    P.sock('whistle', [-R * 0.5, yt + R * 0.38, -R * 0.25]);
    P.sock('dome', [0, yt + R * 0.55, 0]);
    P.sock('steam', [-R * 0.62, yt + R * 0.3, R * 0.3], V.norm([-0.6, 0.6, 0.3]));
    P.sock('gauge', [R * 0.45, yb + (yt - yb) * 0.75, R * 0.9], [0, 0, 1]);
    P.sock('glass', [-R * 0.55, yb + (yt - yb) * 0.45, R * 0.84], V.norm([-0.55, 0, 0.84]));
    if (on('safety')) fittings.push([safetyValve, 'safety', { type: 'lever', scale: R / 0.14 }]);
    if (on('whistle', size !== 's')) fittings.push([whistle, 'whistle', { scale: R / 0.14 }]);
    if (on('gauge')) fittings.push([gauge, 'gauge', { size: gaugeD, value: 0.6 }, 'z']);
    if (on('glass', size !== 's')) fittings.push([sightGlass, 'glass', { length: (yt - yb) * 0.45 }, 'z']);
    if (lod < 2) P.add(K.cyl(R * 0.22, R * 0.26, 0.03, P.seg(12, 6)), m.brass, { pos: [0, yt + R * 0.53, 0] });
  } else {
    // ---------------------------------------------------------------- the horizontal boiler (along z)
    const L = o.length || { s: 0.4, m: 0.7, l: 1.3 }[size];
    const sad = o.saddles === false ? 0 : (size === 'l' ? 0.12 : size === 'm' ? 0.08 : 0.05);
    const yc = o.saddles === false ? 0 : R + sad;              // the barrel's axis height
    const z0 = -L / 2, z1 = L / 2;
    const C = (z, a, off = 0) => [Math.cos(a) * (R + off), yc + Math.sin(a) * (R + off), z];
    // barrel: rings of plate (l: three courses stepping in, as a locomotive's telescopic barrel), each seam riveted
    const courses = size === 'l' ? 3 : 1;
    for (let i = 0; i < courses; i++) {
      const a = z0 + L * i / courses, b = z0 + L * (i + 1) / courses, r = R - i * 0.004;
      P.add(K.cyl(r, r, b - a, sg, true), mSkin, { pos: [0, yc, (a + b) / 2], rot: [PI / 2, 0, 0] });
      if (i) { P.add(K.cyl(r + 0.004, r + 0.004, 0.012, sg, true), mSkin, { pos: [0, yc, a], rot: [PI / 2, 0, 0] }); P.rivets(rivetRing([0, yc, a + 0.01], r + 0.004, 'z'), { r: rivR, mat: m.dark }); }
    }
    // bands (lagging bands, brass), skipping where the dome sits
    const nb = o.bands === undefined ? (size === 'l' ? 4 : 3) : o.bands;
    for (let i = 0; i < nb; i++) { const z = z0 + L * (i + 0.5) / nb; P.add(K.cyl(R + 0.006, R + 0.006, size === 'l' ? 0.03 : 0.02, sg, lod > 0), m.brass, { pos: [0, yc, z], rot: [PI / 2, 0, 0] }); }
    // the firing end (-z): l has a Belpaire firebox behind the barrel; s and m a flat back head with the door
    let zb = z0;
    if (size === 'l') {
      const fl = R * 1.15, fw = R * 1.9, ft = yc + R * 0.95, fbt = 0.04;
      zb = z0 - fl;
      P.add(cbox(K, fw, ft - fbt, fl, lod < 2 ? 0.05 : 0), mSkin, { pos: [0, fbt + (ft - fbt) / 2, z0 - fl / 2] });
      // the round throat where the barrel meets the firebox, its rivet row, and the ash pan under the firebox
      P.add(K.cyl(R + 0.01, R + 0.01, 0.04, sg, true), m.brass, { pos: [0, yc, z0 + 0.01], rot: [PI / 2, 0, 0] });
      P.add(new THREE.BoxGeometry(fw * 0.85, fbt, fl * 0.9), m.dark, { pos: [0, fbt / 2, z0 - fl / 2] });
      if (lod === 0) {
        for (const s of [-1, 1]) P.rivets(rivetLine([s * fw / 2, 0.08, z0 - 0.02], [s * fw / 2, ft - 0.06, z0 - 0.02], [s, 0, 0]), { r: rivR, mat: m.dark });
        P.rivets(rivetLine([-fw / 2 + 0.06, ft, z0 - fl + 0.03], [fw / 2 - 0.06, ft, z0 - fl + 0.03], [0, 1, 0]), { r: rivR, mat: m.dark });
        // wash-out plugs along the firebox shoulders
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) P.add(K.cyl(0.012, 0.012, 0.01, 6), m.brass, { pos: [s * (fw / 2 + 0.003), ft - 0.08, z0 - fl * (0.25 + k * 0.25)], rot: [0, 0, PI / 2] });
      }
      // the back plate: the fire-hole door glowing round its edge, two water gauges and the pressure gauge above
      const bz = zb;
      P.add(new THREE.BoxGeometry(R * 0.5, R * 0.36, 0.01), m.fire, { pos: [0, yc - R * 0.35, bz - 0.002] });
      P.add(lod < 2 ? cbox(K, R * 0.46, R * 0.32, 0.024, 0.006) : new THREE.BoxGeometry(R * 0.46, R * 0.32, 0.02), m.dark, { pos: [0, yc - R * 0.35, bz - 0.014] });
      if (lod === 0) P.add(cbox(K, R * 0.3, 0.014, 0.012, 0), m.brass, { pos: [0, yc - R * 0.35, bz - 0.03] });
      P.sock('firebox', [0, yc - R * 0.35, bz - 0.03], [0, 0, -1]);
      P.sock('gauge', [R * 0.4, yc + R * 0.5, bz], [0, 0, -1]);
      P.sock('glass', [-R * 0.55, yc + R * 0.1, bz], [0, 0, -1]);
      P.sock('safety', [0, ft, z0 - fl * 0.55]);
      P.sock('whistle', [R * 0.45, ft, z0 - fl * 0.3]);
      if (o.saddles !== false) for (const s of [-1, 1]) feet.push([s * fw * 0.4, 0, z0 - fl / 2]);
    } else {
      // a dished back head with the furnace door and the stays' nuts
      P.add(K.lathe([[R + 0.004, 0], [R + 0.004, 0.012], [R * 0.9, R * 0.12], [R * 0.5, R * 0.17], [0, R * 0.18]], sg), mSkin, { pos: [0, yc, z0], rot: [-PI / 2, 0, 0], scale: [1, 0.35, 1] });
      P.add(new THREE.CircleGeometry(R * 0.32, P.seg(16, 6)), m.fire, { pos: [0, yc - R * 0.3, z0 - R * 0.066], rot: [0, PI, 0] });
      P.add(K.cyl(R * 0.3, R * 0.3, 0.02, P.seg(16, 6)), m.dark, { pos: [R * 0.03, yc - R * 0.3, z0 - R * 0.07 - 0.01], rot: [PI / 2, 0, 0] });
      if (lod === 0) {
        P.add(new THREE.TorusGeometry(R * 0.31, 0.006, 4, 16), m.brass, { pos: [0, yc - R * 0.3, z0 - R * 0.07 - 0.02] });
        for (const y of [-0.1, 0.1]) P.add(cbox(K, R * 0.18, 0.01, 0.01, 0), m.brass, { pos: [-R * 0.25, yc - R * 0.3 + y * R, z0 - R * 0.07 - 0.022] });
        if (on('stays')) for (const [x, y] of [[-0.5, 0.45], [0.5, 0.45], [-0.55, 0.15], [0.55, 0.15]]) P.add(K.cyl(0.012, 0.012, 0.014, 6), m.steel, { pos: [x * R, yc + y * R, z0 - R * 0.06 - 0.008], rot: [PI / 2, 0, 0] });
      }
      P.sock('firebox', [0, yc - R * 0.3, z0 - R * 0.09], [0, 0, -1]);
      P.sock('gauge', [R * 0.42, yc + R * 0.55, z0 - R * 0.02], [0, 0, -1]);
      P.sock('glass', [-R * 0.62, yc + R * 0.08, z0 - R * 0.04], [0, 0, -1]);
      P.sock('safety', [0, yc + R, z0 + L * 0.22]);
      P.sock('whistle', [R * 0.35, yc + R * 0.93, z0 + L * 0.1]);
    }
    // the front: l a smokebox and door; s, m a short smokebox ring (black) closed by a dished end
    const sbL = size === 'l' ? R * 0.9 : R * 0.45, sbR = size === 'l' ? R + 0.018 : R + 0.008;
    P.add(K.cyl(sbR, sbR, sbL, sg, true), m.black, { pos: [0, yc, z1 + sbL / 2 - 0.005], rot: [PI / 2, 0, 0] });
    P.rivets(rivetRing([0, yc, z1 + 0.012], sbR + 0.001, 'z'), { r: rivR, mat: m.dark });
    const zf = z1 + sbL;
    if (size === 'l') {
      // the smokebox door: dished, two hinge straps across, a dart (handle and wheel) at the centre, a lamp iron
      P.add(K.cyl(sbR + 0.012, sbR + 0.012, 0.03, sg), m.black, { pos: [0, yc, zf], rot: [PI / 2, 0, 0] });
      P.add(K.lathe([[R * 0.92, 0], [R * 0.8, R * 0.06], [R * 0.4, R * 0.1], [0, R * 0.11]], sg), m.black, { pos: [0, yc, zf + 0.015], rot: [PI / 2, 0, 0] });
      if (lod < 2) {
        for (const y of [0.45, -0.45]) P.add(cbox(K, R * 1.3, 0.03, 0.018, lod === 0 ? 0.005 : 0), m.dark, { pos: [-R * 0.25, yc + y * R, zf + 0.04] });
        for (const y of [0.45, -0.45]) P.add(K.cyl(0.02, 0.02, 0.06, 8), m.dark, { pos: [-R * 0.92, yc + y * R, zf + 0.03] });
        P.add(K.cyl(0.03, 0.03, 0.04, 8), m.brass, { pos: [0, yc, zf + 0.06], rot: [PI / 2, 0, 0] });
        P.add(new THREE.TorusGeometry(0.045, 0.007, 4, 10), m.brass, { pos: [0, yc, zf + 0.085] });
        P.add(cbox(K, 0.11, 0.014, 0.014, 0), m.steel, { pos: [0, yc, zf + 0.09], rot: [0, 0, 0.6] });
      }
      P.sock('smokebox', [0, yc, zf + 0.1], [0, 0, 1]);
    } else {
      P.add(K.lathe([[sbR, 0], [sbR, 0.01], [R * 0.85, R * 0.1], [R * 0.45, R * 0.14], [0, R * 0.15]], sg), m.black, { pos: [0, yc, zf], rot: [PI / 2, 0, 0], scale: [1, 0.35, 1] });
      if (lod === 0) P.add(K.cyl(R * 0.3, R * 0.3, 0.012, 14), m.dark, { pos: [0, yc, zf + R * 0.05], rot: [PI / 2, 0, 0] });
    }
    P.sock('stack', [0, yc + sbR - 0.004, z1 + sbL / 2]);
    // saddles: cast cradles shaped to the barrel, on a foot plate, tied by stays
    if (o.saddles !== false) {
      const zs = size === 'l' ? [z1 - L * 0.1, z0 + L * 0.35] : [z0 + L * 0.2, z1 - L * 0.12];
      for (const z of zs) {
        const w = R * 1.6, sh = new THREE.Shape(), n = lod === 0 ? 10 : 4;
        sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, yc - Math.sqrt(Math.max(0, R * R - (w / 2) ** 2)));
        for (let i = 0; i <= n; i++) { const x = w / 2 - w * i / n; sh.lineTo(x, yc - Math.sqrt(Math.max(0, R * R - x * x)) + 0.002); }
        sh.lineTo(-w / 2, 0);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025);
        P.add(g, m.dark, { pos: [0, 0, z] });
        P.add(new THREE.BoxGeometry(w + 0.04, 0.02, 0.1), m.dark, { pos: [0, 0.01, z] });
        feet.push([0, 0, z]);
      }
      if (on('stays') && lod < 2) for (const s of [-1, 1]) P.rod([s * R * 0.62, 0.05, zs[0]], [s * R * 0.62, 0.05, zs[1]], 0.008, m.steel, { seg: 5 });
    }
    // the dome (brass) on the top, its base flange shaped to the barrel; manhole forward of it (m)
    const domeZ = o.domeZ !== undefined ? o.domeZ : size === 'l' ? L * 0.05 : -L * 0.05;
    if (on('dome')) {
      const dr = size === 'l' ? R * 0.34 : R * 0.36, dh = size === 'l' ? R * 0.55 : R * 0.6, ds = P.seg(20, 6);
      const g = K.lathe([[dr * 1.35, -0.02], [dr * 1.3, R * 0.04], [dr, R * 0.1], [dr, dh * 0.72], [dr * 0.96, dh * 0.82], [dr * 0.78, dh * 0.95], [dr * 0.4, dh * 1.02], [0, dh * 1.04]], ds);
      // seat the flange on the barrel: drop each vertex below the barrel's top by the barrel's curve under it
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i); if (y < R * 0.12) pa.setY(i, y - (R - Math.sqrt(Math.max(0, R * R - x * x)))); }
      g.computeVertexNormals();
      P.add(g, m.brass, { pos: [0, yc + R, domeZ] });
      P.sock('dome', [0, yc + R + dh * 1.04, domeZ]);
      P.sock('steam', [dr + 0.004, yc + R + dh * 0.45, domeZ], [1, 0, 0]);
      if (lod < 2) P.add(K.cyl(dr * 1.04, dr * 1.04, 0.018, ds, true), m.brass, { pos: [0, yc + R + dh * 0.72, domeZ] });
    }
    if (on('manhole', size === 'm')) {
      const mz = z1 - L * 0.22, g = K.cyl(1, 1, 0.022, P.seg(16, 6));
      P.add(g, m.dark, { pos: [0, yc + R + 0.004, mz], scale: [R * 0.32, 1, R * 0.24] });
      if (lod < 2) P.add(cbox(K, R * 0.5, 0.018, 0.02, 0), m.dark, { pos: [0, yc + R + 0.024, mz] });
      if (lod === 0) { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, p = [Math.cos(a) * R * 0.27, yc + R + 0.016, mz + Math.sin(a) * R * 0.2]; p.n = [0, 1, 0]; P.rivets([p], { r: rivR * 1.3, mat: m.steel }); } }
    }
    if (on('safety')) fittings.push([safetyValve, 'safety', { type: size === 'l' ? 'ramsbottom' : 'lever', scale: size === 'l' ? 1.4 : R / 0.16 }]);
    if (on('whistle', size !== 's')) fittings.push([whistle, 'whistle', { scale: size === 'l' ? 1.4 : R / 0.18 }]);
    if (on('gauge')) fittings.push([gauge, 'gauge', { size: gaugeD, value: 0.58 }, 'z']);
    if (on('glass', size !== 's')) fittings.push([sightGlass, 'glass', { length: R * 0.6 }, 'z']);
  }
  P.sockets.feet = feet.map((p) => P.at(p, [0, -1, 0]));
  // the fittings, each its own part set on its socket (built at the same LOD), merged into this part's root
  const fitted = {};
  for (const [fn, sname, fo, axis] of fittings) {
    const s = P.sockets[sname]; if (!s) continue;
    fitted[sname] = P.sub(fn, s, { ...fo, axis, ghost: lod === 2 && fn !== safetyValve }, sname);
  }
  if (fitted.gauge) P.bones.needle = fitted.gauge.bones.needle;
  return P.done({ fitted });
}

// ================================================================ stacks: [STACK-F], [STACK-R], [STACK-S], [STACK-I], [FUNNEL]
// type 'F' the machine flue (iron, two brass collars, flared crown, spark arrester of crossed hoops over a soot-black
// mouth; o.seat: the radius of a barrel lying along z under it, so the base flange sits on the curve), 'R' the round
// brick building stack (iron hoops every 0.3, corbelled crown with an iron band), 'S' the square brick stack (string
// course, corbelled cap, coping), 'I' the riveted iron stack with guy wires (works and refits), 'FUNNEL' the
// Landship's oval steel funnel (raked, TC band, soot-black top, whistle and steam pipe aft, ladder).
// o: { type, height: 'short' | 'mid' | 'tall' | number, radius, guys (I: count), guyR (anchor radius), tc (band) }
// sockets: top (the mouth: where smoke leaves), base.
export function stack(K, bone, o = {}) {
  const type = o.type || 'F', P = part(K, bone, o, 'stack_' + type), { THREE, m, lod } = P;
  const H = typeof o.height === 'number' ? o.height : ({ F: { short: 0.25, mid: 0.44, tall: 0.6 }, R: { short: 1.2, mid: 2.0, tall: 3.0 }, S: { short: 1.2, mid: 2.2, tall: 3.4 }, I: { short: 1.0, mid: 2.0, tall: 3.0 }, FUNNEL: { short: 0.5, mid: 0.7, tall: 0.9 } }[type][o.height || 'mid']);
  const sg = (n) => P.seg(n, 6);
  if (type === 'F') {
    const r = o.radius || 0.068, s = r / 0.068;
    // the flue and its flared crown (LOD 1: the crown as one flare, no bottom, the mouth left open over the soot disc)
    const prof = lod === 0 ? [[0, 0], [0.085 * s, 0], [0.085 * s, 0.05 * s], [r, 0.07 * s], [r * 0.97, H - 0.08 * s], [r + 0.022 * s, H - 0.03 * s], [r + 0.032 * s, H], [r + 0.02 * s, H + 0.006 * s], [r * 1.03, H - 0.02 * s], [0, H - 0.02 * s]]
      : [[0.085 * s, 0.03 * s], [r, 0.07 * s], [r * 0.97, H - 0.08 * s], [r + 0.032 * s, H], [r * 1.03, H - 0.02 * s]];
    const g = K.lathe(prof, sg(20));
    P.add(g, m.dark);
    // the base flange, seated on a barrel of radius o.seat lying along z (or flat)
    const fg = K.lathe(lod === 0 ? [[0.075 * s, 0.03 * s], [0.135 * s, 0.005 * s], [0.14 * s, -0.012 * s], [0.12 * s, -0.03 * s], [0.07 * s, -0.03 * s]] : [[0.075 * s, 0.03 * s], [0.14 * s, -0.005 * s], [0.12 * s, -0.03 * s]], sg(20));
    if (o.seat) { const pa = fg.attributes.position, Rs = o.seat; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i); if (y < 0) pa.setY(i, y - (Rs - Math.sqrt(Math.max(0, Rs * Rs - x * x)))); } fg.computeVertexNormals(); }
    P.add(fg, m.dark, { pos: [0, 0.03 * s, 0], scale: [1, 1, 1] });
    if (lod < 2) for (const y of [0.075 * s, H - 0.1 * s]) P.add(new THREE.TorusGeometry(r + 0.002, 0.013 * s, lod === 0 ? 5 : 3, lod === 0 ? 16 : 7), m.brass, { pos: [0, y, 0], rot: [PI / 2, 0, 0] });
    P.add(new THREE.CircleGeometry(r * 1.02, sg(16)), m.soot, { pos: [0, H - 0.018 * s, 0], rot: [-PI / 2, 0, 0] });
    if (lod < 2) {
      for (const a of (lod === 0 ? [0, PI / 2] : [0])) P.add(new THREE.TorusGeometry(r * 1.1, 0.005 * s, 3, lod === 0 ? 12 : 6, PI), m.dark, { pos: [0, H - 0.005 * s, 0], rot: [0, a, 0] });
      if (lod === 0) P.add(K.ball(0.012 * s, 6, 4), m.brass, { pos: [0, H + r * 1.1, 0] });
    }
    P.rivets(rivetRing([0, 0.035 * s, 0], 0.113 * s, 'y', { count: 8 }).map((p) => { p.n = [0, 1, 0]; return p; }), { r: SPEC.rivet.veh * 1.4, mat: m.steel });
    P.sock('top', [0, H + 0.02, 0]); P.sock('base', [0, 0, 0], [0, -1, 0]);
    P.sock('stay', [0, H * 0.7, 0]);
  } else if (type === 'R') {
    const rb = o.radius || 0.2 * Math.sqrt(H / 2.4), rt = rb * 0.78, ph = 0.3;
    P.add(K.cyl(rb * 1.3, rb * 1.38, ph, 8), m.stone, { rot: [0, PI / 8, 0], pos: [0, ph / 2, 0] });
    if (lod < 2) P.add(K.cyl(rb * 1.22, rb * 1.32, 0.04, 8), m.stone, { rot: [0, PI / 8, 0], pos: [0, ph + 0.02, 0] });
    P.add(K.cyl(rt, rb, H - ph - 0.22, sg(20), true), m.brick, { pos: [0, ph + (H - ph - 0.22) / 2, 0] });
    const rAt = (y) => rb + (rt - rb) * (y - ph) / (H - ph - 0.22);
    // the hoops every 0.45 (LOD 1: every 1.2, flat bands)
    if (lod < 2) for (let y = ph + 0.3; y < H - 0.35; y += lod === 0 ? 0.45 : 1.2) P.add(new THREE.TorusGeometry(rAt(y) + 0.004, 0.012, lod === 0 ? 3 : 2, sg(20)), m.dark, { pos: [0, y, 0], rot: [PI / 2, 0, 0] });
    // the corbelled crown: courses stepping out, an iron band, the cap
    const yc = H - 0.22;
    P.add(K.lathe(lod === 0 ? [[rt, 0], [rt + 0.03, 0.03], [rt + 0.03, 0.055], [rt + 0.055, 0.085], [rt + 0.055, 0.12], [rt + 0.07, 0.15], [rt + 0.07, 0.2], [rt + 0.02, 0.21], [rt + 0.02, 0.16]] : [[rt, 0], [rt + 0.055, 0.07], [rt + 0.07, 0.15], [rt + 0.07, 0.2], [rt + 0.02, 0.21]], sg(20)), m.brick, { pos: [0, yc, 0], uv: 6 });
    P.add(K.cyl(rt + 0.075, rt + 0.075, 0.04, sg(20), true), (o.tc === false) ? m.dark : m.paint, { pos: [0, yc + 0.17, 0] });
    P.add(K.cyl(rt + 0.02, rt + 0.02, 0.01, sg(16)), m.soot, { pos: [0, H - 0.04, 0] });
    P.sock('top', [0, H, 0]); P.sock('base', [0, 0, 0], [0, -1, 0]);
  } else if (type === 'S') {
    // (a short chimney stack on a roof: the stone base and the cap's courses shrink with it)
    const hb = o.radius || 0.27 * Math.sqrt(H / 2.4), ht = hb * 0.76, ph = Math.min(0.36, H * 0.12), kc = Math.min(1, H / 1.2), cp = 0.3 * kc;
    const sq = (rT, rB, h, open = false) => { const g = K.cyl(rT * Math.SQRT2, rB * Math.SQRT2, h, 4, open).rotateY(PI / 4).toNonIndexed(); g.computeVertexNormals(); return g; };
    P.add(sq(hb * 1.22, hb * 1.3, ph), m.stone, { pos: [0, ph / 2, 0] });
    P.add(sq(ht, hb, H - ph - cp, true), m.brick, { pos: [0, ph + (H - ph - cp) / 2, 0] });
    const rAt = (y) => hb + (ht - hb) * (y - ph) / (H - ph - cp);
    if (lod < 2) for (const k of [0.45, 0.72]) { const y = ph + (H - ph - cp) * k; P.add(sq(rAt(y) + 0.012, rAt(y) + 0.012, 0.045), m.dark, { pos: [0, y, 0] }); }
    const yc = H - cp;
    P.add(sq(ht + 0.025, ht, 0.05 * kc), m.stone, { pos: [0, yc + 0.025 * kc, 0] });
    P.add(sq(ht + 0.06 * kc, ht + 0.025, 0.07 * kc), m.brick, { pos: [0, yc + 0.085 * kc, 0] });
    P.add(sq(ht + 0.06 * kc, ht + 0.06 * kc, 0.1 * kc, true), m.brick, { pos: [0, yc + 0.17 * kc, 0] });
    P.add(sq(ht + 0.085 * kc, ht + 0.085 * kc, 0.045 * kc), m.stone, { pos: [0, H - 0.0225 * kc, 0] });
    if (o.tc !== false && lod < 2) P.add(sq(ht + 0.07 * kc, ht + 0.07 * kc, 0.05 * kc), m.paint, { pos: [0, yc + 0.17 * kc, 0] });
    P.add(sq(ht - 0.01, ht - 0.01, 0.006), m.soot, { pos: [0, H + 0.001, 0] });
    P.sock('top', [0, H, 0]); P.sock('base', [0, 0, 0], [0, -1, 0]);
  } else if (type === 'I') {
    const r = o.radius || 0.11 * Math.sqrt(H / 2), ph = 0.22, nc = Math.max(2, Math.round((H - ph) / 0.36));
    // plinth of brick with a stone cap, a cast foot ring bolted down
    P.add(cbox(K, r * 3.2, ph, r * 3.2, lod < 2 ? 0.01 : 0), m.brick, { pos: [0, ph / 2, 0] });
    P.add(cbox(K, r * 3.5, 0.035, r * 3.5, lod < 2 ? 0.008 : 0), m.stone, { pos: [0, ph, 0] });
    P.add(K.lathe([[r * 1.6, 0], [r * 1.6, 0.02], [r * 1.15, 0.035], [r, 0.08]], sg(18)), m.dark, { pos: [0, ph + 0.015, 0] });
    if (lod === 0) P.rivets(rivetRing([0, ph + 0.04, 0], r * 1.42, 'y', { count: 8 }).map((p) => { p.n = [0, 1, 0]; return p; }), { r: 0.012, mat: m.steel });
    // courses of riveted plate, each lapped over the one above it (the gases run up inside)
    for (let i = 0; i < nc; i++) {
      const y0 = ph + 0.03 + (H - ph - 0.03) * i / nc, y1 = ph + 0.03 + (H - ph - 0.03) * (i + 1) / nc, rr = r * (1 - i * 0.02);
      P.add(K.cyl(rr, rr + 0.003, y1 - y0, sg(20), true), m.plate, { pos: [0, (y0 + y1) / 2, 0], uv: false });
      if (lod < 2) P.add(K.cyl(rr + 0.005, rr + 0.005, 0.016, sg(20), true), m.dark, { pos: [0, y0 + 0.008, 0] });
      P.rivets(rivetRing([0, y0 + 0.02, 0], rr + 0.003, 'y'), { r: SPEC.rivet.bld * 0.8, mat: m.dark });
    }
    const rt = r * (1 - (nc - 1) * 0.02);
    P.add(K.lathe([[rt, 0], [rt + 0.03, 0.02], [rt + 0.03, 0.05], [rt, 0.05]], sg(20)), m.dark, { pos: [0, H - 0.05, 0] });
    P.add(K.cyl(rt * 0.98, rt * 0.98, 0.006, sg(16)), m.soot, { pos: [0, H - 0.02, 0] });
    // guy wires from a band at two thirds of the height to anchors in the ground, turnbuckles near the foot
    const ng = o.guys || 3, gR = o.guyR || H * 0.45, gy = ph + (H - ph) * 0.68;
    P.add(K.cyl(r * 1.06, r * 1.06, 0.04, sg(16), true), m.dark, { pos: [0, gy, 0] });
    for (let i = 0; i < ng; i++) {
      const a = (i + 0.5) / ng * TAU + (o.guyA || 0), ax = Math.cos(a), az = Math.sin(a), top = [ax * r * 1.08, gy, az * r * 1.08], foot = [ax * gR, 0.03, az * gR];
      P.rod(top, foot, lod === 0 ? 0.004 : 0.006, m.dark, { seg: 3, open: true });
      if (lod < 2) P.add(cbox(K, 0.06, 0.03, 0.06, 0), m.stone, { pos: [ax * gR, 0.015, az * gR] });
      if (lod === 0) P.add(K.cyl(0.008, 0.008, 0.06, 6), m.steel, { pos: V.lerp(top, foot, 0.85), q: qUp(THREE, V.sub(top, foot)) });
    }
    P.sock('top', [0, H, 0]); P.sock('base', [0, 0, 0], [0, -1, 0]); P.sock('guyBand', [0, gy, 0]);
  } else {
    // FUNNEL: an oval steel funnel raked aft, a casing collar at its foot, a TC band, a black top; a steam pipe up its
    // after side to the whistle; a ladder up the forward side
    const rx = o.radius || 0.14, rz = rx * 1.45, rake = o.rake === undefined ? 0.12 : o.rake, nr = lod === 0 ? 7 : 4;
    const ring = (k, scl = 1) => ({ p: [0, H * k, -Math.tan(rake) * H * k], rx: rx * scl, ry: rz * scl });
    const rings = []; for (let i = 0; i <= nr; i++) rings.push(ring(i / nr, i === nr ? 1.02 : 1));
    P.add(K.loft(rings, { up: [0, 0, 1], seg: sg(20), caps: false }), m.grey);
    P.add(K.loft([ring(0, 1.25), ring(0.08, 1.12), ring(0.12, 1.0)], { up: [0, 0, 1], seg: sg(20), caps: false }), m.dark);
    P.add(K.loft([ring(0.62, 1.02), ring(0.74, 1.02)], { up: [0, 0, 1], seg: sg(20) }), m.paint);
    P.add(K.loft([ring(0.86, 1.015), ring(1.0, 1.025)], { up: [0, 0, 1], seg: sg(20), caps: false }), m.black);
    P.add(K.loft([ring(0.985, 0.94), ring(0.99, 0.94)], { up: [0, 0, 1], seg: sg(16) }), m.soot);
    if (lod < 2) P.add(K.loft([ring(1.0, 1.07), ring(1.025, 1.07)], { up: [0, 0, 1], seg: sg(20) }), m.dark);
    const zt = (k) => -Math.tan(rake) * H * k;
    if (lod < 2) {
      P.rod([0, H * 0.05, -rz - 0.03], [0, H * 0.9, zt(0.9) - rz - 0.03], 0.014, m.copper, { seg: P.seg(8, 4) });
      for (const k of [0.3, 0.6]) P.rod([0, H * k, zt(k) - rz], [0, H * k, zt(k) - rz - 0.03], 0.006, m.dark, { seg: 4 });
      P.sub(whistle, P.at([0, H * 0.9, zt(0.9) - rz - 0.03]), { scale: 1.2 }, 'whistle');
    }
    if (lod === 0) {
      for (const s of [-1, 1]) P.rod([s * 0.035, H * 0.12, rz + 0.025], [s * 0.035, H * 0.97, zt(0.97) + rz + 0.025], 0.005, m.dark, { seg: 4 });
      for (let k = 0.16; k < 0.96; k += 0.07) P.rod([-0.035, H * k, zt(k) + rz + 0.025], [0.035, H * k, zt(k) + rz + 0.025], 0.003, m.dark, { seg: 3 });
      for (const k of [0.1, 0.5, 0.86]) P.rivets(rivetRing([0, H * k, zt(k)], 1, 'y', { count: 24 }).map((p) => { const a = Math.atan2(p[2] - zt(k), p[0]); const q = [Math.cos(a) * rx * 1.005, H * k, zt(k) + Math.sin(a) * rz * 1.005]; q.n = [Math.cos(a), 0, Math.sin(a)]; return q; }), { r: SPEC.rivet.veh * 1.2, mat: m.dark });
    }
    P.sock('top', [0, H, zt(1)], [0, Math.cos(rake), -Math.sin(rake)]); P.sock('base', [0, 0, 0], [0, -1, 0]);
    P.sock('whistle', [0, H * 0.9 + 0.12, zt(0.9) - rz - 0.03]);
  }
  return P.done();
}

// ================================================================ [PIPE]
// A pipe along a polyline of points: copper (or o.mat), elbows turned at each corner with a flange at either end of
// each bend, flanges along straight runs every o.joint (0.6), held off a wall by iron brackets every 0.4 when o.wall
// gives the wall's outward normal (the brackets run from the pipe back along -normal by o.standoff). o.lagged wraps
// it in pale canvas with brass bands (steam mains). o: { points, r (0.017 machines, 0.028 buildings), mat, wall,
// standoff, lagged, joint }. sockets: a (first point), b (last point).
export function pipe(K, bone, o = {}) {
  const P = part(K, bone, o, 'pipe'), { THREE, m, lod } = P;
  const pts = o.points || [[0, 0, 0], [0.5, 0, 0]], r = o.r || 0.017, mat = (typeof o.mat === 'string' ? m[o.mat] : o.mat) || (o.lagged ? m.canvas : m.copper), rb = r * 2.6;
  const rad = lod === 0 ? 10 : lod === 1 ? 6 : 4, lagR = o.lagged ? r * 1.35 : r;
  const runs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    let a = pts[i], b = pts[i + 1];
    const d = V.norm(V.sub(b, a));
    const a2 = i > 0 ? V.add(a, V.mul(d, rb)) : a, b2 = i < pts.length - 2 ? V.sub(b, V.mul(d, rb)) : b;
    runs.push([a2, b2, d]);
    P.rod(a2, b2, lagR, mat, { seg: rad, open: true });
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], u = V.norm(V.sub(p, pts[i - 1])), w = V.norm(V.sub(pts[i + 1], p));
    const A = V.sub(p, V.mul(u, rb)), B = V.add(p, V.mul(w, rb));
    P.add(K.tube([A, V.lerp(A, p, 0.6), V.lerp(B, p, 0.6), B], lagR, { seg: lod === 0 ? 8 : 3, radial: rad }), mat);
    if (lod === 0 || (lod === 1 && r > 0.015)) { flange(P, A, u, r); flange(P, B, w, r); }
  }
  if (lod < 2) {
    flange(P, pts[0], V.norm(V.sub(pts[1], pts[0])), r);
    flange(P, pts[pts.length - 1], V.norm(V.sub(pts[pts.length - 1], pts[pts.length - 2])), r);
    const joint = o.joint || 0.6;
    for (const [a, b, d] of runs) { const L = V.len(V.sub(b, a)), n = Math.floor(L / joint); for (let k = 1; k <= n; k++) { const t = k / (n + 1); flange(P, V.lerp(a, b, t), d, r); } }
  }
  // lagging bands every 0.12
  if (o.lagged && lod < 2) for (const [a, b, d] of runs) { const L = V.len(V.sub(b, a)); for (let s = 0.06; s < L; s += lod === 0 ? 0.12 : 0.24) P.add(K.cyl(lagR + 0.003, lagR + 0.003, 0.01, rad, true), m.brass, { pos: V.add(a, V.mul(d, s)), q: qUp(THREE, d) }); }
  // wall brackets: a strap round the pipe and a flat bar back to the wall
  // (LOD 1: the brackets' bars only, every other one)
  if (o.wall && lod < 2) {
    const n = o.wall, so = o.standoff || r * 2.5;
    for (const [a, b, d] of runs) {
      const L = V.len(V.sub(b, a)), k = Math.floor(L / SPEC.pipe.bracket);
      for (let i = 0; i <= k; i++) {
        const p = V.add(a, V.mul(d, k ? (0.1 + 0.8 * i / k) * L : L / 2));
        if (lod === 1 && i % 2) continue;
        if (lod === 0) P.add(new THREE.TorusGeometry(lagR + 0.004, Math.max(0.003, r * 0.18), 3, 10), m.dark, { pos: p, q: qUp(THREE, d, [0, 0, 1]) });
        P.rod(V.sub(p, V.mul(n, lagR)), V.sub(p, V.mul(n, lagR + so)), Math.max(0.004, r * 0.25), m.dark, { seg: lod === 0 ? 4 : 3 });
        if (lod === 0) P.add(cbox(K, r * 1.6, r * 1.6, 0.006, 0), m.dark, { pos: V.sub(p, V.mul(n, lagR + so)), q: qUp(THREE, n, [0, 0, 1]) });
      }
    }
  }
  P.sock('a', pts[0], V.norm(V.sub(pts[0], pts[1])));
  P.sock('b', pts[pts.length - 1], V.norm(V.sub(pts[pts.length - 1], pts[pts.length - 2])));
  return P.done();
}
