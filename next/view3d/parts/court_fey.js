// The fey figure: a body and head built on a humanoid skeleton (the names of view3d/anim/humanoid.js by default),
// armour and trim sets laid over it, and the Court's weapons on the grip bones.
//
// The body reads its proportions from the skeleton itself (K.restWorld of each bone is the joint), so any figure the
// humanoid rig sizes gets a body that fits it. Limbs are soft: each tube is skinned to its own bone and, near the
// joint, to the one above, so elbows and knees bend without a crease. Grip frames (prop_L / prop_R) are the
// humanoid's: origin at the palm's centre, +z along the gripped bar toward the thumb, +y back toward the wrist.
import { TAU, PI, clamp, lerp, smooth, rng, L, CPAL, Batch, sweep, strip, col, mixc, paintVC, skinGeo, geom, displace, noise3, fbm3, begin, inParent } from './court_base.js';
import { mats } from './court_mat.js';

export const HUMANOID = {
  pelvis: 'pelvis', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head',
  uarm_L: 'uarm_L', farm_L: 'farm_L', hand_L: 'hand_L', uarm_R: 'uarm_R', farm_R: 'farm_R', hand_R: 'hand_R',
  thigh_L: 'thigh_L', shin_L: 'shin_L', foot_L: 'foot_L', toe_L: 'toe_L', thigh_R: 'thigh_R', shin_R: 'shin_R', foot_R: 'foot_R', toe_R: 'toe_R',
};
const LAB = (n) => 'court.' + n;
function V(K, a) { return new K.THREE.Vector3(...a); }
// a joint's rest position in model space
function J(K, b) { return new K.THREE.Vector3().setFromMatrixPosition(K.restWorld(b)); }
function has(K, b) { return K.bones.some((x) => x.name === b); }
// a soft limb tube from joint A (bone a's head) to joint B: own bone `a`, blended with `parent` near A
function limb(K, a, parent, A, B, r0, r1, mat, color, o = {}) {
  const lod = K.lod, g = sweep(K, [A.toArray(), A.clone().lerp(B, 0.5).add(V(K, o.bow || [0, 0, 0])).toArray(), B.toArray()], (t) => lerp(r0, r1, t) * (1 + (o.bulge || 0) * Math.sin(t * PI)), { seg: L(lod, 8, 5, 4), steps: L(lod, 5, 2, 1), flat: o.flat || 0, cap: o.cap ?? lod === 0 });
  paintVC(K, g, color);
  const AB = B.clone().sub(A), l2 = AB.lengthSq(), bl = o.blend ?? 0.22;
  K.skin(g, mat, (i, x, y, z) => { const t = clamp(((x - A.x) * AB.x + (y - A.y) * AB.y + (z - A.z) * AB.z) / l2, 0, 1), w = smooth(t / bl); return parent && w < 1 ? { [a]: 0.5 + 0.5 * w, [parent]: 0.5 - 0.5 * w } : { [a]: 1 }; }, { label: o.label || LAB('feyBody') });
}

