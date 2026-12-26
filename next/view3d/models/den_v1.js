// The Primal Den (Verdant Court beast tech, size 3): the alpha's lair, the only Court building of bone. The skull of a
// colossal horned beast lies at the front, its lower jaw sunk open on the ground and the upper jaw raised over it, so
// the jaws are the door (0.6 wide, 0.55 high); its horns sweep up and forward to 1.5, its brow is painted with the
// owner's war paint and its sockets burn dimly. Behind it six of the beast's ribs, sunk into the ground and lashed at
// the crown to a ridge-bone, are the frame of a lodge of hides: panels stitched with sinew and laced over the ribs,
// every other panel dyed in the owner's colour, smoke-blackened round the vent at the top. A mossy crag stands at its
// back left. Round the yard: bones on the trampled ground, a drying frame with a stretched painted hide, a claw-scored
// post hung with teeth on cords, a stone fire ring with a smouldering fire.
//
// Clips: idle (smoke from the vent and the fire, the eyes breathing dimly, the drying hide stirring), work
// (researching: the sockets flare), build (phase = progress: 0-50% the shared growth cocoon; then the crag heaves up,
// the skull rises out of the earth as if unearthed, the ribs push up and curve over, the hides lace on, then the
// yard's bones, the frame and the post, the fire, the standing lights last).
// Damage by health: 80% hides tear and flap; 60% a rib cracks and leans; 40% the left horn snaps off; 20% the fire
// spreads to embers in the hides, litter, smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'den_v1', name: 'Primal Den (first design, rejected; not loaded)', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.35, height: 1.9,
  clips: {
    idle: { dur: 6, loop: true, fps: 8 },
    work: { dur: 2, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d40', 0.4), D('d60', 0.6), D('d80', 0.8)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
// the lodge: six ribs along z, each a pointed arch of half width W and height H
const RZ = [0.22, -0.05, -0.32, -0.59, -0.86, -1.1], RH = [1.82, 1.86, 1.78, 1.66, 1.5, 1.32], W = 0.7, BACK = -1.2;
const ribPt = (k, u, inset = 0) => { const h = RH[k] - inset, w = W - inset, a = u * PI; return [-Math.cos(a) * w * (1 - 0.12 * Math.sin(a)), h * Math.pow(Math.sin(a), 0.75), RZ[k]]; };
const JAW = { w: 0.3, h: 0.55 };                                   // the door: half width, height under the upper jaw

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(41), n3 = C.noise3(43);
  const boneM = K.M.custom({ name: 'den.bone', color: 0xffffff, rough: 0.6, layer: 'rough', bump: 0.8, grime: 0.6, ao: 0.8 });
  const boneC = C.col(K, 0xcfc09a), boneD = C.col(K, 0x9a8a66), lichen = C.col(K, 0x8a9a5a);
  const boneCol = (x, y, z, nx, ny) => { const f = C.fbm3(n3, x * 7, y * 7, z * 7, 3); return C.mixc(C.mixc(boneD, boneC, f * 1.3), lichen, smooth((f - 0.62) * 6) * 0.6 * smooth(-ny * 2 + 0.6)); };
  // ---- bones
  K.bone('yard'); K.bone('ylights');
  K.bone('crag', { pos: [-0.78, 0, -0.78] });
  K.bone('skull');
  K.bone('hornL', { parent: 'skull', pos: [-0.38, 0.9, 0.3] }); K.bone('hornR', { parent: 'skull', pos: [0.38, 0.9, 0.3] });
  for (let k = 0; k < 6; k++) K.bone('rib' + k, { pos: [0, 0, RZ[k]] });
  K.bone('hides'); K.bone('props'); K.bone('drying', { parent: 'props', pos: [0.88, 0, 0.62], rot: [0, -0.5, 0] }); K.bone('fire', { pos: [0.68, 0, 0.94] });

  C.yard(K, { bone: 'yard', lightsBone: 'ylights', size: 2.7, lights: L(8, 6, 4), door: [0, 1.2], seed: 45, lod });
  const growth = C.growthCocoon(K, { w: 2.2, d: 2.2, h: 1.1, roots: L(10, 6, 0), seed: 47, lod: Math.min(2, lod + 1) }).growth;

  // ---- the skull: the upper jaw raised over the door, the cranium above it on cheek-arches that reach the ground,
  // the lower jaw lying open on the ground; teeth, sockets, war paint on the brow
  {
    const SB = new C.Batch(K);
    // the upper jaw and snout: a heavy muzzle from the cranium forward to the nose, flat below (the palate), a
    // nasal ridge along its top, the nostril pits near its end
    const snout = []; for (let i = 0; i <= 7; i++) { const t = i / 7, z = lerp(0.38, 1.08, t); snout.push({ p: [0, lerp(0.72, 0.66, t) + 0.05 * Math.sin(t * PI * 0.8), z], rx: lerp(0.34, 0.16, Math.pow(t, 0.9)), ry: lerp(0.2, 0.1, t) * (t > 0.92 ? 0.8 : 1) }); }
    { const g = C.skinGeo(K, snout, { seg: L(16, 10, 6), steps: L(14, 7, 3) }), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), floor = lerp(0.58, 0.6, (z - 0.38) / 0.7); if (y < floor) P.setY(i, floor - (floor - y) * 0.15); if (y > floor + 0.05) P.setY(i, y + 0.035 * Math.exp(-(P.getX(i) ** 2) / 0.004)); } g.computeVertexNormals(); SB.add(g, boneM, { color: boneCol }); }
    for (const sd of [-1, 1]) SB.add(new T.SphereGeometry(0.04, L(8, 6, 4), L(6, 4, 3)), M.glow(0x000000, 0, 0, { color: 0x1a120c, rough: 1 }), { pos: [sd * 0.06, 0.73, 1.03], scale: [1, 0.6, 1] });
    // the cranium: a broad dome behind the brow, raised over the door, with the brow ridge over the sockets
    const cr = new T.SphereGeometry(1, L(20, 12, 7), L(14, 8, 5)); cr.scale(0.46, 0.3, 0.42).translate(0, 0.8, 0.22);
    { const P = cr.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setY(i, Math.max(0.58, y) + (C.fbm3(n3, x * 6, y * 6, z * 6, 2) - 0.5) * 0.03); } cr.computeVertexNormals(); }
    SB.add(cr, boneM, { color: boneCol });
    for (const sd of [-1, 1]) SB.add(C.sweep(K, [[sd * 0.06, 0.92, 0.5], [sd * 0.22, 0.9, 0.56], [sd * 0.36, 0.84, 0.48]], 0.045, { seg: L(6, 5, 4), steps: L(5, 3, 2), flat: 0.4 }), boneM, { color: boneCol });
    // the cheek-arches: from the cranium's sides down to the ground (the jaw's hinge), the door's posts
    for (const sd of [-1, 1]) SB.add(C.sweep(K, [[sd * 0.36, 0.7, 0.34], [sd * 0.42, 0.42, 0.3], [sd * 0.38, 0.16, 0.26], [sd * 0.36, 0.04, 0.24]], (t) => lerp(0.08, 0.11, t), { seg: L(8, 6, 4), steps: L(6, 4, 2), flat: 0.3 }), boneM, { color: boneCol });
    // the lower jaw: two mandibles lying open on the ground under the muzzle, joined at the chin
    for (const sd of [-1, 1]) SB.add(C.sweep(K, [[sd * 0.36, 0.08, 0.28], [sd * 0.34, 0.07, 0.6], [sd * 0.24, 0.07, 0.9], [sd * 0.08, 0.08, 1.06]], (t) => lerp(0.075, 0.055, t), { seg: L(8, 5, 4), steps: L(8, 4, 2), flat: 0.4 }), boneM, { color: boneCol });
    SB.add(C.sweep(K, [[-0.1, 0.08, 1.05], [0, 0.07, 1.1], [0.1, 0.08, 1.05]], 0.055, { seg: L(6, 4, 3), steps: 2 }), boneM, { color: boneCol });
    // teeth: down from the upper jaw's edge, up from the mandibles (fangs at the front)
    if (lod < 2) {
      const nt = L(9, 5, 0);
      for (const s of [-1, 1]) for (let i = 0; i < nt; i++) {
        const t = i / (nt - 1), z = lerp(0.5, 1.02, t), xr = lerp(0.32, 0.15, Math.pow(t, 0.8)), fang = i === nt - 2, len = fang ? 0.13 : 0.05 + C.hash(i, s + 3) * 0.03;
        SB.add(new T.ConeGeometry(fang ? 0.022 : 0.014, len, L(5, 4, 3)).rotateX(PI).translate(0, -len / 2, 0), boneM, { pos: [s * xr * 0.92, 0.6, z], color: boneC });
        if (i % 2 === 0) SB.add(new T.ConeGeometry(0.014, len * 0.8, L(5, 4, 3)).translate(0, len * 0.4, 0), boneM, { pos: [s * lerp(0.33, 0.12, t), 0.12, lerp(0.4, 1.0, t)], color: boneC });
      }
    }
    // the sockets: dark hollows with an ember deep in each
    for (const s of [-1, 1]) SB.add(new T.SphereGeometry(0.075, L(10, 6, 5), L(8, 5, 4)), M.glow(0xff7a30, 0.05, 0.6, { color: 0x140c08, rough: 1 }), { pos: [s * 0.22, 0.8, 0.54], scale: [1, 0.8, 0.6] });
    // sutures (LOD 0): fine dark seams over the cranium
    if (lod === 0) for (const z0 of [0.1, 0.32]) { const pts = []; for (let k = 0; k <= 8; k++) { const x = lerp(-0.36, 0.36, k / 8); pts.push([x, 0.76 + 0.24 * Math.sqrt(Math.max(0, 1 - (x / 0.44) ** 2)) + 0.004, z0 + Math.sin(k * 2.3) * 0.02]); } SB.add(C.sweep(K, pts, 0.004, { seg: 3, steps: 16 }), boneM, { color: C.col(K, 0x5a4a3a) }); }
    SB.flush({ bone: 'skull', label: 'skull' });
    // the war paint: a broad band of the owner's colour across the brow and down between the sockets
    const pts = []; for (let k = 0; k <= 8; k++) { const x = lerp(-0.42, 0.42, k / 8), q = Math.sqrt(Math.max(0, 1 - (x / 0.46) ** 2)); pts.push([x, 0.86 + 0.2 * q, 0.32 + 0.3 * q]); }
    const PB = new C.Batch(K);
    PB.add(C.strip(K, pts, 0.05, { side: [0, 0.5, -1], steps: L(16, 8, 4), cols: 1 }), M.dye('hide', [1, 1], 0.95), { color: C.col(K, 0xffffff) });
    PB.add(C.strip(K, [[0, 0.96, 0.56], [0, 0.84, 0.66], [0, 0.8, 0.8]], (t) => 0.06 * (1 - t * 0.5), { side: [1, 0, 0], steps: L(4, 2, 1), cols: 1 }), M.dye('hide', [1, 1], 0.95), { color: C.col(K, 0xffffff) });
    PB.flush({ bone: 'skull', label: 'war paint' });
    // the eyes: a dim ember always, flaring while it researches
    for (const s of [-1, 1]) { K.light({ bone: 'skull', pos: [s * 0.22, 0.8, 0.58], color: 0xff7a30, size: 0.25, day: 0.15, night: 0.6, flicker: 0.2 }); K.light({ bone: 'skull', pos: [s * 0.22, 0.8, 0.6], color: 0xffa040, size: 0.55, day: 0.6, night: 1.2, flicker: 0.25, when: 'work' }); }
    // the horns: sweeping out, up and forward, ringed; the left one snaps off at 40% health
    for (const [s, b] of [[-1, 'hornL'], [1, 'hornR']]) {
      const path = [[0, 0, 0], [s * 0.3, 0.12, -0.05], [s * 0.5, 0.4, 0.06], [s * 0.42, 0.64, 0.32]], r = (t) => lerp(0.1, 0.012, Math.pow(t, 0.9));
      const HB = new C.Batch(K);
      HB.add(C.sweep(K, path, r, { seg: L(10, 7, 5), steps: L(14, 7, 4) }), boneM, { color: (x, y, z) => C.mixc(C.col(K, 0x4a3e30), C.col(K, 0xd8c8a0), smooth(y * 2)) });
      if (lod === 0) for (let k = 1; k < 7; k++) { const t = k / 9, i = Math.floor(t * 3), f = t * 3 - i, a = path[i], bb = path[i + 1], p = [lerp(a[0], bb[0], f), lerp(a[1], bb[1], f), lerp(a[2], bb[2], f)]; HB.add(new T.TorusGeometry(r(t) * 1.02, 0.006, 3, 10), boneM, { pos: p, rot: [PI / 2 + 0.6, 0, s * 0.6], color: C.col(K, 0x6a5a48) }); }
      if (s < 0) {
        HB.flush({ bone: b, label: 'horns', unless: 'd60' });
        // the snapped stump and the fallen horn lying by the skull
        const SB2 = new C.Batch(K); SB2.add(C.sweep(K, path.slice(0, 2).concat([[s * 0.38, 0.24, -0.02]]), r, { seg: L(10, 7, 5), steps: L(6, 3, 2) }), boneM, { color: C.col(K, 0x8a7a60) }); SB2.flush({ bone: b, label: 'horns', bit: 'd60' });
        if (lod < 2) { const FB = new C.Batch(K); FB.add(C.sweep(K, [[0, 0.03, 0], [0.12, 0.08, 0.15], [0.05, 0.12, 0.38]], (t) => lerp(0.06, 0.012, t), { seg: 6, steps: 6 }), boneM, { color: C.col(K, 0xc8b890) }); FB.flush({ bone: 'props', pos: [-0.75, 0, 0.95], rot: [0, 0.6, 0], label: 'horns', bit: 'd60' }); }
      } else HB.flush({ bone: b, label: 'horns' });
    }
  }
  // ---- the ribs: pointed arches sunk into the ground, lashed to a ridge-bone at the crown; one cracks at 60% health
  {
    for (let k = 0; k < 6; k++) {
      const pts = []; for (let i = 0; i <= 10; i++) { const p = ribPt(k, i / 10); pts.push([p[0], Math.max(0.02, p[1]), 0]); }
      const g = C.sweep(K, pts, (t) => 0.032 + 0.04 * Math.pow(Math.abs(t - 0.5) * 2, 1.5), { seg: L(7, 5, 4), steps: L(18, 8, 5), flat: 0.35 });
      C.paintVC(K, g, (x, y, z) => boneCol(x, y, z + RZ[k], 0, 1));  // K.mesh takes no colour function: painted here
      if (k === 3) {
        K.mesh(g, boneM, { bone: 'rib' + k, label: 'ribs', unless: 'd40' });
        // cracked: the right half leans out from a break above its foot
        const g2 = g.clone().applyMatrix4(new T.Matrix4().makeTranslation(-0.6, -0.4, 0)).applyMatrix4(new T.Matrix4().makeRotationZ(-0.12)).applyMatrix4(new T.Matrix4().makeTranslation(0.6, 0.4, 0));
        K.mesh(g2, boneM, { bone: 'rib' + k, label: 'ribs', variant: 'd40' });
      } else K.mesh(g, boneM, { bone: 'rib' + k, label: 'ribs' });
      // the lashing at the crown
      if (lod < 2) K.mesh(new T.TorusGeometry(0.06, 0.012, 3, L(10, 6)).rotateY(PI / 2), M.cord(), { bone: 'rib' + k, pos: [0, RH[k] - 0.02, 0], label: 'ribs', color: C.col(K, 0xd8c8a0) });
    }
    // the ridge-bone along the crown
    { const g = C.sweep(K, RZ.map((z, k) => [0, RH[k] + 0.03, z]), 0.035, { seg: L(6, 5, 3), steps: L(10, 5, 3) }); C.paintVC(K, g, (x, y, z) => boneCol(x, y, z, 0, 1)); K.mesh(g, boneM, { bone: 'rib0', pos: [0, 0, -RZ[0]], label: 'ribs' }); }
  }
  // ---- the lodge: hide panels between the ribs, sagging a little inward, dyed and natural by turns, laced over the
  // ribs; the vent at the crown between the second and third ribs, the hides round it smoke-blackened
  const tears = [];
  {
    const nat = C.col(K, 0xc8b08a), soot = C.col(K, 0x2a2420);
    const panel = (k0, k1, dyed, holes) => {
      const nu = L(12, 7, 4), nv = L(4, 2, 1), pos = [], uv = [], idx = [], col = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, a = ribPt(k0, u, 0.03), b = k1 < 0 ? [a[0] * 0.3, a[1] * 0.55, BACK] : ribPt(k1, u, 0.03), sag = 0.05 * Math.sin(v * PI) * Math.sin(u * PI);
        const p = [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)], cx = p[0], cy = p[1] - 0.6, l = Math.hypot(cx, cy) || 1;
        pos.push(p[0] - cx / l * sag, p[1] - cy / l * sag, p[2]); uv.push(u * 2, v);
        const sootK = (k0 === 1 ? smooth((p[1] - 1.2) / 0.5) : 0) * 0.8;
        col.push(sootK);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        if (holes && C.hash(i * 7 + j, k0 + 11) < 0.3 && i > 1 && i < nu - 2) continue;
        // the vent: the top of the panel between the second and third ribs is open
        if (k0 === 1 && Math.abs(i / nu - 0.5) < 0.1 && j === Math.floor(nv / 2)) continue;
        const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      let vi = 0; C.paintVC(K, g, () => C.mixc(dyed ? C.col(K, 0xffffff) : nat.clone().multiplyScalar(0.9 + C.hash(k0, 3) * 0.2), soot, col[vi++]));
      return g;
    };
    const HB = new C.Batch(K), HT = new C.Batch(K), HB2 = new C.Batch(K), HT6 = new C.Batch(K), HB6 = new C.Batch(K), dyeM = M.dye('hide', [2, 1], 0.9), hideM = M.hide ? M.hide() : M.leather();
    for (let k = 0; k < 6; k++) {
      // panels 2 and 4 tear at 80% health, 1 and 3 at 40%: holed hides over the dark inside
      const dyed = k % 2 === 0, k1 = k < 5 ? k + 1 : -1, torn = k === 2 || k === 4, late = k === 1 || k === 3;
      (torn ? HT : late ? HT6 : HB).add(panel(k, k1, dyed, false), dyed ? dyeM : hideM, {});
      if (torn) HB2.add(panel(k, k1, dyed, true), dyed ? dyeM : hideM, {});
      if (late) HB6.add(panel(k, k1, dyed, true), dyed ? dyeM : hideM, {});
    }
    HB.flush({ bone: 'hides', label: 'hides' }); HT.flush({ bone: 'hides', label: 'hides', unless: 'd20' }); HB2.flush({ bone: 'hides', label: 'hides', bit: 'd20' });
    HT6.flush({ bone: 'hides', label: 'hides', unless: 'd60' }); HB6.flush({ bone: 'hides', label: 'hides', bit: 'd60' });
    // the flaps of the torn panels
    for (const [k, s] of [[2, -1], [4, 1]]) { const p = ribPt(k, s < 0 ? 0.3 : 0.7, 0.02); tears.push(C.tornCloth(K, { bone: 'hides', pos: [p[0] * 1.04, p[1], RZ[k] - 0.13], rot: [0, s * PI / 2, 0], w: 0.22, h: 0.3, strips: 3, seed: 50 + k, lod, bit: 'd20' }).cloth); }
    // the lacing: sinew zigzag over each rib (LOD 0) and the stitching seams
    if (lod === 0) {
      const LB = new C.Batch(K);
      for (let k = 0; k < 6; k++) { const pts = []; for (let i = 0; i <= 24; i++) { const u = 0.08 + i / 24 * 0.84, p = ribPt(k, u, -0.01); pts.push([p[0], p[1], RZ[k] + (i % 2 ? 0.05 : -0.05)]); } LB.add(C.sweep(K, pts, 0.004, { seg: 3, steps: 48 }), M.cord(), { color: C.col(K, 0xe0d0b0) }); }
      LB.flush({ bone: 'hides', label: 'lacing' });
    }
    // light through the hides by the vent, and the vent's smoke
    K.light({ bone: 'hides', pos: [0, 1.55, -0.18], color: 0xff9a40, size: 0.6, day: 0.05, night: 0.45, flicker: 0.15 });
    K.emit('smoke', { bone: 'hides', pos: [0, 1.82, -0.18], rate: { idle: 1.5, work: 2.5 }, life: 4, speed: 0.22, spread: 0.15, size: [0.1, 0.5], color: 0x6a6058, alpha: 0.35 });
  }
  // ---- the crag at the back left: stacked boulders with moss
  {
    const st = [[0, 0.12, 0, [0.66, 0.5, 0.58]], [0.06, 0.56, -0.05, [0.5, 0.46, 0.46]], [-0.04, 0.94, 0.02, [0.36, 0.36, 0.34]], [0.28, 0.12, 0.28, [0.32, 0.26, 0.28]]];
    st.slice(0, L(4, 3, 3)).forEach(([x, y, z, sz], i) => C.fieldstone(K, { bone: 'crag', pos: [x, y, z], rot: [0, i * 1.3, 0], size: sz, moss: 0.8, lichen: 0.4, seed: 60 + i, lod, detail: L(3, 2, 1) }));
    if (lod < 2) C.mossCushion(K, { bone: 'crag', pos: [-0.04, 1.36, 0.02], r: 0.18, seed: 64, lod });
    if (lod < 2) C.fern(K, { bone: 'crag', pos: [0.3, 0.02, 0.4], fronds: L(6, 4, 3), length: 0.28, seed: 65, lod });
  }
  // ---- the yard: bones on the ground, the drying frame with a painted hide, the post with teeth, the fire ring
  const dry = [];
  {
    const PB = new C.Batch(K), nb = L(20, 8, 0);
    for (let i = 0; i < nb; i++) {
      const a = C.hash(i, 1) * TAU, d = 0.85 + C.hash(i, 2) * 0.25, x = Math.sin(a) * d, z = Math.cos(a) * d * 0.95 + 0.05; if (Math.abs(x) < 0.3 && z > 0.8) continue;
      const len = 0.08 + C.hash(i, 3) * 0.1;
      PB.add(new T.CylinderGeometry(0.008, 0.008, len, 4).rotateZ(PI / 2), boneM, { pos: [x, 0.012, z], rot: [0, a, 0], color: boneC });
      if (lod === 0) for (const e of [-1, 1]) PB.add(new T.SphereGeometry(0.016, 5, 3), boneM, { pos: [x + Math.cos(a) * e * len / 2, 0.014, z - Math.sin(a) * e * len / 2], color: boneC });
    }
    // the post: claw-scored, teeth hanging on cords
    PB.add(new T.CylinderGeometry(0.045, 0.06, 0.75, L(8, 6, 4)).translate(0, 0.375, 0), M.wood(), { pos: [-0.95, 0, 0.72], color: C.col(K, 0x6a5038) });
    if (lod < 2) for (let k = 0; k < L(5, 3); k++) { const a = k / 5 * TAU, l = 0.12 + C.hash(k, 9) * 0.08; PB.add(C.sweep(K, [[Math.sin(a) * 0.05, 0.66, Math.cos(a) * 0.05], [Math.sin(a) * 0.07, 0.66 - l, Math.cos(a) * 0.07]], 0.003, { seg: 3, steps: 1 }), M.cord(), { pos: [-0.95, 0, 0.72], color: C.col(K, 0xd8c8a0) }); PB.add(new T.ConeGeometry(0.012, 0.045, 4).rotateX(PI), boneM, { pos: [-0.95 + Math.sin(a) * 0.07, 0.64 - l, 0.72 + Math.cos(a) * 0.07], color: boneC }); }
    if (lod === 0) for (let k = 0; k < 3; k++) PB.add(K.box(0.006, 0.12, 0.004, 0), M.wood(), { pos: [-0.95 + 0.04, 0.42 + k * 0.02, 0.72 + 0.045 - k * 0.015], rot: [0, 0.6, 0.2], color: C.col(K, 0x2a1e14) });
    PB.flush({ bone: 'props', label: 'yard props' });
    // the drying frame: two poles and a crossbar, the stretched hide laced in it
    const DB = new C.Batch(K), pc = C.col(K, 0x6a5038);
    for (const s of [-1, 1]) DB.add(new T.CylinderGeometry(0.018, 0.022, 0.72, L(6, 5, 4)).translate(0, 0.36, 0), M.wood(), { pos: [s * 0.2, 0, 0], rot: [0, 0, -s * 0.06], color: pc });
    DB.add(new T.CylinderGeometry(0.016, 0.016, 0.5, L(6, 5, 4)).rotateZ(PI / 2), M.wood(), { pos: [0, 0.66, 0], color: pc });
    DB.add(new T.CylinderGeometry(0.014, 0.014, 0.44, L(6, 5, 4)).rotateZ(PI / 2), M.wood(), { pos: [0, 0.16, 0], color: pc });
    const hg = new T.PlaneGeometry(0.34, 0.44, L(3, 2, 1), L(3, 2, 1)); { const P = hg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setXYZ(i, x * (1 - 0.15 * Math.cos(y * 6)), y, 0.01 * Math.cos(x * 8)); } hg.computeVertexNormals(); }
    DB.add(hg, K.M.custom({ name: 'den.hide', layer: K.layer('den.hide', { albedo: (c, S) => { c.fillStyle = '#d8c4a0'; c.fillRect(0, 0, S, S); c.fillStyle = '#f2e8d0'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(S * 0.2, S * (0.2 + k * 0.25)); c.lineTo(S * 0.5, S * (0.32 + k * 0.25)); c.lineTo(S * 0.8, S * (0.2 + k * 0.25)); c.lineTo(S * 0.8, S * (0.28 + k * 0.25)); c.lineTo(S * 0.5, S * (0.4 + k * 0.25)); c.lineTo(S * 0.2, S * (0.28 + k * 0.25)); c.fill(); } }, team: (c, S) => { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); c.fillStyle = '#000'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(S * 0.2, S * (0.2 + k * 0.25)); c.lineTo(S * 0.5, S * (0.32 + k * 0.25)); c.lineTo(S * 0.8, S * (0.2 + k * 0.25)); c.lineTo(S * 0.8, S * (0.28 + k * 0.25)); c.lineTo(S * 0.5, S * (0.4 + k * 0.25)); c.lineTo(S * 0.2, S * (0.28 + k * 0.25)); c.fill(); } } }), team: 0.9, rough: 0.8, side: 'double', sheen: 0.2 }), { pos: [0, 0.41, 0] });
    DB.flush({ bone: 'drying', label: 'drying frame' });
    // the fire ring: stones round a bed of ash and two logs, smouldering
    const FB = new C.Batch(K), ns = L(9, 7, 5);
    for (let i = 0; i < ns; i++) { const a = i / ns * TAU; FB.add(K.box(0.07, 0.05, 0.06, lod ? 0 : 0.015), M.rock(1), { pos: [Math.sin(a) * 0.15, 0.022, Math.cos(a) * 0.15], rot: [0, a, 0], color: C.col(K, 0x7a766c).multiplyScalar(0.85 + C.hash(i, 4) * 0.3) }); }
    FB.add(new T.CircleGeometry(0.13, L(12, 8, 6)).rotateX(-PI / 2), M.earth(), { pos: [0, 0.008, 0], color: C.col(K, 0x3a3632) });
    for (const a of [0.4, -0.5]) FB.add(new T.CylinderGeometry(0.022, 0.025, 0.22, L(6, 5, 4)).rotateZ(PI / 2), M.wood(), { pos: [0, 0.03, 0], rot: [0, a, 0.12], color: C.col(K, 0x3a2a1e) });
    FB.add(new T.SphereGeometry(0.06, L(8, 6, 4), 4), M.glow(0xff7a30, 0.5, 1.8, { color: 0x2a1a10 }), { pos: [0, 0.02, 0], scale: [1, 0.35, 1] });
    FB.flush({ bone: 'fire', label: 'fire' });
    K.light({ bone: 'fire', pos: [0, 0.1, 0], color: 0xff8a3a, size: 0.55, day: 0.25, night: 0.9, flicker: 0.35 });
    K.light({ bone: 'fire', pos: [0, 0.25, 0], color: 0xff9a50, size: 0, range: 1.4, day: 0.3, night: 1.8, flicker: 0.35, real: true });
    K.emit('fire', { bone: 'fire', pos: [0, 0.04, 0], rate: { idle: 4 }, life: 0.7, speed: 0.25, spread: 0.3, size: [0.07, 0.02], color: 0xff9a40, color2: 0xff4a10, alpha: 0.8 });
    K.emit('smoke', { bone: 'fire', pos: [0, 0.12, 0], rate: { idle: 1.2 }, life: 3, speed: 0.2, spread: 0.2, size: [0.06, 0.3], color: 0x6a6058, alpha: 0.3 });
  }
  // ---- the worst (20% health): the fire in the hides, litter
  if (lod < 2) C.embers(K, { bone: 'hides', pos: [0.45, 0.6, -0.4], count: L(6, 3, 0), seed: 70, bit: 'd80' });
  C.litter(K, { bone: 'yard', pos: [0, 0, 0.05], r: 0.95, count: 10, seed: 71, lod, bit: 'd80' });
  K.emit('smoke', { bone: 'hides', pos: [0.45, 0.7, -0.4], rate: { idle: 2 }, life: 3, speed: 0.25, spread: 0.2, size: [0.12, 0.45], color: 0x3a3530, alpha: 0.45, when: 'damaged' });
  K.socket('door', { bone: 'skull', pos: [0, 0, 0.9] });
  return { data: { growth, tears } };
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
    // the crag heaves up, the skull rises out of the earth, the ribs push up and curve over, the hides lace on
    const crag = smooth((k - 0.5) / 0.12); B.crag.position.y = -1.6 * (1 - crag); B.crag.scale.setScalar(Math.max(tiny, 0.6 + 0.4 * crag));
    const sk = smooth((k - 0.56) / 0.14); B.skull.position.y = -1.0 * (1 - sk); B.skull.rotation.x = 0.35 * (1 - sk);
    for (let i = 0; i < 6; i++) { const t = smooth((k - 0.64 - i * 0.015) / 0.1); B['rib' + i].scale.set(Math.max(tiny, 0.4 + 0.6 * t), Math.max(tiny, t), 1); }
    B.hides.scale.set(1, s(0.75, 0.86), 1); if (k < 0.75) B.hides.position.y = -3;
    B.props.scale.setScalar(s(0.84, 0.92));
    B.fire.scale.setScalar(s(0.9, 0.97)); if (k < 0.9) B.fire.position.y = -3;
    B.ylights.scale.setScalar(s(0.93, 1));
    // (lights on bones scaled to nothing still glow: the skull's eyes stay under the ground until it is up)
    if (k < 0.62) B.skull.position.y = -3;
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  for (const c of d.tears) C.clothPose(P, c, phase, 0.6);
  B.drying.rotation.y = 0.03 * Math.sin(w);
}
