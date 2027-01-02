// Steam Walker (Brass Concord): a copper boiler-hull on two reverse-jointed piston legs, twin autocannons on pitching
// side mounts. The whole machine is one skinned rig: every rigid part (hull, thigh, shin, hock, foot, each ram's
// cylinder and rod, each gun, barrel, muzzle flash and spent case) is a bone, and all parts that share a material are
// one SkinnedMesh, so the walker costs one draw call per material however many joints it has.
//
// Walk: phase = dist / stride. Each foot is down for DUTY of the cycle and slides back under the hull at exactly the
// walking speed while it is (2 A = DUTY x stride), then swings forward. The hull is placed first (bob, roll toward
// the planted leg, a little lean and twist); the hips are where the hull puts them; each leg is solved from hip to
// foot (the metatarsal's slant is chosen, then two-bone IK from hip to hock with the knee forward). The rams are
// re-aimed between their two anchors every frame, cylinder and rod sliding over each other.
// Guns: driven by st.anim === 'attack' || st.firing, alternate sides, 3.75 shots a second each (a whole number of
// 30 fps frames apart, so the flash shows on one frame per shot): barrel recoil, a flash with a halo, a spent case
// flung out sideways, and a small kick of the hull.
export const meta = { id: 'walker', name: 'Steam Walker', kind: 'unit', faction: 'concord', stride: 1.5, speed: 2.2 };

const TAU = Math.PI * 2;
const STRIDE = meta.stride, DUTY = 0.55, A = DUTY * STRIDE / 2, LIFT = 0.17;
const HY = 1.44;                        // the hull's centre above the ground
const LX = 0.37, HIPY = -0.44;          // the hips, in the hull's frame
const L1 = 0.36, L2 = 0.45, LM = 0.32, AH = 0.1;   // thigh, shin, metatarsal, ankle height
const GX = 0.45, GY = 0.0, GZ = 0.04;  // gun mounts, in the hull's frame
const FIRE = 3.75;                      // shots a second, each side

// the hull's outline along z: half width, half height
const HT = [[-0.46, 0.15, 0.15], [-0.43, 0.27, 0.27], [-0.34, 0.36, 0.355], [-0.18, 0.405, 0.395], [0.02, 0.415, 0.40],
  [0.2, 0.40, 0.385], [0.33, 0.35, 0.34], [0.42, 0.26, 0.26], [0.46, 0.14, 0.15]];
