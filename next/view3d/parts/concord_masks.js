// The Concord's respirators and the hats that go over them (27 Dec, the owner: "give them more of a gas mask style
// head"): the Flame Trooper's full-face respirator under a blackened fireman's helmet, the Marksman's half mask with
// one filter and a telescopic eyepiece. Fitted to the figure's own head (skin_dress.js headRing, at the base's
// heights, so it holds for every preset), all on the head bone in model space at rest.
//
//   import * as MK from '../parts/concord_masks.js';
//   MK.fullMask(K, FG, lod, { mat, rim, lens, canister })   the hood of rubberised canvas over the whole head, round
//                                                            glass eyepieces in brass rims, a snout canister; returns
//                                                            the canister's outlet (model space) for a hose
//   MK.halfMask(K, FG, lod, { mat, rim, canister, side })   a moulded cup over nose and mouth, one filter at the cheek
//   MK.fireHelmet(K, FG, lod, { steel, comb, brass })       dome, short peak, long flared neck guard, the comb on top
//   MK.eyepiece(K, FG, lod, { rim, lens, side })            a telescopic monocle on its arm, down over one eye
//   MK.fieldCap(K, FG, lod, { crown, band, peak })          a soft peaked cap, its crown full and pulled forward
//   MK.corrugated(K, pts, r, mat, weights, o)               a ribbed hose through model-space points, skinned
//   MK.shellGeo(THREE, rows, sg, a0, a1, closedTop)          a shell through elliptical rows (the hats' and masks' maker)
import * as SD from './skin_dress.js';

const PI = Math.PI;
const EYB = SD.Y.eye, CAPB = SD.Y.cap;
// the head's section at a base height, scaled out to a shell `g` times as wide plus `add`
const ring = (FG, yb) => SD.headRing(FG, yb);
const putH = (K, geo, mat, label) => K.mesh(geo, mat, { bone: 'head', space: 'model', pos: [0, 0, 0], label });

