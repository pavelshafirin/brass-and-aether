// Cinder Hauler (the Cinder Combine, co-op mission 2, the Siege of Bellwether): A squat tracked steam
// tractor on the Combine's supply roads: two plain track units (four road wheels, no skirts), a vertical boiler with
// its spark-caged stack behind the front plate glowing ember-orange at the firebox door, a shut cab (plate, a band of
// windows; no figures), and behind it the cargo bed with stakes: stacked armour plates and leg sections for the
// Colossus, crates and powder kegs, an orange tarpaulin (the owner's colour) lashed over half. Raw cast iron and
// slag-grey plate, soot. No turret and a load on its back, so nobody takes it for a tank.
// Tracks and wheels run from `trackL` / `trackR`; `walk` (by distance) puffs the stack and shakes the load.
// `death`: the powder goes up, the plates thrown.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const TX = 0.5, TW = 0.3;
const TRK = { length: 1.9, width: TW, sprocket: 0.19, idler: 0.16, wheels: 4, wheel: 0.14, rollers: 1, thick: 0.05, pitch: 0.08 };
const RIG = C.trackRig(TRK), WRAP = 64, ZOFF = -0.88 - RIG.zs;
const DY = RIG.ytop + 0.12;                                // the chassis' top

export const meta = {
  id: 'hauler', name: 'Cinder Hauler', kind: 'unit', faction: 'combine', class: 'large', radius: 1.25, height: 1.65,
  clips: {
    idle: { dur: 4, loop: true, fps: 10 },
    walk: { dur: 1, loop: true, frames: 24, dist: 1.2 },
    death: { dur: 2.5, loop: false, fps: 30 },
  },
  drivers: [],
  channels: ['trackL', 'trackR'],
  trackWidth: 2 * TX, treadRate: RIG.rep, trackWrap: WRAP,
};
for (const S of ['L', 'R']) {
  const ch = S === 'L' ? 'trackL' : 'trackR', pre = 'trk' + S + '.';
  meta.drivers.push({ bone: pre + 'sprocket', channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rs }, { bone: pre + 'idler', channel: ch, axis: [1, 0, 0], rate: 1 / RIG.ri });
  for (let i = 0; i < RIG.n; i++) meta.drivers.push({ bone: pre + 'wheel' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rw });
  for (let i = 0; i < RIG.rl.length; i++) meta.drivers.push({ bone: pre + 'roller' + i, channel: ch, axis: [1, 0, 0], rate: 1 / RIG.rr });
}

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0;
  if (clip === 'walk') { B.body.rotation.x = 0.006 * Math.sin(phase * TAU * 2); B.load.position.y += 0.006 * Math.abs(Math.sin(phase * TAU * 2)); }
  B.tarp.rotation.x = 0.04 * Math.sin(t * 7);
  if (clip === 'death') {
    const k = smooth(phase / 0.2), f = smooth((phase - 0.1) / 0.6);
    B.load.position.y += 1.4 * k - 1.5 * f; B.load.position.x += 0.6 * f; B.load.rotation.z = 0.9 * f; B.load.rotation.x = 0.3 * f;
    B.tarp.scale.setScalar(Math.max(1e-4, 1 - k));
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const slag = M.plate({ color: 0x4e4c49, metal: 0.35, rough: 0.78 }), cast = M.iron({ color: 0x3a3634, metal: 0.5, rough: 0.7, bump: 1.4 });
  const tc = m.paint, tarp = M.cloth(0xb06030, { team: 0.9 }), ember = M.glow(0xff6a20, 1.8, { night: 4, flicker: 0.6 }), arc = M.lamp(0xe6f2ff, 0.4, 3.5);
  K.bone('body');
  K.bone('load', { parent: 'body', pos: [0, DY, -0.45] });
  K.bone('tarp', { parent: 'load', pos: [0, 0.55, 0.3] });
  for (const [S, sd] of [['L', 1], ['R', -1]]) C.unitTrack(K, 'root', { ...TRK, side: sd, name: 'trk' + S, pos: [sd * TX, 0, ZOFF] });
  const Bd = C.part(K, 'body', {}, 'body'), Ld = C.part(K, 'load', {}, 'load'), Tp = C.part(K, 'tarp', {}, 'tp');
  const PL = new Set([slag]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 2.2 : false, ...t });
  const soot = M.soot({ color: 0x1c1a18 }), rust = M.plate({ color: 0x6a3a22, metal: 0.25, rough: 0.85 }), edge = M.steel({ color: 0xb8b4aa, metal: 0.9, rough: 0.3 });
  const box = (P, w, h, d, mat, pos, rot) => add(P, C.cbox(K, w, h, d, 0), mat, { pos, rot });
  // the chassis between the tracks, the front plate, the vertical boiler and stack, the cab
  box(Bd, 2 * TX - 0.1, 0.18, 2.3, slag, [0, DY - 0.09, -0.02]);
  add(Bd, C.hull(THREE, [[0.48, DY, 1.15], [-0.48, DY, 1.15], [0.48, DY + 0.55, 1.05], [-0.48, DY + 0.55, 1.05], [0.48, DY, 0.75], [-0.48, DY, 0.75], [0.48, DY + 0.6, 0.75], [-0.48, DY + 0.6, 0.75]]), slag, {});
  add(Bd, K.cyl(0.22, 0.24, 0.7, seg(16, 7)), cast, { pos: [0, DY + 0.35, 0.5] });
  add(Bd, C.cbox(K, 0.12, 0.12, 0.02, 0), ember, { pos: [0, DY + 0.2, 0.26] });
  add(Bd, K.cyl(0.07, 0.07, 0.8, seg(10, 5)), m.dark, { pos: [0, DY + 1.1, 0.5] });
  add(Bd, K.cyl(0.11, 0.08, 0.14, seg(10, 5), true), m.dark, { pos: [0, DY + 1.55, 0.5] });
  // the cab's roof: sooted plate with the owner's colour as a
  // band along its front edge and bright worn edges
  for (const sd of [1, -1]) box(Bd, 0.04, 0.98, 0.04, slag, [sd * 0.45, DY + 0.49, 0.12]);
  add(Bd, C.cbox(K, 1.0, 0.04, 0.85, 0), slag, { pos: [0, DY + 0.98, 0.5] });
  add(Bd, C.cbox(K, 0.9, 0.006, 0.7, 0), soot, { pos: [0, DY + 1.003, 0.5] });
  add(Bd, C.cbox(K, 1.02, 0.05, 0.14, 0), tc, { pos: [0, DY + 0.985, 0.86] });
  if (!L2) for (const sd of [1, -1]) add(Bd, C.cbox(K, 0.016, 0.05, 0.86, 0), edge, { pos: [sd * 0.505, DY + 0.98, 0.5] });
  add(Bd, C.cbox(K, 0.12, 0.08, 0.06, 0), arc, { pos: [0.3, DY + 0.5, 1.12] });
  // (30 Dec, the owner: no figures on the machines) the cab shut: plate sides to the sill with a window band over them,
  // a plate back with its door and a small lit port, a windscreen over the front plate; the crew are inside
  { const glass = M.glass({ color: 0x2e363c, rough: 0.3, glow: 0.005, night: 0.9 });
    for (const sd of [1, -1]) {
      box(Bd, 0.03, 0.6, 0.78, slag, [sd * 0.465, DY + 0.3, 0.5]);
      box(Bd, 0.02, 0.24, 0.62, glass, [sd * 0.465, DY + 0.74, 0.5]);
      if (!L2) for (const z of [0.18, 0.5, 0.82]) box(Bd, 0.035, 0.26, 0.03, slag, [sd * 0.465, DY + 0.74, z]);
    }
    box(Bd, 0.9, 0.96, 0.03, slag, [0, DY + 0.48, 0.1]);
    if (!L2) { box(Bd, 0.3, 0.7, 0.012, rust, [-0.2, DY + 0.36, 0.083]); box(Bd, 0.14, 0.12, 0.014, glass, [0.22, DY + 0.68, 0.083]); }
    box(Bd, 0.86, 0.3, 0.02, glass, [0, DY + 0.79, 0.95], [-0.25, 0, 0]);
    if (!L2) box(Bd, 0.03, 0.32, 0.03, slag, [0, DY + 0.79, 0.955], [-0.25, 0, 0]); }
  if (!L2) {
    // spare track links on the front plate, a tool box, the stencilled number in the owner's colour, rust runs
    for (let i = 0; i < 4; i++) box(Bd, 0.18, 0.04, 0.1, m.dark, [-0.3 + i * 0.2, DY + 0.35, 1.1], [0.2, 0, 0]);
    box(Bd, 0.3, 0.14, 0.18, rust, [-0.38, DY + 0.07, 0.95]);
    for (const sd of [1, -1]) box(Bd, 0.012, 0.12, 0.3, tc, [sd * (TX + 0.02), DY - 0.05, 0.4]);
    // chains lashing the load
    for (const z of [0.05, 0.5]) Ld.rod([TX - 0.02, 0.05, z], [0, 0.6, z], 0.012, m.steel, { seg: 3 }), Ld.rod([0, 0.6, z], [-TX + 0.02, 0.05, z], 0.012, m.steel, { seg: 3 });
  }
  // the bed: stakes, stacked plates, a leg section, crates and kegs; the tarpaulin lashed over the back half
  box(Ld, 2 * TX, 0.05, 1.3, m.woodDark, [0, 0.025, 0]);
  if (!L2) for (const sd of [1, -1]) for (const z of [-0.55, -0.15, 0.25]) box(Ld, 0.04, 0.4, 0.04, m.woodDark, [sd * (TX - 0.02), 0.2, z]);
  for (let i = 0; i < 5; i++) box(Ld, 0.75, 0.04, 0.55, slag, [0.02 * (i % 2), 0.07 + i * 0.045, 0.28]);
  add(Ld, K.cyl(0.14, 0.14, 0.7, seg(12, 6)), cast, { rot: [0, 0, PI / 2], pos: [0, 0.4, 0.28] });
  for (const [x, z] of [[0.25, -0.2], [-0.25, -0.2], [0.25, -0.5]]) box(Ld, 0.3, 0.25, 0.25, m.woodDark, [x, 0.17, z]);
  if (!L2) for (const x of [-0.3, -0.15]) add(Ld, K.cyl(0.08, 0.08, 0.18, seg(10, 5)), m.wood, { pos: [x, 0.14, -0.52] });
  add(Tp, C.hull(THREE, [[0.52, -0.5, 0.0], [-0.52, -0.5, 0.0], [0.52, -0.5, -0.95], [-0.52, -0.5, -0.95], [0.4, 0.0, -0.05], [-0.4, 0.0, -0.05], [0.4, -0.05, -0.9], [-0.4, -0.05, -0.9]]), tarp, {});
  K.light({ bone: 'body', pos: [0, DY + 0.2, 0.25], color: 0xff6a20, size: 0.5, day: 0, night: 0.6, flicker: 0.5 });
  K.light({ bone: 'body', pos: [0.3, DY + 0.5, 1.2], color: 0xe6f2ff, size: 0.9, day: 0.1, night: 0.9, label: 'headlamp' });
  K.emit('smoke', { bone: 'body', pos: [0, DY + 1.63, 0.5], rate: { idle: 1.5, walk: 5 }, life: 2, size: [0.1, 0.45], color: 0x2a2624 });
  K.emit('sparks', { bone: 'body', pos: [0, DY + 1.63, 0.5], rate: { walk: 2 }, life: 0.8, size: [0.02, 0.02] });
  K.emit('fire', { bone: 'load', pos: [0, 0.3, 0], rate: { death: 16 }, life: 1.4, size: [0.2, 0.6] });
}