// ---------------------------------------------------------------- body and head
// feyBody(K, { bones (names, HUMANOID by default), boots (true when feyBoots will cover the shins and feet), skin (hex), build: 'slim' | 'lithe' | 'broad', head: true, hair:
// 'crop' | 'long' | 'braid' | 'none', hairColor, eyes (glow hex), ears (length, tiles) }): a fey body, long-limbed and
// narrow-waisted, the pale skin a little cool, eyes that glow faintly (strongly at night). Head parts go on the head
// bone, the torso is skinned pelvis / spine / chest. Returns { sockets: { crown, back, belt, eyes }, bones: {} }.
export function feyBody(K, o = {}) {
  const N = Object.assign({}, HUMANOID, o.bones), lod = K.lod, M = mats(K), sk = col(K, o.skin ?? CPAL.skin);
  const P = {}; for (const k in N) if (has(K, N[k])) P[k] = J(K, N[k]);
  const wide = { slim: 1, lithe: 0.92, broad: 1.18 }[o.build || 'slim'];
  const hipW = Math.abs(P.thigh_L.x - P.thigh_R.x) * 0.5, shW = Math.abs(P.uarm_L.x - P.uarm_R.x) * 0.5, hgt = P.head.y;
  // torso: rings from the crotch to the neck; the waist narrow, the chest deep
  const r = (y, rx, ry, z = 0) => ({ p: [P.pelvis.x, y, P.pelvis.z + z], rx: rx * wide, ry: ry * wide });
  const yP = P.pelvis.y, yC = P.chest.y, yN = P.neck.y;
  const rings = [r(yP - hgt * 0.075, hipW * 0.6, hipW * 0.45), r(yP - hgt * 0.03, hipW * 1.35, hipW * 0.95), r(yP + hgt * 0.03, hipW * 1.3, hipW * 0.9),
    r(lerp(yP, yC, 0.6), hipW * 1.05, hipW * 0.78, 0.004), r(yC, shW * 0.78, hipW * 1.0, 0.008), r(lerp(yC, yN, 0.6), shW * 0.92, hipW * 0.95, 0.002), r(yN - hgt * 0.01, shW * 0.55, hipW * 0.6, -0.004), r(yN + hgt * 0.02, hipW * 0.42, hipW * 0.42, 0)];
  const tg = skinGeo(K, rings, { seg: L(lod, 14, 8, 6), steps: L(lod, 16, 6, 3) });
  paintVC(K, tg, sk);
  const yS = P.spine.y;
  K.skin(tg, M.skin(), (i, x, y) => {
    if (y < yS) { const k = smooth((y - yP) / (yS - yP)); return { [N.pelvis]: 1 - k * 0.5, [N.spine]: k * 0.5 }; }
    if (y < yC) { const k = smooth((y - yS) / (yC - yS)); return { [N.spine]: 1 - k * 0.5, [N.chest]: k * 0.5 + 0.0001 }; }
    const k = smooth((y - (yN - hgt * 0.01)) / (hgt * 0.03)); return k > 0 ? { [N.chest]: 1 - k, [N.neck]: k } : { [N.chest]: 1 };
  }, { label: LAB('feyBody') });
  // limbs
  const rA = hgt * 0.038 * wide, rL = hgt * 0.055 * wide;
  for (const s of ['L', 'R']) {
    const sd = s === 'L' ? 1 : -1;
    limb(K, N['uarm_' + s], N.chest, P['uarm_' + s], P['farm_' + s], rA * 1.05, rA * 0.85, M.skin(), sk, { bulge: 0.12 });
    limb(K, N['farm_' + s], N['uarm_' + s], P['farm_' + s], P['hand_' + s], rA * 0.85, rA * 0.6, M.skin(), sk, { bulge: 0.1 });
    limb(K, N['thigh_' + s], N.pelvis, P['thigh_' + s], P['shin_' + s], rL * 1.1, rL * 0.72, M.skin(), sk, { bulge: 0.1 });
    if (!o.boots) limb(K, N['shin_' + s], N['thigh_' + s], P['shin_' + s], P['foot_' + s], rL * 0.72, rL * 0.42, M.skin(), sk, { bulge: 0.14, bow: [0, 0, -rL * 0.3] });
    else limb(K, N['shin_' + s], N['thigh_' + s], P['shin_' + s], P['shin_' + s].clone().lerp(P['foot_' + s], 0.3), rL * 0.72, rL * 0.62, M.skin(), sk, { blend: 0.5 });
    // hand: a slim mitten along the bone's direction with a thumb; foot: a long narrow wedge to the toe
    const hA = P['hand_' + s], fA = P['farm_' + s], dir = hA.clone().sub(fA).normalize(), hl = hgt * 0.075;
    const Bh = new Batch(K);
    const hg = sweep(K, [hA.toArray(), hA.clone().addScaledVector(dir, hl * 0.55).toArray(), hA.clone().addScaledVector(dir, hl).toArray()], (t) => rA * lerp(0.75, 0.35, t), { seg: L(lod, 8, 4, 3), steps: L(lod, 3, 1, 1), flat: 0.45, cap: lod < 2 });
    Bh.add(hg, M.skin(), { color: sk });
    if (lod < 1) Bh.add(sweep(K, [hA.toArray(), hA.clone().addScaledVector(dir, hl * 0.3).add(V(K, [0, 0, rA * 1.1])).toArray()], [rA * 0.3, rA * 0.2], { seg: 4, steps: 2 }), M.skin(), { color: sk });
    Bh.flush({ bone: N['hand_' + s], m: K.restWorld(N['hand_' + s]).invert(), label: LAB('feyBody') });
    const ft = P['foot_' + s], toe = P['toe_' + s] || ft.clone().add(V(K, [0, -ft.y * 0.6, hgt * 0.1]));
    const toeTip = toe.clone().add(V(K, [0, 0, hgt * 0.04])); toeTip.y = hgt * 0.012;
    const fg = sweep(K, [ft.toArray(), [lerp(ft.x, toe.x, 0.5), hgt * 0.02, lerp(ft.z, toe.z, 0.5)], toeTip.toArray()], (t) => rL * lerp(0.5, 0.28, t), { seg: L(lod, 8, 4, 3), steps: L(lod, 4, 2, 1), flat: 0.4 });
    paintVC(K, fg, sk);
    if (!o.boots) K.mesh(fg, M.skin(), { bone: N['foot_' + s], space: 'model', label: LAB('feyBody') });
  }
  let head = {};
  if (o.head !== false) head = feyHead(K, Object.assign({}, o, { bone: N.head }));
  const back = J(K, N.chest).add(V(K, [0, 0, -hipW * 1.1]));
  return { sockets: Object.assign({ back: back.toArray(), belt: [P.pelvis.x, yP + hgt * 0.03, P.pelvis.z] }, head.sockets || {}), bones: {} };
}
// feyHead(K, { bone ('head'), skin, hair, hairColor, eyes, ears, size }): a narrow fey head, sharp chin, long swept
// ears, almond eyes that glow, and the hair style. Built from a deformed sphere in model space round the head joint.
export function feyHead(K, o = {}) {
  const T = K.THREE, lod = K.lod, M = mats(K), b = o.bone || 'head', c = J(K, b), sk = col(K, o.skin ?? CPAL.skin);
  const R = o.size || 0.048, B = new Batch(K);
  // skull: a sphere drawn out at the back, narrowed to a pointed chin
  const g = new T.SphereGeometry(R, L(lod, 14, 8, 6), L(lod, 10, 6, 3));
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const down = clamp(-y / R), fwd = clamp(z / R);
    x *= 0.82 * (1 - down * 0.45 * (0.6 + fwd * 0.4)); z *= 1.06; y *= 1.12;
    if (y < 0) z += down * fwd * R * 0.18;                       // the jaw runs forward to the chin
    if (y > 0 && z < 0) z *= 1.12;                                 // and the skull back
    P.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const y0 = R * 1.0;                                              // the head joint sits under the skull
  B.add(g, M.skin(), { pos: [0, y0, R * 0.12], color: sk });
  // ears: long, swept back and up
  const earL = o.ears ?? R * 1.3;
  for (const sd of [1, -1]) {
    B.add(strip(K, [[sd * R * 0.75, y0 + R * 0.1, -R * 0.05], [sd * (R * 0.75 + earL * 0.5), y0 + R * 0.3, -R * 0.3], [sd * (R * 0.75 + earL), y0 + R * 0.55, -R * 0.6]], (t) => R * 0.28 * (1 - t) + 0.002, { steps: L(lod, 3, 2, 1), side: [0, 1, 0], cup: 0.4 }), M.skin(), { color: sk.clone().multiplyScalar(0.95) });
    // eyes: an almond of fey light
    if (lod < 2) B.add(new T.SphereGeometry(R * 0.16, L(lod, 8, 4, 3), L(lod, 5, 2, 2)), M.glow(o.eyes ?? CPAL.fey, 0.6, 2.4), { pos: [sd * R * 0.36, y0 + R * 0.12, R * 0.98], scale: [1.4, 0.55, 0.5] });
  }
  // hair
  const hc = col(K, o.hairColor ?? 0xe8dcc0), hs = o.hair || 'long';
  if (hs !== 'none') {
    const cap = new T.SphereGeometry(R * 1.07, L(lod, 14, 6, 5), L(lod, 8, 3, 2), 0, TAU, 0, PI * 0.55);
    B.add(cap, M.hair(), { pos: [0, y0 + R * 0.08, R * 0.04], rot: [-0.35, 0, 0], scale: [0.9, 1.1, 1.18], color: hc });
    if (hs === 'long' || hs === 'braid') {
      const fall = hs === 'long' ? [[0, y0 + R * 0.6, -R * 0.7], [0, y0 - R * 0.4, -R * 1.25], [0, y0 - R * 2.2, -R * 1.3], [0, y0 - R * 3.2, -R * 1.15]] : [[0, y0 + R * 0.4, -R * 0.95], [0, y0 - R * 1.0, -R * 1.2], [0, y0 - R * 2.6, -R * 1.0]];
      B.add(hs === 'long' ? strip(K, fall, (t) => R * lerp(0.8, 0.45, t), { steps: L(lod, 5, 3, 2), cols: L(lod, 3, 2, 1), side: [1, 0, 0], cup: 0.5 }) : sweep(K, fall, [R * 0.3, R * 0.14], { seg: L(lod, 6, 4, 3), steps: L(lod, 8, 4, 2), rough: 0.25, nfreq: 30 }), M.hair([1, 4]), { color: hc });
    }
  }
  B.flush({ bone: b, m: new T.Matrix4().makeTranslation(0, 0, 0), label: LAB('feyHead') });
  return { sockets: { crown: [0, y0 + R * 1.2, 0], eyes: [0, y0 + R * 0.12, R], hood: [0, y0 + R * 0.4, -R * 0.4] }, bones: {} };
}

