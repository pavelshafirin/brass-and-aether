// Brass Concord parts: aircraft. Propellers with their blurred disc ([PROP]), the envelope builder with gores, bands,
// nose battens, fins with hinged surfaces, the catenary bridles and the suspension down to a gondola's rails ([ENV]),
// and rigging lines. See concord_core.js for the builder conventions.
import { SPEC, V, part, qUp, cbox, rivetRing, move } from './concord_core.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ================================================================ [PROP]
// A propeller turning about z (thrust along +z): o.blades 2 (laminated wood) or 4 (wood with brass-sheathed tips),
// twisted blades of an airfoil section widest at two thirds of the span, a bolted hub with a domed nut, and the
// blurred disc card shown in place of the blades when it spins fast. o: { blades, radius (0.2), pitch (twist at the
// root, rad) }. bones: hub (turns about z), blades, disc (the card). pose(B, angle, spin01): turns the hub and shows the blades
// (spin01 under 0.5) or the disc; the rest shows both, so call it in every clip. Or bind hub to a driver and hide
// one of the two with a variant.
export function propeller(K, bone, o = {}) {
  const P = part(K, bone, o, 'propeller'), { THREE, m, lod } = P;
  const nb = o.blades || 2, R = o.radius || 0.2, r0 = R * 0.12, tw = o.pitch === undefined ? 0.75 : o.pitch;
  const hub = P.pivot('hub'), blades = P.pivot('blades', [0, 0, 0], hub);
  const nsec = lod === 0 ? 7 : lod === 1 ? 4 : 2;
  for (let b = 0; b < nb; b++) {
    const a = b / nb * TAU, rings = [], tip = [];
    for (let k = 0; k <= nsec; k++) {
      const u = k / nsec, r = r0 + (R - r0) * u, chord = R * (0.07 + 0.09 * Math.sin(Math.min(1, u * 1.35) * PI * 0.75)) * (u > 0.92 ? Math.sqrt(Math.max(0.05, (1 - u) / 0.08)) : 1);
      const ring = { p: [r, 0, 0], rx: Math.max(0.004, chord), ry: Math.max(0.003, R * 0.02 * (1 - u * 0.6)), n: 2, twist: tw * (1 - u * 0.7) };
      rings.push(ring); if (nb === 4 && u >= 0.8) tip.push({ ...ring, rx: ring.rx * 1.03, ry: ring.ry * 1.25 });
    }
    P.add(K.loft(rings, { up: [0, 0, 1], seg: lod === 0 ? 10 : 6 }), m.walnut, { at: blades, rot: [0, 0, a] });
    if (tip.length > 1 && lod < 2) P.add(K.loft(tip, { up: [0, 0, 1], seg: lod === 0 ? 10 : 6 }), m.brass, { at: blades, rot: [0, 0, a] });
  }
  P.add(K.cyl(r0 * 1.1, r0 * 1.2, R * 0.12, P.seg(14, 6)), m.dark, { at: hub, rot: [PI / 2, 0, 0] });
  P.add(K.lathe([[r0 * 0.9, 0], [r0 * 0.75, R * 0.06], [r0 * 0.3, R * 0.1], [0, R * 0.105]], P.seg(14, 6)), m.brass, { at: hub, rot: [PI / 2, 0, 0], pos: [0, 0, R * 0.06] });
  if (lod === 0) P.rivets(rivetRing([0, 0, R * 0.061], r0 * 0.95, 'z', { count: 6 }).map((p) => { p.n = [0, 0, 1]; return p; }), { r: SPEC.rivet.veh * 1.2, mat: m.steel, at: hub });
  const disc = P.pivot('disc', [0, 0, 0.004]);
  P.add(new THREE.CircleGeometry(R, P.seg(28, 10)), m.disc, { at: disc });
  P.sock('hub', [0, 0, -R * 0.06], [0, 0, -1]);
  // the disc is hidden at rest only by pose: call pose(B, angle, spin) in every clip (spin 0: blades, 1: disc)
  return P.done({ pose: (B, ang = 0, spin = 0) => { move.turn(B, hub.bone, 'z', ang); move.hide(B, spin > 0.5 ? blades.bone : disc.bone); } });
}