// a shell through rings: rows [{ y, rx, rz, cz, fwd (front bulge), lift (front raised) }] round angles a0..a1 (0 the
// front, positive to the figure's left); closed (a full turn) or open (a sheet)
export function shellGeo(THREE, rows, sg, a0 = -PI, a1 = PI, closedTop = false) {
  const full = a1 - a0 > 2 * PI - 1e-6, n = full ? sg : sg + 1, pos = [], idx = [];
  for (const r of rows) for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / sg, s = Math.sin(a), c = Math.cos(a), fr = Math.max(0, c) ** 2;
    pos.push(s * r.rx, r.y + (r.lift || 0) * fr, r.cz + c * r.rz + (r.fwd || 0) * fr);
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < sg; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n;
    idx.push(a, b, c, b, d, c);
  }
  if (closedTop) {
    const t = rows[rows.length - 1], k = pos.length / 3;
    pos.push(0, t.y + (t.dome || 0), t.cz);
    for (let i = 0; i < sg; i++) idx.push((rows.length - 1) * n + i, (rows.length - 1) * n + (i + 1) % n, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// the face's front at a base height (its z on the centre line, the shell's offset added)
function frontZ(FG, yb, g, add) { const R = ring(FG, yb); return R.cz + R.rz * g + add; }

// The full-face respirator: a hood of black rubberised canvas over the whole head from the jaw to the cap line (a
// helmet goes over its top), swelling forward over the mouth into the canister's seat; two round eyepieces of glass
// in brass rims, set a little apart and turned outward, catching the light (and lit faintly from within at night, so
// the eyes read in the dark); a snout canister below them pointing down and forward, banded in brass.
export function fullMask(K, FG, lod, o = {}) {
  const THREE = K.THREE, M = K.M, sg = [14, 7, 5][lod];
  const g = 1.08, add = 0.002;
  const lv = lod === 0 ? [0.52, 0.53, 0.54, 0.55, 0.561, 0.574, CAPB + 0.001]
    : lod === 1 ? [0.522, 0.546, CAPB + 0.001] : [0.524, CAPB + 0.001];
  const rows = lv.map((yb) => {
    const R = ring(FG, yb), mouth = Math.exp(-(((yb - 0.546) / 0.014) ** 2));
    // under the jaw the shell is gathered in to the neck; over the mouth it stands out for the canister's seat
    const low = yb < 0.53 ? 0.9 : 1;
    return { y: R.y, rx: (R.rx * g + add) * low * (1 + 0.06 * mouth), rz: (R.rz * g + add) * low, cz: R.cz, fwd: 0.007 * mouth };
  });
  putH(K, shellGeo(THREE, rows, sg), o.mat, 'mask');
  // the eyepieces: on the shell at the eyes' height, a little wider apart than the eyes
  const E = SD.eyeAt(FG), ye = E[1], Re = ring(FG, EYB), zf = Re.cz + Re.rz * g + add;
  const ex = Math.max(E[0] * 1.05, 0.016), er = lod === 0 ? 0.0105 : 0.012;
  for (const s of [-1, 1]) {
    const a = s * 0.42, z = Re.cz + Math.cos(Math.asin(Math.min(0.95, ex / (Re.rx * g + add)))) * (Re.rz * g + add) - 0.001;
    const at = { bone: 'head', space: 'model', label: 'eyepieces' };
    // (pushed out along the eyepiece's own axis, turned outward by a: the shell bulges round the eyes)
    const ax = [Math.sin(a), 0, Math.cos(a)], P = (k) => [s * ex + ax[0] * k, ye, z + ax[2] * k];
    if (lod === 0) K.mesh(K.cyl(er + 0.0028, er + 0.0028, 0.009, 10, true), o.rim, { ...at, pos: P(0.004), rot: [PI / 2, a, 0], order: 'YXZ' });
    K.mesh(new THREE.CircleGeometry(er * (lod === 0 ? 1 : 1.15), lod === 0 ? 10 : lod === 1 ? 6 : 4), o.lens, { ...at, pos: P(lod === 0 ? 0.0075 : 0.006), rot: [0, a, 0], shadow: false });
  }
  // the snout canister: from the mouth's seat, forward and down; its brass band, its dark perforated end
  const ym = ring(FG, 0.544).y, zm = frontZ(FG, 0.546, g, add) + 0.007, tilt = 0.75, cl = 0.034, cr = 0.0115;
  const dir = [0, -Math.sin(tilt), Math.cos(tilt)], mid = [0, ym + dir[1] * cl * 0.45, zm + dir[2] * cl * 0.45 - 0.002];
  K.mesh(K.cyl(cr, cr * 0.92, cl, [10, 6, 4][lod], true), o.canister, { bone: 'head', space: 'model', pos: mid, rot: [PI / 2 + tilt, 0, 0], label: 'canister' });
  if (lod === 0) {
    const band = [0, ym + dir[1] * cl * 0.62, zm + dir[2] * cl * 0.62 - 0.002];
    K.mesh(K.cyl(cr * 1.12, cr * 1.12, 0.006, 10, true), o.rim, { bone: 'head', space: 'model', pos: band, rot: [PI / 2 + tilt, 0, 0], label: 'canister' });
  }
  if (lod === 0) {
    const end = [0, ym + dir[1] * cl * 0.96, zm + dir[2] * cl * 0.96 - 0.002];
    K.mesh(new THREE.CircleGeometry(cr * 0.8, 8), o.grille || M.darkIron(), { bone: 'head', space: 'model', pos: end, rot: [tilt, 0, 0], label: 'canister' });
  }
  return { outlet: [0, ym + dir[1] * cl * 0.5 - 0.004, zm + dir[2] * cl * 0.5 - 0.012], at: mid, dir };
}

// The half mask: a moulded leather-and-rubber cup over the nose and mouth, held by a strap round the head, its one
// filter canister at the cheek on side `side` (1 the figure's left), angled down and back so it clears the stock.
export function halfMask(K, FG, lod, o = {}) {
  const THREE = K.THREE, sg = [10, 6, 4][lod], g = 1.07, add = 0.0025, side = o.side || 1;
  const lv = lod === 0 ? [0.527, 0.535, 0.543, 0.551, 0.559, 0.565] : lod === 1 ? [0.528, 0.546, 0.563] : [0.53, 0.562];
  const rows = lv.map((yb) => {
    const R = ring(FG, yb), nose = Math.exp(-(((yb - 0.55) / 0.012) ** 2));
    return { y: R.y, rx: R.rx * g + add, rz: R.rz * g + add, cz: R.cz, fwd: 0.004 * nose };
  });
  const span = 1.25;
  putH(K, shellGeo(THREE, rows, sg, -span, span), o.mat, 'mask');
  // the strap round the back of the head, from the cup's sides at the cheekbones
  if (lod < 2) {
    const R = ring(FG, 0.556), strap = [{ y: R.y - 0.003, rx: R.rx * 1.05 + 0.001, rz: R.rz * 1.05 + 0.001, cz: R.cz }, { y: R.y + 0.004, rx: R.rx * 1.05 + 0.001, rz: R.rz * 1.05 + 0.001, cz: R.cz }];
    putH(K, shellGeo(THREE, strap, lod === 0 ? 10 : 6, span - 0.1, 2 * PI - span + 0.1), o.strap || o.mat, 'mask');
  }
  // the filter: a squat canister on the cheek
  const R = ring(FG, 0.545), a = side * 0.95, x = Math.sin(a) * (R.rx * g + add), z = R.cz + Math.cos(a) * (R.rz * g + add);
  const nrm = [Math.sin(a), -0.35, Math.cos(a) * 0.6], len = Math.hypot(...nrm), n = nrm.map((v) => v / len), cl = 0.022, cr = 0.0105;
  const c = [x + n[0] * cl * 0.5, R.y - 0.003 + n[1] * cl * 0.5, z + n[2] * cl * 0.5];
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n));
  const e = new THREE.Euler().setFromQuaternion(q);
  K.mesh(K.cyl(cr, cr, cl, [10, 6, 4][lod], lod === 2), o.canister, { bone: 'head', space: 'model', pos: c, rot: [e.x, e.y, e.z], label: 'filter' });
  if (lod < 2) K.mesh(K.cyl(cr * 1.12, cr * 1.12, 0.005, lod === 0 ? 10 : 6, true), o.rim, { bone: 'head', space: 'model', pos: [c[0] + n[0] * cl * 0.3, c[1] + n[1] * cl * 0.3, c[2] + n[2] * cl * 0.3], rot: [e.x, e.y, e.z], label: 'filter' });
  return R;
}

