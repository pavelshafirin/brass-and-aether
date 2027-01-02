// The Thornspitter (Verdant Court ground defence, size 2): a rooted thorn-cannon plant. A rosette of eight great
// waxy leaves with thorn-toothed edges lies low round a briar stalk twisted from three hooked canes; on top, an
// armoured seed-pod in plates like a pine cone's scales sits in leafy sepals, its gullet a flared, rolled trumpet with
// a ring of thorn teeth (a pitcher plant's mouth) pointing along the aim. Like the sandbox tree's bursting pods, it
// builds pressure and spits a volley of thorns, reloading continuously. The leaves' rims and midribs, the plates'
// edges and the sap veins are the owner's colour; two team banners hang on thorn posts at the front; spent thorns
// litter the ground round it.
//
// Aim: the head turns on the aim channel, the upper stalk bends a third of the way with it. Clips: idle (the
// leaves stir, the head sways and sniffs in a slow arc), attack (cd 0.8; phase 0 is the shot: the gullet spits, the
// head recoils, the pod shrinks; it swells again over the last fifth before the next shot), build (phase = progress:
// 0-50% the shared growth cocoon; then the rosette unfolds, the canes twist up, the head swells and the gullet opens,
// the banners last). Damage by health: 80% the leaves brown and tatter; 60% the pod's plates split, bleeding sap;
// 40% a leaf breaks and droops, the stalk splits; 20% embers in the split cane, litter, smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'thornspitter_v1', name: 'Thornspitter (first design, rejected; not loaded)', kind: 'building', faction: 'court', class: 'building-small', size: 2,
  radius: 0.85, height: 1.5,
  clips: {
    idle: { dur: 6, loop: true, fps: 8 },
    attack: { dur: 0.8, loop: true, fps: 30 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  aim: [{ bone: 'neck', share: 0.3 }, { bone: 'head', share: 0.7 }],
  variants: [D('d20', 0.2), D('d40', 0.4), D('d60', 0.6), D('d80', 0.8)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth } = C;
const NL = 8, LEN = 0.62, NECK = 0.6, HEAD = 0.96, HS = 1.5;
// the leaf's rise along its length t (0..1): low and arching, its tip back near the ground
// each leaf's yaw round the stalk; its rise is about its own x axis, after the yaw (Euler order YXZ)
const leafYaw = (i) => (i + 0.5) / NL * TAU;
const leafY = (t) => 0.22 * Math.sin(t * PI * 0.9) * (1 - t * 0.3);

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), n3 = C.noise3(51);
  // ---- bones
  K.bone('yard'); K.bone('ylights');
  for (let i = 0; i < NL; i++) { const a = leafYaw(i); K.bone('leaf' + i, { pos: [Math.sin(a) * 0.17, 0.04, Math.cos(a) * 0.17], rot: [0, a, 0] }); }
  K.bone('stalk'); K.bone('neck', { parent: 'stalk', pos: [0, NECK, 0] });
  K.bone('head', { parent: 'neck', pos: [0, HEAD - NECK, 0] });
  K.bone('pod', { parent: 'head', pos: [0, 0.1 * HS, 0.02 * HS] });
  K.bone('gullet', { parent: 'pod', pos: [0, 0, 0.18 * HS] });
  K.bone('banners');

  C.yard(K, { bone: 'yard', lightsBone: 'ylights', size: 1.7, lights: L(6, 3, 2), door: [0, 0.7], seed: 61, lod });
  const growth = C.growthCocoon(K, { w: 1.3, d: 1.3, h: 0.7, roots: L(8, 5, 0), seed: 63, lod: Math.min(2, lod + 1) }).growth;

  // ---- the rosette: eight waxy leaves, toothed with thorns, arching up and out, their rims and midribs dyed
  const waxy = K.M.custom({ name: 'thorn.leaf', color: 0xffffff, rough: 0.42, side: 'double', layer: 'rough', bump: 0.5, sheen: 0.1 });
  const dark = C.col(K, 0x2e4a26), mid = C.col(K, 0x456a32), brown = C.col(K, 0x6a5228);
  const leafGeo = (k, tatter) => {
    const nu = L(11, 5, 3), nv = L(3, 2, 1), pos = [], idx = [], uv = [], teeth = L(7, 4, 0);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const t = i / nu, v = j / nv - 0.5, wd = 0.16 * Math.sin(Math.min(1, t * 1.15) * PI) * (1 - t * 0.3) + 0.006;
      // the edge toothed: a zigzag of the width at the rim (geometry at LOD 0, by the vertices at LOD 1)
      const tooth = Math.abs(v) > 0.45 && teeth ? 1 + 0.18 * Math.max(0, Math.sin(t * teeth * PI * 2)) : 1, x = v * 2 * wd * tooth;
      const y = leafY(t) + Math.abs(v) * 0.05 - (tatter ? 0.06 * t * t : 0), z = t * LEN;
      pos.push(x, y, z); uv.push(v + 0.5, t);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (tatter && C.hash(i * 5 + j, k) < 0.22 && i > 2) continue; const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    C.paintVC(K, g, (x, y, z) => { const f = C.fbm3(n3, x * 8, y * 8, z * 8, 2); const c = C.mixc(dark, mid, f + Math.abs(x) * 2); return tatter ? C.mixc(c, brown, 0.6 + f * 0.3) : c; });
    return g;
  };
  // the dyed rim and midrib: strips along the leaf's edges and its spine
  const rimGeo = () => {
    const nu = L(11, 5, 3), side = [], spine = [];
    for (let i = 0; i <= nu; i++) { const t = i / nu, wd = 0.16 * Math.sin(Math.min(1, t * 1.15) * PI) * (1 - t * 0.3) + 0.006, y = leafY(t); side.push([wd, y + 0.026, t * LEN]); spine.push([0, y + 0.006, t * LEN]); }
    const B = new C.Batch(K), dye = M.dye('cloth', [1, 4], 0.9);
    for (const s of [-1, 1]) B.add(C.strip(K, side.map((p) => [p[0] * s, p[1], p[2]]), 0.012, { side: [1, 0, 0], steps: nu, cols: 1 }), dye, { color: C.col(K, 0xffffff) });
    B.add(C.strip(K, spine, (t) => 0.012 * (1 - t * 0.7), { side: [1, 0, 0], steps: nu, cols: 1 }), dye, { color: C.col(K, 0xffffff) });
    return B;
  };
  for (let i = 0; i < NL; i++) {
    // the leaves wither in turn: every other one at 80% health, the rest at 40%; the fourth falls flat at 40%
    const b = 'leaf' + i, broken = i === 3, at = broken || i % 2 ? 'd60' : 'd20';
    K.mesh(leafGeo(i, false), waxy, { bone: b, label: 'leaves', unless: lod < 2 || broken ? at : undefined });
    if (lod < 2 && !broken) K.mesh(leafGeo(i, true), waxy, { bone: b, label: 'leaves', variant: at });
    if (broken) K.mesh(leafGeo(i, true).applyMatrix4(new T.Matrix4().makeScale(1, 0.3, 1.05)), waxy, { bone: b, label: 'leaves', variant: 'd60' });
    if (lod < 2) rimGeo().flush({ bone: b, label: 'leaves', unless: at });
  }
  // ---- the stalk: three hooked canes twisted together, the upper third on the neck; sap veins glow between them
  {
    const cane = C.col(K, 0x5a5a30), SB = new C.Batch(K), NB = new C.Batch(K), thorn = C.col(K, 0xd8c8a0);
    for (let c = 0; c < 3; c++) {
      const lower = [], upper = [];
      for (let k = 0; k <= 10; k++) { const y = k / 10 * HEAD, a = c / 3 * TAU + y * 3.2, r = 0.075 * (1 - y / HEAD * 0.3) + (y < 0.16 ? (0.16 - y) * 0.5 : 0); const p = [Math.sin(a) * r, Math.max(0.06, y), Math.cos(a) * r]; if (y <= NECK + 0.01) lower.push(p); if (y >= NECK - 0.13) upper.push([p[0], p[1] - NECK, p[2]]); }
      SB.add(C.sweep(K, lower, (t) => lerp(0.07, 0.05, t), { seg: L(7, 5, 3), steps: L(10, 5, 3), rough: L(0.1, 0, 0), noise: c }), M.bark('yew', [1, 3]), { color: cane.clone().multiplyScalar(0.85 + c * 0.1) });
      NB.add(C.sweep(K, upper, (t) => lerp(0.05, 0.045, t), { seg: L(7, 5, 3), steps: L(5, 3, 2), noise: c + 3 }), M.bark('yew', [1, 3]), { color: cane.clone().multiplyScalar(0.85 + c * 0.1) });
    }
    // hooked thorns on the canes
    if (lod < 2) for (let k = 0; k < L(18, 8); k++) { const y = 0.12 + k / L(18, 8) * (HEAD - 0.2), a = k * 2.1, r = 0.115 * (1 - y / HEAD * 0.3); (y < NECK ? SB : NB).add(new T.ConeGeometry(0.01, 0.06, 4).translate(0, 0.03, 0), M.bone(), { pos: [Math.sin(a) * r, y - (y < NECK ? 0 : NECK), Math.cos(a) * r], rot: [Math.cos(a) * 1.3, 0, -Math.sin(a) * 1.3 - 0.3], color: thorn }); }
    // the root bulb the canes rise from: a swollen, knuckled gourd half in the ground, with root flares
    { const bg = new T.SphereGeometry(1, L(14, 9, 6), L(10, 6, 4)), P = bg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.12 * Math.sin(Math.atan2(x, z) * 5) * (1 - y * y) + (C.fbm3(n3, x * 3, y * 3, z * 3, 2) - 0.5) * 0.2; P.setXYZ(i, x * k * 0.24, Math.max(-0.1, y) * 0.2 + 0.1, z * k * 0.24); } bg.computeVertexNormals();
      SB.add(bg, M.bark('yew', [2, 1]), { color: (x, y) => C.mixc(C.col(K, 0x3a3a1e), cane, smooth(y * 4)) }); }
    for (let k = 0; k < L(6, 4, 3); k++) { const a = (k + 0.3) / L(6, 4, 3) * TAU, c = Math.cos(a), sn = Math.sin(a); SB.add(C.sweep(K, [[sn * 0.16, 0.12, c * 0.16], [sn * 0.3, 0.06, c * 0.3], [sn * 0.42, 0.01, c * 0.42]], (t) => lerp(0.045, 0.012, t), { seg: L(6, 4, 3), steps: L(4, 3, 2) }), M.bark('yew', [1, 2]), { color: C.col(K, 0x3a3a1e) }); }
    SB.flush({ bone: 'stalk', label: 'stalk' }); NB.flush({ bone: 'neck', label: 'stalk' });
    // the sap veins: glowing seams between the canes (in the owner's colour by their lights)
    if (lod < 2) { const VB = new C.Batch(K); for (let c = 0; c < 3; c++) { const pts = []; for (let k = 0; k <= 8; k++) { const y = 0.1 + k / 8 * (NECK - 0.2), a = (c + 0.5) / 3 * TAU + y * 3.2, r = 0.075 * (1 - y / HEAD * 0.3); pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); } VB.add(C.sweep(K, pts, 0.008, { seg: 3, steps: 12 }), M.glow(0xffe8b0, 0.3, 1.6, { color: 0x6a5030 }), {}); } VB.flush({ bone: 'stalk', label: 'veins' }); }
    for (const y of [0.35, 0.65]) K.light({ bone: 'stalk', pos: [0, y, 0.06], color: 0xffe0b0, team: 0.85, size: 0.22, day: 0.05, night: 0.5 });
    if (lod < 2) C.sapSplit(K, { bone: 'stalk', pos: [0, 0.4, 0.07], length: 0.18, width: 0.03, seed: 64, lod: lod + 1, bit: 'd40' });
    if (lod < 2) C.embers(K, { bone: 'stalk', pos: [0, 0.35, 0.07], count: L(4, 2, 0), seed: 65, bit: 'd80' });
  }
  // ---- the head: sepals, the armoured pod (plates like a cone's scales, their edges dyed), the gullet
  {
    const HB = new C.Batch(K), sep = C.col(K, 0x456a32), HM = new T.Matrix4().makeScale(HS, HS, HS);
    for (let k = 0; k < L(6, 5, 3); k++) { const a = k / L(6, 5, 3) * TAU; HB.add(C.strip(K, [[0, 0, 0], [Math.sin(a) * 0.1, 0.06, Math.cos(a) * 0.1], [Math.sin(a) * 0.17, 0.12, Math.cos(a) * 0.17]], (t) => 0.05 * Math.sin((0.1 + t * 0.9) * PI), { side: [Math.cos(a), 0, -Math.sin(a)], steps: L(3, 2, 1), cols: 1 }), waxy, { color: sep }); }
    HB.flush({ bone: 'head', label: 'head', m: HM });
    // the pod: an egg along +z, its plates in rows
    const PB = new C.Batch(K), plateM = M.dye('shingle', [1, 1], 0.45), bark = C.col(K, 0x6a4a2a);
    const egg = (t) => 0.15 * Math.sin(Math.min(1, 0.08 + t * 0.95) * PI) * (1 - t * 0.15);
    PB.add(new T.SphereGeometry(1, L(14, 9, 6), L(10, 7, 4)).scale(0.14, 0.13, 0.22), M.bark('yew', [2, 2]), { color: C.col(K, 0x3a2a1a) });
    const rows = L(7, 0, 0);
    for (let r = 0; r < rows; r++) { const t = (r + 0.5) / rows, z = lerp(-0.2, 0.15, t), rr = egg(t) * 1.02, n = Math.max(5, Math.round(rr * 60)); for (let k = 0; k < n; k++) { const a = (k + (r % 2) * 0.5) / n * TAU; PB.add(new T.SphereGeometry(1, 5, 3, 0, TAU, 0, PI / 2).scale(0.035, 0.012, 0.045), plateM, { pos: [Math.sin(a) * rr * 0.93, Math.cos(a) * rr * 0.86, z], rot: [PI / 2 - 0.35, 0, -a], color: C.col(K, 0xffffff).lerp(bark, 0.4) }); } }
    if (lod > 0) PB.add(new T.SphereGeometry(1, L(0, 10, 6), L(0, 8, 4)).scale(0.148, 0.138, 0.225), plateM, { color: C.col(K, 0xffffff).lerp(C.col(K, 0x3a2a1a), 0.8) });
    PB.flush({ bone: 'pod', label: 'pod', m: HM });
    if (lod < 2) for (const s of [-1, 1]) C.sapSplit(K, { bone: 'pod', pos: [s * 0.135 * HS, 0.02 * HS, -0.02 * HS], rot: [0, s * PI / 2, 0], length: 0.2, width: 0.035, seed: 66 + s, lod: lod + 1, bit: 'd60' });
    // the gullet: a flared trumpet with a rolled rim and a ring of thorn teeth; dark red within
    const GB = new C.Batch(K), prof = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; prof.push(new T.Vector2(0.06 + 0.07 * Math.pow(t, 2.2), t * 0.16)); }
    const tr = new T.LatheGeometry(prof, L(16, 10, 6)).rotateX(PI / 2);
    GB.add(tr, M.bark('yew', [2, 1]), { color: (x, y, z) => C.mixc(C.col(K, 0x5a6a30), C.col(K, 0x7a2a20), smooth(z / 0.16)) });
    GB.add(new T.LatheGeometry(prof.map((p) => new T.Vector2(p.x - 0.008, p.y)), L(16, 10, 6)).rotateX(PI / 2).scale(-1, 1, 1), M.glow(0xc03020, 0.08, 0.22, { color: 0x6a1812, rough: 0.95 }), {});
    GB.add(new T.TorusGeometry(0.13, 0.016, L(5, 4, 3), L(16, 10, 6)), M.bark('yew', [2, 1]), { pos: [0, 0, 0.16], color: C.col(K, 0x7a3a28) });
    if (lod < 2) for (let k = 0; k < L(12, 8); k++) { const a = k / L(12, 8) * TAU; GB.add(new T.ConeGeometry(0.012, 0.05, 4).translate(0, 0.025, 0), M.bone(), { pos: [Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.165], rot: [0, 0, -a + PI], color: C.col(K, 0xe0d0b0) }); }
    GB.flush({ bone: 'gullet', label: 'gullet', m: HM });
    K.light({ bone: 'gullet', pos: [0, 0, 0.12 * HS], color: 0xff6a40, size: 0.4, day: 0.4, night: 1.0, when: 'shot' });
    K.emit('muzzle', { bone: 'gullet', pos: [0, 0, 0.2 * HS], dir: [0, 0, 1], when: 'shot', size: [0.18, 0.06], color: 0xd8e0a0 });
    K.socket('muzzle', { bone: 'gullet', pos: [0, 0, 0.2 * HS] });
  }
  // ---- banners on two thorn posts at the front, spent thorns on the ground
  const cloths = [];
  {
    const BB = new C.Batch(K);
    for (const s of [-1, 1]) {
      const x = s * 0.58, z = 0.56;
      BB.add(new T.CylinderGeometry(0.018, 0.024, 0.7, L(6, 5, 4)).translate(0, 0.35, 0), M.bark('yew', [1, 3]), { pos: [x, 0, z], color: C.col(K, 0x5a5a30) });
      if (lod < 2) for (let k = 0; k < 4; k++) BB.add(new T.ConeGeometry(0.008, 0.04, 4).translate(0, 0.02, 0), M.bone(), { pos: [x + Math.sin(k * 2) * 0.02, 0.15 + k * 0.12, z + Math.cos(k * 2) * 0.02], rot: [Math.cos(k * 2) * 1.2, 0, -Math.sin(k * 2) * 1.2], color: C.col(K, 0xd8c8a0) });
      cloths.push(C.banner(K, { bone: 'banners', pos: [x, 0.68, z + 0.02], w: 0.18, h: 0.34, seed: 70 + s, lod: Math.min(2, lod + 1), unless: 'd20' }).cloth);
      cloths.push(C.tornCloth(K, { bone: 'banners', pos: [x, 0.62, z + 0.02], w: 0.16, h: 0.22, strips: 3, seed: 72 + s, lod, bit: 'd20' }).cloth);
    }
    if (lod < 2) for (let k = 0; k < L(14, 6); k++) { const a = C.hash(k, 3) * TAU, d = 0.35 + C.hash(k, 4) * 0.4; BB.add(new T.ConeGeometry(0.008, 0.07, 4).rotateZ(PI / 2), M.bone(), { pos: [Math.sin(a) * d, 0.008, Math.cos(a) * d], rot: [0, C.hash(k, 5) * TAU, 0], color: C.col(K, 0xd8c8a0) }); }
    BB.flush({ bone: 'banners', label: 'banners and thorns' });
  }
  C.litter(K, { bone: 'yard', pos: [0, 0, 0], r: 0.7, count: 6, seed: 74, lod, bit: 'd80' });
  K.emit('smoke', { bone: 'stalk', pos: [0, 0.4, 0.07], rate: { idle: 1.5 }, life: 2.5, speed: 0.22, spread: 0.2, size: [0.08, 0.35], color: 0x3a3530, alpha: 0.4, when: 'damaged' });
  return { data: { growth, cloths } };
}

