// The Verdant Court's people painted on one skin (view3d/parts/skin_figure.js; DESIGN.md section 9): the Court's
// build (taller and slighter than the Concord's men, longer in the limb, finer hands, a narrower jaw, the women on the
// female base), the pointed ears in the skin itself, the hair's mass in the skin too (hairLift: no hair cap, so
// nothing can poke through a hood, a fitted add-on standing off the skin), the face and the hair painted, and the dress: leaf, bark, hide and woven cloth. The owner's
// colour is worn cloth (hood, capelet, sash, shield face), never glowing trim. The kit that hangs or is held is
// court_hunt.js's (capes, hoods, pouches, bow, quiver, spear, shield, staves, knives), laid on SF.context.
//
//   import * as SC from '../parts/skin_court.js';
//   const DR = SC.dress({ ...spec });   const FG = SC.figure(kind, DR, { build: 'f' | 'm' });
//   SF.skin(K, FG, lod, { name, paint: DR.paint });  SC.faces(K, FG, lod, DR);  SC.tail(K, FG, lod, DR, { braid })
//   SC.leafHelm(K, FG, lod) / SC.headBand(K, FG, lod) / SC.hairFall(K, FG, lod, DR): laid on the head's own surface
//   meta.variants = SC.variants()
//
// spec (colours [r, g, b] 0..255, 'team' the owner's colour; heights are the base's at rest, as in skin_dress.js):
//   skin, eyes (iris), hair { col, style: 'tied' | 'long' | 'crop' }, brows
//   tunic { col, hem, sleeve: 'rolled' | 'long', neck: 'v' | 'round' | 'laced' (round, with a laced slit painted on the
//           cloth: no skin shows), lace (the lacing's colour), trim (a band at the hem and up the slit) }
//   breast { col, top, bottom }: bark plates over the chest and back (the Thornspear's)
//   belt (colour), sash ('team' or a colour: a broad band under the belt; sashW its width, 0.022), bracer { side (1 left), col }
//   legs { col, wraps { col, top } (wound strips over the shins), boots { col, top } }
//   strap { col, a: [x, y], b: [x, y] }: a strap across the trunk (front and back), from a over one shoulder to b
//   tabard { col ('team'), w (half width, 0.05), bottom (0.3) }: a panel down the chest and back and a yoke over the shoulders
//   extra(p, n, region, side, out): the kind's own marks
import * as SF from './skin_figure.js';
import { Y, clamp, sm, gs, band, mix, mul, noise, headRing, boots as footwear, wear } from './skin_dress.js';
import { begin, Batch, sweep, strip, rng, L, CPAL, mats, lay } from './court.js';

const LM = SF.LM, EY = LM.eyeL.c[1], EX = Math.abs(LM.eyeL.c[0]), NOSE = LM.face.noseTip[0], MOUTH = LM.face.mouth ? LM.face.mouth[0] : NOSE - 0.009, CHIN = LM.face.chin[0];
export const COL = {
  skin: [212, 166, 136], eye: [40, 30, 24], lip: [160, 100, 88], buck: [140, 108, 74], hide: [92, 68, 48], boot: [58, 44, 34],
  wool: [92, 96, 72], legs: [78, 74, 58], wraps: [118, 106, 84], bark: [108, 82, 58], groove: [50, 38, 30], belt: [72, 52, 36], horn: [60, 48, 40],
};
// where the ear is (the skin's pointed ear, skin_figure earTip): kept clear of hair
const earAt = (x, y, z) => sm((Math.abs(x) - 0.0255) / 0.003) * sm((0.588 - y) / 0.004) * sm((y - 0.552) / 0.004) * sm(1 - Math.abs(z + 0.002) / 0.013);

// ---- the head: the face, the hair (painted to the skin: a hood sits over it, never through it), the ears
const HAIRLINE = {
  crop: [[0, 0.597], [0.7, 0.592], [1.05, 0.583], [1.35, 0.571], [1.9, 0.564], [2.4, 0.558], [Math.PI, 0.548]],
  tied: [[0, 0.593], [0.5, 0.591], [1.0, 0.58], [1.35, 0.568], [1.9, 0.562], [2.4, 0.546], [Math.PI, 0.536]],
  long: [[0, 0.592], [0.45, 0.588], [0.95, 0.572], [1.25, 0.56], [1.9, 0.556], [2.4, 0.51], [Math.PI, 0.5]],
};
function hairMask(x, y, z, style, edge = 0.003) {
  // the hairline round the head by the angle from the front: high on the brow, down at the temples, round over the
  // ear (left bare: earAt), down to the nape (long hair to the neck's foot, cropped hair above the nape)
  // (the long hair falls over the temples and frames the face, the tied is drawn back from a lower brow than the cropped)
  const a = Math.abs(Math.atan2(x, z + 0.004)), K = HAIRLINE[style] || HAIRLINE.tied;
  let i = 0; while (i < K.length - 2 && a > K[i + 1][0]) i++;
  const t = clamp((a - K[i][0]) / (K[i + 1][0] - K[i][0])), line = K[i][1] + (K[i + 1][1] - K[i][1]) * sm(t);
  return sm((y - line) / edge) * (1 - earAt(x, y, z));
}
// the hair's mass, in the skin itself (skin_figure.js figure({ hair }): the head's surface stands off the skull by this
// much, tiles, at the skin's place p): enough to read as hair, not a painted scalp, from the game's camera above.
// Cropped close; tied back, fuller at the crown; long, falling fuller behind to the nape. Nothing below the head's cut
// on the neck (skin_figure.js CUT), which the hair's paint covers flat
export const HAIR = { crop: 0.0018, tied: 0.0034, long: 0.004 };
export function hairLift(style) {
  return (p) => {
    const [x, y, z] = p, m = hairMask(x, y, z, style, 0.005); if (m <= 0) return 0;
    let h = HAIR[style] || HAIR.tied;
    if (style !== 'crop') h += 0.0014 * sm((y - 0.585) / 0.02) * sm((0.01 - z) / 0.03);                     // the crown
    if (style === 'long') h += 0.0045 * sm((0.578 - y) / 0.02) * sm((-0.012 - z) / 0.02);                  // falling behind
    return h * m * sm((y - 0.531) / 0.01);
  };
}
export function head(p, n, f) {
  const [x, y, z] = p, ax = Math.abs(x), up = n[1], H = f.hair;
  let c = f.skin || COL.skin, shade = 0.95 + 0.08 * up + 0.04 * n[2];
  c = mix(c, [224, 150, 130], 0.25 * gs(Math.hypot(ax - 0.02, y - 0.556), 0.009) * (z > 0.02 ? 1 : 0));        // cheeks
  if (f.freckle) c = mix(c, [176, 110, 76], 0.35 * sm((noise(p, 1700) - 0.62) / 0.05) * gs(Math.hypot(ax - 0.015, y - 0.562), 0.012) * (z > 0.02 ? 1 : 0));
  // the ear's rim a shade warmer, its hollow shaded
  const ear = earAt(x, y, z); if (ear > 0) { c = mix(c, [226, 160, 140], 0.3 * ear); shade *= 1 - 0.15 * ear * sm((-n[0] * Math.sign(x) + 0.2) / 0.4); }
  const dx = ax - EX, dy = y - EY;
  if (z > 0.015) {
    // (the Court's face as the Concord's, finer and paler: long fine brows rising to the temples, an almond eye tilted up
    // at its outer corner with its iris's colour and a smaller catch-light, the lips a hint of colour; crisp, never a
    // doll's: no white round the eye)
    // brows: long and fine, rising toward the temples, well apart over the nose (closer they read as one line)
    const bu = clamp((dx + 0.005) / 0.018), by = dy - 0.0072 - 0.0018 * bu * bu, bt = 0.0011 - 0.0006 * bu;
    c = mix(c, mul(f.brows || H.col, 0.75), 0.85 * sm((bt - Math.abs(by)) / 0.0004) * sm((0.0098 - Math.abs(dx - 0.0045)) / 0.0012));
    // the eye: an almond tilted up at its outer corner, the iris coloured, the lash line dark, a lid line above
    const ey = dy - 0.0012 * clamp(dx / 0.005, -1, 1), e = Math.sqrt((dx / 0.0046) ** 2 + (ey / 0.0018) ** 2);
    shade *= 1 - 0.2 * gs(dx, 0.011) * gs(dy - 0.004, 0.0045);
    shade *= 1 - 0.1 * sm((ax - 0.022) / 0.012);                                                               // the temples and cheeks turning away
    shade *= 1 + 0.05 * gs(ax - 0.018, 0.006) * gs(y - EY + 0.009, 0.003);                                    // the cheekbone
    shade *= 1 - 0.08 * gs(ax - 0.021, 0.006) * gs(y - NOSE + 0.006, 0.004);                                  // and under it
    c = mix(c, [232, 202, 182], 0.4 * gs(ey - 0.003, 0.0005) * sm((0.005 - Math.abs(dx)) / 0.0015));            // the lid line
    const eye = sm((1 - e) / 0.2);
    c = mix(c, [44, 34, 30], 0.95 * eye);
    c = mix(c, mul(f.eyes || [70, 96, 70], 0.75), 0.85 * eye * sm((0.0019 - Math.hypot(dx * 0.95, ey + 0.0002)) / 0.0005));
    c = mix(c, [20, 16, 14], 0.85 * eye * sm((0.0009 - Math.hypot(dx, ey + 0.0002)) / 0.0003));
    c = mix(c, [30, 24, 22], 0.8 * sm((0.0004 - Math.abs(ey - 0.0016 * Math.sqrt(Math.max(0, 1 - (dx / 0.0052) ** 2)))) / 0.0003) * sm((0.0052 - Math.abs(dx)) / 0.001)); // the upper lash line
    c = mix(c, [226, 222, 214], 0.65 * sm((0.0004 - Math.hypot(dx + 0.0008, ey - 0.0006)) / 0.0002));      // catch-light
    shade *= 1 - 0.28 * gs(ax, 0.007) * gs(y - NOSE + 0.004, 0.0026);                                       // under the nose
    // the lips: a line of the lip's dark, a hint of its colour on the lower lip
    c = mix(c, f.lip || COL.lip, 0.55 * gs(y - MOUTH + 0.0015, 0.0011) * sm((0.0075 - ax) / 0.002));
    c = mix(c, mul(f.lip || COL.lip, 0.55), 0.75 * gs(y - MOUTH + 0.0002, 0.0005) * sm((0.0092 - ax) / 0.002));
    if (f.paint) { const pm = f.paint(x, y, z, dx, dy); if (pm) c = mix(c, pm[0], pm[1]); }
  }
  // under the jaw (not under the lower lip, which faces down on the female base and read as a dark tuft)
  if (up < -0.3 && (z < 0.02 || y < CHIN + 0.002)) shade *= 1 - 0.22 * sm((-0.3 - up) / 0.4);
  // the hair: combed back from the hairline (tied: the strands drawn to the nape), darker at the roots and the parting
  const hm = hairMask(x, y, z, H.style);
  let h = 0;
  if (hm > 0) {
    // (locks a few millimetres wide running back from the brow, finer strands in them, a darker parting down the
    //  middle for the long and the tied, and the roots darker where the hair meets the skin)
    const a = Math.atan2(x, z + 0.004), streak = 0.74 + 0.42 * noise([a * 14, y * 2.5, 0], 5) + 0.18 * noise([a * 60, y * 6, 0], 5);
    const parting = H.style === 'crop' ? 0 : 0.3 * gs(x, 0.0016) * sm((y - 0.586) / 0.008) * sm((z + 0.01) / 0.02), roots = 0.18 * (1 - sm((hm - 0.35) / 0.65));
    const hc = mul(H.col, streak * (0.9 + 0.2 * up) * (1 - parting - roots));
    c = mix(c, hc, hm); shade = shade * (1 - hm) + (0.95 + 0.1 * up) * hm;
    h = hm * 0.4 * (streak - 0.9);
    if (H.style === 'tied') shade *= 1 - 0.25 * hm * gs(y - 0.545, 0.004) * sm((-z - 0.02) / 0.01);          // the tie at the nape
  }
  return { c: mul(c, shade), team: 0, h };
}
// the variants (shells over the head, the same layers for every kind): fair hair with freckles, and the hunter's
// paint (two bars of ochre-dark under the eyes and a line down the chin)
const VARS = {
  fair: (f) => Object.assign({}, f, { hair: Object.assign({}, f.hair, { col: [176, 132, 82] }), brows: [150, 110, 70], freckle: 1 }),
  paint: (f) => Object.assign({}, f, { paint: (x, y, z, dx, dy) => {
    const bars = Math.max(gs(dy + 0.006, 0.0011), gs(dy + 0.0095, 0.0011)) * sm((0.008 - Math.abs(dx - 0.002)) / 0.002) * sm((Math.abs(x) - 0.006) / 0.002);
    const chin = gs(x, 0.0016) * sm((MOUTH - 0.004 - y) / 0.002);
    return [[58, 62, 40], 0.85 * Math.max(bars, chin)];
  } }),
};
export function variants() { return Object.keys(VARS).map((s) => ({ name: 'fey_' + s, group: 'face', weight: 1, none: 2 })); }
export function faces(K, FG, lod, DR) {
  // (a designed head, face.js, is one person's: no fair-haired or painted variants of it)
  if (lod > 0 || DR.spec.head) return;
  // fair: the whole head (the hair is on it); paint: the face's front only
  SF.shell(K, FG, lod, { name: 'sc.' + DR.id + '.fair', variant: 'fey_fair', paint: (p, n) => head(p, n, VARS.fair(DR.face)), select: (p) => p[1] > 0.522 });
  SF.shell(K, FG, lod, { name: 'sc.' + DR.id + '.paint', variant: 'fey_paint', paint: (p, n) => head(p, n, VARS.paint(DR.face)),
    select: (p) => p[1] > 0.522 && p[1] < EY + 0.004 && p[2] > 0.0 });
}
// the tied hair's tail: from the tie at the nape down the neck, on the head bone (none at LOD 2); o.braid: plaited,
// its lobes swelling and narrowing down its length, longer, curving out over a hood thrown back
export function tail(K, FG, lod, DR, o = {}) {
  if (lod > 1 || DR.face.hair.style !== 'tied') return;
  const THREE = K.THREE, R = headRing(FG, 0.548), len = o.len || (o.braid ? 0.085 : 0.05), top = [0, R.y, R.cz - R.rz - 0.002];
  const bow = o.braid ? -0.014 : -0.006;
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -len * 0.4, bow], [0, -len, bow * 0.7]].map((d) => new THREE.Vector3(top[0] + d[0], top[1] + d[1], top[2] + d[2])));
  const nl = o.braid ? (lod ? 6 : 14) : (lod ? 3 : 5), g = new THREE.TubeGeometry(curve, nl, o.braid ? 0.0068 : 0.0065, lod ? 4 : 6, false), P = g.attributes.position;
  // (each ring's offset from the curve, scaled: thinner toward the end, and a braid's lobes: three plaits a lobe, so
  //  the swell repeats every third of a lobe's length; the rings at the lobes' ends pinched)
  const C = g.parameters.path, rs = g.parameters.radialSegments + 1;
  for (let i = 0; i < P.count; i++) {
    const ring = Math.floor(i / rs), t = ring / nl, c = C.getPointAt(t), k = 1 - 0.55 * t, lobe = o.braid ? 0.72 + 0.28 * Math.abs(Math.sin(t * nl * Math.PI / 2)) : 1;
    P.setXYZ(i, c.x + (P.getX(i) - c.x) * k * lobe, c.y + (P.getY(i) - c.y) * k * lobe, c.z + (P.getZ(i) - c.z) * k * lobe);
  }
  g.computeVertexNormals();
  K.mesh(g, K.M.cloth((DR.face.hair.col[0] << 16) | (DR.face.hair.col[1] << 8) | DR.face.hair.col[2], { rough: 1, bump: 3 }), { bone: 'head', space: 'model', pos: [0, 0, 0], label: 'hair' });
}

