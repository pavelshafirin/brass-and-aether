// The muster's furniture: what an army has round it the morning it marches. Each builder returns a group standing
// on y = 0, facing +z, built from the look demo's kit so the metal, wood and cloth are the game's own; anything that
// moves or lights up returns an update(t, night) beside it. Scale: one tile is about 2.5 m (a man is 0.70).
import * as K from '../../view3d_demo/kit.js';
const THREE = K.THREE, TAU = Math.PI * 2, M = K.M, PAL = K.PAL, { clamp, lerp, smooth } = K;
const canvasCol = (hex) => new THREE.Color(hex);

// ---------------------------------------------------------------- Concord
// A wall tent: ridge pole on two uprights, canvas walls and a pitched roof, guy ropes to pegs, the front flaps tied
// back on a dim lamp inside. w across, d deep (tiles).
export function wallTent(o = {}) {
  const g = new THREE.Group(), w = o.w || 1.3, d = o.d || 1.7, wall = 0.42, ridge = 0.85;
  const canvas = M.cloth(o.color || 0xc9bfa6, { rep: [2, 2] }), dark = M.cloth(0x8a8270);
  // the roof as two sloping cloths with a sag, the walls straight; the front gable open with its flaps tied back
  const roof = (sd) => { const geo = new THREE.PlaneGeometry(d, Math.hypot(w / 2, ridge - wall), 12, 4), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -Math.sin((x / d + 0.5) * Math.PI) * Math.cos(y / 0.6) * 0.03 * 0 - Math.sin((x / d + 0.5) * Math.PI * 4) * 0.004 - (1 - Math.abs(y) / 0.5) * 0.02); }
    geo.computeVertexNormals();
    const m = K.mesh(geo, canvas, { parent: g }); m.material = canvas;
    m.rotation.set(0, Math.PI / 2, 0); m.rotateX(-sd * (Math.PI / 2 - Math.atan2(ridge - wall, w / 2)));
    m.position.set(sd * w / 4, (wall + ridge) / 2, 0); return m; };
  const r1 = roof(1), r2 = roof(-1); r1.material = r2.material = M.cloth(o.color || 0xc9bfa6, { side: THREE.DoubleSide });
  for (const sd of [-1, 1]) K.mesh(new THREE.PlaneGeometry(d, wall), M.cloth(o.color || 0xc9bfa6, { side: THREE.DoubleSide }), { pos: [sd * w / 2, wall / 2, 0], rot: [0, Math.PI / 2, 0], parent: g });
  // the back gable
  const gab = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(w / 2, wall), new THREE.Vector2(0, ridge), new THREE.Vector2(-w / 2, wall)]);
  K.mesh(new THREE.ShapeGeometry(gab), M.cloth(o.color || 0xc9bfa6, { side: THREE.DoubleSide }), { pos: [0, 0, -d / 2], parent: g });
  // the front: flaps tied back to each side as rolled bundles, and the doorway dark inside with a lamp
  for (const sd of [-1, 1]) {
    K.mesh(K.loft([{ p: [sd * w * 0.5, 0.02, d / 2], r: 0.05 }, { p: [sd * w * 0.38, wall, d / 2 + 0.02], r: 0.06 }, { p: [sd * 0.08, ridge - 0.05, d / 2], r: 0.035 }], { seg: 8 }), canvas, { parent: g });
  }
  K.mesh(new THREE.ShapeGeometry(gab), M.cloth(0x2a241c, { side: THREE.DoubleSide }), { pos: [0, 0, -d / 2 + 0.04], parent: g });
  K.mesh(new THREE.PlaneGeometry(w * 0.98, d * 0.98).rotateX(-Math.PI / 2), M.cloth(0x3a342a), { pos: [0, 0.005, 0], parent: g });
  // poles and ropes
  const wood = M.wood({ color: 0x6a5038, rep: [0.2, 1] }), rope = M.cloth(0xb8ab8a);
  for (const z of [-d / 2 - 0.02, d / 2 + 0.02]) K.mesh(K.cyl(0.016, 0.018, ridge + 0.1, 6), wood, { pos: [0, (ridge + 0.1) / 2, z], parent: g });
  K.mesh(K.cyl(0.014, 0.014, d + 0.1, 6), wood, { pos: [0, ridge, 0], rot: [Math.PI / 2, 0, 0], parent: g });
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
    const z = (i - 1) * d * 0.42, a = [sd * w / 2, wall, z], b = [sd * (w / 2 + 0.45), 0.02, z];
    K.mesh(K.tube([a, b], 0.004, { radial: 3, seg: 2 }), rope, { parent: g });
    K.mesh(K.cyl(0.008, 0.004, 0.08, 4), wood, { pos: [b[0], 0.03, b[2]], parent: g });
  }
  for (const z of [-1, 1]) { const a = [0, ridge + 0.06, z * (d / 2 + 0.02)], b = [0, 0.02, z * (d / 2 + 0.55)]; K.mesh(K.tube([a, b], 0.004, { radial: 3, seg: 2 }), rope, { parent: g }); }
  // a cot and a kit chest inside, half seen through the door
  K.mesh(K.box(0.3, 0.12, 0.7, 0.01), M.cloth(0x5a5448), { pos: [-w * 0.25, 0.08, -0.1], parent: g });
  K.mesh(K.box(0.24, 0.14, 0.16, 0.01), M.wood({ color: 0x5a4030 }), { pos: [w * 0.25, 0.07, -d * 0.3], parent: g });
  let lamp = null;
  if (o.lamp !== false) { lamp = K.lampMat(0xffb060, 0.6, 3.0); K.mesh(K.cyl(0.02, 0.02, 0.05, 8), lamp, { pos: [0, ridge - 0.14, -0.1], parent: g }); }
  return { root: g, update(t, night) { if (lamp) lamp.userData.set(night); } };
}

