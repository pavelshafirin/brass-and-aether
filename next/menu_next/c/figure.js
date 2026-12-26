// STAND-IN. A jointed figure for the kinds that have no model yet (Rifleman, Engineer, Briar Archer, Thornspear,
// handlers, quartermasters, runners). It is deliberately a mannequin: smooth matte limbs in one neutral colour, with
// only what the eye needs to read the role (a cap or a hood, the owner's colour as a sash, what it holds). When the
// real infantry rigs arrive, cast.js points these ids at them and this file goes.
//
// Height 0.70 tiles (a Rifleman, view3d/DESIGN.md). The figure faces +z. Joints are plain groups; a pose is a set of
// joint angles (see POSE below), and actions are functions of time that return a pose, so every frame can be drawn
// on its own (the film tool draws them out of order).
import * as K from '../../view3d_demo/kit.js';
const THREE = K.THREE, TAU = Math.PI * 2, { clamp, lerp, smooth } = K;

// body measures (tiles)
const LEG1 = 0.175, LEG2 = 0.165, ANK = 0.028, HIP_Y = LEG1 + LEG2 + ANK, HIP_X = 0.045;
const SPINE = 0.2, SH_X = 0.078, SH_Y = 0.17, ARM1 = 0.122, ARM2 = 0.112;

const clayCache = {};
function clay(tint) {
  const key = tint;
  if (!clayCache[key]) clayCache[key] = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.72, metalness: 0, map: K.tex('mottle', 1, 1), bumpMap: K.tex('rough', 2, 2), bumpScale: 0.6 });
  return clayCache[key];
}

// the neutral pose: every angle in radians. x rotations: negative swings a limb forward (the figure faces +z).
export const POSE = () => ({ y: 0, pitch: 0, roll: 0, yaw: 0, spine: 0, twist: 0, lean: 0, neck: 0, nyaw: 0,
  lsx: 0.05, lsz: 0.12, lel: -0.18, lwr: 0, rsx: 0.05, rsz: -0.12, rel: -0.18, rwr: 0,
  lhx: 0, lhz: 0.02, lkn: 0.04, lan: -0.02, rhx: 0, rhz: -0.02, rkn: 0.04, ran: -0.02 });
export function mixPose(a, b, k) {
  const o = {};
  for (const n in a) {
    const x = a[n], y = b[n];
    if (y === undefined) { o[n] = k < 0.5 ? x : undefined; continue; }
    o[n] = Array.isArray(x) ? x.map((v, i) => v + ((y[i] || 0) - v) * k) : x + (y - x) * k;
  }
  // what only the second has (a prop's tilt, its grip) comes in whole once past halfway
  for (const n in b) if (!(n in a)) o[n] = k > 0.5 ? b[n] : undefined;
  if (o.up !== undefined) o.up = o.up > 0.5 ? 1 : 0;
  if (o.hide !== undefined) o.hide = o.hide > 0.5 ? 1 : 0;
  return o;
}

