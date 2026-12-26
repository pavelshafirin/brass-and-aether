// Brass Concord parts: people (G.5). [FIG-T] the trooper on the shared humanoid skeleton (view3d/anim/humanoid.js),
// skinned so it bends at every joint; [FIG-C] the crewman, a bust on any bone or a whole standing figure; [FIG-S] the
// static building figures (bricklayer, foreman, keeper, rigger, welder, marksman at the rail), one pose each, rigid.
// One body for all of them, in the dress of the 1870s to 1890s (roster G.7, the owner's word: low caps, no shakos or
// crossbelts): ankle boots under canvas gaiters or puttees, dark trousers, a plain single-breasted tunic with a stand
// collar in the team colour, five buttons and shoulder straps, a waist belt with two ammunition pouches and a bayonet
// scabbard, a haversack and water bottle on the hips and the rolled blanket worn horseshoe-fashion across the body;
// the Concord head (a moustache on most) under a kepi or soft field cap with a team-colour band. Specialists swap the
// cap for a leather helmet and goggles or a surgeon's cap. See concord_core.js for the builder conventions.
import { V, part } from './concord_core.js';
import * as BODY from './body.js';
import * as BH from './base_head.js';
import { skeleton, preset } from '../anim/humanoid.js';
import { rifle } from './concord_arms.js';
const TAU = Math.PI * 2, PI = Math.PI;
const smooth = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };

// Dress by kind: coat (tunic | greatcoat | coveralls | white | waistcoat), its colour, hat (kepi | field | cap |
// leather | surgeon | flat | bowler | none), trousers, legs (gaiters | puttees | none), collar (a team-colour stand
// collar), kit (belt and pouches, haversack, bottle, scabbard and the blanket roll: the line soldier's marching order).
export const DRESS = {
  rifleman: { coat: 'tunic', coatCol: 'tc', collar: true, hat: 'kepi', trousers: 'navy', legs: 'gaiters', kit: 'full' },
  rocketeer: { coat: 'tunic', coatCol: 'tc', collar: true, hat: 'leather', trousers: 'navy', legs: 'puttees', kit: 'belt' },
  flamer: { coat: 'greatcoat', coatCol: 'leather', hat: 'leather', trousers: 'drab', legs: 'gaiters', kit: 'belt' },
  surgeon: { coat: 'white', coatCol: 'white', hat: 'surgeon', trousers: 'navy', legs: 'none', kit: 'none' },
  sniper: { coat: 'tunic', coatCol: 'drab', collar: true, hat: 'field', trousers: 'drab', legs: 'puttees', kit: 'belt' },
  engineer: { coat: 'coveralls', coatCol: 'brown', hat: 'field', trousers: 'brown', legs: 'none', kit: 'none' },
  crew: { coat: 'tunic', coatCol: 'navy', collar: true, hat: 'cap', trousers: 'navy', legs: 'none', kit: 'none' },
  officer: { coat: 'tunic', coatCol: 'navy', collar: true, hat: 'kepi', trousers: 'navy', legs: 'none', kit: 'belt' },
  worker: { coat: 'waistcoat', coatCol: 'brown', hat: 'flat', trousers: 'drab', legs: 'none', kit: 'none' },
};
function cloths(m, d) {
  const by = { tc: m.cloth, navy: m.clothNavy, grey: m.clothGrey, white: m.clothWhite, brown: m.clothBrown, drab: m.clothDrab, leather: m.leather };
  return { coat: by[d.coatCol] || m.cloth, trousers: by[d.trousers] || m.clothNavy };
}

