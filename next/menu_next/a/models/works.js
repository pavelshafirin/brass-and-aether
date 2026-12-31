// The Concord's works, camp and airfield, as model modules for view3d/rig.js, from the Concord parts library: the
// mill shed with its sawtooth roof, the tall mill chimney, the gasholder in its guide frame, a lattice crane, the
// bell tents of the camp with a cook fire, field guns, machines under tarpaulins, the mooring mast and the dirigible
// moored to it, a coal heap. Sizes are the game's (view3d/DESIGN.md); the town draws them at BLD_SCALE.
import * as C from '../../../view3d/parts/concord.js';
const PI = Math.PI, TAU = PI * 2;
const still = (id, name, cls, size, h, build, clips) => ({
  meta: { id, name, kind: 'building', faction: 'concord', class: cls, size, radius: size / 2, height: h, clips: clips || { idle: { dur: 8, loop: true, frames: 2 } } },
  build, pose() {},
});

// the mill: a long brick shed, arched iron windows down both sides, a sawtooth roof lit from the north, a big door
export const mill = still('mill', 'Rolling mill', 'building-huge', 8, 3, (K) => {
  K.bone('b'); const lod = K.lod, L = 6.4, D = 2.8, H = 1.3;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const ops = lod === 2 ? [{ kind: 'window', x: 0, y: 0.35, w: 0.5, h: 0.7, head: 'arch', fill: { type: 'arched' } }] : [-0.4, 0.4].map((x) => ({ kind: 'window', x, y: 0.3, w: 0.36, h: 0.75, head: 'arch', fill: { type: 'arched' } }));
    C.wall(K, 'b', { w: L / 4, h: H, pos: [-L / 2 + L / 8 + i * L / 4, 0, s * D / 2], rot: [0, s > 0 ? 0 : PI, 0], quoins: false, openings: ops });
  }
  C.wall(K, 'b', { w: D, h: H, pos: [L / 2, 0, 0], rot: [0, PI / 2, 0], openings: [{ kind: 'door', x: 0, y: 0, w: 1.0, h: 1.0, fill: { type: 'sliding' } }] });
  C.wall(K, 'b', { w: D, h: H, pos: [-L / 2, 0, 0], rot: [0, -PI / 2, 0], openings: [] });
  C.roof(K, 'b', { type: 'sawtooth', w: L, d: D, teeth: 4, pos: [0, H, 0] });
  if (lod < 2) C.stack(K, 'b', { type: 'I', height: 1.6, pos: [L / 2 - 0.6, H, -0.6] });
  K.emit('smoke', { bone: 'b', pos: [L / 2 - 0.6, H + 1.7, -0.6], rate: 1, life: 6, size: [0.2, 1.4] });
  K.light({ bone: 'b', pos: [L / 2 + 0.3, 0.5, 0], color: K.PAL.fire, size: 1.6, day: 0.3, night: 1 });
});
// the mill chimney: round brick, tall, banded, on a square base
export const millstack = still('millstack', 'Mill chimney', 'building-large', 2, 8, (K) => {
  K.bone('b'); const m = C.mats(K);
  K.mesh(K.box(0.9, 0.9, 0.9, 0), m.brick, { bone: 'b', pos: [0, 0.45, 0] });
  K.mesh(K.box(1.0, 0.08, 1.0, 0), m.stone, { bone: 'b', pos: [0, 0.92, 0] });
  C.stack(K, 'b', { type: 'R', height: 6.6, radius: 0.36, pos: [0, 0.95, 0] });
  K.emit('smoke', { bone: 'b', pos: [0, 7.7, 0], rate: 2, life: 9, size: [0.5, 3.6] });
});
// the gasholder: a riveted tank risen in a guide frame of iron columns tied by lattice girders
export const gasholder = still('gasholder', 'Gasholder', 'building-huge', 6, 4.2, (K) => {
  K.bone('b'); const m = C.mats(K), lod = K.lod, R = 2.2, H = 3.8, n = 10, sg = K.seg(40, 10);
  K.mesh(K.cyl(R, R, 2.6, sg, true), m.plateGrey, { bone: 'b', pos: [0, 1.3 + 0.2, 0] });
  K.mesh(K.cyl(R * 0.3, R, 0.35, sg), m.plateGrey, { bone: 'b', pos: [0, 2.6 + 0.2 + 0.17, 0] });
  K.mesh(K.cyl(R + 0.25, R + 0.3, 0.2, sg), m.stone, { bone: 'b', pos: [0, 0.1, 0] });
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = (i + 1) / n * TAU, p = [Math.cos(a) * (R + 0.3), 0, Math.sin(a) * (R + 0.3)], q = [Math.cos(b) * (R + 0.3), 0, Math.sin(b) * (R + 0.3)];
    K.mesh(K.cyl(0.06, 0.08, H, K.seg(8, 4)), m.dark, { bone: 'b', pos: [p[0], H / 2, p[2]] });
    for (const y of lod === 2 ? [H] : [H * 0.5, H]) C.lattice(K, 'b', { a: [p[0], y, p[2]], b: [q[0], y, q[2]], depth: 0.2, bar: 0.02 });
  }
});
// a lattice crane: a box tower, the jib, the counterweight, a hook on its rope
export const crane = still('crane', 'Yard crane', 'building-large', 3, 5, (K) => {
  K.bone('b'); const m = C.mats(K);
  C.lattice(K, 'b', { a: [0, 0, 0], b: [0, 3.6, 0], section: 'box', depth: 0.4, width: 0.4, bar: 0.02, up: [0, 0, 1] });
  C.lattice(K, 'b', { a: [-1.0, 3.7, 0], b: [2.6, 3.7, 0], section: 'box', depth: 0.3, width: 0.3, bar: 0.018 });
  K.mesh(K.box(0.5, 0.4, 0.4, 0), m.dark, { bone: 'b', pos: [-0.9, 3.4, 0] });
  K.mesh(K.box(0.4, 0.4, 0.4, 0), m.paint, { bone: 'b', pos: [0, 3.95, 0] });
  K.mesh(K.cyl(0.006, 0.006, 2.2, 3), m.dark, { bone: 'b', pos: [2.3, 2.6, 0] });
  K.mesh(K.box(0.12, 0.16, 0.08, 0), m.dark, { bone: 'b', pos: [2.3, 1.45, 0] });
  K.mesh(K.box(0.7, 0.15, 0.7, 0), m.stone, { bone: 'b', pos: [0, 0.07, 0] });
});
// a bell tent of the period at true size (a person and a half to the peak, the wall knee-high): a centre pole, the
// canvas in twelve panels each its own shade with a seam strip between, a weathered hem darkened by mud and rain, the
// door flap tied back on a dark opening, a dozen guy ropes out to their pegs. The lit one has a lantern inside, so at
// night its canvas glows from within.
function bellTent(lit, old) {
  return (K) => {
    K.bone('b'); const m = C.mats(K), T = K.THREE, lod = K.lod, R0 = 0.62;
    // (old: canvas gone grey-brown with a season's weather, patched)
    const canvas = lit ? K.M.custom({ name: 'canvasLit', color: 0xcfc6aa, rough: 0.95, emissive: 0xffa050, glow: 0.0, night: 0.55 }) : old ? K.M.custom({ name: 'canvasOld', color: 0x9a8f76, rough: 1 }) : m.canvas;
    const prof = [[R0, 0.0], [R0, 0.21], [0.52, 0.3], [0.36, 0.48], [0.2, 0.68], [0.08, 0.86], [0.012, 0.95]].map(([r, y]) => new T.Vector2(r, y));
    const NP = lod === 2 ? 1 : 12;
    for (let i = 0; i < NP; i++) {
      const g = new T.LatheGeometry(prof, lod === 2 ? 10 : 2, i / NP * Math.PI * 2, Math.PI * 2 / NP);
      const k = 0.9 + ((i * 37) % 11) / 110;
      K.mesh(g, canvas, { bone: 'b', color: new T.Color(k * 0.76, k * 0.72, k * 0.6).getHex() });   // (army canvas, a drab linen: never paper white)
      if (lod < 2) K.mesh(new T.LatheGeometry(prof.map((v) => new T.Vector2(v.x * 1.006 + 0.002, v.y)), 1, i / NP * Math.PI * 2 - 0.012, 0.024), m.clothDrab, { bone: 'b' });
    }
    // the hem: mud-splashed, darker, a band round the foot of the wall, and above it the rain's tide line
    if (lod < 2) K.mesh(new T.LatheGeometry([new T.Vector2(R0 + 0.003, 0.05), new T.Vector2(R0 + 0.003, 0.15)], 24), m.clothBrown, { bone: 'b', color: 0xa89a80 });
    K.mesh(new T.LatheGeometry([new T.Vector2(R0 + 0.004, 0), new T.Vector2(R0 + 0.004, 0.06)], lod === 2 ? 10 : 24), m.clothBrown, { bone: 'b', color: 0x7a6a58 });
    // the door: a dark opening up the front, its flap rolled back and tied
    if (lod < 2) { K.mesh(K.box(0.2, 0.36, 0.004, 0), m.dark, { bone: 'b', pos: [0, 0.18, R0 + 0.004] });
      K.mesh(K.box(0.12, 0.38, 0.03, 0), m.canvas, { bone: 'b', pos: [0.16, 0.2, R0 + 0.01], rot: [0, -0.4, 0.05], color: 0xb0a890 }); }
    // the pole showing at the peak, and the guys to their pegs
    K.mesh(K.cyl(0.012, 0.012, 0.12, 5), m.woodDark, { bone: 'b', pos: [0, 0.99, 0] });
    if (lod < 2) for (let g = 0; g < 12; g++) {
      const a = (g + 0.5) / 12 * Math.PI * 2, p0 = new T.Vector3(Math.cos(a) * R0, 0.2, Math.sin(a) * R0), p1 = new T.Vector3(Math.cos(a) * 1.0, 0.0, Math.sin(a) * 1.0);
      const L = p0.distanceTo(p1), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()), mid = p0.clone().add(p1).multiplyScalar(0.5);
      K.mesh(K.cyl(0.003, 0.003, L, 3), m.rope, { bone: 'b', pos: mid.toArray(), q, shadow: false });
      K.mesh(K.box(0.018, 0.07, 0.018, 0), m.woodDark, { bone: 'b', pos: [p1.x, 0.02, p1.z], shadow: false });
    }
  };
}
export const belltent = still('belltent', 'Bell tent', 'building-small', 2, 1.0, bellTent(false));
export const belltentold = still('belltentold', 'Bell tent, weathered', 'building-small', 2, 1.0, bellTent(false, true));
export const belltentlit = still('belltentlit', 'Bell tent, lantern lit', 'building-small', 2, 1.0, bellTent(true));
// a cook fire: a ring of stones, the fire, an iron tripod with a pot on its chain, a log to sit on
export const cookfire = still('cookfire', 'Cook fire', 'building-small', 1, 0.6, (K) => {
  K.bone('b'); const m = C.mats(K), lod = K.lod;
  if (lod < 2) for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; K.mesh(K.box(0.08, 0.06, 0.07, 0), m.fieldstone, { bone: 'b', pos: [Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2], rot: [0, a, 0] }); }
  K.mesh(K.cyl(0.17, 0.18, 0.02, K.seg(10, 5)), m.soot, { bone: 'b', pos: [0, 0.01, 0] });
  K.mesh(K.cone(0.09, 0.2, 6), m.fire, { bone: 'b', pos: [0, 0.1, 0] });
  for (let g = 0; g < 3; g++) { const a = g / 3 * Math.PI * 2; K.mesh(K.cyl(0.008, 0.008, 0.56, 3), m.dark, { bone: 'b', pos: [Math.cos(a) * 0.13, 0.27, Math.sin(a) * 0.13], rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] }); }
  K.mesh(K.cyl(0.002, 0.002, 0.14, 3), m.dark, { bone: 'b', pos: [0, 0.46, 0] });
  K.mesh(K.cyl(0.07, 0.06, 0.09, 10), m.dark, { bone: 'b', pos: [0, 0.35, 0] });
  if (lod < 2) K.mesh(K.cyl(0.05, 0.05, 0.5, 7), m.woodDark, { bone: 'b', pos: [0, 0.05, 0.45], rot: [0, 0, Math.PI / 2] });
  K.light({ bone: 'b', pos: [0, 0.16, 0], color: K.PAL.fire, size: 0.5, day: 0.4, night: 1, flicker: 0.5 });
  K.emit('smoke', { bone: 'b', pos: [0, 0.5, 0], rate: 0.8, life: 5, size: [0.08, 0.8] });
});
// rifles piled: four stood butt-down, muzzles together, the way a section leaves them by the fire
export const armspile = still('armspile', 'Piled arms', 'building-small', 1, 0.5, (K) => {
  K.bone('b'); const m = C.mats(K), T = K.THREE;
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, p0 = new T.Vector3(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14), p1 = new T.Vector3(0, 0.5, 0);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()), mid = p0.clone().add(p1).multiplyScalar(0.5), L = p0.distanceTo(p1);
    K.mesh(K.box(0.025, L * 0.45, 0.012, 0), m.walnut, { bone: 'b', pos: p0.clone().lerp(p1, 0.22).toArray(), q });
    K.mesh(K.cyl(0.006, 0.006, L * 0.6, 4), m.steel, { bone: 'b', pos: p0.clone().lerp(p1, 0.68).toArray(), q }); }
});
// a supply wagon: a plank body with a canvas tilt over hoops, four spoked wheels, the shafts down on the ground
export const wagon = still('wagon', 'Supply wagon', 'building-small', 2, 0.9, (K) => {
  K.bone('b'); const m = C.mats(K), sg = K.seg(16, 8);
  K.mesh(K.box(0.55, 0.2, 1.1, 0), m.woodDark, { bone: 'b', pos: [0, 0.38, 0] });
  K.mesh(new K.THREE.CylinderGeometry(0.29, 0.29, 1.0, K.seg(14, 7), 1, true, 0, Math.PI), m.canvas, { bone: 'b', pos: [0, 0.48, 0], rot: [Math.PI / 2, 0, -Math.PI / 2], color: 0xa0967c });
  // the tilt's hoops showing as ribs, and the ropes that lash it to the body's sides
  for (const z of [-0.42, -0.14, 0.14, 0.42]) K.mesh(new K.THREE.TorusGeometry(0.295, 0.012, 4, K.seg(14, 7), Math.PI), m.woodDark, { bone: 'b', pos: [0, 0.48, z] });
  for (const z of [-0.3, 0.3]) for (const sd of [-1, 1]) K.mesh(K.cyl(0.006, 0.006, 0.22, 4), m.rope, { bone: 'b', pos: [sd * 0.29, 0.38, z], rot: [0, 0, sd * 0.25] });
  for (const sx of [-1, 1]) for (const sz of [-0.38, 0.38]) { K.mesh(K.torus(0.19, 0.016, 4, sg), m.woodDark, { bone: 'b', pos: [sx * 0.31, 0.19, sz], rot: [0, Math.PI / 2, 0] });
    for (let k = 0; k < 6; k++) K.mesh(K.box(0.01, 0.36, 0.016, 0), m.woodDark, { bone: 'b', pos: [sx * 0.31, 0.19, sz], rot: [k / 6 * Math.PI, 0, 0] }); }
  for (const sx of [-0.18, 0.18]) K.mesh(K.box(0.03, 0.03, 0.9, 0), m.wood, { bone: 'b', pos: [sx, 0.15, 0.95], rot: [0.3, 0, 0] });
});
// a field gun on its carriage: spoked wheels, the trail on the ground, a limber box
export const fieldgun = still('fieldgun', 'Field gun', 'building-small', 2, 0.6, (K) => {
  K.bone('b'); const m = C.mats(K), sg = K.seg(16, 8);
  C.cannon(K, 'b', { length: 'long', pos: [0, 0.3, 0.05], name: 'gun' });
  for (const s of [-1, 1]) { K.mesh(K.torus(0.25, 0.022, 4, sg), m.woodDark, { bone: 'b', pos: [s * 0.24, 0.25, 0], rot: [0, PI / 2, 0] });
    for (let k = 0; k < 6; k++) K.mesh(K.box(0.012, 0.48, 0.02, 0), m.woodDark, { bone: 'b', pos: [s * 0.24, 0.25, 0], rot: [k / 6 * PI, 0, 0] }); }
  K.mesh(K.cyl(0.025, 0.025, 0.52, 6), m.dark, { bone: 'b', pos: [0, 0.25, 0], rot: [0, 0, PI / 2] });
  K.mesh(K.box(0.1, 0.06, 0.95, 0), m.paint, { bone: 'b', pos: [0, 0.14, -0.5], rot: [-0.2, 0, 0] });
});
// machines parked under tarpaulins, roped down: a Walker's shape (tall, a stack's stub showing) and an Ironclad's
export const tarpwalker = still('tarpwalker', 'Walker under tarpaulin', 'building-small', 2, 1.4, (K) => {
  K.bone('b'); const m = C.mats(K), sg = K.seg(14, 6);
  K.mesh(K.ball(0.5, sg, K.seg(10, 5)), m.canvas, { bone: 'b', pos: [0, 0.95, 0], scale: [1, 0.8, 1.15], color: 0x8c8670 });
  K.mesh(K.cyl(0.42, 0.56, 0.6, sg), m.canvas, { bone: 'b', pos: [0, 0.4, 0], color: 0x857f6a });
  for (const s of [-1, 1]) K.mesh(K.cyl(0.08, 0.1, 0.5, 6), m.dark, { bone: 'b', pos: [s * 0.3, 0.12, 0.1] });
  K.mesh(K.cyl(0.07, 0.07, 0.3, 8), m.dark, { bone: 'b', pos: [0.12, 1.45, -0.2] });
  for (const z of [-0.3, 0.3]) K.mesh(K.torus(0.52, 0.01, 3, sg), m.rope, { bone: 'b', pos: [0, 0.75, z], rot: [0, 0, 0], scale: [1, 1.3, 1] });
});
export const tarpironclad = still('tarpironclad', 'Ironclad under tarpaulin', 'building-small', 3, 1.0, (K) => {
  K.bone('b'); const m = C.mats(K);
  // (a tarred drab sheet, not white: the hull's shape and the turret's under it, the gun's barrel sleeved; hoops of
  // rope over it every half yard, pegged down at each side)
  K.mesh(K.box(1.3, 0.55, 2.0, 0.12, 2), m.canvas, { bone: 'b', pos: [0, 0.32, 0], color: 0x7e7a64 });
  K.mesh(K.box(0.8, 0.35, 0.9, 0.12, 2), m.clothDrab, { bone: 'b', pos: [0, 0.75, -0.1] });
  K.mesh(K.cyl(0.05, 0.06, 0.9, 8), m.canvas, { bone: 'b', pos: [0, 0.75, 0.75], rot: [PI / 2, 0, 0], color: 0x7e7a64 });
  for (const z of [-0.8, -0.4, 0, 0.4, 0.8]) { K.mesh(K.box(1.34, 0.025, 0.035, 0), m.rope, { bone: 'b', pos: [0, 0.605, z] }); for (const sd of [-1, 1]) K.mesh(K.box(0.02, 0.6, 0.03, 0), m.rope, { bone: 'b', pos: [sd * 0.665, 0.3, z] }); }
  for (const x of [-0.4, 0, 0.4]) K.mesh(K.box(0.03, 0.02, 2.04, 0), m.clothBrown, { bone: 'b', pos: [x, 0.6, 0], color: 0x5a5644 });
  for (const s of [-1, 1]) K.mesh(K.box(0.24, 0.24, 2.0, 0), m.track, { bone: 'b', pos: [s * 0.6, 0.12, 0] });
});
// the mooring mast: a tall lattice tower, a platform and a cone at its head; the airship rides on it by the nose
export const mast = still('mast', 'Mooring mast', 'building-large', 3, 9, (K) => {
  K.bone('b'); const m = C.mats(K), H = 8;
  for (const [a, b] of [[[-0.6, 0, -0.6], [-0.2, H, -0.2]], [[0.6, 0, -0.6], [0.2, H, -0.2]], [[0.6, 0, 0.6], [0.2, H, 0.2]], [[-0.6, 0, 0.6], [-0.2, H, 0.2]]])
    C.lattice(K, 'b', { a, b, depth: 0.14, bar: 0.02, up: [0, 0, 1] });
  for (let k = 1; k <= 6; k++) { const y = k * H / 6, w = 0.6 - 0.4 * k / 6; for (const [p, q] of [[[-w, y, -w], [w, y, -w]], [[w, y, -w], [w, y, w]], [[w, y, w], [-w, y, w]], [[-w, y, w], [-w, y, -w]]]) K.mesh(K.box(0.03, 0.03, 0.03, 0), m.dark, { bone: 'b', pos: p }), C.lattice(K, 'b', { a: p, b: q, depth: 0.1, bar: 0.012 }); }
  K.mesh(K.cyl(0.45, 0.45, 0.06, 12), m.wood, { bone: 'b', pos: [0, H, 0] });
  K.mesh(K.cone(0.2, 0.5, 10), m.dark, { bone: 'b', pos: [0, H + 0.3, 0] });
  K.light({ bone: 'b', pos: [0, H + 0.6, 0], color: 0xff3020, size: 0.6, day: 0.5, night: 1, flicker: 0 });
});
// the dirigible: a cream envelope with team bands, four fins, a gondola slung under it, two engines turning slowly
export const airship = {
  meta: { id: 'airship', name: 'Dirigible', kind: 'unit', faction: 'concord', class: 'large', radius: 1.2, height: 1.2, air: true,
    clips: { idle: { dur: 4, loop: true, frames: 24 } } },
  build(K) {
    K.bone('hull'); const m = C.mats(K), L = 4.2, R = 0.72;
    C.envelope(K, 'hull', { shape: 'cigar', length: L, radius: R, pos: [0, 0, 0], bands: [0.2, 0.8], fins: 4, finSize: 0.6 });
    K.mesh(K.box(0.36, 0.26, 1.2, 0.04), m.paint, { bone: 'hull', pos: [0, -R - 0.32, 0.1] });
    K.mesh(K.box(0.38, 0.06, 1.24, 0), m.dark, { bone: 'hull', pos: [0, -R - 0.18, 0.1] });
    for (let i = 0; i < 5; i++) K.mesh(K.box(0.37, 0.07, 0.12, 0), m.glass, { bone: 'hull', pos: [0, -R - 0.27, -0.35 + i * 0.22] });
    for (const s of [-1, 1]) { K.bone('prop' + (s > 0 ? 'R' : 'L'), { parent: 'hull', pos: [s * 0.5, -R - 0.25, -0.7] });
      K.mesh(K.box(0.4, 0.03, 0.05, 0), m.dark, { bone: 'hull', pos: [s * 0.3, -R - 0.25, -0.6] });
      C.propeller(K, 'prop' + (s > 0 ? 'R' : 'L'), { blades: 2, radius: 0.2, rot: [0, PI, 0] }); }
    for (const z of [-0.4, 0.6]) for (const s of [-1, 1]) K.mesh(K.cyl(0.005, 0.005, 0.5, 3), m.rope, { bone: 'hull', pos: [s * 0.25, -R - 0.05, z], rot: [0, 0, s * 0.35] });
    K.light({ bone: 'hull', pos: [0, -R - 0.27, 0.1], color: K.PAL.lamp, size: 0.6, day: 0.1, night: 1 });
  },
  pose(P, clip, ph) { for (const b of ['propL', 'propR']) P.B[b].rotation.z = ph * TAU * 3; },
};
// a coal heap with a tipped wagon's worth on its flank
export const coalheap = still('coalheap', 'Coal heap', 'building-small', 3, 0.8, (K) => {
  K.bone('b'); C.heap(K, 'b', { r: 1.2, h: 0.7 }); C.heap(K, 'b', { r: 0.6, h: 0.4, pos: [0.9, 0, 0.6] });
});
// The telegraph office at the town's edge, where the road starts down the cliff: a single-storey brick office under
// slate with a stack, its front to the road. The counter window is lit from inside: the clerk stands at his high desk
// at the key under a green-shaded lamp, the pigeonholes of forms and a clock on the wall behind him. The instrument
// mast beside it carries the line on three arms of white insulators; the lead-in drops from the lowest arm to a
// bracket on the gable. A messenger's bicycle leans by the door, the boy waiting beside it with his satchel, a notice
// board of the day's tariffs between door and window, a gas lamp over the step. (The wires that run on from the mast
// down the line of poles are rail.js's: it meets the mast's insulators, telegraph.tips, the top arm's insulators in the model's frame.)
const TG = { W: 2.5, D: 1.7, H: 1.02, mx: 2.05, mz: -0.25, mH: 3.7 };
export const telegraph = still('telegraph', 'Telegraph office', 'building-large', 5, 4, (K) => {
  K.bone('b'); const m = C.mats(K), lod = K.lod, T = K.THREE, { W, D, H } = TG;
  // the lit room behind the counter window: plaster walls and a boarded floor, warm with the lamp
  const lit = K.M.custom({ name: 'officeLit', color: 0xc8b48e, rough: 0.9, emissive: 0xffb870, glow: 0.26, night: 0.8 });
  const litD = K.M.custom({ name: 'officeLitDark', color: 0x6a5034, rough: 0.9, emissive: 0xff9a40, glow: 0.12, night: 0.4 });
  const porcelain = K.M.custom({ name: 'porcelain', color: 0xeeeae2, rough: 0.25 });
  const shade = K.M.custom({ name: 'lampShade', color: 0x1f5a34, rough: 0.4, emissive: 0x2a8a4a, glow: 0.25, night: 0.6 });
  const wx = 0.35, ww = 0.95, wh = 0.62, wy = 0.24;
  // walls: the front with the door and the counter window (left open: its glazing bars are drawn here, so the room shows)
  C.wall(K, 'b', { w: W, h: H, pos: [0, 0, D / 2], cornice: 'eaves', openings: [{ kind: 'door', x: -0.78, y: 0, fill: { type: 'panelled', step: true } }, { kind: 'window', x: wx, y: wy, w: ww, h: wh, head: 'gauged', fill: false }] });
  C.wall(K, 'b', { w: W, h: H, pos: [0, 0, -D / 2], rot: [0, PI, 0], cornice: 'eaves', openings: lod === 2 ? [] : [{ kind: 'window', x: 0.4, y: 0.3 }] });
  C.wall(K, 'b', { w: D, h: H, pos: [W / 2, 0, 0], rot: [0, PI / 2, 0], quoins: false, cornice: 'eaves', openings: lod === 2 ? [] : [{ kind: 'window', x: 0, y: 0.3, fill: { type: 'sash' } }] });
  C.wall(K, 'b', { w: D, h: H, pos: [-W / 2, 0, 0], rot: [0, -PI / 2, 0], quoins: false, cornice: 'eaves', openings: [] });
  C.roof(K, 'b', { type: 'gable', w: W, d: D, pos: [0, H, 0], pitch: 38, tc: false });
  const ridge = (D / 2) * Math.tan(38 * PI / 180);
  C.stack(K, 'b', { type: 'S', height: 0.55, pos: [-W / 2 + 0.3, H + ridge * 0.55, -0.25] });
  K.emit('smoke', { bone: 'b', pos: [-W / 2 + 0.3, H + ridge * 0.55 + 0.62, -0.25], rate: 0.5, life: 6, size: [0.08, 0.7] });
  // the counter window's frame, glazing bars and sill (no glass: the room behind is the picture)
  if (lod < 2) {
    const fz = D / 2 + 0.005;
    for (const sx of [-1, 1]) K.mesh(K.box(0.035, wh, 0.05, 0), m.cream, { bone: 'b', pos: [wx + sx * (ww / 2 - 0.017), wy + wh / 2, fz - 0.02] });
    K.mesh(K.box(ww, 0.035, 0.05, 0), m.cream, { bone: 'b', pos: [wx, wy + wh - 0.017, fz - 0.02] });
    K.mesh(K.box(ww, 0.04, 0.05, 0), m.cream, { bone: 'b', pos: [wx, wy + wh * 0.55, fz - 0.02] });
    for (const k of [-1, 0, 1]) K.mesh(K.box(0.014, wh, 0.02, 0), m.cream, { bone: 'b', pos: [wx + k * ww / 4, wy + wh / 2, fz - 0.03] });
    K.mesh(K.box(0.014, wh * 0.45, 0.02, 0), m.cream, { bone: 'b', pos: [wx - ww * 0.375 + ww * 0.75 + 0.0, wy + wh * 0.775, fz - 0.03] });
    K.mesh(K.box(ww + 0.12, 0.05, 0.12, 0), m.stone, { bone: 'b', pos: [wx, wy - 0.025, fz + 0.03] });
    // the board over the front, the office's name in pale letters on dark green (letter-blocks at this size)
    K.mesh(K.box(1.7, 0.15, 0.03, 0), K.M.custom({ name: 'signGreen', color: 0x1f3a2a, rough: 0.5 }), { bone: 'b', pos: [0, H - 0.08, fz + 0.03] });
    const R = K.rng(17); let lx = -0.62;
    for (let i = 0; i < 18; i++) { if (i === 9) { lx += 0.05; continue; } const lw = 0.035 + R() * 0.02; K.mesh(K.box(lw, 0.07, 0.008, 0), m.cream, { bone: 'b', pos: [lx + lw / 2, H - 0.08, fz + 0.048] }); lx += lw + 0.022; }
  }
  // the room
  if (lod < 2) {
    const z0 = D / 2 - 0.13, depth = 0.85;
    K.mesh(K.box(W - 0.3, H - 0.02, 0.02, 0), lit, { bone: 'b', pos: [0.1, H / 2, z0 - depth] });
    K.mesh(K.box(0.02, H - 0.02, depth, 0), lit, { bone: 'b', pos: [W / 2 - 0.14, H / 2, z0 - depth / 2] });
    K.mesh(K.box(0.02, H - 0.02, depth, 0), litD, { bone: 'b', pos: [-0.45, H / 2, z0 - depth / 2] });
    K.mesh(K.box(W - 0.3, 0.02, depth, 0), litD, { bone: 'b', pos: [0.1, 0.06, z0 - depth / 2] });
    K.mesh(K.box(W - 0.3, 0.02, depth, 0), litD, { bone: 'b', pos: [0.1, H - 0.03, z0 - depth / 2] });
    // pigeonholes of forms on the back wall, a clock, a framed tariff
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) K.mesh(K.box(0.08, 0.06, 0.04, 0), (r + c) % 3 ? m.woodDark : m.cream, { bone: 'b', pos: [-0.05 + c * 0.1, 0.62 + r * 0.075, z0 - depth + 0.03] });
    K.mesh(K.cyl(0.07, 0.07, 0.02, 14), m.cream, { bone: 'b', pos: [0.8, 0.78, z0 - depth + 0.02], rot: [PI / 2, 0, 0] });
    K.mesh(K.torus(0.072, 0.008, 4, 16), m.brass, { bone: 'b', pos: [0.8, 0.78, z0 - depth + 0.03] });
    for (const a of [0.3, 1.9]) K.mesh(K.box(0.006, 0.05, 0.004, 0), m.black, { bone: 'b', pos: [0.8 + Math.sin(a) * 0.022, 0.78 + Math.cos(a) * 0.022, z0 - depth + 0.035], rot: [0, 0, -a] });
    // the high desk under the window, sloped top, the key and sounder in brass on it, a lamp with a green shade
    K.mesh(K.box(0.85, 0.05, 0.26, 0), m.walnut, { bone: 'b', pos: [wx, 0.5, z0 - 0.17], rot: [0.18, 0, 0] });
    for (const sx of [-1, 1]) K.mesh(K.box(0.04, 0.48, 0.24, 0), m.woodDark, { bone: 'b', pos: [wx + sx * 0.4, 0.25, z0 - 0.17] });
    K.mesh(K.box(0.09, 0.025, 0.06, 0), m.woodDark, { bone: 'b', pos: [wx - 0.12, 0.54, z0 - 0.15] });
    K.mesh(K.box(0.06, 0.012, 0.012, 0), m.brass, { bone: 'b', pos: [wx - 0.12, 0.56, z0 - 0.15] });
    K.mesh(K.box(0.07, 0.05, 0.05, 0), m.brass, { bone: 'b', pos: [wx + 0.02, 0.57, z0 - 0.2] });
    K.mesh(K.box(0.12, 0.005, 0.09, 0), m.cream, { bone: 'b', pos: [wx + 0.2, 0.535, z0 - 0.14], rot: [0.18, 0, 0.1] });
    K.mesh(K.cyl(0.008, 0.012, 0.16, 6), m.brass, { bone: 'b', pos: [wx + 0.33, 0.6, z0 - 0.22] });
    K.mesh(K.cyl(0.02, 0.06, 0.05, 10, true), shade, { bone: 'b', pos: [wx + 0.33, 0.69, z0 - 0.22] });
    K.light({ bone: 'b', pos: [wx + 0.33, 0.64, z0 - 0.2], color: 0xffc070, size: 0.7, day: 0.5, night: 1.2, flicker: 0.05 });
    // the clerk at the key: shirt-sleeves and waistcoat, bent a little over the desk, his right hand on the key
    // (the lamp's light on him is put into his clothes and skin: the sun does not reach in under the roof, and the bake
    // has no light of its own for the room)
    const mesh0 = K.mesh, lamped = new Map(), byLamp = (mt) => { if (!K.isMaterial || !mt || !mt.name) return mt; if (!lamped.has(mt)) lamped.set(mt, K.M.custom(Object.assign({}, mt, { name: mt.name + 'Lamp', emissive: 0xffb070, glow: 0.22, night: 0.55 }))); return lamped.get(mt); };
    K.mesh = (g, mt, op) => mesh0.call(K, g, byLamp(mt), op);
    try { C.figS(K, 'b', { kind: 'worker', pos: [wx - 0.05, 0, z0 - 0.48], pose: { spine: [0.28, 0, 0], chest: [0.12, 0, 0], neck: [0.15, 0.1, 0], uarm_R: [-0.9, 0, 0.15], farm_R: [-0.9, 0, 0], uarm_L: [-0.7, 0, -0.2], farm_L: [-1.2, 0.2, 0] } }); } finally { K.mesh = mesh0; }
  }
  // the notice board between door and window: the day's tariffs and a timetable, pinned
  if (lod < 2) { K.mesh(K.box(0.22, 0.28, 0.02, 0), m.woodDark, { bone: 'b', pos: [-0.33, 0.56, D / 2 + 0.012] });
    const R = K.rng(5); for (let i = 0; i < 5; i++) K.mesh(K.box(0.05 + R() * 0.02, 0.07 + R() * 0.02, 0.003, 0), m.cream, { bone: 'b', pos: [-0.4 + (i % 3) * 0.07, 0.5 + Math.floor(i / 3) * 0.11, D / 2 + 0.024], rot: [0, 0, (R() - 0.5) * 0.15], color: 0xd8d0b8 }); }
  C.lampG(K, 'b', { mount: 'wall', size: 'small', pos: [-0.78, 0.92, D / 2 + 0.01] });
  // the instrument mast: a dressed pole on a stone foot, three arms of insulators, iron steps up it, two stays
  { const { mx, mz, mH } = TG;
    K.mesh(K.box(0.26, 0.12, 0.26, 0), m.stone, { bone: 'b', pos: [mx, 0.06, mz] });
    K.mesh(K.cyl(0.045, 0.075, mH, K.seg(9, 6)), m.woodDark, { bone: 'b', pos: [mx, mH / 2, mz] });
    K.mesh(K.cone(0.06, 0.08, 8), m.dark, { bone: 'b', pos: [mx, mH + 0.04, mz] });
    [3.55, 3.3, 3.05].forEach((y, a) => {
      K.mesh(K.box(0.84, 0.06, 0.07, 0), m.woodDark, { bone: 'b', pos: [mx, y, mz] });
      if (lod < 2) for (const sd of [-1, 1]) K.mesh(K.cyl(0.006, 0.006, 0.32, 3), m.dark, { bone: 'b', pos: [mx + sd * 0.12, y - 0.12, mz], rot: [0, 0, sd * 0.9] });
      for (const u of [-0.33, -0.11, 0.11, 0.33]) { K.mesh(K.cyl(0.006, 0.006, 0.05, 4), m.dark, { bone: 'b', pos: [mx + u, y + 0.05, mz] });
        K.mesh(K.cyl(0.018, 0.026, 0.05, K.seg(8, 5)), porcelain, { bone: 'b', pos: [mx + u, y + 0.07, mz] }); } });
    if (lod < 2) for (let k = 0; k < 14; k++) K.mesh(K.cyl(0.006, 0.006, 0.14, 3), m.dark, { bone: 'b', pos: [mx, 0.5 + k * 0.2, mz], rot: [0, k % 2 ? 0 : PI / 2, PI / 2] });
    for (const [dx, dz] of [[0.9, -0.5], [0.1, -1.1]]) { const a = new T.Vector3(mx, mH * 0.7, mz), b = new T.Vector3(mx + dx, 0.02, mz + dz), L = a.distanceTo(b);
      K.mesh(K.cyl(0.006, 0.006, L, 3), m.dark, { bone: 'b', pos: a.clone().add(b).multiplyScalar(0.5).toArray(), q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()), shadow: false });
      K.mesh(K.box(0.08, 0.05, 0.08, 0), m.stone, { bone: 'b', pos: [b.x, 0.02, b.z] }); }
    // the lead-in: four wires from the lowest arm down to a bracket of insulators on the gable
    if (lod < 2) { const by = H + 0.12, bx = W / 2 + 0.06;
      K.mesh(K.box(0.12, 0.04, 0.5, 0), m.dark, { bone: 'b', pos: [bx, by, mz] });
      for (let i = 0; i < 4; i++) { const z = mz - 0.2 + i * 0.13, u = [-0.33, -0.11, 0.11, 0.33][i], a = new T.Vector3(mx + u, 3.05 + 0.08, mz), b = new T.Vector3(bx + 0.02, by + 0.05, z), L = a.distanceTo(b);
        K.mesh(K.cyl(0.012, 0.016, 0.04, 5), porcelain, { bone: 'b', pos: [bx + 0.02, by + 0.03, z] });
        K.mesh(K.cyl(0.0035, 0.0035, L, 3), m.black, { bone: 'b', pos: a.clone().add(b).multiplyScalar(0.5).toArray(), q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()), shadow: false }); } }
  }
  // the messenger's bicycle against the wall by the door: two spoked wheels, the diamond frame, bars and a saddle
  if (lod < 2) {
    const bz = D / 2 + 0.09, bx0 = -1.12, r = 0.13, lean = 0.12;
    const bike = new T.Matrix4().compose(new T.Vector3(bx0, 0, bz), new T.Quaternion().setFromEuler(new T.Euler(lean, 0, 0)), new T.Vector3(1, 1, 1));
    const at = (x, y) => new T.Vector3(x, y, 0).applyMatrix4(bike);
    const rod = (p, q, rr = 0.007, mat = m.black) => { const L = p.distanceTo(q); K.mesh(K.cyl(rr, rr, L, 4), mat, { bone: 'b', pos: p.clone().add(q).multiplyScalar(0.5).toArray(), q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize()) }); };
    for (const x of [-0.22, 0.22]) { const c = at(x, r); K.mesh(K.torus(r, 0.012, 4, 18), m.rubber || m.black, { bone: 'b', pos: c.toArray(), rot: [lean, 0, 0] });
      for (let k = 0; k < 8; k++) { const a = k / 8 * PI; rod(at(x + Math.cos(a) * r, r + Math.sin(a) * r), at(x - Math.cos(a) * r, r - Math.sin(a) * r), 0.0018, m.steel); } }
    const rear = at(-0.22, r), front = at(0.22, r), crank = at(-0.02, r - 0.01), seat = at(-0.08, 0.36), head = at(0.17, 0.34);
    rod(rear, crank); rod(crank, seat); rod(seat, head); rod(crank, head); rod(rear, seat); rod(head, front); rod(head, at(0.15, 0.42));
    rod(at(0.1, 0.42), at(0.2, 0.42), 0.006, m.steel);
    K.mesh(K.box(0.09, 0.025, 0.04, 0.01), m.leather, { bone: 'b', pos: at(-0.09, 0.38).toArray(), rot: [lean, 0, 0] });
    // the messenger: a boy in a cap and a short jacket, his satchel on his hip, waiting
    C.figS(K, 'b', { kind: 'crew', pos: [-1.45, 0, D / 2 + 0.34], rot: [0, 0.6, 0], m: new T.Matrix4().makeScale(0.86, 0.86, 0.86), pose: { uarm_L: [0.05, 0, -0.12], uarm_R: [-0.15, 0, 0.2], farm_R: [-0.7, 0, 0], neck: [0, 0.35, 0] } });
    K.mesh(K.box(0.1, 0.08, 0.035, 0.01), m.leather, { bone: 'b', pos: [-1.38, 0.33, D / 2 + 0.36], rot: [0, 0.6, 0] });
  }
});
telegraph.tips = [-0.33, -0.11, 0.11, 0.33].map((u) => [TG.mx + u, 3.55 + 0.1, TG.mz]);