// ---------------------------------------------------------------- the motion
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = phase, s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, Math.min(1, k * 2));
    B.yard.scale.set(s(0, 0.2), 1, s(0, 0.2));
    const sink = smooth((k - 0.5) / 0.2), cb = B[d.growth.cocoon];
    cb.scale.set(1 + sink * 0.2, Math.max(tiny, (1 - sink) * cb.scale.y), 1 + sink * 0.2); cb.position.y -= sink * 0.12;
    if (k >= 0.7) { cb.scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(Math.max(tiny, 1 - smooth((k - 0.7) / 0.1))); }
    // the rosette unfolds from upright, the canes twist up, the head swells, the gullet opens
    for (let i = 0; i < NL; i++) { const t = smooth((k - 0.52 - i * 0.008) / 0.14); B['leaf' + i].scale.setScalar(Math.max(tiny, 0.3 + 0.7 * t)); B['leaf' + i].rotation.set(-1.2 * (1 - t), leafYaw(i), 0, 'YXZ'); }
    const st = smooth((k - 0.6) / 0.16); B.stalk.scale.set(Math.max(tiny, 0.5 + 0.5 * st), Math.max(tiny, st), Math.max(tiny, 0.5 + 0.5 * st)); B.stalk.rotation.y = -2 * (1 - st);
    B.head.scale.setScalar(s(0.74, 0.86)); B.gullet.scale.setScalar(s(0.84, 0.92));
    B.banners.scale.setScalar(s(0.9, 0.98)); B.ylights.scale.setScalar(s(0.93, 1));
    if (k < 0.6) B.stalk.position.y = -3;
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  for (let i = 0; i < NL; i++) B['leaf' + i].rotation.set(0.03 * Math.sin(w * 2 + i * 1.3), leafYaw(i), 0, 'YXZ');
  for (const c of d.cloths) C.clothPose(P, c, phase, 0.5);
  if (clip === 'attack') {
    // the shot at phase 0: the head recoils and the pod shrinks; it swells again before the next shot
    const rec = Math.exp(-phase * 14);
    B.head.position.z = -0.05 * rec; B.head.rotation.x = -0.08 * rec;
    const sw = phase > 0.8 ? smooth((phase - 0.8) / 0.2) : 0;
    B.pod.scale.set(1 + 0.1 * sw - 0.08 * rec, 1 + 0.1 * sw - 0.08 * rec, 1 + 0.06 * sw);
    B.gullet.scale.setScalar(1 + 0.15 * rec);
    return;
  }
  // idle: the head sways and sniffs in a slow arc
  B.head.rotation.y = 0.35 * Math.sin(w); B.head.rotation.x = 0.06 * Math.sin(w * 3);
  B.pod.scale.setScalar(1 + 0.02 * Math.sin(w * 4));
}