export function crate(w = 0.34, h = 0.24, d = 0.26, color = 0x8a6a44, stencil = true) {
  const g = new THREE.Group(), wood = M.wood({ color, rep: [w * 3, h * 3] }), band = M.wood({ color: 0x5a4430 });
  K.mesh(K.box(w, h, d, 0.01), wood, { pos: [0, h / 2, 0], parent: g });
  for (const sx of [-1, 1]) K.mesh(K.box(0.03, h + 0.006, d + 0.006, 0.004), band, { pos: [sx * (w / 2 - 0.03), h / 2, 0], parent: g });
  if (stencil) K.mesh(K.box(w * 0.4, h * 0.25, 0.002, 0.001), M.cloth(0x222018), { pos: [0, h * 0.55, d / 2 + 0.002], parent: g });
  return g;
}
export function barrel(r = 0.11, h = 0.3, color = 0x6a4a2c) {
  const g = new THREE.Group();
  K.mesh(K.lathe([[0, 0], [r * 0.86, 0], [r, h * 0.25], [r * 1.04, h * 0.5], [r, h * 0.75], [r * 0.86, h], [0, h]], 16), M.wood({ color, rep: [4, 1] }), { parent: g });
  for (const y of [0.1, 0.3, 0.7, 0.9]) K.mesh(new THREE.TorusGeometry(lerp(r * 0.9, r * 1.04, Math.sin(y * Math.PI)), 0.006, 4, 20), M.iron(), { pos: [0, y * h, 0], rot: [Math.PI / 2, 0, 0], parent: g });
  return g;
}
// a heap of coal on the ground: lumps in a cone, dark and glinting
export function coalHeap(r = 0.8, h = 0.35, seed = 5) {
  const g = new THREE.Group(), R = K.rng(seed), lumps = [];
  const heap = K.lathe([[0, 0], [r, 0], [r * 0.7, h * 0.4], [r * 0.3, h * 0.85], [0, h]], 18), p = heap.attributes.position, n = K.noise2(seed, 8);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (n(x * 6 + 4, z * 6 + 4) - 0.5) * 0.25; p.setXYZ(i, x * k, y * k, z * k); }
  heap.computeVertexNormals();
  const coal = M.iron({ color: 0x1b1a1c, rough: 0.45, metal: 0.15 });
  K.mesh(heap, coal, { parent: g });
  for (let i = 0; i < 90; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.95, y = h * (1 - d / r) * 0.95; lumps.push({ p: [Math.cos(a) * d, y, Math.sin(a) * d], r: [R() * 6, R() * 6, R() * 6], s: 0.025 + R() * 0.04 }); }
  K.scatter(new THREE.DodecahedronGeometry(1, 0), coal, lumps, g);
  return g;
}
// a gas lamp on a cast-iron post, lit (it is not yet full day)
export function gasLamp(h = 1.25) {
  const g = new THREE.Group(), iron = M.darkIron(), glass = K.lampMat(0xffc070, 0.8, 4.0);
  K.mesh(K.lathe([[0, 0], [0.06, 0], [0.06, 0.04], [0.035, 0.08], [0.025, 0.2], [0.018, h * 0.9], [0.03, h * 0.92], [0, h * 0.93]], 12), iron, { parent: g });
  K.mesh(K.box(0.1, 0.012, 0.012, 0.004), iron, { pos: [0, h * 0.86, 0], parent: g });
  K.mesh(K.lathe([[0.0, 0], [0.04, 0.0], [0.058, 0.12], [0.06, 0.13], [0.0, 0.13]], 6), glass, { pos: [0, h * 0.93, 0], parent: g });
  K.mesh(K.cone(0.075, 0.07, 6), iron, { pos: [0, h * 0.93 + 0.165, 0], parent: g });
  const halo = K.halo(0xffb060, 0.7, g, [0, h * 0.93 + 0.07, 0]);
  return { root: g, update(t, night) { glass.userData.set(night); halo.material.opacity = 0.25 + night * 0.6 + Math.sin(t * 7) * 0.02; } };
}
// a fire basket on three legs, coals glowing, smoke rising: the men warm their hands here before the march
export function brazier(seed = 3) {
  const g = new THREE.Group(), iron = M.darkIron();
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; K.mesh(K.tube([[Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16], [Math.cos(a) * 0.09, 0.3, Math.sin(a) * 0.09]], 0.008, { radial: 4, seg: 2 }), iron, { parent: g }); }
  K.mesh(K.lathe([[0.06, 0], [0.12, 0.04], [0.14, 0.12], [0.13, 0.12], [0.11, 0.045], [0.055, 0.01]], 12), iron, { pos: [0, 0.27, 0], parent: g });
  const ember = M.glow(0xff6a20, 2.2);
  K.mesh(K.ball(0.11, 10, 6).scale(1, 0.35, 1), ember, { pos: [0, 0.36, 0], parent: g });
  const halo = K.halo(0xff7a30, 0.9, g, [0, 0.42, 0]);
  const smoke = K.puffs({ count: 10, life: 4.5, origin: [0, 0.42, 0], vel: [0.03, 0.22, 0], spread: 0.06, rise: 0.02, size: [0.15, 0.9], color: 0x777068, color2: 0x9c958c, alpha: 0.28, seed });
  const sparks = K.puffs({ count: 6, life: 1.4, origin: [0, 0.4, 0], vel: [0, 0.5, 0], spread: 0.12, size: [0.025, 0.01], color: 0xffa040, alpha: 1, tex: 'glow', add: true, seed: seed + 9 });
  g.add(smoke.object, sparks.object);
  return { root: g, update(t, night) { const f = 0.8 + 0.2 * Math.sin(t * 9 + seed) * Math.sin(t * 5.3); ember.emissiveIntensity = 2.2 * f; halo.material.opacity = 0.7 * f; smoke.update(t, { drift: [0.05, 0, -0.02] }); sparks.update(t); } };
}