// The body, shared by every figure. S: a humanoid skeleton (skeleton(preset)); place(name) -> { at (a bone handle or
// null), M (a Matrix4 taking the rest model space to where this bone's geometry goes), skin (true: skinned) }.
// Adds every piece through P.add; weights give soft joints when skinned.
function body(P, S, d, place, o) {
  const { K, THREE, m, lod } = P, B = {}, H = S.preset.dim.H, dim = S.preset.dim;
  for (const b of S.bones) B[b.name] = b;
  const C = cloths(m, d), sg = lod === 0 ? 10 : lod === 1 ? 6 : 4;
  // add geometry made in the rest model space: skinned (figT) with soft weights, or posed rigidly (figS)
  const put = (g, mat, bone, blend) => {
    const pl = place(bone);
    if (pl.skin) P.add(g, mat, { weights: blend ? blend : () => ({ [pl.name]: 1 }) });
    else { g.applyMatrix4(pl.M); P.add(g, mat, { uv: false }); }
  };
  const nameOf = (b) => place(b).name;
  // a limb along a bone from its head to its tail: rx, ry at each end, soft into the next bone over its last fifth
  const limb = (bn, mat, r0, r1, o2 = {}) => {
    const b = B[bn], a = V.add(b.head, o2.off0 || [0, 0, 0]), e = V.add(b.tail, o2.off1 || [0, 0, 0]);
    const rings = [], n = o2.n || (lod === 0 ? 3 : lod === 1 ? 2 : 1);
    for (let i = 0; i <= n; i++) { const k = i / n, r = r0 + (r1 - r0) * k; rings.push({ p: V.lerp(a, e, k), rx: r * (o2.sx || 1), ry: r * (o2.sy || 1), n: o2.sq || 2 }); }
    const g = K.loft(rings, { seg: sg, up: o2.up || [0, 0, 1], caps: lod === 0 });
    const child = o2.child, parent = o2.parent, dir = V.sub(e, a), L2 = V.dot(dir, dir);
    put(g, mat, bn, place(bn).skin ? (i, x, y, z) => {
      const t = V.dot(V.sub([x, y, z], a), dir) / L2, w = {};
      const wc = child ? 0.5 * smooth((t - 0.8) / 0.2) : 0, wp = parent ? 0.5 * (1 - smooth(t / 0.2)) : 0;
      w[nameOf(bn)] = 1 - wc - wp; if (wc) w[nameOf(child)] = wc; if (wp) w[nameOf(parent)] = (w[nameOf(parent)] || 0) + wp;
      return w;
    } : null);
  };
  for (const s of ['L', 'R']) {
    // legs: trousers, gaiters or boots to mid-shin, the boot
    limb('thigh_' + s, C.trousers, 0.045 * H, 0.034 * H, { child: 'shin_' + s, parent: 'pelvis' });
    limb('shin_' + s, C.trousers, 0.033 * H, 0.026 * H, { child: 'foot_' + s });
    // canvas gaiters from mid-shin to the boot, or khaki puttees wound from the knee down (LOD 0: the turns)
    const sh = B['shin_' + s], sd = V.sub(sh.tail, sh.head);
    if (d.legs === 'gaiters' && lod < 2) limb('shin_' + s, m.canvas, 0.031 * H, 0.03 * H, { off0: V.mul(sd, 0.5), child: 'foot_' + s, n: 1 });
    if (d.legs === 'puttees' && lod < 2) {
      limb('shin_' + s, m.clothDrab, 0.034 * H, 0.029 * H, { off0: V.mul(sd, 0.08), child: 'foot_' + s, n: 1 });
      if (lod === 0) for (let k = 0.2; k < 0.95; k += 0.15) put(K.cyl(0.032 * H, 0.032 * H, 0.006 * H, 8, true).applyMatrix4(new THREE.Matrix4().makeRotationX(0.25)).translate(...V.add(sh.head, V.mul(sd, k))), m.clothDrab, 'shin_' + s);
    }
    const ft = B['foot_' + s], heel = [ft.head[0], 0.012 * H, ft.head[2] - dim.hb], toe = [ft.head[0], 0.016 * H, ft.head[2] + dim.tt];
    put(K.loft([{ p: heel, rx: 0.026 * H, ry: 0.022 * H, n: 3, flat: 0.6 }, { p: [ft.head[0], 0.03 * H, ft.head[2] + dim.bb * 0.3], rx: 0.03 * H, ry: 0.034 * H, n: 3, flat: 0.6 }, { p: toe, rx: 0.026 * H, ry: 0.016 * H, n: 3, flat: 0.6 }], { seg: sg }), m.black, 'foot_' + s);
    // arms: sleeves, the hand
    // the sleeve, with a rounded shoulder cap over its top so the arm grows out of the torso instead of standing beside it
    limb('uarm_' + s, C.coat, 0.034 * H, 0.028 * H, { child: 'farm_' + s, parent: 'chest' });
    if (lod < 2) put(K.ball(0.037 * H, sg, Math.max(4, sg >> 1)).scale(1, 0.8, 1).translate(...V.add(B['uarm_' + s].head, [0, -0.014 * H, 0])), C.coat, 'uarm_' + s, place('uarm_' + s).skin ? () => ({ [nameOf('uarm_' + s)]: 0.6, [nameOf('chest')]: 0.4 }) : null);
    limb('farm_' + s, d.coat === 'coveralls' ? m.clothBrown : C.coat, 0.027 * H, 0.022 * H, { child: 'hand_' + s });
    const hd = B['hand_' + s];
    if (lod < 2) put(K.ball(0.022 * H, Math.min(sg, 6), 4).scale(0.8, 1.3, 1).translate(...V.lerp(hd.head, hd.tail, 0.45)), m.skin, 'hand_' + s);
  }
  // the torso: a loft from the hips to the shoulders, soft between pelvis, spine and chest; the neck
  const yH = dim.hipY - 0.04 * H, yS = dim.shY + 0.01 * H, g = S.preset.girth;
  const tr = [[yH, 0.105, 0.07], [dim.hipY + 0.03 * H, 0.1, 0.068], [dim.spineY, 0.095, 0.064], [dim.chestY, 0.112, 0.075], [dim.shY - 0.025 * H, 0.118, 0.07], [dim.shY + 0.004 * H, 0.1, 0.062], [yS, 0.05, 0.042]];
  const rings = (lod === 2 ? [tr[0], tr[3], tr[4], tr[6]] : tr).map(([y, rx, ry]) => ({ p: [0, y, -0.012 * H], rx: rx * H * g, ry: ry * H * g, n: 2.4 }));
  const torso = K.loft(rings, { seg: lod === 0 ? 14 : lod === 1 ? 8 : 6, up: [0, 0, 1] });
  const tw = (i, x, y) => { if (y < dim.spineY) { const k = smooth((y - dim.hipY) / (dim.spineY - dim.hipY)); return { [nameOf('pelvis')]: 1 - k * 0.5, [nameOf('spine')]: k * 0.5 }; } if (y < dim.chestY) { const k = smooth((y - dim.spineY) / (dim.chestY - dim.spineY)); return { [nameOf('spine')]: 1 - k * 0.6, [nameOf('chest')]: 0.6 * k }; } return { [nameOf('chest')]: 1 }; };
  put(torso, d.coat === 'coveralls' ? m.clothBrown : C.coat, 'chest', place('chest').skin ? tw : null);
  if (lod < 2) {
    // the belt with its brass buckle; cross strap for the soldiers; coveralls' bib
    put(K.cyl(0.103 * H * g, 0.103 * H * g, 0.025 * H, sg, true).scale(1, 1, 0.69).translate(0, dim.hipY + 0.035 * H, -0.012 * H), d.coat === 'white' ? m.clothWhite : m.leather, 'pelvis');
    if (lod === 0) put(new THREE.BoxGeometry(0.03 * H, 0.025 * H, 0.008 * H).translate(0, dim.hipY + 0.035 * H, 0.06 * H * g), m.brass, 'pelvis');
    // the tunic's five buttons down the front and its shoulder straps
    if (d.coat === 'tunic' && lod === 0) {
      for (let i = 0; i < 5; i++) put(K.ball(0.0055 * H, 6, 4).translate(0, dim.hipY + 0.07 * H + i * (yS - dim.hipY - 0.1 * H) / 4, 0.064 * H * g + (i > 2 ? 0.004 * H : 0)), m.brass, 'chest');
      for (const sx of [-1, 1]) put(new THREE.BoxGeometry(0.03 * H, 0.006 * H, 0.06 * H).translate(sx * 0.085 * H * g, dim.shY + 0.004 * H, -0.012 * H), d.coatCol === 'tc' ? m.clothNavy : m.cloth, 'chest');
    }
    // the stand collar in the team colour
    if (d.collar) put(K.cyl(0.042 * H, 0.05 * H, 0.032 * H, sg, true).translate(0, yS + 0.004 * H, -0.01 * H), m.cloth, 'chest');
    if (d.coat === 'coveralls') put(new THREE.BoxGeometry(0.1 * H, 0.1 * H, 0.008 * H).translate(0, dim.chestY - 0.01 * H, 0.072 * H * g), m.clothBrown, 'chest');
  }
  if (d.kit === 'full' || d.kit === 'belt') kit(P, put, dim, H, g, d.kit === 'full');
  // greatcoat or white coat skirts: a cone from the belt to the knees, soft to the thighs (so it swings with them)
  if (d.coat === 'greatcoat' || d.coat === 'white' || d.coat === 'tunic') {
    const len = d.coat === 'tunic' ? 0.1 : 0.27, y0 = dim.hipY + 0.02 * H, y1 = dim.hipY - len * H;
    const sk = K.loft([{ p: [0, y0, -0.012 * H], rx: 0.105 * H * g, ry: 0.072 * H * g, n: 2.2 }, { p: [0, y1, -0.012 * H], rx: (0.12 + len * 0.15) * H * g, ry: (0.09 + len * 0.1) * H * g, n: 2.2 }], { seg: lod === 0 ? 14 : 8, up: [0, 0, 1], caps: false });
    put(sk, C.coat, 'pelvis', place('pelvis').skin ? (i, x, y) => { const k = smooth((y0 - y) / (y0 - y1)) * 0.7; return { [nameOf('pelvis')]: 1 - k, [nameOf(x > 0 ? 'thigh_L' : 'thigh_R')]: k }; } : null);
  }
  // the neck and the head
  const hd = B.head;
  limb('neck', m.skin, 0.03 * H, 0.028 * H, { n: 1 });
  head(P, put, hd.head, H, d, o);
}
// The line soldier's equipment on the belt (G.7): the waist belt with its brass plate is drawn by body(); here the
// two ammunition pouches either side of the plate, the bayonet scabbard on the left hip (the model's +x), and with
// full marching order the haversack on the right hip, the water bottle on the left, and the blanket rolled and worn
// horseshoe-fashion from the left shoulder across the chest to the right hip and back. Rigid on pelvis and chest.
function kit(P, put, dim, H, g, full, bayonet = true) {
  const { K, THREE, m, lod } = P, yb = dim.hipY + 0.035 * H, zf = 0.072 * H * g;
  if (lod < 2) for (const sx of [-1, 1]) put(new THREE.BoxGeometry(0.036 * H, 0.032 * H, 0.018 * H).translate(sx * 0.045 * H * g, yb - 0.004 * H, zf), m.leather, 'pelvis');
  if (lod === 0 && bayonet) put(K.cyl(0.006 * H, 0.004 * H, 0.13 * H, 5).applyMatrix4(new THREE.Matrix4().makeRotationX(0.35)).translate(0.1 * H * g, yb - 0.06 * H, -0.03 * H), m.black, 'pelvis');
  if (!full) return;
  if (lod < 2) put(new THREE.BoxGeometry(0.02 * H, 0.06 * H, 0.06 * H).translate(-0.112 * H * g, yb - 0.04 * H, -0.01 * H), m.canvas, 'pelvis');
  if (lod === 0) put(K.cyl(0.02 * H, 0.02 * H, 0.016 * H, 8).rotateZ(PI / 2).translate(0.112 * H * g, yb - 0.035 * H, -0.035 * H), m.clothGrey, 'pelvis');
  // the roll: a closed tube through the left shoulder, the right hip front and back
  const x = 0.1 * H * g, pts = [[0.07 * H, dim.shY + 0.025 * H, -0.012 * H], [0.02 * H, dim.chestY + 0.01 * H, 0.085 * H * g], [-0.06 * H, dim.spineY, 0.08 * H * g], [-x, yb + 0.01 * H, 0.02 * H],
    [-0.06 * H, dim.spineY, -0.1 * H * g], [0.02 * H, dim.chestY + 0.01 * H, -0.1 * H * g]];
  put(K.tube(pts, 0.022 * H, { seg: lod === 0 ? 18 : lod === 1 ? 9 : 6, radial: lod === 0 ? 7 : 4, closed: true }), m.clothGrey, 'chest');
}