// ---- the town's own grand and working buildings (plan.js PIECES): the station with its platform canopy, the goods
// shed, the airship shed, the observation post at the bridgehead, the Exchange on the square, the chapel and the pub.
// Sizes in model units (the town draws them at BLD_SCALE: a unit is 1.15 tiles); the front faces +z.
const front = (K, n, w, h, z, ops, kind, extra = {}) => { const bw = w / n; for (let i = 0; i < n; i++) C.wall(K, 'b', { w: bw, h, kind, pos: [-w / 2 + bw * (i + 0.5), 0, z], quoins: i === 0 || i === n - 1, openings: ops(i), ...extra }); };
const back = (K, n, w, h, z, ops, kind, extra = {}) => { const bw = w / n; for (let i = 0; i < n; i++) C.wall(K, 'b', { w: bw, h, kind, pos: [-w / 2 + bw * (i + 0.5), 0, z], rot: [0, PI, 0], quoins: i === 0 || i === n - 1, openings: ops(i), ...extra }); };
const ends = (K, w, d, h, ops, kind, extra = {}) => { for (const s of [-1, 1]) C.wall(K, 'b', { w: d, h, kind, pos: [s * w / 2, 0, 0], rot: [0, s * PI / 2, 0], quoins: false, openings: ops(s), ...extra }); };
const sash = (x, y = 0.3) => ({ kind: 'window', x, y, head: 'gauged', fill: { type: 'sash' } });
const arch = (x, y = 0.3, w = 0.42, h = 0.8) => ({ kind: 'window', x, y, w, h, head: 'arch', fill: { type: 'arched' } });