// a flag on a pole, the cloth waving: one plane bent by a travelling wave each frame (cheap: a few dozen vertices)
export function flag(o = {}) {
  const g = new THREE.Group(), h = o.h || 3.2, fw = o.w || 0.9, fh = o.fh || 0.55;
  K.mesh(K.cyl(0.02, 0.03, h, 8), o.pole || M.wood({ color: 0x5a4430, rep: [0.2, 3] }), { pos: [0, h / 2, 0], parent: g });
  K.mesh(K.ball(0.035, 8, 6), M.brass(), { pos: [0, h + 0.02, 0], parent: g });
  const geo = new THREE.PlaneGeometry(fw, fh, 16, 6); geo.translate(fw / 2, 0, 0);
  const p0 = Float32Array.from(geo.attributes.position.array);
  const cloth = K.mesh(geo, M.cloth(o.color || PAL.concord, { side: THREE.DoubleSide }), { pos: [0.02, h - fh / 2 - 0.05, 0], parent: g });
  cloth.userData.dynamic = true;
  // the device on the flag: a pale disc (the Concord's cog) or a leaf (the Court's) painted on, as a second layer
  const p = geo.attributes.position;
  return { root: g, cloth, update(t) {
    const wind = o.wind || 1;
    for (let i = 0; i < p.count; i++) { const x = p0[i * 3], y = p0[i * 3 + 1], k = x / fw;
      p.setXYZ(i, x * (1 - 0.04 * k), y - k * k * 0.06 / wind, Math.sin(t * 4.2 - x * 6 + y * 1.5) * 0.06 * k * wind + Math.sin(t * 2.3 - x * 3) * 0.04 * k); }
    p.needsUpdate = true; geo.computeVertexNormals();
  } };
}

// a telegraph pole with a cross-arm and glass insulators; returns the insulator tops for the wires
export function telegraphPole(h = 2.6) {
  const g = new THREE.Group(), wood = M.wood({ color: 0x5c4634, rep: [0.25, 3] });
  K.mesh(K.cyl(0.04, 0.055, h, 8), wood, { pos: [0, h / 2, 0], parent: g });
  K.mesh(K.box(0.62, 0.05, 0.06, 0.01), wood, { pos: [0, h - 0.18, 0], parent: g });
  K.mesh(K.box(0.03, 0.3, 0.02, 0.005), M.darkIron(), { pos: [0.12, h - 0.3, 0.035], rot: [0, 0, 0.7], parent: g });
  K.mesh(K.box(0.03, 0.3, 0.02, 0.005), M.darkIron(), { pos: [-0.12, h - 0.3, 0.035], rot: [0, 0, -0.7], parent: g });
  const glass = new THREE.MeshStandardMaterial({ color: 0x6fa59a, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.85 });
  const tops = [];
  for (const x of [-0.27, -0.1, 0.1, 0.27]) { K.mesh(K.lathe([[0, 0], [0.025, 0], [0.028, 0.03], [0.018, 0.06], [0, 0.065]], 8), glass, { pos: [x, h - 0.155, 0], parent: g }); tops.push([x, h - 0.1, 0]); }
  return { root: g, tops };
}
// wires sagging between points (catenary-ish), one tube each
export function wires(pairs, parent) {
  const m = M.darkIron({ rough: 0.4 });
  for (const [a, b] of pairs) {
    const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k) - Math.sin(k * Math.PI) * 0.18 * Math.hypot(b[0] - a[0], b[2] - a[2]) / 6, lerp(a[2], b[2], k)]); }
    K.mesh(K.tube(pts, 0.006, { radial: 3, seg: 20 }), m, { parent, shadow: false });
  }
}

// a trestle table
export function table(w = 0.7, d = 0.38, h = 0.3, color = 0x7a5a3c) {
  const g = new THREE.Group(), wood = M.wood({ color, rep: [w * 2, d * 2] });
  K.mesh(K.box(w, 0.025, d, 0.006), wood, { pos: [0, h, 0], parent: g });
  for (const sx of [-1, 1]) for (const sd of [-1, 1]) K.mesh(K.box(0.025, h, 0.025, 0.004), wood, { pos: [sx * (w / 2 - 0.05), h / 2, sd * (d / 2 - 0.05)], rot: [sd * 0.12, 0, 0], parent: g });
  K.mesh(K.box(w - 0.12, 0.02, 0.02, 0.004), wood, { pos: [0, h * 0.35, 0], parent: g });
  return g;
}
export function stool(h = 0.2) { const g = new THREE.Group(), wood = M.wood({ color: 0x6a4a30 }); K.mesh(K.cyl(0.07, 0.07, 0.025, 10), wood, { pos: [0, h, 0], parent: g }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; K.mesh(K.cyl(0.01, 0.012, h, 5), wood, { pos: [Math.cos(a) * 0.04, h / 2, Math.sin(a) * 0.04], rot: [Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15], parent: g }); } return g; }