function hullR(z) {
  if (z <= HT[0][0]) return [HT[0][1], HT[0][2]];
  for (let i = 1; i < HT.length; i++) if (z <= HT[i][0]) { const a = HT[i - 1], b = HT[i], k = (z - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  const l = HT[HT.length - 1]; return [l[1], l[2]];
}

export function build(K, { team }) {
  const THREE = K.THREE, M = K.M, PAL = K.PAL, V3 = THREE.Vector3;
  const { clamp, lerp, smooth, fract, hash } = K;
  const root = new THREE.Group();

  // ------------------------------------------------------------------ the rig: bones, and parts gathered per material
  const bones = [];
  const bone = (parent, name) => { const b = new THREE.Bone(); b.name = name; (parent || root).add(b); bones.push(b); return b; };
  const parts = new Map();
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new V3();
  // a transform as a Matrix4: pos, rot (euler) or q (quaternion), scale
  function xf(o = {}) {
    if (o.q) _q.copy(o.q); else { _e.set(...(o.rot || [0, 0, 0])); _q.setFromEuler(_e); }
    const s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
    return new THREE.Matrix4().compose(new V3(...(o.pos || [0, 0, 0])), _q.clone(), _s.set(...s).clone());
  }
  // add a piece to bone b (in the bone's own frame); o.m: an extra frame applied after the piece's own transform
  function add(geo, mat, b, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const mm = xf(o);
    if (o.m) mm.premultiply(o.m);
    g.applyMatrix4(mm);
    const n = g.attributes.position.count, bi = bones.indexOf(b), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.clearGroups();
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push(g);
  }
  // rivets: small low domes (20 triangles each)
  const RIV = new THREE.SphereGeometry(1, 4, 2);
  const rivet = (p, r, b, mat) => add(RIV, mat || mBrass, b, { pos: p, scale: [r, r, r] });
  // a quaternion turning +y onto a direction
  const qUp = (d) => new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(...d).normalize());
  // a cylinder between two points
  function rod(a, b, r, mat, bn, seg = 10) {
    const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), L = d.length();
    add(K.cyl(r, r, L, seg), mat, bn, { pos: A.clone().addScaledVector(d, 0.5).toArray(), q: qUp(d.toArray()) });
  }

  // ------------------------------------------------------------------ materials
  const mCopper = M.copper(), mBrass = M.brass(), mPaint = M.paint(team), mDark = M.darkIron(), mIron = M.iron(), mSteel = M.steel();
  const mFace = M.bone({ rough: 0.4 });
  const mFire = new THREE.MeshStandardMaterial({ color: 0x1a0a04, roughness: 0.5, emissive: PAL.fire, emissiveIntensity: 2 });
  const mLamp = K.lampMat(PAL.lamp, 0.06, 3.6);
  const mFlash = M.glow(0xff9640, 3.2);

  // ------------------------------------------------------------------ bones
  const hull = bone(root, 'hull');
  const legs = [-1, 1].map((sd) => ({ sd, thigh: bone(root, 'thigh'), shin: bone(root, 'shin'), meta: bone(root, 'meta'), foot: bone(root, 'foot'),
    rams: [0, 1].map(() => ({ cyl: bone(root, 'ramC'), rod: bone(root, 'ramR') })) }));
  const guns = [-1, 1].map((sd) => { const mount = bone(hull, 'gun'); const barrel = bone(mount, 'barrel'); const flash = bone(barrel, 'flash'); const shell = bone(mount, 'shell'); return { sd, mount, barrel, flash, shell }; });

  // ------------------------------------------------------------------ hull surface helpers (hull frame)
  const hullP0 = (z, a) => { const [rx, ry] = hullR(z); return new V3(rx * Math.cos(a), ry * Math.sin(a), z); };
  function hullN(z, a) {
    const e = 0.003, dz = hullP0(z + e, a).sub(hullP0(z - e, a)), da = hullP0(z, a + e).sub(hullP0(z, a - e));
    const n = new V3().crossVectors(da, dz).normalize(), p = hullP0(z, a);
    if (n.x * p.x + n.y * p.y + n.z * p.z < 0) n.negate();
    return n;
  }
  const hullP = (z, a, off = 0) => hullP0(z, a).addScaledVector(hullN(z, a), off);
  // a grid surface fn(u, v) -> V3, wound so that it faces `out(u, v)` (a direction)
  function gridGeo(fn, nu, nv, out) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    const N = g.attributes.normal, o = out(0.5, 0.5), mid = Math.floor(nu / 2) * (nv + 1) + Math.floor(nv / 2);
    if (N.getX(mid) * o.x + N.getY(mid) * o.y + N.getZ(mid) * o.z < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    return g;
  }
  // an armour plate lying on the hull: z0..z1, angle a0..a1, standing `off` off the skin, `th` thick, edges chamfered
  function panel(z0, z1, a0, a1, off, th, mat, o = {}) {
    const ins = o.ins || 0.014, r = 0.4, dai = ins / r, nz = o.nz || 8, na = o.na || 10;
    const zc = (z0 + z1) / 2, ac = (a0 + a1) / 2, C = hullP(zc, ac, off);
    add(gridGeo((u, v) => hullP(lerp(z0 + ins, z1 - ins, u), lerp(a0 + dai, a1 - dai, v), off + th), nz, na, (u, v) => hullN(zc, ac)), mat, hull);
    const edge = (f) => gridGeo((u, w) => { const [z, a, zi, ai] = f(u); return hullP(lerp(z, zi, w), lerp(a, ai, w), off + th * w); }, f.n, 1,
      () => { const [z, a] = f(0.5); return hullP(z, a, off).sub(C); });
    const e1 = (u) => [z0, lerp(a0, a1, u), z0 + ins, lerp(a0 + dai, a1 - dai, u)]; e1.n = na;
    const e2 = (u) => [z1, lerp(a0, a1, u), z1 - ins, lerp(a0 + dai, a1 - dai, u)]; e2.n = na;
    const e3 = (u) => [lerp(z0, z1, u), a0, lerp(z0 + ins, z1 - ins, u), a0 + dai]; e3.n = nz;
    const e4 = (u) => [lerp(z0, z1, u), a1, lerp(z0 + ins, z1 - ins, u), a1 - dai]; e4.n = nz;
    for (const e of [e1, e2, e3, e4]) add(edge(e), o.edge || mat, hull);
    if (o.rivets) {          // a row of rivets just inside the chamfer
      const k = o.rivets, ri = 2.4 * ins, rai = ri / r;
      const zs = [z0 + ri, z1 - ri], as = [a0 + rai, a1 - rai];
      const nzr = Math.max(2, Math.round((z1 - z0) / k)), nar = Math.max(2, Math.round((a1 - a0) * r / k));
      for (let i = 0; i <= nzr; i++) for (const a of as) rivet(hullP(lerp(zs[0], zs[1], i / nzr), a, off + th).toArray(), 0.011, hull);
      for (let j = 1; j < nar; j++) for (const z of zs) rivet(hullP(z, lerp(as[0], as[1], j / nar), off + th).toArray(), 0.011, hull);
    }
  }
  // a raised band round the hull at z
  function band(zc, w, h, mat, rv) {
    const rings = [[zc - w / 2, 0], [zc - w / 2 + 0.004, h], [zc + w / 2 - 0.004, h], [zc + w / 2, 0]].map(([z, d]) => { const [rx, ry] = hullR(z); return { p: [0, 0, z], rx: rx + d, ry: ry + d }; });
    add(K.loft(rings, { seg: 32, caps: false, uRep: 4 }), mat, hull);
    if (rv) for (let i = 0; i < rv; i++) { const a = (i + 0.5) / rv * TAU; rivet(hullP(zc, a, h).toArray(), 0.01, hull); }
  }

  // ------------------------------------------------------------------ the hull: a copper boiler with painted armour
  add(K.loft(HT.map(([z, rx, ry]) => ({ p: [0, 0, z], rx, ry })), { seg: 32, uRep: 3, vRep: 1.5 }), mCopper, hull);
  const R_ = (a) => Math.PI - a;          // mirror an angle to the left side
  // painted armour: a helmet cowl over the top front, a pauldron above each gun, a side plate below each gun
  panel(-0.06, 0.37, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, 0.006, 0.026, mPaint, { rivets: 0.08, nz: 10, na: 14, edge: mSteel });
  for (const sd of [1, -1]) {
    const f = (a) => (sd > 0 ? a : R_(a)), lo = (a, b) => [Math.min(f(a), f(b)), Math.max(f(a), f(b))];
    const [p0, p1] = lo(0.16, 0.86), [s0, s1] = lo(-0.78, -0.17);
    panel(-0.18, 0.26, p0, p1, 0.024, 0.028, mPaint, { rivets: 0.085, edge: mSteel });
    panel(-0.20, 0.22, s0, s1, 0.006, 0.022, mPaint, { rivets: 0.085, edge: mSteel });
  }
  // the iron belly and chin
  panel(-0.30, 0.40, -Math.PI + 0.86, -0.84, 0.004, 0.016, mDark, { rivets: 0.1, nz: 10, na: 10 });
  panel(0.32, 0.445, -Math.PI + 0.55, -0.55, 0.022, 0.02, mDark, { rivets: 0.06, nz: 6, na: 12 });
  for (const sd of [-1, 1]) {           // two headlamps at the cowl's front corners
    const p = hullP(0.36, Math.PI / 2 - sd * 0.9, 0.035);
    add(K.cyl(0.042, 0.036, 0.07, 14), mBrass, hull, { pos: [p.x, p.y, p.z + 0.02], rot: [Math.PI / 2, 0, 0] });
    add(K.cyl(0.033, 0.033, 0.01, 14), mLamp, hull, { pos: [p.x, p.y, p.z + 0.056], rot: [Math.PI / 2, 0, 0] });
    add(new THREE.TorusGeometry(0.036, 0.007, 4, 10), mBrass, hull, { pos: [p.x, p.y, p.z + 0.057] });
  }
  // riveted butt straps where the copper front plates meet, running out from the viewport
  for (const a of [0.05, Math.PI - 0.05, -Math.PI / 2 - 0.75, -Math.PI / 2 + 0.75]) {
    panel(0.235, 0.43, a - 0.05, a + 0.05, 0.0, 0.006, mCopper, { nz: 5, na: 1, ins: 0.004 });
    for (let i = 0; i < 5; i++) rivet(hullP(0.25 + i * 0.042, a, 0.006).toArray(), 0.009, hull);
  }
  // brass hoops round the boiler at the back, and a seam band in front
  band(-0.255, 0.04, 0.014, mBrass, 22);
  band(-0.375, 0.03, 0.012, mBrass, 0);
    // the viewport: a riveted brass bezel and a glass that lights at night, under the cowl's brow
  const VY = 0.03, VR = 0.125;
  add(K.lathe([[VR + 0.04, -0.01], [VR + 0.04, 0.012], [VR + 0.025, 0.03], [VR, 0.03], [VR - 0.004, 0.0]], 28), mBrass, hull, { pos: [0, VY, 0.44], rot: [Math.PI / 2, 0, 0] });
  add(K.cyl(VR, VR, 0.02, 28), mLamp, hull, { pos: [0, VY, 0.455], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * TAU; rivet([Math.cos(a) * (VR + 0.024), VY + Math.sin(a) * (VR + 0.024), 0.468], 0.009, hull); }
  for (const y of [-0.04, 0.04]) add(K.box(2 * VR, 0.012, 0.02, 0), mDark, hull, { pos: [0, VY + y, 0.468] });   // the visor bars
  add(K.box(0.012, 2 * VR, 0.02, 0), mDark, hull, { pos: [0, VY, 0.47] });
  // the boiler's firebox door at the back: an iron door, glowing slots, brass hinges and a latch
  add(K.cyl(0.13, 0.13, 0.04, 24), mDark, hull, { pos: [0, -0.05, -0.465], rot: [Math.PI / 2, 0, 0] });
  add(new THREE.TorusGeometry(0.13, 0.014, 5, 20), mBrass, hull, { pos: [0, -0.05, -0.485] });
  for (const y of [-0.05, 0, 0.05]) add(K.box(0.15, 0.022, 0.02, 0), mFire, hull, { pos: [0, -0.05 + y, -0.488] });
  for (const y of [-0.075, -0.025, 0.025, 0.075]) add(K.box(0.17, 0.014, 0.016, 0), mDark, hull, { pos: [0, -0.05 + y, -0.494] });
  for (const y of [-0.09, -0.01]) add(K.cyl(0.016, 0.016, 0.04, 8), mBrass, hull, { pos: [-0.135, y, -0.475] });
  add(K.box(0.02, 0.06, 0.02, 0), mBrass, hull, { pos: [0.115, -0.05, -0.5] });
  // the smokestack: an iron flue with brass collars, a flared crown and a soot-black mouth
  const SZ = -0.27, SY0 = 0.30, SH = 0.44;
  add(K.lathe([[0, 0], [0.085, 0], [0.085, 0.05], [0.068, 0.07], [0.066, SH - 0.08], [0.09, SH - 0.03], [0.1, SH], [0.088, SH + 0.006], [0.07, SH - 0.02], [0.0, SH - 0.02]], 20), mDark, hull, { pos: [0, SY0, SZ] });
  for (const y of [0.075, SH - 0.1]) add(new THREE.TorusGeometry(0.07, 0.013, 5, 16), mBrass, hull, { pos: [0, SY0 + y, SZ], rot: [Math.PI / 2, 0, 0] });
  add(K.cyl(0.069, 0.069, 0.004, 20), mDark, hull, { pos: [0, SY0 + SH - 0.018, SZ] });
  // a flange where the stack meets the boiler, and a spark arrestor of crossed hoops over the mouth
  add(K.lathe([[0.075, 0.0], [0.135, -0.005], [0.14, 0.012], [0.09, 0.03], [0.07, 0.04]], 20), mDark, hull, { pos: [0, SY0 + 0.02, SZ] });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rivet([Math.cos(a) * 0.115, SY0 + 0.025, SZ + Math.sin(a) * 0.115], 0.009, hull, mSteel); }
  for (const r of [0, Math.PI / 2]) add(new THREE.TorusGeometry(0.075, 0.005, 4, 12, Math.PI), mDark, hull, { pos: [0, SY0 + SH - 0.005, SZ], rot: [0, r, 0] });
  add(K.ball(0.012, 6, 4), mBrass, hull, { pos: [0, SY0 + SH + 0.072, SZ] });
  // the safety valve: a brass body, a lever on a post, a weight at its end
  {
    const p = hullP(-0.15, Math.PI / 2 - 0.42, 0);
    add(K.lathe([[0, 0], [0.03, 0], [0.03, 0.03], [0.022, 0.04], [0.022, 0.07], [0.012, 0.075], [0, 0.075]], 12), mBrass, hull, { pos: [p.x, p.y - 0.01, p.z] });
    add(K.box(0.012, 0.012, 0.16, 0), mDark, hull, { pos: [p.x, p.y + 0.072, p.z - 0.06], rot: [0.12, 0, 0] });
    add(K.cyl(0.007, 0.007, 0.08, 6), mDark, hull, { pos: [p.x, p.y + 0.035, p.z + 0.02] });
    add(K.ball(0.022, 10, 8), mDark, hull, { pos: [p.x, p.y + 0.085, p.z - 0.135] });
  }
  // the boiler's sight glass, on the left rear: a glass tube between two brass cocks
  {
    const a0 = Math.PI - 0.62, a1 = Math.PI + 0.04, z = -0.39, t = hullP(z, a0, 0.045), b = hullP(z, a1, 0.045);
    rod(t.toArray(), b.toArray(), 0.013, mLamp, hull, 8);
    for (const [P, a] of [[t, a0], [b, a1]]) {
      add(K.box(0.04, 0.035, 0.035, 0.008, 1), mBrass, hull, { pos: P.toArray() });
      rod(P.toArray(), hullP(z, a, -0.02).toArray(), 0.009, mBrass, hull, 6);
    }
    for (const k of [0.33, 0.66]) rod(t.clone().lerp(b, k).add(new V3(-0.016, 0, 0)).toArray(), t.clone().lerp(b, k).add(new V3(0.016, 0, 0)).toArray(), 0.004, mBrass, hull, 4);
  }
  // a grab rail on the right rear, on three standoffs
  {
    const pts = [0.5, 0.2, -0.1].map((a) => hullP(-0.405, a, 0.05));
    add(K.tube(pts.map((v) => v.toArray()), 0.009, { radial: 6, seg: 10, tension: 0 }), mSteel, hull);
    for (const [i, a] of [[0, 0.5], [1, 0.2], [2, -0.1]]) rod(pts[i].toArray(), hullP(-0.405, a, -0.01).toArray(), 0.008, mDark, hull, 6);
  }
  // lifting eyes on the cowl
  for (const sd of [-1, 1]) {
    const p = hullP(0.12, Math.PI / 2 - sd * 0.42, 0.032);
    add(K.box(0.03, 0.02, 0.05, 0.006, 1), mDark, hull, { pos: p.toArray(), q: qUp(hullN(0.12, Math.PI / 2 - sd * 0.42).toArray()) });
    add(new THREE.TorusGeometry(0.022, 0.006, 5, 12), mSteel, hull, { pos: p.clone().addScaledVector(hullN(0.12, Math.PI / 2 - sd * 0.42), 0.025).toArray(), q: new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(1, 0, 0)) });
  }
  // the maker's plate, on the right cheek
  {
    const z = 0.385, a = -0.5, n = hullN(z, a), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), n), p = hullP(z, a, 0.004);
    const f = new THREE.Matrix4().compose(p, q, new V3(1, 1, 1));
    add(K.box(0.1, 0.055, 0.006, 0), mBrass, hull, { m: f });
    add(K.box(0.08, 0.008, 0.004, 0), mDark, hull, { pos: [0, 0.008, 0.003], m: f });
    add(K.box(0.06, 0.006, 0.004, 0), mDark, hull, { pos: [-0.01, -0.01, 0.003], m: f });
    for (const [x, y] of [[-0.042, 0.02], [0.042, 0.02], [-0.042, -0.02], [0.042, -0.02]]) rivet(new V3(x, y, 0.003).applyMatrix4(f).toArray(), 0.006, hull);
  }
  // two stays from the stack down to the hull
  for (const sd of [-1, 1]) rod([sd * 0.07, SY0 + 0.3, SZ], [sd * 0.2, 0.28, SZ - 0.02], 0.008, mDark, hull, 6);
  // the pressure gauge (left) and the whistle (right) on the boiler's shoulders
  {
    const n = hullN(-0.17, Math.PI / 2 + 0.55), p = hullP(-0.17, Math.PI / 2 + 0.55, 0.0), q = qUp(n.toArray());
    const at = (d) => p.clone().addScaledVector(n, d).toArray();
    add(K.cyl(0.018, 0.018, 0.06, 8), mBrass, hull, { pos: at(0.02), q });
    add(K.cyl(0.055, 0.06, 0.035, 18), mBrass, hull, { pos: at(0.06), q });
    add(K.cyl(0.046, 0.046, 0.004, 18), mFace, hull, { pos: at(0.078), q });
    const needle = new THREE.Matrix4().compose(new V3(...at(0.081)), q, new V3(1, 1, 1));
    add(K.box(0.006, 0.002, 0.04, 0), mDark, hull, { pos: [0.012, 0, 0.0], rot: [0, 0.7, 0], m: needle });
  }
  {
    const p = hullP(-0.36, Math.PI / 2 - 0.62, 0);
    add(K.cyl(0.012, 0.012, 0.07, 8), mBrass, hull, { pos: [p.x, p.y + 0.03, p.z] });
    add(K.lathe([[0, 0], [0.028, 0], [0.03, 0.01], [0.024, 0.07], [0.03, 0.075], [0.022, 0.09], [0, 0.092]], 12), mBrass, hull, { pos: [p.x, p.y + 0.06, p.z] });
  }
  // a valve wheel at the back, where the steam wisps leak
  const VALVE = hullP(-0.36, -0.55, 0.03);
  {
    const n = hullN(-0.36, -0.55), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), n);
    add(K.gear(0.04, 0.034, 6, 0.01, 0.02), mBrass, hull, { pos: VALVE.toArray(), q });
    add(K.cyl(0.012, 0.012, 0.06, 8), mBrass, hull, { pos: hullP(-0.36, -0.55, 0.0).toArray(), q: qUp(n.toArray()) });
  }
  // steam lines from the boiler round the flanks down to the hips, copper with brass flanges
  for (const sd of [-1, 1]) {
    const pts = [[sd * 0.15, -0.13, -0.43], [sd * 0.29, -0.21, -0.35], [sd * 0.37, -0.3, -0.22], [sd * 0.37, -0.38, -0.1], [sd * 0.36, HIPY + 0.1, 0.02]];
    add(K.tube(pts, 0.017, { seg: 20, radial: 7 }), mCopper, hull);
    for (const k of [0.08, 0.5, 0.92]) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), P = c.getPoint(k), T = c.getTangent(k); add(K.cyl(0.026, 0.026, 0.018, 8), mBrass, hull, { pos: P.toArray(), q: qUp(T.toArray()) }); }
  }
  // the pelvis: a cross beam carrying the hip axle, a brass slewing ring under the hull
  add(K.box(0.5, 0.15, 0.3, 0.03, 1), mDark, hull, { pos: [0, HIPY + 0.03, 0] });
  add(K.lathe([[0.16, 0], [0.22, 0], [0.23, 0.025], [0.22, 0.05], [0.16, 0.05]], 28), mBrass, hull, { pos: [0, HIPY + 0.1, 0] });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; rivet([Math.cos(a) * 0.205, HIPY + 0.152, Math.sin(a) * 0.205], 0.01, hull, mDark); }
  add(K.cyl(0.06, 0.06, 2 * LX, 14), mSteel, hull, { pos: [0, HIPY, 0], rot: [0, 0, Math.PI / 2] });
  // hip brackets hanging from the hull, inside the thighs
  for (const sd of [-1, 1]) add(K.extrude([[-0.16, -0.06], [0.16, -0.06], [0.11, 0.2], [-0.13, 0.2]], 0.035, 0.008), mDark, hull, { pos: [sd * (LX - 0.12), HIPY, 0], rot: [0, Math.PI / 2, 0] });
  // gun mount collars on the hull sides
  for (const sd of [-1, 1]) add(new THREE.TorusGeometry(0.068, 0.018, 6, 16), mBrass, hull, { pos: [sd * 0.405, GY, GZ], rot: [0, Math.PI / 2, 0] });

  // ------------------------------------------------------------------ the guns (gun frame: x outward = sd)
  for (const g of guns) {
    const sd = g.sd, m = g.mount, b = g.barrel, X = (x) => sd * x;
    add(K.cyl(0.05, 0.05, 0.14, 14), mDark, m, { pos: [X(0.0), 0, 0], rot: [0, 0, Math.PI / 2] });             // trunnion
    add(K.box(0.13, 0.15, 0.34, 0.025, 1), mCopper, m, { pos: [X(0.12), 0, 0.0] });                                // receiver
    add(K.box(0.145, 0.024, 0.28, 0), mDark, m, { pos: [X(0.12), 0.083, 0.02] });                             // its lid
    add(K.box(0.012, 0.09, 0.22, 0), mDark, m, { pos: [X(0.19), -0.01, 0.0] });                              // side plate
    add(K.box(0.014, 0.04, 0.06, 0), mSteel, m, { pos: [X(0.197), 0.03, 0.04] });                            // ejection port
    for (const z of [-0.09, 0.09]) for (const y of [-0.045, 0.025]) rivet([X(0.198), y, z], 0.008, m);
    add(K.box(0.12, 0.05, 0.12, 0.012, 1), mDark, m, { pos: [X(0.12), -0.09, -0.08] });                             // grip under it
    add(K.box(0.11, 0.12, 0.05, 0.012, 1), mDark, m, { pos: [X(0.12), -0.005, -0.18] });                            // the breech block
    rod([X(0.185), 0.0, -0.17], [X(0.235), 0.0, -0.17], 0.007, mSteel, m, 6);                                       // its cocking handle
    add(K.ball(0.014, 8, 6), mDark, m, { pos: [X(0.24), 0.0, -0.17] });
    add(K.box(0.006, 0.04, 0.012, 0), mDark, m, { pos: [X(0.15), 0.115, 0.13] });                                  // a ring sight on a post
    add(new THREE.TorusGeometry(0.022, 0.004, 4, 14), mSteel, m, { pos: [X(0.15), 0.15, 0.13] });
    // the ammunition drum behind and above, its end plates and a feed chute into the receiver
    add(K.cyl(0.095, 0.095, 0.11, 22), mBrass, m, { pos: [X(0.12), 0.1, -0.17], rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) add(K.cyl(0.082, 0.082, 0.012, 16), mDark, m, { pos: [X(0.12) + s * 0.058, 0.1, -0.17], rot: [0, 0, Math.PI / 2] });
    add(K.cyl(0.022, 0.022, 0.02, 10), mSteel, m, { pos: [X(0.12) + sd * 0.07, 0.1, -0.17], rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; rivet([X(0.12) + sd * 0.066, 0.1 + Math.cos(a) * 0.065, -0.17 + Math.sin(a) * 0.065], 0.007, m); }
    add(K.tube([[X(0.12), 0.07, -0.08], [X(0.12), 0.07, -0.04], [X(0.12), 0.09, 0.0]], 0.026, { radial: 6, seg: 8 }), mDark, m);
    // the barrel (recoils): a cooling jacket with fins, the bore, a two-baffle muzzle brake
    add(K.cyl(0.05, 0.05, 0.3, 18), mSteel, b, { pos: [0, 0, 0.15], rot: [Math.PI / 2, 0, 0] });
    for (const z of [0.012, 0.288]) add(K.cyl(0.058, 0.058, 0.024, 16), mDark, b, { pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {          // the jacket's cooling holes
      const a = (j + (i % 2) * 0.5) / 6 * TAU, z = 0.06 + i * 0.045;
      add(new THREE.CircleGeometry(0.012, 7), mDark, b, { pos: [Math.cos(a) * 0.0505, Math.sin(a) * 0.0505, z], q: new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(Math.cos(a), Math.sin(a), 0)) });
    }
    add(K.cyl(0.026, 0.028, 0.2, 12), mSteel, b, { pos: [0, 0, 0.39], rot: [Math.PI / 2, 0, 0] });
    for (const z of [0.47, 0.515]) add(K.cyl(0.044, 0.044, 0.025, 12), mDark, b, { pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
    add(K.cyl(0.03, 0.03, 0.07, 10), mDark, b, { pos: [0, 0, 0.495], rot: [Math.PI / 2, 0, 0] });
    add(new THREE.TorusGeometry(0.052, 0.01, 4, 12), mBrass, b, { pos: [0, 0, 0.005] });
    // the flash: a cone forward and two jets from the brake's sides (the bone is scaled to nothing between shots)
    add(K.cone(0.075, 0.26, 10), mFlash, g.flash, { pos: [0, 0, 0.13], rot: [Math.PI / 2, 0, 0] });
    add(K.cone(0.03, 0.12, 6), mFlash, g.flash, { pos: [0, 0, 0.2], rot: [Math.PI / 2, 0, 0], scale: [1, 1.8, 1] });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; add(K.cone(0.022, 0.14, 5), mFlash, g.flash, { pos: [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.06], q: qUp([Math.cos(a) * 0.8, Math.sin(a) * 0.8, 1]) }); }
    for (const s of [-1, 1]) add(K.cone(0.028, 0.1, 8), mFlash, g.flash, { pos: [s * 0.06, 0, -0.025], rot: [0, 0, -s * Math.PI / 2] });
    g.halo = K.halo(0xffb060, 0.55, g.flash, [0, 0, 0.08]);
    // a spent case
    add(K.cyl(0.016, 0.016, 0.06, 8), mBrass, g.shell, { rot: [Math.PI / 2, 0, 0] });
  }

  // a bolted brass bearing cap on each end of a joint drum (half length hl, radius r), a steel pin through it
  function bearing(bn, hl, r) {
    for (const s of [-1, 1]) {
      add(K.lathe([[0, 0], [r, 0], [r, 0.008], [r * 0.8, 0.016], [r * 0.45, 0.018], [r * 0.4, 0.03], [0, 0.03]], 14), mBrass, bn, { pos: [s * hl, 0, 0], rot: [0, 0, -s * Math.PI / 2] });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rivet([s * (hl + 0.012), Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66], 0.008, bn, mSteel); }
    }
  }
  // ------------------------------------------------------------------ the legs (each part in its bone's frame, hanging along -y)
  for (const L of legs) {
    const sd = L.sd, X = (x) => sd * x;
    // thigh: a boxy iron beam, a hip drum, a painted plate on the outside and a steam hose behind
    add(K.loft([{ p: [0, 0.04, 0], rx: 0.095, ry: 0.115, n: 4 }, { p: [0, -0.12, 0], rx: 0.088, ry: 0.1, n: 4 }, { p: [0, -L1 + 0.05, 0], rx: 0.07, ry: 0.075, n: 4 }, { p: [0, -L1, 0], rx: 0.055, ry: 0.055, n: 3 }], { up: [0, 0, 1], seg: 16 }), mDark, L.thigh);
    add(K.cyl(0.105, 0.105, 0.2, 20), mDark, L.thigh, { rot: [0, 0, Math.PI / 2] });
    add(K.cyl(0.065, 0.075, 0.03, 18), mBrass, L.thigh, { pos: [X(0.11), 0, 0], rot: [0, 0, sd * Math.PI / 2] });
    add(K.cyl(0.022, 0.022, 0.02, 8), mSteel, L.thigh, { pos: [X(0.13), 0, 0], rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rivet([X(0.103), Math.cos(a) * 0.085, Math.sin(a) * 0.085], 0.009, L.thigh, mSteel); }
    const plate = [[0.13, -0.08], [0.04, -0.05], [-0.1, -0.08], [-0.1, -0.2], [-0.06, -0.36], [0.05, -0.4], [0.11, -0.26]];
    add(K.extrude(plate.map(([z, y]) => [-z, y * 0.84]), 0.022, 0.008), mPaint, L.thigh, { pos: [X(0.098), 0, 0], rot: [0, Math.PI / 2, 0] });
    for (const [z, y] of [[0.09, -0.11], [-0.07, -0.11], [-0.05, -0.33], [0.06, -0.35], [0.1, -0.24], [-0.08, -0.22]]) rivet([X(0.12), y * 0.84, z], 0.009, L.thigh);
    // shin: a lighter iron beam, the brass knee drum, a ridged painted greave on its front
    add(K.loft([{ p: [0, 0.0, 0], rx: 0.08, ry: 0.08, n: 4 }, { p: [0, -0.2, 0], rx: 0.072, ry: 0.074, n: 4 }, { p: [0, -L2, 0], rx: 0.058, ry: 0.06, n: 4 }], { up: [0, 0, 1], seg: 16 }), mIron, L.shin);
    add(K.cyl(0.075, 0.075, 0.19, 20), mDark, L.shin, { rot: [0, 0, Math.PI / 2] });
    bearing(L.shin, 0.095, 0.072);
    for (const s of [-1, 1]) {
      const sh = [[0, 0.0], [s * 0.085, -0.03], [s * 0.075, -0.25], [0, -0.33]];
      add(K.extrude(s > 0 ? sh : sh.slice().reverse(), 0.018, 0.006), mPaint, L.shin, { pos: [0, -0.04, 0.072], rot: [0, s * 0.32, 0] });
    }
    for (const y of [-0.1, -0.22]) for (const s of [-1, 1]) rivet([s * 0.05, y, 0.084 - 0.05 * 0.33], 0.008, L.shin);
    for (const z of [-0.075, 0.075]) add(K.box(0.03, 0.05, 0.04, 0), mDark, L.shin, { pos: [0, z > 0 ? -0.22 : -0.12, z] });   // ram lugs
    // metatarsal: a hock drum and a narrow iron beam with a steel spring sleeve
    add(K.cyl(0.056, 0.056, 0.15, 16), mDark, L.meta, { rot: [0, 0, Math.PI / 2] });
    bearing(L.meta, 0.075, 0.055);
    add(K.loft([{ p: [0, 0, 0], rx: 0.058, ry: 0.062, n: 4 }, { p: [0, -LM + 0.03, 0], rx: 0.05, ry: 0.052, n: 4 }], { up: [0, 0, 1], seg: 14 }), mDark, L.meta);
    add(K.tube(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU * 5; return [Math.cos(a) * 0.068, -0.08 - i / 32 * 0.15, Math.sin(a) * 0.068]; }), 0.009, { radial: 4, seg: 70 }), mSteel, L.meta);
    add(K.box(0.03, 0.05, 0.03, 0), mDark, L.meta, { pos: [0, -0.18, 0.06] });
    // foot: an ankle ball, a heavy pad, three splayed toes with steel claws and a back spur
    add(K.ball(0.052, 12, 8), mBrass, L.foot);
    add(K.box(0.12, 0.09, 0.12, 0.025, 1), mIron, L.foot, { pos: [0, -0.045, 0.01] });
    add(K.box(0.22, 0.055, 0.2, 0.02, 1), mDark, L.foot, { pos: [0, -AH + 0.0275, 0.02] });
    for (const k of [-1, 0, 1]) {
      const sp = k * 0.48 + X(0.06), d = (l) => [Math.sin(sp) * l, Math.cos(sp) * l], y0 = -AH;
      const P = (l, y) => [d(l)[0] * 1.15, y0 + y * 1.15, 0.05 + d(l)[1] * 1.15];
      add(K.loft([{ p: P(0.0, 0.035), rx: 0.04, ry: 0.034, n: 3, flat: 0.3 }, { p: P(0.1, 0.045), rx: 0.034, ry: 0.03, n: 3, flat: 0.3 }, { p: P(0.19, 0.026), rx: 0.025, ry: 0.022, n: 3, flat: 0.3 }], { seg: 10 }), mDark, L.foot);
      add(K.cone(0.022, 0.07, 8), mSteel, L.foot, { pos: P(0.225, 0.014), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.35, sp, 0, 'YXZ')) });
    }
    add(K.loft([{ p: [0, -AH + 0.035, -0.04], rx: 0.04, ry: 0.032, n: 3, flat: 0.3 }, { p: [0, -AH + 0.022, -0.14], rx: 0.026, ry: 0.02, n: 3, flat: 0.3 }], { seg: 10 }), mDark, L.foot);
    // rams: a brass cylinder and a steel rod (lengths are set below, once the motion is known)
  }

  // ------------------------------------------------------------------ poses (pure functions)
  const gunEnv = (t, sd, on) => {           // 0..1 recoil envelope of one gun, and which shot it is
    if (!on) return { e: 0, ph: 1, n: 0 };
    const x = t * FIRE + (sd > 0 ? 0 : 0.5) + 1e-4, n = Math.floor(x), ph = x - n;
    const e = ph < 0.05 ? ph / 0.05 : Math.exp(-(ph - 0.05) * 7);
    return { e, ph, n };
  };
  function hullPose(t, st) {
    const walk = st.anim === 'walk', p = walk ? (st.dist || 0) / STRIDE : 0, fire = st.anim === 'attack' || !!st.firing;
    let y = 0, z = 0, roll = 0, pitch = 0, yaw = 0;
    if (walk) {
      y = -0.05 * (0.5 + 0.5 * Math.cos(2 * TAU * (p - 0.07))) + 0.012;
      roll = 0.04 * Math.sin(TAU * (p - 0.06));
      pitch = 0.05 + 0.014 * Math.cos(2 * TAU * (p - 0.12));
      yaw = 0.03 * Math.sin(TAU * (p - 0.1));
    } else {
      y = 0.01 * Math.sin(t * 1.7); roll = 0.012 * Math.sin(t * 0.55); pitch = 0.008 * Math.sin(t * 0.8 + 1); yaw = 0.02 * Math.sin(t * 0.37);
      if (st.anim === 'attack') { y -= 0.03; pitch -= 0.02; }
    }
    for (const sd of [-1, 1]) { const g = gunEnv(t, sd, fire); z -= 0.016 * g.e; pitch -= 0.014 * g.e; yaw -= sd * 0.012 * g.e; }
    return { y, z, roll, pitch, yaw };
  }
  const hm = new THREE.Matrix4();
  function hullMatrix(h) { _e.set(h.pitch, h.yaw, h.roll, 'YXZ'); _q.setFromEuler(_e); return hm.compose(new V3(0, HY + h.y, h.z), _q, _s.set(1, 1, 1)); }
  // a point (ly, lz) in a segment's frame at P with angle th, in the root's (y, z)
  const at = (P, th, ly, lz) => [P[0] + ly * Math.cos(th) - lz * Math.sin(th), P[1] + ly * Math.sin(th) + lz * Math.cos(th)];
  const ang = (a, b) => Math.atan2(-(b[1] - a[1]), -(b[0] - a[0]));   // the angle that points a segment from a to b
  function footAt(u) {                       // one foot over the cycle: [z, y, pitch]
    if (u < DUTY) return [A - 2 * A * u / DUTY, AH, 0];
    const s = (u - DUTY) / (1 - DUTY), e = 0.5 - 0.5 * Math.cos(Math.PI * s);
    return [-A + 2 * A * e, AH + LIFT * Math.pow(Math.sin(Math.PI * s), 0.9) * (1 - 0.25 * s), 0.5 * Math.sin(TAU * s) * (1 - 0.3 * s)];
  }
  function legPose(sd, t, st, M4) {
    const h = new V3(sd * LX, HIPY, 0).applyMatrix4(M4), H = [h.y, h.z];
    let fz, fy, fp;
    if (st.anim === 'walk') [fz, fy, fp] = footAt(fract((st.dist || 0) / STRIDE + (sd < 0 ? 0 : 0.5)));
    else { fz = sd < 0 ? 0.09 : -0.07; fy = AH; fp = 0; }
    const beta = 0.36 + 0.2 * clamp(fz / A, -1, 1);
    let Kp = [fy + LM * Math.cos(beta), fz - LM * Math.sin(beta)];
    let d = Math.hypot(Kp[0] - H[0], Kp[1] - H[1]);
    const dc = clamp(d, Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.004);
    const a0 = ang(H, Kp), al = Math.acos(clamp((L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc), -1, 1));
    const th1 = a0 - al, N = [H[0] - L1 * Math.cos(th1), H[1] - L1 * Math.sin(th1)];
    const th2 = ang(N, Kp); Kp = [N[0] - L2 * Math.cos(th2), N[1] - L2 * Math.sin(th2)];
    const th3 = -beta, F = [Kp[0] - LM * Math.cos(th3), Kp[1] - LM * Math.sin(th3)];
    return { x: sd * LX, H, N, K: Kp, F, th1, th2, th3, fp };
  }
  // a clevis: two cheeks either side of the eye and a pin through them
  function clevis(bn) {
    for (const s of [-1, 1]) add(K.box(0.01, 0.05, 0.045, 0), mDark, bn, { pos: [s * 0.024, 0.006, 0] });
    add(K.cyl(0.009, 0.009, 0.068, 8), mSteel, bn, { rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) add(K.cyl(0.014, 0.014, 0.006, 8), mSteel, bn, { pos: [s * 0.034, 0, 0], rot: [0, 0, Math.PI / 2] });
  }
  // the rams' anchors: [segment, ly, lz] at each end
  const RAMS = [{ a: ['th1', 'H', -0.13, -0.1], b: ['th2', 'N', -0.22, 0.075], r: 0.03 }, { a: ['th2', 'N', -0.25, 0.075], b: ['th3', 'K', -0.18, 0.06], r: 0.024 }];
  const ramEnds = (lp, R) => [at(lp[R.a[1]], lp[R.a[0]], R.a[2], R.a[3]), at(lp[R.b[1]], lp[R.b[0]], R.b[2], R.b[3])];
  // size each ram from the range it moves through over a walk cycle and at rest
  RAMS.forEach((R) => {
    let lo = 9, hi = 0;
    for (let i = 0; i < 64; i++) for (const sd of [-1, 1]) for (const st of [{ anim: 'walk', dist: i / 64 * STRIDE }, { anim: i % 2 ? 'attack' : 'idle', dist: 0 }]) {
      const tt = i * 0.37, lp = legPose(sd, tt, st, hullMatrix(hullPose(tt, st))), [a, b] = ramEnds(lp, R), dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      lo = Math.min(lo, dd); hi = Math.max(hi, dd);
    }
    R.lc = lo * 0.92; R.lr = Math.min(lo * 0.96, Math.max(hi - R.lc + 0.03, lo * 0.6));
    if (hi - R.lc + 0.02 > R.lr) console.warn('walker ram range too wide', lo.toFixed(3), hi.toFixed(3));
  });
  for (const L of legs) L.rams.forEach((rm, i) => {
    const R = RAMS[i];
    const c0 = 0.035, cl = R.lc - c0;
    add(K.lathe([[0, 0], [R.r * 0.8, 0], [R.r, 0.012], [R.r, cl - 0.02], [R.r * 1.2, cl - 0.018], [R.r * 1.2, cl], [R.r * 0.55, cl + 0.006], [R.r * 0.5, cl + 0.006], [0, cl + 0.006]], 10), mDark, rm.cyl, { pos: [0, -c0 - cl, 0], rot: [Math.PI, 0, 0] });
    add(K.cyl(R.r * 1.22, R.r * 1.22, 0.014, 14), mBrass, rm.cyl, { pos: [0, -R.lc + 0.012, 0] });          // the gland
    add(K.cyl(R.r * 1.15, R.r * 1.15, 0.01, 14), mBrass, rm.cyl, { pos: [0, -c0 - 0.005, 0] });
    rod([0, -0.012, 0], [0, -c0, 0], R.r * 0.6, mDark, rm.cyl, 8);
    clevis(rm.cyl);
    add(K.cyl(R.r * 0.42, R.r * 0.42, R.lr, 12), mSteel, rm.rod, { pos: [0, -R.lr / 2 - 0.012, 0] });
    add(K.cyl(0.018, 0.018, 0.03, 10), mDark, rm.rod, { rot: [0, 0, Math.PI / 2] });
    clevis(rm.rod);
  });

  // ------------------------------------------------------------------ flexible hoses
  // Laid out in the rest pose, then skinned to two bones at a time along their length (hull, thigh, shin...), so
  // they bend over the joints. Each vertex is stored where the blend of its bones' rest matrices maps it into place.
  pose(0, { anim: 'idle', dist: 0 }); root.updateMatrixWorld(true);
  function hose(keys, r) {
    const B = keys.map((k) => k.b.matrixWorld.clone()), P = keys.map((k, i) => new V3(...k.p).applyMatrix4(B[i]));
    const curve = new THREE.CatmullRomCurve3(P, false, 'catmullrom', 0.5), seg = 8 * keys.length, rad = 6;
    const lens = curve.getLengths(400), tot = lens[400], uk = keys.map((_, i) => lens[Math.round(i / (keys.length - 1) * 400)] / tot);
    const g = new THREE.TubeGeometry(curve, seg, r, rad, false), pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), Mb = new THREE.Matrix4(), inv = new THREE.Matrix4(), v = new V3(), nm = new THREE.Matrix3();
    for (let i = 0; i < n; i++) {
      const u = Math.floor(i / (rad + 1)) / seg;
      let k = 0; while (k < keys.length - 2 && u > uk[k + 1]) k++;
      const w = smooth((u - uk[k]) / (uk[k + 1] - uk[k]));
      for (let e = 0; e < 16; e++) Mb.elements[e] = B[k].elements[e] * (1 - w) + B[k + 1].elements[e] * w;
      inv.copy(Mb).invert();
      v.fromBufferAttribute(pos, i).applyMatrix4(inv); pos.setXYZ(i, v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm.setFromMatrix4(inv)).normalize(); nor.setXYZ(i, v.x, v.y, v.z);
      si[i * 4] = bones.indexOf(keys[k].b); si[i * 4 + 1] = bones.indexOf(keys[k + 1].b); sw[i * 4] = 1 - w; sw[i * 4 + 1] = w;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const ng = g.toNonIndexed(); ng.clearGroups();
    if (!parts.has(mDark)) parts.set(mDark, []);
    parts.get(mDark).push(ng);
    // a brass clip at each end
    for (const [i, t] of [[0, 0.02], [keys.length - 1, 0.98]]) {
      const T = curve.getTangentAt(t).transformDirection(B[i].clone().invert());
      add(K.cyl(r * 1.5, r * 1.5, 0.022, 10), mBrass, keys[i].b, { pos: new V3(...keys[i].p).toArray(), q: qUp(T.toArray()) });
    }
  }
  for (const L of legs) {
    const sd = L.sd;
    hose([{ b: hull, p: [sd * 0.36, HIPY + 0.1, 0.02] }, { b: hull, p: [sd * 0.37, HIPY + 0.03, 0.16] }, { b: L.thigh, p: [sd * 0.03, -0.17, 0.125] },
      { b: L.thigh, p: [sd * 0.03, -L1 + 0.02, 0.135] }, { b: L.shin, p: [sd * 0.03, -0.12, -0.095] }], 0.016);
    hose([{ b: L.shin, p: [sd * 0.1, -0.18, -0.02] }, { b: L.shin, p: [sd * 0.13, -L2 + 0.03, -0.07] }, { b: L.meta, p: [sd * 0.1, -0.15, -0.02] }], 0.012);
  }
  for (const b of bones) { b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); }

  // ------------------------------------------------------------------ meshes: one skinned mesh per material
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const [mat, gs] of parts) {
    const sm = new THREE.SkinnedMesh(K.BGU.mergeGeometries(gs), mat);
    sm.castShadow = sm.receiveShadow = true; sm.frustumCulled = false;
    root.add(sm); sm.bind(skeleton);
  }

  // ------------------------------------------------------------------ smoke, steam and light sprites
  const smoke = K.puffs({ count: 7, life: 2.2, origin: [0, HY + SY0 + SH + 0.02, SZ], vel: [0, 0.55, -0.08], spread: 0.08, rise: 0.12, size: [0.14, 0.75], color: 0x2a2624, color2: 0x8a8580, alpha: 0.75, jitter: 0.03, seed: 4 });
  const steam = K.puffs({ count: 3, life: 1.3, origin: [VALVE.x - 0.02, HY + VALVE.y, VALVE.z - 0.02], vel: [-0.12, 0.25, -0.18], spread: 0.06, rise: 0.15, size: [0.08, 0.45], color: 0xf4f4f4, color2: 0xd8dde2, alpha: 0.28, seed: 9 });
  let calls = 0;
  const lampHalo = K.halo(PAL.lamp, 0.45, hull, [0, 0.02, 0.5]);
  const fireHalo = K.halo(PAL.fire, 0.6, hull, [0, -0.05, -0.52]);

  // ------------------------------------------------------------------ update
  function pose(t, st) {
    const walk = st.anim === 'walk', fire = st.anim === 'attack' || !!st.firing;
    const h = hullPose(t, st), M4 = hullMatrix(h);
    hull.position.set(0, HY + h.y, h.z); hull.quaternion.setFromRotationMatrix(M4);
    for (const L of legs) {
      const lp = legPose(L.sd, t, st, M4);
      L.thigh.position.set(lp.x, lp.H[0], lp.H[1]); L.thigh.rotation.set(lp.th1, 0, 0);
      L.shin.position.set(lp.x, lp.N[0], lp.N[1]); L.shin.rotation.set(lp.th2, 0, 0);
      L.meta.position.set(lp.x, lp.K[0], lp.K[1]); L.meta.rotation.set(lp.th3, 0, 0);
      L.foot.position.set(lp.x, lp.F[0], lp.F[1]); L.foot.rotation.set(lp.fp, 0, 0);
      L.rams.forEach((rm, i) => {
        const [a, b] = ramEnds(lp, RAMS[i]);
        rm.cyl.position.set(lp.x, a[0], a[1]); rm.cyl.rotation.set(ang(a, b), 0, 0);
        rm.rod.position.set(lp.x, b[0], b[1]); rm.rod.rotation.set(ang(b, a), 0, 0);
      });
    }
    for (const g of guns) {
      const sd = g.sd, e = gunEnv(t, sd, fire);
      // elevation: a slow sway at rest, raised and steadied while firing, with a jump at each shot
      const sway = 0.035 * Math.sin(t * 0.9 + sd * 1.3) + 0.02 * Math.sin(t * 2.3 + sd), lag = walk ? 0.03 * Math.sin(TAU * ((st.dist || 0) / STRIDE) * 2 - 0.9) : 0;
      const pitch = fire ? -0.14 + 0.01 * Math.sin(t * 1.3 + sd) - 0.05 * e.e : sway * 0.6 + lag;
      g.mount.position.set(sd * GX, GY, GZ); g.mount.rotation.set(pitch, 0, 0);
      g.barrel.position.set(sd * 0.12, 0, 0.17 - 0.075 * e.e);
      const on = fire && e.ph < 0.11, r = hash(e.n * 2 + (sd > 0 ? 1 : 0), 7);
      g.flash.position.set(0, 0, 0.53);
      g.flash.rotation.set(0, 0, r * TAU);
      g.flash.scale.setScalar(on ? 0.85 + r * 0.4 : 0);
      g.halo.visible = on;
      g.halo.material.opacity = 0.9;
      // the spent case: out of the port, up and away, tumbling
      const k = fire ? e.ph / 0.7 : 2;
      if (k < 1) {
        g.shell.position.set(sd * (0.2 + 0.4 * k), 0.03 + 0.28 * k - 0.6 * k * k, 0.04 - 0.12 * k);
        g.shell.rotation.set(k * 9, k * 4 * sd, 0); g.shell.scale.setScalar(1);
      } else g.shell.scale.setScalar(0);
    }
  }
  function update(t, st) {
    const walk = st.anim === 'walk', fire = st.anim === 'attack' || !!st.firing, night = st.night || 0;
    pose(t, st);
    // the firebox breathes and flickers; the viewport lights up at night
    const fl = 0.82 + 0.1 * Math.sin(t * 13.1) + 0.08 * Math.sin(t * 7.3 + 1) + (hash(Math.floor(t * 9), 3) - 0.5) * 0.12;
    mFire.emissiveIntensity = lerp(1.6, 4.2, night) * fl;
    fireHalo.material.opacity = lerp(0.12, 0.85, night) * fl;
    mLamp.userData.set(night);
    lampHalo.material.opacity = lerp(0.05, 0.9, night);
    smoke.update(t, { rate: walk ? 1 : fire ? 0.85 : 0.6, drift: [0, 0, -(st.speed || (walk ? meta.speed : 0))] });
    steam.update(t + 0.3, { rate: walk ? 0.7 : 1, drift: [0, 0, -(st.speed || (walk ? meta.speed : 0))] });
    // (the sprites join after the first call, so a bounding box taken then is the machine's, not its smoke's)
    if (++calls === 2) root.add(smoke.object, steam.object);
    root.updateMatrixWorld(true);
  }
  return { root, update };
}
