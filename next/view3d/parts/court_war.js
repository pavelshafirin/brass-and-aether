// The Verdant Court's war kit (the owner's note of 26 Dec: the Court's people looked like "middle ages archers/spearmen";
// he wants "the perception of more finesse/danger ... more threatening"). The warrior castes of an old, nocturnal fey
// people who make war with living things: everything they carry is grown or taken from a kill, never forged. Lacquered
// chitin and horn over dark leathers, bone and moonsilver at the edges that cut; weapons drawn for the game camera, a
// quarter to a third larger and markedly thicker than life, so a bow or a blade reads as a bar of contrast and not a
// hairline. The masks and helms that go with them are laid on the head in skin_court.js (owlMask, beetleHelm, ...).
//
//   import * as W from '../parts/court_war.js';
//   W.warBow(K, { bone: 'prop_L', string: 'string', length, ps })   W.warArrow(K, { bone: 'arrow', length })
//   W.warQuiver(K, { bone: 'pack', ... })   W.glaive(K, { bone: 'gun', ps, team })   W.leafShield(K, { bone: 'farm_L', ... })
//   W.elytron(F, { side, ... })   W.twinBlade(K, { bone: 'prop_R', ps })   W.sabre(K, { bone: 'prop_R', ps, team })
//
// Every triangle is tallied under 'court.<builder>'. Hue is in vertex colours over the kit's descriptors, as in
// court_mat.js; the owner's colour is the descriptor's `team`.
import { TAU, PI, clamp, lerp, smooth, L, Batch, sweep, strip, paintVC } from './court_base.js';
import { lay } from './court_tex.js';

const LAB = (n) => 'court.' + n;
// the war kit's colours: night-dark chitin with a green-black sheen, horn the brown-black of a stag's, bone and pale
// moonsilver for edges; the fletching of crow-black feathers
export const WAR = { chitin: 0x1c2619, chitinHi: 0x2f4026, horn: 0x2a2018, hornHi: 0x5a4632, paleHorn: 0xcdbb94, bone: 0xd8ccb0, boneDk: 0x9c8e70, leather: 0x2a221c, fletch: 0x16161a, sinew: 0xb8a47e };

const mcache = new WeakMap();
export function warMats(K) {
  if (mcache.has(K)) return mcache.get(K);
  const C = (name, o) => K.M.custom(Object.assign({ name: 'court.' + name, color: 0xffffff }, o));
  const M = {
    // lacquered chitin: hard, a soft gloss (the lacquer), a little bump from the plates' grain
    chitin: () => C('chitin', { layer: lay(K, 'leather'), rough: 0.3, bump: 0.5, rep: [2, 2], grime: 0.25 }),
    horn: () => C('warhorn', { layer: lay(K, 'grain'), rough: 0.38, bump: 0.5, rep: [1, 4], grime: 0.3 }),
    bone: () => C('warbone', { layer: 'rough', rough: 0.5, bump: 0.5, grime: 0.35 }),
    leather: () => C('warleather', { layer: lay(K, 'leather'), rough: 0.68, bump: 1.1, rep: [2, 2] }),
    sinew: () => C('sinew', { layer: lay(K, 'cloth'), rough: 0.9, rep: [1, 6] }),
    // a cutting edge of moonsilver: pale, bright where it catches the light (the one metal of the Court's weapons)
    // (polished but not mirror-dark: a mirror shows the dark sky from the game camera, so it keeps a pale diffuse body)
    edge: () => C('moonedge', { color: 0xeef2f6, metal: 0.45, rough: 0.28, layer: 'metal', bump: 0.1, grime: 0.08, side: 'double' }),
    // the bowstring: pale spun moonsilk, catching a faint moonlight of its own at night (no glow by day)
    string: () => K.M.glow(0xdfe8f0, 0.0, { night: 0.55, color: 0xd8dcd8, rough: 0.6 }),
    // crow-black fletching and dark plumes (two-sided strips)
    plume: () => C('plume', { layer: lay(K, 'cloth'), rough: 0.85, bump: 0.6, rep: [1, 3], side: 'double', sheen: 0.2 }),
    // the owner's colour on lacquer and dyed hide (a shield's face, a plume)
    teamLacquer: () => C('teamlacquer', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: 1, layer: lay(K, 'leather'), rough: 0.45, bump: 0.6, rep: [2, 2] }),
    teamPlume: () => C('teamplume', { emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: 1, layer: lay(K, 'cloth'), rough: 0.85, bump: 0.6, rep: [1, 3], side: 'double', sheen: 0.3 }),
  };
  mcache.set(K, M);
  return M;
}

// a flat blade outline in the prop's (y, z) plane (the blade lies in the plane of the haft and its edge), pushed out
// along x by `thick`: pts [[y, z], ...]
function bladeGeo(K, pts, thick, bevel = 0) {
  const g = K.extrude(pts.map(([y, z]) => [z, y]), thick, bevel, 1);
  // (extruded in xy along z: turn it so its outline lies in yz and its thickness along x)
  g.rotateY(-PI / 2);
  return g.index ? g.toNonIndexed() : g;
}

