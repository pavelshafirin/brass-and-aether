// Brass Concord parts: running gear. The road wheel ([WHEEL-R]), the parametric track unit ([TRACK]: toothed
// sprocket, idler on its tensioning screw, road wheels on bogie arms, return rollers, and a link belt that scrolls),
// rail wheels and the four-wheel bogie ([WHEEL-T]). See concord_core.js for the builder conventions.
import { SPEC, part, cbox, rivetLine, stripe, move } from './concord_core.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ================================================================ [WHEEL-R]
// A road wheel: a dished steel disc with a bolted hub and a steel tyre (o.spoked: six spokes, the Landship's), turning
// about x through the origin. o: { size: 0.13 | 0.17 (diameter, default 0.17), width, spoked }. moving.wheel; pose(angle).
export function roadWheel(K, bone, o = {}) {
  const P = part(K, bone, o, 'roadWheel');
  const D = o.size || 0.17, R = D / 2, w = o.width || D * 0.32;
  const wh = P.pivot('wheel');
  addWheel(P, wh, R, w, P.seg(20, 6), !!o.spoked);
  return P.done({ pose: (B, a) => move.turn(B, wh.bone, 'x', a), drive: [{ bone: wh.bone, axis: [1, 0, 0], rate: 1 / R }] });
}
// the wheel's geometry in group `at` (axis x): tyre, dished disc each side (or spokes), hub, bolts
function addWheel(P, at, R, w, sg, spoked, side = 1) {
  const { K, THREE, m, lod } = P;
  if (lod === 2) { P.add(K.cyl(R, R, w, Math.min(sg, 8)), m.dark, { at, rot: [0, 0, PI / 2] }); return; }
  P.add(K.lathe(lod === 0 ? [[R * 0.82, -w / 2], [R - 0.004, -w / 2], [R, -w / 2 + 0.004], [R, w / 2 - 0.004], [R - 0.004, w / 2], [R * 0.82, w / 2]] : [[R * 0.82, -w / 2], [R, -w / 2], [R, w / 2], [R * 0.82, w / 2]], sg), m.steel, { at, rot: [0, 0, -PI / 2] });
  if (spoked) {
    P.add(K.cyl(R * 0.84, R * 0.84, w * 0.6, sg, true), m.dark, { at, rot: [0, 0, PI / 2] });
    for (let i = 0; i < 6; i++) P.add(new THREE.BoxGeometry(w * 0.35, R * 0.6, R * 0.12).translate(0, R * 0.5, 0), m.dark, { at, rot: [i / 6 * TAU, 0, 0] });
  } else for (const s of (lod === 0 ? [-1, 1] : [side])) {
    // a dished disc: the hub stands proud of the rim (at LOD 1 only the outer face, the one the camera sees)
    P.add(K.lathe([[R * 0.84, 0], [R * 0.6, w * 0.08], [R * 0.32, w * 0.2], [R * 0.3, w * 0.22]], sg), m.dark, { at, rot: [0, 0, -s * PI / 2], pos: [s * w * 0.3, 0, 0] });
  }
  P.add(K.cyl(R * 0.14, R * 0.14, w * 1.3, P.seg(10, 5)), m.brass, { at, rot: [0, 0, PI / 2] });
  if (lod === 0) { P.add(K.cyl(R * 0.3, R * 0.3, w * 0.12, P.seg(12, 6)), m.dark, { at, rot: [0, 0, PI / 2], pos: [side * w * 0.55, 0, 0] }); const pts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = [side * w * 0.61, Math.cos(a) * R * 0.22, Math.sin(a) * R * 0.22]; p.n = [side, 0, 0]; pts.push(p); } P.rivets(pts, { r: R * 0.045, mat: m.steel, at }); }
}

