// A designed head and face for the painted-skin figures (skin_figure.js): the form first, then paint that follows it.
// (30 Dec, the owner: "you seem to have a lot of trouble building faces, the archer and surgeon don't look good.
// research how you can do better and try to make a more believable design".)
//
// What was wrong before: the head was the sculpt's field sampled by 20 x 10 corners and smoothed, so there was no
// brow, no socket, no bridge to the nose, no lips, no chin and no turn from the jaw to the neck for the light to
// find, and every feature was a drawing on an egg. What the references agree on (Asaro's planes of the head, Loomis's
// proportions, the hand-painted game and miniature painters' practice):
//   * a likeness is carried by a few planes and their breaks: the brow's shelf over the socket, the nose as a wedge
//     with a bridge, a ball and wings and its own underside, the barrel of the mouth, the chin's box, the cheekbone
//     with the plane falling away under it, the jaw's edge and the step back from the chin to the neck;
//   * proportions: the eyes at half the head's height, one eye's width between them, the hairline, brow, nose base
//     and chin in thirds, the mouth's line a third of the way from the nose to the chin, the nose as wide as the gap
//     between the eyes, the ear from the brow to the nose base. A round, low face with big eyes and no cheekbone or
//     jaw reads as a child or a doll; an adult's has length below the eyes and breaks at the cheekbone and jaw;
//   * paint in grouped values and with restraint: the brow the strongest dark, one dark line for the upper lashes
//     and none round the eye, the white of the eye a grey that is never white, an iris large enough to touch both
//     lids, lips only a little redder and darker than the skin with the upper darker than the lower and the line
//     between them the darkest thing in the mouth, a small shadow under the nose that stays on the nose (longer and
//     it is a moustache), one under the lower lip and one under the jaw; warm in the middle of the face, cooler below.
//
// So here a face is DESIGNED in the head's own space (base space, the same as SF.LM: y up, facing +z, a head some
// 0.08 high), as heights over the front of the head:
//   1. the sculpt's field blurred until only the skull's masses are left (skin_figure.js hands it over), its middle
//      line corrected to a drawn profile (forehead, glabella, nasion, lips' barrel, the hollow over the chin, chin);
//   2. the features added in tiles of height at their own places: the nose (ridge, ball, wings), the sockets with the
//      eyes' own bulge in them, the brow's ridge, the cheekbones and the hollows under them, the lips with the line
//      between them, the mouth's corners, the philtrum, the jaw's edge and the tuck under it;
//   3. the same numbers place the paint, so a painted lid lies on the modelled lid.
// A kind gives only what differs from DEF (a leaner jaw, a longer nose, a tired eye): two faces, not one with two wigs.
//
//   import * as FACE from '../parts/face.js';
//   const HEAD = FACE.make({ id, skin, eyes, hair: { col, style }, ...shape numbers (DEF) });
//   SF.figure({ face: HEAD, hair: HEAD.hair, facePage: HEAD.page, ... })   the mesh (a grid drawn for the face: its
//     columns on the nose's side, the eye's corners, the mouth's corner, its rings on the lips, lids, brow and jaw)
//     and the form, the same on both sides
//   HEAD.paint(p, n) -> { c, h }      the head's skin, features and hair at p (the dress's painter calls it)
//   HEAD.lm                           landmarks for headgear and spectacles: eye [x, y], brow, hairline (th) -> y
// Triangles (a whole head, the face about two thirds of it): LOD 0 about 1050 (the grid below; the sculpt's sampled
// heads were 414 and 642); LOD 1 and LOD 2 the old 100 and 30, on the new form.
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), gs = (x, s) => Math.exp(-((x / s) ** 2));
const g2 = (dx, dy, sx, sy) => Math.exp(-((dx / sx) ** 2) - ((dy / sy) ** 2));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
// a smooth curve through knots [[y, v], ...] rising in y (Catmull-Rom; held at the ends)
function curve(K) {
  return (y) => {
    if (y <= K[0][0]) return K[0][1]; if (y >= K[K.length - 1][0]) return K[K.length - 1][1];
    let i = 0; while (y > K[i + 1][0]) i++;
    const p0 = K[Math.max(0, i - 1)][1], p1 = K[i][1], p2 = K[i + 1][1], p3 = K[Math.min(K.length - 1, i + 2)][1], t = (y - K[i][0]) / (K[i + 1][0] - K[i][0]);
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  };
}
// streaks along a strand coordinate (value noise in one dimension, two octaves)
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const n1 = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
const streak = (s) => 0.6 * n1(s) + 0.4 * n1(s * 2.7 + 13);