// ---- the props a figure can hold. Each is built once per material set and cloned; `grip` says where the hand holds
// it (in the prop's own frame), so it can be hung from the hand's joint.
function buildProps() {
  const P = {}, wood = K.M.wood({ color: 0x6a4a30, rep: [0.3, 1] }), iron = K.M.darkIron(), steel = K.M.steel(), brass = K.M.brass();
  // a rifle with its bayonet fixed, standing on its butt (the origin) with the muzzle up along +y
  { const g = new THREE.Group();
    K.mesh(K.box(0.026, 0.17, 0.04, 0.008), wood, { pos: [0, 0.085, 0.005], parent: g });                  // butt
    K.mesh(K.box(0.02, 0.2, 0.026, 0.006), wood, { pos: [0, 0.255, 0.006], parent: g });                   // fore-end
    K.mesh(K.cyl(0.0065, 0.0065, 0.36, 8), iron, { pos: [0, 0.355, -0.008], parent: g });                   // barrel
    K.mesh(K.box(0.016, 0.05, 0.02, 0.004), iron, { pos: [0, 0.165, -0.006], parent: g });                 // lock
    K.mesh(K.cyl(0.004, 0.0035, 0.12, 5), steel, { pos: [0, 0.585, -0.008], parent: g });                  // bayonet
    K.mesh(K.box(0.03, 0.01, 0.044, 0.003), brass, { pos: [0, 0.004, 0.005], parent: g });                 // butt plate
    K.mesh(K.box(0.01, 0.16, 0.004, 0.002), K.M.hide({ color: 0x5a4030 }), { pos: [0, 0.22, 0.022], parent: g });   // sling
    P.rifle = g; }
  // a spear (the Thornspear's): a long ash shaft with a leaf blade bound on with cord
  { const g = new THREE.Group();
    K.mesh(K.cyl(0.008, 0.01, 1.0, 7), K.M.wood({ color: 0x8a6a44, rep: [0.2, 2] }), { pos: [0, 0.5, 0], parent: g });
    K.mesh(K.lathe([[0, 0], [0.018, 0.03], [0.02, 0.07], [0.0, 0.16]], 4), K.M.bone(), { pos: [0, 1.0, 0], scale: [1, 1, 0.35], parent: g });
    K.mesh(K.cyl(0.011, 0.011, 0.04, 7), K.M.cloth(0x6a5236), { pos: [0, 0.99, 0], parent: g });
    P.spear = g; }
  // a bow: a curved stave and its string
  { const g = new THREE.Group(), pts = []; for (let i = 0; i <= 12; i++) { const k = i / 12 - 0.5; pts.push([0, k * 0.5, 0.05 - k * k * 0.32]); }
    K.mesh(K.tube(pts, 0.007, { radial: 5 }), K.M.wood({ color: 0x5a3e26 }), { parent: g });
    const str = K.mesh(K.cyl(0.0015, 0.0015, 0.47, 3), K.M.cloth(0xd8d0b8), { pos: [0, 0, -0.03], parent: g }); str.name = 'string';
    P.bow = g; }
  // a coal shovel, blade down
  { const g = new THREE.Group();
    K.mesh(K.cyl(0.007, 0.007, 0.36, 6), K.M.wood({ color: 0x7a5a3a }), { pos: [0, -0.1, 0], parent: g });
    K.mesh(K.box(0.07, 0.08, 0.008, 0.003), iron, { pos: [0, -0.31, 0.01], rot: [0.25, 0, 0], parent: g });
    K.mesh(K.box(0.05, 0.012, 0.012, 0.004), wood, { pos: [0, 0.085, 0], parent: g });
    P.shovel = g; }
  // a long-spouted oil can
  { const g = new THREE.Group();
    K.mesh(K.lathe([[0, 0], [0.03, 0], [0.032, 0.02], [0.028, 0.045], [0.008, 0.06], [0.0, 0.062]], 12), brass, { pos: [0, -0.06, 0.02], parent: g });
    K.mesh(K.cyl(0.003, 0.005, 0.1, 5), brass, { pos: [0, -0.01, 0.07], rot: [1.0, 0, 0], parent: g });
    P.oilcan = g; }
  // a hand lantern
  { const g = new THREE.Group();
    K.mesh(K.cyl(0.018, 0.02, 0.008, 8), iron, { pos: [0, -0.055, 0], parent: g });
    K.mesh(K.cyl(0.015, 0.015, 0.04, 8), K.lampMat(K.PAL.lamp, 1.2, 3.5), { pos: [0, -0.03, 0], parent: g });
    K.mesh(K.cone(0.02, 0.02, 8), iron, { pos: [0, 0.0, 0], parent: g });
    P.lantern = g; }
  // a ledger, open
  { const g = new THREE.Group(); K.mesh(K.box(0.07, 0.006, 0.05, 0.002), K.M.cloth(0xe8e0c8), { pos: [0, 0, 0.02], parent: g }); K.mesh(K.box(0.074, 0.004, 0.054, 0.002), K.M.cloth(0x4a2a1c), { pos: [0, -0.004, 0.02], parent: g }); P.ledger = g; }
  // a crate carried in both arms (hung from the right hand, held level in front)
  { const g = new THREE.Group(); K.mesh(K.box(0.12, 0.08, 0.09, 0.006), K.M.wood({ color: 0x8a6a44, rep: [0.5, 0.5] }), { pos: [0.06, -0.01, 0.03], parent: g }); P.crate = g; }
  // a telegraph form or a message slip
  { const g = new THREE.Group(); K.mesh(K.box(0.03, 0.002, 0.04, 0.001), K.M.cloth(0xf0e8d0), { parent: g }); P.slip = g; }
  return P;
}
let PROPS = null;