// ---- headgear and hair laid on the head's own surface (skin_figure.js headPoint: the head as the kind wears it, hair
// and all; headMap: carried onto the fitted figure), rigid on the head bone. A sheet over the head: rows of points
// at (theta round the head, 0 the face; phi up) out from the surface by off(theta, phi) tiles, each row a list of
// [theta, phi, off]; wound to face out from the head's centre
function headSheet(K, FG, rows, o = {}) {
  const THREE = K.THREE, map = SF.headMap(FG), pos = [], uv = [], idx = [];
  const cen = map([0, 0.566, 0.002]);
  rows.forEach((row, i) => row.forEach(([th, ph, off], k) => {
    const { p, n } = SF.headPoint(FG, th, ph);
    pos.push(...map([p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off])); uv.push(k / (row.length - 1) * (o.ru || 2), i / (rows.length - 1) * (o.rv || 1));
  }));
  const C = rows[0].length, at = (i, k) => i * C + k;
  const tri = (a, b, c) => {
    const A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b * 3, b * 3 + 3), Cc = pos.slice(c * 3, c * 3 + 3);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]], nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const m = [(A[0] + B[0] + Cc[0]) / 3 - cen[0], (A[1] + B[1] + Cc[1]) / 3 - cen[1], (A[2] + B[2] + Cc[2]) / 3 - cen[2]];
    if ((nn[0] * m[0] + nn[1] * m[1] + nn[2] * m[2] < 0) !== !!o.inward) idx.push(a, c, b); else idx.push(a, b, c);
  };
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < C; k++) { tri(at(i, k), at(i, k + 1), at(i + 1, k + 1)); tri(at(i, k), at(i + 1, k + 1), at(i + 1, k)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const onHead = (K, g, mat, label) => K.mesh(g, mat, { bone: 'head', space: 'model', pos: [0, 0, 0], label });
// a value along theta from a table [[|theta|, value], ...] (mirrored, eased between)
const byTheta = (T, th) => { const a = Math.abs(th); let i = 0; while (i < T.length - 2 && a > T[i + 1][0]) i++; return T[i][1] + (T[i + 1][1] - T[i][1]) * sm((a - T[i][0]) / (T[i + 1][0] - T[i][0])); };
// a half helm shaped like a leaf (the Thornspear's): a shell of lacquered hide over the skull, coming to a leaf's point
// over the brow and down over the back of the head, clear of the ears, a raised midrib from the point over the crown,
// and a rim of darker hide where it meets the hair (LOD 0). o: { col, rim }. 280 / 40 / 24 triangles
export function leafHelm(K, FG, lod, o = {}) {
  const M = K.M, nc = L(lod, 20, 10, 6), nr = L(lod, 4, 1, 1), off0 = 0.0032;
  const EDGE = [[0, 0.26], [0.3, 0.4], [0.9, 0.55], [1.55, 0.62], [2.3, 0.36], [Math.PI, 0.16]];
  const cols = Array.from({ length: nc + 1 }, (_, k) => -Math.PI + 2 * Math.PI * k / nc);
  const off = (th, t) => off0 + 0.0024 * Math.exp(-((Math.sin(th) / 0.13) ** 2)) * (1 - 0.6 * t) + (lod === 0 ? 0.0006 * Math.cos(th * 7) * (1 - t) : 0);
  const rows = [];
  // (the lower edge toothed like a leaf's at LOD 0: every other column's point drawn up, showing the dark rim between)
  const tooth = (k) => (lod === 0 && k % 2 ? 0.05 : 0);
  for (let j = 0; j <= nr; j++) { const t = j / nr; rows.push(cols.map((th, k) => { const e = byTheta(EDGE, th) + (j ? 0 : tooth(k)); return [th, e + (1.5 - e) * t * (0.6 + 0.4 * t), off(th, t)]; })); }
  rows.push(cols.map((th) => [th, Math.PI / 2 - 0.001, off(th, 1)]));
  const lac = M.custom({ name: 'court.leafhelm', color: o.col || 0x45562c, rough: 0.42, bump: 0.6, layer: lay(K, 'leather'), rep: [3, 3] });
  onHead(K, headSheet(K, FG, rows, { ru: 6, rv: 3 }), lac, 'helm');
  if (lod === 0) {
    // the rim: from the shell's edge down to the hair, a band of darker hide
    const rim = [cols.map((th) => [th, byTheta(EDGE, th) + 0.02, off(th, 0) + 0.0004]), cols.map((th) => [th, byTheta(EDGE, th) - 0.005, off(th, 0)]), cols.map((th) => [th, byTheta(EDGE, th) - 0.012, 0.0002])];
    onHead(K, headSheet(K, FG, rim, { ru: 8, rv: 1 }), M.custom({ name: 'court.leafhelm.rim', color: o.rim || 0x3a2a1c, rough: 0.7, layer: lay(K, 'leather'), rep: [3, 3] }), 'helm');
  }
  if (lod < 2) {
    // the leaf's veins, so that from above it reads as a leaf and not a plain cap: a pale midrib from the brow over the
    // crown to the nape, and side veins running from it down and back to the edge (LOD 0: three a side; LOD 1: none)
    const vein = M.custom({ name: 'court.leafhelm.vein', color: o.vein || 0x9aa65a, rough: 0.5, layer: lay(K, 'leather'), rep: [1, 1] });
    const ph = (th, t) => { const e = byTheta(EDGE, th); return e + (1.5 - e) * t * (0.6 + 0.4 * t); };
    const strip = (pts, w) => [pts.map(([th, t]) => [th - w, ph(th, t), off(th, t) + 0.0006]), pts.map(([th, t]) => [th, ph(th, t), off(th, t) + 0.0011]), pts.map(([th, t]) => [th + w, ph(th, t), off(th, t) + 0.0006])];
    const nm = L(lod, 7, 2), mid = (th0) => Array.from({ length: nm }, (_, i) => [th0, i / (nm - 1)]);
    onHead(K, headSheet(K, FG, strip(mid(0.0001), 0.07), { ru: 1, rv: 1 }), vein, 'helm');
    onHead(K, headSheet(K, FG, strip(mid(Math.PI - 0.0001), 0.07), { ru: 1, rv: 1 }), vein, 'helm');
    if (lod === 0) for (const sd of [-1, 1]) for (const [a, b] of [[0.25, 0.9], [0.55, 1.6], [0.9, 2.3]]) {
      // (a side vein: from the midrib near the crown out and down toward the edge, as a two-row strip across its length)
      const pts = Array.from({ length: 5 }, (_, i) => { const u = i / 4; return [sd * (a * 0.3 + (b - a * 0.3) * u), 0.95 - 0.85 * u]; });
      const rows2 = [pts.map(([th, t]) => [th, ph(th, t) - 0.018, off(th, t) + 0.0005]), pts.map(([th, t]) => [th, ph(th, t) + 0.018, off(th, t) + 0.0005])];
      onHead(K, headSheet(K, FG, rows2, { ru: 1, rv: 1 }), vein, 'helm');
    }
  }
}
// ---- war masks and helms (the owner's note of 26 Dec: the Court's people should look dangerous; masks shaped after
// night predators hide the face, which was always the weakest part of these figures, and make it menacing). A shell
// laid on the head between a lower and an upper edge (tables of [|theta|, phi], mirrored), out from the surface by
// off(theta, phi), painted per vertex by col(theta, phi) -> [r, g, b] 0..1 (lacquer, bone, the dark of the eye wells).
// o: { lo, hi, span (|theta| covered, radians; PI for a whole helm), off, col, mat, cols, rows, label }
export function warMask(K, FG, lod, o = {}) {
  const nc = o.cols || L(lod, 22, 12, 6), nr = o.rows || L(lod, 6, 3, 2), span = o.span ?? 1.3, full = span >= Math.PI - 1e-3;
  const cols = Array.from({ length: nc + 1 }, (_, k) => (full ? -Math.PI + 2 * Math.PI * k / nc : -span + 2 * span * k / nc));
  const rows = [], meta = [];
  for (let j = 0; j <= nr; j++) {
    const t = j / nr;
    rows.push(cols.map((th) => { const lo = byTheta(o.lo, th), hi = o.hi ? byTheta(o.hi, th) : Math.PI / 2 - 0.001, ph = lo + (hi - lo) * t; meta.push([th, ph]); return [th, ph, o.off ? o.off(th, ph, t) : 0.003]; }));
  }
  const g = headSheet(K, FG, rows, { ru: 4, rv: 2 });
  const col = new Float32Array(meta.length * 3);
  meta.forEach(([th, ph], i) => { const c = o.col ? o.col(th, ph) : [1, 1, 1]; col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; });
  g.setAttribute('color', new K.THREE.Float32BufferAttribute(col, 3));
  onHead(K, g, o.mat || K.M.custom({ name: 'court.mask', color: 0xffffff, rough: 0.4, bump: 0.4, layer: lay(K, 'leather'), rep: [3, 3] }), o.label || 'mask');
  return g;
}
// a point on the head's surface (theta round from the face, phi up) out by off, on the fitted figure, model space at rest
export function headAnchor(FG, th, ph, off = 0) { const map = SF.headMap(FG), { p, n } = SF.headPoint(FG, th, ph); return map([p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off]); }

// a band round the head (the Stormcaller's, binding his hair under the antlers): a strip of hide at phi(theta) from
// a table, w wide (radians up the head), its lower edge turned down to the hair at LOD 0. 48 / 16 / 0 triangles
export function headBand(K, FG, lod, o = {}) {
  if (lod === 2) return;
  const nc = L(lod, 12, 8), T = o.at || [[0, 0.42], [1.2, 0.36], [2.2, 0.2], [Math.PI, 0.12]], w = o.w || 0.07, off = o.off ?? 0.0024;
  const cols = Array.from({ length: nc + 1 }, (_, k) => -Math.PI + 2 * Math.PI * k / nc);
  const rows = (lod ? [[-0.5, off], [0.5, off]] : [[-0.6, 0.0002], [-0.45, off], [0.5, off]]).map(([v, of]) => cols.map((th) => [th, byTheta(T, th) + v * w, of]));
  onHead(K, headSheet(K, FG, rows, { ru: 10, rv: 1 }), K.M.custom({ name: 'court.headband', color: o.col || 0x3b2c20, rough: 0.72, layer: lay(K, 'leather'), rep: [6, 1] }), 'band');
}
// long hair falling behind (the Stormcaller's): a sheet from inside the hair's mass at the back of the head straight
// down behind the neck to the shoulders' top, a little fuller toward its ragged ends. 32 / 10 / 0 triangles
export function hairFall(K, FG, lod, DR, o = {}) {
  if (lod === 2) return;
  const THREE = K.THREE, map = SF.headMap(FG), nc = L(lod, 8, 5), nr = L(lod, 2, 1), A = o.span || 1.05, y1 = o.to || 0.508, R = rng(o.seed || 31);
  const pos = [], idx = [], uv = [];
  for (let k = 0; k <= nc; k++) {
    const th = Math.PI - A + 2 * A * k / nc, { p } = SF.headPoint(FG, th, o.from ?? 0.12), end = y1 - (k % 2 ? 0.006 : 0) * (lod === 0 ? 1 : 0) - 0.004 * R();
    for (let j = 0; j <= nr; j++) {
      const t = j / nr, y = p[1] + (end - p[1]) * t, s = 0.985 + 0.06 * t;
      // (from just inside the hair's surface at the top, so the fall grows out of the hair)
      pos.push(...map([p[0] * s, y, 0.002 + (p[2] - 0.002) * s + 0.0015 * (1 - t)])); uv.push(k / nc, t);
    }
  }
  const at = (k, j) => k * (nr + 1) + j;
  for (let k = 0; k < nc; k++) for (let j = 0; j < nr; j++) idx.push(at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j), at(k + 1, j + 1), at(k, j + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const c = DR.face.hair.col;
  onHead(K, g, K.M.custom({ name: 'court.hairfall.' + c.join('_'), color: (c[0] << 16) | (c[1] << 8) | c[2], rough: 0.9, bump: 2, layer: lay(K, 'cloth'), rep: [2, 6], side: 'double' }), 'hair');
}

// ---- the dress
export function dress(spec) {
  const S = Object.assign({ id: 'court', belt: COL.belt, sash: null, bracer: null, skin: COL.skin }, spec);
  const tunic = Object.assign({ col: COL.wool, hem: 0.255, sleeve: 'long', neck: 'v', lace: COL.belt, trim: null }, spec.tunic || {});
  const legs = Object.assign({ col: COL.legs, wraps: null, boots: { col: COL.boot, top: 0.1 } }, spec.legs || {});
  const boots = Object.assign({ col: COL.boot, top: 0.1 }, legs.boots || {});
  // ([court6] facePaint(x, y, z, dx, dy) -> [colour, amount] or null: a kind's own war paint on the face's front)
  const F0 = { skin: S.skin, eyes: S.eyes, hair: Object.assign({ col: [74, 52, 34], style: 'tied' }, S.hair || {}), brows: S.brows, paint: S.facePaint };
  const colOf = (c) => (c === 'team' ? [[214, 214, 220], 1] : [c, 0]);
  const cuffLo = tunic.sleeve === 'rolled' ? 0.36 : 0.298, wrist = 0.296;
  const beltY = Y.belt + 0.004;
  function paint(p, n, region, side) {
    const [x, y, z] = p, ax = Math.abs(x), up = n[1];
    if (region === 'head' && y > (S.head ? 0.505 : 0.512)) return S.head ? S.head.paint(p, n) : head(p, n, F0);        // (S.head: a designed head, face.js)
    let c, team = 0, h = 0, shade = 0.9 + 0.1 * up + 0.04 * n[2], cloth;
    const sleeve = region === 'arm', rNeck = Math.hypot(x, z + 0.006);
    const vNeck = tunic.neck === 'v' && z > 0.01 && ax < (y - 0.462) * 0.45 && y > 0.462;
    if (sleeve) cloth = y < wrist ? 'skin' : y < cuffLo ? (tunic.sleeve === 'rolled' ? 'skin' : 'tunic') : 'tunic';
    else if (region === 'head' || (y > 0.495 && rNeck < 0.034) || vNeck) cloth = 'skin';
    else if (y > tunic.hem && region !== 'leg') cloth = 'tunic';
    else if (y > tunic.hem && region === 'leg' && n[0] * Math.sign(x) > -0.4) cloth = 'tunic';
    else if (y > boots.top) cloth = legs.wraps && y < legs.wraps.top ? 'wraps' : 'legs';
    else cloth = 'boot';
    if (cloth === 'skin') { c = S.skin; shade *= 0.97; }
    else if (cloth === 'tunic') [c, team] = colOf(tunic.col);
    else if (cloth === 'legs') [c, team] = colOf(legs.col);
    else if (cloth === 'wraps') { c = legs.wraps.col; const a = Math.atan2(z, x - 0.033 * Math.sign(x)); shade *= 0.84 + 0.16 * sm(Math.abs(((y * 120 + a * 0.35) % 1) - 0.5) * 3.5); h += 0.35; }
    else {
      // the boots: dark leather, a turned-down cuff at the top with its shadow under it, a sole line round the foot
      c = mul(boots.col, 0.78);
      if (y > boots.top - 0.011) { c = mul(boots.col, 1.05); shade *= 1.1; } else if (y > boots.top - 0.015) shade *= 0.55;
      if (y < 0.009) { c = [26, 20, 16]; shade = 0.8; }
    }
    // the tunic: worn wool or buckskin, a few large folds below the belt, the hem's shadow; the V's lacing
    if (cloth === 'tunic' && !sleeve) {
      if (y < beltY) { const a = Math.atan2(x, z); shade *= 0.94 + 0.06 * Math.sin(a * 5 + 1); h += 0.15 * Math.sin(a * 5 + 1); }
      if (tunic.trim) { const t = Math.max(band(y, tunic.hem, tunic.hem + 0.006, 0.0008), tunic.neck === 'v' && y > 0.462 && z > 0.01 ? sm((0.004 - Math.abs(ax - (y - 0.462) * 0.45)) / 0.001) : 0); if (t > 0.5) [c, team] = colOf(tunic.trim); }
      if (tunic.neck === 'v' && y > 0.47 && z > 0.01) shade *= 1 - 0.4 * sm((0.0025 - Math.abs(ax - (y - 0.462) * 0.45)) / 0.001);      // the V's edge
    }
    // the laced slit: a dark line down the front from the neck, laces crossing it, the cloth closed under them
    if (cloth === 'tunic' && !sleeve && tunic.neck === 'laced' && z > 0.01 && y > 0.44 && y < 0.5) {
      const d = ax, cross = Math.abs(((y * 220) % 1) - 0.5) < 0.16 && d < 0.006;
      if (d < 0.0012) { c = mul(c, 0.4); team = 0; }
      else if (cross) { c = tunic.lace || COL.belt; team = 0; shade = 0.95 + 0.1 * up; h += 0.4; }
      if (tunic.trim && d > 0.002 && d < 0.0045) [c, team] = colOf(tunic.trim);
    }
    if (cloth === 'skin' && vNeck && tunic.lace) { const cross = Math.abs(((y * 260) % 1) - 0.5) < 0.12 && ax < (y - 0.462) * 0.45 - 0.001; if (cross) { c = tunic.lace; shade = 0.9; } }
    if (sleeve && tunic.sleeve === 'rolled' && y > cuffLo - 0.001 && y < cuffLo + 0.014 && cloth === 'tunic') { shade *= 0.92 + 0.12 * sm((y - cuffLo) / 0.006); h += 0.4; }
    if (sleeve) { const el = gs(y - 0.384, 0.008), front = sm((z + 0.004) / 0.008); shade *= 1 - 0.16 * el * front; }
    // the bracer on the bow arm's forearm: hide laced over the sleeve or the skin
    if (sleeve && S.bracer && side === S.bracer.side && y > 0.302 && y < 0.345) { c = S.bracer.col || COL.hide; team = 0; shade = (0.88 + 0.12 * up) * (Math.abs(((y * 200) % 1) - 0.5) < 0.1 && n[2] > 0.3 ? 0.6 : 1); h += 0.5; }
    // the bark breastplate: plates of bark over the chest and the back, laced at the sides, grooved along the grain
    if (S.breast && region === 'trunk' && y > S.breast.bottom && y < S.breast.top && !(y > 0.49 && rNeck < 0.04)) {
      const B = S.breast, a = Math.atan2(x, z + 0.006), sideGap = sm((Math.abs(Math.abs(a) - Math.PI / 2) - 0.18) / 0.05);
      if (sideGap > 0.5) {
        const grain = noise([a * 14, y * 40, 0], 1), plate = Math.abs(((y - B.bottom) / ((B.top - B.bottom) / 3)) % 1 - 0.5);
        c = mix(B.col || COL.bark, COL.groove, 0.6 * sm((grain - 0.62) / 0.08)); team = 0;
        shade = (0.86 + 0.16 * up + 0.06 * n[2]) * (plate > 0.44 ? 0.62 : 1); h = 0.6 * (grain - 0.5) + (plate > 0.44 ? -0.6 : 0.3);
      } else if (Math.abs(((y * 140) % 1) - 0.5) < 0.15) { c = COL.belt; team = 0; shade = 0.85; }
    }
    // the tabard in the owner's colour (o.tabard { col, w, bottom }): a broad panel down the chest and the back and a
    // yoke over the shoulders, worn over the tunic (and over a bark breastplate), so that from the game's camera,
    // looking down on shoulders and back, the owner is the first thing seen; a dark edge where it meets the tunic
    if (S.tabard && region === 'trunk' && y > (S.tabard.bottom || 0.3) && !(y > 0.49 && rNeck < 0.036)) {
      const T = S.tabard, w = T.w || 0.05, yoke = y > 0.465 && up > 0.25, d = Math.min(w - ax, y - (T.bottom || 0.3));
      if (ax < w || yoke) {
        if (!yoke && d < 0.004) { c = COL.groove; team = 0; shade = 0.8 + 0.15 * up; }
        else { [c, team] = colOf(T.col || 'team'); shade = 0.9 + 0.12 * up; h += 0.25; const a = Math.atan2(x, z); shade *= 0.94 + 0.06 * Math.sin(a * 7 + y * 400); }
      }
    }
    // a strap across the trunk (the quiver's): the same line front and back, over the shoulder
    if (S.strap && region === 'trunk') {
      const { a, b } = S.strap, dx = b[0] - a[0], dy = b[1] - a[1], t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), dd = Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / Math.hypot(dx, dy);
      if (t > -0.15 && t < 1.05 && dd < 0.006) { c = S.strap.col || COL.hide; team = 0; shade = 0.88 + 0.18 * up; h += 0.4; } else if (t > -0.15 && t < 1.05 && dd < 0.009) shade *= 0.8;
    }
    // belt, sash, the legs' edges
    if (!sleeve && region !== 'head' && region !== 'leg' || (region === 'leg' && y > tunic.hem)) {
      if (S.sash && y > beltY - (S.sashW || 0.022) && y < beltY - Y.beltW && !sleeve) { [c, team] = colOf(S.sash); shade = 0.88 + 0.12 * up; const a = Math.atan2(x, z); shade *= 0.92 + 0.08 * Math.sin(a * 9 + y * 600); }
      if (S.belt && y > beltY - Y.beltW && y < beltY + Y.beltW) { c = S.belt; team = 0; shade = 0.85 + 0.25 * up; if (z > 0.02 && ax < 0.006) { c = COL.horn; shade = 1.1; } }
    }
    const edge = (y0, w, k) => 1 - k * sm((y - (y0 - w)) / (w * 0.5)) * sm((y0 - y) / 0.0006);
    if (cloth !== 'tunic' && !sleeve && y < tunic.hem) shade *= edge(tunic.hem, 0.004, 0.45);
    if (region === 'leg' && y < boots.top) shade *= edge(boots.top, 0.003, 0.4);
    if (sleeve && cloth === 'skin' && y < cuffLo && tunic.sleeve === 'rolled') shade *= edge(cuffLo, 0.004, 0.45);
    if (region === 'leg') shade *= 1 - 0.13 * gs(y - 0.178, 0.01) * sm((-z + 0.002) / 0.008);
    // (27 Dec, for the close view) the seams stitched: pale dashes a hair above the tunic's hem and below the boots'
    // cuff, and down the outer seam of each sleeve; the thread raised a little in the height map
    {
      const dash = (v) => Math.abs((((v * 1) % 1) + 1) % 1 - 0.5) < 0.2, a = Math.atan2(x, z), thread = [196, 182, 148];
      let st = 0;
      if (cloth === 'tunic' && !sleeve && Math.abs(y - (tunic.hem + 0.004)) < 0.0008 && dash(a * 14)) st = 1;
      if (cloth === 'boot' && Math.abs(y - (boots.top - 0.017)) < 0.0007 && dash(a * 12)) st = 1;
      if (sleeve && cloth === 'tunic' && n[0] * side > 0.85 && dash(y * 140)) st = 0.8;
      if (st) { c = mix(c, thread, 0.55 * st); team = 0; h += 0.3 * st; }
    }
    const out = { c, team, h, shade, cloth };
    if (S.extra) S.extra(p, n, region, side, out);
    out.c = mul(out.c, out.shade * (0.94 + 0.1 * noise(p, 220)));
    // [faces10] under a designed head the skin of the neck's foot and the open throat passes into the face's own
    // paint (its tone, its shading, no mottle): the body's skin, mottled and shaded on another rule, met it at a hard
    // step across the neck
    if (S.head && out.cloth === 'skin' && y > 0.475 && region !== 'arm') {
      const k = sm((y - 0.475) / 0.03) * sm((0.052 - Math.hypot(x, z + 0.003)) / 0.012);
      if (k > 0) { const f = S.head.paint(p, n); out.c = mix(out.c, f.c, k); out.h = out.h * (1 - k) + (f.h || 0) * k; }
    }
    return { c: out.c, team: out.team, h: out.h };
  }
  const cloth = {
    tunic: { top: 0.46, belt: beltY, hem: tunic.hem, flare: tunic.flare ?? 0.1 },
    trousers: { top: 0.3, bottom: boots.top, bag: 0.001 },
    sleeves: { top: 0.47, bottom: (tunic.sleeve === 'rolled' ? cuffLo : wrist) - 0.004 },
  };
  function swell(p) {
    const y = p[1], ax = Math.abs(p[0]); let d = 0;
    if (S.belt && ax < 0.12) d = Math.max(d, 0.0018 * band(y, beltY - Y.beltW, beltY + Y.beltW, 0.0015));
    if (S.breast && ax < 0.12 && y > S.breast.bottom && y < S.breast.top) d = Math.max(d, 0.0022 * band(y, S.breast.bottom, S.breast.top, 0.003));
    if (tunic.sleeve === 'rolled' && ax > 0.055 && y > cuffLo - 0.002 && y < cuffLo + 0.02) d = Math.max(d, 0.003 * band(y, cuffLo, cuffLo + 0.013, 0.002));
    if (S.bracer && Math.sign(p[0]) === S.bracer.side && ax > 0.055 && y > 0.3 && y < 0.35) d = Math.max(d, 0.0022 * band(y, 0.303, 0.344, 0.002));
    if (y < 0.2) d = Math.max(d, 0.0028 * band(y, boots.top - 0.025, boots.top, 0.002));
    return d;
  }
  return { id: S.id, paint, cloth, swell, face: F0, spec: S, boots };
}

// ---- the Court's build: the rig's own fey preset (already taller and leaner than the Concord's), the head 1.15 times
// on it (1.22 the base's), the limbs a little fuller than the base for the game camera but well under the Concord's,
// fine hands (1.06), the ears pointed; the women on the female base (o.build 'f'). (At least the old kit figures'
// area from above in every clip: the limbs about 1.26 times the base's, the shoulders 1.05.)
// a model's own girths, made slighter by SLIGHT (they were set for the heavier first build)
// ([court6] the head 1.07 times the fitted base's, was 1.14: with the legs put right the big head made her 6.5 heads
// tall, a child's measure; at 1.07 she is about 7 heads, still a head the game camera reads)
const HEAD_S = 1.07;
const SLIGHT = 0.9, slight = (g) => { const r = {}; for (const k in g || {}) r[k] = g[k] * SLIGHT; return r; };
// ---- (fig23) the Court's footwear over the sculpted foot (skin_dress.js boots: the form laid over the skin's foot,
// moved by its bones, the bare foot drawn in under it and left out; LOD 0 only). Not the Concord's boot with its toe
// box and welt: soft, close-fitting leather with a thin supple sole, the toe narrowing to a sober point and lifting a
// hair off the ground. The hunters (Archer, Thornspear, Veilblade) wear a soft boot to the ankle, bound round the ankle
// and over the instep with a thong (the Thornspear; the Archer and the Veilblade, whose budgets go to their capes, hoods
// and circlet, wear the same boot plain); the robed casters (Oracle, Stormcaller) a soft, low slipper that shows under
// the hem. The painted leather of the skin (the dress's boots, up the shin) carries on above either.
export const SHOES = {
  hunter: { top: 0.056, w: 0.0122, ball: 0.0046, h: 0.041, drop: 0.026, len: [0.021, 0.05], cx: [0.036, 0.005], shaft: [0.034, 0.0158, 0.0185, -0.0105],
    point: 0.13, upturn: 0.003, ey: 2.3, warp: 1.35, rim: 1, welt: 0.0026, under: { k: 0.74, cx: 0.037, lift: 0.011 }, res: [10, 8], thong: { turns: 1.5, y0: 0.046, y1: 0.028, w: 0.0028, n: 20 } },
  // (the Archer's and the Veilblade's: the hunter's boot without the thong and a little coarser, their LOD 0 budgets
  // being nearly spent on capes, hood and circlet)
  get soft() { return Object.assign({}, this.hunter, { thong: null, res: [9, 6] }); },
  slipper: { top: 0.047, w: 0.0128, ball: 0.005, h: 0.04, drop: 0.027, len: [0.019, 0.049], cx: [0.036, 0.006], shaft: [0.034, 0.0165, 0.019, -0.0105],
    point: 0.15, upturn: 0.002, ey: 2.3, warp: 1.35, rim: 1, welt: 0.0024, under: { k: 0.76, cx: 0.037, lift: 0.011 }, res: [11, 8] },
};
function shoeMats(K, kind, col) {
  const M = K.M, hex = (c) => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
  // (supple leather: rougher and duller than the Concord's blacked boot, its colour the painted leather's above it)
  return {
    upper: M.custom({ name: 'shoe.' + kind, color: hex(mul(col, 0.8)), rough: kind === 'slipper' ? 0.72 : 0.62, layer: 'mottle', bump: 0.7, grime: 0.7, ao: 0.6, noRim: true }),
    sole: M.custom({ name: 'shoe.sole', color: 0x2a2018, rough: 0.95, grime: 1, ao: 0.6, noRim: true }),
    thong: M.custom({ name: 'shoe.thong', color: hex(mix(col, [150, 122, 90], 0.45)), rough: 0.8, layer: 'mottle', bump: 0.5, grime: 0.5, ao: 0.6, noRim: true }),
  };
}
export function figure(kind, DR, o = {}) {
  const H0 = SF.presetOf(kind), HD = DR.spec.head || null, S = o.shoes === false ? null : SHOES[o.shoes || 'hunter'], W = S ? wear(S) : null;
  const FG = SF.figure({
    build: o.build || 'm', ears: HD ? 0 : o.ears ?? 1, fey: HD ? 0 : o.fey ?? 0.07, hair: HD ? HD.hair : { key: DR.face.hair.style, lift: hairLift(DR.face.hair.style) },
    // [faces8] a designed head (face.js, the dress's `head`): its form, its mesh and its face on a page of its own
    face: HD, facePage: HD ? HD.page : undefined,
    // (the Court's build against the Concord's, read from the game camera: about 6% taller than its own preset, longer
    // in the leg, narrower through the shoulder and hip, the head a little smaller; the girths of the models' own
    // overrides are taken down by SLIGHT too)
    // (26 Dec, the lead after the owner's note: the Court's soldiers stand visibly taller than the Concord's infantry,
    // about 12% more, the gain in the legs and the neck more than the trunk, so that from above they read as tall,
    // long-limbed hunters beside a Rifleman; the footprint in data is unchanged)
    // ([court6] 30 Dec, the owner: "the torso to leg height ratio of the archer is not right". That gain went into the legs
    // alone (leg 1.06 x 1.03 x 1.04 on the Archer's preset put her hip joint at 0.59 of her height and gave her a trunk
    // of 0.22, a short-bodied doll on stilts). Now every Court figure has one leg factor, the hip joint at about 0.533
    // of the height to the crown (a real adult's is 0.52-0.53; a little more for a heroic hunter) and the trunk takes
    // the rest; the stature is unchanged)
    preset: Object.assign({ preset: kind, h: H0.h * 1.06 * 1.12, leg: 1.02, head: H0.head * 1.08 / 1.06, shoulder: (H0.shoulder || 1) * 0.96, stance: 1.0 }, o.preset || {}),
    girth: Object.assign({ uarm_L: 1.16, uarm_R: 1.16, farm_L: 1.12, farm_R: 1.12, thigh_L: 1.14, thigh_R: 1.14, shin_L: 1.12, shin_R: 1.12, pelvis: 1.0, spine: 1.02, chest: 1.0, neck: 1.0 }, slight(o.girth)),
    scale: { head: { s: HEAD_S }, hand_L: { s: 1.06 }, hand_R: { s: 1.06 }, foot_L: { a: 1.06, c: 1.08 }, foot_R: { a: 1.06, c: 1.08 }, toe_L: { c: 1.08 }, toe_R: { c: 1.08 } },
    swell: DR.swell, fist: 1, cloth: DR.cloth, morph: S ? W.morph : null,
  });
  SF.FIGURES.set(kind, { FG, DR });
  // (the shoes go on with the skin: SF.skin calls each of FG.addOns after it; o.shoes: 'hunter' | 'slipper' | false)
  if (S) { FG.addOns = [(K, F, lod, so) => footwear(K, F, lod, { form: S, outline: so.outline, mats: so.outline ? null : shoeMats(K, o.shoes === 'slipper' ? 'slipper' : 'hunter', DR.boots.col) })]; FG.hidden = W.hidden; }
  return FG;
}

// the cloth bones the rig does not drive (court_hunt.js's, remembered as F.huntCloth) swung from rest: hanging and
// stirring at a stand, streaming back on the move, a lag behind the strike (as court_hunt.js hunterPose)
export function swingCloth(P, clip, phase, cloth, out) {
  const w = phase * 2 * Math.PI, moving = clip === 'walk' || clip === 'jog' || clip === 'run';
  for (const n of cloth || []) {
    const B = P.B[n]; if (!B || out[n]) continue;
    if (/3$/.test(n)) continue;   // (the chain's third link, court_hunt.js ensureCloak: it carries on its second's line)
    const two = /2$/.test(n), sd = /_L/.test(n) ? 1 : -1;
    let rx = 0.03 * Math.sin(w + (two ? 0.8 : 0)), rz = 0;
    if (moving) { rx = (clip === 'walk' ? 0.5 : 1) * (two ? 0.22 : 0.42) + 0.08 * Math.sin(2 * w + (two ? 1 : 0)); rz = sd * 0.06 * Math.sin(w * 2 + 0.5); }
    // (the attack is one blow from the ready stance and back to it: the swing grows from and settles into the stand's)
    else if (clip === 'attack') { const e = Math.sin(Math.PI * phase); rx = rx * (1 - e) + (0.08 + 0.06 * Math.sin(w + 1.2 + (two ? 0.7 : 0))) * e; }
    B.rotation.set(rx, 0, rz);
  }
}

// the owner's colour as worn wool (capes, hoods): the dye uneven and faded in blotches, darker in the weave and where
// it is handled, so that from above it is a clear mass of the colour but not a clean slab of it. A material for
// court_hunt.js's capes and hoods in place of huntMats().dyed(1)
function dyePaint(ctx, S, mode) {
  const img = ctx.createImageData(S, S), D = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, b = noise([u * 6, v * 6, 0.3], 1), f = noise([u * 23, v * 23, 1.7], 1), weave = 0.93 + 0.07 * ((x + y) % 3 === 0 ? 0 : 1) * ((x * 7 + y * 3) % 5 < 3 ? 1 : 0.6);
    const k = mode === 'team' ? 0.94 + 0.06 * sm((b - 0.25) / 0.5) : mode === 'albedo' ? (0.64 + 0.24 * b + 0.1 * f) * weave : 0.5 + 0.3 * (f - 0.5) + 0.2 * (weave - 0.95);
    const c = Math.round(clamp(k) * 255), i = (y * S + x) * 4; D[i] = D[i + 1] = D[i + 2] = c; D[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
export function wornDye(K, o = {}) {
  const name = 'sc.dye', LAY = K.layer(name, { albedo: (c, S) => dyePaint(c, S, 'albedo'), team: (c, S) => dyePaint(c, S, 'team'), height: (c, S) => dyePaint(c, S, 'height') });
  // (o.shade: a darker dye of the owner's colour, 0..1 of its brightness: a lining that shows the side without lighting
  // up a black garment)
  // (the shader mixes the descriptor's colour toward the owner's by the team mask times `team`: near-black mixed in)
  return K.M.custom({ name: name + (o.shade ? '.' + o.shade : ''), color: o.shade ? 0x101012 : 0xffffff, layer: LAY, team: o.shade || 1, rough: 0.95, bump: 1.4, ao: 0.5, ...(o.thin ? { side: 'double' } : {}) });
}

// the quiver of hide (court_fey.js quiver's shape, which is birch bark and read as a white tube from above): brown hide,
// its mouth bound in darker hide, the fletched ends of thorn arrows showing. o: { bone ('pack'), pos, rot, length, arrows }
export function quiver(K, o = {}) {
  const Pt = begin(K, Object.assign({ bone: 'pack' }, o), 'quiver'), lod = Pt.lod, M = mats(K), len = o.length || 0.24, r = 0.026, B = new Batch(K), TAU = 2 * Math.PI;
  B.add(K.lathe([[r * 0.8, 0], [r * 1.02, len * 0.5], [r * 1.15, len]], L(lod, 10, 6, 5)), M.leather(), { color: 0x6a4a32 });
  if (lod < 2) B.add(K.cyl(r * 1.2, r * 1.17, 0.022, L(lod, 10, 6, 5), lod > 0), M.leather(), { pos: [0, len - 0.011, 0], color: 0x2e2219 });
  const n = L(lod, o.arrows || 6, 3, 2), R = rng(5);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R(), x = Math.cos(a) * r * 0.55, z = Math.sin(a) * r * 0.55, h = len + 0.03 + R() * 0.03;
    B.add(sweep(K, [[x, len * 0.5, z], [x * 1.1, h, z * 1.1]], 0.003, { seg: 3, steps: 1, cap: false }), M.wood(), { color: CPAL.withyPeeled });
    if (lod < 1) for (let k = 0; k < 2; k++) B.add(strip(K, [[x * 1.1, h - 0.05, z * 1.1], [x * 1.1, h, z * 1.1]], 0.007, { steps: 1, side: [Math.cos(a + k * 1.6), 0, Math.sin(a + k * 1.6)] }), M.dye('cloth'), {});
  }
  B.flush(Pt);
}

// [court6] long hair as locks (the Archer's, 30 Dec, the owner: her loose black hair as real hair, not one rigid
// sheet): tapered locks from the back of the crown, lying on the head down to the nape, then falling free over the
// hood's roll to the shoulder blades, each a little apart in length, width and curl, overlapping. On the head above
// the nape; below it on two hair bones (hair_L, hair_R: children of the chest at the nape, so a turn of the head does
// not swing their ends through the shoulders) that swingCloth streams back in the run. Returns the bones made (for
// the model's cloth list). o: { n (locks at LOD 0), span (radians each side of the back), drop (H below the nape the
// longest falls), w (H, a lock's half width at the root), off (H the free fall stands off the back), seed }.
// LOD 0 9 locks (about 500 triangles), LOD 1 4 (32), none at LOD 2 (the painted hair).
export function hairLocks(F, FG, lod, DR, o = {}) {
  const { K, H } = F;
  const map = SF.headMap(FG), R = rng(o.seed || 11), A = o.span || 1.05;
  const P = (th, ph) => map(SF.headPoint(FG, th, ph).p);
  const ny = P(Math.PI, -0.5)[1], J = F.J.chest, bones = [];
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const at = [s * 0.03 * H, ny, P(Math.PI, -0.5)[2] - 0.01 * H];
    K.bone('hair_' + S, { parent: 'chest', pos: [at[0] - J[0], at[1] - J[1], at[2] - J[2]] });
    F.J['hair_' + S] = at; bones.push('hair_' + S);
  }
  // (the bones at every level, the same skeleton for all three; the locks themselves not at LOD 2)
  if (lod === 2) return bones;
  const n = L(lod, o.n || 9, 4);
  const c = DR.face.hair.col, mat = K.M.custom({ name: 'court.hairlock.' + c.join('_'), color: (c[0] << 16) | (c[1] << 8) | c[2], rough: 0.8, bump: 2, layer: lay(K, 'cloth'), rep: [1, 4], side: 'double' });
  const wts = (i, x, y) => { const k = sm((ny + 0.01 * H - y) / (0.05 * H)), l = sm(0.5 + x / (0.05 * H)); return { head: 1 - k, hair_L: k * l, hair_R: k * (1 - l) }; };
  for (let i = 0; i < n; i++) {
    // (spread over the back of the head, the outer ones shorter, each given its own length, curl and lie)
    const u = n === 1 ? 0 : i / (n - 1) * 2 - 1, th = Math.PI + u * A + (R() - 0.5) * 0.12, len = (o.drop || 0.2) * H * (1 - 0.3 * u * u) * (0.85 + 0.3 * R());
    const surf = [0.62, 0.38, 0.12, -0.18, -0.42].map((ph) => P(th, ph)), last = surf[surf.length - 1];
    const out = [Math.sin(th), 0, Math.cos(th)], off = (o.off ?? 0.03) * H, curl = (R() - 0.5) * 0.03 * H;
    // (lifted a hair's breadth off the painted hair, so the lock lies on it, not in it)
    const lifted = surf.map((p, k) => [p[0] + out[0] * 0.003 * H * (1 + k * 0.4), p[1], p[2] + out[2] * 0.003 * H * (1 + k * 0.4)]);
    const free = [0.35, 0.7, 1].map((t) => [last[0] * (1 + 0.5 * t) + out[0] * off * t + curl * t * t, last[1] - len * t, last[2] + out[2] * off * Math.min(1, t * 1.6) - 0.004 * H * t]);
    const pts = [...lifted, ...free], w = (o.w || 0.016) * H * (0.8 + 0.4 * R());
    const g = strip(K, pts, (t) => w * (1 - 0.75 * t * t) * (t < 0.08 ? 0.6 + 5 * t : 1), { steps: L(lod, o.steps || 14, 4), cols: lod === 0 ? 2 : 1, cup: 0.35, side: [Math.cos(th), 0, -Math.sin(th)] });
    K.skin(g, mat, wts, { label: 'hair' });
  }
  return bones;
}

// [faces9] Long loose hair in a few large masses (the Archer's; 30 Dec, the owner: the face and hair must be "a more
// believable design"; the nine thin locks before this were flat boards from the side and one slab from behind). Each
// mass is a broad ribbon with a body: domed across (its middle stands off the head by its thickness, its edges turn
// in under their neighbours), wrapped round the skull where it lies on it and cupped round the neck where it hangs,
// swelling over the nape and drawn to a blunt end. Three of them, each two strands with a shallow groove between:
// one down the middle of the back from the crown and one over each of its edges, starting right behind the ear's
// rim, so the ears stand clear in front of the hair. They lie on the hair-covered
// skull WITHOUT the ear (hair passes behind an ear, not over it). Colour: the kind's hair colour in the shade, with
// lighter strokes along the strands (vertex colours; the grain layer runs along the ribbon). On the head above the
// nape; below it on the two hair bones (hair_L, hair_R on the chest) that swingCloth streams back in the run.
// Returns the bones made. o: { drop (H below the nape the longest falls), off (H the fall stands off the back), seed }.
// LOD 0 three masses of seven corners across (288 triangles, the hanging part seen from both sides), LOD 1 three
// of three across (36), none at LOD 2 (the painted hair).
export function hairMasses(F, FG, lod, DR, o = {}) {
  const { K, H } = F, THREE = K.THREE, map = SF.headMap(FG), R = rng(o.seed || 11), HD = DR.spec.head, O = [0, 0.566, 0.002];
  const ny = map(SF.headPoint(FG, Math.PI, -0.5).p)[1], nz = map(SF.headPoint(FG, Math.PI, -0.5).p)[2], J = F.J.chest, bones = [];
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const at = [s * 0.03 * H, ny, nz - 0.01 * H];
    K.bone('hair_' + S, { parent: 'chest', pos: [at[0] - J[0], at[1] - J[1], at[2] - J[2]] });
    F.J['hair_' + S] = at; bones.push('hair_' + S);
  }
  if (lod === 2) return bones;
  // the skull under the hair at a direction, out by off along the direction from the head's middle, the ear taken off
  const skull = (th, ph, off) => {
    let p = SF.headPoint(FG, th, ph).p;
    if (HD && HD.lm.ear && Math.abs(p[0]) > 0.018) { let z0 = p[2], e = 0; for (let k = 0; k < 3; k++) { e = HD.lm.ear(z0, p[1])[0]; z0 = p[2] + 0.25 * e; } if (e > 0) p = [p[0] - Math.sign(p[0]) * e, p[1], z0]; }
    const d = [p[0] - O[0], p[1] - O[1], p[2] - O[2]], l = Math.hypot(...d) || 1;
    return [p[0] + d[0] / l * off, p[1] + d[1] / l * off, p[2] + d[2] / l * off];
  };
  const c = DR.face.hair.col, hi = [Math.min(255, c[0] * 1.9 + 6), Math.min(255, c[1] * 1.8 + 4), Math.min(255, c[2] * 1.7 + 3)];
  const matOf = (side) => K.M.custom({ name: 'court.hairmass.' + c.join('_') + (side ? '.2' : ''), color: (Math.round(hi[0]) << 16) | (Math.round(hi[1]) << 8) | Math.round(hi[2]), rough: 0.62, bump: 1.2, layer: lay(K, 'grain'), rep: [2, 3], side: side ? 'double' : 'front' });
  const wts = (i, x, y) => { const k = sm((ny + 0.01 * H - y) / (0.05 * H)), l = sm(0.5 + x / (0.05 * H)); return { head: 1 - k, hair_L: k * l, hair_R: k * (1 - l) }; };
  const dome = (u) => Math.pow(Math.max(0, 1 - u * u), 0.6), nc = lod === 0 ? 6 : 2, sc = H / 0.7;
  // a mass: th (the angle of its middle at the root), rows on the head [phi, the angle it turns to by there, half
  // width (radians), tiles off the skull at its edge, thickness], then the fall: len, w (half width at the end), out;
  // part: where across it (-1..1) the shallow groove between its two strands runs
  const MASSES = [
    { th: Math.PI, part: 0.06, head: [[0.86, 0, 0.30, -0.0012, 0.0016], [0.56, 0, 0.54, 0.0006, 0.0046], [0.24, 0, 0.68, 0.001, 0.0064], [-0.02, 0, 0.74, 0.0012, 0.0068], [-0.2, 0, 0.72, 0.0016, 0.0064]], len: 1, w: 1.04, out: 0.5, sway: 0 },
    ...[1, -1].map((s) => ({ th: s * 2.3, part: -0.3 * s, head: [[0.74, 0, 0.2, -0.001, 0.0016], [0.48, 0.02, 0.36, 0.003, 0.0048], [0.2, 0.04, 0.4, 0.0042, 0.0062], [-0.02, 0.04, 0.39, 0.0046, 0.0062], [-0.2, 0.04, 0.37, 0.0048, 0.0058]], len: 0.95, w: 1.12, out: 0.62, sway: s * 0.7 })),
  ];
  const strokes = (u, m, v) => 0.5 + 0.5 * sm((Math.sin(u * 5.3 + m * 2.1 + 0.9 * Math.sin(v * 2.6 + m)) - 0.25) / 0.7);
  MASSES.forEach((M, mi) => {
    const rows = [], sgn = Math.sign(M.th) || 1, hr = lod === 0 ? M.head : [M.head[0], M.head[2], M.head[4]];
    const lobe = (u) => (lod === 0 ? 1 - 0.24 * Math.exp(-(((u - M.part) / 0.16) ** 2)) : 1);
    for (const [ph, turn, al, off, tk] of hr) rows.push({ free: 0, pts: Array.from({ length: nc + 1 }, (_, k) => { const u = k / nc * 2 - 1; return map(skull(M.th + sgn * turn + u * al, ph, Math.abs(u) === 1 ? Math.min(off, -0.0004) + (off > 0 ? 0.3 * off : 0) : off + tk * dome(u) * lobe(u))); }) });
    // the fall: from the last row on the head, down and a little out, cupped round the neck and back
    const last = rows[rows.length - 1].pts, C0 = last[nc / 2], Sx = [last[nc][0] - last[0][0], 0, last[nc][2] - last[0][2]], sl = Math.hypot(...Sx) || 1, S = Sx.map((v) => v / sl), w0 = sl / 2;
    let N = [-S[2], 0, S[0]]; { const mo = map(O); if (N[0] * (C0[0] - mo[0]) + N[2] * (C0[2] - mo[2]) < 0) N = N.map((v) => -v); }
    // (the hair leaves the head at the back of the skull, where it is widest, and hangs from there: its length is
    //  measured from the nape all the same)
    const len = (C0[1] - ny) + (o.drop || 0.2) * H * M.len * (0.94 + 0.12 * R()), off = (o.off ?? 0.03) * H * M.out, tkL = hr[hr.length - 1][4] * sc, nf = lod === 0 ? 4 : 1;
    for (let j = 1; j <= nf; j++) {
      // [faces10] (the falls overlap at their edges and keep their width to the hem, so from behind they hang as one
      //  curtain: narrowed at the hem and longest in their middles, they had parted into three pointed tails; their
      //  edges shaded less down the fall, where a dark edge drew the parting between them)
      const t = j / nf, w = w0 * (1 + 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.4)) - (1 - M.w) * Math.pow(t, 1.6)) * (j === nf ? 0.97 : 1), tk = tkL * (1 - 0.6 * t) * (j === nf ? 0.4 : 1);
      const ob = off * (Math.min(1, t * 1.7) - 0.3 * t * t), Cc = [C0[0] + N[0] * ob + S[0] * M.sway * 0.02 * H * t * t, C0[1] - len * t, C0[2] + N[2] * ob + S[2] * M.sway * 0.02 * H * t * t - 0.004 * H * t];
      // (the hem broken: each lock's end a little longer or shorter than its neighbour's, the whole a level line)
      const hem = (k) => { const v = Math.sin((k + 1) * 12.9898 + mi * 78.233) * 43758.5453; return v - Math.floor(v); };
      rows.push({ free: 1, pts: Array.from({ length: nc + 1 }, (_, k) => { const u = k / nc * 2 - 1, b = tk * dome(u) * lobe(u) - 0.22 * w * u * u * (1 - 0.5 * t); return [Cc[0] + S[0] * w * u + N[0] * b, Cc[1] - (j === nf ? H * (0.002 + 0.009 * hem(k)) : 0), Cc[2] + S[2] * w * u + N[2] * b]; }) });
    }
    // two pieces: the part on the head (seen from outside only) and the hanging part (from both sides), sharing a row
    const piece = (r0, r1, side) => {
      const pos = [], uv = [], col = [], idx = [], W = nc + 1;
      for (let i = r0; i <= r1; i++) rows[i].pts.forEach((p, k) => {
        const u = k / nc * 2 - 1, v = i / (rows.length - 1), s = strokes(u, mi * 1.7, v * 6), root = 0.62 + 0.38 * sm(v / 0.3), edge = 1 - (0.3 - 0.2 * sm((v - 0.35) / 0.3)) * u * u;
        const kk = (0.3 + 0.62 * s * s) * root * edge * (0.86 + 0.14 * lobe(u));
        pos.push(...p); uv.push(k / nc, v * 2); col.push(kk * (0.74 + 0.26 * s), kk * (0.72 + 0.28 * s), kk * (0.72 + 0.28 * s));
      });
      for (let i = 0; i < r1 - r0; i++) for (let k = 0; k < nc; k++) { const q = i * W + k; idx.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      // (wound to face out from the head)
      { const a = rows[r0].pts[0], b2 = rows[r0].pts[nc], c2 = rows[r0 + 1].pts[0], n = [(c2[1] - a[1]) * (b2[2] - a[2]) - (c2[2] - a[2]) * (b2[1] - a[1]), (c2[2] - a[2]) * (b2[0] - a[0]) - (c2[0] - a[0]) * (b2[2] - a[2]), (c2[0] - a[0]) * (b2[1] - a[1]) - (c2[1] - a[1]) * (b2[0] - a[0])], mo = map(O);
        if (n[0] * (a[0] - mo[0]) + n[1] * (a[1] - mo[1]) + n[2] * (a[2] - mo[2]) < 0) { const ix = g.index.array; for (let t = 0; t < ix.length; t += 3) { const x = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = x; } } }
      g.computeVertexNormals();
      K.skin(g, matOf(side), wts, { label: 'hair' });
    };
    piece(0, hr.length - 1, 0); piece(hr.length - 1, rows.length - 1, 1);
  });
  return bones;
}

