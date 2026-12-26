// The Lanternshroom (Verdant Court supply, size 2): one huge mushroom with a house in its stem. A real
// parasol's form scaled up: a pale fibrous stem swollen at the foot, a frilled ring (the torn veil) half way up, a low
// dome of a cap, pale fibrous flesh under a skin of the owner's colour torn into scales (a parasol's) round a solid boss,
// a few pale warts left of the veil, and radiating gills underneath that glow softly and warm at night and light the ground a little. The Sprigs it houses live in the stem: a
// round door at the foot (a flap of hide dyed in the owner's colour on a withy rod) in a carved frame with a stepping
// stone, two round lit windows, a team sash tied round the stem above the ring; seed lanterns hang from the cap's rim
// on cords, toadstools and moss crowd its foot, and it stands on frayed ground with stepping stones to the door.
//
// Bones: the yard, the growth cocoon's two (B0's shared growth form), the stem, the ring, the house (door, windows,
// sash) and the cap; the lanterns hang from a bone of the cap, each on its own swing; the sash's two ends are cloth.
// Clips: idle (the lanterns swing, the sash ends stir, the cap breathes) and build (construction, phase = progress:
// 0-50% the cocoon of woven roots rises over the spreading plot; 50-100% it sinks while the mushroom comes up as a
// real one does: the foot swells, the stem rises with the cap folded tight on top like a button, the cap opens
// outward and tears its veil into the ring, then the door, windows, sash and last the lanterns and toadstools).
// Damage by health (variants by damage range, B0's buckets): 80% warts drop, 60% the cap's margin tears and droops
// in wedges and cracks run up the stem bleeding light, 40% the gills dim, 20% the whole cap sags to one side.
import * as C from '../parts/court.js';