// ---------------------------------------------------------------- the great war bow
// warBow(K, { bone ('prop_L'), string (the rig's string bone), limbs ([top, bottom]: the rig's limb bones, if it has
// them), length (tiles, tip to tip), nock ([x, y, z]: the string bone's rest in the bow's frame), draw (how far the
// rig pulls the string at the full draw, tiles), flex (how far each limb turns toward the archer then, degrees), team }):
// a horn-and-sinew recurve nearly as tall as the archer, drawn as it is when strung. Limbs along +-z, the string toward
// +y (the archer). (26 Dec, the owner: "strung the wrong way": the limbs swept away from the archer and the tips stood
// beyond the grip, an unstrung bow's shape with a string pulled into a V across it.) The grip is the point furthest from
// the string (the brace, the nock's y); each working limb bends toward the archer, its belly (the string side) concave;
// the last fifth recurves gently away from the archer, ending in a small bone overlay with the nock cut in it. Value,
// not bulk, makes it read from above: pale horn limbs with a dark back of sinew, bone tips, a bright string. The rig
// bends the limbs further toward the archer as the string is drawn (humanoid.js setBowString).
// (31 Dec, the owner: "the bowstring still goes in front of the bow on the tips". The limbs and the string were swept
// along Catmull-Rom curves resampled by length into 12 and 2 pieces in all: the recurve became a knee, and the string
// three rings, tip, nock, tip, a straight line across the hooks whatever points it was given. Now both are tubes with a
// ring at every point they are given, the recurve gentler, and the string laid as a real one lies: from the nock in the
// tip overlay along a groove on the belly of the recurve, leaving it where the belly curves away from its line, then
// straight to the nock point; at the full draw it leaves the belly nearer the tip (it peels off the recurve as the
// limbs flex). dev/bow3d.mjs checks every frame of every clip.)
// 420 / 120 / 60.
export function warBow(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), Ln = o.length || 0.7, h = Ln / 2, bone = o.bone || 'prop_L', B = new Batch(K), u = h / 0.35;
  const nock = o.nock || [0, 0.075, 0.01], brace = nock[1], ps = brace / 0.075, G = 0.78, RC = 0.13;
  const draw = o.draw || 0.252 * ps, flex = (o.flex === undefined ? 14 : o.flex) * PI / 180, hingeT = 0.12;
  // broad across (x), thin through (y), by the distance from the grip (tau 0 at the grip, 1 at the tip); (26 Dec: a
  // quarter of the earlier doubling taken back, "slightly too thick") ([archer9] 30 Dec, the owner: "lets also make the
  // bow a bit more slender and elaborate. remove the claw from it's front") slim limbs, 0.0175 across at the fades
  // tapering to 0.008 at the tips, a narrow handle between them
  const wid = (a) => (a < 0.1 ? 0.0115 : lerp(0.0175, 0.008, smooth((a - 0.14) / 0.86)) * smooth((a - 0.06) / 0.1) + 0.0115 * (1 - smooth((a - 0.06) / 0.1))) * u;
  const FLAT = 0.5, half = (a) => wid(a) * FLAT, rS = 0.0021 * u;
  // the limb's centre line, s from -1 (the bottom tip) to 1 (the top): the riser straight, the working limb rising toward
  // the string as a curve concave on the archer's side all the way out, and from G the recurve turning away from the
  // archer, gently at first and most at the tip (it leaves the limb's line along it, so there is no knee)
  let A = brace;
  const cl = (s) => { const t = Math.abs(s), q = t > G ? ((t - G) / (1 - G)) ** 2 : 0, w = Math.max(0, (t - hingeT) / (1 - hingeT));
    return [0, A * w ** 1.7 - RC * h * q, Math.sign(s) * t * h * (1 - 0.05 * q)]; };
  // (the normal toward the archer's side: the line runs toward +z on both limbs, so it is the same turn of it on both)
  const nrm = (s) => { const e = 0.002, a = cl(s - e), b = cl(s + e), dz = b[2] - a[2], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1; return [0, dz / l, -dy / l]; };
  const off = (s, d) => { const c = cl(s), n = nrm(s); return [c[0], c[1] + n[1] * d, c[2] + n[2] * d]; };
  const belly = (s, d = 0) => off(s, half(Math.abs(s)) + rS * 0.85 + d);
  // the brace: the limbs' height set so the string's line, nock to the point where it leaves the belly, runs level
  for (let it = 0; it < 6; it++) { let top = -1; for (let t = 0.6; t <= 0.99; t += 0.005) top = Math.max(top, belly(t)[1]); A += nock[1] - top; }
  // where the string leaves the belly: of the belly between the recurve's start and the nock in the tip, the point that,
  // seen from the nock point P, stands furthest toward the archer (the line from P to it has the rest of the belly on
  // its far side, the target's). At rest from the braced nock; at the full draw from the drawn nock, against the limb
  // turned by the flex about its hinge as the skinning turns it (the turn blended in along the limb)
  const T_SEAT = 0.962, bend = (t) => smooth((t - hingeT) / 0.6);
  const flexed = (p, sd) => { const t = Math.abs(p[2]) / h, w = bend(t), a = flex * w * sd, hz = sd * hingeT * h, y = p[1], z = p[2] - hz;
    return [p[0], y * Math.cos(a) + z * Math.sin(a), hz + (-y * Math.sin(a) + z * Math.cos(a))]; };
  const leave = (P, sd, fl) => { let best = G, bv = 1e9;
    for (let t = G - 0.12; t <= T_SEAT + 1e-9; t += 0.002) { let b = belly(sd * t); if (fl) b = flexed(b, sd); const v = Math.atan2(P[1] - b[1], Math.abs(b[2] - P[2])); if (v < bv) { bv = v; best = t; } }
    return best; };
  const drawn = [nock[0], nock[1] + draw, nock[2]];
  // the limb: a ring at each of these, the recurve sampled closely
  const ts = L(lod, [0, 0.12, 0.35, 0.56, 0.72, 0.83, 0.9, 0.95, 1], [0, 0.3, 0.7, 0.86, 1], [0, 0.4, 0.8, 1]);
  const ss = [...ts.slice(1).reverse().map((t) => -t), ...ts];
  B.add(tube(K, ss.map(cl), ss.map((s) => wid(Math.abs(s))), { seg: L(lod, 5, 3, 3), flat: FLAT }), W.horn(), { color: WAR.paleHorn });
  // the back: dark sinew laid along the face away from the archer, so the pale horn of the belly and edges reads
  // against a dark line
  if (lod === 0) for (const sd of [1, -1]) {
    const bp = []; for (const t of ts) if (t > 0.05 && t < 0.95) bp.push(off(sd * t, -half(t) - 0.0005 * u));
    B.add(strip(K, bp, (t) => 0.0105 * u * (1 - 0.5 * t), { steps: L(lod, 8, 4), side: [1, 0, 0] }), W.sinew(), { color: WAR.horn });
  }
  if (lod < 2) {
    // the handle: a narrow grip wrapped in dark hide, a small shelf of horn above the hand for the arrow, and a binding
    // of dark cord at each end of it, where the limbs' fades begin
    B.add(sweep(K, [[0, 0, -0.05 * u], [0, 0.001, 0.05 * u]], 0.0105 * u, { seg: L(lod, 7, 5), steps: 1, cap: lod === 0 }), W.leather(), { color: WAR.leather });
    if (lod === 0) B.add(sweep(K, [[0.004 * u, -0.004 * u, 0.05 * u], [0.012 * u, -0.002 * u, 0.056 * u], [0.004 * u, 0.004 * u, 0.064 * u]], [0.0045 * u, 0.002 * u], { seg: 4, steps: 2, cap: true }), W.horn(), { color: WAR.hornHi });
    if (lod === 0) for (const sd of [1, -1]) { const z = sd * 0.062 * u, c = cl(z / h);
      B.add(sweep(K, [[0, c[1], z - 0.0024 * u], [0, c[1], z + 0.0024 * u]], 0.0118 * u, { seg: 5, steps: 1, cap: false }), W.sinew(), { color: WAR.horn }); }
    // ([archer10] the Court's hand on it, at the close view; at the game's zoom it is still a slender bar) along each
    // limb's belly one clean carved line of dark horn inlaid in the pale, from the fade to where the string meets the
    // limb, tapering to a point. ([fig11] the turns of cord at the fades and the spiral round the grip, under the hand,
    // gave their triangles to the limbs' recurves and the string's groove)
    if (lod === 0) for (const sd of [1, -1]) {
      const vp = []; for (let i = 0; i <= 9; i++) vp.push(off(sd * lerp(0.17, 0.74, i / 9), half(lerp(0.17, 0.74, i / 9)) + 0.0006 * u));
      B.add(strip(K, vp, (t) => 0.0034 * u * (1 - 0.55 * t), { steps: 2, side: [1, 0, 0] }), W.horn(), { color: WAR.horn });
    }
  }
  // the tips: a small overlay of bone over the last of each limb, a little proud of the horn, rounded off past the end
  // along the recurve's line; the nock is cut in it where the string's loop sits (from above, a pale fleck at each end)
  for (const sd of [1, -1]) {
    const tt = L(lod, [0.925, 0.965, 1], [0.93, 1], [0.94, 1]), p = tt.map((t) => cl(sd * t)), e = p[p.length - 1].map((v, i) => v - p[p.length - 2][i]), el = Math.hypot(...e) || 1;
    const end = p[p.length - 1].map((v, i) => v + e[i] / el * 0.009 * u), r = tt.map((t, i) => wid(t) * (i === 0 ? 1.04 : 1.2));
    B.add(tube(K, [...p, end], [...r, wid(1) * 0.45], { seg: L(lod, 4, 3, 3), flat: 0.62, cap: lod === 0 ? 'end' : false }), W.bone(), { color: WAR.bone });
  }
  // the limbs bend with the draw: each limb's vertices follow its bone more the further out they are (the riser stays
  // in the hand)
  const lb = (o.limbs || ['limb_T', 'limb_B']).filter((x) => K.bones.some((y) => y.name === x));
  const V3 = K.THREE.Vector3, m = K.restWorld(bone), inv = m.clone().invert();
  const limbW = (x, y, z, rest) => { const q = new V3(x, y, z).applyMatrix4(inv), w = bend(Math.abs(q.z) / h); return lb.length === 2 ? { [rest]: 1 - w + 0.0001, [q.z > 0 ? lb[0] : lb[1]]: w } : { [rest]: 1 }; };
  if (lb.length === 2) B.skin({ K, bone }, (i, x, y, z) => limbW(x, y, z, bone), { label: LAB('warBow') });
  else B.flush({ bone, label: LAB('warBow') });
  // the string: its loop round each tip in the nock, along the belly's groove to where it leaves the limb at rest, then
  // straight to the nock point (the string bone). Each point on it is the limb's from the nock in the tip down to where
  // the string leaves the belly at the full draw (tF); nearer the grip it is shared between the limb and the string
  // bone by its distance along the string from that point, so as the string comes back it lifts off the belly from tF
  // toward the tip in a straight line, and the contact shortens as the limbs flex
  const strB = o.string === undefined ? 'string' : o.string, sp = [], st = [];
  for (const sd of [1, -1]) {
    const t0 = leave(nock, sd, false), tF = Math.max(t0, leave(drawn, sd, true)), n = L(lod, 4, 1, 1), run = [];
    for (let i = 0; i <= n; i++) { const t = lerp(T_SEAT, t0, i / n); run.push([belly(sd * t), t]); }
    // seated: the string ends sunk into the overlay's nock, a hair past the seat, so it is seen to go into the tip
    run.unshift([belly(sd * (T_SEAT + 0.012), -rS * 1.6), T_SEAT + 0.012]);
    const side = { tF, pF: belly(sd * tF), run };
    if (sd > 0) { for (const [p, t] of run) { sp.push(p); st.push([t, side]); } sp.push(nock); st.push([0, side]); }
    else for (const [p, t] of run.reverse()) { sp.push(p); st.push([t, side]); }
  }
  const sg = tube(K, sp, sp.map(() => rS), { seg: 3, cap: false });
  paintVC(K, sg, 0xf4efe2);
  if (strB && K.bones.some((x) => x.name === strB)) {
    // each vertex by its ring (seg + 1 vertices a ring): the ring's own point on the string and which side it is on
    const R = 4, dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const ringW = sp.map((p, k) => {
      const [t, sd] = st[k], rest = new V3(...p).applyMatrix4(m), lw = limbW(rest.x, rest.y, rest.z, bone);
      if (p === nock) return { [strB]: 1 };
      if (t >= sd.tF) return lw;
      const a = clamp(dist3(p, sd.pF) / (dist3(nock, sd.pF) || 1)), out = {};
      for (const k2 in lw) out[k2] = lw[k2] * (1 - a); out[strB] = (out[strB] || 0) + a; return out;
    });
    sg.applyMatrix4(m);
    K.skin(sg, W.string(), (i) => ringW[Math.floor(i / R)], { label: LAB('warBow') });
  } else K.mesh(sg, W.string(), { bone, label: LAB('warBow') });
  return { sockets: { nock, top: cl(1), bottom: cl(-1) } };
}