// The Concord head, drawn a little large (a tenth of the height, as small figures read better with big heads): a skull a little long front to back, the face's planes, a nose, ears, a moustache (o.clean: none),
// and the hat by d.hat: kepi (low, leaning forward, team band), field (soft field cap, team band), cap (the crew's
// peaked cap), surgeon (white with a red cross bar), leather (a low leather helmet with brass goggles on the brow),
// flat (a workman's flat cap), bowler, none. No tall hats: the owner's rule for the Concord.
function head(P, put, at, H, d, o) {
  const { K, THREE, m, lod } = P, c = V.add(at, [0, 0.04 * H, 0.006 * H]), r = 0.06 * H, sg = lod === 0 ? 12 : lod === 1 ? 7 : 5;
  // o.hatOnly: the hat alone, for a head of view3d/parts/body.js (periodKit)
  if (!o.hatOnly) put(K.ball(r, sg, lod === 0 ? 9 : lod === 1 ? 5 : 3).scale(0.88, 1.05, 1).translate(...c), m.skin, 'head');
  if (!o.hatOnly && (lod === 0 || (lod === 1 && !o.simple))) {
    put(K.cone(0.009 * H, 0.022 * H, 4).rotateX(PI / 2).translate(c[0], c[1] - 0.004 * H, c[2] + r * 0.98), m.skin, 'head');
    for (const s of [-1, 1]) put(K.ball(0.011 * H, 5, 4).scale(0.5, 1, 0.8).translate(c[0] + s * r * 0.88, c[1], c[2] - 0.005 * H), m.skin, 'head');
    if (!o.clean) put(K.loft([{ p: [-0.024 * H, c[1] - 0.022 * H, c[2] + r * 0.86], r: 0.004 * H }, { p: [0, c[1] - 0.016 * H, c[2] + r * 0.97], r: 0.007 * H }, { p: [0.024 * H, c[1] - 0.022 * H, c[2] + r * 0.86], r: 0.004 * H }], { seg: 5, up: [0, 0, 1] }), m.hair, 'head');
    if (lod === 0) for (const s of [-1, 1]) put(K.ball(0.005 * H, 5, 4).translate(c[0] + s * 0.018 * H, c[1] + 0.008 * H, c[2] + r * 0.86), m.black, 'head');
  }
  const top = c[1] + r * 0.6, hat = o.hat || d.hat;
  if (hat === 'kepi' || hat === 'field') {
    // the kepi: a low crown leaning forward over a flat peak, a team-colour band (a brass badge at LOD 0); the soft
    // field cap: lower, rounder, the band the same
    const kh = hat === 'kepi' ? 0.05 * H : 0.034 * H, tilt = hat === 'kepi' ? -0.14 : -0.05;
    const crown = K.cyl(r * (hat === 'kepi' ? 0.84 : 0.98), r * 1.0, kh, sg).translate(0, kh / 2, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(tilt));
    put(crown.translate(c[0], top - 0.012 * H, c[2] - 0.004 * H), m.clothNavy, 'head');
    put(K.cyl(r * 1.015, r * 1.015, 0.014 * H, sg, true).translate(c[0], top - 0.004 * H, c[2] - 0.004 * H), m.cloth, 'head');
    put(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.005 * H, sg, 1, false, -PI / 2, PI).scale(1, 1, 1.15).applyMatrix4(new THREE.Matrix4().makeRotationX(0.22)).translate(c[0], top - 0.01 * H, c[2] + 0.012 * H), m.black, 'head');
    if (lod === 0) put(K.ball(0.006 * H, 6, 4).scale(1, 1, 0.4).translate(c[0], top + 0.016 * H, c[2] + r * 0.92), m.brass, 'head');
  } else if (hat === 'surgeon') {
    put(K.cyl(r * 0.98, r * 1.0, 0.03 * H, sg).translate(c[0], top + 0.006 * H, c[2]), m.clothWhite, 'head');
    if (lod < 2) put(new THREE.BoxGeometry(0.016 * H, 0.004 * H, 0.002 * H).translate(c[0], top + 0.008 * H, c[2] + r * 1.0), m.red, 'head');
  } else if (hat === 'cap' || hat === 'flat') {
    put(K.cyl(r * 0.98, r * 1.0, 0.03 * H, sg).scale(hat === 'flat' ? 1.1 : 1, 1, hat === 'flat' ? 1.15 : 1).translate(c[0], top + 0.008 * H, c[2]), hat === 'flat' ? m.clothBrown : m.clothNavy, 'head');
    put(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.005 * H, sg, 1, false, -PI / 2, PI).scale(1, 1, 1.3).translate(c[0], top - 0.006 * H, c[2] + 0.01 * H), m.black, 'head');
    if (hat === 'cap' && d.collar && lod < 2) put(K.cyl(r * 1.0, r * 1.0, 0.008 * H, sg, true).translate(c[0], top + 0.002 * H, c[2]), m.cloth, 'head');
  } else if (hat === 'bowler') {
    put(K.lathe([[0, 0.05], [0.6, 0.045], [0.9, 0.02], [0.95, 0], [1.25, 0.004], [1.3, -0.006]].map(([x, y]) => [x * r * 0.9, y * H * 0.9]), sg).translate(c[0], top + 0.01 * H, c[2]), m.black, 'head');
  } else if (hat === 'leather') {
    put(new THREE.SphereGeometry(r * 1.06, sg, Math.max(4, sg - 2), 0, TAU, 0, PI / 2).scale(0.92, 1, 1.04).translate(c[0], c[1] + 0.004 * H, c[2] - 0.003 * H), m.leather, 'head');
    if (lod < 2 && d.goggles !== false) for (const s of [-1, 1]) put(K.cyl(0.013 * H, 0.013 * H, 0.012 * H, 8).rotateX(PI / 2).translate(c[0] + s * 0.02 * H, top + 0.004 * H, c[2] + r * 0.88), m.brass, 'head');
  }
}