// The fireman's helmet in blackened steel: a dome to just under the cap line, a short peak, a long neck guard flaring
// out behind (the brigade's pattern), and along the crown from brow to nape the raised comb, painted in the owner's
// colour: from the game camera, high above, the comb and the helmet's top are what shows of the head.
export function fireHelmet(K, FG, lod, o = {}) {
  const THREE = K.THREE, sg = [12, 8, 5][lod], R = ring(FG, CAPB - 0.002), b0 = R.y - 0.004, ch = R.top - b0 + 0.008, g = 1.13;
  const rows = (lod === 0 ? [[0, 1], [0.35, 1.02], [0.65, 0.92], [0.88, 0.66], [1, 0.3]] : lod === 1 ? [[0, 1], [0.6, 0.95], [1, 0.45]] : [[0, 1], [1, 0.55]])
    .map(([t, k]) => ({ y: b0 + ch * t, rx: (R.rx * g + 0.002) * k, rz: (R.rz * g + 0.002) * k, cz: R.cz - 0.002 }));
  rows[rows.length - 1].dome = 0.003;
  putH(K, shellGeo(THREE, rows, sg, -PI, PI, true), o.steel, 'helmet');
  // the brim: short over the brow, long and flared behind over the neck (a ring of rows dropping from the dome's rim)
  if (lod < 2) {
    const n = lod === 0 ? 16 : 8, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = -PI + 2 * PI * i / n, c = Math.cos(a), s = Math.sin(a), back = Math.max(0, -c) ** 1.5, out = 0.008 + 0.022 * back, drop = 0.004 + 0.02 * back;
      const rx = R.rx * g + 0.002, rz = R.rz * g + 0.002;
      pos.push(s * rx, b0 + 0.001, R.cz - 0.002 + c * rz, s * (rx + out), b0 - drop, R.cz - 0.002 + c * (rz + out));
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    putH(K, geo, o.brim || o.steel, 'helmet');
  }
  if (lod === 2) return { R, top: b0 + ch };
  // the comb: a raised fin along the crown from the brow to the nape, painted (team)
  const cw = 0.015, top = b0 + ch, len = (R.rz * g) * 2.05;
  const fin = new THREE.BufferGeometry(), N = lod === 0 ? 7 : 3, P = [], I = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = -PI * 0.47 + PI * 0.94 * t, z = R.cz - 0.002 + Math.sin(a) * len * 0.5, h = Math.cos(a);
    const y = b0 + ch * (0.3 + 0.7 * Math.pow(Math.max(0, h), 0.55)) + 0.002, hh = 0.007 + 0.011 * Math.pow(Math.max(0, h), 0.5);
    P.push(-cw / 2, y - 0.004, z, -cw / 2 * 0.7, y + hh, z, cw / 2 * 0.7, y + hh, z, cw / 2, y - 0.004, z);
  }
  for (let i = 0; i < N; i++) { const a = i * 4, b = a + 4; I.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3); }
  fin.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); fin.setIndex(I); fin.computeVertexNormals();
  putH(K, fin, o.comb, 'comb');
  // the brigade badge on the front, brass
  if (lod === 0) K.mesh(K.cyl(0.0085, 0.0085, 0.003, 8), o.brass, { bone: 'head', space: 'model', pos: [0, b0 + ch * 0.38, R.cz + R.rz * g + 0.003], rot: [PI / 2 - 0.25, 0, 0], label: 'helmet' });
  return { R, top };
}