// ================================================================ [ENV]
// An airship envelope. shape 'cigar' (the Dirigible and Courier: a streamlined body of gores along z, nose +z),
// 'rigid' (the Dreadnought: a polygonal hull of flat panels between longitudinal girders, with ring girders),
// 'round' (the Aerostat: a balloon on a vertical axis, netted over its crown, with its load ring underneath).
// o: { shape, length (z), radius, gores (count: seams), cloth: 'cream' | 'tc' | 'grey', bands: [fractions of the
//      length from the tail] in team colour, fins (4 | 3 | 0), finSize, battens (nose stiffeners), gondola: { z0, z1,
//      drop (gondola rail height below the envelope's bottom), w } for the suspension lines, bridles (per side) }
// sockets: bridles (array of points along the catenary line on each side), nose, tail, top, belly, engineL / engineR
// (outrigger points at the widest station), gondolaRails (array, when gondola is given), finTips.
// moving: rudder, elevator (the hinged surfaces; rotate about the hinge's own axis), for 'round': none.
export function envelope(K, bone, o = {}) {
  const shape = o.shape || 'cigar', P = part(K, bone, o, 'envelope_' + shape), { THREE, m, lod } = P;
  const g = o.gores || (shape === 'rigid' ? 16 : 12), cloth = o.cloth || (shape === 'round' ? 'tc' : shape === 'rigid' ? 'grey' : 'cream');
  const mCloth = { cream: M2(P, 'cream'), tc: m.cloth, grey: M2(P, 'grey') }[cloth];
  if (shape === 'round') return roundBalloon(P, o, g, mCloth);
  const L = o.length || 1.76, R = o.radius || 0.31, nr = lod === 0 ? 36 : lod === 1 ? 16 : 8, ns = shape === 'rigid' ? g : (lod === 0 ? g * 4 : lod === 1 ? g * 2 : 8);
  // the profile: an elliptical nose, the widest station 40% back from it, a long fair tail
  const xm = 0.58;   // the widest station as a fraction of the length from the tail
  const rad = (t) => t >= xm ? R * Math.sqrt(Math.max(0, 1 - ((t - xm) / (1 - xm)) ** 2)) : R * (1 - ((xm - t) / xm) ** 2 * 0.92);
  const zAt = (t) => -L / 2 + L * t;
  const scal = shape === 'rigid' ? 0 : 0.018;
  const pos = [], uv = [], idx = [];
  const tAt = (i) => { const u = i / nr; return 0.5 - 0.5 * Math.cos(u * PI); };   // denser rings at the ends
  for (let i = 0; i <= nr; i++) {
    const t = tAt(i), r = Math.max(rad(t), i === nr ? 0 : 0.002), z = zAt(t);
    for (let j = 0; j <= ns; j++) {
      const th = j / ns * TAU, f = 1 - scal * Math.pow(1 - Math.abs(Math.sin(g * th / 2)), 6);
      pos.push(Math.cos(th) * r * f, Math.sin(th) * r * f, z); uv.push(j / ns * g * 0.5, t * L * 2);
    }
  }
  // wound so the faces point out (rings run nose-ward along +z, round +theta: a, a + 1, b is counter-clockwise from outside)
  for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const a = i * (ns + 1) + j, b = a + ns + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); eg.setIndex(idx);
  eg.computeVertexNormals();
  if (shape === 'rigid') { const ng = eg.toNonIndexed(); ng.computeVertexNormals(); P.add(ng, mCloth); } else P.add(eg, mCloth);
  // seams (cigar) or longitudinal girders (rigid): thin ridges along the gore lines over the top half
  if (lod < 2) for (let j = 0; j < g; j++) {
    const th = j / g * TAU; if (lod === 1 && Math.sin(th) < -0.2) continue;
    const pts = []; for (let i = 1; i < nr; i += lod === 0 ? 2 : 3) { const t = tAt(i), r = rad(t); pts.push([Math.cos(th) * (r * (1 - scal) + 0.002), Math.sin(th) * (r * (1 - scal) + 0.002), zAt(t)]); }
    if (pts.length > 2) P.add(K.tube(pts, shape === 'rigid' ? 0.006 : 0.0025, { seg: pts.length * 2, radial: 3 }), shape === 'rigid' ? m.dark : m.rope);
  }
  // bands in team colour (cigar) or ring girders (rigid) round the hull
  const bands = o.bands || (shape === 'rigid' ? [0.3, 0.55, 0.8] : [0.62]);
  for (const t of bands) {
    const r = rad(t), z = zAt(t), w = shape === 'rigid' ? 0.08 : 0.06;
    P.add(K.cyl(r + 0.004, rad(t + w / L / 2) + 0.004, w, shape === 'rigid' ? g : P.seg(32, 8), true), m.paint, { pos: [0, 0, z + w / 2], rot: [PI / 2, 0, 0] });
    if (shape === 'rigid' && lod < 2) for (const d of [-1, 1]) P.add(new THREE.TorusGeometry(r + 0.006, 0.006, 3, g), m.brass, { pos: [0, 0, z + w / 2 + d * w / 2] });
  }
  // nose: a brass cap with battens fanning back over the nose (the stiffeners that keep it from denting)
  const zn = zAt(1);
  P.add(K.lathe([[0.035, 0], [0.03, 0.02], [0.015, 0.035], [0, 0.04]], P.seg(12, 6)), m.brass, { pos: [0, 0, zn - 0.02], rot: [PI / 2, 0, 0] });
  if (lod < 2 && o.battens !== false) for (let j = 0; j < (lod === 0 ? 12 : 6); j++) {
    const th = (j + 0.5) / (lod === 0 ? 12 : 6) * TAU, pts = [];
    for (const t of [0.995, 0.97, 0.93, 0.89]) { const r = rad(t) + 0.003; pts.push([Math.cos(th) * r, Math.sin(th) * r, zAt(t)]); }
    P.add(K.tube(pts, 0.004, { seg: 6, radial: 3 }), m.dark);
  }
  // fins: cruciform at the tail, each a framed panel with its hinged surface (rudder, elevator) on the trailing edge
  const nf = o.fins === undefined ? 4 : o.fins, fs = o.finSize || R * 1.1, tf0 = 0.04, tf1 = 0.26;
  const finTips = [];
  if (nf) {
    const rudder = P.pivot('rudder', [0, 0, zAt(tf0)]), elevator = P.pivot('elevator', [0, 0, zAt(tf0)]);
    for (let k = 0; k < nf; k++) {
      const a = nf === 3 ? PI / 2 + k / 3 * TAU : k / 4 * TAU, ca = Math.cos(a), sa = Math.sin(a);
      // fixed fin: from the hull at tf1 down to the tail, out to fs beyond the hull line
      const zr0 = zAt(tf0 + 0.04), zr1 = zAt(tf1), out0 = rad(tf0 + 0.04), out1 = rad(tf1);
      const outline = [[out1 - 0.01, zr1], [out1 + fs * 0.45, zr1 - (zr1 - zr0) * 0.35], [out0 + fs * 0.62, zr0], [out0 - 0.01, zr0]];
      const sh = new THREE.Shape(outline.map(([r, z]) => new THREE.Vector2(r, z)));
      const fg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }); fg.translate(0, 0, -0.006);
      // the shape lies in its (x = radius, y = z) plane: stand it on the fin's angle
      const M4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(ca, sa, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-sa, ca, 0));
      P.add(fg, cloth === 'grey' ? m.plateGrey : mCloth, { m: M4 });
      if (lod < 2) { // the frame: edges and two ribs
        const ribs = [[outline[0], outline[1]], [outline[1], outline[2]], [[out1 + fs * 0.1, zr1 - 0.02], [out0 + fs * 0.2, zr0 + 0.02]], [[out1 + fs * 0.3, zr1 - 0.04], [out0 + fs * 0.45, zr0 + 0.01]]];
        for (const [p, q] of ribs.slice(0, lod === 0 ? 4 : 2)) P.rod([ca * p[0], sa * p[0], p[1]], [ca * q[0], sa * q[0], q[1]], 0.005, m.dark, { seg: 4 });
      }
      // the hinged surface behind the fin
      const hz = zr0, hl = fs * 0.55, hc = L * 0.07, ga = Math.abs(sa) > 0.5 ? rudder : elevator;
      const hs = new THREE.Shape([new THREE.Vector2(out0 + 0.01, 0), new THREE.Vector2(out0 + hl, 0), new THREE.Vector2(out0 + hl * 0.9, -hc), new THREE.Vector2(out0 + 0.01, -hc * 0.7)]);
      const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.01, bevelEnabled: false }); hg.translate(0, 0, -0.005);
      P.add(hg, m.paint, { at: ga, m: new THREE.Matrix4().makeBasis(new THREE.Vector3(ca, sa, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-sa, ca, 0)).setPosition(0, 0, hz - zAt(tf0)) });
      finTips.push([ca * (out0 + fs * 0.62), sa * (out0 + fs * 0.62), zr0]);
    }
  }
  // the catenary: bridle points in a line along each lower side, where the curtain inside carries the car's weight
  const nbr = o.bridles || (lod === 0 ? 5 : 3), phi = 0.55, bridles = [];
  const gz0 = o.gondola ? o.gondola.z0 : -L * 0.2, gz1 = o.gondola ? o.gondola.z1 : L * 0.25;
  for (const s of [-1, 1]) for (let i = 0; i < nbr; i++) {
    const z = gz0 - 0.06 + (gz1 - gz0 + 0.12) * i / (nbr - 1), t = (z + L / 2) / L, r = rad(t), th = -PI / 2 + s * phi;
    const p = [Math.cos(th) * r, Math.sin(th) * r, z]; p.n = [Math.cos(th), Math.sin(th), 0]; bridles.push(p);
    if (lod < 2) P.add(K.cyl(0.012, 0.012, 0.006, 6), m.dark, { pos: p, q: qUp(THREE, p.n) });
  }
  P.sockets.bridles = bridles;
  if (o.gondola) {
    const G = o.gondola, yb = -rad((0 - (-L / 2)) / L) * 0 - R, yr = -R - (G.drop || 0.22), w = G.w || 0.2, rails = [];
    for (const s of [-1, 1]) { P.rod([s * w / 2, yr, G.z0], [s * w / 2, yr, G.z1], 0.006, m.brass, { seg: 5 }); for (let i = 0; i < nbr; i++) { const q = [s * w / 2, yr, G.z0 + (G.z1 - G.z0) * i / (nbr - 1)]; rails.push(q); } }
    if (lod < 2) for (let i = 0; i < bridles.length; i++) {
      const b = bridles[i], q = rails[i];
      P.rod(b, q, 0.0022, m.rope, { seg: 3, open: true });
      if (lod === 0) { const q2 = rails[(i % nbr) + (i < nbr ? nbr : 0)]; if (i % 2 === 0) P.rod(b, q2, 0.0018, m.rope, { seg: 3, open: true }); }
    }
    P.sockets.gondolaRails = rails;
    void yb;
  }
  const xw = rad(xm);
  P.sock('nose', [0, 0, zn + 0.02], [0, 0, 1]); P.sock('tail', [0, 0, zAt(0)], [0, 0, -1]);
  P.sock('top', [0, xw, zAt(xm)]); P.sock('belly', [0, -xw, zAt(xm)], [0, -1, 0]);
  P.sock('engineL', [xw * 0.95, -xw * 0.35, zAt(xm - 0.08)], [1, 0, 0]); P.sock('engineR', [-xw * 0.95, -xw * 0.35, zAt(xm - 0.08)], [-1, 0, 0]);
  P.sockets.finTips = finTips;
  return P.done({ pose: (B, rud = 0, ele = 0) => { if (P.bones.rudder) move.turn(B, P.bones.rudder, 'y', rud); if (P.bones.elevator) move.turn(B, P.bones.elevator, 'x', ele); }, profile: rad });
}
// the cream doped linen of envelopes and the iron grey of the rigid hull (paints that are not in the shared scheme)
const M2c = {};
function M2(P, k) { const { K } = P; return M2c[k] || (M2c[k] = k === 'cream' ? K.M.cloth(0xddd3b8, { rough: 0.85 }) : K.M.paint(0x6b7178, { metal: 0.3, rough: 0.55 })); }
// the Aerostat's balloon: gores on a vertical axis, the net over the crown, the load ring, the basket's lines
function roundBalloon(P, o, g, mCloth) {
  const { K, THREE, m, lod } = P, R = o.radius || 0.5, H = R * 2.1, nr = lod === 0 ? 24 : lod === 1 ? 12 : 6, ns = lod === 0 ? g * 4 : lod === 1 ? g * 2 : 8;
  // a pear: round above, drawn in to the neck below; y from the neck (0) to the crown (H)
  const prof = (u) => { const a = u * PI; const r = Math.sin(a) * R * (u < 0.5 ? 0.55 + 0.45 * Math.sin(u * PI) : 1); return [Math.max(u === 0 ? R * 0.12 : 0, r), H * (0.5 - 0.5 * Math.cos(a)) ]; };
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= nr; i++) { const [r, y] = prof(i / nr); for (let j = 0; j <= ns; j++) { const th = j / ns * TAU, f = 1 - 0.02 * Math.pow(1 - Math.abs(Math.sin(g * th / 2)), 6); pos.push(Math.cos(th) * r * f, y, Math.sin(th) * r * f); uv.push(j / ns * g, y * 2); } }
  // wound so the faces point out (rings run up +y, round +theta toward +z: a, b, a + 1 is counter-clockwise from outside)
  for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const a = i * (ns + 1) + j, b = a + ns + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); eg.setIndex(idx); eg.computeVertexNormals();
  P.add(eg, mCloth);
  // the net: meridians, and rings over the crown, falling to lines that gather on the load ring
  const yl = -R * 0.45;
  if (lod < 2) {
    for (let j = 0; j < g; j++) {
      const th = j / g * TAU, pts = [];
      for (let i = Math.round(nr * 0.4); i <= nr; i += lod === 0 ? 1 : 2) { const [r, y] = prof(i / nr); pts.push([Math.cos(th) * (r + 0.004), y, Math.sin(th) * (r + 0.004)]); }
      P.add(K.tube(pts.reverse(), 0.003, { seg: pts.length * 2, radial: 3 }), m.rope);
      const [r4, y4] = prof(0.4); P.rod([Math.cos(th) * (r4 + 0.004), y4, Math.sin(th) * (r4 + 0.004)], [Math.cos(th) * 0.09, yl, Math.sin(th) * 0.09], 0.0025, m.rope, { seg: 3, open: true });
    }
    for (const u of (lod === 0 ? [0.55, 0.7, 0.85] : [0.7])) { const [r, y] = prof(u); P.add(new THREE.TorusGeometry(r + 0.004, 0.003, 3, ns), m.rope, { pos: [0, y, 0], rot: [PI / 2, 0, 0] }); }
  }
  P.add(new THREE.TorusGeometry(0.09, 0.008, 4, P.seg(16, 6)), m.wood, { pos: [0, yl, 0], rot: [PI / 2, 0, 0] });
  // the crown valve and its line
  P.add(K.cyl(0.05, 0.05, 0.02, P.seg(12, 6)), m.dark, { pos: [0, H, 0] });
  P.sock('loadRing', [0, yl, 0], [0, -1, 0]); P.sock('crown', [0, H + 0.01, 0]); P.sock('neck', [0, 0, 0], [0, -1, 0]);
  return P.done();
}

// Rigging: thin lines between pairs of points (stays, guys, suspension). o: { lines: [[a, b], ...], r (0.002), mat }.
// At LOD 1 lines thinner than 0.003 are kept as 3-sided strands; at LOD 2 they are dropped.
export function rigging(K, bone, o = {}) {
  const P = part(K, bone, o, 'rigging'), { m, lod } = P, r = o.r || 0.002;
  if (lod < 2) for (const [a, b] of o.lines || []) P.rod(a, b, lod === 0 ? r : Math.max(r, 0.003), o.mat || m.rope, { seg: 3, open: true });
  return P.done();
}