// the station: a long two-storey brick building, the booking hall's arched windows to the town, and on the platform
// side a cast-iron canopy on columns with a valanced edge, lamps under it
export const station = still('station', 'Railway station', 'building-huge', 6, 2.6, (K) => {
  K.bone('b'); const m = C.mats(K), lod = K.lod, W = 5.2, D = 1.5, H = 1.9;
  front(K, 5, W, H, D / 2, (i) => i === 2 ? [{ kind: 'door', x: 0, y: 0, fill: { type: 'double' } }, sash(0, 1.15)] : [arch(0, 0.25), sash(0, 1.15)], 'brick', { strings: [0.95] });
  back(K, 5, W, H, -D / 2, (i) => [i === 2 ? { kind: 'door', x: 0, y: 0, fill: { type: 'double' } } : arch(0, 0.25), sash(0, 1.15)], 'brick', { strings: [0.95] });
  ends(K, W, D, H, () => lod === 2 ? [] : [sash(0, 1.15)], 'brick');
  C.roof(K, 'b', { type: 'hip', w: W, d: D, pos: [0, H, 0], pitch: 30, tc: false });
  for (const x of [-1.6, 1.6]) C.stack(K, 'b', { type: 'S', height: 0.5, pos: [x, H + 0.3, 0] });
  // the canopy over the platform (+z): a lean-to of glass and iron on a row of columns, fretted valance along its edge
  const cz = D / 2, cd = 1.4, ch = 1.15, cw = W + 1.6;
  K.mesh(K.box(cw, 0.05, cd, 0), m.dark, { bone: 'b', pos: [0, ch + 0.12, cz + cd / 2], rot: [0.12, 0, 0] });
  K.mesh(K.box(cw, 0.14, 0.03, 0), m.cream, { bone: 'b', pos: [0, ch - 0.02, cz + cd] });
  for (let i = 0; i <= 5; i++) { const x = -cw / 2 + 0.2 + i * (cw - 0.4) / 5; K.mesh(K.cyl(0.035, 0.045, ch, K.seg(8, 4)), m.dark, { bone: 'b', pos: [x, ch / 2, cz + cd - 0.12] });
    if (i % 2) K.light({ bone: 'b', pos: [x, ch - 0.15, cz + cd * 0.6], color: K.PAL.gas || K.PAL.fire, size: 1.2, day: 0, night: 1 }); }
  K.mesh(K.box(0.5, 0.5, 0.06, 0), m.cream, { bone: 'b', pos: [0, H - 0.1, D / 2 + 0.06] });           // (the clock's dial)
  K.mesh(K.box(0.04, 0.2, 0.02, 0), m.dark, { bone: 'b', pos: [0, H - 0.05, D / 2 + 0.1] });
});
// the goods shed: a long single-storey shed of brick, the line running in through it under a slate roof, big boarded
// doors on its yard side, a timber loading dock along it
export const goodsshed = still('goodsshed', 'Goods shed', 'building-huge', 6, 1.8, (K) => {
  K.bone('b'); const m = C.mats(K), W = 6.0, D = 2.1, H = 1.25;
  front(K, 4, W, H, D / 2, (i) => i === 1 || i === 2 ? [{ kind: 'door', x: 0, y: 0, w: 0.95, h: 1.0, fill: { type: 'sliding' } }] : [arch(0, 0.35, 0.36, 0.6)], 'brick');
  back(K, 4, W, H, -D / 2, () => [arch(0, 0.35, 0.36, 0.6)], 'brick');
  ends(K, W, D, H, () => [{ kind: 'door', x: 0, y: 0, w: 1.0, h: 1.05, fill: { type: 'ledged' } }], 'brick');
  C.roof(K, 'b', { type: 'gable', w: W, d: D, pos: [0, H, 0], pitch: 30, tc: false });
  K.mesh(K.box(W - 0.4, 0.35, 0.6, 0), m.woodDark || m.wood, { bone: 'b', pos: [0, 0.17, D / 2 + 0.3] });
  for (let i = 0; i < 3; i++) K.mesh(K.box(0.4, 0.3, 0.3, 0), m.wood, { bone: 'b', pos: [-2 + i * 1.6, 0.5, D / 2 + 0.35], rot: [0, i * 0.4, 0] });
});
// the airship shed on the ridge: a riveted iron vault on brick side walls, its end open to the airfield (a dirigible
// fits it), a gantry over the mouth
export const hangar = still('hangar', 'Airship shed', 'building-huge', 10, 5, (K) => {
  K.bone('b'); const m = C.mats(K), W = 7.6, D = 10.6, H = 1.6;
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) C.wall(K, 'b', { w: D / 5, h: H, pos: [s * W / 2, 0, -D / 2 + D / 10 + i * D / 5], rot: [0, s * PI / 2, 0], quoins: false, openings: [arch(0, 0.4, 0.5, 0.8)] });
  C.wall(K, 'b', { w: W, h: H, pos: [0, 0, -D / 2], rot: [0, PI, 0], openings: [{ kind: 'door', x: 0, y: 0, w: 1.0, h: 1.1, fill: { type: 'sliding' } }] });
  // (the vault along z: roof() vaults along x, so it is turned)
  C.roof(K, 'b', { type: 'vault', w: D, d: W, pos: [0, H, 0], rot: [0, PI / 2, 0] });
  C.lattice(K, 'b', { a: [-W / 2, H + 0.1, D / 2], b: [W / 2, H + 0.1, D / 2], depth: 0.35, bar: 0.03 });
  for (const s of [-1, 1]) K.mesh(K.box(0.3, 0.3, 0.3, 0), m.stone, { bone: 'b', pos: [s * (W / 2 - 0.15), H + 0.15, D / 2] });
  K.light({ bone: 'b', pos: [0, H - 0.3, D / 2 - 0.4], color: K.PAL.fire, size: 2, day: 0, night: 1 });
});
// the observation post at the bridgehead: a timber tower on four legs, braced, its platform walled with sandbags and
// roofed with planks against shrapnel, a ladder up one side
export const op = still('op', 'Observation post', 'building-large', 2, 2.6, (K) => {
  K.bone('b'); const m = C.mats(K), w = 1.3, h = 1.8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.mesh(K.box(0.1, h, 0.1, 0), m.wood, { bone: 'b', pos: [sx * w / 2, h / 2, sz * w / 2] });
  for (const sz of [-1, 1]) for (const y of [0.5, 1.2]) K.mesh(K.box(w, 0.05, 0.05, 0), m.wood, { bone: 'b', pos: [0, y, sz * w / 2], rot: [0, 0, sz * 0.5] });
  K.mesh(K.box(w + 0.2, 0.08, w + 0.2, 0), m.woodDark || m.wood, { bone: 'b', pos: [0, h, 0] });
  for (let s = 0; s < 4; s++) C.sandbags(K, 'b', { length: w, rows: 3, pos: [Math.sin(s * PI / 2) * w / 2, h + 0.04, Math.cos(s * PI / 2) * w / 2], rot: [0, s * PI / 2, 0] });
  K.mesh(K.box(w + 0.3, 0.06, w + 0.3, 0), m.wood, { bone: 'b', pos: [0, h + 0.75, 0], rot: [0.06, 0, 0] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.mesh(K.box(0.06, 0.55, 0.06, 0), m.wood, { bone: 'b', pos: [sx * w / 2, h + 0.45, sz * w / 2] });
  C.ladder(K, 'b', { height: h, pos: [0, 0, -w / 2 - 0.08] });
  K.mesh(K.cyl(0.03, 0.04, 0.35, K.seg(8, 2)), m.brass, { bone: 'b', pos: [0.2, h + 0.5, w / 2], rot: [1.3, 0, 0] });
});
// the Exchange on the square: ashlar, a portico of four columns under a pediment, tall windows, a parapet
export const exchange = still('exchange', 'The Exchange', 'building-huge', 5, 2.8, (K) => {
  K.bone('b'); const m = C.mats(K), W = 4.2, D = 2.8, H = 2.0;
  front(K, 5, W, H, D / 2, (i) => i === 2 ? [{ kind: 'door', x: 0, y: 0, fill: { type: 'double' } }] : [{ kind: 'window', x: 0, y: 0.35, w: 0.42, h: 1.05, head: 'arch', fill: { type: 'sash' } }], 'ashlar', { strings: [1.45] });
  back(K, 5, W, H, -D / 2, () => [sash(0, 0.4), sash(0, 1.4)], 'ashlar');
  ends(K, W, D, H, () => [sash(0, 0.4), sash(0, 1.4)], 'ashlar');
  C.roof(K, 'b', { type: 'hip', w: W, d: D, pos: [0, H, 0], pitch: 22, tc: false });
  const pz = D / 2 + 0.55;
  K.mesh(K.box(2.3, 0.18, 1.1, 0), m.stone, { bone: 'b', pos: [0, 0.09, D / 2 + 0.5] });
  for (let i = 0; i < 4; i++) K.mesh(K.cyl(0.09, 0.11, H - 0.25, K.seg(14, 4)), m.stone, { bone: 'b', pos: [-0.9 + i * 0.6, 0.18 + (H - 0.25) / 2, pz + 0.3] });
  K.mesh(K.box(2.3, 0.18, 1.0, 0), m.stone, { bone: 'b', pos: [0, H + 0.02, D / 2 + 0.5] });
  C.roof(K, 'b', { type: 'gable', w: 2.3, d: 1.0, pos: [0, H + 0.11, D / 2 + 0.5], rot: [0, PI / 2, 0], pitch: 22, tc: false, gables: false });
  K.light({ bone: 'b', pos: [0, 0.9, D / 2 + 0.3], color: K.PAL.fire, size: 1.3, day: 0, night: 0.9 });
});
// the chapel: a tall gabled hall of brick with long arched windows, a bellcote on its front gable, a porch
export const chapel = still('chapel', 'Chapel', 'building-large', 4, 3.2, (K) => {
  K.bone('b'); const m = C.mats(K), W = 2.6, D = 4.0, H = 1.7;
  C.wall(K, 'b', { w: W, h: H, pos: [0, 0, D / 2], openings: [{ kind: 'door', x: 0, y: 0, fill: { type: 'double' } }, { kind: 'window', x: 0, y: 1.0, w: 0.6, h: 0.6, head: 'arch', fill: { type: 'arched' } }] });
  C.wall(K, 'b', { w: W, h: H, pos: [0, 0, -D / 2], rot: [0, PI, 0], openings: [arch(0, 0.5, 0.5, 1.0)] });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) C.wall(K, 'b', { w: D / 4, h: H, pos: [s * W / 2, 0, -D / 2 + D / 8 + i * D / 4], rot: [0, s * PI / 2, 0], quoins: false, openings: [arch(0, 0.35, 0.34, 1.0)] });
  C.roof(K, 'b', { type: 'gable', w: D, d: W, pos: [0, H, 0], rot: [0, PI / 2, 0], pitch: 45, tc: false });
  const ap = H + (W / 2) * Math.tan(45 * PI / 180);
  K.mesh(K.box(0.4, 0.5, 0.25, 0), m.brick, { bone: 'b', pos: [0, ap + 0.1, D / 2 - 0.05] });
  K.mesh(K.cyl(0.1, 0.12, 0.16, K.seg(10, 2)), m.brass, { bone: 'b', pos: [0, ap + 0.2, D / 2 - 0.05] });
  C.roof(K, 'b', { type: 'gable', w: 0.5, d: 0.35, pos: [0, ap + 0.35, D / 2 - 0.05], rot: [0, PI / 2, 0], pitch: 45, tc: false, gables: false });
  K.light({ bone: 'b', pos: [0, 0.9, D / 2 - 0.4], color: K.PAL.fire, size: 1.4, day: 0, night: 0.8 });
});
// the pub on its corner: three storeys, a canted corner with the door in it, a sign on an iron bracket, lit windows
export const pub = still('pub', 'Public house', 'building-large', 3, 3, (K) => {
  K.bone('b'); const m = C.mats(K), W = 2.4, D = 1.6, H = 2.4;
  front(K, 3, W, H, D / 2, (i) => [i === 0 ? { kind: 'door', x: 0, y: 0, fill: { type: 'panelled', step: true } } : { kind: 'window', x: 0, y: 0.2, w: 0.6, h: 0.5, head: 'lintel', fill: { type: 'casement' } }, sash(0, 1.0), sash(0, 1.75)], 'brick', { strings: [0.82, 1.6] });
  back(K, 3, W, H, -D / 2, () => [sash(0, 1.0)], 'brick');
  ends(K, W, D, H, (s) => s < 0 ? [{ kind: 'window', x: 0, y: 0.2, w: 0.6, h: 0.5, head: 'lintel', fill: { type: 'casement' } }, sash(0, 1.0), sash(0, 1.75)] : [], 'brick', { strings: [0.82, 1.6] });
  C.roof(K, 'b', { type: 'hip', w: W, d: D, pos: [0, H, 0], pitch: 32, tc: false });
  C.stack(K, 'b', { type: 'S', height: 0.6, pos: [W / 2 - 0.3, H + 0.25, 0] });
  K.mesh(K.box(0.04, 0.04, 0.45, 0), m.dark, { bone: 'b', pos: [-W / 2 + 0.25, 1.15, D / 2 + 0.22] });
  K.mesh(K.box(0.04, 0.42, 0.34, 0), m.red, { bone: 'b', pos: [-W / 2 + 0.25, 0.92, D / 2 + 0.3] });
  K.mesh(K.box(W, 0.18, 0.03, 0), m.dark, { bone: 'b', pos: [0, 0.82, D / 2 + 0.07] });   // (the fascia board)
  K.light({ bone: 'b', pos: [0, 0.5, D / 2 + 0.25], color: K.PAL.fire, size: 1.6, day: 0.1, night: 1 });
});