// ================================================================ [TRACK]
// A track unit lying along z on the ground: the toothed drive sprocket at the back (-z), the idler at the front raised
// clear of the ground on its tensioning screw, n road wheels in pairs on bogies under leaf springs, return rollers
// under the top run, an inner side frame carrying it all, a fender with mudguards and the TC-stripe along its outer
// edge, and the link belt round everything. The belt follows the convex hull of the wheels, as a real track does.
// o: { length (sprocket-to-idler centres, 1.7), width (0.30), sprocket (radius 0.2), idler (0.17), wheels (6),
//      wheel (road wheel diameter 0.17), rollers (2), side: 1 (the unit's outer side is +x) | -1, fender, pitch (0.07) }
// The belt is one band of geometry (outer face, edges, inner face) whose v runs along the track: one texture holds
// four links, and the link pitch is rounded so a whole number of textures goes round, so scrolling v by
// dist x info.scroll moves the links round without a seam (the rig's UV-scroll channel). Bones: sprocket, idler,
// wheel0.., roller0.. (each turns about x). drive: meta.drivers entries for all of them on o.channel (trackL for a
// track on the +x side, trackR for -x), each at 1 / its radius. pose(B, dist) turns them all for a pose of its own.
// sockets: frame (where the hull's side sits), fender (top), sprocket, idler.
export function track(K, bone, o = {}) {
  const P = part(K, bone, o, 'track'), { THREE, m, lod } = P;
  const L = o.length || 1.7, W = o.width || 0.3, rs = o.sprocket || 0.2, ri = o.idler || 0.17, n = o.wheels || 6, rw = (o.wheel || 0.17) / 2;
  const nr = o.rollers === undefined ? 2 : o.rollers, side = o.side || 1, pitch0 = o.pitch || 0.07, tk = 0.028;
  const zs = -L / 2, zi = L / 2, ys = rs + tk * 0.5 + 0.06, yi = ri + tk + 0.13, yw = rw + tk;
  const wz0 = zs + rs * 0.85, wz1 = zi - ri * 1.15, wheels = [];
  for (let i = 0; i < n; i++) wheels.push(wz0 + (wz1 - wz0) * i / (n - 1));
  const ytop = Math.max(ys + rs, yi + ri) - 0.005, rollers = [];
  for (let i = 0; i < nr; i++) rollers.push([zs + L * (i + 1) / (nr + 1), ytop - 0.05]);
  // ---- the belt's centre line: the hull of every circle it wraps, grown by half the link's thickness
  const circles = [[zs, ys, rs], [zi, yi, ri], ...wheels.map((z) => [z, yw, rw]), ...rollers.map(([z, y]) => [z, y, 0.045])];
  const pts = [];
  for (const [cz, cy, r] of circles) for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; pts.push([cz + Math.cos(a) * (r + tk / 2), cy + Math.sin(a) * (r + tk / 2)]); }
  const path = resample(convex2(pts), lod === 0 ? 0.045 : lod === 1 ? 0.07 : 0.16), per = path.len;
  // a whole number of textures (four links each) round the loop, so the scroll has no seam
  const pitch = per / (4 * Math.max(1, Math.round(per / (4 * pitch0))));
  // ---- the strip: outer face, two edges and inner face; u across, v along in quarter-textures (4 links a texture)
  {
    const N = path.p.length, pos = [], uv = [], idx = [];
    const ring = (f, x, u) => { for (let i = 0; i <= N; i++) { const j = i % N, [z, y] = path.p[j], [nz, ny] = path.n[j], d = f * tk / 2; pos.push(x, y + ny * d, z + nz * d); uv.push(u, (i === N ? per : path.s[j]) / pitch / 4); } };
    ring(1, -W / 2, 0); ring(1, W / 2, 1); ring(-1, W / 2, 1); ring(-1, -W / 2, 0);
    const R = N + 1;
    for (let a = 0; a < 4; a++) { const b = (a + 1) % 4; for (let i = 0; i < N; i++) { const p = a * R + i, q = b * R + i; idx.push(p, p + 1, q, q, p + 1, q + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    // check the winding against the first outer vertex's outward direction and flip if it came out inside-out
    const nrm = g.attributes.normal, [nz0, ny0] = path.n[0];
    if (nrm.getY(0) * ny0 + nrm.getZ(0) * nz0 < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    P.add(g, m.track, { uv: false });
  }
  // ---- sprocket: two toothed rings (the teeth at the link pitch) on a drum, a hub with bolts, lightening holes
  const spr = P.pivot('sprocket', [0, ys, zs]);
  {
    const T = Math.max(8, Math.round(TAU * rs / pitch)), sh = new THREE.Shape(), st = TAU / T, Ro = rs + tk * 0.45, Rr = rs - tk * 0.55;
    let first = true;
    for (let i = 0; i < T; i++) for (const [k, r] of (lod === 0 ? [[0, Rr], [0.25, Ro], [0.45, Ro], [0.7, Rr]] : [[0, Rr], [0.35, Ro], [0.7, Rr]])) { const a = (i + k) * st; first ? sh.moveTo(Math.cos(a) * r, Math.sin(a) * r) : sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); first = false; }
    const hole = new THREE.Path(); hole.absarc(0, 0, rs * 0.75, 0, TAU, true); sh.holes.push(hole);
    for (const s of [-1, 1]) {
      if (lod < 2) { const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false, curveSegments: 4 }); eg.translate(0, 0, -0.0125); P.add(eg, m.dark, { at: spr, rot: [0, PI / 2, 0], pos: [s * W * 0.3, 0, 0] }); }
      else P.add(K.cyl(rs, rs, 0.03, 10), m.dark, { at: spr, rot: [0, 0, PI / 2], pos: [s * W * 0.3, 0, 0] });
    }
    P.add(K.cyl(rs * 0.78, rs * 0.78, W * 0.62, P.seg(20, 6)), m.dark, { at: spr, rot: [0, 0, PI / 2] });
    if (lod < 2) P.add(K.cyl(rs * 0.32, rs * 0.38, W * 0.2, P.seg(14, 6)), m.brass, { at: spr, rot: [0, 0, -side * PI / 2], pos: [side * W * 0.38, 0, 0] });
    if (lod === 0) for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      P.add(K.cyl(0.01, 0.01, 0.02, 6), m.steel, { at: spr, rot: [0, 0, PI / 2], pos: [side * W * 0.49, Math.cos(a) * rs * 0.25, Math.sin(a) * rs * 0.25] });
      P.add(new THREE.CircleGeometry(rs * 0.12, 8), m.soot, { at: spr, rot: [0, side * PI / 2, 0], pos: [side * (W * 0.31 + 0.001), Math.cos(a + PI / 6) * rs * 0.52, Math.sin(a + PI / 6) * rs * 0.52] });
    }
  }
  // ---- idler: a plain wheel in a yoke on a tensioning screw back to the frame
  const idl = P.pivot('idler', [0, yi, zi]);
  addWheel(P, idl, ri, W * 0.62, P.seg(20, 6), false, side);
  const fx = -side * (W / 2 + 0.03);
  if (lod < 2) {
    for (const s of [-1, 1]) P.add(cbox(K, 0.02, 0.05, ri + 0.1, 0), m.dark, { pos: [s * W * 0.36, yi, zi - (ri + 0.1) / 2] });
    P.rod([fx, yi, zi - ri - 0.08], [0, yi, zi - ri - 0.08], 0.015, m.dark, { seg: 6 });
    P.rod([0, yi, zi - ri * 0.2], [0, yi, zi - ri - 0.2], 0.012, m.steel, { seg: P.seg(8, 4) });
    if (lod === 0) for (let k = 0; k < 6; k++) P.add(new THREE.TorusGeometry(0.0125, 0.002, 3, 8), m.steel, { pos: [0, yi, zi - ri - 0.1 - k * 0.012] });
  }
  // ---- road wheels in pairs: each pair on a bogie with a leaf spring over it, hung from the frame
  const wheelGroups = [];
  for (let i = 0; i < n; i++) { const g = P.pivot('wheel' + i, [0, yw, wheels[i]]); if (lod < 2 || i % 2 === 0) addWheel(P, g, rw, W * 0.6, P.seg(16, 6), false, side); wheelGroups.push(g); }
  const yfTop = ytop - 0.09;
  if (lod < 2) for (let i = 0; i + 1 < n; i += 2) {
    const za = wheels[i], zb = wheels[i + 1], zc = (za + zb) / 2;
    for (const s of [-1, 1]) P.add(cbox(K, 0.02, 0.04, zb - za + 0.06, lod === 0 ? 0.005 : 0), m.dark, { pos: [s * W * 0.36, yw + 0.01, zc] });
    P.add(cbox(K, 0.05, yfTop - yw - 0.02, 0.05, 0), m.dark, { pos: [fx * 0.6, (yfTop + yw) / 2, zc] });
    for (let k = 0; k < (lod === 0 ? 4 : 2); k++) { const len = (zb - za) * (0.85 - k * 0.17); P.add(K.tube([[0, 0, -len / 2], [0, -0.018, 0], [0, 0, len / 2]], 0.004, { seg: 6, radial: 4 }), m.steel, { pos: [0, yw + 0.08 + k * 0.008, zc], scale: [5, 1, 1] }); }
  }
  // ---- return rollers on brackets
  const rollGroups = [];
  for (const [z, y] of rollers) {
    const g = P.pivot('roller' + rollGroups.length, [0, y, z]);
    if (lod < 2) P.add(K.cyl(0.045, 0.045, W * 0.5, P.seg(14, 6)), m.dark, { at: g, rot: [0, 0, PI / 2] });
    if (lod < 2) P.add(cbox(K, W * 0.45 + 0.05, 0.02, 0.03, 0), m.dark, { pos: [fx * 0.5, y, z] });
    rollGroups.push(g);
  }
  // ---- the inner side frame (a riveted girder the hull sits on) and the fender over the top run
  P.add(cbox(K, 0.05, yfTop - 0.08, L * 0.9, lod < 2 ? 0.01 : 0), m.plate, { pos: [fx, (yfTop + 0.08) / 2 + 0.02, 0] });
  if (lod < 2) P.add(cbox(K, 0.12, 0.03, L * 0.95, lod === 0 ? 0.005 : 0), m.dark, { pos: [fx + side * 0.02, yfTop + 0.02, 0] });
  if (lod === 0) for (const y of [0.12, yfTop - 0.02]) P.rivets(rivetLine([fx - side * 0.026, y, -L * 0.44], [fx - side * 0.026, y, L * 0.44], [-side, 0, 0]), { r: SPEC.rivet.veh, mat: m.dark });
  if (o.fender !== false) {
    const fy = ytop + tk + 0.025, fz0 = zs - rs * 0.6, fz1 = zi + ri * 0.4, fl = fz1 - fz0;
    P.add(cbox(K, W + 0.08, 0.016, fl, lod < 2 ? 0.006 : 0), m.platePaint, { pos: [0, fy, (fz0 + fz1) / 2] });
    // mudguards curving down over the sprocket and the idler
    for (const [z, d] of [[fz0 - 0.05, -1], [fz1 + 0.05, 1]]) P.add(cbox(K, W + 0.08, 0.016, 0.13, 0), m.platePaint, { pos: [0, fy - 0.04, z], rot: [d * 0.75, 0, 0] });
    if (lod < 2) stripe(P, [side * (W / 2 + 0.041), fy, fz0], [side * (W / 2 + 0.041), fy, fz1], [side, 0, 0], { w: 0.014 });
    if (lod === 0) P.rivets(rivetLine([side * (W / 2 + 0.02), fy + 0.008, fz0], [side * (W / 2 + 0.02), fy + 0.008, fz1], [0, 1, 0]), { r: SPEC.rivet.veh, mat: m.dark });
    P.sock('fender', [0, fy + 0.008, 0]);
  }
  P.sock('frame', [fx, yfTop + 0.035, 0]);
  P.sock('sprocket', [0, ys, zs], [side, 0, 0]); P.sock('idler', [0, yi, zi], [side, 0, 0]);
  const ch = o.channel || (side > 0 ? 'trackL' : 'trackR'), turning = [[spr, rs], [idl, ri], ...wheelGroups.map((g) => [g, rw]), ...rollGroups.map((g) => [g, 0.045])];
  const pose = (B, dist = 0) => { for (const [g, r] of turning) move.turn(B, g.bone, 'x', dist / r); };
  const drive = turning.map(([g, r]) => ({ bone: g.bone, channel: ch, axis: [1, 0, 0], rate: 1 / r }));
  // the texture's v per tile travelled: the top run moves back (-z) as the unit goes forward
  const scroll = (path.ccw ? 1 : -1) / (pitch * 4);
  const out = P.done({ pose, drive, scroll, pitch });
  return out;
}
// ================================================================ [TRACK-U]
// The unit track: [TRACK]'s light cousin for vehicles that come in numbers (about 1,500 / 500 / 100 triangles a side).
// A belt of real thickness round the drive sprocket (rear, -z), the idler (front, raised) and n plain road wheels, with
// return rollers; no frame, bogies or fender (the hull's own sponson covers the top run). Its links are the kit's
// 'links' layer on M.tread, read from the side's channel: the belt's v is the distance along it in tiles (increasing
// forward along the ground run), so the links stand still on the ground as the unit drives. To keep every wrap
// seamless the link pitch is rounded so that rep x 64 (the channels' wrap) is whole, the idler is slid along z until
// the loop holds a whole number of textures, and every wheel's radius is fitted to whole turns in 64 tiles.
// o: { length (sprocket-to-idler centres, 1.7), width (0.3), sprocket (radius 0.2), idler (0.16), wheels (6), wheel
//      (road wheel radius 0.09), rollers (2), side: 1 (the +x side: 'L') | -1, thick (belt 0.03), pitch (0.07), color }
// Bones: sprocket, idler, wheel0.., roller0.. (each turns about x). The model must declare meta.channels with trackL
// and trackR, meta.treadRate = info.rep, meta.trackWrap = 64, and push info.drive into meta.drivers (or call
// trackRig(o) at module level, which gives the same numbers without building anything).
// Returns (P.done) { drive, rep, pitch, zi } where zi is the fitted idler position.
const WRAP = 64, fitR = (r) => WRAP / (TAU * Math.max(1, Math.round(WRAP / (TAU * r))));
export function trackRig(o = {}) {
  const L = o.length || 1.7, rs = fitR(o.sprocket || 0.2), ri = fitR(o.idler || 0.16), rw = fitR(o.wheel || 0.09), rr = fitR(0.04), n = o.wheels || 6, nr = o.rollers === undefined ? 2 : o.rollers;
  const tk = o.thick || 0.03, side = o.side || 1, rep = Math.max(1, Math.round(WRAP / (4 * (o.pitch || 0.07)))) / WRAP;
  const zs = -L / 2, ys = rs + tk * 0.5 + 0.05, yw = rw + tk, yi = ri + tk + 0.12;
  const circles = (zi) => {
    const wz0 = zs + rs * 0.9, wz1 = zi - ri * 1.1, ws = []; for (let i = 0; i < n; i++) ws.push(wz0 + (wz1 - wz0) * i / Math.max(1, n - 1));
    const ytop = Math.max(ys + rs, yi + ri) - 0.01, rl = []; for (let i = 0; i < nr; i++) rl.push(zs + (zi - zs) * (i + 1) / (nr + 1));
    return { ws, rl, ytop, all: [[zs, ys, rs], [zi, yi, ri], ...ws.map((z) => [z, yw, rw]), ...rl.map((z) => [z, ytop - rr, rr])] };
  };
  const loop = (zi, step) => { const pts = []; for (const [cz, cy, r] of circles(zi).all) for (let k = 0; k < 48; k++) { const a = k / 48 * TAU; pts.push([cz + Math.cos(a) * (r + tk / 2), cy + Math.sin(a) * (r + tk / 2)]); } return resample(convex2(pts), step); };
  // slide the idler until the loop is a whole number of link textures long
  let zi = L / 2; for (let i = 0; i < 6; i++) { const len = loop(zi, 0.02).len, want = Math.round(len * rep) / rep; zi += (want - len) / 2; }
  const C = circles(zi), ch = o.channel || (side > 0 ? 'trackL' : 'trackR');
  return { L, rs, ri, rw, rr, n, tk, side, rep, zs, ys, yw, yi, zi, ws: C.ws, rl: C.rl, ytop: C.ytop, loop: (step) => loop(zi, step), ch, pitch: 1 / (4 * rep) };
}
export function unitTrack(K, bone, o = {}) {
  const P = part(K, bone, o, 'unitTrack'), { THREE, m, lod } = P, R = trackRig(o), W = o.width || 0.3, { tk, side } = R;
  const tread = K.M.tread(side > 0 ? 'L' : 'R', { rep: [1, R.rep], color: o.color || 0x5a5650, metal: 0.7, rough: 0.65, bump: 3 });
  // ---- the belt: outer face, outer edge, inner edge, inner face (LOD 1: no inner face; LOD 2: outer face and the
  // outer edge only); each strip its own vertices so the edges stay crisp; u across, v the distance in tiles
  {
    const path = R.loop([0.05, 0.12, 0.25][lod]), N = path.p.length, pos = [], uv = [], idx = [];
    const cs = [[1, -1], [1, 1], [-1, 1], [-1, -1]];          // corners: (outer +1 / inner -1, -x / +x)
    const outerEdge = side > 0 ? [0, 1] : [3, 0], strips = lod === 2 ? [[0, 1], side > 0 ? [1, 2] : [3, 0]] : lod === 1 ? [[0, 1], [1, 2], [3, 0]] : [[0, 1], [1, 2], [2, 3], [3, 0]];
    void outerEdge;
    for (const [a, b] of strips) {
      const v0 = pos.length / 3;
      for (const c of [a, b]) for (let i = 0; i <= N; i++) { const j = i % N, [z, y] = path.p[j], [nz, ny] = path.n[j], d = cs[c][0] * tk / 2; pos.push(cs[c][1] * W / 2, y + ny * d, z + nz * d); uv.push(cs[c][1] > 0 ? 1 : 0, i === N ? path.len : path.s[j]); }
      for (let i = 0; i < N; i++) { const p = v0 + i, q = v0 + N + 1 + i; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    const nrm = g.attributes.normal, [nz0, ny0] = path.n[0];
    if (nrm.getY(0) * ny0 + nrm.getZ(0) * nz0 < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    P.add(g, tread, { uv: false });
  }
  const axle = { rot: [0, 0, PI / 2] };
  // ---- the sprocket: a toothed ring at the link pitch (LOD 0), a drum and a brass hub on the outer side
  const spr = P.pivot('sprocket', [0, R.ys, R.zs]);
  if (lod === 0) {
    const T = Math.max(8, Math.round(TAU * R.rs / R.pitch)), st = TAU / T, Ro = R.rs + tk * 0.45, Rr = R.rs - tk * 0.5, sh = new THREE.Shape();
    for (let i = 0; i < T; i++) for (const [k, r] of [[0, Rr], [0.35, Ro], [0.65, Rr]]) { const a = (i + k) * st; i || k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false, curveSegments: 1 }); eg.translate(0, 0, -0.015);
    P.add(eg, m.dark, { at: spr, rot: [0, PI / 2, 0], pos: [side * W * 0.25, 0, 0] });
  }
  P.add(K.cyl(R.rs * (lod === 2 ? 1 : 0.8), R.rs * (lod === 2 ? 1 : 0.8), W * 0.7, [12, 10, 6][lod], lod === 2), m.dark, { at: spr, ...axle });
  if (lod < 2) P.add(K.cyl(R.rs * 0.3, R.rs * 0.36, 0.04, [10, 6][lod]), m.brass, { at: spr, ...axle, pos: [side * W * 0.37, 0, 0] });
  // ---- the idler and the road wheels: steel discs with a hub (LOD 2: the idler only; the belt hides the rest)
  const idl = P.pivot('idler', [0, R.yi, R.zi]);
  P.add(K.cyl(R.ri, R.ri, W * 0.6, [14, 8, 6][lod], lod === 2), m.dark, { at: idl, ...axle });
  if (lod === 0) P.add(K.cyl(R.ri * 0.35, R.ri * 0.35, W * 0.66, 8), m.steel, { at: idl, ...axle });
  const turning = [[spr, R.rs], [idl, R.ri]];
  R.ws.forEach((z, i) => {
    const g = P.pivot('wheel' + i, [0, R.yw, z]); turning.push([g, R.rw]);
    if (lod < 2) P.add(K.cyl(R.rw, R.rw, W * 0.62, lod === 0 ? 12 : 8), m.dark, { at: g, ...axle });
  });
  R.rl.forEach((z, i) => { const g = P.pivot('roller' + i, [0, R.ytop - R.rr, z]); turning.push([g, R.rr]); if (lod === 0) P.add(K.cyl(R.rr, R.rr, W * 0.5, 8), m.dark, { at: g, ...axle }); });
  P.sock('sprocket', [0, R.ys, R.zs], [side, 0, 0]); P.sock('idler', [0, R.yi, R.zi], [side, 0, 0]); P.sock('top', [0, R.ytop + tk, 0]);
  const drive = turning.map(([g, r]) => ({ bone: g.bone, channel: R.ch, axis: [1, 0, 0], rate: 1 / r }));
  return P.done({ drive, rep: R.rep, pitch: R.pitch, zi: R.zi });
}
// the 2D convex hull (z, y) of points (monotone chain)
function convex2(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// a closed polyline resampled every `step`, with the outward normal at each sample; .at(s) looks a point up by length
function resample(poly, step) {
  const N = poly.length, cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + Math.hypot(poly[i % N][0] - poly[i - 1][0], poly[i % N][1] - poly[i - 1][1]));
  const len = cum[N], k = Math.max(8, Math.round(len / step)), p = [], s = [], nn = [];
  let area = 0; for (let i = 0; i < N; i++) { const a = poly[i], b = poly[(i + 1) % N]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0;
  const at = (d) => {
    d = ((d % len) + len) % len;
    let lo = 0, hi = N; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    const a = poly[lo], b = poly[(lo + 1) % N], t = (d - cum[lo]) / (cum[lo + 1] - cum[lo] || 1), z = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    const tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1;
    return ccw ? [z, y, ty / l, -tz / l] : [z, y, -ty / l, tz / l];
  };
  for (let i = 0; i < k; i++) { const d = i / k * len, r = at(d); p.push([r[0], r[1]]); nn.push([r[2], r[3]]); s.push(d); }
  return { p, n: nn, s, len, at, ccw };
}

// ================================================================ [WHEEL-T]
// A rail wheel turning about x through its centre: o.type 'driver' (0.45 across, 14 spokes, a crescent counterweight
// opposite the crank boss and its pin) or 'carry' (0.24, 8 spokes); flanged tyre (flange on the -x side: mirror the
// wheel for the other rail), rim, hub, axle stub. o: { type, size, crank (the pin's throw, 0.1) }. moving.wheel;
// pose(angle). sockets: crankPin (on the moving wheel, for the coupling and connecting rods).
export function railWheel(K, bone, o = {}) {
  const type = o.type || 'carry', P = part(K, bone, o, 'railWheel_' + type), { THREE, m, lod } = P;
  const D = o.size || (type === 'driver' ? 0.45 : 0.24), R = D / 2, w = D * 0.14, ns = type === 'driver' ? 14 : 8, sg = P.seg(type === 'driver' ? 36 : 24, 8);
  const wh = P.pivot('wheel');
  rimSpokes(P, wh, R, w, ns, sg);
  if (type === 'driver') {
    const ct = o.crank || 0.1;
    if (lod < 2) {
      const sh = new THREE.Shape(), r1 = R * 0.84, r0 = R * 0.5, a0 = PI - 0.8, a1 = PI + 0.8;
      sh.moveTo(Math.cos(a0) * r1, Math.sin(a0) * r1); sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, r0, a1, a0, true);
      const g = new THREE.ExtrudeGeometry(sh, { depth: w * 0.5, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -w * 0.25);
      P.add(g, m.dark, { at: wh, rot: [0, PI / 2, 0] });
    }
    P.add(K.cyl(R * 0.2, R * 0.2, w * 0.7, P.seg(14, 6)), m.dark, { at: wh, rot: [0, 0, PI / 2], pos: [w * 0.15, 0, ct] });
    P.add(K.cyl(R * 0.07, R * 0.07, w * 1.3, P.seg(10, 5)), m.steel, { at: wh, rot: [0, 0, PI / 2], pos: [w * 0.5, 0, ct] });
    P.sock('crankPin', [w * 1.1, 0, ct], [1, 0, 0], { at: 'wheel' });
  }
  return P.done({ pose: (B, a) => move.turn(B, wh.bone, 'x', a), drive: [{ bone: wh.bone, axis: [1, 0, 0], rate: 1 / R }] });
}
// a flanged rail wheel in group `at` (axis x): tyre with its flange on the -x side, rim, spokes, hub, axle stub
function rimSpokes(P, at, R, w, ns, sg, M) {
  const { K, THREE, m: mt, lod } = P, m = mt;
  P.add(K.lathe([[R * 0.86, -w / 2], [R * 1.1, -w / 2], [R * 1.1, -w * 0.32], [R, -w * 0.2], [R * 0.98, w / 2], [R * 0.86, w / 2]], sg), m.steel, { at, m: M, rot: [0, 0, -PI / 2] });
  if (lod === 2) { P.add(K.cyl(R * 0.87, R * 0.87, w * 0.5, sg), m.dark, { at, m: M, rot: [0, 0, PI / 2] }); return; }
  P.add(K.cyl(R * 0.87, R * 0.87, w * 0.8, sg, true), m.dark, { at, m: M, rot: [0, 0, PI / 2] });
  P.add(K.cyl(R * 0.26, R * 0.26, w * 0.9, P.seg(16, 6)), m.dark, { at, m: M, rot: [0, 0, PI / 2] });
  P.add(K.cyl(R * 0.1, R * 0.1, w * 2.4, P.seg(10, 5)), m.steel, { at, m: M, rot: [0, 0, PI / 2], pos: [-w * 0.6, 0, 0] });
  for (let i = 0; i < ns; i++) {
    const a = i / ns * TAU;
    if (lod === 0) P.add(K.loft([{ p: [0, R * 0.24, 0], rx: w * 0.16, ry: R * 0.05, n: 2 }, { p: [0, R * 0.86, 0], rx: w * 0.12, ry: R * 0.035, n: 2 }], { up: [0, 0, 1], seg: 6, caps: false }), m.dark, { at, m: M, rot: [a, 0, 0] });
    else P.add(new THREE.BoxGeometry(w * 0.28, R * 0.62, R * 0.07).translate(0, R * 0.55, 0), m.dark, { at, m: M, rot: [a, 0, 0] });
  }
}
// A four-wheel bogie for rail cars: two axles of carrying wheels, plate side frames outside the wheels with axle
// boxes, a leaf spring over each axle box hung on links, a bolster across the middle with the centre pivot the car
// body turns on, brake blocks. The rails run along z, `gauge` apart (0.57, standard gauge at the game's scale); the
// origin is between the rails on the rail top. o: { gauge, wheelbase (0.55), wheel (diameter 0.24) }.
// moving: bogie (the whole; it turns on its pivot), axle0, axle1 (turn about x). pose(dist, yaw). sockets: pivot.
export function bogie(K, bone, o = {}) {
  const P = part(K, bone, o, 'bogie'), { THREE, m, lod } = P;
  const G = o.gauge || 0.57, wb = o.wheelbase || 0.55, D = o.wheel || 0.24, R = D / 2, w = D * 0.14;
  const bg = P.pivot('bogie'), axles = [];
  for (const [k, z] of [[0, -wb / 2], [1, wb / 2]]) {
    const ax = P.pivot('axle' + k, [0, R, z], bg);
    for (const s of [-1, 1]) rimSpokes(P, ax, R, w, 8, P.seg(24, 8), new THREE.Matrix4().makeRotationY(s > 0 ? 0 : PI).setPosition(s * G / 2, 0, 0));
    P.rod([-G / 2, 0, 0], [G / 2, 0, 0], R * 0.13, m.steel, { at: ax, seg: P.seg(10, 5) });
    axles.push(ax);
  }
  const xo = G / 2 + w * 1.7, fy = R + 0.02;
  for (const s of [-1, 1]) {
    P.add(K.extrude([[-wb / 2 - R * 0.9, -0.03], [-wb / 2 - R * 0.5, -0.07], [wb / 2 + R * 0.5, -0.07], [wb / 2 + R * 0.9, -0.03], [wb / 2 + R * 0.9, 0.06], [-wb / 2 - R * 0.9, 0.06]], 0.018, lod === 0 ? 0.004 : 0), m.dark, { at: bg, pos: [s * xo, fy, 0], rot: [0, PI / 2, 0] });
    for (const z of [-wb / 2, wb / 2]) {
      P.add(cbox(K, 0.05, 0.07, 0.07, lod < 2 ? 0.006 : 0), m.dark, { at: bg, pos: [s * (xo - 0.005), R, z] });
      if (lod === 0) P.add(K.cyl(0.018, 0.018, 0.01, 8), m.brass, { at: bg, pos: [s * (xo + 0.022), R, z], rot: [0, 0, PI / 2] });
      if (lod < 2) for (let k = 0; k < (lod === 0 ? 5 : 2); k++) { const len = 0.24 - k * 0.04; P.add(K.tube([[0, 0, -len / 2], [0, -0.02, 0], [0, 0, len / 2]], 0.004, { seg: 6, radial: 3 }), m.steel, { at: bg, pos: [s * xo, R + 0.1 + k * 0.008, z], scale: [5, 1, 1] }); }
      if (lod === 0) for (const d of [-1, 1]) P.rod([s * xo, R + 0.1, z + d * 0.12], [s * xo, fy + 0.07, z + d * 0.17], 0.005, m.steel, { at: bg, seg: 4 });
    }
    if (lod === 0) P.rivets(rivetLine([s * (xo + 0.01), fy + 0.045, -wb / 2 - R * 0.8], [s * (xo + 0.01), fy + 0.045, wb / 2 + R * 0.8], [s, 0, 0]), { r: SPEC.rivet.veh, mat: m.dark, at: bg });
  }
  P.add(cbox(K, 2 * xo + 0.03, 0.06, 0.12, lod < 2 ? 0.008 : 0), m.dark, { at: bg, pos: [0, fy + 0.07, 0] });
  P.add(K.cyl(0.08, 0.09, 0.03, P.seg(16, 6)), m.brass, { at: bg, pos: [0, fy + 0.115, 0] });
  if (lod === 0) for (const s of [-1, 1]) for (const z of [-wb / 2, wb / 2]) P.add(cbox(K, 0.04, 0.07, 0.025, 0.004), m.woodDark, { at: bg, pos: [s * G / 2, R, z - Math.sign(z) * (R + 0.015)] });
  P.sock('pivot', [0, fy + 0.13, 0]);
  return P.done({ pose: (B, dist = 0, yaw = 0) => { for (const a of axles) move.turn(B, a.bone, 'x', dist / R); move.turn(B, bg.bone, 'y', yaw); }, drive: axles.map((a) => ({ bone: a.bone, axis: [1, 0, 0], rate: 1 / R })) });
}