// The signal office: an open-fronted tent over a table with the telegraph key and sounder, a battery of jars under
// it, a lamp, a pigeonhole box of forms; the line comes in on a short pole beside it.
export function signalOffice() {
  const g = new THREE.Group(), t = wallTent({ w: 1.5, d: 1.2, color: 0xb9ae96, lamp: false });
  t.root.scale.set(1, 1.05, 1); g.add(t.root);
  const tb = table(0.75, 0.36, 0.3); tb.position.set(0, 0, 0.1); g.add(tb);
  const brass = M.brass(), iron = M.darkIron();
  K.mesh(K.box(0.12, 0.015, 0.07, 0.004), M.wood({ color: 0x4a3020 }), { pos: [0.05, 0.322, 0.16], parent: g });     // key base
  const lever = K.mesh(K.box(0.07, 0.008, 0.012, 0.003), brass, { pos: [0.06, 0.338, 0.16], parent: g }); lever.userData.dynamic = true;
  K.mesh(K.box(0.07, 0.06, 0.05, 0.006), M.wood({ color: 0x4a3020 }), { pos: [-0.15, 0.345, 0.05], parent: g });    // sounder
  K.mesh(K.cyl(0.012, 0.012, 0.05, 8), brass, { pos: [-0.17, 0.39, 0.05], parent: g }); K.mesh(K.cyl(0.012, 0.012, 0.05, 8), brass, { pos: [-0.13, 0.39, 0.05], parent: g });
  for (let i = 0; i < 4; i++) K.mesh(K.cyl(0.03, 0.03, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0x9ab0a0, roughness: 0.1, transparent: true, opacity: 0.7 }), { pos: [-0.25 + i * 0.07, 0.04, -0.05], parent: g });
  const lamp = K.lampMat(0xffb060, 1.0, 3.5); K.mesh(K.cyl(0.02, 0.025, 0.06, 8), lamp, { pos: [0.28, 0.35, 0.0], parent: g });
  const halo = K.halo(0xffb060, 0.5, g, [0.28, 0.36, 0.0]);
  K.mesh(K.box(0.2, 0.18, 0.06, 0.005), M.wood({ color: 0x5a4030 }), { pos: [0.25, 0.41, -0.1], parent: g });     // forms
  for (let i = 0; i < 6; i++) K.mesh(K.box(0.03, 0.004, 0.04, 0.001), M.cloth(0xece4d0), { pos: [-0.05 + (i % 3) * 0.04 + K.hash(i, 1) * 0.02, 0.315, 0.02 + Math.floor(i / 3) * 0.06], rot: [0, K.hash(i, 2), 0], parent: g });
  return { root: g, update(t, night) { lamp.userData.set(night); halo.material.opacity = 0.3 + 0.5 * night; const tap = Math.sin(t * 22) > 0.2 && Math.sin(t * 1.7) > -0.2; lever.rotation.z = tap ? -0.08 : 0; lever.position.y = tap ? 0.334 : 0.338; } };
}