// a tube with a ring at each point it is given (unlike sweep, which resamples its curve by length into `steps` pieces):
// pts, rad [per point], o: { seg, flat (squash through the up direction), up, cap (true, or 'end': the last end only) }
function tube(K, pts, rad, o = {}) {
  const T = K.THREE, seg = o.seg || 5, fy = 1 - (o.flat || 0), up = o.up || [0, 1, 0], pos = [], nor = [], uv = [], idx = [];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  let len = 0, pB = null;
  pts.forEach((P, i) => {
    const Tn = nz(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let Bv = cr(Tn, up); if (Math.hypot(...Bv) < 1e-4) Bv = pB || cr(Tn, [1, 0, 0]); Bv = nz(Bv); if (pB && Bv[0] * pB[0] + Bv[1] * pB[1] + Bv[2] * pB[2] < 0) Bv = Bv.map((x) => -x); pB = Bv;
    const N = nz(cr(Bv, Tn)), r = rad[i]; if (i) len += Math.hypot(...sub(P, pts[i - 1]));
    for (let k = 0; k <= seg; k++) { const a = k / seg * TAU, c = Math.cos(a), s = Math.sin(a);
      pos.push(P[0] + (Bv[0] * c + N[0] * s * fy) * r, P[1] + (Bv[1] * c + N[1] * s * fy) * r, P[2] + (Bv[2] * c + N[2] * s * fy) * r);
      const n = nz([Bv[0] * c + N[0] * s / fy, Bv[1] * c + N[1] * s / fy, Bv[2] * c + N[2] * s / fy]); nor.push(...n); uv.push(k / seg, len); }
  });
  const Wd = seg + 1;
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < seg; k++) { const a = i * Wd + k, b = a + 1, c = a + Wd, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (o.cap) for (const end of o.cap === 'end' ? [1] : [0, 1]) {
    const i = end ? pts.length - 1 : 0, P = pts[i], Tn = nz(end ? sub(P, pts[i - 1]) : sub(pts[0], pts[1])), st = pos.length / 3;
    for (let k = 0; k <= seg; k++) { const j = (i * Wd + k) * 3; pos.push(pos[j], pos[j + 1], pos[j + 2]); nor.push(...Tn); uv.push(0.5, 0.5); }
    pos.push(...P); nor.push(...Tn); uv.push(0.5, 0.5);
    const c = st + Wd; for (let k = 0; k < seg; k++) end ? idx.push(c, st + k, st + k + 1) : idx.push(c, st + k + 1, st + k);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// warArrow(K, { bone, length }): a long war arrow along +z from the nock: a dark shaft, a barbed head of black horn with a
// pale edge, crow-black fletching long enough to read. 80 / 40 / 12.
export function warArrow(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), len = o.length || 0.42, B = new Batch(K), s = len / 0.42;
  B.add(sweep(K, [[0, 0, 0], [0, 0, len]], 0.0042 * s, { seg: L(lod, 5, 4, 3), steps: 1, cap: false }), W.horn(), { color: 0x3a3026 });
  // the head: a long barbed leaf of horn, its edges bone-pale
  B.add(bladeGeo(K, [[0, len - 0.004], [0.011 * s, len + 0.008 * s], [0.006 * s, len + 0.03 * s], [0, len + 0.068 * s], [-0.006 * s, len + 0.03 * s], [-0.011 * s, len + 0.008 * s]], 0.004 * s), W.edge(), {});
  if (lod < 2) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; B.add(strip(K, [[0, 0, 0.012 * s], [0, 0, 0.095 * s]], (t) => 0.011 * s * (0.35 + 0.65 * Math.sin(t * PI * 0.8 + 0.3)), { steps: L(lod, 2, 1), side: [Math.cos(a), Math.sin(a), 0] }), W.plume(), { color: WAR.fletch, pos: [Math.cos(a) * 0.0095 * s, Math.sin(a) * 0.0095 * s, 0] }); }
  B.flush({ bone: o.bone || 'arrow', label: LAB('warArrow') });
}

// warQuiver(K, { bone ('pack'), pos, rot, length, arrows, out (how far the shafts stand above the mouth, 0.05) }): a long quiver of black hide over a horn frame, slung high,
// a fan of black-fletched arrows standing well out of it (from above, a spray of dark feathers over the shoulder).
export function warQuiver(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), len = o.length || 0.3, r = o.r || 0.03, B = new Batch(K);
  B.add(K.lathe([[r * 0.7, 0], [r * 1.0, len * 0.4], [r * 1.18, len]], L(lod, 6, 5, 4)), W.leather(), { color: WAR.leather });
  if (lod < 2) {
    B.add(K.cyl(r * 1.26, r * 1.22, 0.028, L(lod, 8, 6), lod > 0), W.chitin(), { pos: [0, len - 0.012, 0], color: WAR.chitinHi });
    B.add(K.cyl(r * 0.9, r * 1.0, 0.03, L(lod, 8, 6), lod > 0), W.chitin(), { pos: [0, 0.012, 0], color: WAR.chitinHi });
  }
  // (LOD 0: the close view shows a full quiver, every shaft fletched)
  const n = L(lod, Math.min(9, o.arrows || 7), 2, 2);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + 0.4, x = Math.cos(a) * r * 0.55, z = Math.sin(a) * r * 0.55, top = len + (o.out ?? 0.05) + (i % 3) * 0.012, lean = 1.25;
    B.add(sweep(K, [[x, len * 0.5, z], [x * lean, top, z * lean]], 0.0038, { seg: 3, steps: 1, cap: false }), W.horn(), { color: 0x3a3026 });
    if (lod < 2) for (let k = 0; k < (lod ? 1 : 2); k++) B.add(strip(K, [[x * lean, top - 0.085, z * lean], [x * lean * 1.02, top + 0.004, z * lean * 1.02]], (t) => 0.012 * (0.4 + 0.6 * Math.sin(t * PI * 0.8 + 0.3)), { steps: 1, side: [Math.cos(a + k * 1.6), 0, Math.sin(a + k * 1.6)] }), W.plume(), { color: WAR.fletch });
  }
  B.flush({ bone: o.bone || 'pack', label: LAB('warQuiver'), m: new K.THREE.Matrix4().compose(new K.THREE.Vector3(...(o.pos || [0, 0, 0])), new K.THREE.Quaternion().setFromEuler(new K.THREE.Euler(...(o.rot || [0, 0, 0]))), new K.THREE.Vector3(1, 1, 1)) });
}