// ---------------------------------------------------------------- armour and trim sets
// leafScale(K, { bones, build (as feyBody's), pieces: ['cuirass', 'skirt', 'pauldrons', 'bracers', 'greaves'], color, trim (team dye on
// lacing and the sash: true), lacing }): laced leaf-scale armour. The cuirass is a shell over the torso painted with
// overlapping lamellae; the skirt hangs in four tassets that follow the thighs; pauldrons are three stacked leaf
// plates on each upper arm. Returns { sockets: {}, bones: {} }.
export function leafScale(K, o = {}) {
  const N = Object.assign({}, HUMANOID, o.bones), lod = K.lod, M = mats(K), pieces = o.pieces || ['cuirass', 'skirt', 'pauldrons'];
  const P = {}; for (const k in N) if (has(K, N[k])) P[k] = J(K, N[k]);
  const hgt = P.head.y, hipW = Math.abs(P.thigh_L.x - P.thigh_R.x) * 0.5, shW = Math.abs(P.uarm_L.x - P.uarm_R.x) * 0.5, ac = col(K, o.color ?? 0x7a8a52);
  const yP = P.pelvis.y, yS = P.spine.y, yC = P.chest.y, yN = P.neck.y, z0 = P.pelvis.z, x0 = P.pelvis.x, wide = { slim: 1, lithe: 0.92, broad: 1.18 }[o.build || 'slim'];
  const torsoW = (x, y) => y < yS ? { [N.pelvis]: 0.5, [N.spine]: 0.5 } : y < yC ? { [N.spine]: 1 - smooth((y - yS) / (yC - yS)) * 0.5, [N.chest]: 0.0001 + smooth((y - yS) / (yC - yS)) * 0.5 } : { [N.chest]: 1 };
  const k = 1.12;
  if (pieces.includes('cuirass')) {
    const r = (y, rx, ry, z = 0) => ({ p: [x0, y, z0 + z], rx: rx * k * wide, ry: ry * k * wide });
    const rings = [r(yP + hgt * 0.035, hipW * 1.32, hipW * 0.92), r(lerp(yP, yC, 0.6), hipW * 1.08, hipW * 0.82, 0.004), r(yC, shW * 0.8, hipW * 1.04, 0.008), r(lerp(yC, yN, 0.65), shW * 0.9, hipW * 0.95, 0.002)];
    const g = skinGeo(K, rings, { seg: L(lod, 16, 8, 6), steps: L(lod, 8, 3, 1), uRep: 3, vRep: 14 });
    paintVC(K, g, ac);
    K.skin(g, M.lamella(), (i, x, y) => torsoW(x, y), { label: LAB('leafScale') });
    // the sash: a band of the owner's dye across the waist, knotted on the hip
    if (o.trim !== false) {
      const sg = skinGeo(K, [r(yP + hgt * 0.025, hipW * 1.4, hipW * 1.0), r(yP + hgt * 0.06, hipW * 1.34, hipW * 0.96)], { seg: L(lod, 16, 8, 6), steps: 1, uRep: 4, vRep: 4 });
      paintVC(K, sg, 0xffffff); K.skin(sg, M.dye('cloth'), () => ({ [N.pelvis]: 1 }), { label: LAB('leafScale') });
    }
  }
  if (pieces.includes('skirt')) {
    // four tassets: front and back on the pelvis, the sides following the thighs
    const yTop = yP + hgt * 0.03, len = hgt * 0.17;
    for (let q = 0; q < 4; q++) {
      const a = q * PI / 2 + PI / 2, cx = Math.cos(a), cz = Math.sin(a), w = hipW * (q % 2 ? 0.95 : 1.15);
      const rr = (y, s) => [x0 + cx * hipW * 1.42 * s * wide, y, z0 + cz * hipW * 1.0 * s * wide];
      const g = strip(K, [rr(yTop, 1), rr(yTop - len * 0.5, 1.12), rr(yTop - len, 1.22)], (t) => w * (1 + t * 0.15), { steps: L(lod, 3, 2, 1), cols: L(lod, 3, 2, 1), side: [-cz, 0, cx], cup: 0.35, uv: [0, 0, 1.5, 3] });
      paintVC(K, g, ac.clone().multiplyScalar(0.92));
      const side = q === 1 ? 'L' : q === 3 ? 'R' : null;
      K.skin(g, M.lamella([1, 1]), (i, x, y) => { const t = clamp((yTop - y) / len); return side ? { [N.pelvis]: 1 - t * 0.7, [N['thigh_' + side]]: t * 0.7 + 0.0001 } : { [N.pelvis]: 1 }; }, { label: LAB('leafScale') });
    }
  }
  if (pieces.includes('pauldrons')) {
    for (const s of ['L', 'R']) {
      const sd = s === 'L' ? 1 : -1, A = P['uarm_' + s], Bt = P['farm_' + s], B = new Batch(K);
      for (let j = 0; j < L(lod, 3, 1, 0); j++) {
        const t = 0.05 + j * 0.16, p = A.clone().lerp(Bt, t);
        const g = new K.THREE.SphereGeometry(hgt * 0.06 * (1 - j * 0.12), L(lod, 8, 6, 5), L(lod, 4, 2, 2), 0, TAU, 0, PI * 0.42);
        B.add(g, M.lamella([2, 1]), { pos: [p.x + sd * hgt * 0.01, p.y + hgt * 0.012, p.z], rot: [0, 0, -sd * (0.5 + j * 0.15)], scale: [1, 0.55, 1.05], color: ac.clone().multiplyScalar(1 - j * 0.06) });
      }
      B.flush({ bone: N['uarm_' + s], m: K.restWorld(N['uarm_' + s]).invert(), label: LAB('leafScale') });
    }
  }
  if (pieces.includes('bracers') && lod < 2) for (const s of ['L', 'R']) limb(K, N['farm_' + s], null, P['farm_' + s].clone().lerp(P['hand_' + s], 0.35), P['hand_' + s].clone().lerp(P['farm_' + s], 0.05), hgt * 0.036, hgt * 0.03, M.leather(), col(K, CPAL.leather), { label: LAB('leafScale') });
  if (pieces.includes('greaves')) for (const s of ['L', 'R']) limb(K, N['shin_' + s], null, P['shin_' + s].clone().lerp(P['foot_' + s], 0.1), P['shin_' + s].clone().lerp(P['foot_' + s], 0.7), hgt * 0.046, hgt * 0.034, M.lamella([1, 2]), ac, { label: LAB('leafScale') });
  return { sockets: {}, bones: {} };
}
// feyBoots(K, { bones, color, cuff: true }): soft wrapped boots to below the knee with a turned leaf cuff
export function feyBoots(K, o = {}) {
  const N = Object.assign({}, HUMANOID, o.bones), lod = K.lod, M = mats(K), c = col(K, o.color ?? CPAL.leather);
  for (const s of ['L', 'R']) {
    const S = J(K, N['shin_' + s]), F = J(K, N['foot_' + s]), hgt = J(K, N.head).y, top = S.clone().lerp(F, 0.25);
    limb(K, N['shin_' + s], null, top, F.clone().add(V(K, [0, -hgt * 0.01, 0])), hgt * 0.037, hgt * 0.027, M.leather(), c, { label: LAB('feyBoots'), cap: false });
    const toe = J(K, N['toe_' + s]), tip = toe.clone().add(V(K, [0, 0, hgt * 0.045])); tip.y = hgt * 0.014;
    const g = sweep(K, [F.clone().add(V(K, [0, -hgt * 0.005, -hgt * 0.012])).toArray(), [toe.x, hgt * 0.024, toe.z], tip.toArray()], (t) => hgt * lerp(0.032, 0.018, t), { seg: L(lod, 8, 4, 3), steps: L(lod, 4, 2, 1), flat: 0.35, cap: lod < 2 });
    paintVC(K, g, c.clone().multiplyScalar(0.85)); K.mesh(g, M.leather(), { bone: N['foot_' + s], space: 'model', label: LAB('feyBoots') });
    if (o.cuff !== false && lod < 2) leafTrim(K, { bone: N['shin_' + s], center: top.toArray(), radius: hgt * 0.04, count: L(lod, 9, 6), size: hgt * 0.035, tilt: 0.7 });
  }
  return { sockets: {}, bones: {} };
}
// leafTrim(K, { bone, center (model space), radius, count, size, species ('broad' | 'gold'), tilt (outward lean),
// axis: [x,y,z] (the ring's axis) }): a ring of small leaf cards (a collar, a cuff, a belt edge)
export function leafTrim(K, o = {}) {
  const T = K.THREE, M = mats(K), n = o.count || 10, R = o.radius || 0.05, s = o.size || 0.03, c = V(K, o.center || [0, 0, 0]), A = { pos: [], nor: [], uv: [], cl: [], idx: [] };
  const ax = V(K, o.axis || [0, 1, 0]).normalize(), u = new T.Vector3().crossVectors(ax, Math.abs(ax.y) > 0.9 ? V(K, [1, 0, 0]) : V(K, [0, 1, 0])).normalize(), w = new T.Vector3().crossVectors(ax, u);
  const tint = col(K, o.tint ?? 0xffffff);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, out = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)), base = c.clone().addScaledVector(out, R);
    const dir = ax.clone().multiplyScalar(-Math.cos(o.tilt ?? 0.6)).addScaledVector(out, Math.sin(o.tilt ?? 0.6)).normalize(), side = new T.Vector3().crossVectors(dir, out).normalize(), st = A.pos.length / 3;
    for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { const p = base.clone().addScaledVector(side, x * s * 0.35).addScaledVector(dir, y * s); A.pos.push(p.x, p.y, p.z); A.nor.push(out.x, out.y, out.z); A.uv.push((x + 1) / 2, y); A.cl.push(tint.r, tint.g, tint.b); }
    A.idx.push(st, st + 1, st + 2, st + 1, st + 3, st + 2);
  }
  K.mesh(geom(K, A), M.leaf(o.species || 'broad'), { bone: o.bone, space: 'model', label: LAB('leafTrim') });
  return { sockets: {}, bones: {} };
}