// ================================================================ the period kit on the shared body
// The line soldier's dress kit without a body of its own, for a figure of view3d/parts/body.js (which makes the bones,
// the body, the tunic, trousers, boots and gaiters): the waist belt with its brass plate, the kit() above (pouches,
// bayonet, haversack, water bottle, the horseshoe roll) and the hat of head() (hatOnly), each rigid on its bone.
// o: { kind (a key of DRESS: its hat and kit), preset, hat, fit (girth scale that sets the belt kit on the body's
// tunic: 1.2 for body.js's), hatAt ([x, y, z] in model space: where head() takes the head's joint to be),
// hatScale (head() size: its stature argument), name, dress (fields of DRESS to override for this figure: hat, kit,
// coat; bayonet: false leaves the scabbard off; goggles: false leaves the leather helmet's brow goggles off) }.
export function periodKit(K, o = {}) {
  const kind = o.kind || 'rifleman', d = { ...(DRESS[kind] || DRESS.rifleman), ...(o.dress || {}) }, P = part(K, 'root', { ...o, name: o.name || 'kit' }, 'periodKit');
  const S = skeleton(preset(o.preset || kind)), dim = S.preset.dim, H = dim.H, g = S.preset.girth * (o.fit || 1), { THREE, m, lod } = P;
  const put = (geo, mat, bone, blend) => P.add(geo, mat, { weights: blend || (() => ({ [bone]: 1 })) });
  if (lod < 2 && d.kit !== 'none') {
    put(K.cyl(0.103 * H * g, 0.103 * H * g, 0.025 * H, P.seg(14, 6), true).scale(1, 1, 0.69).translate(0, dim.hipY + 0.035 * H, -0.012 * H), d.coat === 'white' ? m.clothWhite : m.leather, 'pelvis');
    if (lod === 0) put(new THREE.BoxGeometry(0.03 * H, 0.025 * H, 0.008 * H).translate(0, dim.hipY + 0.035 * H, 0.06 * H * g), m.brass, 'pelvis');
  }
  if (d.kit === 'full' || d.kit === 'belt') kit(P, put, dim, H, g, d.kit === 'full', d.bayonet !== false);
  const hs = o.hatScale || H, at = o.hatAt || S.bones.find((b) => b.name === 'head').head;
  head(P, put, at, hs, d, { ...o, hatOnly: true });
  return P.done({ skeleton: S });
}