// A donkey boiler: a small vertical boiler on an iron-wheeled cart, fired from a door at the bottom, used to raise
// steam in a walker before its own fire is drawing (the hose runs to the walker's feed valve). The fire door glows
// and puffs when the stoker throws coal in.
export function donkeyBoiler() {
  const g = new THREE.Group(), iron = M.iron(), dark = M.darkIron(), brass = M.brass(), copper = M.copper();
  const wood = M.wood({ color: 0x5a4430, rep: [1, 1] });
  K.mesh(K.box(0.55, 0.05, 0.75, 0.01), wood, { pos: [0, 0.17, 0], parent: g });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = K.mesh(K.cyl(0.13, 0.13, 0.03, 16), dark, { pos: [sx * 0.3, 0.13, sz * 0.25], rot: [0, 0, Math.PI / 2], parent: g });
    K.mesh(K.cyl(0.03, 0.03, 0.04, 8), brass, { pos: [sx * 0.31, 0.13, sz * 0.25], rot: [0, 0, Math.PI / 2], parent: g });
  }
  K.mesh(K.cyl(0.02, 0.02, 0.62, 8), dark, { pos: [0, 0.13, 0.25], rot: [0, 0, Math.PI / 2], parent: g });
  K.mesh(K.cyl(0.02, 0.02, 0.62, 8), dark, { pos: [0, 0.13, -0.25], rot: [0, 0, Math.PI / 2], parent: g });
  // the boiler: a riveted barrel with a firebox skirt, a dome, a stack, a gauge and a safety valve
  K.mesh(K.cyl(0.2, 0.22, 0.2, 20), M.plate({ rep: [2, 0.5] }), { pos: [0, 0.3, -0.05], parent: g });
  K.mesh(K.cyl(0.18, 0.18, 0.5, 20), M.plate({ color: 0x3a3e44, rep: [2, 1] }), { pos: [0, 0.65, -0.05], parent: g });
  for (const y of [0.42, 0.62, 0.86]) K.mesh(new THREE.TorusGeometry(0.183, 0.008, 4, 24), brass, { pos: [0, y, -0.05], rot: [Math.PI / 2, 0, 0], parent: g });
  K.mesh(K.lathe([[0.18, 0], [0.16, 0.05], [0.1, 0.08], [0.05, 0.09], [0, 0.09]], 20), iron, { pos: [0, 0.9, -0.05], parent: g });
  K.mesh(K.cyl(0.05, 0.055, 0.6, 12), dark, { pos: [0, 1.25, -0.05], parent: g });
  K.mesh(K.lathe([[0.05, 0], [0.075, 0.03], [0.07, 0.06], [0.055, 0.07]], 12), dark, { pos: [0, 1.53, -0.05], parent: g });
  K.mesh(K.cyl(0.04, 0.04, 0.012, 14), brass, { pos: [0.0, 0.7, 0.13], rot: [Math.PI / 2, 0, 0], parent: g });           // gauge
  K.mesh(K.cyl(0.033, 0.033, 0.004, 14), new THREE.MeshStandardMaterial({ color: 0xf0ead8, roughness: 0.4 }), { pos: [0.0, 0.7, 0.137], rot: [Math.PI / 2, 0, 0], parent: g });
  const needle = K.mesh(K.box(0.003, 0.028, 0.002, 0.001), dark, { pos: [0, 0.7, 0.141], parent: g }); needle.userData.dynamic = true;
  K.mesh(K.cyl(0.015, 0.015, 0.1, 8), brass, { pos: [0.08, 0.97, -0.05], parent: g });                                    // safety valve
  // the fire door, glowing round its edges
  const fire = M.glow(0xff6a1c, 1.6);
  K.mesh(K.box(0.13, 0.1, 0.02, 0.01), fire, { pos: [0, 0.3, 0.165], parent: g });
  const door = K.mesh(K.box(0.15, 0.12, 0.015, 0.006), dark, { pos: [0.075, 0.3, 0.18], parent: g });
  door.geometry = door.geometry.clone().translate(-0.075, 0, 0); door.position.x = 0.075; door.userData.dynamic = true;
  const halo = K.halo(0xff7020, 0.7, g, [0, 0.3, 0.3]);
  // the hose to the walker
  const hose = new THREE.Group(); g.add(hose);
  const smoke = K.puffs({ count: 14, life: 5, origin: [0, 1.58, -0.05], vel: [0.02, 0.4, 0], spread: 0.08, rise: 0.04, size: [0.12, 1.1], color: 0x3a3634, color2: 0x8a8480, alpha: 0.5, seed: 21 });
  const steam = K.puffs({ count: 8, life: 1.4, origin: [0.08, 1.03, -0.05], vel: [0, 0.6, 0], spread: 0.1, size: [0.04, 0.35], color: 0xffffff, alpha: 0.4, seed: 23 });
  g.add(smoke.object, steam.object);
  return { root: g, hose, fireAt: [0, 0.3, 0.2], update(t, night, st = {}) {
    const open = st.door || 0;
    door.rotation.y = -open * 1.6;
    fire.emissiveIntensity = 1.4 + open * 2.5 + Math.sin(t * 11) * 0.2;
    halo.material.opacity = 0.35 + open * 0.6;
    needle.rotation.z = -0.6 + Math.sin(t * 0.3) * 0.08;
    smoke.update(t, { rate: 0.6 + (st.puff || 0) * 0.4, drift: [0.08, 0, -0.03] });
    steam.update(t, { rate: Math.sin(t * 0.4) > 0.6 ? 1 : 0.1 });
  } };
}
// a hose from a to b, sagging to the ground between
export function hose(a, b, parent) {
  const mid = [(a[0] + b[0]) / 2, 0.03, (a[2] + b[2]) / 2];
  return K.mesh(K.tube([a, [lerp(a[0], mid[0], 0.6), a[1] * 0.4, lerp(a[2], mid[2], 0.6)], mid, [lerp(b[0], mid[0], 0.6), b[1] * 0.4, lerp(b[2], mid[2], 0.6)], b], 0.018, { radial: 6, seg: 30 }), M.rubber(), { parent });
}
// a coal barrow: a steel tray on one wheel, two handles, coal heaped in it
export function barrow() {
  const g = new THREE.Group(), iron = M.iron(), wood = M.wood({ color: 0x6a5038 });
  K.mesh(K.lathe([[0.0, 0], [0.16, 0], [0.22, 0.12], [0.21, 0.12], [0.15, 0.015], [0, 0.015]], 4).rotateY(Math.PI / 4).scale(1, 1, 1.4), iron, { pos: [0, 0.16, 0], parent: g });
  K.mesh(K.cyl(0.09, 0.09, 0.03, 14), M.darkIron(), { pos: [0, 0.09, 0.3], rot: [0, 0, Math.PI / 2], parent: g });
  for (const sx of [-1, 1]) K.mesh(K.box(0.025, 0.025, 0.7, 0.005), wood, { pos: [sx * 0.13, 0.15, -0.05], rot: [-0.18, 0, 0], parent: g });
  const c = coalHeap(0.17, 0.08, 9); c.position.set(0, 0.24, 0); c.scale.set(1, 1, 1.3); g.add(c);
  return g;
}

// A quartermaster's wagon: a four-wheeled army wagon with a canvas tilt on hoops, its tailboard down and stores inside.
export function wagon(o = {}) {
  const g = new THREE.Group(), wood = M.wood({ color: o.wood || 0x6e5236, rep: [2, 1] }), iron = M.darkIron(), canvas = M.cloth(o.canvas || 0xcfc4a8, { side: THREE.DoubleSide });
  K.mesh(K.box(0.9, 0.05, 1.9, 0.01), wood, { pos: [0, 0.42, 0], parent: g });
  for (const sx of [-1, 1]) K.mesh(K.box(0.04, 0.3, 1.9, 0.01), wood, { pos: [sx * 0.45, 0.58, 0], parent: g });
  K.mesh(K.box(0.9, 0.3, 0.04, 0.01), wood, { pos: [0, 0.58, -0.95], parent: g });
  K.mesh(K.box(0.9, 0.3, 0.04, 0.01), wood, { pos: [0, 0.3, 1.05], rot: [-1.4, 0, 0], parent: g });       // tailboard down
  for (const [z, r] of [[-0.62, 0.32], [0.62, 0.36]]) for (const sx of [-1, 1]) {
    K.mesh(new THREE.TorusGeometry(r, 0.025, 5, 20), iron, { pos: [sx * 0.52, r, z], rot: [0, Math.PI / 2, 0], parent: g });
    K.mesh(K.cyl(0.05, 0.05, 0.08, 10), wood, { pos: [sx * 0.52, r, z], rot: [0, 0, Math.PI / 2], parent: g });
    for (let i = 0; i < 6; i++) K.mesh(K.box(0.02, r * 2 - 0.05, 0.02, 0.004), wood, { pos: [sx * 0.52, r, z], rot: [i / 6 * Math.PI, 0, 0], parent: g });
  }
  // the tilt: canvas over five hoops
  const geo = new THREE.CylinderGeometry(0.5, 0.5, 1.9, 18, 6, true, -Math.PI / 2, Math.PI); geo.rotateX(Math.PI / 2);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, p.getY(i) * 0.75 - Math.abs(Math.sin(z * 2.6 * Math.PI / 1.9 * 2)) * 0.012); } geo.computeVertexNormals();
  K.mesh(geo, canvas, { pos: [0, 0.73, 0], parent: g });
  // stores in the back
  const c1 = crate(0.32, 0.22, 0.26); c1.position.set(-0.18, 0.45, 0.65); g.add(c1);
  const b1 = barrel(0.1, 0.28); b1.position.set(0.2, 0.45, 0.7); g.add(b1);
  K.mesh(K.box(0.5, 0.16, 0.4, 0.04), M.cloth(0x8a7a5a), { pos: [0, 0.53, 0.2], parent: g });
  // the shafts, down on the ground (the horses are at the lines)
  for (const sx of [-1, 1]) K.mesh(K.box(0.035, 0.035, 1.6, 0.006), wood, { pos: [sx * 0.3, 0.2, -1.65], rot: [-0.25, 0, 0], parent: g });
  return g;
}

