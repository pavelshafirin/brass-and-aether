// A refit under sheeting (n-wing): the scaffold, canvas, derrick and working deck a Concord building is rebuilt behind
// while it converts into another kind. Its own file (not in concord.js) so that the other Concord models' bakes do not
// go stale when it changes: import it as `import * as RS from '../parts/concord_refit.js'`.
import { mats } from './concord_core.js';
import { scaffoldScreen } from './concord_town.js';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);
const HIDE = 1e-4;

// ---------------------------------------------------------------- a refit under sheeting (n-wing)
// A building converted into another kind (the Steam Foundry's heavy bay, the Gatling Tower's casing) is rebuilt behind
// scaffolding and tarpaulins, as a works would be: scaffold screens round a box over the part being rebuilt, then
// canvas sheets let down from its top rail, lashed to the standards, bellied by the wind, a patch or two, a rope down
// each seam. The old model's 'refit' clip puts it up; the new model's 'refit' clip (which the game draws from the
// moment the old one hands over: actors.js drawKind, meta.refitSwap) starts under the same sheeting and takes it
// down, so the swap of models happens with the changing part hidden. Both models must call this with the same o.
// o: { w (along x), d (along z), h, pos: the box's foot centre, sides (['front', 'back', 'left', 'right']), name }.
// Makes bones <name>Scaf (the scaffold, on the foot) and <name>Tarp (the sheets, hanging from the top rail) under
// `bone`; refitSheetPose(P, name, up, down) moves them. Returns { scaf, tarp }.
export function refitSheet(K, bone, o = {}) {
  // (lean: o.lean, the coarse sheeting at every level: for a model with no triangles to spare, the Steam Foundry)
  const THREE = K.THREE, m = mats(K), lod = o.lean ? Math.max(1, K.lod | 0) : K.lod | 0, L2 = lod === 2;
  const w = o.w || 2, d = o.d || 2, h = o.h || 2, [px, py, pz] = o.pos || [0, 0, 0], name = o.name || 'refit';
  const scaf = name + 'Scaf', tarp = name + 'Tarp', R = K.rng(o.seed || 31);
  K.bone(scaf, { parent: bone, pos: [px, py, pz] });
  K.bone(tarp, { parent: bone, pos: [px, py + h, pz] });
  const sides = o.sides || ['front', 'back', 'left', 'right'], off = o.off === undefined ? 0.16 : o.off;
  const faces = { front: [0, d / 2, w, 0], back: [0, -d / 2, w, Math.PI], left: [-w / 2, 0, d, -Math.PI / 2], right: [w / 2, 0, d, Math.PI / 2] };
  const canvas = K.M.cloth(0xcbbd98, { side: 'double', rough: 0.95 }), patch = K.M.cloth(0x8a7a5a, { side: 'double', rough: 0.95 });
  for (const sd of sides) {
    const [fx, fz, fw, a] = faces[sd], nx = Math.sin(a), nz = Math.cos(a);
    // the scaffold screen round this face (standing off it), its foot on the box's foot
    scaffoldScreen(K, scaf, { w: fw + 0.1, h: h + 0.1, off: 0.06, pos: [fx + nx * 0.06, 0, fz + nz * 0.06], rot: [0, a, 0], decks: !lod, name: name + 'S' + sd });
    // the sheets: two or three drops across the face, each a cloth hanging from the rail (y 0 down to -h), its middle
    // bellied out and its hem lifted a little; gaps between them where the scaffold shows
    const n = L2 ? 1 : fw > 1.4 ? 3 : 2, gap = 0.05, sw = (fw + 0.1 - gap * (n - 1)) / n;   // (LOD 2: one sheet a face)
    for (let i = 0; i < n; i++) {
      const cx = -(fw + 0.1) / 2 + sw / 2 + i * (sw + gap), segX = lod ? 1 : 2, segY = L2 || o.lean ? 1 : lod ? 2 : 3;   // (LOD 1: a plain belly, the budget)
      const g = new THREE.PlaneGeometry(sw, h * 0.94, segX, segY).translate(0, -h * 0.47, 0), pa = g.attributes.position;
      const belly = 0.03 + R() * 0.04, lift = 0.02 + R() * 0.05;
      for (let k = 0; k < pa.count; k++) {
        const u = pa.getX(k) / sw + 0.5, v = -pa.getY(k) / (h * 0.94);
        pa.setZ(k, (lod ? 1 : Math.sin(Math.PI * u)) * Math.sin(Math.PI * Math.min(1, v * 1.1)) * belly + (v > 0.9 ? -lift * (v - 0.9) * 10 : 0) + (L2 ? 0 : (R() - 0.5) * 0.012));
        if (v > 0.98) pa.setY(k, pa.getY(k) + lift * Math.sin(Math.PI * u));
      }
      g.computeVertexNormals();
      const M0 = new THREE.Matrix4().makeRotationY(a).setPosition(fx + nx * off, 0, fz + nz * off);
      K.mesh(g, canvas, { bone: tarp, m: new THREE.Matrix4().multiplyMatrices(M0, new THREE.Matrix4().makeTranslation(cx, 0, 0)), label: 'tarpaulin' });
      // a darker patch sewn on one drop in three; the ropes lashing the seams (LOD 0, 1)
      if (!lod && R() < 0.4) K.mesh(new THREE.PlaneGeometry(sw * 0.35, h * 0.22), patch, { bone: tarp, m: new THREE.Matrix4().multiplyMatrices(M0, new THREE.Matrix4().makeTranslation(cx + (R() - 0.5) * sw * 0.3, -h * (0.3 + R() * 0.4), belly + 0.012)), label: 'tarpaulin' });
      if (!lod && i < n - 1) K.mesh(K.cyl(0.008, 0.008, h * 0.92, 3).translate(0, -h * 0.46, 0), m.rope, { bone: tarp, m: new THREE.Matrix4().multiplyMatrices(M0, new THREE.Matrix4().makeTranslation(cx + sw / 2 + gap / 2, 0, 0.01)), label: 'tarpaulin' });
    }
    // the top rail the sheets hang from, and the rolled-up sheet along it
    if (!L2 && !o.lean) K.mesh(K.box(fw + 0.14, 0.03, 0.03, 0), m.wood, { bone: tarp, pos: [fx + nx * off, 0.015, fz + nz * off], rot: [0, a, 0], label: 'tarpaulin' });
    if (!lod) K.mesh(K.cyl(0.03, 0.03, fw + 0.06, 6).rotateZ(Math.PI / 2), canvas, { bone: tarp, pos: [fx + nx * (off + 0.02), 0.04, fz + nz * (off + 0.02)], rot: [0, a, 0], label: 'tarpaulin' });
  }
  // the top (bone <name>Top, put on only around the hand-over, refitSheetPose): a working deck of planks laid across
  // the scaffold's head, a sheet thrown over part of it against the weather, the hatch the derrick lowers through, a
  // brazier and the workmen's kit: from the game camera what hides the changing part reads as a works, not as a lid
  if (o.top !== false) {
    const top = name + 'Top', np = Math.max(4, Math.round(w / 0.25));
    K.bone(top, { parent: bone, pos: [px, py + h + 0.06, pz] });
    const plank = K.M.wood({ color: 0x9a7c58 }), plankDk = K.M.wood({ color: 0x7a6044 });
    if (L2) K.mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), plank, { bone: top, pos: [0, 0.012, 0], label: 'deck' });   // (LOD 2: a plane)
    else if (lod) K.mesh(K.box(w, 0.025, d, 0), plank, { bone: top, pos: [0, 0, 0], label: 'deck' });   // (LOD 1: one board)
    else for (let i = 0; i < np; i++) { const x = -w / 2 + (i + 0.5) * w / np, gap = (i === Math.floor(np / 2)) ? 0.3 : 0; if (gap && !L2) { for (const sz of [-1, 1]) K.mesh(K.box(w / np - 0.012, 0.025, (d - gap) / 2, 0), (i % 3) ? plank : plankDk, { bone: top, pos: [x, 0, sz * (d + gap) / 4], label: 'deck' }); } else K.mesh(K.box(w / np - 0.012, 0.025, d, 0), (i % 3) ? plank : plankDk, { bone: top, pos: [x, 0, 0], label: 'deck' }); }
    if (!lod) K.mesh(K.box(w / np - 0.012, 0.01, 0.3, 0), m.black, { bone: top, pos: [-w / 2 + (Math.floor(np / 2) + 0.5) * w / np, -0.02, 0], label: 'hatch' });
    // the sheet over the back third of the deck, its edge hanging over the back
    const g = new THREE.PlaneGeometry(w + 0.08, d * 0.42, lod ? 1 : 4, lod ? 1 : 3).rotateX(-Math.PI / 2), pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) { const u = pa.getX(k) / (w + 0.08) + 0.5, v = pa.getZ(k) / (d * 0.42) + 0.5; pa.setY(k, 0.03 + Math.sin(Math.PI * u) * 0.025 + (lod ? 0 : (R() - 0.5) * 0.015) - (v > 0.96 ? 0.12 : 0)); }
    g.computeVertexNormals();
    K.mesh(g, canvas, { bone: top, pos: [0, 0, -d * 0.29], label: 'deck sheet' });
    if (!lod) {
      // the brazier the rivets are heated in, and two crates of the new fittings
      K.mesh(K.cyl(0.05, 0.04, 0.07, 6).translate(0, 0.05, 0), m.dark, { bone: top, pos: [w * 0.3, 0, d * 0.3], label: 'brazier' });
      K.mesh(K.cyl(0.04, 0.04, 0.01, 6), K.M.glow(K.PAL.fire, 2, { night: 3, flicker: 0.6 }), { bone: top, pos: [w * 0.3, 0.09, d * 0.3], label: 'brazier' });
      for (const [cx, cz, s2] of [[-w * 0.3, d * 0.28, 0.1], [-w * 0.18, d * 0.34, 0.08]]) K.mesh(K.box(s2, s2 * 0.8, s2, 0), plankDk, { bone: top, pos: [cx, s2 * 0.4 + 0.012, cz], label: 'crates' });
    }
    K.light({ bone: top, pos: [w * 0.3, 0.15, d * 0.3], color: K.PAL.fire, size: 0.45, day: 0.2, night: 1, flicker: 0.6, curve: { refit: [1], default: [0] }, label: 'brazier' });
    K.emit('smoke', { bone: top, pos: [w * 0.3, 0.12, d * 0.3], rate: { work: 1, idle: 0 }, curve: { refit: [1], default: [0] }, life: 2.5, size: [0.03, 0.18], speed: 0.15, rise: 0.12, label: 'brazier' });
  }
  // a timber derrick standing up out of the sheeting at a back corner: its mast, the boom that slews round as the
  // work is lifted in (refitSheetPose), the fall and hook (bone <name>Boom)
  if (o.derrick) {
    // (the boom's bone at every level, the skeleton being one; a lean model's LOD 2 draws no derrick)
    const [dx, dz] = o.derrick, mh = h + (o.mast || 0.9), none = L2 && o.lean;
    if (!none) K.mesh(K.cyl(0.03, 0.035, mh, L2 || o.lean ? 4 : 6).translate(0, mh / 2, 0), m.wood, { bone: scaf, pos: [dx, 0, dz], label: 'derrick' });
    K.bone(name + 'Boom', { parent: scaf, pos: [dx, mh - 0.08, dz] });
    const bl = o.boom || 1.1;
    if (!none) K.mesh(K.cyl(0.018, 0.024, bl, L2 || o.lean ? 3 : 5).rotateZ(-Math.PI / 2 + 0.35).translate(bl / 2 * Math.cos(0.35), bl / 2 * Math.sin(0.35), 0), m.wood, { bone: name + 'Boom', label: 'derrick' });
    if (!L2 && !o.lean) {
      const tx = bl * Math.cos(0.35), ty = bl * Math.sin(0.35);
      K.mesh(K.cyl(0.005, 0.005, ty + 0.55, 3).translate(tx, (ty - 0.55) / 2, 0), m.rope, { bone: name + 'Boom', label: 'derrick' });
      K.mesh(K.box(0.05, 0.06, 0.05, 0), m.dark, { bone: name + 'Boom', pos: [tx, -0.55, 0], label: 'derrick' });
      K.mesh(K.cyl(0.005, 0.005, Math.hypot(tx, 0.5), 3).rotateZ(Math.atan2(tx, 0.5)).translate(tx / 2, 0.25 + ty / 2, 0), m.rope, { bone: name + 'Boom', label: 'derrick' });
    }
  }
  // the work behind the sheets, seen over their tops and through the gaps: hammering sparks, a welder's blue-white
  // flashes, dust shaken off the canvas; the workmen's lamps hung on the scaffold. All on the scaffold's bone, so they
  // go with it, and only in a refit clip (curve)
  const busy = { refit: [0, 1, 1, 1, 1, 1, 1, 1, 0.5, 0], default: [0] };
  for (const [sx, sz] of [[-0.3, 0.25], [0.3, -0.25]]) K.emit('sparks', { bone: scaf, pos: [sx * w, h + 0.05, sz * d], dir: [0, 1, 0], speed: 0.9, spread: 0.6, rise: -1.4, rate: { work: 7, idle: 0 }, curve: busy, life: 0.7, size: [0.05, 0.02], color: 0xffd080, color2: 0xff8030, label: 'riveting' });
  K.emit('dust', { bone: scaf, pos: [0, 0.1, d / 2 + off], area: [w, 0.1, 0.2], rate: { work: 2.5, idle: 0 }, curve: busy, life: 1.4, size: [0.08, 0.3], label: 'hammering dust' });
  K.light({ bone: scaf, pos: [0, h * 0.7, 0], color: 0xcfe0ff, size: Math.max(w, d) * 0.7, day: 0.35, night: 1.1, flicker: 1, when: 'work', curve: { refit: [0, 1, 0.2, 0.9, 0, 0.7, 1, 0.1, 0.8, 0.3, 1, 0], default: [0] }, label: 'welding behind the sheets' });
  for (const [sx, sz] of [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]) K.light({ bone: scaf, pos: [sx * (w + 0.2), h * 0.55, sz * (d + 0.2)], color: K.PAL.lamp, size: 0.45, day: 0.1, night: 1, flicker: 0.2, curve: { refit: [1], default: [0] }, label: 'workmen\'s lamps' });
  return { scaf, tarp };
}
// the sheeting's moves through a refit clip's phase: the scaffold rises over up[0]..up[1] (and is struck over
// down[2]..down[3]), the sheets drop from the rail over up[1]..up[2] and are rolled up again over down[0]..down[1];
// outside those it is hidden. up / down: [a, b, c] and [c, d, e, f] in the conversion's 0..1 (null: never up / down).
export function refitSheetPose(P, name, phase, up, down, top) {
  const S = P.B[name + 'Scaf'], Tp = P.B[name + 'Tarp']; if (!S || !Tp) return;
  let sk = 1, tk = 1;
  if (up) { sk = Math.min(sk, clamp((phase - up[0]) / Math.max(1e-3, up[1] - up[0]))); tk = Math.min(tk, clamp((phase - up[1]) / Math.max(1e-3, up[2] - up[1]))); }
  if (down) { tk = Math.min(tk, 1 - clamp((phase - down[0]) / Math.max(1e-3, down[1] - down[0]))); sk = Math.min(sk, 1 - clamp((phase - down[2]) / Math.max(1e-3, down[3] - down[2]))); }
  if (sk <= 0.01) S.scale.setScalar(HIDE); else S.scale.set(1, Math.max(0.02, ease(sk)), 1);
  if (tk <= 0.01) Tp.scale.setScalar(HIDE); else Tp.scale.set(1, Math.max(0.02, ease(tk)), 1);
  // the deck: laid over top[0] .. +0.03 (plank by plank across, from the derrick's side), taken up over top[1] - 0.03 ..
  // top[1]; hidden outside them (top: [on, off] of the conversion; null: never)
  const D = P.B[name + 'Top'];
  if (D) { const k = top ? Math.min(clamp((phase - top[0]) / 0.03), 1 - clamp((phase - (top[1] - 0.03)) / 0.03)) : 0; if (k <= 0.01) D.scale.setScalar(HIDE); else D.scale.set(Math.max(0.02, ease(k)), 1, 1); }
  // the derrick's boom slews to and fro as loads come up (a function of the conversion's progress only, so the old
  // and the new model agree where the one hands over to the other)
  const Bm = P.B[name + 'Boom']; if (Bm) Bm.rotation.y = 1.2 * Math.sin(phase * Math.PI * 2 * 3) + phase * 2;
}
// everything of a refit sheeting hidden (any clip but 'refit')
export function refitSheetHide(P, name) { for (const n of ['Scaf', 'Tarp', 'Top']) { const b = P.B[name + n]; if (b) b.scale.setScalar(HIDE); } }