// Build a figure. o: { faction: 'concord' | 'court', team (hex), role: 'rifle' | 'engineer' | 'officer' | 'archer' |
// 'spear' | 'handler' | 'clerk' | 'runner' | 'recruit', tint (the clay's colour), seed }
export function makeFigure(o = {}) {
  if (!PROPS) PROPS = buildProps();
  const court = o.faction === 'court', R = K.rng(o.seed || 1);
  const body = clay(o.tint || (court ? 0x9a9a8c : 0xa49c90)), dark = clay(court ? 0x4f5a48 : 0x3e4048);
  const team = K.M.cloth(o.team || (court ? K.PAL.red : K.PAL.concord));
  const root = new THREE.Group(); root.name = 'figure:' + (o.role || 'rifle');
  const J = {};
  const joint = (name, parent, pos) => (J[name] = K.pivot(parent, pos, name));
  const limb = (parent, len, r0, r1, mat = body) => K.mesh(K.loft([{ p: [0, 0, 0], r: r0 }, { p: [0, -len * 0.5, 0], r: (r0 + r1) / 2 * 1.04 }, { p: [0, -len, 0], r: r1 }], { seg: 10, up: [0, 0, 1] }), mat, { parent });
  // pelvis and torso
  const hips = joint('hips', root, [0, HIP_Y, 0]);
  K.mesh(K.loft([{ p: [0, -0.03, 0], rx: 0.058, ry: 0.04 }, { p: [0, 0.02, 0], rx: 0.064, ry: 0.044 }, { p: [0, 0.05, 0], rx: 0.058, ry: 0.04 }], { seg: 14, up: [0, 0, 1] }), o.role === 'engineer' ? dark : body, { parent: hips });
  const spine = joint('spine', hips, [0, 0.045, 0]);
  K.mesh(K.loft([{ p: [0, 0, 0], rx: 0.058, ry: 0.04 }, { p: [0, 0.07, 0.004], rx: 0.064, ry: 0.044 }, { p: [0, 0.13, 0.006], rx: 0.078, ry: 0.05 }, { p: [0, 0.17, 0], rx: 0.07, ry: 0.044 }, { p: [0, 0.19, -0.004], rx: 0.03, ry: 0.025 }], { seg: 14, up: [0, 0, 1] }), body, { parent: spine });
  // what marks the role: the owner's colour as a sash (Concord) or a cloak (Court), a belt, a pack
  if (!court) {
    K.mesh(K.loft([{ p: [-0.07, 0.17, 0.0], r: 0.012 }, { p: [0, 0.09, 0.05], r: 0.012 }, { p: [0.068, 0.02, 0.0], r: 0.012 }], { seg: 6 }), team, { parent: spine });
    K.mesh(K.cyl(0.062, 0.062, 0.016, 14), dark, { pos: [0, 0.005, 0], scale: [1, 1, 0.7], parent: spine });
    if (o.role === 'rifle' || o.role === 'recruit') K.mesh(K.box(0.07, 0.08, 0.035, 0.01), dark, { pos: [0, 0.1, -0.055], parent: spine });       // pack
    if (o.role === 'engineer') K.mesh(K.box(0.11, 0.15, 0.012, 0.004), K.M.hide({ color: 0x5a4030 }), { pos: [0, 0.06, 0.05], parent: spine });   // leather apron
  } else {
    K.mesh(K.loft([{ p: [0, 0.18, -0.02], rx: 0.07, ry: 0.03 }, { p: [0, 0.06, -0.05], rx: 0.085, ry: 0.03 }, { p: [0, -0.1, -0.06], rx: 0.1, ry: 0.03 }], { seg: 10, up: [0, 0, 1], caps: false }), team, { parent: spine });
    K.mesh(K.cyl(0.062, 0.062, 0.014, 14), K.M.hide({ color: 0x4a3a2a }), { pos: [0, 0.005, 0], scale: [1, 1, 0.7], parent: spine });
    if (o.role === 'archer') K.mesh(K.cyl(0.018, 0.022, 0.14, 8), K.M.hide({ color: 0x5a4030 }), { pos: [0.04, 0.12, -0.055], rot: [0.25, 0, -0.35], parent: spine });   // quiver
  }
  // neck and head; a cap with a peak (Concord), a hood (Court), a helmet for the Thornspear
  const neck = joint('neck', spine, [0, 0.19, 0]);
  K.mesh(K.cyl(0.018, 0.02, 0.03, 8), body, { pos: [0, 0.012, 0], parent: neck });
  const head = joint('head', neck, [0, 0.03, 0]);
  K.mesh(K.loft([{ p: [0, 0.0, 0.006], rx: 0.026, ry: 0.03 }, { p: [0, 0.03, 0.006], rx: 0.036, ry: 0.04 }, { p: [0, 0.06, 0.0], rx: 0.036, ry: 0.039 }, { p: [0, 0.085, -0.003], rx: 0.02, ry: 0.024 }], { seg: 12, up: [0, 0, 1] }), body, { parent: head });
  if (!court) {
    if (o.role === 'engineer') K.mesh(K.lathe([[0, 0.07], [0.04, 0.066], [0.041, 0.085], [0.0, 0.092]], 12), K.M.hide({ color: 0x3a3028 }), { parent: head });
    else { K.mesh(K.cyl(0.036, 0.038, 0.045, 12), dark, { pos: [0, 0.088, -0.002], parent: head });
      K.mesh(K.box(0.05, 0.004, 0.025, 0.002), dark, { pos: [0, 0.068, 0.034], rot: [0.25, 0, 0], parent: head });
      K.mesh(K.cyl(0.0375, 0.0375, 0.008, 12), team, { pos: [0, 0.075, -0.002], parent: head });
      if (o.role === 'officer') K.mesh(K.ball(0.008, 6, 4), K.M.brass(), { pos: [0, 0.098, 0.035], parent: head }); }
  } else if (o.role === 'spear') {
    K.mesh(K.lathe([[0, 0.1], [0.025, 0.098], [0.04, 0.075], [0.044, 0.045], [0.042, 0.03]], 12), K.M.bark({ color: 0x6a5238 }), { parent: head });
    K.mesh(K.cone(0.008, 0.06, 5), K.M.bone(), { pos: [0, 0.12, -0.01], rot: [-0.3, 0, 0], parent: head });
  } else {
    K.mesh(K.loft([{ p: [0, 0.1, -0.012], r: 0.004 }, { p: [0, 0.08, -0.02], rx: 0.043, ry: 0.04 }, { p: [0, 0.03, -0.03], rx: 0.045, ry: 0.044 }, { p: [0, -0.02, -0.035], rx: 0.05, ry: 0.04 }], { seg: 12, up: [0, 0, 1], caps: false }), team, { parent: head });
  }
  // arms: shoulder, elbow, wrist; legs: hip, knee, ankle
  for (const sd of [-1, 1]) {
    const s = sd < 0 ? 'l' : 'r';
    const sh = joint(s + 'sh', spine, [-sd * SH_X, SH_Y, -0.004]);
    K.mesh(K.ball(0.025, 10, 8), body, { parent: sh });
    limb(sh, ARM1, 0.021, 0.017);
    const el = joint(s + 'el', sh, [0, -ARM1, 0]);
    limb(el, ARM2, 0.017, 0.013);
    const wr = joint(s + 'wr', el, [0, -ARM2, 0]);
    K.mesh(K.box(0.022, 0.038, 0.012, 0.006), body, { pos: [0, -0.016, 0.003], parent: wr });
    const hp = joint(s + 'hp', hips, [-sd * HIP_X, -0.015, 0]);
    limb(hp, LEG1, 0.03, 0.022, court ? body : dark);
    const kn = joint(s + 'kn', hp, [0, -LEG1, 0]);
    limb(kn, LEG2, 0.022, 0.016, court ? body : dark);
    const an = joint(s + 'an', kn, [0, -LEG2, 0]);
    K.mesh(K.loft([{ p: [0, -0.015, -0.02], rx: 0.017, ry: 0.012 }, { p: [0, -0.016, 0.02], rx: 0.02, ry: 0.013 }, { p: [0, -0.019, 0.055], rx: 0.016, ry: 0.007 }], { seg: 8, up: [0, 1, 0] }), dark, { parent: an });
  }
  // the prop: a holder joint in the hand and a joint inside it, shifted so the hand is at the prop's grip (props that
  // stand on the ground, rifles and spears, have their origin at the butt; the bow is held in the left hand at its
  // middle)
  const prop = { rifle: 'rifle', recruit: 'rifle', spear: 'spear', archer: 'bow', engineer: o.tool || 'shovel', clerk: 'ledger', runner: 'slip' }[o.role] || o.prop;
  if (prop && PROPS[prop]) {
    const holder = joint('held', prop === 'bow' ? J.lwr : J.rwr, [0, -0.025, 0.008]);
    const model = joint('model', holder, [0, 0, 0]);
    model.add(PROPS[prop].clone());
  }
  // Everything is then baked into ONE skinned mesh with the colours in its vertices: a figure is a single draw call
  // (sixty of them as separate parts were three thousand)
  const skinned = bakeSkinned(root, J);
  const fig = { root, J: skinned.bones, mesh: skinned.mesh, held: skinned.bones.held || null, model: skinned.bones.model || null, prop: prop && PROPS[prop] ? prop : null, faction: o.faction, role: o.role, phase: R() * 10 };
  fig.pose = (P) => applyPose(fig, P);
  return fig;
}