// The soft field cap: a band of leather on the skull at the cap line, a full crown of wool above it, pulled forward and
// a little to one side, and a short stiff peak. The crown is the cap's colour (the Marksman's: the owner's), and from
// the game camera, high above, it is the largest thing on the head.
export function fieldCap(K, FG, lod, o = {}) {
  const THREE = K.THREE, sg = [14, 8, 5][lod], R = ring(FG, CAPB), b0 = R.y - 0.004, bh = 0.008, ch = R.top - b0 + 0.011, g = 1.07;
  const at = (t, k, f) => ({ y: b0 + t, rx: (R.rx * g + 0.001) * k, rz: (R.rz * g + 0.001) * k, cz: R.cz + f });
  if (lod < 2) putH(K, shellGeo(THREE, [at(0, 1, 0), at(bh, 1, 0)], sg), o.band, 'cap');
  const rows = lod === 0 ? [at(bh - 0.001, 0.99, 0), at(bh + ch * 0.3, 1.15, 0.008), at(bh + ch * 0.6, 1.18, 0.015), at(bh + ch * 0.82, 1.03, 0.017), at(ch + 0.002, 0.55, 0.015)]
    : lod === 1 ? [at(bh - 0.001, 0.99, 0), at(bh + ch * 0.55, 1.17, 0.013), at(ch + 0.002, 0.68, 0.015)] : [at(0, 1, 0), at(ch * 0.6, 1.15, 0.012), at(ch + 0.002, 0.6, 0.015)];
  rows[rows.length - 1].dome = 0.004;
  putH(K, shellGeo(THREE, rows, sg, -PI, PI, true), o.crown, 'cap');
  // the peak: a short half-disc over the brow, drooping
  const n = lod === 0 ? 8 : lod === 1 ? 4 : 3, pos = [], idx = [], depth = 0.022;
  for (let i = 0; i <= n; i++) {
    const a = -PI / 2 + PI * i / n, x = Math.sin(a), z = Math.cos(a), rx = R.rx * g * 0.95, rz = R.rz * g;
    pos.push(x * rx, b0 + 0.002, R.cz + z * rz, x * rx * 1.02, b0 - 0.006 * (0.4 + 0.6 * z), R.cz + z * (rz + depth * (0.35 + 0.65 * z)));
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const pk = new THREE.BufferGeometry(); pk.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pk.setIndex(idx); pk.computeVertexNormals();
  putH(K, pk, o.peak, 'cap');
  return R;
}

// The telescopic eyepiece: a short brass tube on a hinge at the headband's side, swung down over one eye (`side`: 1
// the figure's left; the Marksman shoots from the right, -1), its lens catching the light.
export function eyepiece(K, FG, lod, o = {}) {
  if (lod === 2) return;
  const E = SD.eyeAt(FG), s = o.side || -1, Re = ring(FG, EYB), z = Re.cz + Re.rz * 1.06 + 0.003;
  const at = { bone: 'head', space: 'model', label: 'eyepiece' };
  K.mesh(K.cyl(0.0075, 0.0085, 0.02, lod === 0 ? 10 : 6, false), o.rim, { ...at, pos: [s * E[0] * 1.05, E[1], z + 0.008], rot: [PI / 2, 0, 0] });
  K.mesh(new K.THREE.CircleGeometry(0.0072, lod === 0 ? 10 : 6), o.lens, { ...at, pos: [s * E[0] * 1.05, E[1], z + 0.0185], shadow: false });
  // its arm back to the hinge at the temple
  if (lod === 0) K.mesh(K.box(0.003, 0.003, 0.03, 0), o.rim, { ...at, pos: [s * (Re.rx * 1.07 + 0.002), E[1] + 0.006, Re.cz + Re.rz * 0.55], rot: [0.25, s * 0.3, 0] });
}

// A ribbed hose (rubber or canvas over a wire coil): a tube through model-space points whose radius swells and
// narrows along its length; weights(u) -> { bone: w } by the share of the length.
export function corrugated(K, pts, r, mat, weights, o = {}) {
  const THREE = K.THREE, curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const segs = o.segs || 24, radial = o.radial || 5, ribs = o.ribs || segs / 2, geo = new THREE.TubeGeometry(curve, segs, r, radial, false), P = geo.attributes.position;
  if (o.ribs !== 0) for (let k = 0; k <= segs; k++) {
    const u = k / segs, c = curve.getPointAt(u), f = 1 + 0.28 * Math.cos(u * ribs * 2 * PI);
    for (let j = 0; j <= radial; j++) { const i = k * (radial + 1) + j; P.setXYZ(i, c.x + (P.getX(i) - c.x) * f, c.y + (P.getY(i) - c.y) * f, c.z + (P.getZ(i) - c.z) * f); }
  }
  geo.computeVertexNormals();
  K.skin(geo, mat, (i) => weights(Math.floor(i / (radial + 1)) / segs), { label: o.label || 'hose' });
}
