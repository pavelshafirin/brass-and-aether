// The gallery's catalogue: every part (and the assemblies that prove the sockets), the sheet it is shown on and the
// view that frames it. Each entry is a tiny model: build(K) records its parts into a model builder K (the same one a
// model's build() gets) and returns what pose needs; pose(B, data) moves the bones for the picture. Used by
// gallery_concord.html and dev/parts_concord.js, and meant to be read as examples of calling the library.
import * as C from './concord.js';

export const SHEETS = ['plant', 'motion', 'arms', 'air', 'build', 'site', 'figures', 'assembled'];
const E = (sheet, id, label, build, o = {}) => ({ sheet, id, label, build, view: o.view || {}, pose: o.pose });
const PI = Math.PI;
export const CATALOG = [
  // ---- steam plant
  E('plant', 'boiler_s', 'boiler S (vertical)', (K) => C.boiler(K, 'root', { size: 's' })),
  E('plant', 'boiler_m', 'boiler M', (K) => C.boiler(K, 'root', { size: 'm' }), { view: { az: -140 } }),
  E('plant', 'boiler_l', 'boiler L (locomotive)', (K) => C.boiler(K, 'root', { size: 'l' }), { view: { az: 40 } }),
  E('plant', 'stack_F', 'stack F (machine)', (K) => C.stack(K, 'root', { type: 'F' })),
  E('plant', 'stack_R', 'stack R (round brick)', (K) => C.stack(K, 'root', { type: 'R', height: 'short' })),
  E('plant', 'stack_S', 'stack S (square brick)', (K) => C.stack(K, 'root', { type: 'S', height: 'short' })),
  E('plant', 'stack_I', 'stack I (iron, guyed)', (K) => C.stack(K, 'root', { type: 'I', height: 'short' })),
  E('plant', 'funnel', 'funnel (Landship)', (K) => C.stack(K, 'root', { type: 'FUNNEL' })),
  E('plant', 'gauge', 'gauge (vehicle size)', (K) => C.gauge(K, 'root', { pos: [0, 0.05, 0], stem: 0.03 }), { view: { az: 20 } }),
  E('plant', 'valve', 'valve handwheel (vehicle size)', (K) => C.valveWheel(K, 'root', {})),
  E('plant', 'fittings', 'globe valve, sight glass, Ramsbottom, whistle, lever valve', (K) => [
    C.valveWheel(K, 'root', { pos: [-0.03, 0.02, 0], body: 'globe', size: 'bld' }), C.sightGlass(K, 'root', { pos: [0.06, 0.1, -0.03] }),
    C.safetyValve(K, 'root', { pos: [0.14, 0, 0], type: 'ramsbottom' }), C.whistle(K, 'root', { pos: [0.24, 0, 0] }), C.safetyValve(K, 'root', { pos: [0.32, 0, 0] })]),
  E('plant', 'pipe_veh', 'pipe (vehicle: 0.3 copper with two bends)', (K) => C.pipe(K, 'root', { points: [[-0.15, 0.05, 0], [-0.15, 0.2, 0], [0.15, 0.2, 0]], r: 0.012 })),
  E('plant', 'pipe', 'pipes (building: copper on brackets, lagged)', (K) => [
    C.pipe(K, 'root', { points: [[-0.4, 0.05, 0], [-0.4, 0.35, 0], [0.1, 0.35, 0], [0.1, 0.2, 0.2]], r: 0.022, wall: [0, 0, 1] }),
    C.pipe(K, 'root', { points: [[-0.4, 0.5, -0.1], [0.4, 0.5, -0.1]], r: 0.03, lagged: true, wall: [0, 0, 1] })]),
  // ---- things that turn and push
  E('motion', 'flywheel_s', 'flywheel 0.3 on stands', (K) => C.flywheel(K, 'root', { size: 0.3 })),
  E('motion', 'flywheel_l', 'flywheel 0.8 on stands', (K) => C.flywheel(K, 'root', { size: 0.8 }), { view: { az: 25 } }),
  E('motion', 'gears', 'spur gears 48 / 24 / 12 meshed, bevel pair', (K) => {
    const y = 0.45, a = C.pitchR(48), b = C.pitchR(24), c = C.pitchR(12);
    return [C.gear(K, 'root', { teeth: 48, pos: [0, y, 0] }), C.gear(K, 'root', { teeth: 24, pos: [a + b, y, 0], rot: [0, 0, PI / 24] }),
      C.gear(K, 'root', { teeth: 12, pos: [a + 2 * b + c, y, 0] }), C.bevelPair(K, 'root', { pos: [-0.12, 0.1, 0.25] })];
  }, { view: { az: 15, el: 15 } }),
  E('motion', 'ram_s', 'ram S (half open)', (K) => C.ram(K, 'root', { size: 's', from: [0, 0.05, 0], to: [0, 0.35, 0] })),
  E('motion', 'ram_l', 'ram L, lying', (K) => C.ram(K, 'root', { size: 'l', from: [-0.35, 0.08, 0], to: [0.35, 0.12, 0] })),
  E('motion', 'engineH', 'horizontal mill engine (phase 0.15)', (K) => C.engineH(K, 'root'), { view: { az: 40, el: 28 }, pose: (B, r) => r.pose(B, 0.15) }),
  E('motion', 'roadWheel', 'road wheels 0.17, 0.13, spoked', (K) => [C.roadWheel(K, 'root', { pos: [0, 0.085, 0] }), C.roadWheel(K, 'root', { size: 0.13, pos: [0, 0.065, 0.2] }), C.roadWheel(K, 'root', { spoked: true, pos: [0, 0.085, -0.2] })], { view: { az: 70 } }),
  E('motion', 'track', 'track unit (Ironclad)', (K) => C.track(K, 'root'), { view: { az: 60, el: 18 } }),
  E('motion', 'unitTrack', 'TRACK-U: the light unit track (links scroll by trackL / trackR)', (K) => C.unitTrack(K, 'root', { length: 1.4, wheels: 5 }), { view: { az: 60, el: 18 } }),
  E('motion', 'railWheels', 'rail wheels: driver, carrying', (K) => [C.railWheel(K, 'root', { type: 'driver', pos: [0, 0.225, 0] }), C.railWheel(K, 'root', { pos: [0, 0.12, 0.42] })], { view: { az: 70 } }),
  E('motion', 'bogie', 'four-wheel bogie', (K) => C.bogie(K, 'root'), { view: { az: 50 } }),
  // ---- arms
  E('arms', 'autocannon', 'autocannon (Walker)', (K) => C.autocannon(K, 'root', { pos: [0, 0.2, 0] }), { view: { az: 55 } }),
  E('arms', 'cannon_short', 'cannon short, sleeve recoil, slotted brake', (K) => C.cannon(K, 'root', { length: 'short', pos: [0, 0.15, 0] }), { view: { az: 60 } }),
  E('arms', 'cannon_mid', 'cannon mid, twin buffers', (K) => C.cannon(K, 'root', { length: 'mid', recoil: 'twin', pos: [0, 0.15, 0] }), { view: { az: 60 } }),
  E('arms', 'cannon_long', 'cannon long, muzzle swell', (K) => C.cannon(K, 'root', { length: 'long', brake: 'swell', bore: 0.04, pos: [0, 0.2, 0] }), { view: { az: 60 } }),
  E('arms', 'gatling', 'Gatling with Broadwell drum', (K) => C.gatling(K, 'root', { pos: [0, 0.15, 0] }), { view: { az: 50 } }),
  E('arms', 'mount', 'cannon on a ring mount with shield', (K) => { const mt = C.gunMount(K, 'root', {}); C.cannon(K, mt.sockets.trunnion, { axis: 'z', length: 'short' }); return mt; }, { view: { az: 30, el: 25 } }),
  E('arms', 'rifle', 'rifle (Martini)', (K) => C.rifle(K, 'root', { pos: [0, 0.1, 0] }), { view: { az: 90, el: 10 } }),
  E('arms', 'longRifle', 'Marksman rifle with telescope', (K) => C.rifle(K, 'root', { long: true, pos: [0, 0.1, 0] }), { view: { az: 70, el: 12 } }),
  E('arms', 'rocketTube', 'Hale rocket tube', (K) => C.rocketTube(K, 'root', { pos: [0, 0.12, 0] }), { view: { az: 70, el: 14 } }),
  E('arms', 'rocketRack', 'Congreve rocket rack (4)', (K) => C.rocketRack(K, 'root', { pos: [0, 0.05, 0] }), { view: { az: 40 } }),
  E('arms', 'flame', 'flame lance and tank pack', (K) => [C.flameLance(K, 'root', { pos: [0.15, 0.1, 0] }), C.tankPack(K, 'root', { pos: [-0.12, 0.2, 0] })], { view: { az: 60 } }),
  E('arms', 'tools', 'revolver, wrench, pick', (K) => [C.revolver(K, 'root', { pos: [-0.12, 0.05, 0] }), C.wrench(K, 'root', { pos: [0, 0.02, 0], rot: [-PI / 2, 0, 0] }), C.pick(K, 'root', { pos: [0.12, 0.02, 0], rot: [-PI / 2, 0, 0] })], { view: { az: 30, el: 30 } }),
  // ---- aircraft
  E('air', 'prop2', 'propeller, 2 blades (wood)', (K) => C.propeller(K, 'root', { blades: 2, pos: [0, 0.25, 0] }), { view: { az: 20 }, pose: (B, r) => r.pose(B, 0.3, 0) }),
  E('air', 'prop4', 'propeller, 4 blades (brass tips)', (K) => C.propeller(K, 'root', { blades: 4, pos: [0, 0.25, 0] }), { view: { az: 20 }, pose: (B, r) => r.pose(B, 0.3, 0) }),
  E('air', 'propDisc', 'propeller spinning (blur disc)', (K) => C.propeller(K, 'root', { blades: 4, pos: [0, 0.25, 0] }), { view: { az: 20, k: 7 }, pose: (B, r) => r.pose(B, 0, 1) }),
  E('air', 'envelope', 'envelope, cigar (Dirigible)', (K) => C.envelope(K, 'root', { pos: [0, 0.6, 0], gondola: { z0: -0.35, z1: 0.35, drop: 0.2, w: 0.2 } }), { view: { az: 50, el: 18 } }),
  E('air', 'rigid', 'envelope, rigid (Dreadnought)', (K) => C.envelope(K, 'root', { shape: 'rigid', length: 2.4, radius: 0.36, pos: [0, 0.5, 0] }), { view: { az: 50, el: 18 } }),
  E('air', 'balloon', 'balloon (Aerostat)', (K) => C.envelope(K, 'root', { shape: 'round', radius: 0.4, pos: [0, 0.3, 0] }), { view: { el: 12 } }),
  // ---- buildings
  E('build', 'window_sash', 'sash window 6-over-6 (upper)', (K) => C.window(K, 'root', { pos: [0, 0.1, 0], sill: true }), { view: { az: 20, el: 10 } }),
  E('build', 'windows', 'ground sash, iron arched, casement, broken', (K) => [C.window(K, 'root', { size: 'ground', pos: [-0.45, 0.05, 0], sill: true }), C.window(K, 'root', { type: 'arched', size: [0.3, 0.55], pos: [-0.05, 0.05, 0] }),
    C.window(K, 'root', { type: 'casement', pos: [0.3, 0.1, 0] }), C.window(K, 'root', { pos: [0.6, 0.1, 0], broken: 0.5 })], { view: { az: 15, el: 10 } }),
  E('build', 'door_panel', 'panelled door', (K) => C.door(K, 'root', { type: 'panelled' }), { view: { az: 25, el: 12 } }),
  E('build', 'door_double', 'double door with fanlight', (K) => C.door(K, 'root', { type: 'double' }), { view: { az: 25, el: 12 } }),
  E('build', 'doors', 'ledged (half open), shutter, sliding, portcullis', (K) => [C.door(K, 'root', { type: 'ledged', pos: [-1.0, 0, 0] }), C.door(K, 'root', { type: 'shutter', pos: [-0.2, 0, 0] }), C.door(K, 'root', { type: 'sliding', pos: [1.0, 0, 0] }), C.door(K, 'root', { type: 'portcullis', pos: [2.2, 0, 0] })],
    { view: { az: 20, el: 14 }, pose: (B, r) => { r[0].pose(B, 0.5); r[1].pose(B, 0.4); r[2].pose(B, 0.3); r[3].pose(B, 0.4); } }),
  E('build', 'lampG', 'gas lamp on its post', (K) => C.lampG(K, 'root', {}), { view: { el: 12 } }),
  E('build', 'lamps', 'gas lamp: small post, wall bracket; bullseye lamp', (K) => [C.lampG(K, 'root', { size: 'small', pos: [-0.15, 0, 0] }), C.lampG(K, 'root', { mount: 'wall', pos: [0.1, 0.45, 0] }), C.lampB(K, 'root', { pos: [0.3, 0, 0] })], { view: { el: 12 } }),
  E('build', 'lampB', 'bullseye lamp (vehicle)', (K) => C.lampB(K, 'root', {}), { view: { az: 30, el: 15 } }),
  E('build', 'wall_bay', 'wall bay: brick, window over door, quoins, plinth, cornice', (K) => C.wall(K, 'root', { w: 1, h: 0.92 + 0.6, strings: [0.92], openings: [{ kind: 'door', x: -0.15, y: 0 }, { kind: 'window', x: 0.25, y: 0.3 }, { kind: 'window', x: 0, y: 1.06 }] }), { view: { az: 20, el: 14 } }),
  E('build', 'walls', 'ashlar with round arches; timber frame', (K) => [C.wall(K, 'root', { kind: 'ashlar', w: 1.4, h: 1.0, pos: [-0.8, 0, 0], openings: [{ kind: 'window', x: -0.3, y: 0.3, head: 'arch', w: 0.28, h: 0.5 }, { kind: 'window', x: 0.3, y: 0.3, head: 'arch', w: 0.28, h: 0.5 }] }),
    C.wall(K, 'root', { kind: 'timber', w: 1.2, h: 0.9, pos: [0.7, 0, 0], quoins: false, openings: [{ kind: 'window', x: 0, y: 0.35, fill: { type: 'casement' } }] })], { view: { az: 15, el: 14 } }),
  E('build', 'roof_gable', 'gable roof 2 x 1.4, TC slate, brick gables', (K) => C.roof(K, 'root', { w: 2, d: 1.4, pos: [0, 0.3, 0] }), { view: { az: 35, el: 25 } }),
  E('build', 'roofs', 'hip (banded), lean-to, mansard with dormers', (K) => [C.roof(K, 'root', { type: 'hip', w: 1.4, d: 1.0, banded: true, pos: [-1.6, 0.2, 0] }), C.roof(K, 'root', { type: 'leanto', w: 1.0, d: 0.7, pos: [-0.2, 0.2, 0] }), C.roof(K, 'root', { type: 'mansard', w: 1.6, d: 1.2, pos: [1.4, 0.2, 0] })], { view: { az: 30, el: 28 } }),
  E('build', 'roofs2', 'barrel vault with glazed crown; sawtooth', (K) => [C.roof(K, 'root', { type: 'vault', w: 1.8, d: 1.2, pos: [-1.1, 0.3, 0] }), C.roof(K, 'root', { type: 'sawtooth', w: 1.4, d: 1.2, teeth: 3, pos: [1.0, 0.3, 0] })], { view: { az: 30, el: 28 } }),
  E('build', 'lattice', 'lattice girders: flat, box (LOD 1/2 cards)', (K) => [C.lattice(K, 'root', { a: [-1, 0.2, 0], b: [1, 0.2, 0] }), C.lattice(K, 'root', { a: [-0.8, 0.12, 0.5], b: [0.8, 0.9, 0.5], section: 'box' })], { view: { az: 20, el: 18 } }),
  E('build', 'railing', 'railing (building) round a corner', (K) => C.railing(K, 'root', { points: [[-0.6, 0, 0], [0.6, 0, 0], [0.6, 0, -0.5]] }), { view: { az: 30, el: 20 } }),
  E('build', 'ladder', 'ladder with cage', (K) => C.ladder(K, 'root', { height: 1.4, cage: true }), { view: { az: 40, el: 12 } }),
  E('build', 'banner', 'banner on its bracket', (K) => C.banner(K, 'root', { pos: [0, 0.65, 0] }), { view: { az: 20, el: 10 } }),
  E('build', 'flag', 'flag on its staff, emblem', (K) => [C.banner(K, 'root', { kind: 'flag' }), C.emblem(K, 'root', { pos: [0.4, 0.2, 0] })], { view: { az: 30, el: 12 }, pose: (B, r) => r[0].pose(B, 0.2) }),
  // ---- yards and sites
  E('site', 'yard', 'yard: setts, kerb, TC line, ruts, drain', (K) => C.yard(K, 'root', { w: 2, d: 1.4 }), { view: { az: 20, el: 40 } }),
  E('site', 'clutter', 'crates, barrels, drum, coal heap, sandbags', (K) => [C.crate(K, 'root', { pos: [-0.5, 0, 0] }), C.crate(K, 'root', { pos: [-0.5, 0.12, 0.01], rot: [0, 0.3, 0] }), C.barrel(K, 'root', { pos: [-0.25, 0, 0] }), C.barrel(K, 'root', { lying: true, pos: [-0.2, 0, 0.2] }), C.barrel(K, 'root', { drum: true, pos: [-0.05, 0, 0.05] }),
    C.heap(K, 'root', { pos: [0.3, 0, 0] }), C.sandbags(K, 'root', { pos: [0.1, 0, 0.35] })], { view: { az: 25, el: 25 } }),
  E('site', 'scaffold', 'scaffold kit with gin wheel', (K) => C.scaffold(K, 'root', { w: 1.5, h: 1.0 }), { view: { az: 35, el: 18 }, pose: (B, r) => r.pose(B, 0.4) }),
  E('site', 'sitekit', 'trench, string lines, pallet, mortar tub, brazier', (K) => [C.site(K, 'root', { what: 'trench', w: 0.9, d: 0.6, pos: [-0.6, 0, 0] }), C.site(K, 'root', { what: 'strings', w: 0.9, d: 0.6, pos: [-0.6, 0, 0] }), C.site(K, 'root', { what: 'pallet', pos: [0.1, 0, 0] }), C.site(K, 'root', { what: 'tub', pos: [0.35, 0, 0.1] }), C.site(K, 'root', { what: 'brazier', pos: [0.6, 0, 0] })], { view: { az: 25, el: 30 } }),
  E('site', 'ruins', 'rubble, broken wall stub', (K) => [C.rubble(K, 'root', { pos: [-0.5, 0, 0] }), C.wallStub(K, 'root', { pos: [0.4, 0, 0] })], { view: { az: 25, el: 22 } }),
  // ---- people
  E('figures', 'figT', 'FIG-T: rifleman, kepi, full marching order (skinned to the humanoid skeleton)', (K) => { const f = C.figT(K, 'root', { kind: 'rifleman' }); const k = 0.61 / 0.7; C.rifle(K, f.sockets.prop_R, { axis: 'z', m: new K.THREE.Matrix4().makeScale(k, k, k) }); return [f]; }, { view: { az: 25, el: 8 } }),
  E('figures', 'figT2', 'FIG-T: engineer, field cap', (K) => [C.figT(K, 'root', { kind: 'engineer' })], { view: { az: 25, el: 8 } }),
  E('figures', 'figT3', 'FIG-T: surgeon, surgeon\'s cap', (K) => [C.figT(K, 'root', { kind: 'surgeon', clean: true })], { view: { az: 25, el: 8 } }),
  E('figures', 'figCrew', 'FIG-K: crew figures (standing, seated holding, loading)', (K) => [C.figCrew(K, 'root', { pos: [-0.25, 0, 0] }), C.figCrew(K, 'root', { seat: true, pose: 'hold', pos: [0, 0.32, 0] }), C.figCrew(K, 'root', { pose: 'load', pos: [0.25, 0, 0] })], { view: { az: 30, el: 10 } }),
  E('figures', 'figC', 'FIG-C: crew busts (cap, leather and goggles), officer whole', (K) => [C.figC(K, 'root', { pos: [-0.2, 0.3, 0] }), C.figC(K, 'root', { hat: 'leather', pos: [0, 0.3, 0] }), C.figC(K, 'root', { whole: true, kind: 'officer', pos: [0.3, 0, 0] })], { view: { az: 20, el: 10 } }),
  E('figures', 'figS', 'FIG-S: bricklayer, foreman, keeper, rigger, welder, marksman', (K) => ['bricklayer', 'foreman', 'keeper', 'rigger', 'welder', 'marksman'].map((p, i) => C.figS(K, 'root', { pose: p, kind: p === 'marksman' ? 'sniper' : p === 'keeper' ? 'crew' : 'worker', pos: [-1.0 + i * 0.4, 0, 0] })).concat([C.crate(K, 'root', { pos: [1.2, 0, 0] })]), { view: { az: 15, el: 12 } }),
  // ---- the assemblies that prove the sockets
  E('assembled', 'as_boiler', 'boiler M with stack F on its socket, gauge, firebox', (K) => { const b = C.boiler(K, 'root', { size: 'm' }); C.stack(K, b.sockets.stack, { type: 'F', height: 0.5 }); return b; }, { view: { az: -140, el: 20 } }),
  E('assembled', 'as_tracks', 'track units under a hull block', (K) => {
    const L = C.track(K, 'root', { side: 1, pos: [0.36, 0, 0] }), R = C.track(K, 'root', { side: -1, pos: [-0.36, 0, 0] });
    const y = L.sockets.frame.pos[1];
    K.mesh(K.box(0.62, 0.3, 1.5, 0.03), K.M.plate({ color: 0x6a6660, team: 0.86 }), { bone: 'root', pos: [0, y + 0.15, 0] });
    return [L, R];
  }, { view: { az: 40, el: 22 } }),
  E('assembled', 'as_mount', 'Gatling on a ring mount with shield', (K) => { const mt = C.gunMount(K, 'root', { radius: 0.32 }); C.gatling(K, mt.sockets.trunnion, { axis: 'z', pos: [0, 0, 0.06] }); return mt; }, { view: { az: 35, el: 25 }, pose: (B, r) => r.pose(B, 0.4) }),
  E('assembled', 'as_wall', 'wall bay with window, door, lamp, downpipe, roof', (K) => {
    const w = C.wall(K, 'root', { w: 1.4, h: 0.92, cornice: 'eaves', openings: [{ kind: 'door', x: -0.3, y: 0 }, { kind: 'window', x: 0.3, y: 0.3 }] });
    C.lampG(K, 'root', { mount: 'wall', pos: [0.02, 0.78, 0] });
    const r = C.roof(K, 'root', { w: 1.4, d: 0.9, pos: [0, 0.92, -0.45], gables: false });
    const dp = Object.keys(r.sockets).filter((k) => k.startsWith('downpipe')).map((k) => r.sockets[k]).sort((a, b) => (b.pos[2] + b.pos[0]) - (a.pos[2] + a.pos[0]))[0];
    // the downpipe from the gutter's outlet socket (already in the root bone's frame) down the wall's face to the yard
    const [x, y, z] = dp.pos;
    C.pipe(K, 'root', { points: [[x, y, z], [x, y - 0.06, 0.03], [x, 0.04, 0.03]], r: 0.012, mat: 'dark', wall: [0, 0, 1] });
    C.yard(K, 'root', { w: 1.4, d: 0.5, pos: [0, 0, 0.3], ruts: false, drains: [[0.62, -0.18]] });
    return w;
  }, { view: { az: 25, el: 18 } }),
  E('assembled', 'as_site', 'scaffolded wall going up, bricklayer on the deck', (K) => {
    C.wallStub(K, 'root', { w: 1.6, h: 0.62, low: 0.45, seed: 2 });
    const s = C.scaffold(K, 'root', { w: 1.6, h: 0.5, lift: 0.5 });
    C.figS(K, s.sockets.deck0, { pose: 'bricklayer', kind: 'worker', axis: 'y', rot: [0, PI, 0] });
    C.site(K, 'root', { what: 'pallet', pos: [0.4, 0, 0.6] }); C.site(K, 'root', { what: 'tub', pos: [0.1, 0, 0.6] });
    C.figS(K, 'root', { pose: 'foreman', kind: 'worker', pos: [-0.5, 0, 0.7], rot: [0, 2.6, 0] });
    return s;
  }, { view: { az: 30, el: 20 }, pose: (B, r) => r.pose(B, 0.5) }),
];