// one material for every stand-in figure: the clay's mottle and grain, the colours per vertex
let figMat = null;
function bakeSkinned(root, J) {
  if (!figMat) figMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.05, map: K.tex('mottle', 1, 1), bumpMap: K.tex('rough', 2, 2), bumpScale: 0.6 });
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  // a bone for each joint, in the same place in the same hierarchy
  const names = Object.keys(J), bones = {}, list = [];
  for (const n of names) { const b = new THREE.Bone(); b.name = n; b.position.copy(J[n].position); b.rotation.copy(J[n].rotation); bones[n] = b; list.push(b); }
  for (const n of names) { const par = J[n].parent; const pn = names.find((m) => J[m] === par); if (pn) bones[pn].add(bones[n]); }
  const geos = [], col = new THREE.Color();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let j = o.parent; while (j && !names.includes(j.name)) j = j.parent;
    const bi = j ? names.indexOf(j.name) : 0;
    let g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    const n = g.attributes.position.count;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    col.copy(o.material.color || col.set(0xffffff));
    const c = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; si[i * 4] = bi; sw[i * 4] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geos.push(g);
  });
  for (const n of names) if (J[n].parent && !names.includes(J[n].parent.name)) J[n].parent.remove(J[n]);
  const geo = K.BGU.mergeGeometries(geos);
  const mesh = new THREE.SkinnedMesh(geo, figMat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  for (const b of list.filter((b) => !b.parent)) mesh.add(b);
  root.add(mesh);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  return { mesh, bones };
}