// ---------------------------------------------------------------- the glaive
// glaive(K, { bone ('gun'), ps (the prop scale), team (a material: the dyed binding and pennant tails) }): the
// Thornspear's moon-bladed polearm along +z from the right hand's grip: a long haft of black ironwood bound in sinew,
// a great crescent blade of dark horn edged in moonsilver, sweeping forward to a point, with a barbed hook on its back
// (to catch and open a machine's plates), a thorn at the collar and a spike at the butt. The right hand holds it near
// the butt (-0.27), the left anywhere along the haft (humanoid.js PROPS.glaive); the blade's point at 1.02 (times ps).
// 560 / 200 / 50.
export const GLAIVE = { butt: -0.27, point: 1.02 };
export function glaive(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), s = o.ps || 1, B = new Batch(K), bone = o.bone || 'gun';
  // the haft
  B.add(sweep(K, [[0, 0, -0.2 * s], [0.003 * s, 0, 0.25 * s], [0, 0, 0.7 * s]], [0.0125 * s, 0.0105 * s], { seg: L(lod, 6, 4, 3), steps: L(lod, 3, 1, 1), rough: 0.05, nfreq: 12, cap: false }), W.horn(), { color: 0x241c16 });
  // the blade: a crescent in the haft's plane, its cutting edge on +y (the side that leads in the sweep), the point
  // curving forward and up; the dark core inset from the edge so the moonsilver shows as a pale rim on the cutting side
  const P = (y, z) => [y * s, z * s];
  // (o.form 'leaf': a long, broad leaf-shaped war blade with a single hook on one side, the halberdier's)
  const leaf = o.form === 'leaf';
  const edge = leaf ? [P(-0.014, 0.64), P(0.03, 0.7), P(0.042, 0.8), P(0.03, 0.92), P(0.0, 1.04), P(-0.03, 0.92), P(-0.042, 0.8), P(-0.035, 0.74), P(-0.085, 0.73), P(-0.1, 0.78), P(-0.105, 0.7), P(-0.03, 0.68)]
    : [P(-0.016, 0.64), P(0.035, 0.67), P(0.075, 0.74), P(0.092, 0.83), P(0.08, 0.92), P(0.045, 0.99), P(0.0, 1.02), P(0.012, 0.95), P(0.018, 0.88), P(0.008, 0.8), P(-0.018, 0.76), P(-0.05, 0.75), P(-0.03, 0.71), P(-0.02, 0.67)];
  // (far away, every other point of the outline: the crescent still reads)
  B.add(bladeGeo(K, lod === 2 ? edge.filter((_, i) => i % 2 === 0) : edge, 0.006 * s), W.edge(), {});
  if (lod < 1) {
    const core = leaf ? [P(-0.01, 0.66), P(0.022, 0.71), P(0.03, 0.8), P(0.02, 0.9), P(0.0, 0.98), P(-0.02, 0.9), P(-0.03, 0.8), P(-0.028, 0.72)]
      : [P(-0.012, 0.66), P(0.028, 0.685), P(0.06, 0.745), P(0.072, 0.83), P(0.062, 0.91), P(0.035, 0.965), P(0.014, 0.95), P(0.016, 0.88), P(0.006, 0.8), P(-0.016, 0.765), P(-0.04, 0.752), P(-0.026, 0.715)];
    B.add(bladeGeo(K, core, 0.011 * s), W.horn(), { color: 0x1c1814 });
  }
  // the collar: a socket of chitin where the blade meets the haft, and a thorn raking back from it
  if (lod < 2) B.add(sweep(K, [[0, 0, 0.6 * s], [0, 0, 0.7 * s]], [0.017 * s, 0.014 * s], { seg: L(lod, 7, 5, 3), steps: 1, cap: lod === 0 }), W.chitin(), { color: WAR.chitinHi });
  if (lod < 2) {
    B.add(sweep(K, [[0, -0.012 * s, 0.63 * s], [0, -0.04 * s, 0.6 * s], [0, -0.07 * s, 0.6 * s]], [0.008 * s, 0.0008 * s], { seg: L(lod, 5, 3), steps: L(lod, 4, 2), cap: false }), W.bone(), { color: WAR.bone });
    // the sinew bindings at the hands and a dyed band with two tails under the collar
    for (const z of (lod ? [0.34] : [0.0, 0.34])) B.add(K.cyl(0.0138 * s, 0.0138 * s, 0.07 * s, L(lod, 7, 4), lod > 0), W.sinew(), { pos: [0, 0, z * s], rot: [PI / 2, 0, 0], color: WAR.sinew });
    if (o.team) {
      B.add(K.cyl(0.0145 * s, 0.0145 * s, 0.03 * s, L(lod, 7, 5), lod > 0), o.team, { pos: [0, 0, 0.575 * s], rot: [PI / 2, 0, 0] });
      for (const [dx, l] of [[0.007, 0.1], [-0.009, 0.13]]) B.add(strip(K, [[dx * s, -0.004 * s, 0.57 * s], [dx * 2 * s, -l * 0.5 * s, 0.56 * s], [dx * 3 * s, -l * s, 0.545 * s]], 0.011 * s, { steps: L(lod, 3, 1), side: [0, 0, 1] }), o.team, {});
    }
  }
  // the butt spike
  if (lod < 2) B.add(sweep(K, [[0, 0, -0.2 * s], [0, 0, -0.27 * s]], [0.012 * s, 0.001 * s], { seg: L(lod, 5, 4, 3), steps: 1, cap: false }), W.bone(), { color: WAR.boneDk });
  B.flush({ bone, label: LAB('glaive') });
  return { sockets: { point: [0, 0, GLAIVE.point * s], butt: [0, 0, GLAIVE.butt * s] } };
}

