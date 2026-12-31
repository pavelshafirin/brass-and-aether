// Ranging Tower (the Cinder Combine, co-op mission 2): A tall optical tower whose spotters take the range
// of Bellwether Keep for the Great Bombard. In a fenced yard (posts and two wires round the plot, a gap at the front):
// four lattice legs leaning in from a concrete pad at the back of the yard to a platform at 2.3, a small iron cabin
// with a slit window and a band in the owner's colour, on its roof a long brass coincidence rangefinder on a pivot (a
// window at each end, 1.2 apart) with its eyepiece hood behind it (no figures, 30 Dec; sweeping the pass with it), a
// heliograph mirror on a short mast flashing the ranges back to the works, a ladder up one leg, a red lamp at the top.
// In the front of the yard the signal hut (timber, a tin roof, a lit window, a stovepipe) with its telegraph post and
// wire up to the platform, and a cable drum paying its cable out to the tower's foot. Told from the Observation Tower
// (stone, dome) by its lattice. The lattice is rods at LOD 0 and see-through cards (layer combine.lattice) at LOD 1
// and 2. Clips: idle (the finder sweeping, the mirror flashing), death (the tower topples to its right about the foot
// of its legs, played while the effects layer sinks it). Damage: parts/concord_town.js ruin (fires in the hut and on
// the platform from 0.6, black heaps from 0.8), and the finder knocked askew, its hood gone, from 0.8.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2, PF = 2.3, A0 = 0.75, A1 = 0.4, CZ = -0.3, Y = 1.4;    // platform, leg spread, tower centre z, yard half-side
const HUT = [-0.78, 1.0], DRUM = [0.72, 0.92];

export const meta = {
  id: 'rangefinder', name: 'Ranging Tower', kind: 'building', faction: 'combine', class: 'building-large', size: 3, radius: 1.4, height: 3.75,
  clips: { idle: { dur: 10, loop: true, fps: 10 }, death: { dur: 1.5, loop: false, fps: 24 } },
  variants: C.DMG.slice(),
};

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0;
  B.finder.rotation.y = 0.35 * Math.sin(t * 0.25);
  B.mirror.rotation.x = (t % 5) < 0.25 ? 0.5 : 0;
  if (clip === 'death') { const f = Math.min(1, phase / 0.85); B.tower.rotation.z = -1.5 * f * f; B.finder.rotation.x = 0.6 * f; }
}

