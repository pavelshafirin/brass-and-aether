// The Marksman Lodge (Brass Concord, view3d/roster/concord.md "Marksman Lodge"): the marksmen's shooting club (size 3):
// unlocks the Marksman at the Barracks, researches Ghillie Suits and Steel-Core Rounds.
// At the back-left the lodge: a brick ground floor, a jettied upper storey of white render between dark oak framing,
// a steep slate roof with the owner's band, a chimney, the club's board over the door and a stag's antlers. At the
// back-right the lookout: four slim iron legs to a railed deck at 1.5, a spotting glass on its tripod, a verdigris cap. Down
// the east side the firing gallery: oak posts under a canvas roof in the owner's colour, a firing bench, two long rifles
// on their rests (no figures: 30 Dec). Across the front the lawn: they shoot west down it at the running targets on their rail before an
// earth butt.
// Clips: idle (a target now and then, smoke from the chimney), research (the targets run on their rail, shots from
// the gallery, the lookout's lantern), work (as research), build (by progress: the brick floor, the framed storey, the
// roof, the lookout, the gallery and the lawn last).
// Damage: windows from 1, the lookout's cap knocked askew by degrees, a hole in the roof at 3; near ruin (4) the
// gallery's canvas down, the lookout fallen across it and the roof burnt off to its trusses
// (and the library's fires and collapse from 3).
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'lodge', name: 'Marksman Lodge', kind: 'building', faction: 'concord', class: 'building-large', size: 3, radius: 1.4, height: 2.35,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    research: { dur: 4, loop: true, fps: 20 },
    work: { dur: 4, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: C.DMG.slice(),
  // the lookout's cap knocked askew as the lodge is hurt (about 0.6 rad when destroyed)
  drivers: [{ bone: 'cap', channel: 'damage', axis: [0, 0, 1], rate: 0.6 }],
};