// A straw target butt on a trestle: a ringed face and, as the arrows or bullets go home, holes or shafts in it.
export function target(o = {}) {
  const g = new THREE.Group(), wood = M.wood({ color: 0x6a5038 });
  for (const sx of [-1, 1]) K.mesh(K.box(0.03, 0.7, 0.03, 0.005), wood, { pos: [sx * 0.22, 0.33, -0.08], rot: [0.25, 0, 0], parent: g });
  const face = document.createElement('canvas'); face.width = face.height = 128; const x = face.getContext('2d');
  x.fillStyle = '#c8b27a'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 400; i++) { x.strokeStyle = `rgba(${120 + Math.random() * 60},${90 + Math.random() * 50},40,.5)`; x.beginPath(); const a = Math.random() * TAU, r = Math.random() * 64; x.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); x.lineTo(64 + Math.cos(a + 0.3) * r, 64 + Math.sin(a + 0.3) * r); x.stroke(); }
  for (const [r, c] of [[52, '#e8e0cc'], [40, '#2a2a2a'], [28, '#e8e0cc'], [16, o.court ? '#3f7a3a' : '#a8402a'], [6, '#e8c050']]) { x.fillStyle = c; x.beginPath(); x.arc(64, 64, r, 0, TAU); x.fill(); }
  const tx = new THREE.CanvasTexture(face); tx.colorSpace = THREE.SRGBColorSpace;
  K.mesh(K.cyl(0.24, 0.24, 0.12, 24).rotateX(Math.PI / 2), M.cloth(0xb89a62), { pos: [0, 0.5, 0], parent: g });
  K.mesh(new THREE.CircleGeometry(0.235, 32), new THREE.MeshStandardMaterial({ map: tx, roughness: 1 }), { pos: [0, 0.5, 0.061], parent: g });
  return g;
}

// A train, STAND-IN until the co-op mission's train art is ported to 3D (render.js has the 2D one): an engine with a
// tender and wagons as plain massed forms on bogies, in the Syndicate's grey and violet. It runs the valley line.
export function standInTrain(n = 5) {
  const g = new THREE.Group(), cars = [], iron = M.iron({ color: 0x3a3a40 }), paint = M.paint(0x5a3a6e), dark = M.darkIron();
  const car = (len, h, kind) => {
    const c = new THREE.Group();
    K.mesh(K.box(0.85, 0.12, len, 0.02), dark, { pos: [0, 0.32, 0], parent: c });
    for (const z of [-len * 0.3, len * 0.3]) for (const sx of [-1, 1]) K.mesh(K.cyl(0.14, 0.14, 0.05, 14), dark, { pos: [sx * 0.3, 0.16, z], rot: [0, 0, Math.PI / 2], parent: c });
    if (kind === 'engine') {
      K.mesh(K.cyl(0.32, 0.32, len * 0.62, 18), iron, { pos: [0, 0.72, len * 0.12], rot: [Math.PI / 2, 0, 0], parent: c });
      K.mesh(K.box(0.85, 0.75, len * 0.3, 0.03), paint, { pos: [0, 0.78, -len * 0.33], parent: c });
      K.mesh(K.cyl(0.08, 0.11, 0.45, 10), dark, { pos: [0, 1.2, len * 0.36], parent: c });
      K.mesh(K.box(0.6, 0.3, 0.05, 0.02), K.lampMat(0xffd080, 2, 4), { pos: [0, 0.55, len / 2 + 0.01], parent: c });
    } else {
      K.mesh(K.box(0.85, h, len * 0.96, 0.03), kind === 'tender' ? dark : paint, { pos: [0, 0.38 + h / 2, 0], parent: c });
      if (kind !== 'tender') for (const z of [-len * 0.25, len * 0.25]) K.mesh(K.box(0.87, h * 0.8, 0.04, 0.01), iron, { pos: [0, 0.38 + h / 2, z], parent: c });
    }
    g.add(c); cars.push({ c, len }); return c;
  };
  car(2.2, 0.8, 'engine'); car(1.3, 0.5, 'tender');
  for (let i = 0; i < n; i++) car(1.8, 0.75, 'wagon');
  const smoke = K.puffs({ count: 26, life: 4, origin: [0, 0, 0], vel: [0, 0.9, 0], spread: 0.15, rise: 0.05, size: [0.3, 2.4], color: 0x2a2826, color2: 0x8a8682, alpha: 0.6, seed: 41 });
  return { root: g, cars, smoke };
}