const D = (lo, hi = 1) => ({ damage: [lo, hi] });
export const meta = {
  id: 'lanternshroom', name: 'Lanternshroom', kind: 'building', faction: 'court', class: 'building-small', size: 2,
  radius: 0.85, height: 1.3,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  // the damage stages (B0: 80 / 60 / 40 / 20% health); b40 and b60 are bands that end where the cap sags (d80),
  // so a part can show in one stage and not the next
  variants: [Object.assign({ name: 'd20' }, D(0.2)), Object.assign({ name: 'd40' }, D(0.4)), Object.assign({ name: 'd60' }, D(0.6)), Object.assign({ name: 'd80' }, D(0.8)),
    Object.assign({ name: 'b40' }, D(0.4, 0.7999)), Object.assign({ name: 'b60' }, D(0.6, 0.7999))],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
// the stem's radius by height (a lathe): swollen foot, slim neck, a flare into the cap
const SPROF = [[0, 0.355], [0.05, 0.37], [0.14, 0.34], [0.28, 0.295], [0.45, 0.275], [0.7, 0.262], [0.95, 0.255], [1.06, 0.27], [1.12, 0.31]];
const stemR = (y) => { for (let i = 1; i < SPROF.length; i++) if (y <= SPROF[i][0]) { const [y0, r0] = SPROF[i - 1], [y1, r1] = SPROF[i]; return lerp(r0, r1, smooth((y - y0) / (y1 - y0))); } return SPROF[SPROF.length - 1][1]; };
const CAPY = 1.1, CAPR = 0.8, CAPH = 0.2;                // the cap's margin height and radius, its crown above the margin
// the cap's upper surface over the margin, by radius (a low parasol dome with a slight boss)
const capTop = (r) => CAPH * Math.pow(Math.max(0, 1 - Math.pow(r / CAPR, 2.2)), 0.62) + 0.015 * Math.exp(-((r / 0.16) ** 2));
const DOOR = { w: 0.15, y0: 0.03, ys: 0.26, top: 0.48, z: 0.262 };
const archPts = (n, inset = 0) => { const p = []; const w = DOOR.w - inset, ys = DOOR.ys, h = DOOR.top - inset - ys;
  p.push([-w, DOOR.y0]); for (let i = 0; i <= n; i++) { const a = PI - i / n * PI; p.push([Math.cos(a) * w, ys + Math.sin(a) * h]); } p.push([w, DOOR.y0]); return p; };
const WINS = [[0.72, 0.8], [-0.62, 0.96]];                 // round windows: angle round the stem (0 = front), height
const SASH = 0.71, KNOT = -0.95;                           // the sash's height and the angle of its knot
const LANT = 6;

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(7);
  const n3 = C.noise3(11);
  // ---- bones (the same at every LOD)
  K.bone('yard');
  K.bone('stem');
  K.bone('ring', { parent: 'stem', pos: [0, 0.55, 0] });
  K.bone('house', { parent: 'stem' });
  K.bone('cap', { pos: [0, CAPY, 0] });
  K.bone('lamps', { parent: 'cap' });
  K.bone('toads');
  const team = 0xc0392b;

  // ---- the yard and the growth form
  C.yard(K, { bone: 'yard', lightsBone: 'toads', size: 1.9, lights: 0, door: [0, 0.42], seed: 5, lod });
  C.groundPatch(K, { bone: 'yard', r: [0.92, 0.88], color: 0x7a6c52, seed: 7, lod });
  C.groundTrail(K, { bone: 'yard', path: [[0, 0.3], [0.03, 0.6], [-0.02, 0.92]], w: (t) => 0.24 - 0.06 * t, color: 0x86745a, seed: 8, lod });
  // (the growth form is seen at the game camera, so its close detail is LOD 1's)
  const growth = C.growthCocoon(K, { w: 1.25, d: 1.25, h: 0.8, roots: L(8, 5, 0), seed: 9, lod: Math.min(2, lod + 1) }).growth;

  // ---- the stem: a lathe with fine vertical fibres, the door's hollow pressed flat into its front
  const stemPale = C.col(K, 0xe6dcc6), stemShade = C.col(K, 0xb8aa8c), stemWarm = C.col(K, 0xd8c8a4);
  {
    const seg = L(34, 18, 8), rows = L(18, 9, 5), pos = [], uv = [], idx = [];
    for (let j = 0; j <= rows; j++) {
      const y = SPROF[SPROF.length - 1][0] * j / rows;
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * TAU;
        let r = stemR(y) * (1 + (lod < 2 ? 0.005 * Math.sin(a * 41 + C.fbm3(n3, a * 2, y * 3, 0, 2) * 6) + 0.02 * (C.fbm3(n3, Math.cos(a) * 2, y * 1.5, Math.sin(a) * 2, 3) - 0.5) : 0));
        // the door's hollow: inside its outline the surface lies flat on the plane z = DOOR.z
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (z > 0) {
          const ax = Math.abs(x), inW = smooth((DOOR.w + 0.02 - ax) / 0.03), ay = y <= DOOR.ys ? 1 : smooth(((DOOR.top + 0.02 - DOOR.ys) * Math.sqrt(Math.max(0, 1 - (ax / (DOOR.w + 0.02)) ** 2)) - (y - DOOR.ys)) / 0.03);
          const k = inW * ay * smooth((y + 0.02) / 0.03);
          if (k > 0) r = lerp(r, Math.min(r, DOOR.z / Math.max(0.2, Math.cos(a))), k);
        }
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(i / seg * 5, y * 1.5);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    C.paintVC(K, g, (x, y, z) => { const n = C.fbm3(n3, x * 6, y * 2, z * 6, 3); let c = C.mixc(stemShade, stemPale, smooth(y / 0.35) * 0.7 + n * 0.4); c = C.mixc(c, stemWarm, smooth((0.12 - y) / 0.12) * 0.6); return C.mixc(c, C.col(K, 0x8a7a5a), smooth((0.05 - y) / 0.05) * 0.5); });
    K.mesh(g, K.M.custom({ name: 'shroom.stem', layer: C.lay(K, 'grain'), bump: 0.7, rough: 0.8, rep: [1, 1] }), { bone: 'stem', label: 'stem' });
  }
  // the ring: the veil torn from the cap's margin, a frilled skirt hanging from the stem
  {
    const seg = L(32, 14, 8), rows = L(4, 2, 1), pos = [], idx = [];
    for (let j = 0; j <= rows; j++) { const t = j / rows; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, fr = 1 + 0.06 * t * Math.sin(a * 13) + 0.04 * t * Math.sin(a * 7 + 1); const r = lerp(stemR(0.55) - 0.01, 0.37, Math.sqrt(t)) * fr; pos.push(Math.sin(a) * r, -0.1 * t * t - 0.012 * t * Math.sin(a * 13 + 0.5), Math.cos(a) * r); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    C.paintVC(K, g, (x, y) => C.mixc(C.col(K, 0xd8ccb4), C.col(K, 0x9a8a6c), smooth(-y / 0.1) * 0.7));
    K.mesh(g, K.M.custom({ name: 'shroom.ring', rough: 0.85, side: 'double', layer: 'rough', bump: 0.4 }), { bone: 'ring', label: 'ring' });
  }

  // ---- the house in the stem: door, frame, step, windows, sash
  const H = new C.Batch(K), wood = M.wood([1, 2]), oak = C.col(K, 0x7a5a3c), dark = C.col(K, 0x4a3424);
  {
    // the door: a flap of hide dyed in the owner's colour, hung from a withy rod in the arch, its foot curled back
    const sh = new T.Shape(archPts(L(14, 8, 4)).map(([x, y]) => new T.Vector2(x, y)));
    const dg = new T.ShapeGeometry(sh, 4), DP = dg.attributes.position;
    for (let k = 0; k < DP.count; k++) { const x = DP.getX(k), y = DP.getY(k); DP.setZ(k, 0.006 * Math.sin(x * 70) + 0.03 * Math.pow(Math.max(0, 0.12 - y) / 0.12, 2) + (x > 0.06 ? (x - 0.06) * 0.25 : 0)); }
    dg.computeVertexNormals();
    H.add(dg, K.M.custom({ name: 'shroom.flap', layer: C.lay(K, 'leather'), emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.1, team: 0.7, bump: 1, rough: 0.85, side: 'double' }), { pos: [0, 0, DOOR.z - 0.01], color: (x, y) => C.col(K, 0xb08a64).multiplyScalar(0.75 + 0.3 * C.fbm3(n3, x * 30, y * 30, 1, 2)) });
    if (lod < 2) H.add(C.sweep(K, [[-DOOR.w - 0.02, DOOR.ys + 0.02, DOOR.z + 0.004], [DOOR.w + 0.02, DOOR.ys + 0.02, DOOR.z + 0.004]], 0.008, { seg: 4, steps: 1 }), M.bark('yew', [1, 2]), { color: C.col(K, C.CPAL.withy) });
    // the carved frame: a rounded moulding round the arch, standing out of the stem, with a keystone of moonstone
    const fr = archPts(L(16, 8, 4)).map(([x, y]) => [x * 1.08, y + 0.004, DOOR.z + 0.022 + 0.04 * (1 - Math.cos(Math.asin(clamp(x * 1.08 / 0.3))))]);
    H.add(C.sweep(K, fr, 0.022, { seg: L(6, 4, 3), steps: L(26, 10, 5), rough: L(0.1, 0, 0), noise: 3, tension: 0.2 }), wood, { color: C.col(K, 0x8c6a44) });
    H.add(new T.DodecahedronGeometry(0.03, 0), wood, { pos: [0, DOOR.top + 0.03, DOOR.z + 0.05], scale: [0.9, 1.1, 0.6], color: C.col(K, 0x6a4a30) });
    // gilt vine on the frame (close zoom)
    if (lod === 0) { const vp = []; for (let i = 0; i <= 24; i++) { const t = i / 24, p = fr[Math.min(fr.length - 1, Math.round(t * (fr.length - 1)))]; vp.push([p[0] + Math.sin(t * 30) * 0.008, p[1] + Math.cos(t * 30) * 0.008, p[2] + 0.018]); } H.add(C.sweep(K, vp, 0.003, { seg: 3, steps: 36, cap: false }), M.gold(), {}); }
    // windows: a round deep sill, a withy frame cross, lit glass
    for (const [a, y] of WINS) {
      const r = stemR(y), pz = r - 0.004, ry = a, cs = Math.cos(a), sn = Math.sin(a), q = [sn * pz, y, cs * pz];
      H.add(new T.CircleGeometry(0.05, L(16, 10, 6)), K.M.lamp(0xffc477, 0.06, 1.8), { pos: [sn * (pz - 0.012), y, cs * (pz - 0.012)], rot: [0, ry, 0] });
      if (lod < 2) H.add(new T.TorusGeometry(0.055, 0.013, L(5, 3, 3), L(14, 8, 6)), wood, { pos: q, rot: [0, ry, 0], color: C.col(K, 0x8c6a44) });
      if (lod < 2) { H.add(new T.BoxGeometry(0.1, 0.006, 0.006), wood, { pos: [sn * (pz - 0.008), y, cs * (pz - 0.008)], rot: [0, ry, 0], color: dark }); H.add(new T.BoxGeometry(0.006, 0.1, 0.006), wood, { pos: [sn * (pz - 0.008), y, cs * (pz - 0.008)], rot: [0, ry, 0], color: dark }); }
      K.light({ bone: 'house', pos: [sn * (r + 0.03), y, cs * (r + 0.03)], color: 0xffc477, size: 0.22, day: 0, night: 0.6 });
    }
    // the step: a flat stone before the door
    C.fieldstone(K, { bone: 'house', pos: [0, 0, 0.42], size: [0.14, 0.03, 0.08], sink: 0.4, moss: 0.4, seed: 21, lod });
    // the sash: a band of team cloth round the stem, its knot at the front left, two ends hanging
    const band = new T.CylinderGeometry(stemR(SASH) + 0.012, stemR(SASH - 0.04) + 0.014, 0.07, L(36, 16, 10), 1, true);
    H.add(band, M.dye('cloth', [6, 1]), { pos: [0, SASH, 0], color: (x, y, z) => C.col(K, 0xffffff).multiplyScalar(0.85 + 0.15 * Math.sin(Math.atan2(x, z) * 9)) });
    const ka = KNOT, kr = stemR(SASH) + 0.03, kp = [Math.sin(ka) * kr, SASH, Math.cos(ka) * kr];
    H.add(new T.SphereGeometry(0.035, L(10, 6, 4), L(8, 4, 3)), M.dye('cloth', [2, 2]), { pos: kp, scale: [1, 0.8, 0.7], rot: [0, ka, 0] });
    if (lod < 2) for (const sd of [-1, 1]) H.add(new T.SphereGeometry(0.03, 8, 5), M.dye('cloth', [2, 2]), { pos: [kp[0] + Math.cos(ka) * sd * 0.04, SASH + 0.005, kp[2] - Math.sin(ka) * sd * 0.04], scale: [1.3, 0.7, 0.5], rot: [0, ka, sd * 0.4] });
    H.flush({ bone: 'house', label: 'house' });
  }
  const tails = [-1, 1].map((sd) => C.ribbon(K, { bone: 'house', pos: [Math.sin(KNOT + sd * 0.08) * (stemR(SASH) + 0.035), SASH - 0.02, Math.cos(KNOT + sd * 0.08) * (stemR(SASH) + 0.035)], rot: [0, KNOT, 0], length: sd > 0 ? 0.14 : 0.11, width: 0.035, twist: 0.6, lod }).cloth);

  // ---- the cap
  // a grid over the profile from the crown to the margin, round the in-rolled lip and back under to the stem. uv: u round
  // (0..1), v the distance from the crown over the margin (0 at the crown); the cap's layer paints the owner's
  // colour over the middle half, then dark, then indigo at the margin.
  // The cap's skin is a parasol's: a solid dark boss at the crown, and round it the skin torn by the cap's growth into
  // scales, close at the crown and scattered toward the margin, over pale fibrous flesh; the margin buff with fine
  // radial striae (the layer repeats six times round the cap). The owner's colour is the skin itself (the boss and the scales), so it shows as a broken mass of
  // the colour densest in the middle and fading out, not as painted rings (concentric bands read as an archery target).
  const capL = K.layer('lanternshroom.cap8', {
    albedo: (c, S) => capPaint(c, S, 'albedo'), team: (c, S) => capPaint(c, S, 'team'), height: (c, S) => capPaint(c, S, 'height'),
  });
  const capM = K.M.custom({ name: 'shroom.cap2', layer: capL, team: 1, bump: 1.4, rough: 0.7 });
  const PROF = [];
  { const nt = L(10, 5, 3); for (let i = 0; i <= nt; i++) { const r = CAPR * Math.pow(i / nt, 0.85); PROF.push([r, capTop(r)]); }
    PROF.push([CAPR + 0.018, -0.012], [CAPR + 0.005, -0.04], [CAPR - 0.03, -0.035]);
    if (lod < 2) PROF.push([0.58, -0.012]); PROF.push([0.31, 0.02]); }
  let vlen = 0; const VS = PROF.map((p, i) => (vlen += i ? Math.hypot(p[0] - PROF[i - 1][0], p[1] - PROF[i - 1][1]) : 0));
  const vMax = VS[PROF.length - 4] + 0.05;   // the margin's rim at v 0.93 of the layer
  // a part of the cap: rows i0..i1 of the profile, angles a0..a1; droop (radians) bends the part down beyond rd
  const capPart = (i0, i1, a0, a1, segs, o = {}) => {
    const pos = [], uv = [], idx = [], W = segs + 1;
    for (let j = i0; j <= i1; j++) for (let k = 0; k <= segs; k++) {
      const a = lerp(a0, a1, k / segs), [r0, y0] = PROF[j];
      let r = r0 * (1 + (lod < 2 ? 0.01 * Math.sin(a * 23) : 0)), y = y0;
      if (o.tear && j >= i1 - 4) { const tk = 1 - Math.abs(k / segs - 0.5) * 2; r *= 1 - 0.12 * Math.pow(tk, 0.5) * smooth((r0 - 0.55) / 0.2); }   // a ragged notch
      if (o.droop && r > o.rd) { const d = r - o.rd, ang = o.droop * d / (CAPR - o.rd); y -= Math.sin(ang) * d; r = o.rd + Math.cos(ang) * d; }
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(a / TAU * 6, Math.min(1, VS[j] / vMax * 0.93));
    }
    for (let j = 0; j < i1 - i0; j++) for (let k = 0; k < segs; k++) { const a = j * W + k, b = a + W; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    C.paintVC(K, g, (x, y, z) => C.col(K, 0xffffff).multiplyScalar(0.9 + 0.2 * C.fbm3(n3, x * 5, y * 5, z * 5, 2)));
    return g;
  };
  const NI = PROF.length - 1, IM = PROF.findIndex(([r]) => r > 0.42), NW = 12, wseg = L(4, 2, 1);
  const capB = (bit, unless) => ({ bone: 'cap', label: 'cap', variant: bit, unless });
  // the crown (rows to r 0.42), whole until the cap sags
  K.mesh(capPart(0, IM, 0, TAU, NW * wseg), capM, capB(undefined, 'd80'));
  // the margin in twelve wedges; three of them tear and droop from 60% health (b40), the rest go when the cap sags
  const TORN = [1, 5, 8];
  for (let w = 0; w < NW; w++) {
    const a0 = w / NW * TAU, a1 = (w + 1) / NW * TAU;
    K.mesh(capPart(IM, NI, a0, a1, wseg), capM, capB(undefined, TORN.includes(w) ? 'd40' : 'd80'));
    if (TORN.includes(w)) K.mesh(capPart(IM, NI, a0 + 0.02, a1 - 0.02, wseg, { tear: true, droop: 0.4, rd: 0.48 }), capM, capB('b40'));
  }
  // at 20% health the whole cap sags to one side: a second, torn and drooping cap (dim gills under it)
  {
    // (it leans toward the torn side, the margin there hanging lower than the rest)
    const sag = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.12, 0, -0.3)).setPosition(-0.03, -0.06, 0.02);
    const g = capPart(0, lod ? NI - 3 : NI, 0, TAU, L(36, 18, 10), { droop: 0.3, rd: 0.5 });
    { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z); if (r > 0.5 && x > 0) P.setY(i, P.getY(i) - smooth(x / 0.8) * (r - 0.5) * 0.5 * (1 + 0.5 * Math.sin(Math.atan2(z, x) * 5))); } g.computeVertexNormals(); }
    g.applyMatrix4(sag); K.mesh(g, capM, capB('d80'));
  }
  // warts: pale, faintly glowing scales of the torn universal veil; half drop off at 80% health
  {
    // (few, and the flesh's buff by day: thirty pale dots over the cap read as a toadstool from a picture book)
    const wm = M.glow(0xd8fff4, 0, 0.35, { color: 0xd4c6a8, rough: 0.8 }), nw = L(12, 6, 0);
    const WB = [new C.Batch(K), new C.Batch(K)];
    for (let i = 0; i < nw; i++) {
      const r = CAPR * Math.sqrt(0.02 + C.hash(i, 3) * 0.78), a = C.hash(i, 4) * TAU, s = 0.018 + C.hash(i, 5) * 0.022 * (1 - r / CAPR * 0.5);
      const y = capTop(r) + 0.003, sl = Math.atan2(capTop(r - 0.01) - capTop(r + 0.01), 0.02);
      WB[i % 2].add(new T.IcosahedronGeometry(s, 0), wm, { pos: [Math.sin(a) * r, y, Math.cos(a) * r], rot: [0, a, 0], scale: [1, 0.45, 1] });
    }
    WB[0].flush({ bone: 'cap', label: 'warts', unless: 'd20' });
    WB[1].flush({ bone: 'cap', label: 'warts', unless: 'd80' });
  }
  // gills: thin radial blades under the cap (LOD 0), a ribbed cone (LOD 1), a disc (LOD 2); bright until 40% health
  {
    const gb = M.glow(0xf0e0b0, 0, 0.55, { color: 0xc8b898, side: 'double', rough: 0.7 }), gdim = M.glow(0xc0a880, 0, 0.12, { color: 0x8a7a60, side: 'double', rough: 0.8 });
    const mk = (blades) => {
      if (blades) {
        const pos = [], idx = [], nG = 40;
        for (let i = 0; i < nG; i++) {
          const a = i / nG * TAU + (i % 2) * 0.02, short = i % 2 ? 0.2 : 0, b = pos.length / 3, n = 5;
          for (let j = 0; j <= n; j++) { const t = j / n, r = lerp(0.3 + short, CAPR - 0.035, t), top = lerp(0.02, -0.03, smooth(t)), depth = 0.055 * Math.sin(PI * Math.min(1, t * 1.15)) + 0.004; pos.push(Math.sin(a) * r, top, Math.cos(a) * r, Math.sin(a) * r, top - depth, Math.cos(a) * r); }
          for (let j = 0; j < n; j++) { const q = b + j * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        C.paintVC(K, g, (x, y) => C.col(K, 0xffffff).multiplyScalar(0.7 + 0.3 * smooth(-y / 0.05)));
        return g;
      }
      const g = new T.CylinderGeometry(CAPR - 0.04, 0.3, 0.05, L(24, 24, 8), 1, true), P = g.attributes.position;
      for (let k = 0; k < P.count; k++) { const x = P.getX(k), z = P.getZ(k), y = P.getY(k), an = Math.atan2(z, x); if (y < 0 && lod === 1) P.setY(k, y - 0.012 * (Math.round(an / TAU * 48) % 2)); }
      g.translate(0, -0.005, 0); g.computeVertexNormals(); return g;
    };
    K.mesh(mk(lod === 0), gb, { bone: 'cap', label: 'gills', unless: 'd60' });
    K.mesh(mk(false), gdim, { bone: 'cap', label: 'gills', variant: 'b60' });
  }
  // the rim of the gills shows from above as a thin glowing edge under the margin
  if (lod < 2) K.mesh(new T.TorusGeometry(CAPR - 0.03, 0.012, 3, L(48, 16)).rotateX(PI / 2).translate(0, -0.035, 0), M.glow(0xf0e0b0, 0, 0.45, { color: 0xb8a888 }), { bone: 'cap', label: 'gills', unless: 'd40' });
  // the gills' soft light at night: a pale warm glow under the cap and a little of it on the ground round the foot
  K.light({ bone: 'cap', pos: [0, -0.08, 0], color: 0xf0dcb0, size: 1.0, day: 0, night: 0.35 });
  K.light({ bone: 'cap', pos: [0, -0.25, 0], color: 0xf0dcb0, size: 0, range: 1.4, day: 0, night: 0.9, real: true });

  // ---- lanterns on cords from the rim (each on its own swing)
  const lamps = [];
  for (let i = 0; i < LANT; i++) {
    const a = (i + 0.5) / LANT * TAU + 0.2, r = CAPR - 0.07;
    lamps.push(C.lantern(K, { bone: 'lamps', pos: [Math.sin(a) * r, -0.04, Math.cos(a) * r], kind: 'amber', size: 0.03, cord: 0.1 + C.hash(i, 9) * 0.06, seed: 40 + i, lod: L(1, 2, 2) }).bones.swing);
  }
  // ---- toadstools and moss round the foot
  const TS = [[0.3, 0.32, 3], [-0.38, 0.18, 2], [0.36, -0.3, 2]];
  TS.forEach(([x, z, c], i) => { if (lod === 2) return; if (lod === 1 && i > 0) return; C.toadstool(K, { bone: 'toads', pos: [x, 0, z], count: c, height: 0.1 + C.hash(i, 2) * 0.06, glow: 0x5a4a34, seed: 60 + i, rot: [0, i, 0], lod }); });
  if (lod < 1) for (const [x, z, r] of [[0.32, 0.12, 0.12], [-0.3, -0.12, 0.1]]) C.mossCushion(K, { bone: 'toads', pos: [x, 0, z], r, seed: (x * 100) | 0, lod });

  // ---- damage on the stem: cracks bleeding light up the stem (60% health), fallen warts at its foot (80%)
  {
    const cm = M.glow(0x6ff0ff, 0.5, 2.4, { color: 0x203034 }), CB = new C.Batch(K);
    for (const [a0, y0, l] of lod === 2 ? [] : [[2.2, 0.15, 0.55], [-2.0, 0.35, 0.45], [1.3, 0.62, 0.3]]) {
      const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6, y = y0 + t * l, a = a0 + Math.sin(t * 9 + a0) * 0.05, r = stemR(y) + 0.002; pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); }
      CB.add(C.sweep(K, pts, (t) => 0.008 * Math.sin(PI * t) + 0.002, { seg: 3, steps: L(10, 5, 3), flat: 0.6, cap: false }), cm, {});
    }
    CB.flush({ bone: 'stem', label: 'damage', variant: 'd40' });
    const FB = new C.Batch(K), wm = M.glow(0xd8fff4, 0.02, 0.3, { color: 0xd6cebe, rough: 0.8 });
    for (let i = 0; i < L(8, 4, 0); i++) { const a = C.hash(i, 31) * TAU, r = 0.45 + C.hash(i, 32) * 0.3; FB.add(new T.IcosahedronGeometry(0.025, 0), wm, { pos: [Math.sin(a) * r, 0.01, Math.cos(a) * r], scale: [1, 0.5, 1] }); }
    FB.flush({ bone: 'yard', label: 'damage', variant: 'd20' });
  }
  K.socket('door', { bone: 'house', pos: [0, 0, 0.36] });
  return { data: { growth, tails, lamps } };
}