// ================================================================ [FIG-T]
// The trooper, a whole figure on the shared body of view3d/parts/body.js (both armies' anatomy, skinned to the
// humanoid rig's bones) in the Concord's dress: body.js's tunic, trousers, boots and gaiters cut and coloured by the
// kind's DRESS, and periodKit for the cap, belt and kit. It makes the rig's bones on the model's root, so it is the
// body of a model (an infantry unit, a building's standing figure baked as its own kind), not a part on another bone:
// `bone` is ignored. o: { kind (a key of DRESS), preset, hat, moustache ('walrus' | 'trim' | false), age,
// expression, plus any body.js figure option to override }. Returns bones: the rig's bone names; sockets: gun,
// prop_L, prop_R, pack (for the arms of concord_arms.js); F: body.js's figure context.
const TUNIC = {
  tunic: { skirt: 0.08, flare: 0.035 }, greatcoat: { skirt: 0.3, flare: 0.08 }, white: { skirt: 0.26, flare: 0.07 },
  coveralls: { skirt: 0.02, flare: 0.01 }, waistcoat: { skirt: 0.04, flare: 0.02, sleeves: 'short' },
};
const COL = { tc: null, navy: 0x2a3242, grey: 0x4a4a50, white: 0xe6e2d6, brown: 0x6a4e34, drab: 0x6b6650, leather: 0x4a3626 };
export function figT(K, bone, o = {}) {
  const kind = o.kind || 'rifleman', d = { ...(DRESS[kind] || DRESS.rifleman), ...(o.hat ? { hat: o.hat } : {}) }, M = K.M;
  const pre = preset(o.preset || kind), D = pre.dim, Hh = D.H;
  const cloth = (c, team) => (c === 'tc' || c === undefined ? M.cloth({ team: 1 }) : M.cloth(COL[c] || COL.navy, { rough: 0.9, ...(team ? { team } : {}) }));
  const capped = d.hat && d.hat !== 'none' && d.hat !== 'bowler';
  const FIG = {
    kind: o.preset || kind, moustache: o.moustache === undefined ? (o.clean ? false : 'walrus') : o.moustache, expression: o.expression || 'stern',
    age: o.age === undefined ? 0.25 : o.age, hair: 'crop', hairOpts: { under: capped ? 0.8 : 1 }, headOpts: capped ? { capped: 0.8 } : {},
    neckOpts: { collar: !!d.collar }, handOpts: { far: false },
    tunic: { belt: D.hipY + 0.035 * Hh, ...(TUNIC[d.coat] || TUNIC.tunic), mat: cloth(d.coatCol), collar: d.collar ? M.cloth(0x30333c, { team: 0.85, rough: 0.9 }) : undefined, cuffs: d.coatCol === 'tc' ? M.cloth(0x1d2438, { rough: 0.9 }) : undefined },
    trousers: { to: d.legs === 'none' ? 'ankle' : 'calf', mat: cloth(d.trousers) },
    boots: { shaft: 0.06, under: true },
    gaiters: d.legs === 'gaiters' ? { h: 0.16 } : d.legs === 'puttees' ? { h: 0.24, mat: M.cloth(COL.drab, { rough: 0.95, bump: 1.4 }) } : false,
    ...(o.figure || {}),
  };
  const F = BODY.figure(K, FIG);
  // the cap and kit of periodKit, its hat set on body.js's head as the Rifleman's is (a band round the forehead)
  const hatAt = [0, D.headY - 0.011 * Hh, -0.02 * Hh], hatScale = 1.426 * Hh;
  const kit = periodKit(K, { kind, preset: o.preset, hat: d.hat, fit: 1.25, hatAt, hatScale, name: o.name || 'kit' });
  const bones = {}; for (const b of skeleton(pre).bones) bones[b.name] = b.name;
  const sockets = {}; for (const n of ['gun', 'prop_L', 'prop_R', 'pack']) sockets[n] = { bone: n, pos: [0, 0, 0], n: [0, 0, 1] };
  return { name: 'figT', bone: 'root', sockets, bones, F, info: { tris: kit.info.tris } };
}