// ---------------------------------------------------------------- the bracer-shield
// leafShield(K, { bone ('farm_L'), pos, rot, len, w, ps }): a long narrow shield like a beetle's wing-case strapped
// along the forearm, reaching past the elbow and the fist: domed, its face lacquered in the owner's colour with a
// black chitin rim and a bone ridge down its spine, a spur of bone at each end. The face toward the part's +x, its
// length along y. 260 / 110 / 30.
export function leafShield(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), s = o.ps || 1, len = (o.len || 0.32) * s, w = (o.w || 0.065) * s, B = new Batch(K), T = K.THREE;
  const q = new T.Quaternion().setFromEuler(new T.Euler(...(o.rot || [0, 0, 0]))), at = o.pos || [0, 0, 0];
  const put = (g, mat, c) => { g.applyQuaternion(q); g.translate(...at); B.raw(paintVC(K, g, c), mat); };
  // the shell: a lens across, pointed at both ends (its long axis y, the dome toward +x)
  const nn = L(lod, 9, 4, 2), path = []; for (let i = 0; i <= nn; i++) { const t = i / nn; path.push([0.004 * s * Math.sin(t * PI), (t - 0.45) * len, 0]); }
  const wf = (t) => w * Math.pow(Math.sin(clamp(t) * PI), 0.7) + 0.002 * s;
  const shell = sweep(K, path, wf, { seg: L(lod, 6, 5, 4), steps: L(lod, 8, 5, 2), flat: 0.72, up: [1, 0, 0], cap: false });
  // (the back half pushed in toward the arm: a shield, not a pod)
  const Pp = shell.attributes.position; for (let i = 0; i < Pp.count; i++) if (Pp.getX(i) < 0) Pp.setX(i, Pp.getX(i) * 0.35);
  shell.computeVertexNormals();
  put(shell, W.teamLacquer(), 0xffffff);
  if (lod < 1) {
    // the rim of black chitin round the face, and the bone ridge along its spine
    const rim = sweep(K, path, (t) => wf(t) * 1.06, { seg: L(lod, 6, 6), steps: L(lod, 6, 6), flat: 0.72, up: [1, 0, 0], cap: false });
    const R = rim.attributes.position; for (let i = 0; i < R.count; i++) R.setX(i, R.getX(i) < 0 ? R.getX(i) * 0.3 : R.getX(i) * 0.55);
    rim.computeVertexNormals();
    put(rim, W.chitin(), WAR.chitin);
    const ridge = []; for (let i = 1; i < nn; i++) { const t = i / nn; ridge.push([wf(t) * 0.72 * 0.98 + 0.004 * s * Math.sin(t * PI) + 0.0015 * s, (t - 0.45) * len, 0]); }
    put(sweep(K, ridge, (t) => 0.0045 * s * Math.sin(t * PI + 0.2), { seg: 4, steps: L(lod, 8, 4), cap: false }), W.bone(), WAR.bone);
    for (const sd of [1, -1]) put(sweep(K, [[0.002 * s, (sd > 0 ? 0.55 : -0.45) * len, 0], [0.008 * s, (sd > 0 ? 0.55 : -0.45) * len + sd * 0.05 * s, 0]], [0.007 * s, 0.0006], { seg: 4, steps: 2, cap: false }), W.bone(), WAR.bone);
  }
  B.flush({ bone: o.bone || 'farm_L', label: LAB('leafShield') });
}

// ---------------------------------------------------------------- pauldrons
// elytron(F, { side (1 left), len, w, lift, ps, color, team }): a pauldron like a beetle's wing-case: a long domed
// shell of lacquered chitin over the shoulder and down the upper arm, pointed at its end, rigid on the upper arm. A
// second, smaller plate under it (lod 0). F is skin_figure.js's context. 120 / 50 / 16 each.
export function elytron(F, o = {}) {
  const K = F.K, lod = K.lod | 0, W = warMats(K), sd = o.side || 1, S = sd > 0 ? 'L' : 'R', s = o.ps || 1, B = new Batch(K);
  const J = F.J['uarm_' + S], len = (o.len || 0.13) * s, w = (o.w || 0.05) * s, lift = (o.lift || 0.022) * s;
  // from above and a little inside the shoulder joint, out over its top and down the outside of the arm
  const p0 = [J[0] - sd * 0.018 * s, J[1] + lift, J[2] - 0.004 * s], p1 = [J[0] + sd * 0.03 * s, J[1] + lift * 0.6, J[2]], p2 = [J[0] + sd * (0.04 * s), J[1] - len * 0.55, J[2] + 0.004 * s], p3 = [J[0] + sd * 0.035 * s, J[1] - len, J[2] + 0.006 * s];
  const wf = (t) => w * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6) * PI * 0.5)) * (1 - smooth((t - 0.7) / 0.3) * 0.92);
  const sh = sweep(K, [p0, p1, p2, p3], wf, { seg: L(lod, 8, 5, 3), steps: L(lod, 7, 4, 2), flat: 0.75, up: [sd, 0.4, 0], cap: false });
  // (the inner half pressed against the arm: a plate, not a sleeve)
  const Pp = sh.attributes.position, c = [J[0], J[1], J[2]];
  for (let i = 0; i < Pp.count; i++) { const dx = (Pp.getX(i) - c[0]) * sd; if (dx < 0.012 * s) Pp.setX(i, c[0] + sd * (0.012 * s + (dx - 0.012 * s) * 0.4)); }
  sh.computeVertexNormals();
  B.add(sh, o.team ? W.teamLacquer() : W.chitin(), { color: o.team ? 0xffffff : (o.color || WAR.chitin) });
  if (lod === 0) {
    // the plate's raised edge: a thin bone line along its outer rim
    const edge = []; for (let i = 0; i <= 6; i++) { const t = 0.08 + i / 6 * 0.84, a = new K.THREE.Vector3(); sh.userData.curve.getPointAt(t, a); edge.push([a.x + sd * wf(t) * 0.75, a.y + 0.004 * s, a.z + 0.004 * s]); }
    // (o.rim: a broad pale rim that catches the light, so the pauldron's edge reads from the game camera)
    B.add(sweep(K, edge, (o.rim ? 0.0045 : 0.0022) * s, { seg: 3, steps: 8, cap: false }), W.bone(), { color: o.rim ? WAR.bone : WAR.boneDk });
  }
  B.flush({ bone: 'uarm_' + S, label: LAB('elytron'), m: new K.THREE.Matrix4().makeTranslation(-J[0], -J[1], -J[2]) });
}