// ---------------------------------------------------------------- the motion
// idle (8 s): every motion a whole number of cycles. build: phase = construction progress (see the header).
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => smooth((k - a) / (b - a)), tiny = 0.001;
    // the plot spreads, the cocoon rises and peels open (the shared growth form, growthPose) while the mushroom comes up
    // through it in the time growthTime keeps
    C.growthPose(P, d.growth, phase);
    B.yard.scale.set(Math.max(tiny, s(0, 0.18)), 1, Math.max(tiny, s(0, 0.18)));
    // the foot swells, then the stem rises with the cap folded on it like a button
    const foot = s(0.5, 0.6), rise = s(0.56, 0.78), sy = Math.max(tiny, lerp(0.12, 1, rise) * foot);
    B.stem.scale.set(Math.max(tiny, foot * lerp(0.8, 1, rise)), sy, Math.max(tiny, foot * lerp(0.8, 1, rise)));
    const open = s(0.78, 0.9), bud = Math.max(tiny, s(0.53, 0.65));
    B.cap.position.y = CAPY * sy + lerp(0.05, 0, open);
    B.cap.scale.set(bud * lerp(0.36, 1, open), bud * lerp(1.7, 1, open), bud * lerp(0.36, 1, open));
    B.ring.scale.setScalar(Math.max(tiny, s(0.82, 0.88)));
    B.house.scale.setScalar(Math.max(tiny, s(0.86, 0.94)));
    B.lamps.scale.setScalar(Math.max(tiny, s(0.92, 1)));
    B.toads.scale.setScalar(Math.max(tiny, s(0.9, 1)));
    return;
  }
  // idle: the growth form is gone; the cap breathes, the lanterns swing, the sash's ends stir
  B[d.growth.cocoon].scale.setScalar(0.001); B[d.growth.roots].scale.setScalar(0.001);
  const br = 1 + 0.006 * Math.sin(w * 2);
  B.cap.scale.set(br, 1 + 0.004 * Math.sin(w * 2 + 0.5), br);
  d.lamps.forEach((b, i) => { B[b].rotation.set(0.06 * Math.sin(w * 3 + i * 1.7), 0, 0.05 * Math.sin(w * 2 + i * 2.3)); });
  for (const t of d.tails) C.clothPose(P, t, phase, 0.3);
}