// ================================================================ [FIG-S], and FIG-C whole
// A static figure, posed once and baked rigid onto one bone (G.5: building figures at LOD 0 only). o.pose: one of
// POSES (or { bone: [x, y, z] Euler, ..., root: { pos, rot } }); o.kind dresses it; o.props: true adds the pose's
// prop (trowel, rifle, torch, rope). At LOD 1 and 2 it is left out unless o.always.
export const POSES = {
  stand: {},
  bricklayer: { pelvis: { pos: [0, -0.06, 0] }, thigh_L: [-0.9, 0, 0], shin_L: [1.6, 0, 0], foot_L: [-0.7, 0, 0], thigh_R: [-0.2, 0, 0], shin_R: [1.4, 0, 0], foot_R: [0.3, 0, 0], spine: [0.35, 0, 0], chest: [0.25, 0, 0], uarm_R: [-1.1, 0, 0.1], farm_R: [-0.6, 0, 0], uarm_L: [-0.5, 0, -0.2], farm_L: [-0.9, 0, 0], neck: [-0.2, 0, 0], prop: 'trowel' },
  foreman: { uarm_R: [-0.3, 0, 0.5], farm_R: [-1.7, 0.3, 0], uarm_L: [0.2, 0, -0.3], farm_L: [-0.6, 0, 0], neck: [0.1, 0.4, 0], prop: 'rolls' },
  keeper: { uarm_L: [-0.3, 0, -0.25], farm_L: [-1.9, -0.9, 0], uarm_R: [-0.3, 0, 0.25], farm_R: [-1.9, 0.9, 0], spine: [-0.05, 0, 0] },
  rigger: { uarm_L: [-2.6, 0, -0.1], farm_L: [-0.3, 0, 0], uarm_R: [-2.2, 0, 0.1], farm_R: [-0.4, 0, 0], spine: [-0.1, 0, 0], thigh_L: [-0.3, 0, 0], shin_L: [0.4, 0, 0], prop: 'rope' },
  welder: { pelvis: { pos: [0, -0.13, 0] }, thigh_L: [-1.5, 0, 0.1], shin_L: [2.2, 0, 0], foot_L: [-0.5, 0, 0], thigh_R: [-0.6, 0, -0.1], shin_R: [2.3, 0, 0], foot_R: [0.6, 0, 0], spine: [0.4, 0, 0], uarm_R: [-1.0, 0, 0.2], farm_R: [-0.7, 0, 0], uarm_L: [-0.8, 0, -0.2], farm_L: [-0.8, 0, 0], neck: [0.3, 0, 0], prop: 'torch' },
  marksman: { spine: [0.25, 0, 0], chest: [0.1, 0.3, 0], uarm_R: [-1.0, 0, 0.5], farm_R: [-1.3, 0, 0], uarm_L: [-1.4, 0, -0.2], farm_L: [-0.3, 0, 0], neck: [-0.2, -0.3, 0], thigh_L: [-0.2, 0, 0], shin_R: [0.1, 0, 0], prop: 'rifle' },
};
// Figures on buildings are drawn larger than the model's own scale, like the machines' crews: the engine draws
// infantry at 1.5 (view3d/drawscale.js) and buildings at 1, so a figure of the Rifleman's authored 0.70 tiles stood a
// child beside him. Pass grow: CREW (about the feet, or the seat) and lay rails, seats and shields round men of 0.91.
export const CREW = 1.3;
export function figS(K, bone, o = {}) {
  // left out at LOD 1 and 2 (unless o.always): built as a ghost there, so its prop's bones still match LOD 0's
  const P = part(K, bone, { ...o, ghost: o.ghost || (K.lod > 0 && !o.always) }, 'figS'), { THREE } = P;
  const kind = o.kind || 'worker', S = skeleton(preset(o.preset || (kind === 'crew' || kind === 'officer' ? 'soldier' : kind === 'worker' ? 'engineer' : kind)));
  const pose = typeof o.pose === 'object' ? o.pose : POSES[o.pose || 'stand'] || {};
  const W = fkPose(THREE, S, pose);
  body(P, S, { ...(DRESS[kind] || DRESS.worker) }, (n) => ({ skin: false, M: W[n] }), o);
  // the prop in the right hand
  if (o.props !== false && pose.prop) {
    const hd = S.bones.find((b) => b.name === 'hand_R'), Mh = W.hand_R, p = V.lerp(hd.head, hd.tail, 0.6), v = new THREE.Vector3(...p).applyMatrix4(Mh), q = new THREE.Quaternion().setFromRotationMatrix(Mh);
    const sk = { bone: P.base, pos: v.toArray(), q: P.M0 ? new THREE.Quaternion().setFromRotationMatrix(P.M0).multiply(q) : q };
    const M0p = new THREE.Vector3(...sk.pos).applyMatrix4(P.M0); sk.pos = M0p.toArray();
    const { m } = P;
    if (pose.prop === 'rifle') P.sub(rifle, sk, { rot: [-PI / 2, 0, 0] }, 'rifle');
    else {
      const g = pose.prop === 'trowel' ? new THREE.BoxGeometry(0.03, 0.004, 0.05).translate(0, -0.02, 0.03) : pose.prop === 'torch' ? K.cyl(0.006, 0.008, 0.08, 6).rotateX(PI / 2).translate(0, -0.01, 0.04) : pose.prop === 'rolls' ? K.cyl(0.01, 0.01, 0.12, 6).rotateZ(PI / 2) : K.cyl(0.003, 0.003, 0.4, 3).translate(0, 0.2, 0);
      const mat = pose.prop === 'trowel' ? m.steel : pose.prop === 'torch' ? m.brass : pose.prop === 'rolls' ? m.cream : m.rope;
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...v.toArray()), q, new THREE.Vector3(1, 1, 1)));
      P.add(g, mat, { uv: false });
      if (pose.prop === 'torch') P.light(v.toArray(), { color: 0x9fd8ff, size: 0.3, day: 0.4, night: 1, flicker: 0.8 });
    }
  }
  return P.done();
}
// Forward kinematics of a pose on the humanoid skeleton (rest orientation identity at every bone's head): for each
// bone, the matrix taking rest model space to posed model space.
function fkPose(THREE, S, pose) {
  const W = {}, Wb = {};
  for (const b of S.bones) {
    const par = b.parent ? Wb[b.parent] : new THREE.Matrix4(), ph = b.parent ? S.bones.find((x) => x.name === b.parent).head : [0, 0, 0];
    const pr = pose[b.name], rot = Array.isArray(pr) ? pr : pr && pr.rot || [0, 0, 0], dp = pr && pr.pos || [0, 0, 0];
    const L = new THREE.Matrix4().compose(new THREE.Vector3(...V.add(V.sub(b.head, ph), dp)), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
    Wb[b.name] = par.clone().multiply(L);
    W[b.name] = Wb[b.name].clone().multiply(new THREE.Matrix4().makeTranslation(-b.head[0], -b.head[1], -b.head[2]));
  }
  return W;
}

// ================================================================ [FIG-C]
// The crewman. As a bust (default): head and shoulders in a navy coat with a team-colour collar and a peaked cap (or
// o.hat 'leather': the leather cap and brass goggles), rigid on its bone, the shoulders' base at the origin: set it in a
// viewport, cupola or cab. About 300 triangles at LOD 0 and 60 at LOD 1. o.whole: a whole standing figure (as figS,
// kept at every LOD) for the crews that stand in the open. o: { hat, whole, pose, kind ('crew' | 'officer') }.
export function figC(K, bone, o = {}) {
  if (o.whole) return figS(K, bone, { kind: 'crew', always: true, ...o });
  const P = part(K, bone, o, 'figC'), { THREE, m, lod } = P, H = 0.61;
  const sg = lod === 0 ? 10 : 5;
  P.add(K.loft([{ p: [0, 0, 0], rx: 0.085, ry: 0.05, n: 2.5 }, { p: [0, 0.05, 0], rx: 0.08, ry: 0.048, n: 2.5 }, { p: [0, 0.075, 0], rx: 0.04, ry: 0.032, n: 2 }], { seg: lod === 0 ? 12 : 6, up: [0, 0, 1] }), m.clothNavy);
  if (lod < 2) P.add(K.cyl(0.03, 0.036, 0.02, sg, true), m.cloth, { pos: [0, 0.08, 0] });
  // a head at the shoulders' top, via the shared head (rigid, in this part's frame)
  const put = (g, mat) => P.add(g, mat, { uv: false });
  head(P, put, [0, 0.07, 0], H, { hat: o.hat || 'cap', collar: true }, { ...o, simple: true });
  P.sock('eye', [0, 0.12, 0.04], [0, 0, 1]);
  return P.done();
}

// ================================================================ [FIG-K]
// The crew figure: a whole man for the seats and platforms of vehicles and guns, about 300 / 150 / 70 triangles (a
// loader, a driver on an open seat, a gunner behind a shield). The shared body's proportions (body.js rest joints of
// the 'soldier' preset, 0.70 tiles) in plain solids: the late-century service dress, a navy tunic with the owner's
// colour at collar and cuffs, a brown belt, dark trousers, ankle boots and the low peaked forage cap. Rigid on its
// bone but for the arms: each a shoulder and an elbow bone (prefix.uarmL / farmL / uarmR / farmR, turning in the
// rig's way, rest arms hanging), and prefix.head (a look round). o.seat: seated (the origin at the seat's top under the
// hips, thighs forward, shins down; standing: the feet on y = 0). o.pose: 'rest' | 'hold' (forearms forward, hands at
// waist height on a lever or wheel) | 'load' (both arms forward and up, a round in the hands) | { uarmL: [x, y, z],
// farmL, uarmR, farmR, head } rest rotations of those bones. Hands' sockets: handL, handR (on the forearms).
export function figCrew(K, bone, o = {}) {
  const P = part(K, bone, o, 'figCrew'), { THREE, lod } = P, M = K.M;
  const R = BODY.rest('soldier'), J = R.J, H = R.H, seat = !!o.seat;
  const mt = { coat: M.cloth(COL.navy), tc: M.cloth(0x30333c, { team: 0.85 }), legs: M.cloth(0x26262a), boot: M.custom({ name: 'boot', color: 0x1e1a16, rough: 0.5 }), belt: M.custom({ name: 'belt', color: COL.leather, rough: 0.6 }), skin: M.custom({ name: 'skin', color: 0xc98f6c, rough: 0.62 }), brass: M.brass() };
  const sg = (n) => Math.max(3, [n, Math.ceil(n * 0.6), 4][lod]);
  const up = new THREE.Vector3(0, 1, 0);
  // a limb segment from a to b (in pivot `at`'s frame), tapered r0 -> r1
  const seg = (a, b, r0, r1, mat, at, n = 5) => { const d = new THREE.Vector3(...V.sub(b, a)), L = d.length(); P.add(K.cyl(r1, r0, L, lod === 2 ? 3 : sg(n), true), mat, { at, pos: V.lerp(a, b, 0.5), q: new THREE.Quaternion().setFromUnitVectors(up, d.normalize()) }); };
  const hip = J.thigh_L, knee = J.shin_L, ank = J.foot_L, hipY = hip[1];
  // the whole is lifted so the feet stand on 0, or lowered so the hips' underside sits on the seat at 0
  const dy = seat ? -(hipY - 0.03 * H) : 0, at = (p) => [p[0], p[1] + dy, p[2]];
  // ---- trunk: the tunic as a tapered solid from the hips to the shoulders, the skirt over the hips, belt, collar
  const sh = J.uarm_L, neckY = J.neck[1], waist = hipY + 0.11 * H;
  const y0 = hipY - 0.04 * H;
  P.add(K.cyl(0.088 * H, 0.105 * H, neckY - y0, sg(8), lod === 2), mt.coat, { pos: [0, dy + (neckY + y0) / 2, 0], scale: [1, 1, 0.73] });
  if (lod < 2) P.add(K.cyl(0.103 * H, 0.103 * H, 0.025 * H, sg(8), true), mt.belt, { pos: [0, dy + waist, 0], scale: [1, 1, 0.74] });
  // ---- head (its own bone): a low solid head, the forage cap with its peak and badge
  const hd = P.pivot('head', at(J.neck), null, o.pose && o.pose.head ? new THREE.Euler(...o.pose.head) : undefined);
  const hc = [0, J.head[1] - J.neck[1] + 0.06 * H, 0.005 * H];
  if (lod < 2) P.add(K.cyl(0.03 * H, 0.034 * H, J.head[1] - J.neck[1] + 0.03 * H, sg(6), true), mt.skin, { at: hd, pos: [0, (J.head[1] - J.neck[1]) / 2, 0] });
  // (LOD 0: the sculpted head's 48-triangle level with its painted face, about the neck joint as the ball was; LOD 1 and
  //  2 keep the ball and the box, a few pixels at most)
  if (lod === 0) { const ch = BH.crewHead(K, J.neck, H); P.add(ch.geo, ch.mat, { at: hd }); }
  else P.add(lod === 2 ? new THREE.BoxGeometry(0.1 * H, 0.12 * H, 0.11 * H) : K.ball(0.058 * H, sg(6), 3), mt.skin, { at: hd, pos: hc, scale: lod === 2 ? [1, 1, 1] : [0.88, 1.05, 1] });
  P.add(K.cyl(0.054 * H, 0.05 * H, 0.04 * H, sg(8)), mt.coat, { at: hd, pos: [0, hc[1] + 0.045 * H, hc[2] - 0.004 * H] });
  if (lod < 2) P.add(new THREE.PlaneGeometry(0.075 * H, 0.04 * H), mt.boot, { at: hd, pos: [0, hc[1] + 0.03 * H, hc[2] + 0.05 * H], rot: [0.25 - PI / 2, 0, 0], side: 'double' });
  if (lod < 2) P.add(K.cyl(0.055 * H, 0.055 * H, 0.012 * H, sg(8), true), mt.tc, { at: hd, pos: [0, hc[1] + 0.033 * H, hc[2] - 0.004 * H] });
  // ---- legs: standing straight, or seated (thighs forward to the knee, shins down to the floor)
  for (const s of [1, -1]) {
    const x = s * Math.abs(hip[0]), kn = seat ? [x, hipY, hip[2] + (hipY - knee[1])] : [x, knee[1], knee[2]], an = seat ? [x, hipY - (knee[1] - ank[1]), kn[2]] : [x, ank[1], ank[2]];
    if (lod === 2 && !seat) { seg(at([x, hipY, hip[2]]), at(an), 0.05 * H, 0.034 * H, mt.legs, null); continue; }
    seg(at([x, hipY, hip[2]]), at(kn), 0.055 * H, 0.042 * H, mt.legs, null);
    seg(at(kn), at(an), 0.04 * H, 0.032 * H, mt.legs, null);
    if (lod < 2) P.add(new THREE.BoxGeometry(0.05 * H, 0.05 * H, 0.12 * H), mt.boot, { pos: [x, dy + an[1] - 0.025 * H + 0.015 * H, an[2] + 0.03 * H] });
  }
  // ---- arms: shoulder and elbow bones; the sleeve and forearm, a cuff in the owner's colour, the hand
  const POSE = { rest: {}, hold: { uarmL: [-0.35, 0, -0.1], farmL: [-1.25, 0, 0], uarmR: [-0.35, 0, 0.1], farmR: [-1.25, 0, 0] }, load: { uarmL: [-0.75, 0, -0.22], farmL: [-1.0, 0, 0], uarmR: [-0.75, 0, 0.22], farmR: [-1.0, 0, 0] } };
  // (a positive turn about z swings the left arm out, the right arm in)
  const ps = typeof o.pose === 'object' ? o.pose : POSE[o.pose || 'rest'] || {};
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const shp = [s * Math.abs(sh[0]), sh[1], sh[2]], el = [s * Math.abs(J['farm_' + S][0]), J['farm_' + S][1], J['farm_' + S][2]], hn = [s * Math.abs(J['hand_' + S][0]), J['hand_' + S][1], J['hand_' + S][2]];
    const ua = P.pivot('uarm' + S, at(shp), null, ps['uarm' + S] ? new THREE.Euler(...ps['uarm' + S]) : undefined);
    const fa = P.pivot('farm' + S, V.sub(el, shp), ua, ps['farm' + S] ? new THREE.Euler(...ps['farm' + S]) : undefined);
    seg([0, 0, 0], V.sub(el, shp), 0.036 * H, 0.03 * H, mt.coat, ua);
    const fe = V.sub(hn, el);
    // (the forearm's last fifth is the cuff, in the owner's colour; LOD 2: no forearm, the sleeve alone)
    if (lod < 2) seg([0, 0, 0], V.lerp([0, 0, 0], fe, 0.66), 0.029 * H, 0.026 * H, mt.coat, fa);
    if (lod < 2) seg(V.lerp([0, 0, 0], fe, 0.66), V.lerp([0, 0, 0], fe, 0.84), 0.027 * H, 0.025 * H, mt.tc, fa);
    if (lod === 0) P.add(new THREE.BoxGeometry(0.03 * H, 0.06 * H, 0.04 * H), mt.skin, { at: fa, pos: V.lerp([0, 0, 0], fe, 1.0) });
    // (a socket's point is given in the part's frame: the posed hand's place)
    P.sock('hand' + S, new THREE.Vector3(...V.lerp([0, 0, 0], fe, 1.05)).applyMatrix4(fa.Mp).toArray(), [0, -1, 0], { at: 'farm' + S });
  }
  return P.done({ H, seat });
}