// ---------------------------------------------------------------- crests and plumes
// plume(K, { bone, at (model space), dir, len, w, n, team, ps }): a crest of long dark plumes (or dyed ones) springing
// from a point and sweeping back: from above a dark (or the owner's) streak behind the head. Strips, two-sided.
export function plume(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), s = o.ps || 1, n = L(lod, o.n || 5, Math.max(2, (o.n || 5) - 2), 1), B = new Batch(K);
  const at = o.at, d = o.dir || [0, 0.3, -1], len = (o.len || 0.14) * s, w = (o.w || 0.012) * s;
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) - 0.5 : 0, spread = (o.spread ?? 0.5) * f, droop = (o.droop ?? 0.35);
    const dir = [d[0] + spread, d[1], d[2]], dl = Math.hypot(...dir), u = dir.map((v) => v / dl);
    const pts = [0, 0.35, 0.7, 1].map((t) => [at[0] + u[0] * len * t, at[1] + u[1] * len * t - droop * len * t * t, at[2] + u[2] * len * t]);
    B.add(strip(K, pts, (t) => w * (0.5 + 0.8 * Math.sin(Math.min(1, t * 1.3) * PI * 0.8)) * (1 - 0.5 * t), { steps: L(lod, 4, 2, 1), side: [0, 1, 0.2], cup: 0.5 }), o.team ? W.teamPlume() : W.plume(), { color: o.team ? 0xffffff : (o.color || WAR.fletch) });
  }
  B.flush({ bone: o.bone || 'head', label: LAB('plume'), m: new K.THREE.Matrix4().copy(K.restWorld(o.bone || 'head')).invert() });
}

// horn(K, { bone, from (model space), path (offsets in model space, tiles), r, color, ps }): a tapering horn or
// mandible of dark chitin rigid on a bone (a helm's crest, the stag-beetle's jaws, antler tines); seg and steps per LOD may be given ([lod0, lod1, lod2])
export function horn(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), B = new Batch(K), f = o.from;
  const pts = [[0, 0, 0], ...o.path].map((p) => [f[0] + p[0], f[1] + p[1], f[2] + p[2]]);
  B.add(sweep(K, pts, [o.r || 0.008, (o.r || 0.008) * 0.08], { seg: o.seg ? o.seg[lod] : L(lod, 6, 3, 3), steps: o.steps ? o.steps[lod] : L(lod, 6, 3, 1), cap: false }), o.mat === 'bone' ? W.bone() : W.chitin(), { color: o.color || WAR.chitinHi });
  B.flush({ bone: o.bone || 'head', label: LAB('horn'), m: new K.THREE.Matrix4().copy(K.restWorld(o.bone || 'head')).invert() });
}

// twinBlade(K, { bone ('prop_R'), ps }): the Veilblade's long curved blade held reversed: a moon-edged crescent of
// horn sweeping back along the forearm from a bone grip, its point past the elbow. (Same frame as court_hunt's
// curvedKnife: the tip toward [0, 0.1, -0.21] x ps.) 120 / 60 / 20.
export function twinBlade(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), s = o.ps || 1, B = new Batch(K);
  B.add(sweep(K, [[0, 0, -0.045 * s], [0.002 * s, 0, 0.0], [0, 0, 0.05 * s]], (t) => (0.009 + 0.0025 * Math.sin(t * PI)) * s, { seg: L(lod, 5, 4, 3), steps: L(lod, 3, 2, 1), cap: lod === 0 }), W.bone(), { color: WAR.boneDk });
  const P = (y, z) => [y * s, z * s];
  const out = [P(0.0, -0.04), P(0.03, -0.08), P(0.08, -0.15), P(0.13, -0.24), P(0.15, -0.3), P(0.115, -0.25), P(0.07, -0.18), P(0.03, -0.12), P(-0.01, -0.07)];
  B.add(bladeGeo(K, lod ? out.filter((_, i) => i % 2 === 0) : out, 0.005 * s), W.edge(), {});
  if (lod < 1) { const core = [P(-0.002, -0.05), P(0.022, -0.085), P(0.068, -0.155), P(0.112, -0.235), P(0.1, -0.235), P(0.06, -0.17), P(0.022, -0.115), P(-0.006, -0.07)]; B.add(bladeGeo(K, core, 0.009 * s), W.horn(), { color: 0x1c1814 }); }
  B.flush({ bone: o.bone || 'prop_R', label: LAB('twinBlade') });
}