// [faces8, faces9] The hunter's horned brow band (the Archer's; 30 Dec, the owner: "make archers horn things on their
// head a headband/brace. it can go behind their hair on the back", then: "I also don't want the backwards horns gone,
// add them to the headband"): a strap of russet leather round the brow at the hairline, rising a little over the
// temples and running back above the ears until the loose hair covers it, and on each temple a horn mounted ON it:
// its root bound to the strap with a band of dark hide and two lashings of sinew, and from there a slim horn swept
// back along the head beside the hair: a tapering curve with a ridge along its upper side and a darker, worn tip,
// under half as thick and as long as the horns she had (they stuck out like handles), ending level with the back of
// the skull. One geometry a side with its colours in the vertices. o: { y (the band's height at the brow, base space),
// w (its width), reach (radians from the front it runs to), at (the angle of the horns' mounts) }.
// LOD 0 about 410 triangles, LOD 1 the strap and three-sided horns (48), LOD 2 the horns alone (24).
export function browBand(K, FG, lod, o = {}) {
  const THREE = K.THREE, map = SF.headMap(FG), reach = o.reach || 2.05, y0 = o.y || 0.5952, w = o.w || 0.0054, a0 = o.at || 1.24;
  // the band's middle line: its height by the angle from the front, and the place on the head at that height
  const yOf = (a) => y0 - 0.0015 * sm(a / 0.6) - 0.007 * sm((a - 0.9) / 1.1);
  const atB = (th, y, off) => {
    let lo = -0.3, hi = 1.2; for (let k = 0; k < 24; k++) { const c = (lo + hi) / 2; if (SF.headPoint(FG, th, c).p[1] < y) lo = c; else hi = c; }
    const { p, n } = SF.headPoint(FG, th, (lo + hi) / 2); return { b: [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off], n };
  };
  const at = (th, y, off) => map(atB(th, y, off).b);
  if (lod < 2) {
    // a strip round the head: rows across it [share of the half width up or down, tiles off the head]
    const pos = [], idx = [], n = lod === 0 ? 22 : 6, rows = lod === 0 ? [[-1, 0.0002], [-0.55, 0.0014], [0.55, 0.0014], [1, 0.0002]] : [[-1, 0.0009], [1, 0.0009]], R = rows.length;
    for (let i = 0; i <= n; i++) { const th = -reach + 2 * reach * i / n, a = Math.abs(th), hw = w * (1 - 0.35 * sm((a - 1.5) / 0.5)) / 2; for (const [v, off] of rows) pos.push(...at(th, yOf(a) + v * hw, off)); }
    // (wound to face out from the head: the strap is seen from outside only)
    const cen = map([0, 0.566, 0.002]), flip = (() => { const a = pos.slice(0, 3), b = pos.slice(3, 6), c = pos.slice(R * 3, R * 3 + 3), n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]; return n[0] * (a[0] - cen[0]) + n[1] * (a[1] - cen[1]) + n[2] * (a[2] - cen[2]) < 0; })();
    for (let i = 0; i < n; i++) for (let r = 0; r + 1 < R; r++) { const q = i * R + r; if (flip) idx.push(q, q + R, q + 1, q + 1, q + R, q + R + 1); else idx.push(q, q + 1, q + R, q + 1, q + R + 1, q + R); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    K.mesh(g, K.M.custom({ name: 'court.browband', color: 0x6a4127, rough: 0.7 }), { bone: 'head', space: 'model', label: 'browband' });
  }
  // the horns, their collars and lashings: rings of corners along a curve, the first corner of each ring on the ridge
  const BONE = [1, 0.95, 0.82], HIDE = [0.19, 0.125, 0.085], SINEW = [0.56, 0.42, 0.26], WORN = [0.34, 0.25, 0.18];
  const mat = K.M.custom({ name: 'court.bandhorn', color: 0xefe6cc, rough: 0.46, layer: lay(K, 'grain'), bump: 0.4, rep: [1, 3] });
  for (const sd of [1, -1]) {
    const B = atB(sd * a0, yOf(a0), 0.0032), ng = lod === 0 ? 5 : 3, pos = [], col = [], uv = [], idx = [];
    const P = (dx, dy, dz) => new THREE.Vector3(B.b[0] + sd * dx, B.b[1] + dy, B.b[2] + dz);
    const curve = new THREE.CatmullRomCurve3([P(-0.0012, -0.0016, 0.0042), P(0, 0, 0), P(0.0030, 0.0060, -0.012), P(0.0052, 0.0112, -0.028), P(0.0052, 0.0142, -0.044), P(0.0036, 0.0148, -0.057)], false, 'centripetal');
    const t0 = curve.getUtoTmapping(0, 0.0045), out = new THREE.Vector3(sd * 0.75, 0.66, 0).normalize();
    // rings [where along the curve 0..1 (from the mount), radius, colour]
    const rad = (t) => 0.0046 * Math.pow(1 - t, 0.72) * (1 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 2.2))) + 0.00035;
    // (the root is the horn's own pale bone with a thin band of hide at its foot and two lashings round it: a dark
    //  collar there read, end on from the front, as a stump on each temple)
    const rings = lod === 0
      ? [[-0.012, 0.0004, BONE], [-0.01, 0.0046, HIDE], [0.012, 0.0049, HIDE], [0.013, rad(0.013), BONE], [0.04, rad(0.04), BONE], [0.041, rad(0.041) + 0.0005, SINEW], [0.056, rad(0.056) + 0.0005, SINEW], [0.057, rad(0.057), BONE], [0.075, rad(0.075), BONE], [0.076, rad(0.076) + 0.0005, SINEW], [0.091, rad(0.091) + 0.0005, SINEW], [0.092, rad(0.092), BONE],
        [0.3, rad(0.3), BONE], [0.52, rad(0.52), BONE], [0.72, rad(0.72), [0.8, 0.73, 0.6]], [0.88, rad(0.88), WORN], [1, 0.0003, WORN]]
      : lod === 1 ? [[0, 0.0048, BONE], [0.12, rad(0.12), BONE], [0.6, rad(0.6) * 1.1, BONE], [1, 0.0003, WORN]] : [[0, 0.0052, BONE], [0.5, rad(0.5) * 1.15, BONE], [1, 0.0004, WORN]];
    rings.forEach(([t, r, c], i) => {
      const u = t0 + (1 - t0) * Math.max(0, t), C = curve.getPoint(Math.min(1, u)), T = curve.getTangent(Math.min(1, Math.max(0.001, u)));
      if (t < 0) C.addScaledVector(T, t * 0.07);
      const U = out.clone().addScaledVector(T, -out.dot(T)).normalize(), S = new THREE.Vector3().crossVectors(T, U);
      for (let k = 0; k < ng; k++) {
        const a = 2 * Math.PI * k / ng, rr = r * (k === 0 && lod === 0 && c !== HIDE && c !== SINEW && t > 0.1 ? 1.3 : 1), q = C.clone().addScaledVector(U, Math.cos(a) * rr).addScaledVector(S, Math.sin(a) * rr * 0.86);
        pos.push(...map([q.x, q.y, q.z])); uv.push(k / ng, t * 2); const lt = k === 0 ? 1.06 : k === 1 || k === ng - 1 ? 0.96 : 0.84; col.push(Math.min(1, c[0] * lt), Math.min(1, c[1] * lt), Math.min(1, c[2] * lt));
      }
      if (i > 0) for (let k = 0; k < ng; k++) { const a = (i - 1) * ng + k, b = (i - 1) * ng + (k + 1) % ng, c2 = a + ng, d = b + ng; if (sd > 0) idx.push(a, c2, b, b, c2, d); else idx.push(a, b, c2, b, d, c2); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    K.mesh(g, mat, { bone: 'head', space: 'model', label: 'bandhorn' });
  }
}
// [faces10] The hunter's horn circlet (the Archer's; 30 Dec, the owner: "The archer headware make it one solid piece
// instead of a band and make the things going backwards longer"): ONE carved piece of horn, a half-crown that sits on
// the brow and the temples and runs on back past them into two long swept prongs, the band and the prongs the same
// piece (no strap, no lashings, nothing stuck on). It is one sweep of a carved section along one line: from the tip
// of the left prong forward over the ear and the temple, round the brow, and back to the tip of the right; flat and
// low where it lies on the head, thickening and rounding at the temple where it leaves the head, tapering to a point
// behind it, high enough over the hair that it is seen from straight ahead as two points rising behind the head.
// Along its outer face a carved ridge with a line of inlay, so it reads as worked. Its colours are in the vertices
// (the horn paler at the root, darker at the tips: paler further at LOD 1 and 2, where a prong is a pixel or two wide
// and its pale length is all that shows of it). o: { design: one of CIRCLETS }.
// LOD 0 a section of eleven corners on 21 rings (440 triangles), LOD 1 three corners on 11 (60), LOD 2 three on 7 (36).
export const CIRCLETS = {
  // pale horn darkening to the tips, a dark inlaid groove; a plain band rising to prongs swept back and up
  horn: { y0: 0.5935, drop: 0.0052, h: 0.0080, t: 0.0024, peak: 0, tip: [0.0205, 0.6235, -0.080], mid: [0.0262, 0.6045, -0.031], rr: 0.0042, blade: 1,
    col: [0.92, 0.85, 0.69], tipC: [0.34, 0.25, 0.18], inlay: [0.24, 0.17, 0.12] },
  // black bog oak with a pale bone inlay, a leaf's point over the brow, the prongs higher and pale at their tips
  oak: { y0: 0.5945, drop: 0.0058, h: 0.0072, t: 0.0024, peak: 0.0075, tip: [0.0185, 0.6285, -0.073], mid: [0.0258, 0.6075, -0.030], rr: 0.0035, blade: 1,
    col: [0.25, 0.18, 0.13], tipC: [0.78, 0.72, 0.58], inlay: [0.88, 0.83, 0.68] },
  // pale bone inlaid with the Court's green, the prongs flat blades, long and low, swept straight back
  blade: { y0: 0.5930, drop: 0.0048, h: 0.0088, t: 0.0022, peak: 0.0025, tip: [0.0225, 0.6145, -0.083], mid: [0.0268, 0.6015, -0.032], rr: 0.0042, blade: 0.5,
    col: [0.90, 0.86, 0.74], tipC: [0.55, 0.47, 0.36], inlay: [0.17, 0.38, 0.27] },
};
export function hornCirclet(K, FG, lod, o = {}) {
  const THREE = K.THREE, map = SF.headMap(FG), D = Object.assign({}, CIRCLETS[o.design || 'horn'], o), aT = 1.28;
  const atB = (th, y, off) => {
    let lo = -0.3, hi = 1.2; for (let k = 0; k < 24; k++) { const c = (lo + hi) / 2; if (SF.headPoint(FG, th, c).p[1] < y) lo = c; else hi = c; }
    const { p, n } = SF.headPoint(FG, th, (lo + hi) / 2); return { b: [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off], n };
  };
  // the line, the right half (+x) from the brow's middle to the tip: on the head round the brow to the temple (its
  // height falling by drop), then free of it over the ear and the hair to the tip
  const yb = (a) => D.y0 - D.drop * sm(a / aT);
  const pts = [];
  for (let k = 0; k <= 8; k++) { const a = aT * k / 8; pts.push(atB(a, yb(a), D.t * 0.55).b); }
  { const e = atB(1.72, yb(aT) + 0.0035, 0.0045).b; pts.push(e); }
  pts.push(D.mid, [(D.mid[0] + D.tip[0]) / 2 + 0.0004, (D.mid[1] + D.tip[1]) / 2 + 0.0008, (D.mid[2] + D.tip[2]) / 2], D.tip);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  // the temple's place along the line (where the piece leaves the head)
  const len = curve.getLength(), lens = curve.getLengths(400), uT = (() => { const L8 = pts.slice(0, 9).reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0); return L8 / len; })();
  const NR = lod === 0 ? 11 : lod === 1 ? 6 : 4;
  // (rings spaced evenly along the line, a little closer toward the tip, where it turns and narrows)
  const us = Array.from({ length: NR }, (_, i) => { const x = i / (NR - 1); return x * (1.15 - 0.15 * x); });
  // the section: [out along N, up along B] in units of the half thickness and half height; which corners are inlay
  const SEC = lod === 0 ? [[0.82, 0, 1], [0.86, 0.13, 1], [0.98, 0.22, 0], [0.62, 0.52, 0], [0.05, 0.95, 0], [-1, 0.45, 0], [-1, -0.45, 0], [0.05, -0.95, 0], [0.62, -0.52, 0], [0.98, -0.22, 0], [0.86, -0.13, 1]]
    : [[1, 0, 0], [-0.8, 0.9, 0], [-0.8, -0.9, 0]];
  // (LOD 0: a groove carved along the middle of the outer face between two raised lips, the inlay laid in it: the
  //  groove's three corners take the inlay's colour; the section's last corner closes onto the first)
  const ns = SEC.length, half = [];
  let N = null;
  for (let i = 0; i < NR; i++) {
    const u = us[i], t = curve.getUtoTmapping(u), P = curve.getPoint(t), T = curve.getTangent(t).normalize();
    if (!N) { N = new THREE.Vector3(0, 0.15, 1).normalize(); }
    // (the frame carried along the line: the outward direction turned with the tangent, never twisting)
    N.addScaledVector(T, -N.dot(T)).normalize();
    const B = new THREE.Vector3().crossVectors(N, T).normalize(); if (B.y < 0) B.negate();
    const free = sm((u - uT) / 0.12), tipT = Math.max(0, (u - uT) / (1 - uT));
    // half height and half thickness: the band's flat section, rounding into the prong's, tapering to the tip
    const taper = Math.pow(Math.max(0, 1 - tipT), 0.8), peak = D.peak * Math.exp(-((u / 0.07) ** 2));
    const hh = ((D.h * (1 - free) + D.rr * 2 * D.blade * free) * (i === NR - 1 ? 0.06 : taper) + peak) / 2;
    const ht = ((D.t * (1 - free) + D.rr * 2 * free) * (i === NR - 1 ? 0.06 : taper)) / 2;
    const lift = peak / 2;
    const ring = [];
    for (const [a, b, inl] of SEC) {
      const q = P.clone().addScaledVector(N, a * ht).addScaledVector(B, b * hh + lift * (b > 0 ? 1 : 0.0));
      const dark = sm((tipT - (lod === 0 ? 0.55 : 0.75)) / (lod === 0 ? 0.45 : 0.25)), base = D.col.map((c, k) => c + (D.tipC[k] - c) * dark);
      const lit = a > 0.5 ? 1.04 : a < -0.5 ? 0.8 : 0.94;
      const c = inl && lod === 0 && tipT < 0.75 ? D.inlay : base.map((x) => Math.min(1, x * lit));
      ring.push({ p: [q.x, q.y, q.z], c });
    }
    half.push(ring);
  }
  // both halves (the left the right's mirror), the brow's middle ring shared
  const pos = [], col = [], idx = [], rows = [];
  const putRow = (ring, sx) => { const base = pos.length / 3; for (const { p, c } of ring) { pos.push(...map([p[0] * sx, p[1], p[2]])); col.push(...c); } return base; };
  for (let i = NR - 1; i >= 1; i--) rows.push(putRow(half[i], -1));
  for (let i = 0; i < NR; i++) rows.push(putRow(half[i], 1));
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < ns; k++) {
    const a = rows[r] + k, b = rows[r] + (k + 1) % ns, c = rows[r + 1] + (k + 1) % ns, d = rows[r + 1] + k;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  // (wound to face out: tested on the brow's middle ring against the outward direction)
  { const r0 = rows[NR - 1], A0 = pos.slice(r0 * 3, r0 * 3 + 3), B0 = pos.slice((r0 + 1) * 3, (r0 + 1) * 3 + 3), C0 = pos.slice((r0 + ns + 1) * 3, (r0 + ns + 1) * 3 + 3);
    const u = [B0[0] - A0[0], B0[1] - A0[1], B0[2] - A0[2]], w = [C0[0] - A0[0], C0[1] - A0[1], C0[2] - A0[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[2] < 0) { const ix = g.index.array; for (let t = 0; t < ix.length; t += 3) { const x = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = x; } } }
  g.computeVertexNormals();
  K.mesh(g, K.M.custom({ name: 'court.circlet', color: 0xffffff, rough: 0.4, layer: lay(K, 'grain'), bump: 0.35, rep: [1, 4] }), { bone: 'head', space: 'model', label: 'circlet' });
  return { uT, len };
}
const cl01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