// A covered vehicle, STAND-IN for a war machine without a model yet: a tarpaulin drawn over its bulk and lashed down,
// sized from the kind's radius. What a muster does with a machine not yet uncovered.
export function tarpCover(r = 0.8, h = 1.0, color = 0x6a6a58, seed = 3) {
  const g = new THREE.Group(), n = K.noise2(seed, 8);
  const geo = new THREE.SphereGeometry(1, 28, 16, 0, TAU, 0, Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), fold = (n(Math.atan2(z, x) * 3 + 8, y * 3 + 8) - 0.5) * 0.12;
    const sq = Math.pow(Math.max(0, y), 0.6); p.setXYZ(i, x * r * (1.0 + fold) * (1.05 - 0.1 * sq), Math.max(0, y) * h * (1 + fold * 0.5), z * r * 1.15 * (1 + fold)); }
  geo.computeVertexNormals();
  K.mesh(geo, M.cloth(color, { rep: [3, 2] }), { parent: g });
  for (let i = 0; i < 3; i++) { const z = (i - 1) * r * 0.7, pts = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI; pts.push([Math.cos(a) * r * 1.03 * Math.sqrt(1 - (z / (r * 1.2)) ** 2), Math.sin(a) * h * Math.sqrt(1 - (z / (r * 1.2)) ** 2) * 1.02, z]); } K.mesh(K.tube(pts, 0.012, { radial: 4 }), M.cloth(0x8a7a5a), { parent: g }); }
  return g;
}