// ---------------------------------------------------------------- the Veilblade's sabre
// sabre(K, { bone ('prop_R'), ps, team }): (27 Dec, the owner: "one larger curved sword") one long single-edged blade,
// about the length of her leg, held in the right hand in an ordinary grip: the blade along +z from the palm (the
// thumb's way), its edge toward -y (the fingers' side, as a sword's edge lines up with the knuckles) and the whole
// blade curving back toward +y as it goes out, the sabre's sweep. A long grip for a hand and a half, bound in dark
// leather over a bone core with a pommel of bone, a crescent guard of black horn. The blade's body is dark horn with a
// dark fuller; the moonsilver of the cutting edge shows as a broad pale band along the convex side and at the point
// (the one bright line that reads from the game camera), the spine a thin pale line. 300 / 110 / 34.
export const SABRE = { grip: -0.075, blade: 0.05, point: 0.47 };
export function sabre(K, o = {}) {
  const lod = K.lod | 0, W = warMats(K), s = o.ps || 1, B = new Batch(K), bone = o.bone || 'prop_R';
  const z0 = SABRE.blade, z1 = SABRE.point, n = L(lod, 11, 5, 3);
  // the blade's middle line and its width along its length (u 0 at the guard, 1 at the point)
  const mid = (u) => 0.075 * u * u, wid = (u) => 0.036 * (1 - 0.25 * u) * (u > 0.82 ? Math.sqrt(Math.max(0, (1 - u) / 0.18)) : 1) + 0.002;
  const zz = (u) => z0 + (z1 - z0) * u;
  // (the point is clipped toward the spine: the edge sweeps up to meet the back's line near its end)
  const edgeY = (u) => mid(u) - wid(u) * (u > 0.82 ? 0.5 + 0.9 * (u - 0.82) : 0.5), backY = (u) => mid(u) + wid(u) * 0.5;
  const us = Array.from({ length: n + 1 }, (_, i) => i / n);
  const P = (y, z) => [y * s, z * s];
  const outline = [...us.map((u) => P(edgeY(u), zz(u))), ...us.slice(0, -1).reverse().map((u) => P(backY(u), zz(u)))];
  B.add(bladeGeo(K, outline, 0.006 * s), W.edge(), {});
  if (lod < 2) {
    // the dark body: from the back to two fifths of the way to the edge, thicker than the moonsilver so the edge band
    // shows on both faces; its own darker fuller along the middle at LOD 0
    const ub = us.filter((u) => u < 0.9), core = [...ub.map((u) => P(backY(u) - 0.0015, zz(u))), ...ub.slice().reverse().map((u) => P(lerp(backY(u), edgeY(u), 0.6), zz(u)))];
    B.add(bladeGeo(K, core, 0.0105 * s), W.horn(), { color: 0x1a1714 });
    if (lod === 0) {
      const uf = us.filter((u) => u > 0.05 && u < 0.7), ful = [...uf.map((u) => P(backY(u) - wid(u) * 0.18, zz(u))), ...uf.slice().reverse().map((u) => P(backY(u) - wid(u) * 0.42, zz(u)))];
      B.add(bladeGeo(K, ful, 0.0125 * s), W.chitin(), { color: 0x0c0d0c });
      // the guard's crescent and a thorn of bone at the blade's root
      B.add(sweep(K, [[0, -0.034 * s, 0.03 * s], [0, -0.012 * s, 0.045 * s], [0, 0.02 * s, 0.046 * s], [0, 0.04 * s, 0.032 * s]], (t) => (0.007 + 0.004 * Math.sin(t * PI)) * s, { seg: 5, steps: 6, cap: false }), W.chitin(), { color: WAR.chitinHi });
    } else B.add(sweep(K, [[0, -0.03 * s, 0.035 * s], [0, 0.035 * s, 0.035 * s]], 0.009 * s, { seg: 4, steps: 1, cap: false }), W.chitin(), { color: WAR.chitinHi });
  }
  // the grip, bound in leather, ridged by the binding's turns at LOD 0; the bone pommel
  const gz = SABRE.grip * s;
  B.add(sweep(K, [[0, 0, gz], [0, 0.002 * s, 0], [0, 0, 0.042 * s]], (t) => (0.0105 + (lod === 0 ? 0.0012 * Math.abs(Math.sin(t * PI * 7)) : 0)) * s, { seg: L(lod, 6, 3, 3), steps: L(lod, 14, 1, 1), cap: false }), W.leather(), { color: 0x1c1712 });
  if (lod < 2) B.add(sweep(K, [[0, 0, gz], [0, -0.004 * s, gz - 0.02 * s], [0, -0.012 * s, gz - 0.032 * s]], [0.014 * s, 0.004 * s], { seg: L(lod, 6, 4), steps: L(lod, 3, 2), cap: true }), W.bone(), { color: WAR.bone });
  // a tassel of the owner's colour from the pommel (o.team), so the blade's hand shows its side
  if (o.team && lod < 2) B.add(strip(K, [[0, -0.01 * s, gz - 0.03 * s], [0, -0.03 * s, gz - 0.05 * s], [0, -0.05 * s, gz - 0.06 * s]], 0.012 * s, { steps: L(lod, 3, 1), side: [1, 0, 0] }), o.team, {});
  B.flush({ bone, label: LAB('sabre') });
  return { sockets: { point: [0, mid(1) * s, z1 * s], grip: [0, 0, 0] } };
}

// ---------------------------------------------------------------- close-view detail (LOD 0 only, 27 Dec)
// (the owner: "increase the detail on court infantry units in the zoomed in version": the Court's people have a LOD 0
// budget of 7000 (kit.js 'infantry-fine'), drawn only near: the closest zoom and the Codex. These pieces are built at
// LOD 0 alone, so the game camera's levels are untouched.)

