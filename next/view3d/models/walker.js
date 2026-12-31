// Steam Walker (Brass Concord): a copper boiler-hull on two reverse-jointed piston legs, twin autocannons on pitching
// side mounts. Ported from the look demo to the rig contract (MODELS.md): every rigid part (hull, thigh, shin, hock,
// foot, each ram's cylinder and rod, each gun, barrel, muzzle flash and spent case) is a bone; the steam hoses are
// skinned across the joints they bend over.
//
// Walk: phase = distance / stride. Each foot is down for DUTY of the cycle and slides back under the hull at exactly the
// walking speed while it is (2 A = DUTY x stride), then swings forward. The hull is placed first (bob, roll toward
// the planted leg, a little lean and twist); the hips are where the hull puts them; each leg is solved from hip to
// foot (the metatarsal's slant is chosen, then two-bone IK from hip to hock with the knee forward). The rams are
// re-aimed between their two anchors every frame, cylinder and rod sliding over each other.
// Attack: one cooldown (0.45 s, data.json) in which each gun fires once, left then right: barrel recoil, a flash, a
// spent case flung out sideways, a small kick of the hull. Death: the boiler loses pressure, the legs fold under the
// sinking hull and it tips over onto its right side.
//
// The look (second pass): a riveted gunmetal hull, not a polished ball. Copper only where a boiler shows it (the band
// round the firebox end and the steam lines), brass on fittings, the owner's colour on one enamelled band, worn at
// its edges. The hull's front is a shut cab: an armoured visor with a lit slit, and on the crown the driver's cupola
// with lit vision slits, its lid shut, a periscope through it (no crew shows outside). Heavier legs: thicker beams, each ram in a riveted housing, broad pads with long toes. Soot round the stack.
import * as C from '../parts/concord.js';
export const meta = {
  id: 'walker', name: 'Steam Walker', kind: 'unit', faction: 'concord', class: 'medium', radius: 0.55, height: 1.45,
  // Built at the demo's size (hull top 1.855 above the ground) and scaled at bake to the design code's 1.45. Lengths
  // here and in the code below (stride, walk dist) are in the authored units; the bake scales them with the model.
  scale: 1.45 / 1.855,
  stride: 1.5,
  clips: {
    idle: { dur: 8, loop: true, fps: 15 },
    // the walk runs by ground covered (dist per cycle), so its pace follows the game's speed (data.json), whatever it is
    walk: { dur: 1, loop: true, frames: 32, dist: 1.5 },
    attack: { dur: 0.45, loop: true, fps: 60, hit: 0 },   // (both guns' shot)
    death: { dur: 1.6, loop: false, fps: 30 },
  },
};

const TAU = Math.PI * 2;
const STRIDE = meta.stride, DUTY = 0.55, A = DUTY * STRIDE / 2, LIFT = 0.17;
const HY = 1.44;                        // the hull's centre above the ground
const LX = 0.37, HIPY = -0.44;          // the hips, in the hull's frame
const L1 = 0.36, L2 = 0.45, LM = 0.32, AH = 0.1;   // thigh, shin, metatarsal, ankle height
const GX = 0.45, GY = 0.0, GZ = 0.04;  // gun mounts, in the hull's frame
const SHOT = meta.clips.attack.dur;     // each gun fires once a cooldown
const IW = TAU / meta.clips.idle.dur;   // the idle loop's base frequency (everything in it repeats in 8 s)
const SIDES = [[-1, 'L'], [1, 'R']];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const fract = (v) => v - Math.floor(v);

// the hull's outline along z: half width, half height
const HT = [[-0.46, 0.15, 0.15], [-0.43, 0.27, 0.27], [-0.34, 0.36, 0.355], [-0.18, 0.405, 0.395], [0.02, 0.415, 0.40],
  [0.2, 0.40, 0.385], [0.33, 0.35, 0.34], [0.42, 0.26, 0.26], [0.46, 0.14, 0.15]];