// ---------------------------------------------------------------- Court
// a lantern hung from a crook of living wood: warm light (the Court's lanterns are fey-lit seed pods, cool green-white)
export function crookLantern(o = {}) {
  const g = new THREE.Group(), h = o.h || 1.3, bark = M.bark({ color: 0x5c4733, rep: [0.5, 2] });
  K.mesh(K.loft([{ p: [0, 0, 0], r: 0.035 }, { p: [0.0, h * 0.6, 0], r: 0.025 }, { p: [0.05, h * 0.92, 0], r: 0.02 }, { p: [0.18, h, 0], r: 0.014 }, { p: [0.26, h * 0.97, 0], r: 0.01 }], { seg: 7, up: [0, 0, 1] }), bark, { parent: g });
  const col = o.color || PAL.fey, pod = K.lampMat(col, 1.2, 4.2);
  K.mesh(K.tube([[0.26, h * 0.97, 0], [0.26, h * 0.88, 0]], 0.003, { radial: 3, seg: 2 }), M.cloth(0x6a5a40), { parent: g });
  K.mesh(K.lathe([[0, 0], [0.04, 0.02], [0.05, 0.06], [0.035, 0.1], [0, 0.11]], 10), pod, { pos: [0.26, h * 0.78, 0], parent: g });
  K.mesh(K.lathe([[0, 0.1], [0.03, 0.095], [0.02, 0.12], [0, 0.125]], 8), M.leaf({ color: 0x3f6a2c }), { pos: [0.26, h * 0.78, 0], parent: g });
  const halo = K.halo(col, 0.8, g, [0.26, h * 0.78 + 0.05, 0]);
  return { root: g, update(t, night) { pod.userData.set(night); halo.material.opacity = 0.3 + 0.55 * night + Math.sin(t * 1.3 + h) * 0.05; } };
}
// a hurdle of woven withies: stakes and rods over and under, a windbreak or a pen
export function withyScreen(w = 1.4, h = 0.45) {
  const g = new THREE.Group(), stake = M.bark({ color: 0x5a4632 }), rod = M.wood({ color: 0x8a6c48, rep: [3, 0.2] });
  const n = Math.round(w / 0.18);
  for (let i = 0; i <= n; i++) K.mesh(K.cyl(0.012, 0.014, h + 0.06, 5), stake, { pos: [-w / 2 + i * w / n, (h + 0.06) / 2 - 0.02, 0], parent: g });
  for (let j = 0; j < 9; j++) { const y = 0.03 + j * (h - 0.04) / 8, pts = []; for (let i = 0; i <= n * 2; i++) pts.push([-w / 2 + i * w / (n * 2), y, ((i + j) % 2 ? 1 : -1) * 0.014]); K.mesh(K.tube(pts, 0.008, { radial: 4, seg: n * 4 }), rod, { parent: g }); }
  return g;
}
// a standing stone, moss on its north side, a carved spiral picked out in fey light
export function standingStone(h = 1.1, seed = 4) {
  const g = new THREE.Group(), n = K.noise2(seed, 8);
  const geo = new THREE.CylinderGeometry(0.16, 0.24, h, 9, 8), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (n(Math.atan2(z, x) * 2 + 4, y * 3 + 4) - 0.5) * 0.35; p.setXYZ(i, x * k, y + (y > h * 0.45 ? (n(x * 9, z * 9) - 0.5) * 0.08 : 0), z * k * 0.7); }
  geo.computeVertexNormals();
  K.mesh(geo, M.stone({ color: 0xa8a494, flat: true }), { pos: [0, h / 2 - 0.03, 0], parent: g });
  const glyph = M.glow(PAL.fey, 0.8);
  const pts = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU * 2, r = 0.02 + i / 30 * 0.07; pts.push([Math.cos(a) * r, h * 0.6 + Math.sin(a) * r, 0.17]); }
  K.mesh(K.tube(pts, 0.006, { radial: 3 }), glyph, { parent: g });
  K.mesh(K.ball(0.2, 10, 6).scale(1, 0.5, 0.6), M.moss(), { pos: [0, h * 0.85, -0.08], parent: g });
  return { root: g, update(t, night) { glyph.emissiveIntensity = 0.6 + night * 1.6 + Math.sin(t * 0.9 + seed) * 0.2; } };
}
// ferns: a clump of arching fronds (leaf cards on a bent stem)
export function fernClump(parent, at, seed = 1, n = 9, size = 1) {
  const R = K.rng(seed), items = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R() * 0.4, L = (0.25 + R() * 0.15) * size;
    for (let k = 1; k <= 3; k++) { const u = k / 3; items.push({ p: [at[0] + Math.cos(a) * L * u, at[1] + 0.05 + Math.sin(u * Math.PI * 0.8) * L * 0.6, at[2] + Math.sin(a) * L * u], s: 0.22 * size * (1.2 - u * 0.4), c: [0xffffff, 0xd8ecc0][k % 2] }); }
  }
  return K.foliage(items, { center: [at[0], at[1], at[2]], radius: 0.35 * size, color: 0x3f7a34, seed, parent });
}
// A messenger owl, STAND-IN until the Dusk Owl's model exists: body, head, two wings that beat, a message tube on
// its leg. Fly with update(t, { flap 0..1 }).
export function standInOwl() {
  const g = new THREE.Group(), feath = M.fur({ color: 0x8a7a64 }), pale = M.fur({ color: 0xd8ccb4 });
  K.mesh(K.loft([{ p: [0, 0, -0.1], r: 0.02 }, { p: [0, 0.01, -0.05], rx: 0.06, ry: 0.07 }, { p: [0, 0.02, 0.03], rx: 0.07, ry: 0.075 }, { p: [0, 0.03, 0.08], rx: 0.05, ry: 0.06 }], { seg: 10 }), feath, { parent: g });
  K.mesh(K.ball(0.055, 12, 8), feath, { pos: [0, 0.06, 0.1], parent: g });
  K.mesh(K.ball(0.04, 10, 6).scale(1, 0.9, 0.4), pale, { pos: [0, 0.06, 0.135], parent: g });
  for (const sd of [-1, 1]) K.mesh(K.ball(0.01, 6, 4), K.lampMat(0xffc040, 1.2, 2.5), { pos: [sd * 0.018, 0.07, 0.15], parent: g });
  K.mesh(K.cyl(0.008, 0.008, 0.04, 6), M.brass(), { pos: [0.02, -0.05, 0.02], rot: [Math.PI / 2, 0, 0], parent: g });
  const wings = [-1, 1].map((sd) => { const w = K.pivot(g, [sd * 0.05, 0.03, 0.02]); const geo = new THREE.PlaneGeometry(0.28, 0.13, 4, 1); geo.translate(sd * 0.14, 0, -0.02); geo.rotateX(-Math.PI / 2);
    K.mesh(geo, M.fur({ color: 0x7a6a54, side: THREE.DoubleSide }), { parent: w }); return w; });
  return { root: g, update(t, st = {}) { const f = st.flap === undefined ? 1 : st.flap, a = Math.sin(t * 11) * 0.8 * f + (1 - f) * -1.3; wings[0].rotation.z = -a; wings[1].rotation.z = a; } };
}
// a stump table: a sawn round of a great trunk, a basket and seed jars on it
export function stumpTable() {
  const g = new THREE.Group();
  K.mesh(K.lathe([[0, 0], [0.42, 0], [0.36, 0.05], [0.33, 0.24], [0.34, 0.3], [0, 0.3]], 20), M.bark({ rep: [3, 1] }), { parent: g });
  const rings = document.createElement('canvas'); rings.width = rings.height = 128; const x = rings.getContext('2d');
  for (let r = 64; r > 0; r -= 3) { x.fillStyle = r % 6 ? '#b08a5c' : '#8a683e'; x.beginPath(); x.arc(64 + Math.sin(r) * 2, 64, r, 0, TAU); x.fill(); }
  const tx = new THREE.CanvasTexture(rings); tx.colorSpace = THREE.SRGBColorSpace;
  K.mesh(new THREE.CircleGeometry(0.34, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.9 }), { pos: [0, 0.302, 0], parent: g });
  const basket = K.lathe([[0, 0], [0.1, 0], [0.13, 0.08], [0.12, 0.09]], 14);
  K.mesh(basket, M.wood({ color: 0x9a7a4c, rep: [6, 1] }), { pos: [0.12, 0.3, 0.05], parent: g });
  for (let i = 0; i < 3; i++) K.mesh(K.lathe([[0, 0], [0.03, 0], [0.035, 0.05], [0.02, 0.07], [0.022, 0.08], [0, 0.08]], 10), new THREE.MeshStandardMaterial({ color: [0x8ab0a0, 0xa09070, 0x9fb6c8][i], roughness: 0.15, transparent: true, opacity: 0.8 }), { pos: [-0.15 + i * 0.07, 0.3, -0.12], parent: g });
  return g;
}
// a pile of cut wood (the Concord's: the forest it cleared), logs stacked between stakes
export function woodpile(w = 1.6, rows = 4) {
  const g = new THREE.Group(), bark = M.bark({ rep: [1, 2] }), endM = M.wood({ color: 0xb08a5c });
  for (let r = 0; r < rows; r++) for (let i = 0; i < 7 - r; i++) {
    const x = -w / 2 + 0.11 + i * 0.2 + r * 0.1 + (K.hash(i, r) - 0.5) * 0.02, y = 0.09 + r * 0.16;
    K.mesh(K.cyl(0.085, 0.085, 0.9, 9), bark, { pos: [x, y, 0], rot: [Math.PI / 2, 0, 0], parent: g });
    for (const z of [-0.451, 0.451]) K.mesh(new THREE.CircleGeometry(0.083, 9), endM, { pos: [x, y, z], rot: [0, z > 0 ? 0 : Math.PI, 0], parent: g });
  }
  return g;
}