// Pose the joints, then the held prop: either turned in the hand (P.prop, Euler angles in the wrist's frame) or, with
// P.up, held upright in the figure's frame whatever the arm is doing (a rifle at the order, a grounded spear, a bow),
// tilted by P.tilt [x, z] and slid so the hand is P.grip along it from its butt.
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const GRIP = { rifle: 0.3, spear: 0.6, bow: 0, shovel: 0.28, oilcan: 0, lantern: 0, ledger: 0, crate: 0, slip: 0 };
function applyPose(f, P) {
  const J = f.J;
  J.hips.position.set(0, HIP_Y + P.y, 0); J.hips.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
  J.spine.rotation.set(P.spine + P.lean, P.twist, 0, 'YXZ');
  J.neck.rotation.set(P.neck * 0.4, P.nyaw * 0.4, 0); J.head.rotation.set(P.neck * 0.6, P.nyaw * 0.6, 0);
  J.lsh.rotation.set(P.lsx, 0, P.lsz, 'ZXY'); J.lel.rotation.set(P.lel, 0, 0); J.lwr.rotation.set(P.lwr, 0, 0);
  J.rsh.rotation.set(P.rsx, 0, P.rsz, 'ZXY'); J.rel.rotation.set(P.rel, 0, 0); J.rwr.rotation.set(P.rwr, 0, 0);
  J.lhp.rotation.set(P.lhx, 0, P.lhz); J.lkn.rotation.set(P.lkn, 0, 0); J.lan.rotation.set(P.lan, 0, 0);
  J.rhp.rotation.set(P.rhx, 0, P.rhz); J.rkn.rotation.set(P.rkn, 0, 0); J.ran.rotation.set(P.ran, 0, 0);
  if (!f.held) return;
  const grip = P.grip !== undefined ? P.grip : GRIP[f.prop] || 0;
  f.model.position.set(0, -grip, 0);
  f.model.scale.setScalar(P.hide === 1 ? 1e-4 : 1);
  if (P.up) {
    // the wrist's orientation relative to the figure's root, undone
    f.root.updateMatrixWorld(true);
    f.held.parent.getWorldQuaternion(_q); f.mesh.getWorldQuaternion(_q2);
    _q.invert().multiply(_q2);
    const tl = P.tilt || [0, 0];
    _q2.setFromEuler(_e.set(tl[0], tl[2] || 0, tl[1], 'YXZ'));
    f.held.quaternion.copy(_q).multiply(_q2);
  } else if (P.prop) f.held.rotation.set(P.prop[0], P.prop[1], P.prop[2]);
  else f.held.rotation.set(0, 0, 0);
}