const PI = Math.PI, TAU = PI * 2;
const LX = -0.45, LZ = -0.67, LW = 1.5, LD = 1.06, E1 = 0.85, E2 = 1.4;      // the lodge: centre, size, floors
// the lookout: its deck lower and its cap higher than a lookout drawn to the model's scale, for a spotter drawn as the
// game's men are (CREW): the rail at his waist, the cap clear of his head
const OX = 0.84, OZ = -0.86, OH = 1.5;                                      // the lookout
const GX0 = 0.76, GX1 = 1.2, GZ0 = -0.3, GZ1 = 1.22, GH = 1.0;             // the firing gallery (its roof over marksmen drawn as the game's men are)
const TX = -1.0, TZ0 = 0.05, TZ1 = 1.2;                                     // the target rail (along z) and its butt

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const render = M.custom({ name: 'lodgeRender', color: 0xe6dcc4, rough: 0.9, layer: 'rough', bump: 1 });
  const lawn = M.custom({ name: 'lawn', color: 0x4f7a34, rough: 1, layer: 'rough', bump: 2 });
  const earth = M.custom({ name: 'butt', color: 0x6e5a40, rough: 1, layer: 'rough', bump: 3 });
  const verd = M.copper({ color: 0x5fa08a, metal: 0.35, rough: 0.55 });
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.7);
  const ground = S.sink('ground', 0.1, 0.35, { dy: E1 + 0.02 });
  const upper = S.sink('upper', 0.35, 0.55, { dy: E2 - E1 + 0.02, pos: [0, E1, 0] });
  const roof = S.grow('roof', 0.55, 0.72, { pos: [LX, E2, LZ] });
  const look = S.sink('lookout', 0.4, 0.7, { dy: OH + 1.3 });
  const gal = S.sink('gallery', 0.6, 0.8, { dy: GH + 0.1 });
  const kit = S.pop('kit', 0.85, 0.9);
  for (let i = 0; i < 3; i++) K.bone('target' + i, { parent: kit, pos: [TX, 0, TZ0 + 0.2 + i * 0.38] });
  K.bone('cap', { parent: look, pos: [OX, OH + 0.85, OZ] });

  // ---- the lodge: brick below, a jettied render-and-oak storey above, a steep roof with a band
  const win = (x, y, h, o = {}) => ({ kind: 'window', x, y, w: 0.18, h, ...o });
  C.block(K, ground, { w: LW, d: LD, h: E1, pos: [LX, 0, LZ], strings: [], cornice: false, name: 'gf', flat: ['back', 'left', 'right'],
    front: [{ kind: 'door', x: 0, y: 0, w: 0.3, h: 0.72, fill: { type: 'panelled' } }, win(-0.45, 0.25, 0.42, { fill: { unless: 'dmg1' } }), win(0.45, 0.25, 0.42)],
    back: [win(-0.3, 0.25, 0.42), win(0.3, 0.25, 0.42)], left: [win(0, 0.25, 0.42)], right: [win(0, 0.25, 0.42)] });
  C.brokenPane(K, ground, [LX - 0.45, 0.25, LZ + LD / 2], 0.18, 0.42, 'dmg1', lod);
  {
    const W = LW + 0.08, D = LD + 0.08, H = E2 - E1;
    K.mesh(K.box(W, H, D, 0), render, { bone: upper, pos: [LX, H / 2, LZ], label: 'upper storey' });
    // the oak frame: posts, a rail, the corner braces (LOD 0 and 1), the jetty's bressumer
    if (!L2) {
      const n = L0 ? 7 : 4;
      for (const sz of [-1, 1]) for (let i = 0; i <= n; i++) K.mesh(K.box(0.035, H, 0.012, 0), m.woodDark, { bone: upper, pos: [LX - W / 2 + W * i / n, H / 2, LZ + sz * (D / 2 + 0.004)], label: 'framing' });
      for (const sx of [-1, 1]) for (let i = 0; i <= 3; i++) K.mesh(K.box(0.012, H, 0.035, 0), m.woodDark, { bone: upper, pos: [LX + sx * (W / 2 + 0.004), H / 2, LZ - D / 2 + D * i / 3], label: 'framing' });
      if (L0) for (const sz of [-1, 1]) for (const sx of [-1, 1]) K.mesh(K.box(0.03, H * 1.1, 0.012, 0), m.woodDark, { bone: upper, pos: [LX + sx * (W / 2 - 0.12), H / 2, LZ + sz * (D / 2 + 0.006)], rot: [0, 0, sx * 0.55], label: 'framing' });
      // the upper windows: casements between the posts, lit at night
      for (const x of [-0.42, 0, 0.42]) K.mesh(new THREE.PlaneGeometry(0.16, 0.22), M.lamp(K.PAL.lamp, 0.1, 1.6), { bone: upper, pos: [LX + x, H / 2, LZ + D / 2 + 0.008], label: 'upper windows' });
    }
    K.mesh(K.box(W + 0.02, 0.05, D + 0.02, 0), m.woodDark, { bone: upper, pos: [LX, 0.0, LZ], label: 'bressumer' });
  }
  C.roof(K, roof, { type: 'gable', pattern: 'band', w: LW + 0.12, d: LD + 0.12, pitch: 50, gutters: lod < 2, unless: 'dmg4', name: 'roofG' });
  C.roofHole(K, roof, [0.3, 0.35, 0.28], 0.17, 'dmg3', lod, 0.9, 'dmg4');
  // near ruin the roof burns off to its trusses over the framed storey
  C.charred(K, roof, { w: LW + 0.06, d: LD + 0.06, pitch: 50, n: 5, seed: 5, name: 'roofWreck' });
  // (on the upper storey's bone, so that it rises with the storey and does not hang over the brick floor while it is built)
  C.stack(K, upper, { type: 'S', height: 0.75, radius: 0.08, pos: [LX - 0.5, E2 - E1 + 0.1, LZ - 0.2], name: 'chim' });
  // the club's board over the door in the owner's colour, a stag's antlers above it (the door tall enough for a
  // Rifleman as the game draws him, the board between it and the upper floor)
  K.mesh(K.box(0.5, 0.1, 0.02, 0), m.paint, { bone: ground, pos: [LX, 0.79, LZ + LD / 2 + 0.012], label: 'club board' });
  if (!L2) K.mesh(K.box(0.42, 0.035, 0.022, 0), m.cream, { bone: ground, pos: [LX, 0.79, LZ + LD / 2 + 0.014], label: 'club board' });
  if (!L2) for (const s of [-1, 1]) b.bar([LX, E1 + 0.12, LZ + LD / 2 + 0.06], [LX + s * 0.12, E1 + 0.26, LZ + LD / 2 + 0.07], 0.012, m.cream, { bone: upper, label: 'antlers' });

  // ---- the lookout: four iron legs, the deck and its painted rail, the glass, the verdigris cap (askew as it is hurt; near ruin the whole lookout is down
  // across the gallery, its cap in the yard)
  b.tower4(OX, OZ, 0.2, 0.15, 0, OH, L2 ? 0.04 : 0.03, m.dark, { bone: look, unless: 'dmg4', label: 'lookout legs' });
  if (!L2) for (const y of [0.55, 1.1]) for (const [a, c] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
    const w = 0.2 - 0.05 * y / OH; b.bar([OX + a[0] * w, y, OZ + a[1] * w], [OX + c[0] * w, y, OZ + c[1] * w], 0.015, m.dark, { bone: look, unless: 'dmg4', label: 'lookout legs' });
  }
  K.mesh(K.box(0.4, 0.04, 0.4, 0), m.wood, { bone: look, unless: 'dmg4', pos: [OX, OH, OZ], label: 'deck' });
  for (const r of [0, PI / 2, PI, -PI / 2]) K.mesh(K.box(0.4, 0.3, 0.02, 0), m.dark, { bone: look, unless: 'dmg4', pos: [OX + Math.sin(r) * 0.19, OH + 0.17, OZ + Math.cos(r) * 0.19], rot: [0, r, 0], label: 'deck rail' });
  K.mesh(K.box(0.42, 0.025, 0.42, 0), m.paint, { bone: look, unless: 'dmg4', pos: [OX, OH + 0.33, OZ], label: 'deck rail' });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.mesh(K.box(0.02, 0.7, 0.02, 0), m.dark, { bone: look, unless: 'dmg4', pos: [OX + sx * 0.18, OH + 0.67, OZ + sz * 0.18], label: 'cap posts' });
  K.mesh(K.cone(0.32, 0.26, L2 ? 4 : 8).rotateY(PI / 8), verd, { bone: 'cap', unless: 'dmg4', pos: [0, 0.3, 0], label: 'cap' });
  if (!L2) K.mesh(K.ball(0.025, 6, 4), m.brass, { bone: 'cap', unless: 'dmg4', pos: [0, 0.45, 0], label: 'cap' });
  // (30 Dec, the owner: no figures; the spotter went) his big brass spotting glass on its tripod, trained down the lawn
  if (!L2) for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + 0.4; b.bar([OX + 0.05 + Math.cos(a) * 0.12, OH + 0.03, OZ + 0.05 + Math.sin(a) * 0.12], [OX + 0.05, OH + 0.4, OZ + 0.05], 0.012, m.dark, { bone: look, unless: 'dmg4', label: 'glass tripod' }); }
  K.mesh(K.cyl(0.03, 0.045, 0.46, L2 ? 5 : 10), m.brass, { bone: look, unless: 'dmg4', pos: [OX + 0.02, OH + 0.45, OZ + 0.05], rot: [0, 0, PI / 2 - 0.12], label: 'glass' });

  if (!L2) {
    // the fallen lookout: its legs lying from the stumps over the gallery's wreck, the deck at their head, the cap thrown off
    const top = [OX + 0.15, 0.3, OZ + OH * 0.85];
    for (const s of [-1, 1]) { b.bar([OX + s * 0.2, 0.05, OZ], [top[0] + s * 0.15, top[1], top[2]], 0.035, m.dark, { bone: kit, variant: 'dmg4', label: 'lookout fallen' }); b.bar([OX + s * 0.2, 0.05, OZ], [OX + s * 0.2, 0.3, OZ], 0.035, m.dark, { bone: kit, variant: 'dmg4', label: 'lookout stumps' }); }
    K.mesh(K.box(0.4, 0.05, 0.4, 0), m.wood, { bone: kit, pos: top, rot: [1.2, 0, 0.2], variant: 'dmg4', label: 'lookout fallen' });
    K.mesh(K.cone(0.32, 0.26, 8).rotateY(PI / 8), verd, { bone: kit, pos: [0.3, 0.12, 0.95], rot: [0.4, 0, 2.0], variant: 'dmg4', label: 'cap fallen' });
  }

  // ---- the firing gallery: oak posts, a canvas roof in the owner's colour (down at 4), the bench, two rifles
  for (const x of [GX0, GX1]) for (let i = 0; i < 4; i++) K.mesh(K.box(0.05, GH, 0.05, 0), m.oak, { bone: gal, pos: [x, GH / 2, GZ0 + (GZ1 - GZ0) * i / 3], label: 'gallery posts' });
  const canvas = new THREE.PlaneGeometry(GX1 - GX0 + 0.16, GZ1 - GZ0 + 0.12).rotateX(-PI / 2).rotateZ(-0.22);
  K.mesh(canvas, m.cloth, { bone: gal, pos: [(GX0 + GX1) / 2, GH + 0.03, (GZ0 + GZ1) / 2], side: 'double', unless: 'dmg4', label: 'gallery canvas' });
  if (!L2) for (const x of [GX0 - 0.08]) K.mesh(K.box(0.012, 0.07, GZ1 - GZ0 + 0.12, 0), m.cloth, { bone: gal, pos: [x, GH - 0.02 + 0.05, (GZ0 + GZ1) / 2], unless: 'dmg4', label: 'gallery valance' });
  K.mesh(canvas.clone().rotateZ(0.9), m.cloth, { bone: gal, pos: [GX1 - 0.05, GH * 0.45, (GZ0 + GZ1) / 2], side: 'double', variant: 'dmg4', label: 'gallery canvas down' });
  K.mesh(K.box(0.36, 0.05, GZ1 - GZ0 - 0.1, 0), m.oak, { bone: gal, pos: [(GX0 + GX1) / 2, 0.32, (GZ0 + GZ1) / 2], label: 'firing bench' });
  K.mesh(K.box(GX1 - GX0 + 0.1, 0.03, GZ1 - GZ0 + 0.1, 0), m.wood, { bone: gal, pos: [(GX0 + GX1) / 2, 0.015, (GZ0 + GZ1) / 2], label: 'gallery floor' });
  // (30 Dec, the owner: no figures; the two marksmen went) their long rifles laid on the bench on sandbag rests, aimed
  // down the lawn, where the research clip's shots still come from
  for (const z of [0.2, 0.8]) {
    const T = THREE, mx = new T.Matrix4().compose(new T.Vector3((GX0 + GX1) / 2 + 0.2, 0.4, z), new T.Quaternion().setFromEuler(new T.Euler(0, -PI / 2, 0)), new T.Vector3(1.3, 1.3, 1.3));
    C.rifle(K, gal, { long: true, bolt: true, m: mx, name: 'gun' + (z < 0.5 ? 'A' : 'B') });
    K.mesh(K.box(0.1, 0.05, 0.14, 0), m.cloth, { bone: gal, pos: [(GX0 + GX1) / 2 - 0.12, 0.37, z], label: 'sandbag' });
  }

  // ---- the lawn, the target rail and its running targets, the earth butt behind
  K.mesh(new THREE.PlaneGeometry(GX0 - TX + 0.1, TZ1 - TZ0 + 0.2).rotateX(-PI / 2), lawn, { bone: kit, pos: [(GX0 + TX) / 2, 0.008, (TZ0 + TZ1) / 2], label: 'lawn' });
  K.mesh(K.box(0.3, 0.42, TZ1 - TZ0 + 0.2, 0), earth, { bone: kit, pos: [TX - 0.2, 0.21, (TZ0 + TZ1) / 2], label: 'butt' });
  K.mesh(K.box(0.025, 0.025, TZ1 - TZ0, 0), m.dark, { bone: kit, pos: [TX, 0.12, (TZ0 + TZ1) / 2], label: 'target rail' });
  for (let i = 0; i < 3; i++) {
    const t = 'target' + i;
    K.mesh(K.box(0.02, 0.3, 0.02, 0), m.wood, { bone: t, pos: [0, 0.27, 0], label: 'targets' });
    K.mesh(new THREE.CircleGeometry(0.1, L2 ? 6 : 12).rotateY(PI / 2), m.cream, { bone: t, pos: [0.012, 0.4, 0], label: 'targets' });
    if (!L2) K.mesh(new THREE.RingGeometry(0.05, 0.07, 12).rotateY(PI / 2), m.dark, { bone: t, pos: [0.014, 0.4, 0], label: 'targets' });
    K.mesh(new THREE.CircleGeometry(0.03, 8).rotateY(PI / 2), m.paint, { bone: t, pos: [0.016, 0.4, 0], label: 'targets' });
  }
  C.lampG(K, kit, { pos: [0.4, 0, 1.25], name: 'lamp' });
  if (!L2) { C.barrel(K, kit, { pos: [0.4, 0, -0.1], name: 'butt barrel' }); C.crate(K, kit, { pos: [1.2, 0, -0.6], name: 'ammo' }); }

  // ---- construction
  C.site(K, site, { what: 'trench', w: LW - 0.1, d: LD - 0.1, pos: [LX, 0, LZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.2, 0, 0.6], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: LW + 0.1, h: E2, pos: [LX, 0, LZ + LD / 2 + 0.12], lift: 0.5, name: 'scafF' });

  // ---- lights and emitters
  K.light({ bone: ground, pos: [LX, 0.5, LZ + LD / 2 + 0.2], color: K.PAL.lamp, size: 0.8, day: 0, night: 0.9, built: [1, 1], label: 'windows' });
  K.light({ bone: look, pos: [OX, OH + 0.95, OZ], color: K.PAL.lamp, size: 0.4, day: 0, night: 0.8, built: [1, 1], unless: 'dmg4', label: 'lookout lantern' });
  for (const z of [0.2, 0.8]) K.emit('muzzle', { bone: gal, pos: [(GX0 + GX1) / 2 - 0.45, 0.62, z], dir: [-1, 0, 0], rate: { research: 1.5, work: 1.5, idle: 0.1 }, built: [1, 1], life: 0.1, size: [0.04, 0.1], label: 'shots' });
  K.emit('smoke', { bone: ground, pos: [LX - 0.5, E2 + 0.9, LZ - 0.2], rate: { idle: 0.6, work: 1.6, research: 1.6 }, built: [1, 1], life: 3, size: [0.05, 0.3], speed: 0.1, rise: 0.12 });
  // n-wing: the lodge's windows lit and powder smoke drifting off the gallery while it trains
  for (const w of ['work', 'research']) K.light({ bone: ground, pos: [LX, 0.5, LZ + LD / 2 + 0.15], color: K.PAL.lamp, size: 1.0, day: 0.4, night: 0.6, when: w, built: [1, 1], label: 'windows lit' });
  K.emit('smoke', { bone: gal, pos: [(GX0 + GX1) / 2 - 0.6, 0.62, 0.5], area: [0.1, 0.05, 0.4], rate: { research: 2, work: 2, idle: 0 }, built: [1, 1], life: 2.2, size: [0.05, 0.25], speed: 0.1, rise: 0.05, color: 0xd8d4cc, alpha: 0.35, label: 'powder smoke' });
  K.emit('hurtsmoke', { bone: roof, pos: [0.3, 0.4, 0.28], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  C.plot(K, 'root', { stager: S, size: 3, ground: 'gravel', edge: 'fence', gate: 0.6, gateX: 0.3, edgeBone: kit, flagAt: [0.6, -1.38], name: 'plot' });
  C.ruin(K, 'root', { size: 3, fires: [[LX - 0.3, E2 + 0.2, LZ], [LX + 0.4, E2, LZ + 0.2], [(GX0 + GX1) / 2, GH, 0.5]], floor: [E2 - 0.05, E2 - 0.05, 0.05], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, busy = clip === 'research' || clip === 'work', build = clip === 'build';
  C.waveFlags(P, ['plotFlag'], build ? 0 : phase, 2);
  // the running targets: drawn along the rail by their cable, each in turn (busy), one now and then at idle
  for (let i = 0; i < 3; i++) if (B['target' + i]) {
    const k = busy ? (phase * 2 + i / 3) % 1 : (i === 1 ? phase : 0);
    B['target' + i].position.z += busy || i === 1 ? 0.35 * Math.sin(k * TAU) : 0;
  }
}