function hullR(z) {
  if (z <= HT[0][0]) return [HT[0][1], HT[0][2]];
  for (let i = 1; i < HT.length; i++) if (z <= HT[i][0]) { const a = HT[i - 1], b = HT[i], k = (z - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  const l = HT[HT.length - 1]; return [l[1], l[2]];
}

// ------------------------------------------------------------------ the motion (pure functions of the clip state)
// st: { clip, t (s into the clip), dist (tiles walked, for the walk), k (death progress 0..1) }
// (both guns fire together on the shot: the simulation makes one shot a cooldown, and with the right gun half a cycle
// behind, every other tracer left a gun that had not yet recoiled, 7 frames before its kick and flash)
const gunEnv = (t, sd, on) => {           // 0..1 recoil envelope of one gun, and which shot it is
  if (!on) return { e: 0, ph: 1, n: 0 };
  const x = t / SHOT + 1e-4, n = Math.floor(x), ph = x - n;
  const e = ph < 0.08 ? ph / 0.08 : Math.exp(-(ph - 0.08) * 6);
  return { e, ph, n };
};
function hullPose(st) {
  const t = st.t, walk = st.clip === 'walk', p = walk ? st.dist / STRIDE : 0, fire = st.clip === 'attack';
  let y = 0, z = 0, roll = 0, pitch = 0, yaw = 0;
  if (walk) {
    y = -0.05 * (0.5 + 0.5 * Math.cos(2 * TAU * (p - 0.07))) + 0.012;
    roll = 0.04 * Math.sin(TAU * (p - 0.06));
    pitch = 0.05 + 0.014 * Math.cos(2 * TAU * (p - 0.12));
    yaw = 0.03 * Math.sin(TAU * (p - 0.1));
  } else {
    y = 0.01 * Math.sin(t * IW * 2); roll = 0.012 * Math.sin(t * IW); pitch = 0.008 * Math.sin(t * IW + 1); yaw = 0.02 * Math.sin(t * IW + 2);
    if (fire) { y = -0.03; roll = pitch = yaw = 0; pitch = -0.02; }
  }
  for (const [sd] of SIDES) { const g = gunEnv(t, sd, fire); z -= 0.016 * g.e; pitch -= 0.014 * g.e; yaw -= sd * 0.012 * g.e; }
  if (st.clip === 'death') {           // pressure gone: down onto folding legs, then over onto the right side
    const a = smooth(st.k / 0.55), b = smooth((st.k - 0.35) / 0.55), c = smooth((st.k - 0.8) / 0.2);
    y = -0.42 * a - 0.38 * b + 0.03 * Math.sin(c * Math.PI); roll = -0.95 * b; pitch = 0.18 * a - 0.12 * b; yaw = 0.1 * b; z = -0.06 * b;
  }
  return { y, z, roll, pitch, yaw };
}
// a point (ly, lz) in a segment's frame at P with angle th, in the root's (y, z)
const at = (P, th, ly, lz) => [P[0] + ly * Math.cos(th) - lz * Math.sin(th), P[1] + ly * Math.sin(th) + lz * Math.cos(th)];
const ang = (a, b) => Math.atan2(-(b[1] - a[1]), -(b[0] - a[0]));   // the angle that points a segment from a to b
function footAt(u) {                       // one foot over the cycle: [z, y, pitch]
  if (u < DUTY) return [A - 2 * A * u / DUTY, AH, 0];
  const s = (u - DUTY) / (1 - DUTY), e = 0.5 - 0.5 * Math.cos(Math.PI * s);
  return [-A + 2 * A * e, AH + LIFT * Math.pow(Math.sin(Math.PI * s), 0.9) * (1 - 0.25 * s), 0.5 * Math.sin(TAU * s) * (1 - 0.3 * s)];
}
// the hull frame as (THREE) Matrix4, and a leg solved under it
function makeMotion(THREE) {
  const V3 = THREE.Vector3, _e = new THREE.Euler(), _q = new THREE.Quaternion(), hm = new THREE.Matrix4();
  function hullMatrix(h) { _e.set(h.pitch, h.yaw, h.roll, 'YXZ'); _q.setFromEuler(_e); return hm.compose(new V3(0, HY + h.y, h.z), _q, new V3(1, 1, 1)); }
  function legPose(sd, st, M4) {
    const h = new V3(sd * LX, HIPY, 0).applyMatrix4(M4), H = [h.y, h.z];
    let fz, fy, fp;
    if (st.clip === 'walk') [fz, fy, fp] = footAt(fract(st.dist / STRIDE + (sd < 0 ? 0 : 0.5)));
    else { fz = sd < 0 ? 0.09 : -0.07; fy = AH; fp = 0; }
    if (st.clip === 'death') { const b = smooth((st.k - 0.35) / 0.55); fz += sd * 0.05 * b; fp = -0.25 * b * (sd > 0 ? 1 : 0.4); }
    const beta = 0.36 + 0.2 * clamp(fz / A, -1, 1);
    let Kp = [fy + LM * Math.cos(beta), fz - LM * Math.sin(beta)];
    const d = Math.hypot(Kp[0] - H[0], Kp[1] - H[1]);
    const dc = clamp(d, Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.004);
    const a0 = ang(H, Kp), al = Math.acos(clamp((L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc), -1, 1));
    const th1 = a0 - al, N = [H[0] - L1 * Math.cos(th1), H[1] - L1 * Math.sin(th1)];
    const th2 = ang(N, Kp); Kp = [N[0] - L2 * Math.cos(th2), N[1] - L2 * Math.sin(th2)];
    const th3 = -beta, F = [Kp[0] - LM * Math.cos(th3), Kp[1] - LM * Math.sin(th3)];
    return { x: sd * LX, H, N, K: Kp, F, th1, th2, th3, fp };
  }
  // the rams' anchors: [segment, ly, lz] at each end; sized from the range they move through (walk, idle, attack)
  const RAMS = [{ a: ['th1', 'H', -0.13, -0.1], b: ['th2', 'N', -0.22, 0.075], r: 0.03 }, { a: ['th2', 'N', -0.25, 0.075], b: ['th3', 'K', -0.18, 0.06], r: 0.024 }];
  const ramEnds = (lp, R) => [at(lp[R.a[1]], lp[R.a[0]], R.a[2], R.a[3]), at(lp[R.b[1]], lp[R.b[0]], R.b[2], R.b[3])];
  RAMS.forEach((R) => {
    let lo = 9, hi = 0;
    for (let i = 0; i < 64; i++) for (const [sd] of SIDES) for (const st of [{ clip: 'walk', dist: i / 64 * STRIDE, t: 0 }, { clip: i % 2 ? 'attack' : 'idle', t: i * 0.37 }]) {
      const lp = legPose(sd, st, hullMatrix(hullPose(st))), [a, b] = ramEnds(lp, R), dd = Math.hypot(a[0] - b[0], a[1] - b[1]);
      lo = Math.min(lo, dd); hi = Math.max(hi, dd);
    }
    R.lc = lo * 0.92; R.lr = Math.min(lo * 0.96, Math.max(hi - R.lc + 0.03, lo * 0.6));
  });
  // every bone's transform for a clip state: { name: { pos, q | rot, s } }
  function bonesAt(st) {
    const out = {}, h = hullPose(st), M4 = hullMatrix(h), fire = st.clip === 'attack', walk = st.clip === 'walk', t = st.t;
    out.hull = { pos: [0, HY + h.y, h.z], q: new THREE.Quaternion().setFromRotationMatrix(M4) };
    for (const [sd, S] of SIDES) {
      const lp = legPose(sd, st, M4);
      out['thigh' + S] = { pos: [lp.x, lp.H[0], lp.H[1]], rot: [lp.th1, 0, 0] };
      out['shin' + S] = { pos: [lp.x, lp.N[0], lp.N[1]], rot: [lp.th2, 0, 0] };
      out['meta' + S] = { pos: [lp.x, lp.K[0], lp.K[1]], rot: [lp.th3, 0, 0] };
      out['foot' + S] = { pos: [lp.x, lp.F[0], lp.F[1]], rot: [lp.fp, 0, 0] };
      RAMS.forEach((R, i) => {
        const [a, b] = ramEnds(lp, R);
        out['ramC' + S + i] = { pos: [lp.x, a[0], a[1]], rot: [ang(a, b), 0, 0] };
        out['ramR' + S + i] = { pos: [lp.x, b[0], b[1]], rot: [ang(b, a), 0, 0] };
      });
      const e = gunEnv(t, sd, fire);
      // elevation: a slow sway at rest, raised and steadied while firing, a jump at each shot; drooping in death
      const sway = 0.035 * Math.sin(t * IW + sd * 1.3) + 0.02 * Math.sin(t * IW * 3 + sd), lag = walk ? 0.03 * Math.sin(TAU * (st.dist / STRIDE) * 2 - 0.9) : 0;
      let pitch = fire ? -0.14 - 0.05 * e.e : sway * 0.6 + lag;
      if (st.clip === 'death') pitch = 0.5 * smooth(st.k / 0.6);
      out['gun' + S] = { pos: [sd * GX, GY, GZ], rot: [pitch, 0, 0] };
      out['barrel' + S] = { pos: [sd * 0.12, 0, 0.17 - 0.075 * e.e] };
      const on = fire && e.ph < 0.09, r = ((e.n * 2 + (sd > 0 ? 1 : 0)) * 0.618) % 1;
      out['flash' + S] = { pos: [0, 0, 0.53], rot: [0, 0, r * TAU], s: on ? 0.85 + r * 0.4 : 0 };
      // the spent case: out of the port, up and away, tumbling
      const k = fire ? e.ph / 0.7 : 2;
      out['shell' + S] = k < 1 ? { pos: [sd * (0.2 + 0.4 * k), 0.03 + 0.28 * k - 0.6 * k * k, 0.04 - 0.12 * k], rot: [k * 9, k * 4 * sd, 0] } : { pos: [sd * 0.2, 0.03, 0.04], s: 0 };
    }
    return out;
  }
  return { hullMatrix, legPose, RAMS, bonesAt };
}
let MOTION = null;
const motion = (THREE) => MOTION || (MOTION = makeMotion(THREE));
const stateOf = (clip, phase, o) => ({ clip, t: o.t, dist: clip === 'walk' ? phase * STRIDE : 0, k: clip === 'death' ? phase : 0 });

export function pose(P, clip, phase, o) {
  const B = P.B, all = motion(P.K.THREE).bonesAt(stateOf(clip, phase, o));
  for (const name in all) {
    const b = B[name], v = all[name];
    b.position.set(...v.pos);
    if (v.q) b.quaternion.copy(v.q); else if (v.rot) b.rotation.set(...v.rot); else b.rotation.set(0, 0, 0);
    if (v.s !== undefined) b.scale.setScalar(Math.max(v.s, 1e-4));
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, PAL = K.PAL, V3 = THREE.Vector3, L0 = lod === 0, L1_ = lod <= 1, L2_ = lod === 2;
  // LOD 2 (see MODELS.md, "LOD 2"): LOD 1's outline and colour blocking, its triangles spent on the outline: a round
  // hull, a stack with a flared crown and two brass bands, guns with a dark lid and a muzzle brake, three-toed feet.
  // What lies flat inside the outline (leg plates, greaves, the door at the back) is a flat shape facing out.
  const flat = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))));
  // segment counts: the kit's fall-off with LOD, thinned a little more (the medium budget is 9000 / 2500 / 700)
  const S = (n, min = 3) => K.seg(Math.round(n * [0.42, 0.56, 0.4][lod]), Math.min(min, [99, 6, 4][lod]));
  const { lerp } = K;
  const mo = motion(THREE);

  // ------------------------------------------------------------------ bones, at rest in the idle clip's first pose
  const rest = mo.bonesAt({ clip: 'idle', t: 0, dist: 0, k: 0 });
  const bone = (name, parent) => { const r = rest[name]; K.bone(name, { parent, pos: r.pos, q: r.q, rot: r.rot }); return name; };
  bone('hull');
  for (const [, s] of SIDES) { bone('thigh' + s); bone('shin' + s); bone('meta' + s); bone('foot' + s); for (const i of [0, 1]) { bone('ramC' + s + i); bone('ramR' + s + i); } }
  for (const [, s] of SIDES) { bone('gun' + s, 'hull'); bone('barrel' + s, 'gun' + s); bone('flash' + s, 'barrel' + s); bone('shell' + s, 'gun' + s); }
  const add = (geo, mat, b, o = {}) => K.mesh(geo, mat, Object.assign({ bone: b }, o));

  // ------------------------------------------------------------------ materials
  const mCopper = M.copper({ rough: 0.55 }), mBrass = M.brass({ rough: 0.5 }), mDark = M.darkIron({ rough: 0.72 }), mIron = M.iron({ rough: 0.66 }), mSteel = M.steel({ rough: 0.5 });
  // the hull's gunmetal plate, a darker plate for the armour laid on it, the enamelled band (the library's worn
  // team-colour plate) and soot
  const mHull = M.plate({ color: 0x5c5e60, rough: 0.62, rep: [1, 1] }), mPaint = M.plate({ color: 0x45484c, rough: 0.66, rep: [1, 1] });
  const cm = C.mats(K), mEnamel = cm.platePaint, mSoot = cm.soot;
  const mFace = M.bone({ rough: 0.4 });
  const mFire = M.glow(PAL.fire, 1.6, { night: 4.2, flicker: 0.7, color: 0x1a0a04, rough: 0.5 });
  const mLamp = M.lamp(PAL.lamp, 0.06, 3.6);
  const mFlash = M.glow(0xff9640, 3.2, { ao: 0 });

  // rivets: small low domes; only at LOD 0 (further out they are part of the plate's look)
  const RIV = new THREE.SphereGeometry(1, 3, 1, 0, TAU, 0, Math.PI / 2);      // three facets: a rivet is a few pixels
  const rivet = (p, r, b, mat, n) => { if (L0) add(RIV, mat || mBrass, b, { pos: p, scale: [r, r, r], q: n ? K.qUp(n) : undefined }); };
  const qUp = K.qUp;
  // a cylinder between two points
  function rod(a, b, r, mat, bn, seg = 10) {
    const Av = new V3(...a), Bv = new V3(...b), d = Bv.clone().sub(Av), L = d.length();
    add(K.cyl(r, r, L, S(seg), lod > 0), mat, bn, { pos: Av.clone().addScaledVector(d, 0.5).toArray(), q: qUp(d.toArray()) });
  }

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
  // (the chamfers and rivets only up close)
  function panel(z0, z1, a0, a1, off, th, mat, o = {}) {
    const ins = o.ins || 0.014, r = 0.4, dai = ins / r, nz = Math.max(2, Math.round((o.nz || 8) * [0.55, 0.35, 0.25][lod])), na = Math.max(2, Math.round((o.na || 10) * [0.55, 0.35, 0.25][lod]));
    const zc = (z0 + z1) / 2, ac = (a0 + a1) / 2, C = hullP(zc, ac, off);
    if (lod === 2 && mat !== mEnamel) return;          // far away the gunmetal plates are one with the hull; the enamel stays
    add(gridGeo((u, v) => hullP(lerp(z0 + ins, z1 - ins, u), lerp(a0 + dai, a1 - dai, v), off + th), nz, na, () => hullN(zc, ac)), mat, 'hull');
    if (L0) {
      const edge = (f) => gridGeo((u, w) => { const [z, a, zi, ai] = f(u); return hullP(lerp(z, zi, w), lerp(a, ai, w), off + th * w); }, f.n, 1,
        () => { const [z, a] = f(0.5); return hullP(z, a, off).sub(C); });
      const e1 = (u) => [z0, lerp(a0, a1, u), z0 + ins, lerp(a0 + dai, a1 - dai, u)]; e1.n = na;
      const e2 = (u) => [z1, lerp(a0, a1, u), z1 - ins, lerp(a0 + dai, a1 - dai, u)]; e2.n = na;
      const e3 = (u) => [lerp(z0, z1, u), a0, lerp(z0 + ins, z1 - ins, u), a0 + dai]; e3.n = nz;
      const e4 = (u) => [lerp(z0, z1, u), a1, lerp(z0 + ins, z1 - ins, u), a1 - dai]; e4.n = nz;
      for (const e of [e1, e2, e3, e4]) add(edge(e), o.edge || mat, 'hull');
    }
    if (o.rivets && L0) {          // a row of rivets just inside the chamfer
      const k = o.rivets * 2.8, ri = 2.4 * ins, rai = ri / r;
      const zs = [z0 + ri, z1 - ri], as = [a0 + rai, a1 - rai];
      const nzr = Math.max(2, Math.round((z1 - z0) / k)), nar = Math.max(2, Math.round((a1 - a0) * r / k));
      for (let i = 0; i <= nzr; i++) for (const a of as) { const z = lerp(zs[0], zs[1], i / nzr); rivet(hullP(z, a, off + th).toArray(), 0.011, 'hull', null, hullN(z, a).toArray()); }
      for (let j = 1; j < nar; j++) for (const z of zs) { const a = lerp(as[0], as[1], j / nar); rivet(hullP(z, a, off + th).toArray(), 0.011, 'hull', null, hullN(z, a).toArray()); }
    }
  }
  // a raised band round the hull at z
  function band(zc, w, h, mat, rv) {
    const rings = (L0 ? [[zc - w / 2, 0], [zc - w / 2 + 0.004, h], [zc + w / 2 - 0.004, h], [zc + w / 2, 0]] : [[zc - w / 2, h], [zc + w / 2, h]]).map(([z, d]) => { const [rx, ry] = hullR(z); return { p: [0, 0, z], rx: rx + d, ry: ry + d }; });
    add(K.loft(rings, { seg: L2_ ? 8 : S(32, 8), caps: false, uRep: 4 }), mat, 'hull');
    if (rv) for (let i = 0; i < rv; i += 2) { const a = (i + 0.5) / rv * TAU; rivet(hullP(zc, a, h).toArray(), 0.01, 'hull'); }
  }

  // ------------------------------------------------------------------ the hull: gunmetal plate with darker armour laid on
  add(K.loft((L2_ ? HT.filter((_, i) => i !== 3 && i !== 5) : HT).map(([z, rx, ry]) => ({ p: [0, 0, z], rx, ry })), { seg: L2_ ? 8 : S(28, 10), uRep: 3, vRep: 1.5 }), mHull, 'hull');
  const R_ = (a) => Math.PI - a;          // mirror an angle to the left side
  // painted armour: a helmet cowl over the top front, a pauldron above each gun, a side plate below each gun
  // (the cowl's top in worn enamel: with the band, the owner's colour the game's camera finds from above)
  panel(-0.06, 0.37, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, 0.006, 0.026, mEnamel, { rivets: 0.08, nz: 10, na: 14, edge: mSteel });
  for (const sd of [1, -1]) {
    const f = (a) => (sd > 0 ? a : R_(a)), lo = (a, b) => [Math.min(f(a), f(b)), Math.max(f(a), f(b))];
    const [p0, p1] = lo(0.16, 0.86), [s0, s1] = lo(-0.78, -0.17);
    panel(-0.18, 0.26, p0, p1, 0.024, 0.028, mPaint, { rivets: 0.1, edge: mSteel });
    panel(-0.20, 0.22, s0, s1, 0.006, 0.022, mPaint, { rivets: 0.1, edge: mSteel });
  }
  // the iron belly and chin
  panel(-0.30, 0.40, -Math.PI + 0.86, -0.84, 0.004, 0.016, mDark, { rivets: 0.14, nz: 10, na: 10 });
  panel(0.32, 0.445, -Math.PI + 0.55, -0.55, 0.022, 0.02, mDark, { rivets: 0.13, nz: 6, na: 12 });
  for (const sd of [-1, 1]) {           // two headlamps at the cowl's front corners
    const p = hullP(0.36, Math.PI / 2 - sd * 0.9, 0.035);
    if (L0) add(K.cyl(0.042, 0.036, 0.07, S(14, 6)), mBrass, 'hull', { pos: [p.x, p.y, p.z + 0.02], rot: [Math.PI / 2, 0, 0] });
    if (L0) add(K.cyl(0.033, 0.033, 0.01, S(14, 6)), mLamp, 'hull', { pos: [p.x, p.y, p.z + 0.056], rot: [Math.PI / 2, 0, 0] });
  }
  // brass hoops round the boiler at the back, and a seam band in front
  band(-0.255, 0.04, 0.014, mCopper, 22);
  if (L0) band(-0.375, 0.03, 0.012, mCopper, 0);
  // the owner's colour: one enamelled band round the middle of the hull, behind the cowl
  band(-0.09, 0.15, 0.012, mEnamel, 0);
  // the viewport: a riveted brass bezel and a glass that lights at night, under the cowl's brow
  const VY = 0.03, VR = 0.125;
  if (L1_) add(K.lathe(L1_ ? [[VR + 0.04, -0.01], [VR + 0.04, 0.012], [VR + 0.025, 0.03], [VR, 0.03], [VR - 0.004, 0.0]] : [[VR + 0.04, 0], [VR + 0.03, 0.03], [VR, 0.03]], L1_ ? S(28, 8) : 8), mBrass, 'hull', { pos: [0, VY, 0.44], rot: [Math.PI / 2, 0, 0] });
  // the visor: an armour disc in the bezel with one lit slit across it (the driver's view when the hatch is shut)
  if (L1_) add(K.cyl(VR, VR, 0.02, S(28, 8), lod > 1), mPaint, 'hull', { pos: [0, VY, 0.455], rot: [Math.PI / 2, 0, 0] });
  else add(new THREE.CircleGeometry(VR, 8), mPaint, 'hull', { pos: [0, VY, 0.466] });
  if (L1_) add(K.box(1.6 * VR, 0.022, 0.012, 0), mLamp, 'hull', { pos: [0, VY + 0.015, 0.468] });
  if (L0) add(K.box(1.7 * VR, 0.012, 0.03, 0), mDark, 'hull', { pos: [0, VY + 0.035, 0.472] });
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * TAU; rivet([Math.cos(a) * (VR + 0.024), VY + Math.sin(a) * (VR + 0.024), 0.468], 0.009, 'hull', null, [0, 0, 1]); }
  // the cab: the hull's front is the driver's armoured cabin, shut (no one shows outside). On the cowl's crown his
  // cupola: a short armoured drum with vision slits round it, lit from inside at night like the visor's slit, a domed
  // lid on a hinge at its back with a grab handle, and a periscope through the lid's front
  {
    const z = 0.04, y = hullR(z)[1] - 0.01, CH = 0.075, CR = 0.105;
    add(K.cyl(CR, CR + 0.012, CH, S(20, 8), lod > 1), mPaint, 'hull', { pos: [0, y + CH / 2, z] });
    if (L1_) add(K.torus(CR + 0.004, 0.008, 3, S(20, 8)), mBrass, 'hull', { pos: [0, y + CH, z], rot: [Math.PI / 2, 0, 0] });
    // the slits: four round the front half and the sides (the stack is behind), dark glass lit at night
    if (L1_) for (const a of [-1.2, -0.4, 0.4, 1.2]) add(K.box(0.05, 0.014, 0.01, 0), mLamp, 'hull', { pos: [Math.sin(a) * (CR + 0.004), y + CH * 0.6, z + Math.cos(a) * (CR + 0.004)], rot: [0, a, 0] });
    if (L0) for (const a of [-1.2, -0.4, 0.4, 1.2]) add(K.box(0.062, 0.008, 0.018, 0), mDark, 'hull', { pos: [Math.sin(a) * (CR + 0.008), y + CH * 0.6 + 0.013, z + Math.cos(a) * (CR + 0.008)], rot: [0, a, 0] });
    // the lid: a shallow dome on the drum
    add(new THREE.SphereGeometry(0.2, S(20, 8), 2, 0, TAU, 0, 0.55), mPaint, 'hull', { pos: [0, y + CH + 0.03 - 0.2, z], uv: false });
    if (L1_) for (const sx of [-1, 1]) add(K.cyl(0.014, 0.014, 0.036, 6), mDark, 'hull', { pos: [sx * 0.045, y + CH + 0.006, z - CR + 0.006], rot: [0, 0, Math.PI / 2] });
    if (L0) { for (const sx of [-1, 1]) rod([sx * 0.035, y + CH + 0.02, z - 0.04], [sx * 0.035, y + CH + 0.04, z - 0.035], 0.005, mBrass, 'hull', 4); rod([-0.035, y + CH + 0.04, z - 0.035], [0.035, y + CH + 0.04, z - 0.035], 0.005, mBrass, 'hull', 4); }
    // the periscope: a little armoured head on a stalk at the lid's front, its glass dark
    add(K.box(0.055, 0.045, 0.05, L0 ? 0.006 : 0), mPaint, 'hull', { pos: [0, y + CH + 0.06, z + 0.055] });
    if (L1_) add(K.cyl(0.018, 0.02, 0.04, S(8, 5)), mDark, 'hull', { pos: [0, y + CH + 0.03, z + 0.055] });
    if (L1_) add(new THREE.PlaneGeometry(0.04, 0.018), cm.glassDark, 'hull', { pos: [0, y + CH + 0.064, z + 0.0806] });
  }
  // the boiler's firebox door at the back: an iron door, glowing slots behind a grille
  if (L1_) add(K.cyl(0.13, 0.13, 0.04, S(24, 8)), mDark, 'hull', { pos: [0, -0.05, -0.465], rot: [Math.PI / 2, 0, 0] });
  else add(new THREE.CircleGeometry(0.13, 8), mDark, 'hull', { pos: [0, -0.05, -0.47], rot: [0, Math.PI, 0] });
  if (L0) add(K.torus(0.13, 0.014, 4, S(20, 8)), mBrass, 'hull', { pos: [0, -0.05, -0.485] });
  if (L1_) for (const y of [-0.05, 0, 0.05]) add(K.box(0.15, 0.022, 0.02, 0), mFire, 'hull', { pos: [0, -0.05 + y, -0.488] });
  else add(flat([[-0.075, -0.06], [0.075, -0.06], [0.075, 0.06], [-0.075, 0.06]]), mFire, 'hull', { pos: [0, -0.05, -0.475], rot: [0, Math.PI, 0] });
  if (L0) for (const y of [-0.075, -0.025, 0.025, 0.075]) add(K.box(0.17, 0.014, 0.016, 0), mDark, 'hull', { pos: [0, -0.05 + y, -0.494] });
  // the smokestack: an iron flue with brass collars, a flared crown and a soot-black mouth
  const SZ = -0.27, SY0 = 0.30, SH = 0.44;
  add(K.lathe(L0 ? [[0, 0], [0.085, 0], [0.085, 0.05], [0.068, 0.07], [0.066, SH - 0.08], [0.09, SH - 0.03], [0.1, SH], [0.088, SH + 0.006], [0.07, SH - 0.02], [0.0, SH - 0.02]] : [[0.085, 0], [0.068, 0.07], [0.066, SH - 0.08], [0.1, SH], [0.0, SH - 0.02]].slice(L2_ ? 1 : 0), L2_ ? 6 : S(20, 7)), mDark, 'hull', { pos: [0, SY0, SZ] });
  if (L1_) for (const y of [0.075, SH - 0.1]) add(K.torus(0.07, 0.013, 3, S(16, 8)), mBrass, 'hull', { pos: [0, SY0 + y, SZ], rot: [Math.PI / 2, 0, 0] });
  if (L0) add(K.cyl(0.069, 0.069, 0.004, 20), mDark, 'hull', { pos: [0, SY0 + SH - 0.018, SZ] });
  // soot: the stack's crown and the hull round its foot blackened
  if (L1_) add(K.cyl(0.19, 0.2, 0.02, S(20, 6)), mSoot, 'hull', { pos: [0, SY0 - 0.012, SZ], scale: [1, 1, 0.9] });
  if (L1_) add(K.cyl(0.101, 0.09, 0.05, S(20, 6), true), mSoot, 'hull', { pos: [0, SY0 + SH - 0.02, SZ] });
  // a flange where the stack meets the boiler, and its rivets
  if (L0) add(K.lathe([[0.075, 0.0], [0.135, -0.005], [0.14, 0.012], [0.09, 0.03], [0.07, 0.04]], S(20, 8)), mDark, 'hull', { pos: [0, SY0 + 0.02, SZ] });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rivet([Math.cos(a) * 0.115, SY0 + 0.025, SZ + Math.sin(a) * 0.115], 0.009, 'hull', mSteel); }
    // the safety valve: a brass body, a lever on a post, a weight at its end
  if (L0) {
    const p = hullP(-0.15, Math.PI / 2 - 0.42, 0);
    add(K.lathe([[0, 0], [0.03, 0], [0.03, 0.03], [0.022, 0.04], [0.022, 0.07], [0.012, 0.075], [0, 0.075]], S(12, 6)), mBrass, 'hull', { pos: [p.x, p.y - 0.01, p.z] });
    add(K.box(0.012, 0.012, 0.16, 0), mDark, 'hull', { pos: [p.x, p.y + 0.072, p.z - 0.06], rot: [0.12, 0, 0] });
    if (L0) add(K.cyl(0.007, 0.007, 0.08, 6), mDark, 'hull', { pos: [p.x, p.y + 0.035, p.z + 0.02] });
    add(K.ball(0.022, S(10, 5), S(8, 4)), mDark, 'hull', { pos: [p.x, p.y + 0.085, p.z - 0.135] });
  }
  // the boiler's sight glass, on the left rear: a glass tube between two brass cocks
  if (L0) {
    const a0 = Math.PI - 0.62, a1 = Math.PI + 0.04, z = -0.39, t = hullP(z, a0, 0.045), b = hullP(z, a1, 0.045);
    rod(t.toArray(), b.toArray(), 0.013, mLamp, 'hull', 8);
    for (const [Pp, a] of [[t, a0], [b, a1]]) {
      add(K.box(0.04, 0.035, 0.035, 0.008, 1), mBrass, 'hull', { pos: Pp.toArray() });
      rod(Pp.toArray(), hullP(z, a, -0.02).toArray(), 0.009, mBrass, 'hull', 6);
    }
  }
  // a grab rail on the right rear, on three standoffs
  if (L0) {
    const pts = [0.5, 0.2, -0.1].map((a) => hullP(-0.405, a, 0.05));
    add(K.tube(pts.map((v) => v.toArray()), 0.009, { radial: L0 ? 6 : 4, seg: L0 ? 10 : 5, tension: 0 }), mSteel, 'hull');
    if (L0) for (const a of [0.5, 0.2, -0.1]) rod(hullP(-0.405, a, 0.05).toArray(), hullP(-0.405, a, -0.01).toArray(), 0.008, mDark, 'hull', 6);
  }
  // the maker's plate, on the right cheek
  if (L0) {
    const z = 0.385, a = -0.5, n = hullN(z, a), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), n), p = hullP(z, a, 0.004);
    const f = new THREE.Matrix4().compose(p, q, new V3(1, 1, 1));
    add(K.box(0.1, 0.055, 0.006, 0), mBrass, 'hull', { m: f });
    add(K.box(0.08, 0.008, 0.004, 0), mDark, 'hull', { pos: [0, 0.008, 0.003], m: f });
    add(K.box(0.06, 0.006, 0.004, 0), mDark, 'hull', { pos: [-0.01, -0.01, 0.003], m: f });
  }
  // two stays from the stack down to the hull
  if (L0) for (const sd of [-1, 1]) rod([sd * 0.07, SY0 + 0.3, SZ], [sd * 0.2, 0.28, SZ - 0.02], 0.008, mDark, 'hull', 5);
  // the pressure gauge (left) and the whistle (right) on the boiler's shoulders
  if (L0) {
    const n = hullN(-0.17, Math.PI / 2 + 0.55), p = hullP(-0.17, Math.PI / 2 + 0.55, 0.0), q = qUp(n.toArray());
    const atn = (d) => p.clone().addScaledVector(n, d).toArray();
    if (L0) add(K.cyl(0.018, 0.018, 0.06, 8), mBrass, 'hull', { pos: atn(0.02), q });
    add(K.cyl(0.055, 0.06, 0.035, S(18, 8)), mBrass, 'hull', { pos: atn(0.06), q });
    add(K.cyl(0.046, 0.046, 0.004, S(18, 8)), mFace, 'hull', { pos: atn(0.078), q });
    if (L0) { const needle = new THREE.Matrix4().compose(new V3(...atn(0.081)), q, new V3(1, 1, 1)); add(K.box(0.006, 0.002, 0.04, 0), mDark, 'hull', { pos: [0.012, 0, 0.0], rot: [0, 0.7, 0], m: needle }); }
    const pw = hullP(-0.36, Math.PI / 2 - 0.62, 0);
    if (L0) add(K.cyl(0.012, 0.012, 0.07, 8), mBrass, 'hull', { pos: [pw.x, pw.y + 0.03, pw.z] });
    add(K.lathe([[0, 0], [0.028, 0], [0.03, 0.01], [0.024, 0.07], [0.03, 0.075], [0.022, 0.09], [0, 0.092]], S(12, 6)), mBrass, 'hull', { pos: [pw.x, pw.y + 0.06, pw.z] });
  }
  // a valve wheel at the back, where the steam wisps leak
  const VALVE = hullP(-0.36, -0.55, 0.03);
  if (L0) {
    const n = hullN(-0.36, -0.55), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), n);
    add(K.torus(0.036, 0.007, 3, 8), mBrass, 'hull', { pos: VALVE.toArray(), q });
    if (L0) for (const r of [0, Math.PI / 2]) add(K.box(0.07, 0.008, 0.008, 0), mBrass, 'hull', { pos: VALVE.toArray(), q: q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), r)) });
    if (L0) add(K.cyl(0.012, 0.012, 0.06, 8), mBrass, 'hull', { pos: hullP(-0.36, -0.55, 0.0).toArray(), q: qUp(n.toArray()) });
  }
  // steam lines from the boiler round the flanks down to the hips, copper with brass flanges
  for (const sd of [-1, 1]) {
    const pts = [[sd * 0.15, -0.13, -0.43], [sd * 0.29, -0.21, -0.35], [sd * 0.37, -0.3, -0.22], [sd * 0.37, -0.38, -0.1], [sd * 0.36, HIPY + 0.1, 0.02]];
    if (L0) add(K.tube(pts, 0.017, { seg: 12, radial: 5 }), mCopper, 'hull');
    if (L0) for (const k of [0.08, 0.5, 0.92]) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), Pp = c.getPoint(k), T = c.getTangent(k); add(K.cyl(0.026, 0.026, 0.018, 6, true), mBrass, 'hull', { pos: Pp.toArray(), q: qUp(T.toArray()) }); }
  }
  // the pelvis: a cross beam carrying the hip axle, a brass slewing ring under the hull
  add(K.box(0.5, 0.15, 0.3, L0 ? 0.03 : 0, 1), mDark, 'hull', { pos: [0, HIPY + 0.03, 0] });
  if (L0) add(K.lathe([[0.16, 0], [0.22, 0], [0.23, 0.025], [0.22, 0.05], [0.16, 0.05]], S(28, 10)), mBrass, 'hull', { pos: [0, HIPY + 0.1, 0] });
  for (let i = 0; i < 12; i += 2) { const a = i / 12 * TAU; rivet([Math.cos(a) * 0.205, HIPY + 0.152, Math.sin(a) * 0.205], 0.01, 'hull', mDark); }
  if (L1_) add(K.cyl(0.06, 0.06, 2 * LX, S(14, 6), lod > 1), mSteel, 'hull', { pos: [0, HIPY, 0], rot: [0, 0, Math.PI / 2] });
  // hip brackets hanging from the hull, inside the thighs
  if (lod < 2) for (const sd of [-1, 1]) add(K.extrude([[-0.16, -0.06], [0.16, -0.06], [0.11, 0.2], [-0.13, 0.2]], 0.035, L0 ? 0.008 : 0, 1), mDark, 'hull', { pos: [sd * (LX - 0.12), HIPY, 0], rot: [0, Math.PI / 2, 0] });
  // gun mount collars on the hull sides
  if (L1_) for (const sd of [-1, 1]) add(K.torus(0.068, 0.018, L0 ? 5 : 3, S(16, 6)), mBrass, 'hull', { pos: [sd * 0.405, GY, GZ], rot: [0, Math.PI / 2, 0] });
  else if (lod < 2) for (const sd of [-1, 1]) add(new THREE.CircleGeometry(0.086, 6), mBrass, 'hull', { pos: [sd * 0.41, GY, GZ], rot: [0, sd * Math.PI / 2, 0] });

  // ------------------------------------------------------------------ the guns (gun frame: x outward = sd)
  for (const [sd, s] of SIDES) {
    const m = 'gun' + s, b = 'barrel' + s, X = (x) => sd * x;
    if (L1_) add(K.cyl(0.05, 0.05, 0.14, S(14, 6)), mDark, m, { pos: [X(0.0), 0, 0], rot: [0, 0, Math.PI / 2] });             // trunnion
    add(K.box(0.13, 0.15, 0.34, L0 ? 0.025 : 0, 1), mIron, m, { pos: [X(0.12), 0, 0.0] });                         // receiver
    if (L1_) add(K.box(0.145, 0.024, 0.28, 0), mDark, m, { pos: [X(0.12), 0.083, 0.02] });                                    // its lid
    else add(flat([[-0.0725, -0.14], [0.0725, -0.14], [0.0725, 0.14], [-0.0725, 0.14]]), mDark, m, { pos: [X(0.12), 0.093, 0.02], rot: [-Math.PI / 2, 0, 0] });
    if (lod < 2) add(K.box(0.012, 0.09, 0.22, 0), mDark, m, { pos: [X(0.19), -0.01, 0.0] });                          // side plate
    if (L0) {
      add(K.box(0.014, 0.04, 0.06, 0), mSteel, m, { pos: [X(0.197), 0.03, 0.04] });                                   // ejection port
      for (const z of [-0.09, 0.09]) for (const y of [-0.045, 0.025]) rivet([X(0.198), y, z], 0.008, m, null, [sd, 0, 0]);
      add(K.box(0.12, 0.05, 0.12, 0.012, 1), mDark, m, { pos: [X(0.12), -0.09, -0.08] });                            // grip under it
      rod([X(0.185), 0.0, -0.17], [X(0.235), 0.0, -0.17], 0.007, mSteel, m, 6);                                        // cocking handle
      add(K.ball(0.014, 4, 3), mDark, m, { pos: [X(0.24), 0.0, -0.17] });
      add(K.box(0.006, 0.04, 0.012, 0), mDark, m, { pos: [X(0.15), 0.115, 0.13] });                                   // a sight post
    }
    if (L1_) add(K.box(0.11, 0.12, 0.05, L0 ? 0.012 : 0, 1), mDark, m, { pos: [X(0.12), -0.005, -0.18] });                     // the breech block
    // the ammunition drum behind and above, with its end plates
    add(K.cyl(0.095, 0.095, 0.11, L2_ ? 5 : S(22, 8)), mDark, m, { pos: [X(0.12), 0.1, -0.17], rot: [0, 0, Math.PI / 2] });
    if (L0) for (const sg of [-1, 1]) add(K.cyl(0.082, 0.082, 0.012, S(16, 8)), mDark, m, { pos: [X(0.12) + sg * 0.058, 0.1, -0.17], rot: [0, 0, Math.PI / 2] });
    // the barrel (recoils): a cooling jacket with holes, the bore, a two-baffle muzzle brake
    add(K.cyl(0.05, 0.05, 0.3, S(18, 7), lod > 0), mSteel, b, { pos: [0, 0, 0.15], rot: [Math.PI / 2, 0, 0] });
    if (L1_) for (const z of [0.012, 0.288]) add(K.cyl(0.058, 0.058, 0.024, S(16, 7), lod > 0), mDark, b, { pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
    if (L0) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {          // the jacket's cooling holes
      const a = (j + (i % 2) * 0.5) / 4 * TAU + 0.4, z = 0.07 + i * 0.055;
      add(new THREE.CircleGeometry(0.013, 4), mDark, b, { pos: [Math.cos(a) * 0.0505, Math.sin(a) * 0.0505, z], q: new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(Math.cos(a), Math.sin(a), 0)) });
    }
    add(K.cyl(0.026, 0.028, 0.2, S(12, 5), true), mSteel, b, { pos: [0, 0, 0.39], rot: [Math.PI / 2, 0, 0] });
    for (const z of lod < 2 ? [0.47, 0.515] : [0.49]) add(K.cyl(0.044, 0.044, lod < 2 ? 0.025 : 0.06, S(12, 6), lod > 1), mDark, b, { pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
    if (L0) add(K.cyl(0.03, 0.03, 0.07, 6, true), mDark, b, { pos: [0, 0, 0.495], rot: [Math.PI / 2, 0, 0] });
    // the flash: a cone forward and jets from the brake's sides (the bone is scaled to nothing between shots)
    const fb = 'flash' + s;
    if (L1_) add(K.cone(0.075, 0.26, S(10, 6)), mFlash, fb, { pos: [0, 0, 0.13], rot: [Math.PI / 2, 0, 0] });   // (further out the FX layer's muzzle flash)
    if (L0) {
      add(K.cone(0.03, 0.12, 6), mFlash, fb, { pos: [0, 0, 0.2], rot: [Math.PI / 2, 0, 0], scale: [1, 1.8, 1] });
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; add(K.cone(0.022, 0.14, 5), mFlash, fb, { pos: [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.06], q: qUp([Math.cos(a) * 0.8, Math.sin(a) * 0.8, 1]) }); }
      for (const sg of [-1, 1]) add(K.cone(0.028, 0.1, 6), mFlash, fb, { pos: [sg * 0.06, 0, -0.025], rot: [0, 0, -sg * Math.PI / 2] });
    }
    K.light({ bone: fb, pos: [0, 0, 0.08], color: 0xffb060, size: 0.55, day: 0.9, night: 0.9, when: 'shot' });
    K.emit('muzzle', { bone: fb, pos: [0, 0, 0.05], dir: [0, 0, 1], when: 'shot', size: [0.1, 0.35], color: 0xfff0c0 });
    // a spent case
    if (L1_) add(K.cyl(0.016, 0.016, 0.06, S(8, 5)), mBrass, 'shell' + s, { rot: [Math.PI / 2, 0, 0] });
  }

  // a brass bearing cap on each end of a joint drum (half length hl, radius r), a steel pin through it
  function bearing(bn, hl, r) {
    if (lod > 0) return;
    for (const sg of [-1, 1]) add(K.lathe([[r, 0], [r * 0.7, 0.02], [0, 0.03]], 7), mBrass, bn, { pos: [sg * hl, 0, 0], rot: [0, 0, -sg * Math.PI / 2] });
  }
  // ------------------------------------------------------------------ the legs (each part in its bone's frame, hanging along -y)
  for (const [sd, s] of SIDES) {
    const X = (x) => sd * x, thigh = 'thigh' + s, shin = 'shin' + s, mt = 'meta' + s, foot = 'foot' + s;
    // thigh: a boxy iron beam, a hip drum, a painted plate on the outside and a steam hose behind
    add(K.loft([{ p: [0, 0.04, 0], rx: 0.115, ry: 0.14, n: 4 }, ...(L2_ ? [] : [{ p: [0, -0.12, 0], rx: 0.11, ry: 0.125, n: 4 }]), { p: [0, -L1 + 0.05, 0], rx: 0.09, ry: 0.095, n: 4 }, { p: [0, -L1, 0], rx: 0.07, ry: 0.07, n: 3 }], { up: [0, 0, 1], caps: !L2_, seg: S(16, 8) }), mDark, thigh);
    add(K.cyl(0.125, 0.125, 0.22, L2_ ? 5 : S(20, 7)), mDark, thigh, { rot: [0, 0, Math.PI / 2] });
    if (L1_) add(K.cyl(0.065, 0.075, 0.03, S(18, 7)), mBrass, thigh, { pos: [X(0.11), 0, 0], rot: [0, 0, sd * Math.PI / 2] });
    if (L0) { add(K.cyl(0.022, 0.022, 0.02, 6), mSteel, thigh, { pos: [X(0.13), 0, 0], rot: [0, 0, Math.PI / 2] }); }
    const plate = [[0.13, -0.08], [0.04, -0.05], [-0.1, -0.08], [-0.1, -0.2], [-0.06, -0.36], [0.05, -0.4], [0.11, -0.26]];
    if (L1_) add(K.extrude(plate.map(([z, y]) => [-z * 1.15, y * 0.84]), 0.022, L0 ? 0.008 : 0, 1), mPaint, thigh, { pos: [X(0.118), 0, 0], rot: [0, Math.PI / 2, 0] });
    else add(flat(plate.map(([z, y]) => [sd > 0 ? -z * 1.15 : z * 1.15, y * 0.84])), mPaint, thigh, { pos: [X(0.13), 0, 0], rot: [0, sd * Math.PI / 2, 0] });
    for (const [z, y] of [[0.09, -0.11], [-0.07, -0.11], [-0.05, -0.33], [0.06, -0.35], [0.1, -0.24], [-0.08, -0.22]]) rivet([X(0.142), y * 0.84, z * 1.15], 0.009, thigh, null, [sd, 0, 0]);
    // shin: a lighter iron beam, the brass knee drum, a ridged painted greave on its front
    add(K.loft([{ p: [0, 0.0, 0], rx: 0.098, ry: 0.098, n: 4 }, { p: [0, -0.2, 0], rx: 0.09, ry: 0.092, n: 4 }, { p: [0, -L2, 0], rx: 0.072, ry: 0.075, n: 4 }], { up: [0, 0, 1], caps: !L2_, seg: S(16, 8) }), mIron, shin);
    add(K.cyl(0.075, 0.075, 0.19, L2_ ? 5 : S(20, 7)), mDark, shin, { rot: [0, 0, Math.PI / 2] });
    bearing(shin, 0.095, 0.072);
    for (const sg of [-1, 1]) {
      const sh = [[0, 0.0], [sg * 0.085, -0.03], [sg * 0.075, -0.25], [0, -0.33]];
      if (L1_) add(K.extrude(sg > 0 ? sh : sh.slice().reverse(), 0.018, L0 ? 0.006 : 0, 1), mPaint, shin, { pos: [0, -0.04, 0.09], rot: [0, sg * 0.32, 0] });
      else add(flat(sg > 0 ? sh : sh.slice().reverse()), mPaint, shin, { pos: [0, -0.04, 0.1], rot: [0, sg * 0.32, 0] });
    }
    for (const y of [-0.1, -0.22]) for (const sg of [-1, 1]) rivet([sg * 0.05, y, 0.084 - 0.05 * 0.33], 0.008, shin, null, [0, 0, 1]);
    if (L0) for (const z of [-0.075, 0.075]) add(K.box(0.03, 0.05, 0.04, 0), mDark, shin, { pos: [0, z > 0 ? -0.22 : -0.12, z] });   // ram lugs
    // metatarsal: a hock drum and a narrow iron beam with a steel spring sleeve
    add(K.cyl(0.056, 0.056, 0.15, L2_ ? 5 : S(16, 6)), mDark, mt, { rot: [0, 0, Math.PI / 2] });
    bearing(mt, 0.075, 0.055);
    add(K.loft([{ p: [0, 0, 0], rx: 0.07, ry: 0.075, n: 4 }, { p: [0, -LM + 0.03, 0], rx: 0.06, ry: 0.062, n: 4 }], { up: [0, 0, 1], caps: !L2_, seg: S(14, 6) }), mDark, mt);
    // the spring: three ribs on a lathe (a real coil cost 800 triangles a leg)
    if (L0) add(K.lathe(Array.from({ length: 7 }, (_, i) => [i % 2 ? 0.076 : 0.062, -0.08 - i / 6 * 0.15]), 7), mSteel, mt);
    else add(K.cyl(0.072, 0.072, 0.15, L2_ ? 5 : 8, true), mSteel, mt, { pos: [0, -0.155, 0] });   // (a light band low on the leg: part of the colour blocking)
    if (L0) add(K.box(0.03, 0.05, 0.03, 0), mDark, mt, { pos: [0, -0.18, 0.06] });
    // foot: an ankle ball, a heavy pad, three splayed toes with steel claws and a back spur
    if (L1_) add(K.ball(0.052, S(12, 6), S(8, 4)), mBrass, foot);
    add(K.box(0.12, 0.09, 0.12, L0 ? 0.025 : 0, 1), mIron, foot, { pos: [0, -0.045, 0.01] });
    if (L1_) add(K.box(0.3, 0.055, 0.26, L0 ? 0.02 : 0, 1), mDark, foot, { pos: [0, -AH + 0.0275, 0.02] });
    else {
      // the pad and its three splayed toes as one low outline seen from above (LOD 1's toes reach 0.19 x 1.15 out)
      const toe = (k, l) => { const sp = k * 0.48 + X(0.06); return [Math.sin(sp) * l * 1.4, 0.05 + Math.cos(sp) * l * 1.4]; }, w = 0.04;
      const out = [[-0.15, -0.1], [-0.15, 0.06]];
      for (const k of [-1, 0, 1]) { const a = toe(k, 0.08), b = toe(k, 0.25), sp = k * 0.48 + X(0.06), cx = Math.cos(sp) * w, sx = Math.sin(sp) * w; out.push([a[0] - cx, a[1] + sx], b, [a[0] + cx, a[1] - sx]); }
      out.push([0.15, 0.06], [0.15, -0.1]);
      add(flat(out.map(([x, z]) => [x, -z])), mDark, foot, { pos: [0, -AH + 0.05, 0], rot: [-Math.PI / 2, 0, 0] });   // (its 0.05 of height is a pixel)
    }
    for (const k of [-1, 0, 1]) {
      const sp = k * 0.48 + X(0.06), d = (l) => [Math.sin(sp) * l, Math.cos(sp) * l], y0 = -AH;
      const Pt = (l, y) => [d(l)[0] * 1.4, y0 + y * 1.15, 0.05 + d(l)[1] * 1.4];
      if (L1_) add(K.loft(L0 ? [{ p: Pt(0.0, 0.035), rx: 0.052, ry: 0.036, n: 3, flat: 0.3 }, { p: Pt(0.1, 0.045), rx: 0.045, ry: 0.032, n: 3, flat: 0.3 }, { p: Pt(0.19, 0.026), rx: 0.032, ry: 0.022, n: 3, flat: 0.3 }] : [{ p: Pt(0.0, 0.035), rx: 0.052, ry: 0.036, n: 3, flat: 0.3 }, { p: Pt(0.19, 0.026), rx: 0.032, ry: 0.022, n: 3, flat: 0.3 }], { seg: S(10, 5) }), mDark, foot);
      if (L0) add(K.cone(0.022, 0.07, S(8, 4)), mSteel, foot, { pos: Pt(0.225, 0.014), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.35, sp, 0, 'YXZ')) });
    }
    if (L0) add(K.loft([{ p: [0, -AH + 0.035, -0.04], rx: 0.04, ry: 0.032, n: 3, flat: 0.3 }, { p: [0, -AH + 0.022, -0.14], rx: 0.026, ry: 0.02, n: 3, flat: 0.3 }], { seg: S(10, 5) }), mDark, foot);
  }

  // ------------------------------------------------------------------ the rams: a brass-glanded cylinder and a steel rod each
  // a clevis: two cheeks either side of the eye and a pin through them
  function clevis(bn) {
    if (lod > 0) return;
    for (const sg of [-1, 1]) add(K.box(0.01, 0.05, 0.045, 0), mDark, bn, { pos: [sg * 0.024, 0.006, 0] });
    if (L0) add(K.cyl(0.011, 0.011, 0.07, 5, true), mSteel, bn, { rot: [0, 0, Math.PI / 2] });
  }
  // (far away the rams are under a pixel wide: the legs go without them)
  if (L1_) for (const [, s] of SIDES) mo.RAMS.forEach((R, i) => {
    const c = 'ramC' + s + i, r = 'ramR' + s + i, c0 = 0.035, cl = R.lc - c0;
    // each cylinder in a housing of plate (heavier than a bare cylinder, and it reads from the game's camera); up
    // close a neck down to the clevis
    add(K.box(R.r * 3.2, cl * 0.82, R.r * 3, L0 ? 0.008 : 0, 1), mPaint, c, { pos: [0, -c0 - cl * 0.45, 0] });
    if (L0) add(K.cyl(R.r * 0.6, R.r * 0.6, c0 - 0.012, 5, true), mDark, c, { pos: [0, -(c0 + 0.012) / 2, 0] });
    clevis(c);
    add(K.cyl(R.r * 0.42, R.r * 0.42, R.lr, [5, 5, 3][lod], true), mSteel, r, { pos: [0, -R.lr / 2 - 0.012, 0] });
    if (L0) add(K.cyl(0.018, 0.018, 0.03, 6, true), mDark, r, { rot: [0, 0, Math.PI / 2] });
    clevis(r);
  });

  // ------------------------------------------------------------------ flexible hoses, skinned across the joints
  // Laid out at rest (the idle pose) through points on several bones, then weighted to two bones at a time along
  // their length (hull, thigh, shin...), so they bend over the joints.
  function hose(keys, r) {
    const P = keys.map((k) => new V3(...k.p).applyMatrix4(K.restWorld(k.b)));
    const curve = new THREE.CatmullRomCurve3(P, false, 'catmullrom', 0.5), seg = (L0 ? 2 : lod === 1 ? 2 : 1) * keys.length, rad = L0 ? 4 : lod === 1 ? 4 : 3;
    const lens = curve.getLengths(400), tot = lens[400], uk = keys.map((_, i) => lens[Math.round(i / (keys.length - 1) * 400)] / tot);
    const g = new THREE.TubeGeometry(curve, seg, r, rad, false);
    K.skin(g, mDark, (i) => {
      const u = Math.floor(i / (rad + 1)) / seg;
      let k = 0; while (k < keys.length - 2 && u > uk[k + 1]) k++;
      const w = smooth((u - uk[k]) / (uk[k + 1] - uk[k])), o = {};
      o[keys[k].b] = (o[keys[k].b] || 0) + 1 - w; o[keys[k + 1].b] = (o[keys[k + 1].b] || 0) + w;
      return o;
    });
    // a brass clip at each end
    if (L0) for (const [i, t] of [[0, 0.02], [keys.length - 1, 0.98]]) {
      const T = curve.getTangentAt(t).transformDirection(K.restWorld(keys[i].b).clone().invert());
      add(K.cyl(r * 1.5, r * 1.5, 0.022, 6, true), mBrass, keys[i].b, { pos: keys[i].p, q: qUp(T.toArray()) });
    }
  }
  for (const [sd, s] of SIDES) {
    if (L1_) hose([{ b: 'hull', p: [sd * 0.36, HIPY + 0.1, 0.02] }, { b: 'hull', p: [sd * 0.37, HIPY + 0.03, 0.16] }, { b: 'thigh' + s, p: [sd * 0.03, -0.17, 0.125] },
      { b: 'thigh' + s, p: [sd * 0.03, -L1 + 0.02, 0.135] }, { b: 'shin' + s, p: [sd * 0.03, -0.12, -0.095] }], 0.016);
    if (L0) hose([{ b: 'shin' + s, p: [sd * 0.1, -0.18, -0.02] }, { b: 'shin' + s, p: [sd * 0.13, -L2 + 0.03, -0.07] }, { b: 'meta' + s, p: [sd * 0.1, -0.15, -0.02] }], 0.012);
  }

  // ------------------------------------------------------------------ smoke, steam and light, as data for the FX layer
  K.emit('smoke', { bone: 'hull', pos: [0, SY0 + SH + 0.02, SZ], dir: [0, 1, -0.15], rate: { idle: 2, walk: 3.2, attack: 2.8, death: 5 }, life: 2.2, speed: 0.55, spread: 0.08, rise: 0.12, size: [0.14, 0.75], color: 0x2a2624, color2: 0x8a8580, alpha: 0.75 });
  K.emit('steam', { bone: 'hull', pos: [VALVE.x - 0.02, VALVE.y, VALVE.z - 0.02], dir: [-0.4, 0.8, -0.6], rate: { idle: 2.3, walk: 1.6 }, life: 1.3, speed: 0.3, spread: 0.06, rise: 0.15, size: [0.08, 0.45], color: 0xf4f4f4, color2: 0xd8dde2, alpha: 0.28 });
  K.light({ bone: 'hull', pos: [0, 0.02, 0.5], color: PAL.lamp, size: 0.45, day: 0.05, night: 0.9 });
  K.light({ bone: 'hull', pos: [0, -0.05, -0.52], color: PAL.fire, size: 0.6, day: 0.12, night: 0.85, flicker: 0.5 });
}