// the cap's layer (u round, v from the crown, the canvas's bottom row v = 0; the flesh a warm buff, not white: on a
// near-white flesh the owner's scales read as the pattern of a china plate): see the cap in build(). Scales are drawn
// narrower in u near the crown, where a round of the cap is short, so they keep their shape on the dome.
function capPaint(c, S, mode) {
  const A = mode === 'albedo', Tm = mode === 'team', Hm = mode === 'height', R = C.rng(11);
  const Y = (v) => S * (1 - v);
  if (A) { const g = c.createLinearGradient(0, S, 0, 0); g.addColorStop(0, '#a89c8e'); g.addColorStop(0.1, '#b0a494'); g.addColorStop(0.16, '#a08660'); g.addColorStop(0.6, '#ad946c'); g.addColorStop(0.86, '#b39a72'); g.addColorStop(0.92, '#9c845e'); g.addColorStop(1, '#907854'); c.fillStyle = g; }
  else c.fillStyle = Hm ? '#606060' : '#000';
  c.fillRect(0, 0, S, S);
  // fibres: fine radial lines over the flesh, and the margin's striae
  // (their own random stream: the scales below must fall in the same places on every page of the layer)
  if (!Tm) { const F = C.rng(12); for (let i = 0; i < 1100; i++) { const x = F() * S, v0 = 0.1 + F() * 0.9, l = (0.03 + F() * 0.08) * S; c.strokeStyle = A ? `rgba(70,50,30,${0.04 + F() * 0.07})` : `rgba(0,0,0,${0.1 + F() * 0.1})`; c.lineWidth = 1 + F(); c.beginPath(); c.moveTo(x, Y(v0)); c.lineTo(x + (F() - 0.5) * 3, Y(v0) + l); c.stroke(); } }
  // the boss: solid skin over the crown, its edge torn into points
  const skin = (alpha) => (A ? `rgba(208,200,188,${alpha})` : Tm ? `rgba(255,255,255,${alpha})` : `rgba(235,235,235,${alpha})`);
  c.fillStyle = skin(1); c.beginPath(); c.moveTo(0, S);
  for (let i = 0; i <= 40; i++) { const x = i / 40 * S, v = 0.13 + (i % 2 ? 0.04 : 0) + 0.02 * R(); c.lineTo(x, Y(v)); }
  c.lineTo(S, S); c.closePath(); c.fill();
  // the scales: irregular flakes, each a little darker at its free (outer) edge, fewer and smaller toward the margin
  // (in loose rows round the boss, as the skin tears when the cap spreads: broad shingles near the crown, small flecks
  // toward the margin, and fewer)
  for (let row = 0; row < 11; row++) {
    const v0 = 0.165 + row * 0.057, keep = 1 - row / 11, nr = Math.round(2 + row * 1.6);
    for (let q = 0; q < nr; q++) {
    if (R() > 0.35 + 0.65 * keep) { R(); R(); R(); continue; }
    const v = v0 + (R() - 0.5) * 0.025, u = (q + 0.5 + (R() - 0.5) * 0.5) / nr;
    const dv = (0.03 + 0.016 * R()) * (0.55 + 0.45 * keep), du = Math.min(0.75 / nr, dv * 2.2 * 6 / (2 * Math.PI * Math.max(v, 0.12))), n = 8;   // (the cap's u goes six times round)
    for (const w of [0, -1, 1]) {
      const cx = (u + w) * S, cy = Y(v);
      if (cx < -du * S * 2 || cx > S + du * S * 2) { for (let k = 0; k < n + 2; k++) R(); continue; }
      c.fillStyle = skin(0.85 + 0.15 * R()); c.beginPath();
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, r = 0.7 + 0.5 * R(); c.lineTo(cx + Math.cos(a) * du * S * r, cy - Math.sin(a) * dv * S * r * (Math.sin(a) > 0 ? 1.2 : 0.8)); }
      c.closePath(); c.fill();
      const e = R(); if (A) { c.fillStyle = `rgba(60,44,30,${0.25 + 0.15 * e})`; c.fillRect(cx - du * S * 0.6, cy - dv * S * 1.0, du * S * 1.2, dv * S * 0.25); }
    }
    }
  }
}