// A brush stroke for a kind's own paint on the face (war paint): how much of the stroke covers (x, y), 0..1. The
// stroke runs along a curve from a through the pull of b to c (points [x, y] on the front of the face), w0 wide
// (its half width) at its start and w1 at its end, o.wm at its belly, o.belly of the way along (a loaded brush
// pressed down and lifted), its edge a little uneven and the paint thinner where the brush ran dry (o.dry, o.seed),
// as paint put on by hand.
export function brush(x, y, a, b, c, w0, w1, o = {}) {
  let best = 1e9, bt = 0;
  for (let i = 0; i <= 14; i++) { const t = i / 14, q = 1 - t, px = q * q * a[0] + 2 * q * t * b[0] + t * t * c[0], py = q * q * a[1] + 2 * q * t * b[1] + t * t * c[1], d = Math.hypot(x - px, y - py); if (d < best) { best = d; bt = t; } }
  for (let k = 0, st = 1 / 28; k < 3; k++, st /= 2) for (const t of [bt - st, bt + st]) { if (t < 0 || t > 1) continue; const q = 1 - t, d = Math.hypot(x - (q * q * a[0] + 2 * q * t * b[0] + t * t * c[0]), y - (q * q * a[1] + 2 * q * t * b[1] + t * t * c[1])); if (d < best) { best = d; bt = t; } }
  const bl = o.belly ?? 0.3, sd = o.seed || 1, wm = o.wm ?? Math.max(w0, w1), sw = bt < bl ? w0 + (wm - w0) * sm(bt / bl) : wm + (w1 - wm) * sm((bt - bl) / (1 - bl));
  const w = sw * (0.86 + 0.28 * n1(bt * 9 + sd * 3.1)), dry = 1 - (o.dry ?? 0.35) * sm((bt - 0.5) / 0.5) * n1(bt * 23 + sd * 7.7 + (x + y) * 900);
  // (o.edge: the edge's softness, a share of the usual; under 1 a cleaner edge)
  return sm((w - best) / ((0.0003 + 0.25 * w) * (o.edge ?? 1))) * dry;
}

// ---- the numbers of a face (base space, tiles; a head is 0.079 from chin to crown, so 0.001 is about 3 mm)
export const DEF = {
  skin: [214, 164, 134], eyes: [84, 96, 70], lip: [166, 96, 88], lipTint: 0.5, brow: null, browK: 1, blush: 0.18,
  // the profile down the middle of the face WITHOUT the nose and lips: [height, how far forward]
  profile: [[0.530, 0.0300], [0.5338, 0.0362], [0.5365, 0.0400], [0.5400, 0.0415], [0.5438, 0.0407], [0.5465, 0.0421], [0.5492, 0.0427], [0.5512, 0.0430], [0.5558, 0.0421], [0.5600, 0.0412], [0.5660, 0.0398], [0.5735, 0.0388], [0.5780, 0.0405], [0.5840, 0.0400], [0.5920, 0.0378], [0.6000, 0.0334]],
  // the nose's ridge above that profile, and its half width, from its base to its root
  nose: [[0.5552, 0], [0.5560, 0.0030], [0.5570, 0.0060], [0.5584, 0.0071], [0.5612, 0.0061], [0.5645, 0.0044], [0.5680, 0.0028], [0.5710, 0.0014], [0.5735, 0.0005], [0.5770, 0]],
  noseW: [[0.556, 0.0041], [0.559, 0.0045], [0.5625, 0.0038], [0.568, 0.0032], [0.5735, 0.0036]], noseK: 1, ala: 0.0036, alaX: 0.0051,
  eye: [0.0119, 0.5720], eyeW: 0.0058, lidU: 0.0023, lidL: 0.0013, tilt: 0.0003, hood: 0,
  socket: 0.0026, inner: 0.0016, outer: 0.0014, ball: 0.0021, browRidge: 0.0008, browY: 0.5795, arch: 0.0014, point: 0,
  cheek: 0.0014, hollow: 0.0011, trough: 0.0004, fold: 0,
  mouthY: 0.5492, mouthW: 0.0092, upper: 0.0013, lower: 0.0017, part: 0.0008, lipU: 0.0025, lipL: 0.0033, turn: -0.0003,
  jaw: 0.09, jawEdge: 0.0004, tuck: 0.0016, chinW: 0.0115,
  hair: { col: [60, 40, 30], style: 'back' }, tired: 0,
  // the mesh at LOD 0: the columns' share of the usual (a head under a cap or with a full budget takes fewer), the rings over the crown
  meshCols: 1, meshTop: 2,
};
// the hairline round the head by the angle from the front [angle, height], by style; the hair's lift off the skull
const HAIRLINE = {
  // drawn back off the forehead and over the temples, the ear bare, long behind (the Archer's)
  back: [[0, 0.5985], [0.35, 0.5975], [0.7, 0.5925], [0.98, 0.584], [1.2, 0.5795], [1.42, 0.582], [1.62, 0.5835], [1.95, 0.568], [2.3, 0.535], [Math.PI, 0.52]],
  // parted in the middle and drawn down over the temples to a knot at the nape, under a cap (the Surgeon's)
  pinned: [[0, 0.5950], [0.3, 0.5935], [0.62, 0.5880], [0.9, 0.5795], [1.12, 0.5745], [1.4, 0.5775], [1.62, 0.581], [1.95, 0.566], [2.35, 0.545], [Math.PI, 0.5385]],
};
const LIFT = { back: 0.0036, pinned: 0.0030 };