function latticeLayer(K) {
  if (K._combLat) return; K._combLat = 1;
  // one bay of a braced face: the girt along the top and bottom, an X between, the legs at the edges (the legs are
  // drawn as rods; the card's own edge posts only fill in at a distance)
  K.layer('combine.lattice', { alpha: true, albedo: (ctx, S) => {
    ctx.clearRect(0, 0, S, S); ctx.strokeStyle = '#4a4846'; ctx.lineCap = 'square';
    ctx.lineWidth = S * 0.05; ctx.beginPath(); ctx.moveTo(0, S * 0.025); ctx.lineTo(S, S * 0.025); ctx.stroke();
    ctx.lineWidth = S * 0.03; ctx.beginPath(); ctx.moveTo(S * 0.03, S * 0.05); ctx.lineTo(S * 0.97, S); ctx.moveTo(S * 0.97, S * 0.05); ctx.lineTo(S * 0.03, S); ctx.stroke();
    ctx.lineWidth = S * 0.06; ctx.beginPath(); ctx.moveTo(S * 0.03, 0); ctx.lineTo(S * 0.03, S); ctx.moveTo(S * 0.97, 0); ctx.lineTo(S * 0.97, S); ctx.stroke();
  } });
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const conc = M.stone({ color: 0x8c8a84, rough: 0.95 }), iron = M.plate({ color: 0x5e6064, metal: 0.4, rough: 0.6 }), tc = m.paint;
  const gravel = M.custom({ name: 'gravel', color: 0x77736a, rough: 1, metal: 0 }), plank = M.wood({ color: 0x6a5238 });
  const slit = M.lamp(K.PAL.lamp, 0.05, 1.2, { color: 0x100c08 }), red = M.glow(0xff2a10, 1.4, { night: 3 }), glint = M.glow(0xffffff, 3, { ao: 0 });
  const winLit = M.lamp(K.PAL.lamp, 0.4, 2.4), cable = M.custom({ name: 'cable', color: 0x1e1c1a, rough: 0.7, metal: 0.1 });
  // the tower turns about the foot of its right-hand legs when it falls
  const PIV = [A0, 0, CZ];
  K.bone('tower', { pos: PIV });
  const tp = (p) => [p[0] - PIV[0], p[1], p[2] - PIV[2]];
  K.bone('finder', { parent: 'tower', pos: tp([0, PF + 0.5, CZ + 0.05]) });
  K.bone('mirror', { parent: 'tower', pos: tp([-0.32, PF + 0.75, CZ - 0.25]) });
  const Bs = C.part(K, 'root', {}, 'base'), Tw = C.part(K, 'tower', { pos: [-PIV[0], 0, -PIV[2]] }, 'tower');
  // stone and plate get projected UVs, so their joints, seams and rivets show from the game camera
  const PL = new Set([conc, iron]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 1.8 : false, ...t });

  // ---- the yard: gravel to the fence, the tower's pad, a fence of posts and two wires with a gap at the front
  add(Bs, C.cbox(K, Y * 2, 0.03, Y * 2, 0), gravel, { pos: [0, 0.015, 0] });
  add(Bs, C.cbox(K, A0 * 2 + 0.5, 0.12, A0 * 2 + 0.5, 0.02), conc, { pos: [0, 0.06, CZ] });
  const posts = [];
  for (const [ax, az, bx, bz] of [[-Y, Y, -Y, -Y], [-Y, -Y, Y, -Y], [Y, -Y, Y, Y], [Y, Y, 0.3, Y], [-0.3, Y, -Y, Y]]) {
    const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(L / (L2 ? 1.2 : 0.45)));
    for (let i = 0; i <= k; i++) posts.push([ax + (bx - ax) * i / k, az + (bz - az) * i / k]);
    for (const y of L2 ? [0.3] : [0.22, 0.42]) Bs.rod([ax, y, az], [bx, y, bz], L2 ? 0.012 : 0.006, m.dark, { seg: 3 });
  }
  for (const [x, z] of posts) add(Bs, C.cbox(K, 0.05, 0.5, 0.05, 0), m.woodDark, { pos: [x, 0.25, z] });

  // ---- the four legs leaning in; bracing as rods (LOD 0) or cards (LOD 1, 2); the platform and cabin
  const lg = (sx, sz, y) => { const k = y / PF, a = A0 + (A1 - A0) * k; return [sx * a, y, CZ + sz * a]; };
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    Tw.rod(lg(sx, sz, 0.12), lg(sx, sz, PF), 0.045, iron, { seg: L2 ? 4 : 5 });
    add(Tw, C.cbox(K, 0.16, 0.06, 0.16, 0), conc, { pos: lg(sx, sz, 0.15) });
  }
  const FACES = [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]];
  if (L0) {
    const lv = [0.12, 0.62, 1.12, 1.62, 2.0, PF];
    for (let i = 0; i < lv.length; i++) for (const [ax, az, bx, bz] of FACES) {
      if (i > 0) Tw.rod(lg(ax, az, lv[i]), lg(bx, bz, lv[i]), 0.018, iron, { seg: 4 });
      if (i < lv.length - 1) { Tw.rod(lg(ax, az, lv[i]), lg(bx, bz, lv[i + 1]), 0.011, iron, { seg: 3 }); Tw.rod(lg(bx, bz, lv[i]), lg(ax, az, lv[i + 1]), 0.011, iron, { seg: 3 }); }
    }
  } else {
    latticeLayer(K);
    const card = M.custom({ name: 'lattice', color: 0x5e6064, rough: 0.7, metal: 0.4, layer: 'combine.lattice', alpha: 'cutout', side: 'double' });
    for (const [ax, az, bx, bz] of FACES) {
      const p = [lg(ax, az, 0.12), lg(bx, bz, 0.12), lg(bx, bz, PF), lg(ax, az, PF)], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 4, 0, 4], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      Tw.add(g, card, { uv: false, side: 'double' });
    }
  }
  add(Tw, C.cbox(K, 1.1, 0.05, 1.1, 0), iron, { pos: [0, PF, CZ] });
  if (!L2) for (const [ax, az, bx, bz] of FACES) Tw.rod([ax * 0.55, PF + 0.3, CZ + az * 0.55], [bx * 0.55, PF + 0.3, CZ + bz * 0.55], 0.012, m.dark, { seg: 3 });
  if (!L2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) Tw.rod([sx * 0.55, PF, CZ + sz * 0.55], [sx * 0.55, PF + 0.3, CZ + sz * 0.55], 0.012, m.dark, { seg: 3 });
  add(Tw, C.cbox(K, 0.8, 0.45, 0.6, 0), iron, { pos: [0, PF + 0.25, CZ] });
  add(Tw, C.cbox(K, 0.82, 0.06, 0.62, 0), tc, { pos: [0, PF + 0.36, CZ] });
  add(Tw, C.cbox(K, 0.5, 0.05, 0.01, 0), slit, { pos: [0, PF + 0.3, CZ + 0.305] });
  add(Tw, C.cbox(K, 0.86, 0.03, 0.66, 0), iron, { pos: [0, PF + 0.49, CZ] });
  if (!L2) add(Tw, C.cbox(K, 0.2, 0.36, 0.01, 0), m.dark, { pos: [0.22, PF + 0.2, CZ - 0.305] });   // the door
  // the heliograph and the red lamp
  Tw.rod([-0.32, PF + 0.5, CZ - 0.25], [-0.32, PF + 0.75, CZ - 0.25], 0.012, m.dark, { seg: 4 });
  add(C.part(K, 'mirror', {}, 'mr'), K.cyl(0.07, 0.07, 0.01, seg(12, 6)), glint, { rot: [PI / 2, 0, 0] });
  add(Tw, K.ball(0.03, 6, 4), red, { pos: [0.34, PF + 0.56, CZ - 0.25] });
  // a ladder up the front-left leg, and the cable from the drum up the front-right one
  if (!L2) for (const d of [-0.1, 0.1]) Tw.rod([-A0 + d, 0.12, CZ + A0 + 0.06], [-A1 + d, PF, CZ + A1 + 0.06], 0.01, m.dark, { seg: 3 });
  if (L0) for (let i = 1; i < 12; i++) { const y = 0.12 + i * (PF - 0.12) / 12, a = A0 + (A1 - A0) * y / PF; Tw.rod([-a - 0.1, y, CZ + a + 0.06], [-a + 0.1, y, CZ + a + 0.06], 0.006, m.dark, { seg: 3 }); }
  Tw.rod([A0 + 0.06, 0.12, CZ + A0], [A1 + 0.06, PF, CZ + A1], 0.012, cable, { seg: 3 });

  // ---- the rangefinder: a long tube on a pivot post with a window at each end; the eyepiece hood behind it
  const Fd = C.part(K, 'finder', {}, 'fd');
  add(Fd, K.cyl(0.035, 0.05, 0.5, 6), m.dark, { pos: [0, 0.25, 0] });
  add(Fd, K.cyl(0.05, 0.05, 1.2, seg(12, 6)), m.brass, { rot: [0, 0, PI / 2], pos: [0, 0.56, 0], unless: 'dmg4' });
  add(Fd, K.cyl(0.05, 0.05, 1.2, seg(12, 6)), m.brass, { rot: [0.5, 0, PI / 2 - 0.45], pos: [0.1, 0.45, 0.05], variant: 'dmg4' });
  for (const sd of [1, -1]) add(Fd, C.cbox(K, 0.07, 0.09, 0.11, 0), m.dark, { pos: [sd * 0.6, 0.56, 0], unless: 'dmg4' });
  if (!L2) { add(Fd, C.cbox(K, 0.12, 0.08, 0.08, 0), m.dark, { pos: [0, 0.56, -0.07], unless: 'dmg4' }); add(Fd, C.cbox(K, 0.9, 0.012, 0.012, 0), tc, { pos: [0, 0.61, 0], unless: 'dmg4' }); }
  // (30 Dec, the owner: no figures; the spotter behind it went) the eyepiece hood: a small iron cab turning with the
  // finder, its viewing slit under a peak, so the range is taken from inside
  add(Fd, C.cbox(K, 0.3, 0.26, 0.24, L2 ? 0 : 0.02), iron, { pos: [0, 0.5, -0.2], unless: 'dmg4' });
  add(Fd, C.cbox(K, 0.34, 0.03, 0.3, 0), m.dark, { pos: [0, 0.645, -0.19], unless: 'dmg4' });
  if (!L2) { add(Fd, C.cbox(K, 0.2, 0.035, 0.01, 0), slit, { pos: [0, 0.57, -0.078], unless: 'dmg4' }); add(Fd, C.cbox(K, 0.22, 0.012, 0.05, 0), m.dark, { pos: [0, 0.6, -0.06], unless: 'dmg4' }); }

  // ---- the signal hut: timber walls, a tin roof, a lit window, door, stovepipe; its telegraph post and the wire up
  const [hx, hz] = HUT, HW = 0.62, HD = 0.5, HH = 0.55;
  add(Bs, C.cbox(K, HW, HH, HD, 0.01), plank, { pos: [hx, HH / 2, hz], uv: L2 ? false : 1.6 });
  add(Bs, C.hull(THREE, [[HW / 2 + 0.05, 0, HD / 2 + 0.07], [-HW / 2 - 0.05, 0, HD / 2 + 0.07], [HW / 2 + 0.05, 0.14, -HD / 2 - 0.07], [-HW / 2 - 0.05, 0.14, -HD / 2 - 0.07], [HW / 2 + 0.05, 0.11, -HD / 2 - 0.07], [-HW / 2 - 0.05, -0.03, HD / 2 + 0.07]]), iron, { pos: [hx, HH, hz] });
  add(Bs, C.cbox(K, 0.16, 0.13, 0.01, 0), winLit, { pos: [hx + 0.14, 0.34, hz + HD / 2 + 0.004] });
  add(Bs, C.cbox(K, 0.16, 0.36, 0.01, 0), m.woodDark, { pos: [hx - 0.15, 0.18, hz + HD / 2 + 0.004] });
  add(Bs, C.cbox(K, HW + 0.01, 0.05, HD + 0.01, 0), tc, { pos: [hx, HH - 0.07, hz] });
  add(Bs, K.cyl(0.03, 0.03, 0.35, seg(6, 4)), m.dark, { pos: [hx - 0.2, HH + 0.25, hz - 0.1] });
  if (!L2) {
    add(Bs, C.cbox(K, 0.2, 0.012, 0.012, 0), m.soot, { pos: [hx + 0.14, 0.41, hz + HD / 2 + 0.01] });
    Bs.rod([hx + 0.42, 0, hz - 0.1], [hx + 0.42, 1.25, hz - 0.1], 0.025, m.woodDark, { seg: 5 });
    add(Bs, C.cbox(K, 0.25, 0.03, 0.03, 0), m.woodDark, { pos: [hx + 0.42, 1.18, hz - 0.1] });
    for (const d of [-0.1, 0.1]) add(Bs, K.cyl(0.015, 0.02, 0.05, 5), M.custom({ name: 'insulator', color: 0x6e9a8a, rough: 0.2, metal: 0 }), { pos: [hx + 0.42 + d, 1.22, hz - 0.1] });
    Bs.rod([hx + 0.32, 1.23, hz - 0.1], [hx + 0.32, HH + 0.05, hz - 0.1], 0.004, cable, { seg: 3 });
  }
  // the wire from the post up to the platform (it rides with the tower)
  Tw.rod([hx + 0.42 - 0.1, 1.23, hz - 0.1], [-0.5, PF + 0.05, CZ + 0.5], 0.005, cable, { seg: 3 });

  // ---- the cable drum on its side, its cable run along the ground to the tower's foot
  const [dx, dz] = DRUM;
  for (const s of [-1, 1]) add(Bs, K.cyl(0.3, 0.3, 0.04, seg(16, 6)), plank, { rot: [0, 0, PI / 2], pos: [dx + s * 0.17, 0.3, dz] });
  add(Bs, K.cyl(0.22, 0.22, 0.3, seg(14, 6)), cable, { rot: [0, 0, PI / 2], pos: [dx, 0.3, dz] });
  if (!L2) { add(Bs, K.cyl(0.04, 0.04, 0.46, 6), m.dark, { rot: [0, 0, PI / 2], pos: [dx, 0.3, dz] }); for (const s of [-1, 1]) add(Bs, C.cbox(K, 0.06, 0.08, 0.5, 0), m.woodDark, { pos: [dx + s * 0.3, 0.04, dz] }); }
  Bs.rod([dx, 0.1, dz - 0.18], [A0 + 0.06, 0.13, CZ + A0], 0.012, cable, { seg: 3 });

  // ---- damage: fires in the hut and on the platform, scorch on the yard
  C.ruin(K, 'root', { size: 3, fires: [[hx, HH + 0.1, hz], [0, PF + 0.5, CZ]], name: 'ruin' });
  K.light({ bone: 'tower', pos: tp([0.34, PF + 0.56, CZ - 0.25]), color: 0xff2a10, size: 0.3, day: 0.1, night: 1 });
  K.light({ bone: 'root', pos: [hx + 0.14, 0.34, hz + HD / 2 + 0.15], color: 0xffc070, size: 0.5, day: 0, night: 0.7, unless: 'dmg3' });
  K.emit('smoke', { bone: 'root', pos: [hx - 0.2, HH + 0.45, hz - 0.1], rate: 0.8, life: 2, size: [0.05, 0.25] });
}