// ---- actions: each is (t, f) -> pose, t the time in the action (s), f the figure (for its own phase).
const breathe = (P, t, f, k = 1) => { const b = Math.sin((t + f.phase) * 1.6); P.spine += b * 0.012 * k; P.lsz += b * 0.01 * k; P.rsz -= b * 0.01 * k; P.neck += Math.sin((t + f.phase) * 0.37) * 0.04 * k; P.nyaw += Math.sin((t + f.phase) * 0.23) * 0.12 * k; return P; };
// the hip drops over the knee that bends, the weight on the other leg, and it shifts now and then
const weight = (P, t, f, k = 1) => { const w = Math.sin((t + f.phase * 3) * 0.21); P.roll = w * 0.035 * k; P.lhz += w * 0.03 * k; P.rhz += w * 0.03 * k; P.lkn += Math.max(0, w) * 0.15 * k; P.rkn += Math.max(0, -w) * 0.15 * k; P.y -= Math.abs(w) * 0.004 * k; return P; };

export const ACT = {
  // standing at ease, the weight shifting, looking about
  idle(t, f) { const P = POSE(); if (f.prop === 'rifle') { P.rsx = 0.0; P.rel = -0.5; P.rsz = -0.2; P.up = 1; P.grip = 0.34; P.tilt = [0.08, -0.06]; } return weight(breathe(P, t, f), t, f); },
  // at attention: heels together, rifle at the order, eyes front
  attention(t, f) { const P = POSE(); P.lhz = 0.0; P.rhz = 0.0; P.lkn = 0; P.rkn = 0; P.lsz = 0.06; P.rsz = -0.06; P.lel = -0.05;
    if (f.prop === 'rifle') { P.rsx = 0.0; P.rel = -0.5; P.rsz = -0.2; P.up = 1; P.grip = 0.34; P.tilt = [0, 0]; }
    P.spine = -0.03; return breathe(P, t, f, 0.25); },
  // presenting arms: the rifle held upright in front of the body by both hands
  present(t, f) { const P = ACT.attention(t, f); P.rsx = -0.45; P.rsz = 0.3; P.rel = -1.25; P.lsx = -0.75; P.lsz = -0.25; P.lel = -1.35; P.up = 1; P.grip = 0.17; P.tilt = [0, 0]; return P; },
  // the rifle on the left shoulder
  // the rifle slung over the right shoulder, the hand on the sling
  shoulder(t, f) { const P = ACT.attention(t, f); P.rsx = -0.15; P.rsz = -0.05; P.rel = -1.6; P.up = 1; P.grip = 0.42; P.tilt = [-0.25, 0.0]; return P; },
  // walking: the gait tied to the distance covered (st.dist) so the feet keep their places
  walk(t, f, st) {
    const P = POSE(), ph = ((st && st.dist) || 0) / 0.42 * TAU, s = Math.sin(ph), c = Math.cos(ph);
    P.lhx = -s * 0.42; P.rhx = s * 0.42;
    P.lkn = Math.max(0, Math.sin(ph + 1.3)) * 0.75 + 0.06; P.rkn = Math.max(0, Math.sin(ph + 1.3 + Math.PI)) * 0.75 + 0.06;
    P.lan = s * 0.18; P.ran = -s * 0.18;
    P.y = -Math.abs(c) * 0.008 + 0.002; P.yaw = s * 0.08; P.twist = -s * 0.1; P.roll = c * 0.025; P.spine = 0.06;
    P.lsx = s * 0.32; P.rsx = -s * 0.32; P.lel = -0.3 - Math.max(0, -s) * 0.3; P.rel = -0.3 - Math.max(0, s) * 0.3;
    if (f.prop === 'rifle') { P.rsx = -0.05 - s * 0.1; P.rsz = -0.12; P.rel = -0.45; P.up = 1; P.grip = 0.3; P.tilt = [0.6, -0.1]; }
    if (f.prop === 'spear') { P.rsx = -0.25; P.rel = -0.7; P.up = 1; P.grip = 0.55; P.tilt = [0.35, 0]; }
    if (f.prop === 'bow') { P.lsx = -0.15; P.lel = -0.5; P.up = 1; P.tilt = [0.3, 0.2]; }
    if (f.prop === 'crate') { P.rsx = -0.7; P.lsx = -0.7; P.rel = -0.8; P.lel = -0.8; P.rsz = 0.25; P.lsz = -0.25; P.prop = [0.6, 0, 0]; P.spine = -0.08; }
    return P;
  },
  // shovelling coal: stoop, drive the blade in, lift, turn, pitch it forward into the firebox, straighten
  shovel(t, f) {
    const u = ((t + f.phase) % 3.2) / 3.2, P = POSE();
    const dig = smooth(u / 0.25) * (1 - smooth((u - 0.4) / 0.15)), lift = smooth((u - 0.35) / 0.15) * (1 - smooth((u - 0.85) / 0.15)), throwK = smooth((u - 0.55) / 0.12) * (1 - smooth((u - 0.8) / 0.15));
    P.spine = 0.15 + dig * 0.55 + throwK * 0.1; P.y = -dig * 0.05; P.lkn = 0.2 + dig * 0.6; P.rkn = 0.25 + dig * 0.55; P.lhx = -0.15 - dig * 0.55; P.rhx = 0.2 - dig * 0.45; P.lan = dig * 0.2;
    P.twist = -0.35 * (1 - throwK) + 0.25 * throwK; P.yaw = -0.15 + throwK * 0.3;
    P.rsx = -0.4 - dig * 0.3 - throwK * 0.5; P.rel = -0.4 - lift * 0.3; P.lsx = -0.75 - dig * 0.3 - throwK * 0.4; P.lsz = -0.3; P.lel = -0.9 + lift * 0.3;
    P.prop = [-0.9 - dig * 0.4 + throwK * 0.8, 0, 0.0];
    return P;
  },
  // oiling a joint overhead: reach up with the can, tip it, look at the work
  oil(t, f) {
    const u = ((t + f.phase) % 5) / 5, P = POSE(), reach = smooth(u / 0.15) * (1 - smooth((u - 0.8) / 0.15)), tip = Math.max(0, Math.sin(u * TAU * 3)) * reach;
    P.rsx = -1.2 * reach - 0.2; P.rsz = 0.1; P.rel = -0.6 + 0.3 * reach; P.prop = [0.2 + tip * 0.9, 0, 0];
    P.neck = -0.35 * reach; P.spine = -0.08 * reach; P.lsx = -0.2; P.lel = -0.5; P.lsz = 0.2;
    return weight(P, t, f, 0.5);
  },
  // leaning on a grounded spear, both hands on the shaft, a knee bent
  lean(t, f) {
    const P = POSE(); P.rsx = -0.5; P.rsz = 0.05; P.rel = -1.0; P.lsx = -0.65; P.lsz = -0.35; P.lel = -0.9; P.up = 1; P.grip = 0.6; P.tilt = [0.12, -0.1];
    P.yaw = 0.2; P.roll = 0.05; P.lkn = 0.35; P.lhx = -0.1; P.rhz = -0.05; P.spine = 0.08; P.lean = 0.02; P.nyaw = -0.3;
    return breathe(P, t, f, 0.8);
  },
  // drawing and loosing an arrow: nock, draw to the cheek, hold, release, follow through
  draw(t, f) {
    const u = ((t + f.phase) % 3.6) / 3.6, P = POSE(), d = smooth((u - 0.15) / 0.3) * (1 - smooth((u - 0.72) / 0.04));
    P.yaw = 0.9; P.twist = -0.5; P.nyaw = -1.0; P.lhz = 0.1; P.rhz = -0.12;
    P.lsx = -1.45; P.lsz = -0.25; P.lel = -0.05; P.lwr = 0; P.up = 1; P.tilt = [0, 0.15];
    P.rsx = -1.25 - d * 0.15; P.rsz = 0.4 + d * 0.65; P.rel = -1.0 - d * 1.2;
    return P;
  },
  // crouched beside a beast, a hand on its neck (the handler)
  crouchPat(t, f) {
    const P = POSE(), s = Math.sin((t + f.phase) * 2.2);
    P.y = -0.15; P.lhx = -1.1; P.lkn = 1.9; P.lan = -0.6; P.rhx = -0.2; P.rkn = 2.3; P.ran = 0.6; P.spine = 0.35;
    P.rsx = -0.9 + s * 0.15; P.rel = -0.5 + s * 0.15; P.rsz = 0.05; P.lsx = -0.3; P.lel = -1.2; P.lsz = 0.1; P.neck = 0.2; P.nyaw = 0.2;
    return P;
  },
  // sitting on a stool at a table, writing or tapping a key
  sitWrite(t, f) {
    const P = POSE(), w = Math.sin((t + f.phase) * 9) * 0.04 * (Math.sin((t + f.phase) * 0.5) > -0.3 ? 1 : 0);
    P.y = -0.15; P.lhx = -1.45; P.rhx = -1.45; P.lkn = 1.5; P.rkn = 1.5; P.spine = 0.25; P.neck = 0.35;
    P.rsx = -0.7 + w; P.rel = -1.0; P.rsz = 0.15; P.lsx = -0.6; P.lel = -1.1; P.lsz = -0.15; P.prop = [1.3, 0, 0];
    if (Math.sin((t + f.phase) * 0.31) > 0.7) { P.neck = -0.05; P.nyaw = 0.5; }
    return P;
  },
  // kneeling (to pick something up, to work low)
  kneel(t, f) {
    const P = POSE(); P.y = -0.13; P.lhx = -1.3; P.lkn = 1.4; P.lan = 0; P.rhx = 0.1; P.rkn = 1.6; P.ran = 0.9; P.spine = 0.3;
    P.rsx = -0.8; P.rel = -0.6; P.lsx = -0.7; P.lel = -0.6; P.neck = 0.3; return P;
  },
  // standing with the hands behind the back (the sergeant inspecting, the quartermaster thinking)
  behind(t, f) { const P = POSE(); P.lsx = 0.35; P.rsx = 0.35; P.lsz = 0.2; P.rsz = -0.2; P.lel = -0.9; P.rel = -0.9; P.spine = -0.04; P.hide = 1; return weight(breathe(P, t, f), t, f, 0.5); },
  // pointing: an arm out toward something (an officer giving the word)
  point(t, f) { const P = ACT.behind(t, f); P.rsx = -1.35; P.rsz = 0.1; P.rel = -0.1; P.nyaw = 0; P.hide = 1; return P; },
};
// a short blend between two actions: k 0..1
export function blendAct(f, a, b, k, t, st) { return mixPose(ACT[a](t, f, st), ACT[b](t, f, st), smooth(k)); }