export function make(spec = {}) {
  const S = Object.assign({}, DEF, spec, { hair: Object.assign({}, DEF.hair, spec.hair || {}) });
  const Pf = curve(S.profile), Nz = curve(S.nose), Nw = curve(S.noseW), wP = curve([[0.534, S.chinW * 0.9], [0.541, S.chinW], [0.548, 0.017], [0.556, 0.02], [0.575, 0.024], [0.59, 0.03]]);
  const [EX, EY] = S.eye, HL = HAIRLINE[S.hair.style] || HAIRLINE.back;
  const browY = (ax) => S.browY + S.arch * sm((ax - 0.004) / 0.011) - (S.arch + 0.0012) * sm((ax - 0.0155) / 0.008);
  const lipY = (t) => S.mouthY + S.turn * t * t;
  // the jaw's lower edge by the angle from the front: under the chin, rising to the jaw's corner below the ear
  const jawY = (a) => 0.5345 + 0.0125 * sm(a / 1.45) + 0.02 * sm((a - 1.35) / 0.5);

  // ---- the form
  // The ear, on the side of the head (z back to front, y): drawn as an ear is built, simply. An egg-shaped flap,
  // wider at the top than at the lobe, leaning back; it leaves the cheek almost flush at its front and stands off the
  // skull most at its upper back rim (the helix), less at the lobe; inside the rim the bowl (the concha) is sunk. It
  // reaches from the brow's height to the nose's base. The Court's is drawn up and back into a point that stands
  // clear of the hair. The mesh's columns through the ear (grid, below) stand on its front root, the bowl, the fold
  // inside the rim, the rim's crest and the skull behind it, so the rim is an edge and not a slope.
  // Returns [how far it stands out, 0..1 inside the ear, the bowl 0..1, the rim 0..1].
  const EC = [-0.0025, 0.5705], EH = 0.0125;
  const ear = (z, y) => {
    const v = y - EC[1], u = z - EC[0] + 0.18 * v, w = 0.0044 + 0.0016 * sm((v + 0.006) / 0.012), r = Math.hypot(u / w, v / EH);
    let m = sm((1 - r) / 0.2), t = cl((w - u) / (2 * w));
    let h = 0.0005 + (0.0030 + 0.0024 * sm((v + 0.004) / 0.009) - 0.0005) * sm(t / 0.85), rim = sm((r - 0.6) / 0.16) * sm((t - 0.3) / 0.3 + sm(v / 0.006));
    const bowl = g2(u - 0.0006, v + 0.0006, 0.0023, 0.0043);
    h -= 0.0015 * bowl;
    if (S.point) {
      // the point: a blade from the upper ear to its tip, narrowing; the tip on the mesh's own corner
      const A = [EC[0] - 0.0012, EC[1] + 0.0065], T = [-0.0100, 0.5944], vx = T[0] - A[0], vy = T[1] - A[1], L2 = vx * vx + vy * vy;
      const k = ((z - A[0]) * vx + (y - A[1]) * vy) / L2, tt = cl(k), dd = Math.hypot(z - A[0] - vx * tt, y - A[1] - vy * tt), hw = 0.0052 * Math.pow(1 - tt, 0.8) + 0.0011;
      const mp = sm((hw - dd) / 0.0014) * (k < 1.08 ? 1 : 0);
      if (mp > 0) { const hp = 0.0052 + 0.0012 * tt; if (mp * hp > m * h) { h = hp; rim = Math.max(rim, sm((dd / hw - 0.45) / 0.3)); } m = Math.max(m, mp); }
      h += 0.0016 * sm((v - 0.002) / 0.006);
    }
    return [m * h, m, bowl * m, rim * m];
  };
  // the smoothed head's middle line (height -> how far forward), measured once per field
  const midOf = (env) => {
    if (env.mid) return env.mid;
    const T = []; for (let ph = -1.1; ph < 1.2; ph += 0.01) { const q = env.at(0, ph); if (!T.length || q[1] > T[T.length - 1][0] + 1e-5) T.push([q[1], q[2]]); }
    return (env.mid = (y) => { if (y <= T[0][0]) return T[0][1]; let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const t = cl((y - T[i][0]) / (T[i + 1][0] - T[i][0])); return T[i][1] + (T[i + 1][1] - T[i][1]) * t; });
  };
  // the features' height over the front of the face at (x, y)
  const relief = (x, y, mid) => {
    const ax = Math.abs(x);
    let h = (Pf(y) - mid(y)) * gs(ax, wP(y)) * sm((y - 0.5295) / 0.005) * sm((0.603 - y) / 0.008);
    // the nose: a wedge with a flat bridge and falling sides, the ball, the wings beside it
    h += S.noseK * Nz(y) * Math.exp(-Math.pow(ax / Nw(y), 2.6)) + S.ala * g2(ax - S.alaX, y - 0.5583, 0.0021, 0.0019);
    // the socket under the brow, deepest by the nose, the eye's own bulge in it, the brow's ridge over it
    h += -S.socket * g2(ax - 0.0115, y - (EY + 0.0002), 0.0088, 0.0048) - S.inner * g2(ax - 0.0060, y - (EY + 0.0002), 0.0028, 0.0034) - S.outer * g2(ax - 0.0185, y - EY, 0.0035, 0.004)
      + S.ball * g2(ax - EX, y - EY, 0.0050, 0.0029) - S.hood * g2(ax - EX - 0.002, y - EY - 0.0036, 0.006, 0.0012);
    h += S.browRidge * gs(y - browY(ax), 0.0026) * sm((ax - 0.002) / 0.004) * sm((0.0235 - ax) / 0.004);
    // the cheekbone, the plane falling away under it, the groove from the eye's corner, the fold from the nose's wing
    h += S.cheek * g2(ax - 0.0205, y - 0.5642, 0.0075, 0.005) - S.hollow * g2(ax - 0.0215, y - 0.5545, 0.008, 0.008) - S.trough * g2(ax - 0.0095 - 0.6 * (0.5668 - y), y - 0.5668, 0.004, 0.002);
    if (S.fold) h -= S.fold * gs(ax - 0.0068 - 0.55 * (0.558 - y), 0.0013) * sm((0.5585 - y) / 0.002) * sm((y - 0.5475) / 0.003);
    // the lips: the upper with its dip under the philtrum, the fuller lower, the line between, the corners
    const t = ax / S.mouthW, yl = lipY(t);
    h += S.upper * gs(y - (yl + 0.0019 - 0.0007 * t), 0.0015) * sm((1.05 - t) / 0.4) * (1 - 0.28 * gs(ax, 0.0016))
      + S.lower * gs(y - (yl - 0.0024), 0.0019) * sm((0.92 - t) / 0.5)
      - S.part * gs(y - yl, 0.0009) * sm((1.12 - t) / 0.2) - 0.0005 * g2(ax - S.mouthW, y - yl, 0.0022, 0.002)
      - 0.0004 * gs(ax, 0.0013) * sm((y - 0.5518) / 0.001) * sm((0.5556 - y) / 0.001);
    return h;
  };
  function shape(p, d, ps, env) {
    // where the designed face holds: the front of the head, from under the chin to the top of the forehead (the ears,
    // the skull and the neck stay the sculpt's own)
    const wz = sm((ps[2] - 0.004) / 0.016) * sm((0.607 - ps[1]) / 0.008) * sm((ps[1] - 0.5235) / 0.005);
    // the ear: the sculpt's own fine folds are ragged at this mesh, so the smoothed head carries a designed one (ear())
    const we = Math.max(wz, sm((Math.abs(p[0]) - 0.021) / 0.004) * sm((0.594 - p[1]) / 0.004) * sm((p[1] - 0.546) / 0.004) * sm((0.016 - p[2]) / 0.006) * sm((p[2] + 0.024) / 0.006));
    let b = we > 0 ? [p[0] + (ps[0] - p[0]) * we, p[1] + (ps[1] - p[1]) * we, p[2] + (ps[2] - p[2]) * we] : p;
    if (Math.abs(b[0]) > 0.018) { const e = ear(b[2], b[1])[0]; if (e > 0) b = [b[0] + Math.sign(b[0]) * e, b[1], b[2] - 0.25 * e]; }
    const a = Math.abs(Math.atan2(b[0], b[2] + 0.004));
    if (wz > 0) {
      const mid = midOf(env), dz = Math.max(0.5, d[2]);
      let q = b; for (let it = 0; it < 2; it++) { const h = relief(q[0], q[1], mid) * wz / dz; q = [b[0] + d[0] * h, b[1] + d[1] * h, b[2] + d[2] * h]; }
      b = q;
    }
    // the jaw: narrower below the cheekbones, its lower edge drawn, the underside tucked up behind the chin so the
    // head turns under before the neck starts
    const y = b[1], jy = jawY(a), fr = sm((b[2] + 0.012) / 0.02);
    if (S.jaw) b = [b[0] * (1 - S.jaw * sm((0.558 - y) / 0.02) * fr), b[1], b[2]];
    const e = (S.jawEdge * gs(y - jy - 0.001, 0.004) * sm((a - 0.35) / 0.5) - S.tuck * sm((jy - 0.0012 - y) / 0.004) * sm((y - 0.5262) / 0.003)) * fr * sm((1.9 - a) / 0.3);
    return e ? [b[0] + d[0] * e, b[1] + d[1] * e, b[2] + d[2] * e] : b;
  }

  // ---- the hair: where it grows (0..1 at a place), and its mass standing off the skull
  const hairline = (a) => { let i = 0; while (i < HL.length - 2 && a > HL[i + 1][0]) i++; const t = cl((a - HL[i][0]) / (HL[i + 1][0] - HL[i][0])); return HL[i][1] + (HL[i + 1][1] - HL[i][1]) * sm(t); };
  const earAt = (x, y, z) => (Math.abs(x) > 0.018 && z < 0.016 ? sm(ear(z + 0.25 * ear(z, y)[0], y)[1] / 0.5) : 0);
  const hairAt = (x, y, z, edge = 0.0016) => {
    const a = Math.abs(Math.atan2(x, z + 0.004));
    // (the edge wanders by a strand's width, so the hairline is hair and not a cut line)
    const wob = 0.0009 * (streak(a * 46) - 0.5) + 0.0005 * (n1(a * 150) - 0.5);
    return sm((y - hairline(a) - wob) / edge) * (1 - earAt(x, y, z));
  };
  const lift = (p) => {
    const [x, y, z] = p, m = hairAt(x, y, z, 0.0035); if (m <= 0) return 0;
    let h = LIFT[S.hair.style] || 0.003;
    if (S.hair.style === 'back') h += 0.0016 * sm((y - 0.586) / 0.02) * sm((0.012 - z) / 0.03) + 0.004 * sm((0.578 - y) / 0.02) * sm((-0.012 - z) / 0.02);
    // (a parting: the mass dips along the middle of the crown)
    if (S.hair.style === 'pinned') h *= 1 - 0.3 * gs(x, 0.0014) * sm((z + 0.01) / 0.02) * sm((y - 0.601) / 0.004);
    return h * m * sm((y - 0.531) / 0.01);
  };

  // ---- the paint
  const browC = S.brow || mul(S.hair.col, 0.9), lipC = mix(S.skin, S.lip, S.lipTint);
  function paint(p, n) {
    const [x, y, z] = p, ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.004)), front = sm((z - 0.012) / 0.012);
    let c = S.skin, shade = 0.96 + 0.06 * n[1] + 0.03 * n[2], hgt = 0;
    // the face's zones: a yellower forehead, a redder middle (cheeks, nose, ears), a cooler jaw
    c = mix(c, [c[0] * 1.02, c[1] * 1.0, c[2] * 0.93], 0.5 * sm((y - 0.580) / 0.01));
    c = mix(c, [216, 128, 112], front * (S.blush * g2(ax - 0.0185, y - 0.5585, 0.0085, 0.006) + 0.10 * g2(ax, y - 0.5598, 0.0045, 0.003)));
    c = mix(c, [c[0] * 0.93, c[1] * 0.95, c[2] * 0.98], 0.5 * front * sm((0.549 - y) / 0.008) * sm((ax - 0.006) / 0.008));
    const earK = earAt(x, y, z);
    // the ear: a little redder than the face, its bowl in shadow, the rim catching the light, a line of shade inside the rim
    if (earK > 0) { const E = ear(z + 0.25 * ear(z, y)[0], y); c = mix(c, [220, 146, 128], 0.32 * earK); shade *= (1 - 0.42 * earK * sm(E[2] / 0.7)) * (1 + 0.07 * E[3]) * (1 - 0.16 * earK * gs(E[3] - 0.25, 0.18) * (1 - E[2])); }
    // a kind's own paint on the skin (war paint), under the features: brows, lids and lips are drawn over it
    if (S.mark && front > 0) { const m = S.mark(x, y, z, ax - EX, y - EY); if (m && m[1] > 0) c = mix(c, m[0], m[1] * front); }
    if (front > 0) {
      const dx = ax - EX, dy = y - EY, u = dx / S.eyeW;
      // the planes: the nose's sides and its lit ridge, the cheekbone's top and the fall under it
      shade *= 1 - 0.05 * front * gs(ax - 0.0042, 0.0013) * sm((y - 0.5595) / 0.002) * sm((0.573 - y) / 0.003);
      shade *= 1 + 0.045 * gs(ax, 0.0014) * sm((y - 0.5585) / 0.002) * sm((0.572 - y) / 0.004);
      shade *= 1 + 0.04 * g2(ax - 0.019, y - 0.5655, 0.006, 0.003) - 0.05 * S.hollow / 0.0011 * g2(ax - 0.0215, y - 0.5545, 0.007, 0.007);
      // the socket: shaded from the brow down to the lid, most by the nose
      // (strong enough to hold together with the brow and the lashes as one darker line across the face when the
      //  whole face is ten pixels: the eye line is what makes a face of it from the game's camera)
      shade *= 1 - (0.13 * g2(dx + 0.001, dy - 0.0034, 0.0078, 0.0024) + 0.1 * g2(ax - 0.0062, dy - 0.001, 0.0022, 0.0035) + 0.05 * g2(dx, dy, 0.0085, 0.0034));
      // the brow: the face's strongest shape; thick by the nose, a taper to the temple, on the ridge
      { const bu = cl((ax - 0.0042) / 0.0175), by = y - browY(ax) + 0.0004, bt = (0.00098 - 0.00064 * bu) * S.browK;
        const k = sm((bt - Math.abs(by)) / 0.0005) * sm(bu / 0.07) * sm((1 - bu) / 0.12) * (0.8 + 0.2 * streak(ax * 5200 + y * 2600));
        c = mix(c, browC, 0.88 * k); hgt += 0.15 * k; }
      // the eye between its lids (u: -1 the corner by the nose, 1 the outer corner)
      if (Math.abs(u) < 1.5 && Math.abs(dy) < 0.006) {
        const cy = S.tilt * u, w1 = Math.max(0, 1 - u * u), yU = cy + S.lidU * w1 * (1 - 0.22 * u), yL = cy - S.lidL * w1 * (1 + 0.25 * u), E = 0.0003;
        const open = sm((yU - dy) / E) * sm((dy - yL) / E) * sm((1 - Math.abs(u)) / 0.06);
        // the lid's crease above the eye and the soft edge of the lower lid
        { const k = 0.3 * gs(dy - (yU + 0.0012 + 0.0004 * w1 - S.hood * 0.25), 0.00032) * sm((1.1 - Math.abs(u)) / 0.3); shade *= 1 - k; hgt -= 0.5 * k; }
        shade *= 1 - 0.16 * gs(dy - yL + 0.0001, 0.00035) * sm((1 - Math.abs(u)) / 0.2) * (1 - open);
        if (S.tired) c = mix(c, [150, 110, 118], S.tired * 0.3 * g2(dx + 0.001, dy + 0.0034 + 0.0006 * u, 0.005, 0.0013));
        if (open > 0) {
          // the white: a grey, darker under the upper lid and into the corners; the iris touches both lids
          let e = mul([206, 198, 190], (0.94 - 0.32 * sm((dy - yU + 0.0011) / 0.0011)) * (1 - 0.22 * u * u));
          const ir = Math.hypot(dx, dy - 0.0003), R = 0.00235;
          const iris = sm((R - ir) / 0.0003);
          if (iris > 0) { let ic = mul(S.eyes, 0.62 + 0.5 * cl((ir / R - 0.3) * 1.2) * sm((0.0003 - dy + 0.0012) / 0.002));
            ic = mix(ic, mul(S.eyes, 0.3), sm((ir - R * 0.8) / (R * 0.2)));                       // the darker rim
            ic = mul(ic, 1 - 0.4 * sm((dy - yU + 0.0013) / 0.0012));                             // the lid's shadow
            ic = mix(ic, [14, 11, 10], sm((0.00095 - ir) / 0.00025));                            // the pupil
            ic = mix(ic, [236, 236, 230], 0.9 * sm((0.00042 - Math.hypot(x - Math.sign(x) * EX + 0.0008, dy - 0.0011)) / 0.0002));   // the catch-light, the same side in both
            e = mix(e, ic, iris); }
          c = mix(c, e, open);
        }
        // the upper lashes: one dark line, thicker to the outer corner and running a little past it
        { const lt = 0.00028 + 0.00034 * sm((u + 0.4) / 1.1), ue = cl((1.22 - u) / 0.22) * sm((u + 1.02) / 0.1), yy = u > 1 ? cy + (u - 1) * 0.0006 : yU;
          const k = sm((lt - Math.abs(dy - yy - lt * 0.6)) / 0.00022) * ue; c = mix(c, [36, 26, 24], 0.92 * k); hgt += 0.2 * k; }
      }
      // under the nose: the nostrils and the small shadow of its base, which stops at the nose
      shade *= 1 - 0.1 * g2(ax, y - 0.5560, 0.0046, 0.0008) * sm((y - 0.5549) / 0.0006);
      { const k = g2(ax - 0.0029, y - 0.5566, 0.0013, 0.00065); c = mix(c, [96, 56, 50], 0.5 * k); hgt -= 0.4 * k; }
      shade *= 1 - 0.07 * g2(ax - S.alaX - 0.0012, y - 0.5578, 0.0008, 0.0016);                 // the wing's crease
      if (S.fold) shade *= 1 - 60 * S.fold * gs(ax - 0.0068 - 0.55 * (0.558 - y), 0.0009) * sm((0.5585 - y) / 0.002) * sm((y - 0.548) / 0.003);
      shade *= 1 - 0.05 * gs(ax, 0.0011) * sm((y - 0.5522) / 0.001) * sm((0.5552 - y) / 0.001);    // the philtrum
      // the lips: only a little redder than the skin; the upper darker, the lower lit, the line the darkest
      { const t = ax / S.mouthW, yl = lipY(t), w1 = Math.max(0, 1 - Math.pow(Math.min(1, t), 2.2));
        const up = S.lipU * w1 * (1 - 0.22 * gs(ax, 0.0015)) * (0.75 + 0.25 * sm(t / 0.25)), lo = S.lipL * Math.pow(Math.max(0, 1 - t * t), 0.7), E = 0.0004;
        const U = sm((y - yl) / E) * sm((yl + up - y) / E) * sm((1 - t) / 0.08), Lw = sm((yl - y) / E) * sm((y - yl + lo) / E) * sm((0.97 - t) / 0.1);
        c = mix(c, mul(lipC, 0.86), 0.9 * U); c = mix(c, mul(lipC, 1.0 + 0.1 * g2(ax, y - yl + 0.0015, 0.004, 0.0008)), 0.85 * Lw);
        const ln = sm((0.00028 - Math.abs(y - yl)) / 0.0002) * sm((1.06 - t) / 0.1); c = mix(c, [92, 48, 46], 0.85 * ln); hgt -= 0.6 * ln;
        shade *= 1 - 0.1 * g2(ax - S.mouthW * 1.02, y - yl, 0.0011, 0.0011);
        shade *= 1 - 0.1 * g2(ax, y - (yl - lo - 0.0014), 0.0048, 0.0012);                       // under the lower lip
        shade *= 1 + 0.04 * g2(ax, y - 0.5398, 0.004, 0.0025); }
    }
    // under the jaw and down the neck: by place (the jaw's edge round the head), so the head leaves the neck
    { const jy = jawY(a); shade *= 1 - 0.24 * sm((jy - 0.0006 - y) / 0.0035) * sm((2.2 - a) / 0.4) * (0.2 + 0.8 * sm((y - 0.512) / 0.014)); }
    shade *= 1 - 0.05 * sm((a - 0.75) / 0.5) * sm((0.56 - y) / 0.02);
    c = mul(c, shade);
    // the hair: strands along its lie, darker at the roots and under, lit on top; its shadow on the skin below it
    const hm = hairAt(x, y, z);
    if (hm < 1) c = mul(c, 1 - 0.16 * hairAt(x, y - 0.0022, z, 0.004) * (1 - hm));
    if (hm > 0) {
      const sc = S.hair.style === 'pinned' ? (y - z * 0.9) * 2100 + ax * 300 : Math.atan2(x, y - 0.556) * 70 + (z < -0.01 ? x * 900 : 0);
      const st = streak(sc), fine = n1(sc * 5.3 + 7);
      let hc = mul(S.hair.col, (0.72 + 0.5 * st) * (0.9 + 0.2 * fine) * (0.8 + 0.42 * Math.max(0, n[1]) + 0.1 * Math.max(0, n[2])));
      // a band of light where the hair turns over the crown
      hc = mul(hc, 1 + 0.5 * gs(n[1] - 0.72, 0.16) * st);
      if (S.hair.style === 'pinned') hc = mul(hc, 1 - 0.4 * gs(x, 0.0009) * sm((z + 0.012) / 0.02));
      c = mix(c, hc, hm); hgt = hgt * (1 - hm) + hm * (0.7 * (st - 0.5) + 0.3 * (fine - 0.5));
    }
    return { c: [Math.round(Math.min(255, c[0])), Math.round(Math.min(255, c[1])), Math.round(Math.min(255, c[2]))], h: hgt };
  }

  // ---- the mesh (skin_figure.js faceMesh): a grid drawn for the face. Columns from the middle of the face to the
  // back of the head: the nose's side, its wing, the mouth's corner, the eye's middle and its corners, the cheekbone
  // (x across the face; cap: never further round than this, where the head is narrower than x, as under the jaw),
  // then by angle: the cheek, the page's edge, one on the jaw's corner, five through the ear (its front root, the
  // bowl, the fold inside the rim, the rim's crest, the skull behind it), three round the back. Rings from under the jaw
  // to the top of the forehead: the jaw's own edge and the plane tucked under it (they rise with the jaw toward the
  // ear, so the jaw is one edge and one change of plane), the chin, the hollow over it, the lower lip, the lips' line,
  // the upper lip, the nose's base and tip, the cheekbone, the socket's lower rim, the lids, the brow, the forehead.
  // The mouth's and the lids' rings stop at the cheek (FC), the ear's own behind the ear (ECOL; the ring through the
  // Court's point too); the rest go all round.
  const NB = 0.5556, JE = (a) => { const j = Math.min(jawY(a), 0.5515); return j + (0.542 - j) * sm((a - 1.9) / 0.5) + 0.0004; };
  const low = (y0) => (a) => { const j = JE(a); return j + (y0 - 0.5349) / (NB - 0.5349) * (NB - j); }, lev = (y) => () => y, FC = 9, ECOL = 15, PT = S.point ? ECOL : FC;
  const grid = {
    cols: [{ x: 0 }, { x: 0.0032, cap: 0.15 }, { x: 0.0064, cap: 0.28 }, { x: S.mouthW, cap: 0.38 }, { x: EX, cap: 0.47 }, { x: 0.0148, cap: 0.56 }, { x: EX + S.eyeW, cap: 0.65 }, { x: 0.0218, cap: 0.75 },
      { th: 0.86 }, { th: 1.05 }, { th: 1.32 }, { th: 1.53 }, { th: 1.70 }, { th: 1.81 }, { th: 1.89 }, { th: 1.99 }, { th: 2.3 }, { th: 2.7 }, { th: Math.PI }],
    rings: [{ f: 0.45 }, { y: (a) => JE(a) - 0.0049 }, { y: JE }, { y: low(0.5395), to: FC }, { y: low(0.5438), to: FC }, { y: low(S.mouthY - 0.0024), to: FC }, { y: low(S.mouthY), to: FC }, { y: low(S.mouthY + 0.0021), to: FC },
      { y: lev(NB) }, { y: lev(0.5586), to: FC }, { y: lev(0.5632) }, { y: lev(EY - 0.0042), to: ECOL }, { y: lev(EY - 0.0017), to: FC }, { y: lev(EY + 0.0002) }, { y: lev(EY + 0.0024), to: FC },
      { y: lev(S.browY) }, { y: lev(0.586), to: PT }, { y: lev(0.594) }],
    crown: S.meshTop > 1 ? [[0.42, 16], [0.75, 8]] : [[0.5, 12]],
  };
  // (LOD 1 and 2: the usual coarse head, skin_figure.js HEAD_RES, on the designed form: the kinds' triangle budgets
  //  at those levels are full, and at their size the face is its paint)
  const mesh = [{ grid }, null, null];
  const key = 'face:' + JSON.stringify(S, (k, v) => (typeof v === 'function' ? String(v) : v));
  return { key, spec: S, smooth: 3.5, shape, mesh, paint, hair: { key: key + ':hair', lift }, page: { th: 1.12, y0: 0.524, y1: 0.604 },
    lm: { eye: [EX, EY], browY, hairline, jawY, mouthY: S.mouthY, hairAt, ear } };
}