// the skin's radius round a limb bone at a fraction t along it (from the fitted LOD 0 mesh: the vertices that bone
// mostly carries, their distance from its line), so a bracer or a cuff fits the arm it is on
export function limbRadius(FG, bone, t) {
  const m = FG.lods[0], bi = m.bones.indexOf(bone); if (bi < 0) return 0.02;
  const P = m.position, J = m.joints, Wt = m.weights, child = { farm_L: 'hand_L', farm_R: 'hand_R', uarm_L: 'farm_L', uarm_R: 'farm_R', shin_L: 'foot_L', shin_R: 'foot_R', thigh_L: 'shin_L', thigh_R: 'shin_R' }[bone];
  // the bone's line from the vertices themselves: their weighted ends along the limb (the mesh's rest pose)
  const pts = [];
  for (let i = 0; i < P.length / 3; i++) for (let k = 0; k < 4; k++) if (J[i * 4 + k] === bi && Wt[i * 4 + k] > 0.75) pts.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
  if (pts.length < 8) return 0.02;
  // the limb's line: the vertices' principal axis (the rest pose may hold the arms out from the body), from the end
  // nearer the body (t 0) to the far end (t 1)
  const n = pts.length, mu = [0, 1, 2].map((k) => pts.reduce((a, p) => a + p[k], 0) / n), C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - mu[i]) * (p[j] - mu[j]);
  let ax = [0, -1, 0]; for (let it = 0; it < 30; it++) { const v = [0, 1, 2].map((i) => C[i][0] * ax[0] + C[i][1] * ax[1] + C[i][2] * ax[2]), l = Math.hypot(...v) || 1; ax = v.map((x) => x / l); }
  // (pointing away from the body's middle: outward or down)
  if (ax[0] * Math.sign(mu[0] || 1) < -0.3 || (Math.abs(ax[0]) < 0.3 && ax[1] > 0)) ax = ax.map((x) => -x);
  const pr = pts.map((p) => (p[0] - mu[0]) * ax[0] + (p[1] - mu[1]) * ax[1] + (p[2] - mu[2]) * ax[2]), lo = Math.min(...pr), hi = Math.max(...pr), at = lo + (hi - lo) * t;
  let band = []; for (let w = 0.08; band.length < 6 && w < 0.4; w += 0.04) band = pts.filter((p, i) => Math.abs(pr[i] - at) < (hi - lo) * w);
  if (band.length < 4) return 0.02;
  const c = [0, 1, 2].map((k) => mu[k] + ax[k] * at);
  const r = Math.max(...band.map((p) => { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], along = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]; return Math.hypot(d[0] - ax[0] * along, d[1] - ax[1] * along, d[2] - ax[2] * along); }));
  return { r, c, ax, child };
}
// bracer(K, FG, { bone ('farm_L'), t0, t1 (along the forearm, 0 the elbow), team }): a hardened-hide bracer laced over
// the forearm: a flared sleeve of dark leather, its edges rolled, a ridge of chitin down its back with three horn
// studs, crossed lacing on the inside. Rigid on the forearm. LOD 0 only. About 260 triangles.
export function bracer(K, FG, o = {}) {
  if ((K.lod | 0) !== 0) return;
  const W = warMats(K), bone = o.bone || 'farm_L', B = new Batch(K), T = K.THREE, t0 = o.t0 ?? 0.38, t1 = o.t1 ?? 0.9;
  const a = limbRadius(FG, bone, t0), b = limbRadius(FG, bone, t1); if (!a.c || !b.c) return;
  // a frame round the forearm: ax along it, dor toward its back (up for an arm held out, outward for one that hangs)
  const sd = bone.endsWith('_L') ? 1 : -1, ax = a.ax, perp = (v) => { const d = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2], w = [v[0] - ax[0] * d, v[1] - ax[1] * d, v[2] - ax[2] * d], l = Math.hypot(...w) || 1; return w.map((x) => x / l); };
  const dor = perp(Math.abs(ax[1]) < 0.7 ? [0, 1, 0] : [sd, 0, 0]), sid = [ax[1] * dor[2] - ax[2] * dor[1], ax[2] * dor[0] - ax[0] * dor[2], ax[0] * dor[1] - ax[1] * dor[0]];
  const ctr = (t) => [lerp(a.c[0], b.c[0], t), lerp(a.c[1], b.c[1], t), lerp(a.c[2], b.c[2], t)], rad = (t) => lerp(a.r, b.r, t);
  const on = (t, q, k) => { const c = ctr(t), r = rad(t) * k; return [c[0] + (dor[0] * Math.cos(q) + sid[0] * Math.sin(q)) * r, c[1] + (dor[1] * Math.cos(q) + sid[1] * Math.sin(q)) * r, c[2] + (dor[2] * Math.cos(q) + sid[2] * Math.sin(q)) * r]; };
  const g = 1.12, n = 10, rows = 4, pos = [], idx = [];
  for (let j = 0; j <= rows; j++) { const t = j / rows; for (let k = 0; k <= n; k++) pos.push(...on(t, k / n * TAU, g * (1 + 0.08 * Math.sin(t * PI)))); }
  for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const i = j * (n + 1) + k; idx.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); }
  const sl = new T.BufferGeometry(); sl.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); sl.setIndex(idx); sl.computeVertexNormals();
  B.add(sl.toNonIndexed(), W.leather(), { color: 0x3a2c20 });
  // the rolled edges
  const qa = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...ax));
  for (const t of [0, 1]) { const tg = new T.TorusGeometry(rad(t) * g * 1.02, 0.0018, 3, n); tg.applyQuaternion(qa); tg.translate(...ctr(t)); B.add(tg, W.leather(), { color: 0x2a2018 }); }
  // the chitin ridge down the back of the forearm and its three studs
  B.add(sweep(K, [on(0.02, 0, g * 1.02), on(0.5, 0, g * 1.12), on(0.98, 0, g * 1.02)], 0.0032, { seg: 4, steps: 4, flat: 0.5, up: dor, cap: false }), W.chitin(), { color: WAR.chitinHi });
  for (let k = 0; k < 3; k++) B.add(new T.SphereGeometry(0.0024, 4, 2), W.bone(), { pos: on(0.2 + k * 0.3, 0, g * 1.2), color: WAR.bone });
  // the lacing: crossed thongs on the inside of the arm
  for (let k = 0; k < 4; k++) { const t = 0.12 + k * 0.25; B.add(sweep(K, [on(t - 0.07, PI - 0.25, g * 1.03), on(t + 0.07, PI + 0.25, g * 1.03)], 0.0011, { seg: 3, steps: 1, cap: false }), W.sinew(), { color: WAR.sinew }); B.add(sweep(K, [on(t - 0.07, PI + 0.25, g * 1.03), on(t + 0.07, PI - 0.25, g * 1.03)], 0.0011, { seg: 3, steps: 1, cap: false }), W.sinew(), { color: WAR.sinew }); }
  B.flush({ bone, label: LAB('bracer'), m: new K.THREE.Matrix4().copy(K.restWorld(bone)).invert() });
}
// cord(K, { bone, pts (model space), r, color, mat }): a braided cord of two strands twisted round each other along a
// path, rigid on a bone (a cape's tie, a lantern's cord, a binding). LOD 0 only. About 60 triangles per turn.
export function cord(K, o = {}) {
  if ((K.lod | 0) !== 0) return;
  const W = warMats(K), T = K.THREE, B = new Batch(K), r = o.r || 0.0022, path = new T.CatmullRomCurve3(o.pts.map((p) => new T.Vector3(...p)));
  const len = path.getLength(), turns = Math.max(2, Math.round(len / (r * 10))), N = turns * 5;
  for (const ph of [0, PI]) {
    const pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N, p = path.getPointAt(t), tg = path.getTangentAt(t), up = Math.abs(tg.y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), nx = new T.Vector3().crossVectors(tg, up).normalize(), ny = new T.Vector3().crossVectors(nx, tg), q = ph + t * turns * TAU;
      pts.push(p.clone().addScaledVector(nx, Math.cos(q) * r * 0.55).addScaledVector(ny, Math.sin(q) * r * 0.55)); }
    B.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), N, r * 0.6, 3, false), o.mat || W.sinew(), { color: o.color ?? WAR.sinew });
  }
  B.flush({ bone: o.bone || 'chest', label: LAB('cord'), m: new K.THREE.Matrix4().copy(K.restWorld(o.bone || 'chest')).invert() });
}
// inlay(K, { bone, z0, z1, y (z => y: the line's height in the blade's plane), w, ps }): a vine engraved into a blade
// and filled with pale moonsilver, both faces: a wavy line along the blade with small leaves off it. In the prop's
// frame (the blade in the y-z plane, its faces toward +-x). LOD 0 only.
export function inlay(K, o = {}) {
  if ((K.lod | 0) !== 0) return;
  const W = warMats(K), B = new Batch(K), s = o.ps || 1, n = 18, th = o.thick ?? 0.0066;
  for (const sx of [1, -1]) {
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(o.z0, o.z1, t); pts.push([sx * th * s, (o.y(z) + 0.004 * Math.sin(t * 18)) * s, z * s]); }
    B.add(strip(K, pts, (o.w || 0.0022) * s, { steps: n, side: [0, 1, 0] }), W.edge(), {});
    for (let i = 2; i < n - 1; i += 3) { const p = pts[i], d = i % 2 ? 1 : -1; B.add(strip(K, [p, [p[0], p[1] + d * 0.007 * s, p[2] + 0.006 * s]], (o.w || 0.0022) * s * 1.4, { steps: 1, side: [0, 1, 0] }), W.edge(), {}); }
  }
  B.flush({ bone: o.bone || 'prop_R', label: LAB('inlay') });
}