// ---------------------------------------------------------------- weapons (in grip frames)
// feyBow(K, { bone ('prop_L'), string (the string bone, child of the bow hand, or null), length (tiles, tip to tip),
// team (a dyed grip wrap: true) }): a recurve of polished yew with horn tips, limbs along +-z, the belly toward +y
// (the archer), the back toward -y. The string runs tip to nock to tip; its nock vertex is skinned to the string
// bone so a draw pulls it. Returns { sockets: { nock, top, bottom, rest (arrow rest) }, bones: { string } }.
export function feyBow(K, o = {}) {
  const lod = K.lod, M = mats(K), Ln = o.length || 0.5, h = Ln / 2, bone = o.bone || 'prop_L', B = new Batch(K);
  // the limb: back toward -y at the grip's ends, the tips recurving to +y
  const lp = (z) => { const t = Math.abs(z) / h; return [0, -0.045 * Math.sin(t * PI * 0.8) * h / 0.25 * 0.5 + 0.02 * smooth((t - 0.8) / 0.2), z]; };
  const pts = []; for (let i = -6; i <= 6; i++) pts.push(lp(i / 6 * h));
  B.add(sweep(K, pts, (t) => 0.009 * (1 - Math.abs(t - 0.5) * 1.1) + 0.004 + (Math.abs(t - 0.5) < 0.08 ? 0.004 : 0), { seg: L(lod, 6, 4, 3), steps: L(lod, 24, 8, 4), flat: 0.35, up: [1, 0, 0], cap: lod === 0 }), M.polished(), { color: CPAL.yew });
  if (lod < 2) B.add(sweep(K, [[0, -0.004, -0.04], [0, -0.004, 0.04]], 0.014, { seg: L(lod, 6, 4, 3), steps: 1, cap: lod === 0 }), o.team === false ? M.leather() : M.dye('cord'), {});
  if (lod < 1) for (const sd of [1, -1]) B.add(new K.THREE.ConeGeometry(0.006, 0.03, 5), M.horn(), { pos: lp(sd * h * 1.02), rot: [sd > 0 ? 0.3 : PI - 0.3, 0, 0], color: CPAL.horn });
  B.flush({ bone, label: LAB('feyBow') });
  const top = lp(h), bot = lp(-h), nock = [0, top[1] + 0.07, 0];
  const strB = o.string === undefined ? 'string' : o.string;
  const sg = sweep(K, [top, nock, bot], 0.0016, { seg: 3, steps: 2, cap: false, tension: 0 });
  paintVC(K, sg, 0xe8e0d0);
  if (strB && has(K, strB)) {
    const m = K.restWorld(bone); sg.applyMatrix4(m);
    const tw = V(K, top).applyMatrix4(m), bw = V(K, bot).applyMatrix4(m), nw = V(K, nock).applyMatrix4(m);
    K.skin(sg, M.cord(), (i, x, y, z) => { const p = V(K, [x, y, z]), d = Math.min(p.distanceTo(tw), p.distanceTo(bw)), dn = p.distanceTo(nw), w = d / (d + dn + 1e-6); return { [bone]: 1 - w + 0.0001, [strB]: w }; }, { label: LAB('feyBow') });
  } else K.mesh(sg, M.cord(), { bone, label: LAB('feyBow') });
  return { sockets: { nock, top, bottom: bot, rest: [0, 0.005, 0.03] }, bones: { string: strB } };
}
// thornArrow(K, { bone, pos, rot, length, team (dyed fletching) }): a reed shaft along +z from the nock at the origin,
// a long thorn for a head and three fletching vanes. Returns { sockets: { nock, tip } }.
export function thornArrow(K, o = {}) {
  const Pt = begin(K, o, 'thornArrow'), lod = Pt.lod, M = mats(K), len = o.length || 0.32, B = new Batch(K);
  B.add(sweep(K, [[0, 0, 0], [0, 0, len]], 0.0032, { seg: L(lod, 5, 4, 3), steps: 1 }), M.wood([1, 6]), { color: CPAL.withyPeeled });
  B.add(new K.THREE.ConeGeometry(0.006, 0.05, L(lod, 6, 4, 3)), M.horn(), { pos: [0, 0, len + 0.022], rot: [PI / 2, 0, 0], color: 0x3a2a22 });
  if (lod < 2) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; B.add(strip(K, [[0, 0, 0.015], [0, 0, 0.07]], (t) => 0.008 * (0.5 + t * 0.6), { steps: 1, side: [Math.cos(a), Math.sin(a), 0] }), o.team === false ? M.linen() : M.dye('cloth'), { pos: [Math.cos(a) * 0.006, Math.sin(a) * 0.006, 0] }); }
  B.flush(Pt);
  return { sockets: { nock: inParent(Pt, [0, 0, 0]), tip: inParent(Pt, [0, 0, len + 0.05]) }, bones: {} };
}
// quiver(K, { bone ('pack'), pos, rot, arrows (count), length, team }): a bark-and-leather quiver, mouth up (+y), the
// fletched ends of thorn arrows showing, a dyed band and strap stubs. Returns { sockets: { mouth } }.
export function quiver(K, o = {}) {
  const Pt = begin(K, Object.assign({ bone: 'pack' }, o), 'quiver'), lod = Pt.lod, M = mats(K), len = o.length || 0.24, r = 0.026, B = new Batch(K);
  B.add(K.lathe([[r * 0.8, 0], [r * 1.02, len * 0.5], [r * 1.15, len]], L(lod, 10, 6, 5)), M.bark('birch', [1, 2]), {});
  if (lod < 2) B.add(K.cyl(r * 1.18, r * 1.18, 0.02, L(lod, 10, 6, 5), lod > 0), o.team === false ? M.leather() : M.dye('hide'), { pos: [0, len * 0.75, 0] });
  const n = L(lod, o.arrows || 6, 3, 2), R = rng(5);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R(), x = Math.cos(a) * r * 0.55, z = Math.sin(a) * r * 0.55, h = len + 0.03 + R() * 0.03;
    B.add(sweep(K, [[x, len * 0.5, z], [x * 1.1, h, z * 1.1]], 0.003, { seg: 3, steps: 1, cap: false }), M.wood(), { color: CPAL.withyPeeled });
    if (lod < 1) for (let k = 0; k < 2; k++) B.add(strip(K, [[x * 1.1, h - 0.05, z * 1.1], [x * 1.1, h, z * 1.1]], 0.007, { steps: 1, side: [Math.cos(a + k * 1.6), 0, Math.sin(a + k * 1.6)] }), M.dye('cloth'), {});
  }
  B.flush(Pt);
  return { sockets: { mouth: inParent(Pt, [0, len, 0]) }, bones: {} };
}
// a haft along +z through the grip (z from -back to +front), shared by spear, staff and sickle
function haft(K, B, M, back, front, r, color) { B.add(sweep(K, [[0, 0, -back], [0.002, 0, (front - back) / 2], [0, 0, front]], r, { seg: L(K.lod, 7, 5, 3), steps: L(K.lod, 4, 2, 1), rough: 0.08, nfreq: 12 }), M.wood([1, 8]), { color }); }
// feySpear(K, { bone ('prop_R'), length, head: 'leaf' | 'thorn', team }): an ash haft with a moonsilver leaf blade
// (or a great thorn), a dyed binding and a leaf tassel under the head. Returns { sockets: { tip, butt } }.
export function feySpear(K, o = {}) {
  const Pt = begin(K, Object.assign({ bone: 'prop_R' }, o), 'feySpear'), lod = Pt.lod, M = mats(K), len = o.length || 0.95, front = len * 0.62, back = len - front, B = new Batch(K);
  haft(K, B, M, back, front, 0.0085, CPAL.sapwood);
  if (o.head === 'thorn') B.add(new K.THREE.ConeGeometry(0.014, 0.13, L(lod, 7, 5, 3)), M.horn(), { pos: [0, 0, front + 0.06], rot: [PI / 2, 0, 0], color: 0x3a2a22 });
  else B.add(K.lathe([[0.0001, 0], [0.018, 0.03], [0.022, 0.07], [0.0001, 0.15]], L(lod, 6, 4, 4)), M.moonsilver(), { pos: [0, 0, front], rot: [PI / 2, 0, 0], scale: [1, 1, 0.25] });
  B.add(K.cyl(0.011, 0.011, 0.04, L(lod, 7, 5, 3)), M.dye('cord'), { pos: [0, 0, front - 0.01], rot: [PI / 2, 0, 0] });
  B.flush(Pt);
  if (lod < 2) leafTrim(K, { bone: Pt.bone, center: new K.THREE.Vector3(0, 0, front - 0.03).applyMatrix4(Pt.m).applyMatrix4(K.restWorld(Pt.bone)).toArray(), radius: 0.012, count: L(lod, 6, 4), size: 0.04, tilt: 0.25, axis: new K.THREE.Vector3(0, 0, 1).transformDirection(K.restWorld(Pt.bone)).toArray() });
  return { sockets: { tip: inParent(Pt, [0, 0, front + 0.15]), butt: inParent(Pt, [0, 0, -back]) }, bones: {} };
}
// feyStaff(K, { bone ('prop_R'), length, head: 'crook' | 'forked' | 'orb', gem (glow hex), team }): a living staff of
// twisted wood: a shepherd's crook curling over a hanging lantern-gem, a forked head cradling a gem, or a knot of
// roots round an orb. Returns { sockets: { head (the gem), butt } }.
export function feyStaff(K, o = {}) {
  const Pt = begin(K, Object.assign({ bone: 'prop_R' }, o), 'feyStaff'), lod = Pt.lod, M = mats(K), len = o.length || 1.0, front = len * 0.6, back = len - front, B = new Batch(K);
  haft(K, B, M, back, front, 0.011, CPAL.oak);
  const kind = o.head || 'crook', gem = o.gem ?? CPAL.wisp, seg = { seg: L(lod, 6, 4, 3), steps: L(lod, 10, 5, 3), rough: 0.12, nfreq: 10 };
  let head;
  if (kind === 'crook') {
    B.add(sweep(K, [[0, 0, front - 0.02], [0, 0, front + 0.08], [0, 0.03, front + 0.14], [0, 0.08, front + 0.15], [0, 0.11, front + 0.11], [0, 0.1, front + 0.07]], [0.011, 0.006], seg), M.bark('oak', [1, 3]), { color: CPAL.oak });
    head = [0, 0.1, front + 0.045];
    B.add(sweep(K, [[0, 0.1, front + 0.07], [0, 0.1, front + 0.055]], 0.001, { seg: 3, steps: 1 }), M.cord(), {});
  } else if (kind === 'forked') {
    for (const sd of [1, -1]) B.add(sweep(K, [[0, 0, front - 0.02], [sd * 0.012, 0, front + 0.06], [sd * 0.035, 0, front + 0.12], [sd * 0.02, 0, front + 0.17]], [0.009, 0.003], seg), M.bark('oak', [1, 3]), { color: CPAL.oak });
    head = [0, 0, front + 0.11];
  } else {
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; B.add(sweep(K, [[0, 0, front - 0.02], [Math.cos(a) * 0.02, Math.sin(a) * 0.02, front + 0.05], [Math.cos(a) * 0.028, Math.sin(a) * 0.028, front + 0.1], [Math.cos(a + 0.8) * 0.008, Math.sin(a + 0.8) * 0.008, front + 0.14]], [0.006, 0.002], seg), M.bark('oak', [1, 3]), { color: CPAL.oak }); }
    head = [0, 0, front + 0.085];
  }
  B.add(new K.THREE.IcosahedronGeometry(kind === 'orb' ? 0.03 : 0.022, lod < 2 ? 1 : 0), M.crystal(gem, o.team ? 0.6 : 0), { pos: head });
  B.flush(Pt);
  const hw = inParent(Pt, head);
  K.light({ bone: Pt.bone, pos: hw, color: gem, size: 0.35, day: 0.15, night: 1.2, flicker: 0.1 });
  return { sockets: { head: hw, butt: inParent(Pt, [0, 0, -back]) }, bones: {} };
}
// feySickle(K, { bone ('prop_R'), size }): a moonsilver sickle on a short horn-wrapped grip, the blade curving
// forward and in. Returns { sockets: { tip } }.
export function feySickle(K, o = {}) {
  const Pt = begin(K, Object.assign({ bone: 'prop_R' }, o), 'feySickle'), lod = Pt.lod, M = mats(K), s = o.size || 1, B = new Batch(K);
  haft(K, B, M, 0.05 * s, 0.06 * s, 0.009 * s, CPAL.sapwood);
  const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI * 1.1; pts.push([0, -Math.sin(a) * 0.09 * s, 0.06 * s + (1 - Math.cos(a)) * 0.05 * s + Math.sin(a) * 0.02 * s]); }
  B.add(strip(K, pts, (t) => 0.012 * s * (1 - t * 0.85) + 0.001, { steps: L(lod, 10, 5, 3), side: [0, 0, 1], normal: [1, 0, 0] }), K.M.custom({ name: 'court.moonsilverBlade', color: 0xd4dae2, metal: 1, rough: 0.24, side: 'double', grime: 0.2 }), {});
  B.flush(Pt);
  return { sockets: { tip: inParent(Pt, pts[8]) }, bones: {} };
}
